// The quad bike's middle and far levels (tools/npc/quad.py): its near level's triangles reduced by meshoptimizer to a
// count, or until a surface would move `err` metres, across seams (Permissive) and dropping small loose pieces the error
// allows (Prune). Unlike midlod.mjs (the cars') no edge between parts is held: a quad is a hundred small tubes and
// brackets whose edges alone are thousands of triangles; quad.py gives each kept triangle one part afterwards.
//   node tools/npc/quadlod.mjs <in.bin> <out.bin> <triangles> <err>      (the files as midlod.mjs has them)
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as M } from 'meshoptimizer';

const [inPath, outPath, most, err] = process.argv.slice(2);
await M.ready;
const b = readFileSync(inPath);
let at = 0;
const take = (bytes) => { const s = b.buffer.slice(b.byteOffset + at, b.byteOffset + at + bytes); at += bytes; return s; };
const [n, ni] = new Uint32Array(take(8));
const pos = new Float32Array(take(n * 12)), nrm = new Float32Array(take(n * 12));
const col = new Uint8Array(take(n * 3));
take(n);
at += (4 - (at % 4)) % 4;
const idx = new Uint32Array(take(ni * 4));
const attr = new Float32Array(n * 6);
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { attr[i * 6 + k] = nrm[i * 3 + k]; attr[i * 6 + 3 + k] = col[i * 3 + k] / 255; }
const [out, e] = M.simplifyWithAttributes(idx, pos, 3, attr, 6, [0.05, 0.05, 0.05, 0.15, 0.15, 0.15], null, Number(most) * 3, Number(err), ['ErrorAbsolute', 'Permissive', 'Prune']);
writeFileSync(outPath, Buffer.from(out.buffer, out.byteOffset, out.byteLength));
console.error(`  quadlod: ${ni / 3} -> ${out.length / 3} triangles, ${(e * 1000).toFixed(1)} mm`);
