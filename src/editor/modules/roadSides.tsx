// A drawn road's sides in the Roads panel (Kobina, 16 Oct 2026: "in the dock panel for roads, a Right & Left panel
// group, a Right panel group and a Left panel group, each with switches for curb, footway, drain and plants; then the
// settings of each that is on, and an Order of them, dragged to reorder: where each comes after the road"). Clay's road
// panel (src/editor/vendor/sculptor/modules/roads/RoadsPanel.tsx) shows these groups under the selected road, in place
// of its own kerb, footway and planting controls. The model and the heights are src/roads/sides.ts; the worker lays the
// sides out (src/roads/sideMeshes.ts) and hands back the drains and trees, which are written here into the world edits:
// the drains as the drawn ones are (src/editor/lines.ts), the trees as Place Plant's (a block's placed plants, ids
// road:...), so the trees are the ones the city's plants are.
import { useState, type DragEvent } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { Divider, InfoCard, PanelGroup, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { host } from '../host';
import { regenBlock } from '../regen';
import { linesChanged, roadDrains } from '../lines';
import { SpecFields } from './drains';
import { SPECIES_NAMES } from '../ext/plants/module';
import { DRAIN_DEFAULTS, DRAIN_KINDS, DRAIN_LABELS, type DrainKind, type PlantEdit } from '../../data/worldEdits';
import { SIDE_LABELS, readSides, sidesFromClay, type RoadSides, type SideItem, type SideSpec } from '../../roads/sides';
import type { SidesResult } from '../../roads/sideMeshes';

// ------------------------------------------------------------------ what the worker made of the sides
const blockOf = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};
const isRoadTree = (a: PlantEdit) => !!a.id?.startsWith('road:');

/** the drains and trees of the roads' sides, as the worker laid them out (every build): into the world edits, and the
 *  chunks they changed built again */
export function applyRoadSides(r: SidesResult): void {
  // the drains: every road's (as the drawn drains are)
  const next = new Map(r.drains.map((d) => [d.id, d]));
  if (next.size !== roadDrains.size || [...next].some(([k, d]) => JSON.stringify(roadDrains.get(k)) !== JSON.stringify(d))) {
    roadDrains.clear();
    for (const [k, d] of next) roadDrains.set(k, d);
    linesChanged();
  }
  // the trees: placed plants in their blocks, every road tree there replaced by the new ones
  const want = new Map<string, PlantEdit[]>();
  for (const t of r.trees) {
    const key = blockOf(t.x, t.y);
    if (!key) continue;
    let l = want.get(key);
    if (!l) want.set(key, (l = []));
    l.push({ id: t.id, x: t.x, y: t.y, sp: t.sp, k: t.k, w: 4, h: 1, tone: t.tone });
  }
  const blocks = host().worldEdits.data.blocks, touched: string[] = [];
  const keys = new Set([...want.keys(), ...Object.keys(blocks).filter((k) => blocks[k].plants?.added?.some(isRoadTree))]);
  for (const key of keys) {
    const b = blocks[key], added = b?.plants?.added ?? [], now = (want.get(key) ?? []).sort((a, c) => a.id!.localeCompare(c.id!));
    const old = added.filter(isRoadTree);
    if (JSON.stringify(old) === JSON.stringify(now)) continue;
    const bb = (blocks[key] ??= {}), pe = (bb.plants ??= {});
    pe.added = [...added.filter((a) => !isRoadTree(a)), ...now].sort((a, c) => (a.id ?? '').localeCompare(c.id ?? ''));
    if (!pe.added.length) delete pe.added;
    if (!Object.keys(pe).length) delete bb.plants;
    if (!Object.keys(bb).length) delete blocks[key];
    touched.push(key);
  }
  for (const k of touched) regenBlock(k, ['veg']);
}

// ------------------------------------------------------------------ the panel
type Target = 'both' | 'l' | 'r';
const GROUPS: [Target, string][] = [['both', 'Right & Left'], ['r', 'Right'], ['l', 'Left']];
const KIND_OPTIONS = DRAIN_KINDS.map((k) => ({ value: k, label: DRAIN_LABELS[k] }));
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

/** a label on the left, a switch at the right edge */
function Switch({ label, on, mixed, onChange }: { label: string; on: boolean; mixed?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="side-switch">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} title={mixed ? `${label}: on one side only` : label}
        className={`sw${on ? ' on' : ''}${mixed ? ' mixed' : ''}`} onClick={() => onChange(!on)}><i /></button>
    </div>
  );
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

