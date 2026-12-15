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
