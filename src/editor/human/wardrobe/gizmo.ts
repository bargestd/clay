// The rings' gizmo on the picture (Kobina, 21 Nov: "add gizmos so some of these edits can be done in canvas area"; 28 Nov
// 2026: "the editing gizmos aren't the ones used in clay. pls reuse code. also to ensure UX consistency"): the ring the
// Wardrobe edits drawn where it stands on the fitted garment, as its edit moves it, and Clay's own gizmo on it
// (@clay/editor/gizmo makeGizmo: three's TransformControls in the ring's own axes, the editor's size, the yellow cube for
// all three ways at once), as Clay's People window puts it on the main character's rings (Clay's
// src/editor/heroRingsView.ts: the helper at the ring's middle as edited, turned and stretched as it is, standing in
// its garment's whole; what the gizmo did read back as the ring's numbers, the same maths):
//   - Move: the ring moved (its height along its axis, across and forward);
//   - Turn: tilted (red), turned about its own axis (green), rolled (blue);
//   - Stretch: its width (red) or depth (blue) alone, a whole garment's length (green; a ring has none, as in Clay's);
//     the yellow cube its size.
// A pair (both legs' openings, both cuffs) shows both rings, the gizmo on one (a click on the other's ring takes it
// there, and it stays on that side through a change of tool); its width, depth, size and height are the pair's, so a drag on either moves both; its place and turn are each
// ring's own. A drag shows as it goes (a fit a frame) and is kept on release, one undo step. The rings stand on the
// fitted rest: posed, the picture's garment is elsewhere (the Wardrobe's rings are edited at rest).
import * as THREE from 'three';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { gizmoMode, makeGizmo, toolCursor } from '../../gizmo';
import type { GarmentRingEdit } from '../../../human/contract';
import { RING_REST, ringAffine, type RingPlace } from '../../../human/wardrobe/runtime/cloth';
import type { HumanStage, StageTool } from '../stage';

export interface GizmoState { places: RingPlace[]; edits: Record<string, GarmentRingEdit> }
/** the gizmo's tools: Clay's transform tools' (@clay/editor/gizmo TRANSFORM_TOOLS) */
export type RingTool = 'move' | 'rotate' | 'scale';

/** the ring the gizmo is on, Clay's picked orange; the pair's other, its cyan (heroRingsView.ts) */
const ON = 0xff7a1a, OFF = 0x35d6ff;
/** a press this near the pair's other ring takes the gizmo there (css px) */
const REACH = 12;
/** the pair's shared fields: height, size, width, depth */
const SHARED = [0, 6, 7, 8];
/** a right side's frame mirrored (x → −x): its turn as a proper one */
const D = new THREE.Matrix4().makeScale(-1, 1, 1);
const r2d = 180 / Math.PI, d2r = Math.PI / 180;
/** the side of a pair the gizmo was last on (by the pair's names): a tool changed keeps it there */
const sideOf = new Map<string, string>();

const edit = (e: GarmentRingEdit | undefined): GarmentRingEdit => [...(e ?? RING_REST)].map((x, i) => x ?? (i >= 6 ? 1 : 0)) as GarmentRingEdit;
const round = (v: number, k: number) => Math.round(v * k) / k;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** a 3×4 affine (rows, as ringAffine makes it) as a matrix */
const affine = (A: Float64Array, out = new THREE.Matrix4()) => out.set(A[0], A[1], A[2], A[3], A[4], A[5], A[6], A[7], A[8], A[9], A[10], A[11], 0, 0, 0, 1);

/** a ring's frame as a turn (u, n, w its columns; a right side's mirrored, as the proper turn with u the other way):
 *  whether it was mirrored */
function frameOf(p: RingPlace, out: THREE.Matrix4): boolean {
  const f = p.frame;
  out.set(f[0], f[3], f[6], 0, f[1], f[4], f[7], 0, f[2], f[5], f[8], 0, 0, 0, 0, 1);
  const flip = out.determinant() < 0;
  if (flip) out.multiply(D);
  return flip;
}

export class RingGizmo implements StageTool {
  private readonly group = new THREE.Group();
  /** the helper's room: the ring's garment's whole (none for the whole) */
  private readonly space = new THREE.Object3D();
  private readonly helper = new THREE.Object3D();
  private readonly tc: TransformControls;
  /** the ring the gizmo is on (one of `rings`) */
  private at: string;
  private now: GizmoState | null = null;
  /** a drag's start: the state, and the ring's edit then */
  private drag: { start: GizmoState; e0: GarmentRingEdit; edits: Record<string, GarmentRingEdit> } | null = null;
  private axis: string | null = null;

