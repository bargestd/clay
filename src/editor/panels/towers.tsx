// The Properties of a power line whose poles are steel lattice towers (src/editor/panels/powerLine.tsx hands it here; what a tower
// and a line of them can be: src/render/grid/doc.ts; drawn by src/render/grid/city.ts): the line, the towers picked, their path.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData } from '../ui/props';
import { button, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { pickedNodes, picksVersion, subscribePicks } from '../draw';
import { gapsIn } from '../paths';
import { powerLinePath, recOf, towerOf, towersTold } from '../modules/powerLines';
import { POLE_KINDS, POLE_SPECS } from '../../data/powerLines';
import type { TowerLook } from '../../render/grid/city';
import { LINE_DEFAULT, TOWERS, type NodeOwn, type TowerKind, type Volts } from '../../render/grid/doc';

const KINDS = (Object.keys(TOWERS) as TowerKind[]).map((k) => ({ value: k, label: TOWERS[k].label }));

/** part of the line's look, or of the towers' own, as one step (a slider's drag is one: setData keeps the step open) */
function setLook(e: EntityBase, patch: TowerLook, label: string, more: Record<string, unknown> = {}): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const grid = { ...(cur.data.grid as TowerLook | undefined), ...patch } as Record<string, unknown>;
  // (what is as every line has it is not kept)
  for (const k of Object.keys(grid)) if (k !== 'tower' && JSON.stringify(grid[k]) === JSON.stringify((LINE_DEFAULT as Record<string, unknown>)[k])) delete grid[k];
  s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, grid, ...more } });
}
const drag = (e: EntityBase, patch: TowerLook): void => setData(e.id, 'grid', { ...(useEditor.getState().entities[e.id]?.data.grid as TowerLook | undefined), ...patch });

export function towerItems(e: EntityBase, setPole: (kind: string) => void, fillIn: () => void): Items | null {
  // (the picked nodes: the line picked alone)
  useSyncExternalStore(subscribePicks, picksVersion);
  const sel = useEditor((st) => st.selectedIds), d = e.data;
  if (d.pole !== 'pylon') return null;
  const r = recOf(e), pts = r.pts ?? [], l = { ...LINE_DEFAULT, ...r.grid, tower: towerOf(r) }, spec = TOWERS[l.tower], told = towersTold(e), gaps = gapsIn(d, pts.length);
  const which = sel.length === 1 && sel[0] === e.id ? pickedNodes().filter((i) => i < pts.length) : [], n = which[0];
  const own = (o: { [K in keyof NodeOwn]: NodeOwn[K] | null }): void => {
    const all: Record<number, NodeOwn> = { ...l.own };
    for (const i of which) { const c = { ...all[i], ...o } as Record<string, unknown>; for (const k of Object.keys(c)) if (c[k] === null) delete c[k]; if (Object.keys(c).length) all[i] = c as NodeOwn; else delete all[i]; }
    setLook(e, { own: all }, which.length > 1 ? 'Towers' : 'Tower');
  };
  const o: NodeOwn = n === undefined ? {} : l.own[n] ?? {}, next = n === undefined ? undefined : pts[n + 1], lows = told?.clear.filter((c) => c < 1e6) ?? [];
  return [group(e.name, [
    section('Towers', [
      select('Pole', 'pylon', POLE_KINDS.map((k) => ({ value: k, label: POLE_SPECS[k].label })), setPole, { hint: 'What stands on each node: steel towers here; timber or concrete for a street' }),
      select('Kind', l.tower, KINDS, (x) => { const t = x as TowerKind; setLook(e, { tower: t, kv: t === 'delta' ? 330 : t === 'low' || t === 'terminal' ? 33 : l.kv === 33 || l.tower === 'delta' ? 161 : l.kv, twin: t === 'delta' ? true : l.tower === 'delta' ? false : l.twin }, 'Tower kind', { height: TOWERS[t].height_m, interval: TOWERS[t].span_m }); },
        { hint: `${spec.wires}; how each stands in Accra: docs/research/power-grid` }),
      slider('Height (m)', Number(d.height), [spec.height_m - 6, spec.height_m + 18, 3], (v) => setData(e.id, 'height', v), { history: 'Tower height', hint: `By the 3 m a foot goes up in; at ${spec.height_m} m each is as tall as its wires need over the ground` }),
      slider('Age', l.age, [0, 1, 0.01], (v) => drag(e, { age: v }), { history: 'Age', hint: '0 new and grey, 1 old and rusty' }),
      toggle('Red lamps on top', l.lamps, (v) => setLook(e, { lamps: v }, 'Red lamps')),
      told && row('Stand', told.heights.length ? `${[...new Set([Math.min(...told.heights), Math.max(...told.heights)].map((h) => h.toFixed(1)))].join(' to ')} m high` : 'not drawn'),
    ]),
    section('Wires', [
      select('Voltage', String(l.kv), [33, 161, 330].map((v) => ({ value: String(v), label: `${v} kV` })), (v) => setLook(e, { kv: Number(v) as Volts }, 'Voltage'), { hint: 'How long the insulators are and how thick the wires' }),
      toggle('Two wires a phase', l.twin, (v) => setLook(e, { twin: v }, 'Wires')),
      slider('Least height over the ground', l.clearance_m, [4, 25, 0.5], (v) => drag(e, { clearance_m: v }), { suffix: 'm', history: 'Clearance', hint: 'The towers grow taller until the wires hang no lower' }),
      slider('Slack', l.slack, [0.4, 2.5, 0.05], (v) => drag(e, { slack: v }), { history: 'Slack' }),
      lows.length > 0 && row('Lowest', `${Math.min(...lows).toFixed(1)} m over the ground`),
    ]),
    n === undefined ? note('Pick a node for that tower\'s own kind, foot and build (Ctrl or ⌘ click adds more).')
      : section(which.length > 1 ? `${which.length} towers picked` : `Tower ${n + 1} of ${pts.length}`, [
        select('Its kind', o.tower ?? '', [{ value: '', label: `As the line: ${spec.label}` }, ...KINDS], (x) => own({ tower: x ? (x as TowerKind) : null })),
        select('Its foot', String(o.steps ?? ''), [{ value: '', label: 'As the line' }, ...[-2, -1, 0, 1, 2, 3, 4, 5, 6].map((k) => ({ value: String(k), label: k ? `${k > 0 ? '+' : '−'}${Math.abs(k) * 3} m` : 'Standard' }))], (x) => own({ steps: x === '' ? null : Number(x) })),
        select('Its build', o.stout === undefined ? '' : o.stout ? 'stout' : 'slim', [{ value: '', label: 'As the line needs' }, { value: 'slim', label: 'Light: wires hang from it' }, { value: 'stout', label: 'Stout: wires pull on it' }], (x) => own({ stout: x === '' ? null : x === 'stout' })),
        next && row('To the next', gaps.includes(n) ? 'no wires' : `${Math.round(Math.hypot(next[0] - pts[n][0], next[1] - pts[n][1]))} m`),
      ], { key: 'towers-picked' }),
    section('Spacing', [
      slider('Spacing (m)', Number(d.interval), [60, 480, 5], (v) => setData(e.id, 'interval', v), { history: 'Spacing', hint: 'How far apart Fill in towers puts them at most' }),
      button('Fill in towers', fillIn),
      note(`${pts.length} tower${pts.length === 1 ? '' : 's'}, one on each node; a gap has no wires across it.`),
    ]),
    ...powerLinePath.panel(e),
  ], { tone: 'selection', key: 'powerline' })];
}
