/* A MIDI keyboard, such as a digital piano on a USB cable. The notes light up on the drawn piano, and a page that
   wants them has onMidi(note, held, down): held is the set of keys that are down. The piano makes its own sound, so
   nothing is played here unless "Play MIDI notes through the app" is on.
   Works in Chrome, Edge, Opera and Firefox. Safari, and every browser on iPhone and iPad, has no MIDI.
   A piano or adapter with Bluetooth MIDI can also be reached directly, without pairing it in the system first (BLE below).
   That needs Web Bluetooth: Chrome, Edge or Opera, not Firefox and not iPhone. */
const MIDI = { access: null, inputs: [], held: new Set(), vel: 80, state: 'off' };   // state: off, asking, on, denied, missing
const midiSupported = () => typeof navigator !== 'undefined' && !!navigator.requestMIDIAccess;
function midiText() {
  if (MIDI.state === 'on') return MIDI.inputs.length ? `Connected: ${MIDI.inputs.join(', ')}` : 'No keyboard found yet. Plug in the USB cable and turn the piano on. It is found by itself.';
  if (MIDI.state === 'asking') return 'Waiting for your permission in the browser…';
  if (MIDI.state === 'denied') return 'The browser blocked MIDI. Allow it in the site settings beside the address, then try again.';
  if (MIDI.state === 'missing') return 'This browser has no MIDI. Use Chrome, Edge or Firefox on a computer, or Chrome on Android.';
  return 'Not connected.';
}
function midiChanged() { MIDI.held.clear(); renderMidi(); renderEar(); }
function midiMessage(e) {
  const [status, note, vel = 0] = e.data, kind = status & 0xf0;
  if (kind !== 0x90 && kind !== 0x80) return;   // clock, active sensing, pedal and so on
  const down = kind === 0x90 && vel > 0;
  if (down) MIDI.vel = vel;
  if (down) MIDI.held.add(note); else MIDI.held.delete(note);
  const page = currentPageEl();
  if (page) $$(`svg.keys [data-m="${note}"]`, page).forEach(k => k.classList.toggle('lit', down));
  if (down && state.midiSound) play(note, 0, 'piano', null, 0.35 + vel / 160);
  const P = current && PAGES[current.page];
  if (P && P.onMidi) P.onMidi(note, MIDI.held, down, current.sub);
}
function bindMidi() {
  MIDI.inputs = [];
  for (const input of MIDI.access.inputs.values()) {
    input.onmidimessage = midiMessage;
    if (input.state === 'connected') MIDI.inputs.push(input.name || 'MIDI keyboard');
  }
}
async function connectMidi() {
  if (!midiSupported()) { MIDI.state = 'missing'; midiChanged(); return false; }
  MIDI.state = 'asking'; midiChanged();
  try {
    MIDI.access = await navigator.requestMIDIAccess({ sysex: false });
    MIDI.state = 'on'; state.midiOn = true; save();
    MIDI.access.onstatechange = () => { bindMidi(); midiChanged(); };
    bindMidi();
  } catch (e) { MIDI.state = 'denied'; }
  midiChanged();
  return MIDI.state === 'on';
}
/* ---------- Bluetooth MIDI ---------- */
const BLE = { state: 'off', name: '', device: null };   // state: off, asking, on, none, failed, missing
const BLE_MIDI = '03b80e5a-ede8-4b33-a751-6ce34ec4c700', BLE_NOTES = '7772e5db-3868-4112-a1a9-f2669d106bf3';
const bleText = () => ({
  off: 'Not connected. Turn on Bluetooth MIDI on the piano or its adapter, then connect.', asking: 'Choose the piano in the list from the browser…',
  on: `Connected: ${BLE.name}`, none: 'No piano was chosen. Many digital pianos have Bluetooth for sound only, and need an adapter for MIDI.',
  failed: 'Could not connect. Check that the piano is on and not connected to another app, then try again.', missing: 'This browser cannot use Bluetooth MIDI. Use Chrome or Edge on a computer or Android, with Bluetooth on.'
})[BLE.state];
async function connectBle() {
  if (BLE.state === 'on') return true;
  const set = s => { BLE.state = s; midiChanged(); return s === 'on'; };
  if (!navigator.bluetooth || !navigator.bluetooth.requestDevice) return set('missing');
  set('asking');
  let device;
  try { device = await navigator.bluetooth.requestDevice({ filters: [{ services: [BLE_MIDI] }] }); }
  catch (e) { return set(e.name === 'NotFoundError' ? 'none' : 'failed'); }
  try {
    const c = await (await (await device.gatt.connect()).getPrimaryService(BLE_MIDI)).getCharacteristic(BLE_NOTES);
    c.addEventListener('characteristicvaluechanged', e => { const v = e.target.value; bleMidi(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)).forEach(data => midiMessage({ data })); });
    await c.startNotifications();
    device.addEventListener('gattserverdisconnected', () => { if (BLE.device === device) { BLE.device = null; set('off'); } }, { once: true });
    BLE.device = device; BLE.name = device.name || 'MIDI keyboard';
    return set('on');
  } catch (e) { if (device.gatt.connected) device.gatt.disconnect(); return set('failed'); }
}
// Permission given on an earlier visit: connect without asking
async function resumeMidi() {
  if (!midiSupported() || !navigator.permissions || !state.midiOn) return;
  try { if ((await navigator.permissions.query({ name: 'midi' })).state === 'granted') await connectMidi(); } catch (e) { /* this browser cannot tell */ }
}
