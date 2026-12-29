// LenaOffice TypeScript build (roadmap step 3, Jeff 29 Dec 2026).
// Source: office/src/<editor>.<n>.ts + office/templates/<editor>.template.html
// TypeScript pinned (7.1.2) so emit is deterministic across days.
// Output: single-file HTML, byte-identical copies in office/, apps/,
// mobile-apps/lena-office/www/content/. Usage: node office/build.mjs [--check]
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync, readdirSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const office = join(root, 'office');
const editors = ['base','calc','draw','math','richtext-editor','sheet','slides'];
const check = process.argv.includes('--check');
const out = mkdtempSync(join(tmpdir(), 'lenaoffice-ts-'));
const md5 = s => createHash('md5').update(s).digest('hex');
let failed = false;

for (const name of editors) {
  const srcs = readdirSync(join(office,'src'))
    .filter(f => f.startsWith(name+'.') && f.endsWith('.ts') && !f.endsWith('.d.ts'))
    .sort();
  try {
    execFileSync('npx', ['-y','-p','typescript@7.1.2','tsc','--target','ES2020','--module','preserve',
      '--lib','ES2020,DOM,DOM.Iterable','--noImplicitAny','false','--strict','false',
      '--skipLibCheck','--ignoreConfig','--outDir',out, join(office,'src','globals.d.ts'),
      ...srcs.map(f => join(office,'src',f))], {stdio:'pipe'});
  } catch (e) { /* type errors are ratcheted separately; emit still happens */ }
  let html = readFileSync(join(office,'templates',name+'.template.html'),'utf8');
  for (const f of srcs) {
    const js = readFileSync(join(out, f.replace(/\.ts$/,'.js')),'utf8');
    html = html.replace(`/*__TS:${f}__*/`, () => js.replace(/\n$/,''));
  }
  if (html.includes('__TS:')) { console.error(name+': unfilled placeholder'); failed = true; continue; }
  const targets = [join(office,name+'.html'), join(root,'apps',name+'.html'),
    join(root,'mobile-apps','lena-office','www','content',name+'.html')];
  for (const t of targets) {
    if (!existsSync(t)) continue;
    if (check) {
      if (readFileSync(t,'utf8') !== html) { console.error('STALE '+t); failed = true; }
    } else writeFileSync(t, html);
  }
  console.log(name, md5(html), html.length, 'bytes');
}
process.exit(failed ? 1 : 0);
