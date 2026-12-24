// The Sea's named parts (docs/research/sea-shore/06-editable.md, "The Sea in Entities"; Kobina, 22 Dec 2026: "I want to be
// able to hide the individiual parts (top, underwater, animals, plants, bed items; all well names) and inspect"): the list
// of them, which are shown now, and each kind's own numbers. Read by what draws them (gpuocean's host and composite, the
// GLSL sea, the terrain's sea bed, the sea life's drawer and its worker's request) and written by the game from
// world.json `seaParts` and by the editor's Sea rows (src/editor/modules/seaParts.tsx).
//
// `seaShow` is one record, made once and changed in place: a reader takes its field as it draws, so a part turned off
// costs a test and nothing else, and nothing has to be told. `version` goes up with every change, for the readers that
// keep something made from it (the sea life's choice of plants and fish).
import type { SeaKindRec, SeaPartsRec } from '../../data/worldEdits';
import { FISH, FISH_INDEX, PLANTS, PLANT_INDEX } from '../seaLife/species';

export interface SeaPart {
  id: string;
  /** what he would call it */
  name: string;
  /** the part it is in (null: the Sea itself) */
  parent: string | null;
  icon: string;
  /** what it is, in a line */
  what: string;
  /** a kind of plant or rock (PLANTS' index), or of animal (FISH's) */
  plant?: number;
  fish?: number;
}

/** the Sea's own row, which every part is under */
export const SEA = 'sea';
export const FISH_PART = 'sea:fish:', PLANT_PART = 'sea:plant:';

/** the bed's rocks among PLANTS (the rest grow) */
const ROCKS = ['rock', 'outcrop', 'ledge', 'boulders'];
const ROCK_NAMES: Record<string, string> = { rock: 'Reef rocks', outcrop: 'Rock outcrops', ledge: 'Rock ledges', boulders: 'Boulder piles' };
/** the plants in the order they are met going down */
const GROWS = ['seagrass', 'sargassum', 'ulva', 'seafan', 'seawhip', 'sponge', 'spongeLobe', 'tapegrass'];
const ROCK_WHAT: Record<string, string> = {
  rock: 'Single rocks lying among the plants.', outcrop: 'Layered sandstone standing out of the bed, 3 to 15 m long.',
  ledge: 'Flat shelves of rock with a step at the edge.', boulders: 'Heaps of rounded stones.',
};

const kindOf = (k: number, parent: string, name: string, icon: string, what: string): SeaPart => ({ id: PLANT_PART + PLANTS[k].id, name, parent, icon, what, plant: k });

export const SEA_PARTS: readonly SeaPart[] = [
  { id: 'sea:surface', name: 'Surface', parent: SEA, icon: 'water', what: 'The top of the sea. Hidden, the bed shows dry where the water was.' },
  { id: 'sea:water', name: 'Water', parent: 'sea:surface', icon: 'water', what: 'The water itself: its waves, its colour, and the bed seen through it.' },
  { id: 'sea:foam', name: 'Foam', parent: 'sea:surface', icon: 'sea.foam', what: 'White water: breaking waves, the wash on the sand, the lace it leaves.' },
  { id: 'sea:reflections', name: 'Reflections', parent: 'sea:surface', icon: 'sea.reflections', what: 'What the surface mirrors: the sky, the sun’s glitter, the city and the boats.' },
  { id: 'sea:underwater', name: 'Underwater', parent: SEA, icon: 'sea.under', what: 'How it looks with the camera in the water. Hidden, the water is clear as air from inside.' },
  { id: 'sea:haze', name: 'Haze and colour', parent: 'sea:underwater', icon: 'sea.haze', what: 'The blue-green the water turns things, thicker with distance.' },
  { id: 'sea:shafts', name: 'Sun shafts', parent: 'sea:underwater', icon: 'sea.shafts', what: 'Beams of sunlight coming down through the waves.' },
  { id: 'sea:specks', name: 'Drifting specks', parent: 'sea:underwater', icon: 'sea.specks', what: 'Plankton and grains hanging in the water near the camera.' },
  { id: 'sea:animals', name: 'Sea animals', parent: SEA, icon: 'sea.fish', what: 'Every fish and shark in the sea, the lagoons and the lake.' },
  ...FISH.map((f, i): SeaPart => ({
    id: FISH_PART + f.id, name: f.name, parent: 'sea:animals', icon: 'sea.fish', fish: i,
    what: `${f.water === 1 ? 'Lagoons, the lake and rivers' : f.water === 2 ? 'The sea and the lagoons' : 'The sea'}, ${f.habit === 'solitary' ? 'alone' : f.habit === 'bottom' ? 'a few by the bed' : f.habit === 'school' ? 'in fast schools' : f.habit === 'group' ? 'a few together' : 'in shoals'}.`,
  })),
  { id: 'sea:hunts', name: 'Hunts', parent: 'sea:animals', icon: 'sea.hunts', what: 'A shark, marlin or tuna driving through a ball of small fish.' },
  { id: 'sea:plants', name: 'Sea plants', parent: SEA, icon: 'sea.plant', what: 'Everything that grows on the bed and the rocks.' },
  ...GROWS.map((id) => kindOf(PLANT_INDEX[id], 'sea:plants', PLANTS[PLANT_INDEX[id]].name, 'sea.plant',
    `${PLANTS[PLANT_INDEX[id]].water === 1 ? 'Lagoons, the lake and rivers' : 'The sea'}, ${PLANTS[PLANT_INDEX[id]].rock > 0.5 ? 'on rock' : 'on sand'}.`)),
  { id: 'sea:items', name: 'Sea bed items', parent: SEA, icon: 'sea.rock', what: 'What lies on the bed.' },
  ...ROCKS.map((id) => kindOf(PLANT_INDEX[id], 'sea:items', ROCK_NAMES[id], 'sea.rock', ROCK_WHAT[id])),
  { id: 'sea:bed', name: 'Sea bed', parent: SEA, icon: 'sea.bed', what: 'The ground under the water: its shape and its sand. Hidden, the underside of the waves shows.' },
];
export const SEA_PART: ReadonlyMap<string, SeaPart> = new Map(SEA_PARTS.map((p) => [p.id, p]));
/** a kind (it has numbers of its own, and can be deleted and brought back) */
export const isKind = (p: SeaPart | undefined): boolean => !!p && (p.plant !== undefined || p.fish !== undefined);

