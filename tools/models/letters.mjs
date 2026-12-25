// The fishing boat's names and her stripe as shapes of their own, laid a few millimetres off her near level (tools/models/craftpack.mjs
// packs them): in her picture, two centimetres a texel, they were steps. Her name on both bows and across her stern with her port, a line
// of a psalm over her wheelhouse windows, the flag's three colours along her sides under the rail, where shippaint.py paints them for her
// far level.
//
//   node tools/models/letters.mjs <dir> <mesh> <sheer.json> <out> [off] [fine]
//
// (her middle level has them too, off 0.018 and fine 0.02: in its picture, five centimetres a texel, her name could not be read from the
// eight metres it is seen from on Low)
//
// (with a list "lay" in the json, that is what is laid on it and nothing else: the jet ski's hire number, tools/models/skicut.mjs)
//
// <dir>/<mesh>.bin is the level they lie on ("ACM1"), <dir>/<sheer.json> shippaint.py's; out: <dir>/<out>.bin, and <dir>/<out>.col, a
// colour a corner (sRGB, four bytes).
import { readFileSync, writeFileSync } from 'node:fs';
import earcut from 'earcut';

const [D, MESH, SHEER, OUT, ...HOW] = process.argv.slice(2);
const FONT = new URL('../../pipeline/cache/fonts/Bangers-Regular.ttf', import.meta.url);
/** how far off her they lie, and how far a curve's chord may be from it (m) */
const OFF = +(HOW[0] ?? 0.008), FINE = +(HOW[1] ?? 0.005);

