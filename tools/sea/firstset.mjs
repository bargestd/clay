// The first set of the sea's own things (docs/research/sea-shore/06-editable.md, "Character"; Kobina, 22 Dec 2026: "a real beach
// bed but with style that makes the game come alive"): Labadi, Laboma, the west in Kokrobite's manner, Jamestown, Tema and
// Korle's mouth, and the boats under way off Labadi (23 Dec 2026), as rows of the editor's, laid along the game's own waterline
// (the coast field) and written to src/playground/surfFirst.json, which playground/surf.html starts with while world.json has
// none of its own. Design, not survey: no bed survey of these beaches was found.
//   node tools/sea/firstset.mjs
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { terrainOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { terrain: T } = await terrainOf(vite, ROOT);
const { coastDistance } = await vite.ssrLoadModule('/src/render/gpuocean/coastField.ts');
const { SEA_KIND, seaObj, waveStyle } = await vite.ssrLoadModule('/src/sea/objects.ts');
/** m off the shore, more than 0 at sea; NaN past where the field ends, 60 to 95 m off */
const out = (x, y) => -coastDistance(T.coast, x, -y);
/** m off the shore of any place at sea: past the field, straight in to it by the shortest way and on from there. (23 Dec 2026: what is
 *  printed below asked the field itself, so a rip that runs out past it was listed as NaN off the shore, with nothing wrong in it) */
function far(x, y) {
  let d = out(x, y);
  if (d === d) return d;
  d = Infinity;
  for (let a = 0; a < 2 * Math.PI; a += Math.PI / 60) for (let r = 1; r < Math.min(d, 800); r++) { const v = out(x + r * Math.cos(a), y + r * Math.sin(a)); if (v === v) { d = Math.min(d, r + v); break; } }
  return d;
}
const r1 = (v) => Math.round(v * 10) / 10;
/** the place `d` m off the waterline out from (x, y), by the way out there; past 45 m straight on from there (the field ends) */
function off(x, y, d) {
  const to = Math.min(d, 45);
  let gx = 0, gy = 0;
  for (let n = 0; n < 200; n++) {
    const e = 6;
    gx = out(x + e, y) - out(x - e, y); gy = out(x, y + e) - out(x, y - e);
    const l = Math.hypot(gx, gy) || 1, s = to - out(x, y);
    gx /= l; gy /= l;
    if (Math.abs(s) < 0.15) break;
    const k = Math.max(-12, Math.min(12, s * 0.7));
    x += gx * k; y += gy * k;
  }
  if (!(Math.abs(out(x, y) - to) < 2)) throw new Error(`no place ${d} m off the shore by ${x}, ${y}`);
  return [r1(x + gx * (d - to)), r1(y + gy * (d - to))];
}
/** the waterline between two of its places, a node every `step` m or so, `d` m off it (a number, or by the share along) */
function along([ax, ay], [bx, by], step, d) {
  const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / step)), p = [];
  for (let i = 0; i <= n; i++) { const t = i / n; p.push(off(ax + (bx - ax) * t, ay + (by - ay) * t, typeof d === 'function' ? d(t) : d)); }
  return p;
}
/** an outline round a stretch of shore from `lo` to `hi` m off it (less than 0: up the sand) */
const strip = (a, b, step, lo, hi) => [...along(a, b, step, lo), ...along(a, b, step, hi).reverse()];
const all = { surf: [], seabars: [], seabeds: [], rockShelves: [], rips: [], boatRuns: [], harbourWater: [], waterLooks: [], waveStyles: [] };
let id = 0;
const add = (kind, name, pts, set = {}, more = {}) => { const d = SEA_KIND.get(kind); all[d.key].push(seaObj(d, { id: `sea-${kind}-${++id}`, name, pts, set, ...more })); };
const style = (key, name, set) => { all.waveStyles.push(waveStyle({ id: key, name, set })); return { style: key }; };

const calm = { height: 0.8, sets: 1.2 };
const rollers = style('ws-rollers', 'Long clean rollers', { ...calm, period: 13, every: 14, long: 5, breaks: 0.35, foam: 0.9 });
const soft = style('ws-soft', 'Soft, wide wash', { height: 0.6, sets: 0.95, period: 11, every: 12, long: 4, breaks: -0.25, foam: 1.1, run: 1.25 });
const west = style('ws-west', 'Slow western swell', { height: 0.85, sets: 1.2, period: 15, every: 18, long: 6, breaks: 0.1, angle: 8, foam: 1 });
const wall = style('ws-wall', 'Against rock and walls', { height: 0.75, sets: 1.2, period: 12, breaks: 0.5, foam: 1.3, run: 0.7 });

