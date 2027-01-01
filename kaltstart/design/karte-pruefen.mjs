// Prüft den Kartenentwurf: Ist das Ziel aus jedem erreichbaren Spielstand noch zu schaffen? node design/karte-pruefen.mjs
const LOAD = { arm: 2, servo: 2, tarn: 2 };
const STATIONS = ['hof', 'halle', 'tunnel'];
// von, nach, nötiges Implantat (eines davon), Merker, der dauerhaft öffnet, oneWay: nur wenn Merker gesetzt
const EDGES = [
  ['hof', 'zone', ['arm'], 'rolltor'], ['zone', 'hof', null, null, 'rolltor'],
  ['zone', 'halle', null], ['halle', 'zone', null],
  ['halle', 'tunnel', ['arm'], 'lastentor'], ['tunnel', 'halle', null, null, 'lastentor'],
  ['tunnel', 'hof', ['servo'], 'gitter'], ['hof', 'tunnel', null, null, 'gitter'],
  ['hof', 'steg', ['servo']], ['steg', 'hof', null],
  ['halle', 'dach', ['servo']], ['dach', 'halle', null],
  ['halle', 'turm', ['tarn']], ['turm', 'halle', null],
  ['turm', 'ziel', ['arm', 'servo']],
];
const ITEMS = { hof: ['arm'], zone: [], tunnel: ['servo'], dach: ['tarn'], steg: [], halle: [], turm: [], ziel: [] };
const key = s => JSON.stringify([s.at, [...s.own].sort(), [...s.on].sort(), [...s.flags].sort(), s.cap]);
function next(s) {
  const out = [], own = new Set([...s.own, ...ITEMS[s.at]]);
  let cap = s.cap; if (s.at === 'zone') cap = 4; // Neuralchip liegt in der Kammer hinter dem Rolltor
  if (own.size !== s.own.size || cap !== s.cap) return [{ ...s, own, cap }];
  if (STATIONS.includes(s.at)) for (const i of own) {
    const on = new Set(s.on);
    if (on.delete(i)) out.push({ ...s, on }); else { on.add(i); if ([...on].reduce((a, q) => a + LOAD[q], 0) <= cap) out.push({ ...s, on }); }
  }
  for (const [a, b, need, sets, flag] of EDGES) {
    if (a !== s.at || (flag && !s.flags.has(flag))) continue;
    if (need && !(sets && s.flags.has(sets)) && !need.some(i => s.on.has(i))) continue;
    out.push({ ...s, at: b, flags: sets ? new Set([...s.flags, sets]) : s.flags });
  }
  return out;
}
const start = { at: 'hof', own: new Set(), on: new Set(), flags: new Set(), cap: 3 };
const seen = new Map([[key(start), start]]), rev = new Map(), q = [start];
while (q.length) { const s = q.shift(); for (const n of next(s)) { const k = key(n); if (!rev.has(k)) rev.set(k, []); rev.get(k).push(key(s)); if (!seen.has(k)) { seen.set(k, n); q.push(n); } } }
const ok = new Set(), w = [...seen].filter(([, s]) => s.at === 'ziel').map(([k]) => k);
while (w.length) { const k = w.pop(); if (ok.has(k)) continue; ok.add(k); w.push(...(rev.get(k) ?? [])); }
const stuck = [...seen.values()].filter(s => !ok.has(key(s)));
const ends = [...seen.values()].filter(s => s.at === 'ziel').map(s => [...s.on].sort().join('+'));
console.log(`${seen.size} Spielstände, ${stuck.length} Sackgassen. Ziel erreicht mit: ${[...new Set(ends)].join(', ')}`);
for (const s of stuck.slice(0, 5)) console.log('FEST', key(s));
process.exit(stuck.length || !ok.size ? 1 : 0);
