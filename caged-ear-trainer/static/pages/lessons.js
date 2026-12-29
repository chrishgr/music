// Finger numbers follow OPEN_CHORDS, from the lowest string to the highest.
const LESSON_FINGERS = {
  Em: '023000', E: '023100', Am: '002310', C: '032010',
  G: '320004', D: '000132', A: '001230', Dm: '000231'
};
const LESSONS = [
  ['Your first chord', ['Em'], 'Press the A and D strings just behind fret 2. Pick all six strings slowly. If a note buzzes, move closer to the fret. Lift your fingers and rebuild the shape.', 'All six strings ring clearly three times in a row.', 'tuner'],
  ['Hear major and minor', ['Em','E'], 'Keep fingers 2 and 3 still. Add finger 1 on the G string for E major. Sing the changing note before you lift that finger again.', 'I can hear and play the change without moving the other fingers.', 'practice/chord'],
  ['Your first change', ['Am','C'], 'Start on the A string. Keep fingers 1 and 2 down. Move only finger 3 between the G string at fret 2 and the A string at fret 3.', 'I can change eight times without missing beat one.', 'metronome'],
  ['Move the whole hand', ['G','D'], 'Strum all six strings for G and only the four thinnest for D. Aim finger 3 at the B string as you move to D. Practise the move silently first.', 'I can start each chord on the right string for four rounds.', 'chords'],
  ['Three chords in A', ['A','D','E','A'], 'Fit three fingertips behind fret 2 for A. Keep the high E string clear. Start on the A, D and low E strings respectively. Tap your foot through the two bars of A when the loop repeats.', 'I can keep a steady pulse through three rounds.', 'caged'],
  ['Minor chord changes', ['Am','Dm','Am','E'], 'For Dm, put finger 2 on G at fret 2, finger 3 on B at fret 3 and place finger 1 on the thinnest string at fret 1. Start Dm on the D string.', 'I can switch between all three shapes with clear high notes.', 'triads'],
  ['Play a pop progression', ['G','D','Em','C'], 'Play one bar per chord. Start with a single downstroke on beat one, then strum on all four beats. Try the same loop with just the clicks.', 'I can play four rounds without the guide chords.', 'progressions']
];

function initLessons() {
  const key = STORE + '-lessons';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  const done = new Set(LESSONS.map((_, i) => i).filter(i => saved?.done?.includes?.(i)));
  let index = Number.isInteger(saved?.index) && LESSONS[saved.index] ? saved.index : 0;
  let tempo = saved?.tempo >= 40 && saved.tempo <= 120 ? Number(saved.tempo) : 60;
  let running = false;
  function persist() {
    try { localStorage.setItem(key, JSON.stringify({ index, tempo, done: [...done] })); }
    catch { $('lessonStorage').textContent = 'Progress is available for this visit only.'; }
  }
  $('lessons').innerHTML = `
    <div class="lessonHead"><h2>First chords, step by step</h2><span id="lessonCount"></span></div>
    <label class="lbl" for="lessonPick">Choose a lesson</label>
    <select id="lessonPick"></select>
    <div class="lessonBody">
      <div><p id="lessonTip"></p>
        <p class="hint">Read left to right from thickest to thinnest string. Each space between horizontal lines is one fret, starting at the top. ○ open · × skip. Fingers: 1 index, 2 middle, 3 ring, 4 little.</p>
        <a class="more" href="#/tuner">Tune first</a> · <a class="more" id="lessonLink"></a>
      </div>
      <div><div id="lessonShapes"></div><p class="hint">Tap a shape to hear each string, then the chord. The numbers below show frets from low to high.</p></div>
    </div>
    <div class="lessonPlayer">
      <strong id="lessonCue"></strong>
      <div class="lessonControls">
        <button class="primary" id="lessonPlay">Play along</button>
        <label>Tempo <input type="range" min="40" max="120" step="5" id="lessonTempo"> <output id="lessonBpm" for="lessonTempo"></output></label>
        <label><input type="checkbox" id="lessonGuide" checked> Guide chords</label>
      </div>
      <small>Count in for four clicks. Strum on beat 1 of each bar and let it ring for four beats. The sequence repeats.</small>
    </div>
    <div class="lessonHead"><label><input type="checkbox" id="lessonDone"> <span id="lessonGoal"></span></label>
      <button id="lessonNext">Next lesson</button></div>
    <small id="lessonStorage">Progress saved in this browser.</small>`;
  const pick = $('lessonPick'), shapes = $('lessonShapes'), cue = $('lessonCue');
  const sequence = () => LESSONS[index][1];
  const grip = id => ({ strings: [0,1,2,3,4,5], frets: OPEN_CHORDS.find(c => c.id === id).f });
  function progress() {
    $('lessonCount').textContent = done.size + ' / ' + LESSONS.length + ' complete';
    pick.replaceChildren(...LESSONS.map(([title], i) => new Option((done.has(i) ? '✓ ' : '') + (i+1) + '. ' + title, i)));
    pick.value = index;
  }
  function reset() {
    running = false;
    $('lessonPlay').textContent = 'Play along';
    cue.textContent = sequence().join(' → ');
    for (const b of shapes.children) b.classList.remove('playing');
  }
  function show() {
    const [, chords, tip, goal, page] = LESSONS[index];
    progress();
    $('lessonTip').textContent = tip;
    $('lessonGoal').textContent = goal;
    $('lessonDone').checked = done.has(index);
    $('lessonNext').hidden = index === LESSONS.length - 1;
    $('lessonLink').href = '#/' + page;
    $('lessonLink').textContent = 'Explore ' + (HOME_CARDS.find(c => c.page === page) || { title: 'chord types by ear' }).title;
    shapes.innerHTML = [...new Set(chords)].map(id => {
      const p = grip(id);
      const frets = p.frets.map(f => f < 0 ? '×' : f).join(' ');
      return `<button class="box" data-grip="${id}"><b>${id}</b>${chordBoxSvg(p, [], undefined, LESSON_FINGERS[id])}<small>${frets}</small></button>`;
    }).join('');
    reset();
  }
  function choose(i) { stopAll(); index = i; show(); persist(); }
  pick.onchange = () => choose(+pick.value);
  $('lessonNext').onclick = () => choose(index + 1);
  $('lessonDone').onchange = e => {
    if (e.target.checked) done.add(index); else done.delete(index);
    progress(); persist();
  };
  shapes.onclick = e => {
    const b = e.target.closest('button');
    if (b) { stopAll(); arpeggio(grip(b.dataset.grip), 0, state.inst, 0.5); }
  };
  $('lessonTempo').value = tempo;
  $('lessonBpm').value = tempo + ' bpm';
  $('lessonTempo').oninput = e => {
    tempo = +e.target.value;
    $('lessonBpm').value = tempo + ' bpm';
    persist();
  };
  STOP_HOOKS.push(reset);
  $('lessonPlay').onclick = () => {
    if (running) return stopAll();
    stopAll();
    running = true;
    $('lessonPlay').textContent = 'Stop';
    const chords = sequence();
    startClock({ bpm: () => tempo, beats: () => 4, onBeat(info, when) {
      const { bar, beat } = info;
      const id = bar ? chords[(bar - 1) % chords.length] : null;
      clickBeat({}, info, when);
      if (id && !beat && $('lessonGuide').checked) strumAt(grip(id), when, state.inst);
      atTime(when, () => {
        cue.textContent = (id || 'Count in') + ' · ' + (beat+1) + ' / 4 → ' + chords[bar % chords.length];
        for (const b of shapes.children) b.classList.toggle('playing', b.dataset.grip === id);
      });
    }});
  };
  show();
}
