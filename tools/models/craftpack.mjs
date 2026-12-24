// The jet skis and the canoes' outboard motor as the game reads them (Kobina, 23 Dec 2026: "take the lower pol model and use
// them. remesh to reduce tri count as well"): from tools/models/stepdown.mjs's steps, the ones picked from its sheets, to
//
//   public/textures/craft.bin            the meshes, near, middle and far (wasm/accra-sea craft.rs reads them)
//   public/textures/craft_albedo.ktx2    their colours: five layers of 1024, and the canoes' painted sides in two more
//                                        (tools/models/canoebands.py); craft_albedo_half.ktx2: of 512, for Low and Medium
//   public/textures/craft_normal.ktx2    what the source's shape had over the near and middle meshes: three layers of 512
//
//   node tools/models/craftpack.mjs
//
// The three jet skis are one mesh a level in three paint jobs, so they share its normals; a middle level's picture is a quarter
// of a layer, a far one's a sixteenth. The far motor has no picture: a colour at each of its corners, for the kit's plastic. A
// motor's clamp and its tiller are pieces of their own in it, and come first and second in its triangles: the rest of it tilts up
// between them on a beached canoe.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url).pathname, DIR = `${ROOT}pipeline/cache/craft/`, OUT = `${ROOT}public/textures/`, WORK = `${DIR}pack/`;
const BASISU = `${ROOT}pipeline/cache/tools/basis_universal/bin/basisu`;
mkdirSync(WORK, { recursive: true });

const L = 1024;
/** each picture: whose, its side, the layer it is in and where there (parts of the layer) */
const PICS = [
  ['jet1_1000', 1024, 0, 0, 0], ['jet2_1000', 1024, 1, 0, 0], ['jet3_1000', 1024, 2, 0, 0], ['motor_900', 1024, 3, 0, 0],
  ['jet1_430', 512, 4, 0, 0], ['jet2_430', 512, 4, 0.5, 0], ['jet3_430', 512, 4, 0, 0.5],
  ['motor_480', 256, 4, 0.5, 0.5], ['jet1_240', 256, 4, 0.75, 0.5], ['jet2_240', 256, 4, 0.5, 0.75], ['jet3_240', 256, 4, 0.75, 0.75],
];
/** which layer of the colours has which of the normals (the jet skis' three are one) */
const NORMALS = [0, 0, 0, 1, 2];
/** the meshes, and the pictures each is drawn with (one a paint job); none: a colour at each corner */
const MESHES = [
  ['jet1_1000', [0, 1, 2]], ['jet1_430', [4, 5, 6]], ['jet1_240', [8, 9, 10]],
  ['motor_900', [3]], ['motor_480', [7]], ['motor_170', []],
];

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(file, rgb, side) {
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(side, 0); head.writeUInt32BE(side, 4); head.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc(side * (side * 3 + 1));
  for (let y = 0; y < side; y++) rgb.copy(rows, y * (side * 3 + 1) + 1, y * side * 3, (y + 1) * side * 3);
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}
/** a picture's half: four texels to one (colours as light; directions made whole again) */
function half(d, side, dir) {
  const s = side / 2, o = Buffer.alloc(s * s * 4), lin = Float64Array.from({ length: 256 }, (_, v) => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const back = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const v = [0, 0, 0];
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let c = 0; c < 3; c++) { const t = d[((2 * y + j) * side + 2 * x + i) * 4 + c]; v[c] += dir ? t / 127.5 - 1 : lin[t] / 4; }
    const l = dir ? Math.hypot(...v) || 1 : 1;
    for (let c = 0; c < 3; c++) o[(y * s + x) * 4 + c] = dir ? Math.round((v[c] / l + 1) * 127.5) : back(v[c]);
    o[(y * s + x) * 4 + 3] = 255;
  }
  return o;
}
/** the bands as Python drew them, two layers of 1024 */
execFileSync('uv', ['run', '--no-project', '--with', 'numpy', '--with', 'pillow', 'python', `${ROOT}tools/models/canoebands.py`, WORK], { stdio: 'inherit' });
const bands = [0, 1].map((k) => { const d = readFileSync(`${WORK}bands${k}.rgb`), o = Buffer.alloc(L * L * 4, 255); for (let i = 0; i < L * L; i++) d.copy(o, i * 4, i * 3, i * 3 + 3); return o; });
const layers = (n, side, fill) => Array.from({ length: n }, () => { const b = Buffer.alloc(side * side * 3); for (let i = 0; i < side * side; i++) b.set(fill, i * 3); return b; });
function lay(layer, side, d, s, u, v) {
  const x0 = Math.round(u * side), y0 = Math.round(v * side);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let c = 0; c < 3; c++) layer[((y0 + y) * side + x0 + x) * 3 + c] = d[(y * s + x) * 4 + c];
}

