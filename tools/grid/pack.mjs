// The big transformers' bodies as the grid's kernel takes them (wasm/accra-grid gear.rs Body): the levels picked off the remesher's
// steps (tools/models/stepdown.mjs; docs/research/power-grid has the sheets), their triangles' materials read back from the flat
// colours tools/grid/equip.py gave them, corners that are the same welded (no pictures ship, so no uvs).
//   node tools/grid/pack.mjs <the steps' folder> [public/grid/gear.bin]
// Out: "ACG2", then for each body its near level, its near cut (past the first tenth of the near reach) and its middle level: vertices, indices (u32), metres a step (f32), then 10 bytes a
// vertex (i16 place, i8 normal, u8 material), padded to 4, then u16 indices, padded to 4.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const [dir, out = 'public/grid/gear.bin'] = process.argv.slice(2);
/** 0: none; the middle of the fan-cooled one is boxes made in Rust, as nothing under 15,000 kept its fans whole */
const PICK = [['txfins', 15000, 9000, 3700], ['txfans', 21000, 10000, 0]];
const COLOURS = [[0, 150, 160, 165], [1, 235, 235, 240], [2, 110, 45, 25], [4, 60, 110, 160], [9, 70, 150, 70]];
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
function level(name, count) {
  if (!count) return Buffer.alloc(12);
  const b = readFileSync(`${dir}/${name}_${count}.bin`), nv = b.readUInt32LE(4), ni = b.readUInt32LE(8);
  let o = 12;
  const take = (T, n) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4)); o += n * 4; return a; };
  const p = take(Float32Array, nv * 3), n = take(Float32Array, nv * 3), t = take(Float32Array, nv * 2), idx = take(Uint32Array, ni), px = readFileSync(`${dir}/${name}_${count}_color.rgba`), w = Math.sqrt(px.length / 4);
  const q = p.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 32767, seen = new Map(), verts = [], ix = [];
  // (its normals made again from its faces, creased at 35 degrees: the remesher's own round a tank's corner off and leave the edge to a
  // baked picture, which does not ship)
  const spot = new Map(), at = new Uint32Array(nv), face = [], round = [];
  for (let a = 0; a < nv; a++) { const key = [0, 1, 2].map((d) => Math.round(p[a * 3 + d] / q)).join(); if (!spot.has(key)) { spot.set(key, spot.size); round.push([]); } at[a] = spot.get(key); }
  for (let k = 0; k < ni; k += 3) {
    const [a, b2, c2] = [0, 1, 2].map((e) => idx[k + e] * 3), u = [0, 1, 2].map((d) => p[b2 + d] - p[a + d]), v = [0, 1, 2].map((d) => p[c2 + d] - p[a + d]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    face.push([...f, Math.hypot(...f)]);
    for (let e = 0; e < 3; e++) round[at[idx[k + e]]].push(k / 3);
  }
  const normal = (k, a) => { const f = face[k], s = [0, 0, 0]; if (f[3] < 1e-12) return [n[a * 3], n[a * 3 + 1], n[a * 3 + 2]]; for (const j of round[at[a]]) { const g = face[j]; if (g[3] > 1e-12 && (f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / (f[3] * g[3]) > 0.819) for (let d = 0; d < 3; d++) s[d] += g[d]; } const l = Math.hypot(...s) || 1; return s.map((x) => x / l); };
  for (let k = 0; k < ni; k += 3) {
    const [i, j, l] = idx.subarray(k, k + 3), u = (t[i * 2] + t[j * 2] + t[l * 2]) / 3, v = (t[i * 2 + 1] + t[j * 2 + 1] + t[l * 2 + 1]) / 3, c = (Math.min(w - 1, v * w | 0) * w + Math.min(w - 1, u * w | 0)) * 4;
    const mat = COLOURS.map((m) => [Math.hypot(px[c] - m[1], px[c + 1] - m[2], px[c + 2] - m[3]), m[0]]).sort((a, z) => a[0] - z[0])[0][1], tri = [];
    for (const a of [i, j, l]) {
      const own = normal(k / 3, a);
      const e = [0, 1, 2].map((d) => Math.round(p[a * 3 + d] / q)).concat([0, 1, 2].map((d) => Math.round(own[d] * 15) * 8)).concat(mat), key = e.join();
      if (!seen.has(key)) { seen.set(key, verts.length); verts.push(e); }
      tri.push(seen.get(key));
    }
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) ix.push(...tri);
  }
  if (verts.length > 65535) throw new Error(`${name} ${count}: ${verts.length} corners`);
  const h = Buffer.alloc(12), vb = Buffer.alloc(verts.length * 10);
  h.writeUInt32LE(verts.length, 0); h.writeUInt32LE(ix.length, 4); h.writeFloatLE(q, 8);
  verts.forEach((e, k) => { for (let d = 0; d < 3; d++) { vb.writeInt16LE(e[d], k * 10 + d * 2); vb.writeInt8(e[3 + d], k * 10 + 6 + d); } vb.writeUInt8(e[6], k * 10 + 9); });
  const by = {}; for (let k = 0; k < ix.length; k += 3) by[verts[ix[k]][6]] = (by[verts[ix[k]][6]] ?? 0) + 1;
  console.log(`${name} ${count}: ${ix.length / 3} triangles, ${verts.length} corners (${nv} before)`, by);
  return Buffer.concat([h, pad(vb), pad(Buffer.from(new Uint16Array(ix).buffer))]);
}
const all = Buffer.concat([Buffer.from('ACG2'), ...PICK.flatMap(([n, ...at]) => at.map((c) => level(n, c)))]);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, all);
console.log(out, all.length, 'bytes');
