#!/usr/bin/env node
// LenaWord .docx images/links check (23 Dec 2026): hyperlinks
// (external rels, http/https/mailto only) and inline images
// (png/jpeg/gif data URIs <-> word/media + DrawingML) on top of
// the headings/runs/lists/tables/blockquote subset, headless.
// Boundary, seeded-random, malformed and unsafe-URL cases.
// Run: node mobile-apps/scripts/check-word-docx2.mjs [outdir] [lo.docx]
// With outdir, writes sample2.docx there for LibreOffice:
//   soffice --headless --convert-to txt sample2.docx
//   soffice --headless --convert-to pdf sample2.docx
//   soffice --headless --convert-to docx --outdir lo sample2.docx
// Then pass lo/sample2.docx as the second argument to verify
// that a LibreOffice-rewritten .docx re-imports with its link
// and image intact.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let failures = 0, checks = 0;
const check = (name, ok, detail = "") => {
  checks++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};

function loadWord() {
  // Main-realm eval with DOM stubs, not node:vm: vm contexts run
  // this script unoptimised (~40x slower), which makes the
  // multi-MiB boundary cases below take minutes. The editor init
  // throws on the stub DOM; window.RichTextEditor is assigned
  // before it.
  const html = readFileSync(join(root, "office/richtext-editor.html"), "utf8");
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
    { value: { search: "" }, configurable: true });
  globalThis.alert = () => {};
  globalThis.prompt = () => null;
  globalThis.confirm = () => true;
  globalThis.FileReader = class {};
  globalThis.addEventListener = () => {};
  try { (0, eval)(script); } catch (e) { /* editor init needs real DOM */ }
  return globalThis.RichTextEditor;
}
const word = loadWord();
const dec = new TextDecoder();
async function parts(docx) {
  const zip = await word.readZipEntries(docx);
  const text = {};
  for (const [name, data] of Object.entries(zip.files))
    if (/\.(xml|rels)$/.test(name)) text[name] = dec.decode(data);
  return { zip, text };
}
const count = (s, re) => (s.match(re) || []).length;

// Real tiny images (Pillow-generated): PNG 8x6, JPEG 6x4, GIF 5x3.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAFElEQVR4nGM8ISfHgA0wYRWlkwQAmxQBECiKgAAAAAAASUVORK5CYII=";
const JPG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAEAAYDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDzCiiiv0w4z//Z";
const GIF = "R0lGODdhBQADAIEAAB7IHgAAAAAAAAAAACwAAAAABQADAAAICAABCBxIsGBAADs=";
const pngBytes = Buffer.from(PNG, "base64");

// PNG signature + IHDR with chosen dimensions, padded to size.
// (Header-only: exercises caps/dimension parsing, not a picture
// LibreOffice could render.)
function pngHeader(width, height, total = 64) {
  const b = Buffer.alloc(Math.max(total, 33));
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20);
  b[24] = 8; b[25] = 2;
  return b.subarray(0, Math.max(total, 33));
}
const imgTag = (mime, b64, attrs = "") =>
  `<img src="data:image/${mime};base64,${b64}" ${attrs}>`;

// ---- copies, GUID header, native .odt default ----
{
  const office = readFileSync(join(root, "office/richtext-editor.html"), "utf8");
  const copy = readFileSync(join(root, "apps/richtext-editor.html"), "utf8");
  check("office/apps copies identical", office === copy);
  check("GUID header preserved",
    office.startsWith("<!-- LENAOS-LINK: 21a9582a-d842-531c-91d8-e47602a158d5"));
  check("native save still .odt",
    office.includes("var currentFileName = 'untitled.odt'") &&
    office.includes("native format is OpenDocument"));
}

// ---- existing subset preserved ----
{
  const html = "<h1>Title &amp; Co</h1><p>Plain <strong>bold</strong> " +
    "<em>italic</em> <u>under</u> <s>struck</s></p>" +
    "<ul><li>one</li><li>two</li></ul>" +
    "<table><tr><td>A1</td><td>B1</td></tr></table>" +
    "<blockquote>quoted</blockquote>";
  const back = (await word.docxToHtml(word.htmlToDocx(html))).html;
  check("existing headings/runs/list/table/blockquote preserved",
    back.includes("<h1>Title &amp; Co</h1>") &&
    back.includes("<strong>bold</strong>") &&
    back.includes("<ul><li>one</li><li>two</li></ul>") &&
    back.includes("<td>B1</td>") &&
    back.includes("<blockquote>quoted</blockquote>"), back.slice(0, 100));
}

