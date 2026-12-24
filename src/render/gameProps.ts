// The game's own instanced props in the editor's asset library (Kobina, 15 Dec 2026: "I also want to be able to place
// these as assets from the assets browser. I hope we have that for the ACs as well"): the waste bins (the ZoomRat
// wheelie, the oil-drum bin, the skip, a heap of refuse bags) and the air conditioners' outdoor units (the split unit,
// the same on its wall brackets, the commercial condenser). A card places one as any asset is placed (world.json
// `assets`, src/editor/modules/placedAssets.tsx), but it is not built as a model of its own: its placement becomes a
// record for the renderer that already draws the city's own (src/render/wasteBins.ts, src/render/acUnits.ts), so it is
// the same mesh, levels, material and ageing, one more instance and no draw of its own. A bin takes the colour picked in
// its Properties (Paint); one with none takes its model's first paint, ZoomRat green.
//
// Each has a box in its own frame for the editor's pick and selection box (the model's front is -Z, its foot at y 0).
// With the renderer off on the preset (Quality.wasteBins, Quality.acUnits 0: Low and Medium) a placed one is not drawn.
import * as THREE from 'three';
import { assetStore, type AssetDef } from '../editor/vendor/sculptor/modules/assets/assetRegistry';
import type { AssetPlace, StandEdit } from '../data/worldEdits';
import type { TerrainSampler } from '../gen/terrainSampler';
import { hash32 } from '../core/hash';
import TRADE from './tradeKinds.json';

/** a box in the model's frame: its middle (x across, y up, z ahead: the front is -z) and size */
type Box = [number, number, number, number, number, number];
interface GameProp {
  id: string; name: string; icon: string; tags: string;
  /** which renderer draws it */
  to: 'bins' | 'ac' | 'ads' | 'masts' | 'trade';
  /** its Props record: type and variant */
  type: number; variant: number;
  /** a colour of its own can be picked */
  paint: boolean;
  box: Box;
}

const GAME_PROPS: GameProp[] = [];
// the telecom masts (Kobina, 19 Dec 2026: src/render/masts.ts): `variant` the kind (tools/masts/mastmesh MASTS, in its
// order): id, name, height, radius (m), guy wires, compound (a rooftop one has none)
const MAST_KINDS: [string, string, number, number, boolean, boolean][] = [
  ['tower53', 'Lattice tower, splayed legs (53 m)', 53.1, 5, false, true], ['lattice43', 'Lattice tower (43 m)', 42.8, 4.3, false, true],
  ['lattice34', 'Lattice tower, railed foot (34 m)', 34.2, 3.3, true, true], ['lattice33', 'Lattice mast, guyed (33 m)', 32.9, 3.3, true, true],
  ['ladder28', 'Ladder mast, guyed (28 m)', 28.4, 2.5, true, true], ['monopole20', 'Monopole with a platform (27 m)', 27.5, 3, false, true],
  ['monopole27', 'Monopole, three sectors (27 m)', 26.9, 4.2, true, true], ['bands20', 'Lattice mast, red and white (20 m)', 19.7, 1.9, true, true],
  ['lattice19', 'Lattice mast, red panels (20 m)', 19.6, 3.2, true, true], ['guyed21', 'Guyed pole (21 m)', 21.5, 1.1, true, true],
  ['lattice20', 'Lattice mast, slim (20 m)', 20, 1.4, false, true], ['roof14', 'Rooftop lattice (14 m)', 14.1, 1.1, false, false],
  ['tripod12', 'Rooftop tripod (12 m)', 11.8, 2.3, false, false], ['pole10', 'Rooftop pole (10 m)', 10, 1.2, false, false],
  ['tripod6', 'Rooftop tripod, small (6 m)', 6.3, 1.7, false, false], ['sled6', 'Rooftop antennas on a sled (6 m)', 5.7, 1.4, false, false],
];
/** half the side of each one's compound (m; mastmesh `yard`) */
const MAST_YARD = [4.87, 3.4, 3.97, 2.71, 2.7, 2.7, 2.92, 2.7, 3.45, 2.7, 2.7, 0, 0, 0, 0, 0];
MAST_KINDS.forEach(([id, name, h, r], k) => GAME_PROPS.push({ id: `accra/telecom/${id}`, name, icon: '📡', tags: 'telecom mast antenna antennae tower cell phone network mtn telecel radio dish pole', to: 'masts',
  variant: k, paint: true, box: [0, h / 2, 0, 2 * r, h, 2 * r] }));