// ---- the font: each letter's outline, in ems
const f = readFileSync(FONT), tables = {};
for (let i = 0, n = f.readUInt16BE(4); i < n; i++) tables[f.toString('latin1', 12 + i * 16, 16 + i * 16)] = f.readUInt32BE(20 + i * 16);
const EM = f.readUInt16BE(tables.head + 18), LONG = f.readInt16BE(tables.head + 50), WIDTHS = f.readUInt16BE(tables.hhea + 34);
const cmap = (() => {
  for (let i = 0, n = f.readUInt16BE(tables.cmap + 2); i < n; i++) { const at = tables.cmap + f.readUInt32BE(tables.cmap + 8 + i * 8); if (f.readUInt16BE(at) === 4) return at; }
  throw new Error('no plain table of letters in the font');
})();
function glyphOf(c) {
  const n = f.readUInt16BE(cmap + 6) / 2;
  for (let i = 0; i < n; i++) {
    if (c > f.readUInt16BE(cmap + 14 + i * 2)) continue;
    const start = f.readUInt16BE(cmap + 16 + n * 2 + i * 2), delta = f.readInt16BE(cmap + 16 + n * 4 + i * 2), r = cmap + 16 + n * 6 + i * 2, range = f.readUInt16BE(r);
    if (c < start) return 0;
    return range ? (f.readUInt16BE(r + range + (c - start) * 2) + delta) & 65535 : (c + delta) & 65535;
  }
  return 0;
}
const wide = (g) => f.readUInt16BE(tables.hmtx + Math.min(g, WIDTHS - 1) * 4) / EM;
function outline(g) {
  const loca = (i) => (LONG ? f.readUInt32BE(tables.loca + i * 4) : f.readUInt16BE(tables.loca + i * 2) * 2), at = tables.glyf + loca(g);
  if (loca(g) === loca(g + 1)) return [];
  const n = f.readInt16BE(at);
  if (n < 0) throw new Error('a letter made of others');
  const ends = Array.from({ length: n }, (_, i) => f.readUInt16BE(at + 10 + i * 2)), many = ends[n - 1] + 1, flags = [];
  let o = at + 10 + n * 2;
  o += 2 + f.readUInt16BE(o);
  while (flags.length < many) { const v = f[o++]; flags.push(v); if (v & 8) for (let k = f[o++]; k > 0; k--) flags.push(v); }
  const axis = (short, same) => { let v = 0; return flags.map((b) => { if (b & short) v += b & same ? f[o++] : -f[o++]; else if (!(b & same)) { v += f.readInt16BE(o); o += 2; } return v / EM; }); };
  const x = axis(2, 16), y = axis(4, 32);
  return ends.map((e, i) => { const l = []; for (let k = i ? ends[i - 1] + 1 : 0; k <= e; k++) l.push({ x: x[k], y: y[k], on: !!(flags[k] & 1) }); return l; });
}
/** a loop of the font's curves as straight pieces, none further from it than `fine` */
function straight(l, fine) {
  const p = [];
  l.forEach((a, i) => { const b = l[(i + 1) % l.length]; p.push(a); if (!a.on && !b.on) p.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true }); });
  while (!p[0].on) p.push(p.shift());
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], c = p[(i + 1) % p.length], b = p[(i + 2) % p.length];
    if (!a.on) continue;
    out.push([a.x, a.y]);
    if (c.on) continue;
    const bow = Math.hypot(a.x - 2 * c.x + b.x, a.y - 2 * c.y + b.y) / 4, n = Math.max(1, Math.ceil(Math.sqrt(bow / fine)));
    for (let k = 1; k < n; k++) { const t = k / n, u = 1 - t; out.push([u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y]); }
  }
  // (what lies on the line between its neighbours is not a corner; from the one before that is kept: a corner of two places close together
  // lost both, and with them the foot of an L, 25 Dec 2026)
  const off = (q, a, b) => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), kept = [];
  out.forEach((q, i) => { if (off(q, kept.at(-1) ?? out.at(-1), out[(i + 1) % out.length]) > fine * 0.35) kept.push(q); });
  return kept;
}
const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const within = (p, l) => { let k = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > p[1] !== l[j][1] > p[1] && p[0] < ((l[j][0] - l[i][0]) * (p[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) k = !k; return k; };

// ---- her near level, to lay them on
const b = readFileSync(`${D}/${MESH}.bin`), nv = b.readUInt32LE(4), ni = b.readUInt32LE(8), P = new Float32Array(b.buffer.slice(b.byteOffset + 12, b.byteOffset + 12 + nv * 12)), I = new Uint32Array(b.buffer.slice(b.byteOffset + 12 + nv * 32, b.byteOffset + 12 + nv * 32 + ni * 4));
const sheer = JSON.parse(readFileSync(`${D}/${SHEER}`, 'utf8'));
/** how high her rail stands at x: a smooth line through where it was read (each a hand's breadth off here and there: her stripe had a
 *  knee at every one of them, 25 Dec 2026) */
const rail = (() => {
  const { x: X, top } = sheer;
  if (!top) return () => 0;
  const N = 4, mid = (X[0] + X.at(-1)) / 2, half = (X.at(-1) - X[0]) / 2, t = (x) => (x - mid) / half;
  const A = Array.from({ length: N + 1 }, (_, i) => [...Array.from({ length: N + 1 }, (_, j) => X.reduce((s, x) => s + t(x) ** (i + j), 0)), X.reduce((s, x, k) => s + top[k] * t(x) ** i, 0)]);
  for (let i = 0; i <= N; i++) for (let r = 0; r <= N; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= N + 1; c++) A[r][c] -= f * A[i][c]; }
  const k = A.map((row, i) => row[N + 1] / row[i]);
  console.log(`her rail: at most ${(100 * Math.max(...X.map((x, i) => Math.abs(k.reduce((s, c, e) => s + c * t(x) ** e, 0) - top[i])))).toFixed(1)} cm off where it was read`);
  return (x) => k.reduce((s, c, e) => s + c * t(x) ** e, 0);
})();
/** the outermost of her that a line along `axis` meets coming from `from` (1: from +), at u, v of the other two; and the way it faces */
function meet(axis, from, u, v) {
  const [a1, a2] = [[1, 2], [0, 2], [0, 1]][axis];
  let best = null;
  for (let t = 0; t < ni; t += 3) {
    const [i, j, k] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], x0 = P[i + a1], y0 = P[i + a2], e1 = P[j + a1] - x0, e2 = P[j + a2] - y0, g1 = P[k + a1] - x0, g2 = P[k + a2] - y0, d = e1 * g2 - g1 * e2;
    if (Math.abs(d) < 1e-9) continue;
    const s = ((u - x0) * g2 - g1 * (v - y0)) / d, r = (e1 * (v - y0) - (u - x0) * e2) / d;
    if (s < -1e-6 || r < -1e-6 || s + r > 1 + 1e-6) continue;
    const w = P[i + axis] + s * (P[j + axis] - P[i + axis]) + r * (P[k + axis] - P[i + axis]);
    if (best && w * from <= best.w * from) continue;
    const e = [0, 1, 2].map((c) => P[j + c] - P[i + c]), h = [0, 1, 2].map((c) => P[k + c] - P[i + c]), n = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]], l = Math.hypot(...n) * Math.sign(n[axis] * from || 1);
    if (Math.abs(n[axis] / l) < 0.25) continue;
    best = { w, n: n.map((c) => c / l) };
  }
  return best;
}

