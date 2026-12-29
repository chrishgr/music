/* The exercises on the Practice page, and what decides which question comes next. Pure functions on top of theory.js
   and harmony.js, tested by verify_practice.mjs: every random choice goes through rng, a function like Math.random.

   An exercise is { id, area, name, text, tip, levels, pool(level), make(level, item, rng, prev) }.
   make() returns a question:
     prompt    what to do
     lead      sounds that set the key, played before the question (left out by "Just the question")
     play      the question itself; empty when nothing is to be heard before answering
     after     what is played once it is answered
     view      what is drawn: { type: 'neck' | 'keys' | 'staff' | 'grip' | 'chords' | 'rhythm', ... }
     mode      choice (one of options), sequence (options in order), tap (one place on the neck), taps (every place),
               keyset (the notes of a chord on the piano), echo (notes in order), sing
     options   [{ id, label, sub, hue, play }], where hue is semitones above the reference note, or null
     answer    the id, or the list of ids, notes or places that is right
     item      what is logged and practised more when it is missed; shown in the profile
   A sound is { t, n, d, v }: seconds from the start, MIDI notes, seconds it lasts and volume. */

const EASY_KEYS = ['C', 'G', 'D', 'A', 'E', 'F'];
const pickFrom = (list, rng) => list[Math.floor(rng() * list.length)];
function mixUp(list, rng) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const between = (lo, hi, rng) => lo + Math.floor(rng() * (hi - lo + 1));

const EAR_INTERVALS = [
  { id: 'b2', short: 'm2', name: 'Minor second', song: 'Jaws' }, { id: '2', short: 'M2', name: 'Major second', song: 'Frère Jacques' },
  { id: 'b3', short: 'm3', name: 'Minor third', song: 'Greensleeves' }, { id: '3', short: 'M3', name: 'Major third', song: 'When the Saints Go Marching In' },
  { id: '4', short: 'P4', name: 'Perfect fourth', song: 'Amazing Grace' }, { id: '#4', short: 'TT', name: 'Tritone', song: 'The Simpsons' },
  { id: '5', short: 'P5', name: 'Perfect fifth', song: 'Twinkle, Twinkle, Little Star' }, { id: 'b6', short: 'm6', name: 'Minor sixth', song: 'The Entertainer' },
  { id: '6', short: 'M6', name: 'Major sixth', song: 'My Bonnie' }, { id: 'b7', short: 'm7', name: 'Minor seventh', song: 'Somewhere (West Side Story)' },
  { id: '7', short: 'M7', name: 'Major seventh', song: 'Take On Me (chorus)' }, { id: '8', short: 'P8', name: 'Octave', song: 'Somewhere Over the Rainbow' }
];
const earInterval = id => EAR_INTERVALS.find(x => x.id === id);
const CHORD_FEEL = {
  maj: 'Open and settled.', min: 'The same outer notes as major, with a darker middle.', dim: 'Tight and tense: two minor thirds.', aug: 'Stretched and dreamlike: two major thirds.',
  sus2: 'Neither major nor minor, airy.', sus4: 'Wants its 4 to fall to 3.', '7': 'Major with a push forward.', maj7: 'Soft and a little wistful.', m7: 'Minor, but mellow.',
  m7b5: 'Dark and unresolved.', dim7: 'Stacked minor thirds: danger in a silent film.'
};
const SCALE_FEEL = {
  major: 'Bright and settled. 7 leans hard into 1.', minor: 'Dark, with a soft ♭7 that steps gently home.', majpenta: 'Five notes and no half steps: open and folky.', minpenta: 'The rock and blues solo scale.',
  blues: 'Minor pentatonic with a gritty ♭5 squeezed in.', dorian: 'Minor with a brighter 6.', mixolydian: 'Major with a relaxed ♭7.', lydian: 'Major with a floating ♯4.', phrygian: 'Minor with a tense ♭2.', harmminor: 'Minor with a wide gap between ♭6 and 7.'
};
const DEGREE_FEEL = {
  '1': 'home, completely at rest', 'b2': 'tense, a half step above home', '2': 'on its way, one step above home', 'b3': 'calm and dark', '3': 'calm and bright', '4': 'leans down to 3',
  '#4': 'sharp and restless, wants to go to 5', '5': 'strong and open', 'b6': 'heavy, leans down to 5', '6': 'light, leans down to 5', 'b7': 'relaxed, a whole step below home', '7': 'pulls hard up to 1'
};

/* ---------- Sounds ---------- */
const melody = (notes, step = 0.62, t0 = 0, hold = 1.1) => notes.map((n, i) => ({ t: t0 + i * step, n: [n], d: step * hold }));
const block = (notes, t = 0, d = 1.6, v = 0.8) => ({ t, n: notes, d, v });
const lengthOf = evs => evs.reduce((m, e) => Math.max(m, e.t + e.d), 0);
const shiftBy = (evs, t) => evs.map(e => ({ ...e, t: e.t + t }));
function chordRow(chords, beat = 0.95, t0 = 0) {
  return voiceChords(chords).map((v, i) => block([v.bass, ...v.right], t0 + i * beat, beat * 0.98, 0.75));
}
// I IV V I (i iv V i in minor), so the ear knows where home is
const keyCadence = key => chordRow([chordAt(key, '1', key.mode === 'minor' ? 'min' : 'maj'), chordAt(key, '4', key.mode === 'minor' ? 'min' : 'maj'), chordAt(key, '5', 'maj'), chordAt(key, '1', key.mode === 'minor' ? 'min' : 'maj')], 0.55);
// The degree walks home through the scale: this is what makes its pull audible
function walkHome(tonic, semi, mode) {
  const sc = SCALES.find(s => s.id === mode).iv.map(semis), s = mod(semi, 12), base = tonic + semi - s;
  const down = s <= 6, line = down ? sc.filter(x => x < s).reverse() : [...sc.filter(x => x > s), 12];
  return [semi === s && s === 0 ? tonic : base + s, ...line.map(x => base + x)].map((m, i, a) => ({ t: i * 0.36, n: [m], d: i === a.length - 1 ? 1.4 : 0.4 }));
}

/* ---------- Keys that stay for a few questions ---------- */
const KEY_STAYS = 5;
function keepKey(prev, mode, rng, keys = null) {
  if (prev && prev.key && prev.key.mode === mode && prev.keyAge < KEY_STAYS - 1) return { key: prev.key, keyAge: prev.keyAge + 1 };
  const list = (keys || (mode === 'minor' ? MINOR_ROOTS : ROOTS)).filter(r => !prev || !prev.key || r !== prev.key.root);
  return { key: { root: pickFrom(list, rng), mode }, keyAge: 0 };
}
const tonicMidi = root => { const m = 60 + pcOf(root); return m > 66 ? m - 12 : m; };   // G3 to F#4
const degreeOption = id => ({ id, label: ivFmt(id), hue: semis(id) });
const chordOption = c => ({ id: symbolOf(c), label: symbolOf(c), hue: null, chord: c });
const numeralOption = (key, [deg, q]) => ({ id: romanOf(deg, q, key.mode), label: romanOf(deg, q, key.mode), hue: semis(deg), chord: chordAt(key, deg, q) });
// Four different answers with the right one among them
function fourOf(right, others, rng) {
  const out = [right];
  for (const o of mixUp(others, rng)) if (out.length < 4 && !out.some(x => x.id === o.id)) out.push(o);
  return mixUp(out, rng);
}
const chordList = cs => cs.map(symbolOf).join(' ');

/* ---------- Rhythm: one beat is a cell, notes in sixteenths of a beat (4 = a whole beat), r = rest ---------- */
const RHYTHM_CELLS = { q: [4], ee: [2, 2], ssss: [1, 1, 1, 1], ess: [2, 1, 1], sse: [1, 1, 2], de: [3, 1], r: ['r4'], re: ['r2', 2] };
const cellHits = cell => { let at = 0; const out = []; for (const x of RHYTHM_CELLS[cell]) { const rest = typeof x === 'string', len = rest ? +x.slice(1) : x; if (!rest) out.push(at / 4); at += len; } return out; };
const rhythmHits = cells => cells.flatMap((c, i) => cellHits(c).map(x => i + x));

const staffPlace = k => k < 0 ? 'below the staff' : k > 8 ? 'above the staff' : `${k % 2 ? 'space' : 'line'} ${Math.floor(k / 2) + 1} from the bottom`;

/* ---------- The neck ---------- */
const neckMidi = (st, f) => TUNING[st] + f;
const neckPlaces = (lo, hi, strings = [0, 1, 2, 3, 4, 5]) => strings.flatMap(st => Array.from({ length: hi - lo + 1 }, (_, i) => ({ st, f: lo + i, m: neckMidi(st, lo + i) })));
const isNatural = m => NATURAL.includes(mod(m, 12));
const plainName = pc => ROOTS[mod(pc, 12)];
const bothNames = pc => isNatural(pc) ? noteName(plainName(pc)) : `${noteName(MINOR_ROOTS.concat('D#', 'A#').find(r => pcOf(r) === mod(pc, 12) && r.includes('#')))}/${noteName(['Db', 'Eb', 'Gb', 'Ab', 'Bb'].find(r => pcOf(r) === mod(pc, 12)))}`;
const stringWord = st => ['low E', 'A', 'D', 'G', naming.system === 'no' ? 'H' : 'B', 'high E'][st];
const noteOption = pc => ({ id: String(mod(pc, 12)), label: bothNames(pc), hue: null });

