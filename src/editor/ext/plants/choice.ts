// What can be planted where the city's species are not: a project's list (src/veg/own.ts), given by its Plants pack (src/editor/blank/packs.ts).
// None in the city, whose plants are a species, a tone and a deal of their own. A tool's `plantSpecies` is a place in this list where there is one.
import { useEditor } from '@sculptor/state/store';
import { useTools } from '../../tools';
import { SHRUB_SP } from '../../../veg/shrubs';
import type { Plant } from '../../../veg/own';

let list: (() => readonly Plant[]) | null = null;
export const setChoices = (f: () => readonly Plant[]): void => { list = f; };
export const choices = (): readonly Plant[] | null => list?.() ?? null;
/** what a planted one is of the list */
export const choiceOf = (r: { sp: number; tree?: string; kind?: number }): Plant | undefined => choices()?.find((c) => c.sp === r.sp && (r.sp === SHRUB_SP ? c.kind === (r.kind ?? 4) : c.tree === r.tree));
/** the tools have this one in hand, at the size it is by itself */
export function take(i: number): void { const c = choices()?.[i]; useTools.getState().set(c ? { plantSpecies: i, plantSize: c.k } : { plantSpecies: i }); }
/** the kinds painted as a mix: the broad-leaved trees */
export const MIXED = ['neem', 'almond', 'flamboyant', 'raintree', 'mango', 'broadleaf'];
/** a planted one is made another of the list, at that one's own size: one undo step */
export function become(id: string, c: Plant, label = 'Plant'): void {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e) return;
  s.pushHistory(label);
  s.updateEntity(id, { name: e.name === choiceOf(e.data as never)?.name ? c.name : e.name, data: { ...e.data, sp: c.sp, k: c.k, tree: c.tree, kind: c.kind, tone: 0 } });
}
