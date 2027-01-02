// Run the browser scripts with a minimal DOM and a deterministic beat clock.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const elements = new Map(), storage = new Map();
const document = { addEventListener() {}, querySelectorAll: () => [], getElementById(id) {
  if (!elements.has(id)) elements.set(id, { children: [], setAttribute(){}, replaceChildren() {} });
  return elements.get(id);
}};
const localStorage = { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v) };
const code = ['theory','listening','ui','pages/lessons','pages/home','pages/progressions','pages/jam'].map(name =>
  readFileSync('static/' + name + '.js', 'utf8')).join('\n');
runInNewContext(code + `
let clock, played = [];
for (const sr of [44100,48000]) {
  for (const m of [40,52,60,69,76]) {
    const tone = synthElectric(mtof(m),sr);
    const pitch = detectPitch(tone.samples.slice(1000,9192),sr);
    assert.ok(Math.abs(freqToMidi(pitch.freq)-m)<0.05);
    assert.ok(tone.samples.every(x => Math.abs(x)<1));
    assert.equal(tone.samples.at(-1) === 0,true);
  }
}
for (let pc = 0; pc < 12; pc++) {
  for (const track of ['minorpop','pop','blues','vamp']) {
    const plan = jamPlan(track,pc);
    assert.equal(plan.bars.length, track === 'blues' ? 12 : track === 'vamp' ? 1 : 4);
    assert.equal(plan.box.length,12);
    plan.bars.forEach((bar,i) => {
      const phrase = jamPhrase(plan,bar,i);
      assert.ok(phrase.every(d => plan.box.includes(d)));
      assert.ok(bar.targets.includes(phrase[2].item));
      for (const m of positionMidis(bar.grip)) assert.ok(bar.chord.some(t => t.pc === m%12));
    });
  }
}
for (const midi of [40,45,57,64,76]) {
  const samples = Float32Array.from({length:4096},(_,i) => Math.sin(2*Math.PI*mtof(midi)*i/48000));
  assert.equal(Math.round(freqToMidi(detectPitch(samples,48000).freq)),midi);
}
startClock = cfg => clock = cfg;
atTime = (_, fn) => fn();
clickAt = () => {};
strumAt = (p, when, inst) => { assert.equal(inst,state.inst); played.push(p.frets); };
initLessons();
for (const chord of OPEN_CHORDS) {
  chord.f.forEach((f,i) => assert.equal(+LESSON_FINGERS[chord.id][i] > 0, f > 0));
}
for (let i = 0; i < LESSONS.length; i++) {
  const chords = LESSONS[i][1];
  $('lessonPick').value = i;
  $('lessonPick').onchange();
  $('lessonGuide').checked = true;
  $('lessonPlay').onclick();
  const beat = bar => clock.onBeat({bar, beat:0, len:1}, 0);
  beat(0);
  assert.equal(played.length, 0);
  for (let bar = 1; bar <= chords.length + 1; bar++) {
    beat(bar);
    assert.deepEqual(played.shift(), OPEN_CHORDS.find(c => c.id === chords[(bar-1)%chords.length]).f);
  }
  $('lessonGuide').checked = false;
  beat(1);
  assert.equal(played.length, 0);
  stopAll();
  assert.equal($('lessonPlay').textContent, 'Play along');
  $('lessonDone').onchange({target:{checked:true}});
}
initLessons();
assert.equal($('lessonPick').value, LESSONS.length - 1);
assert.equal($('lessonDone').checked, true);
assert.equal($('lessonCount').textContent, '7 / 7 complete');
Object.assign($('jamNeck'), {dataset:{}, setAttribute(){}, classList:{toggle(){}}, querySelector(){return null;}});
$('jamTrack').value = 'minorpop';
$('jamArea').value = 'box';
$('jamMode').value = 'echo';
$('jamTempo').value = 80;
$('jamHarmony').checked = true;
const calls = [];
playAt = (m,when,inst) => { assert.equal(inst,state.inst); calls.push(m); };
PAGES.jam.init();
PAGES.jam.render();
$('jamFamily').value = 'auto';
$('jamFollow').onclick();
[45,57,60,64].forEach(jamInput);
assert.equal(JAM.notes.length,3);
assert.equal(JAM.scale,'minpenta');
assert.equal(rootPc(),9);
jamInput(65);
assert.equal(JAM.scale,'minor');
assert.equal(JAM.plan.tones.length,7);
assert.equal(jamMatches([0,4,7,11],'major')[0].pc,0);
assert.equal(jamMatches([0,4,7],'penta')[0].id,'majpenta');
for (const id of ['minor','major']) {
  for (let pc=0; pc<12; pc++) {
    const plan = jamPlan(id==='minor' ? 'minorpop' : 'pop',pc,id);
    for (const b of plan.bars) assert.ok(jamPhrase(plan,b,1).every(Boolean));
  }
}
state.inst = 'electric';
startJam();
for (let bar = 0; bar < 4; bar++) {
  calls.length = 0;
  for (let beat = 0; beat < 4; beat++) clock.onBeat({bar,beat,len:0.75},0);
  assert.equal(calls.length, bar%2 ? 3 : 0);
  assert.equal(JAM.turn, bar === 3 ? 1 : 0);
  assert.equal(JAM.answer, bar === 2);
}
assert.ok(played.length > 0);
stopAll();
assert.equal(JAM.running,false);
// Synthetic Blackman-windowed spectra, with weaker harmonics and two sample rates.
function spectrum(notes, sr) {
  const bins = new Float32Array(8192).fill(-110);
  for (const n of notes) for (let h=1; h<=5; h++) {
    const center = mtof(n)*h*16384/sr;
    for (let i=Math.floor(center)-2; i<=Math.ceil(center)+2; i++) {
      bins[i] = Math.max(bins[i], -24 - 20*Math.log10(h) - 5*(i-center)**2);
    }
  }
  return guitarPeaks(bins,sr);
}
for (const sr of [44100,48000]) {
  for (const chord of OPEN_CHORDS) {
    const notes = chord.f.flatMap((f,i) => f<0 ? [] : [TUNING[i]+f]);
    const peaks = spectrum(notes,sr);
    assert.equal(heardChord(peaks),chord.id);
  }
  assert.equal(spectrum([],sr).length,0);
  assert.deepEqual(spectrum([45],sr),[45]);
  assert.deepEqual(spectrum([45,52],sr),[45,52]);
  assert.equal(heardChord([45,52]),'');
  assert.equal(heardChord(spectrum([48,52,55,59],sr)),'Cmaj7');
}
assert.equal(vocalPitch(60.19,60).good,true);
assert.equal(vocalPitch(59.7,60).cents,-30);
assert.equal(vocalPitch(72,60).good,false);
assert.equal(vocalPitch(65.08,null).cents,8);
jamPolyInput([45,52,60]);
assert.match($('jamReading').textContent,/Possible Am/);
`, { assert, document, window:{addEventListener(){}}, localStorage, Option: class {}, clearInterval, clearTimeout });
console.log('Lesson checks passed');
