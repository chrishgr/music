// Verifies what the app hears from a piano (static/listening.js) and the patterns, judging and games (static/piano.js).
// Run with:  node verify_piano.mjs
// The script loads the same files as the page. The piano notes are synthetic, with a fixed seed.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const src = ['theory', 'harmony', 'listening', 'exercises', 'piano'].map(f => readFileSync(new URL(`./static/${f}.js`, import.meta.url), 'utf8')).join('\n');
const P = new Function(`${src}
  return { parseChord, symbolOf, chordPcs, voiceChords, pcOf, pianoNotes, ownLevels, chordFit, chordAmong, newNote, strikeFinder, COMP_PATTERNS, compById, compHits, judgeNotes, judgeStrikes, timingText,
    addChange, slowChanges, handMove, climbStep, CLIMB, readChords, PIANO_GAMES, huntQuestion, copyNext, gameChord, rainSeconds, rhythmBar, steadyPulse, LOUD_NAMES, loudPlace, loudStep, bleMidi, cleanPiano, PIANO_ROOTS, mod };`)();
let n = 0;
const eq = (a, b, what) => { n++; assert.deepEqual(a, b, what); };
const ok = (a, what) => { n++; assert.ok(a, what); };
let seed = 11;
const rng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const C = s => P.parseChord(s);

/* Accompaniment patterns */
const bars = names => { const cs = names.map(b => b.split(' ').map(C)), v = P.voiceChords(cs.flat()); let i = 0; return cs.map(b => b.map(c => ({ c, v: v[i++] }))); };
const one = (id, chords) => P.compHits(bars(chords), P.compById(id));
eq(one('pulse', ['C']).filter(h => h.hand === 'R').map(h => h.t), [0, 1, 2, 3], 'steady pulse: right hand on every beat');
eq(one('pulse', ['C']).filter(h => h.hand === 'L').map(h => h.t), [0, 2], 'and left hand on 1 and 3');
eq(one('fifths', ['C']).filter(h => h.hand === 'L').map(h => h.notes[0] % 12), [0, 7], 'root and fifth of C are C and G');
eq(one('fifths', ['Bdim']).filter(h => h.hand === 'L').map(h => h.notes[0] % 12), [11, 5], 'a diminished chord has a flat fifth: B and F');
eq(one('ballad', ['Am']).filter(h => h.hand === 'L').map(h => h.notes[0] % 12), [9, 4, 9, 9, 4, 9], 'ballad on Am: A E A');
eq(one('push', ['G']).filter(h => h.hand === 'R').map(h => h.t), [0, 1.5, 3], 'pop push comes in before beat 3');
eq(one('waltz', ['C', 'G']).map(h => h.t), [0, 1, 2, 3, 4, 5], 'three beats in a waltz bar');
eq(one('long', ['C G']).filter(h => h.hand === 'R').map(h => [h.t, h.d]), [[0, 2], [2, 2]], 'two chords share the bar');
for (const p of P.COMP_PATTERNS) for (const s of ['C', 'F#m', 'Bb7', 'Ebmaj7', 'D/F#', 'G5']) {
  const c = C(s), pcs = P.chordPcs(c).concat(c.bass ? [P.pcOf(c.bass)] : []), hits = P.compHits(bars([s, s]), p);
  ok(hits.every(h => h.notes.length && h.notes.every(m => Number.isInteger(m) && m >= 28 && m <= 96 && pcs.includes(m % 12))), `${p.id} on ${s} has only notes of the chord`);
  ok(hits.every(h => h.t >= 0 && h.t < 2 * p.beats && h.t % 0.5 === 0 && h.d > 0), `${p.id} stays in the bar`);
}

