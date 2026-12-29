/* The app listens to a piano, through the microphone or a MIDI cable, and says the same things about both:
   when keys were struck, and whether it was the note or chord that was asked for. Used at the piano, on the Songs page
   and in Practice. The recognition itself is in listening.js.

   openEar(cfg) starts it, closeEar() stops it. cfg:
     mic           true: always the microphone, on pages where a MIDI keyboard is heard anyway
     wantAt(t)     what should be played at time t (audio clock): null, or { id, pcs, allow } for a chord, { id, note: pc } for a
                   note, { id, options: [{ pcs, allow, ... }] } when any of several chords will do
     onStrike(t)   keys were struck
     onResult(r)   { id, ok, t, m, o, missing, extra }: m the note heard, o the option. Sent once for each strike at most
     onKey(t, m)   MIDI only: every key by itself
     onLevel(t, x) how loud the strike was, in dB; only differences between strikes mean anything */
const EAR = { cfg: null, mic: null, cur: null, level: 0, trouble: '' };
const earSource = () => ['midi', 'ble'].includes(state.earSrc) ? state.earSrc : 'mic';
const earByMic = () => earSource() === 'mic';
// Clicks and accompaniment would go straight into the microphone, so there they need headphones
const mayAccompany = () => !earByMic() || !!state.headphones;
const earNow = () => { const c = ctx(); return c.currentTime - (c.outputLatency || c.baseLatency || 0); };
async function openEar(cfg) {
  EAR.cfg = cfg; EAR.cur = null; EAR.trouble = '';
  let ok = true;
  if (!earByMic() && !cfg.mic) { closeMic(); ok = await connectEar(); }
  else if (!EAR.mic) ok = await openMic();
  if (!ok && EAR.cfg === cfg) EAR.cfg = null;
  renderEar();
  return ok && EAR.cfg === cfg;
}
const connectEar = async () => earSource() === 'ble' ? connectBle() : MIDI.state === 'on' || connectMidi();
function closeEar() { EAR.cfg = null; EAR.cur = null; closeMic(); renderEar(); }
function closeMic() {
  const m = EAR.mic;
  EAR.mic = null; EAR.level = 0;
  if (!m) return;
  clearInterval(m.timer);
  if (m.stream) m.stream.getTracks().forEach(t => t.stop());
}
async function openMic() {
  const run = EAR.mic = { stream: null, timer: null };
  try {
    const c = ctx();
    run.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false } });
    if (EAR.mic !== run) { run.stream.getTracks().forEach(t => t.stop()); return false; }
    const src = c.createMediaStreamSource(run.stream), node = size => { const a = c.createAnalyser(); a.fftSize = size; a.smoothingTimeConstant = 0; src.connect(a); return a; };
    const quick = node(1024), fine = node(16384), sr = c.sampleRate, strike = strikeFinder(sr);
    const qs = new Float32Array(512), fs = new Float32Array(8192), wave = new Float32Array(1024), long = new Float32Array(4096);
    let deaf = 0;
    run.timer = setInterval(() => {
      const now = c.currentTime;
      quick.getFloatTimeDomainData(wave);
      const level = signalLevel(wave);
      EAR.level = Math.max(level, EAR.level * 0.9); drawEarLevel();
      if (!EAR.cfg) return;
      quick.getFloatFrequencyData(qs);
      const hit = strike(qs, level, now);
      if (audio.live.length && !state.headphones) { deaf = now + 0.15; EAR.cur = null; return; }     // the app itself is heard
      if (now < deaf) return;
      if (hit) { fine.getFloatFrequencyData(fs); earStrike(now - STRIKE_LAG - (c.outputLatency || 0), ownLevels(fs, sr)); }
      const cur = EAR.cur, age = cur ? now - cur.at : 0;
      if (!cur) return;
      cur.loud = Math.max(cur.loud, level);
      if (!cur.levelSent && age > 0.12) { cur.levelSent = true; if (EAR.cfg.onLevel) EAR.cfg.onLevel(cur.t, 20 * Math.log10(cur.loud + 1e-6)); if (EAR.cur !== cur) return; }
      if (cur.done || !cur.want || now < cur.next) return;
      const w = cur.want;
      if (w.note !== undefined && age < 0.33) {
        // A quick look at one note. Only a yes counts this early.
        if (age < 0.08) return;
        cur.next = now + 0.03;
        fine.getFloatTimeDomainData(long);
        const p = detectPitch(long, sr, 60, 2200), m = p ? Math.round(freqToMidi(p.freq)) : null;
        if (m !== null && m % 12 === w.note && cur.same === m) return earResult({ ok: true, m });
        cur.same = m;
        return;
      }
      if (age < 0.34) return;
      cur.next = now + 0.06;
      fine.getFloatFrequencyData(fs);
      if (w.note !== undefined) {
        const m = newNote(fs, sr, cur.before), again = m !== null && m === cur.same;
        cur.same = m;
        if (again && (m % 12 === w.note || age > 0.45)) return earResult({ ok: m % 12 === w.note, m });
      } else if (w.options) {
        const o = chordAmong(fs, sr, w.options, cur.before), again = o && o === cur.same;
        cur.same = o;
        if (again) return earResult({ ok: true, o });
      } else {
        const f = chordFit(fs, sr, w.pcs, cur.before, w.allow), again = f.ok && cur.same;
        cur.same = f.ok;
        if (!f.ok) cur.last = f;
        if (again) return earResult({ ok: true });
      }
      if (age > 1) earResult({ ok: false, ...(cur.last || {}) });
    }, 20);
    return true;
  } catch (e) {
    closeMic();
    EAR.trouble = 'The microphone is not available. Allow it in the site settings beside the address, then try again.';
    return false;
  }
}
function earStrike(t, before = null) {
  const cfg = EAR.cfg; if (!cfg) return;
  const was = EAR.cur, want = cfg.wantAt ? cfg.wantAt(t) : null;
  // Struck again while the same chord is asked for, as in an accompaniment: what sounded before that chord still counts as old
  const keep = was && was.want && want && was.want.id === want.id && was.before && want.note === undefined && !was.done;
  EAR.cur = keep ? { ...was, want } : { t, at: ctx().currentTime, want, before, same: null, next: 0, loud: 0, done: false };
  if (cfg.onStrike) cfg.onStrike(t);
}
function earResult(r) {
  const cur = EAR.cur;
  cur.done = true;
  if (EAR.cfg && EAR.cfg.onResult) EAR.cfg.onResult({ id: cur.want.id, t: cur.t, missing: [], extra: [], ...r });
}
/* A key from the MIDI cable, or from the piano drawn on the page */
const heldEnough = (pcs, w) => w.pcs.every((p, i) => pcs.has(p) || (w.pcs.length > 3 && i === 2)) && [...pcs].every(p => w.pcs.includes(p) || (w.allow || []).includes(p));
function earKey(m, held, down, vel = 80) {
  const cfg = EAR.cfg;
  if (!cfg || !down) return;
  const t = earNow();
  if (!EAR.cur || EAR.cur.at < ctx().currentTime - 0.09) {
    earStrike(t);
    if (EAR.cfg !== cfg || !EAR.cur) return;
    EAR.cur.levelSent = true;
    if (cfg.onLevel) cfg.onLevel(t, vel / 127 * 40);
  }
  if (cfg.onKey) cfg.onKey(t, m);
  const cur = EAR.cur, w = cur && cur.want;
  if (!w || cur.done || EAR.cfg !== cfg) return;
  if (w.note !== undefined) return earResult({ ok: m % 12 === w.note, m });
  cur.got = (cur.got || new Set()).add(m);
  const look = (keys = held) => {
    const pcs = new Set([...keys].map(x => x % 12));
    if (w.options) { const o = w.options.filter(x => heldEnough(pcs, x)).sort((a, b) => b.pcs.length - a.pcs.length)[0]; return o ? { ok: true, o } : null; }
    return heldEnough(pcs, w) ? { ok: true } : { ok: false, missing: w.pcs.filter(p => !pcs.has(p)), extra: [...pcs].filter(p => !w.pcs.includes(p) && !(w.allow || []).includes(p)) };
  };
  const r = look();
  if (r && r.ok && !w.options) return earResult(r);
  // Fingers do not land at the same moment, and with several chords to choose from one more note can make it another
  clearTimeout(EAR.wait);
  EAR.wait = setTimeout(() => { if (EAR.cur !== cur || cur.done || EAR.cfg !== cfg) return; const z = look() || {}; if (z.ok) earResult(z); else if (cur.got.size >= 3) earResult(look(cur.got) || { ok: false }); else cur.at = -9; }, w.options ? 90 : 350);
}
const chordWant = (c, id) => ({ id, pcs: chordPcs(c), allow: c.bass ? [pcOf(c.bass)] : [] });
// What was wrong, in words
function heardText(r) {
  const n = list => list.map(p => noteName(ROOTS[p])).join(' and ');
  if (r.m !== undefined && r.m !== null) return `That was ${noteName(ROOTS[r.m % 12])}.`;
  if (r.extra && r.extra.length && r.extra.length < 3) return `I also hear ${n(r.extra)}.`;
  if (r.missing && r.missing.length && r.missing.length < 3) return `I miss ${n(r.missing)}.`;
  return 'Not that chord.';
}

