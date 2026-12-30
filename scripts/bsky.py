#!/usr/bin/env python3
"""Bluesky helper (stdlib only).

  python3 scripts/bsky.py post "text" [--link URL --title T --desc D]
  python3 scripts/bsky.py post-due SLOT        # morning|noon|evening: posts today's queued item(s) for SLOT
  python3 scripts/bsky.py stats [N]            # metrics of the last N posts as JSON (default 50)

Credentials: handle from ops/config.json (fallback env BLUESKY_HANDLE), env BLUESKY_APP_PASSWORD.
Queue: ops/sns/queue.json  [{"date":"YYYY-MM-DD","slot":"morning","text":"...","link":"...","title":"...","desc":"...","posted_uri":null}]
"""
import datetime, json, os, re, sys, urllib.error, urllib.parse, urllib.request

PDS = "https://bsky.social/xrpc/"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUEUE = os.path.join(ROOT, "ops", "sns", "queue.json")
JST = datetime.timezone(datetime.timedelta(hours=9))


def call(method, body=None, token=None, params=None):
    url = PDS + method
    if params:
        url += "?" + urllib.parse.urlencode(params)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method="POST" if data else "GET")
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"bluesky {method} failed: {e.code} {e.read()[:300]!r}")



def session():
    cfg = os.path.join(ROOT, "ops", "config.json")
    h = json.load(open(cfg)).get("bluesky_handle") if os.path.exists(cfg) else None
    h = h or os.environ.get("BLUESKY_HANDLE")
    p = os.environ.get("BLUESKY_APP_PASSWORD")
    if not h or not p:
        sys.exit("BLUESKY_HANDLE / BLUESKY_APP_PASSWORD not set")
    s = call("com.atproto.server.createSession", {"identifier": h, "password": p})
    return s["accessJwt"], s["did"]


def facets(text):
    out = []

    def bpos(i):
        return len(text[:i].encode())

    for m in re.finditer(r"https?://[^\s\u3000]+", text):
        uri = m.group().rstrip("。、）)」")
        out.append({"index": {"byteStart": bpos(m.start()), "byteEnd": bpos(m.start() + len(uri))},
                    "features": [{"$type": "app.bsky.richtext.facet#link", "uri": uri}]})
    for m in re.finditer(r"(?<![\w/])#([^\s#\u3000、。]+)", text):
        out.append({"index": {"byteStart": bpos(m.start()), "byteEnd": bpos(m.end())},
                    "features": [{"$type": "app.bsky.richtext.facet#tag", "tag": m.group(1)}]})
    return out


def with_campaign(url):
    """自分のサイトへのリンクに utm_campaign=bluesky を付ける（# の前）。

    Bluesky のアプリから開くと参照元が送られず「直接・不明」に入ることがあるため、GoatCounter のキャンペーンで数える。
    note など他のサイトへのリンクには付けない。queue.json のリンクは元のまま。"""
    u = urllib.parse.urlsplit(url)
    if u.netloc != "matsujp.github.io" or "utm_campaign=" in u.query:
        return url
    return urllib.parse.urlunsplit(u._replace(query=(u.query + "&" if u.query else "") + "utm_campaign=bluesky"))


def remote_og_image(url):
    """ページの og:image を取得（1MB以下）。失敗したら (None, None)。"""
    try:
        with urllib.request.urlopen(url, timeout=30) as r:
            html = r.read(300000).decode("utf-8", "replace")
        m = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', html) or \
            re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']', html)
        if not m:
            return None, None
        with urllib.request.urlopen(urllib.parse.urljoin(url, m.group(1)), timeout=30) as r:
            data, ctype = r.read(), r.headers.get_content_type()
        if len(data) > 1000000 or not ctype.startswith("image/"):
            return None, None
        return data, ctype
    except Exception:
        return None, None


def post(text, link=None, title=None, desc=None):
    if len(text) > 300:
        sys.exit(f"text too long ({len(text)} > 300 chars)")
    tok, did = session()
    rec = {"$type": "app.bsky.feed.post", "text": text, "langs": ["ja"],
           "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")}
    f = facets(text)
    if f:
        rec["facets"] = f
    if link:
        ext = {"uri": with_campaign(link), "title": title or "", "description": desc or ""}
        img, ctype = None, "image/png"
        if not link.startswith("https://matsujp.github.io/jitan-lab/"):
            # 他サイト（事務の道具箱など）へのリンクは、そのページの og:image を使う
            img, ctype = remote_og_image(link)
        if img is None:
            # 記事ごとのOGP画像（scripts/make-og.js で作成）を優先し、無ければサイト共通の画像
            slug = urllib.parse.urlparse(link).path.rstrip("/").split("/")[-1]
            thumb = os.path.join(ROOT, "assets", "og", slug + ".png")
            if not slug or not os.path.exists(thumb):
                thumb = os.path.join(ROOT, "assets", "img", "og-default.png")
            if os.path.exists(thumb):
                img = open(thumb, "rb").read()
        if img:
            req = urllib.request.Request(PDS + "com.atproto.repo.uploadBlob", data=img, method="POST")
            req.add_header("Content-Type", ctype)
            req.add_header("Authorization", "Bearer " + tok)
            with urllib.request.urlopen(req, timeout=60) as r:
                ext["thumb"] = json.load(r)["blob"]
        rec["embed"] = {"$type": "app.bsky.embed.external", "external": ext}
    r = call("com.atproto.repo.createRecord", {"repo": did, "collection": "app.bsky.feed.post", "record": rec}, tok)
    return r["uri"]


def post_due(slot):
    today = datetime.datetime.now(JST).strftime("%Y-%m-%d")
    q = json.load(open(QUEUE, encoding="utf-8")) if os.path.exists(QUEUE) else []
    n = 0
    for it in q:
        if it.get("date") == today and it.get("slot") == slot and not it.get("posted_uri"):
            it["posted_uri"] = post(it["text"], it.get("link"), it.get("title"), it.get("desc"))
            it["posted_at"] = datetime.datetime.now(JST).isoformat(timespec="seconds")
            n += 1
    json.dump(q, open(QUEUE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"posted {n} item(s) for {today} {slot}")


def stats(n=50):
    tok, did = session()
    feed = call("app.bsky.feed.getAuthorFeed", token=tok, params={"actor": did, "limit": min(int(n), 100)})
    prof = call("app.bsky.actor.getProfile", token=tok, params={"actor": did})
    rows = []
    for it in feed.get("feed", []):
        p = it["post"]
        rows.append({"uri": p["uri"], "created": p["record"].get("createdAt"), "text": p["record"].get("text", "")[:60],
                     "likes": p.get("likeCount", 0), "reposts": p.get("repostCount", 0),
                     "replies": p.get("replyCount", 0), "quotes": p.get("quoteCount", 0)})
    print(json.dumps({"followers": prof.get("followersCount"), "posts": prof.get("postsCount"), "recent": rows},
                     ensure_ascii=False, indent=1))


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == "post":
        kw = {}
        rest = a[2:]
        for k in ("--link", "--title", "--desc"):
            if k in rest:
                kw[k[2:]] = rest[rest.index(k) + 1]
        print(post(a[1], **kw))
    elif a[0] == "post-due":
        post_due(a[1])
    elif a[0] == "stats":
        stats(a[1] if len(a) > 1 else 50)
    else:
        sys.exit(__doc__)
