// The collision of the city round some places, as the generation worker makes it for the game, for a native check
// (wasm/accra-phys/examples/under.rs):
//   node tools/solids/world.mjs <out> <routes.json> [more routes.json…] [--src=<folder with another src/>] [--near=m] [--bare]
// Writes <out>.json (each chunk: its middle, and where its tiles, meshes, boxes and cuts lie) and <out>.bin. A pick-<kind>.json
// does for a routes.json (round each open building). `--bare`: without the open buildings' own parts, and <out>.on.json,
// <out>.drape.bin with the heights each stands at as drawn (`met` puts the drawn ones there). `--ground`: `--bare`, the
// ground and what is walked on alone (`real`).
import { createServer } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serveFiles, terrainOf, workerOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, args = process.argv.slice(2).filter((a) => !a.startsWith('--')), arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const src = resolve(arg('src', ROOT)), near = +arg('near', 25), base = '/new/';
serveFiles(ROOT, { [base]: src });
const LAND = process.argv.includes('--ground'), BARE = LAND || process.argv.includes('--bare');
if (BARE) {
  // (a chunk's file with every building's parts taken out: bake.mjs has the format)
  const get = globalThis.fetch;
  globalThis.fetch = async (u) => {
    const r = await get(u); if (!r.ok || !/\/solids\/\d+_\d+\.bin/.test(String(u))) return r;
    const b = Buffer.from(await r.arrayBuffer()), out = [b.subarray(0, 8)], pad = (n) => (n + 3) & ~3; let o = 8;
    for (let k = b.readUInt32LE(4); k > 0; k--) {
      const head = Buffer.from(b.subarray(o, o + 32)), parts = head.readUInt32LE(24); head.writeUInt32LE(0, 24); out.push(head); o += 32;
      for (let q = 0; q < parts; q++) o += 48 + pad(b.readUInt32LE(o + 36) * 6) + pad((b.readUInt32LE(o + 40) + b.readUInt32LE(o + 44)) * 2);
    }
    return new Response(Buffer.concat(out));
  };
}
const v = await createServer({ root: src, base, configFile: false, logLevel: 'error', resolve: { alias: { '@sculptor': join(src, 'src/editor/vendor/sculptor') } }, define: { __EDITOR__: 'true' }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, hmr: false, ws: false, fs: { strict: false } } });
try {
  const { terrain, world, manifest } = await terrainOf(v, ROOT, base), { frame } = manifest, D = frame.detail, size = frame.chunk, per = frame.pack / frame.chunk;
  const w = await workerOf(() => v.ssrLoadModule('/src/workers/gen.worker.ts'));
  w.send({ type: 'init', dataRoot: '/data/v1/', detail: D, chunk: size, workerIndex: 0, m5: true, hero: true, fuel: true, wear: false, weathered: false, concrete: false, drainCover: false, track: false, medians: true, crossings: true, gates: true, roofKit: 1, terrain });
  w.send({ type: 'edits', blocks: world.blocks, fuel: world.fuel ?? undefined });
  const want = new Set();
  for (const f of args.slice(1)) for (const r of JSON.parse(readFileSync(f, 'utf8'))) for (const [x, y] of r.in ? [r.in, r.out] : [r.at]) for (const dx of [-near, near]) for (const dy of [-near, near]) want.add(`${Math.floor((x + dx - D[0]) / size)},${Math.floor((y + dy - D[1]) / size)}`);
  const packs = new Map(manifest.packs.map((p) => [`${p.i},${p.j}`, p])), bufs = [], out = [];
  let at = 0, id = 0;
  const put = (a) => { bufs.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); const o = at; at += a.length; return [o, a.length]; };
  for (const k of want) {
    const [ci, cj] = k.split(',').map(Number), p = packs.get(`${Math.floor(ci / per)},${Math.floor(cj / per)}`);
    if (!p) continue;
    for (const file of [`b|${p.file}|${p.walls ?? ''}|veg/v_${ci >> 2}_${cj >> 2}.bin|${p.roads ?? ''}`, `r|${p.roads ?? ''}`, `d|${p.roads ?? ''}`]) {
      const m = { type: 'chunk', id: ++id, ci, cj, file, kind: 'collide' }, c = (await w.ask(m, m.id)).collide;
      if (c) out.push({ key: c.key, cx: c.cx, cy: c.cy, tiles: c.tiles.map((t) => [t.nx, t.nz, t.cell, t.e0, t.n0, ...put(t.h)]), meshes: c.meshes.filter((q) => !LAND || q.kind === 0).map((q) => [q.kind, ...put(q.v), ...put(q.i), +!!q.m]), prims: put(c.prims), cut: put(c.cut ?? new Uint32Array(0)) });
    }
  }
  writeFileSync(`${args[0]}.bin`, Buffer.concat(bufs));
  writeFileSync(`${args[0]}.json`, JSON.stringify(out));
  if (BARE) {
    const { TerrainSampler } = await v.ssrLoadModule('/src/gen/terrainSampler.ts'), g = new TerrainSampler(structuredClone(terrain)), on = {}, h = (x, y) => g.heightAt(x, y);
    // (as wasm/accra-gen/src/solids.rs `place`: a landmark's ground and its groups', a street building's middle and lowest corner)
    for (const kind of ['landmark', 'spec']) for (const it of JSON.parse(readFileSync(join(ROOT, `pipeline/cache/solids/${kind}.json`), 'utf8'))) {
      if (kind === 'landmark') on[it.id] = [h(...it.ground), ...(it.groups ?? []).map((q) => { const [a, b, c, d] = q.box, s = [[a, b], [c, b], [a, d], [c, d], [(a + c) / 2, (b + d) / 2]].map((p) => h(...p)); return q.mid ? s.reduce((m, z) => m + z, 0) / 5 : Math.min(...s); })];
      else for (const f of it.feet) { const gc = h(f.at[0], f.at[1]); on[f.id] = [gc, f.rings[0].reduce((m, p) => Math.min(m, h(it.x + p[0], it.y + p[1])), gc)]; }
    }
    writeFileSync(`${args[0]}.on.json`, JSON.stringify(on));
    // (and the ground under each corner of what is draped on it, by the triangle's place in landmark.bin)
    const dir = join(ROOT, 'pipeline/cache/solids'), grp = readFileSync(join(dir, 'landmark.grp')), b = readFileSync(join(dir, 'landmark.bin')), z = new Float32Array(grp.length * 3);
    for (const it of JSON.parse(readFileSync(join(dir, 'landmark.json'), 'utf8'))) for (const [a, n] of Object.values(it.parts)) for (let k = a; k < a + n; k++) if (grp[k] === 255) for (let c = 0; c < 3; c++) z[k * 3 + c] = h(it.x + b.readFloatLE(k * 36 + c * 12), it.y + b.readFloatLE(k * 36 + c * 12 + 4));
    writeFileSync(`${args[0]}.drape.bin`, Buffer.from(z.buffer));
  }
  console.log(`${want.size} chunks, ${(at / 262144).toFixed(0)} MB`);
} finally { await v.close(); }
process.exit(0);