// ---- links + images round-trip, package structure ----
const sampleHtml =
  "<h1>Link and picture</h1>" +
  '<p>See <a href="https://example.com/docs?a=1&amp;b=2" title="Docs tip">' +
  "<strong>bold link</strong> tail</a> and " +
  '<a href="mailto:jeff@example.com?subject=Hi%20there">mail me</a>.</p>' +
  "<p>" + imgTag("png", PNG, 'alt="Red test picture" width="240" height="180"') +
  imgTag("jpeg", JPG, 'alt="Blue jpeg" width="60" height="40"') +
  imgTag("gif", GIF, 'alt="Green gif"') + "</p>" +
  '<ul><li><a href="http://example.org/item">list link</a></li></ul>' +
  '<table><tr><td><a href="https://example.net/cell">cell link</a></td>' +
  "<td>" + imgTag("png", PNG, 'alt="Cell pic" width="16" height="12"') +
  "</td></tr></table>" +
  '<blockquote><a href="https://example.com/quote">quoted link</a></blockquote>';
const sample = word.htmlToDocx(sampleHtml);
{
  const { zip, text } = await parts(sample);
  const rels = text["word/_rels/document.xml.rels"];
  const doc = text["word/document.xml"];
  const types = text["[Content_Types].xml"];
  check("media parts written (png/jpg/gif + cell png)",
    ["word/media/image1.png", "word/media/image2.jpg",
     "word/media/image3.gif", "word/media/image4.png"]
      .every(n => zip.files[n] && zip.files[n].length > 0),
    Object.keys(zip.files).join(","));
  check("media bytes identical to source",
    Buffer.from(zip.files["word/media/image1.png"]).equals(pngBytes));
  check("content types declare png/jpg/gif",
    types.includes('Extension="png" ContentType="image/png"') &&
    types.includes('Extension="jpg" ContentType="image/jpeg"') &&
    types.includes('Extension="gif" ContentType="image/gif"'));
  check("hyperlink rels external, image rels internal",
    count(rels, /relationships\/hyperlink"[^>]*TargetMode="External"/g) === 5 &&
    count(rels, /relationships\/image" Target="media\//g) === 4, rels);
  check("link target with query escaped in rels",
    rels.includes('Target="https://example.com/docs?a=1&amp;b=2"'));
  check("DrawingML inline with extent, alt descr, embed",
    doc.includes("<wp:inline") &&
    doc.includes(`<wp:extent cx="${240 * 9525}" cy="${180 * 9525}"/>`) &&
    doc.includes('descr="Red test picture"') &&
    /<a:blip r:embed="rId\d+"\/>/.test(doc));
  check("hyperlink element wraps formatted runs, tooltip kept",
    /<w:hyperlink r:id="rId\d+" w:tooltip="Docs tip">/.test(doc) &&
    doc.includes('<w:rStyle w:val="Hyperlink"/>') &&
    text["word/styles.xml"].includes('w:styleId="Hyperlink"'));
  const back = await word.docxToHtml(sample);
  check("https link + bold anchor + title round-trip",
    back.html.includes('<a href="https://example.com/docs?a=1&amp;b=2" ' +
      'title="Docs tip"><strong>bold link</strong> tail</a>'), back.html);
  check("mailto link round-trips",
    back.html.includes('<a href="mailto:jeff@example.com?subject=Hi%20there">mail me</a>'));
  check("png image round-trips as data URI with size/alt",
    back.html.includes(`<img src="data:image/png;base64,${PNG}" ` +
      'alt="Red test picture" width="240" height="180">'));
  check("jpeg/gif images round-trip",
    back.html.includes(`data:image/jpeg;base64,${JPG}`) &&
    back.html.includes('alt="Blue jpeg" width="60" height="40"') &&
    back.html.includes(`data:image/gif;base64,${GIF}`) &&
    back.html.includes('alt="Green gif" width="5" height="3"'));
  check("links/images in list, table, blockquote round-trip",
    back.html.includes('<li><a href="http://example.org/item">list link</a></li>') &&
    back.html.includes('<a href="https://example.net/cell">cell link</a>') &&
    back.html.includes('alt="Cell pic" width="16" height="12"') &&
    back.html.includes('<blockquote><a href="https://example.com/quote">quoted link</a></blockquote>'));
  check("clean round-trip has no notes", back.notes.length === 0,
    back.notes.join("; "));
}

// ---- formatting/link nesting, dedupe, linked image ----
{
  const html = "<p><strong><a href=\"https://example.com/a\">strong outside</a></strong> " +
    '<a href="https://example.com/a">same url again</a> ' +
    '<a href="https://example.com/pic">' +
    imgTag("png", PNG, 'alt="Linked pic" width="24" height="18"') + "</a></p>";
  const docx = word.htmlToDocx(html);
  const { text } = await parts(docx);
  check("same URL dedupes to one hyperlink rel",
    count(text["word/_rels/document.xml.rels"], /relationships\/hyperlink/g) === 2);
  const back = (await word.docxToHtml(docx)).html;
  check("formatting outside anchor preserved",
    back.includes('<a href="https://example.com/a"><strong>strong outside</strong></a>'), back);
  check("linked image round-trips inside anchor",
    back.includes('<a href="https://example.com/pic"><img ') &&
    back.includes('alt="Linked pic"'));
}

// ---- unsafe / unsupported link targets: text kept, no rel ----
{
  const unsafe = [
    "javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\tscript:alert(1)",
    "javascript&#58;alert(1)", "vbscript:msgbox", "data:text/html,<b>x</b>",
    "file:///etc/passwd", "tel:+441234", "//evil.example/x", "/relative/path",
    "#fragment", "page.html", "https:example.com", "https://",
    "mailto:no-address", "https://exa mple.com/", "ftp://example.com/f",
  ];
  let ok = true, detail = "";
  for (const href of unsafe) {
    const docx = word.htmlToDocx(
      `<p><a href="${href.replace(/"/g, "&quot;")}">keep me</a></p>`);
    const { text } = await parts(docx);
    const back = (await word.docxToHtml(docx)).html;
    if (text["word/_rels/document.xml.rels"].includes("hyperlink") ||
        back.includes("<a ") || !back.includes("keep me")) {
      ok = false; detail = href + " -> " + back;
    }
  }
  check("unsafe/unsupported hrefs export as plain text", ok, detail);
}

// ---- unsupported / malformed images: alt placeholder, no media ----
{
  const cases = [
    ["svg data URI", imgTag("svg+xml", Buffer.from("<svg onload=alert(1)>").toString("base64"), 'alt="Vector"')],
    ["webp data URI", imgTag("webp", PNG, 'alt="WebP"')],
    ["http image src", '<img src="https://example.com/x.png" alt="Remote">'],
    ["relative image src", '<img src="x.png" alt="Local">'],
    ["bad base64", '<img src="data:image/png;base64,!!!nope!!!" alt="Bad64">'],
    ["truncated png", imgTag("png", Buffer.from([0x89, 0x50]).toString("base64"), 'alt="Trunc"')],
    ["jpeg bytes declared png", imgTag("png", JPG, 'alt="Mismatch"')],
    ["png bytes declared gif", imgTag("gif", PNG, 'alt="Mismatch2"')],
  ];
  let ok = true, detail = "";
  for (const [name, tag] of cases) {
    const docx = word.htmlToDocx("<p>" + tag + "</p>");
    const { zip } = await parts(docx);
    const back = (await word.docxToHtml(docx)).html;
    const alt = tag.match(/alt="([^"]*)"/)[1];
    if (Object.keys(zip.files).some(n => n.includes("/media/")) ||
        back.includes("<img") || !back.includes(`[Image: ${alt}]`)) {
      ok = false; detail = name + " -> " + back;
    }
  }
  check("unsupported/malformed images export as alt placeholder", ok, detail);
  const noAlt = (await word.docxToHtml(word.htmlToDocx(
    '<p><img src="https://example.com/x.png"></p>'))).html;
  check("placeholder without alt", noAlt.includes("[Image]"), noAlt);
}

// ---- alt escaping, malformed HTML tolerance ----
{
  const html = "<p>" + imgTag("png", PNG,
    'alt="A &quot;quoted&quot; &lt;tag&gt; &amp; amp" width="8" height="6"') +
    '</p><p><a href="https://example.com/x">unclosed link</p>' +
    "<p>stray </a> closer &#x110000; entity</p>";
  const back = (await word.docxToHtml(word.htmlToDocx(html))).html;
  check("alt text escaped on round-trip, no tag injection",
    back.includes('alt="A &quot;quoted&quot; &lt;tag&gt; &amp; amp"') &&
    !back.includes("<tag>"), back);
  check("unclosed/stray anchors and bad entities tolerated",
    back.includes('<a href="https://example.com/x">unclosed link</a>') &&
    back.includes("stray  closer � entity"), back);
}

// ---- seeded random round-trip ----
{
  let seed = 20261223;
  const rnd = () => { // mulberry32
    seed |= 0; seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const fixtures = [["png", PNG], ["jpeg", JPG], ["gif", GIF]];
  let html = "", expect = [];
  for (let i = 0; i < 40; i++) {
    const n = Math.floor(rnd() * 1e9);
    const url = `https://example.com/r${i}/${n}?x=${n}&amp;y=${i}`;
    const fmt = ["", "<strong>", "<em>", "<u>"][Math.floor(rnd() * 4)];
    const close = fmt.replace("<", "</");
    html += `<p><a href="${url}">${fmt}link ${i} ${n}${close}</a></p>`;
    expect.push(`<a href="${url}">`);
    if (i % 2 === 0) {
      const [mime, b64] = fixtures[Math.floor(rnd() * 3)];
      const w = 1 + Math.floor(rnd() * 800), h = 1 + Math.floor(rnd() * 600);
      html += "<p>" + imgTag(mime, b64,
        `alt="rand ${i} ${n}" width="${w}" height="${h}"`) + "</p>";
      expect.push(`alt="rand ${i} ${n}" width="${w}" height="${h}"`);
    }
  }
  const back = (await word.docxToHtml(word.htmlToDocx(html))).html;
  const missing = expect.filter(e => !back.includes(e));
  check("seeded random links/images round-trip (40 links, 20 images)",
    missing.length === 0, missing.slice(0, 3).join(" | "));
}

// ---- boundary: counts, bytes, dimensions, URL length ----
{
  const many = "<p>" + imgTag("png", PNG, 'alt="dot"').repeat(101) + "</p>";
  const manyDocx = word.htmlToDocx(many);
  const { zip } = await parts(manyDocx);
  const back = (await word.docxToHtml(manyDocx)).html;
  check("image count cap: 100 exported, 101st placeholder",
    Object.keys(zip.files).filter(n => n.includes("/media/")).length === 100 &&
    count(back, /<img /g) === 100 && back.includes("[Image: dot]"));

  const exact = pngHeader(8, 6, 4 * 1024 * 1024).toString("base64");
  const over = pngHeader(8, 6, 4 * 1024 * 1024 + 1).toString("base64");
  const exactDoc = await parts(word.htmlToDocx(
    "<p>" + imgTag("png", exact, 'alt="exact"') + "</p>"));
  const overBack = (await word.docxToHtml(word.htmlToDocx(
    "<p>" + imgTag("png", over, 'alt="over"') + "</p>"))).html;
  check("per-image byte cap: 4 MiB in, 4 MiB+1 placeholder",
    !!exactDoc.zip.files["word/media/image1.png"] &&
    overBack.includes("[Image: over]") && !overBack.includes("<img"));

  // 8 x 4 MiB = 32 MiB total exactly; a 9th tiny image exceeds it.
  const totalHtml = "<p>" +
    imgTag("png", exact, 'alt="bulk"').repeat(8) +
    imgTag("png", PNG, 'alt="one too many"') + "</p>";
  const totalDoc = await parts(word.htmlToDocx(totalHtml));
  check("total image bytes cap: 32 MiB in, next placeholder",
    Object.keys(totalDoc.zip.files)
      .filter(n => n.includes("/media/")).length === 8 &&
    totalDoc.text["word/document.xml"].includes("[Image: one too many]"));

  const dim = async (w, h) => {
    const b64 = pngHeader(w, h).toString("base64");
    const { zip: z } = await parts(word.htmlToDocx(
      "<p>" + imgTag("png", b64, 'alt="dim"') + "</p>"));
    return !!z.files["word/media/image1.png"];
  };
  check("intrinsic dimension caps (20000 ok, 20001/0 rejected)",
    await dim(20000, 1) && !(await dim(20001, 1)) && !(await dim(0, 10)));
  check("intrinsic pixel cap (100M ok, over rejected)",
    await dim(10000, 10000) && !(await dim(10000, 10001)));

  const sized = async attrs => (await word.docxToHtml(word.htmlToDocx(
    "<p>" + imgTag("png", PNG, attrs) + "</p>"))).html;
  check("display size: width-only keeps aspect, none uses intrinsic",
    (await sized('alt="a" width="120"')).includes('width="120" height="90"') &&
    (await sized('alt="a"')).includes('width="8" height="6"'));
  check("display size clamped at 10000px",
    (await sized('alt="a" width="10000" height="10001"'))
      .includes('width="10000" height="10000"'));

  const urlOf = len => "https://example.com/" +
    "a".repeat(len - "https://example.com/".length);
  const linkBack = async url => (await word.docxToHtml(word.htmlToDocx(
    `<p><a href="${url}">L</a></p>`))).html;
  check("URL length cap: 4096 in, 4097 plain text",
    (await linkBack(urlOf(4096))).includes("<a href=") &&
    !(await linkBack(urlOf(4097))).includes("<a href="));

  let links = "";
  for (let i = 0; i < 1001; i++)
    links += `<p><a href="https://example.com/${i}">link${i}</a></p>`;
  const linksDocx = word.htmlToDocx(links);
  const linkDoc = await parts(linksDocx);
  const linksBack = (await word.docxToHtml(linksDocx)).html;
  check("link count cap: 1000 rels, 1001st plain text",
    count(linkDoc.text["word/_rels/document.xml.rels"],
          /relationships\/hyperlink/g) === 1000 &&
    linksBack.includes(">link1000</p>") &&
    !linksBack.includes('href="https://example.com/1000"'));
}

// ---- import: hand-built foreign .docx cases ----
function foreignDocx(bodyXml, relsXml, extra = []) {
  const relBase = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
  return word.zipStore([
    { name: "[Content_Types].xml", data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { name: "_rels/.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relBase}officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: "word/document.xml", data: `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${relBase.slice(0, -1)}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:v="urn:schemas-microsoft-com:vml"><w:body>${bodyXml}</w:body></w:document>` },
    { name: "word/_rels/document.xml.rels", data: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsXml}</Relationships>` },
    ...extra,
  ]);
}
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const drawing = (blipAttrs, { cx = 240 * 9525, cy = 180 * 9525, descr = "Foreign pic", extent = true } = {}) =>
  `<w:r><w:drawing><wp:inline>${extent ? `<wp:extent cx="${cx}" cy="${cy}"/>` : ""}` +
  `<wp:docPr id="1" name="Picture 1" descr="${descr}"/>` +
  `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
  `<pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="image1.png"/></pic:nvPicPr>` +
  `<pic:blipFill><a:blip ${blipAttrs}/></pic:blipFill></pic:pic>` +
  `</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
const para = inner => `<w:p>${inner}</w:p>`;
const run = text => `<w:r><w:t>${text}</w:t></w:r>`;

{
  // Shuffled/single-quoted rel attrs, bold anchor, tooltip.
  const docx = foreignDocx(
    para(`<w:hyperlink w:tooltip='Tip &amp; more' r:id='rId7'>` +
      `<w:r><w:rPr><w:b/></w:rPr><w:t>foreign link</w:t></w:r></w:hyperlink>`) +
    para(drawing('r:embed="rId8"')),
    `<Relationship Target='https://example.com/foreign?x=1&amp;y=2' TargetMode='External' Type='${REL}hyperlink' Id='rId7'/>` +
    `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.png"/>`,
    [{ name: "word/media/image1.png", data: new Uint8Array(pngBytes) }]);
  const back = await word.docxToHtml(docx);
  check("foreign hyperlink (attr order/quotes, bold, tooltip) imports",
    back.html.includes('<a href="https://example.com/foreign?x=1&amp;y=2" ' +
      'title="Tip &amp; more"><strong>foreign link</strong></a>'), back.html);
  check("foreign image imports with size/alt",
    back.html.includes('alt="Foreign pic" width="240" height="180"') &&
    back.html.includes(`data:image/png;base64,${PNG}`));

  const noExtent = await word.docxToHtml(foreignDocx(
    para(drawing('r:embed="rId8"', { extent: false })),
    `<Relationship Id="rId8" Type="${REL}image" Target="/word/media/image1.png"/>`,
    [{ name: "word/media/image1.png", data: new Uint8Array(pngBytes) }]));
  check("missing extent falls back to intrinsic size; absolute target ok",
    noExtent.html.includes('width="8" height="6"'), noExtent.html);

  const clamped = await word.docxToHtml(foreignDocx(
    para(drawing('r:embed="rId8"', { cx: 10001 * 9525, cy: 9525 })),
    `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.png"/>`,
    [{ name: "word/media/image1.png", data: new Uint8Array(pngBytes) }]));
  check("import display size clamped at 10000px",
    clamped.html.includes('width="10000" height="1"'), clamped.html);
}

{
  // Unsafe hyperlink rels + internal anchor: text kept, note given.
  const targets = ["javascript:alert(1)", "file:///etc/passwd",
    "data:text/html,x", "//evil.example/", "page.html", "tel:+44123"];
  let body = "", rels = "";
  targets.forEach((t, i) => {
    body += para(`<w:hyperlink r:id="rId${10 + i}">${run("text" + i)}</w:hyperlink>`);
    rels += `<Relationship Id="rId${10 + i}" Type="${REL}hyperlink" Target="${t}" TargetMode="External"/>`;
  });
  body += para(`<w:hyperlink w:anchor="bookmark1">${run("internal")}</w:hyperlink>`);
  const back = await word.docxToHtml(foreignDocx(body, rels));
  check("unsafe/internal hyperlink rels import as text with note",
    !back.html.includes("<a ") && back.html.includes("internal") &&
    back.notes.some(n => n.includes("dropped 7")), back.notes.join("; "));
}

{
  // External / SVG / missing / traversal / wrong-type images.
  const cases = [
    ["r:link external", drawing('r:link="rId8"'),
      `<Relationship Id="rId8" Type="${REL}image" Target="https://example.com/x.png" TargetMode="External"/>`,
      [], "externally linked"],
    ["TargetMode external embed", drawing('r:embed="rId8"'),
      `<Relationship Id="rId8" Type="${REL}image" Target="https://example.com/x.png" TargetMode="External"/>`,
      [], "externally linked"],
    ["scheme target, no mode", drawing('r:embed="rId8"'),
      `<Relationship Id="rId8" Type="${REL}image" Target="https://example.com/x.png"/>`,
      [], "externally linked"],
    ["svg media", drawing('r:embed="rId8"'),
      `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.svg"/>`,
      [{ name: "word/media/image1.svg", data: new TextEncoder().encode("<svg onload=alert(1)>") }],
      "SVG"],
    ["webp media", drawing('r:embed="rId8"'),
      `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.webp"/>`,
      [{ name: "word/media/image1.webp", data: new Uint8Array(pngBytes) }],
      "unsupported"],
    ["missing media part", drawing('r:embed="rId8"'),
      `<Relationship Id="rId8" Type="${REL}image" Target="media/gone.png"/>`,
      [], "unsupported"],
    ["traversal target", drawing('r:embed="rId8"'),
      `<Relationship Id="rId8" Type="${REL}image" Target="../media/image1.png"/>`,
      [{ name: "media/image1.png", data: new Uint8Array(pngBytes) }],
      "unsupported"],
    ["magic mismatch media", drawing('r:embed="rId8"'),
      `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.png"/>`,
      [{ name: "word/media/image1.png", data: new Uint8Array(Buffer.from(JPG, "base64")) }],
      "unsupported"],
    ["missing rel", drawing('r:embed="rId99"'), "", [], "unsupported"],
    ["svgBlip only, no raster fallback",
      `<w:r><w:drawing><wp:inline><wp:docPr id="1" name="P" descr="Vector"/>` +
      `<a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip>` +
      `<a:extLst><a:ext><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId8"/></a:ext></a:extLst>` +
      `</a:blip></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`,
      `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.svg"/>`,
      [{ name: "word/media/image1.svg", data: new TextEncoder().encode("<svg/>") }],
      "SVG"],
    ["legacy VML pict",
      `<w:r><w:pict><v:shape alt="Old pic"><v:imagedata r:id="rId8"/></v:shape></w:pict></w:r>`,
      `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.png"/>`,
      [{ name: "word/media/image1.png", data: new Uint8Array(pngBytes) }],
      "unsupported"],
  ];
  let ok = true, detail = "";
  for (const [name, body, rels, extra, noteWord] of cases) {
    const back = await word.docxToHtml(foreignDocx(para(body), rels, extra));
    if (back.html.includes("<img") || back.html.includes("data:image") ||
        !back.html.includes("[Image:") ||
        !back.notes.some(n => n.includes(noteWord))) {
      ok = false;
      detail = `${name} -> ${back.html} / ${back.notes.join(";")}`;
    }
  }
  check("external/SVG/missing/traversal/VML images skipped with notes, never fetched",
    ok, detail);

  // SVG with a raster fallback blip imports the fallback.
  const fallback = await word.docxToHtml(foreignDocx(
    para(drawing('r:embed="rId8"').replace("</a:blipFill>",
      `<a:extLst><a:ext><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId9"/></a:ext></a:extLst></a:blipFill>`)),
    `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.png"/>` +
    `<Relationship Id="rId9" Type="${REL}image" Target="media/image1.svg"/>`,
    [{ name: "word/media/image1.png", data: new Uint8Array(pngBytes) },
     { name: "word/media/image1.svg", data: new TextEncoder().encode("<svg/>") }]));
  check("SVG with raster fallback imports the fallback png",
    fallback.html.includes(`data:image/png;base64,${PNG}`), fallback.html);
}

{
  // Import caps: count, per-image bytes, total bytes.
  const manyBody = para(drawing('r:embed="rId8"').repeat(101));
  const many = await word.docxToHtml(foreignDocx(manyBody,
    `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.png"/>`,
    [{ name: "word/media/image1.png", data: new Uint8Array(pngBytes) }]));
  check("import image count cap: 100 in, 101st placeholder + note",
    count(many.html, /<img /g) === 100 &&
    many.notes.some(n => n.includes("skipped 1 image")), many.notes.join("; "));

  const over = await word.docxToHtml(foreignDocx(
    para(drawing('r:embed="rId8"')),
    `<Relationship Id="rId8" Type="${REL}image" Target="media/image1.png"/>`,
    [{ name: "word/media/image1.png",
       data: new Uint8Array(pngHeader(8, 6, 4 * 1024 * 1024 + 1)) }]));
  check("import per-image byte cap: 4 MiB+1 skipped",
    !over.html.includes("<img") &&
    over.notes.some(n => n.includes("too large")), over.notes.join("; "));

  let body = "", rels = "", extra = [];
  for (let i = 0; i < 8; i++) {
    body += drawing(`r:embed="rId${20 + i}"`);
    rels += `<Relationship Id="rId${20 + i}" Type="${REL}image" Target="media/image${i}.png"/>`;
    extra.push({ name: `word/media/image${i}.png`,
                 data: new Uint8Array(pngHeader(8, 6, 4 * 1024 * 1024)) });
  }
  body += drawing('r:embed="rId30"');
  rels += `<Relationship Id="rId30" Type="${REL}image" Target="media/tiny.png"/>`;
  extra.push({ name: "word/media/tiny.png", data: new Uint8Array(pngBytes) });
  const total = await word.docxToHtml(foreignDocx(para(body), rels, extra));
  check("import total bytes cap: 32 MiB in, next skipped",
    count(total.html, /<img /g) === 8 &&
    total.notes.some(n => n.includes("skipped 1 image")),
    total.notes.join("; "));
}

// ---- optional LibreOffice sample out / rewritten docx in ----
if (process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true });
  writeFileSync(join(process.argv[2], "sample2.docx"), sample);
  console.log("sample2.docx written to " + process.argv[2]);
}
if (process.argv[3]) {
  const lo = await word.docxToHtml(readFileSync(process.argv[3]));
  check("LibreOffice-rewritten .docx: link re-imports",
    lo.html.includes('href="https://example.com/docs?a=1&amp;b=2"') &&
    lo.html.includes("bold link"), lo.html.slice(0, 300));
  check("LibreOffice-rewritten .docx: mailto re-imports",
    lo.html.includes('href="mailto:jeff@example.com?subject=Hi%20there"'));
  const img = lo.html.match(/<img src="data:image\/(png|jpeg|gif);base64,[^"]*" alt="([^"]*)" width="(\d+)" height="(\d+)">/);
  check("LibreOffice-rewritten .docx: image re-imports with alt/size",
    !!img && img[2].includes("Red test picture") &&
    Math.abs(Number(img[3]) - 240) <= 2 &&
    Math.abs(Number(img[4]) - 180) <= 2,
    img ? img[0].slice(0, 120) : lo.html.slice(0, 300));
}
console.log(failures ? `${failures}/${checks} FAILURES` : `ALL ${checks} PASS`);
process.exit(failures ? 1 : 0);
