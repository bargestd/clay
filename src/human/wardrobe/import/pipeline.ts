// The importer's pipeline (Phase H, PROMPT §10 steps 1–6; ADR-0024), shared by the Node tool
// (tools/human/wardrobe/import.mjs) and the editor's importer (Phase I). Everything heavy runs in the accra-human wasm
// (the fit's modules and import::reduce); this file orders the steps and reports progress.
//
//   prepare   H1  the model put in the body's frame: units, axes, welded into cloth; validated
//   align     H2  checked against the reference body; a proposal (yaw, move, the arms) applied when allowed
//   detect    H3  the category (or a suggestion), the openings, rigid groups, sides, the heel, the eyewear's parts,
//                 the tint slots
//   compute   H4  every level (H5): cut, bound, skinned, its correctives, its cages, its hide mask, written as HGLD;
//                 the manifest
//
// The wasm module and the bodies come in through `ImportContext`, so the pipeline doesn't care whether it runs in Node
// or a worker. Footwear's alignment is passed in too (tools/human/wardrobe/footwear.mjs today).

import type { AgeBand, Category, FitTemplate, GarmentLod, GarmentManifest, LayerSlot, TintClass, RGB } from '../format/types';
import { CATEGORIES } from '../format/types';
import { REGISTRY, categorySpec, templateSpec } from '../format/registry';
import type { Model, ModelMaterial } from './read';
import { pickTriangles } from './read';
import { lighten } from './lighten';
import { STREET_HIDE } from '../runtime/fitter';
import { clothOf } from '../runtime/cloth';
import { hideByVertex, readLod } from '../format/lod';
import type * as Accra from '../../../wasm/human/accra_human';

export type Wasm = typeof Accra;
type V3 = [number, number, number];

export interface ImportOptions {
  /** the category; suggested from what the garment covers when missing */
  category?: Category;
  bands: AgeBand[];
  layer?: LayerSlot;
  template: FitTemplate;
  id: string;
  name: string;
  version?: string;
  licence: string;
  author: string;
  source: string;
  url?: string;
  /** 'auto' applies the alignment proposed; 'check' stops when one is needed; 'none' takes the file as it stands */
  align: 'auto' | 'check' | 'none';
  /** the file's up axis and its turn about it (degrees), when the artist gives them: the frame search is skipped */
  up?: string;
  yawDeg?: number;
  /** §10 step 5: 'auto' (the default) applies the pre-fit's push-out to the rest; 'none' keeps the file's shape */
  pushOut?: 'auto' | 'none';
  /** metres a file unit, instead of the one found */
  unit?: number;
  /** the frame a format fixes: 'makehuman' (a .mhclo beside it: decimetres, lifted by the base's liftM) */
  frame?: 'makehuman';
  /** a MakeHuman asset's .mhclo (its binding to hm08, our base): the garment placed on the reference by it */
  mhclo?: string;
  tuckable?: boolean;
  defaultTucked?: boolean;
  toeStiffness?: number;
  /** the file remeshed before it is read as cloth to this share of the editor level it would have (its triangles or
   *  the category's budget, the fewer; lighten.ts: remesh's Keep UVs; Kobina's 40–70 %), when the remesh core is
   *  loaded; the report says what it came to */
  remesh?: number;
  /** Bespoke (ADR-0029, P1.4): the levels made, not cut: each level's triangles over the cloth (which holds every
   *  level's vertices) and their corners (cloth.uv's), editor first. Compute takes them as they are, reports each one's
   *  target, and an opening's loop is every level's loop one after another (each level keeps its own) */
  made?: { tri: Uint32Array; corner: Uint32Array }[];
  /** Bespoke P3.4, the editor's Make section: the editor level alone (`made` holds it alone), bound and fitted at rest
   *  without its own correctives, to be worn at once; packaging makes it again in full */
  preview?: boolean;
  /** with `preview`, the editor level's own correctives made too (Kobina's #7, "cloth physics preview"; ADR-0039): a
   *  hang's drape at the key poses and the push-out, on the wearer alone (no figures, no clips), so the cloth moves as
   *  it will when it is posed or played; seconds, not the preview's tenth */
  own?: boolean;
  /** Bespoke D6: a hang's slit (1 left, 2 right, 3 front, 4 back) and its top's height on the reference, for its
   *  weights (WardrobeGarment::set_hang_slit) */
  hangSlit?: { at: number; top: number };
  /** Bespoke D6 (ADR-0034): false to fit a hang's own correctives by the push alone, without the drape: a tight cut's
   *  cloth rides the thighs, and the drape's folds, fitted to the keys, crumple its lap in a walk */
  hangDrape?: boolean;
  /** the manifest's line and recipe (Bespoke D3, D8) */
  line?: GarmentManifest['line'];
  recipe?: GarmentManifest['recipe'];
}

export interface Progress { stage: string; done: number; of: number; note?: string }

export interface ImportBody {
  band: AgeBand;
  /** the reference's sex (0.5 the band's own; Bespoke D5's 0 and 1) */
  sex?: number;
  /** the body's DNA when it is a wearer's, not a reference's (the editor's Make section): kept in authoredOn */
  dna?: string;
  /** base vertices at rest, the body's frame (X left, Y up, Z forward, feet on 0) */
  pos: Float32Array;
  tri: Uint32Array;
  /** BODY_REGIONS' index a base vertex */
  region: Uint8Array;
  landmarks: Record<string, ArrayLike<number>>;
}

export interface ImportContext {
  js: Wasm;
  /** the reference's Human with the rig loaded, baked at the reference, its street bake and pose prepared */
  H: Accra.Human;
  /** a Human with the face and the street's levels loaded (wardrobe_hide_level), at the reference */
  HL: Accra.Human;
  W: Accra.WardrobeBody;
  R: Accra.WardrobeRig;
  ref: ImportBody;
  regions: readonly string[];
  /** the body's triangles at each level: editor (the base), close, near, middle, far */
  bodyTriangles: number[];
  bundleVersion: string;
  /** MakeHuman's lift (human.json base.liftM): its frame's origin over our floor, m */
  makehumanLift: number;
  /** the base mesh at rest (MakeHuman's default body in our frame): MakeHuman's assets are made on it */
  base?: Float32Array;
  /** the head bone (rig.json): its full-rig id and its street id, for placed garments' skin (eyewear) */
  headBones?: [number, number];
  alignShoes?: (model: { pos: Float32Array; tri: Uint32Array }, body: ImportBody) => { pos: Float32Array; tri: Uint32Array; srcTri: Uint32Array; swapped: Uint8Array; side: Int8Array; group: Uint8Array; report: unknown };
  /** Bespoke D6 (ADR-0034): the band's figures of the line a hang is fitted on besides the reference, the fullest
   *  first (the drape's body; each one's push): their base vertices at rest, and H baked there and back at the
   *  reference. None: the reference alone */
  figures?: { label: string; pos: Float32Array; bake(): void; unbake(): void }[];
  /** ADR-0030 (amended 28 Nov): the band's figures of the line a bare armhole (a tank's, a vest's; not a hang's) is
   *  pushed out of besides the reference, as `figures`. None: the reference alone */
  armFigures?: { label: string; pos: Float32Array; bake(): void; unbake(): void }[];
  /** Bespoke D6 (ADR-0034): the game's motion, a hang's push-out's poses too: its sampled frames as the street's
   *  matrices (wardrobe_street_pose's) on H as it is baked now. None: the sampled grid alone */
  motion?: () => Float32Array[];
  progress?: (p: Progress) => void;
}

/** the garment as the fit sees it: welded cloth vertices, corner UVs, a material a triangle, a rigid group a vertex */
export interface Cloth {
  pos: Float32Array;
  tri: Uint32Array;
  uv: Float32Array | null;
  mat: Uint16Array;
  group: Uint8Array;
  materials: ModelMaterial[];
  textures: Record<string, Uint8Array>;
  /** footwear: +1 the left shoe, −1 the right */
  side?: Int8Array;
}

export interface Report {
  file: { format: string; vertices: number; triangles: number; materials: number; uvs: boolean; warnings: string[] };
  frame: { unit: number; unitName: string; up: string; yawDeg: number; chosen: string; makehuman: boolean };
  cloth: { vertices: number; triangles: number; welded: number; degenerate: number; duplicate: number; open: number; nonManifold: number; inconsistent: number; pieces: number };
  budget: { triangles: number; budget: number; over: boolean };
  align?: AlignReport;
  detect?: DetectReport;
  /** each level: what it came to, its target (the editor's: the budget) and, when above it, the cut's refused collapses
   *  (it stops above its target only when every collapse left is refused: an opening's MIN_LOOP edges, a piece's
   *  MIN_PIECE triangles, a seam, a fixed vertex) */
  levels?: { level: string; triangles: number; vertices: number; renderVertices: number; bytes: number; ms: number; target?: number; refused?: number }[];
  /** ADR-0030 and ADR-0034: a made garment's own correctives at each full-rig level, what they cost at tool time: the
   *  drape's poses and frames and its ms, the push's poses (over its passes and figures) and its ms */
  own?: { level: string; drapePoses: number; drapeFrames: number; drapeMs: number; pushPoses: number; pushMs: number; mirrored?: boolean }[];
  prefit?: { penetration: number; strainFailArea: number; deepestMm: number; settled?: { rounds: number; movedMm: number; p90Mm: number; penetration: number} };
  /** (info: what was done that the reader may want to know, a remesh or a cut across seams; not a warning) */
  issues: { level: 'error' | 'warn' | 'info'; message: string }[];
  ms: Record<string, number>;
}

export interface AlignReport {
  needed: boolean;
  applied: boolean;
  overlapBefore: number;
  overlapAfter: number;
  medianBeforeMm: number;
  medianAfterMm: number;
  yawDeg: number;
  moveMm: [number, number, number];
  armsDeg: number;
  /** the street's arms where the file's sleeves are, when they were off the reference's (the seat search's): turned out
   *  from the sides, swung forward (+) or back, and bent at the elbow (degrees) */
  armsPoseDeg?: number;
  armsSwingDeg?: number;
  elbowDeg?: number;
  /** a bottom's legs likewise: turned out from together, swung, bent at the knee (degrees) */
  legsPoseDeg?: number;
  /** widened about the body's middle by this, made on a slimmer body (girth) */
  girthScale?: number;
  /** a hat's depth scaled by this over its width, to the head's shape at the hat line (hatSize) */
  hatAspect?: number;
  /** a hat scaled about the crown by this, to the head's girth at the hat line (hatSize) */
  hatScale?: number;
  /** a hat's crown deepened by this over its opening, the opening brought down to the hat line (hatSize) */
  hatDeepen?: number;
  /** eyewear scaled about its front's middle by this, to the head's width at the temples */
  eyewearScale?: number;
  legsSwingDeg?: number;
  kneeDeg?: number;
  /** a top or a hat lowered (or raised) after the ICP until it rests on its support, mm (+ up) */
  dropMm?: number;
  /** a bottom's height set before the girth and the ICP (trousers' hems on the ankles, any bottom's top no higher than
   *  the waist), mm (+ up) */
  seatMm?: number;
  shoes?: unknown;
  note: string;
}

export interface Opening { name: string; loop: number[]; through: boolean; offsetMm: number; landmark: string }

export interface DetectReport {
  category: Category;
  suggested: { category: Category; share: number }[];
  openings: Opening[];
  unmatchedLoops: number;
  /** where the loops came from: the cloth's open edges, a closed shell's rims (its sharp folds), or none */
  loopsFrom?: 'edges' | 'rims' | 'none';
  /** a bottom's openings taken from its bands (bandOpenings): each one's why */
  banded?: string[];
  rigid: { id: number; name: string; mode: 'rigid' | 'rigidScaled'; vertices: number }[];
  tintSlots: GarmentManifest['tintSlots'];
  heel?: GarmentManifest['heel'];
  eyewear?: GarmentManifest['eyewear'];
  eyewearParts?: Uint8Array;
  /** bottoms: the vertices on each side of the crotch (wardrobe_sides; the skin transfer sides them itself) */
  sides?: { left: number; right: number; middle: number };
}

export interface Level {
  level: string;
  bytes: Uint8Array;
  vertexCount: number;
  triangleCount: number;
  groups: { material: number; first: number; count: number }[];
  /** the level's cloth vertices (indices into the editor's cloth) and render vertices' cloth vertex */
  cloth: Uint32Array;
  split: Uint32Array;
}

export interface Imported {
  manifest: GarmentManifest;
  levels: Level[];
  cloth: Cloth;
  detect: DetectReport;
  report: Report;
  /** the garment at the editor level, bound and skinned on the reference (for the QA's fits); none when placed */
  editor: Accra.WardrobeGarment | null;
}

const LEVEL_NAMES = REGISTRY.levels as string[];
const UNITS: [number, string][] = [[1, 'm'], [0.1, 'dm'], [0.01, 'cm'], [0.001, 'mm'], [0.0254, 'in']];
/** two vertices nearer than this are one (m) */
export const WELD = 1e-5;
/** an alignment is needed when less than this share of the garment is within OVERLAP_NEAR of its regions */
const OVERLAP_SHARE = 0.9;
const OVERLAP_NEAR = 0.04;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const sub = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: ArrayLike<number>) => Math.hypot(a[0], a[1], a[2]);
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const getv = (P: ArrayLike<number>, v: number): V3 => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** a grid of points for nearest-point queries */
class Grid {
  private cells = new Map<number, number[]>();
  constructor(private P: ArrayLike<number>, private ids: number[], private cell: number) {
    for (const v of ids) {
      const k = this.key(P[3 * v], P[3 * v + 1], P[3 * v + 2]);
      let c = this.cells.get(k);
      if (!c) this.cells.set(k, (c = []));
      c.push(v);
    }
  }
  private key(x: number, y: number, z: number) { return this.k(Math.floor(x / this.cell), Math.floor(y / this.cell), Math.floor(z / this.cell)); }
  private k(i: number, j: number, l: number) { return ((i + 512) * 1024 + (j + 512)) * 1024 + (l + 512); }
  /** the nearest point within `rings` cells, or −1 */
  nearest(p: ArrayLike<number>, rings = 2): { v: number; d: number } {
    const ci = Math.floor(p[0] / this.cell), cj = Math.floor(p[1] / this.cell), cl = Math.floor(p[2] / this.cell);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= rings; r++) {
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) for (let l = cl - r; l <= cl + r; l++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj), Math.abs(l - cl)) !== r) continue;
        const c = this.cells.get(this.k(i, j, l));
        if (!c) continue;
        for (const v of c) { const d = Math.hypot(this.P[3 * v] - p[0], this.P[3 * v + 1] - p[1], this.P[3 * v + 2] - p[2]); if (d < bd) { bd = d; best = v; } }
      }
      if (best >= 0 && bd <= r * this.cell) break;
    }
    return { v: best, d: bd };
  }
  /** every point within `r` of p */
  within(p: ArrayLike<number>, r: number, f: (v: number, d: number) => void) {
    const lo = [0, 1, 2].map((k) => Math.floor((p[k] - r) / this.cell)), hi = [0, 1, 2].map((k) => Math.floor((p[k] + r) / this.cell));
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let l = lo[2]; l <= hi[2]; l++) {
      const c = this.cells.get(this.k(i, j, l));
      if (!c) continue;
      for (const v of c) { const d = Math.hypot(this.P[3 * v] - p[0], this.P[3 * v + 1] - p[1], this.P[3 * v + 2] - p[2]); if (d <= r) f(v, d); }
    }
  }
}

function vertexNormals(P: ArrayLike<number>, T: ArrayLike<number>, n: number): Float32Array {
  const N = new Float32Array(3 * n);
  for (let t = 0; t < T.length; t += 3) {
    const a = getv(P, T[t]), b = getv(P, T[t + 1]), c = getv(P, T[t + 2]);
    const e = sub(b, a), f = sub(c, a), x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    for (const v of [T[t], T[t + 1], T[t + 2]]) for (let k = 0; k < 3; k++) N[3 * v + k] += x[k];
  }
  for (let v = 0; v < n; v++) { const l = Math.hypot(N[3 * v], N[3 * v + 1], N[3 * v + 2]) || 1; for (let k = 0; k < 3; k++) N[3 * v + k] /= l; }
  return N;
}

/** the base vertices of the category's regions (what it binds to and hides) */
/** the body vertices a garment is aligned against: its regions, a bottom's only up to a little over the waist (its
 *  regions take the whole torso, which a pair of shorts fits as well upside down at the chest as at the hips), and
 *  eyewear's the face and scalp (it binds to none) */
function alignVertices(ctx: ImportContext, category: Category): number[] {
  if (category === 'eyewear') {
    const want = new Set(['face', 'scalp'].map((r) => ctx.regions.indexOf(r)));
    const out: number[] = [];
    for (let v = 0; v < ctx.ref.region.length; v++) if (want.has(ctx.ref.region[v])) out.push(v);
    return out;
  }
  const ids = regionVertices(ctx, category);
  if (!category.startsWith('bottom.')) return ids;
  const L = ctx.ref.landmarks;
  const waist = (['waistFront', 'waistBack', 'waist.L', 'waist.R'] as const).reduce((m, k) => m + L[k][1], 0) / 4;
  return ids.filter((v) => ctx.ref.pos[3 * v + 1] <= waist + 0.06);
}

function regionVertices(ctx: ImportContext, category: Category): number[] {
  const spec = categorySpec(category);
  const want = new Set([...spec.binds, ...spec.hide.regions].map((r) => ctx.regions.indexOf(r)).filter((i) => i >= 0));
  const out: number[] = [];
  for (let v = 0; v < ctx.ref.region.length; v++) if (want.has(ctx.ref.region[v])) out.push(v);
  return out;
}

function bbox(P: ArrayLike<number>, ids?: number[]): { lo: V3; hi: V3 } {
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  const n = ids ? ids.length : P.length / 3;
  for (let i = 0; i < n; i++) { const v = ids ? ids[i] : i; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[3 * v + k]); hi[k] = Math.max(hi[k], P[3 * v + k]); } }
  return { lo, hi };
}
/** a garment sitting within this of its regions (the median distance) as the file is, is in its frame */
const FRAME_OFF = 0.03;
/** both cuffs within this of the reference's arms (degrees): the sleeves are on its arms as they are */
const ARMS_DEG = 12;
const middleExtent = (b: { lo: V3; hi: V3 }) => [b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]].sort((x, y) => x - y)[1];

/** the frames a file may be in: each maps (x, y, z) into Y up, Z forward */
const UPS: Record<string, (p: V3) => V3> = {
  '+y': (p) => [p[0], p[1], p[2]], '+z': (p) => [p[0], p[2], -p[1]], '-z': (p) => [p[0], -p[2], p[1]],
  '-y': (p) => [p[0], -p[1], -p[2]], '+x': (p) => [-p[1], p[0], p[2]], '-x': (p) => [p[1], -p[0], p[2]],
};
const yaw = (p: V3, deg: number): V3 => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]]; };

const STREET = 18;
/** a 3 × 4 map (by rows) after another: A ∘ B */
function compose(A: ArrayLike<number>, B: ArrayLike<number>): number[] {
  const o = new Array<number>(12);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) o[4 * i + j] = A[4 * i] * B[j] + A[4 * i + 1] * B[4 + j] + A[4 * i + 2] * B[8 + j];
    o[4 * i + 3] = A[4 * i] * B[3] + A[4 * i + 1] * B[7] + A[4 * i + 2] * B[11] + A[4 * i + 3];
  }
  return o;
}

/** the reference skinned by `maps` (18 3 × 4) over its street weights */
function skinned(rest: Float32Array, SW: Float32Array, maps: number[][]): Float32Array {
  const n = rest.length / 3, out = new Float32Array(3 * n);
  for (let v = 0; v < n; v++) {
    const x = rest[3 * v], y = rest[3 * v + 1], z = rest[3 * v + 2];
    let ox = 0, oy = 0, oz = 0;
    for (let b = 0; b < STREET; b++) {
      const w = SW[STREET * v + b];
      if (!w) continue;
      const M = maps[b];
      ox += w * (M[0] * x + M[1] * y + M[2] * z + M[3]); oy += w * (M[4] * x + M[5] * y + M[6] * z + M[7]); oz += w * (M[8] * x + M[9] * y + M[10] * z + M[11]);
    }
    out[3 * v] = ox; out[3 * v + 1] = oy; out[3 * v + 2] = oz;
  }
  return out;
}

/** each vertex's nearest source along the cloth (`nbr`), over the vertices `may` lets through: its id, or −1 */
function nearestAlong(nbr: number[][], P: Float32Array, src: Int8Array, may: (v: number) => boolean): Int32Array {
  const n = nbr.length, dist = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1);
  const heap: [number, number][] = [];
  const push = (d: number, v: number) => { heap.push([d, v]); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  for (let v = 0; v < n; v++) if (src[v]) { dist[v] = 0; from[v] = v; push(0, v); }
  while (heap.length) {
    const [d, v] = pop();
    if (d > dist[v]) continue;
    for (const u of nbr[v]) {
      if (!may(u)) continue;
      const e = d + Math.hypot(P[3 * u] - P[3 * v], P[3 * u + 1] - P[3 * v + 1], P[3 * u + 2] - P[3 * v + 2]);
      if (e < dist[u]) { dist[u] = e; from[u] = from[v]; push(e, u); }
    }
  }
  return from;
}

