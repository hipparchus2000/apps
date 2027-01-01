#!/usr/bin/env python3
"""Migrate one app HTML file from embedded i18n tables to shared packs.

Replaces the embedded block

    <!-- LenaOS i18n: ... -->
    <style>.lenaos-lang{...}</style>
    <script> ... var STRINGS={...}; var PHRASES={...}; ...engine... </script>

with

    <!-- LenaOS i18n: shared language packs ... -->
    <script>window.LenaosI18nEn=[...this app's English strings...];</script>
    <script src="<relative>/i18n/loader.js" onerror="..."></script>

English stays embedded (it is the page's own text, plus the LenaosI18nEn
list naming the strings this app expects packs to cover). The loader path
is computed relative to the app file, so favourites/stable URLs and the
app's own location do not change. The dock, storage key ('lenaos-lang'),
?lang= handling and window.lenaosI18n API are preserved by loader.js.

Usage:
    python3 migrate.py APP.html [--version 1.02] [--dry-run]
    python3 migrate.py --src SRC.html --out APP.html [--version 1.02]
    python3 migrate.py APP.html --add        # app with no i18n block yet

Options:
    --i18n-dir DIR   where loader.js/packs live (default: this script's dir)
    --version X.YZ   insert/update the top-left version stamp "vX.YZ"
    --dry-run        report sizes, write nothing

Idempotent: re-running on a migrated file refreshes the English list and
version stamp and otherwise leaves it alone. Refuses (non-zero exit) when there
is no embedded block and no --add, so a wrong path cannot silently pass.
Before migrating a batch, regenerate packs (generate_packs.py) from a
tree that still contains the embedded tables, or the strings are lost.
"""
import argparse
import json
import os
import re
import sys

BLOCK_RE = re.compile(
    r"<!-- LenaOS i18n:.*?-->\s*"
    r"(?:<style>\.lenaos-lang\{.*?\}</style>\s*)?"
    r"<script>.*?</script>",
    re.S,
)
STRINGS_RE = re.compile(r"var STRINGS\s*=\s*")
PHRASES_RE = re.compile(r"var PHRASES\s*=\s*")
DECODER = json.JSONDecoder()


def extract_table(block, pattern):
    m = pattern.search(block)
    if not m:
        return {}
    try:
        value, _ = DECODER.raw_decode(block[m.end():])
    except json.JSONDecodeError:
        return {}
    return value if isinstance(value, dict) else {}
MIGRATED_RE = re.compile(
    r"<!-- LenaOS i18n: shared language packs.*?-->\s*"
    r"<script>window\.LenaosI18nEn=(\[.*?\]);</script>\s*"
    r"<script src=\"[^\"]*loader\.js\"[^>]*></script>",
    re.S,
)
STAMP_RE = re.compile(r"<div class=\"lenaos-ver\"[^>]*>v[\d.]+</div>\n?")
# Live stamp: <!-- app-version v1.01 --><div data-app-version="1.01"
#   aria-label="Version 1.01" style="...">v1.01</div>
LIVE_STAMP_RE = re.compile(
    r"<!-- app-version v[\d.]+ --><div data-app-version=\"[\d.]+\" "
    r"aria-label=\"Version [\d.]+\"([^>]*)>v[\d.]+</div>")


def loader_block(english_keys, rel_loader):
    keys = json.dumps(sorted(english_keys), ensure_ascii=False,
                      separators=(",", ":"))
    return (
        "<!-- LenaOS i18n: shared language packs (i18n/loader.js + "
        "i18n/packs/<lang>.js on demand), English embedded fallback. -->\n"
        f"<script>window.LenaosI18nEn={keys};</script>\n"
        f"<script src=\"{rel_loader}\" "
        "onerror=\"console.warn('[lenaos-i18n] loader failed to load from "
        f"{rel_loader}; page stays in embedded English.')\"></script>"
    )


