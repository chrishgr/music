/* Songs: from a chord chart to a song you know by heart. A song is its chart as text; harmony.js reads it, finds the key,
   says what each chord does and which parts repeat. Three views of a song: Understand, Play and By heart.
   Songs the user adds are kept in this browser (fretboard-songs), and so are the choices of key, capo and tempo. */
const SONG_STORE = 'fretboard-songs';
const SG = { tab: 'understand', pick: null, now: null, running: false, loop: 'all', step: 0, quiz: null, session: null, mic: null, draft: null, confirm: false, how: 'app', me: null, result: '' };
const songStore = (() => {
  let d = null;
  const read = () => {
    if (d) return d;
    try { d = JSON.parse(localStorage.getItem(SONG_STORE)); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.songs)) d = { songs: [], prefs: {} };
    d.songs = d.songs.filter(s => s && typeof s.id === 'string' && typeof s.chart === 'string').map(s => ({ ...s, title: String(s.title || 'Song') }));
    d.prefs = d.prefs && typeof d.prefs === 'object' ? d.prefs : {};
    return d;
  };
  return { get all() { return [...read().songs, ...SONG_LIBRARY]; }, get data() { return read(); }, write() { try { localStorage.setItem(SONG_STORE, JSON.stringify(read())); } catch (e) { /* optional */ } }, reset() { d = null; } };
})();
const songById = id => songStore.all.find(s => s.id === id);
const songPrefs = id => songStore.data.prefs[id] || (songStore.data.prefs[id] = {});
const isOwn = id => songStore.data.songs.some(s => s.id === id);

/* Everything the page needs to know about a song, in the key it is shown in */
function readSong(song) {
  const pr = songPrefs(song.id), parsed = parseChart(song.chart), ranked = findKey(parsed.sections);
  const found = ranked[0] || { root: 'C', mode: 'major' };
  const key = pr.key ? ranked.find(k => `${k.root} ${k.mode}` === pr.key) || found : found;
  const to = pr.to ? { root: pr.to, mode: key.mode } : key;
  const sections = pr.to && pr.to !== key.root ? transposeSong(parsed.sections, key, to) : parsed.sections;
  const chords = chordsOf(sections), unique = [];
  chords.forEach(c => { if (!unique.some(u => symbolOf(u) === symbolOf(c))) unique.push(c); });
  const flat = [];
  sections.forEach((s, si) => s.bars.forEach((bar, bi) => bar.forEach((c, ci) => flat.push({ c, si, bi, ci, n: bar.length }))));
  const patterns = songPatterns(sections, to), letterOf = patterns.seq.map(x => x.letter);
  const caps = capoChoices(unique), capo = pr.capo !== undefined && pr.capo <= 9 ? pr.capo : 0;
  return { song, key: to, original: key, ranked, sections, chords, unique, flat, patterns, letterOf, caps, capo, beats: song.beats || 4, bpm: pr.bpm || song.bpm || 96, problems: parsed.problems };
}
// The tune of a song that was hummed, moved to the key the song is shown in, or null
function songTune(S) {
  const t = cleanTune(S.song.tune);
  if (!t) return null;
  const by = mod(pcOf(S.key.root) - pcOf(S.original.root) + 6, 12) - 6, pc = pcOf(t.key.root) + by, root = keyName(pc, t.key.mode), notes = t.notes.map(n => ({ ...n, m: n.m + by }));
  return { notes, key: { root, mode: t.key.mode } };
}
function tuneHtml(S) {
  const t = songTune(S);
  if (!t) return '';
  const chords = S.sections.flatMap(s => s.bars).flatMap((b, i) => b.map((c, j) => ({ b: i, i: j, at: chordStart(j, b.length, S.beats), text: symbolOf(c) })));
  return `<section class="card-plain"><h3>The tune</h3><div class="btns"><button class="primary" id="sgTune">Play with chords</button><button class="ghost" data-stop>Stop</button><button class="ghost" id="sgHum">Change the notes</button></div>
    <div class="tune-wrap" id="sgStaff">${tuneSvg(t.notes, t.key, S.beats, { width: Math.max(280, $('sgBox').clientWidth), chords })}</div></section>`;
}
const shapeOf = (c, capo) => capo ? { ...c, root: spellShape(c.root, capo), ...(c.bass ? { bass: spellShape(c.bass, capo) } : {}) } : c;
const spellShape = (n, capo) => keyName(mod(pcOf(n) - capo, 12), 'major');
function songGrip(c, capo) {
  const p = gripFor(shapeOf(c, capo));
  return { ...p, frets: p.frets.map(f => f < 0 ? -1 : f + capo), lo: p.lo + capo, hi: p.hi + capo };
}
const useGuitar = () => state.mainInst === 'guitar';
const guitarSound = () => useGuitar() && state.inst !== 'piano';
const dueText = r => {
  if (!r) return '';
  const days = Math.ceil((r.due - Date.now()) / 864e5);
  return days <= 0 ? 'Ready to be repeated' : days === 1 ? 'Repeat tomorrow' : `Repeat in ${days} days`;
};
// Songs learned by heart that should be repeated today, for the front page
const songsDue = () => Object.entries(practiceData().songs).filter(([id, r]) => r.due <= Date.now() && songById(id)).map(([id, r]) => ({ song: songById(id), r }));

/* ================= THE LIST ================= */
function songCard(s) {
  const S = readSong(s), r = practiceData().songs[s.id];
  return `<a class="song-card" href="#/songs/${s.id}"><b>${esc(s.title)}</b><span>${esc(s.by || `${plural(S.patterns.bars, 'bar')}, ${plural(S.unique.length, 'chord')}`)}</span>${formHtml(S, { small: true })}<small>${keyText(S.key)}${r ? ` · ${Math.round(r.best * 100)}% by heart · ${dueText(r)}` : ''}</small></a>`;
}
function renderSongList() {
  const own = songStore.data.songs;
  $('sgBox').innerHTML = `
    <div class="ex-intro"><div><h2>Songs</h2><p class="lede">Put in the chords of a song. You see how it is built, what each chord does, and how little there is to remember. Then you play it with the chart, and without.</p></div>
      <div class="btns"><a class="primary big btn" href="#/songs/new">Add a song</a><a class="ghost big btn" href="#/hum">Hum a tune</a></div></div>
    ${own.length ? `<h3>Your songs</h3><div class="song-grid">${own.map(songCard).join('')}</div>` : ''}
    <h3>${own.length ? 'Songs to practise with' : 'Start with one of these'}</h3><div class="song-grid">${SONG_LIBRARY.map(songCard).join('')}</div>`;
}

