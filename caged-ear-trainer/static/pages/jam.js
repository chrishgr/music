// Each backing bar is played twice in echo mode so the answer gets the same harmony.
function jamPlan(track, pc, selected) {
  const prog = track === 'vamp' ? {mode:'minor', chords:[['i','1','min']]} : PROGRESSIONS.find(p => p.id === track);
  const minor = prog.mode === 'minor' || track === 'blues';
  const scale = SCALES.find(s => s.id === (selected || (minor ? 'minpenta' : 'majpenta')));
  const root = keyName(pc, minor ? 'minor' : 'major');
  const tones = tonesOf(root, scale.iv).map(t => ({...t, label:t.name}));
  // The relative minor tonic on the low E string anchors the first box.
  const lo = (pc + (minor ? 0 : 9) + 8) % 12;
  const box = neckDots(tones, {keep: (st,f) => f >= lo && f <= lo + 3});
  const bars = progressionChords(prog, pc).flatMap(c => {
    const chord = progTones(c);
    const targets = tones.filter(t => chord.some(n => n.pc === t.pc));
    return Array(c.bars).fill({c, chord, targets, grip:progGrip(c,0)});
  });
  return {lo, box, bars, tones, title:noteName(root) + ' ' + scale.name.toLowerCase()};
}

function jamPhrase(plan, bar, turn) {
  const notes = plan.box.filter(d => d.st >= 2);
  const ends = notes.filter(d => bar.targets.includes(d.item));
  const end = ends[turn % ends.length], i = notes.indexOf(end);
  const step = i < notes.length / 2 ? 1 : -1;
  return [notes[i + step], notes[i + 2 * step], end];
}

// Short synthesized percussion shares the existing audio clock and stop controls.
function jamDrum(kind, when, volume) {
  const key = 'jam-' + kind;
  if (!audio.cache.has(key)) {
    const c = ctx(), sr = c.sampleRate;
    const buf = c.createBuffer(1, Math.floor(sr * (kind === 'hat' ? 0.06 : 0.25)), sr);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / sr, noise = Math.random() * 2 - 1;
      if (kind === 'kick') data[i] = Math.sin(2*Math.PI*(52*t + 2*(1-Math.exp(-45*t)))) * Math.exp(-19*t);
      else if (kind === 'hat') data[i] = (noise-last) * Math.exp(-85*t);
      else data[i] = (noise + 0.35*Math.sin(1150*t)) * Math.exp(-24*t);
      last = noise;
    }
    audio.cache.set(key, {buf, rate:1});
  }
  startBuffer(audio.cache.get(key), when, volume);
}

const JAM = {running:false, turn:0, beat:0, answer:false, heard:null};
const jamEcho = () => $('jamMode').value === 'echo';
const jamBar = () => JAM.plan.bars[JAM.turn % JAM.plan.bars.length];

// Score distinct pitch classes, using the first note as a tonic hint.
// Prefer a smaller scale only when it explains as many notes.
function jamMatches(notes, family) {
  const found = [];
  for (const id of ['minpenta','majpenta','major','minor']) {
    if (family !== 'auto' && !(family === 'penta' ? id.endsWith('penta') : family === id)) continue;
    const scale = SCALES.find(s => s.id === id);
    for (let pc = 0; pc < 12; pc++) {
      const pcs = scale.iv.map(iv => (pc + IV[iv][0]) % 12);
      const hits = notes.filter(n => pcs.includes(n)).length;
      const score = hits * 10 + (pc === notes[0] ? 3 : notes.includes(pc) ? 1 : 0) - pcs.length * 0.4;
      found.push({pc,id,hits,score,title:noteName(scaleRootName(pc,scale.iv)) + ' ' + scale.name.toLowerCase()});
    }
  }
  return found.sort((a,b) => b.score-a.score).slice(0,4);
}

