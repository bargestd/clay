// The kit's fish as the game loads them: public/fish/fish.bin (every kind's four levels: tools/fish/levels.json says how few triangles
// each has) and public/fish/fish_{1024,512,256}.ktx2 (their pictures, a layer a kind; which of the three is by the preset).
//   node tools/fish/pack.mjs [meshes|pictures]
// Everything is in lengths of the fish (its snout at `snout`, x forward, y up, z to its right side), so one shader serves a sardine and a
// tuna; what the kit's shader adds to an eye's place (its bulge) is already in. All the kinds' near levels are one set of arrays and all
// their far ones another, a kind's level a run of its indices: the page makes views of the file and no more, and the graphics chip has a
// dozen buffers and not a thousand. A corner of the two near levels takes 40 bytes, of the two far ones the first three arrays, 16:
//   a0  place x y z and how far it stands off a fin's root (_fin H), 4 x i16 / 32767, twice as large
//   a1  normal and the part it is of (_fin.x / 16), 4 x i8          a2  its place on the picture, 2 x u16
//   a3  _piv x y z, and _fin.y, 4 x i16 / 32767, twice as large      a4  flutter x y z and _fin.z, 4 x i8
//   a5  pectUV x y z w, 4 x i16 / 32767, four times as large         a6  jaw x (u8), three spare
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { level, PREP, readPrep, ROOT } from './mesh.mjs';
import { png } from './draw.mjs';

const KINDS = JSON.parse(readFileSync(`${ROOT}tools/fish/kinds.json`, 'utf8')).kinds, LEVELS = JSON.parse(readFileSync(`${ROOT}tools/fish/levels.json`, 'utf8')).kinds;
const OUT = process.env.FISH_OUT ? `${process.env.FISH_OUT}/` : `${ROOT}public/fish/`, WORK = `${ROOT}models/fish-kit/work/`, what = process.argv[2] ?? 'all';
mkdirSync(OUT, { recursive: true }); mkdirSync(WORK, { recursive: true });

const KINDS_OF = { i16: [2, 32767, 'writeInt16LE'], i8: [1, 127, 'writeInt8'], u16: [2, 65535, 'writeUInt16LE'], u8: [1, 255, 'writeUInt8'] };
const ARRAYS = [['a0', 'i16', 4], ['a1', 'i8', 4], ['a2', 'u16', 2], ['a3', 'i16', 4], ['a4', 'i8', 4], ['a5', 'i16', 4], ['a6', 'u8', 4]];
/** numbers -1..1 (0..1 for the unsigned) as an array of a type */
const packed = (v, type) => { const [size, most, put] = KINDS_OF[type], b = Buffer.alloc(v.length * size); v.forEach((x, k) => { if (Math.abs(x) > 1.0001 || x !== x) throw new Error(`${x} does not fit`); b[put](Math.round(Math.max(-1, Math.min(1, x)) * most), k * size); }); return b; };

/** a kind made deeper than the kit's (kinds.json `deep`: by how much, at its deepest): nothing at the head and the tail's root, most behind the
 *  gills. How much a place `s` along it (0 snout, 1 tail) is stretched up and down, and how that changes along it */
const deeper = (deep, s) => { const t = (s - 0.2) / 0.62; if (!deep || t <= 0 || t >= 1) return [1, 0]; const w = Math.sin(Math.PI * t); return [1 + deep * w * w, (deep * Math.PI * Math.sin(2 * Math.PI * t)) / 0.62]; };

