{
const $ = (id) => document.getElementById(id);
const {at, shift, mean, one, dayOf} = Model;
const STILL = location.search === '?still'; // a picture is being taken (Sources/Preview.swift): no animation, no download
const state = {view: 'today', day: Model.dayOf(new Date()), raw: null, days: 90, by: 'muscles', muscle: null, lift: null, health: null, gym: null, fault: null, busy: false, stored: null, signedIn: true};

/* Small builders. Text always goes in as text, never as markup. */
const h = (tag, props, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) if (v != null && v !== false) { if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
};
const s = (tag, props, ...kids) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props || {})) el.setAttribute(k, v); el.append(...kids); return el; };
const ICON = {
  lift: 'M3 9v6M6.5 6.5v11M17.5 6.5v11M21 9v6M6.5 12h11', run: 'M12 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 10.5V14l2.5 1.5M9.5 3h5', heart: 'M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20z',
  scale: 'M5 4h14a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 5 4zM8 11a4.5 4.5 0 0 1 8 0zM12 11l1.2-2', check: 'M5 12.5 10 17l9-10',
  steps: 'M8 4c2 0 3 2 3 4.500S9.800 13 8 13s-3-2-3-4.500S6 4 8 4zM6 16h4v1.500a2 2 0 0 1-4 0zM16.500 7c1.700 0 2.500 2 2.500 4s-1 4-2.500 4-2.500-2-2.500-4 .800-4 2.500-4zM14.800 18h3.500v.800a1.700 1.700 0 0 1-3.500 0z',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 1.700', up: 'M4 17 10 11l4 4 6-8M15 7h5v5', flat: 'M4 12h16', ring: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', bolt: 'M13 3 5 14h6l-1 7 8-11h-6z', pulse: 'M3 12h4l2.500-6 4 12 2.500-6h5', down: 'M4 7l6 6 4-4 6 8M15 17h5v-5', drop: 'M12 3.500s6 6.700 6 10.700a6 6 0 0 1-12 0c0-4 6-10.700 6-10.700z', moon: 'M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z', week: 'M5 6h14v14H5zM5 10h14M9 3.500V7M15 3.500V7', list: 'M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010',
};
const icon = (name, color = 'currentColor', width = 2) => s('svg', {viewBox: '0 0 24 24', fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'}, s('path', {d: ICON[name]}));
const int = (n) => Math.round(n).toLocaleString('en-US');
const short = (day) => at(day).toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
const nice = (day) => { const t = dayOf(new Date()); day = day.slice(0, 10); return day === t ? 'Today' : day === shift(t, -1) ? 'Yesterday' : at(day).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'}); };
const pace = (m) => { const x = Math.round(m * 60); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
const hours = (v) => { const m = Math.round(v * 60); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };
const inRange = (pts) => state.days ? pts.filter((p) => p.day.slice(0, 10) >= shift(state.day, -state.days)) : pts;

/* Drawings */
/* A ring. part fills it; mark puts a white tick at the usual amount, with a lighter band around it. */
function ring({name, value, unit, part, mark, color, go, slices}) {
  const R = 90, C = 2 * Math.PI * R, W = 15, none = value == null, clamp = (v) => Math.max(0, Math.min(1, v));
  const circle = (o) => s('circle', {cx: 100, cy: 100, r: R, fill: 'none', 'stroke-width': W, ...o});
  const slice = (from, to, stroke) => circle({stroke, 'stroke-dasharray': `${C * (to - from)} ${C}`, transform: `rotate(${from * 360 - 90} 100 100)`});
  const arc = circle({class: 'arc', stroke: color, 'stroke-dasharray': C, 'stroke-dashoffset': C, transform: 'rotate(-90 100 100)'});
  const fill = () => arc.setAttribute('stroke-dashoffset', C * (1 - clamp(part || 0)));
  if (none || !(part > 0)) arc.style.display = 'none';
  if (STILL) { arc.style.transition = 'none'; fill(); } else requestAnimationFrame(fill);
  const svg = s('svg', {viewBox: '0 0 200 200', 'aria-hidden': 'true'}, circle({stroke: '#ffffff1c'}));
  if (mark) svg.append(slice(clamp(mark * .85), clamp(mark * 1.15), '#ffffff38'));
  svg.append(arc);
  if (slices) { const total = slices.reduce((n, [k]) => n + k, 0); let from = 0; slices.forEach(([k, c]) => { if (k) svg.append(slice(from + (k < total ? .006 : 0), from + k / total - (k < total ? .006 : 0), c)); from += k / total; }); }
  if (mark) svg.append(slice(mark - .004, mark + .004, '#fff'));
  return h(go ? 'button' : 'div', {type: go && 'button', class: 'ring', onclick: go && (() => open(go))},
    h('span', {class: 'dial'}, svg, h('span', {class: none ? 'num wait' : 'num'}, h('span', null, none ? 'No data yet' : value, unit && !none ? h('small', null, unit) : null)), go ? null : h('span', {class: 'cap'}, name)), go ? h('span', {class: 'cap'}, name, h('span', {class: 'more', 'aria-hidden': 'true'}, '›')) : null);
}

function ticks(lo, hi, n) {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw * .75);
  const out = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(6));
  return out;
}

/* Too many points turn into noise, so a long period becomes one average per week, or per month past 16 weeks. Empty weeks keep their place. */
function group(pts, most, say) {
  if (pts.length <= most) return {pts, by: null};
  const first = pts[0].day.slice(0, 10), last = pts[pts.length - 1].day.slice(0, 10), monday = (d) => shift(d, -((at(d).getDay() + 6) % 7)), weekly = (at(last) - at(first)) / 6048e5 <= 16;
  const slot = weekly ? monday : (d) => d.slice(0, 7) + '-01', next = weekly ? (d) => shift(d, 7) : (d) => shift(d, 32).slice(0, 7) + '-01', out = [], sums = {};
  pts.forEach((p) => (sums[slot(p.day.slice(0, 10))] ||= []).push(p.y));
  for (let d = slot(first); d <= last; d = next(d)) { const y = sums[d] ? mean(sums[d]) : null; out.push({day: d, y, lines: y == null ? null : [say(y), weekly ? 'Average, week of ' + short(d) : 'Average, ' + at(d).toLocaleDateString('en-US', {month: 'long'})]}); }
  return {pts: out, by: weekly ? 'week' : 'month'};
}

/* pts: [{day, y, lines}], y null for a day with nothing. One even column per point, the newest one lit.
   bars for counts; otherwise a thin line with an open dot and its value at each point. usual draws a dashed average. */
const drawn = new Map();
const watch = new ResizeObserver((list) => list.forEach((e) => { const f = drawn.get(e.target); if (f) f(); }));
function chart(raw, opts) {
  const {pts, by} = group(raw, opts.bars ? 31 : 14, opts.say || opts.fmt || int), el = h('div', {class: 'chart' + (opts.short ? ' short' : '')});
  if (!pts.some((p) => p.y != null)) return h('p', {class: 'none'}, 'Nothing in this period.');
  if (raw.length === 1) return h('p', {class: 'none'}, 'One reading so far. The graph starts with the next one.');
  drawn.set(el, () => paint(el, pts, opts)); watch.observe(el);
  return by ? h('div', null, el, h('p', {class: 'soft each'}, `Each ${opts.bars ? 'bar' : 'dot'} is the average for a ${by}.`)) : el;
}
function paint(el, pts, {bars, color, fmt = int, axis = fmt, label, usual}) {
  const W = el.clientWidth, H = el.clientHeight; if (!W) return;
  const has = pts.map((p, i) => i).filter((i) => pts[i].y != null), all = has.map((i) => pts[i].y).concat(usual == null ? [] : [usual]);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (bars) { lo = 0; hi *= 1.12; } else { const pad = Math.max((hi - lo) * .22, Math.abs(hi) * .008, .4); lo = Math.max(lo >= 0 ? 0 : -Infinity, lo - pad); hi += pad; }
  if (hi <= lo) hi = lo + 1;
  const ys = ticks(lo, hi, 4), left = 12 + 7 * Math.max(...ys.map((v) => axis(v).length)), base = H - 44, topY = 8, col = (W - left) / pts.length;
  const X = (i) => left + col * (i + .5), Y = (v) => base - (base - topY) * (v - lo) / (hi - lo), end = pts.length - 1;
  const svg = s('svg', {viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label}), text = (x, y, words, o) => { const n = s('text', {x, y, 'text-anchor': 'middle', ...o}); n.textContent = words; svg.append(n); return n; };
  const lit = s('rect', {y: topY - 8, width: Math.min(col, 54), height: H - topY + 8, rx: 5, fill: '#ffffff14'}), light = (i) => lit.setAttribute('x', X(i) - Math.min(col, 54) / 2);
  light(end); svg.append(lit);
  ys.forEach((v) => { const y = Y(v); svg.append(s('line', {x1: left, x2: W, y1: y, y2: y, stroke: '#ffffff12'})); text(left - 10, y + 4, axis(v), {'text-anchor': 'end'}); });
  /* Dates under the columns, counted back from the newest so it always has one */
  const skip = Math.ceil(30 / col), week = pts.length <= 7 && end && at(pts[end].day) - at(pts[0].day) === end * 864e5;
  for (let i = end; i >= 0; i -= skip) { const d = at(pts[i].day), cls = i === end ? 'now' : ''; text(X(i), H - 23, d.toLocaleDateString('en-US', week ? {weekday: 'short'} : {month: 'short'}), {class: cls}); text(X(i), H - 7, String(d.getDate()), {class: cls}); }
  const wide = Math.max(...has.map((i) => fmt(pts[i].y).length)) * 7.2 + 3 <= col, newest = has[has.length - 1];
  let marks = [];
  if (bars) {
    const w = Math.max(2, Math.min(26, col * .5));
    marks = has.map((i) => { const y = Y(pts[i].y), m = s('rect', {x: X(i) - w / 2, y, width: w, height: Math.max(0, base - y), rx: Math.min(2, w / 4), fill: color}); svg.append(m); return m; });
    if (usual != null) svg.append(s('line', {x1: left, x2: W, y1: Y(usual), y2: Y(usual), stroke: '#fff', 'stroke-width': 1.5, 'stroke-dasharray': '4 5', opacity: .55}));
  } else {
    svg.append(s('polyline', {points: has.map((i) => X(i).toFixed(1) + ',' + Y(pts[i].y).toFixed(1)).join(' '), fill: 'none', stroke: color, 'stroke-width': 1.75, 'stroke-linejoin': 'round', opacity: .6}));
    marks = has.map((i) => { const m = s('circle', {cx: X(i), cy: Y(pts[i].y), r: 4.5, fill: '#1b2227', stroke: color, 'stroke-width': 2.25}); svg.append(m); return m; });
  }
  has.forEach((i, k) => { if (!wide && i !== newest || !pts[i].y && bars) return;
    /* A value sits above its dot on a peak and below it in a dip, clear of the line */
    const y = Y(pts[i].y), a = has[k - 1], b = has[k + 1], near = [a, b].filter((j) => j != null).map((j) => pts[j].y), below = !bars && near.length && mean(near) > pts[i].y && y + 22 < base;
    text(X(i), below ? y + 21 : y - (bars ? 6 : 11), fmt(pts[i].y), {class: 'val', style: 'fill:' + color}); });
  const tip = h('div', {class: 'tip'}), show = (e) => {
    const x = e.clientX - svg.getBoundingClientRect().left, i = has.reduce((m, j) => Math.abs(X(j) - x) < Math.abs(X(m) - x) ? j : m, has[0]), y = Y(pts[i].y);
    tip.replaceChildren(...pts[i].lines.map((words, n) => h(n ? 'span' : 'b', null, words))); light(i); marks.forEach((m, k) => m.setAttribute('opacity', has[k] === i ? 1 : .45));
    const th = tip.offsetHeight; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, X(i) - tip.offsetWidth / 2)) + 'px'; tip.style.top = (y - th - 28 < -20 ? y + 28 : y - th - 28) + 'px'; tip.style.opacity = 1;
  };
  svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', () => { tip.style.opacity = 0; light(end); marks.forEach((m) => m.setAttribute('opacity', 1)); });
  el.replaceChildren(svg, tip);
}

