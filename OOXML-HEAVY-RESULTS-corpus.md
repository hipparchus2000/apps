# LenaOffice OOXML heavy testing — Phase 1 corpus results

Date: 29 Dec 2026. Worktree: `~/workspace/lenaoffice-ooxml-heavy`
(from apps origin/main `bada207`). Referee: LibreOffice
24.2.7.2 420(Build:2), headless. Nothing pushed or posted.

## What was built

`mobile-apps/scripts/check-ooxml-corpus.mjs` — self-contained,
deterministic, no network. It generates the corpus in a temp dir
(removed afterwards; pass a directory argument to keep it),
imports every file into the LenaWord / LenaSheet / LenaSlides
parsers (extracted from `office/*.html` in a vm, same pattern as
the existing `check-*.mjs` suites), spot-checks content with
per-feature probes, exports from the Lena apps, and uses
LibreOffice as referee in **both** directions:

1. Original foreign file → LibreOffice convert to txt (docx) /
   csv (xlsx) / odp (pptx): must succeed and contain the file's
   unique marker (proves the corpus file itself is valid and the
   marker really is in it).
2. Lena export → LibreOffice convert to txt/csv/odp (marker must
   survive) **and** to PDF (must succeed, `%PDF`, non-trivial
   size).

Run: `node mobile-apps/scripts/check-ooxml-corpus.mjs [workdir]`
(takes ~2 minutes, mostly LibreOffice batch conversions).
Requires `python3` with `python-docx` + `openpyxl` (both present
on this VM; `pptx` is **not** installed, so every .pptx is
LibreOffice-written from an ODP deck — see below) and `soffice`.

## Corpus: 66 files, 22 per format

- **.docx (22):** 16 generated with python-docx (headings 1–6,
  run formatting incl. colour/size/font/sub/superscript, bullet /
  numbered / nested list *paragraph styles*, tables, merged +
  multi-paragraph cells, hyperlinks + mailto, image, header/
  footer, alignment, quote/title styles, page break + landscape
  section, unicode, 200-paragraph document, table-only) and 6
  written by LibreOffice from HTML sources (table+list, CSS
  styles, nested lists, links, preformatted, 30-row table).
- **.xlsx (22):** 16 generated with openpyxl (types incl.
  datetime, formulas, styles, number formats, merge+freeze+
  filter, multi-sheet + hidden sheet, bar/line/pie/scatter
  charts, conditional formats incl. top-10, data validation +
  defined name + comment + hyperlink, image, errors, full
  26×50 grid + beyond-grid content, print settings + hidden
  row/col) and 6 written by LibreOffice from CSV/HTML sources.
- **.pptx (22):** all LibreOffice-written (Impress) from ODP
  decks: title/bullets, shapes, table, bar/line/pie charts,
  image, speaker notes, backgrounds, transitions, 5- and
  10-slide decks, unicode, long text, 20 shapes, blank slide,
  escaping, combinations. The ODP sources are built with
  LenaSlides' own ODP writer, so the *pptx writer* under test is
  LibreOffice's, but deck content originates from the Lena model
  — a limitation, listed under Unproved.

## Result

**ALL 475 PASS** (final run, exit 0). That is: 66/66 corpus
files generated, 66/66 read by LibreOffice with marker present,
66/66 imported by the Lena parsers without crashing with marker
and spot-checked content present, 66/66 Lena exports are valid
zips, 66/66 Lena exports read back by LibreOffice with marker
present, 66/66 Lena exports convert to PDF in LibreOffice, plus
the per-feature probes.

Existing suites still pass unchanged: check-office-ooxml 21/21,
check-word-docx2 45/45, check-sheet-xlsx2 51/51,
check-slides-pptx 74/74 (191 total).

## Bugs found by the corpus and fixed

Each fix is in `office/` and copied identically to `apps/` and
`mobile-apps/lena-office/www/content/` (md5-verified identical
for all three apps at the end of this phase). The corpus probes
are the regression tests (they failed before, pass after).

LenaWord (`richtext-editor.html`):

1. **List paragraph styles imported as plain paragraphs.**
   Word/python-docx write `List Bullet` / `List Number` styles
   with the numbering in styles.xml, not a `w:numPr` in the
   paragraph; the importer only looked for `w:numPr`, so lists
   silently became paragraphs. Now style-based lists import as
   `<ul>`/`<ol>` (level from the style suffix), and ordered
   lists are distinguished via numbering.xml `numFmt`.
