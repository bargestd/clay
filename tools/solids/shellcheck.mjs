// The plain shells of Low and Medium (src/gen/buildings.ts), every chunk of the city, from a copy of src/ as it was and
// from src/ now (the near drawing off, Quality.openNear 0): every array bit for bit, its occluders too; and how long a job takes both ways.
//   node tools/solids/shellcheck.mjs <folder with the old src/> [--part=k/n] [--time]
import { createServer } from 'vite';
import { join, resolve } from 'node:path';
import { serveFiles, terrainOf, workerOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const roots = { '/old/': resolve(process.argv[2]), '/new/': resolve(ROOT) }, [PART, PARTS] = arg('part', '0/1').split('/').map(Number), TIME = process.argv.includes('--time');
serveFiles(ROOT, roots);
const eq = (a, b) => a.length === b.length && a.constructor.name === b.constructor.name && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], ARR = ['positions', 'uvs', 'colors', 'indices', 'bounds'], servers = [];
try {
  for (const base of Object.keys(roots)) servers.push(await createServer({ root: roots[base], base, configFile: false, logLevel: 'error', resolve: { alias: { '@sculptor': join(roots[base], 'src/editor/vendor/sculptor') } }, define: { __EDITOR__: 'true' }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } } }));
  const { terrain, world, manifest } = await terrainOf(servers[0], ROOT, '/old/'), { frame } = manifest, D = frame.detail, size = frame.chunk, per = frame.pack / frame.chunk, gens = [];
  for (const v of servers) {
    const w = await workerOf(() => v.ssrLoadModule('/src/workers/gen.worker.ts'));
    w.send({ type: 'init', dataRoot: '/data/v1/', detail: D, chunk: size, workerIndex: 0, m5: false, hero: false, heroRoutes: false, fuel: false, wear: false, weathered: false, concrete: false, drainCover: false, track: false, medians: true, crossings: false, gates: true, roofKit: 0, occluders: true, terrain: structuredClone(terrain) });
    w.send({ type: 'edits', blocks: structuredClone(world.blocks), fuel: world.fuel ?? undefined });
    gens.push(w);
  }
  let id = 0;
  const ask = (w, ci, cj, file) => { const m = { type: 'chunk', id: ++id, ci, cj, file, kind: 'buildings' }; return w.ask(m, m.id).then((r) => r.mesh); };
  const todo = manifest.packs.flatMap((p) => { const o = []; for (let ci = p.i * per; ci < (p.i + 1) * per; ci++) for (let cj = p.j * per; cj < (p.j + 1) * per; cj++) if (ci < frame.chunkGrid[0] && cj < frame.chunkGrid[1]) o.push([ci, cj, p.file]); return o; });
  if (TIME) {
    for (const [ci, cj] of [[34, 11], [37, 21], [49, 18], [38, 9], [30, 13]]) {
      const t = todo.find((q) => q[0] === ci && q[1] === cj), ms = [[], []]; let n = 0;
      for (let k = 0; k < 60; k++) for (const g of k & 1 ? [1, 0] : [0, 1]) { const m = await ask(gens[g], ...t); n = m.buildings; if (k > 9) ms[g].push(m.genMs); }
      console.log(`${ci}_${cj}, ${n} buildings: ${mid(ms[0]).toFixed(2)} -> ${mid(ms[1]).toFixed(2)} ms`);
    }
  } else {
    let same = 0, bad = 0, n = 0;
    for (const t of todo.filter((_, i) => i % PARTS === PART)) {
      const a = await ask(gens[0], ...t), b = await ask(gens[1], ...t);
      if (!a && !b) continue;
      const off = a && b ? [...ARR.filter((k) => !eq(a[k], b[k])), ...(!a.occ !== !b.occ || (a.occ && !eq(a.occ, b.occ)) ? ['occluders'] : [])] : ['one of them'];
      if (off.length) { if (bad++ < 5) console.log(`${t[0]}_${t[1]}: ${off.join(', ')}${a && b ? ` (${a.indices.length / 3} and ${b.indices.length / 3} triangles)` : ''}`); } else { same++; n += a.buildings; }
    }
    console.log(JSON.stringify({ same, bad, buildings: n }));
  }
} finally { for (const s of servers) await s.close(); }
process.exit(0);
