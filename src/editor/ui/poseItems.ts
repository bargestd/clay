// A person's pose controls as panel items (src/npc/pose.ts CONTROLS): one slider a control, in a section a group (Body,
// Torso, Head, Arms, Hands, Legs, Feet), for whichever controls a tool shows. The car editor's Driver shows the driver's
// subset (driverPose.ts DRIVER_CONTROLS); another tool posing a person passes its own keys, or every one.
import { CONTROL, CONTROLS } from '../../npc/pose';
import { section, slider, type Items } from './panel/items';

/** `keys` (default: every control) as sliders by group: `value(key)` what it is now, `def(key)` what it is as it came
 *  (said in the hint), `put` sets one; `history` names a step of the undo list */
export function poseItems(o: { keys?: readonly string[]; value: (key: string) => number; def?: (key: string) => number; put: (key: string, v: number) => void;
  history: (label: string) => string; prefix: string }): Items {
  const keys = o.keys ?? CONTROLS.map((c) => c.key);
  const groups = new Map<string, Items>();
  for (const k of keys) {
    const c = CONTROL[k];
    if (!c) continue;
    const d = o.def?.(k) ?? c.def, at = (x: number) => +x.toFixed(c.range[2] < 0.01 ? 3 : 1);
    const hint = [c.hint, `${at(d)} as it came`].filter(Boolean).join('. ');
    const lo = Math.min(c.range[0], d), hi = Math.max(c.range[1], d);
    const items = groups.get(c.group) ?? [];
    items.push(slider(c.label, o.value(k), [lo, hi, c.range[2]], (x) => o.put(k, x), { key: `${o.prefix}${k}`, history: o.history(c.label.replace(/ \(.*\)$/, '').toLowerCase()), hint }));
    groups.set(c.group, items);
  }
  return [...groups].map(([g, items]) => section(g, items, { key: `${o.prefix}${g}` }));
}
