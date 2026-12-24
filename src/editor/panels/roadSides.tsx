// A drawn road's sides (and a bridge's road's) in its Properties: the Sides tab's Both, Left and Right
// (src/editor/panels/roadTabs.ts), each with switches for curb, footway, drain and plants, the settings of each that is on, and their order
// out from the road, dragged to reorder (Kobina, 16 Oct 2026). The model is src/roads/sides.ts; what the worker makes
// of the sides goes into the world edits in src/editor/modules/roadSides.tsx.
import { useState, type DragEvent } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { drainSpecItems } from './drain';
import { custom, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { SPECIES_NAMES } from '../ext/plants/module';
import { DRAIN_DEFAULTS, DRAIN_KINDS, DRAIN_LABELS, type DrainKind } from '../../data/worldEdits';
import {
  CURB_PAINTS, CURB_PAINT_LABELS, CURB_STYLES, CURB_STYLE_LABELS, FOOTWAY_MATERIALS, SIDE_LABELS, VERGE_GROUNDS, VERGE_LABELS, readSides, sidesFromClay,
  type CurbPaint, type CurbStyle, type FootwayMaterial, type RoadSides, type SideItem, type SideSpec, type VergeGround,
} from '../../roads/sides';
import { MATERIAL_LABELS, type PaverLook } from '../../roads/look';
import { paverItems } from './roadLook';

type Target = 'both' | 'l' | 'r';
const KIND_OPTIONS = DRAIN_KINDS.map((k) => ({ value: k, label: DRAIN_LABELS[k] }));
const STYLE_OPTIONS = CURB_STYLES.map((k) => ({ value: k, label: CURB_STYLE_LABELS[k] }));
const PAINT_OPTIONS = CURB_PAINTS.map((k) => ({ value: k, label: CURB_PAINT_LABELS[k] }));
const PAVE_OPTIONS = FOOTWAY_MATERIALS.map((k) => ({ value: k, label: MATERIAL_LABELS[k] }));
const VERGE_OPTIONS = VERGE_GROUNDS.map((k) => ({ value: k, label: VERGE_LABELS[k] }));
/** (made when first drawn: the plants module is still loading when this one is) */
let speciesOptions: { value: string; label: string }[] | null = null;
const SPECIES_OPTIONS = () => (speciesOptions ??= SPECIES_NAMES.map((n, i) => ({ value: String(i), label: n })));

/** a road's sides now: its own, or Clay's furniture's as they would start */
const sidesOf = (e: EntityBase): RoadSides => readSides(e.data) ?? sidesFromClay(e.data);

/** change one side or both (`label`: an undo step; null: a slider's drag, which opens its own) */
function write(id: string, target: Target, fn: (s: SideSpec) => SideSpec, label: string | null): void {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  const base = sidesOf(cur);
  const next: RoadSides = { l: target !== 'r' ? fn(base.l) : base.l, r: target !== 'l' ? fn(base.r) : base.r };
  if (label) s.pushHistory(label);
  s.updateEntity(id, { data: { ...cur.data, sides: next } });
}

/** the items switched on, in their order out from the road: dragged to reorder */
function OrderList({ items, onMove }: { items: SideItem[]; onMove: (from: number, to: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null), [over, setOver] = useState<number | null>(null);
  const end = () => { setDrag(null); setOver(null); };
  return (
    <div className="side-order" onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(null); }}>
      <div className="side-order-road">Road</div>
      {items.map((it, i) => (
        <div key={it} className={`side-order-row${drag === i ? ' dragging' : ''}${over === i && drag !== null && drag !== i ? (drag < i ? ' drop-after' : ' drop-before') : ''}`}
          draggable data-item={it}
          onDragStart={(e: DragEvent) => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it); }}
          onDragOver={(e: DragEvent) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(i); }}
          onDrop={(e: DragEvent) => { e.preventDefault(); if (drag !== null && drag !== i) onMove(drag, i); end(); }}
          onDragEnd={end}>
          <span className="grip" aria-hidden>⋮⋮</span>{SIDE_LABELS[it]}
          <span className="side-order-n">{i + 1}</span>
        </div>
      ))}
    </div>
  );
}

