// The boats' models from outside as the game reads them (Kobina, 23 Dec 2026: "take the lower pol model and use them. remesh to reduce
// tri count as well"; the jet ski, the fishing boat and the rod of 25 Dec): from tools/models/stepdown.mjs's steps, the ones picked from
// its sheets, to
//
//   craft.bin            the meshes, near, middle and far (wasm/accra-sea craft.rs reads them)
//   craft_albedo.ktx2    their colours, 1024 wide a layer, how rough they are in the fourth channel (none of it: polished metal); and
//                        the canoes' painted sides in the last layers (tools/models/canoebands.py). craft_albedo_half.ktx2: 512, for
//                        Low and Medium
//   craft_normal.ktx2    what the source's shape had over the near and middle meshes, 512 wide a layer
//
//   node tools/models/craftpack.mjs [--out=<dir>]      (public/textures; elsewhere until the wasm that reads it is built)
//
// The three jet skis are one mesh a level in three paint jobs. Near by the paint is shapes and one picture does for all three
// (tools/models/skicut.mjs: a byte a corner says which paint it has, and craft.rs has the colours); farther off it is in three pictures,
// a middle one a quarter of a layer, a far one a sixteenth. The far motor has no picture: a colour at each of its corners, for the kit's plastic. What of a
// model turns by itself comes first in its triangles: a motor's clamp and then its tiller (the rest of it tilts up between them on a
// beached canoe), a jet ski's bars.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url).pathname, CACHE = `${ROOT}pipeline/cache/`, WORK = `${CACHE}boat/pack/`;
const OUT = process.argv.find((a) => a.startsWith('--out='))?.slice(6).replace(/\/?$/, '/') ?? `${ROOT}public/textures/`;
const BASISU = `${CACHE}tools/basis_universal/bin/basisu`;
mkdirSync(WORK, { recursive: true });
mkdirSync(OUT, { recursive: true });

const L = 1024;
/** (the fishing boat's inside, her letters and her far level as they were made again on 2 Jan 2027 are beside the rest: BOAT) */
const SKI = 'craft2/ski', SHIP = 'craft2/ship', BOAT = 'boat/ship', MOTOR = 'craft/motor_', ROD = 'craft2/';
/** each picture: whose, its side, the layer it is in and where there (parts of the layer) */
const PICS = [
  [`${SKI}_plain`, 1024, 0, 0, 0], [`${MOTOR}900`, 1024, 1, 0, 0],
  [`${ROD}rod_1400`, 512, 2, 0, 0], [`${ROD}reel_2600`, 512, 2, 0.5, 0],
  [`${MOTOR}480`, 256, 2, 0.5, 0.5], [`${SKI}1_380`, 256, 2, 0.75, 0.5], [`${SKI}2_380`, 256, 2, 0.5, 0.75], [`${SKI}3_380`, 256, 2, 0.75, 0.75],
  [`${SHIP}out_own6200`, 1024, 3, 0, 0], [`${BOAT}in_near`, 1024, 4, 0, 0],
  [`${BOAT}all_850`, 256, 2, 0, 0.5], [`${SHIP}wheel_1500`, 256, 2, 0.25, 0.5], [`${ROD}rod_480`, 256, 2, 0, 0.75],
  [`${ROD}reelfar_600`, 128, 2, 0.25, 0.75], [`${ROD}reelfar_260`, 128, 2, 0.375, 0.75], [`${ROD}crank_260`, 128, 2, 0.25, 0.875],
  // (all of a layer: on Low her middle level is seen from eight metres)
  [`${SHIP}mid_3600`, 1024, 5, 0, 0],
  // (the net's twine, tools/models/netpic.py: a layer to itself, it runs on over its edges)
  [`${ROD}net`, 1024, 6, 0, 0],
];
/** which layer of the colours has which of the normals */
const NORMALS = [0, 1, 2, 3, 4, 5, 6];
/** the first layer of the canoes' painted sides (material.ts CRAFT_SIDES, craft.rs BANDS) */
const BANDS = NORMALS.length;
/** the meshes (craft.rs SKI .. HIRED), and the pictures each is drawn with (one a paint job); none: a colour at each corner */
const MESHES = [
  [`${SKI}cut_5500`, [0]], [`${SKI}cut_2400`, [0]], [`${SKI}1_380`, [5, 6, 7]],
  [`${MOTOR}900`, [1]], [`${MOTOR}480`, [4]], [`${MOTOR}170`, []],
  [`${SHIP}out_own6200`, [8]], [`${BOAT}in_near`, [9]], [`${SHIP}wheel_1500`, [11]], [`${SHIP}mid_3600`, [16]], [`${BOAT}all_850`, [10]],
  [`${ROD}rod_1400`, [2]], [`${ROD}reel_2600`, [3]], [`${ROD}crank_260`, [15]], [`${ROD}rod_480`, [12]], [`${ROD}reelfar_600`, [13]], [`${ROD}reelfar_260`, [14]],
  [`${BOAT}letters`, []], [`${BOAT}letters_mid`, []],
  [`${SKI}cut_10000`, [0]], [`${SKI}name_0`, []], [`${SKI}name_1`, []], [`${SKI}name_2`, []],
  // (the middle level's)
  [`${SKI}name_mid_0`, []], [`${SKI}name_mid_1`, []], [`${SKI}name_mid_2`, []],
];

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(file, px, side, of) {
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(side, 0); head.writeUInt32BE(side, 4); head.set([8, of === 4 ? 6 : 2, 0, 0, 0], 8);
  const row = side * of, rows = Buffer.alloc(side * (row + 1));
  for (let y = 0; y < side; y++) px.copy(rows, y * (row + 1) + 1, y * row, (y + 1) * row);
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}
const lin = (v) => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), back = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
/** a picture's half: four texels to one (colours as light; directions made whole again) */
function half(d, side, dir) {
  const s = side / 2, o = Buffer.alloc(s * s * 4), light = Float64Array.from({ length: 256 }, (_, v) => lin(v));
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const v = [0, 0, 0];
    let a = 0;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { a += d[((2 * y + j) * side + 2 * x + i) * 4 + 3]; for (let c = 0; c < 3; c++) { const t = d[((2 * y + j) * side + 2 * x + i) * 4 + c]; v[c] += dir ? t / 127.5 - 1 : light[t] / 4; } }
    const l = dir ? Math.hypot(...v) || 1 : 1;
    for (let c = 0; c < 3; c++) o[(y * s + x) * 4 + c] = dir ? Math.round((v[c] / l + 1) * 127.5) : back(v[c]);
    o[(y * s + x) * 4 + 3] = Math.round(a / 4);
  }
  return o;
}
/** a step's picture `side` wide. They are baked twice as wide as they are packed: a texel is what four rays met, so that no edge in it is a
 *  stair (the letters on the jet skis were, 25 Dec 2026) */
