// Verifies songs and harmony (static/harmony.js) and the exercises (static/exercises.js).
// Run with:  node verify_practice.mjs
// The script loads the same files as the page. The expected answers are written out by hand.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const src = ['theory', 'harmony', 'exercises', 'piano'].map(f => readFileSync(new URL(`./static/${f}.js`, import.meta.url), 'utf8')).join('\n');
const H = new Function(`${src}
  return { parseChord, symbolOf, chordPcs, gripFor, positionMidis, parseChart, chordsOf, findKey, keyText, roman, explain, songPatterns, transposeChord, hiddenAt, nextReview, HIDE_STEPS,
    SONG_LIBRARY, PROGS, loopChords, knownProg, capoChoices, PRACTICE, AREAS, nextQuestion, remember, newMemory, levelState, currentLevel, mostMixed, dayPlan, practiceById, rhythmHits, spell, naming, lookSeconds, typedNames, typedNotes, typeKey, typedPick,
    CHORDS, CHART_CHORDS, MINOR_ROOTS, ROOTS, pcOf, TUNING, PATHS, chordType };`)();
let n = 0;
const eq = (a, b, what) => { n++; assert.deepEqual(a, b, what); };
const ok = (a, what) => { n++; assert.ok(a, what); };
let seed = 7;
const rng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* How long an answer stays */
eq(H.lookSeconds('auto', 'Right', 1), 3, 'a short answer stays three seconds');
eq(H.lookSeconds('auto', 'one two three four five six – seven eight nine ten eleven twelve', 1), 5.5, 'three words a second');
eq(H.lookSeconds('auto', 'Right', 6), 6.5, 'the sound is not cut off');
eq(H.lookSeconds('8', 'Right', 1), 8); eq(H.lookSeconds('3', 'Right', 4), 4.5); eq(H.lookSeconds('next', 'Right', 1), Infinity);

