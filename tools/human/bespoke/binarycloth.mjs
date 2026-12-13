// Binary Cloth's fabric swatches (Kobina's drive, clothing/Fabric: "I have fabric here … add them", 27 Nov 2026) made
// into tiles for the shared fabric library. They are NOT free and NOT CC0: each is a paid Fab.com listing ("<KIND>
// Seamless Fabric Texture_<SKU>", Binary Cloth) with no licence stated, saved from Fab's 3D viewer. Kobina chose to add
// them anyway, at their own risk (27 Nov); fabrics.json and the library's index say so on every entry (`cc0: false`,
// `licence`), so anything that keeps to free fabrics can leave them out.
//
// What the viewer saved is a glTF swatch, not a tile: model_0.obj (a ~27 cm square of cloth draped over a form) and its
// maps, 4096 px over its UVs: Image_0_1 the colour, Image_1_0 the normal (GL), Image_2_2@channels=G the roughness (B,
// the metalness, is 0), the cloth's outline a rounded square with black round it. So each set's tile is cut here:
// - its scale from the model: the metres one UV unit covers (each triangle's, the middle's median), so the tile's
//   real size is known;
// - the largest repeat of the cloth's own pattern that fits inside the outline, found by matching the cloth against
//   itself shifted (a stripe's, a print's repeat, a knit's wales), at 512, 1024 and 2048 px, a lean of up to 3%
//   allowed (a photograph's slight skew);
// - cut along that repeat and its seams cross-faded over 6% of the tile, the two sides' contrast kept (blended as
//   their correlation says, so a random weave's grain isn't averaged away), so it tiles;
// - a knit turned a quarter: Binary Cloth photographs knits with their wales across (a striped jersey's knitted-in
//   stripes run up and down its pictures, a rib's ribs across), a garment wears them up and down. Woven prints are
//   upright as they are.
// The tiles go to .cache/sources/binarycloth-fabrics/download/<SKU>/ (Poly Haven's layout: <SKU>_{diff,nor_gl,rough}
// _tile.jpg) and the sets to fabrics.json's `binarycloth`; tools/human/bespoke/fabric.mjs --all then makes the library's
// entries from them (each greyed, and a patterned one also in its own colours).
//   node tools/human/bespoke/binarycloth.mjs [--from <dir>] [<SKU> …] [--preview <dir>]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { here } from '../../clay.mjs';
import { pngBytes, readPng } from './fabric.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const DRIVE = arg('--from') ?? '/Volumes/Arx 1T/clothing/Fabric';
export const OUT = here('.cache/sources/binarycloth-fabrics/download');
const SOURCES = here('docs/adam/wardrobe/sources/fabrics.json');
export const LICENCE = 'None stated: a paid Fab.com listing by Binary Cloth, saved from Fab\'s 3D viewer. Not free, not CC0. Added at Kobina\'s own risk (27 Nov 2026).';

/** the work size (px over the swatch's UVs): the viewer's 4096 halved */
const WORK = 2048;
/** the seams' cross-fade, a share of the tile */
const BAND = 0.06;
/** the lean a repeat may have, a share of the tile */
const LEAN = 0.03;

const KINDS = { FLE: 'Fleece', INT: 'Interlock', JAC: 'Jacquard', JER: 'Jersey', RIB: 'Rib', PLA: 'Plain weave', POP: 'Poplin', OXF: 'Oxford', DOB: 'Dobby', TER: 'Terry' };
/** each set as looked at (27 Nov): its name in the picker, its group (fabrics.ts), whether its colour map's large shapes
 *  are the cloth's own (stripes, a print: not evened, and offered in its own colours too); `note` anything to know */
const SETS = {
  BCKFLE00662: { title: 'Striped fleece', group: 'fleece', patterned: true },
  BCKFLE03059: { title: 'Fleece, smooth', group: 'fleece' },
  BCKFLE03065: { title: 'Fleece, shadow stripe', group: 'fleece', patterned: true },
  BCKINT03526: { title: 'Interlock, pinstripe', group: 'knit', patterned: true },
  BCKJAC00856: { title: 'Jacquard, wave stripe', group: 'knit', patterned: true },
  BCKJAC03245: { title: 'Jacquard, raised', group: 'dressy', patterned: true },
  BCKJER00451: { title: 'Jersey, striped', group: 'knit', patterned: true },
  BCKJER00854: { title: 'Jersey, banded', group: 'knit', patterned: true },
  BCKJER02861: { title: 'Floral jersey', group: 'pattern', patterned: true },
  BCKRIB00428: { title: 'Rib, heathered', group: 'knit' },
  BCWPLA03794: { title: 'Floral print', group: 'pattern', patterned: true },
  BCWPLA03795: { title: 'Bouquet print', group: 'pattern', patterned: true },
  BCWPLA2775: { title: 'Hello Kitty print', group: 'pattern', patterned: true, note: 'A Sanrio character print (Hello Kitty): someone else\'s character on top of the missing licence.' },
  BCWPLA2781: { title: 'Leopard print', group: 'pattern', patterned: true },
  BCWPOP02812: { title: 'Leaf print poplin', group: 'pattern', patterned: true },
};
const NEED = ['Image_0_1.png', 'Image_1_0.png', 'Image_2_2@channels=G.png', 'model_0.obj'];