const colour = layers(7, L, [60, 60, 60]), small = layers(7, L / 2, [60, 60, 60]), normal = layers(3, L / 2, [128, 128, 255]), done = new Set();
for (const [name, side, layer, u, v] of PICS) {
  const c = readFileSync(`${DIR}${name}_color.rgba`);
  if (c.length !== side * side * 4) throw new Error(`${name}: not ${side} wide`);
  lay(colour[layer], L, c, side, u, v);
  lay(small[layer], L / 2, half(c, side, false), side / 2, u, v);
  const n = NORMALS[layer], key = `${n},${u},${v}`;
  if (!done.has(key)) { done.add(key); lay(normal[n], L / 2, half(readFileSync(`${DIR}${name}_normal.rgba`), side, true), side / 2, u, v); }
}
bands.forEach((d, k) => { lay(colour[5 + k], L, d, L, 0, 0); lay(small[5 + k], L / 2, half(d, L, false), L / 2, 0, 0); });
const write = (tag, list, side, flags) => {
  const files = list.map((b, i) => { const f = `${WORK}${tag}${i}.png`; png(f, b, side); return f; });
  execFileSync(BASISU, ['-ktx2', '-mipmap', '-tex_type', '2darray', '-uastc', '-uastc_level', '2', ...flags, '-output_file', `${OUT}craft_${tag}.ktx2`, ...files], { stdio: 'ignore' });
  console.log(`craft_${tag}.ktx2: ${(statSync(`${OUT}craft_${tag}.ktx2`).size / 1e3).toFixed(0)} kB`);
};
write('albedo', colour, L, ['-uastc_rdo_l', '1.5', '-srgb']);
write('albedo_half', small, L / 2, ['-uastc_rdo_l', '1.5', '-srgb']);
write('normal', normal, L / 2, ['-uastc_rdo_l', '2', '-linear', '-normal_map']);

// the meshes: "CRF2", how many; of each: its corners, its indices, how many of those are its clamp's and then its tiller's, its
// pictures (up to three: layer, normals' layer, u, v, how large; a layer under 0: none); then the arrays: places and normals (floats), uvs in the picture (floats), a colour a corner where it
// has no picture (linear, bytes, four to a corner), indices (16 bits)
const parts = [], head = Buffer.alloc(8 + MESHES.length * (16 + 3 * 20));
head.write('CRF2'); head.writeUInt32LE(MESHES.length, 4);
/** a motor's triangles sorted into its clamp's (the plates and the screws that hold it to the board), its tiller's and the rest's:
 *  each is pieces of their own, told by where they are (its own frame, m) */