// the selling points (Kobina, 19 Dec 2026: src/render/trade.ts): `variant` the recipe's number in tools/trade/pack.py's table
/** a recipe as the pack describes it: its colours to pick from, whether its goods run out and it keeps hours */
export interface TradeKind {
  id: string; name: string; icon: string; tags: string; family: string; box: number[];
  colours: { a: string[]; b: string[]; c: string[] }; colourNames?: string[]; stocks?: boolean; hours?: boolean; chills?: boolean; hidden?: boolean;
  solid?: number[][]; lamp?: number[]; seller?: { at: number[]; pose?: string }; customers?: number[][];
}
export const TRADE_KINDS = TRADE.kinds as unknown as TradeKind[];
/** a stand's flags in its record (wasm/accra-trade): 1 never shuts; from bit 2, how cold its drinks are, one over (0: by its seed) */
const tradeFlags = (t?: { open?: boolean; chill?: number }): number => (t?.open ? 1 : 0) | (t?.chill === undefined ? 0 : (t.chill + 1) << 2);
/** how worn a placed stand is that has no age of its own */
export const TRADE_AGE = 0.35;
TRADE_KINDS.forEach((k, i) => { if (!k.hidden) GAME_PROPS.push({ id: `accra/trade/${k.id}`, name: k.name, icon: k.icon, tags: k.tags, to: 'trade', variant: i, paint: false, box: k.box as Box }); });
/** half the side of a telecom mast's compound (m, at its own size; 0: it has none, or it is no mast): what its fence
 *  stands round (src/editor/mastFence.ts) */
export const mastYard = (asset: string): number => { const g = BY_ID.get(asset); return g?.to === 'masts' ? MAST_YARD[g.variant] : 0; };
/** how aged a mast is that has none of its own */
export const MAST_AGE = 0.3;
const BY_ID = new Map(GAME_PROPS.map((g) => [g.id, g]));
/** a telecom mast's height (m) and whether its kind has guy wires and a compound, or null */
export const mastOf = (asset: string): { h: number; guys: boolean; yard: boolean } | null => {
  const g = BY_ID.get(asset), k = g?.to === 'masts' ? MAST_KINDS[g.variant] : null;
  return k && { h: k[2], guys: k[4], yard: k[5] };
};
/** a placed stand's seed: its id's, so it keeps its look when it is moved */
function tradeSeed(id: string): number {
  let seed = 0;
  for (let i = 0; i < id.length; i++) seed = hash32(seed ^ id.charCodeAt(i));
  return seed & 0xffffff;
}
/** the stands' renderer, once placements have gone to it: it knows the colours a stand picks for itself */
let tradeSink: GamePropSinks['trade'] = null;
/** a placed stand's colour where none is picked in its Properties (slot 0 its first, 1, 2), or null */
export const tradeOwnColour = (p: AssetPlace, slot: number): string | null => { const g = BY_ID.get(p.asset); return g?.to === 'trade' ? tradeSink?.ownColour(g.variant, tradeSeed(p.id), slot) ?? null : null; };
/** a recipe's colour as a seed picks it */
export const tradeColour = (recipe: number, seed: number, slot: number): string | null => tradeSink?.ownColour(recipe, seed, slot) ?? null;
/** a selling point's recipe, or null */
export const tradeOf = (asset: string): TradeKind | null => { const g = BY_ID.get(asset); return g?.to === 'trade' ? TRADE_KINDS[g.variant] : null; };

assetStore.addMany(GAME_PROPS.map((g): AssetDef => ({
  // (procedural: no file; the editor's Paint section shows for it)
  id: g.id, name: g.name, category: g.to === 'masts' ? 'Accra telecom masts' : 'Accra markets', icon: g.icon, kind: 'procedural', proto: g.id,
  tags: g.tags.split(' '),
})));

export const isGameProp = (asset: string): boolean => BY_ID.has(asset);
/** whether a colour of its own can be picked for it */
export const gamePropPaints = (asset: string): boolean => BY_ID.get(asset)?.paint ?? true;

