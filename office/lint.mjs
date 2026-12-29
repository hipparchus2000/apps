// Lint gate for office/src (Biome, pinned). Why Biome and not
// typescript-eslint: typescript-eslint 8.79 hard-fails on TypeScript
// 7.1 ("typescript-eslint does not support TS 7.0"), and running a
// second, older compiler side-by-side just for lint invites version
// skew. Biome parses TS syntax itself; type-aware checks are tsc's
// job (check-types.mjs). Config (biome.json) mirrors the repo ESLint
// policy of 14 Dec 2026: correctness only, no formatting, deliberate
// idioms (empty catch, == null, bitwise in zip code, var in classic
// scripts) not flagged. Errors fail; warnings are ratcheted below.
import {execFileSync} from 'node:child_process';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const office = dirname(fileURLToPath(import.meta.url));
// Warning ratchet 29 Dec 2026: 220 unused-variable + 41 unused-parameter
// (mostly HTML onclick handlers and catch bindings, verified by hand),
// 5 noLoopFunc (let/const closures, safe), 4 useArraySortCompare
// (string keys), 1 noPrototypeBuiltins (already the safe .call form).
const WARNING_BASELINE = 271;
let out = '';
try {
  out = execFileSync('npx', ['-y', '@biomejs/biome@2.6.12', 'lint',
    '--max-diagnostics=1000', '--reporter=json', 'src'],
    {cwd: office, stdio: 'pipe'}).toString();
} catch (e) { out = String(e.stdout || ''); }
const diags = JSON.parse(out).diagnostics || [];
const errors = diags.filter(d => d.severity === 'error');
const warnings = diags.filter(d => d.severity === 'warning');
for (const d of errors) console.log('ERROR', d.category, d.location?.path, d.message);
console.log('lint errors', errors.length, '| warnings', warnings.length,
  '/', WARNING_BASELINE, warnings.length <= WARNING_BASELINE ? 'ok' : 'FAIL');
process.exit(errors.length || warnings.length > WARNING_BASELINE ? 1 : 0);
