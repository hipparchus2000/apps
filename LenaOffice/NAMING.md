# Lena Office naming plan

Jeff, 22 Dec 2026: display names always spaced — "Lena Office", "Lena Games" (never the unspaced forms). Office apps are Lena Office — LenaWord, LenaSheet, LenaBase, LenaSlides and so on.

| Lena name | Current file (canonical for now) | Planned path after tidy session |
|---|---|---|
| LenaWord | office/richtext-editor.html (+ apps/richtext-editor.html original) | LenaOffice/LenaWord.html |
| LenaSheet | office/sheet.html (+ apps/sheet.html original) | LenaOffice/LenaSheet.html |
| LenaBase | office/base.html (+ apps/base.html original) | LenaOffice/LenaBase.html |
| LenaSlides | office/slides.html (+ apps/slides.html original) | LenaOffice/LenaSlides.html |
| LenaDraw | office/draw.html (+ apps/draw.html original) | LenaOffice/LenaDraw.html |
| LenaCalc | office/calc.html (+ apps/calc.html original) | LenaOffice/LenaCalc.html |
| LenaMath | office/math.html (+ apps/math.html original) | LenaOffice/LenaMath.html |

Rules: do not delete/move originals until LenaOS build script paths + GUID index updated in the planned apps tidy session. Wrappers in LenaOffice/ redirect to canonical office/ files meanwhile. Service worker + manifest travel with each app (e.g. base-sw.js with LenaBase) to keep offline PWA.