const range = () => h('div', {class: 'range', role: 'group', 'aria-label': 'Period'}, [[30, '1M'], [90, '3M'], [0, 'All']].map(([d, t]) =>
  h('button', {type: 'button', 'aria-pressed': String(state.days === d), onclick: () => { state.days = d; render(); }}, t)));
const stat = (name, value, unit, note) => h('div', {class: 'stat'}, h('div', {class: 'cap'}, name), h('div', {class: 'num'}, value, unit ? h('small', null, ' ' + unit) : null), note ? h('div', {class: 'soft'}, note) : null);
const board = (title, value, unit, note, body, stats, ranged = true) => h('div', {class: 'card'}, h('div', {class: 'head'}, h('h2', null, title), ranged ? range() : null),
  value == null ? null : h('div', {class: 'num big'}, value, unit ? h('small', null, unit) : null), note ? h('p', {class: 'soft'}, note) : null, body, stats ? h('div', {class: 'stats'}, stats) : null);
/* One line on what stands out: a few words, a number or two, and where to look */
const tell = (title, text, go) => h(go ? 'button' : 'div', {type: go && 'button', class: 'tell', onclick: go && (() => open(go))}, h('span', {class: 'cap'}, title), h('span', {class: 'soft'}, text), go ? h('span', {class: 'more', 'aria-hidden': 'true'}, '›') : null);