/* Typed answers: every key of a word in turn, then Enter. Returns the labels that were chosen */
const typed = (labels, text, { many = false, sharp = "'", flat = '-', enter = true } = {}) => {
  const names = labels && H.typedNames(labels), opts = labels ? names.map((x, i) => ({ v: labels[i], names: x })) : H.typedNotes(), out = [];
  let buf = '';
  for (const k of text) { const r = H.typeKey(buf, k, opts, { sharp, flat }, many); if (!r) { out.push('?' + k); continue; } out.push(...r.picks); buf = r.buf; }
  return enter ? [...out, ...H.typedPick(buf, opts)] : out;
};
const twelve = ['C', 'C♯/D♭', 'D', 'D♯/E♭', 'E', 'F', 'F♯/G♭', 'G', 'G♯/A♭', 'A', 'A♯/B♭', 'B'];
eq(typed(twelve, "f'"), ['F♯/G♭']); eq(typed(twelve, 'd-'), ['C♯/D♭']); eq(typed(twelve, 'F#'), ['F♯/G♭']); eq(typed(twelve, 'b-'), ['A♯/B♭']);
eq(typed(twelve, 'f'), ['F']); eq(typed(twelve, 'f', { enter: false }), [], 'F waits, since F sharp is a choice');
eq(typed(['F', 'G', 'A'], 'f', { enter: false }), ['F'], 'F is enough when there is no F sharp');
eq(typed(twelve, 'gf'), ['F'], 'a new letter corrects the one before');
eq(typed(twelve, 'eb', { flat: 'b' }), ['D♯/E♭']); eq(typed(twelve, 'b', { flat: 'b' }), ['B']); eq(typed(twelve, 'fs', { sharp: 's' }), ['F♯/G♭']);
eq(typed(['Em', 'E', 'E7', 'G'], 'em'), ['Em']); eq(typed(['Em', 'E', 'E7', 'G'], 'e'), ['E']); eq(typed(['Em', 'E', 'E7', 'G'], 'e7'), ['E7']);
eq(typed(['B♭m', 'F♯m', 'B♭'], "f'm"), ['F♯m']); eq(typed(['E minor', 'G major'], 'em'), ['E minor']); eq(typed(['C/E', 'C', 'G'], 'c/e'), ['C/E']);
eq(typed(['C', 'G', 'Am', 'F'], 'cgamf', { many: true, enter: false }), ['C', 'G', 'Am', 'F'], 'four chords in a row');
eq(typed(['1', '3', '5'], '3'), ['3']); eq(typed(['1', '♭3', '3', '5'], '3-'), ['♭3']); eq(typed(['1', '♭3', '3', '5'], '-3'), ['♭3']); eq(typed(['1', '♭3', '3', '5'], '3'), ['3']);
eq(typed(['I', 'IV', 'V', 'vi'], '1564', { many: true }), ['I', 'V', 'vi', 'IV']); eq(typed(['IV', 'iv', '♭VII'], '44m7-', { many: true }), ['IV', 'iv', '♭VII']);
eq(typed(['E G B', 'E G♯ B'], "eg'b"), ['E G♯ B']);
eq(typed(null, 'ceg', { many: true }), [0, 4, 7]); eq(typed(null, "c'e-h", { many: true }), [1, 3, 11]);
H.naming.system = 'no';
eq(typed(['C', 'A♯/B', 'H'], 'b'), ['A♯/B']); eq(typed(['C', 'A♯/B', 'H'], 'h'), ['H']); eq(typed(['B', 'H', 'C'], 'b-'), ['B']); eq(typed(null, 'bh', { many: true }), [10, 11]);
H.naming.system = 'intl';
for (const l of [['Major', 'Minor'], ['Dorian', 'Blues scale'], ['The first', 'The second'], ['M2', 'P5'], ['Dominant seventh', 'Augmented'], [undefined]]) eq(H.typedNames(l), null, String(l));
// Every choice in every exercise that takes typing can be typed, and gives that choice and no other
for (const x of H.PRACTICE) for (let l = 0; l < x.levels.length; l++) for (let i = 0; i < 15; i++) {
  const q = H.nextQuestion(H.newMemory(), x.id, l, { rng }), labels = (q.options || []).map(o => o.label), names = labels.length ? H.typedNames(labels) : null;
  if (names) names.forEach((ns, j) => ns.forEach(nm => eq(typed(labels, nm).filter(v => v !== "?m"), [labels[j]], `${x.id}: ${nm} among ${labels}`)));
}

/* Chord symbols */
const label = (s, g) => { const c = H.parseChord(s, g); return c && H.symbolOf(c); };
for (const [a, b] of [['G', 'G'], ['F#m7', 'F♯m7'], ['Bbmaj7', 'B♭maj7'], ['D/F#', 'D/F♯'], ['Asus4', 'Asus4'], ['C6/9', 'C6'], ['Cm(maj7)', 'Cm(maj7)'], ['Hm', 'Bm'], ['Em7b5', 'Em7♭5'], ['C-7', 'Cm7'], ['Ebadd9', 'E♭add9']]) eq(label(a), b, a);
eq(label('B', true), 'B♭', 'B in a chart that also uses H is B flat');
for (const s of ['Hello', 'Am I', 'x', 'And', 'Gone', 'constructor', '']) eq(H.parseChord(s), null, s);

/* Grips: every chord type on every root gives only notes of the chord it shows, root (or slash bass) lowest */
for (const t of [...H.CHORDS, ...H.CHART_CHORDS]) for (const root of H.ROOTS) {
  const c = { root, q: t.id }, p = H.gripFor(c), shown = new Set(H.chordPcs({ root, q: t.playAs || t.id }));
  const ms = H.positionMidis(p);
  ok(ms.every(m => shown.has(m % 12)) && ms.length >= 3, `grip of ${root}${t.sym}`);
}
for (const [s, frets] of [['G/B', [-1, 2, 0, 0, 0, 3]], ['D/F#', [2, -1, 0, 2, 3, 2]], ['C/E', [0, 3, 2, 0, 1, 0]], ['Am/G', [3, 0, 2, 2, 1, 0]]]) eq(H.gripFor(H.parseChord(s)).frets, frets, s);