function jamListen(active) {
  JAM.follow = active;
  $('jamFollow').textContent = active ? 'Lock scale' : 'Find my scale';
  $('jamFollow').setAttribute('aria-pressed', String(active));
}
function jamSuggest() {
  const notes = JAM.notes;
  const ready = notes.length >= 3;
  JAM.matches = ready ? jamMatches(notes,$('jamFamily').value) : [];
  $('jamHistory').textContent = (notes.length ? 'Heard: ' + notes.map(pc => noteName(ROOTS[pc])).join(' · ') + '. ' : '') +
    (ready ? 'First note favoured as tonic. Fractions show matching notes. Select a scale to lock it.' :
    'Play or tap ' + (3-notes.length) + ' more distinct notes. Start on your home note.');
  $('jamChoices').innerHTML = JAM.matches.map((m,i) =>
    `<button data-match="${i}" aria-pressed="${i===0}">${m.title} · ${m.hits}/${notes.length}</button>`).join('');
  if (ready) jamChoose(0);
}
function jamChoose(i) {
  const match = JAM.matches[i];
  if (!match) return;
  stopAll();
  JAM.scale = match.id;
  state.root = ROOTS[match.pc];
  renderRootPickers();
  $('jamTrack').value = match.id.startsWith('min') ? 'minorpop' : 'pop';
  for (const b of $('jamChoices').children) b.setAttribute('aria-pressed', +b.dataset.match === i);
  PAGES.jam.render();
}
function jamInput(m) {
  jamFeedback(m);
  if (!JAM.follow || m === null || JAM.notes.includes(m%12)) return;
  JAM.notes.push(m%12);
  jamSuggest();
}
function initJamFinder() {
  JAM.notes = [];
  $('jamFollow').onclick = () => {
    if (JAM.follow) return jamListen(false);
    stopAll();
    jamListen(true);
    $('jamArea').value = 'all';
    JAM.notes = [];
    jamSuggest(); drawJam();
  };
  $('jamClear').onclick = () => {
    JAM.notes = [];
    jamFeedback(null);
    jamSuggest();
    drawJam();
    if (!JAM.follow) $('jamHistory').textContent = 'Choose Find my scale to listen again.';
  };
  $('jamChoices').onclick = e => {
    const b = e.target.closest('button');
    if (b) { jamListen(false); jamChoose(+b.dataset.match); }
  };
  $('jamFamily').onchange = () => {
    if (JAM.notes.length >= 3) jamSuggest();
    else if (!JAM.follow) $('jamFollow').click();
  };
}

const chordListening = () => $('jamInputMode').value === 'chords';
function jamFeedback(m) {
  JAM.heard = m;
  const notes = Array.isArray(m) ? m : m === null ? [] : [m];
  const layer = $('jamNeck').querySelector('.flash-layer');
  if (layer) layer.querySelectorAll('.heard').forEach(n => n.remove());
  const reading = $('jamReading'), bar = jamBar();
  if (!notes.length) {
    reading.textContent = chordListening() ? 'Play two or more notes together.' :
      JAM.stream ? 'Listening for a single note…' : 'Play one note at a time or tap the fretboard.';
    return;
  }
  if (notes.length > 1) {
    const name = heardChord(notes);
    const names = notes.map(n => pitchName(n,JAM.plan.tones)).join(' · ');
    const hits = notes.filter(n => bar.chord.some(t => t.pc === n%12)).length;
    reading.textContent = (name ? 'Possible ' + name + ' · ' : '') + names +
      ' · ' + hits + '/' + notes.length + ' tones in ' + bar.c.symbol;
  } else {
    const pc = notes[0]%12;
    const inScale = JAM.plan.tones.some(t => t.pc === pc);
    const inChord = bar.chord.some(t => t.pc === pc);
    const result = inChord ? (inScale ? 'Target hit' : 'Chord tone outside scale') : inScale ? 'Scale tone' : 'Outside scale';
    reading.textContent = pitchName(notes[0], JAM.plan.tones) + ' · ' + result + ' · ' + bar.c.symbol;
  }
  if (layer) for (const n of notes) for (const [st,f] of placesOf(n)) {
    const ring = document.createElementNS(SVGNS,'circle');
    ring.setAttribute('class','heard');
    ring.setAttribute('cx',cx(f)); ring.setAttribute('cy',sy(st)); ring.setAttribute('r',14);
    layer.appendChild(ring);
  }
}

