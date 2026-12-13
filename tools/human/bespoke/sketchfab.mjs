// The fabrics of the Sketchfab garments on Kobina's drive (clothing/Apparel: "let's also extract the useful fabric in
// them and add to our fabrics", 27 Nov 2026) cut into tiles for the shared fabric library. They are NOT free and NOT
// CC0: each is a Sketchfab model's textures, not Kobina's, saved from Sketchfab's viewer with no licence; Kobina chose
// to add them and to pack the replicas made from them ("Yes, pack them", 27 Nov). fabrics.json and the library's index
// say so on every entry (`cc0: false`, `licence`), so anything that keeps to free fabrics can leave them out.
//
// A garment's maps are its pattern pieces laid over its UVs (4096 px: the colour, the normal, the roughness in a
// channel), so each fabric is cut from one piece where it lies flat and unbroken:
// - the place: a point on the garment as modelled (its back by default, clear of a placket, a pocket and a print on the
//   front), a share across its half-width and up its height, and the triangle there; its UV island the piece;
// - the largest square round that point inside the piece, and the metres one UV unit covers there (its triangles'
//   medians, the model's units scaled so the garment is `heightM` tall: the drive's models are in no one unit);
// - the piece's up on the image (the model's up through its UVs), the tile turned a quarter at a time to it;
// - the largest repeat of the cloth's own pattern in the square, its seams cross-faded so it tiles
//   (binarycloth.mjs's repeatAlong and cut). A print that never repeats (a tie-dye, a painted one) is cut as large as
//   fits and faded at its seams: it shows its repeat on a garment wider than it.
// The tiles go to .cache/sources/sketchfab-fabrics/download/<id>/ (<id>_{diff,nor_gl,rough}_tile.jpg) and the sets to
// fabrics.json's `sketchfab`; tools/human/bespoke/fabric.mjs --all then makes the library's entries (each greyed, and
// in its own colours with its palette).
// (The bomber's varsity-striped rib isn't one: its bands are 6 cm of stripes, no repeat to cut.)
//   node tools/human/bespoke/sketchfab.mjs [<id> …] [--preview <dir>]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { here } from '../../clay.mjs';
import { readPng } from './fabric.mjs';
import { cut, half, luma, repeatAlong, save, transpose } from './binarycloth.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const DRIVE = arg('--from') ?? '/Volumes/Arx 1T/clothing/Apparel';
export const OUT = here('.cache/sources/sketchfab-fabrics/download');
const SOURCES = here('docs/adam/wardrobe/sources/fabrics.json');
export const LICENCE = 'None stated: a Sketchfab model\'s textures (not Kobina\'s), saved from Sketchfab\'s viewer to Kobina\'s drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina\'s own risk (27 Nov 2026).';

/** the work size: the maps as saved */
const WORK = 4096;
/** the seams' cross-fade, a share of the tile */
const BAND = 0.06;
/** the mask's size (px) the pieces are found at */
const MASK = 1024;

/** each fabric as looked at (27 Nov): the garment it is cut from, its name in the picker, its group (fabrics.ts), its
 *  kind, whether it is a knit, the garment's height (m, as worn by its reference: the model's scale), and where on it
 *  (`side`, `x` a share of the half-width to the wearer's left, `y` of the height from the hem). Every one is
 *  patterned (its colours are the cloth's own) */
const SETS = {
  sf_polka_dot: { from: 'Women Ball Print Mini Skirt (1)', title: 'Polka dot', group: 'pattern', kind: 'Print', heightM: 0.42, at: { side: 'back', x: 0.35, y: 0.45 } },
  sf_ginkgo_print: { from: 'Men Floral Printed Apparel Beach Shirt (1)', title: 'Ginkgo leaf print', group: 'pattern', kind: 'Print', heightM: 0.76, at: { side: 'back', x: 0.25, y: 0.45 } },
  sf_brush_print: { from: 'Women Printed Tank Top', title: 'Brushstroke print', group: 'pattern', kind: 'Print', knit: true, heightM: 0.62, at: { side: 'back', x: 0.2, y: 0.4 } },
  sf_watercolour_stripe: { from: 'Men Short Sleeve Oversized Retro Apparel Shirt (1)', title: 'Watercolour stripe', group: 'pattern', kind: 'Print', heightM: 0.78, at: { side: 'back', x: 0.25, y: 0.45 } },
  sf_check_dobby: { from: 'Men Classic Long Sleeve Green Check Dobby Shirt', title: 'Check dobby', group: 'shirting', kind: 'Dobby', heightM: 0.8, at: { side: 'back', x: 0.25, y: 0.45 } },
  sf_tie_dye: { from: 'Men Tie-Dye T-Shirt', title: 'Tie-dye', group: 'pattern', kind: 'Print', knit: true, heightM: 0.74, at: { side: 'back', x: 0.2, y: 0.45 } },
  sf_leather_red: { from: 'Women Classic Solid leather bodycon Mini Skirt', title: 'Leather, smooth', group: 'leather', kind: 'Leather', heightM: 0.4, at: { side: 'front', x: 0.35, y: 0.5 } },
  sf_jacquard_teal: { from: 'Men Fashion Sweatshirt (1)', title: 'Jacquard knit, geometric', group: 'knit', kind: 'Jacquard', knit: true, heightM: 0.7, at: { side: 'back', x: 0.2, y: 0.45 } },
};

