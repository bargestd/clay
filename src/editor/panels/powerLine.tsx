// A power line's Properties (its module: src/editor/modules/powerLines.tsx): its poles (the kind, what the city's are
// made of, height), its wires (how many, how they are arranged), its street lamps, its path (a pole on each node: Fill
// in poles puts nodes in where they stand further apart than its spacing). The kinds, arrangements and their ranges are
// src/data/powerLines.ts's (Kobina, 6 Nov 2026: "let's make the power lines customisable").
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, group, note, row, section, select, slider, type Items } from '../ui/panel/items';
import { filledIn, powerLinePath, recOf, respaced } from '../modules/powerLines';
import { towerItems } from './towers';
import { TOWERS } from '../../render/grid/doc';
import { gapsIn } from '../paths';
import type { Pt } from '../draw';
import { ARRANGE_LABELS, ARRANGES, layoutOf, POLE_KINDS, POLE_SPECS, type PoleKind, type WireArrange } from '../../data/powerLines';

/** several of a row's data at once, as one step */
function setMany(e: EntityBase, patch: Record<string, unknown>, label: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, ...patch } });
}

/** another kind of pole: its usual height, wires and arrangement with it, the spacing kept where the kind allows it */
function setKind(e: EntityBase, kind: PoleKind): void {
  const s = POLE_SPECS[kind], iv = Number(e.data.interval);
  if (kind === 'pylon' && e.data.pole !== 'pylon') {
    // (towers stand hundreds of metres apart: the street poles on a straight run are let go)
    const local = (e.data.local as Pt[] | undefined) ?? [], w = TOWERS.three, f = respaced({ q: local.map(([u, v]) => [u, v] as Pt), gaps: gapsIn(e.data, local.length) }, w.span_m).path;
    setMany(e, { pole: kind, height: w.height_m, arrange: s.arrange, wires: s.wires, interval: w.span_m, local: f.q, gaps: f.gaps, lamps: [] }, 'Pole');
    return;
  }
  setMany(e, {
    pole: kind, height: s.height, arrange: s.arrange, wires: s.wires,
    interval: iv >= s.iRange[0] && iv <= s.iRange[1] ? iv : s.interval,
  }, 'Pole');
}

/** the street lamps: on none, every pole on a node, every second or third, or as they were (a run of the city's) */
const LAMP_EVERY: Record<string, number> = { none: 0, all: 1, '2': 2, '3': 3 };
function lampMode(lamps: number[], n: number): string {
  if (!lamps.length) return 'none';
  for (const [k, every] of Object.entries(LAMP_EVERY)) {
    if (!every) continue;
    const want = Array.from({ length: n }, (_, i) => i).filter((i) => i % every === 0);
    if (want.length === lamps.length && want.every((i, k2) => lamps[k2] === i)) return k;
  }
  return 'kept';
}