function jamPolyInput(notes) {
  jamFeedback(notes);
  if (!JAM.follow) return;
  const before = JAM.notes.length;
  for (const n of notes) if (!JAM.notes.includes(n%12)) JAM.notes.push(n%12);
  if (before !== JAM.notes.length) jamSuggest();
}

function drawJam() {
  const plan = JAM.plan, bar = jamBar(), focus = $('jamArea').value === 'box';
  const svg = $('jamNeck');
  const dots = (focus ? plan.box : neckDots(plan.tones)).map(d => ({...d, cls:bar.targets.includes(d.item) ? 'root' : 'other'}));
  renderNeck(svg, {dots});
  svg.classList.toggle('focused',focus);
  if (focus) {
    const left = plan.lo ? fx(plan.lo-1)-2 : 0;
    svg.setAttribute('viewBox', [left, TOP-7, fx(plan.lo+3)-left+2, BOARD_H+34].join(' '));
  }
  $('jamScale').textContent = plan.title + (focus ? ' · frets ' + plan.lo + '–' + (plan.lo+3) : '');
  $('jamBars').innerHTML = plan.bars.map((b,i) =>
    `<span${i === JAM.turn % plan.bars.length ? ' aria-current="true"' : ''}>${b.c.symbol}</span>`).join('');
  $('jamTarget').textContent = 'Land on ' + bar.targets.map(t => t.name).join(' / ');
  $('jamTask').textContent = jamEcho() ? 'Listen for one bar, then copy or vary it: ' +
    jamPhrase(plan,bar,JAM.turn).map(d => d.item.name + ' (string ' + (6-d.st) + ', fret ' + d.f + ')').join(' → ') :
    'Four clicks to start. Play on beats 1 and 2, then leave space. Next time, change just the last note.';
  const fresh = plan.tones.filter(t => !JAM.notes.includes(t.pc));
  $('jamTry').textContent = fresh.length ? 'Try next: ' + fresh.map(t => t.name).join(' · ') : 'Try a new rhythm on the gold notes.';
  jamFeedback(JAM.heard);
  jamCue();
}
function jamCue() {
  const mode = jamEcho() ? (JAM.answer ? 'Your turn' : 'Listen') : 'Solo';
  $('jamCue').textContent = JAM.count ? 'Count in · ' + JAM.count : jamBar().c.symbol + ' · ' +
    (JAM.running ? mode + ' · ' + (JAM.beat+1) + '/4' : 'Ready');
}

function startJam() {
  stopAll();
  jamListen(false);
  JAM.running = true;
  $('jamPlay').textContent = 'Stop jam';
  const plan = JAM.plan, echo = jamEcho();
  startClock({bpm: () => +$('jamTempo').value, beats: () => 4, onBeat({bar,beat,len}, when) {
    if (!bar) {
      clickAt(beat ? 'beat' : 'accent',when);
      atTime(when, () => { JAM.count = beat+1; jamCue(); });
      return;
    }
    const turn = Math.floor((bar-1)/(echo ? 2 : 1)), answer = echo && bar%2 === 0;
    const b = plan.bars[turn % plan.bars.length];
    atTime(when, () => {
      Object.assign(JAM,{turn,answer,beat,count:0});
      if (!beat) drawJam(); else jamCue();
    });
    if ($('jamDrums').checked) {
      jamDrum(beat%2 ? 'snare' : 'kick',when,beat%2 ? 0.19 : 0.42);
      jamDrum('hat',when,0.08); jamDrum('hat',when+len/2,0.045);
    }
    if ($('jamBass').checked && beat%2 === 0) playAt(32+(parseNote(b.c.root).pc+4)%12,when,'piano',null,0.52);
    if ($('jamHarmony').checked) for (const [at,up,vol] of STRUMS.folk(beat)) {
      strumAt(b.grip,when+at*len,state.inst,{gap:0.012,up,vol:vol*0.36});
    }
    if (echo && !answer && beat < 3) {
      const d = jamPhrase(plan,b,turn)[beat];
      playAt(TUNING[d.st]+d.f,when,state.inst,noteKey(d.st,d.f),1.25);
    }
  }});
}

