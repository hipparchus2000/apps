#!/usr/bin/env node
// LenaSheet .xlsx styles / conditional formats / native charts
// check (23 Dec 2026): headless vm round-trips, boundary + seeded
// random cases, malformed-input rejection, and optional
// LibreOffice-rewritten file re-import.
// Run: node mobile-apps/scripts/check-sheet-xlsx2.mjs [outdir] [loDir]
//   outdir: writes sample.xlsx there (point LibreOffice at it:
//     soffice --headless --convert-to csv sample.xlsx
//     soffice --headless --convert-to pdf sample.xlsx
//     soffice --headless --convert-to xlsx:"Calc MS Excel 2007 XML" sample.xlsx)
//   loDir:  dir holding the LibreOffice-rewritten sample.xlsx;
//           re-imports it and verifies styles/chart/cond survive.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { inflateRawSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let failures = 0, checks = 0;
const check = (name, ok, detail = "") => {
  checks++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};
const canon = v => Array.isArray(v) ? v.map(canon)
  : (v && typeof v === "object")
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])]))
    : v;
const eq = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

function loadApp() {
  const html = readFileSync(join(root, "office/sheet.html"), "utf8");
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
  vm.runInContext(script, ctx);
  return ctx.SheetApp;
}

/* --- minimal zip read/write for inspecting + crafting parts --- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (bytes) => {
  let c = 0xFFFFFFFF;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
};
function zipRead(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--)
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  const count = view.getUint16(eocd + 10, true);
  let off = view.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    const method = view.getUint16(off + 10, true);
    const compSize = view.getUint32(off + 20, true);
    const localOffset = view.getUint32(off + 42, true);
    const nameLen = view.getUint16(off + 28, true);
    const extraLen = view.getUint16(off + 30, true);
    const commentLen = view.getUint16(off + 32, true);
    const name = new TextDecoder().decode(
      bytes.subarray(off + 46, off + 46 + nameLen));
    const start = localOffset + 30 +
      view.getUint16(localOffset + 26, true) +
      view.getUint16(localOffset + 28, true);
    const comp = bytes.subarray(start, start + compSize);
    entries.set(name, method === 8 ? inflateRawSync(comp)
                                   : Buffer.from(comp));
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
function zipWrite(entries) {
  const enc = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const nameBytes = enc.encode(name);
    const body = typeof data === "string" ? enc.encode(data) : data;
    const crc = crc32(body);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, body.length, true);
    local.setUint16(26, nameBytes.length, true);
    chunks.push(Buffer.from(local.buffer), nameBytes, body);
    central.push({ nameBytes, crc, size: body.length, offset });
    offset += 30 + nameBytes.length + body.length;
  }
  const centralStart = offset;
  for (const c of central) {
    const head = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x02014b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 20, true);
    head.setUint16(8, 0x0800, true);
    head.setUint32(16, c.crc, true);
    head.setUint32(20, c.size, true);
    head.setUint32(24, c.size, true);
    head.setUint16(28, c.nameBytes.length, true);
    head.setUint32(42, c.offset, true);
    chunks.push(Buffer.from(head.buffer), c.nameBytes);
    offset += 46 + c.nameBytes.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length, true);
  end.setUint16(10, central.length, true);
  end.setUint32(12, offset - centralStart, true);
  end.setUint32(16, centralStart, true);
  chunks.push(Buffer.from(end.buffer));
  return Buffer.concat(chunks);
}
const partText = (entries, name) =>
  entries.has(name) ? entries.get(name).toString("utf8") : "";

/* --- rich sample workbook --- */
function buildSample(sheet) {
  sheet.sheets[0].name = "Sales Data";
  const set = (ref, value, format) => {
    const pos = sheet.parseCellRef(ref);
    sheet.updateCellValue(pos.row, pos.col, value);
    if (format) sheet.sheets[0].cells[ref].format = format;
  };
  set("A1", "Item", { fontFamily: "Arial, sans-serif", fontSize: "20px",
    fontWeight: "bold", fontStyle: "italic",
    textDecoration: "underline line-through", color: "#ff0000",
    backgroundColor: "#ffff00", textAlign: "center",
    whiteSpace: "normal" });
  set("B1", "Qty", { fontWeight: "bold", color: "#ffffff",
    backgroundColor: "#2c3e50", textAlign: "right",
    numberFormat: "#,##0.00" });
  set("A2", "Apples & <pears>");
  set("B2", "3");
  set("A3", "Pears");
  set("B3", "4.5");
  set("A4", "Total", { fontWeight: "bold" });
  set("B4", "=SUM(B2:B3)", { fontWeight: "bold",
    numberFormat: "£#,##0.00" });
  set("C2", "0.25", { numberFormat: "0.00%" });
  set("C3", "0.75", { numberFormat: "0%" });
  set("D2", "2026-12-23", { numberFormat: "yyyy-mm-dd" });
  set("E2", "50%");
  sheet.sheets[0].cells.F2.format =
    { fontWeight: "bold", backgroundColor: "#00ff00" }; // style-only
  sheet.sheets[0].condFormats = [
    { range: { startRow: 1, endRow: 2, startCol: 1, endCol: 1 }, op: ">",
      value: 4, style: { backgroundColor: "#f9e79f", color: "#ff0000",
                         fontWeight: "bold" } },
    { range: { startRow: 1, endRow: 2, startCol: 0, endCol: 0 },
      op: "contains", value: "ear",
      style: { backgroundColor: "#aed6f1" } },
    { range: { startRow: 1, endRow: 2, startCol: 2, endCol: 2 },
      op: "colorscale", minColor: "#f8696b", midColor: "#ffeb84",
      maxColor: "#63be7b", style: {} },
    { range: { startRow: 1, endRow: 3, startCol: 1, endCol: 1 },
      op: "databar", barColor: "#638ec6", style: {} },
    { range: { startRow: 1, endRow: 3, startCol: 1, endCol: 1 },
      op: "between", value: 3, value2: 8,
      style: { backgroundColor: "#d5f5e3" } },
  ];
  sheet.charts.push(
    { id: 1, type: "bar", range: "A2:B3", title: "Fruit & Veg <Sales>" },
    { id: 2, type: "line", range: "B2:B3", categoriesRange: "A2:A3",
      title: "Trend" },
    { id: 3, type: "pie", range: null, title: "Share",
      data: { labels: ["Apples", "Pears"], values: [3, 4.5] } });
  return sheet;
}