/** what is on a side, and its settings: a section each, its switch first, and their order out from the road */
function sideItems(e: EntityBase, target: Target, plants: boolean): Items {
  const sides = sidesOf(e), s = target === 'l' ? sides.l : sides.r;
  const differ = target === 'both' && JSON.stringify(sides.l) !== JSON.stringify(sides.r);
  const set = (fn: (s: SideSpec) => SideSpec, label: string | null) => write(e.id, target, fn, label);
  const on = s.order.filter((it) => s.on[it]);
  const flip = (it: SideItem) => toggle(SIDE_LABELS[it], s.on[it], (v) => set((x) => ({ ...x, on: { ...x.on, [it]: v } }), `${SIDE_LABELS[it]} ${v ? 'on' : 'off'}`),
    { mixed: target === 'both' && sides.l.on[it] !== sides.r.on[it] });
  /** an item dragged to another place among those that are on (the ones off keep theirs) */
  const move = (from: number, to: number) => set((x) => {
    const list = x.order.filter((it) => x.on[it]);
    const [it] = list.splice(from, 1);
    list.splice(to, 0, it);
    let k = 0;
    return { ...x, order: x.order.map((o) => (x.on[o] ? list[k++] : o)) };
  }, 'Reorder side');
  return [
    differ && note('The two sides differ: this shows the right side, and what is changed here is set on both.', { tone: 'warn', inline: true }),
    section('Kerb', [
      flip('curb'),
      ...(s.on.curb ? [
        select('Section', s.curb.style, STYLE_OPTIONS, (v) => set((x) => ({ ...x, curb: { ...x.curb, style: v as CurbStyle } }), 'Curb section')),
        slider('Height (m)', s.curb.h, [0.05, 0.35, 0.01], (v) => set((x) => ({ ...x, curb: { ...x.curb, h: v } }), null), { history: 'Curb height' }),
        select('Paint', s.curb.paint, PAINT_OPTIONS, (v) => set((x) => ({ ...x, curb: { ...x.curb, paint: v as CurbPaint } }), 'Curb paint')),
        toggle('Gutter', s.curb.gutter, (v) => set((x) => ({ ...x, curb: { ...x.curb, gutter: v } }), `Gutter ${v ? 'on' : 'off'}`),
          { hint: 'A concrete channel in front of the kerb, its gully grates in it' }),
      ] : []),
    ], { key: 'kerb' }),
    section('Footway', [
      flip('footway'),
      ...(s.on.footway ? [
        slider('Width (m)', s.footway.w, [0.5, 8, 0.1], (v) => set((x) => ({ ...x, footway: { ...x.footway, w: v } }), null), { history: 'Footway width' }),
        select('Paving', s.footway.pave, PAVE_OPTIONS, (v) => set((x) => ({ ...x, footway: { ...x.footway, pave: v as FootwayMaterial } }), 'Footway paving')),
        ...(s.footway.pave === 'pavers' ? paverItems(s.footway.pavers, (p: Partial<PaverLook>, label) => set((x) => ({ ...x, footway: { ...x.footway, pavers: { ...x.footway.pavers, ...p } } }), label), 'Footway') : []),
      ] : []),
    ], { key: 'footway' }),
    section('Drain', [
      flip('drain'),
      ...(s.on.drain ? [
        select('Kind', s.drain.kind, KIND_OPTIONS, (v) => set((x) => ({ ...x, drain: { ...DRAIN_DEFAULTS[v as DrainKind] } }), 'Drain kind')),
        ...drainSpecItems(s.drain, (k, v, label) => set((x) => ({ ...x, drain: { ...x.drain, [k]: v } }), label), false),
      ] : []),
    ], { key: 'drain' }),
    section(plants ? 'Plants' : 'Verge', [
      flip('plants'),
      ...(s.on.plants ? [
        plants && select('Tree', String(s.plants.sp), SPECIES_OPTIONS(), (v) => set((x) => ({ ...x, plants: { ...x.plants, sp: Number(v) } }), 'Road trees')),
        plants && slider('Size', s.plants.k, [6, 30, 1], (v) => set((x) => ({ ...x, plants: { ...x.plants, k: Math.round(v) } }), null), { history: 'Road tree size' }),
        plants && slider('Spacing (m)', s.plants.every, [3, 40, 0.5], (v) => set((x) => ({ ...x, plants: { ...x.plants, every: v } }), null), { history: 'Road tree spacing' }),
        slider('Verge width (m)', s.plants.w, [0.6, 6, 0.1], (v) => set((x) => ({ ...x, plants: { ...x.plants, w: v } }), null), { history: 'Verge width' }),
        plants && slider('Variation', s.plants.jitter, [0, 1, 0.05], (v) => set((x) => ({ ...x, plants: { ...x.plants, jitter: v } }), null), { history: 'Road tree variation' }),
        select('Ground', s.plants.ground, VERGE_OPTIONS, (v) => set((x) => ({ ...x, plants: { ...x.plants, ground: v as VergeGround } }), 'Verge')),
      ] : []),
      !plants && note('On a bridge a side\'s plants are its verge: no tree is planted on a deck.', { inline: true }),
    ], { key: 'plants' }),
    on.length > 1 && section('Order out from the road', [custom(`order:${target}`, () => <OrderList items={on} onMove={move} />)], { key: 'order' }),
  ];
}

/** a drawn road's or a bridge's sides, for their tabs (src/editor/panels/roadTabs.ts); `plants`: trees stand on them */
export function roadSides(e: EntityBase, plants = true): { both: Items; l: Items; r: Items; note?: Items } {
  return {
    both: sideItems(e, 'both', plants), l: sideItems(e, 'l', plants), r: sideItems(e, 'r', plants),
    note: e.data.sides ? undefined : [note("These are the road's kerbs, footways and planting as Clay laid them; change any of them here and its sides are set side by side from then on.", { inline: true })],
  };
}