/** its paint as a record has it: 0xRRGGBB + 1, or 0 for its variant's */
const paintOf = (c: string | undefined) => (c && /^#[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(1), 16) + 1 : 0);

/** a city stand's key in world.json `stands`: what the city stands there, and where; of one on a floor or a shelf how high too
 *  (`z`, its record's: a bar's boards and floors have several right over one another) */
export const standKey = (recipe: string, x: number, y: number, z = NaN): string => `${recipe}:${x.toFixed(2)},${y.toFixed(2)}${Number.isFinite(z) ? `,${z.toFixed(2)}` : ''}`;
/** what the edits are laid over: the city's own records (src/render/trade.ts) */
interface CityStands { find(kind: number, x: number, y: number, z: number): number; record(i: number): Float32Array | null }
/** the edits of the city's stands as wasm/accra-trade takes them (its EDIT: the city's record it is of, 1 hidden, then the
 *  record it becomes); `ground`: the drawn ground's height. One the city no longer has (the pipeline was run again) is
 *  left out */
export function standEdits(all: Record<string, StandEdit> | undefined, city: CityStands, ground: (x: number, y: number) => number): Float32Array {
  const out: number[] = [];
  for (const [key, e] of Object.entries(all ?? {})) {
    const colon = key.indexOf(':'), [x, y, z = NaN] = key.slice(colon + 1).split(',').map(Number);
    const own = city.find(TRADE_KINDS.findIndex((q) => q.id === key.slice(0, colon)), x, y, z), r = own < 0 ? null : city.record(own);
    if (!r) continue;
    const moved = e.x !== undefined && e.y !== undefined, k = e.recipe ? TRADE_KINDS.findIndex((q) => q.id === e.recipe) : -1, up = r[12] & 2 && !moved ? 2 : 0;
    const nx = e.x ?? r[1], ny = e.y ?? r[2], t = e.trade;
    // (lifted, or on a bar's floor, it stands at its own height; on the ground it leans with it)
    const floor = Number.isFinite(r[3]);
    out.push(own, e.hidden ? 1 : 0, k >= 0 ? k : r[0], nx, ny, floor ? r[3] + (e.lift ?? 0) : e.lift ? ground(nx, ny) + (up ? 0.13 : 0) + e.lift : NaN, e.hd === undefined ? r[4] : (e.hd * Math.PI) / 180, r[5],
      // (a colour it was given in the city's file stays with it: a beach's blocks, one pattern a vendor)
      paintOf(e.colour) || (k < 0 ? r[6] : 0), paintOf(t?.b) || (k < 0 ? r[7] : 0), paintOf(t?.c) || (k < 0 ? r[8] : 0), e.size ?? 1, t?.stock ?? r[10], t?.age ?? r[11], tradeFlags(t) | up, 0);
  }
  return new Float32Array(out);
}

/** where the renderers take the placed ones */
export interface GamePropSinks {
  bins: { setPlaced(recs: Float32Array): void } | null;
  ac: { set(chunkKey: number, props: Float32Array | null): void } | null;
  ads?: { setStands(key: number, recs: Float32Array): void; setSolid(recs: Float32Array): void } | null;
  masts?: { set(recs: Float32Array): void } | null;
  trade?: { setPlaced(recs: Float32Array, feet: Float32Array): void; ownColour(recipe: number, seed: number, slot: number): string | null } | null;
}
/** the advert stands' key for the placed ones (wasm/accra-ads set_stands) */
const ADS_KEY = -7_301;
/** the AC units' key for the placed ones (src/render/acUnits.ts keeps its records by chunk key) */
const AC_KEY = -71;
/** a wall unit's foot below its record's height (src/render/acUnits.ts WALL_DROP): its foot then stands at the
 *  placement's height */
const WALL_DROP = 0.27;

/** a placement's foot height: its own (`abs`) or the ground's, and its lift */
const footOf = (p: AssetPlace, terrain: TerrainSampler) => (p.abs ?? terrain.heightAt(p.x, p.y) + padRise(p, terrain)) + p.dz;
/** a telecom mast's concrete stands on the highest ground under it (it goes 2.2 m down, so into a slope's low side) */
function padRise(p: AssetPlace, terrain: TerrainSampler): number {
  const g = p.dz === 0 ? BY_ID.get(p.asset) : undefined;
  if (g?.to !== 'masts') return 0;
  const h = (p.mast?.yard === false ? MAST_KINDS[g.variant][3] * 0.5 : MAST_YARD[g.variant]) * sizeOf(p), c = Math.cos(p.turn), s = Math.sin(p.turn), at = terrain.heightAt(p.x, p.y);
  let top = at;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) top = Math.max(top, terrain.heightAt(p.x + ((i * c - j * s) * h) / 2, p.y + ((i * s + j * c) * h) / 2));
  return top - at;
}
const sizeOf = (p: AssetPlace) => (p.scale[0] > 0 ? p.scale[0] : 1);

