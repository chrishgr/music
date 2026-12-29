/* At the piano: accompaniment patterns, how well something was played in time, chord changes and the questions of the games.
   Pure functions with no page and no sound, tested by verify_piano.mjs. */

/* ================= ACCOMPANIMENT PATTERNS =================
   One bar each. L and R: [beat, what, length in beats]. Left hand: r root (or the bass note), 5 the fifth above it, 8 the octave.
   Right hand: c the whole chord, or the chord notes counted from the lowest: '1', '2', '3', '23'. */
const COMP_PATTERNS = [
  { id: 'long', name: 'Long chords', beats: 4, text: 'Everything on beat 1, held through the bar. The start of every song you learn.', L: [[0, 'r', 4]], R: [[0, 'c', 4]] },
  { id: 'pulse', name: 'Steady pulse', beats: 4, text: 'The right hand plays every beat, the left hand beats 1 and 3. Works for almost any pop song.', L: [[0, 'r', 2], [2, 'r', 2]], R: [[0, 'c', 1], [1, 'c', 1], [2, 'c', 1], [3, 'c', 1]] },
  { id: 'fifths', name: 'Root and fifth', beats: 4, text: 'Left, right, left, right. The left hand goes from the root to the fifth, as in country and folk.', L: [[0, 'r', 1], [2, '5', 1]], R: [[1, 'c', 1], [3, 'c', 1]] },
  { id: 'ballad', name: 'Ballad', beats: 4, text: 'The left hand rolls root, fifth and octave in eighth notes under a calm right hand.', L: [[0, 'r', 0.5], [0.5, '5', 0.5], [1, '8', 1], [2, 'r', 0.5], [2.5, '5', 0.5], [3, '8', 1]], R: [[0, 'c', 2], [2, 'c', 2]] },
  { id: 'broken', name: 'Broken chords', beats: 4, text: 'The right hand plays the chord one note at a time in eighth notes, up and down again.', L: [[0, 'r', 4]], R: [[0, '1', 0.5], [0.5, '2', 0.5], [1, '3', 0.5], [1.5, '2', 0.5], [2, '1', 0.5], [2.5, '2', 0.5], [3, '3', 0.5], [3.5, '2', 0.5]] },
  { id: 'push', name: 'Pop push', beats: 4, text: 'Three hits: on 1, just before 3, and on 4. Count 1 and 2 AND 3 and 4. The hit before the beat gives it lift.', L: [[0, 'r', 1.5], [1.5, 'r', 1.5], [3, 'r', 1]], R: [[0, 'c', 1.5], [1.5, 'c', 1.5], [3, 'c', 1]] },
  { id: 'octaves', name: 'Octaves and backbeat', beats: 4, text: 'The left hand rocks between low and high octave, the right hand answers on 2 and 4 like a snare drum.', L: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, i % 2 ? '8' : 'r', 0.5]), R: [[1, 'c', 0.5], [3, 'c', 0.5]] },
  { id: 'rock', name: 'Low note, two high', beats: 4, text: 'The right hand rocks between the lowest note and the two above it, as in many piano ballads.', L: [[0, 'r', 2], [2, '8', 2]], R: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, i % 2 ? '1' : '23', 0.5]) },
  { id: 'waltz', name: 'Waltz', beats: 3, text: 'Three beats in the bar: bass, chord, chord.', L: [[0, 'r', 1]], R: [[1, 'c', 1], [2, 'c', 1]] }
];
const compById = id => COMP_PATTERNS.find(p => p.id === id) || COMP_PATTERNS[0];
/* The bars as notes. bars: [[{ c, v }]], v from voiceChords. A chord that lasts part of a bar gets the start of the pattern.
   Gives [{ t, bar, seg, hand, notes, d }] with t in beats from the start. */
function compHits(bars, pattern) {
  const out = [], B = pattern.beats;
  let seg = 0;
  bars.forEach((bar, bi) => bar.forEach(({ c, v }, ci) => {
    const from = Math.ceil(ci * B / bar.length), len = Math.ceil((ci + 1) * B / bar.length) - from, right = [...v.right].sort((a, b) => a - b);
    const fifth = [...chordType(c.q).iv.filter(iv => /5$/.test(iv)), '5'][0], five = v.bass + mod(pcOf(c.root) + semis(fifth) - v.bass, 12);
    const notes = (hand, w) => hand === 'L' ? [w === 'r' ? v.bass : w === '8' ? v.bass + 12 : five === v.bass ? v.bass + 12 : five] : w === 'c' ? right : [...w].map(i => right[Math.min(+i, right.length) - 1]);
    for (const hand of ['L', 'R']) pattern[hand].forEach(([at, w, d]) => { if (at < len) out.push({ t: bi * B + from + at, bar: bi, seg, hand, notes: notes(hand, w), d: Math.min(d, len - at) }); });
    seg++;
  }));
  return out.sort((a, b) => a.t - b.t || (a.hand < b.hand ? -1 : 1));
}