/* ---------- The exercises ---------- */
const AREAS = [
  { id: 'ear', name: 'Hear', text: 'Notes, chords and rhythm by ear.' },
  { id: 'song', name: 'Understand songs', text: 'How chords work together, by ear and on paper.' },
  { id: 'guitar', name: 'Know the guitar neck', text: 'Notes, intervals and chords where your fingers are.' },
  { id: 'piano', name: 'Know the keys', text: 'Chords and inversions on the piano. A MIDI keyboard works here.' },
  { id: 'theory', name: 'Read and spell', text: 'Notation, keys and chord spelling, on any instrument.' }
];
const DEG = { major: ['1', '2', '3', '4', '5', '6', '7'], minor: ['1', '2', 'b3', '4', '5', 'b6', 'b7'] };

const PRACTICE = [
  /* ===== Hear ===== */
  {
    id: 'degree', area: 'ear', name: 'Notes in a key', custom: 'degrees',
    text: 'Hear a key, then one note. Which step of the scale is it?',
    tip: 'Do not measure the distance. Ask how the note feels: at rest, or leaning somewhere? This is the skill that lets you play melodies by ear.',
    levels: [
      { name: '1, 3 and 5', pool: ['1', '3', '5'] }, { name: 'First five notes', pool: ['1', '2', '3', '4', '5'] }, { name: 'The major scale', pool: DEG.major },
      { name: 'The minor scale', mode: 'minor', pool: DEG.minor }, { name: 'Major over two octaves', pool: DEG.major, wide: true }, { name: 'All twelve notes', pool: DEGREE_NAMES }
    ],
    pool: l => l.pool,
    make(l, item, rng, prev) {
      const { key, keyAge } = keepKey(prev, l.mode || 'major', rng), tonic = tonicMidi(key.root), m = tonic + semis(item) + (l.wide && rng() < 0.5 ? (rng() < 0.5 ? 12 : -12) : 0);
      return {
        key, keyAge, mode: 'choice', item: `${ivFmt(item)} in ${key.mode}`, prompt: 'Which step of the scale is this note?', where: keyText(key),
        lead: keyCadence(key), play: [{ t: 0, n: [m], d: 1.6 }], after: walkHome(tonic, m - tonic, key.mode),
        options: l.pool.map(id => ({ ...degreeOption(id), play: [{ t: 0, n: [tonic + semis(id)], d: 1.4 }] })), answer: item,
        explain: `${ivFmt(item)} in ${keyText(key)} is ${noteName(spellRaw(key.root, item))}: ${DEGREE_FEEL[item]}. Listen to it walk home.`
      };
    }
  },
  {
    id: 'melody', area: 'ear', name: 'Short melodies', text: 'Hear a phrase and write down its scale steps in order.',
    tip: 'Sing it back first. Find the first and the last note, then fill in between.',
    levels: [{ name: 'Three notes, steps', n: 3, leap: 1, pool: ['1', '2', '3', '4', '5'] }, { name: 'Four notes', n: 4, leap: 2, pool: DEG.major }, { name: 'Four notes in minor', n: 4, leap: 2, mode: 'minor', pool: DEG.minor }, { name: 'Six notes', n: 6, leap: 3, pool: DEG.major }],
    pool: l => l.pool,
    make(l, item, rng, prev) {
      const { key, keyAge } = keepKey(prev, l.mode || 'major', rng), tonic = tonicMidi(key.root), start = l.pool.indexOf(item), line = [start];
      while (line.length < l.n) {
        const at = line[line.length - 1], next = [];
        for (let k = -l.leap; k <= l.leap; k++) if (k && at + k >= 0 && at + k < l.pool.length) next.push(at + k);
        line.push(pickFrom(next, rng));
      }
      const ids = line.map(i => l.pool[i]), ms = ids.map(d => tonic + semis(d));
      return {
        key, keyAge, mode: 'sequence', item: `Phrases starting on ${ivFmt(item)}`, prompt: `Which ${l.n} notes did you hear, in order?`, where: keyText(key), lead: keyCadence(key), play: melody(ms, 0.6), after: melody(ms, 0.6),
        options: l.pool.map(id => ({ ...degreeOption(id), play: [{ t: 0, n: [tonic + semis(id)], d: 0.8 }] })), answer: ids, explain: `${ids.map(ivFmt).join(' ')} in ${keyText(key)}: ${ids.map(d => noteName(spellRaw(key.root, d))).join(' ')}.`
      };
    }
  },
  {
    id: 'echo', area: 'ear', name: 'Play it back', text: 'Hear a phrase and play it on the neck, the keys or a MIDI keyboard.',
    tip: 'The first note is marked for you. Any octave counts.',
    levels: [{ name: 'Three notes', n: 3, leap: 1, pool: ['1', '2', '3', '4', '5'] }, { name: 'Four notes', n: 4, leap: 2, pool: DEG.major }, { name: 'Five notes, minor pentatonic', n: 5, leap: 1, mode: 'minor', pool: ['1', 'b3', '4', '5', 'b7'] }],
    pool: l => l.pool,
    make(l, item, rng, prev) {
      const q = PRACTICE.find(x => x.id === 'melody').make(l, item, rng, prev), tonic = tonicMidi(q.key.root), ms = q.answer.map(d => tonic + semis(d));
      return { ...q, mode: 'echo', prompt: `Play the ${l.n} notes back. The first one is marked.`, answer: ms, options: null, view: { type: 'play', first: ms[0] } };
    }
  },
  {
    id: 'interval', area: 'ear', name: 'Intervals', custom: 'intervals', text: 'Hear two notes and name the distance between them.',
    tip: 'Sing from the lower note to the higher one. If it helps, think of a tune that starts with that jump.',
    levels: [
      { name: 'Second, fifth and octave', pool: ['2', '5', '8'], dir: 'up' }, { name: 'Major and minor third', pool: ['b3', '3'], dir: 'up' }, { name: 'Thirds, fourth and fifth', pool: ['b3', '3', '4', '5'], dir: 'up' },
      { name: 'Up to the octave', pool: ['b2', '2', 'b3', '3', '4', '#4', '5', '8'], dir: 'up' }, { name: 'Sixths and sevenths', pool: ['b6', '6', 'b7', '7', '8'], dir: 'up' },
      { name: 'All, going up', pool: EAR_INTERVALS.map(x => x.id), dir: 'up' }, { name: 'All, going down', pool: EAR_INTERVALS.map(x => x.id), dir: 'down' }, { name: 'All, together', pool: EAR_INTERVALS.map(x => x.id), dir: 'harmonic' }
    ],
    pool: l => l.pool,
    make(l, item, rng) {
      const x = earInterval(item), low = between(53, 66, rng), dir = l.dir === 'mixed' ? pickFrom(['up', 'down', 'harmonic'], rng) : l.dir;
      const sound = id => { const a = low, b = low + semis(id); return dir === 'harmonic' ? [block([a, b], 0, 1.8)] : dir === 'up' ? melody([a, b], 0.75) : melody([b, a], 0.75); };
      const root = plainName(low);
      return {
        mode: 'choice', item: x.name, prompt: 'How far apart are the two notes?', lead: [], play: sound(item), after: dir === 'harmonic' ? melody([low, low + semis(item)], 0.7) : sound(item),
        options: l.pool.map(id => ({ id, label: earInterval(id).short, sub: earInterval(id).name, hue: semis(id), play: sound(id) })), answer: item,
        explain: `${x.name}, ${noteName(root)} to ${noteName(spellRaw(root, item))}, ${semis(item)} half steps.${dir === 'up' ? ` The start of ${x.song} has it.` : ''}`
      };
    }
  },
  {
    id: 'compare', area: 'ear', name: 'Which jump is wider?', text: 'Hear two intervals and say which one is wider. A gentle start before naming them.',
    tip: 'Listen to how far the top note travels.',
    levels: [{ name: 'Clear difference', gap: [4, 7] }, { name: 'Two or three half steps', gap: [2, 3] }, { name: 'One half step', gap: [1, 1] }],
    pool: () => ['first', 'second'],
    make(l, item, rng) {
      const gap = between(l.gap[0], l.gap[1], rng), small = between(1, 12 - gap, rng), big = small + gap, a = between(55, 62, rng), b = between(55, 62, rng), [x, y] = item === 'first' ? [big, small] : [small, big];
      const nameOfGap = s => earInterval(EAR_INTERVALS.find(i => semis(i.id) === s).id).name.toLowerCase();
      const play = [...melody([a, a + x], 0.6), ...melody([b, b + y], 0.6, 1.9)];
      return { mode: 'choice', item: gap === 1 ? 'One half step apart' : 'More than a half step apart', prompt: 'Which jump is wider?', lead: [], play, after: play,
        options: [{ id: 'first', label: 'The first', hue: null, play: melody([a, a + x], 0.6) }, { id: 'second', label: 'The second', hue: null, play: melody([b, b + y], 0.6) }], answer: item, explain: `First a ${nameOfGap(x)}, then a ${nameOfGap(y)}.` };
    }
  },
  {
    id: 'chord', area: 'ear', name: 'Chord types', custom: 'chords', text: 'Hear a chord and say what kind it is.',
    tip: 'Major or minor is decided by one note, the third. Sing up from the root to find it.',
    levels: [{ name: 'Major and minor', pool: ['maj', 'min'] }, { name: 'With sus2 and sus4', pool: ['maj', 'min', 'sus2', 'sus4'] }, { name: 'The four triads', pool: ['maj', 'min', 'dim', 'aug'] }, { name: 'Sevenths', pool: ['7', 'maj7', 'm7'] }, { name: 'All sevenths', pool: ['7', 'maj7', 'm7', 'm7b5', 'dim7'] }, { name: 'Everything', pool: Object.keys(CHORD_FEEL) }],
    pool: l => l.pool,
    make(l, item, rng) {
      const root = between(50, 62, rng), notes = q => chordById(q).iv.map(iv => root + semis(iv)), name = plainName(root);
      return { mode: 'choice', item: chordById(item).name, prompt: 'What kind of chord is this?', lead: [], play: [block(notes(item), 0, 2)], after: [...melody(notes(item), 0.32), block(notes(item), notes(item).length * 0.32 + 0.2, 1.6)],
        options: l.pool.map(q => ({ id: q, label: chordById(q).name, sub: noteName(name) + chordById(q).sym, hue: null, play: [block(notes(q), 0, 1.6)] })), answer: item,
        explain: `${noteName(name)}${chordById(item).sym}: ${chordById(item).iv.map(iv => spell(name, iv)).join(' ')}. ${CHORD_FEEL[item]}` };
    }
  },
  {
    id: 'inversion', area: 'ear', name: 'Inversions', text: 'Which note of the chord is at the bottom?',
    tip: 'Sing the lowest note. Is it home (root), sweet (third) or hollow and strong (fifth)?',
    levels: [{ name: 'Root or first', pool: [0, 1], qs: ['maj'] }, { name: 'All three, major', pool: [0, 1, 2], qs: ['maj'] }, { name: 'Major and minor', pool: [0, 1, 2], qs: ['maj', 'min'] }],
    pool: l => l.pool,
    make(l, item, rng) {
      const q = pickFrom(l.qs, rng), low = between(52, 62, rng), pc = mod(low, 12), iv = chordById(q).iv;
      const notes = k => { const ms = iv.map(x => low + semis(x)); return [...ms.slice(k), ...ms.slice(0, k).map(m => m + 12)].map(m => (k === 2 ? m - 12 : m)); };
      return { mode: 'choice', item: INVERSION_NAMES[item], prompt: 'Which note is at the bottom?', lead: [], play: [block(notes(item), 0, 2)], after: [...melody(notes(item), 0.35), block(notes(item), 1.2, 1.5)],
        options: l.pool.map(k => ({ id: k, label: INVERSION_NAMES[k], sub: ['Root at the bottom', 'Third at the bottom', 'Fifth at the bottom'][k], hue: null, play: [block(notes(k), 0, 1.6)] })), answer: item,
        explain: `${noteName(plainName(pc))}${chordById(q).sym} with ${spell(plainName(pc), iv[item])} at the bottom.` };
    }
  },
  {
    id: 'scale', area: 'ear', name: 'Scales and modes', custom: 'scales', text: 'Hear a scale and name it.',
    tip: 'First decide major or minor from the third note. Then listen for the one note that is different.',
    levels: [{ name: 'Major and minor', pool: ['major', 'minor'] }, { name: 'With pentatonics', pool: ['major', 'minor', 'majpenta', 'minpenta', 'blues'] }, { name: 'Three kinds of minor', pool: ['minor', 'harmminor', 'dorian'] }, { name: 'Modes', pool: ['major', 'mixolydian', 'lydian', 'minor', 'dorian', 'phrygian'] }],
    pool: l => l.pool,
    make(l, item, rng) {
      const root = between(55, 62, rng), sc = id => SCALES.find(s => s.id === id), run = id => melody([...sc(id).iv.map(iv => root + semis(iv)), root + 12], 0.3);
      return { mode: 'choice', item: sc(item).name, prompt: 'Which scale is this?', lead: [], play: run(item), after: run(item), options: l.pool.map(id => ({ id, label: sc(id).name, sub: sc(id).iv.map(ivFmt).join(' '), hideSub: true, hue: null, play: run(id) })), answer: item,
        explain: `${noteName(plainName(root))} ${sc(item).name.toLowerCase()}: ${sc(item).iv.map(ivFmt).join(' ')}. ${SCALE_FEEL[item]}` };
    }
  },
  {
    id: 'rhythm', area: 'ear', name: 'Rhythm', text: 'Hear one bar after a count-in and find how it is written.',
    tip: 'Tap the beat with your foot and find the beats where something happens between the taps.',
    levels: [{ name: 'Quarters and eighths', cells: ['q', 'ee'] }, { name: 'With rests', cells: ['q', 'ee', 'r', 're'] }, { name: 'With sixteenths', cells: ['q', 'ee', 'ssss', 'ess', 'sse', 'de'] }],
    pool: l => l.cells,
    make(l, item, rng) {
      const bar = () => { const b = Array.from({ length: 4 }, () => pickFrom(l.cells, rng)); if (b[0][0] === 'r') b[0] = 'q'; return b; };
      const right = bar(); right[between(1, 3, rng)] = item;
      const all = [right], key = c => c.join(' ');
      for (let n = 0; all.length < 4 && n < 200; n++) { const b = [...right]; b[between(0, 3, rng)] = pickFrom(l.cells.filter(c => c[0] !== 'r' || c === 're'), rng); if (n % 2) b[between(1, 3, rng)] = pickFrom(l.cells, rng); if (b[0][0] === 'r') b[0] = 'q'; if (!all.some(a => key(a) === key(b))) all.push(b); }
      const beat = 0.68, sound = cells => [...[0, 1, 2, 3].map(i => ({ t: i * beat, click: i ? 'beat' : 'accent', n: [], d: 0.1 })), ...[0, 1, 2, 3].map(i => ({ t: (4 + i) * beat, click: 'sub', n: [], d: 0.1 })), ...rhythmHits(cells).map(b => ({ t: (4 + b) * beat, n: [67], d: 0.24 }))];
      return { mode: 'choice', item: { q: 'Quarter notes', ee: 'Eighth notes', ssss: 'Four sixteenths', ess: 'Eighth and two sixteenths', sse: 'Two sixteenths and an eighth', de: 'Dotted eighth and a sixteenth', r: 'Quarter rests', re: 'Eighth rest and an eighth' }[item],
        prompt: 'Which bar did you hear?', lead: [], play: sound(right), after: sound(right), options: mixUp(all, rng).map(c => ({ id: key(c), cells: c, label: '', hue: null, play: sound(c) })), answer: key(right), explain: 'Follow the notes while it plays again.' };
    }
  },
  {
    id: 'sing', area: 'ear', name: 'Sing the note', text: 'Hear a key and sing the step you are asked for. Needs a microphone.',
    tip: 'Hear the note inside before you sing. Any octave counts.',
    levels: [{ name: '1, 3 and 5', pool: ['1', '3', '5'] }, { name: 'The major scale', pool: DEG.major }, { name: 'The minor scale', mode: 'minor', pool: DEG.minor }],
    pool: l => l.pool,
    make(l, item, rng, prev) {
      const { key, keyAge } = keepKey(prev, l.mode || 'major', rng), tonic = tonicMidi(key.root);
      return { key, keyAge, mode: 'sing', item: `Sing ${ivFmt(item)}`, prompt: `Sing ${ivFmt(item)} and hold it.`, where: keyText(key), lead: [], play: keyCadence(key), after: [{ t: 0, n: [tonic + semis(item)], d: 1.5 }], options: null, answer: tonic + semis(item), explain: `${ivFmt(item)} in ${keyText(key)} is ${noteName(spellRaw(key.root, item))}.` };
    }
  },

  /* ===== Understand songs ===== */
  {
    id: 'prog', area: 'song', name: 'Chords by ear', text: 'Hear four chords in a key and say which they are. This is how you work out songs from a recording.',
    tip: 'Follow the bass note from chord to chord. Then ask: is it home, away, or tense?',
    levels: [
      { name: 'I, IV and V', pool: [['1', 'maj'], ['4', 'maj'], ['5', 'maj']] }, { name: 'With vi', pool: [['1', 'maj'], ['4', 'maj'], ['5', 'maj'], ['6', 'min']] }, { name: 'All in a major key', pool: DIATONIC.major.slice(0, 6) },
      { name: 'Minor key', mode: 'minor', pool: [['1', 'min'], ['b3', 'maj'], ['4', 'min'], ['b6', 'maj'], ['b7', 'maj']] }, { name: 'With borrowed chords', pool: [['1', 'maj'], ['4', 'maj'], ['5', 'maj'], ['6', 'min'], ['4', 'min'], ['b7', 'maj']] }
    ],
    pool: l => l.pool.map(p => p.join(' ')),
    make(l, item, rng, prev) {
      const mode = l.mode || 'major', { key, keyAge } = keepKey(prev, mode, rng), want = item.split(' ');
      const seq = [l.pool[0]], at = between(1, 3, rng);
      while (seq.length < 4) { const last = seq[seq.length - 1]; if (seq.length === at && last.join() !== want.join()) seq.push(want); else seq.push(pickFrom(l.pool.filter(p => p.join() !== last.join()), rng)); }
      if (!seq.some(p => p.join() === want.join())) seq[3] = want;
      if (rng() < 0.25) seq.push(seq.shift());
      const cs = seq.map(([d, q]) => chordAt(key, d, q)), ids = seq.map(([d, q]) => romanOf(d, q, mode)), known = knownProg(cs, key);
      return { key, keyAge, mode: 'sequence', item: `${romanOf(want[0], want[1], mode)} in ${mode}`, prompt: 'Which four chords did you hear, in order?', where: keyText(key), lead: keyCadence(key), play: chordRow(cs), after: chordRow(cs),
        options: l.pool.map(p => { const o = numeralOption(key, p); return { ...o, play: chordRow([o.chord], 1.3) }; }), answer: ids, chords: cs, explain: `${ids.join(' ')}. In ${keyText(key)}: ${chordList(cs)}.${known ? ` ${known.name}, as in ${known.songs}.` : ''}` };
    }
  },
  {
    id: 'cadence', area: 'song', name: 'How does the phrase end?', text: 'Songs breathe in phrases. Hear whether one comes home, waits, or plays a trick.',
    tip: 'Do not name the chords. Ask whether the song could stop here.',
    levels: [{ name: 'Home or waiting', pool: ['home', 'wait'] }, { name: 'Four endings', pool: ['home', 'amen', 'wait', 'trick'] }],
    pool: l => l.pool,
    make(l, item, rng, prev) {
      const { key, keyAge } = keepKey(prev, 'major', rng), C = { home: [['5', 'maj'], ['1', 'maj']], amen: [['4', 'maj'], ['1', 'maj']], wait: [pickFrom([['2', 'min'], ['4', 'maj'], ['1', 'maj']], rng), ['5', 'maj']], trick: [['5', 'maj'], ['6', 'min']] };
      const start = pickFrom([[['1', 'maj'], ['4', 'maj']], [['1', 'maj'], ['6', 'min']], [['1', 'maj'], ['2', 'min']]], rng);
      const names = { home: ['Comes home', 'V to I, a full stop'], amen: ['Comes home softly', 'IV to I, the “amen” ending'], wait: ['Waits', 'Stops on V, like a comma'], trick: ['Plays a trick', 'V to vi instead of I'] };
      const row = k => [...start, ...C[k]].map(([d, q]) => chordAt(key, d, q)), cs = row(item);
      return { key, keyAge, mode: 'choice', item: names[item][0], prompt: 'How does this phrase end?', where: keyText(key), lead: [], play: chordRow(cs), after: chordRow(cs), options: l.pool.map(k => ({ id: k, label: names[k][0], sub: names[k][1], hue: null, play: chordRow(row(k).slice(-2)) })), answer: item, chords: cs, explain: `${names[item][1]}. Here: ${chordList(cs)}.` };
    }
  },
  {
    id: 'form', area: 'song', name: 'Hear the form', text: 'Hear a tiny song in four parts and say which parts repeat.',
    tip: 'Give the first part the letter A. Each time a new part starts, ask only: have I heard this before?',
    levels: [{ name: 'Two shapes', pool: ['AABA', 'ABAB'] }, { name: 'Four shapes', pool: ['AABA', 'ABAB', 'AAAB', 'ABBA'] }, { name: 'With a third part', pool: ['AABA', 'ABAB', 'ABAC', 'AABC', 'ABCB'] }],
    pool: l => l.pool,
    make(l, item, rng, prev) {
      const { key, keyAge } = keepKey(prev, 'major', rng, ['C', 'D', 'F', 'G', 'A']), loops = mixUp([[['1', 'maj'], ['5', 'maj']], [['6', 'min'], ['4', 'maj']], [['2', 'min'], ['5', 'maj']], [['4', 'maj'], ['1', 'maj']], [['3', 'min'], ['6', 'min']]], rng);
      const tunes = mixUp([[4, 7, 9, 7], [12, 11, 9, 7], [2, 4, 5, 9], [0, 2, 4, 0], [9, 12, 11, 14]], rng), tonic = tonicMidi(key.root), beat = 0.36;
      const part = (k, t) => { const v = voiceChords(loops[k].map(([d, q]) => chordAt(key, d, q))); return [...v.map((x, i) => block([x.bass, ...x.right], t + i * beat * 2, beat * 2, 0.45)), ...tunes[k].map((s, i) => ({ t: t + i * beat, n: [tonic + (tonic > 60 ? 0 : 12) + s], d: beat, v: 0.9 }))]; };
      const sound = f => [...f].flatMap((c, i) => part('ABC'.indexOf(c), i * (beat * 4 + 0.35)));
      const use = { AABA: 'Verse, verse, bridge, verse: the classic standard form.', ABAB: 'Verse and chorus, taking turns.', AAAB: 'Three times the same, then something new to end on.', ABBA: 'The middle part repeats inside a frame.', ABAC: 'The second time round, the ending changes.', AABC: 'Two verses, then two new parts.', ABCB: 'New verses with the same chorus in between.' };
      return { key, keyAge, mode: 'choice', item, prompt: 'Which form does this little song have?', where: 'Four short parts', lead: [], play: sound(item), after: sound(item), options: l.pool.map(f => ({ id: f, label: [...f].join(' '), hue: null })), answer: item, explain: use[item] };
    }
  },
  {
    id: 'numeral', area: 'song', name: 'From number to chord', text: 'Which chord is the vi in G? With this you can play any song in any key.',
    tip: 'Count up the scale from the key note. In major, 2, 3 and 6 are minor.',
    levels: [{ name: 'I, IV and V', pool: ['1', '4', '5'], keys: EASY_KEYS }, { name: 'All six, common keys', pool: ['1', '2', '3', '4', '5', '6'], keys: EASY_KEYS }, { name: 'Minor keys', pool: ['1', 'b3', '4', 'b6', 'b7'], mode: 'minor', keys: ['A', 'E', 'D', 'B', 'F#'] }, { name: 'Every major key', pool: ['1', '2', '3', '4', '5', '6'], keys: ROOTS }],
    pool: l => l.pool,
    make(l, item, rng, prev) {
      const mode = l.mode || 'major', key = { root: pickFrom(l.keys.filter(k => !prev || !prev.key || k !== prev.key.root), rng), mode }, q = DIATONIC[mode].find(([d]) => d === item)[1], c = chordAt(key, item, q), num = romanOf(item, q, mode);
      const wrong = [...chordsInKey(key).filter(x => x.q !== 'dim').map(({ root, q: qq }) => ({ root, q: qq })), { root: c.root, q: q === 'maj' ? 'min' : 'maj' }];
      return { key, keyAge: 0, mode: 'choice', item: `${num} in ${mode}`, prompt: `Which chord is ${num} in ${keyText(key)}?`, lead: [], play: [], after: [...chordRow([chordAt(key, '1', mode === 'minor' ? 'min' : 'maj'), c, chordAt(key, '1', mode === 'minor' ? 'min' : 'maj')])], options: fourOf(chordOption(c), wrong.map(chordOption), rng), answer: symbolOf(c), chords: [c],
        explain: `The chords in ${keyText(key)}: ${chordsInKey(key).filter(x => x.q !== 'dim').map(x => `${x.num} = ${symbolOf(x)}`).join(', ')}.` };
    }
  },
  {
    id: 'analyse', area: 'song', name: 'From chords to numbers', text: 'See the chords of a verse and turn them into numbers.',
    tip: 'Numbers are what you remember: G D Em C and C G Am F are the same song idea, I V vi IV.',
    levels: [{ name: 'Common loops, easy keys', keys: ['C', 'G', 'D'], mode: 'major' }, { name: 'More keys', keys: ['A', 'E', 'F', 'Bb', 'Eb'], mode: 'major' }, { name: 'Minor keys', keys: ['A', 'E', 'D', 'B'], mode: 'minor' }],
    pool: l => PROGS.filter(p => p.mode === l.mode).map(p => p.id),
    make(l, item, rng) {
      const p = PROGS.find(x => x.id === item), key = { root: pickFrom(l.keys, rng), mode: p.mode }, cs = loopChords(p, key), ids = cs.map(c => roman(c, key)), extra = chordsInKey(key).filter(c => c.q !== 'dim').map(c => [c.deg, c.q]);
      const pool = [...new Map([...p.nums, ...extra].map(x => [x.join(), x])).values()].sort((a, b) => semis(a[0]) - semis(b[0]));
      return { key, keyAge: 0, mode: 'sequence', item: p.name, prompt: `Write these chords as numbers in ${keyText(key)}.`, lead: [], play: [], after: chordRow(cs), view: { type: 'chords', chords: cs }, options: pool.map(x => { const o = numeralOption(key, x); return { ...o, play: chordRow([o.chord], 1.2) }; }), answer: ids, chords: cs, explain: `${ids.join(' ')}: ${p.name.toLowerCase()}, as in ${p.songs}.` };
    }
  },
  {
    id: 'transpose', area: 'song', name: 'Move a song to a new key', text: 'The singer wants it lower. Which chords do you play now?',
    tip: 'Turn the chords into numbers first, then read the numbers in the new key.',
    levels: [{ name: 'Between C, G and D', keys: ['C', 'G', 'D'] }, { name: 'Guitar keys', keys: ['C', 'G', 'D', 'A', 'E'] }, { name: 'All keys', keys: ROOTS }],
    pool: () => ['axis', 'axis6', 'fifties', 'three', 'fourfirst', 'turn'],
    make(l, item, rng) {
      const p = PROGS.find(x => x.id === item), [a, b] = mixUp(l.keys, rng).slice(0, 2).map(root => ({ root, mode: 'major' })), from = loopChords(p, a), to = loopChords(p, b);
      return { key: b, keyAge: 0, mode: 'sequence', item: `To ${keyText(b)}`, prompt: `This is in ${keyText(a)}. Play it in ${keyText(b)}.`, lead: [], play: [], after: [...chordRow(from, 0.7), ...chordRow(to, 0.8, 3.1)], view: { type: 'chords', chords: from }, options: chordsInKey(b).filter(c => c.q !== 'dim').map(c => ({ ...chordOption({ root: c.root, q: c.q }), hue: semis(c.deg), play: chordRow([c], 1.2) })), answer: to.map(symbolOf), chords: to, explain: `${progNums(p)}: ${chordList(from)} in ${keyText(a)} becomes ${chordList(to)} in ${keyText(b)}.` };
    }
  },
  {
    id: 'findkey', area: 'song', name: 'Find the key', text: 'Which key is this song in? The first thing to ask about any chord sheet.',
    tip: 'Look for the chord that feels like home, often the first or last. Two major chords a whole step apart are usually IV and V.',
    levels: [{ name: 'Starts at home', ids: ['axis', 'fifties', 'three', 'twist'], keys: EASY_KEYS }, { name: 'Starts somewhere else', ids: ['axis6', 'fourfirst'], keys: EASY_KEYS }, { name: 'Major and minor', ids: ['axis', 'fifties', 'andalus', 'min451', 'minwalk'], keys: ['C', 'G', 'D', 'A', 'E'] }],
    pool: l => l.ids,
    make(l, item, rng) {
      const p = PROGS.find(x => x.id === item), key = { root: pickFrom(l.keys, rng), mode: p.mode }, end = chordAt(key, '1', p.mode === 'minor' ? 'min' : 'maj'), row = loopChords(p, key), cs = symbolOf(row[3]) === symbolOf(end) ? row : [...row, end], opt = k => ({ id: keyText(k), label: keyText(k), hue: null });
      const near = p.mode === 'major' ? [['5', 'major'], ['4', 'major'], ['2', 'major'], ['6', 'minor'], ['2', 'minor']] : [['b3', 'major'], ['5', 'minor'], ['4', 'minor'], ['b7', 'major']];
      return { key, keyAge: 0, mode: 'choice', item: p.mode === 'minor' ? 'Minor keys' : l.ids.includes('axis6') ? 'Songs that start away from home' : 'Major keys', prompt: 'Which key are these chords in?', lead: [], play: [], after: chordRow(cs), view: { type: 'chords', chords: cs }, options: fourOf(opt(key), near.map(([d, m]) => opt({ root: keyName(pcOf(spellRaw(key.root, d)), m), mode: m })), rng), answer: keyText(key), chords: cs, explain: `As numbers in ${keyText(key)}: ${cs.map(c => roman(c, key)).join(' ')}.` };
    }
  },
  {
    id: 'outsider', area: 'song', name: 'Spot the surprise', text: 'One chord does not belong to the key. Find it, and learn what it does there.',
    tip: 'Go through the key’s own chords. A minor IV, a ♭VII or a major II are the usual surprises.',
    levels: [{ name: 'Common keys', keys: ['C', 'G', 'D'] }, { name: 'More keys', keys: ROOTS }],
    pool: () => ['4 min', 'b7 maj', '3 7', '2 7', 'b6 maj', '1 7'],
    make(l, item, rng) {
      const key = { root: pickFrom(l.keys, rng), mode: 'major' }, [deg, q] = item.split(' '), odd = chordAt(key, deg, q);
      const row = { '4 min': [['1', 'maj'], ['4', 'maj'], 0, ['1', 'maj']], 'b7 maj': [['1', 'maj'], 0, ['4', 'maj'], ['5', 'maj']], '3 7': [['1', 'maj'], 0, ['6', 'min'], ['4', 'maj']], '2 7': [['1', 'maj'], ['6', 'min'], 0, ['5', 'maj']], 'b6 maj': [['1', 'maj'], ['5', 'maj'], 0, ['4', 'maj']], '1 7': [['1', 'maj'], 0, ['4', 'maj'], ['5', 'maj']] }[item];
      const cs = row.map(x => x ? chordAt(key, x[0], x[1]) : odd), next = cs[cs.indexOf(odd) + 1], opts = [...new Map(cs.map(c => [symbolOf(c), c])).values()];
      const why = item === '1 7' ? `${symbolOf(odd)} has a note from outside the key. It turns home into the V of ${symbolOf(next)}, so it leans there.` : explain(odd, key, next).text;
      return { key, keyAge: 0, mode: 'choice', item: `${romanOf(deg, q, 'major')} in major`, prompt: `Which chord is from outside ${keyText(key)}?`, lead: [], play: chordRow(cs), after: chordRow(cs), view: { type: 'chords', chords: cs }, options: opts.map(c => ({ ...chordOption(c), play: chordRow([c], 1.2) })), answer: symbolOf(odd), chords: cs, explain: `${symbolOf(odd)} is ${romanOf(deg, q, 'major')}. ${why}` };
    }
  },

  /* ===== The guitar neck ===== */
  {
    id: 'fretname', area: 'guitar', name: 'Name the note', text: 'A spot on the neck lights up. What is it called?',
    tip: 'Learn the two lowest strings first: they name your barre chords. Between E and F, and B and C, there is only one fret.',
    levels: [{ name: 'Low E and A string', strings: [0, 1], hi: 5, natural: true }, { name: 'All strings to fret 5', strings: [0, 1, 2, 3, 4, 5], hi: 5, natural: true }, { name: 'All strings to fret 12', strings: [0, 1, 2, 3, 4, 5], hi: 12, natural: true }, { name: 'With sharps and flats', strings: [0, 1, 2, 3, 4, 5], hi: 12 }],
    pool: l => l.strings.map(String),
    make(l, item, rng) {
      const spot = pickFrom(neckPlaces(0, l.hi, [+item]).filter(p => !l.natural || isNatural(p.m)), rng), pcs = l.natural ? NATURAL : [...Array(12).keys()];
      return { mode: 'choice', item: `Notes on the ${stringWord(+item)} string`, prompt: 'Which note is this?', lead: [], play: [], after: [{ t: 0, n: [spot.m], d: 1.5 }], view: { type: 'neck', hi: l.hi, marks: [{ ...spot, cls: 'ask', label: '?' }], reveal: [{ ...spot, cls: 'root', label: bothNames(spot.m).split('/')[0] }] },
        options: pcs.map(noteOption), answer: String(mod(spot.m, 12)), explain: `${bothNames(spot.m)}, ${stringWord(spot.st)} string, ${spot.f ? 'fret ' + spot.f : 'open'}.` };
    }
  },
  {
    id: 'fretfind', area: 'guitar', name: 'Find every place', text: 'Mark every place a note appears on the neck.',
    tip: 'Use octaves: two strings up and two frets up from the E and A strings gives the same note.',
    levels: [{ name: 'First four frets', hi: 4, pool: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] }, { name: 'Whole neck to fret 12', hi: 12, pool: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] }, { name: 'Sharps and flats too', hi: 12, pool: ['C#', 'Eb', 'F#', 'Ab', 'Bb'] }],
    pool: l => l.pool,
    make(l, item) {
      const spots = neckPlaces(0, l.hi).filter(p => mod(p.m, 12) === pcOf(item));
      return { mode: 'taps', item: `Every ${noteName(item)}`, prompt: `Mark every ${noteName(item)} from the open strings to fret ${l.hi}.`, lead: [], play: [], after: melody(spots.map(s => s.m), 0.25), view: { type: 'neck', hi: l.hi, marks: [], reveal: spots.map(s => ({ ...s, cls: 'root', label: noteName(item) })) }, options: null, answer: spots.map(s => noteKeyOf(s.st, s.f)), explain: `${spots.length} places. The same shape between them repeats all over the neck.` };
    }
  },
  {
    id: 'fretiv', area: 'guitar', name: 'Intervals on the neck', text: 'The root is marked R. What is the other note, seen from the root?',
    tip: 'Shapes repeat on all strings, except across G and B, where everything moves up one fret.',
    levels: [{ name: 'Fifth, fourth and octave', pool: ['4', '5', '8'] }, { name: 'Thirds and fifth', pool: ['b3', '3', '5'] }, { name: 'Sevenths and octave', pool: ['b7', '7', '8'] }, { name: 'All', pool: ['2', 'b3', '3', '4', 'b5', '5', '6', 'b7', '7', '8'] }],
    pool: l => l.pool,
    make(l, item, rng) {
      const all = neckPlaces(1, 11, [0, 1, 2, 3]).flatMap(r => neckPlaces(Math.max(0, r.f - 3), Math.min(12, r.f + 4), [r.st, r.st + 1, r.st + 2].filter(s => s < 6)).filter(p => p.m - r.m === semis(item) && p.st !== r.st).map(p => [r, p])), [r, p] = pickFrom(all, rng), root = plainName(r.m), name = id => intervalName(id);
      return { mode: 'choice', item: `${earInterval(item === 'b5' ? '#4' : item).name} on the neck`, prompt: 'Which interval above the root is the marked note?', lead: [], play: [], after: [...melody([r.m, p.m], 0.6), block([r.m, p.m], 1.5, 1.4)],
        view: { type: 'neck', lo: Math.max(0, r.f - 4), hi: 13, marks: [{ ...r, cls: 'root', label: 'R' }, { ...p, cls: 'ask', label: '?' }], reveal: [{ ...r, cls: 'root', label: noteName(root) }, { ...p, cls: role(item), label: ivFmt(item) }] },
        options: l.pool.map(id => ({ id, label: ivFmt(id), sub: name(id), hue: semis(id), play: melody([r.m, r.m + semis(id)], 0.6) })), answer: item, explain: `${ivFmt(item)}: ${noteName(root)} to ${spell(root, item)}. ${p.st - r.st === 1 ? 'One string' : 'Two strings'} up and ${p.f === r.f ? 'the same fret' : `${Math.abs(p.f - r.f)} fret${Math.abs(p.f - r.f) > 1 ? 's' : ''} ${p.f > r.f ? 'up' : 'down'}`}.` };
    }
  },
  {
    id: 'fretdeg', area: 'guitar', name: 'Build from the root', text: 'The root is marked. Tap the third, the fifth or the seventh next to it.',
    tip: 'Know the third and the seventh near every root, and you can change any chord with one finger.',
    levels: [{ name: 'Fifth and octave', pool: ['5', '8'] }, { name: 'Major and minor third', pool: ['b3', '3'] }, { name: 'Chord notes', pool: ['b3', '3', '5', 'b7', '7'] }, { name: 'All steps', pool: ['2', 'b3', '3', '4', '5', 'b6', '6', 'b7', '7'] }],
    pool: l => l.pool,
    make(l, item, rng) {
      const st = between(0, 3, rng), f = between(3, 9, rng), lo = f - 3, hi = f + 4, r = { st, f, m: neckMidi(st, f) }, root = plainName(r.m), pc = mod(r.m + semis(item), 12);
      const good = neckPlaces(lo, hi).filter(p => mod(p.m, 12) === pc && p.m > r.m);
      return { mode: 'tap', item: `Find ${ivFmt(item)} on the neck`, prompt: `Tap ${item === '8' ? 'an octave' : 'the ' + ivFmt(item)} above the marked root.`, lead: [], play: [], after: melody([r.m, good[0].m], 0.6), view: { type: 'neck', lo, hi, marks: [{ ...r, cls: 'root', label: 'R' }], reveal: [{ ...r, cls: 'root', label: noteName(root) }, ...good.map(p => ({ ...p, cls: role(item), label: ivFmt(item) }))] }, options: null, answer: good.map(p => noteKeyOf(p.st, p.f)), explain: `${ivFmt(item)} of ${noteName(root)} is ${spell(root, item)}. ${good.length > 1 ? 'All the places in this area are shown.' : ''}` };
    }
  },
  {
    id: 'grip', area: 'guitar', name: 'Name the chord shape', text: 'See a chord diagram and name the chord.',
    tip: 'Find the lowest string that is played: in these shapes it is the root and gives the chord its name.',
    levels: [{ name: 'Open chords', open: true, qs: ['maj', 'min'] }, { name: 'Open sevenths', open: true, qs: ['7', 'm7', 'maj7'] }, { name: 'Barre chords', open: false, qs: ['maj', 'min'] }, { name: 'Barre sevenths', open: false, qs: ['7', 'm7', 'maj7'] }],
    pool: l => l.qs,
    make(l, item, rng) {
      const shapes = [...Array(12).keys()].flatMap(pc => chordShapes(pc, item).filter(p => l.open ? isOpenGrip(p) : p.base > 0 && 'EA'.includes(p.letter) && p.hi <= 12).map(p => ({ p, pc }))), { p, pc } = pickFrom(shapes, rng), c = { root: keyName(pc, family(item) === 'min' ? 'minor' : 'major'), q: item };
      const others = [...l.qs.filter(q => q !== item).map(q => ({ root: c.root, q })), ...[5, 7, 2, 10].map(s => ({ root: keyName(pc + s, family(item) === 'min' ? 'minor' : 'major'), q: item }))];
      return { mode: 'choice', item: `${chordById(item).name} shapes, ${l.open ? 'open' : 'barre'}`, prompt: 'Which chord is this?', lead: [], play: [], after: [...melody(positionMidis(p), 0.16), block(positionMidis(p), 1.2, 1.8)], view: { type: 'grip', p, chord: c }, options: fourOf(chordOption(c), others.map(chordOption), rng), answer: symbolOf(c), chords: [c], explain: `${symbolOf(c)}, the ${p.letter} shape${p.base > 0 ? ` moved up ${p.base} fret${p.base > 1 ? 's' : ''}` : ''}: ${chordTones(c).map(t => t.name).join(' ')}.` };
    }
  },
  {
    id: 'triadroot', area: 'guitar', name: 'Find the root in a triad', text: 'Three notes on three strings. Tap the one that names the chord.',
    tip: 'Small triads on the thin strings are what you hear as fills in pop and folk. The root moves between the strings with each inversion.',
    levels: [{ name: 'Top three strings, major', sets: [3], qs: ['maj'] }, { name: 'Major and minor', sets: [3], qs: ['maj', 'min'] }, { name: 'All string sets', sets: [0, 1, 2, 3], qs: ['maj', 'min'] }],
    pool: () => ['0', '1', '2'],
    make(l, item, rng) {
      const q = pickFrom(l.qs, rng), low = pickFrom(l.sets, rng), all = [...Array(12).keys()].flatMap(pc => triadVoicings(pc, q, low, 0, 12).filter(v => v.inversion === +item).map(v => ({ v, pc }))), { v, pc } = pickFrom(all, rng), root = keyName(pc, q === 'min' ? 'minor' : 'major');
      const spots = v.frets.map((f, i) => ({ st: low + i, f, m: neckMidi(low + i, f) })), r = spots.find(s => mod(s.m, 12) === pc);
      return { mode: 'tap', only: spots.map(s => noteKeyOf(s.st, s.f)), item: `${INVERSION_NAMES[+item]} triads`, prompt: `This is a ${q === 'maj' ? 'major' : 'minor'} chord. Tap its root.`, lead: [], play: [block(spots.map(s => s.m), 0, 1.8)], after: [...melody(spots.map(s => s.m), 0.3), block(spots.map(s => s.m), 1.1, 1.5)],
        view: { type: 'neck', hi: 13, marks: spots.map(s => ({ ...s, cls: 'ask', label: '' })), reveal: spots.map(s => { const t = tonesOf(root, TRIAD_IVS[q]).find(x => x.pc === mod(s.m, 12)); return { ...s, cls: t.role, label: t.name }; }) }, options: null, answer: [noteKeyOf(r.st, r.f)], explain: `${noteName(root)}${q === 'min' ? 'm' : ''} in ${INVERSION_NAMES[+item].toLowerCase()}. The root is on the ${stringWord(r.st)} string.` };
    }
  },

  /* ===== The keys ===== */
  {
    id: 'keychord', area: 'piano', name: 'Build the chord', text: 'Press the notes of a chord, on the screen or a MIDI keyboard.',
    tip: 'Count half steps from the root: major is 4 then 3, minor is 3 then 4. Any octave and any order counts.',
    levels: [{ name: 'Major and minor, white roots', roots: ['C', 'D', 'E', 'F', 'G', 'A'], pool: ['maj', 'min'] }, { name: 'Every root', roots: ROOTS, pool: ['maj', 'min'] }, { name: 'Sus and diminished', roots: ['C', 'D', 'E', 'F', 'G', 'A'], pool: ['sus2', 'sus4', 'dim'] }, { name: 'Sevenths', roots: ['C', 'D', 'E', 'F', 'G', 'A', 'Bb'], pool: ['7', 'maj7', 'm7'] }],
    pool: l => l.pool,
    make(l, item, rng) {
      const c = { root: pickFrom(l.roots, rng), q: item }, low = 60 + pcOf(c.root) - (pcOf(c.root) > 7 ? 12 : 0), ms = chordType(item).iv.map(iv => low + semis(iv));
      return { mode: 'keyset', item: `${chordType(item).name} on the keys`, prompt: `Play ${symbolOf(c)}.`, lead: [], play: [], after: [...melody(ms, 0.28), block(ms, 1.2, 1.6)], view: { type: 'keys', marks: [], reveal: ms, tones: chordTones(c) }, options: null, answer: chordPcs(c), chords: [c], explain: `${symbolOf(c)}: ${chordTones(c).map(t => `${ivFmt(t.iv)} = ${t.name}`).join(', ')}.` };
    }
  },
  {
    id: 'keyread', area: 'piano', name: 'Name the chord on the keys', text: 'Three keys are pressed. Which chord is it?',
    tip: 'Stack the notes in thirds in your head. The lowest note of that stack is the root.',
    levels: [{ name: 'Root position', inv: [0], qs: ['maj', 'min'] }, { name: 'Inversions', inv: [1, 2], qs: ['maj', 'min'] }, { name: 'Sevenths', inv: [0, 1, 2, 3], qs: ['7', 'maj7', 'm7'] }],
    pool: l => l.inv.map(String),
    make(l, item, rng) {
      const q = pickFrom(l.qs, rng), c = { root: pickFrom(['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb'], rng), q }, v = nearestTo(closeVoicings(pcOf(c.root), chordType(q).iv).filter(x => x.inversion === +item), PIANO_CENTER);
      const others = [{ root: c.root, q: l.qs.find(x => x !== q) }, ...[4, 7, 9, 3].map(s => ({ root: keyName(pcOf(c.root) + s, 'major'), q })), ...v.notes.slice(1).map(m => ({ root: plainName(m), q }))].filter(o => pcOf(o.root) !== pcOf(c.root) || o.q !== q);
      return { mode: 'choice', item: `${INVERSION_NAMES[+item]} on the keys`, prompt: 'Which chord is this?', lead: [], play: [], after: [...melody(v.notes, 0.28), block(v.notes, 1.2, 1.6)], view: { type: 'keys', marks: v.notes, reveal: v.notes, tones: chordTones(c) }, options: fourOf(chordOption(c), others.map(chordOption), rng), answer: symbolOf(c), chords: [c], explain: `${symbolOf(c)} in ${INVERSION_NAMES[+item].toLowerCase()}: ${v.notes.map(m => chordTones(c).find(t => t.pc === mod(m, 12)).name).join(' ')} from the bottom.` };
    }
  },
  {
    id: 'nearest', area: 'piano', name: 'The nearest inversion', text: 'You hold one chord. Which way of playing the next one moves the hand least?',
    tip: 'Keep the notes the chords share and move the others a step. That is what makes accompaniment sound smooth.',
    levels: [{ name: 'Chords from the four-chord loop', next: [['5', 'maj'], ['6', 'min'], ['4', 'maj']], keys: ['C', 'G', 'F'] }, { name: 'More keys', next: [['5', 'maj'], ['6', 'min'], ['4', 'maj'], ['2', 'min'], ['3', 'min']], keys: ['C', 'G', 'D', 'A', 'E', 'F', 'Bb'] }],
    pool: l => l.next.map(n => n.join(' ')),
    make(l, item, rng) {
      const key = { root: pickFrom(l.keys, rng), mode: 'major' }, a = chordAt(key, '1', 'maj'), b = chordAt(key, ...item.split(' ')), hold = pickFrom(closeVoicings(pcOf(a.root), chordType('maj').iv, 55, 76), rng).notes;
      const near = [0, 1, 2].map(k => closeVoicings(pcOf(b.root), chordType(b.q).iv, 50, 81).filter(x => x.inversion === k).reduce((p, x) => voiceDistance(hold, x.notes) < voiceDistance(hold, p.notes) ? x : p)), best = near.reduce((p, x) => voiceDistance(hold, x.notes) < voiceDistance(hold, p.notes) ? x : p), shared = hold.filter(m => best.notes.includes(m)).length;
      return { key, keyAge: 0, mode: 'choice', item: `Nearest ${romanOf(...item.split(' '), 'major')} from I`, prompt: `You hold ${symbolOf(a)}. Which ${symbolOf(b)} is nearest?`, lead: [], play: [], after: [block(hold, 0, 1), block(best.notes, 1, 1.6)], view: { type: 'keys', marks: hold, reveal: best.notes, tones: chordTones(b), markTones: chordTones(a) }, options: near.map(x => ({ id: x.inversion, label: INVERSION_NAMES[x.inversion], sub: x.notes.map(m => chordTones(b).find(t => t.pc === mod(m, 12)).name).join(' '), hue: null, play: [block(hold, 0, 0.9), block(x.notes, 0.9, 1.4)] })), answer: best.inversion, chords: [a, b], explain: `${INVERSION_NAMES[best.inversion]}. ${shared ? `${shared === 1 ? 'One note is' : shared + ' notes are'} shared and stay${shared === 1 ? 's' : ''} where ${shared === 1 ? 'it is' : 'they are'}; the rest move a step or two` : 'The chords share no notes, so every finger moves a step or two'}.` };
    }
  },

  /* ===== Read and spell ===== */
  {
    id: 'staff', area: 'theory', name: 'Read notes', text: 'See a note on the staff and name it.',
    tip: 'Learn a few landmarks: treble G curls around the second line, bass F sits between the dots, and middle C lies between the staves.',
    levels: [{ name: 'Treble clef', pool: ['treble'] }, { name: 'Bass clef', pool: ['bass'] }, { name: 'Both, with ledger lines', pool: ['treble', 'bass'], wide: true }],
    pool: l => l.pool,
    make(l, item, rng) {
      const [lo, hi] = item === 'treble' ? (l.wide ? [26, 42] : [30, 38]) : (l.wide ? [14, 30] : [18, 26]), line = between(lo, hi, rng), letter = mod(line, 7), octave = Math.floor(line / 7), m = 12 * (octave + 1) + NATURAL[letter];
      return { mode: 'choice', item: `${item === 'treble' ? 'Treble' : 'Bass'} clef`, prompt: 'Which note is this?', lead: [], play: [], after: [{ t: 0, n: [m], d: 1.4 }], view: { type: 'staff', clef: item, line }, options: [...LETTERS].map((x, i) => ({ id: i, label: noteName(x), hue: null })), answer: letter, explain: `${noteName(LETTERS[letter])}${octave}, ${staffPlace(line - (item === 'treble' ? 30 : 18))}.` };
    }
  },
  {
    id: 'keysig', area: 'theory', name: 'Key signatures', text: 'How many sharps or flats, and which key?',
    tip: 'With sharps, the key is a half step above the last sharp. With flats, it is the second to last flat.',
    levels: [{ name: 'Up to three', keys: ['C', 'G', 'D', 'A', 'F', 'Bb', 'Eb'], mode: 'major' }, { name: 'All major keys', keys: ROOTS, mode: 'major' }, { name: 'Minor keys', keys: ['A', 'E', 'B', 'F#', 'C#', 'D', 'G', 'C', 'F'], mode: 'minor' }],
    pool: l => l.keys,
    make(l, item, rng) {
      const sig = keySignature(item, l.mode), opt = r => ({ id: r, label: keyText({ root: r, mode: l.mode }), hue: null });
      const n = sig.letters.length, txt = n ? `${n} ${sig.acc > 0 ? 'sharp' : 'flat'}${n > 1 ? 's' : ''}: ${sig.letters.map(x => noteName(x + (sig.acc > 0 ? '#' : 'b'))).join(' ')}` : 'No sharps or flats';
      return { mode: 'choice', item: keyText({ root: item, mode: l.mode }), prompt: `Which ${l.mode} key has this signature?`, lead: [], play: [], after: keyCadence({ root: item, mode: l.mode }), view: { type: 'staff', clef: 'treble', sig }, options: fourOf(opt(item), l.keys.map(opt), rng), answer: item, explain: `${txt}.` };
    }
  },
  {
    id: 'spelliv', area: 'theory', name: 'Count intervals', text: 'What is a minor third above E♭? Work it out in your head.',
    tip: 'Count letters first (E, F, G is a third), then half steps to see whether it is ♭ or ♯.',
    levels: [{ name: 'Thirds and fifths', pool: ['b3', '3', '5'], roots: ['C', 'D', 'E', 'F', 'G', 'A'] }, { name: 'All common intervals', pool: ['2', 'b3', '3', '4', '5', '6', 'b7', '7'], roots: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] }, { name: 'From any note', pool: ['2', 'b3', '3', '4', '5', 'b6', '6', 'b7', '7'], roots: ROOTS.filter(r => r !== 'Db') }],
    pool: l => l.pool,
    make(l, item, rng) {
      const root = pickFrom(l.roots, rng), right = spellRaw(root, item), low = midiOf(root), opt = n => ({ id: n, label: noteName(n), hue: null }), p = parseNote(right), L2 = LETTERS[p.L];
      const others = [L2, L2 + '#', L2 + 'b', LETTERS[mod(p.L + 1, 7)], LETTERS[mod(p.L - 1, 7)]].filter(n => n !== right && !/E#|B#|Cb|Fb/.test(n));
      return { mode: 'choice', item: `${earInterval(item).name}, spelled`, prompt: `What is a ${earInterval(item).name.toLowerCase()} above ${noteName(root)}?`, lead: [], play: [], after: melody([low, low + semis(item)], 0.6), options: fourOf(opt(right), others.map(opt), rng), answer: right, explain: `${noteName(root)} to ${noteName(right)}: ${semis(item)} half steps.` };
    }
  },
  {
    id: 'spellchord', area: 'theory', name: 'Spell chords', text: 'Which notes make up the chord?',
    tip: 'Every other letter from the root: D F A. Then adjust the third to make it major or minor.',
    levels: [{ name: 'Major and minor', pool: ['maj', 'min'], roots: ['C', 'D', 'E', 'F', 'G', 'A'] }, { name: 'Sevenths', pool: ['7', 'maj7', 'm7'], roots: ['C', 'D', 'E', 'F', 'G', 'A'] }, { name: 'All types, any root', pool: ['maj', 'min', 'dim', 'aug', 'sus4', '7', 'maj7', 'm7'], roots: ROOTS.filter(r => !['Db', 'F#'].includes(r)) }],
    pool: l => l.pool,
    make(l, item, rng) {
      const root = pickFrom(l.roots, rng), text = q => chordById(q).iv.map(iv => spell(root, iv)).join(' '), pool = chordById(item).iv.length === 4 ? ['7', 'maj7', 'm7', 'm7b5'] : ['maj', 'min', 'dim', 'aug', 'sus4'], opt = q => ({ id: text(q), label: text(q), hue: null }), low = midiOf(root) - (pcOf(root) > 7 ? 12 : 0), ms = chordById(item).iv.map(iv => low + semis(iv));
      return { mode: 'choice', item: `${chordById(item).name}, spelled`, prompt: `Which notes are in ${noteName(root)}${chordById(item).sym}?`, lead: [], play: [], after: [...melody(ms, 0.3), block(ms, 1.3, 1.5)], options: fourOf(opt(item), pool.map(opt), rng), answer: text(item), chords: [{ root, q: item }], explain: `${chordById(item).name}: ${chordById(item).iv.map(ivFmt).join(' ')}. ${CHORD_FEEL[item] || ''}` };
    }
  }
];
const noteKeyOf = (st, f) => st + ':' + f;
const midiOf = note => 60 + pcOf(note);
const practiceById = id => PRACTICE.find(x => x.id === id);

