// Trash afloat on a dirty river (RiverSettings.trash): what a river carries where people throw their rubbish in it.
// Plastic bottles small and large (clear, green, brown; capped in colours, some labelled), jugs, bags, wrappers, cups,
// cans, broken foam, planks, sticks, paper and card, flip-flops, balls, tyres: each kind a shape (trashDraw.ts), each
// piece an instance of it with its own size, proportions, colours and the way it lies on the water (on its side, neck
// up, upside down, half under). In layers, each built on the one before (the river's `trash`: 1 the first, 2 the first
// two, and so on; between two whole numbers the next coming in):
//   1 scattered: pieces over the whole river, each drifting on its own
//   2 patches: places where there is more, loose clusters drifting together (drawn out where the water runs fast and
//     bunched up where it is slow, as anything it carries is)
//   3 heaps: rafts of trash packed and piled on one another, drifting down whole and turning slowly, a patch round each
//   4 caught: heaps that stay put: pressed against the upstream face of a rock standing in the water, along a bank where
//     the water is slack (the inside of a bend, a slow reach), at the river's end; some of it stranded on the bank
// What drifts rides the river: the build lays down its path (rows: where, how high, which way, how wide, how fast; over
// a fall the arc a piece is thrown along, then pulled under at its foot and up again further on), and each loose piece
// and each drifting heap is a body the GPU moves a step a frame (trashSim.ts): carried by the water (slower toward the
// banks, parting round a rock, slack in its lee), turned where it runs faster on one side than the other, pushed off
// the others it meets and turned by them (a plank swings round on a bottle), and stopped by what stands still (the
// banks, the rocks standing out of the water, the caught heaps), sliding along it. So what drifts piles up against a
// rock's jam and in a bank's windrow, a heap shoulders the loose pieces aside, and pieces queue to pass a narrow gap.
// It is laid down evenly in the time the water takes (more of it in slow water than fast, as on a real river), as the
// water would leave it. Here: where each starts, its shape on the water (a capsule: how long, how wide, its turn), and
// what stands still, as how far from it (a field across and along the river).
// Pure: no three.js (the worker's).
import type { FallOut } from './build';
import type { River, Rock } from './model';
import { sstep } from './ground';

/** a river's row as the build makes it (build.ts Row) */
export interface TrashRow { x: number; z: number; tx: number; tz: number; wl: number; wr: number; level: number; speed: number; slope: number; s: number; air: boolean }

export const TRASH_KINDS = ['bottle', 'bigBottle', 'jug', 'bag', 'wrapper', 'cup', 'can', 'foam', 'plank', 'stick', 'paper', 'flipflop', 'ball', 'tyre'] as const;
export type TrashKind = (typeof TRASH_KINDS)[number];
/** floats a piece (five vec4s: trashDraw.ts names them) and colour bytes a piece (three rgba) */
export const TRASH_FLOATS = 20, TRASH_BYTES = 12;
/** how long a reach of what is caught is (m along the river): drawn only while its sphere is in view */
export const TRASH_REACH = 16;
/** bodies a line of the simulation's textures (trashSim.ts) */
export const SIM_W = 64;

type V3 = [number, number, number];
type Q = [number, number, number, number];
type Rnd = () => number;
/** a palette: sRGB colour, how often, and how metallic (painted cans, foil) */
type Pal = [number, number, number?][];

export interface TrashSpec {
  /** its size at scale 1 (m): x its length, y its height lying as it lies at rest, z its width */
  dims: V3;
  /** solid; a sheet (crumpled by the shader: bags, paper, wrappers); a stick (bent) */
  shape: 'solid' | 'sheet' | 'bend';
  /** how often it is found scattered, in patches, in drifting heaps, in caught heaps */
  w: [number, number, number, number];
  scale: [number, number];
  /** its proportions (x its dims) */
  stretch: (r: Rnd) => V3;
  /** how crumpled (sheets) or bent (sticks): the shader's amount, a range */
  crumple: [number, number];
  body: Pal;
  /** its accent (a bottle's cap, a cup's inside, a can's ends, a plank's end grain): null, the body's darker */
  accent: Pal | null;
  /** its label (a bottle's or a can's band, a bag's print), on this share of them */
  label: Pal | null;
  labelShare: number;
  rough: number;
  /** how it lies on the water: its turn from its shape's own axes, and its middle's height over the water (m) at its
   *  size `d` (dims as scaled and stretched) */
  rest: (r: Rnd, d: V3) => { q: Q; y: number };
}

const TAU = Math.PI * 2;
const qAxis = (x: number, y: number, z: number, a: number): Q => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
/** a then b: b turned by a (the matrices' product a b) */
const qMul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const between = (r: Rnd, a: number, b: number) => a + (b - a) * r();
/** turned about its own length (bottles, cans, sticks roll) */
const roll = (r: Rnd): Q => qAxis(1, 0, 0, r() * TAU);
/** tipped a little either way */
const tip = (r: Rnd, a: number): Q => qMul(qAxis(1, 0, 0, between(r, -a, a)), qAxis(0, 0, 1, between(r, -a, a)));
/** right way up or upside down */
const flip = (r: Rnd): Q => qAxis(1, 0, 0, r() < 0.5 ? 0 : Math.PI);
const radial = (a: number, b: number) => (r: Rnd): V3 => { const k = between(r, 0.92, 1.08); return [between(r, a, b), k, k]; };

// the palettes (sRGB): clear PET reads pale grey-blue on the water, as in the river's own light
const CLEAR: Pal = [[0xd6e2e6, 5], [0xc7d6da, 4], [0xe6edef, 3], [0xbfd3ce, 2], [0xb4c8d6, 2]];
const CAPS: Pal = [[0x2457b8, 4], [0xf1f1ee, 3], [0xcf2a22, 3], [0x2c9a3c, 2], [0xf3c316, 1.5], [0xf07a12, 1], [0x1e1e20, 1]];
const LABELS: Pal = [[0xc8221c, 3], [0x2d6bd2, 3], [0x36a052, 2], [0xf1a21a, 2], [0xf4f4f0, 1.5], [0x6b2d86, 1], [0xe8dfc2, 1]];
const BRIGHT: Pal = [[0xf77d12, 2], [0xf5d31e, 2], [0xe02820, 2], [0x1d7fe0, 2], [0x3e9c40, 1.5], [0xc4c6cc, 2, 0.85], [0x8a2aa8, 1], [0x1db7cc, 1], [0xf6f6f2, 1.5], [0x2a2a30, 1]];

