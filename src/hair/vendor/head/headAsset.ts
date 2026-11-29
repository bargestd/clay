/**
 * Compact binary container for the baked head mesh.
 *
 *   u32 magic 'HED1' | u32 vertexCount | u32 indexCount | f32 min[3] | f32 max[3]
 *   u16 position[3 * vertexCount]   (quantized to the bounds)
 *   i8  normal[3] + u8 ao           (4 bytes per vertex)
 *   u32 or u16 index[indexCount]    (u16 when vertexCount < 65536)
 */
export interface HeadAsset {
  positions: Float32Array;
  normals: Float32Array;
  ao: Float32Array;
  indices: Uint32Array | Uint16Array;
}

const MAGIC = 0x31444548; // 'HED1'

export function encodeHeadAsset(asset: HeadAsset): ArrayBuffer {
  const vc = asset.positions.length / 3;
  const ic = asset.indices.length;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < asset.positions.length; i++) {
    min[i % 3] = Math.min(min[i % 3], asset.positions[i]);
    max[i % 3] = Math.max(max[i % 3], asset.positions[i]);
  }
  const wide = vc >= 65536;
  const posBytes = vc * 6, nrmBytes = vc * 4;
  const pad = (n: number) => (n + 3) & ~3;
  const size = 36 + pad(posBytes) + nrmBytes + ic * (wide ? 4 : 2);
  const buf = new ArrayBuffer(pad(size));
  const dv = new DataView(buf);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, vc, true);
  dv.setUint32(8, ic, true);
  for (let a = 0; a < 3; a++) {
    dv.setFloat32(12 + a * 4, min[a], true);
    dv.setFloat32(24 + a * 4, max[a], true);
  }
  const pos = new Uint16Array(buf, 36, vc * 3);
  for (let i = 0; i < vc * 3; i++) {
    const a = i % 3;
    pos[i] = Math.round(((asset.positions[i] - min[a]) / (max[a] - min[a])) * 65535);
  }
  const nrm = new Int8Array(buf, 36 + pad(posBytes), vc * 4);
  const aoBytes = new Uint8Array(buf, 36 + pad(posBytes), vc * 4);
  for (let v = 0; v < vc; v++) {
    for (let a = 0; a < 3; a++) nrm[v * 4 + a] = Math.round(asset.normals[v * 3 + a] * 127);
    aoBytes[v * 4 + 3] = Math.round(asset.ao[v] * 255);
  }
  const off = 36 + pad(posBytes) + nrmBytes;
  if (wide) new Uint32Array(buf, off, ic).set(asset.indices);
  else new Uint16Array(buf, off, ic).set(asset.indices);
  return buf;
}

export function decodeHeadAsset(buf: ArrayBuffer): HeadAsset {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('Not a head asset');
  const vc = dv.getUint32(4, true), ic = dv.getUint32(8, true);
  const min = [0, 1, 2].map((a) => dv.getFloat32(12 + a * 4, true));
  const max = [0, 1, 2].map((a) => dv.getFloat32(24 + a * 4, true));
  const pad = (n: number) => (n + 3) & ~3;
  const q = new Uint16Array(buf, 36, vc * 3);
  const positions = new Float32Array(vc * 3);
  for (let i = 0; i < vc * 3; i++) {
    const a = i % 3;
    positions[i] = min[a] + (q[i] / 65535) * (max[a] - min[a]);
  }
  const nb = new Int8Array(buf, 36 + pad(vc * 6), vc * 4);
  const ab = new Uint8Array(buf, 36 + pad(vc * 6), vc * 4);
  const normals = new Float32Array(vc * 3), ao = new Float32Array(vc);
  for (let v = 0; v < vc; v++) {
    const x = nb[v * 4] / 127, y = nb[v * 4 + 1] / 127, z = nb[v * 4 + 2] / 127;
    const l = Math.hypot(x, y, z) || 1;
    normals[v * 3] = x / l;
    normals[v * 3 + 1] = y / l;
    normals[v * 3 + 2] = z / l;
    ao[v] = ab[v * 4 + 3] / 255;
  }
  const off = 36 + pad(vc * 6) + vc * 4;
  const indices = vc >= 65536 ? new Uint32Array(buf.slice(off, off + ic * 4)) : new Uint16Array(buf.slice(off, off + ic * 2));
  return { positions, normals, ao, indices };
}