/** what is shown now. The kinds are bits (PLANTS' and FISH's order) */
export const seaShow = {
  version: 0,
  water: true, foam: true, reflections: true,
  haze: true, shafts: true, specks: true,
  bed: true, hunts: true,
  /** the fish outside the hunts (out of the picture only while the hunts are inspected) */
  shoals: true,
  plants: (1 << PLANTS.length) - 1, fish: (1 << FISH.length) - 1,
  /** any of the surface (gpuocean draws a frame), any of the look from inside */
  surface: true, under: true,
  /** one part is being inspected: the rest is out of the picture, saved nowhere */
  solo: false,
};

let hidden: ReadonlySet<string> = new Set(), gone: ReadonlySet<string> = new Set(), solo: string | null = null;

/** whether a part shows: itself and every part it is in, or, while one is inspected, that one and what is in it */
function showing(id: string): boolean {
  if (gone.has(id)) return false;
  if (solo !== null) {
    for (let p: string | null = id; p; p = SEA_PART.get(p)?.parent ?? null) if (p === solo) return true;
    return false;
  }
  for (let p: string | null = id; p; p = p === SEA ? null : SEA_PART.get(p)?.parent ?? null) if (hidden.has(p)) return false;
  return true;
}

function refresh(): void {
  const s = seaShow;
  s.water = showing('sea:water'); s.foam = showing('sea:foam'); s.reflections = showing('sea:reflections');
  s.haze = showing('sea:haze'); s.shafts = showing('sea:shafts'); s.specks = showing('sea:specks');
  // (the water is seen with the bed through it, also alone)
  s.bed = showing('sea:bed') || solo === 'sea:surface' || solo === 'sea:water'; s.hunts = showing('sea:hunts');
  s.plants = 0; s.fish = 0;
  for (const p of SEA_PARTS) {
    if (p.plant !== undefined && showing(p.id)) s.plants |= 1 << p.plant;
    if (p.fish !== undefined && showing(p.id)) s.fish |= 1 << p.fish;
  }
  // (a hunt is made of fish: inspected alone it shows its own, all of them)
  s.shoals = solo !== 'sea:hunts';
  if (solo === 'sea:hunts') s.fish = (1 << FISH.length) - 1;
  s.surface = s.water || s.foam || s.reflections;
  s.under = s.haze || s.shafts;
  s.solo = solo !== null;
  s.version++;
}

const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((x) => b.has(x));

/** the parts whose eyes are shut, and the kinds deleted */
export function setSeaHidden(shut: Iterable<string>, deleted: Iterable<string>): void {
  const h = new Set(shut), g = new Set(deleted);
  if (same(h, hidden) && same(g, gone)) return;
  hidden = h; gone = g;
  refresh();
}

/** one part on its own (null: all as their eyes have them). Never saved */
export function setSeaSolo(id: string | null): void {
  if (id === solo) return;
  solo = id;
  refresh();
}

// ------------------------------------------------------------------ each kind's own numbers

/** a kind as it was made: how many (1), its size against its own (1), the depths it lives at, its colour (its own) */
export interface KindNumbers { many: number; size: number; depth: [number, number]; colour: string | null }
/** the depths a kind lives at as made (m of water): a plant's full range, a fish's */
export const kindDepth = (p: SeaPart): [number, number] => {
  const d = p.plant !== undefined ? PLANT_DEPTHS[p.plant] : FISH_DEPTHS[p.fish!];
  return [d[0], d[d.length - 1]];
};
// (kept apart from the tables, which the worker changes in place: src/gen/place/seaKinds.ts)
const PLANT_DEPTHS = PLANTS.map((p) => [...p.depth]), FISH_DEPTHS = FISH.map((f) => [...f.depth]);

export function kindNumbers(p: SeaPart, r: SeaKindRec | undefined): KindNumbers {
  return { many: r?.many ?? 1, size: r?.size ?? 1, depth: r?.depth ?? kindDepth(p), colour: r?.colour ?? null };
}

/** the saved choice into force (the game as it starts, and the editor's rows as they change): what is hidden and
 *  deleted now, and the kinds' numbers for the worker */
export function applySeaParts(rec: SeaPartsRec | undefined): void {
  setSeaHidden(rec?.hidden ?? [], rec?.gone ?? []);
}

/** a kind's part from its table's id */
export const plantPart = (id: string): SeaPart | undefined => (id in PLANT_INDEX ? SEA_PART.get(PLANT_PART + id) : undefined);
export const fishPart = (id: string): SeaPart | undefined => (id in FISH_INDEX ? SEA_PART.get(FISH_PART + id) : undefined);
