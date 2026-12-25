// What lives under the water: the plants of the bed and the fish over it, as they are off Accra (the Gulf of Guinea's
// rocky reefs and sand: seagrass on the shallow sand, sargassum and sea lettuce on the rocks near the surface, sea fans,
// sea whips and sponges deeper, outcrops, ledges and boulders of the coast's layered sandstone; no coral reefs and no
// kelp, which are not here) and in its lagoons, lake and rivers (tape grass; tilapia, the silver catfish, the mudfish).
// Shared by the place worker (the models, the layouts, the choice of what is drawn at what detail:
// src/render/seaLife/models.ts, src/gen/place/seaLife.ts, src/gen/place/seaAmbient.ts) and the page (src/render/seaLife).
//
// Two sources lay them out: the editor's Sea life areas (src/editor/modules/seaLife.tsx; each kind's share and each
// fish's shoals set by hand) and, everywhere else under the water, the ambient layer (Quality.seaAmbient): seeded rules
// per cell round the camera, by the bed's depth, its rocky patches and whether the water is the sea or inland.

export interface PlantKind {
  id: string; name: string;
  /** the depths it grows at (m under the surface): full between the middle two, none outside the ends */
  depth: [number, number, number, number];
  /** its height (m), smallest to largest (a formation's: its length, its model is a unit long) */
  size: [number, number];
  /** on rock (1), on sand (0), or either (0.5): where the bed's rocky patches are */
  rock: number;
  /** how much the water's surge moves it (0 a rock) */
  sway: number;
  /** its colours (one taken a plant, then varied a little) */
  colours: number[];
  /** the sea (0), inland water (1: the lagoons, Weija, the rivers), or either (2) */
  water: 0 | 1 | 2;
  /** a rock formation: drawn with the rock material, its levels of detail by its size (formationBands) */
  formation?: true;
  /** the ambient layer's share of it against the others where it suits the bed (areas set their own) */
  ambient: number;
}

export const PLANTS: PlantKind[] = [
  { id: 'seagrass', name: 'Seagrass', depth: [0.3, 0.8, 6, 10], size: [0.3, 0.65], rock: 0, sway: 1, colours: [0x4d7a2c, 0x66892f, 0x3f6a2a], water: 0, ambient: 1 },
  { id: 'sargassum', name: 'Sargassum', depth: [0.4, 1, 8, 14], size: [0.45, 1.2], rock: 0.85, sway: 0.9, colours: [0x8a6424, 0x7a5a1e, 0x96702c], water: 0, ambient: 0.8 },
  { id: 'ulva', name: 'Sea lettuce', depth: [0.2, 0.5, 4, 8], size: [0.12, 0.3], rock: 0.75, sway: 0.6, colours: [0x6cbd3c, 0x5aa834, 0x7fc844], water: 0, ambient: 0.5 },
  { id: 'seafan', name: 'Sea fan', depth: [2, 4, 30, 50], size: [0.5, 1.2], rock: 1, sway: 0.25, colours: [0x8a2f70, 0xd8742a, 0xdcb22e, 0xae3030], water: 0, ambient: 0.55 },
  { id: 'seawhip', name: 'Sea whip', depth: [2, 4, 30, 50], size: [0.5, 1.3], rock: 0.9, sway: 0.45, colours: [0xe2681e, 0xeec040, 0xc23a2a], water: 0, ambient: 0.45 },
  // (the Gulf's sponges are dull: orange, ochre, dull purple, brown)
  { id: 'sponge', name: 'Sponge', depth: [1.5, 3, 35, 60], size: [0.25, 0.8], rock: 0.9, sway: 0.03, colours: [0xb8642c, 0xa8823a, 0x5e3c58, 0x6e4a30, 0x9a5a34, 0x8c7a46], water: 0, ambient: 0.5 },
  { id: 'rock', name: 'Reef rock', depth: [0.3, 0.6, 200, 300], size: [0.5, 2.2], rock: 1, sway: 0, colours: [0x8a8474, 0x7c786c, 0x948a78], water: 2, ambient: 0.12 },
  // (Vallisneria: the ribbon-leaved weed of West Africa's fresh and brackish water, in meadows on soft beds)
  { id: 'tapegrass', name: 'Tape grass', depth: [0.25, 0.5, 3.5, 6], size: [0.45, 1.3], rock: 0, sway: 0.9, colours: [0x5f8a2e, 0x6f9a36, 0x4e7a28, 0x7a8a34], water: 1, ambient: 1 },
  // the rock formations: the coast's sandstone and quartzite in layers (Jamestown's and Labadi's reefs), on the bed
  { id: 'outcrop', name: 'Rock outcrop', depth: [1.2, 2.5, 400, 500], size: [3, 15], rock: 1, sway: 0, colours: [0x857c6c, 0x766f62, 0x8c8070, 0x6f6a60], water: 0, formation: true, ambient: 1 },
  { id: 'ledge', name: 'Rock ledge', depth: [2.5, 5, 400, 500], size: [4, 14], rock: 1, sway: 0, colours: [0x7e776a, 0x8a8172, 0x6e695e], water: 0, formation: true, ambient: 0.8 },
  { id: 'boulders', name: 'Boulder pile', depth: [0.6, 1.2, 400, 500], size: [2, 8], rock: 0.8, sway: 0, colours: [0x8a8474, 0x7a7466, 0x948a78, 0x6c675c], water: 2, formation: true, ambient: 0.9 },
  // (an encrusting sponge spread over the rock, a few chimneys)
  { id: 'spongeLobe', name: 'Encrusting sponge', depth: [2, 4, 40, 70], size: [0.3, 0.9], rock: 1, sway: 0, colours: [0xa8502a, 0x9c7a34, 0x5a3a54, 0x7a4e2c, 0xb0703a], water: 0, ambient: 0.4 },
];
export const PLANT_INDEX: Record<string, number> = Object.fromEntries(PLANTS.map((p, k) => [p.id, k]));