export const TRASH: Record<TrashKind, TrashSpec> = {
  // a half-litre bottle: mostly on its side and riding high (capped, it is mostly air); some neck up, part full
  bottle: {
    dims: [0.21, 0.066, 0.066], shape: 'solid', w: [18, 18, 16, 13], scale: [0.85, 1.15], stretch: radial(0.9, 1.12), crumple: [0, 0],
    body: [...CLEAR, [0x6e9f72, 2], [0x8a5c30, 1], [0x9ec4dc, 1.5]], accent: CAPS, label: LABELS, labelShare: 0.55, rough: 0.16,
    rest(r, d) {
      const p = r(), R = d[1] / 2, L = d[0];
      if (p < 0.8) return { q: qMul(qAxis(0, 0, 1, between(r, -0.12, 0.12)), roll(r)), y: R * between(r, -0.05, 0.5) };
      if (p < 0.95) { const a = between(r, 0.5, 1.2); return { q: qMul(qAxis(0, 0, 1, a), roll(r)), y: Math.sin(a) * L * between(r, -0.12, 0.08) }; }
      return { q: qMul(qAxis(0, 0, 1, Math.PI / 2 + between(r, -0.1, 0.1)), roll(r)), y: -L * between(r, 0.12, 0.3) };
    },
  },
  // a litre and a half or two
  bigBottle: {
    dims: [0.31, 0.092, 0.092], shape: 'solid', w: [8, 9, 10, 8], scale: [0.85, 1.12], stretch: radial(0.9, 1.1), crumple: [0, 0],
    body: [...CLEAR, [0x6e9f72, 1.5], [0x9ec4dc, 1]], accent: CAPS, label: LABELS, labelShare: 0.5, rough: 0.16,
    rest(r, d) {
      const R = d[1] / 2;
      if (r() < 0.88) return { q: qMul(qAxis(0, 0, 1, between(r, -0.1, 0.1)), roll(r)), y: R * between(r, 0, 0.5) };
      const a = between(r, 0.4, 1.0);
      return { q: qMul(qAxis(0, 0, 1, a), roll(r)), y: Math.sin(a) * d[0] * between(r, -0.1, 0.06) };
    },
  },
  // a milk jug or a detergent bottle: squarish, a cap, on whichever face
  jug: {
    dims: [0.27, 0.16, 0.13], shape: 'solid', w: [3, 3, 5, 5], scale: [0.8, 1.15], stretch: (r) => [between(r, 0.85, 1.15), between(r, 0.85, 1.1), between(r, 0.85, 1.1)], crumple: [0, 0],
    body: [[0xefece2, 4], [0xe2dcc4, 2], [0x2f69d8, 2], [0xf2851e, 1.5], [0xf1d443, 1.5], [0x86c7e0, 1], [0xd8302a, 1], [0xe6e6e6, 2]], accent: CAPS, label: LABELS, labelShare: 0.4, rough: 0.42,
    rest: (r, d) => ({ q: qMul(tip(r, 0.08), qAxis(1, 0, 0, Math.floor(r() * 4) * (Math.PI / 2) + between(r, -0.15, 0.15))), y: (Math.min(d[1], d[2]) / 2) * between(r, 0.15, 0.6) }),
  },
  // a carrier bag: a crumpled sheet, air caught under it, lying in the surface
  bag: {
    dims: [0.42, 0.08, 0.36], shape: 'sheet', w: [12, 14, 14, 13], scale: [0.75, 1.3], stretch: (r) => [between(r, 0.7, 1.35), between(r, 0.5, 1.4), between(r, 0.7, 1.3)], crumple: [0.6, 1.4],
    body: [[0xeef0ec, 6], [0xd9ddd5, 3], [0x1c1c1f, 3], [0x3a73d0, 2], [0x8ec1ea, 1.5], [0xdf78a6, 1], [0x4aa64e, 1], [0xc62f2a, 1], [0xf2e14a, 0.7], [0xc8d4d6, 2]],
    accent: null, label: [[0xc62f2a, 2], [0x2d6bd2, 2], [0x2a9d3a, 1], [0x1c1c1f, 1], [0xf4f4f0, 1]], labelShare: 0.35, rough: 0.45,
    rest: (r) => ({ q: tip(r, 0.1), y: between(r, -0.014, 0.008) }),
  },
  // a crisp packet, a sweet wrapper, a sachet: small, bright, some foil
  wrapper: {
    dims: [0.14, 0.02, 0.09], shape: 'sheet', w: [15, 15, 9, 8], scale: [0.7, 1.4], stretch: (r) => [between(r, 0.6, 1.5), between(r, 0.6, 1.4), between(r, 0.7, 1.3)], crumple: [0.2, 0.7],
    body: BRIGHT, accent: [[0xd8dadf, 3, 0.85], [0xf6f6f2, 2]], label: [[0xf5d31e, 2], [0xe02820, 2], [0xf6f6f2, 2], [0x1d7fe0, 1]], labelShare: 0.7, rough: 0.32,
    rest: (r, d) => ({ q: qMul(tip(r, 0.1), flip(r)), y: d[1] * between(r, 0.05, 0.35) }),
  },
  // a disposable cup: on its side, upright and half sunk, or upside down on the air it holds
  cup: {
    dims: [0.085, 0.11, 0.085], shape: 'solid', w: [7, 7, 6, 5], scale: [0.8, 1.25], stretch: (r) => { const k = between(r, 0.9, 1.1); return [k, between(r, 0.85, 1.15), k]; }, crumple: [0, 0],
    body: [[0xf5f4ee, 4], [0xcf2e2a, 2.5], [0xe4ebec, 2], [0x2f73c8, 1], [0xf2c21c, 0.6]], accent: [[0xf3f2ec, 1]], label: null, labelShare: 0, rough: 0.38,
    rest(r, d) {
      const p = r();
      if (p < 0.55) return { q: qMul(qAxis(0, 0, 1, Math.PI / 2 + between(r, -0.2, 0.2)), qAxis(0, 1, 0, r() * TAU)), y: -(d[0] / 2) * between(r, 0, 0.35) };
      if (p < 0.8) return { q: tip(r, 0.15), y: -d[1] * between(r, 0.15, 0.4) };
      return { q: qMul(qAxis(1, 0, 0, Math.PI + between(r, -0.15, 0.15)), qAxis(0, 1, 0, r() * TAU)), y: d[1] * between(r, -0.15, 0.1) };
    },
  },
  // a drinks can, painted, its ends bare metal; lying low, partly flooded
  can: {
    dims: [0.122, 0.066, 0.066], shape: 'solid', w: [6, 5, 5, 4], scale: [0.9, 1.1], stretch: radial(0.92, 1.08), crumple: [0, 0],
    body: [[0xc3261f, 3, 0.5], [0xb6bcc2, 2, 0.85], [0x1a5fb8, 2, 0.5], [0x2b7a35, 1.5, 0.5], [0xe2a821, 1, 0.6], [0x1f1f22, 1, 0.4], [0xe2620f, 1, 0.5]],
    accent: [[0xc9cdd1, 1, 0.9]], label: [[0xf4f4f0, 2], [0xf5d31e, 1], [0xc8221c, 1], [0x1f1f22, 1]], labelShare: 0.6, rough: 0.3,
    rest: (r, d) => ({ q: qMul(qAxis(0, 0, 1, between(r, -0.1, 0.1)), roll(r)), y: (d[1] / 2) * between(r, -0.5, 0.15) }),
  },
  // broken polystyrene: a takeaway box, packing; riding high
  foam: {
    dims: [0.3, 0.07, 0.2], shape: 'solid', w: [5, 6, 8, 7], scale: [0.7, 1.2], stretch: (r) => [between(r, 0.4, 1.7), between(r, 0.6, 2.0), between(r, 0.4, 1.5)], crumple: [0, 0],
    body: [[0xf4f3ec, 4], [0xebe8dc, 3], [0xe4dfcc, 2], [0xd6cfb8, 1.5]], accent: null, label: null, labelShare: 0, rough: 0.88,
    rest: (r, d) => ({ q: qMul(tip(r, 0.06), flip(r)), y: d[1] * between(r, 0.1, 0.32) }),
  },
  // a plank, a slat, a broken board: of every length, half under
  plank: {
    dims: [1.0, 0.025, 0.11], shape: 'solid', w: [4, 4, 4, 6], scale: [0.85, 1.15], stretch: (r) => [between(r, 0.3, 1.2), between(r, 0.8, 1.6), between(r, 0.6, 1.5)], crumple: [0, 0],
    body: [[0xc07a3f, 3], [0xa86a3a, 2], [0x8d6b4f, 2], [0x9b9485, 2], [0x6c4b33, 1.5], [0xd29a5c, 1.5], [0x7f8a7a, 0.5]], accent: null, label: null, labelShare: 0, rough: 0.82,
    rest: (r, d) => ({ q: qMul(tip(r, 0.05), flip(r)), y: d[1] * between(r, -0.3, 0.2) }),
  },
  // a stick or a branch, bent, low in the water
  stick: {
    dims: [1.0, 0.05, 0.05], shape: 'bend', w: [6, 5, 5, 9], scale: [0.85, 1.15], stretch: (r) => { const k = between(r, 0.5, 1.5); return [between(r, 0.3, 1.4), k, k]; }, crumple: [-1, 1],
    body: [[0x5a4535, 3], [0x6d5946, 2], [0x47392b, 2], [0x7c6a55, 1.5], [0x3b332b, 1]], accent: [[0xa08566, 1]], label: null, labelShare: 0, rough: 0.9,
    rest: (r, d) => ({ q: qMul(qAxis(0, 0, 1, between(r, -0.05, 0.05)), roll(r)), y: (d[1] / 2) * between(r, -0.5, 0.05) }),
  },
  // newspaper, card: soaked flat in the surface
  paper: {
    dims: [0.3, 0.004, 0.24], shape: 'sheet', w: [4, 4, 3, 3], scale: [0.7, 1.3], stretch: (r) => [between(r, 0.5, 1.5), 1, between(r, 0.5, 1.4)], crumple: [0.3, 1.0],
    body: [[0xc6a676, 3], [0xb48f5c, 2], [0xe8e4d9, 2], [0xd4cfc1, 1.5]], accent: null, label: [[0x8a8780, 2], [0xc8402c, 0.4]], labelShare: 0.4, rough: 0.95,
    rest: (r) => ({ q: tip(r, 0.05), y: between(r, -0.003, 0.002) }),
  },
  flipflop: {
    dims: [0.26, 0.022, 0.1], shape: 'solid', w: [2, 2, 2, 2], scale: [0.85, 1.15], stretch: (r) => [1, between(r, 0.8, 1.3), between(r, 0.9, 1.1)], crumple: [0, 0],
    body: [[0x2b6fd6, 2], [0xe23a2e, 2], [0xf3d32a, 1.5], [0x1f1f22, 2], [0x3cae5a, 1], [0xf07ab0, 1.2], [0xf4f4f0, 1]], accent: [[0x1f1f22, 2], [0xf4f4f0, 2], [0x2b6fd6, 1], [0xe23a2e, 1]], label: null, labelShare: 0, rough: 0.6,
    rest: (r, d) => ({ q: qMul(tip(r, 0.08), flip(r)), y: d[1] * between(r, 0.05, 0.35) }),
  },
  // a ball, a beach ball, a float: riding high, bright
  ball: {
    dims: [0.21, 0.21, 0.21], shape: 'solid', w: [1, 1, 1.2, 1], scale: [0.45, 1.25], stretch: () => [1, 1, 1], crumple: [0, 0],
    body: [[0xe8352b, 2], [0xf6d21c, 2], [0x2d6fe0, 2], [0xf2f2ee, 2], [0x3fae4c, 1], [0xf07a1a, 1]], accent: [[0xf2f2ee, 2], [0x1e1e20, 1], [0xf6d21c, 1]], label: null, labelShare: 0, rough: 0.45,
    rest: (r, d) => ({ q: qMul(qAxis(0, 1, 0, r() * TAU), qAxis(1, 0, 0, r() * TAU)), y: (d[1] / 2) * between(r, 0.35, 0.7) }),
  },
  // a tyre: the heaviest that floats (air in it), mostly in heaps
  tyre: {
    dims: [0.63, 0.16, 0.63], shape: 'solid', w: [0.3, 0.5, 1.5, 2.5], scale: [0.8, 1.15], stretch: (r) => { const k = between(r, 0.9, 1.1); return [k, between(r, 0.85, 1.2), k]; }, crumple: [0, 0],
    body: [[0x1d1d1f, 4], [0x2a2a2c, 2]], accent: null, label: null, labelShare: 0, rough: 0.75,
    rest: (r, d) => ({ q: tip(r, 0.22), y: d[1] * between(r, -0.1, 0.3) }),
  },
};

