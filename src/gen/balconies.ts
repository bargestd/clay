// Balconies (Kobina, 12 Dec 2026: "another problem I see is with balconies. you only cover the front but not the
// sides and there's only one shape plus not modern styles"; each part customisable). Kinds, sizes and shares from
// docs/research/houses/parts-research.md §2 (shares there are estimates).
//
// Planned once a building in the generation worker, from its era (src/gen/openings.ts), type, seed and outline, with
// the editor's settings over them (BuildingEdit.balcony):
//   - which walls: the front (90%), the sides (20%), the back (15%), or wrapped round a front corner (35% of the
//     storey houses);
//   - the shape: projecting, semi-recessed (cheek walls and a hood: the loggia's look until the roof kernel cuts real
//     recesses), corner wrap (square or rounded), curved (bowed), juliet, full-width verandah on columns;
//   - per bay, the whole wall, or staggered floor to floor; on every upper storey or the first;
//   - the rail: bottle or square balusters, a solid parapet with its coping, steel bars, ornamental burglar-proof
//     panels, frameless glass, glass on posts with a top rail, horizontal bars, perforated or laser-cut panels, timber
//     slats, steel louvres;
//   - the slab's edge (slim, a band, a picture frame), what holds it up (brackets, round or square columns), planters.
// Each balcony's plan is SPEC floats; the Rust kernel lays the plans out as parts (wasm/accra-gen balcony.rs) and the
// renderer draws them (src/render/balconies.ts). The door behind each is the openings' (addBalconyDoor): the facade
// shader paints a glazed sliding door in the bays a balcony covers.
import { rand01 } from '../core/hash';
import type { BuildingEdit } from '../data/worldEdits';
import { ERA, addBalconyDoor, facadeBays, type OpeningsPlan } from './openings';
import { TYP } from './typology';
import { carportsOn } from './carports';
import { roomReady, yard } from './porchRoom';

/** the balconies are drawn (Quality.balconies > 0, set by the generation worker at init): the shells' job then plans
 *  them too, for the doors behind them (src/gen/buildingsM5.ts planRecord) */
export let balconyDoors = false;
export function setBalconyDoors(on: boolean, force?: BalconyEdit | null, openings = false): void { balconyDoors = on; balconyForce = force ?? null; balconyCutsOn = on && openings; }
/** the walls are cut for loggias (the shells' job plans them with the openings, Quality.openings > 0); without, a
 *  recessed balcony is drawn semi-recessed (cheek walls and a hood) */
export let balconyCutsOn = false;
/** the loggias of the last planBalconies: 6 floats a hole, the outer-ring edge, u0 and u1 along it (m), y0 and y1
 *  (absolute), the recess's depth (wasm/accra-gen cuts.rs) */
export const balconyCuts: number[] = [];
/** (?balc=shape:wrap,rail:glass,...: every building's balconies so, for the look checks: tools/looks/balconies.mjs) */
let balconyForce: BalconyEdit | null = null;

/** floats a balcony's plan (wasm/accra-gen balcony.rs SPEC) */
export const SPEC = 28;
export const SHAPE = { projecting: 0, recessed: 1, semi: 2, wrap: 3, curved: 4, juliet: 5, verandah: 6 } as const;
export const SHAPE_KEYS = Object.keys(SHAPE) as (keyof typeof SHAPE)[];
export const RAIL = {
  balusters: 0, squareBalusters: 1, solid: 2, bars: 3, ornamental: 4, glass: 5, glassRail: 6, hbars: 7, perforated: 8, timber: 9, louvres: 10, none: 11,
} as const;
export const RAIL_KEYS = Object.keys(RAIL) as (keyof typeof RAIL)[];
export const EDGE = { slim: 0, band: 1, frame: 2 } as const;
export const EDGE_KEYS = Object.keys(EDGE) as (keyof typeof EDGE)[];
export const SUPPORT = { none: 0, brackets: 1, roundColumns: 2, squareColumns: 3 } as const;
export const SUPPORT_KEYS = Object.keys(SUPPORT) as (keyof typeof SUPPORT)[];
export const LAYOUT = { bays: 0, full: 1, stagger: 2 } as const;
export const LAYOUT_KEYS = Object.keys(LAYOUT) as (keyof typeof LAYOUT)[];
/** walls (BalconyEdit.sides bits) */
export const SIDE = { front: 1, back: 2, left: 4, right: 8 } as const;
/** flags (balcony.rs B_*) */
const B_RET_L = 1, B_RET_R = 2, B_HOOD = 4, B_CHEEKS = 8, B_POSTS_UP = 16, B_ROUND = 32;

