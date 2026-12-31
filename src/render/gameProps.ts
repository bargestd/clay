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
import type { AssetPlace, BinEdit, StandEdit, WasteSet } from '../data/worldEdits';
import type { TerrainSampler } from '../gen/terrainSampler';
import { hash32 } from '../core/hash';
import { PROP } from './props';
import { adLayer } from './ads/catalogue';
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

const WHEELIE = 'accra/waste/wheelie', WHEELIE_FULL = 'accra/waste/wheelie-full', DRUM = 'accra/waste/drum', SKIP = 'accra/waste/skip', HEAP = 'accra/waste/heap';
/** a wheelie's with its lid up on its trash */
const OPEN_BOX: Box = [0, 0.7, 0, 0.65, 1.4, 0.8];
const GAME_PROPS: GameProp[] = [
  // (shut, and nothing round it: bits 10-14, wasteOf; the same model full over the rim, its lid up, as the next: Kobina,
  // 18 Dec 2026, "trash filled home bins". Either's switches make it the other)
  { id: WHEELIE, name: 'Home bin (ZoomRat wheelie)', icon: '🗑', tags: 'bin wheelie home house household rubbish waste zoomrat 240', to: 'bins', type: PROP.bin, variant: 30 << 10, paint: true,
    box: [0, 0.53, 0, 0.65, 1.07, 0.76] },
  { id: WHEELIE_FULL, name: 'Home bin, full of trash (ZoomRat)', icon: '🗑', tags: 'bin wheelie home house household rubbish trash full overflowing waste zoomrat 240', to: 'bins', type: PROP.bin, variant: 0, paint: true,
    box: OPEN_BOX },
  { id: DRUM, name: 'Oil-drum bin', icon: '🛢', tags: 'bin drum barrel rubbish waste', to: 'bins', type: PROP.bin, variant: 2, paint: true,
    box: [0, 0.45, 0, 0.62, 0.9, 0.62] },
  { id: SKIP, name: 'Skip (ZoomRat)', icon: '🚮', tags: 'skip container rubbish waste refuse zoomrat', to: 'bins', type: PROP.skip, variant: 0, paint: true,
    box: [0, 0.8, 0, 3.4, 1.6, 1.96] },
  // (variant 3: a middling heap, wasm/accra-bins sizes a heap by its paint bits)
  { id: HEAP, name: 'Heap of refuse bags', icon: '🛍', tags: 'litter rubbish refuse bags heap waste', to: 'bins', type: PROP.litter, variant: 3 << 3, paint: false,
    box: [0, 0.3, 0, 2.2, 0.6, 2.2] },
  { id: 'accra/ac/split', name: 'Air conditioner (split unit)', icon: '❄', tags: 'ac air conditioner aircon condenser split outdoor unit', to: 'ac', type: PROP.acRoof, variant: 0, paint: false,
    box: [0, 0.27, -0.124, 0.77, 0.54, 0.25] },
  { id: 'accra/ac/wall', name: 'Air conditioner on wall brackets', icon: '❄', tags: 'ac air conditioner aircon condenser split wall bracket', to: 'ac', type: PROP.acWall, variant: 0, paint: false,
    box: [0, 0.25, -0.19, 0.8, 0.56, 0.38] },
  { id: 'accra/ac/commercial', name: 'Air conditioner (commercial condenser)', icon: '❄', tags: 'ac air conditioner aircon condenser commercial roof', to: 'ac', type: PROP.acRoof, variant: 1, paint: false,
    box: [0, 0.28, -0.375, 1.4, 0.56, 0.75] },
];
// the advert stands (Kobina, 16 Dec 2026: src/render/ads/stands.ts): `variant` the stand's kind (wasm/accra-ads), its
// face's width, height and clearance its Properties' (AssetPlace.ad), its box made from them
const AD_KINDS: [number, string, string, string, string][] = [
  [0, 'single', 'Billboard on a pole', '🪧', 'billboard advert hoarding pole monopole'],
  [1, 'portrait', 'Billboard on a pole (portrait)', '🪧', 'billboard advert portrait upright pole'],
  [2, 'twin', 'Billboard, two faces back to back', '🪧', 'billboard advert two sided double pole'],
  [3, 'three', 'Billboard, three faces round a pole', '🪧', 'billboard advert three sided triangle pole'],
  [4, 'lattice', 'Billboard on a lattice mast (two faces)', '🪧', 'billboard advert lattice two faced'],
  [8, 'legs', 'Billboard on two legs', '🪧', 'billboard advert medium legs'],
  [5, 'lightbox', 'Median lightbox (poster)', '🪟', 'lightbox poster flyer median advert glass'],
  [6, 'aframe', 'Chalk A-frame sign', '🪧', 'chalk aframe a-frame sign pavement board'],
  [7, 'lampsign', 'Street light sign', '🪧', 'street light lamp sign banner advert'],
];
/** each kind's own face width, height, clearance (wasm/accra-ads DEF) */
export const AD_DEF: Record<number, [number, number, number]> = {
  0: [9, 5.06, 7.6], 1: [4.8, 6.4, 6], 2: [9, 5.06, 7.6], 3: [9, 5.06, 8], 4: [7.6, 4.28, 4.9], 5: [1.19, 1.86, 1], 6: [0.45, 1.05, 0], 7: [0.75, 1.33, 3.3], 8: [6, 3.38, 3.2],
};
for (const [kind, id, name, icon, tags] of AD_KINDS) {
  const [w, h, c] = AD_DEF[kind];
  GAME_PROPS.push({ id: `accra/ads/${id}`, name, icon, tags, to: 'ads', type: -1, variant: kind, paint: false, box: [0, (c + h) / 2, 0, w, c + h, 1] });
}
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
MAST_KINDS.forEach(([id, name, h, r], k) => GAME_PROPS.push({ id: `accra/telecom/${id}`, name, icon: '📡', tags: 'telecom mast antenna antennae tower cell phone network mtn telecel radio dish pole', to: 'masts', type: -1,
  variant: k, paint: true, box: [0, h / 2, 0, 2 * r, h, 2 * r] }));