// ------------------------------------------------------------------------------------------------ randomness

/** a seeded generator (mulberry32): the same river gives the same trash on every build */
function rng(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (s: string, k: number) => { let h = 2166136261 ^ k; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const gauss = (r: Rnd) => Math.max(-2.5, Math.min(2.5, Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r())));
function pick<T extends { 1: number }>(list: T[], r: Rnd): T {
  let sum = 0;
  for (const e of list) sum += e[1];
  let u = r() * sum;
  for (const e of list) { u -= e[1]; if (u <= 0) return e; }
  return list[list.length - 1];
}
const lin = (c: number) => Math.pow(c / 255, 2.2);

// ------------------------------------------------------------------------------------------------ the path

const G = 9.81, MIN_V = 0.02;

/** the way a piece goes down a river: its rows (where, how high, which way, how wide, how fast), the time it takes to
 *  reach each, and what happens to it there (thrown over a fall, pulled under at its foot, coming up at the start and
 *  going down at the end). `busy`: no heap starts or is caught there (a fall's run, flight and foot) */
class Path {
  readonly n: number;
  readonly s: Float32Array; readonly x: Float32Array; readonly z: Float32Array; readonly y: Float32Array; readonly level: Float32Array;
  readonly tx: Float32Array; readonly tz: Float32Array; readonly wl: Float32Array; readonly wr: Float32Array; readonly v: Float32Array;
  readonly turb: Float32Array; readonly air: Float32Array; readonly dive: Float32Array; readonly fade: Float32Array; readonly tum: Float32Array;
  readonly tt: Float32Array; readonly busy: Uint8Array;
  readonly total: number;
  /** where falls from other rivers land in this one (x, z) */
  readonly landings: [number, number][] = [];

  /** `sink`: how far short of its end what drifts goes under (the heap piled across a river's dead end: it slips
   *  under the heap's front rather than into it) */
  constructor(id: string, rows: TrashRow[], falls: FallOut[], rapids: number, sink = 0) {
    const n = (this.n = rows.length), f32 = () => new Float32Array(n);
    this.s = f32(); this.x = f32(); this.z = f32(); this.y = f32(); this.level = f32(); this.tx = f32(); this.tz = f32(); this.wl = f32(); this.wr = f32(); this.v = f32();
    this.turb = f32(); this.air = f32(); this.dive = f32(); this.fade = f32(); this.tum = f32(); this.tt = f32(); this.busy = new Uint8Array(n);
    rows.forEach((r, i) => {
      this.s[i] = r.s; this.x[i] = r.x; this.z[i] = r.z; this.y[i] = this.level[i] = r.level; this.tx[i] = r.tx; this.tz[i] = r.tz;
      this.wl[i] = r.wl; this.wr[i] = r.wr; this.v[i] = r.speed; this.turb[i] = Math.min(3, rapids * sstep(0.03, 0.35, r.slope));
      if (r.air) this.busy[i] = 1;
    });
    for (const f of falls) {
      if (f.into === id && f.river !== id) { this.landings.push([f.land[0], f.land[1]]); continue; }
      if (f.river !== id) continue;
      const li = f.row, L = rows[li];
      if (!L) continue;
      // the run up to the lip: the surface sinks toward the brink, glassy (no rough water)
      for (let k = li; k >= 0 && L.s - rows[k].s <= f.run + 3; k--) {
        const u = Math.max(0, 1 - (L.s - rows[k].s) / f.run);
        this.y[k] -= f.drop * u * u; this.turb[k] *= 1 - u; this.busy[k] = 1;
      }
      // (pouring into another river: this one ends at its lip, and what it carries goes down there)
      if (f.into !== id || li + 1 >= n) continue;
      // over the fall: thrown out along the arc the water takes, as fast across the ground as it carries out, falling
      // as anything does (its height in the time it takes); then under at the foot, tumbling, and up again further on
      const X = Math.max(0.5, (f.land[0] - L.x) * L.tx + (f.land[1] - L.z) * L.tz);
      let land = li + 1;
      while (land < n - 1 && rows[land].s < L.s + X) land++;
      const top = L.level - f.drop, span = Math.max(0.3, rows[land].s - L.s), H = Math.max(0.3, top - rows[land].level), vf = span / Math.sqrt((2 * H) / G);
      for (let k = li + 1; k <= land; k++) {
        const u = Math.min(1, (rows[k].s - L.s) / span);
        this.y[k] = top - H * u * u; this.air[k] = k < land ? 1 : 0; this.v[k] = vf; this.turb[k] = 0; this.busy[k] = 1;
      }
      const deep = Math.min(8, 2 + 0.35 * H);
      for (let k = land; k < n && rows[k].s - rows[land].s <= 1.5 + deep; k++) {
        const d = rows[k].s - rows[land].s;
        this.dive[k] = d < 1.5 ? 1 : 1 - sstep(0, 1, (d - 1.5) / deep);
        this.v[k] = Math.max(this.v[k], 0.9); this.busy[k] = 1;
      }
    }
    // nothing at the ends: it comes up at the start and goes down at the end
    const s0 = this.s[0], s1 = this.s[n - 1];
    for (let i = 0; i < n; i++) {
      this.fade[i] = sstep(0, 2.5, this.s[i] - s0) * sstep(0, 2.5, s1 - sink - this.s[i]);
      this.y[i] -= 0.3 * (1 - this.fade[i]);
    }
    // the time to each row, and how long it has spent tumbling (what turns it over a fall and under at its foot: never
    // the clock times how much, which spun it wildly as that rose)
    for (let i = 1; i < n; i++) {
      const ds = Math.max(0, this.s[i] - this.s[i - 1]), dt = ds / Math.max(MIN_V, 0.5 * (this.v[i] + this.v[i - 1]));
      this.tt[i] = this.tt[i - 1] + dt;
      this.tum[i] = this.tum[i - 1] + dt * 0.5 * (Math.max(this.air[i], this.dive[i]) + Math.max(this.air[i - 1], this.dive[i - 1]));
    }
    this.total = Math.max(1e-3, this.tt[n - 1]);
  }

  /** the row (fractional) a piece reaches at time T (0..total) */
  atTime(T: number): number { return this.search(this.tt, T); }
  /** the row (fractional) at s metres along */
  atS(s: number): number { return this.search(this.s, s); }
  private search(a: Float32Array, v: number): number {
    if (v <= a[0]) return 0;
    if (v >= a[this.n - 1]) return this.n - 1;
    let lo = 0, hi = this.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= v) lo = m; else hi = m; }
    const d = a[hi] - a[lo];
    return lo + (d > 1e-9 ? (v - a[lo]) / d : 0);
  }
  /** a row's value, between rows */
  at(a: Float32Array, e: number): number { const i = Math.min(this.n - 2, Math.floor(e)), u = e - i; return a[i] + (a[i + 1] - a[i]) * u; }
  /** a point across the river at row e: `across` m from its middle (left +) */
  point(e: number, across: number): { x: number; z: number; tx: number; tz: number } {
    let tx = this.at(this.tx, e), tz = this.at(this.tz, e);
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    // (left of the way it runs: (tz, -tx), as a row's is)
    return { x: this.at(this.x, e) + tz * across, z: this.at(this.z, e) - tx * across, tx, tz };
  }
  /** the half-width on a side (share >= 0 the left) */
  width(e: number, share: number): number { return share >= 0 ? this.at(this.wl, e) : this.at(this.wr, e); }

  /** for the shaders: the inverse table (the row at each of K points evenly spread along it, from its first row's s
   *  to its last's), then four texels a row: x z y s; the way it runs x z, the half-widths left and right; speed,
   *  turbulence, in the air, under; how far in (0 at the ends), time spent tumbling. W texels a line */
  texture(W: number): { data: Float32Array; h: number; K: number } {
    const n = this.n, K = Math.min(8192, Math.max(512, 2 * n)), h = Math.ceil((K + 4 * n) / W), data = new Float32Array(W * h * 4);
    const s0 = this.s[0], s1 = this.s[n - 1];
    let j = 0;
    for (let k = 0; k < K; k++) {
      const s = s0 + (k / (K - 1)) * (s1 - s0);
      while (j < n - 2 && this.s[j + 1] <= s) j++;
      const d = this.s[j + 1] - this.s[j];
      data[k * 4] = j + (d > 1e-9 ? Math.min(1, Math.max(0, (s - this.s[j]) / d)) : 0);
    }
    for (let i = 0; i < n; i++) {
      const o = (K + i * 4) * 4;
      data.set([this.x[i], this.z[i], this.y[i], this.s[i], this.tx[i], this.tz[i], this.wl[i], this.wr[i], this.v[i], this.turb[i], this.air[i], this.dive[i], this.fade[i], this.tum[i], 0, 0], o);
    }
    return { data, h, K };
  }
}

