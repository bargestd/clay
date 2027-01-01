// Cars and roads for them in a project (the Cars pack: src/player/packs/cars.ts draws and drives them). A car is a row under Cars, placed with a
// click, moved and turned with the gizmo; a road is a path under Roads for cars, drawn a click a node, and traffic drives it as soon as it is
// there. The roads have no surface of their own: they are seen here, as lines, and not in the game. Saved in world.json `cars` and `paths.added`.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { type Pt } from '../draw';
import { FatLine } from '../fatLine';
import { onFrame } from '../frame';
import { host } from '../host';
import { centred, distToLine, rowLocal, rowPts } from '../lines';
import { definePath } from '../pathKind';
import { pickPoint } from '../pick';
import { CARS, carKind, PAINTS, TRAFFIC, type PlacedCar, type TrafficLook } from '../../data/cars';
import type { CarsPack } from '../../player/packs/cars';
import type { PathAdded } from '../../traffic/pathEdits';
import type { SettingsSpec } from './settings';

const GROUP = 'g:own-cars', ROADS = 'g:own-roads';
export const isCar = (e: EntityBase): boolean => e.kind === 'car' && e.id !== GROUP;
export const isRoad = (e: EntityBase): boolean => e.kind === 'streetpath' && e.id !== ROADS;

/** what draws and drives them */
let pack: CarsPack | null = null;
export const carsBy = (p: CarsPack): void => { pack = p; };
/** a turn's changes written once, together */
const once = (f: () => void): (() => void) => { let due = false; return () => { if (due) return; due = true; queueMicrotask(() => { due = false; f(); }); }; };
const deg = (r: number): number => +((((-r * 180) / Math.PI) % 360 + 360) % 360).toFixed(1);

// ---- the cars
let armed = 0, paint = 0;
export const armCar = (k: number): void => { armed = k; };
export const armedCar = (): number => armed;
const carEntity = (c: PlacedCar): EntityBase => entity({
  id: `car:${c.id}`, name: c.name ?? carKind(c.kind).name, kind: 'car', parentId: GROUP, position: [c.x, host().terrain.heightAt(c.x, c.y), -c.y], rotation: [0, -((c.rot ?? 0) * Math.PI) / 180, 0],
  visible: !c.hidden, data: { car: c.kind, colour: c.colour ?? PAINTS[0], lamps: !!c.lamps },
});
export function carOf(e: EntityBase): PlacedCar {
  const w = worldOf(e), k = String(e.data.car);
  return { id: e.id.slice(4), ...(e.name !== carKind(k).name && { name: e.name }), kind: k, x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), rot: deg(w.rotationY), colour: String(e.data.colour), ...(e.data.lamps ? { lamps: true } : {}), ...(!shown(e) && { hidden: true }) };
}
const carList = (): PlacedCar[] => Object.values(useEditor.getState().entities).filter(isCar).map(carOf);
const writeCars = once(() => { const l = carList(); if (JSON.stringify(l) === JSON.stringify(host().worldEdits.data.cars ?? [])) return; host().worldEdits.set('cars', l.length ? l : undefined); pack?.cars(); });

const M = new THREE.Matrix4(), inv = new THREE.Matrix4(), local = new THREE.Ray(), b = new THREE.Box3(), hit = new THREE.Vector3();
/** a car's box about where it stands (its own axes: it faces -z) */
const boxOf = (kind: string): THREE.Box3 => { const [l, w, h] = carKind(kind).size; b.min.set(-w / 2, 0, -l / 2); b.max.set(w / 2, h, l / 2); return b; };
const placeOf = (e: EntityBase): THREE.Matrix4 => { const w = worldOf(e); return M.makeRotationY(w.rotationY).setPosition(w.x, w.y, w.z); };
function carHit(probe: MenuProbe): MenuHitCandidate | null {
  let best: MenuHitCandidate | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isCar(e) || !shown(e)) continue;
    const m = placeOf(e);
    local.copy(probe.ray).applyMatrix4(inv.copy(m).invert());
    if (!local.intersectBox(boxOf(String(e.data.car)), hit)) continue;
    const distance = probe.ray.origin.distanceTo(hit.applyMatrix4(m));
    if (!best || distance < (best.distance ?? Infinity)) best = { entityId: e.id, kind: 'car', subject: null, specificity: MENU_HIT.BODY + 1, distance };
  }
  return best;
}

