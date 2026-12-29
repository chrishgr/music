/* Hum a tune: record the voice, see it as notes, put right what was heard wrong, get a key and chords, and open it as a song.
   Everything happens in this browser. The recording itself is never saved; the notes are, until a new tune is hummed. */
const HU = Object.assign({ notes: null, key: null, bpm: 90, beats: 4, half: false, bars: [], songId: null, title: '' }, (() => {
  const s = saved.hum, t = s && cleanTune(s);
  return t ? { notes: t.notes, key: t.key, bpm: Math.max(40, Math.min(200, +s.bpm || 90)), beats: [2, 3, 4, 6].includes(+s.beats) ? +s.beats : 4, half: !!s.half, own: s.own && typeof s.own === 'object' ? s.own : {} } : {};
})(), { state: 'idle', rec: null, keys: [], pick: -1, chord: null, past: [], playing: false, trouble: '', part: 0 });
HU.own = HU.own || {};                    // chords the user has chosen: { 'bar:place': 'Am' }
SAVERS.hum = () => HU.notes ? { notes: HU.notes, key: HU.key, bpm: HU.bpm, beats: HU.beats, half: HU.half, own: HU.own } : null;
const HUM_MAX = 60;                       // seconds
const humBox = () => $('huBox');

/* ================= RECORDING ================= */
const HUM_WORKLET = 'registerProcessor("hum-recorder", class extends AudioWorkletProcessor { process(i) { if (i[0][0]) this.port.postMessage(i[0][0].slice()); return true; } });';
async function startHum() {
  stopAll();
  const run = HU.rec = { stream: null, timer: null, parts: [], n: 0, line: [], sr: 0 };
  HU.trouble = '';
  try {
    const c = ctx();
    run.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false } });
    if (HU.rec !== run) return run.stream.getTracks().forEach(t => t.stop());
    const url = URL.createObjectURL(new Blob([HUM_WORKLET], { type: 'text/javascript' }));
    if (!audio.humWorklet) { await c.audioWorklet.addModule(url); audio.humWorklet = true; }
    URL.revokeObjectURL(url);
    if (HU.rec !== run) return run.stream.getTracks().forEach(t => t.stop());
    run.sr = c.sampleRate;
    run.src = c.createMediaStreamSource(run.stream); run.node = new AudioWorkletNode(c, 'hum-recorder', { numberOfOutputs: 1 });
    run.node.port.onmessage = e => { if (HU.rec !== run) return; run.parts.push(e.data); run.n += e.data.length; if (run.n > HUM_MAX * run.sr) stopHum(); };
    run.src.connect(run.node); run.node.connect(c.destination);                       // it sends out silence, but must be connected to run
    const an = c.createAnalyser(), wave = new Float32Array(4096); an.fftSize = 4096; run.src.connect(an);
    run.timer = setInterval(() => {
      an.getFloatTimeDomainData(wave);
      const v = signalLevel(wave), p = v > 0.003 ? detectPitch(wave, run.sr, 65, 1400) : null;
      run.line.push(p && p.clarity > HUM.clear ? freqToMidi(p.freq) : null); if (run.line.length > 120) run.line.shift();
      drawHumLine(run, v);
    }, 60);
    HU.state = 'rec';
  } catch (e) {
    closeHum();
    HU.trouble = 'The microphone is not available. Allow it in the browser, or choose a recording from your files.';
    HU.state = 'idle';
  }
  renderHum();
}
function closeHum() {
  const r = HU.rec;
  HU.rec = null;
  if (!r) return;
  clearInterval(r.timer);
  if (r.stream) r.stream.getTracks().forEach(t => t.stop());
  if (r.src) r.src.disconnect();
  if (r.node) { r.node.port.onmessage = null; r.node.disconnect(); }
}
function stopHum() {
  const r = HU.rec;
  if (!r || HU.state !== 'rec') return;
  const x = new Float32Array(r.n);
  let at = 0;
  r.parts.forEach(p => { x.set(p, at); at += p.length; });
  closeHum();
  readHum(x, r.sr);
}
function drawHumLine(run, v) {
  const el = $('huLine');
  if (!el) return;
  const now = run.line[run.line.length - 1], sung = run.line.filter(p => p !== null), mid = sung.length ? median(sung) : 57, y = p => 60 - Math.max(-11, Math.min(11, p - mid)) * 5;
  el.innerHTML = run.line.map((p, i) => p === null ? '' : `<circle cx="${(600 - (run.line.length - 1 - i) * 5).toFixed(0)}" cy="${y(p).toFixed(1)}" r="3.4"/>`).join('');
  $('huNow').textContent = now === null ? '' : noteName(ROOTS[mod(Math.round(now), 12)]);
  $('huTime').textContent = `${Math.floor(run.n / run.sr)} of ${HUM_MAX} seconds`;
  $('huLevel').style.width = Math.min(100, Math.round(Math.sqrt(v) * 200)) + '%';
}
async function humFile(file) {
  stopAll();
  HU.trouble = '';
  try {
    const b = await ctx().decodeAudioData(await file.arrayBuffer());
    readHum(b.getChannelData(0).slice(0, HUM_MAX * b.sampleRate), b.sampleRate);
  } catch (e) { HU.trouble = 'This file could not be read as sound.'; HU.state = 'idle'; renderHum(); }
}

