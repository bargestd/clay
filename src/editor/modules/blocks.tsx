// The grid's blocks: the 500 m chunks the city is generated and streamed in. With the Blocks tool a click picks a
// block, Ctrl/⌘-click adds or removes one, Shift-click picks a range, Ctrl/⌘-drag adds a rectangle (clickBlock); Isolate (I)
// then shows only the picked blocks (every streamed layer outside them is hidden), frames them, and puts a row for
// each in Layers whose Buildings and Plants open into one entity per building and per plant: each selectable, editable
// and movable on its own. Saved, they go back into the block's merged meshes and instanced plants, so the game draws
// them in the draws it always did.
// Which blocks there are, what they are called and who holds them: src/editor/blockSource.ts (the city's, or a project's own).
// The Blocks window (G) shows the whole city as a map with the grid on it (src/editor/ui/BlocksModal.tsx), to find a
// block, name it, lock it, pick it and isolate it from there. Blocks outside the city's data cannot be picked.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import { registerExpander, useEditor } from '@sculptor/state/store';
import { descendantIdsOf } from '@sculptor/state/sceneGraph';
import { entity, teardown, type AccraModule } from '../accra';
import { forgetBlock } from '../blockData';
import { useTools } from '../tools';
import { host } from '../host';
import { onFrame } from '../frame';
import { viewRect } from '../../ui/viewport';
import { expandBuildings } from './buildings';
import { blockGroupList } from '../extensions';
import { blockCalled, blockLabel, blockSaid, heldBy, isLocked, ownLock, setBlockMeta } from '../blockMeta';
import { blockSource } from '../blockSource';
import { hidePlants, isolatePlants } from '../regen';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { MENU_ORDER, type MenuContext, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { menuAction } from '@sculptor/state/menuBuilders';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { forgetShown, keepShown } from '../shown';

const ORANGE = 0xf06808;
const GRID_R = 6;                 // blocks either side of the camera's that the grid is drawn over
const GRID_STEP = 25;             // metres between the grid lines' points (they follow the ground)
export const BLOCKS_GROUP = 'g:blocks';

const keyOf = (ci: number, cj: number) => `${ci},${cj}`;
export const parseKey = (k: string): [number, number] => { const [a, b] = k.split(',').map(Number); return [a, b]; };

/** the block a local point (x east, y north) falls in, or null outside the grid */
export function blockAt(x: number, y: number): string | null {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? keyOf(ci, cj) : null;
}

/** a block's bounds in local metres: x0, y0, x1, y1 */
export function blockBounds(key: string): [number, number, number, number] {
  const [ci, cj] = parseKey(key);
  const b = host().frame.chunkBounds(ci, cj);
  return [b[0], b[1], b[2], b[3]];
}

/** whether a block can be picked: in the grid, and one there is (src/editor/blockSource.ts) */
export function blockPickable(key: string | null): boolean {
  if (!key) return false;
  const f = host().frame, [ci, cj] = parseKey(key);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY && blockSource().has(key);
}

/** the pickable blocks of the rectangle with these two blocks at its corners */
export function blocksBetween(a: string, b: string): string[] {
  const [ai, aj] = parseKey(a), [bi, bj] = parseKey(b), out: string[] = [];
  for (let j = Math.min(aj, bj); j <= Math.max(aj, bj); j++) {
    for (let i = Math.min(ai, bi); i <= Math.max(ai, bi); i++) { const k = keyOf(i, j); if (blockPickable(k)) out.push(k); }
  }
  return out;
}

/** the block a Shift-click ranges from: the last one clicked alone or with Ctrl/⌘ */
let anchor: string | null = null;

/**
 * A click on a block, in the Blocks window or with the Blocks tool in the view (Kobina, 15 Oct 2026). Alone it picks
 * that block only; with Ctrl/⌘ it adds the block, or takes it away, and keeps the rest; with Shift it picks the
 * rectangle of blocks from the one clicked before to this one (with Ctrl/⌘ too, it adds that rectangle). A click
 * outside the city clears the picks, unless a modifier is held.
 */
export function clickBlock(key: string | null, shift: boolean, toggle: boolean): void {
  const s = useEditor.getState();
  if (!key || !blockPickable(key)) {
    if (!shift && !toggle) { s.setBlocks([]); anchor = null; }
    return;
  }
  if (shift && anchor && blockPickable(anchor)) {
    const range = blocksBetween(anchor, key);
    if (!toggle) { s.setBlocks(range); return; }
    const had = new Set(s.blocks);
    s.setBlocks([...s.blocks, ...range.filter((k) => !had.has(k))]);
    return;
  }
  s.setBlocks([key], toggle);
  anchor = key;
}

const v = new THREE.Vector3();

/** the blocks whose middles fall in a rectangle of the screen (client pixels), near enough to matter */
export function blocksInRect(x0: number, y0: number, x1: number, y1: number): string[] {
  const h = host(), f = h.frame, cam = h.camera;
  const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1);
  const out: string[] = [];
  for (let ci = 0; ci < f.chunksX; ci++) for (let cj = 0; cj < f.chunksY; cj++) {
    const [cx, cy] = f.chunkCentre(ci, cj);
    if (Math.hypot(cx - cam.position.x, cy + cam.position.z) > 12000 || !blockPickable(keyOf(ci, cj))) continue;
    v.set(cx, Math.max(h.terrain.heightAt(cx, cy), 0), -cy).project(cam);
    if (v.z > 1) continue;
    const sx = viewRect.x + ((v.x + 1) / 2) * viewRect.w, sy = viewRect.y + ((1 - v.y) / 2) * viewRect.h;
    if (sx >= lx && sx <= hx && sy >= ly && sy <= hy) out.push(keyOf(ci, cj));
  }
  return out;
}