/** how a fish keeps company: a shoal of small fish, a school of fast ones, a few together by the bed, or alone */
export type Habit = 'shoal' | 'school' | 'group' | 'bottom' | 'solitary';

export interface FishKind {
  id: string; name: string;
  /** its length (m), smallest to largest */
  len: [number, number];
  /** a shoal's size against the editor's shoal size (the first's), and how far apart its fish keep (body lengths) */
  shoal: number; spacing: number;
  /** how fast it cruises (m/s), how far round its point it roams (m) */
  speed: number; wander: [number, number];
  /** the sea (0), inland water (1), either (2) */
  water: 0 | 1 | 2;
  habit: Habit;
  /** the depth of water it lives in (m, the bed's under the surface), and how high over the bed it swims (m: low,
   *  high; the high end is clipped by the surface) */
  depth: [number, number]; over: [number, number];
  /** a group's number of fish in the ambient layer (smallest, largest) */
  group: [number, number];
  /** how heavy it is: kg a cubic metre of its length (none: 10); null: none is caught with a rod */
  heavy?: number | null;
  /** it keeps just under the surface */
  surface?: true;
  /** it leaps out of the water: how high (m, the best of them), and how often a fish does (s) */
  leap?: [number, number];
}

export const FISH: FishKind[] = [
  { id: 'sardinella', name: 'Round sardinella', len: [0.16, 0.24], shoal: 1, spacing: 1.6, speed: 1.1, wander: [10, 22], water: 2, habit: 'shoal', depth: [3, 80], over: [1.5, 30], group: [60, 180] },
  { id: 'pandora', name: 'Red pandora', heavy: 14, len: [0.2, 0.32], shoal: 0.14, spacing: 3.5, speed: 0.55, wander: [6, 14], water: 0, habit: 'group', depth: [5, 70], over: [0.6, 3], group: [6, 16] },
  { id: 'trigger', name: 'Grey triggerfish', heavy: 18, len: [0.28, 0.42], shoal: 0.05, spacing: 5, speed: 0.35, wander: [4, 9], water: 0, habit: 'bottom', depth: [3, 45], over: [0.5, 2.5], group: [1, 4] },
  { id: 'tilapia', name: 'Blackchin tilapia', heavy: 17, len: [0.14, 0.24], shoal: 0.2, spacing: 3, speed: 0.45, wander: [5, 12], water: 2, habit: 'group', depth: [0.8, 12], over: [0.25, 1.5], group: [5, 14] },
  // (Sardinella maderensis, the flat sardinella: Ghana's other sardine, nearer the coast and in its brackish mouths)
  { id: 'maderensis', name: 'Madeiran sardinella', heavy: 10, len: [0.15, 0.25], shoal: 0.8, spacing: 1.6, speed: 1.0, wander: [8, 20], water: 0, habit: 'shoal', depth: [3, 40], over: [1.2, 20], group: [50, 150] },
  // ("tiger mackerel": Scomber colias, the Atlantic chub mackerel, whose back is barred with dark zigzags like a tiger's;
  // it schools in the Gulf of Guinea and is the mackerel Accra's cold stores sell)
  { id: 'mackerel', name: 'Chub mackerel ("tiger mackerel")', heavy: 9, len: [0.22, 0.36], shoal: 0.35, spacing: 2.2, speed: 1.4, wander: [12, 26], water: 0, habit: 'shoal', depth: [8, 120], over: [2, 40], group: [20, 70] },
  { id: 'tuna', name: 'Yellowfin tuna', heavy: 17, len: [0.8, 1.6], shoal: 0.07, spacing: 3, speed: 3.0, wander: [25, 50], water: 0, habit: 'school', depth: [25, 400], over: [4, 60], group: [5, 14] },
  // (Lutjanus agennes, the African red snapper, by the rocks)
  { id: 'snapper', name: 'African red snapper', heavy: 14, len: [0.35, 0.75], shoal: 0.04, spacing: 4, speed: 0.45, wander: [4, 10], water: 0, habit: 'bottom', depth: [8, 90], over: [0.6, 3.5], group: [1, 5] },
  // (Chrysichthys nigrodigitatus: the silver catfish of Ghana's lagoons and rivers)
  { id: 'catfish', name: 'Silver catfish', heavy: null, len: [0.25, 0.5], shoal: 0.04, spacing: 4, speed: 0.3, wander: [3, 8], water: 1, habit: 'bottom', depth: [0.6, 20], over: [0.12, 0.6], group: [2, 6] },
  // ("mudfish": Clarias, the African mud catfish, which breathes air and lives in the mud of swamps and lagoons)
  { id: 'mudfish', name: 'Mudfish (mud catfish)', heavy: null, len: [0.35, 0.8], shoal: 0.02, spacing: 5, speed: 0.25, wander: [2, 6], water: 1, habit: 'bottom', depth: [0.5, 15], over: [0.08, 0.35], group: [1, 3] },
  { id: 'white', name: 'Great white shark', heavy: null, len: [3.2, 4.8], shoal: 0, spacing: 6, speed: 1.4, wander: [30, 60], water: 0, habit: 'solitary', depth: [20, 400], over: [3, 40], group: [1, 1] },
  { id: 'hammerhead', name: 'Scalloped hammerhead', heavy: null, len: [2.0, 3.2], shoal: 0.03, spacing: 3.5, speed: 1.2, wander: [25, 45], water: 0, habit: 'school', depth: [20, 400], over: [4, 40], group: [1, 7] },
  { id: 'marlin', name: 'Blue marlin', heavy: null, len: [2.4, 3.6], shoal: 0, spacing: 6, speed: 1.8, wander: [35, 60], water: 0, habit: 'solitary', depth: [40, 400], over: [6, 60], group: [1, 1] },
  // from here the fish the kit brought (25 Dec 2026), after the older ones: an area's shoals are saved in this order (docs/worklog/fish-session.md
  // says which of the kit's each is, how near, and where each is known to live off Ghana)
  // (Engraulis encrasicolus, the "Keta schoolboys", in the thickest shoals of the coast)
  { id: 'anchovy', name: 'Anchovy (Keta schoolboys)', heavy: 7, len: [0.09, 0.14], shoal: 1.1, spacing: 1.7, speed: 0.6, wander: [8, 18], water: 0, habit: 'shoal', depth: [3, 60], over: [1.2, 25], group: [80, 200] },
  // (Ethmalosa fimbriata, of the lagoons and the river mouths)
  { id: 'bonga', name: 'Bonga shad', len: [0.2, 0.32], shoal: 0.4, spacing: 2, speed: 0.7, wander: [6, 16], water: 2, habit: 'shoal', depth: [1.4, 25], over: [0.4, 8], group: [20, 60] },
  { id: 'horsemackerel', name: 'Horse mackerel', heavy: 9, len: [0.18, 0.32], shoal: 0.5, spacing: 2, speed: 1.0, wander: [10, 22], water: 0, habit: 'shoal', depth: [10, 120], over: [1.5, 25], group: [30, 90] },
  { id: 'jack', name: 'Crevalle jack', heavy: 14, len: [0.4, 0.85], shoal: 0.08, spacing: 2.6, speed: 1.5, wander: [14, 30], water: 0, habit: 'school', depth: [4, 100], over: [1.5, 20], group: [6, 20] },
  { id: 'skipjack', name: 'Skipjack tuna', heavy: 16, len: [0.4, 0.7], shoal: 0.12, spacing: 2.6, speed: 2.2, wander: [20, 45], water: 0, habit: 'school', depth: [25, 400], over: [5, 80], group: [10, 30] },
  { id: 'barracuda', name: 'Barracuda', heavy: 6, len: [0.35, 0.8], shoal: 0.08, spacing: 2.4, speed: 0.6, wander: [8, 20], water: 0, habit: 'school', depth: [4, 80], over: [1.5, 15], group: [5, 25] },
  // (Trichiurus lepturus, the ribbonfish: at rest it stands on its tail)
  { id: 'cutlassfish', name: 'Cutlassfish (ribbonfish)', heavy: 0.9, len: [0.6, 1.1], shoal: 0.05, spacing: 1.2, speed: 0.12, wander: [3, 7], water: 0, habit: 'group', depth: [12, 120], over: [1, 12], group: [4, 14] },
  // (Pseudotolithus: the cassava fish)
  { id: 'croaker', name: 'Cassava fish (croaker)', len: [0.25, 0.5], shoal: 0.1, spacing: 3, speed: 0.35, wander: [4, 11], water: 0, habit: 'bottom', depth: [3, 60], over: [0.3, 1.6], group: [4, 14] },
  { id: 'spanishmackerel', name: 'West African Spanish mackerel', heavy: 7, len: [0.45, 0.8], shoal: 0.08, spacing: 3, speed: 1.8, wander: [16, 36], water: 0, habit: 'school', depth: [8, 100], over: [3, 30], group: [4, 14] },
  { id: 'dolphinfish', name: 'Dolphinfish (dorado)', heavy: 7, len: [0.6, 1.2], shoal: 0.03, spacing: 3, speed: 1.6, wander: [16, 36], water: 0, habit: 'school', depth: [25, 400], over: [15, 200], group: [2, 7], surface: true, leap: [1.2, 80] },
  // (Mugil cephalus, of the shallows, the harbours and the lagoons: the one that leaps)
  { id: 'mullet', name: 'Grey mullet', heavy: 11, len: [0.25, 0.5], shoal: 0.18, spacing: 2.4, speed: 0.6, wander: [6, 16], water: 2, habit: 'group', depth: [0.9, 14], over: [0.3, 5], group: [6, 24], leap: [0.75, 50] },
  { id: 'grouper', name: 'Dusky grouper', heavy: 14, len: [0.5, 1.0], shoal: 0.01, spacing: 5, speed: 0.25, wander: [2, 6], water: 0, habit: 'bottom', depth: [8, 120], over: [0.4, 2], group: [1, 2] },
  { id: 'grunt', name: 'Burrito (bigeye grunt)', heavy: 13, len: [0.14, 0.24], shoal: 0.35, spacing: 2.4, speed: 0.45, wander: [5, 13], water: 0, habit: 'group', depth: [6, 80], over: [0.5, 4], group: [12, 40] },
  { id: 'amberjack', name: 'Greater amberjack', heavy: 12, len: [0.6, 1.2], shoal: 0.03, spacing: 3, speed: 1.4, wander: [14, 30], water: 0, habit: 'school', depth: [18, 200], over: [2, 20], group: [2, 8] },
  { id: 'halfbeak', name: 'Halfbeak', heavy: 4, len: [0.2, 0.32], shoal: 0.2, spacing: 2.6, speed: 0.8, wander: [8, 18], water: 0, habit: 'school', depth: [2, 400], over: [1, 400], group: [8, 26], surface: true, leap: [0.35, 70] },
  { id: 'porcupine', name: 'Porcupinefish', heavy: 28, len: [0.2, 0.4], shoal: 0.01, spacing: 5, speed: 0.2, wander: [2, 6], water: 0, habit: 'bottom', depth: [3, 50], over: [0.4, 2], group: [1, 2] },
  { id: 'parrotfish', name: 'Guinean parrotfish', heavy: 17, len: [0.3, 0.5], shoal: 0.04, spacing: 3.5, speed: 0.45, wander: [4, 10], water: 0, habit: 'group', depth: [3, 35], over: [0.5, 2.5], group: [2, 8] },
  { id: 'chromis', name: 'Chromis', heavy: 17, len: [0.07, 0.12], shoal: 0.3, spacing: 3, speed: 0.22, wander: [2, 5], water: 0, habit: 'group', depth: [3, 45], over: [0.6, 3], group: [14, 50] },
];
export const FISH_INDEX: Record<string, number> = Object.fromEntries(FISH.map((f, k) => [f.id, k]));
/** the predators of a chase, and the bait it hunts (FISH ids) */
export const PREDATORS = ['white', 'hammerhead', 'marlin', 'tuna'] as const;
export const BAIT = ['sardinella', 'maderensis', 'mackerel'] as const;

