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
  /** its swimming: the body's wave (radians along its length), its tail's beat (rad/s at cruising speed) and that
   *  speed in body lengths a second (a faster fish beats faster) */
  swim: [number, number, number];
  /** a group's number of fish in the ambient layer (smallest, largest) */
  group: [number, number];
}

export const FISH: FishKind[] = [
  { id: 'sardinella', name: 'Round sardinella', len: [0.16, 0.24], shoal: 1, spacing: 1.6, speed: 1.1, wander: [10, 22], water: 2, habit: 'shoal', depth: [3, 80], over: [1.5, 30], swim: [5.5, 9, 5], group: [60, 180] },
  { id: 'pandora', name: 'Red pandora', len: [0.2, 0.32], shoal: 0.14, spacing: 3.5, speed: 0.55, wander: [6, 14], water: 0, habit: 'group', depth: [5, 70], over: [0.6, 3], swim: [5, 7, 2.2], group: [6, 16] },
  { id: 'trigger', name: 'Grey triggerfish', len: [0.28, 0.42], shoal: 0.05, spacing: 5, speed: 0.35, wander: [4, 9], water: 0, habit: 'bottom', depth: [3, 45], over: [0.5, 2.5], swim: [4, 5, 1], group: [1, 4] },
  { id: 'tilapia', name: 'Blackchin tilapia', len: [0.14, 0.24], shoal: 0.2, spacing: 3, speed: 0.45, wander: [5, 12], water: 2, habit: 'group', depth: [0.8, 12], over: [0.25, 1.5], swim: [5, 7, 2.5], group: [5, 14] },
  // (Sardinella maderensis, the flat sardinella: Ghana's other sardine, nearer the coast and in its brackish mouths)
  { id: 'maderensis', name: 'Madeiran sardinella', len: [0.15, 0.25], shoal: 0.8, spacing: 1.6, speed: 1.0, wander: [8, 20], water: 0, habit: 'shoal', depth: [3, 40], over: [1.2, 20], swim: [5.5, 9, 5], group: [50, 150] },
  // ("tiger mackerel": Scomber colias, the Atlantic chub mackerel, whose back is barred with dark zigzags like a tiger's;
  // it schools in the Gulf of Guinea and is the mackerel Accra's cold stores sell)
  { id: 'mackerel', name: 'Chub mackerel ("tiger mackerel")', len: [0.22, 0.36], shoal: 0.35, spacing: 2.2, speed: 1.4, wander: [12, 26], water: 0, habit: 'shoal', depth: [8, 120], over: [2, 40], swim: [4.5, 11, 4.5], group: [20, 70] },
  { id: 'tuna', name: 'Yellowfin tuna', len: [0.8, 1.6], shoal: 0.07, spacing: 3, speed: 3.0, wander: [25, 50], water: 0, habit: 'school', depth: [25, 400], over: [4, 60], swim: [3, 15, 2.6], group: [5, 14] },
  // (Lutjanus agennes, the African red snapper, by the rocks)
  { id: 'snapper', name: 'African red snapper', len: [0.35, 0.75], shoal: 0.04, spacing: 4, speed: 0.45, wander: [4, 10], water: 0, habit: 'bottom', depth: [8, 90], over: [0.6, 3.5], swim: [5, 6, 1], group: [1, 5] },
  // (Chrysichthys nigrodigitatus: the silver catfish of Ghana's lagoons and rivers)
  { id: 'catfish', name: 'Silver catfish', len: [0.25, 0.5], shoal: 0.04, spacing: 4, speed: 0.3, wander: [3, 8], water: 1, habit: 'bottom', depth: [0.6, 20], over: [0.12, 0.6], swim: [5.5, 5, 1], group: [2, 6] },
  // ("mudfish": Clarias, the African mud catfish, which breathes air and lives in the mud of swamps and lagoons)
  { id: 'mudfish', name: 'Mudfish (mud catfish)', len: [0.35, 0.8], shoal: 0.02, spacing: 5, speed: 0.25, wander: [2, 6], water: 1, habit: 'bottom', depth: [0.5, 15], over: [0.08, 0.35], swim: [9, 4.5, 0.6], group: [1, 3] },
  { id: 'white', name: 'Great white shark', len: [3.2, 4.8], shoal: 0, spacing: 6, speed: 1.4, wander: [30, 60], water: 0, habit: 'solitary', depth: [20, 400], over: [3, 40], swim: [4.5, 2.6, 0.35], group: [1, 1] },
  { id: 'hammerhead', name: 'Scalloped hammerhead', len: [2.0, 3.2], shoal: 0.03, spacing: 3.5, speed: 1.2, wander: [25, 45], water: 0, habit: 'school', depth: [20, 400], over: [4, 40], swim: [4.5, 3.2, 0.45], group: [1, 7] },
  { id: 'marlin', name: 'Blue marlin', len: [2.4, 3.6], shoal: 0, spacing: 6, speed: 1.8, wander: [35, 60], water: 0, habit: 'solitary', depth: [40, 400], over: [6, 60], swim: [3, 9, 0.6], group: [1, 1] },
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
 *  phase, and a code: species + 16 x role (0 a shoal's or a lone fish, 1 bait in a ball, 2 a predator) + 64 x how many
 *  predators). Bait: the third is its angle round the ball, the first its distance from the ball's axis; a predator's
 *  first is which of the predators it is. In a chase the bob is the predators' rise from below */
export const FISH_INST = 16;
export const ROLE_SHOAL = 0, ROLE_BAIT = 1, ROLE_PREDATOR = 2;

/** the plants' levels of detail: where each ends, as shares of the draw range (the last is the range), and the fade
 *  between two (also a share) */
export const PLANT_LODS = [0.16, 0.38, 1] as const;
export const PLANT_FADE = 0.06;
/** a formation's levels end at the larger of the plants' and so many times its length */
export const FORMATION_LODS = [1.6, 4] as const;
/** the fish's: near and far (the near one to at least FISH_NEAR_LEN of its own lengths) */
export const FISH_LODS = [0.22, 1] as const;
export const FISH_FADE = 0.08;
export const FISH_NEAR_LEN = 9;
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
export const LIFE_HEAD = 64;
/** the most plants of a kind at a level (instances), of `cap` drawn in all (Quality.seaLifeCap): the worker thins a row to it, evenly, so
 *  nothing of one is ever cut off at a distance */
export const plantRoom = (cap: number, lod: number): number => Math.max(1, Math.floor(cap * LOD_SHARE[lod]));
