// The grass's settings (Kobina, 9 Nov 2026: "I can control the grass ... in the properties pane: how close I get (in tiers
// / or like LODs) and how dense", bumpy heights, new growth, varieties, the plants and flowers that grow in grassy places).
// One record for all the city's grass (the editor's Grass group, its "All grass" row: src/editor/modules/grass.tsx),
// saved in world.json `grass`; none saved: the defaults below. The quality preset caps what it may cost
// (Quality.grassBlades: blades a square metre at most; grassBladeR: how far blades reach; grassPlants: how far plants
// reach), so a setting never takes a preset past its budget: what is asked beyond a cap is drawn at the cap.
import type { Quality } from '../core/quality';
import { groundApi } from '../gen/groundKernel';

export interface GrassRec {
  /** blades a square metre where the ground is all grass: the same everywhere within the reach, as far as the screen can
   *  show them (no tiers: Kobina, 9 Nov 2026, "I don't like the tiered densities idea") */
  density: number;
  /** how far into the distance blades stand (m), and so how high over the ground they are still drawn (nine tenths of
   *  it); beyond, the ground's grass shader carries on. Far off a blade grows to stay a few pixels tall: it stands for a
   *  tuft (Kobina, 9 Nov 2026: "when the camera is higher up ... you should see grass to a farther distance") */
  reach: number;
  /** how many layers of blades may cover the ground, seen from the camera: a blade stands up and covers many pixels
   *  (one 8 m off, some fifty), so far off or seen low a few blades a pixel of ground already hide it; where the density
   *  would pile on more layers than this there are this many, wider at their pixel and a half. The grass looks as full
   *  and costs what the pixels it covers cost, not what its area does */
  cover: number;
  /** the blades' height, times the varieties' own */
  height: number;
  /** 0 every blade near the height its kind and patch give it (a mown look) .. 1 tufts and tussocks, tall and short side
   *  by side */
  bumpiness: number;
  /** short new blades coming up between the grown ones */
  young: { on: boolean; density: number };
  /** the varieties' shares (GRASS_KINDS' order) */
  kinds: number[];
  /** the plants and flowers growing in the grass */
  plants: { on: boolean; density: number; flowers: boolean; mix: number[] };
  /** how hard the wind moves the blades and the gusts cross the grass (1 as it was) */
  wind: number;
  /** the season: 0 the rains (lush) .. 1 the harmattan (dry); null: the game's (?season=wet|dry, else 0.4) */
  season: number | null;
  /** withered grass (20 Dec 2026, Kobina: "withering (drying), with patchiness support like we have for the
   *  bumpiness"): how much of it is dried to straw (`amount`, 0 none .. 1 all of it), how much of it is wilted (`wilt`:
   *  shorter, laid over, thinned and stiff in the wind), each on its own (Kobina, 20 Dec 2026: "separate it from wilted
   *  ... so that we can make dried but not wilted grass or vice versa"); how patchy (0 all of it alike .. 1 patches, the
   *  rest green and standing), a patch's size (m). The two share one noise: the lesser's patches lie in the greater's.
   *  Beyond the season, which dries all the grass a little and alike */
  wither: { amount: number; wilt: number; patchy: number; size: number };
  /** mown (20 Dec 2026, Kobina: "sports field grass (all level, sometimes with mowing direction patterns)"): every blade
   *  the one height (m), no tufts, mounds, seed heads, new growth or plants; its pattern, a swath's width (m), the way
   *  the mower goes (degrees from north, clockwise), how strongly the swaths show (0..1) */
  mow: { on: boolean; height: number; pattern: number; width: number; way: number; strength: number };
  /** how much of each kind of ground grows blades (All grass's alone: a patch is on one kind of ground) */
  grows: GrowsOn;
}

/** How much of each kind of ground grows blades, 0..1 (Kobina, 9 Nov 2026: "check other places where grass is supposed
 *  to be that have just coloring or painting. one such place is the bottom of the achimota forest"). The ground classes
 *  (pipeline ground.py): grass, the sparse class (grass on dirt), the forest floor (leaf litter: the woods' undergrowth,
 *  Achimota Forest's among them) and wetland (mud: marsh grass and reeds, and the mangroves' mud). The ground's own grass
 *  colour (terrain.ts) stays the grass and sparse classes'. */
