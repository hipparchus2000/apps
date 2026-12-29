#!/usr/bin/env node
// LenaSlides .pptx export/import check (23 Dec 2026), headless.
// Loads office/slides.html's main script in a vm with a minimal
// DOM stub (SlidesApp is assigned before init, which needs a
// real DOM) and round-trips decks through buildPPTX/parsePPTX.
// Run: node mobile-apps/scripts/check-slides-pptx.mjs [outdir] [foreign.pptx]
// With outdir, writes sample.pptx + sample-source.odp there so
// LibreOffice can be pointed at them:
//   soffice --headless --convert-to pdf sample.pptx
//   soffice --headless --convert-to pptx sample-source.odp  (foreign file)
// Pass that foreign .pptx as argv[3] to verify importing it.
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
const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;

function loadApp() {
  const html = readFileSync(join(root, "office/slides.html"), "utf8");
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
  return ctx.SlidesApp;
}

const S = loadApp();
check("api: buildPPTX/parsePPTX exposed",
  !!S && typeof S.buildPPTX === "function" &&
  typeof S.buildPPTXStored === "function" &&
  typeof S.parsePPTX === "function" && !!S.PPTX_LIMITS);

// 1x1 transparent PNG.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const deck = {
  format: "jslides", version: 1, title: "Quarterly & <Review>",
  theme: "ocean",
  slides: [
    { id: "s1", name: "", background: null, notes: "Speaker note one\nsecond line",
      transition: { effect: "fade", duration: 500 },
      elements: [
        { id: "e1", type: "text", role: "title", x: 60, y: 40, w: 840, h: 90,
          text: "Quarterly & <Review>", fontSize: 48, bold: true, italic: false,
          color: "#ffffff", align: "center" },
        { id: "e2", type: "text", role: "body", x: 80, y: 160, w: 520, h: 240,
          text: "• Alpha point\n• Beta & gamma\nPlain closing line",
          fontSize: 28, bold: false, italic: true, color: "#d6eaf8", align: "left" },
        { id: "e3", type: "shape", shape: "rect", x: 640, y: 170, w: 220, h: 120,
          fill: "#e67e22", stroke: "#7b241c", strokeWidth: 4, flipX: false, flipY: false },
        { id: "e4", type: "shape", shape: "ellipse", x: 660, y: 320, w: 180, h: 100,
          fill: "#27ae60", stroke: "#145a32", strokeWidth: 2, flipX: false, flipY: false },
        { id: "e5", type: "shape", shape: "arrow", x: 120, y: 440, w: 300, h: 60,
          fill: "#f9e79f", stroke: "#f9e79f", strokeWidth: 5, flipX: true, flipY: true },
        { id: "e6", type: "image", x: 470, y: 400, w: 120, h: 90,
          src: PNG, alt: "dot & <pixel>" },
      ] },
    { id: "s2", name: "", background: "#fdf6e3", notes: "",
      transition: null,
      elements: [
        { id: "e7", type: "text", role: "title", x: 60, y: 30, w: 840, h: 80,
          text: "Numbers", fontSize: 40, bold: true, italic: false,
          color: "#586e75", align: "left" },
        { id: "e8", type: "table", x: 130, y: 140, w: 700, h: 200,
          rows: [["Item", "Qty"], ["Apples & pears", "3"], ["Bolts <M6>", "42"]],
          header: true, fontSize: 22, headerFill: "#7d3c98",
          fill: "#ffffff", color: "#222222" },
        { id: "e9", type: "chart", chartType: "bar", x: 180, y: 350, w: 600, h: 180,
          title: "Sales by quarter", categories: ["Q1", "Q2", "Q3"],
          series: [{ name: "Sales", values: [12, 19, 15], color: "#7d3c98" },
                   { name: "Costs", values: [8, 11, 10], color: "#2980b9" }],
          fill: "#ffffff", color: "#222222", fontSize: 20 },
      ] },
    { id: "s3", name: "", background: null, notes: "Pie notes",
      transition: { effect: "push", duration: 500 },
      elements: [
        { id: "e10", type: "chart", chartType: "line", x: 60, y: 60, w: 400, h: 300,
          title: "Trend", categories: ["Jan", "Feb"],
          series: [{ name: "Temp", values: [3.5, -1.25], color: "#c0392b" }],
          fill: "#ffffff", color: "#222222", fontSize: 20 },
        { id: "e11", type: "chart", chartType: "pie", x: 500, y: 60, w: 400, h: 300,
          title: "Share", categories: ["A", "B", "C"],
          series: [{ name: "Share", values: [50, 30, 20], color: "#7d3c98" }],
          fill: "#ffffff", color: "#222222", fontSize: 20 },
      ] },
  ],
};

