// Two compound walls from Kobina's pictures (6 Nov 2026, with the gates: "Yes, add the walls"): picture 7, a wall of
// short panels stepped in and out along its line, each level-topped, in a rough sprayed (tyrolean) render; picture 8,
// an old rendered wall, its paint peeling to grey cement and damp rising from the ground, proud piers, a coping and
// spikes set along its top. The walls job builds them (src/gen/walls.ts), the facade shader finishes them by aWall's
// fourth byte (src/render/materials.ts), the spikes are instanced near the camera (src/render/wallSpikes.ts).
//
// The city's walls carry the plots stage's types (pipeline plots.py MAT); some become these here, by a hash of the wall
// (the same in the walls job and in the editor's worker, so the editor shows the type drawn). No three.js: workers.
import { osmSeed } from '../core/hash';
import { defaultConcrete, type ConcreteLook } from '../surface/look';

/** wall types (src/data/worldEdits.ts WALL_MATS): pipeline plots.py's, the editor's two, these two, the median barrier,
 *  the steel guard rail, the metal barrier and the two mesh fences */
export const WALL_MAT = { panel: 0, render: 1, block: 2, sheet: 3, hoarding: 4, balustrade: 5, railing: 6, staggered: 7, old: 8, median: 9, guardrail: 10, barrier: 11, chain: 12, welded: 13 } as const;
/** the mesh fences (Kobina, 10 Dec 2026, two pictures: "let's make there wire mesh fences and add to our wall tool (now
 *  to be called wall/fence) as types") */
export const FENCES = new Set<number>([WALL_MAT.chain, WALL_MAT.welded]);
// (the chain-link fence, his first picture, round a court: black coated chain-link to a top rail, on round black posts
// about 3 m apart, and since his picture of 19 Dec 2026 arms of barbed wire on them; its sizes are in Rust, with what
// builds it: wasm/accra-gen src/fence.rs, as the welded one's)
// (the welded mesh fence, his second picture: twin-wire panels about 2.5 m long, powder-coated moss green, on square posts
// with black clamps; on a low brick wall under a precast coping where its options say: WallOpts.plinth)
/** the low brick wall's height the editor offers and gives a welded mesh fence first (m) */
export const PLINTH_RANGE = [0.25, 1.2] as const, PLINTH_DEFAULT = 0.6;
/** the median barrier (Kobina, 8 Nov 2026, Nsawam Road north of the Kwame Nkrumah Interchange: "draw the concrete
 *  median (as a new wall type) and the square wire mesh on top of it"): a precast New Jersey barrier 0.81 m high and
 *  0.6 m at its foot, in 3.8 m units, and above it, where the wall stands higher than the barrier, a welded square
 *  wire mesh (100 mm openings) on steel posts about 2.75 m apart, rusted */
export const MEDIAN = { h: 0.81, foot: 0.6, unit: 3.8, post: 2.75, mesh: 0.1, tip: 0.33 } as const;
/** a jersey barrier's concrete with nothing set (src/surface/look.ts), from its id (a city wall's `<block>:<index>`, a
 *  drawn one's record id): precast, a joint at each unit's end; hit and splashed by the traffic, seldom mossy */
export const barrierConcrete = (id: string): ConcreteLook => {
  const c = defaultConcrete(`bar:${id}`, ['barrier', 'precast', 'barrier', 'fence']);
  return { ...c, growth: c.growth * 0.4, reach: Math.min(c.reach, 0.5), joints: MEDIAN.unit };
};
/** the median barrier's tapered ends the editor offers (m, 0 a square end) */
export const TAPER_RANGE = [0, 8] as const, TAPER_DEFAULT = 3.8;
/** the steel guard rail (Kobina, 15 Nov 2026, of the barriers on the city's medians: "most are supposed to be
 *  galvanised steel guard rails. or concrete median guard rails ... make the steel guard rail another wall type, so they
 *  can be laid by hand"): a galvanised W-beam `depth` deep, its two ridges standing `ridge` proud of its back, its top at
 *  the wall's height (0.75 m as a rule), bolted through spacer blocks `block` deep to posts `postW` across the line and
 *  `postT` along it about `post` apart; its beams in panels of about `unit` that follow the ground, each end turned back
 *  `flare` past its last post. `w`: the beam's section, (out from its back, up from its bottom) */
export const GUARD = { depth: 0.31, ridge: 0.083, block: 0.15, postW: 0.15, postT: 0.1, post: 2.0, unit: 4.0, flare: 0.4,
  w: [[0, 0], [0.014, 0.022], [0.083, 0.072], [0.083, 0.108], [0.03, 0.142], [0.03, 0.168], [0.083, 0.202], [0.083, 0.238], [0.014, 0.288], [0, 0.31]] } as const;
/** the metal barrier (Kobina, 17 Nov 2026, of the railing along the N6's embankment at Alajo and on its banks, Street
 *  View Aug 2024: "behind the guard rail ... is a metal barrier. make a new wall type for it", drawn as a frame of a top
 *  rail, a second rail under it, a bottom rail and close upright bars, a post between panels): painted steel, the paint
 *  weathered brown to rust. Its posts `postW` square about `post` apart; its rails `rail` square, the second `second`
 *  under the top, the bottom one's middle `bottom` over the ground; uprights `bar` square about `every` apart between
 *  the bottom rail and the second (m) */
