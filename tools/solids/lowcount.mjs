// What drawing the buildings open at the ground as their solids would add on Low and Medium, where every footprint is a
// closed block now: triangles a chunk, the whole city and the worst place to stand on each preset. Counts only; draws nothing.
//   node tools/solids/lowcount.mjs
import { createServer } from 'vite';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveFiles, terrainOf, workerOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, OUT = process.argv.find((a) => a.startsWith('--out='))?.slice(6);
serveFiles(ROOT, { '/new/': ROOT });
const v = await createServer({ root: ROOT, base: '/new/', configFile: false, logLevel: 'error', resolve: { alias: { '@sculptor': join(ROOT, 'src/editor/vendor/sculptor') } }, define: { __EDITOR__: 'true' }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } } });
try {
  const { terrain, world, manifest } = await terrainOf(v, ROOT, '/new/'), { frame } = manifest, D = frame.detail, size = frame.chunk, per = frame.pack / frame.chunk;
  const w = await workerOf(() => v.ssrLoadModule('/src/workers/gen.worker.ts'));
  w.send({ type: 'init', dataRoot: '/data/v1/', detail: D, chunk: size, workerIndex: 0, m5: false, hero: false, heroRoutes: false, fuel: false, wear: false, weathered: false, concrete: false, drainCover: false, track: false, medians: true, crossings: true, gates: true, roofKit: 0, terrain: structuredClone(terrain) });
  w.send({ type: 'edits', blocks: structuredClone(world.blocks), fuel: world.fuel ?? undefined });
  const { SOLID_CHUNKS } = await v.ssrLoadModule('/src/gen/solids.gen.ts');
  const { stationsIn } = await v.ssrLoadModule('/src/fuel/index.ts');
  let id = 0; const tris = (m) => (m ? m.indices.length / 3 : 0), rows = [];
  const { buildingSolids } = await v.ssrLoadModule('/src/gen/solids.ts'), { TerrainSampler } = await v.ssrLoadModule('/src/gen/terrainSampler.ts'), ground = new TerrainSampler(structuredClone(terrain));
  for (const p of manifest.packs) for (let ci = p.i * per; ci < (p.i + 1) * per; ci++) for (let cj = p.j * per; cj < (p.j + 1) * per; cj++) {
    if (ci >= frame.chunkGrid[0] || cj >= frame.chunkGrid[1]) continue;
    const x = D[0] + ci * size, y = D[1] + cj * size, st = stationsIn(x, y, x + size, y + size, true), key = `${ci}_${cj}`;
    const m = { type: 'chunk', id: ++id, ci, cj, file: p.file, kind: 'buildings' }, r = await w.ask(m, m.id), now = tris(r.mesh);
    let open = 0, shells = 0, n = 0;
    if (SOLID_CHUNKS.has(key)) {
      const b = readFileSync(join(ROOT, `public/data/v1/solids/${key}.bin`)), pad = (q) => (q + 3) & ~3; let o = 8;
      for (let k = b.readUInt32LE(4); k > 0; k--) {
        const cut = b.readFloatLE(o + 16), parts = b.readUInt32LE(o + 24); o += 32; n++;
        for (let q = 0; q < parts; q++) { const c = b.readUInt32LE(o + 36), a = b.readUInt32LE(o + 40), s = b.readUInt32LE(o + 44); open += (a + s) / 3; o += 48 + pad(c * 6) + pad((a + s) * 2); }
        if (!cut) shells++;
      }
    }
    if (now || open || st.length) rows.push({ ci, cj, now, open, n, shells, st: st.length, list: st });
  }
  // the stations: each one's own triangles
  let stT = 0, stN = 0;
  for (const r of rows) if (r.st) {
    r.fuel = buildingSolids(null, null, [D[0] + (r.ci + 0.5) * size, D[1] + (r.cj + 0.5) * size], ground, undefined, null, null, r.list).reduce((a, q) => a + q.i.length / 3, 0);
    stT += r.fuel; stN += r.st;
  }
  for (const r of rows) delete r.list;
  const add = (r) => r.open + (r.fuel ?? 0), sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  console.log(`whole city: ${sum((r) => r.now)} triangles of closed blocks now; ${sum((r) => r.n)} open buildings ${sum((r) => r.open)} triangles (${sum((r) => r.shells)} with no block left over them), ${stN} stations ${stT}`);
  const at = new Map(rows.map((r) => [`${r.ci}_${r.cj}`, r]));
  for (const [name, near, load] of [['low', 260, 1800], ['medium', 350, 2000]]) for (const [what, R] of [['near ground only', near], ['as far as blocks are drawn', load]]) {
    let best = { a: -1 };
    for (let gx = D[0]; gx < D[2]; gx += 125) for (let gy = D[1]; gy < D[3]; gy += 125) {
      let a = 0, now = 0; const c0 = Math.floor((gx - R - D[0]) / size), c1 = Math.floor((gx + R - D[0]) / size), d0 = Math.floor((gy - R - D[1]) / size), d1 = Math.floor((gy + R - D[1]) / size);
      for (let c = c0; c <= c1; c++) for (let d = d0; d <= d1; d++) {
        const r = at.get(`${c}_${d}`); if (!r) continue;
        const x = D[0] + c * size, y = D[1] + d * size, dx = Math.max(x - gx, 0, gx - x - size), dy = Math.max(y - gy, 0, gy - y - size);
        if (dx * dx + dy * dy > R * R) continue;
        a += add(r); now += r.now;
      }
      if (a > best.a) best = { a, now, gx, gy };
    }
    console.log(`${name}, ${what} (${R} m): at most ${Math.round(best.a)} added, at ${best.gx}, ${best.gy}, where ${best.now} of blocks are drawn now`);
  }
  if (OUT) writeFileSync(OUT, JSON.stringify(rows));
} finally { await v.close(); }
process.exit(0);