/** how the wires hang, in words */
function wiresSaid(kind: PoleKind, arrange: WireArrange, wires: number): string {
  const L = layoutOf(kind, arrange, wires), earth = L.wires.some((w) => w.earth);
  const arms = L.arms.length, holds = L.holds.filter((h) => h.kind === 'shackle').length;
  const parts = [
    arms ? `${arms} ${kind === 'pylon' ? 'arm' : 'cross-arm'}${arms > 1 ? 's' : ''}` : '',
    holds ? `${holds} on the rack down the pole` : '',
    earth ? 'an earth wire over the peak' : '',
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'the city\'s as made: two on the cross-arm, the low-voltage line under it';
}

/** nodes put in on the line's runs that are longer than its spacing (a pole on each), as one step */
function fillIn(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const local = (cur.data.local as Pt[] | undefined) ?? [], gaps = gapsIn(cur.data, local.length);
  // (in the row's own frame, the points it keeps: distances are the same turned and moved)
  const f = filledIn({ q: local.map(([u, v]) => [u, v] as Pt), gaps }, Number(cur.data.interval));
  if (!f.added) { s.setStatus(`No two poles are more than ${Number(cur.data.interval).toFixed(0)} m apart: nothing to fill in`); return; }
  // (its lamps stay on the poles they were on: the nodes there keep their places, a node put in has none)
  const lamps = ((cur.data.lamps as number[] | undefined) ?? []).map((i) => local[i]).filter(Boolean)
    .map(([u, v]) => f.path.q.findIndex(([a, b]) => a === u && b === v)).filter((i) => i >= 0);
  s.pushHistory('Fill in poles');
  s.updateEntity(e.id, { data: { ...cur.data, local: f.path.q, lamps, ...(f.path.gaps.length ? { gaps: f.path.gaps } : {}) } });
  s.setStatus(`${f.added} pole${f.added === 1 ? '' : 's'} put in: none more than ${Number(cur.data.interval).toFixed(0)} m from the next`);
}

/** a line's pane: its poles, its wires, its lamps, then its path */
export function powerLinesPanel(e: EntityBase): Items {
  // (a line of steel towers has a pane of its own, the pole's kind in it to change back)
  const steel = towerItems(e, (v) => setKind(e, v as PoleKind), () => fillIn(e));
  if (steel) return steel;
  const d = e.data, r = recOf(e), kind = (d.pole as PoleKind | undefined) ?? 'city', spec = POLE_SPECS[kind];
  const arrange = (d.arrange as WireArrange | undefined) ?? spec.arrange, wires = Math.min(spec.maxWires, Number(d.wires ?? spec.wires));
  const n = r.pts?.length ?? 2, lamps = (d.lamps as number[] | undefined) ?? [], mode = lampMode(lamps, n), city = e.id.startsWith('cpl:');
  return [group(e.name, [
    city && note(r.hidden
      ? 'One of the city\'s lines: hidden, its poles and cables are taken out of the city.'
      : 'One of the city\'s lines. As it is, nothing is written; changed (a node, its look, moved), it is drawn as you have it and the city\'s poles and cables there are taken out. Delete takes them out; undo puts them back.', { tone: 'tip' }),
    section('Poles', [
      select('Pole', kind, POLE_KINDS.map((k) => ({ value: k, label: POLE_SPECS[k].label })), (v) => setKind(e, v as PoleKind),
        { hint: 'Accra\'s distribution poles are timber most of all (green-grey when pressure treated), concrete, and steel on newer lines; GRIDCo\'s 161 kV lines cross the city on steel lattice towers' }),
      kind === 'city' && select('Made of', d.timber ? 'timber' : 'concrete', [{ value: 'concrete', label: 'Concrete' }, { value: 'timber', label: 'Timber' }],
        (v) => setDataStep(e.id, 'timber', v === 'timber', 'Pole')),
      slider('Height (m)', Number(d.height), [spec.hRange[0], spec.hRange[1], 0.1], (v) => setData(e.id, 'height', v), { history: 'Pole height' }),
    ]),
    section('Wires', [
      select('Arrangement', arrange, ARRANGES.map((a) => ({ value: a, label: ARRANGE_LABELS[a] })), (v) => setDataStep(e.id, 'arrange', v, 'Wire arrangement'),
        { hint: 'Horizontal: 11 and 33 kV on a cross-arm. Vertical: the street mains, three phases and a neutral on shackles down the pole. Both: an arm over a rack, here and there. Tower: arms either side, a double circuit' }),
      slider('Wires', wires, [1, spec.maxWires, 1], (v) => setData(e.id, 'wires', Math.round(v)), { history: 'Wires' }),
      note(`${wires} wire${wires === 1 ? '' : 's'}: ${wiresSaid(kind, arrange, wires)}.`, { inline: true }),
    ]),
    kind !== 'pylon' && section('Street lamps', [
      select('Lamps on', mode, [
        { value: 'none', label: 'No pole' }, { value: 'all', label: 'Every pole on a node' }, { value: '2', label: 'Every second' }, { value: '3', label: 'Every third' },
        ...(mode === 'kept' ? [{ value: 'kept', label: `${lamps.length} poles, as they were` }] : []),
      ], (v) => {
        if (v === 'kept') return;
        const every = LAMP_EVERY[v];
        setDataStep(e.id, 'lamps', every ? Array.from({ length: n }, (_, i) => i).filter((i) => i % every === 0) : [], 'Street lamps');
      }),
      lamps.length > 0 && select('Reaching over', d.lampSide === -1 ? 'right' : 'left', [{ value: 'left', label: 'The left of the line as drawn' }, { value: 'right', label: 'Its right' }],
        (v) => setDataStep(e.id, 'lampSide', v === 'right' ? -1 : 1, 'Street lamps')),
    ]),
    section('Poles', [
      slider('Spacing (m)', Number(d.interval), [spec.iRange[0], spec.iRange[1], 1], (v) => setData(e.id, 'interval', v),
        { history: 'Spacing', hint: 'How far apart Fill in poles puts them at most: about 40 m on a street, 50 to 80 m for 11 and 33 kV, 300 to 400 m between towers' }),
      button('Fill in poles', () => fillIn(e)),
      note(`${r.poles} pole${r.poles === 1 ? '' : 's'}, one on each node; a gap has no wires across it.`),
    ]),
    ...powerLinePath.panel(e),
  ], { tone: 'selection', key: 'powerline' })];
}