/** a plant drawn: x, y, z (three.js), where it has faded out (m from the camera), its height (mm, whole) and turn (the
 *  fraction of a turn), its stretch (height against width), its level and its sway's phase (whole and fraction), its
 *  colour (24 bits as a float). Laid out (the worker's own), the fourth is its turn and the fifth its height in m */
export const SEA_INST = 8;
/** the way the water's surge swings (three.js x, z: from the south-south-west towards the shore), shared by the sway and
 *  the sea fans, which grow square to it */
export const SURGE: [number, number] = [0.29, -0.96];
/** how far each kind is drawn, as a share of the draw range (the small ones end sooner; formations to the end) */
export const REACH = PLANTS.map((p) => (p.formation ? 1 : Math.min(1, Math.max(0.45, (p.size[0] + p.size[1]) / 2 / 0.9))));
/** the share of the plants still drawn at the end of a kind's reach (they thin out from the near level's end) */
export const THIN_END = 0.3;
/** a fish: its group's path (centre x, y, z, radius; turn rate, phase, bob, its own length), its place in the group
 *  (forward, up, across, in m; and its own phase) and its part in a chase (the predators' rose: its reach, turn rate,
 *  phase, and a code: species + ROLE_AT x role (0 a shoal's or a lone fish, 1 bait in a ball, 2 a predator) + HUNTERS_AT x how
 *  many predators: life.rs `code`). Bait: the third is its angle round the ball, the first its distance from the ball's axis; a predator's
 *  first is which of the predators it is. In a chase the bob is the predators' rise from below. Of a shoal's fish that leaps: where its water
 *  stands (inland), how high it goes (m; 0: it does not) and how often (s, less than 0 inland) */
