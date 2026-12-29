/* Practice: every exercise in exercises.js, one page for choosing and one for a round. A round is ten questions of one
   exercise (#/practice/interval), or today's session of four short blocks (#/practice/today). What each question
   looks like and which one comes next is decided in exercises.js; this file shows it, plays it and takes the answer. */

/* ================= WHAT IS REMEMBERED =================
   How well each item sits (newMemory in exercises.js) and today's session, for each profile in this browser. */
const PM = { key: null, data: null };
const memoryKey = () => 'fretboard-practice-' + (API.profile ? (API.local ? 'l' : 's') + API.profile : '0');
function practiceData() {
  const key = memoryKey();
  if (PM.key === key) return PM.data;
  let d = null;
  try { d = JSON.parse(localStorage.getItem(key)); } catch (e) { /* damaged: start again */ }
  const first = !d;
  d = d && typeof d === 'object' ? d : {};
  d.mem = { ...newMemory(), ...(d.mem || {}) };
  d.own = d.own || {};       // the user's own choice of items for an exercise
  d.songs = d.songs || {};   // when each song should be repeated, see songs.js
  d.day = d.day || null;
  d.piano = cleanPiano(d.piano);   // best results and chord changes, see piano.js
  if (first) oldEarStats(d);
  PM.key = key; PM.data = d;
  return d;
}
function savePractice() { try { localStorage.setItem(PM.key, JSON.stringify(PM.data)); } catch (e) { /* storage is optional */ } }
// The statistics of the old Ear training page become the starting point for Intervals and Chord types
function oldEarStats(d) {
  const st = saved.ear && saved.ear.stats || {}, t = Date.now();
  for (const [k, v] of Object.entries(st)) {
    if (!v || !(v.t > 0)) continue;
    const [kind, id] = k.split(':'), ex = kind === 'iv' ? 'interval' : 'chord';
    if (ex === 'interval' ? earInterval(id) : CHORD_FEEL[id]) d.mem.items[`${ex}:${id}`] = { n: v.t, ok: Math.min(v.r, v.t), m: +(v.r / v.t).toFixed(3), last: t };
  }
}
SAVERS.ear = () => saved.ear || undefined;   // left as it was
const mem = () => practiceData().mem;
const todayKey = () => isoDay(new Date());
// Today's plan is made once a day, so it does not change while it is being done
function todayPlan() {
  const d = practiceData();
  if (!d.day || d.day.date !== todayKey() || d.day.inst !== state.mainInst || !d.day.plan.every(b => practiceById(b.ex))) {
    d.day = { date: todayKey(), inst: state.mainInst, plan: dayPlan(d.mem, state.mainInst, Date.now()), done: 0 };
    savePractice();
  }
  return d.day;
}

/* ================= THE LIST ================= */
const LEVEL_WORDS = ['not started', 'started', 'on the way', 'passed'];
const levelDots = (ex) => `<span class="lv" role="img" aria-label="${ex.levels.filter((_, i) => levelState(mem(), ex.id, i) === 3).length} of ${ex.levels.length} levels passed">${ex.levels.map((l, i) => `<i class="s${levelState(mem(), ex.id, i)}"></i>`).join('')}</span>`;
// Exercises with their own pages, listed with the ones here
const ELSEWHERE = {
  guitar: [{ href: '#/caged/practice', name: 'CAGED shapes', text: 'Build a CAGED shape on the neck, or name the one you see.' }, { href: '#/triads/practice', name: 'Triads', text: 'Small three-note chords in every inversion, also with a capo.' }],
  piano: [{ href: '#/piano/comp', name: 'Accompaniment patterns', text: 'Turn chords into a song with both hands. The app hears whether you are in time.' }, { href: '#/piano/changes', name: 'Chord changes', text: 'Time the changes that slow you down, and practise them with a tempo that climbs.' }, { href: '#/piano/games', name: 'Piano games', text: 'Seven games you play on your own piano, through the microphone or a cable.' }],
  ear: [{ href: '#/tuner/hit', name: 'Hit the note', text: 'Sing or play a note and hold it in tune. Needs a microphone.' }]
};
function renderPracticeList() {
  const inst = state.mainInst, order = inst === 'piano' ? ['ear', 'song', 'piano', 'guitar', 'theory'] : ['ear', 'song', 'guitar', 'piano', 'theory'];
  $('prList').innerHTML = `
    <div class="page-head"><h2>Practice</h2><p class="lede">Rounds of ten questions. What you miss comes back more often, and the next level opens itself when you get 85% right.</p></div>
    ${order.map(id => {
      const A = AREAS.find(a => a.id === id);
      const more = id === 'guitar' && pianoMode() ? [] : ELSEWHERE[id] || [];
      return `<section class="area"><div class="area-head"><h3>${A.name}</h3><p>${A.text}</p></div><div class="ex-grid">
        ${PRACTICE.filter(x => x.area === id).map(x => `<a class="ex" href="#/practice/${x.id}"><b>${x.name}</b><span>${x.text}</span>${levelDots(x)}</a>`).join('')}
        ${more.map(x => `<a class="ex" href="${x.href}"><b>${x.name}</b><span>${x.text}</span></a>`).join('')}
      </div></section>`;
    }).join('')}`;
}