function baked(name, tag, side, dir = false) {
  let d = readFileSync(`${CACHE}${name}_${tag}.rgba`), s = Math.sqrt(d.length / 4);
  for (; s > side; s /= 2) d = half(d, s, dir);
  if (s !== side) throw new Error(`${name}: not ${side} wide`);
  return d;
}
/** a picture with how rough it is in its fourth channel: polished metal none of it, the rest a fifth and up; and what its maker shaded into
 *  its corners in its colours. The motor came without: dark parts are its casing, light ones its paint */
function look(name, side) {
  const c = Buffer.from(baked(name, 'color', side)), orm = name.startsWith(MOTOR) ? null : baked(name, 'orm', side);
  for (let i = 0; i < c.length; i += 4) {
    if (!orm) { const g = lin(c[i + 1]), t = Math.min(1, Math.max(0, (g - 0.02) / 0.18)); c[i + 3] = Math.round(255 * (0.62 - 0.34 * t * t * (3 - 2 * t))); continue; }
    const shut = 0.35 + 0.65 * (orm[i] / 255);
    for (let e = 0; e < 3; e++) c[i + e] = back(lin(c[i + e]) * shut);
    c[i + 3] = orm[i + 2] > 127 ? 4 : Math.max(52, orm[i + 1]);
  }
  return c;
}
/** the bands as Python drew them, a layer of 1024 a file */
execFileSync('uv', ['run', '--no-project', '--with', 'numpy', '--with', 'pillow', 'python', `${ROOT}tools/models/canoebands.py`, WORK], { stdio: 'inherit' });
const bands = readdirSync(WORK).filter((f) => /^bands\d+\.rgb$/.test(f)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]).map((f) => { const d = readFileSync(`${WORK}${f}`), o = Buffer.alloc(L * L * 4, 255); for (let i = 0; i < L * L; i++) d.copy(o, i * 4, i * 3, i * 3 + 3); return o; });
const layers = (n, side, fill) => Array.from({ length: n }, () => { const b = Buffer.alloc(side * side * fill.length); for (let i = 0; i < side * side; i++) b.set(fill, i * fill.length); return b; });
function lay(layer, side, d, s, u, v, of) {
  const x0 = Math.round(u * side), y0 = Math.round(v * side);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let c = 0; c < of; c++) layer[((y0 + y) * side + x0 + x) * of + c] = d[(y * s + x) * 4 + c];
}