/** a roughness map whose channel's mean is under this (0..255) is blank: a cloth's 200 instead */
const ROUGH_BLANK = 12;

/** a garment's maps: the colour and the normal (told apart by the normal's blue), and the roughness and its channel */
function mapsOf(dir, tmp) {
  const pngs = readdirSync(dir).filter((f) => f.endsWith('.png') && !f.startsWith('._') && !f.startsWith('internal_'));
  const rough = pngs.find((f) => /channels=G\.png$/.test(f)) ?? pngs.find((f) => /occlusionRoughnessMetallic/.test(f));
  const rest = pngs.filter((f) => !f.includes('@channels'));
  const mean = (f) => {
    execFileSync('sips', ['-z', '32', '32', '-s', 'format', 'png', `${dir}/${f}`, '--out', `${tmp}/m.png`], { stdio: 'ignore' });
    const im = readPng(readFileSync(`${tmp}/m.png`)), s = [0, 0, 0];
    for (let i = 0; i < 32 * 32; i++) for (let c = 0; c < 3; c++) s[c] += im.px[i * im.ch + Math.min(c, im.ch - 1)] / 1024;
    return s;
  };
  const scored = rest.map((f) => { const [r, g, b] = mean(f); return { f, normal: b > 180 && Math.abs(r - 128) < 40 && Math.abs(g - 128) < 40 }; });
  const nor = scored.find((x) => x.normal)?.f, col = scored.find((x) => !x.normal)?.f;
  if (!col || !nor) throw new Error(`${dir}: no colour and normal maps told apart (${rest.join(', ')})`);
  return { col, nor, rough, roughChannel: rough && /channels=G\.png$/.test(rough) ? 0 : 1 };
}

/** the model: positions, its UVs on the image (v down: three's flipY), its triangles' corners [pos, uv] */
function modelOf(text) {
  const P = [], T = [], tris = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) { const [, x, y, z] = line.split(/\s+/); P.push(+x, +y, +z); }
    else if (line.startsWith('vt ')) { const [, u, v] = line.split(/\s+/); T.push(+u, 1 - +v); }
    else if (line.startsWith('f ')) {
      const c = line.trim().split(/\s+/).slice(1).map((s) => s.split('/').map((k) => +k - 1));
      for (let i = 1; i + 1 < c.length; i++) tris.push(c[0], c[i], c[i + 1]);
    }
  }
  return { P, T, tris };
}

/** the triangles drawn at n px, each pixel its triangle's index + 1 (0 none) */
function raster(m, n) {
  const id = new Int32Array(n * n);
  for (let i = 0; i < m.tris.length; i += 3) {
    const p = [m.tris[i], m.tris[i + 1], m.tris[i + 2]].map((c) => [m.T[2 * c[1]] * n, m.T[2 * c[1] + 1] * n]);
    const x0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0]))), x1 = Math.min(n - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1]))), y1 = Math.min(n - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    const ar = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (!ar) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5, Y = y + 0.5;
      const w0 = ((p[1][0] - X) * (p[2][1] - Y) - (p[2][0] - X) * (p[1][1] - Y)) / ar, w1 = ((p[2][0] - X) * (p[0][1] - Y) - (p[0][0] - X) * (p[2][1] - Y)) / ar;
      if (w0 >= -1e-3 && w1 >= -1e-3 && 1 - w0 - w1 >= -1e-3) id[y * n + x] = i / 3 + 1;
    }
  }
  return id;
}

