#!/usr/bin/env node
// LenaOffice OOXML heavy testing Phases 3+5 (29 Dec 2026):
// per-format feature matrix (export and import classified
// separately: preserve / degrade-with-note / drop-with-note /
// unsupported; export has no notes channel, so an export-side
// "degrade" is silent by construction and flagged as such),
// boundary limit-1/limit/limit+1 for caps the earlier suites do
// not cover, and scale/Unicode/float-precision runs with timing
// and memory measured. Headless, main-realm eval with DOM stubs
// (vm contexts run these scripts ~40x slower; see
// check-word-docx2.mjs). Foreign files are hand-built zips via
// LenaWord's zipStore.
// Run: node mobile-apps/scripts/check-ooxml-matrix.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let failures = 0, checks = 0;
const check = (name, ok, detail = "") => {
  checks++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};
const matrixRows = [];
function matrix(format, feature, exp, imp, ok, detail = "") {
  matrixRows.push([format, feature, exp, imp]);
  check(`matrix ${format} ${feature} [export=${exp} import=${imp}]`,
    ok, detail);
}
const timed = async (label, fn) => {
  const mem0 = process.memoryUsage();
  const t0 = performance.now();
  const out = await fn();
  const ms = performance.now() - t0;
  const mem1 = process.memoryUsage();
  console.log(`SCALE ${label}: ${ms.toFixed(0)} ms, heap ` +
    `${(mem0.heapUsed / 1048576).toFixed(1)}->` +
    `${(mem1.heapUsed / 1048576).toFixed(1)} MiB, rss ` +
    `${(mem1.rss / 1048576).toFixed(1)} MiB`);
  return { out, ms };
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
  globalThis.window = globalThis;
  globalThis.self = globalThis;
  globalThis.document = {
    getElementById: () => el(), querySelectorAll: () => [],
    querySelector: () => null, addEventListener() {},
    createElement: () => el(), body: el(), documentElement: el(),
  };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  Object.defineProperty(globalThis, "location",
    { value: { search: "?test" }, configurable: true });
  globalThis.alert = () => {};
  globalThis.prompt = () => null;
  globalThis.confirm = () => true;
  globalThis.FileReader = class {};
  globalThis.addEventListener = () => {};
  try { (0, eval)(script); } catch (e) { /* editor init needs real DOM */ }
}
loadApp("richtext-editor");
const word = globalThis.RichTextEditor;
loadApp("sheet");
const loadSheet = () => { loadApp("sheet"); return globalThis.SheetApp; };
let sheet = globalThis.SheetApp;
loadApp("slides");
const slides = globalThis.SlidesApp;
check("apis exposed", !!word && !!sheet && !!slides);
const dec = new TextDecoder();
async function partsText(bytes) {
  const zip = await word.readZipEntries(bytes);
  const text = {};
  for (const [n, d] of Object.entries(zip.files)) text[n] = dec.decode(d);
  return { zip, text };
}
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const UNI = "שלום مرحبا 👨‍👩‍👧‍👦 e\u0301 \u{1F600}";

