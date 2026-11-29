import * as THREE from 'three';
import type { BrushOp, BrushTool, CardOp, GroomOp, GuideLines, RazorOp } from '../hair/groom';
import type { Vec3 } from '../hair/style';
import { raycastMeshes, traceHead } from './picking';

export type GroomTool = 'orbit' | BrushTool | 'select' | 'razor';

/** The card being edited: identified by root and layer, located in the latest guide lines. */
export interface CardSelection {
  root: Vec3;
  layer: number;
  index: number;
  /** Current strand points (xyz, root first). */
  points: Float32Array;
  length: number;
  baseLength: number;
  width: number;
  roll: number;
}

const HANDLES = 6;

/**
 * Grooming tools on the hair:
 *  - brushes (comb, lift, length, smooth, clump, width, erase) emit spatial edits along
 *    the stroke; Shift inverts (flatten, trim, spread, thin, restore). The brush reaches
 *    `depth` metres into the hair along the view direction, so it grooms inner layers too.
 *  - select picks a single card: its strand shows with handles to drag, and the panel
 *    edits its width, roll and length.
 * Edits leave through `emit`; the caller stores them and regenerates.
 */
export class GroomEditor {
  readonly group = new THREE.Group();
  tool: GroomTool = 'orbit';
  radius = 0.014;
  strength = 0.6;
  depth = 0.03;
  mirror = true;
  /** Width of a razor line (m). */
  razorWidth = 0.0015;
  emit: (ops: GroomOp[], stroke: number) => void = () => {};
  onSelect: (sel: CardSelection | null) => void = () => {};
  newStroke: () => number = () => 0;
  newId: () => number = () => 0;

