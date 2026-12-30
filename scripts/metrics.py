#!/usr/bin/env python3
"""販売の数字を1日1回まとめて記録する（標準ライブラリのみ・読み取り専用）。

  python3 scripts/metrics.py snapshot [--jimu PATH]   # ops/metrics/daily-<今日JST>.json を書く
  python3 scripts/metrics.py compare [DAYS]           # 直近の snapshot と DAYS 日前（既定7）を比べて差分を表示
  python3 scripts/metrics.py weekly [DAYS]            # 週次レビュー用：直近 DAYS 日（既定7）の「どこから何人来て、何人が購入ボタンを押したか」
  python3 scripts/metrics.py sources [WEEKS]          # 施策の判定用：流入元別のPVとクリックを、月曜始まりの週ごと（既定3週）に並べた表（Markdown）

取るもの（取れないものは null と理由を errors に残す。推測で埋めない）:
  - articles: _posts の公開済み／予約済みの本数（--jimu で無料ツールの解説・ツール数も）
  - bluesky : フォロワー・投稿数・直近20投稿の反応合計（env BLUESKY_APP_PASSWORD）
  - note    : 公開記事ごとの価格・スキ数（note の公開API。売上はnoteにログインしないと見えない）
  （Stripe は 2026-12-15 に利用停止となり計画から外した。売上は note のダッシュボードから読む：ops/growth/README.md）
  - goatcounter: 前日の総PV・上位ページ・購入ボタンのクリック（env GOATCOUNTER_TOKEN。未設定なら null）
"""
import datetime, glob, json, os, re, subprocess, sys, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "ops", "metrics")
JST = datetime.timezone(datetime.timedelta(hours=9))
NOTE_ID = "jitanlab"
GC_SITE = "https://jitanlab.goatcounter.com"


def get(url, headers=None, auth=None, tries=3):
    """GET して JSON を返す。GoatCounter は毎晩の初回だけ 404 などで失敗しやすい（12/16〜20）ので、
    404・429・5xx・通信エラーは数秒あけて最大 tries 回まで試す（12/21 改善会議）。"""
    import time
    req = urllib.request.Request(url, headers={"User-Agent": "jitan-lab-metrics", **(headers or {})})
    if auth:
        import base64
        req.add_header("Authorization", "Basic " + base64.b64encode(auth.encode()).decode())
    for i in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if i == tries - 1 or not (e.code in (404, 429) or e.code >= 500):
                raise
        except urllib.error.URLError:
            if i == tries - 1:
                raise
        time.sleep(5 * (i + 1))


def front_date(path):
    m = re.match(r"(\d{4}-\d{2}-\d{2})-", os.path.basename(path))
    return m.group(1) if m else None


def articles(today, jimu):
    posts = [front_date(p) for p in glob.glob(os.path.join(ROOT, "_posts", "*.md"))]
    out = {"published": sum(1 for d in posts if d and d <= today),
           "scheduled": sum(1 for d in posts if d and d > today)}
    if jimu and os.path.isdir(jimu):
        out["tool_guides"] = len(glob.glob(os.path.join(jimu, "_guides", "*.md")))
        out["tools"] = len([d for d in glob.glob(os.path.join(jimu, "tools", "*")) if os.path.isdir(d)])
    return out


def bluesky():
    r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "bsky.py"), "stats", "20"],
                       capture_output=True, text=True, timeout=120)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip()[:200] or "bsky stats failed")
    d = json.loads(r.stdout)
    rec = d.get("recent", [])
    return {"followers": d.get("followers"), "posts": d.get("posts"),
            "recent20_reactions": sum(p.get("likes", 0) + p.get("reposts", 0) + p.get("replies", 0) + p.get("quotes", 0) for p in rec)}


def note():
    # 1ページ6件まで。isLastPage が true になるまで読む（12/21 まで1ページ目だけで事務台帳が抜けていた）
    contents = []
    for page in range(1, 11):
        d = get(f"https://note.com/api/v2/creators/{NOTE_ID}/contents?kind=note&page={page}")["data"]
        contents += d["contents"]
        if d.get("isLastPage", True) or not d["contents"]:
            break
    items = [{"title": c.get("name"), "url": c.get("noteUrl"), "price": c.get("price") or 0,
              "likes": c.get("likeCount", 0), "published": (c.get("publishAt") or "")[:10]}
             for c in contents]
    return {"articles": items, "paid_articles": sum(1 for i in items if i["price"]),
            "likes_total": sum(i["likes"] for i in items),
            "sales": None, "sales_note": "note の売上はログインが必要。けいさんの週次報告か売上管理画面の値を手で入れる"}