/** whether each vertex lies within `cap` along the cloth (its edges and stitches, `nbr`) of a vertex of kind `k` */
function clothReach(nbr: number[][], P: Float32Array, kind: Int8Array, k: number, cap: number): Uint8Array {
  const n = nbr.length, dist = new Float64Array(n).fill(Infinity), out = new Uint8Array(n);
  const heap: [number, number][] = [];
  const push = (d: number, v: number) => { heap.push([d, v]); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  for (let v = 0; v < n; v++) if (kind[v] === k) { dist[v] = 0; push(0, v); }
  while (heap.length) {
    const [d, v] = pop();
    if (d > dist[v]) continue;
    out[v] = 1;
    for (const u of nbr[v]) {
      const e = d + Math.hypot(P[3 * u] - P[3 * v], P[3 * u + 1] - P[3 * v + 1], P[3 * u + 2] - P[3 * v + 2]);
      if (e <= cap && e < dist[u]) { dist[u] = e; push(e, u); }
    }
  }
  return out;
}

/** a garment made with its arms elsewhere put on the reference's by the body's own skinning, inverted. `maps`: each
 *  street bone's map from the reference to where the file's arms are (armMaps, the seat search's), `BA` the reference
 *  skinned by them (Σ w·map over the body's street weights, WardrobeRig::street_weights). Each cloth vertex takes the weights
 *  of the skin under it where the skin around it agrees (its weights within 0.35 of the nearest's over half again its
 *  distance), and where it doesn't (under the arm, between the arm and the torso, a cuff by the hip: both are near)
 *  they are filled in over the cloth (harmonic, a bone at a time, the cloth's pieces stitched where they meet), so a
 *  sleeve's underside goes with its top and not with the torso beside it. Each vertex then taken back through its
 *  blended map's inverse (the twist, the elbow and the shoulder as the body has them) */
function unposeArms(cloth: Cloth, ctx: ImportContext, maps: number[][], BA: Float32Array, byPanels = false): { pos: Float32Array; known: number; behind: number; panels: number; filled: number; maxMoveMm: number } {
  const SW = ctx.R.street_weights();
  const nb = BA.length / 3;
  const grid = new Grid(BA, Array.from({ length: nb }, (_, i) => i), 0.03);
  const P = cloth.pos, n = P.length / 3;
  const w = new Float32Array(STREET * n), known = new Uint8Array(n), nearest = new Int32Array(n).fill(-1);
  const l1 = (u: number, v: number) => { let s = 0; for (let b = 0; b < STREET; b++) s += Math.abs(SW[STREET * u + b] - SW[STREET * v + b]); return s / 2; };
  for (let v = 0; v < n; v++) {
    const p = getv(P, v), q = grid.nearest(p, 5);
    if (q.v < 0) continue;
    nearest[v] = q.v;
    w.set(SW.subarray(STREET * q.v, STREET * q.v + STREET), STREET * v);
    if (q.d > 0.12) continue;
    let span = 0;
    grid.within(p, Math.max(1.5 * q.d, q.d + 0.008), (u) => { span = Math.max(span, l1(u, q.v)); });
    if (span <= 0.35) known[v] = 1;
  }
  // the cloth's graph: its edges and stitches between its pieces where they meet (within 6 mm)
  const nbr: number[][] = Array.from({ length: n }, () => []);
  const link = (x: number, y: number) => { if (x !== y && !nbr[x].includes(y)) { nbr[x].push(y); nbr[y].push(x); } };
  for (let t = 0; t < cloth.tri.length; t += 3) for (let c = 0; c < 3; c++) link(cloth.tri[t + c], cloth.tri[t + ((c + 1) % 3)]);
  const pc = pieces(n, cloth.tri);
  // (not across a piece's own layers: a sleeve pressed against the side it hangs by is two layers 6 mm apart too, and
  // a stitch there carried the arm into the hoodie's sides)
  const NC = vertexNormals(P, cloth.tri, n);
  if (pc.count > 1) {
    const g = new Grid(P, Array.from({ length: n }, (_, i) => i), 0.012);
    for (let v = 0; v < n; v++) {
      let best = -1, bd = 0.006;
      g.within(getv(P, v), 0.006, (u, d) => { if (pc.label[u] !== pc.label[v] && d < bd) { bd = d; best = u; } });
      if (best >= 0) link(v, best);
    }
  }
  // where the skin around disagrees, the part behind the cloth: a sleeve's inside faces the torso, its arm behind it;
  // the torso's side faces the arm, the torso behind it. Each piece's outside read first (its normals against the
  // skin it is sure of, by majority; a piece its winding leaves unclear, a shell's inside and out, isn't read)
  let behind = 0;
  {
    const N = NC;
    const vote = new Float64Array(pc.count), votes = new Float64Array(pc.count);
    for (let v = 0; v < n; v++) {
      if (!known[v] || nearest[v] < 0) continue;
      const d = (P[3 * v] - BA[3 * nearest[v]]) * N[3 * v] + (P[3 * v + 1] - BA[3 * nearest[v] + 1]) * N[3 * v + 1] + (P[3 * v + 2] - BA[3 * nearest[v] + 2]) * N[3 * v + 2];
      vote[pc.label[v]] += Math.sign(d);
      votes[pc.label[v]]++;
    }
    const out = Array.from(vote, (x, i) => (votes[i] >= 20 && Math.abs(x) >= 0.5 * votes[i] ? Math.sign(x) : 0));
    for (let v = 0; v < n; v++) {
      const o = out[pc.label[v]];
      if (!o || nearest[v] < 0) continue;
      const p = getv(P, v), nn = [o * N[3 * v], o * N[3 * v + 1], o * N[3 * v + 2]];
      const q = grid.nearest(p, 5);
      // the skin nearest is in front of the cloth, not under it (a loose hoodie's side hangs by the arm, the torso
      // behind it): the skin it covers is found behind it, a centimetre at a time to 15 cm
      const front = (BA[3 * q.v] - p[0]) * nn[0] + (BA[3 * q.v + 1] - p[1]) * nn[1] + (BA[3 * q.v + 2] - p[2]) * nn[2];
      if (front > 0.25 * q.d) {
        known[v] = 0;
        for (let k = 1; k <= 15; k++) {
          const x = [p[0] - 0.01 * k * nn[0], p[1] - 0.01 * k * nn[1], p[2] - 0.01 * k * nn[2]], r = grid.nearest(x, 1);
          if (r.v >= 0 && r.d < 0.012) { w.set(SW.subarray(STREET * r.v, STREET * r.v + STREET), STREET * v); known[v] = 1; behind++; break; }
        }
        continue;
      }
      if (known[v]) continue;
      let best = -1, bd = Infinity;
      grid.within(p, Math.max(1.5 * q.d, q.d + 0.008), (u, d) => {
        const h = (BA[3 * u] - p[0]) * nn[0] + (BA[3 * u + 1] - p[1]) * nn[1] + (BA[3 * u + 2] - p[2]) * nn[2];
        if (h < -0.25 * d && d < bd) { bd = d; best = u; }
      });
      if (best < 0) continue;
      w.set(SW.subarray(STREET * best, STREET * best + STREET), STREET * v);
      known[v] = 1;
      behind++;
    }
  }
  // the file's own panels: a sleeve is its own UV island, a torso's panels theirs. A loose hoodie made with its arms
  // down (the zip-up hoodie's) has its sleeves against its sides: the torso is the skin nearest a sleeve's inside, and
  // the arm the skin nearest the side panel it hangs by, each agreeing with itself, so both were read wrong and the
  // side went out with the arm (a web from the arm to the hem). An island the moved bones hold on average 0.75 or more
  // is a limb's (a sleeve, a trouser leg), 0.25 or less the torso's; a vertex of one held the other way is filled in
  // from its own panel instead, unless it is within 8 cm along the cloth of a panel of the other kind (an armhole by
  // its sleeve, a waist by its band: the skin under those is held by both, and was read right)
  let panels = 0;
  // (the vertices to fill from their own kind's panels alone, the kind of each, and the cloth's own edges and seams)
  const refill: number[] = [];
  let kindOf: Int8Array | null = null, seamGraph: number[][] | null = null;
  if (byPanels && cloth.uv) {
    const moved = maps.map((M) => M.some((x, k) => Math.abs(x - (k === 0 || k === 5 || k === 10 ? 1 : 0)) > 1e-4));
    const share = (v: number) => { let s = 0; for (let b = 0; b < STREET; b++) if (moved[b]) s += w[STREET * v + b]; return s; };
    const nt = cloth.tri.length / 3, uv = cloth.uv, T = cloth.tri;
    const parent = Int32Array.from({ length: nt }, (_, i) => i);
    const root = (t: number) => { while (parent[t] !== t) { parent[t] = parent[parent[t]]; t = parent[t]; } return t; };
    const cornerOf = (t: number, v: number) => (T[3 * t] === v ? 0 : T[3 * t + 1] === v ? 1 : 2);
    const same = (t: number, s: number, v: number) => { const a = 3 * t + cornerOf(t, v), b = 3 * s + cornerOf(s, v); return Math.abs(uv[2 * a] - uv[2 * b]) < 1e-5 && Math.abs(uv[2 * a + 1] - uv[2 * b + 1]) < 1e-5; };
    const firstOf = new Map<number, number>();
    for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) {
      const a = T[3 * t + c], b = T[3 * t + ((c + 1) % 3)], key = Math.min(a, b) * n + Math.max(a, b);
      const s = firstOf.get(key);
      if (s === undefined) { firstOf.set(key, t); continue; }
      if (same(t, s, a) && same(t, s, b)) parent[root(t)] = root(s);
    }
    // each vertex's island, or −1 on a seam between two
    const island = new Int32Array(n).fill(-2);
    for (let t = 0; t < nt; t++) { const r = root(t); for (let c = 0; c < 3; c++) { const v = T[3 * t + c]; island[v] = island[v] === -2 || island[v] === r ? r : -1; } }
    const sum = new Map<number, [number, number]>();
    for (let v = 0; v < n; v++) if (island[v] >= 0 && known[v]) { const e = sum.get(island[v]) ?? [0, 0]; e[0] += share(v); e[1]++; sum.set(island[v], e); }
    // (the reach along the cloth's own edges and its seams: two pieces' open edges within 3 mm. Not the fill's
    // stitches, which join a sleeve pressed against the side it hangs by)
    const seams: number[][] = Array.from({ length: n }, () => []);
    const join = (x: number, y: number) => { if (x !== y && !seams[x].includes(y)) { seams[x].push(y); seams[y].push(x); } };
    const open = new Uint8Array(n), uses = new Map<number, number>();
    for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) { const a = T[3 * t + c], b = T[3 * t + ((c + 1) % 3)]; join(a, b); const key = Math.min(a, b) * n + Math.max(a, b); uses.set(key, (uses.get(key) ?? 0) + 1); }
    for (const [key, u] of uses) if (u === 1) { open[Math.floor(key / n)] = 1; open[key % n] = 1; }
    const ov: number[] = [];
    for (let v = 0; v < n; v++) if (open[v]) ov.push(v);
    if (ov.length) {
      const g = new Grid(P, ov, 0.006);
      for (const v of ov) g.within(getv(P, v), 0.003, (u) => { if (pc.label[u] !== pc.label[v]) join(u, v); });
    }
    const byMean = (r: number) => { const e = sum.get(r); return e && e[1] >= 50 ? (e[0] / e[1] >= 0.75 ? 1 : e[0] / e[1] <= 0.25 ? -1 : 0) : 0; };
    // a limb's islands join one another at their seams into a sleeve's worth of cloth; a limb's island in a group under
    // a tenth of the largest group is something the hand hangs by (the hoodie's pocket, 2 %, read three quarters the
    // arm's) and is neither. (A cuff made apart from its sleeve is its own group: the hoodie's are 22 %)
    const up = new Map<number, number>(), tris = new Map<number, number>();
    const find = (r: number): number => { let x = r; while (up.has(x) && up.get(x) !== x) x = up.get(x)!; return x; };
    const unite = (a: number, b: number) => { const x = find(a), y = find(b); if (x !== y) up.set(x, y); };
    const anyRoot = new Int32Array(n).fill(-1);
    for (let t = 0; t < nt; t++) {
      const r = root(t);
      if (byMean(r) !== 1) continue;
      tris.set(r, (tris.get(r) ?? 0) + 1);
      for (let c = 0; c < 3; c++) { const v = T[3 * t + c]; if (anyRoot[v] >= 0) unite(anyRoot[v], r); else anyRoot[v] = r; }
    }
    for (let v = 0; v < n; v++) if (anyRoot[v] >= 0) for (const u of seams[v]) if (anyRoot[u] >= 0) unite(anyRoot[u], anyRoot[v]);
    const group = new Map<number, number>();
    for (const [r, c] of tris) group.set(find(r), (group.get(find(r)) ?? 0) + c);
    const most = Math.max(0, ...group.values());
    const kindOfIsland = (r: number) => { const k = byMean(r); return k === 1 && (group.get(find(r)) ?? 0) < 0.1 * most ? 0 : k; };
    // +1 a limb's island, −1 the torso's, 0 neither (an island too small or held by both); a seam's vertex the kind
    // its islands share (a sleeve's underarm seam, between its front and back panels: left as read, it stayed with
    // the torso and drew the sleeve's underside down in strands)
    const kind = new Int8Array(n).fill(2);
    for (let t = 0; t < nt; t++) { const k = kindOfIsland(root(t)); for (let c = 0; c < 3; c++) { const v = T[3 * t + c]; kind[v] = kind[v] === 2 || kind[v] === k ? k : 0; } }
    for (let v = 0; v < n; v++) if (kind[v] === 2) kind[v] = 0;
    const NEAR = 0.08;
    const limbNear = clothReach(seams, P, kind, 1, NEAR);
    // a panel of neither kind far along the cloth from every limb's is the torso's: the hoodie's pockets, which its
    // hands hang by (read half the arm's, they went out with it in a strap from the cuff to the hip), its drawstrings.
    // One by a sleeve (the shoulder's top, held by both) is kept as read
    if (kind.includes(1) && kind.includes(-1)) for (let v = 0; v < n; v++) if (kind[v] === 0 && !limbNear[v]) kind[v] = -1;
    const torsoNear = clothReach(seams, P, kind, -1, NEAR);
    // (each kind's rule only where the other kind's panels are there to be near: a pair of trousers without a
    // waistband of its own has no torso panel, and its hips are read right)
    const has = (k: number) => kind.includes(k);
    for (let v = 0; v < n; v++) {
      if (!kind[v] || !has(-kind[v]) || (kind[v] === 1 ? torsoNear[v] : limbNear[v])) continue;
      // (an unknown vertex of a panel far from the other kind's is filled from its own panel too)
      if (!known[v]) { refill.push(v); continue; }
      const s = share(v);
      if (kind[v] === 1 ? s < 0.9 : s > 0.1) { known[v] = 0; refill.push(v); panels++; }
    }
    kindOf = kind; seamGraph = seams;
  }
  // a part of the graph with nothing known keeps the weights under it
  {
    const seen = new Uint8Array(n);
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      const stack = [s], comp: number[] = [];
      seen[s] = 1;
      let any = false;
      while (stack.length) { const v = stack.pop()!; comp.push(v); any ||= !!known[v]; for (const u of nbr[v]) if (!seen[u]) { seen[u] = 1; stack.push(u); } }
      if (!any) for (const v of comp) known[v] = 1;
    }
  }
  // the rest filled in from the nearest known along the cloth (Dijkstra over its edges and stitches, each vertex the
  // weights of the known it is nearest), then softened where two meet (a few passes over the unknown alone). Not a
  // harmonic blend: a loose side hanging by the arm is near the arm and far along the cloth from the sleeve, and takes
  // the torso it wraps round; a blend gave it half the arm, and the hoodie wings
  const U: number[] = [];
  for (let v = 0; v < n; v++) if (!known[v]) U.push(v);
  if (U.length) {
    const dist = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1);
    // a binary heap of [distance, vertex]
    const heap: [number, number][] = [];
    const push = (d: number, v: number) => { heap.push([d, v]); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
    for (let v = 0; v < n; v++) if (known[v]) { dist[v] = 0; from[v] = v; push(0, v); }
    while (heap.length) {
      const [d, v] = pop();
      if (d > dist[v]) continue;
      for (const u of nbr[v]) {
        const e = d + Math.hypot(P[3 * u] - P[3 * v], P[3 * u + 1] - P[3 * v + 1], P[3 * u + 2] - P[3 * v + 2]);
        if (e < dist[u]) { dist[u] = e; from[u] = from[v]; push(e, u); }
      }
    }
    for (const v of U) if (from[v] >= 0) w.set(w.subarray(STREET * from[v], STREET * from[v] + STREET), STREET * v);
    const tmp = new Float32Array(STREET);
    for (let pass = 0; pass < 6; pass++) for (const v of U) {
      if (!nbr[v].length) continue;
      tmp.fill(0);
      for (const u of nbr[v]) for (let b2 = 0; b2 < STREET; b2++) tmp[b2] += w[STREET * u + b2];
      for (let b2 = 0; b2 < STREET; b2++) w[STREET * v + b2] = 0.5 * w[STREET * v + b2] + (0.5 * tmp[b2]) / nbr[v].length;
    }
  }
  // the panels' vertices filled again from their own kind alone, along the cloth's edges and seams: the fill above
  // crosses the stitches between a sleeve and the side it is pressed against, and gave the sleeve's underside the
  // torso's weights back (a fan of cloth under each arm, turned part way)
  if (refill.length && kindOf && seamGraph) {
    const K = kindOf, G = seamGraph, tmp = new Float32Array(STREET);
    for (const k of [1, -1]) {
      const targets = refill.filter((v) => K[v] === k);
      if (!targets.length) continue;
      const src = Int8Array.from(K, (x, v) => (x === k && known[v] ? 1 : 0));
      const from = nearestAlong(G, P, src, (v) => K[v] === k || K[v] === 0);
      for (const v of targets) if (from[v] >= 0) w.set(w.subarray(STREET * from[v], STREET * from[v] + STREET), STREET * v);
      const isT = new Uint8Array(n);
      for (const v of targets) isT[v] = 1;
      for (let pass = 0; pass < 4; pass++) for (const v of targets) {
        const us = G[v].filter((u) => K[u] === k);
        if (!us.length) continue;
        tmp.fill(0);
        for (const u of us) for (let b2 = 0; b2 < STREET; b2++) tmp[b2] += w[STREET * u + b2];
        for (let b2 = 0; b2 < STREET; b2++) w[STREET * v + b2] = 0.5 * w[STREET * v + b2] + (0.5 * tmp[b2]) / us.length;
      }
    }
  }
  // back through each vertex's blended map
  const out = new Float32Array(P.length);
  let maxMove = 0;
  for (let v = 0; v < n; v++) {
    const M = new Array<number>(12).fill(0);
    let tot = 0;
    for (let b = 0; b < STREET; b++) { const x = w[STREET * v + b]; if (!x) continue; tot += x; for (let k = 0; k < 12; k++) M[k] += x * maps[b][k]; }
    const p = getv(P, v);
    if (!(tot > 0)) { out.set(p, 3 * v); continue; }
    for (let k = 0; k < 12; k++) M[k] /= tot;
    const a = [M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]], y = [p[0] - M[3], p[1] - M[7], p[2] - M[11]];
    const det = a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
    if (Math.abs(det) < 1e-6) { out.set(p, 3 * v); continue; }
    const inv = [
      a[4] * a[8] - a[5] * a[7], a[2] * a[7] - a[1] * a[8], a[1] * a[5] - a[2] * a[4],
      a[5] * a[6] - a[3] * a[8], a[0] * a[8] - a[2] * a[6], a[2] * a[3] - a[0] * a[5],
      a[3] * a[7] - a[4] * a[6], a[1] * a[6] - a[0] * a[7], a[0] * a[4] - a[1] * a[3],
    ].map((z) => z / det);
    const q: V3 = [inv[0] * y[0] + inv[1] * y[1] + inv[2] * y[2], inv[3] * y[0] + inv[4] * y[1] + inv[5] * y[2], inv[6] * y[0] + inv[7] * y[1] + inv[8] * y[2]];
    out.set(q, 3 * v);
    maxMove = Math.max(maxMove, len(sub(q, p)));
  }
  return { pos: out, known: known.reduce((s, k) => s + k, 0) - behind, behind, panels, filled: U.length, maxMoveMm: maxMove * 1000 };
}

// ---------------------------------------------------------------- H1: prepare

/** a MakeHuman asset placed on a body by its .mhclo (MakeClothes' proxy binding to hm08, which is our base): each vertex
 *  three base vertices' weighted sum plus an offset scaled per axis by the body's own measures (x_scale, y_scale,
 *  z_scale: two base vertices and their distance on MakeHuman's base, decimetres), or one base vertex. `body` the base
 *  vertices in metres. Null when it binds to what our base dropped (MakeHuman's helpers) or doesn't match the model */
export function mhcloFit(text: string, body: ArrayLike<number>, vertices: number): { pos: Float32Array } | { error: string } {
  const nb = body.length / 3, scale = [1, 1, 1];
  const lines = text.split(/\r?\n/);
  let at = lines.findIndex((l) => /^verts\s/.test(l.trim()));
  if (at < 0) return { error: 'the .mhclo has no verts section' };
  for (const l of lines.slice(0, at)) {
    // MakeHuman 1.0's shear lines (proxy.py TMatrix.getShearData: `l_shear_x a b x1 x2`, the diagonal the body's span
    // between a and b over x1 − x2, the left side's taken: a garment's two sides are made the same) read as a scale;
    // read as none, the shirt and tie's offsets were a decimetre a metre and it burst
    const sh = /^l_shear_([xyz])\s+(\d+)\s+(\d+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)/.exec(l.trim());
    if (sh) {
      const k = 'xyz'.indexOf(sh[1]), a = +sh[2], b = +sh[3], d = Math.abs(+sh[4] - +sh[5]);
      if (a >= nb || b >= nb || !(d > 0)) return { error: `the .mhclo's l_shear_${sh[1]} names a vertex our base doesn't have` };
      scale[k] = Math.abs(body[3 * a + k] - body[3 * b + k]) / d;
      continue;
    }
    const m = /^([xyz])_scale\s+(\d+)\s+(\d+)\s+([\d.eE+-]+)/.exec(l.trim());
    if (!m) continue;
    const k = 'xyz'.indexOf(m[1]), a = +m[2], b = +m[3], d = +m[4];
    if (a >= nb || b >= nb || !(d > 0)) return { error: `the .mhclo's ${m[1]}_scale names a vertex our base doesn't have` };
    // metres on this body over MakeHuman's decimetres: the offsets (decimetres) come out in metres
    scale[k] = Math.abs(body[3 * a + k] - body[3 * b + k]) / d;
  }
  const out = new Float32Array(3 * vertices);
  let v = 0;
  for (at++; at < lines.length && v < vertices; at++) {
    const f = lines[at].trim().split(/\s+/).filter(Boolean).map(Number);
    if (!f.length) continue;
    if (f.some((x) => !Number.isFinite(x))) break;
    if (f.length === 1) {
      if (f[0] >= nb) return { error: `the .mhclo binds to base vertex ${f[0]}: a MakeHuman helper our base dropped` };
      out.set([body[3 * f[0]], body[3 * f[0] + 1], body[3 * f[0] + 2]], 3 * v);
    } else if (f.length >= 9) {
      const [a, b, c, wa, wb, wc, ox, oy, oz] = f;
      if (a >= nb || b >= nb || c >= nb) return { error: `the .mhclo binds to base vertices past ${nb}: MakeHuman helpers our base dropped` };
      for (let k = 0; k < 3; k++) out[3 * v + k] = wa * body[3 * a + k] + wb * body[3 * b + k] + wc * body[3 * c + k] + [ox, oy, oz][k] * scale[k];
    } else return { error: `the .mhclo's line ${at + 1} is neither one vertex nor three with weights and an offset` };
    v++;
  }
  if (v !== vertices) return { error: `the .mhclo binds ${v} vertices, the model has ${vertices}` };
  return { pos: out };
}

/** welded cloth from triangles over positions (metres): vertices nearer than WELD are one; degenerate and repeated
 *  triangles dropped. Each kept triangle's index in the input (`src`) */
export function weld(pos: Float32Array, tri: Uint32Array): { bowties: number; pos: Float32Array; tri: Uint32Array; src: Uint32Array; map: Int32Array; degenerate: number; duplicate: number } {
  const n = pos.length / 3, map = new Int32Array(n).fill(-1), out: number[] = [];
  const cells = new Map<string, number[]>();
  const key = (i: number, j: number, k: number) => `${i},${j},${k}`;
  // only the vertices the triangles use
  const used = new Uint8Array(n);
  for (const v of tri) used[v] = 1;
  for (let v = 0; v < n; v++) {
    if (!used[v]) continue;
    const x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2];
    const i = Math.floor(x / WELD), j = Math.floor(y / WELD), k = Math.floor(z / WELD);
    let found = -1;
    for (let a = -1; a <= 1 && found < 0; a++) for (let b = -1; b <= 1 && found < 0; b++) for (let c = -1; c <= 1 && found < 0; c++) {
      for (const w of cells.get(key(i + a, j + b, k + c)) ?? []) if (Math.hypot(out[3 * w] - x, out[3 * w + 1] - y, out[3 * w + 2] - z) <= WELD) { found = w; break; }
    }
    if (found < 0) {
      found = out.length / 3;
      out.push(x, y, z);
      const kk = key(i, j, k);
      let c = cells.get(kk);
      if (!c) cells.set(kk, (c = []));
      c.push(found);
    }
    map[v] = found;
  }
  const T: number[] = [], src: number[] = [], seen = new Set<string>();
  let degenerate = 0, duplicate = 0;
  for (let t = 0; t < tri.length / 3; t++) {
    const a = map[tri[3 * t]], b = map[tri[3 * t + 1]], c = map[tri[3 * t + 2]];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    const s = [a, b, c].sort((x, y) => x - y).join(',');
    if (seen.has(s)) { duplicate++; continue; }
    seen.add(s);
    T.push(a, b, c);
    src.push(t);
  }
  // a vertex the weld made where pieces only touch (a button's corner on the shirt it sits on, two legs meeting at a
  // point) is one a fan: each fan of triangles joined by edges through it gets its own (the pieces stay pieces)
  const nv = out.length / 3, inc: number[][] = Array.from({ length: nv }, () => []);
  for (let t = 0; t < T.length / 3; t++) for (let c = 0; c < 3; c++) inc[T[3 * t + c]].push(t);
  let bowties = 0;
  for (let v = 0; v < nv; v++) {
    const ts = inc[v];
    if (ts.length < 2) continue;
    const up = ts.map((_, i) => i), find = (x: number): number => (up[x] === x ? x : (up[x] = find(up[x])));
    const others = ts.map((t) => [T[3 * t], T[3 * t + 1], T[3 * t + 2]].filter((u) => u !== v));
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) if (others[i].some((u) => others[j].includes(u))) up[find(i)] = find(j);
    const fans = new Map<number, number>();
    ts.forEach((t, i) => {
      const r = find(i);
      if (!fans.has(r)) { fans.set(r, fans.size ? out.length / 3 : v); if (fans.size > 1) { out.push(out[3 * v], out[3 * v + 1], out[3 * v + 2]); bowties++; } }
      const nvx = fans.get(r)!;
      for (let c = 0; c < 3; c++) if (T[3 * t + c] === v) T[3 * t + c] = nvx;
    });
  }
  if (bowties) for (let k = 0; k < src.length; k++) for (let c = 0; c < 3; c++) map[tri[3 * src[k] + c]] = T[3 * k + c];
  return { pos: Float32Array.from(out), tri: Uint32Array.from(T), src: Uint32Array.from(src), map, degenerate, duplicate, bowties };
}

/** edges: open (one triangle), non-manifold (three or more), inconsistent (two triangles running the same way) */
export function edgeStats(tri: ArrayLike<number>): { open: number; nonManifold: number; inconsistent: number } {
  const m = new Map<string, number[]>();
  for (let t = 0; t < tri.length; t += 3) for (let c = 0; c < 3; c++) {
    const a = tri[t + c], b = tri[t + ((c + 1) % 3)], k = a < b ? `${a},${b}` : `${b},${a}`;
    let e = m.get(k);
    if (!e) m.set(k, (e = []));
    e.push(a < b ? 1 : -1);
  }
  let open = 0, nonManifold = 0, inconsistent = 0;
  for (const e of m.values()) { if (e.length === 1) open++; else if (e.length > 2) nonManifold++; else if (e[0] === e[1]) inconsistent++; }
  return { open, nonManifold, inconsistent };
}