  private lines: GuideLines | null = null;
  private selection: CardSelection | null = null;
  private stroke = 0;
  private last: THREE.Vector3 | null = null;
  private plane = new THREE.Plane();
  private dragHandle = -1;
  private dragStart: Float32Array | null = null;
  private razor: THREE.Vector3[] | null = null;
  private readonly razorLine: THREE.Line;
  private readonly cursor: THREE.Mesh;
  private readonly selLine: THREE.Line;
  private readonly selHandles: THREE.Mesh[] = [];
  private readonly matHandle = new THREE.MeshBasicMaterial({ color: 0x4fd6ff, depthTest: false, transparent: true });
  private readonly matHot = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });

  constructor(
    private readonly camera: THREE.Camera,
    /** Hair meshes to brush on (the current LOD); the head is used where there is no hair. */
    private readonly hairTargets: () => THREE.Object3D[],
  ) {
    this.group.name = 'groom-editor';
    const ring = new THREE.RingGeometry(0.94, 1, 48);
    this.cursor = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide }));
    this.cursor.renderOrder = 20;
    this.cursor.visible = false;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), this.cursor.material);
    this.cursor.add(dot);
    this.group.add(this.cursor);
    this.selLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x4fd6ff, depthTest: false, transparent: true }));
    this.selLine.renderOrder = 21;
    this.selLine.visible = false;
    this.group.add(this.selLine);
    this.razorLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff6a4d, depthTest: false, transparent: true }));
    this.razorLine.renderOrder = 23;
    this.razorLine.visible = false;
    this.razorLine.frustumCulled = false;
    this.group.add(this.razorLine);
    const hg = new THREE.SphereGeometry(0.0018, 12, 8);
    for (let i = 0; i < HANDLES; i++) {
      const h = new THREE.Mesh(hg, this.matHandle);
      h.renderOrder = 22;
      h.visible = false;
      h.add(new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), new THREE.MeshBasicMaterial({ visible: false })));
      this.selHandles.push(h);
      this.group.add(h);
    }
  }

  setTool(tool: GroomTool) {
    this.tool = tool;
    this.cursor.visible = false;
    if (tool !== 'select') this.select(null);
  }

  get isBrush(): boolean {
    return this.tool !== 'orbit' && this.tool !== 'select' && this.tool !== 'razor';
  }

  /** New guides from the generator: keep the selection on the same card. */
  setLines(lines: GuideLines) {
    this.lines = lines;
    if (this.selection && this.dragHandle < 0) {
      const i = this.findCard(this.selection.root, this.selection.layer);
      this.select(i);
    }
  }

  get selected(): CardSelection | null {
    return this.selection;
  }

  // ----- picking

  private pick(ray: THREE.Ray): THREE.Vector3 | null {
    return raycastMeshes(ray, this.hairTargets()) ?? traceHead(ray.origin, ray.direction);
  }

  private viewDir(): THREE.Vector3 {
    return this.camera.getWorldDirection(new THREE.Vector3());
  }

  private findCard(root: Vec3, layer: number): number | null {
    const L = this.lines;
    if (!L) return null;
    let best: number | null = null, bestD = 0.0015;
    for (let i = 0; i < L.layers.length; i++) {
      if (L.layers[i] !== layer || L.hidden[i]) continue;
      const d = Math.hypot(L.roots[i * 3] - root[0], L.roots[i * 3 + 1] - root[1], L.roots[i * 3 + 2] - root[2]);
      if (d < bestD) [best, bestD] = [i, d];
    }
    return best;
  }

  /** The visible guide passing closest to a point (within 8 mm). */
  private nearestGuide(p: THREE.Vector3): number | null {
    const L = this.lines;
    if (!L) return null;
    let best: number | null = null, bestD = 0.008 ** 2;
    const P = L.points;
    for (let g = 0; g < L.layers.length; g++) {
      if (L.hidden[g]) continue;
      for (let k = L.offsets[g]; k < L.offsets[g + 1] - 1; k++) {
        // Distance to segment k..k+1.
        const ax = P[k * 3], ay = P[k * 3 + 1], az = P[k * 3 + 2];
        const bx = P[k * 3 + 3] - ax, by = P[k * 3 + 4] - ay, bz = P[k * 3 + 5] - az;
        const px = p.x - ax, py = p.y - ay, pz = p.z - az;
        const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)));
        const d = (px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2;
        if (d < bestD) [best, bestD] = [g, d];
      }
    }
    return best;
  }

  // ----- selection

  select(index: number | null) {
    const L = this.lines;
    if (index === null || !L) {
      this.selection = null;
      this.selLine.visible = false;
      for (const h of this.selHandles) h.visible = false;
      this.onSelect(null);
      return;
    }
    const points = L.points.slice(L.offsets[index] * 3, L.offsets[index + 1] * 3);
    this.selection = {
      root: [L.roots[index * 3], L.roots[index * 3 + 1], L.roots[index * 3 + 2]],
      layer: L.layers[index],
      index,
      points,
      length: polyLength(points),
      baseLength: L.baseLengths[index],
      width: L.widths[index],
      roll: L.rolls[index],
    };
    this.showSelection();
    this.onSelect(this.selection);
  }

  private handleIndex(h: number, count: number): number {
    return Math.round(((h + 1) / HANDLES) * (count - 1));
  }

  private showSelection() {
    const s = this.selection;
    if (!s) return;
    this.selLine.geometry.dispose();
    this.selLine.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(s.points.slice(), 3));
    this.selLine.visible = true;
    const n = s.points.length / 3;
    this.selHandles.forEach((h, i) => {
      const k = this.handleIndex(i, n);
      h.position.set(s.points[k * 3], s.points[k * 3 + 1], s.points[k * 3 + 2]);
      h.visible = true;
    });
  }

  private hitSelHandle(ray: THREE.Ray): number {
    if (!this.selection) return -1;
    const p = raycastMeshes(ray, this.selHandles.map((h) => h.children[0]));
    if (!p) return -1;
    let best = -1, bestD = Infinity;
    this.selHandles.forEach((h, i) => {
      const d = h.position.distanceTo(p);
      if (d < bestD) [best, bestD] = [i, d];
    });
    return best;
  }

  /** Card edit for the selection (width, roll, length, hidden, or a new shape). */
  editCard(change: Omit<CardOp, 'kind' | 'id' | 'stroke' | 'root' | 'layer'>, stroke: number) {
    const s = this.selection;
    if (!s) return;
    const op: CardOp = { kind: 'card', id: this.newId(), stroke, root: s.root, layer: s.layer, ...change };
    if (change.width !== undefined) s.width = change.width;
    if (change.roll !== undefined) s.roll = change.roll;
    this.emit([op], stroke);
    if (change.hidden) this.select(null);
  }

  // ----- pointer

  hover(ray: THREE.Ray | null) {
    if (!ray || !this.isBrush) {
      this.cursor.visible = false;
      if (this.tool === 'select' && ray && this.dragHandle < 0) {
        const h = this.hitSelHandle(ray);
        this.selHandles.forEach((m, i) => (m.material = i === h ? this.matHot : this.matHandle));
      }
      return;
    }
    const hit = this.pick(ray);
    this.placeCursor(hit);
  }

  private placeCursor(hit: THREE.Vector3 | null) {
    this.cursor.visible = !!hit;
    if (!hit) return;
    this.cursor.position.copy(hit);
    this.cursor.quaternion.copy(this.camera.quaternion);
    this.cursor.scale.setScalar(this.radius);
  }

  pointerDown(ray: THREE.Ray, e: PointerEvent): boolean {
    if (this.tool === 'orbit') return false;
    if (this.tool === 'razor') {
      // The line is drawn on the scalp itself, through whatever hair is in the way.
      const hit = traceHead(ray.origin, ray.direction);
      if (!hit) return false;
      this.razor = [hit];
      this.stroke = this.newStroke();
      this.showRazor();
      return true;
    }
    if (this.tool === 'select') {
      const h = this.hitSelHandle(ray);
      if (h >= 0 && this.selection) {
        this.dragHandle = h;
        this.dragStart = this.selection.points.slice();
        this.stroke = this.newStroke();
        const k = this.handleIndex(h, this.selection.points.length / 3);
        const p = new THREE.Vector3(this.dragStart[k * 3], this.dragStart[k * 3 + 1], this.dragStart[k * 3 + 2]);
        this.plane.setFromNormalAndCoplanarPoint(this.viewDir(), p);
        return true;
      }
      const hit = this.pick(ray);
      if (!hit) return false;
      this.select(this.nearestGuide(hit));
      return true;
    }
    const hit = this.pick(ray);
    if (!hit) return false;
    this.stroke = this.newStroke();
    this.last = hit.clone();
    this.plane.setFromNormalAndCoplanarPoint(this.viewDir(), hit);
    if (this.tool !== 'comb') this.dab(hit, e.shiftKey);
    this.placeCursor(hit);
    return true;
  }

  pointerMove(ray: THREE.Ray, e: PointerEvent) {
    if (this.tool === 'razor') {
      if (!this.razor) return;
      const hit = traceHead(ray.origin, ray.direction);
      // Shift draws a straight line from the first point.
      if (hit && e.shiftKey) this.razor.length = 1;
      if (hit && hit.distanceTo(this.razor[this.razor.length - 1]) > 0.002) {
        this.razor.push(hit);
        this.showRazor();
      }
      return;
    }
    if (this.tool === 'select') {
      if (this.dragHandle >= 0) this.dragSelection(ray);
      return;
    }
    if (!this.last) return;
    if (this.tool === 'comb') {
      const p = ray.intersectPlane(this.plane, new THREE.Vector3());
      if (!p) return;
      const d = p.clone().sub(this.last);
      if (d.length() < 0.0008) return;
      this.emitBrush(this.last, e.shiftKey, [d.x, d.y, d.z]);
      this.last.copy(p);
      this.placeCursor(p);
      return;
    }
    const hit = this.pick(ray) ?? ray.intersectPlane(this.plane, new THREE.Vector3());
    if (!hit) return;
    this.placeCursor(hit);
    if (hit.distanceTo(this.last) < this.radius * 0.3) return;
    this.last.copy(hit);
    this.dab(hit, e.shiftKey);
  }

  pointerUp() {
    if (this.razor) {
      const pts = this.razor;
      this.razor = null;
      this.razorLine.visible = false;
      if (pts.length >= 2) {
        const dense = this.onScalp(pts);
        const op: RazorOp = { kind: 'razor', id: this.newId(), stroke: this.stroke, points: dense, width: this.razorWidth };
        const ops: GroomOp[] = [op];
        if (this.mirror && dense.some((v, i) => i % 3 === 0 && Math.abs(v) > 0.004)) {
          ops.push({ ...op, id: this.newId(), points: dense.map((v, i) => (i % 3 === 0 ? -v : v)) });
        }
        this.emit(ops, this.stroke);
      }
      return;
    }
    this.last = null;
    if (this.dragHandle >= 0) {
      this.dragHandle = -1;
      this.dragStart = null;
      if (this.lines && this.selection) this.setLines(this.lines);
    }
  }

  private showRazor() {
    const pts = this.razor ?? [];
    this.razorLine.geometry.dispose();
    this.razorLine.geometry = new THREE.BufferGeometry().setFromPoints(pts.length > 1 ? pts : [pts[0], pts[0]]);
    this.razorLine.visible = pts.length > 0;
  }

  /** Lay a drawn line onto the scalp: points every 2 mm, each dropped onto the head along its normal. */
  private onScalp(pts: THREE.Vector3[]): number[] {
    const out: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.002));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const p = a.clone().lerp(b, k / n);
        // A straight chord dips inside a curved head: walk back out to the surface.
        const dir = p.clone().sub(new THREE.Vector3(0, -0.01, 0)).normalize();
        const hit = traceHead(p.clone().addScaledVector(dir, 0.05), dir.clone().negate(), 0.12) ?? p;
        out.push(hit.x, hit.y, hit.z);
      }
    }
    return out;
  }

  private dab(at: THREE.Vector3, invert: boolean) {
    this.emitBrush(at, invert);
  }

  private emitBrush(at: THREE.Vector3, invert: boolean, d?: Vec3) {
    const tool = this.tool as BrushTool;
    const a = this.viewDir();
    const sign = invert ? -1 : 1;
    const s = tool === 'erase' ? sign : tool === 'comb' ? this.strength : this.strength * sign;
    const op: BrushOp = {
      kind: 'brush', id: this.newId(), stroke: this.stroke, tool,
      c: [at.x, at.y, at.z], a: [a.x, a.y, a.z], r: this.radius, depth: this.depth, s, d,
    };
    const ops: GroomOp[] = [op];
    if (this.mirror && Math.abs(at.x) > this.radius * 0.5) {
      ops.push({ ...op, id: this.newId(), c: [-at.x, at.y, at.z], a: [-a.x, a.y, a.z], d: d ? [-d[0], d[1], d[2]] : undefined });
    }
    this.emit(ops, this.stroke);
  }

  /** Drag one handle of the selected strand: points before it bend smoothly, points after it follow. */
  private dragSelection(ray: THREE.Ray) {
    const s = this.selection, start = this.dragStart;
    if (!s || !start) return;
    const p = ray.intersectPlane(this.plane, new THREE.Vector3());
    if (!p) return;
    const n = start.length / 3;
    const k = this.handleIndex(this.dragHandle, n);
    const d = [p.x - start[k * 3], p.y - start[k * 3 + 1], p.z - start[k * 3 + 2]];
    for (let j = 1; j < n; j++) {
      const t = j >= k ? 1 : j / k;
      const w = t * t * (3 - 2 * t);
      for (let a = 0; a < 3; a++) s.points[j * 3 + a] = start[j * 3 + a] + d[a] * w;
    }
    this.showSelection();
    this.editCard({ points: Array.from(s.points) }, this.stroke);
  }
}

function polyLength(p: Float32Array): number {
  let l = 0;
  for (let i = 3; i < p.length; i += 3) l += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]);
  return l;
}
