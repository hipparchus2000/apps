#!/usr/bin/env python3
"""Generate shared LenaOS language packs (30 languages: en + 29 packs).

Sources, lowest to highest precedence:

1. Existing packs in --out. After the apps are migrated their embedded
   tables are gone, so the packs themselves are the record of the
   phase-2/3 translations; merging them as the base layer makes
   regeneration lossless instead of silently dropping those strings.
2. Embedded tables in app HTML under --source:
       var LANGS = ['en','es',...];            (spaces optional)
       var STRINGS = {"English": ["es", ...], ...};
       var PHRASES = {"English": {"es": "..."}, ...};
   plus window.LenaosI18nEn key lists in already-migrated apps.
   When apps disagree on a translation the most common variant wins and
   the conflict is recorded in packs/manifest.json.
3. Translation packs <lang>.json in --translations
   ({"English": "translation"}), the audited core-string packs.
4. i18n/supplemental.json next to this script (dock/report-bug labels
   and strings the tables only had in one language).

A string a language does not cover is simply absent from its pack; the
loader falls back to the embedded English. There is no phrase
substitution. Packs are .js loaded with a script tag (not fetch/JSON)
so they work from file:// as well as http(s). English needs no pack;
packs/en.js is emitted anyway as an explicit empty pack for tooling.

Usage:
    python3 generate_packs.py [--source DIR] [--translations DIR]
                              [--out DIR] [--check]

Defaults: --source is the repo root (parent of i18n/), --out ./packs,
--translations ../../translations when that directory exists (the
fix-programme layout), else none. --check regenerates in memory and
exits non-zero if the packs on disk differ.
"""
import argparse
import collections
import datetime
import glob
import json
import os
import re
import sys

# en first, then the original 10 pack languages, then the rest a-z.
# Must match LANGS in loader.js.
LANGS = ["en", "es", "de", "fr", "pt", "it", "nl", "pl", "ru", "zh", "ja",
         "ar", "bn", "cs", "da", "el", "fi", "he", "hi", "hu", "id", "ko",
         "no", "ro", "sv", "th", "tr", "uk", "ur", "vi"]
PACK_LANGS = LANGS[1:]

DECODER = json.JSONDecoder()
VAR_RE = {name: re.compile(r"var " + name + r"\s*=\s*")
          for name in ("STRINGS", "PHRASES", "LANGS")}
EN_LIST_RE = re.compile(r"window\.LenaosI18nEn\s*=\s*")
# App trees only: showcase/mobile/archive copies keep their own tables and
# are not part of the shared-pack migration.
SOURCE_DIRS = ("apps", "games", "office", "store", "composer", "LenaOffice")
SOURCE_FILES = ("apps.html",)


def extract_var(text, name):
    m = VAR_RE[name].search(text)
    if not m:
        return None
    try:
        value, _ = DECODER.raw_decode(text[m.end():])
    except json.JSONDecodeError:
        return None
    return value


def scan_source(source):
    """Return (table_votes, phrase_votes, english_keys, files).

    table_votes: {english: {lang: Counter(translation)}}
    """
    table_votes = collections.defaultdict(
        lambda: collections.defaultdict(collections.Counter))
    english_keys = set()
    files = []
    paths = []
    for d in SOURCE_DIRS:
        paths += glob.glob(os.path.join(source, d, "**", "*.html"),
                           recursive=True)
    paths += [os.path.join(source, f) for f in SOURCE_FILES]
    for path in sorted(paths):
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8", errors="ignore") as fh:
            text = fh.read()
        strings = extract_var(text, "STRINGS")
        phrases = extract_var(text, "PHRASES")
        en_list = None
        m = EN_LIST_RE.search(text)
        if m:
            try:
                en_list, _ = DECODER.raw_decode(text[m.end():])
            except json.JSONDecodeError:
                en_list = None
        if strings is None and phrases is None and not en_list:
            continue
        files.append(os.path.relpath(path, source))
        langs = extract_var(text, "LANGS") or LANGS[:11]
        if isinstance(strings, dict):
            for english, translations in strings.items():
                english_keys.add(english)
                if not isinstance(translations, list):
                    continue
                for i, tr in enumerate(translations):
                    if tr and i + 1 < len(langs):
                        table_votes[english][langs[i + 1]][tr] += 1
        if isinstance(phrases, dict):
            for english, per_lang in phrases.items():
                english_keys.add(english)
                if isinstance(per_lang, dict):
                    for lang, tr in per_lang.items():
                        if tr and lang != "en":
                            table_votes[english][lang][tr] += 1
        if isinstance(en_list, list):
            english_keys.update(k for k in en_list if isinstance(k, str))
    return table_votes, english_keys, files


def load_existing_packs(out_dir):
    """{lang: {english: translation}} from packs already on disk."""
    packs = {}
    for lang in PACK_LANGS:
        path = os.path.join(out_dir, lang + ".js")
        if not os.path.exists(path):
            continue
        text = open(path, encoding="utf-8").read()
        m = re.search(r"\]=\s*", text)
        if not m:
            continue
        try:
            data, _ = DECODER.raw_decode(text[m.end():])
        except json.JSONDecodeError:
            continue
        strings = dict(data.get("strings") or {})
        for k, v in (data.get("phrases") or {}).items():
            strings.setdefault(k, v)
        if strings:
            packs[lang] = strings
    return packs