/* ================= CHOOSING A LEVEL ================= */
const OWN_ITEMS = {
  degrees: () => DEGREE_NAMES.map(id => [id, ivFmt(id)]), intervals: () => EAR_INTERVALS.map(x => [x.id, x.name]),
  chords: () => Object.keys(CHORD_FEEL).map(id => [id, chordById(id).name]), scales: () => Object.keys(SCALE_FEEL).map(id => [id, SCALES.find(s => s.id === id).name])
};
const OWN_START = { degrees: ['1', '3', '5'], intervals: ['3', '4', '5'], chords: ['maj', 'min', '7'], scales: ['major', 'minor'] };
const DIRECTIONS = [['up', 'Up'], ['down', 'Down'], ['harmonic', 'Together'], ['mixed', 'Mixed']];
const ownOf = ex => { const E = practiceById(ex), o = practiceData().own[ex]; return { dir: 'up', mode: 'major', pool: [...OWN_START[E.custom]], ...(o || {}) }; };
function renderExercise(id) {
  const x = practiceById(id), m = mem(), now = currentLevel(m, id), mix = x.custom ? mostMixed(m, id) : null;
  const itemName = v => (OWN_ITEMS[x.custom]().find(([k]) => k === v) || [v, v])[1];
  const own = x.custom ? ownOf(id) : null;
  $('prList').innerHTML = `
    <p><a class="more" href="#/practice/all">All exercises</a></p>
    <div class="ex-intro">
      <div><h2>${x.name}</h2><p class="lede">${x.text}</p><p class="tip">${x.tip}</p></div>
      <button class="primary big" data-start="${now}">Start: ${x.levels[now].name}</button>
    </div>
    ${mix ? `<p class="mix"><span>You often mix up <b>${esc(itemName(mix.items[0]))}</b> and <b>${esc(itemName(mix.items[1]))}</b>.</span> <button class="ghost" data-mix="${mix.items.join('>')}">Practise just those two</button></p>` : ''}
    <ol class="levels">${x.levels.map((l, i) => {
      const s = levelState(m, id, i), a = m.levels[`${id}:${i}`] || [];
      return `<li><button data-start="${i}" class="${i === now ? 'now' : ''}"><i class="s${s}"></i><b>${l.name}</b><small>${a.length ? `${Math.round(100 * a.reduce((p, q) => p + q, 0) / a.length)}% of the last ${a.length}, ${LEVEL_WORDS[s]}` : LEVEL_WORDS[s]}</small></button></li>`;
    }).join('')}</ol>
    ${x.custom ? `<details class="own"${practiceData().own[id] ? ' open' : ''}><summary>Choose yourself what to practise</summary>
      ${x.custom === 'intervals' ? `<div class="field"><span class="lbl">Direction</span><div class="seg" data-own="dir">${DIRECTIONS.map(([v, t]) => `<button data-v="${v}" aria-pressed="${own.dir === v}">${t}</button>`).join('')}</div></div>` : ''}
      ${x.custom === 'degrees' ? `<div class="field"><span class="lbl">Key</span><div class="seg" data-own="mode"><button data-v="major" aria-pressed="${own.mode === 'major'}">Major</button><button data-v="minor" aria-pressed="${own.mode === 'minor'}">Minor</button></div></div>` : ''}
      <div class="chips" data-own="pool">${OWN_ITEMS[x.custom]().map(([v, t]) => `<button data-v="${v}" aria-pressed="${own.pool.includes(v)}">${t}</button>`).join('')}</div>
      <div class="btns"><button class="primary" data-start="custom"${own.pool.length < 2 ? ' disabled' : ''}>Start with these</button>${own.pool.length < 2 ? '<p class="hint">Choose at least two.</p>' : ''}</div></details>` : ''}`;
}

