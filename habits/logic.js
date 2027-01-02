// Rechnen mit Tagen. Ein Tag ist immer ein lokales Datum als Text, z. B. "2027-06-18".
const pad = n => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const dateKey = d => key(d.getFullYear(), d.getMonth(), d.getDate());
// In Daily endet ein Tag erst um 4 Uhr morgens.
const today = () => typeof Logic === 'undefined' ? dateKey(new Date()) : Logic.today();
const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const shift = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return dateKey(d); };
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

// h = {name, kind: 'do' | 'not' | 'time', start, label, past, n, days: {"2027-06-18": 1}}
// Bei 'time' steht am Tag die Dauer in Minuten, null heißt entfernt.
// Bei 'do' heißt 1: geschafft. Bei 'not' heißt 1: Rückfall. 0 oder fehlend: kein Eintrag.
const marked = (h, k) => (h.days || {})[k] === 1;
// Merkt sich teure Ergebnisse, solange die Einträge und die Art des Habits gleich bleiben.
const cache = new WeakMap();
function memo(h, name, make) {
  if (!h.days) return make();
  let c = cache.get(h.days);
  if (!c) cache.set(h.days, c = {});
  const k = `${name} ${h.kind} ${h.start}`;
  return k in c ? c[k] : c[k] = make();
}
const marks = h => memo(h, 'marks', () => Object.keys(h.days || {}).filter(k => marked(h, k)).sort());
// Nachgetragene Tage vor dem Anlegen zählen bei 'do' mit.
function firstDay(h) {
  const k = h.kind === 'not' ? null : marks(h)[0];
  return k && k < h.start ? k : h.start;
}
// Bei einem Wochenziel sind Tage ohne Haken Ruhetage und gelten nicht als verpasst.
const weekly = h => h.kind === 'do' && h.goal >= 1 && h.goal < 7;
// 1 gut, 0 nicht geschafft bzw. Rückfall, 2 heute noch offen, -1 Zukunft, -2 vor dem Start
function state(h, k, now = today(), first = firstDay(h)) {
  if (k > now) return -1;
  if (k < first) return -2;
  if (h.kind === 'not') return marked(h, k) ? 0 : 1;
  return marked(h, k) ? 1 : k === now ? 2 : weekly(h) ? -2 : 0;
}
function monthDays(h, y, m, now = today()) {
  const first = firstDay(h);
  return Array.from({ length: daysIn(y, m) }, (_, i) => state(h, key(y, m, i + 1), now, first));
}
const count = (a, v) => a.filter(x => x === v).length;
function yearStats(h, y, now = today()) {
  const months = Array.from({ length: 12 }, (_, m) => monthDays(h, y, m, now)), all = months.flat();
  const good = count(all, 1), bad = count(all, 0);
  return { months, good, bad, rate: good + bad ? Math.round(good / (good + bad) * 100) : 0 };
}
const num = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
// Aktuelle und längste Serie. Ein heute noch offener Tag unterbricht nicht.
function streaks(h, now = today()) {
  return memo(h, 'streaks ' + now, () => {
    const end = num(now), first = num(firstDay(h)), list = marks(h).filter(k => k <= now).map(num).filter(n => n >= first);
    let cur = 0, best = 0, prev;
    if (h.kind === 'not') {
      prev = first - 1;
      for (const n of [...list, end + 1]) { cur = n - prev - 1; best = Math.max(best, cur); prev = n; }
      return { cur: Math.max(0, cur), best };
    }
    for (const n of list) { cur = n - prev === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = n; }
    return { cur: end - prev <= 1 ? cur : 0, best };
  });
}
// Wochen (Montag bis Sonntag) mit erreichtem Ziel. Die laufende Woche unterbricht die Serie nicht.
function weeks(h, now = today()) {
  return memo(h, `weeks ${h.goal} ${now}`, () => {
    const week = n => Math.floor((n + 3) / 7), end = week(num(now)), per = new Map();
    for (const k of marks(h)) if (k <= now) { const w = week(num(k)); per.set(w, (per.get(w) || 0) + 1); }
    let cur = 0, best = 0, prev;
    for (const [w, n] of per) if (n >= h.goal) { cur = w - prev === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = w; }
    return { done: per.get(end) || 0, cur: end - prev <= 1 ? cur : 0, best };
  });
}
// Alle freien Tage seit dem Start, unabhängig vom Jahr
const freeDays = (h, now = today()) => Math.max(0, num(now) - num(h.start) + 1 - marks(h).filter(k => k >= h.start && k <= now).length);
const saved = (h, now) => h.kind === 'not' && h.cost > 0 ? freeDays(h, now) * h.cost : 0;
// Auslöser der Rückfälle, häufigste zuerst
function causes(h) {
  const n = {}, all = h.causes || {}, bad = marks(h).filter(k => k >= h.start);
  for (const k of bad) if (all[k]) n[all[k]] = (n[all[k]] || 0) + 1;
  const list = Object.entries(n).sort((a, b) => b[1] - a[1]);
  return { list, named: list.reduce((s, x) => s + x[1], 0), total: bad.length };
}
function lastRelapse(h, now = today()) {
  return marks(h).filter(k => k >= h.start && k <= now).pop();
}

