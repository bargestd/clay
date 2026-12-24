// Carports (Kobina, 12 Dec 2026: "balconies, doors, windows, porches, garage etc. each of these should be
// customisable"). Remade the same day after his look at the first ones ("car ports in ghana don't even look like
// that ... google for photos of carports and make them like that"): the four kinds the Accra carport firms put up, from
// their photos (docs/screens/looks/carports/refs, git-ignored; the shares below are estimates from how often each
// shows in them):
//
//   cantilever  the "modern carport": dark box-section posts down one side (a double one: down the middle, a wing
//               either way), a curved rafter swept out from each with a strut under it, long-span sheet arched over
//   arched      four dark posts and side rails under an arched roof of bronze, smoked or tinted polycarbonate on
//               arched rafters, the arch across the drive and hanging past the posts
//   flat        the "2-in-1": a flat dark frame of smoked panels cantilevered from posts at the back, held by rods from
//               the posts' tops
//   tensile     the cheaper shade: white tube posts down one side (both sides, double), arms and tie rods, a blue
//               (teal, green, white) fabric pulled into a pillow over them
//
// Where (Kobina, 12 Dec 2026, on the first ones, just inside the gate: "nobody puts a carport right after their
// entrance ... how will they enter their house if a car is parked there", then "carport are usually by the right or
// left wall of a house. orthogonal to the entrance"): along one of the house's side walls (at right angles to the wall
// its door is in), half a metre out from it, its open end to the front, from about the front corner backwards, with a
// car's run of free ground before it; clear of the door, the walls, other houses, the yard tanks and the trees' crowns;
// only at a house with a vehicle gate (the walls tile's gates 2.4 m wide and more), the side nearer the gate first;
// single (3.2 m) or double (5.8 m) as the room allows, 4.6 to 5.6 m deep. A model with its posts down one side has them
// away from the house. The search is the Rust's (wasm/accra-gen yard.rs, through src/gen/porchRoom.ts); what it is,
// here. Planned once a house in the building detail job (src/gen/buildingDetail.ts) and drawn by
// src/render/carports.ts: one record (BPROP.carport) a carport.
import { rand01 } from '../core/hash';
import { TYP } from './typology';
import { roomReady, yard } from './porchRoom';

export const CARPORT = { cantilever: 0, arched: 1, flat: 2, tensile: 3 } as const;
export const CARPORT_KEYS = Object.keys(CARPORT) as (keyof typeof CARPORT)[];
/** widths (m): single, double */
export const CARPORT_W = [3.2, 5.8] as const;
/** depth steps: DEPTH0 + step * DEPTH_STEP m (3 bits) */
export const DEPTH0 = 4.6, DEPTH_STEP = 0.15;
/** the depth the models are built to (m); a record's depth stretches them */
export const MODEL_D = 5.5;

/** carports are drawn (Quality.carports > 0, set by the generation worker at init) */
export let carportsOn = false;
/** (?carport=kind:arched,size:double,...: every house's carport so, for the look checks) */
let carportForce: CarportEdit | null = null;
export function setCarports(on: boolean, force?: CarportEdit | null): void { carportsOn = on; carportForce = force ?? null; }

/** the editor's settings (BuildingEdit.carport; none of a field: the generator's) */
export interface CarportEdit {
  on?: boolean;
  kind?: keyof typeof CARPORT;
  size?: 'single' | 'double';
  /** m from the gate inwards */
  depth?: number;
  /** '#rrggbb': the roof's (sheet, polycarbonate or fabric) */
  colour?: string;
  /** 0 new .. 1 old */
  age?: number;
}

/** houses with a carport (about a third of C and D houses; estimates) */
const SHARE: Partial<Record<number, number>> = { [TYP.unknown]: 0.3, [TYP.bungalow]: 0.3, [TYP.villa]: 0.45, [TYP.compound]: 0.25 };
/** each kind's roofs (sRGB) and their shares: the photos' */
const ROOF_C: readonly (readonly number[])[] = [
  // (cantilever: plain aluminium, champagne, brown, charcoal, maroon long-span)
  [0xb4b3ad, 0xa39a88, 0x5e4433, 0x46494c, 0x6e2a22],
  // (arched: bronze, amber, smoked, blue polycarbonate)
  [0x7c5a34, 0xa8763a, 0x50555a, 0x3f78b0],
  // (flat: smoked, bronze, grey)
  [0x34383c, 0x5f462e, 0x6a6e72],
  // (tensile: blue, teal, green, white fabric)
  [0x1f5cc0, 0x14807a, 0x2f7d3a, 0xdedbd0],
];
const ROOF_W: readonly (readonly number[])[] = [[0.35, 0.2, 0.2, 0.15, 0.1], [0.45, 0.15, 0.2, 0.2], [0.5, 0.3, 0.2], [0.55, 0.2, 0.1, 0.15]];

