// A drawn road's sides (and a bridge's road's) in its Properties: the Sides tab's Both, Left and Right
// (src/editor/panels/roadTabs.ts), each with switches for curb, footway, drain and plants, the settings of each that is on, and their order
// out from the road, dragged to reorder (Kobina, 16 Oct 2026). The model is src/roads/sides.ts; what the worker makes
// of the sides goes into the world edits in src/editor/modules/roadSides.tsx.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { drainSpecItems } from './drain';
import { note, select, slider, type Items } from '../ui/panel/items';
import { SPECIES_NAMES } from '../ext/plants/module';
import { DRAIN_DEFAULTS, DRAIN_KINDS, DRAIN_LABELS, type DrainKind } from '../../data/worldEdits';
import { VERGE_GROUNDS, VERGE_LABELS, readSides, sidesFromClay, type RoadSides, type VergeGround } from '../../roads/sides';
import { sidesTabs, type SidesModel } from './sideItems';

const KIND_OPTIONS = DRAIN_KINDS.map((k) => ({ value: k, label: DRAIN_LABELS[k] }));
const VERGE_OPTIONS = VERGE_GROUNDS.map((k) => ({ value: k, label: VERGE_LABELS[k] }));
/** (made when first drawn: the plants module is still loading when this one is) */
let speciesOptions: { value: string; label: string }[] | null = null;
const SPECIES_OPTIONS = () => (speciesOptions ??= SPECIES_NAMES.map((n, i) => ({ value: String(i), label: n })));

/** a road's sides now: its own, or Clay's furniture's as they would start */
const sidesOf = (e: EntityBase): RoadSides => readSides(e.data) ?? sidesFromClay(e.data);

/** a road entity's sides, with a drain and trees (`trees` false, a bridge's deck: a verge alone) */
function entitySides(e: EntityBase, trees: boolean): SidesModel {
  return {
    sides: () => sidesOf(useEditor.getState().entities[e.id] ?? e),
    write(sides, label) {
      const s = useEditor.getState(), cur = s.entities[e.id];
      if (!cur) return;
      if (label) s.pushHistory(label);
      s.updateEntity(e.id, { data: { ...cur.data, sides } });
    },
    drain: (s, set) => [
      select('Kind', s.drain.kind, KIND_OPTIONS, (v) => set((x) => ({ ...x, drain: { ...DRAIN_DEFAULTS[v as DrainKind] } }), 'Drain kind')),
      ...drainSpecItems(s.drain, (k, v, label) => set((x) => ({ ...x, drain: { ...x.drain, [k]: v } }), label), false),
    ],
    plants: {
      title: trees ? 'Plants' : 'Verge',
      items: (s, set) => [
        trees && select('Tree', String(s.plants.sp), SPECIES_OPTIONS(), (v) => set((x) => ({ ...x, plants: { ...x.plants, sp: Number(v) } }), 'Road trees')),
        trees && slider('Size', s.plants.k, [6, 30, 1], (v) => set((x) => ({ ...x, plants: { ...x.plants, k: Math.round(v) } }), null), { history: 'Road tree size' }),
        trees && slider('Spacing (m)', s.plants.every, [3, 40, 0.5], (v) => set((x) => ({ ...x, plants: { ...x.plants, every: v } }), null), { history: 'Road tree spacing' }),
        slider('Verge width (m)', s.plants.w, [0.6, 6, 0.1], (v) => set((x) => ({ ...x, plants: { ...x.plants, w: v } }), null), { history: 'Verge width' }),
        trees && slider('Variation', s.plants.jitter, [0, 1, 0.05], (v) => set((x) => ({ ...x, plants: { ...x.plants, jitter: v } }), null), { history: 'Road tree variation' }),
        select('Ground', s.plants.ground, VERGE_OPTIONS, (v) => set((x) => ({ ...x, plants: { ...x.plants, ground: v as VergeGround } }), 'Verge')),
      ],
      after: trees ? [] : [note('On a bridge a side\'s plants are its verge: no tree is planted on a deck.', { inline: true })],
    },
  };
}

/** a drawn road's or a bridge's sides, for their tabs (src/editor/panels/roadTabs.ts); `plants`: trees stand on them */
export function roadSides(e: EntityBase, plants = true): { both: Items; l: Items; r: Items; note?: Items } {
  return {
    ...sidesTabs(entitySides(e, plants)),
    note: e.data.sides ? undefined : [note("These are the road's kerbs, footways and planting as Clay laid them; change any of them here and its sides are set side by side from then on.", { inline: true })],
  };
}
