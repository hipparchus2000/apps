#!/usr/bin/env node
// LenaOffice first-run notice + terms check (Jeff approved 29 Dec 2026,
// "just do it"). The notice lives in the two launchers — the mobile/tablet
// launcher (lena-office/www/index.html) and the web launcher
// (LenaOffice/index.html) — shown once via a localStorage flag, dismissible
// with "Start using LenaOffice", with "Read the full terms" reachable from
// the notice and from About. The office apps themselves are untouched, so
// document work is never gated and the office/ apps/ mobile-content copies
// stay byte-identical. Wording must match the approved draft exactly; the
// draft's "Notes for Jeff" section must not appear anywhere.
// Run: node mobile-apps/scripts/check-office-first-run.mjs
import { readFileSync } from "node:fs";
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

const launchers = {
  mobile: readFileSync(join(root, "mobile-apps/lena-office/www/index.html"), "utf8"),
  web: readFileSync(join(root, "LenaOffice/index.html"), "utf8"),
};

// ---- exact approved wording (publication sections only) ----
const NOTICE = [
  "Welcome to LenaOffice.",
  "LenaOffice is a small office suite from the LenaOS Team: word processor, spreadsheet, presentations and more, in single-file apps you can understand end to end.",
  "Three things worth knowing before you start:",
  "1. Your documents are yours. LenaOffice saves in OpenDocument format (.odt, .ods, .odp) by default — an open standard that LibreOffice and many other tools can read. Nothing is locked in.",
  "2. Microsoft formats (.docx, .xlsx, .pptx) are supported for import and export, but conversion can lose features that LenaOffice does not have. Importing never changes your original file. Before you overwrite an important document in a converted format, check the result looks right.",
  "3. Keep backups of important documents, as you would with any software.",
  'LenaOffice is free and open source under the MIT licence, provided "as is" without warranty. That does not affect any rights you have under consumer law if you bought it through an app store.',
  "Start using LenaOffice",
  "Read the full terms",
];
const TERMS = [
  "LenaOffice — terms of use",
  "1. What this is. LenaOffice is a suite of office applications by the LenaOS Team. The source code is available under the MIT licence; the licence text governs the source code.",
  "2. Your documents. Documents you create are yours. LenaOffice does not claim any rights in them and does not send them anywhere.",
  "3. Formats. The native formats are OpenDocument (.odt, .ods, .odp and related). Microsoft Office formats (.docx, .xlsx, .pptx) are imported and exported on a best-effort basis: features LenaOffice does not support may be lost in conversion. Importing a file does not modify the original. You are responsible for checking converted documents before relying on or overwriting them, and for keeping backups.",
  '4. No warranty beyond the law. Except where the law says otherwise, LenaOffice is provided "as is", without warranty that it will be error-free or fit for a particular purpose. Nothing in these terms excludes or restricts liability that cannot lawfully be excluded or restricted, including liability for death or personal injury caused by negligence, or your statutory rights as a consumer, including under the Consumer Rights Act 2015 where it applies.',
  "5. Liability limit. To the extent the law allows, the LenaOS Team's total liability arising from LenaOffice is limited to the amount you paid for it (which may be nothing). This limit does not apply where the law forbids it.",
  "6. App stores. If you obtained LenaOffice through an app store, that store's terms also apply, and refunds are handled under them.",
  '7. Names. "LenaOS" and "LenaOffice" are names of the LenaOS Team\'s projects. The MIT licence does not grant rights in those names.',
  "8. Changes. These terms may be updated; the version shown in the app or listing at the time you obtained it applies to that copy.",
];
// Draft-only material that must never be published.
const FORBIDDEN = [
  "Notes for Jeff", "solicitor", "CRA 2015", "trader identity",
  "distance-selling", "VAT/tax", "Industrial LenaOS needs separate",
  "DRAFT for Jeff", "Not legal advice",
];

const textOf = html => html
  .replace(/<script>[\s\S]*?<\/script>/g, " ")
  .replace(/<style>[\s\S]*?<\/style>/g, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\s+/g, " ").trim();

for (const [name, html] of Object.entries(launchers)) {
  const text = textOf(html);
  for (const [i, phrase] of NOTICE.entries())
    check(`${name}: notice wording ${i + 1}/${NOTICE.length} exact`, text.includes(phrase));
  for (const [i, phrase] of TERMS.entries())
    check(`${name}: terms wording ${i + 1}/${TERMS.length} exact`, text.includes(phrase));
  for (const phrase of FORBIDDEN)
    check(`${name}: draft-only text absent (${phrase})`, !html.includes(phrase));
  check(`${name}: no spaced "Lena Office" naming`, !/Lena Office/.test(html));
  check(`${name}: single-file pattern (no external script/stylesheet)`,
    !/<script[^>]+src=/.test(html) && !/<link[^>]+stylesheet/.test(html));
  check(`${name}: About surface present with terms button`,
    html.includes('id="about"') && html.includes('id="aboutTerms"'));
  // The notice/terms block itself must not look like a store.
  const block = html.slice(html.indexOf('id="firstRun"'), html.indexOf('id="termsClose"'));
  check(`${name}: notice/terms block has no price/buy/unlock/subscribe language`,
    block.length > 0 && !/£|\bbuy\b|unlock|subscribe/i.test(block));
}
check("both launchers share the show-once storage flag",
  launchers.mobile.includes('APP+"-first-run-seen"') &&
  launchers.mobile.includes('const APP="lena-office"') &&
  launchers.web.includes('"lena-office-first-run-seen"'));

