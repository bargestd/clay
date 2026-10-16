// Roads drawn in the editor, with Clay's road tools as flight-sim has them, borrowed whole: the module, its Roads panel,
// its right-click menu and every edit (src/editor/vendor/sculptor/modules/roads), and the road system that builds them
// (src/editor/vendor/roads), all copied unchanged.
//   Road (road.edit)          click a drawn road to select it; drag its anchors to reshape it; double-click the road to
//                             add an anchor, an anchor to take it away; Shift or Ctrl on anchors picks the section a
//                             marking style is set for. The options bar: class, width, closed loop, add, remove, split,
//                             smooth, simplify, and Add Spline Road.
//   Paint Road (spline.road)  drag on the ground to draw a road; Ctrl or ⌘ for a straight one.
//   the Roads panel           flight-sim's: class and lanes, surface, markings by section, footways and kerbs, street
//                             furniture, bus stops, roundabouts, car parks, the signal scheme, and the network's counts.
// What flight-sim's RoadsScene does with React Three Fiber is done here on the game's scene: the network goes to the
// game's drawn roads (src/roads/drawn.ts, meshed in a generation worker, drawn in play too), and the selected road's
// outline, its anchors and the stroke being painted are drawn as every path in the editor is (Kobina, 16 Oct 2026:
// src/editor/draw.ts: the path yellow, the anchors blue discs, the picked ones green, the stroke cyan, all at the same
// height; the node cursor over an anchor), rebuilt when they change. And handled as every path's nodes are: a drag
// starts after 4 px and moves every picked anchor, Ctrl or Cmd dragged off the anchors boxes them, Delete takes the
// picked anchors out (not the road), Esc lets go of them; Clay's Shift and Ctrl picks, double-clicks and menus stay.
// Save writes the roads into public/edits/world.json `roads`.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import {
  RoadsModule, ROAD_SUBJECTS, addSplineRoad, deleteRoadPoint, extendSelection, getNodeSelection, insertRoadPointAt,
  roadPaintAppend, roadPaintEnd, roadPaintStart, roadPrimitiveOf, roadsHitTest, roadsMenuProvider, selectNode,
  setActiveRoadHandle, setNodeSelection,
} from '@sculptor/modules/roads/RoadsModule';
import { recordingRoadId } from '@sculptor/modules/roads/roadEditing';
import { publishRoadReport } from '@sculptor/modules/roads/roadStats';
import { selectionFor } from '@sculptor/modules/roads/nodeSelection';
import { compositeWorldMatrix, effectiveLocked, indexEntities, isCompositeRoot, type EntityIndex } from '@sculptor/modules/roads/compositeGroup';
import { entityWorldPoints } from '@sculptor/modules/roads/roadEntity';
import { resampleCenterline } from '../vendor/roads/three/roadPath';
import type { AccraModule, PressDrag } from '../accra';
import { host } from '../host';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { NODE, boxSelectOver, makeHandles, nearNode, setHandles } from '../draw';
import { addHandleHover } from '../handleHover';
import { roadEntities } from '../../roads/drawn';
import { applyRoadSides } from './roadSides';
import { carParkCorners, carParkDouble, carParkPress, isCarPark } from './carParks';

/** tools during which a selected road shows its anchors (flight-sim's RoadsScene) */
const HANDLE_TOOLS = new Set(['select', 'move', 'road.edit']);

// (and the bridges, Clay's: they are built with the roads they carry, and saved with them: src/editor/modules/bridges.tsx)
const isRoadEntity = (e: EntityBase) => e.kind === 'road' || e.kind === 'bridge' || isCompositeRoot(e);
const ground = (x: number, z: number) => Math.max(host().terrain.heightAt(x, -z), 0);

/** the selected spline road that can be edited (as flight-sim's RoadsScene decides it) */
function editableRoad(): { e: EntityBase; index: EntityIndex } | null {
  const s = useEditor.getState();
  if (s.selectedIds.length !== 1) return null;
  const e = s.entities[s.selectedIds[0]];
  if (!e || e.kind !== 'road' || e.locked || !e.visible || roadPrimitiveOf(e) !== 'road') return null;
  const index = indexEntities(Object.values(s.entities));
  return effectiveLocked(e, index) ? null : { e, index };
}

