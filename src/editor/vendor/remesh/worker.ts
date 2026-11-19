// The remesh worker: holds the model in the Rust core (wasm/remesh-core, built by `npm run wasm` into src/wasm/pkg)
// and runs its stages off the main thread: remesh, new UVs, bake. The new mesh is posted as soon as it has UVs, so
// the page shows it while the textures are still baking; the bake is done a few rows at a time, with a look at the
// message queue between, so a newer request ends an older one's bake.
import init, { Remesher } from './wasm/pkg/remesh_core.js';
import type { Answer, BakeStats, MeshStats, Request, SourceStats, UnwrapStats, WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;
const post = (a: Answer, transfer: Transferable[] = []): void => scope.postMessage(a, transfer);

let core: Remesher | null = null;
/** the newest run asked for: an older one stops at its next look */
let latest = 0;
let chain: Promise<void> = Promise.resolve();

/** let queued messages in (through a message of its own, not a timer: a page in the background has its timers held
 *  back to one a second, which would make a bake take minutes) */
const channel = new MessageChannel();
let resume: (() => void) | null = null;
channel.port1.onmessage = () => { const r = resume; resume = null; r?.(); };
const breathe = (): Promise<void> => new Promise((r) => { resume = r; channel.port2.postMessage(0); });

function load(m: Extract<Request, { type: 'load' }>): void {
  const c = core!;
  const t0 = performance.now();
  const s = m.source;
  c.clear_materials();
  const ids = s.textures.map((t) => c.add_texture(t.w, t.h, t.data, t.flipV, t.wrapS, t.wrapT, t.offset[0], t.offset[1], t.repeat[0], t.repeat[1]));
  for (const p of s.materials) {
    // (texture numbers are the page's: the core's are the same unless one failed to add, so map them anyway)
    const q = p.slice();
    for (const k of [10, 11, 12, 13, 14, 17]) if (q[k] >= 0) q[k] = ids[q[k]] ?? -1;
    c.add_material(q);
  }
  c.set_geometry(s.positions, s.normals, s.uvs, s.colors, s.indices, s.triMaterial);
  const stats = JSON.parse(c.prepare()) as SourceStats;
  post({ type: 'loaded', id: m.id, stats, ms: performance.now() - t0 });
}

async function run(m: Extract<Request, { type: 'run' }>): Promise<void> {
  const c = core!;
  const o = m.options;
  let msRemesh = 0;
  // the faces are redone only when what makes them changed
  const key = o.mode === 'quads' ? `quads ${o.target} ${o.smooth} ${o.seed}` : `tris ${o.target} ${o.crease}`;
  if (key !== held || !lastStats) {
    post({ type: 'progress', id: m.id, stage: 'remesh', share: 0 });
    await breathe();
    if (m.id !== latest) return;
    const t0 = performance.now();
    held = '';
    lastStats = JSON.parse(o.mode === 'quads' ? c.remesh_quads(o.target, o.smooth, o.seed) : c.decimate(o.target, o.crease)) as MeshStats;
    held = key;
    msRemesh = performance.now() - t0;
  }
  post({ type: 'progress', id: m.id, stage: 'unwrap', share: 0 });
  const t1 = performance.now();
  // a gap of four texels between charts, whatever the size
  const unwrap = JSON.parse(c.unwrap(o.uvAngle, o.crease, 4 / o.size)) as UnwrapStats;
  const msUnwrap = performance.now() - t1;
  const mesh = { positions: c.positions(), normals: c.normals(), uvs: c.uvs(), tangents: c.tangents(), indices: c.indices(), wire: c.wire(), faces: c.faces() };
  post({ type: 'mesh', id: m.id, ...mesh, stats: lastStats, unwrap, msRemesh, msUnwrap },
    [mesh.positions.buffer, mesh.normals.buffer, mesh.uvs.buffer, mesh.tangents.buffer, mesh.indices.buffer, mesh.wire.buffer, mesh.faces.buffer]);

  const t2 = performance.now();
  c.bake_begin(o.size, o.samples, 1.5);
  const rows = Math.max(8, Math.round(48 * (1024 / o.size) / o.samples));
  let share = 0, shown = performance.now();
  while (share < 1) {
    share = c.bake_step(rows);
    if (performance.now() - shown > 60) {
      post({ type: 'progress', id: m.id, stage: 'bake', share });
      await breathe();
      if (m.id !== latest) return;
      shown = performance.now();
    }
  }
  const bake = JSON.parse(c.bake_finish(Math.max(4, Math.round(o.size / 128)))) as BakeStats;
  const color = c.take_color(), normal = c.take_normal(), orm = c.take_orm();
  const emissive = bake.emissive ? c.take_emissive() : null;
  const transfer: Transferable[] = [color.buffer, normal.buffer, orm.buffer];
  if (emissive) transfer.push(emissive.buffer);
  post({ type: 'maps', id: m.id, size: bake.size, color, normal, orm, emissive, stats: bake, ms: performance.now() - t2 }, transfer);
}
/** the faces the core holds: their counts, and the options that made them */
let lastStats: MeshStats | null = null;
let held = '';

const ready = init().then(() => { core = new Remesher(); post({ type: 'ready' }); });

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as Request;
  if (m.type === 'run') latest = m.id;
  else { latest = 0; lastStats = null; held = ''; }
  chain = chain.then(() => ready).then(async () => {
    try {
      if (m.type === 'load') load(m);
      else if (m.id === latest) await run(m);
    } catch (err) {
      // a string is the core saying why (no surface, nothing left); anything else is the core having stopped
      // (a trap leaves its memory as it was mid-call: the page starts a new worker)
      const fatal = typeof err !== 'string';
      post({ type: 'error', id: m.id, message: fatal ? String((err as Error)?.message ?? err) : err, fatal });
    }
  });
};