/* Judging */
const line = [0, 1, 2, 3].map(t => ({ t, notes: [60, 64, 67] })), play = (off, change = x => x) => line.flatMap((h, i) => change(h.notes, i).map(m => ({ t: h.t + off, m })));
eq(P.judgeNotes(line, play(0.02)).share, 1, 'all chords in time');
eq(P.judgeNotes(line, play(0.02, ns => ns.map(m => m + 12))).share, 1, 'another octave is right too');
eq(P.judgeNotes(line, play(0.3)).right, 0, 'too late is not in time');
{ const r = P.judgeNotes(line, play(0, (ns, i) => i === 1 ? [60, 63, 67] : ns)); eq([r.right, r.extra], [3, 1], 'one wrong note: one chord wrong and one note too many'); }
eq(P.judgeNotes(line, []).share, 0, 'nothing played gives nothing');
{ const r = P.judgeStrikes([0, 1, 2, 3], [0.1, 1.1, 2.1, 3.1], 0.08, true); eq(r.right, 4, 'the same delay all the way is the sound equipment'); }
{ const r = P.judgeStrikes([0, 1, 2, 3], [0, 1, 1.5, 2, 3], 0.1); eq([r.right, r.extra], [4, 1], 'one strike too many'); }
eq(P.timingText({ right: 8, lean: 0.06, spread: 0.01 }), 'A little late, 60 thousandths of a second on average.');

/* Chord changes */
const store = {};
P.addChange(store, C('C'), C('G'), 2000); P.addChange(store, C('C'), C('G'), 1000); P.addChange(store, C('G'), C('C'), 900); P.addChange(store, C('G'), C('C'), 800); P.addChange(store, C('F'), C('C'), 9000); P.addChange(store, C('C'), C('G'), 60000);
eq(store['C>G'], { n: 2, ms: 1700, best: 1000 }, 'newer times pull the average, and a long break is not counted');
eq(P.slowChanges(store).map(x => x.chords.join()), ['C,G', 'G,C'], 'slowest first, and only changes played more than once');
{ const [a, b] = P.voiceChords([C('C'), C('G')]); eq(P.handMove(a, b, C('C'), C('G')), 'Keep G. Move C down to B, E down to D.'); }
let s = { bpm: P.CLIMB.start, good: 0, bad: 0, top: 0 };
for (let i = 0; i < 4; i++) s = P.climbStep(s, true);
eq([s.bpm, s.top], [62, 56], 'four in a row: faster');
s = P.climbStep(P.climbStep(s, false), false); eq([s.bpm, s.top], [56, 56], 'two misses: slower');
for (let i = 0; i < 40; i++) s = P.climbStep(s, false);
eq(s.bpm, P.CLIMB.min, 'never slower than the floor');
eq(P.readChords('C, G | Am - F').map(P.symbolOf), ['C', 'G', 'Am', 'F']); eq(P.readChords('C'), null); eq(P.readChords('C hello'), null);

/* Games */
for (let i = 0; i < 400; i++) {
  const q = P.huntQuestion(0, 0, rng); ok([2, 4, 5, 7, 9, 11].includes(q.pc), 'white keys, and never the same twice');
  const st = P.huntQuestion(2 + i % 2, null, rng); eq(P.pcOf(st.label), st.pc, 'the note on the staff is the one asked for');
  const b = P.rhythmBar(i % 3, rng); ok(b[0] === 0 && b.length >= 3 && b.at(-1) <= 3.5 && b.every((t, k) => !k || t > b[k - 1]), 'a rhythm starts on 1 and leaves room before the next bar');
}
for (let l = 0; l < 3; l++) { let t = []; for (let i = 0; i < 20; i++) { const u = P.copyNext(t, l, rng); eq(u.slice(0, -1), t, 'the tune grows by one note'); t = u; } ok(t.every((m, i) => !i || (m !== t[i - 1] && Math.abs(m - t[i - 1]) <= 7)), 'small steps'); }
for (const g of ['rain', 'find']) for (let l = 0; l < 3; l++) { let c = null; for (let i = 0; i < 50; i++) { const d = P.gameChord(g, l, c, rng); ok(d && (!c || P.symbolOf(d) !== P.symbolOf(c))); c = d; } }
ok(P.rainSeconds(0) === 9 && P.rainSeconds(10) < 9 && P.rainSeconds(500) === 3.5, 'the rain gets faster, but not impossible');
{ const at = k => Array.from({ length: 12 }, (_, i) => 5 + i * 0.7 * k); const same = P.steadyPulse(at(1), 0.7), slow = P.steadyPulse(at(1.05), 0.7); eq(same.score, 100); ok(Math.abs(slow.drift - 0.05) < 1e-9 && slow.score === 60, 'five per cent slower costs 40 points'); eq(P.steadyPulse([1, 2], 0.7), null);
  const long = P.steadyPulse(Array.from({ length: 32 }, (_, i) => i * 0.72), 0.7); ok(Math.abs(long.beat - 0.72) < 1e-9, 'a slow drift over eight bars is followed'); }
