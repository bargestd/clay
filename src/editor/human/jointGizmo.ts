// Pose mode's joint gizmo: the picked bone's turns as rings at its joint, one for each axis it turns about, each drawn
// bright over the range this age allows it (src/human/rig/limits.ts; the whole circle while the limits are off), faint
// round the rest of the circle, with a dot where the turn is now. A drag along a ring turns the bone about that axis and
// no further than its range.
// - Clay's People window turns a bone with three's TransformControls (SkeletonView's makeGizmo), which knows no limits.
//   These rings are Clay's turn order made visible instead: a bone's turn is Rz·Ry·Rx under its parent's
//   (src/npc/pose.ts), so its X ring stands in the frame its Z and Y turns have made, its Y ring in its Z turn's, its Z
//   ring in its parent's, and a point's angle round a ring is that turn's own number, the panel's field's.
// - A ring's zero is the way the bone points before that turn (its child's joint at rest; a hand's middle finger, the
//   head up, a foot forward), so the dot sits where the bone points now.
// - Drawn over the body (no depth test) in the stage's overlay; picked on the screen (a few pixels from a ring's bright
//   arc), not by a ray: a ring is a line a pixel or two wide.
import * as THREE from 'three';
import { B, N_BONE, PARENT, app, mul, rx, ry, rz, type M3, type V3 } from '../../npc/pose';
import type { BoneLimits } from '../../human/rig/limits';

const AXES: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** X, Y and Z: the house's axis colours; a ring under the pointer or in hand in the hot one */
const COLOURS = [0xff5d5d, 0x6fdc8c, 0x5aa9ff];
const HOT = 0xffd166;
/** the narrowest range a ring is drawn for (degrees): an elbow's few degrees of twist are not a turn to offer */
const MIN_SPAN = 15;

/** a ring: its axis (0 X, 1 Y, 2 Z), centre, axis and zero in the view (`e2` = a × e1), radius (m), range and turn now
 *  (degrees) */
export interface Ring { axis: 0 | 1 | 2; centre: THREE.Vector3; a: THREE.Vector3; e1: THREE.Vector3; e2: THREE.Vector3; r: number; lo: number; hi: number; now: number }

const eye3 = (): M3 => [1, 0, 0, 0, 1, 0, 0, 0, 1];
const vlen = (v: V3) => Math.hypot(v[0], v[1], v[2]);
/** `v` made square to the unit axis `a` and unit (null when it lies along it) */
function perp(v: V3, a: V3): V3 | null {
  const k = v[0] * a[0] + v[1] * a[1] + v[2] * a[2], p: V3 = [v[0] - k * a[0], v[1] - k * a[1], v[2] - k * a[2]], l = vlen(p);
  return l > 1e-3 ? [p[0] / l, p[1] / l, p[2] / l] : null;
}
const toV = (v: V3) => new THREE.Vector3(v[0], v[1], v[2]);

/** the 18 bones' turns in the world (whole turns, radians, as poseTurns gives them): each its parent's, then its own */
function worldTurns(turns: readonly V3[]): M3[] {
  const W: M3[] = [];
  for (let b = 0; b < N_BONE; b++) {
    const t = turns[b] ?? [0, 0, 0], L = mul(rz(t[2]), mul(ry(t[1]), rx(t[0])));
    W.push(PARENT[b] < 0 ? L : mul(W[PARENT[b]], L));
  }
  return W;
}

/** a bone's way at rest (unit) and its length: to its first child's joint; a hand's to its middle finger's first joint
 *  (the street skeleton's 48), the head's up, a foot's forward and a little down */
function restWay(rest48: ArrayLike<number>, b: number): { d: V3; len: number } {
  const at = (i: number): V3 => [rest48[i * 3], rest48[i * 3 + 1], rest48[i * 3 + 2]];
  let child = -1;
  for (let c = 1; c < N_BONE; c++) if (PARENT[c] === b && c !== B.prop) { child = c; break; }
  const hand = b === B.handL ? 0 : b === B.handR ? 1 : -1;
  if (hand >= 0 && rest48.length >= 48 * 3) child = N_BONE + hand * 15 + 2 * 3;
  if (child < 0) return { d: b === B.head ? [0, 1, 0] : [0, -0.35 / Math.hypot(1, 0.35), 1 / Math.hypot(1, 0.35)], len: b === B.head ? 0.2 : 0.16 };
  const p = at(b), q = at(child), v: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = vlen(v) || 1;
  return { d: [v[0] / l, v[1] / l, v[2] / l], len: l };
}