/** segments the picked or the isolated blocks' outlines can have (20 a block's side) */
const OUTLINE_SEGS = 8000;

/**
 * The grid near the camera, and the picked and isolated blocks: built on a change, never per frame. The blocks are
 * outlined, not filled (Kobina, 15 Oct 2026: a fill tinted the ground being edited): the picked ones in the editor's
 * selection yellow, the isolated ones in orange, each set by its outside edges only, draped on the ground.
 */
class Overlay {
  private readonly grid: THREE.LineSegments;
  private readonly picked = new FatLine(OUTLINE_SEGS, EDITOR_LINE.select, 2, 'editor_blocks_picked');
  private readonly isolated = new FatLine(OUTLINE_SEGS, ORANGE, 3, 'editor_blocks_isolated');
  private readonly outlinePts = new Float32Array(OUTLINE_SEGS * 6);
  private centre = '';
  /** the block under the pointer on the Blocks panel's map, outlined (one line, its points rewritten in place) */
  private readonly hover: THREE.LineLoop;
  private readonly hoverPts = new Float32Array(80 * 3);

  constructor() {
    this.grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    this.grid.name = 'editor_grid';
    this.grid.frustumCulled = false;
    this.grid.renderOrder = 997;
    this.grid.visible = false;
    this.hover = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.hoverPts, 3)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }));
    this.hover.name = 'editor_block_hover';
    this.hover.frustumCulled = false;
    this.hover.renderOrder = 999;
    this.hover.visible = false;
    host().scene.add(this.grid);
    // (the outlines over everything, the sea too: host().overlay)
    host().overlay.add(this.picked.group, this.isolated.group, this.hover);
  }

  /** outline a block in the view (null: none) */
  setHover(key: string | null): void {
    this.hover.visible = !!key;
    if (!key) return;
    const [x0, y0, x1, y1] = blockBounds(key), t = host().terrain, p = this.hoverPts;
    let o = 0;
    const edge = (ax: number, ay: number, bx: number, by: number) => {
      for (let s = 0; s < 20; s++) {
        const x = ax + ((bx - ax) * s) / 20, y = ay + ((by - ay) * s) / 20;
        p[o++] = x; p[o++] = Math.max(t.heightAt(x, y), 0) + 3; p[o++] = -y;
      }
    };
    edge(x0, y0, x1, y0); edge(x1, y0, x1, y1); edge(x1, y1, x0, y1); edge(x0, y1, x0, y0);
    (this.hover.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  /** the grid follows the camera from block to block */
  tick(on: boolean): void {
    this.grid.visible = on;
    if (!on) return;
    const p = host().camera.position;
    const k = blockAt(p.x, -p.z) ?? '';
    if (k !== this.centre) { this.centre = k; this.buildGrid(); }
  }

  /** there are other blocks */
  again(): void { this.centre = ''; }

  private buildGrid(): void {
    const h = host(), f = h.frame, t = h.terrain;
    if (!this.centre) return;
    const [ci, cj] = parseKey(this.centre);
    const i0 = Math.max(0, ci - GRID_R), i1 = Math.min(f.chunksX, ci + GRID_R + 1);
    const j0 = Math.max(0, cj - GRID_R), j1 = Math.min(f.chunksY, cj + GRID_R + 1);
    const x0 = f.detail[0] + i0 * f.chunk, x1 = f.detail[0] + i1 * f.chunk, y0 = f.detail[1] + j0 * f.chunk, y1 = f.detail[1] + j1 * f.chunk;
    const pts: number[] = [];
    const seg = (ax: number, ay: number, bx: number, by: number) => {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / GRID_STEP));
      for (let s = 0; s < n; s++) {
        const xa = ax + ((bx - ax) * s) / n, ya = ay + ((by - ay) * s) / n, xb = ax + ((bx - ax) * (s + 1)) / n, yb = ay + ((by - ay) * (s + 1)) / n;
        pts.push(xa, Math.max(t.heightAt(xa, ya), 0) + 2, -ya, xb, Math.max(t.heightAt(xb, yb), 0) + 2, -yb);
      }
    };
    if (!blockSource().veil) {
      for (let i = i0; i <= i1; i++) seg(f.detail[0] + i * f.chunk, y0, f.detail[0] + i * f.chunk, y1);
      for (let j = j0; j <= j1; j++) seg(x0, f.detail[1] + j * f.chunk, x1, f.detail[1] + j * f.chunk);
    } else for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      // (round the blocks there are, and nothing where there is no ground)
      const on = blockPickable(keyOf(i, j)), x = f.detail[0] + i * f.chunk, y = f.detail[1] + j * f.chunk;
      if (j < j1 && (on || blockPickable(keyOf(i - 1, j)))) seg(x, y, x, y + f.chunk);
      if (i < i1 && (on || blockPickable(keyOf(i, j - 1)))) seg(x, y, x + f.chunk, y);
    }
    this.grid.geometry.dispose();
    this.grid.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }

  /** a set of blocks' outline: the sides no other block of the set shares, draped on the ground `lift` metres up */
  private outline(line: FatLine, keys: string[], lift: number): void {
    const set = new Set(keys), t = host().terrain, p = this.outlinePts, max = OUTLINE_SEGS, n = 20;
    let s = 0;
    const side = (ax: number, ay: number, bx: number, by: number) => {
      let px = ax, py = ay, pz = Math.max(t.heightAt(ax, ay), 0) + lift;
      for (let i = 1; i <= n && s < max; i++, s++) {
        const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n, z = Math.max(t.heightAt(x, y), 0) + lift, o = s * 6;
        p[o] = px; p[o + 1] = pz; p[o + 2] = -py; p[o + 3] = x; p[o + 4] = z; p[o + 5] = -y;
        px = x; py = y; pz = z;
      }
    };
    for (const k of keys) {
      const [ci, cj] = parseKey(k), [x0, y0, x1, y1] = blockBounds(k);
      if (!set.has(keyOf(ci, cj - 1))) side(x0, y0, x1, y0);
      if (!set.has(keyOf(ci + 1, cj))) side(x1, y0, x1, y1);
      if (!set.has(keyOf(ci, cj + 1))) side(x1, y1, x0, y1);
      if (!set.has(keyOf(ci - 1, cj))) side(x0, y1, x0, y0);
    }
    line.segments(p, s);
  }

  /** the picked blocks outlined in yellow (those not isolated), the isolated ones in orange */
  draw(on: boolean, picked: string[], isolated: string[]): void {
    const iso = new Set(isolated);
    this.outline(this.picked, on ? picked.filter((k) => !iso.has(k)) : [], 2);
    this.outline(this.isolated, on ? isolated : [], 2.5);
    this.picked.visible = on;
    this.isolated.visible = on;
  }
}