/** the placed ones to their renderers, all of them each time (a few, never per frame) */
export function sendGameProps(list: readonly AssetPlace[], sinks: GamePropSinks, terrain: TerrainSampler): void {
  const masts: number[] = [], trade: number[] = [], feet: number[] = [];
  for (const p of list) {
    const g = BY_ID.get(p.asset);
    if (!g || p.hidden) continue;
    const z = footOf(p, terrain);
    if (g.to === 'masts') {
      // (MAST_REC floats, wasm/accra-masts: its turn three's own)
      const m = p.mast, paint = m?.paint === 'bands' ? 1 : m?.paint === 'colour' ? 2 : 0;
      masts.push(g.variant, p.x, p.y, z, p.turn, sizeOf(p), paint, paint === 2 ? Math.max(0, paintOf(p.colour ?? '#9aa0a4') - 1) : 0, m?.age ?? MAST_AGE,
        (m?.guys === false ? 0 : 1) | (m?.yard === false ? 0 : 2) | (m?.lamp === false ? 0 : 4), 0, 0);
    } else {
      // (TRADE_REC floats, wasm/accra-trade: on the ground it stands on the drawn one and leans with it, its foot NaN; lifted,
      // at its own height. Its seed its id's, so it keeps its look when it is moved)
      const t = p.trade;
      trade.push(g.variant, p.x, p.y, p.dz === 0 && p.abs === undefined ? NaN : z, -p.turn, tradeSeed(p.id), paintOf(p.colour), paintOf(t?.b), paintOf(t?.c), sizeOf(p), t?.stock ?? 1, t?.age ?? TRADE_AGE, tradeFlags(t), 0);
      feet.push(z);
    } else if (g.to === 'bins') {
      // (its age: a hash of where it stands, a placed one fairly new)
      const age = hash32(Math.round(p.x * 10) ^ Math.imul(Math.round(p.y * 10), 73_856_093)) % 6;
      bins.push(g.type, p.x, p.y, z, head, withWaste(g.variant | (age << 6), p.waste), g.paint ? paintOf(p.colour) : 0, sizeOf(p));
    } else {
      ac.push(g.type, p.x, p.y, z + (g.type === PROP.acWall ? WALL_DROP : 0), head, g.variant);
    }
  }
  sinks.bins?.setPlaced(new Float32Array(bins));
  sinks.ac?.set(AC_KEY, ac.length ? new Float32Array(ac) : null);
  sinks.ads?.setStands(ADS_KEY, new Float32Array(ads));
  sinks.ads?.setSolid(new Float32Array(solid));
  sinks.masts?.set(new Float32Array(masts));
  tradeSink = sinks.trade;
  sinks.trade?.setPlaced(new Float32Array(trade), new Float32Array(feet));
}

const M = new THREE.Matrix4(), MI = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const R = new THREE.Ray(), B3 = new THREE.Box3(), HIT = new THREE.Vector3();

function frame(p: AssetPlace, terrain: TerrainSampler, out: THREE.Matrix4): THREE.Matrix4 {
  const k = sizeOf(p);
  return out.compose(V.set(p.x, footOf(p, terrain), -p.y), Q.setFromAxisAngle(UP, p.turn), S.set(k, k, k));
}
function boxIn(b: Box, out: THREE.Box3): THREE.Box3 {
  out.min.set(b[0] - b[3] / 2, b[1] - b[4] / 2, b[2] - b[5] / 2);
  out.max.set(b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2);
  return out;
}

/** the placed one a ray meets first, if any: its id and distance along the ray */
export function gamePropAt(ray: THREE.Ray, list: readonly AssetPlace[], terrain: TerrainSampler): { id: string; distance: number; point: THREE.Vector3 } | null {
  let best: { id: string; distance: number; point: THREE.Vector3 } | null = null;
  for (const p of list) {
    const g = BY_ID.get(p.asset);
    if (!g || p.hidden) continue;
    // (the ray into its frame by the inverse, its hit back out by the frame itself: two matrices)
    const m = frame(p, terrain, M);
    R.copy(ray).applyMatrix4(MI.copy(m).invert());
    if (!R.intersectBox(boxIn(g.box, B3), HIT)) continue;
    const w = HIT.applyMatrix4(m), d = w.distanceTo(ray.origin);
    if (!best || d < best.distance) best = { id: p.id, distance: d, point: w.clone() };
  }
  return best;
}

/** a placed one's box (three's coordinates) */
export function gamePropBox(p: AssetPlace, terrain: TerrainSampler, out: THREE.Box3): boolean {
  const g = BY_ID.get(p.asset);
  if (!g) return false;
  out.copy(boxIn(g.box, B3)).applyMatrix4(frame(p, terrain, M));
  return true;
}
