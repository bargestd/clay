// A city building's outline edited in the view (Kobina, 12 Dec 2026: "I can't alter the shape of a buildings ... I want
// to be able to edit the shape"): selected, its corners are the editor's path nodes (src/editor/draw.ts, as a path's:
// a press drags one, Ctrl or ⌘ picks more or boxes them, Shift picks the corners along the outline from the one picked
// before, Delete takes the picked ones out, a double-click on an edge puts a corner in, on a corner takes it out), and
// Properties has its Shape: presets laid in its own box (rectangle, L, T, U, courtyard), Square the corners, Turn,
// Mirror, a courtyard added or taken out, which ring the corners are of, and the data's outline back. A dragged corner
// snaps onto a corner of another building of the block within 35 cm, else square to its neighbours along the
// outline's axis (Alt held: no snap).
// The shape is kept in the building's edit (src/data/worldEdits.ts BuildingEdit.shape) in the frame it stood in, about
// its centroid as the data has it: the move, turn and stretch apply on top, so reshaping keeps every other setting and
// moving keeps the shape. The block's buildings are built again from it (src/gen/worldEdits.ts outlinesPack).
// A building placed in the editor (Kobina, 12 Dec 2026: "make placed buildings reshapable too") is reshaped the same
// way, from its w × d rectangle: its shape goes into its record (BuildingPlace.shape, about its middle along its own
// axes; w and d become its box) and src/gen/placedBuildings.ts builds it on that outline. One standing in for a
// hand-built model has no shell to reshape.
import type { MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { lockedNow, worldOf, type PressDrag } from '../accra';
import { handleDouble, handlePress, refreshHandles, type Pt } from '../draw';
import { addOutlineOwner } from '../drawKinds';
import { loadedBuildings } from '../blockData';
import { blockAt } from './blocks';
import { button, buttons, check, note, row, section, select, type Items } from '../ui/panel/items';
import { feelSnap } from '../../platform/haptics';
import { PRESETS, area, boxOf, fault, mainAxis, mirrored, preset, snapCorner, squared, tidy, turned, withCourtyard, type Preset, type Shape } from '../buildingShape';

/** a building of the city's (not one placed in the editor) */
const isCity = (e: EntityBase): boolean => e.kind === 'building' && e.data.placed !== true && e.data.block !== undefined;
/** one placed in the editor with a shell of its own (not standing in for a hand-built model) */
const isPlacedShell = (e: EntityBase): boolean => e.kind === 'building' && e.data.placed === true && !e.data.model;
/** a building whose outline can be reshaped */
const shapeable = (e: EntityBase): boolean => isCity(e) || isPlacedShell(e);

/** the shape as the data has it, about its centroid, kept as a shape is (src/editor/buildingShape.ts tidy); a placed
 *  building's, its w × d rectangle about its middle */
function dataShape(e: EntityBase): Shape | null {
  if (isPlacedShell(e)) {
    const w = Number(e.data.w) / 2, d = Number(e.data.d) / 2;
    return w > 0 && d > 0 ? [[-w, -d, w, -d, w, d, -w, d]] : null;
  }
  const d = loadedBuildings(String(e.data.block)), i = Number(e.data.i);
  if (!d) return null;
  const cx = d.cx[i], cy = d.cy[i], outer: number[] = [];
  for (let k = d.ringAt[i]; k < d.ringAt[i + 1]; k += 2) outer.push(d.ring[k] - cx, d.ring[k + 1] - cy);
  const holes = (d.holes?.[i] ?? []).map((h) => h.map((v, k) => v - (k & 1 ? cy : cx)));
  return tidy([outer, ...holes]);
}

/** the building's shape now: the edited one, or the data's */
export function shapeOf(e: EntityBase): Shape | null {
  const s = e.data.shape as Shape | null | undefined;
  return Array.isArray(s) && s.length ? s : dataShape(e);
}

/** whether it has a shape of its own (a reshaped outline) */
export const reshaped = (e: EntityBase): boolean => Array.isArray(e.data.shape) && (e.data.shape as Shape).length > 0;

/** shape coordinates to the world's (local metres x, y) and back, through the entity's place, turn and stretch */
function frame(e: EntityBase) {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY), sx = e.scale[0] || 1, sz = e.scale[2] || 1;
  const ox = w.x, oy = -w.z;
  return {
    toWorld: (x: number, y: number): Pt => [ox + x * sx * c - y * sz * s, oy + x * sx * s + y * sz * c],
    toShape: (x: number, y: number): [number, number] => {
      const dx = x - ox, dy = y - oy;
      return [(dx * c + dy * s) / sx, (-dx * s + dy * c) / sz];
    },
  };
}