/**
 * While blocks are isolated, the city outside them goes: the streamed layers' objects (named `<layer>_<ci>_<cj>`), the
 * hand-built models and the road structures that stand outside (judged by where they stand), and the plants (made
 * again without them, src/editor/regen.ts). New chunks are judged as they arrive: the streamer appends them to the
 * scene, so a frame compares one number (the scene's child count) and looks only at what is new. (Not three's
 * `childadded` event: its event object is shared, and a listener that adds to another scene, as the grass does,
 * empties it for the listeners after it.) The ground outside is veiled and hatched (Veil): it is locked.
 */
class Isolation {
  private readonly hidden = new Set<THREE.Object3D>();
  private keep: Set<string> | null = null;
  private seen = 0;
  /** blocks hidden from the view by the Layers eye: all of the block, or its buildings */
  readonly view = new Map<string, 'all' | 'buildings'>();
  /** the eye on "Isolated blocks": every isolated block hidden from the view */
  allHidden = false;

  /** per frame, while isolated */
  tick(): void {
    if (!this.keep) return;
    const ch = host().scene.children;
    if (ch.length === this.seen) return;
    // something was taken away as well: what came in may sit anywhere, so look at them all (the judged are skipped)
    const from = ch.length > this.seen ? this.seen : 0;
    for (let i = from; i < ch.length; i++) this.judge(ch[i]);
    this.seen = ch.length;
  }

