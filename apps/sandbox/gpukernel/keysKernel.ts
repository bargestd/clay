// The correctives' skinning on the GPU (Adam at scale, plan item 5: the WebGPU kernel, 14 Dec 2026). prepare_pose's
// costly half (pose.rs make_shapes: 34 keys × every vertex × 8 bones, linear and dual-quaternion blending, their
// difference carried back to the rest by the inverse of the vertex's blended turn) as one compute pass on a worker's
// own WebGPU device, the shapes read back with mapAsync and handed to the Rust poser (api_keys.rs set_key_shapes).
// The keys' poses, the dual quaternions and the shapes' order stay in Rust (pose_keys.rs); the kernel does only the
// per-vertex maths, line for line as make_shapes does it (the same order of sums; the GPU may fuse a multiply-add).
//
// One invocation a (vertex, key); a vertex whose difference is 0.1 mm or more (make_shapes' 1e-8 m²) and whose blended
// turn inverts takes a slot by an atomic counter and writes its key, vertex and offset. The order of the slots is
// the GPU's; set_key_shapes sorts each key's by vertex, as make_shapes lists them.

const WGSL = /* wgsl */ `
struct Params { n: u32, keys: u32, bones: u32, cap: u32 }
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> rest: array<f32>;
@group(0) @binding(2) var<storage, read> skin: array<u32>;
@group(0) @binding(3) var<storage, read> bones: array<f32>;
@group(0) @binding(4) var<storage, read> strength: array<f32>;
@group(0) @binding(5) var<storage, read_write> count: atomic<u32>;
@group(0) @binding(6) var<storage, read_write> outs: array<u32>;

fn q4(o: u32) -> vec4f { return vec4f(bones[o], bones[o + 1u], bones[o + 2u], bones[o + 3u]); }
fn qmul(a: vec4f, b: vec4f) -> vec4f {
  return vec4f(
    a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x;
  let k = id.y;
  if (v >= P.n || k >= P.keys) { return; }
  let x = vec3f(rest[3u * v], rest[3u * v + 1u], rest[3u * v + 2u]);
  let s0 = 16u * v;
  let kb = k * P.bones;
  let first = q4((kb + skin[s0]) * 20u + 12u);
  var l = vec3f(0.0);
  var m0 = vec3f(0.0); var m1 = vec3f(0.0); var m2 = vec3f(0.0);
  var br = vec4f(0.0); var bd = vec4f(0.0);
  for (var j = 0u; j < 8u; j++) {
    let w = bitcast<f32>(skin[s0 + 8u + j]);
    if (w == 0.0) { continue; }
    let o = (kb + skin[s0 + j]) * 20u;
    let g0 = vec3f(bones[o], bones[o + 1u], bones[o + 2u]);
    let g1 = vec3f(bones[o + 3u], bones[o + 4u], bones[o + 5u]);
    let g2 = vec3f(bones[o + 6u], bones[o + 7u], bones[o + 8u]);
    let t = vec3f(bones[o + 9u], bones[o + 10u], bones[o + 11u]);
    // (linear blending: add(o, scale(add(app(g, x), t), w)), app's sums in its order)
    let gx = vec3f(g0.x * x.x + g0.y * x.y + g0.z * x.z, g1.x * x.x + g1.y * x.y + g1.z * x.z, g2.x * x.x + g2.y * x.y + g2.z * x.z);
    l = l + (gx + t) * w;
    m0 = m0 + w * g0; m1 = m1 + w * g1; m2 = m2 + w * g2;
    let r = q4(o + 12u);
    let d = q4(o + 16u);
    let ws = select(w, -w, dot(r, first) < 0.0);
    br = br + ws * r;
    bd = bd + ws * d;
  }
  let nq = sqrt(dot(br, br));
  let br1 = br * (1.0 / nq);
  let bd1 = bd * (1.0 / nq);
  let tq = qmul(bd1, vec4f(-br1.xyz, br1.w));
  let qx = br1.x; let qy = br1.y; let qz = br1.z; let qw = br1.w;
  let r0 = vec3f(1.0 - 2.0 * (qy * qy + qz * qz), 2.0 * (qx * qy - qz * qw), 2.0 * (qx * qz + qy * qw));
  let r1 = vec3f(2.0 * (qx * qy + qz * qw), 1.0 - 2.0 * (qx * qx + qz * qz), 2.0 * (qy * qz - qx * qw));
  let r2 = vec3f(2.0 * (qx * qz - qy * qw), 2.0 * (qy * qz + qx * qw), 1.0 - 2.0 * (qx * qx + qy * qy));
  let dq = vec3f(r0.x * x.x + r0.y * x.y + r0.z * x.z, r1.x * x.x + r1.y * x.y + r1.z * x.z, r2.x * x.x + r2.y * x.y + r2.z * x.z) + 2.0 * tq.xyz;
  let dw = dq - l;
  if (dw.x * dw.x + dw.y * dw.y + dw.z * dw.z < 1e-8) { return; }
  // (inv3: the cofactors, the determinant, the transpose of the cofactors over it)
  let c0 = m1.y * m2.z - m1.z * m2.y;
  let c1 = m1.z * m2.x - m1.x * m2.z;
  let c2 = m1.x * m2.y - m1.y * m2.x;
  let c3 = m0.z * m2.y - m0.y * m2.z;
  let c4 = m0.x * m2.z - m0.z * m2.x;
  let c5 = m0.y * m2.x - m0.x * m2.y;
  let c6 = m0.y * m1.z - m0.z * m1.y;
  let c7 = m0.z * m1.x - m0.x * m1.z;
  let c8 = m0.x * m1.y - m0.y * m1.x;
  let det = m0.x * c0 + m0.y * c1 + m0.z * c2;
  if (abs(det) < 1e-6) { return; }
  let kk = 1.0 / det;
  // (tr of [c0..c8]·kk: rows (c0, c3, c6), (c1, c4, c7), (c2, c5, c8))
  let i0 = vec3f(c0 * kk, c3 * kk, c6 * kk);
  let i1 = vec3f(c1 * kk, c4 * kk, c7 * kk);
  let i2 = vec3f(c2 * kk, c5 * kk, c8 * kk);
  let s = strength[k];
  let out = vec3f(i0.x * dw.x + i0.y * dw.y + i0.z * dw.z, i1.x * dw.x + i1.y * dw.y + i1.z * dw.z, i2.x * dw.x + i2.y * dw.y + i2.z * dw.z) * s;
  let slot = atomicAdd(&count, 1u);
  if (slot >= P.cap) { return; }
  let e = 5u * slot;
  outs[e] = k; outs[e + 1u] = v;
  outs[e + 2u] = bitcast<u32>(out.x); outs[e + 3u] = bitcast<u32>(out.y); outs[e + 4u] = bitcast<u32>(out.z);
}`;