// ---- Labadi: one bar with two gaps where rips run out, a steep face, cusps
const L0 = [8480, -5460], L1 = [9330, -5205], M0 = [9430, -5178], M1 = [10040, -5055];
add('surf', 'Labadi', along(L0, L1, 90, 20), {}, rollers);
add('seabed', 'Labadi', strip([8500, -5455], [9310, -5212], 100, -4, 78), { step: 0.5, face: 0.2, terrace: 0.95, wide: 9, cusps: 1.4, every: 27 });
{
  // (the gaps by the two rips: the bar's line is broken over them)
  const bar = along([8520, -5450], [9310, -5212], 45, (t) => 46 + 3 * Math.sin(t * 9)), n = bar.length, g = [Math.round(n * 0.3), Math.round(n * 0.72)];
  add('seabar', 'Labadi', bar, { top: 1.9, high: 0.75, wide: 26 }, { gaps: g });
  g.forEach((k, i) => {
    const x = (bar[k][0] + bar[k + 1][0]) / 2, y = (bar[k][1] + bar[k + 1][1]) / 2;
    add('rip', `Labadi ${i ? 'east' : 'west'}`, [off(x - 6, y, 9), off(x, y, 46), off(x + 5, y, 72), off(x + 14, y, 98)], { width: i ? 15 : 19, strong: i ? 0.85 : 1 });
  });
}
// ---- Laboma: the same bar running on, smaller waves, more wash
add('surf', 'Laboma', along(M0, M1, 90, 20), {}, soft);
add('seabar', 'Laboma', along([9440, -5176], [10020, -5058], 60, (t) => 45 + 2 * Math.cos(t * 7)), { top: 1.9, high: 0.6, wide: 26 });
add('seabed', 'Laboma', strip([9440, -5176], [10020, -5058], 100, -4, 78), { step: 0.5, face: 0.14, terrace: 0.95, wide: 9, cusps: 0.6, every: 33 });
// ---- the west, in Kokrobite's manner (Kokrobite itself is past the end of the game's coast): wider spacing, a deeper bar
const W0 = [-3300, -9620], W1 = [-1500, -9180];
const shoreAt = (x) => { for (let y = -9990; y < -8300; y += 3) if (out(x, y) <= 0) return y; throw new Error(`no shore at ${x}`); };
W0[1] = shoreAt(W0[0]); W1[1] = shoreAt(W1[0]);
add('surf', 'Glefe and Chorkor', along(W0, W1, 180, 20), {}, west);
add('seabar', 'Glefe and Chorkor', along([-3200, shoreAt(-3200)], [-1600, shoreAt(-1600)], 90, (t) => 52 + 8 * Math.sin(t * 11)), { top: 1.9, high: 0.5, wide: 30 }, { gaps: [7] });
// ---- Jamestown: a rock shelf by the breakwater, pools at low tide, little beach
add('surf', 'Jamestown', along([860, -8628], [1275, -8542], 70, 22), {}, wall);
{
  const foot = along([985, -8590], [1215, -8546], 26, -3.5), edge = along([990, -8592], [1222, -8546], 19, (t) => 15 + 6 * Math.sin(t * 13) + 4 * Math.sin(t * 31 + 1)).reverse();
  add('rockshelf', 'Jamestown', [...foot, ...edge], { top: 0.2, rough: 0.5, cracks: 0.7, pools: 0.6 });
}
// ---- Tema: the harbour's own depth, no surf inside its walls
add('harbour', 'Tema harbour', [[25120, 1500], [25460, 1300], [25800, 1470], [26090, 1650], [26440, 1830], [26380, 2180], [26330, 2400], [26180, 2640], [26180, 2960], [26060, 3110], [25600, 2850], [25380, 2320], [24880, 1700]], { depth: 11, side: 6, join: 8 });
add('surf', 'Tema, along the outer wall', along([24620, 1590], [25080, 1465], 90, 20), {}, wall);
// ---- Korle's mouth: dark water out of the lagoon, into turquoise
add('waterlook', "Korle's mouth", [[-60, -8740], [70, -8745], [100, -8835], [150, -8905], [120, -8985], [30, -9030], [-90, -9010], [-170, -8940], [-130, -8850]], { cloud: 0.75, foam: 0.7, calm: 0.35, light: 0, join: 70 }, { colour: '#1f2a1c' });
// ---- boats under way off Labadi: two canoes along the shore, out and back, well outside the bar; and two jet skis round the boats that
// lie there (src/playground/surf.ts BOATS): in past them 50 m off, outside the bar's top where the waves break (46 m off), and out again
// short of the canoes' way back. A ring, its ends close together; its one tight bend is between them, at the east end
add('boatrun', 'Labadi canoes', [[8878, -5488], [8960, -5477], [9052, -5444], [9196, -5406]], { craft: 0, speed: 6, boats: 2, room: 16 });
add('boatrun', 'Labadi jet skis', [[9059, -5359], [9022, -5364], [8957, -5393], [8955, -5417], [8979, -5435], [9045, -5402], [9072, -5371]], { craft: 1, speed: 12, boats: 2 });

// (JSON writes what is no number as null, and such a row would be drawn wrong, or not at all, without a word)
const whole = (v) => (typeof v === 'number' ? Number.isFinite(v) : v !== null && (typeof v !== 'object' || Object.values(v).every(whole)));
for (const [k, l] of Object.entries(all)) for (const r of l) if (!whole(r)) throw new Error(`${k}, ${r.name}: something in it is not a number: ${JSON.stringify(r)}`);
const file = join(ROOT, 'src/playground/surfFirst.json');
writeFileSync(file, `${JSON.stringify(Object.fromEntries(Object.entries(all).filter(([, v]) => v.length))).replace(/\},\{"id"/g, '},\n{"id"').replace(/(\]|\}),"(\w+)":\[\{"id"/g, '$1,\n"$2":[\n{"id"')}\n`);
console.log(Object.entries(all).map(([k, v]) => `${k} ${v.length}`).join(', '), '->', file);
for (const k of ['seabars', 'rockShelves', 'rips', 'boatRuns']) for (const r of all[k]) console.log(k, r.name, r.pts.map(([x, y]) => far(x, y).toFixed(0)).join(' '), r.gaps ?? '');
await vite.close();
process.exit(0);