/** the selected road's anchors where they are drawn (three.js), while a handle tool is armed: what a press, the node
 *  cursor and a box are tested against */
let anchorsShown: THREE.Vector3[] = [];

/** the selected road's outline, its anchors and the stroke being painted: every path's look (src/editor/draw.ts) */
class Overlay {
  readonly group = new THREE.Group();
  private readonly outline = new FatLine(16384, EDITOR_LINE.select, 2, 'editor_road_path');
  private readonly stroke = new FatLine(16384, EDITOR_LINE.draw, 3, 'editor_road_stroke');
  private readonly anchors = makeHandles('editor_road_anchors');

  constructor() {
    this.group.add(this.outline.group, this.stroke.group, this.anchors);
    this.anchors.visible = false;
    this.group.name = 'editor_roads';
  }

  /** the selected road: outline, and anchors when a handle tool is armed */
  selected(road: { e: EntityBase; index: EntityIndex } | null, tool: string): void {
    anchorsShown = [];
    if (!road) { this.outline.visible = this.anchors.visible = false; return; }
    const m = compositeWorldMatrix(road.e, road.index);
    const pts = entityWorldPoints(road.e, m);
    const frames = resampleCenterline(pts, road.e.data.closed === true, 4);
    const line: number[] = [];
    for (const f of frames) line.push(f.x, ground(f.x, f.z) + NODE.lift, f.z);
    this.outline.through(line, line.length / 3, false);
    this.outline.visible = line.length >= 6;
    if (!HANDLE_TOOLS.has(tool)) { this.anchors.visible = false; return; }
    const sel = getNodeSelection(), at = new Float32Array(pts.length * 3), on = new Float32Array(pts.length);
    pts.forEach((p, i) => {
      const v = new THREE.Vector3(p.x, ground(p.x, p.z) + NODE.lift, p.z);
      anchorsShown.push(v);
      at.set([v.x, v.y, v.z], i * 3);
      on[i] = sel.roadId === road.e.id && sel.indices.includes(i) ? 1 : 0;
    });
    setHandles(this.anchors, at, on);
  }

  /** the freehand stroke being painted: its raw points, no ribbon */
  painting(points: number[][] | null): void {
    const pts: number[] = [];
    for (const p of points ?? []) pts.push(p[0], ground(p[0], p[2]) + NODE.lift, p[2]);
    this.stroke.through(pts, pts.length / 3, false);
    this.stroke.visible = pts.length >= 6;
  }
}

/** the selected road's anchor under a ray, within every path's node tolerance (-1: none) */
function anchorAt(ray: THREE.Ray): number {
  let best = -1, bd = Infinity;
  anchorsShown.forEach((v, i) => { const d = nearNode(ray, v); if (d < bd) { bd = d; best = i; } });
  return best;
}
// the pointer over an anchor is the node cursor, as over every path's nodes
addHandleHover((ray) => anchorsShown.length > 0 && anchorAt(ray) >= 0);
const redrawAnchors = () => overlay?.selected(useEditor.getState().editing ? editableRoad() : null, useEditor.getState().activeTool);

/** the picked anchors of the selected road taken out (a road keeps 2, a loop 3): one history step */
function removeAnchors(): boolean {
  const road = editableRoad(), sel = getNodeSelection();
  if (!road || sel.roadId !== road.e.id || !sel.indices.length) return false;
  const pts = road.e.data.points as number[][], min = road.e.data.closed === true ? 3 : 2, drop = new Set(sel.indices);
  const keep = pts.filter((_, i) => !drop.has(i));
  const s = useEditor.getState();
  if (keep.length < min) { s.setStatus(`A road keeps ${min} anchors at least: ${pts.length - min} can go of its ${pts.length}.`); return true; }
  s.pushHistory(drop.size > 1 ? 'Delete road points' : 'Delete road point');
  setNodeSelection({ roadId: road.e.id, anchor: null, indices: [] });
  s.updateEntity(road.e.id, { data: { ...road.e.data, points: keep.map((p) => [...p]) } });
  return true;
}
// Delete (or Backspace) with anchors picked takes them out, before the editor's Delete (which would remove the road);
// Esc lets go of them
addEventListener('keydown', (e) => {
  const s = useEditor.getState(), t = e.target as HTMLElement | null;
  if (!s.editing || !HANDLE_TOOLS.has(s.activeTool) || !getNodeSelection().indices.length || !editableRoad()) return;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); removeAnchors(); redrawAnchors(); }
  else if (e.key === 'Escape' && !document.querySelector('[role="menu"]')) {
    e.stopImmediatePropagation();
    const id = getNodeSelection().roadId;
    setNodeSelection({ roadId: id, anchor: null, indices: [] });
    redrawAnchors();
  }
}, { capture: true });

