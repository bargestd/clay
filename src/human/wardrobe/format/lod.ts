// A garment level's buffers, HGLD v1 (A2; PROMPT §6, ADR-0018). wardrobe/format.rs reads and writes the same bytes;
// tools/human/wardrobe/checks/a.mjs round-trips them through both sides.
//
// Little-endian. A 64-byte header, then the sections in a fixed order, each starting on a 4-byte boundary (zero
// padded), so every array is a view on the one buffer and the whole level goes to a worker as one transferable:
//
//   0 "HGLD"  4 u16 version (1)  6 u8 anchors K  7 u8 influences
//   8 u32 vertices n  12 u32 triangles t  16 u32 cage vertices cv  20 u32 cage triangles ct
//   24 u32 body triangles bt (the hide mask's bits)  28 u32 correctives c
//   32 u8 level  33 u8 skeleton  34 u16 rigid groups  36 f32 offsetScale  40 f32 detailScale
//   44 u32 the body's check  48 u32 flags  52 u32 bytes (the whole file)  56 u32 0  60 u32 0
//
//   f32 positions[3n], f32 normals[3n], f32 uvs[2n], u32 indices[3t],
//   u16 cageTri[Kn], u16 bary[2Kn], i16 localOffset[3Kn], u16 anchorWeight[Kn], i16 detail[3n],
//   u16 boneIndex[In], f32 boneWeight[In], u8 rigidGroup[n],
//   f32 innerCage[3cv], f32 outerCage[3cv], u32 bodyHideMask[ceil(bt / 32)],
//   then each corrective: u32 bodyCorrectiveId, u32 m, u32 vertexIds[m], f32 deltas[3m]
//
// The binding is 2K + 4K + 6K + 2K + 6 = 62 bytes a vertex at K = 4 (§13.1: at most 64).

import type { GarmentBinding, GarmentLod } from './types';

export const HGLD_VERSION = 1;
/** HGLD flags (ADR-0024): placed by the landmarks (eyewear, §7.11): no anchors, nothing binds it */
export const HGLD_FLAG_PLACED = 1;
/** HGLD flags (20 Dec 2026): the hide mask is a bit a *base vertex* the garment covers, not a bit a triangle of the
 *  body's level (bt its bits): the fitter makes the level's triangles from it (wardrobe_hide_level), so a garment holds
 *  over whatever levels the body is cut to, the Adam window's Levels cuts with it. Every street level's since then; the
 *  editor's own stays by triangle (its mesh is the base's) */
export const HGLD_FLAG_HIDE_VERTICES = 2;
const HEADER = 64;
const pad4 = (x: number) => (x + 3) & ~3;

/** the byte offset of every section, from the header's counts (both sides compute the same) */
export function lodLayout(n: number, t: number, K: number, I: number, cv: number, bt: number, corr: { m: number }[]) {
  let at = HEADER;
  const take = (bytes: number) => { const o = at; at = pad4(at + bytes); return o; };
  const o = {
    positions: take(12 * n), normals: take(12 * n), uvs: take(8 * n), indices: take(12 * t),
    cageTri: take(2 * K * n), bary: take(4 * K * n), localOffset: take(6 * K * n), anchorWeight: take(2 * K * n), detail: take(6 * n),
    boneIndex: take(2 * I * n), boneWeight: take(4 * I * n), rigidGroup: take(n),
    innerCage: take(12 * cv), outerCage: take(12 * cv), bodyHideMask: take(4 * Math.ceil(bt / 32)),
    correctives: [] as number[], bytes: 0,
  };
  for (const c of corr) o.correctives.push(take(8 + 16 * c.m));
  o.bytes = at;
  return o;
}

/** readLod's checks in Rust (clothfit.rs wardrobe_lod_check: [0 none failed, 1 a rigid group, 2 an index, 3 an anchor;
 *  where]), passed by those that have the wasm; without it the TypeScript's own */
export type LodCheck = (rigid: Uint8Array, groups: number, indices: Uint32Array, vertices: number, cageTri: Uint16Array, cageTriangles: number) => Uint32Array;