/* ---------- What comes next ----------
   mem = { items: { 'interval:b3': { n, ok, m, last } }, levels: { 'interval:0': [1, 0, 1 ...] }, mix: { interval: { 'b3>3': 2 } }, seen: { interval: time } }
   m is how well an item sits: a running average where the newest answers count most. */
const newMemory = () => ({ items: {}, levels: {}, mix: {}, seen: {} });
// What was remembered, read back from a file: only the parts that have the right form are kept
function cleanMemory(d) {
  const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x) : [], N = Number.isFinite, out = { mem: newMemory(), own: {}, songs: {}, learn: {}, day: null, piano: cleanPiano(d && d.piano) };
  const m = d && d.mem || {}, known = k => PRACTICE.some(x => x.id === k.split(':')[0]);
  for (const [k, v] of obj(m.items)) if (known(k) && v && [v.n, v.ok, v.m, v.last].every(N)) out.mem.items[k] = { n: v.n, ok: v.ok, m: v.m, last: v.last };
  for (const [k, v] of obj(m.levels)) if (known(k) && Array.isArray(v)) out.mem.levels[k] = v.filter(x => x === 0 || x === 1).slice(-LEVEL_WINDOW);
  for (const [k, v] of obj(m.seen)) if (known(k) && N(v)) out.mem.seen[k] = v;
  for (const [k, v] of obj(d && d.songs)) if (/^[a-z0-9]{1,30}$/.test(k) && v && [v.stage, v.best, v.last, v.lastRatio, v.due].every(N)) out.songs[k] = { stage: v.stage, best: v.best, last: v.last, lastRatio: v.lastRatio, due: v.due };
  for (const [k, v] of obj(d && d.learn)) if (/^[a-z-]{1,30}$/.test(k) && N(v)) out.learn[k] = v;
  return out;
}
const LEVEL_WINDOW = 20, LEVEL_PASS = 0.85, LEVEL_MIN = 10;
const itemWeight = (it, now) => !it ? 2.2 : 1 + 4 * (1 - it.m) + Math.min(1, (now - it.last) / 864e5 / 7);
function pickItem(mem, ex, pool, last, rng, now) {
  const list = pool.length > 2 ? pool.filter(x => x !== last) : pool, w = list.map(x => itemWeight(mem.items[ex + ':' + x], now));
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}
// The settings of a level: one of the built-in levels, or "custom" with the user's own choice of items
function levelOf(ex, level, own) {
  const E = practiceById(ex);
  if (level === 'custom') return { name: 'My own choice', ...(own || {}), pool: own && own.pool && own.pool.length > 1 ? own.pool : E.levels[0].pool };
  return E.levels[Math.max(0, Math.min(E.levels.length - 1, +level || 0))];
}
function nextQuestion(mem, ex, level, { rng = Math.random, now = Date.now(), prev = null, own = null } = {}) {
  const E = practiceById(ex), l = levelOf(ex, level, own), item = pickItem(mem, ex, E.pool(l), prev && prev.itemId, rng, now);
  return { ...E.make(l, item, rng, prev), ex, level, itemId: item };
}
function remember(mem, q, ok, given, now) {
  const k = q.ex + ':' + q.itemId, it = mem.items[k] || { n: 0, ok: 0, m: 0.5, last: 0 };
  mem.items[k] = { n: it.n + 1, ok: it.ok + (ok ? 1 : 0), m: +(it.m * 0.75 + (ok ? 0.25 : 0)).toFixed(3), last: now };
  const lk = q.ex + ':' + q.level;
  mem.levels[lk] = [...(mem.levels[lk] || []), ok ? 1 : 0].slice(-LEVEL_WINDOW);
  if (!ok && q.mode === 'choice' && given !== null && given !== undefined && practiceById(q.ex).custom) {
    const mix = mem.mix[q.ex] = mem.mix[q.ex] || {}, pair = `${q.answer}>${given}`;
    mix[pair] = (mix[pair] || 0) + 1;
  }
  mem.seen[q.ex] = now;
  return mem;
}
// 0 not started, 1 started, 2 on the way (10 answers, 70 % right), 3 passed (10 answers, 85 % of the last 20 right)
function levelState(mem, ex, level) {
  const a = mem.levels[ex + ':' + level] || [];
  if (!a.length) return 0;
  const r = a.reduce((x, y) => x + y, 0) / a.length;
  return a.length >= LEVEL_MIN && r >= LEVEL_PASS ? 3 : a.length >= LEVEL_MIN && r >= 0.7 ? 2 : 1;
}
const currentLevel = (mem, ex) => { const n = practiceById(ex).levels.length; for (let i = 0; i < n; i++) if (levelState(mem, ex, i) < 3) return i; return n - 1; };
// The two answers mixed up most often, for a round with just those
function mostMixed(mem, ex, min = 3) {
  const sums = {};
  for (const [pair, n] of Object.entries(mem.mix[ex] || {})) { const k = pair.split('>').sort().join('>'); sums[k] = (sums[k] || 0) + n; }
  const best = Object.entries(sums).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= min ? { items: best[0].split('>'), n: best[1] } : null;
}

