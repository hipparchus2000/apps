# LenaOffice OOXML heavy testing — Phases 3+5 (feature matrix + boundary/scale)

29 Dec 2026, tests-first per Jeff. Worktree `lenaoffice-ooxml-heavy`
(apps origin/main `bada207`). Suite:
`mobile-apps/scripts/check-ooxml-matrix.mjs` — **129/129 pass**.
Existing OOXML suites re-run after fixes: office-ooxml 21, word-docx2 45,
sheet-xlsx2 51, slides-pptx 74 = **191/191 pass** (no regression, no test
weakened). Nothing pushed or posted.

Classification per direction: **preserve** / **degrade-with-note** /
**drop-with-note** / **unsupported** (feature absent from the app model, so
it cannot originate on export). Export APIs return bytes only — there is no
notes channel on export, so an export-side "degrade" is silent by
construction and marked `degrade (silent)` below. Import notes are the
user-visible status/`notes`/`skipped`/`dropped` channels.

## Feature matrix

### LenaWord (.docx)

| Feature | Export | Import |
|---|---|---|
| Styles Heading1–6 / Quote / Normal | preserve | preserve |
| Custom paragraph styles, direct size/colour/font/highlight | unsupported (model: b/i/u/s only) | degrade-with-note (text kept, flattened, counted) |
| Numbering: bullet list | preserve | preserve |
| Numbering: ordered (decimal) list | preserve * | preserve * |
| Numbering: nested levels | degrade (silent, flattened) | degrade-with-note |
| Tables: merged cells (gridSpan/vMerge) + shading | degrade (silent, colspan/shading dropped) | degrade-with-note (cell text kept) |
| Headers / footers | unsupported | drop-with-note |
| Footnotes / endnotes | unsupported | drop-with-note |
| Comments | unsupported | drop-with-note (anchored text kept) |
| Track changes | unsupported | degrade-with-note (accepted as final: insertions kept, deletions dropped) |
| Fields (PAGE, TOC, …) | unsupported | degrade-with-note (cached result kept) |
| Sections | unsupported | degrade-with-note |
| Columns | unsupported | degrade-with-note (shown as one column) |
| Text boxes | unsupported | degrade-with-note (text extracted inline) |

\* Ordered-list export/import was fixed concurrently by the corpus agent in
the same worktree during this run; verified here, not claimed as this
suite's fix.

### LenaSheet (.xlsx)

