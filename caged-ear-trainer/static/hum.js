/* From humming to notes: the pitch of a voice, the notes in it, their rhythm, the key, and chords that fit.
   Pure functions on top of theory.js and harmony.js, tested by verify_hum.mjs. A tune is a list of notes { m, t, d }:
   the MIDI note, and the start and length in half beats once humRhythm() has found the beat. */

/* ================= THE PITCH OF THE VOICE =================
   The recording is brought down to about 16 kHz, which holds a voice and makes detectPitch() nine times faster. Every 10 ms gives
   one frame { p, v }: the pitch as a MIDI number with decimals, or null where nothing is sung, and the loudness. */
const HUM = { rate: 16000, hop: 0.01, win: 1024, clear: 0.7, change: 7, far: 1.6, step: 0.25, lo: 36, hi: 96, dip: 0.65, shortest: 0.08, gap: 0.05 };
function humDownsample(x, sr) {
  const k = Math.max(1, Math.round(sr / HUM.rate));
  // Low-pass first, so nothing above the new limit folds down into the voice
  const n = 4 * k, h = Array.from({ length: 2 * n + 1 }, (_, i) => { const t = (i - n) / k; return (t ? Math.sin(Math.PI * t * 0.9) / (Math.PI * t) : 0.9) * (0.5 + 0.5 * Math.cos(Math.PI * (i - n) / (n + 1))); });
  const sum = h.reduce((a, b) => a + b, 0), out = new Float32Array(Math.floor(x.length / k));
  let low = 0, low2 = 0;
  const a = 1 - Math.exp(-2 * Math.PI * 55 / (sr / k));                        // and rumble below the voice goes out
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    if (k === 1) s = x[i];
    else { const c = i * k; for (let j = -n; j <= n; j++) if (c + j >= 0 && c + j < x.length) s += x[c + j] * h[j + n]; s /= sum; }
    low += a * (s - low); s -= low; low2 += a * (s - low2);
    out[i] = s - low2;
  }
  return { x: out, sr: sr / k };
}
// The frames from number `from` to `to`, so a page can work through a long recording a little at a time
const humFrameCount = d => Math.max(0, Math.floor((d.x.length - HUM.win) / (d.sr * HUM.hop)));
function humFrames(d, from = 0, to = humFrameCount(d)) {
  const out = [], hop = d.sr * HUM.hop, half = Math.round(d.sr * 0.012);
  for (let i = from; i < to; i++) {
    const at = Math.round(i * hop), w = d.x.subarray(at, at + HUM.win), mid = at + HUM.win / 2, v = signalLevel(d.x.subarray(mid - half, mid + half));
    const p = signalLevel(w) > 0.0008 ? detectPitch(w, d.sr, 65, 1400) : null;
    out.push({ p: p && p.clarity >= HUM.clear ? freqToMidi(p.freq) : null, v });
  }
  return out;
}

/* ================= NOTES =================
   The steady line that follows the voice best, where every change of pitch has a price: slides, vibrato and a single wrong
   reading cost less than a new note, so they do not become notes. Then a note is cut where the voice stops or dips ("da-da"). */
