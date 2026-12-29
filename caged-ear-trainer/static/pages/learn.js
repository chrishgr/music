/* Learn: short lessons on how songs are built and how to remember them, with everything playable, one question to answer
   and an exercise that goes on from there. The chord lessons for beginners on the guitar (lessons.js) are here too.
   A lesson is { id, group, title, text, blocks }. A block is one of
     { p }                                a paragraph
     { chords: [[degree, type] …], key, text, roles }   a row of chords to play, with numerals
     { pair: [{ label, chords, key }] }   things to compare by ear
     { neck: { marks, text, lo, hi } }    the neck with marked notes
     { ask, options, answer, why }        a question
     { go: [exercise ids], text }         exercises that belong here */
const M = (d) => [d, 'maj'], m_ = (d) => [d, 'min'];
const inC = { root: 'C', mode: 'major' }, inG = { root: 'G', mode: 'major' }, inAm = { root: 'A', mode: 'minor' }, inD = { root: 'D', mode: 'major' };
const LEARN_GROUPS = [
  { id: 'song', name: 'How songs are built', text: 'Eight lessons, from one key to a whole song by heart.' },
  { id: 'guitar', name: 'The guitar neck', text: 'Why the shapes under your fingers are what they are.' },
  { id: 'piano', name: 'The piano', text: 'Chords that stay under one hand.' }
];
const LEARN = [
  { id: 'key', group: 'song', title: 'A song lives in a key', text: 'Seven notes, one home, and the chords that come with them.', blocks: [
    { p: 'Most songs use seven notes, and one of them feels like home. That note names the key. In C major the notes are C D E F G A B, and C is home.' },
    { p: 'Stack every other note from each step and you get the chords of the key. They always come in the same order: 1, 4 and 5 are major, 2, 3 and 6 are minor. The seventh is diminished and rare in songs.' },
    { chords: [M('1'), m_('2'), m_('3'), M('4'), M('5'), m_('6'), ['7', 'dim']], key: inC, text: 'The chords of C major' },
    { p: 'Roman numerals say which step a chord stands on: I, ii, iii, IV, V, vi. Small letters mean minor. The numbers are the same in every key, which is why musicians think in them. Here are the same six chords in G.' },
    { chords: [M('1'), m_('2'), m_('3'), M('4'), M('5'), m_('6')], key: inG, text: 'The same numbers in G major' },
    { ask: 'A song in G has the chord Em. Which number is it?', options: ['ii', 'iii', 'vi'], answer: 'vi', why: 'Count from G: G A B C D E. E is the sixth, and the sixth chord is minor: vi.' },
    { go: ['numeral', 'findkey'], text: 'Practise going from number to chord until it is quick.' }] },
  { id: 'roles', group: 'song', title: 'Home, away and tension', text: 'Three jobs explain almost every chord change.', blocks: [
    { p: 'Chords in a key do three jobs. Home chords rest. Away chords leave home without any hurry. Tension chords want to go back.' },
    { chords: [M('1'), M('4'), M('5'), M('1')], key: inC, roles: true, text: 'Home, away, tension, home' },
    { p: 'V is tense because it holds the note just below home. In C that note is B, and it sits a half step under C. Play V and stop there. You can hear that something is missing.' },
    { pair: [{ label: 'Stops on V', chords: [M('1'), M('4'), M('5')], key: inC }, { label: 'Comes home', chords: [M('1'), M('4'), M('5'), M('1')], key: inC }] },
    { p: 'vi and iii share two notes with I, so they work as darker homes. ii shares two notes with IV, so it is another way of being away.' },
    { ask: 'You want the verse to end so that the listener waits for the chorus. Which chord do you end on?', options: ['I', 'V', 'vi'], answer: 'V', why: 'V creates tension, and the first chord of the chorus lets it go.' },
    { go: ['cadence', 'prog'], text: 'Hear the jobs before you name the chords.' }] },
  { id: 'loops', group: 'song', title: 'The four-chord loop', text: 'Four chords in a circle carry thousands of songs.', blocks: [
    { p: 'A great many songs repeat four chords. The best known loop is I V vi IV. Learn it as one thing, the way you know a word and not its letters.' },
    { chords: [M('1'), M('5'), m_('6'), M('4')], key: inG, roles: true, text: 'I V vi IV in G' },
    { p: 'Start the same circle on another chord and it gets another mood. From vi it sounds more serious, although the chords and the order are the same.' },
    { chords: [m_('6'), M('4'), M('1'), M('5')], key: inG, roles: true, text: 'vi IV I V: the same circle from the minor side' },
    { p: 'Another old friend is I vi IV V, the sound of the 1950s. When you know five or six loops, a new song is often just: verse is this one, chorus is that one.' },
    { chords: [M('1'), m_('6'), M('4'), M('5')], key: inG, roles: true, text: 'I vi IV V' },
    { ask: 'A song has G D Em C in the verse and Em C G D in the chorus. How many loops do you have to remember?', options: ['One', 'Two', 'Eight chords'], answer: 'One', why: 'It is the same circle. The chorus starts two chords further on.' },
    { go: ['prog', 'analyse'], text: 'Name loops by ear, and turn chords into numbers.' }] },
  { id: 'phrase', group: 'song', title: 'Phrases and endings', text: 'Songs breathe every four bars. Listen for the comma and the full stop.', blocks: [
    { p: 'Chords mostly come in groups of four bars. How a group ends tells you whether something more is coming.' },
    { pair: [{ label: 'Full stop: V to I', chords: [M('1'), m_('2'), M('5'), M('1')], key: inD }, { label: 'Soft ending: IV to I', chords: [M('1'), m_('6'), M('4'), M('1')], key: inD }] },
    { pair: [{ label: 'Comma: stops on V', chords: [M('1'), m_('6'), m_('2'), M('5')], key: inD }, { label: 'Trick: V to vi', chords: [M('1'), M('4'), M('5'), m_('6')], key: inD }] },
    { p: 'When you learn a song, find the endings first. They are the fixed points, and the chords between them are easier to place.' },
    { ask: 'You hear V, expect to come home, and get a minor chord instead. What happened?', options: ['V went to vi', 'V went to IV', 'The key changed'], answer: 'V went to vi', why: 'vi shares two notes with I, so it sounds almost like home, but darker. The phrase gets to go on.' },
    { go: ['cadence'], text: 'Tell the endings apart by ear.' }] },
  { id: 'form', group: 'song', title: 'Verse, chorus, bridge', text: 'The map of a song, and why you should learn the map first.', blocks: [
    { p: 'The verse tells the story: same music, new words. The chorus is the point of the song: same music, same words. A pre-chorus builds up tension between them. The bridge comes once, late, and gives you something new so that the last chorus feels fresh.' },
    { p: 'The most common map is verse, chorus, verse, chorus, bridge, chorus. Older songs often use AABA: two verses, a bridge, and the verse again. A blues is twelve bars that go round and round.' },
    { chords: [M('1'), M('1'), M('1'), M('1'), M('4'), M('4'), M('1'), M('1'), M('5'), M('4'), M('1'), M('5')], key: { root: 'A', mode: 'major' }, roles: true, beat: 0.62, text: 'Twelve-bar blues: four bars home, two away and two home, then tension, away, home and a turnaround' },
    { p: 'Songs often mark a new part with the first chord. If the verse starts on I, the chorus may start on IV or vi. When you hear that change, you know where you are.' },
    { ask: 'Which part usually comes only once?', options: ['The verse', 'The chorus', 'The bridge'], answer: 'The bridge', why: 'It gives contrast before the last chorus, and often starts away from home.' },
    { go: ['form'], text: 'Hear which parts repeat.' }] },
  { id: 'minor', group: 'song', title: 'Songs in minor', text: 'The same notes with another home, and one chord that is borrowed almost every time.', blocks: [
    { p: 'A minor uses the same notes as C major, but A is home. The chords are the same too. What changes is where the song rests.' },
    { chords: [m_('1'), M('b6'), M('b3'), M('b7')], key: inAm, roles: true, text: 'i VI III VII in A minor' },
    { p: 'In natural minor the fifth chord is minor and pulls only a little. So most songs raise one note and make it major. In A minor, Em becomes E, and its G♯ pulls hard up to A.' },
    { pair: [{ label: 'Minor v: gentle', chords: [m_('1'), m_('4'), m_('5'), m_('1')], key: inAm }, { label: 'Major V: strong', chords: [m_('1'), m_('4'), M('5'), m_('1')], key: inAm }] },
    { ask: 'A song has Am, F, C, G and E. What does the E chord tell you?', options: ['The key is A minor', 'The key is C major', 'The key is E major'], answer: 'The key is A minor', why: 'All the chords but E belong to both C major and A minor. E is the V of A minor.' },
    { go: ['findkey', 'prog'], text: 'Find the home of a row of chords.' }] },
  { id: 'colour', group: 'song', title: 'Chords from outside', text: 'Borrowed chords and second dominants: the moments you remember.', blocks: [
    { p: 'When a chord does not fit the key, it is usually there for one of two reasons.' },
    { p: 'The first is colour. The chord is borrowed from the minor key with the same home. The most loved one is IV turned minor: F becomes Fm in C.' },
    { chords: [M('1'), M('4'), m_('4'), M('1')], key: inC, roles: true, text: 'I IV iv I: the sigh' },
    { chords: [M('1'), M('b7'), M('4'), M('1')], key: inC, roles: true, text: 'I ♭VII IV I: the rock colour' },
    { p: 'The second is borrowed tension. Any chord can have its own V in front of it. D is the V of G, so D7 in the key of C points to G. It is called a secondary dominant.' },
    { chords: [M('1'), ['2', '7'], M('5'), M('1')], key: inC, roles: true, text: 'D7 points to G' },
    { ask: 'You find E7 in a song in C major, and the next chord is Am. What is E7 doing?', options: ['It is the V of Am', 'It is borrowed from C minor', 'The song has moved to E'], answer: 'It is the V of Am', why: 'E is five steps above A. E7 lends its tension to Am for a moment, and then the song goes on in C.' },
    { go: ['outsider'], text: 'Find the chord that does not belong.' }] },
  { id: 'memory', group: 'song', title: 'A song by heart', text: 'Four steps from a page of chords to a song in your head.', blocks: [
    { p: 'You do not remember forty chords. You remember a few patterns and the order they come in.' },
    { p: '1. Map first. Write the parts in order and give the same letter to parts that have the same chords.' },
    { p: '2. Turn each part into numbers and see which loop it is. Then remember only what differs: “verse is I V vi IV, chorus is the same from vi, bridge ends on V”.' },
    { p: '3. Hide the chart bit by bit while you play. Trying to remember is what makes it stick, more than reading it again.' },
    { p: '4. Come back tomorrow, then after three days, then after a week. The Songs page keeps track of the dates.' },
    { p: 'To find the chords of a song you only hear: find home by humming the note where the song could stop. Then follow the bass, which nearly always plays the root. Then ask whether each chord is major or minor.' },
    { ask: 'What is the fastest way to learn a song with 48 bars?', options: ['Play it from start to end many times', 'Find the parts that repeat first', 'Learn the last part first'], answer: 'Find the parts that repeat first', why: 'Most songs of 48 bars have only 8 to 16 bars that differ.' },
    { go: ['prog', 'transpose'], text: 'Follow the bass by ear, and move a song to another key.', song: true }] },

  { id: 'neck', group: 'guitar', title: 'How the neck is laid out', text: 'One pattern of octaves finds every note.', blocks: [
    { p: 'Each fret is a half step. From low to high the strings are E A D G B E. They are five half steps apart, except G to B, which is four. That one difference is why shapes bend when they cross the B string.' },
    { neck: { lo: 0, hi: 12, tones: [['A', 'root']], text: 'Every A up to fret 12. From the E or A string, go two strings up and two frets up to find the octave.' } },
    { p: 'Learn the notes on the two lowest strings first. The roots of barre chords are there, and the octave shape gives you the rest.' },
    { neck: { lo: 0, hi: 12, strings: [0, 1], tones: [['E', 'other'], ['F', 'other'], ['G', 'other'], ['A', 'other'], ['B', 'other'], ['C', 'other'], ['D', 'other']], text: 'The natural notes on the E and A strings. Between E and F and between B and C there is only one fret.' } },
    { ask: 'The note at fret 3 on the low E string is G. Where is the nearest G an octave higher?', options: ['D string, fret 5', 'A string, fret 5', 'G string, fret 3'], answer: 'D string, fret 5', why: 'Two strings up, two frets up.' },
    { go: ['fretname', 'fretfind'], text: 'Name notes, then find them all.' }] },
  { id: 'shapes', group: 'guitar', title: 'Root, third and fifth in a grip', text: 'What you are really holding when you hold a chord.', blocks: [
    { p: 'A major chord has three notes: root, third and fifth. A grip on six strings repeats some of them. The third decides major or minor, and most open grips have it only once or twice.' },
    { grips: [{ root: 'E', q: 'maj' }, { root: 'E', q: 'min' }, { root: 'A', q: 'maj' }, { root: 'A', q: 'min' }], text: 'E to Em and A to Am: one finger moves one fret, and it is the third that falls.' },
    { p: 'Move the E shape up with a barre and the root on the low E string names the chord. At fret 3 it is G, at fret 5 it is A. Every grip you know can be moved the same way, and that is the idea behind the CAGED system.' },
    { grips: [{ root: 'G', q: 'maj' }, { root: 'F', q: 'maj' }, { root: 'D', q: 'maj' }, { root: 'C', q: 'maj' }], text: 'Look for the root, coloured orange, in each grip.' },
    { ask: 'You play a chord and want to know whether it is major or minor. Which note do you look for?', options: ['The root', 'The third', 'The fifth'], answer: 'The third', why: 'Root and fifth are the same in both. The third is a half step lower in minor.' },
    { go: ['grip', 'fretiv', 'triadroot'], text: 'See the parts of the chord on the neck.' }] },
  { id: 'capo', group: 'guitar', title: 'The capo, and playing in any key', text: 'Move the song, keep the shapes.', blocks: [
    { p: 'A capo raises every open string by the same number of half steps. You play the shapes of one key and hear another. With a capo on fret 2, a G shape sounds as A.' },
    { p: 'This only works because the numbers stay the same. I V vi IV is G D Em C in G, and with a capo on fret 2 the same fingers play A E F♯m D.' },
    { pair: [{ label: 'G D Em C', chords: [M('1'), M('5'), m_('6'), M('4')], key: inG }, { label: 'Capo 2: A E F♯m D', chords: [M('1'), M('5'), m_('6'), M('4')], key: { root: 'A', mode: 'major' } }] },
    { p: 'To choose a capo position for a hard key, look for a fret that turns the chords into shapes from G, C, D, A or E. The Songs page marks the positions where every chord has an open grip.' },
    { ask: 'A song is in B♭ and you want to play shapes from G. Where does the capo go?', options: ['Fret 2', 'Fret 3', 'Fret 5'], answer: 'Fret 3', why: 'G up three half steps: G♯, A, B♭.' },
    { go: ['transpose', 'numeral'], text: 'Move progressions between keys.' }] },
  { id: 'inversions', group: 'piano', title: 'Chords that stay under one hand', text: 'Inversions turn jumps into small steps.', blocks: [
    { p: 'C major can be played C E G, E G C or G C E. The notes are the same, only the lowest one differs. These are inversions.' },
    { p: 'When you go from C to F, do not jump. C E G to C F A keeps the C and moves two fingers one step. The bass can still play the root in the left hand.' },
    { chords: [M('1'), M('5'), m_('6'), M('4')], key: inC, text: 'I V vi IV with the nearest inversion in the right hand' },
    { p: 'Look for notes that two chords share, and keep them. Chords a third apart share two notes, and chords a fourth or a fifth apart share one.' },
    { ask: 'Which note do C major and G major share?', options: ['C', 'E', 'G'], answer: 'G', why: 'C is C E G, and G is G B D.' },
    { go: ['nearest', 'keychord', 'keyread'], text: 'Play and find chords on the keys. A MIDI keyboard works here.' }] }
];
const LN = { answers: {} };
const lessonDone = id => !!(practiceData().learn || {})[id];
const lessonsLeft = () => LEARN.filter(l => (l.group === 'song' || l.group === state.mainInst) && !lessonDone(l.id));

