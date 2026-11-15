// Dropped kerbs (Kobina, 25 Oct 2026: "there are areas where a curb and its pavement are lowered to the level of the
// road (for blind people) either at both sides of a pavement or one side (sloped up). let's make it possible to do this
// for painted roads' curbs and pavement and also for curbs and pavement you laid"; his picture: a flush kerb, a ramp
// across the footway, side tapers). The Dropped Kerb tool puts one where you click a kerb: on the city's kerb lines
// and the kerbs drawn in the editor it stands on the kerb's face, along it, the road on its left; on a painted road,
// along the road by the click. Whatever kerb and pavement it stands on come down with it, built by the generation
// workers from the world edits (src/gen/drops.ts: the city's kerbs, raised sidewalks, medians and drawn pavements in
// src/gen/roads.ts; the painted roads' kerbs and footways in src/roads/sideMeshes.ts). Picked by a click on it, moved
// and turned with the gizmo, deleted; Properties (src/editor/panels/drop.tsx) sets the flush length, the tapers, how
// far back the ramp reaches or whether the whole pavement comes down (a crossing through a median), which ends taper,
// and the blister paving. Rows under "Dropped kerbs"; saved in world.json `blocks["ci,cj"].drops` (the block it stands
// in), and the road base and street detail of the blocks it reaches are made again, and the painted roads.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entityWorldPoints } from '@sculptor/modules/roads/roadEntity';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { blockRoadBits, loadedRoadBits } from '../blockData';
import { carriedList } from '../carry';
import { DROP_DEFAULTS, type DropKerb } from '../../data/worldEdits';
import type { LayerKind } from '../../workers/protocol';
import type { Pt } from '../draw';

const GROUP = 'g:drops';
const LAYERS: LayerKind[] = ['roads', 'detail'];
const isDrop = (e: EntityBase) => e.kind === 'drop';

const blockOfPoint = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};
function blocksRound(x: number, y: number, r: number): string[] {
  const out = new Set<string>();
  for (const dx of [-r, 0, r]) for (const dy of [-r, 0, r]) { const k = blockOfPoint(x + dx, y + dy); if (k) out.add(k); }
  return [...out];
}

/** a drop's record from its row: where it stands and which way, and its shape */
function recOf(e: EntityBase): DropKerb {
  const w = worldOf(e), d = e.data;
  const hd = ((((-w.rotationY * 180) / Math.PI) % 360) + 360) % 360;
  const r: DropKerb = { id: e.id.slice(5), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), hd: +hd.toFixed(1),
    len: Number(d.len), slope: Number(d.slope), depth: Number(d.depth) };
  if (Number(d.ends)) r.ends = Number(d.ends);
  if (d.level) r.level = true;
  if (Number(d.tactile) !== 1) r.tactile = Number(d.tactile);
  if (Number(d.tw) !== DROP_DEFAULTS.tw) r.tw = Number(d.tw);
  if (!shown(e)) r.hidden = true;
  if (e.name !== 'Dropped kerb') r.name = e.name;
  return r;
}

function dropEntity(r: DropKerb): EntityBase {
  return entity({
    id: `drop:${r.id}`, name: r.name ?? 'Dropped kerb', kind: 'drop', parentId: GROUP,
    position: [r.x, host().terrain.heightAt(r.x, r.y), -r.y], rotation: [0, (-r.hd * Math.PI) / 180, 0], visible: !r.hidden,
    data: { len: r.len, slope: r.slope, depth: r.depth, ends: r.ends ?? 0, level: !!r.level, tactile: r.tactile ?? 1, tw: r.tw ?? DROP_DEFAULTS.tw },
  });
}

/** the blocks a drop's footprint reaches (it is a few metres across) */
function reachOf(r: DropKerb): Set<string> {
  const out = new Set<string>(), m = r.len / 2 + r.slope + r.depth + 1;
  for (const dx of [-m, 0, m]) for (const dy of [-m, 0, m]) { const k = blockOfPoint(r.x + dx, r.y + dy); if (k) out.add(k); }
  return out;
}

/** where each drop is kept (its id -> block) and the blocks it reaches */
const keptIn = new Map<string, { key: string; reach: Set<string> }>();
let roadsDue = 0;

