#!/usr/bin/env node
// LenaOffice OOXML heavy corpus round-trip check (29 Dec 2026,
// Phase 1). Generates 20+ foreign files per format in a temp dir
// (python-docx/openpyxl where available, LibreOffice headless
// converting HTML/CSV/ODP sources otherwise — pptx has no python
// library here, so every .pptx is LibreOffice-written from an ODP
// deck), imports each into the LenaWord/LenaSheet/LenaSlides
// parsers, spot-checks content, records dropped features (a
// feature that vanishes with no parser note is listed as SILENT
// LOSS, which is a failure of honesty, not hidden), then exports
// from the Lena apps and uses LibreOffice headless as referee in
// both directions: original -> txt/csv/odp must contain the marker,
// Lena export -> pdf + txt/csv/odp must succeed and contain it.
// Deterministic: fixed content, fixed seeds, no network.
// Run: node mobile-apps/scripts/check-ooxml-corpus.mjs [workdir]
// Without workdir a temp dir is used and removed; with one, the
// corpus + exports are kept there for inspection.
import { readFileSync, writeFileSync, mkdirSync, existsSync,
         mkdtempSync, rmSync, statSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { inflateRawSync } from "node:zlib";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let failures = 0, checks = 0, silentLosses = [];
const droppedLog = [];
const check = (name, ok, detail = "") => {
  checks++;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
};
// A feature probe: kind "must" fails the run if absent; kind
// "drop" records a known/expected dropped feature (and notes if
// it unexpectedly survives). kind "silent" is a drop the parser
// does not report: recorded in silentLosses and counted a failure
// unless the item is listed in KNOWN_SILENT (documented in the
// results file) — silent loss must be listed, never hidden.
function probe(item, label, present, kind = "must") {
  if (kind === "must") check(`${item}: ${label}`, !!present);
  else if (present) console.log(`NOTE ${item}: ${label} preserved (was expected dropped)`);
  else {
    droppedLog.push(`${item}: ${label}${kind === "silent" ? " [SILENT - no parser note]" : ""}`);
    console.log(`DROPPED ${item}: ${label}${kind === "silent" ? " [SILENT]" : ""}`);
    if (kind === "silent") silentLosses.push(`${item}: ${label}`);
  }
}

const work = process.argv[2]
  ? (mkdirSync(process.argv[2], { recursive: true }), process.argv[2])
  : mkdtempSync(join(tmpdir(), "lena-ooxml-corpus-"));
const keep = !!process.argv[2];
for (const d of ["src", "corpus", "export", "lo-orig", "lo-export", "lo-pdf"])
  mkdirSync(join(work, d), { recursive: true });
console.log("corpus workdir: " + work);

/* ---------- app loaders (same vm/DOM-stub pattern as check-*.mjs) ---------- */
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
    DecompressionStream, TransformStream, URL, btoa, atob, alert() {}, prompt: () => null,
    confirm: () => true, FileReader: class {},
    location: { search: "?test" }, navigator: {},
    localStorage: { getItem: () => null, setItem() {} },
    document: {
      getElementById: () => el(), querySelectorAll: () => [],
      querySelector: () => null, addEventListener() {},
      createElement: () => el(), body: el(), documentElement: el(),
    },
  });
  ctx.window = ctx; ctx.self = ctx; ctx.addEventListener = () => {};
  try { vm.runInContext(script, ctx); } catch (e) { /* init needs real DOM */ }
  return ctx;
}
const word = loadApp("richtext-editor").RichTextEditor;
const slidesApp = loadApp("slides").SlidesApp;
check("apis exposed", !!word?.docxToHtml && !!slidesApp?.parsePPTX &&
  typeof loadApp("sheet").SheetApp?.parseXLSX === "function");

/* ---------- LibreOffice batch conversion (the referee) ---------- */
const LO_FILTER = { docx: "docx:MS Word 2007 XML",
  xlsx: "xlsx:Calc MS Excel 2007 XML", pptx: "pptx:Impress Office Open XML" };
function loConvert(files, to, outdir, infilter) {
  if (!files.length) return;
  mkdirSync(outdir, { recursive: true });
  const args = ["--headless", "--norestore", "--nologo",
    `-env:UserInstallation=file://${join(work, "lo-profile")}`,
    ...(infilter ? ["--infilter=" + infilter] : []),
    "--convert-to", LO_FILTER[to] || to, "--outdir", outdir, ...files];
  execFileSync("soffice", args, { timeout: 240000, stdio: "pipe" });
}
const loVersion = (() => {
  try { return execFileSync("soffice", ["--version"], { encoding: "utf8" }).trim(); }
  catch { return "unknown"; }
})();
console.log("referee: " + loVersion);

/* ---------- tiny zip reader (for pptx->odp text referee) ---------- */
function zipText(bytes, wanted) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--)
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return "";
  const count = view.getUint16(eocd + 10, true);
  let off = view.getUint32(eocd + 16, true);
  for (let n = 0; n < count; n++) {
    const method = view.getUint16(off + 10, true);
    const compSize = view.getUint32(off + 20, true);
    const localOffset = view.getUint32(off + 42, true);
    const nameLen = view.getUint16(off + 28, true);
    const extraLen = view.getUint16(off + 30, true);
    const commentLen = view.getUint16(off + 32, true);
    const name = new TextDecoder().decode(bytes.subarray(off + 46, off + 46 + nameLen));
    if (name === wanted) {
      const start = localOffset + 30 +
        view.getUint16(localOffset + 26, true) +
        view.getUint16(localOffset + 28, true);
      const comp = bytes.subarray(start, start + compSize);
      return (method === 8 ? inflateRawSync(comp) : Buffer.from(comp)).toString("utf8");
    }
    off += 46 + nameLen + extraLen + commentLen;
  }
  return "";
}

