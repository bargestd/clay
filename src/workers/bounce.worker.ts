// The rooms' light traced (wasm/accra-bounce): the scene once, then a room's lamps, some paths at a time so what is seen settles as it goes and a
// lamp moved meanwhile stops the trace it made useless. Never in a frame.
import init, { Job, Tracer } from '../wasm/bounce/accra_bounce.js';

export interface SceneMesh { pos: Float32Array; index: Uint32Array; mat: Float32Array; rgb: Float32Array; when: number }
export type BounceIn = { scene: SceneMesh[] } | { trace: number; run: number; room: Float32Array; n: [number, number, number]; inset: number; defs: Float32Array; keys: Float32Array; doors: boolean; paths: number }
  | { stop: number } | { propose: number; at: [number, number, number] };
export type BounceOut = { room: number; run: number; shut: number; keys: Float32Array; data: Float32Array; paths: number; of: number; ms: number } | { propose: number; box: Float32Array };

const ready = init(), post = (m: BounceOut, t: Transferable[] = []): void => (self as unknown as Worker).postMessage(m, t);
let tracer: Tracer | null = null;
/** the run each room is on */
const now = new Map<number, number>();
let line = ready.then(() => undefined as void);
const breath = (): Promise<void> => new Promise((d) => { setTimeout(d, 0); });

self.onmessage = (e: MessageEvent<BounceIn>): void => {
  const m = e.data;
  if ('stop' in m) { now.set(m.stop, -1); return; }
  if ('trace' in m) now.set(m.trace, m.run);
  line = line.then(async () => {
    if ('scene' in m) {
      tracer?.free();
      tracer = new Tracer(new Float32Array(0), new Float32Array(0), new Uint8Array(0));
      for (const s of m.scene) tracer.add(s.pos, s.index, s.mat, s.rgb, s.when);
      tracer.ready();
    } else if ('propose' in m) post({ propose: m.propose, box: tracer?.propose(...m.at, 60) ?? new Float32Array(6) });
    else if ('trace' in m && tracer) {
      const t0 = performance.now(), r = m.room, job = new Job(r, ...m.n, m.inset, m.defs, 10);
      // (both ways of the doors a step each in turn: neither is seen half done)
      for (let k = 0; k < m.paths;) {
        const more = k < 32 ? 32 : Math.min(64, m.paths - k);
        for (let shut = 0; shut < (m.doors ? 2 : 1); shut++) {
          job.run(tracer, shut, more);
          await breath();
          if (now.get(m.trace) !== m.run) { job.free(); return; }
        }
        k += more;
        if (k === 32 || k >= m.paths || (k / 32) % 4 === 0) for (let shut = 0; shut < (m.doors ? 2 : 1); shut++) {
          const data = job.out(shut);
          post({ room: m.trace, run: m.run, shut, keys: m.keys, data, paths: k, of: m.paths, ms: performance.now() - t0 }, [data.buffer as ArrayBuffer]);
        }
      }
      job.free();
    }
  }).catch((err: unknown) => { console.error('room light', err); });
};
