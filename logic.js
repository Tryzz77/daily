/* Reine Logik ohne Oberfläche, damit sie sich mit Node testen lässt. */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY_START = 4; // Ein Tag endet erst um 4 Uhr, damit späte Abende noch zählen.
  const GROUPS = ['morgen', 'tag', 'abend'], AREAS = ['challenges', 'todos', 'habits'];
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  /* Datumsrechnung kommt sehr oft vor, deshalb merken wir uns die Ergebnisse. */
  const memo = f => { const m = new Map(); return (k, n = 0) => { const id = k + n; let v = m.get(id); if (v === undefined) { if (m.size > 20000) m.clear(); m.set(id, v = f(k, n)); } return v; }; };
  const addDays = memo((k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return keyOf(d); });
  const today = (now = new Date()) => {
    const d = new Date(now);
    if (d.getHours() < DAY_START) d.setDate(d.getDate() - 1);
    return keyOf(d);
  };
  const weekday = memo(k => (parse(k).getDay() + 6) % 7); // Montag = 0
  const monday = k => addDays(k, -weekday(k));
  const isSunday = k => parse(k).getDay() === 0;
  const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  const empty = () => ({ v: 1, ready: false, habits: [], days: {}, screen: {}, sk: { cur: null, log: [], skip: {} }, big: { cur: null, log: [] }, pause: [], quit: [], bundles: [], wish: [], snooze: null, backup: null, todo: [], lists: ['Einkauf', 'Wohnung'], off: [], own: [], mySkills: [], split: null });
  const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);

  /* Pausen: Zeiträume, in denen nichts als Aussetzer zählt. to = letzter Pausentag, null = offen.
     a = Bereich, 'h' Habits oder 'c' Challenges. Ohne a gilt die Pause für beide, so wie vor Version 0.9. */
  const pauseOn = (state, k, a) => (state.pause || []).find(p => p.from <= k && (!p.to || k <= p.to) && (!a || !p.a || p.a === a)) || null;
  const splitPause = state => { state.pause = state.pause.flatMap(p => p.a ? [p] : [{ ...p, a: 'h' }, { ...p, a: 'c' }]); };
  function startPause(state, day, back, len, a) {
    if (a) splitPause(state);
    const from = addDays(day, -back), to = len ? addDays(day, len - 1) : null, mine = p => !a || p.a === a;
    state.pause = state.pause.filter(p => !mine(p) || p.from < from).map(p => mine(p) && (!p.to || p.to >= from) ? { ...p, to: addDays(from, -1) } : p);
    state.pause.push({ from, to, ...(a ? { a } : {}) });
    const b = state.big.cur; if (a !== 'h' && b && b.on && b.on >= from && (!to || b.on <= to)) { b.on = null; b.time = ''; }
  }
  /* Heute geht es weiter: Die Pause endet gestern. */
  function endPause(state, day, a) {
    if (a) splitPause(state);
    const y = addDays(day, -1);
    state.pause = state.pause.map(p => (!a || p.a === a) && p.from <= day && (!p.to || p.to >= day) ? { ...p, to: y } : p).filter(p => !p.to || p.from <= p.to);
  }

  /* To-dos: t = Text, d = Tag oder null, h = Uhrzeit, r = Wiederholung ('w', '2w', 'm'), l = Liste, done = Tag des Abhakens,
     md = Tag im Monat, base = eigentlicher Tag nach dem Verschieben, nx = das nächste To-do derselben Reihe. Offenes bleibt mit seinem alten Tag stehen und erscheint weiter unter Heute. */
  const REPEATS = ['w', '2w', 'm'];
  function todoNext(t, day) {
    let d = t.base || t.d; const md = t.md || +d.slice(8);
    do {
      if (t.r === 'm') { const [y, m] = d.split('-').map(Number), last = new Date(y, m + 1, 0, 12); last.setDate(Math.min(md, last.getDate())); d = keyOf(last); }
      else d = addDays(d, t.r === '2w' ? 14 : 7);
    } while (d <= day);
    return d;
  }
  /* Abhaken legt bei einer Wiederholung gleich das nächste an, Zurücknehmen räumt es wieder weg. */
  function todoTick(state, id, day, newId) {
    const t = state.todo.find(x => x.id === id); if (!t) return null;
    if (t.done) { t.done = null; if (t.nx) state.todo = state.todo.filter(x => x.id !== t.nx || x.done); delete t.nx; return t; }
    t.done = day;
    if (t.r && t.d) { const { nx, done, base, ...rest } = t; state.todo.push({ ...rest, id: newId, d: todoNext(t, day), done: null, ...(t.r === 'm' ? { md: t.md || +(base || t.d).slice(8) } : {}) }); t.nx = newId; }
    return t;
  }
  const todoLate = (t, day) => t.d && !t.done && t.d < day ? diff(t.d, day) : 0;
  const todoSort = (a, b) => !!a.done - !!b.done || (a.h || '99').localeCompare(b.h || '99') || (a.d || '').localeCompare(b.d || '');
  /* Was an diesem Tag in einer Ansicht steht. Erledigtes bleibt bis zum Tagesende sichtbar. */
  const todosFor = (state, day, view, list) => state.todo.filter(t => (!t.done || t.done === day) && (view === 'heute' ? t.d && t.d <= day : view === 'spaeter' ? t.d > day : list ? t.l === list : !t.d && !t.l)).sort(todoSort);

  /* Einmal beim Start: Ab diesem Tag gehört das Bild nur den Challenges. Ältere Tage im Album bleiben, wie sie waren. */
  function adopt(state, day) {
    if (!state.split) state.split = day;
    state.todo = state.todo.filter(t => !t.done || t.done >= addDays(day, -30));
    return state;
  }

  /* Bündel: kleine Habits, die zusammen erledigt werden. Liefert [{ b: Bündel | null, hs }] in der Reihenfolge der Habits. */
  function units(state, hs) {
    const out = [];
    for (const h of hs) { const b = h.b && state.bundles.find(x => x.id === h.b), u = b && out.find(x => x.b === b); if (u) u.hs.push(h); else out.push({ b: b || null, hs: [h] }); }
    return out;
  }
  /* Schiebt einen Habit im Bündel oder ein ganzes Bündel in seiner Routine eins nach oben. */
  function moveUp(state, id) {
    const all = state.habits.filter(h => !h.to), us = GROUPS.flatMap(g => units(state, all.filter(h => h.group === g)));
    const swap = (l, i) => { if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]]; };
    const i = us.findIndex(u => u.b ? u.b.id === id : u.hs[0].id === id);
    if (i >= 0) { if (i && us[i - 1].hs[0].group === us[i].hs[0].group) swap(us, i); }
    else for (const u of us) swap(u.hs, u.hs.findIndex(h => h.id === id));
    state.habits = [...state.habits.filter(h => h.to), ...us.flatMap(u => u.hs)];
  }
  /* Warteliste: Drei Habits bauen gleichzeitig auf. Ab halber Festigkeit, täglich nach etwa zwei Wochen, ist Platz für den nächsten. */
  const SLOTS = 3, RUNS = .5;
  const building = (state, day) => state.habits.filter(h => !h.to && !h.calm && strength(state, h, day) < RUNS).length;
  const nextWish = (state, day) => state.wish.length && !pauseOn(state, day, 'h') && !(state.snooze > day) && building(state, day) < SLOTS ? state.wish[0] : null;
  function startWish(state, id, day) {
    const w = state.wish.find(x => x.id === id); if (!w) return null;
    const { d, n, ...rest } = w, h = { ...rest, from: day, to: null, calm: null, check: null };
    setPlan(h, day, d, n); state.habits.push(h); state.wish = state.wish.filter(x => x !== w); return h;
  }
  /* Leere Bündel verschwinden. */
  function tidy(state) {
    state.bundles = state.bundles.filter(b => state.habits.some(h => !h.to && h.b === b.id) || state.wish.some(w => w.b === b.id));
    for (const h of [...state.habits, ...state.wish]) if (h.b && !state.bundles.some(b => b.id === h.b)) delete h.b;
  }

  /* Ablegen. q.d = { Tag: 1 frei | 'a' Anlass | 'x' Ausrutscher }, q.t = Auslöser, q.w = überstandene Lust, q.ev = geplante Anlässe.
     Jeder vergangene Tag ohne Eintrag zählt von allein als frei, ein geplanter Anlass als Anlass. Heute zählt erst, wenn der Tag vorbei ist.
     Freie Tage insgesamt werden nie zurückgesetzt. */
  function quitDay(q, k, now) {
    if (k < q.from || (q.to && k >= q.to) || k > now) return null;
    return q.d[k] || (k === now ? null : q.ev.some(e => e.day === k) ? 'a' : 1);
  }
  const quitsOn = (state, day) => (state.quit || []).filter(q => q.from <= day && (!q.to || q.to > day));
  function quitStat(q, day) {
    const month = day.slice(0, 7), s = { free: 0, slips: 0, ev: 0, month: 0, urges: 0, next: 0 };
    for (let k = q.from; k <= day; k = addDays(k, 1)) {
      const v = quitDay(q, k, day); if (v === 1) s.free++; else if (v === 'x') s.slips++; else if (v === 'a') s.ev++;
    }
    s.month = monthEvents(q, month); s.saved = s.free * (q.cost || 0);
    for (const n of Object.values(q.w)) s.urges += n;
    s.next = milestone(s.free);
    return s;
  }
  /* Wie lange schon ohne: freie Tage seit dem letzten Ausrutscher oder Anlass, last = dieser Tag oder null. */
  function quitRun(q, day) {
    const last = [...Object.keys(q.d), ...q.ev.map(e => e.day)].filter(k => ['a', 'x'].includes(quitDay(q, k, day))).sort().pop() || null, since = last ? addDays(last, 1) : q.from; let n = 0;
    for (let k = since; k <= day; k = addDays(k, 1)) if (quitDay(q, k, day) === 1) n++;
    return { n, since, last, next: milestone(n) };
  }
  const milestone = n => [3, 7, 14, 30, 60, 100, 200, 365].find(x => x > n) || (Math.floor(n / 365) + 1) * 365;
  /* Anlässe eines Monats: erlebte und noch geplante. */
  const monthEvents = (q, month) => new Set([...Object.keys(q.d).filter(k => q.d[k] === 'a'), ...q.ev.map(e => e.day).filter(k => !q.d[k])].filter(k => k.startsWith(month))).size;
  /* Der häufigste Auslöser, sobald sich ein Muster zeigt. */
  function trigger(q) {
    const n = {}; for (const [k, t] of Object.entries(q.t)) if (q.d[k] === 'x' && t !== 'Ohne Angabe') n[t] = (n[t] || 0) + 1;
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return top && top[1] > 1 ? top[0] : null;
  }

  /* Rhythmus eines Habits. plan = [{ from, d: [Wochentage] | null, n: Mal pro Woche | 0 }], ohne Eintrag täglich.
     Jede Änderung gilt ab ihrem Tag, damit alte Wochen bleiben, wie sie waren. */
  const DAILY_PLAN = { d: null, n: 0 };
  function planOn(h, k) { let r = DAILY_PLAN; for (const p of h.plan || []) if (p.from <= k) r = p; return r; }
  function setPlan(h, day, d, n) {
    const now = planOn(h, day), same = now.n === n && String(now.d) === String(d);
    if (same) return;
    h.plan = [...(h.plan || []).filter(p => p.from < day), { from: day <= h.from ? h.from : day, d, n }];
  }
  const did = (state, h, k) => state.days[k] && state.days[k].h ? state.days[k].h[h.id] : undefined;
  const countIn = (state, h, from, to) => { let n = 0; for (let k = from; k <= to; k = addDays(k, 1)) if (did(state, h, k)) n++; return n; };
  /* Wie oft der Habit in dieser Woche dran ist. Angebrochene Wochen und Pausen verlangen anteilig weniger. */
  function weekGoal(state, h, day) {
    const m = monday(day), p = planOn(h, day); let free = 0;
    for (let i = 0; i < 7; i++) { const k = addDays(m, i); if (k >= h.from && !pauseOn(state, k, 'h')) free++; }
    return Math.floor(p.n * free / 7);
  }
  /* 'muss' = heute dran, 'kann' = freiwillig, weil die Woche noch Luft hat, '' = heute frei */
  function due(state, h, k) {
    if (pauseOn(state, k, 'h')) return '';
    const p = planOn(h, k);
    if (p.d) return p.d.includes(weekday(k)) ? 'muss' : '';
    if (!p.n) return 'muss';
    const n = k > monday(k) ? countIn(state, h, monday(k), addDays(k, -1)) : 0;
    if (n >= p.n) return '';
    let left = 0; for (let x = k; x <= addDays(monday(k), 6); x = addDays(x, 1)) if (!pauseOn(state, x, 'h')) left++;
    return left <= weekGoal(state, h, k) - n ? 'muss' : 'kann';
  }
  /* Der erste Tag mit Daily. */
  function firstDay(state) {
    return [...state.habits.map(h => h.from), ...Object.keys(state.days)].filter(k => k > '2000-01-01').sort()[0] || null;
  }

  /* Alles, was jemand erlebt hat: Challenges, Erlebnisse der Woche, geschaffte Skills. */
  function lived(state, content, skills) {
    const out = [], area = Object.fromEntries([...content.DAILY, ...content.WEEKLY, ...(state.own || [])].map(c => [c.id, c.area]));
    for (const [k, d] of Object.entries(state.days)) if (d.c && d.c.done) out.push({ kind: 'c', day: k, area: area[d.c.id], ...d.c });
    for (const l of state.big.log) if (l.ok) out.push({ kind: 'b', day: l.to, area: area[l.id], ...l });
    for (const l of state.sk.log) if (l.ok) { const s = (skills || []).find(x => x.id === l.id); out.push({ kind: 's', day: l.to, area: s && s.cat === 'Körper' ? 'koerper' : 'koennen', ...l }); }
    return out.sort((x, y) => x.day < y.day ? 1 : x.day > y.day ? -1 : 0);
  }
  /* Kompass: Erlebnisse je Bereich in den vier Wochen vor diesem Tag. */
  function compass(state, content, skills, day) {
    const n = Object.fromEntries(Object.keys(content.AREAS).map(a => [a, 0])), from = addDays(day, -27);
    for (const l of lived(state, content, skills)) if (l.area && l.day >= from && l.day <= day) n[l.area]++;
    return n;
  }
  /* Stufe 1 bis 5 je Bereich, aus den Rückmeldungen. */
  function level(state, content, area, before) {
    let l = 1;
    for (const e of lived(state, content).reverse()) {
      if (e.kind !== 'c' || e.area !== area || (before && e.day >= before)) continue;
      l = Math.min(5, Math.max(1, l + ({ leicht: .75, richtig: .4, heftig: -.5 }[e.feel] || .2)));
    }
    return Math.round(l);
  }
  const draw = (items, weight, rnd) => {
    const sum = items.reduce((s, x) => s + weight(x), 0); let r = rnd() * sum;
    for (const x of items) { r -= weight(x); if (r < 0) return x; }
    return items[items.length - 1];
  };
  /* Der Zufall zieht zuerst den Bereich. Wenig Erlebtes und Wohltuendes kommt öfter dran. */
  function drawArea(state, content, skills, day, not, rnd) {
    const n = compass(state, content, skills, day), all = lived(state, content, skills), prev = all.find(l => l.day < day);
    const good = a => { const g = all.filter(l => l.area === a && l.good).slice(0, 8); return g.length ? g.reduce((s, l) => s + l.good, 0) / g.length : 2; };
    return draw(Object.keys(content.AREAS).filter(a => a !== not), a => (1 / (1 + n[a])) * (.5 + good(a) / 4) * (prev && prev.area === a ? .4 : 1), rnd);
  }
  function fresh(pool, last, since) {
    const f = pool.filter(c => !last[c.id] || last[c.id] < since);
    if (f.length) return f;
    const oldest = pool.map(c => last[c.id]).sort()[0];
    return pool.filter(c => last[c.id] === oldest);
  }
  /* Eigene Ideen: o.from = seit wann sie im Topf liegt. Erlebt ist sie, sobald sie danach geschafft wurde. */
  function ownSeen(state) {
    const last = {}, put = (id, k) => { if (!last[id] || last[id] < k) last[id] = k; };
    for (const k in state.days) { const c = state.days[k].c; if (c && c.done) put(c.id, k); }
    for (const l of state.big.log) if (l.ok) put(l.id, l.to);
    return last;
  }
  const ownDone = (state, o, seen = ownSeen(state)) => seen[o.id] >= o.from;
  /* Liegt etwas Eigenes im Topf, zieht der Zufall es bei jeder dritten Tages-Challenge und bei jedem zweiten Erlebnis der Woche. Was gerade erst gezogen war, wartet etwas. */
  function pickOwn(state, day, big, notId, rnd) {
    const last = o => big ? state.big.log.some(l => l.id === o.id && l.to > addDays(day, -28)) : Object.keys(state.days).some(k => k < day && k > addDays(day, -7) && state.days[k].c && state.days[k].c.id === o.id);
    if (!(state.own || []).length) return null;
    const seen = ownSeen(state), pool = state.own.filter(o => !o.off && o.big === big && o.from <= day && o.id !== notId && !ownDone(state, o, seen) && !last(o));
    return pool.length && rnd() < (big ? 1 / 2 : 1 / 3) ? pool[Math.floor(rnd() * pool.length)].id : null;
  }
  /* Schon gezogene Ideen bleiben im Hintergrund erhalten, damit das Album ihren Namen kennt. */
  function dropOwn(state, id) {
    const used = Object.values(state.days).some(d => d.c && d.c.id === id) || (state.big.cur && state.big.cur.id === id) || state.big.log.some(l => l.id === id);
    if (used) state.own.find(o => o.id === id).off = true; else state.own = state.own.filter(o => o.id !== id);
  }
  function pick(state, content, skills, day, notId, rnd = Math.random) {
    const mine = pickOwn(state, day, false, notId, rnd); if (mine) return mine;
    const old = notId && [...content.DAILY, ...(state.own || [])].find(c => c.id === notId), area = drawArea(state, content, skills, day, old && old.area, rnd), last = {};
    for (const [k, d] of Object.entries(state.days)) if (k < day && d.c && (!last[d.c.id] || last[d.c.id] < k)) last[d.c.id] = k;
    let pool = fresh(content.DAILY.filter(c => c.area === area), last, addDays(day, -30));
    const want = level(state, content, area, day), gap = Math.min(...pool.map(c => Math.abs(c.lvl - want)));
    pool = pool.filter(c => Math.abs(c.lvl - want) === gap);
    return pool[Math.floor(rnd() * pool.length)].id;
  }
  function pickBig(state, content, skills, day, notId, rnd = Math.random) {
    const mine = pickOwn(state, day, true, notId, rnd); if (mine) return mine;
    const old = notId && [...content.WEEKLY, ...(state.own || [])].find(c => c.id === notId), area = drawArea(state, content, skills, day, old && old.area, rnd), last = {};
    for (const l of state.big.log) if (!last[l.id] || last[l.id] < l.to) last[l.id] = l.to;
    const month = +day.slice(5, 7), pool = fresh(content.WEEKLY.filter(c => c.area === area && (!c.months || c.months.includes(month))), last, addDays(day, -120));
    return pool[Math.floor(rnd() * pool.length)].id;
  }
  /* Ein Erlebnis pro Kalenderwoche. Wer eins loslässt, bekommt erst am Montag ein neues. */
  const bigDue = (state, day) => !state.big.cur && !pauseOn(state, day, 'c') && !state.big.log.some(l => monday(l.to) === monday(day));
  const bigMissed = (state, day) => !!(state.big.cur && state.big.cur.on && state.big.cur.on < day);

  /* Festigkeit 0 bis 1: steigt anfangs schnell, ein Aussetzer kostet wenig, mehrere am Stück mehr. */
  function strength(state, h, day) {
    let s = 0, miss = 0, week = 0;
    const slip = () => { miss++; s *= miss > 1 ? .93 : .98; };
    for (let k = h.from; k <= day; k = addDays(k, 1)) {
      const v = did(state, h, k), p = planOn(h, k), per = p.d ? p.d.length : p.n || 7;
      // Seltene Habits wachsen pro Mal etwas stärker, brauchen aber trotzdem mehr Wochen.
      if (v) { s += (1 - s) * (v === 'mini' ? .035 : .05) * Math.sqrt(7 / per); miss = 0; week++; }
      else if (k < day && !p.n && !pauseOn(state, k, 'h') && (!p.d || p.d.includes(weekday(k)))) slip();
      if (weekday(k) === 6) { if (p.n && k < day) for (let i = weekGoal(state, h, k) - week; i > 0; i--) slip(); week = 0; }
    }
    return s;
  }
  /* Beim letzten Mal ausgelassen, vorher aber schon geübt: dann heute zuerst die Mini-Version anbieten. */
  function slipped(state, h, day) {
    let y = addDays(day, -1);
    while (y >= h.from && due(state, h, y) !== 'muss' && !did(state, h, y)) y = addDays(y, -1);
    return y >= h.from && !did(state, h, y) && Object.keys(state.days).some(k => k < y && did(state, h, k));
  }
  /* Jahreszeit eines Tages als Gewichtung. Zwischen den Ankern geht eine in die nächste über. */
  const TURNS = [[-26, 'winter'], [52, 'winter'], [95, 'spring'], [138, 'spring'], [166, 'summer'], [240, 'summer'], [276, 'autumn'], [309, 'autumn'], [339, 'winter'], [417, 'winter']];
  function season(day) {
    const [y, m, d] = day.split('-').map(Number), n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5) + 1, w = { winter: 0, spring: 0, summer: 0, autumn: 0 };
    const i = TURNS.findIndex(t => t[0] > n), a = TURNS[i - 1], b = TURNS[i], t = (n - a[0]) / (b[0] - a[0]);
    w[a[1]] += 1 - t; w[b[1]] += t; return w;
  }
  /* Licht zur Uhrzeit, gerechnet für 51 Grad Nord (Mitte Deutschlands): im Winter früh dunkel, im Sommer lange hell. */
  function skyAt(now = new Date()) {
    const y = now.getFullYear(), n = (now - new Date(y, 0, 1)) / 864e5, off = [0, 6].map(m => -new Date(y, m, 1).getTimezoneOffset()), dst = -now.getTimezoneOffset() > Math.min(...off) ? 1 : 0;
    const dec = -23.44 * Math.cos(2 * Math.PI * (n + 10) / 365.25) * Math.PI / 180, half = Math.acos(-Math.tan(51 * Math.PI / 180) * Math.tan(dec)) * 12 / Math.PI, noon = 12.35 + dst, h = now.getHours() + now.getMinutes() / 60;
    const up = noon - half, down = noon + half; return h < up - .9 || h >= down + .9 ? 'night' : h < up + 1.5 ? 'dawn' : h < down - 1.4 ? 'day' : 'dusk';
  }
  /* Das Bild eines Tages: Erlebnisse lichten den Nebel und zünden Lichter an.
     Vor der Trennung der Bereiche (state.split) haben das auch Routinen und der Satz am Abend getan. */
  function view(state, day) {
    const d = state.days[day], hs = habitsOn(state, day), note = !!(d && d.note && d.note.trim());
    const n = hs.filter(h => did(state, h, day)).length, need = hs.filter(h => did(state, h, day) || due(state, h, day) === 'muss').length;
    const qs = quitsOn(state, day), kept = qs.filter(q => q.d[day] === 1 || q.d[day] === 'a').length;
    let clear = pauseOn(state, day) ? (n || note || kept ? 1 : .5) : (n + kept + (note ? 1 : 0)) / (need + qs.length + 1);
    const practised = (state.sk.cur && state.sk.cur.days.includes(day)) || state.sk.log.some(l => l.days.includes(day));
    const lights = [!!(d && d.c && d.c.done), !!practised, state.big.log.some(l => l.ok && l.to === day)], lit = lights.filter(Boolean).length;
    if (state.split && day >= state.split) clear = Math.max([.3, .72, .9, 1][lit], pauseOn(state, day, 'c') ? .5 : 0);
    return { clear, lights, any: n > 0 || kept > 0 || note || lit > 0 };
  }
  /* Alle laufenden Habits eines Tages, auch die mit freiem Tag. */
  const habitsOn = (state, day) => state.habits.filter(h => h.from <= day && (!h.to || h.to > day) && (!h.calm || h.calm > day));
  /* Zeichen eines Habits in der Wochentafel: d geschafft, m kleine Version, x ausgelassen, o heute offen, f frei, z kommt noch, '' gab es da nicht. */
  function cell(state, h, k, now) {
    const v = did(state, h, k), p = planOn(h, k);
    if (v) return v === 'mini' ? 'm' : 'd';
    if (k < h.from || (h.to && k >= h.to) || (h.calm && k >= h.calm)) return '';
    if (k > now) return 'z';
    if (pauseOn(state, k, 'h') || (p.d && !p.d.includes(weekday(k)))) return 'f';
    if (k === now) return due(state, h, k) ? 'o' : 'f';
    return p.n ? 'f' : 'x';
  }
  /* Dasselbe für ein Bündel: m heißt, ein Teil davon ist geschafft. */
  function cellOf(state, hs, k, now) {
    const c = hs.map(h => cell(state, h, k, now)).filter(Boolean), n = c.filter(x => x === 'd' || x === 'm').length;
    if (!c.length) return ''; if (n) return c.some(x => x === 'x' || x === 'o') ? 'm' : 'd';
    return ['o', 'x', 'z', 'f'].find(x => c.includes(x));
  }
  const doneOn = (state, id) => Object.values(state.days).filter(d => d.h && d.h[id]).length;

  /* Rückblick: nur sonntags. Der Tag geht bei Daily bis Montag, 4 Uhr. */
  const reviewOpen = day => isSunday(day);
  /* Wie ein Habit in der Woche von m lief: need = so oft war er dran, n = so oft geschafft. Offenes von heute zählt noch nicht als ausgelassen. */
  function habitWeek(state, h, m, day) {
    const p = planOn(h, m < h.from ? h.from : m); let need = 0, n = 0;
    for (let i = 0; i < 7; i++) { const k = addDays(m, i); if (k > day || k < h.from || (h.to && k >= h.to) || (h.calm && k >= h.calm)) continue;
      const v = did(state, h, k), q = planOn(h, k); if (v) n++;
      if (!p.n && !pauseOn(state, k, 'h') && (!q.d || q.d.includes(weekday(k))) && (v || k < day)) need++; }
    if (p.n) need = weekGoal(state, h, addDays(m, 6));
    return { need, n, ok: !need ? null : n >= Math.ceil(need * .7) };
  }
  /* Wie viele Wochen ein Habit schon hält. Eine Woche hält ab 70 Prozent, Pausen zählen weder dafür noch dagegen. before = die Wochen vor dieser. */
  function habitHolds(state, h, day) {
    const m = monday(day), cur = habitWeek(state, h, m, day); let before = 0;
    for (let w = addDays(m, -7); addDays(w, 6) >= h.from; w = addDays(w, -7)) { const x = habitWeek(state, h, w, addDays(w, 6)); if (x.ok === false) break; if (x.ok) before++; }
    return { ...cur, before, weeks: cur.ok === false ? 0 : before + (cur.ok ? 1 : 0) };
  }
  /* Alles für den Rückblick, jedes Mal frisch aus den Einträgen gerechnet. day = letzter Tag, der zählt. */
  function weekReview(state, content, skills, day) {
    const m = monday(day), end = addDays(m, 6), inW = k => k >= m && k <= day;
    return {
      m, end, lived: lived(state, content, skills).filter(l => inW(l.day)).reverse(),
      notes: Object.keys(state.days).filter(k => inW(k) && (state.days[k].note || '').trim()).sort().map(k => ({ day: k, text: state.days[k].note.trim() })),
      habits: state.habits.filter(h => h.from <= day && (!h.to || h.to > m) && (!h.calm || h.calm > m)).map(h => ({ h, ...habitHolds(state, h, day) })),
      quits: (state.quit || []).filter(q => q.from <= day && (!q.to || q.to > m)).map(q => ({ q, run: quitRun(q, day), stat: quitStat(q, day), week: [0, 1, 2, 3, 4, 5, 6].filter(i => quitDay(q, addDays(m, i), day) === 1).length })),
      todos: state.todo.filter(t => t.done && inW(t.done)).length, screen: state.screen[m], before: state.screen[addDays(m, -7)]
    };
  }

  /* Aus einer eigenen Skill-Idee wird ein Plan wie bei den mitgelieferten. Leere Wochen bekommen einen allgemeinen Schritt. */
  function ownSkill(o) {
    const text = o.plan.slice(0, o.w), stage = ['Die Grundlagen sitzen', 'Das meiste klappt schon'];
    const steps = o.w === 1 && !text[0] ? [[1, 2, 'Anschauen, wie es geht, und die ersten Versuche machen'], [3, 5, 'Üben, was noch hakt'], [6, 7, 'Alles zusammen üben, bis es klappt']]
      : Array.from({ length: o.w }, (_, i) => [i * 7 + 1, i * 7 + 7, text[i] || (!i ? 'Anschauen, wie es geht, und die ersten Versuche machen' : i === o.w - 1 ? 'Alles zusammen üben, bis es klappt' : 'Üben, was noch hakt')]);
    return { id: o.id, own: true, w: o.w, t: o.t, min: o.min, cat: o.area === 'koerper' ? 'Körper' : 'Eigene', need: '', tip: '', proof: '', goal: o.goal, stages: stage.slice(0, o.w - 1), steps };
  }
  const ownSkillDone = (state, o) => state.sk.log.some(l => l.ok && l.id === o.id && l.to >= o.from);
  function dropSkill(state, id) {
    if ((state.sk.cur && state.sk.cur.id === id) || state.sk.log.some(l => l.id === id)) state.mySkills.find(o => o.id === id).off = true; else state.mySkills = state.mySkills.filter(o => o.id !== id);
  }
  /* Skill-Challenges: Der Zufall entscheidet. Ausgeschlossen ist nur, was gerade nicht geht oder schon geschafft ist.
     list = die mitgelieferten. Liegen eigene Skills im Topf, kommt bei jedem zweiten Mal einer davon. */
  function drawSkill(state, list, day, rnd = Math.random) {
    const before = state.sk.log.length ? state.sk.log[state.sk.log.length - 1].id : null;
    const mine = (state.mySkills || []).filter(o => !o.off && o.from <= day && o.id !== before && !(state.sk.skip[o.id] > addDays(day, -60)) && !ownSkillDone(state, o));
    if (mine.length && (list.every(s => state.sk.log.some(l => l.ok && l.id === s.id)) || rnd() < .5)) return mine[Math.floor(rnd() * mine.length)].id;
    const month = +day.slice(5, 7), { log, skip } = state.sk, last = log.length ? log[log.length - 1].id : null;
    const season = list.filter(s => !s.months || s.months.includes(month));
    const free = s => !(skip[s.id] > addDays(day, -60));
    const done = s => log.some(l => l.ok && l.id === s.id);
    let pool = season.filter(s => free(s) && !done(s) && s.id !== last);
    if (!pool.length) pool = season.filter(s => free(s) && !done(s));
    if (!pool.length) pool = season.filter(s => !done(s) && s.id !== last);
    if (!pool.length) pool = season.filter(s => s.id !== last);
    return pool[Math.floor(rnd() * pool.length)].id;
  }
  /* Wie viele Einheiten beim letzten, losgelassenen Versuch schon geschafft waren. */
  function skillBefore(state, id) {
    const l = [...state.sk.log].reverse().find(x => x.id === id); return l && !l.ok ? (l.b || 0) + l.days.length : 0;
  }
  /* Stand einer laufenden Skill-Challenge. Mehr Zeit streckt den Plan, weniger Zeit endet bei einem Etappenziel.
     b = Einheiten aus einem früheren Versuch, off = geschenkte Tage. Pausentage zählen nicht mit. */
  function skillState(cur, skill, day, state) {
    const total = cur.w * 7 + (cur.x || 0), orig = Math.min(skill.w, cur.w) * 7, today = cur.days.includes(day);
    const b0 = Math.min(cur.b || 0, total - 3), done = b0 + cur.days.length;
    let gone = diff(cur.from, day) - (cur.off || 0);
    if (state && state.pause) for (let k = cur.from; k < day; k = addDays(k, 1)) if (pauseOn(state, k, 'c')) gone--;
    gone = Math.max(0, gone);
    const no = Math.min(total, done + (today ? 0 : 1)), a = (no - 1) / total * orig, b = no / total * orig;
    return {
      goal: cur.w < skill.w ? skill.stages[cur.w - 1] : skill.goal, stage: cur.w < skill.w,
      total, done, today, no, left: total - 1 - b0 - gone,
      behind: Math.max(0, gone - (cur.days.length - (today ? 1 : 0))),
      steps: skill.steps.filter(([f, t]) => f - 1 < b - 1e-9 && t > a + 1e-9).map(x => x[2])
    };
  }
  /* In welcher Woche des Plans man steckt, für die Aufnahme der Woche. first = erste Woche dieses Versuchs, late = die Woche geht zu Ende. */
  function skillWeek(cur, q) {
    const cap = i => Math.max(1, Math.min(cur.w, 1 + Math.floor(i / 7))), pos = q.total - 1 - q.left, end = q.done >= q.total || q.left < 0;
    return { first: cap(Math.min(cur.b || 0, q.total - 3)), now: end ? cur.w : cap(pos), late: end || pos >= cur.w * 7 || pos % 7 >= 4 };
  }
  /* Drei Tage mehr, gerechnet ab heute, auch wenn der Zeitraum schon länger um ist. */
  function skillMore(cur, skill, day, state) {
    cur.x = 3; const q = skillState(cur, skill, day, state); if (q.left < 2) cur.off = (cur.off || 0) + 2 - q.left;
  }

  /* Prüft eine Sicherung und übernimmt nur, was die App kennt. */
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.habits) || !raw.days || typeof raw.days !== 'object') throw new Error('Das ist keine Sicherung von Daily.');
    const D = /^\d{4}-\d\d-\d\d$/, ID = /^[a-z0-9-]{1,40}$/i, s = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
    const st = empty();
    st.ready = !!raw.ready; if (raw.moved === 'ja' || raw.moved === 'nein') st.moved = raw.moved; // frühere Habits umgezogen?
    st.habits = raw.habits.filter(h => h && ID.test(h.id) && s(h.name, 60).trim()).map(h => ({
      id: h.id, name: s(h.name, 60), anchor: s(h.anchor, 60), mini: s(h.mini, 60),
      group: GROUPS.includes(h.group) ? h.group : 'tag', from: D.test(h.from) ? h.from : '2000-01-01', to: D.test(h.to) ? h.to : null, calm: D.test(h.calm) ? h.calm : null, check: D.test(h.check) ? h.check : null
    }));
    raw.habits.forEach(h => {
      const o = h && Array.isArray(h.plan) && st.habits.find(x => x.id === h.id); if (!o) return;
      const plan = h.plan.filter(p => p && D.test(p.from)).map(p => { const d = Array.isArray(p.d) ? [...new Set(p.d.filter(x => Number.isInteger(x) && x >= 0 && x < 7))].sort() : []; return { from: p.from, d: d.length && d.length < 7 ? d : null, n: !d.length && Number.isInteger(p.n) && p.n > 0 && p.n < 7 ? p.n : 0 }; }).sort((x, y) => x.from < y.from ? -1 : 1);
      if (plan.length) o.plan = plan;
    });
    if (Array.isArray(raw.bundles)) st.bundles = raw.bundles.filter(b => b && ID.test(b.id) && s(b.name, 60).trim()).map(b => ({ id: b.id, name: s(b.name, 60), anchor: s(b.anchor, 60), group: GROUPS.includes(b.group) ? b.group : 'tag' }));
    if (Array.isArray(raw.wish)) st.wish = raw.wish.filter(w => w && ID.test(w.id) && s(w.name, 60).trim()).map(w => {
      const d = Array.isArray(w.d) ? [...new Set(w.d.filter(x => Number.isInteger(x) && x >= 0 && x < 7))].sort() : [];
      return { id: w.id, name: s(w.name, 60), anchor: s(w.anchor, 60), mini: s(w.mini, 60), group: GROUPS.includes(w.group) ? w.group : 'tag', d: d.length && d.length < 7 ? d : null, n: !d.length && Number.isInteger(w.n) && w.n > 0 && w.n < 7 ? w.n : 0, ...(st.bundles.some(b => b.id === w.b) ? { b: w.b } : {}) };
    });
    raw.habits.forEach(h => { const o = h && st.bundles.some(b => b.id === h.b) && st.habits.find(x => x.id === h.id); if (o) o.b = h.b; });
    st.snooze = D.test(raw.snooze) ? raw.snooze : null;
    if (Array.isArray(raw.quit)) st.quit = raw.quit.filter(q => q && ID.test(q.id) && s(q.name, 60).trim() && D.test(q.from)).map(q => {
      const map = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => D.test(k) && f(v)));
      return { id: q.id, name: s(q.name, 60), mode: q.mode === 'anlass' ? 'anlass' : 'nie', from: q.from, to: D.test(q.to) ? q.to : null, why: s(q.why, 200), plan: s(q.plan, 120), what: s(q.what, 120),
        max: Number.isInteger(q.max) && q.max > 0 && q.max < 32 ? q.max : 0, cost: Number.isInteger(q.cost) && q.cost > 0 && q.cost < 1e6 ? q.cost : 0,
        d: map(q.d, v => v === 1 || v === 'a' || v === 'x'), t: map(q.t, v => typeof v === 'string' && v && v.length < 40), w: map(q.w, v => Number.isInteger(v) && v > 0 && v < 1000),
        ev: (Array.isArray(q.ev) ? q.ev : []).filter(e => e && D.test(e.day)).map(e => ({ day: e.day, what: s(e.what, 60) })) };
    });
    if (Array.isArray(raw.pause)) st.pause = raw.pause.filter(p => p && D.test(p.from) && (!D.test(p.to) || p.to >= p.from)).map(p => ({ from: p.from, to: D.test(p.to) ? p.to : null, ...(p.a === 'h' || p.a === 'c' ? { a: p.a } : {}) }));
    for (const [k, d] of Object.entries(raw.days)) {
      if (!D.test(k) || !d || typeof d !== 'object') continue;
      const o = { h: {} };
      for (const [id, v] of Object.entries(d.h || {})) if (ID.test(id) && v) o.h[id] = v === 'mini' ? 'mini' : 1;
      if (d.c && ID.test(d.c.id)) o.c = { id: d.c.id, ok: !!d.c.ok, swapped: !!d.c.swapped, done: !!d.c.done, feel: ['leicht', 'richtig', 'heftig'].includes(d.c.feel) ? d.c.feel : null, text: s(d.c.text, 500), good: [1, 2, 3].includes(d.c.good) ? d.c.good : null, first: !!d.c.first };
      o.note = s(d.note, 1000); o.closed = !!d.closed; if (d.asked) o.asked = true; if (d.askedC) o.askedC = true;
      st.days[k] = o;
    }
    for (const [k, m] of Object.entries(raw.screen || {})) if (D.test(k) && Number.isFinite(m) && m >= 0 && m <= 10080) st.screen[k] = Math.round(m);
    const sk = raw.sk && typeof raw.sk === 'object' ? raw.sk : {}, ds = a => Array.isArray(a) ? [...new Set(a.filter(x => D.test(x)))].sort() : [];
    if (sk.cur && ID.test(sk.cur.id) && [1, 2, 3].includes(sk.cur.w)) st.sk.cur = { id: sk.cur.id, w: sk.cur.w, x: sk.cur.x === 3 ? 3 : 0, from: D.test(sk.cur.from) ? sk.cur.from : null, days: ds(sk.cur.days) };
    const int = (x, m) => Number.isInteger(x) && x > 0 && x <= m ? x : 0;
    if (st.sk.cur) for (const [f, m] of [['b', 24], ['off', 3650]]) if (int(sk.cur[f], m)) st.sk.cur[f] = sk.cur[f];
    if (Array.isArray(sk.log)) st.sk.log = sk.log.filter(l => l && ID.test(l.id) && D.test(l.to)).map(l => ({ id: l.id, to: l.to, ok: !!l.ok, days: ds(l.days), ...(int(l.b, 24) ? { b: l.b } : {}) }));
    for (const [k, d] of Object.entries(sk.skip || {})) if (ID.test(k) && D.test(d)) st.sk.skip[k] = d;
    const bg = raw.big && typeof raw.big === 'object' ? raw.big : {}, T = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (bg.cur && ID.test(bg.cur.id)) st.big.cur = { id: bg.cur.id, on: D.test(bg.cur.on) ? bg.cur.on : null, time: T.test(bg.cur.time) ? bg.cur.time : '', who: s(bg.cur.who, 60) };
    if (Array.isArray(bg.log)) st.big.log = bg.log.filter(l => l && ID.test(l.id) && D.test(l.to)).map(l => ({ id: l.id, to: l.to, ok: !!l.ok, who: s(l.who, 60), text: s(l.text, 500), good: [1, 2, 3].includes(l.good) ? l.good : null, first: !!l.first }));
    st.backup = D.test(raw.backup) ? raw.backup : null;
    if (Array.isArray(raw.lists)) st.lists = [...new Set(raw.lists.map(l => s(l, 40).trim()).filter(Boolean))].slice(0, 50);
    if (Array.isArray(raw.todo)) st.todo = raw.todo.filter(t => t && ID.test(t.id) && s(t.t, 200).trim()).map(t => {
      const d = D.test(t.d) ? t.d : null, l = s(t.l, 40).trim(); if (l && !st.lists.includes(l)) st.lists.push(l);
      return { id: t.id, t: s(t.t, 200), d, h: d && T.test(t.h) ? t.h : '', r: d && REPEATS.includes(t.r) ? t.r : '', l, done: D.test(t.done) ? t.done : null, ...(int(t.md, 31) ? { md: t.md } : {}), ...(D.test(t.base) ? { base: t.base } : {}), ...(t.nx && ID.test(t.nx) ? { nx: t.nx } : {}) };
    });
    if (Array.isArray(raw.off)) st.off = AREAS.filter(a => raw.off.includes(a)).slice(0, AREAS.length - 1);
    if (Array.isArray(raw.own)) st.own = raw.own.filter(o => o && ID.test(o.id) && s(o.t, 100).trim() && ['menschen', 'draussen', 'koerper', 'koennen'].includes(o.area)).map(o => ({ id: o.id, t: s(o.t, 100), area: o.area, big: !!o.big, from: D.test(o.from) ? o.from : '2000-01-01', ...(o.off ? { off: true } : {}) }));
    if (Array.isArray(raw.mySkills)) st.mySkills = raw.mySkills.filter(o => o && ID.test(o.id) && s(o.t, 100).trim() && s(o.goal, 200).trim() && [1, 2, 3].includes(o.w)).map(o => ({ id: o.id, t: s(o.t, 100), goal: s(o.goal, 200), w: o.w, min: [10, 15, 20, 30].includes(o.min) ? o.min : 15, area: o.area === 'koerper' ? 'koerper' : 'koennen', plan: [0, 1, 2].map(i => s(Array.isArray(o.plan) ? o.plan[i] : '', 200)), from: D.test(o.from) ? o.from : '2000-01-01', ...(o.off ? { off: true } : {}) }));
    st.split = D.test(raw.split) ? raw.split : null;
    return st;
  }
  return { ownSkill, ownSkillDone, dropSkill, ownSeen, ownDone, dropOwn, AREAS, todoNext, todoTick, todoLate, todosFor, adopt, cell, cellOf, season, skyAt, units, moveUp, building, nextWish, startWish, tidy, SLOTS, diff, quitsOn, quitDay, quitStat, quitRun, reviewOpen, weekReview, monthEvents, trigger, GROUPS, keyOf, parse, addDays, today, monday, isSunday, hash, empty, lived, compass, level, pick, pickBig, bigDue, bigMissed, pauseOn, startPause, endPause, planOn, setPlan, due, weekGoal, countIn, firstDay, weekday, strength, slipped, view, habitsOn, doneOn, drawSkill, skillBefore, skillState, skillWeek, skillMore, clean };
});