/* Charts */
const read = t => { const p = H.parseChart(t); return p.sections.map(s => s.name + ': ' + s.bars.map(b => b.map(H.symbolOf).join('+')).join(' ')); };
eq(read('[Verse]\nG D Em C x2\nChorus:\nC G'), ['Verse: G D Em C G D Em C', 'Chorus: C G']);
eq(read('G        D\nHello my old friend\nEm   C\nA long way down'), ['Song: G D Em C'], 'lyrics are skipped');
eq(read('| G D | Em | % |'), ['Song: G+D Em Em'], 'bar lines and repeated bars');
eq(read('[Chorus]\n[C]Oh [G/B]yes [Am]it is'), ['Chorus: C G/B Am'], 'chords inside lyrics');
eq(read('Refreng: F C G'), ['Refreng: F C G']);
eq(read('Hm G D A\nB F'), ['Song: Bm G D A B♭ F'], 'Nordic names');
eq(H.parseChart('just words here').sections, []);
eq(H.parseChart('G D Xy C Em G').problems, ['Xy'], 'an unreadable symbol is reported');

/* Keys. By hand: the key any chord book gives for these */
for (const [t, k] of [['G D Em C', 'G major'], ['C G Am F', 'C major'], ['Am F C G Am', 'A minor'], ['Em C G D G', 'G major'], ['Am G F E', 'A minor'], ['D A Bm G', 'D major'], ['Dm G C', 'C major'], ['A7 D7 A7 E7 D7 A7', 'A major'], ['F Bb C F', 'F major'], ['G B C Cm', 'G major'], ['Am Dm E Am', 'A minor'], ['D C G D', 'D major']]) eq(H.keyText(H.findKey(H.parseChart(t).sections)[0]), k, t);

/* Numerals and what the chords do */
const C = { root: 'C', mode: 'major' }, Am = { root: 'A', mode: 'minor' }, num = (s, k) => H.roman(H.parseChord(s), k);
eq(['C', 'Dm', 'Em', 'F', 'G7', 'Am', 'Bdim', 'Fm', 'Bb', 'E7', 'G/B'].map(s => num(s, C)), ['I', 'ii', 'iii', 'IV', 'V7', 'vi', 'vii°', 'iv', '♭VII', 'III7', 'V/7']);
eq(['Am', 'C', 'Dm', 'E', 'Em', 'F', 'G', 'G#dim'].map(s => num(s, Am)), ['i', 'III', 'iv', 'V', 'v', 'VI', 'VII', '♯vii°']);
const does = (s, next, k = C) => { const e = H.explain(H.parseChord(s), k, next && H.parseChord(next)); return e.role + ' ' + e.kind; };
eq([does('C'), does('F'), does('G'), does('Am'), does('E7', 'Am'), does('D7', 'G'), does('Fm', 'C'), does('Bb', 'F'), does('C7', 'F')], ['home diatonic', 'away diatonic', 'tension diatonic', 'home diatonic', 'tension secondary', 'tension secondary', 'colour borrowed', 'colour borrowed', 'home blues']);
eq(does('Bb', 'C'), 'colour borrowed');
eq(does('E', 'Am', Am), 'tension diatonic');

