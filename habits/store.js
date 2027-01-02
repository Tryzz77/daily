/* Speicher der Habits auf dem Gerät, getrennt vom übrigen Daily. Der Schlüssel heißt aus der Zeit als eigene App noch tracker. */
const localStore = (() => {
  const KEY = 'tracker', VERSION = 1;
  let all = {}, tell = null;
  const load = raw => {
    try { all = raw ? clean(JSON.parse(raw)) : {}; }
    catch { try { localStorage.setItem(KEY + '-defekt', raw); } catch { /* voll */ } all = {}; }
  };
  // Erst schreiben, dann übernehmen: Ist der Speicher voll, bleibt die Anzeige ehrlich.
  function write(next) {
    localStorage.setItem(KEY, JSON.stringify({ v: VERSION, habits: next }));
    all = next; navigator.storage?.persist?.()?.catch?.(() => {}); show();
  }
  const show = () => tell?.({ metadata: { fromCache: false }, empty: !Object.keys(all).length, docs: Object.entries(all).map(([id, d]) => ({ id, data: () => d })) });
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' ? merge(o[k] || {}, b[k]) : b[k]; return o; };
  // Übernimmt nur, was die App kennt. Wirft einen Fehler, wenn es keine Sicherung ist.
  function clean(raw) {
    if (!raw || raw.v !== VERSION || !raw.habits || typeof raw.habits !== 'object') throw new Error('Keine Sicherung');
    const out = {}, text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', day = /^\d{4}-\d\d-\d\d$/;
    for (const [id, h] of Object.entries(raw.habits)) {
      if (!/^[\w-]{1,80}$/.test(id) || id === '__proto__' || !h || !['do', 'not', 'time'].includes(h.kind) || !text(h.name, 40) || !day.test(h.start)) continue;
      const pairs = (o, ok) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => day.test(k) && ok(v)));
      const x = out[id] = { kind: h.kind, name: text(h.name, 40), start: h.start, n: +h.n || 0, days: pairs(h.days, v => v === null || (Number.isInteger(v) && v >= 0 && v <= 1440)) };
      if (h.kind === 'not') Object.assign(x, { label: text(h.label, 60), past: text(h.past, 60), cost: h.cost > 0 && h.cost < 1e4 ? +h.cost : 0, why: text(h.why, 140), causes: pairs(h.causes, v => v === null || (typeof v === 'string' && v.length <= 40)) });
      if (h.kind !== 'not' && ['morgens', 'mittags', 'abends'].includes(h.part)) x.part = h.part; // Tageszeit
      if (h.kind === 'do' && Number.isInteger(h.goal) && h.goal >= 1 && h.goal <= 7) x.goal = h.goal;
    }
    return out;
  }
  const newId = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  return {
    clean,
    doc: (id = newId()) => ({
      id,
      set: async d => write({ ...all, [id]: d }),
      update: async d => { if (!all[id]) throw new Error('Gibt es nicht mehr'); write({ ...all, [id]: merge(all[id], d) }); },
      delete: async () => { const { [id]: _, ...rest } = all; write(rest); }
    }),
    onSnapshot(f) {
      tell = f; load(localStorage.getItem(KEY)); show();
      addEventListener('storage', e => { if (e.key === KEY) { load(e.newValue); show(); } });
    },
    replace(raw) { write(clean(raw)); },
    // Fügt eine Sicherung hinzu und gibt eine Funktion zurück, die das wieder rückgängig macht.
    take(raw) { const add = clean(raw), old = all; write({ ...all, ...add }); return { n: Object.keys(add).length, undo: () => write(old) }; }
  };
})();
if (typeof module !== 'undefined') module.exports = localStore;
