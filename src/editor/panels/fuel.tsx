// A fuel station's Properties, or its totem's or a sign's (its module: src/editor/modules/fuel.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { LIVERIES } from '../../fuel/brands';
import { BRAND_LABEL } from '../../fuel/names';
import { SID, TID, addSign, baseOf, reset, rowOf } from '../modules/fuel';

const BRANDS = [...Object.keys(LIVERIES), 'generic'].map((b) => ({ value: b, label: BRAND_LABEL[b] ?? (b === 'generic' ? 'Other (generic)' : b) }));

/** a station's pane (what it is, its canopy and islands, its totem and signs), or a totem's or a sign's */
export function fuelPanel(e: EntityBase): Items {
  const sid = String(e.data.sid), part = String(e.data.part);
  const st = useEditor((s) => s.entities[SID(sid)]);
  const s = useEditor.getState();
  const pick = (id: string) => s.select([id]);
  if (part === 'totem' || part === 'sign') {
    return [group(e.name, [section(part === 'totem' ? 'Totem' : 'Entry or exit sign', [
      row('Station', st?.name ?? sid),
      part === 'sign' && select('Says', String(e.data.kind), [{ value: '0', label: 'Entry' }, { value: '1', label: 'Exit' }],
        (v) => setDataStep(e.id, 'kind', Number(v), 'Entry or exit')),
      buttons(button('Select the station', () => pick(SID(sid))), button('Remove', () => s.removeEntities([e.id]))),
      note("Move (M) and Turn (R) place it on its own; the station's own move takes it along.", { tone: 'tip' }),
    ])], { tone: 'selection', key: 'part' })];
  }
  const now = rowOf(sid), base = baseOf(sid);
  const moved = Math.hypot(now.x - base.x, now.y - base.y);
  // (a number's drag is one step: the slider opens it, the write pushes none)
  const num = (k: string, label: string, min: number, max: number, step: number) => slider(label, Number(e.data[k]), [min, max, step], (v) => setData(e.id, k, v));
  return [group(e.name, [
    section('Fuel station', [
      row('OSM', sid),
      base.n && row('Name', base.n),
      select('Brand', String(e.data.b), BRANDS, (v) => setDataStep(e.id, 'b', v, 'Brand')),
      row('Moved', moved > 0.05 ? `${moved.toFixed(1)} m` : 'no'),
      row('Facing', `${Math.round(now.h)}°`),
      base.fp && toggle('Show the building it stood on', e.data.keep === true, (v) => setDataStep(e.id, 'keep', v, 'Show the building it stood on')),
      buttons(
        button(e.visible ? 'Hide' : 'Show', () => { s.pushHistory(e.visible ? 'Hide station' : 'Show station'); s.updateEntity(e.id, { visible: !e.visible }); }),
        button('Reset to the data', () => reset(sid)),
      ),
      note('Move (M) and Turn (R): the canopy, its islands, totem and signs go together. Saved with the world edits; the chunks round it are made again.', { tone: 'tip' }),
    ]),
    section('Canopy', [
      num('L', 'Length (m)', 0, 60, 0.1),
      num('D', 'Depth (m)', 0, 30, 0.1),
      num('H', 'Height to the soffit (m)', 3.5, 8, 0.1),
      note('Length 0 leaves only the pumps.'),
    ]),
    section('Islands', [
      num('per', 'Islands along it', 1, 8, 1),
      num('rows', 'Rows of islands', 1, 4, 1),
    ]),
    section('Totem and signs', [
      buttons(
        s.entities[TID(sid)] ? button('Totem', () => pick(TID(sid))) : button('Add totem', () => addSign(sid, 'totem')),
        button('Add entry sign', () => addSign(sid, 0)),
        button('Add exit sign', () => addSign(sid, 1)),
      ),
      note('Click the totem or a sign to place it alone.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'station' })];
}