eq([-40, -30, -21, -9].map(d => P.loudStep(P.loudPlace(d, -40, -10), 3)), [0, 1, 1, 2], 'soft, medium, medium, loud');

/* Bluetooth MIDI packets, from the examples of the specification: a header, a time and a message; several messages; running status */
eq(P.bleMidi([0x80, 0x81, 0x90, 60, 100]), [[0x90, 60, 100]]);
eq(P.bleMidi([0x80, 0x81, 0x90, 60, 100, 0x82, 0x80, 60, 0]), [[0x90, 60, 100], [0x80, 60, 0]]);
eq(P.bleMidi([0x80, 0x81, 0x90, 60, 100, 64, 90, 0x85, 67, 80]), [[0x90, 60, 100], [0x90, 64, 90], [0x90, 67, 80]], 'running status with and without a new time');
eq(P.bleMidi([0x80, 0x81, 0xf8, 0x82, 0xfe, 0x83, 0x90, 60, 1]), [[0x90, 60, 1]], 'clock and active sensing are skipped');
eq(P.bleMidi([0x80, 0x81, 0xc0, 5, 0x82, 0x90, 60, 1]), [[0xc0, 5], [0x90, 60, 1]], 'a program change has one data byte');
eq(P.bleMidi([0x80, 0x81, 0x90, 60]), [], 'half a message'); eq(P.bleMidi([]), []); eq(P.bleMidi([0x80, 0x81, 0xf0, 1, 2, 3, 0x82, 0xf7]), [], 'system exclusive');

/* What is kept */
eq(P.cleanPiano(null), { best: {}, changes: {} });
eq(P.cleanPiano({ best: { 'hunt:0': 12, 'song:s1-a': 80, '<b>': 1, 'x:1': 'no' }, changes: { 'C>G': { n: 2, ms: 900, best: 700, junk: 1 }, '<i>>G': { n: 1, ms: 1, best: 1 }, 'C>F': 3 } }), { best: { 'hunt:0': 12, 'song:s1-a': 80 }, changes: { 'C>G': { n: 2, ms: 900, best: 700 } } }, 'an imported file cannot bring in anything else');

