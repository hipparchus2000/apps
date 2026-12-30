// Playwright test: LenaOffice dropdown menus (grouped rarer toolbar features).
// Usage: node tests/lenaoffice-dropdowns.mjs
// Per editor: menus exist with items, head opens (aria-expanded true), second
// menu closes first and resets aria, outside click / Escape / toggle close
// and reset aria, grouped buttons visible when open, no page errors.
import http from 'http'; import fs from 'fs'; import path from 'path';
let chromium;
try { ({ chromium } = await import('playwright-core')); }
catch { ({ chromium } = await import(process.env.HOME + '/workspace/playwright-apps/node_modules/playwright-core/index.mjs')); }
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const EDITORS = ['richtext-editor', 'sheet', 'slides', 'draw', 'base', 'math'];
let checks = 0, failures = 0;
const ok = (cond, msg) => { checks++; if (!cond) { failures++; console.log('FAIL -', msg); } else console.log('ok -', msg); };
for (const ed of EDITORS) {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.goto(`${base}/office/${ed}.html`, { waitUntil: 'load' });
  await page.waitForTimeout(300);
  const heads = page.locator('.lo-menu > button');
  const n = await heads.count();
  ok(n >= 2, `${ed}: ${n} dropdown menus`);
  const groups = await page.evaluate(() =>
    [...document.querySelectorAll('.lo-menu')].map(m => ({
      name: m.querySelector('button').textContent.trim(),
      items: m.querySelectorAll('.lo-panel button').length,
      expanded: m.querySelector('button').getAttribute('aria-expanded'),
    })));
  ok(groups.every(g => g.items >= 1), `${ed}: every menu has items (${groups.map(g => g.name + ':' + g.items).join(' ')})`);
  ok(groups.every(g => g.expanded === 'false'), `${ed}: aria-expanded false initially`);
  await heads.nth(0).click();
  ok(await page.locator('.lo-panel.open').count() === 1, `${ed}: first menu opens`);
  ok(await heads.nth(0).getAttribute('aria-expanded') === 'true', `${ed}: aria-expanded true when open`);
  ok(await page.locator('.lo-panel.open button').first().isVisible(), `${ed}: grouped button visible when open`);
  await heads.nth(1).click();
  ok(await page.locator('.lo-panel.open').count() === 1, `${ed}: only one panel open at a time`);
  ok(await heads.nth(0).getAttribute('aria-expanded') === 'false', `${ed}: first aria reset when second opens`);
  ok(await heads.nth(1).getAttribute('aria-expanded') === 'true', `${ed}: second aria true`);
  await page.mouse.click(700, 900);
  ok(await page.locator('.lo-panel.open').count() === 0, `${ed}: outside click closes`);
  ok(await heads.nth(1).getAttribute('aria-expanded') === 'false', `${ed}: aria reset after outside click`);
  await heads.nth(0).click();
  await page.keyboard.press('Escape');
  ok(await page.locator('.lo-panel.open').count() === 0, `${ed}: Escape closes`);
  ok(await heads.nth(0).getAttribute('aria-expanded') === 'false', `${ed}: aria reset after Escape`);
  await heads.nth(0).click(); await heads.nth(0).click();
  ok(await page.locator('.lo-panel.open').count() === 0, `${ed}: head toggle closes`);
  ok(errors.length === 0, `${ed}: no page errors (${errors.join('; ')})`);
  await page.close();
}
await browser.close(); server.close();
console.log(failures ? `FAIL ${failures}/${checks}` : `PASS ${checks} checks`);
process.exit(failures ? 1 : 0);