function closeJamMic() {
  JAM.request = null;
  clearInterval(JAM.timer);
  if (JAM.stream) JAM.stream.getTracks().forEach(t => t.stop());
  JAM.stream = JAM.analyser = null;
  $('jamMic').textContent = 'Enable microphone';
  $('jamMic').setAttribute('aria-pressed','false');
  jamFeedback(null);
}
async function toggleJamMic() {
  if (JAM.request) return closeJamMic();
  const token = JAM.request = {};
  $('jamMic').textContent = 'Cancel microphone';
  try {
    const c = ctx();
    const stream = await navigator.mediaDevices.getUserMedia({audio:{autoGainControl:false, noiseSuppression:false}});
    if (JAM.request !== token) return stream.getTracks().forEach(t => t.stop());
    JAM.stream = stream;
    const analyser = c.createAnalyser();
    JAM.analyser = analyser;
    analyser.fftSize = chordListening() ? 16384 : 4096;
    analyser.smoothingTimeConstant = 0.1;
    c.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(4096);
    const spectrum = new Float32Array(8192);
    let previous = null;
    JAM.timer = setInterval(() => {
      if (chordListening()) {
        analyser.getFloatFrequencyData(spectrum);
        const notes = guitarPeaks(spectrum,c.sampleRate);
        const key = notes.join(',');
        if (key === previous && (!Array.isArray(JAM.heard) || JAM.heard.join(',') !== key)) jamPolyInput(notes);
        previous = key;
        return;
      }
      analyser.getFloatTimeDomainData(samples);
      const pitch = signalLevel(samples) > 0.008 && detectPitch(samples,c.sampleRate);
      const m = pitch ? Math.round(freqToMidi(pitch.freq)) : null;
      if (m === previous && m !== JAM.heard) jamInput(m);
      previous = m;
    },65);
    stream.getAudioTracks()[0].onended = () => { if (JAM.request === token) closeJamMic(); };
    $('jamMic').textContent = 'Disable microphone';
    $('jamMic').setAttribute('aria-pressed','true');
    jamFeedback(null);
  } catch {
    if (JAM.request !== token) return;
    closeJamMic();
    $('jamReading').textContent = 'Check microphone permissions or tap notes on the neck instead.';
  }
}

PAGES.jam = {
  title:'Jam',
  init() {
    initJamFinder();
    $('jamInputMode').onchange = () => {
      if (JAM.analyser) JAM.analyser.fftSize = chordListening() ? 16384 : 4096;
      jamFeedback(null);
    };
    $('jamPlay').onclick = () => JAM.running ? stopAll() : startJam();
    $('jamMic').onclick = toggleJamMic;
    $('jamTempo').oninput = e => { $('jamBpm').value = e.target.value + ' bpm'; };
    $('jamTrack').onchange = () => {
      stopAll(); jamListen(false); JAM.scale = null;
      $('jamClear').click(); this.render();
    };
    $('jamMode').onchange = () => { stopAll(); this.render(); };
    $('jamArea').onchange = drawJam;
    window.addEventListener('pagehide', () => { if (JAM.request) closeJamMic(); });
    STOP_HOOKS.push(() => {
      if (!JAM.running) return;
      Object.assign(JAM,{running:false,turn:0,beat:0,answer:false,count:0});
      $('jamPlay').textContent = 'Start jam';
      drawJam();
    });
  },
  render() {
    JAM.plan = jamPlan($('jamTrack').value,rootPc(),JAM.scale);
    drawJam();
  },
  onNeck(k,m) { jamInput(m); },
  onRoot() { jamListen(false); $('jamClear').click(); },
  leave() { jamListen(false); closeJamMic(); }
};