/** connected pieces over the triangles: a label a vertex and the count */
export function pieces(n: number, tri: ArrayLike<number>): { label: Int32Array; count: number } {
  const up = new Int32Array(n).map((_, i) => i);
  const find = (x: number) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = find(tri[t + k]), b = find(tri[t + ((k + 1) % 3)]); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); }
  const label = new Int32Array(n), id = new Map<number, number>();
  for (let v = 0; v < n; v++) { const r = find(v); if (!id.has(r)) id.set(r, id.size); label[v] = id.get(r)!; }
  return { label, count: id.size };
}

/** H1: the model in the body's frame and welded; the file's checks */
export function prepare(model: Model, opts: ImportOptions, ctx: ImportContext): { cloth: Cloth; report: Report } {
  const t0 = now();
  const issues: Report['issues'] = [];
  const category = opts.category;
  const n0 = model.pos.length / 3;
  let P: V3[] = [];
  for (let v = 0; v < n0; v++) P.push(getv(model.pos, v));
  const frame = { unit: 1, unitName: 'm', up: '+y', yawDeg: 0, chosen: 'as the file is', makehuman: false };
  const fitted = opts.mhclo ? mhcloFit(opts.mhclo, ctx.ref.pos, n0) : null;
  if (fitted && 'pos' in fitted) {
    // made on hm08, our base: placed on the reference by its own binding, exactly
    P = P.map((_, v) => [fitted.pos[3 * v], fitted.pos[3 * v + 1], fitted.pos[3 * v + 2]]);
    Object.assign(frame, { unit: 0.1, unitName: 'dm', chosen: 'placed on the reference by its .mhclo (MakeHuman\'s binding to hm08, our base)', makehuman: true });
  } else if (opts.frame === 'makehuman') {
    if (fitted) issues.push({ level: 'warn', message: `${fitted.error}: put in MakeHuman's frame instead (it fits MakeHuman's default body, not the reference)` });
    // MakeHuman's own frame, exactly: decimetres, Y up, Z forward, the origin lifted (human.json base.liftM)
    P = P.map((p) => [p[0] * 0.1, p[1] * 0.1 + ctx.makehumanLift, p[2] * 0.1]);
    Object.assign(frame, { unit: 0.1, unitName: 'dm', chosen: 'MakeHuman\'s frame (.mhclo)', makehuman: true });
  } else if (category !== 'footwear') {
    // up: the frame whose garment sits best on the reference's regions, Y up unless another is clearly better
    const want = category ? alignVertices(ctx, category) : Array.from({ length: ctx.ref.pos.length / 3 }, (_, i) => i);
    // a garment's size against its regions': the middle of its three extents (a top's or a hat's depth or height, which
    // a turn doesn't change much); a pair of glasses is narrower than the head is deep, so its widest against the
    // head's width
    const extent = category === 'eyewear' ? (b: { lo: V3; hi: V3 }) => Math.max(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]) : middleExtent;
    const rb = bbox(ctx.ref.pos, want);
    const target = category === 'eyewear' ? rb.hi[0] - rb.lo[0] : middleExtent(rb);
    const unitFor = (Q: V3[]) => {
      if (opts.unit) return [opts.unit, 'given'] as [number, string];
      const flat = new Float32Array(Q.length * 3); Q.forEach((p, i) => flat.set(p, 3 * i));
      const ext = extent(bbox(flat));
      return UNITS.reduce((a, u) => (Math.abs(Math.log((ext * u[0]) / target)) < Math.abs(Math.log((ext * a[0]) / target)) ? u : a));
    };
    const [k, name] = unitFor(P);
    const flat = new Float32Array(P.length * 3); P.forEach((p, i) => flat.set(p, 3 * i));
    const ratio = (extent(bbox(flat)) * k) / target;
    if (Math.abs(Math.log(ratio)) > Math.log(1.8)) {
      // no unit fits: the scale that would match the regions, as a suggestion (it is the artist's to confirm)
      const fit = k / ratio, digits = Math.max(0, 1 - Math.floor(Math.log10(fit)));
      issues.push({ level: 'error', message: `the garment is ${ratio.toFixed(2)}× its regions on the reference in ${name}, and no unit fits: give --unit (metres a file unit; about ${fit.toFixed(digits)} matches its regions)` });
    }
    if (model.declaredUnit === 1 && k !== 1) issues.push({ level: 'warn', message: `the glTF is in ${name}, not metres as glTF says: scaled by ${k}` });
    frame.unit = k; frame.unitName = name;
    P = P.map((p) => [p[0] * k, p[1] * k, p[2] * k]);
    if (opts.up) {
      // the artist's frame, as given (--up, --yaw): no search
      if (!UPS[opts.up]) throw new Error(`--up ${opts.up}: one of ${Object.keys(UPS).join(', ')}`);
      const yd = opts.yawDeg ?? 0;
      P = P.map((p) => yaw(UPS[opts.up!](p), yd));
      frame.up = opts.up; frame.yawDeg = yd; frame.chosen = `${opts.up} up, turned ${yd}° (as given)`;
    } else if (category && category !== 'eyewear') {
      const ids = want;
      const grid = new Grid(ctx.ref.pos, ids, 0.03);
      const box = bbox(ctx.ref.pos, ids), centre: V3 = [(box.lo[0] + box.hi[0]) / 2, (box.lo[1] + box.hi[1]) / 2, (box.lo[2] + box.hi[2]) / 2];
      const step = Math.max(1, Math.floor(P.length / 1500));
      const score = (f: (p: V3) => V3) => {
        const Q = P.map(f), flatQ = new Float32Array(Q.length * 3); Q.forEach((p, i) => flatQ.set(p, 3 * i));
        const b = bbox(flatQ), c: V3 = [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2];
        const d: number[] = [];
        for (let i = 0; i < Q.length; i += step) d.push(grid.nearest(sub(Q[i], sub(c, centre)), 4).d);
        return median(d);
      };
      // a top or a bottom is wider than deep, as the body is (its sleeves or legs to the sides): a frame that turns it
      // deeper than wide is no candidate (a pair of shorts scores about as well turned 90° by its distance alone)
      const sided = category.startsWith('top.') || category.startsWith('bottom.');
      const wide = (f: (p: V3) => V3) => {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let i = 0; i < P.length; i += step) { const q = f(P[i]); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); }
        return x1 - x0 >= 0.9 * (z1 - z0);
      };
      const tried: { up: string; yawDeg: number; s: number; wide: boolean }[] = [];
      for (const up of Object.keys(UPS)) for (const yd of [0, 90, 180, 270]) { const f = (p: V3) => yaw(UPS[up](p), yd); tried.push({ up, yawDeg: yd, s: score(f), wide: !sided || wide(f) }); }
      const asIs = tried[0];
      const pool = tried.some((t) => t.wide) ? tried.filter((t) => t.wide) : tried;
      const best = pool.reduce((a, b) => (b.s < a.s ? b : a));
      // the file's own frame kept unless it sits clearly off (FRAME_OFF) and another clearly better; a hat's crown covers
      // the scalp turned on its side nearly as well, so a hat wants twice as good
      const better = category === 'headwear.hat' ? 0.5 : 0.7;
      if ((!asIs.wide && best.wide) || (asIs.s > FRAME_OFF && best.s < better * asIs.s)) {
        frame.up = best.up; frame.yawDeg = best.yawDeg; frame.chosen = `${best.up} up, turned ${best.yawDeg}° (${!asIs.wide ? 'deeper than wide as the file is; ' : ''}it sat ${(asIs.s * 1000).toFixed(0)} mm off its regions as the file is, ${(best.s * 1000).toFixed(0)} mm so)`;
        P = P.map((p) => yaw(UPS[best.up](p), best.yawDeg));
        if (model.format !== 'obj') issues.push({ level: 'warn', message: `the file's frame isn't glTF's (Y up, Z forward): ${frame.chosen}` });
      }
    } else if (category === 'eyewear') {
      // a pair's front (its rims and lenses) holds most of its surface, its temples run back from it: a pair whose
      // surface lies mostly at its back faces −z, and is turned about Y (the sunglasses pack's, its temples out in front
      // of the face)
      let az = 0, a = 0, z0 = Infinity, z1 = -Infinity;
      for (const p of P) { z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
      for (let t = 0; t < model.tri.length; t += 3) {
        const p = P[model.tri[t]], q = P[model.tri[t + 1]], r = P[model.tri[t + 2]];
        const s = len(cross(sub(q, p), sub(r, p))) / 2;
        az += (s * (p[2] + q[2] + r[2])) / 3; a += s;
      }
      if (a > 0 && az / a < (z0 + z1) / 2) {
        P = P.map((p) => yaw(p, 180));
        frame.yawDeg = 180; frame.chosen = `turned 180° (its surface lay mostly behind its middle: the front faced −z)`;
        if (model.format !== 'obj') issues.push({ level: 'warn', message: `the file's frame isn't glTF's (Y up, Z forward): ${frame.chosen}` });
      }
    }
  }
  const flatP = new Float32Array(P.length * 3); P.forEach((p, i) => flatP.set(p, 3 * i));
  const w = weld(flatP, model.tri);
  const nt = w.tri.length / 3;
  const uv = model.uv ? new Float32Array(6 * nt) : null;
  const mat = new Uint16Array(nt);
  for (let t = 0; t < nt; t++) {
    const s = w.src[t];
    if (uv && model.uv) uv.set(model.uv.subarray(6 * s, 6 * s + 6), 6 * t);
    mat[t] = model.mat[s];
  }
  if (!nt) issues.push({ level: 'error', message: `the model has no triangles to wear (${n0} vertices, ${model.tri.length / 3} triangles before the weld)` });
  const es = edgeStats(w.tri), pc = pieces(w.pos.length / 3, w.tri);
  const budget = category && CATEGORIES.includes(category) ? categorySpec(category).budget : Infinity;
  if (!model.uv) issues.push({ level: 'warn', message: 'the file has no UVs: its materials are plain colours' });
  if (model.materials.length > 8) issues.push({ level: 'warn', message: `${model.materials.length} materials: each is a draw at the editor level` });
  if (es.nonManifold) issues.push({ level: 'warn', message: `${es.nonManifold} edges on three or more triangles: those vertices are kept by the level cuts` });
  if (!opts.licence) issues.push({ level: 'error', message: 'no licence: every garment names its licence (I8)' });
  const cloth: Cloth = { pos: w.pos, tri: w.tri, uv, mat, group: new Uint8Array(w.pos.length / 3), materials: model.materials, textures: model.textures };
  const report: Report = {
    file: { format: model.format, vertices: n0, triangles: model.tri.length / 3, materials: model.materials.length, uvs: !!model.uv, warnings: model.warnings },
    frame,
    cloth: { vertices: w.pos.length / 3, triangles: nt, welded: n0 - w.pos.length / 3, degenerate: w.degenerate, duplicate: w.duplicate, ...es, pieces: pc.count },
    budget: { triangles: nt, budget, over: nt > budget },
    issues, ms: { prepare: now() - t0 },
  };
  return { cloth, report };
}

// ---------------------------------------------------------------- H3: the category, when not given

/** the categories by the share of the garment nearest their regions, the best first */
export function suggestCategory(cloth: Cloth, ctx: ImportContext): { category: Category; share: number }[] {
  const all = Array.from({ length: ctx.ref.pos.length / 3 }, (_, i) => i);
  const grid = new Grid(ctx.ref.pos, all, 0.03);
  const n = cloth.pos.length / 3, step = Math.max(1, Math.floor(n / 2000));
  const regionCount = new Map<string, number>();
  let total = 0;
  for (let v = 0; v < n; v += step) {
    const q = grid.nearest(getv(cloth.pos, v), 6);
    if (q.v < 0) continue;
    const r = ctx.regions[ctx.ref.region[q.v]];
    regionCount.set(r, (regionCount.get(r) ?? 0) + 1);
    total++;
  }
  const share = (names: string[]) => names.reduce((s, r) => s + (regionCount.get(r) ?? 0), 0) / Math.max(1, total);
  const out = CATEGORIES.map((c) => {
    const spec = categorySpec(c);
    // the share on its own regions, less what lies on regions it doesn't reach (a tee's on the forearms is a sleeve too long)
    const own = share([...new Set([...spec.binds, ...spec.hide.regions])]);
    return { category: c, share: own };
  });
  // eyewear binds to nothing (a landmark fit): it lies on the face and scalp as a hat does, so told apart by its shape,
  // small and flat (a pair of glasses is about 14 cm across and 5 cm tall; a hat is taller and wider)
  const cb = bbox(cloth.pos), wide = cb.hi[0] - cb.lo[0], tall = cb.hi[1] - cb.lo[1];
  const glasses = wide < 0.2 && tall < 0.08;
  for (const o of out) {
    if (o.category === 'eyewear') o.share = share(['face', 'scalp']) + (glasses ? 0.1 : -0.1);
    if (o.category === 'headwear.hat' && glasses) o.share -= 0.1;
  }
  // tie-breaks the regions can't make alone: sleeves past the elbow, legs past the knee
  const fore = share(['forearm.L', 'forearm.R']), upper = share(['upperArm.L', 'upperArm.R']), shin = share(['shin.L', 'shin.R']);
  for (const o of out) {
    if (o.category === 'top.longSleeve') o.share += fore > 0.04 ? 0.05 : -0.05;
    if (o.category === 'top.shortSleeve') o.share += fore <= 0.04 && upper > 0.04 ? 0.05 : -0.05;
    if (o.category === 'top.sleeveless') o.share += upper <= 0.04 ? 0.05 : -0.05;
    if (o.category === 'bottom.trousers') o.share += shin > 0.05 ? 0.05 : -0.05;
    if (o.category === 'bottom.shorts') o.share += shin <= 0.05 ? 0.05 : -0.05;
  }
  return out.sort((a, b) => b.share - a.share);
}

// ---------------------------------------------------------------- H2: align

/** the cloth's boundary loops (ordered vertex lists) */
export function boundaryLoops(tri: ArrayLike<number>): number[][] {
  const count = new Map<string, number>();
  for (let t = 0; t < tri.length; t += 3) for (let c = 0; c < 3; c++) { const a = tri[t + c], b = tri[t + ((c + 1) % 3)], k = a < b ? `${a},${b}` : `${b},${a}`; count.set(k, (count.get(k) ?? 0) + 1); }
  const next = new Map<number, number>();
  for (let t = 0; t < tri.length; t += 3) for (let c = 0; c < 3; c++) { const a = tri[t + c], b = tri[t + ((c + 1) % 3)], k = a < b ? `${a},${b}` : `${b},${a}`; if (count.get(k) === 1 && !next.has(a)) next.set(a, b); }
  const seen = new Set<number>(), loops: number[][] = [];
  for (const s of [...next.keys()].sort((a, b) => a - b)) {
    if (seen.has(s)) continue;
    const loop: number[] = [];
    let v: number | undefined = s;
    while (v !== undefined && !seen.has(v)) { seen.add(v); loop.push(v); v = next.get(v); }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** a closed shell's rims (a garment given its thickness, its inner and outer surfaces joined at each opening): each
 *  piece (the faces joined across manifold edges) split into regions across its sharp folds (the faces either side
 *  more than RIM_FOLDS[0] apart), and the open edges of the larger regions, its outer and inner surfaces. Each opening
 *  gives two loops, the rim's outer and inner edges; the landmarks pick one. A piece that gives none at the first fold
 *  is split again at the next (the fixture shoes' right collar had one edge of its rim folded 67°, its surfaces joined
 *  there and both collars named on the left shoe) */
const RIM_FOLDS = [70, 65, 60, 55, 50].map((d) => Math.cos((d * Math.PI) / 180));
/** the fewest vertices a loop has to be an opening (a cuff of the coarsest garment has more) */
const MIN_LOOP = 8;
export function rimLoops(pos: Float32Array, tri: Uint32Array, minShare = 0.1): number[][] {
  const nt = tri.length / 3, n = pos.length / 3;
  const fn = new Float32Array(3 * nt);
  for (let t = 0; t < nt; t++) {
    const a = getv(pos, tri[3 * t]), b = getv(pos, tri[3 * t + 1]), c = getv(pos, tri[3 * t + 2]);
    const e = sub(b, a), f = sub(c, a), x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(x[0], x[1], x[2]) || 1;
    fn[3 * t] = x[0] / l; fn[3 * t + 1] = x[1] / l; fn[3 * t + 2] = x[2] / l;
  }
  const edges = new Map<number, number[]>();
  for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) {
    const a = tri[3 * t + c], b = tri[3 * t + ((c + 1) % 3)], k = Math.min(a, b) * n + Math.max(a, b);
    let e = edges.get(k);
    if (!e) edges.set(k, (e = []));
    e.push(t);
  }
  const pairs = [...edges.values()].filter((ts) => ts.length === 2);
  const fold = (p: number, q: number) => fn[3 * p] * fn[3 * q] + fn[3 * p + 1] * fn[3 * q + 1] + fn[3 * p + 2] * fn[3 * q + 2];
  /** the faces joined across the edges `join` keeps, each face's root */
  const groups = (join: (p: number, q: number) => boolean) => {
    const up = new Int32Array(nt).map((_, i) => i);
    const find = (x: number) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
    for (const [p, q] of pairs) {
      if (!join(p, q)) continue;
      const a = find(p), b = find(q);
      if (a !== b) up[Math.max(a, b)] = Math.min(a, b);
    }
    return Int32Array.from({ length: nt }, (_, t) => find(t));
  };
  const piece = groups(() => true);
  const loops: number[][] = [];
  const pending = new Set(piece);
  for (const cut of RIM_FOLDS) {
    if (!pending.size) break;
    // the regions: faces of one piece still pending joined across the edges that don't fold
    const region = groups((p, q) => pending.has(piece[p]) && fold(p, q) > cut);
    const members = new Map<number, number[]>();
    for (let t = 0; t < nt; t++) {
      if (!pending.has(piece[t])) continue;
      let m = members.get(region[t]);
      if (!m) members.set(region[t], (m = []));
      m.push(t);
    }
    const found = new Set<number>();
    for (const ts of members.values()) {
      if (ts.length < minShare * nt) continue;
      const sub3: number[] = [];
      for (const t of ts) sub3.push(tri[3 * t], tri[3 * t + 1], tri[3 * t + 2]);
      for (const l of boundaryLoops(sub3)) if (l.length >= MIN_LOOP) { loops.push(l); found.add(piece[ts[0]]); }
    }
    for (const p of found) pending.delete(p);
  }
  return loops;
}

/** a level's openings found on the level itself (types.ts openingsAt reads them): its own loops (open edges, else a
 *  closed shell's rims), each of the editor level's openings the loop nearest it (one opening a loop, nearest first)
 *  where that is within LEVEL_LOOP_NEAR of the opening's size, else the level's vertices nearest the opening's, in the
 *  opening's order. A coarser level's cut keeps few of the editor's rim vertices (a close level's trouser waist kept 8
 *  of 40 where they were; a middle level's none), so its loops are found again, not carried. In the level's render
 *  vertices (a cloth vertex's first copy); an opening with fewer than 3 vertices there is left out. `editor` the editor
 *  level's rest positions (render vertices), `openings` the manifest's */
const LEVEL_LOOP_NEAR = 0.6;
export function levelOpenings(editor: Float32Array, openings: GarmentManifest['openings'], lod: GarmentLod, how?: (name: string, by: 'loop' | 'nearest' | 'none') => void): GarmentManifest['openings'] {
  const c = clothOf(lod), P = c.pos, n = P.length / 3;
  let loops = boundaryLoops(c.tri).filter((l) => l.length >= 3);
  if (!loops.length) loops = rimLoops(P, c.tri);
  const pts = openings.map((o) => o.loopVertexIds.map((r) => [editor[3 * r], editor[3 * r + 1], editor[3 * r + 2]] as V3));
  const d = (v: number, p: V3) => Math.hypot(P[3 * v] - p[0], P[3 * v + 1] - p[1], P[3 * v + 2] - p[2]);
  // (each pair's cost: the opening's points to the loop's nearest, and the loop's vertices to the opening's nearest, as
  // means: a small loop by one side of the opening, an eyelet by a hat's rim, is far from the rest of it)
  const cost = pts.map((ps) => loops.map((L) => {
    let a = 0, b = 0;
    for (const p of ps) { let m = Infinity; for (const v of L) m = Math.min(m, d(v, p)); a += m; }
    for (const v of L) { let m = Infinity; for (const p of ps) m = Math.min(m, d(v, p)); b += m; }
    return a / ps.length + b / L.length;
  }));
  const size = pts.map((ps) => {
    const m = [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k], 0) / ps.length);
    return ps.reduce((s, p) => s + Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]), 0) / ps.length;
  });
  const got: (number[] | null)[] = openings.map(() => null), used = new Set<number>();
  for (;;) {
    let bo = -1, bl = -1, bc = Infinity;
    cost.forEach((row, o) => { if (!got[o]) row.forEach((x, l) => { if (!used.has(l) && x < bc) { bc = x; bo = o; bl = l; } }); });
    if (bo < 0 || bc > LEVEL_LOOP_NEAR * size[bo]) break;
    got[bo] = loops[bl]; used.add(bl);
  }
  return openings.flatMap((o, k) => {
    let loop = got[k];
    if (!loop) {
      const seen = new Set<number>();
      loop = [];
      for (const p of pts[k]) {
        let best = -1, bd = Infinity;
        for (let v = 0; v < n; v++) { const x = d(v, p); if (x < bd) { bd = x; best = v; } }
        if (best >= 0 && !seen.has(best)) { seen.add(best); loop.push(best); }
      }
    }
    how?.(o.name, loop.length < 3 ? 'none' : got[k] ? 'loop' : 'nearest');
    return loop.length >= 3 ? [{ name: o.name, loopVertexIds: loop.map((v) => c.first[v]), landmark: o.landmark }] : [];
  });
}

/** the street pose of a garment's limbs (the arms for a top, the legs for a bottom) where its cloth is: each turned out
 *  from the street rest's (arms down at the sides, legs together), swung forward or back, and bent at the elbow or the
 *  knee (`bend`: a long sleeve or a trouser leg holds the lower limb; a short one doesn't); every 5° out, then the swing
 *  and the bend at the best, then each 1–2° either side. Scored over the cloth `picked` keeps (out past the shoulders,
 *  below the crotch) by its distance off the limbs and four times its depth where a limb passes through it (an arm held
 *  against the torso is near the cloth beside the torso too, but goes through its own sleeve). Null unless it seats the
 *  cloth clearly better (by 15 %) than the reference's own limbs; else the cloth taken back by unposeArms */
const GIRTH_MAX = 1.35, GIRTH_BINS = 24;
/** a hat's scale is searched over [HAT_MIN, HAT_MAX]; its wall must wrap HAT_WRAP of the bins round the head there */
const HAT_MIN = 0.35, HAT_MAX = 2.5, HAT_WRAP = 0.5;
/** the depth's scale over the width's a hat may take (hatSize: the wall's search over [0.8, 1.4], an opening's this) */
const HAT_ASPECT = [0.7, 1.6] as const;
/** a hat's opening goes over a head: its loop at least this round (m; an infant's head is 0.40 round) */
const HAT_OPENING = 0.3;
/** a hat's crown deepened at most this much to bring its opening to the hat line (hatSize) */
const HAT_DEEPEN = 1.6;
/** the band over the hat line an opening is sized over (hatSize, m) */
const HAT_BAND = 0.05;
/** an opening's ease over the head's width and depth and the clearance each side (hatSize, m): one size over every
 *  head the fit puts it on (at none, the Bucket Hat's crown strained past 0.5 over 1.09 % of it on the elderly woman's) */
const HAT_EASE = 0.01;
/** eyewear's front past the head's sides at the temples (m) */
const EYEWEAR_SIDE = 0.006;

/** the hat line's height on the reference: over the brow and the ears */
function hatLine(L: ImportContext['ref']['landmarks']): number {
  return Math.max((L['eye.L'][1] + L['eye.R'][1]) / 2 + 0.035, Math.max(L['earTop.L'][1], L['earTop.R'][1]) + 0.01);
}

/** a hat's scale that puts its inner wall at the hat line the head's girth plus eps out, worn: each scale tried about
 *  the hat's top and the hat rested on the head (`rest`, the support's move), then its wall there measured, the
 *  head's farthest skin and the hat's nearest cloth in each of GIRTH_BINS directions round the head's middle (a brim
 *  lies outside its wall); null where the hat doesn't wrap the head there at any scale (a fascinator's, a visor's).
 *  Across (x) and front to back (z) apart (`aspect`, z's scale over x's): a hat's opening is its maker's head's shape,
 *  and one scale for both left the Bucket Hat's, wider than deep, resting on the top of a head deeper than wide, its
 *  opening over the scalp (Clay's hero pack sizes its hat's width and depth to his head apart, dress.py hat) */
