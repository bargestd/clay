// Water features (Kobina, 12 Nov 2026), drawn by his fountain system (src/render/fountain). The Water Feature tool (in
// the toolbox's Water group) shows the kinds in the bar at the top (src/editor/vendor/sculptor/ui/ToolOptions.tsx):
// Tiered, Floating Pond and Dry Deck are placed where the ground is clicked; a Wall is drawn along its foot, a click a
// node, Enter or a double-click ends it, each straight run a wall with its trough on the right of the way it was drawn.
// Jets (Laminar Jet, Bubbler) and floating fountains (Geyser, Crown, Tulip) are kinds of their own (13 Nov 2026), one
// a click, standing in the water of the pool clicked; picked by a click on their column of water, not the pool's. A
// laminar jet is drawn as a path (Kobina, 13 Nov 2026: "the tool for placing the laminar should be path and nodes"): a
// click where it springs, a click where it lands, each click after that another arc from there; its nodes dragged like a
// wall's (drawn on what they stand on: a pool's water, a bowl's, the coping, the ground), each arc aimed at its node;
// picked by a click on an arc.
// Each is an entity under "Water features" in Entities: picked by a click on it, moved and turned with the gizmo, a
// wall's path reshaped by its nodes (the editor's paths: src/editor/draw.ts), its settings in Properties
// (src/editor/panels/waterFeature.tsx). Saved in world.json `waterFeatures`.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { type Pt } from '../draw';
import { definePath } from '../pathKind';
import { centred, distToLine, rowLocal, rowPts } from '../lines';
import {
  FEATURE_DEFAULTS, arcAt, bearingDir, bearingOf, footprint, isJetKind, isPathKind, isPoolKind, jetPlaces, kindLabel, laminarArcs, laminarPts, poolOf, reachOf, rotOfBearing,
  sceneSpecs, splitOldJets, standAt, tipOf, withDefaults,
  type FeatureKind, type LaminarNode, type PoolAt, type WaterFeatureRec,
} from '../../data/waterFeatures';

const GROUP = 'g:waterfeatures';
export const isFeature = (e: EntityBase) => e.kind === 'waterfeature' && e.id !== GROUP;
export const isWallFeature = (e: EntityBase) => isFeature(e) && e.data.kind === 'wall';
/** a feature drawn along a path of nodes: a wall, a laminar jet */
export const isPathFeature = (e: EntityBase) => isFeature(e) && isPathKind(String(e.data.kind));
const pidOf = (e: EntityBase): string => (e.id.startsWith('wf:') ? e.id.slice(3) : e.id);
const nameOfKind = (k: FeatureKind) => kindLabel(k);
/** the record's own fields kept in the entity's data (its place and turn are the entity's) */
const PLACE_KEYS = new Set(['id', 'name', 'hidden', 'x', 'y', 'rot', 'pts']);

const recs = new Map<string, WaterFeatureRec>();

/** a water feature as world.json keeps it, from its entity */
export function recOf(e: EntityBase): WaterFeatureRec {
  const d = e.data, kind = String(d.kind ?? 'tiered') as FeatureKind;
  const r: WaterFeatureRec = { id: pidOf(e), kind, x: 0, y: 0 };
  if (isPathKind(kind)) {
    const q = rowPts(e);
    r.pts = q;
    [r.x, r.y] = q[0] ?? [0, 0];
  } else {
    const w = worldOf(e);
    r.x = +w.x.toFixed(2); r.y = +(-w.z).toFixed(2);
    const rot = +((w.rotationY * 180) / Math.PI).toFixed(1);
    if (rot) r.rot = rot;
  }
  for (const [k, v] of Object.entries(d)) if (!PLACE_KEYS.has(k) && k !== 'local' && k !== 'kind' && v !== undefined) (r as unknown as Record<string, unknown>)[k] = v;
  if (e.name !== nameOfKind(kind)) r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}