function humSegments(frames) {
  const n = frames.length;
  if (!n) return [];
  const loud = [...frames.map(f => f.v)].sort((a, b) => a - b), top = loud[Math.floor(n * 0.95)], floor = loud[Math.floor(n * 0.05)];
  const gate = Math.max(0.0012, top * 0.05, Math.min(floor * 2.5, top * 0.25));
  const S = Math.round((HUM.hi - HUM.lo) / HUM.step) + 1, rest = S, cost = new Float64Array(S + 1), back = Array.from({ length: n }, () => new Int16Array(S + 1));
  const pitch = frames.map(f => f.p !== null && f.v > gate && f.p > HUM.lo - 1 && f.p < HUM.hi + 1 ? f.p : null);
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let s = 1; s <= S; s++) if (cost[s] < cost[best]) best = s;
    const jump = cost[best] + HUM.change;
    for (let s = 0; s <= S; s++) {
      if (i && jump < cost[s]) { cost[s] = jump; back[i][s] = best; } else back[i][s] = s;
      cost[s] += s === rest ? (pitch[i] === null ? 0 : 1.1) : pitch[i] === null ? 0.7 : Math.min(HUM.far, Math.abs(pitch[i] - (HUM.lo + s * HUM.step)));
    }
  }
  let s = 0;
  for (let k = 1; k <= S; k++) if (cost[k] < cost[s]) s = k;
  const path = new Int16Array(n);
  for (let i = n - 1; i >= 0; i--) { path[i] = s; s = back[i][s]; }
  // Runs of the same pitch. A slow drift inside one long note is still that note.
  let runs = [];
  for (let i = 0; i < n; i++) { const last = runs[runs.length - 1]; if (last && last.s === path[i]) last.b = i + 1; else runs.push({ s: path[i], a: i, b: i + 1 }); }
  runs = runs.filter(r => r.s !== rest).map(r => ({ a: r.a, b: r.b, f: HUM.lo + r.s * HUM.step }));
  const joined = [];
  for (const r of runs) { const last = joined[joined.length - 1]; if (last && r.a === last.b && Math.abs(r.f - last.f) < 0.6) { last.f = (last.f * (last.b - last.a) + r.f * (r.b - r.a)) / (r.b - last.a); last.b = r.b; } else joined.push({ ...r }); }
  return joined.flatMap(r => humCuts(frames, pitch, r)).filter(r => (r.b - r.a) * HUM.hop >= HUM.shortest).map(r => {
    // The pitch of a note is the middle of it, after the slide in and before the slide out
    const len = r.b - r.a, ps = pitch.slice(r.a + Math.floor(len * 0.2), r.b - Math.floor(len * 0.12)).filter(p => p !== null && Math.abs(p - r.f) < 1.5);
    return { t: (r.a * HUM.hop) + HUM.win / 2 / HUM.rate, d: len * HUM.hop, f: ps.length ? median(ps) : r.f };
  });
}
function humCuts(frames, pitch, r) {
  const v = [];
  for (let i = r.a; i < r.b; i++) v.push((frames[Math.max(0, i - 1)].v + frames[i].v + frames[Math.min(frames.length - 1, i + 1)].v) / 3);
  const cuts = [], reach = 14, hole = Math.round(HUM.gap / HUM.hop);
  for (let i = 4; i < v.length - 4; i++) {
    if (v[i] > Math.min(...v.slice(Math.max(0, i - 6), i + 7))) continue;     // the lowest place around here
    const before = Math.max(...v.slice(Math.max(0, i - reach), i)), after = Math.max(...v.slice(i + 1, i + 1 + reach));
    let silent = 0;
    for (let k = i - hole; k <= i + hole; k++) if (k >= 0 && k < v.length && pitch[r.a + k] === null) silent++;
    if ((v[i] < HUM.dip * Math.min(before, after) || silent >= hole) && (!cuts.length || i - cuts[cuts.length - 1] > 8)) cuts.push(i);
  }
  const at = [0, ...cuts, v.length];
  return at.slice(1).map((b, k) => ({ a: r.a + at[k], b: r.a + b, f: r.f }));
}

/* Nobody hums exactly at concert pitch, and most drift a little on the way. The distance to the nearest piano keys is found for
   the whole tune, then followed from note to note. Returns the notes with m, and off: how far from it the voice was, in half steps. */
function humTune(segs) {
  if (!segs.length) return [];
  let x = 0, y = 0;
  for (const s of segs) { const w = Math.min(s.d, 0.6), a = 2 * Math.PI * s.f; x += w * Math.cos(a); y += w * Math.sin(a); }
  const start = Math.atan2(y, x) / (2 * Math.PI);
  let best = null;
  for (const from of [start - 0.25, start, start + 0.25]) {
    let shift = from, cost = Math.abs(from - start) * 0.3;
    const notes = segs.map(s => { const m = Math.round(s.f - shift), off = s.f - shift - m; cost += off * off * Math.min(s.d, 0.6); shift += off * 0.22; return { t: s.t, d: s.d, m, off }; });
    if (!best || cost < best.cost) best = { cost, notes, shift: from };
  }
  // The whole tune is moved to the keys nearest to where it was sung
  const move = Math.round(median(segs.map((s, i) => s.f - best.notes[i].m)));
  return best.notes.map(n => ({ ...n, m: n.m + move }));
}
const humNotes = frames => humTune(humSegments(frames));

/* ================= THE BEAT =================
   A hum has no click, so the beat is found from the distance between the notes. For every tempo the distances are read as whole
   numbers of half beats while the tempo follows the singer; the one that needs least bending wins. */