/* The latest value against the average of the 30 days before it. want: 1 when higher is better, -1 when lower is, 0 when it is neither. */
function against(pts, want = 0) {
  if (!pts.length) return null;
  const last = pts[pts.length - 1], usual = mean(pts.slice(0, -1).filter((p) => p.day >= shift(last.day, -30)).map((p) => p.y));
  const diff = usual == null ? 0 : last.y - usual, flat = Math.abs(diff) < Math.abs(usual || 0) * .01;
  return {last, usual, way: flat ? 0 : Math.sign(diff), tone: flat || !want ? '' : Math.sign(diff) === want ? 'good' : 'bad'};
}
const tri = (a) => h('span', {class: 'tri ' + (a ? a.tone : ''), 'aria-label': !a || a.usual == null ? null : a.way > 0 ? 'above usual' : a.way < 0 ? 'below usual' : 'about usual'}, !a || a.usual == null ? '' : a.way > 0 ? '▲' : a.way < 0 ? '▼' : '●');
const fact = (pic, name, value, unit, {cmp, usual, go, sub} = {}) => h(go ? 'button' : 'div', {type: go && 'button', class: 'fact', onclick: go && (() => open(go))}, icon(pic), h('span', {class: 'cap'}, name, sub ? h('span', {class: 'sub'}, sub) : null),
  h('span', {class: 'num'}, value, unit ? h('small', null, unit === '%' ? '%' : ' ' + unit) : null, usual ? h('em', null, usual) : null), cmp ? tri(cmp) : null);
const part = (title, note, ...kids) => h('div', {class: 'part'}, h('div', {class: 'title'}, h('h2', null, title), note ? h('span', {class: 'cap'}, note) : null), kids.flat());
const tone = (share) => share >= .67 ? 'var(--green)' : share >= .34 ? 'var(--amber)' : 'var(--red)';
const COLOR = {up: 'var(--mint)', flat: '#93a1aa', down: 'var(--amber)', new: '#93a1aa'};
const sign = (v, unit) => { const n = Math.abs(Math.round(v)); return (n && v > 0 ? '+' : n && v < 0 ? '−' : '') + n + (unit || ''); };
const pct = (move) => sign(move * 100, '%');
const WAIT = 'Starts once your Fitbit Air is syncing.';
const NO_LIFTS = 'Your lifts will show here once Hevy is connected. In your Sheet, choose My Health, then Connect Hevy.';
const empty = (which) => h('div', {class: 'card'}, h('p', {class: 'none'}, which === 'gym' ? NO_LIFTS : state.busy ? 'Loading.' : 'Nothing here yet.'));
/* The rings, shared by Overview and each detail screen. The training and steps rings run to 1.5 times the usual amount. */
const RINGS = {
  recovery: (H, go) => { const p = H.recovery[H.recovery.length - 1]; return ring({name: 'Recovery', value: String(p.y), unit: '%', part: p.y / 100, color: tone(p.y / 100), go}); },
  sleep: (H, go) => { const n = H.sleep[H.sleep.length - 1]; return ring({name: 'Sleep', value: hours(n.y).replace('h ', ':').replace('m', ''), part: n.y / 8, color: 'var(--slate)', go}); },
  strength: (G, go) => ring({name: 'Strength', value: G.move == null ? null : sign(G.move * 100), unit: '%', slices: [[G.up, COLOR.up], [G.flat, COLOR.flat], [G.down, COLOR.down]], go}),
  training: (G, go) => ring({name: 'Weekly sets', value: String(G.sets7), part: G.setsUsual ? G.sets7 / G.setsUsual / 1.5 : 0, mark: G.setsUsual ? 1 / 1.5 : null, color: 'var(--blue)', go}),
};
const fresh = (pts) => pts.length > 0 && pts[pts.length - 1].day >= shift(state.day, -1);
/* What to say about it, in one place */
function loadWords(G) {
  if (!G.setsUsual) return ['Finding your usual', `${G.sets7} sets in 7 days`];
  const r = G.sets7 / G.setsUsual;
  return [r > 1.15 ? 'Above your usual' : r >= .85 ? 'Right on track' : 'Lighter week', `${G.sets7} sets, usually ${int(G.setsUsual)}`];
}

/* A bar to the left (down) or right (up) of the middle. 20% fills a side, so one big jump doesn't flatten the rest. */
const swing = (x, picked, onclick) => { const m = x.move, w = m == null ? 0 : Math.min(1, Math.abs(m) / .2) * 50;
  return h('button', {type: 'button', class: 'move', 'aria-pressed': picked == null ? null : String(picked), onclick}, h('span', {class: 'cap'}, x.name),
    h('span', {class: 'track'}, m == null ? null : h('i', {style: `background:${COLOR[x.trend]};width:${w}%;${m < 0 ? 'right' : 'left'}:50%`})),
    h('span', {class: 'num', style: 'color:' + COLOR[x.trend]}, m == null ? '–' : pct(m))); };