function featureEntity(r: WaterFeatureRec): EntityBase {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) if (!PLACE_KEYS.has(k)) data[k] = v;
  if (isPathKind(r.kind) && r.pts?.length) {
    const { cx, cy, local } = centred(r.pts);
    return entity({ id: `wf:${r.id}`, name: r.name ?? nameOfKind(r.kind), kind: 'waterfeature', parentId: GROUP, position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden, data: { ...data, local } });
  }
  return entity({
    id: `wf:${r.id}`, name: r.name ?? nameOfKind(r.kind), kind: 'waterfeature', parentId: GROUP,
    position: [r.x, host().terrain.heightAt(r.x, r.y), -r.y], rotation: [0, ((r.rot ?? 0) * Math.PI) / 180, 0], visible: !r.hidden, data,
  });
}

/** every feature shown, as the fountain system draws them (a frame later: several changes in one frame are one rebuild) */
let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...recs.values()], d = host().worldEdits.data;
    if (list.length) d.waterFeatures = list; else delete d.waterFeatures;
    const h = (x: number, y: number) => host().terrain.heightAt(x, y);
    void host().fountains().then((f) => f?.set(sceneSpecs(list, h)));
  });
}

/** the pools shown now (tiered fountains and ponds), as what is placed in them sees them */
export function poolsNow(): PoolAt[] {
  const h = (x: number, y: number) => host().terrain.heightAt(x, y);
  return Object.values(useEditor.getState().entities).filter((e) => isFeature(e) && shown(e) && isPoolKind(String(e.data.kind))).map((e) => poolOf(withDefaults(recOf(e)), h));
}

/** a new feature of the armed kind where the ground was clicked (a wall and a laminar jet are drawn instead: below) */
export function createFeature(pos: readonly number[]): EntityBase | null {
  const kind = useTools.getState().featureKind;
  if (isPathKind(kind)) return null;
  return featureEntity({ id: nextId('wf'), kind, x: +pos[0].toFixed(2), y: +(-pos[2]).toFixed(2), ...structuredClone(FEATURE_DEFAULTS[kind]) });
}

const nounOf = (kind: string) => (kind === 'laminar' ? 'laminar jet' : 'water wall');
/** a path's nodes moved, put in or taken out (a laminar jet's nodes keep their own settings by where they were; a node
 *  put in has none) */
const setPts = (id: string) => (q: Pt[]): void => {
  const cur = useEditor.getState().entities[id];
  if (!cur) return;
  const data: Record<string, unknown> = { ...cur.data, local: rowLocal(cur, q) };
  const props = cur.data.nodes as LaminarNode[] | undefined;
  if (props?.length && cur.data.kind === 'laminar') {
    const was = rowPts(cur);
    data.nodes = q.map(([x, y], i) => {
      if (q.length === was.length) return props[i] ?? {};
      const k = was.findIndex(([a, b]) => Math.hypot(a - x, b - y) < 0.02);
      return (k >= 0 && props[k]) || {};
    });
  }
  useEditor.getState().updateEntity(id, { data });
};
/** where a laminar jet's nodes are drawn and dragged: on what each stands on (a pool's water, a bowl's, a coping, the
 *  ground), as its arcs see them */
function standHeight(): (x: number, y: number) => number {
  const pools = poolsNow(), h = (x: number, y: number) => host().terrain.heightAt(x, y);
  return (x, y) => standAt(x, -y, pools, h).y;
}
// a wall's foot and a laminar jet's nodes are the editor's paths: their nodes dragged, added, taken out. (A laminar
// jet's are drawn on what they stand on through the owner's heightAt, the bridges' node heights in draw.ts: a draw.ts
// without them takes the owner as it is and draws them on the ground)

/** a wall turned round (its trough on the other side), a laminar jet the other way (it springs from its last node):
 *  its path the other way; a laminar jet's arcs keep their own heights (an arc's is its springing node's) */
export function flipPath(e: EntityBase): void {
  const q = rowPts(e).slice().reverse(), s = useEditor.getState();
  s.pushHistory(e.data.kind === 'laminar' ? 'Turn laminar jet round' : 'Flip water wall');
  const props = e.data.nodes as LaminarNode[] | undefined;
  if (e.data.kind === 'laminar' && props?.length) {
    const n = q.length, nodes: LaminarNode[] = Array.from({ length: n }, () => ({}));
    for (let k = 0; k + 1 < n; k++) if (props[k]) nodes[n - 2 - k] = props[k];
    s.updateEntity(e.id, { data: { ...e.data, nodes } });
  }
  const cur = useEditor.getState().entities[e.id];
  if (cur) s.updateEntity(e.id, { data: { ...cur.data, local: rowLocal(cur, q) } });
}

