/* At the piano: accompaniment patterns, timed chord changes and games. The app listens through the microphone or a MIDI
   cable (ear.js) and says what was right and whether it was in time. Patterns and questions are in piano.js. */
const PI = { run: null, now: null, last: null, session: null };
const pianoData = () => { const d = practiceData(); return d.piano || (d.piano = cleanPiano()); };
// The best result so far; true when this one is better
function pianoBest(key, value) {
  const b = pianoData().best, better = !(b[key] >= value);
  if (better) { b[key] = value; savePractice(); }
  return better;
}
const beatDots = n => `<div class="beats" aria-hidden="true">${'<i></i>'.repeat(n)}</div>`;
function showBeatDot(beat) { $$('.beats i', currentPageEl()).forEach((x, i) => x.classList.toggle('on', i === beat)); }
function voicingCard(c, v, cls = '') { return `<div class="box pv ${cls}">${miniKeysSvg([v.bass, ...v.right], chordTones(c).concat(c.bass ? tonesOf(c.bass, ['1']).map(t => ({ ...t, role: 'other' })) : []))}<b>${symbolOf(c)}</b></div>`; }
// Everything that listens or plays on this page ends here
function endPianoRun() {
  const r = PI.run;
  PI.run = null;
  if (r) { r.over = true; cancelAnimationFrame(r.raf); clearInterval(r.iv); clearTimeout(r.to); }
  if (EAR.cfg) closeEar();
}
const quitPiano = () => { stopAll(); endPianoRun(); renderPiano(current.sub); };

