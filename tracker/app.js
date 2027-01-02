{
const VERSION = '1.1.0';
const store = typeof localStore === 'undefined' ? null : localStore; // Web-App: Gerät, in Claude: Konto
const DAILY = '<a class="daily" href="../#habits" aria-label="Zu Daily wechseln">Daily</a>';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const ICON = { check: 'M20 6 9 17l-5-5', back: 'm15 18-6-6 6-6', next: 'm9 18 6-6-6-6', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', list: 'M4 6h16M4 12h16M4 18h10', bars: 'M18 20V10M12 20V4M6 20v-6', plus: 'M5 12h14M12 5v14' };
const ic = (n, s = 22) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24"><path d="${ICON[n]}"/></svg>`;
// Erkennt typische Verzicht-Habits und formuliert passend.
const PRE = [
  [/rauch|zigar|vape|nikotin/i, 'rauchfrei', 'geraucht'],
  [/alkohol|bier|wein\b/i, 'ohne Alkohol', 'Alkohol getrunken'],
  [/zucker|süß/i, 'ohne Zucker', 'Zucker gegessen'],
  [/social|insta|tiktok/i, 'ohne Social Media', 'Social Media genutzt'],
  [/fast ?food/i, 'ohne Fast Food', 'Fast Food gegessen'],
  [/nägel/i, 'ohne Nägelkauen', 'Nägel gekaut']];
const words = name => { const p = PRE.find(p => p[0].test(name)); return p ? { label: p[1], past: p[2] } : { label: name ? 'ohne ' + name : '', past: 'nachgegeben' }; };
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

let col = null, habits = null, status = 'load', draft = null, month = null, year = null, shownHash = null, toastTimer, lastDay = today();
let allSteps = false; // Liste der Etappen aufgeklappt
let causeDay = null; // Rückfall, dessen Auslöser gerade gewählt wird
let fact = null, slip = null; // Fakt dieser Öffnung; Habit, dessen Serie gerade gerissen ist
const chain = {};

/* ---------- Speichern ---------- */
const save = (id, job) => (chain[id] = (chain[id] || Promise.resolve()).then(job).catch(() => toast('Das wurde nicht gespeichert. Prüfe deine Verbindung und versuche es noch einmal.')));
const mark = (h, k, v) => save(h.id, () => col.doc(h.id).update({ days: { [k]: v } }));
function toggle(h, k) {
  const v = marked(h, k) ? 0 : 1;
  const slipped = on => { if (h.kind === 'not') causeDay = on ? k : null; if (h.kind === 'not' && topicOf(h)) { slip = on ? h.id : null; if (on) fact = nextFact(topicOf(h), true); } };
  slipped(v); mark(h, k, v);
  const day = k === today() ? 'Heute' : dateText(k);
  toast(h.kind === 'not' ? (v ? `${day}: ${h.past} eingetragen` : `${day}: wieder ${h.label}`) : `${day}: ${v ? 'geschafft' : 'nicht geschafft'}`, () => { slipped(1 - v); mark(h, k, 1 - v); });
}
function toast(text, undo) {
  const t = $('#toast');
  clearTimeout(toastTimer);
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button>Rückgängig</button>' : ''}`;
  if (undo) t.querySelector('button').onclick = () => { t.hidden = true; undo(); };
  t.hidden = false;
  toastTimer = setTimeout(() => t.hidden = true, 6000);
}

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
  hot?.snapshot?.(snapshot);
}
const readEntry = () => { entry.h = $('#hours').value; entry.m = $('#mins').value; hot?.snapshot?.(snapshot); };
$('#time').addEventListener('close', () => { entry = null; hot?.snapshot?.(snapshot); });
$('#time').addEventListener('input', () => { $('#eerr').textContent = ''; readEntry(); });
$('#time').addEventListener('click', e => {
  const b = e.target.closest('[data-add]'); if (!b) return;
  const now = (+$('#hours').value || 0) * 60 + (+$('#mins').value || 0), n = Math.min(1440, Math.max(0, now + +b.dataset.add));
  $('#hours').value = Math.floor(n / 60); $('#mins').value = n % 60; $('#eerr').textContent = ''; readEntry();
});
function putEntry(n) {
  const h = habits.find(h => h.id === entry.id), k = entry.day, old = h && minutes(h, k);
  $('#time').close();
  if (!h || old === n) return;
  mark(h, k, n);
  toast(`${k === today() ? 'Heute' : dateText(k)}: ${n === null ? 'Eintrag entfernt' : hm(n) + ' Std.'}`, () => mark(h, k, old));
}
$('#tf').onsubmit = e => {
  e.preventDefault();
  const a = $('#hours').value.trim() || '0', b = $('#mins').value.trim() || '0', n = a * 60 + +b;
  if (!/^\d+$/.test(a) || !/^\d+$/.test(b) || +b > 59 || n > 1440) return $('#eerr').textContent = 'Gib höchstens 24 Stunden und 0 bis 59 Minuten ein.';
  putEntry(n);
};
$('#gone').onclick = () => putEntry(null);
$('#tno').onclick = () => $('#time').close();

/* ---------- Bausteine ---------- */
const spark = a => { const { top } = scale(Math.max(...a, 0)); return `<div class="spark" aria-hidden="true">${a.map(v => `<i style="height:${v === null ? 4 : Math.max(4, v / top * 64)}px" ${v === null ? 'class="no"' : ''}></i>`).join('')}</div>`; };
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
function home() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const times = habits.filter(h => h.kind === 'time'), dos = habits.filter(h => h.kind === 'do'), nots = habits.filter(h => h.kind === 'not');
  const head = `<div class="row head"><h1>Heute</h1>${DAILY}<span class="mute">${now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>`;
  if (!habits.length) return head + installCard() + `<section class="card white hero"><div class="num">${big(0)}</div><div><h2>Noch keine Habits</h2><p class="mute">Womit möchtest du anfangen?</p></div></section>
<section class="card"><h2>Das will ich öfter tun</h2><div class="chips">${IDEAS.do.map(n => `<button data-idea="do" style="background:var(--off)">${n}</button>`).join('')}</div></section>
<section class="card"><h2>Darauf will ich verzichten</h2><div class="chips">${IDEAS.not.map(n => `<button data-idea="not" style="background:var(--off)">${n}</button>`).join('')}</div></section>
<section class="card"><h2>Davon will ich die Dauer festhalten</h2><div class="chips">${IDEAS.time.map(n => `<button data-idea="time" style="background:var(--off)">${n}</button>`).join('')}</div></section>
<a class="cta" href="#neu">${ic('plus', 20)}Eigenes Habit anlegen</a>` + foot();
  const [a, ...rest] = nots;
  let out = head + installCard();
  if (a) {
    const c = streaks(a).cur, s = yearStats(a, y);
    out += `<a class="card white hero" href="#habit-${a.id}"><div class="num${long(c)}">${big(c)}</div><div>${info(a)}<h2>${T(c)} ${esc(a.label)}</h2><p class="mute">${s.good} im Jahr frei<br>${s.bad} mal ${esc(a.past)}${a.cost > 0 ? `<br>${EURO0.format(Math.floor(saved(a)))} gespart` : ''}</p></div></a>`;
  }
  if (rest.length) out += `<div class="grid">${rest.map(h => { const c = streaks(h).cur; return `<a class="card small${String(c).length > 2 ? ' tall' : ''}" href="#habit-${h.id}"><span class="num">${big(c)}</span><span>${T(c)}<br>${esc(h.label)}</span>${info(h, 24)}</a>`; }).join('')}</div>`;
  out += nots.map(healNews).join('');
  if (dos.length) out += `<div class="grid habits">${dos.map(h => {
    const a = monthDays(h, y, m);
    return `<section class="card habit"><div class="row"><h2><a href="#habit-${h.id}">${esc(h.name)}</a></h2>${tick(h)}</div>${monthDots(a)}${weekly(h) ? `<small style="margin:0">${weeks(h).done} von ${h.goal} diese Woche</small>` : ''}<div class="row" style="align-items:flex-end"><div><div class="num">${big(count(a, 1))}</div><small>im ${MON[m].length > 6 ? SHORT[m] + '.' : MON[m]}</small></div><div style="text-align:right"><b>${yearStats(h, y).good}</b><small>im Jahr</small></div></div></section>`;
  }).join('')}</div>`;
  if (times.length) out += `<div class="grid wide">${times.map(h => {
    const a = monthMinutes(h, y, m), v = minutes(h, today()), s = timeStats(a);
    return `<section class="card habit"><div class="row"><h2><a href="#habit-${h.id}">${esc(h.name)}</a></h2><button class="pill ${v === null ? '' : 'on'}" data-entry="${h.id}" data-day="${today()}" aria-label="${esc(h.name)} heute ${v === null ? 'eintragen' : hm(v) + ' Stunden, ändern'}">${v === null ? 'Eintragen' : hm(v)}</button></div>${spark(a)}<div class="row" style="align-items:flex-end"><div><div class="num">${big(hm(s.avg))}</div><small>Std. im Schnitt im ${MON[m]}</small></div><div style="text-align:right"><b>${hm(timeStats(yearMinutes(h, y).flat()).avg)}</b><small>im Jahr</small></div></div></section>`;
  }).join('')}</div>`;
  return out + foot();
}
const keep = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const foot = () => { const d = keep('tracker-sicherung'); return `<a class="card row" href="#sicherung"><div><h2>${store ? 'Sicherung' : 'Einträge mitnehmen'}</h2><p class="mute">${!store ? 'Nimm deine Habits in die Web-App mit.' : d ? `Zuletzt gespeichert: ${dateText(d)}` : habits.length ? 'Noch keine Sicherung gespeichert' : 'Übernimm deine bisherigen Einträge.'}</p></div>${ic('next')}</a>`; };
// Auf dem iPhone hat die App auf dem Home-Bildschirm einen eigenen Speicher, darum kommt der Hinweis vor den ersten Einträgen.
function installCard() {
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  if (!store || navigator.standalone || matchMedia('(display-mode: standalone)').matches || !matchMedia('(pointer: coarse)').matches || keep('tracker-hinweis')) return '';
  return `<section class="card"><h2>Öffne Daily auf dem Home-Bildschirm</h2><p class="mute" style="margin-top:4px">${ios ? 'Dort tippst du unter Habits auf „Tracker“. Trag erst dort etwas ein, denn die App auf dem Home-Bildschirm hat einen eigenen Speicher.' : 'Dort findest du den Tracker unter Habits.'}</p><button class="text" data-act="hide">Ausblenden</button></section>`;
}
const backupText = () => JSON.stringify({ v: 1, habits: Object.fromEntries(habits.map(({ id, ...h }) => [id, h])) });
function backup() {
  const top = `<div class="top"><a class="icon" href="#heute" aria-label="Zurück">${ic('back', 24)}</a><span>${store ? 'Sicherung' : 'Einträge mitnehmen'}</span><span></span></div>`;
  if (!store) return top + `<section class="card"><h2>So ziehst du um</h2><p class="mute steps">1. Kopiere diesen Text.<br>2. Öffne die Web-App und tippe unten auf „Sicherung“.<br>3. Füge den Text dort ein und tippe auf „Text übernehmen“.</p><textarea id="bt" rows="4" readonly aria-label="Deine Einträge als Text">${esc(backupText())}</textarea><button class="cta" data-act="copy">Text kopieren</button></section>`;
  return top + `<section class="card"><h2>Sicherung speichern</h2><p class="mute steps">Deine Einträge liegen nur auf diesem Gerät. Speichere ab und zu eine Sicherung, zum Beispiel in „Dateien“.</p><button class="cta" data-act="export" ${habits.length ? '' : 'disabled'}>Sicherung speichern</button></section>
<section class="card"><h2>Einträge übernehmen</h2><p class="mute steps">Speichere in deiner bisherigen Tracker-App unter „Sicherung“ eine Datei und wähle sie hier aus, oder füge den kopierten Text ein. Andere Habits auf diesem Gerät bleiben erhalten.</p><textarea id="bt" rows="4" aria-label="Kopierter Text" placeholder="Kopierter Text"></textarea><p id="berr" role="alert"></p><button class="cta" data-act="import">Text übernehmen</button><button class="cta line" data-act="file">Datei wählen</button></section><p class="hint" style="text-align:center">Version ${VERSION}</p>`;
}
const ACT = {
  hide() { keep('tracker-hinweis', 1); render(); },
  async copy() {
    const t = $('#bt');
    try { await navigator.clipboard.writeText(t.value); }
    catch { t.focus(); t.setSelectionRange(0, t.value.length); let ok = false; try { ok = document.execCommand('copy'); } catch { /* siehe unten */ } if (!ok) return toast('Kopieren ging nicht. Der Text ist markiert, kopiere ihn von Hand.'); }
    toast('Text kopiert');
  },
  async export() {
    const name = `tracker-sicherung-${today()}.json`, file = new File([backupText()], name, { type: 'application/json' });
    const done = () => { keep('tracker-sicherung', today()); toast('Sicherung gespeichert'); };
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return done(); } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'), url = URL.createObjectURL(file);
    a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); done();
  },
  import() { takeBackup($('#bt').value); },
  file() {
    $('#pickfile')?.remove();
    const i = document.createElement('input'); i.type = 'file'; i.id = 'pickfile'; i.accept = '.json,application/json'; i.hidden = true;
    i.onchange = async () => { const f = i.files[0]; i.remove(); if (f) takeBackup(await f.text()); };
    document.body.append(i); i.click();
  }
};
function takeBackup(text) {
  const say = t => { const e = $('#berr'); if (e) e.textContent = t; };
  let raw; try { raw = JSON.parse(text.trim()); store.clean(raw); } catch { return say('Das ist keine Sicherung vom Habit-Tracker. Kopiere den ganzen Text und versuche es noch einmal.'); }
  try {
    const { n, undo } = store.take(raw);
    if (!n) return say('In dieser Sicherung sind keine Habits.');
    location.hash = 'heute'; toast(`${n} ${n === 1 ? 'Habit' : 'Habits'} übernommen`, undo);
  } catch { say('Der Speicher auf diesem Gerät ist voll.'); }
}
function detail(h) {
  const not = h.kind === 'not', now = today(), ny = +now.slice(0, 4), nm = +now.slice(5, 7) - 1;
  month ||= [ny, nm]; year ||= ny;
  const [y, m] = month, a = monthDays(h, y, m), s = yearStats(h, year), st = streaks(h), fy = not ? +h.start.slice(0, 4) : 2000;
  const top = `<div class="top"><a class="icon" href="#heute" aria-label="Zurück">${ic('back', 24)}</a><span>${esc(h.name)}</span><a class="icon" href="#bearbeiten-${h.id}" aria-label="${esc(h.name)} bearbeiten">${ic('edit')}</a></div>`;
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
  const ny = new Date().getFullYear(); year ||= ny;
  const head = `<div class="row head" style="align-items:center"><h1>Statistik</h1>${stepper('year', `<b>${year}</b>`, year > 2000, year < ny)}</div>`;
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
  const d = draft ||= h ? { kind: h.kind, name: h.name, label: h.label || '', start: h.start, own: true, goal: h.goal || 7, cost: h.cost ? String(h.cost).replace('.', ',') : '', why: h.why || '' } : { kind: 'do', name: '', label: '', start: today(), own: false, goal: 7, cost: '', why: '' };
  return `<div class="row head"><h1>${h ? 'Bearbeiten' : 'Neues Habit'}</h1></div><form id="f" novalidate>
${h ? '' : `<fieldset class="seg"><legend class="mute" style="margin-bottom:10px">Was hast du vor?</legend><label><input type="radio" name="kind" id="k1" value="do" ${d.kind === 'do' ? 'checked' : ''}><span>Öfter tun<small>Du hakst ab, wenn du es geschafft hast.</small></span></label><label><input type="radio" name="kind" id="k2" value="not" ${d.kind === 'not' ? 'checked' : ''}><span>Verzichten<small>Die Tage zählen von selbst weiter.</small></span></label><label><input type="radio" name="kind" id="k3" value="time" ${d.kind === 'time' ? 'checked' : ''}><span>Dauer festhalten<small>Du trägst Stunden und Minuten ein und siehst sie im Diagramm.</small></span></label></fieldset>`}
<div><label for="name">Name</label><input type="text" id="name" maxlength="40" autocomplete="off" value="${esc(d.name)}" aria-describedby="err">${h ? '' : `<div class="chips" id="ideas"></div>`}</div>
<div class="only"><label for="label">So heißt dein Zähler</label><div class="row"><span style="flex:none">Tage</span><input type="text" id="label" maxlength="40" autocomplete="off" value="${esc(d.label)}" placeholder="rauchfrei"></div></div>
<div class="only"><label for="start">Erster freier Tag</label><input type="date" id="start" max="${today()}" value="${esc(d.start)}"><p class="hint">Liegt er in der Vergangenheit, zählen die Tage seitdem mit.</p></div>
<div class="only"><label for="cost">Ausgaben pro Tag in Euro (freiwillig)</label><input type="text" id="cost" inputmode="decimal" maxlength="7" autocomplete="off" value="${esc(d.cost)}" placeholder="8,50"><p class="hint">Im Durchschnitt. Daraus berechnet die App, wie viel du gespart hast.</p></div>
<div class="only"><label for="why">Dein Grund (freiwillig)</label><textarea id="why" maxlength="140" rows="2" placeholder="Ich will wieder ohne Pause die Treppe hochkommen.">${esc(d.why)}</textarea><p class="hint">Er erscheint regelmäßig, wenn du dieses Habit öffnest.</p></div>
<fieldset class="often"><legend>Wie oft pro Woche?</legend><div>${[1, 2, 3, 4, 5, 6, 7].map(n => `<label><input type="radio" name="goal" value="${n}" ${+(d.goal || 7) === n ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div><p class="hint" id="oft"></p></fieldset>
<p id="err" role="alert"></p><div style="display:grid;gap:10px"><button class="cta">${h ? 'Änderungen speichern' : 'Habit anlegen'}</button>${h ? `<a class="cta line" href="#habit-${h.id}">Abbrechen</a><button type="button" class="cta" id="del" style="background:none;color:var(--ink);text-decoration:underline;text-underline-offset:4px">Habit löschen</button>` : ''}</div></form>`;
}
function wireForm(h) {
  const f = $('#f'), sync = () => {
    f.querySelectorAll('.only').forEach(e => e.hidden = draft.kind !== 'not');
    $('.often').hidden = draft.kind !== 'do';
    $('#oft').textContent = +(draft.goal || 7) === 7 ? 'Jeden Tag.' : 'Tage ohne Haken zählen als Ruhetage und nicht als verpasst.';
    const i = $('#ideas'); if (i) i.innerHTML = IDEAS[draft.kind].map(n => `<button type="button">${n}</button>`).join('');
  };
  const named = () => { if (!draft.own) $('#label').value = draft.label = words(draft.name.trim()).label; };
  sync();
  f.oninput = e => {
    const t = e.target;
    if (t.name === 'kind') { draft.kind = t.value; sync(); } else if (t.name === 'goal') { draft.goal = +t.value; sync(); } else draft[t.id] = t.value;
    if (t.id === 'name') named();
    if (t.id === 'label') draft.own = true;
    $('#err').textContent = '';
    hot?.snapshot?.(snapshot);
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
    if (not) Object.assign(body, { label: draft.label.trim() || words(name).label, start: draft.start, past: h && h.name === name ? h.past : words(name).past, cost: +cost.replace(',', '.') || 0, why });
    if (h && not && why && why !== h.why) countOpen(h.id, -1);
    if (h) { save(h.id, () => col.doc(h.id).update(body)); draft = null; location.hash = 'habit-' + h.id; }
    else {
      const ref = col.doc(), kind = draft.kind;
      save(ref.id, () => ref.set({ kind, start: today(), n: Date.now(), days: {}, ...body }));
      draft = null; location.hash = 'heute'; toast(`${name} ist angelegt`);
    }
  };
  if (h) $('#del').onclick = () => { $('#askh').textContent = `${h.name} löschen?`; $('#yes').onclick = () => { $('#ask').close(); draft = null; save(h.id, () => col.doc(h.id).delete()); location.hash = 'heute'; toast(`${h.name} ist gelöscht`); }; $('#ask').showModal(); };
}
$('#no').onclick = () => $('#ask').close();

/* ---------- Anzeigen ---------- */
function render() {
  const hash = location.hash.slice(1) || 'heute', moved = hash !== shownHash, [view, id] = hash.split(/-(.*)/s);
  const h = id && habits?.find(h => h.id === id), isForm = view === 'neu' || view === 'bearbeiten';
  if (!habits) {
    if (status === 'off') $('#app').innerHTML = '<h1>Habit-Tracker</h1><section class="card"><p>Deine Habits lassen sich hier gerade nicht laden. Melde dich bei Claude an und öffne die App noch einmal.</p></section>';
    return;
  }
  if (!moved && view === 'sicherung') return; // eingefügten Text nicht löschen
  if (!moved && isForm && $('#f')) return; // laufende Eingabe nicht stören
  if (moved && shownHash !== null) { month = year = null; if (!draft?.keep) draft = null; }
  if (moved && (isForm || view === 'sicherung')) $('#toast').hidden = true; // sonst verdeckt der Hinweis den Speichern-Knopf
  if (moved) { slip = null; allSteps = false; causeDay = null; fact = view === 'habit' && h ? pickFact(h, h.kind === 'not' && marked(h, today())) : null; }
  if (draft) delete draft.keep;
  const active = document.activeElement, sel = active?.dataset?.cause ? `[data-cause="${active.dataset.cause}"]` : active?.dataset?.entry ? `[data-entry="${active.dataset.entry}"][data-day="${active.dataset.day}"]` : active?.dataset?.day ? `[data-toggle="${active.dataset.toggle}"][data-day="${active.dataset.day}"]` : active?.dataset?.month ? `[data-month="${active.dataset.month}"]` : active?.dataset?.year ? `[data-year="${active.dataset.year}"]` : null;
  const lost = id && !h;
  $('#app').innerHTML = lost ? '<h1>Nicht gefunden</h1><p class="mute">Dieses Habit gibt es nicht mehr.</p><a class="cta" href="#heute">Zur Übersicht</a>' : view === 'habit' ? detail(h) : view === 'statistik' ? stats() : view === 'sicherung' ? backup() : isForm ? form(h) : home();
  if (isForm && !lost) wireForm(h);
  const now = today(), on = h && marked(h, now), had = h && h.kind === 'time' ? minutes(h, now) : null;
  $('#bar').innerHTML = view === 'habit' && h?.kind === 'time' ? `<div class="foot"><button class="cta ${had === null ? '' : 'line'}" data-entry="${h.id}" data-day="${now}">${had === null ? 'Heute eintragen' : `Heute ${hm(had)} Std. ändern`}</button></div>`
    : view === 'habit' && h ? `<div class="foot"><button class="cta ${h.kind === 'not' ? (on ? '' : 'line') : on ? '' : 'line'}" data-toggle="${h.id}" data-day="${now}" aria-pressed="${on}">${h.kind === 'not' ? (on ? `Heute doch ${esc(h.label)}` : `Ich habe heute ${esc(h.past)}`) : on ? ic('check', 20) + 'Heute erledigt' : 'Heute abhaken'}</button></div>`
    : `<nav class="foot" aria-label="Bereiche"><div>${[['heute', 'list', 'Heute'], ['statistik', 'bars', 'Statistik'], ['neu', 'plus', 'Neu']].map(([v, i, t]) => `<a href="#${v}" ${v === view ? 'aria-current="page"' : ''}>${ic(i)}${t}</a>`).join('')}</div></nav>`;
  if (moved) { if (shownHash !== null) { scrollTo(0, 0); $('#app').focus({ preventScroll: true }); } shownHash = hash; }
  else if (sel) document.querySelector(sel)?.focus({ preventScroll: true });
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.act) return ACT[d.act]();
  if (d.toggle) { const h = habits.find(h => h.id === d.toggle); if (h && !(h.kind === 'not' && d.day < h.start)) toggle(h, d.day); }
  else if (d.entry) { const h = habits.find(h => h.id === d.entry); if (h) openEntry(h, d.day); }
  else if (d.cause) {
    const h = habits.find(h => location.hash === '#habit-' + h.id); if (!h) return;
    const old = h.causes?.[d.slip] || null, v = old === d.cause ? null : d.cause, put = v => save(h.id, () => col.doc(h.id).update({ causes: { [d.slip]: v } }));
    causeDay = d.slip; put(v); toast(v ? `Auslöser: ${v}` : 'Auslöser entfernt', () => put(old));
  }
  else if (d.pick) pick(b);
  else if (d.month) { const x = new Date(month[0], month[1] + +d.month, 1); month = [x.getFullYear(), x.getMonth()]; render(); }
  else if (d.year) { year += +d.year; render(); }
  else if (d.idea) { const n = b.textContent; draft = { kind: d.idea, name: n, label: words(n).label, start: today(), own: false, keep: true }; location.hash = 'neu'; }
});
function pick(b) {
  const h = habits.find(h => location.hash === '#habit-' + h.id); if (!h) return;
  document.querySelectorAll('.cols .sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel');
  $('#pick').textContent = pickText(h, b.dataset.pick);
}
document.addEventListener('pointerover', e => { const b = e.pointerType === 'mouse' && e.target.closest?.('[data-pick]:enabled'); if (b) pick(b); });
document.addEventListener('toggle', e => { if (e.target.id === 'steps') allSteps = e.target.open; }, true);
addEventListener('hashchange', render);
const newDay = () => { if (!document.hidden && lastDay !== today()) { lastDay = today(); if (habits) render(); } };
document.addEventListener('visibilitychange', newDay);
setInterval(newDay, 30000);

/* ---------- Start ---------- */
const hot = window.claude?.hot, snapshot = () => ({ draft, month, year, entry });
const read = s => s.docs.map(d => ({ ...d.data(), id: d.id })).filter(h => h.name && h.start).sort((a, b) => (a.n || 0) - (b.n || 0));
async function start(old = {}) {
  ({ draft = null, month = null, year = null } = old || {});
  let reopen = old?.entry;
  hot?.snapshot?.(snapshot);
  if (store) {
    store.onSnapshot(s => { habits = read(s); render(); });
    col = store;
    if (reopen) { entry = reopen; showEntry(); }
    return;
  }
  const note = t => $('#note').textContent = t;
  const timer = setTimeout(() => note('Deine Daten sind gerade nicht erreichbar. Die App versucht es weiter.'), 10000);
  const off = () => { clearTimeout(timer); status = 'off'; if (habits) note('Die Verbindung ist weg. Öffne die App noch einmal, bevor du etwas einträgst.'); else { note(''); render(); } };
  try {
    const [db, user] = await Promise.all([window.claude?.use('db'), window.claude?.use('user')]), uid = await user?.id();
    if (!db || !uid) return off();
    col = db.collection('data/users/' + uid);
    col.onSnapshot(s => {
      if (!s.metadata.fromCache) { clearTimeout(timer); note(''); }
      if (s.metadata.fromCache && s.empty && !habits) return; // leer und unbestätigt: abwarten
      habits = read(s);
      render();
      if (reopen) { entry = reopen; reopen = null; showEntry(); }
    }, off);
  } catch { off(); }
}
// Eine neue Version lädt im Hintergrund. Hat noch niemand getippt, erscheint sie sofort, sonst beim nächsten Öffnen.
if (store && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const sw = navigator.serviceWorker, had = !!sw.controller; let used = false;
  for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { used = true; }, { once: true, capture: true });
  sw.addEventListener('controllerchange', () => { if (had && !used) location.reload(); });
  sw.register('sw.js').catch(() => {});
}
hot?.ready ? hot.ready(start) : start(hot?.data);
}