// One path kind (src/editor/pathKind.ts): a wall's foot or a laminar jet's nodes, drawn with the Water Feature tool
// while one of them is its kind (a wall along its foot; a jet where it springs, then where each arc lands). A jet's
// nodes are drawn on what they stand on. Water walls merge end to end; a jet's arcs keep settings by node, so jets do not
export const featurePath = definePath({
  kind: 'waterfeature', noun: ['water wall or jet', 'water walls and jets'], is: isPathFeature, closed: false, pts: rowPts,
  set: (e, q) => setPts(e.id)(q),
  label: (e) => `Reshape ${nounOf(String(e.data.kind))}`,
  heightAt: (e) => (e.data.kind === 'laminar' ? standHeight() : null),
  directed: true, turned: 'its trough on the other side, or its jet springing from its other end',
  flip: { label: (e) => (e.data.kind === 'laminar' ? 'Turn round (it springs from its last node)' : 'Flip (its trough on the other side)'), run: flipPath },
  make: (q, _g, look) => featureEntity({ ...recOf(look!), id: nextId('wf'), x: q[0][0], y: q[0][1], pts: q }),
  merge: { refuse: (sources) => (sources.some((e) => e.data.kind === 'laminar') ? 'A laminar jet\'s arcs have settings by node: Merge takes water walls only.' : undefined) },
  draw: {
    tool: 'place.waterfeature', noun: () => nounOf(useTools.getState().featureKind),
    on: () => isPathKind(useTools.getState().featureKind),
    done: (q) => {
      const s = useEditor.getState(), t = useTools.getState();
      const e = t.featureKind === 'laminar'
        ? featureEntity({ id: nextId('wf'), kind: 'laminar', x: q[0][0], y: q[0][1], pts: q, ...structuredClone(FEATURE_DEFAULTS.laminar) })
        : featureEntity({ id: nextId('wf'), kind: 'wall', x: q[0][0], y: q[0][1], pts: q, ...FEATURE_DEFAULTS.wall, style: t.featureWall });
      s.addEntities([e], [e.id], `Draw ${nounOf(t.featureKind)}`);
    },
  },
  off: { round: 'a wall\'s corner is a joint of its panels, a jet\'s node where an arc lands: neither is rounded' },
});

// ------------------------------------------------------------------ where a jet points (Kobina, 13 Nov 2026: "the
// direction should be where they point, and should be set as an angle"): a compass bearing (0 north, 90 east)
const hNow = (x: number, y: number) => host().terrain.heightAt(x, y);

/** a laminar jet's arcs that spring from nodes `which` pointed at bearing `bearing` (deg) and/or leaning `lean` (deg
 *  from upright): each arc's landing node moved, round the node it springs from or along its way, the nodes after it
 *  going with it (the nodes and these settings are one thing). `step`: its history step (a slider pushes its own) */