function hatSize(P: Float32Array, T: Uint32Array, ctx: ImportContext, eps: number, rest: (Q: Float32Array) => number | null): { scale: number; aspect: number; pos: Float32Array; dy: number; by?: 'opening'; deepen?: number; across?: [number, number] } | null {
  const L = ctx.ref.landmarks, B = ctx.ref.pos, yh = hatLine(L), crown = L.crown;
  const near = (x: number, z: number) => Math.hypot(x - crown[0], z - crown[2]) < 0.16;
  let cx = 0, cz = 0, nb = 0;
  for (let v = 0; v < B.length / 3; v++) if (Math.abs(B[3 * v + 1] - yh) < 0.006 && near(B[3 * v], B[3 * v + 2])) { cx += B[3 * v]; cz += B[3 * v + 2]; nb++; }
  if (nb < 12) return null;
  cx /= nb; cz /= nb;
  const bin = (x: number, z: number) => Math.min(GIRTH_BINS - 1, Math.floor(((Math.atan2(z - cz, x - cx) + Math.PI) / (2 * Math.PI)) * GIRTH_BINS));
  const head = new Float64Array(GIRTH_BINS);
  for (let v = 0; v < B.length / 3; v++) { const x = B[3 * v], y = B[3 * v + 1], z = B[3 * v + 2]; if (Math.abs(y - yh) < 0.006 && near(x, z)) { const k = bin(x, z); head[k] = Math.max(head[k], Math.hypot(x - cx, z - cz)); } }
  let top = -Infinity;
  for (let v = 1; v < P.length; v += 3) top = Math.max(top, P[v]);
  // the hat's wall at the hat line: the triangles cut there (a low-poly hat has few vertices near any height), its
  // nearest cloth per bin, a mean over the bins the head and the hat both have
  const wall = (Q: Float32Array) => {
    const r = new Float64Array(GIRTH_BINS).fill(Infinity);
    const put = (x: number, z: number) => { const k = bin(x, z), d = Math.hypot(x - cx, z - cz); if (d < r[k]) r[k] = d; };
    for (let t = 0; t < T.length; t += 3) {
      const cut: number[] = [];
      for (let e = 0; e < 3; e++) {
        const a = T[t + e], b = T[t + ((e + 1) % 3)], ya = Q[3 * a + 1], yb = Q[3 * b + 1];
        if ((ya - yh) * (yb - yh) > 0 || ya === yb) continue;
        const f = (yh - ya) / (yb - ya);
        cut.push(Q[3 * a] + f * (Q[3 * b] - Q[3 * a]), Q[3 * a + 2] + f * (Q[3 * b + 2] - Q[3 * a + 2]));
      }
      if (cut.length < 4) continue;
      // along the cut, a few points (a long one crosses bins)
      for (let i = 0; i <= 4; i++) put(cut[0] + (i / 4) * (cut[2] - cut[0]), cut[1] + (i / 4) * (cut[3] - cut[1]));
    }
    // (the sides' bins and the front's and back's apart: a bin's direction nearer x or nearer z)
    let s = 0, h = 0, n = 0;
    const side = [0, 0, 0], ends = [0, 0, 0];
    for (let k = 0; k < GIRTH_BINS; k++) if (r[k] < Infinity && head[k] > 0) {
      s += r[k]; h += head[k]; n++;
      const a = -Math.PI + ((k + 0.5) / GIRTH_BINS) * 2 * Math.PI, g = Math.abs(Math.cos(a)) >= Math.abs(Math.sin(a)) ? side : ends;
      g[0] += r[k]; g[1] += head[k]; g[2]++;
    }
    if (n < HAT_WRAP * GIRTH_BINS) return null;
    const err = (g: number[]) => (g[2] ? Math.abs(g[0] / g[2] - (g[1] / g[2] + eps)) : 0);
    return { hat: s / n, head: h / n, err: Math.abs(s / n - (h / n + eps)), split: side[2] && ends[2] ? (err(side) + err(ends)) / 2 : Math.abs(s / n - (h / n + eps)) };
  };
  const worn = (s: number, a = 1) => {
    const Q = new Float32Array(P.length);
    for (let v = 0; v < P.length; v += 3) { Q[v] = cx + s * (P[v] - cx); Q[v + 1] = top + s * (P[v + 1] - top); Q[v + 2] = cz + s * a * (P[v + 2] - cz); }
    const dy = rest(Q) ?? 0;
    for (let v = 1; v < Q.length; v += 3) Q[v] += dy;
    const w = wall(Q);
    return { scale: s, aspect: a, pos: Q, dy, err: w ? w.err : Infinity, split: w ? w.split : Infinity };
  };
  // the scale for the girth (as one), then the aspect and the scale together for the sides and the ends apart
  let best = worn(1);
  for (let s = HAT_MIN; s <= HAT_MAX + 1e-9; s += 0.05) { const c = worn(s); if (c.err < best.err) best = c; }
  for (let s = best.scale - 0.04; s <= best.scale + 0.04 + 1e-9; s += 0.01) { const c = worn(s); if (c.err < best.err) best = c; }
  if (best.err < 0.01) {
    let fit = best;
    for (let a = 0.8; a <= 1.4 + 1e-9; a += 0.05) for (let s = best.scale - 0.1; s <= best.scale + 0.1 + 1e-9; s += 0.02) { const c = worn(s, a); if (c.split < fit.split) fit = c; }
    for (let a = fit.aspect - 0.04; a <= fit.aspect + 0.04 + 1e-9; a += 0.01) for (let s = fit.scale - 0.02; s <= fit.scale + 0.02 + 1e-9; s += 0.01) { const c = worn(s, a); if (c.split < fit.split) fit = c; }
    return fit.split < best.split - 0.001 ? fit : best;
  }
  // its wall never wraps the head at the hat line (the Bucket Hat's crown is shallower than the head over it: worn at
  // any scale, the hat line cuts its brim): its opening instead, as Clay's hero pack puts the same hat on his head
  // (dress.py hat: as wide and as deep as his head where its brim begins), its largest loop as wide and as deep as the
  // head at the hat line and the clearance each side, then rested on the crown. A hat with no such loop (a closed shell,
  // a fascinator) is left as it is
  const loops = boundaryLoops(T).filter((l) => l.length >= MIN_LOOP);
  const round = loops.map((l) => l.reduce((m, v, i) => { const w = l[(i + 1) % l.length]; return m + Math.hypot(P[3 * v] - P[3 * w], P[3 * v + 1] - P[3 * w + 1], P[3 * v + 2] - P[3 * w + 2]); }, 0));
  const k = round.indexOf(Math.max(0, ...round));
  if (k < 0) return null;
  let lx0 = Infinity, lx1 = -Infinity, lz0 = Infinity, lz1 = -Infinity, ly0 = Infinity, ly1 = -Infinity;
  for (const v of loops[k]) { lx0 = Math.min(lx0, P[3 * v]); lx1 = Math.max(lx1, P[3 * v]); ly0 = Math.min(ly0, P[3 * v + 1]); ly1 = Math.max(ly1, P[3 * v + 1]); lz0 = Math.min(lz0, P[3 * v + 2]); lz1 = Math.max(lz1, P[3 * v + 2]); }
  // (a head's opening: round enough to go over one, and lying more flat than standing)
  if (round[k] < HAT_OPENING || ly1 - ly0 > 0.5 * Math.min(lx1 - lx0, lz1 - lz0)) return null;
  let hx0 = Infinity, hx1 = -Infinity, hz0 = Infinity, hz1 = -Infinity;
  // (the head's largest over the band the opening goes down over: a head is deepest 3 cm over the hat line, the brow
  // to the back of the skull, and an opening sized at the line alone jammed there)
  for (let v = 0; v < B.length / 3; v++) { const x = B[3 * v], y = B[3 * v + 1], z = B[3 * v + 2]; if (y > yh - 0.006 && y < yh + HAT_BAND && near(x, z)) { hx0 = Math.min(hx0, x); hx1 = Math.max(hx1, x); hz0 = Math.min(hz0, z); hz1 = Math.max(hz1, z); } }
  const kx = (hx1 - hx0 + 2 * eps + HAT_EASE) / (lx1 - lx0), kz = (hz1 - hz0 + 2 * eps + HAT_EASE) / (lz1 - lz0);
  const s = Math.min(HAT_MAX, Math.max(HAT_MIN, kx)), a = Math.min(HAT_ASPECT[1], Math.max(HAT_ASPECT[0], kz / kx));
  // (scaled about the opening's middle and put over the head's, as dress.py does: the ICP had centred the hat and its
  // cord, the Bucket Hat's opening 4 cm behind the head's middle and its front on the brow)
  const ox = (lx0 + lx1) / 2, oz = (lz0 + lz1) / 2, mx = (hx0 + hx1) / 2, mz = (hz0 + hz1) / 2;
  const Q = new Float32Array(P.length);
  for (let v = 0; v < P.length; v += 3) { Q[v] = mx + s * (P[v] - ox); Q[v + 1] = top + s * (P[v + 1] - top); Q[v + 2] = mz + s * a * (P[v + 2] - oz); }
  // the crown deepened until the opening, rested on the crown, is at the hat line (one size: a hat is worn down to
  // it, and the Bucket Hat's crown, 6 cm deep, sat it on the top of a head like a child's hat): what is over the
  // opening stretched down from the top, the brim and all under the opening moved down with it as they are
  let yo = 0;
  for (const v of loops[k]) yo += Q[3 * v + 1] / loops[k].length;
  const deep = (d: number) => {
    const R = Q.slice();
    for (let v = 1; v < R.length; v += 3) R[v] = R[v] >= yo ? top - d * (top - R[v]) : R[v] - (d - 1) * (top - yo);
    const dy = rest(R) ?? 0;
    for (let v = 1; v < R.length; v += 3) R[v] += dy;
    let y = 0;
    for (const v of loops[k]) y += R[3 * v + 1] / loops[k].length;
    return { d, R, dy, off: Math.abs(y - yh) };
  };
  let got = deep(1);
  for (let d = 1.05; d <= HAT_DEEPEN + 1e-9; d += 0.05) { const c = deep(d); if (c.off < got.off) got = c; }
  return { scale: s, aspect: a, pos: got.R, dy: got.dy, by: 'opening', deepen: got.d, across: [mx - ox, mz - oz] };
}

/** the move up (+) or down that rests a hat's (a top's) support, the cloth over the body's upward-facing skin above
 *  `floor`, eps off it; null without support */
function restOn(P: Float32Array, ctx: ImportContext, N: Float32Array, grid: Grid, floor: number, eps: number, every: number): number | null {
  const gaps: number[] = [];
  for (let v = 0; v < P.length / 3; v += every) {
    const p = getv(P, v);
    if (p[1] < floor) continue;
    const q = grid.nearest(p, 6);
    if (q.v < 0) continue;
    const ny = N[3 * q.v + 1];
    if (ny < 0.6) continue;
    gaps.push(((p[0] - ctx.ref.pos[3 * q.v]) * N[3 * q.v] + (p[1] - ctx.ref.pos[3 * q.v + 1]) * ny + (p[2] - ctx.ref.pos[3 * q.v + 2]) * N[3 * q.v + 2]) / ny);
  }
  if (gaps.length < 8) return null;
  gaps.sort((a, b) => a - b);
  return Math.max(-0.08, Math.min(0.08, eps - gaps[Math.floor(gaps.length * 0.03)]));
}

/** the middle of the body's band, its box's as the garment's is (the mean of its vertices was 18 mm behind the box's
 *  middle on the infant's round belly: the shirt made on it, put on that middle, read as inside the belly, too small) */
function girthCentre(B: ArrayLike<number>, ids: number[], inBand: (x: number, y: number) => boolean): [number, number] {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const v of ids) if (inBand(B[3 * v], B[3 * v + 1])) { x0 = Math.min(x0, B[3 * v]); x1 = Math.max(x1, B[3 * v]); z0 = Math.min(z0, B[3 * v + 2]); z1 = Math.max(z1, B[3 * v + 2]); }
  return x1 >= x0 ? [(x0 + x1) / 2, (z0 + z1) / 2] : [0, 0];
}

/** how much wider about the body's middle the garment must be for the body's band to clear it by eps: the body's
 *  farthest skin and the garment's farthest cloth in each of GIRTH_BINS directions round the middle, three bins in four
 *  cleared (a pocket on the side, a bin the cloth misses, don't decide it); 1 when the body isn't through it in most
 *  directions */
function girth(P: Float32Array, B: ArrayLike<number>, ids: number[], inBand: (x: number, y: number) => boolean, eps: number): { scale: number; centre: [number, number] } {
  const [cx, cz] = girthCentre(B, ids, inBand);
  // (the garment's band about its own middle, put on the body's: a garment off to one side, Phase H's tee turned 20°
  // and moved 7 cm, read as narrow on the side it had moved from and was widened 24 %)
  let gx0 = Infinity, gx1 = -Infinity, gz0 = Infinity, gz1 = -Infinity;
  for (let v = 0; v < P.length; v += 3) if (inBand(P[v], P[v + 1])) { gx0 = Math.min(gx0, P[v]); gx1 = Math.max(gx1, P[v]); gz0 = Math.min(gz0, P[v + 2]); gz1 = Math.max(gz1, P[v + 2]); }
  if (!(gx1 > gx0)) return { scale: 1, centre: [cx, cz] };
  const gx = (gx0 + gx1) / 2, gz = (gz0 + gz1) / 2, ox = cx - gx, oz = cz - gz;
  const rb = new Float64Array(GIRTH_BINS), rg = new Float64Array(GIRTH_BINS);
  const bin = (x: number, z: number) => Math.min(GIRTH_BINS - 1, Math.floor(((Math.atan2(z - cz, x - cx) + Math.PI) / (2 * Math.PI)) * GIRTH_BINS));
  for (const v of ids) { const x = B[3 * v], y = B[3 * v + 1], z = B[3 * v + 2]; if (inBand(x, y)) { const k = bin(x, z); rb[k] = Math.max(rb[k], Math.hypot(x - cx, z - cz)); } }
  for (let v = 0; v < P.length; v += 3) { const x = P[v] + ox, y = P[v + 1], z = P[v + 2] + oz; if (inBand(P[v], y)) { const k = bin(x, z); rg[k] = Math.max(rg[k], Math.hypot(x - cx, z - cz)); } }
  const need: number[] = [], through: number[] = [];
  for (let k = 0; k < GIRTH_BINS; k++) if (rb[k] > 0 && rg[k] > 0.02) { need.push((rb[k] + eps) / rg[k]); through.push(rb[k] / rg[k]); }
  if (need.length < GIRTH_BINS / 2) return { scale: 1, centre: [gx, gz] };
  // only a garment the body is through in most directions (one made on this body, its clearance a few millimetres
  // here and there, is left as it was)
  through.sort((a, b) => a - b);
  if (through[through.length >> 1] <= 1) return { scale: 1, centre: [gx, gz] };
  need.sort((a, b) => a - b);
  return { scale: Math.max(1, Math.min(GIRTH_MAX, need[Math.floor(need.length * 0.75)])), centre: [gx, gz] };
}

function seatLimbs(cloth: Cloth, ctx: ImportContext, limb: 'arms' | 'legs', picked: (p: V3) => boolean, bend: boolean) {
  const js = ctx.js, SIDE = [0, 0, 1], FWD = [-1, 0, 0];
  const [upper, lower, bones, re, outs] = limb === 'arms'
    ? ['upperArm', 'forearm', [5, 6, 7, 8, 9, 10], /^(upperArm|forearm|hand)/, [5, 95]]
    : ['thigh', 'shin', [11, 12, 13, 14, 15, 16], /^(thigh|shin|foot|toes)/, [0, 30]];
  const ns = cloth.pos.length / 3, samples: number[] = [];
  for (let v = 0; v < ns; v += Math.max(1, Math.floor(ns / 4000))) if (picked(getv(cloth.pos, v))) samples.push(v);
  if (samples.length < 20) return null;
  const ids: number[] = [];
  for (let v = 0; v < ctx.ref.pos.length / 3; v++) if (re.test(ctx.regions[ctx.ref.region[v]] ?? '')) ids.push(v);
  const SW = ctx.R.street_weights(), SFR = ctx.H.street_from_rest();
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const mapsOf = (mm: Float32Array) => Array.from({ length: STREET }, (_, b) => (bones.includes(b) ? compose(mm.subarray(12 * b, 12 * b + 12), SFR.subarray(12 * b, 12 * b + 12)) : I));
  // (a bone takes one turn in a pose: out and the swing made one, out then swung)
  const both = (a: number, f: number): [number[], number] => {
    const h1 = (a * Math.PI) / 360, h2 = (f * Math.PI) / 360;
    const q1 = [Math.cos(h1), SIDE[0] * Math.sin(h1), SIDE[1] * Math.sin(h1), SIDE[2] * Math.sin(h1)];
    const q2 = [Math.cos(h2), FWD[0] * Math.sin(h2), FWD[1] * Math.sin(h2), FWD[2] * Math.sin(h2)];
    const q = [
      q1[0] * q2[0] - q1[1] * q2[1] - q1[2] * q2[2] - q1[3] * q2[3],
      q1[0] * q2[1] + q1[1] * q2[0] + q1[2] * q2[3] - q1[3] * q2[2],
      q1[0] * q2[2] - q1[1] * q2[3] + q1[2] * q2[0] + q1[3] * q2[1],
      q1[0] * q2[3] + q1[1] * q2[2] - q1[2] * q2[1] + q1[3] * q2[0],
    ];
    const sn = Math.hypot(q[1], q[2], q[3]);
    return sn < 1e-9 ? [SIDE, 0] : [[q[1] / sn, q[2] / sn, q[3] / sn], (2 * Math.atan2(sn, q[0]) * 180) / Math.PI];
  };
  const score = (posed: Float32Array) => {
    const g = new Grid(posed, ids, 0.03);
    const N = vertexNormals(posed, ctx.ref.tri, posed.length / 3);
    let inside = 0;
    const dd = samples.map((v) => {
      const p = getv(cloth.pos, v), q = g.nearest(p, 4);
      if (q.v < 0) return q.d;
      const sd = (p[0] - posed[3 * q.v]) * N[3 * q.v] + (p[1] - posed[3 * q.v + 1]) * N[3 * q.v + 1] + (p[2] - posed[3 * q.v + 2]) * N[3 * q.v + 2];
      if (sd < 0) inside -= sd;
      return q.d;
    });
    return median(dd) + (4 * inside) / Math.max(1, dd.length);
  };
  const seat = (a: number, f = 0, e = 0) => {
    const [ax, deg] = both(a, f);
    // (a knee bends back: the shin's turn the other way)
    const eb = limb === 'arms' ? e : -e;
    const mm = js.wardrobe_street_pose(ctx.H, JSON.stringify([[`${upper}L`, ax, deg], [`${upper}R`, ax, deg], [`${lower}L`, FWD, eb], [`${lower}R`, FWD, eb]]));
    const maps = mapsOf(mm);
    const posed = skinned(ctx.ref.pos, SW, maps);
    return { a, f, e, maps, posed, s: score(posed) };
  };
  let best = seat(outs[0]);
  const tryAt = (a: number, f: number, e: number) => { if (a < outs[0] || a > outs[1]) return; const c = seat(a, f, e); if (c.s < best.s) best = c; };
  for (let a = outs[0] + 5; a <= outs[1]; a += 5) tryAt(a, 0, 0);
  for (let f = -30; f <= 30; f += 5) if (f) tryAt(best.a, f, 0);
  if (bend) for (let e = 5; e <= 45; e += 5) tryAt(best.a, best.f, e);
  for (let pass = 0; pass < 2; pass++) for (const k of [-2, -1, 1, 2]) { tryAt(best.a + k, best.f, best.e); tryAt(best.a, best.f + k, best.e); if (bend && best.e + k >= 0) tryAt(best.a, best.f, best.e + k); }
  const asIs = score(ctx.ref.pos);
  if (!(best.s < 0.85 * asIs)) return null;
  return { best, asIs, u: unposeArms(cloth, ctx, best.maps, best.posed, limb === 'arms') };
}

/** H2: the cloth checked against the reference's regions and, when allowed, moved there: footwear by its own alignment;
 *  eyewear onto the nose bridge; the rest by a trimmed ICP (a turn about Y and a move) onto the body pushed out by the
 *  garment's own clearance, then the reference's arms posed to the sleeves for a bind and the garment fitted back */