/** the editor's settings (BuildingEdit.balcony; none of a field: the generator's) */
export interface BalconyEdit {
  /** balconies or none */
  on?: boolean;
  /** which walls (SIDE bits) */
  sides?: number;
  /** wrapped round the front's corners */
  wrap?: boolean;
  /** on every upper storey, the first only, or the top only */
  floors?: 'all' | 'first' | 'top';
  layout?: keyof typeof LAYOUT;
  /** balconies a wall when per bay (1 to 3) */
  count?: number;
  shape?: keyof typeof SHAPE;
  /** m out from the wall */
  depth?: number;
  rail?: keyof typeof RAIL;
  /** m above the slab */
  railH?: number;
  edge?: keyof typeof EDGE;
  support?: keyof typeof SUPPORT;
  planter?: boolean;
  rounded?: boolean;
  /** '#rrggbb' */
  slab?: string;
  railColour?: string;
  accent?: string;
  /** 0 new .. 1 old */
  age?: number;
}

/** sRGB hex as the packed float the kernel and shader read (r << 16 | g << 8 | b) */
export function packHex(hex: string): number { return (parseInt(hex.replace('#', ''), 16) || 0) & 0xffffff; }
/** a linear colour (0..1) packed as sRGB bytes */
function packLinear(c: readonly number[]): number {
  const s = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));
  return (s(c[0]) << 16) | (s(c[1]) << 8) | s(c[2]);
}

function pick<T>(rows: readonly (readonly [T, number])[], u: number): T {
  let t = 0;
  for (const r of rows) t += r[1];
  let acc = 0;
  for (const r of rows) { acc += r[1] / t; if (u < acc) return r[0]; }
  return rows[rows.length - 1][0];
}

// (§2: share of buildings with a balcony: C 40-60%, B detached 30%, D houses 70%, apartments 90%; A's storey houses
// with an upper verandah)
const SHARE = [0.4, 0.3, 0.5, 0.7];
const SHAPE_BY_ERA: readonly (readonly (readonly [number, number])[])[] = [
  [[SHAPE.verandah, 50], [SHAPE.projecting, 30], [SHAPE.juliet, 20]],
  [[SHAPE.projecting, 55], [SHAPE.semi, 25], [SHAPE.juliet, 20]],
  [[SHAPE.projecting, 45], [SHAPE.wrap, 30], [SHAPE.curved, 15], [SHAPE.semi, 10]],
  [[SHAPE.projecting, 35], [SHAPE.wrap, 20], [SHAPE.recessed, 25], [SHAPE.curved, 10], [SHAPE.juliet, 10]],
];
const RAIL_BY_ERA: readonly (readonly (readonly [number, number])[])[] = [
  [[RAIL.balusters, 55], [RAIL.squareBalusters, 15], [RAIL.timber, 20], [RAIL.bars, 10]],
  [[RAIL.bars, 35], [RAIL.solid, 30], [RAIL.hbars, 20], [RAIL.ornamental, 10], [RAIL.squareBalusters, 5]],
  [[RAIL.balusters, 50], [RAIL.ornamental, 15], [RAIL.solid, 10], [RAIL.glassRail, 10], [RAIL.bars, 10], [RAIL.squareBalusters, 5]],
  [[RAIL.glass, 35], [RAIL.glassRail, 20], [RAIL.hbars, 15], [RAIL.perforated, 15], [RAIL.timber, 5], [RAIL.louvres, 5], [RAIL.solid, 5]],
];
/** rails' colours (sRGB): concrete balusters, steel, timber, glass tint */
const RAIL_RENDER: readonly (readonly [string, number])[] = [['#ece9e1', 40], ['#ddd2b6', 20], ['wall', 25], ['#a8a7a2', 15]];
const RAIL_STEEL: readonly (readonly [string, number])[] = [['#1c1c1e', 50], ['#e4e2dc', 20], ['#6e7072', 15], ['#4a3427', 15]];
const RAIL_TIMBER: readonly (readonly [string, number])[] = [['#6b4128', 50], ['#8a5a34', 30], ['#3f2a1d', 20]];
const GLASS_TINT = '#a9c2bc', STAINLESS = '#c3c7cb';
const SLAB_D: readonly (readonly [string, number])[] = [['#e8e7e3', 45], ['#b9b8b3', 25], ['wall', 30]];

