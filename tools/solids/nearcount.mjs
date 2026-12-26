// What drawing the buildings open near the camera costs on Low and Medium (Quality.openNear, src/stream/openLayer.ts): every
// near mesh made by the generation worker as those presets ask for it, its triangles, bytes and job time, checked for a corner
// that is not a number or a box that does not hold it; and the worst place to stand, triangles and draws. Draws nothing.
//   node tools/solids/nearcount.mjs
import { createServer } from 'vite';
import { join } from 'node:path';
import { serveFiles, terrainOf, workerOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
serveFiles(ROOT, { '/new/': ROOT });
const v = await createServer({ root: ROOT, base: '/new/', configFile: false, logLevel: 'error', resolve: { alias: { '@sculptor': join(ROOT, 'src/editor/vendor/sculptor') } }, define: { __EDITOR__: 'true' }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } } });
try {
  const { terrain, world, manifest } = await terrainOf(v, ROOT, '/new/'), { frame } = manifest, D = frame.detail, per = frame.pack / frame.chunk;
  const w = await workerOf(() => v.ssrLoadModule('/src/workers/gen.worker.ts'));
  w.send({ type: 'init', dataRoot: '/data/v1/', detail: D, chunk: frame.chunk, workerIndex: 0, m5: false, hero: false, heroRoutes: false, fuel: false, openNear: true, wear: false, weathered: false, concrete: false, drainCover: false, track: false, medians: true, crossings: true, gates: true, roofKit: 0, occluders: true, terrain: structuredClone(terrain) });
  w.send({ type: 'edits', blocks: structuredClone(world.blocks), fuel: world.fuel ?? undefined });
  const { OPEN_SITES } = await v.ssrLoadModule('/src/gen/opens.gen.ts'), files = new Map(manifest.packs.map((p) => [`${p.i}_${p.j}`, p.file])), rows = [];
  let id = 0, bad = 0, heads = 0, empty = 0;
  for (let k = 0; k < OPEN_SITES.length; k += 6) {
    const [ci, cj, x0, y0, x1, y1] = OPEN_SITES.slice(k, k + 6), file = files.get(`${Math.floor(ci / per)}_${Math.floor(cj / per)}`);
    if (!file) { console.log(`${ci}_${cj}: no pack`); continue; }
    const ask = (kind, i, j) => { const m = { type: 'chunk', id: ++id, ci: i, cj: j, file, kind }; return w.ask(m, m.id).then((r) => r.mesh); };
    const m = await ask('opens', k / 6, ci * 4096 + cj), b = await ask('buildings', ci, cj);
    if (!m) { empty++; continue; }
    let block = 0, off = 0; const B = m.around, P = m.positions;
    for (let t = 0; t < m.indices.length; t += 3) if (!m.colors[m.indices[t] * 4 + 3]) block++;
    for (let q = 0; q < P.length / 3; q++) { const x = P[q * 3], z = P[q * 3 + 2]; if (!(x >= B[q * 4] * 2 && x <= B[q * 4 + 2] * 2 && z >= B[q * 4 + 1] * 2 && z <= B[q * 4 + 3] * 2 && Number.isFinite(P[q * 3 + 1]))) off++; if (x < x0 - 1 || x > x1 + 1 || -z < y0 - 1 || -z > y1 + 1) off++; }
    if (off || (b?.head ?? 0) / 3 !== block) { bad++; if (bad < 9) console.log(`${ci}_${cj}: ${off} corners off, ${block} triangles of blocks, ${(b?.head ?? 0) / 3} in the chunk's own mesh`); }
    heads += block;
    rows.push({ ci, cj, x0, y0, x1, y1, open: m.indices.length / 3 - block, block, ms: m.genMs, kb: (P.byteLength + m.uvs.byteLength + m.colors.byteLength + B.byteLength + m.indices.byteLength) / 1024 });
  }
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0), top = (f) => rows.reduce((a, r) => (f(r) > f(a) ? r : a)), mid = rows.map((r) => r.ms).sort((a, b) => a - b);
  console.log(`${rows.length} near meshes (${empty} sites with none, ${bad} wrong): ${sum((r) => r.open)} triangles open, ${heads} of blocks; the biggest ${top((r) => r.kb).kb.toFixed(0)} KB; a job ${mid[mid.length >> 1].toFixed(2)} ms, the longest ${mid.at(-1).toFixed(1)} ms (${top((r) => r.ms).ci}_${top((r) => r.ms).cj})`);
  for (const [name, R] of [['low', 260], ['medium', 350]]) {
    let t = { a: 0 }, d = { n: 0 }, m = { k: 0 };
    for (let x = D[0]; x < D[2]; x += 50) for (let y = D[1]; y < D[3]; y += 50) {
      let a = 0, n = 0, kb = 0;
      for (const r of rows) { const dx = Math.max(r.x0 - x, 0, x - r.x1), dy = Math.max(r.y0 - y, 0, y - r.y1); if (dx * dx + dy * dy <= R * R) { a += r.open; n++; kb += r.kb; } }
      if (a > t.a) t = { a, x, y }; if (n > d.n) d = { n, x, y }; if (kb > m.k) m = { k: kb, x, y };
    }
    console.log(`${name} (${R} m): at most ${t.a} triangles more at ${t.x}, ${t.y}; at most ${d.n} draws more at ${d.x}, ${d.y}; at most ${(m.k / 1024).toFixed(1)} MB held`);
  }
} finally { await v.close(); }
process.exit(0);
