// Web Audio supplies a Blackman-windowed spectrum in dB. Interpolate peak
// positions between bins, then reject weaker partials of lower notes.
function guitarPeaks(db, sr) {
  const hz = sr / (2 * db.length), peaks = [];
  for (let i = Math.max(2,Math.floor(77/hz)); i <= Math.ceil(830/hz); i++) {
    const a = db[i-1], b = db[i], c = db[i+1];
    if (!(b > -72 && b > a && b >= c)) continue;
    const shift = Number.isFinite(a+c) ? 0.5*(a-c)/(a-2*b+c) : 0;
    const f = hz*(i+shift), pitch = freqToMidi(f), midi = Math.round(pitch);
    if (midi < 40 || midi > 79 || Math.abs(pitch-midi) > 0.42) continue;
    peaks.push({f,midi,db:b});
  }
  const floor = Math.max(...peaks.map(p => p.db)) - 21;
  const kept = [];
  for (const p of peaks) {
    if (p.db < floor) continue;
    const partial = kept.some(low => {
      const harmonic = Math.round(p.f/low.f);
      return harmonic >= 2 && Math.abs(p.f-low.f*harmonic) < Math.max(2.5,p.f*0.015)
        && p.db < low.db - (harmonic === 2 ? 4 : 1);
    });
    if (!partial) kept.push(p);
  }
  return kept.sort((a,b) => b.db-a.db).slice(0,6).map(p => p.midi).sort((a,b) => a-b);
}

// Require all pitch classes of the chord. Prefer a root in the bass when
// two spellings fit (for example Csus2 and Gsus4).
function heardChord(midis) {
  const pcs = [...new Set(midis.map(m => m%12))];
  if (pcs.length < 3) return '';
  for (const root of pcs) {
    const match = CHORDS.find(c => c.iv.length === pcs.length &&
      c.iv.every(iv => pcs.includes((root+IV[iv][0])%12)));
    if (match) return chordSymbol(ROOTS[root],match.id);
  }
  return '';
}

function vocalPitch(midi, target) {
  const cents = Math.round((midi - (target ?? Math.round(midi))) * 100);
  return {cents, good:Math.abs(cents) <= 20};
}

/* ================= A PIANO THROUGH THE MICROPHONE =================
   Tuned on recorded piano notes put together to chords, with room echo, noise and the thin bass of a phone microphone. */
/* The notes of a piano in a spectrum (dB, from an AnalyserNode). The strongest note is found from all its partials, its partials are
   taken out of the spectrum, and so on until what is left is weak. */
const PIANO_EAR = { lo: 33, hi: 96, partials: 10, most: 8, rel: 0.16, floor: -78, keep: 1 };
function pianoNotes(db, sr) {
  const P = PIANO_EAR, hz = sr / (2 * db.length), top = Math.min(db.length - 2, Math.ceil(5200 / hz));
  // Peaks only, with their exact place between two bins
  const peaks = [];
  for (let i = Math.max(2, Math.floor(50 / hz)); i <= top; i++) {
    const a = db[i - 1], b = db[i], c = db[i + 1];
    if (!(b > P.floor && b > a && b >= c)) continue;
    const s = 0.5 * (a - c) / (a - 2 * b + c);
    peaks.push({ f: hz * (i + (Number.isFinite(s) ? s : 0)), a: 10 ** (b / 40) });      // square root of the amplitude, so one loud partial does not decide alone
  }
  if (!peaks.length) return [];
  const loud = Math.max(...peaks.map(p => p.a));
  const near = (f, tol) => {
    let lo = 0, hi = peaks.length;
    while (lo < hi) { const k = (lo + hi) >> 1; if (peaks[k].f < f - tol) lo = k + 1; else hi = k; }
    let best = null;
    for (; lo < peaks.length && peaks[lo].f <= f + tol; lo++) if (!best || peaks[lo].a > best.a) best = peaks[lo];
    return best;
  };
  const score = m => {
    const f0 = 440 * 2 ** ((m - 69) / 12), B = 0.00025 * 2 ** (Math.abs(m - 48) / 14), at = [];
    let s = 0;
    for (let n = 1; n <= P.partials; n++) {
      const f = n * f0 * Math.sqrt(1 + B * n * n);
      if (f > 5000) break;
      const p = near(f, Math.max(hz * 1.2, f * 0.012));
      at.push(p);
      if (p) s += p.a * WEIGHT[n];
    }
    const own = at[0] ? at[0].a : 0, second = at[1] ? at[1].a : 0;
    if (m >= 50 ? own < loud * 0.1 : own < loud * 0.05 && !(second && at[2])) return null;
    // a real note is not much weaker than its own partials
    if (m >= 50 && own < 0.2 * Math.max(second, at[2] ? at[2].a : 0)) return null;
    return { m, s, at };
  };
  const found = [];
  let first = 0;
  while (found.length < P.most) {
    let best = null;
    for (let m = P.lo; m <= P.hi; m++) { if (found.some(x => x.m === m)) continue; const x = score(m); if (x && (!best || x.s > best.s)) best = x; }
    if (!best || best.s < P.rel * first) break;
    first = Math.max(first, best.s);
    found.push(best);
    // Partials fall off evenly; what a partial has beyond that belongs to another note
    let env = best.at[0] ? best.at[0].a : best.at[1].a;
    best.at.forEach((p, i) => {
      if (!p) return;
      const own = i ? Math.min(p.a, env * P.keep) : p.a;
      env = i ? Math.max(own, env * 0.72) : env;
      p.a = Math.max(0, p.a - own * 0.96);
    });
  }
  return found.sort((a, b) => a.m - b.m).map(x => ({ m: x.m, s: x.s / first }));
}
const WEIGHT = [0, 1, 0.85, 0.72, 0.6, 0.5, 0.42, 0.35, 0.3, 0.25, 0.2];
/* How loud each note's own partial is, in dB; for the notes lo to hi */
function ownLevels(db, sr) {
  const hz = sr / (2 * db.length), out = {};
  for (let m = PIANO_EAR.lo; m <= PIANO_EAR.hi; m++) {
    const f = 440 * 2 ** ((m - 69) / 12) / hz, r = Math.max(1, f * 0.014);
    let v = -200;
    for (let i = Math.floor(f - r); i <= Math.ceil(f + r); i++) if (db[i] > v && db[i] >= db[i - 1] && db[i] >= db[i + 1]) v = db[i];
    out[m] = v;
  }
  return out;
}
/* Is this the chord? before: ownLevels just before the keys were struck, so a chord that is dying away does not count.
   allow: more pitch classes that may be there, such as another bass note. Gives { ok, missing, extra } as pitch classes. */
