// The Properties of a project's people and of the paths they walk (src/editor/modules/ownPeople.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { personKind, POSES } from '../../data/people';
import { armedPerson, armPerson, isPerson, isWalk, openAdam, peopleNote, walkPath, whoever, whoKey } from '../modules/ownPeople';
import { armTool } from '../toolAvailability';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, group, note, row, select, slider, toggle, type Items } from '../ui/panel/items';

const all = (is: (e: EntityBase) => boolean): number => Object.values(useEditor.getState().entities).filter(is).length;
const kinds = (): { value: string; label: string }[] => whoever().map((w) => ({ value: whoKey(w), label: w.name }));
const why = (): Items => (peopleNote() ? [note(peopleNote())] : []);

export function personPanel(e: EntityBase): Items {
  if (!isPerson(e)) return [group('People', [
    select('The Person tool places', armedPerson(), kinds(), (v) => { armPerson(v); armTool('place.person', 'Person'); }),
    row('Placed', String(all(isPerson))),
    buttons(button('Make your own in Adam', openAdam)),
    note('Each one placed is somebody else. Those you make in Adam are in the list with the others.'), ...why(),
  ], { tone: 'selection', key: 'people' })];
  const own = !!e.data.character;
  const become = (v: string): void => {
    const s = useEditor.getState(), w = whoever().find((x) => whoKey(x) === v), was = own || e.name === personKind(String(e.data.who)).name;
    if (!w) return;
    s.pushHistory('Who it is'); s.updateEntity(e.id, { ...(was && { name: w.name }), data: { ...e.data, who: w.kind, character: w.character ?? '' } });
  };
  return [group(e.name, [
    select('Who', whoKey({ kind: e.data.who, character: e.data.character }), kinds(), become),
    ...(own ? [buttons(button('Open in Adam', openAdam))] : [buttons(button('Somebody else', () => setDataStep(e.id, 'seed', 1 + Math.floor(Math.random() * 9999), 'Somebody else')))]),
    select('Doing', String(e.data.pose), POSES.map((p) => ({ value: p.id, label: p.name })), (v) => setDataStep(e.id, 'pose', v, 'What they do')),
    slider('Up from the ground', Number(e.data.up ?? 0), [-2, 20, 0.01], (v) => setData(e.id, 'up', v), { history: 'Up from the ground', suffix: ' m' }),
    buttons(button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])), button('Delete', () => useEditor.getState().removeEntities([e.id]))),
    ...(e.data.pose === 'sit' ? [note('They sit as on a chair: put one under them.')] : []), ...why(),
  ], { tone: 'selection', key: 'person' })];
}

export function walkPanel(e: EntityBase): Items {
  if (!isWalk(e)) return [group('Walking paths', [
    button('Draw a path', () => armTool('peoplepath.draw', 'Path for people')),
    row('Drawn', String(all(isWalk))),
    note('People walk out on one side and back on the other, and go round whoever stands in the way. These lines are seen here, not in the game.'), ...why(),
  ], { tone: 'selection', key: 'walks' })];
  return [group(e.name, [
    slider('People', Number(e.data.people), [0, 60, 1], (v) => setData(e.id, 'people', Math.round(v)), { history: 'People on the path' }),
    slider('Width', Number(e.data.width), [1.4, 8, 0.1], (v) => setData(e.id, 'width', +v.toFixed(1)), { history: 'Path width', suffix: ' m' }),
    toggle('Goes round', !!e.data.closed, (v) => setDataStep(e.id, 'closed', v, 'Path goes round')),
    buttons(button('Other people', () => setDataStep(e.id, 'seed', 1 + Math.floor(Math.random() * 9999), 'Other people'))),
    ...walkPath.panel(e),
  ], { tone: 'selection', key: 'walk' })];
}
