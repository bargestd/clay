// Make's handles on the picture (Kobina, 25 Nov: "add gizmos where necessary for me to use in editing the shape of
// things (like collars) in 3 dimensions"): the garment in hand's lengths where they show on it (bespoke/handles.ts),
// dots to drag:
//   - green, a length (a sleeve's at its end, a hem's at its front, a leg's, a placket's at its foot);
//   - red, a width (a sleeve's at its upper arm and at its end, a placket's at its edge);
//   - blue, a height (a collar's stand at the front and at the back, a cuff's top, a waist's);
//   - yellow, a collar's tip: down for its point's length, across for its spread, both at once.
// A dot follows the cloth as it is drawn (the live cloth swings it): it rides the drawn garment's vertex nearest where
// it was made. A drag moves it along its way, its value shown beside the pointer, the garment made again at each pause
// (the sliders' 300 ms) and at once on release; the made garment's new handles replace these.
import * as THREE from 'three';
import type { HandleAxis, HandleTarget, MakeHandle } from '../../../human/wardrobe/bespoke/handles';
import type { HumanStage, StageTool } from '../stage';

/** a handle's value changed: each of its axes' targets and its value now; `done` on release */
export type HandleEdit = { target: HandleTarget; value: number }[];

const COLOURS: Record<MakeHandle['kind'], number> = { length: 0x4ddc7a, width: 0xff4d4d, height: 0x4d8dff, tip: 0xffd24d };
/** a press this near a dot takes it (css px) */
const REACH = 12;
/** the stub drawn from a dot along its way, m */
const STUB = 0.025;

interface Placed { h: MakeHandle; v: number; off: THREE.Vector3; now: THREE.Vector3 }

export class MakeGizmo implements StageTool {
  private readonly group = new THREE.Group();
  private placed: Placed[] = [];
  private mesh: THREE.Mesh | null = null;
  private dots: THREE.Points | null = null;
  /** the dots again, dim, where the body or the cloth hides them (a collar's back, the far sleeve) */
  private hidden: THREE.Points | null = null;
  private stubs: THREE.LineSegments | null = null;
  private drag: { p: Placed; plane: THREE.Plane; from: THREE.Vector3; values: number[] } | null = null;
  private readonly label: HTMLDivElement;
  /** a make came in during a drag: placed again on release (the dragged dot kept where the drag has it) */
  private pending = false;

  /** `state` the made garment's id and its handles; `change` a drag's values (as it goes, then `done`) */
  constructor(private readonly stage: HumanStage, private readonly state: () => { id: string | null; handles: MakeHandle[] },
    private readonly change: (edit: HandleEdit, done: boolean) => void) {
    this.group.name = 'make handles';
    this.group.renderOrder = 40;
    stage.overlay.add(this.group);
    this.label = document.createElement('div');
    Object.assign(this.label.style, {
      position: 'absolute', zIndex: '20', pointerEvents: 'none', display: 'none', padding: '3px 7px', borderRadius: '4px',
      font: '12px/1.35 system-ui, sans-serif', color: '#f4f4f2', background: 'rgba(24, 24, 26, 0.88)', whiteSpace: 'nowrap',
    } as CSSStyleDeclaration);
    // (beside the canvas, in its own stacking: a page's fixed layer was drawn under the canvas)
    (stage.canvas.parentElement ?? document.body).appendChild(this.label);
    this.update();
  }

