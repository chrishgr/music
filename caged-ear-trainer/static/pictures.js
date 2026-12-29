/* Drawings shared by Practice, Songs and Learn: the roll of notes that were played, a single staff, rhythm notation,
   chime bars and rows of chords. Everything that is coloured by pitch uses the same twelve hues, counted in half steps
   from the reference note (the key, or the lowest note), so the same step of a scale always has the same colour. */

const hueStyle = h => h === null || h === undefined ? '' : `--h:${(mod(h, 12) * 30 + 85) % 360}`;

/* ---------- The roll ----------
   Notes as bars: time from left to right, pitch from bottom to top. While a question is open the bars are veiled: they lie
   on one line without colour, and chords look like single notes. show = { ref, label(m) } lifts them to where they belong. */
function rollHtml(evs, show = null) {
  const notes = evs.map((e, i) => ({ ...e, i })).filter(e => e.n && e.n.length);
  if (!notes.length) return '';
  const all = notes.flatMap(e => e.n), t0 = Math.min(...notes.map(e => e.t)), t1 = Math.max(...notes.map(e => e.t + e.d)), len = t1 - t0 || 1;
  const lo = Math.min(...all), hi = Math.max(...all), span = Math.max(7, hi - lo), base = lo - (span - (hi - lo)) / 2;
  return notes.map(e => {
    const x = (e.t - t0) / len * 100, w = Math.min(e.d, len) / len * 100;
    return (show ? e.n : [null]).map(m => {
      const y = m === null ? 44 : 84 - (m - base) / span * 80, text = show && show.label ? show.label(m, e) : '';
      return `<i data-e="${e.i}" class="${m === null ? 'veil' : ''}" style="left:${x.toFixed(2)}%;width:calc(${w.toFixed(2)}% - 3px);top:${y.toFixed(1)}%;${m === null ? '' : hueStyle(m - (show.ref || 0))}">${text}</i>`;
    }).join('');
  }).join('');
}
function lightRoll(box, i, sec) {
  $$(`[data-e="${i}"]`, box).forEach(el => { el.classList.add('on'); setTimeout(() => el.classList.remove('on'), Math.max(160, sec * 900)); });
}

/* ---------- One staff with a note or a key signature ---------- */
function questionStaffSvg({ clef, line = null, sig = null }) {
  const C = STAFF[clef], top = 46, yOf = d => top + 40 - (d - C.bottom) * 5, n = sig ? sig.letters.length : 0;
  const W = Math.max(170, 62 + n * 12 + 60);
  let s = '';
  for (let i = 0; i < 5; i++) s += `<line class="st-line" x1="6" x2="${W - 6}" y1="${top + i * 10}" y2="${top + i * 10}"/>`;
  s += `<g transform="translate(8 ${top})"><path class="st-clef" d="${clef === 'treble' ? TREBLE_CLEF : BASS_CLEF}"/>${clef === 'bass' ? '<circle class="st-ink" cx="6.500" cy="10.500" r="3"/><circle class="st-ink" cx="27" cy="5.500" r="1.800"/><circle class="st-ink" cx="27" cy="15" r="1.800"/>' : ''}</g>`;
  for (let i = 0; i < n; i++) s += accidentalSvg(sig.acc, 54 + i * 12, yOf(sig.acc > 0 ? C.sharps[i] : C.flats[i]));
  if (line !== null) {
    const x = 104, y = yOf(line);
    for (let d = C.bottom - 2; d >= line; d -= 2) s += `<line class="st-ledger" x1="${x - 13}" x2="${x + 13}" y1="${yOf(d)}" y2="${yOf(d)}"/>`;
    for (let d = C.bottom + 10; d <= line; d += 2) s += `<line class="st-ledger" x1="${x - 13}" x2="${x + 13}" y1="${yOf(d)}" y2="${yOf(d)}"/>`;
    s += `<ellipse class="st-ink" cx="${x}" cy="${y}" rx="8" ry="5.600" transform="rotate(-14 ${x} ${y})"/>`;
  }
  return `<svg class="staff q-staff" viewBox="0 0 ${W} 134" role="img" aria-label="${clef === 'treble' ? 'Treble' : 'Bass'} clef${line !== null ? ' with one note' : ' with a key signature'}">${s}</svg>`;
}

