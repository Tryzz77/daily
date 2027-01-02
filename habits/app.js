/* Bereich Habits. Läuft in einem eigenen Schattenbaum, damit sich die Stile von Daily und diesem Bereich nicht in die Quere kommen. */
const Habits = (() => {
let habits = [], draft = null, month = null, year = null, route = 'heute', shown = null, lastDay = today(), homeY = 0;
let allSteps = false; // Liste der Etappen aufgeklappt
let causeDay = null; // Rückfall, dessen Auslöser gerade gewählt wird
let fact = null, slip = null; // Fakt dieser Öffnung; Habit, dessen Serie gerade gerissen ist
let root, daily; // Schattenbaum mit eigenem Stil; Verbindung zu Daily: toast, changed, offer, move, keep, screen
const store = localStore, $ = s => root.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const ICON = { check: 'M20 6 9 17l-5-5', back: 'm15 18-6-6 6-6', next: 'm9 18 6-6-6-6', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', list: 'M4 6h16M4 12h16M4 18h10', bars: 'M18 20V10M12 20V4M6 20v-6', plus: 'M5 12h14M12 5v14' };
const ic = (n, s = 22) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24"><path d="${ICON[n]}"/></svg>`;
const IDEAS = { do: ['Lesen', 'Joggen', 'Wasser trinken', 'Meditieren', 'Früh schlafen'], not: ['Rauchen', 'Alkohol', 'Zucker', 'Social Media'] };
IDEAS.time = ['Schlaf', 'Sport', 'Bildschirmzeit', 'Lernen'];
// Große Zahlen aus Punkten: 6 × 9 Punkte je Ziffer, # ist ein Punkt
const GLYPH = {
  '0': '.####./######/##..##/##..##/##..##/##..##/##..##/######/.####.',
  '1': '..##../.###../####../..##../..##../..##../..##../######/######',
  '2': '.####./######/##..##/....##/...###/..###./.###../######/######',
  '3': '.####./######/##..##/....##/..###./....##/##..##/######/.####.',
  '4': '...###/..####/.##.##/##..##/##..##/######/######/....##/....##',
  '5': '######/######/##..../#####./######/....##/##..##/######/.####.',
  '6': '.####./######/##..../#####./######/##..##/##..##/######/.####.',
  '7': '######/######/....##/...##./...##./..##../..##../.##.../.##...',
  '8': '.####./######/##..##/##..##/.####./##..##/##..##/######/.####.',
  '9': '.####./######/##..##/##..##/######/.#####/....##/######/.####.',
  ':': '../../##/##/../##/##/../..',
  '–': '....../....../....../....../######/######/....../....../......'
};
function big(value) {
  let x = 0, dots = '';
  for (const c of String(value)) {
    const rows = GLYPH[c].split('/');
    rows.forEach((r, y) => [...r].forEach((p, i) => { if (p === '#') dots += `M${x + i + .5} ${y + .5}h0`; }));
    x += rows[0].length + 1;
  }
  return `<span class="sr">${value}</span><svg aria-hidden="true" viewBox="0 0 ${x - 1} 9"><path d="${dots}"/></svg>`;
}
const ONE = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }), WHOLE = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const DAY = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
const T = n => n === 1 ? 'Tag' : 'Tage';
const long = n => String(n).length > 2 ? ' long' : '';
const dateText = k => { const d = parse(k); return `${d.getDate()}. ${MON[d.getMonth()]}${k.slice(0, 4) === today().slice(0, 4) ? '' : ' ' + k.slice(0, 4)}`; };

/* ---------- Speichern ---------- */
const save = job => job().catch(() => toast('Nicht gespeichert. Der Speicher auf diesem Gerät ist voll.'));
const mark = (h, k, v) => save(() => store.doc(h.id).update({ days: { [k]: v } }));
function toggle(h, k) {
  const v = marked(h, k) ? 0 : 1;
  const slipped = on => { if (h.kind === 'not') causeDay = on ? k : null; if (h.kind === 'not' && topicOf(h)) { slip = on ? h.id : null; if (on) fact = nextFact(topicOf(h), true); } };
  slipped(v); mark(h, k, v);
  const day = k === today() ? 'Heute' : dateText(k);
  toast(h.kind === 'not' ? (v ? `${day}: ${h.past} eingetragen` : `${day}: wieder ${h.label}`) : `${day}: ${v ? 'geschafft' : 'nicht geschafft'}`, () => { slipped(1 - v); mark(h, k, 1 - v); });
}
const toast = (text, undo) => daily.toast(text, undo);

/* ---------- Dauer eintragen ---------- */
let entry = null; // {id, day, h, m}
function openEntry(h, k) {
  const v = minutes(h, k), last = Object.keys(h.days || {}).sort().reverse().map(d => minutes(h, d)).find(x => x !== null), n = v ?? last ?? 0;
  entry = { id: h.id, day: k, h: Math.floor(n / 60), m: n % 60 };
  showEntry();
}
function showEntry() {
  const h = habits.find(h => h.id === entry?.id); if (!h) return entry = null;
  $('#eh').textContent = h.name;
  $('#ed').textContent = entry.day === today() ? 'Heute' : parse(entry.day).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#hours').value = entry.h; $('#mins').value = entry.m; $('#eerr').textContent = '';
  $('#gone').hidden = minutes(h, entry.day) === null;
  if (!$('#time').open) $('#time').showModal();
}
const readEntry = () => { entry.h = $('#hours').value; entry.m = $('#mins').value; };
function putEntry(n) {
  const h = habits.find(h => h.id === entry.id), k = entry.day, old = h && minutes(h, k);
  $('#time').close();
  if (!h || old === n) return;
  mark(h, k, n);
  toast(`${k === today() ? 'Heute' : dateText(k)}: ${n === null ? 'Eintrag entfernt' : hm(n) + ' Std.'}`, () => mark(h, k, old));
}

/* ---------- Bausteine ---------- */
const spark = a => { const H = 36, { top } = scale(Math.max(...a, 0)); return `<div class="spark" aria-hidden="true">${a.map(v => `<i style="height:${v === null ? 4 : Math.max(4, v / top * H)}px" ${v === null ? 'class="no"' : ''}></i>`).join('')}</div>`; };
const pickText = (h, k) => { const v = minutes(h, k); return `${DAY.format(parse(k))}: ${v === null ? 'kein Eintrag' : hm(v) + ' Std.'}`; };
function chart(h, y, m, s) {
  const a = monthMinutes(h, y, m), { top, ticks } = scale(s.max || 60), unit = top < 180 ? t => t : t => t / 60, at = v => v / top * 100;
  return `<p id="pick" class="hint" role="status">Tippe auf einen Balken, um den Tag zu sehen.</p>
<div class="chart"><div class="plot">${ticks.map(t => `<span class="gl" style="bottom:${at(t)}%"><b>${unit(t)}</b></span>`).join('')}<div class="cols">${a.map((v, i) => { const k = key(y, m, i + 1); return `<button data-pick="${k}" ${v === null ? 'disabled' : ''} aria-label="${esc(pickText(h, k))}"><i style="height:${v === null ? 0 : Math.max(1.5, at(v))}%"></i></button>`; }).join('')}</div>${s.n > 1 ? `<span class="avg" style="bottom:${at(s.avg)}%"></span>` : ''}</div>
<div class="days" aria-hidden="true">${a.map((_, i) => `<span>${i % 7 ? '' : i + 1}</span>`).join('')}</div></div><p class="hint">${top < 180 ? 'Minuten' : 'Stunden'} pro Tag${s.n > 1 ? `. Gestrichelt: dein Schnitt von ${hm(s.avg)}` : ''}</p>`;
}
function timeCalendar(h, y, m) {
  const now = today(), lead = (new Date(y, m, 1).getDay() + 6) % 7;
  return `<div class="cal times">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => `<span>${d}</span>`).join('')}${lead ? `<span style="grid-column:span ${lead}"></span>` : ''}${monthMinutes(h, y, m).map((v, i) => {
    const k = key(y, m, i + 1);
    return `<button class="${v === null ? '' : 'has'} ${k === now ? 'today' : ''}" data-entry="${h.id}" data-day="${k}" ${k > now ? 'disabled' : ''} aria-label="${esc(pickText(h, k))}, ändern"><span class="d">${i + 1}</span><b>${v === null ? '' : hm(v)}</b></button>`;
  }).join('')}</div>`;
}
const monthDots = a => `<div class="month" aria-hidden="true">${a.map(s => `<i class="s${s}"></i>`).join('')}</div>`;
const tick = h => { const on = marked(h, today()); return `<button class="tick" data-toggle="${h.id}" data-day="${today()}" aria-pressed="${on}" aria-label="${esc(h.name)} heute geschafft">${ic('check', 20)}</button>`; };
const stepper = (what, text, prev, next) => `<div class="step"><button class="icon" data-${what}="-1" aria-label="Zurück blättern" ${prev ? '' : 'disabled'}>${ic('back')}</button><span>${text}</span><button class="icon" data-${what}="1" aria-label="Weiter blättern" ${next ? '' : 'disabled'}>${ic('next')}</button></div>`;
function yearDots(h, y, s) {
  const not = h.kind === 'not', now = today();
  return `<div class="year ${h.kind}" role="img" aria-label="${y}: ${s.good} ${T(s.good)} ${not ? esc(h.label) : 'geschafft'}${weekly(h) ? '' : `, ${s.bad} ${not ? 'mal ' + esc(h.past) : 'nicht geschafft'}`}">${s.months.map((a, m) => {
    const begun = a.some(x => x >= 0);
    return `<div class="${now.startsWith(key(y, m, 1).slice(0, 7)) ? 'now' : ''}"><span>${SHORT[m]}</span><p>${a.map(x => `<i class="s${x}"></i>`).join('')}</p><b>${begun ? count(a, not ? 0 : 1) : ''}</b></div>`;
  }).join('')}</div>`;
}
function calendar(h, y, m) {
  const not = h.kind === 'not', now = today(), a = monthDays(h, y, m), lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const say = not ? { 1: h.label, 0: h.past } : { 1: 'geschafft', 0: 'nicht geschafft', 2: 'noch offen', '-2': 'kein Eintrag' };
  return `<div class="cal ${h.kind}">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => `<span>${d}</span>`).join('')}${lead ? `<span style="grid-column:span ${lead}"></span>` : ''}${a.map((s, i) => {
    const k = key(y, m, i + 1), dead = s === -1 || (not && s === -2);
    return `<button class="s${s} ${k === now ? 'today' : ''}" data-toggle="${h.id}" data-day="${k}" ${dead ? 'disabled' : ''} aria-label="${i + 1}. ${MON[m]}${say[s] ? ', ' + esc(say[s]) : ''}"><span class="d">${i + 1}</span></button>`;
  }).join('')}</div>`;
}

const broken = h => h.kind === 'not' && topicOf(h) && (slip === h.id || marked(h, today()));
const info = (h, s = 28) => broken(h) ? `<span class="info" style="width:${s}px;height:${s}px"><span class="sr">Serie gerissen</span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 11v7M12 6.2h0"/></svg></span>` : '';
const EURO = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }), EURO0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
// Jede dritte Öffnung zeigt den eigenen Grund, sonst einen Fakt. Ein neuer Grund kommt zuerst.
const opened = {};
function countOpen(id, n) {
  const where = 'tracker-grund-' + id;
  if (n === undefined) { n = opened[id]; if (n === undefined) try { n = +localStorage.getItem(where) || 0; } catch { n = 0; } }
  opened[id] = n + 1;
  try { localStorage.setItem(where, n + 1); } catch { /* ohne Speicher zählt es nur bis zum Schließen */ }
  return n;
}
function pickFact(h, broke) {
  const t = topicOf(h);
  if (h.kind === 'not' && h.why && (!t || (!broke && countOpen(h.id) % 3 === 0))) return { title: 'Dein Grund', text: h.why };
  return t ? nextFact(t, broke) : null;
}
const factCard = h => fact ? `<section class="card fact${broken(h) ? ' red' : ''}">${broken(h) ? info(h).replace('<span class="sr">Serie gerissen</span>', '') : ''}<div><h2>${broken(h) ? 'Serie gerissen' : fact.title}</h2><p>${esc(fact.text)}</p>${fact.link ? `<a href="${fact.link}" target="_blank" rel="noopener">Quelle: ${esc(fact.source)}</a>` : ''}</div></section>` : '';

