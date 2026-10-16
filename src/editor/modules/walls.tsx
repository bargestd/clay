// Compound walls (Kobina, 15 Oct 2026: "select walls and edit them, and add walls to the walls"). The city's walls come
// from the pipeline's plots stage, a few hundred lines a block, built by the generation workers on High and Ultra
// (src/gen/walls.ts) as the buildings are. In an isolated block a click on a wall picks it (a row under the block's
// Walls, which also lists them all), and Properties sets its height, material and colour; the eye or Delete hides it.
// The Draw Wall tool lays new walls: click along the ground (a point snaps to a wall's corner within 1.5 m), Enter or a
// double-click ends it, Esc drops it; they are rows under "Drawn walls", built by the same code as the city's. Any wall
// selected (Kobina, 16 Oct 2026: "see the wall path and edit the nodes") shows its line and a handle on each corner: a
// handle is dragged along the ground, a double-click on one takes it out, on the wall adds one there; the gizmo moves
// and turns the whole wall. Saved in world.json `blocks["ci,cj"].walls` (`edits` by the wall's index in the block, with
// `pts` when a city wall's line changed; `added`: a drawn wall is kept in the block of its first point).
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Color, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { addOutlineOwner, handleAt, handleDouble, handlePress, type Pt } from '../draw';
import { host } from '../host';
import { pickPoint } from '../pick';
import { regenBlock } from '../regen';
import { blockWalls, loadedWalls } from '../blockData';
import { addBlockGroup, blockGroupList } from '../extensions';
import { useTools } from '../tools';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { WALL_MATS, type WallEdit, type WallLine } from '../../data/worldEdits';

const DRAWN = 'g:walls';
const MAT_OPTIONS = WALL_MATS.map((m, i) => ({ value: String(i), label: m }));
const isWall = (e: EntityBase) => e.kind === 'wall';
const isDrawn = (e: EntityBase) => isWall(e) && e.data.drawn === true;

const blockOfPoint = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};

/** every block a line passes through (they are built again when it changes) */
function blocksOf(pts: readonly (readonly [number, number])[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 100));
    for (let k = 0; k <= n; k++) { const key = blockOfPoint(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n); if (key) out.add(key); }
  }
  return out;
}

