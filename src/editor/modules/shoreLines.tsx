// What is laid on the beach along a line, and what is pressed into its sand, as things of the editor (Kobina, 22 Dec 2026:
// "this is a game engine where things are supposed to be creatable/editable/deletable"; docs/research/sea-shore/06-editable.md).
//
// A wrack line is what a tide left: weed and twigs, drifts of shells, rubbish, along a line (Wrack Line tool). A track is
// somebody's or something's prints from one place to another (Track tool): a person, a horse, a dog, a car, a canoe pushed
// down; it stays as laid, where the prints of play fade. A print shape is what a foot, hoof, paw or tyre leaves: the sixteen
// the game is made with can be changed and put back, any can be copied, for a track to leave. Saved in world.json `wracks`,
// `tracks` and `printShapes`. Both lines are paths like every other (src/editor/pathKind.ts); the shore's worker lays them
// (wasm/accra-shore lines.rs) and the ground's shader shows them: no mesh but the rubbish near the camera.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { TRACK_MAKERS, trackOf, wrackOf, type TrackRec, type WrackRec } from '../../shore/lines';
import { PRINT_SHAPES, PRINT_SHAPE_MOST, shapesOf, shapesToSave, type PrintShapeRec } from '../../shore/prints';
import { entity, seededRows, shown, type AccraModule } from '../accra';
import { SAND_GROUP, beachPart, layBeach } from '../beachRows';
import { beachInspection } from '../shoreInspect';
import type { Pt } from '../draw';
import { host } from '../host';
import { centred, rowLocal, rowPts } from '../lines';
import { definePath, type PathKind } from '../pathKind';
import { distToRuns, gapsIn } from '../paths';

export const WRACKS_GROUP = 'g:wracks';
export const TRACKS_GROUP = 'g:tracks';
export const SHAPES_GROUP = 'g:printshapes';
export const isWrack = (e: EntityBase): boolean => e.kind === 'wrack';
export const isTrack = (e: EntityBase): boolean => e.kind === 'track';
export const isPrintShape = (e: EntityBase): boolean => e.kind === 'printshape';
const ents = () => useEditor.getState().entities;

// ------------------------------------------------------------------ rows and records
type Line = WrackRec | TrackRec;
/** a line's settings but its path and name, which its row keeps in their own places */
const lookOf = (r: Line): object => { const { id: _i, name: _n, pts: _p, gaps: _g, hidden: _h, ...look } = r; return look; };
function lineRow(kind: 'wrack' | 'track', r: Line): EntityBase {
  const { cx, cy, local } = centred(r.pts);
  return entity({ id: r.id, name: r.name, kind, parentId: kind === 'wrack' ? WRACKS_GROUP : TRACKS_GROUP, visible: !r.hidden, position: [cx, host().terrain.heightAt(cx, cy), -cy],
    data: { local, look: lookOf(r), ...(r.gaps?.length ? { gaps: [...r.gaps] } : {}) } });
}
let moving: { id: string; pts: Pt[] } | null = null;
const saved = (e: EntityBase) => { const pts = moving?.id === e.id ? moving.pts : rowPts(e), gaps = gapsIn(e.data, pts.length); return { ...(e.data.look as object), id: e.id, name: e.name, pts, gaps: gaps.length ? gaps : undefined, hidden: !shown(e) }; };
export const wrackRec = (e: EntityBase): WrackRec => wrackOf(saved(e));
export const trackRec = (e: EntityBase): TrackRec => trackOf(saved(e));

const shapeRow = (s: PrintShapeRec): EntityBase => {
  const { id, name, ...set } = s;
  return entity({ id: `print:${id}`, name, kind: 'printshape', parentId: SHAPES_GROUP, data: { sid: id, set, ...(PRINT_SHAPES.some((x) => x.id === id) ? { undeletable: true } : {}) } });
};
export const shapeRec = (e: EntityBase): PrintShapeRec => ({ ...(e.data.set as Omit<PrintShapeRec, 'id' | 'name'>), id: e.data.sid as string, name: e.name });
export const shapesNow = (): PrintShapeRec[] => shapesOf(seededRows(isPrintShape).map(shapeRec));
export const shapeRowOf = (id: string): EntityBase | undefined => Object.values(ents()).find((e) => isPrintShape(e) && e.data.sid === id);

const wracksNow = (): WrackRec[] => seededRows(isWrack).map(wrackRec), tracksNow = (): TrackRec[] => seededRows(isTrack).map(trackRec);
beachPart(() => ({ wracks: wracksNow(), tracks: tracksNow(), shapes: shapesNow() }));

