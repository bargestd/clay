// The skeleton over the body in Rig, Pose and Anim, drawn as Clay's People window draws its own
// (clay/src/editor/rig/skeletonView.ts; Kobina, 20 Nov 2026: "the thin lines are barely visible and the round clay gizmo
// joints look good"): each bone a tapered shape from its joint to its end, a ball at each joint, a slim faint shape
// from the hips to each thigh, from the chest's top to each shoulder and from each hand to its fingers' knuckles (bones
// that hang off another without touching it), in front of the body, in Clay's colours: the picked one orange, the one
// under the pointer a lighter orange, a limb's end that IK holds red, the rest cyan. Its fingers too, thinner.
// Two instanced meshes, one draw each; shaded by the eye alone (no lights asked), so it reads the same in the studio and
// in the game's light. Updated in place (no allocation) when the body is posed: a clip playing poses it every frame.
import * as THREE from 'three';
import { ALL_PARENT, B, N_BONE, type V3 } from '../../npc/pose';
import { restTails } from '../rig/skeleton';

const OFF = new THREE.Color(0x35d6ff), ON = new THREE.Color(0xff7a1a), HOVER = new THREE.Color(0xffc48a), IK = new THREE.Color(0xff5a3c);
const N_ALL = ALL_PARENT.length;
const MAX_BONES = 64, MAX_JOINTS = 48;

/** a bone's shape along +Y from 0 to 1 (Clay's): a ring of four a little way up it, 0.1 out */
function boneGeometry(): THREE.BufferGeometry {
  const y = 0.14, w = 0.1;
  const p = [[0, 0, 0], [w, y, 0], [0, y, w], [-w, y, 0], [0, y, -w], [0, 1, 0]];
  const tris = [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((t) => t.flatMap((i) => p[i])), 3));
  g.computeVertexNormals();
  return g;
}

// (lit by the eye: full where a face looks at it, darker to its edges, so each shape reads round against the body;
// the normal through the instance's scale undone, since a bone is stretched along its length)
const material = () => new THREE.ShaderMaterial({
  vertexShader: /* glsl */ `
    attribute vec4 aTint;
    varying vec4 vTint;
    varying vec3 vN;
    varying vec3 vV;
    void main() {
      mat3 m = mat3(instanceMatrix);
      vec3 s2 = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
      vN = normalMatrix * (m * (normal / max(s2, vec3(1e-12))));
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vV = -mv.xyz;
      vTint = aTint;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying vec4 vTint;
    varying vec3 vN;
    varying vec3 vV;
    void main() {
      float f = abs(dot(normalize(vN), normalize(vV)));
      gl_FragColor = vec4(vTint.rgb * (0.4 + 0.6 * f) + 0.18 * pow(f, 12.0), vTint.a);
      #include <colorspace_fragment>
    }`,
  transparent: true, depthTest: false, depthWrite: false,
});

const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

/** each finger bone's next one down the finger (or -1: a tip), and the hands' fingers' first bones */
const NEXT = new Int16Array(N_ALL).fill(-1);
const KNUCKLES: number[] = [];
for (let b = N_BONE; b < N_ALL; b++) {
  const q = ALL_PARENT[b];
  if (q >= N_BONE) NEXT[q] = b;
  else KNUCKLES.push(b);
}

/** where bone `b`'s matrix in `m` puts its rest point `p`, into `out` (clay/src/editor/rig/skeleton.ts moved's, with
 *  nothing made) */
function movedInto(m: ArrayLike<number>, b: number, p: V3, out: V3): V3 {
  const o = b * 12, x = p[0], y = p[1], z = p[2];
  out[0] = m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3];
  out[1] = m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7];
  out[2] = m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11];
  return out;
}
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const colourOf = (b: number, look: SkeletonLook) => (b === look.picked ? ON : b === look.hover ? HOVER : look.held(b) ? IK : OFF);

/** what the drawing shows: the bone picked (-1: none), the one under the pointer, the limbs' ends IK holds, and how
 *  much thinner than their full width the body's bones are drawn (0 .. 1: the eye close up) */
export interface SkeletonLook { picked: number; hover: number | null; thin: number; held: (b: number) => boolean }