let overlay: Overlay | null = null;
const rc = new THREE.Raycaster();

/** what a probe hits: the selected road's anchor or carriageway (flight-sim's own test, at the ground's height under
 *  the pointer), else any drawn road by its triangles */
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  const hit = roadsHitTest(probe, g?.y ?? 0);
  if (hit) return hit;
  rc.ray.copy(probe.ray);
  const r = host().drawnRoads.roadAt(rc);
  if (!r) return null;
  return {
    entityId: r.id, kind: 'road', specificity: MENU_HIT.BODY, distance: r.distance,
    subject: { type: ROAD_SUBJECTS.RIBBON, roadId: r.id, x: r.point.x, z: r.point.z },
  };
}

/** the middle of the view on the ground (three.js x, z) */
export function viewCentre(): { x: number; z: number } {
  const ndc = new THREE.Vector2(0, 0);
  rc.setFromCamera(ndc, host().camera);
  const p = groundPointUnder(rc.ray);
  const c = host().camera.position;
  return p ? { x: p.x, z: p.z } : { x: c.x, z: c.z };
}

/** Add Spline Road where you are looking (flight-sim puts it in the middle of its world) */
export function addRoadHere(): void {
  addSplineRoad();
  const s = useEditor.getState(), id = s.selectedIds[0], e = id ? s.entities[id] : undefined;
  if (!e || e.kind !== 'road') return;
  const c = viewCentre();
  s.updateEntity(id, { position: [c.x + e.position[0], 0, c.z + e.position[2]] });
}