// ------------------------------------------------------------------------------------------------ the pieces

export interface TrashOut {
  /** the path (Path.texture): RGBA float, pathW x pathH texels */
  path: Float32Array; pathW: number; pathH: number;
  /** its rows, the inverse table's entries (where the rows start), its first row's s and its last's (m), its length
   *  as its field is laid (m), its margin past the banks (m: as its field is laid) */
  info: [number, number, number, number, number, number];
  /** each kind's pieces (TRASH_KINDS' index): TRASH_FLOATS floats and TRASH_BYTES bytes each. What drifts first
   *  (`drift` of them), then what is caught, along the river: `cut` (chunks + 1) where each reach's start among them */
  kinds: { kind: number; n: number; f: Float32Array; c: Uint8Array; drift: number; cut: Uint32Array;
    /** ACCRA: where its pieces start in `f`, `c` (pieces); how far its largest drifting and caught piece reaches
     *  (m: as the drawing takes it), and how far a drifting one can be from its body (a heap's member: m) */
    base: number; rd: number; rc: number; sd: number }[];
  /** ACCRA: every kind's pieces in one buffer (each kind's `f`, `c` are views of it; aC.x is its mode + 4 x its kind),
   *  so the far stand-in (trashDraw.ts) draws them all at once */
  f: Float32Array; c: Uint8Array;
  /** ACCRA: a sphere round each reach's water (TRASH_REACH m along the river: x, y, z, radius), where what drifts can
   *  be: how near the camera is to what drifts, for its drawing and its step */
  reaches: Float32Array;
  /** what is caught, in reaches TRASH_REACH m along the river: a sphere round each reach's pieces (x, y, z, radius;
   *  radius < 0: none there), so a reach out of view is not drawn */
  chunks: Float32Array;
  /** what the simulation moves (trashSim.ts): `bodies` of them (a loose piece each, a drifting heap each), SIM_W a
   *  line and simH lines; four blocks of that many RGBA float texels: where each starts (s along, across (left +), its
   *  speed along and across), its turn on the river (from the way it runs, toward its left) and how fast it turns, 0,
   *  0; its shape on the water (how far its middle line reaches either way of its middle, its round about that line,
   *  its mass, how quickly the water takes it along (s)); and its shape's turn from its own, its own slow turning, its
   *  number, 1 a heap */
  sim: Float32Array; bodies: number; simH: number;
  /** what stands still, that it runs into: how far from the nearest bank, rock standing out of the water or caught
   *  heap (m; less than 0 inside one), as half floats, sdfW x sdfH texels sdfCell m square from (grid's start, -reach) */
  sdf: Uint16Array; sdfW: number; sdfH: number; sdfCell: number;
  /** the grid the bodies are laid on each step to find one another: its cell (m), cells along and across it, how far
   *  across either way it reaches (m), where along it starts (m) */
  grid: [number, number, number, number, number];
  /** where any of it can be */
  sphere: [number, number, number, number];
  /** pieces in all, and in each layer (scattered, patches, drifting heaps, caught) */
  count: number;
  layers: [number, number, number, number];
}

/** how a piece lies and looks, before it is put somewhere: its size, proportions, turn, its middle's height over
 *  the water, its colours; how far it reaches from its middle; its shape on the water; how grimed it is (x the
 *  water's film: trashDraw.ts) */
interface Piece { k: number; scale: number; S: [number, number, number, number]; q: Q; y: number; col: number[]; reach: number; d: V3; fp: Foot; area: number; grime: number }
/** a shape on the water: a capsule (how far its middle line reaches either way of its middle, its round about that
 *  line, the line's turn in the piece's own frame as the simulation turns it: from its length toward its left) */
interface Foot { e: number; r: number; phi: number }

/** v turned by q */
const qRot = (q: Q, v: V3): V3 => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
};

/** what a piece of size d lying as q covers of the water, as a capsule along its longest way across the water (a box's
 *  corners reach past the round it is: a bottle's, a can's, a tyre's ring are inside them) */
function footprint(d: V3, q: Q): Foot {
  const pts: [number, number][] = [];
  for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) { const p = qRot(q, [sx * d[0], sy * d[1], sz * d[2]]); pts.push([p[0], p[2]]); }
  let xx = 0, xz = 0, zz = 0;
  for (const [x, z] of pts) { xx += x * x; xz += x * z; zz += z * z; }
  const ang = 0.5 * Math.atan2(2 * xz, xx - zz), cx = Math.cos(ang), cz = Math.sin(ang);
  let L = 0, W = 0;
  for (const [x, z] of pts) { L = Math.max(L, Math.abs(x * cx + z * cz)); W = Math.max(W, Math.abs(z * cx - x * cz)); }
  const r = Math.max(0.015, 0.88 * W);
  // (the piece's own z is to the right of its length, as the drawing turns it: its left is -z)
  return { e: Math.max(0, 0.9 * L - r), r, phi: Math.atan2(-cz, cx) };
}