const sheet = buildSample(loadApp());
const xlsx = sheet.buildXLSX();
check("sample: xlsx is a zip", xlsx[0] === 0x50 && xlsx[1] === 0x4b,
  xlsx.length + " bytes");
const entries = zipRead(Buffer.from(xlsx));
for (const part of ["xl/styles.xml", "xl/drawings/drawing1.xml",
    "xl/drawings/_rels/drawing1.xml.rels",
    "xl/worksheets/_rels/sheet1.xml.rels",
    "xl/charts/chart1.xml", "xl/charts/chart2.xml",
    "xl/charts/chart3.xml"])
  check("sample: part " + part, entries.has(part));
const stylesXml = partText(entries, "xl/styles.xml");
check("styles: bold/italic/underline/strike",
  /<b\/>/.test(stylesXml) && /<i\/>/.test(stylesXml) &&
  /<u\/>/.test(stylesXml) && /<strike\/>/.test(stylesXml));
check("styles: font size 20px -> 15pt, Arial, red on yellow",
  stylesXml.includes('<sz val="15"/>') &&
  stylesXml.includes('<name val="Arial"/>') &&
  stylesXml.includes('rgb="FFFF0000"') &&
  stylesXml.includes('rgb="FFFFFF00"'));
check("styles: alignment centre + wrap, right",
  stylesXml.includes('horizontal="center"') &&
  stylesXml.includes('wrapText="1"') &&
  stylesXml.includes('horizontal="right"'));
check("styles: builtin #,##0.00 is numFmtId 4 in cellXfs",
  stylesXml.includes('numFmtId="4"'));
check("styles: custom £ format quoted, date format present",
  stylesXml.includes('formatCode="&quot;£&quot;#,##0.00"') &&
  stylesXml.includes('formatCode="yyyy-mm-dd"'));
check("styles: dxfs for conditional styles",
  /<dxfs count="3">/.test(stylesXml) &&
  stylesXml.includes('rgb="FFF9E79F"'));
