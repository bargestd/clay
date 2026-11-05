// The main character's clothes' rings in the People window (Kobina, 31 Oct 2026: "when I select the hero in the people
// editor, show me rings around his clothing for sizing the clothing in those areas ... add a control (or tool + gizmo)
// for setting the height ... rotation ... general scaling ... positioning around the human"): each ring a thin tube
// round his garment in his rest pose, moved by its edit exactly as the garment's vertices are (src/npc/heroRings.ts
// ringFinal), the picked one bright; a click picks one; the editor's gizmo (src/editor/gizmo.ts) on the picked one
// moves, turns or stretches it, and what it did is read back as the ring's numbers. A garment picked whole shows its
// rings bright and the box they stand in, and the gizmo moves, turns or sizes all of it; a ring's gizmo stands in its
// garment's whole, so it moves as the ring does. The picked ones, their box and the gizmo always show; the others only
// with `showAll` (Kobina: the gizmo hidden with the rings "doesn't make sense"); the one under the pointer lights up.
// Editor only.
import * as THREE from 'three';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { heroOff, heroRings, heroWholes, ringDef, ringEdit, ringFinal, ringMatrix, wholeOf, type HeroRing, type RingEdit } from '../npc/heroRings';
import { makeGizmo } from './gizmo';

/** a ring's ellipse in its rest place, round its frame's u and w */
class RingCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private readonly r: HeroRing) { super(); }
  override getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    const f = this.r.frame, a = t * Math.PI * 2, cu = Math.cos(a) * this.r.radii[0], sw = Math.sin(a) * this.r.radii[1];
    return out.set(this.r.centre[0] + f[0] * cu + f[6] * sw, this.r.centre[1] + f[1] * cu + f[7] * sw, this.r.centre[2] + f[2] * cu + f[8] * sw);
  }
}

// (the picked orange; the garment's others cyan, the other garments' a deeper blue (Kobina, 1 Nov 2026: the grey "is not
// very visible ... a shade of blue/cyan"); under the pointer, a lighter orange)
const ON = new THREE.Color(0xff7a1a), OFF = new THREE.Color(0x35d6ff), DIM = new THREE.Color(0x3d7fe0), HOVER = new THREE.Color(0xffc48a);
const D = new THREE.Matrix4().makeScale(-1, 1, 1);

export class HeroRingsView {
  readonly group = new THREE.Group();
  private readonly tubes = new Map<string, THREE.Mesh>();
  /** a wider tube round each, not drawn, that a click hits (the drawn one is a few pixels across) */
  private readonly hits = new Map<string, THREE.Mesh>();
  private readonly hitMat = new THREE.MeshBasicMaterial({ visible: false });
  /** each whole's box (one cube's edges, sized and placed by its matrix) */
  private readonly boxes = new Map<string, THREE.LineSegments>();
  private readonly boxGeom = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  private readonly boxMat = new THREE.LineBasicMaterial({ color: ON, depthTest: false, transparent: true, opacity: 0.9 });
  /** the helper's room: the picked ring's garment's whole (nothing for a whole) */
  private readonly space = new THREE.Object3D();
  private readonly helper = new THREE.Object3D();
  readonly gizmo: TransformControls;
  /** the rings picked (a pair's two sides together), and the garment whose rings are bright */
  picked: string[] = [];
  garment = 'pants';
  /** every ring shown (off: the picked ones alone) */
  showAll = true;
  /** the ring under the pointer */
  hover: string | null = null;
  private readonly m = new THREE.Matrix4();
  private readonly ray = new THREE.Raycaster();

  constructor(private readonly scene: THREE.Scene, camera: THREE.Camera, dom: HTMLElement) {
    this.group.renderOrder = 20;
    this.group.visible = false;
    this.space.matrixAutoUpdate = false;
    this.space.add(this.helper);
    scene.add(this.group, this.space);
    this.gizmo = makeGizmo(camera, dom);
    scene.add(this.gizmo.getHelper());
  }

