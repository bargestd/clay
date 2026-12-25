// A model from outside brought down with its maker's own places in its picture kept (Kobina's remesher, its "keep UVs" reduction), for what is
// looked at from two metres: baked onto places of its own (tools/models/stepdown.mjs) every edge of every piece of the picture is a row of small
// teeth there, however large the picture (the fishing boat's roof and window frames, 25 Dec 2026). From the source, as every step is.
//
//   node tools/models/keepuv.mjs <dir> <name> <triangles> [spare u,v]
//
// <name>_src.bin, _nrm.bin, _albedo0, _normal0 and _orm0 are tools/models/source.py's (and shippaint.py's). Out: <name>_own<count>.bin ("ACM1") and
// its pictures as stepdown.mjs names them. `spare`: where in the picture what has a material of its own lies (the lamp's glass).
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { initSync, Remesher } from '../../src/wasm/remesh/remesh_core.js';

const [D, NAME, COUNT, SPARE] = process.argv.slice(2);
const b = readFileSync(`${D}/${NAME}_src.bin`), nv = b.readUInt32LE(4), nt = b.readUInt32LE(8), nb = readFileSync(`${D}/${NAME}_nrm.bin`), own = (d, o, n, T) => new T(d.buffer.slice(d.byteOffset + o, d.byteOffset + o + n * 4));
const P = own(b, 12, nv * 3, Float32Array), U = own(b, 12 + nv * 12, nv * 2, Float32Array), I = own(b, 12 + nv * 20, nt * 3, Uint32Array), M = own(b, 12 + nv * 20 + nt * 12, nt, Uint32Array), N = own(nb, 0, nv * 3, Float32Array);
const spare = (SPARE ?? '0.5,0.5').split(',').map(Number);
for (let t = 0; t < nt; t++) if (M[t]) for (let e = 0; e < 3; e++) U.set(spare, I[t * 3 + e] * 2);
initSync({ module: readFileSync(new URL('../../src/wasm/remesh/remesh_core_bg.wasm', import.meta.url)) });
const R = new Remesher();
R.set_geometry(P, N, U, new Float32Array(0), I, new Uint32Array(nt));
const said = JSON.parse(R.decimate_keep_uv(+COUNT, 40)), [p, n, u, i] = [R.positions(), R.normals(), R.uvs(), R.indices()], head = Buffer.alloc(12), raw = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength), out = `${D}/${NAME}_own${COUNT}`;
head.write('ACM1'); head.writeUInt32LE(p.length / 3, 4); head.writeUInt32LE(i.length, 8);
writeFileSync(`${out}.bin`, Buffer.concat([head, raw(Float32Array.from(p)), raw(Float32Array.from(n)), raw(Float32Array.from(u)), raw(Uint32Array.from(i))]));
for (const [from, to] of [['albedo0', 'color'], ['normal0', 'normal'], ['orm0', 'orm']]) copyFileSync(`${D}/${NAME}_${from}.rgba`, `${out}_${to}.rgba`);
let lo = 9, hi = -9;
for (const v of u) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
console.log(`${NAME}: ${nt} -> ${i.length / 3} triangles, ${p.length / 3} corners, ${(1000 * said.deviation).toFixed(2)} mm off (${(1000 * said.deviationMax).toFixed(1)} at most), its places from ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
