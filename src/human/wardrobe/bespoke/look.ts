// Bespoke's look (ADR-0028 §6, PROMPT P3.3): a made garment's detail over its own UVs, for the editor (the street draws
// no maps). One RGBA atlas a garment, its UV islands packed into it at DETAIL.pxPerM texels a metre:
//   R     the seams: under ½ a groove's shadow (a seam, a hem's fold, a part's edge, a pocket's mouth), the cloth darkened
//         by twice it; over ½ a thread's cover (the topstitching beside them, a hem's stitch rows, a fly's J), the
//         thread's colour laid over by twice what is over ½;
//   G, B  the folds' normal: their slope along u and along v (½ flat, 0 and 1 a slope of ∓FOLD_SLOPE), at full strength;
//   A     the region the folds are of, (index + 1) × REGION_STEP (0 none), whose bend the view blends them in by.
// The atlas's right half (x past its width's half, the islands at the same places) is the topstitching (Kobina, 25 Nov:
// a thread drawn into 1.25 mm texels came out a fat blurry dash, "blocky"): each texel's distance to its nearest sewn
// line (R: 0..STITCH_REACH, a drawn line's signed about ½), where along it as a stitch's phase (G, B: ½ + ½ cos and sin,
// at its rows' stitch length) and the line's rows (A: STITCH_STEP × a code of STITCH_ROWS). The view draws each row's
// thread from them at its real width and its stitches at their real length, sharp at any distance (detail.ts).
// The seams are the block's own: where two panels' UVs part on the outer surface (sewn), the outer surface's own edges
// (the hems), each soft part's outline, the lines drawn on the cloth (a fly's J-stitch) and those cut into it (a front
// pocket's mouth, Built's `cuts`).
// The folds: at the elbows of a long sleeve, the knees of a leg past them, the hip's crease, the waist and above each
// hem, at the reference's own landmarks. A joint's are a few creases (CREASES), each a ridge of its own length, depth
// and slant across the limb, most on the bend's inside, as cloth buckles: not a wave, which reads as a pattern. A
// hem's hang from it in waves round it, each its own depth. Each region but a hem's names three rings (boxes on the UVs) whose bend at the middle one
// the view measures on the fitted, posed garment (view.ts): its folds come in as the joint bends.
import { add, Body, cross, dot, len, lerp3, mul, sub, unit, type V3 } from './body';
import type { Built } from './mesh';
import { PART_SIZE, sagOf } from './parts';
import { paramsOf, type Recipe } from './recipe';

export const DETAIL = { pxPerM: 800, pad: 4, widths: [512, 1024, 2048], maxHeight: 4096 };
export const FOLD_KINDS = ['elbow', 'knee', 'crotch', 'waist', 'hem'] as const;
export type FoldKind = (typeof FOLD_KINDS)[number];
/** a box on the UVs: u0, v0, u1, v1 (u as the UVs have it, its island's 3 m in it) */
export type UvBox = [number, number, number, number];
export interface FoldRegion { name: string; kind: FoldKind; rings: UvBox[][] }
/** an island in the atlas: its index (u's 3 m a step), its UVs' low corner (u less its island's 3 m), and the texel
 *  that corner is at */
export interface DetailIsland { island: number; uv: [number, number]; at: [number, number] }
export interface Detail {
  size: [number, number]; pxPerM: number; islands: DetailIsland[]; regions: FoldRegion[];
  /** the thread's colour where it is not the cloth's own darker (denim's gold) */
  thread?: [number, number, number];
  /** the atlas's right half is the topstitching (its size's width is both halves') */
  stitches?: boolean;
  rgba: Uint8Array;
}
/** G's and B's full scale: a slope of ∓FOLD_SLOPE at 0 and 1 (a fold's flank is steep: past 45° at a bent knee) */
export const FOLD_SLOPE = 2;
/** a gather's zone, to where its weight falls to this (1.7 of its sigmas below the band); the other folds in from
 *  there to where it falls to the second (2.3 sigmas) */
const GATHER_FRINGE = 0.05, GATHER_CLEAR = 0.005;
/** a hem's region's blend in the editor's shader (detail.ts FOLD_HEM): a fold made at its full depth is divided by it */
const FOLD_HEM_BLEND = 0.6;
/** a joint's creases: how many a region has */
const CREASES: Record<Exclude<FoldKind, 'hem'>, number> = { elbow: 6, knee: 7, crotch: 6, waist: 8 };
interface Crease { a: number; th: number; half: number; tilt: number; depth: number; width: number }
/** a region's creases, the same every make (seeded by its name): along the axis within its band, round it about the
 *  bend's inside, each 7–17 cm long (on the reference), slanting by up to ±0.35, as deep as the region's amp ×0.6–1.2,
 *  0.38–0.55 of its wavelength wide: its flanks at most about 40° */
function creasesOf(g: Region, s: number): Crease[] {
  let h = 2166136261;
  for (let i = 0; i < g.name.length; i++) h = Math.imul(h ^ g.name.charCodeAt(i), 16777619);
  const rnd = () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: CREASES[g.kind as Exclude<FoldKind, 'hem'>] }, () => ({
    a: g.sigma * (2.2 * rnd() - 1.1), th: (rnd() + rnd() - 1) * 1.7, half: (0.035 + 0.05 * rnd()) * s, tilt: (rnd() - 0.5) * 0.7,
    depth: g.amp * (0.6 + 0.6 * rnd()), width: g.lambda * (0.38 + 0.17 * rnd()),
  }));
}
/** A's code for the k-th region: (k + 1) × REGION_STEP */
export const REGION_STEP = 24;
/** the islands a garment's UVs are apart by in u (mesh.ts) */
export const ISLAND_U = 3;

// the lines' kinds, and what each draws
// (PLAIN: a part's edge with no stitching of its own, a rib neck band's: its seam's groove alone; NECKRIB: the body's
// neckline under a rib band, its single topstitch just under the band; SLEEVEHEM: a sleeve's hem at the depth asked,
// `sleeveHem`. The last two's row at a distance of their own, AT_ROW. CUT: a line cut into the cloth, Built's `cuts`
// (a front pocket's mouth): the front panel's edge turned over the facing behind it, on its left as drawn)
// SEWN: stitching sewn on by hand (Built's `sewn`, the part editor's Stitches tab), its rows' code each line's own
const SEAM = 0, HEM = 1, EDGE = 2, STITCH = 3, CUT = 4, PLAIN = 5, NECKRIB = 6, SLEEVEHEM = 7, SEWN = 8, KINDS = 9;
/** a line's code meaning no rows at all (a piece's outline the hand left unstitched) */
const NO_ROWS = 255;
/** the stitching the part editor offers (Kobina, 3 Dec 2026: "stitches editing"): each its code of STITCH_ROWS and its
 *  name. A line's code draws its rows either side of it where they are not signed */
export const STITCH_TYPES: { code: number; name: string; hint: string }[] = [
  { code: 12, name: 'Single, fine', hint: 'One row on the line: a shirt\'s topstitch, 1.8 mm stitches' },
  { code: 9, name: 'Single, heavy', hint: 'One row on the line in a heavy thread: a jeans\' 3.2 mm stitch' },
  { code: 6, name: 'Twin, fine', hint: 'Two rows 8 mm apart, one 4 mm either side of the line' },
  { code: 2, name: 'Twin, heavy', hint: 'Two heavy rows 6 mm apart (a felled seam\'s)' },
  { code: 1, name: 'Twin, wide', hint: 'Two fine rows 10 mm apart' },
  { code: 8, name: 'Double twin (jeans)', hint: 'Heavy rows at 2 and 8.4 mm either side: a jeans\' pocket' },
  { code: 4, name: 'Cover stitch', hint: 'A knit\'s twin cover-stitch rows at 15 and 21 mm either side' },
];
/** the code of a single fine row at a distance its texels carry (R: their distance from the row, signed, as a fly's J):
 *  a code more and A's step, 20, would pass 255, so the rows a garment sets the depth of share it */