  private hide(o: THREE.Object3D): void {
    if (!o.visible) return;
    o.visible = false;
    this.hidden.add(o);
  }

  private judge(o: THREE.Object3D): void {
    if (!this.keep) return;
    const m = /_(\d+)_(\d+)$/.exec(o.name);
    if (m) {
      const k = `${m[1]},${m[2]}`, v = this.view.get(k);
      if (!this.keep.has(k) || this.allHidden || v === 'all' || (v === 'buildings' && BUILDING_LAYER.test(o.name))) this.hide(o);
      return;
    }
    if (o.name.startsWith('landmark')) { const k = blockOfObject(o); if (k && !this.keep.has(k)) this.hide(o); return; }
    if (o.name === 'structures') for (const c of o.children) { const k = blockOfObject(c); if (k && !this.keep.has(k)) this.hide(c); }
  }

  set(keys: string[]): void {
    for (const o of this.hidden) o.visible = true;
    this.hidden.clear();
    this.keep = keys.length ? new Set(keys) : null;
    blockSource().only?.(keys.length ? keys.filter((k) => !this.allHidden && this.view.get(k) !== 'all') : null);
    this.seen = 0;
    this.tick();
  }
}

/** the layers that draw a block's buildings (the M5 shells or the plain ones, and the authored buildings) */
const BUILDING_LAYER = /^(chunk|hero|herodetail|heroglass)_/;

const box = new THREE.Box3(), mid = new THREE.Vector3();
/** the block an object stands in (by the middle of its bounds) */
function blockOfObject(o: THREE.Object3D): string | null {
  box.setFromObject(o);
  if (box.isEmpty()) return null;
  box.getCenter(mid);
  return blockAt(mid.x, -mid.z);
}

const VEIL_R = 4000, VEIL_FADE = 1500, VEIL_STEP = 50, VEIL_LIFT = 3;

/** the ground outside the isolated blocks, darkened and hatched as locked: one draped mesh, 4 km round them, made when
 *  the isolation changes (never per frame), fading out at its edge */
class Veil {
  private mesh: THREE.Mesh | null = null;
  private readonly mat: THREE.MeshBasicMaterial;

  constructor() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgba(16,18,24,0.62)';
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(70,74,86,0.8)';
    g.lineWidth = 5;
    for (let d = -64; d <= 128; d += 16) { g.beginPath(); g.moveTo(d, 64); g.lineTo(d + 64, 0); g.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -4, polygonOffsetUnits: -16, fog: false });
  }

  set(keys: string[]): void {
    const h = host();
    if (this.mesh) { h.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
    if (!keys.length) return;
    const f = h.frame, t = h.terrain, inside = new Set(keys), veil = blockSource().veil, lift = veil?.lift ?? VEIL_LIFT;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const k of keys) { const b = blockBounds(k); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    // (on the blocks' own lines, so the veil's edge is the isolated blocks' edge)
    const snap = (v: number, o: number) => o + Math.round((v - o) / VEIL_STEP) * VEIL_STEP;
    const ax = snap(x0 - VEIL_R, f.detail[0]), ay = snap(y0 - VEIL_R, f.detail[1]), bx = snap(x1 + VEIL_R, f.detail[0]), by = snap(y1 + VEIL_R, f.detail[1]);
    const nx = Math.round((bx - ax) / VEIL_STEP), ny = Math.round((by - ay) / VEIL_STEP);
    const pos = new Float32Array((nx + 1) * (ny + 1) * 3), uv = new Float32Array((nx + 1) * (ny + 1) * 2), col = new Float32Array((nx + 1) * (ny + 1) * 4);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const v = j * (nx + 1) + i, x = ax + i * VEIL_STEP, y = ay + j * VEIL_STEP;
      pos[v * 3] = x; pos[v * 3 + 1] = Math.max(t.heightAt(x, y), 0) + lift; pos[v * 3 + 2] = -y;
      uv[v * 2] = x / 30; uv[v * 2 + 1] = y / 30;
      // fading out over the last stretch before its edge
      const d = Math.max(x0 - x, x - x1, y0 - y, y - y1);
      col[v * 4] = col[v * 4 + 1] = col[v * 4 + 2] = 1;
      col[v * 4 + 3] = 1 - Math.min(1, Math.max(0, (d - (VEIL_R - VEIL_FADE)) / VEIL_FADE));
    }
    const idx: number[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = ax + (i + 0.5) * VEIL_STEP, cy = ay + (j + 0.5) * VEIL_STEP, k = blockAt(cx, cy);
      if (k && inside.has(k) || veil && !blockPickable(k)) continue;
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);   // (counter-clockwise from above: y north is -z)
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.name = 'editor_veil';
    this.mesh.renderOrder = 990;
    this.mesh.matrixAutoUpdate = false;
    h.scene.add(this.mesh);
  }

  show(on: boolean): void { if (this.mesh) this.mesh.visible = on; }
}