const distToLine = (x: number, y: number, pts: ArrayLike<number>, from: number, to: number): number => {
  let d = Infinity;
  for (let i = from; i + 3 < to; i += 2) {
    const ax = pts[i], ay = pts[i + 1], ex = pts[i + 2] - ax, ey = pts[i + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
};

// ------------------------------------------------------------------ the city's walls
const cityId = (key: string, i: number) => `wall:${key}:${i}`;

/** a city wall's line as the data has it */
function dataPts(key: string, i: number): Pt[] {
  const d = loadedWalls(key), out: Pt[] = [];
  if (!d || i >= d.n) return out;
  for (let k = d.at[i]; k < d.at[i + 1]; k += 2) out.push([d.pts[k], d.pts[k + 1]]);
  return out;
}

function cityWall(key: string, i: number): EntityBase | null {
  const d = loadedWalls(key);
  if (!d || i >= d.n) return null;
  const ed = host().worldEdits.data.blocks[key]?.walls?.edits?.[i] ?? {};
  const q = ed.pts ?? dataPts(key, i);
  let cx = 0, cy = 0;
  for (const [x, y] of q) { cx += x; cy += y; }
  cx /= q.length; cy /= q.length;
  return entity({
    id: cityId(key, i), name: `${WALL_MATS[ed.mat ?? d.mat[i]] ?? 'Wall'} ${i}`, kind: 'wall', parentId: `block:${key}:walls`,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !ed.hidden,
    data: { block: key, i, mat: ed.mat ?? d.mat[i], h: ed.h ?? d.h[i], colour: ed.colour ?? '', src: d.src[i], baseMat: d.mat[i], baseH: d.h[i],
      local: q.map(([x, y]) => [x - cx, y - cy]) },
  });
}

/** a city wall's entity into its edit (only what differs from the data) */
function writeCity(e: EntityBase): void {
  const key = String(e.data.block), i = Number(e.data.i), d = e.data;
  const want: WallEdit = {};
  if (!shown(e)) want.hidden = true;
  if (Number(d.h) !== Number(d.baseH)) want.h = +Number(d.h).toFixed(2);
  if (Number(d.mat) !== Number(d.baseMat)) want.mat = Number(d.mat);
  if (d.colour) want.colour = String(d.colour);
  // (its line, when it was moved, turned or reshaped)
  const now = wallPts(e), base = dataPts(key, i);
  if (base.length && (now.length !== base.length || now.some(([x, y], k) => Math.abs(x - base[k][0]) > 0.02 || Math.abs(y - base[k][1]) > 0.02))) want.pts = now;
  const blocks = host().worldEdits.data.blocks;
  const cur = blocks[key]?.walls?.edits?.[i];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(want)) return;
  const b = (blocks[key] ??= {}), w = (b.walls ??= {}), all = (w.edits ??= {});
  if (Object.keys(want).length) all[i] = want; else delete all[i];
  if (!Object.keys(all).length) delete w.edits;
  if (!Object.keys(w).length) delete b.walls;
  if (!Object.keys(b).length) delete blocks[key];
  regenBlock(key, ['walls']);
}

/** a block's Walls row opened: a row for each of its walls */
async function expandWalls(key: string): Promise<void> {
  const d = await blockWalls(key);
  const s = useEditor.getState();
  if (!d) { s.setStatus(`No compound walls in block ${key} (they are on High and Ultra, where the data has them)`); return; }
  const add: Record<string, EntityBase> = {};
  for (let i = 0; i < d.n; i++) if (!s.entities[cityId(key, i)]) { const e = cityWall(key, i); if (e) add[e.id] = e; }
  useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
}

// ------------------------------------------------------------------ a wall's line
/** a wall's line now (drawn or the city's): its points about its middle, turned and moved with its row */
function wallPts(e: EntityBase): Pt[] {
  if (!Array.isArray(e.data.local)) return isDrawn(e) ? [] : dataPts(String(e.data.block), Number(e.data.i));
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return (e.data.local as Pt[]).map(([u, v]) => [+(w.x + u * c - v * s).toFixed(2), +(-w.z + u * s + v * c).toFixed(2)]);
}

/** points on the ground (local metres) as a wall's own, about its row's place and turn */
function localOf(e: EntityBase, q: readonly Pt[]): Pt[] {
  const w = worldOf(e), c = Math.cos(w.rotationY), s = Math.sin(w.rotationY);
  return q.map(([x, y]) => { const dx = x - w.x, dy = y + w.z; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

/** the wall selected alone, if it may be reshaped */
function selectedWall(): EntityBase | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && s.selectedIds.length === 1 && e && isWall(e) && !lockedNow(e) ? e : null;
}

/** a wall's line set from its handles (the history step is the caller's) */
const setPts = (id: string) => (q: Pt[]): void => {
  const cur = useEditor.getState().entities[id];
  if (cur) useEditor.getState().updateEntity(id, { data: { ...cur.data, local: localOf(cur, q) } });
};
// the selected wall's line and corners are the editor's outline (src/editor/draw.ts): its path in yellow, a blue node
// on each corner (green when picked), picked with Ctrl or Cmd or a box, the picked ones dragged together or deleted
addOutlineOwner({
  pts: (e) => (isWall(e) && !lockedNow(e) ? wallPts(e) : null),
  set: (e, q) => setPts(e.id)(q),
  closed: () => false,
  label: () => 'Reshape wall',
});

// ------------------------------------------------------------------ drawn walls
function drawnRec(e: EntityBase): WallLine {
  const r: WallLine = { id: e.id.startsWith('dwall:') ? e.id.slice(6) : e.id, pts: wallPts(e), h: Number(e.data.h), mat: Number(e.data.mat) };
  if (e.data.colour) r.colour = String(e.data.colour);
  if (!shown(e)) r.hidden = true;
  if (e.name !== 'Wall') r.name = e.name;
  return r;
}

function drawnEntity(r: WallLine): EntityBase {
  let cx = 0, cy = 0;
  for (const [x, y] of r.pts) { cx += x; cy += y; }
  cx /= r.pts.length; cy /= r.pts.length;
  return entity({
    id: `dwall:${r.id}`, name: r.name ?? 'Wall', kind: 'wall', parentId: DRAWN,
    position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden,
    data: { drawn: true, local: r.pts.map(([x, y]) => [+(x - cx).toFixed(2), +(y - cy).toFixed(2)]), h: r.h, mat: r.mat, colour: r.colour ?? '' },
  });
}

/** where each drawn wall is kept (its id -> block) and the blocks it passes through */
const keptIn = new Map<string, { key: string; blocks: Set<string> }>();

function writeDrawn(rec: WallLine | null, id: string): void {
  const blocks = host().worldEdits.data.blocks, was = keptIn.get(id);
  if (was) {
    const w = blocks[was.key]?.walls;
    if (w?.added) { w.added = w.added.filter((a) => a.id !== id); if (!w.added.length) delete w.added; }
    if (w && !Object.keys(w).length) delete blocks[was.key]!.walls;
    if (blocks[was.key] && !Object.keys(blocks[was.key]).length) delete blocks[was.key];
  }
  const touched = new Set(was?.blocks ?? []);
  const key = rec ? blockOfPoint(rec.pts[0][0], rec.pts[0][1]) : null;
  if (rec && key) {
    const b = (blocks[key] ??= {}), w = (b.walls ??= {});
    (w.added ??= []).push(rec);
    const through = blocksOf(rec.pts);
    for (const k of through) touched.add(k);
    touched.add(key);
    keptIn.set(id, { key, blocks: through });
  } else keptIn.delete(id);
  // (the block that keeps it builds all of it; the others it crosses are built again for what was there before)
  for (const k of touched) regenBlock(k, ['walls']);
}

// ------------------------------------------------------------------ the draw tool
const draft = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x66ddff, depthTest: false }));
draft.frustumCulled = false;
draft.renderOrder = 999;
let pts: [number, number][] = [];