const AT_ROW = 12;
/** the topstitching's distances' reach (m): R's full scale */
export const STITCH_REACH = 0.02;
/** an AT_ROW row's R scale (m): a texel's distance from its own row either side, drawn as far out as the row lies (a
 *  tee's under its 17 mm band lay at 19.5 mm, at STITCH_REACH's edge: the texels past it had no row, and it came out
 *  in pieces, Kobina's 27 Nov: "there is a stitch line below the neck band all round, you didn't do it") */
export const ROW_SPAN = 0.004;
/** a knit rib's islands, in A of the look's half past the regions' codes (each 234 + 6 k): its ribs counted along u
 *  (a band's ring, u round the edge it is sewn to) or along v (a fold's tube, v along it), and their pitch (m). A tee's
 *  neck band a 1×1 rib's fine ridges, the reference's about a millimetre; a hoodie's or a jacket's cuffs and hem band
 *  a 2×2's, coarser. Drawn by the detail shader alone, no triangles (Kobina's 27 Nov: the band "does not look like a
 *  t-shirt elastic neck band (that shows corrugations)"; then the hoodies' rib cuffs and hem bands the same) */
export const KNIT_RIB: { code: number; along: 'u' | 'v'; pitch: number }[] = [
  { code: 234, along: 'u', pitch: 0.0012 }, { code: 240, along: 'v', pitch: 0.0012 },
  { code: 246, along: 'u', pitch: 0.002 }, { code: 252, along: 'v', pitch: 0.002 },
];
/** each rib part's surface name (parts.ts) and its KNIT_RIB: a tee's neck band and its fold, a rib cuff and its fold,
 *  a hem band */
export const RIB_SURFACES: Record<string, number> = { rib: 0, ribFold: 1, ribBand: 2, hemBand: 2, ribBandFold: 3 };
/** A's step a rows' code */
export const STITCH_STEP = 20;
/** each code's thread rows, A's (code × STITCH_STEP; 0 none): their distances from the line (m; a drawn line's on it,
 *  signed), their stitch length (m) and the thread's half width (m). The detail shader has the same table. The
 *  measures are the trade's (docs/adam/bespoke/part-specs.md): a shirt's at 16 stitches an inch in a Tex 27
 *  thread (1.6 mm, 0.19 mm across), a knit's 12 (2.1 mm), a jeans' 8 in a Tex 70–135 (3.2 mm, about 0.45 mm across,
 *  its rows in pairs at the ¼ in gauge) */
export const STITCH_ROWS: { rows: number[]; period: number; half: number; signed?: boolean; reach?: number; wave?: number; cut?: boolean }[] = [
  { rows: [], period: 1, half: 0 },
  // 1 a woven's seam: a row 5 mm off it on the side it is pressed to; 2 a denim's: felled, its pair of rows ¼ in apart,
  // one 3 mm off it either side (each panel draws its side's: at 3 and 9.5 mm each, the seat's middle and the legs'
  // sides had four rows, Kobina, 27 Nov)
  { rows: [0.005], period: 0.0016, half: 0.00012 }, { rows: [0.003], period: 0.0032, half: 0.00024 },
  // 3 a woven's hem: a narrow shirt's hem, 6 mm up; 4 a knit's: the cover stitch's twin rows at the 20 mm hem's top;
  // 5 a denim's: 13 mm up
  { rows: [0.006], period: 0.0016, half: 0.00012 }, { rows: [0.015, 0.021], period: 0.0021, half: 0.00012 }, { rows: [0.013], period: 0.0032, half: 0.00024 },
  // 6 a part's edge (a collar's, a placket's, a cuff's): 4 mm in; 7 a knit's: 4 mm; 8 a denim's: the edge at 2 mm and
  // a second at 8.4
  { rows: [0.004], period: 0.0016, half: 0.00012 }, { rows: [0.004], period: 0.0021, half: 0.00012 }, { rows: [0.002, 0.0084], period: 0.0032, half: 0.00024 },
  // 9 a line sewn on the cloth (a fly's J): on it; 10 a cut's (a pocket's mouth, CUT): its edge sewn down 6 mm onto the
  // front panel, R signed with the front panel's side the plus, the edge itself the shader's (`cut`: its turn and its
  // crease, detail.ts); 11 a denim's: twin, 2 and 8.4 mm (the reference jeans', as the strip laid on before had them)
  { rows: [0], period: 0.0032, half: 0.00024, signed: true }, { rows: [0.006], period: 0.0016, half: 0.00012, signed: true, cut: true },
  { rows: [0.002, 0.0084], period: 0.0032, half: 0.00024, signed: true, cut: true },
  // 12 a single fine row at a distance its texels carry, signed (AT_ROW): a tee's neckline 2.5 mm under its rib band
  // (the references' crew necks), a sleeve's hem at the depth asked (Kobina's 26 Nov); R its distance from the row
  // over ROW_SPAN, GB its phase a `wave` of three stitches (5.4 mm, four texels: at one stitch, 1.8 mm, a texel and a
  // half turned it 250° and the filtering ran it backwards, the row a line broken by grey blocks)
  { rows: [0], period: 0.0018, half: 0.00012, signed: true, reach: ROW_SPAN, wave: 3 },
];
/** a line's rows' code by its kind and its cloth */
const rowsCode = (kind: number, cloth: 'woven' | 'knit' | 'denim'): number => {
  switch (kind) {
    case SEAM: return cloth === 'knit' ? 0 : cloth === 'denim' ? 2 : 1;
    case HEM: return cloth === 'knit' ? 4 : cloth === 'denim' ? 5 : 3;
    case EDGE: return cloth === 'knit' ? 7 : cloth === 'denim' ? 8 : 6;
    case STITCH: return 9;
    case PLAIN: return 0;
    case NECKRIB: case SLEEVEHEM: return AT_ROW;
    case CUT: return cloth === 'denim' ? 11 : 10;
    default: return 0;
  }
};
/** how far either side of a ring's plane its corners are taken (m): more than half a level's spacing, so a plane at a
 *  slant still finds each panel's */
const RING_SLAB = 0.015;
/** how far a line's drawing reaches (m) */
const REACH = 0.02;
/** how far out an AT_ROW row may be asked (m): a band's width and its row's gap, a sleeve's hem */
const ROW_MAX = 0.04;

/** a line on the atlas; `code`, its rows' own in place of its kind's (NO_ROWS: none) */
type Seg = { x0: number; y0: number; x1: number; y1: number; island: number; kind: number; code?: number };
interface Ring { o: V3; n: V3; radius: number; keep: (p: V3) => boolean }
interface Region {
  name: string; kind: FoldKind;
  /** the field: its centre, the limb's axis, the bend's inside (across the axis) */
  c: V3; axis: V3; side: V3; sigma: number; lambda: number; amp: number; keep: (p: V3) => boolean;
  /** a hem's: the loop's middle and height (its folds hang down from it, round it); `down`, a gather's under a band
   *  (its folds run down from it, fading), and `zone` the sigma its zone is measured by when not its folds' */
  hem?: { c: V3; y: number; r: number; down?: boolean; level?: (q: V3) => number; zone?: number };
  /** a part's own: its islands alone, and its height and weight at a point (a hood's creases) */
  islands?: Set<number>;
  field?: (q: V3) => { h: number; w: number } | null;
  rings: Ring[][];
}