export interface GrowsOn { grass: number; sparse: number; forest: number; wetland: number }
/** the ground classes each of GrowsOn's keys is (ground.py: 2 grass, 4 sparse, 3 leaves, 6 mud) */
export const GROWS_CLASS: Record<keyof GrowsOn, number> = { grass: 2, sparse: 4, forest: 3, wetland: 6 };
export const GROWS_NAMES: Record<keyof GrowsOn, string> = { grass: 'Grass', sparse: 'Sparse grass', forest: 'Forest floor', wetland: 'Wetland' };
/** the weight of each of the ten ground classes (the field's uniform) */
export function growsWeights(g: GrowsOn): number[] {
  const w = new Array(10).fill(0);
  for (const k of Object.keys(GROWS_CLASS) as (keyof GrowsOn)[]) w[GROWS_CLASS[k]] = g[k];
  return w;
}
/** which ground classes grow any blades, a bit a class (the grass worker's culling) */
export function growsMask(g: GrowsOn): number {
  return growsWeights(g).reduce((m, w, c) => (w > 0 ? m | (1 << c) : m), 0);
}
/** The ground under trees (the forest floor: ground.py's leaf litter, under the vegetation stage's woods): its tiles are
 *  drawn apart, with the share of their candidates its grass can use (thinShare) and only within UNDER_TREES_REACH: the
 *  trunks and leaves hide its grass further off, from the ground and from the air (Kobina, 9 Nov 2026: "Make it
 *  cheaper", the woods' grass first costing 0.6 ms a pass, 0.13 of it beyond 32 m) */
export const UNDER_TREES: (keyof GrowsOn)[] = ['forest'];
// (and no new growth there: a few centimetres tall, it would be lost in the leaf litter; Kobina, "Cut further")
export const UNDER_TREES_REACH = 32;
/** which ground classes grow grass in the open (all that grow any but the ground under trees), a bit a class */
export function fullMask(g: GrowsOn): number {
  return UNDER_TREES.reduce((m, k) => m & ~(1 << GROWS_CLASS[k]), growsMask(g));
}
/** the share of a ring's candidates the ground under trees needs: its grass covers at most 0.45 + 0.45 x lush of its
 *  weight (grassGlsl.ts grassCover; lush from the season's dryness, the field's: the game's or All grass's own), and the
 *  tussock grasses gather up to 1.8 times as many on their tufts; past 1.4 times the few left on the tallest tufts are
 *  not drawn there */
export function thinShare(g: GrowsOn, dryness: number): number {
  const w = Math.max(0, ...UNDER_TREES.map((k) => g[k]));
  const lush = 1 - 0.7 * dryness;
  return Math.min(1, (0.45 + 0.45 * lush) * 1.4 * w);
}

/** a grass variety: what the blade shader takes for it (src/render/grass.ts) */
export interface GrassKind {
  name: string;
  hint: string;
  /** height (m) at full lushness, the shortest and tallest */
  h: [number, number];
  /** a blade's width at its foot (m) */
  w: number;
  /** how far its blades arch over (0 upright .. 1 laid down) */
  lean: number;
  /** its green against the grass shader's (rgb times) */
  tint: [number, number, number];
  /** the share of its blades that are seed stalks, the head's colour, its length (a share of the stalk) and width (times
   *  the blade's) */
  head: { p: number; col: [number, number, number]; len: number; w: number };
  /** how much its blades gather in tussocks (0 evenly .. 1 in clumps), where bumpiness lets them */
  tussock: number;
  /** how little the wind moves it (0 freely .. 1 stiff) */
  stiff: number;
}

