# Shared language packs

One language pack per language, shared by every app, loaded on demand.
English is embedded in each page (the source text itself) and is the
fallback whenever a pack or the loader cannot load. This replaces the
per-app embedded `STRINGS` + `PHRASES` tables (~27 KB raw in every app).

## Files

| File | What |
|---|---|
| `loader.js` | Dock + translation engine, shared and cached across apps. |
| `packs/<lang>.js` | Generated pack: `strings` (full sentences) + `phrases` (fallback vocabulary), English key → translation. |
| `packs/manifest.json` | Counts, source, translation conflicts. |
| `generate_packs.py` | Rebuilds packs from a tree of apps with embedded tables. |
| `migrate.py` | Rewrites one app from embedded tables to loader + embedded English list. |
| `test_pilots.mjs` | Headless proof for the Hangman + Notes pilots. |

Languages today (11): en es de fr pt it nl pl ru zh ja — 1,141 string keys
(union of all 70 apps with tables) + 104 phrase keys, complete in every
language. English has an intentionally empty pack; no pack is fetched
for English.

## How a migrated app looks

```html
<script>window.LenaosI18nEn=["...English strings this app uses..."];</script>
<script src="../i18n/loader.js" onerror="console.warn('[lenaos-i18n] ...')"></script>
```

The loader path is relative to the app, so app URLs/favourites do not
change. The loader finds `packs/` next to itself (override with
`data-base="<i18n dir url>"` on the script tag if it is served oddly).

Behaviour preserved from the embedded engine: blue-globe dock (same
markup/CSS), `localStorage` key `lenaos-lang`, desktop-language
detection, `window.lenaosI18n` (`language`, `setLanguage`, `translate`,
plus `requestedLanguage`, `languages`, `ready`), `lenaos-languagechange`
event, canvas `fillText`/`strokeText`/`measureText` translation,
MutationObserver for dynamic text, `{n}` numeric templates, phrase
fallback. Mark user content with `data-i18n-skip` so it is never
translated.

Deliberate changes:

- `?lang=de` now wins over the stored preference for that view (it was
  ignored when a preference existed); it does not overwrite the stored
  preference — only picking from the dock persists.
- `document.documentElement.dir` is set (`rtl` for ar/he/fa/ur).
- The dock's aria-label/title follow the loaded language.
- On pack failure the page stays in English, `html lang` stays `en`, a
  labelled `[lenaos-i18n]` console warning names the pack and URL, and
  picking a language again retries. The event detail carries
  `{language, requested, fallback}`.

## Offline / file://

Packs are `.js` loaded with a script tag, not `fetch`/JSON, so they work
from `file://` when the `i18n/` folder sits alongside the apps — a
downloaded tree keeps working in every language. A lone copied HTML file
has no loader: it renders in embedded English, logs the labelled
warning, and the app itself works (no dock). Service workers should
precache `../i18n/loader.js`; packs are then cached on first use by a
cache-first fetch handler (see Notes SW v5).

## Coordinator workflow

```sh
# 1. Regenerate packs BEFORE migrating apps (source must still have tables)
python3 i18n/generate_packs.py --source <tree-with-embedded-tables>
python3 i18n/generate_packs.py --check          # packs match source?

# 2. Migrate apps one by one (claim each in apps_testing.sqlite first)
python3 i18n/migrate.py path/to/app.html --version 1.02 --dry-run
python3 i18n/migrate.py path/to/app.html --version 1.02
#    --src LIVE.html --out files/path/to/app.html   # deliver elsewhere
#    --add                                          # app never had i18n

# 3. Proof
PILOT_ROOT=<tree-root> node i18n/test_pilots.mjs [evidence-dir]
```

`migrate.py` is idempotent and refuses files with no embedded block
unless `--add`. It bumps the live `data-app-version` stamp in place
(preserving its styling and the Report-bug link next to it).

## Adding languages (towards ~30, incl. Arabic + Hebrew RTL)

1. Get translations into the source tables (or extend the generator to
   ingest the fix-programme `translations/<lang>.json` files).
2. `generate_packs.py` picks new languages up automatically.
3. Add the code to `LANGS` and a label to `FLAGS` in `loader.js`
   (ar/he labels are already noted there). RTL `dir` is automatic;
   check dock/ribbon mirroring and bidi in strings when ar/he land.

## Sizes (1 Jan 2027 pilots, live-main base)

| | Before | After | |
|---|---:|---:|---|
| Hangman | 49,998 | 9,261 | −81% |
| Notes | 58,635 | 17,917 | −69% |
| loader.js (shared, cached) | — | 17,071 raw / ~6.2 KB gzip | once for all apps |
| one pack, e.g. es | — | 69,832 raw / ~27.7 KB gzip | once per language, all apps |

English users download no pack. A non-English user pays one pack once;
every app after that is smaller than before. Packs are the union of all
apps' strings, so they are bigger than one app's old table — if that
ever matters, split common vs per-app keys, but measure first.