export function readLod(buf: ArrayBuffer, check?: LodCheck): GarmentLod {
  const dv = new DataView(buf);
  if (buf.byteLength < HEADER || String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'HGLD') throw new Error('garment level: not HGLD');
  const version = dv.getUint16(4, true);
  if (version !== HGLD_VERSION) throw new Error(`garment level: HGLD v${version}, this reads v${HGLD_VERSION}`);
  const K = dv.getUint8(6), I = dv.getUint8(7);
  const n = dv.getUint32(8, true), t = dv.getUint32(12, true), cv = dv.getUint32(16, true), ct = dv.getUint32(20, true);
  const bt = dv.getUint32(24, true), c = dv.getUint32(28, true);
  if (dv.getUint32(52, true) !== buf.byteLength) throw new Error('garment level: its length is not the header\'s');
  // the correctives' lengths are read as they come
  const corrM: { m: number }[] = [];
  let at = lodLayout(n, t, K, I, cv, bt, []).bytes;
  for (let k = 0; k < c; k++) {
    if (at + 8 > buf.byteLength) throw new Error('garment level: correctives run past the end');
    const m = dv.getUint32(at + 4, true);
    corrM.push({ m });
    at = pad4(at + 8 + 16 * m);
  }
  const L = lodLayout(n, t, K, I, cv, bt, corrM);
  if (L.bytes !== buf.byteLength) throw new Error('garment level: its sections do not fill it');
  const f32 = (o: number, len: number) => new Float32Array(buf, o, len);
  const u16 = (o: number, len: number) => new Uint16Array(buf, o, len);
  const i16 = (o: number, len: number) => new Int16Array(buf, o, len);
  const u32 = (o: number, len: number) => new Uint32Array(buf, o, len);
  const lod: GarmentLod = {
    level: dv.getUint8(32), anchors: K, influences: I, skeleton: dv.getUint8(33),
    vertices: n, triangles: t, cageVertices: cv, cageTriangles: ct, bodyTriangles: bt,
    offsetScale: dv.getFloat32(36, true), detailScale: dv.getFloat32(40, true), bodyCheck: dv.getUint32(44, true), flags: dv.getUint32(48, true),
    rigidGroups: dv.getUint16(34, true),
    positions: f32(L.positions, 3 * n), normals: f32(L.normals, 3 * n), uvs: f32(L.uvs, 2 * n), indices: u32(L.indices, 3 * t),
    binding: {
      cageTri: u16(L.cageTri, K * n), bary: u16(L.bary, 2 * K * n), localOffset: i16(L.localOffset, 3 * K * n),
      anchorWeight: u16(L.anchorWeight, K * n), detail: i16(L.detail, 3 * n),
    },
    skin: { boneIndex: u16(L.boneIndex, I * n), boneWeight: f32(L.boneWeight, I * n) },
    rigidGroup: new Uint8Array(buf, L.rigidGroup, n),
    innerCage: f32(L.innerCage, 3 * cv), outerCage: f32(L.outerCage, 3 * cv),
    bodyHideMask: u32(L.bodyHideMask, Math.ceil(bt / 32)),
    correctives: L.correctives.map((o, k) => ({ bodyCorrectiveId: dv.getUint32(o, true), vertexIds: u32(o + 8, corrM[k].m), deltas: f32(o + 8 + 4 * corrM[k].m, 3 * corrM[k].m) })),
  };
  const rigid = lod.rigidGroups;
  if (check) {
    const [what, i] = check(lod.rigidGroup, rigid, lod.indices, n, lod.binding.cageTri, ct);
    if (what === 1) throw new Error(`garment level: vertex ${i} is in rigid group ${lod.rigidGroup[i]} of ${rigid}`);
    if (what === 2) throw new Error(`garment level: index ${i} is past the vertices`);
    if (what === 3) throw new Error(`garment level: anchor ${i} is past the cage`);
    return lod;
  }
  for (let i = 0; i < n; i++) if (lod.rigidGroup[i] > rigid) throw new Error(`garment level: vertex ${i} is in rigid group ${lod.rigidGroup[i]} of ${rigid}`);
  for (let i = 0; i < 3 * t; i++) if (lod.indices[i] >= n) throw new Error(`garment level: index ${i} is past the vertices`);
  for (let i = 0; i < K * n; i++) if (lod.binding.cageTri[i] >= ct) throw new Error(`garment level: anchor ${i} is past the cage`);
  return lod;
}