export function carsModule(): AccraModule {
  const seed = (): EntityBase[] => [entity({ id: GROUP, name: 'Cars', kind: 'car', data: { undeletable: true } }), ...((host().worldEdits.data.cars ?? []) as PlacedCar[]).map(carEntity)];
  return {
    id: 'owncars', title: 'Cars', kind: 'car', seed, rows: seed,
    apply() { writeCars(); },
    removed(e) { if (isCar(e) && !teardown.on) writeCars(); },
    laid() { pack?.cars(); },
    gizmo: (e) => (isCar(e) ? { translate: true, rotate: true, planar: true } : null),
    // (held, it is where it is held; written when it is let go)
    preview(e, o) { if (isCar(e)) pack?.cars(carList().filter((c) => !c.hidden).map((c) => (`car:${c.id}` === e.id ? { ...c, x: o.position.x, y: -o.position.z, rot: deg(new THREE.Euler().setFromQuaternion(o.quaternion, 'YXZ').y) } : c))); },
    bounds(e, out) { if (!isCar(e)) return false; out.copy(boxOf(String(e.data.car))).applyMatrix4(placeOf(e)); return true; },
    createEntity: (pos) => carEntity({ id: nextId('c'), kind: CARS[armed].id, x: +pos[0].toFixed(2), y: +(-pos[2]).toFixed(2), rot: facing(pos[0], -pos[2]), colour: PAINTS[paint++ % PAINTS.length] }),
    duplicable: isCar,
    canReparent: (_, parent) => parent?.id === GROUP,
    contextMenu: { hitTest: carHit, provider: () => null },
  };
}
/** the way a new one faces: along a road that is near, on its own side of it; else side-on to who places it */
function facing(x: number, y: number): number {
  let best = 6, way: Pt | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isRoad(e)) continue;
    const q = roadPts(e);
    for (let i = 1; i < q.length; i++) {
      const d = distToLine(x, y, [q[i - 1], q[i]]);
      if (d >= best) continue;
      best = d;
      const ux = q[i][0] - q[i - 1][0], uy = q[i][1] - q[i - 1][1], right = (x - q[i - 1][0]) * uy - (y - q[i - 1][1]) * ux >= 0;
      way = right || Number(e.data.lb) === 0 ? [ux, uy] : [-ux, -uy];
    }
  }
  if (way) return Math.round((Math.atan2(way[0], way[1]) * 180) / Math.PI + 360) % 360;
  const c = host().camera.position;
  return Math.round((Math.atan2(x - c.x, y + c.z) * 180) / Math.PI + 450) % 360;
}

// ---- the roads
const roadPts = rowPts;
export const LANE = 3;
const roadEntity = (r: PathAdded): EntityBase => {
  const { cx, cy, local: l } = centred(r.pts);
  return entity({ id: `road:${r.id}`, name: r.name ?? 'Road', kind: 'streetpath', parentId: ROADS, position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden, data: { lf: r.lf, lb: r.lb, cls: r.cls, hw: r.hw, local: l } });
};
const roadOf = (e: EntityBase): PathAdded => ({
  id: e.id.slice(5), ...(e.name !== 'Road' && { name: e.name }), ...(!shown(e) && { hidden: true }), lf: Number(e.data.lf), lb: Number(e.data.lb), cls: Number(e.data.cls), hw: Number(e.data.hw), swl: 0, swr: 0,
  noWalkL: true, noWalkR: true, pts: roadPts(e).map(([x, y]): Pt => [+x.toFixed(2), +y.toFixed(2)]),
});
const writeRoads = once(() => {
  const w = host().worldEdits, l = Object.values(useEditor.getState().entities).filter(isRoad).map(roadOf);
  if (JSON.stringify(l) === JSON.stringify(w.data.paths?.added ?? [])) return;
  w.set('paths', l.length ? { added: l } : undefined);
  pack?.roads();
});
export const roadPath = definePath({
  kind: 'streetpath', noun: ['road', 'roads'], is: isRoad, closed: false, pts: roadPts, directed: true, turned: 'its one-way traffic going back the way it came',
  set: (e, q) => { const cur = useEditor.getState().entities[e.id]; if (cur) useEditor.getState().updateEntity(e.id, { data: { ...cur.data, local: rowLocal(cur, q) } }); },
  make: (q, _g, look) => roadEntity({ ...(look ? roadOf(look) : { lf: 1, lb: 1, cls: 10, hw: LANE, swl: 0, swr: 0 }), id: nextId('r'), name: undefined, pts: q }),
  draw: { tool: 'carroad.draw' },
  bodyReach: (e) => Number(e.data.hw),
});