/** the shape as the building now stands, in world coordinates (the outline drawn when it is picked; its hit test) */
export function worldShape(e: EntityBase): Pt[][] | null {
  const s = shapeOf(e);
  if (!s) return null;
  const f = frame(e);
  return s.map((r) => { const out: Pt[] = []; for (let k = 0; k < r.length; k += 2) out.push(f.toWorld(r[k], r[k + 1])); return out; });
}

// ------------------------------------------------------------------ what Properties and the drag share
const lined = feelSnap();
/** which ring's corners are edited, by entity (0: the outer), whether a drag snaps (the editor's view, not saved) */
const state = { ring: new Map<string, number>(), snap: true };
/** the handles and the pane drawn again (the entity touched with its own data: no history step, nothing written,
 *  src/editor/modules/buildings.tsx writeEdit finds the edit unchanged) */
function told(e: EntityBase): void {
  const st = useEditor.getState(), cur = st.entities[e.id];
  if (cur) st.updateEntity(e.id, { data: { ...cur.data } });
  refreshHandles();
}
const ringOf = (e: EntityBase, s: Shape): number => Math.min(state.ring.get(e.id) ?? 0, s.length - 1);

/** Alt held: a drag does not snap */
let alt = false;
addEventListener('keydown', (ev) => { if (ev.key === 'Alt') alt = true; }, { capture: true });
addEventListener('keyup', (ev) => { if (ev.key === 'Alt') alt = false; }, { capture: true });
addEventListener('blur', () => { alt = false; });

/** the shape written (in the caller's history step), or refused with why */
function writeShape(e: EntityBase, next: Shape, tidyIt: boolean): boolean {
  const s = tidyIt ? tidy(next) : next.map((r) => r.map((v) => Math.round(v * 100) / 100));
  const why = fault(s);
  const st = useEditor.getState();
  if (why) { st.setStatus(why); return false; }
  const cur = st.entities[e.id] ?? e;
  // (a placed building's w and d follow its outline: its box along its own axes)
  const box = isPlacedShell(cur) ? extents(s[0]) : null;
  st.updateEntity(e.id, { data: { ...cur.data, shape: s, ...(box ? { w: +box[0].toFixed(2), d: +box[1].toFixed(2) } : {}) } });
  return true;
}

/** a ring's width and depth along x and y */
function extents(r: number[]): [number, number] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < r.length; k += 2) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); y0 = Math.min(y0, r[k + 1]); y1 = Math.max(y1, r[k + 1]); }
  return [x1 - x0, y1 - y0];
}

/** a placed building's Width or Depth set (Properties): its reshaped outline stretched to it along that axis */
export function placedSize(e: EntityBase, axis: 'w' | 'd', v: number): Record<string, unknown> {
  const sh = e.data.shape as Shape | null | undefined, was = Number(e.data[axis]);
  if (!Array.isArray(sh) || !sh.length || !(was > 0)) return { [axis]: v };
  const f = v / was, odd = axis === 'd' ? 1 : 0;
  return { [axis]: v, shape: sh.map((r) => r.map((x, k) => ((k & 1) === odd ? +(x * f).toFixed(2) : x))) };
}

/** the corners of the other buildings of its block, and of the placed ones near it, in this one's shape coordinates
 *  (what a dragged corner snaps to), and its own other rings' */
function snapTargets(e: EntityBase, s: Shape, ring: number): number[] {
  const f = frame(e), out: number[] = [];
  s.forEach((r, k) => { if (k !== ring) out.push(...r); });
  const [mx, my] = f.toWorld(0, 0);
  const all = useEditor.getState().entities;
  // (the placed buildings near it, as they now stand)
  for (const o of Object.values(all)) {
    if (o.id === e.id || !isPlacedShell(o) || !o.visible) continue;
    const w = worldOf(o);
    if (Math.abs(w.x - mx) > 80 || Math.abs(-w.z - my) > 80) continue;
    for (const [x, y] of worldShape(o)?.[0] ?? []) out.push(...f.toShape(x, y));
  }
  const key = isCity(e) ? String(e.data.block) : blockAt(mx, my), me = isCity(e) ? Number(e.data.i) : -1;
  const d = key ? loadedBuildings(key) : null;
  if (!d) return out;
  for (let i = 0; i < d.n; i++) {
    if (i === me || Math.abs(d.cx[i] - mx) > 80 || Math.abs(d.cy[i] - my) > 80) continue;
    // (another building as it now stands, if it is an entity: moved or reshaped)
    const other = all[`bld:${key}:${d.ids[i]}`];
    const ws = other && isCity(other) ? worldShape(other)?.[0] : null;
    if (ws) for (const [x, y] of ws) out.push(...f.toShape(x, y));
    else for (let k = d.ringAt[i]; k < d.ringAt[i + 1]; k += 2) out.push(...f.toShape(d.ring[k], d.ring[k + 1]));
  }
  return out;
}