/* ================= A ROUND ================= */
const ROUND = 10;
const R = { on: false, blocks: [], b: 0, i: 0, marks: [], log: [], q: null, answered: false, ok: false, given: null, picks: [], taps: new Set(), errors: 0, own: null, t0: 0, sing: null, wait: null };
const block_ = () => R.blocks[R.b];
function startRound(blocks, own = null) {
  Object.assign(R, { on: true, blocks, b: 0, i: 0, marks: [], log: [], q: null, own, heard: false, t0: performance.now() });
  $('prList').hidden = true; $('prDone').hidden = true; $('prRun').hidden = false;
  window.scrollTo(0, 0);
  loadSamples(state.inst);
  nextTask();
  $('prPrompt').focus({ preventScroll: true });
}
function endRound() {
  clearTimeout(R.wait); prTimer.cancel(); stopSing(); stopPracticeMic();
  R.on = false; R.q = null;
  if (current.page === 'practice') { $('prRun').hidden = true; $('prDone').hidden = true; $('prList').hidden = false; }
}
function nextTask() {
  clearTimeout(R.wait); stopAll(); stopSing();
  if (R.i >= block_().n) {
    if (R.today) { const d = practiceData(); if (d.day) { d.day.done = Math.max(d.day.done, R.b + 1 + (R.from || 0)); savePractice(); } }
    if (R.b === R.blocks.length - 1) return renderSummary_();
    R.b++; R.i = 0; R.marks = []; R.q = null;
  }
  const B = block_();
  const prev = R.q;
  R.q = nextQuestion(mem(), B.ex, B.level, { prev, own: B.level === 'custom' ? R.own || ownOf(B.ex) : null });
  R.keyIsNew = !prev || !prev.key || !R.q.key || prev.key.root !== R.q.key.root || prev.key.mode !== R.q.key.mode;
  Object.assign(R, { answered: false, ok: false, given: null, picks: [], taps: new Set(), errors: 0, msg: '' });
  prTyper.reset();
  renderRun();
  hearQuestion();
  if (R.q.mode === 'sing') startSing();
  prTimer.start();
}
// The key is set first: in full when it is new, left out when the user asked for that
function hearQuestion(withLead = null) {
  const q = R.q;
  if (!q) return;
  stay(); stopAll();
  const lead = q.lead && q.lead.length && (withLead !== null ? withLead : !state.skipLead && (R.keyIsNew || !R.heard));
  R.heard = true;
  let at = 0;
  if (lead) at = playEvents(q.lead, { inst: q.key ? state.inst : 'piano' }) + 0.35;
  if (q.play.length) playEvents(q.play, { at, onEvent: i => lightRoll($('prRoll'), i, q.play[i].d) });
}
function hearAnswer() {
  const q = R.q;
  if (!q) return 0;
  stopAll();
  let at = 0;
  const o = q.options && !R.ok && R.given !== null && q.mode === 'choice' ? q.options.find(x => String(x.id) === String(R.given)) : null;
  if (o && o.play && o.play.length) at = playEvents(o.play) + 0.45;   // first what was answered, then what it was
  return playEvents(q.after, { at, where: q.view && q.view.type === 'neck' ? '*' : null });
}

/* ---------- Answers ---------- */
const labelFor = (q, id) => { const o = (q.options || []).find(x => String(x.id) === String(id)); return o ? o.label || (o.cells ? o.cells.map(c => CELL_WORDS[c]).join(', ') : String(o.id)) : String(id); };
function settle(ok, given, text) {
  const q = R.q;
  if (!q || R.answered) return;
  stopSing();
  Object.assign(R, { answered: true, ok, given });
  prTyper.reset();
  R.marks.push(ok);
  R.log.push({ q, ok, text });
  const d = practiceData();
  remember(d.mem, q, ok, given, Date.now());
  savePractice();
  logAttempt(q.ex, q.item.slice(0, 80), String(text || '').slice(0, 80) || null, ok);
  R.i++;
  renderRun();
  R.look = lookSeconds(state.lookTime, $('prFeedback').textContent, hearAnswer());
  prTimer.answered(ok);
  // Without the timer a wrong answer stays until Next, however long that takes
  if (!ok || R.look === Infinity || prTimerOn()) return;
  R.wait = setTimeout(() => { if (R.on && R.answered) nextTask(); }, R.look * 1000);
  const next = $('prButtons').querySelector('.primary');
  next.style.setProperty('--look', R.look + 's');
  next.classList.add('counting');
}
// Whoever listens again, compares or plays on after an answer is not finished with it, so it stays until Next
function stay() {
  clearTimeout(R.wait);
  if (!R.answered) return;
  prTimer.cancel();
  const b = $('prButtons').querySelector('.counting');
  if (b) b.classList.remove('counting');
}
function choose(i) {
  const q = R.q, o = q && q.options && q.options[i];
  if (!o) return;
  if (R.answered) { stay(); if (o.play) { stopAll(); playEvents(o.play); } return; }
  if (q.mode === 'choice') return settle(String(o.id) === String(q.answer), o.id, labelFor(q, o.id));
  if (q.mode === 'sequence' && R.picks.length < q.answer.length) {
    R.picks.push(o.id);
    renderRun();
    if (R.picks.length === q.answer.length) $('prButtons').querySelector('.primary').focus({ preventScroll: true });
  }
}
function checkAnswer() {
  const q = R.q;
  if (!q || R.answered) return;
  if (q.mode === 'sequence' && R.picks.length === q.answer.length) settle(R.picks.every((x, i) => String(x) === String(q.answer[i])), R.picks, R.picks.map(x => labelFor(q, x)).join(' '));
  if (q.mode === 'taps' && R.taps.size) settle(R.taps.size === q.answer.length && q.answer.every(k => R.taps.has(k)), [...R.taps], `${[...R.taps].filter(k => q.answer.includes(k)).length} of ${q.answer.length} places`);
  if (q.mode === 'keyset' && R.taps.size) checkKeys([...R.taps]);
}
function checkKeys(ms) {
  const pcs = [...new Set(ms.map(m => m % 12))], want = R.q.answer;
  settle(pcs.length === want.length && want.every(p => pcs.includes(p)), ms, pcs.map(p => noteName(ROOTS[p])).join(' ') || null);
}
function giveUp() { if (R.q && !R.answered) settle(false, null, 'Showed the answer'); }
// One note played back: any octave is right
function echoNote(m) {
  const q = R.q;
  if (!q || R.answered || q.mode !== 'echo') return;
  if (m % 12 === q.answer[R.picks.length] % 12) {
    R.picks.push(m); R.msg = '';
    if (R.picks.length === q.answer.length) { const ok = R.errors === 0; setTimeout(() => settle(ok, R.picks, ok ? 'Played it right' : plural(R.errors, 'wrong note')), 350); }
  } else { R.errors++; R.msg = m % 12 > q.answer[R.picks.length] % 12 ? 'Not that one. Listen again and try another.' : 'Not that one. Try another.'; }
  renderSlots(); $('prFeedback').innerHTML = R.msg ? `<p>${R.msg}</p>` : '';
}

