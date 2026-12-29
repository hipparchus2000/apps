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