/* ---------- One bar of rhythm ---------- */
function rhythmSvg(cells) {
  const BW = 58, H = 58, Y = 40, TOP_ = 12;
  let s = `<line class="rh-line" x1="4" x2="${cells.length * BW + 6}" y1="${Y}" y2="${Y}"/>`;
  cells.forEach((cell, b) => {
    const x0 = 14 + b * BW, unit = (BW - 16) / 4;
    let at = 0;
    const notes = [];
    for (const v of RHYTHM_CELLS[cell]) {
      const rest = typeof v === 'string', len = rest ? +v.slice(1) : v, x = x0 + at * unit;
      if (rest && len === 4) s += `<path class="rh-rest" d="M${x - 1},20 l7,8 c-5,3 -4,8 1,12 c-7,-3 -11,2 -5,8"/>`;
      else if (rest) s += `<circle class="st-ink" cx="${x}" cy="27" r="2.400"/><path class="rh-rest" d="M${x},29 c4,2 7,0 8,-4 L${x + 4},45"/>`;
      else notes.push({ x, len });
      at += len;
    }
    notes.forEach(n => { s += `<ellipse class="st-ink" cx="${n.x}" cy="${Y}" rx="5" ry="3.700" transform="rotate(-18 ${n.x} ${Y})"/><line class="rh-stem" x1="${n.x + 4.5}" x2="${n.x + 4.5}" y1="${Y - 1}" y2="${TOP_}"/>`; if (n.len === 3) s += `<circle class="st-ink" cx="${n.x + 9}" cy="${Y - 3}" r="1.700"/>`; });
    if (notes.length === 1 && notes[0].len < 4) s += `<path class="rh-rest" d="M${notes[0].x + 4.5},${TOP_} c1,7 9,8 6,17"/>`;
    if (notes.length > 1) {
      const a = notes[0].x + 4.5, z = notes[notes.length - 1].x + 4.5;
      s += `<rect class="st-ink" x="${a - 0.8}" y="${TOP_ - 1}" width="${z - a + 1.6}" height="4"/>`;
      notes.forEach((n, i) => {
        if (n.len !== 1) return;
        const next = notes[i + 1], x = n.x + 4.5;
        const to = next && next.len === 1 ? next.x + 4.5 : i && notes[i - 1].len === 1 ? null : x - 7;   // a lone sixteenth gets a short beam
        if (to !== null) s += `<rect class="st-ink" x="${Math.min(x, to) - 0.8}" y="${TOP_ + 5}" width="${Math.abs(to - x) + 1.6}" height="4"/>`;
      });
    }
  });
  s += `<line class="rh-stem" x1="${cells.length * BW + 6}" x2="${cells.length * BW + 6}" y1="${Y - 14}" y2="${Y + 14}"/>`;
  return `<svg class="rhythm" viewBox="0 0 ${cells.length * BW + 10} ${H}" aria-hidden="true">${s}</svg>`;
}
const CELL_WORDS = { q: 'quarter', ee: 'two eighths', ssss: 'four sixteenths', ess: 'eighth and two sixteenths', sse: 'two sixteenths and an eighth', de: 'dotted eighth and a sixteenth', r: 'rest', re: 'eighth rest and an eighth' };

/* ---------- Chime bars ----------
   Answers that stand for notes are laid out like the bars of a glockenspiel: low is long, high is short, with the
   colour of its step. options: [{ id, label, sub, hue, chord }] */
function chimesHtml(options, { cls = () => '', disabled = false, sub = true } = {}) {
  const hues = options.map(o => o.hue ?? 0), lo = Math.min(...hues), hi = Math.max(...hues, lo + 1);
  return `<div class="chimes" style="--n:${options.length}">${options.map((o, i) => {
    const len = 100 - ((o.hue ?? 0) - lo) / (hi - lo) * 34;
    return `<button class="chime ${cls(o)}" data-o="${i}"${disabled ? ' disabled' : ''} style="${hueStyle(o.hue)};--len:${len.toFixed(0)}%"><b>${o.label}</b>${sub && o.sub && !o.hideSub ? `<small>${o.sub}</small>` : ''}</button>`;
  }).join('')}</div>`;
}