// ---- behaviour: run each launcher script headless with a DOM stub ----
function runLauncher(html, store, exportExtra = "") {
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
  const ctx = vm.createContext({
    console, window: {},
    document: { getElementById: el },
    localStorage: {
      getItem: k => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
    },
  });
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  vm.runInContext(script + exportExtra, ctx);
  return { els, ctx };
}
// Stub elements are created lazily on getElementById; an untouched dialog
// (e.g. notice already seen) has no entry and counts as closed. The real
// elements' presence in markup is checked via the wording/About checks.
const isOpen = (els, id) => !!els[id]?.classList.contains("open");

// Mobile launcher, first run.
{
  const store = new Map();
  const { els, ctx } = runLauncher(launchers.mobile, store,
    ";globalThis.__t={items,open};");
  check("mobile: notice shown on first run", isOpen(els, "firstRun"));
  check("mobile: app list rendered underneath (7 rows, not blocked)",
    (els.groups.innerHTML.match(/class="row"/g) || []).length === 7);
  ctx.__t.open(ctx.__t.items[0]);
  check("mobile: app opens even before dismissing (document work not gated)",
    els.frame.src === "content/richtext-editor.html" && isOpen(els, "viewer"));
  els.firstRunTerms.onclick();
  check("mobile: terms reachable from notice (notice stays behind)",
    isOpen(els, "terms") && isOpen(els, "firstRun"));
  els.termsClose.onclick();
  check("mobile: closing terms returns to notice",
    !isOpen(els, "terms") && isOpen(els, "firstRun"));
  els.firstRunStart.onclick();
  check("mobile: 'Start using LenaOffice' dismisses and sets storage flag",
    !isOpen(els, "firstRun") && store.get("lena-office-first-run-seen") === "1");
  // Second run, same storage: shown once only; About still reaches terms.
  const again = runLauncher(launchers.mobile, store);
  check("mobile: notice not shown again (show-once)", !isOpen(again.els, "firstRun"));
  again.els.aboutTerms.onclick();
  check("mobile: terms reachable from About after dismissal", isOpen(again.els, "terms"));
  again.els.termsClose.onclick();
  check("mobile: terms close from About path", !isOpen(again.els, "terms"));
}

// Web launcher, same contract.
{
  const store = new Map();
  const { els } = runLauncher(launchers.web, store);
  check("web: notice shown on first run", isOpen(els, "firstRun"));
  els.firstRunTerms.onclick();
  check("web: terms reachable from notice", isOpen(els, "terms") && isOpen(els, "firstRun"));
  els.termsClose.onclick();
  els.firstRunStart.onclick();
  check("web: dismiss sets the same storage flag",
    !isOpen(els, "firstRun") && store.get("lena-office-first-run-seen") === "1");
  const again = runLauncher(launchers.web, store);
  check("web: notice not shown again (show-once)", !isOpen(again.els, "firstRun"));
  again.els.aboutTerms.onclick();
  check("web: terms reachable from About after dismissal", isOpen(again.els, "terms"));
}

// ---- apps untouched: copies identical, OOXML UI still wired ----
const APPS = ["base", "calc", "draw", "math", "richtext-editor", "sheet", "slides"];
for (const f of APPS) {
  const office = readFileSync(join(root, `office/${f}.html`), "utf8");
  check(`${f}: office/apps/mobile-content copies identical`,
    office === readFileSync(join(root, `apps/${f}.html`), "utf8") &&
    office === readFileSync(join(root, `mobile-apps/lena-office/www/content/${f}.html`), "utf8"));
}
const NEEDLES = [
  ["richtext-editor", 'value="docx"', "LenaWord .docx export UI wired"],
  ["sheet", "exportXLSX()", "LenaSheet .xlsx export UI wired"],
  ["slides", 'id="btnExportPptx"', "LenaSlides .pptx export UI wired"],
];
for (const [f, needle, label] of NEEDLES)
  check(label, readFileSync(join(root, `office/${f}.html`), "utf8").includes(needle));

console.log(failures ? `\n${failures}/${checks} FAILURE(S)` : `\nAll ${checks} first-run checks passed`);
process.exit(failures ? 1 : 0);