| Feature | Export | Import |
|---|---|---|
| Merged cells | preserve † | preserve † |
| Freeze panes | preserve † | preserve † |
| AutoFilter + criteria (incl. contains via `*text*`) | preserve † | preserve † |
| Named ranges (workbook-level) | preserve † | preserve † |
| Data validation | unsupported | drop-with-note (counted in `dropped.dataValidations`) |
| Print setup (pageSetup/printOptions/headerFooter/pageMargins/Print_Area) | unsupported | drop-with-note (`dropped.printSetup`) |
| Array formulas | unsupported | degrade-with-note (formula text kept as plain formula, `dropped.arrayFormulas`) |
| Shared formulas | unsupported | degrade-with-note (master preserved, followers cached value + count) |
| External links | unsupported | degrade-with-note (formula kept, cannot resolve, counted) |
| 1900-system dates | preserve | preserve |
| 1904-system dates | n/a (export always 1900) | preserve † (serial +1462) |
| Error values (#DIV/0! etc.) | preserve | preserve |
| Rich text in cells (multi-run) | unsupported (one format per cell) | degrade-with-note (runs concatenated, `dropped.richText`) |

† Fixed in this run — before, export silently dropped merges/freeze/
filter/named ranges and import hardcoded `merges: []`, `namedRanges: {}`;
1904 dates imported 4 years early (2026-01-01 → 2021-12-31).

### LenaSlides (.pptx)

| Feature | Export | Import |
|---|---|---|
| Layouts / masters | preserve (single blank layout + master) | degrade-with-note (foreign layout/master set flattened, theme colours still read) |
| Grouped shapes | unsupported (model is flat) | degrade-with-note (flattened, geometry transformed) |
| Entrance animations (appear/fly-in/fade/zoom, click/with/after) | preserve † | preserve † |
| Other animation presets/classes | unsupported | drop-with-note |
| Transitions fade/push/wipe/dissolve | preserve † | preserve † |
| Other transitions (e.g. morph) | unsupported | drop-with-note |
| Media: images | preserve | preserve |
| Media: video/audio | unsupported | drop-with-note (poster image kept) |
| Media: OLE objects | unsupported | drop-with-note |
| Charts bar/line/pie | preserve | preserve |
| Charts other types (scatter…) | unsupported | degrade-with-note (kept as text placeholder) |
| Tables | preserve | preserve ≤20×10; degrade-with-note beyond † |
| Speaker notes | preserve | preserve |

† Fixed in this run — before, animations were dropped both ways silently,
dissolve exported identically to fade (both `fade thruBlk="1"`, re-imported
as fade), and table truncation at 20×10 was silent.

## Bugs found and fixed (office/ + apps/ + mobile copies, identical)

1. **Sheet**: merges/freeze/AutoFilter/named ranges now cross both ways
   (incl. `_xlnm._FilterDatabase` defined name — LibreOffice dropped the
   filter on rewrite without it, verified; with it LO preserves filter,
   merge, freeze and the named range). Import status notes name dropped
   validation/print/array/external/rich-text counts; named ranges are
   actually loaded into the workbook (were discarded).
2. **Sheet**: 1904 date system honoured on import.
3. **Sheet**: foreign `&#xD800;` entity imported as a raw lone surrogate;
   now U+FFFD.
4. **Word**: import silently swallowed headers/footers, footnotes,
   comments, tracked changes, fields, sections/columns, custom styles/
   direct formatting, ordered/nested numbering, merged/shaded table cells
   and text boxes. All now counted and noted; text-box text is extracted
   inline (previously the block regex also swallowed text after the box).
5. **Word**: lone surrogates were written as CESU-8 (invalid UTF-8/XML)
   by `encodeUTF8` and decoded back by `decodeUTF8`; both now use U+FFFD.
   Affects .docx and .odt export.
6. **Slides**: entrance animations exported as preset timing and imported
   back (preset IDs appear 1 / fly-in 2 / fade 10 / zoom 23 verified
   against LibreOffice 24.2 conversion to .odp: `ooo-entrance-fade-in`,
   `ooo-entrance-fly-in`); unknown presets noted.
7. **Slides**: fade vs dissolve distinguished both ways.
8. **Slides**: video/audio, multi-layout/master decks and table
   truncation now noted instead of silent.
9. **Slides**: a maximum-size deck could not re-import its own export —
   500 slides with notes = 2013 zip parts > `PPTX_LIMITS.zipEntries`
   2000. Cap raised to 8192 so it clears the largest deck the 500-slide
   cap allows (slide+rels+notes+notes-rels = 2000 before media/charts).

First run of the new suite against unfixed code: 34 failures (90 pass),
which is the evidence list above.

## Boundary (limit−1 / limit / limit+1, caps not in earlier suites)

All behave as capped/rejected-with-note as designed:

- Word: image alt 1023/1024/1025 → capped 1024; link tooltip
  511/512/513 → capped 512; h1/h6 preserve, h7 plain.
- Sheet: sheets 63/64/65 → 64 + truncated flag; cell text
  32766/32767/32768 → capped + flag; shared strings
  99999/100000/100001 → last rejected; zip entries 511/512/513 → last
  rejected; conditional formats 255/256/257 → kept 256; style fonts
  8191/8192/8193 → last rejected; grid Z50 in, AA50/A51 truncated+flag
  (grid is 50×26); input 32 MiB+1 rejected; declared part 16 MiB+1 and
  declared total 64 MiB rejected (patched central directory, guard
  tested without allocating); sheet name 32 → 31 on export.
- Slides: group depth 9/10/11 → depth 11 dropped+note; table
  19×9/20×10/21×11 → capped 20×10+note; total text
  249/250/251 × 20000 chars → last rejected (5,000,000 cap); declared
  part 32 MiB+1 rejected; declared slide XML 16 MiB+1 → oversized-part
  path. (Slides/elements/text-chars/entries boundaries already covered
  by check-slides-pptx; image/link caps by check-word-docx2.)

## Scale (this VM, Node main-realm; heap includes earlier suite fixtures,
so treat heap as indicative, timings comparable within the run)