function humBeat(notes) {
  const gaps = notes.slice(1).map((n, i) => n.t - notes[i].t);
  if (!gaps.length) return { bpm: 90, steps: [], half: 1 / 3 };
  let best = null;
  for (let bpm = 56; bpm <= 168; bpm *= 1.02) {
    let half = 30 / bpm, cost = 0, sum = 0;
    const steps = gaps.map(g => {
      const q = g / half, k = Math.max(1, Math.round(q)), bend = Math.log2(q / k), w = k > 8 ? 0.4 : 1;
      cost += w * (Math.min(1, (bend / 0.3) ** 2) + (k === 1 ? 0.13 : k % 2 ? 0.16 : k === 2 ? 0 : 0.05));
      if (Math.abs(bend) < 0.3) half *= 2 ** (bend * 0.15);
      sum += half;
      return k;
    });
    cost = cost / gaps.length + 0.16 * Math.log2(bpm / 96) ** 2;
    if (!best || cost < best.cost) best = { cost, steps, half: sum / gaps.length };
  }
  return { bpm: Math.round(30 / best.half), steps: best.steps, half: best.half };
}
/* Where the bars begin, and whether there are three or four beats in them: long notes and the last note like to start a bar */
function humBars(notes) {
  const fit = (beats, up) => notes.reduce((s, n, i) => {
    const at = mod(n.t + up, beats * 2), w = Math.min(n.d, 6) + (i === notes.length - 1 ? 2 : 0);
    return s + w * (at === 0 ? 1 : beats === 4 && at === 4 ? 0.6 : at % 2 ? -0.5 : 0.15);
  }, 0) / notes.reduce((s, n) => s + Math.min(n.d, 6), 2);
  const of = beats => {
    const all = Array.from({ length: beats }, (_, b) => ({ beats, up: b * 2, s: fit(beats, b * 2) - (b ? 0.1 : 0) })), mean = all.reduce((s, x) => s + x.s, 0) / beats;
    return all.map(x => ({ ...x, clear: x.s - mean })).sort((a, b) => b.s - a.s)[0];
  };
  const four = of(4), three = of(3);
  return three.clear > four.clear * 1.2 + 0.04 ? three : four;
}
// From seconds to half beats: { notes: [{ m, t, d }], bpm, beats }
function humRhythm(notes) {
  if (!notes.length) return { notes: [], bpm: 90, beats: 4 };
  const { bpm, steps, half } = humBeat(notes);
  let t = 0;
  const out = notes.map((n, i) => {
    const room = i < steps.length ? steps[i] : Infinity, long = Math.max(1, Math.round(n.d / half));
    const d = i === steps.length ? Math.min(long, 8) : n.d > 0.55 * room * half || room - long < 2 ? room : Math.min(room, long);   // a short breath is not a rest
    const x = { m: n.m, t, d };
    t += i < steps.length ? steps[i] : 0;
    return x;
  });
  const bar = humBars(out);
  return { notes: out.map(n => ({ ...n, t: n.t + bar.up })), bpm, beats: bar.beats };
}

/* ================= THE KEY =================
   How much time the tune spends on each step of a key, compared with what is usual (Temperley's profiles), and where it rests. */
const KEY_USE = {
  major: [5, 2, 3.5, 2, 4.5, 4, 2, 4.5, 2, 3.5, 1.5, 4], minor: [5, 2, 3.5, 4.5, 2, 4, 2, 4.5, 3.5, 2, 3, 3.5]
};
function humKeys(notes) {
  if (!notes.length) return [{ root: 'C', mode: 'major', score: 0 }];
  const use = Array(12).fill(0), last = notes[notes.length - 1], first = notes[0], mean = a => a.reduce((s, x) => s + x, 0) / 12;
  notes.forEach(n => { use[mod(n.m, 12)] += Math.min(n.d, 6); });
  const u = mean(use), out = [];
  for (const mode of ['major', 'minor']) for (let pc = 0; pc < 12; pc++) {
    const p = KEY_USE[mode], a = mean(p);
    let xy = 0, xx = 0, yy = 0;
    for (let i = 0; i < 12; i++) { const x = use[mod(i + pc, 12)] - u, y = p[i] - a; xy += x * y; xx += x * x; yy += y * y; }
    const end = mod(last.m - pc, 12), start = mod(first.m - pc, 12), third = mode === 'minor' ? 3 : 4;
    const score = xy / Math.sqrt(xx * yy || 1) + (end === 0 ? 0.15 : end === 7 || end === third ? 0.06 : 0) + (start === 0 ? 0.07 : start === 7 || start === third ? 0.05 : 0);
    out.push({ root: keyName(pc, mode), mode, score });
  }
  return out.sort((a, b) => b.score - a.score);
}
// A note as it is written in a key: { letter, octave, acc, m }, for the staff and for its name
function humSpell(m, key) {
  const raw = spellRaw(key.root, degreeOf(m - pcOf(key.root))), p = parseNote(raw);
  return { m, letter: p.L, acc: p.acc, octave: Math.round((m - NATURAL[p.L] - p.acc) / 12) - 1, name: noteName(raw) };
}