let line: FatLine | null = null, drawn = false;
const V = new THREE.Vector3();
/** the roads as they are driven, while editing: the edges of each, its middle, and an arrow where it is one way */
function draw(): void {
  const p: number[] = [], h = host().terrain, y = 0.06;
  const seg = (a: Pt, c: Pt): void => { p.push(a[0], h.heightAt(a[0], a[1]) + y, -a[1], c[0], h.heightAt(c[0], c[1]) + y, -c[1]); };
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isRoad(e) || !shown(e)) continue;
    const q = roadPts(e), w = Number(e.data.hw), one = Number(e.data.lb) === 0;
    for (let i = 1; i < q.length; i++) {
      const [a, c] = [q[i - 1], q[i]], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L;
      for (const s of [-w, w]) seg([a[0] - uy * s, a[1] + ux * s], [c[0] - uy * s, c[1] + ux * s]);
      for (let d = 0; d < L; d += 6) {
        const m: Pt = [a[0] + ux * d, a[1] + uy * d];
        if (!one) seg(m, [a[0] + ux * Math.min(L, d + 2), a[1] + uy * Math.min(L, d + 2)]);
        else if (d + 3 < L) for (const s of [-0.9, 0.9]) seg([m[0] + ux * 2 , m[1] + uy * 2], [m[0] + ux * 0.8 - uy * s, m[1] + uy * 0.8 + ux * s]);
      }
    }
  }
  const n = Math.min(MOST, p.length / 6);
  if (!line) { line = new FatLine(MOST, 0xffb238, 2, 'editor_own_roads', { depthTest: true, halo: false }); host().scene.add(line.group); }
  line.segments(p, n);
}
const MOST = 24576;
let ticking = false;
/** while editing the lines are there, and made again after a change */
function tick(): void {
  const on = useEditor.getState().editing;
  if (on && !drawn) { drawn = true; draw(); }
  if (line && line.visible !== on) line.visible = on;
}
function roadHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  let best: EntityBase | null = null, bd = Infinity;
  for (const e of Object.values(useEditor.getState().entities)) if (isRoad(e) && shown(e)) { const d = distToLine(p.x, -p.z, roadPts(e)); if (d < Number(e.data.hw) && d < bd) { bd = d; best = e; } }
  return best && { entityId: best.id, kind: 'streetpath', subject: null, specificity: MENU_HIT.BODY, distance: probe.ray.origin.distanceTo(V.copy(p)) };
}
export function carRoadsModule(): AccraModule {
  const seed = (): EntityBase[] => [entity({ id: ROADS, name: 'Roads for cars', kind: 'streetpath', data: { undeletable: true } }), ...((host().worldEdits.data.paths?.added ?? []) as PathAdded[]).map(roadEntity)];
  return {
    id: 'ownroads', title: 'Roads for cars', kind: 'streetpath', rows: seed,
    seed() { drawn = false; if (!ticking) { ticking = true; onFrame(tick); } return seed(); },
    // (the group as well: its eye is every road's)
    apply() { drawn = false; writeRoads(); },
    removed(e) { if (isRoad(e) && !teardown.on) { drawn = false; writeRoads(); } },
    laid() { drawn = false; pack?.roads(); },
    ...roadPath.hooks,
    bounds(e, out) { if (!isRoad(e)) return false; out.makeEmpty(); for (const [x, y] of roadPts(e)) out.expandByPoint(V.set(x, host().terrain.heightAt(x, y), -y)); out.expandByScalar(Number(e.data.hw)); return true; },
    canReparent: (_, parent) => parent?.id === ROADS,
    contextMenu: { hitTest: roadHit, provider: () => null },
  };
}

// ---- the traffic: how the roads fill
let look: TrafficLook = { ...TRAFFIC };
const refill = once(() => pack?.traffic(look));
export const trafficRow = (): SettingsSpec => ({
  id: 'traffic', kind: 'streetlife', name: 'Traffic', title: 'Traffic',
  fields: [
    { k: 'perKm', label: 'Cars a kilometre of lane', type: 'number' as const, min: 0, max: 40, step: 1, group: 'Traffic', get: () => look.perKm, set: (v) => { if (look.perKm === v) return; look = { ...look, perKm: Number(v) }; refill(); } },
    ...CARS.filter((c) => c.share).map((c) => ({ k: c.id, label: c.name, type: 'number' as const, min: 0, max: 100, step: 1, group: 'How common each is', get: () => look[c.id], set: (v: unknown) => { if (look[c.id] === v) return; look = { ...look, [c.id]: Number(v) }; refill(); } })),
  ],
  note: () => `It drives on the right, on the roads under Roads for cars. At most ${host().q.traffic} are on the roads round the view on this quality.`,
});
