// The jet's inside, seats, gear, fans and stairs through Kobina's remesher (tools/train/remesh.mjs `lighter`, over its core src/wasm/remesh), each loose piece from the source itself and what light lies in its
// corners kept. planepack writes pipeline/cache/airport/plane/crj-inside-full.bin; this writes public/models/planes/crj-inside.bin.
//   node tools/airport/planethin.mjs --steps --only=cabin       how many triangles each step leaves
//   node tools/airport/planethin.mjs [<out>] [--scale=1]        the pack, every mesh at its own step (PICKS), or all of them at so many times it
import { readFileSync, writeFileSync } from 'node:fs';
import { lighter } from '../train/remesh.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), R = new URL('../../', import.meta.url), SRC = new URL('pipeline/cache/airport/plane/crj-inside-full.bin', R);
/** how far a face may be from the source's (mm), and how much of its light a corner may lose (of 255; 0: it holds none) */
const PICKS = { cabin: [1, 4], deck: [0.6, 5], ink: [0, 0], leaf: [2, 5], seat0: [2, 5], seat1: [8, 8], seat2: [0, 0], gear0: [7, 0], gear1: [14, 0], gear2: [0, 0], fan0: [5, 0], fan1: [9, 0], fan2: [0, 0], wheel0: [0, 0], wheel1: [0, 0], wheel2: [0, 0], stairs: [2, 0] };
const b = readFileSync(SRC), n = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + n).toString()), base = 8 + n;
function read(m) { const at = base + m.at, c = m.corners, p = new Float32Array(c * 3), nn = new Int8Array(c * 4), a = new Uint8Array(c * 4), ids = [], of = new Map(), i = new Uint32Array(m.indices);
  for (let v = 0; v < c; v++) { const o = at + v * 24; for (let k = 0; k < 3; k++) { p[v * 3 + k] = b.readFloatLE(o + k * 4); nn[v * 4 + k] = b.readInt8(o + 12 + k); } /* (its colour, and the part it moves with) */ const key = b.readUInt32LE(o + 16) + b[o + 15] * 2 ** 32; let id = of.get(key); if (id === undefined) { of.set(key, (id = ids.length)); ids.push(key); } a.set([id >> 8, id & 255, b[o + 20], b[o + 21]], v * 4); }
  for (let k = 0; k < i.length; k++) i[k] = b.readUInt32LE(at + c * 24 + k * 4); return { m: { p, n: nn, a, i }, ids }; }
const only = arg('only')?.split(',');
if (process.argv.includes('--steps')) { for (const h of head.meshes) { if (only && !only.includes(h.name)) continue; const s = read(h), lit = PICKS[h.name][1]; for (const e of (arg('at') ?? '0.5,1,2,4').split(',').map(Number)) { const r = lighter(s.m, e / 1000, { light: lit, least: 12 }); console.log(h.name, `${e} mm`, h.indices / 3, '->', r.i.length / 3, `pieces ${r.pieces}, held ${r.held}, refused ${r.bad}`); } } }
else { const blob = [], list = []; let at = 0; const scale = Number(arg('scale') ?? 1);
  for (const h of head.meshes) { const s = read(h), [e, l] = PICKS[h.name], r = e && (!only || only.includes(h.name)) ? lighter(s.m, (e * scale) / 1000, { light: l, least: 12 }) : s.m, c = r.p.length / 3, o = Buffer.alloc(c * 24 + r.i.length * 4);
    for (let v = 0; v < c; v++) { const q = v * 24; for (let k = 0; k < 3; k++) { o.writeFloatLE(r.p[v * 3 + k], q + k * 4); o.writeInt8(r.n[v * 4 + k], q + 12 + k); } const id = s.ids[r.a[v * 4] * 256 + r.a[v * 4 + 1]]; o.writeUInt32LE(id % 2 ** 32, q + 16); o[q + 15] = Math.floor(id / 2 ** 32); o[q + 20] = r.a[v * 4 + 2]; o[q + 21] = r.a[v * 4 + 3]; }
    r.i.forEach((v, k) => o.writeUInt32LE(v, c * 24 + k * 4)); list.push({ name: h.name, corners: c, indices: r.i.length, at }); blob.push(o); at += o.length; console.log(h.name, h.indices / 3, '->', r.i.length / 3); }
  let j = Buffer.from(JSON.stringify({ ...head, meshes: list })); while (j.length % 4) j = Buffer.concat([j, Buffer.from(' ')]); const l = Buffer.alloc(4); l.writeUInt32LE(j.length); const out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : new URL('public/models/planes/crj-inside.bin', R);
  writeFileSync(out, Buffer.concat([Buffer.from('PLN1'), l, j, ...blob])); console.log(`${Math.round(at / 1024)} KB`); }