const legend = () => h('div', {class: 'legend cap'}, h('span'), h('span', {class: 'bad'}, '▼ Down'), h('span', {class: 'good'}, 'Up ▲'), h('span'));
const SPAN = 'Last 2 weeks vs. the 2 before';
/* A strength line as % gained or lost since the first week */
const LINE = 'Gained or lost since your first week, counting the weight and reps of every set.';
const level = (line, name, opts) => { const f = (y) => sign(y, '%'); return chart(line.map((p) => ({day: p.day, y: p.y - 100, lines: [f(p.y - 100) + ' since you started', 'Week of ' + short(p.day)]})), {color: 'var(--blue)', label: name + ' strength each week', say: f, fmt: f, ...opts}); };
const openMuscle = (name) => { state.by = 'muscles'; state.muscle = name; open('strength'); };

/* Overview */
function today() {
  const H = state.health, G = state.gym, el = $('view-today');
  if (!H && !G) return el.replaceChildren(empty('health'));
  /* Always three. Recovery keeps its place from day one, and Training steps aside once there is sleep to show. */
  const rings = [H && fresh(H.recovery) ? RINGS.recovery(H, 'sleep') : ring({name: 'Recovery', value: null, go: 'sleep'}), H && fresh(H.sleep) && RINGS.sleep(H, 'sleep'), G && RINGS.strength(G, 'strength')].filter(Boolean);
  if (G && rings.length < 3) rings.push(RINGS.training(G, 'volume'));
  const rows = [], dec = (v) => String(one(v)), add = (pic, name, pts, fmt, unit, go, want, wait) => { if (!pts.length) { if (wait) rows.push(fact(pic, name, '–', '', {go, usual: wait})); return; }
    const cmp = against(pts, want); rows.push(fact(pic, name, fmt(cmp.last.y), unit, {cmp, go, usual: cmp.usual == null ? null : fmt(cmp.usual)})); };
  if (H) {
    add('bolt', 'Recovery', H.recovery, int, '%', 'sleep', 1, 'After about 8 nights'); add('moon', 'Sleep', H.sleep, hours, '', 'sleep', 1, 'Needs Fitbit Air');
    add('scale', 'Weight', H.weight, dec, 'lb', 'body', 0); add('drop', 'Body fat', H.fat, dec, '%', 'body', 0);
    add('up', 'Lean mass', H.lean, dec, 'lb', 'body', 0);
    add('heart', 'Resting heart rate', H.rhr, int, 'bpm', 'sleep', -1, 'Needs Fitbit Air'); add('pulse', 'Active heart rate', H.active, int, 'bpm', 'sleep', 0, 'No workouts yet');
  }
  const graphs = [], graph = (title, pic, go, body, note) => graphs.push(h('div', {class: 'card'}, h('button', {type: 'button', class: 'to', onclick: () => open(go)}, icon(pic), h('h2', null, title), h('span', {class: 'more', 'aria-hidden': 'true'}, '›')), body, note ? h('p', {class: 'soft each'}, note) : null));
  const seven = (pts, say) => lastWeek().map((day) => { const p = pts.find((q) => q.day === day); return {day, y: p ? p.y : null, lines: p ? [say(p.y), nice(day)] : null}; });
  if (H && H.recovery.length) graph('Recovery', 'bolt', 'sleep', chart(seven(H.recovery, (y) => y + '%'), {color: 'var(--green)', label: 'Recovery on each of the last 7 days', short: true}));
  if (H && H.sleep.length) graph('Sleep', 'moon', 'sleep', chart(seven(H.sleep, hours), {bars: true, color: 'var(--slate)', fmt: dec, axis: (v) => v + 'h', label: 'Sleep on each of the last 7 nights', short: true}));
  if (G) graph('Strength', 'up', 'strength', level(G.line.slice(-12), 'Overall', {short: true}), 'All lifts together. ' + LINE);
  if (H && H.weight.length) graph('Weight', 'scale', 'body', chart(H.weight.slice(-10).map((p) => ({...p, lines: [dec(p.y) + ' lb', nice(p.day)]})), {color: 'var(--slate)', fmt: dec, label: 'Your latest weigh-ins', short: true}), H.weight.length > 10 ? 'Your last 10 weigh-ins.' : null);
  const muscles = G ? part('Strength by muscle', SPAN, h('div', {class: 'moves plain'}, legend(), G.muscles.map((m) => swing(m, null, () => openMuscle(m.name))))) : tell('Connect your lifts', 'In your Sheet: My Health, then Connect Hevy');
  el.replaceChildren(h('div', {class: 'rings'}, rings), h('div', {class: 'two'}, muscles, part('My dashboard', 'vs. previous 30 days', rows)), h('div', {class: 'two'}, graphs), ...[getWidget()].filter(Boolean));
}

/* On the iPhone: how to get the widget, which runs in the free Scriptable app */
function getWidget() {
  if (!window.phone || !window.phone.widgetCode) return null;
  const said = h('p', {class: 'soft', role: 'status'});
  const copy = async () => { try { await navigator.clipboard.writeText(window.phone.widgetCode()); said.textContent = 'Copied. Now open Scriptable. Don’t share this code: it can read your data.'; } catch (e) { said.textContent = 'Your iPhone didn’t allow copying. Tap the button again.'; } };
  return h('details', {class: 'how', id: 'get-widget'}, h('summary', null, 'Get the iPhone widget'),
    h('ol', null, h('li', null, 'Install the free app ', h('a', {href: 'https://apps.apple.com/app/scriptable/id1405459188'}, 'Scriptable'), '.'), h('li', null, 'Come back here and tap Copy widget.'), h('li', null, 'In Scriptable, tap +, paste, then tap the play button. You should see your circles.'),
      h('li', null, 'Name the script My Health and tap Done.'), h('li', null, 'Touch and hold your home screen, add a Scriptable widget, then touch and hold it, tap Edit Widget and pick My Health.')),
    h('button', {type: 'button', class: 'main-button', onclick: copy}, 'Copy widget'), said);
}

