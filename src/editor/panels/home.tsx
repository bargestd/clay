// The hero's house's Properties (its module: src/editor/modules/home.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { DOCK, HOUSE, isPart, PART_NAMES } from '../modules/home';
import { group, note, row, section, toggle, type Items } from '../ui/panel/items';

export function homePanel(e: EntityBase): Items {
  const s = useEditor.getState(), made = host().home()?.stats().made === true, far = made ? null : note('It is drawn once you are within 1.6 km of it.');
  const parts = PART_NAMES.map(([id, name]) => { const k = `home:part:${id}`; return toggle(name, s.entities[k]?.visible !== false, (v) => useEditor.getState().updateEntities([k], { visible: v }, v ? `Show ${name.toLowerCase()}` : `Hide ${name.toLowerCase()}`)); });
  if (e.id === DOCK) return [group(e.name, [section('Dock', [note('It goes with the house until you move it by itself. His boat and his jet ski are placed things of their own: move them with it.', { tone: 'tip' }), far].filter(Boolean) as Items)], { tone: 'selection', key: 'home-dock' })];
  if (isPart(e)) return [group(e.name, [section('Part of the house', [note('The eye in Layers, or the switch on the house itself, shows or hides it.')])], { tone: 'selection', key: 'home-part' })];
  return [group(e.id === HOUSE ? 'The hero’s house' : e.name, [
    section('House', [row('Floors', '2'), row('Rooms', '16'), note('A new game begins in his room, upstairs. Moved, he wakes wherever it stands.', { tone: 'tip' }), far].filter(Boolean) as Items),
    section('Shown', parts),
  ], { tone: 'selection', key: 'home' })];
}
