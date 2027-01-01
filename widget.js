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
    if (old && old.v === 2 && old.day === today && config.runsInWidget && Date.now() - old.at < 10 * 60000) return old.summary; // several widgets share one download
    try {
      const ask = new Request(`https://script.google.com/macros/s/${link.script}/exec`);
      ask.method = 'POST'; ask.timeoutInterval = 25; ask.headers = {'Content-Type': 'text/plain;charset=utf-8'}; ask.body = JSON.stringify({key: link.key});
      const answer = await ask.loadJSON();
      if (answer.error === 'key') return {again: true};
      if (!answer.feed) throw new Error('No data');
      const health = Model.health(Model.table(answer.feed), today), gym = answer.lifts ? Model.lifting(Model.workouts(answer.lifts), today) : null;
      const summary = Model.summary(health, gym, today);
      fm.writeString(saved, JSON.stringify({v: 2, at: Date.now(), day: today, summary}));
      return summary;
    } catch (e) { return old && old.day === today ? old.summary : null; } // offline: today's last numbers stay, an earlier day's don't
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
  const RINGS = {
    hrv: (s) => ['HRV', s.hrv == null ? null : String(Math.round(s.hrv)), ' ms', s.hrv == null ? [] : [[1, blue]]],
    strength: (s) => { const all = Math.max(1, s.up + s.flat + s.down); return ['Strength', s.strength == null ? null : signed(s.strength), '%', ['up', 'flat', 'down'].filter((t) => s[t]).map((t) => [s[t] / all, TREND[t]])]; },
    sleep: (s) => { const [hours, minutes] = s.sleep.split(':').map(Number); return ['Sleep', s.sleep, '', [[Math.min(1, (hours + minutes / 60) / 8), hex('86abc5')]]]; },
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
  /* The wide widget: three columns, each a circle with the readings behind it. Only today's: what hasn't arrived is a dash. */
  const STAGES = [['Deep', 'D', hex('9068d0')], ['REM', 'R', hex('c4e8fb')], ['Light', 'L', hex('93b5fa')], ['Awake', 'A', hex('f29db9')]];
  function column(row, [name, value, unit, parts, mark], lines, long, size, tall) {
    const box = row.addStack(); box.layoutVertically();
    const middle = (add) => { const line = box.addStack(); line.size = new Size(long, 0); line.addSpacer(); add(line); line.addSpacer(); };
    middle((line) => { const image = line.addImage(ring(size, value, unit, parts, mark)); image.imageSize = new Size(size, size); });
    box.addSpacer(3);
    middle((line) => { const t = line.addText(name.toUpperCase()); t.font = Font.boldSystemFont(9); t.textColor = white; t.lineLimit = 1; });
    box.addSpacer(3);
    lines.forEach(([words, number, color]) => {
      const line = box.addStack(); line.size = new Size(long, tall); line.centerAlignContent();
      const a = line.addText(words); a.font = Font.mediumSystemFont(tall === 13 ? 10 : long < 100 ? 10.5 : 11); a.textColor = soft; a.lineLimit = 1; a.minimumScaleFactor = .8;
      line.addSpacer();
      const b = line.addText(number == null ? '–' : number); b.font = Font.boldSystemFont(tall === 13 ? 10 : long < 100 ? 10.5 : 11); b.textColor = number == null ? soft : color || white; b.lineLimit = 1; b.minimumScaleFactor = .8;
    });
  }
  function three(w, s, screen) {
    const long = Math.floor((Math.min(screen, 440) * .86 - 28 - 32) / 3), size = screen < 390 ? 50 : screen < 420 ? 54 : 60, tall = screen < 390 ? 13 : 14, row = w.addStack(), n = s.stages, bed = n && STAGES.reduce((sum, [, k]) => sum + n[k], 0);
    const time = (m) => m < 60 ? Math.round(m) + 'm' : Math.floor(Math.round(m) / 60) + 'h ' + String(Math.round(m) % 60).padStart(2, '0') + 'm';
    const ms = s.muscles, picked = ms.length > 3 ? [ms[0], ms[1], ms[ms.length - 1]] : ms; // the two that gained most and the one that gained least
    column(row, RINGS.hrv(s), [['Resting', s.resting == null || s.rested ? null : Math.round(s.resting) + ' bpm'], ['Breathing', s.breath == null ? null : s.breath.toFixed(1)],
      ['Oxygen', s.oxygen == null ? null : Math.round(s.oxygen) + '%'], ['Skin', s.skin == null ? null : s.skin.toFixed(1) + '°F']], long, size, tall);
    row.addSpacer();
    column(row, !s.sleep ? ['Sleep', null, '', []] : n ? ['Sleep', s.sleep, '', STAGES.map(([, k, color]) => [n[k] / bed, color])] : RINGS.sleep(s), STAGES.map(([name, k, color]) => [name, n ? time(n[k]) : null, k === 'D' ? hex('b08ae8') : color]), long, size, tall);
    row.addSpacer();
    column(row, RINGS.strength(s), [...picked.map((m) => [m.name, signed(m.move) + '%', TREND[m.trend]]), ['Weekly sets', s.sets == null ? null : String(s.sets)]], long, size, tall);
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

  function draw(family, s) {
    const w = new ListWidget(), lock = family.startsWith('accessory'), screen = Math.min(Device.screenSize().width, Device.screenSize().height), wide = Math.min(screen, 440) * .86 - 32;
    w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
    if (!s || s.again) {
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
      [s.hrv == null ? null : ['HRV', Math.round(s.hrv) + ' ms'], s.sleep && ['Sleep', s.sleep], ['Strength', strength], ['Weekly sets', s.sets == null ? '–' : String(s.sets)], s.weight && !s.weighed && ['Weight', Model.one(s.weight) + ' lb']].filter(Boolean).slice(0, 3).forEach(([name, value]) => {
        const row = w.addStack(), a = row.addText(name); a.font = Font.mediumSystemFont(13); row.addSpacer(); const b = row.addText(value); b.font = Font.boldSystemFont(13); });
      return w;
    }
    const ground = new LinearGradient(); ground.colors = [hex('2a363f'), hex('141a1e')]; ground.locations = [0, 1]; w.backgroundGradient = ground;
    w.setPadding(16, 16, 16, 16);
    if (family === 'small') { const row = w.addStack(), size = Math.floor(Math.min(screen, 440) * .39 - 52); row.addSpacer(); put(row, s.hrv == null ? 'strength' : 'hrv', s, size); row.addSpacer(); return w; }
    if (family === 'medium') { w.setPadding(12, 14, 12, 14); three(w, s, screen); return w; }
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
