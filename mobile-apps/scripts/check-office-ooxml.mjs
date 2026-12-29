#!/usr/bin/env node
// LenaOffice OOXML gate check (23 Dec 2026): LenaWord .docx and
// LenaSheet .xlsx export/import round-trips, headless. Loads each
// app's main script in a vm with a minimal DOM stub (the Word
// editor init needs a real DOM, but window.RichTextEditor is
// assigned before it; SheetApp loads fully).
// Run: node mobile-apps/scripts/check-office-ooxml.mjs [outdir]
// With outdir, also writes sample.docx/sample.xlsx there so
// LibreOffice can be pointed at them:
//   soffice --headless --convert-to txt sample.docx
//   soffice --headless --convert-to csv sample.xlsx
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let failures = 0, checks = 0;
const check = (name, ok, detail = "") => {
  checks++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};

function loadApp(file) {
  const html = readFileSync(join(root, `office/${file}.html`), "utf8");
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => m[1]).sort((a, b) => b.length - a.length)[0];
  const el = () => ({
    style: {}, dataset: {}, innerHTML: "", textContent: "", value: "",
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, querySelectorAll: () => [], querySelector: () => null,
    getAttribute: () => null, setAttribute() {}, appendChild() {}, focus() {},
  });
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    TextEncoder, TextDecoder, Blob, Response, CompressionStream,
    DecompressionStream, TransformStream, URL, alert() {}, prompt: () => null,
    confirm: () => true, FileReader: class {},
    location: { search: "" }, navigator: {},
    localStorage: { getItem: () => null, setItem() {} },
    document: {
      getElementById: () => el(), querySelectorAll: () => [],
      querySelector: () => null, addEventListener() {},
      createElement: () => el(), body: el(), documentElement: el(),
    },
  });
  ctx.window = ctx; ctx.self = ctx; ctx.addEventListener = () => {};
  try { vm.runInContext(script, ctx); } catch (e) { /* editor init needs real DOM */ }
  return ctx;
}

// ---- LenaWord .docx ----
const word = loadApp("richtext-editor").RichTextEditor;
check("word: htmlToDocx/docxToHtml exposed",
  !!word && typeof word.htmlToDocx === "function" &&
  typeof word.docxToHtml === "function");
const docHtml = "<h1>Title &amp; Co</h1><p>Plain <strong>bold</strong> " +
  "<em>italic</em> <u>under</u> <s>struck</s></p>" +
  "<ul><li>one</li><li>two</li></ul>" +
  "<table><tr><td>A1</td><td>B1</td></tr><tr><td>A2</td><td>3 &lt; 4</td></tr></table>" +
  "<blockquote>quoted</blockquote><p></p>";
const docx = word.htmlToDocx(docHtml);
check("word: docx is a zip", docx[0] === 0x50 && docx[1] === 0x4b,
  docx.length + " bytes");
const back = await word.docxToHtml(docx);
check("word: heading round-trips", back.html.includes("<h1>Title &amp; Co</h1>"), back.html.slice(0, 80));
check("word: bold/italic/underline/strike round-trip",
  back.html.includes("<strong>bold</strong>") &&
  back.html.includes("<em>italic</em>") &&
  back.html.includes("<u>under</u>") && back.html.includes("<s>struck</s>"));
check("word: list round-trips as one list",
  back.html.includes("<ul><li>one</li><li>two</li></ul>"));
check("word: table round-trips",
  back.html.includes("<td>A1</td>") && back.html.includes("<td>3 &lt; 4</td>"));
check("word: blockquote round-trips",
  back.html.includes("<blockquote>quoted</blockquote>"));
check("word: empty document exports and re-imports",
  (await word.docxToHtml(word.htmlToDocx(""))).html !== undefined);
let rejected = false;
try { await word.docxToHtml(new Uint8Array([1, 2, 3])); }
catch (e) { rejected = true; }
check("word: non-docx input rejected", rejected);

// ---- LenaSheet .xlsx ----
const sheetCtx = loadApp("sheet");
const sheet = sheetCtx.SheetApp;
check("sheet: buildXLSX/parseXLSX exposed",
  !!sheet && typeof sheet.buildXLSX === "function" &&
  typeof sheet.parseXLSX === "function");
sheet.updateCellValue(0, 0, "Item");
sheet.updateCellValue(0, 1, "Qty");
sheet.updateCellValue(1, 0, "Apples & pears");
sheet.updateCellValue(1, 1, "3");
sheet.updateCellValue(2, 1, "4");
sheet.updateCellValue(3, 1, "=SUM(B2:B3)");
sheet.updateCellValue(4, 0, "TRUE");
const xlsx = sheet.buildXLSX();
check("sheet: xlsx is a zip", xlsx[0] === 0x50 && xlsx[1] === 0x4b,
  xlsx.length + " bytes");
const parsed = await sheet.parseXLSX(xlsx);
const cells = parsed.sheets[0].cells;
check("sheet: text round-trips", cells.A1.value === "Item" &&
  cells.A2.value === "Apples & pears");
check("sheet: numbers round-trip", cells.B2.value === "3" && cells.B3.value === "4");
check("sheet: formula round-trips", cells.B4.value === "=SUM(B2:B3)", cells.B4.value);
check("sheet: boolean round-trips", cells.A5.value === "TRUE");
check("sheet: one sheet, no truncation",
  parsed.sheetCount === 1 && !parsed.truncated);
let rejected2 = false;
try { await sheet.parseXLSX(new Uint8Array([9, 9, 9, 9])); }
catch (e) { rejected2 = true; }
check("sheet: non-xlsx input rejected", rejected2);

// UI wiring present in both copies
for (const [file, needle] of [["richtext-editor", 'value="docx"'],
                              ["sheet", "exportXLSX()"]]) {
  const office = readFileSync(join(root, `office/${file}.html`), "utf8");
  const copy = readFileSync(join(root, `apps/${file}.html`), "utf8");
  check(`${file}: office/apps copies identical`, office === copy);
  check(`${file}: OOXML UI wired`, office.includes(needle));
}

// Optional: import LibreOffice/Word-written files (argv[3] = dir
// containing sample.docx/sample.xlsx written by another suite).
if (process.argv[3]) {
  const loDocx = readFileSync(join(process.argv[3], "sample.docx"));
  const loBack = await word.docxToHtml(loDocx);
  check("word: imports foreign .docx", loBack.html.includes("Title"),
    loBack.html.slice(0, 80));
  const loXlsx = readFileSync(join(process.argv[3], "sample.xlsx"));
  const loParsed = await sheet.parseXLSX(loXlsx);
  const loCells = loParsed.sheets[0].cells;
  check("sheet: imports foreign .xlsx (shared strings)",
    loCells.A1 && loCells.A1.value === "Item",
    JSON.stringify(loCells.A1));
  check("sheet: foreign formula imports",
    loCells.B4 && /^=SUM/.test(loCells.B4.value), loCells.B4 && loCells.B4.value);
}

if (process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true });
  writeFileSync(join(process.argv[2], "sample.docx"), docx);
  writeFileSync(join(process.argv[2], "sample.xlsx"), xlsx);
  console.log("samples written to " + process.argv[2]);
}
console.log(failures ? `${failures}/${checks} FAILURES` : `ALL ${checks} PASS`);
process.exit(failures ? 1 : 0);