/** the grasses of Accra's open ground, lawns and verges */
export const GRASS_KINDS: GrassKind[] = [
  { name: 'Carpet grass', hint: 'Axonopus compressus: broad, soft, bright yellow-green blades in a low mat; most of the city\'s lawns and compounds',
    h: [0.07, 0.18], w: 0.0062, lean: 0.38, tint: [1.06, 1.08, 0.82], head: { p: 0.025, col: [0.17, 0.19, 0.08], len: 0.2, w: 1.1 }, tussock: 0, stiff: 0.3 },
  { name: 'Couch grass', hint: 'Cynodon dactylon (Bermuda grass): fine blue-green blades, short and leaning, purple finger heads',
    h: [0.06, 0.2], w: 0.0034, lean: 0.3, tint: [0.88, 0.98, 1.02], head: { p: 0.05, col: [0.2, 0.13, 0.17], len: 0.18, w: 1.3 }, tussock: 0.1, stiff: 0.2 },
  { name: 'Guinea grass', hint: 'Megathyrsus maximus: tall arching tussocks of broad blades, open tan panicles; vacant plots and road edges',
    h: [0.45, 1.25], w: 0.011, lean: 0.55, tint: [0.95, 1.0, 0.9], head: { p: 0.06, col: [0.33, 0.26, 0.2], len: 0.3, w: 2.2 }, tussock: 0.9, stiff: 0.35 },
  { name: 'Spear grass', hint: 'Imperata cylindrica: stiff upright yellow-green blades, silky white plumes, more in the dry season',
    h: [0.28, 0.75], w: 0.0068, lean: 0.12, tint: [1.1, 1.04, 0.74], head: { p: 0.07, col: [0.66, 0.64, 0.58], len: 0.3, w: 1.5 }, tussock: 0.5, stiff: 0.6 },
  { name: 'Goosegrass', hint: 'Eleusine indica: tufts of darker blades spreading from the middle, green finger heads',
    h: [0.1, 0.34], w: 0.005, lean: 0.42, tint: [0.84, 0.95, 0.8], head: { p: 0.12, col: [0.12, 0.16, 0.07], len: 0.22, w: 1.6 }, tussock: 0.6, stiff: 0.25 },
  { name: 'Elephant grass', hint: 'Pennisetum purpureum: canes of broad blades two to three metres tall, in wet hollows and by drains',
    h: [1.4, 2.8], w: 0.016, lean: 0.4, tint: [0.92, 1.0, 0.86], head: { p: 0.04, col: [0.36, 0.3, 0.17], len: 0.14, w: 2.0 }, tussock: 1, stiff: 0.55 },
  // (Kobina, 20 Dec 2026, with a picture of tall dry grass in feathery heads: "can we have a variety with the tips as
  // shown in the pic?". Its heads are plumes, grass.ts's `plume`: a spindle of spikelets, nodding)
  { name: 'Mission grass', hint: 'Cenchrus polystachios: loose tufts of thin blades and many tall stalks, each nodding under a feathery spike of tan spikelets; old farms, plots and road edges',
    h: [0.5, 1.3], w: 0.0055, lean: 0.35, tint: [1.0, 1.02, 0.86], head: { p: 0.2, col: [0.6, 0.49, 0.33], len: 0.17, w: 1.9 }, tussock: 0.7, stiff: 0.25 },
];
/** (Mission grass, the seventh: none by default) */
export const DEFAULT_KINDS = [0.25, 0.35, 0.1, 0.15, 0.15, 0, 0];

/** a plant growing in the grass: how the worker makes it (src/grass/plants.ts) and how the layer draws it */
export interface PlantKind {
  name: string;
  hint: string;
  /** flowers' colours (sRGB hex): one a plant, dealt by its seed; none: it has no flowers */
  flowers: string[];
  /** its share of the plants by default */
  share: number;
  /** its height range (m) */
  h: [number, number];
  /** how far its patches spread (m): small for a weed that comes up alone, wide for one that takes over a stretch */
  patch: number;
}

export const PLANT_KINDS: PlantKind[] = [
  { name: 'Coat buttons', hint: 'Tridax procumbens: a low rosette of toothed leaves and long stalks with small cream daisies round a yellow eye',
    flowers: ['#f2ecd2', '#f6f1dc'], share: 1, h: [0.18, 0.35], patch: 6 },
  { name: 'Sensitive plant', hint: 'Mimosa pudica: sprawling red stems, feathery leaves and pink powder-puff flowers',
    flowers: ['#e88ac2', '#d86fb5'], share: 0.7, h: [0.15, 0.3], patch: 8 },
  { name: 'Lantana', hint: 'Lantana camara: a rough-leaved bush with flat heads of small flowers, yellow in the middle turning orange, pink or red',
    flowers: ['#f08a2a', '#e8508a', '#e33b2e', '#f2c52e'], share: 0.45, h: [0.55, 1.1], patch: 10 },
  { name: 'Siam weed', hint: 'Chromolaena odorata: an upright shrub with triangular leaves and pale lilac flower heads, thickets on open ground',
    flowers: ['#d8cde6', '#ece6f0'], share: 0.5, h: [0.8, 1.6], patch: 14 },
  { name: 'Blue snakeweed', hint: 'Stachytarpheta: long dark flower spikes ringed with small blue-violet flowers, over serrated leaves',
    flowers: ['#5b52c8', '#6f4fc4'], share: 0.45, h: [0.45, 0.9], patch: 8 },
  { name: 'Wireweed', hint: 'Sida acuta: a small wiry bush with narrow leaves and pale yellow flowers',
    flowers: ['#f4d64a', '#f0c83a'], share: 0.6, h: [0.35, 0.8], patch: 9 },
  { name: 'Morning glory', hint: 'Ipomoea: a creeping vine of heart-shaped leaves with violet and pink trumpets, over the grass',
    flowers: ['#9a52c8', '#c55fb8', '#7f5ad6'], share: 0.4, h: [0.06, 0.14], patch: 7 },
  // (Young palm taken out, Kobina, 20 Dec 2026: "it's trash, let's remake it to look real of delete it". The last kind:
  // a saved mix's eighth share is dropped when it is read, grassOf's nums)
];
export const DEFAULT_PLANTS = PLANT_KINDS.map((k) => k.share);
/** Mission grass's heads as models of their own (Kobina, 21 Dec 2026: "build real plume geometry for the Mission grass
 *  heads"): drawn as the plants are, the eighth (wasm/accra-grass plants.rs kind 7), not in the editor's list; where the
 *  blades' varieties make Mission grass, as many as Quality.grassPlumes, its height the patch's (no patches of its own:
 *  `patch` 0) */