const EAR_FIT = { drop: 4, extra: 0.3, weak: 24 };
function chordFit(db, sr, want, before = null, allow = []) {
  const now = ownLevels(db, sr), found = pianoNotes(db, sr).filter(x => !before || now[x.m] > before[x.m] - EAR_FIT.drop);
  const pcs = new Set(found.map(x => x.m % 12)), top = Math.max(...Object.values(now));
  // The fifth of a chord hides in the partials of its root: a clear peak is enough for a note that was not found
  const faint = pc => Object.entries(now).some(([m, v]) => m % 12 === pc && v > top - EAR_FIT.weak);
  const missing = want.filter(p => !pcs.has(p) && !faint(p));
  const extra = [...new Set(found.filter(x => x.s >= EAR_FIT.extra && !want.includes(x.m % 12) && !allow.includes(x.m % 12)).map(x => x.m % 12))];
  return { ok: !missing.length && !extra.length && want.filter(p => pcs.has(p)).length >= Math.min(2, want.length), missing, extra };
}
/* Which of these chords is it? options: [{ pcs, ... }]. The one with most notes wins, so G7 is not taken for G. */
function chordAmong(db, sr, options, before = null) {
  return options.filter(o => chordFit(db, sr, o.pcs, before, o.allow).ok).sort((x, y) => y.pcs.length - x.pcs.length)[0] || null;
}
/* The note that was just played, or null: the clearest one that has not only been dying away */
function newNote(db, sr, before = null) {
  const now = ownLevels(db, sr), found = pianoNotes(db, sr).filter(x => !before || now[x.m] > before[x.m] - EAR_FIT.drop);
  return found.length ? found.reduce((a, x) => x.s > a.s ? x : a).m : null;
}
/* Finds the moment keys are struck. Call it every 20 ms with a short spectrum (1024 points, dB), the level and the time. */
function strikeFinder(sr, size = 1024) {
  const hz = sr / size, lo = Math.ceil(300 / hz), hi = Math.floor(6000 / hz), hist = [];
  let prev = null, last = -9, peak = 0;
  return (db, level, t) => {
    const a = new Float32Array(hi - lo);
    for (let i = lo; i < hi; i++) a[i - lo] = 10 ** (db[i] / 20);
    let up = 0, sum = 0.0004;
    if (prev) for (let i = 0; i < a.length; i++) { up += Math.max(0, a[i] - prev[i]); sum += prev[i]; }
    prev = a;
    // Strings that sound together beat against each other. A new key adds something next to how loud it has just been.
    const rise = up / sum, big = up > 0.25 * peak;
    peak = Math.max(a.reduce((x, y) => x + y, 0), peak * 0.97);
    hist.push(rise); if (hist.length > 25) hist.shift();
    const usual = [...hist].sort((x, y) => x - y)[hist.length >> 1];
    if (!(rise > 0.28 && rise > usual * 3.2 && up > 0.0004 && big && level > 0.002 && t - last > 0.1)) return false;
    last = t;
    return true;
  };
}
const STRIKE_LAG = 0.04;   // a strike is noticed this long after the key went down