/** a piece of kind k. Heaped: leaning on what is under it (the longer, the less: a plank or a branch lies all but flat
 *  on the water however it is piled; leaning as a bottle may, they stood up out of a heap like quills), and, unless
 *  `own` is false (whoever puts it turns it: along a rock's face, a bank), turned any way. `grime`: how filmed it is
 *  with what the water carries, about (the longer it has been in it, the more) */
function makePiece(k: number, r: Rnd, size: number, heaped: boolean, own = true, grime = 1): Piece {
  const sp = TRASH[TRASH_KINDS[k]];
  const scale = between(r, sp.scale[0], sp.scale[1]) * size, st = sp.stretch(r);
  const d: V3 = [sp.dims[0] * st[0] * scale, sp.dims[1] * st[1] * scale, sp.dims[2] * st[2] * scale];
  let { q, y } = sp.rest(r, d);
  if (heaped) {
    const a = r() * TAU, lean = Math.min(0.45, 0.06 / Math.max(0.05, d[0] / 2));
    q = qMul(qAxis(Math.cos(a), 0, Math.sin(a), between(r, 0, lean)), own ? qMul(qAxis(0, 1, 0, r() * TAU), q) : q);
  }
  // its colours, darkened more or less (the water's own film is laid on in the shader, by its colour as it is now)
  const dim = (c: number): V3 => { const g = between(r, 0.72, 1); return [lin((c >> 16) & 255) * g, lin((c >> 8) & 255) * g, lin(c & 255) * g]; };
  const b = pick(sp.body, r), body = dim(b[0]);
  const a = sp.accent ? pick(sp.accent, r) : null, acc = a ? dim(a[0]) : ([body[0] * 0.55, body[1] * 0.5, body[2] * 0.45] as V3);
  const l = sp.label && r() < sp.labelShare ? pick(sp.label, r) : null, lab = l ? dim(l[0]) : body;
  const by = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  const rough = Math.max(0.05, Math.min(1, sp.rough + between(r, -0.06, 0.12)));
  const col = [by(body[0]), by(body[1]), by(body[2]), by(rough), by(acc[0]), by(acc[1]), by(acc[2]), by(a?.[2] ?? 0), by(lab[0]), by(lab[1]), by(lab[2]), by(b[2] ?? 0)];
  const fp = footprint(d, q);
  return {
    k, scale, S: [st[0], st[1], st[2], between(r, sp.crumple[0], sp.crumple[1])], q, y, col, reach: 0.5 * Math.hypot(d[0], d[1], d[2]), d, fp,
    area: Math.PI * fp.r * fp.r + 4 * fp.e * fp.r, grime: Math.min(1.4, grime * between(r, 0.5, 1.1)),
  };
}

/** the turn (the shader's: its length along (cos, sin) of it) of a piece caught against something running at angle
 *  `along`: a long one (a plank, a branch, a big bottle) lies along it, either way, a little askew; a small one any way */
const lieAlong = (p: Piece, r: Rnd, along: number) => (p.d[0] > 0.28 ? along + (r() < 0.5 ? 0 : Math.PI) + between(r, -0.35, 0.35) : r() * TAU);

/** a kind for a layer (0 scattered, 1 patches, 2 drifting heaps, 3 caught), by how often each is found there */
function kindFor(layer: number, r: Rnd): number {
  let sum = 0;
  for (const k of TRASH_KINDS) sum += TRASH[k].w[layer];
  let u = r() * sum;
  for (let i = 0; i < TRASH_KINDS.length; i++) { u -= TRASH[TRASH_KINDS[i]].w[layer]; if (u <= 0) return i; }
  return 0;
}

