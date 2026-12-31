// The plants a project can stand (the Plants pack: src/player/packs/plants.ts), which are not the city's deal of species and tones but a list
// of ready plants, each a kind by name, and trees of somebody's own made with Eden Tree (world.json `trees`). Only kinds whose pictures may be
// passed on are in it (ATTRIBUTION.md): the coloured leaves, the orange, the bananas and every flower head are the city's alone, and
// tools/veg/ownpack.py takes them out of the pictures this pack carries (public/veg/own).
import { sized, vegModelOf, VEG_SPECIES_H } from './dealt';
import { VEG_TREE_GEO, VEG_TREE_KINDS, VEG_TREE_MODELS } from './eden.gen';
import { SHRUB_KINDS, SHRUB_NAMES } from './shrubs';
import { VEG_HT, VEG_S0, VEG_SSTEP } from './species';
import type { TreeOpts } from './treeOpts';

/** a tree of somebody's own: `like` the ready kind whose leaves and bark it wears, how tall it is grown (m), its Eden Tree options, and a tint
 *  over its leaves and its bark (#rrggbb; none: white, as they are) */
export interface OwnTree { id: string; name: string; like: string; metres: number; opts: TreeOpts; leaf?: string; bark?: string }
/** one of the plants a project can place: what a planted one says (src/data/worldEdits.ts PlantEdit), and the size it is put down at */
export interface Plant { id: string; name: string; group: 'Trees' | 'Palms' | 'Shrubs' | 'Your own'; sp: number; tree?: string; kind?: number; k: number }

const TREES = ['neem', 'almond', 'ceiba', 'flamboyant', 'raintree', 'mango', 'broadleaf', 'ash', 'aspen', 'oak', 'pine', 'bush1', 'bush2', 'bush3'], OUT = new Set(['plantain', 'banana']);
const SHRUB = 5, PALMS = [[6, 'Coconut palm'], [7, 'Royal palm']] as const;
/** the size step at which a plant of species `sp` is `metres` tall */
export const stepFor = (metres: number, sp = 0): number => Math.max(0, Math.min(31, Math.round(Math.log(metres / VEG_SPECIES_H[sp] / VEG_S0) / Math.log(VEG_SSTEP))));
const metresOf = (id: string): number => { const m = VEG_TREE_KINDS.find((k) => k.id === id)!.metres; return m[3] ?? m[0]; };
export const READY: readonly Plant[] = [
  ...TREES.map((id): Plant => ({ id, name: VEG_TREE_KINDS.find((k) => k.id === id)!.label, group: id.startsWith('bush') ? 'Shrubs' : 'Trees', sp: 0, tree: id, k: stepFor(metresOf(id)) })),
  ...PALMS.map(([sp, name]): Plant => ({ id: `palm${sp}`, name, group: 'Palms', sp, k: stepFor(VEG_SPECIES_H[sp] * 0.8, sp) })),
  ...SHRUB_KINDS.flatMap((id, i): Plant[] => (OUT.has(id) ? [] : [{ id, name: SHRUB_NAMES[i], group: 'Shrubs', sp: SHRUB, kind: i, k: 8 }])),
];
export const ownKey = (id: string): string => `own:${id}`;
export const plantsOf = (own: readonly OwnTree[] = []): Plant[] => [...READY, ...own.map((t): Plant => ({ id: ownKey(t.id), name: t.name, group: 'Your own', sp: 0, tree: ownKey(t.id), k: stepFor(t.metres) }))];

/** the models no plant of a project is dealt (the kinds left out), whose places its own trees take */
export const OWN_SLOTS: readonly number[] = VEG_TREE_MODELS.flatMap((m, i) => (['colour', 'orange'].includes(VEG_TREE_KINDS[m.kind]?.id) ? [i] : []));

/** an own tree's measures at scale 1, as it was last grown (the crown, for a click on it and the box round it) */
export type Measures = Pick<(typeof VEG_TREE_GEO)[number], 'height' | 'trunk' | 'centre' | 'radii'>;
export const grownAs = new Map<string, Measures>();
/** a planted tree of a kind by name, as the worker deals it: its measures and its scale (src/veg/dealt.ts vegTreeAt has the others) */
export function treeByName(tree: string, sp: number, k: number, hc: number): { geo: Measures; scale: number } {
  const s = VEG_S0 * Math.pow(VEG_SSTEP, k & 31), hp = VEG_SPECIES_H[sp] * s * (VEG_HT[hc & 3] ?? 1), i = VEG_TREE_KINDS.findIndex((t) => t.id === tree);
  if (i >= 0) { const { model, scale } = vegModelOf(sized(i, 0, hp, s)); return { geo: VEG_TREE_GEO[VEG_TREE_MODELS[model].geo], scale }; }
  const geo = grownAs.get(tree) ?? VEG_TREE_GEO[0]; return { geo, scale: Math.max(0.05, Math.min(3, hp / geo.height)) };
}