/** the piece at a point on the garment: the seed pixel (at MASK px), the square round it inside its island ([x0, y0,
 *  x1, y1] at WORK px), the metres a UV unit covers there and the quarter turns that stand it up */
function pieceOf(m, set) {
  const nP = m.P.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < nP; v++) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], m.P[3 * v + c]); hi[c] = Math.max(hi[c], m.P[3 * v + c]); }
  const H = hi[1] - lo[1], unit = set.heightM / H, cx = (lo[0] + hi[0]) / 2, half = (hi[0] - lo[0]) / 2;
  // (+x the wearer's left: the models face +z)
  const x0 = cx + set.at.x * half, y0 = lo[1] + set.at.y * H, back = set.at.side === 'back';
  const cen = (t) => [0, 1, 2].map((c) => (m.P[3 * m.tris[3 * t][0] + c] + m.P[3 * m.tris[3 * t + 1][0] + c] + m.P[3 * m.tris[3 * t + 2][0] + c]) / 3);
  let best = -1, bz = back ? Infinity : -Infinity;
  for (let t = 0; t < m.tris.length / 3; t++) {
    const q = cen(t);
    if (Math.abs(q[0] - x0) > 0.02 * H || Math.abs(q[1] - y0) > 0.02 * H) continue;
    if (back ? q[2] < bz : q[2] > bz) { bz = q[2]; best = t; }
  }
  if (best < 0) throw new Error(`${set.from}: nothing at ${JSON.stringify(set.at)}`);
  const uvc = (t) => [0, 1].map((c) => (m.T[2 * m.tris[3 * t][1] + c] + m.T[2 * m.tris[3 * t + 1][1] + c] + m.T[2 * m.tris[3 * t + 2][1] + c]) / 3);
  const id = raster(m, MASK), seed = uvc(best).map((x) => Math.round(x * MASK));
  // (its island: the drawn pixels joined to the seed's)
  const isl = new Uint8Array(MASK * MASK), stack = [seed[1] * MASK + seed[0]];
  if (!id[stack[0]]) throw new Error(`${set.from}: the seed isn't on a drawn piece`);
  isl[stack[0]] = 1;
  while (stack.length) {
    const p = stack.pop(), x = p % MASK, y = (p - x) / MASK;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy, q = Y * MASK + X;
      if (X >= 0 && Y >= 0 && X < MASK && Y < MASK && !isl[q] && id[q]) { isl[q] = 1; stack.push(q); }
    }
  }
  // (the largest square round the seed inside it, a margin in)
  const inside = (r) => {
    for (let t = -r; t <= r; t++) for (const [x, y] of [[seed[0] + t, seed[1] - r], [seed[0] + t, seed[1] + r], [seed[0] - r, seed[1] + t], [seed[0] + r, seed[1] + t]]) if (x < 0 || y < 0 || x >= MASK || y >= MASK || !isl[y * MASK + x]) return false;
    return true;
  };
  let r = 1;
  while (inside(r + 1)) r++;
  r = Math.max(4, Math.floor(r * 0.94));
  const k = WORK / MASK, sq = [seed[0] - r, seed[1] - r, seed[0] + r, seed[1] + r].map((v) => v * k);
  // (its triangles: the metres a UV unit covers along u and v, and the model's up on the image)
  const su = [], sv = [], up = [0, 0];
  const tset = new Set();
  for (let y = seed[1] - r; y <= seed[1] + r; y++) for (let x = seed[0] - r; x <= seed[0] + r; x++) if (id[y * MASK + x]) tset.add(id[y * MASK + x] - 1);
  for (const t of tset) {
    const [a, b, c] = [m.tris[3 * t], m.tris[3 * t + 1], m.tris[3 * t + 2]];
    const t1u = m.T[2 * b[1]] - m.T[2 * a[1]], t1v = m.T[2 * b[1] + 1] - m.T[2 * a[1] + 1], t2u = m.T[2 * c[1]] - m.T[2 * a[1]], t2v = m.T[2 * c[1] + 1] - m.T[2 * a[1] + 1];
    const det = t1u * t2v - t2u * t1v;
    if (Math.abs(det) < 1e-12) continue;
    const e1 = [0, 1, 2].map((q) => (m.P[3 * b[0] + q] - m.P[3 * a[0] + q]) * unit), e2 = [0, 1, 2].map((q) => (m.P[3 * c[0] + q] - m.P[3 * a[0] + q]) * unit);
    const Pu = e1.map((x, q) => (x * t2v - e2[q] * t1v) / det), Pv = e1.map((x, q) => (e2[q] * t1u - x * t2u) / det);
    su.push(Math.hypot(...Pu)); sv.push(Math.hypot(...Pv));
    // (y's gradient on the image: the direction up the garment there, in UV)
    const gu = Pu[1] / (Pu[1] * Pu[1] + Pv[1] * Pv[1] || 1), gv = Pv[1] / (Pu[1] * Pu[1] + Pv[1] * Pv[1] || 1);
    up[0] += gu; up[1] += gv;
  }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  // (up on the image is -v; the turns, clockwise, that bring the piece's up there)
  const ang = Math.atan2(up[0], -up[1]), turns = ((-Math.round(ang / (Math.PI / 2)) % 4) + 4) % 4;
  return { sq, mPerUv: [med(su), med(sv)], turns, seed, r, tris: tset.size };
}

