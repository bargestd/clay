// The trains' timetable in Rust (wasm/accra-ground timetable.rs) against the TypeScript it replaced: the city's own routes and
// crossings, random times over a week, every place and every shut flag compared exactly; then both timed.
//   node tools/rail/timecheck.mjs <the old timetable.ts> [public/data/v1]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import init, * as G from '../../src/wasm/ground/accra_ground.js';
await init({ module_or_path: readFileSync(new URL('../../src/wasm/ground/accra_ground_bg.wasm', import.meta.url)) });
const O = await import(resolve(process.argv[2])), D = process.argv[3] ?? 'public/data/v1', json = (f) => JSON.parse(readFileSync(`${D}/rail/${f}.json`, 'utf8')), f = json('routes'), xs = json('crossings').crossings;
const old = O.shuttles(f), now = new G.Timetable(f.step, Float64Array.from(f.routes.flatMap((r) => [r.gauge, r.n, 0, r.stations.length, ...r.stations.map(([, s]) => s)])));
// (each crossing's own route and place where the file has them, and a hundred more anywhere)
const n = xs.length + 100, R = Math.random, route = new Int16Array(n), rs = new Float64Array(n), half = new Float32Array(n), warn = new Float32Array(n); let own = 0;
for (let i = 0; i < n; i++) { const x = xs[i], has = x && Array.isArray(x.route); own += has ? 1 : 0; route[i] = has ? x.route[0] : ((R() * (old.length + 1)) | 0) - 1; rs[i] = has ? x.route[1] : R() * (old[Math.max(0, route[i])]?.length ?? 1); half[i] = 3 + 12 * R(); warn[i] = 45 + 15 * R(); }
now.watch(route, rs, half, warn); const shut = new Uint8Array(n); let places = 0, flags = 0, on = 0;
for (let k = 0; k < 40000; k++) {
  const t = k % 2 ? 6e5 * R() - 1e3 : k * 0.25;
  for (let i = 0; i < old.length; i++) { const a = O.placeAt(old[i], t), b = now.place(i, t), l = old[i].legs[O.legAt(old[i], O.phase(old[i], t))], j = old[i].legs.indexOf(l), w = l.run ? Math.sign(l.s1 - l.s0) : Math.sign(old[i].legs[(j + 1) % old[i].legs.length].s1 - a || 1); if (a !== b || w !== now.way(i, t)) throw new Error(`train ${i} at ${t}: ${a} ${w} was, ${b} ${now.way(i, t)} is`); places++; }
  if (O.shutAt(old, route, rs, half, warn, t, shut) !== now.step(t)) throw new Error(`changed at ${t}`); const g = now.flags(); for (let i = 0; i < n; i++) { if (g[i] !== shut[i]) throw new Error(`crossing ${i} at ${t}: ${shut[i]} was, ${g[i]} is`); flags++; on += g[i] ? 1 : 0; }
}
console.log(`the same: ${places.toLocaleString()} places and ways, ${flags.toLocaleString()} flags (${on.toLocaleString()} of them shut; ${own} crossings by the file)`);
const time = (g) => { const t = performance.now(); for (let k = 0; k < 40000; k++) g(k * 7.3); return (performance.now() - t) / 40; }, t = [[], []]; for (let k = 0; k < 7; k++) { t[0].push(time((x) => O.shutAt(old, route, rs, half, warn, x, shut))); t[1].push(time((x) => now.step(x) && now.flags())); }
console.log(`${n} crossings' flags: ${t.map((a) => a.sort((x, y) => x - y)[3].toFixed(2)).join(' -> ')} us`);
