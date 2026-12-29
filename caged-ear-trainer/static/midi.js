/* A MIDI keyboard, such as a digital piano on a USB cable. The notes light up on the drawn piano, and a page that
   wants them has onMidi(note, held, down): held is the set of keys that are down. The piano makes its own sound, so
   nothing is played here unless "Play MIDI notes through the app" is on.
   Works in Chrome, Edge, Opera and Firefox. Safari, and every browser on iPhone and iPad, has no MIDI. */
const MIDI = { access: null, inputs: [], held: new Set(), state: 'off' };   // state: off, asking, on, denied, missing
const midiSupported = () => typeof navigator !== 'undefined' && !!navigator.requestMIDIAccess;
function midiText() {
  if (MIDI.state === 'on') return MIDI.inputs.length ? `Connected: ${MIDI.inputs.join(', ')}` : 'No keyboard found yet. Plug in the USB cable and turn the piano on. It is found by itself.';
  if (MIDI.state === 'asking') return 'Waiting for your permission in the browser…';
  if (MIDI.state === 'denied') return 'The browser blocked MIDI. Allow it in the site settings beside the address, then try again.';
  if (MIDI.state === 'missing') return 'This browser has no MIDI. Use Chrome, Edge or Firefox on a computer, or Chrome on Android.';
  return 'Not connected.';
}
function midiChanged() { MIDI.held.clear(); renderMidi(); }
function midiMessage(e) {
  const [status, note, vel] = e.data, kind = status & 0xf0;
  if (kind !== 0x90 && kind !== 0x80) return;   // clock, active sensing, pedal and so on
  const down = kind === 0x90 && vel > 0;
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
// Permission given on an earlier visit: connect without asking
async function resumeMidi() {
  if (!midiSupported() || !navigator.permissions || !state.midiOn) return;
  try { if ((await navigator.permissions.query({ name: 'midi' })).state === 'granted') await connectMidi(); } catch (e) { /* this browser cannot tell */ }
}
