// Playwright test: LenaSheet Insert Chart (bar/line/pie, live redraw, delete).
// Usage: node tests/lenasheet-chart.mjs   (needs playwright-core; falls back
// to ~/workspace/playwright-apps/node_modules, chromium in ~/.cache/ms-playwright)
import http from 'http'; import fs from 'fs'; import path from 'path';
let chromium;
try { ({ chromium } = await import('playwright-core')); }
catch { ({ chromium } = await import(process.env.HOME + '/workspace/playwright-apps/node_modules/playwright-core/lib/server/registry/index.js').catch(() => import(process.env.HOME + '/workspace/playwright-apps/node_modules/playwright-core/index.mjs'))); }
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
const page = await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
const errors = [], dialogs = [];
page.on('pageerror', e => errors.push('pageerror: ' + e));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('dialog', async d => { dialogs.push(d.message()); await d.dismiss(); });
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) throw new Error('FAIL: ' + msg); console.log('ok -', msg); };
const cell = (r, c) => page.locator(`td[data-row="${r}"][data-col="${c}"]`);
async function setCell(r, c, value) {
  await cell(r, c).click();
  await page.keyboard.press('F2'); // mouse double-click no longer edits; F2/Enter/typing does
  const input = page.locator('input.cell-input');
  await input.fill(String(value));
  await input.press('Enter');
  await page.waitForTimeout(60);
}
const canvasStats = i => page.evaluate(idx => {
  const cv = document.querySelectorAll('#chartsArea .chart-container canvas')[idx];
  if (!cv) return null;
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let nonWhite = 0, hash = 0;
  for (let p = 0; p < d.length; p += 16) {
    if (d[p] < 245 || d[p + 1] < 245 || d[p + 2] < 245) nonWhite++;
    hash = (hash * 31 + d[p] + d[p + 1] * 3 + d[p + 2] * 7) >>> 0;
  }
  return { w: cv.width, h: cv.height, nonWhite, hash };
}, i);
try {
  await page.goto(`${base}/LenaOffice/LenaSheet.html`, { waitUntil: 'load' });
  await page.waitForURL(/office\/sheet\.html/);
  await page.waitForSelector('td[data-row="0"][data-col="0"]');
  ok(true, 'LenaSheet loads (redirects to office/sheet.html)');
  const rows = [['Jan', 10], ['Feb', 25], ['Mar', 15], ['Apr', 40]];
  for (let r = 0; r < rows.length; r++) { await setCell(r, 0, rows[r][0]); await setCell(r, 1, rows[r][1]); }
  ok((await cell(3, 1).innerText()).trim() === '40', 'data entered A1:B4');
  // select A1:B4 like a user, then Insert Chart
  await cell(0, 0).click();
  await cell(3, 1).click({ modifiers: ['Shift'] });
  for (const type of ['bar', 'line', 'pie']) {
    await page.getByRole('button', { name: /^Insert ▾$/ }).click();
    await page.getByRole('button', { name: /Insert Chart/ }).click();
    await page.waitForSelector('#chartModal', { state: 'visible' });
    const range = await page.inputValue('#chartRange');
    ok(range === 'A1:B4', `${type}: modal prefilled range from selection (${range})`);
    await page.selectOption('#chartType', type);
    await page.fill('#chartTitle', 'Sales ' + type);
    await page.getByRole('button', { name: 'Create Chart' }).click();
    await page.waitForTimeout(150);
    const n = await page.locator('#chartsArea .chart-container').count();
    ok(n === ['bar', 'line', 'pie'].indexOf(type) + 1, `${type}: chart container inserted (count=${n})`);
    ok(!(await page.locator('#chartModal').isVisible()), `${type}: modal closed after create`);
    const stats = await canvasStats(n - 1);
    ok(stats && stats.nonWhite > 200, `${type}: canvas actually drawn (non-white samples=${stats?.nonWhite})`);
    const title = await page.locator('#chartsArea .chart-container h3').nth(n - 1).innerText();
    ok(title === 'Sales ' + type, `${type}: title rendered`);
    const bb = await page.locator('#chartsArea .chart-container').nth(n - 1).boundingBox();
    ok(bb && bb.y < 1000 && bb.y + bb.height > 0, `${type}: scrolled into view (y=${Math.round(bb?.y)})`);
  }
  // live redraw: change B2, bar chart pixels must change
  const before = await canvasStats(0);
  await setCell(1, 1, 90);
  await page.waitForTimeout(200);
  const after = await canvasStats(0);
  ok(after.hash !== before.hash, 'chart redraws live when data changes');
  await page.locator('#chartsArea .chart-container').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: process.env.HOME + '/workspace/your_files/lenasheet-chart.png', fullPage: false });
  // delete first chart
  await page.locator('#chartsArea .chart-container .chart-delete').first().click();
  await page.waitForTimeout(100);
  ok(await page.locator('#chartsArea .chart-container').count() === 2, 'delete chart works');
  ok(dialogs.length === 0, 'no alert dialogs (' + dialogs.join(';') + ')');
  ok(errors.length === 0, 'no page/console errors (' + errors.join('; ') + ')');
  console.log(`PASS ${checks} checks`);
} finally {
  await browser.close(); server.close();
}
