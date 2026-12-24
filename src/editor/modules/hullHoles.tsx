// Hull holes as things of the editor (docs/research/sea-shore/06-editable.md): a hole in a placed boat, a thing of its own,
// filed under the boat in Layers, so it moves, hides, copies and goes with her. The Hull Hole tool makes one where the hull is
// clicked; a picked one is dragged along the hull; Properties (src/editor/panels/hullHoles.tsx) sets where, how big, how torn,
// and whether a board is nailed over it. Saved in world.json `hullHoles`; what it does to her is wasm/accra-shore boats.rs, drawn
// by src/render/shore/boats.ts.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import type { AssetPlace } from '../../data/worldEdits';
import { HOLES_MOST, HULL_HOLE, holeOf, isBoat, type HullHoleRec } from '../../shore/boats';
import { entity, shown, type AccraModule, type PressDrag } from '../accra';
import { host } from '../host';
import type { Inspection } from '../inspect';
import { pointOnAsset, setHullHoles } from './placedAssets';

export const isHole = (e: EntityBase): boolean => e.kind === 'hullhole';
const ents = () => useEditor.getState().entities;
const on = (): boolean => host().q.floodBodies > 0;
/** the row of a placement, and a row's placement (src/editor/modules/placedAssets.tsx pidOf) */
const rowOf = (boat: string): string => `asset:${boat}`, boatIn = (e: EntityBase): string => (e.parentId ?? '').replace(/^asset:/, '');
export const holesIn = (row: string): EntityBase[] => Object.values(ents()).filter((e) => isHole(e) && e.parentId === row);

const holeRow = (r: HullHoleRec): EntityBase => entity({
  id: r.id, name: r.name, kind: 'hullhole', parentId: rowOf(r.boat), visible: !r.hidden, position: [0, 0, 0],
  data: { along: r.along, round: r.round, r: r.r, long: r.long, plug: r.plug, seed: r.seed },
});
export function holeRec(e: EntityBase): HullHoleRec {
  const d = e.data as unknown as HullHoleRec;
  return holeOf({ id: e.id, name: e.name, boat: boatIn(e), along: +Number(d.along).toFixed(3), round: +Number(d.round).toFixed(1), r: +Number(d.r).toFixed(3), long: +Number(d.long).toFixed(2), plug: d.plug, seed: d.seed, ...(shown(e) ? {} : { hidden: true }) });
}
const holesNow = (): HullHoleRec[] => Object.values(ents()).filter((e) => isHole(e) && ents()[e.parentId ?? '']?.kind === 'asset').map(holeRec);
const lay = (): void => setHullHoles(holesNow());

export function changeHole(id: string, f: (r: HullHoleRec) => void): void {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !isHole(e)) return;
  const r = holeRec(e);
  f(r);
  const { along, round, r: size, long, plug, seed } = holeOf(r);
  s.updateEntity(id, { data: { ...e.data, along, round, r: size, long, plug, seed } });
}
/** no two alike, as torn wood is */
const freshSeed = (): number => 1 + holesNow().reduce((n, h) => Math.max(n, h.seed), 0);
const nameOf = (row: string): string => { const l = holesIn(row); let n = l.length + 1; while (l.some((e) => e.name === `Hull hole ${n}`)) n++; return `Hull hole ${n}`; };

/** one more in a boat's row, picked: at a place of hers, or on her side a third from the bow, just under the water */
export function addHole(row: string, at: { along: number; round: number } = { along: 0.35, round: 48 }, as: Partial<HullHoleRec> = {}): EntityBase | null {
  const l = holesIn(row);
  if (l.length >= HOLES_MOST) return null;
  return holeRow({ ...HULL_HOLE, ...as, id: nextId('hole'), name: nameOf(row), boat: row.replace(/^asset:/, ''), ...at, seed: freshSeed() });
}

const spot = (e: EntityBase) => { const r = holeRec(e); return host().floods()?.spot(r.boat, r.along, r.round) ?? null; };
/** the hole under the pointer, nearest first; the hull behind it does not count (it is in it) */
function under(probe: MenuProbe, only?: ReadonlySet<string>): { e: EntityBase; d: number } | null {
  let best: { e: EntityBase; d: number } | null = null;
  for (const e of Object.values(ents())) {
    if (!isHole(e) || !shown(e) || (only && !only.has(e.id))) continue;
    const s = spot(e);
    if (!s || s.out.dot(probe.ray.direction) > 0.35) continue;
    const d = probe.ray.origin.distanceTo(s.at), r = holeRec(e);
    if (probe.ray.distanceSqToPoint(s.at) > Math.max(r.r * Math.max(1, r.long) * 1.15, 0.05, d * 0.008) ** 2 || (best && d >= best.d)) continue;
    best = { e, d };
  }
  return best;
}
function hit(probe: MenuProbe): MenuHitCandidate | null {
  const u = under(probe);
  return u && { entityId: u.e.id, kind: 'hullhole', subject: null, specificity: MENU_HIT.BODY + 3, distance: Math.max(0, u.d - 0.4) };
}
/** a picked hole dragged: along the hull, wherever on her the pointer is */
function press(probe: MenuProbe): PressDrag | null {
  const s = useEditor.getState();
  if (s.activeTool !== 'select' && s.activeTool !== 'move') return null;
  const u = under(probe, new Set(s.selectedIds));
  if (!u) return null;
  let moved = false;
  return {
    clickThrough: true,
    move(ray) {
      const at = pointOnAsset(ray, boatIn(u.e)), h = at && host().floods()?.hit(at);
      if (!h || h.id !== boatIn(u.e)) return;
      if (!moved) { moved = true; useEditor.getState().pushHistory('Move the hole'); }
      changeHole(u.e.id, (r) => { r.along = h.along; r.round = h.round; });
    },
    end() { /* (it is where it was let go) */ },
  };
}