// ------------------------------------------------------------------ made, changed, copied
const freeName = (base: string, test: (e: EntityBase) => boolean): string => {
  const names = new Set(Object.values(ents()).filter(test).map((e) => e.name));
  let n = 1;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
};
export function changeLine<T extends Line>(id: string, f: (r: T) => void): void {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !(isWrack(e) || isTrack(e))) return;
  const r = structuredClone(isWrack(e) ? wrackRec(e) : trackRec(e)) as T;
  f(r);
  s.updateEntity(id, { data: { ...e.data, look: lookOf(isWrack(e) ? wrackOf(r as WrackRec) : trackOf(r as TrackRec)) } });
}
export function changeShape(id: string, f: (r: PrintShapeRec) => void): void {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !isPrintShape(e)) return;
  const r = structuredClone(shapeRec(e));
  f(r);
  const { id: _i, name, ...set } = shapesOf([r]).find((x) => x.id === r.id) ?? r;
  s.updateEntity(id, { name: r.name || name, data: { ...e.data, set } });
}
/** a copy of a shape, a row of its own, picked (one undo step) */
export function copyShape(id: string): void {
  const s = useEditor.getState(), all = shapesNow(), of = all.find((x) => x.id === id);
  if (!of) return;
  if (all.length >= PRINT_SHAPE_MOST) { s.setStatus(`There are ${PRINT_SHAPE_MOST} print shapes, the most there can be: delete one first.`); return; }
  const n = nextId('print'), row = shapeRow({ ...of, id: n, name: freeName(of.name, isPrintShape), from: of.from ?? of.id });
  s.addEntities([row], [row.id], 'Copy print shape');
}
/** a shape Duplicate copied: its own id, the shape it came from */
function ownCopy(e: EntityBase): void {
  queueMicrotask(() => {
    const cur = ents()[e.id];
    if (!cur || Object.values(ents()).filter((o) => isPrintShape(o) && o.data.sid === cur.data.sid).length < 2) return;
    useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: { ...cur, data: { ...cur.data, sid: e.id, undeletable: undefined, set: { ...(cur.data.set as object), from: cur.data.sid as string } } } } }));
  });
}

// ------------------------------------------------------------------ the two path kinds
const setPts = (id: string) => (q: Pt[], gaps?: number[]): void => {
  const cur = ents()[id];
  if (!cur) return;
  const data: Record<string, unknown> = { ...cur.data, local: rowLocal(cur, q) };
  if (gaps) { if (gaps.length) data.gaps = gaps; else delete data.gaps; }
  useEditor.getState().updateEntity(id, { data });
};
const linePath = (kind: 'wrack' | 'track', noun: readonly [string, string], tool: string, reach: (e: EntityBase) => number, more: { directed?: boolean; turned?: string }): PathKind => {
  const is = kind === 'wrack' ? isWrack : isTrack, base = kind === 'wrack' ? 'Wrack line' : 'Track';
  return definePath({
    kind, noun, is, closed: false, pts: rowPts, ...more,
    set: (e, q, gaps) => setPts(e.id)(q, gaps),
    gaps: (e) => gapsIn(e.data, rowPts(e).length),
    make(q, gaps, look) {
      // (drawn new: as the last one of them picked or drawn was)
      const as = look ?? seededRows(is)[0], id = nextId(kind), at = { id, name: look?.name ?? freeName(base, is), pts: q, gaps: gaps.length ? gaps : undefined, hidden: undefined };
      const set = (as?.data.look ?? {}) as object;
      return lineRow(kind, kind === 'wrack' ? wrackOf({ ...set, ...at }) : trackOf({ ...set, ...at, ...(look ? {} : { seed: Math.floor(Math.random() * 10000) }) }));
    },
    draw: { tool },
    bodyReach: reach,
    duplicable: () => true,
  });
};
const wide = (e: EntityBase): number => (isWrack(e) ? wrackRec(e).width / 2 + 0.2 : trackRec(e).spread * (trackRec(e).count > 1 ? 0.5 : 0) + 0.5);
export const wrackPath = linePath('wrack', ['wrack line', 'wrack lines'], 'wrack.draw', wide, {});
export const trackPath = linePath('track', ['track', 'tracks'], 'track.draw', wide, { directed: true, turned: 'its steps going the other way' });