/* ================= CHORDS THAT FIT =================
   Each bar (or half bar) gets the chord of the key that holds most of its melody, while the chords as a row move the way songs
   usually do and end at home. Returns one list per bar: { chords: [chord], choices: [[chord, best first]] }. */
const HUM_CHORDS = {
  major: [['1', 'maj', 0.5], ['4', 'maj', 0.3], ['5', 'maj', 0.35], ['6', 'min', 0.15], ['2', 'min', 0], ['3', 'min', -0.35]],
  minor: [['1', 'min', 0.5], ['4', 'min', 0.25], ['5', 'maj', 0.1], ['b6', 'maj', 0.2], ['b7', 'maj', 0.2], ['b3', 'maj', 0.15], ['5', 'min', -0.2]]
};
const HUM_MOVES = { '5>1': 0.35, '4>5': 0.2, '2>5': 0.3, '4>1': 0.15, '1>4': 0.1, '1>5': 0.1, '6>4': 0.15, '5>6': 0.1, 'b7>1': 0.2, 'b6>b7': 0.2, 'b7>b3': 0.15, 'b6>5': 0.15, '1>b6': 0.1, '5>4': -0.15, '5>2': -0.3 };
function humChords(notes, key, beats, perBar = 1) {
  const bar = beats * 2, bars = Math.max(1, Math.ceil(Math.max(...notes.map(n => n.t + n.d), 1) / bar));
  // Three beats cannot be halved into whole beats, so there the second chord comes on beat three
  const starts = perBar === 2 ? [0, beats === 3 ? 4 : bar / 2] : [0], spots = [];
  for (let b = 0; b < bars; b++) starts.forEach((s, i) => spots.push({ b, i, from: b * bar + s, to: b * bar + (starts[i + 1] ?? bar) }));
  const options = HUM_CHORDS[key.mode].map(([deg, q, prior]) => ({ deg, prior, c: chordAt(key, deg, q) })).map(o => ({ ...o, pcs: chordPcs(o.c) }));
  const fits = (o, s) => notes.reduce((sum, n) => {
    const len = Math.min(n.t + n.d, s.to) - Math.max(n.t, s.from);
    if (len <= 0) return sum;
    const strong = n.t <= s.from ? 1.5 : n.t % 2 ? 0.7 : 1, i = o.pcs.indexOf(mod(n.m, 12));
    return sum + Math.min(len, 6) * strong * (i === 0 ? 0.55 : i === 1 ? 0.55 : i === 2 ? 0.45 : len === 1 ? -0.25 : -0.55);
  }, 0) + o.prior;
  const own = spots.map(s => options.map(o => fits(o, s))), firstFull = notes.length && notes[0].t > 0 ? 1 : 0;
  const cost = own.map(() => []), from = own.map(() => []);
  spots.forEach((s, k) => options.forEach((o, j) => {
    let best = 0, at = 0;
    if (k) { best = -Infinity; options.forEach((p, i) => { const x = cost[k - 1][i] + (i === j ? (s.i ? 0.45 : 0) : HUM_MOVES[p.deg + '>' + o.deg] || 0); if (x > best) { best = x; at = i; } }); }
    cost[k][j] = best + own[k][j] + (o.deg === '1' && (s.b === firstFull && !s.i || s.b === 0) ? 0.5 : 0) + (o.deg === '1' && k === spots.length - 1 ? 1.2 : 0);
    from[k][j] = at;
  }));
  let j = cost[spots.length - 1].indexOf(Math.max(...cost[spots.length - 1]));
  const out = Array.from({ length: bars }, () => ({ chords: [], choices: [] }));
  for (let k = spots.length - 1; k >= 0; k--) {
    const s = spots[k];
    out[s.b].chords[s.i] = options[j].c;
    out[s.b].choices[s.i] = options.map((o, i) => ({ c: o.c, s: own[k][i] })).sort((a, b) => b.s - a.s).map(x => x.c);
    j = from[k][j];
  }
  return out;
}
const sameChord = (a, b) => a.root === b.root && a.q === b.q;
// The chords as a chart for the Songs page: four bars on a line, and a chord that lasts the whole bar written once
const plainSymbol = c => c.root + chordType(c.q).sym;
const humChart = bars => '[Tune]\n' + bars.map(b => b.chords.length === 2 && !sameChord(b.chords[0], b.chords[1]) ? b.chords.map(plainSymbol).join(' ') : plainSymbol(b.chords[0]))
  .reduce((rows, x, i) => { if (i % 4) rows[rows.length - 1].push(x); else rows.push([x]); return rows; }, []).map(r => `| ${r.join(' | ')} |`).join('\n');

