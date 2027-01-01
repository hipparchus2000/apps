#!/usr/bin/env python3
"""Build lenaappstore-catalog.json from the apps database (source of truth,
159 rows) merged with store/catalog.json metadata (icon, description,
version, sha256 pin) where an app is in both. Run after catalogue changes:
  python3 store/build-lenaappstore.py
"""
import hashlib, json, os, re, sqlite3, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.expanduser("~/workspace/your_files/apps-database/apps.sqlite")

def rel_path(url):
    m = re.search(r"/main/(.+)$", url or "") or re.search(r"/apps/(.+)$", url or "")
    return m.group(1) if m else None

def main():
    meta = {}
    cat = json.load(open(os.path.join(ROOT, "store/catalog.json")))
    for a in cat["apps"]:
        meta[a["name"].lower()] = a
        meta["store/" + a["file"]] = a
    db = sqlite3.connect(DB)
    rows = db.execute(
        "SELECT name,url,surface,section,playable,status,stars FROM apps "
        "WHERE status IN ('active','live') ORDER BY name").fetchall()
    apps, skipped = [], []
    for name, url, surface, section, playable, status, stars in rows:
        path = rel_path(url)
        if not path or not path.endswith(".html"):
            skipped.append(name); continue
        m = meta.get(path.lower()) or meta.get(name.lower()) or {}
        full = os.path.join(ROOT, path)
        sha = size = None
        if os.path.exists(full):
            data = open(full, "rb").read()
            sha, size = hashlib.sha256(data).hexdigest(), len(data)
        apps.append({
            "id": re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-"),
            "name": name, "path": path, "surface": surface,
            "section": section or m.get("category", ""),
            "icon": m.get("icon", "🧩"),
            "description": m.get("description", ""),
            "version": m.get("version", "1.01"),
            "stars": stars, "size_bytes": size, "sha256": sha,
            "permissions": m.get("permissions", ["none"]),
        })
    out = {"store": "LenaAppStore", "catalogue_version": 1,
           "generated_from": "apps database + store/catalog.json",
           "note": "sha256 pins each app file; LenaAppStore verifies before saving. Hash pin is audit trail, not a signature.",
           "apps": apps}
    dest = os.path.join(ROOT, "store/lenaappstore-catalog.json")
    json.dump(out, open(dest, "w"), indent=1, ensure_ascii=False)
    print(f"{len(apps)} apps -> {dest}; skipped (no html path): {skipped}")

if __name__ == "__main__":
    main()
