import os, json, re, hashlib
import requests
from urllib.parse import urlparse

OUT_DIR = "pages/icons"
DATA_PATH = "pages/data.json"

os.makedirs(OUT_DIR, exist_ok=True)

def safe_name(u):
    h = hashlib.sha1(u.encode()).hexdigest()[:12]
    return h + ".png"

def fetch_favicon(url):
    # 优先 /favicon.ico
    p = urlparse(url)
    base = f"{p.scheme}://{p.netloc}"
    candidates = [
        base + "/favicon.ico",
        base + "/favicon.png",
    ]
    for c in candidates:
        try:
            r = requests.get(c, timeout=8, headers={"User-Agent":"nav-item-bot"})
            if r.status_code == 200 and len(r.content) > 200:
                return r.content
        except Exception:
            pass
    return None

def main():
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        items = json.load(f)

    changed = False
    for it in items:
        url = it.get("url")
        if not url: 
            continue
        # 已有本地 icon 则跳过
        icon = it.get("icon","")
        if isinstance(icon,str) and icon.startswith("/icons/") and os.path.exists("pages"+icon):
            continue

        data = fetch_favicon(url)
        if not data:
            continue

        fn = safe_name(url)
        path = os.path.join(OUT_DIR, fn)
        with open(path, "wb") as wf:
            wf.write(data)

        it["icon"] = f"/icons/{fn}"
        changed = True
        print("icon:", url, "->", it["icon"])

    if changed:
        with open(DATA_PATH, "w", encoding="utf-8") as f:
            json.dump(items, f, ensure_ascii=False, indent=2)
        print("updated data.json")
    else:
        print("no changes")

if __name__ == "__main__":
    main()