  /** the tubes, once the rings are known (his model loaded), and again when they are others (he changed shirts: a
   *  shirt's rings are its own) */
  private built = '';
  build(): void {
    const key = [...heroRings(), ...heroWholes()].map((r) => r.id).join(',');
    if (key === this.built) return;
    this.built = key;
    for (const t of [...this.tubes.values(), ...this.hits.values()]) { this.group.remove(t); t.geometry.dispose(); }
    for (const t of this.tubes.values()) (t.material as THREE.Material).dispose();
    for (const b of this.boxes.values()) this.group.remove(b);
    this.tubes.clear(); this.hits.clear(); this.boxes.clear();
    for (const r of heroRings()) {
      const curve = new RingCurve(r);
      const g = new THREE.TubeGeometry(curve, 72, 0.0035, 6, true);
      const mat = new THREE.MeshBasicMaterial({ color: OFF, depthTest: false, transparent: true, opacity: 0.85 });
      const t = new THREE.Mesh(g, mat);
      t.matrixAutoUpdate = false;
      t.renderOrder = 20;
      t.userData.ring = r.id;
      this.group.add(t);
      this.tubes.set(r.id, t);
      const h = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.016, 5, true), this.hitMat);
      h.matrixAutoUpdate = false;
      h.userData.ring = r.id;
      this.group.add(h);
      this.hits.set(r.id, h);
    }
    for (const w of heroWholes()) {
      const b = new THREE.LineSegments(this.boxGeom, this.boxMat);
      b.matrixAutoUpdate = false;
      b.renderOrder = 20;
      this.group.add(b);
      this.boxes.set(w.id, b);
    }
    this.refresh();
  }

  /** every tube where its ring's edit and its garment's whole put it, and its colour; the picked wholes' boxes; the gizmo
   *  on the picked one */
  refresh(): void {
    if (this.built) this.build();
    for (const r of heroRings()) {
      const t = this.tubes.get(r.id);
      if (!t) continue;
      ringFinal(r, t.matrix);
      t.matrixWorldNeedsUpdate = true;
      const h = this.hits.get(r.id)!;
      h.matrix.copy(t.matrix);
      h.matrixWorldNeedsUpdate = true;
      const w = wholeOf(r);
      const on = this.picked.includes(r.id) || (!!w && this.picked.includes(w.id)), mine = r.garment === this.garment, over = this.hover === r.id;
      // (a garment he has off shows none)
      t.visible = (on || over || this.showAll) && !heroOff().has(r.garment);
      const mat = t.material as THREE.MeshBasicMaterial;
      mat.color.copy(on ? ON : over ? HOVER : mine ? OFF : DIM);
      mat.opacity = on || over ? 1 : mine ? 0.9 : 0.6;
    }
    for (const w of heroWholes()) {
      const b = this.boxes.get(w.id);
      if (!b) continue;
      b.visible = this.picked.includes(w.id) && !heroOff().has(w.garment);
      if (!b.visible) continue;
      const box = w.box ?? [1, 1, 1];
      ringMatrix(w, ringEdit(w.id), b.matrix).multiply(this.m.makeTranslation(w.centre[0], w.centre[1], w.centre[2])).multiply(this.m.makeScale(box[0], box[1], box[2]));
      b.matrixWorldNeedsUpdate = true;
    }
    this.place();
  }

  set visible(v: boolean) { this.group.visible = v; if (!v) this.detach(); }
  get visible(): boolean { return this.group.visible; }

  /** the ring under a point of the picture (-1 .. 1 both ways), its garment's first */
  pick(ndc: THREE.Vector2, camera: THREE.Camera): string | null {
    if (!this.group.visible) return null;
    this.ray.setFromCamera(ndc, camera);
    this.group.updateMatrixWorld();
    // (the rings shown only)
    const hits = this.ray.intersectObjects([...this.hits].filter(([id]) => this.tubes.get(id)?.visible).map(([, h]) => h), false);
    const mine = hits.find((h) => heroRings().find((r) => r.id === h.object.userData.ring)?.garment === this.garment);
    return ((mine ?? hits[0])?.object.userData.ring as string | undefined) ?? null;
  }

  /** the gizmo on the first picked ring, in `mode` (null: none) */
  attach(mode: 'translate' | 'rotate' | 'scale' | null): void {
    const r = ringDef(this.picked[0]);
    if (!r || !mode || !this.group.visible || heroOff().has(r.garment)) { this.detach(); return; }
    this.gizmo.setMode(mode);
    this.gizmo.attach(this.helper);
    this.gizmo.enabled = true;
    this.gizmo.getHelper().visible = true;
    this.place();
  }

  detach(): void {
    this.gizmo.detach();
    this.gizmo.enabled = false;
    this.gizmo.getHelper().visible = false;
  }

  /** the ring's frame as a turn (a right side's, mirrored, as the proper turn with u the other way) */
  private frameOf(r: HeroRing, out: THREE.Matrix4): boolean {
    const f = r.frame;
    out.set(f[0], f[3], f[6], 0, f[1], f[4], f[7], 0, f[2], f[5], f[8], 0, 0, 0, 0, 1);
    const flip = out.determinant() < 0;
    if (flip) out.multiply(D);
    return flip;
  }

  /** the helper the gizmo holds: at the ring's middle as edited, turned as it is, stretched as it is (a whole's length
   *  too), in its garment's whole */
  private place(): void {
    const r = ringDef(this.picked[0]);
    if (!r || this.gizmo.dragging) return;
    const w = r.box ? undefined : wholeOf(r);
    if (w) ringMatrix(w, ringEdit(w.id), this.space.matrix); else this.space.matrix.identity();
    this.space.updateMatrixWorld(true);
    const e = ringEdit(r.id), F = new THREE.Matrix4(), flip = this.frameOf(r, F);
    const d = new THREE.Vector3(flip ? -e[1] : e[1], e[0], e[2]).applyMatrix4(F).add(new THREE.Vector3().fromArray(r.centre));
    const d2r = Math.PI / 180;
    const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(e[3] * d2r, e[4] * d2r, e[5] * d2r, 'XYZ'));
    if (flip) R.premultiply(D).multiply(D);
    this.helper.position.copy(d);
    this.helper.quaternion.setFromRotationMatrix(F.multiply(R));
    this.helper.scale.set(e[7], r.box ? e[9] ?? 1 : 1, e[8]);
    this.space.updateMatrixWorld(true);
  }

  /** what the gizmo has done to the picked ring or whole, as its numbers (its size kept) */
  read(): RingEdit | null {
    const r = ringDef(this.picked[0]);
    if (!r) return null;
    const e = ringEdit(r.id), F = new THREE.Matrix4(), flip = this.frameOf(r, F);
    const Ft = F.clone().transpose();
    const d = this.helper.position.clone().sub(new THREE.Vector3().fromArray(r.centre)).applyMatrix4(Ft);
    const R = Ft.multiply(new THREE.Matrix4().makeRotationFromQuaternion(this.helper.quaternion));
    if (flip) R.premultiply(D).multiply(D);
    const eu = new THREE.Euler().setFromRotationMatrix(R, 'XYZ'), r2d = 180 / Math.PI;
    const round = (v: number, k: number) => Math.round(v * k) / k;
    const out: RingEdit = [round(d.y, 1e4), round(flip ? -d.x : d.x, 1e4), round(d.z, 1e4), round(eu.x * r2d, 10), round(eu.y * r2d, 10), round(eu.z * r2d, 10), e[6],
      round(Math.max(0.2, this.helper.scale.x), 1e3), round(Math.max(0.2, this.helper.scale.z), 1e3)];
    if (r.box) out[9] = round(Math.max(0.2, this.helper.scale.y), 1e3);
    return out;
  }

  dispose(): void {
    this.detach();
    this.gizmo.dispose();
    this.scene.remove(this.group, this.space, this.gizmo.getHelper());
    for (const t of [...this.tubes.values(), ...this.hits.values()]) t.geometry.dispose();
    for (const t of this.tubes.values()) (t.material as THREE.Material).dispose();
    this.hitMat.dispose();
    this.boxGeom.dispose();
    this.boxMat.dispose();
  }
}
