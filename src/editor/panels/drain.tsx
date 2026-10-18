// A drain's Properties (its module: src/editor/modules/drains.tsx), and a drain's section's fields, which a road
// side's drain shares (src/editor/panels/roadSides.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { lengthOf } from '../draw';
import { setData, setDataStep } from '../ui/props';
import { button, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { DRAIN_KINDS, DRAIN_LABELS, type DrainKind, type DrainSpec } from '../../data/worldEdits';
import { drainRec, isDrain, kindChange } from '../modules/drains';

const KIND_OPTIONS = DRAIN_KINDS.map((k) => ({ value: k, label: DRAIN_LABELS[k] }));

/** a drain's section as config (ui/panel); `set(key, value, label)` writes one (a slider's `label` null: its drag is
 *  one step); `walls`: the walls' rise above the ground is the drain's own (a road side's is set by where it comes:
 *  src/roads/sides.ts) */
export function drainSpecItems(spec: DrainSpec, set: (k: string, v: unknown, label: string | null) => void, walls = true): Items {
  const open = spec.kind !== 'closed', storm = spec.kind === 'storm';
  return [
    slider('Width (m)', spec.w, [0.3, storm ? 40 : 6, 0.05], (v) => set('w', v, null), { history: 'Drain width' }),
    slider('Depth (m)', spec.d, [0.2, storm ? 8 : 3, 0.05], (v) => set('d', v, null), { history: 'Drain depth' }),
    walls && slider(open ? 'Walls above ground (m)' : 'Slabs above ground (m)', spec.h, [0, storm ? 1.5 : 0.6, 0.01], (v) => set('h', v, null), { history: 'Drain walls' }),
    storm && toggle('Sloped sides (tapered)', !!spec.taper, (v) => set('taper', v, 'Drain sides')),
    storm && spec.taper && slider('Floor width (m)', spec.base ?? spec.w / 2, [0.6, Math.max(0.6, spec.w - 0.4), 0.1], (v) => set('base', v, null), { history: 'Drain floor' }),
    spec.kind === 'v' && select('Lining', spec.stone ? 'stone' : 'concrete', [{ value: 'concrete', label: 'Concrete' }, { value: 'stone', label: 'Flat stones in mortar' }],
      (v) => set('stone', v === 'stone', 'Drain lining')),
    open && slider('Water (m deep)', spec.water ?? 0, [0, Math.min(3, spec.d), 0.01], (v) => set('water', v, null), { history: 'Drain water' }),
    open && slider('Rubbish on it', spec.litter ?? 0, [0, 1, 0.05], (v) => set('litter', v, null), { history: 'Drain rubbish' }),
  ];
}

/** a drain's pane: the drain (its kind and its section), then its path */
function drainPanel(e: EntityBase): Items {
  const r = drainRec(e);
  return [group(e.name, [
    section('Drain', [
      select('Kind', r.kind, KIND_OPTIONS, (v) => kindChange(e.id, v as DrainKind)),
      ...drainSpecItems({ ...r, base: Number(e.data.base) }, (k, v, label) => (label ? setDataStep(e.id, k, v, label) : setData(e.id, k, v))),
      note(r.kind === 'closed'
        ? 'Precast slabs over the channel, a grate in every third.'
        : 'Cut into the ground: each side on its own ground, the floor following the lower side. Water stands in it and flows; the rubbish drifts on it.'),
    ]),
    section('Path', [
      row('Line', `${lengthOf(r.pts).toFixed(1)} m · ${r.pts.length} nodes`),
      button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
      note('Drag a node to reshape it (Ctrl or ⌘ picks more, or boxes them; Delete takes them out), double-click the line to add a node, a node to take it out; Move (M) and Turn (R) the whole drain.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'drain' })];
}

/** a drain's pane (none for the drains' group) */
export function drainsPanel(e: EntityBase): Items {
  return isDrain(e) ? drainPanel(e) : [];
}