/* Patterns: the short version of a song */
const four = H.parseChart(H.SONG_LIBRARY[0].chart).sections, pat = H.songPatterns(four, { root: 'G', mode: 'major' });
eq(pat.seq.map(s => s.letter + s.times).join(' '), 'A2 B2 A2 B2 C1 B2 D1');
eq(pat.found[1].turn, { of: 'A', first: 'Em' });
eq(pat.found.slice(0, 2).map(f => f.known.id), ['axis', 'axis6']);
for (const s of H.SONG_LIBRARY) { const p = H.parseChart(s.chart); ok(p.sections.length > 1 && !p.problems.length, s.id); }
for (const p of H.PROGS) for (const root of p.mode === 'major' ? H.ROOTS : H.MINOR_ROOTS) eq(H.knownProg(H.loopChords(p, { root, mode: p.mode }), { root, mode: p.mode }).id, p.id);

/* Moving to another key, and capo */
const move = (t, a, b) => t.split(' ').map(s => H.symbolOf(H.transposeChord(H.parseChord(s), { root: a, mode: 'major' }, { root: b, mode: 'major' }))).join(' ');
eq(move('G D/F# Em C', 'G', 'A'), 'A E/G♯ F♯m D');
eq(move('C G Am F', 'C', 'Eb'), 'E♭ B♭ Cm A♭');
eq(move('C E7 Fm Bb', 'C', 'D'), 'D F♯7 Gm C');
eq(H.capoChoices(H.chordsOf(H.parseChart('B E F# G#m').sections)), [4], 'B major: capo 4 and G shapes');

/* Learning by heart */
eq([0, 1, 2, 3, 4].map(s => [0, 1, 2, 3, 4, 5, 6, 7].filter(b => H.hiddenAt(s, 0, b, 8)).length), [0, 4, 6, 7, 8], 'each step hides more');
const day = 864e5, r1 = H.nextReview(null, 1, 0), r2 = H.nextReview(r1, 0.95, r1.due), r3 = H.nextReview(r2, 0.4, r2.due);
eq([r1.due / day, (r2.due - r1.due) / day, (r3.due - r2.due) / day], [1, 3, 1], 'longer after good rounds, tomorrow after a poor one');

/* Every exercise, every level: hundreds of questions that hold together */
const ids = new Set(H.PRACTICE.map(e => e.id));
eq(ids.size, H.PRACTICE.length);
for (const p of Object.values(H.PATHS)) for (const id of p) ok(ids.has(id), id);
for (const E of H.PRACTICE) {
  ok(H.AREAS.some(a => a.id === E.area) && E.tip && E.text, E.id);
  E.levels.forEach((l, level) => {
    let prev = null;
    const mem = H.newMemory(), items = new Set();
    for (let i = 0; i < 60; i++) {
      const q = H.nextQuestion(mem, E.id, level, { rng, now: 0, prev }), at = `${E.id} level ${level} ${q.item}`;
      items.add(q.itemId);
      ok(q.prompt && q.item && q.item.length <= 80 && q.explain, at);
      ok(!/undefined|NaN|null/.test(q.prompt + q.item + q.explain + JSON.stringify((q.options || []).map(o => [o.id, o.label, o.sub || '']))), at + ' ' + q.explain);
      for (const e of [...q.lead, ...q.play, ...q.after]) ok(e.n.every(m => Number.isInteger(m) && m >= 34 && m <= 90) && e.d > 0 && e.t >= 0, at + ' sound ' + JSON.stringify(e));
      ok(q.after.length, at);
      if (q.options) {
        const o = q.options.map(x => x.id);
        eq(new Set(o).size, o.length, at + ' options differ: ' + o);
        ok(o.length >= 2, at);
        eq(new Set(q.options.map(x => x.label || x.id)).size, o.length, at + ' labels differ');
        for (const a of [].concat(q.answer)) ok(o.includes(a), `${at}: ${a} is among ${o}`);
      } else ok([].concat(q.answer).length > 0, at);
      if (q.mode === 'tap' || q.mode === 'taps') for (const k of q.answer) { const [st, f] = k.split(':').map(Number); ok(st >= 0 && st < 6 && f >= (q.view.lo || 0) && f <= q.view.hi, at); }
      prev = q;
    }
    ok(items.size === E.pool(l).length, `${E.id} level ${level}: every item comes up`);
  });
}