def migrate(text, rel_loader, version=None, add=False):
    """Return (new_text, english_keys, action)."""
    english = None
    action = None
    m = BLOCK_RE.search(text)
    if m and STRINGS_RE.search(m.group(0)):
        english = sorted(extract_table(m.group(0), STRINGS_RE))
        text = text[:m.start()] + loader_block(english, rel_loader) + text[m.end():]
        action = "migrated embedded tables -> shared packs"
    else:
        mm = MIGRATED_RE.search(text)
        if mm:
            english = json.loads(mm.group(1))
            text = (text[:mm.start()] + loader_block(english, rel_loader)
                    + text[mm.end():])
            action = "already migrated; refreshed loader block"
        elif add:
            english = []
            body = re.search(r"<body[^>]*>\n?", text)
            if not body:
                raise SystemExit("no <body> found; cannot --add")
            text = (text[:body.end()] + loader_block(english, rel_loader) + "\n"
                    + text[body.end():])
            action = "added loader (no embedded tables were present)"
        else:
            raise SystemExit(
                "no embedded i18n block found (and not already migrated); "
                "use --add for an app that never had one")
    if version:
        old_stamp = LIVE_STAMP_RE.search(text)
        if old_stamp:
            old_version = re.search(r'data-app-version="([\d.]+)"',
                                    old_stamp.group(0)).group(1)
            if old_version != version:
                # Keep the Report-bug link's static mailto in step with
                # the stamp (its onclick already refreshes from the stamp).
                def sync_report(m):
                    return (m.group(0)
                            .replace("v" + old_version, "v" + version)
                            .replace("Version%3A%20" + old_version,
                                     "Version%3A%20" + version)
                            .replace("Version: " + old_version,
                                     "Version: " + version)
                            .replace("'" + old_version + "'",
                                     "'" + version + "'"))
                text = re.sub(r'<a data-report-bug=.*?</a>', sync_report,
                              text, count=1, flags=re.S)
        if LIVE_STAMP_RE.search(text):
            text = LIVE_STAMP_RE.sub(
                lambda m: (f"<!-- app-version v{version} -->"
                           f"<div data-app-version=\"{version}\" "
                           f"aria-label=\"Version {version}\"{m.group(1)}>"
                           f"v{version}</div>"),
                text, count=1)
        elif STAMP_RE.search(text):
            stamp = (f"<div class=\"lenaos-ver\" data-i18n-skip "
                     f"aria-hidden=\"true\">v{version}</div>\n")
            text = STAMP_RE.sub(stamp, text, count=1)
        else:
            stamp = (f"<div class=\"lenaos-ver\" data-i18n-skip "
                     f"aria-hidden=\"true\">v{version}</div>\n")
            body = re.search(r"<body[^>]*>\n?", text)
            text = text[:body.end()] + stamp + text[body.end():]
    return text, english, action


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("app", nargs="?", help="app HTML to migrate in place")
    ap.add_argument("--src", help="read from this file instead of APP")
    ap.add_argument("--out", help="write to this file instead of in place")
    ap.add_argument("--i18n-dir", default=here)
    ap.add_argument("--version", help="version stamp to set, e.g. 1.02")
    ap.add_argument("--add", action="store_true",
                    help="add the loader to an app with no i18n block")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    src = args.src or args.app
    out = args.out or args.app
    if not src or not out:
        ap.error("give APP.html, or --src/--out")
    with open(src, encoding="utf-8") as fh:
        text = fh.read()
    rel_loader = os.path.relpath(
        os.path.join(os.path.abspath(args.i18n_dir), "loader.js"),
        os.path.dirname(os.path.abspath(out)))
    new_text, english, action = migrate(text, rel_loader, args.version, args.add)
    print(f"{out}: {action}; {len(english)} embedded English strings; "
          f"loader={rel_loader}; {len(text.encode())} -> "
          f"{len(new_text.encode())} bytes"
          + (" (dry run, nothing written)" if args.dry_run else ""))
    if not args.dry_run:
        with open(out, "w", encoding="utf-8") as fh:
            fh.write(new_text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