/** types with balconies: the houses and flats, shop-houses (flats over the shops), hotels */
const WITH: readonly number[] = [TYP.unknown, TYP.compound, TYP.bungalow, TYP.villa, TYP.block, TYP.mixed, TYP.midrise, TYP.hotel];

/** a building to plan: its outline (world x, y pairs, counter-clockwise: the roof kernel's edges), front edge (255
 *  none), party walls (bit e), storeys, the facade's ground datum, eaves, wall colour (linear) */
export interface BalconyInput {
  typ: number; ctx: number; seed: number; glass: boolean;
  ring: Float64Array; n: number; front: number; party: number;
  floors: number; g: number; yEave: number; wallC: readonly number[];
}

/**
 * The building's balconies, appended to `out` (SPEC floats each); their doors added to `o` (its era read from it).
 * Returns how many. Seeded: the same every time, in the shell's job (the doors) and the detail's (the balconies).
 */
export function planBalconies(out: number[], o: OpeningsPlan, b: BalconyInput, ed?: BalconyEdit | null): number {
  const { typ, seed, ring, n, front, party, floors } = b;
  balconyCuts.length = 0;
  if (balconyForce) ed = { ...balconyForce, ...ed };
  if (ed?.on === false) return 0;
  if (!WITH.includes(typ) || b.glass || floors < 2 || n < 3) return 0;
  const era = o.era;
  const apartments = typ === TYP.block || typ === TYP.midrise || typ === TYP.hotel;
  const share = apartments ? 0.9 : typ === TYP.mixed ? 0.45 : SHARE[era];
  if (!ed?.on && rand01(seed, 600) >= share) return 0;

  // ---- the look: one for the building
  let shape: number = ed?.shape ? SHAPE[ed.shape] : pick(SHAPE_BY_ERA[era], rand01(seed, 601));
  if (apartments && shape === SHAPE.verandah) shape = SHAPE.projecting;
  // (a true loggia needs its wall cut: until the roof kernel cuts recesses it is drawn semi-recessed, cheeks and hood)
  const cheekShape = shape === SHAPE.semi || (shape === SHAPE.recessed && !balconyCutsOn);
  let rail: number = ed?.rail ? RAIL[ed.rail] : pick(RAIL_BY_ERA[era], rand01(seed, 602));
  if (shape === SHAPE.juliet && !ed?.rail && rail !== RAIL.glass) rail = era === ERA.D ? RAIL.glass : rand01(seed, 603) < 0.6 ? RAIL.ornamental : RAIL.bars;
  const verandah = shape === SHAPE.verandah;
  const depth = ed?.depth ?? (shape === SHAPE.juliet ? 0.3 : verandah ? 2.2 + 0.8 * rand01(seed, 604) : 1.0 + 0.5 * rand01(seed, 604) + (era === ERA.D ? 0.3 : 0));
  const railH = ed?.railH ?? (rail === RAIL.glass || rail === RAIL.glassRail ? 1.05 : rail === RAIL.solid ? 1.0 : 0.95);
  const edge: number = ed?.edge ? EDGE[ed.edge] : era === ERA.B ? (rand01(seed, 605) < 0.5 ? EDGE.frame : EDGE.band) : era === ERA.C ? EDGE.band : era === ERA.A ? EDGE.band : EDGE.slim;
  const support: number = ed?.support ? SUPPORT[ed.support] : verandah ? (rand01(seed, 606) < 0.6 ? SUPPORT.roundColumns : SUPPORT.squareColumns)
    : depth > 1.5 && era === ERA.C ? (rand01(seed, 606) < 0.4 ? SUPPORT.brackets : rand01(seed, 607) < 0.3 ? SUPPORT.roundColumns : 0) : 0;
  const planter = ed?.planter ?? (era === ERA.D && rand01(seed, 608) < 0.3);
  const rounded = ed?.rounded ?? (shape === SHAPE.wrap && rand01(seed, 609) < 0.35);
  const wall = packLinear(b.wallC);
  const col = (rows: readonly (readonly [string, number])[], salt: number) => { const h = pick(rows, rand01(seed, salt)); return h === 'wall' ? wall : packHex(h); };
  const slab = ed?.slab ? packHex(ed.slab) : era === ERA.D ? col(SLAB_D, 610) : wall;
  const steel = rail === RAIL.bars || rail === RAIL.ornamental || rail === RAIL.hbars || rail === RAIL.perforated || rail === RAIL.louvres;
  const railC = ed?.railColour ? packHex(ed.railColour) : rail === RAIL.glass || rail === RAIL.glassRail ? packHex(GLASS_TINT)
    : rail === RAIL.timber ? col(RAIL_TIMBER, 611) : steel ? col(RAIL_STEEL, 611) : rail === RAIL.solid ? wall : col(RAIL_RENDER, 611);
  const accent = ed?.accent ? packHex(ed.accent) : planter ? packHex('#8d8c87') : packHex(STAINLESS);
  const age = ed?.age ?? Math.min(1, (era === ERA.A ? 0.65 : era === ERA.B ? 0.5 : era === ERA.C ? 0.3 : 0.12) + 0.3 * rand01(seed, 612));
  const pat = Math.floor(rand01(seed, 613) * 4);
  const layout: number = ed?.layout ? LAYOUT[ed.layout] : verandah || shape === SHAPE.wrap ? LAYOUT.full
    : rand01(seed, 614) < (apartments ? 0.35 : 0.25) ? LAYOUT.full : rand01(seed, 615) < 0.2 ? LAYOUT.stagger : LAYOUT.bays;

  // ---- the walls: by their facing against the front (counter-clockwise ring: turning left of the front is its left)
  const fe = front < n ? front : longest(ring, n, party);
  if (fe < 0) return 0;
  const fx = ring[2 * ((fe + 1) % n)] - ring[2 * fe], fy = ring[2 * ((fe + 1) % n) + 1] - ring[2 * fe + 1];
  const fl = Math.hypot(fx, fy) || 1;
  const sideOf = (e: number): number => {
    if (e === fe) return SIDE.front;
    const dx = ring[2 * ((e + 1) % n)] - ring[2 * e], dy = ring[2 * ((e + 1) % n) + 1] - ring[2 * e + 1], L = Math.hypot(dx, dy) || 1;
    const c = (fx * dx + fy * dy) / (fl * L), s = (fx * dy - fy * dx) / (fl * L);
    return c > 0.7 ? SIDE.front : c < -0.7 ? SIDE.back : s > 0 ? SIDE.right : SIDE.left;
  };
  const sides = ed?.sides ?? (SIDE.front | (rand01(seed, 620) < 0.2 ? SIDE.left : 0) | (rand01(seed, 621) < 0.2 ? SIDE.right : 0) | (rand01(seed, 622) < 0.15 ? SIDE.back : 0));
  const wrap = ed?.wrap ?? shape === SHAPE.wrap;

  // ---- the storeys
  const B0 = facadeBays(typ, false, fl, seed & 255, fe);
  const fh = B0.fh;
  const top = floors - 1;
  const which = ed?.floors ?? (rand01(seed, 623) < 0.3 ? 'first' : 'all');
  const storeys: number[] = [];
  for (let f = 1; f <= top; f++) {
    if (b.g + (f + 1) * fh > b.yEave + 0.4) break;                 // (the storey must have its wall above the slab)
    if (which === 'first' && f > 1) break;
    if (which === 'top' && f !== top) continue;
    storeys.push(f);
  }
  if (!storeys.length) return 0;
  const t = era === ERA.D ? 0.14 : 0.16;
  const base = (f: number) => b.g + f * fh;

  // a balcony: on wall points p0 (and corner p1, and p2 for a wrap), storey `f`; `below` the storey under it has one
  let count = 0;
  // (the wall the next balconies are on: its edge, first point and direction, for a loggia's cut)
  let cutE = 0, cutAx = 0, cutAy = 0, cutUx = 1, cutUy = 0;
  const put = (pts: number[], f: number, fl: number, below: boolean, shp: number) => {
    const y = base(f);
    // (over a carport by the side wall, the first floor's balcony is a juliet: it keeps its door, and 0.4 m out it
    // clears the carport's roof 0.5 m from the wall; a loggia goes in, not out, and is left as it is)
    if (f === 1 && shp !== SHAPE.juliet && !(shp === SHAPE.recessed && balconyCutsOn) && onCarport(pts, depth)) shp = SHAPE.juliet;
    const cols = support === SUPPORT.roundColumns || support === SUPPORT.squareColumns;
    let flags = fl;
    if (cheekShape || edge === EDGE.frame) flags |= B_CHEEKS;
    if ((cheekShape || edge === EDGE.frame || verandah) && !storeys.includes(f + 1)) flags |= verandah ? B_POSTS_UP | B_HOOD : B_HOOD;   // (the top verandah's posts hold a roof slab)
    if (rounded) flags |= B_ROUND;
    // (a loggia: the wall cut back `depth` behind it, cuts.rs; out front only a ledge and the rail at the wall's face)
    const loggia = shp === SHAPE.recessed && balconyCutsOn;
    if (loggia) {
      const u0 = (pts[0] - cutAx) * cutUx + (pts[1] - cutAy) * cutUy, u1 = (pts[2] - cutAx) * cutUx + (pts[3] - cutAy) * cutUy;
      balconyCuts.push(cutE, Math.min(u0, u1), Math.max(u0, u1), y, y + fh - t - 0.1, Math.min(2.4, Math.max(0.9, depth)));
      flags &= ~(B_CHEEKS | B_HOOD);
    }
    out.push(shp === SHAPE.recessed ? (loggia ? SHAPE.projecting : SHAPE.semi) : shp, pts.length / 2,
      pts[0], pts[1], pts[2], pts[3], pts[4] ?? 0, pts[5] ?? 0,
      y, loggia ? 0.12 : shp === SHAPE.juliet ? Math.min(depth, 0.4) : depth, shp === SHAPE.juliet ? 0.1 : t, edge, rail, railH,
      loggia || shp === SHAPE.juliet ? 0 : cols && below ? support : cols && f === 1 ? support : support === SUPPORT.brackets ? support : 0,
      cols ? (below ? fh - t : y - t - b.g) : 0,
      slab, railC, accent, planter ? 1 : 0, 0, depth, rand01(seed, 630 + count), age, fh, pat, flags, wall);
    count++;
  };

  // per wall: the bays covered, the doors, the balconies on each storey
  const storeyMask = (fs: number[]) => fs.reduce((m, f) => m | (1 << f), 0);
  const odd = storeys.filter((f) => f % 2 === 1), even = storeys.filter((f) => f % 2 === 0);
  let walls = 0;
  for (let e = 0; e < n && walls < 4; e++) {
    if (e < 16 && (party >> e) & 1) continue;
    const ax = ring[2 * e], ay = ring[2 * e + 1], bx = ring[2 * ((e + 1) % n)], by = ring[2 * ((e + 1) % n) + 1];
    const L = Math.hypot(bx - ax, by - ay);
    if (L < 2.6) continue;
    const side = sideOf(e);
    if (!(sides & side)) continue;
    const ux = (bx - ax) / L, uy = (by - ay) / L;
    const at = (s: number) => [ax + ux * s, ay + uy * s];
    cutE = e; cutAx = ax; cutAy = ay; cutUx = ux; cutUy = uy;
    const B = facadeBays(typ, false, L, seed & 255, e);
    const doorW = Math.min(Math.max(B.bw * 0.62, 1.5), 2.4);
    // ---- a corner wrap: from the front's last bays round its far corner onto the next wall
    if (wrap && side === SIDE.front && shape === SHAPE.wrap) {
      const e2 = (e + 1) % n;
      const cx = bx, cy = by, nx = ring[2 * ((e2 + 1) % n)], ny = ring[2 * ((e2 + 1) % n) + 1];
      const L2 = Math.hypot(nx - cx, ny - cy);
      const turn = ux * (ny - cy) - uy * (nx - cx);
      if (L2 > 2.6 && !((e2 < 16 && (party >> e2) & 1)) && turn > 0) {
        const b0 = Math.max(0, B.nb - 2);
        const s0 = B.margin + b0 * B.bw + 0.2;
        const r2 = Math.min(L2 - 0.5, 1.2 + 2.0 * rand01(seed, 625));
        const pts = [...at(s0), cx, cy, cx + (nx - cx) / L2 * r2, cy + (ny - cy) / L2 * r2];
        if (!addBalconyDoor(o, e, b0, B.nb - 1, storeyMask(storeys))) return count;
        storeys.forEach((f, i) => put(pts, f, B_RET_L | B_RET_R, i > 0 && storeys[i - 1] === f - 1, SHAPE.wrap));
        walls++;
        continue;
      }
    }
    const shp = shape === SHAPE.wrap ? SHAPE.projecting : shape;
    // ---- the whole wall (a verandah: end to end)
    if (layout === LAYOUT.full || shp === SHAPE.verandah) {
      const m = shp === SHAPE.verandah ? 0.1 : Math.max(0.25, B.margin - 0.35);
      const pts = [...at(m), ...at(L - m)];
      const b0 = shp === SHAPE.verandah || era === ERA.A ? 0 : Math.floor((B.nb - 1) / 2), b1 = shp === SHAPE.verandah || era === ERA.A ? B.nb - 1 : Math.ceil((B.nb - 1) / 2);
      if (!addBalconyDoor(o, e, b0, b1, storeyMask(storeys))) return count;
      storeys.forEach((f, i) => put(pts, f, B_RET_L | B_RET_R, i > 0 && storeys[i - 1] === f - 1, shp));
      walls++;
      continue;
    }
    // ---- per bay: one balcony a wall (two on a long one), its bays the middle or spread; staggered floor to floor
    const want = Math.max(1, Math.min(3, ed?.count ?? (B.nb >= 5 ? 2 : 1)));
    const span = B.bw < doorW + 0.9 ? 2 : 1;
    const groups: number[] = [];
    if (want === 1) groups.push(Math.max(0, Math.floor((B.nb - span) / 2)));
    else for (let k = 0; k < want; k++) groups.push(Math.round((k * (B.nb - span)) / (want - 1)));
    const uniq = [...new Set(groups)].filter((g0) => g0 >= 0 && g0 + span <= B.nb);
    const sets: [number, number[]][] = layout === LAYOUT.stagger && uniq.length >= 1 && B.nb >= span * 2
      ? [[uniq[0], odd], [Math.min(B.nb - span, uniq[0] + span), even]]
      : uniq.map((g0) => [g0, storeys]);
    for (const [g0, fs] of sets) {
      if (!fs.length) continue;
      const cx0 = B.margin + (g0 + span * 0.5) * B.bw;
      const half = shp === SHAPE.juliet ? doorW * 0.5 + 0.15 : Math.max(span * B.bw * 0.5 - 0.15, doorW * 0.5 + 0.35);
      const s0 = Math.max(0.15, cx0 - half), s1 = Math.min(L - 0.15, cx0 + half);
      if (!addBalconyDoor(o, e, g0, g0 + span - 1, storeyMask(fs))) return count;
      fs.forEach((f, i) => put([...at(s0), ...at(s1)], f, B_RET_L | B_RET_R, layout !== LAYOUT.stagger && i > 0 && fs[i - 1] === f - 1, shp));
    }
    walls++;
  }
  return count;
}

