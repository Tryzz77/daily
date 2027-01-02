const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js'), C = require('../challenges.js'), SK = require('../skills.js');

test('der Tag wechselt um 4 Uhr', () => {
  assert.equal(L.today(new Date(2026, 11, 27, 0, 43)), '2026-12-26');
  assert.equal(L.today(new Date(2026, 11, 27, 4, 0)), '2026-12-27');
  assert.equal(L.today(new Date(2027, 0, 1, 2, 0)), '2026-12-31');
});
test('Wochen beginnen am Montag', () => {
  assert.equal(L.monday('2026-12-27'), '2026-12-21');
  assert.equal(L.monday('2026-12-21'), '2026-12-21');
  assert.equal(L.addDays('2026-03-28', 2), '2026-03-30'); // Zeitumstellung
});
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
test('Inhalte sind vollständig', () => {
  const all = [...C.DAILY, ...C.WEEKLY]; assert.equal(new Set(all.map(c => c.id)).size, all.length);
  for (const a of Object.keys(C.AREAS)) { assert.ok(C.DAILY.filter(c => c.area === a).length >= 11); assert.equal(C.WEEKLY.filter(c => c.area === a).length, 6); for (let l = 1; l <= 5; l++) assert.ok(C.DAILY.some(c => c.area === a && c.lvl === l), a + l); }
});
test('ein Jahr Zufall: ausgewogen, keine schnelle Wiederholung', () => {
  const s = L.empty(), rnd = rng(42), n = {}, last = {}; let k = '2026-12-27';
  for (let i = 0; i < 365; i++, k = L.addDays(k, 1)) {
    const id = L.pick(s, C, SK, k, null, rnd), c = C.DAILY.find(x => x.id === id);
    if (last[id] != null) assert.ok(i - last[id] >= 11, id + (i - last[id])); last[id] = i;
    n[c.area] = (n[c.area] || 0) + 1; s.days[k] = { h: {}, c: { id, done: true, feel: ['leicht', 'richtig', 'heftig'][i % 3], good: 2 } };
  }
  for (const a of Object.keys(C.AREAS)) assert.ok(n[a] > 70 && n[a] < 115, a + n[a]);
});
test('Kompass zieht aus vernachlässigten Bereichen', () => {
  const s = L.empty(); for (let i = 1; i <= 20; i++) s.days['2026-12-' + String(i).padStart(2, '0')] = { h: {}, c: { id: ['treppe', 'himmel', 'still'][i % 3], done: true } };
  const rnd = rng(7); let m = 0; for (let i = 0; i < 400; i++) { const id = L.pick(s, C, SK, '2026-12-22', null, rnd); if (C.DAILY.find(c => c.id === id).area === 'menschen') m++; }
  assert.ok(m > 220, m); assert.equal(L.compass(s, C, SK, '2026-12-22').menschen, 0);
});
test('Tauschen bringt einen anderen Bereich', () => {
  for (const c of C.DAILY) { const id = L.pick(L.empty(), C, SK, '2026-12-28', c.id); assert.notEqual(C.DAILY.find(x => x.id === id).area, c.area); }
  for (const c of C.WEEKLY) { const id = L.pickBig(L.empty(), C, SK, '2026-12-28', c.id); assert.notEqual(C.WEEKLY.find(x => x.id === id).area, c.area); }
});
test('Stufen gelten je Bereich', () => {
  const s = L.empty(); for (let i = 1; i < 8; i++) s.days['2026-01-0' + i] = { c: { id: 'treppe', done: true, feel: 'leicht' } };
  assert.equal(L.level(s, C, 'koerper'), 5); assert.equal(L.level(s, C, 'menschen'), 1); assert.equal(L.level(s, C, 'koerper', '2026-01-01'), 1);
});
test('Festigkeit und Aussetzer', () => {
  const s = L.empty(), h = { id: 'a', from: '2026-01-01', to: null }; let k = h.from;
  for (let i = 0; i < 60; i++, k = L.addDays(k, 1)) s.days[k] = { h: { a: 1 } };
  const end = L.addDays(k, -1), full = L.strength(s, h, end); assert.ok(full > .95);
  assert.equal(L.strength(s, h, k), full); // heute noch offen zählt nicht als Aussetzer
  assert.ok(L.strength(s, h, L.addDays(k, 1)) > .92); assert.ok(L.strength(s, h, L.addDays(k, 5)) < .75);
  assert.equal(L.slipped(s, h, k), false); assert.equal(L.slipped(s, h, L.addDays(k, 1)), true);
});
test('Nebel und Lichter', () => {
  const s = L.empty(), k = '2026-12-28'; s.habits = [{ id: 'a', from: k, to: null }];
  assert.equal(L.view(s, k).clear, 0); assert.equal(L.view(s, k).any, false);
  s.days[k] = { h: { a: 'mini' }, note: 'x', c: { id: 'ort', done: true } };
  assert.deepEqual(L.view(s, k), { clear: 1, lights: [true, false, false], any: true });
});
test('ein Erlebnis pro Woche', () => {
  const s = L.empty(); assert.ok(L.bigDue(s, '2026-12-27')); s.big.log.push({ id: 'gipfel', ok: true, to: '2026-12-26' });
  assert.ok(!L.bigDue(s, '2026-12-27')); assert.ok(L.bigDue(s, '2026-12-28'));
});
test('Sicherung: hin und zurück, Müll fliegt raus', () => {
  const s = L.empty(); s.habits = [{ id: 'a', name: 'Lesen', anchor: '', mini: '', group: 'abend', from: '2026-12-01', to: null, calm: null, check: null }];
  s.days['2026-12-26'] = { h: { a: 1 }, c: { id: 'ort', ok: true, swapped: false, done: true, feel: 'leicht', text: 'x', good: 3, first: true }, note: 'gut', closed: true };
  s.big = { cur: { id: 'gipfel', on: '2027-01-02', time: '07:45', who: 'Jonas' }, log: [{ id: 'rad', to: '2026-12-20', ok: true, who: '', text: '', good: 2, first: false }] };
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s))), s);
  assert.throws(() => L.clean({ foo: 1 })); assert.throws(() => L.clean(null));
  const bad = L.clean({ v: 1, habits: [{ id: '"><img>', name: 'x' }], days: { '__x': {}, '2026-01-01': { h: { '<b>': 1 } } }, screen: { '2026-01-05': 'x' } });
  assert.equal(bad.habits.length, 0); assert.deepEqual(bad.days['2026-01-01'].h, {}); assert.deepEqual(bad.screen, {});
});
test('Skill-Pläne sind lückenlos', () => {
  for (const s of SK) { let n = 1; for (const [a, b, t] of s.steps) { assert.equal(a, n, s.id); assert.ok(b >= a && t); n = b + 1; } assert.equal(n - 1, s.w * 7, s.id); }
});
test('Zufall zieht nichts Geschafftes oder Unmögliches', () => {
  const s = L.empty(), day = '2026-07-01', seen = new Set();
  for (let i = 0; i < SK.length - 1; i++) { const id = L.drawSkill(s, SK, day); assert.ok(!seen.has(id)); assert.notEqual(id, 'sternbilder'); seen.add(id); i % 2 ? s.sk.log.push({ id, ok: true, to: day, days: [] }) : (s.sk.skip[id] = day); }
  assert.ok(L.drawSkill(s, SK, day));
  s.sk.log = SK.map(x => ({ id: x.id, ok: true, to: day, days: [] })); assert.ok(L.drawSkill(s, SK, day));
});
test('Plan passt sich an jeden Zeitraum an, kein Schritt fehlt', () => {
  for (const s of SK) assert.equal(s.stages.length, s.w - 1, s.id);
  for (const s of SK) for (const w of [1, 2, 3]) for (const x of [0, 3]) {
    const cur = { id: s.id, w, x, from: '2026-12-01', days: [] }, all = new Set(); let k = cur.from;
    for (let i = 0; i < w * 7 + x; i++, k = L.addDays(k, 1)) { const q = L.skillState(cur, s, k); assert.equal(q.no, i + 1); assert.equal(q.behind, 0); assert.ok(q.steps.length); q.steps.forEach(t => all.add(t)); cur.days.push(k); assert.deepEqual(L.skillState(cur, s, k).steps, q.steps); }
    assert.equal(all.size, new Set(s.steps.filter(t => t[0] <= w * 7).map(t => t[2])).size, s.id + w);
    const e = L.skillState(cur, s, L.addDays(k, -1)); assert.equal(e.left, 0); assert.equal(e.done, e.total);
  }
});
const fill = (s, id, from, n, f = () => 1) => { let k = from; for (let i = 0; i < n; i++, k = L.addDays(k, 1)) { s.days[k] ||= { h: {} }; const v = f(k); if (v) s.days[k].h[id] = v; } return L.addDays(k, -1); };
test('Wochentage: freie Tage sind keine Aussetzer', () => {
  const s = L.empty(), h = { id: 'a', from: '2026-01-05', to: null }; s.habits = [h]; L.setPlan(h, h.from, [0, 2, 4], 0);
  const end = fill(s, 'a', h.from, 84, k => [0, 2, 4].includes(L.weekday(k)));
  assert.ok(L.strength(s, h, end) > .9, L.strength(s, h, end));
  assert.equal(L.due(s, h, '2026-01-06'), ''); assert.equal(L.due(s, h, '2026-01-07'), 'muss');
  assert.equal(L.view(s, '2026-01-06').clear, 0); s.days['2026-01-06'].note = 'x'; assert.equal(L.view(s, '2026-01-06').clear, 1);
  assert.equal(L.slipped(s, h, L.addDays(end, 1)), false);
  delete s.days['2026-03-27'].h.a; assert.equal(L.slipped(s, h, '2026-03-30'), true); // Freitag verpasst, Montag dran
});
test('x-mal pro Woche: erst freiwillig, dann fällig, dann fertig', () => {
  const s = L.empty(), h = { id: 'a', from: '2026-01-05', to: null }; s.habits = [h]; L.setPlan(h, h.from, null, 3);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(i => L.due(s, h, L.addDays(h.from, i))), ['kann', 'kann', 'kann', 'kann', 'muss', 'muss', 'muss']);
  fill(s, 'a', h.from, 3); assert.equal(L.due(s, h, '2026-01-08'), ''); assert.equal(L.due(s, h, '2026-01-12'), 'kann');
  const full = L.empty(), end = fill(full, 'a', h.from, 84, k => [0, 1, 5].includes(L.weekday(k))); assert.ok(L.strength(full, h, end) > .9);
  const half = L.empty(); fill(half, 'a', h.from, 84, k => L.weekday(k) === 0); assert.ok(L.strength(half, h, end) < .5);
});
test('neuer Rhythmus lässt alte Wochen in Ruhe', () => {
  const s = L.empty(), h = { id: 'a', from: '2026-01-05', to: null }, end = fill(s, 'a', h.from, 28, k => L.weekday(k) < 5), before = L.strength(s, h, end);
  L.setPlan(h, L.addDays(end, 1), null, 2); assert.equal(L.strength(s, h, end), before); assert.equal(L.planOn(h, end).n, 0);
  L.setPlan(h, L.addDays(end, 1), [1], 0); assert.equal(h.plan.length, 1); assert.deepEqual(L.planOn(h, '2026-03-01').d, [1]);
});
test('ohne Rhythmus bleibt die Festigkeit wie in Version 0.3', () => {
  const s = L.empty(), h = { id: 'a', from: '2026-01-05', to: null }, end = fill(s, 'a', h.from, 50, k => L.hash(k) % 4);
  let x = 0, m = 0; for (let k = h.from; k <= end; k = L.addDays(k, 1)) { if (s.days[k].h.a) { x += (1 - x) * .05; m = 0; } else if (k < end) { m++; x *= m > 1 ? .93 : .98; } }
  assert.ok(Math.abs(L.strength(s, h, end) - x) < 1e-9);
});
test('Pause: nichts zählt als Aussetzer, Termin und Skill warten', () => {
  const s = L.empty(), h = { id: 'a', from: '2026-01-05', to: null }, end = fill(s, 'a', h.from, 30); s.habits = [h];
  const t = L.addDays(end, 3), sk = SK.find(x => x.w === 1), cur = { id: sk.id, w: 1, x: 0, from: end, days: [end] };
  s.big.cur = { id: 'rad', on: L.addDays(t, 1), time: '10:00', who: 'Jo' };
  L.startPause(s, t, 2, 7);
  assert.deepEqual(s.pause, [{ from: L.addDays(end, 1), to: L.addDays(t, 6) }]);
  assert.equal(s.big.cur.on, null); assert.equal(s.big.cur.who, 'Jo');
  const back = L.addDays(t, 7); assert.equal(L.strength(s, h, back), L.strength(s, h, end)); assert.equal(L.slipped(s, h, back), false);
  assert.equal(L.due(s, h, t), ''); assert.equal(L.view(s, t).clear, .5); assert.equal(L.skillState(cur, sk, back, s).left, 5); assert.equal(L.skillState(cur, sk, back, s).behind, 0);
  s.big.cur = null; assert.equal(L.bigDue(s, t), false); assert.equal(L.bigDue(s, back), true);
  L.endPause(s, t); assert.equal(s.pause[0].to, L.addDays(t, -1)); assert.equal(L.pauseOn(s, t), null);
  L.startPause(s, t, 0, 0); assert.ok(L.pauseOn(s, '2030-01-01')); L.endPause(s, t); assert.equal(s.pause.length, 1);
});
test('Pause mitten in der Woche senkt das Wochenziel', () => {
  const s = L.empty(), h = { id: 'a', from: '2026-01-05', to: null }; L.setPlan(h, h.from, null, 3); s.habits = [h];
  assert.equal(L.weekGoal(s, h, '2026-01-14'), 3); s.pause = [{ from: '2026-01-12', to: '2026-01-15' }]; assert.equal(L.weekGoal(s, h, '2026-01-14'), 1);
  assert.equal(L.due(s, h, '2026-01-16'), 'kann'); assert.equal(L.due(s, h, '2026-01-18'), 'muss');
});
test('verpasster Termin und Loslassen', () => {
  const s = L.empty(); s.big.cur = { id: 'rad', on: '2027-01-02' }; assert.equal(L.bigMissed(s, '2027-01-02'), false); assert.equal(L.bigMissed(s, '2027-01-03'), true);
  s.big.cur = null; s.big.log.push({ id: 'rad', to: '2027-01-05', ok: false }); assert.equal(L.bigDue(s, '2027-01-10'), false); assert.equal(L.bigDue(s, '2027-01-11'), true);
  assert.equal(L.lived(s, C, SK).length, 0);
});
test('Skill loslassen und später weitermachen', () => {
  const s = L.empty(), k = '2026-07-01', sk = SK.find(x => x.w === 1);
  s.sk.log.push({ id: sk.id, to: k, ok: false, days: ['2026-06-28', '2026-06-29'] }); assert.equal(L.skillBefore(s, sk.id), 2);
  for (let i = 0; i < 200; i++) assert.notEqual(L.drawSkill(s, SK, k), sk.id);
  const cur = { id: sk.id, w: 1, x: 0, from: k, days: [], b: 2 }, q = L.skillState(cur, sk, k); assert.equal(q.no, 3); assert.equal(q.done, 2); assert.equal(q.left, 4); assert.equal(q.behind, 0);
});
test('Drei Tage mehr zählen ab heute, auch lange nach dem Ende', () => {
  const sk = SK.find(x => x.w === 1);
  for (const n of [3, 6, 7, 12, 40]) { const cur = { id: sk.id, w: 1, x: 0, from: '2026-07-01', days: [] }, k = L.addDays(cur.from, n); L.skillMore(cur, sk, k); assert.ok(L.skillState(cur, sk, k).left >= 2, n); }
});
test('Sicherung kennt Rhythmus, Pause und Nachgetragenes', () => {
  const s = L.empty(); s.habits = [{ id: 'a', name: 'Sport', anchor: '', mini: '', group: 'tag', from: '2026-12-01', to: null, calm: null, check: null, plan: [{ from: '2026-12-01', d: [0, 4], n: 0 }, { from: '2026-12-10', d: null, n: 3 }] }];
  s.days['2026-12-26'] = { h: { a: 1 }, note: '', closed: false, asked: true }; s.pause = [{ from: '2026-12-02', to: '2026-12-04' }, { from: '2026-12-28', to: null }];
  s.sk.cur = { id: 'pfeifen', w: 1, x: 3, from: '2026-12-01', days: ['2026-12-01'], b: 2, off: 5 }; s.sk.log = [{ id: 'karten', to: '2026-12-01', ok: false, days: [], b: 1 }];
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(L.clean({ v: 1, habits: [], days: {}, pause: [{ from: 'x' }, { from: '2026-01-02', to: '2026-01-01' }, 3] }).pause, []);
});
const Q = o => ({ id: 'q', name: 'Rauchen', mode: 'nie', from: '2026-12-01', to: null, why: '', plan: '', what: '', max: 0, cost: 0, d: {}, t: {}, w: {}, ev: [], ...o });
test('Ablegen: Tage zählen von allein, freie Tage bleiben', () => {
  const q = Q({ cost: 750, d: { '2026-12-01': 1, '2026-12-03': 'x' }, w: { '2026-12-05': 2 } }), s = L.quitStat(q, '2026-12-06');
  assert.equal(s.free, 4); assert.equal(s.slips, 1); assert.equal(s.saved, 3000); assert.equal(s.urges, 2); assert.equal(s.next, 7);
  const y = Q({ from: '2025-01-01' }); assert.equal(L.quitStat(y, '2026-01-10').next, 730);
});
test('Ablegen: Anlässe im Monat, geplante zählen einmal', () => {
  const q = Q({ mode: 'anlass', ev: [{ day: '2026-12-24', what: '' }, { day: '2026-12-31', what: '' }, { day: '2027-01-02', what: '' }], d: { '2026-12-24': 'a', '2026-12-10': 'a' } });
  assert.equal(L.monthEvents(q, '2026-12'), 3); assert.equal(L.monthEvents(q, '2027-01'), 1); q.d['2026-12-31'] = 1; assert.equal(L.monthEvents(q, '2026-12'), 2);
});
test('Ablegen: Auslöser erst als Muster, Bild und Laufzeit', () => {
  const q = Q({ d: { '2026-12-01': 'x', '2026-12-02': 'x' }, t: { '2026-12-01': 'Stress' } }); assert.equal(L.trigger(q), null); q.t['2026-12-02'] = 'Stress'; assert.equal(L.trigger(q), 'Stress');
  const s = L.empty(); s.quit = [q]; assert.equal(L.view(s, '2026-12-02').clear, 0); q.d['2026-12-03'] = 1; assert.equal(L.view(s, '2026-12-03').clear, .5); assert.equal(L.view(s, '2026-11-30').clear, 0);
  q.to = '2026-12-03'; assert.equal(L.quitsOn(s, '2026-12-03').length, 0);
});
test('Sicherung kennt Ablegen', () => {
  const s = L.empty(); s.quit = [Q({ mode: 'anlass', max: 2, cost: 5, d: { '2026-12-01': 1, '2026-12-02': 'a', '2026-12-03': 'x' }, t: { '2026-12-03': 'Stress' }, w: { '2026-12-01': 3 }, ev: [{ day: '2026-12-31', what: 'Silvester' }] })];
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(L.clean({ v: 1, habits: [], days: {} }).quit, []); assert.deepEqual(L.clean({ v: 1, habits: [], days: {}, quit: [{ id: 'a', name: 'x', from: '2026-01-01', d: { y: 1, '2026-01-01': '<b>' } }] }).quit[0].d, {});
});
const Hb = (id, o) => ({ id, name: id, anchor: '', mini: '', group: 'morgen', from: '2026-12-01', to: null, calm: null, check: null, ...o });
const W = (id, o) => ({ id, name: id, anchor: '', mini: '', group: 'morgen', d: null, n: 0, ...o });
test('Bündel: Gruppieren, Verschieben, Aufräumen', () => {
  const s = L.empty(); s.bundles = [{ id: 'B', name: 'Wach', anchor: '', group: 'morgen' }, { id: 'leer', name: 'x', anchor: '', group: 'tag' }];
  s.habits = [Hb('a'), Hb('b', { b: 'B' }), Hb('c'), Hb('d', { b: 'B' }), Hb('e', { group: 'abend', b: 'weg' })];
  const o = () => L.units(s, s.habits).map(u => u.hs.map(h => h.id).join('')).join(' '); assert.equal(o(), 'a bd c e');
  L.moveUp(s, 'B'); assert.equal(o(), 'bd a c e'); L.moveUp(s, 'B'); assert.equal(o(), 'bd a c e'); L.moveUp(s, 'd'); assert.equal(o(), 'db a c e'); L.moveUp(s, 'c'); assert.equal(o(), 'db c a e'); L.moveUp(s, 'e'); assert.equal(o(), 'db c a e');
  L.tidy(s); assert.deepEqual(s.bundles.map(b => b.id), ['B']); assert.equal('b' in s.habits.find(h => h.id === 'e'), false);
});
test('Warteliste: drei bauen auf, dann rückt der nächste nach', () => {
  const s = L.empty(); s.wish = [W('x', { d: [0, 2] }), W('y')]; s.habits = [Hb('a'), Hb('b')]; assert.equal(L.nextWish(s, '2026-12-01').id, 'x');
  const h = L.startWish(s, 'x', '2026-12-01'); assert.deepEqual(L.planOn(h, '2026-12-01').d, [0, 2]); assert.equal('d' in h, false); assert.equal(s.wish.length, 1); assert.equal(L.nextWish(s, '2026-12-01'), null);
  let k = '2026-12-01', n = 0; while (!L.nextWish(s, k)) { s.days[k] = { h: { a: 1 } }; n++; if (L.nextWish(s, k)) break; k = L.addDays(k, 1); } assert.equal(n, 14);
  for (let i = 1; i < 4; i++) s.days[L.addDays(k, i)] = { h: { a: 1 } };
  s.snooze = L.addDays(k, 3); assert.equal(L.nextWish(s, k), null); assert.equal(L.nextWish(s, L.addDays(k, 3)).id, 'y'); s.pause = [{ from: k, to: null }]; assert.equal(L.nextWish(s, L.addDays(k, 3)), null);
});
test('Sicherung kennt Bündel und Warteliste', () => {
  const s = L.empty(); s.bundles = [{ id: 'B', name: 'Wach', anchor: 'nach dem Aufstehen', group: 'morgen' }]; s.habits = [Hb('a', { b: 'B' })]; s.wish = [W('x', { d: [0, 2], b: 'B' }), W('y', { n: 3 })]; s.snooze = '2026-12-30';
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s))), s); assert.equal('b' in L.clean({ v: 1, habits: [Hb('a', { b: 'nix' })], days: {} }).habits[0], false);
});
test('Jahreszeiten: Summe 1, fließend, richtig verteilt', () => {
  let k = '2026-01-01', prev = L.season('2025-12-31');
  for (let i = 0; i < 1100; i++, k = L.addDays(k, 1)) {
    const w = L.season(k), v = Object.values(w); assert.ok(Math.abs(v.reduce((a, b) => a + b) - 1) < 1e-9, k); assert.ok(v.every(x => x >= 0));
    for (const s in w) assert.ok(Math.abs(w[s] - prev[s]) < .05, k + s); prev = w;
  }
  assert.equal(L.season('2026-12-27').winter, 1); assert.equal(L.season('2027-02-10').winter, 1); assert.equal(L.season('2027-05-01').spring, 1); assert.equal(L.season('2027-07-15').summer, 1); assert.equal(L.season('2027-10-20').autumn, 1);
  const n = L.season('2026-11-20'); assert.ok(n.autumn > .3 && n.winter > .3);
});
test('Licht: im Winter früh dunkel, im Sommer lange hell', () => {
  const at = (m, d, h, min = 0) => L.skyAt(new Date(2027, m - 1, d, h, min));
  assert.equal(at(12, 27, 12), 'day'); assert.equal(at(12, 27, 16), 'dusk'); assert.equal(at(12, 27, 18), 'night'); assert.equal(at(12, 27, 8, 30), 'dawn');
  assert.equal(at(6, 21, 12), 'day'); assert.equal(at(6, 21, 23, 30), 'night'); assert.equal(at(6, 21, 2), 'night');
});
test('Erlebnisse der Woche passen zur Jahreszeit', () => {
  const rnd = rng(7), s = L.empty(), seen = d => new Set(Array.from({ length: 600 }, () => L.pickBig(s, C, SK, d, null, rnd)));
  const w = seen('2027-01-10'), u = seen('2027-07-10'); assert.ok(!w.has('rad') && !w.has('spielplatz')); assert.ok(u.has('rad') && u.has('spielplatz')); assert.equal(u.size, 24);
});
test('Wochentafel zeigt je Tag das richtige Zeichen', () => {
  const s = L.empty(), a = { id: 'a', from: '2026-12-22', to: null }, b = { id: 'b', from: '2026-12-01', to: null, plan: [{ from: '2026-12-01', d: [0, 2, 4], n: 0 }] }, c = { id: 'c', from: '2026-12-01', to: null, plan: [{ from: '2026-12-01', d: null, n: 2 }] };
  s.habits = [a, b, c]; s.days = { '2026-12-22': { h: { a: 1, c: 1 } }, '2026-12-23': { h: { a: 'mini' } }, '2026-12-24': { h: { c: 1 } } };
  const row = (h, now) => [21, 22, 23, 24, 25, 26, 27].map(d => L.cell(s, h, '2026-12-' + d, now) || '-').join('');
  assert.equal(row(a, '2026-12-25'), '-dmxozz');
  assert.equal(row(b, '2026-12-25'), 'xfxfozz');
  assert.equal(row(c, '2026-12-25'), 'fdfdfzz'); // Wochenziel erreicht, heute frei
  s.pause = [{ from: '2026-12-24', to: '2026-12-25' }]; assert.equal(row(a, '2026-12-26'), '-dmffoz');
  a.to = '2026-12-24'; assert.equal(row(a, '2026-12-26'), '-dm----');
});
test('Bündel in der Wochentafel: ganz, zum Teil, offen', () => {
  const s = L.empty(), a = { id: 'a', from: '2026-12-21', to: null }, b = { id: 'b', from: '2026-12-23', to: null }; s.habits = [a, b];
  s.days = { '2026-12-21': { h: { a: 1 } }, '2026-12-23': { h: { a: 1, b: 1 } }, '2026-12-24': { h: { b: 1 } } };
  assert.equal([20, 21, 22, 23, 24, 25, 26].map(d => L.cellOf(s, [a, b], '2026-12-' + d, '2026-12-25') || '-').join(''), '-dxdmoz');
});

