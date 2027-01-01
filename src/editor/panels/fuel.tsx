// A fuel station's Properties, or those of one of its parts: its road sign, its entry and exit signs, its shop, its ground, the lowered kerbs by the road (its module:
// src/editor/modules/fuel.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { PAVE_PATTERNS, PAVE_SCHEMES, SURFACE_MATS, type PaveLook } from '../../data/worldEdits';
import { COMPANIES, type Company } from '../../fuel/atlas';
import { paveOf } from '../../fuel/ground';
import { COMPANY } from '../../fuel/names';
import type { Part, ShopKind } from '../../fuel/types';
import { LAND, SHOP, SID, TID, addPart, baseOf, groundPath, partsOf, reset, rowOf } from '../modules/fuel';

const BRANDS = COMPANIES.map((b) => ({ value: b, label: COMPANY[b].name }));
const SHOPS: { value: ShopKind; label: string }[] = [{ value: 'open', label: 'Open: one walks in' }, { value: 'glass', label: 'Lit and stocked, its door shut' }, { value: 'kiosk', label: "A cashier's cabin" }, { value: 'shut', label: 'Its shutter down' }];
const MATS = SURFACE_MATS.map(([v, l]) => ({ value: String(v), label: l }));
const opts = (l: readonly string[]) => l.map((label, i) => ({ value: String(i), label }));
const PARTS: [Part, string][] = [['name', 'Its name on the canopy'], ['lights', 'Lamps under the canopy'], ['hung', 'Signs hung under the canopy'], ['guards', 'Steel guards at the islands'], ['dress', 'Bins, oil, fire points, cones'], ['air', 'Air and water post']];
const PAVERS = 5;

/** a number of the thing's own, a drag of it one step back */
const num = (e: EntityBase) => (k: string, label: string, min: number, max: number, step: number, hint?: string) => slider(label, Number(e.data[k]), [min, max, step], (v) => setData(e.id, k, v), hint ? { hint } : {});

function partPanel(e: EntityBase, sid: string, station: string): Items {
  const s = useEditor.getState(), part = String(e.data.part), n = num(e), d = e.data;
  const end = [
    buttons(button('Select the station', () => s.select([SID(sid)])), button('Remove', () => s.removeEntities([e.id]))),
    note("Move (M) and Turn (R) place it on its own; the station's own move takes it along.", { tone: 'tip' }),
  ];
  const wrap = (title: string, items: Items, more: Items = []): Items => [group(e.name, [section(title, [row('Station', station), ...items, ...end]), ...more], { tone: 'selection', key: 'part' })];
  if (part === 'totem') return wrap('Road sign', [slider('Height (m)', Number(d.high) || 0, [0, 12, 0.1], (v) => setData(e.id, 'high', v), { hint: '0: as its company has it, 6.4 to 7.4 m' })]);
  if (part === 'sign') return wrap('Entry or exit sign', [select('Says', String(d.kind), [{ value: '0', label: 'Entry' }, { value: '1', label: 'Exit' }], (v) => setDataStep(e.id, 'kind', Number(v), 'Entry or exit'))]);
  if (part === 'kerb') return wrap('Lowered kerb', [n('len', 'Length (m)', 2, 14, 0.1), n('depth', 'Ramp behind it (m)', 0.6, 5, 0.1), note('The road is on the left of the way it points.')]);
  if (part === 'shop') return wrap('Shop', [
    select('Is', String(d.what), SHOPS, (v) => setDataStep(e.id, 'what', v, 'Shop'), { hint: 'An open one has a real room, made only near the camera. The others have a room drawn in their glass, or none' }),
    n('w', 'Width (m)', 2, 24, 0.1), n('d', 'Depth (m)', 2, 16, 0.1), note('It faces the way its arrow points.'),
  ]);
  const look = (d.pave as PaveLook | null) ?? paveOf(sid), set = (k: keyof PaveLook, v: number, label: string) => setDataStep(e.id, 'pave', { ...look, [k]: v }, label);
  return wrap('Ground', [select('Made of', String(d.mat), MATS, (v) => setDataStep(e.id, 'mat', Number(v), 'Forecourt material'))], [
    Number(d.mat) === PAVERS && section('Paving', [
      select('Pattern', String(look.pattern), opts(PAVE_PATTERNS), (v) => set('pattern', Number(v), 'Paving pattern')), select('Colours', String(look.scheme), opts(PAVE_SCHEMES), (v) => set('scheme', Number(v), 'Paving colours')),
      slider('Tone', +look.tone.toFixed(2), [0, 1, 0.01], (v) => setData(e.id, 'pave', { ...look, tone: v }), { history: 'Paving tone' }),
    ]),
    ...groundPath.panel(e),
  ]);
}

