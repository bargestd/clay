// A drain's Properties (its module: src/editor/modules/drains.tsx), and a drain's section's fields, which a road
// side's drain shares (src/editor/panels/roadSides.tsx).
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { CITY_DRAIN_KINDS, DRAIN_KINDS, DRAIN_LABELS, type DrainKind, type DrainSpec } from '../../data/worldEdits';
import { cityDrainData, cityDrainNow, coverOf, drainPath, drainRec, isCityDrain, isDrain, isMadeDrain, kindChange, setCover } from '../modules/drains';
import { pickedNodes, picksVersion, subscribePicks } from '../draw';
import { stretchesOf } from '../modules/bridgePaths';
import { rowPts } from '../lines';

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

/** a covered drain's top a stretch at a time (Kobina, 10 Dec 2026: "some parts are fully covered and some with slabs.
 *  just like we did for the bridges"): the picked nodes' stretches (from the first picked to the last; one node, the
 *  stretch after it), or with none picked the whole drain. `own`: what 0 is, the drain's own */
function coverItems(e: EntityBase, which: readonly number[], own: string): Items {
  const c = coverOf(e), n = c.length;
  if (!n) return [];
  const spans = which.length ? stretchesOf(which, n + 1) : c.map((_, i) => i);
  const vals = new Set(spans.map((i) => c[i]));
  const opts = [{ value: '0', label: own }, { value: '3', label: 'Slabs between the walls' }, { value: '1', label: 'Slabs over the walls' }, { value: '2', label: 'Cast over, brushed' }];
  const value = vals.size === 1 ? String([...vals][0]) : '-';
  const count = (v: number) => c.filter((x) => x === v).length;
  const what = which.length ? `Stretch${spans.length === 1 ? ` ${spans[0] + 1}` : `es ${spans[0] + 1} to ${spans[spans.length - 1] + 1}`}` : 'Whole drain';
  return [section('Cover', [
    select(what, value, value === '-' ? [{ value: '-', label: 'Mixed' }, ...opts] : opts, (v) => { if (v !== '-') setCover(e, spans, Number(v)); }),
    row('Stretches', `${n}: ${[[3, 'slabs between'], [1, 'slabs over'], [2, 'cast'], [0, 'its own']].map(([v, l]) => [count(v as number), l]).filter(([k]) => (k as number) > 0).map(([k, l]) => `${k} ${l}`).join(', ')}`),
    note(which.length ? 'The stretches between the picked nodes. Ctrl/⌘-click a node adds or takes it out, Shift-click picks a run.'
      : 'Pick nodes (Ctrl/⌘-click adds, Shift-click a run) to give the stretches between them a cover of their own.', { inline: true }),
  ], { key: 'drain-cover' })];
}

/** a drain's pane: the drain (its kind and its section), then its path */
function drainPanel(e: EntityBase, which: readonly number[]): Items {
  const r = drainRec(e);
  return [group(e.name, [
    section('Drain', [
      select('Kind', r.kind, KIND_OPTIONS, (v) => kindChange(e.id, v as DrainKind)),
      ...drainSpecItems({ ...r, base: Number(e.data.base) }, (k, v, label) => (label ? setDataStep(e.id, k, v, label) : setData(e.id, k, v))),
      note(r.kind === 'closed'
        ? 'Precast slabs laid between its walls with a slot at each joint, slabs over the walls with lifting slots, or a cover cast over it and brushed (Cover, below).'
        : 'Cut into the ground: each side on its own ground, the floor following the lower side. Water stands in it and flows; the rubbish drifts on it.'),
    ]),
    ...(r.kind === 'closed' ? coverItems(e, which, 'Slabs between the walls (its own)') : []),
    ...drainPath.panel(e),
  ], { tone: 'selection', key: 'drain' })];
}

/** a city road drain's pane (src/editor/modules/drains.tsx): what it is and its width, then its path */
function cityDrainPanel(e: EntityBase, which: readonly number[]): Items {
  // (one made of the city's, merged or broken apart, has its own kind and width: no "as the city has it")
  const made = isMadeDrain(e);
  const own = cityDrainData(String(e.data.block), Number(e.data.j)), as = Number(e.data.as), w = Number(e.data.w) > 0 ? Number(e.data.w) : own.w;
  const kinds = [...(made ? [] : [{ value: '-1', label: `As the city has it: ${['open', 'covered', 'a ditch'][own.kind] ?? 'open'}` }]), ...CITY_DRAIN_KINDS.map((k, i) => ({ value: String(i), label: k }))];
  return [group(e.name, [
    section('Road drain', [
      select('Kind', String(as >= 0 ? as : -1), kinds, (v) => setDataStep(e.id, 'as', Number(v), 'Drain kind')),
      slider('Width inside (m)', w, [0.4, 2, 0.05], (v) => setData(e.id, 'w', v), { history: 'Drain width' }),
      note('Laid by the roads stage beside its road: an open drain is 0.6 m deep, a ditch 0.35. Open ones and ditches are holes in the ground: people and cars fall in. Delete or the eye takes it out (undo brings it back).'),
    ]),
    ...(cityDrainNow(e).kind === 1 ? coverItems(e, which, 'Its own mix (slabs between the walls, some cast)') : []),
    ...drainPath.panel(e),
  ], { tone: 'selection', key: 'drain' })];
}

/** a drain's pane (none for the drains' group) */
export function drainsPanel(e: EntityBase): Items {
  // (the picked nodes: the drain picked alone)
  useSyncExternalStore(subscribePicks, picksVersion);
  const sel = useEditor((s) => s.selectedIds);
  const which = isDrain(e) && sel.length === 1 && sel[0] === e.id ? pickedNodes().filter((i) => i < rowPts(e).length) : [];
  return isCityDrain(e) ? cityDrainPanel(e, which) : isDrain(e) ? drainPanel(e, which) : [];
}