/* ---------- Answering on a real instrument, through the microphone ----------
   It can mishear, so the first wrong note or chord only gives a message. The second one counts. */
const PMIC = { on: false, slip: null, k: 0 };
const micAnswers = q => ['echo', 'keyset'].includes(q.mode);
async function startPracticeMic() {
  PMIC.on = true;
  const ready = await openEar({
    mic: true,
    wantAt() {
      const q = R.q;
      if (!R.on || !q || R.answered || !micAnswers(q)) return null;
      return q.mode === 'echo' ? R.picks.length < q.answer.length ? { id: ++PMIC.k, note: q.answer[R.picks.length] % 12 } : null : { id: ++PMIC.k, pcs: q.answer, allow: [] };
    },
    onResult(r) {
      const q = R.q;
      if (!q || R.answered || r.id !== PMIC.k || (q.mode === 'echo' && !r.ok && (r.m === undefined || r.m === null))) return;
      if (r.ok) { PMIC.slip = null; if (q.mode === 'echo') echoNote(r.m); else { R.taps = new Set(q.view.reveal); checkKeys(q.view.reveal); } return; }
      if (PMIC.slip !== q) { PMIC.slip = q; $('prFeedback').innerHTML = `<p>${heardText(r)} Once more?</p>`; return; }
      PMIC.slip = null;
      if (q.mode === 'echo') echoNote(r.m); else settle(false, null, heardText(r));
    }
  });
  if (!ready) PMIC.on = false;
  if (R.on && R.q) { if (!R.answered) renderRun(); if (!ready && EAR.trouble) $('prFeedback').innerHTML = `<p>${EAR.trouble}</p>`; }
}
function stopPracticeMic() { if (!PMIC.on) return; PMIC.on = false; PMIC.slip = null; closeEar(); }

/* ---------- Singing ---------- */
async function startSing() {
  const run = R.sing = { stream: null, timer: null, hold: 0 };
  try {
    const c = ctx();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false } });
    if (R.sing !== run) { stream.getTracks().forEach(t => t.stop()); return; }
    run.stream = stream;
    const an = c.createAnalyser(), buf = new Float32Array(4096);
    an.fftSize = 4096;
    c.createMediaStreamSource(stream).connect(an);
    run.timer = setInterval(() => {
      if (R.answered || !R.q || R.q.mode !== 'sing') return;
      an.getFloatTimeDomainData(buf);
      const p = !audio.live.length && signalLevel(buf) > 0.008 ? detectPitch(buf, c.sampleRate) : null;   // not while the app itself is playing
      const bar = $('prSing');
      if (!bar) return;
      if (!p) { run.hold = Math.max(0, run.hold - 0.04); bar.style.width = `${run.hold * 125}%`; return; }
      const off = mod(freqToMidi(p.freq) - R.q.answer + 6, 12) - 6;
      run.hold = Math.abs(off) < 0.45 ? run.hold + 0.06 : 0;
      bar.style.width = `${Math.min(100, run.hold * 125)}%`;
      $('prSingText').textContent = Math.abs(off) < 0.45 ? 'That is it. Hold it.' : off > 0 ? 'Go lower' : 'Go higher';
      if (run.hold >= 0.8) settle(true, null, 'Sang it');
    }, 60);
  } catch (e) {
    if (R.sing === run && $('prSingText')) $('prSingText').textContent = 'The microphone is not available. Allow it in the browser, or sing and compare with “Show me”.';
  }
}
function stopSing() {
  const s = R.sing; R.sing = null;
  if (!s) return;
  clearInterval(s.timer);
  if (s.stream) s.stream.getTracks().forEach(t => t.stop());
}

