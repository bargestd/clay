// The occlusion worker (Quality.occlusion): holds the building chunks' occluders (src/gen/occluders.ts) and the boxes
// of the city's drawn objects in wasm/accra-vis, and answers each request (the camera's matrix) with a byte a box,
// 1 where it is wholly behind the buildings. The page applies the answer to the main view (src/render/occlusion.ts).
// One request is in flight at a time; a request costs the walls in range and in view, drawn at the buffer's size.
import init, { Vis } from '../wasm/vis/accra_vis.js';
import { initTops, uprightsAt } from '../gen/tops';
import type { WorkerScope } from './protocol';

export type VisRequest =
  | { type: 'init'; w: number; h: number }
  | { type: 'chunk'; key: number; ox: number; oy: number; data: Int16Array }
  | { type: 'walls'; key: number; data: Float32Array }
  | { type: 'solid'; key: number; pos: Float32Array | Int16Array; size: number; idx: Uint16Array | Uint32Array; m: Float32Array }
  | { type: 'drop'; key: number }
  | { type: 'boxes'; ids: Uint32Array; boxes: Float32Array; casts?: Uint8Array }
  | { type: 'ground'; x0: number; z0: number; step: number; nx: number; heights: Float32Array }
  | { type: 'free'; ids: Uint32Array }
  | { type: 'cull'; seq: number; vp: Float32Array; x: number; y: number; z: number; range: number; side: number; up: number; turn: number; sun: Float32Array; ends: Float32Array };

export interface VisAnswer { type: 'culled'; seq: number; out: Uint8Array; shades: Uint8Array | null; unshaded: number; hidden: number; walls: number; buildings: number; chunks: number; ms: number }

const scope = self as unknown as WorkerScope;
let vis: Vis | null = null;
let memory: WebAssembly.Memory | null = null;
const finding = new Set<number>();
const early: VisRequest[] = [], NONE = new Uint8Array(0);

function handle(m: VisRequest): void {
  const v = vis!;
  switch (m.type) {
    case 'chunk': v.add_chunk(m.key, m.ox, m.oy, m.data); break;
    case 'walls': v.add_uprights(m.key, m.data); break;
    // (its walls are found here, off the page; gone again before they are: it hides nothing)
    case 'solid': { finding.add(m.key); void initTops().then((ok) => { if (!ok || !finding.delete(m.key)) return; const w = uprightsAt(m.pos, m.size, m.idx, m.m); if (w) v.add_uprights(m.key, w); }); break; }
    case 'drop': finding.delete(m.key); v.remove_chunk(m.key); break;
    case 'boxes': v.set_boxes(m.ids, m.boxes, m.casts ?? NONE); break;
    case 'ground': v.set_ground(m.x0, m.z0, m.step, m.nx, m.heights); break;
    case 'free': v.free_boxes(m.ids); break;
    case 'cull': {
      const t0 = performance.now();
      const hidden = v.cull(m.vp, m.x, m.y, m.z, m.range, m.side, m.up, m.turn);
      // (and whose shadow nobody sees: src/render/lighting; nothing asked where the sun casts none)
      const lit = m.ends.length > 0, unshaded = lit ? v.shade(m.sun[0], m.sun[1], m.sun[2], m.side, m.ends) : 0;
      const ms = performance.now() - t0;
      // (one copy out of wasm memory, into the buffer that is handed over)
      const out = new Uint8Array(memory!.buffer, v.out_ptr(), v.out_len()).slice(), shades = lit ? new Uint8Array(memory!.buffer, v.shaded_ptr(), v.shaded_len()).slice() : null;
      const a: VisAnswer = { type: 'culled', seq: m.seq, out, shades, unshaded, hidden, walls: v.walls(), buildings: v.buildings(), chunks: v.chunk_count(), ms };
      scope.postMessage(a, shades ? [out.buffer, shades.buffer] : [out.buffer]);
      break;
    }
    default: break;
  }
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as VisRequest;
  if (m.type === 'init') {
    init().then((w) => {
      memory = w.memory;
      vis = new Vis(m.w, m.h);
      for (const x of early.splice(0)) handle(x);
    }).catch((err: unknown) => console.error('occlusion worker', err));
    return;
  }
  if (!vis) { early.push(m); return; }
  handle(m);
};
