// Draw Car Park (Kobina, 17 Oct 2026, among the path tools: "car park (whose icon should now be square-parking from
// lucide)"): a car park drawn as every outline is, its corners clicked on the ground (src/editor/draw.ts), and made as
// Clay's car park (src/editor/vendor/roads/carPark.ts), whose bays and aisles are laid out inside it and set in the Roads
// panel. Clay lays bays out in a convex outline only, so a drawn one is the hull of the corners clicked, turned so its
// aisles (Clay's local x) run along its longest side. Its corners are then its nodes, dragged, added and taken out as
// every outline's are; a move that would bend it in is not taken.
import * as THREE from 'three';
import type { MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { compositeWorldMatrix, effectiveLocked, indexEntities } from '@sculptor/modules/roads/compositeGroup';
import { roadPrimitiveOf } from '@sculptor/modules/roads/roadEntity';
import { entityXZMatrix } from '@sculptor/modules/shared/planarTransform';
import { DEFAULT_CAR_PARK } from '../vendor/roads/carPark';
import type { PressDrag } from '../accra';
import { addDrawTool, addOutlineOwner, handleDouble, handlePress, type Pt } from '../draw';
import { useTools } from '../tools';

export const isCarPark = (e: EntityBase): boolean => e.kind === 'road' && roadPrimitiveOf(e) === 'carpark';

/** the hull of the points (Andrew's monotone chain), anticlockwise, no point on a side kept */
function hull(p: readonly Pt[]): Pt[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Pt[]) => {
    const h: Pt[] = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return s.length < 3 ? s : [...half(s), ...half([...s].reverse())];
}

/** whether an outline is convex (every turn one way, once round; a point on a side is allowed) */
function convex(q: readonly Pt[]): boolean {
  const n = q.length;
  if (n < 3) return false;
  let sign = 0, turn = 0;
  for (let i = 0; i < n; i++) {
    const a = q[i], b = q[(i + 1) % n], c = q[(i + 2) % n];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], cr = ux * vy - uy * vx;
    if (Math.abs(cr) > 1e-6) {
      if (sign && Math.sign(cr) !== sign) return false;
      sign = Math.sign(cr);
    }
    turn += Math.atan2(cr, ux * vx + uy * vy);
  }
  return sign !== 0 && Math.abs(Math.abs(turn) - 2 * Math.PI) < 0.01;
}

const v = new THREE.Vector3();
/** corners on the ground (x east, y north) into a car park's own frame, as Clay keeps them ([x, 0, z]) */
const toLocal = (m: THREE.Matrix4, q: readonly Pt[]): number[][] => {
  const inv = m.clone().invert();
  return q.map(([x, y]) => { v.set(x, 0, -y).applyMatrix4(inv); return [+v.x.toFixed(3), 0, +v.z.toFixed(3)]; });
};
const worldOf = (e: EntityBase) => compositeWorldMatrix(e, indexEntities(Object.values(useEditor.getState().entities)));

/** a car park's corners on the ground (x east, y north) */
export function carParkCorners(e: EntityBase): Pt[] {
  const m = worldOf(e), poly = Array.isArray(e.data.polygon) ? (e.data.polygon as number[][]) : [];
  return poly.map((p) => { v.set(p[0], 0, p[2] ?? p[1]).applyMatrix4(m); return [+v.x.toFixed(2), +(-v.z).toFixed(2)] as Pt; });
}

/** a car park's corners written from its nodes (the history step is the caller's); a bent-in outline is not taken */
const setCorners = (id: string) => (q: Pt[]): void => {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e) return;
  if (!convex(q)) { s.setStatus('Car park: that would bend its outline in (its bays are laid out in a convex outline only)'); return; }
  s.updateEntity(id, { data: { ...e.data, polygon: toLocal(worldOf(e), q) } });
};

// Draw Car Park is drawn as every outline is; the bays' angle from its options
addDrawTool({
  id: 'carpark.draw', closed: true, noun: 'car park',
  done(q) {
    const s = useEditor.getState(), c = hull(q);
    if (c.length < 3) { s.setStatus('A car park needs three corners that are not in a line.'); return; }
    // (its middle, and the heading of its longest side: Clay's aisles run along its local x)
    let cx = 0, cy = 0, a = 0, longest = 0;
    c.forEach(([x, y], i) => {
      const [x2, y2] = c[(i + 1) % c.length], len = Math.hypot(x2 - x, y2 - y);
      if (len > longest) { longest = len; a = Math.atan2(y2 - y, x2 - x); }
      cx += x; cy += y;
    });
    cx /= c.length; cy /= c.length;
    const e: EntityBase = {
      id: nextId('road'), name: 'Car Park', kind: 'road', parentId: null, visible: true, locked: false,
      position: [+cx.toFixed(2), 0, +(-cy).toFixed(2)], rotation: [0, +a.toFixed(5), 0], scale: [1, 1, 1],
      data: { primitive: 'carpark', polygon: [], ...DEFAULT_CAR_PARK, bayAngle: useTools.getState().parkAngle },
    };
    e.data.polygon = toLocal(entityXZMatrix(e), c);
    s.addEntity(e, true, 'Draw car park');
    if (c.length < q.length) s.setStatus(`Car park: ${q.length - c.length} corner${q.length - c.length === 1 ? '' : 's'} that bent its outline in left out (its bays are laid out in a convex outline)`);
  },
});

const editable = (e: EntityBase): boolean => {
  const s = useEditor.getState();
  return isCarPark(e) && e.visible && !effectiveLocked(e, indexEntities(Object.values(s.entities)));
};
// the selected car park's outline and corners are the editor's outline (src/editor/draw.ts)
addOutlineOwner({
  pts: (e) => (editable(e) ? carParkCorners(e) : null),
  set: (e, q) => setCorners(e.id)(q),
  closed: () => true,
  label: () => 'Reshape car park',
});

function selectedCarPark(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.activeTool !== 'carpark.draw' && s.selectedIds.length === 1 && e && editable(e) ? e : null;
}
/** a press on the selected car park's corner drags it (src/editor/modules/drawnRoads.tsx asks first) */
export function carParkPress(probe: MenuProbe): PressDrag | null {
  const e = selectedCarPark();
  return e ? handlePress(probe, carParkCorners(e), setCorners(e.id), 'Reshape car park') : null;
}
/** a double-click on its corner takes it out, on its side adds one there */
export function carParkDouble(probe: MenuProbe): boolean {
  const e = selectedCarPark();
  return e ? handleDouble(probe, carParkCorners(e), true, setCorners(e.id), 'Reshape car park') : false;
}
