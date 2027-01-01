// The plot of his house in the city, as the editor keeps it (public/edits/world.json): the block that stood there, its walls and its gate taken away, the land eased down
// so that the sea is seen from the terrace, a paved way to the head of the dock's stairs, the drive, the lawn, the plants, the lamps along the way, his boat and his jet ski.
// All of it is the editor's own kind of thing, to be moved and changed there by hand. Written again it takes its own records (ids `hero-…`) out first and leaves every other alone.
//   node tools/home/plot.mjs <world.json in> <out>      no file is changed but <out>
//   node tools/home/plot.mjs --save                     into public/edits/world.json itself, only onto the version just read (tools/guard.mjs)
//   node tools/home/plot.mjs --heights=<json>           the land as it is without any of this (129 x 129 m), kept beside this file
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeOnto } from '../guard.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '../..'), LAND = join(HERE, 'plot-land.bin');
const BLOCK = '51,7', WEST = 5500, SOUTH = -6500, N = 129, CELL = 500 / 128;
// (src/home/place.ts)
const AT = [5759, -6306], A = 20 * Math.PI / 180, C = Math.cos(A), SN = Math.sin(A);
const city = (x, y) => [AT[0] + x * C - y * SN, AT[1] + x * SN + y * C], own = (e, n) => { const a = e - AT[0], b = n - AT[1]; return [a * C + b * SN, -a * SN + b * C]; };
const r2 = (v) => Math.round(v * 100) / 100, pt = ([x, y]) => city(x, y).map(r2), ring = (l) => l.map(pt);
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;

/** the land as it should lie at the house's own (x, y), where it lies at `was` now */
const PAD = 5, HEAD = 4.1;
function land(x, y, was) {
  // (from the lawn's edge down to the stairs' head, then the bluff as it is; never raised)
  const to = y > -26 ? PAD : y > -117 ? mix(PAD, HEAD, (-26 - y) / 91) : y > -121.5 ? HEAD : y > -126 ? mix(HEAD, 1.4, (-121.5 - y) / 4.5) : 99;
  const d = ease(-44, -62, y), inner = mix(15, 24, d), outer = mix(27, 50, d), w = (1 - ease(inner, outer, Math.abs(x))) * ease(-18, -27, y);
  let h = mix(was, Math.min(was, to), w);
  // (level round the house)
  const o = Math.hypot(Math.max(0, -16 - x, x - 24), Math.max(0, -25 - y, y - 15)); h = mix(h, PAD, 1 - ease(0.5, 6.5, o)); return h;
}
const was = () => { const b = readFileSync(LAND); return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
function sculpt() {
  const h = was(), q = new Int16Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, [x, y] = own(WEST + i * CELL, SOUTH + j * CELL), m = h[k] / 100; q[k] = Math.round((land(x, y, m) - m) * 100); }
  return { id: 'hero-house:ground', name: "The hero's house: the land eased down to the sea", tool: 'sculpt.flatten', visible: true, tiles: { [BLOCK]: Buffer.from(q.buffer).toString('base64') } };
}
/** how high the ground is there, as eased */
function up(x, y) { const h = was(), [e, n] = city(x, y), i = (e - WEST) / CELL, j = (n - SOUTH) / CELL, a = Math.floor(i), b = Math.floor(j), g = (p, o) => { const [u, v] = own(WEST + p * CELL, SOUTH + o * CELL); return land(u, v, h[o * N + p] / 100); }; return mix(mix(g(a, b), g(a + 1, b), i - a), mix(g(a, b + 1), g(a + 1, b + 1), i - a), j - b); }

