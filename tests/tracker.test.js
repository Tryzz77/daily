const test = require('node:test'), assert = require('node:assert'), g = require('../tracker/logic.js'), F = require('../tracker/facts.js'), now = '2027-06-18';
const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }; globalThis.addEventListener ??= () => {};
const store = require('../tracker/store.js');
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