/* ---------- Chords in a row ----------
   cls(i) styles one, sub(i) writes the small line below it */
function chordRowHtml(chords, { key = null, sub = null, cls = () => '', button = true } = {}) {
  const tag = button ? 'button' : 'span';
  return `<div class="chord-row">${chords.map((c, i) => `<${tag} class="cch ${cls(i)}" data-c="${i}"${key ? ` style="${hueStyle(pcOf(c.root) - pcOf(key.root))}"` : ''}><b>${symbolOf(c)}</b>${sub ? `<small>${sub(i)}</small>` : ''}</${tag}>`).join('')}</div>`;
}

/* The notes of a chord for the ear: as the main instrument would play it */
const chordSound = (chords, beat = 1.1, t0 = 0) => state.mainInst === 'guitar' && state.inst !== 'piano'
  ? chords.map((c, i) => ({ t: t0 + i * beat, n: positionMidis(gripFor(c)), d: beat * 0.98, v: 0.8 })) : chordRow(chords, beat, t0);

/* ---------- A tune on the staff ----------
   notes: [{ m, t, d }] in half beats. Written in the treble clef with bar lines, ties over them, rests, the name of each note
   below and the chords above. chords: a list of { b, i, of, text, on } (bar, place in the bar, how many there). Rows are as wide as the
   page allows. Every note is a button (data-n), and so is every chord (data-chord-at). */