  /** placed again from the state (a new make): each handle on the drawn garment's vertex nearest it as fitted */
  update(): void {
    if (this.drag) { this.pending = true; return; }
    this.pending = false;
    this.clear();
    const { id, handles } = this.state();
    const mesh = id ? (this.stage.garments.getObjectByName(`garment ${id}`) as THREE.Mesh | undefined) : undefined;
    if (!mesh || !handles.length) { this.stage.redraw(); return; }
    this.mesh = mesh;
    const rest = (mesh.geometry.getAttribute('artPos') ?? mesh.geometry.getAttribute('position')).array as ArrayLike<number>;
    const n = rest.length / 3;
    this.placed = handles.map((h) => {
      let v = 0, bd = Infinity;
      for (let i = 0; i < n; i++) {
        const dx = rest[3 * i] - h.at[0], dy = rest[3 * i + 1] - h.at[1], dz = rest[3 * i + 2] - h.at[2], d = dx * dx + dy * dy + dz * dz;
        if (d < bd) { bd = d; v = i; }
      }
      const off = new THREE.Vector3(h.at[0] - rest[3 * v], h.at[1] - rest[3 * v + 1], h.at[2] - rest[3 * v + 2]);
      return { h, v, off, now: new THREE.Vector3(...h.at) };
    });
    const k = this.placed.length;
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * k), 3));
    const col = new Float32Array(3 * k);
    this.placed.forEach((p, i) => new THREE.Color(COLOURS[p.h.kind]).toArray(col, 3 * i));
    dg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.dots = new THREE.Points(dg, new THREE.PointsMaterial({ size: 11, sizeAttenuation: false, vertexColors: true, depthTest: true, transparent: true }));
    this.hidden = new THREE.Points(dg, new THREE.PointsMaterial({ size: 9, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true, opacity: 0.35 }));
    const stubs = this.placed.reduce((a, p) => a + p.h.axes.length, 0);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * stubs), 3));
    const sc = new Float32Array(6 * stubs);
    let j = 0;
    for (const p of this.placed) for (let a = 0; a < p.h.axes.length; a++, j++) { const c = new THREE.Color(COLOURS[p.h.kind]); c.toArray(sc, 6 * j); c.toArray(sc, 6 * j + 3); }
    sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
    this.stubs = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.85 }));
    for (const o of [this.stubs, this.hidden, this.dots]) {
      o.renderOrder = 41;
      o.frustumCulled = false;
      this.group.add(o);
    }
    // (each frame, where the drawn garment is now: the live cloth moves it)
    this.hidden.onBeforeRender = () => this.follow();
    this.follow();
    this.stage.redraw();
  }

  /** the dots where the drawn garment carries them, a dragged one where its drag has put it */
  private follow(): void {
    if (!this.mesh || !this.dots || !this.stubs) return;
    const P = this.mesh.geometry.getAttribute('position').array as ArrayLike<number>;
    const D = this.dots.geometry.getAttribute('position') as THREE.BufferAttribute, S = this.stubs.geometry.getAttribute('position') as THREE.BufferAttribute;
    let j = 0;
    this.placed.forEach((p, i) => {
      p.now.set(P[3 * p.v], P[3 * p.v + 1], P[3 * p.v + 2]).add(p.off);
      const at = p.now.clone();
      if (this.drag?.p === p) p.h.axes.forEach((ax, a) => at.addScaledVector(dirOf(ax), (this.drag!.values[a] - ax.value) * ax.per));
      D.setXYZ(i, at.x, at.y, at.z);
      for (const ax of p.h.axes) {
        S.setXYZ(2 * j, at.x, at.y, at.z);
        const e = at.clone().addScaledVector(dirOf(ax), STUB);
        S.setXYZ(2 * j + 1, e.x, e.y, e.z);
        j++;
      }
    });
    D.needsUpdate = true;
    S.needsUpdate = true;
  }

  /** the dot under the pointer: of those within reach, the nearest the camera (a collar's front over its back) */
  private nearest(e: PointerEvent): Placed | null {
    const r = this.stage.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, eye = this.stage.camera.position;
    let best: Placed | null = null, bd = Infinity;
    for (const p of this.placed) {
      const s = this.stage.toScreen(p.now);
      if (Math.hypot(s.x - x, s.y - y) > REACH) continue;
      const d = p.now.distanceTo(eye);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  private show(p: Placed, values: number[], e: PointerEvent, hint: boolean): void {
    const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;
    this.label.textContent = p.h.axes.map((ax, a) => `${ax.label} ${cm(values[a])}`).join(' · ') + (hint ? (p.h.axes.length > 1 ? ': drag down and across' : ': drag along its line') : '');
    this.label.style.display = 'block';
    const o = (this.label.offsetParent ?? document.body).getBoundingClientRect();
    this.label.style.left = `${e.clientX - o.left + 14}px`;
    this.label.style.top = `${e.clientY - o.top + 12}px`;
  }

  down(e: PointerEvent, ray: THREE.Ray): boolean {
    const p = this.nearest(e);
    if (!p) return false;
    const n = this.stage.camera.getWorldDirection(new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p.now);
    const from = ray.intersectPlane(plane, new THREE.Vector3()) ?? p.now.clone();
    this.drag = { p, plane, from, values: p.h.axes.map((a) => a.value) };
    this.stage.canvas.style.cursor = 'grabbing';
    this.show(p, this.drag.values, e, false);
    return true;
  }

  move(e: PointerEvent, ray: THREE.Ray): void {
    const d = this.drag;
    if (!d) return;
    const to = ray.intersectPlane(d.plane, new THREE.Vector3());
    if (!to) return;
    // (the pointer's move on the plane facing the camera, split along the handle's ways as they look from here)
    const D = to.sub(d.from), n = d.plane.normal;
    const ways = d.p.h.axes.map((ax) => { const w = dirOf(ax); return w.sub(n.clone().multiplyScalar(w.dot(n))); });
    let t: number[];
    if (ways.length === 1) {
      const w = ways[0], ww = w.dot(w);
      t = [ww > 0.04 ? D.dot(w) / ww : 0];
    } else {
      const [a, b] = ways, aa = a.dot(a), ab = a.dot(b), bb = b.dot(b), det = aa * bb - ab * ab;
      t = Math.abs(det) > 1e-4 ? [(bb * D.dot(a) - ab * D.dot(b)) / det, (aa * D.dot(b) - ab * D.dot(a)) / det] : [D.dot(a) / Math.max(aa, 1e-6), 0];
    }
    d.values = d.p.h.axes.map((ax, k) => Math.round(Math.min(ax.max, Math.max(ax.min, ax.value + t[k] / ax.per)) * 1000) / 1000);
    this.show(d.p, d.values, e, false);
    this.stage.redraw();
    const edit = this.edited(d);
    if (edit.length) this.change(edit, false);
  }

  /** a drag's values that differ from the made ones (a tip dragged straight down leaves its spread as it was) */
  private edited(d: NonNullable<MakeGizmo['drag']>): HandleEdit {
    return d.p.h.axes.flatMap((ax, k) => (d.values[k] !== ax.value ? [{ target: ax.target, value: d.values[k] }] : []));
  }

  up(): void {
    const d = this.drag;
    this.drag = null;
    this.stage.canvas.style.cursor = '';
    this.label.style.display = 'none';
    if (!d) return;
    const edit = this.edited(d);
    if (edit.length) this.change(edit, true);
    if (this.pending) this.update();
    this.stage.redraw();
  }

  hover(ray: THREE.Ray | null, e?: PointerEvent): void {
    if (this.drag) return;
    const p = ray && e ? this.nearest(e) : null;
    this.stage.canvas.style.cursor = p ? 'grab' : '';
    if (p && e) this.show(p, p.h.axes.map((a) => a.value), e, true);
    else this.label.style.display = 'none';
  }

  private clear(): void {
    for (const o of [this.dots, this.stubs]) if (o) { this.group.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    if (this.hidden) { this.group.remove(this.hidden); (this.hidden.material as THREE.Material).dispose(); }
    this.dots = this.stubs = this.hidden = null;
    this.mesh = null;
    this.placed = [];
  }

  dispose(): void {
    this.clear();
    this.stage.overlay.remove(this.group);
    this.label.remove();
    this.stage.canvas.style.cursor = '';
    this.stage.redraw();
  }
}

const dirOf = (ax: HandleAxis) => new THREE.Vector3(ax.dir[0], ax.dir[1], ax.dir[2]);
