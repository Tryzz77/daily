(function () {
  const L = Logic, C = CONTENT, KEY = 'daily.v1', $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const GN = { morgen: 'Morgenroutine', tag: 'Tagsüber', abend: 'Abendroutine' }, GS = { morgen: 'Morgens', tag: 'Tagsüber', abend: 'Abends' }, SITS = .9;
  const IDEAS = [
    ['Glas Wasser trinken', 'nach dem Aufstehen', 'Drei Schlucke', 'morgen'], ['Bett machen', 'nach dem Aufstehen', 'Decke glatt ziehen', 'morgen'],
    ['10 Minuten lesen', 'vor dem Einschlafen', 'Eine Seite', 'abend'], ['Dehnen', 'nach dem Zähneputzen', 'Einmal strecken', 'morgen'],
    ['Sport', 'nach der Arbeit', '5 Kniebeugen', 'tag', 3], ['Rausgehen', 'nach dem Mittagessen', 'Einmal vor die Tür', 'tag'],
    ['Handy aus dem Schlafzimmer', 'vor dem Zähneputzen', 'Handy umdrehen', 'abend'], ['Meditieren', 'zum Kaffee', 'Drei Atemzüge', 'morgen']
  ];
  let st, tab = 'heute', wk = null, mon = null, canSave = true, picked = new Set([0, 2, 5]), editing = null, flow = null, memo = null, late = null, freq = null, rest = null, qf = null, qopen = null, qctx = null, tick = 0, many = null, openB = new Set(), pages = [], sorting = false, stamp = '';

  /* ---------- Speicher ---------- */
  try {
    const raw = localStorage.getItem(KEY);
    try { st = raw ? L.clean(JSON.parse(raw)) : L.empty(); }
    catch { localStorage.setItem(KEY + '.defekt', raw); st = L.empty(); }
  } catch { st = L.empty(); canSave = false; }
  function save() { L.tidy(st); try { localStorage.setItem(KEY, JSON.stringify(st)); canSave = true; } catch { canSave = false; } }
  /* Fotos liegen getrennt in IndexedDB, weil localStorage dafür zu klein ist. */
  const Photos = {
    db: null, keys: new Set(),
    open() { return this.db ||= new Promise((ok, no) => { const r = indexedDB.open('daily', 1); r.onupgradeneeded = () => r.result.createObjectStore('fotos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
    async run(mode, f) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('fotos', mode), q = f(t.objectStore('fotos')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); },
    async load() { try { this.keys = new Set(await this.run('readonly', s => s.getAllKeys())); } catch { } },
    get(k) { return this.run('readonly', s => s.get(k)); },
    async all() { const o = {}; for (const k of this.keys) o[k] = await this.get(k); return o; },
    async put(k, data) { await this.run('readwrite', s => s.put(data, k)); this.keys.add(k); },
    async del(k) { await this.run('readwrite', s => s.delete(k)); this.keys.delete(k); },
    async clear() { this.keys.clear(); try { await this.run('readwrite', s => s.clear()); } catch { } },
    /* Der Speicher hält nur Schlüssel. Ein Bild wird erst geholt, wenn es in Sicht kommt. */
    eye: 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { Photos.eye.unobserve(e.target); Photos.fill(e.target); } }), { rootMargin: '300px' }) : null,
    async fill(i) { try { const d = await this.get(i.dataset.ph); if (d) i.src = d; } catch { } },
    watch(root) { root.querySelectorAll('img[data-ph]:not([src])').forEach(i => this.eye ? this.eye.observe(i) : this.fill(i)); },
    async shrink(file) { const u = URL.createObjectURL(file); try { const i = new Image(); i.src = u; await i.decode(); const f = Math.min(1, 1200 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * f); c.height = Math.round(i.naturalHeight * f); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .78); } finally { URL.revokeObjectURL(u); } }
  };
  const photosReady = Photos.load();
  const day = k => st.days[k] || (st.days[k] = { h: {}, note: '', closed: false });
  const chal = id => C.DAILY.find(c => c.id === id) || C.WEEKLY.find(c => c.id === id) || { t: 'Challenge', tip: '', min: 10, area: 'koennen' };
  const skill = id => SKILLS.find(s => s.id === id), weeks = n => n === 1 ? '1 Woche' : n + ' Wochen', aim = (s, w) => w < s.w ? s.stages[w - 1] : s.goal;
  const newId = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const date = (k, o) => L.parse(k).toLocaleDateString('de-DE', o), long = k => date(k, { weekday: 'long', day: 'numeric', month: 'long' }), short = k => date(k, { weekday: 'short', day: 'numeric', month: 'numeric' });
  const dur = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 : ''}` : `${m} min`;
  const inWeek = (k, now) => k === now ? 'Heute' : k === L.addDays(now, 1) ? 'Morgen' : date(k, { weekday: 'long' });
  let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }
  const skyNow = () => L.skyAt();
  const seed = k => L.hash(k) % 900 + 3, skyOf = k => ['dawn', 'day', 'dusk'][L.hash('sky' + k) % 3];
  const isDone = h => !!day(L.today()).h[h.id], ORDER = { muss: 0, kann: 1, '': 2 };
  /* Heute dran, mit dem Freiwilligen am Schluss. In einer Pause ist alles freiwillig. */
  const need = h => isDone(h) || L.due(st, h, L.today()) === 'muss';
  const running = () => L.habitsOn(st, L.today());
  const habits = () => running().filter(h => isDone(h) || L.due(st, h, L.today())).map(h => [h, need(h) ? 0 : 1]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const QV = { 1: 'Frei geblieben', a: 'Anlass', x: 'Ausrutscher' };
  const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const rhythm = h => { const p = L.planOn(h, L.today()); return p.d ? p.d.map(i => DAYS[i]).join(', ') : p.n ? `${p.n}-mal pro Woche` : 'Täglich'; };
  const weekly = h => { const k = L.today(), p = L.planOn(h, k); return p.n ? `${L.countIn(st, h, L.monday(k), k)} von ${p.n} diese Woche` : ''; };
  const paused = () => L.pauseOn(st, L.today());
  const quits = () => L.quitsOn(st, L.today()), quit = id => st.quit.find(q => q.id === id);
  const freeDays = n => `${n} ${n === 1 ? 'freier Tag' : 'freie Tage'}`, euro = c => (c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: c % 100 && c < 10000 ? 2 : 0, minimumFractionDigits: c % 100 && c < 10000 ? 2 : 0 });
  /* Was sich an einem vergangenen Tag noch nachtragen lässt. */
  function gaps(k) {
    const d = st.days[k], c = d?.c, cur = st.sk.cur;
    return { c: c && !c.done, sk: !!(cur?.from && cur.from <= k && !cur.days.includes(k)), hs: L.habitsOn(st, k).filter(h => !d?.h[h.id] && L.due(st, h, k) === 'muss'), qs: L.quitsOn(st, k).filter(q => !q.d[k]) };
  }
  const askLate = () => { const k = L.addDays(L.today(), -1), f = L.firstDay(st); if (!f || st.days[k]?.asked) return false; const g = gaps(k); if (g.qs.length) return true; return !(k < f || st.days[k]?.closed || L.pauseOn(st, k)) && !!(g.c || g.sk || g.hs.length); };
  const lateRow = () => askLate() ? row('late', gaps(L.addDays(L.today(), -1)).c ? 'Gestern noch etwas erlebt?' : 'Wie war gestern?', '<em>Nachtragen</em>', `data-k="${L.addDays(L.today(), -1)}"`) : '';
  function quitRow() {
    const k = L.today(), qs = quits(), q = qs[0]; if (!q) return '';
    if (qs.length > 1) return row('quits', 'Ablegen', qs.every(x => x.d[k]) ? 'Notiert' : 'Heute offen');
    const e = q.ev.find(x => x.day === k); return row('quits', esc(q.name), q.d[k] ? QV[q.d[k]] : e ? 'Heute Anlass' : freeDays(L.quitStat(q, k).free));
  }

  /* ---------- Bild ---------- */
  let shown = '';
  function backdrop(kind, sd, v, k) {
    const bg = $('#bg'), key = kind + sd + k; bg.hidden = false;
    if (shown === key) return Scene.set(bg, v);
    shown = key; bg.style.background = Scene.tone(kind, L.season(k)); bg.replaceChildren(); bg._m = null;
    requestAnimationFrame(() => setTimeout(() => { if (shown !== key) return; Scene.mount(bg, kind, sd, L.season(k)); bg.querySelectorAll('.mist,.lamp').forEach(c => c.style.transition = 'none'); Scene.set(bg, v); bg.offsetHeight; bg.querySelectorAll('.mist,.lamp').forEach(c => c.style.transition = ''); }, 0));
  }

  /* ---------- Heute ---------- */
  const row = (a, l, r, x = '') => `<button class="row" data-a="${a}" ${x}><span>${l}</span><span>${r}</span></button>`;
  function start() {
    return `<div class="top"><p>Daily</p><h1>Womit fängst du an?</h1></div><div class="low"><p style="margin-bottom:16px">Such dir bis zu drei Habits aus. Den Rest bringt der Zufall: jeden Tag eine Challenge, jede Woche ein Erlebnis.</p>
    <div class="chips">${IDEAS.map((h, i) => `<button data-a="idea" data-i="${i}" aria-pressed="${picked.has(i)}">${h[0]}</button>`).join('')}</div>
    <button class="btn" style="margin-top:22px" data-a="begin">${picked.size ? 'Los geht’s' : 'Ohne Habits starten'}</button><button class="btn t" data-a="import">Ich habe eine Sicherung</button></div>`;
  }
  function ensure(k) {
    let ch = false;
    if (L.bigDue(st, k)) { st.big.cur = { id: L.pickBig(st, C, SKILLS, k), on: null, time: '', who: '' }; ch = true; }
    const d = day(k); if (!d.c && !L.pauseOn(st, k)) { d.c = { id: L.pick(st, C, SKILLS, k), ok: false, swapped: false, done: false, feel: null, text: '', good: null, first: false }; ch = true; }
    if (ch) save();
  }
  function pauseHome() {
    const k = L.today(), p = paused(), s = st.sk.cur && skill(st.sk.cur.id), hs = running(), n = hs.filter(isDone).length;
    return `<div class="top"><p>${long(k)}</p><h1>Du machst Pause.</h1><p class="tip">${p.to ? `Bis ${long(p.to)}. ` : ''}Nichts läuft dir weg, und nichts zählt als Aussetzer.</p></div><div class="low">
      ${lateRow()}${quitRow()}${hs.length ? row('list', 'Routinen, wenn du magst', n ? `${n} geschafft` : 'Freiwillig') : ''}${s && st.sk.cur.from ? row('sk', s.t, st.sk.cur.days.includes(k) ? 'Geübt' : 'Wartet') : ''}${row('evening', 'Was war heute gut?', day(k).note?.trim() ? 'Notiert' : 'Aufschreiben')}<button class="btn" data-a="pend">Ich bin wieder da</button><button class="btn t" data-a="pause">Pause ändern</button></div>`;
  }
  function heute() {
    if (paused()) return pauseHome();
    const k = L.today(), d = day(k), c = d.c, x = chal(c.id), b = st.big.cur, bx = b && chal(b.id), h = new Date().getHours(), hs = habits();
    const missed = L.bigMissed(st, k), bigNow = b && b.on === k, bigDone = st.big.log.find(l => l.ok && L.monday(l.to) === L.monday(k));
    let head, act;
    if (bigNow) {
      head = `<h1>${bx.t}</h1><p class="tip">${['Heute', b.time && b.time + ' Uhr', b.who && 'mit ' + esc(b.who)].filter(Boolean).join(', ')}</p>`;
      act = `<button class="btn" data-a="bigdone">Ich habe es erlebt</button><button class="btn t" data-a="big">Termin ändern</button>`;
    } else if (c.done) {
      head = `<h1>${c.text ? '„' + esc(c.text) + '“' : 'Geschafft.'}</h1><p class="tip">${x.t}</p>`;
      act = `<button class="btn o" data-a="cmemo">${c.text || c.good ? 'Erlebnis ansehen' : 'Kurz festhalten'}</button>`;
    } else {
      head = `<h1>${x.t}</h1><p class="tip">${c.ok ? 'Leg das Handy weg und mach es.' : x.tip}</p>`;
      act = c.ok ? `<button class="btn" data-a="cdone">Geschafft</button>` : `<button class="btn" data-a="cok">Ich bin dabei</button>`;
      if (!c.swapped) act += '<button class="btn t" data-a="cswap">Geht heute nicht</button>';
    }
    const cur = h >= 4 && h < 11 ? 'morgen' : h >= 11 && h < 17 ? 'tag' : 'abend', gs = L.GROUPS.filter(g => hs.some(y => y.group === g));
    const open = g => hs.some(y => y.group === g && !isDone(y) && need(y)), g = [cur, ...gs].find(z => gs.includes(z) && open(z)), inG = hs.filter(y => y.group === g && need(y)), n = hs.filter(isDone).length;
    const free = hs.find(y => !isDone(y));
    const rt = !running().length ? row('new', 'Habits', 'Anlegen') : g ? row('flow', GN[g], `${inG.filter(isDone).length} von ${inG.length}`, `data-g="${g}"`) : free ? row('flow', esc(free.name), weekly(free), `data-g="${free.group}"`) : row('list', 'Routinen', n ? `Alle ${n} geschafft` : 'Heute frei');
    const s = st.sk.cur && skill(st.sk.cur.id), q = s && st.sk.cur.from && L.skillState(st.sk.cur, s, k, st);
    const sk = !s ? row('skdraw', 'Skill-Challenge', '<em>Aufdecken</em>') : !q ? row('sk', s.t, '<em>Neu</em>') : row('sk', s.t, q.done >= q.total ? '<em>Zeit für den Beweis</em>' : q.left < 0 ? '<em>Zeit ist um</em>' : q.today ? 'Geübt' : `Tag ${q.no} von ${q.total}`);
    const bg = bigNow ? '' : missed ? row('bigask', bx.t, '<em>Hat es geklappt?</em>') : b ? row('big', bx.t, b.on ? `${inWeek(b.on, k)}${b.time ? ', ' + b.time : ''}` : '<em>Termin wählen</em>') : bigDone ? row('bmemo', chal(bigDone.id).t, 'Erlebt', `data-k="${bigDone.to}"`) : '';
    const noted = !!d.note?.trim();
    return `<div class="top"><p>${long(k)}</p>${head}</div><div class="low">${canSave ? '' : '<p class="note" style="margin-bottom:14px">Dein Browser speichert gerade nichts. Öffne Daily nicht im privaten Modus.</p>'}
      ${lateRow()}${bigNow && !c.done ? row('cinfo', x.t, c.ok ? 'Läuft' : 'Challenge') : ''}${rt}${(w => w ? row('wnext', 'Bereit für etwas Neues?', `<em>${esc(w.name.length > 16 ? w.name.slice(0, 15) + '…' : w.name)}</em>`) : '')(L.nextWish(st, k))}${quitRow()}${sk}${bg}${L.isSunday(k) ? row('tab', 'Wochenrückblick', 'Ansehen', 'data-v="woche"') : ''}${row('evening', 'Was war heute gut?', noted ? 'Notiert' : 'Tag abschließen')}${act}</div>`;
  }
  function ende() {
    const k = L.today(), v = L.view(st, k), n = v.lights.filter(Boolean).length, d = day(k);
    return `<div class="top"><p>${long(k)}</p><h1>Fertig für heute. Leg mich weg.</h1></div><div class="low">${d.note?.trim() ? `<p class="qt">„${esc(d.note)}“</p>` : ''}<p style="margin:14px 0 6px">${n ? (n === 1 ? 'Ein Licht brennt' : `${['', '', 'Zwei', 'Drei'][n]} Lichter brennen`) + ' in deinem Bild.' : 'Morgen kommt ein neuer Berg.'}</p><button class="btn t" data-a="reopen">Noch etwas nachtragen</button></div>`;
  }

  /* ---------- Woche ---------- */
  const CHEV = '<i class="chev" aria-hidden="true"></i>';
  /* Eine Zeile, die weiterführt */
  const nav = (a, l, r, sub, x = '') => `<button class="row nx" data-a="${a}" ${x}><span>${l}${sub ? `<small>${sub}</small>` : ''}</span>${r ? `<span class="mute">${r}</span>` : ''}${CHEV}</button>`;
  const to = (p, l, r, sub, id) => nav('page', l, r, sub, `data-v="${p}"${id ? ` data-id="${id}"` : ''}`);
  const thisWeek = () => wk || L.monday(L.today()), wdays = m => [0, 1, 2, 3, 4, 5, 6].map(i => L.addDays(m, i)), upTo = m => { const e = L.addDays(m, 6), n = L.today(); return e < n ? e : n; };
  const span = m => `${date(m, { day: 'numeric', month: 'short' })} bis ${date(L.addDays(m, 6), { day: 'numeric', month: 'short' })}`;
  const livedIn = m => L.lived(st, C, SKILLS).filter(l => l.day >= m && l.day <= L.addDays(m, 6));
  const SAY = { d: 'geschafft', m: 'zum Teil', x: 'ausgelassen', o: 'offen', f: 'frei', z: 'kommt noch', s: 'Ausrutscher', '': 'noch nicht dabei' };
  const mk = c => `<i class="mk ${c || 'n'}"></i>`;
  function woche() {
    const now = L.today(), m = thisWeek(), end = L.addDays(m, 6), ds = wdays(m), upto = upTo(m), cur = m === L.monday(now), seen = new Set();
    const hs = st.habits.filter(h => h.from <= end && (!h.to || h.to > m) && (!h.calm || h.calm > m)), qs = st.quit.filter(q => q.from <= end && (!q.to || q.to > m));
    const line = (a, id, name, cs, cls = '', x = '') => { cs.forEach(c => seen.add(c)); return `<tr class="${cls}" data-a="${a}" data-id="${id}"><th scope="row"><button data-a="${a}" data-id="${id}" ${x}><span>${esc(name)}</span></button></th>${cs.map((c, i) => `<td class="${ds[i] === now ? 'now' : ''}"><span role="img" aria-label="${DAYS[i]}: ${SAY[c]}">${mk(c)}</span></td>`).join('')}</tr>`; };
    const one = (h, cls) => line('habit', h.id, h.name, ds.map(k => L.cell(st, h, k, now)), cls);
    const unit = u => { if (!u.b || u.hs.length < 2) return one(u.hs[0]); const o = openB.has(u.b.id); return line('bopen', u.b.id, u.b.name, ds.map(k => L.cellOf(st, u.hs, k, now)), o ? 'bu op' : 'bu', `aria-expanded="${o}"`) + (o ? u.hs.map(h => one(h, 'in')).join('') : ''); };
    const qc = (q, k) => k < q.from || (q.to && k >= q.to) ? '' : k > now ? 'z' : ({ 1: 'd', a: 'm', x: 's' })[q.d[k]] || 'o';
    const parts = [...L.GROUPS.map(g => [GS[g], L.units(st, hs.filter(h => h.group === g)).map(unit).join('')]), ['Ablegen', qs.map(q => line('qopen', q.id, q.name, ds.map(k => qc(q, k)))).join('')]].filter(p => p[1]);
    const table = parts.length ? `<table class="tb"><thead><tr><td></td>${ds.map((k, i) => `<th scope="col" class="${k === now ? 'now' : ''}"><button data-a="bday" data-k="${k}" aria-label="${long(k)} nachtragen" ${k > now || k < (L.firstDay(st) || now) ? 'disabled' : ''}>${DAYS[i]}</button></th>`).join('')}</tr></thead>${parts.map(([t, r]) => `<tbody><tr class="gr"><th colspan="8" scope="rowgroup">${t}</th></tr>${r}</tbody>`).join('')}</table>
      <div class="leg">${['d', 'm', 'x', 'o', 'f', 's'].filter(c => seen.has(c)).map(c => `<span>${mk(c)}${SAY[c]}</span>`).join('')}</div><p class="mute" style="margin-top:10px">Tipp auf eine Zeile für mehr oder oben auf einen Tag, um etwas nachzutragen.</p>` : '<p class="mute">In dieser Woche gibt es keine Habits.</p>';
    const calm = cur ? st.habits.filter(h => h.calm && !h.to && (h.check || h.calm) <= L.addDays(now, -7)) : [], sits = cur && hs.find(h => !h.calm && L.strength(st, h, now) >= SITS);
    const lv = livedIn(m), cp = L.compass(st, C, SKILLS, upto), min = Math.min(...Object.values(cp)), low = Object.keys(cp).filter(a => cp[a] === min), sc = st.screen[m];
    const hint = !Object.values(cp).some(Boolean) ? 'Noch leer' : low.length === Object.keys(cp).length ? 'Ausgeglichen' : low.length > 1 ? `${low.length} Bereiche ${min ? 'selten' : 'fehlen'}` : `${C.AREAS[low[0]]} ${min ? 'selten' : 'fehlt'}`;
    return `<div class="top head"><button class="arr" data-a="wk" data-n="-7" aria-label="Woche zurück" ${m <= L.addDays(L.monday(L.firstDay(st) || now), -7) ? 'disabled' : ''}>‹</button><div style="text-align:center"><h2>${cur ? 'Diese Woche' : 'Woche'}</h2><p class="mute">${span(m)}</p></div><button class="arr" data-a="wk" data-n="7" aria-label="Woche vor" ${end >= now ? 'disabled' : ''}>›</button></div><div class="pg">
    ${calm.map(h => `<div class="note"><p><b>${esc(h.name)}</b> läuft allein. Klappt es noch?</p><div class="seg" style="grid-template-columns:1fr 1fr;margin-top:12px"><button data-a="calmok" data-id="${h.id}">Ja</button><button data-a="calmback" data-id="${h.id}">Nicht mehr</button></div></div>`).join('')}
    <div style="margin-top:18px">${table}</div>${sits ? `<div class="note"><p><b>${esc(sits.name)}</b> sitzt. Machst du es schon, ohne daran zu denken?</p><button class="btn o" data-a="habit" data-id="${sits.id}">Ansehen</button></div>` : ''}
    <section><h3>Außerdem in dieser Woche</h3>${to('lived', lv.length ? lv.length === 1 ? 'Ein Erlebnis' : `${lv.length} Erlebnisse` : 'Noch nichts erlebt', '', lv.length ? `Zuletzt: ${title(lv[0])}` : 'Das wird sich ändern.')}${to('compass', 'Kompass', hint)}${to('screen', 'Bildschirmzeit', sc == null ? '<em>Eintragen</em>' : `${dur(sc)} am Tag`)}</section></div>`;
  }

  /* ---------- Unterseiten von Woche und Mehr ---------- */
  const page = (t, sub, html, extra = '') => { const p = pages.at(-2), up = p ? PAGES[p.p].name(p.id) : tab === 'woche' ? thisWeek() === L.monday(L.today()) ? 'Diese Woche' : 'Woche' : 'Mehr'; return `<div class="top"><div class="head"><button class="back" data-a="back"><i class="chev" aria-hidden="true"></i><span>${esc(up)}</span></button>${extra}</div><h2 style="margin-top:8px;overflow-wrap:anywhere">${t}</h2>${sub ? `<p class="mute" style="margin-top:4px">${sub}</p>` : ''}</div><div class="pg">${html}</div>`; };
  const alive = id => st.habits.find(h => h.id === id), bundle = id => st.bundles.find(b => b.id === id), inB = id => st.habits.filter(h => !h.to && h.b === id);
  const hrow = h => { const r = rhythm(h); return nav('habit', esc(h.name), h.calm ? 'Läuft allein' : r === 'Täglich' ? '' : r.replace('-mal pro Woche', '× pro Woche'), '', `data-id="${h.id}"`); };
  const PAGES = {
    habit: { name: id => alive(id)?.name, ok: alive, html(id) {
      const h = alive(id), now = L.today(), m = thisWeek(), ds = wdays(m), upto = upTo(m), f = Math.round(L.strength(st, h, upto) * 100), was = h.from < m ? Math.round(L.strength(st, h, L.addDays(m, -1)) * 100) : null, d = was == null ? 0 : f - was, p = L.planOn(h, upto), goal = L.weekGoal(st, h, upto), cur = m === L.monday(now);
      const days = ds.map((k, i) => { const c = L.cell(st, h, k, now); return `<button data-a="past" data-id="${id}" data-k="${k}" class="${c} ${k === now ? 'now' : ''}" aria-pressed="${c === 'd' || c === 'm'}" aria-label="${long(k)}: ${SAY[c]}" ${c === '' || c === 'z' ? 'disabled' : ''}>${DAYS[i]}<span>${+k.slice(8)}.</span></button>`; }).join('');
      return page(esc(h.name), [GS[h.group], h.to ? 'beendet' : h.calm ? 'läuft von allein' : rhythm(h).replace('Täglich', 'täglich'), h.b && bundle(h.b) && `Bündel „${esc(bundle(h.b).name)}“`].filter(Boolean).join(', '),
        `<section><h3>${cur ? 'Diese Woche' : span(m)}</h3><p class="mute" style="margin-top:2px">${p.n ? `${L.countIn(st, h, m, L.addDays(m, 6))}${goal ? ` von ${goal}` : '-mal'} geschafft. ` : ''}Vergessen abzuhaken? Tipp auf den Tag.</p><div class="wk big">${days}</div></section>
        <section><div class="head" style="align-items:baseline"><h3>Festigkeit</h3><span class="num">${f}</span></div><div class="fest"><i style="width:${f}%"></i></div><p class="mute" style="margin-top:10px">${was == null ? '' : d ? `${Math.abs(d)} ${d > 0 ? 'mehr' : 'weniger'} als in der Woche davor. ` : 'So fest wie in der Woche davor. '}${f >= SITS * 100 ? '' : 'Ab 90 sitzt der Habit.'}</p>
        ${f >= SITS * 100 && !h.calm && !h.to && cur ? `<div class="note"><p>Das sitzt. Machst du es schon, ohne daran zu denken? Dann wird Platz für etwas Neues, und Daily fragt nur noch einmal pro Woche nach.</p><button class="btn o" data-a="calm" data-id="${id}">Läuft von allein</button></div>` : ''}</section>
        ${h.to ? '' : `<section><h3>Einstellungen</h3>${[['Wie oft', rhythm(h)], ['Wann', esc(h.anchor) || 'Offen'], ['Kleine Version', esc(h.mini) || 'Keine']].map(([l, r]) => nav('edit', l, r, '', `data-id="${id}"`)).join('')}</section>`}`);
    } },
    lived: { name: () => 'Erlebt', html() { const lv = livedIn(thisWeek()); return page('Erlebt', span(thisWeek()), `<div style="margin-top:22px">${lv.length ? lived(lv) : '<p>Noch nichts. Das wird sich ändern.</p>'}</div>`); } },
    compass: { name: () => 'Kompass', html() { const cp = L.compass(st, C, SKILLS, upTo(thisWeek())), v = Object.values(cp), top = Math.max(...v, 1), low = Math.min(...v), sum = v.reduce((a, b) => a + b, 0);
      return page('Kompass', 'Deine Erlebnisse in vier Wochen. Wo wenig ist, zieht der Zufall öfter.', `<div style="margin-top:24px">${Object.entries(C.AREAS).map(([a, t]) => `<div class="bar ${sum && cp[a] === low ? 'lo' : ''}"><span>${t}</span><div><i style="width:${cp[a] / top * 100}%"></i></div><span>${cp[a]}</span></div>`).join('')}</div>`); } },
    screen: { name: () => 'Bildschirmzeit', html() { const m = thisWeek(), sc = st.screen[m], prev = st.screen[L.addDays(m, -7)], max = Math.max(sc || 0, prev || 0, 1), sb = (t, v) => v == null ? '' : `<div class="bar s"><span>${t}</span><div><i style="width:${v / max * 100}%"></i></div><span>${dur(v)}</span></div>`;
      return page('Bildschirmzeit am Tag', span(m), `<div style="margin-top:24px">${sb('Vorwoche', prev)}${sb(m === L.monday(L.today()) ? 'Jetzt' : 'Woche', sc)}</div>${sc != null && prev != null && prev > sc ? `<p style="margin-top:10px">${dur((prev - sc) * 7)} in dieser Woche zurückgewonnen.</p>` : ''}
        <div class="seg" style="align-items:end;margin-top:4px"><div><label for="sh">Stunden</label><input id="sh" inputmode="numeric" maxlength="2" value="${sc == null ? '' : Math.floor(sc / 60)}"></div><div><label for="sm">Minuten</label><input id="sm" inputmode="numeric" maxlength="2" value="${sc == null ? '' : sc % 60}"></div><button style="min-height:52px" data-a="screen">Eintragen</button></div><p class="mute" style="margin-top:14px">Den Durchschnitt findest du auf dem iPhone unter Einstellungen, Bildschirmzeit.</p>`); } },
    habits: { name: () => 'Habits', html() {
      const live = st.habits.filter(h => !h.to), many = live.length > 1, item = (h, up) => `<div class="row"><span>${esc(h.name)}</span>${up ? upBtn(h) : ''}</div>`;
      return page('Habits', '', L.GROUPS.map(g => { const us = L.units(st, live.filter(h => h.group === g)); return us.length ? `<p class="lb grp">${GS[g]}</p>${us.map((u, i) => sorting ? u.b ? `<div class="row"><span>${esc(u.b.name)}</span>${i ? upBtn(u.b) : ''}</div><div class="bun">${u.hs.map(item).join('')}</div>` : item(u.hs[0], i) : u.b ? to('bundle', esc(u.b.name), u.hs.length, u.hs.map(h => esc(h.name)).join(', '), u.b.id) : hrow(u.hs[0])).join('')}` : ''; }).join('') + `${live.length ? '' : '<p style="margin-top:20px">Noch keine Habits. Fang mit einem kleinen an.</p>'}${sorting ? '' : '<button class="btn o" style="margin-top:24px" data-a="add">Hinzufügen</button>'}`, many ? `<button class="lnk" data-a="sort" aria-pressed="${sorting}">${sorting ? 'Fertig' : 'Ordnen'}</button>` : '');
    } },
    bundle: { name: id => bundle(id)?.name, ok: id => bundle(id) && inB(id).length, html(id) { const b = bundle(id); return page(esc(b.name), ['Bündel', GS[b.group], esc(b.anchor)].filter(Boolean).join(', '), `<div style="margin-top:22px">${inB(id).map(hrow).join('')}</div><button class="btn o" style="margin-top:24px" data-a="bedit" data-id="${id}">Bündel ändern</button>`); } },
    wish: { name: () => 'Warteliste', ok: () => st.wish.length, html: () => page('Warteliste', 'Drei Habits bauen gleichzeitig auf. Läuft einer, schlägt Daily den nächsten vor.', `<div style="margin-top:22px">${st.wish.map(w => nav('wopen', esc(w.name), GS[w.group], w.b ? esc(bundle(w.b)?.name) : '', `data-id="${w.id}"`)).join('')}</div><button class="btn o" style="margin-top:24px" data-a="wall">Alle jetzt starten</button>`) },
    quit: { name: () => 'Ablegen', html() { const now = L.today(), l = st.quit.filter(q => !q.to); return page('Ablegen', l.length ? '' : 'Etwas, das du lassen oder nur noch selten tun willst, zum Beispiel Rauchen oder Alkohol.', `<div style="margin-top:22px">${l.map(q => nav('qopen', esc(q.name), q.from > now ? '' : freeDays(L.quitStat(q, now).free), q.from > now ? `Ab ${long(q.from)}` : q.mode === 'nie' ? 'Ganz aufhören' : 'Nur zu Anlässen', `data-id="${q.id}"`)).join('')}</div><button class="btn o" style="margin-top:24px" data-a="qnew">Etwas ablegen</button>`); } },
    pause: { name: () => 'Pause', html() { const p = paused(); return page('Pause', '', `<p style="margin-top:16px">${p ? `Du machst Pause${p.to ? ' bis ' + long(p.to) : ''}.` : 'Krank, im Urlaub oder einfach zu viel los? In einer Pause zählt nichts als Aussetzer.'}</p>${p ? '<button class="btn o" style="margin-top:22px" data-a="pend">Pause beenden</button>' : ''}<button class="btn ${p ? 't' : 'o'}" ${p ? '' : 'style="margin-top:22px"'} data-a="pause">${p ? 'Pause ändern' : 'Pause machen'}</button>`); } },
    backup: { name: () => 'Sicherung', html: () => page('Sicherung', `Letzte Sicherung: ${st.backup ? date(st.backup, { day: 'numeric', month: 'long', year: 'numeric' }) : 'noch keine'}`, '<p style="margin-top:16px">Deine Einträge und Fotos liegen nur auf diesem Gerät. Speichere ab und zu eine Datei, zum Beispiel in „Dateien“.</p><button class="btn o" style="margin-top:22px" data-a="export">Sicherung speichern</button><button class="btn t" data-a="import">Sicherung einspielen</button>') },
    how: { name: () => 'So funktioniert Daily', html: () => page('So funktioniert Daily', '', `<div class="txt"><p>Morgens siehst du eine Challenge für den Tag. Einmal pro Woche zieht der Zufall ein größeres Erlebnis, du legst nur fest, wann und mit wem. Dazu lernst du einen Skill in 1 bis 3 Wochen.</p><p>Tauschen geht nur, wenn etwas wirklich nicht möglich ist. Deine Rückmeldung bestimmt, wie viel dir der Zufall beim nächsten Mal zutraut.</p><p>Das Bild ist dein Tag. Routinen und dein Satz am Abend lichten den Nebel. In den drei Hütten brennt Licht, wenn du die Challenge geschafft, deinen Skill geübt oder das Erlebnis der Woche erlebt hast. Tageslicht und Jahreszeit laufen draußen mit.</p><p class="mute">Ein Tag endet bei Daily erst um 4 Uhr morgens.</p></div>`) },
    home: { name: () => 'Home-Bildschirm', html: () => page('Auf den Home-Bildschirm', '', '<p style="margin-top:16px">Öffne Daily in Safari, tippe auf das Teilen-Symbol und dann auf „Zum Home-Bildschirm“. Die App dort hat ihren eigenen Speicher.</p>') }
  };
  /* Zeigt die oberste Unterseite. Gibt es ihren Inhalt nicht mehr, geht es eine Ebene zurück. */
  function sub() { while (pages.length) { const p = pages.at(-1), q = PAGES[p.p]; if (!q.ok || q.ok(p.id)) return q.html(p.id); pages.pop(); } return ''; }
  const qgrid = (q, ds) => `<div class="wk">${ds.map(k => { const v = q.d[k], now = L.today(), off = k > now || k < q.from || (q.to && k >= q.to); return `<button data-a="qday" data-id="${q.id}" data-k="${k}" class="${v === 1 ? 'd' : v === 'a' ? 'm' : v ? 'x' : ''} ${k === now ? 'now' : ''}" aria-label="${esc(q.name)}, ${long(k)}: ${v ? QV[v] : 'offen'}" ${off ? 'disabled' : ''}>${date(k, { weekday: 'short' }).slice(0, 2)}</button>`; }).join('')}</div>`;
  const pkey = l => (l.kind === 'c' ? 'c-' : 'b-') + l.day, title = l => l.kind === 's' ? skill(l.id)?.t || 'Skill' : chal(l.id).t;
  const lived = list => `<ul class="lst">${list.map(l => { const p = Photos.keys.has(pkey(l)); return `<li><div><p class="mute">${date(l.day, { weekday: 'short', day: 'numeric', month: 'long' })}${l.kind === 's' ? `, ${l.days.length ? `gelernt in ${l.days.length + (l.b || 0)} ${l.days.length + (l.b || 0) === 1 ? 'Einheit' : 'Einheiten'}` : 'gekonnt'}` : ''}${l.who ? ', mit ' + esc(l.who) : ''}${l.first ? ', zum ersten Mal' : ''}</p><p>${title(l)}</p>${l.text ? `<q>${esc(l.text)}</q>` : ''}</div>${p && l.kind !== 's' ? `<img data-ph="${pkey(l)}" alt="Dein Foto" decoding="async">` : ''}</li>`; }).join('')}</ul>`;

  /* ---------- Album ---------- */
  const mDays = m => { const n = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), f = L.firstDay(st) || L.today(); return Array.from({ length: n }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`).filter(k => k >= f); };
  function album() {
    const now = L.today(), m = mon || now.slice(0, 7), ds = mDays(m), all = L.lived(st, C, SKILLS), lv = all.filter(l => l.day.slice(0, 7) === m);
    const best = lv.find(l => l.text && l.good === 3) || lv.find(l => l.text);
    return `<div class="top head"><button class="arr" data-a="mon" data-n="-1" aria-label="Monat zurück" ${m <= (L.firstDay(st) || now).slice(0, 7) ? 'disabled' : ''}>‹</button><div style="text-align:center"><h2>${date(m + '-01', { month: 'long' })}</h2><p class="mute">${m.slice(0, 4)}</p></div><button class="arr" data-a="mon" data-n="1" aria-label="Monat vor" ${m >= now.slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <div class="pano" id="pano"><div>${ds.map(k => `<button data-a="show" data-k="${k}" aria-label="${long(k)}" ${k > now ? 'disabled' : ''}></button>`).join('')}</div></div>
    <div class="pg"><p class="mute">Jeder Streifen ist ein Tag. Erledigte Routinen lichten den Nebel, jedes Erlebnis ist ein Licht.</p>
    <div class="stats"><div><b>${lv.length}</b>${lv.length === 1 ? 'Erlebnis' : 'Erlebnisse'}</div><div><b>${lv.filter(l => l.first).length}</b>zum ersten Mal</div><div><b>${lv.filter(l => l.good === 3).length}</b>sehr gutgetan</div></div>
    ${best ? `<p class="qt" style="font-size:27px;margin-top:34px">„${esc(best.text)}“</p>` : ''}
    <section><h3>Was du erlebt hast</h3>${lv.length ? lived(lv) : '<p class="mute">Dein erstes Erlebnis in diesem Monat landet hier.</p>'}</section></div>`;
  }
  /* Jeder Monat hat im Album sein eigenes Licht. */
  const MOOD = ['dawn', 'day', 'dawn', 'day', 'dawn', 'day', 'dusk', 'dusk', 'dawn', 'day', 'dusk', 'day'];
  function paintPano() { const m = mon || L.today().slice(0, 7), now = L.today(); setTimeout(() => { const e = $('#pano'); if (!e || e.querySelector('canvas')) return; const ds = mDays(m); e.prepend(Scene.pano(MOOD[+m.slice(5) - 1], seed(m), L.season(ds[0]), L.season(ds[ds.length - 1]), ds.map(k => k > now ? null : L.view(st, k)))); }, 0); if ($('#pano')) $('#pano').style.minHeight = $('#pano').clientWidth * 560 / 960 + 'px'; }

  /* ---------- Mehr ---------- */
  const upBtn = x => `<button class="arr" data-a="up" data-id="${x.id}" aria-label="${esc(x.name)} nach oben">↑</button>`;
  const ago = k => { const n = L.diff(k, L.today()); return n <= 0 ? 'Heute' : n === 1 ? 'Gestern' : `Vor ${n} Tagen`; };
  function mehr() {
    const inApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone, live = st.habits.filter(h => !h.to), qs = st.quit.filter(q => !q.to), p = paused(), names = l => l.map(x => esc(x.name)).join(', ');
    return `<div class="top"><h2>Mehr</h2></div><div class="pg menu"><section>${to('habits', 'Habits', live.length || '', 'Ändern, ordnen, neu anlegen')}${st.wish.length ? to('wish', 'Warteliste', st.wish.length, names(st.wish)) : ''}${to('quit', 'Ablegen', qs.length || '', qs.length ? names(qs) : 'Etwas lassen oder seltener tun')}</section>
    <section>${to('pause', 'Pause', p ? p.to ? `Bis ${short(p.to)}` : 'An' : 'Aus')}${to('backup', 'Sicherung', st.backup ? ago(st.backup) : 'Noch keine')}</section>
    <section>${to('how', 'So funktioniert Daily')}${inApp || framed() ? '' : to('home', 'Auf den Home-Bildschirm')}${nav('wipe', '<span style="color:var(--red)">Alles löschen</span>')}</section><p class="mute" style="margin-top:24px">Version 0.8</p></div>`;
  }
  const framed = () => { try { return window.top !== window; } catch { return true; } };

  /* ---------- Zeichnen ---------- */
  function render() {
    const act = document.activeElement, id = act?.id, a = act?.dataset?.a, sel = a && `[data-a="${a}"]${['id', 'k', 'v', 'i', 'n'].map(x => act.dataset[x] ? `[data-${x}="${CSS.escape(act.dataset[x])}"]` : '').join('')}`;
    const app = $('#app'), k = L.today(), closed = st.ready && st.days[k]?.closed && tab === 'heute', home = !st.ready || tab === 'heute';
    if (st.ready) ensure(k);
    app.className = home ? 'home' : '';
    app.innerHTML = !st.ready ? start() : (closed ? ende() : (pages.length && sub()) || { heute, woche, album, mehr }[tab]()) + `<nav aria-label="Bereiche"><div>${[['heute', 'Heute'], ['woche', 'Woche'], ['album', 'Album'], ['mehr', 'Mehr']].map(([t, n]) => `<button data-a="tab" data-v="${t}" ${tab === t ? 'aria-current="page"' : ''}><span>${n}</span></button>`).join('')}</div></nav>`;
    $('#bg').className = closed ? 'end' : '';
    if (home) backdrop(skyNow(), st.ready ? seed(k) : 5, st.ready ? L.view(st, k) : { clear: 1, lights: [1, 0, 0] }, k); else $('#bg').hidden = true;
    if (tab === 'album' && st.ready) paintPano();
    Photos.watch(app); stamp = k + skyNow();
    const f = $('#dlg').hidden && (id ? document.getElementById(id) : sel && app.querySelector(sel)); if (f) f.focus({ preventScroll: true });
  }

  /* ---------- Dialoge ---------- */
  let back;
  let shownDlg = ''; function dialog(html, label, full) { back = back || document.activeElement; const e = $('#dlg'), y = e.hidden || shownDlg !== label ? 0 : e.scrollTop; shownDlg = label; clearInterval(tick); $('#toast').classList.remove('on'); e.className = full ? 'full' : ''; document.body.classList.toggle('full', !!full); e.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">${html}</div>`; e.hidden = false; e.scrollTop = y; Photos.watch(e); $('#app').inert = true; document.body.style.overflow = 'hidden'; e.firstChild.focus({ preventScroll: true }); }
  function shut() { $('#dlg').hidden = true; $('#dlg').innerHTML = ''; $('#app').inert = false; document.body.classList.remove('full'); document.body.style.overflow = ''; editing = flow = memo = late = qopen = qctx = qf = many = null; clearInterval(tick); const d = back?.dataset; const t = back?.isConnected ? back : d?.a && $(`#app [data-a="${d.a}"]${d.id ? `[data-id="${CSS.escape(d.id)}"]` : ''}`); t?.focus({ preventScroll: true }); back = null; }
  const ask = (t, p, b, a, bad) => dialog(`<h2>${t}</h2><p style="margin-top:10px">${p}</p><button class="btn ${bad ? 'bad' : ''}" data-a="${a}">${b}</button><button class="btn t" data-a="shut">Abbrechen</button>`, t);
  const why = (t, a, list) => dialog(`<h2>Warum geht es nicht?</h2><p style="margin-top:10px">${t}</p>${list.map(x => `<button class="btn o" data-a="${a}">${x}</button>`).join('')}<button class="btn t" data-a="shut">Ich versuche es doch</button>`, 'Warum geht es nicht?');

  /* Routine: immer nur der nächste Schritt */
  function step() {
    const k = L.today(), all = habits().filter(h => h.group === flow.g), hs = all.filter(need), unit = L.units(st, all).find(u => u.hs.some(h => !isDone(h) && !flow.skip.has(h.id))), h = unit?.hs[0], n = hs.filter(isDone).length;
    const bar = `<div class="seqb" role="img" aria-label="${n} von ${hs.length} geschafft">${hs.map(x => `<i class="${isDone(x) ? 'd' : ''}"></i>`).join('')}</div>`;
    if (!h) { const more = L.GROUPS.some(g => g !== flow.g && habits().some(x => x.group === g && !isDone(x) && need(x)));
      return dialog(`${bar}<p style="margin-top:30px">${GN[flow.g]}</p><h2>${n === hs.length ? 'Alles geschafft. Leg mich weg.' : 'Für jetzt fertig. Leg mich weg.'}</h2><div class="push"><button class="btn" data-a="shut">Schließen</button>${more || n < hs.length ? '<button class="btn t" data-a="list">Alle Routinen zeigen</button>' : ''}</div>`, GN[flow.g], 1); }
    flow.now = unit.hs.filter(x => !isDone(x)).map(x => x.id);
    if (unit.b && unit.hs.length > 1) { const rest = flow.now.length, some = rest < unit.hs.length;
      return dialog(`${bar}<p style="margin-top:30px">${esc(unit.b.anchor) || GN[flow.g]}</p><h2 style="margin-bottom:22px">${esc(unit.b.name)}</h2>${unit.hs.map(x => habRow(x)).join('')}<div class="push"><button class="btn" data-a="fall">${some ? 'Rest erledigt' : 'Alle erledigt'}</button><button class="btn t" data-a="fskip">${some ? 'Weiter' : 'Später'}</button><button class="btn t" data-a="list">Alle Routinen zeigen</button></div>`, unit.b.name, 1); }
    const slip = h.mini && L.slipped(st, h, k), did = `<button class="btn ${slip ? 'o' : ''}" data-a="fdone">Erledigt</button>`, mini = h.mini ? `<button class="btn ${slip ? '' : 'o'}" data-a="fmini">${esc(h.mini)}</button>` : '';
    dialog(`${bar}<p style="margin-top:30px">${esc(h.anchor) || GN[flow.g]}</p><h2>${esc(h.name)}</h2>${weekly(h) ? `<p style="margin-top:12px">${weekly(h)}</p>` : ''}${slip ? '<p style="margin-top:16px;color:var(--gold)">Beim letzten Mal fiel es aus. Heute reicht die kleine Version.</p>' : ''}<div class="push">${slip ? mini + did : did + mini}<button class="btn t" data-a="fskip">${need(h) ? 'Später' : 'Heute nicht'}</button><button class="btn t" data-a="list">Alle Routinen zeigen</button></div>`, h.name, 1);
  }
  function habRow(x) {
    const v = day(L.today()).h[x.id], off = !v && !L.due(st, x, L.today()) && !paused(), sub = v === 'mini' ? esc(x.mini) : [weekly(x) || (off ? 'Heute frei' : ''), x.mini && !v && L.slipped(st, x, L.today()) ? 'heute reicht klein' : '', esc(x.anchor)].filter(Boolean).join(', ');
    return `<div class="hab"><button class="chk" data-a="hab" data-id="${x.id}" aria-pressed="${!!v}"><i class="tick"></i><span>${esc(x.name)}${sub ? `<small>${sub}</small>` : ''}</span></button>${x.mini && !v ? `<button class="pill" data-a="mini" data-id="${x.id}" aria-label="Kleine Version: ${esc(x.mini)}">Klein</button>` : ''}</div>`;
  }
  function listDialog() {
    const today = habits(), hs = [...today, ...running().filter(x => !today.includes(x))];
    dialog(`<h2>Routinen</h2>${L.GROUPS.map(g => { const l = hs.filter(x => x.group === g); return l.length ? `<h3 style="margin:26px 0 10px">${GN[g]}</h3>${L.units(st, l).map(u => u.b ? `<div class="bun"><div class="head"><span>${esc(u.b.name)}</span>${u.hs.every(isDone) ? '' : `<button class="pill" data-a="ball" data-id="${u.b.id}" aria-label="${esc(u.b.name)}: alle erledigt">Alle</button>`}</div>${u.hs.map(habRow).join('')}</div>` : habRow(u.hs[0])).join('')}` : ''; }).join('')}<button class="btn" style="margin-top:24px" data-a="shut">Fertig</button><button class="btn t" data-a="new">Neuer Habit</button>`, 'Routinen');
  }

  /* Erlebnis der Woche */
  function bigDialog() {
    const b = st.big.cur, x = chal(b.id), k = L.today();
    dialog(`<p class="mute">Erlebnis der Woche, ${C.AREAS[x.area]}, etwa ${x.h} Stunden</p><h2 style="margin-top:6px">${x.t}</h2><p style="margin-top:12px">${x.tip}</p>
    <p class="lb">Wann?</p><div class="chips" role="group" aria-label="Tag">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => L.addDays(k, i)).filter(d => !L.pauseOn(st, d)).map(d => `<button data-a="bon" data-k="${d}" aria-pressed="${b.on === d}">${d === k ? 'Heute' : short(d)}</button>`).join('')}</div>
    <div class="seg" style="grid-template-columns:1fr 1.5fr"><div><label for="bt">Uhrzeit</label><input id="bt" type="time" value="${esc(b.time)}"></div><div><label for="bw">Mit wem?</label><input id="bw" maxlength="60" value="${esc(b.who)}" placeholder="Gern auch allein" autocomplete="off"></div></div>
    <button class="btn" style="margin-top:22px" data-a="bset">Termin steht</button><button class="btn t" data-a="bno">Das geht bei mir nicht</button>`, x.t);
  }
  function keepBig() { const b = st.big.cur; if (b && $('#bt')) { b.time = /^\d\d:\d\d$/.test($('#bt').value) ? $('#bt').value : ''; b.who = $('#bw').value.trim(); } }

  /* Erlebnis festhalten */
  const memoOf = () => memo.kind === 'c' ? st.days[memo.day].c : st.big.log.find(l => l.ok && l.to === memo.day);
  function memoDialog() {
    const m = memoOf(), ph = memo.kind + '-' + memo.day, p = Photos.keys.has(ph), seg = (n, l) => `<div class="seg" role="group">${l.map(([v, t]) => `<button data-a="mset" data-f="${n}" data-v="${v}" aria-pressed="${String(m[n]) === String(v)}">${t}</button>`).join('')}</div>`;
    dialog(`${p ? `<div class="img"><img data-ph="${ph}" alt="Dein Foto"></div>` : ''}<p class="mute">${long(memo.day)}</p><h2 style="margin-top:4px">${chal(m.id).t}</h2>
    <p class="lb">Hat es dir gutgetan?</p>${seg('good', [[1, 'Kaum'], [2, 'Ja'], [3, 'Sehr']])}${memo.kind === 'c' ? `<p class="lb">Wie war die Überwindung?</p>${seg('feel', [['leicht', 'Leicht'], ['richtig', 'Passt'], ['heftig', 'Heftig']])}` : ''}
    <label for="mt">Ein Satz für später</label><textarea id="mt" maxlength="500" placeholder="Was bleibt dir davon?">${esc(m.text)}</textarea>
    <button class="chk" data-a="mfirst" aria-pressed="${!!m.first}"><i class="tick"></i><span>Das war zum ersten Mal</span></button>
    <button class="btn" data-a="mok">Festhalten</button><button class="btn t" data-a="mfoto">${p ? 'Anderes Foto' : 'Foto dazu'}</button>${p ? '<button class="btn t" data-a="mfotox">Foto entfernen</button>' : ''}${memo.kind === 'c' ? '<button class="btn t" data-a="cundo">Doch noch nicht geschafft</button>' : ''}`, 'Erlebnis festhalten');
  }
  const keepMemo = () => { if (memo && $('#mt')) { memoOf().text = $('#mt').value.trim(); save(); } };

  /* Skill */
  function skDialog() {
    const cur = st.sk.cur, s = skill(cur.id), k = L.today(), q = cur.from && L.skillState(cur, s, k, st), scale = cur.w * 7 + (cur.x || 0), o = Math.min(s.w, cur.w) * 7, past = q ? Math.max(q.done, scale - q.left - 1) : 0, fin = q && (q.done >= q.total || q.left < 0);
    const rng = ([f, t]) => { const a = Math.floor((f - 1) / o * scale) + 1, b = Math.min(scale, Math.max(a, Math.floor(t / o * scale))); return a === b ? `Tag ${a}` : `Tag ${a} bis ${b}`; };
    const had = !q && L.skillBefore(st, cur.id), prove = q && q.done >= q.total / 2;
    const main = !q ? `${had ? `<p style="margin-top:12px">Beim letzten Mal hast du ${had} ${had === 1 ? 'Einheit' : 'Einheiten'} geschafft. Du machst dort weiter.</p>` : ''}<button class="btn" data-a="skgo">${had ? 'Weitermachen' : 'Heute anfangen'}</button>` : fin ? `<p style="margin-top:14px">${q.stage ? q.goal : s.proof}</p><button class="btn ${prove ? '' : 'o'}" data-a="skwin">Ich kann es</button>${cur.x ? '' : `<button class="btn ${prove ? 'o' : ''}" data-a="skmore">Noch drei Tage üben</button>`}<button class="btn ${prove || !cur.x ? 'o' : ''}" data-a="sknot">Noch nicht</button>`
      : `<p class="lb" style="margin-bottom:0">Heute, etwa ${s.min} Minuten</p><ul class="steps" style="margin-top:8px">${q.steps.map(x => `<li>${x}</li>`).join('')}</ul>${q.behind > 1 && !q.today && !cur.x ? `<p class="mute" style="margin-top:10px">Du bist ${q.behind} Einheiten zurück. Mach heute einfach weiter oder ändere den Zeitraum.</p>` : ''}<button class="btn ${q.today ? 'o' : ''}" data-a="sktick" aria-pressed="${q.today}">${q.today ? 'Heute geübt' : 'Ich habe geübt'}</button>`;
    dialog(`<p class="mute">Skill-Challenge, ${weeks(cur.w)}</p><h2 style="margin-top:4px">${s.t}</h2><p style="margin-top:10px">${aim(s, cur.w)}</p>${q ? `<div class="prog" role="img" aria-label="${q.done} von ${q.total} Einheiten"><i style="width:${Math.min(100, q.done / q.total * 100)}%"></i></div><p class="mute">${q.done} von ${q.total} Einheiten, ${q.left > 0 ? `noch ${q.left} ${q.left === 1 ? 'Tag' : 'Tage'}` : q.left === 0 ? 'heute ist der letzte Tag' : 'der Zeitraum ist um'}</p>` : ''}${main}
    <div class="meta"><div class="row"><span>Du brauchst</span><span>${s.need}</span></div>${cur.w < s.w ? '' : `<div class="row"><span>Beweis</span><span>${s.proof}</span></div>`}<div class="row"><span>Wenn es hakt</span><span>${s.tip}</span></div></div>
    <p class="lb">Zeitraum</p><div class="seg" role="group" aria-label="Zeitraum">${[1, 2, 3].map(w => `<button data-a="skw" data-v="${w}" aria-pressed="${cur.w === w}" ${q && w * 7 <= past && w !== cur.w ? 'disabled' : ''}>${weeks(w)}</button>`).join('')}</div><p class="mute" style="margin-top:8px">${cur.w === s.w ? 'So ist der Plan gedacht.' : cur.w < s.w ? 'Weniger Zeit heißt kleineres Ziel.' : 'Du wiederholst die Schritte öfter.'}</p>
    <p class="lb">Plan</p>${s.steps.filter(x => x[0] <= o).map(x => `<div class="row wrap"><span><span class="mute">${rng(x)}</span><br>${x[2]}</span></div>`).join('')}
    <button class="btn o" data-a="shut">Schließen</button>${q && !fin ? '<button class="btn t" data-a="skwin">Ich kann es schon</button>' : ''}<button class="btn t" data-a="skno">Das geht bei mir nicht</button>`, s.t);
  }
  const freqHtml = () => `<div class="seg" role="group" aria-label="Wie oft?">${[['x', 'Täglich'], ['d', 'Tage'], ['n', 'Pro Woche']].map(([v, t]) => `<button data-a="fqt" data-v="${v}" aria-pressed="${freq.t === v}">${t}</button>`).join('')}</div>${freq.t === 'd' ? `<div class="wd" role="group" aria-label="Wochentage">${DAYS.map((t, i) => `<button data-a="fqd" data-i="${i}" aria-pressed="${freq.d.has(i)}">${t}</button>`).join('')}</div>` : freq.t === 'n' ? `<div class="wd" role="group" aria-label="Mal pro Woche">${[1, 2, 3, 4, 5, 6].map(i => `<button data-a="fqn" data-i="${i}" aria-pressed="${freq.n === i}" aria-label="${i}-mal pro Woche">${i}×</button>`).join('')}</div><p class="mute" style="margin-top:8px">Welche Tage das sind, ist egal.</p>` : ''}`;
  const redoFreq = b => { const q = `[data-a="${b.dataset.a}"]${b.dataset.v ? `[data-v="${b.dataset.v}"]` : `[data-i="${b.dataset.i}"]`}`; $('#fq').innerHTML = freqHtml(); $('#fq ' + q)?.focus({ preventScroll: true }); };
  /* Nachtragen: ein vergangener Tag zum Abhaken */
  function lateDialog(k) {
    const d = day(k), c = d.c, cur = st.sk.cur, hs = L.habitsOn(st, k); late = late || { k, was: !!c?.done, note: d.note || '' };
    const chk = (a, on, t, sub, x = '') => `<div class="hab"><button class="chk" data-a="${a}" ${x} aria-pressed="${on}"><i class="tick"></i><span>${t}<small>${sub}</small></span></button></div>`;
    dialog(`<p class="mute">${long(k)}</p><h2 style="margin:4px 0 20px">${k === L.addDays(L.today(), -1) ? 'Was war gestern noch?' : 'Nachtragen'}</h2>${c ? chk('lc', !!c.done, chal(c.id).t, 'Challenge des Tages') : ''}${cur?.from && cur.from <= k ? chk('ls', cur.days.includes(k), skill(cur.id).t, 'Skill geübt') : ''}${hs.map(h => chk('lh', !!d.h[h.id], esc(h.name), GN[h.group], `data-id="${h.id}"`)).join('')}
    ${hs.filter(h => !d.h[h.id]).length > 2 ? '<button class="btn o" data-a="lhall">Alle Habits geschafft</button>' : ''}${L.quitsOn(st, k).map(q => qseg(q, k)).join('')}
    <label for="ln">Was war gut an dem Tag?</label><textarea id="ln" maxlength="1000" placeholder="Ein Satz genügt">${esc(late.note)}</textarea><button class="btn" data-a="lok">Fertig</button>`, 'Nachtragen');
  }
  const keepLate = () => { if (late && $('#ln')) { late.note = $('#ln').value; const d = day(late.k); d.note = late.note.trim(); d.asked = true; save(); } };

  /* Ablegen */
  const qseg = (q, k) => { const e = q.ev.find(x => x.day === k); return `<p class="lb">${esc(q.name)}${e ? ` <small>geplant: ${esc(e.what) || 'Anlass'}</small>` : ''}</p><div class="seg" style="grid-template-columns:${q.mode === 'nie' ? '1fr 1fr' : '1fr 1fr 1.35fr'}" role="group" aria-label="${esc(q.name)}, ${long(k)}">${[[1, 'Frei'], ...(q.mode === 'nie' ? [] : [['a', 'Anlass']]), ['x', 'Ausrutscher']].map(([v, t]) => `<button data-a="qset" data-id="${q.id}" data-k="${k}" data-v="${v}" aria-pressed="${q.d[k] === v}">${t}</button>`).join('')}</div>`; };
  const SMOKE = /rauch|zigar|vape|nikotin|tabak|snus|dampf/i, DRINK = /alko|trink|bier|wein|schnaps/i;
  const QIDEAS = [['Rauchen', 'nie', 'ein Glas Wasser trinken und kurz rausgehen'], ['Alkohol', 'anlass', 'ein alkoholfreies Getränk bestellen'], ['Süßes', 'anlass', 'erst ein Stück Obst essen'], ['Handy im Bett', 'nie', 'es in ein anderes Zimmer legen'], ['Nägelkauen', 'nie', 'eine Faust machen und langsam ausatmen']];
  const tel = (n, t) => `<a href="tel:${n.replace(/\s/g, '')}">${n}</a>${t}`;
  function help(q) {
    const a = SMOKE.test(q.name), b = !a && DRINK.test(q.name); if (!a && !b) return '';
    return a ? `<section><h3>Hilfe von Menschen</h3><p>Die Telefonberatung zum Rauchstopp ist kostenlos: ${tel('0800 8313131', '. Montag bis Donnerstag 10 bis 22 Uhr, sonst 10 bis 18 Uhr.')}</p></section>`
      : `<section><h3>Gut zu wissen</h3><p>Wenn du bisher fast jeden Tag viel trinkst, hör nicht plötzlich allein auf. Ein Entzug kann gefährlich werden. Sprich vorher mit einer Arztpraxis, im Notfall wähl die 112.</p><p style="margin-top:10px">Sucht- und Drogen-Hotline, rund um die Uhr: ${tel('01806 313031', ' (kostenpflichtig)')}</p></section>`;
  }
  function quitDialog(id) {
    const q = quit(id), k = L.today(), s = L.quitStat(q, k), nie = q.mode === 'nie', mon = date(k, { month: 'long' }), tr = L.trigger(q), on = q.from <= k && !q.to; qopen = id; qctx = null;
    const young = L.diff(q.from, k) < 7 && DRINK.test(q.name), evs = q.ev.filter(e => e.day >= k && !q.d[e.day]).sort((a, b) => a.day < b.day ? -1 : 1);
    dialog(`<p class="mute">${nie ? 'Ganz aufhören' : 'Nur zu besonderen Anlässen'}</p><h2 style="margin-top:4px">${esc(q.name)}</h2>
    ${on ? `<div class="stats"><div><b>${s.free}</b>${s.free === 1 ? 'freier Tag' : 'freie Tage'}</div><div><b>${nie ? s.slips : s.month}</b>${nie ? 'Ausrutscher' : `${s.month === 1 ? 'Anlass' : 'Anlässe'} im ${mon}`}</div>${s.saved ? `<div class="cash"><b>${euro(s.saved)}</b>gespart</div>` : `<div><b>${s.urges}</b>mal stark geblieben</div>`}</div>
    <p class="mute" style="margin-top:14px">${!nie && q.max ? (s.month > q.max ? `Das ist mehr als die ${q.max} im Monat, die du dir vorgenommen hast.` : s.month === q.max ? `Damit ist der ${mon} verplant.` : `Du hast dir höchstens ${q.max} im Monat vorgenommen.`) : `Noch ${s.next - s.free} bis zu ${s.next} freien Tagen.`}</p>
    ${young ? help(q) : ''}<button class="btn" style="margin-top:20px" data-a="urge" data-id="${id}">Ich habe gerade Lust darauf</button>${qseg({ ...q, name: 'Heute' }, k)}
    ${s.open.length ? `<div class="note"><p>${s.open.length === 1 ? 'Ein Tag ist' : s.open.length + ' Tage sind'} noch offen.</p><button class="btn o" data-a="qfill" data-id="${id}">${s.open.length === 1 ? 'War frei' : 'Waren alle frei'}</button></div>` : ''}
    <p class="lb">Letzte sieben Tage</p>${qgrid(q, [6, 5, 4, 3, 2, 1, 0].map(i => L.addDays(k, -i)))}` : `<p style="margin-top:12px">Los geht es am ${long(q.from)}.</p>${young ? help(q) : ''}`}
    ${tr ? `<div class="note"><p>Häufigster Auslöser: <b>${esc(tr)}</b>. Passt dein Plan dafür noch?</p></div>` : ''}
    ${nie ? '' : `<section><h3>Anlässe</h3><p class="mute">${q.what ? esc(q.what) : 'Entscheide vorher, was ein besonderer Anlass ist.'}</p>${evs.map(e => `<div class="row"><span>${esc(e.what) || 'Anlass'}<br><span class="mute">${e.day === k ? 'Heute' : long(e.day)}</span></span><button class="pill" data-a="evdel" data-id="${id}" data-k="${e.day}" aria-label="${esc(e.what) || 'Anlass'} streichen">Streichen</button></div>`).join('')}<button class="btn o" data-a="evnew" data-id="${id}">Anlass planen</button></section>`}
    ${q.why || q.plan ? `<div class="meta">${q.plan ? `<div class="row"><span>Wenn Lust kommt</span><span>${esc(q.plan)}</span></div>` : ''}${q.why ? `<div class="row"><span>Wofür</span><span>${esc(q.why)}</span></div>` : ''}</div>` : ''}
    ${young ? '' : help(q)}<button class="btn o" style="margin-top:28px" data-a="qedit" data-id="${id}">Ändern</button><button class="btn t" data-a="shut">Schließen</button>`, 'Ablegen: ' + q.name);
  }
  function quitForm(q) {
    const f = q || { name: '', mode: 'nie', max: 2, what: '', plan: '', why: '', cost: 0 }; qf = { id: q?.id || null, mode: f.mode, max: f.max };
    const seg = (a, now, l, cols) => `<div class="seg" style="grid-template-columns:repeat(${cols},1fr)" role="group">${l.map(([v, t]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${String(now) === String(v)}">${t}</button>`).join('')}</div>`;
    dialog(`<h2>${q ? 'Ändern' : 'Etwas ablegen'}</h2>${q ? '' : `<div class="chips" style="margin-top:18px">${QIDEAS.map((x, i) => `<button data-a="qidea" data-i="${i}" aria-pressed="false">${x[0]}</button>`).join('')}</div>`}
    <label for="qn">Was willst du ablegen?</label><input id="qn" maxlength="60" value="${esc(f.name)}" placeholder="Rauchen" autocomplete="off">
    <p class="lb">Wie?</p>${seg('qmode', f.mode, [['nie', 'Ganz aufhören'], ['anlass', 'Nur zu Anlässen']], 2)}
    <div id="qm" ${f.mode === 'nie' ? 'hidden' : ''}><label for="qw">Was ist ein besonderer Anlass?</label><input id="qw" maxlength="120" value="${esc(f.what)}" placeholder="Geburtstage, Hochzeiten, Silvester" autocomplete="off"><p class="lb">Höchstens im Monat</p>${seg('qmax', f.max, [[1, '1×'], [2, '2×'], [4, '4×'], [0, 'Offen']], 4)}</div>
    <label for="qp">Wenn die Lust kommt, dann …</label><input id="qp" maxlength="120" value="${esc(f.plan)}" placeholder="ein Glas Wasser trinken" autocomplete="off">
    <label for="qy">Wofür machst du das? <small>optional</small></label><input id="qy" maxlength="200" value="${esc(f.why)}" placeholder="Mehr Luft beim Laufen" autocomplete="off">
    <div class="seg" style="align-items:end;grid-template-columns:1fr ${q ? '' : '1.2fr'}"><div><label for="qc">Euro am Tag <small>optional</small></label><input id="qc" inputmode="decimal" maxlength="7" value="${f.cost ? (f.cost / 100).toFixed(2).replace('.', ',') : ''}" placeholder="7,50" autocomplete="off"></div>${q ? '' : `<div><label for="qs">Frei seit oder ab</label><input id="qs" type="date" value="${L.today()}"></div>`}</div>
    <button class="btn" style="margin-top:22px" data-a="qsave">Speichern</button>${q ? '<button class="btn t" data-a="qstop">Nicht mehr verfolgen</button>' : ''}<button class="btn t" data-a="shut">Abbrechen</button>`, q ? 'Ablegen ändern' : 'Etwas ablegen');
  }
  /* Der schwierige Moment: warten, bis die Lust nachlässt. */
  function urgeDialog(id) {
    const q = quit(id), end = Date.now() + 180000;
    dialog(`<p class="mute">${esc(q.name)}</p><h2>${q.plan ? 'Jetzt: ' + esc(q.plan) : 'Atme langsam aus und geh kurz raus.'}</h2><p style="margin-top:18px">Die Lust geht vorbei, auch wenn du ihr nicht nachgibst. Warte erst einmal drei Minuten.</p>${q.why ? `<p class="qt" style="margin-top:22px">${esc(q.why)}</p>` : ''}<div class="push"><p id="cd" class="cd" role="timer">3:00</p><button class="btn" data-a="urgeok" data-id="${id}">Es ist vorbei</button><button class="btn t" data-a="urgeno" data-id="${id}">Ich habe nachgegeben</button></div>`, 'Lust überstehen', 1);
    tick = setInterval(() => { const e = $('#cd'), n = Math.max(0, Math.ceil((end - Date.now()) / 1000)); if (!e) return clearInterval(tick); e.textContent = n ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : 'Drei Minuten geschafft.'; if (!n) clearInterval(tick); }, 500);
  }
  function slipDialog(id, k) {
    const q = quit(id), n = L.quitStat(q, L.today()).free, list = ['Stress', 'Langeweile', 'Gesellschaft', 'Nach dem Essen', 'Schlechte Laune', ...(SMOKE.test(q.name) ? ['Alkohol'] : []), 'Einfach so']; qctx = { id, k };
    dialog(`<p class="mute">${esc(q.name)}, ${long(k)}</p><h2 style="margin-top:4px">Ein Ausrutscher macht nichts kaputt.</h2><p style="margin-top:12px">${n ? (n === 1 ? 'Dein freier Tag bleibt. ' : `Deine ${n} freien Tage bleiben. `) : ''}Schau kurz hin, dann geht es weiter.</p><p class="lb">Was war der Auslöser?</p><div class="chips" role="group" aria-label="Auslöser">${list.map(t => `<button data-a="qtrig" data-v="${t}" aria-pressed="${q.t[k] === t}">${t}</button>`).join('')}</div><label for="sp">Beim nächsten Mal mache ich stattdessen …</label><input id="sp" maxlength="120" value="${esc(q.plan)}" autocomplete="off"><button class="btn" style="margin-top:22px" data-a="slipok">Weiter geht’s</button>`, 'Ausrutscher');
  }
  const askSlip = k => { const q = L.quitsOn(st, k).find(x => x.d[k] === 'x' && !x.t[k]); if (q) slipDialog(q.id, k); return !!q; };
  const setQuit = (q, k, v) => { if (v == null) delete q.d[k]; else q.d[k] = v; if (v !== 'x') delete q.t[k]; save(); };

  /* Pause */
  function pauseDialog() {
    const k = L.today(), seg = (f, l) => `<div class="seg" role="group">${l.map(([v, t]) => `<button data-a="pset" data-f="${f}" data-v="${v}" aria-pressed="${rest[f] === v}">${t}</button>`).join('')}</div>`, chips = l => `<div class="chips" role="group" aria-label="Wie lange?">${l.map(([v, t]) => `<button data-a="pset" data-f="len" data-v="${v}" aria-pressed="${rest.len === v}">${t}</button>`).join('')}</div>`;
    dialog(`<h2>Pause machen</h2><p style="margin-top:10px">Festigkeit, Skill und Erlebnis der Woche warten auf dich. Challenges kommen erst danach wieder.</p>${rest.on ? '' : `<p class="lb">Seit wann?</p>${seg('back', [[0, 'Heute'], [1, 'Gestern'], [2, 'Vorgestern']])}`}<p class="lb">Wie lange noch?</p>${chips([[1, 'Nur heute'], [3, '3 Tage'], [7, '1 Woche'], [14, '2 Wochen'], [0, 'Offen']])}<p class="mute" style="margin-top:12px">${rest.len ? `Am ${long(L.addDays(k, rest.len))} geht es weiter.` : 'Du beendest sie, wenn du so weit bist.'}</p><button class="btn" data-a="pgo">${rest.on ? 'Speichern' : 'Pause starten'}</button><button class="btn t" data-a="shut">Abbrechen</button>`, 'Pause machen');
  }
  const groupSel = (id, v) => `<select id="${id}">${L.GROUPS.map(g => `<option value="${g}" ${v === g ? 'selected' : ''}>${GN[g]}</option>`).join('')}</select>`;
  const wishOf = id => st.wish.find(w => w.id === id);
  function form(h) {
    editing = h?.id || null; const w = h && wishOf(h.id), pl = w ? w : h ? L.planOn(h, L.today()) : { d: null, n: 0 }; freq = { t: pl.d ? 'd' : pl.n ? 'n' : 'x', d: new Set(pl.d || [0, 2, 4]), n: pl.n || 3 };
    const f = h || { name: '', anchor: '', mini: '', group: 'morgen' }, full = !h && L.building(st, L.today()) >= L.SLOTS;
    dialog(`<h2>${h ? 'Habit ändern' : 'Neuer Habit'}</h2>${full ? '<p class="note">Du baust gerade schon drei Habits auf. Starte ihn trotzdem oder setz ihn auf die Warteliste.</p>' : ''}
    <label for="fa">Wenn … <small>woran hängst du es?</small></label><input id="fa" maxlength="60" value="${esc(f.anchor)}" placeholder="nach dem Zähneputzen" autocomplete="off">
    <label for="fn">Dann …</label><input id="fn" maxlength="60" value="${esc(f.name)}" placeholder="10 Minuten lesen" autocomplete="off">
    <label for="fm">Kleine Version <small>für schlechte Tage</small></label><input id="fm" maxlength="60" value="${esc(f.mini)}" placeholder="Eine Seite" autocomplete="off">
    <p class="lb">Wie oft?</p><div id="fq">${freqHtml()}</div>
    <label for="fb">Bündel <small>zusammen abhaken</small></label><select id="fb"><option value="">Keins</option>${st.bundles.map(b => `<option value="${b.id}" ${f.b === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}<option value="+">Neues Bündel …</option></select>
    <div id="fbw" hidden><label for="fbn">Name des Bündels</label><input id="fbn" maxlength="60" placeholder="Wach werden" autocomplete="off"></div>
    <div id="fgw" ${f.b ? 'hidden' : ''}><label for="fg">Gehört zu</label>${groupSel('fg', f.group)}</div>
    <button class="btn" style="margin-top:22px" data-a="savehab">${h ? 'Speichern' : 'Heute starten'}</button>${h ? '' : '<button class="btn o" data-a="savewish">Auf die Warteliste</button>'}${h && !w ? '<button class="btn t" data-a="stop">Habit beenden</button>' : ''}<button class="btn t" data-a="shut">Abbrechen</button>`, h ? 'Habit ändern' : 'Neuer Habit');
  }
  /* Liest das Formular. Ein Bündel gibt seine Tageszeit vor. */
  function readForm() {
    const v = { name: $('#fn').value.trim(), anchor: $('#fa').value.trim(), mini: $('#fm').value.trim(), group: $('#fg').value }, sel = $('#fb').value; let b = st.bundles.find(x => x.id === sel);
    if (!v.name) { $('#fn').focus(); toast('Gib deinem Habit einen Namen'); return null; }
    if (sel === '+') { const n = $('#fbn').value.trim(); if (!n) { $('#fbn').focus(); toast('Gib dem Bündel einen Namen'); return null; } b = { id: newId(), name: n, anchor: '', group: v.group }; st.bundles.push(b); }
    v.b = b?.id; if (b) v.group = b.group; const ds = [...freq.d].sort();
    return { v, d: freq.t === 'd' && ds.length < 7 ? ds : null, n: freq.t === 'n' ? freq.n : 0 };
  }
  const put = (o, v) => { Object.assign(o, v); if (!o.b) delete o.b; return o; };
  const SMALL = ['Glas Wasser trinken', 'Bett machen', 'Kurz lüften', '10 Kniebeugen', 'Dehnen', 'Zahnseide benutzen', 'Eine Seite lesen', 'Fünf Dinge aufräumen', 'Kleidung rauslegen', 'Drei tiefe Atemzüge'];
  function manyDialog() {
    many = { mode: 'nach' };
    dialog(`<h2>Mehrere eintragen</h2><label for="ml">Eine Gewohnheit pro Zeile</label><textarea id="ml" rows="6" maxlength="2000" placeholder="Glas Wasser trinken&#10;Bett machen&#10;Dehnen"></textarea><div class="chips" style="margin-top:12px" role="group" aria-label="Ideen">${SMALL.map(t => `<button data-a="madd" data-v="${t}">${t}</button>`).join('')}</div>
    <label for="mg">Gehört zu</label>${groupSel('mg', 'morgen')}<label for="mb">Als Bündel <small>optional</small></label><input id="mb" maxlength="60" placeholder="Wach werden" autocomplete="off"><label for="ma">Wenn … <small>optional</small></label><input id="ma" maxlength="60" placeholder="nach dem Aufstehen" autocomplete="off">
    <p class="lb">Wie willst du anfangen?</p><div class="seg" style="grid-template-columns:1fr 1fr" role="group"><button data-a="mmode" data-v="nach" aria-pressed="true">Nach und nach</button><button data-a="mmode" data-v="alle" aria-pressed="false">Alle sofort</button></div><p class="mute" id="mh" style="margin-top:8px">${MODE.nach}</p>
    <button class="btn" style="margin-top:22px" data-a="msave">Eintragen</button><button class="btn t" data-a="shut">Abbrechen</button>`, 'Mehrere eintragen');
  }
  const MODE = { nach: 'Drei bauen gleichzeitig auf, der Rest wartet. Läuft einer, meist nach etwa zwei Wochen, kommt der nächste dazu.', alle: 'Alles beginnt heute. An vollen Tagen zählt auch ein Teil davon.' };
  function wishDialog(w, sug) {
    dialog(`<p class="mute">${sug ? 'Es läuft gut. Zeit für etwas Neues?' : 'Warteliste'}</p><h2 style="margin-top:4px">${esc(w.name)}</h2><p style="margin-top:10px">${[esc(w.anchor), GN[w.group], w.b && 'Bündel „' + esc(st.bundles.find(b => b.id === w.b)?.name) + '“'].filter(Boolean).join(', ')}</p><button class="btn" data-a="wstart" data-id="${w.id}">Heute starten</button>${sug ? '<button class="btn o" data-a="wlater">Frag mich nächste Woche</button>' : ''}${sug && st.wish.length > 1 ? '<button class="btn t" data-a="wrot">Lieber etwas anderes</button>' : ''}<button class="btn t" data-a="wedit" data-id="${w.id}">Ändern</button>${sug ? '' : `<button class="btn t" data-a="wdel" data-id="${w.id}">Von der Liste nehmen</button>`}<button class="btn t" data-a="shut">Schließen</button>`, 'Warteliste');
  }
  function bundleDialog(b) {
    editing = b.id; dialog(`<h2>Bündel ändern</h2><label for="bn">Name</label><input id="bn" maxlength="60" value="${esc(b.name)}" autocomplete="off"><label for="ba">Wenn … <small>woran hängst du es?</small></label><input id="ba" maxlength="60" value="${esc(b.anchor)}" placeholder="nach dem Aufstehen" autocomplete="off"><label for="bg2">Gehört zu</label>${groupSel('bg2', b.group)}<button class="btn" style="margin-top:22px" data-a="bsave">Speichern</button><button class="btn t" data-a="bfree">Bündel auflösen</button><button class="btn t" data-a="shut">Abbrechen</button>`, 'Bündel ändern');
  }
  function showDay(k) {
    const d = st.days[k] || { h: {} }, now = L.today(), hs = st.habits.filter(h => d.h[h.id]), lv = L.lived(st, C, SKILLS).filter(l => l.day === k), v = L.view(st, k);
    dialog(`<div class="img" id="still"></div><div class="head"><button class="arr" data-a="show" data-k="${L.addDays(k, -1)}" aria-label="Tag davor" ${k <= (L.firstDay(st) || now) ? 'disabled' : ''}>‹</button><h3 style="text-align:center">${long(k)}</h3><button class="arr" data-a="show" data-k="${L.addDays(k, 1)}" aria-label="Tag danach" ${k >= now ? 'disabled' : ''}>›</button></div>
    ${d.note?.trim() ? `<p class="qt" style="margin-top:20px">„${esc(d.note)}“</p>` : ''}${lv.length ? lived(lv) : ''}${hs.length ? `<p class="mute" style="margin-top:14px">${hs.map(h => esc(h.name)).join(', ')}</p>` : ''}${v.any ? '' : `<p class="mute" style="margin-top:18px">${L.pauseOn(st, k) ? 'Pause.' : 'Ein stiller Tag.'}</p>`}
    ${lv.filter(l => l.kind !== 's').map(l => `<button class="btn o" data-a="medit" data-v="${l.kind}" data-k="${k}">${lv.length > 1 ? (l.kind === 'c' ? 'Challenge ändern' : 'Erlebnis ändern') : 'Ändern'}</button>`).join('')}${k < now ? `<button class="btn o" data-a="late" data-k="${k}">Nachtragen</button>` : ''}<button class="btn t" data-a="shut">Schließen</button>`, long(k));
    setTimeout(() => { const e = $('#still'); if (e) e.replaceChildren(Scene.still(skyOf(k), seed(k), L.season(k), v)); }, 0);
  }

  /* ---------- Sicherung ---------- */
  let incoming = null;
  const PK = /^[cb]-\d{4}-\d\d-\d\d$/, PV = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  function marked() { st.backup = L.today(); save(); render(); toast('Sicherung gespeichert'); }
  async function exportData() {
    await photosReady;
    const text = JSON.stringify({ ...st, backup: L.today(), fotos: await Photos.all() }), name = `daily-sicherung-${L.today()}.json`;
    try { const file = new File([text], name, { type: 'application/json' }); if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return marked(); } } catch (e) { if (e.name === 'AbortError') return; }
    if (framed()) { try { await navigator.clipboard.writeText(text); toast('Als Text kopiert, füg ihn in eine Notiz ein'); } catch { toast('In der Vorschau geht das leider nicht'); } return; }
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); marked();
  }
  const choose = (accept, f) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => i.files[0] && f(i.files[0]); i.click(); };
  function importData() {
    dialog(`<h2>Sicherung einspielen</h2><button class="btn" data-a="impfile">Datei wählen</button><label for="it">Oder den kopierten Text einfügen</label><textarea id="it" placeholder="Text aus deiner Notiz"></textarea><button class="btn o" data-a="imptext">Text einspielen</button><button class="btn t" data-a="shut">Abbrechen</button>`, 'Sicherung einspielen');
  }
  const readFile = () => choose('.json,application/json', async f => readBackup(await f.text()));
  function readBackup(text) {
      try { const raw = JSON.parse(text); incoming = { st: L.clean(raw), fotos: Object.entries(raw.fotos || {}).filter(([k, v]) => PK.test(k) && typeof v === 'string' && PV.test(v)) }; incoming.st.ready = true; } catch { return toast('Das ist keine Sicherung von Daily'); }
      ask('Sicherung einspielen?', `Sie enthält ${incoming.st.habits.length} Habits, ${Object.keys(incoming.st.days).length} Tage und ${incoming.fotos.length} Fotos. Was gerade in Daily steht, wird ersetzt.`, 'Einspielen', 'doimport');
  }

  /* ---------- Aktionen ---------- */
  const go = t => { tab = t; wk = mon = null; pages = []; sorting = false; render(); scrollTo(0, 0); };
  const mark = (id, v) => { const h = day(L.today()).h; if (v) h[id] = v; else delete h[id]; save(); render(); };
  const press = (b, on = true) => { b.parentElement.querySelectorAll('[aria-pressed]').forEach(x => x.setAttribute('aria-pressed', x === b && on)); };
  const drop = () => { const c = st.sk.cur; st.sk.log.push({ id: c.id, to: L.today(), ok: false, days: c.days, ...(c.b ? { b: c.b } : {}) }); };
  const A = {
    tab(b) { go(b.dataset.v); }, shut,
    page(b) { pages.push({ p: b.dataset.v, id: b.dataset.id, y: scrollY }); render(); scrollTo(0, 0); $('.back')?.focus({ preventScroll: true }); },
    back() { const p = pages.pop(); sorting = false; render(); scrollTo(0, p?.y || 0); },
    habit(b) { A.page({ dataset: { v: 'habit', id: b.dataset.id } }); },
    sort() { sorting = !sorting; render(); },
    add() { dialog('<h2>Hinzufügen</h2><button class="btn" style="margin-top:20px" data-a="new">Einen Habit</button><button class="btn o" data-a="many">Mehrere auf einmal</button><button class="btn t" data-a="shut">Abbrechen</button>', 'Hinzufügen'); },
    idea(b) { const i = +b.dataset.i; if (picked.has(i)) picked.delete(i); else if (picked.size >= 3) return toast('Weitere kannst du gleich unter „Mehr“ eintragen'); else picked.add(i); render(); },
    begin() { const k = L.today(); [...picked].sort((a, b) => a - b).forEach(i => { const [name, anchor, mini, group, n] = IDEAS[i], h = { id: newId(), name, anchor, mini, group, from: k, to: null, calm: null, check: null }; if (n) L.setPlan(h, k, null, n); st.habits.push(h); }); st.ready = true; try { navigator.storage?.persist?.(); } catch { } save(); go('heute'); },
    flow(b) { flow = { g: b.dataset.g, skip: new Set() }; step(); },
    fdone() { mark(flow.now[0], 1); step(); },
    fall() { flow.now.forEach(id => day(L.today()).h[id] = 1); save(); render(); step(); },
    ball(b) { running().filter(h => h.b === b.dataset.id && !isDone(h)).forEach(h => day(L.today()).h[h.id] = 1); save(); render(); listDialog(); },
    fmini() { mark(flow.now[0], 'mini'); step(); },
    fskip() { flow.now.forEach(id => flow.skip.add(id)); step(); },
    list() { flow = null; listDialog(); }, hab(b) { mark(b.dataset.id, day(L.today()).h[b.dataset.id] ? 0 : 1); flow ? step() : listDialog(); }, mini(b) { mark(b.dataset.id, 'mini'); flow ? step() : listDialog(); },
    up(b) { L.moveUp(st, b.dataset.id); save(); render(); },
    fqt(b) { freq.t = b.dataset.v; redoFreq(b); }, fqn(b) { freq.n = +b.dataset.i; redoFreq(b); },
    fqd(b) { const i = +b.dataset.i; if (freq.d.has(i)) { if (freq.d.size === 1) return toast('Mindestens ein Tag muss bleiben'); freq.d.delete(i); } else freq.d.add(i); redoFreq(b); },
    late(b) { late = null; lateDialog(b.dataset.k); },
    lc() { keepLate(); const c = st.days[late.k].c; c.done = !c.done; if (c.done) c.ok = true; else c.feel = c.good = null; save(); lateDialog(late.k); },
    ls() { keepLate(); const d = st.sk.cur.days, i = d.indexOf(late.k); if (i >= 0) d.splice(i, 1); else { d.push(late.k); d.sort(); } save(); lateDialog(late.k); },
    lh(b) { keepLate(); const h = day(late.k).h, id = b.dataset.id; if (h[id]) delete h[id]; else h[id] = 1; save(); lateDialog(late.k); },
    lhall() { keepLate(); L.habitsOn(st, late.k).forEach(h => day(late.k).h[h.id] ||= 1); save(); lateDialog(late.k); },
    lok() { keepLate(); const { k, was } = late, fresh = !was && st.days[k].c?.done; shut(); render(); if (fresh) { memo = { kind: 'c', day: k }; memoDialog(); } else if (!askSlip(k)) toast('Festgehalten'); },
    quits() { const qs = quits(), k = L.today(); if (qs.length === 1) return quitDialog(qs[0].id); dialog(`<h2>Ablegen</h2><div style="margin-top:18px">${qs.map(q => `<div class="hab"><button class="chk" data-a="qopen" data-id="${q.id}"><span>${esc(q.name)}<small>${q.d[k] ? 'Heute: ' + QV[q.d[k]] : freeDays(L.quitStat(q, k).free)}</small></span></button><button class="pill" data-a="urge" data-id="${q.id}" aria-label="Gerade Lust auf ${esc(q.name)}">Gerade Lust</button></div>`).join('')}</div><button class="btn t" style="margin-top:18px" data-a="shut">Schließen</button>`, 'Ablegen'); },
    qopen(b) { quitDialog(b.dataset.id); }, qnew() { quitForm(); }, qedit(b) { quitForm(quit(b.dataset.id)); },
    qidea(b) { const [n, m, p] = QIDEAS[+b.dataset.i]; $('#qn').value = n; $('#qp').value = p; press(b); A.qmode($(`[data-a=qmode][data-v=${m}]`)); },
    qmode(b) { qf.mode = b.dataset.v; press(b); $('#qm').hidden = qf.mode === 'nie'; }, qmax(b) { qf.max = +b.dataset.v; press(b); },
    qsave() {
      const now = L.today(), name = $('#qn').value.trim(), eur = $('#qc').value.trim().replace(',', '.'), from = $('#qs')?.value; if (!name) { $('#qn').focus(); return toast('Was willst du ablegen?'); }
      if (eur && !/^\d{1,4}(\.\d{1,2})?$/.test(eur)) { $('#qc').focus(); return toast('Bitte den Betrag prüfen'); }
      const v = { name, mode: qf.mode, max: qf.max, what: $('#qw').value.trim(), plan: $('#qp').value.trim(), why: $('#qy').value.trim(), cost: Math.round(+eur * 100) || 0 }; let q = qf.id && quit(qf.id);
      if (q) Object.assign(q, v); else {
        if (!/^\d{4}-\d\d-\d\d$/.test(from) || L.diff(from, now) > 3650 || L.diff(now, from) > 365) return toast('Bitte das Datum prüfen');
        q = { id: newId(), ...v, from, to: null, d: {}, t: {}, w: {}, ev: [] }; for (let k = from; k < now; k = L.addDays(k, 1)) q.d[k] = 1; st.quit.push(q); }
      save(); render(); quitDialog(q.id); toast('Gespeichert');
    },
    qstop() { const q = quit(qf.id), k = L.today(); if (q.from > k) st.quit = st.quit.filter(x => x !== q); else q.to = q.d[k] ? L.addDays(k, 1) : k; if (q.to === q.from) st.quit = st.quit.filter(x => x !== q); save(); shut(); render(); toast('Beendet'); },
    qset(b) { const { id, k } = b.dataset, v = b.dataset.v === '1' ? 1 : b.dataset.v, q = quit(id), on = q.d[k] !== v; setQuit(q, k, on ? v : null);
      if (!qopen && !qctx) { press(b, on); return render(); } render(); if (on && v === 'x') return slipDialog(id, k); if (qopen) return quitDialog(qopen); shut(); },
    qday(b) { const q = quit(b.dataset.id), k = b.dataset.k; qctx = { id: q.id, k }; dialog(`<h2 style="margin-bottom:6px">${long(k)}</h2>${qseg(q, k)}<button class="btn t" style="margin-top:18px" data-a="${qopen ? 'qopen' : 'shut'}" data-id="${q.id}">Zurück</button>`, 'Tag eintragen'); },
    qfill(b) { const q = quit(b.dataset.id); L.quitStat(q, L.today()).open.forEach(k => q.d[k] = 1); save(); render(); quitDialog(q.id); },
    evnew(b) { const k = L.today(); dialog(`<h2>Anlass planen</h2><p style="margin-top:10px">Vorher entscheiden ist leichter als mittendrin.</p><label for="ew">Was ist der Anlass?</label><input id="ew" maxlength="60" placeholder="Geburtstag" autocomplete="off"><label for="ed">Wann?</label><input id="ed" type="date" min="${k}" value="${k}"><button class="btn" style="margin-top:22px" data-a="evsave" data-id="${b.dataset.id}">Festlegen</button><button class="btn t" data-a="qopen" data-id="${b.dataset.id}">Zurück</button>`, 'Anlass planen'); },
    evsave(b) { const q = quit(b.dataset.id), d = $('#ed').value; if (!/^\d{4}-\d\d-\d\d$/.test(d) || d < L.today()) return toast('Wähl einen Tag ab heute'); q.ev = q.ev.filter(e => e.day !== d); q.ev.push({ day: d, what: $('#ew').value.trim() }); save(); render(); quitDialog(q.id); const n = L.monthEvents(q, d.slice(0, 7)); toast(q.max && n > q.max ? `Das wäre Nummer ${n} im ${date(d, { month: 'long' })}` : 'Steht fest'); },
    evdel(b) { const q = quit(b.dataset.id); q.ev = q.ev.filter(e => e.day !== b.dataset.k); save(); render(); quitDialog(q.id); },
    urge(b) { const id = b.dataset.id; if (tab !== 'heute') { tab = 'heute'; pages = []; render(); } urgeDialog(id); },
    urgeok(b) { const q = quit(b.dataset.id), k = L.today(); q.w[k] = (q.w[k] || 0) + 1; save(); shut(); render(); toast('Stark. Leg mich wieder weg'); },
    urgeno(b) { const q = quit(b.dataset.id), k = L.today(); setQuit(q, k, 'x'); render(); qopen = null; slipDialog(q.id, k); },
    qtrig(b) { const q = quit(qctx.id); if (q.t[qctx.k] === b.dataset.v) { delete q.t[qctx.k]; press(b, false); } else { q.t[qctx.k] = b.dataset.v; press(b); } save(); },
    slipok() { const q = quit(qctx.id), k = qctx.k; q.plan = $('#sp').value.trim(); if (!q.t[k]) q.t[k] = 'Ohne Angabe'; save(); shut(); render(); if (!askSlip(k)) toast('Weiter geht’s'); },
    pause() { const p = paused(); rest = { back: 0, len: p ? p.to ? null : 0 : 3, on: !!p }; if (p?.to) rest.len = [1, 3, 7, 14].find(n => L.addDays(L.today(), n - 1) === p.to) ?? 3; pauseDialog(); },
    pset(b) { rest[b.dataset.f] = +b.dataset.v; pauseDialog(); },
    pgo() { const k = L.today(), p = paused(); L.startPause(st, k, p ? L.diff(p.from, k) : rest.back, rest.len); day(k).closed = false; save(); shut(); go('heute'); toast('Pause. Erhol dich gut'); },
    pend() { L.endPause(st, L.today()); save(); go('heute'); toast('Schön, dass du wieder da bist'); },
    bigask() { const b = st.big.cur, x = chal(b.id); dialog(`<p class="mute">Geplant für ${long(b.on)}</p><h2 style="margin-top:4px">${x.t}</h2><p style="margin-top:12px">Hat es geklappt?</p><button class="btn" data-a="bigdone">Ja, ich habe es erlebt</button><button class="btn o" data-a="bmove">Neuer Termin</button><button class="btn t" data-a="bgo">Ich lasse es los</button><p class="mute" style="text-align:center;margin-top:6px">Dann zieht der Zufall ab Montag etwas Neues.</p>`, x.t); },
    bmove() { st.big.cur.on = null; save(); render(); bigDialog(); },
    bgo() { st.big.log.push({ id: st.big.cur.id, to: L.today(), ok: false, who: '', text: '', good: null, first: false }); st.big.cur = null; save(); shut(); render(); toast('Ist in Ordnung. Montag kommt etwas Neues'); },
    past(b) { const h = day(b.dataset.k).h, id = b.dataset.id; if (h[id]) delete h[id]; else h[id] = 1; save(); render(); },
    calm(b) { const h = st.habits.find(x => x.id === b.dataset.id); h.calm = L.today(); h.check = L.today(); save(); render(); toast('Platz für etwas Neues'); },
    calmok(b) { st.habits.find(x => x.id === b.dataset.id).check = L.today(); save(); render(); toast('Sehr gut'); },
    calmback(b) { const h = st.habits.find(x => x.id === b.dataset.id); /* neu beginnen, damit die Pause nicht als Aussetzer zählt */ h.to = h.calm; h.calm = null; h.check = null; st.habits.push({ ...h, id: newId(), from: L.today(), to: null }); save(); render(); toast('Steht wieder in deiner Routine'); },
    cok() { day(L.today()).c.ok = true; save(); render(); toast('Viel Spaß da draußen'); },
    cinfo() { const c = day(L.today()).c, x = chal(c.id); dialog(`<p class="mute">Challenge des Tages</p><h2 style="margin-top:4px">${x.t}</h2><p style="margin-top:10px">${x.tip}</p><button class="btn" data-a="cdone">Geschafft</button><button class="btn t" data-a="shut">Schließen</button>`, x.t); },
    cswap() { why('Dann zieht der Zufall eine andere. Das geht einmal am Tag.', 'cswapok', ['Es passt nicht in meinen Tag', 'Mein Körper macht das nicht mit', 'Dafür fehlt mir etwas']); },
    cswapok() { const k = L.today(), c = day(k).c; shut(); c.id = L.pick(st, C, SKILLS, k, c.id); c.swapped = true; c.ok = false; save(); render(); },
    cdone() { const k = L.today(), c = day(k).c; c.ok = c.done = true; save(); if (!$('#dlg').hidden) shut(); render(); setTimeout(() => { if ($('#dlg').hidden) { memo = { kind: 'c', day: k }; memoDialog(); } }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1700); },
    cundo() { keepMemo(); const c = st.days[memo.day].c; shut(); c.done = false; c.feel = c.good = null; save(); render(); },
    cmemo() { memo = { kind: 'c', day: L.today() }; memoDialog(); }, bmemo(b) { memo = { kind: 'b', day: b.dataset.k }; memoDialog(); }, medit(b) { memo = { kind: b.dataset.v, day: b.dataset.k }; memoDialog(); },
    mset(b) { keepMemo(); const m = memoOf(), v = b.dataset.f === 'good' ? +b.dataset.v : b.dataset.v; m[b.dataset.f] = m[b.dataset.f] === v ? null : v; save(); memoDialog(); },
    mfirst() { keepMemo(); const m = memoOf(); m.first = !m.first; save(); memoDialog(); },
    mok() { keepMemo(); shut(); render(); toast('Festgehalten'); },
    mfoto() { keepMemo(); const key = memo.kind + '-' + memo.day; choose('image/*', async f => { try { await Photos.put(key, await Photos.shrink(f)); if (memo) memoDialog(); } catch { toast('Das Foto ließ sich hier nicht speichern'); } }); },
    async mfotox() { keepMemo(); try { await Photos.del(memo.kind + '-' + memo.day); } catch { } memoDialog(); },
    big() { bigDialog(); }, bon(b) { keepBig(); st.big.cur.on = b.dataset.k; save(); bigDialog(); },
    bset() { keepBig(); if (!st.big.cur.on) return toast('Wähl noch einen Tag aus'); save(); const on = st.big.cur.on; shut(); render(); toast(`${inWeek(on, L.today())} ist es so weit`); },
    bno() { why('Nur dann zieht der Zufall ein anderes Erlebnis. Keine Lust zählt nicht.', 'bswap', ['Mein Körper macht das nicht mit', 'Bei mir in der Gegend geht das nicht', 'Das Geld fehlt gerade', 'Das kenne ich schon']); },
    bswap() { shut(); st.big.cur = { id: L.pickBig(st, C, SKILLS, L.today(), st.big.cur.id), on: null, time: '', who: '' }; save(); render(); bigDialog(); },
    bigdone() { const b = st.big.cur, k = L.today(), to = st.big.log.some(l => l.ok && l.to === b.on) ? k : b.on; if (!$('#dlg').hidden) shut(); st.big.log.push({ id: b.id, to, ok: true, who: b.who, text: '', good: null, first: false }); st.big.cur = null; save(); render(); memo = { kind: 'b', day: to }; memoDialog(); },
    evening() { const d = day(L.today()); dialog(`<h2>Was war heute gut?</h2><textarea id="note" maxlength="1000" placeholder="Ein Satz genügt" style="margin-top:18px" aria-label="Was war heute gut?">${esc(d.note)}</textarea>${quits().map(q => qseg(q, L.today())).join('')}<button class="btn" data-a="close">Tag abschließen</button><button class="btn t" data-a="notesave">Nur speichern</button>`, 'Was war heute gut?'); },
    notesave() { day(L.today()).note = $('#note').value.trim(); save(); shut(); render(); askSlip(L.today()); },
    close() { const d = day(L.today()); d.note = $('#note').value.trim(); d.closed = true; save(); shut(); go('heute'); askSlip(L.today()); },
    reopen() { day(L.today()).closed = false; save(); go('heute'); },
    wk(b) { wk = L.addDays(wk || L.monday(L.today()), +b.dataset.n); render(); },
    mon(b) { const [y, m] = (mon || L.today().slice(0, 7)).split('-').map(Number); mon = L.keyOf(new Date(y, m - 1 + +b.dataset.n, 1, 12)).slice(0, 7); render(); },
    show(b) { showDay(b.dataset.k); },
    screen() { const h = $('#sh').value.trim(), m = $('#sm').value.trim(), k = wk || L.monday(L.today()); if (!h && !m) { delete st.screen[k]; save(); return render(); } if (!/^\d*$/.test(h) || !/^\d*$/.test(m) || +h > 23 || +m > 59) return toast('Bitte Stunden und Minuten prüfen'); st.screen[k] = +h * 60 + +m; save(); document.activeElement.blur(); render(); toast('Eingetragen'); },
    new() { form(); }, edit(b) { form(st.habits.find(h => h.id === b.dataset.id)); },
    savehab() {
      const f = readForm(); if (!f) return; const w = wishOf(editing); let h = st.habits.find(x => x.id === editing);
      if (w) put(w, { ...f.v, d: f.d, n: f.n }); else { if (h) put(h, f.v); else st.habits.push(h = put({ id: newId(), from: L.today(), to: null, calm: null, check: null }, f.v)); L.setPlan(h, L.today(), f.d, f.n); }
      save(); shut(); render(); toast('Gespeichert');
    },
    savewish() { const f = readForm(); if (!f) return; st.wish.push(put({ id: newId() }, { ...f.v, d: f.d, n: f.n })); save(); shut(); render(); toast('Steht auf der Warteliste'); },
    many() { manyDialog(); }, madd(b) { const t = $('#ml'), l = t.value.split('\n').map(x => x.trim()).filter(Boolean); if (!l.includes(b.dataset.v)) l.push(b.dataset.v); t.value = l.join('\n') + '\n'; }, mmode(b) { many.mode = b.dataset.v; press(b); $('#mh').textContent = MODE[many.mode]; },
    msave() {
      const k = L.today(), have = new Set([...st.habits.filter(h => !h.to), ...st.wish].map(h => h.name.toLowerCase())), names = [];
      for (const x of $('#ml').value.split('\n')) { const n = x.replace(/^\s*(?:[-•*–]|\d+[.)])\s+/, '').trim().slice(0, 60).trim(); if (n && !have.has(n.toLowerCase())) { have.add(n.toLowerCase()); names.push(n); } }
      if (!names.length) { $('#ml').focus(); return toast($('#ml').value.trim() ? 'Die hast du alle schon' : 'Schreib mindestens eine auf'); }
      const group = $('#mg').value, anchor = $('#ma').value.trim(), bn = $('#mb').value.trim(); let b = bn && st.bundles.find(x => x.name.toLowerCase() === bn.toLowerCase());
      if (bn && !b) st.bundles.push(b = { id: newId(), name: bn, anchor, group });
      const ws = names.map(name => put({ id: newId(), name, anchor: b ? '' : anchor, mini: '', group: b ? b.group : group, d: null, n: 0 }, { b: b ? b.id : undefined })), go = many.mode === 'alle' ? ws.length : Math.max(0, L.SLOTS - L.building(st, k) - st.wish.length);
      st.wish.push(...ws); ws.slice(0, go).forEach(w => L.startWish(st, w.id, k)); const n = Math.min(go, ws.length), rest = ws.length - n;
      save(); shut(); render(); toast(!rest ? `${n} ${n === 1 ? 'startet' : 'starten'} heute` : !n ? `${rest} ${rest === 1 ? 'wartet' : 'warten'} auf der Liste` : `${n} ${n === 1 ? 'startet' : 'starten'} heute, ${rest} ${rest === 1 ? 'wartet' : 'warten'}`);
    },
    wnext() { const w = L.nextWish(st, L.today()); if (w) wishDialog(w, true); }, wopen(b) { wishDialog(wishOf(b.dataset.id)); }, wedit(b) { form(wishOf(b.dataset.id)); },
    wstart(b) { const h = L.startWish(st, b.dataset.id, L.today()); st.snooze = L.addDays(L.today(), 3); save(); shut(); render(); toast(`${h.name.length > 24 ? 'Der neue Habit' : h.name} startet heute`); },
    wlater() { st.snooze = L.addDays(L.today(), 7); save(); shut(); render(); toast('Alles klar, nächste Woche'); },
    wrot() { st.wish.push(st.wish.shift()); save(); render(); wishDialog(st.wish[0], true); },
    wdel(b) { st.wish = st.wish.filter(w => w.id !== b.dataset.id); save(); shut(); render(); toast('Von der Liste genommen'); },
    wall() { ask('Alle jetzt starten?', `${st.wish.length} ${st.wish.length === 1 ? 'Habit beginnt' : 'Habits beginnen'} heute.`, 'Alle starten', 'dowall'); },
    dowall() { [...st.wish].forEach(w => L.startWish(st, w.id, L.today())); save(); shut(); render(); toast('Los geht’s'); },
    bedit(b) { bundleDialog(st.bundles.find(x => x.id === b.dataset.id)); },
    bsave() { const b = st.bundles.find(x => x.id === editing), n = $('#bn').value.trim(); if (!n) return toast('Gib dem Bündel einen Namen'); b.name = n; b.anchor = $('#ba').value.trim(); b.group = $('#bg2').value; [...st.habits, ...st.wish].forEach(h => { if (h.b === b.id) h.group = b.group; }); save(); shut(); render(); toast('Gespeichert'); },
    bfree() { [...st.habits, ...st.wish].forEach(h => { if (h.b === editing) delete h.b; }); save(); shut(); render(); toast('Aufgelöst. Die Habits bleiben'); },
    bopen(b) { const i = b.dataset.id; openB.has(i) ? openB.delete(i) : openB.add(i); render(); }, bday(b) { const k = b.dataset.k; if (k === L.today()) return listDialog(); late = null; lateDialog(k); },
    stop() { const h = st.habits.find(x => x.id === editing), k = L.today(); h.to = st.days[k]?.h[h.id] ? L.addDays(k, 1) : k; if (pages.at(-1)?.id === h.id) pages.pop(); save(); shut(); render(); toast('Beendet. Deine Tage bleiben erhalten'); },
    skdraw() { const id = L.drawSkill(st, SKILLS, L.today()); st.sk.cur = { id, w: skill(id).w, x: 0, from: null, days: [] }; save(); render(); skDialog(); },
    sk() { skDialog(); }, skgo() { const c = st.sk.cur, b = L.skillBefore(st, c.id); c.from = L.today(); if (b) c.b = Math.min(b, 21); save(); render(); skDialog(); },
    sktick() { const k = L.today(), d = st.sk.cur.days, i = d.indexOf(k); if (i >= 0) d.splice(i, 1); else { d.push(k); d.sort(); } save(); render(); if (i < 0) { shut(); toast('Ein Licht mehr'); } else skDialog(); },
    skw(b) { const c = st.sk.cur; c.w = +b.dataset.v; c.x = 0; delete c.off; save(); render(); skDialog(); }, skmore() { const c = st.sk.cur; L.skillMore(c, skill(c.id), L.today(), st); save(); render(); skDialog(); },
    sknot() { const c = st.sk.cur, n = c.days.length + (c.b || 0); dialog(`<h2>Noch nicht ist auch in Ordnung.</h2><p style="margin-top:10px">${n ? `Deine ${n === 1 ? 'Einheit bleibt' : n + ' Einheiten bleiben'} gespeichert. ` : ''}Der Skill kommt zurück in den Topf${n ? ', und beim nächsten Mal machst du dort weiter' : ''}.</p><button class="btn" data-a="skgive">Zurück in den Topf</button><button class="btn t" data-a="sk">Ich bleibe dran</button>`, 'Noch nicht'); },
    skgive() { drop(); st.sk.cur = null; save(); shut(); render(); toast('Deck den nächsten Skill auf, wann du willst'); },
    skno() { why('Nur dann zieht der Zufall eine andere. Keine Lust zählt nicht.', 'skswap', ['Mir fehlt das Material', 'Mein Körper macht das nicht mit', 'Bei mir fehlt der Platz oder die Zeit', 'Das kann ich schon']); },
    skswap() { const c = st.sk.cur; st.sk.skip[c.id] = L.today(); if (c.days.length) drop(); shut(); A.skdraw(); },
    skwin() { const c = st.sk.cur; st.sk.log.push({ id: c.id, to: L.today(), ok: true, days: c.days, ...(c.b ? { b: c.b } : {}) }); st.sk.cur = null; shut(); save(); render(); dialog(`<h2>Du kannst es.</h2><p style="margin-top:10px">„${skill(c.id).t}“ steht jetzt in deinem Album. Zeig es jemandem, bevor du die nächste aufdeckst.</p><button class="btn" data-a="shut">Weiter</button>`, 'Geschafft'); },
    export: exportData, import: importData, impfile: readFile, imptext() { readBackup($('#it').value.trim()); },
    async doimport() { const x = incoming; incoming = null; st = x.st; save(); shut(); await Photos.clear(); let bad = 0; for (const [k, v] of x.fotos) try { await Photos.put(k, v); } catch { bad++; } go('heute'); toast(bad ? 'Eingespielt, aber Fotos fehlen' : 'Sicherung eingespielt'); },
    wipe() { ask('Wirklich alles löschen?', 'Alle Habits, Erlebnisse und Fotos verschwinden von diesem Gerät. Ohne Sicherung kommen sie nicht zurück.', 'Alles löschen', 'dowipe', 1); },
    async dowipe() { st = L.empty(); picked = new Set([0, 2, 5]); save(); shut(); await Photos.clear(); go('heute'); }
  };
  const closeSafely = () => { keepMemo(); keepLate(); if ($('#note')) { day(stamp.slice(0, 10)).note = $('#note').value.trim(); save(); } if ($('#bt')) { keepBig(); save(); } shut(); render(); };

  document.addEventListener('click', e => { if (e.target.id === 'dlg') return closeSafely(); const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; if (stamp && !stamp.startsWith(L.today()) && !['tab', 'shut', 'mok'].includes(b.dataset.a)) { closeSafely(); return toast('Ein neuer Tag hat begonnen'); } A[b.dataset.a](b); });
  document.addEventListener('change', e => { if (e.target.id !== 'fb') return; const v = e.target.value; $('#fbw').hidden = v !== '+'; $('#fgw').hidden = !!v && v !== '+'; });
  document.addEventListener('keydown', e => { if ($('#dlg').hidden) return; if (e.key === 'Escape') closeSafely(); if (e.key === 'Tab') { const f = [...$('#dlg').querySelectorAll('button:not(:disabled),input,select,textarea')], a = document.activeElement; if (e.shiftKey && (a === f[0] || a === $('#dlg').firstChild)) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); } } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { keepMemo(); keepLate(); return; } if ($('#dlg').hidden && stamp !== L.today() + skyNow() && !/TEXTAREA|INPUT/.test(document.activeElement?.tagName)) render(); });
  /* Ist Daily doppelt offen, zählt der neueste Stand. */
  addEventListener('storage', e => { if (e.key === KEY && e.newValue) try { st = L.clean(JSON.parse(e.newValue)); if ($('#dlg').hidden) render(); } catch { } });

  render();
  photosReady.then(() => { if (Photos.keys.size && tab !== 'heute' && $('#dlg').hidden) render(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !framed()) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
