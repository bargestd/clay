// A converted car's middle level from its near one (tools/npc/carpack.py pack): the near level's triangles reduced by
// meshoptimizer until a surface would move more than `err` metres, across its vertices' seams (a crease, a colour's
// edge inside a part: Permissive), with every vertex where two parts meet held, so a lamp, a window or a stripe keeps
// its edge and its colour. Reads what carpack writes and writes back the triangles kept, as indices into its vertices.
//   node tools/npc/midlod.mjs <in.bin> <out.bin> <err>
// in.bin: n, ni (u32); positions (n x 3 f32); normals (n x 3 f32); colours (n x 3 u8); keys (n u8: the part, and the
// wheel's axle above it, so a wheel's edge is held too); the triangles (ni u32). out.bin: the kept triangles (u32).
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as M } from 'meshoptimizer';

const [inPath, outPath, errArg] = process.argv.slice(2);
const err = Number(errArg);
await M.ready;
const b = readFileSync(inPath);
const head = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + 8));
const n = head[0], ni = head[1];
let at = 8;
const take = (bytes) => { const s = b.buffer.slice(b.byteOffset + at, b.byteOffset + at + bytes); at += bytes; return s; };
const pos = new Float32Array(take(n * 12)), nrm = new Float32Array(take(n * 12));
const col = new Uint8Array(take(n * 3)), key = new Uint8Array(take(n));
at += (4 - (at % 4)) % 4;
const idx = new Uint32Array(take(ni * 4));
// (the normal and the colour as the attributes the error counts: a colour's edge costs more than a crease)
const attr = new Float32Array(n * 6);
for (let i = 0; i < n; i++) {
  attr[i * 6] = nrm[i * 3]; attr[i * 6 + 1] = nrm[i * 3 + 1]; attr[i * 6 + 2] = nrm[i * 3 + 2];
  attr[i * 6 + 3] = col[i * 3] / 255; attr[i * 6 + 4] = col[i * 3 + 1] / 255; attr[i * 6 + 5] = col[i * 3 + 2] / 255;
}
// held: a vertex standing where a vertex of another part (or wheel) stands, or in a triangle of two
const lock = new Uint8Array(n), place = new Map();
const where = (i) => `${pos[i * 3].toFixed(4)},${pos[i * 3 + 1].toFixed(4)},${pos[i * 3 + 2].toFixed(4)}`;
for (let i = 0; i < n; i++) {
  const k = where(i), s = place.get(k);
  if (s === undefined) place.set(k, key[i]); else if (s !== key[i]) place.set(k, -1);
}
for (let i = 0; i < n; i++) if (place.get(where(i)) === -1) lock[i] = 1;
for (let t = 0; t < ni; t += 3) {
  const a = idx[t], c = idx[t + 1], d = idx[t + 2];
  if (key[a] !== key[c] || key[c] !== key[d]) lock[a] = lock[c] = lock[d] = 1;
}
const [out] = M.simplifyWithAttributes(idx, pos, 3, attr, 6, [0.25, 0.25, 0.25, 1, 1, 1], lock, 0, err, ['ErrorAbsolute', 'Permissive']);
writeFileSync(outPath, Buffer.from(out.buffer, out.byteOffset, out.byteLength));
