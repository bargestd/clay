// The skeleton drawn over a person in the People window (Rig, Pose and Animations): each bone a tapered shape from its
// joint to its end, a ball at each joint, a thin line from the hips to each thigh and from the chest to each shoulder
// (bones that hang off another without touching it). Drawn in front of the body, in the rings' colours
// (src/editor/heroRingsView.ts): the picked one orange, the one under the pointer a lighter orange, the rest cyan. A
// click picks a bone; the editor's gizmo (src/editor/gizmo.ts) stands on the picked bone's joint, turning it or moving
// it, and what it did is read back by the window. Editor only.
import * as THREE from 'three';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { B, PARENT, type M3, type V3 } from '../../npc/pose';
import { makeGizmo } from '../gizmo';
import { SHOWN, jointOf, moved, restTails, rotOf } from '../../rig/skeleton';

const ON = new THREE.Color(0xff7a1a), OFF = new THREE.Color(0x35d6ff), HOVER = new THREE.Color(0xffc48a);
const UP = new THREE.Vector3(0, 1, 0);

/** a bone's shape along +Y from 0 to 1: a ring of four a little way up it, 0.1 out */
function boneGeometry(): THREE.BufferGeometry {
  const y = 0.14, w = 0.1;
  const p = [[0, 0, 0], [w, y, 0], [0, y, w], [-w, y, 0], [0, y, -w], [0, 1, 0]];
  const tris = [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((t) => t.flatMap((i) => p[i])), 3));
  g.computeVertexNormals();
  return g;
}

export class SkeletonView {
  readonly group = new THREE.Group();
  private readonly geom = boneGeometry();
  private readonly edges = new THREE.EdgesGeometry(this.geom);
  private readonly ball = new THREE.SphereGeometry(1, 14, 10);
  private readonly hitMat = new THREE.MeshBasicMaterial({ visible: false });
  private readonly bones = new Map<number, THREE.Mesh>();
  private readonly lines = new Map<number, THREE.LineSegments>();
  private readonly joints = new Map<number, THREE.Mesh>();
  private readonly hits = new Map<number, THREE.Mesh>();
  private readonly links: THREE.LineSegments;
  private readonly linkPos = new Float32Array(4 * 6);
  private readonly helper = new THREE.Object3D();
  readonly gizmo: TransformControls;
  private readonly ray = new THREE.Raycaster();
  /** the bone picked, and the one under the pointer */
  picked: number | null = null;
  hover: number | null = null;
  private rest: ArrayLike<number> | null = null;
  private tails: V3[] = [];
  private m: ArrayLike<number> | null = null;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly mat4 = new THREE.Matrix4();