function drawDraft(): void {
  if (!draft.parent) host().scene.add(draft);
  const h = host(), p = new Float32Array(pts.length * 3);
  pts.forEach(([x, y], i) => p.set([x, h.terrain.heightAt(x, y) + 1.2, -y], i * 3));
  draft.geometry.dispose();
  draft.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3));
  draft.visible = pts.length > 1;
}

/** a point near a wall's corner snaps to it (within 1.5 m): the city's walls of the isolated blocks, and drawn ones */
function snap(x: number, y: number): [number, number] {
  let best: [number, number] = [x, y], bd = 1.5;
  const s = useEditor.getState();
  for (const key of s.isolated) {
    const d = loadedWalls(key);
    if (!d) continue;
    for (let k = 0; k < d.pts.length; k += 2) { const dd = Math.hypot(d.pts[k] - x, d.pts[k + 1] - y); if (dd < bd) { bd = dd; best = [d.pts[k], d.pts[k + 1]]; } }
  }
  for (const e of Object.values(s.entities)) if (isDrawn(e)) for (const [px, py] of wallPts(e)) { const dd = Math.hypot(px - x, py - y); if (dd < bd) { bd = dd; best = [px, py]; } }
  return [+best[0].toFixed(2), +best[1].toFixed(2)];
}

export function wallClick(x: number, y: number): void {
  pts.push(snap(x, y));
  drawDraft();
  useEditor.getState().setStatus(`${pts.length} point${pts.length > 1 ? 's' : ''}: Enter or a double-click ends the wall, Esc drops it`);
}
export function undoWallPoint(): void { pts.pop(); drawDraft(); }
export function cancelWall(): void { pts = []; drawDraft(); }
export function finishWall(): void {
  const s = useEditor.getState();
  if (pts.length < 2) { s.setStatus('A wall needs two points at least.'); return; }
  const t = useTools.getState();
  const e = drawnEntity({ id: nextId('wall'), pts, h: t.wallHeight, mat: t.wallMat });
  pts = [];
  drawDraft();
  s.addEntity(e, true, 'Draw wall');
}