/* ---------- Bereiche und To-dos (0.9) ---------- */
const T = (id, d, o = {}) => ({ id, t: id, d, h: '', r: '', l: '', done: null, ...o });
test('To-dos: Offenes wandert mit, Erledigtes bleibt bis zum Tagesende', () => {
  const s = L.empty(), k = '2026-12-27', ids = (...a) => L.todosFor(s, ...a).map(t => t.id);
  s.todo = [T('alt', '2026-12-24'), T('heute', k), T('uhr', k, { h: '08:00' }), T('fertig', k, { done: k }), T('gestern', '2026-12-26', { done: '2026-12-26' }), T('morgen', '2026-12-28'), T('ohne', null), T('milch', null, { l: 'Einkauf' })];
  assert.deepEqual(ids(k, 'heute'), ['uhr', 'alt', 'heute', 'fertig']); assert.deepEqual(ids(k, 'spaeter'), ['morgen']);
  assert.deepEqual(ids(k, 'listen', ''), ['ohne']); assert.deepEqual(ids(k, 'listen', 'Einkauf'), ['milch']);
  assert.equal(L.todoLate(s.todo[0], k), 3); assert.equal(L.todoLate(s.todo[1], k), 0); assert.ok(ids('2026-12-28', 'heute').includes('morgen'));
});
test('To-dos: Wiederholung legt das nächste an und nimmt es zurück', () => {
  const s = L.empty(), k = '2026-12-27'; s.todo = [T('a', '2026-12-10', { r: 'w' })];
  L.todoTick(s, 'a', k, 'b'); assert.equal(s.todo.length, 2); assert.equal(s.todo[1].d, '2026-12-31'); assert.equal(s.todo[1].done, null);
  L.todoTick(s, 'a', k, 'c'); assert.equal(s.todo.length, 1); assert.equal(s.todo[0].done, null);
  const n = (d, r, day, o) => L.todoNext(T('x', d, { r, ...o }), day);
  assert.equal(n('2027-01-31', 'm', '2027-01-31'), '2027-02-28'); assert.equal(n('2027-02-28', 'm', '2027-02-28', { md: 31 }), '2027-03-31');
  assert.equal(n('2026-12-31', 'm', '2027-03-05'), '2027-03-31'); assert.equal(n('2026-12-28', '2w', k), '2027-01-11'); assert.equal(n('2027-01-05', 'w', k), '2027-01-12');
  assert.equal(n('2026-12-27', 'w', k, { base: '2026-12-24' }), '2026-12-31');
});
test('Pause je Bereich, alte Pausen gelten für beide', () => {
  const s = L.empty(), k = '2026-12-27', h = { id: 'a', from: '2026-12-01' }; s.habits = [h];
  L.startPause(s, k, 0, 3, 'h'); assert.equal(L.due(s, h, k), ''); assert.equal(L.bigDue(s, k), true); assert.equal(L.pauseOn(s, k, 'c'), null);
  L.endPause(s, k, 'h'); L.startPause(s, k, 0, 3, 'c'); assert.equal(L.due(s, h, k), 'muss'); assert.equal(L.bigDue(s, k), false);
  s.pause = [{ from: '2026-12-20', to: null }]; assert.ok(L.pauseOn(s, k, 'h') && L.pauseOn(s, k, 'c'));
  L.endPause(s, k, 'h'); assert.equal(L.pauseOn(s, k, 'h'), null); assert.ok(L.pauseOn(s, k, 'c')); assert.ok(L.pauseOn(s, '2026-12-24', 'h'));
});
test('Bild: ab der Trennung zählen nur Erlebnisse, ältere Tage bleiben', () => {
  const s = L.empty(), a = '2026-12-26', k = '2026-12-27'; s.habits = [{ id: 'a', from: '2026-12-01' }]; for (const d of [a, k]) s.days[d] = { h: { a: 1 }, note: 'x' };
  L.adopt(s, k); assert.equal(s.split, k); assert.equal(L.view(s, a).clear, 1); assert.equal(L.view(s, k).clear, .3);
  s.days[k].c = { id: 'x', done: true }; assert.equal(L.view(s, k).clear, .72); L.adopt(s, '2027-01-01'); assert.equal(s.split, k);
});
test('Sicherung kennt To-dos, Listen und Bereiche', () => {
  const s = L.adopt(L.empty(), '2026-12-27'); s.lists = ['Einkauf', 'Urlaub']; s.off = ['todos']; s.pause = [{ from: '2026-12-02', to: null, a: 'h' }];
  s.todo = [T('a', '2026-12-27', { h: '17:00', r: 'm', md: 31, nx: 'b' }), T('b', null, { l: 'Urlaub', done: '2026-12-26' })];
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s))), s);
  const c = L.clean({ v: 1, habits: [], days: {}, off: ['habits', 'todos', 'challenges'], todo: [3, { id: '<x>', t: 'a' }, { id: 'a', t: ' ' }, { id: 'c', t: 'ok', d: 'x', h: '99:99', r: 'w', l: 'Neu' }] });
  assert.equal(c.todo.length, 1); assert.deepEqual(c.todo[0], T('c', null, { t: 'ok', l: 'Neu' })); assert.ok(c.lists.includes('Neu')); assert.equal(c.off.length, 2);
  assert.deepEqual(L.clean({ v: 1, habits: [], days: {} }).lists, ['Einkauf', 'Wohnung']);
});
test('Ablegen: Tage seit dem letzten Mal, heute zählt erst morgen', () => {
  const q = { from: '2026-12-01', d: {}, w: {}, t: {}, ev: [] }, k = '2026-12-10';
  assert.deepEqual(L.quitRun(q, k), { n: 9, since: '2026-12-01', last: null, next: 14 });
  q.d['2026-12-05'] = 'x'; assert.deepEqual(L.quitRun(q, k), { n: 4, since: '2026-12-06', last: '2026-12-05', next: 7 });
  q.d[k] = 'a'; assert.equal(L.quitRun(q, k).n, 0); assert.equal(L.quitRun(q, k).last, k);
  assert.equal(L.quitRun({ ...q, d: {} }, q.from).n, 0); assert.equal(L.quitRun({ ...q, d: {}, to: '2026-12-04' }, k).n, 3); assert.equal(L.quitRun({ ...q, d: { [k]: 1 } }, k).n, 10);
});
test('Ablegen: ein geplanter Anlass unterbricht, außer der Tag war doch frei', () => {
  const q = Q({ mode: 'anlass', ev: [{ day: '2026-12-05', what: 'Feier' }] });
  assert.equal(L.quitRun(q, '2026-12-05').n, 4); assert.deepEqual([L.quitRun(q, '2026-12-08').n, L.quitRun(q, '2026-12-08').last], [2, '2026-12-05']); assert.equal(L.quitStat(q, '2026-12-08').ev, 1);
  q.d['2026-12-05'] = 1; assert.equal(L.quitRun(q, '2026-12-08').n, 7);
});
test('Rückblick: nur am Sonntag, bis Montag 4 Uhr', () => {
  const on = (...a) => L.reviewOpen(L.today(new Date(...a)));
  assert.deepEqual([on(2026, 11, 27, 3), on(2026, 11, 27, 4), on(2026, 11, 28, 3, 59), on(2026, 11, 28, 4)], [false, true, true, false]);
});
test('Rückblick: Ein Habit hält ab 70 Prozent, Pausen sind neutral', () => {
  const h = { id: 'x', from: '2026-11-30' }, end = '2026-12-27', fill = (...skip) => { const d = {}; for (let k = h.from; k < end; k = L.addDays(k, 1)) if (!skip.includes(k)) d[k] = { h: { x: 1 } }; return d; };
  const get = (days, x = {}) => L.weekReview({ ...L.empty(), habits: [h], days, ...x }, C, SK, end).habits[0], week = [0, 1, 2, 3, 4, 5, 6].map(i => L.addDays('2026-12-14', i));
  assert.equal(get(fill()).weeks, 4);
  assert.equal(get(fill('2026-12-08', '2026-12-09')).weeks, 4);
  assert.equal(get(fill('2026-12-08', '2026-12-09', '2026-12-10')).weeks, 2);
  assert.equal(get(fill(...week), { pause: [{ from: week[0], to: week[6], a: 'h' }] }).weeks, 3);
  const bad = get(fill('2026-12-21', '2026-12-22', '2026-12-23')); assert.deepEqual([bad.weeks, bad.before, bad.n, bad.need], [0, 3, 3, 6]);
  h.plan = [{ from: h.from, d: null, n: 3 }]; assert.equal(get(fill()).weeks, 4);
});
test('Rückblick: nur diese Woche zählt', () => {
  const s = { ...L.empty(), days: { '2026-12-20': { h: {}, note: 'alt' }, '2026-12-21': { h: {}, note: ' gut ' } }, todo: [T('a', null, { done: '2026-12-20' }), T('b', null, { done: '2026-12-22' })], screen: { '2026-12-21': 100, '2026-12-14': 130 } };
  s.big.log = [{ id: C.WEEKLY[0].id, to: '2026-12-26', ok: true }, { id: C.WEEKLY[1].id, to: '2026-12-19', ok: true }];
  s.quit = [{ id: 'q', from: '2026-12-19', to: null, d: { '2026-12-19': 1, '2026-12-20': 1, '2026-12-22': 'x' }, w: {}, t: {}, ev: [] }];
  const r = L.weekReview(s, C, SK, '2026-12-27');
  assert.deepEqual(r.notes, [{ day: '2026-12-21', text: 'gut' }]); assert.equal(r.todos, 1); assert.equal(r.lived.length, 1); assert.equal(r.screen, 100); assert.equal(r.before, 130);
  assert.equal(r.quits[0].week, 5); assert.equal(r.quits[0].run.n, 4);
});
test('Aufnahme der Woche folgt dem Plan', () => {
  const sk = SK.find(s => s.w === 3), from = '2026-07-01', at = (cur, n, st) => { const k = L.addDays(from, n); return L.skillWeek(cur, L.skillState(cur, sk, k, st)); };
  const cur = { id: sk.id, w: 3, x: 0, from, days: [] };
  assert.deepEqual([0, 3, 4, 6, 7, 11, 14, 20].map(n => { const w = at(cur, n); return [w.now, w.late]; }), [[1, false], [1, false], [1, true], [1, true], [2, false], [2, true], [3, false], [3, true]]);
  assert.deepEqual(at(cur, 40), { first: 1, now: 3, late: true }); // Zeit ist um
  const st = L.empty(); st.pause = [{ from: L.addDays(from, 2), to: L.addDays(from, 6), a: 'c' }]; assert.equal(at(cur, 8, st).now, 1); // Pause zählt nicht mit
  assert.deepEqual(at({ ...cur, b: 8 }, 0), { first: 2, now: 2, late: false }); // macht in Woche 2 weiter
  const more = { ...cur, w: 1 }; L.skillMore(more, sk, L.addDays(from, 9)); assert.deepEqual([at(more, 9).now, at(more, 9).late], [1, true]);
});
test('Eigene Ideen: kommen dran, bis sie erlebt sind', () => {
  const s = L.empty(), k = '2026-12-28', o = { id: 'mein', t: 'Sterne schauen', area: 'draussen', big: false, from: k }; s.own = [o, { ...o, id: 'gross', big: true }];
  const share = (f, id) => { const r = rng(5); let n = 0; for (let i = 0; i < 900; i++) if (f(s, C, SK, k, null, r) === id) n++; return n / 900; };
  assert.ok(Math.abs(share(L.pick, 'mein') - 1 / 3) < .06); assert.ok(Math.abs(share(L.pickBig, 'gross') - .5) < .06);
  assert.notEqual(L.pick(s, C, SK, k, 'mein', () => 0), 'mein');
  s.days['2026-12-25'] = { h: {}, c: { id: 'mein', done: false } }; assert.equal(share(L.pick, 'mein'), 0); // gerade erst gezogen
  s.days = { '2026-12-28': { h: {}, c: { id: 'mein', done: true } } }; assert.ok(L.ownDone(s, o)); assert.equal(L.lived(s, C, SK)[0].area, 'draussen');
  assert.equal(L.pick(s, C, SK, '2027-02-01', null, () => 0) === 'mein', false);
  o.from = '2026-12-29'; assert.ok(!L.ownDone(s, o)); assert.equal(L.pick(s, C, SK, '2027-02-01', null, () => 0), 'mein');
  L.dropOwn(s, 'mein'); L.dropOwn(s, 'gross'); assert.deepEqual(s.own.map(x => [x.id, x.off]), [['mein', true]]);
  assert.notEqual(L.pick(s, C, SK, '2027-02-01', null, () => 0), 'mein');
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify({ ...s, own: [...s.own, { id: 'x', t: ' ', area: 'koerper' }, { id: 'y', t: 'a', area: 'weg' }] }))).own, s.own);
  assert.deepEqual(L.clean({ v: 1, habits: [], days: {} }).own, []);
});
test('To-do abhaken und zurücknehmen lässt nichts übrig', () => {
  const s = L.empty(), t = { id: 'a', t: 'x', d: '2026-12-28', h: '', r: 'w', l: '', done: null }; s.todo = [t]; const was = JSON.stringify(s.todo);
  L.todoTick(s, 'a', '2026-12-28', 'b'); assert.equal(s.todo.length, 2); L.todoTick(s, 'a', '2026-12-28', 'c'); assert.equal(JSON.stringify(s.todo), was);
});
test('Eigene Skills: Plan, Auslosung, Etappen und Sicherung', () => {
  const s = L.empty(), k = '2026-12-28', o = { id: 'moon', t: 'Moonwalk', goal: 'Fünf Schritte', w: 3, min: 15, area: 'koerper', plan: ['Fersen', '', ''], from: k }; s.mySkills = [o];
  const share = () => { const r = rng(9); let n = 0; for (let i = 0; i < 800; i++) if (L.drawSkill(s, SK, k, r) === 'moon') n++; return n / 800; };
  assert.ok(Math.abs(share() - .5) < .06);
  const sk = L.ownSkill(o); assert.deepEqual(sk.steps.map(x => x.slice(0, 2)), [[1, 7], [8, 14], [15, 21]]); assert.equal(sk.steps[0][2], 'Fersen'); assert.ok(sk.steps.every(x => x[2])); assert.equal(sk.stages.length, 2);
  for (const w of [1, 2, 3]) for (const plan of [['', '', ''], ['a', 'b', 'c']]) for (const cw of [1, 2, 3]) for (let d = 0; d < cw * 7; d++) {
    const q = L.skillState({ id: 'moon', w: cw, x: 0, from: k, days: Array.from({ length: d }, (_, i) => L.addDays(k, i)) }, L.ownSkill({ ...o, w, plan }), L.addDays(k, d)); assert.ok(q.steps.length && q.goal, `${w} ${cw} ${d}`); }
  s.sk.skip.moon = k; assert.equal(share(), 0); s.sk.skip = {};
  s.sk.log = [{ id: 'moon', to: k, ok: true, days: [k] }, { id: 'pfeifen', to: k, ok: false, days: [] }]; assert.equal(share(), 0); assert.equal(L.lived(s, C, [sk])[0].area, 'koerper');
  o.from = '2026-12-29'; assert.equal(L.drawSkill(s, SK, '2027-01-20', () => 0), 'moon');
  s.sk.log.push(...SK.map(x => ({ id: x.id, to: k, ok: true, days: [] }))); assert.equal(L.drawSkill(s, SK, '2027-01-20', () => .99), 'moon'); // Mitgelieferte alle geschafft
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify({ ...s, mySkills: [o, { id: 'x', t: 'ohne Ziel', w: 1 }] }))).mySkills, [o]);
  L.dropSkill(s, 'moon'); assert.ok(o.off); assert.notEqual(L.drawSkill(s, SK, '2027-01-20', () => 0), 'moon');
});