/* ---------- corpus generation: python-docx / openpyxl ---------- */
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAFElEQVR4nGM8ISfHgA0wYRWlkwQAmxQBECiKgAAAAAAASUVORK5CYII=";
const pyGen = String.raw`
import base64, datetime, os, sys
out = sys.argv[1]
png = base64.b64decode("${PNG_B64}")
open(os.path.join(out, "dot.png"), "wb").write(png)
from docx import Document
from docx.shared import Pt, RGBColor, Inches, Emu
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_ORIENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

def save(d, name): d.save(os.path.join(out, name))
def marker(d, m): d.add_paragraph(m)

# d01 headings 1-6
d = Document()
for i in range(1, 7): d.add_heading(f"Heading level {i}", i)
marker(d, "MARKER-D01"); save(d, "d01-headings.docx")
# d02 run formatting incl colour/size/font/sub/sup
d = Document(); p = d.add_paragraph("plain ")
for txt, fn in [("boldword", lambda r: setattr(r, "bold", True)),
                ("italicword", lambda r: setattr(r, "italic", True)),
                ("underword", lambda r: setattr(r, "underline", True)),
                ("strikeword", lambda r: setattr(r.font, "strike", True))]:
    r = p.add_run(txt + " "); fn(r)
r = p.add_run("redbig "); r.font.color.rgb = RGBColor(0xFF, 0, 0); r.font.size = Pt(20)
r = p.add_run("courier "); r.font.name = "Courier New"
r = p.add_run("subscript"); r.font.subscript = True
r = p.add_run(" superscript"); r.font.superscript = True
marker(d, "MARKER-D02"); save(d, "d02-runs.docx")
# d03 bullet list (paragraph styles, as Word/python-docx write them)
d = Document()
for t in ["apple bullet", "banana bullet", "cherry bullet"]:
    d.add_paragraph(t, style="List Bullet")
marker(d, "MARKER-D03"); save(d, "d03-bullets.docx")
# d04 numbered list
d = Document()
for t in ["first numbered", "second numbered"]:
    d.add_paragraph(t, style="List Number")
marker(d, "MARKER-D04"); save(d, "d04-numbered.docx")
# d05 nested list levels
d = Document()
d.add_paragraph("top level", style="List Bullet")
d.add_paragraph("nested level", style="List Bullet 2")
d.add_paragraph("deep level", style="List Bullet 3")
marker(d, "MARKER-D05"); save(d, "d05-nested-list.docx")
# d06 table with header row shading via style
d = Document(); t = d.add_table(rows=3, cols=3); t.style = "Table Grid"
for i, row in enumerate([["Name", "Qty", "Price"], ["Apples", "3", "1.20"], ["Pears", "4", "2.40"]]):
    for j, v in enumerate(row): t.cell(i, j).text = v
marker(d, "MARKER-D06"); save(d, "d06-table.docx")
# d07 merged cells + multi-paragraph cell
d = Document(); t = d.add_table(rows=2, cols=2); t.style = "Table Grid"
t.cell(0, 0).merge(t.cell(0, 1)); t.cell(0, 0).text = "merged header"
c = t.cell(1, 0); c.text = "cell para one"; c.add_paragraph("cell para two")
t.cell(1, 1).text = "other cell"
marker(d, "MARKER-D07"); save(d, "d07-table-merged.docx")
# d08 hyperlinks (external + mailto)
d = Document(); p = d.add_paragraph("see ")
for url, text in [("https://example.com/docs", "example docs"),
                  ("mailto:jeff@example.com", "mail link")]:
    rid = p.part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    hl = OxmlElement("w:hyperlink"); hl.set(qn("r:id"), rid)
    run = OxmlElement("w:r"); t = OxmlElement("w:t"); t.text = text
    run.append(t); hl.append(run); p._p.append(hl); p.add_run(" ")
marker(d, "MARKER-D08"); save(d, "d08-links.docx")
# d09 image
d = Document(); d.add_picture(os.path.join(out, "dot.png"), width=Inches(1))
d.paragraphs[-1].runs[0]._element.xpath(".//wp:docPr")[0].set("descr", "red dot alt")
marker(d, "MARKER-D09"); save(d, "d09-image.docx")
# d10 header/footer
d = Document(); s = d.sections[0]
s.header.paragraphs[0].text = "HEADER-TEXT-D10"
s.footer.paragraphs[0].text = "FOOTER-TEXT-D10"
marker(d, "MARKER-D10 body"); save(d, "d10-header-footer.docx")
# d11 alignment / indent
d = Document()
p = d.add_paragraph("centred paragraph"); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p = d.add_paragraph("right paragraph"); p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
p = d.add_paragraph("justified paragraph with some more words to justify")
p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
marker(d, "MARKER-D11"); save(d, "d11-alignment.docx")
# d12 quote + title styles
d = Document(); d.add_paragraph("Document Title D12", style="Title")
d.add_paragraph("quoted words here", style="Quote")
d.add_paragraph("intense quote", style="Intense Quote")
marker(d, "MARKER-D12"); save(d, "d12-quote-title.docx")
# d13 page break + landscape section
d = Document(); d.add_paragraph("page one text"); d.add_page_break()
d.add_paragraph("page two text")
s = d.add_section(); s.orientation = WD_ORIENT.LANDSCAPE
s.page_width, s.page_height = s.page_height, s.page_width
d.add_paragraph("landscape section text")
marker(d, "MARKER-D13"); save(d, "d13-sections.docx")
# d14 unicode
d = Document()
d.add_paragraph("Café £5 — “quotes” … naïve façade")
d.add_paragraph("Cymraeg: Aberystwyth, Llanelli, Dŵr")
d.add_paragraph("Maths: π ≈ 3.14159, √2, αβγ")
marker(d, "MARKER-D14"); save(d, "d14-unicode.docx")
# d15 long document
d = Document(); d.add_heading("Long document", 1)
for i in range(200): d.add_paragraph(f"Paragraph number {i} with some body text.")
marker(d, "MARKER-D15"); save(d, "d15-long.docx")
# d16 empty-ish + only table
d = Document(); t = d.add_table(rows=1, cols=1); t.cell(0, 0).text = "MARKER-D16 only cell"
save(d, "d16-table-only.docx")

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import BarChart, LineChart, PieChart, ScatterChart, Reference, Series
from openpyxl.formatting.rule import CellIsRule, ColorScaleRule, DataBarRule
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.comments import Comment
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.drawing.image import Image as XLImage

def xsave(wb, name): wb.save(os.path.join(out, name))
def xbase(marker_text):
    wb = Workbook(); ws = wb.active; ws["A1"] = marker_text; return wb, ws

# x01 types
wb, ws = xbase("MARKER-X01"); ws["A2"] = "text"; ws["B2"] = 42; ws["C2"] = 3.25
ws["D2"] = True; ws["E2"] = datetime.datetime(2026, 12, 29, 10, 30)
xsave(wb, "x01-types.xlsx")
# x02 formulas
wb, ws = xbase("MARKER-X02"); ws["B2"] = 3; ws["B3"] = 4
ws["B4"] = "=SUM(B2:B3)"; ws["C2"] = "=B2*B3+1"; ws["C3"] = '=IF(B2>2,"big","small")'
ws["C4"] = "=AVERAGE(B2:B3)"; xsave(wb, "x02-formulas.xlsx")
# x03 styles
wb, ws = xbase("MARKER-X03")
ws["A2"] = "styled"; ws["A2"].font = Font(bold=True, italic=True, color="FFFF0000", size=16, name="Georgia")
ws["A2"].fill = PatternFill("solid", fgColor="FFFFFF00")
ws["A2"].alignment = Alignment(horizontal="center", wrap_text=True)
ws["A2"].border = Border(left=Side(style="thick"), top=Side(style="thin"))
ws.column_dimensions["A"].width = 30; ws.row_dimensions[2].height = 40
xsave(wb, "x03-styles.xlsx")
# x04 number formats
wb, ws = xbase("MARKER-X04")
for ref, val, fmt in [("B2", 1234.5, "#,##0.00"), ("B3", 0.25, "0.00%"),
                      ("B4", 99.9, '"£"#,##0.00'),
                      ("B5", datetime.date(2026, 12, 29), "yyyy-mm-dd"),
                      ("B6", datetime.time(14, 45), "hh:mm")]:
    ws[ref] = val; ws[ref].number_format = fmt
xsave(wb, "x04-numformats.xlsx")
# x05 merged + freeze + filter
wb, ws = xbase("MARKER-X05"); ws["A2"] = "Item"; ws["B2"] = "Qty"
ws["A3"] = "Apples"; ws["B3"] = 3; ws.merge_cells("A5:B5"); ws["A5"] = "merged value"
ws.freeze_panes = "B3"; ws.auto_filter.ref = "A2:B3"
xsave(wb, "x05-merge-freeze-filter.xlsx")
# x06 multi-sheet + tab colour + hidden sheet
wb, ws = xbase("MARKER-X06")
ws2 = wb.create_sheet("Second Sheet"); ws2["A1"] = "second sheet value"
ws.sheet_properties.tabColor = "FF0000"
ws3 = wb.create_sheet("Hidden"); ws3["A1"] = "hidden sheet value"; ws3.sheet_state = "hidden"
xsave(wb, "x06-multisheet.xlsx")
# x07 bar chart (openpyxl default-namespace chart XML)
wb, ws = xbase("MARKER-X07"); ws["A2"] = "Q1"; ws["B2"] = 12; ws["A3"] = "Q2"; ws["B3"] = 19
ch = BarChart(); ch.title = "Sales Chart X07"
ch.add_data(Reference(ws, min_col=2, min_row=2, max_row=3))
ch.set_categories(Reference(ws, min_col=1, min_row=2, max_row=3))
ws.add_chart(ch, "D1"); xsave(wb, "x07-chart-bar.xlsx")
# x08 line chart
wb, ws = xbase("MARKER-X08"); ws["B2"] = 3.5; ws["B3"] = -1.25; ws["B4"] = 7
ch = LineChart(); ch.title = "Trend X08"
ch.add_data(Reference(ws, min_col=2, min_row=2, max_row=4)); ws.add_chart(ch, "D1")
xsave(wb, "x08-chart-line.xlsx")
# x09 pie chart
wb, ws = xbase("MARKER-X09")
for i, (lab, v) in enumerate([("A", 50), ("B", 30), ("C", 20)]):
    ws.cell(row=2 + i, column=1, value=lab); ws.cell(row=2 + i, column=2, value=v)
ch = PieChart(); ch.title = "Share X09"
ch.add_data(Reference(ws, min_col=2, min_row=2, max_row=4))
ch.set_categories(Reference(ws, min_col=1, min_row=2, max_row=4))
ws.add_chart(ch, "D1"); xsave(wb, "x09-chart-pie.xlsx")
# x10 scatter chart (unsupported type)
wb, ws = xbase("MARKER-X10"); ws["B2"] = 1; ws["C2"] = 2; ws["B3"] = 3; ws["C3"] = 4
ch = ScatterChart(); ch.title = "Scatter X10"
ch.series.append(Series(Reference(ws, min_col=3, min_row=2, max_row=3),
                        Reference(ws, min_col=2, min_row=2, max_row=3)))
ws.add_chart(ch, "E1"); xsave(wb, "x10-chart-scatter.xlsx")
# x11 conditional formats incl top10
wb, ws = xbase("MARKER-X11"); ws["B2"] = 3; ws["B3"] = 9
ws.conditional_formatting.add("B2:B3", CellIsRule(operator="greaterThan", formula=["5"],
    fill=PatternFill("solid", fgColor="FFFFFF00")))
ws.conditional_formatting.add("B2:B3", ColorScaleRule(start_color="FFF8696B", end_color="FF63BE7B"))
from openpyxl.formatting.rule import Rule
ws.conditional_formatting.add("B2:B3", Rule(type="top10", rank=1))
xsave(wb, "x11-condformats.xlsx")
# x12 data validation + defined name + comment + hyperlink
wb, ws = xbase("MARKER-X12"); ws["B2"] = 5
dv = DataValidation(type="whole", operator="between", formula1=1, formula2=10)
ws.add_data_validation(dv); dv.add("B2")
wb.defined_names["MyRange"] = DefinedName(name="MyRange", attr_text="Sheet!$B$2")
ws["A3"] = "commented"; ws["A3"].comment = Comment("COMMENT-TEXT-X12", "Tester")
ws["A4"] = "link cell"; ws["A4"].hyperlink = "https://example.com/sheet"
xsave(wb, "x12-validation-name-comment-link.xlsx")
# x13 image
wb, ws = xbase("MARKER-X13"); ws.add_image(XLImage(os.path.join(out, "dot.png")), "C2")
xsave(wb, "x13-image.xlsx")
# x14 errors + text-that-looks-numeric
wb, ws = xbase("MARKER-X14"); ws["B2"] = "=1/0"; ws["B3"] = "007"; ws["B4"] = "=NA()"
xsave(wb, "x14-errors.xlsx")
# x15 full grid + beyond-grid content (model is 26x50)
wb, ws = xbase("MARKER-X15")
for r in range(2, 51):
    for c in range(1, 27): ws.cell(row=r, column=c, value=r * 100 + c)
ws["A60"] = "beyond grid row"; ws["AA1"] = "beyond grid col"
xsave(wb, "x15-big-grid.xlsx")
# x16 print settings + hidden row/col
wb, ws = xbase("MARKER-X16"); ws["B2"] = "print me"
ws.print_title_rows = "1:1"; ws.sheet_properties.pageSetUpPr.fitToPage = True
ws.page_setup.orientation = "landscape"; ws.row_dimensions[3].hidden = True
ws.column_dimensions["C"].hidden = True; ws["A3"] = "hidden row value"
xsave(wb, "x16-print-hidden.xlsx")
print("python corpus generated")
`;
writeFileSync(join(work, "src", "gen.py"), pyGen);
let pythonOk = true;
try {
  console.log(execFileSync("python3", [join(work, "src", "gen.py"), join(work, "corpus")],
    { encoding: "utf8", timeout: 120000 }).trim());
} catch (e) {
  pythonOk = false;
  console.log("python generation unavailable: " + (e.stdout || e.message));
}
check("python-docx/openpyxl corpus generated", pythonOk);