// ------------------------------------------------------------------ picking and the outline
const P = new THREE.Vector3();
function wallHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  const x = p.x, y = -p.z, h = host();
  let best: { id: string; key?: string; i?: number; d: number } | null = null;
  for (const e of Object.values(s.entities)) {
    if (!isDrawn(e) || !shown(e)) continue;
    const q = wallPts(e).flat(), d = distToLine(x, y, q, 0, q.length);
    const g = h.terrain.heightAt(x, y);
    if (d < 0.6 && p.y > g - 0.5 && p.y < g + Number(e.data.h) + 0.6 && (!best || d < best.d)) best = { id: e.id, d };
  }
  // the city's: in the isolated blocks
  for (const key of s.isolated) {
    const d = loadedWalls(key);
    if (!d) { void blockWalls(key); continue; }
    const eds = h.worldEdits.data.blocks[key]?.walls?.edits;
    for (let i = 0; i < d.n; i++) {
      if (eds?.[i]?.hidden) continue;
      // (a wall moved in the editor is where its edit says)
      const moved = eds?.[i]?.pts;
      const dd = moved ? distToLine(x, y, moved.flat(), 0, moved.length * 2) : distToLine(x, y, d.pts, d.at[i], d.at[i + 1]);
      if (dd > 0.6) continue;
      const g = h.terrain.heightAt(x, y), top = eds?.[i]?.h ?? d.h[i];
      if (p.y < g - 0.5 || p.y > g + top + 0.6) continue;
      if (!best || dd < best.d) best = { id: cityId(key, i), key, i, d: dd };
    }
  }
  if (!best) return null;
  return { entityId: best.id, kind: 'wall', subject: best.key ? { key: best.key, i: best.i } : null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(P.copy(p)) };
}

function lineOf(e: EntityBase): number[] {
  return wallPts(e).flat();
}

// ------------------------------------------------------------------ Properties
function WallProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data, line = lineOf(e);
  let len = 0;
  for (let k = 0; k + 3 < line.length; k += 2) len += Math.hypot(line[k + 2] - line[k], line[k + 3] - line[k + 1]);
  const moved = !isDrawn(e) && !!host().worldEdits.data.blocks[String(d.block)]?.walls?.edits?.[Number(d.i)]?.pts;
  return (
    <>
      <Section title={isDrawn(e) ? 'Drawn wall' : 'Compound wall'}>
        <Row label="Line">{len.toFixed(1)} m · {line.length / 2} points{isDrawn(e) ? '' : d.src === 1 ? ' · mapped in OpenStreetMap' : ' · laid out by the plots stage'}</Row>
        <HistorySlider label="Height (m)" history="Wall height" value={Number(d.h)} min={0.5} max={6} step={0.05} onChange={(v) => setData(e.id, 'h', v)} />
        <Select label="Material" value={String(d.mat)} options={MAT_OPTIONS} onChange={(v) => setDataStep(e.id, 'mat', Number(v), 'Wall material')} />
        <Color label="Colour" value={String(d.colour || '#d8cfc0')} onChange={(v) => setDataStep(e.id, 'colour', v, 'Wall colour')} />
        {d.colour ? <Btn onClick={() => setDataStep(e.id, 'colour', '', 'Wall colour')}>Colour as its house's</Btn> : null}
        {moved ? <Btn onClick={() => {
          const s = useEditor.getState(), cur = s.entities[e.id];
          if (!cur) return;
          // (its row back on the line's middle, not turned: the line as the data has it)
          const q = dataPts(String(d.block), Number(d.i));
          let cx = 0, cy = 0;
          for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
          s.pushHistory('Wall line');
          s.updateEntity(e.id, { position: [cx, host().terrain.heightAt(cx, cy), -cy], rotation: [0, 0, 0], data: { ...cur.data, local: q.map(([x, y]) => [x - cx, y - cy]) } });
        }}>Back to where it was</Btn> : null}
      </Section>
      <Note>{`Drag a node to move a corner (Ctrl or ⌘ picks more, or draws a box round them: they move together, Delete takes them out); a double-click on the wall adds a corner, on a node takes it out. Move (M) and Turn (R) move the whole wall; it stands on the ground point by point. ${isDrawn(e)
        ? 'Built like the city\'s walls (High and Ultra show walls).'
        : 'The eye or Delete hides it (undo brings it back). Walls show on High and Ultra, near the ground.'}`}</Note>
    </>
  );
}

