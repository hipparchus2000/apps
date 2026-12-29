// Lint gate for office/src (Biome, pinned). Why Biome and not
// typescript-eslint: typescript-eslint 8.79 hard-fails on TypeScript
// 7.1 ("typescript-eslint does not support TS 7.0"), and running a
// second, older compiler side-by-side just for lint invites version
// skew. Biome parses TS syntax itself; type-aware checks are tsc's
// job (check-types.mjs). Config (biome.json) mirrors the repo ESLint
// policy of 14 Dec 2026: correctness only, no formatting, deliberate
// idioms (empty catch, == null, bitwise in zip code, var in classic
// scripts) not flagged. Every enabled rule is an error: warnings-as-
// errors (Jeff, 29 Dec 2026), no warning tier remains.
import {execFileSync} from 'node:child_process';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const office = dirname(fileURLToPath(import.meta.url));
// Warnings-as-errors (Jeff, 29 Dec 2026): the ratchet reached zero
// (271 -> 0 across the warn-a/b/c streams: unused catch bindings
// dropped, unused parameters renamed, template onclick handlers
// explicitly registered on window, sort comparators and parseInt
// radix fixed), so the baseline is 0 and every Biome rule that used
// to warn is now "error" in biome.json. Any new warning fails here
// as an error; the baseline stays as a belt-and-braces zero.
const WARNING_BASELINE = 0;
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
