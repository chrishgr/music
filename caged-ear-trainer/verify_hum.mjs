// Verifies the way from a hummed tune to notes, beat, key and chords (static/hum.js).
// Run with:  node verify_hum.mjs
// The voice is synthetic, with a fixed seed: overtones, a slide into each note, vibrato, notes a little out of tune, drift and noise.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const src = ['theory', 'harmony', 'hum'].map(f => readFileSync(new URL(`./static/${f}.js`, import.meta.url), 'utf8')).join('\n');
const T = new Function(`${src}
  return { HUM, humDownsample, humFrames, humFrameCount, humNotes, humTune, humRhythm, humBars, humKeys, humChords, humChart, humSpell, HUM_EDITS, humShift, humScale, humLift, cleanTune, parseChart, symbolOf, chordPcs, keyText };`)();
let n = 0, seed = 5;
const eq = (a, b, what) => { n++; assert.deepEqual(a, b, what); };
const ok = (a, what) => { n++; assert.ok(a, what); };
const rng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// [half steps above the key note, beats]
const JAKOB = [[0, 1], [2, 1], [4, 1], [0, 1], [0, 1], [2, 1], [4, 1], [0, 1], [4, 1], [5, 1], [7, 2], [4, 1], [5, 1], [7, 2]];
const GRACE = [[-5, 1], [0, 2], [4, 0.5], [0, 0.5], [4, 2], [2, 1], [0, 2], [-3, 1], [-5, 2], [-5, 1], [0, 2], [4, 0.5], [0, 0.5], [4, 2], [2, 1], [7, 3]];
const MINOR = [[0, 1], [3, 1], [7, 1.5], [5, 0.5], [3, 1], [2, 1], [0, 2], [8, 1], [7, 1], [5, 1.5], [3, 0.5], [2, 1], [-1, 1], [0, 2]];
function voice(tune, { tonic, bpm, sr = 48000, off = 0, drift = 0, noise = 0.003 }) {
  const beat = 60 / bpm, notes = [];
  let t = 0.4;
  for (const [s, b] of tune) { const d = b * beat; notes.push({ t, d, m: tonic + s, f: tonic + s + off + drift * t / 15 + (rng() - 0.5) * 0.4 }); t += d * (1 + (rng() - 0.5) * 0.06); }
  const x = new Float32Array(Math.ceil((t + 0.4) * sr));
  for (const k of notes) {
    let ph = 0;
    for (let i = Math.round(k.t * sr), i0 = i; i < (k.t + k.d) * sr && i < x.length; i++) {
      const u = (i - i0) / sr, f = k.f - (u < 0.08 ? 0.9 * (1 - u / 0.08) ** 2 : 0) + (u > 0.25 ? 0.25 * Math.sin(2 * Math.PI * 5.5 * u) : 0), hz = 440 * 2 ** ((f - 69) / 12);
      ph += 2 * Math.PI * hz / sr;
      const a = Math.min(1, u / 0.03) * Math.min(1, Math.max(0.05, (k.d - u) / 0.05));
      for (let h = 1; h <= 8; h++) x[i] += 0.08 * a * Math.sin(h * ph) / h ** 1.2 * (h * hz > 500 && h * hz < 900 ? 1.8 : 1);
    }
  }
  for (let i = 0; i < x.length; i++) x[i] += (rng() - 0.5) * 2 * noise;
  return { x, sr, notes };
}
const hear = v => T.humNotes(T.humFrames(T.humDownsample(v.x, v.sr)));

/* Notes, beat and key from sound: men's and women's voices, both common sample rates, between the keys of the piano */
for (const [name, tune, mode, beats, o] of [
  ['Frere Jacques, low', JAKOB, 'major', 4, { tonic: 48, bpm: 104, off: 0.3, drift: -0.4 }],
  ['Frere Jacques, high', JAKOB, 'major', 4, { tonic: 64, bpm: 120, sr: 44100, off: -0.2 }],
  ['Amazing Grace', GRACE, 'major', 3, { tonic: 55, bpm: 96, off: 0.15, drift: 0.4 }],
  ['a minor tune', MINOR, 'minor', 4, { tonic: 57, bpm: 88, sr: 44100, off: 0.35 }]
]) {
  const v = voice(tune, o), got = hear(v), shift = got[0].m - v.notes[0].m;
  ok(Math.abs(shift) <= 1, `${name}: near the key it was sung in`);
  eq(got.map(x => x.m - shift), v.notes.map(x => x.m), `${name}: every note`);
  ok(got.every((x, i) => Math.abs(x.t - v.notes[i].t) < 0.08), `${name}: when the notes begin`);
  const r = T.humRhythm(got);
  eq(r.notes.slice(1).map((x, i) => x.t - r.notes[i].t), tune.slice(0, -1).map(x => x[1] * 2), `${name}: the rhythm`);
  ok(Math.abs(r.bpm - o.bpm) <= 5, `${name}: ${r.bpm} for ${o.bpm} beats a minute`);
  if (beats === 3) eq([r.beats, r.notes[0].t], [3, 4], `${name}: three beats, and it starts on the third`);
  const at = T.humKeys(r.notes).findIndex(k => k.mode === mode && T.chordPcs({ root: k.root, q: 'maj' })[0] === (o.tonic + shift) % 12);
  ok(at >= 0 && at < 4, `${name}: the key is among the first choices`);
}
eq(hear({ x: new Float32Array(48000), sr: 48000 }), [], 'silence has no notes');
eq(hear({ x: Float32Array.from({ length: 96000 }, () => (rng() - 0.5) * 0.02), sr: 48000 }).length, 0, 'and neither has noise');
eq(hear({ x: new Float32Array(100), sr: 48000 }), [], 'nor a click on the button');