/* ================= ACCOMPANIMENT PATTERNS ================= */
const compSet = () => { const s = state.comp = { pat: 'pulse', src: 'prog:axis', key: 'C', bpm: 72, hands: 'both', ...state.comp }; return s; };
function compBars() {
  const s = compSet(), [kind, id, letter] = s.src.split(':');
  let bars = null;
  if (kind === 'song') { const song = songById(id), S = song && readSong(song), p = S && S.patterns.found.find(x => x.letter === letter); if (p) bars = p.bars.map(b => [...b]); }
  if (!bars) { const p = PROGS.find(x => x.id === id) || PROGS[0]; bars = loopChords(p, { root: s.key, mode: p.mode }).map(c => [c]); }
  const v = voiceChords(bars.flat());
  let i = 0;
  return bars.map(b => b.map(c => ({ c, v: v[i++] })));
}
function compSources() {
  const s = compSet(), opt = (v, t) => `<option value="${v}"${s.src === v ? ' selected' : ''}>${t}</option>`;
  return `<optgroup label="Well-known loops">${PROGS.map(p => opt('prog:' + p.id, `${p.name} (${progNums(p)})`)).join('')}</optgroup>
    ${songStore.all.map(x => { const S = readSong(x); return S.patterns.found.length ? `<optgroup label="${esc(x.title)}">${S.patterns.found.map(p => opt(`song:${x.id}:${p.letter}`, `${esc(p.sections[0])}, ${plural(p.bars.length, 'bar')}`)).join('')}</optgroup>` : ''; }).join('')}`;
}
const handOf = s => s.hands === 'left' ? 'L' : s.hands === 'right' ? 'R' : null;
function compGrid(pattern) {
  const n = pattern.beats * 2, cell = (hand, i) => pattern[hand].some(([t]) => t * 2 === i);
  const word = { r: 'root', 5: '5th', 8: '8ve', c: '<span class="wide">chord</span><span class="narrow">all</span>', 1: 'low', 2: 'mid', 3: 'top', 23: 'two' };
  const row = (hand, name) => `<b>${name}</b>${Array.from({ length: n }, (_, i) => { const h = pattern[hand].find(([t]) => t * 2 === i); return `<span class="${h ? 'hit' : ''}" data-col="${i}">${h ? word[h[1]] : ''}</span>`; }).join('')}`;
  return `<div class="comp-grid" style="--cols:${n}" role="img" aria-label="${pattern.name}: ${['L', 'R'].map(h => `${h === 'L' ? 'left' : 'right'} hand on ${pattern[h].map(([t]) => t % 1 ? `${Math.floor(t) + 1} and` : t + 1).join(', ')}`).join('; ')}">
    ${row('R', 'Right')}${row('L', 'Left')}<b></b>${Array.from({ length: n }, (_, i) => `<em>${i % 2 ? '&' : i / 2 + 1}</em>`).join('')}</div>`;
}
function renderComp() {
  const s = compSet(), pat = compById(s.pat), bars = compBars(), isProg = s.src.startsWith('prog'), best = pianoData().best;
  $('piBox').innerHTML = `
    <p class="lede">A pattern turns chords into a song. Hear it, learn it hand by hand, then play it while the app listens.</p>
    <div class="chips" id="piPats" role="group" aria-label="Pattern">${COMP_PATTERNS.map(p => `<button data-pat="${p.id}" aria-pressed="${p.id === pat.id}">${p.name}${best['comp:' + p.id] ? ` <small>${best['comp:' + p.id]}%</small>` : ''}</button>`).join('')}</div>
    <section class="card-plain"><p>${pat.text}</p>${compGrid(pat)}</section>
    <div class="transport">
      <div class="field"><label class="lbl" for="piSrc">Chords</label><select id="piSrc">${compSources()}</select></div>
      ${isProg ? `<div class="field"><label class="lbl" for="piKey">Key</label><select id="piKey">${PIANO_ROOTS.map(r => `<option value="${r}"${r === s.key ? ' selected' : ''}>${noteName(r)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label class="lbl" for="piBpm">Tempo <output id="piBpmOut">${s.bpm}</output></label><input type="range" id="piBpm" min="40" max="140" value="${s.bpm}"></div>
      <div class="field"><span class="lbl">I play</span><div class="seg" id="piHands" role="group" aria-label="Which hand you play">${[['both', 'Both hands'], ['left', 'Left'], ['right', 'Right']].map(([v, t]) => `<button data-v="${v}" aria-pressed="${s.hands === v}">${t}</button>`).join('')}</div></div>
    </div>
    ${earBar()}
    <div class="btns"><button class="ghost" id="piHear">Hear it</button><button class="primary big" id="piGo">Play it, and get feedback</button></div>
    <div id="piLive" aria-live="off"></div>
    <div class="boxes pianos" id="piCards">${bars.flat().map(({ c, v }, i) => `<div data-seg="${i}">${voicingCard(c, v)}</div>`).join('')}</div>`;
  renderEar(); showPianoLast();
}
function showPianoLast() { if (PI.last && $('piLive')) $('piLive').innerHTML = PI.last; }
async function startComp(mine) {
  stopAll(); endPianoRun(); PI.last = null;
  const s = compSet(), pat = compById(s.pat), bars = compBars(), B = pat.beats, loops = mine ? Math.max(1, Math.ceil(4 / bars.length)) * (bars.length > 8 ? 1 : 2) : 1e4;
  const once = compHits(bars, pat), hand = handOf(s), run = PI.run = { keys: [], strikes: [], ok: new Set(), t0: null };
  const segs = bars.flat().length, len = bars.length * B, all = Array.from({ length: mine ? loops : 1 }, (_, k) => once.map(h => ({ ...h, t: h.t + k * len, seg: h.seg + k * segs }))).flat();
  const mineHits = all.filter(h => !hand || h.hand === hand), chordOf = i => bars.flat()[i % segs].c;
  if (mine) {
    const beatOf = t => (t - run.t0) / (60 / s.bpm);
    const okEar = await openEar({
      // For the left hand alone there is no chord to recognise, only the rhythm
      wantAt: t => { if (run.t0 === null || hand === 'L') return null; const h = [...mineHits].reverse().find(x => x.t <= beatOf(t) + 0.3); return h ? chordWant(chordOf(h.seg), h.seg) : null; },
      onStrike: t => run.strikes.push(t), onKey: (t, m) => run.keys.push({ t, m }), onResult: r => { if (r.ok) run.ok.add(r.id); }
    });
    if (PI.run !== run) return;
    if (!okEar) { PI.run = null; renderComp(); return; }
  }
  loadSamples('piano');
  startSession(PI, 'piano', `Pattern: ${pat.name}`, s.bpm);
  $('piHear').textContent = mine ? 'Hear it' : 'Stop'; $('piGo').textContent = mine ? 'Stop' : 'Play it, and get feedback';
  $('piLive').innerHTML = `${beatDots(B)}<p class="now-line" id="piNow"></p>`;
  $('piLive').scrollIntoView({ block: 'nearest' });
  const aloud = !mine || mayAccompany();
  startClock({ bpm: () => s.bpm, beats: () => B, onBeat({ bar, beat, len: sec }, when) {
    if (!bar) { clickAt(beat ? 'beat' : 'accent', when); atTime(when, () => { showBeatDot(beat); if ($('piNow')) $('piNow').textContent = `Count in: ${beat + 1}`; }); return; }
    const at = (bar - 1) * B + beat;
    if (!at) run.t0 = when;
    if (mine && at >= loops * len) { if (at === loops * len) run.to = setTimeout(() => finishComp(run, mineHits, s, pat, segs), (when - ctx().currentTime) * 1000 + 700); return; }
    if (aloud) clickAt(beat ? 'sub' : 'beat', when);
    once.filter(h => Math.floor(h.t) === at % len).forEach(h => {
      const w = when + (h.t % 1) * sec;
      if (!mine || (hand && h.hand !== hand && aloud)) h.notes.forEach(m => playAt(m, w, 'piano', null, h.hand === 'L' ? 0.7 : 0.5, h.d * sec * 0.95));
    });
    atTime(when, () => {
      showBeatDot(beat);
      const seg = [...once].reverse().find(h => h.t <= at % len + 0.01), i = seg ? seg.seg : 0, next = chordOf(i + 1);
      if ($('piNow')) $('piNow').innerHTML = `<b>${symbolOf(chordOf(i))}</b> next ${symbolOf(next)}`;
      $$('#piCards .box').forEach((x, k) => x.classList.toggle('playing', k === i));
    });
    [0, 1].forEach(half => atTime(when + half * sec / 2, () => $$('.comp-grid [data-col]').forEach(x => x.classList.toggle('now', +x.dataset.col === beat * 2 + half))));
  } });
}
function finishComp(run, hits, s, pat, segs) {
  if (PI.run !== run) return;
  const sec = 60 / s.bpm, timed = hits.map(h => ({ ...h, t: run.t0 + h.t * sec })), tol = Math.min(0.17, sec * 0.24), midi = run.keys.length > 0 || !earByMic();
  const times = [...new Set(timed.map(h => h.t.toFixed(4)))].map(Number);
  const r = midi ? judgeNotes(timed, run.keys, tol) : judgeStrikes(times, run.strikes.filter(t => t > run.t0 - 0.2), tol, true);
  const whole = pat.R.some(([, w]) => w === 'c'), chordSegs = new Set(hits.map(h => h.seg)), chordsOk = [...chordSegs].filter(x => run.ok.has(x)).length;
  let share = r.share, extra = '';
  if (!midi && s.hands !== 'left' && !whole) extra = '<p>Notes played one by one: the microphone checks the rhythm here, not the chords.</p>';
  else if (!midi && s.hands !== 'left') { share = r.share * 0.6 + 0.4 * chordsOk / chordSegs.size; extra = `<p>${chordsOk} of ${chordSegs.size} chords recognised.</p>`; }
  const pct = Math.round(100 * share), missedAt = r.hits.map((h, i) => h.ok ? null : midi ? timed[i].t : times[i]).filter(t => t !== null).map(t => Math.round((t - run.t0) / sec * 2) % (pat.beats * 2));
  const worst = missedAt.length ? Object.entries(missedAt.reduce((o, c) => ({ ...o, [c]: (o[c] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0] : null;
  const where = worst && +worst[1] > 1 ? `Most often missed: ${worst[0] % 2 ? `the "and" after ${Math.floor(worst[0] / 2) + 1}` : `beat ${worst[0] / 2 + 1}`}.` : '';
  const heard = midi ? run.keys.length : run.strikes.length;
  endPianoRun(); stopAll();
  const better = heard && pianoBest('comp:' + pat.id, pct);
  const slow = pct < 70 ? 'Try it slower, or one hand at a time.' : pct >= 92 ? 'That sits. Try it faster, or in another key.' : 'Good. Once more?';
  PI.last = `<div class="done"><p class="done-n"><b>${heard ? pct : 0}%</b> ${s.hands === 'both' ? '' : s.hands + ' hand'}</p>
    ${heard ? `<p>${r.right} of ${r.of} ${midi ? 'hits' : 'strikes'} in place${r.extra ? `, ${r.extra} too many` : ''}. ${midi ? timingText(r) : r.right > 2 ? (r.spread < 0.035 ? 'Even timing.' : 'The timing is a little uneven.') : ''}</p>${extra}<p>${where} ${slow}${better && pct ? ' Your best so far.' : ''}</p>` : '<p>I did not hear anything. Check how the app listens above.</p>'}</div>`;
  if (current.page === 'piano') { renderComp(); $('piLive').scrollIntoView({ block: 'nearest' }); }
}

/* ================= CHORD CHANGES ================= */
const CHANGE_IDEAS = ['C G', 'C F', 'G Em', 'Am F', 'Dm G C', 'C G Am F', 'D A Bm G'];
const changeText = () => typeof state.changeText === 'string' ? state.changeText : 'C G';
function renderPianoChanges() {
  const cs = readChords(changeText()), v = cs ? voiceChords([...cs, cs[0]]) : [], store = pianoData().changes, slow = slowChanges(store);
  $('piBox').innerHTML = `
    <p class="lede">Songs stop where the hand is slow. Practise the change itself: keep the notes the chords share, and move the others as little as possible.</p>
    <div class="field"><label class="lbl" for="piChords">Chords to change between</label><input id="piChords" value="${esc(changeText())}" maxlength="60" autocomplete="off" spellcheck="false" autocapitalize="off"><p class="hint" id="piChordsMsg">${cs ? 'Two to eight chords, with a space between.' : 'Write two to eight chords with a space between, such as C G Am F.'}</p></div>
    <div class="chips" aria-label="Ideas">${CHANGE_IDEAS.map(t => `<button data-chg="${t}" aria-pressed="${t === changeText()}">${t.split(' ').map(x => symbolOf(parseChord(x))).join(' ')}</button>`).join('')}</div>
    ${slow.length ? `<section class="card-plain"><h3>Your slowest changes</h3><div class="chips">${slow.map(x => `<button data-chg="${esc(x.chords.join(' '))}">${esc(x.chords.join(' to '))} <small>${(x.ms / 1000).toFixed(1)} s</small></button>`).join('')}</div></section>` : ''}
    ${cs ? `<ol class="moves">${cs.map((c, i) => { const to = cs[(i + 1) % cs.length], t = store[changeKey(c, to)]; return `<li>${voicingCard(c, v[i])}<div><h4>${symbolOf(c)} to ${symbolOf(to)}</h4><p>${handMove(v[i], v[i + 1], c, to)}</p>${t ? `<p class="soft">${(t.ms / 1000).toFixed(1)} seconds now, ${(t.best / 1000).toFixed(1)} at best</p>` : ''}</div></li>`; }).join('')}</ol>` : ''}
    ${earBar()}
    <div class="btns"><button class="primary big" id="piSprint"${cs ? '' : ' disabled'}>One minute, as many as you can</button><button class="ghost" id="piClimb"${cs ? '' : ' disabled'}>With a tempo that climbs</button></div>
    <div id="piLive">${PI.last || ''}</div>`;
  renderEar();
}
const pianoStage = (name, right, body) => `<div class="run piano-run"><div class="run-top"><button class="run-x" data-pi="quit">End</button><p class="run-name">${name}</p><p class="run-score" id="piScore">${right}</p></div>${body}</div>`;
async function startPianoChanges(kind) {
  const cs = readChords(changeText());
  if (!cs) return;
  stopAll(); endPianoRun(); PI.last = null;
  const run = PI.run = { kind, i: 0, n: 0, prev: null, end: null, times: [] }, v = voiceChords([...cs, ...cs]).slice(cs.length);
  const chord = i => cs[i % cs.length], text = cs.map(symbolOf).join(' ');
  const draw = (msg = '') => {
    if (!$('piTarget')) return;
    $('piTarget').textContent = symbolOf(chord(run.i)); $('piNext').textContent = `then ${symbolOf(chord(run.i + 1))}`;
    $('piCard').innerHTML = voicingCard(chord(run.i), v[run.i % cs.length]); $('piMsg').textContent = msg;
  };
  let S = { bpm: CLIMB.start, good: 0, bad: 0, top: 0 };
  const cfg = kind === 'sprint' ? {
    wantAt: () => chordWant(chord(run.i), run.i),
    onResult(r) {
      if (!r.ok) return draw(heardText(r));
      if (run.prev !== null) { const ms = (r.t - run.prev) * 1000; addChange(pianoData().changes, chord(run.i - 1), chord(run.i), ms); run.times.push([run.i, ms]); run.n++; }
      else run.end = performance.now() + 60000;
      run.prev = r.t; run.i++;
      $('piScore').textContent = plural(run.n, 'change'); draw();
    }
  } : { wantAt: t => { if (!run.plan) return null; const k = run.plan.findIndex((p, i) => t >= p.t - p.len * 0.4 && (!run.plan[i + 1] || t < run.plan[i + 1].t - p.len * 0.4)); return k < 0 ? null : chordWant(chord(k), k); }, onResult(r) { if (r.ok && run.plan[r.id].ok === undefined) { const p = run.plan[r.id]; p.off = r.t - p.t; p.ok = Math.abs(p.off) < Math.max(0.2, p.len * 0.3); p.late = !p.ok; } } };
  const ready = await openEar(cfg);
  if (PI.run !== run) return;
  if (!ready) { PI.run = null; return renderPianoChanges(); }
  startSession(PI, 'piano', `Changes: ${text}`.slice(0, 80), kind === 'climb' ? S.bpm : null);
  $('piBox').innerHTML = pianoStage(kind === 'sprint' ? 'One minute of changes' : 'A tempo that climbs', kind === 'sprint' ? 'Play the first chord to start' : `${S.bpm} beats a minute`,
    `${kind === 'climb' ? beatDots(4) : '<div class="time-bar"><i id="piTime"></i></div>'}<div class="target"><h2 id="piTarget" tabindex="-1"></h2><p class="run-where" id="piNext"></p></div><div id="piCard" class="target-card"></div><p class="run-fb" id="piMsg" aria-live="polite"></p>`);
  window.scrollTo(0, 0); draw();
  if (kind === 'sprint') {
    run.iv = setInterval(() => {
      if (run.end === null) return;
      const left = run.end - performance.now();
      if ($('piTime')) $('piTime').style.width = `${Math.max(0, left / 600)}%`;
      if (left <= 0) finishSprint(run, cs);
    }, 100);
    return;
  }
  run.plan = [];
  const BARS = 24;
  startClock({ bpm: () => S.bpm, beats: () => 4, onBeat({ bar, beat, len }, when) {
    const k = bar - 1;
    if (!bar || mayAccompany()) clickAt(beat ? 'beat' : 'accent', when);
    if (!beat && bar && k < BARS) { run.plan[k] = { t: when, len }; if (k + 1 < BARS) run.plan[k + 1] = { t: when + 4 * len, len }; }
    // A bar is judged one beat into the next, when the microphone has made up its mind
    if (beat === 1 && k >= 1 && k <= BARS) {
      const p = run.plan[k - 1]; S = climbStep(S, !!p.ok); run.n += p.ok ? 1 : 0;
      atTime(when, () => { if ($('piScore')) $('piScore').textContent = `${S.bpm} beats a minute`; if ($('piMsg')) $('piMsg').textContent = p.ok ? 'In time' : p.late ? (p.off > 0 ? 'Right, but late' : 'Right, but early') : 'Missed that one'; });
      if (k === BARS) { atTime(when + 0.05, () => finishClimb(run, S, text)); return; }
    }
    atTime(when, () => { showBeatDot(beat); if (!beat && k < BARS) { run.i = Math.max(0, k); draw($('piMsg') ? $('piMsg').textContent : ''); } if (!bar && $('piMsg')) $('piMsg').textContent = `Count in: ${beat + 1}`; });
  } });
}
function finishSprint(run, cs) {
  const n = run.n, avg = n ? run.times.reduce((a, x) => a + x[1], 0) / n / 1000 : 0, slow = run.times.length ? run.times.reduce((a, x) => x[1] > a[1] ? x : a) : null, text = cs.map(symbolOf).join(' ');
  savePractice(); stopAll(); endPianoRun();
  const better = pianoBest('sprint:' + cs.length, n);
  logPiano(`Changes in a minute: ${text}`, 60, n);
  PI.last = `<div class="done"><p class="done-n"><b>${n}</b> changes in a minute</p><p>${n ? `${avg.toFixed(1)} seconds on average. ${slow ? `The slowest was ${symbolOf(cs[(slow[0] - 1) % cs.length])} to ${symbolOf(cs[slow[0] % cs.length])}.` : ''}` : 'No changes were recognised.'}${better && n ? ' Your best so far.' : ''}</p></div>`;
  if (current.page === 'piano') { renderPianoChanges(); $('piLive').scrollIntoView({ block: 'nearest' }); }
}
function finishClimb(run, S, text) {
  if (PI.run !== run) return;
  stopAll(); endPianoRun();
  const better = S.top && pianoBest('climb:tempo', S.top);
  PI.last = `<div class="done"><p class="done-n"><b>${S.top || S.bpm}</b> beats a minute</p><p>${S.top ? `The fastest tempo you held for four changes in a row. ${run.n} of 24 changes in time.` : `${run.n} of 24 changes in time. Practise them without the clock first.`}${better ? ' Your best so far.' : ''}</p></div>`;
  if (current.page === 'piano') { renderPianoChanges(); $('piLive').scrollIntoView({ block: 'nearest' }); }
}
// startSession has counted the time; a result with a number is saved with the minute it took
function logPiano(detail, seconds, value) { logSession('piano', detail.slice(0, 80), seconds, null, value); }

/* ================= GAMES ================= */
const gameLevel = id => Math.min(gameById(id).levels.length - 1, Math.max(0, (state.pianoLevels || {})[id] || 0));
function renderGames() {
  const best = pianoData().best;
  $('piBox').innerHTML = `<p class="lede">Play on your own piano, and the app hears you. Every game works with the microphone and with MIDI.</p>
    <div class="ex-grid">${PIANO_GAMES.map(g => { const b = g.levels.map((_, i) => best[`${g.id}:${i}`]).filter(x => x !== undefined); return `<a class="ex" href="#/piano/${g.id}"><b>${g.name}</b><span>${g.text}</span><span class="soft">${b.length ? `Best: ${Math.max(...b)}${GAME_UNIT[g.id]}` : 'Not played yet'}</span></a>`; }).join('')}</div>`;
}
const GAME_UNIT = { hunt: ' notes', copycat: ' notes', rain: ' chords', find: ' of 8', rhythm: ' of 8', pulse: '%', loud: ' of 12' };
function renderGame(id) {
  const g = gameById(id), lv = gameLevel(id), best = pianoData().best;
  $('piBox').innerHTML = `<p><a class="more" href="#/piano/games">All games</a></p><h2>${g.name}</h2><p class="lede">${g.text}</p>
    <div class="chips" role="group" aria-label="Level">${g.levels.map((t, i) => `<button data-level="${i}" aria-pressed="${i === lv}">${t}${best[`${id}:${i}`] !== undefined ? ` <small>${best[`${id}:${i}`]}${GAME_UNIT[id]}</small>` : ''}</button>`).join('')}</div>
    ${earBar()}<div class="btns"><button class="primary big" data-pi="start">${PI.last ? 'Play again' : 'Start'}</button></div><div id="piLive">${PI.last || ''}</div>`;
  renderEar();
}
// What a game shows. The drawn piano can be played too, when there is no real one at hand.
function gameStage(id, right, body, keys = true) {
  $('piBox').innerHTML = pianoStage(gameById(id).name, right, `${body}<p class="run-fb" id="piMsg" aria-live="polite"></p>${keys ? '<div class="scroll"><svg class="keys" id="piKeys" role="img" aria-label="Piano"></svg></div>' : ''}`);
  if (keys) renderKeys($('piKeys'), {});
  window.scrollTo(0, 0);
}
const say = t => { if ($('piMsg')) $('piMsg').innerHTML = t; };
const score = t => { if ($('piScore')) $('piScore').innerHTML = t; };
const livesText = n => `<span role="img" aria-label="${plural(n, 'life', 'lives')} left">${'●'.repeat(n)}${'○'.repeat(3 - n)}</span>`;
// Notes the app has played must stop before it can listen through the microphone
const quietIn = (sec, fn) => { const run = PI.run; run.to = setTimeout(() => { if (PI.run === run) { hush(); fn(); } }, sec * 1000); };
function endGame(id, value, text) {
  const run = PI.run, sec = (performance.now() - run.t0) / 1000, better = value > 0 && pianoBest(`${id}:${run.level}`, value);
  stopAll(); endPianoRun();
  if (sec >= 10) logPiano(`${gameById(id).name}: ${gameById(id).levels[run.level]}`, sec, value);
  PI.last = `<div class="done"><p class="done-n"><b>${value}</b>${GAME_UNIT[id]}</p><p>${text}${better ? ' Your best so far.' : ''}</p></div>`;
  if (current.page === 'piano') { renderGame(id); window.scrollTo(0, 0); }
}
async function startGame(id) {
  stopAll(); endPianoRun(); PI.last = null;
  const run = PI.run = { id, level: gameLevel(id), t0: performance.now(), n: 0, lives: 3 }, cfg = GAMES[id].ear(run);
  loadSamples('piano');
  const ready = await openEar(cfg);
  if (PI.run !== run) return;
  if (!ready) { PI.run = null; return renderGame(id); }
  GAMES[id].start(run);
}
const GAMES = {
  hunt: {
    ear: run => ({ wantAt: () => run.q ? { id: run.k, note: run.q.pc } : null, onResult(r) {
      if (!run.q || r.id !== run.k) return;
      if (r.ok) { run.n++; score(plural(run.n, 'note')); say('<b>Yes</b>'); GAMES.hunt.next(run); }
      else if (r.m !== undefined && r.m !== null) { run.miss++; say(heardText(r)); if (run.miss === 2) renderKeys($('piKeys'), { byPc: new Map([[run.q.pc, { role: 'root', label: run.q.label }]]) }); }
    } }),
    start(run) {
      gameStage('hunt', '0 notes', '<div class="time-bar"><i id="piTime"></i></div><div class="target" id="piTarget"></div>');
      run.k = 0; run.end = performance.now() + 60000; GAMES.hunt.next(run);
      run.iv = setInterval(() => { const left = run.end - performance.now(); if ($('piTime')) $('piTime').style.width = `${Math.max(0, left / 600)}%`; if (left <= 0) endGame('hunt', run.n, 'in one minute.'); }, 100);
    },
    next(run) {
      run.q = huntQuestion(run.level, run.q && run.q.pc); run.k++; run.miss = 0;
      $('piTarget').innerHTML = run.q.clef ? questionStaffSvg(run.q) : `<h2>${run.q.label}</h2>`;
      renderKeys($('piKeys'), {});
    }
  },
  copycat: {
    ear: run => ({ wantAt: () => run.open ? { id: run.k * 100 + run.at, note: run.tune[run.at] % 12 } : null, onResult(r) {
      if (!run.open || r.id !== run.k * 100 + run.at || (!r.ok && (r.m === undefined || r.m === null))) return;
      if (r.ok) {
        run.at++; GAMES.copycat.dots(run);
        if (run.at < run.tune.length) return;
        run.open = false; run.n = run.tune.length; score(`${plural(run.n, 'note')} ${livesText(run.lives)}`); say('<b>Yes.</b> One more note.');
        quietIn(0.9, () => GAMES.copycat.round(run, true));
      } else {
        run.open = false; run.lives--; score(`${plural(run.n, 'note')} ${livesText(run.lives)}`);
        if (!run.lives) return endGame('copycat', run.n, `The tune was ${run.tune.map(m => noteName(SHARP_NAMES[m % 12])).join(' ')}.`);
        say(`${heardText(r)} Listen once more.`); quietIn(1.2, () => GAMES.copycat.round(run, false));
      }
    } }),
    dots(run) { $('piTarget').innerHTML = `<div class="tune">${run.tune.map((_, i) => `<i class="${i < run.at ? 'ok' : ''}"></i>`).join('')}</div>`; },
    start(run) { gameStage('copycat', `0 notes ${livesText(3)}`, '<div class="target" id="piTarget"></div>'); run.tune = copyNext([], run.level); run.k = 0; GAMES.copycat.round(run, true); },
    round(run, more) {
      if (more) run.tune = copyNext(run.tune, run.level);
      run.k++; run.at = 0; run.open = false; GAMES.copycat.dots(run); say('Listen');
      const step = Math.max(0.4, 0.62 - run.tune.length * 0.02), sec = playEvents(run.tune.map((m, i) => ({ t: i * step, n: [m], d: step * 0.9 })), { inst: 'piano' });
      quietIn(sec + 0.25, () => { run.open = true; say('Your turn'); });
    }
  },
  rain: {
    ear: run => ({ wantAt: () => run.drops && run.drops.length ? { id: 'rain' + run.k, options: run.drops.map(d => ({ pcs: chordPcs(d.c), d })) } : null, onResult(r) {
      if (!r.ok) return say('Not one of the chords that are falling.');
      const d = r.o.d;
      if (!run.drops.includes(d)) return;
      run.drops = run.drops.filter(x => x !== d); run.k++; run.n++; d.el.classList.add('hit'); setTimeout(() => d.el.remove(), 350);
      score(`${plural(run.n, 'chord')} ${livesText(run.lives)}`); say(`<b>${symbolOf(d.c)}</b>`);
      if (!run.drops.length) run.nextAt = Math.min(run.nextAt, performance.now() + 500);
    } }),
    start(run) {
      gameStage('rain', `0 chords ${livesText(3)}`, '<div class="sky" id="piSky"></div>', false);
      Object.assign(run, { drops: [], k: 0, nextAt: performance.now() + 600, made: 0 });
      const step = now => {
        if (PI.run !== run || !$('piSky')) return;
        const sec = rainSeconds(run.n);
        if (now > run.nextAt && run.drops.length < 3) {
          const last = run.drops[run.drops.length - 1] || run.last;
          let c; do c = gameChord('rain', run.level, last && last.c); while (run.drops.some(d => symbolOf(d.c) === symbolOf(c)));
          const el = document.createElement('b');
          el.textContent = symbolOf(c); el.className = 'drop'; el.style.left = `${8 + (run.made * 37) % 70}%`; el.style.cssText += hueStyle(pcOf(c.root));
          $('piSky').appendChild(el); run.last = { c, el, from: now, sec }; run.drops.push(run.last); run.made++; run.nextAt = now + sec * 620;
        }
        for (const d of [...run.drops]) {
          const p = (now - d.from) / (d.sec * 1000);
          d.el.style.top = `${Math.min(1, p) * 100}%`; d.el.style.transform = `translateY(${-Math.min(1, p) * 100}%)`;
          if (p >= 1) { run.drops = run.drops.filter(x => x !== d); run.k++; run.lives--; d.el.classList.add('miss'); setTimeout(() => d.el.remove(), 500); score(`${plural(run.n, 'chord')} ${livesText(run.lives)}`); say(`${symbolOf(d.c)} is ${chordTones(d.c).map(t => t.name).join(', ')}.`); }
        }
        if (run.lives <= 0) return endGame('rain', run.n, 'caught before they landed.');
        run.raf = requestAnimationFrame(step);
      };
      run.raf = requestAnimationFrame(step);
    }
  },
  find: {
    ear: run => ({ wantAt: () => run.open ? { ...chordWant(run.c, run.k) } : null, onResult(r) {
      if (!run.open || r.id !== run.k) return;
      if (!r.ok) { run.tries++; say(`Not that one.${run.tries === 3 ? ` It is a ${chordType(run.c.q).id === 'min' ? 'minor' : 'major'} chord.` : ''}${run.tries === 5 ? ` The lowest note is ${noteName(run.c.root)}.` : ''}`); return; }
      run.open = false; if (run.tries < 3) run.n++;
      $('piTarget').innerHTML = `<h2>${symbolOf(run.c)}</h2>`; score(`${run.k} of 8`); say(run.tries ? `<b>There it is.</b> ${plural(run.tries + 1, 'try', 'tries')}.` : '<b>First try.</b>');
      quietIn(1.8, () => GAMES.find.next(run));
    } }),
    start(run) { gameStage('find', '1 of 8', '<div class="target" id="piTarget"></div><div class="run-btns"><button class="primary" data-pi="again">Hear it again</button><button class="ghost" data-pi="show">Show me</button></div>'); run.k = 0; GAMES.find.next(run); },
    next(run) {
      if (run.k === 8) return endGame('find', run.n, 'found within three tries.');
      run.k++; run.tries = 0; run.c = gameChord('find', run.level, run.c); score(`${run.k} of 8`); $('piTarget').innerHTML = '<h2>?</h2>'; GAMES.find.again(run);
    },
    again(run) { run.open = false; hush(); say('Listen'); const v = voiceChords([run.c])[0]; quietIn(playEvents([{ t: 0, n: [v.bass, ...v.right], d: 1.5 }], { inst: 'piano' }) + 0.3, () => { run.open = true; say('Find it on your piano'); }); },
    show(run) { run.open = false; run.tries = 9; hush(); $('piTarget').innerHTML = `<h2>${symbolOf(run.c)}</h2>`; const v = voiceChords([run.c])[0]; renderKeys($('piKeys'), { byMidi: pianoMarks([v.bass, ...v.right], chordTones(run.c)) }); say(`${symbolOf(run.c)} is ${chordTones(run.c).map(t => t.name).join(', ')}.`); quietIn(2.6, () => { renderKeys($('piKeys'), {}); GAMES.find.next(run); }); }
  },
  rhythm: {
    ear: run => ({ onStrike: t => run.strikes && run.strikes.push(t) }),
    start(run) {
      const bpm = [76, 80, 84][run.level], sec = 60 / bpm;
      gameStage('rhythm', '1 of 8', `${beatDots(4)}<div class="target" id="piTarget"></div>`);
      Object.assign(run, { strikes: [], bar: null });
      const line = ok => { $('piTarget').innerHTML = `<div class="rhythm-line">${run.bar.map((t, i) => `<i class="${ok ? (ok[i].ok ? 'ok' : 'no') : ''}" style="left:${t * 25}%"></i>`).join('')}</div>`; };
      startClock({ bpm: () => bpm, beats: () => 4, onBeat({ bar, beat }, when) {
        const k = Math.floor(bar / 3), part = bar % 3;   // count in and listen, play, answer
        if (k >= 8) { if (!beat) atTime(when, () => { if (PI.run === run) endGame('rhythm', run.n, 'rhythms played back right.'); }); return; }
        if (!beat && !part) run.bar = rhythmBar(run.level);
        // Silence before the player's bar, so the microphone is ready for the first note
        if (part === 0 && beat === 3 && !mayAccompany()) atTime(when + sec / 2 + 0.15, () => { if (PI.run === run) hush(); });
        if (part === 0) { clickAt(beat ? 'sub' : 'beat', when); run.bar.filter(t => Math.floor(t) === beat).forEach(t => playAt(67, when + (t - beat) * sec, 'piano', null, 0.8, 0.14)); }
        if (part === 1) { if (!beat) run.from = when; if (mayAccompany()) clickAt('sub', when); }
        if (part === 2 && !beat) atTime(when + 0.32, () => {
          if (PI.run !== run) return;
          const from = run.from, r = judgeStrikes(run.bar.map(t => from + t * sec), run.strikes.filter(t => t > from - 0.2 && t < from + 4 * sec - 0.1), 0.12, true), good = r.right === r.of && !r.extra;
          if (good) run.n++;
          line(r.hits); say(good ? '<b>Just like that.</b>' : r.extra && r.right === r.of ? `${plural(r.extra, 'note')} too many.` : `${r.right} of ${r.of} notes in place.`);
        });
        atTime(when, () => { if (PI.run !== run) return; showBeatDot(beat); if (beat) return; score(`${k + 1} of 8`); if (part === 0) { $('piTarget').innerHTML = '<h2>Listen</h2>'; say(''); } if (part === 1) $('piTarget').innerHTML = '<h2>Your turn</h2>'; });
      } });
    }
  },
  pulse: {
    ear: run => ({ onStrike: t => run.strikes && run.strikes.push(t) }),
    start(run) {
      const quiet = [2, 4, 8][run.level], bpm = 84, sec = 60 / bpm;
      gameStage('pulse', `${bpm} beats a minute`, `${beatDots(4)}<div class="target" id="piTarget"><h2>Play with the click</h2></div>`);
      run.strikes = [];
      startClock({ bpm: () => bpm, beats: () => 4, onBeat({ bar, beat }, when) {
        const silent = bar >= 2 && bar < 2 + quiet;
        if (bar === 2 && !beat) run.from = when;
        if (!silent && bar < 3 + quiet) clickAt(beat ? 'beat' : 'accent', when);
        if (bar === 3 + quiet && !beat) atTime(when, () => { if (PI.run === run) GAMES.pulse.finish(run, sec, quiet); });
        atTime(when, () => { if (PI.run !== run) return; if (bar < 2) showBeatDot(beat); else showBeatDot(-1); if (!beat && bar === 2) { $('piTarget').innerHTML = '<h2>Keep going</h2>'; } if (!beat && bar === 2 + quiet) $('piTarget').innerHTML = '<h2>Here is the click again</h2>'; });
      } });
    },
    finish(run, sec, quiet) {
      const r = steadyPulse(run.strikes.filter(t => t > run.from - 0.3 && t < run.from + quiet * 4 * sec - 0.1), sec);
      if (!r) return endGame('pulse', 0, 'I heard too few notes. Play one key on every beat.');
      endGame('pulse', r.score, `Your tempo was ${Math.round(60 / r.beat)} beats a minute, ${Math.abs(r.drift) < 0.01 ? 'just like the click' : r.drift > 0 ? 'a little slower than the click' : 'a little faster than the click'}. ${r.spread < 0.025 ? 'Very even.' : r.spread < 0.05 ? 'Quite even.' : 'The beats were uneven.'}`);
    }
  },
  loud: {
    ear: run => ({ onLevel(t, db) {
      if (run.stage < 2) {
        run.cal.push(db); say(`${run.cal.length} of 3`);
        if (run.cal.length === 3) { run[run.stage ? 'hi' : 'lo'] = middle(run.cal); run.cal = []; run.stage++; GAMES.loud.next(run); }
        return;
      }
      const steps = LOUD_NAMES[run.level].length, place = loudPlace(db, run.lo, run.hi), got = loudStep(place, steps);
      $('piGauge').style.left = `${place * 100}%`; $('piGauge').hidden = false;
      if (got === run.want) run.n++;
      say(got === run.want ? '<b>Just right.</b>' : got > run.want ? 'A little too loud.' : 'A little too soft.');
      run.k++; if (run.k > 12) return endGame('loud', run.n, 'at the right strength.');
      GAMES.loud.next(run);
    } }),
    start(run) { gameStage('loud', '', '<div class="target" id="piTarget"></div><div class="gauge" id="piScale" hidden></div>', false); Object.assign(run, { stage: 0, cal: [], k: 1 }); GAMES.loud.next(run); },
    next(run) {
      const names = LOUD_NAMES[run.level];
      if (run.stage < 2) { $('piTarget').innerHTML = `<h2>${run.stage ? 'Now as loud as you like' : 'Play as softly as you can'}</h2><p class="run-where">The same key, three times</p>`; return; }
      if (run.hi - run.lo < 6) { run.stage = 0; run.cal = []; GAMES.loud.next(run); return say('The two were almost the same. Try again, with a bigger difference.'); }
      if ($('piScale').hidden) { $('piScale').hidden = false; $('piScale').innerHTML = names.map(n => `<span>${n}</span>`).join('') + '<i id="piGauge" hidden></i>'; }
      run.want = pickFrom(notLast(names.map((_, i) => i), run.want), Math.random); score(`${run.k} of 12`);
      $('piTarget').innerHTML = `<h2>${names[run.want]}</h2>`; $$('#piScale span').forEach((x, i) => x.classList.toggle('want', i === run.want));
    }
  }
};

/* ================= THE PAGE ================= */
function renderPiano(sub) {
  $$('#page-piano .subtabs a').forEach(a => { if (a.dataset.sub === sub || (a.dataset.sub === 'games' && gameById(sub))) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (sub === 'comp') renderComp(); else if (sub === 'changes') renderPianoChanges(); else if (sub === 'games') renderGames(); else renderGame(sub);
}
PAGES.piano = {
  title: 'Piano',
  subs: ['comp', 'changes', 'games', ...PIANO_GAMES.map(g => g.id)],
  init() {
    STOP_HOOKS.push(() => {
      endSession(PI);
      // Stopped from outside while a pattern plays: another way to listen was chosen, for example
      if (PI.run && $('piGo')) { endPianoRun(); $('piHear').textContent = 'Hear it'; $('piGo').textContent = 'Play it, and get feedback'; $('piLive').innerHTML = ''; }
    });
    const box = $('piBox');
    box.addEventListener('click', e => {
      const b = e.target.closest('button'), s = compSet();
      if (!b) return;
      if (b.dataset.pi === 'quit') return quitPiano();
      if (b.dataset.pi === 'start') return startGame(current.sub);
      if (b.dataset.pi && PI.run && GAMES[PI.run.id] && GAMES[PI.run.id][b.dataset.pi]) return GAMES[PI.run.id][b.dataset.pi](PI.run);
      if (b.dataset.level !== undefined) { state.pianoLevels = { ...state.pianoLevels, [current.sub]: +b.dataset.level }; PI.last = null; save(); return renderGame(current.sub); }
      if (b.dataset.pat) { s.pat = b.dataset.pat; PI.last = null; save(); return quitPiano(); }
      if (b.closest('#piHands')) { s.hands = b.dataset.v; PI.last = null; save(); return quitPiano(); }
      if (b.id === 'piHear' || b.id === 'piGo') { if (PI.run && b.textContent === 'Stop') return quitPiano(); return startComp(b.id === 'piGo'); }
      if (b.dataset.chg) { state.changeText = b.dataset.chg; PI.last = null; save(); return renderPianoChanges(); }
      if (b.id === 'piSprint') return startPianoChanges('sprint');
      if (b.id === 'piClimb') return startPianoChanges('climb');
    });
    box.addEventListener('change', e => {
      const s = compSet(), t = e.target;
      if (t.id === 'piSrc') s.src = t.value; else if (t.id === 'piKey') s.key = t.value; else if (t.id === 'piChords') state.changeText = t.value; else return;
      PI.last = null; save(); quitPiano();
    });
    box.addEventListener('input', e => { if (e.target.id === 'piBpm') { compSet().bpm = +e.target.value; $('piBpmOut').textContent = e.target.value; save(); } });
  },
  render(sub) { PI.last = null; renderPiano(sub); },
  leave() { endPianoRun(); PI.last = null; },
  onKey(m) { earKey(m, new Set([m]), true); },
  onMidi(m, held, down) { earKey(m, held, down, MIDI.vel); },
  keys(e, sub, onBtn) {
    if (e.key === 'Escape' && PI.run) { e.preventDefault(); return quitPiano(); }
    if (e.key === ' ' && !onBtn) { const b = $('piBox').querySelector('[data-pi="start"], #piGo, #piSprint'); if (b) { e.preventDefault(); b.click(); } }
  }
};
