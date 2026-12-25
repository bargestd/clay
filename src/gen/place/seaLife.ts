// What lives under the water, in the place worker: the editor's Sea life areas (src/editor/modules/seaLife.tsx), each
// laid out once a change from its numbers and seed and kept, and the ambient layer everywhere else under the water
// (seaAmbient.ts: derived per cell round the camera, nothing kept but a bounded cache). Then, as the camera moves (an
// ask when it has moved or turned, from src/render/seaLife), which plants and rock formations are drawn at which level
// of detail and which groups of fish: those within the draw range AND in the camera's view (its four sides a little
// further out, so a turn between two asks shows nothing missing), nearest first, the plants by their level's share of
// the cap (thinned evenly, never cut at a distance), the fish's groups whole up to the fish cap, each fish at its level. The page gets those
// rows in one block (eight numbers a plant, sixteen a fish) and nothing else: a row it has already is not sent again.
//
// The laying out, the choice and the block are Rust (wasm/accra-sea/src/life.rs); this file is the hand-over.
import type { SeaKindRec, SeaLifeRec } from '../../data/worldEdits';
import type { TerrainSampler } from '../terrainSampler';
import type { WaterAt } from '../../render/assetGeo';
import { FISH, FISH_INST, PLANTS, plantRoom, SEA_INST } from '../../render/seaLife/species';
import { seaLifeEnv, seaLifeKernel, seaLifeMemory, seaLifeTold } from './seaAmbient';
import { setSeaKinds } from './seaKinds';

/** an area laid out: what it was laid out from, where the kernel keeps it, how many fish it has */
interface Area { key: string; slot: number; fish: number }
const areas = new Map<string, Area>();
const spare: number[] = [];
let slots = 0;

/** each kind's numbers as the editor's Sea rows have them (seaKinds.ts): what was made with the old ones is forgotten, and
 *  the areas are laid out again when they are next set (`seaLifeSet`, which the page asks for next) */
let kindsRev = 0;
export function seaLifeKinds(plants: Record<number, SeaKindRec>, fish: Record<number, SeaKindRec>): void {
  setSeaKinds(plants, fish);
  kindsRev++;
  seaLifeTold();
}

/** the areas now (a changed one laid out again; those gone forgotten); what the page needs back: each area's box and
 *  counts */
export function seaLifeSet(recs: SeaLifeRec[], t: TerrainSampler, waterAt: WaterAt, fishCap: number) {
  const k = seaLifeKernel(), env = seaLifeEnv(t, waterAt), ids = new Set(recs.map((r) => r.id));
  for (const [id, a] of [...areas]) if (!ids.has(id)) { areas.delete(id); k.drop_area(a.slot); spare.push(a.slot); }
  let left = fishCap;
  for (const r of recs) {
    const key = JSON.stringify(r) + `|${left}|${kindsRev}`;
    let a = areas.get(r.id);
    if (!a || a.key !== key) {
      const slot = a?.slot ?? spare.pop() ?? slots++;
      const fish = k.area(env, slot, Float64Array.from(r.ring.flat()), Float64Array.from([Number(r.seed) >>> 0, r.density, r.shoalSize, Number(r.chases ?? 0),
        ...PLANTS.map((_, q) => Math.max(0, Number(r.mix?.[q] ?? 0))), ...FISH.map((_, q) => Number(r.shoals?.[q] ?? 0))]), Math.max(0, left));
      areas.set(r.id, (a = { key, slot, fish }));
    }
    left -= a.fish;
  }
  k.areas(Uint32Array.from([...areas.values()], (a) => a.slot), Float64Array.from(recs.flatMap((r) => r.ring.flat())), Uint32Array.from(recs, (r) => r.ring.length));
  return { areas: [...areas].map(([id, a]) => { const [x0, z0, x1, z1, top, plants, fish, water] = k.about(a.slot); return { id, box: [x0, z0, x1, z1, top], plants, fish, water }; }) };
}

/** what of the choice is by the newer rules (life.rs SIZES, PLANES, SPLIT): a plant's levels by its own size; the view's four sides; each fish in
 *  the rows of the levels it may be drawn at (else all in the first) */
export const RULES = { sizes: 1, planes: 2, split: 4 };

export interface SelectReq {
  cam: number[]; fwd: number[]; vel: number[];
  /** the view's cone: the cosine and sine of its half angle (wider than the frustum's half diagonal) */
  cone: [number, number];
  /** the way up in the view, and its sides: the sine and cosine of half its width and of half its height, each with the margin for turning */
  up?: number[]; sides?: [number, number, number, number];
  range: number; cap: number; fishCap: number;
  /** the ambient layer's density (0 none) and the chases at most */
  amb: number; chases: number;
  /** everything wanted whatever (the page made its buffers again) */
  force?: boolean;
  /** the answer the page has in its buffers (its `no`): from any other, or none, all of it is sent */
  have?: number;
  /** the water the camera is in: its surface's height, and 1 inland (0 the sea) */
  water?: [number, number];
  /** the eye is over water it sees down through: the lowest bed that shows there (three.js y; -1e9: all of it) */
  floor?: number;
  /** the kinds shown (bits, PLANTS' and FISH's order; none given: all), the hunts, and the fish outside them
   *  (src/render/water/seaParts.ts) */
  plants?: number; fish?: number; hunts?: boolean; shoals?: boolean;
  /** the page's clock the fish swim by (s), and how many pixels high a thing of a metre is a metre from the eye: which of its models each fish
   *  is drawn with goes by where it is now */
  t?: number; focal?: number;
  /** for the checks: which rules (RULES), and the time for making cells (ms) */
  rules?: number; budget?: number;
}
/** an ask as the kernel reads it (life.rs select) */
const REQ = new Float64Array(35);
const NO_ROOM = new Uint32Array(0);
let room = NO_ROOM, roomFor = -1;
/** the last answer's number */
let no = 0;

