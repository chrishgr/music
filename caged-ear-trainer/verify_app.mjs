// Verifies what makes the page installable and usable without a network: sw.js, manifest.webmanifest and the icons.
// Run with:  node verify_app.mjs
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = f => readFileSync(new URL('./' + f, import.meta.url));
const lists = new Function('self', `${read('sw.js')}\n return { PAGE, SOUNDS };`)({ addEventListener() {} });
const files = readdirSync(new URL('./static', import.meta.url), { recursive: true, withFileTypes: true }).filter(d => d.isFile())
  .map(d => `${d.parentPath}/${d.name}`.replaceAll('\\\\', '/').replace(/^.*?\/static\//, 'static/')).filter(f => !f.endsWith('.txt'));
assert.deepEqual([...lists.PAGE, ...lists.SOUNDS].filter(f => f.startsWith('static/')).sort(), files.sort(), 'sw.js must list every file in static/');
const html = String(read('index.html'));
for (const [, f] of html.matchAll(/(?:src|href)="((?:static\/|manifest)[^"]+)"/g)) assert.ok(lists.PAGE.includes(f), `${f} is linked from the page but not saved`);
const m = JSON.parse(read('manifest.webmanifest'));
for (const i of m.icons) { const png = read(i.src); assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src); }
assert.ok(m.icons.some(i => i.purpose === 'maskable') && m.icons.some(i => i.sizes === '192x192' && !i.purpose) && m.display === 'standalone');
console.log(`App checks passed (${files.length} files saved for use without a network)`);
