# LenaGames + LenaOffice — mobile productisation

Built 22 Dec 2026 from Jeff's instruction: productise the HTML5 programs as
Android and iOS store items; build now. Apple Developer/TestFlight/iOS
submission is FROZEN (Jeff 22 Dec 2026): committed, timing undecided —
only unfreeze when a few products are ready and the pipeline is full of
ideas. No Apple subscription/purchase/submission until Jeff unfreezes it;
iOS build artefacts may still be prepared.

## What exists

Two Capacitor apps (native shell, bundled offline HTML5, no account, no ads,
no subscription), per `~/workspace/your_files/mobile-steam-plan/PLAN.md`:

| App | ID | Content | Model |
|---|---|---|---|
| LenaGames | `uk.co.lenaosteam.games` | 28 games in one grouped list (search only, no filters) | one bundle, every game just works — no unlock, no free/locked labels (Jeff, 23 Dec 2026) |
| LenaOffice | `uk.co.lenaosteam.office` | LenaWord/Sheet/Slides/Calc free; Draw/Math/Base Pro | one-off Pro unlock (`lena_office_pro_unlock`) |

- Store-safe renames applied in catalogue: Scrabble → **Word Board**.
  Swans (deleted) and Judge (removed from user lists) excluded.
- BSD/text games included in a "BSD / text" category; touch audit still owed
  per game before submission (keyboard-only titles may need on-screen controls
  or exclusion).
- Android back button, safe-area insets, favourites/recent persistence wired.
- Entitlement is a local flag today; wire Play Billing / StoreKit non-consumable
  IAP + restore at submission. Locked items never fake a purchase.

## Content sync (needs Jeff's go-ahead)

`scripts/sync-content.mjs` copies the single-file HTML from the apps repo
(`APPS_REPO`, default `~/workspace/apps-repo`) into each `www/content/`
per `catalogue.json`, failing loudly on missing files. It was **not run**
on 22 Dec: the cloned apps checkout failed an execution-risk check, so its
code was not run or copied in that session. One approval from Jeff, then:

```sh
cd lena-games  && npm run sync && npx cap sync
cd ../lena-office && npm run sync && npx cap sync
```

CI (`.github/workflows/android.yml`) does the same from a fresh
`hipparchus2000/apps` checkout, so GitHub builds are complete without
touching the local clone.

## Build

Android (JDK 21 + Android SDK):
```sh
cd lena-games/android && ./gradlew assembleDebug bundleRelease
```
iOS (FROZEN, timing undecided): `.github/workflows/ios.yml` on macOS
runners; needs Apple Developer account ($99/yr), signing secrets, Small
Business Program enrolment before first sale (15% vs 30%). Do not buy
the subscription until Jeff unfreezes it (gate above).

## Store gates, in order

1. Jeff approves content sync; touch audit on Redmi A3 (Android) — every
   included game playable by touch, orientation sane, audio unlocks on tap.
2. Google Play developer account ($25 once); closed test **12 testers,
   14 continuous days** before production — recruit first, it is the long pole.
3. IAP wiring + restore; privacy labels / data-safety: collects nothing.
4. LenaOffice: OOXML (.docx/.xlsx/.pptx) in/out is the gate before charging;
   ODF default already the pitch. Native file open/save via share sheet owed.
5. FROZEN: Apple account, TestFlight on iPhone 12/iPads, submit both —
   only when a few products are ready, pipeline full of ideas, and Jeff
   unfreezes it. Not January by default.