const stepItem = x => `<li>${ic('check', 20)}<div><b>Nach ${esc(x.time.replace(/^1 Monat$/, 'einem Monat').replace(/^1 Jahr$/, 'einem Jahr').replace(/^1 Woche$/, 'einer Woche').replace(/(Tage|Monate|Jahre)$/, '$1n'))}</b><p>${esc(x.text)}</p><a href="${x.link}" target="_blank" rel="noopener">Quelle: ${esc(x.source)}</a></div></li>`;
function healCard(h, days) {
  const r = h.kind === 'not' && healing(topicOf(h), days); if (!r) return '';
  const [first, ...more] = r.done;
  return `<section class="card heal"><h2>${first ? 'Das hat sich in deinem Körper verbessert' : 'So erholt sich dein Körper'}</h2>${first ? `<ul>${stepItem(first)}</ul>` : ''}
${more.length ? `<details id="steps" ${allSteps ? 'open' : ''}><summary>${more.length === 1 ? 'Eine frühere Etappe' : `${more.length} frühere Etappen`}${ic('next', 18)}</summary><ul>${more.map(stepItem).join('')}</ul></details>` : ''}
${r.next ? `<div class="next"><p><b>Als Nächstes: ${esc(r.next.time)}</b><span>noch ${r.left} ${T(r.left)}</span></p><div class="way" aria-hidden="true"><i style="width:${Math.max(3, r.part * 100)}%"></i></div><p class="mute">${esc(r.next.text)}</p></div>` : ''}${r.note.warn && days < 7 ? `<p class="warn">${esc(r.note.warn)}</p>` : ''}<p class="hint">${esc(r.note.text)}</p></section>`;
}
function sleepCard(h) {
  if (topicOf(h) !== 'schlaf') return '';
  let week = '';
  if (h.kind === 'time') {
    const v = Array.from({ length: 7 }, (_, i) => minutes(h, shift(today(), i - 6))), good = v.filter(x => x >= 420).length;
    if (v.some(x => x !== null)) week = `<div class="week"><div aria-hidden="true">${v.map(x => `<i class="${x === null ? '' : x >= 420 ? 'full' : 'less'}"></i>`).join('')}</div><p><b>${good} von 7 Nächten</b> mit mindestens 7 Stunden. So viel wird Erwachsenen empfohlen.</p></div>`;
  }
  return `<section class="card heal"><h2>Das bringt dir guter Schlaf</h2>${week}${SLEEP.groups.map(([t, l]) => `<h3>${t}</h3><ul class="plus">${l.map(x => `<li>${ic('check', 18)}<p>${x}</p></li>`).join('')}</ul>`).join('')}<p class="src">Quellen: ${SLEEP.sources.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(' ')}</p></section>`;
}
const healNews = h => { const x = h.kind === 'not' && healing(topicOf(h), streaks(h).cur)?.fresh; return x ? `<a class="card news" href="#habit-${h.id}">${ic('check', 22)}<div><h2>${esc(x.time)} ${esc(h.label)}</h2><p>${esc(x.text)}</p></div></a>` : ''; };

