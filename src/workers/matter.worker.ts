// The physics playground's worker (playground/physics.html): the materials engine (wasm/accra-phys/src/matter, its door
// yard.rs) with nothing of the game round it. The page calls the yard's own functions by name and sends a tick a frame;
// what comes back is where everything is, the things that changed made into triangles, and what happened.
import init, { Yard, matter_grain, matter_lists } from '../wasm/phys/accra_phys.js';
import type { CoachMsg, FromYard, MeshMsg, ToYard } from '../matter/protocol';

const post = (m: FromYard, t: Transferable[] = []): void => { (self as unknown as Worker).postMessage(m, t); };
let yard: Yard, mem: WebAssembly.Memory, sent = -1;
/** triangles made a tick at the most: a shop front gone to lumps is made over a few */
const MADE = 24;

/** the vehicle just made: its model as it is crushed */
function coach(): CoachMsg | null {
  const [kind, worn, n, p, nr, h] = yard.coach(), b = mem.buffer;
  return kind < 0 ? null : { kind, worn, pos: n ? new Float32Array(b, p, n * 3).slice() : null, nrm: n ? new Float32Array(b, nr, n * 3).slice() : null, hurt: n ? new Uint8Array(b, h, n * 2).slice() : null };
}
function made(): MeshMsg[] {
  const out: MeshMsg[] = [];
  for (let k = 0; k < MADE; k++) {
    const slot = yard.mesh_next();
    if (slot < 0) break;
    const clear = yard.mesh_clear(), [p, n, l, c, t, i, nv, ni] = yard.mesh_ptrs(), b = mem.buffer;
    // (copied once, straight into what is handed over)
    out.push({ slot, clear, coach: null, pos: new Float32Array(b, p, nv * 3).slice(), nrm: new Float32Array(b, n, nv * 3).slice(), loc: new Float32Array(b, l, nv * 3).slice(), col: new Uint8Array(b, c, nv * 4).slice(), tag: new Uint8Array(b, t, nv * 4).slice(), idx: new Uint32Array(b, i, ni).slice() });
    if (!clear) out[out.length - 1].coach = coach();
  }
  return out;
}

self.onmessage = async (e: MessageEvent<ToYard>) => {
  const m = e.data;
  if (m.t === 'init') {
    mem = (await init()).memory;
    yard = new Yard(...m.caps);
    const grain = matter_grain(256);
    post({ t: 'ready', lists: JSON.parse(matter_lists()), grain }, [grain.buffer]);
    return;
  }
  if (m.t === 'call') {
    const f = (yard as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>)[m.f];
    // (whoever asked is always answered)
    try { if (!f) throw new Error(`The engine has nothing called ${m.f}`); post({ t: 'reply', n: m.n, r: f.apply(yard, m.a) }); } catch (x) { post({ t: 'reply', n: m.n, r: null, bad: x instanceof Error ? x.message : String(x) }); }
    return;
  }
  const t0 = performance.now(), steps = yard.step(m.dt), b = mem.buffer;
  m.poses.set(new Float32Array(b, yard.poses_ptr(), yard.poses_len()));
  const soft = new Float32Array(b, yard.soft_ptr(), yard.soft_len()), ev = new Float32Array(b, yard.events_ptr(), yard.events_len()).slice();
  yard.events_clear();
  const own = new Float32Array(b, yard.own_ptr(), yard.own_len()).slice();
  const softLen = Math.min(soft.length, m.soft.length);
  m.soft.set(soft.subarray(0, softLen));
  // (the soft things' triangles only when there are others than before)
  let sig = soft.length;
  for (let o = 0; o + 7 <= soft.length; o += 7 + soft[o + 3] * 6) sig = (sig * 31 + soft[o + 6] * 7 + soft[o + 5]) % 1e9;
  const idx = sig !== sent ? new Uint32Array(b, yard.soft_idx_ptr(), yard.soft_idx_len()).slice() : null;
  sent = sig;
  // (the step and what it broke made into triangles: all this thread does for a frame)
  const meshes = made(), ms = performance.now() - t0;
  post({ t: 'frame', poses: m.poses, soft: m.soft, softLen, softIdx: idx, ev, own, meshes, puddles: yard.puddles(), count: yard.count(), steps, ms },
    [m.poses.buffer, m.soft.buffer, ev.buffer, own.buffer, ...(idx ? [idx.buffer] : []), ...meshes.flatMap((x) => [x.pos.buffer, x.nrm.buffer, x.loc.buffer, x.col.buffer, x.tag.buffer, x.idx.buffer, ...(x.coach?.pos ? [x.coach.pos.buffer, x.coach.nrm!.buffer, x.coach.hurt!.buffer] : [])])]);
};