def goatcounter(day):
    tok = os.environ.get("GOATCOUNTER_TOKEN")
    if not tok:
        return None
    h = {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}
    rng = {"start": day + "T00:00:00Z", "end": day + "T23:59:59Z"}
    # stats/total は limit を受け付けない（400 になる）。limit は hits だけに付ける
    total = get(f"{GC_SITE}/api/v0/stats/total?{urllib.parse.urlencode(rng)}", headers=h)
    q = urllib.parse.urlencode({**rng, "limit": 100})
    hits = get(f"{GC_SITE}/api/v0/stats/hits?{q}", headers=h).get("hits", [])
    pages = [{"path": x.get("path"), "count": x.get("count")} for x in hits if not x.get("event")]
    events = [{"name": x.get("path"), "count": x.get("count")} for x in hits if x.get("event")]
    refs = get(f"{GC_SITE}/api/v0/stats/toprefs?{urllib.parse.urlencode(rng)}", headers=h).get("stats", [])
    return {"day": day, "pageviews": total.get("total"), "events_total": total.get("total_events"),
            "top_pages": sorted(pages, key=lambda x: -(x["count"] or 0))[:15],
            "clicks": sorted(events, key=lambda x: -(x["count"] or 0)),
            "referrers": [{"name": r.get("name") or "（直接・不明）", "count": r.get("count")} for r in refs]}


def campaigns(rng, h):
    """キャンペーン別のPV（bsky.py が投稿のリンクに付ける utm_campaign=bluesky など）。"""
    r = get(f"{GC_SITE}/api/v0/stats/campaigns?{urllib.parse.urlencode(rng)}", headers=h).get("stats", [])
    return {x.get("name") or "（名前なし）": x.get("count") or 0 for x in r}


def weekly(days=7):
    """GoatCounter から直近 days 日をまとめて取り、流入元・サイト別PV・購入ボタンのクリックを表示する。"""
    tok = os.environ.get("GOATCOUNTER_TOKEN")
    if not tok:
        sys.exit("GOATCOUNTER_TOKEN がない（PV・流入元は取れない）")
    h = {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}
    end = datetime.datetime.now(JST).date() - datetime.timedelta(days=1)
    start = end - datetime.timedelta(days=days - 1)
    rng = {"start": f"{start}T00:00:00Z", "end": f"{end}T23:59:59Z"}
    total = get(f"{GC_SITE}/api/v0/stats/total?{urllib.parse.urlencode(rng)}", headers=h)
    hits = get(f"{GC_SITE}/api/v0/stats/hits?{urllib.parse.urlencode({**rng, 'limit': 100})}", headers=h).get("hits", [])
    refs = get(f"{GC_SITE}/api/v0/stats/toprefs?{urllib.parse.urlencode(rng)}", headers=h).get("stats", [])
    site = {"ブログ（/jitan-lab）": 0, "無料ツール（/jimu-toolbox）": 0, "その他": 0}
    for x in hits:
        if x.get("event"):
            continue
        p = x.get("path") or ""
        k = "ブログ（/jitan-lab）" if p.startswith("/jitan-lab") else "無料ツール（/jimu-toolbox）" if p.startswith("/jimu-toolbox") else "その他"
        site[k] += x.get("count") or 0
    clicks = [(x.get("path"), x.get("count")) for x in hits if x.get("event")]
    print(f"期間: {start} 〜 {end}（{days}日）")
    print(f"PV合計: {total.get('total')}")
    for k, v in site.items():
        print(f"  {k}: {v}")
    print("流入元（どこから来たか）:")
    for r in refs or [{"name": "なし", "count": 0}]:
        print(f"  {r.get('name') or '（直接・不明）'}: {r.get('count')}")
    print("投稿のリンクから（utm_campaign。上の流入元と重なる。2026-12-31 夜以降の投稿から付く）:")
    for n, c in (campaigns(rng, h) or {"なし": 0}).items():
        print(f"  {n}: {c}")
    print("上位ページ:")
    for x in sorted([x for x in hits if not x.get("event")], key=lambda x: -(x.get("count") or 0))[:10]:
        print(f"  {x.get('path')}: {x.get('count')}")
    print("クリック（buy-note-… が購入ボタン、to-templates-… がテンプレート案内）:")
    for n, c in clicks or [("なし", 0)]:
        print(f"  {n}: {c}")
    print("購入数：note のダッシュボード（sales.md）の売上件数を合わせて書く")