export const PLUME_KIND: PlantKind = { name: 'Mission grass heads', hint: '', flowers: [], share: 0, h: [1.0, 1.7], patch: 0 };
/** the plants' models in the worker's and the draws' order: the editor's kinds, then Mission grass's heads */
export const PLANT_MODELS: PlantKind[] = [...PLANT_KINDS, PLUME_KIND];
/** how far Mission grass's heads stand as models (m): past it the blades' own heads carry them (21 Dec 2026: at 30 m
 *  they cost 0.2-0.5 ms a 1080p frame over a field half Mission grass) */
export const PLUME_REACH = 15;
/** the variety whose seed stalks are the plumes (GRASS_KINDS' index) */
export const MISSION = 6;
/** Mission grass's heads a m² where it grows (0: none), for a record as drawn (kempt: none when mown) */
export const plumesOf = (r: GrassRec, perM2: number): number => (perM2 > 0 && !r.mow.on && (r.kinds[MISSION] ?? 0) > 0 ? perM2 : 0);

/** the defaults (High and Ultra draw them up to their caps) */
/** what a mower leaves (GrassRec.mow.pattern) */
export const MOW_PATTERNS = ['Plain', 'Stripes', 'Squares', 'Rings'];
/** the share of the withering's noise (grassGlsl.ts grassWither) over each level, from 400,000 samples of it: so that
 *  "40%" withers 40% of the ground */
const WITHER_Q = [0, 0.02, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.98, 1];
const WITHER_N = [0, 0.214, 0.261, 0.307, 0.368, 0.415, 0.457, 0.497, 0.538, 0.581, 0.629, 0.69, 0.736, 0.782, 1];
const b255 = (v: number) => Math.min(255, Math.max(0, Math.round(v * 255)));
/** A record's withering and mowing as the shaders take them, in the bytes the turf map keeps them in (src/render/
 *  turfMap.ts), so the blades and the ground under them agree: `dry` grassWither's four, `mow` the blades' height (m; 0
 *  not mown), a swath (m), the pattern x 8 + the way (radians), the strength */
/** the noise's level a share of the ground lies over */
function witherLevel(amount: number): number {
  const under = 1 - amount;
  let k = 1;
  while (k < WITHER_Q.length - 1 && WITHER_Q[k] < under) k++;
  return WITHER_N[k - 1] + ((under - WITHER_Q[k - 1]) / (WITHER_Q[k] - WITHER_Q[k - 1])) * (WITHER_N[k] - WITHER_N[k - 1]);
}
/** (`dry`: the dried, which the ground shows too; `wilt`: the wilted's share and level, the blades' alone) */
export function witherOf(r: GrassRec): { bytes: number[]; dry: [number, number, number, number]; wilt: [number, number]; mow: [number, number, number, number] } {
  const { amount, patchy, size } = r.wither, level = witherLevel(amount), wilt = r.wither.wilt;
  const m = r.mow, way = (((m.way % 360) + 360) % 360) / 360;
  const b = [b255(amount), b255(patchy), Math.min(255, Math.round(size * 2)), b255(level), m.on ? m.pattern + 1 : 0, Math.min(255, Math.round(m.width * 10)), Math.round(way * 256) & 255, b255(m.strength)];
  return { bytes: b, dry: [b[0] / 255, b[1] / 255, 2 / b[2], b[3] / 255], wilt: [b255(wilt) / 255, b255(witherLevel(wilt)) / 255], mow: [m.on ? m.height : 0, b[5] / 10, b[4] * 8 + (b[6] / 256) * Math.PI * 2, b[7] / 255] };
}
/** a mown record's blades: no new growth, plants or seed heads come up in it */
export const kempt = (r: GrassRec): GrassRec => (r.mow.on ? { ...r, young: { ...r.young, on: false }, plants: { ...r.plants, on: false } } : r);
/** the varieties' mean height (m), by their shares: every blade's height at Bumpiness 0 (Kobina, 20 Dec 2026: "when I
 *  change the bumpiness settings to 0, i expect a all grass to be the same height") */