export function aimLaminar(e: EntityBase, which: readonly number[], set: { bearing?: number; lean?: number }, step?: string): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || cur.data.kind !== 'laminar') return;
  const q = rowPts(cur).map(([x, y]): Pt => [x, y]), rec = withDefaults(recOf(cur)), pools = poolsNow();
  for (const i of [...which].sort((a, b) => a - b)) {
    if (i + 1 >= q.length) continue;
    const [ax, ay] = q[i];
    if (set.bearing !== undefined) {
      const [ux, uy] = bearingDir(set.bearing), R = Math.atan2(uy, ux) - Math.atan2(q[i + 1][1] - ay, q[i + 1][0] - ax), c = Math.cos(R), sn = Math.sin(R);
      for (let j = i + 1; j < q.length; j++) { const ex = q[j][0] - ax, ey = q[j][1] - ay; q[j] = [ax + ex * c - ey * sn, ay + ex * sn + ey * c]; }
    }
    if (set.lean !== undefined) {
      // (how far it lands at that lean, from what its nozzle stands on to what is where it comes down: found again
      // where it then lands)
      const dx = q[i + 1][0] - ax, dy = q[i + 1][1] - ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const tip = tipOf(standAt(ax, -ay, pools, hNow)), H = rec.nodes?.[i]?.h ?? rec.jetH;
      let land = standAt(q[i + 1][0], -q[i + 1][1], pools, hNow).y, D = L;
      for (let k = 0; k < 4; k++) { D = Math.max(0.3, reachOf(tip, land, H, set.lean)); land = standAt(ax + ux * D, -(ay + uy * D), pools, hNow).y; }
      const mx = ax + ux * D - q[i + 1][0], my = ay + uy * D - q[i + 1][1];
      for (let j = i + 1; j < q.length; j++) q[j] = [q[j][0] + mx, q[j][1] + my];
    }
  }
  if (step) s.pushHistory(step);
  setPts(e.id)(q.map(([x, y]): Pt => [+x.toFixed(2), +y.toFixed(2)]));
}

/** a placed jet pointed at bearing `b` (deg): the way it faces (it leans that way, or away as its Leaning says) */
export function pointJet(e: EntityBase, b: number, step?: string): void {
  const s = useEditor.getState();
  if (!s.entities[e.id]) return;
  if (step) s.pushHistory(step);
  s.updateEntity(e.id, { rotation: [0, (rotOfBearing(b) * Math.PI) / 180, 0] });
}

/** a jet made another kind (its height and lean the new kind's, its set, show, pumps and lights kept): a laminar jet
 *  becomes a placed one at its first node facing the way its first arc points; a placed one a laminar jet whose path
 *  goes from its place 3 m the way it faces */
export function switchJetKind(e: EntityBase, kind: FeatureKind): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur || !isJetKind(kind)) return;
  const r = recOf(cur), d = FEATURE_DEFAULTS[kind], next: WaterFeatureRec = { ...r, kind, jetH: d.jetH, lean: d.lean };
  if (kind === 'laminar' && r.kind !== 'laminar') {
    const w = ((r.rot ?? 0) * Math.PI) / 180 + (r.layout !== 'ring' && r.aim === 'back' ? Math.PI : 0);
    next.pts = [[r.x, r.y], [+(r.x + Math.sin(w) * 3).toFixed(2), +(r.y - Math.cos(w) * 3).toFixed(2)]];
    delete next.rot;
    delete next.lean;
    if (r.layout !== 'ring') next.aim = 'front';
  } else if (kind !== 'laminar' && r.kind === 'laminar') {
    const q = laminarPts(r);
    [next.x, next.y] = q[0];
    next.rot = rotOfBearing(bearingOf(q[1][0] - q[0][0], q[1][1] - q[0][1]));
    delete next.pts;
    delete next.nodes;
  }
  const fresh = featureEntity(next);
  s.pushHistory('Jet kind');
  s.updateEntity(e.id, { name: fresh.name, position: fresh.position, rotation: fresh.rotation, data: fresh.data });
}