export function align(model: Model, cloth: Cloth, category: Category, opts: ImportOptions, ctx: ImportContext, report: Report): Cloth {
  const t0 = now();
  const js = ctx.js;
  if (category === 'footwear') {
    if (!ctx.alignShoes) throw new Error('footwear needs the shoe alignment (ctx.alignShoes)');
    // the shoes' own alignment from the file's vertices (it finds the unit, the up, the pair, the insole)
    // the file's own seams joined first (a glTF splits its vertices at every UV seam; the pair is told apart by its pieces)
    const w0 = weld(model.pos, model.tri);
    const a = ctx.alignShoes({ pos: w0.pos, tri: w0.tri }, ctx.ref);
    const nt = a.tri.length / 3;
    const uv = model.uv ? new Float32Array(6 * nt) : null, mat = new Uint16Array(nt);
    for (let t = 0; t < nt; t++) {
      const s = w0.src[a.srcTri[t]], order = a.swapped[t] ? [0, 2, 1] : [0, 1, 2];
      if (uv && model.uv) order.forEach((c, k) => { uv[6 * t + 2 * k] = model.uv![6 * s + 2 * c]; uv[6 * t + 2 * k + 1] = model.uv![6 * s + 2 * c + 1]; });
      mat[t] = model.mat[s];
    }
    const w = weld(a.pos, a.tri);
    const ntw = w.tri.length / 3, uvw = uv ? new Float32Array(6 * ntw) : null, matw = new Uint16Array(ntw);
    const side = new Int8Array(w.pos.length / 3), group = new Uint8Array(w.pos.length / 3);
    for (let v = 0; v < a.side.length; v++) if (w.map[v] >= 0) { side[w.map[v]] = a.side[v]; group[w.map[v]] = a.group[v]; }
    for (let t = 0; t < ntw; t++) { const s = w.src[t]; if (uvw && uv) uvw.set(uv.subarray(6 * s, 6 * s + 6), 6 * t); matw[t] = mat[s]; }
    const asMade = !!(a.report as { asMade?: boolean }).asMade;
    report.align = { needed: !asMade, applied: !asMade, overlapBefore: 0, overlapAfter: 1, medianBeforeMm: 0, medianAfterMm: 0, yawDeg: 0, moveMm: [0, 0, 0], armsDeg: 0, shoes: a.report,
      note: asMade ? `as the file is: made on the reference's feet (its box holds both feet; the placing would move it ${(a.report as { placedMedianMm?: number }).placedMedianMm} mm, the median); its pair, sides and soles found` : 'the shoes\' own alignment (footwear.mjs): the unit, up, the pair, broken at the ball onto the reference\'s feet' };
    report.frame.chosen = asMade ? 'as the file is' : 'the shoe alignment\'s';
    const es = edgeStats(w.tri);
    Object.assign(report.cloth, { vertices: w.pos.length / 3, triangles: ntw, ...es, pieces: pieces(w.pos.length / 3, w.tri).count });
    report.budget = { triangles: ntw, budget: categorySpec(category).budget, over: ntw > categorySpec(category).budget };
    report.ms.align = now() - t0;
    return { ...cloth, pos: w.pos, tri: w.tri, uv: uvw, mat: matw, side, group };
  }
  const L = ctx.ref.landmarks;
  if (report.frame.chosen.startsWith('placed')) {
    // its .mhclo put it on the reference exactly: nothing to move
    report.align = { needed: false, applied: false, overlapBefore: 1, overlapAfter: 1, medianBeforeMm: 0, medianAfterMm: 0, yawDeg: 0, moveMm: [0, 0, 0], armsDeg: 0, note: 'placed on the reference by its .mhclo: not moved' };
    report.ms.align = now() - t0;
    return cloth;
  }
  if (category === 'eyewear') {
    // the front's middle on the nose bridge, a little in front of it; WardrobeEyewear pushes it off the face after
    // every pair the same size on a face: scaled about its front's middle until the front spans the head at the
    // temples (in front of the ears) and EYEWEAR_SIDE either side of it (a file's pair is its author's face's size)
    const pos = cloth.pos.slice();
    const b0 = bbox(pos), wide = b0.hi[0] - b0.lo[0];
    let fl = Infinity, fh = -Infinity;
    for (let v = 0; v < pos.length; v += 3) if (pos[v + 2] > b0.hi[2] - 0.1 * wide) { fl = Math.min(fl, pos[v]); fh = Math.max(fh, pos[v]); }
    const yt = (L['temple.L'][1] + L['temple.R'][1]) / 2, zEar = Math.max(L['earTop.L'][2], L['earTop.R'][2]);
    let hl = Infinity, hh = -Infinity;
    for (let v = 0; v < ctx.ref.pos.length / 3; v++) { const y = ctx.ref.pos[3 * v + 1], z = ctx.ref.pos[3 * v + 2], x = ctx.ref.pos[3 * v]; if (Math.abs(y - yt) < 0.006 && z > zEar && Math.abs(x) < 0.12) { hl = Math.min(hl, x); hh = Math.max(hh, x); } }
    const eyewearScale = fh > fl && hh > hl ? (hh - hl + 2 * EYEWEAR_SIDE) / (fh - fl) : 1;
    if (Math.abs(eyewearScale - 1) > 0.01) {
      const c: V3 = [(fl + fh) / 2, (b0.lo[1] + b0.hi[1]) / 2, b0.hi[2]];
      for (let v = 0; v < pos.length; v += 3) for (let k = 0; k < 3; k++) pos[v + k] = c[k] + eyewearScale * (pos[v + k] - c[k]);
    }
    const b = bbox(pos), nb = L.noseBridge;
    const zFront = b.hi[2];
    const move: V3 = [nb[0] - (b.lo[0] + b.hi[0]) / 2, nb[1] - (b.lo[1] + b.hi[1]) / 2, nb[2] + 0.012 - (zFront - 0.004)];
    for (let v = 0; v < pos.length; v += 3) for (let k = 0; k < 3; k++) pos[v + k] += move[k];
    report.align = { needed: true, applied: true, overlapBefore: 0, overlapAfter: 1, medianBeforeMm: 0, medianAfterMm: 0, yawDeg: 0, moveMm: move.map((x) => x * 1000) as V3, armsDeg: 0, ...(Math.abs(eyewearScale - 1) > 0.01 ? { eyewearScale } : {}),
      note: `${Math.abs(eyewearScale - 1) > 0.01 ? `scaled ×${eyewearScale.toFixed(2)} to the head's width at the temples, ` : ''}the front centred on the nose bridge; the landmark solver places it from there` };
    report.ms.align = now() - t0;
    return { ...cloth, pos };
  }
  const ids = alignVertices(ctx, category);
  const N = vertexNormals(ctx.ref.pos, ctx.ref.tri, ctx.ref.pos.length / 3);
  const grid = new Grid(ctx.ref.pos, ids, 0.03);
  const n = cloth.pos.length / 3, step = Math.max(1, Math.floor(n / 3000));
  const sample: number[] = [];
  for (let v = 0; v < n; v += step) sample.push(v);
  const overlap = (P: Float32Array) => {
    const d = sample.map((v) => grid.nearest(getv(P, v), 4).d);
    return { share: d.filter((x) => x < OVERLAP_NEAR).length / d.length, median: median(d) };
  };
  const before = overlap(cloth.pos);
  // the trimmed ICP: a turn about Y and a move, onto the body pushed out by the garment's median clearance
  let P = cloth.pos.slice();
  let totalYaw = 0;
  const totalMove: V3 = [0, 0, 0];
  // first the centres (the regions' box and the garment's own), so ICP starts near
  {
    const gb = bbox(P), rb = bbox(ctx.ref.pos, ids);
    const c = sub([(rb.lo[0] + rb.hi[0]) / 2, 0, (rb.lo[2] + rb.hi[2]) / 2], [(gb.lo[0] + gb.hi[0]) / 2, 0, (gb.lo[2] + gb.hi[2]) / 2]);
    if (before.share < OVERLAP_SHARE) {
      // vertically: the garment's top on the regions' top (a top's neck, a bottom's waist, a hat's crown)
      c[1] = rb.hi[1] - gb.hi[1];
      if (category === 'headwear.hat') c[1] = rb.hi[1] + templateSpec(opts.template).epsilon - gb.hi[1];
    }
    for (let v = 0; v < P.length; v += 3) for (let k = 0; k < 3; k++) P[v + k] += c[k];
    for (let k = 0; k < 3; k++) totalMove[k] += c[k];
  }
  // a bottom's height: its legs are near-cylinders round the body's, so the ICP's nearest points slide along them and
  // can't read it (the cargo pants rode 137 mm up, their waistband over the ribs and their hems on the shins). Set here,
  // before the girth is measured, and the ICP moves it only across: trousers by their hems, a centimetre under the
  // ankles (Clay's hero pack fits the same pants by their waistband at his hips and their hems on his shoes), unless that
  // puts the top over the waist; any bottom's top lowered to the waist if it is over it (a skirt, shorts: their hems
  // are the design's); never through the floor
  let seatMm: number | undefined;
  const bottom = category.startsWith('bottom.');
  if (bottom && before.share < OVERLAP_SHARE) {
    const ys = sample.map((v) => P[3 * v + 1]).sort((a, b) => a - b);
    const hem = ys[Math.floor(0.01 * (ys.length - 1))], top = ys[Math.ceil(0.99 * (ys.length - 1))];
    const waist = (['waistFront', 'waistBack', 'waist.L', 'waist.R'] as const).reduce((m, k) => m + L[k][1], 0) / 4;
    let floor = Infinity;
    for (let v = 1; v < ctx.ref.pos.length; v += 3) floor = Math.min(floor, ctx.ref.pos[v]);
    let dy = category === 'bottom.trousers' ? (L['ankle.L'][1] + L['ankle.R'][1]) / 2 - 0.01 - hem : 0;
    dy = Math.max(Math.min(dy, waist + 0.01 - top), floor + 0.015 - hem);
    if (Math.abs(dy) > 0.005) {
      for (let v = 1; v < P.length; v += 3) P[v] += dy;
      totalMove[1] += dy;
      seatMm = dy * 1000;
    }
  }
  // the girth: a garment made on a slimmer body (the cargo pants: the reference's hips through them all round, so the
  // ICP rode them up to the waist's narrows and the settle pushed them out 6 cm) widened about its own middle until
  // the band where the body is widest (the hips, the chest) clears it by the garment's clearance; never narrowed
  const girthy = category.startsWith('bottom.') || category.startsWith('top.');
  const widen = (Q: Float32Array): number => {
    const waist = (['waistFront', 'waistBack', 'waist.L', 'waist.R'] as const).reduce((m, k) => m + L[k][1], 0) / 4;
    const armpit = Math.min(L['armpit.L'][1], L['armpit.R'][1]);
    // (a top's band the chest's, as a share of the armpit's height over the waist: 3 to 12 cm below the armpit on the
    // adult. Twelve centimetres on the infant was its belly, which a shirt made on it hugs: read as made on a slimmer
    // body, it was widened 18 % about the middle, its sleeves off its arms, and the settle blew them up round them)
    const span = armpit - waist;
    const [y0, y1] = category.startsWith('bottom.') ? [L.crotch[1] + 0.03, waist - 0.02] : [armpit - 0.74 * span, armpit - 0.18 * span];
    // the torso's own vertices for a top (an arm hangs beside the chest)
    const reach = Math.min(Math.abs(L['armpit.L'][0]), Math.abs(L['armpit.R'][0]));
    const inBand = (x: number, y: number) => y >= y0 && y <= y1 && (category.startsWith('bottom.') || Math.abs(x) < reach);
    const gm = girth(Q, ctx.ref.pos, ids, inBand, templateSpec(opts.template).epsilon);
    if (gm.scale <= 1.03) return 1;
    const g = gm.centre;
    for (let v = 0; v < Q.length; v += 3) { Q[v] = g[0] + gm.scale * (Q[v] - g[0]); Q[v + 2] = g[1] + gm.scale * (Q[v + 2] - g[1]); }
    return gm.scale;
  };
  // a hat isn't turned: the crown is round, so its turn can't be read off the head (the ICP drifts, by 36° for the
  // Bucket Hat, its drawstring then hanging over the face); the file's own front is kept, only moved
  const turns = category !== 'headwear.hat';
  // the turn and the move onto the regions: a coarse turn, then the trimmed ICP
  const place = (Q: Float32Array): { yaw: number; move: V3 } => {
    let yawDeg = 0;
    const mv: V3 = [0, 0, 0];
    // a coarse turn first, ±30° in 5° steps about the garment's centre (the ICP's nearest points slide round the body's
    // near-cylinder and stall short of a turn that large); kept when it brings the garment clearly nearer
    if (turns) {
      const cb = bbox(Q), cx = (cb.lo[0] + cb.hi[0]) / 2, cz = (cb.lo[2] + cb.hi[2]) / 2;
      const score = (deg: number) => median(sample.map((v) => { const p = getv(Q, v), q = yaw([p[0] - cx, p[1], p[2] - cz], deg); return grid.nearest([q[0] + cx, q[1], q[2] + cz], 4).d; }));
      const s0 = score(0);
      let best = 0, bs = s0;
      for (let deg = -30; deg <= 30; deg += 5) if (deg) { const sd = score(deg); if (sd < bs) { bs = sd; best = deg; } }
      if (best && bs < 0.9 * s0) {
        for (let v = 0; v < Q.length; v += 3) { const q = yaw([Q[v] - cx, Q[v + 1], Q[v + 2] - cz], best); Q[v] = q[0] + cx; Q[v + 2] = q[2] + cz; }
        yawDeg += best;
      }
    }
    for (let it = 0; it < 60; it++) {
      const pairs: { p: V3; q: V3; r: number }[] = [];
      const offs: number[] = [];
      const near = sample.map((v) => { const p = getv(Q, v), q = grid.nearest(p, 6); return { p, q }; }).filter((x) => x.q.v >= 0);
      for (const { p, q } of near) offs.push((p[0] - ctx.ref.pos[3 * q.v]) * N[3 * q.v] + (p[1] - ctx.ref.pos[3 * q.v + 1]) * N[3 * q.v + 1] + (p[2] - ctx.ref.pos[3 * q.v + 2]) * N[3 * q.v + 2]);
      const off = Math.min(0.04, Math.max(templateSpec(opts.template).epsilon, median(offs)));
      for (const { p, q } of near) {
        const b = getv(ctx.ref.pos, q.v), nn = getv(N, q.v), t: V3 = [b[0] + nn[0] * off, b[1] + nn[1] * off, b[2] + nn[2] * off];
        pairs.push({ p, q: t, r: len(sub(p, t)) });
      }
      pairs.sort((a, b) => a.r - b.r);
      const keep = pairs.slice(0, Math.floor(pairs.length * 0.7));
      if (keep.length < 10) break;
      // the best turn about Y and move (2D Procrustes in XZ, the mean in Y)
      let mx = 0, mz = 0, nx = 0, nz = 0, dy = 0;
      for (const k of keep) { mx += k.p[0]; mz += k.p[2]; nx += k.q[0]; nz += k.q[2]; dy += k.q[1] - k.p[1]; }
      mx /= keep.length; mz /= keep.length; nx /= keep.length; nz /= keep.length; dy /= keep.length;
      // (a bottom's height is its seat's)
      if (seatMm !== undefined) dy = 0;
      let sxx = 0, sxz = 0;
      for (const k of keep) { const ax = k.p[0] - mx, az = k.p[2] - mz, bx = k.q[0] - nx, bz = k.q[2] - nz; sxx += ax * bx + az * bz; sxz += ax * bz - az * bx; }
      // turned by th about Y as `yaw` turns (x' = c·x + s·z), matching b
      const th = turns ? Math.max(-0.05, Math.min(0.05, -Math.atan2(sxz, sxx))) : 0;
      const c = Math.cos(th), s = Math.sin(th);
      let moved = 0;
      for (let v = 0; v < Q.length; v += 3) {
        const x = Q[v] - mx, z = Q[v + 2] - mz;
        const nx2 = c * x + s * z + nx, nz2 = -s * x + c * z + nz;
        moved = Math.max(moved, Math.hypot(nx2 - Q[v], dy, nz2 - Q[v + 2]));
        Q[v] = nx2; Q[v + 1] += dy; Q[v + 2] = nz2;
      }
      yawDeg += (th * 180) / Math.PI;
      mv[0] += nx - mx; mv[1] += dy; mv[2] += nz - mz;
      if (moved < 1e-4) break;
    }
    return { yaw: yawDeg, move: mv };
  };
  // the girth before the ICP (the ICP turned the slim cargo pants a leg across the other) or after it (a garment off
  // to one side reads as narrow on that side: Phase H's tee turned 20° and moved 7 cm was widened 24 %): where the
  // girth before widens, both are tried and the one whose cloth ends nearer the regions is kept
  let girthScale = 1;
  {
    const A = P.slice(), ga = girthy ? widen(A) : 1, pa = place(A);
    let pick = { Q: A, g: ga, p: pa };
    if (ga > 1) {
      const B = P.slice(), pb = place(B), gb = widen(B);
      if (overlap(B).median < overlap(A).median) pick = { Q: B, g: gb, p: pb };
    }
    P = pick.Q;
    girthScale = pick.g;
    totalYaw += pick.p.yaw;
    for (let k = 0; k < 3; k++) totalMove[k] += pick.p.move[k];
  }
  // a top hangs from the shoulders and a hat sits on the crown: the ICP's target is the body pushed out by the
  // garment's median clearance, so a loose one would ride that much high. Lowered (or raised) until its support, the
  // cloth over the body's upward-facing skin above the armpits (a hat's above the ears), rests a clearance off it
  let dropMm: number | undefined;
  if (category.startsWith('top.') || category === 'headwear.hat') {
    const floor = category === 'headwear.hat' ? Math.max(L['earTop.L'][1], L['earTop.R'][1]) : Math.max(L['armpit.L'][1], L['armpit.R'][1]);
    // (the lowest few per cent rest on it: a stray vertex already inside doesn't hold it up)
    const dy = restOn(P, ctx, N, grid, floor, templateSpec(opts.template).epsilon, Math.max(1, Math.floor(step / 2)));
    if (dy !== null) {
      for (let v = 1; v < P.length; v += 3) P[v] += dy;
      totalMove[1] += dy;
      dropMm = dy * 1000;
    }
  }
  // every hat the same size on a head: scaled about its top and rested on the crown until its inner wall at the hat line (a hat's size is the
  // head's girth there: over the brow and the ears) is the head's own plus the clearance
  // (a file's hat is whatever size its author's head was: the Hats Pack's sat over the face, the cap high)
  let hatScale: number | undefined, hatAspect: number | undefined, hatDeepen: number | undefined, hatByOpening = false;
  if (category === 'headwear.hat') {
    const eps = templateSpec(opts.template).epsilon, floor = Math.max(L['earTop.L'][1], L['earTop.R'][1]), every = Math.max(1, Math.floor(step / 2));
    const s = hatSize(P, cloth.tri, ctx, eps, (Q) => restOn(Q, ctx, N, grid, floor, eps, every));
    if (s && (Math.abs(s.scale - 1) > 0.01 || Math.abs(s.aspect - 1) > 0.01)) {
      P.set(s.pos);
      hatScale = s.scale;
      if (Math.abs(s.aspect - 1) > 0.01) hatAspect = s.aspect;
      hatByOpening = s.by === 'opening';
      if (s.deepen && s.deepen > 1.01) hatDeepen = s.deepen;
      if (s.across) { totalMove[0] += s.across[0]; totalMove[2] += s.across[1]; }
      totalMove[1] += s.dy;
      dropMm = (dropMm ?? 0) + s.dy * 1000;
    }
  }
  const after = overlap(P);
  const moveMm = totalMove.map((x) => +(x * 1000).toFixed(1)) as V3;
  const needed = before.share < OVERLAP_SHARE || len(totalMove) > 0.005 || Math.abs(totalYaw) > 2 || girthScale > 1 || hatScale !== undefined;
  const applied = needed && opts.align === 'auto';
  const ar: AlignReport = { needed, applied, overlapBefore: before.share, overlapAfter: after.share, medianBeforeMm: before.median * 1000, medianAfterMm: after.median * 1000, yawDeg: totalYaw, moveMm, armsDeg: 0, ...(dropMm !== undefined ? { dropMm } : {}), ...(seatMm !== undefined ? { seatMm } : {}), ...(girthScale > 1 ? { girthScale } : {}), ...(hatScale ? { hatScale } : {}), ...(hatAspect ? { hatAspect } : {}), ...(hatDeepen ? { hatDeepen } : {}), note: '' };
  report.align = ar;
  if (needed && opts.align === 'check') report.issues.push({ level: 'error', message: `the garment needs aligning (turn ${totalYaw.toFixed(1)}°, move ${moveMm.join(', ')} mm; ${(before.share * 100).toFixed(0)} % within ${OVERLAP_NEAR * 100} cm of its regions before, ${(after.share * 100).toFixed(0)} % after): rerun with --align auto to accept it` });
  let out: Cloth = applied ? { ...cloth, pos: P } : cloth;
  if (opts.align === 'none' || (needed && !applied)) {
    ar.note = needed ? 'as the file is (an alignment was proposed, not applied)' : 'as the file is: it sits on its regions';
    report.ms.align = now() - t0;
    return out;
  }
  const spec = categorySpec(category);
  // a MakeHuman asset its .mhclo couldn't place (it binds to helpers our base dropped): made on MakeHuman's default
  // body, our base mesh, so bound there and fitted to the reference
  if (report.frame.makehuman && !report.frame.chosen.startsWith('placed') && ctx.base && spec.binds.length) {
    const X = new js.WardrobeGarment(cloth.pos, cloth.tri, cloth.group, new Uint8Array(0), new Uint32Array(0), category, opts.template);
    try {
      ctx.W.set(ctx.base);
      X.bind(ctx.W, false);
      ctx.W.set(ctx.ref.pos);
      out = { ...cloth, pos: X.fit(ctx.W, true) };
    } finally { X.free(); ctx.W.set(ctx.ref.pos); }
    ar.note = 'made on MakeHuman\'s default body (our base mesh): bound there and fitted to the reference';
    ar.applied = true;
    report.ms.align = now() - t0;
    return out;
  }
  // the arms: a sleeve made on another pose is put on the reference's arms by the body's own skinning (unposeArms; not
  // for a garment its .mhclo placed: it is on the reference's own arms)
  if (!report.frame.makehuman && category.startsWith('top.') && category !== 'top.sleeveless' && spec.openings.some((o) => o.name.startsWith('sleeve') || o.name.startsWith('cuff'))) {
    let loops = boundaryLoops(out.tri).filter((l) => l.length >= MIN_LOOP);
    if (!loops.length) loops = rimLoops(out.pos, out.tri);
    const centre = (l: number[]) => { const c: V3 = [0, 0, 0]; for (const v of l) for (let k = 0; k < 3; k++) c[k] += out.pos[3 * v + k] / l.length; return c; };
    // a loop's axis: its plane's normal (Newell's), the way out of the sleeve
    const axis = (l: number[], c: V3): V3 => {
      const nn: V3 = [0, 0, 0];
      for (let i = 0; i < l.length; i++) {
        const p = getv(out.pos, l[i]), q = getv(out.pos, l[(i + 1) % l.length]);
        nn[0] += (p[1] - q[1]) * (p[2] + q[2]); nn[1] += (p[2] - q[2]) * (p[0] + q[0]); nn[2] += (p[0] - q[0]) * (p[1] + q[1]);
      }
      const ln = Math.hypot(nn[0], nn[1], nn[2]) || 1;
      return (nn[0] * c[0] < 0 ? [-nn[0] / ln, -nn[1] / ln, -nn[2] / ln] : [nn[0] / ln, nn[1] / ln, nn[2] / ln]) as V3;
    };
    const cs = loops.map(centre);
    // degrees from straight down, in the body's front plane
    const deg = (d: ArrayLike<number>) => (Math.atan2(Math.abs(d[0]), -d[1]) * 180) / Math.PI;
    const angle = (side: 'L' | 'R') => {
      const tip = L[`shoulderTip.${side}`], elbow = L[`elbow.${side}`], wrist = L[`wrist.${side}`];
      const sgn = Math.sign(tip[0]);
      // the sleeve's end: the loop farthest out on this side, past the shoulder
      const far = cs.map((c, i) => ({ c, i })).filter((x) => Math.sign(x.c[0]) === sgn && Math.abs(x.c[0]) > Math.abs(tip[0])).sort((p, q) => Math.abs(q.c[0]) - Math.abs(p.c[0]))[0];
      if (!far || loops[far.i].length < 6) return null;
      // against the arm's bone there: the upper arm to the elbow, the forearm past it
      const pastElbow = Math.abs(far.c[0]) > Math.abs(elbow[0]);
      return deg(axis(loops[far.i], far.c)) - deg(pastElbow ? sub(wrist, elbow) : sub(elbow, tip));
    };
    const a = [angle('L'), angle('R')].filter((x): x is number => x !== null);
    const d = a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
    ar.armsDeg = d;
    // the seat search runs for every sleeved top (a cuff the loops miss, the hoodie's, read 0°): the arms' pose that
    // seats the sleeves best, kept only if it seats them clearly better than the reference's own arms; and not where
    // both cuffs were found within ARMS_DEG of the reference's arms (the sleeves are on them, whatever the loose body
    // beside arms held down would score: the zip T-shirt's)
    const reach = Math.min(Math.abs(L['shoulderTip.L'][0]), Math.abs(L['shoulderTip.R'][0]));
    const onArms = a.length === 2 && Math.abs(d) < ARMS_DEG;
    const r = onArms ? null : seatLimbs(out, ctx, 'arms', (p) => Math.abs(p[0]) > reach, category === 'top.longSleeve');
    if (r) {
      ar.armsPoseDeg = r.best.a;
      ar.armsSwingDeg = r.best.f;
      ar.elbowDeg = r.best.e;
      out = { ...out, pos: r.u.pos };
      ar.note = `the sleeves off the reference's arms (${d.toFixed(0)}° by their ends; ${(r.best.s * 1000).toFixed(0)} mm off arms turned out ${r.best.a.toFixed(0)}° from the sides, swung ${r.best.f.toFixed(0)}° and bent ${r.best.e.toFixed(0)}° at the elbow, against ${(r.asIs * 1000).toFixed(0)} mm off the reference's); taken back to the reference by the body's own skinning inverted, each cloth vertex by the weights of the skin under it (${r.u.known} read off the skin, ${r.u.behind} from the part behind the cloth where the arm and the torso are both near, ${r.u.filled} filled in over the cloth${r.u.panels ? `, ${r.u.panels} of them on a sleeve's panel that had read the torso` : ''}), ${r.u.maxMoveMm.toFixed(0)} mm at most`;
    }
  }
  // the legs, likewise: a pair of trousers made on legs together (the cargo pants: the reference's hips through them,
  // and pushed out 6 cm everywhere) put on the reference's legs, apart
  if (!report.frame.makehuman && (category === 'bottom.trousers' || category === 'bottom.shorts')) {
    const crotch = L.crotch[1];
    const r = seatLimbs(out, ctx, 'legs', (p) => p[1] < crotch - 0.03, category === 'bottom.trousers');
    if (r) {
      ar.legsPoseDeg = r.best.a;
      ar.legsSwingDeg = r.best.f;
      ar.kneeDeg = r.best.e;
      out = { ...out, pos: r.u.pos };
      ar.note = `the legs off the reference's (${(r.best.s * 1000).toFixed(0)} mm off legs turned out ${r.best.a.toFixed(0)}° from together, swung ${r.best.f.toFixed(0)}° and bent ${r.best.e.toFixed(0)}° at the knee, against ${(r.asIs * 1000).toFixed(0)} mm off the reference's); taken back to the reference by the body's own skinning inverted (${r.u.known} read off the skin, ${r.u.behind} from the part behind the cloth where both legs are near, ${r.u.filled} filled in over the cloth${r.u.panels ? `, ${r.u.panels} of them on a leg's panel that had read the hips` : ''}), ${r.u.maxMoveMm.toFixed(0)} mm at most`;
    }
  }
  if (!ar.note) ar.note = applied ? `${hatScale ? `scaled ×${hatScale.toFixed(2)}${hatAspect ? ` (its depth ×${hatAspect.toFixed(2)} more)` : ''} ${hatByOpening ? `by its opening to the head's width and depth at the hat line (its wall never wraps the head there)${hatDeepen ? `, its crown ×${hatDeepen.toFixed(2)} deeper to bring the opening down to it` : ''}` : 'to the head\'s girth at the hat line'}, ` : ''}${girthScale > 1 ? `widened ${((girthScale - 1) * 100).toFixed(0)} % about the body's middle (made on a slimmer body), ` : ''}${seatMm !== undefined ? `${seatMm < 0 ? 'lowered' : 'raised'} ${Math.abs(seatMm).toFixed(0)} mm to its seat (${category === 'bottom.trousers' ? 'the hems on the ankles, the top no higher than the waist' : 'the top no higher than the waist'}), ` : ''}${turns ? 'turned about Y and moved' : 'moved (a hat keeps the file\'s front)'} by a trimmed ICP onto the regions pushed out by the garment's clearance${dropMm !== undefined ? `, then ${dropMm < 0 ? 'lowered' : 'raised'} ${Math.abs(dropMm).toFixed(0)} mm onto ${category === 'headwear.hat' ? 'the crown' : 'the shoulders'}` : ''}` : needed ? 'as the file is (an alignment was proposed, not applied)' : 'as the file is: it sits on its regions';
  report.ms.align = now() - t0;
  return out;
}

// ---------------------------------------------------------------- H3: detect

/** a waist's or a leg's loop stands no taller than this share of its width (a fly's, an inseam's runs up the garment) */
const OPENING_TALL = 0.6;
/** a band opening: the cloth within this of the garment's top (the waist) or of a leg's lowest (m) */
const OPENING_BAND = 0.02;
/** a leg's cloth: this far or more to its side of the garment's middle (m; the crotch between is neither's) */
const OPENING_SIDE = 0.03;

/** a bottom's openings made sound: each found loop kept if it lies flat (no taller than OPENING_TALL of its width);
 *  else, or where none was found, its band of the garment's main piece: the waist the cloth within OPENING_BAND of its
 *  top, a leg's within OPENING_BAND of that leg's lowest (left is +x). Where a loop runs up the garment (an unwelded
 *  inseam joins both hems into one loop: the MakeHuman jeans') the band is taken from that loop's own vertices, so the
 *  hem's edge stays the opening; a closed shell's (the cargo pants', its rims its pockets and fly) from all its cloth.
 *  Each band ordered round its middle (a ring's order, for the measures that walk it) */
function bandOpenings(pos: Float32Array, found: Opening[], want: { name: string; landmark: string }[], label: Int32Array, main: number, notes: string[]): Opening[] {
  const n = pos.length / 3;
  const flat = (l: number[]) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const v of l) { const x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return y1 - y0 <= OPENING_TALL * Math.max(x1 - x0, z1 - z0);
  };
  let cx = 0, m = 0, top = -Infinity;
  for (let v = 0; v < n; v++) if (label[v] === main) { cx += pos[3 * v]; m++; top = Math.max(top, pos[3 * v + 1]); }
  if (!m) return found;
  cx /= m;
  const sideOf = (v: number) => (pos[3 * v] - cx > OPENING_SIDE ? 'L' : pos[3 * v] - cx < -OPENING_SIDE ? 'R' : '');
  // the vertices a band is cut from: a tall loop's own where it reaches both legs (an inseam's, both hems on it), else
  // the main piece's (a fly's loop reaches neither)
  const tall = found.filter((o) => !flat(o.loop) && o.loop.some((v) => sideOf(v) === 'L') && o.loop.some((v) => sideOf(v) === 'R')).flatMap((o) => o.loop);
  const pool = tall.length ? [...new Set(tall)] : Array.from({ length: n }, (_, v) => v).filter((v) => label[v] === main);
  const ordered = (vs: number[]) => {
    let ax = 0, az = 0;
    for (const v of vs) { ax += pos[3 * v] / vs.length; az += pos[3 * v + 2] / vs.length; }
    return vs.sort((a, b) => Math.atan2(pos[3 * a + 2] - az, pos[3 * a] - ax) - Math.atan2(pos[3 * b + 2] - az, pos[3 * b] - ax));
  };
  const band = (name: string): number[] => {
    const [base, side] = name.split('.');
    if (base === 'waist') {
      // the waist from the main piece always (a tall loop is a leg's), its top band
      const vs: number[] = [];
      for (let v = 0; v < n; v++) if (label[v] === main && pos[3 * v + 1] > top - OPENING_BAND) vs.push(v);
      return ordered(vs);
    }
    if (!side) return [];
    let low = Infinity;
    for (const v of pool) if (sideOf(v) === side) low = Math.min(low, pos[3 * v + 1]);
    return Number.isFinite(low) ? ordered(pool.filter((v) => sideOf(v) === side && pos[3 * v + 1] < low + OPENING_BAND)) : [];
  };
  const out: Opening[] = [];
  for (const w of want) {
    const had = found.find((o) => o.name === w.name);
    if (had && flat(had.loop)) { out.push(had); continue; }
    const l = band(w.name);
    if (l.length < MIN_LOOP) { if (had) out.push(had); continue; }
    out.push({ name: w.name, loop: l, through: true, offsetMm: had?.offsetMm ?? -1, landmark: w.landmark });
    notes.push(`${w.name}: the garment's band (${l.length} vertices), ${had ? `its loop ran up the garment (${had.loop.length} vertices)` : 'no loop found'}`);
  }
  return out;
}

