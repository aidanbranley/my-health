/* The iPhone version's stand-in for the Mac side. It asks the Sheet's own script for the data, with a private key that only this phone has,
   and keeps the last download on the phone so the app opens straight away.
   The link from the Sheet ends in #key=<script address>.<key>. That part is never sent to the website's host. */
{
const KEEP = 'my-health-data', LINK = 'my-health-link', LINK_FORM = /#key=([\w-]{20,})\.([\w-]{40,})/;
const load = (name) => { try { return JSON.parse(localStorage.getItem(name)); } catch (e) { return null; } };
const save = (name, value) => { try { localStorage.setItem(name, JSON.stringify(value)); } catch (e) { /* no room or not allowed: it asks again next time */ } };
const read = (text) => { const m = LINK_FORM.exec(text || ''); return m && {script: m[1], key: m[2]}; };
let link = read(location.hash) || load(LINK), held = load(KEEP);
if (link) save(LINK, link);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

async function ask(to) {
  let answer;
  try {
    /* Plain text, so the browser sends it without asking the script for permission first, which Apps Script can't answer */
    const r = await fetch(`https://script.google.com/macros/s/${to.script}/exec`, {method: 'POST', body: JSON.stringify({key: to.key}), headers: {'Content-Type': 'text/plain;charset=utf-8'}, signal: AbortSignal.timeout(45000)});
    answer = await r.json();
  } catch (e) { throw new Error(navigator.onLine === false ? 'You’re offline, so this is your last saved data.' : 'Your Sheet didn’t answer just now, so this is your last saved data.'); }
  if (answer.error === 'key') throw new Error('signed-out');
  if (!answer.feed) throw new Error('Your Sheet had a problem just now, so this is your last saved data.');
  return {saved: Date.now() / 1000, feed: JSON.stringify({values: answer.feed}), lifts: answer.lifts && JSON.stringify({values: answer.lifts})};
}

window.phone = async ({action, id}) => {
  if (action === 'start') return {signedIn: !!link, ...held};
  if (action === 'signIn') {
    const typed = read(id); if (!typed) throw new Error('That isn’t the whole link. Copy it again from the Sheet.');
    try { held = await ask(typed); } catch (e) { throw e.message === 'signed-out' ? new Error('That link was replaced by a newer one. Make a new one in the Sheet.') : new Error('Your Sheet didn’t answer. Try again in a minute.'); }
    link = typed; save(LINK, link); save(KEEP, held); return null;
  }
  if (action !== 'refresh') return null;
  held = await ask(link); save(KEEP, held);
  return held;
};

/* What the iPhone widget's app, Scriptable, needs: a short starter with this phone's key. It keeps the last good copy of the widget's code, so it also works offline. */
window.phone.widgetCode = () => `// My Health widget. Private: the key below can read your data. Don't share this.
const link = ${JSON.stringify(link)}, home = ${JSON.stringify(location.origin + location.pathname.replace(/[^/]*$/, ''))};
const fm = FileManager.local(), folder = fm.joinPath(fm.documentsDirectory(), 'my-health');
if (!fm.fileExists(folder)) fm.createDirectory(folder);
async function part(name) {
  const file = fm.joinPath(folder, name);
  try {
    const ask = new Request(home + name); ask.timeoutInterval = 15;
    const code = await ask.loadString();
    if (ask.response.statusCode === 200 && code.includes('module.exports')) fm.writeString(file, code);
  } catch (e) { if (!fm.fileExists(file)) throw e; }
  const module = {exports: null};
  new Function('module', fm.readString(file))(module);
  return module.exports;
}
const Model = await part('model.js'), show = await part('widget.js');
await show(link, Model, folder);
Script.complete();
`;

/* No pinch zoom. iPhones can ignore the page's own setting for it. */
document.addEventListener('gesturestart', (e) => e.preventDefault());

/* A new version of the app: look each time it is opened or comes back, and load it straight away. Tries each version once, so it can't loop. */
const versionOf = (page) => (/<meta name="version" content="(\w+)">/.exec(page) || [])[1];
const mine = versionOf(document.head.innerHTML);
async function renew() {
  if (document.hidden || !mine || document.activeElement?.tagName === 'INPUT') return;
  try {
    const r = await fetch(location.pathname, {cache: 'reload', signal: AbortSignal.timeout(8000)}), newest = r.ok && versionOf(await r.text());
    if (!newest || newest === mine || sessionStorage.getItem('my-health-tried') === newest) return;
    sessionStorage.setItem('my-health-tried', newest); location.reload();
  } catch (e) { /* offline: stay on this one */ }
}
renew(); document.addEventListener('visibilitychange', renew);

/* In Safari rather than on the home screen: say how to add it */
const added = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
if (!added && link && /iPhone|iPad/.test(navigator.userAgent)) document.addEventListener('DOMContentLoaded', () => {
  const note = document.createElement('p'); note.className = 'fault'; note.textContent = 'To get the app: tap Share, then Add to Home Screen.';
  document.querySelector('main').prepend(note);
});
}