/**
 * the rings of bone `b` (one of the 18) posed with `turns` (whole, radians), its joint at `joint`, within `lim` (the
 * age's, degrees; null: the whole circle). `rest48` is the street skeleton's rest (its ways and lengths)
 */
export function ringsOf(b: number, turns: readonly V3[], rest48: ArrayLike<number>, joint: V3, lim: BoneLimits | null): Ring[] {
  const W = worldTurns(turns), Wp = PARENT[b] < 0 ? eye3() : W[PARENT[b]];
  const [tx, ty, tz] = turns[b] ?? [0, 0, 0];
  const { d, len } = restWay(rest48, b);
  const r = Math.min(0.14, Math.max(0.06, 0.6 * len));
  // (each ring's frame, and the bone's way before its turn: X after Z and Y, Y after Z, Z in the parent's)
  const frames: [M3, (v: V3) => V3][] = [
    [mul(Wp, mul(rz(tz), ry(ty))), (v) => v],
    [mul(Wp, rz(tz)), (v) => app(rx(tx), v)],
    [Wp, (v) => app(ry(ty), app(rx(tx), v))],
  ];
  const out: Ring[] = [];
  for (const k of [0, 1, 2] as const) {
    const range = lim ? [lim.x, lim.y, lim.z][k] : [-180, 180] as [number, number];
    if (range[1] - range[0] < MIN_SPAN) continue;
    const [M, before] = frames[k], ax = AXES[k];
    // (a bone along its own axis, a twist's: its zero the body's forward, else up, turned as the bone's way is)
    const u = perp(before(d), ax) ?? perp(before(k === 2 ? [0, 1, 0] : [0, 0, 1]), ax) ?? perp([1, 0, 0], ax)!;
    const a = toV(app(M, ax)).normalize(), e1 = toV(app(M, u)).normalize(), e2 = new THREE.Vector3().crossVectors(a, e1).normalize();
    out.push({ axis: k, centre: toV(joint), a, e1, e2, r: r * [1, 0.9, 0.8][k], lo: range[0], hi: range[1], now: (turns[b][k] * 180) / Math.PI });
  }
  return out;
}

/** a ring's point at `deg` */
export function ringPoint(g: Ring, deg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const t = (deg * Math.PI) / 180;
  return out.copy(g.centre).addScaledVector(g.e1, g.r * Math.cos(t)).addScaledVector(g.e2, g.r * Math.sin(t));
}

type ToScreen = (p: THREE.Vector3) => { x: number; y: number };

/** the ring whose bright arc passes within `tol` px of (`x`, `y`) on the screen (the nearest), and the angle there */
export function hitRing(rings: readonly Ring[], toScreen: ToScreen, x: number, y: number, tol = 9): { i: number; deg: number } | null {
  let bi = -1, bdeg = 0, bd = tol;
  const p = new THREE.Vector3();
  for (let i = 0; i < rings.length; i++) {
    const g = rings[i], n = Math.max(8, Math.ceil((g.hi - g.lo) / 4)), step = (g.hi - g.lo) / n;
    let px = 0, py = 0;
    for (let s = 0; s <= n; s++) {
      const deg = g.lo + step * s, q = toScreen(ringPoint(g, deg, p));
      if (s > 0) {
        // (the distance to the segment from the last sample, and where along it)
        const dx = q.x - px, dy = q.y - py, l2 = dx * dx + dy * dy;
        const k = l2 > 0 ? Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / l2)) : 0;
        const d = Math.hypot(px + k * dx - x, py + k * dy - y);
        if (d < bd) { bi = i; bd = d; bdeg = deg - step * (1 - k); }
      }
      px = q.x; py = q.y;
    }
  }
  return bi >= 0 ? { i: bi, deg: bdeg } : null;
}

/** a drag along a ring: the turn's change (degrees) as the pointer goes round it. Through the ring's plane where the
 *  view sees it open; along its tangent on the screen where it is seen nearly edge on (its plane then meets the
 *  pointer's ray far off, and the angle would leap) */
