// The Properties of the railway's rows (src/editor/modules/rail.tsx). What each has is the document's own table (src/rail/book.ts FIELDS, THINGS), so a field added there is
// here, in the train's playground and in what an agent is told, all at once.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { button, buttons, group, note, row, section, select, slider, text, toggle, type Items } from '../ui/panel/items';
import { setData, setDataStep } from '../ui/props';
import { FIELDS, THINGS, type Field, type RailLine, type Sort } from '../../rail/book';
import { isCity, isRail, railId, railNow, railPath, sortOfRow } from '../modules/rail';

const cap = (t: string): string => t[0].toUpperCase() + t.slice(1);
function field(e: EntityBase, sort: Sort, k: string): Items[number] {
  const f: Field = FIELDS[sort][k], label = f.label ?? cap(k), v = e.data[k], o = { hint: f.is }, step = (x: unknown): void => setDataStep(e.id, k, x, label);
  if (f.type === 'number') { const [a, b] = f.range!; return slider(label, v as number, [a, b, b - a > 60 ? 1 : b - a > 12 ? 0.5 : 0.05], (x) => setData(e.id, k, x), { ...o, history: label, suffix: f.unit ? ` ${f.unit}` : '' }); }
  if (f.type === 'choice') return select(label, v as string, f.of!.map((x) => ({ value: x, label: THINGS[x]?.label ?? cap(x) })), step, o);
  return f.type === 'on/off' ? toggle(label, !!v, step, o) : text(label, String(v ?? ''), step);
}
function line(e: EntityBase): Items {
  const R = railNow(), id = railId(e), way = R?.laid.way(id); if (!R || !way) return [note('The railway is still loading.')];
  const long = way.length(), d = e.data as unknown as RailLine;
  if (isCity(e)) return [group(e.name, [section('Track', [row('Length', `${(long / 1000).toFixed(1)} km`), field(e, 'lines', 'top_kmh'), note('The city\u2019s own line, with trains on it: it runs where the map has it. Crossings, stations and the rest can be put on it.')])], { tone: 'selection', key: 'rail-line' })];
  const R0 = way.radii(), n = railPath.nodes(e), gaps = d.gaps ?? [], setGap = (i: number, j: 0 | 1, x: number): void => setData(e.id, 'gaps', gaps.map((g, k) => (k === i ? (j ? [g[0], Math.max(x, g[0] + 1)] : [Math.min(x, g[1] - 1), g[1]]) : g)));
  return [group(e.name, [
    section('Track', [field(e, 'lines', 'kind'), field(e, 'lines', 'top_kmh'), field(e, 'lines', 'buffer_start'), field(e, 'lines', 'buffer_end'), row('Length', `${long.toFixed(0)} m`)]),
    n > 2 && section('Bends', Array.from({ length: Math.min(n - 2, 24) }, (_, i) => slider(`At node ${i + 2}`, Math.round(R0[i + 1]) || 700, [50, 3000, 10], (x) => setData(e.id, 'radius', { ...d.radius, [i + 1]: x }), { suffix: ' m', history: 'Bend', hint: 'its radius: as wide as this, or as wide as fits between the nodes beside it' }))),
    section('Rails taken up', [
      ...gaps.flatMap((g, i) => [slider('From', g[0], [0, Math.ceil(long), 1], (x) => setGap(i, 0, x), { suffix: ' m', history: 'Rails taken up' }), slider('To', g[1], [0, Math.ceil(long), 1], (x) => setGap(i, 1, x), { suffix: ' m', history: 'Rails taken up' }),
        buttons(button('Lay them again', () => setDataStep(e.id, 'gaps', gaps.filter((_, k) => k !== i), 'Lay rails again')))]),
      buttons(button('Take a stretch up', () => setDataStep(e.id, 'gaps', [...gaps, [Math.round(long / 2 - 10), Math.round(long / 2 + 10)]], 'Take rails up'))),
    ]),
    ...railPath.panel(e),
  ], { tone: 'selection', key: 'rail-line' })];
}
export function railPanel(e: EntityBase): Items {
  // (drawn again when the document puts it elsewhere)
  useEditor((s) => s.entities[e.id]);
  if (!isRail(e)) return [note('The railway: draw a line with Railway Line, put crossings, stations, platforms, signals and boards by it with Railway (both in Roads).')];
  const sort = sortOfRow(e); if (sort === 'lines') return line(e);
  const R = railNow(), on = R?.book.get(e.data.line as string)?.name ?? '';
  if (sort === 'crossings') return [group(e.name, [
    section('Crossing', [row('On', on), field(e, sort, 'surface'), field(e, sort, 'guard'), field(e, sort, 'wide_m'), !isCity(e) && field(e, sort, 'turn_deg'), !isCity(e) && field(e, sort, 'road_m')]),
    section('Signs and lines', ['warning_signs', 'stop_signs', 'stop_lines', 'bollards', 'blocks'].map((k) => field(e, sort, k))),
    isCity(e) && note('The city\u2019s own, where the map\u2019s road meets the track: it keeps its place and its road.'),
  ], { tone: 'selection', key: 'rail-crossing' })];
  const what = e.data.what as string, t = THINGS[what], big = what === 'station' || what === 'platform';
  return [group(e.name, [
    section(t.label, [note(cap(t.is) + '.'), row('Beside', on), !isCity(e) && !big && field(e, sort, 'what'), ...(t.sets ?? []).map((k) => field(e, sort, k))]),
    section('Where it stands', [field(e, sort, 'side'), field(e, sort, 'off_m'), ...(big ? [] : [field(e, sort, 'faces'), field(e, sort, 'turn_deg')])]),
  ], { tone: 'selection', key: 'rail-thing' })];
}