/* The right answers, checked against theory by another route */
for (let i = 0; i < 300; i++) {
  const q = H.nextQuestion(H.newMemory(), 'interval', 5, { rng, now: 0 }), ms = q.play.flatMap(e => e.n);
  eq({ b2: 1, 2: 2, b3: 3, 3: 4, 4: 5, '#4': 6, 5: 7, b6: 8, 6: 9, b7: 10, 7: 11, 8: 12 }[q.answer], ms[1] - ms[0]);
  const d = H.nextQuestion(H.newMemory(), 'degree', 5, { rng, now: 0 });
  eq((d.play[0].n[0] - H.pcOf(d.key.root)) % 12, { 1: 0, b2: 1, 2: 2, b3: 3, 3: 4, 4: 5, '#4': 6, 5: 7, b6: 8, 6: 9, b7: 10, 7: 11 }[d.answer]);
  eq(d.after.at(-1).n[0] % 12, H.pcOf(d.key.root), 'the note walks home');
  const f = H.nextQuestion(H.newMemory(), 'fretiv', 3, { rng, now: 0 }), [a, b] = f.view.marks;
  eq(H.TUNING[b.st] + b.f - H.TUNING[a.st] - a.f, { 2: 2, b3: 3, 3: 4, 4: 5, b5: 6, 5: 7, 6: 9, b7: 10, 7: 11, 8: 12 }[f.answer]);
  const k = H.nextQuestion(H.newMemory(), 'findkey', i % 3, { rng, now: 0 });
  eq(H.keyText(H.findKey([{ bars: k.chords.map(c => [c]) }])[0]), k.answer, 'the key finder agrees: ' + k.chords.map(H.symbolOf));
}
eq(H.rhythmHits(['q', 'ee', 'r', 'de']), [0, 1, 1.5, 3, 3.75]);

/* What comes next */
const mem = H.newMemory();
for (let i = 0; i < 12; i++) H.remember(mem, { ex: 'interval', level: 2, itemId: 'b3', mode: 'choice', answer: 'b3' }, false, '3', 0);
for (const x of ['3', '4', '5']) for (let i = 0; i < 12; i++) H.remember(mem, { ex: 'interval', level: 2, itemId: x, mode: 'choice', answer: x }, true, x, 0);
const count = {};
let prev = null;
for (let i = 0; i < 2000; i++) { prev = H.nextQuestion(mem, 'interval', 2, { rng, now: 0, prev }); count[prev.itemId] = (count[prev.itemId] || 0) + 1; }
ok(count.b3 > 1.6 * count['4'], `a missed interval comes more often: ${JSON.stringify(count)}`);
eq(H.mostMixed(mem, 'interval').items.sort(), ['3', 'b3']);
eq(H.levelState(mem, 'interval', 2), 3);
eq(H.levelState(mem, 'interval', 0), 0);
eq(H.currentLevel(mem, 'interval'), 0);
const first = H.dayPlan(H.newMemory(), 'guitar', 0);
eq(first.map(b => b.ex), ['degree', 'numeral', 'chord', 'fretname']);
eq(H.dayPlan(H.newMemory(), 'piano', 0).map(b => b.ex)[3], 'keychord');
// Thirty good days: the plan opens new exercises and keeps the old ones coming back
const life = H.newMemory(), met = new Set();
for (let d = 1; d <= 30; d++) for (const b of H.dayPlan(life, 'guitar', d * day)) { met.add(b.ex); let p = null; for (let i = 0; i < b.n; i++) { p = H.nextQuestion(life, b.ex, b.level, { rng, now: d * day, prev: p }); H.remember(life, p, rng() < 0.92, null, d * day); } }
ok(met.size >= 12, `a month meets ${met.size} exercises`);

console.log(`${n} practice checks passed`);
