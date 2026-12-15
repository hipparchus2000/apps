#!/usr/bin/env python3
"""Build store.zip: the whole LenaOS app store in one archive.

Serves the mockup store: unzip anywhere static (or on LenaOS as
/STORE) and store.html + catalog.json + the single-file apps work
offline. Verifies every app file against its catalog sha256 first;
a mismatch aborts the build. The zip is a build artefact, not
committed (snapshot-push is text-only).
"""
import hashlib, json, os, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))

def main():
    cat = json.load(open(os.path.join(HERE, "catalog.json")))
    out = os.path.join(HERE, "store.zip")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name in ("store.html", "catalog.json", "catalog.txt", "README.md"):
            z.write(os.path.join(HERE, name), name)
        for a in cat["apps"]:
            data = open(os.path.join(HERE, a["file"]), "rb").read()
            digest = hashlib.sha256(data).hexdigest()
            if digest != a["sha256"]:
                sys.exit(f"hash mismatch {a['id']}: {digest} != {a['sha256']}")
            for name in (a["file"], a["manifest"], a["service_worker"]):
                z.write(os.path.join(HERE, name), name)
            print("ok", a["id"], len(data), "bytes")
    print("wrote", out, os.path.getsize(out), "bytes,", len(cat["apps"]), "apps")

if __name__ == "__main__":
    main()