/** the detail of a garment's editor level (with its parts) made on `body` from `r` */
export function detailOf(r: Recipe, b: Built, body: Body, pxPerM = DETAIL.pxPerM): Detail {
  const px = pxPerM, tx = 1 / px, pad = DETAIL.pad;
  const surfaces = b.surfaces ?? [{ first: 0, count: b.outer.triangles, part: false }];
  const islandOf = (u: number) => Math.round(u / ISLAND_U);
  // ---- the islands and their places
  const box = new Map<number, [number, number, number, number]>();
  for (const s of surfaces) for (let t = s.first; t < s.first + s.count; t++) {
    const i = islandOf(b.uv[6 * t]);
    const x = box.get(i) ?? [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) {
      const u = b.uv[6 * t + 2 * k] - ISLAND_U * i, v = b.uv[6 * t + 2 * k + 1];
      x[0] = Math.min(x[0], u); x[1] = Math.min(x[1], v); x[2] = Math.max(x[2], u); x[3] = Math.max(x[3], v);
    }
    box.set(i, x);
  }
  const rects = [...box].map(([island, x]) => ({ island, x, w: Math.ceil((x[2] - x[0]) * px) + 2 * pad + 1, h: Math.ceil((x[3] - x[1]) * px) + 2 * pad + 1 }))
    .sort((a, c) => c.h - a.h || a.island - c.island);
  let best: { W: number; H: number; at: Map<number, [number, number]> } | null = null;
  for (const W of DETAIL.widths) {
    if (rects.some((q) => q.w > W)) continue;
    const at = new Map<number, [number, number]>();
    let x = 0, y = 0, row = 0;
    for (const q of rects) {
      if (x + q.w > W) { x = 0; y += row; row = 0; }
      at.set(q.island, [x + pad, y + pad]);
      x += q.w; row = Math.max(row, q.h);
    }
    const H = Math.ceil((y + row) / 4) * 4;
    if (H <= DETAIL.maxHeight && (!best || W * H < best.W * best.H)) best = { W, H, at };
  }
  if (!best) throw new Error('detail: the islands do not fit an atlas');
  const { W, H } = best;
  const islands: DetailIsland[] = rects.map((q) => ({ island: q.island, uv: [q.x[0], q.x[1]] as [number, number], at: best!.at.get(q.island)! })).sort((a, c) => a.island - c.island);
  const place = new Map(islands.map((d) => [d.island, d]));
  const atlas = (u: number, v: number): [number, number, number] => {
    const i = islandOf(u), d = place.get(i)!;
    return [(u - ISLAND_U * i - d.uv[0]) * px + d.at[0], (v - d.uv[1]) * px + d.at[1], i];
  };

  // ---- each texel's island and its place on the cloth (the outer surfaces, drawn into the atlas)
  const N = W * H, isl = new Int16Array(N).fill(-1), P = new Float32Array(3 * N);
  const pos = (v: number): V3 => [b.pos[3 * v], b.pos[3 * v + 1], b.pos[3 * v + 2]];
  for (const s of surfaces) for (let t = s.first; t < s.first + s.count; t++) {
    const c = [0, 1, 2].map((k) => atlas(b.uv[6 * t + 2 * k], b.uv[6 * t + 2 * k + 1]));
    const q = [0, 1, 2].map((k) => pos(b.tri[3 * t + k]));
    const x0 = Math.max(0, Math.floor(Math.min(c[0][0], c[1][0], c[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(c[0][0], c[1][0], c[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(c[0][1], c[1][1], c[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(c[0][1], c[1][1], c[2][1])));
    const area = (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[2][0] - c[0][0]) * (c[1][1] - c[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const qx = x + 0.5, qy = y + 0.5;
      const w0 = ((c[1][0] - qx) * (c[2][1] - qy) - (c[2][0] - qx) * (c[1][1] - qy)) / area;
      const w1 = ((c[2][0] - qx) * (c[0][1] - qy) - (c[0][0] - qx) * (c[2][1] - qy)) / area;
      const w2 = 1 - w0 - w1, e = -0.02;
      if (w0 < e || w1 < e || w2 < e) continue;
      const o = y * W + x;
      isl[o] = c[0][2];
      for (let k = 0; k < 3; k++) P[3 * o + k] = w0 * q[0][k] + w1 * q[1][k] + w2 * q[2][k];
    }
  }

  // ---- the lines: the surfaces' own edges (seams where the UVs part, hems and part edges where the surface ends)
  const segs: Seg[] = [];
  const corner = (t: number, k: number) => atlas(b.uv[6 * t + 2 * k], b.uv[6 * t + 2 * k + 1]);
  const segOf = (t: number, ka: number, kb: number, kind: number, code?: number) => { const a = corner(t, ka), c = corner(t, kb); segs.push({ x0: a[0], y0: a[1], x1: c[0], y1: c[1], island: a[2], kind, ...(code !== undefined ? { code } : {}) }); };
  // (a rib neck band's neckline: the body's own edge there, sewn under the band, not hemmed; parts.ts neckBand's rule)
  const rp = r.parts ?? [];
  const ribNeck = rp.some((q) => q.kind === 'neckBand' && q.style !== 'binding') && !rp.some((q) => q.kind === 'collar' || q.kind === 'hood');
  const neckIds = new Set(ribNeck ? b.openings.find((o) => o.name === 'neck')?.loop ?? [] : []);
  // (a sleeve's hem at the depth asked: its own row, not the cloth's hem's; a cuff's opening has its cuff)
  const sc = body.scale, pr = paramsOf(r) as Record<string, unknown>, sleeveHem = Math.min(ROW_MAX, Number(pr.sleeveHem ?? 0) * sc);
  const cuffed = rp.some((q) => q.kind === 'cuffs');
  const sleeveIds = new Set(sleeveHem > 0 ? b.openings.filter((o) => /^sleeve\./.test(o.name) || (!cuffed && /^cuff\./.test(o.name))).flatMap((o) => o.loop) : []);
  const ribPart = rp.find((q) => q.kind === 'neckBand');
  // (each kind's row's distance from its line, AT_ROW's)
  const rowAt: number[] = new Array(KINDS).fill(0);
  rowAt[NECKRIB] = Math.min(ROW_MAX, ((Number(ribPart?.width) || PART_SIZE.neckRib) + 0.0025) * sc);
  rowAt[SLEEVEHEM] = sleeveHem;
  /** how far a line's distances are measured (m): REACH, or an AT_ROW kind's out past its row */
  const reachOf = (kind: number) => (rowAt[kind] > 0 ? Math.max(REACH, rowAt[kind] + ROW_SPAN) : REACH);
  // (a part with one sewn edge (its points, a pocket mouth's turned edge): its outline drawn there alone, a corner within
  // a millimetre of it)
  const onEdge = (e: V3[], v: number) => {
    const q = pos(v);
    for (let i = 1; i < e.length; i++) {
      const a = e[i - 1], d = sub(e[i], a), l2 = dot(d, d), f = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(q, a), d) / l2)) : 0;
      if (len(sub(q, add(a, mul(d, f)))) < 0.001) return true;
    }
    return false;
  };
  for (const s of surfaces) {
    const edges = new Map<string, [number, number, number][]>();
    for (let t = s.first; t < s.first + s.count; t++) for (let k = 0; k < 3; k++) {
      const a = b.tri[3 * t + k], c = b.tri[3 * t + (k + 1) % 3], key = a < c ? `${a},${c}` : `${c},${a}`;
      (edges.get(key) ?? edges.set(key, []).get(key)!).push([t, k, (k + 1) % 3]);
    }
    for (const occ of edges.values()) {
      if (occ.length === 1) {
        const [t, ka, kb] = occ[0], va = b.tri[3 * t + ka], vb = b.tri[3 * t + kb];
        // (its outline stitched as the hand chose: its own code, or none)
        const own = s.stitch === undefined ? undefined : s.stitch > 0 ? s.stitch : NO_ROWS;
        if (s.edge) { if (onEdge(s.edge, va) && onEdge(s.edge, vb)) segOf(t, ka, kb, EDGE, own); continue; }
        const neck = !s.part && neckIds.has(va) && neckIds.has(vb), sleeve = !s.part && sleeveIds.has(va) && sleeveIds.has(vb);
        segOf(t, ka, kb, s.name === 'rib' ? PLAIN : s.part ? EDGE : neck ? NECKRIB : sleeve ? SLEEVEHEM : HEM, own);
        continue;
      }
      if (occ.length !== 2) continue;
      // (the same edge's corners in each triangle, matched by vertex)
      const [[t0, a0, b0], [t1, a1, b1]] = occ, va = b.tri[3 * t0 + a0];
      const [m0, m1] = b.tri[3 * t1 + a1] === va ? [a1, b1] : [b1, a1];
      const d = Math.abs(b.uv[6 * t0 + 2 * a0] - b.uv[6 * t1 + 2 * m0]) + Math.abs(b.uv[6 * t0 + 2 * a0 + 1] - b.uv[6 * t1 + 2 * m0 + 1])
        + Math.abs(b.uv[6 * t0 + 2 * b0] - b.uv[6 * t1 + 2 * m1]) + Math.abs(b.uv[6 * t0 + 2 * b0 + 1] - b.uv[6 * t1 + 2 * m1 + 1]);
      if (d > 1e-5) { segOf(t0, a0, b0, SEAM); segOf(t1, a1, b1, SEAM); }
    }
  }
  // the lines drawn on the cloth: a ray onto the garment's own surface from the front, its hit's UVs
  const garment = surfaces.filter((s) => !s.part);
  const hitFront = (x: number, y: number): [number, number, number] | null => {
    const o: V3 = [x, y, 2], d: V3 = [0, 0, -1];
    let bestT = Infinity, at: [number, number, number] | null = null;
    for (const s of garment) for (let t = s.first; t < s.first + s.count; t++) {
      const A = pos(b.tri[3 * t]), B = pos(b.tri[3 * t + 1]), C = pos(b.tri[3 * t + 2]);
      const e1 = sub(B, A), e2 = sub(C, A), pv = cross(d, e2), det = dot(e1, pv);
      if (Math.abs(det) < 1e-12) continue;
      const tv = sub(o, A), u = dot(tv, pv) / det;
      if (u < 0 || u > 1) continue;
      const qv = cross(tv, e1), v = dot(d, qv) / det;
      if (v < 0 || u + v > 1) continue;
      const tt = dot(e2, qv) / det;
      if (tt > 0 && tt < bestT) {
        bestT = tt;
        const w = [1 - u - v, u, v];
        at = atlas(w[0] * b.uv[6 * t] + w[1] * b.uv[6 * t + 2] + w[2] * b.uv[6 * t + 4], w[0] * b.uv[6 * t + 1] + w[1] * b.uv[6 * t + 3] + w[2] * b.uv[6 * t + 5]);
      }
    }
    return at;
  };
  const drawn = (pts: [number, number][], kind: number) => {
    const hs = pts.map(([x, y]) => hitFront(x, y));
    for (let i = 1; i < hs.length; i++) {
      const a = hs[i - 1], c = hs[i];
      if (a && c && a[2] === c[2]) segs.push({ x0: a[0], y0: a[1], x1: c[0], y1: c[1], island: a[2], kind });
    }
  };
  const p = paramsOf(r) as Record<string, unknown>, s = body.scale, parts = r.parts ?? [];
  const L = body.landmarks;
  const loopOf = (name: string) => b.openings.find((o) => o.name === name)?.loop.map(pos) ?? null;
  const waistLoop = loopOf('waist'), waistTop = waistLoop ? Math.max(...waistLoop.map((q) => q[1])) : 0;
  if (r.block === 'trouser' && waistLoop) {
    const band = (p.waist === 'elastic' ? 0.045 : 0.04) * s;
    if (parts.some((q) => q.kind === 'fly')) {
      // the fly's J on the wearer's left, from under the waistband down and round to the crotch seam
      const dropped = sagOf(body, p).drop, yA = waistTop - band - 0.004 * s, yB = L.crotch[1] + 0.075 * s - dropped, yC = L.crotch[1] + 0.035 * s - dropped, xf = 0.032 * s, pts: [number, number][] = [];
      for (let k = 0; k <= 10; k++) pts.push([xf, yA + ((yB - yA) * k) / 10]);
      for (let k = 1; k <= 6; k++) { const a = (Math.PI / 2) * (k / 6); pts.push([0.004 * s + (xf - 0.004 * s) * Math.cos(a), yB - (yB - yC) * Math.sin(a)]); }
      drawn(pts, STITCH);
    }
  }
  // the lines cut into the cloth (parts.ts: a front pocket's mouth, the facing behind it): each point found on the
  // garment's own surface, all on the island the cut's middle is on, and each segment run with the front panel on its
  // left (its texels' `side` +1: CUT's rows and the shader's turned edge on that side, the facing's shadow on the other)
  for (const cut of b.cuts ?? []) {
    const lo = [0, 1, 2].map((k) => Math.min(...cut.pts.map((q) => q[k])) - 0.05), hi = [0, 1, 2].map((k) => Math.max(...cut.pts.map((q) => q[k])) + 0.05);
    const near: number[] = [];
    for (const g of garment) for (let t = g.first; t < g.first + g.count; t++) {
      if ([0, 1, 2].some((k) => { const q = pos(b.tri[3 * t + k]); return q.every((x, i) => x >= lo[i] && x <= hi[i]); })) near.push(t);
    }
    const onCloth = (q: V3, only?: number): [number, number, number] | null => {
      let bd = Infinity, at: [number, number, number] | null = null;
      for (const t of near) {
        if (only !== undefined && islandOf(b.uv[6 * t]) !== only) continue;
        const [w0, w1, w2, d2] = nearestOnTriangle(q, pos(b.tri[3 * t]), pos(b.tri[3 * t + 1]), pos(b.tri[3 * t + 2]));
        if (d2 < bd) { bd = d2; at = atlas(w0 * b.uv[6 * t] + w1 * b.uv[6 * t + 2] + w2 * b.uv[6 * t + 4], w0 * b.uv[6 * t + 1] + w1 * b.uv[6 * t + 3] + w2 * b.uv[6 * t + 5]); }
      }
      return at;
    };
    const mid = onCloth(cut.pts[cut.pts.length >> 1]);
    if (!mid) continue;
    const P_ = cut.pts.map((q) => onCloth(q, mid[2])!), F = cut.front.map((q) => onCloth(q, mid[2])!);
    for (let i = 1; i < P_.length; i++) {
      const a = P_[i - 1], c = P_[i], dx = c[0] - a[0], dy = c[1] - a[1];
      const left = [F[i - 1], F[i]].reduce((m, f) => m + dx * (f[1] - a[1]) - dy * (f[0] - a[0]), 0) >= 0;
      segs.push(left ? { x0: a[0], y0: a[1], x1: c[0], y1: c[1], island: mid[2], kind: CUT } : { x0: c[0], y0: c[1], x1: a[0], y1: a[1], island: mid[2], kind: CUT });
    }
  }

  // the stitching sewn on by hand: each point found on the surface nearest it (the garment's or a piece's, whichever is
  // nearer: a pocket's own stitching on the pocket), a segment drawn where both its ends are on one island
  if (b.sewn?.length) {
    const tris: number[] = [];
    for (const g of surfaces) for (let t = g.first; t < g.first + g.count; t++) tris.push(t);
    const C = 0.02, cells = new Map<string, number[]>(), cell = (q: V3) => q.map((x) => Math.floor(x / C));
    for (const t of tris) {
      const q = [0, 1, 2].map((k) => pos(b.tri[3 * t + k])), lo = cell([0, 1, 2].map((k) => Math.min(q[0][k], q[1][k], q[2][k])) as V3), hi = cell([0, 1, 2].map((k) => Math.max(q[0][k], q[1][k], q[2][k])) as V3);
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const key = `${x},${y},${z}`; (cells.get(key) ?? cells.set(key, []).get(key)!).push(t); }
    }
    const onSurface = (q: V3): [number, number, number] | null => {
      const c = cell(q);
      let bd = Infinity, at: [number, number, number] | null = null;
      for (let r = 0; r <= 2 && !at; r++) for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
        for (const t of cells.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) ?? []) {
          const [w0, w1, w2, d2] = nearestOnTriangle(q, pos(b.tri[3 * t]), pos(b.tri[3 * t + 1]), pos(b.tri[3 * t + 2]));
          if (d2 < bd) { bd = d2; at = atlas(w0 * b.uv[6 * t] + w1 * b.uv[6 * t + 2] + w2 * b.uv[6 * t + 4], w0 * b.uv[6 * t + 1] + w1 * b.uv[6 * t + 3] + w2 * b.uv[6 * t + 5]); }
        }
      }
      return bd < 0.03 ** 2 ? at : null;
    };
    for (const line of b.sewn) {
      // (its points every few millimetres, so a segment crossing a seam onto another island is drawn up to the seam)
      const pts: V3[] = [];
      const n = line.pts.length, segN = line.closed ? n : n - 1;
      for (let i = 0; i < segN; i++) {
        const a = line.pts[i], c = line.pts[(i + 1) % n], m = Math.max(1, Math.ceil(len(sub(c, a)) / 0.004));
        for (let j = 0; j < m; j++) pts.push(add(a, mul(sub(c, a), j / m)));
      }
      if (!line.closed) pts.push(line.pts[n - 1]);
      else pts.push(line.pts[0]);
      const hs = pts.map(onSurface), code = line.code > 0 ? line.code : NO_ROWS;
      for (let i = 1; i < hs.length; i++) {
        const a = hs[i - 1], c = hs[i];
        if (a && c && a[2] === c[2]) segs.push({ x0: a[0], y0: a[1], x1: c[0], y1: c[1], island: a[2], kind: SEWN, code });
      }
    }
  }

  // ---- the lines' distances: each texel's nearest of each kind (m) and where along it (for the stitches' dashes), and
  // the code of the line it is nearest where that line has its own
  const dist = new Float32Array(KINDS * N).fill(Infinity), along = new Float32Array(KINDS * N), side = new Int8Array(KINDS * N), codeAt = new Uint8Array(KINDS * N);
  // (an AT_ROW line's ends on its island, where it meets a seam: its row run on straight past them, square to the seam,
  // not round the end (a tee's neckline row bent round each shoulder seam's end, a kink at each))
  const endKey = (g: Seg, e: 0 | 1) => `${g.kind},${g.island},${Math.round(e ? g.x1 : g.x0)},${Math.round(e ? g.y1 : g.y0)}`;
  const ends = new Map<string, number>();
  for (const g of segs) if (rowAt[g.kind] > 0) for (const e of [0, 1] as const) ends.set(endKey(g, e), (ends.get(endKey(g, e)) ?? 0) + 1);
  for (const g of segs) {
    const R = Math.ceil(reachOf(g.kind) * px) + 2;
    const dx = g.x1 - g.x0, dy = g.y1 - g.y0, l2 = dx * dx + dy * dy, horiz = Math.abs(dx) >= Math.abs(dy);
    const free0 = rowAt[g.kind] > 0 && ends.get(endKey(g, 0)) === 1, free1 = rowAt[g.kind] > 0 && ends.get(endKey(g, 1)) === 1;
    const x0 = Math.max(0, Math.floor(Math.min(g.x0, g.x1)) - R), x1 = Math.min(W - 1, Math.ceil(Math.max(g.x0, g.x1)) + R);
    const y0 = Math.max(0, Math.floor(Math.min(g.y0, g.y1)) - R), y1 = Math.min(H - 1, Math.ceil(Math.max(g.y0, g.y1)) + R);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const o = y * W + x;
      if (isl[o] !== g.island) continue;
      const qx = x + 0.5, qy = y + 0.5, t0 = l2 > 0 ? ((qx - g.x0) * dx + (qy - g.y0) * dy) / l2 : 0;
      const t = Math.max(free0 ? -Infinity : 0, Math.min(free1 ? Infinity : 1, t0));
      const cx = g.x0 + dx * t, cy = g.y0 + dy * t, d = Math.hypot(qx - cx, qy - cy) * tx, k = g.kind * N + o;
      // (where along it: the nearest point's, or an AT_ROW row's own texel's (the row 2 cm off its line, the nearest
      // point stood still round each of the line's corners and the stitches with it))
      if (d < dist[k]) { dist[k] = d; along[k] = (rowAt[g.kind] > 0 ? (horiz ? qx : qy) : horiz ? cx : cy) * tx; side[k] = dx * (qy - g.y0) - dy * (qx - g.x0) >= 0 ? 1 : -1; codeAt[k] = g.code ?? 0; }
    }
  }
  const knit = r.weave === 'knit';
  const fabric = (r.fabric ?? '').toLowerCase();
  const thread: [number, number, number] | undefined = /denim|denmin/.test(fabric) ? [0.8, 0.58, 0.28] : undefined;
  const groove = (d: number, w: number, depth: number) => depth * Math.exp(-((d / w) ** 2));
  const shade = new Uint8Array(N).fill(128);
  // (the right half: the topstitching's distance, phase and rows; none where no sewn line is near)
  const cloth = knit ? 'knit' as const : thread ? 'denim' as const : 'woven' as const;
  const stitch = new Uint8Array(4 * N);
  for (let o = 0; o < N; o++) {
    stitch[4 * o] = 255; stitch[4 * o + 1] = 255; stitch[4 * o + 2] = 128; stitch[4 * o + 3] = 0;
    if (isl[o] < 0) continue;
    let G = 0;
    const add_ = (g: number) => { G = 1 - (1 - G) * (1 - g); };
    const sm = dist[SEAM * N + o], hm = Math.min(dist[HEM * N + o], dist[NECKRIB * N + o], dist[SLEEVEHEM * N + o]), ed = Math.min(dist[EDGE * N + o], dist[PLAIN * N + o]), st = Math.min(dist[STITCH * N + o], dist[SEWN * N + o]), cu = dist[CUT * N + o];
    if (sm < REACH) add_(groove(sm, 0.0008, 0.55) + groove(sm, 0.003, 0.15));
    if (hm < REACH) add_(groove(hm, 0.0012, 0.3));
    if (ed < REACH) add_(groove(ed, 0.0008, 0.45) + groove(ed, 0.0025, 0.12));
    if (st < REACH) add_(groove(st, 0.0012, 0.12));
    // (a cut: the facing's shadow under the front panel's edge, on its side alone, and the edge's turn a little shade;
    // its crease and its turn sharp are the shader's, this what is seen of them from further off)
    if (cu < REACH) add_(side[CUT * N + o] < 0 ? 0.42 * Math.exp(-cu / 0.0025) : groove(cu, 0.0008, 0.15));
    G = Math.min(0.75, G);
    shade[o] = Math.round(128 * (1 - G));
    // the nearest line with rows
    // (an AT_ROW kind's out past its row, the rest's within STITCH_REACH)
    // (a line's own code where it has one: NO_ROWS none)
    const codeOf = (k: number) => { const c = codeAt[k * N + o]; return c === NO_ROWS ? 0 : c || (k === SEWN ? 9 : rowsCode(k, cloth)); };
    let kBest = -1, dBest = Infinity;
    for (let k = 0; k < KINDS; k++) { const d = dist[k * N + o]; if (d < dBest && d < (rowAt[k] > 0 ? reachOf(k) : STITCH_REACH) && codeOf(k)) { dBest = d; kBest = k; } }
    if (kBest < 0) continue;
    const code = codeOf(kBest), spec = STITCH_ROWS[code], a = along[kBest * N + o], ph = (2 * Math.PI * a) / (spec.period * (spec.wave ?? 1));
    const d = code === AT_ROW ? 0.5 + (dBest - rowAt[kBest]) / (2 * (spec.reach ?? STITCH_REACH)) : spec.signed ? 0.5 + (side[kBest * N + o] * dBest) / (2 * STITCH_REACH) : dBest / STITCH_REACH;
    stitch[4 * o] = Math.round(255 * Math.min(1, Math.max(0, d)));
    stitch[4 * o + 1] = Math.round(127.5 + 127.5 * Math.cos(ph));
    stitch[4 * o + 2] = Math.round(127.5 + 127.5 * Math.sin(ph));
    stitch[4 * o + 3] = code * STITCH_STEP;
  }

  // ---- the folds: the regions at the reference's landmarks, their rings as boxes on the UVs; a region with rings is
  // drawn on the islands its middle ring crosses alone (an elbow's on its sleeve, not the torso's hem beside it)
  // (a region whose rings miss the cloth has no bend to blend it by: left out before the codes are given, so A's k-th
  // region is the manifest's k-th)
  const found = foldRegions(r, b, body), boxes = found.map((g) => g.rings.map((planes) => ringBoxes(b, garment, planes)));
  const kept = found.map((g, k) => g.kind === 'hem' || boxes[k].every((x) => x.length));
  const regions = found.filter((_, k) => kept[k]), ringsOf = boxes.filter((_, k) => kept[k]);
  const allowed = ringsOf.map((rs) => (rs.length ? new Set(rs[1].map((x) => Math.round((x[0] + x[2]) / 2 / ISLAND_U))) : null));
  const height = new Float32Array(N), reg = new Uint8Array(N);
  const seed = (k: number) => 1.7 * k + 0.6;
  const creases = regions.map((g) => (g.hem || g.field ? [] : creasesOf(g, body.scale)));
  // (a gather's folds on the garment's own cloth alone, not on the band over it)
  const ownIsl = new Set<number>();
  for (const s of garment) for (let t = s.first; t < s.first + s.count; t++) ownIsl.add(islandOf(b.uv[6 * t]));
  for (let o = 0; o < N; o++) {
    if (isl[o] < 0) continue;
    const q: V3 = [P[3 * o], P[3 * o + 1], P[3 * o + 2]];
    let h = 0, bestW = 0.05, bestK = -1, gathered = 0, gW = 0, gK = -1;
    regions.forEach((g, k) => {
      if (!g.keep(q) || (allowed[k] && !allowed[k]!.has(isl[o])) || (g.islands && !g.islands.has(isl[o]))) return;
      let w: number;
      if (g.field) {
        const f = g.field(q);
        if (!f) return;
        h += f.h; w = f.w;
      } else if (g.hem) {
        if (g.hem.down && !ownIsl.has(isl[o])) return;
        const dy = g.hem.down ? g.hem.y - q[1] : q[1] - (g.hem.level ? g.hem.level(q) : g.hem.y);
        if (dy < -0.01) return;
        const arc = Math.atan2(q[0] - g.hem.c[0], q[2] - g.hem.c[2]) * g.hem.r;
        // (each fold hangs its own depth: deeper and shallower round the hem)
        w = Math.exp(-((dy / g.sigma) ** 2));
        const deep = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((2 * Math.PI * arc) / (2.7 * g.lambda) + 3 * seed(k)));
        const hk = g.amp * w * deep * Math.sin((2 * Math.PI * arc) / g.lambda + 1.3 * Math.sin((2 * Math.PI * arc) / (3.1 * g.lambda) + seed(k)));
        if (g.hem.down) { gathered = hk; gW = g.hem.zone ? Math.exp(-((dy / g.hem.zone) ** 2)) : w; gK = k; } else h += hk;
      } else {
        const d = sub(q, g.c), a = dot(d, g.axis), rad = sub(d, mul(g.axis, a)), rr = len(rad);
        const th = Math.atan2(dot(rad, cross(g.axis, g.side)), dot(rad, g.side));
        w = Math.exp(-((a / g.sigma) ** 2)) * (0.3 + 0.7 * ((1 + Math.cos(th)) / 2) ** 1.5);
        // (each crease a ridge: rounded across it, tapering to its ends, along its slant)
        for (const c of creases[k]) {
          const u = Math.atan2(Math.sin(th - c.th), Math.cos(th - c.th)) * rr, along = u / c.half;
          if (along <= -1 || along >= 1) continue;
          const across = (a - c.a - c.tilt * u) / c.width;
          if (across <= -1 || across >= 1) continue;
          h += c.depth * (1 - along * along) ** 2 * (1 - across * across) ** 2;
        }
      }
      if (w > bestW) { bestW = w; bestK = k; }
    });
    // (a gather's zone is its own to its fringe, its folds alone, the others faded in below it: at a hem's strength
    // the hips' creases under it stood out as dark bars; handed to them where they grew stronger, the blend leapt from
    // a hem's to the rest's and cut the folds off in a hard line; lowered by the blends' ratio, they leapt in height at
    // the fringe and drew a bright line across)
    if (gK >= 0 && gW >= GATHER_FRINGE) { height[o] = gathered; reg[o] = gK + 1; }
    else {
      const t = gK >= 0 ? Math.min(1, Math.max(0, (GATHER_FRINGE - gW) / (GATHER_FRINGE - GATHER_CLEAR))) : 1;
      height[o] = gathered + h * t * t * (3 - 2 * t);
      reg[o] = bestK + 1;
    }
  }
  // (a knit rib's islands and their codes: RIB_SURFACES, KNIT_RIB)
  const ribCode = new Map<number, number>();
  for (const x of surfaces) {
    const k = x.name !== undefined ? RIB_SURFACES[x.name] : undefined;
    if (k !== undefined) for (let t = x.first; t < x.first + x.count; t++) ribCode.set(islandOf(b.uv[6 * t]), KNIT_RIB[k].code);
  }
  const rgba = new Uint8Array(4 * N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x;
    if (isl[o] < 0) continue;
    const at = (xx: number, yy: number) => { const j = yy * W + xx; return xx >= 0 && xx < W && yy >= 0 && yy < H && isl[j] === isl[o] ? height[j] : NaN; };
    const slope = (a: number, c: number, h0: number) => (!Number.isNaN(a) && !Number.isNaN(c) ? (c - a) / (2 * tx) : !Number.isNaN(c) ? (c - h0) / tx : !Number.isNaN(a) ? (h0 - a) / tx : 0);
    const su = slope(at(x - 1, y), at(x + 1, y), height[o]), sv = slope(at(x, y - 1), at(x, y + 1), height[o]);
    rgba[4 * o] = shade[o];
    rgba[4 * o + 1] = Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, -su / FOLD_SLOPE)));
    rgba[4 * o + 2] = Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, -sv / FOLD_SLOPE)));
    rgba[4 * o + 3] = ribCode.get(isl[o]) ?? reg[o] * REGION_STEP;
  }
  // the islands grown into their padding (filtering at their edges reads their own)
  for (let round = 0; round < pad; round++) {
    const was = isl.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = y * W + x;
      if (was[o] >= 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
        const j = yy * W + xx;
        if (was[j] < 0) continue;
        isl[o] = was[j];
        for (let c = 0; c < 4; c++) { rgba[4 * o + c] = rgba[4 * j + c]; stitch[4 * o + c] = stitch[4 * j + c]; }
        break;
      }
    }
  }
  for (let o = 0; o < N; o++) if (isl[o] < 0) { rgba[4 * o] = 128; rgba[4 * o + 1] = 128; rgba[4 * o + 2] = 128; rgba[4 * o + 3] = 0; }
  // (the two halves side by side: the look's W texels a row, then the topstitching's)
  const both = new Uint8Array(8 * N);
  for (let y = 0; y < H; y++) { both.set(rgba.subarray(4 * y * W, 4 * (y + 1) * W), 8 * y * W); both.set(stitch.subarray(4 * y * W, 4 * (y + 1) * W), 8 * y * W + 4 * W); }

  // ---- the regions' rings as boxes on the UVs
  const out: FoldRegion[] = regions.map((g, k) => ({ name: g.name, kind: g.kind, rings: ringsOf[k] }));
  return { size: [2 * W, H], pxPerM: px, islands, regions: out, thread, stitches: true, rgba: both };
}