/** a station's pane (what it is, its canopy and islands, its parts), or a part's */
export function fuelPanel(e: EntityBase): Items {
  const sid = String(e.data.sid), st = useEditor((s) => s.entities[SID(sid)]), s = useEditor.getState();
  if (e.data.part !== 'station') return partPanel(e, sid, st?.name ?? sid);
  const now = rowOf(sid), base = baseOf(sid), moved = Math.hypot(now.x - base.x, now.y - base.y), n = num(e), no = (e.data.no as Part[]) ?? [], all = s.entities;
  return [group(e.name, [
    section('Fuel station', [
      select('Company', String(e.data.b), BRANDS, (v) => setDataStep(e.id, 'b', v, 'Company'), { hint: COMPANY[e.data.b as Company]?.line }),
      n('wear', 'Worn', 0, 1, 0.01, '0 just opened, 1 long neglected: faded and streaked panels, rust, stains by the pumps'),
      row('Moved', moved > 0.05 ? `${moved.toFixed(1)} m` : 'no'), row('Facing', `${Math.round(now.h)}°`),
      base.fp && toggle('Show the building it stood on', e.data.keep === true, (v) => setDataStep(e.id, 'keep', v, 'Show the building it stood on')),
      buttons(button(e.visible ? 'Hide' : 'Show', () => { s.pushHistory(e.visible ? 'Hide station' : 'Show station'); s.updateEntity(e.id, { visible: !e.visible }); }), button('Reset to the data', () => reset(sid))),
      note('Move (M) and Turn (R) take all of it along. Click a part to change it alone.', { tone: 'tip' }),
    ]),
    section('Canopy', [
      select('Form', e.data.arch ? 'arch' : 'flat', [{ value: 'flat', label: 'Flat, its name round the edge' }, { value: 'arch', label: 'Curved, portals over the islands' }], (v) => setDataStep(e.id, 'arch', v === 'arch', 'Canopy form')),
      n('L', 'Length (m)', 0, 60, 0.1, '0: no canopy, only the pumps'), n('D', 'Depth (m)', 0, 30, 0.1), n('H', 'Height to the soffit (m)', 3.5, 8, 0.1),
    ]),
    section('Islands and pumps', [
      n('per', 'Islands along it', 1, 8, 1), n('rows', 'Rows of islands', 1, 4, 1),
      select('Pumps an island', String(Number(e.data.pumps) || 0), [{ value: '0', label: 'As many as it has room for' }, { value: '1', label: 'One' }, { value: '2', label: 'Two' }], (v) => setDataStep(e.id, 'pumps', Number(v), 'Pumps an island')),
      toggle('Islands across the canopy', e.data.across === true, (v) => setDataStep(e.id, 'across', v, 'Islands across')),
    ]),
    section('Parts', [
      buttons(...partsOf(sid).map((p) => button(p.name, () => s.select([p.id])))),
      buttons(
        !all[TID(sid)] && button('Add road sign', () => addPart(sid, 'totem')), !all[SHOP(sid)] && button('Add shop', () => addPart(sid, 'shop')), !all[LAND(sid)] && button('Add ground', () => addPart(sid, 'ground')),
        button('Add entry sign', () => addPart(sid, 'entry')), button('Add exit sign', () => addPart(sid, 'exit')), button('Add lowered kerb', () => addPart(sid, 'kerb')),
      ),
      ...PARTS.map(([k, label]) => toggle(label, !no.includes(k), (v) => setDataStep(e.id, 'no', v ? no.filter((x) => x !== k) : [...no, k], label))),
    ]),
  ], { tone: 'selection', key: 'station' })];
}