/** the blocks' names in the view, over their middles, while the Blocks tool is armed or blocks are isolated (a pool of
 *  labels, moved only when the camera has moved); a locked block, or one outside the isolated ones, shows a lock */
class Labels3D {
  private readonly root = document.createElement('div');
  private readonly pool: HTMLDivElement[] = [];
  private readonly heights = new Map<string, number>();
  private last = '';
  private on = false;
  private readonly v = new THREE.Vector3();

  constructor() {
    this.root.className = 'block-labels';
  }

  tick(on: boolean, version: number): void {
    if (!on) { if (this.on) { this.root.hidden = true; this.on = false; } return; }
    const h = host(), cam = h.camera, p = cam.position;
    const key = `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)},${cam.quaternion.x.toFixed(4)},${cam.quaternion.y.toFixed(4)},${cam.quaternion.w.toFixed(4)},${version},${viewRect.x},${viewRect.y},${viewRect.w},${viewRect.h}`;
    if (this.on && key === this.last) return;
    this.on = true;
    this.root.hidden = false;
    this.last = key;
    // (in the box the canvas fills, beside the game's own labels: the editor moves the canvas there after it starts)
    const box = h.canvas.parentElement;
    if (box && this.root.parentElement !== box) box.appendChild(this.root);
    const f = h.frame, here = blockAt(p.x, -p.z), s = useEditor.getState(), iso = s.isolated;
    const W = viewRect.w, H = viewRect.h;
    let n = 0;
    if (here) {
      const [ci, cj] = parseKey(here), R = 3;
      for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
        if (i < 0 || j < 0 || i >= f.chunksX || j >= f.chunksY) continue;
        const k = keyOf(i, j), [x, y] = f.chunkCentre(i, j);
        if (blockSource().veil && !blockPickable(k)) continue;
        let g = this.heights.get(k);
        if (g === undefined) { g = Math.max(h.terrain.heightAt(x, y), 0); this.heights.set(k, g); }
        this.v.set(x, g + 25, -y).project(cam);
        if (this.v.z > 1 || Math.abs(this.v.x) > 0.95 || Math.abs(this.v.y) > 0.95) continue;
        const el = this.pool[n] ?? this.make();
        n++;
        const locked = isLocked(k) || (iso.length > 0 && !iso.includes(k));
        const text = blockLabel(k) || 'Block', said = blockSaid(k);
        if (el.dataset.t !== text + k) { el.dataset.t = text + k; el.firstChild!.textContent = text; el.lastChild!.textContent = said; }
        el.className = `block-label${locked ? ' locked' : ''}${iso.includes(k) ? ' iso' : ''}`;
        el.style.transform = `translate(${((this.v.x + 1) / 2) * W}px, ${((1 - this.v.y) / 2) * H}px) translate(-50%, -50%)`;
        el.hidden = false;
      }
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i].hidden = true;
  }

  private make(): HTMLDivElement {
    const el = document.createElement('div');
    el.append(document.createElement('b'), document.createElement('span'));
    this.root.appendChild(el);
    this.pool.push(el);
    return el;
  }
}

/** a block's rows: the block (at the origin: Clay places a row's children relative to it, and its buildings and plants
 *  carry world positions), its Buildings and its Plants, which open into one entity each */
function blockEntity(key: string): EntityBase[] {
  const id = `block:${key}`, row = entity({ id, name: blockSource().opens ? `Block ${blockSaid(key)}` : blockCalled(key), kind: 'block', parentId: BLOCKS_GROUP, data: { key } });
  // (where what is in a block has its rows already, the block has one alone)
  if (!blockSource().opens) return [row];
  return [
    row,
    // (the eye on these hides them from the view only: `view`, src/editor/sync.ts; they cannot be deleted)
    entity({ id: `${id}:buildings`, name: 'Buildings', kind: 'group', parentId: id, data: { expandable: true, expands: 'buildings', key, view: 'blocks', undeletable: true } }),
    // (what extensions add: the plants)
    ...blockGroupList().map((g) => entity({ id: `${id}:${g.key}`, name: g.title, kind: 'group', parentId: id, data: { expandable: true, expands: g.key, key, view: 'blocks', undeletable: true } })),
  ];
}