// ------------------------------------------------------------------ the modules
const hitOf = (is: (e: EntityBase) => boolean, over: number) => (probe: MenuProbe): MenuHitCandidate | null => {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  let best: { e: EntityBase; d: number } | null = null;
  for (const e of Object.values(ents())) {
    if (!is(e) || !shown(e)) continue;
    const q = rowPts(e), d = distToRuns(g.x, -g.z, q.flat(), gapsIn(e.data, q.length));
    if (d < wide(e) && (!best || d < best.d)) best = { e, d };
  }
  return best ? { entityId: best.e.id, kind: best.e.kind, subject: null, specificity: MENU_HIT.BODY - 2 + over, distance: probe.ray.origin.distanceTo(g) + 0.4 } : null;
};
const v = new THREE.Vector3();
const on = (): boolean => host().q.sandKinds > 0;
function lineModule(kind: 'wrack' | 'track', title: string, group: string, path: PathKind, over: number): AccraModule {
  const is = kind === 'wrack' ? isWrack : isTrack;
  // (looked at alone: the middle of it, near enough for its weed or its prints)
  const alone = beachInspection(is, (e) => {
    const pts = rowPts(e), long = pts.slice(1).map(([x, y], i) => Math.hypot(x - pts[i][0], y - pts[i][1])), all = long.reduce((a, b) => a + b, 0);
    let left = all / 2, i = 0;
    while (i < long.length - 1 && left > long[i]) left -= long[i++];
    const f = long[i] > 0 ? left / long[i] : 0, x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
    return { at: new THREE.Vector3(x, host().terrain.heightAt(x, y), -y), far: 4.5, up: 2.4, note: `${all.toFixed(all < 10 ? 1 : 0)} m long, seen at its middle` };
  });
  return {
    id: kind, title, kind,
    seed() {
      if (!on()) return [];
      const w = host().worldEdits.data, l: (WrackRec | TrackRec)[] = (kind === 'wrack' ? w.wracks : w.tracks) ?? [];
      return [entity({ id: group, name: title, kind: 'group', parentId: SAND_GROUP, data: { undeletable: true } }),
        ...l.filter((r) => Array.isArray(r.pts) && r.pts.length >= 2).map((r) => lineRow(kind, kind === 'wrack' ? wrackOf(r) : trackOf(r as TrackRec)))];
    },
    apply(e, prev) {
      if (prev && prev !== e && prev.data === e.data && prev.visible === e.visible && prev.position === e.position && prev.rotation === e.rotation) return;
      if (moving?.id === e.id) moving = null;
      layBeach();
    },
    removed: layBeach,
    reordered: layBeach,
    preview(e, o) {
      if (!is(e)) return;
      const c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y);
      moving = { id: e.id, pts: (e.data.local as Pt[]).map(([a, b]): Pt => [o.position.x + a * c - b * s, -o.position.z + a * s + b * c]) };
      layBeach();
    },
    save() {
      if (!ents()[group]) return;
      const w = host().worldEdits.data;
      if (kind === 'wrack') { const l = wracksNow(); if (l.length) w.wracks = l; else delete w.wracks; } else { const l = tracksNow(); if (l.length) w.tracks = l; else delete w.tracks; }
    },
    canReparent: (e, parent) => (is(e) ? parent?.id === group : true),
    ...path.hooks,
    bounds(e, out) {
      if (!is(e)) return false;
      const t = host().terrain;
      out.makeEmpty();
      for (const [x, y] of rowPts(e)) out.expandByPoint(v.set(x, t.heightAt(x, y), -y));
      out.expandByScalar(wide(e));
      return true;
    },
    contextMenu: { hitTest: hitOf(is, over), provider: () => null },
    inspect: (e) => (is(e) ? alone : null),
  };
}
export const wracksModule = (): AccraModule => lineModule('wrack', 'Wrack lines', WRACKS_GROUP, wrackPath, 1);
export const tracksModule = (): AccraModule => lineModule('track', 'Tracks', TRACKS_GROUP, trackPath, 2);
export function printShapesModule(): AccraModule {
  return {
    id: 'printshapes', title: 'Print shapes', kind: 'printshape',
    seed() {
      if (!on()) return [];
      return [entity({ id: SHAPES_GROUP, name: 'Print shapes', kind: 'group', parentId: SAND_GROUP, data: { undeletable: true, startShut: true } }), ...shapesOf(host().worldEdits.data.printShapes).map(shapeRow)];
    },
    apply(e, prev) {
      if (prev && prev !== e && prev.data === e.data && prev.name === e.name) return;
      if (!prev && !e.id.startsWith('print:')) ownCopy(e);
      layBeach();
    },
    removed: layBeach,
    save() {
      if (!ents()[SHAPES_GROUP]) return;
      const w = host().worldEdits.data, l = shapesToSave(shapesNow());
      if (l.length) w.printShapes = l; else delete w.printShapes;
    },
    canReparent: (e, parent) => (isPrintShape(e) ? parent?.id === SHAPES_GROUP : true),
    duplicable: isPrintShape,
  };
}
/** the groups' own rows (their Properties: src/editor/panels/shoreLines.tsx) */
export const shoreGroupModules = (): AccraModule[] => [[WRACKS_GROUP, 'Wrack lines'], [TRACKS_GROUP, 'Tracks'], [SHAPES_GROUP, 'Print shapes']].map(([id, title]) => ({ id, title, duplicable: () => false }));
export const makerName = (who: string): string => TRACK_MAKERS.find(([w]) => w === who)?.[1] ?? '';
