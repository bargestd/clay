// The game's ground in Node, for the checks beside this: the terrain as the page gets it from its world worker, with the
// coast, the gradings and the editor's saved sculpting.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** files for `fetch`: `roots` maps a URL's base to a folder; what is under none is in public/. A wasm module asked for by
 *  a name alone (a bundle's) is looked for in src/wasm of the base's folder */
export function serveFiles(ROOT, roots = {}) {
  globalThis.fetch = async (u) => {
    const p = String(u).split('?')[0].replace(/^file:\/\//, '');
    const base = Object.keys(roots).find((b) => p.startsWith(b)), at = base ? p.slice(base.length) : p;
    const file = at.startsWith('/@fs/') || at.startsWith('@fs/') ? at.slice(at.indexOf('@fs') + 3) : base ? (existsSync(join(roots[base], at)) ? join(roots[base], at) : join(ROOT, 'public', at)) : existsSync(p) ? p : join(ROOT, 'public', p);
    if (!existsSync(file)) return new Response(null, { status: 404 });
    return new Response(readFileSync(file), { headers: { 'content-type': file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
  };
}

/** a worker's module run here: `load` evaluates it with a scope of its own; `ask` sends a message and waits for the answer */
export async function workerOf(load) {
  const waits = new Map(), scope = { postMessage: (m) => { const w = waits.get(m.id ?? m.type); if (w) { waits.delete(m.id ?? m.type); w(m); } else if (m.type === 'error') console.error(m.message); } };
  globalThis.self = scope;
  await load();
  return { send: (m) => scope.onmessage({ data: m }), ask: (m, key = m.id) => new Promise((r) => { waits.set(key, r); scope.onmessage({ data: m }); }) };
}

export async function terrainOf(vite, ROOT, at = '') {
  if (!at) serveFiles(ROOT);
  const DATA = join(ROOT, 'public/data/v1'), manifest = JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8')), { frame } = manifest, D = frame.detail;
  const ww = await workerOf(() => vite.ssrLoadModule('/src/workers/world.worker.ts'));
  const { data: terrain } = await ww.ask({ type: 'init', dataRoot: '/data/v1/', files: manifest.files ?? { overview: 'overview.bin', terrain: 'terrain.bin', ground: 'ground.bin' }, nightFar: 64, grade: true }, 'terrain');
  const world = JSON.parse(readFileSync(join(ROOT, 'public/edits/world.json'), 'utf8')), grid = { x0: D[0], y0: D[1], chunk: frame.chunk, gx: frame.chunkGrid[0], gy: frame.chunkGrid[1] };
  const sculpt = (await vite.ssrLoadModule('/src/gen/sculpt.ts')).composeSculpt(world.sculpt?.layers, grid);
  if (sculpt) terrain.sculpt = sculpt;
  console.log(`terrain: detail ${terrain.detail.w} x ${terrain.detail.h}, ring ${terrain.ring.w} x ${terrain.ring.h}, coast ${terrain.coast?.data.length ?? 0} floats, ${terrain.grade?.patches.length ?? 0} gradings, ${Object.keys(sculpt?.tiles ?? {}).length} sculpted blocks`);
  return { terrain, world, manifest, sculpt };
}