let overlay: Overlay | null = null;
let isolation: Isolation | null = null;
let veil: Veil | null = null;
let labels3d: Labels3D | null = null;

/** the Blocks panel's map: outline this block in the view while the pointer is over it */
export function hoverBlock(key: string | null): void { overlay?.setHover(key); }

/** isolated blocks into Layers (and out again), the city hidden round them, the camera framing them */
function isolationChanged(keys: string[]): void {
  // (what the eye hid of blocks no longer isolated is forgotten: their rows come back shown)
  if (isolation) {
    for (const k of [...isolation.view.keys()]) if (!keys.includes(k)) isolation.view.delete(k);
    if (!keys.length) isolation.allHidden = false;
  }
  isolation?.set(keys);
  veil?.set(keys);
  isolatePlants(keys);
  const s = useEditor.getState();
  const want = new Set(keys.map((k) => `block:${k}`));
  const entities = { ...s.entities };
  let changed = false;
  // (the rows made and dropped here only show the blocks: kept in the undo history while shown, src/editor/shown.ts)
  const added: EntityBase[] = [], gone: string[] = [];
  // blocks no longer isolated leave Entities with what was opened in them (their edits are in the world edits already)
  for (const e of Object.values(s.entities)) {
    if (e.kind !== 'block' || want.has(e.id)) continue;
    // (and anything filed in it: groups made among its buildings go with them)
    const under = new Set(descendantIdsOf(e.id, s.entities));
    for (const d of Object.values(s.entities)) if (d.id === e.id || under.has(d.id) || d.id.startsWith(`${e.id}:`) || (d.data.block === e.data.key && (d.kind === 'building' || d.kind === 'plant'))) { delete entities[d.id]; gone.push(d.id); changed = true; }
  }
  if (keys.length && !entities[BLOCKS_GROUP]) { entities[BLOCKS_GROUP] = entity({ id: BLOCKS_GROUP, name: 'Isolated blocks', kind: 'group', data: { view: 'blocks' } }); added.push(entities[BLOCKS_GROUP]); changed = true; }
  if (!keys.length && entities[BLOCKS_GROUP]) { delete entities[BLOCKS_GROUP]; gone.push(BLOCKS_GROUP); changed = true; }
  for (const k of keys) if (!entities[`block:${k}`]) { for (const e of blockEntity(k)) { entities[e.id] = e; added.push(e); } changed = true; }
  if (changed) {
    const order = Object.values(entities).filter((e) => !e.parentId).map((e) => e.id);
    teardown.on = true;
    try { useEditor.setState({ entities, order, selectedIds: s.selectedIds.filter((id) => entities[id]) }); } finally { teardown.on = false; }
    forgetShown(gone);
    keepShown(added);
  }
  for (const e of Object.values(s.entities)) if (e.kind === 'block' && !want.has(e.id)) forgetBlock(String(e.data.key));
  // (isolated from the view's menu, the view stays: it is already on the block)
  if (!keys.length || fromView) return;
  // frame them
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const k of keys) { const b = blockBounds(k); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
  const r = Math.max(x1 - x0, y1 - y0);
  host().flyTo((x0 + x1) / 2, (y0 + y1) / 2, r * 0.75, r * 1.1);
}

/** a locked block is never isolated: those that are, and were locked or taken by somebody, leave. True: some did */
function lockedLeave(): boolean {
  const s = useEditor.getState(), out = s.isolated.filter(isLocked);
  if (!out.length) return false;
  s.isolate(s.isolated.filter((k) => !out.includes(k)));
  const who = heldBy(out[0]);
  s.setStatus(who ? `${blockCalled(out[0])} is not isolated any more: ${who}` : 'Locked blocks are not isolated: unlock them first (Blocks window)');
  return true;
}
/** there are other blocks, or others are locked or held: what is shown of them follows */
export function blocksChanged(): void {
  const s = useEditor.getState();
  if (s.blocks.some((k) => !blockPickable(k))) s.setBlocks(s.blocks.filter(blockPickable));
  if (s.isolated.some((k) => !blockPickable(k))) s.isolate(s.isolated.filter(blockPickable));
  lockedLeave();
  overlay?.again();
  useTools.getState().set({ blocksVersion: useTools.getState().blocksVersion + 1 });
}

