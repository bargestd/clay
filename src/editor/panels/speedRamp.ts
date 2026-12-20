// A speed ramp's own look in the editor (Kobina, 5 Dec 2026: "I should be able to set ramp height and width and slop
// steepness"): one set of sliders for a ramp on a city road (src/editor/panels/cityRoad.tsx, its edit's `bumps`) and on
// a drawn road (src/editor/panels/roads.tsx, its furniture's `speedRamps`). Unset is Ghana's usual ramp or the asphalt
// hump's (src/gen/roadKinds.ts TABLE, HUMP); the road worker lays it at run time (wasm/accra-gen/src/roads/ramps.rs), so a
// slider shows without a bake.
import { button, note, slider, type Items } from '../ui/panel/items';
import { HUMP, TABLE } from '../../gen/roadKinds';

/** a ramp's look as the edits keep it: its height (m), its top's width along the road (m; a hump's length), its slopes'
 *  steepness (rise over run), its width across the road (m); each unset where it is the style's own */
export interface RampLookEdit { high?: number; top?: number; slope?: number; across?: number }

const r1 = (v: number) => Math.round(v * 10) / 10;

/** the sliders for one ramp; `set` gets the change and an undo label (null while a slider moves) */
export function rampLookItems(look: RampLookEdit, hump: boolean, set: (patch: RampLookEdit, label: string | null) => void, key: string): Items {
  const high = look.high ?? (hump ? HUMP.high : TABLE.high), top = look.top ?? (hump ? HUMP.len : TABLE.top);
  const slope = look.slope ?? TABLE.high / TABLE.ramp, ramp = high / slope;
  const across = look.across ?? 0;
  const usual = look.high === undefined && look.top === undefined && look.slope === undefined && look.across === undefined;
  return [
    slider('Height (cm)', r1(high * 100), [2, hump ? 20 : 30, 0.5], (v) => set({ high: v / 100 }, null), { history: 'Ramp height', key: `${key}:h` }),
    slider(hump ? 'Length (m)' : 'Top width (m)', r1(top), hump ? [0.6, 6, 0.1] : [0.5, 20, 0.1], (v) => set({ top: v }, null),
      { history: hump ? 'Hump length' : 'Ramp top width', key: `${key}:t`, hint: hump ? 'along the road' : 'the paved top, along the road' }),
    !hump && slider('Steepness (%)', r1(slope * 100), [2, 50, 0.5], (v) => set({ slope: v / 100 }, null),
      { history: 'Ramp steepness', key: `${key}:s`, hint: `1 in ${r1(1 / slope)}: each ramp ${r1(ramp)} m long` }),
    slider('Width across (m)', r1(across), [0, 40, 0.5], (v) => set({ across: v > 0 ? v : undefined }, null),
      { history: 'Ramp width', key: `${key}:w`, hint: across > 0 ? 'centred on the road' : '0: kerb to kerb' }),
    note(hump ? `${r1(high * 100)} cm high, ${r1(top)} m long.` : `${r1(high * 100)} cm high, ${r1(top + 2 * ramp)} m end to end (top ${r1(top)} m, ramps ${r1(ramp)} m).`, { inline: true, key: `${key}:n` }),
    !usual && button('↺ Usual size', () => set({ high: undefined, top: undefined, slope: undefined, across: undefined }, 'Ramp to usual size'),
      { title: hump ? 'The asphalt hump\'s own size' : 'Ghana\'s usual speed ramp: 9 cm high, a 3 m top, ramps 1.5 m long', key: `${key}:u` }),
  ];
}