const colour = layers(BANDS + bands.length, L, [60, 60, 60, 140]), small = layers(BANDS + bands.length, L / 2, [60, 60, 60, 140]), normal = layers(Math.max(...NORMALS) + 1, L / 2, [128, 128, 255]), done = new Set();
for (const [name, side, layer, u, v] of PICS) {
  const c = look(name, side);
  lay(colour[layer], L, c, side, u, v, 4);
  lay(small[layer], L / 2, half(c, side, false), side / 2, u, v, 4);
  const n = NORMALS[layer], key = `${n},${u},${v}`;
  if (!done.has(key)) { done.add(key); lay(normal[n], L / 2, baked(name, 'normal', side / 2, true), side / 2, u, v, 3); }
}
bands.forEach((d, k) => { lay(colour[BANDS + k], L, d, L, 0, 0, 4); lay(small[BANDS + k], L / 2, half(d, L, false), L / 2, 0, 0, 4); });
const write = (tag, list, side, of, flags) => {
  const files = list.map((b, i) => { const f = `${WORK}${tag}${i}.png`; png(f, b, side, of); return f; });
  return new Promise((ok, no) => execFile(BASISU, ['-ktx2', '-mipmap', '-tex_type', '2darray', '-uastc', '-uastc_level', '2', ...flags, '-output_file', `${OUT}craft_${tag}.ktx2`, ...files], { maxBuffer: 1 << 26 }, (e) => { if (e) return no(e); console.log(`craft_${tag}.ktx2: ${list.length} layers, ${(statSync(`${OUT}craft_${tag}.ktx2`).size / 1e3).toFixed(0)} kB`); ok(); }));
};
const packing = Promise.all([
  write('albedo', colour, L, 4, ['-uastc_rdo_l', '1.5', '-srgb']), write('albedo_half', small, L / 2, 4, ['-uastc_rdo_l', '1.5', '-srgb']),
  write('normal', normal, L / 2, 3, ['-uastc_rdo_l', '2', '-linear', '-normal_map']),
]);

// the meshes: "CRF3", how many; of each: its corners, its indices, how many of those are its clamp's (a jet ski's bars') and then its tiller's, its
// pictures (up to three: layer, normals' layer, u, v, how large; a layer under 0: none, -2 for the second: which paint each corner has follows); then the arrays: places and normals (floats), uvs in the
// picture (floats), a colour a corner where it has no picture (linear, bytes, four to a corner) or which paint it has (the first of four), indices (16 bits)
/** her wood near by (the rail, the deck, the planks inside her, the strakes): in her picture, eight millimetres a texel, it was a blur from
 *  two metres, so it is the kit's own timber, stained the colour her picture has there (a corner's paint is WOOD then, and its colour
 *  follows it: craft.rs hang). Each piece's grain runs along it; one piece's is laid apart from the next one's */
