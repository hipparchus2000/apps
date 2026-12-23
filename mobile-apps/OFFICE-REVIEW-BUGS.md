# LenaOffice review bugs — PAUSED

Jeff, 23 Dec 2026: wait until he finishes reviewing office before pushing changes, and wait before development on them. Record bugs only until Jeff says resume. No LenaSheet/office dev or pushes in the meantime.

## Recorded, not yet fixed
- LenaSheet (tablet): neither Fill works (Fill ↓ / Fill →; possibly also background/text colour fill — confirm on resume).
- LenaSheet (tablet): cannot select a range on the sheet (touch range selection / drag handles needed; HTML + Android backport when resumed).

## Diagnosis noted before pause (no code changed)
- Range selection is mouse-only: `mousedown` + `mouseover` in sheet.html; touch drag scrolls the container instead of extending selection, so Fill ↓/→ have no multi-cell range to act on, and single-cell fill copies from above/left (invisible/no-op at edges).
- Fix plan on resume: pointer events with touch drag + selection handles, fill down/right over selected range, colour fill check, regression tests, rebuild LenaOffice APK, email Jeff, push verified.
- LenaSheet sort up/down don't work.
- LenaSheet double-click cell type, single-click another type goes into first; single click should change insertion point.
- LenaSheet insert chart doesn't work.
- LenaSheet save should use OpenOffice format (.ods default).
- LenaSheet cells too small by default.
- LenaSheet insert chart doesn't work (repeated).
- LenaMath doesn't open, Jeff gets a store message.
- LenaDraw and LenaBase give store message instead opening.
- All LenaOffice apps should just open, no store message in test pack.
- All LenaOffice apps natively OpenOffice formats, no special formats. LenaBase needs .odb or honest plan.

## Resumed and fixed 23 Dec 2026 (Jeff: continue LenaOffice dev)
- Sheet: pointer/touch drag range selection, tap-to-edit, single click/tap commits editor and moves insertion point, bigger cells (132px x 40px), fill/sort feedback, sort auto-expands contiguous block, chart auto-range + inline errors, save always .ods.
- LenaMath/Draw/Base: all apps free/open in catalogue + launcher, no store message.
- Native OpenOffice formats only for saving: Word .odt, Sheet .ods, Slides .odp, Draw .odg, Math .odf, Base .odb (embedded HSQLDB, save+open; legacy special formats still open, Firebird .odb honest error).
