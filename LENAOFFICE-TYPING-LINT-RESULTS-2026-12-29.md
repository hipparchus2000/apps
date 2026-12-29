# LenaOffice strong typing / lint / static analysis — 29 Dec 2026

Jeff approved 29 Dec 2026. Base 10bf199 (branch lenaoffice-ts-20261229).
No behaviour change intended; see Emit proof and Gate below.

## Type errors per editor (tsc 7.1.2, pinned)

| editor | before (non-strict) | after | strict before | strict after |
|---|---|---|---|---|
| base | 118 | 0 | 844 | 572 (ratchet) |
| calc | 7 | 0 | 130 | **0, strict-gated** |
| draw | 193 | 0 | 783 | 388 (ratchet) |
| math | 120 | 0 | 483 | 270 (ratchet) |
| richtext-editor | 240 | 0 | 1436 | 1064 (ratchet) |
| sheet | 219 | 0 | 1329 | 1056 (ratchet) |
| slides | 128 | 0 | 767 | 581 (ratchet) |
| total | 1025 | **0** | 5772 | 3931 |

`node office/check-types.mjs` gates non-strict 0 for all, strict 0 for
calc, and the strict ratchet for the rest (`office/type-baseline.json`).
`office/tsconfig.calc.json` is the strict config for calc. Next strict
editor by size: math (270).

How: optional parameters where callers omit them (327 arity errors);
class field declarations; `LenaControl` form-control union type in
`globals.d.ts` (146 casts at DOM boundaries, property names/types still
checked — not `any`); generated structural types for incrementally-built
object bags (187 properties, 63 `any`); `LenaAndroid` bridge,
canvas-prototype i18n flag, `LenaFmt` declared; shared i18n script
(`*.0.ts`, identical code in all 7) and download shim (`*.2.ts`) typed
properly, which cut every editor's strict count. Explicit `: any`
annotations in src: 70 (plus `any[]` bags); strict work on the other
editors is where those should fall.

Determinism fix: build/check previously fetched unpinned
`npx -p typescript`; now pinned `typescript@7.1.2`
(`office/package.json` devDependencies, dev-only, nothing ships).

## Lint

Biome 2.6.12 (`office/biome.json`, `node office/lint.mjs`), chosen over
ESLint+typescript-eslint because typescript-eslint 8.79 hard-fails on
TypeScript 7.1 ("does not support TS 7.0") and a side-by-side older
compiler invites skew; type-aware checks are tsc's job. Config mirrors
the repo ESLint policy (14 Dec 2026): correctness only, formatter off,
deliberate idioms (empty catch, `== null`, bitwise zip code, `var` in
classic scripts, assign-in-while) not flagged. Existing root
`eslint.config.mjs` still covers plain JS elsewhere.

Raw Biome correctness+suspicious: 3,818 diagnostics, mostly deliberate
patterns (1,537 noVar, 426 inner declarations, 405 evolving types,
257 bitwise, 127 Qwik rule, …). With the policy config: **0 errors,
271 warnings** (ratcheted in lint.mjs): 220 unused variables +
41 unused parameters (verified: HTML `onclick` handlers, legacy
compat helpers, catch bindings), 5 noLoopFunc (let/const closures,
safe), 4 sort-without-comparator (string keys), 1 hasOwnProperty
(already the safe `.call` form).

## Bugs / dead code found and fixed

No behavioural bugs found. Dead code removed (behaviour identical):
calc `operationStack`/`valueStack` (written, never read); sheet
`autosaveOK` (written, never read — the `dirty` flag is what
beforeunload checks, comment kept). Minor warnings cleared: 3×
parseInt radix in calc. Type-confusion sites made explicit with
provably identical coercions: `dataset.x = String(n)`,
`setAttribute(..., String(n))`, input `.value = String(n)`,
`isNaN(Number(action))`, `isNaN(d.getTime())`. Regression proof is
the full gate below plus check-types/lint ratchets; no new test file
was added because no behaviour changed.