/** what the kernel needs of the Human (accra_human's exports from api_keys.rs) */
export interface KeysHuman {
  prepare_keys(): number;
  keys_rest_ptr(): number;
  keys_bones(): Float32Array;
  keys_strength(): Float32Array;
  keys_bone_count(): number;
  keys_skin(): Uint32Array;
  set_key_shapes(raw: Uint32Array): string;
}

export interface KeysTimes { keys: number; upload: number; gpu: number; set: number; total: number; entries: number }

/** the most entries a person's shapes may have (a body: about 12,400 over its 34 keys); more and the CPU makes them */
const CAP = 65536;
/** GPUMapMode.READ (the repo's WebGPU declarations, webgpu-flags.d.ts, have no GPUMapMode) */
const MAP_READ = 1;
/** where the entries start in the read-back buffer, after the count (a mapped range starts on 8 bytes) */
const AT = 16;

export class GpuKeys {
  private skinBuf: GPUBuffer | null = null;
  private restBuf: GPUBuffer | null = null;
  private bonesBuf: GPUBuffer | null = null;
  private bind: GPUBindGroup | null = null;
  private n = 0;
  private readonly params: GPUBuffer;
  private readonly strengthBuf: GPUBuffer;
  private readonly countBuf: GPUBuffer;
  private readonly outBuf: GPUBuffer;
  private readonly readBuf: GPUBuffer;
  private readonly zero = new Uint32Array(1);
  private readonly p = new Uint32Array(4);