/** set while blocks are isolated from the view's menu: the camera is left where it is */
let fromView = false;

/** isolate these blocks (and pick them, when `pick`) as the Blocks window does, but leave the camera where it is */
function isolateFromView(keys: string[], pick = true): void {
  const s = useEditor.getState();
  fromView = true;
  try {
    if (pick) s.setBlocks(keys);
    s.isolate(keys);
  } finally { fromView = false; }
}

/**
 * The view's right-click on a block (Kobina, 16 Oct 2026: "let's make it possible to select a block with the canvas
 * context menu. selecting isolate block isolates the block for where you right clicked without having to open the grid
 * modal first"): the block under the pointer (what is drawn there, or the ground) picked, isolated, isolated with the
 * others, or let go of, without the Blocks window. Its rows come under those for the thing clicked and over the
 * view's own. Nothing for a point outside the city's blocks.
 */
function blockMenu(ctx: MenuContext): MenuSection[] | null {
  const h = host();
  const p = h.pick(ctx.pointer.x, ctx.pointer.y) ?? groundPointUnder(ctx.ray);
  const key = p ? blockAt(p.x, -p.z) : null;
  if (!key || !blockPickable(key)) return null;
  const s = useEditor.getState(), name = blockLabel(key), what = name ? `${name} (${blockSaid(key)})` : `Block ${blockSaid(key)}`;
  const picked = s.blocks.includes(key), iso = s.isolated, isolated = iso.includes(key);
  const src = blockSource(), who = heldBy(key), locked = isLocked(key) ? who ?? 'Locked: unlock it in the Blocks window (G) first' : undefined;
  const said = (t: string) => useEditor.getState().setStatus(t);
  const items: MenuItem[] = [];
  // picking
  if (!picked) {
    items.push(menuAction({ id: 'block.select', label: 'Select block', icon: 'blocks', run: () => { clickBlock(key, false, false); said(`${what} selected`); } }));
    if (s.blocks.length) items.push(menuAction({ id: 'block.select.add', label: `Add to the selected blocks (${s.blocks.length})`, icon: 'mn.add', run: () => clickBlock(key, false, true) }));
  } else {
    items.push(menuAction({ id: 'block.deselect', label: s.blocks.length > 1 ? 'Take out of the selected blocks' : 'Deselect block', run: () => s.setBlocks(s.blocks.filter((k) => k !== key)) }));
  }
  // isolating
  if (!isolated) {
    items.push(menuAction({ id: 'block.isolate', label: iso.length ? 'Isolate this block instead' : 'Isolate block', icon: 'isolate', disabled: locked,
      run: () => { isolateFromView([key]); said(`${what} isolated`); } }));
    if (iso.length) items.push(menuAction({ id: 'block.isolate.add', label: `Isolate it too (with ${iso.length === 1 ? 'the isolated block' : `the ${iso.length} isolated`})`, icon: 'mn.add', disabled: locked,
      run: () => { isolateFromView([...iso, key], false); said(`${what} isolated too`); } }));
  } else if (iso.length > 1) {
    items.push(menuAction({ id: 'block.unisolate', label: 'Stop isolating this block', icon: 'mn.take', run: () => isolateFromView(iso.filter((k) => k !== key), false) }));
  }
  const free = s.blocks.filter((k) => !isLocked(k));
  if (picked && free.length > 1 && !(free.length === iso.length && free.every((k) => iso.includes(k)))) {
    items.push(menuAction({ id: 'block.isolate.picked', label: `Isolate the ${free.length} selected blocks`, icon: 'isolate', run: () => { isolateFromView(free); said(`${free.length} blocks isolated`); } }));
  }
  if (iso.length) items.push(menuAction({ id: 'block.showAll', label: `Show ${src.whole}`, icon: 'bm.all', run: () => s.showWholeCity() }));
  if (src.claims?.on()) items.push(...src.claims.menu(key));
  return [{ id: 'block', label: what, items }];
}

