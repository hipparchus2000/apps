#!/usr/bin/env node
// LenaOffice OOXML regression gate (Jeff, 29 Dec 2026, tests-first roadmap step 2).
// One command: node mobile-apps/scripts/check-ooxml-gate.mjs [--quick]
// Runs every OOXML + first-run suite; exit non-zero if any fails.
// Fixtures are generated deterministically by each suite (seeded), so this
// gate survives the TypeScript migration (roadmap step 3): point the suites
// at the single-file output and the same checks must pass.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes('--quick');
const suites = [
  'check-office-ooxml.mjs',
  'check-word-docx2.mjs',
  'check-sheet-xlsx2.mjs',
  'check-slides-pptx.mjs',
  'check-office-first-run.mjs',
  'check-ooxml-matrix.mjs',
  'check-ooxml-fuzz.mjs',
  'check-ooxml-proof-gaps.mjs',
  ...(quick ? [] : ['check-ooxml-corpus.mjs']),
];
let failed = 0;
for (const s of suites) {
  const args = [join(here, s)];
  if (quick && s.includes('fuzz')) args.push('--quick');
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
  const ok = r.status === 0;
  console.log(`GATE ${ok ? 'PASS' : 'FAIL'} ${s} (${((Date.now()-t0)/1000).toFixed(1)}s)`);
  if (!ok) failed++;
}
console.log(failed ? `GATE FAILED: ${failed} suite(s)` : `GATE ALL ${suites.length} SUITES PASS${quick ? ' (quick: corpus skipped)' : ''}`);
process.exit(failed ? 1 : 0);