function writeDrop(rec: DropKerb | null, id: string): void {
  const blocks = host().worldEdits.data.blocks, was = keptIn.get(id);
  const touched = new Set<string>(was ? [was.key, ...was.reach] : []);
  if (was) {
    const b = blocks[was.key];
    if (b?.drops) { b.drops = b.drops.filter((d) => d.id !== id); if (!b.drops.length) delete b.drops; }
    if (b && !Object.keys(b).length) delete blocks[was.key];
  }
  const key = rec ? blockOfPoint(rec.x, rec.y) : null;
  if (rec && key) {
    ((blocks[key] ??= {}).drops ??= []).push(rec);
    const reach = reachOf(rec);
    touched.add(key);
    for (const k of reach) touched.add(k);
    keptIn.set(id, { key, reach });
  } else keptIn.delete(id);
  for (const k of touched) regenBlock(k, LAYERS);
  // (the painted roads read the drops from the edits the workers have: once the regeneration has sent them)
  clearTimeout(roadsDue);
  roadsDue = window.setTimeout(() => host().drawnRoads.rebuild(), 300);
}

// the dropped kerbs a bake lays once at the zebra crossings' ends (tools/editor/bakepacks.py), taken by an open page
// (src/editor/carry.ts) as rows of its own beside the ones it has
carriedList('drops', {
  layers: LAYERS,
  entity: (r) => dropEntity(r as DropKerb),
  keep(key, r) {
    const reach = reachOf(r as DropKerb);
    keptIn.set(r.id, { key, reach });
    clearTimeout(roadsDue);
    roadsDue = window.setTimeout(() => host().drawnRoads.rebuild(), 300);
    return [key, ...reach];
  },
});

// ------------------------------------------------------------------ placing
const segNear = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
  const px = ax + ex * t, py = ay + ey * t;
  return { d: Math.hypot(px - x, py - y), px, py, hd: (Math.atan2(ex, ey) * 180) / Math.PI };
};

/**
 * Where a drop clicked at (x, y) stands: on the nearest kerb within 1.5 m (the city's, as the editor left them, or a
 * drawn one), on its face, along it (the road on its left); else by the nearest painted road, along it, its back away
 * from the road; else where it was clicked, facing north.
 */
export function placeDrop(x: number, y: number): { x: number; y: number; hd: number } {
  let best: { d: number; px: number; py: number; hd: number } | null = null;
  const line = (q: ArrayLike<number>, from: number, to: number) => {
    for (let i = from; i + 3 < to; i += 2) { const s = segNear(x, y, q[i], q[i + 1], q[i + 2], q[i + 3]); if (s.d < 1.5 && (!best || s.d < best.d)) best = s; }
  };
  const st = useEditor.getState();
  for (const key of blocksRound(x, y, 2)) {
    const b = loadedRoadBits(key);
    if (!b) { void blockRoadBits(key); continue; }
    const eds = host().worldEdits.data.blocks[key]?.kerbs?.edits;
    for (let m = 0; m < b.kn; m++) {
      const ed = eds?.[b.kIdx[m]];
      if (ed?.hidden) continue;
      if (ed?.pts) line(ed.pts.flat(), 0, ed.pts.length * 2); else line(b.kPts, b.kAt[m], b.kAt[m + 1]);
    }
  }
  for (const e of Object.values(st.entities)) {
    if (e.kind !== 'kerb' || e.data.drawn !== true || !shown(e)) continue;
    const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
    const q = (e.data.local as Pt[]).flatMap(([u, v]) => [w.x + u * c - v * s, -w.z + u * s + v * c]);
    line(q, 0, q.length);
  }
  if (best) { const b: { px: number; py: number; hd: number } = best; return { x: +b.px.toFixed(2), y: +b.py.toFixed(2), hd: +(((b.hd % 360) + 360) % 360).toFixed(1) }; }
  // a painted road: along its centre line by the click, the back of the drop away from the road
  let road: { d: number; hd: number; side: number } | null = null;
  for (const e of Object.values(st.entities)) {
    if (e.kind !== 'road' || !shown(e)) continue;
    let pts: { x: number; z: number }[] = [];
    try { pts = entityWorldPoints(e); } catch { continue; }
    // (its control points: near enough the centre line for the way it runs)
    for (let i = 0; i + 1 < pts.length; i++) {
      const ax = pts[i].x, ay = -pts[i].z, bx = pts[i + 1].x, by = -pts[i + 1].z;
      const s = segNear(x, y, ax, ay, bx, by);
      if (s.d > 25 || (road && s.d >= road.d)) continue;
      // (which side of the centre line the click is: the road on the drop's left means it runs with the road on that
      // side's right)
      const side = Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax)) || 1;
      road = { d: s.d, hd: s.hd, side };
    }
  }
  if (road) return { x: +x.toFixed(2), y: +y.toFixed(2), hd: +((((road.side < 0 ? road.hd : road.hd + 180) % 360) + 360) % 360).toFixed(1) };
  useEditor.getState().setStatus('No kerb within 1.5 m: the dropped kerb stands where it was clicked (turn it so the road is on its left)');
  return { x: +x.toFixed(2), y: +y.toFixed(2), hd: 0 };
}