/* ---------- Choosing how to listen ---------- */
const earBar = () => `<div class="ear"><div class="seg" role="group" aria-label="How the app hears you"><button data-ear="mic">Microphone</button><button data-ear="midi">MIDI cable</button><button data-ear="ble">Bluetooth MIDI</button></div>
  <label class="check ear-phones"><input type="checkbox" data-headphones> I use headphones</label><div class="ear-level" aria-hidden="true"><i></i></div><p class="hint" data-earstate aria-live="polite"></p></div>`;
function earText() {
  if (EAR.trouble) return EAR.trouble;
  if (!earByMic()) return earSource() === 'ble' ? bleText() : midiText();
  return state.headphones ? 'With headphones you also hear the click and the accompaniment.' : 'Put the phone or computer near the piano, and avoid the pedal. The app is quiet while you play, so it hears only you.';
}
function renderEar() {
  $$('.ear').forEach(el => {
    setEarPressed(el);
    el.querySelector('.ear-phones').hidden = !earByMic();
    el.querySelector('[data-headphones]').checked = !!state.headphones;
    el.querySelector('.ear-level').hidden = !EAR.mic;
    el.querySelector('[data-earstate]').textContent = earText();
  });
}
const setEarPressed = el => $$('[data-ear]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.ear === earSource()));
function drawEarLevel() { $$('.ear-level i').forEach(i => { i.style.width = `${Math.max(0, Math.min(100, (20 * Math.log10(EAR.level + 1e-6) + 60) * 2)).toFixed(0)}%`; }); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ear]');
  if (!b) return;
  stopAll(); closeEar();
  state.earSrc = b.dataset.ear; EAR.trouble = ''; save();
  if (!earByMic()) connectEar();
  renderEar();
});
document.addEventListener('change', e => { if (e.target.matches('[data-headphones]')) { state.headphones = e.target.checked; save(); renderEar(); } });
window.addEventListener('pagehide', closeMic);