// ------------------------------------------------------------------ picking: its footprint, a wall's run, a jet's columns, a laminar jet's arcs
const C = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
const P3: [number, number, number] = [0, 0, 0];
/** steps an arc is tested in (a straight piece each) */
const ARC_STEPS = 10;
function featureHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), h = host(), hAt = (x: number, y: number) => h.terrain.heightAt(x, y);
  const list = Object.values(s.entities).filter((e) => isFeature(e) && shown(e));
  // a jet first: a click near one of its columns of water or a laminar jet's arcs (within 35 cm, or more far off) is the
  // jet's, not its pool's
  let pools: PoolAt[] | null = null, jet: MenuHitCandidate | null = null, jetD = Infinity;
  const near = (e: EntityBase) => {
    const d2 = probe.ray.distanceSqToSegment(A, B, D, C), t = probe.ray.origin.distanceTo(C), tol = Math.max(0.35, t * 0.012);
    if (d2 > tol * tol || t >= jetD) return;
    jetD = t;
    jet = { entityId: e.id, kind: 'waterfeature', subject: null, specificity: MENU_HIT.BODY, distance: t };
  };
  for (const e of list) {
    const r = recOf(e);
    if (!isJetKind(r.kind)) continue;
    pools ??= list.filter((q) => isPoolKind(String(q.data.kind))).map((q) => poolOf(withDefaults(recOf(q)), hAt));
    if (r.kind === 'laminar') {
      for (const a of laminarArcs(r, pools, hAt)) {
        A.set(...a.from);
        for (let k = 1; k <= ARC_STEPS; k++) { B.set(...arcAt(a, (a.flight * k) / ARC_STEPS, P3)); near(e); A.copy(B); }
      }
      continue;
    }
    const top = Math.max(0.4, footprint(r).top);
    for (const pl of jetPlaces(r, pools, hAt)) { A.set(pl.x, pl.y, pl.z); B.set(pl.x, pl.y + top, pl.z); near(e); }
  }
  if (jet) {
    const p = pickPoint(probe.pointer.x, probe.pointer.y);
    return p && probe.ray.origin.distanceTo(p) < jetD - 12 ? null : jet;
  }
  let best: MenuHitCandidate | null = null, bestD = Infinity;
  for (const e of list) {
    const r = recOf(e);
    if (isJetKind(r.kind)) continue;
    const f = footprint(r), g = h.terrain.heightAt(f.cx, f.cy);
    let dist = Infinity;
    if (r.kind === 'wall' && r.pts) {
      // (where the ray meets the wall's middle height: near enough its foot's line)
      const y = g + Math.min(1.5, f.top / 2), t = (y - probe.ray.origin.y) / (probe.ray.direction.y || -1e-9);
      if (t <= 0) continue;
      probe.ray.at(t, C);
      if (distToLine(C.x, -C.z, r.pts) > Number(e.data.trough ?? 1.6) + 0.6) continue;
      dist = t;
    } else {
      C.set(f.cx, g + Math.min(1, f.top / 3), -f.cy);
      if (probe.ray.distanceSqToPoint(C) > f.r * f.r) continue;
      dist = probe.ray.origin.distanceTo(C);
    }
    if (dist >= bestD) continue;
    bestD = dist;
    best = { entityId: e.id, kind: 'waterfeature', subject: null, specificity: MENU_HIT.BODY, distance: dist };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < bestD - 12 ? null : best;
}

const box = new THREE.Box3();
export function waterFeaturesModule(): AccraModule {
  return {
    id: 'waterfeatures',
    title: 'Water features',
    kind: 'waterfeature',
    seed() {
      recs.clear();
      // (a pool saved with its jets in it: split into the pool and its jets, each its own; saved that way)
      const d = host().worldEdits.data, was = d.waterFeatures ?? [], saved = was.flatMap(splitOldJets);
      if (saved.length !== was.length) d.waterFeatures = saved;
      for (const r of saved) recs.set(r.id, r);
      return [entity({ id: GROUP, name: 'Water features', kind: 'group', data: { undeletable: true } }), ...saved.map(featureEntity)];
    },
    apply(e) {
      if (!isFeature(e)) return;
      const r = recOf(e), was = recs.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      recs.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isFeature(e) || teardown.on) return;
      recs.delete(pidOf(e));
      flush();
    },
    ...featurePath.hooks,
    // (every feature is moved and turned, copied; a wall and a jet are paths as well)
    gizmo: (e) => (isFeature(e) ? { translate: true, rotate: true, planar: true } : null),
    bounds(e, out) {
      if (!isFeature(e)) return false;
      const f = footprint(recOf(e)), g = host().terrain.heightAt(f.cx, f.cy);
      box.min.set(f.cx - f.r, g - 0.2, -f.cy - f.r);
      box.max.set(f.cx + f.r, g + f.top + 0.5, -f.cy + f.r);
      out.copy(box);
      return true;
    },
    save() {
      const list = [...recs.values()], d = host().worldEdits.data;
      if (list.length) d.waterFeatures = list; else delete d.waterFeatures;
    },
    createEntity: (pos) => createFeature(pos) as EntityBase,
    duplicable: (e) => isFeature(e),
    contextMenu: { hitTest: featureHit, provider: () => null },
  };
}