/* ---------- Today's session ----------
   Four short blocks: two by ear, one about songs, one on the instrument or in theory. In each area the exercise that
   has waited longest or goes worst comes first, and a new one is opened when the one before it is under way. */
const PATHS = {
  ear: ['degree', 'chord', 'interval', 'melody', 'rhythm', 'echo', 'scale', 'inversion'],
  song: ['numeral', 'cadence', 'prog', 'findkey', 'analyse', 'transpose', 'outsider', 'form'],
  guitar: ['fretname', 'fretiv', 'grip', 'spellchord', 'fretdeg', 'fretfind', 'triadroot', 'spelliv'],
  piano: ['keychord', 'keyread', 'spellchord', 'nearest', 'staff', 'keysig', 'spelliv']
};
function dayPlan(mem, instrument, now) {
  const choose = (path, n) => {
    const started = path.filter(ex => mem.seen[ex]), next = path.find(ex => !mem.seen[ex]);
    const open = started.length < n ? path.slice(0, n) : next && started.every(ex => levelState(mem, ex, 0) >= 2) ? [...started, next] : started;
    const need = ex => { if (!mem.seen[ex]) return 2.4; const a = mem.levels[ex + ':' + currentLevel(mem, ex)] || []; return Math.min(3, (now - mem.seen[ex]) / 864e5) + 1.5 * (1 - (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0.5)); };
    return [...open].sort((a, b) => need(b) - need(a) || path.indexOf(a) - path.indexOf(b)).slice(0, n);
  };
  const [e1, e2] = choose(PATHS.ear, 2), [s] = choose(PATHS.song, 1), [g] = choose(PATHS[instrument] || PATHS.guitar, 1);
  return [e1, s, e2, g].filter(Boolean).map(ex => ({ ex, level: currentLevel(mem, ex), n: 5 }));
}

