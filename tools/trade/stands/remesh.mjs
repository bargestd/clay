// Kobina's remesher on a scan that is to lie among the stands' goods, 22 Dec 2026 (Kobina: "if you need to lower tri count
// use the remesher tool"). His core as it is built for the editor (src/wasm/remesh), run in Node:
//
//   node tools/trade/stands/remesh.mjs <dir> <model> <level>:<triangles>:<picture px> ...
//
// <dir>/<model>_src.bin ("ACS1", tools/trade/common.py acs1) and its picture as raw RGBA, square, row 0 first:
// <model>_{albedo,normal,orm}.rgba. For each level, as his editor's Remesh tab does it in triangles (decimate, new UVs, the
// scan's look baked): <model>_<level>.bin ("ACM1", common.py acm1) and <model>_<level>_{color,normal,orm}.rgba.
import { readFileSync, writeFileSync } from 'node:fs';
import init, { Remesher } from '../../../src/wasm/remesh/remesh_core.js';

const [dir, model, ...levels] = process.argv.slice(2);
await init({ module_or_path: readFileSync(new URL('../../../src/wasm/remesh/remesh_core_bg.wasm', import.meta.url)) });
const none = new Float32Array(0);

const b = readFileSync(`${dir}/${model}_src.bin`), nv = b.readUInt32LE(4), nt = b.readUInt32LE(8);
const at = (T, n, o) => new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4));
const pos = at(Float32Array, nv * 3, 12), uv = at(Float32Array, nv * 2, 12 + nv * 12), idx = at(Uint32Array, nt * 3, 12 + nv * 20);

const R = new Remesher();
R.clear_materials();
const tex = ['albedo', 'orm', 'normal'].map((k) => { const d = readFileSync(`${dir}/${model}_${k}.rgba`), s = Math.sqrt(d.length / 4); return R.add_texture(s, s, d, false, 0, 0, 0, 0, 1, 1); });
// (base rgba, metal, rough, emissive, normal's scale, base, rough, normal, emissive and occlusion pictures, alpha mode, cutoff, metal picture)
R.add_material(new Float32Array([1, 1, 1, 1, 1, 1, 0, 0, 0, 1, tex[0], tex[1], tex[2], -1, tex[1], 2, 0.5, tex[1]]));
R.set_geometry(pos, none, uv, none, idx, new Uint32Array(nt));
R.prepare();
for (const l of levels) {
  const [tag, count, px] = l.split(':');
  const dec = JSON.parse(R.decimate(+count, 40));
  R.unwrap(50, 40, 4 / +px);
  R.bake_begin(+px, 4, 1.5);
  while (R.bake_step(64) < 1);
  R.bake_finish(Math.max(4, +px / 128));
  for (const [k, d] of [['color', R.take_color()], ['normal', R.take_normal()], ['orm', R.take_orm()]]) writeFileSync(`${dir}/${model}_${tag}_${k}.rgba`, d);
  const p = R.positions(), n = R.normals(), t = R.uvs(), i = R.indices(), h = Buffer.alloc(12);
  h.write('ACM1'); h.writeUInt32LE(p.length / 3, 4); h.writeUInt32LE(i.length, 8);
  writeFileSync(`${dir}/${model}_${tag}.bin`, Buffer.concat([h, ...[p, n, t, i].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))]));
  console.log(`${model} ${tag}: ${nt} -> ${i.length / 3} triangles, ${p.length / 3} vertices, off by ${(1000 * dec.deviation).toFixed(1)} mm (at most ${(1000 * dec.deviationMax).toFixed(1)})`);
}