/** looked at square on, from a little over it */
const alone: Inspection = {
  order: () => Object.values(ents()).filter(isHole).map((e) => e.id),
  async open(id) {
    const e = ents()[id], s = e && spot(e);
    if (!s) return 'Her boat is not drawn now.';
    const r = holeRec(e), far = Math.max(1.6, r.r * Math.max(1, r.long) * 5), d = s.out, p = s.at.clone().addScaledVector(d, far), flat = Math.max(0.05, Math.hypot(d.x, d.z));
    p.y += far * 0.12;
    return { start: () => { /* (she stays as she is) */ }, stop: () => { /* */ }, from: { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(d.x, d.z), pitch: -Math.atan2(p.y - s.at.y, flat * far) }, note: `${Math.round(r.r * 200)} cm across${r.plug ? ', boarded up' : ''}` };
  },
};

export function hullHolesModule(): AccraModule {
  return {
    id: 'hullhole', title: 'Hull holes', kind: 'hullhole',
    seed() {
      const d = host().worldEdits.data, rows = new Set((d.assets ?? []).filter((a: AssetPlace) => !a.zone && isBoat(a.asset)).map((a) => a.id));
      const l = on() ? (d.hullHoles ?? []).filter((h) => rows.has(h.boat)).map(holeOf) : [];
      if (l.length) setHullHoles(l);
      return l.map(holeRow);
    },
    apply(e, prev) {
      if (!isHole(e) || (prev && prev !== e && prev.data === e.data && prev.visible === e.visible && prev.parentId === e.parentId && prev.name === e.name)) return;
      // (a copy lies on what it was copied from: beside it, torn its own way)
      if (!prev) {
        const twin = holesIn(e.parentId ?? '').find((x) => x.id !== e.id && x.data.along === e.data.along && x.data.round === e.data.round);
        if (twin) queueMicrotask(() => { if (ents()[e.id]) changeHole(e.id, (r) => { r.along = r.along < 0.88 ? r.along + 0.07 : r.along - 0.07; r.seed = freshSeed(); }); });
      }
      lay();
    },
    removed(e) { if (isHole(e)) lay(); },
    save() {
      if (!on()) return;
      const w = host().worldEdits.data, l = holesNow().sort((a, b) => (a.boat < b.boat ? -1 : a.boat > b.boat ? 1 : a.seed - b.seed));   // (the same file however the rows lie)
      if (l.length) w.hullHoles = l; else delete w.hullHoles;
    },
    pressAt: press,
    gizmo: () => null,
    ownOutline: () => false,
    bounds(e, out) {
      const s = isHole(e) ? spot(e) : null;
      if (!s) return false;
      const r = holeRec(e), k = Math.max(0.05, r.r * Math.max(1, r.long));
      out.setFromCenterAndSize(s.at, new THREE.Vector3(k, k, k).multiplyScalar(2.1));
      return true;
    },
    canReparent: (e, parent) => (isHole(e) ? parent?.kind === 'asset' && isBoat(String(parent.data.assetId)) : true),
    // (as the last one there is, in the boat that was clicked)
    createEntity: (pos) => {
      const h = host().floods()?.hit(new THREE.Vector3(...pos)), row = h && h.off < 0.8 ? rowOf(h.id) : '';
      if (!h || !ents()[row]) { useEditor.getState().setStatus('Click on the hull of a canoe placed here (one a fishing beach made is the beach\'s)'); return null as never; }
      const last = holesIn(row).at(-1), as = last ? holeRec(last) : HULL_HOLE;
      return addHole(row, h, { r: as.r, long: as.long, plug: as.plug })!;
    },
    inspect: (e) => (isHole(e) ? alone : null),
    duplicable: (e) => isHole(e) && holesIn(e.parentId ?? '').length < HOLES_MOST,
    contextMenu: { hitTest: hit, provider: () => null },
  };
}
