// The hero's house and his dock (src/home/city.ts): two things under "The hero's house" in Layers, clicked in the view, moved and turned on the ground with the gizmo, and under the house its
// parts by name (walls, rooms, glass, doors, furniture, plants), each shown or hidden with its eye. What lies about it (the lawn, the way to the sea, the drive, the plants, the lamps, the boats,
// the eased land) are things of the city's own, each in its own place. Saved in world.json `settings.home`, only what is not as it was first built; the dock goes with the house until it is moved.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import type { SettingValue } from '../../data/worldEdits';
import { homePlaces, type HomePlace } from '../../home/city';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';

export const HOME_ROWS = 'g:home', KEY = 'home', HOUSE = 'home:house', DOCK = 'home:dock';
/** its parts: the name each is saved by, and the one it goes by in Layers */
export const PART_NAMES: readonly [string, string][] = [['building', 'Walls, roof and balcony'], ['rooms', 'Rooms'], ['glass', 'Windows'], ['doors', 'Doors'], ['furniture', 'Furniture'], ['plants', 'Plants in beds and pots']];
const part = (e: EntityBase): string | null => (e.id.startsWith('home:part:') ? e.id.slice(10) : null);
export const stands = (e: EntityBase): boolean => e.id === HOUSE || e.id === DOCK;
const deg = Math.PI / 180, first = homePlaces(undefined), turned = (r: number): number => +((((r / deg) % 360) + 360) % 360).toFixed(2);
const thing = (id: string, name: string, p: HomePlace, on: boolean): EntityBase => entity({ id, name, kind: 'home', parentId: HOME_ROWS, position: [p.east, p.up, -p.north], rotation: [0, p.turn, 0], visible: on, data: { undeletable: true } });

/** what differs from how they were first built */
function write(): void {
  const s = useEditor.getState().entities, h = s[HOUSE], d = s[DOCK]; if (!h || !d) return; const out: Record<string, SettingValue> = {}, off: string[] = [], was = homePlaces(host().worldEdits.data.settings[KEY]);
  const w = worldOf(h), x = +w.x.toFixed(2), y = +(-w.z).toFixed(2), turn = turned(w.rotationY);
  if (Math.hypot(x - first.house.east, y - first.house.north) > 0.02) { out.x = x; out.y = y; out.up = +(host().terrain.heightAt(x, y) + 0.45).toFixed(2); } if (Math.abs(turn - turned(first.house.turn)) > 0.02) out.turn = turn;
  // (the dock goes with the house until it is moved by hand: where its row stands is neither where the house was nor where it is)
  const k = worldOf(d), dx = +k.x.toFixed(2), dy = +(-k.z).toFixed(2), dt = turned(k.rotationY), goes = homePlaces({ ...out, turn: out.turn ?? turned(first.house.turn) } as Record<string, unknown>).dock;
  const away = (q: HomePlace): boolean => Math.hypot(dx - q.east, dy - q.north) > 0.03 || Math.abs(dt - turned(q.turn)) > 0.03;
  if (away(goes) && !was.dock.own && !away(was.dock)) useEditor.setState((t) => ({ entities: { ...t.entities, [DOCK]: { ...t.entities[DOCK], position: [goes.east, goes.up, -goes.north], rotation: [0, goes.turn, 0] } } }));
  else if (away(goes)) { out.dockX = dx; out.dockY = dy; out.dockTurn = dt; }
  for (const [id] of PART_NAMES) { const e = s[`home:part:${id}`]; if ((e && !shown(e)) || !shown(h)) off.push(id); } if (!shown(d)) off.push('dock'); if (off.length) out.hidden = off.join(',');
  host().worldEdits.put('settings', KEY, Object.keys(out).length ? out : undefined); host().home()?.relay();
}
let queued = false;
const later = (): void => { if (queued || teardown.on) return; queued = true; queueMicrotask(() => { queued = false; write(); }); };
const RAY = new THREE.Raycaster();
function hit(probe: MenuProbe): MenuHitCandidate | null {
  const h = host().home(); if (!h) return null; RAY.ray.copy(probe.ray); RAY.far = 2000; const o = h.pick(RAY); if (!o) return null;
  // (something in front of it leaves the click to that)
  const p = pickPoint(probe.pointer.x, probe.pointer.y); if (p && probe.ray.origin.distanceTo(p) < o.distance - 1.5) return null;
  return { entityId: `home:${o.key}`, kind: 'home', subject: null, specificity: MENU_HIT.BODY + 1, distance: o.distance };
}

export function homeModule(): AccraModule {
  const rows = (): EntityBase[] => {
    const p = homePlaces(host().worldEdits.data.settings[KEY]), off = p.house.hidden, all = PART_NAMES.every(([k]) => off.includes(k));
    return [entity({ id: HOME_ROWS, name: 'The hero’s house', kind: 'home', data: { undeletable: true } }), thing(HOUSE, 'House', p.house, !all), ...PART_NAMES.map(([k, name]) => entity({ id: `home:part:${k}`, name, kind: 'home', parentId: HOUSE, visible: all || !off.includes(k), data: { undeletable: true } })), thing(DOCK, 'Dock and its stairs', p.dock, !off.includes('dock'))];
  };
  return {
    id: 'home', title: 'The hero’s house', kind: 'home', seed: rows, rows, apply: later, removed() { /* undeletable */ }, save: write,
    gizmo: (e) => (stands(e) ? { translate: true, rotate: true, planar: true, turn: true } : null),
    duplicable: () => false,
    bounds(e, out) { const h = host().home(), b = new THREE.Box3(); out.makeEmpty(); for (const k of e.id === DOCK ? ['dock'] : e.id === HOME_ROWS ? ['house', 'dock'] : ['house']) if (h?.box(k, b)) out.union(b); return !out.isEmpty(); },
    contextMenu: { hitTest: hit, provider: () => null },
  };
}
export const isPart = (e: EntityBase): boolean => part(e) !== null;
