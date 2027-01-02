// How Collect's world.json is laid out: node website/examples/collect/make.mjs
import { writeFileSync } from 'node:fs';
const n = {}, thing = (asset, name, x, y, turn = 0, more = {}) => ({ id: `${asset}-${(n[asset] = (n[asset] ?? 0) + 1)}`, name, asset: `proc/${asset}`, x, y, dz: 0, turn, scale: [1, 1, 1], ...more });
const crate = (x, y, points) => thing('crate', 'Crate', x, y, 20, { scale: [1.3, 1.3, 1.3], scripts: [{ file: 'collect.js', props: { points } }] });
const assets = [
  crate(0, 12, 1), crate(-17, 24, 1), crate(19, 30, 2), crate(-4, 44, 1), crate(27, 7, 2), crate(-29, 3, 3),
  thing('shed', 'Shed', -24, 30, 30), thing('shed', 'Shed', 25, 38, -40), thing('watertower', 'Water tower', 5, 58), thing('signpost', 'Signpost', 3, 2),
  thing('bench', 'Bench', -8, 18, 90), thing('picnic-table', 'Picnic table', 9, 22, 15), thing('parasol', 'Parasol', 9, 22),
  thing('boulder', 'Boulder', -33, 10), thing('boulder', 'Boulder', 34, 20, 70), thing('rock', 'Rock', -35, 6, 30), thing('rock', 'Rock', 32, 12, 200),
  ...[[-12, 2], [12, 2], [-12, 40], [14, 46]].map(([x, y]) => thing('lamp', 'Lamp', x, y)),
];
const put = (f, v) => writeFileSync(new URL(f, import.meta.url), `${JSON.stringify(v, null, 1)}\n`);
put('world.json', { v: 1, settings: { floor: { colour: '#6b7f4e', lines: false } }, blocks: {}, landmarks: {}, assets,
  triggers: [{ id: 'trigger_1', name: 'Behind the shed', ring: [[-36, -4], [-20, -4], [-20, 14], [-36, 14]], who: { player: true, people: false, vehicles: false }, low: -2, high: 30 }],
  hooks: { game: { on: [{ file: 'rules.js', name: 'rules' }] }, trigger_1: { name: 'Behind the shed', kind: 'area', at: [-36, -4], on: [{ file: 'garden.js', name: 'garden' }] } } });
put('clay.project.json', { clay: 1, name: 'Collect', engine: '0.1', block: 500, grid: [65, 65], packs: {}, targets: { web: {} } });
