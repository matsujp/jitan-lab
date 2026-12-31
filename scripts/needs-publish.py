#!/usr/bin/env python3
"""予約記事の公開漏れを調べる（.github/workflows/pages.yml の check ジョブが使う）。
GitHub の定時実行（schedule）は遅れたり飛ばされたりするため、予備の時刻にも起動し、
日付の来た記事が公開サイトのサイトマップにまだ無いとき、またはトップの季節の入口が
今日の日付と合っていないとき（12/1・1/1・3/16 の切り替わり）だけ再ビルドする。
  python3 scripts/needs-publish.py schedule   # 公開漏れがあれば needed=true
  python3 scripts/needs-publish.py push       # schedule 以外は常に needed=true
結果は GITHUB_OUTPUT（無ければ標準出力）に needed=true/false で書く。
"""
import datetime, glob, os, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://matsujp.github.io/jitan-lab/"
JST = datetime.timezone(datetime.timedelta(hours=9))


def due_posts():
    today = datetime.datetime.now(JST).strftime("%Y-%m-%d")
    for p in sorted(glob.glob(os.path.join(ROOT, "_posts", "*.md"))):
        m = re.match(r"(\d{4})-(\d{2})-(\d{2})-(.+)\.md$", os.path.basename(p))
        if not m or "-".join(m.groups()[:3]) > today:
            continue
        with open(p, encoding="utf-8") as f:
            head = f.read(3000)
        if re.search(r"^(published|sitemap):\s*false", head, re.M):
            continue
        y, mo, d, slug = m.groups()
        yield f"{SITE}{y}/{mo}/{d}/{slug}/"


def season(md):
    """_layouts/home.html の「確定申告の準備」（data-season）と同じ区切り。片方を変えたらもう片方も直す"""
    if md >= 1201:
        return "nenmatsu"
    return "shinkoku" if md <= 315 else ""


def season_stale():
    """公開中のトップの季節の入口が、今日の日付のものと違えば True。読めないときは False"""
    want = season(int(datetime.datetime.now(JST).strftime("%m%d")))
    try:
        with urllib.request.urlopen(SITE, timeout=20) as r:
            m = re.search(r'data-season="([a-z]*)"', r.read().decode())
    except Exception as e:
        print("home:", e)
        return False
    live = m.group(1) if m else ""
    print(f"season: live={live!r} want={want!r}")
    return live != want


def live_urls():
    for _ in range(3):
        try:
            with urllib.request.urlopen(SITE + "sitemap.xml", timeout=20) as r:
                return set(re.findall(r"<loc>([^<]+)</loc>", r.read().decode()))
        except Exception as e:
            print("sitemap retry:", e)
            time.sleep(10)
    return None


def main():
    event = sys.argv[1] if len(sys.argv) > 1 else "push"
    needed = True
    if event == "schedule":
        live = live_urls()
        if live is not None:  # サイトマップが読めないときは念のため再ビルドする
            missing = [u for u in due_posts() if u not in live]
            print("missing:", missing)
            needed = bool(missing) or season_stale()
    line = f"needed={'true' if needed else 'false'}"
    print(line)
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write(line + "\n")


if __name__ == "__main__":
    main()