/* ---------- Drawing a question ---------- */
function rollShow(q) {
  if (!R.answered) return null;
  if (q.ex === 'rhythm') return { ref: 0, label: () => '' };
  const ref = q.key ? pcOf(q.key.root) : Math.min(...q.play.flatMap(e => e.n));
  return { ref, label: q.chords ? () => '' : m => q.key ? ivFmt(degreeInKey(m, q.key)) : ivFmt(degreeOf(m - ref)) };
}
function neckModel(q) {
  const v = q.view, dots = [];
  const put = (list) => list.forEach(d => dots.push({ st: d.st, f: d.f, cls: d.cls, item: { label: d.label === undefined ? '' : d.label, role: d.cls } }));
  put(R.answered ? v.reveal : v.marks);
  R.taps.forEach(k => {
    const [st, f] = k.split(':').map(Number);
    if (!R.answered) dots.push({ st, f, cls: 'tap', r: 10 }); else if (!q.answer.includes(k)) dots.push({ st, f, cls: 'miss', r: 10 });
  });
  return { dots };
}
function cropNeck(svg, lo = 0, hi = FRETS) {
  const x = lo > 1 ? fx(lo - 1) - 4 : 0, end = fx(Math.min(FRETS, hi + 1)) + 6;
  svg.setAttribute('viewBox', `${x} 4 ${end - x} ${TOP + BOARD_H + 24}`);
  svg.style.minWidth = `${Math.min(680, (end - x) * 0.92)}px`;
}
function renderView() {
  const q = R.q, box = $('prView'), v = q.view;
  if (!v) { box.innerHTML = ''; return; }
  if (v.type === 'neck') {
    if (!box.querySelector('svg.neck')) box.innerHTML = '<div class="scroll"><svg class="neck" role="img" aria-label="Fretboard"></svg></div>';
    const svg = box.querySelector('svg.neck');
    renderNeck(svg, neckModel(q));
    cropNeck(svg, v.lo || 0, v.hi || FRETS);
  } else if (v.type === 'keys') {
    if (!box.querySelector('svg.keys')) box.innerHTML = '<div class="scroll"><svg class="keys" role="img" aria-label="Piano"></svg></div>';
    const tones = R.answered ? v.tones : v.markTones, marks = new Map();
    const at = (m, list) => { const t = (list || []).find(t => t.pc === m % 12); return t ? { ...t, label: t.name } : { role: 'mystery', label: '' }; };
    (R.answered ? v.reveal : v.marks).forEach(m => marks.set(m, at(m, tones)));
    R.taps.forEach(m => { if (!R.answered) marks.set(m, { role: 'tap', label: '' }); else if (!q.answer.includes(m % 12)) marks.set(m, { role: 'miss', label: '×' }); });
    renderKeys(box.querySelector('svg.keys'), { byMidi: marks });
  } else if (v.type === 'staff') box.innerHTML = questionStaffSvg(v);
  else if (v.type === 'grip') box.innerHTML = `<div class="q-grip">${chordBoxSvg(v.p, R.answered ? chordTones(v.chord) : [])}</div>`;
  else if (v.type === 'chords') box.innerHTML = chordRowHtml(v.chords, { key: R.answered ? q.key || null : null, sub: R.answered && q.key ? i => roman(v.chords[i], q.key) : null });
  else if (v.type === 'play') {
    // Playing back works on the main instrument, and the other one is there for the eyes
    if (!box.querySelector('svg')) box.innerHTML = `<div class="scroll"><svg class="${pianoMode() ? 'keys' : 'neck'}" role="img" aria-label="${pianoMode() ? 'Piano' : 'Fretboard'}"></svg></div>`;
    const svg = box.querySelector('svg'), show = R.answered ? q.answer : [v.first];
    const item = m => ({ label: q.key ? ivFmt(degreeInKey(m, q.key)) : '', role: 'root', cls: 'root' });
    if (pianoMode()) renderKeys(svg, { byMidi: new Map(show.map(m => [m, item(m)])) });
    else { renderNeck(svg, { dots: [...new Set(show)].flatMap(m => placesOf(m).filter(([, f]) => f <= 12).map(([st, f]) => ({ st, f, cls: 'root', item: item(m) }))) }); cropNeck(svg, 0, 12); }
  }
}
function renderSlots() {
  const q = R.q, box = $('prSlots');
  if (!q || !['sequence', 'echo'].includes(q.mode)) { box.innerHTML = ''; return; }
  box.innerHTML = q.answer.map((a, i) => {
    const has = i < R.picks.length, right = has && (q.mode === 'echo' || String(R.picks[i]) === String(a));
    const o = has && q.options ? q.options.find(x => String(x.id) === String(R.picks[i])) : null;
    const txt = !has ? '' : q.mode === 'echo' ? ivFmt(degreeInKey(R.picks[i], q.key)) : o.label;
    const hue = q.mode === 'echo' ? (has ? degreeHue(R.picks[i], q.key) : null) : o ? o.hue : null;
    return `<span class="slot${has ? ' has' : ''}${R.answered ? (right ? ' ok' : ' no') : ''}" style="${hueStyle(hue)}"><b>${txt || '&nbsp;'}</b>${R.answered && !right ? `<small>${q.mode === 'echo' ? ivFmt(degreeInKey(a, q.key)) : labelFor(q, a)}</small>` : ''}</span>`;
  }).join('') + (q.mode === 'sequence' && !R.answered && R.picks.length ? '<button class="slot-back" data-back>Undo</button>' : '');
}
const degreeHue = (m, key) => mod(m - pcOf(key.root), 12);
function renderAnswers() {
  const q = R.q, box = $('prAnswers');
  if (q.mode === 'sing') { box.innerHTML = '<div class="sing"><div class="hold"><i id="prSing"></i></div><p id="prSingText">Listen first, then sing.</p></div>'; return; }
  if (!q.options) { box.innerHTML = ''; return; }
  const cls = o => !R.answered || q.mode !== 'choice' ? '' : String(o.id) === String(q.answer) ? 'right' : String(o.id) === String(R.given) ? 'wrong' : 'rest';
  if (q.options.every(o => o.hue !== null && o.hue !== undefined)) { box.innerHTML = chimesHtml(q.options, { cls }); return; }
  box.innerHTML = `<div class="picks${q.options.some(o => o.cells) ? ' bars' : ''}${q.options.length > 6 ? ' many' : ''}">${q.options.map((o, i) => `<button class="pick ${cls(o)}" data-o="${i}"${o.cells ? ` aria-label="${o.cells.map(c => CELL_WORDS[c]).join(', ')}"` : ''}>${o.cells ? rhythmSvg(o.cells) : `<b>${o.label}</b>`}${o.sub && !(o.hideSub && !R.answered) && !(q.ex === 'chord' && !R.answered) ? `<small>${o.sub}</small>` : ''}</button>`).join('')}</div>`;
}
// Notes, chords and numbers can be typed too. Places on the neck cannot, since one name has many places.
const prTyper = makeTyper({
  box: 'prTyped',
  opts: () => { const q = R.q; return !q || R.answered && q.mode !== 'choice' ? null : q.mode === 'keyset' || q.mode === 'echo' ? typedNotes() : typedOptions(q.options); },
  many: () => R.q.mode !== 'choice',
  pick(v) {
    const q = R.q;
    if (q.options) return choose(v);
    if (q.mode === 'echo') {
      const near = q.view.first, m = near + mod(v - near + 6, 12) - 6;
      play(m, 0, state.inst);
      return echoNote(m);
    }
    const last = Math.max(59, ...R.taps), m = last + 1 + mod(v - last - 1, 12);   // upwards from middle C, as a chord is built
    if ([...R.taps].some(x => x % 12 === v) || m > 88) return;
    play(m, 0, 'piano', '*');
    R.taps.add(m); renderRun();
  }
});
function renderRun() {
  const q = R.q, B = block_(), x = practiceById(B.ex);
  $('prName').textContent = (R.blocks.length > 1 ? `${R.b + 1} of ${R.blocks.length}: ` : '') + x.name;
  $('prBeads').innerHTML = Array.from({ length: B.n }, (_, i) => `<li class="${i < R.marks.length ? (R.marks[i] ? 'ok' : 'no') : i === R.marks.length && !R.answered ? 'at' : ''}"><span>${i < R.marks.length ? (R.marks[i] ? 'right' : 'wrong') : ''}</span></li>`).join('');
  $('prPrompt').textContent = q.prompt;
  $('prWhere').textContent = q.where || '';
  // The rhythm would be given away by the bars, and a phrase to sing back shows only how many notes there are
  const roll = q.play.length && q.mode !== 'sing' && !(q.ex === 'rhythm' && !R.answered);
  $('prRoll').hidden = !roll;
  $('prRoll').innerHTML = roll ? rollHtml(q.play, rollShow(q)) : '';
  renderView(); renderSlots(); renderAnswers();
  $('prFeedback').innerHTML = !R.answered ? '' : `<p class="verdict ${R.ok ? 'good' : 'bad'}">${R.ok ? 'Right' : R.given === null && q.mode !== 'echo' ? 'Here it is' : 'Not quite'}</p><p>${q.mode === 'choice' && !R.ok && labelFor(q, q.answer) && q.ex !== 'rhythm' ? `It was <b>${labelFor(q, q.answer)}</b>. ` : ''}${q.explain}</p>${!R.ok && q.options && q.options.some(o => o.play) ? '<p class="soft">Tap any answer to hear it.</p>' : ''}`;
  const ready = q.mode === 'sequence' ? R.picks.length === q.answer.length : R.taps.size > 0;
  $('prButtons').innerHTML = R.answered
    ? `<button class="primary" data-act="next">${R.i >= B.n && R.b === R.blocks.length - 1 ? 'See how it went' : 'Next'}</button><button class="ghost" data-act="after">Hear it again</button>`
    : `${['sequence', 'taps', 'keyset'].includes(q.mode) ? `<button class="primary" data-act="check"${ready ? '' : ' disabled'}>Check</button>` : ''}
       ${q.play.length ? `<button class="ghost" data-act="again">Play again</button>` : ''}${q.lead && q.lead.length ? '<button class="ghost" data-act="key">Hear the key</button>' : ''}
       ${micAnswers(q) ? `<button class="ghost" data-act="mic" aria-pressed="${PMIC.on}">${PMIC.on ? 'Listening. Stop' : 'Answer through the microphone'}</button>` : ''}
       <button class="ghost" data-act="show">Show me</button>`;
  $('f-prLead').hidden = !(q.lead && q.lead.length);
  prTyper.draw();
  const typed = prTyper.opts(), byNumber = typed && !/^[a-h]/.test(typed[0].names[0]);
  const n = q.options && !byNumber ? Math.min(9, q.options.length) : 0;
  $('prKeys').innerHTML = `${typed && !R.answered ? (byNumber ? `type the number, <kbd>${esc(state.keySharp)}</kbd> ♯, <kbd>${esc(state.keyFlat)}</kbd> ♭ &nbsp; ` : typeHint()) : ''}${n ? `<kbd>1</kbd> to <kbd>${n}</kbd> answer &nbsp; ` : ''}<kbd>R</kbd> play again &nbsp; <kbd>Enter</kbd> ${R.answered ? 'next' : 'check'}${q.mode === 'keyset' || q.mode === 'echo' ? ` &nbsp; ${BLE.state === 'on' || MIDI.state === 'on' && MIDI.inputs.length ? 'Your MIDI keyboard answers here.' : '<button class="linkbtn" data-midi>Answer from a MIDI keyboard</button>'}` : ''}`;
}

