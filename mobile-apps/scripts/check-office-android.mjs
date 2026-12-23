#!/usr/bin/env node
// LenaOffice Android/HTML regression check (Jeff tablet, 23 Dec 2026):
// duplicate LenaWord title, font/size, Open, transparent dropdowns,
// selection/copy, ODF default save. Fixes live in shared office/*.html
// (apps/*.html identical copies), not an Android fork.
// Run: node mobile-apps/scripts/check-office-android.mjs  (from repo root)
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let failures = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) failures++; };
const apps = ["base", "calc", "draw", "math", "richtext-editor", "sheet", "slides"];
for (const a of apps) {
  const office = readFileSync(join(root, `office/${a}.html`), "utf8");
  const copy = readFileSync(join(root, `apps/${a}.html`), "utf8");
  check(`${a}: office/apps copies identical`, office === copy);
  check(`${a}: opaque dropdowns + embedded-title + bridge snippet`,
    office.includes("lenaoffice-shared-fix") &&
    office.includes("option{background:#ffffff!important") &&
    office.includes("html.lena-embedded .header{display:none!important}"));
  if (a !== "calc") check(`${a}: download bridge hook`, /LenaOfficeDownload\(/.test(office.replace("window.LenaOfficeDownload=function", "")));
}
const word = readFileSync(join(root, "office/richtext-editor.html"), "utf8");
check("word: ODF default save", word.includes("baseName(currentFileName) + '.odt'") &&
  word.indexOf('value="odt"') < word.indexOf('value="html"'));
check("word: no special-format save option", !word.includes('value="jdoc"'));
check("word: selection not overwritten by dropdown collapse",
  word.includes("document.activeElement !== editor"));
check("word: font fallbacks for Android", word.includes("Georgia, serif") &&
  word.includes("'Courier New', monospace"));
check("word: font size px values (styleWithCSS)", word.includes('value="24px">Large') &&
  word.includes("legacySizes"));
check("word: copy via bridge/ClipboardItem", word.includes("LenaAndroid.copyText") &&
  word.includes("ClipboardItem"));
const sheet = readFileSync(join(root, "office/sheet.html"), "utf8");
check("sheet: ODS default save", sheet.includes("spreadsheet.ods") && sheet.includes("buildODSCompressed(), ODS_MIMETYPE"));
const slides = readFileSync(join(root, "office/slides.html"), "utf8");
check("slides: ODP default save", slides.includes(">Save .odp</button>"));
const draw = readFileSync(join(root, "office/draw.html"), "utf8");
check("draw: ODG default save", draw.includes(">Save .odg</button>"));
const math = readFileSync(join(root, "office/math.html"), "utf8");
check("math: ODF default save", math.includes("formula.odf") && math.includes("exportODF(); }"));
const shell = readFileSync(join(root, "mobile-apps/scripts/manual-apk.sh"), "utf8");
check("shell: file chooser (Open)", shell.includes("onShowFileChooser"));
check("shell: download + clipboard bridge", shell.includes("saveFile") &&
  shell.includes("copyText") && shell.includes("MediaStore.Downloads"));

// Jeff review 23 Dec 2026 (resumed): Sheet touch/range/fill/sort/chart,
// all apps open, native OpenOffice formats only.
check("sheet: pointer touch range selection", sheet.includes("pointerdown") && sheet.includes("pointermove") && sheet.includes("setPointerCapture"));
check("sheet: tap opens editor, click commits editor", sheet.includes("commitActiveEditor") && sheet.includes("e.pointerType === 'touch'"));
check("sheet: bigger cells", sheet.includes("DEFAULT_COL_WIDTH = 132") && sheet.includes("height: 40px"));
check("sheet: sort auto-expands block", sheet.includes("contiguous data block"));
check("sheet: chart auto-range", sheet.includes("chartAutoRange"));
check("sheet: save always ODS", !sheet.includes(".jsheet native") && sheet.includes("currentFileName = filename.replace"));
const base = readFileSync(join(root, "office/base.html"), "utf8");
check("base: ODB native save/open", base.includes("Save .odb") && base.includes("buildODB") && base.includes("parseODBBytes") && base.includes("application/vnd.oasis.opendocument.base"));
check("base: no jbase save", !base.includes(">Save .jbase</button>"));
const slides2 = slides;
check("slides: no jslides export button", !slides2.includes('id="btnExportOdp"'));
check("draw: no jdraw export button", !draw.includes('id="btnExportOdg"'));

console.log(failures ? `${failures} FAILURES` : "ALL PASS");
process.exit(failures ? 1 : 0);
