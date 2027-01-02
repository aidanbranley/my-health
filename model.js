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
  const main = (...names) => Object.fromEntries(names.map((n) => [n, 1])), help = (...names) => Object.fromEntries(names.map((n) => [n, .5]));
  const MUSCLES = [
    [/calf|calves/i, main('Calves')], [/romanian|stiff|good morning/i, {...main('Hamstrings', 'Glutes'), ...help('Back')}], [/hamstring|leg curl|nordic/i, main('Hamstrings')], [/leg extension/i, main('Quads')],
    [/hip thrust|glute bridge/i, {...main('Glutes'), ...help('Hamstrings')}], [/glute|kickback \(cable|abduct/i, main('Glutes')],
    [/deadlift/i, {...main('Hamstrings', 'Glutes'), ...help('Quads', 'Back')}], [/squat|lunge|leg press|step up/i, main('Quads', 'Glutes')],
    [/bench dip/i, {...main('Triceps'), ...help('Chest', 'Shoulders')}], [/\bdips?\b|close grip bench/i, {...main('Chest', 'Triceps'), ...help('Shoulders')}], [/tricep|pushdown|skull/i, main('Triceps')],
    [/reverse fly|rear delt|face pull/i, {...main('Shoulders'), ...help('Back')}], [/shoulder press|overhead press|military|arnold/i, {...main('Shoulders'), ...help('Triceps')}], [/shoulder|lateral raise|front raise|upright/i, main('Shoulders')],
    [/crunch|plank|sit ?up|leg raise|knee raise|\bab\b|russian twist/i, main('Core')], [/\bfly|pec deck/i, main('Chest')], [/bench|chest|push ?up/i, {...main('Chest'), ...help('Triceps', 'Shoulders')}],
    [/pullover|shrug/i, main('Back')], [/pull ?up|chin ?up|row|pulldown/i, {...main('Back'), ...help('Biceps')}], [/curl/i, main('Biceps')],
  ];
  /* Which muscles a lift trains, by its name. A main muscle counts 1 and a helper counts a half, the way the largest review of set counting found fits best
     (Pelland and others, 2024). Which muscle is main and which one helps is our own reading of the usual anatomy. */
  const sharesOf = (name) => (MUSCLES.find(([words]) => words.test(name)) || [0, {}])[1];
  const musclesOf = (name) => Object.keys(sharesOf(name)).filter((m) => sharesOf(name)[m] === 1);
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

  /* The Detail column holds one line of JSON: a night's stages, a day's heart rate or a workout's. */
  const detail = (r) => { try { return r.Detail ? JSON.parse(r.Detail) : null; } catch (e) { return null; } };
  /* One night. Stages are [letter, minutes from the start, minutes long], restless moments [minutes from the start, minutes long]. */
  function night(r) {
    const d = detail(r); if (!d || !d.stages || !d.stages.some(([k]) => k === 'L')) return null; // without light sleep there were no real stages
    const total = {A: 0, R: 0, L: 0, D: 0}; d.stages.forEach(([k, , n]) => { total[k] += n; });
    const asleep = total.R + total.L + total.D, fell = d.stages.findIndex(([k]) => k !== 'A'), woke = d.stages.reduce((m, [k], i) => k === 'A' ? m : i, 0), restless = d.restless || [];
    return {day: r.When, start: d.start, minutes: d.minutes, stages: d.stages, restless, total, asleep, rest: restless.reduce((n, [, m]) => n + m, 0), share: asleep / d.minutes,
      wakes: d.stages.filter(([k], i) => k === 'A' && i > fell && i < woke).length};
  }
  /* The night as one linked chart, as in Google Health. order lists the lanes from the top. A block is square where it meets the line to the next or the last
     stage and round everywhere else: [top left, top right, bottom right, bottom left]. A join is the line where one stage turns into another. */
  function linked(stages, order) {
    const lane = ([k]) => order.indexOf(k), all = stages.filter((s) => lane(s) >= 0);
    const blocks = all.map((s, i) => { const y = lane(s), to = (q) => q ? Math.sign(lane(q) - y) : 0, before = to(all[i - 1]), after = to(all[i + 1]);
      return {k: s[0], lane: y, from: s[1], long: s[2], round: [before !== -1, after !== -1, after !== 1, before !== 1]}; });
    const joins = blocks.slice(1).map((b, i) => { const a = blocks[i], up = a.lane < b.lane ? a : b, low = up === a ? b : a; return {at: b.from, top: up.lane, bottom: low.lane, colors: [up.k, low.k]}; }).filter((j) => j.top !== j.bottom);
    return {blocks, joins};
  }
  /* 2h 1m, 4h, 30 min: no leading zeros */
  const spell = (m) => { m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + m % 60 + 'm' : ''); };
  const beats = (d) => d && d.bpm ? d.bpm.filter((n) => n != null) : [];

  /* Steps, weigh-ins, runs, sleep and vitals */
  function health(rows, today) {
    const days = rows.filter((r) => r.Kind === 'day').sort((a, b) => a.When.localeCompare(b.When));
    const pick = (col) => days.filter((r) => r[col] != null).map((r) => ({day: r.When, y: r[col]}));
    const steps = pick('Steps'), before = steps.filter((s) => s.day < today);
    const weighs = rows.filter((r) => r.Kind === 'weigh-in' && r['Weight (lb)'] != null).sort((a, b) => a.When.localeCompare(b.When));
    const body = (col) => weighs.filter((r) => r[col] != null).map((r) => ({day: r.When, y: r[col]}));
    const sleep = pick('Sleep (hours)'), rhr = pick('Resting heart rate'), hrv = pick('Heart rate variability (ms)');
    return {
      nights: rows.filter((r) => r.Kind === 'night').map(night).filter(Boolean).sort((a, b) => a.day.localeCompare(b.day)),
      hearts: rows.filter((r) => r.Kind === 'heart').map((r) => ({day: r.When, ...detail(r)})).filter((d) => beats(d).length >= 12).map((d) => ({...d, zones: d.zones && d.zones.every((z) => z != null) ? d.zones : null})).sort((a, b) => a.day.localeCompare(b.day)),
      charts: rows.filter((r) => r.Kind === 'workout' && r.Detail).map((r) => ({when: r.When, ...detail(r)})).filter((d) => beats(d).length),
      breath: pick('Breathing rate'), oxygen: pick('Blood oxygen (%)'), skin: pick('Skin temperature (C)').map((p) => ({day: p.day, y: p.y * 9 / 5 + 32})),
      steps, stepsToday: (steps.find((s) => s.day === today) || {y: 0}).y, stepsUsual: mean(before.slice(-28).map((s) => s.y)),
      weight: body('Weight (lb)'), fat: body('Body fat (%)'), lean: body('Lean mass (lb)'),
      sleep, rhr, hrv,
      active: rows.filter((r) => r.Kind === 'workout' && r['Average heart rate'] != null).map((r) => ({day: r.When, y: r['Average heart rate'], type: r.Type || ''})).sort((a, b) => a.day.localeCompare(b.day)),
      runs: rows.filter((r) => r.Kind === 'workout' && /RUN/i.test(r.Type || '')).map((r) => ({when: r.When, miles: r['Distance (mi)'], minutes: r.Minutes,
        pace: r['Pace (min/mi)'], heart: r['Average heart rate']})).sort((a, b) => b.when.localeCompare(a.when)),
    };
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

    /* How tired the muscles already were: the sets done earlier in the workout, on other lifts, that used any of the same muscles */
    list.forEach((w) => {
      w.before = {};
      w.sets.forEach((s, i) => { if (s.exercise in w.before) return; const mine = sharesOf(s.exercise);
        w.before[s.exercise] = w.sets.slice(0, i).filter((q) => q.reps > 0 && Object.keys(sharesOf(q.exercise)).some((m) => mine[m])).length; });
    });
    const alike = (p, q) => Math.abs(p.before - q.before) < 2;

    const setsBetween = (from, to) => list.filter((w) => w.day >= from && w.day <= to).reduce((n, w) => n + w.sets.length, 0);
    const first = list.length ? list[0].day : today;
    const past = [1, 2, 3, 4].map((k) => [shift(today, -7 * k - 6), shift(today, -7 * k)]).filter(([from]) => from >= first).map(([a, b]) => setsBetween(a, b));

    const groups = new Map();
    list.forEach((w) => w.sets.forEach((s) => { if (s.reps > 0) { if (!groups.has(s.exercise)) groups.set(s.exercise, []); groups.get(s.exercise).push({...s, id: w.id, day: w.day, before: w.before[s.exercise]}); } }));
    const lifts = [...groups].map(([name, sets]) => {
      const weighted = sets.filter((s) => s.lb > 0).length > sets.length / 2;
      const done = new Map();
      sets.forEach((s) => { if (weighted && !(s.lb > 0)) return; if (!done.has(s.id)) done.set(s.id, {day: s.day, before: s.before, sets: []}); done.get(s.id).sets.push({lb: weighted ? s.lb : 0, reps: s.reps}); });
      const points = [...done.values()], real = [];
      points.forEach((p, i) => {
        p.ranked = [...p.sets].sort((a, b) => worth(b) - worth(a));
        /* A session far below the lift's best of the last 90 days was a light day, not lost strength, so trends leave it out. */
        p.light = worth(p.ranked[0]) < .6 * Math.max(...points.slice(0, i + 1).filter((q) => q.day > shift(p.day, -90)).map((q) => worth(q.ranked[0])));
        /* The lift's level: 100 is the first session. Each one is measured against 4 before it, so one odd day doesn't shift the rest, and against ones done
           at a similar point in the workout where there are any. */
        const same = real.filter((q) => alike(p, q) && q.day > shift(p.day, -60)), before = (same.length ? same : real).slice(-4), prev = real[real.length - 1];
        p.vs = prev && !p.light ? {...versus(p.ranked, prev.ranked), before: prev.before, alike: alike(p, prev)} : null;
        p.y = before.length ? middle(before.map((q) => q.y * (1 + versus(p.ranked, q.ranked).move))) : p.light ? null : 100;
        if (!p.light) real.push(p);
      });
      /* The last 2 weeks against the 2 weeks before: every session of one against every session of the other. The middle result counts, so one odd day changes little.
         Sessions with about as much earlier work for the same muscles are compared, as long as that leaves 2 on each side (or all there are). Otherwise every
         session is, and the lift counts half in its muscles. */
      const recent = real.filter((p) => p.day > shift(today, -14)), prior = real.filter((p) => p.day <= shift(today, -14) && p.day > shift(today, -28));
      const all = recent.flatMap((p) => prior.map((q) => [p, q])), fair = all.filter(([p, q]) => alike(p, q)), count = (pairs, side) => new Set(pairs.map((pair) => pair[side])).size;
      const enough = [0, 1].every((side) => count(fair, side) >= Math.min(2, count(all, side))), used = enough ? fair : all;
      const move = used.length ? middle(used.map(([p, q]) => versus(p.ranked, q.ranked).move)) : null;
      const weight = Math.min(count(used, 0), count(used, 1)) * (enough ? 1 : .5);
      const top = points.reduce((a, b) => worth(b.ranked[0]) >= worth(a.ranked[0]) ? b : a, points[0]), last = real[real.length - 1];
      return {name, unit: weighted ? 'lb' : 'reps', points, real, move, top: {...top.ranked[0], day: top.day}, since: real.length > 1 ? last.y / 100 - 1 : null, trend: trendOf(move), shares: sharesOf(name), weight, reordered: !enough,
        active: points[points.length - 1].day >= shift(today, -14)};
    }).filter((l) => l.points.length >= 3).sort((a, b) => b.active - a.active || b.points.length - a.points.length || a.name.localeCompare(b.name));

    /* One line for a group of lifts (for one muscle, a lift counts by its share): 100 is the first week, and each week moves it by how the level of each lift compares with the last week it was done.
       A lift that comes or goes never moves the line by itself. */
    const line = (some, share = () => 1) => {
      const last = new Map(), out = []; let level = 0;
      const start = some.map((l) => l.real[0].day).sort()[0]; if (!start) return out;
      for (let m = monday(start); m <= today; m = shift(m, 7)) {
        let sum = 0, any = false;
        const inPlay = some.filter((l) => l.real.some((p) => p.day < shift(m, 7) && p.day >= shift(m, -21))).reduce((n, l) => n + share(l), 0);
        some.forEach((l) => { const mine = l.real.filter((p) => p.day >= m && p.day < shift(m, 7)); if (!mine.length) return;
          const y = mean(mine.map((p) => p.y)); if (last.has(l)) sum += share(l) * Math.log(y / last.get(l)); last.set(l, y); any = true; });
        if (any) { level += sum / inPlay; out.push({day: m, y: 100 * Math.exp(level)}); }
      }
      return out;
    };
    /* A lift with more sessions on both sides counts for more */
    const together = (some, share = () => 1) => { const fit = some.filter((l) => l.move != null), size = (l) => l.weight * share(l), n = fit.reduce((s, l) => s + size(l), 0); return n ? fit.reduce((s, l) => s + l.move * size(l), 0) / n : null; };
    const setsFor = (name, from, to) => list.filter((w) => w.day >= from && w.day <= to).reduce((n, w) => n + w.sets.reduce((k, s) => k + (sharesOf(s.exercise)[name] || 0), 0), 0);
    const latest = (l) => l.points[l.points.length - 1].day;
    const muscles = [...new Set(lifts.flatMap((l) => Object.keys(l.shares)))].map((name) => {
      const share = (l) => l.shares[name] || 0, mine = lifts.filter(share).sort((a, b) => share(b) - share(a) || latest(b).localeCompare(latest(a))), move = together(mine, share);
      const usual = [1, 2, 3, 4].map((k) => [shift(today, -7 * k - 6), shift(today, -7 * k)]).filter(([from]) => from >= first).map(([a, b]) => setsFor(name, a, b));
      return {name, lifts: mine, helps: new Set(mine.filter((l) => share(l) < 1)), move, trend: trendOf(move), line: line(mine, share), sets7: setsFor(name, shift(today, -6), today), setsUsual: mean(usual), last: mine.map(latest).sort().pop()};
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

  /* The scale over the last 2 weeks. The change is the average of the newest 3 weigh-ins against the average of the oldest 3 in those 2 weeks (fewer while there
     are fewer), so one odd morning doesn't decide it. Weight changes in percent. Body fat is already a percentage, so it changes in points.
     A weigh-in far from the rest (3 times their usual spread, and at least 1.5%), like one in the evening with clothes on, is left out of the change and
     the graph (unless it's the newest), and the others set the graph's range, lo to hi. The range follows how much they vary, down to 1 lb or half a point, so small changes show and noise doesn't look big. */
  function scale(H, today) {
    const weeks = (pts) => pts.filter((p) => p.day.slice(0, 10) > shift(today, -14)), last = (pts) => pts.length ? pts[pts.length - 1] : null;
    const lbs = weeks(H.weight), mid = middle(lbs.map((p) => p.y)), far = (p) => Math.abs(p.y - mid), limit = Math.max(4.45 * middle(lbs.map(far)), mid * .015), odd = new Set(lbs.length < 6 ? [] : lbs.filter((p) => far(p) > limit).map((p) => p.day));
    const side = (pts, change, least) => { const on = weeks(pts), fit = on.filter((p) => !odd.has(p.day)), ys = fit.map((p) => p.y), k = Math.min(3, fit.length >> 1), lo = Math.min(...ys), hi = Math.max(...ys), more = Math.max(0, least - (hi - lo)) / 2;
      return {now: last(pts) ? last(pts).y : null, points: on.filter((p) => !odd.has(p.day) || p === last(on)), lo: ys.length ? lo - more : null, hi: ys.length ? hi + more : null, move: k < 2 ? null : change(mean(ys.slice(-k)), mean(ys.slice(0, k)))}; };
    const at = last(H.weight); return at ? {at: at.day, weight: side(H.weight, (a, b) => (a / b - 1) * 100, 1), fat: side(H.fat, (a, b) => a - b, .5)} : null;
  }

  /* The few numbers the widgets show, on the Mac and on the iPhone */
  function summary(H, G, today) {
    const last = (pts) => pts && pts.length ? pts[pts.length - 1] : null, y = (pts) => last(pts) ? last(pts).y : null, fresh = (pts) => last(pts) && last(pts).day === today ? last(pts).y : null, // never an earlier day's as if it were today's
      from = (pts) => last(pts) && last(pts).day.slice(0, 10) !== today ? last(pts).day.slice(0, 10) : null;
    const lastNight = H && H.nights ? H.nights.find((n) => n.day === today) : null, slept = H ? fresh(H.sleep) : null, minutes = slept == null ? 0 : Math.round(slept * 60);
    const month = (pts) => pts.filter((p) => p.day >= shift(today, -30) && p.day <= today), usual = (pts) => mean(month(pts).filter((p) => p.day < today).map((p) => p.y));
    return {scale: H && H.weight ? scale(H, today) : null, night: lastNight ? {start: +lastNight.start.slice(11, 13) * 60 + +lastNight.start.slice(14, 16), minutes: lastNight.minutes, stages: lastNight.stages} : null,
      hrvUsual: H ? usual(H.hrv) : null, restingUsual: H ? usual(H.rhr) : null, // the last 30 days
      hrv: H ? fresh(H.hrv) : null, stages: lastNight ? lastNight.total : null, breath: H ? fresh(H.breath) : null, oxygen: H ? fresh(H.oxygen) : null, skin: H ? fresh(H.skin) : null, sleep: slept == null ? null : Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0'),
      strength: G && G.move != null ? G.move * 100 : null, up: G ? G.up : 0, flat: G ? G.flat : 0, down: G ? G.down : 0, sets: G ? G.sets7 : null, usual: G ? G.setsUsual : null,
      muscles: G ? G.muscles.filter((m) => m.move != null).map((m) => ({name: m.name, move: m.move * 100, trend: m.trend})) : [], weight: H ? y(H.weight) : null, fat: H ? y(H.fat) : null, resting: H ? y(H.rhr) : null,
      day: today, weighed: H ? from(H.weight) : null, fatDay: H ? from(H.fat) : null, rested: H ? from(H.rhr) : null}; // the day of a reading that isn't today's
  }

  return {scale, linked, spell, beats, table, workouts, health, summary, lifting, dayOf, at, shift, mean, one, monday, musclesOf, sharesOf, DAY};
})();
if (typeof module !== 'undefined') module.exports = Model;
