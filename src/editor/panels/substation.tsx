// The Properties of a substation (src/editor/modules/substations.tsx; what one can be: src/render/grid/doc.ts): the part picked, what it is
// made of, its building, and what is about it (walls, gates and ground, each the game's own with its own Properties).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { button, buttons, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { GEAR, YARD_DEFAULT, partName, type Transformer, type Yard } from '../../render/grid/doc';
import { aboutOf, addThing, editYard, gridNow, isYard, ownPart, setPart, useYards, wallAgain } from '../modules/substations';
import { yardIdOf } from '../yardFrame';

const GEARS = GEAR.map((label, value) => ({ value: String(value), label })).filter((g) => g.value !== '17');
let newGear = '16', newWall: Yard['wall'] = 'block';

export function substationPanel(e: EntityBase): Items {
  const { part } = useYards();
  // (what is filed under it, as rows come and go)
  const names = useEditor((s) => Object.values(s.entities).filter((c) => c.parentId === e.id).map((c) => `${c.id}\n${c.name}`).join('\n\n'));
  if (!isYard(e)) return [note('The substations placed: the Substation tool (Scene) puts another on the ground.')];
  const y = { ...structuredClone(YARD_DEFAULT), ...e.data } as Yard, set = (p: Partial<Yard>, label = 'Substation'): void => editYard(e.id, p, label);
  const o = part >= 0 ? ownPart(e, part) : null, t = part >= 0 ? gridNow()?.things(yardIdOf(e)).find((v) => v.part === part) : undefined, gone = Object.entries(y.own).filter(([, v]) => v.hidden);
  const about = names ? names.split('\n\n').map((n) => n.split('\n')) : [], walls = aboutOf(e.id);
  return [
    o && group(partName(part), [
      t && row('Is', GEAR[t.gear]),
      slider('To the right', o.right ?? 0, [-60, 60, 0.1], (x) => setPart(e.id, part, { right: x }), { suffix: 'm', hint: 'From where the layout puts it; or drag it in the view' }),
      slider('Forward', o.forward ?? 0, [-60, 60, 0.1], (x) => setPart(e.id, part, { forward: x }), { suffix: 'm' }),
      slider('Turned', o.turn_deg ?? 0, [-180, 180, 1], (x) => setPart(e.id, part, { turn_deg: x }), { suffix: '°' }),
      buttons(button('Take it out', () => setPart(e.id, part, { hidden: true }, 'Take out part')), part % 32 !== 21 && button('As laid out', () => setPart(e.id, part, { right: null, forward: null, turn_deg: null })), button('The whole substation', () => useYards.setState({ part: -1 }))),
    ], { tone: 'selection', key: 'substation-part' }),
    group(e.name, [
      section('What it is', [
        select('High voltage', String(y.kv), [{ value: '161', label: '161 kV, open' }, { value: '33', label: '33 kV, neighbourhood' }], (x) => set({ kv: Number(x) as 161 | 33, transformer: x === '33' ? 'small' : 'fins' }, 'Voltage')),
        slider('Lines in', y.lines, [0, 12, 1], (x) => set({ lines: x }, 'Lines')),
        y.kv === 33 && select('Laid out', y.layout, [{ value: 'rows', label: 'Lines down to transformers' }, { value: 'sides', label: 'Bays both sides, transformers apart' }], (x) => set({ layout: x as Yard['layout'] }, 'Layout')),
        !(y.layout === 'sides' && y.kv === 33) && toggle('Lines come by cable', y.cables, (x) => set({ cables: x }, 'Cables')),
        toggle('Floodlights', y.floodlights, (x) => set({ floodlights: x }, 'Floodlights')),
        slider('Age', y.age, [0, 1, 0.01], (x) => set({ age: x }, 'Age'), { hint: '0 new, 1 old and rusty' }),
      ]),
      section('Transformers', [
        slider('How many', y.transformers, [0, 8, 1], (x) => set({ transformers: x }, 'Transformers')),
        select('Kind', y.transformer, [{ value: 'fins', label: 'Big, with fins' }, { value: 'fans', label: 'Big, with fans' }, { value: 'small', label: 'Small, 33/11 kV' }], (x) => set({ transformer: x as Transformer }, 'Transformer')),
        select('Paint', y.paint, [['', 'Grey, as they come'], ['#3f5a46', 'Green'], ['#8f8a72', 'Buff'], ['#4d6a86', 'Blue-grey']].map(([value, label]) => ({ value, label })), (x) => set({ paint: x }, 'Paint')),
        toggle('Fire walls between', y.fire_walls, (x) => set({ fire_walls: x }, 'Fire walls')),
        y.layout === 'sides' && y.kv === 33 && slider('Their pen, to the right', y.pen_at[0], [-60, 60, 0.1], (x) => set({ pen_at: [x, y.pen_at[1]] }, 'Pen'), { suffix: 'm' }),
        y.layout === 'sides' && y.kv === 33 && slider('Their pen, forward', y.pen_at[1], [-60, 60, 0.1], (x) => set({ pen_at: [y.pen_at[0], x] }, 'Pen'), { suffix: 'm' }),
        y.layout === 'sides' && y.kv === 33 && slider('Their pen, turned', y.pen_turn_deg, [-180, 180, 0.5], (x) => set({ pen_turn_deg: x }, 'Pen'), { suffix: '°' }),
      ]),
      section('Control building', [
        select('Stands', y.building, [{ value: 'none', label: 'None' }, { value: 'left', label: 'On the left' }, { value: 'right', label: 'On the right' }], (x) => set({ building: x as Yard['building'] }, 'Control building')),
        y.building !== 'none' && slider('Length', y.building_m[0], [5, 40, 0.5], (x) => set({ building_m: [x, y.building_m[1]] }, 'Control building'), { suffix: 'm' }),
        y.building !== 'none' && slider('Depth', y.building_m[1], [4, 30, 0.5], (x) => set({ building_m: [y.building_m[0], x] }, 'Control building'), { suffix: 'm' }),
      ]),
      section('Parts', [
        o === null && note('Click a part of it in the view for that part alone.'),
        select('Add', newGear, GEARS, (x) => { newGear = x; useYards.setState((s) => ({ version: s.version + 1 })); }),
        buttons(button('Add it', () => addThing(e.id, Number(newGear))), gone.length > 0 && button(`Put back what was taken out (${gone.length})`, () => { const own = { ...y.own }; for (const [k, v] of gone) { const { hidden: _, ...rest } = v; if (Object.keys(rest).length) own[Number(k)] = rest; else delete own[Number(k)]; } set({ own }, 'Put parts back'); })),
      ]),
      section('Walls, gates and ground', [
        ...about.map(([id, name]) => button(name, () => useEditor.getState().select([id], false), { title: 'Its own Properties' })),
        select('Round it', newWall, [{ value: 'block', label: 'A block wall and a gate' }, { value: 'mesh', label: 'A mesh fence' }, { value: 'none', label: 'Nothing' }], (x) => { newWall = x as Yard['wall']; useYards.setState((s) => ({ version: s.version + 1 })); }),
        button(walls.length ? 'Lay them again, to its size' : 'Lay them', () => wallAgain(e, newWall), { title: 'New walls, gate and gravel to the size it now has, in place of those it has' }),
      ]),
    ], { tone: 'selection', key: 'substation' }),
  ].filter(Boolean) as Items;
}