const CAUSES = ['Stress', 'Feier', 'Langeweile', 'Gewohnheit', 'Ärger', 'Andere Leute'];
function causeAsk(h) {
  const last = lastRelapse(h), has = k => h.causes?.[k];
  const k = causeDay && marked(h, causeDay) ? causeDay : last && !has(last) && last > shift(today(), -7) ? last : null;
  if (!k) return '';
  const list = [...CAUSES, ...(topicOf(h) === 'rauchen' ? ['Alkohol', 'Nach dem Essen'] : []), 'Etwas anderes'];
  return `<section class="card ask"><h2>Woran lag es ${k === today() ? 'heute' : 'am ' + dateText(k)}?</h2><div class="chips">${list.map(c => `<button data-cause="${c}" data-slip="${k}" aria-pressed="${has(k) === c}">${c}</button>`).join('')}</div></section>`;
}
function causeCard(h) {
  const c = causes(h); if (!c.named) return '';
  return `<section class="card"><h2>Deine häufigsten Auslöser</h2><div class="avgs why">${c.list.map(([t, n]) => `<div><span>${esc(t)}</span><p><i style="width:${n / c.list[0][1] * 100}%"></i></p><b>${n}</b></div>`).join('')}</div><p class="hint">Angegeben bei ${c.named} von ${c.total} ${c.total === 1 ? 'Rückfall' : 'Rückfällen'}.</p></section>`;
}
function moneyCard(h) {
  if (h.cost > 0) return `<section class="card money"><span class="num">${big(Math.floor(saved(h)))}</span><div><h2>Euro gespart</h2><p class="mute">Bei ${EURO.format(h.cost)} pro Tag. In einem Jahr sind das ${EURO0.format(h.cost * 365)}.</p></div></section>`;
  return topicOf(h) ? `<a class="card row" href="#bearbeiten-${h.id}"><div><h2>Wie viel Geld sparst du?</h2><p class="mute">Trag ein, was du pro Tag ausgegeben hast.</p></div>${ic('next')}</a>` : '';
}
const weekDots = (h, w) => `<div class="goal" aria-hidden="true">${Array.from({ length: Math.max(h.goal, w.done) }, (_, i) => `<i class="${i < w.done ? 'full' : ''}"></i>`).join('')}</div>`;