async function meshes() {
  const head = { v: 2, kinds: {} }, near = ARRAYS.map(() => []), far = ARRAYS.slice(0, 3).map(() => []), index = [[], []], count = [0, 0], tris = [0, 0, 0, 0];
  const clamp = (x) => Math.max(-1, Math.min(1, x));
  for (const [our, { kit, deep = 0 }] of Object.entries(KINDS)) {
    const m = readPrep(kit), L = m.swim.length, bulge = m.uniforms.uEyeBulge, levels = [];
    for (let k = 0; k < 4; k++) {
      const l = await level(m, Object.fromEntries(Object.entries(LEVELS[kit]).map(([n, p]) => [n, p.keep[k]]))), set = k < 2 ? near : far, g = k < 2 ? 0 : 1;
      for (let v = 0; v < l.vertices; v++) {
        const p = [0, 1, 2].map((e) => l.position[v * 3 + e]), part = l._fin[v * 3], piv = [0, 1, 2].map((e) => l._piv[v * 3 + e]), nor = [0, 1, 2].map((e) => l.normal[v * 3 + e]);
        const [k1, slope] = deeper(deep, (m.swim.snout - p[0]) / L), own = part >= 1 && part <= 6;
        let h = l.finH[v];
        if (k1 !== 1) {
          // (what hangs on a hinge of its own keeps its shape and goes with the hinge; the rest is stretched, its normal by the same)
          const [kp] = own ? deeper(deep, (m.swim.snout - piv[0]) / L) : [k1];
          if (own) { p[1] += piv[2] * (kp - 1); piv[2] *= kp; }
          else { const y = p[1]; p[1] = y * k1; piv[2] *= k1; h *= k1; nor[0] += (nor[1] * y * slope) / L / k1; nor[1] /= k1; const n = Math.hypot(...nor) || 1; for (const e of [0, 1, 2]) nor[e] /= n; }
        }
        // (the eyes, as the kit's shader sets them out: a tenth larger about their middle, and a hair further out)
        if (part === 6) { const c = [piv[0], piv[2], -piv[1]]; for (const e of [0, 1, 2]) p[e] = c[e] + (p[e] - c[e]) * bulge[0] + (e === 2 ? Math.sign(c[2]) * bulge[1] : 0); }
        set[0].push(...p.map((x) => x / L / 2), h / L / 2);
        set[1].push(...nor.map(clamp), part / 16);
        set[2].push(...[0, 1].map((e) => Math.max(0, clamp(l.uv[v * 2 + e]))));
        if (k > 1) continue;
        set[3].push(...piv.map((x) => x / L / 2), l._fin[v * 3 + 1] / 2);
        set[4].push(...[0, 1, 2].map((e) => clamp(l.flutter[v * 3 + e])), clamp(l._fin[v * 3 + 2]));
        set[5].push(...[0, 1, 2, 3].map((e) => l.pectUV[v * 4 + e] / (e > 1 ? L : 1) / 4));
        set[6].push(clamp(l.jaw[v * 2]), 0, 0, 0);
      }
      levels.push([index[g].length, l.index.length]);
      for (const i of l.index) index[g].push(i + count[g]);
      count[g] += l.vertices; tris[k] += l.triangles;
    }
    const u = m.uniforms;
    head.kinds[our] = { kit, layer: Object.keys(head.kinds).length, len: L, cm: m.typicalCm, snout: m.swim.snout / L, lam: u.uLam, amp: u.uSwimAmp, env: u.uEnv, fold: m.foldMax, foldFull: u.uFoldFull, pectRest: u.uPectRest, mouth: [u.uMouthShape[0] / L, u.uMouthShape[1] / L], params: m.params, levels };
  }
  if (Math.max(...count) > 65535) throw new Error('more corners than two bytes count');
  const blocks = [];
  let at = 0;
  const put = (b) => { const o = at, pad = (4 - (b.length % 4)) % 4; blocks.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
  [head.near, head.far] = [near, far].map((set, g) => ({ corners: count[g], arrays: set.map((v, k) => ({ at: put(packed(v, ARRAYS[k][1])), name: ARRAYS[k][0], type: ARRAYS[k][1], size: ARRAYS[k][2] })), index: [put(Buffer.from(Uint16Array.from(index[g]).buffer)), index[g].length] }));
  // "FSH1", the head's length, the head (JSON, made up to four bytes), the arrays
  const j = Buffer.from(JSON.stringify(head)), jp = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]), h = Buffer.alloc(8);
  h.write('FSH1'); h.writeUInt32LE(jp.length, 4);
  writeFileSync(`${OUT}fish.bin`, Buffer.concat([h, jp, ...blocks]));
  const n = Object.keys(KINDS).length;
  console.log(`fish.bin: ${(statSync(`${OUT}fish.bin`).size / 1e3).toFixed(0)} kB, ${n} kinds; triangles a kind, near to far: ${tris.map((t) => Math.round(t / n)).join(', ')}; ${count.join(" + ")} corners`);
}

const LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4)), srgb = (x) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
/** half as large, by its light and its cover (rgba bytes) */
function half({ data, w, h }) {
  const W = w >> 1, H = h >> 1, o = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, a = 0, c = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = ((y * 2 + j) * w + x * 2 + i) * 4, k = data[q + 3] + 0.5; r += LIN[data[q]] * k; g += LIN[data[q + 1]] * k; b += LIN[data[q + 2]] * k; a += data[q + 3]; c += k; } const q = (y * W + x) * 4; o[q] = srgb(r / c); o[q + 1] = srgb(g / c); o[q + 2] = srgb(b / c); o[q + 3] = a / 4; }
  return { data: o, w: W, h: H };
}
/** the colour of what is there carried out under what is not (a fin's edge had the black behind it in its smaller pictures) */
function spread({ data, w, h }, rounds = 24) {
  let on = Uint8Array.from({ length: w * h }, (_, i) => (data[i * 4 + 3] > 200 ? 1 : 0));
  for (let r = 0; r < rounds; r++) { const next = on.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (on[i]) continue; let n = 0, s = [0, 0, 0]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, q = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || !on[q]) continue; n++; for (const c of [0, 1, 2]) s[c] += data[q * 4 + c]; } if (n) { for (const c of [0, 1, 2]) data[i * 4 + c] = s[c] / n; next[i] = 1; } } on = next; }
  return { data, w, h };
}
/** a kind's colours changed (kinds.json `grade`) */
function graded(p, g) {
  if (g?.tint) for (let i = 0; i < p.data.length; i += 4) { const c = [0, 1, 2].map((e) => LIN[p.data[i + e]]), y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; for (const e of [0, 1, 2]) p.data[i + e] = Math.min(255, srgb(Math.min(1, ((y + (c[e] - y) * g.sat) * g.tint[e] + g.lift) / (1 + g.lift)))); }
  return p;
}
/** where on the fish each point of its picture lies: how far along it (0 snout, 1 tail), how far up its side (-1 belly .. 1 back) and whether it is
 *  the body's (1) or a fin's; from the mesh, drawn into the picture's own square */
function lies(kit, w, h) {
  const m = readPrep(kit), { position: P, uv: U, _fin: F, finH: H, index: I } = m.a, L = m.swim.length, o = new Float32Array(w * h * 3).fill(-9), up = new Float32Array(41), low = new Float32Array(41);
  const part = (i) => Math.round(F[i * 3]), rib = (r, s) => { const f = Math.max(0, Math.min(39.999, s * 40)), k = f | 0; return r[k] + (r[k + 1] - r[k]) * (f - k); }, body = (i) => [0, 7, 8, 9].includes(part(i)) && Math.abs(H[i]) < 1e-6, s = (i) => (m.swim.snout - P[i * 3]) / L, at = (i) => Math.max(0, Math.min(40, Math.round(s(i) * 40)));
  for (let i = 0; i < P.length / 3; i++) if (body(i)) { up[at(i)] = Math.max(up[at(i)], P[i * 3 + 1]); low[at(i)] = Math.min(low[at(i)], P[i * 3 + 1]); }
  // (its outline made even: a point's place up the side is worked out for that point, not for the corners round it, which left steps along the back)
  for (const r of [up, low]) for (let k = 0; k < 4; k++) { const q = r.slice(); for (let i = 1; i < 40; i++) r[i] = (q[i - 1] + 2 * q[i] + q[i + 1]) / 4; }
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]], x = v.map((i) => U[i * 2] * w), y = v.map((i) => U[i * 2 + 1] * h), d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
    if (!d) continue;
    // (2: its eyes, which keep their colours; a gill cover is of its body)
    // (3: a breast fin)
    const b = part(v[0]) === 6 ? 2 : part(v[0]) === 4 ? 3 : v.every(body) ? 1 : 0, g = v.map((i) => P[i * 3 + 1]);
    for (let Y = Math.max(0, Math.floor(Math.min(...y)) - 1); Y <= Math.min(h - 1, Math.max(...y) + 1); Y++) for (let X = Math.max(0, Math.floor(Math.min(...x)) - 1); X <= Math.min(w - 1, Math.max(...x) + 1); X++) {
      const q = X + 0.5, r = Y + 0.5, a = ((y[1] - y[2]) * (q - x[2]) + (x[2] - x[1]) * (r - y[2])) / d, c = ((y[2] - y[0]) * (q - x[2]) + (x[0] - x[2]) * (r - y[2])) / d, e = 1 - a - c, k = (Y * w + X) * 3;
      const inside = a >= 0 && c >= 0 && e >= 0;
      if (Math.min(a, c, e) < -0.35 || (!inside && o[k] > -8)) continue;
      const along = a * s(v[0]) + c * s(v[1]) + e * s(v[2]), high = a * g[0] + c * g[1] + e * g[2];
      o[k] = along; o[k + 1] = high > 0 ? high / Math.max(0.01 * L, rib(up, along)) : -high / Math.min(-0.01 * L, rib(low, along)); o[k + 2] = b;
    }
  }
  return o;
}
/** a blackchin tilapia's shades over a cichlid's own scales and rays: the back dark olive going to a pale silver side and belly, seven faint bars that are
 *  never two alike, the chin and the throat smudged black, and the kit's black line along the fins gone to grey */