const pptx = S.buildPPTXStored(deck);
check("export: pptx is a zip", pptx[0] === 0x50 && pptx[1] === 0x4b,
  pptx.length + " bytes");
const entries = S.readZipDirectory(pptx);
for (const name of ["[Content_Types].xml", "ppt/presentation.xml",
    "ppt/slides/slide1.xml", "ppt/slides/slide3.xml",
    "ppt/charts/chart1.xml", "ppt/charts/chart3.xml",
    "ppt/media/image1.png", "ppt/notesSlides/notesSlide1.xml",
    "ppt/theme/theme1.xml", "ppt/slideMasters/slideMaster1.xml",
    "ppt/slideLayouts/slideLayout1.xml"])
  check("export: part " + name, entries.has(name));
const ctText = new TextDecoder().decode(
  await S.extractZipEntry(pptx, entries.get("[Content_Types].xml")));
check("export: content type is presentation main",
  ctText.includes("presentationml.presentation.main+xml"));
check("export: chart content types declared",
  ctText.includes("drawingml.chart+xml"));
let externalRels = false;
for (const name of entries.keys()) {
  if (!name.endsWith(".rels")) continue;
  const t = new TextDecoder().decode(
    await S.extractZipEntry(pptx, entries.get(name)));
  if (t.includes('TargetMode="External"')) externalRels = true;
}
check("export: no external relationships", !externalRels);

const back = await S.parsePPTX(pptx);
const b = back.deck;
check("roundtrip: slide count", b.slides.length === 3, String(b.slides.length));
check("roundtrip: deck title", b.title === "Quarterly & <Review>", b.title);
const s1 = b.slides[0];
const title = s1.elements.find(e => e.type === "text" && e.role === "title");
check("roundtrip: title text/role", !!title && title.text === "Quarterly & <Review>",
  title && title.text);
check("roundtrip: title geometry/font",
  !!title && near(title.x, 60) && near(title.y, 40) && near(title.w, 840) &&
  near(title.fontSize, 48) && title.bold && title.color === "#ffffff" &&
  title.align === "center",
  title && JSON.stringify([title.x, title.y, title.w, title.fontSize]));
const body = s1.elements.find(e => e.type === "text" && e.role === "body");
check("roundtrip: bullets preserved",
  !!body && body.text === "• Alpha point\n• Beta & gamma\nPlain closing line",
  body && JSON.stringify(body.text));
check("roundtrip: body italic/colour",
  !!body && body.italic && body.color === "#d6eaf8");
const rect = s1.elements.find(e => e.type === "shape" && e.shape === "rect");
check("roundtrip: rect geometry/fill/line",
  !!rect && near(rect.x, 640) && near(rect.y, 170) && near(rect.w, 220) &&
  near(rect.h, 120) && rect.fill === "#e67e22" && rect.stroke === "#7b241c" &&
  near(rect.strokeWidth, 4, 0.6),
  rect && JSON.stringify(rect));
const ellipse = s1.elements.find(e => e.type === "shape" && e.shape === "ellipse");
check("roundtrip: ellipse", !!ellipse && ellipse.fill === "#27ae60" &&
  near(ellipse.x, 660) && near(ellipse.h, 100));
const arrow = s1.elements.find(e => e.type === "shape" && e.shape === "arrow");
check("roundtrip: arrow flips/stroke",
  !!arrow && arrow.flipX && arrow.flipY && arrow.stroke === "#f9e79f",
  arrow && JSON.stringify(arrow));