  private constructor(readonly device: GPUDevice, private readonly pipe: GPUComputePipeline) {
    const d = device;
    this.params = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.strengthBuf = d.createBuffer({ size: 256, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.countBuf = d.createBuffer({ size: 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    this.outBuf = d.createBuffer({ size: 20 * CAP, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    this.readBuf = d.createBuffer({ size: AT + 20 * CAP, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  }

  /** a device of the worker's own and the pipeline made; null where WebGPU is missing or fails (the CPU makes them) */
  static async open(): Promise<GpuKeys | null> {
    const gpu = (globalThis.navigator as Navigator | undefined)?.gpu;
    if (!gpu) return null;
    try {
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) return null;
      const device = await adapter.requestDevice();
      const pipe = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code: WGSL }), entryPoint: 'main' } });
      return new GpuKeys(device, pipe);
    } catch {
      return null;
    }
  }

  /** prepare_pose by the GPU: the keys posed in Rust, their skinning here, the shapes given back to Rust. `memory`:
   *  the wasm's memory (the rest is read in place). Times in ms of each part */
  async prepare(h: KeysHuman, memory: WebAssembly.Memory): Promise<KeysTimes> {
    const t0 = performance.now();
    const n = h.prepare_keys();
    const bones = h.keys_bones(), strength = h.keys_strength(), nb = h.keys_bone_count(), keys = strength.length;
    const t1 = performance.now();
    const d = this.device;
    if (!this.skinBuf || n !== this.n) {
      // (the skin is the pack's: sent once a worker, again only if the vertex count changes)
      const skin = h.keys_skin();
      this.skinBuf?.destroy(); this.restBuf?.destroy();
      this.skinBuf = d.createBuffer({ size: skin.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      d.queue.writeBuffer(this.skinBuf, 0, skin);
      this.restBuf = d.createBuffer({ size: 12 * n, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      this.n = n;
      this.bind = null;
    }
    if (!this.bonesBuf || this.bonesBuf.size < bones.byteLength) {
      this.bonesBuf?.destroy();
      this.bonesBuf = d.createBuffer({ size: bones.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      this.bind = null;
    }
    this.bind ??= d.createBindGroup({ layout: this.pipe.getBindGroupLayout(0), entries: [
      { binding: 0, resource: { buffer: this.params } }, { binding: 1, resource: { buffer: this.restBuf! } },
      { binding: 2, resource: { buffer: this.skinBuf } }, { binding: 3, resource: { buffer: this.bonesBuf } },
      { binding: 4, resource: { buffer: this.strengthBuf } }, { binding: 5, resource: { buffer: this.countBuf } },
      { binding: 6, resource: { buffer: this.outBuf } }] });
    d.queue.writeBuffer(this.restBuf!, 0, new Float32Array(memory.buffer, h.keys_rest_ptr(), 3 * n));
    d.queue.writeBuffer(this.bonesBuf, 0, bones);
    d.queue.writeBuffer(this.strengthBuf, 0, strength);
    this.p[0] = n; this.p[1] = keys; this.p[2] = nb; this.p[3] = CAP;
    d.queue.writeBuffer(this.params, 0, this.p);
    d.queue.writeBuffer(this.countBuf, 0, this.zero);
    const enc = d.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(this.pipe);
    pass.setBindGroup(0, this.bind);
    pass.dispatchWorkgroups(Math.ceil(n / 64), keys, 1);
    pass.end();
    enc.copyBufferToBuffer(this.countBuf, 0, this.readBuf, 0, 4);
    // (the entries a body makes, about 12,400, and some room: more than that is read in a second trip)
    const guess = Math.min(CAP, 16384);
    enc.copyBufferToBuffer(this.outBuf, 0, this.readBuf, AT, 20 * guess);
    const t2 = performance.now();
    d.queue.submit([enc.finish()]);
    await this.readBuf.mapAsync(MAP_READ, 0, AT + 20 * guess);
    const count = new Uint32Array(this.readBuf.getMappedRange(0, 4))[0];
    if (count > CAP) { this.readBuf.unmap(); throw new Error(`gpuKeys: ${count} entries, over the ${CAP} kept`); }
    // (the entries handed to Rust straight from the mapped range: one copy, into the wasm's memory)
    let t3: number;
    if (count <= guess) {
      t3 = performance.now();
      h.set_key_shapes(new Uint32Array(this.readBuf.getMappedRange(AT, 20 * count)));
      this.readBuf.unmap();
    } else {
      this.readBuf.unmap();
      const e2 = d.createCommandEncoder();
      e2.copyBufferToBuffer(this.outBuf, 0, this.readBuf, AT, 20 * count);
      d.queue.submit([e2.finish()]);
      await this.readBuf.mapAsync(MAP_READ, AT, 20 * count);
      t3 = performance.now();
      h.set_key_shapes(new Uint32Array(this.readBuf.getMappedRange(AT, 20 * count)));
      this.readBuf.unmap();
    }
    const t4 = performance.now();
    return { keys: t1 - t0, upload: t2 - t1, gpu: t3 - t2, set: t4 - t3, total: t4 - t0, entries: count };
  }

  destroy(): void {
    this.device.destroy();
  }
}