function sorted(b, nv, ni, idx) {
  const p = (i, e) => b.readFloatLE(12 + i * 12 + e * 4), at = (t) => b.readUInt32LE(idx + t * 4);
  const to = Array.from({ length: nv }, (_, i) => i), find = (i) => { while (to[i] !== i) i = to[i] = to[to[i]]; return i; }, same = new Map();
  for (let i = 0; i < nv; i++) { const k = [0, 1, 2].map((e) => p(i, e).toFixed(4)).join(); if (same.has(k)) to[find(i)] = find(same.get(k)); else same.set(k, i); }
  for (let t = 0; t < ni; t += 3) { to[find(at(t))] = find(at(t + 1)); to[find(at(t + 1))] = find(at(t + 2)); }
  const box = new Map();
  for (let i = 0; i < nv; i++) { const r = find(i), q = box.get(r) ?? [9, 9, 9, -9, -9, -9]; for (let e = 0; e < 3; e++) { q[e] = Math.min(q[e], p(i, e)); q[3 + e] = Math.max(q[3 + e], p(i, e)); } box.set(r, q); }
  const kind = (r) => { const [x0, y0, z0, x1, y1, z1] = box.get(r); return x1 < 0.015 && y0 > -0.24 && y1 < 0.025 && z0 > -0.06 && z1 < 0.06 ? 0 : z0 > 0.07 && x1 < -0.12 && y0 > 0.05 && y1 < 0.14 ? 1 : 2; };
  const out = [[], [], []];
  for (let t = 0; t < ni; t += 3) out[kind(find(at(t)))].push(at(t), at(t + 1), at(t + 2));
  return { list: out.flat(), counts: [out[0].length, out[1].length] };
}
const lin = (v) => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
MESHES.forEach(([name, pics], k) => {
  const b = readFileSync(`${DIR}${name}.bin`), nv = b.readUInt32LE(4), ni = b.readUInt32LE(8), at = 8 + k * 76;
  if (b.toString('latin1', 0, 4) !== 'ACM1' || nv > 65535) throw new Error(name);
  const uv = 12 + nv * 24, idx = uv + nv * 8, motor = name.startsWith('motor') ? sorted(b, nv, ni, idx) : null;
  head.writeUInt32LE(nv, at); head.writeUInt32LE(ni, at + 4); (motor?.counts ?? [0, 0]).forEach((n, i) => head.writeUInt32LE(n, at + 8 + i * 4));
  for (let p = 0; p < 3; p++) {
    const o = at + 16 + p * 20, pic = pics[p] === undefined ? null : PICS[pics[p]];
    [pic ? pic[2] : -1, pic ? NORMALS[pic[2]] : -1, pic ? pic[3] : 0, pic ? pic[4] : 0, pic ? pic[1] / L : 0].forEach((v, i) => head.writeFloatLE(v, o + i * 4));
  }
  const i16 = Buffer.alloc(ni * 2 + (ni % 2) * 2);
  for (let i = 0; i < ni; i++) i16.writeUInt16LE(motor ? motor.list[i] : b.readUInt32LE(idx + i * 4), i * 2);
  parts.push(b.subarray(12, idx));
  if (!pics.length) {
    // (each corner the colour of the triangles round it: read in the middle of each, away from the picture's seams)
    const c = readFileSync(`${DIR}${name}_color.rgba`), side = Math.sqrt(c.length / 4), sum = new Float64Array(nv * 4), out = Buffer.alloc(nv * 4);
    for (let t = 0; t < ni; t += 3) {
      const q = [0, 1, 2].map((e) => b.readUInt32LE(idx + (t + e) * 4)), v = [0, 0, 0];
      let n = 0;
      for (const w of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2]]) {
        const u = q.reduce((s, x, e) => s + b.readFloatLE(uv + x * 8) * [w[0], w[1], 1 - w[0] - w[1]][e], 0), r = q.reduce((s, x, e) => s + b.readFloatLE(uv + x * 8 + 4) * [w[0], w[1], 1 - w[0] - w[1]][e], 0);
        const o = (Math.min(side - 1, Math.floor(r * side)) * side + Math.min(side - 1, Math.floor(u * side))) * 4;
        for (let e = 0; e < 3; e++) v[e] += lin(c[o + e]);
        n++;
      }
      for (const x of q) { for (let e = 0; e < 3; e++) sum[x * 4 + e] += v[e] / n; sum[x * 4 + 3]++; }
    }
    for (let x = 0; x < nv; x++) for (let e = 0; e < 4; e++) out[x * 4 + e] = e < 3 ? Math.round((255 * sum[x * 4 + e]) / Math.max(1, sum[x * 4 + 3])) : 255;
    parts.push(out);
  }
  parts.push(i16);
  console.log(`${name}: ${ni / 3} triangles, ${nv} corners${motor ? `, clamp ${motor.counts[0] / 3}, tiller ${motor.counts[1] / 3}` : ''}`);
});
writeFileSync(`${OUT}craft.bin`, Buffer.concat([head, ...parts]));
console.log(`craft.bin: ${(statSync(`${OUT}craft.bin`).size / 1e3).toFixed(0)} kB`);
