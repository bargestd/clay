// The vegetation's worker: everything about the plants that is not a WebGL call (wasm/accra-veg, Rust). It holds the
// plants of the loaded chunks, and nothing of them stays on the page's main thread:
//   - a chunk's records come here as the generator's worker made them (transferred through the page untouched); what
//     goes back is its impostors' records (20 bytes a plant) and the place in a block they were given ('far');
//   - when the camera has moved or turned enough the page sends two buffers with the camera in the head of the first,
//     and gets them back holding the instance lists, each at its own fixed place (the page's vertex buffers point at
//     those places once; it swaps the buffers in and copies nothing), with the counts and the runs of impostors in
//     view in the head ('lists');
//   - the textures are fetched, decoded and cut into layers here ('textures').
// What is left on the main thread is WebGL: the uploads of these buffers and the draws.
import init, { Selector } from '../wasm/veg/accra_veg.js';
import { VEG_H, VEG_HEAD, VEG_HEAD_IN, VEG_HEAD_OUT, VEG_HIDE_W, VEG_RUNS, type VegAnswer, type VegRequest } from '../veg/wire';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;
let sel: Selector | null = null;
let memory: WebAssembly.Memory | null = null;
let farVerts = 4;
const queue: VegRequest[] = [];
const NONE = 0xffffffff;
const post = (m: VegAnswer, t: Transferable[] = []) => scope.postMessage(m, t);
// the canopy tiles (src/render/canopyAtlas.ts): kept for the chunks near the camera (within `canopyR` each way, let go
// 150 m past it), from the loaded chunks' centres by key. A tile takes the trees of its neighbours too, so theirs are
// sent again when a chunk comes or goes
let canopyR = 0, camX = 1e9, camZ = 1e9;
const centres = new Map<number, [number, number]>();
const sent = new Set<number>();
const CHUNK = 500, CAN_N = 128;
function canopyTile(ox: number, oz: number): void {
  if (!sel || !memory) return;
  sel.canopy(ox, oz, CHUNK / 2);
  const tile = new Uint8Array(CAN_N * CAN_N);
  tile.set(new Uint8Array(memory.buffer, sel.canopy_ptr(), CAN_N * CAN_N));
  post({ type: 'canopy', ox, oz, tile }, [tile.buffer]);
}
function canopyAround(ox: number, oz: number): void {
  for (const [k, [x, z]] of centres) if (sent.has(k) && Math.abs(x - ox) < CHUNK * 1.5 && Math.abs(z - oz) < CHUNK * 1.5 && (x !== ox || z !== oz)) canopyTile(x, z);
}
const near = (x: number, z: number, r: number) => Math.max(Math.abs(x - camX), Math.abs(z - camZ)) < r;
function canopyNear(): void {
  for (const [k, [x, z]] of centres) {
    if (!sent.has(k) && near(x, z, canopyR)) { sent.add(k); canopyTile(x, z); }
    else if (sent.has(k) && !near(x, z, canopyR + 150)) { sent.delete(k); post({ type: 'canopy', ox: x, oz: z, tile: null }); }
  }
}