/** the boxes on the UVs that hold a ring's corners (the garment's own outer surface's, within each plane's reach) */
/** the point of triangle abc nearest q: its barycentric weights and its squared distance (Ericson's, Real-Time
 *  Collision Detection 5.1.5) */
function nearestOnTriangle(q: V3, a: V3, b: V3, c: V3): [number, number, number, number] {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(q, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  const at = (w0: number, w1: number, w2: number): [number, number, number, number] => {
    const p = add(add(mul(a, w0), mul(b, w1)), mul(c, w2)), d = sub(q, p);
    return [w0, w1, w2, dot(d, d)];
  };
  if (d1 <= 0 && d2 <= 0) return at(1, 0, 0);
  const bp = sub(q, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(0, 1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return at(1 - v, v, 0); }
  const cp = sub(q, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(0, 0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return at(1 - w, 0, w); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return at(0, 1 - w, w); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return at(1 - v - w, v, w);
}

function ringBoxes(b: Built, garment: { first: number; count: number }[], planes: Ring[]): UvBox[] {
  const boxes = new Map<number, UvBox>();
  for (const s of garment) for (let t = s.first; t < s.first + s.count; t++) for (let k = 0; k < 3; k++) {
    const v = b.tri[3 * t + k], q: V3 = [b.pos[3 * v], b.pos[3 * v + 1], b.pos[3 * v + 2]];
    if (!planes.some((g) => { const d = sub(q, g.o), a = dot(d, g.n); return Math.abs(a) < RING_SLAB && len(sub(d, mul(g.n, a))) < g.radius && g.keep(q); })) continue;
    const u = b.uv[6 * t + 2 * k], w = b.uv[6 * t + 2 * k + 1], i = Math.round(u / ISLAND_U);
    const x = boxes.get(i) ?? [Infinity, Infinity, -Infinity, -Infinity];
    x[0] = Math.min(x[0], u); x[1] = Math.min(x[1], w); x[2] = Math.max(x[2], u); x[3] = Math.max(x[3], w);
    boxes.set(i, x);
  }
  const pad = 0.002;
  return [...boxes.values()].map((x) => [x[0] - pad, x[1] - pad, x[2] + pad, x[3] + pad].map((n) => +n.toFixed(4)) as UvBox);
}

/** the fold regions of a recipe's garment on its reference */
function foldRegions(r: Recipe, b: Built, B: Body): Region[] {
  const p = paramsOf(r) as Record<string, unknown>, s = B.scale, L = B.landmarks, out: Region[] = [];
  const knit = r.weave === 'knit', soft = knit ? 1.25 : r.weave === 'stretch' ? 1.1 : 1, amp = (lambda: number) => (knit ? 0.13 : 0.18) * lambda;
  const UP: V3 = [0, 1, 0];
  const across = (axis: V3, want: V3): V3 => { const q = sub(want, mul(axis, dot(want, axis))); return len(q) > 1e-6 ? unit(q) : unit(cross(axis, [1, 0, 0])); };
  const loop = (name: string) => b.openings.find((o) => o.name === name)?.loop.map((v) => [b.pos[3 * v], b.pos[3 * v + 1], b.pos[3 * v + 2]] as V3) ?? null;
  const mid = (pts: V3[]) => mul(pts.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / pts.length);
  const all = () => true;
  const hemOf = (name: string, keep: (q: V3) => boolean, lambda: number): Region | null => {
    const l = loop(name);
    if (!l) return null;
    const c = mid(l), y = l.reduce((a, q) => a + q[1], 0) / l.length, rr = l.reduce((a, q) => a + Math.hypot(q[0] - c[0], q[2] - c[2]), 0) / l.length;
    // (its height round it, bin by bin of the angle about its middle: a shirttail's sides stand 7 cm over its back's
    // tail, and from its mean height the folds were cut off in a ragged line across the tail below it)
    const NB = 96, az = (q: V3) => Math.atan2(q[0] - c[0], q[2] - c[2]), bins = Array.from({ length: NB }, (_, k) => {
      const a = -Math.PI + ((k + 0.5) * 2 * Math.PI) / NB;
      return l.reduce((m, q) => (Math.abs(Math.atan2(Math.sin(az(q) - a), Math.cos(az(q) - a))) < Math.abs(Math.atan2(Math.sin(az(m) - a), Math.cos(az(m) - a))) ? q : m))[1];
    });
    const level = (q: V3) => { const f = ((az(q) + Math.PI) / (2 * Math.PI)) * NB - 0.5, k = Math.floor(f), w = f - k; return bins[((k % NB) + NB) % NB] * (1 - w) + bins[(((k + 1) % NB) + NB) % NB] * w; };
    return { name: `hem.${name}`, kind: 'hem', c, axis: UP, side: [0, 0, 1], sigma: 0.05 * s, lambda: lambda * soft, amp: amp(lambda * soft) * 0.8, keep: (q) => keep(q) && Math.hypot(q[0] - c[0], q[2] - c[2]) < rr * 1.6, hem: { c, y, r: rr, level }, rings: [] };
  };
  // a long sleeve's elbows (the bodice's, the onesie's)
  const elbows = () => {
    if (p.sleeve === 'long') for (const sd of ['L', 'R'] as const) {
      const tip = L[`shoulderTip.${sd}`], el = L[`elbow.${sd}`], wr = L[`wrist.${sd}`], aU = unit(sub(el, tip)), aF = unit(sub(wr, el)), axis = unit(add(aU, aF));
      const arm = (q: V3) => dot(sub(q, tip), aU) > 0.02 * s;
      const lambda = 0.03 * s * soft;
      out.push({ name: `elbow.${sd}`, kind: 'elbow', c: el, axis, side: across(axis, sub(aF, aU)), sigma: 0.05 * s, lambda, amp: amp(lambda), keep: arm,
        rings: [[{ o: lerp3(tip, el, 0.5), n: aU, radius: 0.09 * s, keep: arm }], [{ o: el, n: axis, radius: 0.09 * s, keep: arm }], [{ o: lerp3(el, wr, 0.45), n: aF, radius: 0.08 * s, keep: arm }]] });
    }
  };
  if (r.block === 'bodice') {
    const zc = (L.waistFront[2] + L.waistBack[2]) / 2, wx = Math.abs(L['waist.L'][0]) + 0.04 * s;
    const torso = (q: V3) => Math.abs(q[0]) < wx;
    elbows();
    const hem = loop('hem'), hemY = hem ? Math.min(...hem.map((q) => q[1])) : 0, waistY = (L['waist.L'][1] + L['waist.R'][1]) / 2;
    if (hem && hemY < waistY - 0.06 * s) {
      const lambda = 0.035 * s * soft, chestY = Math.min(L['armpit.L'][1], L['armpit.R'][1]) - 0.06 * s;
      const ringAt = (y: number) => [{ o: [0, y, zc] as V3, n: UP, radius: 0.3 * s, keep: torso }];
      out.push({ name: 'waist', kind: 'waist', c: [0, waistY, zc], axis: UP, side: [0, 0, 1], sigma: 0.045 * s, lambda, amp: amp(lambda), keep: torso,
        rings: [ringAt(chestY), ringAt(waistY), ringAt(Math.max(hemY + 0.02 * s, waistY - 0.12 * s))] });
    }
    // (a rib hem band's: the body bloused over it (parts.ts gatherHem), its fine folds running up from the band's top
    // and fading, on the body's cloth and its pockets', not the band's; no hem's folds under it)
    const band = b.surfaces?.some((x) => x.name === 'hemBand');
    const h = hemOf('hem', torso, band ? 0.03 * s : 0.07 * s);
    if (h && band) {
      const isl = new Set<number>(), H = PART_SIZE.hemBand * s, lv = h.hem!.level!;
      for (const x of b.surfaces!) if (!x.part || x.name === 'pocket') for (let t = x.first; t < x.first + x.count; t++) isl.add(Math.round(b.uv[6 * t] / ISLAND_U));
      out.push({ ...h, name: 'gather.hem', sigma: 0.065 * s, amp: h.amp * 1.1, islands: isl, hem: { ...h.hem!, y: h.hem!.y + H, level: (q) => lv(q) + H } });
    } else if (h) out.push(h);
  } else if (r.block === 'trouser' || r.block === 'onesie') {
    // (the onesie, P6.1: its long sleeves' elbows, and its legs' folds as a trouser's from its waist's height, where its
    // bodice and its trouser are joined)
    if (r.block === 'onesie') elbows();
    const waist = loop('waist'), waistY = (L['waist.L'][1] + L['waist.R'][1]) / 2;
    const top = waist ? Math.max(...waist.map((q) => q[1])) : r.block === 'onesie' ? waistY + 0.03 * s : L.crotch[1] + 0.2 * s, zc = L.crotch[2];
    const full = p.length === 'full' || p.legs === 'full';
    const legName = (sd: string) => (b.openings.some((o) => o.name === `ankle.${sd}`) ? `ankle.${sd}` : `leg.${sd}`);
    const waistRing = [{ o: [0, top - 0.03 * s, zc] as V3, n: UP, radius: 0.35 * s, keep: all }];
    for (const sd of ['L', 'R'] as const) {
      const sg = sd === 'L' ? 1 : -1, leg = (q: V3) => sg * q[0] > 0.015 * s;
      const knee = L[`knee.${sd}`], ankle = L[`ankle.${sd}`], hip = L[`hip.${sd}`];
      const hipJ: V3 = [0.5 * hip[0], L.crotch[1] + 0.08 * s, (hip[2] + L.crotch[2]) / 2];
      const aT = unit(sub(knee, hipJ)), aS = unit(sub(ankle, knee));
      const l = loop(legName(sd)), hemY = l ? l.reduce((a, q) => a + q[1], 0) / l.length : knee[1];
      // the hip's crease: across the thigh's top, in front
      const thighAt = Math.min(0.55, Math.max(0.2, (hipJ[1] - hemY - 0.04 * s) / Math.max(1e-3, hipJ[1] - knee[1])));
      const lc = 0.03 * s * soft;
      out.push({ name: `crotch.${sd}`, kind: 'crotch', c: hipJ, axis: aT, side: across(aT, [0, 0, 1]), sigma: 0.05 * s, lambda: lc, amp: amp(lc), keep: (q) => leg(q) && q[1] < top - 0.05 * s,
        rings: [waistRing, [{ o: [sg * Math.abs(hipJ[0]), L.crotch[1] - 0.02 * s, hipJ[2]], n: UP, radius: 0.14 * s, keep: leg }], [{ o: lerp3(hipJ, knee, thighAt), n: aT, radius: 0.12 * s, keep: leg }]] });
      if (hemY < knee[1] - 0.08 * s) {
        const lk = 0.035 * s * soft, below = Math.min(0.15 * s, knee[1] - hemY - 0.03 * s);
        out.push({ name: `knee.${sd}`, kind: 'knee', c: knee, axis: unit(add(aT, aS)), side: across(unit(add(aT, aS)), [0, 0, -1]), sigma: 0.055 * s, lambda: lk, amp: amp(lk), keep: leg,
          rings: [[{ o: lerp3(hipJ, knee, 0.5), n: aT, radius: 0.12 * s, keep: leg }], [{ o: knee, n: unit(add(aT, aS)), radius: 0.1 * s, keep: leg }], [{ o: add(knee, mul(aS, below)), n: aS, radius: 0.09 * s, keep: leg }]] });
      }
      const h = hemOf(legName(sd), leg, (full ? 0.06 : 0.07) * s);
      if (h) out.push(h);
    }
    // the waist: under the waistband in front, as the hips bend
    const lw = 0.035 * s * soft;
    const thighs = (['L', 'R'] as const).map((sd) => { const sg = sd === 'L' ? 1 : -1, hip = L[`hip.${sd}`], knee = L[`knee.${sd}`], hipJ: V3 = [0.5 * hip[0], L.crotch[1] + 0.08 * s, (hip[2] + L.crotch[2]) / 2]; return { o: lerp3(hipJ, knee, 0.3), n: unit(sub(knee, hipJ)), radius: 0.12 * s, keep: (q: V3) => sg * q[0] > 0.015 * s }; });
    out.push({ name: 'waist', kind: 'waist', c: [0, top - 0.08 * s, zc], axis: UP, side: [0, 0, 1], sigma: 0.04 * s, lambda: lw, amp: amp(lw), keep: (q) => q[1] < top - 0.045 * s && q[1] > L.crotch[1],
      rings: [waistRing, [{ o: [0, L.crotch[1] + 0.03 * s, zc], n: UP, radius: 0.35 * s, keep: all }], thighs] });
    // an elastic waist's gather: the cloth drawn in on the elastic, its fine folds running down from the band's foot
    // and fading (the drive's gym and basketball shorts: about 1.5 cm apart, gone 4-6 cm down); as a hem's, always.
    // (At twice a fold's height over 5.5 cm a woven's flanks passed FOLD_SLOPE, 2.3, and drew dark streaks 8-9 cm down
    // the beach shorts, Kobina's 26 Nov: 1.2 times over 3.2 cm, its steepest 1.4, gone by 5 cm. Its zone is measured
    // as before, to 9.5 cm: ending sooner it handed over to the hips' creases where they are deepest, in a stepped line)
    if (p.waist === 'elastic' && waist) {
      const c = mid(waist), rr = waist.reduce((a, q) => a + Math.hypot(q[0] - c[0], q[2] - c[2]), 0) / waist.length, foot = top - 0.045 * s, lg = 0.012 * s;
      out.push({ name: 'gather.waist', kind: 'hem', c, axis: UP, side: [0, 0, 1], sigma: 0.032 * s, lambda: lg, amp: amp(lg) * 1.2, keep: (q) => q[1] < foot + 0.004 * s && q[1] > L.crotch[1] - 0.05 * s, hem: { c, y: foot, r: rr, down: true, zone: 0.055 * s }, rings: [] });
    }
  } else if (r.block === 'skirt' || r.block === 'dress') {
    // a hang (P5.1): the gathers under its waist in front as the hips bend (a skirt's under its waistband, a dress's
    // under its waist seam), and its hem's folds, broader than a trouser's (the cloth hangs free there)
    const waist = loop('waist'), zc = (L.waistFront[2] + L.waistBack[2]) / 2, waistY = (L['waist.L'][1] + L['waist.R'][1]) / 2;
    const top = r.block === 'skirt' && waist ? Math.max(...waist.map((q) => q[1])) - 0.045 * s : waistY;
    const lw = 0.035 * s * soft, ringAt = (y: number) => [{ o: [0, y, zc] as V3, n: UP, radius: 0.5 * s, keep: all }];
    out.push({ name: 'waist', kind: 'waist', c: [0, top - 0.04 * s, zc], axis: UP, side: [0, 0, 1], sigma: 0.045 * s, lambda: lw, amp: amp(lw), keep: (q) => q[1] < top && q[1] > L.crotch[1],
      rings: [ringAt(top + 0.02 * s), ringAt(top - 0.06 * s), ringAt(L.crotch[1] + 0.03 * s)] });
    const h = hemOf('hem', all, 0.08 * s);
    if (h) out.push(h);
  }
  // (a hood down's own creases, painted, are gone: 20 ridges down its fall striped its bag and crumpled its sides by
  // the rim, where the reference's hood is smooth (Kobina, 27 Nov: "you folded it haphazardly and the folds are too
  // much. look at the reference and recreate it"); its folds are its shape's, parts.ts HOOD)
  // an elastic band's ruche (parts.ts's elastic waistband, the drive's gym and basketball shorts): its cloth gathered on
  // the elastic in fine folds up it, each its own depth and not all one width (two waves beating), most between the
  // stitched channels' rows and least at them; on its own islands, always (a hem's blend, 0.6: the depth over it)
  const el = b.surfaces?.find((x) => x.name === 'elastic');
  if (el) {
    const islands = new Set<number>();
    let c: V3 = [0, 0, 0], n = 0, yTop = -Infinity, yFoot = Infinity;
    for (let t = el.first; t < el.first + el.count; t++) {
      islands.add(Math.round(b.uv[6 * t] / ISLAND_U));
      const v = b.tri[t * 3], y = b.pos[3 * v + 1];
      c = add(c, [b.pos[3 * v], y, b.pos[3 * v + 2]]); n++;
      yTop = Math.max(yTop, y); yFoot = Math.min(yFoot, y);
    }
    c = mul(c, 1 / Math.max(1, n));
    let rr = 0;
    for (let t = el.first; t < el.first + el.count; t++) { const v = b.tri[t * 3]; rr += Math.hypot(b.pos[3 * v] - c[0], b.pos[3 * v + 2] - c[2]); }
    rr /= Math.max(1, n);
    const lam = PART_SIZE.ruche[0] * s, depth = (PART_SIZE.ruche[1] * s) / FOLD_HEM_BLEND, ch = PART_SIZE.ruche[2];
    out.push({ name: 'ruche', kind: 'hem', c, axis: UP, side: [0, 0, 1], sigma: 0.1 * s, lambda: lam, amp: depth, keep: all, islands, rings: [],
      field: (q) => {
        const a = Math.atan2(q[0] - c[0], q[2] - c[2]) * rr, f = ((Math.max(0, yTop - q[1]) / Math.max(1e-6, yTop - yFoot)) * ch) % 1;
        const fold = 0.5 + 0.5 * Math.sin((2 * Math.PI * a) / lam + 1.7 * Math.sin((2 * Math.PI * a) / (3.3 * lam)));
        return { h: depth * fold * (0.6 + 0.4 * Math.sin((2 * Math.PI * a) / (5.1 * lam) + 0.8)) * (0.55 + 0.45 * Math.sin(Math.PI * f)), w: 1 };
      } });
  }
  return out;
}