  /** `rings` the ring names edited (two for a pair); `state` where they stand and their edits now; `live` a drag's
   *  edits as it goes; `commit` them on release */
  constructor(private readonly stage: HumanStage, private readonly rings: string[], private readonly tool: RingTool, private readonly state: () => GizmoState | null,
    private readonly live: (edits: Record<string, GarmentRingEdit>) => void, private readonly commit: (edits: Record<string, GarmentRingEdit>, what: string) => void) {
    const was = sideOf.get(rings.join('+'));
    this.at = was && rings.includes(was) ? was : rings[0];
    this.group.name = 'wardrobe rings';
    this.group.renderOrder = 40;
    this.space.matrixAutoUpdate = false;
    this.space.add(this.helper);
    stage.overlay.add(this.group, this.space);
    const tc = (this.tc = makeGizmo(stage.camera, stage.canvas));
    tc.setMode(gizmoMode(tool) ?? 'translate');
    stage.overlay.add(tc.getHelper());
    tc.addEventListener('change', this.changed);
    tc.addEventListener('objectChange', this.moved);
    tc.addEventListener('dragging-changed', this.dragging);
    this.update();
  }

  private readonly changed = () => this.stage.redraw();

  /** drawn again from the state (an edit from the panel, a refit), the gizmo on its ring */
  update(st = this.state()): void {
    this.now = st;
    this.draw(st);
    this.place();
  }

