// What a WebGPU job costs before its kernel does anything (Adam at scale, plan item 5: the WebGPU kernel, 14 Dec
// 2026): a worker's own device, a trivial compute pass writing `bytes`, copied to a mappable buffer, mapAsync, the
// bytes copied out: the round trip every compute offload pays to get its answer back to a worker. Cold (the first,
// with the pipeline made) and warm (the median of `reps`). The page that spawns it decides what runs beside it.
//   message { bytes: number[]; reps: number; gapMs?: number } -> { rows: { bytes, coldMs, warm: {p50,p90,max} }[], deviceMs, adapter }

/** GPUMapMode.READ (the repo's WebGPU declarations, webgpu-flags.d.ts, have no GPUMapMode) */
const MAP_READ = 1;
const WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> out: array<f32>;
@group(0) @binding(1) var<uniform> u: vec4f;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&out)) { return; }
  out[i] = f32(i) * u.x + u.y;
}`;

const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

self.onmessage = async (ev: MessageEvent<{ bytes: number[]; reps: number; gapMs?: number }>) => {
  const { bytes, reps, gapMs = 0 } = ev.data;
  const t0 = performance.now();
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) { postMessage({ error: 'no WebGPU adapter' }); return; }
  const device = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize, maxBufferSize: adapter.limits.maxBufferSize } });
  const deviceMs = performance.now() - t0;
  const rows = [];
  const uni = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const u = new Float32Array(4);
  for (const n of bytes) {
    const size = Math.max(4, Math.ceil(n / 4) * 4);
    const c0 = performance.now();
    const pipe = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code: WGSL }), entryPoint: 'main' } });
    const out = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const bind = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: out } }, { binding: 1, resource: { buffer: uni } }] });
    const host = new Float32Array(size / 4);
    const once = async (k: number) => {
      u[0] = 1 + k; u[1] = k;
      device.queue.writeBuffer(uni, 0, u);
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setPipeline(pipe); pass.setBindGroup(0, bind); pass.dispatchWorkgroups(Math.ceil(size / 4 / 64));
      pass.end();
      enc.copyBufferToBuffer(out, 0, read, 0, size);
      device.queue.submit([enc.finish()]);
      await read.mapAsync(MAP_READ);
      host.set(new Float32Array(read.getMappedRange()));
      read.unmap();
    };
    await once(0);
    const coldMs = performance.now() - c0;
    const warm: number[] = [];
    for (let k = 1; k <= reps; k++) {
      if (gapMs) await wait(gapMs);
      const s = performance.now();
      await once(k);
      warm.push(performance.now() - s);
    }
    const last = host.length - 1;
    if (host[last] !== Math.fround(last * (1 + reps) + reps)) rows.push({ bytes: size, error: `wrong answer ${host[last]}` });
    rows.push({ bytes: size, coldMs: +coldMs.toFixed(3), warm: { p50: pct(warm, 0.5), p90: pct(warm, 0.9), max: pct(warm, 1) } });
    out.destroy(); read.destroy();
  }
  device.destroy();
  postMessage({ rows, deviceMs: +deviceMs.toFixed(2), adapter: adapter.info ? `${adapter.info.vendor} ${adapter.info.architecture}` : '' });
};