/* A lift's latest sessions: every set, and how they changed from the time before */
const setsText = (l, p) => { const out = []; p.sets.forEach((x) => { const lb = one(x.lb), end = out[out.length - 1]; if (end && end.lb === lb) end.reps.push(x.reps); else out.push({lb, reps: [x.reps]}); });
  return out.map((g) => (g.lb ? `${g.lb} lb × ` : '') + g.reps.join(', ') + (g.lb ? '' : ' reps')).join('  ·  '); };
const FEW = 'Change from the time before, all sets counted.';
function change(p) {
  if (!p.vs) return [p.light ? 'Light day' : 'First', '', ''];
  const {move, lb, reps, sets} = p.vs, size = Math.abs(move * 100), n = (v, one, many) => (v > 0 ? '+' : '−') + Math.abs(v) + ' ' + (Math.abs(v) === 1 ? one : many);
  const parts = [one(lb) && n(one(lb), 'lb a set', 'lb a set'), reps && n(reps, 'rep', 'reps'), sets && n(sets, 'set', 'sets')].filter(Boolean).join(', ');
  /* Earlier or later in the workout than last time: say so, and don't color it as strength gained or lost */
  const order = p.vs.alike ? '' : `Done ${p.before > p.vs.before ? 'more tired' : 'fresher'}: ${p.before} earlier sets on the same muscles, ${p.vs.before} last time`;
  return [size < .05 ? 'Same' : (move > 0 ? '+' : '−') + (size < 10 ? one(size) : Math.round(size)) + '%', size < .05 || order ? '' : move > 0 ? 'good' : 'bad', parts, order];
}
const history = (l, n) => h('div', {class: 'log'}, l.points.slice(-n).reverse().map((p) => { const [text, tone, parts, order] = change(p);
  return h('div', {class: 'session'}, h('span', {class: 'soft'}, short(p.day)), h('span', null, setsText(l, p), order && h('small', {class: 'order'}, order)), h('span', {class: 'num ' + tone}, text, parts && h('small', null, parts))); }));

/* Strength: how strong, by muscle or by lift, then how much work went in */
function strength() {
  const G = state.gym, H = state.health, el = $('view-strength'); if (!G) return el.replaceChildren(empty('gym'));
  const byMuscle = state.by === 'muscles', names = (t) => G.muscles.filter((m) => m.trend === t).map((m) => m.name).join(', ');
  const lifts = [...G.lifts].sort((a, b) => (b.move ?? -9) - (a.move ?? -9)), old = el.querySelector('.moves'), top = old ? old.scrollTop : 0;
  const all = byMuscle ? G.muscles : lifts, pick = all.find((x) => x.name === (byMuscle ? state.muscle : state.lift)) || all[0];
  /* On a narrow screen the details sit below the list, so go to them */
  const redraw = () => { strength(); if (innerWidth <= 900) el.querySelector('.stick').scrollIntoView(); };
  const choose = (x) => { if (byMuscle) state.muscle = x.name; else state.lift = x.name; redraw(); }, showLift = (l) => { state.by = 'lifts'; state.lift = l.name; redraw(); };
  const list = h('div', {class: 'moves'}, all.map((x) => swing(x, x === pick, () => choose(x))));
  let detail;
  if (!pick) detail = h('div', {class: 'card'}, h('p', {class: 'none'}, 'Lifts show up here after 3 sessions.'));
  else if (byMuscle) { const last = (l) => l.points[l.points.length - 1].day, now = pick.lifts.filter((l) => last(l) >= shift(state.day, -28)), past = pick.lifts.filter((l) => !now.includes(l));
    detail = board(pick.name, pick.move == null ? '–' : pct(pick.move), '', pick.move == null ? `No lift to compare in these 4 weeks. Last trained ${nice(pick.last)}.` : SPAN,
      h('div', null, level(inRange(pick.line), pick.name, {short: true}), h('p', {class: 'soft each'}, LINE),
        now.map((l) => h('div', {class: 'lift'}, h('button', {type: 'button', class: 'to', onclick: () => showLift(l)}, h('h2', null, l.name, pick.helps.has(l) && h('small', {class: 'soft'}, 'Helper, counts half')), h('span', {class: 'num', style: 'color:' + COLOR[l.trend]}, l.move == null ? '' : pct(l.move)), h('span', {class: 'more', 'aria-hidden': 'true'}, '›')), history(l, 4))),
        past.length ? h('div', {class: 'lift'}, h('h2', {class: 'soft'}, 'Not done lately'), past.map((l) => h('button', {type: 'button', class: 'session to-lift', onclick: () => showLift(l)}, h('span', {class: 'soft'}, short(last(l))), h('span', null, l.name), h('span', {class: 'more', 'aria-hidden': 'true'}, '›')))) : null)); }
  else { const l = pick, lb = l.unit === 'lb', latest = l.points[l.points.length - 1], f = (y) => sign(y, '%');
    detail = board(l.name, l.move == null ? '–' : pct(l.move), '', l.move == null ? `Nothing to compare in these 4 weeks. Last done ${nice(latest.day)}.` : SPAN,
      h('div', null, chart(inRange(l.real).map((p) => ({day: p.day, y: p.y - 100, lines: [f(p.y - 100) + ' since you started', setsText(l, p), nice(p.day)]})), {color: 'var(--blue)', label: `${l.name} in each session`, say: f, fmt: f}),
        h('p', {class: 'soft each'}, 'Gained or lost since your first session, all sets counted.'),
        h('div', {class: 'lift'}, h('h2', null, 'Past sessions'), h('p', {class: 'soft'}, FEW), history(l, 12))),
      [stat('Best set', lb ? String(one(l.top.lb)) : String(l.top.reps), lb ? `lb × ${l.top.reps}` : 'reps', short(l.top.day)), stat('Since start', l.since == null ? '–' : pct(l.since), '', short(l.points[0].day)),
        stat('Sessions', String(l.points.length), '', 'Last on ' + short(latest.day))]); }
  const group = (pic, name, t) => fact(pic, name, String(G[t]), '', {sub: names(t)});
  const tab = (id, words) => h('button', {type: 'button', 'aria-pressed': String(state.by === id), onclick: () => { state.by = id; strength(); }}, words);
  el.replaceChildren(h('div', {class: 'hero'}, RINGS.strength(G), part('Your muscles', SPAN, group('up', 'Going up', 'up'), group('flat', 'Flat', 'flat'), group('down', 'Going down', 'down'))),
    h('div', {class: 'card'}, h('div', {class: 'head'}, h('h2', null, 'Overall strength'), range()), level(inRange(G.line), 'Overall', {short: true}), h('p', {class: 'soft each'}, LINE)),
    h('div', {class: 'two'}, h('div', {class: 'card'}, h('div', {class: 'head'}, h('div', {class: 'range', role: 'group', 'aria-label': 'Show'}, tab('muscles', 'Muscles'), tab('lifts', 'Lifts')), h('span', {class: 'soft'}, SPAN)), legend(), list,
      h('details', {class: 'how soft'}, h('summary', null, 'How the % works'), h('p', null, 'Every set counts. Each session is compared with an earlier one set by set: your strongest set with your strongest, second with second, and so on. More weight or more reps in any of them raises the %, and one extra rep is worth about as much as 2.5% more weight. Extra sets don’t raise it, since those are volume. The % compares your last 2 weeks with the 2 weeks before. A lift counts fully for its main muscles and half for its helpers: dips count for chest and triceps, pull-ups for back and half for biceps. Sessions are compared with ones done at a similar point in the workout where there are enough. If not, that lift counts half. Within 1% counts as flat. Unusually light days are left out.'))), h('div', {class: 'stick'}, detail)),
    ...volume(G, H));
  list.scrollTop = top;
}
const lastWeek = () => Array.from({length: 7}, (_, i) => shift(state.day, i - 6));

