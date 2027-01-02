// Rechnen mit Tagen. Ein Tag ist immer ein lokales Datum als Text, z. B. "2027-06-18".
const pad = n => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const dateKey = d => key(d.getFullYear(), d.getMonth(), d.getDate());
const today = () => dateKey(new Date());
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
if (typeof module !== 'undefined') module.exports = { weekly, weeks, freeDays, saved, causes, minutes, monthMinutes, timeStats, hm, scale, state, monthDays, yearStats, streaks, lastRelapse, shift, firstDay };