function pickW(w: readonly number[], u: number): number {
  let t = 0;
  for (const v of w) t += v;
  let acc = 0;
  for (let i = 0; i < w.length; i++) { acc += w[i] / t; if (u < acc) return i; }
  return w.length - 1;
}
/** sRGB 0xrrggbb to the record's 5-5-5 */
function c555(c: number): number { return (((c >> 19) & 31) << 10) | (((c >> 11) & 31) << 5) | ((c >> 3) & 31); }
/** the record's 5-5-5 to sRGB 0xrrggbb */
export function c888(v: number): number {
  const r = (v >> 10) & 31, g = (v >> 5) & 31, b = v & 31;
  return ((r * 255 / 31) << 16) | ((g * 255 / 31) << 8) | (b * 255 / 31);
}
/** a record's variant: kind (bits 0, 1), double (2), colour 5-5-5 (3 to 17), depth step (18 to 20), age (21 to 23) */
export function carportVariant(kind: number, double: boolean, colour: number, depthStep: number, age: number): number {
  return kind | (double ? 4 : 0) | (c555(colour) << 3) | (Math.max(0, Math.min(7, depthStep)) << 18) | (Math.max(0, Math.min(7, Math.round(age * 7))) << 21);
}
export function unpackCarport(v: number): { kind: number; double: boolean; colour: number; depth: number; age: number } {
  return { kind: v & 3, double: (v & 4) !== 0, colour: c888((v >> 3) & 0x7fff), depth: DEPTH0 + ((v >> 18) & 7) * DEPTH_STEP, age: ((v >> 21) & 7) / 7 };
}

export interface CarportOut { push(...v: number[]): void }
interface Ground { heightAt(x: number, y: number): number }

const W_DOUBLE = new Float32Array([CARPORT_W[1], CARPORT_W[0]]), W_SINGLE = new Float32Array([CARPORT_W[0]]);

/**
 * A house's carport, if it has one: pushed as (type, x, y, ground, heading, variant), its point the middle of its front
 * (its open end), its heading along that (radians from east, its depth to the right). Where it stands is the Rust's
 * (wasm/accra-gen yard.rs: along a side wall of the house, its open end to the front, clear of the door); what it is,
 * here. `tank` the house's yard tanks' spot, if any (kept clear); `door` its front door's. (`_wallC`, the house's wall
 * colour, is not used since the slab carports went.)
 */
export function planCarport(out: CarportOut, type: number, b: number, typ: number, seed: number, floors: number, _wallC: readonly number[],
  terrain: Ground, tank: [number, number] | null, edIn?: CarportEdit, door?: [number, number] | null): void {
  if (!carportsOn || !roomReady()) return;
  const ed = { ...carportForce, ...edIn };
  if (ed.on === false) return;
  const share = SHARE[typ];
  if (share === undefined && ed.on !== true) return;
  // (houses, not blocks of flats: a block of three floors and up parks in its yard, and its first floor's balconies
  // come down to a carport's roof; look check r9, an arched carport under a block's balconies)
  if (floors > 2 && ed.on !== true) return;
  if (ed.on !== true && !carportForce && rand01(seed, 401) >= (share ?? 0)) return;
  const r = rand01(seed, 402);
  // (storey houses and villas lean to the steel ones, bungalows to the fabric)
  const kind = ed.kind !== undefined && ed.kind in CARPORT ? CARPORT[ed.kind]
    : floors >= 2 || typ === TYP.villa ? (r < 0.4 ? CARPORT.cantilever : r < 0.65 ? CARPORT.arched : r < 0.85 ? CARPORT.flat : CARPORT.tensile)
    : (r < 0.25 ? CARPORT.cantilever : r < 0.55 ? CARPORT.arched : r < 0.65 ? CARPORT.flat : CARPORT.tensile);
  // (double when the editor says, or by chance; a double that does not fit is tried single)
  const widths = ed.size === 'double' ? W_DOUBLE : ed.size === 'single' ? W_SINGLE : rand01(seed, 403) < 0.45 ? W_DOUBLE : W_SINGLE;
  const y = yard();
  const fitD = y.carport(b, widths, DEPTH0, ed.depth ?? DEPTH0 + 7 * DEPTH_STEP, tank ? tank[0] : NaN, tank ? tank[1] : NaN,
    door ? door[0] : NaN, door ? door[1] : NaN, kind === CARPORT.cantilever || kind === CARPORT.tensile);
  if (fitD < DEPTH0) return;
  const fx = y.fit_x(), fy = y.fit_y(), w = y.fit_w(), head = y.fit_head(), dbl = w > 4;
  const tx = Math.cos(head), ty = Math.sin(head), nx = ty, ny = -tx;
  const step = Math.max(0, Math.min(7, Math.floor((fitD - DEPTH0) / DEPTH_STEP + 1e-3)));
  const d = DEPTH0 + step * DEPTH_STEP;
  // (it stands on the highest of its corners: its posts run into the ground on the low side)
  let z = -Infinity;
  for (const [a, c] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) z = Math.max(z, terrain.heightAt(fx + tx * a * w + nx * c * d, fy + ty * a * w + ny * c * d));
  const colour = ed.colour ? parseInt(ed.colour.slice(1), 16) : ROOF_C[kind][pickW(ROOF_W[kind], rand01(seed, 404))];
  const age = ed.age ?? rand01(seed, 405) * 0.9;
  out.push(type, fx, fy, z, head, carportVariant(kind, dbl, colour, step, age));
}
