// How the lakeside's world.json is laid out: node website/examples/lakeside/make.mjs
import { writeFileSync } from 'node:fs';
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, r1 = (v) => Math.round(v * 10) / 10;
const lake = Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2, r = 30 + 6 * Math.sin(a * 2 + 1) + 4 * Math.cos(a * 3); return [r1(Math.cos(a) * r * 1.35), r1(8 + Math.sin(a) * r)]; });
const plants = [], put = (x, y, tree) => plants.push({ id: `pl${plants.length}`, x: r1(x), y: r1(y), sp: 0, tree, k: 14 + Math.round(rnd() * 8) });
const KINDS = ['neem', 'mango', 'raintree', 'flamboyant'];
for (let i = 0; i < 90; i++) { const a = Math.PI * (-0.12 + 1.24 * (i / 90)) + rnd() * 0.05, r = 44 + rnd() * rnd() * 60; put(Math.cos(a) * r * 1.3, 6 + Math.sin(a) * r, KINDS[Math.floor(rnd() * 4)]); }
for (let x = -130; x <= 130; x += 21) put(x + rnd() * 5, -66 - rnd() * 3, KINDS[Math.floor(rnd() * 3)]);
for (const [x, y, t] of [[-40, -27, 'flamboyant'], [-52, -24, 'neem'], [46, -25, 'raintree'], [56, -31, 'mango'], [-64, -33, 'mango'], [28, -38, 'flamboyant'], [-7, -38.5, 'neem']]) put(x, y, t);
const n = {}, thing = (asset, name, x, y, turn = 0) => ({ id: `${asset}-${(n[asset] = (n[asset] ?? 0) + 1)}`, name, asset: `proc/${asset}`, x, y, dz: 0, turn, scale: [1, 1, 1] });
const assets = [
  thing('picnic-table', 'Picnic table', -14, -33, 12), thing('picnic-table', 'Picnic table', 5, -35, -8), thing('parasol', 'Parasol', -14, -33), thing('parasol', 'Parasol', 5, -35),
  thing('bench', 'Bench', -26, -29, 15), thing('bench', 'Bench', 22, -31, -10), thing('deckchair', 'Deckchair', -3, -28.5, 180), thing('deckchair', 'Deckchair', -0.8, -28.3, 172),
  thing('shed', 'Boat shed', 34, -35, -18), thing('signpost', 'Signpost', 14, -37), thing('boulder', 'Boulder', -33, -21), thing('rock', 'Rock', -30.5, -22.4, 40),
  thing('reeds', 'Reeds', 30, -21), thing('reeds', 'Reeds', 33, -19, 50), thing('reeds', 'Reeds', -37, -16, 90), ...[-44, -22, 0, 22, 44].map((x) => thing('lamp', 'Lamp', x, -40.5)),
];
const put2 = (f, v) => writeFileSync(new URL(f, import.meta.url), `${JSON.stringify(v, null, 1)}\n`);
put2('world.json', {
  v: 1, settings: { sky: { time: 0.71 }, floor: { colour: '#55703f', lines: false }, traffic: { perKm: 22 } }, blocks: { '32,32': { plants: { added: plants } } }, landmarks: {},
  water: [{ id: 'water_1', name: 'Lake', shape: 'lake', level: -0.25, own: { depth: 3, slope: 0.4, colour: '#1f4a4c', clear: 2.5, waves: 0.5, bed: '#6f6350' }, pts: lake }],
  cars: [{ id: 'c1', kind: 'saloon', x: -60, y: -41.5, rot: 90, colour: '#8a1c1c' }, { id: 'c2', kind: 'suv', x: 11, y: -45.2, rot: 90, colour: '#e8e8e4' }],
  paths: { added: [{ id: 'r1', lf: 1, lb: 1, cls: 10, hw: 3.2, swl: 0, swr: 0, noWalkL: true, noWalkR: true, pts: [[-200, -62], [-120, -50], [-40, -47], [40, -47], [120, -50], [200, -62]], sides: { l: { on: { curb: true, footway: true }, footway: { w: 2 } }, r: { on: { curb: true }, footway: { w: 2 } } }, lines: { centre: 'dashed', edges: true } }] },
  assets,
});
put2('clay.project.json', { clay: 1, name: 'Lakeside', engine: '0.1', block: 500, grid: [65, 65], packs: { sky: {}, water: {}, plants: {}, cars: {} }, targets: { web: {} } });