function tilapia(p, kit) {
  const at = lies(kit, p.w, p.h), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const near = new Int32Array(p.w * p.h).fill(-1), line = new Int32Array(p.w * p.h), W = p.w, H = p.h; let n = 0;
  const light = Float32Array.from({ length: W * H }, (_, i) => 0.2126 * LIN[p.data[i * 4]] + 0.7152 * LIN[p.data[i * 4 + 1]] + 0.0722 * LIN[p.data[i * 4 + 2]]), sort = (i) => (at[i * 3] < -8 ? -1 : at[i * 3 + 2]);
  /** how much lighter or darker a point is than what is round it, of the same piece: its scales, its rays */
  const grain = (i) => { const x = i % W, y = (i / W) | 0, k = sort(i); let t = 0, m = 0; for (let dy = -9; dy <= 9; dy += 3) for (let dx = -9; dx <= 9; dx += 3) { const X = x + dx, Y = y + dy, q = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || sort(q) !== k) continue; t += light[q]; m++; } return m ? Math.max(0.5, Math.min(1.8, light[i] / Math.max(1e-3, t / m))) : 1; };
  for (let i = 0; i < W * H; i++) {
    const s = at[i * 3], v = at[i * 3 + 1], b = at[i * 3 + 2];
    if (s < -8) continue;
    near[i] = i; line[n++] = i;
    const c = [0, 1, 2].map((e) => LIN[p.data[i * 4 + e]]), y = light[i];
    if (b === 2) { const k = step(0.035, 0.12, y); [0.62, 0.42, 0.16].forEach((g, e) => { c[e] = mix(0.006, Math.min(1, y * 2.2) * g + 0.03, k); }); }   // (its eye: the pupil black, the ring round it gold)
    else if (b === 1) {
      const back = step(-0.15, 0.95, v), belly = step(-0.2, -0.9, v), j = s * 11 + 0.35 * Math.sin(s * 23 + v * 1.7), bar = Math.max(0, Math.sin(2 * Math.PI * j) - 0.15) * step(0.22, 0.32, s) * (1 - step(0.8, 0.92, s)) * step(-0.8, 0.1, v) * (0.75 + 0.25 * Math.sin(Math.floor(j) * 2.4));
      const chin = (1 - step(0.1, 0.26, s)) * step(-0.35, -0.85, v), dark = mix(1, 0.15, back) * (1 - 0.36 * bar) * (1 - 0.8 * chin) * (1 - 0.45 * step(0.73, 0.83, s)) * grain(i) ** mix(2.6, 1.2, belly), tint = [mix(0.66, 0.8, back), mix(0.67, 0.86, back), mix(0.58, 0.55, back)];
      for (const e of [0, 1, 2]) c[e] = mix(c[e] * tint[e] * dark, [0.62, 0.62, 0.57][e], 0.3 * belly * (1 - chin) * (1 - step(0.73, 0.83, s)));
    } else {
      // a fin: its rays over a smoky olive, darker where it leaves the body and pale at the breast, which one sees through on a live one
      const k = (b === 3 ? 0.24 : mix(0.09, mix(0.055, 0.13, Math.min(1, y / 0.6)) * Math.max(0.8, Math.min(1.6, grain(i) ** 1.8)), step(0.1, 0.3, y))) * (b === 3 ? Math.min(1.5, grain(i) ** 1.6) : mix(0.75, 1, step(1, 1.25, Math.abs(v))));
      c[0] = k * 1.04; c[1] = k; c[2] = k * (b === 3 ? 0.72 : 0.78);
    }
    for (const e of [0, 1, 2]) p.data[i * 4 + e] = Math.max(0, Math.min(255, srgb(c[e])));
  }
  // (what lies between its pieces takes the nearest one's colour, or a small picture draws the old one along its back)
  for (let k = 0; k < n; k++) {
    const i = line[k], x = i % p.w, y = (i / p.w) | 0;
    for (const [o, ok] of [[i - 1, x > 0], [i + 1, x < p.w - 1], [i - p.w, y > 0], [i + p.w, y < p.h - 1]]) if (ok && near[o] < 0) { near[o] = near[i]; line[n++] = o; for (const e of [0, 1, 2]) p.data[o * 4 + e] = p.data[near[i] * 4 + e]; }
  }
  return p;
}
/** a kind's back made darker (kinds.json `back`: what its colour is multiplied by at the very top, nothing from a third of the way up its side): the
 *  kit's grey mullet is as pale as the water from above, where a live one is dark olive */