const img = s1.elements.find(e => e.type === "image");
check("roundtrip: image data URI identical", !!img && img.src === PNG,
  img && img.src.slice(0, 40));
check("roundtrip: image alt/geometry",
  !!img && img.alt === "dot & <pixel>" && near(img.x, 470) && near(img.w, 120));
check("roundtrip: speaker notes",
  s1.notes === "Speaker note one\nsecond line", JSON.stringify(s1.notes));
check("roundtrip: transition fade",
  !!s1.transition && s1.transition.effect === "fade");
check("roundtrip: gradient background flattened to first stop",
  s1.background === "#154360", String(s1.background));
check("roundtrip: solid background", b.slides[1].background === "#fdf6e3",
  String(b.slides[1].background));
const table = b.slides[1].elements.find(e => e.type === "table");
check("roundtrip: table cells",
  !!table && table.rows.length === 3 &&
  table.rows[0][0] === "Item" && table.rows[1][0] === "Apples & pears" &&
  table.rows[2][0] === "Bolts <M6>" && table.rows[2][1] === "42",
  table && JSON.stringify(table.rows));
check("roundtrip: table header fill",
  !!table && table.headerFill === "#7d3c98" && near(table.w, 700));
const bar = b.slides[1].elements.find(e => e.type === "chart");
check("roundtrip: bar chart type/title",
  !!bar && bar.chartType === "bar" && bar.title === "Sales by quarter",
  bar && bar.chartType + "/" + bar.title);
check("roundtrip: bar chart data",
  !!bar && JSON.stringify(bar.categories) === '["Q1","Q2","Q3"]' &&
  bar.series.length === 2 && bar.series[0].name === "Sales" &&
  JSON.stringify(bar.series[0].values) === "[12,19,15]" &&
  JSON.stringify(bar.series[1].values) === "[8,11,10]",
  bar && JSON.stringify(bar.series));
check("roundtrip: bar chart series colours",
  !!bar && bar.series[0].color === "#7d3c98" && bar.series[1].color === "#2980b9");
const line = b.slides[2].elements.find(e => e.type === "chart" && e.chartType === "line");
check("roundtrip: line chart data/colour",
  !!line && line.title === "Trend" &&
  JSON.stringify(line.series[0].values) === "[3.5,-1.25]" &&
  line.series[0].color === "#c0392b",
  line && JSON.stringify(line.series));
const pie = b.slides[2].elements.find(e => e.type === "chart" && e.chartType === "pie");
check("roundtrip: pie chart data",
  !!pie && pie.title === "Share" &&
  JSON.stringify(pie.categories) === '["A","B","C"]' &&
  JSON.stringify(pie.series[0].values) === "[50,30,20]",
  pie && JSON.stringify(pie.series));
check("roundtrip: push transition",
  !!b.slides[2].transition && b.slides[2].transition.effect === "push");

// Deflated export (the UI path) also round-trips.
const deflated = await S.buildPPTX(deck);
const back2 = await S.parsePPTX(deflated);
check("roundtrip: deflated export imports",
  back2.deck.slides.length === 3 &&
  back2.deck.slides[0].elements.some(e => e.type === "text" &&
    e.text.includes("Alpha point")));

// Empty-ish deck: one blank slide.
const blank = { format: "jslides", version: 1, title: "Blank", theme: "light",
  slides: [{ id: "x", name: "", background: null, notes: "",
    transition: null, elements: [] }] };
const blankBack = await S.parsePPTX(S.buildPPTXStored(blank));
check("roundtrip: blank slide", blankBack.deck.slides.length === 1 &&
  blankBack.deck.slides[0].elements.length === 0);

