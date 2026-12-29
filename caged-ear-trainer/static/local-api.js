/* Profiles without the Python backend. This file answers the same requests as app.py, from data kept in this browser,
   so the Profile page, the goals and the practice log work on any web host. The rules are those of stats.py;
   verify_profiles.mjs runs both on the same data and compares every number.
   Nothing else in the app knows where profiles are stored: profile.js calls api(), which uses the backend when there is
   one and LocalApi otherwise. A login with sync between devices would be a third answer to the same requests. */
const LocalApi = (() => {
  const POINTS = {
    interval: 1, chord: 1, triad_recognize: 1, caged_recognize: 1, tuner_guess: 1, triad_play: 2, caged_play: 2, tuner_hit: 2,
    degree: 1, melody: 2, echo: 2, compare: 1, inversion: 1, scale: 1, rhythm: 1, sing: 2,
    prog: 2, cadence: 1, form: 1, numeral: 1, analyse: 2, transpose: 2, findkey: 1, outsider: 1,
    fretname: 1, fretfind: 2, fretiv: 1, fretdeg: 2, grip: 1, triadroot: 1,
    keychord: 2, keyread: 1, nearest: 1, staff: 1, keysig: 1, spelliv: 1, spellchord: 1, song_recall: 2
  };
  const EX = Object.keys(POINTS), ACTS = ['metronome', 'drill', 'progressions', 'changes', 'song', 'piano'];
  const STREAK_EVERY = 10, STREAK_BONUS = 5, PRACTICE_MAX = 30, DAY_BONUS = 5, GAP = 120, FIRST = 10, MIN_ACC = 10;
  const ADDITIVE = ['points', 'answers', 'correct', 'minutes', 'days'];

  /* Days are counted as whole numbers since 1970 in local time, so no daylight saving can shift them */
  const dayOf = (sec, tz) => Math.floor((sec + tz * 60) / 86400);
  const iso = d => new Date(d * 864e5).toISOString().slice(0, 10);
  const parse = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);
  const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;
  const acc = (c, n) => n ? r3(c / n) : null;
  const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  const most = a => a.length ? Math.max(...a) : null;
  function bounds(kind, d) {
    if (kind === 'day') return [d, d + 1];
    if (kind === 'week') { const s = d - ((d + 3) % 7); return [s, s + 7]; }     // 1970-01-01 was a Thursday
    const x = new Date(d * 864e5), y = x.getUTCFullYear(), m = x.getUTCMonth();
    return [Date.UTC(y, m, 1) / 864e5, Date.UTC(y, m + 1, 1) / 864e5];
  }
  function comparePeriod(kind, start, today) {
    const [ps, pe] = bounds(kind, start - 1), end = bounds(kind, start)[1];
    if (kind !== 'day' && today !== null && start <= today && today < end - 1) return [ps, Math.min(pe, ps + today - start + 1), true];
    return [ps, pe, false];
  }
  const within = (rows, a, b, tz) => rows.filter(r => { const d = dayOf(r.t, tz); return a <= d && d < b; });
  function answerSeconds(answers) { let total = 0, last = null; for (const a of answers) { const gap = last === null ? null : a.t - last; total += gap !== null && gap <= GAP ? gap : FIRST; last = a.t; } return total; }
  const activeDays = (a, s, tz) => new Set([...a, ...s].map(x => dayOf(x.t, tz)));
  function runs(answers) { let run = 0, best = 0, bonus = 0; for (const a of answers) { run = a.ok ? run + 1 : 0; best = Math.max(best, run); if (run && run % STREAK_EVERY === 0) bonus += STREAK_BONUS; } return { run, best, bonus }; }
  function score(answers, sessions, tz, ex = null) {
    if (ex) { answers = answers.filter(a => a.ex === ex); sessions = []; }
    const pts = sum(answers, a => a.ok ? POINTS[a.ex] || 1 : 0), bonus = runs(answers).bonus, per = {};
    for (const s of sessions) { const d = dayOf(s.t, tz); per[d] = (per[d] || 0) + s.seconds; }
    const practice = sum(Object.values(per), x => Math.min(PRACTICE_MAX, Math.floor(x / 60))), days = (ex ? 0 : activeDays(answers, sessions, tz).size) * DAY_BONUS;
    return { answers: pts, streaks: bonus, practice, days, total: pts + bonus + practice + days };
  }
  function totals(a, s, tz) {
    const c = a.filter(x => x.ok).length;
    return { answers: a.length, correct: c, accuracy: acc(c, a.length), minutes: r1((answerSeconds(a) + sum(s, x => x.seconds)) / 60), active_days: activeDays(a, s, tz).size, points: score(a, s, tz).total };
  }
  function byExercise(answers) {
    return EX.map(ex => { const m = answers.filter(a => a.ex === ex), c = m.filter(a => a.ok).length; return m.length ? { exercise: ex, answers: m.length, correct: c, accuracy: acc(c, m.length), points: c * POINTS[ex] } : null; }).filter(Boolean);
  }
  function byItem(answers, min = 3) {
    const g = new Map();
    for (const a of answers) { const k = a.ex + '\n' + a.item; if (!g.has(k)) g.set(k, []); g.get(k).push(a); }
    return [...g.values()].filter(r => r.length >= min).map(r => { const c = r.filter(a => a.ok).length; return { exercise: r[0].ex, item: r[0].item, answers: r.length, correct: c, accuracy: acc(c, r.length) }; });
  }
  function summary(answers, sessions, kind, day, tz, today) {
    const [start, end] = bounds(kind, day), [ps, pe, partial] = comparePeriod(kind, start, today), a = within(answers, start, end, tz), s = within(sessions, start, end, tz), items = byItem(a), days = [], groups = new Map();
    for (const x of s) { const k = x.activity + '\n' + x.detail; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
    if (kind !== 'day') for (let d = start; d < end; d++) { const t = totals(within(a, d, d + 1, tz), within(s, d, d + 1, tz), tz); days.push({ date: iso(d), answers: t.answers, correct: t.correct, accuracy: t.accuracy, minutes: t.minutes, points: t.points }); }
    return {
      period: { kind, start: iso(start), end: iso(end - 1) }, totals: totals(a, s, tz),
      previous: { start: iso(ps), end: iso(pe - 1), partial, ...totals(within(answers, ps, pe, tz), within(sessions, ps, pe, tz), tz) },
      score: score(a, s, tz), exercises: byExercise(a),
      best: items.filter(i => i.accuracy >= 0.8).sort((x, y) => y.accuracy - x.accuracy || y.answers - x.answers).slice(0, 5),
      weakest: items.filter(i => i.accuracy < 0.8).sort((x, y) => x.accuracy - y.accuracy || y.answers - x.answers).slice(0, 5),
      sessions: [...groups.values()].map(r => ({ activity: r[0].activity, detail: r[0].detail, count: r.length, minutes: r1(sum(r, x => x.seconds) / 60), best_bpm: most(r.filter(x => x.bpm).map(x => x.bpm)), best_value: most(r.filter(x => x.value !== null).map(x => x.value)) })).sort((x, y) => y.minutes - x.minutes),
      days
    };
  }
  function progress(answers, sessions, tz, today, weeks) {
    const now = bounds('week', today)[0];
    return Array.from({ length: weeks }, (_, i) => { const s = now - 7 * (weeks - 1 - i), a = within(answers, s, s + 7, tz); return { start: iso(s), ...totals(a, within(sessions, s, s + 7, tz), tz), exercises: Object.fromEntries(byExercise(a).map(e => [e.exercise, e.accuracy])) }; });
  }
  function trends(answers, tz, today) {
    const recent = within(answers, today - 13, today + 1, tz), before = within(answers, today - 27, today - 13, tz);
    return byExercise(answers).map(e => {
      const r = recent.filter(a => a.ex === e.exercise), b = before.filter(a => a.ex === e.exercise), last = Math.max(...answers.filter(a => a.ex === e.exercise).map(a => a.t));
      return { ...e, recent: acc(r.filter(a => a.ok).length, r.length), recent_answers: r.length, before: acc(b.filter(a => a.ok).length, b.length), before_answers: b.length, days_since: today - dayOf(last, tz) };
    });
  }
  function log(answers, sessions, tz, limit) {
    const days = new Map(), at = d => { if (!days.has(d)) days.set(d, { ex: new Map(), se: new Map() }); return days.get(d); };
    for (const a of answers) { const m = at(dayOf(a.t, tz)).ex; if (!m.has(a.ex)) m.set(a.ex, { exercise: a.ex, answers: 0, correct: 0, missed: [] }); const e = m.get(a.ex); e.answers++; if (a.ok) e.correct++; else if (!e.missed.includes(a.item)) e.missed.push(a.item); }
    for (const s of sessions) { const m = at(dayOf(s.t, tz)).se, k = s.activity + '\n' + s.detail; if (!m.has(k)) m.set(k, { activity: s.activity, detail: s.detail, seconds: 0, best_bpm: null }); const x = m.get(k); x.seconds += s.seconds; x.best_bpm = Math.max(x.best_bpm || 0, s.bpm || 0) || null; }
    return [...days.keys()].sort((a, b) => b - a).slice(0, limit).map(d => { const t = totals(within(answers, d, d + 1, tz), within(sessions, d, d + 1, tz), tz); return { date: iso(d), minutes: t.minutes, answers: t.answers, correct: t.correct, points: t.points, exercises: [...days.get(d).ex.values()], sessions: [...days.get(d).se.values()] }; });
  }

  /* Goals */
  function metricValue(metric, scope, answers, sessions, tz) {
    const isEx = EX.includes(scope), isAct = ACTS.includes(scope);
    if (isEx) answers = answers.filter(a => a.ex === scope);
    if (isAct) sessions = sessions.filter(s => s.activity === scope);
    const right = answers.filter(a => a.ok).length;
    if (metric === 'points') return score(answers, sessions, tz, isEx ? scope : null).total;
    if (metric === 'answers') return answers.length;
    if (metric === 'correct') return right;
    if (metric === 'accuracy') return answers.length ? r1(100 * right / answers.length) : null;
    if (metric === 'minutes') return r1(((isAct ? 0 : answerSeconds(answers)) + (isEx ? 0 : sum(sessions, s => s.seconds))) / 60);
    if (metric === 'days') return activeDays(answers, isEx ? [] : sessions, tz).size;
    const hit = s => !scope || isAct || s.detail === scope;
    if (metric === 'tempo') return most(sessions.filter(s => ['metronome', 'drill'].includes(s.activity) && s.bpm && hit(s)).map(s => s.bpm)) || 0;
    return most(sessions.filter(s => s.activity === 'changes' && s.value !== null && hit(s)).map(s => s.value)) || 0;
  }
  const isMet = (metric, v, target, n) => v !== null && !(metric === 'accuracy' && n < MIN_ACC) && v >= target;
  function goalProgress(g, answers, sessions, tz, today) {
    const { metric, scope, target, period } = g, [start, end] = period === 'until' ? [dayOf(Date.parse(g.created_at) / 1000, tz), parse(g.due) + 1] : bounds(period, today);
    const upto = Math.min(end, today + 1), a = within(answers, start, upto, tz), value = metricValue(metric, scope, a, within(sessions, start, upto, tz), tz);
    const scoped = rows => rows.filter(x => !scope || !EX.includes(scope) || x.ex === scope).length, met = isMet(metric, value, target, scoped(a)), left = today < end ? Math.max(0, end - today) : 0, total = end - start;
    const out = { ...g, start: iso(start), end: iso(end - 1), value, met, fraction: target ? Math.min(1, (value || 0) / target) : 0, days_left: left, expired: period === 'until' && today >= end && !met, per_day: null, behind: false, answers_in_period: scoped(a) };
    if (ADDITIVE.includes(metric) && !met && left) { out.per_day = r1((target - (value || 0)) / left); out.behind = (value || 0) < 0.8 * target * ((total - left + 1) / total); }
    if (period !== 'until') {
      const hist = [];
      for (let i = 0, d = start; i < 6; i++) { const [hs, he] = bounds(period, d), ha = within(answers, hs, he, tz), v = metricValue(metric, scope, ha, within(sessions, hs, he, tz), tz); hist.unshift({ start: iso(hs), value: v, met: isMet(metric, v, target, scoped(ha)) }); d = hs - 1; }
      out.history = hist;
    }
    return out;
  }
  function suggest(answers, sessions, goals, tz, today) {
    const out = [];
    for (const g of goals) if (g.behind && !g.met) out.push({ kind: 'goal_behind', priority: 1, goal_id: g.id, metric: g.metric, scope: g.scope, target: g.target, value: g.value, per_day: g.per_day, period: g.period });
    byItem(within(answers, today - 59, today + 1, tz), 5).filter(i => i.accuracy < 0.7).sort((x, y) => x.accuracy - y.accuracy || y.answers - x.answers).slice(0, 3).forEach(i => out.push({ kind: 'weak_item', priority: 2, ...i }));
    const tr = trends(answers, tz, today);
    for (const t of tr) if (t.recent_answers >= 10 && t.before_answers >= 10) {
      if (t.recent <= t.before - 0.15) out.push({ kind: 'slipping', priority: 2, exercise: t.exercise, before: t.before, recent: t.recent });
      else if (t.recent >= t.before + 0.1) out.push({ kind: 'improving', priority: 6, exercise: t.exercise, before: t.before, recent: t.recent });
    }
    tr.filter(t => t.answers >= 10 && t.days_since >= 7).sort((x, y) => y.days_since - x.days_since).slice(0, 2).forEach(t => out.push({ kind: 'stale', priority: 3, exercise: t.exercise, days_since: t.days_since }));
    const last7 = activeDays(within(answers, today - 6, today + 1, tz), within(sessions, today - 6, today + 1, tz), tz).size;
    if ((answers.length || sessions.length) && last7 < 3) out.push({ kind: 'few_days', priority: 3, days: last7 });
    const tried = new Set(answers.map(a => a.ex));
    EX.filter(e => !tried.has(e)).slice(0, 2).forEach(ex => out.push({ kind: 'untried', priority: 4, exercise: ex }));
    if (!goals.length) out.push({ kind: 'no_goals', priority: 5 });
    return out.sort((x, y) => x.priority - y.priority).slice(0, 8);
  }

  /* ---------- Storage: one entry with the profiles, and one per profile with its rows ---------- */
  const HEAD = 'fretboard-profiles', rowsKey = id => HEAD + '-' + id, seconds = () => Math.floor(Date.now() / 1000), stamp = () => new Date().toISOString().slice(0, 19) + '+00:00';
  const read = (k, empty) => { try { return JSON.parse(localStorage.getItem(k)) || empty; } catch (e) { return empty; } };
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { throw new Error('This browser has no room or does not allow saving, so the answer was not saved.'); } }
  const head = () => read(HEAD, { next: 1, profiles: [] });
  // Rows are kept short, since every answer is stored: [seconds, exercise, item, answer, right, cents]
  function rows(id) {
    const d = read(rowsKey(id), { a: [], s: [], g: [] });
    return { raw: d, answers: d.a.map(([t, ex, item, , ok]) => ({ t, ex, item, ok: !!ok })), sessions: d.s.map(([t, activity, detail, secs, bpm, value]) => ({ t, activity, detail, seconds: secs, bpm, value })), goals: d.g };
  }
  const fail = (msg, status = 422) => Object.assign(new Error(msg), { status });
  const cleanName = n => { const v = String(n || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 40); if (!v) throw fail('The name cannot be empty.'); return v; };
  const nameTaken = (h, n, but) => h.profiles.some(p => p.id !== but && p.name.toLowerCase() === n.toLowerCase());
  function profileOut(p, tz) { const d = rows(p.id), c = d.answers.filter(a => a.ok).length; return { ...p, attempts: d.answers.length, correct: c, accuracy: acc(c, d.answers.length), score: score(d.answers, d.sessions, tz).total }; }
  function board(period, ex, tz) {
    const today = dayOf(seconds(), tz), [a, b] = period === 'all' ? [-Infinity, Infinity] : bounds(period, today);
    return head().profiles.map(p => {
      const d = rows(p.id); let an = within(d.answers, a, b, tz), se = within(d.sessions, a, b, tz);
      if (ex) { an = an.filter(x => x.ex === ex); se = []; }
      const t = totals(an, se, tz);
      return { ...p, attempts: t.answers, correct: t.correct, accuracy: t.accuracy, score: score(an, se, tz, ex).total, minutes: t.minutes, active_days: t.active_days };
    }).sort((x, y) => y.score - x.score || (y.accuracy || 0) - (x.accuracy || 0) || x.attempts - y.attempts || x.name.localeCompare(y.name));
  }
  function checkGoal(b, tz) {
    const g = { metric: b.metric, scope: (b.scope || '').trim() || null, target: +b.target, period: b.period, due: b.period === 'until' ? b.due || null : null, note: (b.note || '').slice(0, 120) || null };
    if (!(g.target > 0 && g.target <= 100000)) throw fail('Please check the values.');
    if (g.period === 'until' && !g.due) throw fail('A long-term goal needs a last day.');
    if (g.metric === 'accuracy' && g.target > 100) throw fail('Accuracy is at most 100 %.');
    if (g.metric === 'days' && g.period === 'day') throw fail('A goal for practice days needs a week, a month or a long-term period.');
    if (g.metric === 'days' && g.target > ({ week: 7, month: 31 }[g.period] || Infinity)) throw fail('There are not that many days in the period.');
    if (g.due && parse(g.due) < dayOf(seconds(), tz)) throw fail('The last day of the goal has already passed.');
    return g;
  }

  /* ---------- The requests of app.py ---------- */
  function overview(p, tz) {
    const { answers, sessions, goals } = rows(p.id), today = dayOf(seconds(), tz), gs = goals.map(g => goalProgress(g, answers, sessions, tz, today)), run = runs(answers), active = activeDays(answers, sessions, tz);
    const window = kind => { const [a, b] = bounds(kind, today); return totals(within(answers, a, b, tz), within(sessions, a, b, tz), tz); };
    const before = kind => { const [a, b] = comparePeriod(kind, bounds(kind, today)[0], today); return { start: iso(a), end: iso(b - 1), ...totals(within(answers, a, b, tz), within(sessions, a, b, tz), tz) }; };
    const rank = period => { const r = board(period, null, tz); return { rank: r.findIndex(x => x.id === p.id) + 1, of: r.length }; };
    let streak = 0; for (let d = active.has(today) ? today : today - 1; active.has(d); d--) streak++;
    return { profile: p, today: iso(today), totals: totals(answers, sessions, tz), score: score(answers, sessions, tz), streak: { current: run.run, best: run.best }, practice_streak: streak, periods: { day: window('day'), week: window('week'), month: window('month') }, same_days_before: { week: before('week'), month: before('month') }, progress: progress(answers, sessions, tz, today, 12), exercises: trends(answers, tz, today), suggestions: suggest(answers, sessions, gs, tz, today), rank: { week: rank('week'), month: rank('month') } };
  }
  function handle(method, path, query, body, tz) {
    const seg = path.split('/').filter(Boolean), h = head(), find = id => { const p = h.profiles.find(x => x.id === +id); if (!p) throw fail('Profile not found.', 404); return p; };
    if (seg[0] === 'health') return { ok: true };
    if (seg[0] === 'scoring') return { answer_points: POINTS, streak_every: STREAK_EVERY, streak_bonus: STREAK_BONUS, practice_points_per_day: PRACTICE_MAX, day_bonus: DAY_BONUS, min_accuracy_answers: MIN_ACC };
    if (seg[0] === 'leaderboard') return board(query.get('period') || 'all', query.get('exercise') || null, tz);
    if (seg[0] === 'attempts') {
      const p = find(body.profile_id), d = rows(p.id).raw;
      if (!EX.includes(body.exercise)) throw fail('Unknown exercise.');
      d.a.push([seconds(), body.exercise, String(body.item).slice(0, 80), body.answer === null || body.answer === undefined ? null : String(body.answer).slice(0, 80), body.correct ? 1 : 0, body.cents ?? null]); write(rowsKey(p.id), d); return { id: d.a.length };
    }
    if (seg[0] === 'sessions') {
      const p = find(body.profile_id), d = rows(p.id).raw;
      if (!ACTS.includes(body.activity)) throw fail('Unknown activity.');
      d.s.push([seconds(), body.activity, body.detail ?? null, Math.round(body.seconds), body.bpm ?? null, body.value ?? null]); write(rowsKey(p.id), d); return { id: d.s.length };
    }
    if (seg[0] === 'goals' && method === 'DELETE') {
      for (const p of h.profiles) { const d = rows(p.id).raw, i = d.g.findIndex(g => g.id === +seg[1]); if (i >= 0) { d.g.splice(i, 1); write(rowsKey(p.id), d); return null; } }
      throw fail('Goal not found.', 404);
    }
    if (seg[0] !== 'profiles') throw fail('Not found.', 404);
    if (seg.length === 1 && method === 'POST') {
      const name = cleanName(body.name); if (nameTaken(h, name)) throw fail('A profile with that name already exists.', 409);
      const p = { id: h.next++, name, created_at: stamp() }; h.profiles.push(p); write(HEAD, h); return profileOut(p, tz);
    }
    if (seg.length === 1) return h.profiles.map(p => profileOut(p, tz)).sort((a, b) => a.name.localeCompare(b.name));
    const p = find(seg[1]), d = rows(p.id), today = dayOf(seconds(), tz);
    if (seg.length === 2 && method === 'DELETE') { h.profiles = h.profiles.filter(x => x !== p); write(HEAD, h); localStorage.removeItem(rowsKey(p.id)); return null; }
    if (seg.length === 2 && method === 'PUT') { const name = cleanName(body.name); if (nameTaken(h, name, p.id)) throw fail('A profile with that name already exists.', 409); p.name = name; write(HEAD, h); return profileOut(p, tz); }
    if (seg[2] === 'overview') return overview(p, tz);
    if (seg[2] === 'log') return log(d.answers, d.sessions, tz, +(query.get('days') || 60));
    if (seg[2] === 'summary') {
      const kind = query.get('period') || 'week', out = summary(d.answers, d.sessions, kind, query.get('day') ? parse(query.get('day')) : today, tz, today);
      out.goals_met = d.goals.filter(g => g.period === kind).map(g => goalProgress(g, d.answers, d.sessions, tz, Math.min(parse(out.period.end), today))).filter(g => g.met); return out;
    }
    if (seg[2] === 'goals' && method === 'POST') { const g = { id: h.next++, profile_id: p.id, ...checkGoal(body, tz), created_at: stamp() }; write(HEAD, h); d.raw.g.push(g); write(rowsKey(p.id), d.raw); return goalProgress(g, d.answers, d.sessions, tz, today); }
    if (seg[2] === 'goals') return d.goals.map(g => goalProgress(g, d.answers, d.sessions, tz, today));
    throw fail('Not found.', 404);
  }
  /* A copy of one profile as a file, to keep or to move to another browser */
  function backup(id) { const p = head().profiles.find(x => x.id === id); return { app: 'fretboard-keys', version: 1, name: p.name, created_at: p.created_at, rows: rows(id).raw }; }
  function restore(file) {
    const r = file && file.rows, fine = file && file.app === 'fretboard-keys' && r && Array.isArray(r.a) && Array.isArray(r.s) && Array.isArray(r.g)
      && r.a.every(x => Array.isArray(x) && Number.isFinite(x[0]) && EX.includes(x[1]) && typeof x[2] === 'string') && r.s.every(x => Array.isArray(x) && Number.isFinite(x[0]) && ACTS.includes(x[1]) && Number.isFinite(x[3]))
      && r.g.every(g => g && [...ADDITIVE, 'accuracy', 'tempo', 'changes'].includes(g.metric) && Number.isFinite(g.target) && ['day', 'week', 'month', 'until'].includes(g.period));
    if (!fine) throw fail('This file is not a profile from Fretboard & Keys.');
    const h = head(), base = cleanName(file.name); let name = base;
    for (let i = 2; nameTaken(h, name); i++) name = `${base.slice(0, 35)} ${i}`;
    const p = { id: h.next++, name, created_at: Number.isFinite(Date.parse(file.created_at)) ? file.created_at : stamp() };
    h.profiles.push(p); r.g.forEach(g => { g.id = h.next++; g.profile_id = p.id; }); write(HEAD, h); write(rowsKey(p.id), r); return p;
  }
  return {
    request(path, { method = 'GET', body = null } = {}, tz = 0) { const [p, q = ''] = path.split('?'); return handle(method, p, new URLSearchParams(q), body ? JSON.parse(body) : null, tz); },
    backup, restore, POINTS, ACTS, _stats: { summary, progress, trends, goalProgress, suggest, log, totals, score, dayOf, parse }
  };
})();