/** the edited ring as the outline tools draw it (world), and how a reshaped one is written */
function ringPts(e: EntityBase): Pt[] | null {
  if (!shapeable(e) || lockedNow(e) || !e.visible) return null;
  const s = shapeOf(e);
  if (!s) return null;
  const f = frame(e), r = s[ringOf(e, s)], out: Pt[] = [];
  for (let k = 0; k < r.length; k += 2) out.push(f.toWorld(r[k], r[k + 1]));
  return out;
}

function setRing(e: EntityBase, q: Pt[]): void {
  const s = shapeOf(e);
  if (!s) return;
  const k = ringOf(e, s), f = frame(e), was = s[k];
  const r: number[] = [];
  for (const [x, y] of q) r.push(...f.toShape(x, y));
  // one corner dragged (the same corners, one of them moved): snapped
  if (state.snap && !alt && r.length === was.length) {
    const moved: number[] = [];
    for (let i = 0; i < r.length; i += 2) if (Math.abs(r[i] - was[i]) > 1e-3 || Math.abs(r[i + 1] - was[i + 1]) > 1e-3) moved.push(i / 2);
    if (moved.length === 1) {
      const c = moved[0], n = r.length / 2;
      const ang = mainAxis(s[0], k === 0 ? new Set([c, (c + n - 1) % n]) : undefined);
      const [x, y] = snapCorner(r, c, r[2 * c], r[2 * c + 1], snapTargets(e, s, k), 0.35, ang);
      lined(Math.hypot(x - r[2 * c], y - r[2 * c + 1]) > 1e-3 ? 'on' : null);
      r[2 * c] = x; r[2 * c + 1] = y;
    }
  }
  const next = s.map((x, i) => (i === k ? r : x));
  writeShape(e, next, false);
}

addOutlineOwner({
  pts: (e) => ringPts(e),
  set: (e, q) => setRing(e, q),
  closed: () => true,
  label: () => 'Reshape building',
  round: false,
});

/** the building module's press and double-click (src/editor/modules/buildings.tsx): its corners' */
function selectedShapeable(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && shapeable(e) && !lockedNow(e) ? e : null;
}
export function shapePress(probe: MenuProbe): PressDrag | null {
  const e = selectedShapeable(), q = e ? ringPts(e) : null;
  if (!e || !q) return null;
  return handlePress(probe, q, (next) => { const cur = useEditor.getState().entities[e.id]; if (cur) setRing(cur, next); }, 'Reshape building');
}
export function shapeDouble(probe: MenuProbe): boolean {
  const e = selectedShapeable(), q = e ? ringPts(e) : null;
  if (!e || !q) return false;
  return handleDouble(probe, q, true, (next) => { const cur = useEditor.getState().entities[e.id]; if (cur) setRing(cur, next); }, 'Reshape building');
}

// ------------------------------------------------------------------ Properties: Shape
function step(e: EntityBase, label: string, make: (s: Shape) => Shape | null, refused: string): void {
  const s = shapeOf(e);
  if (!s) return;
  const next = make(s);
  if (!next) { useEditor.getState().setStatus(refused); return; }
  const st = useEditor.getState();
  st.pushHistory(label);
  if (!writeShape(e, next, true)) return;
  state.ring.set(e.id, Math.min(state.ring.get(e.id) ?? 0, next.length - 1));
  told(e);
}

