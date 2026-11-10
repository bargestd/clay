// The occlusion worker (Quality.occlusion): holds the building chunks' occluders (src/gen/occluders.ts) and the boxes
// of the city's drawn objects in wasm/accra-vis, and answers each request (the camera's matrix) with a byte a box,
// 1 where it is wholly behind the buildings. The page applies the answer to the main view (src/render/occlusion.ts).
// One request is in flight at a time; a request costs the walls in range and in view, drawn at the buffer's size.
import init, { Vis } from '../wasm/vis/accra_vis.js';
import type { WorkerScope } from './protocol';

export type VisRequest =
  | { type: 'init'; w: number; h: number }
  | { type: 'chunk'; key: number; ox: number; oy: number; data: Int16Array }
  | { type: 'drop'; key: number }
  | { type: 'boxes'; ids: Uint32Array; boxes: Float32Array }
  | { type: 'free'; ids: Uint32Array }
  | { type: 'cull'; seq: number; vp: Float32Array; x: number; y: number; z: number; range: number; focal: number };

export interface VisAnswer { type: 'culled'; seq: number; out: Uint8Array; hidden: number; walls: number; buildings: number; chunks: number; ms: number }

const scope = self as unknown as WorkerScope;
let vis: Vis | null = null;
let memory: WebAssembly.Memory | null = null;
const early: VisRequest[] = [];

function handle(m: VisRequest): void {
  const v = vis!;
  switch (m.type) {
    case 'chunk': v.add_chunk(m.key, m.ox, m.oy, m.data); break;
    case 'drop': v.remove_chunk(m.key); break;
    case 'boxes': v.set_boxes(m.ids, m.boxes); break;
    case 'free': v.free_boxes(m.ids); break;
    case 'cull': {
      const t0 = performance.now();
      const hidden = v.cull(m.vp, m.x, m.y, m.z, m.range, m.focal);
      const ms = performance.now() - t0;
      // (one copy out of wasm memory, into the buffer that is handed over)
      const out = new Uint8Array(memory!.buffer, v.out_ptr(), v.out_len()).slice();
      const a: VisAnswer = { type: 'culled', seq: m.seq, out, hidden, walls: v.walls(), buildings: v.buildings(), chunks: v.chunk_count(), ms };
      scope.postMessage(a, [out.buffer]);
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
