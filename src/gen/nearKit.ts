// A bar's fittings read in a generation worker: one call a file into the kernel (wasm/accra-gen/src/nearkit.rs, which
// says what a file holds; tools/hero/nearpack.mjs writes them), its lists copied out of the kernel's memory once, to be
// handed over to the page (src/render/nearKits.ts).
import { NearKit, wasm_memory } from '../wasm/pkg/accra_gen.js';

/** a bar's fittings as one mesh: a position is whole steps of `step` metres from (`x`, the model's ground `g0`, `z`),
 *  its own middle in the model's frame */
export interface NearKitMesh {
  /** x, y, z and nothing, 16 bits each */
  pos: Int16Array;
  /** x, y, z and nothing, a signed byte each */
  nrm: Int8Array;
  /** two half floats */
  uv: Uint16Array;
  /** aCol, aPbr (src/render/heroMaterial.ts); aPbr's third byte is kept for the bar's lamps (255: none; nearkit.rs) */
  col: Uint8Array;
  pbr: Uint8Array;
  idx: Uint16Array | Uint32Array;
  /** how many of the indices, from the first, are what shows from afar (signs, rails, poles) */
  far: number;
  x: number; z: number; step: number;
  g0: number;
  genMs: number;
}

/** the unzipped `file` as a mesh, the model's ground level being `g0`; null where it is not such a file. The kernel must
 *  be up (gen.worker.ts waits for it) */
export function readNearKit(file: ArrayBuffer, g0: number): NearKitMesh | null {
  const t0 = performance.now(), k = NearKit.read(new Uint8Array(file));
  if (!k) return null;
  // (the memory as it is after the call, which may have grown it)
  const m = (wasm_memory() as WebAssembly.Memory).buffer as ArrayBuffer, n = k.verts(), i = k.indices();
  const out: NearKitMesh = {
    pos: new Int16Array(m, k.pos_ptr(), n * 4).slice(), nrm: new Int8Array(m, k.nrm_ptr(), n * 4).slice(), uv: new Uint16Array(m, k.uv_ptr(), n * 2).slice(),
    col: new Uint8Array(m, k.col_ptr(), n * 4).slice(), pbr: new Uint8Array(m, k.pbr_ptr(), n * 4).slice(),
    idx: (k.short() ? new Uint16Array(m, k.idx_ptr(), i) : new Uint32Array(m, k.idx_ptr(), i)).slice(),
    far: k.far(), x: k.x(), z: k.z(), step: k.step(), g0, genMs: 0,
  };
  k.free();
  out.genMs = performance.now() - t0;
  return out;
}

/** the mesh's buffers, to hand over to the page */
export const nearKitTransfer = (m: NearKitMesh | null): ArrayBufferLike[] => (m ? [m.pos.buffer, m.nrm.buffer, m.uv.buffer, m.col.buffer, m.pbr.buffer, m.idx.buffer] : []);