  constructor(private readonly scene: THREE.Scene, camera: THREE.Camera, dom: HTMLElement) {
    this.group.visible = false;
    this.group.renderOrder = 30;
    for (const b of SHOWN) {
      const mat = new THREE.MeshLambertMaterial({ color: OFF, depthTest: false, depthWrite: false, transparent: true, opacity: 0.8 });
      const mesh = new THREE.Mesh(this.geom, mat);
      mesh.renderOrder = 30;
      mesh.matrixAutoUpdate = false;
      const line = new THREE.LineSegments(this.edges, new THREE.LineBasicMaterial({ color: 0x0b2a38, depthTest: false, transparent: true, opacity: 0.7 }));
      line.renderOrder = 31;
      line.matrixAutoUpdate = false;
      const joint = new THREE.Mesh(this.ball, new THREE.MeshLambertMaterial({ color: OFF, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 }));
      joint.renderOrder = 32;
      const hit = new THREE.Mesh(this.geom, this.hitMat);
      hit.matrixAutoUpdate = false;
      hit.userData.bone = b;
      this.group.add(mesh, line, joint, hit);
      this.bones.set(b, mesh); this.lines.set(b, line); this.joints.set(b, joint); this.hits.set(b, hit);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.linkPos, 3));
    this.links = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: OFF, depthTest: false, transparent: true, opacity: 0.55 }));
    this.links.renderOrder = 30;
    this.links.frustumCulled = false;
    this.group.add(this.links);
    scene.add(this.group, this.helper);
    this.gizmo = makeGizmo(camera, dom);
    scene.add(this.gizmo.getHelper());
  }

  /** the skeleton whose bones these are (its rest joints) */
  setRest(rest: ArrayLike<number>): void {
    if (rest === this.rest) return;
    this.rest = rest;
    this.tails = restTails(rest);
  }

  /** (the gizmo is the tool's: it shows whether the bones are shown or not) */
  set visible(v: boolean) { this.group.visible = v; }
  get visible(): boolean { return this.group.visible; }

  /** every bone where `m` (the body's bones' matrices now, 3 x 4 by rows) puts it, the body turned `yaw` about the
   *  upright; `thin` (0 .. 1): how much thinner than their full width they are drawn (the eye close up: a hand's bone
   *  should not hide the hand) */
  update(m: ArrayLike<number>, yaw = 0, thin = 1): void {
    const rest = this.rest;
    if (!rest) return;
    this.m = m;
    this.group.rotation.y = yaw;
    for (const b of SHOWN) {
      const h = jointOf(m, rest, b), t = moved(m, b, this.tails[b]);
      this.a.set(h[0], h[1], h[2]);
      this.b.set(t[0], t[1], t[2]).sub(this.a);
      const L = Math.max(1e-4, this.b.length());
      this.q.setFromUnitVectors(UP, this.b.multiplyScalar(1 / L));
      // (as thick as its length asks, within what reads on a hand and on a thigh)
      const w = (Math.max(0.009, Math.min(0.024, L * 0.085)) * thin) / 0.1;
      const mesh = this.bones.get(b)!, line = this.lines.get(b)!, hit = this.hits.get(b)!, joint = this.joints.get(b)!;
      mesh.matrix.compose(this.a, this.q, this.b.set(w, L, w));
      line.matrix.copy(mesh.matrix);
      // (what a click hits: a good deal wider than what is drawn)
      hit.matrix.compose(this.a, this.q, this.b.set(Math.max(w * 2.2, 0.32 * thin), L, Math.max(w * 2.2, 0.32 * thin)));
      mesh.matrixWorldNeedsUpdate = line.matrixWorldNeedsUpdate = hit.matrixWorldNeedsUpdate = true;
      joint.position.copy(this.a);
      joint.scale.setScalar((b === this.picked ? 0.017 : 0.012) * thin);
      const c = b === this.picked ? ON : b === this.hover ? HOVER : OFF;
      (mesh.material as THREE.MeshLambertMaterial).color.copy(c);
      (mesh.material as THREE.MeshLambertMaterial).opacity = b === this.picked || b === this.hover ? 0.95 : 0.72;
      (joint.material as THREE.MeshLambertMaterial).color.copy(c);
    }
    // (the hips to each thigh, the chest to each shoulder)
    let o = 0;
    for (const b of [B.thighL, B.thighR, B.upperArmL, B.upperArmR]) {
      // (a shoulder hangs off the chest's top, a thigh off the hips' joint)
      const from = PARENT[b] === B.chest ? moved(m, B.chest, this.tails[B.chest]) : jointOf(m, rest, PARENT[b]);
      const to = jointOf(m, rest, b);
      this.linkPos.set(from, o); this.linkPos.set(to, o + 3);
      o += 6;
    }
    (this.links.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.place();
  }

  /** the bone under a point of the picture (-1 .. 1 both ways), the nearest to the eye */
  pick(ndc: THREE.Vector2, camera: THREE.Camera): number | null {
    if (!this.group.visible) return null;
    this.ray.setFromCamera(ndc, camera);
    this.group.updateMatrixWorld(true);
    const hit = this.ray.intersectObjects([...this.hits.values()], false)[0];
    return hit ? (hit.object.userData.bone as number) : null;
  }

  /** the gizmo on the picked bone's joint, turning (its rings in the bone's own frame) or moving (the body's axes) */
  private mode: 'translate' | 'rotate' | null = null;
  attach(mode: 'translate' | 'rotate' | null): void {
    this.mode = mode;
    if (!mode || this.picked === null || !this.m) { this.detach(); return; }
    this.gizmo.setMode(mode);
    this.gizmo.setSpace(mode === 'rotate' ? 'local' : 'world');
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

  /** the helper the gizmo holds, on the picked bone's joint as it is now (left alone while it is dragged) */
  private place(): void {
    if (this.picked === null || !this.m || !this.rest || this.gizmo.dragging || !this.mode) return;
    const p = jointOf(this.m, this.rest, this.picked), r = rotOf(this.m, this.picked);
    this.helper.position.set(p[0], p[1], p[2]);
    if (this.mode === 'rotate') this.helper.quaternion.setFromRotationMatrix(this.mat4.set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1));
    else this.helper.quaternion.identity();
    this.helper.scale.set(1, 1, 1);
    this.helper.updateMatrixWorld(true);
  }

  /** where the gizmo has the picked bone's joint, and how it has turned it (3 x 3 by rows) */
  read(): { at: V3; turn: M3 } {
    const e = this.mat4.makeRotationFromQuaternion(this.helper.quaternion).elements, p = this.helper.position;
    return { at: [p.x, p.y, p.z], turn: [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]] };
  }

  dispose(): void {
    this.detach();
    this.gizmo.dispose();
    this.scene.remove(this.group, this.helper, this.gizmo.getHelper());
    for (const m of [...this.bones.values(), ...this.joints.values()]) (m.material as THREE.Material).dispose();
    for (const l of this.lines.values()) (l.material as THREE.Material).dispose();
    (this.links.material as THREE.Material).dispose();
    this.links.geometry.dispose();
    this.geom.dispose(); this.edges.dispose(); this.ball.dispose(); this.hitMat.dispose();
  }
}
