// The roads' crack networks, grown and baked once after the road textures are in (src/render/crackNet.ts, which
// starts this worker and ends it when the texture is back). Each tile is grown in slices of some 400 000 cells looked
// at (16 to 28 ms on the M3 when the machine is quiet; up to 100 by the clock while the city's other workers hold
// the cores), the worker free between them; then baked straight into the atlas in wasm (8 to 45 ms a tile), which comes back here once,
// transferred.
import init, { Atlas, CrackJob } from '../wasm/cracks/accra_cracks.js';
import type { CrackNetAnswer } from '../render/crackNet';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;
const BUDGET = 400_000;

scope.onmessage = async (e: MessageEvent<{ w: number; h: number; jobs: { p: number[]; x: number; y: number }[] }>) => {
  const { w, h, jobs } = e.data;
  const t0 = performance.now();
  await init();
  const atlas = new Atlas(w, h);
  let slice = 0, cracks = 0;
  for (const j of jobs) {
    const job = new CrackJob(new Float64Array(j.p));
    for (;;) {
      const s0 = performance.now();
      const done = job.step(BUDGET);
      slice = Math.max(slice, performance.now() - s0);
      if (done) break;
      await new Promise((r) => setTimeout(r, 0));
    }
    const s0 = performance.now();
    atlas.put(job, j.x, j.y);
    slice = Math.max(slice, performance.now() - s0);
    cracks += job.cracks();
    job.free();
  }
  const px = atlas.take();
  atlas.free();
  const a: CrackNetAnswer = { px, ms: performance.now() - t0, slice, cracks };
  scope.postMessage(a, [px.buffer]);
};