/* ================= HOW WELL WAS IT PLAYED? =================
   hits: [{ t, notes }] and played: [{ t, m }], both in seconds. Any octave is right. */
const middle = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };
function judgeNotes(hits, played, tol = 0.16) {
  const free = played.map(p => ({ ...p })), out = hits.map(h => {
    const offs = [...new Set(h.notes.map(m => m % 12))].map(pc => {
      const p = free.filter(x => !x.used && x.m % 12 === pc && Math.abs(x.t - h.t) <= tol).sort((a, b) => Math.abs(a.t - h.t) - Math.abs(b.t - h.t))[0];
      if (p) p.used = true;
      return p ? p.t - h.t : null;
    });
    return { ok: offs.every(o => o !== null), off: offs.some(o => o !== null) ? middle(offs.filter(o => o !== null)) : null };
  });
  // Both hands on the same note, and the octaves of a chord, are not wrong notes
  const extra = free.filter(p => !p.used && !hits.some(h => Math.abs(p.t - h.t) <= tol && h.notes.some(m => m % 12 === p.m % 12))).length;
  return playedSummary(out, extra);
}
/* Strikes without knowing the notes, for a rhythm heard through the microphone. steady: a delay that is the same all the way
   comes from the sound equipment and is taken away first. */
function judgeStrikes(times, strikes, tol = 0.13, steady = false) {
  const match = shift => {
    const free = strikes.map(t => ({ t: t - shift }));
    const out = times.map(t => { const p = free.filter(x => !x.used && Math.abs(x.t - t) <= tol + (shift === null ? 0.12 : 0)).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0]; if (p) p.used = true; return { ok: !!p, off: p ? p.t - t : null }; });
    return { out, extra: free.filter(x => !x.used).length };
  };
  let shift = 0;
  if (steady) { const first = match(null); shift = middle(first.out.filter(x => x.ok).map(x => x.off)); }
  const r = match(shift);
  return playedSummary(r.out, r.extra);
}
function playedSummary(hits, extra) {
  const right = hits.filter(h => h.ok).length, offs = hits.filter(h => h.ok).map(h => h.off), lean = middle(offs), spread = middle(offs.map(o => Math.abs(o - lean)));
  return { hits, right, of: hits.length, extra, lean, spread, share: hits.length ? Math.max(0, right - extra * 0.5) / hits.length : 0 };
}
const timingText = r => r.right < 3 ? '' : Math.abs(r.lean) < 0.03 ? (r.spread < 0.03 ? 'Right on the beat.' : 'On the beat on average, but uneven.') : `${r.lean > 0 ? 'A little late' : 'A little early'}, ${Math.round(Math.abs(r.lean) * 1000)} thousandths of a second on average.`;

/* ================= CHORD CHANGES ================= */
const changeKey = (a, b) => `${symbolOf(a)}>${symbolOf(b)}`;
// Newer times count more, so the list follows how you play now
function addChange(store, a, b, ms) {
  if (!(ms > 0) || ms > 15000) return;
  const k = changeKey(a, b), x = store[k];
  store[k] = x ? { n: x.n + 1, ms: Math.round(x.ms * 0.7 + ms * 0.3), best: Math.min(x.best, Math.round(ms)) } : { n: 1, ms: Math.round(ms), best: Math.round(ms) };
}
const slowChanges = (store, n = 5) => Object.entries(store).filter(([, x]) => x.n >= 2).sort((a, b) => b[1].ms - a[1].ms).slice(0, n).map(([k, x]) => ({ chords: k.split('>'), ...x }));
// What the right hand does from one voicing to the next, in words
function handMove(a, b, from, to) {
  const name = (m, c) => { const t = chordTones(c).find(x => x.pc === m % 12); return t ? t.name : noteName(ROOTS[m % 12]); };
  const keep = b.right.filter(m => a.right.includes(m)), off = a.right.filter(m => !keep.includes(m)), on = b.right.filter(m => !keep.includes(m));
  const steps = off.length === on.length ? off.map((m, i) => `${name(m, from)} ${on[i] > m ? 'up' : 'down'} to ${name(on[i], to)}`) : [];
  return [keep.length ? `Keep ${keep.map(m => name(m, to)).join(' and ')}.` : '', steps.length ? `Move ${steps.join(', ')}.` : on.length ? `Then play ${on.map(m => name(m, to)).join(', ')}.` : ''].filter(Boolean).join(' ');
}
/* A tempo that follows the player: four good changes in a row make it faster, two misses in a row slower */
const CLIMB = { start: 56, up: 6, down: 6, min: 40, max: 180 };
function climbStep(s, ok) {
  const n = { ...s, good: ok ? s.good + 1 : 0, bad: ok ? 0 : s.bad + 1 };
  if (n.good === 4) { n.top = Math.max(n.top, n.bpm); n.bpm = Math.min(CLIMB.max, n.bpm + CLIMB.up); n.good = 0; }
  if (n.bad === 2) { n.bpm = Math.max(CLIMB.min, n.bpm - CLIMB.down); n.bad = 0; }
  return n;
}
const readChords = text => { const cs = text.trim().split(/[\s,|–-]+/).filter(Boolean).map(s => parseChord(s)); return cs.length >= 2 && cs.length <= 8 && cs.every(Boolean) ? cs : null; };

