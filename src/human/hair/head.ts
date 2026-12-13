// The hair's head (ADR-0012): what tools/human/hair_head.mjs measured on hm08 for Clay's hair system (src/hair/vendor,
// Kobina's hair project). The styles grow on this one head, in his head space (+X the left, +Y up, +Z forward, the
// cranium's middle near the origin); `fit` takes hm08's base mesh there; the anchors carry the grown hair onto any
// character's head (fit.ts).
export const HAIR_ROOT = '/data/v1/npc/human/hair/';

export interface HairHeadJson {
  version: number;
  base: { file: string; check: number };
  /** hm08's base place -> his head space: scale * p + offset */
  fit: { scale: number; offset: [number, number, number]; scalpRmsMm: number; scalpVertices: number };
  cut: { below: number; y: number; vertices: number };
  field: { cell: number; dims: [number, number, number]; min: [number, number, number] };
  /** hm08 vertex ids whose places carry the hair from the base head onto a character's */
  anchors: number[];
  /** his face kit's landmarks (head/face.ts FACE_LANDMARKS) for this head */
  face: Record<string, number | number[] | number[][]>;
  /** his scalp config's changes for this head */
  scalp: { ears: { y: number; z: number } };
  /** landmarks.py's points: hm08 vertex ids */
  landmarks: Record<string, number>;
  files: Record<string, { bytes: number; sha256: string }>;
}

/** hm08's base place into his head space */
export function toHead(j: HairHeadJson, x: number, y: number, z: number, out: number[] | Float32Array, o = 0): void {
  const s = j.fit.scale, f = j.fit.offset;
  out[o] = s * x + f[0]; out[o + 1] = s * y + f[1]; out[o + 2] = s * z + f[2];
}

/** his head space back to hm08's base place */
export function fromHead(j: HairHeadJson, x: number, y: number, z: number, out: number[] | Float32Array, o = 0): void {
  const s = j.fit.scale, f = j.fit.offset;
  out[o] = (x - f[0]) / s; out[o + 1] = (y - f[1]) / s; out[o + 2] = (z - f[2]) / s;
}

/** hm08's base mesh (tools/human/hbas.py, HBAS v1): positions and the faces' corners (a triangle's fourth 0xFFFF) */
export interface BaseMesh { pos: Float32Array; fv: Uint16Array; n: number; f: number }
export function readBase(buf: ArrayBuffer): BaseMesh {
  const dv = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'HBAS') throw new Error('base.bin: not HBAS');
  const n = dv.getUint32(8, true), f = dv.getUint32(12, true);
  return { pos: new Float32Array(buf.slice(24, 24 + 12 * n)), fv: new Uint16Array(buf.slice(24 + 12 * n, 24 + 12 * n + 8 * f)), n, f };
}

/** the base mesh's triangles (the bake's 0-2 diagonal) and area-weighted vertex normals */
export function baseTriangles(b: BaseMesh): { tri: Uint32Array; normals: Float32Array } {
  const t: number[] = [];
  for (let k = 0; k < b.f; k++) {
    const q = b.fv.subarray(k * 4, k * 4 + 4);
    t.push(q[0], q[1], q[2]);
    if (q[3] !== 0xffff) t.push(q[0], q[2], q[3]);
  }
  const tri = Uint32Array.from(t), nrm = new Float32Array(b.n * 3), p = b.pos;
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, c = tri[i + 1] * 3, d = tri[i + 2] * 3;
    const ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2];
    const vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, c, d]) { nrm[v] += nx; nrm[v + 1] += ny; nrm[v + 2] += nz; }
  }
  for (let v = 0; v < b.n; v++) {
    const l = Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]) || 1;
    nrm[v * 3] /= l; nrm[v * 3 + 1] /= l; nrm[v * 3 + 2] /= l;
  }
  return { tri, normals: nrm };
}
