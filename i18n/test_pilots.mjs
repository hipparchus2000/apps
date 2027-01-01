#!/usr/bin/env node
/* Headless proof for the shared-pack pilots (Hangman + Notes).
 *
 * Usage: node i18n/test_pilots.mjs [evidence-dir]
 * Needs playwright-core: set PLAYWRIGHT_CORE=/path/to/playwright-core or
 * have it resolvable from this repo. Chromium: set CHROMIUM=/path/to/chrome
 * or the Playwright cache under ~/.cache/ms-playwright is searched.
 * Serves the repo root over http itself; also tests file://, a blocked
 * pack, and a lone copied file with no loader.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.PILOT_ROOT || path.dirname(here);
const evidence = process.argv[2] ||
  path.join(os.homedir(), 'workspace/apps-testing/packs-evidence-20270101');
fs.mkdirSync(evidence, { recursive: true });

const require = createRequire(import.meta.url);
let pw = null;
for (const candidate of [process.env.PLAYWRIGHT_CORE, 'playwright-core',
                         '/tmp/i18n1/node_modules/playwright-core']) {
  if (!candidate) continue;
  try { pw = require(candidate); break; } catch { /* try next */ }
}
if (!pw) { console.error('playwright-core not found; set PLAYWRIGHT_CORE'); process.exit(2); }

function findChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  for (const dir of fs.existsSync(cache) ? fs.readdirSync(cache).sort().reverse() : []) {
    for (const rel of ['chrome-linux64/chrome',
                       'chrome-headless-shell-linux64/chrome-headless-shell']) {
      const p = path.join(cache, dir, rel);
      if (fs.existsSync(p)) return p;
    }
  }
  return undefined;
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript',
               '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(repo, urlPath);
  if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

let failures = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) failures++;
}

const browser = await pw.chromium.launch({ executablePath: findChromium() });
async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 800 } });
  const page = await ctx.newPage();
  page.consoleMsgs = [];
  page.on('console', m => page.consoleMsgs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', e => page.consoleMsgs.push('pageerror: ' + e.message));
  return page;
}
const shot = (page, name) => page.screenshot({ path: path.join(evidence, name) });
const h1 = page => page.textContent('h1');
async function pickLang(page, code) {
  await page.click('#lenaosLangDock .lenaos-lang');
  await page.click(`.lenaos-lang-chip[data-lang="${code}"]`);
}
async function waitLang(page, code) {
  await page.waitForFunction(c =>
    window.lenaosI18n && window.lenaosI18n.language === c, code, { timeout: 5000 });
}

// --- Hangman over http: dock, stamp, switch es/de/zh, persistence, ?lang ---
{
  const page = await newPage();
  await page.goto(`${base}/games/bsd-games/hangman.html`);
  await page.waitForSelector('#lenaosLangDock');
  check('hangman en: dock + h1', (await h1(page)) === 'Hangman');
  const hangmanStamp = await page.getAttribute('[data-app-version]',
                                                'data-app-version');
  check('hangman en: version stamp matches data-app-version',
        (await page.textContent('[data-app-version]')) ===
          'v' + hangmanStamp, hangmanStamp);
  await shot(page, 'hangman-en.png');

  await pickLang(page, 'es');
  await waitLang(page, 'es');
  check('hangman es via dock', (await h1(page)) === 'Ahorcado', await h1(page));
  check('hangman es: html lang/dir',
        await page.evaluate(() => document.documentElement.lang + '/' +
                                  document.documentElement.dir) === 'es/ltr');
  await shot(page, 'hangman-es.png');

  await page.reload();
  await page.waitForSelector('#lenaosLangDock');
  await waitLang(page, 'es');
  check('hangman es persists across reload', (await h1(page)) === 'Ahorcado');

  await page.goto(`${base}/games/bsd-games/hangman.html?lang=de`);
  await waitLang(page, 'de');
  check('hangman ?lang=de overrides stored es',
        (await h1(page)) === 'Galgenmännchen', await h1(page));
  await shot(page, 'hangman-de.png');

  await page.goto(`${base}/games/bsd-games/hangman.html?lang=zh`);
  await waitLang(page, 'zh');
  check('hangman ?lang=zh', (await h1(page)) === '猜词游戏', await h1(page));
  await shot(page, 'hangman-zh.png');

  await pickLang(page, 'en');
  await waitLang(page, 'en');
  check('hangman back to en restores English', (await h1(page)) === 'Hangman');
  check('hangman http: no page errors',
        !page.consoleMsgs.some(m => m.startsWith('pageerror')),
        page.consoleMsgs.join(' | '));
  await page.context().close();
}