/** which plants are drawn at which level of detail, and which fish, for a camera (three.js coordinates). `rows`: LIFE_HEAD numbers, how many of
 *  each kind at each level (kind * 3 + level; -1: as sent last) and of each species of fish at each of its (species * FISH_ROWS + level); then the
 *  rows, one after another, the plants' and, `fish` true (else they are the ones sent last), the fish's: at a level those that may be drawn at it
 *  before the next answer */
export function seaLifeSelect(r: SelectReq, t: TerrainSampler | null, waterAt: WaterAt | undefined) {
  const k = seaLifeKernel(), rules = r.rules ?? RULES.sizes | RULES.split | (r.sides && r.up ? RULES.planes : 0);
  REQ.set(r.cam, 0); REQ.set(r.fwd, 3); REQ.set(r.up ?? r.fwd, 6); REQ.set(r.vel, 9); REQ.set(r.cone, 12); REQ.set(r.sides ?? r.cone, 14);
  REQ[18] = r.range; REQ[19] = r.cap; REQ[20] = r.fishCap; REQ[21] = t && waterAt ? r.amb : 0; REQ[22] = r.chases; REQ[23] = r.force || r.have !== no ? 1 : 0;
  REQ[24] = r.plants ?? -1; REQ[25] = r.fish ?? -1; REQ[26] = r.hunts === false ? 0 : 1; REQ[27] = r.shoals === false ? 0 : 1;
  REQ[28] = rules; REQ[29] = r.budget ?? 6; REQ[30] = r.floor ?? NaN; REQ[31] = r.water?.[0] ?? 0;
  REQ[32] = r.t ?? 0; REQ[33] = r.focal ?? 900; REQ[34] = r.water?.[1] === 1 ? 0 : r.water?.[0] ?? 0;
  if (roomFor !== r.cap) { roomFor = r.cap; room = Uint32Array.from({ length: PLANTS.length * 3 }, (_, q) => plantRoom(r.cap, q % 3)); }
  k.select(seaLifeEnv(t, waterAt), REQ, rules & RULES.sizes ? room : NO_ROOM);
  const rows = new Float32Array(seaLifeMemory(), k.out(), k.len()).slice();
  return { rows, no: ++no, fish: k.said(9) > 0, pending: k.said(0) > 0, ms: k.said(1), drawn: k.said(2), groups: k.said(3), chases: k.said(4), cells: [k.said(5), k.said(6), k.said(7), +k.said(8).toFixed(2)] as [number, number, number, number] };
}
/** the look-dev seam: pin a group of species `sp` (or a chase of `pred` through `bait`) at (x, y north) for the pictures
 *  (tools/editor/sealifeshots.mjs); `clear` takes the pins away. Back: the group's first fish's numbers */
export function seaLifeShow(m: { clear?: boolean; sp?: number; count?: number; pred?: number; bait?: number; at?: number[] }, t: TerrainSampler, waterAt: WaterAt): Float32Array | null {
  const k = seaLifeKernel(), at = m.at ?? [0, 0];
  if (m.clear) { k.unpin(); return null; }
  const a = k.show(seaLifeEnv(t, waterAt), m.sp ?? 0, m.count ?? 1, m.pred ?? -1, m.bait ?? 0, at[0], at[1]);
  return a.length ? a : null;
}

export interface NearReq { cam: number[]; plants: number; fish: number; hunts: boolean; shoals: boolean; amb: number; chases: number; fishCap: number }
/** the nearest one found: a plant or rock (its kind, its numbers as the page draws one, in the near level) or a fish (its
 *  kind, its FISH_INST numbers), where its group or itself is (three.js), how big that is (m), and the water over it */
export interface NearAns { plant: number; fish: number; inst: Float32Array; at: [number, number, number]; size: number; level: number; bed: number }

/** the nearest of the kinds asked for to the camera (the editor's Inspect): among the areas' and the cells round it; else round
 *  the nearest places where the first of them can live; else one made there */
export function seaLifeNearest(r: NearReq, t: TerrainSampler, waterAt: WaterAt): NearAns | null {
  const a = seaLifeKernel().nearest(seaLifeEnv(t, waterAt), r.cam[0], r.cam[2], r.plants, r.fish, r.hunts, r.shoals, r.amb, r.chases, r.fishCap);
  if (!a.length) return null;
  const [plant, fish, x, y, z, size, level, bed] = a, n = plant >= 0 ? SEA_INST : FISH_INST;
  return { plant, fish, inst: Float32Array.from(a.subarray(8, 8 + n)), at: [x, y, z], size, level, bed };
}