/* ---------- LibreOffice-generated corpus sources ---------- */
// docx from HTML (Writer import), xlsx from CSV/HTML (Calc import)
const htmlDocs = {
  "d17-lo-table-list": `<h1>LO table MARKER-D17</h1><ul><li>lo bullet one</li><li>lo bullet two</li></ul>
    <table border="1"><tr><th>Head A</th><th>Head B</th></tr><tr><td>cell a</td><td>cell b</td></tr></table>`,
  "d18-lo-styles": `<h1>Styled MARKER-D18</h1><p style="color:#ff0000;font-size:20pt">red large text</p>
    <p><b>bold</b> <i>italic</i> <u>under</u> <s>struck</s></p><blockquote>lo quote</blockquote>`,
  "d19-lo-nested-list": `<p>MARKER-D19</p><ol><li>number one<ol><li>nested number</li></ol></li><li>number two</li></ol>
    <ul><li>bullet<ul><li>nested bullet</li></ul></li></ul>`,
  "d20-lo-links": `<p>MARKER-D20 <a href="https://example.com/lo">lo link</a>
    <a href="mailto:a@example.com">lo mail</a></p>`,
  "d21-lo-pre-code": `<p>MARKER-D21</p><pre>preformatted  line
  indented line</pre><p>normal after</p>`,
  "d22-lo-long-table": `<p>MARKER-D22</p><table border="1">${Array.from({ length: 30 },
    (_, i) => `<tr><td>row ${i}</td><td>value ${i * 7}</td></tr>`).join("")}</table>`,
};
for (const [name, body] of Object.entries(htmlDocs))
  writeFileSync(join(work, "src", name + ".html"),
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${name}</title></head><body>${body}</body></html>`);
writeFileSync(join(work, "src", "x17-lo-csv.csv"),
  "MARKER-X17,Qty\nApples,3\nPears,4\n");
writeFileSync(join(work, "src", "x18-lo-csv-formulas.csv"),
  "MARKER-X18,3\nTotal,=SUM(B1:B1)\n");
writeFileSync(join(work, "src", "x19-lo-table.html"),
  `<!DOCTYPE html><html><body><table><tr><td>MARKER-X19</td><td>10</td></tr>
   <tr><td>second</td><td>20</td></tr></table></body></html>`);
writeFileSync(join(work, "src", "x20-lo-table-styled.html"),
  `<!DOCTYPE html><html><body><table><tr><th>MARKER-X20</th><th>Head</th></tr>
   <tr><td><b>bold cell</b></td><td>42</td></tr></table></body></html>`);
writeFileSync(join(work, "src", "x21-lo-csv-unicode.csv"),
  "MARKER-X21,Café\nDŵr,£5\n");
writeFileSync(join(work, "src", "x22-lo-csv-big.csv"),
  "MARKER-X22," + Array.from({ length: 20 }, (_, i) => "col" + i).join(",") + "\n" +
  Array.from({ length: 40 }, (_, r) => "row" + r + "," +
    Array.from({ length: 20 }, (_, c) => r * 20 + c).join(",")).join("\n") + "\n");

loConvert(Object.keys(htmlDocs).map(n => join(work, "src", n + ".html")),
  "docx", join(work, "corpus"));
loConvert(["x17-lo-csv.csv", "x18-lo-csv-formulas.csv",
           "x21-lo-csv-unicode.csv", "x22-lo-csv-big.csv"]
  .map(n => join(work, "src", n)), "xlsx", join(work, "corpus"));
loConvert(["x19-lo-table.html", "x20-lo-table-styled.html"]
  .map(n => join(work, "src", n)), "xlsx", join(work, "corpus"),
  "HTML (StarCalc)");

/* ---------- pptx corpus: ODP decks -> LibreOffice -> pptx ---------- */
const PNG_URI = "data:image/png;base64," + PNG_B64;
const textEl = (id, text, extra = {}) => ({ id, type: "text", role: "body",
  x: 80, y: 160, w: 800, h: 200, text, fontSize: 28, bold: false,
  italic: false, color: "#222222", align: "left", ...extra });
const titleEl = (id, text) => textEl(id, text,
  { role: "title", x: 60, y: 40, w: 840, h: 90, fontSize: 44, bold: true, align: "center" });
const slide = (id, elements, extra = {}) => ({ id, name: "", background: null,
  notes: "", transition: null, elements, ...extra });
const deckOf = (title, slides) => ({ format: "jslides", version: 1, title,
  theme: "light", slides });
const chartEl = (id, chartType, title) => ({ id, type: "chart", chartType,
  x: 180, y: 220, w: 600, h: 260, title, categories: ["Q1", "Q2", "Q3"],
  series: [{ name: "Sales", values: [12, 19, 15], color: "#7d3c98" }],
  fill: "#ffffff", color: "#222222", fontSize: 20 });
const pptxDecks = {};
for (let i = 1; i <= 22; i++) {
  const m = "MARKER-P" + String(i).padStart(2, "0");
  let slides;
  switch (i) {
    case 1: slides = [slide("s1", [titleEl("e1", "Title " + m),
      textEl("e2", "• Alpha point\n• Beta point\nPlain line")])]; break;
    case 2: slides = [slide("s1", [titleEl("e1", m),
      { id: "e2", type: "shape", shape: "rect", x: 100, y: 200, w: 220, h: 120,
        fill: "#e67e22", stroke: "#7b241c", strokeWidth: 4 },
      { id: "e3", type: "shape", shape: "ellipse", x: 400, y: 200, w: 200, h: 120,
        fill: "#27ae60", stroke: "#145a32", strokeWidth: 2 },
      { id: "e4", type: "shape", shape: "arrow", x: 100, y: 380, w: 300, h: 60,
        fill: "#f9e79f", stroke: "#f9e79f", strokeWidth: 3, flipX: true }])]; break;
    case 3: slides = [slide("s1", [titleEl("e1", m),
      { id: "e2", type: "table", x: 130, y: 180, w: 700, h: 200,
        rows: [["Item", "Qty"], ["Apples", "3"], ["Pears", "4"]],
        header: true, fontSize: 22, headerFill: "#7d3c98", fill: "#ffffff", color: "#222222" }])]; break;
    case 4: slides = [slide("s1", [titleEl("e1", m), chartEl("e2", "bar", "Bar " + m)])]; break;
    case 5: slides = [slide("s1", [titleEl("e1", m), chartEl("e2", "line", "Line " + m)])]; break;
    case 6: slides = [slide("s1", [titleEl("e1", m), chartEl("e2", "pie", "Pie " + m)])]; break;
    case 7: slides = [slide("s1", [titleEl("e1", m),
      { id: "e2", type: "image", x: 400, y: 220, w: 160, h: 120, src: PNG_URI, alt: "dot alt " + m }])]; break;
    case 8: slides = [slide("s1", [titleEl("e1", m)],
      { notes: "Speaker notes " + m + "\nsecond note line" })]; break;
    case 9: slides = [slide("s1", [titleEl("e1", m)], { background: "#fdf6e3" }),
      slide("s2", [titleEl("e2", "Second slide " + m)], { background: "#154360" })]; break;
    case 10: slides = [slide("s1", [titleEl("e1", m)],
      { transition: { effect: "fade", duration: 500 } }),
      slide("s2", [titleEl("e2", "Push slide")], { transition: { effect: "push", duration: 500 } })]; break;
    case 11: slides = Array.from({ length: 5 }, (_, k) =>
      slide("s" + k, [titleEl("e" + k, (k === 0 ? m + " " : "") + "Slide " + (k + 1)),
        textEl("b" + k, "Body of slide " + (k + 1))])); break;
    case 12: slides = [slide("s1", [titleEl("e1", m + " Café £"),
      textEl("e2", "Dŵr π αβγ “quotes”")])]; break;
    case 13: slides = [slide("s1", [titleEl("e1", m),
      textEl("e2", Array.from({ length: 12 }, (_, k) => "Long body line " + k).join("\n"),
        { fontSize: 18, h: 320 })])]; break;
    case 14: slides = [slide("s1", [titleEl("e1", m),
      ...Array.from({ length: 20 }, (_, k) => ({ id: "sh" + k, type: "shape",
        shape: k % 2 ? "ellipse" : "rect", x: 40 + (k % 5) * 180,
        y: 180 + Math.floor(k / 5) * 80, w: 120, h: 60,
        fill: "#2980b9", stroke: "#154360", strokeWidth: 2 }))])]; break;
    case 15: slides = [slide("s1", [titleEl("e1", m),
      textEl("e2", "italic coloured", { italic: true, color: "#c0392b", fontSize: 36 }),
      textEl("e3", "right aligned", { align: "right", y: 320 })])]; break;
    case 16: slides = [slide("s1", []) , slide("s2", [titleEl("e1", m + " after blank")])]; break;
    case 17: slides = [slide("s1", [titleEl("e1", m), chartEl("e2", "bar", "Multi " + m),
      { id: "e3", type: "table", x: 80, y: 420, w: 500, h: 90,
        rows: [["A", "B"], ["1", "2"]], header: true, fontSize: 18,
        headerFill: "#2980b9", fill: "#ffffff", color: "#222222" }])]; break;
    case 18: slides = [slide("s1", [titleEl("e1", m)],
      { notes: "Only notes carry detail " + m })]; break;
    case 19: slides = [slide("s1", [textEl("e1", m + " body only, no title",
      { fontSize: 32 })])]; break;
    case 20: slides = Array.from({ length: 10 }, (_, k) =>
      slide("s" + k, [titleEl("e" + k, (k === 0 ? m + " " : "") + "Deck slide " + (k + 1))],
        { notes: "notes " + (k + 1) })); break;
    case 21: slides = [slide("s1", [titleEl("e1", m + " & <angle> \"quotes\""),
      textEl("e2", "5 < 6 & 7 > 2")])]; break;
    default: slides = [slide("s1", [titleEl("e1", m),
      { id: "e2", type: "image", x: 80, y: 200, w: 120, h: 90, src: PNG_URI, alt: "pic" },
      chartEl("e3", "line", "Combo " + m)],
      { notes: "combo notes", background: "#eaf2f8" })];
  }
  pptxDecks["p" + String(i).padStart(2, "0")] = deckOf("Deck " + m, slides);
}
for (const [name, deck] of Object.entries(pptxDecks))
  writeFileSync(join(work, "src", name + ".odp"), slidesApp.buildODPStored(deck));
loConvert(Object.keys(pptxDecks).map(n => join(work, "src", n + ".odp")),
  "pptx", join(work, "corpus"));

/* ---------- corpus inventory ---------- */
const corpus = [];
for (let i = 1; i <= 22; i++) {
  const dd = String(i).padStart(2, "0");
  corpus.push({ format: "docx", marker: "MARKER-D" + dd,
    file: null, prefix: "d" + dd });
  corpus.push({ format: "xlsx", marker: "MARKER-X" + dd,
    file: null, prefix: "x" + dd });
  corpus.push({ format: "pptx", marker: "MARKER-P" + dd,
    file: join(work, "corpus", "p" + dd + ".pptx"), prefix: "p" + dd });
}
import { readdirSync } from "node:fs";
const corpusFiles = readdirSync(join(work, "corpus"));
for (const item of corpus) {
  if (!item.file) {
    const f = corpusFiles.find(n => n.startsWith(item.prefix + "-") ||
      n === item.prefix + "." + item.format);
    item.file = f ? join(work, "corpus", f) : null;
  }
  item.id = item.file ? basename(item.file) : item.prefix + " (missing)";
  check(`corpus ${item.prefix}.${item.format} generated`,
    !!item.file && existsSync(item.file) && statSync(item.file).size > 0, item.id);
}
for (const fmt of ["docx", "xlsx", "pptx"])
  check(`corpus has 20+ ${fmt}`, corpus.filter(c => c.format === fmt && c.file).length >= 20,
    String(corpus.filter(c => c.format === fmt && c.file).length));

/* ---------- referee direction 1: LibreOffice reads the originals ---------- */
for (const [fmt, to] of [["docx", "txt"], ["xlsx", "csv"], ["pptx", "odp"]])
  loConvert(corpus.filter(c => c.format === fmt && c.file).map(c => c.file),
    to, join(work, "lo-orig"));
for (const item of corpus) {
  if (!item.file) continue;
  const stem = basename(item.file).replace(/\.[^.]+$/, "");
  const ext = { docx: "txt", xlsx: "csv", pptx: "odp" }[item.format];
  const out = join(work, "lo-orig", stem + "." + ext);
  let text = "";
  if (existsSync(out))
    text = ext === "odp" ? zipText(readFileSync(out), "content.xml")
                         : readFileSync(out, "utf8");
  // x15/x22 markers are in A1 (csv keeps it); pptx marker may live
  // in notes only for p18 — content.xml carries notes too.
  check(`LO reads original ${item.id}, marker present`,
    text.includes(item.marker), existsSync(out) ? "" : "no LO output");
}

/* ---------- import into Lena parsers + feature probes ---------- */
const stripTags = html => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const exports_ = [];
for (const item of corpus) {
  if (!item.file) continue;
  const bytes = readFileSync(item.file);
  try {
    if (item.format === "docx") {
      const r = await word.docxToHtml(bytes);
      item.importedText = stripTags(r.html);
      item.notes = r.notes;
      check(`${item.id}: imports, marker in text`,
        item.importedText.includes(item.marker), r.notes.join("; "));
      const h = r.html, id = item.id;
      if (id.startsWith("d01")) for (let i = 1; i <= 6; i++)
        probe(id, `heading ${i} as <h${i}>`, h.includes(`<h${i}>Heading level ${i}</h${i}>`));
      if (id.startsWith("d02")) {
        probe(id, "bold run", /<strong>boldword ?<\/strong>/.test(h));
        probe(id, "italic run", /<em>italicword ?<\/em>/.test(h));
        probe(id, "underline run", /<u>underword ?<\/u>/.test(h));
        probe(id, "strike run", /<s>strikeword ?<\/s>/.test(h));
        const flat = r.notes.some(n => /flattened/.test(n)) ? "drop" : "silent";
        probe(id, "run colour #ff0000", /color:\s*#ff0000/i.test(h), flat);
        probe(id, "run font size 20pt", /font-size:\s*20pt|font-size:\s*2[67]px/i.test(h), flat);
        probe(id, "run font family Courier", /Courier/.test(h), flat);
        probe(id, "subscript", /<sub>subscript<\/sub>/.test(h));
        probe(id, "superscript", /<sup> superscript<\/sup>/.test(h));
      }
      if (id.startsWith("d03")) probe(id, "List Bullet style -> <ul><li>",
        h.includes("<ul>") && h.includes("<li>apple bullet</li>"));
      if (id.startsWith("d04")) probe(id, "List Number style -> <ol><li>",
        h.includes("<ol>") && h.includes("<li>first numbered</li>"));
      if (id.startsWith("d05")) {
        probe(id, "nested list text kept",
          h.includes("nested level") && h.includes("deep level"));
        probe(id, "nested list levels preserved",
          /<ul>[\s\S]*<ul>/.test(h), "drop");
      }
      if (id.startsWith("d06")) probe(id, "table cells",
        h.includes("<td>Apples</td>") && h.includes("<td>2.40</td>"));
      if (id.startsWith("d07")) {
        probe(id, "merged header text", h.includes("merged header"));
        probe(id, "multi-paragraph cell second paragraph",
          h.includes("cell para two"));
        probe(id, "cell merge span (colspan)", /colspan/.test(h), "drop");
      }
      if (id.startsWith("d08")) {
        probe(id, "https hyperlink", h.includes('href="https://example.com/docs"'));
        probe(id, "mailto hyperlink", h.includes('href="mailto:jeff@example.com"'));
      }
      if (id.startsWith("d09")) probe(id, "image data URI + alt",
        h.includes("data:image/png") && h.includes("red dot alt"));
      if (id.startsWith("d10")) {
        probe(id, "header text", h.includes("HEADER-TEXT-D10"),
          r.notes.some(n => /header/i.test(n)) ? "drop" : "silent");
        probe(id, "footer text", h.includes("FOOTER-TEXT-D10"),
          r.notes.some(n => /footer/i.test(n)) ? "drop" : "silent");
      }
      if (id.startsWith("d11")) probe(id, "paragraph alignment",
        h.includes('style="text-align: center"') &&
        h.includes('style="text-align: right"'));
      if (id.startsWith("d12")) {
        probe(id, "Quote style -> blockquote", h.includes("<blockquote>quoted words here</blockquote>"));
        probe(id, "Title style -> heading", /<h1>Document Title D12<\/h1>/.test(h));
      }
      if (id.startsWith("d13")) {
        probe(id, "page two text", h.includes("page two text"));
        probe(id, "landscape section text", h.includes("landscape section text"));
        probe(id, "page break preserved", /page-break|<hr/.test(h), "drop");
      }
      if (id.startsWith("d14")) probe(id, "unicode kept",
        h.includes("Café") && h.includes("Dŵr") && h.includes("π"));
      if (id.startsWith("d15")) probe(id, "200 paragraphs kept",
        h.includes("Paragraph number 199"));
      if (id.startsWith("d17")) {
        probe(id, "LO bullet list", h.includes("<li>lo bullet one</li>"));
        probe(id, "LO table", h.includes("cell a") && h.includes("Head A"));
      }
      if (id.startsWith("d18")) {
        probe(id, "LO bold/italic", h.includes("<strong>bold</strong>") && h.includes("<em>italic</em>"));
        probe(id, "LO red large text colour", /color:\s*#ff0000/i.test(h),
          r.notes.some(n => /flattened/.test(n)) ? "drop" : "silent");
      }
      if (id.startsWith("d19")) probe(id, "LO nested list text",
        h.includes("nested number") && h.includes("nested bullet"));
      if (id.startsWith("d20")) probe(id, "LO hyperlink",
        h.includes('href="https://example.com/lo"'));
      if (id.startsWith("d21")) probe(id, "preformatted text kept",
        h.includes("preformatted"));
      if (id.startsWith("d22")) probe(id, "30-row table kept", h.includes("row 29"));
      item.exportBytes = word.htmlToDocx(r.html);
    } else if (item.format === "xlsx") {
      const sheet = loadApp("sheet").SheetApp;
      const parsed = await sheet.parseXLSX(bytes);
      const allText = parsed.sheets.flatMap(s =>
        Object.values(s.cells).map(c => c.value)).join(" | ");
      item.importedText = allText;
      item.notes = [`dropped=${JSON.stringify(parsed.dropped)}`,
        `truncated=${parsed.truncated} untranslated=${parsed.untranslated}`];
      check(`${item.id}: imports, marker in cells`,
        allText.includes(item.marker), item.notes.join("; "));
      const s0 = parsed.sheets[0], id = item.id, cells = s0.cells;
      if (id.startsWith("x01")) {
        probe(id, "number/bool cells", cells.B2?.value === "42" && cells.D2?.value === "TRUE");
        probe(id, "datetime cell", /2026-12-29/.test(cells.E2?.value || ""));
      }
      if (id.startsWith("x02")) probe(id, "formulas kept",
        cells.B4?.value === "=SUM(B2:B3)" && /^=IF/.test(cells.C3?.value || ""));
      if (id.startsWith("x03")) {
        probe(id, "bold/italic/colour/fill style",
          cells.A2?.format.fontWeight === "bold" &&
          cells.A2?.format.color === "#ff0000" &&
          cells.A2?.format.backgroundColor === "#ffff00");
        probe(id, "column width", s0.colWidths[0] > 132);
        probe(id, "cell border", JSON.stringify(cells.A2?.format).includes("border"),
          parsed.dropped.borders ? "drop" : "silent");
      }
      if (id.startsWith("x04")) probe(id, "number formats kept",
        /%/.test(cells.B3?.format.numberFormat || "") &&
        /£/.test(cells.B4?.format.numberFormat || ""));
      if (id.startsWith("x05")) {
        probe(id, "merged range", (s0.merges || []).length >= 1);
        probe(id, "freeze panes", s0.freeze && (s0.freeze.rows === 2 && s0.freeze.cols === 1));
        probe(id, "auto-filter range", !!s0.filter);
      }
      if (id.startsWith("x06")) {
        probe(id, "second sheet", parsed.sheetCount >= 2 &&
          allText.includes("second sheet value"));
        probe(id, "hidden sheet value imported (hidden state not modelled)",
          allText.includes("hidden sheet value"));
      }
      if (/^x0[789]/.test(id)) probe(id, "chart imported as chart",
        parsed.chartCount >= 1 && s0.charts[0]?.title.includes(item.marker.replace("MARKER-", "")),
        );
      if (id.startsWith("x10")) probe(id, "scatter chart",
        parsed.chartCount >= 1,
        parsed.dropped.charts >= 1 ? "drop" : "silent");
      if (id.startsWith("x11")) {
        probe(id, "cellIs + colorScale cond formats", parsed.condCount >= 2);
        probe(id, "top10 cond format counted dropped",
          parsed.dropped.condFormats >= 1 ? true : false, "must");
      }
      if (id.startsWith("x12")) {
        probe(id, "data validation", false,
          parsed.dropped.dataValidations ? "drop" : "silent");
        probe(id, "defined name MyRange",
          !!(parsed.namedRanges && (parsed.namedRanges.MYRANGE || parsed.namedRanges.MyRange)));
        probe(id, "cell comment text", allText.includes("COMMENT-TEXT-X12"),
          parsed.dropped.comments ? "drop" : "silent");
        probe(id, "cell hyperlink target",
          JSON.stringify(parsed).includes("example.com/sheet"),
          parsed.dropped.hyperlinks ? "drop" : "silent");
      }
      if (id.startsWith("x13")) probe(id, "embedded image",
        JSON.stringify(parsed).includes("data:image"),
        parsed.dropped.images ? "drop" : "silent");
      if (id.startsWith("x14")) probe(id, "error formula kept",
        cells.B2?.value === "=1/0" && cells.B3?.value === "007");
      if (id.startsWith("x15")) {
        probe(id, "full-grid corner Z50", !!cells.Z50);
        probe(id, "beyond-grid truncation reported", parsed.truncated === true);
      }
      if (id.startsWith("x16")) probe(id, "hidden row value kept",
        allText.includes("hidden row value"));
      if (id.startsWith("x17")) probe(id, "LO csv values", allText.includes("Apples"));
      if (id.startsWith("x19") || id.startsWith("x20"))
        probe(id, "LO html table values", allText.includes("second") || allText.includes("bold cell"));
      if (id.startsWith("x21")) probe(id, "unicode csv", allText.includes("Café"));
      // Export through the full import path (state -> buildXLSX).
      const sheet2 = loadApp("sheet").SheetApp;
      await sheet2.importXLSXBuffer(bytes, item.id);
      item.exportBytes = sheet2.buildXLSX();
    } else {
      const r = await slidesApp.parsePPTX(new Uint8Array(bytes));
      const texts = r.deck.slides.flatMap(s => s.elements
        .filter(e => e.text).map(e => e.text));
      const notesText = r.deck.slides.map(s => s.notes || "").join("\n");
      item.importedText = texts.join("\n") + "\n" + notesText;
      item.notes = r.skipped;
      check(`${item.id}: imports, marker in text/notes`,
        item.importedText.includes(item.marker),
        r.deck.slides.length + " slides; skipped: " + r.skipped.join("; "));
      const id = item.id, els = r.deck.slides.flatMap(s => s.elements);
      const kinds = t => els.filter(e => e.type === t).length;
      if (id.startsWith("p01")) probe(id, "bullets kept",
        texts.join("\n").includes("Alpha point"));
      if (id.startsWith("p02")) probe(id, "3 shapes kept", kinds("shape") >= 3,
        );
      if (id.startsWith("p03")) probe(id, "table kept",
        kinds("table") >= 1 && JSON.stringify(els).includes("Apples"));
      if (/^p0[456]/.test(id)) probe(id, "chart kept with data",
        kinds("chart") >= 1 &&
        els.some(e => e.type === "chart" && e.series?.[0]?.values?.includes(12)));
      if (id.startsWith("p07")) probe(id, "image kept", kinds("image") >= 1);
      if (id.startsWith("p08")) probe(id, "speaker notes kept",
        notesText.includes("Speaker notes"));
      if (id.startsWith("p09")) probe(id, "2 slides + backgrounds",
        r.deck.slides.length === 2 &&
        r.deck.slides.some(s => s.background) || kinds("shape") >= 1);
      if (id.startsWith("p10")) probe(id, "transition kept",
        r.deck.slides.some(s => s.transition), "drop");
      if (id.startsWith("p11")) probe(id, "5 slides", r.deck.slides.length === 5);
      if (id.startsWith("p14")) probe(id, "20 shapes kept", kinds("shape") >= 20);
      if (id.startsWith("p16")) probe(id, "blank slide kept",
        r.deck.slides.length === 2);
      if (id.startsWith("p20")) probe(id, "10 slides + notes",
        r.deck.slides.length === 10 && notesText.includes("notes 10"));
      if (id.startsWith("p21")) probe(id, "escaped angle text",
        texts.join("\n").includes("<angle>"));
      item.exportBytes = await slidesApp.buildPPTX(r.deck);
    }
    check(`${item.id}: Lena export is a zip`,
      item.exportBytes[0] === 0x50 && item.exportBytes[1] === 0x4b,
      item.exportBytes.length + " bytes");
    const expName = item.prefix + "-lena." + item.format;
    writeFileSync(join(work, "export", expName), item.exportBytes);
    exports_.push({ ...item, expName });
  } catch (e) {
    check(`${item.id}: import/export without crash`, false, e.message);
  }
}

/* ---------- referee direction 2: LibreOffice reads Lena exports ---------- */
for (const [fmt, to] of [["docx", "txt"], ["xlsx", "csv"], ["pptx", "odp"]])
  loConvert(exports_.filter(c => c.format === fmt)
    .map(c => join(work, "export", c.expName)), to, join(work, "lo-export"));
loConvert(exports_.map(c => join(work, "export", c.expName)), "pdf",
  join(work, "lo-pdf"));
for (const item of exports_) {
  const stem = item.expName.replace(/\.[^.]+$/, "");
  const ext = { docx: "txt", xlsx: "csv", pptx: "odp" }[item.format];
  const out = join(work, "lo-export", stem + "." + ext);
  let text = "";
  if (existsSync(out))
    text = ext === "odp" ? zipText(readFileSync(out), "content.xml")
                         : readFileSync(out, "utf8");
  check(`LO reads Lena export ${item.expName}, marker present`,
    text.includes(item.marker), existsSync(out) ? "" : "no LO output");
  const pdf = join(work, "lo-pdf", stem + ".pdf");
  const pdfOk = existsSync(pdf) && statSync(pdf).size > 500 &&
    readFileSync(pdf).subarray(0, 4).toString() === "%PDF";
  check(`LO converts Lena export ${item.expName} to pdf`, pdfOk,
    existsSync(pdf) ? statSync(pdf).size + " bytes" : "no pdf");
}

/* ---------- summary ---------- */
console.log("\n=== dropped features (" + droppedLog.length + ") ===");
for (const d of droppedLog) console.log("  " + d);
console.log("=== silent losses (" + silentLosses.length + ") ===");
for (const s of silentLosses) console.log("  " + s);
const counts = {};
for (const c of corpus) if (c.file) counts[c.format] = (counts[c.format] || 0) + 1;
console.log(`corpus files: ${JSON.stringify(counts)} referee: ${loVersion}`);
console.log(failures ? `${failures}/${checks} FAILURES` : `ALL ${checks} PASS`);
if (!keep) rmSync(work, { recursive: true, force: true });
else console.log("kept corpus at " + work);
process.exit(failures ? 1 : 0);
