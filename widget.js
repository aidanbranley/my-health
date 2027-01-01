/* The iPhone widget. It runs in the free Scriptable app, which can put a script's drawing on the home and lock screens.
   Scriptable holds only the short starter that My Health copies (phone/bridge.js, widgetCode). The starter gets this file and model.js from the app's own
   website, so changes here reach the widget by themselves. Like the app, it asks the Sheet's script for the data with the phone's private key. */
module.exports = async (link, Model, folder) => {
  const fm = FileManager.local(), saved = fm.joinPath(folder, 'summary.json');
  const hex = (v, a = 1) => new Color('#' + v, a), white = hex('ffffff'), soft = hex('a3b0b8'), blue = hex('3f97ee');
  const TREND = {up: hex('3fdc93'), flat: hex('93a1aa'), down: hex('ffb236')};
  const signed = (v) => { const n = Math.round(v); return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n); };
  const narrow = (size) => new Font('AvenirNextCondensed-Bold', size);

  async function numbers() {
    let old = null;
    try { old = JSON.parse(fm.readString(saved)); } catch (e) { /* the first time */ }
    const today = Model.dayOf(new Date());
    if (old && old.v === 4 && old.day === today && config.runsInWidget && Date.now() - old.at < 10 * 60000) return old.summary; // several widgets share one download
    try {
      const ask = new Request(`https://script.google.com/macros/s/${link.script}/exec`);
      ask.method = 'POST'; ask.timeoutInterval = 25; ask.headers = {'Content-Type': 'text/plain;charset=utf-8'}; ask.body = JSON.stringify({key: link.key});
      const answer = await ask.loadJSON();
      if (answer.error === 'key') return {again: true};
      if (!answer.feed) throw new Error('No data');
      const health = Model.health(Model.table(answer.feed), today), gym = answer.lifts ? Model.lifting(Model.workouts(answer.lifts), today) : null;
      const summary = Model.summary(health, gym, today);
      fm.writeString(saved, JSON.stringify({v: 4, at: Date.now(), day: today, summary}));
      return summary;
    } catch (e) { return old && old.day === today ? old.summary : old && old.summary.scale ? {old: true, scale: old.summary.scale} : null; } // offline: today's last numbers stay, an earlier day's don't
  }

  /* A circle like the app's: parts from 0 to 1 long, one after the other, and a white mark at the usual amount */
  function ring(size, value, unit, parts, mark) {
    const d = new DrawContext(), line = size * .085, r = (size - line) / 2; d.size = new Size(size, size); d.opaque = false; d.respectScreenScale = true;
    const arc = (from, to, color) => { const p = new Path(), steps = Math.max(2, Math.ceil((to - from) * 120)), spot = (t) => new Point(size / 2 + r * Math.sin(t * 2 * Math.PI), size / 2 - r * Math.cos(t * 2 * Math.PI));
      p.move(spot(from)); for (let i = 1; i <= steps; i++) p.addLine(spot(from + (to - from) * i / steps)); d.addPath(p); d.setStrokeColor(color); d.setLineWidth(line); d.strokePath(); };
    arc(0, 1, hex('ffffff', .12));
    let at = 0; const gap = parts.length > 1 ? .008 : 0;
    parts.forEach(([long, color]) => { const from = at + gap, to = Math.min(1, at + long) - gap; if (to > from) arc(from, to, color); at += long; });
    if (mark) arc(mark - .005, mark + .005, white);
    d.setTextAlignedCenter(); d.setTextColor(value == null ? soft : white);
    if (value == null) { const s = Math.max(9, size * .11); d.setFont(Font.mediumSystemFont(s)); d.drawTextInRect('No data\nyet', new Rect(size * .1, size / 2 - s * 1.25, size * .8, s * 3)); }
    else { const s = size * (String(value + unit).length > 5 ? .23 : String(value + unit).length > 4 ? .27 : .32); d.setFont(narrow(s)); d.drawTextInRect(value + unit, new Rect(line, size / 2 - s * .7, size - 2 * line, s * 1.5)); }
    return d.getImage();
  }
  const slept = (s) => { const [hours, minutes] = s.sleep.split(':').map(Number); return Model.spell(hours * 60 + minutes); }; // 8h 3m
  const RINGS = {
    hrv: (s) => ['HRV', s.hrv == null ? null : String(Math.round(s.hrv)), ' ms', s.hrv == null ? [] : [[1, blue]]],
    strength: (s) => { const all = Math.max(1, s.up + s.flat + s.down); return ['Strength', s.strength == null ? null : signed(s.strength), '%', ['up', 'flat', 'down'].filter((t) => s[t]).map((t) => [s[t] / all, TREND[t]])]; },
    sleep: (s) => { const [hours, minutes] = s.sleep.split(':').map(Number); return ['Sleep', slept(s), '', [[Math.min(1, (hours + minutes / 60) / 8), hex('86abc5')]]]; },
    sets: (s) => ['Weekly sets', s.sets == null ? null : String(s.sets), '', s.sets && s.usual ? [[Math.min(1, s.sets / s.usual / 1.5), blue]] : [], s.usual ? 1 / 1.5 : null],
  };
  function put(stack, kind, s, size) {
    const [name, value, unit, parts, mark] = RINGS[kind](s), box = stack.addStack(); box.layoutVertically();
    const line = (add) => { const row = box.addStack(); row.size = new Size(size, 0); row.addSpacer(); add(row); row.addSpacer(); };
    line((row) => { const image = row.addImage(ring(size, value, unit, parts, mark)); image.imageSize = new Size(size, size); });
    box.addSpacer(7);
    line((row) => { const t = row.addText(name.toUpperCase()); t.font = Font.boldSystemFont(10); t.textColor = white; t.lineLimit = 1; t.minimumScaleFactor = .7; });
  }
  function rings(w, s, wide) {
    const row = w.addStack(), size = Math.min(100, Math.floor((wide - 28) / 3));
    put(row, 'hrv', s, size); row.addSpacer(); put(row, 'strength', s, size); row.addSpacer(); put(row, s.sleep ? 'sleep' : 'sets', s, size);
  }
  const clock = (m) => { m = (m % 1440 + 1440) % 1440; return (Math.floor(m / 60) % 12 || 12) + ':' + String(Math.round(m % 60)).padStart(2, '0') + (m < 720 ? ' AM' : ' PM'); };
  const say = (row, text, font, color) => { const t = row.addText(text); t.font = font; t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = .75; };
  const NIGHT = [['A', 'Awake', hex('f29db9')], ['R', 'REM', hex('c4e8fb')], ['L', 'Light', hex('7f9fe6')], ['D', 'Deep', hex('a67de6')]];
  const canvas = (wide, high) => { const d = new DrawContext(); d.size = new Size(wide, high); d.opaque = false; d.respectScreenScale = true; return d; };
  const block = (d, x, y, wide, high, r, color) => { const p = new Path(); p.addRoundedRect(new Rect(x, y, wide, high), r, r); d.addPath(p); d.setFillColor(color); d.fillPath(); };
  const show = (stack, d, wide, high) => { const i = stack.addImage(d.getImage()); i.imageSize = new Size(wide, high); };

  /* The wide widget: last night drawn out on the left, recovery and strength on the right */
  function plain(w, s, screen) {
    const all = Math.min(screen, 440) * .86 - 30, right = Math.floor(all * .345), left = Math.floor(all - right - 20), tall = screen < 390 ? 15 : screen < 420 ? 17 : 19, row = w.addStack(), n = s.night;
    const line = (box, wide, high) => { const r = box.addStack(); r.size = new Size(wide, high); r.centerAlignContent(); return r; };
    const a = row.addStack(); a.layoutVertically();
    const head = line(a, left, 12); say(head, 'SLEEP', Font.boldSystemFont(10), soft); head.addSpacer(); if (n) say(head, clock(n.start) + ' – ' + clock(n.start + n.minutes), Font.mediumSystemFont(10), soft);
    const big = line(a, left, 41); say(big, s.sleep ? slept(s) : 'No data yet', narrow(s.sleep ? 30 : 20), s.sleep ? white : soft); big.addSpacer();
    a.addSpacer(2);
    const chart = a.addStack(), lane = left - 37 - 45, bar = tall - 5.5, d = canvas(lane, tall * 4), top = (i) => i * tall + 2.5, x = (m) => m / n.minutes * lane;
    const side = (wide, fill) => { const col = chart.addStack(); col.layoutVertically(); NIGHT.forEach((stage) => fill(line(col, wide, tall), stage)); };
    side(37, (r, [, name]) => { say(r, name, Font.mediumSystemFont(10.5), soft); r.addSpacer(); });
    NIGHT.forEach((_, i) => block(d, 0, top(i), lane, bar, bar / 2, hex('ffffff', .07)));
    if (n) { const {blocks, joins} = Model.linked(n.stages, NIGHT.map(([k]) => k)), faint = ['f29db9', 'c4e8fb', '7f9fe6', 'a67de6'];
      joins.forEach((j) => { const px = Math.min(lane - 1, Math.max(0, x(j.at) - .5)), from = top(j.top) + bar, to = top(j.bottom), mid = (from + to) / 2; d.setFillColor(hex(faint[j.top], .5)); d.fillRect(new Rect(px, from, 1, mid - from)); d.setFillColor(hex(faint[j.bottom], .5)); d.fillRect(new Rect(px, mid, 1, to - mid)); });
      blocks.forEach((q) => { const l = x(q.from), e = l + Math.max(1.2, x(q.long)), t = top(q.lane), u = t + bar, r = Math.min((e - l) / 2, bar / 2), [tl, tr, br, bl] = q.round.map((on) => on ? r : 0), p = new Path(), at = (X, Y) => new Point(X, Y);
        p.move(at(l + tl, t)); p.addLine(at(e - tr, t)); p.addQuadCurve(at(e, t + tr), at(e, t)); p.addLine(at(e, u - br)); p.addQuadCurve(at(e - br, u), at(e, u)); p.addLine(at(l + bl, u)); p.addQuadCurve(at(l, u - bl), at(l, u)); p.addLine(at(l, t + tl)); p.addQuadCurve(at(l + tl, t), at(l, t));
        d.addPath(p); d.setFillColor(NIGHT[q.lane][2]); d.fillPath(); }); }
    show(chart, d, lane, tall * 4);
    side(45, (r, [k]) => { r.addSpacer(); say(r, n ? Model.spell(s.stages[k]) : '–', Font.boldSystemFont(11), n ? white : soft); });
    row.addSpacer(20);
    const b = row.addStack(); b.layoutVertically();
    const recovery = line(b, right, 12); say(recovery, 'RECOVERY', Font.boldSystemFont(10), soft); recovery.addSpacer();
    /* The big number is today's, the small one at its top right the average of the 30 days before */
    const pair = b.addStack(), vital = (name, now, usual) => {
      const box = pair.addStack(), wide = Math.floor(right / 2), top = box.addStack(); box.layoutVertically(); top.size = new Size(wide, 33); top.topAlignContent();
      say(top, now == null ? '–' : String(Math.round(now)), narrow(24), now == null ? soft : white);
      if (usual != null) { top.addSpacer(3); const small = top.addStack(); small.layoutVertically(); small.addSpacer(5); say(small, String(Math.round(usual)), Font.semiboldSystemFont(8), soft); }
      top.addSpacer(); const r = line(box, wide, 12); say(r, name, Font.mediumSystemFont(10), soft); r.addSpacer();
    };
    vital('HRV', s.hrv, s.hrvUsual); vital('Resting HR', s.rested ? null : s.resting, s.restingUsual);
    b.addSpacer(screen < 390 ? 9 : 14);
    const strength = line(b, right, 12); say(strength, 'STRENGTH', Font.boldSystemFont(10), soft); strength.addSpacer();
    const sum = line(b, right, 41); say(sum, s.strength == null ? 'No data yet' : signed(s.strength) + '%', narrow(s.strength == null ? 19 : 30), s.strength == null ? soft : TREND[Math.round(s.strength) > 1 ? 'up' : Math.round(s.strength) < -1 ? 'down' : 'flat']); sum.addSpacer();
  }

  function muscle(w, m, wide) {
    const row = w.addStack(), long = wide - 84 - 44, d = new DrawContext(), half = long / 2, part = Math.min(1, Math.abs(m.move) / 20) * half; row.centerAlignContent();
    const text = (words, width, font, color, right) => { const box = row.addStack(); box.size = new Size(width, 16); box.centerAlignContent(); if (right) box.addSpacer(); const t = box.addText(words); t.font = font; t.textColor = color; t.lineLimit = 1; if (!right) box.addSpacer(); };
    text(m.name, 84, Font.semiboldSystemFont(12), white);
    d.size = new Size(long, 8); d.opaque = false; d.respectScreenScale = true;
    const track = new Path(); track.addRoundedRect(new Rect(0, 1.5, long, 5), 2.5, 2.5); d.addPath(track); d.setFillColor(hex('ffffff', .1)); d.fillPath();
    d.setFillColor(TREND[m.trend]); d.fillRect(new Rect(m.move < 0 ? half - part : half, 1.5, part, 5)); d.setFillColor(white); d.fillEllipse(new Rect(half - 3, 1, 6, 6));
    const bar = row.addImage(d.getImage()); bar.imageSize = new Size(long, 8);
    text(signed(m.move) + '%', 44, narrow(14), TREND[m.trend], true);
  }
  function figure(row, name, value, unit) {
    const box = row.addStack(); box.layoutVertically();
    const t = box.addText(name.toUpperCase()); t.font = Font.boldSystemFont(9); t.textColor = soft;
    const line = box.addStack(); line.bottomAlignContent();
    const v = line.addText(value == null ? '–' : String(value)); v.font = narrow(19); v.textColor = white;
    if (value != null) { line.addSpacer(3); const u = line.addText(unit); u.font = Font.boldSystemFont(10); u.textColor = soft; }
  }

  /* The weight widget: the same script with the word weight as its parameter. Small shows weight with body fat under it, wide gives each its own trend line. */
  const kind = String((typeof args === 'object' && args.widgetParameter) || '').trim().toLowerCase();
  function weigh(w, q, family, screen) {
    const ground = new LinearGradient(); ground.colors = [hex('2a363f'), hex('141a1e')]; ground.locations = [0, 1]; w.backgroundGradient = ground; w.setPadding(14, 14, 14, 14);
    const small = family === 'small', all = Math.floor(Math.min(screen, 440) * (small ? .385 : .855)) - 28, date = Model.at(q.at.slice(0, 10)).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'});
    const line = (box, wide, high) => { const r = box.addStack(); r.size = new Size(wide, high); r.centerAlignContent(); return r; };
    const signed1 = (v) => { const n = Math.round(v * 10) / 10; return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1); };
    const from = (side) => side.since && side.since > Model.shift(q.at.slice(0, 10), -12) ? 'since ' + Model.at(side.since).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : 'in 2 weeks';
    const trend = (box, side, wide, high, color) => {
      const d = canvas(wide, high), pts = side.points, ys = pts.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys), when = (p) => { const [h, m] = (p.day.slice(11) || '12:00').split(':').map(Number); return Model.at(p.day.slice(0, 10)).getTime() + (h * 60 + m) * 6e4; };
      if (pts.length > 1) { const a = when(pts[0]), b = when(pts[pts.length - 1]), spot = (p) => new Point(4 + (when(p) - a) / (b - a || 1) * (wide - 8), 4 + (hi > lo ? (hi - p.y) / (hi - lo) : .5) * (high - 8)), path = new Path();
        pts.forEach((p, i) => i ? path.addLine(spot(p)) : path.move(spot(p))); d.addPath(path); d.setStrokeColor(color); d.setLineWidth(2); d.strokePath();
        pts.forEach((p, i) => { const c = spot(p), r = i === pts.length - 1 ? 3.5 : 1.75; d.setFillColor(i === pts.length - 1 ? white : color); d.fillEllipse(new Rect(c.x - r, c.y - r, 2 * r, 2 * r)); }); }
      show(box, d, wide, high);
    };
    const number = (box, side, unit, wide, size) => { const r = line(box, wide, Math.ceil(size * 1.37)); say(r, side.now == null ? '–' : Model.one(side.now).toFixed(1), narrow(size), side.now == null ? soft : white); if (side.now != null) { r.addSpacer(3); say(r, unit, Font.semiboldSystemFont(size * .42), soft); } r.addSpacer(); return r; };
    const change = (box, side, unit, wide) => { const r = line(box, wide, 14); if (side.move != null) { say(r, signed1(side.move) + unit, Font.boldSystemFont(11.5), white); r.addSpacer(4); say(r, from(side), Font.mediumSystemFont(10), soft); } else say(r, 'No trend yet', Font.mediumSystemFont(10), soft); r.addSpacer(); };
    const slate = hex('86abc5'), cap = (r, text) => say(r, text, Font.boldSystemFont(10), soft);
    w.addSpacer();
    if (small) {
      const head = line(w, all, 12); cap(head, date.toUpperCase()); head.addSpacer();
      number(w, q.weight, 'lb', all, 32); change(w, q.weight, '%', all); w.addSpacer(5); trend(w, q.weight, all, 26, slate); w.addSpacer(6);
      const fat = line(w, all, 15); say(fat, 'Body fat', Font.mediumSystemFont(11), soft); fat.addSpacer(); say(fat, q.fat.now == null ? '–' : Model.one(q.fat.now).toFixed(1) + '%', Font.boldSystemFont(12), white); if (q.fat.move != null) { fat.addSpacer(4); say(fat, signed1(q.fat.move), Font.semiboldSystemFont(10), soft); }
    } else {
      const wide = Math.floor((all - 24) / 2), row = w.addStack(), part = (name, side, unit, sign, color, note) => {
        const box = row.addStack(); box.layoutVertically(); const head = line(box, wide, 12); cap(head, name); head.addSpacer(); if (note) say(head, note, Font.mediumSystemFont(10), soft);
        number(box, side, unit, wide, 30); change(box, side, sign, wide); box.addSpacer(8); trend(box, side, wide, family === 'large' ? 120 : screen < 390 ? 36 : 42, color); };
      part('WEIGHT', q.weight, 'lb', '%', slate); row.addSpacer(24); part('BODY FAT', q.fat, '%', '', hex('a67de6'), date);
    }
    w.addSpacer(); return w;
  }

  function draw(family, s) {
    const w = new ListWidget(), lock = family.startsWith('accessory'), screen = Math.min(Device.screenSize().width, Device.screenSize().height), wide = Math.min(screen, 440) * .86 - 32;
    w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
    if (s && !s.again && s.scale && kind === 'weight' && !lock) return weigh(w, s.scale, family, screen); // weigh-ins carry their own date, so a saved one is fine
    if (!s || s.again || s.old || kind === 'weight') {
      const t = w.addText(s ? 'Open My Health and copy the widget again.' : 'No data yet'); t.font = Font.mediumSystemFont(lock ? 11 : 13); t.centerAlignText();
      if (!lock) { t.textColor = soft; w.backgroundColor = hex('1b2328'); }
      return w;
    }
    const strength = s.strength == null ? '–' : signed(s.strength) + '%';
    if (family === 'accessoryInline') { w.addText('Strength ' + strength); return w; }
    if (family === 'accessoryCircular') {
      w.addAccessoryWidgetBackground = true;
      for (const [words, size] of [[s.hrv == null ? strength : String(Math.round(s.hrv)), 17], [s.hrv == null ? 'STR' : 'HRV', 9]]) { const t = w.addText(words); t.font = Font.boldSystemFont(size); t.centerAlignText(); t.lineLimit = 1; t.minimumScaleFactor = .6; }
      return w;
    }
    if (family === 'accessoryRectangular') {
      [s.hrv == null ? null : ['HRV', Math.round(s.hrv) + ' ms'], s.sleep && ['Sleep', slept(s)], ['Strength', strength], ['Weekly sets', s.sets == null ? '–' : String(s.sets)], s.weight && !s.weighed && ['Weight', Model.one(s.weight) + ' lb']].filter(Boolean).slice(0, 3).forEach(([name, value]) => {
        const row = w.addStack(), a = row.addText(name); a.font = Font.mediumSystemFont(13); row.addSpacer(); const b = row.addText(value); b.font = Font.boldSystemFont(13); });
      return w;
    }
    const ground = new LinearGradient(); ground.colors = [hex('2a363f'), hex('141a1e')]; ground.locations = [0, 1]; w.backgroundGradient = ground;
    w.setPadding(16, 16, 16, 16);
    if (family === 'small') { const row = w.addStack(), size = Math.floor(Math.min(screen, 440) * .39 - 52); row.addSpacer(); put(row, s.hrv == null ? 'strength' : 'hrv', s, size); row.addSpacer(); return w; }
    if (family === 'medium') { w.setPadding(10, 10, 10, 10); plain(w, s, screen); return w; }
    rings(w, s, wide);
    w.addSpacer(12);
    s.muscles.slice(0, screen < 390 ? 7 : 9).forEach((m) => muscle(w, m, wide));
    w.addSpacer();
    const row = w.addStack(), from = (name, day) => day ? name + ', ' + Model.at(day).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : name; // the date, if it isn't today's
    figure(row, from('Weight', s.weighed), s.weight && Model.one(s.weight), 'lb'); row.addSpacer(); figure(row, from('Body fat', s.fatDay), s.fat && Model.one(s.fat), '%'); row.addSpacer(); figure(row, from('Resting', s.rested), s.resting && Math.round(s.resting), 'bpm');
    return w;
  }

  const widget = draw(config.runsInWidget ? config.widgetFamily : 'large', await numbers());
  if (config.runsInWidget) Script.setWidget(widget); else await widget.presentLarge();
};