function backed(p, kit, back) {
  const at = lies(kit, p.w, p.h), W = p.w, H = p.h, f = new Float32Array(W * H).fill(-1), line = new Int32Array(W * H); let n = 0;
  for (let i = 0; i < W * H; i++) if (at[i * 3] > -8) { const t = Math.max(0, Math.min(1, (at[i * 3 + 1] - 0.32) / 0.55)); f[i] = at[i * 3 + 2] === 1 ? t * t * (3 - 2 * t) : 0; line[n++] = i; }
  // (what lies between its pieces goes with the nearest one's)
  for (let k = 0; k < n; k++) { const i = line[k], x = i % W, y = (i / W) | 0; for (const [o, ok] of [[i - 1, x > 0], [i + 1, x < W - 1], [i - W, y > 0], [i + W, y < H - 1]]) if (ok && f[o] < 0) { f[o] = f[i]; line[n++] = o; } }
  for (let i = 0; i < W * H; i++) for (const e of [0, 1, 2]) p.data[i * 4 + e] = Math.min(255, srgb(LIN[p.data[i * 4 + e]] * (1 + (back[e] - 1) * f[i])));
  return p;
}
/** our own five's backs and bellies (kinds.json `grade.even`): the side-on photo ends at the fish's outline, and past it, along the back and under the belly, the kit's maker
 *  draws its last pixel out to a band of stripes, with a patch where each fin stood. The band alone is made even: of each stretch of it the middling colour, run
 *  together along the fish, with a little grain, and along the back by `even` */
