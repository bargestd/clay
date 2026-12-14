// Adam's WebGPU kernel bench (plan item 5, 14 Dec 2026): the page only spawns the bench workers and hands their
// answers to the tool that drives it (tools/human/scale/gpukernel.mjs). Each worker has its own WebGPU device; the
// same workers are also spawned inside the street-life playground by the tool, so the frame's own GPU work runs beside
// them. window.__gk.floor(args): the round trip of a trivial compute job (gpukernel/floor.worker.ts).
const note = document.getElementById('note')!;
const run = <T,>(worker: Worker, msg: unknown): Promise<T> => new Promise((resolve, reject) => {
  worker.onmessage = (e) => { resolve(e.data as T); worker.terminate(); };
  worker.onerror = (e) => { reject(new Error(e.message)); worker.terminate(); };
  worker.postMessage(msg);
});
(window as unknown as { __gk: unknown }).__gk = {
  floor: (args: { bytes: number[]; reps: number; gapMs?: number }) => run(new Worker(new URL('./gpukernel/floor.worker.ts', import.meta.url), { type: 'module' }), args),
};
note.textContent = `ready; WebGPU ${'gpu' in navigator ? 'present' : 'missing'}`;