Complexity (approx, next-function heuristic): 1,179 functions, median
11 lines. Largest: sheet buildXLSXEntries ~530 lines, parseXLSX ~356,
buildODSEntries ~326; slides convertShape ~324, convertNode ~282;
sheet evalCall ~317. OOXML converters are the complexity hotspots;
not refactored here (behaviour-change risk, separate stream).

## Emit proof / gate

Single-file HTML copies byte-identical across office/, apps/,
mobile-apps/lena-office/www/content/ for all 7 editors;
`node office/build.mjs --check` passes (deterministic, same md5s on
re-run). Emit diff vs 10bf199 is only: arrow-function parentheses,
one comment, dead-code removal, and the identical-coercion String()/
Number() calls above. Math and slides emit was byte-identical until
the shared i18n/shim typing, after which only the same paren class of
change applies.

Full gate `node mobile-apps/scripts/check-ooxml-gate.mjs`:
**GATE ALL 8 SUITES PASS** (5,052 checks, incl. corpus 475 with
LibreOffice referee), 29 Dec 2026.

## Unproved / deferred

Strict for base/draw/math/richtext-editor/sheet/slides (ratcheted,
counts above); 271 lint warnings (above); native MS Office still
unverified; tablet test still Jeff's release gate. Not pushed —
parent coordinates.

## Addendum — richtext-editor + calc warnings-as-errors (29 Dec 2026)

Jeff authorised 11:10 GMT 29 Dec 2026; branch lenaoffice-warn-c, base
f909e10. Scope: `office/src/richtext-editor.*.ts`, `office/src/calc.*.ts`
plus the ratchets that lock the result in.

- Strict tsc (7.1.2): richtext-editor **1064 -> 0**, now strict-gated
  (`office/type-baseline.json`, new `office/tsconfig.richtext-editor.json`);
  calc strict stays **0**. Non-strict stays 0 for all 7 editors
  (`node office/check-types.mjs` pass; other editors' strict ratchets
  unchanged: base 572, draw 388, math 270, sheet 1056, slides 581).
- Biome (2.6.12): scoped files **91 warnings -> 0** (0 errors throughout);
  full `office/src` **271 -> 180** warnings, ratchet in `office/lint.mjs`
  lowered to 180. How: unused catch bindings dropped (`catch {}`),
  genuinely unused parameters renamed with `_` prefix, and the 37
  template `onclick` handlers (34 richtext-editor, 3 calc — verified
  against the templates, none deleted) explicitly registered on
  `window` so the linter sees the use the HTML makes of them.
- Explicit `any` in the six scoped files: **removed, none left** (canvas
  prototype wrapper in the shared i18n script now typed via
  `CanvasRenderingContext2D & Record<string, unknown>`; richtext-editor
  object bags replaced by domain interfaces — BibEntry, PageSetup,
  PdfBlock union, ODT/DOCX contexts, etc. — with untrusted file/draft/
  BibTeX input entering as `unknown` and normalised at the boundary).
  No suppressions added (no biome-ignore / ts-ignore / ts-expect-error).
  `globals.d.ts` still declares `any` for host globals (out of scope).
- No behaviour change intended: emit diff is type-erasure plus
  null-guards on paths that previously threw, `catch {}` bindings,
  `_`-renamed parameters, handler registration, and identical-value
  coercions. Note the shared i18n (`*.0.ts`) and download-shim
  (`*.2.ts`) copies in calc/richtext-editor now diverge from the other
  five editors' copies (theirs still carry the catch/parameter
  warnings counted in the remaining 180); applying the same mechanical
  fixes there is the obvious follow-up when those editors go strict.
- Build: `node office/build.mjs` + `--check` pass; calc/richtext-editor
  HTML byte-identical across office/, apps/,
  mobile-apps/lena-office/www/content/ (md5 calc
  515df8993568fa78e5e4468ca17a0537, richtext-editor
  5fe0712ef65e5cb865b497269cfade08).
- Gate: `node mobile-apps/scripts/check-ooxml-gate.mjs`
  **GATE ALL 8 SUITES PASS** (5,052 checks, corpus 475 with LibreOffice
  referee), same count as base.