| Case | Result |
|---|---|
| Sheet import 10,000-row foreign .xlsx (1.24 MB zip) | 388 ms, 50 rows kept, truncated flagged |
| Sheet import 100,000-row foreign .xlsx (12.8 MB zip) | 3,515 ms, 50 rows kept, truncated flagged |
| Sheet export full 50×26 grid (1,300 cells, formulas) | 36 ms, round-trips 1,300 cells |
| Word export 10,000 paragraphs + 1,000-row table | 796 ms → 2.67 MB .docx |
| Word import that .docx | 1,713 ms, 10,000 paragraphs + table intact |
| Slides export 500 slides (notes, transitions, animations) | 180 ms → 3.32 MB .pptx |
| Slides import that .pptx | 896 ms, 500 slides, notes/animations intact |

Sheet scale is bounded by design: the grid is 50×26, so a 100k-row
workbook imports its first 50 rows and says so (`truncated`). Parse cost
is still paid for the whole file (~3.5 s at 100k rows) because truncation
happens per-cell after XML scan.

## Unicode and float precision

- RTL (Hebrew/Arabic), emoji ZWJ family, combining accent: round-trip
  exactly in all three formats, export and foreign import.
- Lone surrogates: export → U+FFFD in all three (Word fixed, above);
  foreign surrogate/out-of-range entities → U+FFFD (Word, Sheet fixed).
- Sheet floats round-trip as typed decimal strings: `0.1`,
  `0.30000000000000004`, `1e21` → `1e+21`, `5e-324` (min subnormal),
  `3.141592653589793` exact; `9007199254740993` → `9007199254740992`
  (2^53+1, IEEE-754 rounding, visible not silent);
  `123456789.123456789` → `123456789.12345679`; `-0` → `0`.

## LibreOffice cross-check (24.2.7.2)

Sample .docx/.xlsx/.pptx built by the apps convert to PDF cleanly.
LO rewrite of the .xlsx preserves merge A3:B3, freeze pane, AutoFilter
`greaterThan 2` and defined name QTY. LO conversion of the .pptx to
.odp carries the fade/fly-in entrance presets. Native Microsoft Office
remains unverified (no copy available).

## Unproved / not covered

- Native MS Word/Excel/PowerPoint rendering of the new exports
  (merges/filter/defined names/timing) — LibreOffice-verified only.
- Sheet chart caps (chartsPerSheet 64, seriesPerChart 16, chartPoints
  1000) boundary triplets not exercised; cond/style/shared-string caps
  were. Word zip entry-count cap: none exists in `readZipEntries`
  (only per-entry 100 MiB / total 200 MiB uncompressed guards) — a
  many-tiny-parts .docx is bounded by those byte guards, not a count.
- Slides `imageBytes` 16 MiB boundary not exercised with a real image
  (declared-size guard exercised via slide XML instead).
- Export-side silent degrades remain where the model cannot originate
  the feature and export has no notes channel (Word nested lists,
  table colspan/shading). Fixing those needs a model change or an
  export-notes API, not a test.
- Concurrent agents edited the same worktree (corpus/fuzz/first-run);
  app copies were re-checked identical (office = apps = mobile) at the
  end of this run, but later edits by those agents are theirs to sync.
