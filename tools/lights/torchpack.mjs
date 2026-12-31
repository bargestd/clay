// The two torches as the lamps draw them (src/render/lights/fittings.ts): "Flashlight" by Brandon Funk and "Flashlight" by Brandon Baldwin (Sketchfab, CC BY
// 4.0), each brought down by Kobina's remesher to the lowest count that still looks like its source from 45 cm, and a far one (27 Dec 2026).
//   torches.bin    "TOR1", how many meshes, corners and indices; of each mesh its first index and how many; then places (3 float), normals (4 int8), uvs (2 uint16),
//                  metal and 0 (4 uint8), indices (uint16)
//   torches.ktx2   their colours, 1024 wide, how rough they are in the fourth channel
// First: tools/models/source.py <file>.glb pipeline/cache/torches funk --scale=0.0468 --at=-0.0188,-0.0194,-0.1535   (baldwin: --scale=0.0024 --at=0,0,-0.1437)
//        node tools/models/stepdown.mjs pipeline/cache/torches funk --steps=1700,450 --px=512 --at=0.45                (baldwin: --steps=1100,300)
//   node tools/lights/torchpack.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
const ROOT = new URL('../../', import.meta.url).pathname, WORK = `${ROOT}pipeline/cache/torches/`, OUT = `${ROOT}public/textures/`, L = 1024, S = 512;
/** name of the step, where in the picture, how metal */
const MESHES = [['funk_1700', 0, 0, 0.55], ['funk_450', S, 0, 0.55], ['baldwin_1100', 0, S, 0.85], ['baldwin_300', S, S, 0.85]];
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b; };
const look = Buffer.alloc(L * L * 4), parts = [[], [], [], []], index = [], runs = [];
let nv = 0;
for (const [name, x0, y0, metal] of MESHES) {
  const b = readFileSync(`${WORK}${name}.bin`), n = b.readUInt32LE(4), ni = b.readUInt32LE(8), c = readFileSync(`${WORK}${name}_color.rgba`), o = readFileSync(`${WORK}${name}_orm.rgba`);
  if (b.toString('latin1', 0, 4) !== 'ACM1' || c.length !== S * S * 4) throw new Error(`${name}: not a step ${S} wide`);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; look.set([c[i], c[i + 1], c[i + 2], o[i + 1]], ((y0 + y) * L + x0 + x) * 4); }
  const v = new Float32Array(b.buffer.slice(b.byteOffset + 12, b.byteOffset + 12 + n * 24));
  if (name.startsWith('funk')) {
    // (it lies askew in its file, about 17 degrees: turned so its barrel runs along z, its glass on the light)
    const mid = (z0, z1) => { let a = 9, c = -9; for (let i = 0; i < n; i++) if (v[i * 3 + 2] > z0 && v[i * 3 + 2] < z1) { a = Math.min(a, v[i * 3]); c = Math.max(c, v[i * 3]); } return (a + c) / 2; };
    const t = Math.atan2(mid(-0.02, 1) - mid(-1, -0.125), 0.13), c = Math.cos(t), s = Math.sin(t);
    for (let i = 0; i < n * 2; i++) { const x = v[i * 3], z = v[i * 3 + 2]; v[i * 3] = c * x - s * z; v[i * 3 + 2] = s * x + c * z; }
    let far = -9, x0b = 9, x1b = -9;
    for (let i = 0; i < n; i++) far = Math.max(far, v[i * 3 + 2]);
    for (let i = 0; i < n; i++) if (v[i * 3 + 2] > far - 0.03) { x0b = Math.min(x0b, v[i * 3]); x1b = Math.max(x1b, v[i * 3]); }
    for (let i = 0; i < n; i++) { v[i * 3] -= (x0b + x1b) / 2; v[i * 3 + 2] -= far - 0.005; }
    const e = [0, 1, 2].map((k) => { let a = 9, q = -9; for (let i = 0; i < n; i++) { a = Math.min(a, v[i * 3 + k]); q = Math.max(q, v[i * 3 + k]); } return `${a.toFixed(4)}..${q.toFixed(4)}`; });
    console.log(name, `turned ${((t * 180) / Math.PI).toFixed(1)} degrees, now`, e.join(' '));
  }
  const f = (at) => (at < n * 6 ? v[at] : b.readFloatLE(12 + at * 4)), nrm = Buffer.alloc(n * 4), uv = Buffer.alloc(n * 4), m = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    for (let e = 0; e < 3; e++) nrm.writeInt8(Math.max(-127, Math.min(127, Math.round(f(n * 3 + i * 3 + e) * 127))), i * 4 + e);
    uv.writeUInt16LE(Math.round(((x0 + f(n * 6 + i * 2) * S) / L) * 65535), i * 4); uv.writeUInt16LE(Math.round(((y0 + f(n * 6 + i * 2 + 1) * S) / L) * 65535), i * 4 + 2);
    m[i * 4 + 1] = Math.round(metal * 255);
  }
  [Buffer.from(v.buffer, 0, n * 12), nrm, uv, m].forEach((x, k) => parts[k].push(x));
  runs.push([index.length, ni]);
  for (let i = 0; i < ni; i++) index.push(nv + b.readUInt32LE(12 + n * 32 + i * 4));
  nv += n;
  console.log(name, ni / 3, 'triangles', n, 'corners');
}
const head = Buffer.alloc(16 + runs.length * 8);
head.write('TOR1'); [runs.length, nv, index.length].forEach((v, i) => head.writeUInt32LE(v, 4 + i * 4));
runs.forEach(([a, n], i) => { head.writeUInt32LE(a, 16 + i * 8); head.writeUInt32LE(n, 20 + i * 8); });
writeFileSync(`${OUT}torches.bin`, Buffer.concat([head, ...parts.flat(), Buffer.from(Uint16Array.from(index).buffer)]));
const ihdr = Buffer.alloc(13), rows = Buffer.alloc(L * (L * 4 + 1)); ihdr.writeUInt32BE(L, 0); ihdr.writeUInt32BE(L, 4); ihdr.set([8, 6, 0, 0, 0], 8);
for (let y = 0; y < L; y++) look.copy(rows, y * (L * 4 + 1) + 1, y * L * 4, (y + 1) * L * 4);
writeFileSync(`${WORK}torches.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
execFileSync(`${ROOT}pipeline/cache/tools/basis_universal/bin/basisu`, ['-ktx2', '-mipmap', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.5', '-srgb', '-output_file', `${OUT}torches.ktx2`, `${WORK}torches.png`], { stdio: 'ignore' });
for (const f of ['torches.bin', 'torches.ktx2']) console.log(f, statSync(`${OUT}${f}`).size);