- Residue: strict + warnings for base/draw/math/sheet/slides (above);
  native MS Office still unverified; tablet test still Jeff's release
  gate. Not pushed — parent coordinates.

## Warnings-as-errors integration (29 Dec 2026, final)

Merged warn-a c5c0c90 + warn-b 585a802 + warn-c 4c3c102 (48af981) with
the five proof-gap fixes a8307f6. Conflicts in
office/src/{draw,math,richtext-editor,sheet,slides}.1.ts and the
richtext HTML copies resolved by keeping the strict-typed versions and
re-applying the five fixes typed (truncated zip central-directory
entry rejected in draw/math/richtext/sheet/slides, base already had
it; EOCD comment-length mismatch no longer falls back; capped inflate
with 64 KiB bounded chunks in base/draw/math/richtext/sheet/slides;
xlsx sheet-name dedupe suffix fits 31 chars; non-finite formula result
is #VALUE!). HTML regenerated by office/build.mjs, never hand-merged;
--check clean, copies byte-identical in office/, apps/,
mobile-apps/lena-office/www/content/.

Enforcement: office/lint.mjs WARNING_BASELINE 180 -> 0; all six Biome
"warn" rules -> "error" in office/biome.json (lint 0 errors /
0 warnings); office/type-baseline.json every editor strict:true,
strictErrors 0 (base 572, calc 0, draw 388, math 270,
richtext-editor 1064, sheet 1056, slides 581 all -> 0);
office/check-types.mjs strict-gates every editor and refuses a
non-strict/non-zero baseline (all 7 editors errors 0, strict 0).
globals.d.ts: every `any` removed -- LenaOSHost, LenaI18n,
LenaOfficeDownloadFn, LenaWindowHandler for the 37 template handlers,
LenaAppSurface for DrawApp/MathApp/RichTextEditor/SheetApp/
LenaWriterPdf, module {exports: Record<string, unknown>}, LenaFmt
index string|boolean|number|undefined, Window index signature gone.
Any-type grep over office/src: zero (the word remains only in English
comments, a local variable name, i18n strings and step="any").
No suppressions anywhere (no ts-ignore/ts-expect-error/biome-ignore).

fastts (~/workspace/fastts-prototype, Lean-checked verifier, ratchet
baseline): 19 warnings on this tree (15 innerHTML-dynamic, 4
src-dynamic; parseInt radix and href already 0, any-type only in
globals) -> **0 warnings, 0 errors** under --strict; ratchet vs
baseline-lenaoffice-2026-12-29.json OK (any-type 96->0,
innerHTML-dynamic 15->0, src-dynamic 4->0). Fixes: richtext
innerHTML sinks wrapped in the existing allowlist sanitizeHTML
(generated TOC id="toc" now kept by the sanitiser); base/math HTML
builders renamed sanitize* only after audit proved every dynamic
interpolation esc()/previewText/xmlEscape/numeric/literal (recorded
in source comments), with esc() added where audit found gaps
(column type x2, type options, row indices, report date/length);
real sanitizeImageSrc validators at all four src sinks (draw:
data:image base64/blob/http(s)/relative only, also applied at
.jdraw load, ODG and SVG import; slides: validated data: URI only;
richtext: isSafeUrl image rules, raster data: list extended to
bmp/avif). Audit also found and fixed an unescaped bibliography
year interpolation (12-char slice could carry markup) -- now
escapeHTML(year).

Gate: node mobile-apps/scripts/check-ooxml-gate.mjs **GATE ALL
9 SUITES PASS, 5,082 checks** (office-ooxml 21, word-docx2 45,
sheet-xlsx2 51, slides-pptx 74, first-run 87, matrix 129, fuzz
4,170, proof-gaps 30/30, corpus 475). check-base-odb.mjs separately
47/47. Residue: native MS Office unverified; tablet test is Jeff's
release gate; fastts contracts still 0 clauses (census only);
empty-catch census 86 and loose-equality 36 are fastts census, not
warnings. Committed locally, not pushed -- parent coordinates.
