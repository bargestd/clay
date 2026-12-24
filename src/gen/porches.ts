// Porches (Kobina, 12 Dec 2026: "balconies, doors, windows, porches, garage etc. each of these should be
// customisable"). Kinds, sizes and colours from docs/research/houses/parts-research.md §5 (most of it [I]: inferred,
// and the shares below are estimates):
//
//   slab       era B's entrance porch: a flat slab on 2 to 4 slim square columns, 2.4 to 3 m deep, 3 to 5 m wide, often a
//              breeze-block screen at one side
//   columns    era C's columned porch: 2 to 4 round (Tuscan) or square columns, a storey high, 2.4 to 3.6 m deep; under
//              the first floor's balcony when there is one over the door (the balcony is then its roof), steps up
//   giant      the same with the columns to the eaves ("giant order")
//   verandah   era A's: a deep (2.4 to 3.6 m) verandah the length of the front on square piers, a low wall between them
//   canopy     era D's: a thin flat canopy (1.2 to 2 m) on two slim steel posts, or none when shallow
//
// Planned once a building, in the generation worker's building detail job, beside its balconies
// (src/gen/balconyChunk.ts), from its openings' plan (the era, the door's wall and bay: src/gen/openings.ts) and seed,
// with the editor's settings over them (BuildingEdit.porch). Each porch is one plan of the balconies' SPEC floats with
// shape 7, laid out as parts by wasm/accra-gen balcony/porch.rs and drawn by the balconies' renderer
// (src/render/balconies.ts): the same six instanced meshes, no draw call of its own.
import { rand01 } from '../core/hash';
import { ERA, facadeBays, type OpeningsPlan } from './openings';
import { TYP } from './typology';
import { RAIL, SHAPE, SPEC, packHex, type BalconyInput } from './balconies';
import { porchRoom } from './porchRoom';

/** the shape a porch's plan carries (wasm/accra-gen balcony.rs S_PORCH) */
export const S_PORCH = 7;
export const PORCH = { slab: 0, columns: 1, giant: 2, verandah: 3, canopy: 4 } as const;
export const PORCH_KEYS = Object.keys(PORCH) as (keyof typeof PORCH)[];
/** what holds it up: round (Tuscan) columns, square ones, slim steel posts, plain round ones */
export const POST = { tuscan: 0, square: 1, steel: 2, round: 3 } as const;
export const POST_KEYS = Object.keys(POST) as (keyof typeof POST)[];
/** flags (porch.rs P_*) */
const P_SCREEN_L = 1, P_SCREEN_R = 2, P_UNDER = 4, P_NO_POSTS = 8, P_ROOF_RAIL = 16, P_STEPS_WIDE = 32;

/** porches are drawn (Quality.porches > 0, set by the generation worker at init) */
export let porchesOn = false;
/** (?porch=kind:giant,posts:square,...: every house's porch so, for the look checks: tools/looks/porches.mjs) */
let porchForce: PorchEdit | null = null;
export function setPorches(on: boolean, force?: PorchEdit | null): void { porchesOn = on; porchForce = force ?? null; }

/** the editor's settings (BuildingEdit.porch; none of a field: the generator's) */
export interface PorchEdit {
  on?: boolean;
  kind?: keyof typeof PORCH;
  /** m along the wall (centred on the door) */
  width?: number;
  /** m out from the wall */
  depth?: number;
  posts?: keyof typeof POST;
  /** columns across the front */
  count?: number;
  /** the rail between them ('none' or the balconies' rail kinds) */
  rail?: keyof typeof RAIL | 'none';
  /** a breeze-block screen at a side */
  screen?: 'none' | 'left' | 'right' | 'both';
  /** a rail round its roof (a balcony on it) */
  roofRail?: boolean;
  /** steps across its whole front, not only at the door */
  wideSteps?: boolean;
  /** '#rrggbb' */
  colour?: string;
  postColour?: string;
  floorColour?: string;
  railColour?: string;
  /** 0 new .. 1 old */
  age?: number;
}