/* The microphone: notes with falling overtones, a little out of tune like real strings, and noise */
const SR = 48000, N = 16384, W = Float64Array.from({ length: N }, (_, i) => 0.42 - 0.5 * Math.cos(2 * Math.PI * i / N) + 0.08 * Math.cos(4 * Math.PI * i / N));
function spectrum(x, size = N) {
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) re[i] = x[i] * (size === N ? W[i] : 0.42 - 0.5 * Math.cos(2 * Math.PI * i / size) + 0.08 * Math.cos(4 * Math.PI * i / size));
  for (let i = 1, j = 0; i < size; i++) { let b = size >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let l = 2; l <= size; l <<= 1) { const c = Math.cos(2 * Math.PI / l), d = -Math.sin(2 * Math.PI / l); for (let i = 0; i < size; i += l) { let a = 1, b = 0; for (let k = 0; k < l / 2; k++) { const u = i + k, v = u + l / 2, xr = re[v] * a - im[v] * b, xi = re[v] * b + im[v] * a; re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi; const t = a * c - b * d; b = a * d + b * c; a = t; } } }
  return Float32Array.from({ length: size / 2 }, (_, k) => 20 * Math.log10(Math.hypot(re[k], im[k]) / size + 1e-12));
}
function sound(ms, { from = 0, len = N, vol = 0.12, held = 9 } = {}) {
  const x = new Float32Array(len);
  for (const m of ms) { const f = 440 * 2 ** ((m - 69) / 12); for (let k = 1; k <= 10 && f * k < 9000; k++) { const w = 2 * Math.PI * f * k * Math.sqrt(1 + 0.0003 * k * k) / SR, a = vol / k ** 1.4, ph = rng() * 6, fall = (1.2 + 0.35 * k) / SR; for (let i = Math.max(0, from); i < len; i++) x[i] += a * Math.sin(w * i + ph) * Math.exp(-fall * (i - from)) * Math.exp(-Math.max(0, i - from - held * SR) / (0.05 * SR)); } }
  for (let i = 0; i < len; i++) x[i] += (rng() - 0.5) * 0.0008;
  return x;
}
let hit = 0, all = 0, wrong = 0, others = 0;
for (const root of P.PIANO_ROOTS) for (const q of ['', 'm', '7']) {
  const c = C(root + q), v = P.voiceChords([c])[0], db = spectrum(sound([v.bass, ...v.right]));
  all++; if (P.chordFit(db, SR, P.chordPcs(c), null, []).ok) hit++;
  const other = C(root + { '': 'm', m: '', 7: 'maj7' }[q]);
  others++; if (P.chordFit(db, SR, P.chordPcs(other), null, []).ok) wrong++;
}
ok(hit >= all * 0.94, `${hit} of ${all} chords recognised`);
ok(wrong <= others * 0.06, `${wrong} of ${others} chords with one wrong note accepted`);
const six = ['C', 'F', 'G', 'Am', 'Dm', 'Em'].map(x => ({ pcs: P.chordPcs(C(x)), allow: [], name: x }));
for (const o of six) { const v = P.voiceChords([C(o.name)])[0], got = P.chordAmong(spectrum(sound([v.bass, ...v.right])), SR, six, null); eq(got && got.name, o.name, `${o.name} among the chords that fall`); }
for (let m = 48; m <= 84; m++) { const got = P.newNote(spectrum(sound([m])), SR, null); eq(got === null ? null : got % 12, m % 12, `note ${m}`); }
ok(P.pianoNotes(spectrum(sound([])), SR).length === 0, 'nothing is heard in a quiet room');
{ // strikes: four pairs of notes half a second apart, each let go before the next, read every 20 ms as in the page
  const len = SR * 2.4, x = new Float32Array(len), at = [0.2, 0.7, 1.2, 1.7], f = P.strikeFinder(SR), got = [];
  at.forEach((t, i) => sound([60 + i * 2, 64 + i * 2], { from: Math.round(t * SR), len, held: 0.4 }).forEach((y, k) => { x[k] += y; }));
  for (let e = 1024; e < len; e += 960) { const w = x.subarray(e - 1024, e); if (f(spectrum(w, 1024), Math.sqrt(w.reduce((a, y) => a + y * y, 0) / 1024), e / SR)) got.push(e / SR); }
  eq(got.length, 4, `strikes at ${got.map(t => t.toFixed(2))}`); ok(got.every((t, i) => t - at[i] > 0 && t - at[i] < 0.08), 'noticed within 80 ms');
}
console.log(`${n} checks passed (piano: ${hit} of ${all} chords heard, ${wrong} of ${others} near misses let through)`);
