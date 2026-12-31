// The Properties of lights: one placed on its own (or several picked), the group's (the kind the tool places, all of them in a list), and the
// lights a model carries, on the copy picked (src/editor/modules/lights.tsx; the fields: src/editor/lights/pane.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { KIND_OPTIONS, lightSections } from '../lights/pane';
import { badgeOf } from '../lights/view';
import type { ButtonItem } from '../ui/panel/items';
import { button, buttons, custom, group, note, row, section, select, type Items } from '../ui/panel/items';
import { host } from '../host';
import { FIELDS, KINDS, TYPES, type LightDoc } from '../../render/lights/doc';
import { LANDMARK, modelIdOf } from '../../render/lights/gameLights';
import { LAMPED } from '../../gen/landmarkLamps';
import { copyOf, editLights, isLight, pickedLights, say, useLights } from '../modules/lights';
import { recOf } from '../modules/placedAssets';

const candela = (l: LightDoc): number => host().localLights?.candela(TYPES.indexOf(l.type), l.lumens, l.beam_full_deg, l.beam_gone_deg) ?? 0;
/** a slider for a place: twenty metres either way of where it is, to the centimetre */
const span = (v: number): [number, number, number] => [Math.floor(v / 20) * 20 - 20, Math.floor(v / 20) * 20 + 40, 0.01];
const fixedTo = (l: LightDoc): string => (host().lights.book.plane(l) ? 'a surface: its light stops there' : 'nothing within 35 cm');
const drawn = (): Items[number] => {
  const q = host().q;
  return note(q.lights > 0 ? `On this quality the ${q.lights} lights that matter most within ${q.lightsRadius} m of the view are drawn${q.lightShadows ? `, ${q.lightShadows} with a shadow` : ''}.` : 'On this quality (Low) a light shows its glow and its lit face, and lights nothing.', { inline: true });
};
function List({ lights }: { lights: readonly LightDoc[] }) {
  const picked = pickedLights();
  return <div className="li-list" role="listbox" aria-label="Lights">{lights.map((l) => <button key={l.id} type="button" role="option" aria-selected={picked.includes(l.id)} className={`${picked.includes(l.id) ? 'on' : ''}${l.hidden ? ' off' : ''}`}
    onClick={(e) => { if (l.id.includes('/')) useLights.setState({ open: l.id }); else useEditor.getState().select([`lgt:${l.id}`], e.ctrlKey || e.metaKey); }}>
    <span><i style={{ background: badgeOf(l) }} />{l.name}</span><span>{l.lumens.toLocaleString()} lm</span></button>)}</div>;
}
const kindSelect = (l: LightDoc): Items[number] => select('Kind', l.kind, [...KIND_OPTIONS, ...(KINDS[l.kind] ? [] : [{ value: l.kind, label: 'Custom' }])], (kind) => { if (KINDS[kind]) editLights({ kind }); },
  { hint: 'Sets its light, colour, shape and how it burns; everything can be changed after' });
const solo = (ids: string[]): ButtonItem => {
  const b = host().lights.book, on = b.solo.length > 0;
  return button(on ? 'All lights' : 'Solo', () => { host().lights.quiet(() => { b.solo = on ? [] : ids; }); useLights.setState((s) => ({ version: s.version + 1 })); }, { active: on, title: 'Only this one of the placed lights is lit, while you look at it' });
};