/* ---------- After the round ---------- */
function renderSummary_() {
  const log = R.log, right = log.filter(x => x.ok).length, one = R.blocks.length === 1, B = R.blocks[0], x = practiceById(B.ex);
  prTimer.cancel(); R.on = false; R.q = null;
  $('prRun').hidden = true; $('prDone').hidden = false;
  const missed = log.map((l, i) => ({ ...l, i })).filter(l => !l.ok), m = mem(), lvl = +B.level, passed = one && Number.isFinite(lvl) && levelState(m, B.ex, lvl) === 3, next = passed && lvl < x.levels.length - 1 ? lvl + 1 : null;
  const mix = one && x.custom ? mostMixed(m, B.ex) : null, nameIt = v => (OWN_ITEMS[x.custom]().find(([k]) => k === v) || [v, v])[1];
  $('prDone').innerHTML = `<div class="done">
    <p class="done-n"><b>${right}</b> of ${log.length} right</p>
    <h2 tabindex="-1">${one ? x.name : R.today ? 'Today’s session is done' : 'Round finished'}</h2>
    <p>${one ? (passed ? `You have passed “${x.levels[lvl].name}”.` : Number.isFinite(lvl) ? `“${x.levels[lvl].name}” is passed at 85% of the last 20 answers.` : 'Practised with your own choice.') : R.blocks.map((b, k) => practiceById(b.ex).name).join(', ')}</p>
    <div class="btns">${one ? `${next !== null ? `<button class="primary" data-go="${next}">Next level: ${x.levels[next].name}</button>` : ''}<button class="${next !== null ? 'ghost' : 'primary'}" data-go="${B.level}">Another round</button><a class="ghost btn" href="#/practice/all">Other exercises</a>` : '<a class="primary btn" href="#/">Back to Today</a><a class="ghost btn" href="#/practice/all">More practice</a>'}</div></div>
    ${mix ? `<p class="mix"><span>You often mix up <b>${esc(nameIt(mix.items[0]))}</b> and <b>${esc(nameIt(mix.items[1]))}</b>.</span> <button class="ghost" data-mix="${mix.items.join('>')}">Practise just those two</button></p>` : ''}
    ${missed.length ? `<h3>Listen once more to what you missed</h3><ul class="missed">${missed.map(l => `<li><button class="ghost" data-hear="${l.i}">Hear it</button><span><b>${esc(l.q.item)}</b><br>${l.q.explain}</span></li>`).join('')}</ul>` : '<p class="lede">Nothing missed.</p>'}`;
  $('prDone').querySelector('h2').focus({ preventScroll: true });
  window.scrollTo(0, 0);
  refreshProfiles();
}