export const BARRIER = { post: 2.4, postW: 0.05, rail: 0.04, second: 0.16, bottom: 0.12, bar: 0.016, every: 0.13 } as const;
/** aWall's fourth byte: the facade shader's finish (0 none; 3, the old median mesh's, is free: the mesh is a wire
 *  panel now) */
export const WALL_FINISH = { rough: 1, old: 2, mesh: 3, galv: 4, paint: 5, brick: 6, precast: 7 } as const;
/** wire mesh panels (src/render/wireMesh.ts, Quality.wireMesh): the welded square mesh on a jersey barrier (Kobina, 10
 *  Dec 2026: it "don't show well unless in special camera angles"), the chain-link and the twin-wire welded panel of
 *  the mesh fences. Each kind's wires (spacing and diameter in m) are the shader's (src/render/wireMesh.ts) */
export const WIRE = { square: 0, chain: 1, panel: 2 } as const;
// (a strand of barbed wire's kind is 4 and over: its direction and its barbs' spacing are in it, fence.rs strand)
/** a wire mesh vertex: x, y, z (three.js axes), along the wall (m), up the panel (m), kind (WIRE), colour (r * 65536 + g *
 *  256 + b) */
export const WIRE_STRIDE = 7;
/** the old wall's painted coping's depth (m) */
export const OLD_WALL = { coping: 0.07 } as const;

/**
 * A wall's options (Kobina, 7 Nov 2026: "the spikes should be an option, that can be applied on top of any wall ... the
 * staggered design lacks a depth settings ... almost all walls have the interleaved piers. make it a togglable option
 * and add width and depth settings to it as well"): piers, their width along the wall, how far they stand proud of
 * each face and how far apart; spikes along the top; how far a staggered wall's panels stand out of its line or back
 * from it (m).
 */
export interface WallOpts { piers: boolean; pierW: number; pierD: number; pierEvery: number; spikes: boolean; stagger: number;
  /** a steel guard rail's beams: on both faces (0, a median's), or only on the left (1) or right (2) of its line, looking
   *  from its first point */
  faces: number;
  /** a median barrier's ends tapered: its top sloping down over this many metres from its first point (taperA) and to
   *  its last (taperB) to where the section's lower slope begins; 0 a square end */
  taperA: number; taperB: number;
  /** a welded mesh fence on a low brick wall this high (m; 0 on the ground) */
  plinth: number;
  /** a chain-link fence's top and middle rails; without, its mesh ends in its twisted points, as on Kobina's picture of
   *  19 Dec 2026 */
  rails: boolean;
  /** a chain-link fence's gate: how wide (m; 0 none), and how far along the line its middle is (m) */
  gate: number; gateAt: number;
  /** a mesh fence's barbed wire (the same picture: "a flat barbed wire rows (as in shot, min 2, max 5) option"): its rows
   *  (0 none), on a cranked arm on each post that leans `barbLean` degrees off upright to the left of its line (to the
   *  right below 0, 0 straight up), `barbGap` m apart up the arm, its barbs every `barbEvery` m, from new to rusted
   *  (0 to 1) */
  barb: number; barbLean: number; barbGap: number; barbEvery: number; barbRust: number;
  /** where the gate's middle stands (the walls job's: never kept) */
  gatePt?: [number, number] }
/** the edits' optional fields of the same (src/data/worldEdits.ts WallEdit, WallLine) */
export type WallOptEdit = Partial<Omit<WallOpts, 'gatePt'>>;
/** what the editor offers for a fence's barbed wire and gate, and the rows first given: from the picture, its arm some
 *  25 degrees off upright, its three strands 17 cm apart, a barb every 10 cm */
export const BARB = { rows: [2, 5], first: 3, lean: [5, 45], gap: [0.08, 0.3], every: [0.05, 0.25] } as const, GATE_RANGE = [0.8, 5] as const;
const FENCE_OPTS = { rails: true, gate: 0, gateAt: 0, barb: 0, barbLean: 25, barbGap: 0.17, barbEvery: 0.1, barbRust: 0.1 };
/** a green PVC coat, the picture's (a fence's colour as the editor keeps it) */
export const FENCE_GREEN = '#03190e';
/** the types piers stand in (the balustrade and the railing have their own; sheet, hoarding and the staggered panels none) */
export const PIERED = new Set<number>([WALL_MAT.panel, WALL_MAT.render, WALL_MAT.block, WALL_MAT.old]);
/** the ranges the editor offers (m) */
export const PIER_RANGE = { w: [0.2, 0.8], d: [0.02, 0.25], every: [1.5, 8] } as const, STAGGER_RANGE = [0.02, 0.3] as const;


/** a wall laid in the editor: its type's own (panel walls their pilasters every 4 m, the old wall piers and spikes,
 *  other render and block walls piers every 3 m) */