function handle(m: VegRequest): void {
  if (!sel || !memory) return;
  if (m.type === 'heights') sel.set_models(m.heights);
  else if (m.type === 'add') {
    sel.add_chunk(m.key, m.ox, m.oz, m.inst, m.prm, m.cells);
    if (canopyR > 0) {
      centres.set(m.key, [m.ox, m.oz]);
      if (sent.has(m.key) || near(m.ox, m.oz, canopyR)) {
        sent.add(m.key);
        canopyTile(m.ox, m.oz);
        canopyAround(m.ox, m.oz);
      }
    }
    const block = sel.far_block(), emptied = sel.far_emptied();
    if (block === NONE) {
      if (emptied !== NONE) post({ type: 'freed', block: emptied });
      return;
    }
    const n = sel.far_n();
    // its records, one a plant, copied once out of the selector's memory into buffers that travel
    const vf = new Float32Array(n * 4), vb = new Uint8Array(n * 4);
    vf.set(new Float32Array(memory.buffer, sel.far_f_ptr(), n * 4));
    vb.set(new Uint8Array(memory.buffer, sel.far_b_ptr(), n * 4));
    post({ type: 'far', key: m.key, block, start: sel.far_start(), n, ox: sel.far_ox(), oz: sel.far_oz(), vf, vb, emptied: emptied === NONE ? -1 : emptied }, [vf.buffer, vb.buffer]);
  } else if (m.type === 'remove') {
    sel.remove_chunk(m.key);
    const c = centres.get(m.key);
    centres.delete(m.key);
    if (c && sent.delete(m.key)) {
      post({ type: 'canopy', ox: c[0], oz: c[1], tile: null });
      canopyAround(c[0], c[1]);
    }
    const emptied = sel.far_emptied();
    if (emptied !== NONE) post({ type: 'freed', block: emptied });
  } else if (m.type === 'select') {
    const { f, b } = m, p = f.subarray(0, VEG_HEAD_IN);
    // (the hiding: where its view's depths go back; read now, the head is written over below)
    const hideAt = p[57] >= 8 ? p[60] : 0;
    if (canopyR > 0) { camX = p[0]; camZ = p[2]; canopyNear(); }
    let ms = 0;
    let bench: number[] | null = null;
    if (m.runs) {
      const t: number[] = [];
      for (let k = 0; k < m.runs; k++) { const t0 = performance.now(); sel.select(p); t.push(performance.now() - t0); }
      t.sort((x, y) => x - y);
      bench = [t[0], t[t.length >> 1], t[Math.floor(t.length * 0.99)], t[t.length - 1]];
      ms = bench[1];
    } else {
      const t0 = performance.now();
      sel.select(p);
      ms = performance.now() - t0;
    }
    // the lists, each at its place, and the head: one copy each out of the selector's memory
    const total = sel.out_len(), runs = Math.min(sel.ranges_len(), VEG_RUNS);
    if (total) {
      f.set(new Float32Array(memory.buffer, sel.out_f_ptr(), total * 4), VEG_HEAD * 4);
      b.set(new Uint8Array(memory.buffer, sel.out_b_ptr(), total * 4), VEG_HEAD * 4);
    }
    f.set(new Float32Array(memory.buffer, sel.head_ptr(), VEG_HEAD_OUT), 0);
    const hideRows = hideAt > 0 ? f[VEG_H.hide + 1] : 0;
    if (hideRows > 0 && hideAt + VEG_HIDE_W * hideRows <= f.length) f.set(new Float32Array(memory.buffer, sel.hide_ptr(), VEG_HIDE_W * hideRows), hideAt);
    f.set(new Float32Array(memory.buffer, sel.ranges_ptr(), runs * 3), VEG_H.run0);
    f[VEG_H.runs] = runs;
    f[VEG_H.ms] = ms;
    for (let k = 0; k < 4; k++) f[VEG_H.bench + k] = bench ? bench[k] : -1;
    post({ type: 'lists', id: m.id, f, b }, [f.buffer, b.buffer]);
  }
}

// (the textures: src/workers/vegTex.worker.ts, decoded in Rust in a worker of their own since 12 Dec 2026)

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as VegRequest;
  if (m.type === 'init') {
    init().then((wasm) => {
      memory = wasm.memory;
      sel = new Selector(m.caps);
      sel.set_models(m.heights);
      sel.set_shrubs(m.shrubH);
      farVerts = m.farVerts;
      canopyR = m.canopy ?? 0;
      // (a chunk within 4 km of its block's origin: a float there is good to half a millimetre)
      sel.set_far(m.farVerts, m.farPlants, 4000);
      // the impostors' indices: two triangles to every four vertices
      const quads = (m.farPlants * m.farVerts) / 4, index = new Uint16Array(quads * 6);
      for (let k = 0; k < quads; k++) {
        const v = k * 4, o = k * 6;
        index[o] = v; index[o + 1] = v + 1; index[o + 2] = v + 2; index[o + 3] = v; index[o + 4] = v + 2; index[o + 5] = v + 3;
      }
      post({ type: 'ready', index }, [index.buffer]);
      for (const q of queue.splice(0)) handle(q);
    }).catch((err: unknown) => post({ type: 'failed', what: `selector: ${String(err)}` }));
  } else if (m.type === 'textures') {
    // (not here: src/workers/vegTex.worker.ts)
  } else if (!sel) queue.push(m);
  else handle(m);
};