/** the Shape section of a building's Properties, the city's or a placed one's (src/editor/panels/building.tsx) */
export function shapeSection(e: EntityBase): Items[number] | null {
  if (!shapeable(e)) return null;
  const s = shapeOf(e);
  if (!s) return section('Shape', [note('Reading the block\'s outlines…')]);
  const b = boxOf(s[0]), k = ringOf(e, s), sx = e.scale[0] || 1, sz = e.scale[2] || 1;
  const floor = (area(s[0]) + s.slice(1).reduce((a, r) => a + area(r), 0)) * sx * sz;
  const rings = s.map((r, i) => ({ value: String(i), label: i === 0 ? `Outer (${r.length / 2} corners)` : `Courtyard ${i} (${r.length / 2} corners)` }));
  return section(`Shape${reshaped(e) ? ' •' : ''}`, [
    row('Outline', `${s[0].length / 2} corners · ${floor.toFixed(0)} m² · ${(b.w * sx).toFixed(1)} × ${(b.d * sz).toFixed(1)} m`),
    s.length > 1 && select('Corners of', String(k), rings, (v) => { state.ring.set(e.id, Number(v)); told(e); }),
    buttons(...PRESETS.map((p) => button(p.label, () => step(e, `Shape: ${p.label}`, (x) => preset(p.id as Preset, boxOf(x[0])),
      `${p.label} does not fit in a ${b.w.toFixed(1)} × ${b.d.toFixed(1)} m box`)))),
    buttons(
      button('Square the corners', () => step(e, 'Square the corners', (x) => {
        const r = squared(x[k], mainAxis(x[0]));
        return r ? x.map((y, i) => (i === k ? r : y)) : null;
      }, 'Nothing to square: its edges all run one way')),
      button('Turn 90°', () => step(e, 'Turn shape', (x) => turned(x, 1), 'It cannot turn there')),
      button('Turn 180°', () => step(e, 'Turn shape', (x) => turned(x, 2), 'It cannot turn there')),
      button('Mirror', () => step(e, 'Mirror shape', mirrored, 'It cannot be mirrored')),
    ),
    buttons(
      button('Add a courtyard', () => step(e, 'Add courtyard', withCourtyard, 'No room for a courtyard (2 m across inside 3 m walls)')),
      s.length > 1 && k > 0 && button('Fill this courtyard', () => step(e, 'Fill courtyard', (x) => x.filter((_, i) => i !== k), '')),
      reshaped(e) && button(isPlacedShell(e) ? 'Back to its rectangle' : 'The data\'s outline', () => {
        const st = useEditor.getState();
        st.pushHistory(isPlacedShell(e) ? 'Outline back to a rectangle' : 'Outline as the data has it');
        st.updateEntity(e.id, { data: { ...e.data, shape: null } });
        state.ring.delete(e.id);
        told(e);
      }),
    ),
    check('Snap corners (Alt: off while held)', state.snap, (v) => { state.snap = v; told(e); }),
    isPlacedShell(e) && reshaped(e) && note('Width and Depth stretch this outline along its own axes.'),
    note('Drag a corner to move it (Ctrl or ⌘ picks more, or boxes them; Shift picks the corners along the outline from the one picked before); Delete takes the picked corners out; a double-click on an edge puts a corner in, on a corner takes it out. A preset is laid in the outline\'s own box; Turn and Mirror put its opening on another side. Its roof, walls, storeys and colours stay as they are.', { tone: 'tip' }),
  ].filter(Boolean) as Items);
}

/** whether a point (local metres) is on a reshaped building as its edit has it (inside its outer ring, or within `pad`
 *  m of it), the building's data centroid at (cx, cy): the hit test of src/editor/modules/buildings.tsx */
export function onShape(ed: { shape?: number[][]; dx?: number; dy?: number; turn?: number; sx?: number; sz?: number }, cx: number, cy: number,
  x: number, y: number, pad: number): boolean {
  const r = ed.shape?.[0];
  if (!r) return false;
  const c = Math.cos(ed.turn ?? 0), s = Math.sin(ed.turn ?? 0), dx = x - cx - (ed.dx ?? 0), dy = y - cy - (ed.dy ?? 0);
  const sx = ed.sx ?? 1, sz = ed.sz ?? 1;
  // (back into the shape's frame, and the pad with it, roughly)
  const lx = (dx * c + dy * s) / sx, ly = (-dx * s + dy * c) / sz, p = pad / Math.min(sx, sz);
  let inside = false, near = Infinity;
  for (let i = 0, n = r.length / 2, j = n - 1; i < n; j = i++) {
    const xi = r[2 * i], yi = r[2 * i + 1], xj = r[2 * j], yj = r[2 * j + 1];
    if ((yi > ly) !== (yj > ly) && lx < ((xj - xi) * (ly - yi)) / (yj - yi) + xi) inside = !inside;
    const ex = xj - xi, ey = yj - yi, l2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((lx - xi) * ex + (ly - yi) * ey) / l2));
    near = Math.min(near, Math.hypot(xi + ex * t - lx, yi + ey * t - ly));
  }
  return inside || near < p;
}

/** the shape as drawn round the picked building (src/editor/modules/buildings.tsx drawOutline): its rings about its
 *  middle, stretched as it is (its place and turn are the outline's group's) */
export function outlineRings(e: EntityBase): number[][] {
  const s = shapeOf(e), sx = e.scale[0] || 1, sz = e.scale[2] || 1;
  return (s ?? []).map((r) => r.map((v, k) => v * (k & 1 ? sz : sx)));
}