/* In pieces or in one go, the frames are the same */
{ const d = T.humDownsample(voice(JAKOB.slice(0, 4), { tonic: 55, bpm: 110 }).x, 48000), c = T.humFrameCount(d); eq([...T.humFrames(d, 0, 50), ...T.humFrames(d, 50, c)], T.humFrames(d)); }

/* Chords */
const line = (tune, tonic) => { let t = 0; return tune.map(([s, b]) => { const x = { m: tonic + s, t, d: b * 2 }; t += b * 2; return x; }); };
const C = { root: 'C', mode: 'major' }, names = bars => bars.map(b => b.chords.map(T.symbolOf).join(' '));
eq(names(T.humChords(line([[0, 2], [4, 2], [5, 2], [9, 2], [7, 2], [2, 2], [0, 4]], 60), C, 4)), ['C', 'F', 'G', 'C'], 'the chord that holds the notes');
eq(names(T.humChords(line([[0, 1], [4, 1], [5, 1], [9, 1], [7, 1], [11, 1], [0, 2]], 60), C, 4, 2)), ['C F', 'G C'], 'two in a bar');
eq(names(T.humChords(line([[0, 2], [3, 2], [-1, 2], [2, 2], [0, 4]], 57), { root: 'A', mode: 'minor' }, 4)), ['Am', 'E', 'Am'], 'the raised seventh asks for a major V');
for (const beats of [2, 3, 4, 6]) for (const half of [1, 2]) for (const key of [C, { root: 'F#', mode: 'major' }, { root: 'G#', mode: 'minor' }, { root: 'Bb', mode: 'minor' }]) {
  const bars = T.humChords(line(GRACE, 60), key, beats, half), back = T.parseChart(T.humChart(bars));
  eq(back.problems, []);
  eq(back.sections.flatMap(s => s.bars).map(b => T.symbolOf(b[0])), bars.map(b => T.symbolOf(b.chords[0])), `the Songs page reads the chart in ${T.keyText(key)}`);
  ok(bars.every(b => b.choices.every(c => c.length >= 6)), 'and there are others to choose');
}

/* Spelling, and changes by hand */
eq([61, 66, 58].map(m => T.humSpell(m, { root: 'D', mode: 'major' }).name), ['C♯', 'F♯', 'B♭'], 'named the way the key is written');
eq(T.humSpell(71, { root: 'F#', mode: 'major' }).octave, 4); eq(T.humSpell(60, { root: 'C', mode: 'major' }).octave, 4, 'middle C is C4');
const four = line([[0, 1], [2, 1], [4, 1], [5, 1]], 60), E = T.HUM_EDITS, tidy = ns => ns.every((x, i) => x.d > 0 && (!i || x.t >= ns[i - 1].t + ns[i - 1].d));
for (const [k, f] of Object.entries(E)) for (let i = 0; i < 4; i++) ok(tidy(f(four, i)), `${k} leaves the notes in order`);
eq(E.longer(four, 1).map(x => [x.t, x.d]), [[0, 2], [2, 3], [5, 2], [7, 2]]); eq(E.shorter(E.longer(four, 1), 1), four, 'shorter undoes longer');
eq(E.join(E.split(four, 2), 2), four, 'join undoes split'); eq(E.remove(four, 1).map(x => x.t), [0, 4, 6], 'a removed note leaves a rest');
eq(T.humShift(four, 4, 1)[0].t, 2); eq(T.humShift(T.humShift(four, 4, -1), 4, 1), four); eq(T.humScale(T.humScale(four, 4, 2), 4, 0.5), four, 'twice as long and back');
ok(tidy(T.humScale(line([[0, 0.5], [2, 0.5], [4, 0.5], [5, 1.5]], 60), 4, 0.5)), 'half as long keeps every note');
eq([[45], [50], [64], [90]].map(([m]) => T.humLift([{ m }])), [24, 12, 0, -12], 'into the treble clef');

/* What is kept */
eq(T.cleanTune({ notes: four, key: C }), { notes: four, key: C });
for (const bad of [null, {}, { notes: [], key: C }, { notes: four, key: { root: '<b>', mode: 'major' } }, { notes: [{ m: 60, t: 0, d: 4 }, { m: 60, t: 2, d: 2 }], key: C }]) eq(T.cleanTune(bad), null);
console.log(`${n} humming checks passed`);
