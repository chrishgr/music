/* Today, the front page: the key of the day to play with, today's session, the songs to repeat and the next lesson.
   Tools: one card per page. In piano mode the guitar pages (CAGED, Triads, Jam) have no card, and the cards that
   differ say what the page does on the piano (piano). */
const HOME_CARDS = [
  { page: 'piano', title: 'Piano', text: 'Accompaniment patterns, timed chord changes and games on your own piano. The app listens through the microphone or a cable.' },
  { page: 'jam', title: 'Jam', text: 'Find a scale from notes you play, then improvise over a backing band with live microphone feedback.' },
  { page: 'scales', title: 'Scales', text: 'Ten scales and modes on the whole neck or one position at a time, with the chords that belong to each scale.',
    piano: 'Ten scales and modes, played up and down the keyboard over one or two octaves, with the chords that belong to each scale.' },
  { page: 'chords', title: 'Chords', text: 'Fourteen chord types with grips you can play. Click a chord diagram to hear the grip and see it on the neck and the piano.',
    piano: 'Fourteen chord types with piano voicings: root position, every inversion and both hands. Click a voicing to hear it.' },
  { page: 'caged', title: 'CAGED', text: 'The five CAGED shapes for major, minor, 7, m7 and maj7 chords, what changes from the major shapes, and practice.' },
  { page: 'triads', title: 'Triads', text: 'Three-note chords and their inversions from any open chord, with a capo. Explore them or practise them.' },
  { page: 'progressions', title: 'Progressions', text: 'Well-known chord progressions in any key, and the Acoustic Indie Folk-Pop style with its typical spices. A capo helper shows which shapes to play, and Play along strums them in time.',
    piano: 'Well-known chord progressions in any key, and the Acoustic Indie Folk-Pop style. Each chord moves to the nearest inversion, and Play along plays them in time.' },
  { page: 'metronome', title: 'Metronome', text: 'A plain metronome with tap tempo, and eight well-known exercises for timing, speed and chord changes.' },
  { page: 'tuner', title: 'Tuner', text: 'Tune the guitar with the microphone, hit a note with your voice or instrument, or guess a note by ear.' }
];
PAGES.tools = {
  title: 'Tools',
  render() {
    const piano = pianoMode();
    $('homeCards').innerHTML = HOME_CARDS.filter(c => !(piano && GUITAR_PAGES.includes(c.page))).map(c =>
      `<a class="card" href="#/${c.page}"><h3>${c.title}</h3><p>${piano && c.piano ? c.piano : c.text}</p></a>`).join('');
  }
};