// --- Notes over http: es/de/zh + user content is never translated ---
{
  const page = await newPage();
  await page.goto(`${base}/apps/notes.html?lang=es`);
  await waitLang(page, 'es');
  check('notes es: New note button',
        (await page.textContent('#btn-new')) === 'Nueva nota',
        await page.textContent('#btn-new'));
  const notesStamp = await page.getAttribute('[data-app-version]',
                                             'data-app-version');
  check('notes es: stamp matches data-app-version',
        (await page.textContent('[data-app-version]')) === 'v' + notesStamp,
        notesStamp);
  check('notes es: empty-state translated',
        (await page.textContent('#note-list')).includes('Aún no hay notas'),
        (await page.textContent('#note-list')).trim());
  await shot(page, 'notes-es.png');

  await page.click('#btn-new');
  await page.fill('#note-title', 'Settings');
  await page.waitForTimeout(300);
  const listText = await page.textContent('#note-list');
  check('notes es: user note title not translated (data-i18n-skip)',
        listText.includes('Settings') && !listText.includes('Ajustes'), listText.trim());

  await page.goto(`${base}/apps/notes.html?lang=de`);
  await waitLang(page, 'de');
  check('notes de: New note button',
        (await page.textContent('#btn-new')) === 'Neue Notiz',
        await page.textContent('#btn-new'));
  await shot(page, 'notes-de.png');

  await page.goto(`${base}/apps/notes.html?lang=zh`);
  await waitLang(page, 'zh');
  check('notes zh: New note button',
        (await page.textContent('#btn-new')) === '新建笔记',
        await page.textContent('#btn-new'));
  await shot(page, 'notes-zh.png');
  check('notes http: no page errors',
        !page.consoleMsgs.some(m => m.startsWith('pageerror')),
        page.consoleMsgs.join(' | '));
  await page.context().close();
}

// --- Arabic (RTL) + all 30 languages in the dock ---
{
  const page = await newPage();
  await page.goto(`${base}/apps/notes.html?lang=ar`);
  await waitLang(page, 'ar');
  check('notes ar: html lang/dir rtl',
        await page.evaluate(() => document.documentElement.lang + '/' +
                                  document.documentElement.dir) === 'ar/rtl');
  check('notes ar: New note button translated',
        (await page.textContent('#btn-new')) === 'ملاحظة جديدة',
        await page.textContent('#btn-new'));
  const chips = await page.$$eval('.lenaos-lang-chip',
    els => els.map(e => e.getAttribute('data-lang')));
  check('dock offers Auto + 30 languages', chips.length === 31,
        chips.join(','));
  await shot(page, 'notes-ar.png');
  await page.goto(`${base}/apps/notes.html?lang=he`);
  await waitLang(page, 'he');
  check('notes he: html lang/dir rtl',
        await page.evaluate(() => document.documentElement.lang + '/' +
                                  document.documentElement.dir) === 'he/rtl');
  check('notes he: no page errors',
        !page.consoleMsgs.some(m => m.startsWith('pageerror')),
        page.consoleMsgs.join(' | '));
  await page.context().close();
}

// --- file:// with the i18n/ folder alongside: pack loads via script tag ---
{
  const page = await newPage();
  await page.goto('file://' + path.join(repo, 'games/bsd-games/hangman.html') + '?lang=es');
  await waitLang(page, 'es');
  check('hangman file:// es pack loads', (await h1(page)) === 'Ahorcado', await h1(page));
  await shot(page, 'hangman-file-es.png');
  await page.context().close();
}

// --- file:// lone copy, no loader: embedded English, labelled warning, UI works ---
{
  const lone = fs.mkdtempSync(path.join(os.tmpdir(), 'lenaos-lone-'));
  fs.copyFileSync(path.join(repo, 'games/bsd-games/hangman.html'),
                  path.join(lone, 'hangman.html'));
  const page = await newPage();
  await page.goto('file://' + path.join(lone, 'hangman.html') + '?lang=es');
  await page.waitForTimeout(500);
  check('lone file: English UI intact', (await h1(page)) === 'Hangman');
  check('lone file: labelled console warning',
        page.consoleMsgs.some(m => m.includes('[lenaos-i18n] loader failed')),
        page.consoleMsgs.join(' | '));
  await page.click('#new');
  check('lone file: game still plays',
        (await page.textContent('#m')) === 'Guess a letter.');
  await shot(page, 'hangman-lone-file-en.png');
  await page.context().close();
}

// --- http pack blocked: English fallback + warning, then retry succeeds ---
{
  const page = await newPage();
  await page.route('**/i18n/packs/es.js', route => route.abort());
  await page.goto(`${base}/apps/notes.html?lang=es`);
  await page.waitForSelector('#lenaosLangDock');
  await page.waitForTimeout(700);
  check('blocked pack: English fallback UI',
        (await page.textContent('#btn-new')) === 'New note',
        await page.textContent('#btn-new'));
  check('blocked pack: html lang stays en',
        await page.evaluate(() => document.documentElement.lang) === 'en');
  check('blocked pack: labelled console warning',
        page.consoleMsgs.some(m => m.includes('[lenaos-i18n] language pack "es" failed')),
        page.consoleMsgs.join(' | '));
  await shot(page, 'notes-pack-blocked-en-fallback.png');
  await page.unroute('**/i18n/packs/es.js');
  await pickLang(page, 'de');
  await waitLang(page, 'de');
  check('blocked pack: switching to de afterwards works',
        (await page.textContent('#btn-new')) === 'Neue Notiz');
  await page.context().close();
}

await browser.close();
server.close();
console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS');
process.exit(failures ? 1 : 0);