/** H3: the openings, rigid groups, the heel, the eyewear's parts, the tint slots */
export function detect(cloth: Cloth, category: Category, opts: ImportOptions, ctx: ImportContext, report: Report): DetectReport {
  const t0 = now();
  const js = ctx.js, spec = categorySpec(category);
  const n = cloth.pos.length / 3;
  const lm = JSON.stringify(Object.fromEntries(Object.entries(ctx.ref.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p)])));
  // rigid groups: footwear's soles from its alignment; small closed pieces and `*_rigid` materials; a hat's brim
  const rigid: DetectReport['rigid'] = [];
  const group = cloth.group.slice();
  if (category === 'footwear') {
    // (a shoe worn as a shell, footwear.mjs's: the whole of it rigid, worn over the foot)
    const solid = !!(report.align?.shoes as { shoes?: { solid?: boolean; shell?: boolean }[] } | undefined)?.shoes?.some((x) => x.solid || x.shell);
    for (const [gid, side] of [[1, 'L'], [2, 'R']] as const) {
      const c = group.reduce((s, g) => s + (g === gid ? 1 : 0), 0);
      if (c) rigid.push({ id: gid, name: `${solid ? 'shell' : 'sole'}.${side}`, mode: 'rigidScaled', vertices: c });
    }
  } else group.fill(0);
  const pc = pieces(n, cloth.tri);
  const size = new Array(pc.count).fill(0);
  for (let v = 0; v < n; v++) size[pc.label[v]]++;
  const closedPiece = new Array(pc.count).fill(true);
  {
    const count = new Map<string, number>();
    for (let t = 0; t < cloth.tri.length; t += 3) for (let c = 0; c < 3; c++) { const a = cloth.tri[t + c], b = cloth.tri[t + ((c + 1) % 3)], k = a < b ? `${a},${b}` : `${b},${a}`; count.set(k, (count.get(k) ?? 0) + 1); }
    for (const [k, c] of count) if (c === 1) closedPiece[pc.label[+k.split(',')[0]]] = false;
  }
  const rigidMat = new Set(cloth.materials.map((m, i) => (m.name.toLowerCase().endsWith(REGISTRY.rigid.materialSuffix) ? i : -1)).filter((i) => i >= 0));
  const rigidByMat = new Set<number>();
  for (let t = 0; t < cloth.tri.length / 3; t++) if (rigidMat.has(cloth.mat[t])) rigidByMat.add(pc.label[cloth.tri[3 * t]]);
  const largest = size.indexOf(Math.max(...size));
  // a hat's brim: its largest piece after the crown, open or given its thickness, if it is more than a twentieth of
  // the hat (one brim; a strap's end or an adjuster is cloth)
  let brimPiece = -1;
  if (category === 'headwear.hat') for (let p = 0; p < pc.count; p++) if (p !== largest && size[p] > 0.05 * n && (brimPiece < 0 || size[p] > size[brimPiece])) brimPiece = p;
  const names = spec.rigid.length ? spec.rigid : ['part'];
  let nextId = rigid.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  for (let p = 0; p < pc.count; p++) {
    if (p === largest || nextId > 255 || category === 'eyewear') continue;
    const small = size[p] <= REGISTRY.rigid.maxComponentVertices && size[p] <= REGISTRY.rigid.maxComponentFraction * n;
    const brim = p === brimPiece;
    if (!(rigidByMat.has(p) || (small && closedPiece[p]) || brim)) continue;
    let clash = false;
    for (let v = 0; v < n; v++) if (pc.label[v] === p && group[v]) { clash = true; break; }
    if (clash) continue;
    const id = nextId++;
    for (let v = 0; v < n; v++) if (pc.label[v] === p) group[v] = id;
    const stem = category === 'headwear.hat' ? 'part' : names[0];
    const name = brim ? 'brim' : `${stem}.${rigid.filter((r) => r.name.startsWith(stem)).length + 1}`;
    // a brim is rigid as made and scaled by the head at each fit (shape_brim, G5)
    rigid.push({ id, name, mode: 'rigid', vertices: size[p] });
  }
  cloth.group = group;
  // openings: the cloth's boundary loops named by the category's landmarks
  let openings: Opening[] = [], unmatchedLoops = 0;
  const banded: string[] = [];
  // the cloth's own edges, or for a closed shell its rims
  // (a loop of fewer than MIN_LOOP vertices is no opening: a sliver the weld left where two pieces met)
  let loops = boundaryLoops(cloth.tri).filter((l) => l.length >= MIN_LOOP);
  // (a hat's head goes in at one loop, its largest: the small ones are a drawstring's ends, eyelets, a vent; the Bucket
  // Hat's aglets, 4 cm round, were named its rim and the hair's rule read the hat line off them)
  if (category === 'headwear.hat' && loops.length > 1) {
    const round = loops.map((l) => l.reduce((s, v, i) => { const w = l[(i + 1) % l.length]; return s + Math.hypot(cloth.pos[3 * v] - cloth.pos[3 * w], cloth.pos[3 * v + 1] - cloth.pos[3 * w + 1], cloth.pos[3 * v + 2] - cloth.pos[3 * w + 2]); }, 0));
    const most = Math.max(...round);
    loops = loops.filter((_, i) => round[i] >= 0.25 * most);
  }
  let rims = false;
  if (!loops.length) { loops = rimLoops(cloth.pos, cloth.tri); rims = loops.length > 0; }
  if (spec.openings.length && loops.length) {
    const r = JSON.parse(js.wardrobe_openings(cloth.pos, cloth.tri, Uint32Array.from(loops.flat()), Uint32Array.from(loops.map((l) => l.length)), category, lm));
    const used = new Set<number>();
    openings = r.openings.filter((o: { loop: number }) => o.loop >= 0).map((o: { name: string; loop: number; through: boolean; offset: number }) => {
      used.add(o.loop);
      const s = spec.openings.find((x) => x.name === o.name);
      return { name: o.name, loop: loops[o.loop], through: o.through, offsetMm: o.offset * 1000, landmark: s?.at[0]?.[0] ?? '' };
    });
    // a rim's other edge is its own opening's too
    unmatchedLoops = Math.max(0, loops.length - (rims ? 2 : 1) * used.size);
    // a bottom's openings checked by their shape: a loop standing taller than it is wide runs up the garment (an
    // unwelded inseam joining both hems, a fly taken for the waist) and is no opening; a missing or such one is the
    // garment's own band (bandOpenings)
    if (category.startsWith('bottom.')) openings = bandOpenings(cloth.pos, openings, spec.openings.map((o) => ({ name: o.name, landmark: o.at[0]?.[0] ?? '' })), pc.label, largest, banded);
    for (const s of spec.openings) if (!openings.some((o) => o.name === s.name)) report.issues.push({ level: 'warn', message: `no loop for the ${s.name} opening` });
  }
  // the heel (§7.10), as made
  let heel: DetectReport['heel'];
  if (category === 'footwear' && cloth.side) {
    ctx.W.set(ctx.ref.pos);
    const h = JSON.parse(js.wardrobe_footwear(ctx.W, true, cloth.pos, cloth.tri, cloth.side, lm)) as Record<string, number | null>[];
    const mean = (k: string) => { const xs = h.map((x) => x[k]).filter((x): x is number => typeof x === 'number'); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN; };
    heel = { heelHeight: +mean('heelHeight').toFixed(4), ballSoleThickness: +mean('ballSole').toFixed(4), toeStiffness: opts.toeStiffness ?? 0.6 };
    if (!Number.isFinite(heel.heelHeight) || !Number.isFinite(heel.ballSoleThickness)) report.issues.push({ level: 'error', message: `the heel couldn't be measured: ${JSON.stringify(h)}` });
    else if (heel.heelHeight < heel.ballSoleThickness) {
      // a flat whose forefoot sole measures thicker than its heel (an oxford's welt): no heel, the foot level on it
      report.issues.push({ level: 'warn', message: `the sole is ${(heel.ballSoleThickness * 1000).toFixed(1)} mm at the ball and ${(heel.heelHeight * 1000).toFixed(1)} mm at the heel: a flat, its heel taken as the ball's` });
      heel.heelHeight = heel.ballSoleThickness;
    }
  }
  // eyewear: the front and two temples, the bridge anchor, hinges and tips
  let eyewear: DetectReport['eyewear'], eyewearParts: Uint8Array | undefined;
  if (category === 'eyewear') {
    const b = bbox(cloth.pos), width = b.hi[0] - b.lo[0], cx = (b.lo[0] + b.hi[0]) / 2;
    // the front: what lies within its depth of the frontmost point; the temples: what runs back from it at the sides
    const zf = b.hi[2];
    const frontDepth = 0.012;
    const part = new Uint8Array(n);
    for (let v = 0; v < n; v++) {
      const p = getv(cloth.pos, v);
      if (p[2] < zf - frontDepth && Math.abs(p[0] - cx) > 0.3 * width) part[v] = p[0] - cx > 0 ? 1 : 2;
    }
    // a piece is one part, by where its bounds' centre lies (a temple made as a bar has as many vertices at its hinge,
    // in the front's depth, as at its tip: a vote by vertices ties)
    if (pc.count >= 3) {
      // (one piece or two: the temples fused to the front, split by position as above)
      const lo = new Float64Array(3 * pc.count).fill(Infinity), hi = new Float64Array(3 * pc.count).fill(-Infinity);
      for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { const x = cloth.pos[3 * v + k], i = 3 * pc.label[v] + k; lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); }
      const of = (k: number) => { const x = (lo[3 * k] + hi[3 * k]) / 2, z = (lo[3 * k + 2] + hi[3 * k + 2]) / 2; return z < zf - frontDepth && Math.abs(x - cx) > 0.3 * width ? (x - cx > 0 ? 1 : 2) : 0; };
      const byPiece = Uint8Array.from(pc.label, (k) => of(k));
      // (the frame with its temples moulded on and its lenses apart, the sunglasses pack's black and blue pairs: no
      // piece lies behind at a side, so a piece that spans the front's width and runs back is split by position)
      const spans = (k: number) => lo[3 * k] < cx - 0.3 * width && hi[3 * k] > cx + 0.3 * width && lo[3 * k + 2] < zf - frontDepth;
      const found = byPiece.includes(1) && byPiece.includes(2);
      for (let v = 0; v < n; v++) if (found || !spans(pc.label[v])) part[v] = byPiece[v];
    }
    const of = (p: number) => { const o: number[] = []; for (let v = 0; v < n; v++) if (part[v] === p) o.push(v); return o; };
    const front = of(0), tl = of(1), tr = of(2);
    if (!tl.length || !tr.length) report.issues.push({ level: 'error', message: 'eyewear: no temples found (the parts behind the front at each side)' });
    else {
      const argBy = (ids: number[], f: (p: V3) => number) => ids.reduce((a, v) => (f(getv(cloth.pos, v)) > f(getv(cloth.pos, a)) ? v : a), ids[0]);
      const bridge = argBy(front, (p) => -Math.abs(p[0] - cx) * 10 + p[1]);
      eyewear = { bridgeAnchor: bridge, hingeL: argBy(tl, (p) => p[2]), hingeR: argBy(tr, (p) => p[2]), templeTipL: argBy(tl, (p) => -p[2]), templeTipR: argBy(tr, (p) => -p[2]) };
      eyewearParts = part;
      // each part a rigid group: the front 1, the temples 2 and 3 (G4: placed, not bent)
      for (let v = 0; v < n; v++) group[v] = part[v] + 1;
      rigid.length = 0;
      (['front', 'temple.L', 'temple.R'] as const).forEach((nm, i) => rigid.push({ id: i + 1, name: nm, mode: 'rigid', vertices: part.reduce((s2, x) => s2 + (x === i ? 1 : 0), 0) }));
      // the landmark solve on the reference itself: the front pushed CLEAR off the face, the temples aimed where they
      // are (their offsets from the ear tops are the file's); the QA reports how far the tips sit from the ear tops
      const E = new js.WardrobeEyewear(cloth.pos, part, Uint32Array.from([bridge, eyewear.hingeL, eyewear.hingeR, eyewear.templeTipL, eyewear.templeTipR]), lm);
      try { ctx.W.set(ctx.ref.pos); cloth.pos = E.solve(ctx.W, lm, true, new Float32Array(0)); } finally { E.free(); }
    }
  }
  // tint slots: the cloth's main material takes the category's class; a sole's material SOLE; the rest as authored
  const area = new Float64Array(cloth.materials.length);
  for (let t = 0; t < cloth.tri.length / 3; t++) {
    const a = getv(cloth.pos, cloth.tri[3 * t]), b = getv(cloth.pos, cloth.tri[3 * t + 1]), c = getv(cloth.pos, cloth.tri[3 * t + 2]);
    const e = sub(b, a), f = sub(c, a);
    area[cloth.mat[t]] += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
  }
  const main = area.indexOf(Math.max(...area));
  const layer = opts.layer ?? spec.layer;
  const mainClass: TintClass = spec.part === 'top' ? (layer === 'outer' || layer === 'mid' ? 'OUTER' : 'TOP') : spec.part === 'bottom' ? 'BOTTOM' : category === 'footwear' ? 'SHOES' : 'ACC';
  const tintSlots: GarmentManifest['tintSlots'] = [{ name: 'main', materialIndex: main, class: mainClass, default: cloth.materials[main]?.baseColor ?? [0.8, 0.8, 0.8] }];
  cloth.materials.forEach((m, i) => {
    // a name of its own each (a shoe's sole and its heel's sole are two slots of the class)
    const soles = tintSlots.filter((s) => s.class === 'SOLE').length;
    if (i !== main && /sole/i.test(m.name)) tintSlots.push({ name: soles ? `sole.${soles + 1}` : 'sole', materialIndex: i, class: 'SOLE', default: m.baseColor });
  });
  let sides: DetectReport['sides'];
  if (spec.part === 'bottom') {
    const sd = js.wardrobe_sides(cloth.pos, cloth.tri, Float32Array.from(ctx.ref.landmarks.crotch));
    sides = { left: 0, right: 0, middle: 0 };
    for (const x of sd) { if (x > 0) sides.left++; else if (x < 0) sides.right++; else sides.middle++; }
  }
  const suggested = report.detect?.suggested ?? [];
  report.ms.detect = now() - t0;
  const d: DetectReport = { category, suggested, openings, unmatchedLoops, loopsFrom: rims ? 'rims' : loops.length ? 'edges' : 'none', ...(banded.length ? { banded } : {}), rigid, tintSlots, heel, eyewear, eyewearParts, sides };
  report.detect = d;
  return d;
}

// ---------------------------------------------------------------- H4–H5: compute

/** the render vertices of a level: one a (cloth vertex, UV) pair; the triangles over them, sorted by material */
function renderSplit(lvTri: ArrayLike<number>, corner: ArrayLike<number>, cloth: Cloth, cmap: Map<number, number>): { split: number[]; uvs: number[]; indices: number[]; groups: Level['groups'] } {
  const nt = lvTri.length / 3;
  const order = Array.from({ length: nt }, (_, t) => t).sort((a, b) => cloth.mat[Math.floor(corner[3 * a] / 3)] - cloth.mat[Math.floor(corner[3 * b] / 3)] || a - b);
  const ids = new Map<string, number>();
  const split: number[] = [], uvs: number[] = [], indices: number[] = [];
  const groups: Level['groups'] = [];
  for (const t of order) {
    const m = cloth.mat[Math.floor(corner[3 * t] / 3)];
    if (!groups.length || groups.at(-1)!.material !== m) groups.push({ material: m, first: indices.length / 3, count: 0 });
    groups.at(-1)!.count++;
    for (let k = 0; k < 3; k++) {
      const c = cmap.get(lvTri[3 * t + k])!;
      const src = corner[3 * t + k];
      const u = cloth.uv ? cloth.uv[2 * src] : 0, w = cloth.uv ? cloth.uv[2 * src + 1] : 0;
      const key = `${c},${u},${w}`;
      let r = ids.get(key);
      if (r === undefined) { r = split.length; ids.set(key, r); split.push(c); uvs.push(u, w); }
      indices.push(r);
    }
  }
  return { split, uvs, indices, groups };
}

const bits = (w: Uint32Array) => { let n = 0; for (let x of w) { while (x) { x &= x - 1; n++; } } return n; };

const SETTLE_DEPTH = 0.005, SETTLE_RADIUS = 0.03;

/** §10 step 5, the pre-fit check: the garment on the reference, its penetration and strain before any push-out; then
 *  (unless `pushOut` is 'none') that push-out applied to the rest. A garment made on another body pokes into this one,
 *  and the fit's push-out moves each vertex alone, a crumple the fit's strain would carry to every body: so its move is
 *  smoothed over the cloth and the push repeated, a few rounds (the cloth draped over what poked through), and the last
 *  push taken as it is. The rest is then the garment as it sits on the reference, and the fit is measured from there */
export function settle(cloth: Cloth, d: DetectReport, category: Category, opts: ImportOptions, ctx: ImportContext, report: Report): Cloth {
  const spec = categorySpec(category);
  if (spec.fit === 'landmark' || !spec.binds.length) return cloth;
  const t0 = now();
  const js = ctx.js, n = cloth.pos.length / 3;
  const scaled = Uint8Array.from(d.rigid.filter((r) => r.mode === 'rigidScaled').map((r) => r.id));
  const loops = d.openings.map((o) => ({ name: o.name, loop: o.loop })).filter((o) => o.loop.length >= 3);
  const nb: number[][] = Array.from({ length: n }, () => []);
  for (let t = 0; t < cloth.tri.length; t += 3) for (let c = 0; c < 3; c++) { const a = cloth.tri[t + c], b = cloth.tri[t + ((c + 1) % 3)]; nb[a].push(b); nb[b].push(a); }
  const make = (P: Float32Array) => {
    const X = new js.WardrobeGarment(P, cloth.tri, cloth.group, scaled, Uint32Array.from(loops.flatMap((o) => o.loop)), category, opts.template);
    if (loops.length) X.set_openings(JSON.stringify(loops));
    if (category === 'footwear') {
      X.set_anchored(Uint8Array.from(d.rigid.filter((r) => (spec.anchored ?? []).some((a) => r.name.startsWith(a))).map((r) => r.id)));
      X.set_toe_stiffness(d.heel?.toeStiffness ?? 0.6);
    }
    ctx.W.set(ctx.ref.pos);
    X.bind(ctx.W, true);
    return X;
  };
  const ROUNDS = 4, MOVED = 0.001, STEP = 0.015, REACH = 0.06;
  // the smoothing's reach, SETTLE_RADIUS, in passes of the cloth's own edges (a pass spreads about an edge)
  let edge = 0;
  for (let t = 0; t < cloth.tri.length; t += 3) edge += len(sub(getv(cloth.pos, cloth.tri[t]), getv(cloth.pos, cloth.tri[t + 1])));
  edge /= Math.max(1, cloth.tri.length / 3);
  const PASSES = Math.max(2, Math.min(60, Math.round((SETTLE_RADIUS / Math.max(edge, 1e-4)) ** 2)));
  let pos = cloth.pos.slice(), rounds = 0, penetration = 0;
  for (let r = 0; r <= ROUNDS + 1; r++) {
    const X = make(pos);
    try {
      if (r === 0) {
        X.fit(ctx.W, false);
        const rp = JSON.parse(X.report(ctx.W));
        report.prefit = { penetration: rp.penetration, strainFailArea: rp.fitStrainFailArea, deepestMm: (rp.deepest ?? 0) * 1000 };
        // (not footwear: a shoe is made round another foot, and its fit pitches it, breaks it at the ball and anchors
        // its sole (G3); pushed out on the reference's foot it would be a different shoe)
        // a garment only grazing the skin (none of it deeper than SETTLE_DEPTH) is left to the fit's own push-out: a
        // settle would only let it out everywhere (the MakeHuman tee, 1.6 mm in at most, grew 5 mm looser and strained more)
        if (opts.pushOut === 'none' || (rp.deepest ?? 0) > -SETTLE_DEPTH) return cloth;
        // (not footwear: a shoe is made round another foot, and its fit pitches it, breaks it at the ball and anchors
        // its sole, G3; pushed out on the reference's flat foot its upper tore off its sole)
        if (category === 'footwear') return cloth;
      }
      const P = X.fit(ctx.W, true);
      penetration = JSON.parse(X.report(ctx.W)).penetration;
      if (r === ROUNDS + 1) break;
      const D = new Float32Array(3 * n);
      let movedCount = 0;
      for (let v = 0; v < n; v++) {
        let m = 0;
        for (let k = 0; k < 3; k++) { D[3 * v + k] = P[3 * v + k] - pos[3 * v + k]; m += D[3 * v + k] ** 2; }
        if (m > MOVED * MOVED) movedCount++;
      }
      if (movedCount <= 0.002 * n) break;
      rounds++;
      if (r === ROUNDS) {
        // the last push as the fit makes it (smooth over the cage), within REACH too
        for (let v = 0; v < n; v++) {
          let x = P[3 * v] - cloth.pos[3 * v], y = P[3 * v + 1] - cloth.pos[3 * v + 1], z = P[3 * v + 2] - cloth.pos[3 * v + 2];
          const t = Math.hypot(x, y, z);
          if (t > REACH) { x *= REACH / t; y *= REACH / t; z *= REACH / t; }
          pos[3 * v] = cloth.pos[3 * v] + x; pos[3 * v + 1] = cloth.pos[3 * v + 1] + y; pos[3 * v + 2] = cloth.pos[3 * v + 2] + z;
        }
        continue;
      }
      // smoothed over the cloth: a rigid group's vertices keep the fit's own move (it kept them rigid)
      for (let k = 0; k < PASSES; k++) {
        const E = D.slice();
        for (let v = 0; v < n; v++) {
          if (cloth.group[v] || !nb[v].length) continue;
          let x = 0, y = 0, z = 0;
          for (const u of nb[v]) { x += E[3 * u]; y += E[3 * u + 1]; z += E[3 * u + 2]; }
          const w = 0.5 / nb[v].length;
          D[3 * v] = 0.5 * E[3 * v] + w * x; D[3 * v + 1] = 0.5 * E[3 * v + 1] + w * y; D[3 * v + 2] = 0.5 * E[3 * v + 2] + w * z;
        }
      }
      // a round moves a vertex at most STEP, the rounds at most REACH from where the file put it: deeper is the
      // alignment's to fix, not the settle's (a pinch the push-out can't clear would otherwise be pushed every round)
      for (let v = 0; v < n; v++) {
        let dx = D[3 * v], dy = D[3 * v + 1], dz = D[3 * v + 2];
        const m = Math.hypot(dx, dy, dz);
        if (m > STEP) { dx *= STEP / m; dy *= STEP / m; dz *= STEP / m; }
        let x = pos[3 * v] + dx - cloth.pos[3 * v], y = pos[3 * v + 1] + dy - cloth.pos[3 * v + 1], z = pos[3 * v + 2] + dz - cloth.pos[3 * v + 2];
        const t = Math.hypot(x, y, z);
        if (t > REACH) { x *= REACH / t; y *= REACH / t; z *= REACH / t; }
        pos[3 * v] = cloth.pos[3 * v] + x; pos[3 * v + 1] = cloth.pos[3 * v + 1] + y; pos[3 * v + 2] = cloth.pos[3 * v + 2] + z;
      }
    } finally { X.free(); }
  }
  const moves: number[] = [];
  for (let v = 0; v < n; v++) moves.push(Math.hypot(pos[3 * v] - cloth.pos[3 * v], pos[3 * v + 1] - cloth.pos[3 * v + 1], pos[3 * v + 2] - cloth.pos[3 * v + 2]));
  moves.sort((a, b) => a - b);
  report.prefit!.settled = { rounds, movedMm: moves[n - 1] * 1000, p90Mm: moves[Math.floor(0.9 * (n - 1))] * 1000, penetration };
  report.ms.settle = now() - t0;
  return rounds ? { ...cloth, pos } : cloth;
}