def sources(weeks=3):
    """流入元別のPVを週ごとに並べる（施策 X7＝bsky.app、X8＝Google などの判定用）。

    月曜始まり。今週は昨日までの途中経過。PV合計と流入元の合計は、GoatCounter の数え方の違いで1程度ずれることがある。"""
    tok = os.environ.get("GOATCOUNTER_TOKEN")
    if not tok:
        sys.exit("GOATCOUNTER_TOKEN がない（流入元は取れない）")
    h = {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}
    yesterday = datetime.datetime.now(JST).date() - datetime.timedelta(days=1)
    monday = yesterday - datetime.timedelta(days=yesterday.weekday())
    cols, pv, refs, camp, clicks = [], [], [], [], []
    for i in range(weeks - 1, -1, -1):
        s = monday - datetime.timedelta(days=7 * i)
        e = min(s + datetime.timedelta(days=6), yesterday)
        rng = {"start": f"{s}T00:00:00Z", "end": f"{e}T23:59:59Z"}
        cols.append(f"{s.month}/{s.day}〜{e.month}/{e.day}（{(e - s).days + 1}日）")
        pv.append(get(f"{GC_SITE}/api/v0/stats/total?{urllib.parse.urlencode(rng)}", headers=h).get("total") or 0)
        r = get(f"{GC_SITE}/api/v0/stats/toprefs?{urllib.parse.urlencode(rng)}", headers=h).get("stats", [])
        refs.append({x.get("name") or "（直接・不明）": x.get("count") or 0 for x in r})
        hits = get(f"{GC_SITE}/api/v0/stats/hits?{urllib.parse.urlencode({**rng, 'limit': 100})}", headers=h).get("hits", [])
        camp.append(campaigns(rng, h).get("bluesky", 0))
        ev = [(x.get("path") or "", x.get("count") or 0) for x in hits if x.get("event")]
        clicks.append((sum(c for n, c in ev if n.startswith("buy-")), sum(c for n, c in ev if not n.startswith("buy-"))))
    # 判定に使う流入元は、0 でも必ず行を出す
    names = ["Google", "search.yahoo.co.jp", "bsky.app", "note.com"]
    names += sorted({n for r in refs for n in r} - set(names))
    print("| 流入元 | " + " | ".join(cols) + " |")
    print("|---" * (len(cols) + 1) + "|")
    for n in names:
        print(f"| {n} | " + " | ".join(str(r.get(n, 0)) for r in refs) + " |")
    print("| Bluesky の投稿のリンク（utm_campaign、上と重なる） | " + " | ".join(map(str, camp)) + " |")
    print("| PV合計 | " + " | ".join(map(str, pv)) + " |")
    print("| 購入ボタン（buy-） | " + " | ".join(str(c[0]) for c in clicks) + " |")
    print("| そのほかのクリック | " + " | ".join(str(c[1]) for c in clicks) + " |")


def snapshot(jimu=None):
    now = datetime.datetime.now(JST)
    today = now.strftime("%Y-%m-%d")
    yesterday = (now - datetime.timedelta(days=1)).strftime("%Y-%m-%d")
    snap = {"date": today, "taken_at": now.isoformat(timespec="minutes"), "errors": {}}
    for name, fn in [("articles", lambda: articles(today, jimu)), ("bluesky", bluesky), ("note", note),
                     ("goatcounter", lambda: goatcounter(yesterday))]:
        try:
            snap[name] = fn()
        except Exception as e:  # 取れないものは null。推測で埋めない
            snap[name] = None
            snap["errors"][name] = f"{type(e).__name__}: {str(e)[:160]}"
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"daily-{today}.json")
    with open(path, "w") as f:
        json.dump(snap, f, ensure_ascii=False, indent=1)
    print(path)
    print(json.dumps(summary(snap), ensure_ascii=False))


def summary(s):
    g = s.get("goatcounter") or {}
    return {"date": s["date"],
            "pv_yesterday": g.get("pageviews"),
            "buy_clicks_yesterday": sum(c["count"] or 0 for c in g.get("clicks", []) if str(c["name"]).startswith("buy-")) if g else None,
            "bsky_followers": (s.get("bluesky") or {}).get("followers"),
            "bsky_reactions20": (s.get("bluesky") or {}).get("recent20_reactions"),
            "note_likes": (s.get("note") or {}).get("likes_total"),
            "articles_published": (s.get("articles") or {}).get("published")}


def compare(days=7):
    files = sorted(glob.glob(os.path.join(OUT, "daily-*.json")))
    if not files:
        sys.exit("snapshot がまだない")
    cur = json.load(open(files[-1]))
    target = (datetime.date.fromisoformat(cur["date"]) - datetime.timedelta(days=days)).isoformat()
    older = [f for f in files if os.path.basename(f)[6:16] <= target]
    base = json.load(open(older[-1])) if older else json.load(open(files[0]))
    a, b = summary(base), summary(cur)
    print(f"比較: {a['date']} → {b['date']}")
    for k in b:
        if k == "date":
            continue
        d = (b[k] - a[k]) if isinstance(a[k], (int, float)) and isinstance(b[k], (int, float)) else "—"
        print(f"  {k}: {a[k]} → {b[k]}（差 {d}）")
    # 7日分のPV・購入クリックの合計（GoatCounter が取れた日だけ）
    week = [json.load(open(f)) for f in files if base["date"] < os.path.basename(f)[6:16] <= cur["date"]]
    pv = [summary(w)["pv_yesterday"] for w in week if summary(w)["pv_yesterday"] is not None]
    bc = [summary(w)["buy_clicks_yesterday"] for w in week if summary(w)["buy_clicks_yesterday"] is not None]
    print(f"  期間のPV合計: {sum(pv) if pv else '未取得'}（{len(pv)}日分）／購入ボタンのクリック合計: {sum(bc) if bc else '未取得'}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] == "snapshot":
        jimu = a[a.index("--jimu") + 1] if "--jimu" in a else None
        snapshot(jimu)
    elif a[0] == "weekly":
        weekly(int(a[1]) if len(a) > 1 else 7)
    elif a[0] == "sources":
        sources(int(a[1]) if len(a) > 1 else 3)
    elif a[0] == "compare":
        compare(int(a[1]) if len(a) > 1 else 7)
    else:
        sys.exit(__doc__)
