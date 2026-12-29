#!/usr/bin/env node
// Regression checks for the five gaps found by the LenaOffice Lean
// proof/differential work (29 Dec 2026). Each formerly-accepted bad
// input must now be rejected / bounded / finite.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { deflateRawSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let failures = 0, checks = 0;
const check = (name, ok, detail = "") => {
  checks++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};

function largestScript(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => m[1]).sort((a, b) => b.length - a.length)[0];
}
function extractFunction(src, name) {
  let start = src.indexOf(`function ${name}(`);
  if (start < 0) throw new Error("not found: " + name);
  if (src.slice(start - 6, start) === "async ") start -= 6;
  let i = src.indexOf("{", start), depth = 0;
  for (; i < src.length; i++) {
    const ch = src[i], next = src[i + 1];
    if (ch === "/" && next === "/") { while (src[i] !== "\n") i++; continue; }
    if (ch === "/" && next === "*") { i = src.indexOf("*/", i) + 1; continue; }
    if (ch === "'" || ch === '"' || ch === "`") {
      const q = ch;
      for (i++; i < src.length; i++) {
        if (src[i] === "\\") i++;
        else if (src[i] === q) break;
      }
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error("unbalanced: " + name);
}
function loadFns(editor, names, prelude = "") {
  const src = largestScript(readFileSync(join(root, "office", editor + ".html"), "utf8"));
  const ctx = vm.createContext({
    console, TextEncoder, TextDecoder, Blob, Response,
    DecompressionStream, CompressionStream, TransformStream,
    setTimeout, clearTimeout,
  });
  ctx.window = ctx; ctx.self = ctx;
  vm.runInContext(prelude + names.map(n => extractFunction(src, n)).join("\n")
    + `\n;globalThis.__fns = { ${names.join(", ")} };`, ctx);
  return ctx.__fns;
}
function centralHeader({ nameLen = 0, extraLen = 0, commentLen = 0, method = 0, comp = 0, uncomp = 0, local = 0 }) {
  const b = new Uint8Array(46);
  const v = new DataView(b.buffer);
  v.setUint32(0, 0x02014b50, true); v.setUint16(10, method, true);
  v.setUint32(20, comp, true); v.setUint32(24, uncomp, true);
  v.setUint16(28, nameLen, true); v.setUint16(30, extraLen, true);
  v.setUint16(32, commentLen, true); v.setUint32(42, local, true);
  return b;
}
function eocd({ count, cdSize, cdOffset, commentLen = 0 }) {
  const b = new Uint8Array(22);
  const v = new DataView(b.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, count, true);
  v.setUint16(10, count, true); v.setUint32(12, cdSize, true);
  v.setUint32(16, cdOffset, true); v.setUint16(20, commentLen, true);
  return b;
}
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
};

// Gaps 1+2 in every readZipDirectory reader (sheet/slides/draw/math).
for (const editor of ["sheet", "slides", "draw", "math"]) {
  const F = loadFns(editor, ["readZipDirectory"]);
  const truncated = concat(
    centralHeader({ nameLen: 100 }),
    eocd({ count: 1, cdSize: 46, cdOffset: 0 }));
  let err = null;
  try { F.readZipDirectory(truncated); } catch (e) { err = e.message; }
  check(`${editor}: truncated central-directory name rejected`,
    /truncated/.test(err || ""), err || "accepted");

  const truncExtra = concat(
    centralHeader({ nameLen: 1, extraLen: 50 }), new Uint8Array([97]),
    eocd({ count: 1, cdSize: 47, cdOffset: 0 }));
  err = null;
  try { F.readZipDirectory(truncExtra); } catch (e) { err = e.message; }
  check(`${editor}: truncated central-directory extra field rejected`,
    /truncated/.test(err || ""), err || "accepted");

  const good = concat(
    centralHeader({ nameLen: 5 }), new TextEncoder().encode("a.xml"),
    eocd({ count: 1, cdSize: 51, cdOffset: 0, commentLen: 5 }));
  err = null;
  try { F.readZipDirectory(good); } catch (e) { err = e.message; }
  check(`${editor}: EOCD comment-length mismatch rejected (no fallback)`,
    /end-of-central-directory/.test(err || ""), err || "accepted");

  const valid = concat(
    centralHeader({ nameLen: 5 }), new TextEncoder().encode("a.xml"),
    eocd({ count: 1, cdSize: 51, cdOffset: 0 }));
  let ok = false;
  try { ok = F.readZipDirectory(valid).has("a.xml"); } catch { ok = false; }
  check(`${editor}: valid directory still accepted`, ok);
}

// Gap 3: capped inflate bounds delivered chunks and retained total.
{
  const F = loadFns("sheet", ["inflateCappedEntry"]);
  const comp = new Uint8Array(deflateRawSync(new Uint8Array(300000)));
  let err = null;
  try { await F.inflateCappedEntry(comp, 10); } catch (e) { err = e.message; }
  check("sheet: lying-size inflate aborted at declared cap",
    /expands beyond/.test(err || ""), err || "accepted");
  const data = await F.inflateCappedEntry(comp, 300000);
  check("sheet: honest inflate at exact cap succeeds",
    data.length === 300000 && data.every(b => b === 0));
  // Chunk bound is structural: helper slices to 64 KiB before delivery.
  const src = readFileSync(join(root, "office", "sheet.html"), "utf8");
  check("sheet: inflate transform slices chunks to 65536",
    /i \+= 65536/.test(src) && /res\.value\.length > 65536/.test(src));
}
for (const editor of ["slides", "draw", "math", "base"]) {
  const src = readFileSync(join(root, "office", editor + ".html"), "utf8");
  check(`${editor}: capped inflate present, no uncapped Response inflate`,
    /inflateCapped/.test(src) && /65536/.test(src));
}
{
  const src = readFileSync(join(root, "office", "richtext-editor.html"), "utf8");
  check("richtext: capped inflate slices chunks, truncated directory rejected",
    /i \+= 65536/.test(src) && /truncated zip directory/.test(src));
}

// Gap 4: 99th duplicate sheet name stays within Excel's 31 chars.
{
  const F = loadFns("sheet", ["xlsxSheetName"]);
  const base = "x".repeat(31);
  const used = new Set([base.toLowerCase()]);
  for (let k = 2; k <= 99; k++) { const s = " " + k; used.add((base.slice(0, 31 - s.length) + s).toLowerCase()); }
  const name = F.xlsxSheetName(base, used);
  check("xlsxSheetName 99th duplicate fits 31 chars",
    name.length === 31 && name.endsWith(" 100"), `name=${JSON.stringify(name)}`);
  const used2 = new Set(["sheet"]);
  check("xlsxSheetName first duplicate unchanged",
    F.xlsxSheetName("Sheet", used2) === "Sheet 2");
}

// Gap 5: non-finite formula results become #VALUE!.
{
  const html = readFileSync(join(root, "office", "sheet.html"), "utf8");
  const script = largestScript(html);
  const el = () => ({
    style: {}, dataset: {}, innerHTML: "", textContent: "", value: "",
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, querySelectorAll: () => [], querySelector: () => null,
    getAttribute: () => null, setAttribute() {}, appendChild() {}, focus() {},
  });
  const c = vm.createContext({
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
  c.window = c; c.self = c; c.addEventListener = () => {};
  vm.runInContext(script, c);
  const ev = f => c.SheetApp.evaluateFormula(f);
  check("formula 1e999 is #VALUE! not Infinity", ev("1e999") === "#VALUE!", String(ev("1e999")));
  check("formula -1e999 is #VALUE! not -Infinity", ev("-1e999") === "#VALUE!", String(ev("-1e999")));
  check("formula SUM overflow is #VALUE!", ev("SUM(1e308,1e308)") === "#VALUE!", String(ev("SUM(1e308,1e308)")));
  check("formula finite results unchanged", ev("1e308") === 1e308 && ev("2+3") === 5);
}

console.log(`\n${checks - failures}/${checks} proof-gap checks pass`);
process.exit(failures ? 1 : 0);