/** Does a first-floor balcony out from wall points `pts` (two, or three round a wrap's corner) by `depth` come down on
 *  a carport placed in this job (src/gen/carports.ts: by a side wall, 0.5 m out, its roof 2.3 to 3.55 m up)? The doors
 *  session's check (wasm/accra-gen yard.rs placed_hits); outward is to the right of the wall's direction. */
const hitRing = new Float32Array(8);
function onCarport(pts: number[], depth: number): boolean {
  if (!carportsOn || !roomReady()) return false;
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const ax = pts[k], ay = pts[k + 1], bx = pts[k + 2], by = pts[k + 3], L = Math.hypot(bx - ax, by - ay);
    if (L < 0.01) continue;
    const ox = ((by - ay) / L) * depth, oy = (-(bx - ax) / L) * depth;
    hitRing[0] = ax; hitRing[1] = ay; hitRing[2] = bx; hitRing[3] = by; hitRing[4] = bx + ox; hitRing[5] = by + oy; hitRing[6] = ax + ox; hitRing[7] = ay + oy;
    if (yard().placed_hits(hitRing)) return true;
  }
  return false;
}

/** the longest wall that is not a party wall */
function longest(ring: Float64Array, n: number, party: number): number {
  let best = -1, bestL = 0;
  for (let e = 0; e < n; e++) {
    if (e < 16 && (party >> e) & 1) continue;
    const L = Math.hypot(ring[2 * ((e + 1) % n)] - ring[2 * e], ring[2 * ((e + 1) % n) + 1] - ring[2 * e + 1]);
    if (L > bestL) { bestL = L; best = e; }
  }
  return best;
}