6. Prices per plan (floor £4.99; Jeff's 70% projection prices were
   £3.49/£6.99 — final retail prices are Jeff's call, not set here).

Store listing drafts: `store/LISTINGS.md`. Privacy policy draft:
`store/PRIVACY.md` (host on showcase before submission).

## Build status 22 Dec 2026
Native Android + iOS projects generated and `cap sync` clean for both apps;
navigator JS syntax-checked; INTERNET permission removed (offline claim true).
Local APK compile not achieved in this sandbox: Gradle 9.8.2 daemon dies with
broken pipe to localhost, and Capacitor 9 targets compileSdk 37. The GitHub
Actions Android workflow is the compile path (fresh apps checkout + sync +
assembleDebug/bundleRelease); iOS workflow is manual-dispatch, frozen with the Apple subscription.
JDK 21 installed system-wide; Android SDK 35 + Gradle under
`~/workspace/.toolchains/` for a future local attempt.

## Test APKs built 22 Dec 2026 (manual shell)

Gradle cannot fetch dependencies in this sandbox (Java TCP blocked by
permissions), so `scripts/manual-apk.sh` packages the same synced `www/`
(28 games / 7 office apps, content sync run 22 Dec) in a minimal native
WebView shell with aapt2/javac/d8/apksigner, debug-signed:
`dist/lena-games-test.apk` (401K) and `dist/lena-office-test.apk` (399K),
uploaded to Drive LenaOSteam and emailed to Jeff as Drive links (Gmail
blocks .apk attachments). Tablet-test builds only; store builds remain
Capacitor + CI. Desktop plan: `DESKTOP-PACKAGING.md` (Tauri 2).

## Resynced test APKs 22 Dec 2026 (evening)
All content resynced from remote apps main 50b572d (28/28 games, 7/7 office,
hash-verified against remote and inside APKs; style/i18n markers in all 35).
Rebuilt via manual-apk.sh: lena-games-test.apk 835,932 bytes sha256
5b9783bdfe9e241f750cc75af1fe3440885a32f06150be5799075d9a007d721a;
lena-office-test.apk 576,313 bytes sha256
c683d00081df98332fda4f88818c5efdea12e95b19cadda56545fca2db29857a.
Uploaded Drive LenaOSteam as *-2026-12-22b.apk, superseding email sent to Jeff.
Jeff tablet retest remains release gate.

## LenaGames launcher fix 22 Dec 2026 (late)
Jeff tablet feedback: search found nothing; wanted a list with similar
games in rounded-border boxes. Root cause: launcher fetched
catalogue.json, and fetch() of a file:///android_asset/ URL is rejected
by Android WebView, so the catalogue never loaded in the manual-shell
APK. Catalogue is now embedded in lena-games/www/index.html (kept in
step with catalogue.json by scripts/check-launcher.mjs, which also
tests search aliases/multi-word/grouping), games render as grouped
rounded boxes (80s Arcade 3, BSD Classics 6, Board & Cards 4, Puzzle 3,
Sport & Party 4, Arcade & More 8), search matches title/group/tag/
aliases (scrabble→Word Board, tetris→Blocks, pacman→Maze Muncher).
Rebuilt lena-games-test.apk versionCode 2 / 0.1.1-test, 835,932 bytes,
sha256 d39722262f66387d622918e3754a1283d0cf7156fc53badc67044e034820cf58,
Drive LenaOSteam as lena-games-test-2026-12-22c.apk, emailed to Jeff.
NOTE: lena-office/www/index.html has the same fetch() pattern and will
need the same embedding fix before its next manual-shell APK.

## LenaOffice launcher fix 22 Dec 2026 (late)
Same feedback/fix as LenaGames: search found nothing (same fetch()
file:///android_asset/ root cause). Catalogue embedded in
lena-office/www/index.html (kept in step with catalogue.json by
scripts/check-office-launcher.mjs, 25 checks), apps render as grouped
rounded boxes (Write & Present 2, Numbers 3, Graphics & Data 2),
search matches title/group/tag/aliases (spreadsheet/excel→LenaSheet,
powerpoint→LenaSlides, database/access→LenaBase, calc→LenaCalc+LenaSheet).
Lena ochre / Office white header. Rebuilt lena-office-test.apk
versionCode 3 / 0.1.2-test, 580,409 bytes, sha256
72d54fdd9708640d8440aab33f2a03acd88034cf265ad912ca2446bae269aad8,
Drive LenaOSteam as lena-office-test-2026-12-22c.apk, emailed to Jeff.

## OOXML gate slice 23 Dec 2026 (LenaWord .docx, LenaSheet .xlsx)
Native save stays OpenDocument (.odt/.ods); OOXML is Export/Load.
LenaWord: Export Word (.docx) + Load .docx — headings, paragraphs,
bold/italic/underline/strike, bullet lists, tables, blockquote.
LenaSheet: ⬇/⬆ XLSX buttons + Load .xlsx — all sheets, values,
formulas with cached results, shared/inline strings on import.
Charts/styles/conditional formats do not cross to .xlsx yet;
LenaSlides .pptx not yet done — gate not fully closed.
Verified headless: scripts/check-office-ooxml.mjs 24/24 (round-trips
+ importing LibreOffice-written .docx/.xlsx); LibreOffice 24.2 in VM
converted our sample.docx→txt and sample.xlsx→csv correctly
(formula =SUM evaluated 7), and sample.ods→csv (=B1*2 → 84).
LenaBase .odb: own-parser round-trip Authors5/Books6/2 queries;
LibreOffice desktop opening still NOT verified — VM LibreOffice has
no Java bridge (no javaldx; embedded HSQLDB needs Java), so this
needs a desktop LibreOffice+Java test.
APK 0.1.8-test (versionCode 9) built locally, not emailed; Jeff's
0.1.7 tablet test remains the release gate.

## OOXML gate closed 23 Dec 2026 (Jeff: do apps outstanding)
Native save stays OpenDocument (.odt/.ods/.odp/.odb); OOXML is Export/Load.
LenaSlides: Export/Load .pptx — text/bullets/shapes/images/tables/native
charts/notes/transitions, bounded import, external rels never fetched.
LenaSheet .xlsx now carries styles, conditional formats and native
bar/line/pie charts both ways. LenaWord .docx now carries hyperlinks
(http/https/mailto only) and png/jpeg/gif images both ways; SVG is
placeholder/skipped honestly. LenaBase .odb: HSQLDB script now ASCII
\u-escaped (raw UTF-8 corrupted in HSQLDB 1.8), LO-form content.xml/
manifest/properties, identity PKs; verified with real HSQLDB 1.8.0.10
on Java 21. Desktop LibreOffice+Base+Java opening still NOT verified:
VM LibreOffice is nogui without Base/javaldx/hsqldb jar.
Headless checks: slides pptx 81, sheet xlsx2 58 (with LO rewrite),
word docx2 48, base odb 47, office ooxml 21 — all pass; LibreOffice
24.2 round-trips verified for pptx/xlsx/docx. Mobile content resynced
from office/. Jeff tablet test remains the release gate; no charging
decision taken here.