// ---- seeded random decks ----
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
for (const seed of [7, 1234, 98765]) {
  const rnd = mulberry32(seed);
  const nSlides = 3;
  const slides = [];
  for (let i = 0; i < nSlides; i++) {
    const elements = [
      { id: "t" + i, type: "text", role: "title", x: 60, y: 40, w: 840, h: 90,
        text: "Slide " + seed + "-" + i + " & <tag>", fontSize: 40,
        bold: true, italic: false, color: "#1a1a2e", align: "center" },
      { id: "b" + i, type: "text", role: "body", x: 80, y: 160, w: 800, h: 200,
        text: "• point " + Math.floor(rnd() * 1000) +
          "\n• point " + Math.floor(rnd() * 1000),
        fontSize: 24, bold: false, italic: false, color: "#333333", align: "left" },
      { id: "r" + i, type: "shape", shape: rnd() > 0.5 ? "rect" : "ellipse",
        x: Math.floor(rnd() * 600), y: Math.floor(rnd() * 350),
        w: 50 + Math.floor(rnd() * 250), h: 40 + Math.floor(rnd() * 150),
        fill: "#2980b9", stroke: "#154360", strokeWidth: 3,
        flipX: false, flipY: false },
      { id: "c" + i, type: "chart",
        chartType: ["bar", "line", "pie"][Math.floor(rnd() * 3)],
        x: 180, y: 300, w: 500, h: 200, title: "Chart " + i,
        categories: ["A", "B", "C"],
        series: [{ name: "S1",
          values: [0, 1, 2].map(() => Math.floor(rnd() * 100) - 20),
          color: "#7d3c98" }],
        fill: "#ffffff", color: "#222222", fontSize: 20 },
    ];
    slides.push({ id: "s" + i, name: "", background: null, notes: "",
      transition: null, elements });
  }
  const randomDeck = { format: "jslides", version: 1,
    title: "Random " + seed, theme: "light", slides };
  const rt = await S.parsePPTX(S.buildPPTXStored(randomDeck));
  const okSlides = rt.deck.slides.length === nSlides;
  const okTitles = rt.deck.slides.every((s, i) =>
    s.elements.some(e => e.type === "text" && e.role === "title" &&
      e.text === slides[i].elements[0].text));
  const okCharts = rt.deck.slides.every((s, i) => {
    const c = s.elements.find(e => e.type === "chart");
    return c && c.chartType === slides[i].elements[3].chartType &&
      JSON.stringify(c.series[0].values) ===
        JSON.stringify(slides[i].elements[3].series[0].values);
  });
  check("random seed " + seed + ": slides/titles/charts round-trip",
    okSlides && okTitles && okCharts,
    rt.deck.slides.length + "/" + nSlides + " slides");
}