export const meanHeight = (r: GrassRec): number => { let a = 0, w = 0; GRASS_KINDS.forEach((k, i) => { const s = r.kinds[i] ?? 0; a += s * (k.h[0] + k.h[1]) / 2; w += s; }); return w > 0 ? a / w : 0.3; };

export function defaultGrass(): GrassRec {
  return {
    // (cover 2: Kobina, 9 Nov 2026, "Make it 2" after 4 and 2 side by side from 60 m up: about 40% less far off)
    density: 700, reach: 350, cover: 2,
    height: 1, bumpiness: 0.55, young: { on: true, density: 160 }, kinds: [...DEFAULT_KINDS],
    plants: { on: true, density: 0.12, flowers: true, mix: [...DEFAULT_PLANTS] }, wind: 1, season: null,
    wither: { amount: 0, wilt: 0, patchy: 0.7, size: 8 }, mow: { on: false, height: 0.03, pattern: 0, width: 5.5, way: 0, strength: 0.6 },
    // (the grass and sparse classes as before; the forest floor in tufts and patches, sparser than the sparse class:
    // 35% first, 30% on Kobina's "Cut further", 9 Nov 2026)
    grows: { grass: 1, sparse: 0.4, forest: 0.3, wetland: 0 },
  };
}

const num = (v: unknown, d: number, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const nums = (v: unknown, d: number[]) => d.map((x, i) => num(Array.isArray(v) ? v[i] : undefined, x, 0, 4));

/** a record read from a file (anything missing or out of range: the default) */
export function grassOf(r: Partial<GrassRec> | undefined | null): GrassRec {
  const d = defaultGrass();
  if (!r) return d;
  return {
    density: num(r.density, d.density, 0, 4000), reach: num(r.reach, d.reach, 2, 800), cover: num(r.cover, d.cover, 0.5, 12),
    height: num(r.height, d.height, 0.05, 3), bumpiness: num(r.bumpiness, d.bumpiness, 0, 1),
    young: { on: r.young?.on ?? d.young.on, density: num(r.young?.density, d.young.density, 0, 2000) },
    kinds: nums(r.kinds, DEFAULT_KINDS),
    plants: { on: r.plants?.on ?? d.plants.on, density: num(r.plants?.density, d.plants.density, 0, 2), flowers: r.plants?.flowers ?? d.plants.flowers, mix: nums(r.plants?.mix, DEFAULT_PLANTS) },
    wind: num(r.wind, d.wind, 0, 3), season: r.season === null || r.season === undefined ? null : num(r.season, 0.4, 0, 1),
    // (saved before the two were apart: what was withered was both)
    wither: { amount: num(r.wither?.amount, 0, 0, 1), wilt: num(r.wither?.wilt, num(r.wither?.amount, 0, 0, 1), 0, 1), patchy: num(r.wither?.patchy, d.wither.patchy, 0, 1), size: num(r.wither?.size, d.wither.size, 1, 100) },
    mow: { on: r.mow?.on === true, height: num(r.mow?.height, d.mow.height, 0.01, 0.15), pattern: Math.round(num(r.mow?.pattern, 0, 0, MOW_PATTERNS.length - 1)),
      width: num(r.mow?.width, d.mow.width, 0.5, 25), way: num(r.mow?.way, 0, -360, 360), strength: num(r.mow?.strength, d.mow.strength, 0, 1) },
    grows: { grass: num(r.grows?.grass, d.grows.grass, 0, 1), sparse: num(r.grows?.sparse, d.grows.sparse, 0, 1),
      forest: num(r.grows?.forest, d.grows.forest, 0, 1), wetland: num(r.grows?.wetland, d.grows.wetland, 0, 1) },
  };
}

/** whether a record is the defaults (then nothing is saved) */
export function isDefaultGrass(r: GrassRec): boolean {
  return JSON.stringify(r) === JSON.stringify(defaultGrass());
}

/** the blades as this preset draws them: the density, the reach and the cover capped (Quality.grassBlades,
 *  grassBladeR, grassCover); `cov`: the cover over a blade's screen size at a metre (the shader's uGCov) */
export function bladesFor(r: GrassRec, q: Quality): { density: number; reach: number; cover: number; cov: number } {
  const cover = Math.min(r.cover, q.grassCover);
  // (a blade a pixel and a half wide, a quarter of a metre tall times the height on average)
  return { density: Math.min(r.density, q.grassBlades), reach: Math.min(r.reach, q.grassBladeR), cover, cov: cover / (1.5 * 0.25 * r.height) };
}

/** blades a square metre at d (m) from a camera h (m) above the ground, a pixel being px (m at 1 m): the density, or
 *  fewer where that would cover the ground more than `cover` layers deep (src/render/grass.ts grassDensity): a pixel of
 *  ground is (d px)^2 / sin m², a far blade 1.5 x h / (d px) pixels */
export function densityAt(b: { density: number; cov: number }, d: number, h: number, px: number): number {
  const d3 = Math.max(Math.hypot(h, d), 0.5), sin = Math.min(1, Math.max(0.03, h / d3));
  return Math.min(b.density, (b.cov * sin) / (d3 * px));
}

// ---------------------------------------------------------------------------------------------- patches
/** The patches' table (Kobina, 9 Nov 2026: "grass patches ... customisable individually / independently"): a row a
 *  patch with settings of its own (its slot; row 0 is All grass's, ROAD_ROW the roads' grass), PATCH_TEX_W float texels:
 *    0: blades a m², height (times), bumpiness, new growth a m² (0: none)
 *    1: wind, dryness, the cover over a far blade's size (bladesFor cov), its ground: -1 the ground's (All grass,
 *       Road grass), 0..1 a patch's fullness (that much grass everywhere in its outline), -2 none (ERASE_ROW: where
 *       a patch was picked and its outline no longer is)
 *    PATCH_CUM..: the varieties' shares added up (as uGKD's w)
 *    PATCH_PLANT..: each plant kind's plants a m² (0 with the plants off)
 *    PATCH_FLOWER: the flowers on (1), the varieties' mean height (m, meanHeight), wilted (witherOf `wilt`)
 *    PATCH_WITHER: its withering (witherOf `dry`); then its mowing (witherOf `mow`); then the rings' middle (local m)
 *  A patch's slot is in the fields' slot textures (src/render/grass.ts, pass 0); at most PATCH_CAP patches have one. */
export const PATCH_TEX_W = 10;
export const PATCH_CAP = 253;
export const ERASE_ROW = 254;
export const ROAD_ROW = 255;
export const PATCH_CUM = 2;
export const PATCH_PLANT = PATCH_CUM + Math.ceil(GRASS_KINDS.length / 4);
export const PATCH_FLOWER = PATCH_PLANT + Math.ceil(PLANT_KINDS.length / 4);
export const PATCH_WITHER = PATCH_FLOWER + 1;
if (PATCH_WITHER + 2 >= PATCH_TEX_W) throw new Error('grass: the patches\' table is too narrow');

/** a point on the ground: local metres, east and north */
export type GPt = [number, number];

/** A patch of grass (Kobina, 9 Nov 2026: "making grass patches (areas) selectable and customisable individually /
 *  independently"; then "the path that shows is weird and doesn't allow for editing nodes. also I can't apply
 *  transformations", "when I edit the shape path, the grass there doesn't change"): an area of grass of its own. The
 *  city's are the pipeline's grasspatches stage's (a stretch of one kind of ground that touches itself, cut only by
 *  roads), or the roads' and sites' grass (a median, an island, a verge; a cutting's bank), its outline traced when it
 *  is picked in the editor. From its first edit its outline is its grass: inside it, grass as full as its fullness says
 *  (not on roads, paving, floors or buildings), in its own settings; where it was picked and its outline no longer is,
 *  none. Its nodes are edited and it is moved, turned and scaled as every area in the editor is. Saved in world.json
 *  `grassPatches`. */
export interface GrassPatchRec {
  id: string;
  /** (none on a deleted median's or bank's: see `ring`) */
  name?: string;
  /** what it was picked on (PATCH_KINDS) */
  kind: number;
  /** its outline now, and as it was picked (local m, east and north). A median's or a bank's deleted (Kobina, 17 Dec
   *  2026: "delete means delete totally") keeps only its outline as picked, no outline now and hidden: the least that
   *  stops the roads' grass there, which is the road meshes' own (a deleted area of the ground keeps nothing: its
   *  grass is cleared from the city's data, pipeline/accra_pipeline/grassclear.py) */
  ring: GPt[];
  orig: GPt[];
  /** how sharp the edge is at each of `ring`'s nodes (edgeLevel: 0 natural .. 1 sharp; none: all natural); along the line
   *  between two nodes it passes from the one's to the other's */
  edge?: number[];
  /** its settings (its own: a copy of All grass's, or Road grass's, as it was picked) */
  rec?: GrassRec;
  /** how much of the ground in its outline grows grass (0..1; as picked, how much its ground did) */
  fullness?: number;
  hidden?: boolean;
}
/** a node's edge as it is kept: 0 natural (as grass grows, ragged and thinning out) .. 1 sharp (cut along the line, as a
 *  kept lawn's or a pitch's), in hundredths (a level between: Kobina, 20 Dec 2026, "an edge sharpness level setting for
 *  the nodes") */
export const edgeLevel = (v: number | undefined): number => Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * 100) / 100;
/** the kinds of patch: the pipeline's (grasspatches.py), and the GrowsOn key each grows by */
export const PATCH_KINDS: { name: string; grows: (keyof GrowsOn)[] }[] = [
  { name: 'Grass', grows: [] }, { name: 'Grass', grows: ['grass', 'sparse'] }, { name: 'Forest floor', grows: ['forest'] }, { name: 'Wetland', grows: ['wetland'] },
  // (picked from the road and site meshes' grass, not the stage: a median, island or verge; a cutting's bank)
  { name: 'Median', grows: [] }, { name: 'Grass bank', grows: [] },
];

