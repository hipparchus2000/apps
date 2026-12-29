# LenaOffice OOXML heavy testing — results 29 December 2026

Roadmap step 2 (tests first, before TypeScript migration), Jeff approved
29 Dec 2026. Base: GitHub apps main `bada207`. LibreOffice 24.2.7.2.
Native Microsoft Office: **unverified** (see gap below). Jeff tablet test
remains the human release gate.

## Phase 0 — canonical tree
GitHub apps main already contained OOXML (`85d94d7`, 23 Dec); the stale
tree was the local `apps-repo` checkout (old origin, unpushed local
commits, dirty cosmetic spacing stubs — left untouched). Work done in a
clean worktree from main; existing suite 191/191 there before changes.

## Gate (Phase 6)
One command: `node mobile-apps/scripts/check-ooxml-gate.mjs`
(`--quick` skips corpus). Fixtures generated deterministically/seeded by
each suite, so the gate survives the TypeScript migration: point suites
at the single-file output, same checks must pass. Final run 29 Dec:
**all 8 suites pass** — 21+45+51+74 existing, 87 first-run, 129 matrix,
4,170 fuzz, 475 corpus = **5,052 checks**.

## Phase 1 — corpus (475 pass)
66 files, 22/format (python-docx, openpyxl, LibreOffice-written),
LibreOffice referee both directions, marker+feature probes, PDF convert.
Silent losses found and fixed: Word list styles/ordered numbering,
multi-paragraph table cells, sub/superscript, alignment; Sheet chart
namespace, column widths; borders/comments/hyperlinks/images now counted
in `dropped`. Detail: OOXML-HEAVY-RESULTS-corpus.md.

## Phase 3+5 — matrix, boundary, scale (129 pass)
Per-format preserve/degrade-with-note/drop-with-note matrix; 34 first-run
failures fixed (Sheet merges/freeze/filter/named ranges, 1904 dates;
Word silent drops now noted, text-box text extracted, lone surrogates;
Slides animations, dissolve≠fade, 500-slide deck vs own zip cap).
Scale: 100k-row sheet import 3.5s (50-row grid by design), 500-slide
export 180ms/import 896ms. Detail: OOXML-HEAVY-RESULTS-matrix.md.

## Phase 4 — fuzz/security (4,170 pass; 20,850 over 5 seeds)
Seeded structure-aware mutations; no hang/uncaught/fetch/pollution.
10 bug classes fixed: lying-size zip bombs (streaming capped inflate),
quadratic regex/XML parsers, catastrophic backtracking, duplicate parts,
DOCTYPE ENTITY/SYSTEM/PUBLIC rejection, absurd-count scans, decodeUTF8
quadratic. Detail: OOXML-HEAVY-RESULTS-fuzz.md.

## First-run notice + terms
Wired into both launchers (mobile + web), exact approved wording,
show-once localStorage flag, dismissible, terms from notice and About,
document apps untouched so work is never blocked. 87 checks pass.

## Unproved / gaps
- **Native MS Office (Phase 2)**: never opened in Word/Excel/PowerPoint.
  Route needed from Jeff: Microsoft 365 web (free tier) upload-and-open
  per format, or an Office install/VM. Until then: "LibreOffice-verified,
  native Office unverified".
- Real MS/Google-written corpus files: 0. SmartArt, grouped transforms,
  OLE/video, tracked changes in corpus: unexercised.
- Browser DOMParser/sanitizeHTML surface; tablet visual + WebView
  localStorage persistence: Jeff gate.
- Export-side degrades are silent by construction (no notes channel).

## Readiness for roadmap step 3 (TypeScript)
Ready: behaviour is pinned by 5,052 deterministic checks incl. corpus,
fuzz seeds and matrix; single-file output can be gated identically.
Migration must keep office/apps/mobile copies byte-identical or replace
that check with a build-output identity check.
