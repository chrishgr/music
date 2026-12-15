// Run the browser scripts with a minimal DOM and a deterministic beat clock.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const elements = new Map(), storage = new Map();
const document = { querySelectorAll: () => [], getElementById(id) {
  if (!elements.has(id)) elements.set(id, { children: [], replaceChildren() {} });
  return elements.get(id);
}};
const localStorage = { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v) };
const code = ['theory','ui','pages/lessons','pages/home'].map(name =>
  readFileSync('static/' + name + '.js', 'utf8')).join('\n');
runInNewContext(code + `
let clock, played = [];
startClock = cfg => clock = cfg;
atTime = (_, fn) => fn();
clickAt = () => {};
strumAt = p => played.push(p.frets);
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
`, { assert, document, localStorage, Option: class {}, clearInterval, clearTimeout });
console.log('Lesson checks passed');
