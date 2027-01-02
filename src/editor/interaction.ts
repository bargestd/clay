// What the mouse does in the game's view while the editor is open. The game's own camera keeps every drag (orbit,
// right-drag pan, wheel zoom, double-click fly-to, the W A S D keys), as the old toolbox did; a click (under 5 px and
// 600 ms) is the armed tool's:
//   select / move / turn / stretch  the thing under the pointer (each module says what of its own is there, through
//                                   Clay's hit-test registry), Ctrl or Cmd adds it or takes it out (never Shift: Kobina,
//                                   6 Nov 2026, CLAUDE.md "Editor input"); the gizmo appears for move, turn, stretch
//   blocks                          a block of the grid (Ctrl or Cmd adds or removes; Shift picks the range from the
//                                   block clicked before; Ctrl or Cmd dragged picks a rectangle)
//   place tools                     a new plant or footbridge where you click
//   area, road surface              a corner of the area being drawn, a street
//   brushes (Paint Plants)          a drag paints, Shift-drag erases; a ring on the ground shows the brush
// The camera tools (orbit, pan, fly, zoom) give the plain left drag to the camera instead, and a click does nothing.
// A right-click (not a drag) opens Clay's context menu for whatever is under it. Nothing here runs per frame except
// keeping the selection box on a structure that is still being rebuilt.
import * as THREE from 'three';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { rowHit } from './prefab/piecers';
import { menuContributions, type MenuHit, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { decomposeFrames, parentWorldFrame } from '@sculptor/state/sceneGraph';
import { openContextMenu, closeContextMenu } from '@sculptor/ui/ContextMenu';
import { PLACE_TOOLS, placeAtPoint } from '@sculptor/modules/placement';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { clickZoomFactor } from '@sculptor/viewport/zoomGesture';
import { strokeToolFor, type StrokeTool } from './extensions';
import { refuse } from './refuse';
import { accraModules, gizmoFor, lockedNow, moduleFor, moduleOf, worldOf, type PressDrag } from './accra';
import { host } from './host';
import { surfaceUnder } from './modules/surfaces';
import { onFrame } from './frame';
import { viewRect } from '../ui/viewport';
import { blockAt, blocksInRect, clickBlock } from './modules/blocks';
import { blockCalled, blockLabel, blockSaid, heldBy, isLocked } from './blockMeta';
import { blockSource } from './blockSource';
import { inSight } from './inSight';
import { surfaceClick } from './modules/roads';
import { NODE, OUTLINE_MENU, drawCancel, drawClick, drawCount, drawFinish, drawToolFor, drawUndo, groundSegments, makeHandles, outlineOf, outlineUnder, pathLength, setHandles } from './draw';
import { EDITOR_LINE, FatLine } from './fatLine';
import { gizmoMode, makeGizmo, makeTurnRing } from './gizmo';

// (times are the mouse's own, the events' timeStamp: by the clock at the moment the page got round to them, a click that
// met a slow frame was longer than CLICK_MS and was lost)
const CLICK_PX = 5, CLICK_MS = 600;
/** a double-click's two clicks and the dblclick come within this (ms; the system's double-click time is shorter) */
const DOUBLE_MS = 1000;

/**
 * What a click picks: what is under the pointer, found as the context menu finds it (every module's hit test, the most
 * specific answer, then the nearest), but not the outline of what is picked already. A press on one of its nodes is the
 * node's (src/editor/draw.ts handlePress) and never reaches here; its line runs along what lies beside it (a kerb's along
 * its pavement, a pavement's over its kerb), and a click there picks what is there (Kobina, 5 Nov 2026: "you have to go
 * and select one that is far away first": the picked row's line took every click within 8 m of it).
 */
/** the ground (m east, north) a thing placed in the world stands on; null: something else (a road, a setting) */
function standsAt(h: MenuHit | MenuHitCandidate | null): [number, number] | null {
  const e = h ? useEditor.getState().entities[h.entityId] : undefined;
  if (!e || !['asset', 'light', 'car', 'person', 'prefab'].includes(e.kind)) return null;
  const w = worldOf(e);
  return [w.x, -w.z];
}

function pickHit(probe: MenuProbe): MenuHit | null {
  let best: MenuHit | null = null;
  for (const c of menuContributions()) {
    if (c.id === OUTLINE_MENU || !c.hitTest) continue;
    let h = c.hitTest(probe);
    if (!h) continue;
    // (a piece of a prefab's copy that is not open: the copy)
    if (h.entityId.includes('~')) h = { ...h, entityId: rowHit(h.entityId, h.entityId.replace(/^[a-z]+:/, '')) };
    // (not drawn while other blocks are isolated)
    const on = standsAt(h);
    if (on && !inSight(...on)) continue;
    if (!best || h.specificity > best.specificity || (h.specificity === best.specificity && (h.distance ?? Infinity) < (best.distance ?? Infinity))) best = { ...h, source: c.id };
  }
  return best;
}

/** the tools a click picks with */
const PICKS: ReadonlySet<string> = new Set(['select', 'move', 'rotate', 'scale', 'road.edit']);

export class Interaction {
  private readonly tc: TransformControls;
  private readonly helper: THREE.Object3D;
  /** the turn ring the Move gizmo carries for what floats (Gizmo.turn): turning about the vertical only, round the
   *  arrows */
  private readonly turnTc: TransformControls;
  private readonly turnHelper: THREE.Object3D;
  /** what the gizmo moves: a stand-in at the selected entity's world placement */
  private readonly proxy = new THREE.Object3D();
  /** the selection's box: thick and bright over anything (src/editor/fatLine.ts) */
  private readonly box = new FatLine(12, EDITOR_LINE.select, 2.5, 'editor_selection_box');
  /** several rows selected (Kobina, 6 Nov 2026: "none of them have their paths showing"): each one's path (a kerb's,
   *  a wall's, a drain's, a pavement's outline) as the one selected alone shows it, or its box when it has none */
  private readonly many = new FatLine(32768, EDITOR_LINE.select, 2, 'editor_selection_many');
  /** and of those, each one whose path is one node (a power line of one pole, as most of the city's are picked: Kobina,
   *  7 Nov 2026, "the ones with only single poles show nothing"), its node, as the one selected alone shows it */
  private readonly manyNodes = makeHandles('editor_selection_many_nodes');
  private readonly manyBox = new THREE.Box3();
  private readonly bbox = new THREE.Box3();
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private down: { x: number; y: number; t: number; button: number; shift: boolean; alt?: boolean; meta?: boolean; rect: boolean } | null = null;
  /** the selection as it was before the first of a run of clicks on one spot, when it came, and where */
  private before: { ids: readonly string[]; t: number; x: number; y: number } | null = null;
  private readonly rectEl: HTMLDivElement;
  private attached: string | null = null;
  private frames = 0;
  /** a brush stroke in progress, and the ring that shows the brush on the ground */
  private stroke: StrokeTool | null = null;
  /** a module's own drag in progress (a road's anchor, a road being painted) */
  private drag: PressDrag | null = null;
  private readonly ring = new FatLine(64, EDITOR_LINE.brush, 3, 'editor_brush_ring');
  private readonly ringPos = new Float32Array(64 * 3);
  private readonly unsub: (() => void)[] = [];

  constructor() {
    const h = host();
    // (the editor's gizmo and turn ring, made as the vehicles' viewer makes its own: src/editor/gizmo.ts)
    this.tc = makeGizmo(h.camera, h.canvas);
    this.helper = this.tc.getHelper();
    this.turnTc = makeTurnRing(h.camera, h.canvas);
    this.turnHelper = this.turnTc.getHelper();
    this.proxy.name = 'editor_gizmo_target';
    // (over the finished frame, sea and all: host().overlay)
    h.overlay.add(this.helper, this.turnHelper, this.proxy, this.box.group, this.many.group, this.manyNodes);

    // (one drag at a time: the arrows, made first, take a press both could have; the other waits until it is let go)
    for (const [tc, other, label] of [[this.tc, this.turnTc, ''], [this.turnTc, this.tc, 'Turn']] as const) {
      tc.addEventListener('dragging-changed', (e) => {
        const dragging = (e as unknown as { value: boolean }).value;
        h.nav.enabled = !dragging;
        if (other.object) other.enabled = !dragging;
        if (!dragging) this.commit(label || undefined);
      });
      tc.addEventListener('objectChange', () => {
        const e = this.selectedEntity();
        if (e) moduleOf(e)?.preview?.(e, this.proxy);
      });
    }

    h.overlay.add(this.ring.group);

    this.rectEl = document.createElement('div');
    this.rectEl.className = 'block-rect';
    this.rectEl.hidden = true;
    document.body.appendChild(this.rectEl);

    const c = h.canvas;
    const onDown = (e: PointerEvent) => this.onDown(e);
    const onMove = (e: PointerEvent) => this.onMove(e);
    const onUp = (e: PointerEvent) => this.onUp(e);
    const onDbl = (e: MouseEvent) => {
      if (!this.editing()) return;
      // an outline tool's double-click ends the outline (src/editor/draw.ts: a lake, a river, a wall, a power line, a
      // named area...), instead of flying there
      if (drawToolFor(useEditor.getState().activeTool)) { e.stopImmediatePropagation(); drawFinish(useEditor.getState().activeTool); return; }
      // a module's own double-click (a road's anchor or ribbon), instead of flying there
      const probe = this.probe(e.clientX, e.clientY);
      if (useEditor.getState().navMode) return;
      // (on the outline of what was picked before the double-click's first click, which picked what lies there, a kerb
      // along a pavement's edge: the double-click is that outline's, and it is picked again)
      const s = useEditor.getState(), b = this.before, was = b && b.ids.length === 1 ? s.entities[b.ids[0]] : undefined;
      if (b && was && s.selectedIds.join() !== b.ids.join() && e.timeStamp - b.t < DOUBLE_MS && Math.hypot(e.clientX - b.x, e.clientY - b.y) < CLICK_PX
        && !lockedNow(was) && outlineUnder(probe.ray, was)) s.select([...b.ids]);
      this.before = null;
      if (accraModules().some((m) => m.doubleClickAt?.(probe))) e.stopImmediatePropagation();
    };
    const onCtx = (e: MouseEvent) => this.onContext(e);
    const onKey = (e: KeyboardEvent) => this.onKey(e);
    // capture: before the camera's own listeners on the same canvas see the press
    c.addEventListener('pointerdown', onDown, { capture: true });
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    c.addEventListener('dblclick', onDbl, { capture: true });
    c.addEventListener('contextmenu', onCtx);
    // (before the editor's keys: Esc and Backspace while a line is drawn are the line's, not the selection's)
    addEventListener('keydown', onKey, true);
    this.unsub.push(() => {
      c.removeEventListener('pointerdown', onDown, { capture: true });
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      c.removeEventListener('dblclick', onDbl, { capture: true });
      c.removeEventListener('contextmenu', onCtx);
      removeEventListener('keydown', onKey, true);
    });

    // the gizmo and the box follow the selection, the tool and the selected entity's record
    // what a plain left drag does: the camera tool's, or the game's orbit (a click is then the editing tool's)
    this.unsub.push(useEditor.subscribe((s) => {
      h.nav.leftDrag = !s.editing ? 'orbit' : s.navMode ? (s.cameraMode === 'fly' ? 'look' : s.cameraMode) : s.activeTool === 'zoom' ? 'zoom' : 'orbit';
      // (an armed tool keeps its own cursor while the camera drags; the camera tools show the camera's)
      h.nav.cursors = !s.editing || s.navMode;
      // (the editor's keys: S scale and E smooth, so the camera flies back on X and up on Space)
      h.cam.editorKeys = s.editing;
      // (its gizmo, outlines and handles are drawn over the frame while editing: host().overlay)
      h.overlay.visible = s.editing;
      h.nav.zoomSpeed = s.zoomSpeed;
      if (!h.nav.cursors) h.canvas.style.cursor = '';
      if (!s.editing || !strokeToolFor(s.activeTool)) this.ring.visible = false;
    }));
    let last = { sel: '', tool: '', rec: null as EntityBase | null, editing: false };
    this.unsub.push(useEditor.subscribe((s) => {
      const sel = s.selectedIds[0] ?? '';
      const rec = sel ? s.entities[sel] ?? null : null;
      if (sel === last.sel && s.activeTool === last.tool && rec === last.rec && s.editing === last.editing) return;
      last = { sel, tool: s.activeTool, rec, editing: s.editing };
      this.refresh();
    }));
    // (several selected: redrawn when the selection, or one of the rows in it, changes)
    let lastMany: { ids: readonly string[]; recs: (EntityBase | undefined)[]; editing: boolean } = { ids: [], recs: [], editing: false };
    this.unsub.push(useEditor.subscribe((s) => {
      const many = s.editing && s.selectedIds.length > 1;
      if (!many && !this.many.visible && !this.manyNodes.visible) { lastMany = { ids: s.selectedIds, recs: [], editing: s.editing }; return; }
      if (s.selectedIds === lastMany.ids && s.editing === lastMany.editing && s.selectedIds.every((id, i) => s.entities[id] === lastMany.recs[i])) return;
      lastMany = { ids: s.selectedIds, recs: s.selectedIds.map((id) => s.entities[id]), editing: s.editing };
      this.fitMany();
    }));
    this.unsub.push(onFrame(() => {
      // a structure rebuilds after an edit: keep its box on it for a few seconds' worth of frames
      if (this.attached && ++this.frames % 15 === 0 && this.frames < 600) this.fitBox();
    }));
  }

  dispose(): void {
    for (const u of this.unsub) u();
    this.tc.detach();
    this.tc.dispose();
    this.turnTc.detach();
    this.turnTc.dispose();
    host().overlay.remove(this.helper, this.turnHelper, this.proxy, this.box.group, this.ring.group, this.many.group, this.manyNodes);
    this.manyNodes.geometry.dispose();
    (this.manyNodes.material as THREE.Material).dispose();
    this.box.dispose();
    this.many.dispose();
    this.ring.dispose();
    this.rectEl.remove();
  }

  private editing(): boolean { return useEditor.getState().editing; }

  private selectedEntity(): EntityBase | null {
    const s = useEditor.getState();
    return this.attached ? s.entities[this.attached] ?? null : null;
  }

  // ------------------------------------------------------------------ the gizmo and the box
  private refresh(): void {
    const s = useEditor.getState();
    const e = s.editing && s.selectedIds.length === 1 ? s.entities[s.selectedIds[0]] : undefined;
    this.attached = e?.id ?? null;
    this.frames = 0;
    if (!e) {
      this.tc.detach();
      this.tc.enabled = false;
      this.helper.visible = false;
      this.turnOff();
      this.box.visible = false;
      return;
    }
    this.fitBox();
    const g = gizmoFor(e);
    const mode = gizmoMode(s.activeTool);
    const allowed = mode && g && (mode === 'translate' ? g.translate : mode === 'rotate' ? g.rotate : g.scale);
    if (!mode || !allowed) {
      this.tc.detach();
      this.tc.enabled = false;
      this.helper.visible = false;
      this.turnOff();
      return;
    }
    // the stand-in takes the entity's world placement; the gizmo moves it, and the release writes it back
    const w = worldOf(e);
    this.proxy.position.set(w.x, w.y, w.z);
    this.proxy.rotation.set(0, w.rotationY, 0);
    this.proxy.scale.set(e.scale[0], e.scale[1], e.scale[2]);
    this.proxy.updateMatrixWorld(true);
    this.tc.setMode(mode);
    this.tc.showX = mode !== 'rotate';
    this.tc.showZ = mode !== 'rotate';
    this.tc.showY = mode === 'rotate' || mode === 'scale' || !g.planar;
    this.tc.attach(this.proxy);
    this.tc.enabled = true;
    this.helper.visible = true;
    // (what floats: the Move gizmo turns it too, by a ring round the arrows)
    if (mode === 'translate' && g.turn && g.rotate) {
      this.turnTc.attach(this.proxy);
      this.turnTc.enabled = true;
      this.turnHelper.visible = true;
    } else this.turnOff();
  }

  private turnOff(): void {
    this.turnTc.detach();
    this.turnTc.enabled = false;
    this.turnHelper.visible = false;
  }

  /** several rows selected: each one's path drawn along the ground (none over its gaps), or its box; one line of
   *  segments, a point every 6 m or more (32768 segments in all at most); a path of one node, its node. Runs when the
   *  selection changes, not a frame */
  private fitMany(): void {
    const s = useEditor.getState();
    if (!s.editing || s.selectedIds.length < 2) { this.many.visible = false; this.manyNodes.visible = false; return; }
    const paths: NonNullable<ReturnType<typeof outlineOf>>[] = [], boxes: THREE.Box3[] = [], nodes: number[] = [];
    const t = host().terrain;
    let total = 0;
    for (const id of s.selectedIds) {
      const e = s.entities[id];
      if (!e) continue;
      const o = outlineOf(e);
      if (o && o.q.length > 1) { paths.push(o); total += pathLength(o.q, o.closed !== false, o.gaps); continue; }
      // (one node: drawn as a node, at its owner's height over the ground as the path would be)
      if (o && o.q.length === 1) { const [x, y] = o.q[0]; nodes.push(x, t.heightAt(x, y) + NODE.lift + o.lift, -y); continue; }
      const m = moduleOf(e), b = this.manyBox;
      if (!m?.ownOutline?.(e) && m?.bounds?.(e, b) && !b.isEmpty()) boxes.push(b.clone());
    }
    const seg: number[] = [];
    const step = Math.max(6, total / (32768 - boxes.length * 12 - 64));
    for (const o of paths) groundSegments(o.q, o.closed !== false, o.gaps, step, seg, o.lift);
    for (const b of boxes) {
      const x = [b.min.x, b.max.x], y = [b.min.y, b.max.y], z = [b.min.z, b.max.z];
      for (const j of [0, 1]) for (const k of [0, 1]) seg.push(x[0], y[j], z[k], x[1], y[j], z[k]);
      for (const i of [0, 1]) for (const k of [0, 1]) seg.push(x[i], y[0], z[k], x[i], y[1], z[k]);
      for (const i of [0, 1]) for (const j of [0, 1]) seg.push(x[i], y[j], z[0], x[i], y[j], z[1]);
    }
    this.many.segments(seg, seg.length / 6);
    this.many.visible = seg.length > 0;
    setHandles(this.manyNodes, new Float32Array(nodes), new Float32Array(nodes.length / 3));
  }

  private fitBox(): void {
    const e = this.selectedEntity(), b = this.bbox;
    const m = e ? moduleOf(e) : undefined;
    const on = !!e && !m?.ownOutline?.(e) && !!m?.bounds?.(e, b) && !b.isEmpty();
    if (on) this.box.box(b);
    this.box.visible = on;
  }

  /** the gizmo let go: the stand-in's world placement becomes the entity's, as one undo step (`label`: its name in the
   *  history, else the gizmo's mode's) */
  private commit(label?: string): void {
    const s = useEditor.getState();
    const e = this.selectedEntity();
    if (!e) return;
    const p = this.proxy;
    const local = decomposeFrames(parentWorldFrame(e.parentId, s.entities), { x: p.position.x, y: p.position.y, z: p.position.z, rotationY: p.rotation.y });
    const position: [number, number, number] = [local.x, local.y, local.z];
    const rotation: [number, number, number] = [e.rotation[0], local.rotationY, e.rotation[2]];
    const scale: [number, number, number] = [p.scale.x, p.scale.y, p.scale.z];
    const same = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
    if (same(position, e.position) && same(rotation, e.rotation) && same(scale, e.scale)) return;
    const mode = this.tc.getMode();
    s.pushHistory(label ?? (mode === 'translate' ? 'Move' : mode === 'rotate' ? 'Turn' : 'Stretch'));
    s.updateEntity(e.id, { position, rotation, scale });
  }

  // ------------------------------------------------------------------ pointer
  private setRay(x: number, y: number): THREE.Ray {
    this.ndc.set(((x - viewRect.x) / viewRect.w) * 2 - 1, -((y - viewRect.y) / viewRect.h) * 2 + 1);
    this.ray.setFromCamera(this.ndc, host().camera);
    return this.ray.ray;
  }

  private onDown(e: PointerEvent): void {
    if (!this.editing()) return;
    closeContextMenu();
    const tool = useEditor.getState().activeTool;
    const h = host();
    // a press on the gizmo is the gizmo's drag, never the camera's
    if (e.button === 0 && ((this.tc.enabled && this.tc.axis) || (this.turnTc.enabled && this.turnTc.axis))) { h.nav.enabled = false; return; }
    // a module's own drag (a road's anchor, a road being painted)
    if (e.button === 0 && !useEditor.getState().navMode) {
      const probe = this.probe(e.clientX, e.clientY);
      for (const m of accraModules()) {
        const d = m.pressAt?.(probe, e);
        if (!d) continue;
        h.nav.enabled = false;
        this.drag = d;
        this.down = { x: e.clientX, y: e.clientY, t: e.timeStamp, button: e.button, shift: e.shiftKey, alt: e.altKey, meta: e.ctrlKey || e.metaKey, rect: false };
        return;
      }
    }
    // a brush: the drag paints (the camera keeps right-drag and the wheel)
    const brush = e.button === 0 && !useEditor.getState().navMode ? strokeToolFor(tool) : undefined;
    if (brush) {
      const p = this.brushPoint(e.clientX, e.clientY, brush.radius());
      if (p) {
        h.nav.enabled = false;
        this.stroke = brush;
        brush.begin(p, e.shiftKey);
      }
    }
    const rect = e.button === 0 && tool === 'blocks' && (e.ctrlKey || e.metaKey);
    if (rect) {
      h.nav.enabled = false;                     // a Ctrl or Cmd drag is the camera's elsewhere; here it picks blocks
      this.rectEl.hidden = true;
    }
    this.down = { x: e.clientX, y: e.clientY, t: e.timeStamp, button: e.button, shift: e.shiftKey, alt: e.altKey, meta: e.ctrlKey || e.metaKey, rect };
  }

  private onMove(e: PointerEvent): void {
    if (this.drag) { this.drag.move(this.setRay(e.clientX, e.clientY), e); return; }
    // the brush's ring follows the pointer over the ground (the ground found on the CPU: no read-back from the GPU)
    const s = useEditor.getState();
    const brush = s.editing && !s.navMode ? strokeToolFor(s.activeTool) : undefined;
    if (brush && e.target === host().canvas) {
      const p = this.brushPoint(e.clientX, e.clientY, brush.radius());
      if (p && this.stroke) this.stroke.move(p, e.shiftKey);
      this.ring.visible = !!p;
    }
    const d = this.down;
    if (!d?.rect) return;
    const x0 = Math.min(d.x, e.clientX), y0 = Math.min(d.y, e.clientY);
    Object.assign(this.rectEl.style, { left: `${x0}px`, top: `${y0}px`, width: `${Math.abs(e.clientX - d.x)}px`, height: `${Math.abs(e.clientY - d.y)}px` });
    this.rectEl.hidden = Math.hypot(e.clientX - d.x, e.clientY - d.y) < CLICK_PX;
  }

  private onUp(e: PointerEvent): void {
    const d = this.down;
    if (!d) return;
    this.down = null;
    const h = host();
    if (!this.tc.dragging && !this.turnTc.dragging) h.nav.enabled = true;
    if (this.drag) {
      const g = this.drag;
      this.drag = null;
      g.end();
      // (a Ctrl or Cmd press off a path's nodes that never drew its box: the click it was, picking or unpicking what is
      // under the pointer)
      if (g.clickThrough && this.editing() && Math.hypot(e.clientX - d.x, e.clientY - d.y) < CLICK_PX && e.timeStamp - d.t < CLICK_MS && e.target === h.canvas) {
        this.click(e.clientX, e.clientY, e.timeStamp, d.shift, d.alt === true, d.meta === true);
      }
      return;
    }
    if (this.stroke) { this.stroke.end(); this.stroke = null; return; }
    this.rectEl.hidden = true;
    if (!this.editing()) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    // a right-click (not a right-drag, which pans) opens the context menu as the button comes up: the browser's own
    // contextmenu event comes with the press on macOS, before anyone knows whether it is a drag
    if (d.button === 2) {
      if (moved < CLICK_PX && e.target === h.canvas) openContextMenu(this.probe(e.clientX, e.clientY));
      return;
    }
    if (d.button !== 0) return;
    if (d.rect && moved >= CLICK_PX) {
      const keys = blocksInRect(d.x, d.y, e.clientX, e.clientY);
      useEditor.getState().setBlocks(keys, true);
      return;
    }
    if (moved < CLICK_PX && e.timeStamp - d.t < CLICK_MS && e.target === h.canvas) this.click(e.clientX, e.clientY, e.timeStamp, d.shift, d.alt === true, d.meta === true);
  }

  private probe(x: number, y: number): MenuProbe {
    const s = useEditor.getState();
    return { pointer: { x, y }, ray: this.setRay(x, y).clone(), selection: s.selectedIds, tool: s.activeTool };
  }

  private click(x: number, y: number, t: number, shift: boolean, alt = false, meta = false): void {
    const s = useEditor.getState();
    const tool = s.activeTool;
    const h = host();
    // the zoom tool: a click steps in towards the point clicked, an Alt-click steps out (Clay's step)
    if (tool === 'zoom' && !s.navMode) {
      const p = h.pick(x, y) ?? groundPointUnder(this.setRay(x, y));
      if (p) h.nav.zoomAround(new THREE.Vector3(p.x, p.y, p.z), 1 / clickZoomFactor(alt, s.zoomSpeed));
      return;
    }
    // a camera tool owns the left button
    if (s.navMode || tool === 'zoom' || strokeToolFor(tool)) return;
    // what is outside the isolated blocks, or in a locked block, is locked: a click there picks nothing
    // (a tool that lays nodes on the ground takes the ground under the pointer's tip, the sea's surface over the sea, not
    // what stands there: the depth of a roof or a tree's crown put the node on the ground below it, metres from the
    // pointer; Kobina, 17 Oct 2026)
    const at = drawToolFor(tool) ? this.groundHit(this.setRay(x, y), 0, true) : h.pick(x, y);
    // (the block of the thing clicked, where a pick knows the ground alone: a project's. The ground behind a tall thing may be another's)
    const on = blockSource().opens || strokeToolFor(tool) || !PICKS.has(tool) ? null : standsAt(pickHit(this.probe(x, y))), atKey = on ? blockAt(...on) : at ? blockAt(at.x, -at.z) : null;
    if (tool !== 'blocks' && atKey && (s.isolated.length ? !s.isolated.includes(atKey) : isLocked(atKey))) {
      refuse(s.isolated.length ? 'Outside the isolated blocks: locked while they are isolated (Show all, or isolate it too)' : heldBy(atKey) ? `${blockCalled(atKey)}: ${heldBy(atKey)}` : `${blockLabel(atKey) || 'This block'} (${blockSaid(atKey)}) is locked: unlock it in the Blocks window`);
      if (!meta) s.select([]);
      return;
    }
    if (PICKS.has(tool)) {
      // (what was picked before a run of clicks on one spot: a double-click there may be meant for its outline)
      const now = t, b = this.before;
      if (!b || now - b.t > DOUBLE_MS || Math.hypot(x - b.x, y - b.y) >= CLICK_PX) this.before = { ids: s.selectedIds, t: now, x, y };
      // (Alt: the road surface under what is on top: a dirt ground under its road, a pavement under its lamp)
      const probe = this.probe(x, y), hit = (alt ? surfaceUnder(probe) : null) ?? pickHit(probe);
      // (Ctrl or Cmd: what is under the pointer added to the selection, or taken out of it; nothing under it keeps it)
      if (!hit) { if (!meta) s.select([]); return; }
      if (!s.entities[hit.entityId]) moduleFor(hit.kind)?.materialise?.(hit);
      const picked = useEditor.getState().entities[hit.entityId];
      // a locked layer (or one in a locked group) is not picked in the view: it is chosen in Layers, if at all
      if (picked && lockedNow(picked)) { refuse(`${picked.name} is locked: unlock it in Scene entities to pick it here`); if (!meta) s.select([]); return; }
      if (picked) s.select([hit.entityId], meta);
      return;
    }
    const p = at;
    if (!p) return;
    if (tool === 'blocks') {
      clickBlock(blockAt(p.x, -p.z), shift, meta);
    } else if (drawToolFor(tool)) {
      // (before the place tools: Power Line is drawn, its poles along the line)
      drawClick(tool, p.x, -p.z);
    } else if (PLACE_TOOLS.has(tool)) {
      placeAtPoint(tool, p.x, p.y, p.z);
    } else if (tool === 'road.surface') {
      surfaceClick(p.x, -p.z);
    }
  }

  /** (the browser's menu never shows over the canvas: the camera's own handler prevents it; ours opens on release) */
  private onContext(e: MouseEvent): void {
    if (this.editing()) e.preventDefault();
  }

  /** the brush's ring at (x, z), draped on the ground; its buffer is written in place */
  private drawRing(x: number, z: number, r: number): void {
    const t = host().terrain, n = this.ringPos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      this.ringPos[i * 3] = px; this.ringPos[i * 3 + 1] = t.heightAt(px, -pz) + 0.6; this.ringPos[i * 3 + 2] = pz;
    }
    this.ring.through(this.ringPos, n, true);
  }

  /**
   * Where the brush is, for the pointer at (sx, sy): the ground point whose ring, as the camera sees it, has the pointer
   * in its middle (the ring is drawn there and the stroke goes there). Seen at a slant a circle on the ground is an
   * ellipse whose middle is not the point it is drawn round (its near half looks bigger), so the point under the
   * pointer is moved until the middle on screen of a level circle of the brush's radius round it is the pointer (up to
   * eight passes; most settle in two or three). The level circle, not the ring draped on the ground: on peaked or broken
   * ground the draped ring's outline changes from one pixel to the next, and a middle taken from it jumped about.
   */
  private readonly v = new THREE.Vector3();
  private brushPoint(sx: number, sy: number, r: number): { x: number; y: number; z: number } | null {
    const cam = host().camera;
    const g0 = this.groundHit(this.setRay(sx, sy));
    if (!g0) return null;
    let qx = sx, qy = sy, best = g0;
    for (let pass = 0; pass < 8; pass++) {
      // (each pass marches from just short of the last point: a few steps, not the whole way from the camera)
      const g = pass === 0 ? g0 : this.groundHit(this.setRay(qx, qy), this.ray.ray.origin.distanceTo(this.v.set(best.x, best.y, best.z)) * 0.9);
      if (!g) break;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, ok = true;
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        // (at the drawn ring's height: it is lifted 0.6 m off the ground, drawRing)
        this.v.set(g.x + Math.cos(a) * r, g.y + 0.6, g.z + Math.sin(a) * r).project(cam);
        // (a ring reaching behind the camera has no middle on screen: it stays round the point under the pointer)
        if (this.v.z > 1 || this.v.z < -1) { ok = false; break; }
        const px = viewRect.x + ((this.v.x + 1) / 2) * viewRect.w, py = viewRect.y + ((1 - this.v.y) / 2) * viewRect.h;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      if (!ok) { best = g0; break; }
      best = g;
      const ex = sx - (x0 + x1) / 2, ey = sy - (y0 + y1) / 2;
      if (Math.abs(ex) < 0.5 && Math.abs(ey) < 0.5) break;
      qx += ex; qy += ey;
    }
    this.drawRing(best.x, best.z, r);
    return best;
  }

  /**
   * Where a ray meets the ground: marched from the camera in steps that grow with the distance (2% of it, at least a
   * metre), then the crossing found by bisection to a centimetre. The plane iteration Clay uses (groundPointUnder)
   * settles on different answers from one pixel to the next on a peak or a cliff, which made the brush jump there.
   * The march starts where the ray comes down to 700 m (no ground here is higher), or at `from` when that is still
   * above the ground.
   */
  private groundHit(ray: THREE.Ray, from = 0, sea = false): { x: number; y: number; z: number } | null {
    const t = host().terrain, o = ray.origin, d = ray.direction;
    // (the ground itself, under the sea too: the brushes sculpt the sea bed; with `sea`, the sea's surface over it)
    const ground = (x: number, y: number) => (sea ? Math.max(t.heightAt(x, y), 0) : t.heightAt(x, y));
    const below = (k: number) => o.y + d.y * k <= ground(o.x + d.x * k, -(o.z + d.z * k));
    if (below(0)) return null;
    let s = d.y < 0 && o.y > 700 ? (o.y - 700) / -d.y : 0;
    if (from > s && !below(from)) s = from;
    for (let i = 0; i < 600 && s < 40000; i++) {
      const next = s + Math.max(1, s * 0.02);
      if (below(next)) {
        let a = s, b = next;
        for (let k = 0; k < 20 && b - a > 0.01; k++) { const m = (a + b) / 2; if (below(m)) b = m; else a = m; }
        const x = o.x + d.x * b, z = o.z + d.z * b;
        return { x, y: ground(x, -z), z };
      }
      s = next;
    }
    return groundPointUnder(ray);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.editing()) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const tool = useEditor.getState().activeTool;
    if (!drawToolFor(tool)) return;
    // Enter ends the line; Esc drops it (and only that: with no line, Esc is the editor's); Backspace takes a point
    // back, never the selection's Delete
    if (e.key === 'Enter') { e.preventDefault(); drawFinish(tool); }
    else if (e.key === 'Escape' && drawCount()) { e.stopImmediatePropagation(); drawCancel(); }
    else if (e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); drawUndo(tool); }
  }
}
