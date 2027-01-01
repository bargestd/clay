// A road's sides as items: Both, Left and Right, each with switches for what is on it, the settings of each that is on, and their order out from
// the road, dragged to reorder. Whoever keeps the sides hands them in: the city's drawn roads and its bridges (./roadSides.tsx), a project's
// own (./ownRoad.ts). Knows nothing of either.
import { useState, type DragEvent } from 'react';
import { custom, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { CURB_PAINTS, CURB_PAINT_LABELS, CURB_STYLES, CURB_STYLE_LABELS, FOOTWAY_MATERIALS, SIDE_LABELS, type CurbPaint, type CurbStyle, type FootwayMaterial, type RoadSides, type SideItem, type SideSpec } from '../../roads/sides';
import { MATERIAL_LABELS, type PaverLook } from '../../roads/look';
import { paverItems } from './roadLook';

type Target = 'both' | 'l' | 'r';
const STYLE_OPTIONS = CURB_STYLES.map((k) => ({ value: k, label: CURB_STYLE_LABELS[k] }));
const PAINT_OPTIONS = CURB_PAINTS.map((k) => ({ value: k, label: CURB_PAINT_LABELS[k] }));
const PAVE_OPTIONS = FOOTWAY_MATERIALS.map((k) => ({ value: k, label: MATERIAL_LABELS[k] }));

/** a side changed (`label`: an undo step; null: a slider's drag) */
export type SetSide = (fn: (s: SideSpec) => SideSpec, label: string | null) => void;

/** one road's sides, whoever keeps them */
export interface SidesModel {
  sides(): RoadSides;
  /** (`label`: an undo step; null: a slider's drag, which opens its own) */
  write(next: RoadSides, label: string | null): void;
  /** the settings of a drain and of what is planted, where a road has them (the city's: ./roadSides.tsx); a project's own road has neither */
  drain?(s: SideSpec, set: SetSide): Items;
  plants?: { title: string; items(s: SideSpec, set: SetSide): Items; after?: Items };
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
function sideItems(m: SidesModel, target: Target): Items {
  const sides = m.sides(), s = target === 'l' ? sides.l : sides.r;
  const differ = target === 'both' && JSON.stringify(sides.l) !== JSON.stringify(sides.r);
  const set = (fn: (s: SideSpec) => SideSpec, label: string | null) => { const b = m.sides(); m.write({ l: target !== 'r' ? fn(b.l) : b.l, r: target !== 'l' ? fn(b.r) : b.r }, label); };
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
    m.drain && section('Drain', [flip('drain'), ...(s.on.drain ? m.drain(s, set) : [])], { key: 'drain' }),
    m.plants && section(m.plants.title, [flip('plants'), ...(s.on.plants ? m.plants.items(s, set) : []), ...(m.plants.after ?? [])], { key: 'plants' }),
    on.length > 1 && section('Order out from the road', [custom(`order:${target}`, () => <OrderList items={on} onMove={move} />)], { key: 'order' }),
  ];
}

/** a road's sides, for its tabs */
export const sidesTabs = (m: SidesModel): { both: Items; l: Items; r: Items } => ({ both: sideItems(m, 'both'), l: sideItems(m, 'l'), r: sideItems(m, 'r') });