/* ================= GAMES ================= */
const PIANO_GAMES = [
  { id: 'hunt', name: 'Note hunt', needs: 'note', text: 'A note comes up. Find it on the piano, any octave. How many do you get in a minute?', levels: ['White keys', 'All keys', 'Read the treble clef', 'Read the bass clef'] },
  { id: 'copycat', name: 'Copycat', needs: 'note', text: 'The app plays a little tune, and you play it back. Each time it gets one note longer.', levels: ['Five notes, C to G', 'The C major scale', 'All keys'] },
  { id: 'rain', name: 'Chord rain', needs: 'chord', text: 'Chords fall from the sky. Play each one before it lands. You have three lives, and it gets faster.', levels: ['C, F, G, Am, Dm and Em', 'All major and minor', 'With sevenths'] },
  { id: 'find', name: 'Find the chord', needs: 'chord', text: 'You hear a chord, but not its name. Try your way until you have it.', levels: ['C, F or G', 'Six chords in C major', 'All major and minor'] },
  { id: 'rhythm', name: 'Rhythm echo', needs: 'strike', text: 'Hear a rhythm for one bar, then play it back on any key you like.', levels: ['Quarters and eighths', 'With rests', 'Off the beat'] },
  { id: 'pulse', name: 'Keep the beat', needs: 'strike', text: 'Play along with the click. Then the click goes away. Are you still in time when it comes back?', levels: ['Two silent bars', 'Four silent bars', 'Eight silent bars'] },
  { id: 'loud', name: 'Loud and soft', needs: 'strike', text: 'First your softest and loudest note, then hit the strength the app asks for. Good for your touch.', levels: ['Three strengths', 'Five strengths'] }
];
const gameById = id => PIANO_GAMES.find(g => g.id === id);
const notLast = (xs, last) => xs.length > 1 ? xs.filter(x => x !== last) : xs;
function huntQuestion(level, last, rng = Math.random) {
  if (level < 2) { const pc = pickFrom(notLast(level ? [...Array(12).keys()] : [0, 2, 4, 5, 7, 9, 11], last), rng), black = [1, 3, 6, 8, 10].includes(pc); return { pc, label: noteName(black && rng() < 0.5 ? FLAT_NAMES[pc] : SHARP_NAMES[pc]) }; }
  const clef = level === 2 ? 'treble' : 'bass', [lo, hi] = clef === 'treble' ? [28, 40] : [16, 28];
  let line, pc;
  do { line = between(lo, hi, rng); pc = NATURAL[mod(line, 7)]; } while (pc === last);
  return { pc, line, clef, label: noteName(LETTERS[mod(line, 7)]) };
}
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const COPY_NOTES = [[60, 62, 64, 65, 67], [60, 62, 64, 65, 67, 69, 71, 72], [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72]];
// One note more, most often close to the one before, so it sounds like a tune
function copyNext(tune, level, rng = Math.random) {
  const all = COPY_NOTES[level], last = tune[tune.length - 1];
  if (last === undefined) return [pickFrom(all, rng)];
  return [...tune, pickFrom(all.filter(m => m !== last && Math.abs(m - last) <= (level ? 7 : 5)), rng)];
}
const C_CHORDS = ['C', 'F', 'G', 'Am', 'Dm', 'Em'];
const PIANO_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const GAME_CHORDS = {
  rain: [C_CHORDS, PIANO_ROOTS.flatMap(r => [r, r + 'm']), PIANO_ROOTS.flatMap(r => [r, r + 'm', r + '7', r + 'm7', r + 'maj7'])],
  find: [['C', 'F', 'G'], C_CHORDS, PIANO_ROOTS.flatMap(r => [r, r + 'm'])]
};
const gameChord = (game, level, last, rng = Math.random) => parseChord(pickFrom(GAME_CHORDS[game][level].filter(s => !last || symbolOf(parseChord(s)) !== symbolOf(last)), rng));
// Seconds a chord takes to fall: nine at first, never less than three and a half
const rainSeconds = n => Math.max(3.5, 9 * 0.965 ** n);
const ECHO_CELLS = [[[0], [0, 0.5], [0]], [[0], [0, 0.5], [], [0]], [[0], [0, 0.5], [0.5], [], [0, 0.75], [0, 0.5]]];
// One bar of 4/4 as beats from its start. It begins on beat 1 and has at least three notes.
function rhythmBar(level, rng = Math.random) {
  let out;
  do out = [0, 1, 2, 3].flatMap(b => (b ? pickFrom(ECHO_CELLS[level], rng) : pickFrom([[0], [0, 0.5]], rng)).map(x => b + x)); while (out.length < 3 || out[out.length - 1] > 3.5 || level === 2 && !out.some(t => t % 1 === 0.5 && !out.includes(Math.floor(t))));
  return out;
}
// The tempo someone keeps without a click. beat: seconds between their beats, drift: how far from the right one, as a share
function steadyPulse(strikes, sec) {
  if (strikes.length < 5) return null;
  // Counted from one strike to the next, so a slow drift does not end up on another beat
  const n = [0];
  strikes.forEach((t, i) => { if (i) n.push(n[i - 1] + Math.round((t - strikes[i - 1]) / sec)); });
  const pts = strikes.map((t, i) => [n[i], t]).filter(([k], i) => !i || k !== n[i - 1]);
  if (pts.length < 5) return null;
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const beat = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0), spread = middle(pts.map(p => Math.abs(p[1] - my - beat * (p[0] - mx))));
  const drift = beat / sec - 1;
  return { beat, drift, spread, score: Math.max(0, Math.round(100 - Math.abs(drift) * 800 - Math.max(0, spread - 0.01) * 600)) };
}
const LOUD_NAMES = [['Soft', 'Medium', 'Loud'], ['Very soft', 'Soft', 'Medium', 'Loud', 'Very loud']];
// Where a strike lies between the softest (0) and loudest (1) of the player, in dB, and which strength that is
const loudPlace = (db, lo, hi) => Math.max(0, Math.min(1, (db - lo) / Math.max(6, hi - lo)));
const loudStep = (place, steps) => Math.min(steps - 1, Math.floor(place * steps));