/** one group: a side, or both */
function SideGroup({ e, target, title }: { e: EntityBase; target: Target; title: string }) {
  const sides = sidesOf(e), s = target === 'l' ? sides.l : sides.r;
  const differ = target === 'both' && JSON.stringify(sides.l) !== JSON.stringify(sides.r);
  const set = (fn: (s: SideSpec) => SideSpec, label: string | null) => write(e.id, target, fn, label);
  const on = s.order.filter((it) => s.on[it]);
  const toggle = (it: SideItem, v: boolean) => set((x) => ({ ...x, on: { ...x.on, [it]: v } }), `${SIDE_LABELS[it]} ${v ? 'on' : 'off'}`);
  /** an item dragged to another place among those that are on (the ones off keep theirs) */
  const move = (from: number, to: number) => set((x) => {
    const list = x.order.filter((it) => x.on[it]);
    const [it] = list.splice(from, 1);
    list.splice(to, 0, it);
    let k = 0;
    return { ...x, order: x.order.map((o) => (x.on[o] ? list[k++] : o)) };
  }, 'Reorder side');
  const plantSel = String(s.plants.sp);
  return (
    <PanelGroup kind="selection" title={title}>
      <Section title="Furniture">
        {(['curb', 'footway', 'drain', 'plants'] as const).map((it) => (
          <Switch key={it} label={SIDE_LABELS[it]} on={s.on[it]} mixed={target === 'both' && sides.l.on[it] !== sides.r.on[it]} onChange={(v) => toggle(it, v)} />
        ))}
        {differ && <InfoCard tone="warn">The two sides differ: this group shows the right side, and what is changed here is set on both.</InfoCard>}
      </Section>
      {on.length > 0 && <>
        <Divider />
        <Section title="Settings">
          {s.on.curb && <>
            <div className="side-sub">Curb</div>
            <HistorySlider label="Height (m)" history="Curb height" value={s.curb.h} min={0.05} max={0.35} step={0.01} onChange={(v) => set((x) => ({ ...x, curb: { h: v } }), null)} />
          </>}
          {s.on.footway && <>
            <div className="side-sub">Footway</div>
            <HistorySlider label="Width (m)" history="Footway width" value={s.footway.w} min={0.5} max={8} step={0.1} onChange={(v) => set((x) => ({ ...x, footway: { w: v } }), null)} />
          </>}
          {s.on.drain && <>
            <div className="side-sub">Drain</div>
            <Select label="Kind" value={s.drain.kind} options={KIND_OPTIONS} onChange={(v) => set((x) => ({ ...x, drain: { ...DRAIN_DEFAULTS[v as DrainKind] } }), 'Drain kind')} />
            <SpecFields spec={s.drain} walls={false} set={(k, v, label) => set((x) => ({ ...x, drain: { ...x.drain, [k]: v } }), label)} />
          </>}
          {s.on.plants && <>
            <div className="side-sub">Plants</div>
            <Select label="Tree" value={plantSel} options={SPECIES_OPTIONS()} onChange={(v) => set((x) => ({ ...x, plants: { ...x.plants, sp: Number(v) } }), 'Road trees')} />
            <HistorySlider label="Size" history="Road tree size" value={s.plants.k} min={6} max={30} step={1} onChange={(v) => set((x) => ({ ...x, plants: { ...x.plants, k: Math.round(v) } }), null)} />
            <HistorySlider label="Spacing (m)" history="Road tree spacing" value={s.plants.every} min={3} max={40} step={0.5} onChange={(v) => set((x) => ({ ...x, plants: { ...x.plants, every: v } }), null)} />
            <HistorySlider label="Verge width (m)" history="Verge width" value={s.plants.w} min={0.6} max={6} step={0.1} onChange={(v) => set((x) => ({ ...x, plants: { ...x.plants, w: v } }), null)} />
            <HistorySlider label="Variation" history="Road tree variation" value={s.plants.jitter} min={0} max={1} step={0.05} onChange={(v) => set((x) => ({ ...x, plants: { ...x.plants, jitter: v } }), null)} />
          </>}
          <Divider />
          <div className="side-sub">Order</div>
          <OrderList items={on} onMove={move} />
        </Section>
      </>}
    </PanelGroup>
  );
}

/** the three groups, under the selected road in Clay's Roads panel */
export function RoadSidesGroups({ entity: e }: { entity: EntityBase }) {
  return (
    <>
      {!e.data.sides && <InfoCard>These are the road's kerbs, footways and planting as Clay laid them; change any of them here and its sides are set side by side from then on.</InfoCard>}
      {GROUPS.map(([t, title]) => <SideGroup key={t} e={e} target={t} title={title} />)}
    </>
  );
}