const WOODEN = new Set([`${SHIP}out_own6200`, `${BOAT}in_near`]), WOOD = 7, STAIN = 0.43, PLANK = [2.6, 1.9];
function wooden(name, b, nv, ni, uv, idx) {
  const c = look(name, L), F = (o) => b.readFloatLE(o), P = (i) => [0, 1, 2].map((e) => F(12 + i * 12 + e * 4)), T = (i) => [F(uv + i * 8), F(uv + i * 8 + 4)], tri = Array.from({ length: ni / 3 }, (_, t) => [0, 1, 2].map((e) => b.readUInt32LE(idx + (t * 3 + e) * 4)));
  const to = Array.from({ length: nv }, (_, i) => i), find = (i) => { while (to[i] !== i) i = to[i] = to[to[i]]; return i; }, same = new Map();
  for (let i = 0; i < nv; i++) { const k = P(i).map((v) => v.toFixed(4)).join(); if (same.has(k)) to[find(i)] = find(same.get(k)); else same.set(k, i); }
  for (const [x, y, z] of tri) { to[find(x)] = find(y); to[find(y)] = find(z); }
  // which are wood: brown over most of them, and not the varnished door
  const mean = tri.map((q) => {
    const uvs = q.map(T), v = [0, 0, 0]; let brown = 0, n = 0;
    for (let i = 1; i < 12; i++) for (let j = 1; i + j < 12; j++) {
      const w = [i / 12, j / 12, 1 - (i + j) / 12], [x, y] = [0, 1].map((e) => Math.min(L - 1, Math.max(0, Math.floor(L * uvs.reduce((s, p, k) => s + p[e] * w[k], 0))))), o = (y * L + x) * 4, [r, g, d] = [c[o] / 255, c[o + 1] / 255, c[o + 2] / 255];
      if (r > g * 1.03 && g > d * 1.05 && r < 0.62 && r - d > 0.02 && !(r > 0.5 && r - d > 0.25)) brown++;
      for (let e = 0; e < 3; e++) v[e] += lin(c[o + e]);
      n++;
    }
    return { wood: brown / n > 0.5, colour: v.map((e) => e / n) };
  });
  // (a piece of her: a fifth of a square metre of wood and mostly that, or her hull, which is planks inside; not a scrap of rope or door)
  const area = (q) => { const [x, y, z] = q.map(P), a = y.map((v, k) => v - x[k]), d = z.map((v, k) => v - x[k]); return Math.hypot(a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]) / 2; }, share = new Map();
  tri.forEach((q, t) => { const r = find(q[0]), k = share.get(r) ?? [0, 0], a = area(q); k[0] += a; if (mean[t].wood) k[1] += a; share.set(r, k); });
  tri.forEach((q, t) => { const [all, wood] = share.get(find(q[0])); mean[t].wood &&= wood > 0.2 && (wood > 0.6 * all || wood > 10); });
  const box = new Map(), sum = new Map();
  tri.forEach((q, t) => {
    if (!mean[t].wood) return;
    const r = find(q[0]), k = box.get(r) ?? [9, 9, 9, -9, -9, -9];
    for (const i of q) { P(i).forEach((v, e) => { k[e] = Math.min(k[e], v); k[3 + e] = Math.max(k[3 + e], v); }); const s = sum.get(i) ?? [0, 0, 0, 0]; mean[t].colour.forEach((v, e) => (s[e] += v)); s[3]++; sum.set(i, s); }
    box.set(r, k);
  });
  const out = { p: [], n: [], uv: [], c: [], i: [] }, seen = new Map();
  let many = 0;
  tri.forEach((q, t) => {
    const w = mean[t].wood, p = q.map(P), e = (a, d) => a.map((v, k) => v - d[k]), [a, d] = [e(p[1], p[0]), e(p[2], p[0])], n = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]].map(Math.abs);
    const away = n.indexOf(Math.max(...n)), piece = w ? box.get(find(q[0])) : null, long = piece ? [0, 1, 2].filter((k) => k !== away).sort((k, l) => piece[3 + l] - piece[l] - piece[3 + k] + piece[k]) : null, apart = piece ? (Math.abs(piece[0] * 7.3 + piece[1] * 3.1 + piece[2] * 5.7) * 1.618) % 1 : 0;
    many += +w;
    q.forEach((i, m) => {
      const key = w ? `${i},${away}` : `${i}`;
      if (!seen.has(key)) {
        seen.set(key, out.p.length / 3);
        out.p.push(...p[m]); out.n.push(...[0, 1, 2].map((k) => F(12 + nv * 12 + i * 12 + k * 4)));
        if (w) { const s = sum.get(i); out.uv.push(p[m][long[0]] / PLANK[0] + apart, p[m][long[1]] / PLANK[1] + apart * 3.7); out.c.push(WOOD, ...[0, 1, 2].map((k) => Math.min(255, Math.round((255 * s[k]) / s[3] / STAIN)))); }
        else { out.uv.push(...T(i)); out.c.push(0, 0, 0, 0); }
      }
      out.i.push(seen.get(key));
    });
  });
  console.log(`${name}: ${many} of its triangles are wood, ${box.size} pieces`);
  return { nv: out.p.length / 3, body: Buffer.concat([out.p, out.n, out.uv].map((l) => Buffer.from(Float32Array.from(l).buffer))), colour: Buffer.from(out.c), index: out.i };
}
const parts = [], head = Buffer.alloc(8 + MESHES.length * (16 + 3 * 20));
head.write('CRF3'); head.writeUInt32LE(MESHES.length, 4);
/** a motor's triangles sorted into its clamp's (the plates and the screws that hold it to the board), its tiller's and the rest's, a jet
 *  ski's into her bars' and the rest's: each is pieces of their own, told by where they are (its own frame, m) */
