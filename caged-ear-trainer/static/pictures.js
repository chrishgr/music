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