/** a light's pane, or the group's */
export function lightPanel(e: EntityBase): Items {
  useLights((s) => s.version);
  const kind = useLights((s) => s.kind), b = host().lights.book;
  if (!isLight(e)) return [group('Lights', [
    select('The Light tool places', kind, KIND_OPTIONS, (v) => useLights.setState({ kind: v })),
    row('Gives', `${(KINDS[kind].set.lumens ?? 0).toLocaleString()} lm${KINDS[kind].from === 'estimate' ? ', our estimate' : ', from a data sheet or a test'}`),
    button('Place it', () => useEditor.getState().setTool('place.light')),
    row('Placed', String(b.lights.length)), row('Models that carry lights', String(Object.values(b.models).filter((m) => m.lights.length).length)),
    b.lights.length > 0 && custom('all', () => <List lights={b.lights.slice(0, 300)} />),
    drawn(),
  ], { tone: 'selection', key: 'lights' })];
  const ids = pickedLights(), l = b.get(ids[0] ?? '');
  if (!l) return [];
  return [group(ids.length > 1 ? `${ids.length} lights` : l.name, [
    ids.length > 1 && note(`What you change is set on all of them. The values shown are ${l.name}'s.`, { inline: true }),
    kindSelect(l),
    ...lightSections(l, { edit: (p) => editLights(p), own: new Set(), candela, place: l.at_m.map(span) }, fixedTo(l)),
    buttons(solo(ids), button('Duplicate', () => useEditor.getState().duplicateEntities(useEditor.getState().selectedIds)), button('Delete', () => useEditor.getState().removeEntities(useEditor.getState().selectedIds))),
    drawn(),
  ], { tone: 'selection', key: 'light' })];
}

/** the lights the picked copy's model carries: an asset's, a hand-built model's */
export function useCarriedLights(e: EntityBase, name: string, openModel: (() => void) | null): Items[number] {
  useLights((s) => s.version);
  const { open, every } = useLights(), kind = useLights((s) => s.kind), L = host().lights, b = L.book, copy = copyOf(e), lid = e.kind === 'landmark' ? String(e.data.lid) : '', model = lid ? LANDMARK + lid : modelIdOf(recOf(e));
  if (!lid && model.startsWith(LANDMARK)) return false;
  const carried = b.models[model]?.lights ?? [], lights = carried.flatMap((m) => b.get(`${copy}/${m.id}`) ?? []), copies = b.entities.filter((x) => x.model === model).length;
  const l = lights.find((x) => x.id === open), own = l ? (Object.keys(b.changesOf(l.id)).filter((k) => k !== 'fixed') as (keyof LightDoc)[]) : [];
  const shut = lid && LAMPED.test(lid) && !b.models[model];
  const add = (): void => {
    // (in the middle of it, two metres up, on every copy: then moved by its handles)
    const w = say(b.addToModel(model, name, [{ kind, at_m: [0, 0, lid ? host().terrain.heightAt(e.position[0], -e.position[2]) + 2 : 2] }]));
    if (w.ok) { L.derive(); useLights.setState((s) => ({ open: `${copy}/${w.ids[0]}`, version: s.version + 1 })); }
  };
  return section('Its lights', [
    shut ? note('Its lamps are as its script hung them. Taken in hand, each can be changed.', { inline: true }) : false,
    shut ? button('Take its lamps in hand', () => void L.own(lid)) : false,
    lights.length > 0 && custom('carried', () => <List lights={lights} />),
    !shut && select('Add', kind, KIND_OPTIONS, (v) => useLights.setState({ kind: v })),
    !shut && buttons(button(lid ? 'Add it to the model' : 'Add it to every copy', add), openModel && button('In the model editor', openModel, { title: 'The model alone, with its lights: what is set there is for every copy' })),
    !shut && lights.length === 0 && carried.length > 0 && note('Hidden, or not drawn yet: its lights show with it.', { inline: true }),
    l && group(l.name, [
      !lid && select('A change is for', every ? 'model' : 'copy', [{ value: 'copy', label: 'This copy' }, { value: 'model', label: `Every copy (${copies})` }], (v) => useLights.setState({ every: v === 'model' })),
      row('This copy has its own', own.length ? own.map((k) => FIELDS[k]?.label ?? k).join(', ') : 'nothing'),
      own.length > 0 && buttons(button('Back to the model', () => say(b.revert([l.id]))), button('Make it the model\'s', () => say(b.apply([l.id])))),
      kindSelect(l),
      ...lightSections(l, { edit: (p) => editLights(p, [l.id]), own: new Set(own), candela, place: l.at_m.map(span) }, fixedTo(l)),
      buttons(solo([l.id]), button(l.hidden ? 'Show' : 'Hide on this copy', () => { say(b.set([{ id: l.id, hidden: !l.hidden }])); }), button('Take it out of the model', () => { say(b.removeFromModel(model, [l.id.split('/')[1]])); L.derive(); })),
      drawn(),
    ], { key: 'carried-light' }),
  ], { key: 'carried', open: lights.length > 0 });
}
