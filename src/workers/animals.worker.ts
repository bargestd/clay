// The animals' own worker: what each does, its pose and level are worked out in wasm/accra-animals; the page
// (src/animals/animals.ts) sends a buffer with the camera and gets it back with lists ready for the GPU.
import type { AnimalReply, AnimalRequest } from '../animals/wire';
import { IN, OUT_AT } from '../animals/wire';
import { TouchOut, type TouchKernel } from '../shore/touch';

interface Wasm extends TouchKernel {
  memory: WebAssembly.Memory;
  doubles(n: number): number; floats(n: number): number;
  start(cap: number, reach: number, bias: number, x0: number, z0: number): void; model(kind: number, nb: number): void;
  ride(): void; people(n: number): void; hold(l: number): void; add(n: number): void; remove(id: number): void; corners(n: number): void; ground_changed(): void; freeze(on: number): void;
  frame(): number; frame_len(): number; areas(n: number): void; came(): number; came_len(): number;
}
const ready = fetch(new URL('../wasm/animals/accra_animals.wasm', import.meta.url)).then((r) => r.arrayBuffer()).then((b) => WebAssembly.instantiate(b, {})).then((m) => m.instance.exports as unknown as Wasm);
/** the marks their feet leave, for the shore's worker (Quality.shorePrints) */
const touch = new TouchOut();
const post = (r: AnimalReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

self.onmessage = (ev: MessageEvent<AnimalRequest>) => {
  const m = ev.data;
  void ready.then((w) => {
    switch (m.type) {
      case 'start':
        w.start(m.cap, m.reach, m.bias, m.x0, m.z0);
        for (const q of m.models) { const p = w.floats(q.f.length); new Float32Array(w.memory.buffer, p, q.f.length).set(q.f); w.model(q.kind, q.nb); if (q.ride) { new Float32Array(w.memory.buffer, w.floats(6), 6).set(q.ride); w.ride(); } }
        break;
      case 'hold': w.hold(m.level); break;
      case 'people': { const p = w.floats(m.v.length); new Float32Array(w.memory.buffer, p, m.v.length).set(m.v); w.people(m.v.length); break; }
      case 'add': for (const r of m.recs) { const p = w.doubles(r.length); new Float64Array(w.memory.buffer, p, r.length).set(r); w.add(r.length); } break;
      case 'remove': for (const id of m.ids) w.remove(id); break;
      case 'corners': { const p = w.floats(m.v.length); new Float32Array(w.memory.buffer, p, m.v.length).set(m.v); w.corners(m.v.length / 3); break; }
      case 'ground': w.ground_changed(); break;
      case 'touch': touch.set(m, w); break;
      case 'areas': { const p = w.doubles(m.data.length); new Float64Array(w.memory.buffer, p, m.data.length).set(m.data); w.areas(m.data.length); break; }
      case 'freeze': w.freeze(m.on ? 1 : 0); break;
      case 'frame': {
        const t0 = performance.now(), d = new Float64Array(m.buf, 0, IN), f = new Float32Array(m.buf), ox = d[5], oz = d[6];
        const i = w.doubles(IN);
        new Float64Array(w.memory.buffer, i, IN).set(d);
        const p = w.frame(), n = Math.min(w.frame_len(), f.length - OUT_AT);
        f.set(new Float32Array(w.memory.buffer, p, n), OUT_AT);
        d[0] = ox; d[1] = oz;
        post({ type: 'frame', buf: m.buf, ms: performance.now() - t0 }, [m.buf]);
        touch.send(w, w.memory);
        const k = w.came_len(); if (k) post({ type: 'came', v: new Float32Array(w.memory.buffer, w.came(), k).slice() });
        break;
      }
    }
  }).catch((e: unknown) => post({ type: 'error', message: e instanceof Error ? e.message : String(e) }));
};
