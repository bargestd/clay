// How the crossing's world.json is laid out: node website/examples/crossing/make.mjs
import { writeFileSync } from 'node:fs';
const n = {}, thing = (asset, name, x, y, turn = 0, more = {}) => ({ id: `${asset}-${(n[asset] = (n[asset] ?? 0) + 1)}`, name, asset: `proc/${asset}`, x, y, dz: 0, turn, scale: [1, 1, 1], ...more });
const walk = { on: { curb: true, footway: true }, footway: { w: 2.5 } }, road = (id, lanes, hw, pts) => ({ id, lf: lanes, lb: lanes, cls: 10, hw, swl: 0, swr: 0, noWalkL: true, noWalkR: true, pts, sides: { l: walk, r: walk }, lines: { centre: 'dashed', edges: true } });
// (the library's Street Lamp is a lamp to look at; the light it gives is a light of its own, under its head)
const lights = [], assets = [], lamp = (x, y) => { lights.push({ id: `l${lights.length + 1}`, kind: 'street', name: 'Street light', at_m: [x, y, 3.3], shadow: false }); return thing('lamp', 'Lamp', x, y); };
for (const d of [-90, -65, -40, 40, 65, 90]) assets.push(lamp(d, 11), lamp(d, -11), lamp(9, d), lamp(-9, d));
for (const [x, y, t] of [[26, 24, 0], [50, 26, 0], [-27, 25, 90], [-52, 27, 0], [28, -26, 0], [-30, -27, 90], [-56, -25, 0], [54, -28, 90]]) assets.push(thing('shed', 'Shop', x, y, t, { scale: [2, 2, 2] }));
assets.push(thing('bench', 'Bench', 20, 12.5, 180), thing('bench', 'Bench', -22, -12.5), thing('signpost', 'Signpost', 11, 12));
const put = (f, v) => writeFileSync(new URL(f, import.meta.url), `${JSON.stringify(v, null, 1)}\n`);
put('world.json', { v: 1, settings: { sky: { time: 0.722 }, floor: { colour: '#69705c', lines: false }, traffic: { perKm: 30 } }, blocks: {}, landmarks: {},
  cars: [{ id: 'c1', kind: 'pickup', x: 34, y: 14.5, rot: 90, colour: '#2f4f6a' }, { id: 'c2', kind: 'hatchback', x: -36, y: -15, rot: 90, colour: '#b9772c' }],
  paths: { added: [road('r1', 2, 6.4, [[-230, -6], [-120, 0], [120, 0], [230, 8]]), road('r2', 1, 3.2, [[4, -230], [0, -120], [0, 120], [-6, 230]])] }, assets, lights: { version: 1, lights, models: {} }, hooks: { game: { on: [{ file: 'lamps.js', name: 'lamps' }] } } });
put('clay.project.json', { clay: 1, name: 'Crossing', engine: '0.1', block: 500, grid: [65, 65], packs: { sky: {}, cars: {} }, targets: { web: {} } });