/* ---------- Ansichten ---------- */
const bar = (title, extra = '', up = ['heute', 'Habits']) => `<div class="top"><div class="row"><a class="back" href="#${up[0]}">${ic('back', 20)}<span>${esc(up[1])}</span></a>${extra}</div><h1>${title}</h1></div>`;
function offerCard() {
  const names = daily.offer(); if (!names.length) return '';
  return `<section class="card"><h2>Deine bisherigen Habits</h2><p class="mute" style="margin:4px 0 14px">${esc(names.join(', '))}. Sollen sie mit allen eingetragenen Tagen hierher umziehen?</p><button class="cta" data-move>Übernehmen</button><button class="text" data-keep>Nein, neu anfangen</button></section>`;
}
function home() {
  const now = parse(today()), y = now.getFullYear(), m = now.getMonth();
  const times = habits.filter(h => h.kind === 'time'), dos = habits.filter(h => h.kind === 'do'), nots = habits.filter(h => h.kind === 'not');
  const head = `<div class="top home"><h1>Habits</h1><div>${habits.length ? '<a class="lnk quiet" href="#statistik">Statistik</a>' : ''}<a class="lnk" href="#neu">Neuer Habit</a></div></div>${offerCard()}`, foot = `<button class="card row" data-screen><div><h2>Bildschirmzeit</h2><p class="mute">${daily.screen()}</p></div>${ic('next')}</button>`;
  if (!habits.length) return head + `<section class="card white hero"><div class="num">${big(0)}</div><div><h2>Noch keine Habits</h2><p class="mute">Womit möchtest du anfangen?</p></div></section>
<section class="card"><h2>Das will ich öfter tun</h2><div class="chips">${IDEAS.do.map(n => `<button data-idea="do" class="on">${n}</button>`).join('')}</div></section>
<section class="card"><h2>Darauf will ich verzichten</h2><div class="chips">${IDEAS.not.map(n => `<button data-idea="not" class="on">${n}</button>`).join('')}</div></section>
<section class="card"><h2>Davon will ich die Dauer festhalten</h2><div class="chips">${IDEAS.time.map(n => `<button data-idea="time" class="on">${n}</button>`).join('')}</div></section>
<button class="card row" data-import><div><h2>Einträge aus der Tracker-App</h2><p class="mute">Spiel hier deine Sicherung ein.</p></div>${ic('next')}</button>` + foot;
  const [a, ...rest] = nots;
  let out = head;
  if (a) {
    const c = streaks(a).cur, s = yearStats(a, y);
    out += `<a class="card white hero" href="#habit-${a.id}"><div class="num${long(c)}">${big(c)}</div><div>${info(a)}<h2>${T(c)} ${esc(a.label)}</h2><p class="mute">${s.good} im Jahr frei<br>${s.bad} mal ${esc(a.past)}${a.cost > 0 ? `<br>${EURO0.format(Math.floor(saved(a)))} gespart` : ''}</p></div></a>`;
  }
  if (rest.length) out += `<div class="grid">${rest.map(h => { const c = streaks(h).cur; return `<a class="card small${String(c).length > 2 ? ' tall' : ''}" href="#habit-${h.id}"><span class="num">${big(c)}</span><span>${T(c)}<br>${esc(h.label)}</span>${info(h, 24)}</a>`; }).join('')}</div>`;
  out += nots.map(healNews).join('');
  const list = [...dos, ...times], mon = MON[m].length > 6 ? SHORT[m] + '.' : MON[m];
  const card = (h, brief) => {
    const link = `<h2><a href="#habit-${h.id}">${esc(h.name)}</a></h2>`, foot = (n, a, b) => `<div class="sum"><span class="num">${big(n)}</span><small>${a}<br>${b}</small></div>`;
    if (h.kind === 'do') { const a = monthDays(h, y, m); return `<div class="row">${link}${tick(h)}</div>${brief ? '' : `${monthDots(a)}${foot(count(a, 1), `im ${mon}`, weekly(h) ? `Woche: ${weeks(h).done} von ${h.goal}` : `${yearStats(h, y).good} im Jahr`)}`}`; }
    const a = monthMinutes(h, y, m), v = minutes(h, today());
    return `<div class="row">${link}<button class="pill ${v === null ? '' : 'on'}" data-entry="${h.id}" data-day="${today()}" aria-label="${esc(h.name)} heute ${v === null ? 'eintragen' : hm(v) + ' Stunden, ändern'}">${v === null ? ic('plus', 18) : hm(v)}</button></div>${brief ? '' : `${spark(a)}${foot(hm(timeStats(a).avg), 'Std. im', 'Schnitt')}`}`;
  };
  for (const p in PARTS) { const l = list.filter(h => h.part === p); if (l.length) out += `<h2 class="part">${PARTS[p]}</h2><div class="grid">${l.map(h => `<section class="card habit">${card(h)}</section>`).join('')}</div>`; }
  const open = list.filter(h => !PARTS[h.part]);
  if (open.length) out += `<h2 class="part">Noch ohne Tageszeit</h2><p class="mute mid">Tippe an, wann du sie machst. Ändern geht jederzeit.</p><div class="grid">${open.map(h => `<section class="card habit wide">${card(h, true)}<div class="when">${Object.entries(PARTS).map(([p, t]) => `<button data-part="${p}" data-id="${h.id}" aria-label="${esc(h.name)}: ${t}">${t}</button>`).join('')}</div></section>`).join('')}</div>`;
  return out + foot;
}
function detail(h) {
  const not = h.kind === 'not', now = today(), ny = +now.slice(0, 4), nm = +now.slice(5, 7) - 1;
  month ||= [ny, nm]; year ||= ny;
  const [y, m] = month, a = monthDays(h, y, m), s = yearStats(h, year), st = streaks(h), fy = not ? +h.start.slice(0, 4) : 2000;
  const top = bar(esc(h.name), `<a class="lnk" href="#bearbeiten-${h.id}">Ändern</a>`);
  const mStep = stepper('month', `${MON[m]}${y === ny ? '' : ' ' + y}`, !not || key(y, m, 1) > h.start, key(y, m, 1).slice(0, 7) < now.slice(0, 7));
  const yStep = stepper('year', year, !not || year > fy, year < ny);
  if (h.kind === 'time') {
    const s = timeStats(monthMinutes(h, y, m)), ym = yearMinutes(h, year).map(timeStats), ys = timeStats(yearMinutes(h, year).flat()), most = Math.max(...ym.map(x => x.avg || 0), 1);
    return top + `<div class="two"><section class="card white"><div style="display:flex;align-items:flex-end;gap:14px;margin:4px 2px 6px"><span class="num" style="font-size:clamp(64px,22vw,88px);line-height:.78">${big(hm(s.avg))}</span><h1 style="font-size:20px;letter-spacing:0">Std. im Schnitt<br>im ${MON[m]}</h1></div><div style="margin-left:-12px;font-weight:600">${mStep}</div>${s.n ? chart(h, y, m, s) : `<p class="hint" style="padding:28px 0">Im ${MON[m]} gibt es noch keinen Eintrag. Sobald du etwas einträgst, erscheint hier dein Diagramm.</p>`}</section>
<div style="display:grid;gap:10px">${factCard(h)}<section class="card"><h2>Einträge im ${MON[m]}</h2>${timeCalendar(h, y, m)}<p class="hint">Tippe auf einen Tag, um ihn einzutragen oder zu ändern.</p></section>${sleepCard(h)}
${s.n ? `<div class="grid stat dur"><section class="card"><div class="num">${big(hm(s.max))}</div><p>Std. am längsten im ${MON[m]}</p></section><section class="card"><div class="num">${big(hm(s.min))}</div><p>Std. am kürzesten im ${MON[m]}</p></section></div>` : ''}
<section class="card"><div style="display:flex;align-items:center;gap:12px"><span class="num" style="font-size:48px">${big(hm(ys.avg))}</span><h2>Std. im Schnitt<br>${year === ny ? 'im Jahr' : 'in ' + year}</h2></div><div style="margin-left:-12px;font-weight:600">${yStep}</div><div class="avgs">${ym.map((x, i) => `<div><span>${SHORT[i]}</span><p><i style="width:${(x.avg || 0) / most * 100}%"></i></p><b>${x.n ? hm(x.avg) : ''}</b></div>`).join('')}</div></section></div></div>`;
  }
  const wk = weekly(h) ? weeks(h) : null;
  const inYear = year === ny ? 'im Jahr' : 'in ' + year;
  if (!not) return top + `<div class="two"><section class="card white"><div style="display:flex;align-items:flex-end;gap:14px;margin:4px 2px 6px"><span class="num" style="font-size:104px;line-height:.78">${big(count(a, 1))}</span><h1 style="font-size:20px;letter-spacing:0">mal im ${MON[m]}<br>geschafft</h1></div><div style="margin-left:-12px;font-weight:600">${mStep}</div>${calendar(h, y, m)}<p class="hint">Tippe auf einen Tag, um ihn zu ändern.</p></section>
<div style="display:grid;gap:10px">${weekly(h) ? `<section class="card"><h2>${wk.done} von ${h.goal} mal diese Woche</h2>${weekDots(h, wk)}<p class="hint">${wk.done >= h.goal ? 'Wochenziel geschafft.' : `Noch ${h.goal - wk.done} mal bis zu deinem Wochenziel.`}</p></section>` : ''}${factCard(h)}${sleepCard(h)}<section class="card"><div class="row"><div style="display:flex;align-items:center;gap:12px"><span class="num" style="font-size:48px">${big(s.good)}</span><h2>mal ${inYear}</h2></div></div><div style="margin-left:-12px;font-weight:600">${yStep}</div>${yearDots(h, year, s)}</section>
<div class="grid stat"><section class="card"><div class="num">${big((wk || st).cur)}</div><p>${wk ? (wk.cur === 1 ? 'Woche' : 'Wochen') : T(st.cur)} in Folge${wk ? ' dein Ziel erreicht' : ''}</p></section><section class="card"><div class="num">${big((wk || st).best)}</div><p>${wk ? (wk.best === 1 ? 'Woche ist' : 'Wochen sind') : st.best === 1 ? 'Tag ist' : 'Tage sind'} dein Rekord</p></section></div></div></div>`;
  const left = st.best - st.cur, last = lastRelapse(h);
  return top + `<div class="num big${long(st.cur)}">${big(st.cur)}</div><h1 style="font-size:30px;overflow-wrap:anywhere">${T(st.cur)} ${esc(h.label)}</h1>
<p class="mute" style="margin-bottom:8px">${last ? (left > 0 ? `Noch ${left} ${T(left)} bis zum Rekord von ${st.best} ${st.best === 1 ? 'Tag' : 'Tagen'}. ` : st.cur ? 'Das ist dein Rekord. ' : '') + `Zuletzt ${esc(h.past)}: ${dateText(last)}` : `Ohne Rückfall seit ${dateText(h.start)}`}</p>
${factCard(h)}${causeAsk(h)}
${healCard(h, st.cur)}
<div class="grid stat"><section class="card white"><div class="num">${big(s.good)}</div><p>${T(s.good)} ${inYear} ${esc(h.label)}</p></section><section class="card"><div class="num">${big(s.bad)}</div><p>${T(s.bad)} doch ${esc(h.past)}</p></section></div>
${moneyCard(h)}${causeCard(h)}
<div class="two"><section class="card"><div class="row"><div style="margin-left:-12px;font-weight:600">${yStep}</div><span style="display:flex;align-items:center;gap:8px;font-size:14px"><i style="width:10px;height:10px;border-radius:50%;border:2.5px solid;flex:none"></i>${esc(h.past)}</span></div>${yearDots(h, year, s)}</section>
<section class="card"><div style="margin-left:-12px;font-weight:600">${mStep}</div>${calendar(h, y, m)}<p class="hint">Tippe auf einen Tag, um ${esc(h.past)} einzutragen oder zu entfernen.</p></section></div>`;
}
function stats() {
  const ny = +today().slice(0, 4); year ||= ny;
  const head = bar('Statistik', stepper('year', `<b>${year}</b>`, year > 2000, year < ny));
  if (!habits.length) return head + '<section class="card"><p>Hier siehst du jedes Habit über das ganze Jahr, sobald du eins angelegt hast.</p></section>';
  return head + habits.map(h => {
    if (h.kind === 'time') {
      const all = yearMinutes(h, year), ms = all.map(timeStats), s = timeStats(all.flat()), most = Math.max(...ms.map(x => x.avg || 0), 1);
      return `<a class="card" href="#habit-${h.id}"><div class="row" style="align-items:flex-end"><div><h2 style="overflow-wrap:break-word;hyphens:auto">${esc(h.name)}</h2><p class="mute" style="font-size:15px;margin-top:4px">Std. im Schnitt, ${s.n} ${s.n === 1 ? 'Eintrag' : 'Einträge'}</p></div><span class="num" style="font-size:52px">${big(hm(s.avg))}</span></div>
<div class="bars">${ms.map((x, m) => { const d = x.avg ? Math.max(5, Math.round(Math.sqrt(x.avg / most) * 20)) : 4; return `<span><em><i style="width:${d}px;height:${d}px;${x.avg ? '' : 'background:#4a606b'}"></i></em><b>${x.n ? (x.avg < 594 ? ONE : WHOLE).format(x.avg / 60) : ''}</b><span aria-label="${MON[m]}">${SHORT[m][0]}</span></span>`; }).join('')}</div></a>`;
    }
    const s = yearStats(h, year), not = h.kind === 'not';
    return `<a class="card" href="#habit-${h.id}"><div class="row" style="align-items:flex-end"><div><h2 style="overflow-wrap:break-word;hyphens:auto">${esc(h.name)}</h2><p class="mute" style="font-size:15px;margin-top:4px">${not ? `${T(s.good)} ${esc(h.label)}, ${s.bad} mal ${esc(h.past)}` : weekly(h) ? `mal geschafft, Ziel ${h.goal} mal pro Woche` : `mal geschafft, ${s.rate} % der Tage`}</p></div><span class="num" style="font-size:52px">${big(s.good)}</span></div>
<div class="bars">${s.months.map((a, m) => { const g = count(a, 1), d = Math.round(Math.sqrt(g / a.length) * 20), on = a.some(x => x >= 0); return `<span><em><i style="width:${d || 4}px;height:${d || 4}px;${g ? '' : 'background:#4a606b'}"></i></em><b>${on ? g : ''}</b><span aria-label="${MON[m]}">${SHORT[m][0]}</span></span>`; }).join('')}</div></a>`;
  }).join('');
}
function form(h) {
  const d = draft ||= h ? { kind: h.kind, name: h.name, label: h.label || '', start: h.start, own: true, goal: h.goal || 7, part: h.part || '', cost: h.cost ? String(h.cost).replace('.', ',') : '', why: h.why || '' } : { kind: 'do', name: '', label: '', start: today(), own: false, goal: 7, part: 'morgens', cost: '', why: '' };
  return `${h ? bar('Ändern', '', ['habit-' + h.id, h.name]) : bar('Neuer Habit')}<form id="f" novalidate>
${h ? '' : `<fieldset class="seg"><legend class="mute" style="margin-bottom:10px">Was hast du vor?</legend><label><input type="radio" name="kind" id="k1" value="do" ${d.kind === 'do' ? 'checked' : ''}><span>Öfter tun<small>Du hakst ab, wenn du es geschafft hast.</small></span></label><label><input type="radio" name="kind" id="k2" value="not" ${d.kind === 'not' ? 'checked' : ''}><span>Verzichten<small>Die Tage zählen von selbst weiter.</small></span></label><label><input type="radio" name="kind" id="k3" value="time" ${d.kind === 'time' ? 'checked' : ''}><span>Dauer festhalten<small>Du trägst Stunden und Minuten ein und siehst sie im Diagramm.</small></span></label></fieldset>`}
<div><label for="name">Name</label><input type="text" id="name" maxlength="40" autocomplete="off" value="${esc(d.name)}" aria-describedby="err">${h ? '' : `<div class="chips" id="ideas"></div>`}</div>
<div class="only"><label for="label">So heißt dein Zähler</label><div class="row"><span style="flex:none">Tage</span><input type="text" id="label" maxlength="40" autocomplete="off" value="${esc(d.label)}" placeholder="rauchfrei"></div></div>
<div class="only"><label for="start">Erster freier Tag</label><input type="date" id="start" max="${today()}" value="${esc(d.start)}"><p class="hint">Liegt er in der Vergangenheit, zählen die Tage seitdem mit.</p></div>
<div class="only"><label for="cost">Ausgaben pro Tag in Euro (freiwillig)</label><input type="text" id="cost" inputmode="decimal" maxlength="7" autocomplete="off" value="${esc(d.cost)}" placeholder="8,50"><p class="hint">Im Durchschnitt. Daraus berechnet die App, wie viel du gespart hast.</p></div>
<div class="only"><label for="why">Dein Grund (freiwillig)</label><textarea id="why" maxlength="140" rows="2" placeholder="Ich will wieder ohne Pause die Treppe hochkommen.">${esc(d.why)}</textarea><p class="hint">Er erscheint regelmäßig, wenn du dieses Habit öffnest.</p></div>
<fieldset class="often day"><legend>Wann am Tag?</legend><div>${Object.entries(PARTS).map(([p, t]) => `<label><input type="radio" name="part" value="${p}" ${(d.part || (h ? '' : 'morgens')) === p ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
<fieldset class="often week"><legend>Wie oft pro Woche?</legend><div>${[1, 2, 3, 4, 5, 6, 7].map(n => `<label><input type="radio" name="goal" value="${n}" ${+(d.goal || 7) === n ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div><p class="hint" id="oft"></p></fieldset>
<p id="err" role="alert"></p><div style="display:grid;gap:10px"><button class="cta">${h ? 'Änderungen speichern' : 'Habit anlegen'}</button>${h ? `<a class="cta line" href="#habit-${h.id}">Abbrechen</a><button type="button" class="cta" id="del" style="background:none;color:var(--ink);text-decoration:underline;text-underline-offset:4px">Habit löschen</button>` : ''}</div></form>`;
}
function wireForm(h) {
  const f = $('#f'), sync = () => {
    f.querySelectorAll('.only').forEach(e => e.hidden = draft.kind !== 'not');
    $('.week').hidden = draft.kind !== 'do'; $('.day').hidden = draft.kind === 'not';
    $('#oft').textContent = +(draft.goal || 7) === 7 ? 'Jeden Tag.' : 'Tage ohne Haken zählen als Ruhetage und nicht als verpasst.';
    const i = $('#ideas'); if (i) i.innerHTML = IDEAS[draft.kind].map(n => `<button type="button">${n}</button>`).join('');
  };
  const named = () => { if (!draft.own) $('#label').value = draft.label = words(draft.name.trim()).label; };
  sync();
  f.oninput = e => {
    const t = e.target;
    if (t.name === 'kind') { draft.kind = t.value; sync(); } else if (t.name === 'goal') { draft.goal = +t.value; sync(); } else if (t.name === 'part') draft.part = t.value; else draft[t.id] = t.value;
    if (t.id === 'name') named();
    if (t.id === 'label') draft.own = true;
    $('#err').textContent = '';
   
  };
  f.onclick = e => { if (e.target.closest('#ideas button')) { $('#name').value = draft.name = e.target.textContent; draft.own = false; named(); } };
  f.onsubmit = e => {
    e.preventDefault();
    const name = draft.name.trim(), not = draft.kind === 'not', bad = (t, id) => { $('#err').textContent = t; $(id).focus(); };
    if (!name) return bad('Gib deinem Habit einen Namen.', '#name');
    if (not && !/^\d{4}-\d\d-\d\d$/.test(draft.start)) return bad('Wähle den ersten freien Tag.', '#start');
    if (not && (draft.start > today() || draft.start < '2000')) return bad('Der erste freie Tag muss zwischen 2000 und heute liegen.', '#start');
    const cost = (draft.cost || '').trim().replace(/\s*€$/, '');
    if (not && cost && !/^\d{1,4}([.,]\d{1,2})?$/.test(cost)) return bad('Gib die Ausgaben als Betrag ein, zum Beispiel 8,50.', '#cost');
    const body = { name }, why = (draft.why || '').trim().replace(/\s+/g, ' ');
    if (draft.kind === 'do') body.goal = draft.goal || 7;
    if (!not && (draft.part || !h)) body.part = draft.part || 'morgens';
    if (not) Object.assign(body, { label: draft.label.trim() || words(name).label, start: draft.start, past: h && h.name === name ? h.past : words(name).past, cost: +cost.replace(',', '.') || 0, why });
    if (h && not && why && why !== h.why) countOpen(h.id, -1);
    if (h) { save(() => store.doc(h.id).update(body)); draft = null; go('habit-' + h.id); }
    else {
      const ref = store.doc(), kind = draft.kind;
      save(() => ref.set({ kind, start: today(), n: Date.now(), days: {}, ...body }));
      draft = null; go('heute'); toast(`${name} ist angelegt`);
    }
  };
  if (h) $('#del').onclick = () => { $('#askh').textContent = `${h.name} löschen?`; $('#yes').onclick = () => { $('#ask').close(); draft = null; save(() => store.doc(h.id).delete()); go('heute'); toast(`${h.name} ist gelöscht`); }; $('#ask').showModal(); };
}

/* ---------- Anzeigen ---------- */
function render() {
  const moved = route !== shown, [view, id] = route.split(/-(.*)/s), h = id && habits.find(h => h.id === id), isForm = view === 'neu' || view === 'bearbeiten';
  if (!moved && isForm && $('#f')) return; // laufende Eingabe nicht stören
  if (id && !h) return go('heute'); // gerade gelöscht
  if (moved) { month = year = null; if (!draft?.keep) draft = null; slip = null; allSteps = false; causeDay = null; fact = view === 'habit' ? pickFact(h, h.kind === 'not' && marked(h, today())) : null; }
  if (draft) delete draft.keep;
  const d = root.activeElement?.dataset || {}, sel = ['cause', 'entry', 'toggle', 'month', 'year'].filter(k => d[k]).map(k => `[data-${k}="${d[k]}"]`)[0], at = sel && sel + (d.day ? `[data-day="${d.day}"]` : '');
  const now = today(), on = h && marked(h, now), had = h && h.kind === 'time' ? minutes(h, now) : null;
  $('#app').innerHTML = view === 'habit' ? detail(h) : view === 'statistik' ? stats() : isForm ? form(h) : home();
  $('#app').className = view === 'habit' ? 'more' : ''; // Platz für die Aktion über der Leiste
  if (isForm) wireForm(h);
  $('#bar').innerHTML = view !== 'habit' ? '' : h.kind === 'time' ? `<div class="foot"><button class="cta ${had === null ? '' : 'line'}" data-entry="${h.id}" data-day="${now}">${had === null ? 'Heute eintragen' : `Heute ${hm(had)} Std. ändern`}</button></div>`
    : `<div class="foot"><button class="cta ${h.kind === 'not' ? (on ? '' : 'line') : on ? 'line' : ''}" data-toggle="${h.id}" data-day="${now}" aria-pressed="${on}">${h.kind === 'not' ? (on ? `Heute doch ${esc(h.label)}` : `Ich habe heute ${esc(h.past)}`) : on ? ic('check', 20) + 'Heute erledigt' : 'Heute abhaken'}</button></div>`;
  shown = route;
  if (at) $(at)?.focus({ preventScroll: true });
}
function go(to) {
  if (route === 'heute' && to !== 'heute') homeY = scrollY;
  route = to; render(); scrollTo(0, to === 'heute' ? homeY : 0); $('#app').focus({ preventScroll: true });
}
function pick(b) {
  const h = habits.find(h => route === 'habit-' + h.id); if (!h) return;
  root.querySelectorAll('.cols .sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel');
  $('#pick').textContent = pickText(h, b.dataset.pick);
}

/* ---------- Start ---------- */
const SHELL = `<link rel="stylesheet" href="habits/style.css"><main id="app" tabindex="-1" hidden></main><div id="bar" hidden></div>
<dialog id="ask" aria-labelledby="askh"><h2 id="askh"></h2><p>Alle Einträge dazu werden gelöscht. Das lässt sich nicht rückgängig machen.</p><button class="cta" id="yes">Endgültig löschen</button><button class="cta" id="no">Abbrechen</button></dialog>
<dialog id="time" aria-labelledby="eh"><h2 id="eh"></h2><p id="ed" class="mute" style="margin:2px 0 16px"></p><form id="tf" novalidate style="gap:0">
<label for="hours">Stunden</label><div class="set"><button type="button" data-add="-60" aria-label="Eine Stunde weniger">−</button><input id="hours" inputmode="numeric" maxlength="2" autocomplete="off"><button type="button" data-add="60" aria-label="Eine Stunde mehr">+</button></div>
<label for="mins">Minuten</label><div class="set"><button type="button" data-add="-15" aria-label="15 Minuten weniger">−</button><input id="mins" inputmode="numeric" maxlength="2" autocomplete="off"><button type="button" data-add="15" aria-label="15 Minuten mehr">+</button></div>
<p id="eerr" role="alert"></p><button class="cta">Speichern</button><button type="button" class="cta" id="tno">Abbrechen</button><button type="button" id="gone">Eintrag entfernen</button></form></dialog>`;
function wire() {
  $('#time').addEventListener('close', () => { entry = null; });
  $('#time').addEventListener('input', () => { $('#eerr').textContent = ''; readEntry(); });
  $('#time').addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    const now = (+$('#hours').value || 0) * 60 + (+$('#mins').value || 0), n = Math.min(1440, Math.max(0, now + +b.dataset.add));
    $('#hours').value = Math.floor(n / 60); $('#mins').value = n % 60; $('#eerr').textContent = ''; readEntry();
  });
  $('#tf').onsubmit = e => {
    e.preventDefault();
    const a = $('#hours').value.trim() || '0', b = $('#mins').value.trim() || '0', n = a * 60 + +b;
    if (!/^\d+$/.test(a) || !/^\d+$/.test(b) || +b > 59 || n > 1440) return $('#eerr').textContent = 'Gib höchstens 24 Stunden und 0 bis 59 Minuten ein.';
    putEntry(n);
  };
  $('#gone').onclick = () => putEntry(null);
  $('#tno').onclick = () => $('#time').close();
  $('#no').onclick = () => $('#ask').close();
  root.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (a) { e.preventDefault(); return go(a.hash.slice(1)); }
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if ('move' in d) return daily.move(); if ('keep' in d) return daily.keep(); if ('screen' in d) return daily.openScreen(); if ('import' in d) return daily.openImport();
    if (d.toggle) { const h = habits.find(h => h.id === d.toggle); if (h && !(h.kind === 'not' && d.day < h.start)) toggle(h, d.day); }
    else if (d.entry) { const h = habits.find(h => h.id === d.entry); if (h) openEntry(h, d.day); }
    else if (d.cause) {
      const h = habits.find(h => route === 'habit-' + h.id); if (!h) return;
      const old = h.causes?.[d.slip] || null, v = old === d.cause ? null : d.cause, put = v => save(() => store.doc(h.id).update({ causes: { [d.slip]: v } }));
      causeDay = d.slip; put(v); toast(v ? `Auslöser: ${v}` : 'Auslöser entfernt', () => put(old));
    }
    else if (d.part) { const h = find(d.id); save(() => store.doc(h.id).update({ part: d.part })); toast(`${h.name}: ${PARTS[d.part]}`); }
  else if (d.pick) pick(b);
    else if (d.month) { const x = new Date(month[0], month[1] + +d.month, 1); month = [x.getFullYear(), x.getMonth()]; render(); }
    else if (d.year) { year += +d.year; render(); }
    else if (d.idea) { const n = b.textContent; draft = { kind: d.idea, name: n, label: words(n).label, start: today(), own: false, keep: true }; go('neu'); }
  });
  root.addEventListener('pointerover', e => { const b = e.pointerType === 'mouse' && e.target.closest?.('[data-pick]:enabled'); if (b) pick(b); });
  root.addEventListener('toggle', e => { if (e.target.id === 'steps') allSteps = e.target.open; }, true);
  const newDay = () => { if (!document.hidden && lastDay !== today()) { lastDay = today(); render(); } };
  document.addEventListener('visibilitychange', newDay); setInterval(newDay, 30000);
}
// Ohne eigene Angabe gilt die Tageszeit, die der Habit früher in Daily hatte.
const read = s => s.docs.map(d => { const h = d.data(); return { ...h, id: d.id, ...(h.part || h.kind === 'not' ? {} : { part: OLDPART[daily.group(h.name)] }) }; }).filter(h => h.name && h.start).sort((a, b) => (a.n || 0) - (b.n || 0));
const find = id => habits.find(h => h.id === id);
return {
  // Hängt den Bereich in host ein. Er bleibt dort stehen und wird nur ein- und ausgeblendet.
  mount(host, hooks) {
    daily = hooks; root = host.attachShadow({ mode: 'open' }); root.innerHTML = SHELL; wire();
    store.onSnapshot(s => { habits = read(s); render(); daily.changed(); });
  },
  show(on) { $('#app').hidden = $('#bar').hidden = !on; },
  open(to = 'heute') { homeY = 0; route = to; render(); }, refresh: render,
  list: () => habits, left: () => openToday(habits),
  text: h => `${streaks(h).cur} ${T(streaks(h).cur)} ${h.label}`,
  toggle(id) { toggle(find(id), today()); }, entry(id) { openEntry(find(id), today()); },
  week: (from, to) => habits.filter(h => firstDay(h) <= to).map(h => weekOf(h, from, to)), saved, freeDays, hm, T,
  add: list => list.forEach(([name, part, goal], i) => save(() => store.doc().set({ kind: 'do', name, goal: goal || 7, part, start: today(), n: Date.now() + i, days: {} }))),
  // Frühere Habits aus Daily. take gibt { n, undo } zurück.
  adopt: st => store.take({ v: 1, habits: fromDaily(st, Object.fromEntries(habits.map(h => [h.id, h]))) }),
  data: () => ({ v: 1, habits: Object.fromEntries(habits.map(({ id, ...h }) => [id, h])) }), check: store.clean, take: store.take, replace: store.replace
};
})();