/* Set volume and workouts, the lower half of Strength */
function volume(G, H) {
  const w = inRange(G.weeks), full = G.weeks.slice(0, -1).slice(-4), last7 = G.list.filter((x) => x.day > shift(state.day, -7)), log = [], clock = (d) => new Date(d).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
  G.list.slice(-8).forEach((x) => log.push({key: x.day + ' ' + new Date(x.when).toTimeString().slice(0, 5), pic: 'lift', color: 'var(--blue)', name: x.title, value: String(x.sets.length), unit: 'sets', note: x.minutes ? x.minutes + ' min' : ''}));
  if (H) H.runs.slice(0, 8).forEach((r) => log.push({key: r.when, pic: 'run', color: '#1f9d6b', name: 'Run', value: r.miles == null ? '–' : String(one(r.miles)), unit: 'mi', note: [r.pace && pace(r.pace) + ' per mile', r.heart && int(r.heart) + ' bpm'].filter(Boolean).join(', ')}));
  return [h('div', {id: 'volume'}, board('Set volume', String(G.sets7), 'sets in 7 days', `${loadWords(G)[0]}, from ${last7.length} workout${last7.length === 1 ? '' : 's'}.` + (G.setsUsual ? ` The dashed line is your usual week, ${int(G.setsUsual)} sets.` : ''),
    chart(w.map((x) => ({day: x.day, y: x.sets, lines: [`${x.sets} sets`, `${x.y} workout${x.y === 1 ? '' : 's'}`, 'Week of ' + short(x.day)]})), {bars: true, color: 'var(--blue)', label: 'Sets in each week', usual: G.setsUsual, short: true}),
    full.length ? [stat('Workouts a week', String(one(mean(full.map((x) => x.y)))), '', 'Last 4 full weeks'), stat('Gym time a week', String(one(mean(full.map((x) => x.minutes)) / 60)), 'h', 'Last 4 full weeks'), stat('All workouts', String(G.list.length), '', 'Since ' + short(G.list[0].day))] : null)),
  part('Sets by muscle', 'Last 7 days, helpers count half', h('div', {class: 'two tight'}, [...G.muscles].sort((a, b) => b.sets7 - a.sets7).map((m) => fact('lift', m.name, String(one(m.sets7)), 'sets', {sub: m.setsUsual == null ? '' : 'Usually ' + one(m.setsUsual)})))),
  part('Latest workouts', null, h('div', {class: 'two tight'}, log.sort((a, b) => b.key.localeCompare(a.key)).slice(0, 8).map((e) =>
    h('div', {class: 'did'}, h('span', {class: 'pill num', style: 'background:' + e.color}, icon(e.pic, '#fff', 2.3), h('span', null, e.value, h('small', null, ' ' + e.unit))), h('span', {class: 'cap'}, e.name), h('span', {class: 'when'}, nice(e.key), h('br'), e.note || clock(e.key.replace(' ', 'T')))))))];
}

/* Body and sleep */
const measure = (title, pts, unit, {main, color = 'var(--slate)', fmt = (v) => String(one(v)), bars, first = 'Your next weigh-in will start this.', note} = {}) => {
  const last = pts[pts.length - 1], seen = inRange(pts), u = unit === '%' ? '%' : unit ? ' ' + unit : ''; if (!last) return board(title, null, null, null, h('p', {class: 'none'}, first), null, false);
  const diff = seen.length > 1 ? last.y - seen[0].y : null, ch = diff == null || bars ? null : one(diff);
  return board(title, fmt(last.y), unit, nice(last.day) + (ch == null ? '' : ch === 0 ? `, same as ${short(seen[0].day)}` : `, ${ch > 0 ? 'up' : 'down'} ${Math.abs(ch)}${u} since ${short(seen[0].day)}`) + (note ? '. ' + note : ''),
    chart(seen.map((p) => ({...p, lines: [fmt(p.y) + u, nice(p.day)]})), {color, bars, label: title, short: !main, say: (y) => fmt(y) + u, fmt: bars ? (v) => String(one(v)) : fmt, axis: bars ? (v) => v + 'h' : (v) => String(one(v))}), null, true); };