// ---- bounds: limit-1 / limit / limit+1 ----
// Minimal hand-built packages so caps can be probed past what
// our own exporter (which normalises) would ever write.
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
function minimalPptx({ slideCount = 1, shapesPerSlide = 1, text = "Hi",
                       extraParts = 0, slideTarget = null,
                       externalSlide = false } = {}) {
  const shapes = Array.from({ length: shapesPerSlide }, (_, i) =>
    '<p:sp><p:nvSpPr><p:cNvPr id="' + (i + 2) + '" name="T' + i + '"/>' +
    '<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm>' +
    '<a:off x="952500" y="952500"/><a:ext cx="2857500" cy="952500"/>' +
    '</a:xfrm></p:spPr><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r>' +
    '<a:t>' + text + '</a:t></a:r></a:p></a:txBody></p:sp>').join("");
  const slideXml = '<?xml version="1.0"?><p:sld ' + NS + '><p:cSld><p:spTree>' +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/>' +
    '</p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/>' +
    '<a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/>' +
    '</a:xfrm></p:grpSpPr>' + shapes + '</p:spTree></p:cSld></p:sld>';
  const ids = [], rels = [];
  for (let i = 0; i < slideCount; i++) {
    ids.push('<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 1) + '"/>');
    rels.push('<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.' +
      'openxmlformats.org/officeDocument/2006/relationships/slide" Target="' +
      (slideTarget || "slides/slide1.xml") + '"' +
      (externalSlide ? ' TargetMode="External"' : "") + '/>');
  }
  const parts = [
    { name: "[Content_Types].xml", data: '<?xml version="1.0"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
      '<Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>' },
    { name: "_rels/.rels", data: '<?xml version="1.0"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>' },
    { name: "ppt/presentation.xml", data: '<?xml version="1.0"?>' +
      '<p:presentation ' + NS + '><p:sldIdLst>' + ids.join("") +
      '</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>' },
    { name: "ppt/_rels/presentation.xml.rels", data: '<?xml version="1.0"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      rels.join("") + '</Relationships>' },
    { name: "ppt/slides/slide1.xml", data: slideXml },
  ];
  for (let i = 0; i < extraParts; i++)
    parts.push({ name: "ppt/extra/part" + i + ".xml", data: "<x/>" });
  return S.zipStore(parts);
}
const L = S.PPTX_LIMITS;
for (const [n, label] of [[L.slides - 1, "limit-1"], [L.slides, "limit"],
                          [L.slides + 1, "limit+1"]]) {
  const r = await S.parsePPTX(minimalPptx({ slideCount: n }));
  check("bounds: slides " + label + " (" + n + ")",
    r.deck.slides.length === Math.min(n, L.slides) &&
    (n <= L.slides || r.skipped.some(s => s.includes("slides beyond"))),
    r.deck.slides.length + " imported");
}
for (const n of [L.elementsPerSlide - 1, L.elementsPerSlide,
                 L.elementsPerSlide + 1]) {
  const r = await S.parsePPTX(minimalPptx({ shapesPerSlide: n }));
  const got = r.deck.slides[0].elements.length;
  check("bounds: elements/slide " + n,
    got === Math.min(n, L.elementsPerSlide) &&
    (n <= L.elementsPerSlide || r.skipped.some(s => s.includes("elements beyond"))),
    got + " imported");
}
for (const n of [L.textChars - 1, L.textChars, L.textChars + 1]) {
  const r = await S.parsePPTX(minimalPptx({ text: "x".repeat(n) }));
  const got = r.deck.slides[0].elements[0].text.length;
  check("bounds: text chars " + n, got === Math.min(n, L.textChars),
    got + " kept");
}
{
  // zip entry cap: 5 base parts + extraParts.
  const atCap = await S.parsePPTX(
    minimalPptx({ extraParts: L.zipEntries - 5 }));
  check("bounds: zip entries at limit", atCap.deck.slides.length === 1);
  let rejected = false;
  try {
    await S.parsePPTX(minimalPptx({ extraParts: L.zipEntries - 4 }));
  } catch (e) { rejected = /too many parts/.test(e.message); }
  check("bounds: zip entries limit+1 rejected", rejected);
}

// ---- malformed / hostile ----
async function rejects(name, bytes, pattern) {
  let ok = false, msg = "";
  try { await S.parsePPTX(bytes); }
  catch (e) { msg = e.message; ok = !pattern || pattern.test(msg); }
  check(name, ok, msg);
}
await rejects("malformed: non-zip rejected",
  new Uint8Array([1, 2, 3]), /Not a \.pptx/);
await rejects("malformed: truncated zip rejected",
  pptx.slice(0, Math.floor(pptx.length / 2)), /Not a \.pptx|Corrupt|Truncated|wrong|CRC/);
await rejects("malformed: zip without content types rejected",
  S.zipStore([{ name: "hello.txt", data: "hi" }]), /no \[Content_Types\]/);
{
  // A .docx renamed .pptx: wordprocessing main part.
  const docxLike = S.zipStore([
    { name: "[Content_Types].xml", data: '<?xml version="1.0"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { name: "_rels/.rels", data: '<?xml version="1.0"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: "word/document.xml", data: "<w:document/>" },
  ]);
  await rejects("malformed: docx renamed pptx rejected", docxLike,
    /Not a \.pptx presentation/);
  // Our own .odp must not import as pptx either.
  await rejects("malformed: odp rejected as pptx",
    S.buildODPStored(deck), /Not a \.pptx/);
}
await rejects("hostile: slide target escapes package",
  minimalPptx({ slideTarget: "../../etc/passwd" }),
  /no readable slides|no slides/);
await rejects("hostile: external slide relationship not fetched",
  minimalPptx({ slideTarget: "https://example.invalid/slide1.xml",
                externalSlide: true }),
  /no readable slides|no slides/);
await rejects("hostile: absolute slide target outside package",
  minimalPptx({ slideTarget: "/etc/passwd" }), /no readable slides|no slides/);
{
  // Unsafe zip entry name.
  const evil = S.zipStore([
    { name: "[Content_Types].xml", data: "<Types/>" },
    { name: "../evil.xml", data: "<x/>" },
  ]);
  await rejects("hostile: ../ zip entry rejected", evil, /unsafe part name/);
}
{
  // XML escaping: markup in text stays text.
  const r = await S.parsePPTX(minimalPptx({
    text: "&lt;script&gt;alert(1)&lt;/script&gt;" }));
  check("hostile: escaped markup imports as literal text",
    r.deck.slides[0].elements[0].text === "<script>alert(1)</script>",
    r.deck.slides[0].elements[0].text);
}

// ---- UI wiring / identical copies / GUID ----
for (const file of ["office/slides.html", "apps/slides.html"]) {
  const html = readFileSync(join(root, file), "utf8");
  check(file + ": Export .pptx button", html.includes('id="btnExportPptx"'));
  check(file + ": file input accepts .pptx",
    /accept="[^"]*\.pptx/.test(html));
  check(file + ": Save .odp still present (native default)",
    html.includes('id="btnSave"') && html.includes("Save .odp"));
  check(file + ": GUID header line 1 intact",
    html.split("\n")[0] ===
    "<!-- LENAOS-LINK: 1bbe3b3a-1f31-501f-b8dd-2d954dedfa4f component=slides area=office-slides -->");
}
check("office/apps slides.html identical",
  readFileSync(join(root, "office/slides.html"), "utf8") ===
  readFileSync(join(root, "apps/slides.html"), "utf8"));

// ---- foreign (LibreOffice/PowerPoint-written) pptx ----
if (process.argv[3]) {
  const foreign = new Uint8Array(readFileSync(process.argv[3]));
  const r = await S.parsePPTX(foreign);
  const allText = r.deck.slides.flatMap(s =>
    s.elements.filter(e => e.type === "text").map(e => e.text)).join("\n");
  check("foreign: slides imported", r.deck.slides.length >= 3,
    r.deck.slides.length + " slides, skipped: " + r.skipped.join("; "));
  check("foreign: title text present",
    allText.includes("Quarterly"), allText.slice(0, 120));
  check("foreign: bullet text present", allText.includes("Alpha point"));
  const charts = r.deck.slides.flatMap(s =>
    s.elements.filter(e => e.type === "chart"));
  check("foreign: chart imported as chart element", charts.length >= 1,
    charts.map(c => c.chartType + ":" + c.title).join(", "));
  if (charts.length)
    check("foreign: chart data present",
      charts.some(c => c.series.some(s => s.values.includes(12) ||
        s.values.includes(50))),
      JSON.stringify(charts.map(c => c.series.map(s => s.values))));
  const images = r.deck.slides.flatMap(s =>
    s.elements.filter(e => e.type === "image"));
  check("foreign: image imported", images.length >= 1,
    images.length + " image(s)");
  const tables = r.deck.slides.flatMap(s =>
    s.elements.filter(e => e.type === "table"));
  check("foreign: table imported", tables.length >= 1 &&
    JSON.stringify(tables[0].rows).includes("Apples"),
    tables.length + " table(s)");
}

if (process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true });
  writeFileSync(join(process.argv[2], "sample.pptx"), pptx);
  writeFileSync(join(process.argv[2], "sample-source.odp"),
    S.buildODPStored(deck));
  console.log("samples written to " + process.argv[2]);
}
console.log(failures ? `${failures}/${checks} FAILURES` : `ALL ${checks} PASS`);
process.exit(failures ? 1 : 0);