export class RingDrag {
  private readonly edge: boolean;
  private last = 0;
  private acc = 0;
  private readonly tan = { x: 0, y: 0 };
  constructor(readonly ring: Ring, ray: THREE.Ray, private readonly x0: number, private readonly y0: number, grab: number, toScreen: ToScreen) {
    this.edge = Math.abs(ray.direction.dot(ring.a)) < 0.25;
    if (this.edge) {
      const a = toScreen(ringPoint(ring, grab - 1)), b = toScreen(ringPoint(ring, grab + 1));
      this.tan = { x: (b.x - a.x) / 2, y: (b.y - a.y) / 2 };
    } else this.last = this.planeAngle(ray) ?? grab;
  }
  private planeAngle(ray: THREE.Ray): number | null {
    const g = this.ring, hit = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(g.a, g.centre), new THREE.Vector3());
    if (!hit) return null;
    hit.sub(g.centre);
    return (Math.atan2(hit.dot(g.e2), hit.dot(g.e1)) * 180) / Math.PI;
  }
  /** the change since the press (degrees) */
  delta(ray: THREE.Ray, x: number, y: number): number {
    if (this.edge) {
      const l2 = this.tan.x * this.tan.x + this.tan.y * this.tan.y;
      return l2 > 1e-6 ? ((x - this.x0) * this.tan.x + (y - this.y0) * this.tan.y) / l2 : 0;
    }
    const a = this.planeAngle(ray);
    if (a === null) return this.acc;
    let d = a - this.last;
    d -= 360 * Math.round(d / 360);
    this.acc += d;
    this.last = a;
    return this.acc;
  }
}

/** the rings drawn: each one's whole circle faint, its range bright (a thin tube, to be seen and caught), the turn's dot */
export class JointGizmo {
  readonly group = new THREE.Group();
  rings: Ring[] = [];
  private readonly mats = COLOURS.map((c) => ({
    arc: new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 }),
    line: new THREE.LineBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true, opacity: 0.3 }),
  }));
  private readonly hot = new THREE.MeshBasicMaterial({ color: HOT, depthTest: false, depthWrite: false, transparent: true });
  private readonly dot = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true });
  private readonly ball = new THREE.SphereGeometry(1, 12, 8);

  constructor() {
    this.group.renderOrder = 25;
    this.group.visible = false;
  }

  /** these rings (none: hidden), `hot` the one under the pointer or in hand */
  show(rings: Ring[], hot: number | null): void {
    this.clear();
    this.rings = rings;
    this.group.visible = rings.length > 0;
    rings.forEach((g, i) => {
      const m = this.mats[g.axis];
      // (the whole circle, faint)
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 72; s++) pts.push(ringPoint(g, s * 5));
      const circle = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m.line);
      // (the range: a torus's arc from 0 to its span, turned to start at the low limit, in the ring's frame)
      const span = ((g.hi - g.lo) * Math.PI) / 180;
      const arc = new THREE.Mesh(new THREE.TorusGeometry(g.r, g.r * (i === hot ? 0.03 : 0.02), 6, Math.max(8, Math.ceil(span / 0.08)), span), i === hot ? this.hot : m.arc);
      arc.matrixAutoUpdate = false;
      arc.matrix.makeBasis(g.e1, g.e2, g.a).multiply(new THREE.Matrix4().makeRotationZ((g.lo * Math.PI) / 180)).setPosition(g.centre);
      const dot = new THREE.Mesh(this.ball, this.dot);
      dot.scale.setScalar(g.r * 0.09);
      ringPoint(g, Math.min(g.hi, Math.max(g.lo, g.now)), dot.position);
      for (const o of [circle, arc, dot]) { o.renderOrder = 25; o.frustumCulled = false; this.group.add(o); }
    });
  }

  private clear(): void {
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      const g = (o as THREE.Mesh).geometry;
      if (g && g !== this.ball) g.dispose();
    }
  }

  dispose(): void {
    this.clear();
    for (const m of this.mats) { m.arc.dispose(); m.line.dispose(); }
    this.hot.dispose();
    this.dot.dispose();
    this.ball.dispose();
  }
}
