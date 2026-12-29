// Type-error ratchet: fails if any editor's tsc error count rises above
// office/type-baseline.json. Lower the baseline as typing improves.
import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const office = dirname(fileURLToPath(import.meta.url));
const baseline = JSON.parse(readFileSync(join(office,'type-baseline.json'),'utf8'));
let failed = false, total = 0;
for (const name of ['base','calc','draw','math','richtext-editor','sheet','slides']) {
  const srcs = readdirSync(join(office,'src')).filter(f => f.startsWith(name+'.') && f.endsWith('.ts') && !f.endsWith('.d.ts')).sort();
  let out = '';
  try { execFileSync('npx',['-y','-p','typescript','tsc','--ignoreConfig','--noEmit','--target','ES2020','--module','preserve','--lib','ES2020,DOM,DOM.Iterable','--noImplicitAny','false','--strict','false','--skipLibCheck',join(office,'src','globals.d.ts'),...srcs.map(f=>join(office,'src',f))],{stdio:'pipe'}); }
  catch (e) { out = String(e.stdout||'') + String(e.stderr||''); }
  const n = (out.match(/error TS/g) || []).length;
  total += n;
  console.log(name, n, 'baseline', baseline[name], n > baseline[name] ? 'FAIL' : 'ok');
  if (n > baseline[name]) failed = true;
}
console.log('total', total, 'baseline', baseline.total);
process.exit(failed ? 1 : 0);
