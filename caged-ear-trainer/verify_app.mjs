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

// Sound on an iPhone: heard on silent, a working microphone, and back after a call. Runs the real code from ui.js with a stand-in browser.
const ui = String(read('static/ui.js')), part = ui.slice(ui.indexOf('const audio = {'), ui.indexOf('/* Recorded notes for the piano'));
const taps = {}, node = () => ({ gain: {}, connect() {} });
class FakeContext { state = 'suspended'; resume() { this.state = 'running'; return Promise.resolve(); } createGain = node; createDynamicsCompressor = node; }
const nav = { audioSession: { type: 'auto' }, mediaDevices: {} };
const S = new Function('window', 'navigator', 'document', `${part}\n return { audio, ctx, openMicStream, closeMicStream };`)(
  { AudioContext: FakeContext }, nav, { addEventListener: (ev, fn) => { taps[ev] = fn; } });
S.ctx();
assert.equal(nav.audioSession.type, 'playback', 'sound must be heard when an iPhone is on silent');
const track = { addEventListener(ev, fn) { this[ev] = fn; }, stop() {} }, stream = { getTracks: () => [track] };
nav.mediaDevices.getUserMedia = async () => { assert.equal(nav.audioSession.type, 'auto', 'the microphone does not open with playback'); return stream; };
await S.openMicStream({});
assert.equal(nav.audioSession.type, 'auto');
S.closeMicStream(stream);
assert.equal(nav.audioSession.type, 'playback');
await S.openMicStream({}); track.ended();
assert.equal(nav.audioSession.type, 'playback', 'a microphone that is taken away gives the sound back');
nav.mediaDevices.getUserMedia = async () => { throw new Error('refused'); };
await assert.rejects(S.openMicStream({}));
assert.equal(nav.audioSession.type, 'playback', 'a refused microphone gives the sound back');
S.audio.ctx.state = 'interrupted'; taps.touchend();
assert.equal(S.audio.ctx.state, 'running', 'the next tap after a call or a locked screen brings the sound back');
for (const f of files.filter(f => f.endsWith('.js') && f !== 'static/ui.js')) assert.ok(!/getUserMedia\(|getTracks\(/.test(read(f)), `${f} must use openMicStream and closeMicStream`);
console.log(`App checks passed (${files.length} files saved for use without a network)`);