// Dauer: Minuten eines Tages oder null, wenn nichts eingetragen ist
const minutes = (h, k) => { const v = (h.days || {})[k]; return typeof v === 'number' && v >= 0 ? v : null; };
const monthMinutes = (h, y, m) => Array.from({ length: daysIn(y, m) }, (_, i) => minutes(h, key(y, m, i + 1)));
function timeStats(a) {
  const v = a.filter(x => x !== null);
  return { n: v.length, avg: v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null, min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null };
}
const yearMinutes = (h, y) => Array.from({ length: 12 }, (_, m) => monthMinutes(h, y, m));
const hm = n => n === null ? '–' : `${Math.floor(n / 60)}:${pad(n % 60)}`;
// Achse mit höchstens fünf runden Stufen
function scale(max) {
  const step = [15, 30, 60, 120, 180, 240, 360].find(s => max / s <= 5) || 360, top = Math.max(1, Math.ceil(max / step)) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}
// Erkennt typische Verzicht-Habits und formuliert passend.
const PRE = [
  [/rauch|zigar|vape|nikotin/i, 'rauchfrei', 'geraucht'],
  [/alkohol|bier|wein\b/i, 'ohne Alkohol', 'Alkohol getrunken'],
  [/zucker|süß/i, 'ohne Zucker', 'Zucker gegessen'],
  [/social|insta|tiktok/i, 'ohne Social Media', 'Social Media genutzt'],
  [/fast ?food/i, 'ohne Fast Food', 'Fast Food gegessen'],
  [/nägel/i, 'ohne Nägelkauen', 'Nägel gekaut']];
const words = name => { const p = PRE.find(p => p[0].test(name)); return p ? { label: p[1], past: p[2] } : { label: name ? 'ohne ' + name : '', past: 'nachgegeben' }; };
const PARTS = { morgens: 'Morgens', mittags: 'Mittags', abends: 'Abends' };
const partNow = (h = new Date().getHours()) => h >= 4 && h < 11 ? 'morgens' : h >= 11 && h < 17 ? 'mittags' : 'abends';
// Was heute noch offen ist, die aktuelle Tageszeit zuerst, darin zum Abhaken zuerst. Ein erreichtes Wochenziel ist nicht mehr offen.
const openToday = (list, now = today(), part = partNow()) => { const ps = Object.keys(PARTS), at = h => ps.includes(h.part) ? (ps.indexOf(h.part) - ps.indexOf(part) + 3) % 3 : 3; return openList(list, now).sort((a, b) => at(a) - at(b)); };
const openList = (list, now) => [...list.filter(h => h.kind === 'do' && !marked(h, now) && !(weekly(h) && weeks(h, now).done >= h.goal)), ...list.filter(h => h.kind === 'time' && minutes(h, now) === null)];
// Ein Habit in der Woche von from bis to, für den Rückblick am Sonntag
function weekOf(h, from, to, now = today()) {
  const ks = Array.from({ length: 7 }, (_, i) => shift(from, i)), upto = to < now ? to : now, first = firstDay(h);
  return { h, days: ks.map(k => state(h, k, now, first)), run: streaks(h, upto).cur, done: ks.filter(k => marked(h, k)).length, avg: timeStats(ks.map(k => minutes(h, k))).avg };
}
// Übersetzt die früheren Habits aus Daily. Gibt es den Namen schon, kommen nur fehlende Tage dazu.
const OLDPART = { morgen: 'morgens', tag: 'mittags', abend: 'abends' };
function fromDaily(st, have, now = today()) {
  const out = {}, low = x => x.trim().slice(0, 40).toLowerCase(), same = (n, kind) => Object.entries(have).find(([, h]) => h.kind === kind && low(h.name) === low(n)); let n = Date.now();
  for (const h of st.habits.filter(h => !h.to)) {
    const days = {}, ids = st.habits.filter(x => low(x.name) === low(h.name)).map(x => x.id), plan = (h.plan || []).filter(p => p.from <= now).pop(), old = same(h.name, 'do');
    for (const k in st.days) if (ids.some(id => st.days[k].h?.[id])) days[k] = 1;
    out[old ? old[0] : h.id] = old ? { ...old[1], days: { ...days, ...old[1].days } } : { kind: 'do', name: h.name.slice(0, 40), start: h.from, n: n++, goal: plan?.d?.length || plan?.n || 7, part: OLDPART[h.group], days };
  }
  for (const q of (st.quit || []).filter(q => !q.to)) {
    if (q.from > now || same(q.name, 'not')) continue;
    const days = {}, causes = {}, w = words(q.name);
    // Auch ein geplanter Anlass unterbricht die Serie, so wie bisher in Daily.
    for (let k = q.from; k <= now; k = shift(k, 1)) { const v = q.d[k] || (k < now && q.ev.some(e => e.day === k) ? 'a' : 1); if (v !== 1) { days[k] = 1; const c = q.t?.[k] || (v === 'a' ? 'Feier' : ''); if (c) causes[k] = c; } }
    out[q.id] = { kind: 'not', name: q.name.slice(0, 40), start: q.from, n: n++, ...w, cost: (q.cost || 0) / 100, why: (q.why || '').slice(0, 140), days, causes };
  }
  return out;
}
if (typeof module !== 'undefined') module.exports = { partNow, openToday, weekOf, fromDaily, weekly, weeks, freeDays, saved, causes, minutes, monthMinutes, timeStats, hm, scale, state, monthDays, yearStats, streaks, lastRelapse, shift, firstDay };