/* ================= FROM SOUND TO NOTES ================= */
const breathe = () => new Promise(r => setTimeout(r, 0));
async function readHum(x, sr) {
  const job = HU.job = {};
  HU.state = 'work'; HU.part = 0;
  renderHum();
  await breathe();
  const d = humDownsample(x, sr), n = humFrameCount(d), frames = [];
  for (let i = 0; i < n; i += 100) {
    frames.push(...humFrames(d, i, Math.min(n, i + 100)));
    if ($('huPart')) $('huPart').value = i / n;
    await breathe();
    if (HU.job !== job) return;
  }
  const heard = humNotes(frames);
  if (heard.length < 3) {
    HU.trouble = heard.length ? 'Only a note or two came through. Hum a little longer, and closer to the microphone.' : 'No tune was heard. Hum closer to the microphone, and check that the right one is chosen in the browser.';
    HU.state = 'idle';
    return renderHum();
  }
  const r = humRhythm(heard), lift = humLift(r.notes);
  HU.sound = { x, sr };
  Object.assign(HU, { notes: r.notes.map(k => ({ ...k, m: k.m + lift })), lift, bpm: r.bpm, beats: r.beats, state: 'idle', pick: -1, chord: null, past: [], own: {}, songId: null, title: '', half: false });
  HU.keys = humKeys(HU.notes); HU.key = { root: HU.keys[0].root, mode: HU.keys[0].mode };
  save(); renderHum();
  $('huResult').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
// The chords the app suggests, with those the user has chosen in their place
function humFit() {
  const bars = humChords(HU.notes, HU.key, HU.beats, HU.half ? 2 : 1);
  bars.forEach((b, i) => b.chords.forEach((c, j) => { const own = HU.own[i + ':' + j], p = own && parseChord(own); if (p) b.chords[j] = p; }));
  return HU.bars = bars;
}

/* ================= THE PAGE ================= */
const HUM_BUTTONS = [['down', 'Lower'], ['up', 'Higher'], ['shorter', 'Shorter'], ['longer', 'Longer'], ['split', 'Split in two'], ['join', 'Join with next'], ['add', 'Add after'], ['remove', 'Remove']];
function humRecorder() {
  if (HU.state === 'rec') return `<div class="hum-stage live"><p class="hum-now"><b id="huNow"></b><span id="huTime">0 of ${HUM_MAX} seconds</span></p>
      <svg class="hum-line" viewBox="0 0 610 120" preserveAspectRatio="none" aria-hidden="true"><g id="huLine"></g></svg><div class="hum-level" aria-hidden="true"><i id="huLevel"></i></div>
      <button class="primary big" id="huStop">Stop and see the notes</button></div>`;
  if (HU.state === 'work') return '<div class="hum-stage"><p>Finding the notes…</p><progress id="huPart" max="1" value="0" aria-label="Finding the notes"></progress></div>';
  return `<div class="hum-stage"><button class="primary big" id="huStart">${HU.notes ? 'Hum a new tune' : 'Start humming'}</button>
      <p>Sing “da da da” rather than one long hum, so each note has a clear start. A steady beat helps, and it does not matter which key you are in.</p>
      <label class="hum-file">or <span>choose a recording</span><input type="file" id="huFile" accept="audio/*"></label>
      ${HU.trouble ? `<p class="hum-trouble" role="alert">${HU.trouble}</p>` : ''}</div>`;
}
function humResult() {
  const bars = humFit(), keys = HU.keys.length ? HU.keys : (HU.keys = humKeys(HU.notes)), same = k => k.root === HU.key.root && k.mode === HU.key.mode;
  const list = keys.slice(0, 5).concat(keys.slice(0, 5).some(same) ? [] : [HU.key]);
  return `<section id="huResult" class="hum-result">
    <div class="controls">
      <div class="field"><label class="lbl" for="huKey">Key</label><select id="huKey">${list.map(k => `<option value="${k.root} ${k.mode}"${same(k) ? ' selected' : ''}>${keyText(k)}${same(keys[0]) && k === keys[0] ? ', most likely' : ''}</option>`).join('')}</select></div>
      <div class="field"><label class="lbl" for="huBeats">Beats in a bar</label><select id="huBeats">${[2, 3, 4, 6].map(n => `<option${n === HU.beats ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="field"><label class="lbl" for="huHalf">Chords</label><select id="huHalf"><option value="1">One in each bar</option><option value="2"${HU.half ? ' selected' : ''}>Two in each bar</option></select></div>
      <div class="field"><label class="lbl" for="huBpm">Tempo <output id="huBpmOut">${HU.bpm}</output></label><input type="range" id="huBpm" min="40" max="200" value="${HU.bpm}"></div>
    </div>
    <div class="btns"><button class="primary" id="huPlay" data-play="chords">Play with chords</button><button class="ghost" data-play="tune">Play the tune</button>${HU.sound ? '<button class="ghost" data-play="voice">Hear my humming</button>' : ''}<button class="ghost" data-stop>Stop</button></div>
    <div id="huStaff" class="tune-wrap"></div>
    <div id="huTools"></div>
    <details class="hum-more"><summary>Bar lines or note lengths look wrong</summary><div class="btns"><button class="ghost" data-shift="-1">Bar lines one beat later</button><button class="ghost" data-shift="1">Bar lines one beat earlier</button><button class="ghost" data-scale="2">All notes twice as long</button><button class="ghost" data-scale="0.5">All notes half as long</button></div></details>
    <form class="hum-save" id="huSave" autocomplete="off"><div class="field"><label class="lbl" for="huTitle">Name of the tune</label><input id="huTitle" maxlength="80" value="${esc(HU.title)}" placeholder="My tune"></div><button class="primary" type="submit">${HU.songId ? 'Save the song' : 'Open as a song'}</button></form>
    <p class="hint">On the Songs page you see what each chord does, play the song with your tune on top, and learn it by heart.</p>
  </section>`;
}
function humTools() {
  const undo = HU.past.length ? '<button class="ghost" id="huUndo">Undo</button>' : '';
  if (HU.chord) {
    const [b, i] = HU.chord.split(':').map(Number), at = HU.bars[b] && HU.bars[b].chords[i];
    if (at) return `<div class="hum-tools"><p><b>${symbolOf(at)}</b> in bar ${b + 1} is ${roman(at, HU.key)}. Others that can go here, best first:</p><div class="btns">${HU.bars[b].choices[i].map(c => `<button class="ghost" data-swap="${esc(plainSymbol(c))}" aria-pressed="${sameChord(c, at)}">${symbolOf(c)} <small>${roman(c, HU.key)}</small></button>`).join('')}${undo}</div></div>`;
  }
  const n = HU.notes[HU.pick];
  if (!n) return `<div class="hum-tools"><p>Tap a note to change it, or a chord to try another.${HU.lift ? ` The notes are written ${Math.abs(HU.lift) === 12 ? 'an octave' : `${Math.abs(HU.lift) / 12} octaves`} ${HU.lift > 0 ? 'higher' : 'lower'} than you hummed, to fit the staff.` : ''}</p>${undo ? `<div class="btns">${undo}</div>` : ''}</div>`;
  const s = humSpell(n.m, HU.key), off = { shorter: n.d < 2, split: n.d < 2, join: HU.pick === HU.notes.length - 1, remove: HU.notes.length < 2 };
  return `<div class="hum-tools"><p><b>${s.name}</b>, ${lengthText(n.d)}</p><div class="btns">${HUM_BUTTONS.map(([v, t]) => `<button class="ghost" data-edit="${v}"${off[v] ? ' disabled' : ''}>${t}</button>`).join('')}${undo}</div></div>`;
}
const chordMarks = (bars, beats, on = null) => bars.flatMap((b, i) => b.chords.map((c, j) => ({ b: i, i: j, at: chordStart(j, b.chords.length, beats), text: symbolOf(c), on: on === i + ':' + j })));
function drawHum() {
  const box = $('huStaff');
  if (!box) return;
  const f = document.activeElement && box.contains(document.activeElement) ? document.activeElement : null, back = f && (f.dataset.n !== undefined ? 'n' : 'c');
  humFit();
  box.innerHTML = tuneSvg(HU.notes, HU.key, HU.beats, { width: Math.max(280, box.clientWidth), chords: chordMarks(HU.bars, HU.beats, HU.chord), pick: HU.pick, edit: true });
  $('huTools').innerHTML = humTools();
  if (back) { const el = box.querySelector(back === 'n' ? `[data-n="${HU.pick}"][tabindex]` : `[data-chord-at="${HU.chord}"]`); if (el) el.focus({ preventScroll: true }); }
}
function renderHum() {
  humBox().innerHTML = `<p><a class="more" href="#/songs/all">All songs</a></p>
    <div class="ex-intro"><div><h2>Hum a tune</h2><p class="lede">Hum a melody and get it as notes, with a key and chords that fit. It all happens on this device, and nothing is sent anywhere.</p></div></div>
    ${humRecorder()}${HU.notes && HU.state === 'idle' ? humResult() : ''}`;
  drawHum();
}
// Remember how things were, so Undo can go back
function humChange(fn) {
  stopAll();
  HU.past.push(JSON.stringify([HU.notes, HU.own, HU.beats, HU.pick])); if (HU.past.length > 60) HU.past.shift();
  fn(); save(); drawHum();
}
function humEdit(what) {
  const i = HU.pick;
  if (!HU.notes[i]) return;
  humChange(() => { HU.notes = HUM_EDITS[what](HU.notes, i); if (what === 'add') HU.pick = i + 1; if (what === 'remove') HU.pick = Math.min(i, HU.notes.length - 1); });
  if (['up', 'down', 'add'].includes(what)) play(HU.notes[HU.pick].m);
}
function humPick(i) { HU.pick = i; HU.chord = null; drawHum(); if (HU.notes[i]) play(HU.notes[i].m); }
function playHum(what) {
  stopAll();
  if (what === 'voice') {
    const c = ctx(), b = c.createBuffer(1, HU.sound.x.length, HU.sound.sr);
    b.getChannelData(0).set(HU.sound.x);
    const top = HU.sound.x.reduce((a, v) => Math.max(a, Math.abs(v)), 0.01);
    return startBuffer({ buf: b, rate: 1 }, c.currentTime + 0.03, Math.min(12, 0.7 / top));
  }
  const evs = tuneEvents(HU.notes, HU.bpm, what === 'chords' ? HU.bars : null, HU.beats);
  playEvents(evs, { onEvent: i => { if (evs[i].k !== undefined) lightTune($('huStaff'), evs[i].k); } });
}
function lightTune(box, k) {
  if (!box) return;
  $$('.tn.now', box).forEach(x => x.classList.remove('now'));
  $$(`.tn[data-n="${k}"]`, box).forEach(x => x.classList.add('now'));
}
function saveHum() {
  const d = songStore.data, old = HU.songId && d.songs.find(s => s.id === HU.songId), id = old ? old.id : newSongId();
  const chart = humChart(HU.bars);
  // Parts and names written into the chart on the Songs page stay when the chords have not been changed here
  const song = { title: HU.title.trim().slice(0, 80) || 'My tune', chart: old && chart === HU.asOpened ? old.chart : chart, bpm: HU.bpm, beats: HU.beats, tune: { notes: HU.notes, key: HU.key } };
  if (old) Object.assign(old, song); else d.songs.unshift({ id, ...song });
  d.prefs[id] = { key: `${HU.key.root} ${HU.key.mode}` };
  HU.songId = id;
  songStore.write(); SG.tab = 'understand'; SG.pick = null;
  go('songs', id);
}
// From the Songs page, to change the notes of a tune that was saved
function openHum(song) {
  const t = cleanTune(song.tune);
  if (!t) return;
  Object.assign(HU, { notes: t.notes, key: t.key, bpm: song.bpm || 90, beats: song.beats || 4, songId: song.id, title: song.title, state: 'idle', pick: -1, chord: null, past: [], keys: humKeys(t.notes), own: {}, sound: null, lift: 0, trouble: '' });
  // The chords of the song stay as they are
  const bars = parseChart(song.chart).sections.flatMap(s => s.bars);
  HU.half = bars.some(b => b.length > 1);
  bars.forEach((b, i) => { HU.own[i + ':0'] = plainSymbol(b[0]); if (HU.half) HU.own[i + ':1'] = plainSymbol(b[b.length - 1]); });
  humFit(); HU.asOpened = humChart(HU.bars);
  save(); go('hum');
}
PAGES.hum = {
  title: 'Hum a tune',
  init() {
    const box = humBox();
    STOP_HOOKS.push(() => $$('.tn.now').forEach(x => x.classList.remove('now')));
    const press = e => {
      const n = e.target.closest('[data-n]'), c = e.target.closest('[data-chord-at]');
      if (c) { HU.chord = c.dataset.chordAt; HU.pick = -1; drawHum(); const [b, i] = HU.chord.split(':').map(Number); stopAll(); playEvents(chordSound([HU.bars[b].chords[i]], 1.4)); return true; }
      if (n) { stopAll(); humPick(+n.dataset.n); return true; }
      return false;
    };
    box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return void press(e);
      if (b.id === 'huStart') return void startHum();
      if (b.id === 'huStop') return stopHum();
      if (b.dataset.play) return playHum(b.dataset.play);
      if (b.dataset.edit) return humEdit(b.dataset.edit);
      if (b.dataset.shift) return humChange(() => { HU.notes = humShift(HU.notes, HU.beats, +b.dataset.shift); HU.own = {}; });
      if (b.dataset.scale) return humChange(() => { HU.notes = humScale(HU.notes, HU.beats, +b.dataset.scale); HU.own = {}; });
      if (b.dataset.swap) { humChange(() => { HU.own = { ...HU.own, [HU.chord]: b.dataset.swap }; }); return void playEvents(chordSound([parseChord(b.dataset.swap)], 1.4)); }
      if (b.id === 'huUndo') { stopAll(); const [notes, own, beats, pick] = JSON.parse(HU.past.pop()); Object.assign(HU, { notes, own, beats, pick }); if ($('huBeats')) $('huBeats').value = beats; save(); drawHum(); }
    });
    box.addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key) && press(e)) e.preventDefault(); });
    box.addEventListener('submit', e => { e.preventDefault(); saveHum(); });
    box.addEventListener('input', e => {
      if (e.target.id === 'huTitle') HU.title = e.target.value;
      if (e.target.id === 'huBpm') { HU.bpm = +e.target.value; $('huBpmOut').textContent = HU.bpm; save(); }
    });
    box.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'huFile' && t.files[0]) return void humFile(t.files[0]);
      if (t.id === 'huKey') { stopAll(); const [root, mode] = t.value.split(' '); HU.key = { root, mode }; HU.own = {}; HU.chord = null; }
      else if (t.id === 'huHalf') { stopAll(); HU.half = t.value === '2'; HU.own = {}; HU.chord = null; }
      else if (t.id === 'huBeats') return humChange(() => { HU.beats = +t.value; HU.notes = humShift(HU.notes, HU.beats, 0); HU.own = {}; HU.chord = null; });
      else return;
      save(); drawHum();
    });
    let wide = 0;
    window.addEventListener('resize', () => { if (current && current.page === 'hum' && innerWidth !== wide) { wide = innerWidth; drawHum(); } });
    window.addEventListener('pagehide', closeHum);
  },
  render() { renderHum(); },
  leave() { closeHum(); HU.job = null; HU.state = 'idle'; HU.pick = -1; HU.chord = null; },
  keys(e, sub, onBtn) {
    if (!HU.notes || HU.state !== 'idle') return;
    const n = HU.notes.length, k = { ArrowUp: 'up', ArrowDown: 'down', '+': 'longer', '-': 'shorter', Delete: 'remove', Backspace: 'remove' }[e.key];
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); stopAll(); humPick(HU.pick < 0 ? 0 : Math.max(0, Math.min(n - 1, HU.pick + (e.key === 'ArrowRight' ? 1 : -1)))); }
    else if (k && HU.pick >= 0) { e.preventDefault(); humEdit(k); }
    else if (e.key === ' ' && !onBtn) { e.preventDefault(); if (audio.live.length) stopAll(); else playHum('chords'); }
  }
};