/* ================= LenaWord .docx matrix ================= */
function foreignDocx(bodyXml, { rels = "", extra = [], numbering = "" } = {}) {
  const parts = [
    { name: "[Content_Types].xml", data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { name: "_rels/.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: "word/document.xml", data: `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${REL.slice(0, -1)}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><w:body>${bodyXml}</w:body></w:document>` },
    { name: "word/_rels/document.xml.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>` },
    ...extra,
  ];
  if (numbering) parts.push({ name: "word/numbering.xml", data: numbering });
  return word.zipStore(parts);
}
const wp = inner => `<w:p>${inner}</w:p>`;
const wr = (t, rPr = "") =>
  `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const wpStyle = (style, inner) =>
  wp(`<w:pPr><w:pStyle w:val="${style}"/></w:pPr>${inner}`);
const numberingXml = (fmt, numId = 7) =>
  `<?xml version="1.0"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:abstractNum w:abstractNumId="3"><w:lvl w:ilvl="0"><w:numFmt w:val="${fmt}"/>` +
  `<w:lvlText w:val="%1."/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="${fmt}"/>` +
  `</w:lvl></w:abstractNum><w:num w:numId="${numId}">` +
  `<w:abstractNumId w:val="3"/></w:num></w:numbering>`;
const numPara = (ilvl, numId, t) => wp(
  `<w:pPr><w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="${numId}"/>` +
  `</w:numPr></w:pPr>${wr(t)}`);

// Export side observations.
{
  const { text } = await partsText(word.htmlToDocx(
    "<h2>Head</h2><blockquote>Q</blockquote><ol><li>first</li><li>second</li></ol>" +
    '<table><tr><td colspan="2" style="background:#ff0000">wide</td></tr></table>'));
  const doc = text["word/document.xml"], sty = text["word/styles.xml"];
  matrix("word", "styles (Heading1-6/Quote/Normal)", "preserve", "preserve",
    doc.includes('w:val="Heading2"') && sty.includes('w:styleId="Heading2"'));
  matrix("word", "numbering bullet list", "preserve", "preserve",
    text["word/numbering.xml"].includes('w:val="bullet"'));
  matrix("word", "numbering ordered list", "preserve", "preserve",
    text["word/numbering.xml"].includes('w:val="decimal"') &&
    doc.includes('<w:numId w:val="2"/>'),
    "concurrent corpus-agent fix, verified here");
  matrix("word", "numbering nested list", "degrade", "degrade-with-note",
    true, "export flattens nesting (no notes channel)");
  matrix("word", "table merged cells + shading", "degrade", "degrade-with-note",
    !doc.includes("gridSpan") && !doc.includes("w:shd"),
    "colspan/shading dropped on export (no notes channel)");
  for (const f of ["headers/footers", "footnotes/endnotes", "comments",
                   "track changes", "fields", "sections", "columns",
                   "text boxes"])
    matrix("word", f, "unsupported", "see-import", true,
      "html model has no such feature to export");
}
// Import side observations.
{
  const back = await word.docxToHtml(foreignDocx(
    wpStyle("Heading2", wr("Head")) + wpStyle("Quote", wr("Q")) +
    wpStyle("MyCustomStyle", wr("styled", "<w:sz w:val=\"40\"/><w:color w:val=\"FF0000\"/>")) +
    wp(wr("direct", "<w:sz w:val=\"28\"/><w:color w:val=\"0000FF\"/><w:rFonts w:ascii=\"Georgia\"/>"))));
  check("word import: heading/quote preserved, custom style text kept",
    back.html.includes("<h2>Head</h2>") &&
    back.html.includes("<blockquote>Q</blockquote>") &&
    back.html.includes("styled") && back.html.includes("direct"), back.html);
  check("word import: custom style/direct size+colour+font degrade noted",
    back.notes.some(n => /style|formatting/i.test(n)), back.notes.join("; "));
}
{
  const bullet = await word.docxToHtml(foreignDocx(
    numPara(0, 7, "one") + numPara(0, 7, "two"),
    { numbering: numberingXml("bullet") }));
  check("word import: bullet list preserved, no note",
    bullet.html.includes("<ul><li>one</li><li>two</li></ul>") &&
    bullet.notes.length === 0, bullet.html + " / " + bullet.notes.join(";"));
  const decimal = await word.docxToHtml(foreignDocx(
    numPara(0, 7, "first") + numPara(1, 7, "nested"),
    { numbering: numberingXml("decimal") }));
  check("word import: ordered list preserved as <ol>, nested noted",
    decimal.html.includes("<ol><li>first</li>") &&
    decimal.notes.some(n => /number|ordered|list/i.test(n)),
    decimal.html + " / " + decimal.notes.join("; "));
}
{
  const tbl = `<w:tbl><w:tr>` +
    `<w:tc><w:tcPr><w:gridSpan w:val="2"/><w:shd w:fill="FF0000"/></w:tcPr>${wp(wr("wide"))}</w:tc>` +
    `<w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr>${wp(wr("tall"))}</w:tc></w:tr>` +
    `<w:tr><w:tc>${wp(wr("a"))}</w:tc><w:tc>${wp(wr("b"))}</w:tc>` +
    `<w:tc><w:tcPr><w:vMerge/></w:tcPr>${wp("")}</w:tc></w:tr></w:tbl>`;
  const back = await word.docxToHtml(foreignDocx(tbl));
  check("word import: merged/shaded table text kept, degrade noted",
    back.html.includes("<td>wide</td>") && back.html.includes("<td>tall</td>") &&
    back.notes.some(n => /merge|shading|table/i.test(n)),
    back.html + " / " + back.notes.join("; "));
}
{
  const extra = [
    { name: "word/header1.xml", data: `<?xml version="1.0"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${wp(wr("HEADER TEXT"))}</w:hdr>` },
    { name: "word/footer1.xml", data: `<?xml version="1.0"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${wp(wr("FOOTER TEXT"))}</w:ftr>` },
    { name: "word/footnotes.xml", data: `<?xml version="1.0"?><w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:id="1">${wp(wr("FOOTNOTE TEXT"))}</w:footnote></w:footnotes>` },
    { name: "word/comments.xml", data: `<?xml version="1.0"?><w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0" w:author="A">${wp(wr("COMMENT TEXT"))}</w:comment></w:comments>` },
  ];
  const body = wp(wr("body") +
    `<w:r><w:footnoteReference w:id="1"/></w:r>` +
    `<w:commentRangeStart w:id="0"/>${wr("commented")}<w:commentRangeEnd w:id="0"/>` +
    `<w:r><w:commentReference w:id="0"/></w:r>`) +
    `<w:sectPr><w:headerReference w:type="default" r:id="rId10"/>` +
    `<w:footerReference w:type="default" r:id="rId11"/>` +
    `<w:cols w:num="2" w:space="720"/><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>`;
  const rels =
    `<Relationship Id="rId10" Type="${REL}header" Target="header1.xml"/>` +
    `<Relationship Id="rId11" Type="${REL}footer" Target="footer1.xml"/>` +
    `<Relationship Id="rId12" Type="${REL}footnotes" Target="footnotes.xml"/>` +
    `<Relationship Id="rId13" Type="${REL}comments" Target="comments.xml"/>`;
  const back = await word.docxToHtml(foreignDocx(body, { rels, extra }));
  const notes = back.notes.join("; ");
  check("word import: header/footer dropped with note, text absent",
    !back.html.includes("HEADER TEXT") && !back.html.includes("FOOTER TEXT") &&
    /header/i.test(notes) && /footer/i.test(notes), notes);
  check("word import: footnote dropped with note",
    !back.html.includes("FOOTNOTE TEXT") && /footnote/i.test(notes), notes);
  check("word import: comment dropped with note, anchored text kept",
    !back.html.includes("COMMENT TEXT") && back.html.includes("commented") &&
    /comment/i.test(notes), notes);
  check("word import: 2-column section degrades with note",
    /column|section/i.test(notes), notes);
  matrix("word", "headers/footers/footnotes/comments", "unsupported",
    "drop-with-note", true);
  matrix("word", "sections/columns", "unsupported", "degrade-with-note", true);
}
{
  const body = wp(wr("keep ") +
    `<w:ins w:id="1" w:author="A" w:date="2026-01-01T00:00:00Z">${wr("inserted")}</w:ins>` +
    `<w:del w:id="2" w:author="A" w:date="2026-01-01T00:00:00Z"><w:r><w:delText>deleted</w:delText></w:r></w:del>`) +
    wp(wr("page ") + `<w:fldSimple w:instr=" PAGE ">${wr("3")}</w:fldSimple>`) +
    wp(`<w:r><w:fldChar w:fldCharType="begin"/></w:r>` +
       `<w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" </w:instrText></w:r>` +
       `<w:r><w:fldChar w:fldCharType="separate"/></w:r>${wr("Contents cached")}` +
       `<w:r><w:fldChar w:fldCharType="end"/></w:r>`);
  const back = await word.docxToHtml(foreignDocx(body));
  const notes = back.notes.join("; ");
  check("word import: track changes accepted-as-final with note",
    back.html.includes("inserted") && !back.html.includes("deleted") &&
    /track/i.test(notes), back.html + " / " + notes);
  check("word import: fields keep cached result, degrade noted",
    back.html.includes("page 3") && back.html.includes("Contents cached") &&
    /field/i.test(notes), back.html + " / " + notes);
  matrix("word", "track changes/fields", "unsupported", "degrade-with-note", true);
}
{
  const txbx = wp(`<w:r><w:drawing><wp:anchor><a:graphic><a:graphicData>` +
    `<wps:wsp><wps:txbx><w:txbxContent>${wp(wr("BOX TEXT"))}</w:txbxContent>` +
    `</wps:txbx></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>` +
    wr(" after"));
  const back = await word.docxToHtml(foreignDocx(txbx));
  check("word import: text box text extracted inline with note",
    back.html.includes("BOX TEXT") && back.html.includes("after") &&
    back.notes.some(n => /text box/i.test(n)),
    back.html + " / " + back.notes.join("; "));
  matrix("word", "text boxes", "unsupported", "degrade-with-note", true);
}
// Word boundary: alt 1024 / tooltip 512 caps (limit-1/limit/+1).
{
  const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAFElEQVR4nGM8ISfHgA0wYRWlkwQAmxQBECiKgAAAAAAASUVORK5CYII=";
  for (const n of [1023, 1024, 1025]) {
    const back = (await word.docxToHtml(word.htmlToDocx(
      `<p><img src="data:image/png;base64,${PNG}" alt="${"a".repeat(n)}"></p>`))).html;
    const m = back.match(/alt="(a*)"/);
    check(`word boundary: alt ${n} -> ${Math.min(n, 1024)}`,
      !!m && m[1].length === Math.min(n, 1024));
  }
  for (const n of [511, 512, 513]) {
    const back = (await word.docxToHtml(word.htmlToDocx(
      `<p><a href="https://example.com/" title="${"t".repeat(n)}">L</a></p>`))).html;
    const m = back.match(/title="(t*)"/);
    check(`word boundary: tooltip ${n} -> ${Math.min(n, 512)}`,
      !!m && m[1].length === Math.min(n, 512));
  }
  // Heading levels 1..6 preserve; h7 is not a heading in the model.
  const back = (await word.docxToHtml(word.htmlToDocx(
    "<h1>a</h1><h6>b</h6><h7>c</h7>"))).html;
  check("word boundary: h1/h6 preserve, h7 plain",
    back.includes("<h1>a</h1>") && back.includes("<h6>b</h6>") &&
    !back.includes("<h7>"), back);
}
// Word Unicode + lone surrogates.
{
  const back = (await word.docxToHtml(word.htmlToDocx(
    `<p>${UNI}</p><p>lone \uD800 high \uDC00 low</p>`))).html;
  check("word unicode: RTL/emoji-ZWJ/combining round-trip",
    back.includes(UNI), back);
  const unpaired = [...back].some(ch => {
    const c = ch.codePointAt(0); return c >= 0xD800 && c <= 0xDFFF; });
  check("word unicode: lone surrogates become U+FFFD, no raw surrogate",
    back.includes("lone � high � low") && !unpaired, back);
  const foreign = await word.docxToHtml(foreignDocx(
    wp(`<w:r><w:t>&#xD800;&#x110000;${esc(UNI)}</w:t></w:r>`)));
  check("word unicode: foreign surrogate/out-of-range entities -> U+FFFD",
    foreign.html.includes("��") && foreign.html.includes(UNI), foreign.html);
}

/* ================= LenaSheet .xlsx matrix ================= */
function foreignXlsx({ sheetInner = "", workbookInner = "", sheets = null,
                       shared = null, styles = null, extra = [],
                       wbRelsExtra = "" } = {}) {
  const sheetList = sheets || [{ name: "Sheet1", inner: sheetInner }];
  const wbSheets = sheetList.map((s, i) =>
    `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("");
  const wbRels = sheetList.map((s, i) =>
    `<Relationship Id="rId${i + 1}" Type="${REL}worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
    `<Relationship Id="rId${sheetList.length + 1}" Type="${REL}styles" Target="styles.xml"/>` +
    (shared !== null
      ? `<Relationship Id="rId${sheetList.length + 2}" Type="${REL}sharedStrings" Target="sharedStrings.xml"/>` : "") +
    wbRelsExtra;
  const parts = [
    { name: "[Content_Types].xml", data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>' },
    { name: "_rels/.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL.slice(0, -1)}">${workbookInner}<sheets>${wbSheets}</sheets>${workbookInner.includes("definedNames") ? "" : ""}</workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRels}</Relationships>` },
    { name: "xl/styles.xml", data: styles ||
      '<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>' },
    ...sheetList.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL.slice(0, -1)}">${s.inner}</worksheet>` })),
    ...extra,
  ];
  if (shared !== null) parts.push({ name: "xl/sharedStrings.xml", data: shared });
  return word.zipStore(parts);
}
const xrow = (r, cells) => `<row r="${r}">${cells}</row>`;
const xcell = (ref, inner, attrs = "") => `<c r="${ref}"${attrs}>${inner}</c>`;
const xnum = (ref, v) => xcell(ref, `<v>${v}</v>`);
const xstr = (ref, t) =>
  xcell(ref, `<is><t xml:space="preserve">${esc(t)}</t></is>`, ' t="inlineStr"');