const at = [], ways = [], colours = [], index = [];
/** a corner of what is laid on her: where it lies, OFF off her, and the way she faces there */
const seen = new Map();
function spotOn(axis, from, [u, v]) {
  const key = `${axis}${from},${u.toFixed(5)},${v.toFixed(5)}`;
  if (!seen.has(key)) { const m = meet(axis, from, u, v); if (!m) throw new Error(`nothing of her at ${u.toFixed(2)}, ${v.toFixed(2)}`); seen.set(key, m); }
  return seen.get(key);
}
/** a flat triangle (u, v) laid on her: whole where she is flat enough under it that she nowhere comes up through it, else cut in two across
 *  its longest side, and each of those again */
function lay(l, axis, from, colour, deep = 0) {
  const c = l.map((p) => spotOn(axis, from, p)), LOOK = [[1, 1, 1], [2, 1, 0], [1, 2, 0], [0, 2, 1], [0, 1, 2], [2, 0, 1], [1, 0, 2], [4, 1, 1], [1, 4, 1], [1, 1, 4], [1, 1, 0], [0, 1, 1], [1, 0, 1]];
  let most = -9, least = 9;
  for (const k of LOOK) {
    const n = k[0] + k[1] + k[2], q = [0, 1].map((e) => (k[0] * l[0][e] + k[1] * l[1][e] + k[2] * l[2][e]) / n), m = meet(axis, from, ...q);
    if (!m) continue;
    const up = (m.w - (k[0] * c[0].w + k[1] * c[1].w + k[2] * c[2].w) / n) * from * Math.abs(m.n[axis]);
    most = Math.max(most, up); least = Math.min(least, up);
  }
  if (deep < 6 && (most > OFF * 0.6 || least < -1.5 * OFF)) {
    const far = [0, 1, 2].map((e) => Math.hypot(l[e][0] - l[(e + 1) % 3][0], l[e][1] - l[(e + 1) % 3][1])), e = far.indexOf(Math.max(...far)), [p, q, r] = [l[e], l[(e + 1) % 3], l[(e + 2) % 3]], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    lay([p, mid, r], axis, from, colour, deep + 1); lay([mid, q, r], axis, from, colour, deep + 1);
    return;
  }
  const i = l.map((p, e) => {
    const key = `${axis}${from}${colour},${p[0].toFixed(5)},${p[1].toFixed(5)}`;
    if (!corners.has(key)) {
      const o = axis === 2 ? [p[0], p[1], c[e].w] : [c[e].w, p[0], p[1]];
      at.push(...o.map((k, j) => k + c[e].n[j] * OFF)); ways.push(...c[e].n); colours.push(colour >> 16 & 255, colour >> 8 & 255, colour & 255, 255);
      corners.set(key, at.length / 3 - 1);
    }
    return corners.get(key);
  });
  face(...i);
}
const corners = new Map();
/** a triangle that looks outward, whichever way round it came */
function face(a, c, d) {
  const e = [0, 1, 2].map((k) => at[c * 3 + k] - at[a * 3 + k]), h = [0, 1, 2].map((k) => at[d * 3 + k] - at[a * 3 + k]), n = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]];
  if (n[0] * ways[a * 3] + n[1] * ways[a * 3 + 1] + n[2] * ways[a * 3 + 2] > 0) index.push(a, c, d); else index.push(a, d, c);
}
/** lettering `high` m high; `spot(s, h)`: the u, v on her of `s` m from its middle the way it is read, `h` m over its foot */
function words(text, high, longest, axis, from, colour, spot) {
  const loops = [];
  let x = 0, lo = 9, hi = -9;
  for (const ch of text) { const g = glyphOf(ch.codePointAt(0)); for (const l of outline(g)) { loops.push(l.map((p) => ({ ...p, x: p.x + x }))); for (const p of l) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); } } x += wide(g); }
  const size = Math.min(high / (hi - lo), longest / x), flat = loops.map((l) => straight(l, FINE / size).map(([a, c]) => [(a - x / 2) * size, (c - lo) * size])).filter((l) => l.length > 2);
  // (what winds the other way is a hole in the one round it)
  const turn = Math.sign(area(flat.reduce((p, q) => (Math.abs(area(q)) > Math.abs(area(p)) ? q : p)))), outs = flat.filter((l) => Math.sign(area(l)) === turn), holes = flat.filter((l) => Math.sign(area(l)) !== turn);
  for (const o of outs) {
    const mine = holes.filter((h) => within(h[0], o)), all = [o, ...mine].flat(), starts = [];
    let n = o.length;
    for (const h of mine) { starts.push(n); n += h.length; }
    const cut = earcut(all.flat(), starts);
    for (let i = 0; i < cut.length; i += 3) lay([0, 1, 2].map((e) => spot(...all[cut[i + e]])), axis, from, colour);
  }
}

