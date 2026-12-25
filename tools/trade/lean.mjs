// The selling points' goods taken down by Kobina's remesher, 23 Dec 2026 (Kobina: "we need to remesh these meshes and reduce tri
// count by a lot"; "use the remesher tool"): his Keep UVs reduction (keepuv.rs: edges collapsed where the shape changes least, the
// openings, the seams of the UVs and of the normals and the materials kept), as few triangles as stay within a distance of the
// mesh it was. His core as it is built for the editor (src/wasm/remesh), run in Node by tools/trade/pack.py `lean`:
//
//   node tools/trade/lean.mjs <in.bin> <out.bin>
//
// in: u32 meshes; each u32 vertices, triangles, f32 how far off it may be (m), then positions f32x3, normals f32x3, uvs f32x2,
// colours f32x4, indices u32x3, a number a triangle u32 (two of different numbers are never joined). out: u32 meshes; each u32
// vertices, triangles, f32 how far off it is, on the whole and at most, then the same arrays.
import { readFileSync, writeFileSync } from 'node:fs';
import { initSync, Remesher } from '../../src/wasm/remesh/remesh_core.js';

const [from, to] = process.argv.slice(2);
initSync({ module: readFileSync(new URL('../../src/wasm/remesh/remesh_core_bg.wasm', import.meta.url)) });
const b = readFileSync(from), out = [];
let o = 4;
const u32 = () => (o += 4, b.readUInt32LE(o - 4)), take = (T, n) => (o += n * 4, new T(b.buffer.slice(b.byteOffset + o - n * 4, b.byteOffset + o)));
const words = (...v) => { const w = Buffer.alloc(v.length * 4); v.forEach((x, i) => (Number.isInteger(x) ? w.writeUInt32LE(x, i * 4) : w.writeFloatLE(x, i * 4))); return w; };
for (let left = b.readUInt32LE(0); left--;) {
  const nv = u32(), nt = u32(), off = (o += 4, b.readFloatLE(o - 4));
  const pos = take(Float32Array, nv * 3), nrm = take(Float32Array, nv * 3), uv = take(Float32Array, nv * 2), col = take(Float32Array, nv * 4), idx = take(Uint32Array, nt * 3), mat = take(Uint32Array, nt);
  const down = (n) => {
    const R = new Remesher();
    try {
      R.set_geometry(pos, nrm, uv, col, idx, mat);
      const said = JSON.parse(R.decimate_keep_uv(n, 40)), tri = R.indices(), m = R.tri_materials();
      return { mean: said.deviation ?? 0, most: said.deviationMax ?? 0, pos: R.positions(), nrm: R.normals(), uv: R.uvs(), col: R.colors(), tri, mat: m.length ? m : new Uint32Array(tri.length / 3).fill(mat[0]) };
    } finally { R.free(); }
  };
  // (the fewest that stay within `off`: halving the step, eight tries)
  let best = null;
  for (let lo = Math.max(8, nt * 0.05), hi = nt, k = 0; k < 9; k++) {
    const n = Math.round(k ? (lo + hi) / 2 : lo), m = down(n);
    if (m.most <= off && m.col.length === m.pos.length / 3 * 4) { if (!best || m.tri.length < best.tri.length) best = m; hi = n; } else lo = n;
  }
  best ??= { mean: 0, most: 0, pos, nrm, uv, col, tri: idx, mat };
  out.push(words(best.pos.length / 3, best.tri.length / 3), Buffer.from(new Float32Array([best.mean, best.most]).buffer), ...[best.pos, best.nrm, best.uv, best.col, best.tri, best.mat].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)));
}
writeFileSync(to, Buffer.concat([words(b.readUInt32LE(0)), ...out]));
