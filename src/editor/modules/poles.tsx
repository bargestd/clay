// Street lights and traffic lights placed one at a time (Kobina, 21 Oct 2026: "they must be placeable too and
// customisable in the properties dock when selected"). The Street Light and Traffic Light tools (the Roads group) put
// one down where the ground is clicked, turned to the road nearest: a street light's arm over it, a traffic light facing
// the traffic on its side. The Move gizmo moves it on the ground and its ring turns it; Properties
// (src/editor/panels/pole.tsx) sets a street light's bracket, arms, lamps and panel, or a traffic light's kind, heads
// and their facings. Saved in world.json `poles`; the game stands them as the city's own (src/traffic/placedPoles.ts)
// and a traffic light joins the signals where it stands, so vehicles stop for it. "Street lights and signals" in
// Layers holds them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { roadIndex } from '../roadEdit';
import { pointAt, sAt } from '../../roads/roadIndex';
import type { PolePlace } from '../../data/worldEdits';
import { OVER, CORNER } from '../../render/kit/poles';

const GROUP = 'g:poles';
export const isPole = (e: EntityBase) => e.kind === 'pole' && e.id !== GROUP;
const pidOf = (e: EntityBase): string => (e.id.startsWith('pole:') ? e.id.slice(5) : e.id);
export const poleName = (kind: string) => (kind === 'signal' ? 'Traffic light' : 'Street light');

const poles = new Map<string, PolePlace>();

/** a heading in degrees (clockwise from north) from an entity's turn about the vertical, and back */
const hdOf = (rotationY: number) => ((((-rotationY * 180) / Math.PI) % 360) + 360) % 360;
const turnOf = (hd: number) => (-hd * Math.PI) / 180;

/** a light as the world edits keep it, from its entity */
export function recOf(e: EntityBase): PolePlace {
  const w = worldOf(e), d = e.data, kind = d.kind === 'signal' ? 'signal' : 'lamp';
  const r: PolePlace = { id: pidOf(e), kind, x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), hd: +hdOf(w.rotationY).toFixed(1) };
  if (e.name !== poleName(kind)) r.name = e.name;
  if (kind === 'lamp') {
    r.style = d.style === 'angled' ? 'angled' : 'curved';
    r.heads = Number(d.heads) === 2 ? 2 : 1;
    if (d.solar) r.solar = true;
    if (d.colour === 'orange' || d.colour === 'white') r.colour = d.colour;
  } else {
    r.signal = d.signal === 'corner' ? 'corner' : 'over';
    r.sets = Math.max(r.signal === 'over' ? 2 : 1, Math.min(4, Number(d.sets ?? (r.signal === 'over' ? 3 : 2))));
    if (Array.isArray(d.faces)) r.faces = (d.faces as number[]).slice(0, r.sets);
  }
  if (!shown(e)) r.hidden = true;
  return r;
}

function poleEntity(r: PolePlace): EntityBase {
  const d: Record<string, unknown> = { kind: r.kind };
  if (r.kind === 'lamp') Object.assign(d, { style: r.style ?? 'curved', heads: r.heads ?? 1, solar: !!r.solar, ...(r.colour ? { colour: r.colour } : {}) });
  else Object.assign(d, { signal: r.signal ?? 'over', sets: r.sets ?? 3, ...(r.faces ? { faces: r.faces } : {}), icon: 'pole.signal' });
  return entity({
    id: `pole:${r.id}`, name: r.name ?? poleName(r.kind), kind: 'pole', parentId: GROUP,
    position: [r.x, host().terrain.heightAt(r.x, r.y), -r.y], rotation: [0, turnOf(r.hd), 0], visible: !r.hidden, data: d,
  });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...poles.values()], d = host().worldEdits.data;
    if (list.length) d.poles = list; else delete d.poles;
    void host().poles.set(list);
  });
}

/**
 * Which way a new light faces, from the road nearest (none within 14 m: north): a street light's arm reaches over the
 * road; a traffic light faces the traffic on its side of the road (it drives on the right) and so its arm reaches over
 * that traffic's lanes.
 */
function facingAt(x: number, y: number, signal: boolean): number {
  const near = roadIndex.nearest(x, y, 14);
  if (!near) return 0;
  const w = near.w, s = sAt(w, near.t);
  const [px, py] = pointAt(w, s), [ax, ay] = pointAt(w, Math.max(0, s - 1)), [bx, by] = pointAt(w, Math.min(w.length, s + 1));
  let tx = bx - ax, ty = by - ay;
  const tl = Math.hypot(tx, ty) || 1;
  tx /= tl; ty /= tl;
  const ox = px - x, oy = py - y, d = Math.hypot(ox, oy);
  if (!signal) return d > 0.3 ? (Math.atan2(ox, oy) * 180) / Math.PI : 0;
  // (the light on the left of the way's direction: its traffic comes along it from ahead, so it faces ahead)
  const left = tx * -oy - ty * -ox > 0;
  const fx = left && !w.oneway ? tx : -tx, fy = left && !w.oneway ? ty : -ty;
  return (Math.atan2(fx, fy) * 180) / Math.PI;
}

