// What is in and about a dumpster, home bin, drum bin or refuse heap: a section of its Properties, the same for one placed
// from the library (src/editor/panels/asset.tsx) and for one of the city's own (src/editor/panels/cityBin.tsx). Kobina, 18
// Dec 2026: "can I place the dumpster, manually and set: if trash should be in it? if trash should be around it? if flies
// should be present? if roaches should be present? I want to be able to manually control these things", then "trash filled
// home bins with controls as well". Each is the thing's own, drawn by src/render/refuse.ts; the flies' buzz goes with them.
import { note, section, select, toggle, type Items } from '../ui/panel/items';
import { wasteDiff, wasteOf, wasteSwitches, type WasteSwitch } from '../../render/gameProps';
import type { WasteSet } from '../../data/worldEdits';

const LABEL: Record<WasteSwitch, string> = { trash: 'Trash in it', litter: 'Trash around it', flies: 'Flies', roaches: 'Roaches' };

/** the section for a thing that is `asset` in the library, comes as `variant` and is set as `set`; `put` keeps what is then
 *  not as it comes (undefined: all of it as it comes). Null when it is not one of them */
export function wasteItems(asset: string, variant: number, set: WasteSet | undefined, put: (next: WasteSet | undefined, label: string) => void): Items | null {
  const has = wasteSwitches(asset);
  if (!has.length) return null;
  const now = { ...wasteOf(variant), ...set };
  const to = (c: WasteSet, label: string) => put(wasteDiff(variant, { ...now, ...c }), label);
  return [section('Trash and pests', [
    ...has.flatMap((k) => [toggle(LABEL[k], now[k], (on) => to({ [k]: on }, LABEL[k])), k === 'litter' && now.litter && select('Trash lies', now.behind ? 'behind' : 'front',
      [{ value: 'front', label: 'In front' }, { value: 'behind', label: 'Behind' }], (v) => to({ behind: v === 'behind' }, 'Trash side'))]),
    has.includes('flies') && note('The buzzing goes with the flies. Flies and roaches show close up, on High and Ultra.'),
  ])];
}