function progBlock(b, i) {
  const cs = b.chords.map(([d, q]) => chordAt(b.key, d, q));
  return `<figure class="ln-play" data-b="${i}"><button class="ghost" data-play="${i}">Play</button>${chordRowHtml(cs, { key: b.key, sub: k => roman(cs[k], b.key) + (b.roles ? ` <span>${CHORD_ROLES[explain(cs[k], b.key, cs[k + 1] || null).role]}</span>` : '') })}<figcaption>${b.text}</figcaption></figure>`;
}
function lessonBlock(L, b, i) {
  if (b.p) return `<p>${b.p}</p>`;
  if (b.chords) return progBlock(b, i);
  if (b.pair) return `<div class="ln-pair">${b.pair.map((x, k) => { const cs = x.chords.map(([d, q]) => chordAt(x.key, d, q)); return `<button data-pair="${i}:${k}"><b>${x.label}</b><span>${cs.map(symbolOf).join(' ')}</span></button>`; }).join('')}</div>`;
  if (b.neck) return `<figure><div class="scroll"><svg class="neck" data-neck="${i}" role="img" aria-label="${esc(b.neck.text)}"></svg></div><figcaption>${b.neck.text}</figcaption></figure>`;
  if (b.grips) return `<figure><div class="boxes">${b.grips.map((c, k) => { const p = gripFor(c); return `<button class="box" data-grip="${i}:${k}">${chordBoxSvg(p, chordTones(c))}<b>${symbolOf(c)}</b><small>${chordTones(c).map(t => t.name).join(' ')}</small></button>`; }).join('')}</div><figcaption>${b.text}</figcaption></figure>`;
  if (b.ask) {
    const a = LN.answers[L.id];
    return `<div class="ln-ask"><h3>${b.ask}</h3><div class="picks">${b.options.map((o, k) => `<button class="pick ${a === undefined ? '' : o === b.answer ? 'right' : k === a ? 'wrong' : 'rest'}" data-ans="${k}">${o}</button>`).join('')}</div>${a === undefined ? '' : `<p aria-live="polite"><b>${b.options[a] === b.answer ? 'Right.' : `It is ${b.answer}.`}</b> ${b.why}</p>`}</div>`;
  }
  if (b.go) return `<div class="ln-go"><p>${b.text}</p><div class="btns">${b.go.map(id => `<a class="primary btn" href="#/practice/${id}">${practiceById(id).name}</a>`).join('')}${b.song ? '<a class="ghost btn" href="#/songs/all">Songs</a>' : ''}</div></div>`;
  return '';
}
function renderLearnList() {
  const groups = LEARN_GROUPS.filter(g => g.id !== 'guitar' && g.id !== 'piano' || g.id === state.mainInst).concat(LEARN_GROUPS.filter(g => ['guitar', 'piano'].includes(g.id) && g.id !== state.mainInst));
  $('lnBox').innerHTML = `<div class="page-head"><h2>Learn</h2><p class="lede">Short lessons where every example can be played. Each one ends in an exercise.</p></div>
    ${groups.map(g => `<section class="area"><div class="area-head"><h3>${g.name}</h3><p>${g.text}</p></div><ol class="ln-list">${LEARN.filter(l => l.group === g.id).map(l => `<li><a href="#/learn/${l.id}"><b>${l.title}</b><span>${l.text}</span>${lessonDone(l.id) ? '<em>Done</em>' : ''}</a></li>`).join('')}
      ${g.id === 'guitar' ? '<li><a href="#/learn/first-chords"><b>First chords, step by step</b><span>Seven lessons for beginners: open grips, changes and playing along with a count.</span></a></li>' : ''}</ol></section>`).join('')}`;
}
function renderLesson(id) {
  const L = LEARN.find(l => l.id === id), group = LEARN.filter(l => l.group === L.group), next = group[group.indexOf(L) + 1];
  $('lnBox').innerHTML = `<article class="lesson"><p><a class="more" href="#/learn/all">All lessons</a></p><h2>${L.title}</h2><p class="lede">${L.text}</p>
    ${L.blocks.map((b, i) => lessonBlock(L, b, i)).join('')}
    ${next ? `<p class="ln-next">Next: <a class="more" href="#/learn/${next.id}">${next.title}</a></p>` : ''}</article>`;
  L.blocks.forEach((b, i) => {
    if (!b.neck) return;
    const svg = $('lnBox').querySelector(`[data-neck="${i}"]`), v = b.neck;
    renderNeck(svg, { dots: neckPlaces(v.lo, v.hi, v.strings).flatMap(p => { const t = v.tones.find(([n]) => pcOf(n) === p.m % 12); return t ? [{ st: p.st, f: p.f, cls: t[1], item: { label: noteName(t[0]) } }] : []; }) });
    cropNeck(svg, v.lo, v.hi);
  });
}
PAGES.learn = {
  title: 'Learn',
  subs: ['all', 'first-chords', ...LEARN.map(l => l.id)],
  init() {
    initLessons();
    $('lnBox').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const L = LEARN.find(l => l.id === current.sub);
      if (!L) return;
      const row = (cs, box, beat = 0.95) => { stopAll(); playEvents(chordSound(cs, beat), { onEvent: i => { $$('.cch', box || document.createElement('i')).forEach((x, k) => x.classList.toggle('on', k === i)); } }); if (box) later(cs.length * beat + 0.3, () => $$('.cch', box).forEach(x => x.classList.remove('on'))); };
      if (b.dataset.play !== undefined) { const x = L.blocks[+b.dataset.play]; return row(x.chords.map(([d, q]) => chordAt(x.key, d, q)), b.closest('figure'), x.beat); }
      if (b.dataset.c !== undefined) { const x = L.blocks[+b.closest('figure').dataset.b], [d, q] = x.chords[+b.dataset.c]; return row([chordAt(x.key, d, q)], null, 1.6); }
      if (b.dataset.pair) { const [i, k] = b.dataset.pair.split(':').map(Number), x = L.blocks[i].pair[k]; return row(x.chords.map(([d, q]) => chordAt(x.key, d, q)), null); }
      if (b.dataset.grip) { const [i, k] = b.dataset.grip.split(':').map(Number); stopAll(); return arpeggio(gripFor(L.blocks[i].grips[k]), 0, state.inst, 0.22); }
      if (b.dataset.ans !== undefined && LN.answers[L.id] === undefined) {
        LN.answers[L.id] = +b.dataset.ans;
        const d = practiceData(); d.learn = { ...(d.learn || {}), [L.id]: Date.now() }; savePractice();
        renderLesson(L.id);
      }
    });
    STOP_HOOKS.push(() => $$('#lnBox .cch.on').forEach(x => x.classList.remove('on')));
  },
  render(sub) {
    $('lessons').hidden = sub !== 'first-chords';
    if (sub === 'all') renderLearnList();
    else if (sub === 'first-chords') $('lnBox').innerHTML = '<p><a class="more" href="#/learn/all">All lessons</a></p>';
    else renderLesson(sub);
  },
  leave() { LN.answers = {}; }
};