// the selling points (Kobina, 19 Dec 2026: src/render/trade.ts): `variant` the recipe's number in tools/trade/pack.py's table
/** a recipe as the pack describes it: its colours to pick from, whether its goods run out and it keeps hours */
export interface TradeKind {
  id: string; name: string; icon: string; tags: string; family: string; box: number[];
  colours: { a: string[]; b: string[]; c: string[] }; colourNames?: string[]; stocks?: boolean; hours?: boolean; chills?: boolean; hidden?: boolean;
  solid?: number[][]; lamp?: number[]; seller?: { at: number[]; pose?: string }; customers?: (number | string)[][];
}
export const TRADE_KINDS = TRADE.kinds as unknown as TradeKind[];
/** a stand's flags in its record (wasm/accra-trade): 1 never shuts; from bit 2, how cold its drinks are, one over (0: by its seed) */
const tradeFlags = (t?: { open?: boolean; chill?: number }): number => (t?.open ? 1 : 0) | (t?.chill === undefined ? 0 : (t.chill + 1) << 2);
/** how worn a placed stand is that has no age of its own */
export const TRADE_AGE = 0.35;
TRADE_KINDS.forEach((k, i) => { if (!k.hidden) GAME_PROPS.push({ id: `accra/trade/${k.id}`, name: k.name, icon: k.icon, tags: k.tags, to: 'trade', type: -1, variant: i, paint: false, box: k.box as Box }); });
/** half the side of a telecom mast's compound (m, at its own size; 0: it has none, or it is no mast): what its fence
 *  stands round (src/editor/mastFence.ts) */