/** ADR-0030: how a made garment's own correctives are fitted: the cloth found inside moved out to `margin` over the
 *  skin, the move spread `reach` along the cloth, at most `rounds` times a pose, over every pose `passes` times. The
 *  poses: each body key's (its bone alone at its angle), then both legs together over the hips' and knees' range, the
 *  keys' angles and between them (a pose between two keys drives both, and the cloth there is neither key's) */
export const OWN_CORRECTIVES = {
  margin: 0.002, reach: 0.04, rounds: 4, passes: 2,
  legs: { hip: [45, 90, 110, 130], knee: [0, 90, 140] },
  /** Bespoke D6: a hang's strides, one thigh forward by each, the other back by half of it with its knee bent by
   *  KNEE_SHARE of it (each way round) */
  strides: [20, 35, 55], strideKnee: 0.6,
  /** Bespoke D6: a hang's knees sampled between the keys too (a hang's lap and hem ride both thighs and both shins,
   *  and a pose between two knee keys drives both) */
  hangKnee: [45, 115],
  /** Bespoke D6: a hang's run: each leg kicked back (its thigh back by kickHip°, its knee at each of kickKnee), and a
   *  running stride (one thigh forward by run.hip with its knee at run.knee, the other kicked back at the deeper kick):
   *  the calf rising behind lifts the back hem, as the drape finds it */
  kickHip: 10, kickKnee: [45, 60, 90, 120], run: { hip: 60, knee: 90 },
  /** Bespoke D6 (ADR-0034): a hang's push spread wider (m): its cloth stands off the legs, and a move over the
   *  default's 4 cm stood as a dent */
  hangReach: 0.1,
  /** Bespoke D6: how far a hang's push may lift its hem's cloth over a limb (own_push's `lift`, m): a calf raised
   *  behind lifts the hem over it */
  hangLift: 0.08,
  /** Bespoke D6: a hang's pushed shapes smoothed over `radius` of the cloth (m, own_smooth) and pushed again on the
   *  figures and the reference, `rounds` times; moves under `floor` (m) dropped */
  hangSmooth: { radius: 0.1, floor: 0.0005, rounds: 2 },
  /** ADR-0030 (amended 28 Nov): a bare armhole's arms (bareArmholes), both swung forward together by each of `forward`
   *  (between the rest and the shoulder's 90° key) with the elbows at each of `elbow` (the forearm's keys' angles and
   *  none). Its cloth keeps no arm bone, so the arm hanging by the side passes it when it swings, and the keys alone
   *  left that swing to no pose: a women's tank's armhole foot stood 6 mm into the arm 30° forward, its binding's 830
   *  vertices with it (2.92 % of the tank on the thin woman; sampled at 20°, 40° and 60°, 1.71 % on the 80-year-old;
   *  the elbows left straight, 1.84 %) */
  arms: { forward: [30, 60], elbow: [0, 90, 145] },
};

/** ADR-0030 (amended 28 Nov): whether a garment's armholes are bare (a tank's, a vest's: an armhole opening made, its
 *  category's skin no arm bone), and the arm moves past the cloth rather than with it */
export const bareArmholes = (d: DetectReport): boolean => d.openings.some((o) => o.name.startsWith('armhole.'));

/** ADR-0030: how a made garment's carried correctives are made (WardrobeGarment::set_correctives): the body's through
 *  the binding, faded to the garment's own by the body's rule where its weights part from the body's at a key. The
 *  runtime's Fitter sets the same for a garment with a recipe */
export const CORRECTIVES_MADE = 4;

/** the poses ownCorrectives samples, as wardrobe_street_pose's turns (a hang's strides too, a bare armhole's arms) */
function ownPoses(keyTurns: unknown[], hang: boolean, arms = false): unknown[] {
  const FWD = [-1, 0, 0], KNEE = [1, 0, 0], out = [...keyTurns];
  const knees = hang ? [...OWN_CORRECTIVES.legs.knee, ...OWN_CORRECTIVES.hangKnee].sort((a, b) => a - b) : OWN_CORRECTIVES.legs.knee;
  for (const h of OWN_CORRECTIVES.legs.hip) for (const k of knees) {
    out.push([['thighL', FWD, h], ['thighR', FWD, h], ...(k ? [['shinL', KNEE, k], ['shinR', KNEE, k]] : [])]);
  }
  if (arms) for (const a of OWN_CORRECTIVES.arms.forward) for (const e of OWN_CORRECTIVES.arms.elbow) {
    out.push([['upperArmL', FWD, a], ['upperArmR', FWD, a], ...(e ? [['forearmL', FWD, e], ['forearmR', FWD, e]] : [])]);
  }
  if (hang) for (const [f, b] of [['L', 'R'], ['R', 'L']]) {
    const O = OWN_CORRECTIVES, kick = Math.max(...O.kickKnee);
    for (const a of O.strides) out.push([[`thigh${f}`, FWD, a], [`thigh${b}`, FWD, -a / 2], [`shin${b}`, KNEE, a * O.strideKnee]]);
    for (const k of O.kickKnee) out.push([[`thigh${b}`, FWD, -O.kickHip], [`shin${b}`, KNEE, k]]);
    out.push([[`thigh${f}`, FWD, O.run.hip], [`shin${f}`, KNEE, O.run.knee], [`thigh${b}`, FWD, -O.kickHip], [`shin${b}`, KNEE, kick]]);
  }
  return out;
}

/** Bespoke D6 (ADR-0034): a hang's drape at tool time. Each pose that turns a leg is reached in `steps` steps from the
 *  rest (each bone's turn a share of its angle), `frames` frames solved at each and `settle` more at the pose; the
 *  cloth rides the skinning and falls from there (drape.rs). The drapes less the skinned cloth are fitted to the keys'
 *  shapes by least squares over every pose (`ridge` the shapes' weight) */
export const OWN_DRAPE = { steps: 15, frames: 2, settle: 30, ridge: 0.05, smooth: 0.05 };

/** Bespoke D6 (P5.3, ADR-0034): a hang's own correctives mirrored like the body's. A garment is its own mirror when
 *  each cloth vertex's mirror (x negated, at the street rest) is within MIRROR_TOL of a vertex, for all but MIRROR_OUT
 *  of them; a side slit or a single strap isn't, and keeps each side's own */
export const MIRROR = { tol: 0.002, out: 0.02 };

/** each left key's shape and its right twin's (and a midline key's with itself) made one another's mirror: each vertex
 *  takes the larger move of its own and its mirror's, mirrored (so a push is never halved). Whether it mirrored */
function mirrorOwn(js: Wasm, ctx: ImportContext, X: InstanceType<Wasm['WardrobeGarment']>): boolean {
  const P = X.street_rest(), n = P.length / 3, cell = 0.01;
  const grid = new Map<string, number[]>();
  const keyOf = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let v = 0; v < n; v++) { const k = keyOf(P[3 * v], P[3 * v + 1], P[3 * v + 2]); (grid.get(k) ?? grid.set(k, []).get(k)!).push(v); }
  const mirror = new Int32Array(n).fill(-1);
  let off = 0;
  for (let v = 0; v < n; v++) {
    const x = -P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let best = -1, bd = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const u of grid.get(`${cx + i},${cy + j},${cz + k}`) ?? []) {
      const d = Math.hypot(P[3 * u] - x, P[3 * u + 1] - y, P[3 * u + 2] - z);
      if (d < bd) { bd = d; best = u; }
    }
    if (bd > MIRROR.tol) off++;
    mirror[v] = bd <= MIRROR.tol ? best : -1;
  }
  if (off > MIRROR.out * n) return false;
  const turns = JSON.parse(js.wardrobe_key_turns(ctx.H)) as [string, number[], number][][];
  const twin = turns.map((t, i) => {
    const [b, ax, deg] = t[0], other = b.endsWith('L') ? `${b.slice(0, -1)}R` : b.endsWith('R') ? `${b.slice(0, -1)}L` : b;
    return other === b ? i : turns.findIndex((u) => u[0][0] === other && u[0][2] === deg && u[0][1].every((a, c) => Math.abs(a - ax[c]) < 1e-6));
  });
  const count = X.own_corrective_count();
  const dense = Array.from({ length: Math.max(count, turns.length) }, (_, k) => {
    const d = new Float32Array(3 * n);
    if (k < count) { const ids = X.own_corrective_ids(k), dl = X.own_corrective_deltas(k); ids.forEach((v, i) => d.set(dl.subarray(3 * i, 3 * i + 3), 3 * v)); }
    return d;
  });
  const out = dense.map((d) => d.slice());
  const done = new Set<number>();
  for (let k = 0; k < turns.length; k++) {
    const t = twin[k];
    if (t < 0 || done.has(k)) continue;
    done.add(k); done.add(t);
    const A = dense[k], B = dense[t], a = out[k], b = out[t];
    // a's vertex v: the larger of its own move and its mirror's in B, mirrored; then B's as a's mirror
    for (let v = 0; v < n; v++) {
      const u = mirror[v];
      if (u < 0) continue;
      const own = Math.hypot(A[3 * v], A[3 * v + 1], A[3 * v + 2]), mir = Math.hypot(B[3 * u], B[3 * u + 1], B[3 * u + 2]);
      if (mir > own) { a[3 * v] = -B[3 * u]; a[3 * v + 1] = B[3 * u + 1]; a[3 * v + 2] = B[3 * u + 2]; }
    }
    for (let u = 0; u < n; u++) { const v = mirror[u]; if (v >= 0) { b[3 * u] = -a[3 * v]; b[3 * u + 1] = a[3 * v + 1]; b[3 * u + 2] = a[3 * v + 2]; } }
  }
  const keys: number[] = [], counts: number[] = [], ids: number[] = [], deltas: number[] = [];
  out.forEach((d, k) => {
    let c = 0;
    for (let v = 0; v < n; v++) if (d[3 * v] ** 2 + d[3 * v + 1] ** 2 + d[3 * v + 2] ** 2 > 1e-10) { ids.push(v); deltas.push(d[3 * v], d[3 * v + 1], d[3 * v + 2]); c++; }
    if (c) { keys.push(k); counts.push(c); }
  });
  X.set_own_correctives(Uint32Array.from(keys), Uint32Array.from(counts), Uint32Array.from(ids), Float32Array.from(deltas));
  return true;
}

/** a pose's turns at a share of their angles (wardrobe_street_pose's [bone, axis, degrees]) */
const turnsAt = (t: unknown, f: number) => (t as [string, number[], number][]).map(([b, ax, a]) => [b, ax, a * f]);

/** ADR-0030 (amended): a made garment's own correctives the cloth's alone, its rigid parts' moves dropped (`rigid` each
 *  vertex's rigid group, 0 the cloth). own_push moves each vertex it finds inside on its own, which would bend a rigid
 *  part, and a rigid part rides one bone whole (skin::rigid), so where bones blend under it the street rest can leave
 *  it in the skin, and found there at every key's pose its push went into every key: a bodysuit's middle snap, under
 *  the crotch, rode the right thigh and the street rest put it 7 mm into the left; where one pose drives several keys
 *  (the arms raised, both shoulders') the pushes added up and threw the whole snap 19 mm into the body, 4.6 % of the
 *  bodysuit inside over the poses once its snaps were 114 vertices each. Its cloth's moves are its own: the snaps
 *  are pieces of their own, and own_push spreads a move along the cloth's edges */
function clothOnly(X: InstanceType<Wasm['WardrobeGarment']>, rigid: Uint8Array): void {
  const keys: number[] = [], counts: number[] = [], ids: number[] = [], deltas: number[] = [];
  let dropped = 0;
  for (let k = 0; k < X.own_corrective_count(); k++) {
    const I = X.own_corrective_ids(k), D = X.own_corrective_deltas(k);
    let c = 0;
    I.forEach((v, i) => {
      if (rigid[v]) { dropped++; return; }
      ids.push(v); deltas.push(D[3 * i], D[3 * i + 1], D[3 * i + 2]); c++;
    });
    if (c) { keys.push(k); counts.push(c); }
  }
  if (dropped) X.set_own_correctives(Uint32Array.from(keys), Uint32Array.from(counts), Uint32Array.from(ids), Float32Array.from(deltas));
}

/** ADR-0030: a made garment's own correctives on its reference (`X` reposed there, ctx.H's street and full rig made):
 *  in each sampled pose, the cloth the check would call inside pushed out and kept as the garment's own shapes for
 *  the keys the pose drives (own_push), over and again until nothing is inside or the rounds are spent. A hang
 *  (Bespoke D6, ADR-0034) is draped first, in every pose that turns a leg, and the drapes fitted to the keys
 *  (OWN_DRAPE); the push then clears what is left. A bare armhole's (`arms`, not a hang's) takes its arms' swing too
 *  and is pushed out of the band's arm figures before the reference (ctx.armFigures). Its rigid parts (`rigid`, each
 *  vertex's group) keep none (clothOnly). The body and the rig are left at the rest */
function ownCorrectives(js: Wasm, ctx: ImportContext, X: InstanceType<Wasm['WardrobeGarment']>, which: number, hang: boolean, drape: boolean, fitted: Float32Array, rigid: Uint8Array, arms = false): { drapePoses: number; drapeFrames: number; drapeMs: number; pushPoses: number; pushMs: number; mirrored?: boolean } {
  const cost: { drapePoses: number; drapeFrames: number; drapeMs: number; pushPoses: number; pushMs: number; mirrored?: boolean } = { drapePoses: 0, drapeFrames: 0, drapeMs: 0, pushPoses: 0, pushMs: 0 };
  arms &&= !hang;
  const poses = ownPoses(JSON.parse(js.wardrobe_key_turns(ctx.H)) as unknown[], hang, arms);
  const legs = (t: unknown) => (t as [string][]).some(([b]) => b.startsWith('thigh') || b.startsWith('shin'));
  const at = (t: unknown) => {
    const m = t instanceof Float32Array ? t : js.wardrobe_street_pose(ctx.H, JSON.stringify(t));
    ctx.H.pose(m, 2);
    ctx.W.set(js.wardrobe_body_pose(ctx.H, m, 2));
  };
  const O = OWN_CORRECTIVES, reach = hang ? O.hangReach : O.reach, lift = hang ? O.hangLift : 0;
  const push = (passes = O.passes) => {
    // (a hang's: the game's own frames too, on the body H is baked at)
    const all = hang && ctx.motion ? [...poses, ...ctx.motion()] : poses, t0 = performance.now();
    cost.pushPoses += all.length * passes;
    for (let pass = 0; pass < passes; pass++) {
      for (const t of all) {
        at(t);
        for (let r = 0; r < O.rounds; r++) if (!X.own_push(ctx.W, ctx.H, which, O.margin, reach, lift)) break;
      }
    }
    cost.pushMs += performance.now() - t0;
  };
  type Figure = NonNullable<ImportContext['figures']>[number];
  const onFigure = (f: Figure) => { f.bake(); ctx.W.set(f.pos); X.repose(ctx.W, ctx.H, X.fit(ctx.W, true)); };
  const backToReference = (figs: Figure[]) => {
    figs[0].unbake();
    ctx.W.set(ctx.ref.pos);
    const stack = new js.WardrobeStack(ctx.W);
    try { X.fit_over(ctx.W, stack, true); } finally { stack.free(); }
    X.repose(ctx.W, ctx.H, fitted);
  };
  try {
    if (hang) {
      // (draped on the band's fullest figure, the garment fitted and reposed there; pushed on each figure and then on
      // the reference as it was, the shapes smoothed between rounds of that)
      const figs = ctx.figures ?? [], D = OWN_DRAPE;
      const onReference = () => backToReference(figs);
      const pushAll = (passes: number) => { for (const f of figs) { onFigure(f); push(passes); } if (figs.length) onReference(); push(passes); };
      if (figs.length && drape) onFigure(figs[0]);
      if (drape) try {
        const t0 = performance.now();
        for (const t of poses.filter(legs)) {
          for (let s = 0; s <= D.steps; s++) {
            at(turnsAt(t, s / D.steps));
            const frames = s === D.steps ? D.settle : s ? D.frames : 0;
            X.drape_step(ctx.W, ctx.H, which, s === 0, frames);
            cost.drapeFrames += frames;
          }
          X.drape_record(ctx.H, which);
          cost.drapePoses++;
        }
        X.drape_fit(D.ridge, D.smooth);
        cost.drapeMs = performance.now() - t0;
      } finally {
        if (figs.length) onReference();
      }
      const S = O.hangSmooth;
      pushAll(O.passes);
      for (let r = 0; r < S.rounds; r++) { X.own_smooth(S.radius, S.floor); pushAll(1); }
      // (dropped before the mirror too, so no cloth takes a rigid part's move as its twin's)
      clothOnly(X, rigid);
      cost.mirrored = mirrorOwn(js, ctx, X);
    } else if (arms && ctx.armFigures?.length) {
      // (a bare armhole pushed out of each arm figure, fitted and reposed there, and then of the reference as it was)
      for (const f of ctx.armFigures) { onFigure(f); push(); }
      backToReference(ctx.armFigures);
      push();
    } else push();
    clothOnly(X, rigid);
  } finally {
    ctx.H.pose(js.wardrobe_street_pose(ctx.H, '[]'), 2);
    ctx.W.set(ctx.ref.pos);
  }
  return cost;
}

/** each street level's triangles by what the garment is (Kobina, 28 Nov 2026: "align LODs for body, hair, clothing"):
 *  at least the floor, at most the ceiling, the skin it hides there between them. The skin hidden alone was the
 *  target, and an eased garment hides little of it: a shoe of 56 triangles at near, a wedge with the foot through it,
 *  a tee of 64; and a cut its pieces held stayed at the editor's thousands down to far. The ceilings keep a dressed
 *  person in §11.1's budgets (near ≤ 7k, middle ≤ 1.6k, far ≤ 450, the body's own share hidden under the clothes);
 *  the floors keep each garment's silhouette at the level's distance (13–20 m, 30–70 m, beyond). A pair of shoes is
 *  one garment */
export const LEVEL_SPAN: Record<'top' | 'dress' | 'bottom' | 'hat' | 'glasses' | 'shoes', Record<'near' | 'middle' | 'far', [number, number]>> = {
  top: { near: [700, 1400], middle: [220, 340], far: [90, 130] },
  dress: { near: [1000, 2000], middle: [280, 420], far: [110, 160] },
  bottom: { near: [600, 1200], middle: [160, 260], far: [60, 90] },
  hat: { near: [200, 400], middle: [48, 96], far: [16, 32] },
  glasses: { near: [160, 320], middle: [40, 80], far: [12, 24] },
  shoes: { near: [300, 600], middle: [72, 144], far: [64, 96] },
};
/** the share of the editor level's area a street level cut keeps, or it is cut again higher (compute: the cut
 *  folding a part away). Below it at near (13–20 m) a hat without its crown shows; the farther levels lose a little
 *  more to their coarseness, a tee's far 86–94 % */
export const KEEP_AREA = { near: 0.9, middle: 0.8, far: 0.7 } as const;
/** the area of triangles over positions (3 a vertex) */
function areaOf(pos: Float32Array, tri: Uint32Array): number {
  let a = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const i = 3 * tri[t], j = 3 * tri[t + 1], k = 3 * tri[t + 2];
    const ux = pos[j] - pos[i], uy = pos[j + 1] - pos[i + 1], uz = pos[j + 2] - pos[i + 2];
    const vx = pos[k] - pos[i], vy = pos[k + 1] - pos[i + 1], vz = pos[k + 2] - pos[i + 2];
    a += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return a;
}
const spanOf = (category: Category) => {
  const sp = categorySpec(category);
  return LEVEL_SPAN[sp.fills?.length ? 'dress' : (sp.part as keyof typeof LEVEL_SPAN)] ?? LEVEL_SPAN.top;
};

/** A bound garment level made ready on the reference, as compute makes each one: its openings, a shoe's anchored groups
 *  and toe, the bind, the skin's transfer, a made garment's correctives, its fit over nothing worn and its cages, and
 *  the repose for the correctives. The fitted positions and the cages, for its file (X.lod). Shared with the street
 *  levels remade from a pack's own editor level (tools/human/wardrobe/remesh_levels.mjs; Adam at scale, items 3 and 4,
 *  14 Dec 2026), so a level is made one way. `stage` is told each step as it starts (compute's progress) */
export function bindLevel(ctx: ImportContext, X: Accra.WardrobeGarment, a: { loops: { name: string; loop: number[] }[]; shoe?: { anchored: Uint8Array; toe: number }; hangSlit?: { at: number; top: number }; made: boolean; lm: string; stage?: (what: string) => void }): { fitted: Float32Array; cages: Float32Array } {
  if (a.loops.length) X.set_openings(JSON.stringify(a.loops));
  if (a.shoe) {
    X.set_anchored(a.shoe.anchored);
    X.set_toe_stiffness(a.shoe.toe);
  }
  ctx.W.set(ctx.ref.pos);
  a.stage?.('bind');
  X.bind(ctx.W, true);
  a.stage?.('skin');
  if (a.hangSlit) X.set_hang_slit(a.hangSlit.at, a.hangSlit.top);
  X.transfer_skin(ctx.W, ctx.R, a.lm);
  // a made garment's correctives: the body's faded to its own by the body's rule where its weights part (ADR-0030)
  if (a.made) X.set_correctives(CORRECTIVES_MADE);
  a.stage?.('cages');
  const stack = new ctx.js.WardrobeStack(ctx.W);
  let cages: Float32Array, fitted: Float32Array;
  try { fitted = X.fit_over(ctx.W, stack, true); cages = X.cages(ctx.W); } finally { stack.free(); }
  // the correctives: the fitted garment reposed on the reference (ctx.H baked there, its street and pose prepared)
  a.stage?.('correctives');
  X.repose(ctx.W, ctx.H, fitted);
  return { fitted, cages };
}

