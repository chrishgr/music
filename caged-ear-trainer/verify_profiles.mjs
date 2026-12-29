// Checks that profiles kept in the browser (static/local-api.js) count exactly like the backend (stats.py).
// Run with:  node verify_profiles.mjs   (needs python3; stats.py uses only the standard library)
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const Api = new Function(readFileSync(new URL('./static/local-api.js', import.meta.url), 'utf8') + '\nreturn LocalApi;')();
let seed = 11;
const rnd = () => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; let t = Math.imul(seed ^ seed >>> 12, 0x297a2d39); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];

const EX = Object.keys(Api.POINTS), now = Math.floor(Date.UTC(2026, 11, 29, 21, 30) / 1000), answers = [], sessions = [];
let t = now - 95 * 86400;
while (t < now) {
  t += rnd() < 0.12 ? Math.floor(rnd() * 5 * 86400) : 3 + Math.floor(rnd() * 170);
  if (t >= now) break;
  if (rnd() < 0.94) answers.push([t, pick(EX.slice(0, 12)), pick(['a', 'b', 'c']), null, rnd() < 0.72 ? 1 : 0, null]);
  else sessions.push([t, pick(Api.ACTS), pick(['x', 'y', null]), 15 + Math.floor(rnd() * 1500), rnd() < 0.7 ? 60 + Math.floor(rnd() * 80) : null, rnd() < 0.5 ? Math.floor(rnd() * 60) : null]);
}
const goals = [['points', null, 60, 'week'], ['accuracy', 'chord', 70, 'month'], ['minutes', 'song', 10, 'day'], ['days', null, 20, 'month'], ['tempo', 'x', 120, 'until'], ['changes', null, 30, 'week'], ['answers', 'interval', 500, 'until']]
  .map(([metric, scope, target, period], i) => ({ id: i + 1, metric, scope, target, period, due: period === 'until' ? '2027-01-20' : null, note: null, created_at: '2026-11-20T10:00:00+00:00' }));

const py = `
import json, sys
from datetime import date, datetime, timezone
import stats
d = json.load(sys.stdin)
at = lambda s: datetime.fromtimestamp(s, timezone.utc)
A = [stats.Answer(at(x[0]), x[1], x[2], bool(x[4])) for x in d["answers"]]
S = [stats.Session(at(x[0]), x[1], x[2], x[3], x[4], x[5]) for x in d["sessions"]]
out = {"points": stats.ANSWER_POINTS, "activities": stats.ACTIVITIES}
for tz in d["tzs"]:
    today = stats.local_day(at(d["now"]), tz)
    g = [stats.goal_progress(x, A, S, tz, today) for x in d["goals"]]
    out[str(tz)] = {"goals": g, "progress": stats.progress(A, S, tz, today), "trends": stats.exercise_trends(A, tz, today), "suggest": stats.suggestions(A, S, g, tz, today),
      "totals": stats.totals(A, S, tz), "score": stats.score(A, S, tz), "log": stats.practice_log(A, S, tz, 40),
      "summaries": [stats.summary(A, S, k, date.fromisoformat(x), tz, today) for k in ("day", "week", "month") for x in d["days"]]}
print(json.dumps(out))`;
const tzs = [0, 60, -480, 840], days = ['2026-12-29', '2026-12-28', '2026-12-01', '2026-11-30', '2026-10-15'];
const want = JSON.parse(execFileSync('python3', ['-c', py], { cwd: new URL('.', import.meta.url), input: JSON.stringify({ answers, sessions, goals, tzs, now, days }), maxBuffer: 1e8 }));