const sheetXml = partText(entries, "xl/worksheets/sheet1.xml");
check("sheet: conditionalFormatting cellIs/containsText/colorScale/dataBar",
  sheetXml.includes('type="cellIs"') &&
  sheetXml.includes('operator="greaterThan"') &&
  sheetXml.includes('operator="between"') &&
  sheetXml.includes('type="containsText"') &&
  sheetXml.includes('type="colorScale"') &&
  sheetXml.includes('type="dataBar"') &&
  sheetXml.includes('sqref="B2:B3"'));
check("sheet: drawing rel referenced, text XML-escaped",
  sheetXml.includes('<drawing r:id="rId1"/>') &&
  sheetXml.includes("Apples &amp; &lt;pears&gt;"));
const chart1 = partText(entries, "xl/charts/chart1.xml");
check("chart1: native barChart, cached cats/values, escaped title",
  chart1.includes("<c:barChart>") && chart1.includes('<c:barDir val="col"/>') &&
  chart1.includes("'Sales Data'!$B$2:$B$3") &&
  chart1.includes("'Sales Data'!$A$2:$A$3") &&
  chart1.includes("<c:v>Apples &amp; &lt;pears&gt;</c:v>") &&
  chart1.includes("<c:v>4.5</c:v>") &&
  chart1.includes("Fruit &amp; Veg &lt;Sales&gt;"));
check("chart2: lineChart with separate categories ref",
  partText(entries, "xl/charts/chart2.xml").includes("<c:lineChart>"));
check("chart3: pieChart with literal cached points",
  partText(entries, "xl/charts/chart3.xml").includes("<c:pieChart>") &&
  partText(entries, "xl/charts/chart3.xml").includes("<c:numLit>"));
check("content types: styles/drawing/chart overrides",
  partText(entries, "[Content_Types].xml").includes("spreadsheetml.styles+xml") &&
  partText(entries, "[Content_Types].xml").includes("officedocument.drawing+xml") &&
  partText(entries, "[Content_Types].xml").includes("drawingml.chart+xml"));

const parsed = await sheet.parseXLSX(xlsx);
const cells = parsed.sheets[0].cells;
check("roundtrip: values + formula + sheet name",
  parsed.sheets[0].name === "Sales Data" &&
  cells.A2.value === "Apples & <pears>" && cells.B3.value === "4.5" &&
  cells.B4.value === "=SUM(B2:B3)");
check("roundtrip: A1 full style",
  eq(cells.A1.format, { fontWeight: "bold", fontStyle: "italic",
    textDecoration: "underline line-through", color: "#ff0000",
    fontFamily: "Arial, sans-serif", fontSize: "20px",
    backgroundColor: "#ffff00", textAlign: "center",
    whiteSpace: "normal" }), JSON.stringify(cells.A1.format));
check("roundtrip: B1 fill/colour/align/number format",
  cells.B1.format.backgroundColor === "#2c3e50" &&
  cells.B1.format.color === "#ffffff" &&
  cells.B1.format.textAlign === "right" &&
  cells.B1.format.numberFormat === "#,##0.00",
  JSON.stringify(cells.B1.format));
check("roundtrip: £ / percent / date formats, date literal restored",
  cells.B4.format.numberFormat === "£#,##0.00" &&
  cells.C2.format.numberFormat === "0.00%" &&
  cells.C3.format.numberFormat === "0%" &&
  cells.D2.value === "2026-12-23" &&
  cells.D2.format.numberFormat === "yyyy-mm-dd",
  JSON.stringify([cells.B4, cells.C2, cells.D2]));
check("roundtrip: raw 50% stays 0.5 with percent format",
  cells.E2.value === "0.5" && cells.E2.format.numberFormat === "0%",
  JSON.stringify(cells.E2));
check("roundtrip: style-only empty cell F2 kept",
  cells.F2 && cells.F2.value === "" &&
  cells.F2.format.backgroundColor === "#00ff00" &&
  cells.F2.format.fontWeight === "bold", JSON.stringify(cells.F2));