/** H4–H5: every level cut, bound, skinned, its correctives, cages and hide mask, as HGLD; and the manifest */
export function compute(cloth: Cloth, d: DetectReport, opts: ImportOptions, ctx: ImportContext, report: Report): Imported {
  const js = ctx.js, category = d.category, spec = categorySpec(category);
  const emit = (stage: string, done: number, of: number, note?: string) => ctx.progress?.({ stage, done, of, note });
  const key = Uint32Array.from({ length: cloth.tri.length / 3 }, (_, t) => cloth.mat[t] | (cloth.group[cloth.tri[3 * t]] << 16));
  const uvFlat = cloth.uv ?? new Float32Array(0);
  const steps = LEVEL_NAMES.length * 6 + 2;
  let step = 0;
  const lm = JSON.stringify(Object.fromEntries(Object.entries(ctx.ref.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p)])));
  // the editor level: the cloth, cut to the budget when over it
  const cut = (pos: Float32Array, tri: Uint32Array, uv: Float32Array, k: Uint32Array, target: number) => {
    const r = js.wardrobe_reduce(pos, tri, uv, k, target);
    const nt = (r.length - 3) / 6, T = new Uint32Array(3 * nt), C = new Uint32Array(3 * nt);
    for (let t = 0; t < nt; t++) { T.set(r.subarray(6 * t, 6 * t + 3), 3 * t); C.set(r.subarray(6 * t + 3, 6 * t + 6), 3 * t); }
    return { tri: T, corner: C, collapses: r[r.length - 3], refused: r[r.length - 2] };
  };
  const identity = { tri: cloth.tri, corner: Uint32Array.from({ length: cloth.tri.length }, (_, i) => i) };
  emit('cut', step++, steps, 'the editor level');
  const made = opts.made;
  const nLevels = opts.preview ? 1 : LEVEL_NAMES.length;
  if (made && made.length !== nLevels) throw new Error(`made levels: ${made.length}, not ${nLevels}`);
  let editorCut = made ? made[0] : identity;
  if (made) {
    if (made[0].tri.length / 3 > spec.budget) report.issues.push({ level: 'error', message: `the editor level was made at ${made[0].tri.length / 3} triangles, over the ${spec.budget} budget` });
  }
  // (a MakeHuman asset lightened, ImportOptions.remesh: the cut to that share of what it would be, its vertices kept)
  const editorTarget = opts.mhclo && opts.remesh && opts.remesh < 1 ? Math.round(opts.remesh * Math.min(cloth.tri.length / 3, spec.budget)) : spec.budget;
  if (!made && cloth.tri.length / 3 > editorTarget) {
    editorCut = cut(cloth.pos, cloth.tri, uvFlat, key, editorTarget);
    // (held over the budget by its UV seams, Sagerfrog's Glasses 03 a UV island a quad: cut again across them, as a
    // street level is below. A triangle across a seam takes each corner's UV from its own side)
    if (editorCut.tri.length / 3 > spec.budget && uvFlat.length) {
      const r2 = cut(cloth.pos, cloth.tri, new Float32Array(0), key, editorTarget);
      if (r2.tri.length / 3 <= spec.budget) {
        report.issues.push({ level: 'warn', message: `the editor level cut across its UV seams: ${editorCut.tri.length / 3} triangles held by them, ${r2.tri.length / 3} without (its target ${editorTarget})` });
        editorCut = r2;
      }
    }
    if (editorCut.tri.length / 3 > spec.budget) report.issues.push({ level: 'error', message: `the editor level stopped at ${editorCut.tri.length / 3} triangles, over the ${spec.budget} budget (its openings, seams and pieces hold it)` });
  }
  // the editor level's cloth: only the vertices it uses, renumbered (the groups and sides follow)
  const levelCloth = (tri: Uint32Array) => {
    const ids: number[] = [], map = new Map<number, number>();
    for (const v of tri) if (!map.has(v)) { map.set(v, -1); ids.push(v); }
    ids.sort((a, b) => a - b);
    ids.forEach((v, i) => map.set(v, i));
    return { ids, map };
  };
  // the hide mask, from the editor level on the reference (W7): its triangles at each body level
  const openingLoops = (map: Map<number, number>) => d.openings.map((o) => ({ name: o.name, loop: o.loop.filter((v) => map.has(v)).map((v) => map.get(v)!) })).filter((o) => o.loop.length >= 3);
  const levels: Level[] = [];
  let covered: Uint32Array | null = null;
  // (the street's levels: their targets and masks from the street's own hide, STREET_HIDE, the street pack's: an
  // eased garment's gaps let the editor's hide draw most of the skin under it, and its targets would be a few dozen
  // triangles)
  let streetCovered: Uint32Array | null = null;
  let editor: Accra.WardrobeGarment | null = null;
  const lvReport: NonNullable<Report['levels']> = [];
  let prevCut = editorCut;
  for (let li = 0; li < nLevels; li++) {
    const name = LEVEL_NAMES[li];
    const t0 = now();
    let lc = prevCut;
    let lvTarget = li === 0 ? spec.budget : 0, lvRefused = 0;
    if (li > 0) {
      // the street's levels replace the skin they hide: their triangles are what the garment hides at that body level
      const by = streetCovered ?? covered;
      const hidden = by ? bits(js.wardrobe_hide_level(ctx.HL, li, by)) : 0;
      const editorT = editorCut.tri.length / 3;
      // (a made garment's: the skin it hides, its maker's to keep; a cut one's: that between its level's floor and
      // ceiling, LEVEL_SPAN)
      const span = spanOf(category)[name as 'near' | 'middle' | 'far'];
      const target = name === 'close' ? Math.round(editorT * 0.6)
        : made || !span ? Math.max(24, Math.min(editorT, hidden))
          : Math.min(editorT, Math.max(span[0], Math.min(span[1], hidden)));
      lvTarget = target;
      emit('cut', step++, steps, `${name}: ${target} triangles`);
      if (made) {
        // made at its own density: its count against the target is the maker's to keep (Bespoke makes it again)
        lc = made[li];
        if (lc.tri.length / 3 > target) report.issues.push({ level: 'warn', message: `the ${name} level was made at ${lc.tri.length / 3} triangles, over its ${target}` });
      } else if (target < prevCut.tri.length / 3) {
        // cut from the editor level (every level's vertices are the editor's)
        // the editor level as the cut's input: its triangles with their corners' UVs and keys
        const ec = editorCut.corner;
        const uvE = cloth.uv ? Float32Array.from({ length: 2 * ec.length }, (_, i) => cloth.uv![2 * ec[i >> 1] + (i & 1)]) : new Float32Array(0);
        const keyE = Uint32Array.from({ length: ec.length / 3 }, (_, t) => key[Math.floor(ec[3 * t] / 3)]);
        const cutTo = (t: number) => {
          const notes: string[] = [];
          let r = cut(cloth.pos, editorCut.tri, uvE, keyE, t);
          // (stopped well above its target at a street level, held by its UV seams (a MakeHuman shoe's chart edges
          // meeting its openings: every vertex there fixed): cut again across them. A triangle across a seam takes
          // each corner's UV from its own side, a smear of a few pixels at the level's distance)
          // At middle and far, across its materials' and parts' edges too (each triangle keeps its first corner's)
          if (li >= 2 && uvE.length && r.tri.length / 3 > 1.25 * t) {
            const r2 = cut(cloth.pos, editorCut.tri, new Float32Array(0), keyE, t);
            if (r2.tri.length < 0.8 * r.tri.length) {
              notes.push(`the ${name} level cut across its UV seams: ${r.tri.length / 3} triangles held by them, ${r2.tri.length / 3} without (its target ${t})`);
              r = r2;
            }
          }
          if (li >= 3 && r.tri.length / 3 > 1.25 * t) {
            const r3 = cut(cloth.pos, editorCut.tri, new Float32Array(0), new Uint32Array(keyE.length), t);
            if (r3.tri.length < 0.8 * r.tri.length) {
              notes.push(`the ${name} level cut across its parts' and materials' edges: ${r.tri.length / 3} triangles held by them, ${r3.tri.length / 3} without (its target ${t})`);
              r = r3;
            }
          }
          return { r, notes };
        };
        // (a cut that folds a part away: past some count the collapse takes a whole region with it, a bucket hat's
        // crown gone between 280 triangles and 240, the zip-up hoodie's front torn to ribbons at 1,066, a heel's upper
        // to slivers at 72. What is left is the surface the cut gave up: the level's area against the editor's. Cut
        // again higher, to the previous level's count at most, until it keeps KEEP_AREA of it)
        const areaE = areaOf(cloth.pos, editorCut.tri), keep = KEEP_AREA[name as 'near' | 'middle' | 'far'] ?? 0;
        const prevN = prevCut.tri.length / 3;
        let t = target, got = cutTo(t), kept = areaOf(cloth.pos, got.r.tri) / areaE;
        const first = got.r.tri.length / 3, firstKept = kept;
        while (kept < keep && t < prevN) {
          t = Math.min(prevN, Math.ceil(1.4 * t));
          got = cutTo(t);
          kept = areaOf(cloth.pos, got.r.tri) / areaE;
        }
        for (const n of got.notes) report.issues.push({ level: 'info', message: n });
        const r = got.r;
        if (t > target) {
          lvTarget = t;
          report.issues.push({ level: 'info', message: kept < keep
            ? `the ${name} level is the one before it (${prevN} triangles): no cut of it kept ${Math.round(100 * keep)} % of the editor level's area (to ${first} it kept ${Math.round(100 * firstKept)} %)`
            : `the ${name} level kept at ${r.tri.length / 3} triangles (${Math.round(100 * kept)} % of the editor level's area): cut to ${first} it kept ${Math.round(100 * firstKept)} %, a part folded away` });
        }
        if (kept < keep) {
          // (no cut of it keeps the area: the previous level's own)
          lc = prevCut;
        } else {
          lvRefused = r.refused;
          // the corners are the editor level's corners' sources already (a cut keeps the input triangles' corners): map
          // them back through the editor's cut
          const C = new Uint32Array(r.corner.length);
          for (let i = 0; i < C.length; i++) C[i] = editorCut.corner[r.corner[i]];
          lc = { tri: r.tri, corner: C };
        }
      }
    } else step++;
    prevCut = lc;
    const { ids, map } = levelCloth(lc.tri);
    const pos = new Float32Array(3 * ids.length), group = new Uint8Array(ids.length);
    ids.forEach((v, i) => { pos.set(cloth.pos.subarray(3 * v, 3 * v + 3), 3 * i); group[i] = cloth.group[v]; });
    const tri = Uint32Array.from(lc.tri, (v) => map.get(v)!);
    const loops = openingLoops(map);
    const which = name === 'editor' ? 0 : name === 'close' ? 1 : 2;
    const rigidCount = d.rigid.reduce((m, r) => Math.max(m, r.id), 0);
    if (spec.fit === 'landmark') {
      // placed, not bound (eyewear, §7.11): the head bone's alone, no binding, no cages, nothing hidden
      if (!ctx.headBones) throw new Error('a placed garment needs the head bone (ctx.headBones)');
      const rs = renderSplit(tri, lc.corner, cloth, new Map(ids.map((_, i) => [i, i])));
      emit('write', step, steps, name); step += 4;
      const bytes = js.wardrobe_lod_placed(ctx.W, li, which === 2 ? 1 : 0, ctx.headBones[which === 2 ? 1 : 0], pos, group, Uint32Array.from(rs.split), Float32Array.from(rs.uvs), Uint32Array.from(rs.indices), ctx.bodyTriangles[li], rigidCount);
      levels.push({ level: name, bytes, vertexCount: rs.split.length, triangleCount: rs.indices.length / 3, groups: rs.groups, cloth: Uint32Array.from(ids), split: Uint32Array.from(rs.split) });
      lvReport.push({ level: name, triangles: rs.indices.length / 3, vertices: ids.length, renderVertices: rs.split.length, bytes: bytes.byteLength, ms: now() - t0, target: lvTarget, refused: lvRefused });
      continue;
    }
    const scaled = Uint8Array.from(d.rigid.filter((r) => r.mode === 'rigidScaled').map((r) => r.id));
    const X = new js.WardrobeGarment(pos, tri, group, scaled, Uint32Array.from(loops.flatMap((o) => o.loop)), category, opts.template);
    try {
      const shoe = category === 'footwear' ? { anchored: Uint8Array.from(d.rigid.filter((r) => (spec.anchored ?? []).some((a) => r.name.startsWith(a))).map((r) => r.id)), toe: d.heel?.toeStiffness ?? 0.6 } : undefined;
      const { fitted, cages } = bindLevel(ctx, X, { loops, shoe, hangSlit: opts.hangSlit, made: !!made, lm, stage: (what) => emit(what, step++, steps, name) });
      // a made garment's own correctives at the full rig's levels (ADR-0030): pushed off the reference at each key
      if (made && which < 2 && (!opts.preview || opts.own)) (report.own ??= []).push({ level: name, ...ownCorrectives(js, ctx, X, which, !!spec.hang, opts.hangDrape ?? true, fitted, group, bareArmholes(d)) });
      if (li === 0) {
        emit('hide', step, steps, name);
        if (category !== 'eyewear' && !opts.preview) streetCovered = X.hide_tuned(ctx.W, pos, Uint32Array.from(loops.flatMap((o) => o.loop)), Uint32Array.from(loops.map((o) => o.loop.length)), STREET_HIDE.extra, STREET_HIDE.slitDeg);
        covered = category === 'eyewear' ? new Uint32Array(Math.ceil(ctx.ref.pos.length / 3 / 32)) : X.hide(ctx.W, pos, Uint32Array.from(loops.flatMap((o) => o.loop)), Uint32Array.from(loops.map((o) => o.loop.length)));
      }
      // (the street's levels hide what the street's hide does, STREET_HIDE: an eased garment's gaps left the skin
      // under it drawn and, cut coarser than the skin, through it at near and beyond; the editor's and close's the
      // editor's own)
      const mask = js.wardrobe_hide_level(ctx.HL, li, which === 2 && streetCovered ? streetCovered : covered!);
      const rs = renderSplit(tri, lc.corner, cloth, new Map(ids.map((_, i) => [i, i])));
      emit('write', step++, steps, name);
      let bytes = X.lod(ctx.W, li, which, Uint32Array.from(rs.split), Float32Array.from(rs.uvs), Uint32Array.from(rs.indices), cages, mask, ctx.bodyTriangles[li], rigidCount);
      if (li) bytes = hideByVertex(bytes, which === 2 && streetCovered ? streetCovered : covered!) as typeof bytes;
      levels.push({ level: name, bytes, vertexCount: rs.split.length, triangleCount: rs.indices.length / 3, groups: rs.groups, cloth: Uint32Array.from(ids), split: Uint32Array.from(rs.split) });
      lvReport.push({ level: name, triangles: rs.indices.length / 3, vertices: ids.length, renderVertices: rs.split.length, bytes: bytes.byteLength, ms: now() - t0, target: lvTarget, refused: lvRefused });
      if (li === 0) editor = X;
    } finally { if (li !== 0) X.free(); }
  }
  report.levels = lvReport;
  emit('manifest', step++, steps);
  // the openings at the editor level, in its render vertices (a cloth vertex's first copy)
  const ed = levels[0];
  const first = new Map<number, number>();
  ed.split.forEach((c, r) => { if (!first.has(c)) first.set(c, r); });
  const edMap = new Map<number, number>(Array.from(ed.cloth, (v, i) => [v, i]));
  // an eyewear landmark the editor level's cut took: the nearest vertex it kept of the same part (front, temple). A
  // hinge or tip collapsed away had fallen to vertex 0, on the front, and the runtime aimed each temple from the front:
  // turned about 180°, out in front of the face (the sunglasses pack's; the QA fits the whole cloth and missed it)
  const keptOf = (v: number, what: string) => {
    if (edMap.has(v)) return first.get(edMap.get(v)!)!;
    const part = d.eyewearParts?.[v] ?? 0, p = getv(cloth.pos, v);
    let best = -1, bd = Infinity;
    ed.cloth.forEach((c, i) => { if ((d.eyewearParts?.[c] ?? 0) !== part) return; const q = len(sub(getv(cloth.pos, c), p)); if (q < bd) { bd = q; best = i; } });
    if (best < 0) { report.issues.push({ level: 'error', message: `eyewear: the editor level kept nothing of the ${what}'s part` }); return 0; }
    return first.get(best)!;
  };
  // the editor level's openings in its render vertices, and each coarser level's own found on it (levelOpenings)
  const edOpenings = d.openings.map((o) => ({ name: o.name, loopVertexIds: o.loop.filter((v) => edMap.has(v)).map((v) => first.get(edMap.get(v)!)!), landmark: o.landmark }));
  const lodOf = (b: Uint8Array) => readLod(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  const manifest: GarmentManifest = {
    schemaVersion: 1, id: opts.id, name: opts.name, version: opts.version ?? '1.0.0', category,
    layer: opts.layer ?? spec.layer, ageBands: opts.bands, fitTemplate: opts.template,
    authoredOn: { band: ctx.ref.band, bodyBundleVersion: ctx.bundleVersion, ...(ctx.ref.sex !== undefined && ctx.ref.sex !== 0.5 ? { sex: ctx.ref.sex } : {}), ...(ctx.ref.dna ? { dna: ctx.ref.dna } : {}) },
    options: { tuckable: opts.tuckable ?? spec.tuckable ?? false, defaultTucked: opts.defaultTucked ?? false },
    ...(opts.line ? { line: opts.line } : {}),
    ...(opts.recipe ? { recipe: opts.recipe } : {}),
    ...(d.heel ? { heel: d.heel } : {}),
    ...(d.eyewear ? { eyewear: Object.fromEntries(Object.entries(d.eyewear).map(([k, v]) => [k, keptOf(v as number, k)])) as unknown as GarmentManifest['eyewear'] } : {}),
    rigidGroups: d.rigid.map((r) => ({ id: r.id, name: r.name, mode: r.mode })),
    openings: edOpenings,
    tintSlots: d.tintSlots,
    materials: cloth.materials.map((m, i) => ({ name: m.name, ...(d.tintSlots.find((t) => t.materialIndex === i) ? { tint: d.tintSlots.find((t) => t.materialIndex === i)!.name } : {}), baseColor: m.baseColor as RGB, ...(m.map ? { map: m.map } : {}), ...(m.normalMap ? { normalMap: m.normalMap } : {}), ...(m.roughnessMap ? { roughnessMap: m.roughnessMap } : {}), ...(m.roughness !== undefined ? { roughness: m.roughness } : {}), ...(m.name.toLowerCase().endsWith(REGISTRY.rigid.materialSuffix) ? { rigid: true } : {}) })),
    simulation: 'none',
    lods: levels.map((l, k) => ({ level: l.level as never, file: `${opts.id.split('/').at(-1)}.${l.level}.hgld`, vertexCount: l.vertexCount, triangleCount: l.triangleCount, groups: l.groups, ...(k && edOpenings.length ? { openings: levelOpenings(lodOf(levels[0].bytes).positions, edOpenings, lodOf(l.bytes)) } : {}) })),
    license: { source: opts.source, licence: opts.licence, author: opts.author, ...(opts.url ? { url: opts.url } : {}) },
  };
  emit('done', steps, steps);
  return { manifest, levels, cloth, detect: d, report, editor };
}

/** a model's garments lying apart: its pieces (positions joined by value, so a piece split at its UV seams is one)
 *  grouped while their boxes overlap; each group's triangles. Stricter than read.ts's clusters (no gap allowed: an LOD
 *  set's copies 8 cm apart are three, where a pack's spacing within 2 % of the whole would be one) */
function copies(model: Model): number[][] {
  const P = model.pos, T = model.tri, nv = P.length / 3, nt = T.length / 3;
  const up = new Int32Array(nv).map((_, i) => i);
  const find = (x: number) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  const join = (a: number, b: number) => { a = find(a); b = find(b); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); };
  // (a zero-area triangle joins nothing: the T-shirt's 112 slivers, two corners on one point and the third on another
  // copy, would make its three copies one; the weld drops them anyway)
  const flat = (t: number) => {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
    const e = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]], f = [P[3 * c] - P[3 * a], P[3 * c + 1] - P[3 * a + 1], P[3 * c + 2] - P[3 * a + 2]];
    return Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) <= 1e-12 * (Math.hypot(...e) * Math.hypot(...f) + 1e-30);
  };
  for (let t = 0; t < nt; t++) if (!flat(t)) { join(T[3 * t], T[3 * t + 1]); join(T[3 * t + 1], T[3 * t + 2]); }
  const same = new Map<string, number>();
  for (let v = 0; v < nv; v++) { const k = `${P[3 * v]},${P[3 * v + 1]},${P[3 * v + 2]}`, w = same.get(k); if (w === undefined) same.set(k, v); else join(v, w); }
  const box = new Map<number, number[]>();
  for (let v = 0; v < nv; v++) {
    const r = find(v);
    let b = box.get(r);
    if (!b) box.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[3 * v + k]); b[k + 3] = Math.max(b[k + 3], P[3 * v + k]); }
  }
  const roots = [...box.keys()];
  if (roots.length > 2000) return [];
  const gu = roots.map((_, i) => i);
  const gf = (x: number) => { while (gu[x] !== x) { gu[x] = gu[gu[x]]; x = gu[x]; } return x; };
  for (let i = 0; i < roots.length; i++) for (let j = i + 1; j < roots.length; j++) {
    const a = box.get(roots[i])!, b = box.get(roots[j])!;
    if ([0, 1, 2].every((k) => a[k] <= b[k + 3] && b[k] <= a[k + 3])) { const x = gf(i), y = gf(j); if (x !== y) gu[Math.max(x, y)] = Math.min(x, y); }
  }
  const gid = new Map(roots.map((r, i) => [r, i]));
  const groups = new Map<number, number[]>();
  for (let t = 0; t < nt; t++) { if (flat(t)) continue; const c = gf(gid.get(find(T[3 * t]))!); let l = groups.get(c); if (!l) groups.set(c, (l = [])); l.push(t); }
  return [...groups.values()];
}

/** H1–H5 in order: prepare, the category, align, detect, compute; stops (throws) on an error a step reports */
export function importGarment(model: Model, opts: ImportOptions, ctx: ImportContext): Imported {
  const t0 = now();
  const stop = (report: Report) => { const e = report.issues.filter((i) => i.level === 'error'); if (e.length) { const err = new Error(e.map((x) => x.message).join('; ')); (err as Error & { report?: Report }).report = report; throw err; } };
  ctx.progress?.({ stage: 'prepare', done: 0, of: 1 });
  // a file holding the same garment more than once, lying apart (an LOD set: the T-shirt's three, 1.5k, 6k and 24k
  // vertices side by side; their boxes within 5 % of each other), is the finest of them unless one was picked; not a
  // pair of shoes (two of one size is what a pair is)
  let lodNote: string | null = null;
  if (opts.category !== 'footwear' && !model.parts.some((p) => p.name === 'picked')) {
    const cs = copies(model);
    if (cs.length >= 2) {
      const ext = cs.map((ts) => {
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (const t of ts) for (let c = 0; c < 3; c++) { const v = model.tri[3 * t + c]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], model.pos[3 * v + k]); hi[k] = Math.max(hi[k], model.pos[3 * v + k]); } }
        return [0, 1, 2].map((k) => hi[k] - lo[k]);
      });
      const same = ext.every((e) => e.every((x, k) => Math.abs(x - ext[0][k]) <= 0.05 * Math.max(x, ext[0][k], 1e-9)));
      if (same) {
        const finest = cs.reduce((b, ts, i) => (ts.length > cs[b].length ? i : b), 0);
        model = { ...pickTriangles(model, cs[finest]), warnings: model.warnings };
        lodNote = `the file holds the garment ${cs.length} times lying apart, the same size (an LOD set: ${cs.map((ts) => ts.length).join(', ')} triangles): the finest taken (--pick to choose another)`;
      }
    }
  }
  // (remeshed lighter first when asked: the cuts below start from the lighter cloth)
  const budget0 = opts.category ? categorySpec(opts.category).budget : Infinity;
  // (not a MakeHuman asset's: its .mhclo binds the file's own vertices to the body, one by one. Its editor level is
  // the importer's own cut to the same share instead, which keeps the vertices it keeps: compute's editorTarget)
  const light = opts.remesh && opts.remesh < 1 && !opts.mhclo ? lighten(model, opts.remesh, budget0) : null;
  if (light) model = light.model;
  const p = prepare(model, opts, ctx);
  if (lodNote) p.report.issues.push({ level: 'warn', message: lodNote });
  if (light) p.report.issues.push({ level: 'info', message: model.warnings.at(-1)! });
  else if (opts.remesh && opts.remesh < 1 && opts.mhclo) p.report.issues.push({ level: 'info', message: `a MakeHuman asset: its editor level cut to ${Math.round(opts.remesh * 100)} % by the importer's own cut, not remeshed (its .mhclo binds the file's vertices)` });
  else if (opts.remesh && opts.remesh < 1) p.report.issues.push({ level: 'warn', message: `not remeshed (${model.uv ? 'no remesh core loaded' : 'the file has no UVs to keep'}): imported at its own ${model.tri.length / 3} triangles` });
  let cloth = p.cloth;
  const report = p.report;
  const suggested = suggestCategory(cloth, ctx);
  const category = opts.category ?? suggested[0].category;
  if (!opts.category) report.issues.push({ level: 'warn', message: `no category given: ${category} suggested (${suggested.slice(0, 3).map((s) => `${s.category} ${(s.share * 100).toFixed(0)} %`).join(', ')})` });
  report.detect = { category, suggested, openings: [], unmatchedLoops: 0, rigid: [], tintSlots: [] };
  stop(report);
  ctx.progress?.({ stage: 'align', done: 0, of: 1 });
  cloth = align(model, cloth, category, opts, ctx, report);
  stop(report);
  ctx.progress?.({ stage: 'detect', done: 0, of: 1 });
  const d = detect(cloth, category, opts, ctx, report);
  stop(report);
  ctx.progress?.({ stage: 'settle', done: 0, of: 1 });
  cloth = settle(cloth, d, category, opts, ctx, report);
  const out = compute(cloth, d, opts, ctx, report);
  report.ms.total = now() - t0;
  return out;
}