/** pressing on the selected road's anchor drags it; with Paint Road, a press on the ground paints a road */
function pressAt(probe: MenuProbe, ev: PointerEvent): PressDrag | null {
  const s = useEditor.getState();
  if (s.activeTool === 'spline.road') {
    const p = groundPointUnder(probe.ray);
    if (!p) return null;
    roadPaintStart(ev.ctrlKey || ev.metaKey);
    roadPaintAppend(p.x, p.z);
    return {
      move(ray) { const q = groundPointUnder(ray); if (q) roadPaintAppend(q.x, q.z); },
      end() { roadPaintEnd(); },
    };
  }
  // (a selected car park's corners are every outline's nodes: src/editor/modules/carParks.ts)
  const park = carParkPress(probe);
  if (park) return park;
  if (!HANDLE_TOOLS.has(s.activeTool)) return null;
  const road = editableRoad();
  if (!road) return null;
  const index = anchorAt(probe.ray), id = road.e.id;
  if (index < 0) {
    // Ctrl or Cmd dragged off the anchors: a box, its anchors added to the picked ones
    if (!(ev.ctrlKey || ev.metaKey) || !anchorsShown.length) return null;
    return boxSelectOver(anchorsShown, (inside) => {
      const cur = getNodeSelection(), was = cur.roadId === id ? cur.indices : [];
      setNodeSelection({ roadId: id, anchor: cur.roadId === id ? cur.anchor : null, indices: [...new Set([...was, ...inside])].sort((a, b) => a - b) });
      redrawAnchors();
      useEditor.getState().setStatus(`${getNodeSelection().indices.length} anchors picked · Delete takes them out, Esc lets go`);
    });
  }
  const ranging = ev.shiftKey, toggling = ev.ctrlKey || ev.metaKey;
  setNodeSelection(selectNode(getNodeSelection(), id, index, { shift: ranging, toggle: toggling }));
  setActiveRoadHandle(id, index);
  overlay?.selected(editableRoad(), s.activeTool);
  if (ranging || toggling) {
    // Shift-drag over the other anchors widens the section (flight-sim: a range drag)
    return {
      move(ray) {
        const k = anchorAt(ray);
        if (ranging && k >= 0) {
          setNodeSelection(extendSelection(getNodeSelection(), id, k));
          overlay?.selected(editableRoad(), useEditor.getState().activeTool);
        }
      },
      end() { /* nothing */ },
    };
  }
  // the anchor rides the ground, and the other picked ones with it, once the pointer has moved 4 px (one history step,
  // then); their points are written back in the road's own frame
  const inverse = compositeWorldMatrix(road.e, road.index).clone().invert();
  const v = new THREE.Vector3(), from = (road.e.data.points as number[][]).map((p) => [...p]);
  const moving = getNodeSelection().roadId === id && getNodeSelection().indices.includes(index) ? [...getNodeSelection().indices] : [index];
  const x0 = ev.clientX, y0 = ev.clientY;
  let going = false;
  return {
    move(ray, e) {
      if (!going) { if (Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return; going = true; useEditor.getState().pushHistory('Edit road'); }
      const q = groundPointUnder(ray);
      const ent = useEditor.getState().entities[id];
      if (!q || !ent) return;
      v.set(q.x, 0, q.z).applyMatrix4(inverse);
      const dx = v.x - from[index][0], dz = v.z - from[index][2];
      const next = from.map((p) => [...p]);
      for (const k of moving) next[k] = [from[k][0] + dx, 0, from[k][2] + dz];
      useEditor.getState().updateEntity(id, { data: { ...ent.data, points: next } });
    },
    end() { /* pushed at the first move */ },
  };
}

/** double-click: an anchor of the selected road goes, a point on its carriageway becomes one */
function doubleClickAt(probe: MenuProbe): boolean {
  if (carParkDouble(probe)) return true;
  const s = useEditor.getState();
  if (!HANDLE_TOOLS.has(s.activeTool)) return false;
  const road = editableRoad();
  if (!road) return false;
  // (an anchor by every path's node tolerance; the carriageway by Clay's own test)
  const k = anchorAt(probe.ray);
  if (k >= 0) { deleteRoadPoint(road.e.id, k); return true; }
  const hit = roadsHitTest(probe, groundPointUnder(probe.ray)?.y ?? 0);
  const sub = hit?.subject as { type?: string; x?: number; z?: number } | undefined;
  if (!hit || hit.entityId !== road.e.id) return false;
  if (sub?.type === ROAD_SUBJECTS.RIBBON && sub.x !== undefined && sub.z !== undefined) insertRoadPointAt(road.e.id, sub.x, sub.z);
  else return false;
  return true;
}

export function drawnRoadsModule(): AccraModule {
  return {
    ...RoadsModule,
    contextMenu: { hitTest, provider: roadsMenuProvider },
    seed() {
      const h = host();
      // the ground roads stand on (Clay's `heightfield`): the game's terrain. Its `size` only sets how long a road
      // Add Spline Road makes (four tenths of it either side) and the drape's step for a car park's snap
      useEditor.setState({ heightfield: { size: 250, sampleWorld: (x: number, z: number) => h.terrain.heightAt(x, -z) } });
      // (and the drains and trees of the roads' sides, as the worker laid them out: into the world edits)
      h.drawnRoads.onBuilt = (r) => { publishRoadReport(r.report); applyRoadSides(r.sides); };
      overlay ??= new Overlay();
      h.scene.add(overlay.group);
      // the network follows the road entities (the stroke being painted is shown as a line until it ends, as in
      // flight-sim: a stroke costs line updates, not network rebuilds)
      let last: EntityBase[] = [];
      let lastSel = { rec: null as EntityBase | null, tool: '', sel: '', painting: null as unknown };
      useEditor.subscribe((s) => {
        const rec = recordingRoadId();
        const roads: EntityBase[] = [];
        for (const id in s.entities) { const e = s.entities[id]; if (e.id !== rec && isRoadEntity(e)) roads.push(e); }
        // (and the groups they are filed in: flight-sim's network takes a group's place, its eye and its padlock)
        const groups = new Set<EntityBase>();
        for (const e of roads) for (let p = e.parentId ? s.entities[e.parentId] : undefined, n = 0; p && n < 16; p = p.parentId ? s.entities[p.parentId] : undefined, n++) if (!isRoadEntity(p)) groups.add(p);
        roads.push(...groups);
        if (roads.length !== last.length || roads.some((e, i) => e !== last[i])) {
          last = roads;
          h.drawnRoads.set(roads);
          // (no roads left: nothing is built, so their sides' drains and trees go here)
          if (!roads.some((r) => r.kind === 'road' || r.kind === 'bridge')) applyRoadSides({ drains: [], trees: [], roads: [] });
        }
        const sel = s.selectedIds.length === 1 ? s.selectedIds[0] : '';
        const recE = sel ? s.entities[sel] ?? null : null;
        if (recE !== lastSel.rec || s.activeTool !== lastSel.tool || sel !== lastSel.sel) {
          lastSel = { ...lastSel, rec: recE, tool: s.activeTool, sel };
          setNodeSelection(selectionFor(getNodeSelection(), sel || null));
          overlay?.selected(s.editing ? editableRoad() : null, s.activeTool);
        }
        const painting = rec ? (s.entities[rec]?.data.points as number[][] | undefined) ?? null : null;
        if (painting !== lastSel.painting) { lastSel.painting = painting; overlay?.painting(painting); }
      });
      // a road made at the world's middle by the panel (a roundabout, a car park, a spline road) comes to the view
      const known = new Set(Object.keys(useEditor.getState().entities));
      useEditor.subscribe((s) => {
        for (const id in s.entities) {
          if (known.has(id)) continue;
          known.add(id);
          const e = s.entities[id];
          if (e.kind !== 'road' || e.parentId || id === recordingRoadId() || Math.hypot(e.position[0], e.position[2]) > 50) continue;
          const c = viewCentre();
          if (Math.hypot(c.x, c.z) < 100) continue;
          queueMicrotask(() => useEditor.getState().updateEntity(id, { position: [c.x + e.position[0], 0, c.z + e.position[2]] }));
        }
      });
      return roadEntities(h.worldEdits.data.roads);
    },
    gizmo(e) {
      return e.kind === 'road' ? { translate: true, rotate: true, planar: true } : null;
    },
    // (a spline road's path and anchors are drawn, and a car park's outline and corners: no box round them as well; a
    // roundabout keeps its box)
    ownOutline: (e) => e.kind === 'road' && (roadPrimitiveOf(e) === 'road' || isCarPark(e)),
    // a road, a roundabout, a car park: copied beside itself, as in Clay
    duplicable: () => true,
    preview(e, o) {
      // the road follows the gizmo (a top-level one: its placement is its world placement)
      if (e.parentId) return;
      const s = useEditor.getState();
      const roads = Object.values(s.entities).filter(isRoadEntity)
        .map((r) => (r.id === e.id ? { ...r, position: [o.position.x, 0, o.position.z] as [number, number, number], rotation: [0, o.rotation.y, 0] as [number, number, number] } : r));
      host().drawnRoads.set(roads);
    },
    bounds(e, out) {
      if (e.kind !== 'road') return false;
      const s = useEditor.getState();
      // (a car park by its corners)
      const pts = isCarPark(e) ? carParkCorners(e).map(([x, y]) => ({ x, z: -y }))
        : entityWorldPoints(e, compositeWorldMatrix(e, indexEntities(Object.values(s.entities))));
      if (!pts.length) { out.setFromCenterAndSize(new THREE.Vector3(e.position[0], ground(e.position[0], e.position[2]), e.position[2]), new THREE.Vector3(30, 6, 30)); return true; }
      out.makeEmpty();
      for (const p of pts) out.expandByPoint(new THREE.Vector3(p.x, ground(p.x, p.z), p.z));
      out.expandByVector(new THREE.Vector3(8, 4, 8));
      return true;
    },
    save() {
      const s = useEditor.getState();
      host().worldEdits.data.roads = Object.values(s.entities).filter((e) => isRoadEntity(e) && e.id !== recordingRoadId());
    },
    editing(on) {
      if (overlay) overlay.group.visible = on;
    },
    pressAt,
    doubleClickAt,
  };
}
