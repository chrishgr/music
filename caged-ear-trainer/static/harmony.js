/* Songs and harmony: reading chord symbols and chord charts, finding the key, saying what each chord does in it,
   and finding the patterns that make a song easy to remember. Pure functions on top of theory.js, tested by verify_practice.mjs.
   A chord is { root, q, bass? }, with note names as in theory.js ("Bb", "F#") and q a chord type below.
   A key is { root, mode }, with mode 'major' or 'minor'. */
const mod = (n, m) => ((n % m) + m) % m;
const pcOf = n => parseNote(n).pc;
const semis = iv => IV[iv][0];

/* ---------- Chord symbols ---------- */
// Types found in chord charts beyond CHORDS. The notes are the ones that matter; playAs is the grip shown for them.
const CHART_CHORDS = [
  { id: '6', sym: '6', name: 'Sixth', iv: ['1', '3', '5', '6'], playAs: 'maj' },
  { id: 'm6', sym: 'm6', name: 'Minor sixth', iv: ['1', 'b3', '5', '6'], playAs: 'min' },
  { id: 'madd9', sym: 'm(add9)', name: 'Minor added ninth', iv: ['1', 'b3', '5', '9'], playAs: 'min' },
  { id: '9', sym: '9', name: 'Dominant ninth', iv: ['1', '3', 'b7', '9'], playAs: '7' },
  { id: 'maj9', sym: 'maj9', name: 'Major ninth', iv: ['1', '3', '7', '9'], playAs: 'maj7' },
  { id: 'm9', sym: 'm9', name: 'Minor ninth', iv: ['1', 'b3', 'b7', '9'], playAs: 'm7' },
  { id: '7sus4', sym: '7sus4', name: 'Seventh sus4', iv: ['1', '4', '5', 'b7'], playAs: 'sus4' },
  { id: '5', sym: '5', name: 'Power chord', iv: ['1', '5'], playAs: 'maj' }
];
const chordType = q => CHORDS.find(c => c.id === q) || CHART_CHORDS.find(c => c.id === q);
const CHORD_SUFFIX = {
  '': 'maj', M: 'maj', maj: 'maj', major: 'maj', m: 'min', '-': 'min', min: 'min', mi: 'min', dim: 'dim', '°': 'dim', o: 'dim', aug: 'aug', '+': 'aug',
  sus2: 'sus2', sus4: 'sus4', sus: 'sus4', '2': 'sus2', '4': 'sus4', '7': '7', dom7: '7', '7#9': '7', '7b9': '7', '7#5': '7', '7b5': '7', '7+': '7',
  maj7: 'maj7', M7: 'maj7', Maj7: 'maj7', ma7: 'maj7', j7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7', 'maj7#5': 'maj7s5',
  m7: 'm7', min7: 'm7', '-7': 'm7', mi7: 'm7', m11: 'm9', m7b5: 'm7b5', 'm7-5': 'm7b5', 'ø': 'm7b5', 'ø7': 'm7b5', dim7: 'dim7', '°7': 'dim7', o7: 'dim7',
  mmaj7: 'mmaj7', mM7: 'mmaj7', '6': '6', '69': '6', '6/9': '6', m6: 'm6', add9: 'add9', add2: 'add9', madd9: 'madd9', '9': '9', '13': '9', maj9: 'maj9', M9: 'maj9', m9: 'm9',
  '7sus4': '7sus4', '7sus': '7sus4', '9sus4': '7sus4', '11': '7sus4', '5': '5'
};
// Reads a symbol such as F#m7/C#. germanB: the chart uses H for B, so its B means B flat.
function parseChord(text, germanB = false) {
  const s = text.trim().replace(/♯/g, '#').replace(/♭/g, 'b');
  const m = /^([A-H])(#|b)?([^/]*(?:\/9)?)(?:\/([A-H])(#|b)?)?$/.exec(s);
  if (!m) return null;
  const note = (l, a = '') => l === 'H' ? 'B' + a : l === 'B' && germanB && !a ? 'Bb' : l + a;
  const suffix = m[3].replace(/[()\s]/g, '');
  if (!Object.hasOwn(CHORD_SUFFIX, suffix)) return null;
  const c = { root: note(m[1], m[2]), q: CHORD_SUFFIX[suffix] };
  if (m[4]) { const b = note(m[4], m[5]); if (pcOf(b) !== pcOf(c.root)) c.bass = b; }
  return c;
}
const symbolOf = c => noteName(c.root) + chordType(c.q).sym + (c.bass ? '/' + noteName(c.bass) : '');
const chordPcs = c => chordType(c.q).iv.map(iv => mod(pcOf(c.root) + semis(iv), 12));
const chordTones = c => tonesOf(c.root, chordType(c.q).iv);
const noteText = s => noteName(s);

// The grip shown for a chord: open when there is one, otherwise the shape nearest the nut. A slash chord gets its
// bass note on the lowest string that can reach it.
function gripFor(c) {
  const q = SHAPES[c.q] ? c.q : chordType(c.q).playAs, pc = pcOf(c.root), found = openGrip(pc, q) || chordShapes(pc, q)[0];
  const p = { ...found, frets: [...found.frets], strings: [0, 1, 2, 3, 4, 5] };
  if (c.bass) {
    const want = pcOf(c.bass), low = p.frets.findIndex(f => f >= 0), pressed = p.frets.filter(f => f > 0), lo = pressed.length ? Math.min(...pressed) : 1;
    for (let s = 0; s <= Math.max(low, 1); s++) {
      const f = mod(want - TUNING[s], 12);
      if (f === 0 || (f >= lo - 2 && f <= lo + 3)) { p.frets = p.frets.map((x, i) => i < s ? -1 : i === s ? f : x); break; }
    }
  }
  const on = p.frets.filter(f => f >= 0);
  return { ...p, lo: Math.min(...on), hi: Math.max(...on) };
}
// Piano: the bass in the left hand and the nearest inversion in the right, for a whole row of chords
const voiceChords = chords => voiceLeadProgression(chords.map(c => ({ rootPc: pcOf(c.root), ivs: chordType(c.q).iv, bassPc: c.bass ? pcOf(c.bass) : null })));
// Capo positions where every chord of a song has an open grip
function capoChoices(chords, max = 7) {
  const out = [];
  for (let capo = 0; capo <= max; capo++) if (chords.every(c => openGrip(mod(pcOf(c.root) - capo, 12), SHAPES[c.q] ? c.q : chordType(c.q).playAs))) out.push(capo);
  return out;
}

/* ---------- Chords in a key ---------- */
const DIATONIC = {
  major: [['1', 'maj'], ['2', 'min'], ['3', 'min'], ['4', 'maj'], ['5', 'maj'], ['6', 'min'], ['7', 'dim']],
  minor: [['1', 'min'], ['2', 'dim'], ['b3', 'maj'], ['4', 'min'], ['5', 'min'], ['b6', 'maj'], ['b7', 'maj']]
};
// Major, minor, diminished or augmented; "open" for sus and power chords, which have no third
function family(q) {
  const iv = chordType(q).iv;
  if (iv.includes('b3')) return iv.includes('b5') ? 'dim' : 'min';
  return iv.includes('#5') ? 'aug' : iv.includes('3') ? 'maj' : 'open';
}
const DEGREE_NAMES = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
const degreeOf = pc => DEGREE_NAMES[mod(pc, 12)];
const degreeInKey = (pc, key) => degreeOf(pc - pcOf(key.root));
const ROMAN_TAIL = { maj: '', min: '', dim: '°', aug: '+', m7b5: 'ø7', dim7: '°7', m7: '7', mmaj7: '(maj7)', m6: '6', m9: '9', madd9: '(add9)' };
// In a minor key the numerals count from the natural minor scale: VI and VII, as on the Progressions page
function romanOf(deg, q, mode) {
  const n = +deg.replace(/\D/g, ''), own = mode === 'minor' ? { 3: 'b3', 6: 'b6', 7: 'b7' }[n] : null;
  let acc = deg.replace(/\d/g, '');
  if (own) acc = deg === own ? '' : acc || '#';
  const small = ['min', 'dim'].includes(family(q)), num = ROMAN[n - 1];
  return ivFmt(acc) + (small ? num.toLowerCase() : num) + (ROMAN_TAIL[q] ?? chordType(q).sym);
}
const roman = (c, key) => romanOf(degreeInKey(pcOf(c.root), key), c.q, key.mode) + (c.bass ? '/' + ivFmt(degreeInKey(pcOf(c.bass), key)) : '');
const chordAt = (key, deg, q) => ({ root: spellRaw(key.root, deg), q });
const chordsInKey = key => DIATONIC[key.mode].map(([deg, q]) => ({ ...chordAt(key, deg, q), deg, num: romanOf(deg, q, key.mode) }));
const keyText = key => `${noteName(key.root)} ${key.mode}`;

/* ---------- Reading a chart ----------
   One line per row of chords. A chord is one bar, unless bar lines are written: "| G D | Em |" puts two chords
   in the first bar. "x2" repeats the row, "%" repeats the bar before, [Verse] or "Chorus:" starts a section.
   Lyrics are skipped, and [G]chords [C]inside lyrics are picked out. */
const SECTION = [
  ['intro', /^intro/i], ['verse', /^(verse|vers|strofe)/i], ['prechorus', /^(pre-?\s?chorus|pre-?\s?refreng|bro til refreng|lift)/i], ['chorus', /^(chorus|refreng|refrain|hook)/i],
  ['bridge', /^(bridge|bro|middle ?8|c-del|kontrastdel)/i], ['solo', /^(solo|instrumental|interlude|mellomspill)/i], ['outro', /^(outro|ending|avslutning|coda)/i]
];
const sectionKind = name => (SECTION.find(([, re]) => re.test(name.trim())) || ['part'])[0];
const sectionLabel = kind => ({
  intro: 'Intro', verse: 'Verse', prechorus: 'Pre-chorus', chorus: 'Chorus', bridge: 'Bridge', solo: 'Instrumental', outro: 'Outro', part: 'Part'
})[kind];

function parseChart(text) {
  const lines = text.replace(/\r/g, '').split('\n').slice(0, 400), sections = [], problems = [];
  const german = /(^|[\s|[])H(m|7|maj|sus|dim|\/|[\s|\]]|$)/m.test(text);
  let cur = null, last = null;
  const section = name => { cur = { name, kind: sectionKind(name), bars: [] }; sections.push(cur); };
  for (const raw of lines) {
    let line = raw.trim();
    if (!line) continue;
    const head = /^\[([^\]]{1,40})\]:?$/.exec(line) || /^([^|:[\]]{2,30}):$/.exec(line);
    if (head && !parseChord(head[1], german)) { section(head[1].trim()); continue; }
    const lead = /^([A-Za-zÆØÅæøå][^|:[\]]{1,28}):\s*(.+)$/.exec(line);      // "Chorus: F C G"
    if (lead && sectionKind(lead[1]) !== 'part') { section(lead[1].trim()); line = lead[2]; }
    const inline = [...line.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]).filter(c => parseChord(c, german));
    let tokens;
    if (inline.length) tokens = inline;
    else tokens = line.replace(/\|:|:\|/g, '|').replace(/\|/g, ' | ').replace(/\s[–—-]\s/g, ' ').replace(/,/g, ' ').split(/\s+/).filter(Boolean);
    const rep = tokens.length > 1 && /^\(?[x×](\d)\)?$/i.exec(tokens[tokens.length - 1]) || tokens.length > 1 && /^\(?(\d)[x×]\)?$/i.exec(tokens[tokens.length - 1]);
    if (rep) tokens.pop();
    const isMark = t => t === '|' || t === '%' || t === '/' || /^N\.?C\.?$/i.test(t);
    const good = tokens.filter(t => isMark(t) || parseChord(t, german)).length, chords = tokens.filter(t => parseChord(t, german)).length;
    if (!chords && !tokens.some(t => t === '%')) continue;                     // a line of lyrics
    if (good < tokens.length) {
      if (good / tokens.length < 0.6) continue;                                // "A long way down": a lyric that starts with a chord letter
      tokens.filter(t => !isMark(t) && !parseChord(t, german)).forEach(t => problems.push(t));
    }
    if (!cur) section('Song');
    const bars = [];
    if (tokens.includes('|')) {
      let bar = [];
      const push = () => { if (bar.length) bars.push(bar); bar = []; };
      for (const t of tokens) {
        if (t === '|') push();
        else if (t === '%') bar = (bars[bars.length - 1] || last || []).map(c => ({ ...c }));
        else if (t === '/') { if (bar.length) bar.push({ ...bar[bar.length - 1] }); }
        else { const c = parseChord(t, german); if (c) bar.push(c); }
      }
      push();
    } else {
      for (const t of tokens) {
        if (t === '%') { const b = bars[bars.length - 1] || last; if (b) bars.push(b.map(c => ({ ...c }))); }
        else { const c = parseChord(t, german); if (c) bars.push([c]); }
      }
    }
    for (let i = 0; i < (rep ? Math.min(+rep[1], 8) : 1); i++) cur.bars.push(...bars.map(b => b.map(c => ({ ...c }))));
    last = cur.bars[cur.bars.length - 1] || last;
  }
  return { sections: sections.filter(s => s.bars.length), problems: [...new Set(problems)].slice(0, 8) };
}
const chordsOf = sections => sections.flatMap(s => s.bars.flat());