/** the drive's copies of a SKU: its folder or zip with the colour, normal and roughness maps and the model (several are
 *  saved twice, some empty), else what it has */
function findSet(id, tmp) {
  const names = readdirSync(DRIVE).filter((n) => n.includes(`_${id}`) && !n.startsWith('._')).sort();
  for (const n of names.filter((x) => !x.endsWith('.zip'))) {
    if (NEED.every((f) => existsSync(`${DRIVE}/${n}/${f}`))) return { dir: `${DRIVE}/${n}`, drive: n };
  }
  for (const n of names.filter((x) => x.endsWith('.zip'))) {
    let list = [];
    try { list = execFileSync('unzip', ['-Z1', `${DRIVE}/${n}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n'); } catch { /* empty */ }
    if (NEED.every((f) => list.includes(f))) {
      const dir = `${tmp}/${id}`;
      mkdirSync(dir, { recursive: true });
      execFileSync('unzip', ['-o', '-j', '-q', `${DRIVE}/${n}`, ...NEED, '-d', dir]);
      return { dir, drive: n };
    }
  }
  return null;
}

/** the swatch model's UV triangles and the metres one UV unit covers along u and v (the middle's medians), and how much
 *  that varies (the middle half's spread over the median) */
function modelOf(text) {
  const P = [], T = [], tris = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) { const [, x, y, z] = line.split(/\s+/); P.push(+x, +y, +z); }
    else if (line.startsWith('vt ')) { const [, u, v] = line.split(/\s+/); T.push(+u, -v); } // (its v down the image)
    else if (line.startsWith('f ')) {
      const c = line.trim().split(/\s+/).slice(1).map((s) => s.split('/').map((k) => +k - 1));
      for (let i = 1; i + 1 < c.length; i++) tris.push(c[0], c[i], c[i + 1]);
    }
  }
  const su = [], sv = [];
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
    const ta = a[1], tb = b[1], tc = c[1], pa = a[0], pb = b[0], pc = c[0];
    const cu = (T[2 * ta] + T[2 * tb] + T[2 * tc]) / 3, cv = (T[2 * ta + 1] + T[2 * tb + 1] + T[2 * tc + 1]) / 3;
    if (cu < 0.3 || cu > 0.7 || cv < 0.3 || cv > 0.7) continue;
    const t1u = T[2 * tb] - T[2 * ta], t1v = T[2 * tb + 1] - T[2 * ta + 1], t2u = T[2 * tc] - T[2 * ta], t2v = T[2 * tc + 1] - T[2 * ta + 1];
    const det = t1u * t2v - t2u * t1v;
    if (Math.abs(det) < 1e-12) continue;
    const e1 = [0, 1, 2].map((k) => P[3 * pb + k] - P[3 * pa + k]), e2 = [0, 1, 2].map((k) => P[3 * pc + k] - P[3 * pa + k]);
    const Pu = e1.map((x, k) => (x * t2v - e2[k] * t1v) / det), Pv = e1.map((x, k) => (e2[k] * t1u - x * t2u) / det);
    su.push(Math.hypot(...Pu)); sv.push(Math.hypot(...Pv));
  }
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return { m: s[s.length >> 1], q: (s[Math.floor(0.75 * s.length)] - s[Math.floor(0.25 * s.length)]) / s[s.length >> 1] }; };
  const u = med(su), v = med(sv);
  return { T, tris, mPerUv: [u.m, v.m], spread: Math.max(u.q, v.q) };
}

/** the cloth's outline at n px (the model's UV triangles drawn), 1 inside */
function outline(m, n) {
  const mask = new Uint8Array(n * n);
  for (let i = 0; i < m.tris.length; i += 3) {
    const p = [m.tris[i], m.tris[i + 1], m.tris[i + 2]].map((c) => [m.T[2 * c[1]] * n, m.T[2 * c[1] + 1] * n]);
    const x0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0]))), x1 = Math.min(n - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1]))), y1 = Math.min(n - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    const ar = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (!ar) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5, Y = y + 0.5;
      const w0 = ((p[1][0] - X) * (p[2][1] - Y) - (p[2][0] - X) * (p[1][1] - Y)) / ar, w1 = ((p[2][0] - X) * (p[0][1] - Y) - (p[0][0] - X) * (p[2][1] - Y)) / ar;
      if (w0 >= -1e-3 && w1 >= -1e-3 && 1 - w0 - w1 >= -1e-3) mask[y * n + x] = 1;
    }
  }
  return mask;
}

/** the largest square round the outline's middle inside it, a margin in: [x0, y0, x1, y1] at n px */
function safeSquare(mask, n) {
  let cx = 0, cy = 0, k = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (mask[y * n + x]) { cx += x; cy += y; k++; }
  cx = Math.round(cx / k); cy = Math.round(cy / k);
  let s = 1;
  const inside = (r) => {
    for (let t = -r; t <= r; t++) for (const [x, y] of [[cx + t, cy - r], [cx + t, cy + r], [cx - r, cy + t], [cx + r, cy + t]]) if (x < 0 || y < 0 || x >= n || y >= n || !mask[y * n + x]) return false;
    return true;
  };
  while (inside(s + 1)) s++;
  s = Math.floor(s * 0.97);
  return [cx - s, cy - s, cx + s, cy + s];
}

/** an image's luminance (its RGB's mean, 0–1) */
export function luma(im) {
  const L = new Float32Array(im.w * im.h);
  for (let i = 0; i < L.length; i++) L[i] = (im.px[i * im.ch] + im.px[i * im.ch + 1] + im.px[i * im.ch + 2]) / 765;
  return L;
}
/** half the size, 2×2 averaged */
export function half(L, w, h) {
  const W = w >> 1, H = h >> 1, o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = (L[2 * y * w + 2 * x] + L[2 * y * w + 2 * x + 1] + L[(2 * y + 1) * w + 2 * x] + L[(2 * y + 1) * w + 2 * x + 1]) / 4;
  return o;
}
export function transpose(L, w, h) { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[x * h + y] = L[y * w + x]; return o; }

/** the mismatch (mean squared) of the cloth with itself shifted by (W, d), over the strip of columns [sx - b, sx + b)
 *  and rows [ya, yb) */
function mismatch(L, w, W, d, sx, b, ya, yb, step) {
  let e = 0, n = 0;
  for (let y = ya; y < yb; y += step) {
    const r = y * w, r2 = (y + d) * w + W;
    for (let x = sx - b; x < sx + b; x++) { const q = L[r + x] - L[r2 + x]; e += q * q; n++; }
  }
  return e / n;
}

/** the repeat along x (a transposed image's: along y) inside `sq` (at `work` px): [W, d], searched at a quarter of it,
 *  refined at a half and the whole */
export function repeatAlong(pyr, sq, work = WORK) {
  // (each level: the image, its width, the square at its size)
  let best = null;
  for (let lv = 0; lv < pyr.length; lv++) {
    const { L, w } = pyr[lv], f = w / work, [x0, y0, x1, y1] = sq.map((v) => Math.round(v * f));
    const side = x1 - x0, b = Math.max(2, Math.round(BAND * side / (1 + 2 * BAND))), D = Math.max(1, Math.round(LEAN * side));
    const sx = x0 + b, ya = y0 + D, yb = y1 - D, Wmax = x1 - b - sx;
    let cands;
    if (!best) {
      cands = [];
      for (let W = Math.round(0.6 * Wmax); W <= Wmax; W++) for (let d = -D; d <= D; d++) cands.push([W, d]);
    } else {
      const k = w / pyr[lv - 1].w, R = 3;
      cands = [];
      for (let W = Math.round(best[0] * k) - R; W <= Math.round(best[0] * k) + R; W++) for (let d = Math.round(best[1] * k) - R; d <= Math.round(best[1] * k) + R; d++) if (W <= Wmax && Math.abs(d) <= D) cands.push([W, d]);
    }
    const step = lv === 0 ? 1 : 2;
    const scored = cands.map(([W, d]) => [W, d, mismatch(L, w, W, d, sx, b, ya, yb, step)]);
    if (!best) {
      // (the deepest match's depth: the largest repeat within 15% of it, so a pattern's longest whole repeat that fits)
      const byW = new Map();
      for (const s of scored) if (!byW.has(s[0]) || s[2] < byW.get(s[0])[2]) byW.set(s[0], s);
      const es = [...byW.values()].map((s) => s[2]).sort((a, c) => a - c), lo = es[0], mid = es[es.length >> 1];
      const ok = [...byW.values()].filter((s) => s[2] <= lo + 0.15 * (mid - lo));
      best = ok.reduce((a, c) => (c[0] > a[0] || (c[0] === a[0] && Math.abs(c[1]) < Math.abs(a[1])) ? c : a));
    } else best = scored.reduce((a, c) => (c[2] < a[2] ? c : a));
  }
  return [best[0], best[1]];
}

/** an image sampled bilinearly at (x, y): its channel `c` */
function at(im, x, y, c) {
  const x0 = Math.max(0, Math.min(im.w - 2, Math.floor(x))), y0 = Math.max(0, Math.min(im.h - 2, Math.floor(y))), fx = x - x0, fy = y - y0;
  const p = (xx, yy) => im.px[(yy * im.w + xx) * im.ch + c];
  return (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy;
}

/** the tile cut from `im`'s channels `chans` along the repeats A (across) and B (down) from p0, S px square, its seams
 *  cross-faded over b px: Float32 per channel. Each fade blends the two sides by their correlation, so their contrast
 *  holds (where they are one cloth, a plain mix; where they're unrelated, a mix lifted back to the cloth's spread) */
export function cut(im, chans, p0, A, B, S, b) {
  const E = S + 2 * b, ext = chans.map(() => new Float32Array(E * E));
  for (let v = 0; v < E; v++) for (let u = 0; u < E; u++) {
    const s = (u - b) / S, t = (v - b) / S, x = p0[0] + s * A[0] + t * B[0], y = p0[1] + s * A[1] + t * B[1];
    chans.forEach((c, k) => { ext[k][v * E + u] = at(im, x, y, c); });
  }
  const smooth = (t) => t * t * (3 - 2 * t);
  const fade = (src, w, h, across) => {
    // (src w×h; across: fading along x, the output S wide and h high; else along y, w wide and S high)
    const ow = across ? S : w, oh = across ? h : S, out = new Float32Array(ow * oh);
    const get = (x, y) => src[y * w + x];
    let m = 0;
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) m += across ? get(x + b, y) : get(x, y + b);
    m /= ow * oh;
    // (the two sides' correlation over the band)
    let sgg = 0, shh = 0, sgh = 0;
    for (let i = 0; i < (across ? h : w); i++) for (let j = 0; j < b; j++) {
      const g = across ? get(j + b, i) - m : get(i, j + b) - m, hh = across ? get(j + b + S, i) - m : get(i, j + b + S) - m;
      sgg += g * g; shh += hh * hh; sgh += g * hh;
    }
    const rho = Math.max(0, Math.min(1, sgh / Math.sqrt(sgg * shh || 1)));
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const q = across ? x : y, g = across ? get(x + b, y) : get(x, y + b);
      let o = q < b ? q : q >= S - b ? q - S : null;
      if (o === null) { out[y * ow + x] = g; continue; }
      const wh = 0.5 * (1 - smooth(Math.abs((o < 0 ? S - q : q) / b))), wg = 1 - wh;
      const hh = across ? get(x + b + (o < 0 ? -S : S), y) : get(x, y + b + (o < 0 ? -S : S));
      out[y * ow + x] = m + (wg * (g - m) + wh * (hh - m)) / Math.sqrt(wg * wg + wh * wh + 2 * wg * wh * rho);
    }
    return { out, rho };
  };
  const rhos = [];
  const res = ext.map((e) => {
    const a = fade(e, E, E, true), c = fade(a.out, S, E, false);
    rhos.push(+a.rho.toFixed(2), +c.rho.toFixed(2));
    return c.out;
  });
  return { chans: res, rho: rhos };
}

const bytes = (f) => Math.max(0, Math.min(255, Math.round(f)));
export function save(file, S, chans, tmp, q = 92) {
  const ch = chans.length, px = new Uint8Array(S * S * ch);
  for (let i = 0; i < S * S; i++) for (let k = 0; k < ch; k++) px[i * ch + k] = bytes(chans[k][i]);
  writeFileSync(`${tmp}/o.png`, pngBytes(S, S, px, ch));
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(q), `${tmp}/o.png`, '--out', file], { stdio: 'ignore' });
}

/** one set made into its tile: its fabrics.json entry */
function makeSet(id, tmp, preview) {
  const set = SETS[id], found = findSet(id, tmp);
  if (!found) throw new Error(`no copy of ${id} with its colour, normal and roughness maps in ${DRIVE}`);
  const m = modelOf(readFileSync(`${found.dir}/model_0.obj`, 'utf8'));
  const load = (f, n) => { execFileSync('sips', ['-z', String(n), String(n), '-s', 'format', 'png', `${found.dir}/${f}`, '--out', `${tmp}/l.png`], { stdio: 'ignore' }); return readPng(readFileSync(`${tmp}/l.png`)); };
  const col = load('Image_0_1.png', WORK), nor = load('Image_1_0.png', WORK), rough = load('Image_2_2@channels=G.png', WORK);
  const sq = safeSquare(outline(m, WORK), WORK);
  // (the repeats: across on the image, down on it transposed)
  const L = luma(col), L1 = half(L, WORK, WORK), L2 = half(L1, WORK / 2, WORK / 2);
  const pyr = [{ L: L2, w: WORK / 4 }, { L: L1, w: WORK / 2 }, { L, w: WORK }];
  const [W, dA] = repeatAlong(pyr, sq);
  const pyrT = pyr.map((p) => ({ L: transpose(p.L, p.w, p.w), w: p.w }));
  const [H, dB] = repeatAlong(pyrT, [sq[1], sq[0], sq[3], sq[2]]);
  const A = [W, dA], B = [dB, H], S = Math.round((Math.hypot(...A) + Math.hypot(...B)) / 2), b = Math.round(BAND * S);
  const c = [(sq[0] + sq[2]) / 2, (sq[1] + sq[3]) / 2], p0 = [c[0] - (A[0] + B[0]) / 2, c[1] - (A[1] + B[1]) / 2];
  // (the cut, its fades in, inside the square)
  const reach = [[-b, -b], [S + b, -b], [-b, S + b], [S + b, S + b]].map(([u, v]) => [p0[0] + (u / S) * A[0] + (v / S) * B[0], p0[1] + (u / S) * A[1] + (v / S) * B[1]]);
  const outside = reach.some(([x, y]) => x < sq[0] - 2 || y < sq[1] - 2 || x > sq[2] + 2 || y > sq[3] + 2);
  const dir = `${OUT}/${id}`;
  mkdirSync(dir, { recursive: true });
  const d = cut(col, [0, 1, 2], p0, A, B, S, b), n = cut(nor, [0, 1], p0, A, B, S, b), r = cut(rough, [1], p0, A, B, S, b);
  // (a knit turned a quarter, its wales up the tile as on a garment: Binary Cloth photographs them across, a striped
  // jersey's knitted-in stripes up and down. Its normal's slopes turned with it: across now its up, up its left)
  const turn = id.startsWith('BCK');
  if (turn) {
    const rot = (a) => { const o = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) o[y * S + x] = a[(S - 1 - x) * S + y]; return o; };
    d.chans = d.chans.map(rot); r.chans = r.chans.map(rot);
    const [nx, ny] = n.chans.map(rot);
    n.chans = [ny, nx.map((v) => 255 - v)];
  }
  // (the normal's depth made up again from its blended slopes)
  const nz = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) { const x = n.chans[0][i] / 127.5 - 1, y = n.chans[1][i] / 127.5 - 1; nz[i] = 127.5 + 127.5 * Math.sqrt(Math.max(0.05, 1 - x * x - y * y)); }
  const maps = [`${id}_diff_tile.jpg`, `${id}_nor_gl_tile.jpg`, `${id}_rough_tile.jpg`];
  save(`${dir}/${maps[0]}`, S, d.chans, tmp);
  save(`${dir}/${maps[1]}`, S, [...n.chans, nz], tmp, 95);
  save(`${dir}/${maps[2]}`, S, r.chans, tmp);
  if (preview) {
    // (the colour tiled 2×2, to look at its seams)
    mkdirSync(preview, { recursive: true });
    const P = 2 * S, px = [0, 1, 2].map(() => new Float32Array(P * P));
    for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) for (let k = 0; k < 3; k++) px[k][y * P + x] = d.chans[k][(y % S) * S + (x % S)];
    save(`${preview}/${id}_2x2.jpg`, P, px, tmp, 85);
    // (and where the four meet, as cut)
    execFileSync('sips', ['-c', '480', '480', `${preview}/${id}_2x2.jpg`, '--out', `${preview}/${id}_seam.jpg`], { stdio: 'ignore' });
    execFileSync('sips', ['-Z', '768', `${preview}/${id}_2x2.jpg`], { stdio: 'ignore' });
  }
  const mpp = m.mPerUv.map((x) => x / WORK), cutM = [Math.hypot(...A) * mpp[0], Math.hypot(...B) * mpp[1]].map((x) => +x.toFixed(4));
  const size = turn ? [cutM[1], cutM[0]] : cutM;
  const kind = KINDS[id.slice(3, 6)] ?? id.slice(3, 6), knit = id.startsWith('BCK');
  console.log(`${id}: ${found.drive}; tile ${size.map((x) => (x * 100).toFixed(1)).join(' × ')} cm (${W}×${H} px of ${WORK}, lean ${dA}, ${dB}); ${(m.mPerUv[0] * 100).toFixed(1)} × ${(m.mPerUv[1] * 100).toFixed(1)} cm a UV unit, spread ${(100 * m.spread).toFixed(1)}%; fades' correlation ${d.rho.join(' ')}${outside ? '; REACHES PAST THE OUTLINE' : ''}`);
  return {
    source: 'binarycloth-fabrics', id, name: set.title, kind, categories: [knit ? 'knit' : 'woven', kind.toLowerCase()],
    tags: [knit ? 'knit' : 'woven', kind.toLowerCase(), ...(set.patterned ? ['patterned'] : [])], group: set.group, ...(set.patterned ? { patterned: true } : {}),
    sizeM: size, maps, author: 'Binary Cloth', via: 'Fab.com', listing: `${found.drive.replace(/( \(\d\))?(\.zip)?$/, '')} (Binary Cloth, Fab.com)`,
    licence: LICENCE, cc0: false, drive: `clothing/Fabric/${found.drive}`, ...(set.note ? { note: set.note } : {}),
    tile: { of: WORK, across: A, down: B, mPerUv: m.mPerUv.map((x) => +x.toFixed(5)), fade: BAND, ...(turn ? { turned: 'a quarter clockwise' } : {}) },
  };
}

/** the drive's SKUs that can't be made: no colour map saved, only the model (or the metalness) */
function skipped() {
  const all = new Map();
  for (const n of readdirSync(DRIVE)) {
    const mm = n.match(/^(\w+) Seamless Fabric Texture_(BC[A-Z]+\d+)/);
    if (mm && !n.startsWith('._')) all.set(mm[2], mm[1]);
  }
  return [...all].filter(([id]) => !SETS[id]).sort().map(([id, kind]) => ({ id, kind: kind[0] + kind.slice(1).toLowerCase(), why: 'no colour or normal map saved on the drive (only the swatch model, some its metalness and ground shadow)' }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(DRIVE)) throw new Error(`${DRIVE} isn't there (the drive mounted?)`);
  const want = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !['--from', '--preview'].includes(all[i - 1]));
  const ids = want.length ? want : Object.keys(SETS), preview = arg('--preview'), tmp = `${tmpdir()}/binarycloth-${process.pid}`;
  mkdirSync(tmp, { recursive: true });
  const made = [];
  try { for (const id of ids) made.push(makeSet(id, tmp, preview)); } finally { rmSync(tmp, { recursive: true, force: true }); }
  const j = JSON.parse(readFileSync(SOURCES, 'utf8'));
  const keep = (j.binarycloth ?? []).filter((e) => !made.some((x) => x.id === e.id));
  j.binarycloth = [...keep, ...made].sort((a, c) => a.id.localeCompare(c.id));
  j.binaryclothSkipped = skipped();
  j.about = `${j.about.replace(/ binarycloth: .*$/, '')} binarycloth: NOT CC0 and NOT free. Binary Cloth's swatches, paid Fab.com listings with no licence stated, saved from Fab's 3D viewer to Kobina's drive (clothing/Fabric) and added at Kobina's own risk on 27 Nov 2026; their tiles are cut by tools/human/bespoke/binarycloth.mjs (sizeM from the swatch model), each entry's licence and cc0 say so, and binaryclothSkipped lists the drive's sets without maps.`;
  writeFileSync(SOURCES, JSON.stringify(j, null, 1));
  console.log(`fabrics.json: ${j.binarycloth.length} Binary Cloth sets, ${j.binaryclothSkipped.length} on the drive without maps`);
}