/** a tile's channels turned a quarter clockwise `k` times (its normal's slopes with it) */
function turn(S, d, n, rgh, k) {
  const rot = (a) => { const o = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) o[y * S + x] = a[(S - 1 - x) * S + y]; return o; };
  for (let i = 0; i < k; i++) {
    d.chans = d.chans.map(rot); rgh.chans = rgh.chans.map(rot);
    const [nx, ny] = n.chans.map(rot);
    n.chans = [ny, nx.map((v) => 255 - v)];
  }
}

/** one fabric cut: its fabrics.json entry */
function makeSet(id, tmp, preview) {
  const set = SETS[id], dir = `${DRIVE}/${set.from}`;
  if (!existsSync(`${dir}/model_0.obj`)) throw new Error(`${dir}: not unzipped (model_0.obj)`);
  const maps = mapsOf(dir, tmp), m = modelOf(readFileSync(`${dir}/model_0.obj`, 'utf8'));
  const pc = pieceOf(m, set);
  const load = (f, n) => { execFileSync('sips', ['-z', String(n), String(n), '-s', 'format', 'png', `${dir}/${f}`, '--out', `${tmp}/l.png`], { stdio: 'ignore' }); return readPng(readFileSync(`${tmp}/l.png`)); };
  const col = load(maps.col, WORK), nor = load(maps.nor, WORK), rough = maps.rough ? load(maps.rough, WORK) : null;
  const sq = pc.sq;
  const L = luma(col), L1 = half(L, WORK, WORK), L2 = half(L1, WORK / 2, WORK / 2);
  const pyr = [{ L: L2, w: WORK / 4 }, { L: L1, w: WORK / 2 }, { L, w: WORK }];
  const [W, dA] = repeatAlong(pyr, sq, WORK);
  const pyrT = pyr.map((p) => ({ L: transpose(p.L, p.w, p.w), w: p.w }));
  const [Hh, dB] = repeatAlong(pyrT, [sq[1], sq[0], sq[3], sq[2]], WORK);
  const A = [W, dA], B = [dB, Hh], S = Math.round((Math.hypot(...A) + Math.hypot(...B)) / 2), b = Math.round(BAND * S);
  const c = [(sq[0] + sq[2]) / 2, (sq[1] + sq[3]) / 2], p0 = [c[0] - (A[0] + B[0]) / 2, c[1] - (A[1] + B[1]) / 2];
  const d = cut(col, [0, 1, 2], p0, A, B, S, b), n = cut(nor, [0, 1], p0, A, B, S, b);
  // (a roughness map near black all over says nothing: the printed tank's and the check dobby's, every channel about
  // 0, which drew them as mirrors. A cloth's roughness then, as for a garment with none)
  const rc = rough ? Math.min(maps.roughChannel, rough.ch - 1) : 0;
  let rMean = 0;
  if (rough) { const k = rough.px.length / rough.ch; for (let i = 0; i < k; i += 7) rMean += (7 * rough.px[i * rough.ch + rc]) / k; }
  const r = rough && rMean >= ROUGH_BLANK ? cut(rough, [rc], p0, A, B, S, b) : { chans: [new Float32Array(S * S).fill(200)] };
  turn(S, d, n, r, pc.turns);
  const nz = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) { const x = n.chans[0][i] / 127.5 - 1, y = n.chans[1][i] / 127.5 - 1; nz[i] = 127.5 + 127.5 * Math.sqrt(Math.max(0.05, 1 - x * x - y * y)); }
  const out = `${OUT}/${id}`;
  mkdirSync(out, { recursive: true });
  const files = [`${id}_diff_tile.jpg`, `${id}_nor_gl_tile.jpg`, `${id}_rough_tile.jpg`];
  save(`${out}/${files[0]}`, S, d.chans, tmp);
  save(`${out}/${files[1]}`, S, [...n.chans, nz], tmp, 95);
  save(`${out}/${files[2]}`, S, r.chans, tmp);
  if (preview) {
    mkdirSync(preview, { recursive: true });
    const P = 2 * S, px = [0, 1, 2].map(() => new Float32Array(P * P));
    for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) for (let k = 0; k < 3; k++) px[k][y * P + x] = d.chans[k][(y % S) * S + (x % S)];
    save(`${preview}/${id}_2x2.jpg`, P, px, tmp, 85);
    execFileSync('sips', ['-Z', '640', `${preview}/${id}_2x2.jpg`], { stdio: 'ignore' });
  }
  const mpp = pc.mPerUv.map((x) => x / WORK), cutM = [Math.hypot(...A) * mpp[0], Math.hypot(...B) * mpp[1]].map((x) => +x.toFixed(4));
  const size = pc.turns % 2 ? [cutM[1], cutM[0]] : cutM;
  console.log(`${id}: ${set.from}; ${maps.col} / ${maps.nor}${maps.rough ? ` / ${maps.rough}` : ''}; square ${Math.round(sq[2] - sq[0])} px over ${pc.tris} triangles, ${(pc.mPerUv[0] * 100).toFixed(1)} × ${(pc.mPerUv[1] * 100).toFixed(1)} cm a UV unit, turned ${pc.turns}; tile ${size.map((x) => (x * 100).toFixed(1)).join(' × ')} cm (${W}×${Hh} px, lean ${dA}, ${dB}); fades' correlation ${d.rho.join(' ')}`);
  const knit = !!set.knit;
  return {
    source: 'sketchfab-fabrics', id, name: set.title, kind: set.kind, categories: [knit ? 'knit' : 'woven', set.kind.toLowerCase()],
    tags: [knit ? 'knit' : 'woven', set.kind.toLowerCase(), 'patterned'], group: set.group, patterned: true,
    sizeM: size, maps: files, author: 'unknown (a Sketchfab model)', via: 'Sketchfab', listing: `${set.from} (Sketchfab)`,
    licence: LICENCE, cc0: false, drive: `clothing/Apparel/${set.from}`,
    tile: { of: WORK, square: sq.map(Math.round), across: A, down: B, mPerUv: pc.mPerUv.map((x) => +x.toFixed(5)), heightM: set.heightM, at: set.at, fade: BAND, ...(pc.turns ? { turned: `${pc.turns} quarter${pc.turns > 1 ? 's' : ''} clockwise` } : {}) },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(DRIVE)) throw new Error(`${DRIVE} isn't there (the drive mounted?)`);
  const want = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !['--from', '--preview'].includes(all[i - 1]));
  const ids = want.length ? want : Object.keys(SETS), preview = arg('--preview'), tmp = `${tmpdir()}/sketchfab-${process.pid}`;
  mkdirSync(tmp, { recursive: true });
  const made = [];
  try { for (const id of ids) made.push(makeSet(id, tmp, preview)); } finally { rmSync(tmp, { recursive: true, force: true }); }
  const j = JSON.parse(readFileSync(SOURCES, 'utf8'));
  const keep = (j.sketchfab ?? []).filter((e) => !made.some((x) => x.id === e.id));
  j.sketchfab = [...keep, ...made].sort((a, c) => a.id.localeCompare(c.id));
  j.about = `${j.about.replace(/ sketchfab: .*$/, '')} sketchfab: NOT CC0 and NOT free. Fabrics cut from Sketchfab garments' textures (not Kobina's, no licence) saved to Kobina's drive (clothing/Apparel) and added at Kobina's own risk on 27 Nov 2026, with the replicas made from them; their tiles are cut by tools/human/bespoke/sketchfab.mjs (sizeM from the garment's model at its reference's height), each entry's licence and cc0 say so.`;
  writeFileSync(SOURCES, JSON.stringify(j, null, 1));
  console.log(`fabrics.json: ${j.sketchfab.length} Sketchfab fabrics`);
}