/** The roads' grass (Kobina, 9 Nov 2026: "I can't edit median grass settings too"): planted medians and islands, the
 *  drawn roads' verges, and the made ground's grass of the cuttings' banks, all as one; its own settings, or All
 *  grass's. Saved in world.json `grassRoad` (none while it follows All grass and is shown). */
export interface GrassRoadRec { rec: GrassRec | null; hidden?: boolean }

/** a patch as the game draws it (src/render/grass.ts setPatches): its outline now and as picked (none where it was and
 *  no longer is), its settings, its fullness (grass everywhere in its outline that full), hidden (none at all) */
export interface GrassPatchIn { ring: readonly GPt[]; orig: readonly GPt[]; rec: GrassRec; cover: number; hidden: boolean;
  /** how sharp the edge is at each node (edgeLevel) */
  edge?: readonly number[];
  /** a median's, an island's or a verge's (the roads' grass: its strip follows its outline too, grassGlsl.ts turfMask) */
  road?: boolean }

/** the saved patches as the game draws them */
export function patchesIn(list: readonly GrassPatchRec[] | undefined): GrassPatchIn[] {
  return (list ?? []).filter((p) => Array.isArray(p.ring) && Array.isArray(p.orig))
    .map((p) => ({ ring: p.ring, orig: p.orig, rec: grassOf(p.rec), cover: Math.min(1, Math.max(0, Number(p.fullness ?? 0.8))), hidden: !!p.hidden, road: p.kind === 4, edge: p.edge }));
}

