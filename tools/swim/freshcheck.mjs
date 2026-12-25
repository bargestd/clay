// The plain sheet's level at a place (Low, Medium: the view from inside a lake, the fish on a line), as the place worker answers it: the Rust
// lookup (wasm/accra-ground lakes.rs) against the outlines themselves worked out here the plain way, over every body of the city's waters.
//   node tools/swim/freshcheck.mjs [x,y ...]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as k from '../../src/wasm/ground/accra_ground.js';
const ROOT = new URL('../..', import.meta.url).pathname;
k.initSync({ module: readFileSync(join(ROOT, 'src/wasm/ground/accra_ground_bg.wasm')) });
const bodies = JSON.parse(readFileSync(join(ROOT, 'public/data/v1/water.json'), 'utf8')).bodies.map((b) => ({ ring: b.ring, level: b.level - 0.3 }));
const rows = Float64Array.from(bodies.flatMap((r) => [r.level, r.ring.length, ...r.ring.flat()])), lakes = new k.Lakes(rows);
const area = (r) => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const has = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
for (const b of bodies) b.size = area(b.ring);
const truth = (x, y) => { let l = NaN, s = Infinity; for (const b of bodies) if (b.size < s && has(b.ring, x, y)) { l = b.level; s = b.size; } return l; };
let n = 0, wet = 0, bad = 0, seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, asked = [];
for (const b of bodies) {
  const xs = b.ring.map((p) => p[0]), ys = b.ring.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  for (let i = 0; i < 60; i++) asked.push([x0 - 5 + rnd() * (x1 - x0 + 10), y0 - 5 + rnd() * (y1 - y0 + 10)]);
}
for (const [x, y] of asked) { const a = lakes.level(x, y), t = truth(x, y); n++; if (t === t) wet++; if (!Object.is(a, t)) { if (bad++ < 5) console.log('differs at', x, y, a, t); } }
const time = (f) => { let best = 1e9; for (let r = 0; r < 7; r++) { const t0 = performance.now(); let s = 0; for (const [x, y] of asked) s += f(x, y) || 0; best = Math.min(best, (performance.now() - t0) / asked.length * 1000); } return best.toFixed(2); };
const t0 = performance.now(); new k.Lakes(rows).free(); const made = performance.now() - t0;
console.log(`${bodies.length} waters, ${rows.length} numbers (${(rows.byteLength / 1024).toFixed(0)} KB) read in ${made.toFixed(2)} ms; ${n} places, ${wet} of them wet, ${bad} differ; a question ${time((x, y) => lakes.level(x, y))} us in Rust, ${time(truth)} in TypeScript's way`);
for (const a of process.argv.slice(2)) { const [x, y] = a.split(',').map(Number); console.log(a, lakes.level(x, y)); }
process.exit(bad ? 1 : 0);
