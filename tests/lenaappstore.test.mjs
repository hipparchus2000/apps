// LenaAppStore pilot tests: catalogue integrity + container hooks.
// Run: node tests/lenaappstore.test.mjs
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert';

const root = new URL('..', import.meta.url).pathname;
const cat = JSON.parse(readFileSync(root + 'store/lenaappstore-catalog.json', 'utf8'));
const html = readFileSync(root + 'store/LenaAppStore.html', 'utf8');

assert(cat.apps.length >= 150, 'catalogue from apps DB, got ' + cat.apps.length);
const ids = new Set(cat.apps.map(a => a.id));
assert.strictEqual(ids.size, cat.apps.length, 'unique ids');
let pinned = 0;
for (const a of cat.apps) {
  assert(a.name && a.path && a.version, 'fields ' + a.name);
  const f = root + a.path;
  if (a.sha256) {
    assert(existsSync(f), 'file exists ' + a.path);
    const h = createHash('sha256').update(readFileSync(f)).digest('hex');
    assert.strictEqual(h, a.sha256, 'pin matches file ' + a.name);
    pinned++;
  }
}
assert(pinned >= 150, 'hash-pinned apps ' + pinned);
// favourites migration key, house style, core actions
for (const s of ['lena-play-favourites', 'v1.01', 'Report bug',
  'Choose Local AppStore folder', 'Install my favourites',
  'Check for updates', 'showDirectoryPicker', 'indexedDB',
  'crypto.subtle', 'aria-live', 'i18n/loader.js',
  'LenaAppStore.manifest.json', 'LenaAppStore-sw.js'])
  assert(html.includes(s), 'container contains ' + s);
assert(existsSync(root + 'store/LenaAppStore.manifest.json'));
assert(existsSync(root + 'store/LenaAppStore-sw.js'));
console.log(`LenaAppStore tests PASS: ${cat.apps.length} catalogue apps, ${pinned} hash-pinned`);