2. **Ordered lists exported as bullets.** `htmlToDocx` always
   used the bullet numbering definition. It now detects the
   enclosing `<ol>`/`<ul>` and writes a decimal numbering
   definition for ordered items.
3. **Multi-paragraph table cells lost every paragraph after the
   first** (silent content loss). All cell paragraphs are now
   kept, joined with `<br>`.
4. **Subscript/superscript runs dropped** (`w:vertAlign` now
   imports as `<sub>`/`<sup>`).
5. **Title/Subtitle/Intense Quote styles** now map to
   `<h1>`/`<h2>`/`<blockquote>` instead of plain paragraphs.
6. **Paragraph alignment** (`w:jc`) now imports as
   `style="text-align: …"` and exports back to `w:jc`.

LenaSheet (`sheet.html`):

7. **openpyxl-written charts dropped.** openpyxl writes chart
   parts in the default namespace (`<barChart>`), the parser
   searched for the literal `<c:barChart`. Chart-type detection
   is now namespace-prefix-agnostic; bar/line/pie charts from
   openpyxl import with title and data.
8. **Column widths dropped both ways.** `<cols>` now imports to
   model pixel widths and exports back.
9. **Four silent losses now counted and reported** in
   `parseXLSX().dropped` and the import status line: cell
   borders, cell comments (legacy `xl/comments/commentN.xml`,
   `xl/commentsN.xml` and threaded comments), cell hyperlink
   targets, embedded images (`xl/media/*`).

Note on attribution: other Phase 1 streams were editing this
same worktree concurrently (matrix/first-run/fuzz). Their
changes — e.g. Sheet merges/freeze/AutoFilter/defined-names
crossing, Word header/footer/footnote/style-flattening notes,
Slides animations — are **not** claimed here, but the corpus
runs against the combined tree and passes on it. The corpus
probes for merges/freeze/filter/defined-name/header-footer
notes pass because of that combined state.

## Dropped features (reported, not silent — 16)

Final run: **silent losses = 0**. Everything below is either
counted in parser notes/`dropped`/`skipped` or is a known model
limitation recorded here:

- docx: run colour, run font size, run font family (flattened,
  counted in the "custom style/direct formatting flattened"
  note); nested list levels flattened to one level (counted);
  table cell merge span/colspan flattened (counted); header and
  footer text dropped (counted); page break / section layout
  not preserved (sections counted when >1).
- xlsx: cell borders (now counted), scatter chart (counted as
  dropped chart), data validation (counted), cell comment text
  (now counted), cell hyperlink target (now counted, text kept),
  embedded image (now counted).
- pptx: slide transition from the LibreOffice-written file not
  imported (fade/push in the source deck; either LibreOffice
  does not write it from ODP or the parser does not read LO's
  form — not distinguished; recorded, not silent in this list,
  but the parser itself gives no note for it).

## Unproved / not covered

- **Native Microsoft Office files**: no Word/Excel/PowerPoint-
  written files were available; writers tested are python-docx,
  openpyxl and LibreOffice 24.2.7.2 only. Real MS Office output
  (and Google Docs/Sheets/Slides exports) remain unverified.
- **pptx corpus origin**: decks start life in the LenaSlides
  model (ODP writer) before LibreOffice converts them, so
  PowerPoint-native constructs (SmartArt, grouped shapes with
  transforms, placeholders from real masters, animations,
  embedded OLE/video) are not exercised. Transition loss above
  may be an artefact of this route.
- **docx charts, footnotes/endnotes/comments/tracked changes as
  corpus files**: not generated (python-docx cannot write them
  easily); parser notes for them exist (concurrent stream) but
  this corpus does not prove them.
- **Visual fidelity**: the referee checks text/marker survival
  and PDF conversion success, not layout, pagination, fonts or
  rendering. No screenshots, no tablet/Pi test — Jeff's human
  test remains the release gate.
- **Scale limits**: one 200-paragraph doc, one full-grid sheet,
  10-slide deck; parser caps (zip entries, text chars, image
  bytes) are covered by the existing suites, not re-proved here.
- The corpus script depends on `python-docx`/`openpyxl` being
  installed; it fails loudly (not silently) if generation fails.
