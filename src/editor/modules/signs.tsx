// Road signs placed one at a time (Kobina, 22 Oct 2026: road signs, small ones and direction boards). The Road Sign
// tool (the Roads group) puts one down where the ground is clicked, turned to face the traffic on its side of the road
// nearest (vehicles keep right); the Move gizmo moves it and its ring turns it; Properties (src/editor/panels/sign.tsx)
// sets what it is (stop, give way, a speed limit, no entry, bus stop, a street's name plate, a direction board on posts
// or over the road) and its lettering. Saved in world.json `signs`; the game puts them up with the city's own
// (src/render/signs). "Road signs" in Layers holds them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { roadIndex } from '../roadEdit';
import { pointAt, sAt } from '../../roads/roadIndex';
import type { SignPlace } from '../../data/worldEdits';
import { placedSigns } from '../../render/signs/signs';

const GROUP = 'g:signs';
export const isSign = (e: EntityBase) => e.kind === 'sign' && e.id !== GROUP;
const pidOf = (e: EntityBase): string => (e.id.startsWith('sign:') ? e.id.slice(5) : e.id);
export const KIND_NAMES: Record<SignPlace['kind'], string> = { stop: 'Stop sign', giveway: 'Give way sign', speed: 'Speed limit', noentry: 'No entry sign',
  busstop: 'Bus stop sign', name: 'Street name plate', board: 'Direction board', overhead: 'Overhead direction board',
  ramp: 'Speed ramp sign', noparking: 'No parking', nostopping: 'No stopping', keepright: 'Keep right', roundabout: 'Roundabout ahead', crossroads: 'Crossroads ahead',
  bendleft: 'Bend to the left', bendright: 'Bend to the right', crossing: 'Pedestrian crossing' };

const signs = new Map<string, SignPlace>();
const hdOf = (rotationY: number) => ((((-rotationY * 180) / Math.PI) % 360) + 360) % 360;

/** a sign as the world edits keep it, from its entity */
export function recOf(e: EntityBase): SignPlace {
  const w = worldOf(e), d = e.data, kind = (String(d.kind ?? 'stop') as SignPlace['kind']);
  const r: SignPlace = { id: pidOf(e), kind, x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), hd: +hdOf(w.rotationY).toFixed(1) };
  if (kind === 'speed') r.speed = Number(d.speed ?? 50);
  if (kind === 'name' && d.text) r.text = String(d.text);
  if ((kind === 'board' || kind === 'overhead') && Array.isArray(d.rows)) r.rows = (d.rows as SignPlace['rows'])!.map((x) => ({ arrow: x.arrow, words: x.words }));
  if (kind === 'board' || kind === 'overhead') { if (d.route) r.route = String(d.route); if (d.green) r.green = true; }
  if (typeof d.age === 'number') r.age = d.age;
  if (e.name !== KIND_NAMES[kind]) r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}

function signEntity(r: SignPlace): EntityBase {
  return entity({
    id: `sign:${r.id}`, name: r.name ?? KIND_NAMES[r.kind], kind: 'sign', parentId: GROUP,
    position: [r.x, host().terrain.heightAt(r.x, r.y), -r.y], rotation: [0, (-r.hd * Math.PI) / 180, 0], visible: !r.hidden,
    data: { kind: r.kind, speed: r.speed ?? 50, text: r.text ?? '', rows: r.rows ?? [{ arrow: 'left', words: '' }, { arrow: 'up', words: '' }, { arrow: 'right', words: '' }], route: r.route ?? '', green: !!r.green, age: r.age },
  });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...signs.values()], d = host().worldEdits.data;
    if (list.length) d.signs = list; else delete d.signs;
    host().signs?.setGroup('placed', placedSigns(list, (x, y) => host().terrain.heightAt(x, y)));
  });
}

/** which way a new sign faces: the traffic on its side of the road nearest (vehicles keep right), or north */
function facingAt(x: number, y: number): number {
  const near = roadIndex.nearest(x, y, 14);
  if (!near) return 0;
  const w = near.w, s = sAt(w, near.t);
  const [px, py] = pointAt(w, s), [ax, ay] = pointAt(w, Math.max(0, s - 1)), [bx, by] = pointAt(w, Math.min(w.length, s + 1));
  const tl = Math.hypot(bx - ax, by - ay) || 1, tx = (bx - ax) / tl, ty = (by - ay) / tl;
  const left = tx * (y - py) - ty * (x - px) > 0, f = left && !w.oneway ? 1 : -1;
  return (Math.atan2(tx * f, ty * f) * 180) / Math.PI;
}

export function createSign(pos: readonly number[]): EntityBase {
  const x = pos[0], y = -pos[2];
  return signEntity({ id: nextId('sign'), kind: 'stop', x, y, hd: facingAt(x, y) });
}

// ------------------------------------------------------------------ picking: the post, the plate
const a = new THREE.Vector3(), b = new THREE.Vector3();
function signHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState();
  let best: MenuHitCandidate | null = null, bestD = Infinity;
  for (const e of Object.values(s.entities)) {
    if (!isSign(e) || !shown(e)) continue;
    const r = recOf(e), g = host().terrain.heightAt(r.x, r.y), big = r.kind === 'board' || r.kind === 'overhead';
    a.set(r.x, g, -r.y);
    b.set(r.x, g + (r.kind === 'overhead' ? 7.5 : big ? 4 : 2.8), -r.y);
    const d2 = probe.ray.distanceSqToSegment(a, b), rad = big ? 2.4 : 0.6;
    if (d2 > rad * rad) continue;
    const dist = probe.ray.origin.distanceTo(a);
    if (bestD <= dist) continue;
    bestD = dist;
    best = { entityId: e.id, kind: 'sign', subject: null, specificity: MENU_HIT.BODY + 1, distance: dist };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < bestD - 6 ? null : best;
}

const box = new THREE.Box3();
export function signsModule(): AccraModule {
  return {
    id: 'signs',
    title: 'Road signs',
    kind: 'sign',
    seed() {
      signs.clear();
      void roadIndex.load();
      const saved = host().worldEdits.data.signs ?? [];
      for (const r of saved) signs.set(r.id, r);
      return [entity({ id: GROUP, name: 'Road signs', kind: 'group', data: { undeletable: true } }), ...saved.map(signEntity)];
    },
    apply(e) {
      if (!isSign(e)) return;
      const r = recOf(e), was = signs.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      signs.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isSign(e) || teardown.on) return;
      signs.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isSign(e) ? { translate: true, rotate: true, planar: true, turn: true } : null),
    bounds(e, out) {
      if (!isSign(e)) return false;
      const r = recOf(e), g = host().terrain.heightAt(r.x, r.y), big = r.kind === 'board' || r.kind === 'overhead', w = r.kind === 'overhead' ? 8 : big ? 2.2 : 0.6;
      box.min.set(r.x - w, g, -r.y - w);
      box.max.set(r.x + w, g + (r.kind === 'overhead' ? 7.6 : big ? 4 : 2.8), -r.y + w);
      out.copy(box);
      return true;
    },
    save() {
      const list = [...signs.values()], d = host().worldEdits.data;
      if (list.length) d.signs = list; else delete d.signs;
    },
    createEntity: (pos) => createSign(pos),
    duplicable: (e) => isSign(e),
    contextMenu: { hitTest: signHit, provider: () => null },
  };
}