/** the level as HGLD v1 bytes */
export function writeLod(lod: GarmentLod): Uint8Array {
  const { vertices: n, triangles: t, anchors: K, influences: I, cageVertices: cv, bodyTriangles: bt } = lod;
  const L = lodLayout(n, t, K, I, cv, bt, lod.correctives.map((c) => ({ m: c.vertexIds.length })));
  const out = new Uint8Array(L.bytes), dv = new DataView(out.buffer);
  out.set([72, 71, 76, 68], 0);
  dv.setUint16(4, HGLD_VERSION, true);
  dv.setUint8(6, K); dv.setUint8(7, I);
  dv.setUint32(8, n, true); dv.setUint32(12, t, true); dv.setUint32(16, cv, true); dv.setUint32(20, lod.cageTriangles, true);
  dv.setUint32(24, bt, true); dv.setUint32(28, lod.correctives.length, true);
  dv.setUint8(32, lod.level); dv.setUint8(33, lod.skeleton); dv.setUint16(34, lod.rigidGroups, true);
  dv.setFloat32(36, lod.offsetScale, true); dv.setFloat32(40, lod.detailScale, true);
  dv.setUint32(44, lod.bodyCheck >>> 0, true); dv.setUint32(48, lod.flags >>> 0, true); dv.setUint32(52, L.bytes, true);
  const put = (o: number, a: ArrayBufferView, len: number) => {
    if (a.byteLength !== len) throw new Error(`garment level: a section is ${a.byteLength} bytes, not ${len}`);
    out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), o);
  };
  put(L.positions, lod.positions, 12 * n); put(L.normals, lod.normals, 12 * n); put(L.uvs, lod.uvs, 8 * n); put(L.indices, lod.indices, 12 * t);
  put(L.cageTri, lod.binding.cageTri, 2 * K * n); put(L.bary, lod.binding.bary, 4 * K * n); put(L.localOffset, lod.binding.localOffset, 6 * K * n);
  put(L.anchorWeight, lod.binding.anchorWeight, 2 * K * n); put(L.detail, lod.binding.detail, 6 * n);
  put(L.boneIndex, lod.skin.boneIndex, 2 * I * n); put(L.boneWeight, lod.skin.boneWeight, 4 * I * n); put(L.rigidGroup, lod.rigidGroup, n);
  put(L.innerCage, lod.innerCage, 12 * cv); put(L.outerCage, lod.outerCage, 12 * cv); put(L.bodyHideMask, lod.bodyHideMask, 4 * Math.ceil(bt / 32));
  lod.correctives.forEach((c, k) => {
    const o = L.correctives[k], m = c.vertexIds.length;
    dv.setUint32(o, c.bodyCorrectiveId, true); dv.setUint32(o + 4, m, true);
    put(o + 8, c.vertexIds, 4 * m); put(o + 8 + 4 * m, c.deltas, 12 * m);
  });
  return out;
}

// ---- the binding's quantisation (both sides: wardrobe/format.rs `quantise_binding`)

const UNORM = 65535;
/** the offset and detail scales a binding needs: its largest magnitude over i16's range (never 0) */
export function bindingScales(b: GarmentBinding): { offsetScale: number; detailScale: number } {
  let mo = 0, md = 0;
  for (const x of b.localOffset) mo = Math.max(mo, Math.abs(x));
  for (const x of b.detail) md = Math.max(md, Math.abs(x));
  return { offsetScale: Math.fround(Math.max(mo, 1e-6) / 32767), detailScale: Math.fround(Math.max(md, 1e-6) / 32767) };
}

/** floats to HGLD's integers. Anchor weights are rounded so they sum to exactly 65535 (the largest takes the rest) */
export function quantiseBinding(b: GarmentBinding, K: number, offsetScale: number, detailScale: number): GarmentLod['binding'] {
  const n = b.anchorWeight.length / K;
  const q = {
    cageTri: Uint16Array.from(b.cageTri), bary: new Uint16Array(b.bary.length), localOffset: new Int16Array(b.localOffset.length),
    anchorWeight: new Uint16Array(b.anchorWeight.length), detail: new Int16Array(b.detail.length),
  };
  for (let i = 0; i < b.bary.length; i++) q.bary[i] = Math.min(UNORM, Math.max(0, Math.round(b.bary[i] * UNORM)));
  for (let i = 0; i < b.localOffset.length; i++) q.localOffset[i] = Math.min(32767, Math.max(-32767, Math.round(b.localOffset[i] / offsetScale)));
  for (let i = 0; i < b.detail.length; i++) q.detail[i] = Math.min(32767, Math.max(-32767, Math.round(b.detail[i] / detailScale)));
  for (let v = 0; v < n; v++) {
    let sum = 0, best = 0;
    for (let k = 0; k < K; k++) {
      const w = Math.min(UNORM, Math.max(0, Math.round(b.anchorWeight[v * K + k] * UNORM)));
      q.anchorWeight[v * K + k] = w;
      sum += w;
      if (w > q.anchorWeight[v * K + best]) best = k;
    }
    q.anchorWeight[v * K + best] = Math.max(0, q.anchorWeight[v * K + best] + UNORM - sum);
  }
  return q;
}

export function decodeBinding(lod: GarmentLod): GarmentBinding {
  const b = lod.binding;
  return {
    cageTri: Uint32Array.from(b.cageTri),
    bary: Float32Array.from(b.bary, (x) => x / UNORM),
    localOffset: Float32Array.from(b.localOffset, (x) => x * lod.offsetScale),
    anchorWeight: Float32Array.from(b.anchorWeight, (x) => x / UNORM),
    detail: Float32Array.from(b.detail, (x) => x * lod.detailScale),
  };
}

/** a street level's bytes with its hide kept by base vertex (HGLD_FLAG_HIDE_VERTICES): `covered` packed, 32 a word */
export function hideByVertex(bytes: Uint8Array, covered: Uint32Array): Uint8Array {
  const lod = readLod(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return writeLod({ ...lod, bodyHideMask: covered, bodyTriangles: 32 * covered.length, flags: lod.flags | HGLD_FLAG_HIDE_VERTICES });
}