/** the parts as the renderer takes them: the Rust layout's lists (REC floats a part) and index (IDX floats a balcony) */
export interface BalconyParts { lists: Float32Array[]; index: Float32Array; count: number; genMs: number }

const doorSpecs: number[] = [];
const doorIn: BalconyInput = { typ: 0, ctx: 0, seed: 0, glass: false, ring: new Float64Array(0), n: 0, front: 255, party: 0, floors: 1, g: 0, yEave: 0, wallC: [1, 1, 1] };
/** the doors behind a building's balconies only, for its openings' record (the shell's job: src/gen/buildingsM5.ts
 *  planRecord); the same plan as the detail job's, the parts thrown away */
export function balconyDoorsFor(o: OpeningsPlan, bp: { typ: number; ctx: number; seed: number; g: number; yEave: number; wallC: readonly number[] }, glass: boolean,
  ring: Float64Array, n: number, front: number, party: number, floors: number, ed?: BalconyEdit | null): void {
  doorIn.typ = bp.typ; doorIn.ctx = bp.ctx; doorIn.seed = bp.seed; doorIn.glass = glass; doorIn.ring = ring; doorIn.n = n;
  doorIn.front = front; doorIn.party = party; doorIn.floors = floors; doorIn.g = bp.g; doorIn.yEave = bp.yEave; doorIn.wallC = bp.wallC;
  doorSpecs.length = 0;
  planBalconies(doorSpecs, o, doorIn, ed);
}