/* The bars at the top are the notes of today's key. Every day has its own, so all twelve come round. */
const HOME_KEYS = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab', 'B', 'Db', 'F#'];
const homeKey = () => ({ root: HOME_KEYS[Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5) % 12], mode: 'major' });
const HOME_STEPS = ['1', '2', '3', '4', '5', '6', '7', '8'];
function homeHero() {
  const key = homeKey(), chords = chordsInKey(key);
  return `<div class="hero">
    <div class="hero-text"><h1>Hear it, name it, play it</h1><p>Today’s key is ${keyText(key)}. Tap a bar to hear the note, and the chord that is built on it.</p>
      <div class="seg" id="heroMode" role="group" aria-label="What the bars play"><button data-v="note" aria-pressed="${HM.mode === 'note'}">Notes</button><button data-v="chord" aria-pressed="${HM.mode === 'chord'}">Chords</button></div></div>
    ${chimesHtml(HOME_STEPS.map((d, i) => ({ id: d, label: HM.mode === 'chord' ? symbolOf(chords[i % 7]) : noteName(spellRaw(key.root, d)), sub: HM.mode === 'chord' ? chords[i % 7].num : ivFmt(d), hue: semis(d) })))}
  </div>`;
}
const HM = { mode: 'note' };
function heroPlay(i) {
  const key = homeKey(), base = tonicMidi(key.root), d = HOME_STEPS[i];
  if (HM.mode === 'note') play(base + semis(d), 0, state.inst);
  else { const iv = chordType(chordsInKey(key)[i % 7].q).iv.map(semis); stopAll(); playEvents([{ t: 0, n: [base + semis(d) - 24, ...iv.map(x => base - 12 + semis(d) + x)], d: 1.6, v: 0.8 }]); }
}
function homeToday() {
  const d = todayPlan(), n = d.plan.length, done = Math.min(d.done, n), all = done >= n;
  return `<section class="today"><div class="today-head"><div><h2>${all ? 'Today’s session is done' : 'Today’s session'}</h2><p>${all ? 'Come back tomorrow for a new one, or go once more.' : done ? `${done} of ${n} parts done. About ${(n - done) * 2} minutes left.` : 'Four short parts, about eight minutes. It is made from what you need most.'}</p></div>
      <a class="primary big btn" href="#/practice/today">${all ? 'Go once more' : done ? 'Continue' : 'Start'}</a></div>
    <ol class="plan">${d.plan.map((b, i) => { const x = practiceById(b.ex); return `<li class="${i < done ? 'did' : ''}"><a href="#/practice/${b.ex}"><b>${x.name}</b><span>${x.levels[b.level].name}</span>${i < done ? '<em>Done</em>' : ''}</a></li>`; }).join('')}</ol></section>`;
}
function homeRow() {
  const due = songsDue(), left = lessonsLeft()[0], last = songById(state.songId);
  return `<section class="home-box"><h3>Songs</h3>${due.length ? `<p>Ready to be repeated, so you do not forget them:</p><ul class="plain">${due.slice(0, 4).map(x => `<li><a class="more" href="#/songs/${x.song.id}">${esc(x.song.title)}</a></li>`).join('')}</ul>`
      : `<p>See how a song is built, play it with the chart, and learn it by heart.</p>${last ? `<ul class="plain"><li><a class="more" href="#/songs/${last.id}">${esc(last.title)}</a></li></ul>` : ''}`}<div class="btns"><a class="ghost btn" href="#/songs/new">Add a song</a><a class="ghost btn" href="#/hum">Hum a tune</a></div></section>
    <section class="home-box"><h3>${left ? 'Next lesson' : 'Lessons'}</h3>${left ? `<p><b>${left.title}</b><br>${left.text}</p><a class="ghost btn" href="#/learn/${left.id}">Open the lesson</a>` : '<p>You have been through them all.</p><a class="ghost btn" href="#/learn/all">See them again</a>'}</section>
    <section class="home-box"><h3>Your week</h3><div id="homeWeek"><p class="soft">Nothing practised yet this week.</p></div><a class="ghost btn" href="#/profile/log">Open the log</a></section>`;
}
async function homeWeek() {
  if (!API.ok || !API.profile) return;
  try {
    const s = await api(`/profiles/${API.profile}/summary?period=week&day=${isoDay(new Date())}`), t = s.totals, max = Math.max(5, ...s.days.map(d => d.minutes));
    if (!$('homeWeek') || (!t.answers && !t.minutes)) return;
    $('homeWeek').innerHTML = `<p>${[t.answers ? `${plural(t.answers, 'answer')}, ${pctTxt(t.accuracy)} right` : '', minTxt(t.minutes)].filter(Boolean).join(', ')}</p>
      <div class="week" role="img" aria-label="Minutes each day: ${s.days.map(d => `${fmtDate(d.date, { weekday: 'long' })} ${num(d.minutes)}`).join(', ')}">${s.days.map(d => `<div><i style="height:${Math.round(Math.max(d.minutes ? 8 : 0, 100 * d.minutes / max))}%"></i><span>${fmtDate(d.date, { weekday: 'narrow' })}</span></div>`).join('')}</div>`;
  } catch (e) { /* the front page works without it */ }
}
PAGES.home = {
  title: 'Today',
  init() {
    $('homeHero').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.v) { HM.mode = b.dataset.v; $('homeHero').innerHTML = homeHero(); return; }
      if (b.dataset.o !== undefined) { heroPlay(+b.dataset.o); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); }
    });
  },
  render() {
    $('homeHero').innerHTML = homeHero(); $('homeToday').innerHTML = homeToday(); $('homeRow').innerHTML = homeRow();
    homeWeek();
  },
  keys(e) { if (/^[1-8]$/.test(e.key)) { e.preventDefault(); const b = $('homeHero').querySelector(`[data-o="${e.key - 1}"]`); if (b) b.click(); } }
};