/* ================= TIMER ================= */
const prTimer = makeTimer({
  prefix: 'pr', page: 'practice', key: () => 'practice',
  waiting: () => !!R.q && !R.answered, timeUp: () => { settle(false, null, 'Time ran out'); return false; }, next: () => { if (R.on) nextTask(); }, look: () => R.look
});
const prTimerOn = () => timerSetting('practice').on;

/* ================= THE PAGE ================= */
function startLevel(id, level) { R.today = false; R.own = null; startRound([{ ex: id, level: level === 'custom' ? 'custom' : +level, n: ROUND }]); }
function startMixed(id, pair) { R.today = false; startRound([{ ex: id, level: 'custom', n: ROUND }], { ...ownOf(id), pool: pair.split('>') }); }
function startToday() {
  const d = todayPlan(), from = d.done >= d.plan.length ? 0 : d.done;
  R.today = true; R.from = from; R.own = null;
  startRound(d.plan.slice(from));
}
PAGES.practice = {
  title: 'Practice',
  subs: ['all', 'today', ...PRACTICE.map(x => x.id)],
  init() {
    prTimer.bind();
    $('prLook').value = state.lookTime; $('prLead').checked = state.skipLead;
    $('prLook').onfocus = stay;   // the question does not change while a time is being chosen
    $('prLook').onchange = e => { state.lookTime = e.target.value; save(); };
    $('prLead').onchange = e => { state.skipLead = e.target.checked; save(); };
    $('prList').addEventListener('click', e => {
      const id = current.sub, own = e.target.closest('[data-own]'), b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.start !== undefined) return startLevel(id, b.dataset.start);
      if (b.dataset.mix) return startMixed(id, b.dataset.mix);
      if (!own) return;
      const o = ownOf(id), k = own.dataset.own, v = b.dataset.v;
      if (k === 'pool') { const order = OWN_ITEMS[practiceById(id).custom]().map(([x]) => x); o.pool = o.pool.includes(v) ? o.pool.filter(x => x !== v) : order.filter(x => x === v || o.pool.includes(x)); } else o[k] = v;
      practiceData().own[id] = o; savePractice(); renderExercise(id);
    });
    $('prQuit').onclick = () => { if (current.sub === 'today') go('home'); else endRoundHere(); };
    $('prRun').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !R.on) return;
      if (b.dataset.o !== undefined) return choose(+b.dataset.o);
      if (b.dataset.back !== undefined) { R.picks.pop(); return renderRun(); }
      if (b.dataset.midi !== undefined) return connectMidi().then(() => { if (R.q) renderRun(); });
      if (b.dataset.c !== undefined && R.q.view && R.q.view.chords) { stay(); stopAll(); return playEvents(chordSound([R.q.view.chords[+b.dataset.c]], 1.4)); }
      act(b.dataset.act);
    });
    $('prDone').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.hear !== undefined) { const l = R.log[+b.dataset.hear]; stopAll(); playEvents(l.q.play.length && !l.q.key ? l.q.play : [...(l.q.key && l.q.lead ? l.q.lead : []), ...shiftBy(l.q.play.length ? l.q.play : l.q.after, l.q.key && l.q.lead && l.q.lead.length ? lengthOf(l.q.lead) + 0.35 : 0)]); return; }
      if (b.dataset.mix) return startMixed(R.blocks[0].ex, b.dataset.mix);
      if (b.dataset.go !== undefined) return startLevel(R.blocks[0].ex, b.dataset.go);
    });
    window.addEventListener('pagehide', stopSing);
  },
  render(sub) {
    if (R.on && R.sub === sub) { renderRun(); return; }   // note names changed in the middle of a round
    $('prRun').hidden = true; $('prDone').hidden = true; $('prList').hidden = false;
    if (sub === 'today') { R.sub = sub; startToday(); return; }
    R.sub = sub;
    if (sub === 'all') renderPracticeList(); else renderExercise(sub);
  },
  leave() { endRound(); },
  onNeck(key, m) {
    const q = R.q;
    if (!R.on || !q || R.answered) return;
    if (q.mode === 'echo') return echoNote(m);
    if (!['tap', 'taps'].includes(q.mode) || (q.only && !q.only.includes(key))) return;
    if (q.mode === 'tap') { R.taps = new Set([key]); return settle(q.answer.includes(key), key, `String ${6 - +key.split(':')[0]}, fret ${key.split(':')[1]}`); }
    if (R.taps.has(key)) R.taps.delete(key); else R.taps.add(key);
    renderRun();
  },
  onKey(m) {
    const q = R.q;
    if (!R.on || !q || R.answered) return;
    if (q.mode === 'echo') return echoNote(m);
    if (q.mode !== 'keyset') return;
    if (R.taps.has(m)) R.taps.delete(m); else R.taps.add(m);
    renderRun();
  },
  onMidi(m, held, down) {
    const q = R.q;
    if (!R.on || !q || !down) return;
    if (R.answered) { stay(); return; }   // playing on after an answer keeps the question open
    if (q.mode === 'echo') return echoNote(m);
    if (q.mode === 'keyset' && new Set([...held].map(x => x % 12)).size >= q.answer.length) { R.taps = new Set(held); checkKeys([...held]); }
  },
  keys(e, sub, onButton_) {
    if (!R.on || !R.q) return;
    if (!(R.answered && e.key === 'Enter') && prTyper.key(e)) {
      e.preventDefault();
      if (e.key === 'Enter' && !prTyper.buf && !R.answered && R.q.mode === 'keyset') checkAnswer();
      return;
    }
    const k = e.key.toLowerCase();
    if (/^[0-9]$/.test(k)) { e.preventDefault(); return choose(k === '0' ? 9 : +k - 1); }
    if (k === 'r') { e.preventDefault(); return act(R.answered ? 'after' : 'again'); }
    if (k === 'backspace' && R.picks.length && !R.answered) { e.preventDefault(); if (R.q.mode === 'sequence') { R.picks.pop(); renderRun(); } return; }
    if (k === 'n' && R.answered) { e.preventDefault(); return nextTask(); }
    if (k === 'enter' && !onButton_) { e.preventDefault(); return R.answered ? nextTask() : checkAnswer(); }
    if (k === ' ' && !onButton_) { e.preventDefault(); return R.answered ? nextTask() : act('again'); }
  }
};
function act(what) {
  if (what === 'next') nextTask();
  else if (what === 'after') { stay(); hearAnswer(); }
  else if (what === 'check') checkAnswer();
  else if (what === 'again') hearQuestion(false);
  else if (what === 'key') hearQuestion(true);
  else if (what === 'mic') { if (PMIC.on) { stopPracticeMic(); renderRun(); } else startPracticeMic(); }
  else if (what === 'show') giveUp();
}
function endRoundHere() { stopAll(); endRound(); if (current.sub === 'all') renderPracticeList(); else renderExercise(current.sub); }