export const mastYard = (asset: string): number => { const g = BY_ID.get(asset); return g?.to === 'masts' ? MAST_YARD[g.variant] : 0; };
/** how aged a mast is that has none of its own */
export const MAST_AGE = 0.3;
const BY_ID = new Map(GAME_PROPS.map((g) => [g.id, g]));
/** whether it is an advert stand (its Properties: pictures, size, fit) */
export const isAdStand = (asset: string): boolean => BY_ID.get(asset)?.to === 'ads';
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
/** an advert stand's kind (wasm/accra-ads), or -1 */
export const adKindOf = (asset: string): number => { const g = BY_ID.get(asset); return g?.to === 'ads' ? g.variant : -1; };
/** a stand's face as it stands: width, height, clearance (m) */
export function adFace(p: AssetPlace): [number, number, number] {
  const d = AD_DEF[adKindOf(p.asset)] ?? [1, 1, 0];
  return [p.ad?.w || d[0], p.ad?.h || d[1], p.ad?.clear || d[2]];
}

assetStore.addMany(GAME_PROPS.map((g): AssetDef => ({
  // (procedural: no file; the editor's Paint section shows for it)
  id: g.id, name: g.name, category: g.to === 'ads' ? 'Accra adverts' : g.to === 'masts' ? 'Accra telecom masts' : g.to === 'trade' ? 'Accra markets' : 'Accra utilities', icon: g.icon, kind: 'procedural', proto: g.id,
  tags: g.tags.split(' '),
})));

export const isGameProp = (asset: string): boolean => BY_ID.has(asset);
/** whether a colour of its own can be picked for it */
export const gamePropPaints = (asset: string): boolean => BY_ID.get(asset)?.paint ?? true;

/** what can be switched on and off about one of the waste props (Kobina, 18 Dec 2026: "if trash should be in it ... around
 *  it ... if flies should be present ... roaches", then "trash filled home bins with controls as well"), as its model has
 *  them; the city's own as the placed */
export type WasteSwitch = 'trash' | 'litter' | 'flies' | 'roaches';
const ALL: WasteSwitch[] = ['trash', 'litter', 'flies', 'roaches'];
const WASTE: Record<string, WasteSwitch[]> = { [SKIP]: ALL, [WHEELIE]: ALL, [WHEELIE_FULL]: ALL, [DRUM]: ['trash'], [HEAP]: ['flies'] };
export const wasteSwitches = (asset: string): readonly WasteSwitch[] => WASTE[asset] ?? [];

/** a record's bits 10-14 (wasm/accra-bins): where the litter lies (0 before, 1 behind, 2 none), empty, no flies, no
 *  roaches */
