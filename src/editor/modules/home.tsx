// The hero's house and his dock (src/home/city.ts): two things under "The hero's house" in Layers, clicked in the view, moved and turned on the ground with the gizmo, and under the house its
// parts by name (walls, rooms, glass, doors, furniture, plants), each shown or hidden with its eye. What lies about it (the lawn, the way to the sea, the drive, the plants, the lamps, the boats,
// the eased land) are things of the city's own, each in its own place. Saved in world.json `settings.home`, only what is not as it was first built; the dock goes with the house until it is moved.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import type { SettingValue } from '../../data/worldEdits';
import { homePlaces, homeThings, type HomePlace } from '../../home/city';
import { LIST, type Spot } from '../../home/house';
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

// ---- its furniture, each piece by itself: in its own place, in what it stands on (a lamp goes with its bedside table), in Furniture
const THING = 'home:thing:', NAMES: Record<string, string> = { 'bed-grey': 'Bed, grey', 'bed-quilt': 'Bed, quilt', 'bed-ribbed': 'Bed, ribbed', 'bed-stripe': 'Bed, striped', bedside: 'Bedside table', 'chair-task': 'Desk chair', cinema: 'Cinema seat', 'dresser-2': 'Dresser', 'fix-roll': 'Toilet roll', 'fix-towel': 'Towel', 'fix-wc': 'Toilet', folded: 'Folded clothes', 'lamp-table': 'Table lamp', kitchen: 'Cooker and sink', 'monitor-24': 'Monitor', 'pack-bowl': 'Bowl', 'pack-coffee': 'Coffee machine', 'pack-diner': 'Dining chair', 'pack-lounge': 'Low table', 'pack-plates': 'Plates', 'pack-sofa': 'Sofa', 'phone-flat': 'Phone', 'plantain-ripe': 'Plantain', 'scent-square': 'Scent', 'stand-round': 'Clothes stand', sub: 'Bass speaker', washer: 'Washing machine', 'watch-gold': 'Watch' };
const called = (id: string): string => NAMES[id] ?? ((s) => s[0].toUpperCase() + s.slice(1))(id.replace(/^(wear|shoe|pot|parasol)-(.*)$/, (_, a: string, b: string) => (a === 'pot' ? `${b} pot` : a === 'parasol' ? 'parasol' : b)).replace(/-/g, ' '));
const roomOf = (x: number, y: number, z: number): string => LIST.rooms.find(([, x0, y0, x1, y1, f]) => x > x0 && x < x1 && y > y0 && y < y1 && z > f - 0.3 && z < f + 2.9)?.[0] ?? (z > 3 ? 'Balcony' : 'Outside');
export const isThing = (e: EntityBase): boolean => e.id.startsWith(THING);
const made = (key: string): (typeof LIST.stuff)[string][number] | undefined => { const k = key.lastIndexOf('.'); return LIST.stuff[key.slice(0, k)]?.[+key.slice(k + 1)]; };
function things(to: Map<string, Spot | null>): EntityBase[] {
  const at = (key: string): Spot => to.get(key) ?? (made(key)!.slice(0, 4) as Spot);
  return Object.entries(LIST.stuff).flatMap(([id, l]) => l.map((was, i) => {
    const key = `${id}.${i}`, [x, y, z, turn] = at(key), on = was[6], room = roomOf(was[0], was[1], was[2]); let position: EntityBase['position'] = [x, z, -y], spin = turn * deg;
    if (on) { const b = at(on), a = b[3] * deg, c = Math.cos(a), s = Math.sin(a), dx = x - b[0], dy = y - b[1]; position = [dx * c + dy * s, z - b[2], -(dy * c - dx * s)]; spin -= a; }
    return entity({ id: THING + key, name: `${called(id)} (${room.toLowerCase()})`, kind: 'home', parentId: on ? THING + on : 'home:part:furniture', position, rotation: [0, spin, 0], visible: to.get(key) !== null, data: { undeletable: true } });
  }));
}
/** those that stand elsewhere than they were made, or are hidden, as saved */
function moved(s: Record<string, EntityBase>, house: EntityBase): string {
  const h = worldOf(house), c = Math.cos(h.rotationY), q = Math.sin(h.rotationY), out: string[] = [];
  for (const [id, l] of Object.entries(LIST.stuff)) l.forEach((was, i) => {
    const e = s[`${THING}${id}.${i}`]; if (!e) return; if (!e.visible) { out.push(`${id}.${i}:-`); return; } const w = worldOf(e), dx = w.x - h.x, dy = -(w.z - h.z), x = dx * c + dy * q, y = dy * c - dx * q, z = w.y - h.y, t = turned(w.rotationY - h.rotationY), dt = Math.abs(((t - was[3] + 540) % 360) - 180);
    if (Math.hypot(x - was[0], y - was[1], z - was[2]) > 0.006 || dt > 0.3) out.push(`${id}.${i}:${+x.toFixed(3)},${+y.toFixed(3)},${+z.toFixed(3)},${t}`);
  });
  return out.join(';');
}
/** back where it was made, with what stands on it */
export function putBack(e: EntityBase): void { const was = things(new Map()).find((q) => q.id === e.id); if (was) useEditor.getState().updateEntities([e.id], { position: was.position, rotation: was.rotation, visible: true }, 'Put back'); }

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
  for (const [id] of PART_NAMES) { const e = s[`home:part:${id}`]; if ((e && !shown(e)) || !shown(h)) off.push(id); } if (!shown(d)) off.push('dock'); if (off.length) out.hidden = off.join(','); const m = moved(s, h); if (m) out.things = m;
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
    return [entity({ id: HOME_ROWS, name: 'The hero’s house', kind: 'home', data: { undeletable: true } }), thing(HOUSE, 'House', p.house, !all), ...PART_NAMES.map(([k, name]) => entity({ id: `home:part:${k}`, name, kind: 'home', parentId: HOUSE, visible: all || !off.includes(k), data: { undeletable: true } })), ...things(homeThings(host().worldEdits.data.settings[KEY])), thing(DOCK, 'Dock and its stairs', p.dock, !off.includes('dock'))];
  };
  return {
    id: 'home', title: 'The hero’s house', kind: 'home', seed: rows, rows, apply: later, removed() { /* undeletable */ }, save: write,
    gizmo: (e) => (stands(e) ? { translate: true, rotate: true, planar: true, turn: true } : isThing(e) ? { translate: true, rotate: true, turn: true } : null),
    duplicable: () => false,
    bounds(e, out) { const h = host().home(), b = new THREE.Box3(); out.makeEmpty(); for (const k of isThing(e) ? [e.id.slice(5)] : e.id === DOCK ? ['dock'] : e.id === HOME_ROWS ? ['house', 'dock'] : ['house']) if (h?.box(k, b)) out.union(b); return !out.isEmpty(); },
    contextMenu: { hitTest: hit, provider: () => null },
  };
}
export const isPart = (e: EntityBase): boolean => part(e) !== null;