function evened(p, kit, tint) {
  const { w: W, h: H } = p, m = readPrep(kit), { uv: U, _fin: F } = m.a;
  let B = 0; for (let i = 0; i < U.length / 2; i++) if (Math.round(F[i * 3]) === 0) B = Math.max(B, U[i * 2 + 1]);
  B = Math.round(B * H);
  const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], clamp = (x, n) => Math.max(0, Math.min(n - 1, x));
  const middle = (a, r, by) => a.map((_, x) => { const q = []; for (let i = x - r; i <= x + r; i += Math.max(1, r >> 4)) q.push(a[clamp(i, a.length)]); return q.sort((c, d) => by(c) - by(d))[q.length >> 1]; });
  const mean = (a, r) => { for (let n = 0; n < 3; n++) { const o = a.slice(); a = o.map((_, x) => { const c = [0, 0, 0]; for (let i = x - r; i <= x + r; i++) for (const e of [0, 1, 2]) c[e] += o[clamp(i, o.length)][e] / (2 * r + 1); return c; }); } return a; };
  const noise = (x, y) => { let q = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; q = Math.imul(q ^ (q >>> 15), 0x2c1b3c6d); q = Math.imul(q ^ (q >>> 12), 0x297a2d39); return ((q ^ (q >>> 15)) >>> 0) / 4294967296; };
  for (const back of [true, false]) {
    const at = (x, k) => ((back ? B - 1 - k : k) * W + x) * 4, col = (x, k) => [0, 1, 2].map((e) => LIN[p.data[at(x, k) + e]]);
    // (how many rows of each column are its last pixel drawn out)
    const deep = middle(Array.from({ length: W }, (_, x) => { let k = 4; const c = lum(col(x, 3)); while (k < B / 6 && Math.abs(lum(col(x, k)) - c) < 0.0015 + 0.03 * c) k++; return k; }), 48, (q) => q);
    const skin = mean(middle(Array.from({ length: W }, (_, x) => { const c = [0, 0, 0]; for (let k = 2; k < 8; k++) col(x, k).forEach((v, e) => { c[e] += v / 6; }); return c; }), Math.round(W / 14), lum), Math.round(W / 50));
    const far = mean(deep.map((d) => [d, d, d]), 16);
    for (let x = 0; x < W; x++) for (let k = 0, f = far[x][0]; k < f + 10; k++) {
      const i = at(x, k), c = col(x, k), t = 1 - step(f - 14, f + 10, k), g = 0.93 + 0.14 * noise(x, k);
      for (const e of [0, 1, 2]) p.data[i + e] = Math.max(0, Math.min(255, srgb(c[e] + (skin[x][e] * (back ? tint[e] : 1) * g - c[e]) * t)));
    }
  }
  return p;
}
/** its eye drawn on its head's own picture too: the kit has a pinwheel there, which the eye's piece hides, and the far levels have no such piece */
function eyed(p, kit) {
  const m = readPrep(kit), { position: P, normal: N, uv: U, _fin: F, _piv: V, index: I } = m.a, bulge = m.uniforms.uEyeBulge[0], W = p.w, H = p.h, was = Buffer.from(p.data), part = (i) => Math.round(F[i * 3]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], tris = [];
  for (let k = 0; k < I.length; k += 3) tris.push([I[k], I[k + 1], I[k + 2]]);
  for (const side of [1, -1]) {
    const eye = tris.filter((v) => part(v[0]) === 6 && V[v[0] * 3 + 1] * -side > 0); if (!eye.length) continue;
    // (the plane it faces: seen along its middle's own normal)
    const c = [V[eye[0][0] * 3], V[eye[0][0] * 3 + 2], -V[eye[0][0] * 3 + 1]], n = [0, 0, 0]; for (const v of eye) for (const i of v) for (const e of [0, 1, 2]) n[e] += N[i * 3 + e];
    const l = Math.hypot(...n); for (const e of [0, 1, 2]) n[e] /= l;
    const u = [1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]], lu = Math.hypot(...u); for (const e of [0, 1, 2]) u[e] /= lu;
    const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], flat = (q, k = 1) => { const d = [0, 1, 2].map((e) => q[e] - c[e]); return [dot(d, u) * k, dot(d, w) * k, dot(d, n)]; };
    const disc = eye.map((v) => ({ q: v.map((i) => flat(at(i), bulge)), t: v.map((i) => [U[i * 2] * W, U[i * 2 + 1] * H]) })), r = Math.max(...disc.flatMap((d) => d.q.map((q) => Math.hypot(q[0], q[1]))));
    const bary = (q, x, y) => { const d = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1]); if (!d) return null; const a = ((q[1][1] - q[2][1]) * (x - q[2][0]) + (q[2][0] - q[1][0]) * (y - q[2][1])) / d, b = ((q[2][1] - q[0][1]) * (x - q[2][0]) + (q[0][0] - q[2][0]) * (y - q[2][1])) / d; return [a, b, 1 - a - b]; };
    // (some have it there already: their eye's piece shows that very place of the picture)
    const span = [0, 1].map((e) => { const q = eye.flat().map((i) => U[i * 2 + e]); return [Math.min(...q), Math.max(...q)]; });
    if (tris.some((v) => [0, 7, 8, 9].includes(part(v[0])) && [0, 1].every((e) => { const q = (U[v[0] * 2 + e] + U[v[1] * 2 + e] + U[v[2] * 2 + e]) / 3; return q > span[e][0] && q < span[e][1]; }))) continue;
    for (const v of tris) {
      if (![0, 7, 8, 9].includes(part(v[0]))) continue;
      // (this side's: a thin head's other side lies as near, on the same place of the picture)
      if (v.reduce((q, i) => q + P[i * 3 + 2], 0) * c[2] <= 0 || dot(v.reduce((q, i) => [q[0] + N[i * 3], q[1] + N[i * 3 + 1], q[2] + N[i * 3 + 2]], [0, 0, 0]), n) <= 0) continue;
      const q = v.map((i) => flat(at(i))); if (q.some((k) => Math.abs(k[2]) > 2 * r) || Math.min(...q.map((k) => k[0])) > r || Math.max(...q.map((k) => k[0])) < -r || Math.min(...q.map((k) => k[1])) > r || Math.max(...q.map((k) => k[1])) < -r) continue;
      const x = v.map((i) => U[i * 2] * W), y = v.map((i) => U[i * 2 + 1] * H), T = [0, 1, 2].map((k) => [x[k], y[k]]);
      for (let Y = Math.max(0, Math.floor(Math.min(...y)) - 1); Y <= Math.min(H - 1, Math.max(...y) + 1); Y++) for (let X = Math.max(0, Math.floor(Math.min(...x)) - 1); X <= Math.min(W - 1, Math.max(...x) + 1); X++) {
        const b = bary(T, X + 0.5, Y + 0.5); if (!b || Math.min(...b) < -0.05) continue;
        const px = b[0] * q[0][0] + b[1] * q[1][0] + b[2] * q[2][0], py = b[0] * q[0][1] + b[1] * q[1][1] + b[2] * q[2][1];
        for (const d of disc) {
          const g = bary(d.q, px, py); if (!g || Math.min(...g) < -1e-4) continue;
          const tx = g[0] * d.t[0][0] + g[1] * d.t[1][0] + g[2] * d.t[2][0] - 0.5, ty = g[0] * d.t[0][1] + g[1] * d.t[1][1] + g[2] * d.t[2][1] - 0.5, X0 = Math.max(0, Math.min(W - 2, Math.floor(tx))), Y0 = Math.max(0, Math.min(H - 2, Math.floor(ty))), fx = Math.max(0, Math.min(1, tx - X0)), fy = Math.max(0, Math.min(1, ty - Y0));
          for (const e of [0, 1, 2]) p.data[(Y * W + X) * 4 + e] = (was[(Y0 * W + X0) * 4 + e] * (1 - fx) + was[(Y0 * W + X0 + 1) * 4 + e] * fx) * (1 - fy) + (was[((Y0 + 1) * W + X0) * 4 + e] * (1 - fx) + was[((Y0 + 1) * W + X0 + 1) * 4 + e] * fx) * fy;
          break;
        }
      }
    }
  }
  return p;
}
const SIDES = [1024, 512, 256], file = (kit, side) => `${WORK}${kit}_${side}.png`;
/** a kind's three pictures, as PNGs */
function picture(kit) {
  const [w, h] = readPrep(kit).pictures.map;
  let p = { data: Buffer.from(readFileSync(`${PREP}${kit}_map.rgba`)), w, h };
  if (w === 2048) p = half(p);
  const { grade } = Object.values(KINDS).find((k) => k.kit === kit);
  p = graded(spread(p), grade);
  if (grade?.even) p = evened(p, kit, grade.even);
  if (grade?.back) p = backed(p, kit, grade.back);
  if (grade?.tilapia) p = tilapia(p, kit);
  p = eyed(p, kit);
  for (const side of SIDES) { if (p.w !== side) p = half(p); png(file(kit, side), p); }
}
/** a program at the lowest priority */
const run = (cmd, args) => new Promise((ok, no) => execFile('nice', ['-n', '15', cmd, ...args], { maxBuffer: 1 << 26 }, (e, out, err) => (e ? no(new Error(`${cmd}: ${err || out.slice(-1500)}`)) : ok(out))));
async function pictures() {
  // (four kinds at a time; then the three sizes at once, a thread each)
  const kits = Object.values(KINDS).map((k) => k.kit), todo = [...kits];
  await Promise.all([0, 1, 2, 3].map(async () => { for (let id; (id = todo.shift());) await run(process.execPath, [fileURLToPath(import.meta.url), `png:${id}`]); }));
  await Promise.all(SIDES.map(async (side) => {
    const out = `${OUT}fish_${side}.ktx2`;
    await run(`${ROOT}pipeline/cache/tools/basis_universal/bin/basisu`, ['-ktx2', '-mipmap', '-tex_type', '2darray', '-no_multithreading', '-uastc', '-uastc_level', '1', '-uastc_rdo_l', '2', '-ktx2_zstandard_level', '18', '-srgb', '-output_file', out, ...kits.map((k) => file(k, side))]);
    console.log(`fish_${side}.ktx2: ${(statSync(out).size / 1e6).toFixed(2)} MB, ${kits.length} layers`);
  }));
}
if (what.startsWith('png:')) { picture(what.slice(4)); process.exit(0); }
if (what !== 'pictures') await meshes();
if (what !== 'meshes') await pictures();
