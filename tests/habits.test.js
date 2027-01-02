const test = require('node:test'), assert = require('node:assert'), g = require('../habits/logic.js'), F = require('../habits/facts.js'), now = '2027-06-18';
const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }; globalThis.addEventListener ??= () => {};
const store = require('../habits/store.js');
const rauchen = { name: 'Rauchen', kind: 'not', start: '2027-01-01', label: 'rauchfrei', past: 'geraucht', n: 1, days: { '2027-03-01': 1, '2027-05-26': 1 } };
test('Freie Tage, Serie und Geld', () => {
  assert.deepEqual(g.streaks(rauchen, now), { cur: 23, best: 85 });
  assert.equal(g.freeDays(rauchen, now), 167); assert.equal(g.saved({ ...rauchen, cost: 2 }, now), 334);
});
test('Wochenziel: Ruhetage gelten nicht als verpasst', () => {
  const h = { name: 'Joggen', kind: 'do', goal: 2, start: '2027-06-07', days: { '2027-06-07': 1, '2027-06-09': 1, '2027-06-14': 1 } };
  assert.deepEqual(g.weeks(h, now), { done: 1, cur: 1, best: 1 }); assert.equal(g.state(h, '2027-06-08', now), -2);
});
test('Jeder Fakt und jede Etappe hat eine Quelle', () => {
  for (const t of Object.values(F.TOPIC)) for (const [x, q] of [...t.harm || [], ...t.gain]) assert.ok(F.SRC[q], x);
  for (const l of Object.values(F.HEAL)) for (const [, , x, q] of l) assert.ok(F.SRC[q], x);
});
test('Speicher: sichern, prüfen, übernehmen, zurücknehmen', async () => {
  let seen; store.onSnapshot(s => { seen = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); });
  await store.doc('a').set(rauchen); await store.doc('a').update({ days: { '2027-06-01': 1 }, causes: { '2027-06-01': 'Stress' } });
  assert.equal(seen.a.days['2027-03-01'], 1); assert.equal(seen.a.causes['2027-06-01'], 'Stress');
  const text = JSON.parse(mem.tracker);
  const { n, undo } = store.take({ v: 1, habits: { b: { ...rauchen, kind: 'do', goal: 3 }, 'x"><img>': rauchen, c: { kind: 'bad' }, d: { ...rauchen, days: { x: 1, '2027-01-02': 'nein', '2027-01-03': 1 }, cost: -4 } } });
  assert.equal(n, 2); assert.deepEqual(Object.keys(seen), ['a', 'b', 'd']); assert.deepEqual(seen.d.days, { '2027-01-03': 1 }); assert.equal(seen.d.cost, 0); assert.equal(seen.b.goal, 3);
  undo(); assert.deepEqual(JSON.parse(mem.tracker), text); assert.throws(() => store.clean({ v: 2, habits: {} })); assert.throws(() => store.clean([]));
  await store.doc('a').delete(); assert.deepEqual(seen, {});
});

test('Frühere Habits aus Daily ziehen mit allen Tagen um', () => {
  const L = require('../logic.js'), st = L.empty(), day = (k, h) => st.days[k] = { h, note: '', closed: false };
  st.habits = [{ id: 'a', name: 'Lesen', from: '2027-06-01', to: '2027-06-10' }, { id: 'b', name: 'Lesen', from: '2027-06-10', to: null, plan: [{ from: '2027-06-10', d: [0, 2, 4], n: 0 }] }, { id: 'c', name: 'Dehnen', from: '2027-06-01', to: null }, { id: 'd', name: 'Alt', from: '2027-06-01', to: '2027-06-05' }];
  day('2027-06-02', { a: 1 }); day('2027-06-12', { b: 'mini', c: 1 });
  st.quit = [{ id: 'q', name: 'Rauchen', from: '2027-06-01', to: null, cost: 750, why: 'Luft', d: { '2027-06-05': 'x' }, t: { '2027-06-05': 'Stress' }, ev: [{ day: '2027-06-10', what: 'Feier' }, { day: '2027-06-30', what: '' }] }];
  const have = { z: { kind: 'do', name: 'dehnen', start: '2027-06-15', goal: 7, n: 1, days: { '2027-06-15': 1, '2027-06-12': 0 } } }, out = g.fromDaily(st, have, now);
  assert.deepEqual(Object.keys(out).sort(), ['b', 'q', 'z']);
  assert.equal(out.b.goal, 3); assert.deepEqual(out.b.days, { '2027-06-02': 1, '2027-06-12': 1 });
  assert.deepEqual(out.z.days, { '2027-06-12': 0, '2027-06-15': 1 }); assert.equal(out.z.start, '2027-06-15');
  assert.deepEqual(out.q.days, { '2027-06-05': 1, '2027-06-10': 1 }); assert.equal(out.q.causes['2027-06-05'], 'Stress'); assert.equal(out.q.cost, 7.5); assert.equal(out.q.label, 'rauchfrei');
  assert.equal(g.streaks(out.q, now).cur, 8); assert.equal(Object.keys(store.clean({ v: 1, habits: out })).length, 3);
  assert.equal(Object.keys(g.fromDaily(st, { y: { kind: 'not', name: 'Rauchen', start: now, days: {} } }, now)).includes('q'), false);
});
test('Offen sind nur Haken und Dauern, kein erreichtes Wochenziel', () => {
  const h = (id, x) => ({ id, name: id, kind: 'do', start: '2027-06-01', days: {}, ...x }), l = [h('t', { kind: 'time' }), h('n', { kind: 'not' }), h('a'), h('b', { days: { [now]: 1 } }), h('w', { goal: 1, days: { '2027-06-15': 1 } })];
  assert.deepEqual(g.openToday(l, now).map(x => x.id), ['a', 't']);
  const w = g.weekOf(h('a', { days: { '2027-06-16': 1, '2027-06-17': 1 } }), '2027-06-14', '2027-06-20', now); assert.deepEqual(w.days, [0, 0, 1, 1, 2, -1, -1]); assert.equal(w.run, 2); assert.equal(w.done, 2);
});
test('Tageszeit: bleibt gespeichert, zieht mit um und bestimmt, was zuerst dran ist', () => {
  const h = (id, part) => ({ id, name: id, kind: 'do', start: '2027-06-01', days: {}, part }), l = [h('o'), h('a', 'abends'), h('m', 'morgens'), h('t', 'mittags')];
  assert.deepEqual(g.openToday(l, now, 'mittags').map(x => x.id), ['t', 'a', 'm', 'o']); assert.deepEqual([3, 4, 11, 17].map(g.partNow), ['abends', 'morgens', 'mittags', 'abends']);
  const c = store.clean({ v: 1, habits: { a: l[1], b: { ...l[2], part: 'quatsch' } } }); assert.equal(c.a.part, 'abends'); assert.ok(!('part' in c.b));
  const st = { habits: [{ id: 'x', name: 'Lesen', from: now, to: null, group: 'tag' }], quit: [], days: {} }; assert.equal(g.fromDaily(st, {}, now).x.part, 'mittags');
});