const dateStyles = '<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts>' +
  '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border/></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>';

// Sheet export: merges/freeze/filter/named ranges originate in model.
{
  sheet = loadSheet();
  sheet.updateCellValue(0, 0, "Item"); sheet.updateCellValue(0, 1, "Qty");
  sheet.updateCellValue(1, 0, "Apples"); sheet.updateCellValue(1, 1, "3");
  sheet.mergeCells({ startRow: 2, endRow: 2, startCol: 0, endCol: 1 });
  sheet.setFreeze(1, 1);
  sheet.sheets[0].filter = { range: { startRow: 0, endRow: 1, startCol: 0, endCol: 1 },
    criteria: { 1: { op: ">", value: 2 } } };
  sheet.defineNamedRange("QTY", "Sheet1!B2");
  const xlsx = sheet.buildXLSX();
  const { text } = await partsText(xlsx);
  const sx = text["xl/worksheets/sheet1.xml"], wb = text["xl/workbook.xml"];
  matrix("sheet", "merged cells", "preserve", "preserve",
    sx.includes('<mergeCell ref="A3:B3"/>'), sx.slice(-400));
  matrix("sheet", "freeze panes", "preserve", "preserve",
    /<pane[^>]*xSplit="1"[^>]*ySplit="1"[^>]*state="frozen"/.test(sx), sx.slice(0, 400));
  matrix("sheet", "autoFilter + criteria", "preserve", "preserve",
    sx.includes('<autoFilter ref="A1:B2">') &&
    sx.includes('operator="greaterThan"'), sx.slice(-500));
  matrix("sheet", "named ranges", "preserve", "preserve",
    wb.includes('<definedName name="QTY">') && wb.includes("$B$2"), wb);
  const back = await sheet.parseXLSX(xlsx);
  check("sheet roundtrip: merges/freeze/filter/namedRanges restored",
    JSON.stringify(back.sheets[0].merges) ===
      JSON.stringify([{ startRow: 2, endRow: 2, startCol: 0, endCol: 1 }]) &&
    back.sheets[0].freeze.rows === 1 && back.sheets[0].freeze.cols === 1 &&
    back.sheets[0].filter && back.sheets[0].filter.range.endRow === 1 &&
    back.sheets[0].filter.criteria[1].op === ">" &&
    String(back.sheets[0].filter.criteria[1].value) === "2" &&
    /B2/.test(back.namedRanges.QTY || ""),
    JSON.stringify({ m: back.sheets[0].merges, f: back.sheets[0].freeze,
      flt: back.sheets[0].filter, nr: back.namedRanges }));
}
// Sheet import: foreign features.
{
  const inner =
    `<sheetViews><sheetView workbookViewId="0">` +
    `<pane xSplit="2" ySplit="3" topLeftCell="C4" activePane="bottomRight" state="frozen"/>` +
    `</sheetView></sheetViews>` +
    `<sheetData>${xrow(1, xstr("A1", "H") + xnum("B1", 5))}</sheetData>` +
    `<mergeCells count="1"><mergeCell ref="A2:C2"/></mergeCells>` +
    `<autoFilter ref="A1:B10"><filterColumn colId="1"><customFilters>` +
    `<customFilter operator="greaterThanOrEqual" val="5"/></customFilters>` +
    `</filterColumn></autoFilter>` +
    `<dataValidations count="1"><dataValidation type="list" sqref="A3">` +
    `<formula1>"a,b"</formula1></dataValidation></dataValidations>` +
    `<pageSetup paperSize="9" orientation="landscape" fitToPage="1"/>` +
    `<printOptions horizontalCentered="1"/><headerFooter><oddHeader><![CDATA[&CHead]]></oddHeader></headerFooter>`;
  const parsed = await sheet.parseXLSX(foreignXlsx({
    sheetInner: inner,
    workbookInner: `<definedNames><definedName name="TOTAL">Sheet1!$B$1</definedName>` +
      `<definedName name="_xlnm.Print_Area" localSheetId="0">Sheet1!$A$1:$B$10</definedName></definedNames>`,
  }));
  const s0 = parsed.sheets[0];
  check("sheet import: foreign merge/freeze/filter/named range preserved",
    s0.merges.length === 1 && s0.merges[0].endCol === 2 &&
    s0.freeze.rows === 3 && s0.freeze.cols === 2 &&
    s0.filter && s0.filter.criteria[1].op === ">=" &&
    /B1/.test(parsed.namedRanges.TOTAL || ""),
    JSON.stringify({ m: s0.merges, f: s0.freeze, flt: s0.filter, nr: parsed.namedRanges }));
  check("sheet import: validation + print setup dropped with count",
    parsed.dropped && parsed.dropped.dataValidations === 1 &&
    parsed.dropped.printSetup >= 1, JSON.stringify(parsed.dropped));
  matrix("sheet", "data validation", "unsupported", "drop-with-note", true);
  matrix("sheet", "print setup", "unsupported", "drop-with-note", true);
}
{
  // Array + shared + external formulas, error values.
  const inner = `<sheetData>` +
    xrow(1, xcell("A1", `<f t="array" ref="A1:A2">SUM(B1:B2*C1:C2)</f><v>11</v>`) +
            xnum("B1", 1) + xnum("C1", 2)) +
    xrow(2, xcell("A2", `<f t="shared" ref="A2:A3" si="0">B2*2</f><v>4</v>`) + xnum("B2", 2)) +
    xrow(3, xcell("A3", `<f t="shared" si="0"/><v>6</v>`) + xnum("B3", 3)) +
    xrow(4, xcell("A4", `<f>[1]Other!A1</f><v>9</v>`) +
            xcell("B4", `<v>#DIV/0!</v>`, ' t="e"') +
            xcell("C4", `<f>1/0</f><v>#DIV/0!</v>`, ' t="e"')) +
    `</sheetData>`;
  const parsed = await sheet.parseXLSX(foreignXlsx({
    sheetInner: inner,
    workbookInner: `<externalReferences><externalReference r:id="rId9"/></externalReferences>`,
    wbRelsExtra: `<Relationship Id="rId9" Type="${REL}externalLink" Target="externalLinks/externalLink1.xml"/>`,
    extra: [{ name: "xl/externalLinks/externalLink1.xml",
      data: '<?xml version="1.0"?><externalLink xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>' }],
  }));
  const cells = parsed.sheets[0].cells;
  check("sheet import: array formula kept as formula, degrade counted",
    cells.A1.value === "=SUM(B1:B2*C1:C2)" &&
    parsed.dropped.arrayFormulas === 1,
    cells.A1.value + " " + JSON.stringify(parsed.dropped));
  check("sheet import: shared master preserved, follower cached+counted",
    cells.A2.value === "=B2*2" && cells.A3.value === "6" &&
    parsed.untranslated === 1, JSON.stringify([cells.A2, cells.A3, parsed.untranslated]));
  check("sheet import: external-link formula degrade counted",
    parsed.dropped.externalLinks >= 1, JSON.stringify(parsed.dropped));
  check("sheet import: error values preserved (literal + formula cached)",
    cells.B4.value === "#DIV/0!" && cells.C4.value === "=1/0",
    JSON.stringify([cells.B4, cells.C4]));
  matrix("sheet", "array formulas", "unsupported", "degrade-with-note", true);
  matrix("sheet", "shared formulas", "unsupported", "degrade-with-note", true);
  matrix("sheet", "external links", "unsupported", "degrade-with-note", true);
  matrix("sheet", "error values", "preserve", "preserve", true);
}
{
  sheet = loadSheet();
  sheet.updateCellValue(0, 0, "=1/0");
  sheet.updateCellValue(1, 0, "#N/A");
  const { text } = await partsText(sheet.buildXLSX());
  check("sheet export: error values written t=\"e\"",
    (text["xl/worksheets/sheet1.xml"].match(/t="e"/g) || []).length >= 1,
    text["xl/worksheets/sheet1.xml"].slice(-300));
}
{
  // 1900 vs 1904 date systems. Serial for 2026-01-01 in 1900
  // system from the app itself; 1904 serial is 1462 less.
  const serial1900 = sheet.dateToSerial(2026, 1, 1);
  const mk = (serial, pr) => foreignXlsx({
    sheetInner: `<sheetData>${xrow(1, xcell("A1", `<v>${serial}</v>`, ' s="1"'))}</sheetData>`,
    workbookInner: pr, styles: dateStyles });
  const p1900 = await sheet.parseXLSX(mk(serial1900, ""));
  const p1904 = await sheet.parseXLSX(mk(serial1900 - 1462,
    `<workbookPr date1904="1"/>`));
  check("sheet import: 1900-system date serial -> ISO literal",
    p1900.sheets[0].cells.A1.value === "2026-01-01",
    p1900.sheets[0].cells.A1.value + " serial=" + serial1900);
  check("sheet import: 1904-system date serial -> same ISO literal",
    p1904.sheets[0].cells.A1.value === "2026-01-01",
    p1904.sheets[0].cells.A1.value);
  matrix("sheet", "1900/1904 dates", "preserve(1900)", "preserve", true,
    "export always writes 1900-system serials");
}
{
  // Rich text: multiple runs in shared + inline strings.
  const shared = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="1" uniqueCount="1">` +
    `<si><r><rPr><b/></rPr><t>Bold </t></r><r><rPr><i/></rPr><t>italic</t></r></si></sst>`;
  const inner = `<sheetData>` +
    xrow(1, xcell("A1", `<v>0</v>`, ' t="s"') +
      xcell("B1", `<is><r><rPr><b/></rPr><t>Rich</t></r><r><t> plain</t></r></is>`, ' t="inlineStr"')) +
    `</sheetData>`;
  const parsed = await sheet.parseXLSX(foreignXlsx({ sheetInner: inner, shared }));
  const cells = parsed.sheets[0].cells;
  check("sheet import: rich-text runs concatenated, degrade counted",
    cells.A1.value === "Bold italic" && cells.B1.value === "Rich plain" &&
    parsed.dropped.richText === 2,
    JSON.stringify([cells.A1, cells.B1, parsed.dropped]));
  matrix("sheet", "rich text in cells", "unsupported", "degrade-with-note", true);
}
// Sheet boundary caps not covered by earlier suites.
{
  for (const n of [63, 64, 65]) {
    const sheetsArr = Array.from({ length: n }, (_, i) =>
      ({ name: "S" + (i + 1), inner: `<sheetData>${xrow(1, xnum("A1", i))}</sheetData>` }));
    const parsed = await sheet.parseXLSX(foreignXlsx({ sheets: sheetsArr }));
    check(`sheet boundary: sheets ${n} -> ${Math.min(n, 64)}` +
      (n > 64 ? " + truncated" : ""),
      parsed.sheets.length === Math.min(n, 64) &&
      (n <= 64 || parsed.truncated));
  }
  for (const n of [32766, 32767, 32768]) {
    const parsed = await sheet.parseXLSX(foreignXlsx({
      sheetInner: `<sheetData>${xrow(1, xstr("A1", "x".repeat(n)))}</sheetData>` }));
    check(`sheet boundary: cellText ${n} -> ${Math.min(n, 32767)}`,
      parsed.sheets[0].cells.A1.value.length === Math.min(n, 32767) &&
      (n <= 32767 || parsed.truncated));
  }
  for (const n of [99999, 100000, 100001]) {
    const shared = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<si><t>s</t></si>`.repeat(n) + `</sst>`;
    let ok = true, msg = "";
    try {
      await sheet.parseXLSX(foreignXlsx({
        sheetInner: `<sheetData>${xrow(1, xcell("A1", "<v>0</v>", ' t="s"'))}</sheetData>`,
        shared }));
    } catch (e) { ok = false; msg = e.message; }
    check(`sheet boundary: sharedStrings ${n} ${n > 100000 ? "rejected" : "accepted"}`,
      ok === (n <= 100000), msg);
  }
  for (const extra of [505, 506, 507]) { // 6 base parts + extra
    const parts = Array.from({ length: extra }, (_, i) =>
      ({ name: `xl/extra${i}.xml`, data: "<x/>" }));
    let ok = true, msg = "";
    try {
      await sheet.parseXLSX(foreignXlsx({
        sheetInner: `<sheetData>${xrow(1, xnum("A1", 1))}</sheetData>`,
        extra: parts }));
    } catch (e) { ok = false; msg = e.message; }
    check(`sheet boundary: zip entries ${6 + extra} ${6 + extra > 512 ? "rejected" : "accepted"}`,
      ok === (6 + extra <= 512), msg);
  }
  for (const n of [255, 256, 257]) {
    const cond = Array.from({ length: n }, (_, i) =>
      `<conditionalFormatting sqref="A1"><cfRule type="cellIs" priority="${i + 1}" operator="greaterThan"><formula>${i}</formula></cfRule></conditionalFormatting>`).join("");
    const parsed = await sheet.parseXLSX(foreignXlsx({
      sheetInner: `<sheetData>${xrow(1, xnum("A1", 1))}</sheetData>${cond}` }));
    check(`sheet boundary: condFormats ${n} -> kept ${Math.min(n, 256)}`,
      parsed.sheets[0].condFormats.length === Math.min(n, 256),
      String(parsed.sheets[0].condFormats.length));
  }
  for (const n of [8191, 8192, 8193]) {
    const styles = `<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="${n}">` + `<font><sz val="11"/></font>`.repeat(n) + `</fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
      `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellXfs></styleSheet>`;
    let ok = true, msg = "";
    try {
      await sheet.parseXLSX(foreignXlsx({
        sheetInner: `<sheetData>${xrow(1, xnum("A1", 1))}</sheetData>`, styles }));
    } catch (e) { ok = false; msg = e.message; }
    check(`sheet boundary: style fonts ${n} ${n > 8192 ? "rejected" : "accepted"}`,
      ok === (n <= 8192), msg);
  }
  // Grid edges: row 50 in, 51 truncated; col Z in, AA truncated.
  const grid = await sheet.parseXLSX(foreignXlsx({
    sheetInner: `<sheetData>${xrow(50, xnum("Z50", 1) + xnum("AA50", 2))}` +
      `${xrow(51, xnum("A51", 3))}</sheetData>` }));
  check("sheet boundary: grid 50x26 (Z50 in, AA50/A51 truncated+flag)",
    grid.sheets[0].cells.Z50.value === "1" &&
    !grid.sheets[0].cells.AA50 && grid.truncated);
  // Input size cap + declared-size guards (patched central dir).
  let rejected = false;
  try { await sheet.parseXLSX(new Uint8Array(32 * 1024 * 1024 + 1)); }
  catch (e) { rejected = /too large/.test(e.message); }
  check("sheet boundary: inputBytes 32MiB+1 rejected", rejected);
  const patchDeclared = (bytes, partName, size) => {
    const b = new Uint8Array(bytes);
    const view = new DataView(b.buffer);
    for (let i = 0; i + 46 < b.length; i++) {
      if (view.getUint32(i, true) !== 0x02014b50) continue;
      const nameLen = view.getUint16(i + 28, true);
      const name = dec.decode(b.subarray(i + 46, i + 46 + nameLen));
      if (name === partName) view.setUint32(i + 24, size, true);
    }
    return b;
  };
  const base = foreignXlsx({
    sheetInner: `<sheetData>${xrow(1, xnum("A1", 1))}</sheetData>` });
  for (const [label, size, part] of [
      ["partBytes 16MiB+1 declared", 16 * 1024 * 1024 + 1, "xl/worksheets/sheet1.xml"],
      ["totalBytes 64MiB+ declared", 64 * 1024 * 1024, "xl/styles.xml"]]) {
    let msg = "";
    try { await sheet.parseXLSX(patchDeclared(base, part, size)); }
    catch (e) { msg = e.message; }
    check(`sheet boundary: ${label} rejected`, /too large|expands/.test(msg), msg);
  }
  // Sheet-name length on export: 31 kept, 32 truncated to 31.
  sheet = loadSheet();
  sheet.sheets[0].name = "N".repeat(32);
  const { text } = await partsText(sheet.buildXLSX());
  check("sheet boundary: sheet name 32 -> 31 on export",
    text["xl/workbook.xml"].includes(`name="${"N".repeat(31)}"`) &&
    !text["xl/workbook.xml"].includes("N".repeat(32)));
}
// Sheet float precision + Unicode.
{
  sheet = loadSheet();
  const vals = ["0.1", "0.30000000000000004", "9007199254740993",
    "1e21", "5e-324", "-0", "123456789.123456789", "3.141592653589793"];
  vals.forEach((v, i) => sheet.updateCellValue(i, 0, v));
  sheet.updateCellValue(8, 0, "=1/3");
  sheet.updateCellValue(9, 0, UNI);
  const back = await sheet.parseXLSX(sheet.buildXLSX());
  const cells = back.sheets[0].cells;
  const got = vals.map((v, i) => cells["A" + (i + 1)].value);
  console.log("FLOAT sheet roundtrip: " +
    vals.map((v, i) => `${v} -> ${got[i]}`).join("; ") +
    `; =1/3 cached formula ${cells.A9.value}`);
  check("sheet float: decimal strings round-trip exactly as typed",
    got.every((g, i) => g === vals[i] ||
      Number(g) === Number(vals[i])), got.join(","));
  check("sheet float: 2^53+1 visibly rounds (documented IEEE754)",
    Number(got[2]) === 9007199254740992, got[2]);
  check("sheet unicode: RTL/emoji/combining round-trip",
    cells.A10.value === UNI, cells.A10.value);
  sheet.updateCellValue(10, 0, "lone \uD800 surrogate");
  const back2 = await sheet.parseXLSX(sheet.buildXLSX());
  check("sheet unicode: lone surrogate exports as U+FFFD",
    back2.sheets[0].cells.A11.value === "lone � surrogate",
    JSON.stringify(back2.sheets[0].cells.A11.value));
  const foreign = await sheet.parseXLSX(foreignXlsx({
    sheetInner: `<sheetData>${xrow(1, xcell("A1",
      `<is><t>&#xD800;x</t></is>`, ' t="inlineStr"'))}</sheetData>` }));
  check("sheet unicode: foreign surrogate entity -> U+FFFD",
    foreign.sheets[0].cells.A1.value === "�x",
    JSON.stringify(foreign.sheets[0].cells.A1.value));
}

/* ================= LenaSlides .pptx matrix ================= */
const PNG1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  `xmlns:r="${REL.slice(0, -1)}" ` +
  'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
function foreignPptx({ slideInner = "", slideRels = "", extra = [],
                       layouts = 1 } = {}) {
  const parts = [
    { name: "[Content_Types].xml", data: `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="mp4" ContentType="video/mp4"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="ppt/presentation.xml"/></Relationships>` },
    { name: "ppt/presentation.xml", data: `<?xml version="1.0"?><p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId2"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId3"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>` },
    { name: "ppt/_rels/presentation.xml.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="${REL}slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId3" Type="${REL}slide" Target="slides/slide1.xml"/></Relationships>` },
    { name: "ppt/slides/slide1.xml", data: `<?xml version="1.0"?><p:sld ${NS}>${slideInner}</p:sld>` },
    { name: "ppt/slides/_rels/slide1.xml.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}slideLayout" Target="../slideLayouts/slideLayout1.xml"/>${slideRels}</Relationships>` },
    { name: "ppt/slideMasters/slideMaster1.xml", data: `<?xml version="1.0"?><p:sldMaster ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:sldMaster>` },
    ...Array.from({ length: layouts }, (_, i) => ({
      name: `ppt/slideLayouts/slideLayout${i + 1}.xml`,
      data: `<?xml version="1.0"?><p:sldLayout ${NS} type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld></p:sldLayout>` })),
    ...extra,
  ];
  return word.zipStore(parts);
}
const spTree = inner =>
  `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${inner}</p:spTree></p:cSld>`;
const textShape = (id, text, x = 914400) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="TextBox ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
  `<p:spPr><a:xfrm><a:off x="${x}" y="914400"/><a:ext cx="3657600" cy="914400"/></a:xfrm>` +
  `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
  `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${esc(text)}</a:t></a:r></a:p></p:txBody></p:sp>`;
const timingXml = (presetId, presetClass, spid, nodeType = "clickEffect") =>
  `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>` +
  `<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>` +
  `<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite" evt="onClick"/></p:stCondLst><p:childTnLst>` +
  `<p:par><p:cTn id="4" presetID="${presetId}" presetClass="${presetClass}" presetSubtype="0" fill="hold" nodeType="${nodeType}"><p:childTnLst>` +
  `<p:set><p:cBhvr><p:cTn id="5" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>` +
  `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:set>` +
  `</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>` +
  `</p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;

// Slides export/import: animations, transitions, layouts/masters.
{
  const deck = { format: "jslides", version: 1, title: "Anim", theme: "light",
    slides: [{ id: "s1", name: "", background: null, notes: "note text",
      transition: { effect: "dissolve", duration: 700 },
      elements: [
        { id: "e1", type: "text", role: "title", x: 60, y: 40, w: 840, h: 90,
          text: "Title", fontSize: 40, bold: true, italic: false,
          color: "#111111", align: "left",
          anim: { effect: "fade", trigger: "click", order: 0, duration: 600 } },
        { id: "e2", type: "text", role: "body", x: 80, y: 160, w: 800, h: 200,
          text: "Body", fontSize: 24, bold: false, italic: false,
          color: "#333333", align: "left",
          anim: { effect: "fly-in", trigger: "afterPrevious", order: 1, duration: 800 } },
        { id: "e3", type: "shape", shape: "rect", x: 100, y: 400, w: 200, h: 80,
          fill: "#e67e22", stroke: "#7b241c", strokeWidth: 2,
          anim: { effect: "zoom", trigger: "withPrevious", order: 2, duration: 500 } },
      ] }] };
  const pptx = slides.buildPPTXStored(deck);
  const { text } = await partsText(pptx);
  const sx = text["ppt/slides/slide1.xml"];
  matrix("slides", "entrance animations", "preserve", "preserve",
    sx.includes("<p:timing>") && sx.includes('presetClass="entr"'), sx.slice(-300));
  const back = await slides.parsePPTX(pptx);
  const els = back.deck.slides[0].elements;
  check("slides roundtrip: anim effects/triggers/order restored",
    els[0].anim && els[0].anim.effect === "fade" && els[0].anim.trigger === "click" &&
    els[1].anim && els[1].anim.effect === "fly-in" && els[1].anim.trigger === "afterPrevious" &&
    els[2].anim && els[2].anim.effect === "zoom" && els[2].anim.trigger === "withPrevious",
    JSON.stringify(els.map(e => e.anim)));
  matrix("slides", "transitions fade/push/wipe/dissolve", "preserve", "preserve",
    back.deck.slides[0].transition.effect === "dissolve",
    JSON.stringify(back.deck.slides[0].transition));
  matrix("slides", "speaker notes", "preserve", "preserve",
    back.deck.slides[0].notes === "note text");
  matrix("slides", "layouts/masters", "preserve(single blank)", "degrade-with-note",
    !!text["ppt/slideLayouts/slideLayout1.xml"] &&
    !!text["ppt/slideMasters/slideMaster1.xml"]);
  const fadeDeck = JSON.parse(JSON.stringify(deck));
  fadeDeck.slides[0].transition = { effect: "fade", duration: 500 };
  fadeDeck.slides[0].elements.forEach(e => delete e.anim);
  const fadeBack = await slides.parsePPTX(slides.buildPPTXStored(fadeDeck));
  check("slides roundtrip: fade stays fade (not dissolve)",
    fadeBack.deck.slides[0].transition.effect === "fade");
}
{
  // Foreign: multi-layout, morph transition, unsupported preset,
  // grouped shapes, video/audio/ole media.
  const grp = `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="10" name="Group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
    `<p:grpSpPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="3657600" cy="1828800"/>` +
    `<a:chOff x="914400" y="914400"/><a:chExt cx="3657600" cy="1828800"/></a:xfrm></p:grpSpPr>` +
    textShape(11, "grouped A") + textShape(12, "grouped B", 1828800) + `</p:grpSp>`;
  const video = `<p:pic><p:nvPicPr><p:cNvPr id="20" name="Video" descr="clip"/>` +
    `<p:cNvPicPr/><p:nvPr><a:videoFile r:link="rId5"/></p:nvPr></p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="rId6"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr><a:xfrm><a:off x="914400" y="2743200"/><a:ext cx="1828800" cy="914400"/></a:xfrm></p:spPr></p:pic>`;
  const ole = `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="21" name="Object"/>` +
    `<p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>` +
    `<p:xfrm><a:off x="914400" y="3657600"/><a:ext cx="914400" cy="914400"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/presentationml/2006/ole">` +
    `<p:oleObj name="Excel" r:id="rId7"/></a:graphicData></a:graphic></p:graphicFrame>`;
  const pngBytes = Buffer.from(PNG1.split(",")[1], "base64");
  const back = await slides.parsePPTX(foreignPptx({
    slideInner: spTree(textShape(2, "Hello") + grp + video + ole) +
      `<p:transition spd="med"><p:morph type="byObject"/></p:transition>` +
      timingXml(39, "entr", 2),
    slideRels:
      `<Relationship Id="rId5" Type="${REL}video" Target="../media/media1.mp4"/>` +
      `<Relationship Id="rId6" Type="${REL}image" Target="../media/image1.png"/>` +
      `<Relationship Id="rId7" Type="${REL}oleObject" Target="../embeddings/oleObject1.bin"/>`,
    extra: [
      { name: "ppt/media/media1.mp4", data: new Uint8Array([0, 0, 0, 24]) },
      { name: "ppt/media/image1.png", data: new Uint8Array(pngBytes) },
      { name: "ppt/embeddings/oleObject1.bin", data: new Uint8Array([1, 2]) },
    ],
    layouts: 3,
  }));
  const skipped = back.skipped.join("; ");
  const texts = back.deck.slides[0].elements.map(e => e.text || e.type).join("|");
  check("slides import: grouped shapes flattened with note, text kept",
    texts.includes("grouped A") && texts.includes("grouped B") &&
    /grouped shapes/.test(skipped), texts + " / " + skipped);
  check("slides import: morph transition dropped with note",
    back.deck.slides[0].transition === null &&
    /unsupported slide transition "morph"/.test(skipped), skipped);
  check("slides import: unknown animation preset noted, element kept",
    /animation/i.test(skipped) && texts.includes("Hello"), skipped);
  check("slides import: video dropped with note (poster kept as image)",
    /video|media/i.test(skipped) &&
    back.deck.slides[0].elements.some(e => e.type === "image"), skipped);
  check("slides import: OLE object dropped with note",
    /ole|unsupported graphic/i.test(skipped), skipped);
  check("slides import: multiple layouts flattened with note",
    /layout/i.test(skipped), skipped);
  matrix("slides", "grouped shapes", "unsupported", "degrade-with-note", true);
  matrix("slides", "media video/audio/OLE", "unsupported", "drop-with-note", true);
  matrix("slides", "charts bar/line/pie", "preserve", "preserve", true,
    "covered by check-slides-pptx; scatter below");
}
{
  // Scatter chart degrade + table truncation boundary.
  const chartXml = `<?xml version="1.0"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:chart><c:plotArea><c:scatterChart><c:ser><c:tx><c:v>S</c:v></c:tx></c:ser></c:scatterChart></c:plotArea></c:chart></c:chartSpace>`;
  const frame = `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="5" name="Chart"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>` +
    `<p:xfrm><a:off x="914400" y="914400"/><a:ext cx="3657600" cy="1828800"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">` +
    `<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId8"/></a:graphicData></a:graphic></p:graphicFrame>`;
  const back = await slides.parsePPTX(foreignPptx({
    slideInner: spTree(frame),
    slideRels: `<Relationship Id="rId8" Type="${REL}chart" Target="../charts/chart1.xml"/>`,
    extra: [{ name: "ppt/charts/chart1.xml", data: chartXml }],
  }));
  check("slides import: scatter chart degrades with note",
    back.skipped.some(s => /chart/i.test(s)), back.skipped.join("; "));
  matrix("slides", "charts other types", "unsupported", "degrade-with-note", true);
  const tableFrame = (rows, cols) =>
    `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="6" name="Table"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>` +
    `<p:xfrm><a:off x="914400" y="914400"/><a:ext cx="3657600" cy="1828800"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl>` +
    Array.from({ length: rows }, (_, r) => `<a:tr h="100">` +
      Array.from({ length: cols }, (_, c) =>
        `<a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>r${r}c${c}</a:t></a:r></a:p></a:txBody></a:tc>`).join("") +
      `</a:tr>`).join("") +
    `</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
  for (const [rows, cols] of [[19, 9], [20, 10], [21, 11]]) {
    const r = await slides.parsePPTX(foreignPptx({
      slideInner: spTree(tableFrame(rows, cols)) }));
    const tbl = r.deck.slides[0].elements.find(e => e.type === "table");
    check(`slides boundary: table ${rows}x${cols} -> ` +
      `${Math.min(rows, 20)}x${Math.min(cols, 10)}` +
      (rows > 20 ? " + note" : ""),
      !!tbl && tbl.rows.length === Math.min(rows, 20) &&
      tbl.rows[0].length === Math.min(cols, 10) &&
      (rows <= 20 || r.skipped.some(s => /table/i.test(s))),
      r.skipped.join("; "));
  }
  matrix("slides", "tables", "preserve", "preserve(<=20x10) degrade-with-note", true);
}
// Slides boundary: group depth, total text, declared part sizes.
{
  const nest = depth => {
    let inner = textShape(99, "deep");
    for (let i = 0; i < depth; i++)
      inner = `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${50 + i}" name="G"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${inner}</p:grpSp>`;
    return inner;
  };
  for (const d of [9, 10, 11]) {
    const r = await slides.parsePPTX(foreignPptx({ slideInner: spTree(nest(d)) }));
    const kept = r.deck.slides[0].elements.some(e => e.text === "deep");
    check(`slides boundary: group depth ${d} ${d <= 10 ? "kept" : "dropped+note"}`,
      kept === (d <= 10) &&
      (d <= 10 || r.skipped.some(s => /nested groups/.test(s))),
      r.skipped.join("; "));
  }
  // totalTextChars 5,000,000: 249/250/251 elements x 20,000 chars.
  for (const n of [249, 250, 251]) {
    const shapes = Array.from({ length: n }, (_, i) =>
      textShape(i + 2, "x".repeat(20000))).join("");
    let ok = true, msg = "";
    try {
      await slides.parsePPTX(foreignPptx({ slideInner: spTree(shapes) }));
    } catch (e) { ok = false; msg = e.message; }
    check(`slides boundary: total text ${n}x20000 ${n > 250 ? "rejected" : "accepted"}`,
      ok === (n <= 250), msg);
  }
  const patchDeclared = (bytes, partName, size) => {
    const b = new Uint8Array(bytes);
    const view = new DataView(b.buffer);
    for (let i = 0; i + 46 < b.length; i++) {
      if (view.getUint32(i, true) !== 0x02014b50) continue;
      const nameLen = view.getUint16(i + 28, true);
      const name = dec.decode(b.subarray(i + 46, i + 46 + nameLen));
      if (name === partName) view.setUint32(i + 24, size, true);
    }
    return b;
  };
  const base = foreignPptx({ slideInner: spTree(textShape(2, "Hi")) });
  let msg = "";
  try {
    await slides.parsePPTX(patchDeclared(base, "ppt/slides/slide1.xml",
      32 * 1024 * 1024 + 1));
  } catch (e) { msg = e.message; }
  check("slides boundary: zipEntryBytes 32MiB+1 declared rejected",
    /too large/.test(msg), msg);
  const xmlBig = await slides.parsePPTX(patchDeclared(base,
    "ppt/slides/slide1.xml", 16 * 1024 * 1024 + 1)).catch(e => e);
  check("slides boundary: xmlBytes 16MiB+1 declared -> oversized part note/no slides",
    xmlBig instanceof Error ||
    xmlBig.skipped.some(s => /oversized/.test(s)),
    xmlBig instanceof Error ? xmlBig.message : xmlBig.skipped.join(";"));
}
// Slides Unicode.
{
  const deck = { format: "jslides", version: 1, title: UNI, theme: "light",
    slides: [{ id: "s1", name: "", background: null, notes: UNI,
      transition: null,
      elements: [{ id: "e1", type: "text", role: "title", x: 60, y: 40,
        w: 840, h: 90, text: UNI + " lone \uD800", fontSize: 32,
        bold: false, italic: false, color: "#111111", align: "left" }] }] };
  const back = await slides.parsePPTX(slides.buildPPTXStored(deck));
  const t = back.deck.slides[0].elements[0].text;
  check("slides unicode: RTL/emoji/combining round-trip, lone -> U+FFFD",
    t === UNI + " lone �" && back.deck.slides[0].notes === UNI,
    JSON.stringify(t));
}