export function createPole(pos: readonly number[], kind: 'lamp' | 'signal' = useEditor.getState().activeTool === 'place.signal' ? 'signal' : 'lamp'): EntityBase {
  const x = pos[0], y = -pos[2];
  const r: PolePlace = { id: nextId('pole'), kind, x, y, hd: facingAt(x, y, kind === 'signal') };
  if (kind === 'lamp') Object.assign(r, { style: 'curved', heads: 1 });
  else Object.assign(r, { signal: 'over', sets: 3 });
  return poleEntity(r);
}

// ------------------------------------------------------------------ picking: the pole, and its arm
const a = new THREE.Vector3(), b = new THREE.Vector3();
function reachOf(r: PolePlace): { top: number; arm: number; armY: number } {
  if (r.kind === 'lamp') return { top: 10.4, arm: 2.9, armY: 9.8 };
  return r.signal === 'corner' ? { top: CORNER.top, arm: 0.5, armY: CORNER.headY } : { top: OVER.armY + 1.1, arm: OVER.armLen(r.sets ?? 3), armY: OVER.armY };
}
function poleHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState();
  let best: MenuHitCandidate | null = null, bestD = Infinity;
  for (const e of Object.values(s.entities)) {
    if (!isPole(e) || !shown(e)) continue;
    const r = recOf(e), g = host().terrain.heightAt(r.x, r.y), k = reachOf(r), h = (r.hd * Math.PI) / 180;
    a.set(r.x, g, -r.y);
    b.set(r.x, g + k.top, -r.y);
    let d2 = probe.ray.distanceSqToSegment(a, b);
    // the arm: a street light's over the road (-Z of its model, the way it faces); a mast's to the right of its facing
    const ex = r.kind === 'lamp' ? Math.sin(h) : Math.cos(h), ey = r.kind === 'lamp' ? Math.cos(h) : -Math.sin(h);
    a.set(r.x, g + k.armY, -r.y);
    b.set(r.x + ex * k.arm, g + k.armY, -(r.y + ey * k.arm));
    d2 = Math.min(d2, probe.ray.distanceSqToSegment(a, b));
    if (d2 > 0.8 * 0.8) continue;
    const dist = probe.ray.origin.distanceTo(a);
    if (bestD <= dist) continue;
    bestD = dist;
    best = { entityId: e.id, kind: 'pole', subject: null, specificity: MENU_HIT.BODY + 1, distance: dist };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < bestD - 8 ? null : best;
}

const box = new THREE.Box3();
export function polesModule(): AccraModule {
  return {
    id: 'poles',
    title: 'Street lights and signals',
    kind: 'pole',
    seed() {
      poles.clear();
      void roadIndex.load();
      const saved = host().worldEdits.data.poles ?? [];
      for (const r of saved) poles.set(r.id, r);
      return [entity({ id: GROUP, name: 'Street lights and signals', kind: 'group', data: { undeletable: true } }), ...saved.map(poleEntity)];
    },
    apply(e) {
      if (!isPole(e)) return;
      const r = recOf(e), was = poles.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      poles.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isPole(e) || teardown.on) return;
      poles.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isPole(e) ? { translate: true, rotate: true, planar: true, turn: true } : null),
    bounds(e, out) {
      if (!isPole(e)) return false;
      // the pole and the end of its arm
      const r = recOf(e), k = reachOf(r), g = host().terrain.heightAt(r.x, r.y), h = (r.hd * Math.PI) / 180;
      const ex = r.kind === 'lamp' ? Math.sin(h) : Math.cos(h), ey = r.kind === 'lamp' ? Math.cos(h) : -Math.sin(h);
      const x1 = r.x + ex * k.arm, y1 = r.y + ey * k.arm, w = 0.6;
      box.min.set(Math.min(r.x, x1) - w, g, -Math.max(r.y, y1) - w);
      box.max.set(Math.max(r.x, x1) + w, g + k.top, -Math.min(r.y, y1) + w);
      out.copy(box);
      return true;
    },
    save() {
      const list = [...poles.values()], d = host().worldEdits.data;
      if (list.length) d.poles = list; else delete d.poles;
    },
    createEntity: (pos) => createPole(pos),
    duplicable: (e) => isPole(e),
    contextMenu: { hitTest: poleHit, provider: () => null },
  };
}