/** a float as a half float's bits (for a texture of them) */
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
function toHalf(v: number): number {
  f32[0] = v;
  const x = u32[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff;
  if (e <= 0) return sign;
  if (e >= 31) return sign | 0x7c00;
  return sign | (e << 10) | ((m + 0x1000) >>> 13);
}

/** A dirty river's trash: its path, each layer's pieces, the bodies its simulation moves and what they run into (null:
 *  a clean river, or none at this quality). `amount` scales how many by the preset; `hAt` the carved ground (what is
 *  stranded lies on it); `endsDead` the river ends in the ground (not into another's water), where what it carries
 *  piles up */
/** ACCRA: its arrays, to hand over from the worker without copying (the kinds' pieces are views of `f` and `c`) */
export const trashBuffers = (t: TrashOut): ArrayBuffer[] => [t.path.buffer, t.sim.buffer, t.sdf.buffer, t.f.buffer, t.c.buffer, t.reaches.buffer] as ArrayBuffer[];
// ACCRA: `fieldLen` the length of the river whose field it rides when the rows are a reach of it (build.ts soloSlice;
// absent: its own rows' length)
export function buildTrash(r: River, rows: TrashRow[], falls: FallOut[], rocks: Rock[], hAt: (x: number, z: number) => number, amount: number, margin: number, endsDead: boolean, fieldLen?: number): TrashOut | null {
  const st = r.settings, lvl = st.trash ?? 0;
  if (!(lvl > 0) || amount <= 0 || rows.length < 2) return null;
  // each layer comes in as the one before it is whole
  const layer = (k: number, m: number | undefined) => Math.max(0, Math.min(1, lvl - k)) * (m ?? 1) * amount;
  const a1 = layer(0, st.trashScatter), a2 = layer(1, st.trashPatches), a3 = layer(2, st.trashHeaps), a4 = layer(3, st.trashCaught);
  const size = Math.max(0.2, st.trashSize ?? 1);
  // (the heap across its dead end: how deep it is; what drifts goes under before its front)
  const rnd5 = rng(seedOf(r.id, 5)), endD = endsDead && a4 > 0 ? (1.2 + 1.6 * Math.min(a4, 2)) * between(rnd5, 0.8, 1.2) : 0;
  const P = new Path(r.id, rows, falls, st.rapids, endD * 0.8);
  const n = P.n;
  // its water's area, its mean speed, its narrowest
  let area = 0, vs = 0, ss = 0, minW = Infinity;
  for (let i = 0; i < n - 1; i++) {
    if (P.air[i]) continue;
    const ds = Math.max(0, P.s[i + 1] - P.s[i]);
    area += (P.wl[i] + P.wr[i]) * ds; vs += P.v[i] * ds; ss += ds;
    if (!P.busy[i] && P.fade[i] > 0.99) minW = Math.min(minW, P.wl[i], P.wr[i]);
  }
  const vMean = ss > 0 ? vs / ss : 1;
  if (!Number.isFinite(minW)) minW = 1;
  const out = TRASH_KINDS.map(() => ({ f: [] as number[], c: [] as number[] }));
  const layers: [number, number, number, number] = [0, 0, 0, 0];
  let now = 0;
  const put = (p: Piece, A: number[], B: number[], C: number[]) => { const o = out[p.k]; o.f.push(...A, ...B, ...C, ...p.q, ...p.S); o.c.push(...p.col); layers[now]++; };
  // the bodies, 16 numbers each (TrashOut.sim's four texels)
  const bodies: number[] = [];
  const body = (s: number, a: number, v: number, th: number, fp: Foot, mass: number, tau: number, spin: number, seed: number, heap: number) => {
    bodies.push(s, a, v, 0, th, spin, 0, 0, fp.e, fp.r, mass, tau, fp.phi, spin, seed, heap);
    return bodies.length / 16 - 1;
  };
  // (where a time into the trip and a share of the half-width put one: s, across (m), the water's speed there: slower
  // toward the banks)
  const place = (T: number, share: number) => {
    const e = P.atTime(((T % P.total) + P.total) % P.total);
    return { s: P.at(P.s, e), a: share * P.width(e, share), v: P.at(P.v, e) * (1 - 0.55 * Math.pow(Math.min(1, Math.abs(share)), 3)) };
  };
  // a loose piece: a body of its own, turned any way, set out at time T at a share of the half-width (left +)
  const loose = (p: Piece, rnd: Rnd, T: number, share: number, spinK: number) => {
    const at = place(T, share), seed = rnd();
    const k = body(at.s, at.a, at.v, rnd() * TAU, p.fp, p.area, between(rnd, 0.4, 0.65), spinOf(p, rnd, spinK), seed, 0);
    put(p, [k, 0, 0, seed], [0, 0, p.y, p.scale], [0, 0, p.grime, 1]);
  };
  // a time and a share at which a heap of reach R (m) can be (not over a fall, nor at an end, nor wider than the river)
  const roomAt = (r: Rnd, R: number): { T: number; e: number; share: number } | null => {
    for (let tries = 0; tries < 12; tries++) {
      const T = r() * P.total, e = P.atTime(T), i = Math.round(e);
      if (P.busy[i] || P.fade[i] < 0.99) continue;
      const room = Math.max(0, 1 - (R + 0.25) / Math.max(0.3, Math.min(P.at(P.wl, e), P.at(P.wr, e))));
      return { T, e, share: between(r, -room, room) };
    }
    return null;
  };
  // (a member across from its middle: as a share of the half-width it is on)
  const shareAt = (e: number, share: number, da: number) => { const a = share * P.width(e, share) + da; return Math.max(-0.95, Math.min(0.95, a / Math.max(0.2, P.width(e, a)))); };

  // (a loose piece turns slowly as it goes, a long one slower)
  const spinOf = (p: Piece, r: Rnd, k: number) => between(r, -k, k) * Math.min(1, 0.25 / Math.max(0.05, p.d[0]));
  // 1 scattered: evenly over all of it
  {
    const rnd = rng(seedOf(r.id, 1)), N = Math.round((a1 * area * 0.28) / Math.sqrt(size));
    for (let i = 0; i < N; i++) loose(makePiece(kindFor(0, rnd), rnd, size, false, true, 0.8), rnd, rnd() * P.total, between(rnd, -0.93, 0.93), 0.25);
  }
  now = 1;
  // 2 patches: places where there is more, loose (each its own body: they keep together as the water keeps them, drawn
  // out where it runs fast, bunched up where it is slow, pressed together where it is stopped)
  const patch = (rnd: Rnd, T: number, share: number, R: number, count: number, layerK: number) => {
    const e = P.atTime(T), v = Math.max(0.05, P.at(P.v, e));
    for (let m = 0; m < count; m++) {
      const p = makePiece(kindFor(layerK, rnd), rnd, size, false, true, 0.9);
      loose(p, rnd, T + (gauss(rnd) * R * 0.75) / v, shareAt(e, share, gauss(rnd) * R * 0.5), 0.2);
    }
  };
  {
    const rnd = rng(seedOf(r.id, 2)), N = Math.round((a2 * area) / 120);
    for (let i = 0; i < N; i++) {
      const R = between(rnd, 1.2, 3.6), at = roomAt(rnd, R * 0.5);
      if (!at) continue;
      patch(rnd, at.T, at.share, R, Math.round(R * R * between(rnd, 3, 6) / (size * size)), 1);
    }
  }
  now = 2;
  // 3 heaps: rafts packed and piled, drifting whole (a body: one way, one turn), each in a patch of its own
  {
    const rnd = rng(seedOf(r.id, 3)), N = Math.round((a3 * area) / 240);
    for (let i = 0; i < N; i++) {
      const R = Math.min(0.75 * minW, between(rnd, 0.55, 1.9)), at = roomAt(rnd, R);
      if (!at) continue;
      const count = Math.round((Math.PI * R * R * between(rnd, 9, 15)) / (size * size)), yaw = rnd() * TAU, spin = between(rnd, -0.07, 0.07);
      const stretch = between(rnd, 1, 1.5), ph = rnd() * TAU, lobes = 2 + Math.floor(rnd() * 3), pile = 0.06 + 0.09 * R;
      // (its body: the outline's ellipse as a capsule, as heavy as a raft piled that high; the water takes it slowly)
      const c = place(at.T, at.share);
      const k = body(c.s, c.a, c.v, -yaw, { e: R * (stretch - 1), r: R * 0.92, phi: 0 }, Math.PI * R * R * stretch * 2.5, 1.4, spin, rnd(), 1);
      for (let m = 0; m < count; m++) {
        const p = makePiece(kindFor(2, rnd), rnd, size, true, true, 1);
        // (a ragged outline, longer along the flow; piled highest in the middle)
        const th = rnd() * TAU, rr = R * Math.sqrt(rnd()) * (0.8 + 0.2 * Math.sin(lobes * th + ph)), u = rr / R;
        put(p, [k, 0, 0, rnd()], [Math.cos(th) * rr * stretch, Math.sin(th) * rr, p.y + pile * (1 - u * u) * rnd(), p.scale], [1, 0, p.grime, 1]);
      }
      patch(rnd, at.T, at.share, R * 1.8, Math.round(R * between(rnd, 4, 9) / size), 1);
    }
  }
  now = 3;
  // 4 caught: heaps that stay put
  const B = new Uint8Array(n);
  {
    // (none over or below a fall, nor where another river's falls land in this one)
    for (let i = 0; i < n; i++) {
      if (P.busy[i]) B[i] = 1;
      for (const [lx, lz] of P.landings) if (Math.hypot(P.x[i] - lx, P.z[i] - lz) < 10) B[i] = 1;
    }
  }
  const rnd4 = rng(seedOf(r.id, 4));
  // ACCRA: (the field's length; and the reaches' own span, from its first row: the same on a whole river)
  const length = fieldLen ?? P.s[n - 1], sR = P.s[0], spanR = Math.max(1e-3, P.s[n - 1] - sR);
  // (where the river's field is at s, a: along, across from its right margin to its left)
  const fieldV = (s: number, a: number) => { const e = P.atS(s), wl = P.at(P.wl, e), wr = P.at(P.wr, e); return (a + wr + margin) / (wl + wr + 2 * margin); };
  // what stands still that a drifting piece runs into (s, across, its turn on the river, its shape): the caught pieces
  // afloat
  const solids: number[] = [];
  // a piece caught: where it is (x, z, its middle's height), the water's level there, its turn, afloat (bobs) or not;
  // where it is on the river (s, across)
  const caught = (p: Piece, rnd: Rnd, x: number, z: number, y: number, water: number, yaw: number, afloat: boolean, s: number, a: number) => {
    put(p, [x, z, y, rnd()], [s / length, fieldV(s, a), water, p.scale], [2, yaw, p.grime, afloat ? 1 : 0]);
    if (!afloat) return;
    // (its turn on the river: the drawing turns its length to (cos yaw, sin yaw); the river runs at atan2(tz, tx))
    const e = P.atS(s);
    solids.push(s, a, Math.atan2(P.at(P.tz, e), P.at(P.tx, e)) - yaw + p.fp.phi, p.fp.e, p.fp.r);
  };
  // a piece at row e, `across` m from the middle: afloat on the water there, or stranded on the bank past its edge;
  // lying along the way `along` (the bank, across the river's end) if it is long
  const lay = (p: Piece, rnd: Rnd, e: number, across: number, up: number, along: number) => {
    const pt = P.point(e, across), water = P.at(P.level, e), ground = hAt(pt.x, pt.z), yaw = lieAlong(p, rnd, along), s = P.at(P.s, e);
    if (ground > water - 0.02) caught(p, rnd, pt.x, pt.z, ground + p.d[1] * 0.3 + up * 0.5, water, yaw, false, s, across);
    else caught(p, rnd, pt.x, pt.z, water + p.y + up, water, yaw, true, s, across);
  };
  // the rocks standing out of its water: what it carries is pressed against their upstream faces; and they stand in
  // its way (s, across, how wide at the water)
  const stones: number[] = [];
  {
    const found: { x: number; z: number; w: number; e: number; tx: number; tz: number; s: number; a: number }[] = [];
    for (const k of rocks) {
      let best = -1, bd = Infinity;
      for (let i = 0; i < n; i++) { const d = (k.x - P.x[i]) ** 2 + (k.z - P.z[i]) ** 2; if (d < bd) { bd = d; best = i; } }
      if (best < 0 || P.air[best]) continue;
      const px = k.x - P.x[best], pz = k.z - P.z[best], along = px * P.tx[best] + pz * P.tz[best], a = px * P.tz[best] - pz * P.tx[best];
      if (Math.abs(along) > 2 || Math.abs(a) > (a >= 0 ? P.wl[best] : P.wr[best]) + k.r) continue;
      const level = P.level[best], top = hAt(k.x, k.z) + k.h;
      if (level - top >= 0.02) continue;
      // (how wide it stands at the water: as the build reckons it for its foam)
      const hz = (level - (top - k.h * 0.62)) / (k.h * 0.62), w = Math.max(0.3 * k.r, 1.05 * k.r * Math.sqrt(Math.max(0, 1 - hz * hz)));
      found.push({ x: k.x, z: k.z, w, e: best, tx: P.tx[best], tz: P.tz[best], s: P.s[best] + along, a });
    }
    found.sort((p, q) => q.w - p.w);
    for (const f of found) stones.push(f.s, f.a, f.w);
    for (const f of found) {
      if (B[f.e] || rnd4() > a4 * 1.4) continue;
      const D = (0.25 + 0.5 * f.w) * (0.6 + 0.5 * Math.min(a4, 2)), count = Math.round(((10 + 26 * f.w) * Math.min(a4, 2.5) * between(rnd4, 0.6, 1.3)) / (size * size));
      const level = P.level[f.e], lx = f.tz, lz = -f.tx;
      for (let m = 0; m < count; m++) {
        const p = makePiece(kindFor(3, rnd4), rnd4, size, true, false, 1.25);
        // (a crescent on its upstream face, piled against it; what is long lies along the face, pressed to it)
        const th = between(rnd4, -1.35, 1.35), rr = f.w * 1.02 + Math.min(p.reach, 0.25) * 0.5 + D * Math.pow(rnd4(), 1.5), u = Math.min(1, (rr - f.w) / D);
        const ds = -Math.cos(th) * rr, da = Math.sin(th) * rr;
        const x = f.x + f.tx * ds + lx * da, z = f.z + f.tz * ds + lz * da;
        const face = Math.atan2(f.tz * Math.sin(th) + lz * Math.cos(th), f.tx * Math.sin(th) + lx * Math.cos(th));
        caught(p, rnd4, x, z, level + p.y + (0.05 + 0.12 * f.w) * (1 - u) * (1 - u) * rnd4(), level, lieAlong(p, rnd4, face), true, f.s + ds, f.a + da);
      }
    }
  }
  if (a4 > 0) {
    // along the banks where the water is slack: the inside of a bend, a slow reach (a windrow along the edge, piled in
    // its middle, some of it stranded on the bank)
    const step = 9;
    for (let s = P.s[0] + 4; s < P.s[n - 1] - 4; s += step) {
      const sj = s + between(rnd4, -3, 3), e = P.atS(sj), i = Math.round(e);
      if (B[i] || P.fade[i] < 0.99) continue;
      const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), ds = Math.max(0.1, P.s[b] - P.s[a]);
      // (the way it turns: toward its left, + )
      const bend = ((P.tx[b] - P.tx[a]) * P.tz[i] - (P.tz[b] - P.tz[a]) * P.tx[i]) / ds, slow = sstep(1.0, 0.45, P.v[i] / vMean);
      for (const side of [1, -1]) {
        const score = 0.35 + 1.2 * sstep(0.004, 0.05, bend * side) + 0.8 * slow;
        if (rnd4() > a4 * 0.3 * score) continue;
        const Lw = between(rnd4, 2.5, 9) * (0.6 + 0.4 * Math.min(a4, 2)), w0 = side > 0 ? P.at(P.wl, e) : P.at(P.wr, e), bw = Math.min(0.45 * w0, between(rnd4, 0.35, 1.2));
        const count = Math.round((Lw * bw * between(rnd4, 7, 13)) / (size * size)), pile = 0.05 + 0.08 * bw;
        for (let m = 0; m < count; m++) {
          const p = makePiece(kindFor(3, rnd4), rnd4, size, true, false, 1.25), u = rnd4(), em = P.atS(sj + (u - 0.5) * Lw), w = side > 0 ? P.at(P.wl, em) : P.at(P.wr, em);
          const into = (bw + 0.3) * Math.pow(rnd4(), 0.8);
          lay(p, rnd4, em, side * (w + 0.3 - into), pile * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, into / (bw + 0.3))) * rnd4(), Math.atan2(P.at(P.tz, em), P.at(P.tx, em)));
        }
      }
    }
    // at its end, if it ends in the ground: what it carries piles up across it
    if (endsDead) {
      const D = endD, s1 = P.s[n - 1], wE = P.wl[n - 1] + P.wr[n - 1];
      const count = Math.round((D * wE * between(rnd4, 6, 10) * Math.min(a4, 2)) / (size * size));
      for (let m = 0; m < count; m++) {
        const p = makePiece(kindFor(3, rnd4), rnd4, size, true, false, 1.25), u = Math.pow(rnd4(), 0.7), em = P.atS(s1 - 0.3 - u * D);
        const share = between(rnd4, -1.05, 1.05), w = P.width(em, share);
        // (what is long lies across it, as a jam does)
        lay(p, rnd4, em, share * w, (0.04 + 0.1 * Math.min(a4, 2)) * (1 - u) * rnd4(), Math.atan2(-P.at(P.tx, em), P.at(P.tz, em)));
      }
    }
  }

  // ---- what drifts finds the others on a grid along and across the river, laid anew each step (its cell as fine as
  // a million cells, or half that on Low, allow; never finer than 8 cm); what stands still is a field of how far from
  // it, baked here (half as fine: it is smooth)
  let maxW = 0;
  for (let i = 0; i < n; i++) maxW = Math.max(maxW, P.wl[i], P.wr[i]);
  const reach = maxW + 0.6, sStart = P.s[0] - 1, span = P.s[n - 1] - P.s[0] + 2;
  const cap = 1e6 * Math.min(1, amount + 0.25);
  const cell = Math.max(0.08, Math.sqrt((span * 2 * reach) / cap), span / 4000, (2 * reach) / 1000);
  const grid: TrashOut['grid'] = [cell, Math.ceil(span / cell), Math.ceil((2 * reach) / cell), reach, sStart];
  const sc = Math.max(0.15, 2 * cell), SW = Math.ceil(span / sc) + 1, SH = Math.ceil((2 * reach) / sc) + 1, DMAX = 2.5;
  const D = new Float32Array(SW * SH);
  // (its banks: how far in from them; nothing over a fall's air)
  for (let i = 0; i < SW; i++) {
    const s = sStart + (i + 0.5) * sc, e = P.atS(s), wl = P.at(P.wl, e), wr = P.at(P.wr, e), air = P.at(P.air, e) > 0.5;
    for (let j = 0; j < SH; j++) { const a = -reach + (j + 0.5) * sc; D[j * SW + i] = air ? DMAX : Math.min(DMAX, wl - a, a + wr); }
  }
  // (a capsule standing in it: a rock is a round, a caught piece its own shape)
  const stamp = (s0: number, a0: number, ang: number, e: number, rad: number) => {
    const ext = e + rad + DMAX, cx = Math.cos(ang), cy = Math.sin(ang);
    const i0 = Math.max(0, Math.floor((s0 - ext - sStart) / sc)), i1 = Math.min(SW - 1, Math.ceil((s0 + ext - sStart) / sc));
    const j0 = Math.max(0, Math.floor((a0 - ext + reach) / sc)), j1 = Math.min(SH - 1, Math.ceil((a0 + ext + reach) / sc));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ds = sStart + (i + 0.5) * sc - s0, da = -reach + (j + 0.5) * sc - a0, t = Math.max(-e, Math.min(e, ds * cx + da * cy));
      const d = Math.hypot(ds - cx * t, da - cy * t) - rad, k = j * SW + i;
      if (d < D[k]) D[k] = d;
    }
  };
  for (let k = 0; k < stones.length; k += 3) stamp(stones[k], stones[k + 1], 0, 0, stones[k + 2]);
  for (let k = 0; k < solids.length; k += 5) stamp(solids[k], solids[k + 1], solids[k + 2], solids[k + 3], solids[k + 4]);
  const sdf = new Uint16Array(SW * SH);
  for (let k = 0; k < D.length; k++) sdf[k] = toHalf(D[k]);
  // (the bodies, their four texels each in four blocks)
  const nb = bodies.length / 16, simH = Math.max(1, Math.ceil(nb / SIM_W)), block = SIM_W * simH * 4, sim = new Float32Array(block * 4);
  for (let k = 0; k < nb; k++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) sim[b * block + k * 4 + c] = bodies[k * 16 + b * 4 + c];

  // ---- out: the path as a texture, the pieces a kind at a time: what drifts, then what is caught, along the river
  // and cut in reaches (each with a sphere round its pieces, each as far as it reaches)
  const W = 1024, tex = P.texture(W);
  const nc = Math.max(1, Math.ceil(spanR / TRASH_REACH)), box = new Float64Array(nc * 6); // ACCRA: spanR
  for (let c = 0; c < nc; c++) box.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], c * 6);
  let count = 0;
  const kinds: TrashOut['kinds'] = [];
  // ACCRA: one buffer for all kinds (the far stand-in draws them at once), each kind's largest piece
  const total = out.reduce((a, o) => a + o.c.length / TRASH_BYTES, 0), allF = new Float32Array(total * TRASH_FLOATS), allC = new Uint8Array(total * TRASH_BYTES);
  out.forEach((o, k) => {
    const m = o.c.length / TRASH_BYTES;
    if (!m) return;
    const base = count;
    count += m;
    const dims = TRASH[TRASH_KINDS[k]].dims, drift: number[] = [], held: { i: number; u: number; c: number }[] = [];
    let rd = 0, rc = 0, sd = 0;
    for (let i = 0; i < m; i++) {
      const F = i * TRASH_FLOATS;
      // ACCRA: (how far it reaches, as the drawing takes it; a drifting one's spread from its body, as the drawing's)
      const Rk = 0.5 * Math.hypot(dims[0] * o.f[F + 16], dims[1] * o.f[F + 17], dims[2] * o.f[F + 18]) * o.f[F + 7];
      if (o.f[F + 8] < 1.5) { rd = Math.max(rd, Rk); sd = Math.max(sd, 2.5 * Math.hypot(o.f[F + 4], o.f[F + 5], o.f[F + 6]) + 1); }
      else rc = Math.max(rc, Rk);
      if (o.f[F + 8] < 1.5) { drift.push(i); continue; }
      // (a caught one: where it is along the field (B.x), its place (A: x, z, its middle's height), how far it
      // reaches (as the drawing takes it: half its proportioned size's diagonal), and a hand for its bobbing)
      const u = o.f[F + 4], c = Math.min(nc - 1, Math.max(0, Math.floor(((u * length - sR) / spanR) * nc))); // ACCRA: (its reach, from the first row)
      held.push({ i, u, c });
      const R = 0.5 * Math.hypot(dims[0] * o.f[F + 16], dims[1] * o.f[F + 17], dims[2] * o.f[F + 18]) * o.f[F + 7] + 0.1;
      const x = o.f[F], z = o.f[F + 1], y = o.f[F + 2], b = c * 6;
      box[b] = Math.min(box[b], x - R); box[b + 1] = Math.min(box[b + 1], y - R); box[b + 2] = Math.min(box[b + 2], z - R);
      box[b + 3] = Math.max(box[b + 3], x + R); box[b + 4] = Math.max(box[b + 4], y + R); box[b + 5] = Math.max(box[b + 5], z + R);
    }
    held.sort((p, q) => p.u - q.u);
    // ACCRA: (views of the one buffer)
    const f = allF.subarray(base * TRASH_FLOATS, (base + m) * TRASH_FLOATS), col = allC.subarray(base * TRASH_BYTES, (base + m) * TRASH_BYTES), cut = new Uint32Array(nc + 1);
    let j = 0;
    for (const i of drift.concat(held.map((h) => h.i))) {
      for (let t = 0; t < TRASH_FLOATS; t++) f[j * TRASH_FLOATS + t] = o.f[i * TRASH_FLOATS + t];
      for (let t = 0; t < TRASH_BYTES; t++) col[j * TRASH_BYTES + t] = o.c[i * TRASH_BYTES + t];
      // ACCRA: (its kind with its mode: the far stand-in's)
      f[j * TRASH_FLOATS + 8] += 4 * k;
      j++;
    }
    for (const h of held) cut[h.c + 1]++;
    for (let c = 0; c < nc; c++) cut[c + 1] += cut[c];
    kinds.push({ kind: k, n: m, f, c: col, drift: drift.length, cut, base, rd, rc, sd });
  });
  if (!count) return null;
  const chunks = new Float32Array(nc * 4);
  for (let c = 0; c < nc; c++) {
    const b = c * 6;
    if (box[b] > box[b + 3]) { chunks[c * 4 + 3] = -1; continue; }
    chunks.set([(box[b] + box[b + 3]) / 2, (box[b + 1] + box[b + 4]) / 2, (box[b + 2] + box[b + 5]) / 2, Math.hypot(box[b + 3] - box[b], box[b + 4] - box[b + 1], box[b + 5] - box[b + 2]) / 2], c * 4);
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const w = Math.max(P.wl[i], P.wr[i]) + 2;
    x0 = Math.min(x0, P.x[i] - w); x1 = Math.max(x1, P.x[i] + w); z0 = Math.min(z0, P.z[i] - w); z1 = Math.max(z1, P.z[i] + w);
    y0 = Math.min(y0, P.y[i] - 1.5); y1 = Math.max(y1, P.y[i] + 1.5);
  }
  // ACCRA: a sphere round each reach's water (each stretch of the path between two of its points boxed into every
  // reach it runs through, as wide as the river there and 2 m more, 1.5 m over and under it, as the whole's sphere)
  const rb = new Float64Array(nc * 6), reaches = new Float32Array(nc * 4);
  for (let c = 0; c < nc; c++) rb.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], c * 6);
  const cOf = (s: number) => Math.min(nc - 1, Math.max(0, Math.floor(((s - sR) / spanR) * nc)));
  for (let i = 0; i < n - 1; i++) {
    const wa = Math.max(P.wl[i], P.wr[i]) + 2, wb = Math.max(P.wl[i + 1], P.wr[i + 1]) + 2;
    const lx = Math.min(P.x[i] - wa, P.x[i + 1] - wb), hx = Math.max(P.x[i] + wa, P.x[i + 1] + wb);
    const lz = Math.min(P.z[i] - wa, P.z[i + 1] - wb), hz = Math.max(P.z[i] + wa, P.z[i + 1] + wb);
    const ly = Math.min(P.y[i], P.y[i + 1]) - 1.5, hy = Math.max(P.y[i], P.y[i + 1]) + 1.5;
    for (let c = cOf(Math.min(P.s[i], P.s[i + 1])), c1 = cOf(Math.max(P.s[i], P.s[i + 1])); c <= c1; c++) {
      const b = c * 6;
      rb[b] = Math.min(rb[b], lx); rb[b + 1] = Math.min(rb[b + 1], ly); rb[b + 2] = Math.min(rb[b + 2], lz);
      rb[b + 3] = Math.max(rb[b + 3], hx); rb[b + 4] = Math.max(rb[b + 4], hy); rb[b + 5] = Math.max(rb[b + 5], hz);
    }
  }
  for (let c = 0; c < nc; c++) {
    const b = c * 6;
    if (rb[b] > rb[b + 3]) { reaches[c * 4 + 3] = -1; continue; }
    reaches.set([(rb[b] + rb[b + 3]) / 2, (rb[b + 1] + rb[b + 4]) / 2, (rb[b + 2] + rb[b + 5]) / 2, Math.hypot(rb[b + 3] - rb[b], rb[b + 4] - rb[b + 1], rb[b + 5] - rb[b + 2]) / 2], c * 4);
  }
  return {
    path: tex.data, pathW: W, pathH: tex.h, info: [n, tex.K, P.s[0], P.s[n - 1], length, margin],
    kinds, chunks, sim, bodies: nb, simH, sdf, sdfW: SW, sdfH: SH, sdfCell: sc, grid, count, layers, f: allF, c: allC, reaches,
    sphere: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2],
  };
}