/** the middle of the way to the sea: straight off the terrace and onto the stairs, a little to one side and the other between */
const way = (y) => { const t = Math.min(1, Math.max(0, (-10 - y) / 107.5)); return -0.5 + 2.6 * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t); };
const Y = Array.from({ length: 37 }, (_, i) => mix(-10.1, -117.6, i / 36));
const paths = () => [
  { id: 'hero-path', rings: [ring([...Y.map((y) => [way(y) - 0.95, y]), ...[...Y].reverse().map((y) => [way(y) + 0.95, y])])], mat: 5, pave: { pattern: 2, scheme: 9, tone: 0, angle: 20 }, name: 'The way down to the dock' },
  { id: 'hero-drive', rings: [ring([[11.3, -1.25], [24, -1.25], [30, -1.4], [33.2, -2.6], [34, 1.2], [33.8, 4.6], [30.5, 4.4], [26, 6], [23.5, 9], [20.5, 11], [11.3, 11]])], mat: 5, pave: { pattern: 0, scheme: 0, tone: 0, angle: 20 }, name: 'The drive' },
  // (what the house and the stairs' head stand on: no grass comes up through a floor)
  { id: 'hero-slab', rings: [ring([[-10.6, -10.3], [8.6, -10.3], [8.6, -5.8], [11.2, -1.2], [11.2, 3.4], [8.4, 6], [-10.6, 6]])], mat: 8, name: 'What the house stands on' },
  { id: 'hero-landing', rings: [ring([[-1.75, -121.3], [0.75, -121.3], [0.75, -117.5], [-1.75, -117.5]])], mat: 4, name: 'What the stairs start from' },
];
const turf = (over) => ({ density: 2600, reach: 350, cover: 5, height: 0.14, bumpiness: 0.2, young: { on: true, density: 890 }, kinds: [0.4, 0.35, 0.1, 0.2, 0.35, 0.1, 0], plants: { on: true, density: 0.06, flowers: true, mix: [1.15, 0.7, 0.6, 0.7, 0.6, 0.75, 0.4] }, wind: 1, season: null,
  wither: { amount: 0, wilt: 0, patchy: 0.7, size: 8 }, mow: { on: false, height: 0.03, pattern: 0, width: 5.5, way: 0, strength: 0.6 }, grows: { grass: 1, sparse: 0.4, forest: 0.3, wetland: 0 }, ...over });
// (round the house, not through it: in along the drive's two sides)
const LAWN = [[11.3, -1.25], [11.3, -5.6], [8, -10.4], [-10.2, -10.4], [-10.2, 6.4], [11.3, 6.4], [11.3, 11], [20.5, 11], [23.5, 9], [26, 6], [30.5, 4.4], [32, 5], [31.5, 13.2], [-16.6, 20.3], [-26.6, 6], [-27, -12], [-22, -27], [-14, -31.5], [-7, -35], [1, -33.4], [9, -36.5], [17, -32.6], [25, -24], [31, -9], [31, -1.5], [24, -1.25]];
const SHORE = [[-22, -27.6], [-14, -32], [-7, -35.5], [1, -33.9], [9, -37], [17, -33.1], [25, -25], [27, -40], [25, -58], [27, -76], [24, -95], [25, -112], [12, -118], [-12, -118.4], [-24, -112], [-26, -95], [-24, -76], [-26, -60], [-25, -42]];
const lawns = () => [
  { id: 'hero-lawn', name: "The hero's lawn", kind: 1, ring: ring(LAWN), orig: [], rec: turf({}), fullness: 0.95 },
  { id: 'hero-shore-grass', name: 'Thin grass down to the bluff', kind: 1, ring: ring(SHORE), orig: [], rec: turf({ height: 0.28, bumpiness: 0.7 }), fullness: 0.42 },
];

