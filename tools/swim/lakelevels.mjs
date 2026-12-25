// How high the inland water is drawn (gpuocean's, High and Ultra: wasm/accra-ground waters.rs InlandMaps) against how high the city's data has it
// (water.json, which the plain sheet and the physics stand at: 0.3 m under their shore's level), over every ground cell that is water inside a body.
//   node tools/swim/lakelevels.mjs [a ground wasm, src/wasm/ground/accra_ground_bg.wasm] [--at=9030,-5173]
import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { terrainOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, rest = process.argv.slice(2), wasm = rest.find((a) => !a.startsWith('--')) ?? join(ROOT, 'src/wasm/ground/accra_ground_bg.wasm');
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { terrain: T, manifest } = await terrainOf(vite, ROOT);
  const { fetchContainer } = await vite.ssrLoadModule('/src/data/container.ts');
  const { container: g } = await fetchContainer('/data/v1/' + (manifest.files?.ground ?? 'ground.bin')), info = g.meta.grids.ground, classes = g.u8('ground').slice(), h = info.shape[0], w = info.shape[1];
  const k = await import(join(ROOT, 'src/wasm/ground/accra_ground.js'));
  k.initSync({ module: readFileSync(wasm) });
  const bodies = JSON.parse(readFileSync(join(ROOT, 'public/data/v1/water.json'), 'utf8')).bodies;
  const D = T.detail, B = D.bounds, res = (B[2] - B[0]) / w, c = T.coast, f = (...a) => Float64Array.of(...a), of = (q) => [q.w, q.h, q.bounds[0], q.bounds[3], q.res];
  const t0 = performance.now();
  const x = new k.InlandMaps(classes, f(w, h, B[0], B[3], res, B[2], B[1]), D.data, f(...of(D)), T.hOffset, T.hStep, c?.rows ?? new Int32Array(0), c?.data ?? new Float32Array(0), c ? f(...of(c)) : f(),
    Float64Array.from((T.water ?? []).flatMap((b) => [b.x, b.y, b.level ?? NaN, b.area_m2, 0])), Float64Array.from(bodies.flatMap((b) => [b.level, b.ring.length, ...b.ring.flat()])), f(), f(0).subarray(0, 0));
  console.log(`${bodies.length} bodies in water.json, ${T.water?.length} of the terrain's; ${x.cells()} cells of water, made in ${(performance.now() - t0).toFixed(0)} ms`);
  const level = x.level(), W = w >> 1, half = (v) => { const s = v & 0x8000 ? -1 : 1, e = (v >> 10) & 31, m = v & 1023; return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * (m / 1024)); };
  const at = rest.find((a) => a.startsWith('--at='))?.slice(5).split(',').map(Number);
  if (at) console.log('there:', half(level[Math.floor((B[3] - at[1]) / res / 2) * W + Math.floor((at[0] - B[0]) / res / 2)]));
  // the ground at a cell's middle (its bed)
  const high = (i, j) => { const px = Math.min(D.w - 1.001, Math.max(0, (B[0] + (i + 0.5) * res - D.bounds[0]) / D.res - 0.5)), py = Math.min(D.h - 1.001, Math.max(0, (D.bounds[3] - (B[3] - (j + 0.5) * res)) / D.res - 0.5)), a = Math.floor(px), c1 = Math.floor(py), u = px - a, v = py - c1, q = (m, n) => D.data[n * D.w + m];
    return T.hOffset + T.hStep * ((q(a, c1) * (1 - u) + q(a + 1, c1) * u) * (1 - v) + (q(a, c1 + 1) * (1 - u) + q(a + 1, c1 + 1) * u) * v); };
  let bad = 0, cellsBad = 0, cells = 0, dry = 0, dryAll = 0; const rows = [];
  // (the smallest water at a place is the one that lies there: the salt works hold two hundred ponds, each with its own level)
  const whose = new Int32Array(w * h), size = (b) => Math.abs(b.ring.reduce((a, p, k) => { const q = b.ring[(k + 1) % b.ring.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0));
  const each = (b, f) => { const xs = b.ring.map((p) => p[0]), ys = b.ring.map((p) => p[1]); for (let j = Math.max(0, Math.floor((B[3] - Math.max(...ys)) / res)); j <= Math.min(h - 1, (B[3] - Math.min(...ys)) / res); j++) { const y = B[3] - (j + 0.5) * res, cut = []; for (let q = 0; q < b.ring.length; q++) { const [p, r] = [b.ring[q], b.ring[(q + 1) % b.ring.length]]; if (p[1] > y !== r[1] > y) cut.push(p[0] + ((y - p[1]) / (r[1] - p[1])) * (r[0] - p[0])); } cut.sort((p, r) => p - r); for (let q = 0; q + 1 < cut.length; q += 2) for (let i = Math.max(0, Math.ceil((cut[q] - B[0]) / res - 0.5)); i <= Math.min(w - 1, (cut[q + 1] - B[0]) / res - 0.5); i++) f(i, j); } };
  bodies.sort((a, b) => size(b) - size(a)).forEach((b, k) => each(b, (i, j) => { whose[j * w + i] = k + 1; }));
  for (const [k, b] of bodies.entries()) {
    let n = 0, off = 0, far = 0, over = 0, sum = 0;
    each(b, (i, j) => {
      if ((classes[j * w + i] & 15) !== 9 || whose[j * w + i] !== k + 1) return;
      n++; const bed = high(i, j) - (b.level - 0.3); if (bed > 0) { dryAll++; } const d = half(level[(j >> 1) * W + (i >> 1)]) - (b.level - 0.3);
      if (Math.abs(d) > 0.1) { off++; if (bed > 0) { over++; dry++; } sum += bed; if (Math.abs(d) > Math.abs(far)) far = d; }
    });
    cells += n; cellsBad += off; if (off) { bad++; rows.push([off, n, b.osm, b.kind, b.name ?? '', b.level, far.toFixed(2), `bed over the level in ${over}, on average ${(sum / off).toFixed(2)}`]); }
  }
  console.log(`${bad} bodies with cells more than 0.1 m off, ${cellsBad} of ${cells} cells; the bed is over the data's level in ${dry} of those (${dryAll} of all)`);
  for (const r of rows.sort((p, q) => q[0] - p[0]).slice(0, 25)) console.log(r.join(' '));
} finally { await vite.close(); }