/* ================= CORRECTING A TUNE =================
   Every change gives a new list. Longer and shorter move what comes after, since a wrong length has pushed it out of place. */
const HUM_EDITS = {
  up: (ns, i) => ns.map((n, k) => k === i && n.m < 96 ? { ...n, m: n.m + 1 } : n),
  down: (ns, i) => ns.map((n, k) => k === i && n.m > 36 ? { ...n, m: n.m - 1 } : n),
  longer: (ns, i) => { const room = i + 1 < ns.length ? ns[i + 1].t - ns[i].t - ns[i].d : 1; return ns.map((n, k) => k === i ? { ...n, d: n.d + 1 } : k > i && room < 1 ? { ...n, t: n.t + 1 } : n); },
  shorter: (ns, i) => ns[i].d < 2 ? ns : ns.map((n, k) => k === i ? { ...n, d: n.d - 1 } : k > i ? { ...n, t: n.t - 1 } : n),
  split: (ns, i) => ns.flatMap((n, k) => k !== i || n.d < 2 ? [n] : [{ ...n, d: Math.ceil(n.d / 2) }, { ...n, t: n.t + Math.ceil(n.d / 2), d: Math.floor(n.d / 2) }]),
  join: (ns, i) => i + 1 >= ns.length ? ns : ns.flatMap((n, k) => k === i ? [{ ...n, d: ns[i + 1].t + ns[i + 1].d - n.t }] : k === i + 1 ? [] : [n]),
  add: (ns, i) => ns.flatMap((n, k) => k === i ? [n, { m: n.m, t: n.t + n.d, d: 2 }] : k > i ? [{ ...n, t: n.t + 2 }] : [n]),
  remove: (ns, i) => ns.length < 2 ? ns : ns.filter((n, k) => k !== i)
};
// The bar lines one beat earlier or later, without an empty bar at the start
function humShift(ns, beats, by) {
  const bar = beats * 2, first = ns[0].t, to = mod(first + by * 2, bar);
  return ns.map(n => ({ ...n, t: n.t - first + to }));
}
// All notes twice as long or half as long
const humScale = (ns, beats, f) => {
  const bar = beats * 2, start = mod(Math.round(ns[0].t * f), bar), out = [];
  ns.forEach((n, i) => { const last = out[i - 1], t = i ? Math.max(last.t + last.d, start + Math.round((n.t - ns[0].t) * f)) : start; out.push({ m: n.m, t, d: Math.max(1, Math.round(n.d * f)) }); if (last && last.t + last.d > t) last.d = t - last.t; });
  return out;
};
// Octaves to move a tune so it can be read in the treble clef and played near the middle of a piano
const humLift = ns => { const mid = median(ns.map(n => n.m)); return mid < 60 ? 12 * Math.ceil((60 - mid) / 12) : mid > 82 ? -12 * Math.ceil((mid - 82) / 12) : 0; };
// A tune that was saved in this browser: nothing but numbers and a known key comes through
function cleanTune(x) {
  if (!x || !Array.isArray(x.notes) || !x.key || !['major', 'minor'].includes(x.key.mode) || !(ROOTS.includes(x.key.root) || MINOR_ROOTS.includes(x.key.root))) return null;
  const notes = x.notes.slice(0, 400).filter(n => n && Number.isInteger(n.m) && n.m >= 24 && n.m <= 108 && Number.isInteger(n.t) && n.t >= 0 && n.t < 4000 && Number.isInteger(n.d) && n.d > 0 && n.d <= 64).map(({ m, t, d }) => ({ m, t, d }));
  return notes.length && notes.every((n, i) => !i || n.t >= notes[i - 1].t + notes[i - 1].d) ? { notes, key: { root: x.key.root, mode: x.key.mode } } : null;
}