/* How long an answer stays on screen, in seconds. 'auto' gives time to read the text at three words a second, and
   whatever is chosen, the sound is never cut off. */
function lookSeconds(choice, text, sound) {
  if (choice === 'next') return Infinity;
  const words = text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
  return Math.max(choice === 'auto' ? Math.max(3, 1.5 + words / 3) : +choice, sound + 0.5);
}

/* ================= ANSWERS FROM THE COMPUTER KEYBOARD =================
   What is typed is compared with the choices in a plain spelling: small letters, # for sharp, ♭ for flat, m for minor
   (so b is always the note), and numbers for numerals: 6 or 6m is vi, 7♭ or ♭7 is ♭VII. */
const NUMERALS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];
const plainText = s => s.replace(/ minor$/, 'm').replace(/ major$/, '').replace(/\s/g, '').replace(/♯/g, '#').toLowerCase();
// Every spelling of each label, or null when the labels are not notes, chords, keys, numbers or numerals
function typedNames(labels) {
  const names = labels.map(label => {
    if (typeof label !== 'string') return null;
    let m = label.match(/^([♭♯]?)([1-9]|[IViv]+)$/);
    if (m) {
      const acc = m[1].replace('♯', '#'), at = NUMERALS.indexOf(m[2].toLowerCase()) + 1, n = at || m[2];
      if (!at && !/\d/.test(m[2])) return null;
      const minor = at && m[2] === m[2].toLowerCase() ? 'm' : '';
      return [...new Set([acc + n + minor, n + acc + minor])];
    }
    m = label.match(/^([A-H][♭♯])\/([A-H][♭♯]?)$/);   // both names of a black key
    if (m && Math.abs(parseTyped(m[1]) - parseTyped(m[2])) % 12 === 0) return [m[1], m[2]].flatMap(flatName);
    if (/^[A-H][♭♯]*( [A-H][♭♯]*)+$/.test(label)) return [plainText(label)];                       // the notes of a chord, or a form
    return /^[A-H][♭♯]*( major| minor|(m|maj|dim|sus|add|aug|\d|°|ø|\+|\(|\/).*)?$/.test(label) ? flatName(label) : null;
  });
  if (!names.length || names.some(x => !x)) return null;
  // The number alone is enough for a minor numeral when no other choice has that number
  return names.map((own, i) => own[0].endsWith('m') && /^[#♭]?\d/.test(own[0]) && !names.some((o, j) => j !== i && o.includes(own[0].slice(0, -1))) ? [...own, ...own.map(x => x.slice(0, -1))] : own);
}
// With German and Nordic names B is B flat, and B♭ is understood too
const flatName = label => { const p = plainText(label); return naming.system === 'no' && /^b(?![♭#])/.test(p) ? [p, 'b♭' + p.slice(1)] : [p]; };
const TYPED_PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, h: 11 };
function parseTyped(name) {
  const p = plainText(name), nordic = naming.system === 'no', base = p[0] === 'b' ? (nordic ? 10 : 11) : TYPED_PC[p[0]];
  if (nordic && p === 'b♭') return 10;
  return (base + (p[1] === '#' ? 1 : p[1] === '♭' ? 11 : 0)) % 12;
}
// All notes with their pitch class, for playing by typing
const typedNotes = () => [...(naming.system === 'no' ? 'cdefgabh' : 'cdefgab')].flatMap(l => ['', '#', '♭'].map(acc => ({ v: parseTyped(l + acc), names: [l + acc] })));

/* One key more. opts = [{ v, names }], keys = { sharp, flat }, many: more than one answer can be typed after another.
   Gives { buf, picks: [values], known } or null when the key means nothing here. */
function typeKey(buf, key, opts, keys, many) {
  const fits = s => opts.some(o => o.names.some(n => n.startsWith(s)));
  let c = key.length === 1 ? key.toLowerCase() : '';
  if (!c || c === ' ') return null;
  if (c === '♯' || c === '#' || c === keys.sharp) c = '#';
  else if (c === '♭' || c === keys.flat && (c !== 'b' || buf && fits(buf + '♭'))) c = '♭';
  if (c === 'h' && naming.system !== 'no') c = 'b';
  const picks = [], digits = opts.every(o => /\d/.test(o.names[0][0] + o.names[0][1]) && !/^[a-h]/.test(o.names[0]));
  if (buf && fits(buf + c)) buf += c;
  else if (digits ? /[\d#♭]/.test(c) : /[a-h]/.test(c)) {
    if (many) picks.push(...typedPick(buf, opts));
    buf = c;
  } else if (!digits && buf && /[\d#♭]/.test(c)) buf += c;
  else return !digits && c === '♭' || c === '#' ? { buf, picks, known: true } : null;
  // Complete as soon as no other choice begins the same way; otherwise Enter, or the next note, settles it
  const hit = typedPick(buf, opts);
  if (hit.length && !opts.some(o => o.v !== hit[0] && o.names.some(n => n.startsWith(buf)))) { picks.push(hit[0]); buf = ''; }
  return { buf, picks, known: !buf || fits(buf) };
}
const typedPick = (buf, opts) => { const o = buf && opts.find(x => x.names.includes(buf)); return o ? [o.v] : []; };