function bodyView() {
  const H = state.health, el = $('view-body'); if (!H) return el.replaceChildren(empty('health'));
  el.replaceChildren(measure('Weight', H.weight, 'lb', {main: true}), h('div', {class: 'two'}, measure('Body fat', H.fat, '%'), measure('Lean mass', H.lean, 'lb')));
}
/* Recovery and sleep, both from the Fitbit Air */
function sleep() {
  const H = state.health, el = $('view-sleep'); if (!H) return el.replaceChildren(empty('health'));
  const beats = [measure('Resting heart rate', H.rhr, 'bpm', {fmt: int, color: 'var(--red)', first: WAIT}), measure('Active heart rate', H.active, 'bpm', {fmt: int, color: 'var(--amber)', first: 'Your next workout with a watch or Fitbit on will start this.', note: 'Your average during a workout.'})];
  if (!H.sleep.length && !H.hrv.length) return el.replaceChildren(h('div', {class: 'hero'}, ring({name: 'Recovery', value: null}), part('Waiting for your Fitbit Air', null,
    fact('moon', 'Sleep', '', '', {sub: 'After your first night with it on'}), fact('pulse', 'Heart rate variability', '', '', {sub: 'After your first night with it on'}), fact('bolt', 'Recovery', '', '', {sub: 'After about 8 nights, so it knows your usual'}))), h('div', {class: 'two'}, beats));
  const last = (pts) => pts[pts.length - 1], parts = [], row = (pic, name, pts, fmt, unit, want) => { const c = against(pts, want); return c && fact(pic, name, fmt(c.last.y), unit, {cmp: c, usual: c.usual == null ? '–' : fmt(c.usual)}); };
  parts.push(h('div', {class: 'hero'}, H.recovery.length ? RINGS.recovery(H) : ring({name: 'Recovery', value: null}), part(last(H.sleep.length ? H.sleep : H.hrv).day === state.day ? 'Last night' : 'Latest night', 'vs. previous 30 days',
    row('moon', 'Sleep', H.sleep, hours, '', 1), row('pulse', 'Heart rate variability', H.hrv, int, 'ms', 1), row('heart', 'Resting heart rate', H.rhr, int, 'bpm', -1),
    h('p', {class: 'soft'}, H.recovery.length ? 'Our own estimate, not Whoop’s: half heart rate variability, a quarter resting heart rate, a quarter sleep.' : 'Recovery starts after about 8 nights, once it knows your usual.'))));
  if (H.recovery.length) parts.push(measure('Recovery', H.recovery, '%', {main: true, fmt: int, color: 'var(--green)'}));
  parts.push(h('div', {class: 'two'}, measure('Sleep each night', H.sleep, '', {bars: true, fmt: hours, first: 'Nothing yet.'}), measure('Heart rate variability', H.hrv, 'ms', {fmt: int, first: 'Nothing yet.'})), h('div', {class: 'two'}, beats));
  el.replaceChildren(...parts);
}

