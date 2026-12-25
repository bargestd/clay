// The quad bike's three levels (tools/npc/quad.py) by Kobina's remesher (CLAUDE.md, "Every model from outside goes through the
// remesher"), in triangles, each level from the source itself. His core as it is built for the editor (src/wasm/remesh), in Node.
//   node tools/npc/quadlod.mjs <in.bin> <out.bin> <keep | whole> <triangles>
// in: u32 vertices, triangles; positions f32x3, normals f32x3, uvs f32x2, colours f32x4, indices u32x3, a number a triangle u32.
// keep: the near level. Its creases, its atlas places, its colours and the lines between its parts stay as they are (his Keep UVs reduction), but for
//   that it stops at about 5,400 triangles: a quad is a hundred small tubes, brackets and panels.
// whole: the lower levels. The surface alone, the lines between parts let go; quad.py reads each part and colour off the source again.
// out: u32 vertices, triangles, f32 how far off it is, on the whole and at most (m); keep: the same arrays and normals f32x3 at the end;
// whole: positions, normals, indices.
import { readFileSync, writeFileSync } from 'node:fs';
import { initSync, Remesher } from '../../src/wasm/remesh/remesh_core.js';

const [from, to, how, most] = process.argv.slice(2);
initSync({ module: readFileSync(new URL('../../src/wasm/remesh/remesh_core_bg.wasm', import.meta.url)) });
const b = readFileSync(from), nv = b.readUInt32LE(0), nt = b.readUInt32LE(4), none = new Float32Array(0);
let o = 8;
const take = (T, n) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4)); o += n * 4; return a; };
const pos = take(Float32Array, nv * 3), nrm = take(Float32Array, nv * 3), uv = take(Float32Array, nv * 2), col = take(Float32Array, nv * 4), idx = take(Uint32Array, nt * 3), mat = take(Uint32Array, nt);
const R = new Remesher(), keep = how === 'keep';
// (its own normals near by: its creases are where its maker had them; the lower levels' are made anew at a 40 degree crease)
R.set_geometry(pos, keep ? nrm : none, keep ? uv : none, keep ? col : none, idx, mat);
const said = JSON.parse(keep ? R.decimate_keep_uv(+most, 40) : R.decimate(+most, 40));
if (!keep) R.unwrap(180, 40, 0.001);
const p = R.positions(), n = R.normals(), i = R.indices(), head = Buffer.alloc(16);
head.writeUInt32LE(p.length / 3, 0); head.writeUInt32LE(i.length / 3, 4); head.writeFloatLE(said.deviation, 8); head.writeFloatLE(said.deviationMax, 12);
const parts = keep ? [p, R.uvs(), R.colors(), i, R.tri_materials(), n] : [p, n, i];
writeFileSync(to, Buffer.concat([head, ...parts.map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))]));
console.error(`  quadlod ${how}: ${nt} -> ${i.length / 3} triangles, ${(said.deviation * 1000).toFixed(2)} mm off, ${(said.deviationMax * 1000).toFixed(1)} at most`);