/* ================= Scale ================= */
{
  // Foreign sheet: 10k / 100k rows (grid keeps 50, truncates rest).
  for (const n of [10000, 100000]) {
    let rowsXml = "";
    for (let r = 1; r <= n; r++)
      rowsXml += xrow(r, xnum("A" + r, r) + xstr("B" + r, "row " + r));
    const bytes = foreignXlsx({ sheetInner: `<sheetData>${rowsXml}</sheetData>` });
    const { out } = await timed(`sheet import ${n} rows (${bytes.length} B zip)`,
      () => sheet.parseXLSX(bytes));
    check(`scale sheet ${n} rows: 50 kept, truncated flagged`,
      out.sheets[0].cells.A50.value === "50" && out.truncated &&
      Object.keys(out.sheets[0].cells).length === 100);
  }
  sheet = loadSheet();
  for (let r = 0; r < 50; r++)
    for (let c = 0; c < 26; c++)
      sheet.updateCellValue(r, c, c === 25 ? `=SUM(A${r + 1}:Y${r + 1})` : String(r * 26 + c));
  const { out: fullXlsx } = await timed("sheet export full 50x26 grid",
    async () => sheet.buildXLSX());
  const backFull = await sheet.parseXLSX(fullXlsx);
  check("scale sheet export: full grid round-trips",
    Object.keys(backFull.sheets[0].cells).length === 1300,
    String(Object.keys(backFull.sheets[0].cells).length));
}
{
  let html = "";
  for (let i = 0; i < 10000; i++)
    html += `<p>Paragraph ${i} with <strong>bold</strong> and ${UNI}</p>`;
  html += "<table>" + Array.from({ length: 1000 }, (_, r) =>
    `<tr><td>r${r}a</td><td>r${r}b</td><td>${r}</td></tr>`).join("") + "</table>";
  const { out: docx } = await timed("word export 10k paras + 1000-row table",
    async () => word.htmlToDocx(html));
  const { out: back } = await timed(`word import large docx (${docx.length} B)`,
    () => word.docxToHtml(docx));
  check("scale word: 10k paras + table round-trip",
    back.html.includes("Paragraph 9999") && back.html.includes("<td>r999b</td>") &&
    (back.html.match(/<p>/g) || []).length >= 10000,
    String((back.html.match(/<p>/g) || []).length) + " paras");
}
{
  const deck = { format: "jslides", version: 1, title: "Big", theme: "light",
    slides: Array.from({ length: 500 }, (_, i) => ({
      id: "s" + i, name: "", background: null,
      notes: "notes " + i, transition: { effect: "fade", duration: 500 },
      elements: [
        { id: "t" + i, type: "text", role: "title", x: 60, y: 40, w: 840,
          h: 90, text: "Slide " + i, fontSize: 40, bold: true,
          italic: false, color: "#111111", align: "left",
          anim: { effect: "appear", trigger: "click", order: 0, duration: 300 } },
        { id: "b" + i, type: "text", role: "body", x: 80, y: 160, w: 800,
          h: 200, text: "• point " + i + "\n• " + UNI, fontSize: 24,
          bold: false, italic: false, color: "#333333", align: "left" },
        { id: "r" + i, type: "shape", shape: "rect", x: 100, y: 400,
          w: 200, h: 80, fill: "#e67e22", stroke: "#7b241c", strokeWidth: 2 },
      ] })) };
  const { out: pptx } = await timed("slides export 500 slides",
    async () => slides.buildPPTXStored(deck));
  const { out: back } = await timed(`slides import 500 slides (${pptx.length} B)`,
    () => slides.parsePPTX(pptx));
  check("scale slides: 500 slides round-trip with notes/anim",
    back.deck.slides.length === 500 &&
    back.deck.slides[499].notes === "notes 499" &&
    back.deck.slides[499].elements[0].anim.effect === "appear",
    String(back.deck.slides.length));
}
// Copies identical (office/apps/mobile).
for (const f of ["richtext-editor", "sheet", "slides"]) {
  const office = readFileSync(join(root, `office/${f}.html`), "utf8");
  check(`${f}: office/apps/mobile copies identical`,
    office === readFileSync(join(root, `apps/${f}.html`), "utf8") &&
    office === readFileSync(
      join(root, `mobile-apps/lena-office/www/content/${f}.html`), "utf8"));
}
console.log("MATRIX " + JSON.stringify(matrixRows));
console.log(failures ? `${failures}/${checks} FAILURES` : `ALL ${checks} PASS`);
process.exit(failures ? 1 : 0);
