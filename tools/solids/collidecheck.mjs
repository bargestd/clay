// The collision's part 0 (ground, buildings, walls, trees) of the city's chunks, as the generation worker makes it, from a
// copy of src/ as it was and from src/ now: where no building is open at the ground and no fuel station stands, every
// array bit for bit; where one does, what changed; how large the collision is, and how long a job takes, both ways.
//   node tools/solids/collidecheck.mjs <folder with the old src/> [--part=k/n] [--every=N] [--time] [--all]
//   node tools/solids/collidecheck.mjs --presets [--part=k/n]   src/ now as Low's settings make it against High's: the chunks'
//                                                              part 0 and their street detail, every array the same
// --all: the chunks with open buildings and stations bit for bit too (src/ as it was has them already)
// --part: one of n shares of the chunks, to run several at once; --time: a few dense chunks many times over instead
import { createServer } from 'vite';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serveFiles, terrainOf, workerOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const PRESETS = process.argv.includes('--presets'), roots = { '/old/': resolve(PRESETS ? ROOT : process.argv[2]), '/new/': resolve(ROOT) }, [PART, PARTS] = arg('part', '0/1').split('/').map(Number), EVERY = +arg('every', 1), TIME = process.argv.includes('--time'), ALL = PRESETS || process.argv.includes('--all');
serveFiles(ROOT, roots);
const tris = (m) => m.meshes.reduce((n, q) => n + q.i.length / 3, 0), bytes = (m) => m.meshes.reduce((n, q) => n + q.i.byteLength + q.v.byteLength, 0) + m.tiles.reduce((n, t) => n + (t.h?.byteLength ?? 0), 0) + m.prims.byteLength;
const eq = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const servers = [];
try {
  for (const base of Object.keys(roots)) servers.push(await createServer({ root: roots[base], base, configFile: false, logLevel: 'error', resolve: { alias: { '@sculptor': join(roots[base], 'src/editor/vendor/sculptor') } }, define: { __EDITOR__: 'true' }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } } }));
  const { terrain, world, manifest } = await terrainOf(servers[0], ROOT, '/old/'), { frame } = manifest, D = frame.detail, size = frame.chunk, per = frame.pack / frame.chunk;
  const gens = [];
  for (const v of servers) {
    const w = await workerOf(() => v.ssrLoadModule('/src/workers/gen.worker.ts'));
    w.send({ type: 'init', dataRoot: '/data/v1/', detail: D, chunk: size, workerIndex: 0, ...(PRESETS && gens.length ? { m5: false, hero: false, fuel: false, openNear: true } : { m5: true, hero: true, fuel: true }), wear: false, weathered: false, concrete: false, drainCover: false, track: false, medians: true, crossings: true, gates: true, roofKit: 1, terrain: structuredClone(terrain) });
    w.send({ type: 'edits', blocks: structuredClone(world.blocks), fuel: world.fuel ?? undefined });
    gens.push(w);
  }
  const { SOLID_CHUNKS } = await servers[1].ssrLoadModule('/src/gen/solids.gen.ts');
  const { stationsIn } = await servers[1].ssrLoadModule('/src/fuel/index.ts');
  const todo = [];
  manifest.packs.forEach((p) => {
    for (let ci = p.i * per; ci < (p.i + 1) * per; ci++) for (let cj = p.j * per; cj < (p.j + 1) * per; cj++) {
      if (ci >= frame.chunkGrid[0] || cj >= frame.chunkGrid[1]) continue;
      const x = D[0] + ci * size, y = D[1] + cj * size, st = stationsIn(x, y, x + size, y + size, true).length, open = SOLID_CHUNKS.has(`${ci}_${cj}`);
      todo.push({ ci, cj, st, open, file: `b|${p.file}|${p.walls ?? ''}|veg/v_${ci >> 2}_${cj >> 2}.bin|${p.roads ?? ''}` });
      if (PRESETS && p.roads) todo.push({ ci, cj, st, open, file: `d|${p.roads}` });
    }
  });
  let id = 0;
  const ask = (w, t) => { const m = { type: 'chunk', id: ++id, ci: t.ci, cj: t.cj, file: t.file, kind: 'collide' }; return w.ask(m, m.id).then((r) => r.collide); };
  if (TIME) {
    // (each chunk the two ways in turn, the first of each thrown away: the packs are read then)
    for (const [ci, cj] of [[34, 11], [37, 21], [49, 18], [46, 5], [45, 6], [38, 9], [30, 13]]) {
      const t = todo.find((q) => q.ci === ci && q.cj === cj), ms = [[], []], out = [];
      for (let k = 0; k < 25; k++) for (const g of k & 1 ? [1, 0] : [0, 1]) { const c = await ask(gens[g], t); out[g] = c; if (k > 2) ms[g].push(c.ms); }
      console.log(`${ci}_${cj}${t.open ? ' open' : ''}${t.st ? ` ${t.st} stations` : ''}: ${mid(ms[0]).toFixed(2)} -> ${mid(ms[1]).toFixed(2)} ms a job; ${tris(out[0])} -> ${tris(out[1])} triangles, ${(bytes(out[0]) / 1024).toFixed(0)} -> ${(bytes(out[1]) / 1024).toFixed(0)} KB`);
    }
  } else {
    const sum = { same: 0, changed: 0, bad: 0, t: [0, 0], b: [0, 0], ms: [0, 0], ct: [0, 0], cb: [0, 0], worst: 0, at: '' };
    let k = 0;
    for (const t of todo.filter((_, i) => i % PARTS === PART)) {
      if (!t.open && !t.st && k++ % EVERY) continue;
      const a = await ask(gens[0], t), b = await ask(gens[1], t);
      const same = a.meshes.length === b.meshes.length && a.meshes.every((m, i) => m.kind === b.meshes[i].kind && eq(m.v, b.meshes[i].v) && eq(m.i, b.meshes[i].i)) && eq(a.prims, b.prims);
      sum.t[0] += tris(a); sum.t[1] += tris(b); sum.b[0] += bytes(a); sum.b[1] += bytes(b); sum.ms[0] += a.ms; sum.ms[1] += b.ms;
      if (ALL || (!t.open && !t.st)) { if (same) sum.same++; else { sum.bad++; if (sum.bad < 6) console.log(`${t.ci}_${t.cj} ${t.file[0]}: ${a.meshes.length} pieces, ${tris(a)} triangles / ${b.meshes.length}, ${tris(b)}`); } }
      else { sum.changed++; sum.ct[0] += tris(a); sum.ct[1] += tris(b); sum.cb[0] += bytes(a); sum.cb[1] += bytes(b); }
    }
    console.log(JSON.stringify(sum));
  }
} finally { for (const s of servers) await s.close(); }
process.exit(0);