export function blocksModule(): AccraModule {
  return {
    id: 'blocks',
    title: 'Blocks',
    kind: 'block',
    seed() {
      overlay ??= new Overlay();
      isolation ??= new Isolation();
      veil ??= new Veil();
      labels3d ??= new Labels3D();
      // the grid follows the camera while the Blocks tool is armed or blocks are isolated
      onFrame(() => {
        const s = useEditor.getState();
        if (!s.editing) { overlay?.tick(false); labels3d?.tick(false, 0); return; }
        overlay?.tick(s.debug.showGrid && (s.activeTool === 'blocks' || s.isolated.length > 0));
        const tl = useTools.getState();
        labels3d?.tick(s.debug.showGrid && !tl.blocksOpen && (s.activeTool === 'blocks' || s.isolated.length > 0), tl.blocksVersion);
        isolation?.tick();
      });
      let last = { blocks: [] as string[], isolated: [] as string[], editing: false };
      useEditor.subscribe((s) => {
        // a locked block is never isolated
        if (s.isolated.length && lockedLeave()) return;
        if (s.blocks === last.blocks && s.isolated === last.isolated && s.editing === last.editing) return;
        const iso = s.isolated !== last.isolated;
        last = { blocks: s.blocks, isolated: s.isolated, editing: s.editing };
        overlay?.draw(s.editing, s.blocks, s.isolated);
        if (iso) isolationChanged(s.isolated);
      });
      blockSource().watch?.(blocksChanged);
      registerExpander('group', (g) => {
        if (g.data.expands === 'buildings') void expandBuildings(String(g.data.key));
        else blockGroupList().find((x) => x.key === g.data.expands)?.expand(String(g.data.key));
      });
      return [];
    },
    // (none of its rows are the world's: src/editor/live/room.ts)
    rows: () => [],
    editing(on) {
      // leaving the editor shows the whole city again (the picked blocks stay picked)
      const keys = on ? useEditor.getState().isolated : [];
      isolation?.set(keys);
      veil?.show(on);
      isolatePlants(keys);
    },
    bounds(e, out) {
      const [x0, y0, x1, y1] = blockBounds(String(e.data.key));
      const g = host().terrain.heightAt((x0 + x1) / 2, (y0 + y1) / 2);
      out.set(new THREE.Vector3(x0, g - 20, -y1), new THREE.Vector3(x1, g + 120, -y0));
      return true;
    },
    // (the block's rows: under the thing clicked and the selection's, over the view's)
    contextMenu: { order: (MENU_ORDER.SELECTION + MENU_ORDER.VIEW) / 2, provider: blockMenu },
    apply(e, prev) {
      if (e.kind !== 'block') return;
      const key = String(e.data.key), s = useEditor.getState();
      // the padlock on a block's row locks the block (as the Blocks window does), which takes it out of isolation
      if (prev && e.locked !== prev.locked) { setBlockMeta(key, { locked: e.locked }, true); return; }
      // a block's row back with an undo (of its padlock, or of its trash): the block is unlocked and isolated again
      if (!prev && !teardown.on && !e.locked && ownLock(key)) setBlockMeta(key, { locked: false }, true);
      if (!teardown.on && !e.locked && !isLocked(key) && !s.isolated.includes(key)) queueMicrotask(() => {
        const st = useEditor.getState();
        if (st.entities[e.id] && !st.isolated.includes(key)) st.isolate([...st.isolated, key]);
      });
    },
    viewHide(e, hidden) {
      // the eye on a block's row, its Buildings or Plants, or on "Isolated blocks": hidden from the view only
      if (!isolation) return;
      if (e.id === BLOCKS_GROUP) isolation.allHidden = hidden;
      else if (e.kind === 'block') { if (hidden) isolation.view.set(String(e.data.key), 'all'); else isolation.view.delete(String(e.data.key)); }
      else if (e.data.expands === 'buildings') {
        const k = String(e.data.key);
        if (hidden) { if (isolation.view.get(k) !== 'all') isolation.view.set(k, 'buildings'); } else if (isolation.view.get(k) === 'buildings') isolation.view.delete(k);
      } else if (e.data.expands) hidePlants(String(e.data.key), hidden);
      isolation.set(useEditor.getState().isolated);
    },
    duplicable: () => false,
    // (a block's rows stay where isolation put them)
    canReparent: (e, parent) => e.kind !== 'block' || parent?.id === BLOCKS_GROUP,
  };
}

/** a delete of a block's row (or of "Isolated blocks") stops isolating it: what it holds is not touched */
export function blockRowsRemoved(ids: string[]): string[] {
  const s = useEditor.getState();
  const keys = new Set<string>();
  let all = false;
  const rest = ids.filter((id) => {
    if (id === BLOCKS_GROUP) { all = true; return false; }
    const e = s.entities[id];
    if (e?.kind === 'block') { keys.add(String(e.data.key)); return false; }
    return true;
  });
  if (all) s.showWholeCity();
  else if (keys.size) s.isolate(s.isolated.filter((k) => !keys.has(k)));
  return rest;
}