/** a ring's area (m²) */
export function ringArea(q: readonly GPt[]): number {
  let a = 0;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) a += (q[j][0] + q[i][0]) * (q[j][1] - q[i][1]);
  return Math.abs(a) / 2;
}

/** The ground classes the grass patches make (src/render/groundPaint.ts overlay: the ground's grass colour, its texture
 *  and the blades follow them): where a patch was picked, the cells whose ground grew grass become bare earth; inside its
 *  outline now, its kind's grass (forest floor, wetland, or grass, or the sparse class for a thin patch), on any ground
 *  but water. A hidden patch is bare. A patch with a sharp edge is drawn by its outline (src/render/turfMap.ts): its
 *  cells are only those well inside, so that their blended borders stay within it. Cells (10 m) by their middles;
 *  `baseOf` the pipeline's class of a cell, the grid `w` x `h` from its west and north edges (local m). The rings are
 *  filled in Rust (wasm/accra-ground turf.rs ring_cells) as runs; the classes are looked up here, for the grid (20 MB)
 *  is the page's and only the cells under the patches are read. */
export function patchCells(list: readonly GrassPatchIn[], kinds: readonly number[], baseOf: (o: number) => number, w: number, h: number, x0: number, y1: number, cell = 10): Map<number, number> {
  const out = new Map<number, number>();
  const BARE = 1, GROWS = new Set([2, 3, 4, 6]), WATER = 9, n = list.length;
  const { pts, start } = ringsFlat([...list.map((p) => p.orig), ...list.map((p) => p.ring)]);
  const runs = groundApi().ring_cells(pts, start, Float64Array.from({ length: 2 * n }, (_, k) => (k >= n && sharpPatch(list[k - n]) ? SHARP_IN : 0)), w, h, x0, y1, cell);
  for (let r = 0; r < runs.length; r += 3) {
    const k = runs[r + 2] - n;
    if (k < 0) { for (let o = runs[r], e = o + runs[r + 1]; o < e; o++) if (GROWS.has(baseOf(o) & 15)) out.set(o, BARE); continue; }
    const p = list[k], kind = kinds[k] ?? 1, c = p.hidden ? BARE : kind === 2 ? 3 : kind === 3 ? 6 : p.cover >= 0.6 ? 2 : p.cover >= 0.2 ? 4 : BARE;
    for (let o = runs[r], e = o + runs[r + 1]; o < e; o++) { const b = baseOf(o) & 15; if (b !== WATER && !(p.hidden && !GROWS.has(b))) out.set(o, c); }
  }
  return out;
}
/** how far inside a sharp outline a cell's middle lies before its class is the patch's (m: a cell's blend and its jitter) */
const SHARP_IN = 18;
/** a patch's edge in words, from its nodes' levels */
export function edgeText(levels: readonly number[]): string {
  const lo = Math.min(...levels), hi = Math.max(...levels), pc = (v: number) => `${Math.round(v * 100)}%`;
  if (!(hi > 0)) return 'natural';
  if (lo === hi) return hi === 1 ? 'sharp all round' : `${pc(hi)} sharp all round`;
  const some = levels.filter((v) => v > 0);
  return `${Math.min(...some) === 1 ? 'sharp' : some.every((v) => v === some[0]) ? `${pc(some[0])} sharp` : `${pc(Math.min(...some))} to ${pc(hi)} sharp`} at ${some.length} of ${levels.length} nodes`;
}
/** whether any of a patch's edge is sharp: then the turf map draws its ground, not the classes */
export const sharpPatch = (p: GrassPatchIn): boolean => !p.hidden && p.ring.length >= 3 && !!p.edge?.some((k) => k > 0);
/** whether the ground needs the turf map (src/render/turfMap.ts) for these: a sharp edge, mowing, or withering or a season
 *  that is not All grass's. With none its code is not in the ground's shader, nor the sharp edges' in the blades' (they
 *  cost 0.15 ms a frame on Medium and 3.5 ms on Ultra where nothing used them, 20 Dec 2026) */