export function createDrop(pos: readonly number[]): EntityBase {
  const p = placeDrop(pos[0], -pos[2]);
  return dropEntity({ id: nextId('drop'), ...p, len: DROP_DEFAULTS.len, slope: DROP_DEFAULTS.slope, depth: DROP_DEFAULTS.depth, tactile: DROP_DEFAULTS.tactile, tw: DROP_DEFAULTS.tw });
}

/** a drop turned round: the road on its other side */
export function flipDrop(e: EntityBase): void {
  const s = useEditor.getState();
  s.pushHistory('Turn dropped kerb round');
  s.updateEntity(e.id, { rotation: [0, e.rotation[1] + Math.PI, 0] });
}

/** a drop moved back onto the kerb nearest it */
export function snapDrop(e: EntityBase): void {
  const w = worldOf(e), p = placeDrop(w.x, -w.z), s = useEditor.getState();
  s.pushHistory('Dropped kerb onto its kerb');
  s.updateEntity(e.id, { position: [p.x, host().terrain.heightAt(p.x, p.y), -p.y], rotation: [0, (-p.hd * Math.PI) / 180, 0] });
}

// ------------------------------------------------------------------ picking: its footprint on the ground
const P = new THREE.Vector3();
function dropHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z;
  let best: { id: string; d: number } | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isDrop(e) || !shown(e)) continue;
    const w = worldOf(e), a = -w.rotationY, tx = Math.sin(a), ty = Math.cos(a), dx = x - w.x, dy = y + w.z;
    const u = dx * tx + dy * ty, v = dx * ty - dy * tx, d = e.data;
    const half = Number(d.len) / 2 + Number(d.slope);
    if (Math.abs(u) > half || v < -0.6 || v > Number(d.depth) + 0.3) continue;
    const dist = Math.hypot(dx, dy);
    if (!best || dist < best.d) best = { id: e.id, d: dist };
  }
  return best ? { entityId: best.id, kind: 'drop', subject: null, specificity: MENU_HIT.BODY + 2, distance: probe.ray.origin.distanceTo(P.copy(p)) } : null;
}

export function dropsModule(): AccraModule {
  return {
    id: 'drops',
    title: 'Dropped kerbs',
    kind: 'drop',
    seed() {
      keptIn.clear();
      const out: EntityBase[] = [entity({ id: GROUP, name: 'Dropped kerbs', kind: 'group', data: { undeletable: true } })];
      for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.drops ?? []) {
        keptIn.set(r.id, { key, reach: reachOf(r) });
        out.push(dropEntity(r));
      }
      return out;
    },
    apply(e) {
      if (!isDrop(e)) return;
      const rec = recOf(e), was = keptIn.get(rec.id);
      const cur = was ? host().worldEdits.data.blocks[was.key]?.drops?.find((d) => d.id === rec.id) : undefined;
      if (cur && JSON.stringify(cur) === JSON.stringify(rec)) return;
      writeDrop(rec, rec.id);
    },
    removed(e) {
      if (isDrop(e) && !teardown.on) writeDrop(null, e.id.slice(5));
    },
    gizmo: (e) => (isDrop(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true } : null),
    bounds(e, out) {
      if (!isDrop(e)) return false;
      const w = worldOf(e), d = e.data, m = Number(d.len) / 2 + Number(d.slope);
      out.makeEmpty();
      out.expandByPoint(new THREE.Vector3(w.x - m, w.y - 0.1, w.z - m)).expandByPoint(new THREE.Vector3(w.x + m, w.y + 0.4, w.z + m));
      return true;
    },
    createEntity: (pos) => createDrop(pos),
    duplicable: (e) => isDrop(e),
    contextMenu: { hitTest: (p) => dropHit(p), provider: () => null },
  };
}
