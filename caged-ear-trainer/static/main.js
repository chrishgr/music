/* The settings behind the button at the top: main instrument, sound, note names, MIDI keyboard and profile */
const MAIN_HINT = {
  guitar: 'The neck is drawn large, and practice starts on the guitar.',
  piano: 'The piano is drawn large, chords get piano voicings, and practice starts on the keys. The pages that are only about the guitar are left out.'
};
function renderMidi() {
  $('midiState').textContent = !['off', 'missing'].includes(BLE.state) ? bleText() : midiText();
  $('bleBtn').hidden = !navigator.bluetooth || BLE.state === 'on';
  $('midiBtn').hidden = MIDI.state === 'on' || MIDI.state === 'missing';
  $('midiSound').checked = state.midiSound;
}
function openSettings(open) {
  $('settings').hidden = !open;
  $('setBtn').setAttribute('aria-expanded', String(open));
  if (open) $('mainInst').querySelector('button').focus({ preventScroll: true });
}
function initSettings() {
  const showMain = () => { setPressed($('mainInst'), state.mainInst); $('mainInstHint').textContent = MAIN_HINT[state.mainInst]; };
  showMain();
  if (!midiSupported()) MIDI.state = 'missing';
  renderMidi();
  $('setBtn').onclick = () => openSettings($('settings').hidden);
  document.addEventListener('pointerdown', e => { if (!$('settings').hidden && !e.target.closest('#settings, #setBtn')) openSettings(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('settings').hidden) { openSettings(false); $('setBtn').focus(); } });
  $('midiBtn').onclick = connectMidi; $('bleBtn').onclick = connectBle;
  // The keys typed after a note name for ♯ and ♭
  const accHint = bad => { $('accState').textContent = bad || `Type F${state.keySharp} for F♯ and D${state.keyFlat} for D♭. # always gives ♯.`; };
  [['keySharp', false], ['keyFlat', true]].forEach(([id, flat]) => {
    const el = $(id), other = flat ? 'keySharp' : 'keyFlat';
    el.value = state[id];
    el.onfocus = () => el.select();
    el.oninput = () => {
      const k = el.value.toLowerCase();
      if (!k) return;
      if (k === state[other]) return accHint('That key is used for the other sign.');
      if (!accidentalKey(k, flat)) return accHint('That key is already used for notes, numbers or shortcuts. Choose another.');
      state[id] = k; save(); accHint(); rerender();
      if ($('prKeys') && R.on && R.q) renderRun();
    };
    el.onblur = () => { el.value = state[id]; accHint(); };
  });
  accHint();
  $('midiSound').onchange = e => { state.midiSound = e.target.checked; save(); };
  onButton($('mainInst'), b => {
    if (state.mainInst === b.dataset.v) return;
    stopAll();
    state.mainInst = b.dataset.v;
    save(); applyMode(); showMain(); route();
  });
}

/* Start-up and the controls that every page shares: sound, note names, root, labels, Stop,
   clicks on a neck or a piano, and the keyboard. */
function initGlobals() {
  applyMode();
  initSettings();
  setPressed($('inst'), state.inst);
  setPressed($('nota'), state.notation);
  onButton($('inst'), b => {
    state.inst = b.dataset.v;
    setPressed($('inst'), state.inst);
    save();
    loadSamples(state.inst);
    if (!CLOCK.running && !mic.stream && !JAM.stream) play(60, 0, state.inst);
  });
  onButton($('nota'), b => {
    state.notation = naming.system = b.dataset.v;
    setPressed($('nota'), state.notation); save(); rerender();
  });
  document.addEventListener('click', e => {
    // Root, shared by Scales, Chords and CAGED. A page can ask to play something once it has redrawn.
    const root = e.target.closest('[data-roots] button');
    if (root) {
      state.root = root.dataset.v; save(); stopAll();
      const P = PAGES[current.page], after = P.onRoot ? P.onRoot(current.sub) : null;
      rerender();
      if (typeof after === 'function') after();
      return;
    }
    const lab = e.target.closest('[data-labels] button');
    if (lab) { state.labels = lab.dataset.v; save(); rerender(); return; }
    if (e.target.closest('[data-stop]')) { stopAll(); return; }
    // A note on a neck uses the selected sound, lights up on the piano, and counts as a mark in the practice tasks
    const cell = e.target.closest('svg.neck [data-k]');
    if (cell) {
      play(+cell.dataset.m, 0, state.inst, cell.dataset.k);
      const P = PAGES[current.page];
      if (P.onNeck) P.onNeck(cell.dataset.k, +cell.dataset.m, current.sub);
      return;
    }
    // A piano key plays as piano and lights up every place on the neck with the same pitch
    const key = e.target.closest('svg.keys [data-m]');
    if (key) {
      play(+key.dataset.m, 0, 'piano', '*');
      const P = PAGES[current.page];
      if (P.onKey) P.onKey(+key.dataset.m, current.sub);
    }
  });
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || !current) return;
    const tag = document.activeElement.tagName;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
    const P = PAGES[current.page];
    if (P.keys) P.keys(e, current.sub, tag === 'BUTTON');   // Enter on a focused button presses the button
  });
  window.addEventListener('hashchange', route);
}

Object.values(PAGES).forEach(p => { if (p.init) p.init(); });
initGlobals();
route();
initBackend();
resumeMidi();
loadSamples(state.inst);
if (state.inst !== 'piano') loadSamples('piano');   // the drawn piano always sounds as a piano

/* ================= INSTALLED ON A PHONE OR COMPUTER ================= */
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
let installEvent = null;   // the browser says when the app can be installed, and Settings then offers it
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('f-install').hidden = false; });
window.addEventListener('appinstalled', () => { installEvent = null; $('f-install').hidden = true; });
$('installBtn').onclick = async () => {
  if (!installEvent) return;
  const e = installEvent;
  installEvent = null; $('f-install').hidden = true;   // the browser allows the question once
  await e.prompt();
};
// An installed app asks the browser not to clear the practice log when space runs low
if (matchMedia('(display-mode: standalone)').matches && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