let stripe = 0;
/** words on her as a list has them: `high` m, about x, y on the side `from` she shows, leaning forward by `slant` */
for (const { text, high, x, y, from, colour, slant } of sheer.lay ?? []) words(text, high, 99, 2, from, colour, (s, h) => [x + from * (s + slant * (h - high / 2)), y + h]);
if (!sheer.lay) {
  // her three colours, from her bow to where her rubbing strakes begin
  const FORE = sheer.x[0] + 0.04, PIECES = 12;
  for (const sd of [1, -1]) for (const [k, c] of [0xc8202a, 0xf2bd1d, 0x1c7a44].entries()) for (let i = 0; i < PIECES; i++) {
    const [x, y] = [i, i + 1].map((j) => FORE + ((sheer.aft - FORE) * j) / PIECES), [hi, lo] = [0, 1].map((e) => (q) => rail(q) - 0.17 - 0.05 * (k + e));
    lay([[x, lo(x)], [y, lo(y)], [y, hi(y)]], 2, sd, c); lay([[x, lo(x)], [y, hi(y)], [x, hi(x)]], 2, sd, c);
  }
  stripe = index.length / 3;
  // (read from bow to stern on her left, which is +z with the bow at -x; from stern to bow on her right)
  for (const sd of [1, -1]) words('NYAME ADOM', 0.33, 99, 2, sd, 0xfffdf6, (s, h) => { const x = sd * s - 2.4; return [x, rail(x) - 0.8 + h]; });
  if (sheer.stern) { words('NYAME ADOM', 0.27, 2.3, 0, 1, 0xfffdf6, (s, h) => [sheer.stern - 0.56 + h, -s]); words('TEMA', 0.18, 99, 0, 1, 0xfffdf6, (s, h) => [sheer.stern - 0.82 + h, -s]); }
  if (sheer.brow) { const [lo, hi] = sheer.brow; words('PSALM 23', (hi - lo) * 0.62, 1.2, 0, -1, 0x1c1d20, (s, h) => [lo + (hi - lo) * 0.2 + h, s]); }
}

const head = Buffer.alloc(12), n = at.length / 3;
head.write('ACM1'); head.writeUInt32LE(n, 4); head.writeUInt32LE(index.length, 8);
writeFileSync(`${D}/${OUT}.bin`, Buffer.concat([head, Buffer.from(Float32Array.from(at).buffer), Buffer.from(Float32Array.from(ways).buffer), Buffer.alloc(n * 8), Buffer.from(Uint32Array.from(index).buffer)]));
writeFileSync(`${D}/${OUT}.col`, Buffer.from(colours));
console.log(`${OUT}: ${index.length / 3} triangles (${stripe} of the stripe), ${n} corners`);