/* Bluetooth MIDI puts several messages in one packet: a header, then a time before each message, and the status byte can be
   left out when it is the same as before. Gives the messages as [status, data, data]; clock and other system messages are skipped. */
function bleMidi(bytes) {
  const out = [];
  let status = 0, i = 1;
  while (i < bytes.length) {
    if (bytes[i] & 0x80) { i++; if (i < bytes.length && bytes[i] & 0x80) { const b = bytes[i++]; if (b >= 0xf8) continue; status = b >= 0xf0 ? 0 : b; } }
    if (i >= bytes.length || bytes[i] & 0x80) continue;
    if (!status) { i++; continue; }
    const n = (status & 0xe0) === 0xc0 ? 1 : 2;
    if (i + n <= bytes.length && !(n === 2 && bytes[i + 1] & 0x80)) out.push([status, ...bytes.slice(i, i + n)]);
    i += n;
  }
  return out;
}

/* What is kept for each profile: the best result of each game level and pattern, and how fast the chord changes are */
function cleanPiano(d) {
  const out = { best: {}, changes: {} }, obj = x => x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x) : [];
  for (const [k, v] of obj(d && d.best)) if (/^[a-z]+:[A-Za-z0-9-]{1,40}$/.test(k) && Number.isFinite(v)) out.best[k] = v;
  for (const [k, v] of obj(d && d.changes)) if (/^[^<>&"]{1,16}>[^<>&"]{1,16}$/.test(k) && v && [v.n, v.ms, v.best].every(Number.isFinite)) out.changes[k] = { n: v.n, ms: v.ms, best: v.best };
  return out;
}