/* Screens */
const mark = () => {
  $('sync').classList.toggle('busy', state.busy);
  $('stamp').textContent = window.phone && state.busy ? 'Updating' : state.stored ? 'Updated ' + new Date(state.stored).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}) : state.busy ? 'Loading' : 'Refresh';
};
const VIEWS = {today, sleep, strength, body: bodyView}, MOVED = {heart: 'sleep', activity: 'strength'}; // older names still used by the Mac menu
/* The Mac widget's numbers, always for today */
function forWidget() {
  const H = state.health, G = state.gym;
  if (STILL || window.phone || !state.raw || state.day !== state.raw.today || !H && !G) return;
  const summary = Model.summary(H, G, state.day);
  mac('widget', {summary: JSON.stringify(summary)}).catch(() => {});
}
function render() {
  drawn.forEach((_, el) => watch.unobserve(el)); drawn.clear();
  $('date').textContent = nice(state.day); $('later').disabled = state.day >= dayOf(new Date()); $('earlier').disabled = !state.raw || state.day <= state.raw.first;
  Object.keys(VIEWS).forEach((v) => { $('view-' + v).hidden = v !== state.view; });
  document.querySelectorAll('[data-go]').forEach((b) => { if (b.dataset.go === state.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  mark();
  $('welcome').hidden = state.signedIn; document.querySelector('.tabs').hidden = $('sync').hidden = $('days').hidden = !state.signedIn;
  $('faults').replaceChildren(...(state.fault && state.signedIn ? [h('div', {class: 'fault', role: 'status'}, h('span', null, state.fault), h('button', {type: 'button', onclick: refresh}, 'Try again'))] : []));
  if (!state.signedIn) { Object.keys(VIEWS).forEach((v) => { $('view-' + v).hidden = true; }); return; }
  VIEWS[state.view]();
  forWidget();
}
function open(view) {
  if (view === 'volume') { open('strength'); $('volume')?.scrollIntoView(); return; }
  view = MOVED[view] || view; state.view = VIEWS[view] ? view : 'today'; if (!window.phone && location.hash !== '#' + state.view) { try { history.replaceState(null, '', '#' + state.view); } catch (e) { location.hash = state.view; } } render(); scrollTo(0, 0); }
const TAB = {today: 'ring', sleep: 'bolt', strength: 'up', body: 'scale'}; // icons for the bar along the bottom of a phone
document.querySelectorAll('[data-go]').forEach((b) => { b.prepend(icon(TAB[b.dataset.go])); b.addEventListener('click', () => open(b.dataset.go)); });
addEventListener('hashchange', () => { const v = MOVED[location.hash.slice(1)] || location.hash.slice(1); if (VIEWS[v] && v !== state.view) open(v); });
if (window.phone) pullDown(); else $('sync').addEventListener('click', refresh);
/* On the iPhone, pulling down from the top updates, so the button is only the time of the last update.
   The ring fills while pulling and spins after letting go. The page never waits long for a slow Sheet: it glides back and the small ring beside the time carries on. */
function pullDown() {
  const page = document.querySelector('main'), ENOUGH = 60, REST = 48;
  const loop = () => { const box = h('span', {class: 'loop', 'aria-hidden': 'true'}); box.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" pathLength="100"/></svg>'; return box; };
  const sign = h('div', {class: 'pull'}, loop()), arc = sign.querySelector('circle');
  $('sync').replaceWith(h('div', {class: 'sync', id: 'sync', role: 'status'}, loop(), $('stamp')));
  document.querySelector('.bar').append(sign); page.classList.add('pulls');
  let from = null, pulled = 0, held = false;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const place = (y, glide) => {
    pulled = y;
    page.classList.toggle('glide', !!glide); sign.classList.toggle('glide', !!glide);
    page.style.transform = y || glide ? `translate3d(0,${y}px,0)` : ''; sign.style.transform = `translate3d(0,${y / 2}px,0)`;
    if (held) return;
    const part = Math.min(1, y / ENOUGH);
    sign.style.opacity = part; arc.style.strokeDashoffset = 100 - 78 * part; sign.classList.toggle('ready', part === 1);
  };
  const move = (e) => {
    const t = e.touches[0], down = t.clientY - from.y, across = Math.abs(t.clientX - from.x);
    if (!from.on) {
      if (down > across && scrollY <= 0 && e.cancelable) e.preventDefault(); // or the iPhone starts scrolling instead
      if (Math.max(Math.abs(down), across) < 8) return;
      if (down <= across || scrollY > 0) return stop();
      from.on = true; from.y = t.clientY; return;
    }
    if (e.cancelable) e.preventDefault();
    const far = Math.max(0, down); place(120 * (1 - Math.exp(-far / 170))); // gives less and less, like the iPhone's own
  };
  const stop = () => { removeEventListener('touchmove', move); from = null; };
  const end = async (e) => {
    if (!from) return;
    const go = e.type === 'touchend' && pulled >= ENOUGH; stop();
    if (!go) return pulled && place(0, true);
    held = true; sign.classList.add('busy'); place(REST, true);
    await Promise.all([wait(700), Promise.race([refresh(), wait(1400)])]);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); // new numbers are drawn first, so the glide doesn't stutter
    sign.style.opacity = 0; place(0, true);
    await wait(320); // out of sight before it is put back
    sign.classList.remove('busy'); held = false;
  };
  addEventListener('touchstart', (e) => {
    if (from) { stop(); if (pulled) place(0, true); }
    if (held || !state.signedIn || scrollY > 0 || e.touches.length !== 1 || e.target.closest('.tabs')) return;
    from = {x: e.touches[0].clientX, y: e.touches[0].clientY, on: false}; addEventListener('touchmove', move, {passive: false});
  }, {passive: true});
  addEventListener('touchend', end); addEventListener('touchcancel', end);
}

/* Data. The Mac side (Sources/), or phone/bridge.js on the iPhone, downloads and saves; this side asks it and draws. */
const mac = (action, more) => window.phone ? window.phone({action, ...more}) : window.webkit.messageHandlers.mac.postMessage({action, ...more});
let shown = '', last = 0;
function use(data) {
  if (!data || !data.feed) return;
  state.stored = data.saved * 1000;
  /* Nothing new and still the same day: leave the screen alone, so an open chart isn't redrawn under the pointer. */
  const today = dayOf(new Date()), key = today + data.feed + data.lifts;
  if (key === shown) return;
  const rows = Model.table(JSON.parse(data.feed).values), lifts = data.lifts ? Model.workouts(JSON.parse(data.lifts).values) : [];
  const starts = [...rows.map((r) => r.When.slice(0, 10)), ...lifts.map((w) => dayOf(w.start_time))].sort();
  if (!state.raw || state.day === state.raw.today) state.day = today; // stays on an earlier day if that is what's open
  state.raw = {rows, lifts, today, first: starts[0] || today};
  asOf();
  shown = key;
}
/* Everything as it stood on the chosen day */
function asOf() {
  const {rows, lifts} = state.raw, day = state.day, list = lifts.filter((w) => dayOf(w.start_time) <= day);
  state.health = Model.health(rows.filter((r) => r.When.slice(0, 10) <= day), day);
  state.gym = list.length ? Model.lifting(list, day) : null;
}
function go(n) { if (!state.raw) return; const day = n ? shift(state.day, n) : state.raw.today; if (day > state.raw.today || day < state.raw.first) return; state.day = day; asOf(); render(); }
$('earlier').addEventListener('click', () => go(-1)); $('later').addEventListener('click', () => go(1)); $('date').addEventListener('click', () => go(0));
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); });
addEventListener('scroll', () => document.body.classList.toggle('stuck', scrollY > 8), {passive: true});
let running = null;
function refresh() { return running || (running = update().finally(() => { running = null; })); } // a second ask joins the one under way
async function update() {
  if (!state.signedIn) return;
  state.busy = true; mark();
  const before = shown, fault = state.fault;
  try { use(await mac('refresh')); state.fault = null; last = Date.now(); }
  catch (e) { const text = String(e.message || e); if (window.phone) use(await mac('start')); if (text === 'signed-out') state.signedIn = false; else state.fault = text; }
  state.busy = false;
  if (shown !== before || state.fault !== fault || !state.signedIn) render(); else mark();
}
$('welcome').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = $('sign-in'), note = $('welcome-note');
  button.disabled = true; note.textContent = window.phone ? 'Connecting.' : 'Finish signing in in your browser. This page will carry on by itself.';
  try {
    await mac('signIn', {id: $('client-id').value.trim(), secret: $('client-secret').value.trim()});
    $('client-secret').value = ''; note.textContent = ''; state.signedIn = true; render(); refresh();
  } catch (err) { note.textContent = String(err.message || err); }
  button.disabled = false;
});
window.menu = (what) => { if (what === 'refresh') refresh(); else open(what); };
const again = () => { if (!STILL && !document.hidden && Date.now() - last > 5 * 6e4) refresh(); };
document.addEventListener('visibilitychange', again); addEventListener('focus', again); setInterval(again, 6e4);

(async () => {
  const from = MOVED[location.hash.slice(1)] || location.hash.slice(1); if (VIEWS[from]) state.view = from;
  try { const start = await mac('start'); state.signedIn = start.signedIn; use(start); } catch (e) { state.fault = String(e.message || e); }
  render();
  if (STILL) { await document.fonts.ready; document.body.dataset.ready = 'yes'; } else refresh();
})();
}
