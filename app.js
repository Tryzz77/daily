(function () {
  const L = Logic, C = CONTENT, KEY = 'daily.v1', $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const IDEAS = [['Glas Wasser trinken', 'morgens'], ['Bett machen', 'morgens'], ['10 Minuten lesen', 'abends'], ['Dehnen', 'morgens'], ['Sport', 'mittags', 3], ['Rausgehen', 'mittags'], ['Handy aus dem Schlafzimmer', 'abends'], ['Meditieren', 'morgens']];
  let st, tab = 'start', hold = 0, td = null, draft = '', wk = null, mon = null, canSave = true, picked = new Set([0, 2, 5]), memo = null, late = null, rest = null, idea = null, ideaDraft = null, undo = null, pages = [], stamp = '';

  /* ---------- Speicher ---------- */
  try {
    const raw = localStorage.getItem(KEY);
    try { st = raw ? L.clean(JSON.parse(raw)) : L.empty(); }
    catch { localStorage.setItem(KEY + '.defekt', raw); st = L.empty(); }
  } catch { st = L.empty(); canSave = false; }
  L.adopt(st, L.today());
  function save() { L.tidy(st); try { localStorage.setItem(KEY, JSON.stringify(st)); canSave = true; } catch { canSave = false; } }
  /* Fotos liegen getrennt in IndexedDB, weil localStorage dafür zu klein ist. */
  const Photos = {
    db: null, keys: new Set(),
    /* iOS trennt die Verbindung manchmal, während Daily im Hintergrund liegt. Dann wird sie beim nächsten Zugriff neu aufgebaut. */
    open() { return this.db ||= new Promise((ok, no) => { const r = indexedDB.open('daily', 1), off = () => { this.db = null; }; r.onupgradeneeded = () => r.result.createObjectStore('fotos'); r.onsuccess = () => { r.result.onclose = off; r.result.onversionchange = () => { r.result.close(); off(); }; ok(r.result); }; r.onerror = () => { off(); no(r.error); }; }); },
    async tx(mode) { try { return (await this.open()).transaction('fotos', mode); } catch { this.db = null; return (await this.open()).transaction('fotos', mode); } },
    async run(mode, f) { const t = await this.tx(mode); return new Promise((ok, no) => { const q = f(t.objectStore('fotos')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); },
    async load() { try { this.keys = new Set(await this.run('readonly', s => s.getAllKeys())); } catch { } },
    get(k) { return this.run('readonly', s => s.get(k)); },
    /* Alle Bilder in einem Zug, ohne Videos */
    async all() { const ks = [...this.keys].filter(k => k[0] !== 'v'), o = {}; if (ks.length) await this.run('readonly', s => { ks.forEach(k => { s.get(k).onsuccess = e => { if (e.target.result) o[k] = e.target.result; }; }); }); return o; },
    async put(k, data) { await this.run('readwrite', s => s.put(data, k)); this.keys.add(k); },
    async del(k) { await this.run('readwrite', s => s.delete(k)); this.keys.delete(k); },
    /* Ein Video liegt neben seinem Vorschaubild: 's-…' ist immer ein Bild, 'v-…' der Film dazu. */
    async putShot(k, img, film) { const v = 'v' + k.slice(1); await this.run('readwrite', s => { s.put(img, k); return film ? s.put(film, v) : s.delete(v); }); this.keys.add(k); film ? this.keys.add(v) : this.keys.delete(v); },
    async delShot(k) { const v = 'v' + k.slice(1); await this.run('readwrite', s => { s.delete(k); return s.delete(v); }); this.keys.delete(k); this.keys.delete(v); },
    async clear() { this.keys.clear(); try { await this.run('readwrite', s => s.clear()); } catch { } },
    /* Der Speicher hält nur Schlüssel. Ein Bild wird erst geholt, wenn es in Sicht kommt. */
    eye: 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { Photos.eye.unobserve(e.target); Photos.fill(e.target); } }), { rootMargin: '300px' }) : null,
    async fill(i) { try { const d = await this.get(i.dataset.ph); if (d) i.src = d; } catch { } },
    watch(root) { root.querySelectorAll('img[data-ph]:not([src])').forEach(i => this.eye ? this.eye.observe(i) : this.fill(i)); },
    async shrink(file) { const u = URL.createObjectURL(file); try { const i = new Image(); i.src = u; await i.decode(); const f = Math.min(1, 1200 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * f); c.height = Math.round(i.naturalHeight * f); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .78); } finally { URL.revokeObjectURL(u); } },
    /* Vorschaubild aus einem Video. Kann der Browser es nicht abspielen, schlägt das fehl. */
    async still(file) {
      const u = URL.createObjectURL(file), v = document.createElement('video'); v.muted = v.playsInline = true; v.preload = 'auto';
      const wait = (n, ms) => new Promise((ok, no) => { v.addEventListener(n, () => ok(true), { once: true }); v.addEventListener('error', () => no(new Error('codec')), { once: true }); setTimeout(() => ok(false), ms); });
      try {
        const meta = wait('loadedmetadata', 15000); v.src = u; v.load(); if (!await meta) throw new Error('codec');
        const seek = wait('seeked', 6000); v.currentTime = Math.min(1, (v.duration || 0) / 2); await seek; if (v.readyState < 2) await wait('loadeddata', 3000);
        const f = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight, 1)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * f) || 300; c.height = Math.round(v.videoHeight * f) || 400;
        const g = c.getContext('2d'); g.fillStyle = '#20313a'; g.fillRect(0, 0, c.width, c.height); if (v.readyState >= 2) g.drawImage(v, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .78);
      } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
    }
  };
  const photosReady = Photos.load();
  const day = k => st.days[k] || (st.days[k] = { h: {}, note: '', closed: false });
  /* Eigene Ideen sind Text von außen und werden hier schon für die Anzeige entschärft. */
  const mine = id => { const o = st.own.find(x => x.id === id); return o && { ...o, t: esc(o.t), tip: 'Das war deine eigene Idee.' }; };
  const chal = id => C.DAILY.find(c => c.id === id) || C.WEEKLY.find(c => c.id === id) || mine(id) || { t: 'Challenge', tip: '', min: 10, area: 'koennen' };
  /* Eigene Skills sind wie eigene Ideen Text von außen und werden hier entschärft. */
  const ownSkill = o => L.ownSkill({ ...o, t: esc(o.t), goal: esc(o.goal), plan: o.plan.map(esc) }), allSkills = () => st.mySkills.length ? [...SKILLS, ...st.mySkills.map(ownSkill)] : SKILLS;
  const skill = id => { const o = SKILLS.find(s => s.id === id) || st.mySkills.find(s => s.id === id); return o && o.plan ? ownSkill(o) : o; }, weeks = n => n === 1 ? '1 Woche' : n + ' Wochen', aim = (s, w) => w < s.w ? s.stages[w - 1] : s.goal;
  const newId = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const date = (k, o) => L.parse(k).toLocaleDateString('de-DE', o), long = k => date(k, { weekday: 'long', day: 'numeric', month: 'long' }), short = k => date(k, { weekday: 'short', day: 'numeric', month: 'numeric' });
  const dur = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
  const inWeek = (k, now) => k === now ? 'Heute' : k === L.addDays(now, 1) ? 'Morgen' : date(k, { weekday: 'long' });
  let tt; function toast(t, ms = 2600, back) { const e = $('#toast'); e.textContent = t; undo = back || null; e.classList.toggle('act', !!back); if (back) { e.innerHTML = `<span>${esc(t)}</span><button data-a="undo">Rückgängig</button>`; ms = 6000; } e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), ms); }
  const skyNow = () => L.skyAt();
  const seed = k => L.hash(k) % 900 + 3, skyOf = k => ['dawn', 'day', 'dusk'][L.hash('sky' + k) % 3];
  const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const paused = a => L.pauseOn(st, L.today(), a), has = a => !st.off.includes(a);
  const AREA = { start: 'Start', habits: 'Habits', todos: 'To-dos', challenges: 'Challenges' };
  /* Was sich an einem vergangenen Tag bei den Challenges noch nachtragen lässt. */
  function gaps(k) { const c = st.days[k]?.c, cur = st.sk.cur; return !!(c && !c.done) || !!(cur?.from && cur.from <= k && !cur.days.includes(k)); }
  function askLate() { const k = L.addDays(L.today(), -1), f = L.firstDay(st), d = st.days[k]; return !!f && !d?.askedC && k >= f && !d?.closed && !L.pauseOn(st, k, 'c') && gaps(k); }
  const lateRow = () => askLate() ? row('late', 'Gestern noch etwas erlebt?', '<em>Nachtragen</em>', `data-k="${L.addDays(L.today(), -1)}"`) : '';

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
    return `<div class="top"><p>Daily</p><h1>Womit fängst du an?</h1></div><div class="low"><p style="margin-bottom:16px">Habits, To-dos und Challenges haben hier je einen eigenen Bereich. Such dir für den Anfang bis zu drei Habits aus.</p>
    <div class="chips">${IDEAS.map((h, i) => `<button data-a="idea" data-i="${i}" aria-pressed="${picked.has(i)}">${h[0]}</button>`).join('')}</div>
    <button class="btn" style="margin-top:22px" data-a="begin">${picked.size ? 'Los geht’s' : 'Ohne Habits starten'}</button><button class="btn t" data-a="import">Ich habe eine Sicherung</button></div>`;
  }
  function ensure(k) {
    if (!has('challenges')) return; let ch = false; if (st.sk.cur && !skill(st.sk.cur.id)) { st.sk.cur = null; ch = true; }
    if (L.bigDue(st, k)) { st.big.cur = { id: L.pickBig(st, C, allSkills(), k), on: null, time: '', who: '' }; ch = true; }
    const d = day(k); if (!d.c && !L.pauseOn(st, k, 'c')) { d.c = { id: L.pick(st, C, allSkills(), k), ok: false, swapped: false, done: false, feel: null, text: '', good: null, first: false }; ch = true; }
    if (ch) save();
  }
  const part = () => { const h = new Date().getHours(); return h >= 4 && h < 11 ? 'morgen' : h >= 11 && h < 17 ? 'tag' : 'abend'; };
  /* Eigene App im Unterordner 2027/ mit eigenem Speicher */
  const YEAR = '<a class="year" href="2027/" aria-label="Zu 2027 wechseln">2027</a>';
  const top = (extra = '') => `<div class="top"><div class="head"><h2>${AREA[tab]}</h2>${extra}</div></div>`;
  const until = p => p.to ? `Bis ${long(p.to)}. ` : '';

  /* Start: je Bereich eine Zeile mit dem, was als Nächstes ansteht. Der Kreis davor hakt es direkt ab. */
  function overview() {
    const k = L.today(), g = part(), hi = g === 'morgen' ? 'Guten Morgen.' : g === 'tag' ? 'Schön, dass du da bist.' : 'Guten Abend.', d = st.days[k], c = d?.c, b = st.big.cur;
    /* tick: [Aktion, id, eckig] zum Abhaken, true für geschafft, leer für nichts zu tun */
    const line = (v, l, t, tick, more) => has(v) ? `<div class="next">${Array.isArray(tick) ? `<button class="chk ${tick[2] ? 'sq' : ''}" data-a="quick" data-v="${tick[0]}" data-id="${tick[1]}" aria-pressed="false" aria-label="${t}: geschafft"><i class="tick"></i></button>` : `<span class="chk">${tick ? '<i class="tick full"></i>' : ''}</span>`}<button class="door" data-a="tab" data-v="${v}"><span><small>${l}</small><b>${t}</b></span><span>${more || CHEV}</span></button></div>` : '';
    const ch = paused('c') ? ['Challenge', 'Pause'] : b?.on === k ? ['Erlebnis der Woche', chal(b.id).t, ['bigask', ''], b.time] : c ? ['Challenge', chal(c.id).t, c.done || ['cdone', '']] : ['Challenge', ''];
    const all = L.todosFor(st, k, 'heute'), ts = all.filter(t => !t.done), n = ts.length, td = n ? [esc(ts[0].t), ['ttick', ts[0].id, 1], n > 1 ? `+ ${n - 1}` : ''] : all.length ? ['Alles erledigt', true] : ['Heute steht nichts an'];
    /* Was zählt, kommt aus dem Bereich Habits. Dauern wie Schlaf öffnen beim Tippen das Eingabefenster. */
    const left = Habits.left(), h = left[0], free = Habits.list().find(x => x.kind === 'not');
    const hb = !Habits.list().length ? [frueher().length ? 'Hol deine Habits herüber' : 'Leg deinen ersten an'] : h ? [esc(h.name), [h.kind === 'time' ? 'hzeit' : 'hab', h.id], left.length > 1 ? `+ ${left.length - 1}` : ''] : Habits.list().some(x => x.kind !== 'not') ? ['Für heute alles geschafft', true] : [esc(Habits.text(free))];
    return `<div class="top"><div class="head"><p>${long(k)}</p>${YEAR}<button class="gear" data-a="page" data-v="settings" aria-label="Einstellungen"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg></button></div><h1>${hi}</h1></div><div class="low">${canSave ? '' : '<p class="note" style="margin-bottom:14px">Dein Browser speichert gerade nichts. Öffne Daily nicht im privaten Modus.</p>'}
      ${rbRow()}${line('challenges', ...ch)}${line('todos', 'To-dos', ...td)}${line('habits', 'Habits', ...hb)}
      <button class="door slim" data-a="evening"><span>Was war heute gut?</span><span>${d?.note?.trim() ? 'Notiert' : ''}</span></button>${has('todos') ? '<button class="btn o" data-a="tnew">To-do eintragen</button>' : ''}</div>`;
  }

  /* ---------- Habits ---------- */
  /* Der Bereich selbst steht in habits/. Hier geht es nur um den Umzug der früheren Habits aus st.habits und st.quit. Sie bleiben im Speicher und in der Sicherung. */
  const frueher = (again) => st.moved && !(again && st.moved === 'nein') ? [] : [...new Set([...st.habits, ...st.quit].filter(x => !x.to).map(x => x.name))];
  function moveHabits() {
    const was = st.moved; let x; try { x = Habits.adopt(st); } catch { return toast('Der Speicher auf diesem Gerät ist voll'); }
    st.moved = 'ja'; save(); Habits.open(); render(); toast('Deine Habits sind umgezogen', 0, () => { st.moved = was; x.undo(); });
  }

  /* ---------- To-dos ---------- */
  const RP = { '': 'Nie', w: 'Jede Woche', '2w': 'Alle 2 Wochen', m: 'Jeden Monat' }, todo = id => st.todo.find(t => t.id === id);
  const onDay = k => { const n = L.diff(L.today(), k); return n === 0 ? 'Heute' : n === 1 ? 'Morgen' : long(k); };
  /* when: Tag dazuschreiben, inList: Name der Liste weglassen */
  function todoRow(t, when, inList) {
    const k = L.today(), n = L.todoLate(t, k), sub = [when && t.d && !n ? onDay(t.d) : '', n ? n === 1 ? 'seit gestern' : `seit ${n < 7 ? date(t.d, { weekday: 'long' }) : date(t.d, { day: 'numeric', month: 'long' })}` : t.h && t.h + ' Uhr', t.r && RP[t.r], inList ? '' : esc(t.l)].filter(Boolean).join(', ');
    return `<div class="todo ${t.done ? 'ok' : ''}"><button class="chk sq" data-a="ttick" data-id="${t.id}" aria-pressed="${!!t.done}" aria-label="${esc(t.t)}: erledigt"><i class="tick"></i></button><button class="nm" data-a="tedit" data-id="${t.id}">${esc(t.t)}${sub && !t.done ? `<small>${sub}</small>` : ''}</button></div>`;
  }
  const todoBox = (l, when, inList) => l.length ? `<div class="end">${l.map(t => todoRow(t, when, inList)).join('')}</div>` : '', listed = n => L.todosFor(st, L.today(), 'listen', n);
  const goldRow = (a, t) => `<button class="row addr" data-a="${a}"><span>${t}</span><span aria-hidden="true">+</span></button>`;
  function todos() {
    const k = L.today(), l = L.todosFor(st, k, 'heute'), old = l.find(t => L.todoLate(t, k) >= 3), soon = L.todosFor(st, k, 'spaeter'), open = n => listed(n).filter(t => !t.done).length, none = listed('').length, done = st.todo.filter(t => t.done).length;
    return top() + `<div class="pg menu">${old ? `<div class="note"><p><b>${esc(old.t)}</b> liegt seit ${L.todoLate(old, k)} Tagen. Ist das noch wichtig?</p><div class="chips" style="margin-top:12px">${[['heute', 'Ja, heute'], ['morgen', 'Morgen'], ['nie', 'Ohne Termin'], ['weg', 'Löschen']].filter(x => x[0] !== 'nie' || !old.r).map(([x, n]) => `<button data-a="told" data-id="${old.id}" data-v="${x}">${n}</button>`).join('')}</div></div>` : ''}
      <section><h3>Heute</h3><div>${l.map(t => todoRow(t)).join('') || '<p class="emp mute">Heute steht nichts an.</p>'}${l.some(t => t.done) ? '<p class="emp mute">Erledigtes verschwindet morgen von selbst.</p>' : ''}${goldRow('tnew', 'Neues To-do')}</div></section>
      ${soon.length ? `<section><h3>Demnächst</h3><div>${soon.map(t => todoRow(t, 1)).join('')}</div></section>` : ''}
      <section><h3>Listen</h3><div>${st.lists.map(n => to('liste', esc(n), open(n) || '', '', esc(n))).join('')}${none ? to('ohne', 'Ohne Termin', open('') || '') : ''}${goldRow('lnew', 'Neue Liste')}${done ? to('done', 'Erledigt', done) : ''}</div></section></div>`;
  }
  /* Eine Liste mit Eingabefeld. Ohne Namen: alles ohne Termin und ohne Liste */
  const listPage = n => page(esc(n) || 'Ohne Termin', '', `<form class="add" id="tf"><input id="tq" maxlength="200" value="${esc(draft)}" placeholder="Neuer Eintrag" aria-label="Neuer Eintrag" autocomplete="off" enterkeyhint="done"><button class="btn">Eintragen</button></form><div style="margin-top:20px">${todoBox(listed(n), 1, 1) || '<p class="mute">Noch leer.</p>'}</div>`, n ? `<button class="lnk" data-a="ledit" data-v="${esc(n)}">Ändern</button>` : '');
  function todoDialog() {
    const k = L.today(), w = td.pick ? 'datum' : !td.d ? 'nie' : td.d === k ? 'heute' : td.d === L.addDays(k, 1) ? 'morgen' : 'datum', chips = (a, l, v, n) => `<div class="chips" role="group" aria-label="${n}">${l.map(([x, t]) => `<button data-a="${a}" data-v="${esc(x)}" aria-pressed="${x === v}">${esc(t)}</button>`).join('')}</div>`;
    dialog(`<label for="tt" style="margin-top:0">${td.id ? 'To-do' : 'Neues To-do'}</label><input id="tt" maxlength="200" value="${esc(td.t)}" placeholder="Was steht an?" autocomplete="off" enterkeyhint="done"><p class="lb">Wann</p>${chips('tw', [['heute', 'Heute'], ['morgen', 'Morgen'], ['datum', 'Datum'], ['nie', 'Ohne Termin']], w, 'Wann')}
    ${w === 'datum' ? `<input id="tday" type="date" value="${td.d}" aria-label="Datum" style="margin-top:10px">` : ''}${td.d ? `<label for="th">Uhrzeit <small>wenn du magst</small></label><input id="th" type="time" value="${td.h}"><p class="lb">Wiederholen</p>${chips('tr', Object.entries(RP), td.r, 'Wiederholen')}` : ''}
    <p class="lb">Liste</p>${chips('tl', [['', 'Keine'], ...st.lists.map(l => [l, l])], td.l, 'Liste')}<button class="btn" style="margin-top:26px" data-a="tsave">Speichern</button>${td.id ? '<button class="btn t" data-a="tdel">Löschen</button>' : ''}<button class="btn t" data-a="shut">Abbrechen</button>`, td.id ? 'To-do ändern' : 'Neues To-do');
  }
  const keepTodo = () => { if (!td || !$('#tt')) return; td.t = $('#tt').value; if (/^\d{4}-\d\d-\d\d$/.test($('#tday')?.value)) td.d = $('#tday').value; if ($('#th')) td.h = $('#th').value.slice(0, 5); };
  function listForm(n) { dialog(`<label for="lname" style="margin-top:0">${n ? 'Liste' : 'Neue Liste'}</label><input id="lname" maxlength="40" value="${esc(n)}" placeholder="Zum Beispiel Urlaub" autocomplete="off"><button class="btn" style="margin-top:22px" data-a="lsave" data-v="${esc(n)}">Speichern</button>${n ? `<button class="btn t" data-a="ldel" data-v="${esc(n)}">Liste löschen</button>` : ''}<button class="btn t" data-a="shut">Abbrechen</button>`, 'Liste'); if (!n) $('#lname').focus(); }
  const addTodo = o => st.todo.push({ id: newId(), t: '', d: null, h: '', r: '', l: '', done: null, ...o });
  function storeTodo() {
    keepTodo(); const t = td.t.trim(); if (!t) return false; const { id, pick, ...v } = td, old = id && todo(id); v.t = t; if (!v.d) v.h = v.r = '';
    if (old) { if (old.d !== v.d || old.r !== v.r) { delete old.md; delete old.base; } Object.assign(old, v); } else addTodo(v); save(); return true;
  }

  /* ---------- Challenges ---------- */
  const pot = (seen = L.ownSeen(st)) => st.own.filter(o => !o.off && !L.ownDone(st, o, seen));
  const skillPot = () => st.mySkills.filter(o => !o.off && !L.ownSkillDone(st, o));
  function ownPage() {
    const seen = L.ownSeen(st), l = pot(seen), old = st.own.filter(o => !o.off && L.ownDone(st, o, seen)), sl = skillPot(), sold = st.mySkills.filter(o => !o.off && L.ownSkillDone(st, o)), r = o => nav('oedit', esc(o.t), '', `${o.big ? 'Erlebnis der Woche' : 'Challenge'}, ${C.AREAS[o.area]}`, `data-id="${o.id}"`), rs = o => nav('oedit', esc(o.t), '', `Skill, ${st.sk.cur?.id === o.id ? st.sk.cur.from ? 'läuft gerade' : 'gerade gezogen' : weeks(o.w)}`, `data-id="${o.id}" data-v="s"`);
    return page('Eigene Ideen', 'Was wolltest du schon lange mal machen oder lernen? Wirf es in den Topf, und irgendwann zieht der Zufall es für dich.', `<section><h3>Im Topf</h3><div>${l.map(r).join('')}${sl.map(rs).join('')}${goldRow('onew', 'Neue Idee')}</div></section>${old.length || sold.length ? `<section><h3>Schon erlebt</h3><div>${old.map(r).join('')}${sold.map(rs).join('')}</div></section>` : ''}`).replace('class="pg"', 'class="pg menu"');
  }
  function ownDialog() {
    const sk = idea.kind === 's', o = idea.id && (sk ? st.mySkills : st.own).find(x => x.id === idea.id), done = o && (sk ? L.ownSkillDone(st, o) : L.ownDone(st, o)), chips = (a, l, v, n) => `<div class="chips" role="group" aria-label="${n}">${l.map(([x, t]) => `<button data-a="${a}" data-v="${x}" aria-pressed="${x === v}">${t}</button>`).join('')}</div>`;
    dialog(`<label for="ot" style="margin-top:0">${o ? 'Deine Idee' : 'Neue Idee'}</label><input id="ot" maxlength="100" value="${esc(idea.t)}" placeholder="${sk ? 'Moonwalk tanzen' : 'Nachts Sterne schauen'}" autocomplete="off" enterkeyhint="done">
    ${o && sk ? '' : `<p class="lb">Wie groß ist sie?</p>${chips('okind', [['c', 'Bis 30 Minuten'], ['b', 'Ein paar Stunden'], ...(o ? [] : [['s', 'Ein Skill zum Lernen']])], idea.kind, 'Größe')}<p class="mute" style="margin-top:8px">${{ c: 'Kommt als Challenge des Tages.', b: 'Kommt als Erlebnis der Woche mit Termin.', s: 'Kommt als Skill-Challenge, die du über 1 bis 3 Wochen übst.' }[idea.kind]}</p>`}
    ${sk ? `<p class="lb">Wie lange brauchst du etwa?</p><div class="seg" role="group" aria-label="Zeitraum">${[1, 2, 3].map(w => `<button data-a="oweeks" data-v="${w}" aria-pressed="${idea.w === w}">${weeks(w)}</button>`).join('')}</div>
    <label for="og">Woran merkst du, dass du es kannst?</label><input id="og" maxlength="200" value="${esc(idea.goal)}" placeholder="Fünf Schritte rückwärts gleiten" autocomplete="off" enterkeyhint="done">
    <p class="lb" style="margin-bottom:0">Dein Plan <small>wenn du magst</small></p><p class="mute">Lässt du etwas frei, schlägt Daily einen einfachen Schritt vor.</p>${Array.from({ length: idea.w }, (_, i) => `<input id="op${i}" maxlength="200" value="${esc(idea.plan[i])}" placeholder="Woche ${i + 1}" aria-label="Was du in Woche ${i + 1} übst" autocomplete="off" enterkeyhint="done" style="margin-top:10px">`).join('')}
    <p class="lb">Wie lange übst du am Tag?</p>${chips('omin', [10, 15, 20, 30].map(m => [m, m + ' Min.']), idea.min, 'Minuten am Tag')}` : ''}
    <p class="lb">Was steht im Vordergrund?</p>${chips('oarea', Object.entries(C.AREAS).filter(([a]) => !sk || a === 'koerper' || a === 'koennen'), idea.area, 'Bereich')}
    <button class="btn" style="margin-top:26px" data-a="osave">${o ? 'Speichern' : 'In den Topf'}</button>${done ? '<button class="btn o" data-a="oagain">Nochmal in den Topf</button>' : ''}${o ? '<button class="btn t" data-a="odel">Löschen</button>' : ''}<button class="btn t" data-a="shut">Abbrechen</button>`, o ? 'Idee ändern' : 'Neue Idee');
  }
  const keepIdea = () => { if (!idea || !$('#ot')) return; idea.t = $('#ot').value; if ($('#og')) idea.goal = $('#og').value; [0, 1, 2].forEach(i => { if ($('#op' + i)) idea.plan[i] = $('#op' + i).value; }); };
  function challenges() {
    const k = L.today(), s = st.sk.cur && skill(st.sk.cur.id), p = paused('c'), alb = to('album', 'Album', `${L.lived(st, C, allSkills()).filter(l => l.day.slice(0, 7) === k.slice(0, 7)).length || 'Noch nichts'} erlebt`) + to('own', 'Eigene Ideen', [...st.own, ...st.mySkills].some(o => !o.off) ? `${pot().length + skillPot().length} im Topf` : 'Hinzufügen');
    if (p) return `<div class="top"><h2>${AREA.challenges}</h2><div class="nxt"><h1>Du machst Pause.</h1><p class="tip">${until(p)}Nichts läuft dir weg.</p></div></div><div class="low">${lateRow()}${s && st.sk.cur.from ? row('sk', s.t, st.sk.cur.days.includes(k) ? 'Geübt' : 'Wartet') : ''}${alb}<button class="btn" data-a="pend" data-v="c">Ich bin wieder da</button><button class="btn t" data-a="pause" data-v="c">Pause ändern</button></div>`;
    const d = day(k), c = d.c, x = chal(c.id), b = st.big.cur, bx = b && chal(b.id);
    const missed = L.bigMissed(st, k), bigNow = b && b.on === k, bigDone = st.big.log.find(l => l.ok && L.monday(l.to) === L.monday(k));
    let head, act;
    if (bigNow) {
      head = `<h1>${bx.t}</h1><p class="tip">${['Heute', b.time && b.time + ' Uhr', b.who && 'mit ' + esc(b.who)].filter(Boolean).join(', ')}</p>`;
      act = `<button class="btn" data-a="bigdone">Ich habe es erlebt</button><button class="btn t" data-a="big">Termin ändern</button>`;
    } else if (c.done) {
      head = `<h1>${c.text ? '„' + esc(c.text) + '“' : 'Geschafft.'}</h1><p class="tip">${x.t}<br>Steht jetzt im Album.</p>`;
      act = `<button class="btn o" data-a="cmemo">${c.text || c.good ? 'Erlebnis ansehen' : 'Kurz festhalten'}</button>`;
    } else {
      head = `<h1>${x.t}</h1><p class="tip">${c.ok ? 'Leg das Handy weg und mach es.' : x.tip}</p>`;
      act = c.ok ? `<button class="btn" data-a="cdone">Geschafft</button>` : `<button class="btn" data-a="cok">Ich bin dabei</button>`;
      if (!c.swapped) act += '<button class="btn t" data-a="cswap">Geht heute nicht</button>';
    }
    const q = s && st.sk.cur.from && L.skillState(st.sk.cur, s, k, st);
    const sk = !s ? row('skdraw', 'Skill-Challenge', '<em>Aufdecken</em>') : !q ? row('sk', s.t, '<em>Neu</em>') : row('sk', s.t, q.done >= q.total ? '<em>Zeit für den Beweis</em>' : q.left < 0 ? '<em>Zeit ist um</em>' : q.today ? 'Geübt' : `Tag ${q.no} von ${q.total}`);
    const bg = bigNow ? '' : missed ? row('bigask', bx.t, '<em>Hat es geklappt?</em>') : b ? row('big', bx.t, b.on ? `${inWeek(b.on, k)}${b.time ? ', ' + b.time : ''}` : '<em>Termin wählen</em>') : bigDone ? row('bmemo', chal(bigDone.id).t, 'Erlebt', `data-k="${bigDone.to}"`) : '';
    return `<div class="top"><h2>${AREA.challenges}</h2><div class="nxt">${head}</div></div><div class="low">${lateRow()}${bigNow && !c.done ? row('cinfo', x.t, c.ok ? 'Läuft' : 'Challenge') : ''}${sk}${bg}${alb}${act}</div>`;
  }
  function ende() {
    const k = L.today(), v = L.view(st, k), n = v.lights.filter(Boolean).length, d = day(k);
    return `<div class="top"><div class="head"><p>${long(k)}</p>${YEAR}</div><h1>Fertig für heute. Leg mich weg.</h1></div><div class="low">${d.note?.trim() ? `<p class="qt">„${esc(d.note)}“</p>` : ''}<p style="margin:14px 0 6px">${n ? (n === 1 ? 'Ein Licht brennt' : `${['', '', 'Zwei', 'Drei'][n]} Lichter brennen`) + ' in deinem Bild.' : 'Morgen kommt ein neuer Berg.'}</p>${rbRow()}<button class="btn t" data-a="reopen">Noch etwas nachtragen</button></div>`;
  }

  /* ---------- Woche ---------- */
  const CHEV = '<i class="chev" aria-hidden="true"></i>';
  /* Eine Zeile, die weiterführt */
  const nav = (a, l, r, sub, x = '') => `<button class="row nx" data-a="${a}" ${x}><span>${l}${sub ? `<small>${sub}</small>` : ''}</span>${r ? `<span class="mute">${r}</span>` : ''}${CHEV}</button>`;
  const to = (p, l, r, sub, id) => nav('page', l, r, sub, `data-v="${p}"${id ? ` data-id="${id}"` : ''}`);
  const thisWeek = () => wk || (tab === 'start' && rb) || L.monday(L.today()), wdays = m => [0, 1, 2, 3, 4, 5, 6].map(i => L.addDays(m, i)), upTo = m => { const e = L.addDays(m, 6), n = L.today(); return e < n ? e : n; };
  const span = m => `${date(m, { day: 'numeric', month: 'short' })} bis ${date(L.addDays(m, 6), { day: 'numeric', month: 'short' })}`;
  const SAY = { d: 'geschafft', x: 'ausgelassen', o: 'offen', f: 'frei', z: 'kommt noch', '': 'noch nicht dabei' };
  const mk = c => `<i class="mk ${c || 'n'}"></i>`;
  /* ---------- Rückblick am Sonntag ---------- */
  let rb = null;
  const rbRow = () => { if (!L.reviewOpen(L.today())) return ''; const m = L.monday(L.today()); return `<button class="door" data-a="rb"><span><small><em>Rückblick</em></small><b>Deine Woche</b></span><span>${+m.slice(8)}. bis ${date(L.addDays(m, 6), { day: 'numeric', month: 'numeric' })}</span></button>`; };
  const ZAHL = ['', 'Ein Erlebnis', 'Zwei Erlebnisse', 'Drei Erlebnisse', 'Vier Erlebnisse', 'Fünf Erlebnisse', 'Sechs Erlebnisse'];
  function review() {
    const now = L.today(), cur = rb === L.monday(now), end = L.addDays(rb, 6), w = L.weekReview(st, C, allSkills(), cur ? now : end), ds = wdays(rb), n = w.lived.length;
    const on = has('habits'), hw = on ? Habits.week(rb, end) : [], open = cur && on ? Habits.left().map(h => h.name) : [];
    const dy = x => `${x} ${x === 1 ? 'Tag' : 'Tage'}`;
    const goal = h => h.goal >= 1 && h.goal < 7, cell = (h, v) => v === 1 ? 'd' : v === 2 ? 'o' : v === 0 ? 'x' : v === -1 ? 'z' : goal(h) ? 'f' : '';
    const hold = x => `<small>${goal(x.h) ? `${x.done} von ${x.h.goal} in dieser Woche` : x.run > 1 ? `${x.run} Tage in Folge` : `${x.done}-mal geschafft`}</small>`;
    const dots = x => `<span class="dts" role="img" aria-label="${ds.map((k, i) => `${DAYS[i]} ${SAY[cell(x.h, x.days[i])]}`).join(', ')}">${ds.map((k, i) => mk(cell(x.h, x.days[i]))).join('')}</span>`;
    const sk = [st.sk.cur, ...st.sk.log].filter(Boolean).map(c => [skill(c.id)?.t, c.days.filter(k => k >= rb && k <= end).length]).filter(c => c[0] && c[1]);
    const facts = [...sk.map(([t, x]) => ['Skill geübt', `${x}-mal`, t]), has('todos') && w.todos ? ['To-dos erledigt', w.todos] : null, w.screen != null ? ['Bildschirmzeit', `${dur(w.screen)} am Tag`, w.before > w.screen ? `${dur((w.before - w.screen) * 7)} zurückgewonnen` : ''] : null].filter(Boolean);
    return `<div class="pano rbp" id="rbp"><button class="back" data-a="rbx"><i class="chev" aria-hidden="true"></i><span>Start</span></button><div>${ds.map(k => `<button data-a="show" data-k="${k}" aria-label="${long(k)}" ${k > now || k < (L.firstDay(st) || now) ? 'disabled' : ''}></button>`).join('')}</div></div>
    <div class="pg rb"><div class="dn" aria-hidden="true">${ds.map((k, i) => `<span>${DAYS[i]}</span>`).join('')}</div>
      <div class="head" style="margin-top:22px"><p class="mute">${span(rb)}</p><span style="display:flex;gap:8px"><button class="arr" data-a="rbw" data-n="-7" aria-label="Woche davor" ${rb <= L.monday(L.firstDay(st) || now) ? 'disabled' : ''}>‹</button><button class="arr" data-a="rbw" data-n="7" aria-label="Woche danach" ${cur ? 'disabled' : ''}>›</button></span></div>
      <h1 style="margin-top:10px">${!has('challenges') && !n ? 'Deine Woche.' : n ? `${ZAHL[n] || n + ' Erlebnisse'} in dieser Woche.` : 'Eine ruhige Woche.'}</h1>
      ${open.length ? `<button class="row rbo" data-a="tab" data-v="habits"><span>Heute noch offen: ${esc(open.slice(0, 2).join(', '))}${open.length > 2 ? ` und ${open.length - 2} mehr` : ''}</span>${CHEV}</button>` : ''}
      ${hw.filter(x => x.h.kind === 'not').map(x => { const all = Habits.freeDays(x.h, cur ? now : end), eur = Habits.saved(x.h, cur ? now : end); return `<section class="rbq"><b>${x.run}</b><div><h3>${Habits.T(x.run)} ${esc(x.h.label)}</h3><p class="mute">${[`${dy(x.days.filter(v => v === 1).length)} in dieser Woche`, x.run < all ? `insgesamt ${all}` : '', eur ? `${Math.floor(eur).toLocaleString('de-DE')}\u00a0€\u00a0gespart` : ''].filter(Boolean).join(', ')}</p></div></section>`; }).join('')}
      ${n ? `<section><h3>Was du erlebt hast</h3>${lived(w.lived)}</section>` : ''}
      ${w.notes.length ? `<section><h3>Was gut war</h3><dl class="nts">${w.notes.map(x => `<div><dt>${date(x.day, { weekday: 'short' })}</dt><dd>${esc(x.text)}</dd></div>`).join('')}</dl></section>` : ''}
      ${hw.some(x => x.h.kind !== 'not') ? `<section><h3>Wie deine Habits halten</h3>${hw.filter(x => x.h.kind !== 'not').map(x => `<button class="row nx" data-a="hopen" data-id="${x.h.id}"><span>${esc(x.h.name)}${x.h.kind === 'time' ? '<small>Im Schnitt am Tag</small>' : hold(x)}</span>${x.h.kind === 'time' ? `<span>${x.avg === null ? 'Kein Eintrag' : Habits.hm(x.avg) + ' Std.'}</span>` : dots(x)}</button>`).join('')}</section>` : ''}
      ${facts.length ? `<section>${facts.map(([l, v, s]) => `<div class="row nx"><span>${l}${s ? `<small>${s}</small>` : ''}</span><span>${v}</span></div>`).join('')}</section>` : ''}
      <button class="btn o" style="margin:34px 0 26px" data-a="rbx">Fertig</button></div>`;
  }
  function paintWeek() { const m = rb, now = L.today(); setTimeout(() => { const e = $('#rbp'); if (!e || e.querySelector('canvas')) return; e.prepend(Scene.pano(MOOD[+m.slice(5, 7) - 1], seed(m), L.season(m), L.season(L.addDays(m, 6)), wdays(m).map(k => k > now || k < L.firstDay(st) ? null : L.view(st, k)), 960, 760)); }, 0); }

  /* ---------- Unterseiten von Woche und Mehr ---------- */
  const page = (t, sub, html, extra = '', wide) => { const p = pages.at(-2), up = p ? PAGES[p.p].name(p.id) : tab === 'start' && rb ? 'Rückblick' : AREA[tab]; return `<div class="top"><div class="head"><button class="back" data-a="back"><i class="chev" aria-hidden="true"></i><span>${esc(up)}</span></button>${extra}</div><h2 style="margin-top:8px;overflow-wrap:anywhere">${t}</h2>${sub ? `<p class="mute" style="margin-top:4px">${sub}</p>` : ''}</div>${wide ? html : `<div class="pg">${html}</div>`}`; };
  const PAGES = {
    album: { name: () => 'Album', html: () => album() },
    own: { name: () => 'Eigene Ideen', html: () => ownPage() },
    liste: { name: id => id, ok: id => st.lists.includes(id), html: id => listPage(id) }, ohne: { name: () => 'Ohne Termin', html: () => listPage('') },
    compass: { name: () => 'Kompass', html() { const cp = L.compass(st, C, allSkills(), upTo(thisWeek())), v = Object.values(cp), top = Math.max(...v, 1), low = Math.min(...v), sum = v.reduce((a, b) => a + b, 0);
      return page('Kompass', 'Deine Erlebnisse in vier Wochen. Wo wenig ist, zieht der Zufall öfter.', `<div style="margin-top:24px">${Object.entries(C.AREAS).map(([a, t]) => `<div class="bar ${sum && cp[a] === low ? 'lo' : ''}"><span>${t}</span><div><i style="width:${cp[a] / top * 100}%"></i></div><span>${cp[a]}</span></div>`).join('')}</div>`); } },
    screen: { name: () => 'Bildschirmzeit', html() { const m = thisWeek(), sc = st.screen[m], prev = st.screen[L.addDays(m, -7)], max = Math.max(sc || 0, prev || 0, 1), sb = (t, v) => v == null ? '' : `<div class="bar s"><span>${t}</span><div><i style="width:${v / max * 100}%"></i></div><span>${dur(v)}</span></div>`;
      return page('Bildschirmzeit am Tag', span(m), `<div style="margin-top:24px">${sb('Vorwoche', prev)}${sb(m === L.monday(L.today()) ? 'Jetzt' : 'Woche', sc)}</div>${sc != null && prev != null && prev > sc ? `<p style="margin-top:10px">${dur((prev - sc) * 7)} in dieser Woche zurückgewonnen.</p>` : ''}
        <div class="seg" style="align-items:end;margin-top:4px"><div><label for="sh">Stunden</label><input id="sh" inputmode="numeric" maxlength="2" value="${sc == null ? '' : Math.floor(sc / 60)}"></div><div><label for="sm">Minuten</label><input id="sm" inputmode="numeric" maxlength="2" value="${sc == null ? '' : sc % 60}"></div><button style="min-height:52px" data-a="screen">Eintragen</button></div><p class="mute" style="margin-top:14px">Den Durchschnitt findest du auf dem iPhone unter Einstellungen, Bildschirmzeit.</p>`); } },
    done: { name: () => 'Erledigt', html: () => page('Erledigt', 'Die letzten 30 Tage. Tipp auf das Kästchen, um etwas zurückzuholen.', `<div style="margin-top:22px">${todoBox(st.todo.filter(t => t.done).sort((a, b) => a.done < b.done ? 1 : -1)) || '<p class="mute">Nichts mehr hier.</p>'}</div>`) },
    settings: { name: () => 'Einstellungen', html() {
      const inApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone, sw = (v, t) => `<button class="row nx" data-a="area" data-v="${v}" aria-pressed="${has(v)}"><span>${AREA[v]}<small>${t}</small></span><span class="sw"><i></i></span></button>`;
      return page('Einstellungen', '', `<section><h3>Bereiche</h3>${sw('challenges', 'Tag, Woche, Skill, Album')}${sw('todos', 'Heute, Demnächst, Listen')}${sw('habits', 'Abhaken, Dauer, freie Tage')}</section>${has('challenges') ? `<section><h3>Pause</h3>${pauseRow(AREA.challenges)}</section>` : ''}
        <section><h3>Daily</h3>${to('backup', 'Sicherung', st.backup ? ago(st.backup) : 'Noch keine')}${frueher(1).length ? nav('hmove', 'Frühere Habits übernehmen') : ''}${to('how', 'So funktioniert Daily')}${inApp || framed() ? '' : to('home', 'Auf den Home-Bildschirm')}${nav('wipe', '<span style="color:var(--red)">Alles löschen</span>')}</section><p class="mute" style="margin-top:24px">Version 0.19.0</p>`).replace('class="pg"', 'class="pg menu"');
    } },
    backup: { name: () => 'Sicherung', html: () => page('Sicherung', `Letzte Sicherung: ${st.backup ? date(st.backup, { day: 'numeric', month: 'long', year: 'numeric' }) : 'noch keine'}`, '<p style="margin-top:16px">Deine Einträge und Fotos liegen nur auf diesem Gerät. Speichere ab und zu eine Datei, zum Beispiel in „Dateien“.</p><p class="mute" style="margin-top:10px">Videos sind dafür zu groß, in der Datei steckt nur ihr Vorschaubild. Sichere sie einzeln über „Teilen oder sichern“.</p><p class="mute" style="margin-top:10px">Der Bereich 2027 hat seine eigene Sicherung.</p><button class="btn o" style="margin-top:22px" data-a="export">Sicherung speichern</button><button class="btn t" data-a="import">Sicherung einspielen</button>') },
    how: { name: () => 'So funktioniert Daily', html: () => page('So funktioniert Daily', '', `<div class="txt"><p><b>Habits</b> gibt es in drei Arten: Was du öfter tun willst, hakst du ab. Worauf du verzichtest, zählt die freien Tage von allein, und du trägst nur einen Rückfall ein. Bei Dauern wie Schlaf gibst du Stunden und Minuten ein. Tipp auf einen Habit, um Kalender und Verlauf zu sehen oder einen Tag nachzutragen.</p><p><b>To-dos</b> hakst du ab, und sie sind weg. Erledigtes verschwindet am nächsten Tag und steht noch 30 Tage unter „Erledigt“. Was liegen bleibt, wandert auf den nächsten Tag. Nach drei Tagen fragt Daily, ob es noch wichtig ist. Mitteilungen kann Daily nicht schicken.</p><p><b>Challenges</b> zieht der Zufall: jeden Tag eine kleine, einmal pro Woche ein größeres Erlebnis und dazu ein Skill in 1 bis 3 Wochen. Was du geschafft hast, landet von selbst im Album. Unter „Eigene Ideen“ wirfst du selbst etwas in den Topf. Der Zufall zieht es ab und zu, bis du es erlebt hast. Das geht auch mit Skills, die du über 1 bis 3 Wochen lernen willst. Tauschen geht nur, wenn etwas wirklich nicht möglich ist. Deine Rückmeldung bestimmt, wie viel dir der Zufall zutraut.</p><p><b>Dein Weg</b> hält bei jedem Skill den Fortschritt fest: zum Anfang und dann jede Woche ein Foto oder kurzes Video. Hast du den Skill geschafft, steht der ganze Weg im Album.</p><p>Das Bild zeigt, was du erlebst. In den drei Hütten brennt Licht, wenn du die Challenge geschafft, deinen Skill geübt oder das Erlebnis der Woche erlebt hast, und mit jedem Licht wird es klarer. Tageslicht und Jahreszeit laufen draußen mit.</p><p><b>Der Rückblick</b> steht jeden Sonntag oben im Start.</p><p class="mute">Ein Tag endet bei Daily erst um 4 Uhr morgens.</p></div>`) },
    home: { name: () => 'Home-Bildschirm', html: () => page('Auf den Home-Bildschirm', '', '<p style="margin-top:16px">Öffne Daily in Safari, tippe auf das Teilen-Symbol und dann auf „Zum Home-Bildschirm“. Die App dort hat ihren eigenen Speicher.</p>') }
  };
  /* Zeigt die oberste Unterseite. Gibt es ihren Inhalt nicht mehr, geht es eine Ebene zurück. */
  function sub() { while (pages.length) { const p = pages.at(-1), q = PAGES[p.p]; if (!q.ok || q.ok(p.id)) return q.html(p.id); pages.pop(); } return ''; }
  const pkey = l => (l.kind === 'c' ? 'c-' : 'b-') + l.day, title = l => l.kind === 's' ? skill(l.id)?.t || 'Skill' : chal(l.id).t;
  const lived = list => `<ul class="lst">${list.map(l => { const p = Photos.keys.has(pkey(l)); return `<li><div><p class="mute">${date(l.day, { weekday: 'short', day: 'numeric', month: 'long' })}${l.kind === 's' ? `, ${l.days.length ? `gelernt in ${l.days.length + (l.b || 0)} ${l.days.length + (l.b || 0) === 1 ? 'Einheit' : 'Einheiten'}` : 'gekonnt'}` : ''}${l.who ? ', mit ' + esc(l.who) : ''}${l.first ? ', zum ersten Mal' : ''}</p><p>${title(l)}</p>${l.text ? `<q>${esc(l.text)}</q>` : ''}</div>${p && l.kind !== 's' ? `<img data-ph="${pkey(l)}" alt="Dein Foto" decoding="async">` : ''}${l.kind === 's' ? wayOf(l) : ''}</li>`; }).join('')}</ul>`;

  /* Der Weg eines Skills: eine Aufnahme zum Anfang (0) und eine je Woche (1 bis 3). Schlüssel: s-Skill-Startdatum-Woche */
  const SK = /^s-(.+)-(\d{4}-\d\d-\d\d)-([0-3])$/, MAXMB = 80;
  const shots = (id, to) => [...Photos.keys].map(key => { const m = SK.exec(key); return m && m[1] === id && m[2] <= to ? { key, from: m[2], n: +m[3] } : null; }).filter(Boolean).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : a.n - b.n);
  const slot = n => n ? `Woche ${n}` : 'Anfang', film = k => Photos.keys.has('v' + k.slice(1));
  const tile = (x, t, k = '') => `<button class="shot" data-a="shot" data-id="${x.key}" data-k="${k}" aria-label="${t}, ${film(x.key) ? 'Video' : 'Foto'} ansehen"><span class="ph"><img data-ph="${x.key}" alt="" decoding="async">${film(x.key) ? '<i class="play"></i>' : ''}</span>${t}</button>`;
  function wayOf(l) { const all = shots(l.id, l.to || l.day), last = all.at(-1)?.from; return all.length ? `<div class="way">${all.map(x => tile(x, x.from === last ? slot(x.n) : 'Früher', l.day)).join('')}</div>` : ''; }
  function wayNow(q) {
    const c = st.sk.cur, w = L.skillWeek(c, q), all = shots(c.id, c.from), mine = all.filter(x => x.from === c.from), ns = [0, 1, 2, 3].filter(n => mine.some(x => x.n === n) || !n || (n >= w.first && n <= c.w));
    return `<p class="lb" style="margin-bottom:0">Dein Weg</p><p class="mute">Jede Woche ein Foto oder kurzes Video. Es bleibt auf diesem Gerät.</p><div class="way">${all.filter(x => x.from !== c.from).map(x => tile(x, 'Früher')).join('')}${ns.map(n => { const x = mine.find(y => y.n === n); return x ? tile(x, slot(n)) : `<button class="shot ${n === w.now ? 'cur' : ''}" data-a="snap" data-id="s-${c.id}-${c.from}-${n}" ${n > w.now ? 'disabled' : ''} aria-label="${slot(n)}${n > w.now ? ', kommt noch' : ' festhalten'}"><span class="ph">${n > w.now ? '' : '+'}</span>${slot(n)}</button>`; }).join('')}</div>`;
  }
  /* Eine Aufnahme groß ansehen. where = Tag, aus dessen Ansicht man kam, 'sk' für den Skill, '' für die Seite dahinter */
  let view = null, clip = null;
  function freeClip() { if (clip) URL.revokeObjectURL(clip); clip = null; }
  async function shotDialog(key, where) {
    const m = SK.exec(key), cur = st.sk.cur, own = !!cur && m[1] === cur.id && m[2] === cur.from, all = shots(m[1], own ? cur.from : view?.to || m[2]), i = all.findIndex(x => x.key === key), t = m[2] === all.at(-1).from ? slot(+m[3]) : `Früher, ${slot(+m[3])}`, isFilm = film(key);
    const me = view = { key, where, to: view?.to || m[2], file: null }, arr = (d, s, l) => `<button class="arr" data-a="shotgo" data-id="${all[i + d]?.key || ''}" aria-label="${l}" ${all[i + d] ? '' : 'disabled'}>${s}</button>`;
    dialog(`<div class="shotbig">${isFilm ? '<video controls playsinline loop></video>' : `<img data-ph="${key}" alt="${t}">`}</div><div class="head">${arr(-1, '‹', 'Aufnahme davor')}<div style="text-align:center"><h3>${t}</h3><p class="mute">${skill(m[1])?.t || 'Skill'}</p></div>${arr(1, '›', 'Aufnahme danach')}</div>
    ${framed() ? '' : '<button class="btn o" style="margin-top:22px" data-a="shotshare">Teilen oder sichern</button>'}${own ? `<button class="btn t" data-a="snap" data-id="${key}">Andere Aufnahme</button>` : ''}<button class="btn t" data-a="shotdel">Aufnahme löschen</button><button class="btn t" data-a="shotback">Zurück</button>`, 'Aufnahme');
    try {
      const data = await Photos.get(isFilm ? 'v' + key.slice(1) : key); if (view !== me || !data) return;
      const type = isFilm ? data.type : 'image/jpeg', buf = isFilm ? data.buf : Uint8Array.from(atob(data.split(',')[1]), c => c.charCodeAt(0));
      me.file = new File([buf], `daily-${m[1]}-${slot(+m[3]).toLowerCase().replace(' ', '-')}.${{ 'video/quicktime': 'mov', 'video/webm': 'webm', 'image/jpeg': 'jpg' }[type] || 'mp4'}`, { type });
      const v = $('#dlg video'); if (v) { v.poster = await Photos.get(key); if (view === me) v.src = clip = URL.createObjectURL(me.file); }
    } catch { toast('Die Aufnahme ließ sich nicht laden'); }
  }
  async function snap(key, f) {
    const isFilm = f.type ? f.type.startsWith('video/') : /\.(mov|mp4|m4v|webm)$/i.test(f.name);
    if (isFilm && f.size > MAXMB * 1048576) return toast('Das Video ist zu groß. Nimm höchstens 30 Sekunden');
    toast('Wird gespeichert …', 60000); const open = !$('#dlg').hidden;
    try {
      if (isFilm) await Photos.putShot(key, await Photos.still(f), { type: f.type || 'video/mp4', buf: await f.arrayBuffer() }); else await Photos.putShot(key, await Photos.shrink(f));
    } catch (e) { return toast(e?.name === 'QuotaExceededError' ? 'Der Speicher ist voll' : isFilm ? 'Das Video ließ sich hier nicht speichern' : 'Das Foto ließ sich hier nicht speichern'); }
    try { navigator.storage?.persist?.()?.catch(() => { }); } catch { }
    /* Nur zurück zum Skill, wenn dort noch gewartet wird. */
    if (open && !$('#dlg').hidden && st.sk.cur && ['Aufnahme', 'Festhalten', skill(st.sk.cur.id).t].includes(shownDlg) && SK.exec(key)[1] === st.sk.cur.id) skDialog(); else if ($('#dlg').hidden) render();
    toast('Festgehalten');
  }

  /* ---------- Album ---------- */
  const mDays = m => { const n = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), f = L.firstDay(st) || L.today(); return Array.from({ length: n }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`).filter(k => k >= f); };
  function album() {
    const now = L.today(), m = mon || now.slice(0, 7), ds = mDays(m), all = L.lived(st, C, allSkills()), lv = all.filter(l => l.day.slice(0, 7) === m);
    const cp = L.compass(st, C, allSkills(), now), min = Math.min(...Object.values(cp)), low = Object.keys(cp).filter(a => cp[a] === min);
    const hint = !Object.values(cp).some(Boolean) ? 'Noch leer' : low.length === Object.keys(cp).length ? 'Ausgeglichen' : low.length > 1 ? `${low.length} Bereiche ${min ? 'selten' : 'fehlen'}` : `${C.AREAS[low[0]]} ${min ? 'selten' : 'fehlt'}`;
    const best = lv.find(l => l.text && l.good === 3) || lv.find(l => l.text);
    return page('Album', '', `<div class="pg head wknav"><button class="arr" data-a="mon" data-n="-1" aria-label="Monat zurück" ${m <= (L.firstDay(st) || now).slice(0, 7) ? 'disabled' : ''}>‹</button><div style="text-align:center"><h3>${date(m + '-01', { month: 'long' })}</h3><p class="mute">${m.slice(0, 4)}</p></div><button class="arr" data-a="mon" data-n="1" aria-label="Monat vor" ${m >= now.slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <div class="pano" id="pano"><div>${ds.map(k => `<button data-a="show" data-k="${k}" aria-label="${long(k)}" ${k > now ? 'disabled' : ''}></button>`).join('')}</div></div>
    <div class="pg"><p class="mute">Geschaffte Challenges landen hier von selbst. Jeder Streifen ist ein Tag, jedes Licht ein Erlebnis.</p>
    <div class="stats"><div><b>${lv.length}</b>${lv.length === 1 ? 'Erlebnis' : 'Erlebnisse'}</div><div><b>${lv.filter(l => l.first).length}</b>zum ersten Mal</div><div><b>${lv.filter(l => l.good === 3).length}</b>sehr gutgetan</div></div>
    ${best ? `<p class="qt" style="font-size:27px;margin-top:34px">„${esc(best.text)}“</p>` : ''}
    <section><h3>Was du erlebt hast</h3>${lv.length ? lived(lv) : '<p class="mute">Dein erstes Erlebnis in diesem Monat landet hier.</p>'}</section><section class="end">${to('compass', 'Kompass', hint)}${pauseRow('Pause')}</section></div>`, '', 1);
  }
  /* Jeder Monat hat im Album sein eigenes Licht. */
  const MOOD = ['dawn', 'day', 'dawn', 'day', 'dawn', 'day', 'dusk', 'dusk', 'dawn', 'day', 'dusk', 'day'];
  function paintPano() { const m = mon || L.today().slice(0, 7), now = L.today(); setTimeout(() => { const e = $('#pano'); if (!e || e.querySelector('canvas')) return; const ds = mDays(m); e.prepend(Scene.pano(MOOD[+m.slice(5) - 1], seed(m), L.season(ds[0]), L.season(ds[ds.length - 1]), ds.map(k => k > now ? null : L.view(st, k)))); }, 0); if ($('#pano')) $('#pano').style.minHeight = $('#pano').clientWidth * 560 / 960 + 'px'; }

  const ago = k => { const n = L.diff(k, L.today()); return n <= 0 ? 'Heute' : n === 1 ? 'Gestern' : `Vor ${n} Tagen`; };
  const pauseRow = t => { const p = paused('c'); return nav('pause', t, p ? p.to ? `Bis ${short(p.to)}` : 'An' : 'Aus'); };
  const framed = () => { try { return window.top !== window; } catch { return true; } };

  /* ---------- Zeichnen ---------- */
  /* Das Panorama steht hinter Start, Challenges und Dialogen in voller Größe. */
  let home = true;
  function background() {
    const k = L.today(); if (!home && !document.body.classList.contains('full')) { $('#bg').hidden = true; return; }
    backdrop(skyNow(), st.ready ? seed(k) : 5, !st.ready ? { clear: 1, lights: [1, 0, 0] } : has('challenges') ? L.view(st, k) : { clear: 1, lights: [] }, k);
  }
  function render() {
    const act = document.activeElement, id = act?.id, a = act?.dataset?.a, sel = a && `[data-a="${a}"]${['id', 'k', 'v', 'i', 'n'].map(x => act.dataset[x] ? `[data-${x}="${CSS.escape(act.dataset[x])}"]` : '').join('')}`;
    const app = $('#app'), k = L.today(), closed = st.ready && !!st.days[k]?.closed && tab === 'start' && !pages.length;
    if (st.ready) ensure(k);
    if (rb && !L.reviewOpen(k)) rb = null;
    const html = !st.ready ? start() : (pages.length && sub()) || (rb && tab === 'start' ? review() : closed ? ende() : tab === 'start' ? overview() : tab === 'habits' ? '' : tab === 'todos' ? todos() : challenges());
    home = !st.ready || (!pages.length && !(rb && tab === 'start') && (tab === 'start' || tab === 'challenges'));
    const hb = st.ready && tab === 'habits' && !pages.length; Habits.show(hb); app.className = home ? 'home' : hb ? 'bare' : '';
    const ns = ['start', ...L.AREAS.filter(has)];
    app.innerHTML = html + (st.ready ? `<nav aria-label="Bereiche"><div style="grid-template-columns:repeat(${ns.length},auto)">${ns.map(t => `<button data-a="tab" data-v="${t}" ${tab === t ? 'aria-current="page"' : ''}><span>${AREA[t]}</span></button>`).join('')}</div></nav>` : '');
    $('#bg').className = closed ? 'end' : ''; background();
    if ($('#pano')) paintPano(); if ($('#rbp')) paintWeek();
    Photos.watch(app); stamp = k + skyNow();
    const f = $('#dlg').hidden && (id ? document.getElementById(id) : sel && app.querySelector(sel)); if (f) f.focus({ preventScroll: true });
  }

  /* ---------- Dialoge ---------- */
  let back;
  let shownDlg = ''; function dialog(html, label, full) { back = back || document.activeElement; const e = $('#dlg'), y = e.hidden || shownDlg !== label ? 0 : e.scrollTop; shownDlg = label; freeClip(); if (label !== 'Aufnahme') view = null; $('#toast').classList.remove('on'); e.className = full ? 'full' : ''; document.body.classList.toggle('full', !!full); background(); e.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(label).replace(/&amp;(amp|lt|gt|quot|#39);/g, '&$1;')}" tabindex="-1">${html}</div>`; e.hidden = false; e.scrollTop = y; Photos.watch(e); $('#app').inert = true; document.body.style.overflow = 'hidden'; e.firstChild.focus({ preventScroll: true }); }
  function shut() { freeClip(); view = null; $('#dlg').hidden = true; $('#dlg').innerHTML = ''; $('#app').inert = false; document.body.classList.remove('full'); background(); document.body.style.overflow = ''; memo = late = td = idea = null; const d = back?.dataset; const t = back?.isConnected ? back : d?.a && $(`#app [data-a="${d.a}"]${d.id ? `[data-id="${CSS.escape(d.id)}"]` : ''}`); t?.focus({ preventScroll: true }); back = null; }
  const ask = (t, p, b, a, bad) => dialog(`<h2>${t}</h2><p style="margin-top:10px">${p}</p><button class="btn ${bad ? 'bad' : ''}" data-a="${a}">${b}</button><button class="btn t" data-a="shut">Abbrechen</button>`, t);
  const why = (t, a, list) => dialog(`<h2>Warum geht es nicht?</h2><p style="margin-top:10px">${t}</p>${list.map(x => `<button class="btn o" data-a="${a}">${x}</button>`).join('')}<button class="btn t" data-a="shut">Ich versuche es doch</button>`, 'Warum geht es nicht?');

  /* Erlebnis der Woche */
  function bigDialog() {
    const b = st.big.cur, x = chal(b.id), k = L.today();
    dialog(`<p class="mute">Erlebnis der Woche, ${C.AREAS[x.area]}${x.h ? `, etwa ${x.h} Stunden` : ''}</p><h2 style="margin-top:6px">${x.t}</h2><p style="margin-top:12px">${x.tip}</p>
    <p class="lb">Wann?</p><div class="chips" role="group" aria-label="Tag">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => L.addDays(k, i)).filter(d => !L.pauseOn(st, d, 'c')).map(d => `<button data-a="bon" data-k="${d}" aria-pressed="${b.on === d}">${d === k ? 'Heute' : short(d)}</button>`).join('')}</div>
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
    const main = !q ? `${had ? `<p style="margin-top:12px">Beim letzten Mal hast du ${had} ${had === 1 ? 'Einheit' : 'Einheiten'} geschafft. Du machst dort weiter.</p>` : ''}<button class="btn" data-a="skgo">${had ? 'Weitermachen' : 'Heute anfangen'}</button>` : fin ? `<p style="margin-top:14px">${q.stage ? q.goal : s.proof || s.goal}</p><button class="btn ${prove ? '' : 'o'}" data-a="skwin">Ich kann es</button>${cur.x ? '' : `<button class="btn ${prove ? 'o' : ''}" data-a="skmore">Noch drei Tage üben</button>`}<button class="btn ${prove || !cur.x ? 'o' : ''}" data-a="sknot">Noch nicht</button>`
      : `<p class="lb" style="margin-bottom:0">Heute, etwa ${s.min} Minuten</p><ul class="steps" style="margin-top:8px">${q.steps.map(x => `<li>${x}</li>`).join('')}</ul>${q.behind > 1 && !q.today && !cur.x ? `<p class="mute" style="margin-top:10px">Du bist ${q.behind} Einheiten zurück. Mach heute einfach weiter oder ändere den Zeitraum.</p>` : ''}<button class="btn ${q.today ? 'o' : ''}" data-a="sktick" aria-pressed="${q.today}">${q.today ? 'Heute geübt' : 'Ich habe geübt'}</button>`;
    dialog(`<p class="mute">Skill-Challenge, ${weeks(cur.w)}</p><h2 style="margin-top:4px">${s.t}</h2><p style="margin-top:10px">${aim(s, cur.w)}</p>${q ? `<div class="prog" role="img" aria-label="${q.done} von ${q.total} Einheiten"><i style="width:${Math.min(100, q.done / q.total * 100)}%"></i></div><p class="mute">${q.done} von ${q.total} Einheiten, ${q.left > 0 ? `noch ${q.left} ${q.left === 1 ? 'Tag' : 'Tage'}` : q.left === 0 ? 'heute ist der letzte Tag' : 'der Zeitraum ist um'}</p>` : ''}${main}${q ? wayNow(q) : ''}
    <div class="meta">${s.own ? '<div class="row"><span>Woher</span><span>Deine eigene Idee</span></div>' : `<div class="row"><span>Du brauchst</span><span>${s.need}</span></div>`}${s.own || cur.w < s.w ? '' : `<div class="row"><span>Beweis</span><span>${s.proof}</span></div>`}${s.tip ? `<div class="row"><span>Wenn es hakt</span><span>${s.tip}</span></div>` : ''}</div>
    <p class="lb">Zeitraum</p><div class="seg" role="group" aria-label="Zeitraum">${[1, 2, 3].map(w => `<button data-a="skw" data-v="${w}" aria-pressed="${cur.w === w}" ${q && w * 7 <= past && w !== cur.w ? 'disabled' : ''}>${weeks(w)}</button>`).join('')}</div><p class="mute" style="margin-top:8px">${cur.w === s.w ? 'So ist der Plan gedacht.' : cur.w < s.w ? 'Weniger Zeit heißt kleineres Ziel.' : 'Du wiederholst die Schritte öfter.'}</p>
    <p class="lb">Plan</p>${s.steps.filter(x => x[0] <= o).map(x => `<div class="row wrap"><span><span class="mute">${rng(x)}</span><br>${x[2]}</span></div>`).join('')}
    <button class="btn o" data-a="shut">Schließen</button>${q && !fin ? '<button class="btn t" data-a="skwin">Ich kann es schon</button>' : ''}<button class="btn t" data-a="skno">Das geht bei mir nicht</button>`, s.t);
  }
  /* Nachtragen: ein vergangener Tag zum Abhaken */
  function lateDialog(k) {
    const d = day(k), c = d.c, cur = st.sk.cur; late = late || { k, was: !!c?.done, note: d.note || '' };
    const chk = (a, on, t, sub) => `<div class="hab"><button class="chk" data-a="${a}" aria-pressed="${on}"><i class="tick"></i><span>${t}<small>${sub}</small></span></button></div>`;
    dialog(`<p class="mute">${long(k)}</p><h2 style="margin:4px 0 20px">${k === L.addDays(L.today(), -1) ? 'Was war gestern noch?' : 'Nachtragen'}</h2>${c ? chk('lc', !!c.done, chal(c.id).t, 'Challenge des Tages') : ''}${cur?.from && cur.from <= k ? chk('ls', cur.days.includes(k), skill(cur.id).t, 'Skill geübt') : ''}
    <label for="ln">Was war gut an dem Tag?</label><textarea id="ln" maxlength="1000" placeholder="Ein Satz genügt">${esc(late.note)}</textarea>
    <button class="btn" style="margin-top:22px" data-a="lok">Fertig</button>`, 'Nachtragen');
  }
  const keepLate = () => { if (!late || $('#dlg').hidden) return; const d = day(late.k); d.askedC = true; if ($('#ln')) { late.note = $('#ln').value; d.note = late.note.trim(); } save(); };

  /* Pause */
  function pauseDialog() {
    const k = L.today(), seg = (f, l) => `<div class="seg" role="group">${l.map(([v, t]) => `<button data-a="pset" data-f="${f}" data-v="${v}" aria-pressed="${rest[f] === v}">${t}</button>`).join('')}</div>`, chips = l => `<div class="chips" role="group" aria-label="Wie lange?">${l.map(([v, t]) => `<button data-a="pset" data-f="len" data-v="${v}" aria-pressed="${rest.len === v}">${t}</button>`).join('')}</div>`;
    dialog(`<h2>${rest.on ? 'Challenges: Pause' : 'Pause machen'}</h2><p style="margin-top:12px">Skill und Erlebnis der Woche warten auf dich. Neue Challenges kommen erst danach wieder.</p>${rest.on ? '' : `<p class="lb">Seit wann?</p>${seg('back', [[0, 'Heute'], [1, 'Gestern'], [2, 'Vorgestern']])}`}<p class="lb">Wie lange noch?</p>${chips([[1, 'Nur heute'], [3, '3 Tage'], [7, '1 Woche'], [14, '2 Wochen'], [0, 'Offen']])}<p class="mute" style="margin-top:12px">${rest.len ? `Am ${long(L.addDays(k, rest.len))} geht es weiter.` : 'Du beendest sie, wenn du so weit bist.'}</p><button class="btn" data-a="pgo">${rest.on ? 'Speichern' : 'Pause starten'}</button>${rest.on ? '<button class="btn o" data-a="pend">Pause beenden</button>' : ''}<button class="btn t" data-a="shut">Abbrechen</button>`, 'Pause machen');
  }
  function showDay(k) {
    const d = st.days[k] || { h: {} }, now = L.today(), hs = [...new Set([...st.habits.filter(h => d.h?.[h.id]), ...Habits.list().filter(h => h.kind === 'do' && h.days?.[k] === 1)].map(h => h.name))], lv = L.lived(st, C, allSkills()).filter(l => l.day === k), v = L.view(st, k);
    dialog(`<div class="img" id="still"></div><div class="head"><button class="arr" data-a="show" data-k="${L.addDays(k, -1)}" aria-label="Tag davor" ${k <= (L.firstDay(st) || now) ? 'disabled' : ''}>‹</button><h3 style="text-align:center">${long(k)}</h3><button class="arr" data-a="show" data-k="${L.addDays(k, 1)}" aria-label="Tag danach" ${k >= now ? 'disabled' : ''}>›</button></div>
    ${d.note?.trim() ? `<p class="qt" style="margin-top:20px">„${esc(d.note)}“</p>` : ''}${lv.length ? lived(lv) : ''}${hs.length ? `<p class="mute" style="margin-top:14px">${hs.map(esc).join(', ')}</p>` : ''}${v.any ? '' : `<p class="mute" style="margin-top:18px">${L.pauseOn(st, k) ? 'Pause.' : 'Ein stiller Tag.'}</p>`}
    ${lv.filter(l => l.kind !== 's').map(l => `<button class="btn o" data-a="medit" data-v="${l.kind}" data-k="${k}">${lv.length > 1 ? (l.kind === 'c' ? 'Challenge ändern' : 'Erlebnis ändern') : 'Ändern'}</button>`).join('')}${k < now ? `<button class="btn o" data-a="late" data-k="${k}">Nachtragen</button>` : ''}<button class="btn t" data-a="shut">Schließen</button>`, long(k));
    setTimeout(() => { const e = $('#still'); if (e) e.replaceChildren(Scene.still(skyOf(k), seed(k), L.season(k), v)); }, 0);
  }

  /* ---------- Sicherung ---------- */
  let incoming = null;
  const PK = /^(?:[cb]-\d{4}-\d\d-\d\d|s-[a-z0-9-]{1,40}-\d{4}-\d\d-\d\d-[0-3])$/i, PV = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  function marked() { st.backup = L.today(); save(); render(); toast('Sicherung gespeichert'); }
  let ready = null;
  async function exportData() {
    await photosReady; let fotos; try { fotos = await Photos.all(); } catch { return toast('Die Fotos ließen sich nicht lesen'); }
    const text = JSON.stringify({ ...st, backup: L.today(), fotos, tracker: Habits.data() }), name = `daily-sicherung-${L.today()}.json`;
    try { const file = new File([text], name, { type: 'application/json' }); if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { ready = file; await navigator.share({ files: [file] }); return marked(); } } catch (e) { if (e.name === 'AbortError') return;
      /* Hat das Packen vieler Fotos zu lange gedauert, will iOS das Teilen mit einem neuen Tipp bestätigt haben. */
      if (e.name === 'NotAllowedError' && ready) return dialog('<h2>Deine Sicherung ist fertig.</h2><p style="margin-top:10px">Leg sie zum Beispiel in „Dateien“ ab.</p><button class="btn" data-a="expgo">Jetzt speichern</button><button class="btn t" data-a="shut">Abbrechen</button>', 'Sicherung'); }
    if (framed()) { try { await navigator.clipboard.writeText(text); toast('Als Text kopiert, füg ihn in eine Notiz ein'); } catch { toast('In der Vorschau geht das leider nicht'); } return; }
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); marked();
  }
  /* Das Feld hängt in der Seite, sonst räumt Safari es weg, während noch die Kamera offen ist. */
  let picker = null;
  const choose = (accept, f) => { picker?.remove(); const i = picker = document.createElement('input'); i.type = 'file'; i.accept = accept; i.hidden = true; i.onchange = () => { const x = i.files[0]; i.remove(); if (x) f(x); }; document.body.append(i); i.click(); };
  function importData() {
    dialog(`<h2>Sicherung einspielen</h2><button class="btn" data-a="impfile">Datei wählen</button><label for="it">Oder den kopierten Text einfügen</label><textarea id="it" placeholder="Text aus deiner Notiz"></textarea><button class="btn o" data-a="imptext">Text einspielen</button><button class="btn t" data-a="shut">Abbrechen</button>`, 'Sicherung einspielen');
  }
  const frueherIn = s => [...s.habits, ...s.quit].filter(x => !x.to).length;
  const readFile = () => choose('.json,application/json', async f => readBackup(await f.text()));
  function readBackup(text) {
      let raw; try { raw = JSON.parse(text); } catch { return toast('Das ist keine Sicherung von Daily'); }
      /* Sicherung oder kopierter Text aus der früheren Tracker-App: kommt zu den Habits dazu. */
      if (raw?.v === 1 && raw.habits && !Array.isArray(raw.habits)) { let x; try { x = Habits.take(raw); } catch { return toast('Der Speicher auf diesem Gerät ist voll'); }
        if (!x.n) return toast('In dieser Sicherung sind keine Habits'); shut(); st.ready = true; save(); Habits.open(); go('habits'); return toast(x.n === 1 ? '1 Habit übernommen' : `${x.n} Habits übernommen`, 0, x.undo); }
      try { let tr = null; if (raw.tracker) tr = { v: 1, habits: Habits.check(raw.tracker) }; incoming = { st: L.clean(raw), tr, fotos: Object.entries(raw.fotos || {}).filter(([k, v]) => PK.test(k) && typeof v === 'string' && PV.test(v)) }; incoming.st.ready = true; } catch { return toast('Das ist keine Sicherung von Daily'); }
      const n = incoming.tr ? Object.keys(incoming.tr.habits).length : frueherIn(incoming.st);
      ask('Sicherung einspielen?', `Sie enthält ${n} Habits, ${incoming.st.todo.length} To-dos, ${Object.keys(incoming.st.days).length} Tage und ${incoming.fotos.length} Fotos. Was gerade in Daily steht, wird ersetzt.${incoming.tr ? '' : ' Deine Habits bleiben, weil die Sicherung noch aus der Zeit davor stammt.'}`, 'Einspielen', 'doimport');
  }

  /* ---------- Aktionen ---------- */
  const go = t => { rb = null; tab = t; draft = ''; wk = mon = null; pages = []; render(); scrollTo(0, 0); };
  const press = (b, on = true) => { b.parentElement.querySelectorAll('[aria-pressed]').forEach(x => x.setAttribute('aria-pressed', x === b && on)); };
  const drop = () => { const c = st.sk.cur; st.sk.log.push({ id: c.id, to: L.today(), ok: false, days: c.days, ...(c.b ? { b: c.b } : {}) }); };
  const A = {
    tab(b) { go(b.dataset.v); }, shut,
    /* Abhaken auf dem Start. Danach rückt das Nächste nach, ein doppelter Tipp soll es nicht gleich mit abhaken. */
    quick(b) { const v = b.dataset.v, id = b.dataset.id, t = v === 'ttick' ? todo(id)?.t : ''; if (performance.now() < hold) return; hold = performance.now() + 600; const k = L.today(); A[v](b);
      if (t) toast(`✓ ${t}`, 0, () => { if (todo(id)?.done) L.todoTick(st, id, k, newId()); }); },
    hab(b) { Habits.toggle(b.dataset.id); }, hzeit(b) { Habits.entry(b.dataset.id); }, hmove: moveHabits,
    hopen(b) { Habits.open('habit-' + b.dataset.id); go('habits'); },
    undo() { const f = undo; if (!f) return; f(); save(); if ($('#dlg').hidden) render(); toast('Rückgängig gemacht'); },
    onew() { idea = ideaDraft || { kind: 'c', t: '', area: '', goal: '', plan: ['', '', ''], w: 2, min: 15 }; ideaDraft = null; ownDialog(); if (!idea.t) $('#ot').focus(); },
    oedit(b) { const x = b.dataset, o = (x.v === 's' ? st.mySkills : st.own).find(o => o.id === x.id); idea = { goal: '', w: 2, min: 15, ...o, plan: [...(o.plan || ['', '', ''])], kind: x.v === 's' ? 's' : o.big ? 'b' : 'c' }; ownDialog(); },
    okind(b) { keepIdea(); idea.kind = b.dataset.v; if (idea.kind === 's' && idea.area !== 'koerper') idea.area = 'koennen'; ownDialog(); },
    oweeks(b) { keepIdea(); idea.w = +b.dataset.v; ownDialog(); }, omin(b) { idea.min = +b.dataset.v; press(b); }, oarea(b) { idea.area = b.dataset.v; press(b); },
    osave() {
      keepIdea(); const { id, kind, area, w, min } = idea, sk = kind === 's', t = idea.t.trim(), goal = idea.goal.trim(); if (!t) { $('#ot').focus(); return toast('Schreib kurz auf, was du machen willst'); }
      if (sk && !goal) { $('#og').focus(); return toast('Woran merkst du, dass du es kannst?'); } if (!area) return toast('Wähl noch aus, was im Vordergrund steht');
      const v = sk ? { t, goal, w, min, area, plan: idea.plan.map(x => x.trim()) } : { t, big: kind === 'b', area }, l = sk ? st.mySkills : st.own;
      if (id) Object.assign(l.find(o => o.id === id), v); else l.push({ id: newId(), ...v, from: L.today() }); save(); shut(); render(); toast(id ? 'Gespeichert' : 'Liegt im Topf');
    },
    oagain() { (idea.kind === 's' ? st.mySkills : st.own).find(o => o.id === idea.id).from = L.addDays(L.today(), 1); save(); shut(); render(); toast('Liegt wieder im Topf'); },
    odel() { idea.kind === 's' ? L.dropSkill(st, idea.id) : L.dropOwn(st, idea.id); save(); shut(); render(); toast('Gelöscht'); },
    /* Ein ausgeschalteter Bereich macht Pause, damit nichts als Aussetzer zählt. Ein Termin bleibt dabei stehen. */
    area(b) { const v = b.dataset.v, a = v === 'challenges' ? 'c' : '', k = L.today(), on = has(v); if (on && st.off.length === L.AREAS.length - 1) return toast('Ein Bereich muss bleiben');
      st.off = on ? [...st.off, v] : st.off.filter(x => x !== v); if (a) { const big = st.big.cur && { ...st.big.cur }; on ? L.startPause(st, k, 0, 0, a) : L.endPause(st, k, a); st.big.cur = big; } save(); render(); },
    tadd() {
      const t = draft.trim(), p = pages.at(-1); if (!t) return $('#tq').focus();
      addTodo({ t, l: p.p === 'liste' ? p.id : '' }); draft = ''; save(); render(); $('#tq').focus({ preventScroll: true });
    },
    ttick(b) { const t = L.todoTick(st, b.dataset.id, L.today(), newId()); save(); render(); if (t?.done && t.nx) toast(`Wieder am ${date(todo(t.nx).d, { weekday: 'long', day: 'numeric', month: 'long' })}`); },
    tnew() { td = { t: '', d: L.today(), h: '', r: '', l: '' }; todoDialog(); $('#tt').focus(); }, tedit(b) { const { id, t, d, h, r, l } = todo(b.dataset.id); td = { id, t, d, h, r, l }; todoDialog(); },
    tw(b) { keepTodo(); const k = L.today(), v = b.dataset.v; td.pick = v === 'datum'; td.d = v === 'nie' ? null : v === 'heute' ? k : v === 'morgen' ? L.addDays(k, 1) : td.d || k; todoDialog(); },
    tr(b) { keepTodo(); td.r = b.dataset.v; todoDialog(); }, tl(b) { keepTodo(); td.l = b.dataset.v; todoDialog(); },
    tsave() { const fresh = !td.id; if (!storeTodo()) { $('#tt').focus(); return toast('Schreib kurz auf, was ansteht'); } const w = td.d ? onDay(td.d) : td.l || 'Ohne Termin'; shut(); render(); toast(fresh ? `Eingetragen: ${w}` : 'Gespeichert'); },
    tdel() { st.todo = st.todo.filter(t => t.id !== td.id); save(); shut(); render(); toast('Gelöscht'); },
    told(b) { const t = todo(b.dataset.id), k = L.today(), v = b.dataset.v; if (v === 'weg') st.todo = st.todo.filter(x => x !== t); else { if (t.r) t.base ||= t.d; t.d = v === 'nie' ? null : v === 'morgen' ? L.addDays(k, 1) : k; if (!t.d) t.h = ''; } save(); render(); if (v !== 'heute') toast(v === 'weg' ? 'Gelöscht' : v === 'morgen' ? 'Kommt morgen wieder' : 'Steht jetzt unter „Ohne Termin“'); },
    lnew() { listForm(''); }, ledit(b) { listForm(b.dataset.v); },
    lsave(b) { const o = b.dataset.v, n = $('#lname').value.trim(); if (!n) { $('#lname').focus(); return toast('Gib der Liste einen Namen'); } if (st.lists.some(l => l !== o && l.toLowerCase() === n.toLowerCase())) return toast('Die Liste gibt es schon');
      if (o) { st.lists = st.lists.map(l => l === o ? n : l); st.todo.forEach(t => { if (t.l === o) t.l = n; }); const p = pages.at(-1); if (p?.id === o) p.id = n; } else st.lists.push(n); save(); shut(); render(); },
    ldel(b) { const o = b.dataset.v; st.lists = st.lists.filter(l => l !== o); st.todo.forEach(t => { if (t.l === o) t.l = ''; }); save(); shut(); render(); toast('Liste gelöscht, die Einträge bleiben'); },
    rb() { rb = L.monday(L.today()); render(); scrollTo(0, 0); },
    rbx() { rb = null; render(); scrollTo(0, 0); },
    rbw(b) { const y = scrollY; rb = L.addDays(rb, +b.dataset.n); render(); scrollTo(0, y); },
    page(b) { draft = ''; pages.push({ p: b.dataset.v, id: b.dataset.id, y: scrollY }); render(); scrollTo(0, 0); $('.back')?.focus({ preventScroll: true }); },
    back() { const p = pages.pop(); draft = ''; if (p?.p === 'screen') wk = null; if (p?.p === 'album') mon = null; render(); scrollTo(0, p?.y || 0); },
    idea(b) { const i = +b.dataset.i; if (picked.has(i)) picked.delete(i); else if (picked.size >= 3) return toast('Weitere kannst du gleich unter „Habits“ eintragen'); else picked.add(i); render(); },
    begin() { Habits.add([...picked].sort((a, b) => a - b).map(i => IDEAS[i])); st.ready = true; try { navigator.storage?.persist?.(); } catch { } save(); go('start'); },
    late(b) { late = null; lateDialog(b.dataset.k); },
    lc() { keepLate(); const c = st.days[late.k].c; c.done = !c.done; if (c.done) c.ok = true; else c.feel = c.good = null; save(); lateDialog(late.k); },
    ls() { keepLate(); const d = st.sk.cur.days, i = d.indexOf(late.k); if (i >= 0) d.splice(i, 1); else { d.push(late.k); d.sort(); } save(); lateDialog(late.k); },
    lok() { keepLate(); const { k, was } = late, fresh = !was && st.days[k].c?.done; shut(); render(); if (fresh) { memo = { kind: 'c', day: k }; memoDialog(); } else toast('Festgehalten'); },
    pause() { const p = paused('c'); rest = { back: 0, len: p ? 0 : 3, on: !!p }; if (p?.to) rest.len = [1, 3, 7, 14].find(n => L.addDays(L.today(), n - 1) === p.to) ?? 3; pauseDialog(); },
    pset(b) { rest[b.dataset.f] = +b.dataset.v; pauseDialog(); },
    pgo() { const k = L.today(), p = paused('c'); L.startPause(st, k, p ? Math.max(rest.back, L.diff(p.from, k)) : rest.back, rest.len, 'c'); save(); shut(); render(); toast('Pause. Erhol dich gut'); },
    pend() { L.endPause(st, L.today(), 'c'); save(); if (!$('#dlg').hidden) shut(); render(); toast('Schön, dass du wieder da bist'); },
    bigask() { const b = st.big.cur, x = chal(b.id); dialog(`<p class="mute">Geplant für ${long(b.on)}</p><h2 style="margin-top:4px">${x.t}</h2><p style="margin-top:12px">Hat es geklappt?</p><button class="btn" data-a="bigdone">Ja, ich habe es erlebt</button><button class="btn o" data-a="bmove">Neuer Termin</button><button class="btn t" data-a="bgo">Ich lasse es los</button><p class="mute" style="text-align:center;margin-top:6px">Dann zieht der Zufall ab Montag etwas Neues.</p>`, x.t); },
    bmove() { st.big.cur.on = null; save(); render(); bigDialog(); },
    bgo() { st.big.log.push({ id: st.big.cur.id, to: L.today(), ok: false, who: '', text: '', good: null, first: false }); st.big.cur = null; save(); shut(); render(); toast('Ist in Ordnung. Montag kommt etwas Neues'); },
    cok() { day(L.today()).c.ok = true; save(); render(); toast('Viel Spaß da draußen'); },
    cinfo() { const c = day(L.today()).c, x = chal(c.id); dialog(`<p class="mute">Challenge des Tages</p><h2 style="margin-top:4px">${x.t}</h2><p style="margin-top:10px">${x.tip}</p><button class="btn" data-a="cdone">Geschafft</button><button class="btn t" data-a="shut">Schließen</button>`, x.t); },
    cswap() { why('Dann zieht der Zufall eine andere. Das geht einmal am Tag.', 'cswapok', ['Es passt nicht in meinen Tag', 'Mein Körper macht das nicht mit', 'Dafür fehlt mir etwas']); },
    cswapok() { const k = L.today(), c = day(k).c; shut(); c.id = L.pick(st, C, allSkills(), k, c.id); c.swapped = true; c.ok = false; save(); render(); },
    cdone() { const k = L.today(), c = day(k).c; c.ok = c.done = true; save(); if (!$('#dlg').hidden) shut(); render(); setTimeout(() => { /* nur wenn niemand inzwischen woanders ist */ if ($('#dlg').hidden && (tab === 'challenges' || (tab === 'start' && !rb)) && !pages.length && st.days[k]?.c?.done) { memo = { kind: 'c', day: k }; memoDialog(); } }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1700); },
    cundo() { keepMemo(); const c = st.days[memo.day].c; shut(); c.done = false; c.feel = c.good = null; save(); render(); },
    cmemo() { memo = { kind: 'c', day: L.today() }; memoDialog(); }, bmemo(b) { memo = { kind: 'b', day: b.dataset.k }; memoDialog(); }, medit(b) { memo = { kind: b.dataset.v, day: b.dataset.k }; memoDialog(); },
    mset(b) { keepMemo(); const m = memoOf(), v = b.dataset.f === 'good' ? +b.dataset.v : b.dataset.v; m[b.dataset.f] = m[b.dataset.f] === v ? null : v; save(); memoDialog(); },
    mfirst() { keepMemo(); const m = memoOf(); m.first = !m.first; save(); memoDialog(); },
    mok() { keepMemo(); shut(); render(); toast('Festgehalten'); },
    mfoto() { keepMemo(); const key = memo.kind + '-' + memo.day; choose('image/*', async f => { try { await Photos.put(key, await Photos.shrink(f)); if (memo) memoDialog(); } catch { toast('Das Foto ließ sich hier nicht speichern'); } }); },
    async mfotox() { keepMemo(); try { await Photos.del(memo.kind + '-' + memo.day); } catch { } if (memo) memoDialog(); },
    big() { bigDialog(); }, bon(b) { keepBig(); st.big.cur.on = b.dataset.k; save(); bigDialog(); },
    bset() { keepBig(); if (!st.big.cur.on) return toast('Wähl noch einen Tag aus'); save(); const on = st.big.cur.on; shut(); render(); toast(`${inWeek(on, L.today())} ist es so weit`); },
    bno() { why('Nur dann zieht der Zufall ein anderes Erlebnis. Keine Lust zählt nicht.', 'bswap', ['Mein Körper macht das nicht mit', 'Bei mir in der Gegend geht das nicht', 'Das Geld fehlt gerade', 'Das kenne ich schon']); },
    bswap() { shut(); st.big.cur = { id: L.pickBig(st, C, allSkills(), L.today(), st.big.cur.id), on: null, time: '', who: '' }; save(); render(); bigDialog(); },
    bigdone() { const b = st.big.cur, k = L.today(), to = st.big.log.some(l => l.ok && l.to === b.on) ? k : b.on; if (!$('#dlg').hidden) shut(); st.big.log.push({ id: b.id, to, ok: true, who: b.who, text: '', good: null, first: false }); st.big.cur = null; save(); render(); memo = { kind: 'b', day: to }; memoDialog(); },
    evening() { const d = day(L.today()); dialog(`<h2>Was war heute gut?</h2><textarea id="note" maxlength="1000" placeholder="Ein Satz genügt" style="margin-top:18px" aria-label="Was war heute gut?">${esc(d.note)}</textarea><button class="btn" data-a="close">Tag abschließen</button><button class="btn t" data-a="notesave">Nur speichern</button>`, 'Was war heute gut?'); },
    notesave() { day(L.today()).note = $('#note').value.trim(); save(); shut(); render(); toast('Festgehalten'); },
    close() { const d = day(L.today()); d.note = $('#note').value.trim(); d.closed = true; save(); shut(); go('start'); },
    reopen() { day(L.today()).closed = false; save(); go('start'); },
    mon(b) { const [y, m] = (mon || L.today().slice(0, 7)).split('-').map(Number); mon = L.keyOf(new Date(y, m - 1 + +b.dataset.n, 1, 12)).slice(0, 7); render(); },
    show(b) { showDay(b.dataset.k); },
    screen() { const h = $('#sh').value.trim(), m = $('#sm').value.trim(), k = wk || L.monday(L.today()); if (!h && !m) { delete st.screen[k]; save(); return render(); } if (!/^\d*$/.test(h) || !/^\d*$/.test(m) || +h > 23 || +m > 59) return toast('Bitte Stunden und Minuten prüfen'); st.screen[k] = +h * 60 + +m; save(); document.activeElement.blur(); render(); toast('Eingetragen'); },
    skdraw() { const id = L.drawSkill(st, SKILLS, L.today()); st.sk.cur = { id, w: skill(id).w, x: 0, from: null, days: [] }; save(); render(); skDialog(); },
    sk() { skDialog(); }, skgo() { const c = st.sk.cur, b = L.skillBefore(st, c.id); c.from = L.today(); if (b) c.b = Math.min(b, 21); save(); render(); skDialog(); },
    sktick() { const k = L.today(), d = st.sk.cur.days, i = d.indexOf(k); if (i >= 0) d.splice(i, 1); else { d.push(k); d.sort(); } save(); render(); if (i >= 0) return skDialog();
      /* Am ersten Tag und gegen Ende jeder Woche fragt Daily nach der Aufnahme, solange sie fehlt. */
      const c = st.sk.cur, w = L.skillWeek(c, L.skillState(c, skill(c.id), k, st)), key = n => `s-${c.id}-${c.from}-${n}`, n = d.length === 1 && !Photos.keys.has(key(0)) ? 0 : w.late && !Photos.keys.has(key(w.now)) ? w.now : null;
      if (n === null) { shut(); return toast('Ein Licht mehr'); }
      dialog(`<p class="mute">Ein Licht mehr</p><h2 style="margin-top:4px">${n ? `Wie weit bist du in Woche ${n}?` : 'Halt deinen Anfang fest.'}</h2><p style="margin-top:10px">${n ? 'Ein Foto oder kurzes Video genügt, dann siehst du später deinen Weg.' : 'Es darf ruhig schiefgehen. Umso schöner ist später der Vergleich.'}</p><button class="btn" data-a="snap" data-id="${key(n)}">Foto oder Video</button><button class="btn t" data-a="shut">Später</button>`, 'Festhalten'); },
    snap(b) { const key = b.dataset.id; choose('image/*,video/*', f => snap(key, f)); },
    shot(b) { const k = b.dataset.k; view = { to: k || st.sk.cur.from }; shotDialog(b.dataset.id, $('#dlg').hidden ? '' : k || 'sk'); }, shotgo(b) { shotDialog(b.dataset.id, view.where); },
    shotback() { const w = view.where; w === 'sk' ? skDialog() : w ? showDay(w) : shut(); },
    async shotshare() {
      const f = view.file; if (!f) return toast('Einen Moment noch');
      try { if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
      const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    },
    shotdel() { const { key, where, to } = view; dialog(`<h2>Aufnahme löschen?</h2><p style="margin-top:10px">Sie verschwindet aus Daily und lässt sich nicht zurückholen.</p><button class="btn bad" data-a="shotdelok">Löschen</button><button class="btn t" data-a="shotno">Behalten</button>`, 'Aufnahme'); view = { key, where, to }; },
    shotno() { shotDialog(view.key, view.where); },
    async shotdelok() { const { key } = view; try { await Photos.delShot(key); } catch { return toast('Das hat nicht geklappt'); } render(); if (view) A.shotback(); toast('Gelöscht'); },
    skw(b) { const c = st.sk.cur; c.w = +b.dataset.v; c.x = 0; delete c.off; save(); render(); skDialog(); }, skmore() { const c = st.sk.cur; L.skillMore(c, skill(c.id), L.today(), st); save(); render(); skDialog(); },
    sknot() { const c = st.sk.cur, n = c.days.length + (c.b || 0); dialog(`<h2>Noch nicht ist auch in Ordnung.</h2><p style="margin-top:10px">${n ? `Deine ${n === 1 ? 'Einheit bleibt' : n + ' Einheiten bleiben'} gespeichert. ` : ''}Der Skill kommt zurück in den Topf${n ? ', und beim nächsten Mal machst du dort weiter' : ''}.</p><button class="btn" data-a="skgive">Zurück in den Topf</button><button class="btn t" data-a="sk">Ich bleibe dran</button>`, 'Noch nicht'); },
    skgive() { drop(); st.sk.cur = null; save(); shut(); render(); toast('Deck den nächsten Skill auf, wann du willst'); },
    skno() { why('Nur dann zieht der Zufall eine andere. Keine Lust zählt nicht.', 'skswap', ['Mir fehlt das Material', 'Mein Körper macht das nicht mit', 'Bei mir fehlt der Platz oder die Zeit', 'Das kann ich schon']); },
    skswap() { const c = st.sk.cur; st.sk.skip[c.id] = L.today(); if (c.days.length) drop(); shut(); A.skdraw(); },
    skwin() { const c = st.sk.cur; st.sk.log.push({ id: c.id, to: L.today(), ok: true, days: c.days, ...(c.b ? { b: c.b } : {}) }); st.sk.cur = null; shut(); save(); render(); dialog(`<h2>Du kannst es.</h2><p style="margin-top:10px">„${skill(c.id).t}“ steht jetzt in deinem Album. Zeig es jemandem, bevor du die nächste aufdeckst.</p>${wayOf({ id: c.id, day: L.today() })}<button class="btn" data-a="shut">Weiter</button>`, 'Geschafft'); },
    export: exportData, async expgo() { try { await navigator.share({ files: [ready] }); } catch (e) { return e.name === 'AbortError' ? undefined : toast('Das hat nicht geklappt'); } ready = null; shut(); marked(); }, import: importData, impfile: readFile, imptext() { readBackup($('#it').value.trim()); },
    async doimport() { const x = incoming; incoming = null; st = L.adopt(x.st, L.today()); save(); let bad = 0; if (x.tr) try { Habits.replace(x.tr); } catch { bad++; } shut(); await photosReady;
      /* Videos stehen nicht in der Datei. Liegt der passende Film noch auf dem Gerät, bleibt er. */
      const films = []; for (const [k, v] of x.fotos) if (k[0] === 's' && film(k)) try { if (await Photos.get(k) === v) films.push(['v' + k.slice(1), await Photos.get('v' + k.slice(1))]); } catch { }
      await Photos.clear(); x.fotos.push(...films); for (const [k, v] of x.fotos) try { await Photos.put(k, v); } catch { bad++; } go('start'); toast(bad ? 'Eingespielt, aber nicht alles hatte Platz' : 'Sicherung eingespielt'); },
    wipe() { ask('Wirklich alles löschen?', 'Alle Habits, To-dos, Erlebnisse und Fotos verschwinden von diesem Gerät. Ohne Sicherung kommen sie nicht zurück.', 'Alles löschen', 'dowipe', 1); },
    async dowipe() { Habits.replace({ v: 1, habits: {} }); st = L.adopt(L.empty(), L.today()); picked = new Set([0, 2, 5]); save(); shut(); await Photos.clear(); go('start'); }
  };
  /* Angefangenes sichern, auch wenn iOS Daily im Hintergrund beendet */
  const keepAll = () => { keepMemo(); keepLate(); if ($('#note')) { day(stamp.slice(0, 10)).note = $('#note').value.trim(); save(); } if ($('#bt')) { keepBig(); save(); } };
  const closeSafely = () => { keepAll(); if (idea && !idea.id) { keepIdea(); ideaDraft = idea.t.trim() || idea.goal.trim() ? idea : null; } if (td) storeTodo(); shut(); render(); };

  document.addEventListener('click', e => { if (e.target.id === 'dlg') return closeSafely(); const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; if (stamp && !stamp.startsWith(L.today()) && !['tab', 'shut', 'mok', 'tsave'].includes(b.dataset.a)) { closeSafely(); return toast('Ein neuer Tag hat begonnen'); } A[b.dataset.a](b); });
  document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'tf') { draft = $('#tq').value; A.tadd(); } });
  document.addEventListener('input', e => { if (e.target.id === 'tq') draft = e.target.value; });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'tt' && !e.isComposing) { e.preventDefault(); return A.tsave(); } if (e.key === 'Enter' && idea && e.target.tagName === 'INPUT' && !e.isComposing) { e.preventDefault(); return e.target.blur(); } if ($('#dlg').hidden) return; if (e.key === 'Escape') closeSafely(); if (e.key === 'Tab') { const f = [...$('#dlg').querySelectorAll('button:not(:disabled),input,select,textarea')], a = document.activeElement; if (e.shiftKey && (a === f[0] || a === $('#dlg').firstChild)) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); } } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) return keepAll(); if ($('#dlg').hidden && stamp !== L.today() + skyNow() && !/TEXTAREA|INPUT/.test(document.activeElement?.tagName)) render(); });
  /* Ist Daily doppelt offen, zählt der neueste Stand. */
  addEventListener('storage', e => { if (e.key === KEY && e.newValue) try { st = L.adopt(L.clean(JSON.parse(e.newValue)), L.today()); if ($('#dlg').hidden) render(); } catch { } });

  /* Der Bereich Habits hängt fest in der Seite und meldet sich, wenn sich dort etwas ändert. */
  Habits.mount($('#habits'), {
    toast: (t, back) => toast(t, undefined, back), changed: () => { if (tab === 'start' && stamp && $('#dlg').hidden) render(); },
    group: n => st.habits.findLast(h => h.name.slice(0, 40).trim().toLowerCase() === n.trim().toLowerCase())?.group, offer: () => frueher(), move: moveHabits, keep() { st.moved = 'nein'; save(); Habits.refresh(); toast('Alles klar. In den Einstellungen geht es auch später'); },
    screen: () => { const x = st.screen[L.monday(L.today())]; return x == null ? 'Diese Woche noch nicht eingetragen' : `${dur(x)} am Tag in dieser Woche`; }, openScreen: () => A.page({ dataset: { v: 'screen' } }), openImport: importData
  });
  /* Die App im Unterordner tracker/ gibt es nicht mehr. Ihr Zwischenspeicher auf dem Gerät wird aufgeräumt, die Einträge bleiben. */
  if (navigator.serviceWorker?.getRegistrations) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => { if (new URL(r.scope).pathname.endsWith('/daily/tracker/')) r.unregister(); })).catch(() => { });
  if (window.caches) caches.keys().then(ks => ks.forEach(k => { if (k.startsWith('eingebaut-tracker-')) caches.delete(k); })).catch(() => { });
  if (location.hash === '#habits') { if (st.ready && has('habits')) tab = 'habits'; history.replaceState(null, '', location.pathname); }
  render();
  photosReady.then(() => { if (Photos.keys.size && pages.at(-1)?.p === 'album' && $('#dlg').hidden) render(); });
  /* Eine neue Version lädt im Hintergrund. Hat noch niemand getippt, zeigt Daily sie sofort, sonst beim nächsten Öffnen. */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !framed()) {
    const sw = navigator.serviceWorker, had = !!sw.controller; let used = false; ['pointerdown', 'keydown'].forEach(n => addEventListener(n, () => { used = true; }, { once: true, capture: true }));
    sw.addEventListener('controllerchange', () => { if (had && !used && $('#dlg').hidden) location.reload(); }); sw.register('sw.js').catch(() => { });
  }
})();
