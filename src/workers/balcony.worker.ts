// The balconies' worker (Kobina, 12 Dec 2026: what can move to Rust and wasm, moves): it holds the parts of the loaded
// chunks (wasm/accra-gen balcony_select.rs) and chooses the instance lists, so the page holds no balcony and walks
// none. A chunk's parts come here as the generation worker made them, through the page untouched ('add'); when the
// camera has moved or the view changed, the page sends the free one of its two buffers with the camera and view in
// `p` ('select') and gets it back holding each mesh's records at its fixed place, the counts beside it.
// What is left on the main thread is WebGL: the upload of the records chosen and the draws.
import init, { BalconySelect } from '../wasm/pkg/accra_gen.js';
import type { WorkerScope } from './protocol';
import type { BalconyAnswer, BalconyRequest } from '../render/balconyWire';

const scope = self as unknown as WorkerScope;
let sel: BalconySelect | null = null;
let memory: WebAssembly.Memory | null = null;
const queue: BalconyRequest[] = [];
const post = (m: BalconyAnswer, t: Transferable[] = []) => scope.postMessage(m, t);

function handle(m: BalconyRequest): void {
  if (!sel || !memory) return;
  if (m.type === 'add') {
    const l = m.lists;
    sel.add(m.key, l[0], l[1], l[2], l[3], l[4], l[5], l[6], m.index);
  } else if (m.type === 'remove') sel.remove(m.key);
  else if (m.type === 'select') {
    const t0 = performance.now();
    sel.set_caps(m.caps);
    const ok = sel.select(m.p);
    const counts = new Uint32Array(6);
    for (let k = 0; k < 6; k++) counts[k] = sel.count(k);
    if (ok) {
      const n = sel.out_len();
      // (each mesh's region at its place: one copy out of the selector's memory, as far as the last region's records)
      let end = 0, at = 0;
      for (let k = 0; k < 6; k++) { if (counts[k]) end = at + counts[k] * 16; at += m.caps[k] * 16; }
      if (end > 0 && end <= n && end <= m.f.length) m.f.set(new Float32Array(memory.buffer, sel.out_ptr(), end));
    }
    post({ type: 'lists', id: m.id, ok, counts, balconies: sel.balconies(), ms: performance.now() - t0, f: m.f }, [m.f.buffer]);
  } else if (m.type === 'near') {
    post({ type: 'near', id: m.id, list: sel.near(m.x, m.y, m.r) });
  }
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as BalconyRequest;
  if (m.type === 'init') {
    init().then((wasm) => {
      memory = wasm.memory;
      sel = new BalconySelect();
      for (const q of queue.splice(0)) handle(q);
    }).catch((err: unknown) => post({ type: 'failed', what: String(err) }));
  } else if (!sel) queue.push(m);
  else handle(m);
};
