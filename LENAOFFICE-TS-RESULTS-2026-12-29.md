# LenaOffice TypeScript migration — roadmap step 3, 29 Dec 2026

Jeff go-ahead 10:38 GMT 29 Dec 2026. Base e695861 (apps main fda63a1,
tree-identical).

## What changed
- All 7 editors (base, calc, draw, math, richtext-editor, sheet, slides):
  inline scripts extracted to `office/src/<editor>.<n>.ts` (22 files,
  28,613 lines), HTML shells in `office/templates/`.
- `node office/build.mjs` compiles TS (ES2020) and splices into
  single-file HTML; copies byte-identical in office/, apps/,
  mobile-apps/lena-office/www/content/. `--check` rebuilds and verifies
  identity (deterministic: same md5s on re-run).
- `office/src/globals.d.ts` types LenaOS/host globals.
- `node office/check-types.mjs`: type-error ratchet vs
  `office/type-baseline.json`.

## Honest state of typing
Mechanical extraction, NOT fully typed. strict/noImplicitAny off.
1,025 tsc errors remain (base 118, calc 7, draw 193, math 120,
richtext-editor 240, sheet 219, slides 128), mostly HTMLElement
property access and cross-script globals. Ratchet ensures the count
only falls; typing editors properly is incremental follow-on work,
calc first (7). Do not claim "fully typed".

## Verification
- Full gate `node mobile-apps/scripts/check-ooxml-gate.mjs`:
  **ALL 8 SUITES PASS** (5,052 checks) on built output, 29 Dec 2026.
- Build --check pass; check-types pass at baseline.
- No behaviour change intended; emit reformats JS (indent), gate is
  the behaviour proof.

## Unproved
Native MS Office still unverified (Jeff route needed); tablet test
still Jeff release gate; browser visual check of rebuilt editors not
done. Build needs network/npx typescript until devDependency pinned
in a package.json (follow-on).
