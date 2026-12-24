// A Splash point's Properties, and its group's (their module: src/editor/modules/splashPoints.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { SPLASHES_GROUP, changeSplash, isSplash, splashRec } from '../modules/splashPoints';
import { armTool } from '../toolAvailability';
import { button, group, note, row, type Items } from '../ui/panel/items';
import { splashSettings } from './shoreLineSettings';

export function splashPanel(e: EntityBase): Items {
  const s = useEditor.getState();
  if (e.id === SPLASHES_GROUP) return [group(e.name, [
    row('Splash points', `${Object.values(s.entities).filter(isSplash).length || 'none'}`),
    button('Place a splash point', () => { armTool('place.splash', 'Splash Point'); }, { title: 'Click the rock, the wall or the water it comes from' }),
    note('Places that throw water up: spray off a rock, a blowhole. Feet, wheels and things that fall in splash by themselves.', { inline: true })], { tone: 'selection', key: 'splashes' })];
  if (!isSplash(e)) return [];
  const all = s.selectedIds.includes(e.id) ? s.selectedIds.filter((x) => s.entities[x] && isSplash(s.entities[x])) : [e.id];
  return [group(e.name, [
    all.length > 1 && note(`Changes go to the ${all.length} splash points picked.`, { inline: true }),
    ...splashSettings(splashRec(e), (f, what) => { if (what) s.pushHistory(what); for (const id of all) changeSplash(id, f); }),
  ], { tone: 'selection', key: 'splash' })];
}