export const mapNeeded = (list: readonly GrassPatchIn[], allWithered: boolean): boolean =>
  list.some((p) => !p.hidden && p.ring.length >= 3 && (allWithered || sharpPatch(p) || p.rec.mow.on || p.rec.wither.amount > 0 || p.rec.season !== null));
/** rings one after another, as the Rust takes them: x, y, and where each begins (and the end) */
export function ringsFlat(rings: readonly (readonly GPt[])[]): { pts: Float64Array; start: Uint32Array } {
  const start = new Uint32Array(rings.length + 1);
  rings.forEach((r, k) => { start[k + 1] = start[k] + r.length; });
  const pts = new Float64Array(start[rings.length] * 2);
  rings.forEach((r, k) => r.forEach(([x, y], i) => { pts[(start[k] + i) * 2] = x; pts[(start[k] + i) * 2 + 1] = y; }));
  return { pts, start };
}
/** how sharp each node's edge is carried through a reshape of its ring (wasm/accra-ground turf.rs carry_edges) */
export function carryEdges(old: readonly GPt[], levels: readonly number[] | undefined, next: readonly GPt[]): number[] | undefined {
  if (!levels?.some((k) => k > 0)) return undefined;
  return Array.from(groundApi().carry_edges(ringsFlat([old]).pts, Float64Array.from(old, (_p, i) => edgeLevel(levels[i])), ringsFlat([next]).pts), edgeLevel);
}
