// The grass's settings (Kobina, 9 Nov 2026: "I can control the grass ... in the properties pane: how close I get (in tiers
// / or like LODs) and how dense", bumpy heights, new growth, varieties, the plants and flowers that grow in grassy places).
// One record for all the city's grass (the editor's Grass group, its "All grass" row: src/editor/modules/grass.tsx),
// saved in world.json `grass`; none saved: the defaults below. The quality preset caps what it may cost
// (Quality.grassBlades: blades a square metre at most; grassBladeR: how far blades reach; grassPlants: how far plants
// reach), so a setting never takes a preset past its budget: what is asked beyond a cap is drawn at the cap.
import type { Quality } from '../core/quality';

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
];
export const DEFAULT_KINDS = [0.25, 0.35, 0.1, 0.15, 0.15, 0];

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
  { name: 'Young palm', hint: 'An oil palm or coconut seedling: a few stiff fronds from the ground, no flowers',
    flowers: [], share: 0.15, h: [0.5, 1.2], patch: 30 },
];
export const DEFAULT_PLANTS = PLANT_KINDS.map((k) => k.share);

/** the defaults (High and Ultra draw them up to their caps) */
export function defaultGrass(): GrassRec {
  return {
    // (cover 2: Kobina, 9 Nov 2026, "Make it 2" after 4 and 2 side by side from 60 m up: about 40% less far off)
    density: 700, reach: 350, cover: 2,
    height: 1, bumpiness: 0.55, young: { on: true, density: 160 }, kinds: [...DEFAULT_KINDS],
    plants: { on: true, density: 0.12, flowers: true, mix: [...DEFAULT_PLANTS] }, wind: 1, season: null,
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
    height: num(r.height, d.height, 0.2, 3), bumpiness: num(r.bumpiness, d.bumpiness, 0, 1),
    young: { on: r.young?.on ?? d.young.on, density: num(r.young?.density, d.young.density, 0, 2000) },
    kinds: nums(r.kinds, DEFAULT_KINDS),
    plants: { on: r.plants?.on ?? d.plants.on, density: num(r.plants?.density, d.plants.density, 0, 2), flowers: r.plants?.flowers ?? d.plants.flowers, mix: nums(r.plants?.mix, DEFAULT_PLANTS) },
    wind: num(r.wind, d.wind, 0, 3), season: r.season === null || r.season === undefined ? null : num(r.season, 0.4, 0, 1),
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