const SIDE = 3 << 10, EMPTY = 1 << 12, NO_FLIES = 1 << 13, NO_ROACHES = 1 << 14;
/** what a variant says is in and about it */
export function wasteOf(variant: number): Required<WasteSet> {
  const side = (variant & SIDE) >> 10;
  return { trash: !(variant & EMPTY), litter: side !== 2, behind: side === 1, flies: !(variant & NO_FLIES), roaches: !(variant & NO_ROACHES) };
}
/** the bits a set of switches decides, and what to */
function wasteBits(w: WasteSet | undefined): { mask: number; bits: number } {
  let mask = 0, bits = 0;
  const on = (v: boolean | undefined, off: number) => { if (v !== undefined) { mask |= off; if (!v) bits |= off; } };
  on(w?.trash, EMPTY); on(w?.flies, NO_FLIES); on(w?.roaches, NO_ROACHES);
  if (w?.litter !== undefined || w?.behind !== undefined) { mask |= SIDE; bits |= (w.litter === false ? 2 : w.behind ? 1 : 0) << 10; }
  return { mask, bits };
}
/** the switches as set, of one that comes as `variant`: only what is not as it comes (undefined: all as it comes) */
export function wasteDiff(variant: number, want: Required<WasteSet>): WasteSet | undefined {
  const own = wasteOf(variant), out: WasteSet = {};
  for (const k of ['trash', 'flies', 'roaches'] as const) if (want[k] !== own[k]) out[k] = want[k];
  // (the litter and its side go together: either says where it lies)
  if (want.litter !== own.litter) out.litter = want.litter;
  if (want.litter && (want.behind !== own.behind || out.litter)) { out.litter = true; out.behind = want.behind; }
  return Object.keys(out).length ? out : undefined;
}
/** a placed one's variant as it comes */
export const wasteVariant = (asset: string): number => BY_ID.get(asset)?.variant ?? 0;
const withWaste = (variant: number, w: WasteSet | undefined) => { const { mask, bits } = wasteBits(w); return (variant & ~mask) | bits; };
/** its paint as a record has it: 0xRRGGBB + 1, or 0 for its variant's */
const paintOf = (c: string | undefined) => (c && /^#[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(1), 16) + 1 : 0);

// ------------------------------------------------------------------ the city's own, changed in the editor
/** what one of the city's own is, as the library names it */
export const binAsset = (type: number, variant: number): string => (type === PROP.skip ? SKIP : type === PROP.litter ? HEAP : (variant & 7) === 2 ? DRUM : WHEELIE);
/** its key in world.json `bins`: what it is and where the city stands it. (The same spot on High and Ultra, and no two
 *  within 0.8 m: 2,446 of them compared, 18 Dec 2026) */
export const binKey = (type: number, x: number, y: number): string => `${type}:${x.toFixed(2)},${y.toFixed(2)}`;
/** floats an edit (wasm/accra-bins EDIT) */
const EDIT = 13;
/** the edits as wasm/accra-bins takes them, in the order of their keys; `ground`: the drawn ground's height */
export function binEdits(all: Record<string, BinEdit> | undefined, ground: (x: number, y: number) => number): Float32Array {
  const list = Object.entries(all ?? {}), out = new Float32Array(list.length * EDIT);
  list.forEach(([key, e], i) => {
    const [type, at] = key.split(':'), [x, y] = at.split(',').map(Number), moved = e.x !== undefined && e.y !== undefined;
    const { mask, bits } = wasteBits(e.waste);
    out.set([Number(type), x, y, (e.hidden ? 1 : 0) | (moved ? 2 : 0) | (e.hd !== undefined ? 4 : 0),
      e.x ?? 0, e.y ?? 0, moved ? ground(e.x!, e.y!) : 0, ((e.hd ?? 0) * Math.PI) / 180, e.lift ?? 0, paintOf(e.colour), e.size ?? 1, mask, bits], i * EDIT);
  });
  return out;
}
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
/** one of the city's own's box in its own frame, for the editor's outline (a heap: its size from its variant) */
export function binBox(type: number, variant: number, trash: boolean, out: THREE.Box3): THREE.Box3 {
  const asset = binAsset(type, variant), k = asset === HEAP ? 0.75 + ((variant >> 3) & 7) * 0.07 : 1;
  boxIn(asset === WHEELIE && trash ? OPEN_BOX : BY_ID.get(asset)!.box, out);
  out.min.multiplyScalar(k); out.max.multiplyScalar(k);
  return out;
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
const sizeOf = (p: AssetPlace) => (p.asset.startsWith('accra/ads/') ? 1 : p.scale[0] > 0 ? p.scale[0] : 1);

/** the placed ones to their renderers, all of them each time (a few, never per frame) */
export function sendGameProps(list: readonly AssetPlace[], sinks: GamePropSinks, terrain: TerrainSampler): void {
  const bins: number[] = [], ac: number[] = [], ads: number[] = [], solid: number[] = [], masts: number[] = [], trade: number[] = [], feet: number[] = [];
  for (const p of list) {
    const g = BY_ID.get(p.asset);
    if (!g || p.hidden) continue;
    const z = footOf(p, terrain);
    // (its turn is three's, counterclockwise looking down; the records' heading is clockwise from north)
    const head = -p.turn;
    if (g.to === 'ads') {
      // (STAND floats: kind, x, y, foot, heading, width, height, clearance, pictures front, back, third, fit, pole, spare)
      const a = p.ad, pic = (k: number) => adLayer(a?.pics?.[k]);
      ads.push(g.variant, p.x, p.y, z, head, a?.w ?? 0, a?.h ?? 0, a?.clear ?? 0, pic(0), pic(1), pic(2), a?.fit ? 1 : 0, a?.pole ?? 0, 0, 0, 0);
      // (and solid to the game, at its size as it stands: src/workers/game.worker.ts adsInto)
      const [w, h, c] = adFace(p);
      solid.push(p.x, p.y, z, head, g.variant, w, h, c, a?.pole ?? 0);
    } else if (g.to === 'masts') {
      // (MAST_REC floats, wasm/accra-masts: its turn three's own)
      const m = p.mast, paint = m?.paint === 'bands' ? 1 : m?.paint === 'colour' ? 2 : 0;
      masts.push(g.variant, p.x, p.y, z, p.turn, sizeOf(p), paint, paint === 2 ? Math.max(0, paintOf(p.colour ?? '#9aa0a4') - 1) : 0, m?.age ?? MAST_AGE,
        (m?.guys === false ? 0 : 1) | (m?.yard === false ? 0 : 2) | (m?.lamp === false ? 0 : 4), 0, 0);
    } else if (g.to === 'trade') {
      // (TRADE_REC floats, wasm/accra-trade: on the ground it stands on the drawn one and leans with it, its foot NaN; lifted,
      // at its own height. Its seed its id's, so it keeps its look when it is moved)
      const t = p.trade;
      trade.push(g.variant, p.x, p.y, p.dz === 0 && p.abs === undefined ? NaN : z, head, tradeSeed(p.id), paintOf(p.colour), paintOf(t?.b), paintOf(t?.c), sizeOf(p), t?.stock ?? 1, t?.age ?? TRADE_AGE, tradeFlags(t), 0);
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

/** where a placed one stands, turned and at its size */
export function gamePropFrame(p: AssetPlace, terrain: TerrainSampler, out: THREE.Matrix4): THREE.Matrix4 {
  const k = sizeOf(p);
  return out.compose(V.set(p.x, footOf(p, terrain), -p.y), Q.setFromAxisAngle(UP, p.turn), S.set(k, k, k));
}
/** its box in its own frame: a stand's from its face as it stands */
function boxOf(g: GameProp, p: AssetPlace): Box {
  if (g.id === WHEELIE || g.id === WHEELIE_FULL) return wasteOf(withWaste(g.variant, p.waste)).trash ? OPEN_BOX : BY_ID.get(WHEELIE)!.box;
  if (g.to !== 'ads') return g.box;
  const [w, h, c] = adFace(p);
  return [0, (c + h) / 2, 0, w, c + h, Math.max(0.5, w * (g.variant === 3 ? 0.9 : 0.12))];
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
    const m = gamePropFrame(p, terrain, M);
    R.copy(ray).applyMatrix4(MI.copy(m).invert());
    if (!R.intersectBox(boxIn(boxOf(g, p), B3), HIT)) continue;
    const w = HIT.applyMatrix4(m), d = w.distanceTo(ray.origin);
    if (!best || d < best.distance) best = { id: p.id, distance: d, point: w.clone() };
  }
  return best;
}

/** a placed one's box (three's coordinates) */
export function gamePropBox(p: AssetPlace, terrain: TerrainSampler, out: THREE.Box3): boolean {
  const g = BY_ID.get(p.asset);
  if (!g) return false;
  out.copy(boxIn(boxOf(g, p), B3)).applyMatrix4(gamePropFrame(p, terrain, M));
  return true;
}
