# Shared language packs

One language pack per language, shared by every app, loaded on demand.
English is embedded in each page (the source text itself) and is the
fallback whenever a pack or the loader cannot load. This replaces the
per-app embedded `STRINGS` + `PHRASES` tables.

## Files

| File | What |
|---|---|
| `loader.js` | Dock + translation engine, shared and cached across apps. |
| `packs/<lang>.js` | Generated pack: `strings`, English key → translation. |
| `packs/manifest.json` | Counts, coverage, translation conflicts. |
| `generate_packs.py` | Rebuilds packs (see sources below). |
| `supplemental.json` | Hand-kept translations the tables missed (dock/report-bug labels, one-language-only strings). |
| `migrate.py` | Rewrites one app from embedded tables to loader + embedded English list. |
| `test_pilots.mjs` | Headless proof for the Hangman + Notes pilots (incl. Arabic/Hebrew RTL). |

Languages (30): en es de fr pt it nl pl ru zh ja ar bn cs da el fi he
hi hu id ko no ro sv th tr uk ur vi. Arabic, Hebrew and Urdu are RTL
(`dir="rtl"` is set automatically). English has an intentionally empty
pack; no pack is fetched for English.

Coverage (1 Jan 2027, 6,363 known English keys): the original 11
languages are complete (100%); the 19 newer languages carry the
1,194-string core plus supplemental strings (1,221 keys, 19.2%) and
fall back to clean embedded English for the rest — there is
deliberately **no phrase-substitution fallback**, which garbled
untranslated sentences. Translation is exact-match, numeric-template
(`{n}`) or string-template (`{s}`/`{t}`/`{u}` captures, themselves
translated only on an exact/template hit, so user content and
filenames are never mangled).

Storm Pier is the exception: it is a separate single-file repo
(`playable/stormpier3.html`), so its HUD/menu table for the original
11 languages stays embedded in that file with the same
exact/template semantics.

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
MutationObserver for dynamic text, `{n}`/`{s}` templates. Mark user
content with `data-i18n-skip` so it is never translated. Inside `<pre>`
only exact/numeric matches translate; textareas get placeholder/title
translation only.

Deliberate changes from the embedded engine:

- `?lang=de` wins over the stored preference for that view; it does not
  overwrite the stored preference — only picking from the dock persists.
- `document.documentElement.dir` is set (`rtl` for ar/he/ur).
- The dock's aria-label/title and Auto chip follow the loaded language.
- On pack failure the page stays in English, `html lang` stays `en`, a
  labelled `[lenaos-i18n]` console warning names the pack and URL, and
  picking a language again retries. The event detail carries
  `{language, requested, fallback}`.

## Offline / file://

Packs are `.js` loaded with a script tag, not `fetch`/JSON, so they work
from `file://` when the `i18n/` folder sits alongside the apps — a
downloaded tree keeps working in every language. A lone copied HTML file
has no loader: it renders in embedded English, logs the labelled
warning, and the app itself works (no dock). Service workers precache
`../i18n/loader.js`; packs are then cached on first use.

## Regenerating packs

```sh
python3 i18n/generate_packs.py [--translations DIR]
python3 i18n/generate_packs.py --check
```

Sources, lowest to highest precedence: existing packs in `packs/`
(after migration the packs are the record of the phase-2/3
translations, so regeneration is lossless), embedded tables in any
not-yet-migrated app HTML, `<lang>.json` translation packs from
`--translations`, then `supplemental.json`. When apps disagree on a
translation the most common variant wins and the conflict is recorded
in `packs/manifest.json`.

To add strings: add the English to the app (and its `LenaosI18nEn`
list), add translations to the translation packs or
`supplemental.json`, regenerate. To add a language: add its
`<lang>.json`, generate its pack, add the code to `LANGS` and a native
label to `FLAGS` in `loader.js`.

## Migrating an app

```sh
python3 i18n/migrate.py path/to/app.html --version 1.02 --dry-run
python3 i18n/migrate.py path/to/app.html --version 1.02
#    --add    # app never had an i18n block
```

`migrate.py` is idempotent, refuses files with no embedded block
unless `--add`, and keeps the version stamp and Report-bug link in
step when `--version` is given. LenaOffice editors are built from
`office/templates/` + `office/src/`; their templates carry the loader
block and there is no embedded-table source file any more.

## Sizes (1 Jan 2027, full migration)

105 app/index HTML files: 14,174,407 → 6,836,014 bytes (−52%) before
the shared loader/packs. `loader.js` is ~19 KB raw, fetched once and
cached across apps; English users download no pack. A pack for one of
the original 11 languages is ~0.5 MB raw (~0.2 MB gzip) once per
language for all apps; a newer-language pack is 65–104 KB raw.
Per-app before/after and per-pack sizes are in the fix-programme
evidence for the migration stream.