function pick<T>(rows: readonly (readonly [T, number])[], u: number): T {
  let t = 0;
  for (const r of rows) t += r[1];
  let acc = 0;
  for (const r of rows) { acc += r[1] / t; if (u < acc) return r[0]; }
  return rows[rows.length - 1][0];
}
function packLinear(c: readonly number[]): number {
  const s = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));
  return (s(c[0]) << 16) | (s(c[1]) << 8) | s(c[2]);
}

/** houses with porches (estimates: §5 gives none); the kinds by era */
const HOUSES: readonly number[] = [TYP.unknown, TYP.bungalow, TYP.villa, TYP.compound];
const SHARE = [0.75, 0.45, 0.6, 0.5];
const KIND_BY_ERA: readonly (readonly (readonly [number, number])[])[] = [
  [[PORCH.verandah, 70], [PORCH.slab, 30]],
  [[PORCH.slab, 75], [PORCH.canopy, 25]],
  [[PORCH.columns, 60], [PORCH.giant, 25], [PORCH.slab, 15]],
  [[PORCH.canopy, 60], [PORCH.slab, 25], [PORCH.giant, 15]],
];
/** columns white or cream, or the wall's (§5 "Colours and ageing"); floors terrazzo, red or grey tiles, cement */
const POST_C: readonly (readonly [string, number])[] = [['#f1efe8', 45], ['#e6dcc0', 25], ['wall', 30]];
const FLOOR_C: readonly (readonly [string, number])[] = [['#b9b4a8', 30], ['#8e4a3a', 25], ['#7d7f80', 20], ['#cfc6b4', 25]];
const STEEL_C: readonly (readonly [string, number])[] = [['#1c1c1e', 55], ['#6e7072', 25], ['#e4e2dc', 20]];

/** the porch a building's door has, or -1: the kind alone (the building detail job asks it to leave out the canopy
 *  it would hang over the door) */
export function porchKind(o: OpeningsPlan, typ: number, seed: number, floors: number, ed?: PorchEdit | null): number {
  if (porchForce) ed = { ...porchForce, ...ed };
  if (!porchesOn || ed?.on === false) return -1;
  if (!o.door.kind || o.door.edge < 0 || !HOUSES.includes(typ)) return -1;
  if (!ed?.on && rand01(seed, 700) >= SHARE[o.era]) return -1;
  let k: number = ed?.kind ? PORCH[ed.kind] : pick(KIND_BY_ERA[o.era], rand01(seed, 701));
  if (k === PORCH.giant && floors < 2 && !ed?.kind) k = PORCH.columns;
  return k;
}

/**
 * The building's porch at its front door, appended to `out` (SPEC floats); `heightAt` the ground. `bal0` where the
 * building's balconies' plans start in `out` (planBalconies ran just before): a balcony over the door on the first
 * floor is the porch's roof. Returns 1 or 0.
 */