export function wallsModule(): AccraModule {
  return {
    id: 'walls',
    title: 'Walls',
    kind: 'wall',
    seed() {
      if (!blockGroupList().some((g) => g.key === 'walls')) addBlockGroup({ key: 'walls', title: 'Walls', expand: (block) => void expandWalls(block) });
      keptIn.clear();
      const out: EntityBase[] = [entity({ id: DRAWN, name: 'Drawn walls', kind: 'group', data: { undeletable: true } })];
      for (const [key, b] of Object.entries(host().worldEdits.data.blocks)) for (const r of b.walls?.added ?? []) {
        // (a settlement's walls are its row's: src/editor/modules/settlements.tsx)
        if (r.settlement) continue;
        keptIn.set(r.id, { key, blocks: blocksOf(r.pts) });
        out.push(drawnEntity(r));
      }
      return out;
    },
    apply(e) {
      if (!isWall(e)) return;
      if (!isDrawn(e)) { writeCity(e); return; }
      const rec = drawnRec(e), id = rec.id, was = keptIn.get(id);
      const cur = was ? host().worldEdits.data.blocks[was.key]?.walls?.added?.find((a) => a.id === id) : undefined;
      if (cur && JSON.stringify(cur) === JSON.stringify(rec)) return;
      writeDrawn(rec, id);
    },
    removed(e) {
      if (!isWall(e) || teardown.on) return;
      // (the city's: hidden, as a building is; a drawn one: gone)
      if (isDrawn(e)) writeDrawn(null, e.id.slice(6)); else writeCity({ ...e, visible: false });
    },
    gizmo: (e) => (isWall(e) && !lockedNow(e) ? { translate: true, rotate: true, planar: true } : null),
    // a press on a corner's handle drags it (the selected wall's; not while a wall is being drawn)
    pressAt(probe) {
      const e = useEditor.getState().activeTool === 'wall.draw' ? null : selectedWall();
      return e ? handlePress(probe, wallPts(e), setPts(e.id), 'Reshape wall') : null;
    },
    bounds(e, out) {
      if (!isWall(e)) return false;
      const q = lineOf(e), h = host();
      if (q.length < 4) return false;
      out.makeEmpty();
      for (let k = 0; k < q.length; k += 2) {
        const g = h.terrain.heightAt(q[k], q[k + 1]);
        out.expandByPoint(new THREE.Vector3(q[k], g, -q[k + 1])).expandByPoint(new THREE.Vector3(q[k], g + Number(e.data.h), -q[k + 1]));
      }
      out.expandByScalar(0.3);
      return true;
    },
    materialise(hit) {
      const sub = hit.subject as { key: string; i: number } | null;
      if (!sub) return;
      const e = cityWall(sub.key, sub.i);
      if (e) useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: e } }));
    },
    doubleClickAt(probe) {
      if (useEditor.getState().activeTool === 'wall.draw') {
        if (pts.length < 2) return false;
        finishWall();
        return true;
      }
      const e = selectedWall();
      if (!e) return false;
      const q = wallPts(e);
      // on the wall itself (not a corner): a corner where the pointer lands on it, on the line under the hit
      const p = handleAt(probe.ray, q) < 0 ? pickPoint(probe.pointer.x, probe.pointer.y) : null;
      if (p) {
        const x = p.x, y = -p.z;
        let best = -1, bd = 0.8;
        for (let k = 0; k + 1 < q.length; k++) { const d = distToLine(x, y, [q[k][0], q[k][1], q[k + 1][0], q[k + 1][1]], 0, 4); if (d < bd) { bd = d; best = k; } }
        if (best >= 0) {
          const a = q[best], b = q[best + 1], ex = b[0] - a[0], ey = b[1] - a[1];
          const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1e-9)));
          useEditor.getState().pushHistory('Reshape wall');
          setPts(e.id)([...q.slice(0, best + 1), [+(a[0] + ex * t).toFixed(2), +(a[1] + ey * t).toFixed(2)] as Pt, ...q.slice(best + 1)]);
          return true;
        }
      }
      return handleDouble(probe, q, false, setPts(e.id), 'Reshape wall');
    },
    ownOutline: (e) => isWall(e),
    editing(on) { if (!on) cancelWall(); },
    duplicable: (e) => isDrawn(e),
    canReparent: (e, parent) => !isDrawn(e) ? parent?.id === `block:${e.data.block}:walls` : true,
    contextMenu: { hitTest: wallHit, provider: () => null },
    PropertiesComponent: WallProps,
  };
}

// the draft goes when the tool does
let lastTool = '';
useEditor.subscribe((s) => {
  if (s.activeTool !== lastTool) { if (lastTool === 'wall.draw') cancelWall(); lastTool = s.activeTool; }
});