export class SkeletonDraw {
  readonly group = new THREE.Group();
  private readonly bones: THREE.InstancedMesh;
  private readonly joints: THREE.InstancedMesh;
  private readonly boneTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BONES * 4), 4);
  private readonly jointTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_JOINTS * 4), 4);
  private rest: ArrayLike<number> | null = null;
  private tails: V3[] = [];
  private readonly tail: V3 = [0, 0, 0];

  constructor() {
    const bg = boneGeometry(), jg = new THREE.SphereGeometry(1, 16, 12);
    bg.setAttribute('aTint', this.boneTint);
    jg.setAttribute('aTint', this.jointTint);
    this.bones = new THREE.InstancedMesh(bg, material(), MAX_BONES);
    this.joints = new THREE.InstancedMesh(jg, material(), MAX_JOINTS);
    this.bones.renderOrder = 20;
    this.joints.renderOrder = 21;
    for (const o of [this.bones, this.joints]) {
      o.frustumCulled = false;
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.raycast = () => {};
    }
    this.boneTint.setUsage(THREE.DynamicDrawUsage);
    this.jointTint.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.bones, this.joints);
    this.group.visible = false;
  }

  /** the skeleton the bones are of (its 48 rest joints) */
  setRest(rest: ArrayLike<number>): void {
    if (rest === this.rest) return;
    this.rest = rest;
    this.tails = restTails(rest);
    // (the head's to just under the crown: Clay's 0.19 m up is a grown NPC's, over this rig's crown; the neck's length
    // gives the head's height closely enough, a child's too)
    const h = B.head * 3, n = B.neck * 3, neck = Math.hypot(rest[h] - rest[n], rest[h + 1] - rest[n + 1], rest[h + 2] - rest[n + 2]);
    this.tails[B.head] = [rest[h], rest[h + 1] + neck * 1.25, rest[h + 2]];
  }

  /** the bones where `J` (the 48 joints now) and `street` (their matrices, 3 x 4 by rows) put them */
  update(J: readonly V3[], street: ArrayLike<number>, look: SkeletonLook): void {
    if (!this.rest || J.length < N_ALL) return;
    this.nb = this.nj = 0;
    // the body's bones: as thick as their length asks, within what reads on a hand and on a thigh (Clay's)
    for (let b = 0; b < N_BONE; b++) {
      if (b === B.prop) continue;
      const t = movedInto(street, b, this.tails[b], this.tail), L = dist(t, J[b]);
      const c = colourOf(b, look), lit = b === look.picked || b === look.hover;
      this.bone(J[b], t, Math.max(0.009, Math.min(0.024, L * 0.085)) * look.thin, c, lit ? 0.95 : 0.72);
      this.joint(J[b], (b === look.picked ? 0.017 : lit ? 0.014 : 0.012) * look.thin, c);
    }
    // the fingers: thinner, each to the next joint down its finger, the last a little on past its own
    for (let b = N_BONE; b < N_ALL; b++) {
      const n = NEXT[b], q = ALL_PARENT[b];
      let to: V3 = this.tail;
      if (n >= 0) to = J[n];
      else for (let i = 0; i < 3; i++) this.tail[i] = J[b][i] + (J[b][i] - J[q][i]) * 0.7;
      const c = colourOf(b, look), lit = b === look.picked || b === look.hover;
      const f = Math.min(1, look.thin * 1.6);
      this.bone(J[b], to, Math.max(0.0028, Math.min(0.006, dist(to, J[b]) * 0.12)) * f, c, lit ? 0.95 : 0.72);
      this.joint(J[b], (b === look.picked ? 0.0065 : 0.0046) * f, c);
    }
    // what hangs off another without touching it: slim and faint
    const k = look.thin;
    this.bone(J[B.hips], J[B.thighL], 0.0045 * k, OFF, 0.4);
    this.bone(J[B.hips], J[B.thighR], 0.0045 * k, OFF, 0.4);
    const top = movedInto(street, B.chest, this.tails[B.chest], this.tail);
    this.bone(top, J[B.upperArmL], 0.0045 * k, OFF, 0.4);
    this.bone(top, J[B.upperArmR], 0.0045 * k, OFF, 0.4);
    for (const k of KNUCKLES) this.bone(J[ALL_PARENT[k]], J[k], 0.0022, OFF, 0.35);
    this.bones.count = this.nb;
    this.joints.count = this.nj;
    this.bones.instanceMatrix.needsUpdate = this.joints.instanceMatrix.needsUpdate = true;
    this.boneTint.needsUpdate = this.jointTint.needsUpdate = true;
  }
  private nb = 0;
  private nj = 0;
  private bone(from: V3, to: V3, half: number, c: THREE.Color, alpha: number): void {
    _a.set(from[0], from[1], from[2]);
    _d.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const L = _d.length();
    if (L < 1e-5 || this.nb >= MAX_BONES) return;
    _q.setFromUnitVectors(UP, _d.multiplyScalar(1 / L));
    this.bones.setMatrixAt(this.nb, _m.compose(_a, _q, _s.set(half / 0.1, L, half / 0.1)));
    this.boneTint.setXYZW(this.nb++, c.r, c.g, c.b, alpha);
  }
  private joint(p: V3, r: number, c: THREE.Color): void {
    if (this.nj >= MAX_JOINTS) return;
    this.joints.setMatrixAt(this.nj, _m.compose(_a.set(p[0], p[1], p[2]), _q.identity(), _s.setScalar(r)));
    this.jointTint.setXYZW(this.nj++, c.r, c.g, c.b, 0.95);
  }

  dispose(): void {
    for (const o of [this.bones, this.joints]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.dispose(); }
  }
}