def load_translations(translations_dir):
    packs = {}
    if not translations_dir or not os.path.isdir(translations_dir):
        return packs
    for lang in PACK_LANGS:
        path = os.path.join(translations_dir, lang + ".json")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as fh:
                packs[lang] = {k: v for k, v in json.load(fh).items() if v}
    return packs


def load_supplemental(here):
    path = os.path.join(here, "supplemental.json")
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    packs = collections.defaultdict(dict)
    for english, per_lang in (data.get("strings") or {}).items():
        for lang, tr in per_lang.items():
            if tr:
                packs[lang][english] = tr
    return dict(packs)


def build(source, translations_dir, out_dir, here):
    table_votes, english_keys, files = scan_source(source)
    layers = [
        ("existing-packs", load_existing_packs(out_dir)),
        ("translations", load_translations(translations_dir)),
        ("supplemental", load_supplemental(here)),
    ]
    # Embedded tables sit between existing packs and the audited
    # translation packs: table_votes resolved by most-common variant.
    table_pack = collections.defaultdict(dict)
    conflicts = {}
    for english, per_lang in table_votes.items():
        for lang, counter in per_lang.items():
            winner, votes = counter.most_common(1)[0]
            table_pack[lang][english] = winner
            if len(counter) > 1:
                conflicts.setdefault(english, {})[lang] = {
                    "chosen_votes": votes,
                    "variants": [v for v, _ in counter.most_common()],
                }
    layers.insert(1, ("embedded-tables", dict(table_pack)))

    merged = {lang: {} for lang in PACK_LANGS}
    for _name, layer in layers:
        for lang, strings in layer.items():
            if lang in merged:
                merged[lang].update(strings)
                english_keys.update(strings.keys())

    total = len(english_keys)
    counts = {}
    for lang in PACK_LANGS:
        covered = sum(1 for k in merged[lang] if k in english_keys)
        identical = sum(1 for k, v in merged[lang].items() if k == v)
        counts[lang] = {
            "strings": len(merged[lang]),
            "coverage_of_known_keys": covered,
            "coverage_pct": round(100.0 * covered / total, 1) if total else 0,
            "identical_to_english": identical,
        }
    manifest = {
        "format": 2,
        "generated": datetime.date.today().isoformat(),
        "languages": LANGS,
        "known_english_keys": total,
        "source_files_scanned": len(files),
        "layers_low_to_high_precedence": [name for name, _ in layers],
        "counts": counts,
        "conflicting_keys": len(conflicts),
        "conflicts": conflicts,
    }
    outputs = {}
    for lang in LANGS:
        if lang == "en":
            outputs["en.js"] = (
                "/* LenaOS language pack: en — English is the embedded "
                "source text; this pack is intentionally empty. */\n"
                '(window.__lenaosPacks=window.__lenaosPacks||{})["en"]='
                '{"strings":{}};\n'
                'window.__lenaosPack&&window.__lenaosPack("en");\n')
        else:
            body = json.dumps({"strings": merged[lang]},
                              ensure_ascii=False, separators=(",", ":"),
                              sort_keys=True)
            outputs[lang + ".js"] = (
                f"/* LenaOS language pack: {lang} — generated by "
                f"i18n/generate_packs.py, do not edit. */\n"
                f'(window.__lenaosPacks=window.__lenaosPacks||{{}})'
                f'["{lang}"]={body};\n'
                f'window.__lenaosPack&&window.__lenaosPack("{lang}");\n')
    outputs["manifest.json"] = json.dumps(
        manifest, ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    return outputs, manifest, files


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    default_translations = os.path.normpath(
        os.path.join(here, "..", "..", "translations"))
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--source", default=os.path.dirname(here),
                    help="repo root containing apps/games/office/store")
    ap.add_argument("--translations",
                    default=default_translations
                    if os.path.isdir(default_translations) else None,
                    help="directory of <lang>.json translation packs")
    ap.add_argument("--out", default=os.path.join(here, "packs"))
    ap.add_argument("--check", action="store_true",
                    help="exit non-zero if packs on disk differ")
    args = ap.parse_args()

    outputs, manifest, files = build(
        args.source, args.translations, args.out, here)

    if args.check:
        stale = []
        for name, text in sorted(outputs.items()):
            if name == "manifest.json":
                continue  # carries the generation date
            path = os.path.join(args.out, name)
            if not os.path.exists(path) or \
                    open(path, encoding="utf-8").read() != text:
                stale.append(name)
        if stale:
            print("stale packs:", ", ".join(stale))
            return 1
        print(f"packs up to date ({len(LANGS)} languages, "
              f"{manifest['known_english_keys']} known English keys)")
        return 0

    os.makedirs(args.out, exist_ok=True)
    for name, text in sorted(outputs.items()):
        with open(os.path.join(args.out, name), "w", encoding="utf-8") as fh:
            fh.write(text)
    print(f"{len(LANGS)} languages, {manifest['known_english_keys']} known "
          f"English keys, {len(files)} source files scanned, "
          f"{manifest['conflicting_keys']} conflicting keys "
          f"(most-common variant chosen, see manifest.json)")
    for lang in PACK_LANGS:
        c = manifest["counts"][lang]
        size = len(outputs[lang + ".js"].encode("utf-8"))
        print(f"  {lang}: {c['strings']} strings "
              f"({c['coverage_pct']}% of known keys), {size} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
