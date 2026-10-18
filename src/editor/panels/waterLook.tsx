// What the Sea and each water body show of gpuocean in their Properties: its looks (presets) by name, its panel's
// water groups (its src/ui.js SPEC, vendor/spec.js) under readable names, and those groups as controls over a body's
// own numbers (src/editor/modules/water.tsx).
import { section, type SectionItem, select, slider, toggle } from '../ui/panel/items';
import { SPEC as OCEAN_SPEC, type SpecItem } from '../../render/gpuocean/vendor/spec';

/** gpuocean's looks (its PRESETS), as the Look menus name them */
export const OCEAN_LOOKS: { value: string; label: string }[] = [
  { value: 'sea', label: 'Sea' }, { value: 'river', label: 'River' }, {
    value: 'lake',
    label: 'Lake'
  },
  { value: 'lagoon', label: 'Lagoon' },
];

/** gpuocean's panel groups that are the water's, as the Properties name them (not its scene, sky and clouds: the sky
 *  is the game's) */
export const WATER_GROUPS: Record<string, string> = {
  edge: 'Edge', waves: 'Waves', ripples: 'Ripples', 'surface (s)': 'Seen from above', 'underwater (uw)': 'Seen from under',
  'both (b)': 'Above and under', foam: 'Foam', debug: 'Debug',
};

/** a label as gpuocean's panel shows it, made readable ("uwCaustics" -> "Uw caustics" -> its own label "caustics") */
export const specLabel = (it: SpecItem): string => {
  const l = it.label ?? it.id.replace(/([A-Z])/g, ' $1').toLowerCase();
  return l[0].toUpperCase() + l.slice(1);
};

type Num = number | string | boolean;

/**
 * gpuocean's water groups as sections (ui/panel) over `params` (a body's numbers as they are now), only those named
 * in `names` (WATER_GROUPS' names) in that order; a change calls `set` with the parameter and its value (`step` true:
 * a choice or a switch, one undo step of its own; a drag opens its own on the first move).
 */
export function oceanSections (params: Record<string, Num>, set: (id: string, v: Num, step: boolean) => void, history: string, names: string[]): SectionItem[] {
  const out: SectionItem[] = [];
  for (const name of names) {
    const g = OCEAN_SPEC.find((x) => WATER_GROUPS[x.group] === name);
    if (!g) continue;
    out.push(section(name, g.items.filter((it) => !it.skipParam).map((it) => {
      const v = params[it.id];
      if (it.type === 'select') return select(specLabel(it), String(v ?? it.value), (it.options ?? []).map((o) => ({
        value: o,
        label: o
      })), (x) => set(it.id, x, true), { key: it.id });
      if (it.type === 'check') return toggle(specLabel(it), v === true, (x) => set(it.id, x, true), { key: it.id });
      return slider(specLabel(it), Number(v ?? it.value), [it.min ?? 0, it.max ?? 1, it.step ?? 0.01], (x) => set(it.id, x, false), {
        history: `${history}: ${specLabel(it)}`,
        key: it.id,
        hint: it.hint
      });
    }), { open: false, key: name }));
  }
  return out;
}