const MOTORS = ([x0, y0, z0, x1, y1, z1]) => (x1 < 0.015 && y0 > -0.24 && y1 < 0.025 && z0 > -0.06 && z1 < 0.06 ? 0 : z0 > 0.07 && x1 < -0.12 && y0 > 0.05 && y1 < 0.14 ? 1 : 2);
const BARS = ([x0, , , x1, y1]) => (y1 > 1.0 && x0 > -0.6 && x1 < -0.25 ? 0 : 2);
function sorted(b, nv, ni, idx, kind) {
  const p = (i, e) => b.readFloatLE(12 + i * 12 + e * 4), at = (t) => b.readUInt32LE(idx + t * 4);
  const to = Array.from({ length: nv }, (_, i) => i), find = (i) => { while (to[i] !== i) i = to[i] = to[to[i]]; return i; }, same = new Map();
  for (let i = 0; i < nv; i++) { const k = [0, 1, 2].map((e) => p(i, e).toFixed(4)).join(); if (same.has(k)) to[find(i)] = find(same.get(k)); else same.set(k, i); }
  for (let t = 0; t < ni; t += 3) { to[find(at(t))] = find(at(t + 1)); to[find(at(t + 1))] = find(at(t + 2)); }
  const box = new Map();
  for (let i = 0; i < nv; i++) { const r = find(i), q = box.get(r) ?? [9, 9, 9, -9, -9, -9]; for (let e = 0; e < 3; e++) { q[e] = Math.min(q[e], p(i, e)); q[3 + e] = Math.max(q[3 + e], p(i, e)); } box.set(r, q); }
  const out = [[], [], []];
  for (let t = 0; t < ni; t += 3) out[kind(box.get(find(at(t))))].push(at(t), at(t + 1), at(t + 2));
  return { list: out.flat(), counts: [out[0].length, out[1].length] };
}
MESHES.forEach(([name, pics], k) => {
  const b = readFileSync(`${CACHE}${name}.bin`), ni = b.readUInt32LE(8), at = 8 + k * 76, first = b.readUInt32LE(4), wood = WOODEN.has(name) ? wooden(name, b, first, ni, 12 + first * 24, 12 + first * 32) : null, nv = wood?.nv ?? first;
  if (b.toString('latin1', 0, 4) !== 'ACM1' || nv > 65535) throw new Error(name);
  const uv = 12 + first * 24, idx = uv + first * 8, paints = existsSync(`${CACHE}${name}.grp`), motor = name.startsWith(MOTOR) ? sorted(b, nv, ni, idx, MOTORS) : name.startsWith(SKI) && pics.length ? sorted(b, nv, ni, idx, BARS) : null;
  head.writeUInt32LE(nv, at); head.writeUInt32LE(ni, at + 4); (motor?.counts ?? [0, 0]).forEach((n, i) => head.writeUInt32LE(n, at + 8 + i * 4));
  for (let p = 0; p < 3; p++) {
    const o = at + 16 + p * 20, pic = pics[p] === undefined ? null : PICS[pics[p]];
    [pic ? pic[2] : paints || wood ? -2 : -1, pic ? NORMALS[pic[2]] : -1, pic ? pic[3] : 0, pic ? pic[4] : 0, pic ? pic[1] / L : 0].forEach((v, i) => head.writeFloatLE(v, o + i * 4));
  }
  const i16 = Buffer.alloc(ni * 2 + (ni % 2) * 2);
  for (let i = 0; i < ni; i++) i16.writeUInt16LE(motor ? motor.list[i] : wood ? wood.index[i] : b.readUInt32LE(idx + i * 4), i * 2);
  parts.push(wood?.body ?? b.subarray(12, idx));
  if (!pics.length) {
    // (the boat's letters come with theirs: letters.mjs)
    const own = `${CACHE}${name}.col`;
    if (existsSync(own)) { const c = readFileSync(own); for (let x = 0; x < c.length; x++) if (x % 4 < 3) c[x] = Math.round(255 * lin(c[x])); parts.push(c, i16); console.log(`${name}: ${ni / 3} triangles, ${nv} corners`); return; }
    // (each corner the colour of the triangles round it: read in the middle of each, away from the picture's seams)
    const c = readFileSync(`${CACHE}${name}_color.rgba`), side = Math.sqrt(c.length / 4), sum = new Float64Array(nv * 4), out = Buffer.alloc(nv * 4);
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
  if (wood) parts.push(wood.colour);
  if (paints) { const g = readFileSync(`${CACHE}${name}.grp`), out = Buffer.alloc(nv * 4); for (let x = 0; x < nv; x++) out[x * 4] = g[x]; parts.push(out); }
  parts.push(i16);
  console.log(`${name}: ${ni / 3} triangles, ${nv} corners${motor ? `, clamp or bars ${motor.counts[0] / 3}, tiller ${motor.counts[1] / 3}` : ''}`);
});
writeFileSync(`${OUT}craft.bin`, Buffer.concat([head, ...parts]));
console.log(`craft.bin: ${(statSync(`${OUT}craft.bin`).size / 1e3).toFixed(0)} kB`);
await packing;