let n = 0;
// Python rounds halves to even, JavaScript up, so rounded numbers may differ in the last digit
function same(a, b, at) {
  if (typeof a === 'number' && typeof b === 'number') { n++; assert.ok(Math.abs(a - b) <= (Number.isInteger(b) && Number.isInteger(a) ? 0 : 0.1001), `${at}: ${a} is not ${b}`); return; }
  if (a && b && typeof a === 'object') { assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), at); for (const k of Object.keys(b)) same(a[k], b[k], at + '.' + k); return; }
  n++; assert.equal(a, b, at);
}
same(Api.POINTS, want.points, 'points'); same(Api.ACTS, want.activities, 'activities');
const X = Api._stats, A = answers.map(([s, ex, item, , ok]) => ({ t: s, ex, item, ok: !!ok })), S = sessions.map(([s, activity, detail, seconds, bpm, value]) => ({ t: s, activity, detail, seconds, bpm, value }));
for (const tz of tzs) {
  const w = want[tz], today = X.dayOf(now, tz), g = goals.map(x => X.goalProgress(x, A, S, tz, today));
  same(g, w.goals, `goals ${tz}`); same(X.progress(A, S, tz, today, 12), w.progress, `progress ${tz}`); same(X.trends(A, tz, today), w.trends, `trends ${tz}`);
  same(X.suggest(A, S, g, tz, today), w.suggest, `suggestions ${tz}`); same(X.totals(A, S, tz), w.totals, 'totals'); same(X.score(A, S, tz), w.score, 'score'); same(X.log(A, S, tz, 40), w.log, `log ${tz}`);
  same(['day', 'week', 'month'].flatMap(k => days.map(d => X.summary(A, S, k, X.parse(d), tz, today))), w.summaries, `summaries ${tz}`);
}

/* The requests: a profile from start to end, a copy, and bad files */
const call = (path, method, body) => Api.request(path, { method, body: body && JSON.stringify(body) }, 60);
const p = call('/profiles', 'POST', { name: '  Kari   Nordmann ' });
assert.equal(p.name, 'Kari Nordmann');
assert.throws(() => call('/profiles', 'POST', { name: 'kari nordmann' }), /already exists/);
assert.throws(() => call('/profiles', 'POST', { name: '  ' }), /empty/);
for (let i = 0; i < 12; i++) call('/attempts', 'POST', { profile_id: p.id, exercise: 'degree', item: '3 in major', answer: '3', correct: true });
call('/sessions', 'POST', { profile_id: p.id, activity: 'song', detail: 'My song', seconds: 120, bpm: 90 });
call('/sessions', 'POST', { profile_id: p.id, activity: 'piano', detail: 'Chord rain: All major and minor', seconds: 95, value: 14 });
call(`/profiles/${p.id}/goals`, 'POST', { metric: 'points', target: 10, period: 'day' });
assert.throws(() => call(`/profiles/${p.id}/goals`, 'POST', { metric: 'points', target: 10, period: 'until', due: '2020-01-01' }), /passed/);
assert.equal(call('/profiles')[0].score, 12 + 5 + 2 + 1 + 5);
assert.equal(call(`/profiles/${p.id}/goals`)[0].met, true);
assert.equal(call(`/profiles/${p.id}/log`)[0].exercises[0].answers, 12);
const copy = JSON.parse(JSON.stringify(Api.backup(p.id))), again = Api.restore(copy);
assert.equal(again.name, 'Kari Nordmann 2');
assert.equal(call(`/profiles/${again.id}/overview`).totals.answers, 12);
for (const bad of [null, {}, { app: 'fretboard-keys', rows: { a: [[1, 'nope', 'x']], s: [], g: [] } }]) assert.throws(() => Api.restore(bad), /not a profile/);
call(`/profiles/${p.id}`, 'PUT', { name: 'Ola' });
assert.deepEqual(call('/profiles').map(x => x.name), ['Kari Nordmann 2', 'Ola']);
call(`/profiles/${p.id}`, 'DELETE');
assert.equal(call('/profiles').length, 1);
assert.equal(store.has('fretboard-profiles-' + p.id), false);
console.log(`${n} profile numbers match the backend (${answers.length} answers, ${sessions.length} sessions), requests passed`);