/* ================= ADDING A SONG ================= */
const CHART_HELP = '[Verse]\nG D Em C x2\n\n[Chorus]\nC G | D Em | C D G';
function renderSongForm(id = null) {
  const s = id ? songById(id) : null;
  SG.draft = SG.draft || (s ? { title: s.title, chart: s.chart, bpm: s.bpm || 96, beats: s.beats || 4 } : { title: '', chart: '', bpm: 96, beats: 4 });
  $('sgBox').innerHTML = `
    <p><a class="more" href="#/songs/${id || 'all'}">${id ? 'Back to the song' : 'All songs'}</a></p>
    <h2>${id ? 'Change the song' : 'Add a song'}</h2>
    <form class="song-form" id="sgForm" autocomplete="off">
      <div class="field"><label class="lbl" for="sgTitle">Title</label><input id="sgTitle" maxlength="80" value="${esc(SG.draft.title)}" required></div>
      <div class="row2"><div class="field"><label class="lbl" for="sgBpm">Tempo (beats a minute)</label><input id="sgBpm" type="number" min="30" max="240" value="${SG.draft.bpm}"></div>
      <div class="field"><label class="lbl" for="sgBeats">Beats in a bar</label><select id="sgBeats">${[2, 3, 4, 6].map(n => `<option${n === SG.draft.beats ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="field"><label class="lbl" for="sgChart">Chords</label>
        <textarea id="sgChart" rows="12" spellcheck="false" placeholder="${esc(CHART_HELP)}">${esc(SG.draft.chart)}</textarea>
        <p class="hint">Each chord is one bar. Use bar lines for more than one chord in a bar: <code>| G D | Em |</code>. Write <code>x2</code> after a line to repeat it, and a name in brackets or with a colon for each part. You can paste a chart with lyrics: only the chords are kept.</p></div>
      <div id="sgPreview" aria-live="polite"></div>
      <div class="btns"><button class="primary" type="submit">${id ? 'Save' : 'Add the song'}</button>${id ? `<button class="ghost danger" type="button" id="sgDelete">${SG.confirm ? 'Click again to delete the song' : 'Delete the song'}</button>` : ''}</div>
    </form>`;
  previewSong();
}
function previewSong() {
  const box = $('sgPreview'), p = parseChart(SG.draft.chart);
  if (!p.sections.length) { box.innerHTML = SG.draft.chart.trim() ? '<p class="form-msg bad">No chords found yet. Write them like G, Em, D7 or F♯m.</p>' : ''; return; }
  const key = findKey(p.sections)[0], pat = songPatterns(p.sections, key);
  box.innerHTML = `<div class="preview"><p><b>${keyText(key)}</b>, ${plural(pat.bars, 'bar')} in ${plural(p.sections.length, 'part')}.</p>
    ${p.sections.map(s => `<p><span>${esc(s.name)}</span> ${s.bars.map(b => b.map(symbolOf).join(' ')).join(' | ')}</p>`).join('')}
    ${p.problems.length ? `<p class="form-msg bad">Not understood, and left out: ${p.problems.map(esc).join(', ')}</p>` : ''}</div>`;
}

/* ================= DRAWING A SONG ================= */
const LETTER_HUES = [250, 350, 160, 80, 300, 200, 30, 120];
const letterStyle = l => `--lh:${LETTER_HUES[(l.charCodeAt(0) - 65) % 8]}`;
function formHtml(S, { small = false } = {}) {
  return `<div class="form${small ? ' small' : ''}" role="img" aria-label="Form: ${esc(S.sections.map(s => s.name).join(', '))}">${S.sections.map((s, i) => `<i style="flex:${s.bars.length} 1 0;${letterStyle(S.letterOf[i])}" class="${SG.now && !small && SG.now.si === i ? 'now' : ''}" data-si="${i}">${small ? '' : `<b>${S.letterOf[i]}</b><span>${esc(s.name)}</span>`}</i>`).join('')}</div>`;
}
// The chart: a grid of bars for every part. hide(si, bi) leaves the chord to the memory.
function chartHtml(S, { hide = null, sub = 'roman' } = {}) {
  let n = -1;
  return `<div class="chart-song">${S.sections.map((s, si) => `<section class="part"><h4>${esc(s.name)} <span class="ltr" style="${letterStyle(S.letterOf[si])}">${S.letterOf[si]}</span></h4><div class="bars-grid">${s.bars.map((bar, bi) => `<div class="sbar" data-bar="${si}:${bi}">${bar.map((c, ci) => {
    n++;
    const x = explain(c, S.key, nextChord(S, n)), hidden = hide && hide(si, bi, s.bars.length);
    return `<button class="sch r-${x.role}${hidden ? ' hid' : ''}" data-n="${n}" aria-pressed="${SG.pick === n}"${hidden ? ' aria-label="Hidden chord, tap to look"' : ''}><b>${hidden ? '?' : symbolOf(sub === 'shape' ? shapeOf(c, S.capo) : c)}</b><small>${hidden ? '&nbsp;' : sub === 'shape' && S.capo ? symbolOf(c) : x.num}</small></button>`;
  }).join('')}</div>`).join('')}</div></section>`).join('')}</div>`;
}
const nextChord = (S, n) => S.flat[n + 1] ? S.flat[n + 1].c : null;
// One chord on the instrument: a grip, or a piano voicing
function chordCard(c, capo = 0, sub = '') {
  const sh = shapeOf(c, capo);
  const pic = useGuitar() ? chordBoxSvg(gripFor(sh), chordTones(sh)) : (() => { const v = voiceChords([c])[0]; return miniKeysSvg([v.bass, ...v.right], chordTones(c).concat(c.bass ? tonesOf(c.bass, ['1']).map(t => ({ ...t, role: 'other' })) : [])); })();
  return `<button class="box${useGuitar() ? '' : ' pv'}" data-chord="${esc(symbolOf(c))}">${pic}<b>${symbolOf(sh)}</b><small>${sub || (capo ? `sounds ${symbolOf(c)}` : chordTones(c).map(t => t.name).join(' '))}</small></button>`;
}
function chordPanel(S) {
  if (SG.pick === null || !S.flat[SG.pick]) return '<p class="hint">Tap a chord to hear it and see what it does.</p>';
  const c = S.flat[SG.pick].c, x = explain(c, S.key, nextChord(S, SG.pick));
  return `<div class="pick-panel r-${x.role}">${chordCard(c, 0)}<div><p class="role"><i></i>${CHORD_ROLES[x.role]}</p><h3>${symbolOf(c)} is ${x.num} in ${keyText(S.key)}</h3><p>${x.text}</p><p class="soft">${chordTones(c).map(t => `${t.name} is ${ivFmt(t.iv)}`).join(', ')}.</p></div></div>`;
}

/* ================= UNDERSTAND ================= */
function patternHtml(S, p) {
  const uses = [...new Set(p.sections.map(n => n.replace(/\s*\d+$/, '')))].join(' and ');
  return `<li><span class="ltr" style="${letterStyle(p.letter)}">${p.letter}</span><div><h4>${esc(uses)}${p.times > 1 ? `, ${p.bars.length} bars played ${p.times} times` : `, ${plural(p.bars.length, 'bar')}`}</h4>
    <p class="nums">${p.nums.map(n => `<span>${n}</span>`).join('')}</p>
    <p>${p.known ? `${p.known.name}, as in ${p.known.songs}.` : ''}${p.turn ? ` Same loop as ${p.turn.of}, started on ${p.turn.first}.` : ''}</p>
    <button class="ghost" data-hear="${p.letter}">Hear it</button></div></li>`;
}
function understandHtml(S) {
  const pat = S.patterns, roles = ['home', 'away', 'tension', 'colour'].filter(r => S.flat.some((f, i) => explain(f.c, S.key, nextChord(S, i)).role === r));
  return `${tuneHtml(S)}
    <section class="card-plain"><h3>${pat.learn < pat.bars ? `${pat.bars} bars, but only ${pat.learn} to remember` : `${plural(pat.bars, 'bar')} to remember`}</h3>
      ${formHtml(S)}<ol class="patterns">${pat.found.map(p => patternHtml(S, p)).join('')}</ol></section>
    <section class="card-plain"><h3>What each chord does</h3>
      <p class="roles">${roles.map(r => `<span class="r-${r}"><i></i>${CHORD_ROLES[r]}</span>`).join('')}</p>
      <div id="sgPanel">${chordPanel(S)}</div>${chartHtml(S)}</section>`;
}

/* ================= PLAY ================= */
const SONG_HOW = [['app', 'The app plays'], ['wait', 'I play, it waits for me'], ['time', 'I play in time']];
function playHtml(S) {
  const g = useGuitar(), sub = g && S.capo ? 'shape' : 'roman';
  return `
    ${g ? '' : `<div class="seg" id="sgHow" role="group" aria-label="Who plays">${SONG_HOW.map(([v, t]) => `<button data-v="${v}" aria-pressed="${SG.how === v}">${t}</button>`).join('')}</div>`}
    <div class="transport">
      <button class="primary big" id="sgPlay">${SG.running ? 'Stop' : 'Play'}</button>
      <div class="field"><label class="lbl" for="sgTempo">Tempo <output id="sgTempoOut">${S.bpm}</output></label><input type="range" id="sgTempo" min="40" max="180" value="${S.bpm}"></div>
      <div class="field"><label class="lbl" for="sgLoop">Repeat</label><select id="sgLoop"><option value="all">The whole song</option>${S.patterns.found.map(p => `<option value="${p.letter}"${SG.loop === p.letter ? ' selected' : ''}>Only ${p.letter}: ${esc(p.sections[0])}</option>`).join('')}</select></div>
      ${g ? `<div class="field"><label class="lbl" for="sgCapo">Capo</label><select id="sgCapo">${Array.from({ length: 8 }, (_, i) => `<option value="${i}"${S.capo === i ? ' selected' : ''}>${i ? `Fret ${i}` : 'None'}${S.caps.includes(i) ? ', open grips' : ''}</option>`).join('')}</select></div>` : ''}
      ${!g && SG.how === 'app' && !guitarSound() ? `<div class="field"><label class="lbl" for="sgPat">Accompaniment</label><select id="sgPat"><option value="">Plain chords</option>${COMP_PATTERNS.filter(p => p.beats === S.beats).map(p => `<option value="${p.id}"${songPrefs(S.song.id).pat === p.id ? ' selected' : ''}>${p.name}</option>`).join('')}</select></div>` : ''}
    </div>
    ${S.song.tune && SG.how === 'app' ? `<label class="check"><input type="checkbox" id="sgWithTune"${songPrefs(S.song.id).tune === false ? '' : ' checked'}> Play the tune you hummed too</label>` : ''}
    ${!g && SG.how !== 'app' ? `<p class="hint">${SG.how === 'wait' ? 'Play each chord when you are ready. The song waits until it is right, then moves on.' : 'Play each chord as it comes. A chord that lasts several bars only has to be played once.'} Any octave and any inversion will do.</p>${earBar()}` : ''}
    <p class="now-line" id="sgNow" aria-live="off"></p>
    <div id="sgResult">${SG.result}</div>
    <div class="boxes${g ? '' : ' pianos'}">${S.unique.map(c => chordCard(c, g ? S.capo : 0)).join('')}</div>
    ${chartHtml(S, { sub })}`;
}
function barsToPlay(S) {
  if (SG.loop !== 'all') {
    const si = S.letterOf.indexOf(SG.loop), p = S.patterns.found.find(x => x.letter === SG.loop);
    if (si >= 0) return S.sections[si].bars.slice(0, p.bars.length).map((bar, bi) => ({ bar, si, bi }));
  }
  return S.sections.flatMap((s, si) => s.bars.map((bar, bi) => ({ bar, si, bi })));
}
function playSong(S) {
  stopAll();
  const bars = barsToPlay(S), voiced = voiceChords(bars.flatMap(b => b.bar));
  let at = 0;
  bars.forEach(b => { b.v = voiced.slice(at, at += b.bar.length); });
  const pat = !useGuitar() && COMP_PATTERNS.find(p => p.id === songPrefs(S.song.id).pat && p.beats === S.beats), hits = pat ? compHits(bars.map(b => b.bar.map((c, i) => ({ c, v: b.v[i] }))), pat) : null;
  const tune = SG.loop === 'all' && SG.tab === 'play' && songPrefs(S.song.id).tune !== false ? songTune(S) : null;
  SG.running = true;
  loadSamples(state.inst);
  startSession(SG, 'song', S.song.title.slice(0, 80), S.bpm);
  const btn = $('sgPlay'); if (btn) btn.textContent = 'Stop';
  const tempo = () => songPrefs(S.song.id).bpm || S.bpm;
  startClock({ bpm: tempo, beats: () => S.beats, onBeat({ bar, beat, len }, when) {
    if (bar === 0) { clickAt(beat ? 'beat' : 'accent', when); atTime(when, () => { if ($('sgNow')) $('sgNow').textContent = `Count in: ${beat + 1}`; }); return; }
    const k = bar - 1;
    if (k >= bars.length && SG.loop === 'all') { if (!beat) atTime(when, () => { if (SG.running) stopAll(); }); return; }
    const B = bars[k % bars.length], n = B.bar.length;
    clickAt('sub', when);
    if (tune) { const from = (k * S.beats + beat) * 2; tune.notes.filter(x => x.t >= from && x.t < from + 2).forEach(x => playAt(x.m, when + (x.t - from) * len / 2, state.inst, null, 1, x.d * len / 2 * 0.97)); }
    const which = Math.min(n - 1, Math.floor(beat * n / S.beats)), first = beat === Math.ceil(which * S.beats / n), c = B.bar[which];
    if (guitarSound()) strumAt(songGrip(c, S.capo), when, state.inst, { gap: 0.014, vol: first ? 0.62 : 0.36 });
    else if (hits) hits.filter(h => h.bar === k % bars.length && Math.floor(h.t) === (k % bars.length) * S.beats + beat).forEach(h => h.notes.forEach(m => playAt(m, when + (h.t % 1) * len, 'piano', null, h.hand === 'L' ? 0.7 : 0.48, h.d * len * 0.95)));
    else {
      const v = B.v[which];
      if (first) playAt(v.bass, when, state.inst, null, 0.75, len * 1.9);
      v.right.forEach(m => playAt(m, when, state.inst, null, first ? 0.5 : 0.3, len * 0.95));
    }
    atTime(when, () => showBar(S, B, which, beat, bars[(k + 1) % bars.length], k + 1 >= bars.length && SG.loop === 'all'));
  } });
}
function showBar(S, B, which, beat, next, last) {
  SG.now = B;
  const box = $('sgBox');
  $$('.sbar.now', box).forEach(x => x.classList.remove('now'));
  const el = box.querySelector(`[data-bar="${B.si}:${B.bi}"]`);
  if (el) { el.classList.add('now'); if (!beat && (el.getBoundingClientRect().bottom > innerHeight - 90 || el.getBoundingClientRect().top < 60)) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  $$('.form i', box).forEach(x => x.classList.toggle('now', +x.dataset.si === B.si));
  const c = B.bar[which], hidden = SG.tab === 'heart' && hiddenAt(SG.step, B.si, B.bi, S.sections[B.si].bars.length);
  $$('.boxes [data-chord]', box).forEach(x => x.classList.toggle('playing', x.dataset.chord === symbolOf(c)));
  const show = x => symbolOf(useGuitar() ? shapeOf(x, S.capo) : x);
  if ($('sgNow')) $('sgNow').innerHTML = `${esc(S.sections[B.si].name)}: <b>${hidden ? '?' : show(c)}</b> beat ${beat + 1}${SG.tab === 'heart' ? '' : last ? ', then the end' : `, next ${show(next.bar[0])}`}`;
}

/* ---------- The user plays the song ----------
   The chords in order, with a chord that is repeated counted once: { c, at (beats from the start), len, spots } */
function songSteps(S) {
  const once = barsToPlay(S), bars = SG.loop === 'all' ? once : [...once, ...once], out = [];
  bars.forEach((B, k) => B.bar.forEach((c, ci) => {
    const n = B.bar.length, from = k * S.beats + Math.ceil(ci * S.beats / n), len = Math.ceil((ci + 1) * S.beats / n) - Math.ceil(ci * S.beats / n), last = out[out.length - 1], spot = { B, ci };
    if (last && symbolOf(last.c) === symbolOf(c)) { last.len += len; last.spots.push(spot); } else out.push({ c, at: from, len, spots: [spot], state: '' });
  }));
  return { steps: out, bars };
}
function markStep(p) {
  p.spots.forEach(({ B, ci }) => { const el = $('sgBox').querySelector(`[data-bar="${B.si}:${B.bi}"]`), b = el && el.children[ci]; if (b) { b.classList.remove('hit', 'late', 'missed'); if (p.state) b.classList.add(p.state); } });
}
async function songByMe(S) {
  stopAll(); SG.result = ''; if ($('sgResult')) $('sgResult').innerHTML = '';
  const { steps, bars } = songSteps(S), timed = SG.how === 'time', sec = 60 / S.bpm, me = SG.me = { steps, S, i: 0, t0: null, prev: null, began: null, wrong: 0, timed };
  $$('.sch', $('sgBox')).forEach(b => b.classList.remove('hit', 'late', 'missed'));
  const start = k => me.t0 + steps[k].at * sec, early = k => Math.min(0.35, steps[k].len * sec * 0.35);
  const ready = await openEar({
    wantAt(t) {
      if (!timed) return me.i < steps.length ? chordWant(steps[me.i].c, me.i) : null;
      if (me.t0 === null) return null;
      let k = steps.length - 1;
      while (k > 0 && t < start(k) - early(k)) k--;
      return t < start(k) - early(k) ? null : chordWant(steps[k].c, k);
    },
    onResult(r) {
      const p = steps[r.id];
      if (SG.me !== me || !p) return;
      if (timed) {
        if (p.state === 'hit' || p.state === 'late') return;
        if (!r.ok) { me.wrong++; if ($('sgHeard')) $('sgHeard').textContent = heardText(r); return; }
        p.off = r.t - start(r.id); p.state = Math.abs(p.off) <= Math.max(0.18, Math.min(0.3, sec * 0.35)) ? 'hit' : 'late'; markStep(p);
        if ($('sgHeard')) $('sgHeard').textContent = p.state === 'hit' ? 'In time' : p.off > 0 ? 'Right, but late' : 'Right, but early';
        return;
      }
      if (r.id !== me.i) return;
      if (!r.ok) { p.slip = true; me.wrong++; if ($('sgHeard')) $('sgHeard').textContent = heardText(r); return; }
      p.state = p.slip ? 'late' : 'hit'; markStep(p);
      if (me.prev !== null) { p.ms = (r.t - me.prev) * 1000; addChange(practiceData().piano.changes, steps[me.i - 1].c, p.c, p.ms); } else me.began = r.t;
      me.prev = r.t; me.i++;
      if (me.i === steps.length) return songDone(me);
      waitAt(me);
    }
  });
  if (SG.me !== me) return;
  if (!ready) { SG.me = null; drawTab(); return; }
  SG.running = true;
  startSession(SG, 'song', S.song.title.slice(0, 80), timed ? S.bpm : null);
  $('sgPlay').textContent = 'Stop';
  if (!timed) return waitAt(me);
  startClock({ bpm: () => S.bpm, beats: () => S.beats, onBeat({ bar, beat }, when) {
    const aloud = !bar || mayAccompany();
    if (!bar) { clickAt(beat ? 'beat' : 'accent', when); if (!beat) me.t0 = when + S.beats * sec; atTime(when, () => { if ($('sgNow')) $('sgNow').textContent = `Count in: ${beat + 1}`; }); return; }
    const k = bar - 1;
    if (k >= bars.length) { if (k === bars.length && beat === Math.min(1, S.beats - 1)) atTime(when + 0.3, () => { if (SG.me === me) songDone(me); }); return; }
    if (aloud) clickAt(beat ? 'sub' : 'beat', when);
    const B = bars[k], n = B.bar.length, which = Math.min(n - 1, Math.floor(beat * n / S.beats)), j = steps.findIndex(p => p.at === k * S.beats + beat);
    atTime(when, () => {
      if (SG.me !== me) return;
      const heard = $('sgHeard') ? $('sgHeard').textContent : '';
      showBar(S, B, which, beat, bars[(k + 1) % bars.length], k + 1 >= bars.length);
      if ($('sgNow')) $('sgNow').innerHTML += ` <span id="sgHeard">${j > -1 ? '' : heard}</span>`;
    });
    // The chord before has had its time, and the microphone a moment to decide
    if (j > 0) atTime(when + 0.9, () => { const p = steps[j - 1]; if (SG.me === me && !p.state) { p.state = 'missed'; markStep(p); } });
  } });
}
function waitAt(me) {
  const p = me.steps[me.i], { B, ci } = p.spots[0], next = me.steps[me.i + 1];
  showBar(me.S, B, ci, 0, B, false);
  $('sgNow').innerHTML = `${esc(me.S.sections[B.si].name)}: <b>${symbolOf(p.c)}</b>${next ? `, next ${symbolOf(next.c)}` : ', then the end'} <span id="sgHeard"></span>`;
}
function songDone(me) {
  const { steps, S, timed } = me, n = steps.length, count = s => steps.filter(p => p.state === s).length;
  steps.forEach(p => { if (!p.state) p.state = 'missed'; });
  const hit = count('hit'), late = count('late'), pct = Math.round(100 * (hit + (timed ? late * 0.5 : 0)) / n);
  const marks = steps.map(p => [p, p.state]), changes = steps.map((p, i) => ({ i, ms: p.ms || 0, state: p.state })).filter(x => x.i);
  // The change to practise: the slowest one, or the one that was missed most
  const bad = timed ? changes.filter(x => x.state !== 'hit') : [...changes].sort((a, b) => b.ms - a.ms), names = x => [symbolOf(steps[x.i - 1].c), symbolOf(steps[x.i].c)];
  const often = timed ? bad.map(x => [x, bad.filter(y => names(y).join() === names(x).join()).length]).sort((a, b) => b[1] - a[1])[0] : bad[0] && [bad[0]];
  stopAll(); savePractice();
  const best = practiceData().piano.best, key = 'song:' + S.song.id.slice(0, 40), better = timed && pct && !(best[key] >= pct);
  if (better) { best[key] = pct; savePractice(); }
  SG.result = `<div class="done"><p class="done-n"><b>${pct}%</b> ${timed ? 'in time' : 'right at the first try'}</p>
    <p>${timed ? `${hit} in time, ${late} right but early or late, ${count('missed')} missed, of ${plural(n, 'chord')}.${better ? ' Your best so far.' : ''}` : `${plural(n, 'chord')} in ${Math.round(me.prev - me.began)} seconds.`}</p>
    ${often ? `<p>${timed ? 'Most trouble' : 'Slowest'}: ${names(often[0]).join(' to ')}${timed ? '' : `, ${(often[0].ms / 1000).toFixed(1)} seconds`}. <button class="ghost" data-practise="${esc(names(often[0]).join(' '))}">Practise this change</button></p>` : ''}</div>`;
  drawTab();
  marks.forEach(([p, s]) => { p.state = s; markStep(p); });
  $('sgResult').scrollIntoView({ block: 'center' });
}

/* ================= BY HEART ================= */
const STEP_TEXT = ['Everything shown', 'Every other bar hidden', 'Only the first bar of four shown', 'Only the first bar of each part shown', 'Only the names of the parts'];
function heartHtml(S) {
  if (SG.quiz) return quizHtml(S);
  const r = practiceData().songs[S.song.id];
  return `
    <section class="card-plain"><h3>1. Play while chords disappear</h3>
      <p>Play the song at each step. When it goes well, take the next one. Tap a hidden chord to look.</p>
      <div class="steps" role="group" aria-label="How much is hidden">${STEP_TEXT.map((t, i) => `<button data-step="${i}" aria-pressed="${SG.step === i}"><b>${i + 1}</b><span>${t}</span></button>`).join('')}</div>
      <div class="transport"><button class="primary" id="sgPlay">${SG.running ? 'Stop' : 'Play along'}</button><p class="now-line" id="sgNow"></p></div>
      ${chartHtml(S, { hide: (si, bi, n) => hiddenAt(SG.step, si, bi, n) })}</section>
    <section class="card-plain"><h3>2. Test yourself</h3>
      <p>${r ? `Best so far ${Math.round(r.best * 100)}%. ${dueText(r)}.` : 'Build the song from memory, part by part. The app tells you when to repeat it, so it stays with you.'}</p>
      <button class="primary" id="sgQuiz">Start the test</button></section>`;
}
// The questions of a test: how the parts follow each other, then the chords of every pattern
function makeQuiz(S) {
  const qs = [], label = s => esc(s.name.replace(/\s*\d+$/, ''));
  const kinds = [...new Set(S.sections.map(label))];
  if (kinds.length > 1 && S.sections.length > 2 && S.sections.length <= 12) qs.push({ kind: 'form', title: 'Which parts does the song have, in order?', answer: S.sections.map(label), options: kinds.map(k => ({ id: k, label: k, hue: null })) });
  const extra = chordsInKey(S.key).filter(c => c.q !== 'dim' && !S.unique.some(u => symbolOf(u) === symbolOf(c)));
  const pool = [...S.unique, ...extra.slice(0, Math.max(0, Math.min(2, 8 - S.unique.length)))].sort((a, b) => mod(pcOf(a.root) - pcOf(S.key.root), 12) - mod(pcOf(b.root) - pcOf(S.key.root), 12));
  S.patterns.found.forEach(p => {
    const cs = p.bars.flat();
    qs.push({ kind: 'chords', letter: p.letter, title: `${p.sections[0]}: ${plural(p.bars.length, 'bar')}`, answer: cs.map(symbolOf), chords: cs, options: pool.map(c => ({ id: symbolOf(c), label: symbolOf(c), sub: roman(c, S.key), hue: mod(pcOf(c.root) - pcOf(S.key.root), 12), chord: c })) });
  });
  return { qs, i: 0, picks: [], done: [], checked: false };
}
function quizHtml(S) {
  const Z = SG.quiz;
  if (Z.i >= Z.qs.length) {
    const right = Z.done.reduce((n, d) => n + d.right, 0), of = Z.done.reduce((n, d) => n + d.of, 0), r = practiceData().songs[S.song.id];
    return `<div class="done"><p class="done-n"><b>${Math.round(100 * right / of)}%</b> from memory</p><h2>${right === of ? 'You know this song' : right / of >= 0.7 ? 'Almost there' : 'Play it a few more times first'}</h2><p>${dueText(r)}.</p>
      <div class="btns"><button class="primary" id="sgQuiz">Test again</button><button class="ghost" id="sgQuizEnd">Back to the song</button></div></div>`;
  }
  const q = Z.qs[Z.i];
  return `<div class="run"><div class="run-top"><button class="run-x" id="sgQuizEnd">End the test</button><p class="run-name">${Z.i + 1} of ${Z.qs.length}</p></div>
    <div class="run-ask"><h2>${q.kind === 'form' ? q.title : esc(q.title)}</h2><p class="run-where">${q.kind === 'chords' ? `${keyText(S.key)}. Tap or type the chords in order, or play them.` : ''}</p></div>
    <div class="slots">${q.answer.map((a, i) => {
      const has = i < Z.picks.length, ok = has && Z.picks[i] === a, o = has ? q.options.find(x => x.id === Z.picks[i]) : null;
      return `<span class="slot${has ? ' has' : ''}${Z.checked ? (ok ? ' ok' : ' no') : ''}" style="${o ? hueStyle(o.hue) : ''}"><b>${has ? Z.picks[i] : '&nbsp;'}</b>${Z.checked && !ok ? `<small>${a}</small>` : ''}</span>`;
    }).join('')}${!Z.checked && Z.picks.length ? '<button class="slot-back" id="sgUndo">Undo</button>' : ''}</div>
    ${q.kind === 'form' ? `<div class="picks">${q.options.map((o, i) => `<button class="pick" data-o="${i}"><b>${o.label}</b></button>`).join('')}</div>` : chimesHtml(q.options)}
    <p class="typed" id="sgTyped" aria-live="polite" hidden></p>
    <div class="run-fb" aria-live="polite">${Z.checked ? `<p class="verdict ${Z.done[Z.i].right === q.answer.length ? 'good' : 'bad'}">${Z.done[Z.i].right} of ${q.answer.length} right</p>` : ''}<p id="sgHeard"></p></div>
    <div class="run-btns">${Z.checked ? `<button class="primary" id="sgNext">${Z.i === Z.qs.length - 1 ? 'See the result' : 'Next part'}</button>` : `<button class="primary" id="sgCheck"${Z.picks.length === q.answer.length ? '' : ' disabled'}>Check</button>`}
      ${q.kind === 'chords' ? '<button class="ghost" id="sgHear">Hear this part</button>' : ''}${q.kind === 'chords' && !Z.checked ? `<button class="ghost" id="sgMic" aria-pressed="${!!SG.mic}">${SG.mic ? 'Stop listening' : `Answer with my ${useGuitar() ? 'guitar' : 'piano'}`}</button>` : ''}</div></div>`;
}
const sgTyper = makeTyper({
  box: 'sgTyped',
  opts: () => { const Z = SG.quiz, q = Z && Z.qs[Z.i]; return q && !Z.checked ? typedOptions(q.options) : null; },
  many: () => true,
  pick(i) { const o = SG.quiz.qs[SG.quiz.i].options[i]; if (o.chord) { stopAll(); playEvents(chordSound([o.chord], 1.1)); } quizPick(o.id); }
});
function quizPick(id) {
  const Z = SG.quiz, q = Z && Z.qs[Z.i];
  if (!q || Z.checked || Z.picks.length >= q.answer.length) return false;
  Z.picks.push(id);
  drawTab();
  return true;
}
function quizCheck(S) {
  const Z = SG.quiz, q = Z.qs[Z.i];
  if (Z.checked || Z.picks.length !== q.answer.length) return;
  const right = q.answer.filter((a, i) => a === Z.picks[i]).length;
  Z.checked = true; Z.done.push({ right, of: q.answer.length });
  logAttempt('song_recall', `${S.song.title.slice(0, 55)}: ${q.kind === 'form' ? 'form' : 'part ' + q.letter}`, `${right} of ${q.answer.length} right`, right === q.answer.length);
  if (Z.i === Z.qs.length - 1) {
    const d = practiceData(), of = Z.done.reduce((n, x) => n + x.of, 0);
    d.songs[S.song.id] = nextReview(d.songs[S.song.id], Z.done.reduce((n, x) => n + x.right, 0) / of, Date.now());
    savePractice();
  }
  stopSongMic(); drawTab();
  if (q.chords) { stopAll(); playEvents(chordSound(q.chords, 0.8)); }
}
/* The guitar through the microphone: a chord counts when the same notes are heard three times running, and it fits one of
   the chords to choose from. The next one is taken when the strings have been struck again. */
const chordFrom = (midis, options) => {
  const pcs = [...new Set(midis.map(m => m % 12))];
  if (pcs.length < 2) return null;
  const fits = options.map(o => { const want = chordPcs(o.chord), hit = want.filter(p => pcs.includes(p)).length; return { o, score: hit / want.length - 0.34 * pcs.filter(p => !want.includes(p)).length, hit }; }).filter(x => x.hit >= Math.min(3, chordPcs(x.o.chord).length)).sort((a, b) => b.score - a.score);
  return fits.length && fits[0].score > 0.6 && (fits.length === 1 || fits[0].score > fits[1].score + 0.05) ? fits[0].o : null;
};
// The piano has its own recognition, in listening.js
async function startPianoMic() {
  const run = SG.mic = { ear: true };
  const ready = await openEar({
    mic: true,
    wantAt() { const Z = SG.quiz, q = Z && Z.qs[Z.i]; return q && q.kind === 'chords' && !Z.checked && Z.picks.length < q.answer.length ? { id: `${Z.i}:${Z.picks.length}`, options: q.options.map(o => ({ ...chordWant(o.chord), o })) } : null; },
    onResult(r) { if (r.ok) { quizPick(r.o.o.id); if ($('sgHeard')) $('sgHeard').textContent = `Heard ${r.o.o.label}`; } else if ($('sgHeard')) $('sgHeard').textContent = 'I did not catch that one. Play it once more.'; }
  });
  if (SG.mic !== run) return;
  if (!ready) SG.mic = null;
  drawTab();
  if ($('sgHeard')) $('sgHeard').textContent = ready ? 'Listening…' : EAR.trouble;
}
async function startSongMic() {
  if (!useGuitar()) return startPianoMic();
  const run = SG.mic = { stream: null, timer: null };
  try {
    const c = ctx(), stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false } });
    if (SG.mic !== run) { stream.getTracks().forEach(t => t.stop()); return; }
    run.stream = stream;
    const an = c.createAnalyser(); an.fftSize = 16384; an.smoothingTimeConstant = 0.1;
    c.createMediaStreamSource(stream).connect(an);
    const spec = new Float32Array(8192), wave = new Float32Array(2048);
    let same = 0, last = null, level = 0, armed = true;
    run.timer = setInterval(() => {
      const Z = SG.quiz, q = Z && Z.qs[Z.i];
      if (!q || q.kind !== 'chords' || Z.checked || audio.live.length) return;
      an.getFloatTimeDomainData(wave);
      const now = signalLevel(wave);
      if (now > level * 1.6 && now > 0.012) { armed = true; same = 0; }        // struck again
      level = level * 0.7 + now * 0.3;
      if (now < 0.006 || !armed) return;
      an.getFloatFrequencyData(spec);
      const o = chordFrom(guitarPeaks(spec, c.sampleRate), q.options);
      same = o && last === o.id ? same + 1 : 0; last = o ? o.id : null;
      if ($('sgHeard')) $('sgHeard').textContent = o ? `Heard ${o.label}` : 'Listening…';
      if (o && same >= 4) { armed = false; same = 0; quizPick(o.id); }
    }, 65);
    drawTab();
  } catch (e) { SG.mic = null; drawTab(); if ($('sgHeard')) $('sgHeard').textContent = 'The microphone is not available. Allow it in the browser, or tap the chords.'; }
}
function stopSongMic() {
  const m = SG.mic; SG.mic = null;
  if (!m) return;
  if (m.ear) return closeEar();
  clearInterval(m.timer);
  if (m.stream) m.stream.getTracks().forEach(t => t.stop());
}

/* ================= THE PAGE ================= */
const SONG_TABS = [['understand', 'Understand'], ['play', 'Play'], ['heart', 'By heart']];
const songNow = () => { const s = songById(current.sub); return s ? readSong(s) : null; };
function drawTab() {
  const S = songNow(), box = $('sgTab');
  if (!S || !box) return;
  if (SG.tab !== 'play') SG.result = '';
  box.innerHTML = SG.tab === 'understand' ? understandHtml(S) : SG.tab === 'play' ? playHtml(S) : heartHtml(S);
  renderEar();
}
function renderSong() {
  const S = songNow();
  if (!S) { go('songs', 'all'); return; }
  if (!S.sections.length) { $('sgBox').innerHTML = `<h2>${esc(S.song.title)}</h2><p class="lede">There are no chords in this song yet.</p><p><button class="ghost" id="sgEdit">Change the song</button></p>`; return; }
  const pr = songPrefs(S.song.id);
  $('sgBox').innerHTML = `
    <p><a class="more" href="#/songs/all">All songs</a></p>
    <div class="song-head"><div><h2>${esc(S.song.title)}</h2>${S.song.by ? `<p class="lede">${esc(S.song.by)}</p>` : ''}</div>
      <div class="controls">
        <div class="field"><label class="lbl" for="sgKey">Key it is written in</label><select id="sgKey">${S.ranked.slice(0, 5).concat(S.ranked.slice(0, 5).some(k => k.root === S.original.root && k.mode === S.original.mode) ? [] : [S.original]).map((k, i) => `<option value="${k.root} ${k.mode}"${k.root === S.original.root && k.mode === S.original.mode ? ' selected' : ''}>${keyText(k)}${i ? '' : ', most likely'}</option>`).join('')}</select></div>
        <div class="field"><label class="lbl" for="sgTo">Show and play it in</label><select id="sgTo">${(S.key.mode === 'minor' ? MINOR_ROOTS : ROOTS).map(r => `<option value="${r}"${pcOf(r) === pcOf(S.key.root) ? ' selected' : ''}>${keyText({ root: r, mode: S.key.mode })}</option>`).join('')}</select></div>
        ${isOwn(S.song.id) ? '<button class="ghost" id="sgEdit">Change the song</button>' : '<button class="ghost" id="sgCopy">Make my own copy</button>'}
      </div></div>
    <div class="subtabs" role="group" aria-label="Views of the song" id="sgTabs">${SONG_TABS.map(([v, t]) => `<button data-v="${v}" aria-pressed="${SG.tab === v}">${t}</button>`).join('')}</div>
    <div id="sgTab"></div>`;
  drawTab();
}
const newSongId = () => 's' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
PAGES.songs = {
  title: 'Songs',
  get subs() { return ['all', 'new', ...songStore.all.map(s => s.id), ...songStore.data.songs.map(s => s.id + '-edit')]; },
  init() {
    STOP_HOOKS.push(() => {
      endSession(SG);
      if (SG.me) { SG.me = null; closeEar(); }
      if (!SG.running) return;
      SG.running = false; SG.now = null;
      $$('#sgBox .now, #sgBox .playing').forEach(x => x.classList.remove('now', 'playing'));
      if ($('sgPlay')) $('sgPlay').textContent = SG.tab === 'heart' ? 'Play along' : 'Play';
      if ($('sgNow')) $('sgNow').textContent = '';
    });
    const box = $('sgBox');
    box.addEventListener('submit', e => {
      e.preventDefault();
      const d = songStore.data, dr = SG.draft, p = parseChart(dr.chart), edit = current.sub.endsWith('-edit') ? current.sub.slice(0, -5) : null;
      if (!p.sections.length) { previewSong(); $('sgChart').focus(); return; }
      const out = { title: dr.title.trim().slice(0, 80) || 'Song', chart: dr.chart.slice(0, 20000), bpm: Math.max(30, Math.min(240, +dr.bpm || 96)), beats: +dr.beats || 4 };
      let id = edit;
      if (edit) Object.assign(d.songs.find(s => s.id === edit), out); else { id = newSongId(); d.songs.unshift({ id, ...out }); }
      if (edit) d.prefs[edit] = {};
      songStore.write(); SG.draft = null; SG.tab = 'understand'; SG.pick = null;
      go('songs', id);
    });
    box.addEventListener('input', e => {
      const t = e.target, map = { sgTitle: 'title', sgChart: 'chart', sgBpm: 'bpm', sgBeats: 'beats' };
      if (map[t.id] && SG.draft) { SG.draft[map[t.id]] = t.id === 'sgBpm' || t.id === 'sgBeats' ? +t.value : t.value; if (t.id === 'sgChart') previewSong(); }
      if (t.id === 'sgTempo') { songPrefs(current.sub).bpm = +t.value; $('sgTempoOut').textContent = t.value; if (SG.session) SG.session.bpm = +t.value; }
    });
    box.addEventListener('change', e => {
      const t = e.target, pr = ['sgKey', 'sgTo', 'sgCapo', 'sgTempo', 'sgLoop', 'sgPat', 'sgWithTune'].includes(t.id) ? songPrefs(current.sub) : null;
      if (!pr) return;
      if (t.id === 'sgTempo') { songStore.write(); return; }
      stopAll(); SG.quiz = null; SG.result = ''; stopSongMic();
      if (t.id === 'sgPat') pr.pat = t.value;
      if (t.id === 'sgWithTune') pr.tune = t.checked;
      if (t.id === 'sgKey') { pr.key = t.value; delete pr.to; delete pr.capo; }
      if (t.id === 'sgTo') { pr.to = t.value; delete pr.capo; }
      if (t.id === 'sgCapo') pr.capo = +t.value;
      if (t.id === 'sgLoop') SG.loop = t.value;
      songStore.write();
      if (['sgCapo', 'sgLoop', 'sgPat', 'sgWithTune'].includes(t.id)) drawTab(); else renderSong();
      if ($(t.id)) $(t.id).focus({ preventScroll: true });
    });
    box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const S = songNow();
      if (b.id === 'sgEdit') { SG.draft = null; SG.confirm = false; return go('songs', current.sub + '-edit'); }
      if (b.id === 'sgDelete') {
        if (!SG.confirm) { SG.confirm = true; b.textContent = 'Click again to delete the song'; return; }
        const id = current.sub.slice(0, -5), d = songStore.data;
        d.songs = d.songs.filter(s => s.id !== id); delete d.prefs[id]; delete practiceData().songs[id]; savePractice(); songStore.write(); SG.draft = null; SG.confirm = false;
        return go('songs', 'all');
      }
      if (!S) return;
      if (b.id === 'sgCopy') { const id = newSongId(); songStore.data.songs.unshift({ id, title: S.song.title.slice(0, 73) + ' (copy)', chart: S.song.chart, bpm: S.bpm, beats: S.beats, ...(S.song.tune ? { tune: S.song.tune } : {}) }); songStore.write(); SG.draft = null; return go('songs', id + '-edit'); }
      if (b.closest('#sgTabs')) { stopAll(); stopSongMic(); SG.tab = b.dataset.v; SG.quiz = null; SG.pick = null; return renderSong(); }
      if (b.id === 'sgPlay') return SG.running || SG.me ? stopAll() : SG.tab === 'play' && SG.how !== 'app' && !useGuitar() ? songByMe(S) : playSong(S);
      if (b.closest('#sgHow')) { stopAll(); SG.how = b.dataset.v; SG.result = ''; return drawTab(); }
      if (b.dataset.practise) { state.changeText = b.dataset.practise; save(); return go('piano', 'changes'); }
      if (b.id === 'sgHum') return openHum(S.song);
      if (b.id === 'sgTune') {
        stopAll();
        const t = songTune(S), evs = tuneEvents(t.notes, S.bpm, S.sections.flatMap(s => s.bars).map(b => ({ chords: b })), S.beats);
        return void playEvents(evs, { onEvent: i => { if (evs[i].k !== undefined) lightTune($('sgStaff'), evs[i].k); } });
      }
      if (b.id === 'sgQuiz') { stopAll(); SG.quiz = makeQuiz(S); sgTyper.reset(); drawTab(); window.scrollTo(0, 0); return; }
      if (b.id === 'sgQuizEnd') { stopAll(); stopSongMic(); SG.quiz = null; return drawTab(); }
      if (b.id === 'sgUndo') { SG.quiz.picks.pop(); return drawTab(); }
      if (b.id === 'sgCheck') return quizCheck(S);
      if (b.id === 'sgNext') { stopAll(); sgTyper.reset(); SG.quiz.i++; SG.quiz.picks = []; SG.quiz.checked = false; return drawTab(); }
      if (b.id === 'sgHear') { stopAll(); return playEvents(chordSound(SG.quiz.qs[SG.quiz.i].chords, 0.95)); }
      if (b.id === 'sgMic') { stopAll(); if (SG.mic) { stopSongMic(); drawTab(); } else startSongMic(); return; }
      if (b.dataset.o !== undefined && SG.quiz) { const o = SG.quiz.qs[SG.quiz.i].options[+b.dataset.o]; if (o.chord) { stopAll(); playEvents(chordSound([o.chord], 1.1)); } return void quizPick(o.id); }
      if (b.dataset.step !== undefined) { SG.step = +b.dataset.step; SG.pick = null; if (SG.running) { $$('[data-step]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); $$('.chart-song', box).forEach(x => { x.outerHTML = chartHtml(S, { hide: (si, bi, n) => hiddenAt(SG.step, si, bi, n) }); }); } else drawTab(); return; }
      if (b.dataset.hear) { stopAll(); const p = S.patterns.found.find(x => x.letter === b.dataset.hear); return playEvents(chordSound(p.bars.flat(), 0.95)); }
      if (b.dataset.chord) { const c = S.unique.find(x => symbolOf(x) === b.dataset.chord) || S.flat[SG.pick].c; if (!SG.running) stopAll(); return useGuitar() && SG.tab === 'play' ? strum(songGrip(c, S.capo)) : playEvents(chordSound([c], 1.6)); }
      if (b.dataset.n !== undefined) {
        const c = S.flat[+b.dataset.n].c;
        if (b.classList.contains('hid')) { b.classList.remove('hid'); b.querySelector('b').textContent = symbolOf(c); return; }
        SG.pick = +b.dataset.n;
        if (!SG.running) { stopAll(); playEvents(chordSound([c], 1.6)); }
        $$('.sch', box).forEach(x => x.setAttribute('aria-pressed', x === b));
        if ($('sgPanel')) $('sgPanel').innerHTML = chordPanel(S);
      }
    });
    window.addEventListener('pagehide', stopSongMic);
  },
  render(sub) {
    if (sub === 'all') return renderSongList();
    if (sub === 'new') return renderSongForm();
    if (sub.endsWith('-edit')) return renderSongForm(sub.slice(0, -5));
    state.songId = sub;
    renderSong();
  },
  leave() { stopSongMic(); SG.quiz = null; SG.pick = null; SG.draft = null; SG.confirm = false; SG.loop = 'all'; SG.step = 0; SG.result = ''; },
  onMidi(m, held, down) {
    if (SG.me) return earKey(m, held, down, MIDI.vel);
    const Z = SG.quiz, q = Z && Z.qs[Z.i];
    if (!q || q.kind !== 'chords' || Z.checked) return;
    const pcs = new Set([...held].map(x => x % 12)), o = q.options.find(x => { const w = chordPcs(x.chord); return w.length === pcs.size && w.every(p => pcs.has(p)); });
    if (o) quizPick(o.id);
  },
  keys(e, sub, onBtn) {
    if (SG.quiz) {
      if (sgTyper.key(e)) { e.preventDefault(); return; }
      if (/^[1-9]$/.test(e.key)) { const b = $('sgBox').querySelector(`[data-o="${e.key - 1}"]`); if (b) { e.preventDefault(); b.click(); } return; }
      if (e.key === 'Backspace' && $('sgUndo')) { e.preventDefault(); $('sgUndo').click(); return; }
      if (e.key === 'Enter' && !onBtn) { const b = $('sgNext') || $('sgCheck'); if (b && !b.disabled) { e.preventDefault(); b.click(); } return; }
    }
    if (e.key === ' ' && !onBtn && $('sgPlay')) { e.preventDefault(); $('sgPlay').click(); }
  }
};
