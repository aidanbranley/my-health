/* Turns the Sheet's Feed and Lifts tabs into what the screens show. No drawing here, so it can be tested on its own. */
const Model = (() => {
  const LB = 2.2046226218, DAY = 864e5;
  const pad = (n) => String(n).padStart(2, '0');
  const dayOf = (d) => { d = new Date(d); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const at = (day) => { const [y, m, d] = day.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const shift = (day, n) => { const d = at(day); d.setDate(d.getDate() + n); return dayOf(d); };
  const mean = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const one = (n) => n == null ? null : Math.round(n * 10) / 10;

  const middle = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const monday = (day) => shift(day, -((at(day).getDay() + 6) % 7));

  /* The main muscles each lift works, by its name in Hevy. The first line that matches wins, so narrow names come first. */
  const MUSCLES = [
    [/calf|calves/i, ['Calves']], [/hamstring|leg curl|nordic|romanian|stiff/i, ['Hamstrings']], [/leg extension/i, ['Quads']], [/hip thrust|glute|kickback \(cable|abduct/i, ['Glutes']],
    [/deadlift|good morning/i, ['Hamstrings', 'Glutes']], [/squat|lunge|leg press|step up/i, ['Quads', 'Glutes']],
    [/tricep|pushdown|skull|close grip bench|dip\b/i, ['Triceps']], [/reverse fly|rear delt|face pull|shoulder|overhead press|military|arnold|lateral raise|front raise|upright/i, ['Shoulders']],
    [/crunch|plank|sit ?up|leg raise|knee raise|\bab\b|russian twist/i, ['Core']], [/bench|chest|push ?up|\bfly|pec/i, ['Chest']],
    [/pull ?up|chin ?up|row|pulldown|pullover|shrug/i, ['Back']], [/curl/i, ['Biceps']],
  ];
  const musclesOf = (name) => (MUSCLES.find(([words]) => words.test(name)) || [0, []])[1];
  /* One rep more or less is about 3%, so anything within 3% is flat. */
  const trendOf = (move) => move == null ? 'new' : Math.round(move * 100) > 1 ? 'up' : Math.round(move * 100) < -1 ? 'down' : 'flat';

  /* A Sheet tab arrives as rows, the first one holding the column names. */
  function table(values) {
    const [cols = [], ...rows] = values || [];
    return rows.filter((r) => r[0]).map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i] === '' || r[i] === undefined ? null : r[i]])));
  }

  /* The Lifts tab has one row for each set. */
  function workouts(values) {
    const all = new Map();
    table(values).forEach((r) => {
      const id = r['Workout ID'];
      if (!all.has(id)) all.set(id, {id, title: r.Workout || 'Workout', start_time: r.Start, end_time: r.End, exercises: []});
      if (r.Exercise) all.get(id).exercises.push({title: r.Exercise, sets: [{type: r['Set type'], weight_kg: r['Weight (kg)'], reps: r.Reps}]});
    });
    return [...all.values()];
  }

  /* Steps, weigh-ins, runs, sleep and recovery */
  function health(rows, today) {
    const days = rows.filter((r) => r.Kind === 'day').sort((a, b) => a.When.localeCompare(b.When));
    const pick = (col) => days.filter((r) => r[col] != null).map((r) => ({day: r.When, y: r[col]}));
    const steps = pick('Steps'), before = steps.filter((s) => s.day < today);
    const weighs = rows.filter((r) => r.Kind === 'weigh-in' && r['Weight (lb)'] != null).sort((a, b) => a.When.localeCompare(b.When));
    const body = (col) => weighs.filter((r) => r[col] != null).map((r) => ({day: r.When, y: r[col]}));
    const sleep = pick('Sleep (hours)'), rhr = pick('Resting heart rate'), hrv = pick('Heart rate variability (ms)');
    return {
      steps, stepsToday: (steps.find((s) => s.day === today) || {y: 0}).y, stepsUsual: mean(before.slice(-28).map((s) => s.y)),
      weight: body('Weight (lb)'), fat: body('Body fat (%)'), lean: body('Lean mass (lb)'),
      sleep, rhr, hrv, recovery: recovery(hrv, rhr, sleep),
      active: rows.filter((r) => r.Kind === 'workout' && r['Average heart rate'] != null).map((r) => ({day: r.When, y: r['Average heart rate'], type: r.Type || ''})).sort((a, b) => a.day.localeCompare(b.day)),
      runs: rows.filter((r) => r.Kind === 'workout' && /RUN/i.test(r.Type || '')).map((r) => ({when: r.When, miles: r['Distance (mi)'], minutes: r.Minutes,
        pace: r['Pace (min/mi)'], heart: r['Average heart rate']})).sort((a, b) => b.when.localeCompare(a.when)),
    };
  }

  /* Our own 0 to 100 estimate for a morning, not Whoop's: heart rate variability (half) and resting heart rate (a quarter), each against
     the 30 days before it, and sleep out of 8 hours (a quarter). 50 is a usual morning for the heart parts. It needs 7 earlier mornings. */
  function recovery(hrv, rhr, sleep) {
    const against = (pts, p, good) => {
      const old = pts.filter((q) => q.day < p.day && q.day >= shift(p.day, -30)).map((q) => q.y); if (old.length < 7) return null;
      const m = mean(old), sd = Math.max(Math.sqrt(mean(old.map((y) => (y - m) ** 2))), m * .03);
      return Math.max(0, Math.min(100, 50 + good * 25 * (p.y - m) / sd));
    };
    return hrv.map((p) => {
      const r = rhr.find((q) => q.day === p.day), s = sleep.find((q) => q.day === p.day), a = against(hrv, p, 1), b = r ? against(rhr, r, -1) : null;
      if (a == null || b == null || !s) return null;
      return {day: p.day, y: Math.round(a * .5 + b * .25 + Math.min(1, s.y / 8) * 25)};
    }).filter(Boolean);
  }

  /* Everything from Hevy. Warm-up sets never count. */
  /* How two sessions of one lift compare, counting every set. Sets are paired strongest with strongest, second with second, and so on, and the change is
     the average over the pairs. Sets that only one session has are left out, so doing more sets is not strength. A pair weighs pounds and reps together:
     weight x (1 + reps / 30), so a rep is worth about as much as 2.5% more weight. */
  const worth = (s) => (s.lb || 1) * (1 + s.reps / 30);
  function versus(now, old) {
    const n = Math.min(now.length, old.length), pairs = now.slice(0, n).map((s, i) => [s, old[i]]);
    return {move: Math.exp(mean(pairs.map(([a, b]) => Math.log(worth(a) / worth(b))))) - 1, lb: mean(pairs.map(([a, b]) => a.lb - b.lb)),
      reps: pairs.reduce((sum, [a, b]) => sum + a.reps - b.reps, 0), sets: now.length - old.length};
  }

  function lifting(workouts, today) {
    const seen = new Set();
    const list = workouts.filter((w) => !seen.has(w.id) && seen.add(w.id)).map((w) => {
      const sets = w.exercises.flatMap((e) => e.sets.filter((s) => s.type !== 'warmup').map((s) => ({exercise: e.title, lb: (s.weight_kg || 0) * LB, reps: s.reps || 0})));
      return {id: w.id, title: w.title, when: w.start_time, day: dayOf(w.start_time), minutes: w.end_time ? Math.round((new Date(w.end_time) - new Date(w.start_time)) / 6e4) : null, sets};
    }).sort((a, b) => a.when.localeCompare(b.when));

    const setsBetween = (from, to) => list.filter((w) => w.day >= from && w.day <= to).reduce((n, w) => n + w.sets.length, 0);
    const first = list.length ? list[0].day : today;
    const past = [1, 2, 3, 4].map((k) => [shift(today, -7 * k - 6), shift(today, -7 * k)]).filter(([from]) => from >= first).map(([a, b]) => setsBetween(a, b));

    const groups = new Map();
    list.forEach((w) => w.sets.forEach((s) => { if (s.reps > 0) { if (!groups.has(s.exercise)) groups.set(s.exercise, []); groups.get(s.exercise).push({...s, id: w.id, day: w.day}); } }));
    const lifts = [...groups].map(([name, sets]) => {
      const weighted = sets.filter((s) => s.lb > 0).length > sets.length / 2;
      const done = new Map();
      sets.forEach((s) => { if (weighted && !(s.lb > 0)) return; if (!done.has(s.id)) done.set(s.id, {day: s.day, sets: []}); done.get(s.id).sets.push({lb: weighted ? s.lb : 0, reps: s.reps}); });
      const points = [...done.values()], real = [];
      points.forEach((p, i) => {
        p.ranked = [...p.sets].sort((a, b) => worth(b) - worth(a));
        /* A session far below the lift's best of the last 90 days was a light day, not lost strength, so trends leave it out. */
        p.light = worth(p.ranked[0]) < .6 * Math.max(...points.slice(0, i + 1).filter((q) => q.day > shift(p.day, -90)).map((q) => worth(q.ranked[0])));
        /* The lift's level: 100 is the first session. Each one is measured against the 4 before it, so one odd day doesn't shift the rest. */
        const before = real.slice(-4); p.vs = before.length && !p.light ? versus(p.ranked, before[before.length - 1].ranked) : null; p.y = before.length ? middle(before.map((q) => q.y * (1 + versus(p.ranked, q.ranked).move))) : p.light ? null : 100;
        if (!p.light) real.push(p);
      });
      /* The last 2 weeks against the 2 weeks before: every session of one against every session of the other. The middle result counts, so one odd day changes little. */
      const recent = real.filter((p) => p.day > shift(today, -14)), prior = real.filter((p) => p.day <= shift(today, -14) && p.day > shift(today, -28));
      const move = recent.length && prior.length ? middle(recent.flatMap((p) => prior.map((q) => versus(p.ranked, q.ranked).move))) : null;
      const top = points.reduce((a, b) => worth(b.ranked[0]) >= worth(a.ranked[0]) ? b : a, points[0]), last = real[real.length - 1];
      return {name, unit: weighted ? 'lb' : 'reps', points, real, move, top: {...top.ranked[0], day: top.day}, since: real.length > 1 ? last.y / 100 - 1 : null, trend: trendOf(move), muscles: musclesOf(name), weight: Math.min(recent.length, prior.length),
        active: points[points.length - 1].day >= shift(today, -14)};
    }).filter((l) => l.points.length >= 3).sort((a, b) => b.active - a.active || b.points.length - a.points.length || a.name.localeCompare(b.name));

    /* One line for a group of lifts: 100 is the first week, and each week moves it by how the level of each lift compares with the last week it was done.
       A lift that comes or goes never moves the line by itself. */
    const line = (some) => {
      const last = new Map(), out = []; let level = 0;
      const start = some.map((l) => l.real[0].day).sort()[0]; if (!start) return out;
      for (let m = monday(start); m <= today; m = shift(m, 7)) {
        let sum = 0, any = false;
        const inPlay = some.filter((l) => l.real.some((p) => p.day < shift(m, 7) && p.day >= shift(m, -21))).length;
        some.forEach((l) => { const mine = l.real.filter((p) => p.day >= m && p.day < shift(m, 7)); if (!mine.length) return;
          const y = mean(mine.map((p) => p.y)); if (last.has(l)) sum += Math.log(y / last.get(l)); last.set(l, y); any = true; });
        if (any) { level += sum / inPlay; out.push({day: m, y: 100 * Math.exp(level)}); }
      }
      return out;
    };
    /* A lift with more sessions on both sides counts for more */
    const together = (some) => { const fit = some.filter((l) => l.move != null), n = fit.reduce((s, l) => s + l.weight, 0); return n ? fit.reduce((s, l) => s + l.move * l.weight, 0) / n : null; };
    const muscles = [...new Set(lifts.flatMap((l) => l.muscles))].map((name) => {
      const mine = lifts.filter((l) => l.muscles.includes(name)), move = together(mine);
      const sets = list.filter((w) => w.day > shift(today, -28)).reduce((n, w) => n + w.sets.filter((s) => musclesOf(s.exercise).includes(name)).length, 0) / 4;
      return {name, lifts: [...mine].sort((a, b) => b.points[b.points.length - 1].day.localeCompare(a.points[a.points.length - 1].day)), move, trend: trendOf(move), line: line(mine), sets, last: mine.map((l) => l.points[l.points.length - 1].day).sort().pop()};
    }).sort((a, b) => (b.move ?? -9) - (a.move ?? -9));
    const count = (t) => muscles.filter((m) => m.trend === t).length;

    const thisWeek = monday(today);
    const weeks = [];
    for (let m = thisWeek; m >= shift(first, -6); m = shift(m, -7)) {
      const mine = list.filter((w) => w.day >= m && w.day < shift(m, 7));
      weeks.unshift({day: m, y: mine.length, sets: mine.reduce((n, w) => n + w.sets.length, 0), minutes: mine.reduce((n, w) => n + (w.minutes || 0), 0)});
    }
    return {
      list, lifts, weeks, sets7: setsBetween(shift(today, -6), today), setsUsual: mean(past),
      muscles, up: count('up'), flat: count('flat'), down: count('down'), move: together(lifts), line: line(lifts),
    };
  }

  return {table, workouts, health, lifting, dayOf, at, shift, mean, one, monday, musclesOf, recovery, DAY};
})();
if (typeof module !== 'undefined') module.exports = Model;