export function planPorch(out: number[], bal0: number, o: OpeningsPlan, b: BalconyInput, heightAt: (x: number, y: number) => number, ed: PorchEdit | null | undefined, self: number): number {
  const { typ, seed, ring, n, floors } = b;
  if (porchForce) ed = { ...porchForce, ...ed };
  const kind = porchKind(o, typ, seed, floors, ed);
  if (kind < 0 || b.glass || n < 3) return 0;
  const e = o.door.edge, k2 = (e + 1) % n;
  const ax = ring[2 * e], ay = ring[2 * e + 1], L = Math.hypot(ring[2 * k2] - ax, ring[2 * k2 + 1] - ay);
  if (L < 2.4) return 0;
  const ux = (ring[2 * k2] - ax) / L, uy = (ring[2 * k2 + 1] - ay) / L, nx = uy, ny = -ux;   // (counter-clockwise: out is right)
  const B = facadeBays(typ, false, L, seed & 255, e);
  const du = B.margin + (o.door.bay + 0.5) * B.bw;

  // ---- its size: centred on the door, inside the wall
  const era = o.era;
  const verandah = kind === PORCH.verandah, canopy = kind === PORCH.canopy;
  let w = ed?.width ?? (verandah ? L - 0.3 : canopy ? 2.4 + 1.6 * rand01(seed, 702) : 3.2 + 2.2 * rand01(seed, 702));
  w = Math.min(Math.max(w, 1.6), L - 0.1);
  // ---- the room in front (compound walls, other buildings: src/gen/porchRoom.ts), a path past its steps kept; a
  // porch that does not fit its width is made narrower about the door (a verandah's ends meet the compound walls)
  const margin = canopy ? 0.3 : 0.6, need = (canopy ? 0.9 : 1.3) + 0.3;
  let u0 = 0, u1 = 0, room = 0;
  for (const f of [1, 0.75, 0.55, 0.4]) {
    const ww = Math.max(Math.min(w * f, w), Math.min(w, canopy ? 1.8 : 2.4));
    u0 = Math.min(Math.max(du - ww / 2, 0.05), L - 0.05 - ww); u1 = u0 + ww;
    room = porchRoom(ax, ay, ux, uy, u0 - 0.1, u1 + 0.1, 9, self) - margin;
    if (room >= need) { w = ww; break; }
  }
  if (room < need) return 0;
  let depth = Math.max(0.8, ed?.depth ?? (verandah ? 2.4 + 1.2 * rand01(seed, 703) : canopy ? 1.2 + 0.8 * rand01(seed, 703) : 2.4 + 1.0 * rand01(seed, 703)));
  const p0x = ax + ux * u0, p0y = ay + uy * u0, p1x = ax + ux * u1, p1y = ay + uy * u1;
  const cx = (p0x + p1x) / 2, cy = (p0y + p1y) / 2;

  // ---- levels: the floor at the door's (the building's datum), above the ground along its wall, steps down to the
  // ground in front
  const floor = Math.min(b.g + 0.35, Math.max(b.g, heightAt(p0x + nx * 0.5, p0y + ny * 0.5), heightAt(p1x + nx * 0.5, p1y + ny * 0.5), heightAt(cx + nx * 0.5, cy + ny * 0.5))) + 0.04;
  const rise = 0.16;
  const stepsAt = (dd: number) => Math.min(6, Math.max(0, Math.round((floor - heightAt(cx + nx * (dd + 0.4), cy + ny * (dd + 0.4))) / rise)));
  let steps = stepsAt(depth);
  if (depth + steps * 0.3 > room) { depth = room - steps * 0.3; steps = stepsAt(depth); depth = Math.min(depth, room - steps * 0.3); }
  if (depth < (canopy ? 0.9 : 1.3)) return 0;
  const front = heightAt(cx + nx * (depth + 0.4), cy + ny * (depth + 0.4));
  const fh = B.fh;
  const giant = kind === PORCH.giant;
  // (under the main roof's eaves, its overhang over a single storey's porch)
  let roof = Math.min(b.yEave - 0.05, canopy ? b.g + 2.75 + 0.2 * rand01(seed, 704) : giant ? b.yEave : b.g + fh);
  const t = canopy ? 0.12 : 0.18;

  // ---- a balcony over the door on the first floor: it is the roof (its slab's foot the columns' top)
  let flags = 0, d = depth;
  for (let s = bal0; s + SPEC <= out.length; s += SPEC) {
    if (out[s] === S_PORCH) continue;
    const by = out[s + 8], bd = out[s + 9], bt = out[s + 10];
    if (Math.abs(by - (b.g + fh)) > 0.3 || out[s] === SHAPE.juliet) continue;
    // (its first run along the door's wall, over the porch's span)
    const qx = out[s + 2], qy = out[s + 3], rx = out[s + 4], ry = out[s + 5];
    const off = Math.abs((qx - ax) * nx + (qy - ay) * ny) + Math.abs((rx - ax) * nx + (ry - ay) * ny);
    if (off > 0.2) continue;
    const v0 = (qx - ax) * ux + (qy - ay) * uy, v1 = (rx - ax) * ux + (ry - ay) * uy;
    if (Math.min(v0, v1) > u1 - 0.3 || Math.max(v0, v1) < u0 + 0.3) continue;
    if (giant) { d = Math.max(d, Math.min(bd + 0.45, room - steps * 0.3)); break; }   // (the giant columns stand in front of it)
    if (canopy) { roof = Math.min(roof, by - bt - 0.25); break; }
    flags |= P_UNDER; d = Math.min(d, bd); roof = by - bt;
    if (out[s + 14] === 2 || out[s + 14] === 3) flags |= P_NO_POSTS;   // (it brings its own columns down)
    break;
  }
  if (roof - floor < 2.3) return 0;

  // ---- the look
  const wall = packLinear(b.wallC);
  const col = (rows: readonly (readonly [string, number])[], salt: number) => { const h = pick(rows, rand01(seed, salt)); return h === 'wall' ? wall : packHex(h); };
  const posts: number = ed?.posts ? POST[ed.posts] : canopy ? POST.steel : verandah || kind === PORCH.slab ? POST.square
    : rand01(seed, 705) < 0.65 ? POST.tuscan : POST.square;
  const count = Math.max(canopy ? 0 : 2, Math.min(8, ed?.count ?? (canopy ? (depth > 1.5 ? 2 : 0) : verandah ? Math.max(2, Math.round(w / 2.6) + 1) : w > 4.4 && rand01(seed, 706) < 0.5 ? 4 : 2)));
  if (!count) flags |= P_NO_POSTS;
  const railKey = ed?.rail;
  const rail: number = railKey === 'none' ? 11 : railKey ? RAIL[railKey]
    : verandah ? (rand01(seed, 707) < 0.6 ? RAIL.solid : RAIL.balusters) : kind === PORCH.columns && rand01(seed, 707) < 0.35 ? RAIL.balusters : 11;
  const screen = ed?.screen ?? (kind === PORCH.slab && rand01(seed, 708) < 0.4 ? (rand01(seed, 709) < 0.5 ? 'left' : 'right') : 'none');
  if (screen === 'left' || screen === 'both') flags |= P_SCREEN_L;
  if (screen === 'right' || screen === 'both') flags |= P_SCREEN_R;
  if (ed?.roofRail ?? (!(flags & P_UNDER) && !giant && !canopy && floors >= 2 && rand01(seed, 710) < 0.5)) flags |= P_ROOF_RAIL;
  if (ed?.wideSteps ?? (kind === PORCH.columns || kind === PORCH.giant)) flags |= P_STEPS_WIDE;
  const slab = ed?.colour ? packHex(ed.colour) : era === ERA.D ? packHex('#e8e7e3') : wall;
  const postC = ed?.postColour ? packHex(ed.postColour) : posts === POST.steel ? col(STEEL_C, 711) : col(POST_C, 711);
  const floorC = ed?.floorColour ? packHex(ed.floorColour) : col(FLOOR_C, 712);
  const railC = ed?.railColour ? packHex(ed.railColour) : rail === RAIL.solid ? wall : postC;
  const age = ed?.age ?? Math.min(1, (era === ERA.A ? 0.6 : era === ERA.B ? 0.5 : era === ERA.C ? 0.3 : 0.12) + 0.3 * rand01(seed, 713));
  const pat = Math.floor(rand01(seed, 714) * 4);
  out.push(S_PORCH, kind, p0x, p0y, p1x, p1y, roof, posts,
    floor, d, t, count, rail, rail === RAIL.solid ? 0.9 : 0.95,
    steps, steps ? (floor - front) / steps : rise, slab, railC, postC, floorC,
    front, canopy ? 0.12 : 0.3, rand01(seed, 715), age, giant ? 0.42 : verandah ? 0.34 : 0.3, pat, flags, wall);
  return 1;
}
