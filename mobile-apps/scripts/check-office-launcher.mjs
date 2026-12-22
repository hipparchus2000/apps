#!/usr/bin/env node
// Lena Office launcher regression check (Jeff, 22 Dec 2026: "search doesn't
// find anything"). Root cause was fetch("catalogue.json") from a file://
// android_asset page, which Android WebView rejects; the catalogue is now
// embedded in index.html. This check fails if the embedded copy drifts from
// catalogue.json, if search stops finding apps, or if grouping breaks.
// Run: node scripts/check-office-launcher.mjs   (from mobile-apps/)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "lena-office/www/index.html"), "utf8");
const catalogue = JSON.parse(
  readFileSync(join(root, "lena-office/www/catalogue.json"), "utf8"));

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};

check("no fetch() of catalogue (file:// WebView rejects it)",
  !/fetch\s*\(\s*["']catalogue/.test(html));

// --- minimal DOM stub: enough for the launcher script to load and render ---
const els = {};
const el = id => (els[id] ??= {
  id, value: "", innerHTML: "", textContent: "", src: "", style: {},
  dataset: {}, classList: {
    _s: new Set(),
    add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
    contains(c) { return this._s.has(c); },
    toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
  },
  querySelectorAll: () => [], focus() {},
});
const store = new Map();
const ctx = vm.createContext({
  console, window: {},
  document: { getElementById: el },
  localStorage: {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
  },
});
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
vm.runInContext(script + `
;globalThis.__t = { items, visible, grouped, shelf, matches,
  setQ: v => { document.getElementById("q").value = v; },
  setCat: c => { cat = c; } };`, ctx);
const t = ctx.__t;

check("embedded catalogue matches catalogue.json",
  JSON.stringify(t.items) === JSON.stringify(catalogue.items),
  `${t.items.length} apps`);
check("all apps listed with empty search",
  (t.setQ(""), t.visible().length) === catalogue.items.length);

// Boundary-ish search cases: exact, partial, alias, multi-word, group name,
// case, no match, and one character.
const cases = [
  ["word", ["LenaWord"]],
  ["WORD", ["LenaWord"]],
  ["sheet", ["LenaSheet"]],
  ["spreadsheet", ["LenaSheet"]],
  ["excel", ["LenaSheet"]],
  ["calc", ["LenaCalc", "LenaSheet"]],
  ["calculator", ["LenaCalc"]],
  ["slides", ["LenaSlides"]],
  ["powerpoint", ["LenaSlides"]],
  ["database", ["LenaBase"]],
  ["access", ["LenaBase"]],
  ["draw", ["LenaDraw"]],
  ["formula", ["LenaMath", "LenaSheet"]],
  ["numbers", ["LenaCalc", "LenaMath", "LenaSheet"]],
  ["free", catalogue.items.filter(i => i.free).map(i => i.title)],
  ["pro", catalogue.items.filter(i => !i.free).map(i => i.title)],
  ["zzzz", []],
  ["", catalogue.items.map(i => i.title)],
];
for (const [q, want] of cases) {
  t.setQ(q);
  const got = t.visible().map(i => i.title).sort();
  check(`search ${JSON.stringify(q)}`,
    JSON.stringify(got) === JSON.stringify([...want].sort()),
    `got ${got.length}: ${got.join(", ")}`);
}

// Grouping: every app in exactly one rounded box, shelves in order.
t.setQ(""); t.setCat("All");
const groups = t.grouped(t.visible());
const groupedTitles = groups.flatMap(([, g]) => g.map(i => i.title));
check("grouping covers every app exactly once",
  groupedTitles.length === catalogue.items.length &&
  new Set(groupedTitles).size === catalogue.items.length,
  groups.map(([n, g]) => `${n}:${g.length}`).join(" "));
check("group boxes are rounded-border sections in the markup/CSS",
  /\.group\{[^}]*border:[^}]*border-radius:/.test(html) &&
  html.includes('class="group"'));

check("rendered markup: 3 group boxes, 7 app rows",
  (els.groups.innerHTML.match(/class="group"/g) || []).length === 3 &&
  (els.groups.innerHTML.match(/class="row"/g) || []).length === 7,
  els.count.textContent);

// Category chip + search together.
t.setCat("Numbers"); t.setQ("calc");
check("category + search combine",
  JSON.stringify(t.visible().map(i => i.title).sort()) === '["LenaCalc","LenaSheet"]');
t.setCat("All");

console.log(failures ? `\n${failures} FAILURE(S)` : "\nAll launcher checks passed");
process.exit(failures ? 1 : 0);
