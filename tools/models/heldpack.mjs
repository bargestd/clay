// The things for the player's hands as the game reads them (src/game/held.ts): the handgun, the rifle and its magazine, the bat and the straight baton, out of
// one pack ("Weapons Pack Lowpoly Pro" by 00amza, CC BY 4.0), each at the lowest count that still looks like its source from a metre (tools/models/stepdown.mjs's
// sheets, 25 Dec 2026). Only the player holds them, always a few metres from the eye: there is no far level to make.
//
//   held.bin       "HLD1", how many meshes, corners and indices in all, metres a unit; of each mesh its first index and how many; then the
//                  places (3 x int16 of that unit, 0), the normals (3 x int8, 0), the uvs (2 x uint16) and the indices (uint16)
//   held.ktx2      their colours, 1024 wide, how rough they are in the fourth channel
//
//   . pipeline/cache/held/run.sh ...  (source.py: worklog moves-share-session.md), stepdown.mjs, then: node tools/models/heldpack.mjs [--out=<dir>]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url).pathname, WORK = `${ROOT}pipeline/cache/held/`, OUT = process.argv.find((a) => a.startsWith('--out='))?.slice(6).replace(/\/?$/, '/') ?? `${ROOT}public/textures/`;
const BASISU = `${ROOT}pipeline/cache/tools/basis_universal/bin/basisu`, L = 1024;
/** (held.ts PART's order) name of the step, its picture's side, where in the layer, and how far its own origin is from the middle of the fist that holds it
 *  (m: ahead, up; the rifle and its magazine were made about the trigger, 8 cm ahead of the grip) */
const MESHES = [['pistol_1000', 512, 0, 0], ['rifle_800', 512, 512, 0, [0.082, 0.02]], ['mag_200', 256, 0, 512, [0.082, 0.02]], ['bat_140', 256, 256, 512], ['baton_150', 256, 512, 512]];
mkdirSync(OUT, { recursive: true });

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(file, px, side) {
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  const head = Buffer.alloc(13), row = side * 4, rows = Buffer.alloc(side * (row + 1)); head.writeUInt32BE(side, 0); head.writeUInt32BE(side, 4); head.set([8, 6, 0, 0, 0], 8);
  for (let y = 0; y < side; y++) px.copy(rows, y * (row + 1) + 1, y * row, (y + 1) * row);
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}

const layer = Buffer.alloc(L * L * 4);
for (let i = 0; i < layer.length; i += 4) layer.set([40, 40, 42, 120], i);
const verts = [[], [], []], index = [], runs = [];
let nv = 0;
const boxes = MESHES.map(([n, , , , o = [0, 0]]) => { const b = readFileSync(`${WORK}${n}.bin`), v = b.readUInt32LE(4); let m = 0; for (let i = 0; i < v * 3; i++) m = Math.max(m, Math.abs(b.readFloatLE(12 + i * 4) + (o[i % 3] ?? 0))); return m; }), unit = Math.max(...boxes) / 32767;
for (const [name, side, x0, y0, off = [0, 0]] of MESHES) {
  const b = readFileSync(`${WORK}${name}.bin`), n = b.readUInt32LE(4), ni = b.readUInt32LE(8), c = readFileSync(`${WORK}${name}_color.rgba`), s = Math.sqrt(c.length / 4);
  if (b.toString('latin1', 0, 4) !== 'ACM1' || s !== side) throw new Error(`${name}: ${s} wide`);
  // (the pack has no roughness: wood is brown and dull, bright steel is worn smooth, black is parkerised or rubber)
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const i = (y * side + x) * 4, r = c[i], g = c[i + 1], d = c[i + 2], light = (r + g + d) / 765, brown = r > d * 1.25 && r - d > 14;
    layer.set([r, g, d, Math.round(255 * (brown ? 0.6 : 0.62 - 0.3 * Math.min(1, light / 0.5)))], ((y0 + y) * L + x0 + x) * 4);
  }
  const at = (o, i, e) => b.readFloatLE(12 + o * n * 4 + i * (o < 6 ? 12 : 8) + e * 4), places = Buffer.alloc(n * 8), normals = Buffer.alloc(n * 4), uvs = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    for (let e = 0; e < 3; e++) { places.writeInt16LE(Math.round((at(0, i, e) + (off[e] ?? 0)) / unit), i * 8 + e * 2); normals.writeInt8(Math.max(-127, Math.min(127, Math.round(at(3, i, e) * 127))), i * 4 + e); }
    uvs.writeUInt16LE(Math.round(((x0 + at(6, i, 0) * side) / L) * 65535), i * 4); uvs.writeUInt16LE(Math.round(((y0 + at(6, i, 1) * side) / L) * 65535), i * 4 + 2);
  }
  runs.push([index.length, ni]);
  for (let i = 0; i < ni; i++) index.push(nv + b.readUInt32LE(12 + n * 32 + i * 4));
  [places, normals, uvs].forEach((b, k) => verts[k].push(b)); nv += n;
  console.log(name, ni / 3, 'triangles', n, 'corners');
}
if (nv > 65535) throw new Error('too many corners');
const head = Buffer.alloc(20 + runs.length * 8);
head.write('HLD1'); [runs.length, nv, index.length].forEach((v, i) => head.writeUInt32LE(v, 4 + i * 4)); head.writeFloatLE(unit * 32767, 16);
runs.forEach(([a, n], i) => { head.writeUInt32LE(a, 20 + i * 8); head.writeUInt32LE(n, 24 + i * 8); });
writeFileSync(`${OUT}held.bin`, Buffer.concat([head, ...verts.flat(), Buffer.from(Uint16Array.from(index).buffer)]));
png(`${WORK}held.png`, layer, L);
execFileSync(BASISU, ['-ktx2', '-mipmap', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.5', '-srgb', '-output_file', `${OUT}held.ktx2`, `${WORK}held.png`], { stdio: 'ignore' });
for (const f of ['held.bin', 'held.ktx2']) console.log(f, statSync(`${OUT}${f}`).size);
