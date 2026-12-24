// Splash points as things of the editor (docs/research/sea-shore/06-editable.md): a place where water is thrown up, spray
// off a rock, a blowhole. The Splash Point tool puts one down where the ground or the sea is clicked; Move takes it along
// the ground; Properties (src/editor/panels/splashPoints.tsx) sets how high it throws, how often, whether with the surf, and
// how far over the ground it stands. Saved in world.json `splashPoints`; thrown by wasm/accra-shore splash.rs and drawn by
// src/render/shore/splash.ts. In the editor a small drop marks each, for there is nothing to see between two splashes.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { SPLASH_POINT, splashOf, type SplashPointRec } from '../../shore/splash';
import { entity, seededRows, shown, worldOf, type AccraModule } from '../accra';
import { SAND_GROUP, beachPart, layBeach } from '../beachRows';
import { beachInspection } from '../shoreInspect';
import { host } from '../host';
import { pickPoint } from '../pick';

export const SPLASHES_GROUP = 'g:splashes';
export const isSplash = (e: EntityBase): boolean => e.kind === 'splashpoint';
const ents = () => useEditor.getState().entities;
/** where one stands: over the ground or the sea's mean level, whichever is higher */
const topAt = (x: number, y: number): number => Math.max(host().terrain.heightAt(x, y), 0);

const splashRow = (r: SplashPointRec): EntityBase => entity({
  id: r.id, name: r.name, kind: 'splashpoint', parentId: SPLASHES_GROUP, visible: !r.hidden,
  position: [r.p[0], topAt(r.p[0], r.p[1]) + r.lift, -r.p[1]], data: { lift: r.lift, high: r.high, every: r.every, surf: r.surf },
});
export function splashRec(e: EntityBase): SplashPointRec {
  const w = worldOf(e);
  return splashOf({ ...SPLASH_POINT, ...(e.data as object), id: e.id, name: e.name, p: [+w.x.toFixed(2), +(-w.z).toFixed(2)], ...(shown(e) ? {} : { hidden: true }) });
}
const splashesNow = (): SplashPointRec[] => seededRows(isSplash).map(splashRec);
beachPart(() => ({ splashes: splashesNow() }));

export function changeSplash(id: string, f: (r: SplashPointRec) => void): void {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !isSplash(e)) return;
  const r = splashRec(e);
  f(r);
  const { lift, high, every, surf } = splashOf(r);
  s.updateEntity(id, { data: { ...e.data, lift, high, every, surf }, position: [e.position[0], topAt(r.p[0], r.p[1]) + lift, e.position[2]] });
}

// ------------------------------------------------------------------ the marks (the editor only)
let group: THREE.Group | null = null, mesh: THREE.InstancedMesh | null = null, geo: THREE.BufferGeometry | null = null, mat: THREE.Material | null = null;
function marks(): void {
  const s = useEditor.getState(), l = Object.values(s.entities).filter((e) => isSplash(e) && shown(e));
  if (!l.length && !group) return;
  if (!group) { group = new THREE.Group(); group.name = 'editor_splashes'; host().scene.add(group); }
  if (mesh) { group.remove(mesh); mesh.dispose(); mesh = null; }
  group.visible = s.editing;
  if (!l.length) return;
  // (a drop: round below, drawn out to a point)
  geo ??= new THREE.LatheGeometry([[0, 0], [0.2, 0.05], [0.32, 0.22], [0.3, 0.42], [0.16, 0.75], [0, 1.15]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  mat ??= new THREE.MeshBasicMaterial({ color: '#7fd4ff', transparent: true, opacity: 0.8, depthWrite: false });
  mesh = new THREE.InstancedMesh(geo, mat, l.length);
  const m = new THREE.Matrix4();
  l.forEach((e, i) => { const w = worldOf(e); mesh!.setMatrixAt(i, m.makeTranslation(w.x, w.y + 0.1, w.z)); });
  mesh.computeBoundingSphere();
  mesh.renderOrder = 60;
  mesh.raycast = () => {};
  group.add(mesh);
}
let due = false, wasOn = false;
const mark = (): void => { if (due) return; due = true; queueMicrotask(() => { due = false; marks(); }); };
useEditor.subscribe((s) => { if (s.editing !== wasOn) { wasOn = s.editing; mark(); } });

const c = new THREE.Vector3();
function hit(probe: MenuProbe): MenuHitCandidate | null {
  let best: MenuHitCandidate | null = null, bestD = Infinity;
  for (const e of Object.values(ents())) {
    if (!isSplash(e) || !shown(e)) continue;
    const w = worldOf(e), d = probe.ray.origin.distanceTo(c.set(w.x, w.y + 0.6, w.z));
    if (probe.ray.distanceSqToPoint(c) > Math.max(0.6, d * 0.012) ** 2 || d >= bestD) continue;
    bestD = d;
    best = { entityId: e.id, kind: 'splashpoint', subject: null, specificity: MENU_HIT.BODY + 2, distance: d };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < bestD - 3 ? null : best;
}

export function splashPointsModule(): AccraModule {
  return {
    id: 'splashpoint', title: 'Splash points', kind: 'splashpoint',
    seed() {
      if (!(host().q.sandKinds > 0)) return [];
      return [entity({ id: SPLASHES_GROUP, name: 'Splash points', kind: 'group', parentId: SAND_GROUP, data: { undeletable: true } }),
        ...(host().worldEdits.data.splashPoints ?? []).filter((r) => Array.isArray(r.p)).map((r) => splashRow(splashOf({ ...SPLASH_POINT, ...r })))];
    },
    apply(e, prev) {
      if (!isSplash(e) || (prev && prev !== e && prev.data === e.data && prev.visible === e.visible && prev.position === e.position && prev.parentId === e.parentId)) return;
      layBeach(); mark();
    },
    removed(e) { if (isSplash(e)) { layBeach(); mark(); } },
    save() {
      if (!ents()[SPLASHES_GROUP]) return;
      const w = host().worldEdits.data, l = splashesNow();
      if (l.length) w.splashPoints = l; else delete w.splashPoints;
    },
    gizmo: (e) => (isSplash(e) ? { translate: true, rotate: false, planar: true } : null),
    bounds(e, out) {
      if (!isSplash(e)) return false;
      const w = worldOf(e), r = splashRec(e);
      out.min.set(w.x - 0.6, w.y, w.z - 0.6);
      out.max.set(w.x + 0.6, w.y + Math.max(1.3, r.high), w.z + 0.6);
      return true;
    },
    canReparent: (e, parent) => (isSplash(e) ? parent?.id === SPLASHES_GROUP : true),
    // (drawn new: as the last one of them was)
    createEntity: (pos) => { const l = splashesNow(), as = l[0] ?? SPLASH_POINT; let n = l.length + 1; while (l.some((r) => r.name === `Splash point ${n}`)) n++; return splashRow({ ...as, hidden: undefined, id: nextId('splash'), name: `Splash point ${n}`, p: [pos[0], -pos[2]] }); },
    duplicable: isSplash,
    inspect: (e) => (isSplash(e) ? alone : null),
    contextMenu: { hitTest: hit, provider: () => null },
  };
}
const alone = beachInspection(isSplash, (e) => { const r = splashRec(e); return { at: worldOf(e), far: 3 + r.high * 1.6, up: 1 + r.high * 0.4, note: `${r.high.toFixed(1)} m high` }; });
export const splashGroupModule = (): AccraModule => ({ id: SPLASHES_GROUP, title: 'Splash points', duplicable: () => false });