check("roundtrip: 5 conditional formats, order + styles preserved",
  parsed.condCount === 5 &&
  eq(parsed.sheets[0].condFormats.map(r => r.op),
     [">", "contains", "colorscale", "databar", "between"]) &&
  eq(parsed.sheets[0].condFormats[0].style,
     { fontWeight: "bold", color: "#ff0000",
       backgroundColor: "#f9e79f" }) &&
  parsed.sheets[0].condFormats[1].value === "ear" &&
  parsed.sheets[0].condFormats[2].midColor === "#ffeb84" &&
  parsed.sheets[0].condFormats[3].barColor === "#638ec6" &&
  parsed.sheets[0].condFormats[4].value2 === 8,
  JSON.stringify(parsed.sheets[0].condFormats));
check("roundtrip: 3 charts (bar range, line categories, pie snapshot)",
  parsed.chartCount === 3 &&
  parsed.sheets[0].charts[0].type === "bar" &&
  parsed.sheets[0].charts[0].range === "A2:B3" &&
  parsed.sheets[0].charts[0].title === "Fruit & Veg <Sales>" &&
  parsed.sheets[0].charts[1].type === "line" &&
  // Adjacent categories merge into the app two-column range form
  // (same getChartData result; ODS import does the same).
  parsed.sheets[0].charts[1].range === "A2:B3" &&
  parsed.sheets[0].charts[1].categoriesRange === null &&
  parsed.sheets[0].charts[2].type === "pie" &&
  eq(parsed.sheets[0].charts[2].data.values, [3, 4.5]),
  JSON.stringify(parsed.sheets[0].charts));

/* --- boundary cases --- */
{
  const s = loadApp();
  s.updateCellValue(49, 25, "corner"); // Z50, last grid cell
  s.sheets[0].cells.Z50.format = { fontSize: "1000px",
    backgroundColor: "#123456" };
  s.sheets[0].cells.A1.format = { fontSize: "1px" };
  s.sheets[0].condFormats = [
    { range: { startRow: 0, endRow: 49, startCol: 0, endCol: 25 },
      op: "<=", value: 0, style: { backgroundColor: "red" } }];
  const back = await s.parseXLSX(s.buildXLSX());
  check("boundary: Z50 value+fill, font sizes clamped 409pt/1pt",
    back.sheets[0].cells.Z50.value === "corner" &&
    back.sheets[0].cells.Z50.format.backgroundColor === "#123456" &&
    back.sheets[0].cells.Z50.format.fontSize === "545px" &&
    back.sheets[0].cells.A1.format.fontSize === "1px",
    JSON.stringify([back.sheets[0].cells.Z50, back.sheets[0].cells.A1]));
  check("boundary: full-grid cond range, named colour -> hex",
    back.condCount === 1 &&
    back.sheets[0].condFormats[0].range.endRow === 49 &&
    back.sheets[0].condFormats[0].style.backgroundColor === "#ff0000");
}
{
  const s = loadApp();
  const back = await s.parseXLSX(s.buildXLSX());
  check("boundary: empty workbook round-trips, no charts/cond",
    back.sheetCount === 1 && back.chartCount === 0 &&
    back.condCount === 0 && !back.truncated);
}