/* ---------- Finding the key ----------
   Every key gets points for the chords that belong to it, and for where the song starts and rests. */
function findKey(sections) {
  const all = chordsOf(sections);
  if (!all.length) return [];
  const starts = sections.map(s => s.bars[0][0]), ends = sections.map(s => s.bars[s.bars.length - 1].slice(-1)[0]);
  const out = [];
  for (const mode of ['major', 'minor']) for (let pc = 0; pc < 12; pc++) {
    const fits = c => {
      const deg = mod(pcOf(c.root) - pc, 12), fam = family(c.q);
      const own = DIATONIC[mode].find(([d]) => semis(d) === deg);
      if (own && (fam === own[1] || fam === 'open')) return 1;
      if (mode === 'minor' && deg === 7 && fam === 'maj') return 1;            // the major V of harmonic minor
      if (mode === 'major' && ((deg === 10 && fam === 'maj') || (deg === 5 && fam === 'min'))) return 0.35;
      return own ? 0.15 : 0;
    };
    const home = c => pcOf(c.root) === pc && (family(c.q) === (mode === 'minor' ? 'min' : 'maj') || family(c.q) === 'open');
    let score = all.reduce((n, c) => n + fits(c), 0) / all.length * 10;
    score += all.filter(home).length / all.length * 2.5;
    score += starts.filter(home).length / starts.length * 1.4 + ends.filter(home).length / ends.length * 1.0;
    if (home(all[0])) score += 0.8;
    if (home(all[all.length - 1])) score += 1.1;
    for (let i = 1; i < all.length; i++) if (home(all[i]) && mod(pcOf(all[i - 1].root) - pc, 12) === 7 && family(all[i - 1].q) === 'maj') { score += 0.9; break; }
    out.push({ root: keyName(pc, mode), mode, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

/* ---------- What a chord does ----------
   role: home, away, tension, or colour (from outside the key) */
const CHORD_ROLES = {
  home: 'Home', away: 'Away', tension: 'Tension', colour: 'Colour'
};
function explain(chord, key, next = null) {
  const deg = degreeInKey(pcOf(chord.root), key), fam = family(chord.q), num = roman(chord, key), minor = key.mode === 'minor';
  const own = DIATONIC[key.mode].find(([d]) => semis(d) === semis(deg));
  const inKey = own && (fam === own[1] || fam === 'open');
  const name = symbolOf(chord), home = noteName(key.root) + (minor ? 'm' : '');
  const out = (role, kind, text) => ({ deg, num, role, kind, text, name });
  const bluesy = chord.q === '7' || chord.q === '9';
  if (inKey || (minor && deg === '5' && fam === 'maj') || (minor && deg === '7' && fam === 'dim')) {
    const major = {
      '1': ['home', 'Home. The song can rest here.'],
      '2': ['away', 'A soft step away that likes to go on to V.'],
      '3': ['home', 'A darker stand-in for home; it shares two notes with I.'],
      '4': ['away', 'Lifts away from home without tension. Can go anywhere.'],
      '5': ['tension', 'Tension: it holds the note just below home and wants to go to I.'],
      '6': ['home', 'The minor side of home; it shares two notes with I.'],
      '7': ['tension', 'Tense and unstable, close to V. Rare in pop.']
    };
    const min = {
      '1': ['home', 'Home in minor.'], '2': ['away', 'A tense step on the way to V.'],
      'b3': ['home', 'The bright side of the key: the relative major.'],
      '4': ['away', 'Moves away and stays dark.'],
      '5': fam === 'maj' ? ['tension', 'The V is made major here, so it pulls hard back to the minor home.'] : ['away', 'A minor V: moves home gently, without a strong pull.'],
      'b6': ['away', 'A big, open lift away from home.'], 'b7': ['tension', 'One step below home; walks up to i, or on to III.'],
      '7': ['tension', 'Tense: a stand-in for V.']
    };
    const [role, text] = (minor ? min : major)[deg];
    if (!minor && bluesy && (deg === '1' || deg === '4')) return out(role, 'blues', deg === '1' ? 'Home with a blues seventh. It rests, but with grit.' : 'IV with a blues seventh.');
    return out(role, 'diatonic', text);
  }
  // A major or seventh chord that is V of the chord that follows, or of a chord in the key
  if (fam === 'maj') {
    const targetPc = mod(pcOf(chord.root) + 5, 12), tDeg = degreeInKey(targetPc, key);
    const target = DIATONIC[key.mode].find(([d, q]) => semis(d) === semis(tDeg) && q !== 'dim' && d !== '1');
    const leads = next && pcOf(next.root) === targetPc;
    const borrowed = minor ? null : { 'b3': 1, 'b6': 1, 'b7': 1 }[deg];
    if (target && (leads || (!borrowed && deg !== 'b2'))) {
      const tn = roman(chordAt(key, target[0], target[1]), key), tName = symbolOf(chordAt(key, target[0], target[1]));
      return out('tension', 'secondary', leads
        ? `Borrowed tension: ${name} is the V of ${tName} (${tn}), so it pulls there instead of home.`
        : `Outside the key: a major chord that would normally pull to ${tName} (${tn}). Here it is used for its colour.`);
    }
  }
  const borrowedMinor = { 'b3': 'maj', '4': 'min', '5': 'min', 'b6': 'maj', 'b7': 'maj', '1': 'min', '2': 'dim' };
  if (!minor && borrowedMinor[deg] === fam) {
    const t = {
      '4': 'IV turned minor: borrowed from the minor key. A bittersweet sigh back to I.',
      'b7': 'Borrowed ♭VII: a relaxed rock and folk way to move.',
      'b6': 'Borrowed ♭VI: dark and grand.', 'b3': 'Borrowed ♭III: a rough rock colour.'
    }[deg] || `Borrowed from ${home} minor.`;
    return out('colour', 'borrowed', t);
  }
  if (minor && deg === '4' && fam === 'maj') return out('colour', 'borrowed', 'IV made major: the bright Dorian colour.');
  if (minor && deg === '1' && fam === 'maj') return out('home', 'borrowed', 'The minor home turned major: a sudden sunrise.');
  return out('colour', 'outside', 'From outside the key: a surprise colour, often a step between two chords.');
}

/* ---------- Patterns ---------- */
const sameBars = (a, b) => a.length === b.length && a.every((c, i) => c.length === b[i].length && c.every((x, k) => x.root === b[i][k].root && x.q === b[i][k].q && x.bass === b[i][k].bass));
// The shortest run of bars that, repeated, makes the whole section
function loopOf(bars) {
  for (let n = 1; n <= bars.length / 2; n++) {
    if (bars.length % n) continue;
    let ok = true;
    for (let i = n; i < bars.length && ok; i += n) ok = sameBars(bars.slice(0, n), bars.slice(i, i + n));
    if (ok) return { bars: bars.slice(0, n), times: bars.length / n };
  }
  return { bars, times: 1 };
}
const PROGS = [
  { id: 'axis', nums: [['1', 'maj'], ['5', 'maj'], ['6', 'min'], ['4', 'maj']], mode: 'major', name: 'The four-chord loop', songs: 'Let It Be, With or Without You, Someone Like You' },
  { id: 'axis6', nums: [['6', 'min'], ['4', 'maj'], ['1', 'maj'], ['5', 'maj']], mode: 'major', name: 'The four-chord loop from the minor side', songs: 'Save Tonight, Zombie, Numb' },
  { id: 'fifties', nums: [['1', 'maj'], ['6', 'min'], ['4', 'maj'], ['5', 'maj']], mode: 'major', name: 'The 50s progression', songs: 'Stand by Me, Every Breath You Take' },
  { id: 'three', nums: [['1', 'maj'], ['4', 'maj'], ['5', 'maj'], ['1', 'maj']], mode: 'major', name: 'Three chords', songs: 'countless folk, country and rock songs' },
  { id: 'twist', nums: [['1', 'maj'], ['4', 'maj'], ['5', 'maj'], ['5', 'maj']], mode: 'major', name: 'Party three-chord loop', songs: 'La Bamba, Twist and Shout' },
  { id: 'plagal', nums: [['1', 'maj'], ['4', 'maj'], ['1', 'maj'], ['5', 'maj']], mode: 'major', name: 'Back and forth', songs: 'many folk songs and hymns' },
  { id: 'fourfirst', nums: [['4', 'maj'], ['1', 'maj'], ['5', 'maj'], ['6', 'min']], mode: 'major', name: 'Starting on the lift', songs: 'much of modern pop' },
  { id: 'turn', nums: [['1', 'maj'], ['6', 'min'], ['2', 'min'], ['5', 'maj']], mode: 'major', name: 'The turnaround', songs: 'Blue Moon, Heart and Soul' },
  { id: 'rock7', nums: [['1', 'maj'], ['b7', 'maj'], ['4', 'maj'], ['1', 'maj']], mode: 'major', name: 'Rock with a borrowed ♭VII', songs: 'much classic rock' },
  { id: 'creep', nums: [['1', 'maj'], ['3', 'maj'], ['4', 'maj'], ['4', 'min']], mode: 'major', name: 'Major to minor lift', songs: 'Creep' },
  { id: 'andalus', nums: [['1', 'min'], ['b7', 'maj'], ['b6', 'maj'], ['5', 'maj']], mode: 'minor', name: 'The Andalusian walk down', songs: 'Hit the Road Jack' },
  { id: 'minpop', nums: [['1', 'min'], ['b6', 'maj'], ['b3', 'maj'], ['b7', 'maj']], mode: 'minor', name: 'Minor pop loop', songs: 'much modern pop and rock' },
  { id: 'minwalk', nums: [['1', 'min'], ['b7', 'maj'], ['b6', 'maj'], ['b7', 'maj']], mode: 'minor', name: 'Minor walk down and up', songs: 'All Along the Watchtower' },
  { id: 'min451', nums: [['1', 'min'], ['4', 'min'], ['5', 'maj'], ['1', 'min']], mode: 'minor', name: 'Minor cadence', songs: 'tango, folk and minor blues' }
];
const loopChords = (p, key) => p.nums.map(([d, q]) => chordAt(key, d, q));
const progNums = p => p.nums.map(([d, q]) => roman(chordAt({ root: 'C', mode: p.mode }, d, q), { root: 'C', mode: p.mode })).join(' ');
const relKeys = key => [key, key.mode === 'major' ? { root: spellRaw(key.root, '6'), mode: 'minor' } : { root: spellRaw(key.root, 'b3'), mode: 'major' }];
function knownProg(chords, key) {
  for (const k of relKeys(key)) for (const p of PROGS) {
    if (p.mode !== k.mode || p.nums.length !== chords.length) continue;
    if (p.nums.every(([d, q], i) => mod(pcOf(chords[i].root) - pcOf(k.root), 12) === semis(d) && family(chords[i].q) === q)) return p;
  }
  return null;
}
/* The whole song seen as patterns: sections with the same bars get the same letter, and each new pattern says how it relates
   to one already known (the same loop from another chord). This is the short version to remember. */
function songPatterns(sections, key) {
  const found = [];
  const seq = sections.map(s => {
    const { bars, times } = loopOf(s.bars);
    let p = found.find(f => sameBars(f.bars, bars));
    if (!p) {
      p = { letter: String.fromCharCode(65 + found.length), bars, times, sections: [], nums: bars.map(b => b.map(c => roman(c, key)).join(' ')) };
      p.known = knownProg(bars.flat(), key);
      for (const f of found) {
        if (f.bars.length !== bars.length || bars.length < 3) continue;
        for (let k = 1; k < bars.length; k++) if (sameBars(bars.slice(k).concat(bars.slice(0, k)), f.bars)) p.turn = { of: f.letter, first: symbolOf(bars[0][0]) };
      }
      found.push(p);
    }
    p.sections.push(s.name);
    return { letter: p.letter, times };
  });
  return { found, seq, bars: sections.reduce((n, s) => n + s.bars.length, 0), learn: found.reduce((n, p) => n + p.bars.length, 0) };
}

/* ---------- Transposing ---------- */
// Every chord keeps its place in the key, so it is spelled the way the new key writes it
function transposeChord(c, from, to) {
  const shift = mod(pcOf(to.root) - pcOf(from.root), 12);
  const move = n => {
    const pc = pcOf(n), fifth = Object.keys(IV).find(iv => semis(iv) < 12 && spellRaw(from.root, iv) === n) || degreeInKey(pc, from);
    const r = spellRaw(to.root, fifth);
    return /##|bb|Cb|Fb|E#|B#/.test(r) && !DIATONIC[to.mode].some(([d]) => spellRaw(to.root, d) === r) ? keyName(pc + shift, 'major') : r;
  };
  return { ...c, root: move(c.root), ...(c.bass ? { bass: move(c.bass) } : {}) };
}
const transposeSong = (sections, from, to) => sections.map(s => ({ ...s, bars: s.bars.map(b => b.map(c => transposeChord(c, from, to))) }));

/* ---------- Learning by heart ----------
   Which chords are hidden at each step. Step 0 shows all, the last shows only the section names. */
const HIDE_STEPS = 5;
function hiddenAt(step, sectionIndex, barIndex, barCount) {
  if (step === 0) return false;
  if (step === 1) return barIndex % 2 === 1;
  if (step === 2) return barIndex % 4 !== 0;
  if (step === 3) return barIndex !== 0;
  return true;
}
// Days until a song should be repeated: longer after each good round, back to tomorrow after a poor one
const REVIEW_DAYS = [1, 3, 7, 16, 35, 90];
function nextReview(memory, ratio, now) {
  const m = memory || { stage: -1, best: 0 };
  const stage = ratio >= 0.9 ? Math.min(m.stage + 1, REVIEW_DAYS.length - 1) : ratio >= 0.7 ? Math.max(m.stage, 0) : 0;
  return { stage, best: Math.max(m.best, ratio), last: now, lastRatio: ratio, due: now + REVIEW_DAYS[stage] * 864e5 };
}

/* ---------- Songs to start with: traditional tunes, and one made for practice in each form ---------- */
const SONG_LIBRARY = [
  { id: 'four', title: 'Practice song: four chords', by: 'Verse and chorus use the same loop from two starting points', bpm: 92,
    chart: '[Verse 1]\nG D Em C x2\n[Chorus]\nEm C G D x2\n[Verse 2]\nG D Em C x2\n[Chorus]\nEm C G D x2\n[Bridge]\nAm C Am D\n[Chorus]\nEm C G D x2\n[Outro]\nG' },
  { id: 'pre', title: 'Practice song: with a pre-chorus', by: 'The pre-chorus waits on V, so the chorus lands', bpm: 104,
    chart: '[Verse 1]\nC Am F G x2\n[Pre-chorus]\nDm Em F G\n[Chorus]\nC G Am F x2\n[Verse 2]\nC Am F G x2\n[Pre-chorus]\nDm Em F G\n[Chorus]\nC G Am F x2\n[Bridge]\nF Fm C E7\nAm D7 F G\n[Chorus]\nC G Am F x2\n[Outro]\nF Fm C C' },
  { id: 'sun', title: 'House of the Rising Sun', by: 'Traditional, 6/8', bpm: 116, beats: 3, chart: '[Verse 1]\nAm C D F\nAm C E E\nAm C D F\nAm E Am E\n[Verse 2]\nAm C D F\nAm C E E\nAm C D F\nAm E Am E' },
  { id: 'grace', title: 'Amazing Grace', by: 'Traditional, 3/4', bpm: 92, beats: 3, chart: '[Verse 1]\nG G7 C G\nG Em D D7\nG G7 C G\nEm D G G\n[Verse 2]\nG G7 C G\nG Em D D7\nG G7 C G\nEm D G G' },
  { id: 'saints', title: 'When the Saints Go Marching In', by: 'Traditional', bpm: 126, chart: '[Verse 1]\nG G G G\nG G D7 D7\nG G7 C C\nG D7 G G\n[Verse 2]\nG G G G\nG G D7 D7\nG G7 C C\nG D7 G G' },
  { id: 'blues', title: '12-bar blues in A', by: 'The form behind most blues songs', bpm: 108, chart: '[Verse 1]\nA7 A7 A7 A7\nD7 D7 A7 A7\nE7 D7 A7 E7\n[Verse 2]\nA7 A7 A7 A7\nD7 D7 A7 A7\nE7 D7 A7 E7' }
];