const NOTE_LENGTHS = [8, 6, 4, 3, 2, 1];
const LENGTH_WORDS = { 1: 'half a beat', 2: '1 beat', 3: '1½ beats', 4: '2 beats', 6: '3 beats', 8: '4 beats' };
const lengthText = d => LENGTH_WORDS[d] || `${(d / 2).toString().replace('.5', '½')} beats`;
// A length that starts at `at` in the bar as written notes: never across the bar line, and beats stay visible
function writtenLengths(at, d, bar) {
  const out = [];
  while (d > 0) {
    const room = Math.min(d, bar - at % bar), odd = at % 2, len = odd && room > 1 && room !== 3 ? 1 : NOTE_LENGTHS.find(x => x <= room);
    out.push({ at, d: len }); at += len; d -= len;
  }
  return out;
}
function tuneSvg(notes, key, beats, { width = 700, chords = [], pick = -1, edit = false } = {}) {
  const bar = beats * 2, bars = Math.max(1, Math.ceil(Math.max(...notes.map(n => n.t + n.d)) / bar), ...chords.map(c => c.b + 1));
  const sig = keySignature(key.root, key.mode), sigW = sig ? sig.letters.length * 10 : 0, X = 6, head = 40 + sigW, unitMin = 20;
  const perRow = Math.max(1, Math.min(4, Math.floor((width - head - X * 2) / (bar * unitMin + 14)))), unit = Math.max(9, (width - head - X * 2) / Math.min(perRow, bars) - 14) / bar, barW = bar * Math.min(unit, 34) + 14;
  const spelled = notes.map(n => humSpell(n.m, key)), pieces = [];
  notes.forEach((n, i) => writtenLengths(n.t, n.d, bar).forEach((p, k, all) => pieces.push({ ...p, i, first: !k, last: k === all.length - 1 })));
  const acc = writtenAccidentals(pieces.map(p => spelled[p.i]), sig, pieces.map(p => Math.floor(p.at / bar)));
  const lines = spelled.map(lineOf), hi = Math.max(38, ...lines), lo = Math.min(30, ...lines);
  const top = (chords.length ? 34 : 8) + Math.max(14, (hi - 38) * 5 + 10), rowH = top + 40 + Math.max(16, (30 - lo) * 5 + 10) + 24, rows = Math.ceil(bars / perRow);
  const rests = [];
  let end = 0;
  notes.forEach(n => { if (n.t > end) rests.push(...writtenLengths(end, n.t - end, bar)); end = n.t + n.d; });
  if (end < bars * bar) rests.push(...writtenLengths(end, bars * bar - end, bar));
  const xOf = at => { const b = Math.floor(at / bar); return X + head + (b % perRow) * barW + 15 + (at % bar) * Math.min(unit, 34); };
  let s = '';
  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH + top, n = Math.min(perRow, bars - r * perRow), W = X + head + n * barW, yOf = d => y0 + 40 - (d - 30) * 5;
    for (let k = 0; k < 5; k++) s += `<line class="st-line" x1="${X}" x2="${W}" y1="${y0 + k * 10}" y2="${y0 + k * 10}"/>`;
    s += `<g transform="translate(${X + 3} ${y0})"><path class="st-clef" d="${TREBLE_CLEF}"/><circle class="st-ink" cx="12.4" cy="50.2" r="2.6"/></g>`;
    if (sig) sig.letters.forEach((l, k) => { s += accidentalSvg(sig.acc, X + 38 + k * 10, yOf((sig.acc > 0 ? STAFF.treble.sharps : STAFF.treble.flats)[k])); });
    for (let k = 1; k <= n; k++) s += `<line class="st-bar${r === rows - 1 && k === n ? ' end' : ''}" x1="${X + head + k * barW}" x2="${X + head + k * barW}" y1="${y0}" y2="${y0 + 40}"/>`;
    const here = p => Math.floor(Math.floor(p.at / bar) / perRow) === r;
    rests.filter(here).forEach(p => {
      const x = xOf(p.at);
      if (p.d >= 4) s += `<rect class="st-ink" x="${x - 6}" y="${p.d === 8 ? y0 + 10 : y0 + 15}" width="12" height="5"/>`;
      else if (p.d >= 2) s += `<path class="st-rest" d="M${x - 3},${y0 + 8} l7,8 c-5,3 -4,8 1,12 c-7,-3 -11,2 -5,8"/>`;
      else s += `<circle class="st-ink" cx="${x - 2}" cy="${y0 + 14}" r="2.4"/><path class="st-rest" d="M${x - 2},${y0 + 16} c4,2 7,0 8,-4 L${x + 1},${y0 + 31}"/>`;
      if (p.d === 3 || p.d === 6) s += `<circle class="st-ink" cx="${x + 11}" cy="${y0 + 15}" r="1.8"/>`;
    });
    // Two eighths in one beat share a beam
    const mine = pieces.map((p, j) => ({ ...p, j })).filter(here), beam = new Map();
    mine.forEach((p, k) => { const q = mine[k + 1]; if (p.d === 1 && p.at % 2 === 0 && q && q.d === 1 && q.at === p.at + 1) { beam.set(p.j, q); beam.set(q.j, p); } });
    const stems = p => { const d = lines[p.i], q = beam.get(p.j), mid = q ? (d + lines[q.i]) / 2 : d; return mid < 34; };
    const tipOf = p => { const up = stems(p), q = beam.get(p.j), ys = [yOf(lines[p.i]), ...(q ? [yOf(lines[q.i])] : [])]; return up ? Math.min(...ys) - 31 : Math.max(...ys) + 31; };
    mine.forEach(p => {
      const d = lines[p.i], y = yOf(d), x = xOf(p.at), up = stems(p), sx = up ? x + 5.8 : x - 5.8, tip = tipOf(p), q = beam.get(p.j);
      let g = '';
      if (edit) g += `<rect class="tn-hit" x="${x - 12}" y="${y0 - top + (chords.length ? 34 : 4)}" width="${Math.max(24, p.d * Math.min(unit, 34) - 2)}" height="${rowH - (chords.length ? 38 : 8)}" rx="8"/>`;
      for (let L = 28; L >= d; L -= 2) g += `<line class="st-ledger" x1="${x - 10}" x2="${x + 10}" y1="${yOf(L)}" y2="${yOf(L)}"/>`;
      for (let L = 40; L <= d; L += 2) g += `<line class="st-ledger" x1="${x - 10}" x2="${x + 10}" y1="${yOf(L)}" y2="${yOf(L)}"/>`;
      if (acc[p.j] !== null && p.first) g += accidentalSvg(acc[p.j], x - 15, y);
      g += `<ellipse class="tn-head${p.d >= 4 ? ' open' : ''}" cx="${x}" cy="${y}" rx="6" ry="4.3" transform="rotate(-18 ${x} ${y})"/>`;
      if (p.d < 8) g += `<line class="tn-stem" x1="${sx}" x2="${sx}" y1="${y}" y2="${tip}"/>`;
      if (p.d === 1 && !q) g += `<path class="tn-stem" d="M${sx},${tip} c1,${up ? 8 : -8} 9,${up ? 9 : -9} 6,${up ? 18 : -18}"/>`;
      if (q && q.at > p.at) g += `<rect class="tn-beam" x="${sx - 0.8}" y="${tip - (up ? 0 : 4)}" width="${xOf(q.at) - x + 1.6}" height="4"/>`;
      if (p.d === 3 || p.d === 6) g += `<circle class="tn-dot" cx="${x + 11}" cy="${d % 2 ? y : y - 5}" r="1.9"/>`;
      if (!p.last || !p.first) {                                                            // a tie to the rest of the same note
        const ty = up ? y + 8 : y - 8, c = up ? 7 : -7;
        if (!p.last) { const far = Math.floor(p.at / bar) % perRow === perRow - 1 && (p.at + p.d) % bar === 0 ? W - 3 : xOf(p.at + p.d) - 3; g += `<path class="tn-tie" d="M${x + 3},${ty} Q${(x + far) / 2},${ty + c} ${far},${ty}"/>`; }
        if (!p.first && Math.floor(p.at / bar) % perRow === 0 && p.at % bar === 0) g += `<path class="tn-tie" d="M${x - 14},${ty} Q${x - 8},${ty + c} ${x - 3},${ty}"/>`;
      }
      if (p.first) g += `<text class="tn-name" x="${x}" y="${y0 - top + rowH - 8}" text-anchor="middle">${spelled[p.i].name}</text>`;
      const n = notes[p.i];
      s += `<g class="tn${pick === p.i ? ' pick' : ''}" data-n="${p.i}"${edit && p.first ? ` role="button" tabindex="0" aria-pressed="${pick === p.i}" aria-label="${spelled[p.i].name}${spelled[p.i].octave}, ${lengthText(n.d)}"` : ''}>${g}</g>`;
    });
    chords.filter(c => Math.floor(c.b / perRow) === r).forEach(c => {
      const x = X + head + (c.b % perRow) * barW + 6 + (c.at || 0) * Math.min(unit, 34), w = Math.max(38, c.text.length * 10 + 14);
      s += `<g class="tn-ch${c.on ? ' pick' : ''}"${edit ? ` data-chord-at="${c.b}:${c.i}" role="button" tabindex="0" aria-pressed="${!!c.on}" aria-label="Bar ${c.b + 1}: ${c.text}"` : ''}><rect x="${x}" y="${y0 - top + 2}" width="${w}" height="28" rx="8"/><text x="${x + w / 2}" y="${y0 - top + 21}" text-anchor="middle">${c.text}</text></g>`;
    });
  }
  const W = X * 2 + head + Math.min(perRow, bars) * barW;
  return `<svg class="staff tune-staff" viewBox="0 0 ${W} ${rows * rowH}" width="${W}" height="${rows * rowH}" role="${edit ? 'group' : 'img'}" aria-label="${edit ? 'The notes of the tune' : `The notes of the tune: ${spelled.map(x => x.name).join(' ')}`}">${s}</svg>`;
}
// Where chord j of n in a bar begins, in half beats and on a whole beat, as on the Songs page
const chordStart = (j, n, beats) => Math.ceil(j * beats / n) * 2;
/* The sound of a tune, with its chords if there are any: events for playEvents(). A tune event carries k, the number of its note */
function tuneEvents(notes, bpm, bars = null, beats = 4) {
  const half = 30 / bpm, evs = notes.map((n, k) => ({ t: n.t * half, n: [n.m], d: n.d * half * 0.97, v: 1, k }));
  if (bars) {
    const flat = bars.flatMap((b, i) => b.chords.map((c, j, all) => { const at = k => chordStart(k, all.length, beats); return { c, t: i * beats * 2 + at(j), len: at(j + 1) - at(j) }; }));
    voiceChords(flat.map(x => x.c)).forEach((v, i) => { const x = flat[i]; evs.push({ t: x.t * half, n: [v.bass, ...v.right], d: x.len * half * 0.97, v: 0.42 }); });
  } else { const skip = notes[0].t * half; evs.forEach(e => { e.t -= skip; }); }
  return evs.sort((a, b) => a.t - b.t);
}
