// Type-error gate: fails if any editor's tsc error count rises above
// office/type-baseline.json. Warnings-as-errors (Jeff, 29 Dec 2026):
// every editor is gated --strict at 0, and this script refuses a
// baseline that is not strict:true / strictErrors:0 for every editor,
// so the ratchet cannot silently reopen.
// TypeScript is pinned: an unpinned npx fetch would make counts (and
// emit) depend on the day the check runs.
import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const office = dirname(fileURLToPath(import.meta.url));
const baseline = JSON.parse(readFileSync(join(office, 'type-baseline.json'), 'utf8'));
const TSC = 'typescript@' + baseline.typescript;
function countErrors(name, strict) {
  const srcs = readdirSync(join(office, 'src'))
    .filter(f => f.startsWith(name + '.') && f.endsWith('.ts') && !f.endsWith('.d.ts')).sort();
  let out = '';
  try {
    execFileSync('npx', ['-y', '-p', TSC, 'tsc', '--ignoreConfig', '--noEmit',
      '--target', 'ES2020', '--module', 'preserve', '--lib', 'ES2020,DOM,DOM.Iterable',
      '--strict', String(strict), '--skipLibCheck',
      join(office, 'src', 'globals.d.ts'), ...srcs.map(f => join(office, 'src', f))],
      {stdio: 'pipe'});
  } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
  return (out.match(/error TS/g) || []).length;
}
let failed = false;
for (const [name, base] of Object.entries(baseline.editors)) {
  const n = countErrors(name, false);
  const s = countErrors(name, true);
  const okN = n <= base.errors, okS = s <= base.strictErrors;
  if (!base.strict || base.strictErrors !== 0) {
    console.log(name, 'baseline is not strict-gated at 0: FAIL');
    failed = true;
  }
  console.log(name, 'errors', n, '/', base.errors, okN ? 'ok' : 'FAIL',
    '| strict', s, '/', base.strictErrors, okS ? 'ok' : 'FAIL',
    base.strict ? '(strict-gated)' : '');
  if (!okN || !okS) failed = true;
}
process.exit(failed ? 1 : 0);