/* --- seeded random round-trip --- */
{
  let seed = 20261223;
  const rnd = () => { // mulberry32
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const s = loadApp();
  const expected = {};
  const sizes = ["12px", "14px", "16px", "18px", "20px"];
  const families = ["Arial, sans-serif", "'Courier New', monospace",
    "'Times New Roman', serif", "Verdana, sans-serif"];
  const numFmts = ["0.00", "#,##0", "#,##0.00", "0%", "0.00%",
    "£#,##0", "£#,##0.00"];
  const hex = () => "#" + [0, 1, 2].map(() =>
    Math.floor(rnd() * 256).toString(16).padStart(2, "0")).join("");
  for (let i = 0; i < 40; i++) {
    const row = Math.floor(rnd() * 50), col = Math.floor(rnd() * 26);
    const ref = s.getCellRef(row, col);
    if (expected[ref]) continue;
    const format = {};
    if (rnd() < 0.6) format.fontWeight = "bold";
    if (rnd() < 0.4) format.fontStyle = "italic";
    const deco = [];
    if (rnd() < 0.4) deco.push("underline");
    if (rnd() < 0.3) deco.push("line-through");
    if (deco.length) format.textDecoration = deco.join(" ");
    if (rnd() < 0.6) format.color = hex();
    if (rnd() < 0.6) format.backgroundColor = hex();
    if (rnd() < 0.5) format.fontSize = pick(sizes);
    if (rnd() < 0.5) format.fontFamily = pick(families);
    if (rnd() < 0.5) format.textAlign = pick(["left", "center", "right"]);
    if (rnd() < 0.4) format.whiteSpace = pick(["normal", "nowrap"]);
    if (rnd() < 0.5) format.numberFormat = pick(numFmts);
    s.updateCellValue(row, col, String(Math.floor(rnd() * 1000)));
    s.sheets[0].cells[ref].format = format;
    expected[ref] = format;
  }
  const ops = [">", "<", ">=", "<=", "=", "<>"];
  const condExpected = [];
  for (let i = 0; i < 12; i++) {
    const r1 = Math.floor(rnd() * 40), c1 = Math.floor(rnd() * 20);
    const range = { startRow: r1, endRow: r1 + Math.floor(rnd() * 5),
      startCol: c1, endCol: c1 + Math.floor(rnd() * 3) };
    const kind = rnd();
    let rule;
    if (kind < 0.5) rule = { range, op: pick(ops),
      value: Math.floor(rnd() * 100),
      style: { backgroundColor: hex(), color: hex(),
               fontWeight: "bold" } };
    else if (kind < 0.65) rule = { range, op: "between",
      value: 1, value2: 99, style: { backgroundColor: hex() } };
    else if (kind < 0.8) rule = { range, op: "contains",
      value: "x&<y", style: { backgroundColor: hex() } };
    else if (kind < 0.9) rule = { range, op: "colorscale",
      minColor: hex(), midColor: rnd() < 0.5 ? hex() : "",
      maxColor: hex(), style: {} };
    else rule = { range, op: "databar", barColor: hex(), style: {} };
    condExpected.push(rule);
  }
  s.sheets[0].condFormats = condExpected;
  const back = await s.parseXLSX(s.buildXLSX());
  let formatOk = true, formatDetail = "";
  for (const ref in expected) {
    const got = back.sheets[0].cells[ref] &&
      back.sheets[0].cells[ref].format;
    if (!eq(got, expected[ref])) {
      formatOk = false;
      formatDetail = ref + " want " + JSON.stringify(expected[ref]) +
        " got " + JSON.stringify(got);
      break;
    }
  }
  check("random(seed 20261223): " + Object.keys(expected).length +
    " styled cells round-trip", formatOk, formatDetail);
  check("random: 12 conditional formats round-trip in order",
    eq(back.sheets[0].condFormats, condExpected),
    JSON.stringify(back.sheets[0].condFormats));
}

/* --- multi-sheet + full import path --- */
{
  const s = loadApp();
  s.updateCellValue(0, 0, "Jan"); s.updateCellValue(0, 1, "10");
  s.updateCellValue(1, 0, "Feb"); s.updateCellValue(1, 1, "20");
  s.addSheet("Other Sheet");
  s.updateCellValue(0, 0, "note");
  s.sheets[1].cells.A1.format = { fontWeight: "bold", color: "#0000ff" };
  s.sheets[1].condFormats = [
    { range: { startRow: 0, endRow: 0, startCol: 0, endCol: 0 },
      op: "=", value: "note", style: { backgroundColor: "#f9e79f" } }];
  s.charts.push({ id: 9, type: "bar", range: "Sheet1!A1:B2",
                  title: "Cross-sheet" });
  const back = await s.parseXLSX(s.buildXLSX());
  check("multi-sheet: styles/cond on sheet 2, cross-sheet chart range",
    back.sheetCount === 2 &&
    back.sheets[1].cells.A1.format.fontWeight === "bold" &&
    back.sheets[1].condFormats.length === 1 &&
    back.sheets[1].condFormats[0].value === "note" &&
    back.sheets[1].charts.length === 1 &&
    back.sheets[1].charts[0].range === "Sheet1!A1:B2",
    JSON.stringify(back.sheets[1]));
  const s2 = buildSample(loadApp());
  const imported = await loadApp().importXLSXBuffer(s2.buildXLSX(),
                                                   "sample.xlsx");
  check("importXLSXBuffer: parsed counts reported",
    imported.chartCount === 3 && imported.condCount === 5);
}

/* --- crafted foreign / malformed parts --- */
const crafted = (sheetXml, extra = {}) => zipWrite(new Map(Object.entries({
  "[Content_Types].xml": "<Types/>",
  "xl/workbook.xml": '<?xml version="1.0"?><workbook ' +
    'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels": '<?xml version="1.0"?><Relationships ' +
    'xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/worksheets/sheet1.xml": sheetXml,
  ...extra,
})));
const ws = inner => '<?xml version="1.0"?><worksheet ' +
  'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  inner + "</worksheet>";
{
  // Shared strings, theme/indexed colours, top10 + expression
  // dropped, shared formula follower degrades to cached value.
  const s = loadApp();
  const file = crafted(ws(
    '<sheetData><row r="1">' +
    '<c r="A1" t="s" s="1"><v>0</v></c>' +
    '<c r="B1"><f t="shared" ref="B1:B2" si="0">A1*2</f><v>6</v></c>' +
    '<c r="B2"><f t="shared" si="0"/><v>8</v></c>' +
    '<c r="C1" s="2"><v>0.5</v></c></row></sheetData>' +
    '<conditionalFormatting sqref="B1:B2">' +
    '<cfRule type="top10" priority="1" rank="2" dxfId="0"/></conditionalFormatting>' +
    '<conditionalFormatting sqref="B1:B2">' +
    '<cfRule type="expression" priority="2" dxfId="0">' +
    "<formula>B1&gt;5</formula></cfRule></conditionalFormatting>"),
    { "xl/sharedStrings.xml": '<?xml version="1.0"?><sst count="1" uniqueCount="1">' +
        "<si><t>Shared &amp; text</t></si></sst>",
      "xl/styles.xml": '<?xml version="1.0"?><styleSheet ' +
        'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
        '<font><b/><color theme="4"/><sz val="12"/>' +
        '<name val="Georgia"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill>' +
        '<fill><patternFill patternType="gray125"/></fill>' +
        '<fill><patternFill patternType="solid">' +
        '<fgColor indexed="10"/></patternFill></fill></fills>' +
        '<borders count="1"><border/></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="3">' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
        '<xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
        "</cellXfs></styleSheet>" });
  const back = await s.parseXLSX(file);
  const c = back.sheets[0].cells;
  check("foreign: shared string + theme font colour + indexed fill",
    c.A1.value === "Shared & text" &&
    c.A1.format.fontWeight === "bold" &&
    c.A1.format.color === "#4472c4" &&
    c.A1.format.backgroundColor === "#ff0000" &&
    c.A1.format.fontFamily === "Georgia" &&
    c.A1.format.fontSize === "16px", JSON.stringify(c.A1));
  check("foreign: builtin percent format id 10",
    c.C1.format.numberFormat === "0.00%");
  check("foreign: shared formula master kept, follower cached + counted",
    c.B1.value === "=A1*2" && c.B2.value === "8" &&
    back.untranslated === 1, JSON.stringify([c.B1, c.B2, back.untranslated]));
  check("foreign: top10 + expression cond dropped and counted",
    back.condCount === 0 && back.dropped.condFormats === 2,
    JSON.stringify(back.dropped));
}
const rejects = async (name, bytes) => {
  let rejected = false, message = "";
  try { await loadApp().parseXLSX(bytes); }
  catch (e) { rejected = true; message = e.message; }
  check("malformed rejected: " + name, rejected, message);
};
await rejects("non-zip bytes", new Uint8Array([9, 9, 9, 9]));
await rejects("truncated zip", xlsx.slice(0, xlsx.length - 40));
await rejects("no workbook.xml", zipWrite(new Map([["a.txt", "hi"]])));
await rejects("missing sheet part", crafted(ws("<sheetData/>")).length &&
  zipWrite(new Map(Object.entries({
    "xl/workbook.xml": '<?xml version="1.0"?><workbook ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0"?><Relationships>' +
      '<Relationship Id="rId1" Type="x/worksheet" Target="worksheets/gone.xml"/></Relationships>',
  }))));
await rejects("shared string index out of range",
  crafted(ws('<sheetData><row r="1"><c r="A1" t="s"><v>7</v></c></row></sheetData>'),
    { "xl/sharedStrings.xml": "<sst><si><t>only</t></si></sst>" }));
await rejects("style index out of range",
  crafted(ws('<sheetData><row r="1"><c r="A1" s="9"><v>1</v></c></row></sheetData>'),
    { "xl/styles.xml": "<styleSheet><cellXfs count=\"1\">" +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellXfs></styleSheet>' }));
await rejects("DOCTYPE entity declaration",
  crafted('<?xml version="1.0"?><!DOCTYPE worksheet [<!ENTITY x "y">]>' +
    ws("<sheetData/>")));
{
  const many = new Map();
  for (let i = 0; i < 513; i++) many.set("part" + i + ".xml", "<x/>");
  await rejects("over 512 zip parts", zipWrite(many));
}
{
  // Unsupported chart type drops the chart, not the workbook.
  const s = buildSample(loadApp());
  const parts = zipRead(Buffer.from(s.buildXLSX()));
  parts.set("xl/charts/chart1.xml",
    Buffer.from(partText(parts, "xl/charts/chart1.xml")
      .replace(/barChart/g, "scatterChart")));
  const back = await s.parseXLSX(zipWrite(parts));
  check("malformed-ish: scatter chart dropped, others kept",
    back.chartCount === 2 && back.dropped.charts === 1,
    JSON.stringify(back.dropped));
}

/* --- file identity / native default --- */
{
  const office = readFileSync(join(root, "office/sheet.html"), "utf8");
  const copy = readFileSync(join(root, "apps/sheet.html"), "utf8");
  check("office/apps sheet copies identical", office === copy);
  check("GUID header kept",
    office.startsWith("<!-- LENAOS-LINK: 721d38f9-f786-55ad-9d17-fa4aa1bf9ef2"));
  check("native save still .ods, xlsx is export/import only",
    office.includes("currentFileName = filename.replace(/\\.[^.]+$/, '') + '.ods'") &&
    office.includes("exportXLSX()"));
}

if (process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true });
  writeFileSync(join(process.argv[2], "sample.xlsx"), xlsx);
  console.log("sample written to " + join(process.argv[2], "sample.xlsx"));
}
if (process.argv[3]) {
  const loBytes = readFileSync(join(process.argv[3], "sample.xlsx"));
  const loParts = zipRead(loBytes);
  const loSheetXml = [...loParts.keys()]
    .filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .map(n => partText(loParts, n)).join("");
  check("LO rewrite: conditionalFormatting XML preserved",
    loSheetXml.includes("conditionalFormatting") &&
    loSheetXml.includes("colorScale"), [...loParts.keys()].join(","));
  check("LO rewrite: chart part(s) preserved",
    [...loParts.keys()].some(n => /^xl\/charts\/chart\d+\.xml$/.test(n)));
  const lo = await loadApp().parseXLSX(loBytes);
  const lc = lo.sheets[0].cells;
  check("LO rewrite re-import: values + formula",
    lc.A2.value === "Apples & <pears>" && lc.B3.value === "4.5" &&
    /^=SUM/.test(lc.B4.value), JSON.stringify([lc.A2, lc.B4]));
  check("LO rewrite re-import: A1 bold/italic/colour/fill survive",
    lc.A1.format.fontWeight === "bold" &&
    lc.A1.format.fontStyle === "italic" &&
    lc.A1.format.color === "#ff0000" &&
    lc.A1.format.backgroundColor === "#ffff00",
    JSON.stringify(lc.A1.format));
  check("LO rewrite re-import: number formats survive",
    /£/.test(lc.B4.format.numberFormat || "") &&
    /%/.test(lc.C2.format.numberFormat || "") &&
    /yyyy|dd/.test(lc.D2.format.numberFormat || ""),
    JSON.stringify([lc.B4.format, lc.C2.format, lc.D2.format]));
  check("LO rewrite re-import: charts survive",
    lo.chartCount >= 1 &&
    lo.sheets[0].charts.some(c => c.type === "bar"),
    JSON.stringify(lo.sheets[0].charts));
  check("LO rewrite re-import: conditional formats survive",
    lo.condCount >= 3 &&
    lo.sheets[0].condFormats.some(r => r.op === "colorscale"),
    JSON.stringify(lo.sheets[0].condFormats));
}
console.log(failures ? `${failures}/${checks} FAILURES` : `ALL ${checks} PASS`);
process.exit(failures ? 1 : 0);