export function drawnWallOpts(mat: number): WallOpts {
  if (mat === WALL_MAT.panel) return { piers: true, pierW: 0.36, pierD: 0.08, pierEvery: 4, spikes: false, stagger: 0.07, faces: 0, taperA: 0, taperB: 0, plinth: 0, ...FENCE_OPTS };
  return { piers: mat === WALL_MAT.render || mat === WALL_MAT.block || mat === WALL_MAT.old, pierW: 0.34, pierD: 0.06, pierEvery: 3, spikes: mat === WALL_MAT.old, stagger: 0.07, faces: 0, taperA: 0, taperB: 0,
    plinth: mat === WALL_MAT.welded ? PLINTH_DEFAULT : 0, ...FENCE_OPTS };
}

/** typology.ts TYP and CTX codes this reads (the wall pack's typ and the low nibble of cs) */
const TYP_BUNGALOW = 2, TYP_VILLA = 3, TYP_COMPOUND = 1, CTX_INFORMAL = 0, CTX_COMMERCIAL = 1, CTX_PLANNED = 2, CTX_ESTATE = 3, CTX_SPARSE = 5;

/**
 * A city wall's type: the pack's, or one of these two for some of its generated render and panel walls. Staggered
 * rough render round newer houses (villas and bungalows in planned, estate and sparse districts: 16 %); old render
 * with spikes round older ones (compound houses anywhere 20 %, other houses in informal, commercial and planned
 * districts 9 %). `k` the wall's index in the pack, ci, cj its chunk (as the walls job seeds it).
 */
export function cityWallMat(mat: number, typ: number, cs: number, k: number, ci: number, cj: number): number {
  if (cs >> 4 !== 0 || (mat !== WALL_MAT.render && mat !== WALL_MAT.panel)) return mat;
  const ctx = cs & 15, r = (osmSeed(k * 7919 + ci * 131 + cj, 3) >>> 8) & 1023;
  if ((typ === TYP_VILLA || typ === TYP_BUNGALOW) && (ctx === CTX_PLANNED || ctx === CTX_ESTATE || ctx === CTX_SPARSE) && r < 164) return WALL_MAT.staggered;
  if (mat === WALL_MAT.render && (typ === TYP_COMPOUND ? r >= 820 : (ctx === CTX_INFORMAL || ctx === CTX_COMMERCIAL || ctx === CTX_PLANNED) && r >= 932)) return WALL_MAT.old;
  return mat;
}

/**
 * A city wall's options, `mat` its type as cityWallMat gives it: panel walls their pilasters as they had them (every
 * 4 m, 0.36 m wide, 8 cm proud); most render and block walls piers 2.8 to 3.6 m apart, 0.3 to 0.4 m wide, 4 to 9 cm
 * proud (`piers`: Quality.wallPiers; without, only the panel walls'); the old walls piers and spikes; spikes on 7 % of
 * the other render and block walls in informal, commercial and planned districts; a staggered wall's panels 6 to 10 cm
 * out of its line and back.
 */
export function cityWallOpts(mat: number, cs: number, k: number, ci: number, cj: number, piers = true): WallOpts {
  const h = osmSeed(k * 7919 + ci * 131 + cj, 4) >>> 0, r = (b: number) => ((h >>> b) & 255) / 255;
  const ctx = cs & 15, o = drawnWallOpts(mat);
  if (mat === WALL_MAT.panel) return o;
  const own = mat === WALL_MAT.old || (PIERED.has(mat) && r(0) < 0.86);
  o.piers = own && (piers || mat === WALL_MAT.old);
  o.pierEvery = 2.8 + 0.8 * r(8); o.pierW = 0.3 + 0.1 * r(16); o.pierD = 0.04 + 0.05 * r(24);
  o.spikes = mat === WALL_MAT.old || ((mat === WALL_MAT.render || mat === WALL_MAT.block) && (ctx === CTX_INFORMAL || ctx === CTX_COMMERCIAL || ctx === CTX_PLANNED) && r(4) < 0.07);
  o.stagger = 0.06 + 0.04 * r(12);
  return o;
}

/** a wall's options: its edit's over its own (the city's or its type's) */
export function wallOpts(base: WallOpts, ed?: WallOptEdit): WallOpts {
  if (!ed) return base;
  return { piers: ed.piers ?? base.piers, pierW: ed.pierW ?? base.pierW, pierD: ed.pierD ?? base.pierD, pierEvery: ed.pierEvery ?? base.pierEvery,
    spikes: ed.spikes ?? base.spikes, stagger: ed.stagger ?? base.stagger, faces: ed.faces ?? base.faces,
    taperA: ed.taperA ?? base.taperA, taperB: ed.taperB ?? base.taperB, plinth: ed.plinth ?? base.plinth, rails: ed.rails ?? base.rails, gate: ed.gate ?? base.gate, gateAt: ed.gateAt ?? base.gateAt,
    barb: ed.barb ?? base.barb, barbLean: ed.barbLean ?? base.barbLean, barbGap: ed.barbGap ?? base.barbGap, barbEvery: ed.barbEvery ?? base.barbEvery, barbRust: ed.barbRust ?? base.barbRust };
}
