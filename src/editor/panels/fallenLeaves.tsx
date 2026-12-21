// The Leaves part of a plant's and a planted area's Properties (Kobina, 18 Dec 2026: "fall(en|ing) leaves should be
// something we can apply to plants/clusters of plants when we want. it should be controllable through the properties
// panes"): off, or on with what lies under them and what comes down. It goes to every plant and planted area picked, in
// one undo step: a cluster is whatever is selected. The leaves themselves: src/render/leaves.ts.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import type { PlantLeaves } from '../../data/worldEdits';
import { LEAF_DEFAULTS, LEAF_KINDS, LEAF_RANGES, leavesOn, type LeafField } from '../../veg/fallen';
import { worldOf } from '../accra';
import { host } from '../host';
import { isArea } from '../modules/vegAreas';
import { note, section, select, slider, toggle, type Items } from '../ui/panel/items';

const bears = (e: EntityBase | undefined): e is EntityBase => !!e && (e.kind === 'plant' || isArea(e));
/** the rows a change to `id` goes to: it, and the other plants and planted areas picked with it */
function targets(id: string): string[] {
  const s = useEditor.getState();
  return s.selectedIds.includes(id) ? s.selectedIds.filter((x) => bears(s.entities[x])) : [id];
}
/** their leaves changed by `f` (undefined: none), as one update; with `label` a step of its own, else the slider's */
function change(id: string, f: (l: PlantLeaves | undefined, e: EntityBase) => PlantLeaves | undefined, label?: string): void {
  if (label) useEditor.getState().pushHistory(label);
  for (const x of targets(id)) {
    const s = useEditor.getState(), e = s.entities[x];
    if (!bears(e)) continue;
    const { leaves, ...d } = e.data, n = f(leaves as PlantLeaves | undefined, e);
    s.updateEntity(x, { data: n ? { ...d, leaves: n } : d });
  }
}

const SLIDERS: [LeafField, string][] = [
  ['ground', 'On the ground'],
  ['vary', 'Differ from plant to plant'],
  ['fall', 'Falling a minute, each plant'],
  ['spread', 'Spread (of the crown)'],
  ['pile', 'Heaped up (m)'],
  ['green', 'Green ones'],
  ['dry', 'Dry ones'],
  ['rot', 'Rotting ones'],
];

/** sheds the road-side trees' default leaves with nothing set on it (Quality.leafTrees): a tree the generation gave a
 *  bed of them, standing by a road (wasm/accra-veg edits.rs default_beds) */
const byDefault = (e: EntityBase): boolean => {
  if (host().q.leafTrees <= 0 || host().q.leaves <= 0 || e.kind !== 'plant' || e.data.leaves) return false;
  const w = worldOf(e);
  return host().leavesAt(w.x, w.z);
};
/** what a plant's leaves become switched on or off: back to nothing set where that means the default ones, `{ off }` where
 *  a road-side tree's would still come */
const switched = (x: EntityBase, w: PlantLeaves | undefined, v: boolean, dflt: boolean): PlantLeaves | undefined => {
  const { off: _, ...rest } = w ?? {};
  if (v) return w && !w.off ? w : dflt ? (Object.keys(rest).length ? rest : undefined) : { ...leavesOn(), ...rest };
  return host().q.leafTrees > 0 ? { ...rest, off: true } : undefined;
};

export function leavesSection(e: EntityBase): Items[number] {
  const set = e.data.leaves as PlantLeaves | undefined, dflt = byDefault(e), on = set ? !set.off : dflt, n = targets(e.id).length;
  const l: PlantLeaves | undefined = on ? set ?? {} : undefined;
  return section('Fallen leaves', [
    toggle('Leaves under it, and falling', on, (v) => change(e.id, (w, x) => switched(x, w, v, x === e ? dflt : byDefault(x)), v ? 'Fallen leaves' : 'No fallen leaves')),
    on && dflt && note("A road-side tree's usual leaves.", { inline: true }),
    n > 1 && note(`Changes go to all ${n} picked.`, { inline: true }),
    host().q.leaves === 0 && note('Leaves are off on this quality.', { inline: true }),
    ...(l ? [
      select('Leaf', String(l.leaf ?? -1), [{ value: '-1', label: "The plant's own" }, ...LEAF_KINDS.map((k, i) => ({ value: String(i), label: k as string }))],
        (v) => change(e.id, (w) => { const { leaf: _, ...r } = w ?? {}; return +v < 0 ? r : { ...r, leaf: +v }; }, 'Leaf')),
      ...SLIDERS.map(([k, label]) => slider(label, l[k] ?? LEAF_DEFAULTS[k], LEAF_RANGES[k], (v) => change(e.id, (w, x) => (w && !w.off ? { ...w, [k]: v } : !w && (x === e ? dflt : byDefault(x)) ? { [k]: v } : w)), { history: 'Fallen leaves', key: `leaf-${k}` })),
    ] : []),
  ]);
}