export const FISH_INST = 16;
export const ROLE_AT = 64, HUNTERS_AT = 256;
export const ROLE_SHOAL = 0, ROLE_BAIT = 1, ROLE_PREDATOR = 2;

/** the plants' levels of detail: where each ends, as shares of the draw range (the last is the range), and the fade
 *  between two (also a share) */
export const PLANT_LODS = [0.16, 0.38, 1] as const;
export const PLANT_FADE = 0.06;
/** a formation's levels end at the larger of the plants' and so many times its length */
export const FORMATION_LODS = [1.6, 4] as const;
/** a formation's height against its length (its model's: models.ts outcrop, ledge, boulders; told to the kernel, seaAmbient.ts) */
export const FORMATION_HEIGHT: Record<string, number> = { outcrop: 0.42, ledge: 0.24, boulders: 0.45 };
/** a kind's levels of detail, and its rows in what the worker sends (life.rs SWUM) */
export const FISH_ROWS = 4;
/** the kit's: a level ends where the fish is so many pixels long on the screen. Each was made to look like the kit's own at this and at every
 *  smaller size (tools/fish/levels.mjs: at most half a pixel off) */
export const FISH_PX = [90, 28, 9] as const;
/** the fade between two levels, as a share of the distance the nearer one ends at; and at the end of the draw range */
export const FISH_FADE = 0.16;
export const FISH_END = 0.08;
/** and so many times its own size off, a plant's near and middle models are gone however near the plants' levels end (a loose rock's, whose
 *  corners show further: the second pair): a hand of sea lettuce is no bigger on the screen at 3 m than a sea fan is at 10, where that has
 *  long gone over. A fade is then no more of the way to its
 *  level's end than the near level's is (SIZE_FADE). Formations keep to their own (above) */
export const SIZE_LODS = [[14, 41], [5, 20]] as const;
export const SIZE_FADE = PLANT_FADE / PLANT_LODS[0];
/** the share of the plants drawn (Quality.seaLifeCap) each level may hold */
export const LOD_SHARE = [0.12, 0.33, 0.55] as const;
/** the loose rock: in the formations' stone, its levels of detail by its size */
export const LOOSE = PLANTS.map((p) => p.id === 'rock');

/** the ambient layer's cells (m): plants and formations, and fish (their groups roam further) */
export const AMB_CELL = 32;
export const AMB_FISH_CELL = 128;
/** plants a 100 m² of the most suitable bed in the ambient layer at Quality.seaAmbient 1 */
export const AMB_DENSITY = 70;

/** how many numbers stand before the rows in what the place worker sends (life.rs HEAD): the rows' lengths */
export const LIFE_HEAD = 192;
/** the most plants of a kind at a level (instances), of `cap` drawn in all (Quality.seaLifeCap): the worker thins a row to it, evenly, so
 *  nothing of one is ever cut off at a distance */
export const plantRoom = (cap: number, lod: number): number => Math.max(1, Math.floor(cap * LOD_SHARE[lod]));