  /** the rings as their edits and their garment's whole put them: the gizmo's orange, the pair's other cyan */
  private draw(st: GizmoState | null): void {
    for (const c of [...this.group.children]) { this.group.remove(c); (c as THREE.Mesh).geometry?.dispose(); ((c as THREE.Mesh).material as THREE.Material)?.dispose(); }
    if (!st) { this.stage.redraw(); return; }
    const whole = st.places.find((p) => p.name === 'whole');
    const W = whole ? affine(ringAffine(whole, edit(st.edits.whole))) : null;
    for (const name of this.rings) {
      const p = st.places.find((x) => x.name === name);
      if (!p) continue;
      const A = affine(ringAffine(p, edit(st.edits[name])));
      if (name !== 'whole' && W) A.premultiply(W);
      const f = p.frame, [ru, rw] = p.radii, pts: THREE.Vector3[] = [];
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * 2 * Math.PI, cu = ru * Math.cos(a), sw = rw * Math.sin(a);
        pts.push(new THREE.Vector3(p.centre[0] + f[0] * cu + f[6] * sw, p.centre[1] + f[1] * cu + f[7] * sw, p.centre[2] + f[2] * cu + f[8] * sw).applyMatrix4(A));
      }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.0035, 6, true),
        new THREE.MeshBasicMaterial({ color: name === this.at ? ON : OFF, depthTest: false, transparent: true, opacity: name === this.at ? 1 : 0.85 }));
      tube.renderOrder = 40;
      tube.frustumCulled = false;
      tube.userData = { ring: name, pts };
      this.group.add(tube);
    }
    this.stage.redraw();
  }

  /** the helper the gizmo holds: at the ring's middle as edited, turned as it is, stretched as it is (a whole's length
   *  too), in its garment's whole (heroRingsView.ts place) */
  private place(): void {
    const st = this.now, p = st?.places.find((x) => x.name === this.at);
    if (!st || !p) { this.tc.detach(); this.tc.enabled = false; this.stage.redraw(); return; }
    if (this.tc.dragging) return;
    const whole = this.at === 'whole' ? undefined : st.places.find((x) => x.name === 'whole');
    if (whole) affine(ringAffine(whole, edit(st.edits.whole)), this.space.matrix); else this.space.matrix.identity();
    this.space.updateMatrixWorld(true);
    const e = edit(st.edits[this.at]), F = new THREE.Matrix4(), flip = frameOf(p, F);
    const d = new THREE.Vector3(flip ? -e[1] : e[1], e[0], e[2]).applyMatrix4(F).add(new THREE.Vector3().fromArray(p.centre));
    const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(e[3] * d2r, e[4] * d2r, e[5] * d2r, 'XYZ'));
    if (flip) R.premultiply(D).multiply(D);
    this.helper.position.copy(d);
    this.helper.quaternion.setFromRotationMatrix(F.multiply(R));
    this.helper.scale.set(e[7], p.box ? e[9] ?? 1 : 1, e[8]);
    this.space.updateMatrixWorld(true);
    if (this.tc.object !== this.helper) this.tc.attach(this.helper);
    this.tc.enabled = true;
    this.tc.getHelper().visible = true;
    this.stage.redraw();
  }

  /** what the gizmo has done to the ring, as its numbers (heroRingsView.ts read; the yellow cube its size) */
  private read(p: RingPlace, e0: GarmentRingEdit): GarmentRingEdit {
    const F = new THREE.Matrix4(), flip = frameOf(p, F), Ft = F.clone().transpose();
    const d = this.helper.position.clone().sub(new THREE.Vector3().fromArray(p.centre)).applyMatrix4(Ft);
    const R = Ft.multiply(new THREE.Matrix4().makeRotationFromQuaternion(this.helper.quaternion));
    if (flip) R.premultiply(D).multiply(D);
    const eu = new THREE.Euler().setFromRotationMatrix(R, 'XYZ'), s = this.helper.scale;
    const out = [round(d.y, 1e4), round(flip ? -d.x : d.x, 1e4), round(d.z, 1e4), round(eu.x * r2d, 10), round(eu.y * r2d, 10), round(eu.z * r2d, 10),
      e0[6], e0[7], e0[8], ...(e0.length > 9 ? [e0[9]] : [])] as GarmentRingEdit;
    if (this.tc.mode === 'scale') {
      if (this.tc.axis === 'XYZ') out[6] = round(clamp(e0[6] * (s.x / Math.max(1e-6, e0[7])), 0.3, 3), 1e3);
      else {
        out[7] = round(clamp(s.x, 0.3, 3), 1e3);
        out[8] = round(clamp(s.z, 0.3, 3), 1e3);
        if (p.box) out[9] = round(clamp(s.y, 0.3, 3), 1e3);
      }
    }
    return out;
  }

  /** a drag begun (the state then) or let go (kept, one undo step) */
  private readonly dragging = (ev: { value: unknown }) => {
    const st = this.now;
    if (ev.value) {
      this.drag = st ? { start: { places: st.places, edits: { ...st.edits } }, e0: edit(st.edits[this.at]), edits: st.edits } : null;
      return;
    }
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    const what = this.tool === 'move' ? 'moved' : this.tool === 'rotate' ? 'turned' : 'stretched';
    if (JSON.stringify(d.edits) !== JSON.stringify(d.start.edits)) this.commit(d.edits, what);
    this.place();
  };

  /** the helper moved by a drag: the ring's edit as it goes, a pair's shared fields on its other ring too */
  private readonly moved = () => {
    const d = this.drag, p = d?.start.places.find((x) => x.name === this.at);
    if (!d || !p) return;
    const e1 = this.read(p, d.e0);
    const edits = { ...d.start.edits, [this.at]: e1 };
    for (const other of this.rings) if (other !== this.at && other !== 'whole') { const o = edit(edits[other]); for (const i of SHARED) o[i] = e1[i]; edits[other] = o; }
    d.edits = edits;
    this.now = { places: d.start.places, edits };
    this.draw(this.now);
    this.live(edits);
  };

  /** the pair's other ring under the pointer (its drawn loop within REACH px) */
  private other(e: PointerEvent): string | null {
    const r = this.stage.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    for (const t of this.group.children) {
      const { ring, pts } = t.userData as { ring: string; pts: THREE.Vector3[] };
      if (ring === this.at) continue;
      if (pts.some((v) => { const s = this.stage.toScreen(v); return Math.hypot(s.x - x, s.y - y) < REACH; })) return ring;
    }
    return null;
  }

  down(e: PointerEvent): boolean {
    if (this.tc.enabled && (this.tc.dragging || this.tc.axis !== null)) return true;
    const o = this.other(e);
    if (!o) return false;
    this.at = o;
    sideOf.set(this.rings.join('+'), o);
    this.update(this.now);
    return true;
  }
  move(): void { /* (three's own drag) */ }
  up(): void { /* (three's own release: dragging-changed) */ }

  hover(ray: THREE.Ray | null, e?: PointerEvent): void {
    // (the tool's own cursor, as Clay's views show it; a pointer over the pair's other ring, a hand to take it)
    this.stage.canvas.style.cursor = ray && e && this.tc.axis === null && this.other(e) ? 'pointer' : toolCursor(this.tool);
    if (this.tc.axis !== this.axis) { this.axis = this.tc.axis; this.stage.redraw(); }
  }

  dispose(): void {
    this.tc.removeEventListener('change', this.changed);
    this.tc.removeEventListener('objectChange', this.moved);
    this.tc.removeEventListener('dragging-changed', this.dragging);
    this.tc.detach();
    this.draw(null);
    this.stage.overlay.remove(this.group, this.space, this.tc.getHelper());
    this.tc.dispose();
    this.stage.canvas.style.cursor = '';
    this.stage.redraw();
  }
}