// (what stood in the drive, on the way, on the stairs, and before the sea as seen from the terrace)
const GONE = ['2313,1694', '2211,1226', '2151,1294', '2273,1301', '2291,1371', '2074,1340', '2151,1182', '2429,724', '2512,480'];
const ARECA = 22, BOUGAINVILLEA = 5, HIBISCUS = 4, IXORA = 7, OLEANDER = 17;
function plants() {
  const out = [], put = (x, y, sp, k, more = {}) => { const [e, n] = pt([x, y]); out.push({ id: `hero-plant-${out.length + 1}`, x: e, y: n, sp, k, w: 4, h: 1, tone: out.length % 8, ...more }); };
  // a hedge of what flowers and what is tall, before the houses on the west and on the north
  const LOOK = [ARECA, BOUGAINVILLEA, ARECA, HIBISCUS, OLEANDER, ARECA, IXORA]; let i = 0;
  const along = (a, b, step) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / step); for (let s = 0; s <= n; s++, i++) { const kind = LOOK[i % LOOK.length], off = ((i * 37) % 10) / 10 - 0.45; put(mix(a[0], b[0], s / n) + off * 0.6, mix(a[1], b[1], s / n) + off * 0.5, 5, kind === ARECA ? 9 + (i % 3) : 7 + (i % 3), { kind }); } };
  along([-25.4, -28], [-25.6, 5], 1.7); along([-15.6, 18.4], [31, 11.9], 1.7);
  // palms, either side of the way and of the house, none before the door to the sea
  for (const [x, y, k] of [[-13.5, -24.5, 19], [14.5, -26, 20], [9.5, -47, 18], [-8.5, -62, 19], [11, -73, 20], [-7.5, -99, 18], [8.5, -106, 19], [-20, 11, 20], [27.5, -6.5, 19]]) put(x, y, 6, k, { h: 1 });
  return out;
}
const lamps = () => Array.from({ length: 9 }, (_, i) => { const y = -31 - i * 10.6, x = way(y) + (i % 2 ? 1.35 : -1.35), [e, n] = pt([x, y]), g = up(x, y); return { id: `hero-way-${i + 1}`, kind: 'pier_globe', name: `Lamp on the way, ${i + 1}`, at_m: [e, n, r2(g + 0.95)], lumens: 420, kelvin: 2900, reach_m: 8, mount: 'pole', mount_m: 0.8, shadow: false }; });
function craft() {
  // (wasm/accra-home make/dock.rs `Dock::boats`: where they lie by the dock's two landings, in the house's own places)
  const { dockBoats, dock } = JSON.parse(readFileSync(join(ROOT, 'src/home/house.json'), 'utf8')), from = [dock.side, -dock.out], what = [['hero-boat', 'accra/fishing-boat', 'His boat'], ['hero-jetski', 'accra/jetski#0', 'His jet ski']];
  return what.map(([id, asset, name], i) => { const [x, y, t] = dockBoats[i], [e, n] = pt([from[0] + x, from[1] + y]); return { id, asset, x: e, y: n, dz: 0, turn: Math.round((t + A) * 1e4) / 1e4, scale: [1, 1, 1], name }; });
}

/** `j` (a world.json as read) with all of it in */
export function plotInto(j) {
  const mine = (o) => typeof o.id === 'string' && o.id.startsWith('hero-'), others = (l) => (l ?? []).filter((o) => !mine(o)), b = (j.blocks[BLOCK] ??= {});
  const hide = (group, ids) => { const g = (b[group] ??= {}), e = (g.edits ??= {}); for (const id of ids) e[id] = { ...e[id], hidden: true }; };
  hide('walls', ['196', '197']); hide('gates', ['61']); (b.buildings ??= {}).w879750057 = { hidden: true };
  const s = (b.surfaces ??= {}); s.added = [...others(s.added), ...paths()];
  const p = (b.plants ??= {}); p.removed = [...new Set([...(p.removed ?? []), ...GONE])]; p.added = [...others(p.added), ...plants()];
  (j.sculpt ??= { layers: [] }).layers = [...others(j.sculpt.layers), sculpt()];
  j.grassPatches = [...others(j.grassPatches), ...lawns()]; j.assets = [...others(j.assets), ...craft()];
  const l = (j.lights ??= { version: 1, lights: [], models: {} }); l.lights = [...others(l.lights), ...lamps()];
  return j;
}
const arg = process.argv.slice(2), heights = arg.find((a) => a.startsWith('--heights='));
if (heights) { const h = JSON.parse(readFileSync(heights.slice(10), 'utf8')); if (h.length !== N * N) throw new Error(`${h.length} heights, not ${N * N}`); writeFileSync(LAND, Buffer.from(Int16Array.from(h, (v) => Math.round(v * 100)).buffer)); }
else if (arg.length) {
  const save = arg[0] === '--save', from = save ? join(ROOT, 'public/edits/world.json') : arg[0], text = readFileSync(from, 'utf8'), next = JSON.stringify(plotInto(JSON.parse(text)), null, 1) + (/\n$/.test(text) ? '\n' : '');
  if (save) { if (!(await writeOnto(from, createHash('sha256').update(text).digest('hex'), next))) { console.error('world.json has changed since it was read: run it again'); process.exit(1); } } else writeFileSync(arg[1], next);
  console.log(`${save ? 'world.json' : arg[1]}: ${(next.length / 1e6).toFixed(2)} MB, was ${(text.length / 1e6).toFixed(2)}`);
}
