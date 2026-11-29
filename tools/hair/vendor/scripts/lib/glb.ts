/**
 * Minimal glTF-binary reader for the bake scripts: reads every triangle primitive
 * in the default scene, applies node transforms, and returns one indexed mesh in
 * world space. Only what a static head needs: POSITION and indices.
 */
import { readFileSync } from 'node:fs';

export interface GlbMesh {
  positions: Float32Array;
  indices: Uint32Array;
}

interface Accessor { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }
interface BufferView { byteOffset?: number; byteStride?: number }
interface Node { children?: number[]; mesh?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }
interface Gltf {
  accessors: Accessor[];
  bufferViews: BufferView[];
  meshes: { primitives: { attributes: Record<string, number>; indices?: number; mode?: number }[] }[];
  nodes: Node[];
  scenes: { nodes: number[] }[];
  scene?: number;
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const READ: Record<number, [number, (dv: DataView, o: number) => number]> = {
  5121: [1, (dv, o) => dv.getUint8(o)],
  5123: [2, (dv, o) => dv.getUint16(o, true)],
  5125: [4, (dv, o) => dv.getUint32(o, true)],
  5126: [4, (dv, o) => dv.getFloat32(o, true)],
};

type Mat4 = number[]; // column-major

function mul(a: Mat4, b: Mat4): Mat4 {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

function localMatrix(n: Node): Mat4 {
  if (n.matrix) return n.matrix.slice();
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

export function readGlb(path: string | URL): GlbMesh {
  const file = readFileSync(path);
  const dv = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb file');
  const jsonLength = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + jsonLength))) as Gltf;
  const binStart = 20 + jsonLength + 8;
  const bin = new DataView(file.buffer, file.byteOffset + binStart, file.byteLength - binStart);

  const read = (index: number): number[] => {
    const a = gltf.accessors[index];
    const view = gltf.bufferViews[a.bufferView];
    const n = COMPONENTS[a.type];
    const [size, get] = READ[a.componentType];
    const stride = view.byteStride ?? n * size;
    const base = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out: number[] = [];
    for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out.push(get(bin, base + i * stride + c * size));
    return out;
  };

  const positions: number[] = [];
  const indices: number[] = [];
  const visit = (ni: number, parent: Mat4) => {
    const node = gltf.nodes[ni];
    const m = mul(parent, localMatrix(node));
    if (node.mesh !== undefined) {
      for (const prim of gltf.meshes[node.mesh].primitives) {
        if ((prim.mode ?? 4) !== 4) continue;
        const base = positions.length / 3;
        const p = read(prim.attributes.POSITION);
        for (let i = 0; i < p.length; i += 3) {
          const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
          positions.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        }
        const idx = prim.indices !== undefined ? read(prim.indices) : p.map((_, i) => i).filter((i) => i < p.length / 3);
        for (const i of idx) indices.push(base + i);
      }
    }
    for (const c of node.children ?? []) visit(c, m);
  };
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const n of gltf.scenes[gltf.scene ?? 0].nodes) visit(n, identity);
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
