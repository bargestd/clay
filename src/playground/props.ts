// The moves page's old people's stick and walking frame (src/playground/subjects.ts `moves`; wasm/accra-phys
// character/traverse.rs styles 3 and 4), drawn by the page where the physics has their hands: the stick from the right hand
// down to the ground, its tip standing while the hand goes back past it and swung on ahead while the hand comes forward (the
// capture's own: with the other foot); the frame rigid ahead of them at the grips the physics holds (FRAME), on two wheels
// in front and two feet behind, pushed along.
import * as THREE from 'three';
import { CHR_CAP, CHR_HEAD, CHR_OFF, CHR_REC, S } from '../game/shared';
import type { PgStatus } from '../game/pgProtocol';

/** the rig's right hand (wasm/accra-phys anim.rs HAND_R) */
const HAND_R = 10, ROWS_RIG = 18 * 12;
/** a walking frame's grips off the body (traverse.rs FRAME): how far apart, how high, how far ahead */
const FRAME = [0.27, 0.84, 0.36];
/** the stick: from the palm, a little under the wrist; where its tip is put down ahead of the hand, how far out */
const PALM = 0.07, AHEAD = 0.2, OUT = 0.05;

/** the hand's reach ahead of the body (`rz`, and its last turn round), whether the tip is being swung on, and the time */
interface One { stick: THREE.Group; frame: THREE.Group; tip: THREE.Vector3; has: boolean; rz: number; swing: boolean; t: number }

export class Props {
  private readonly all = new Map<number, One>();
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly wood = new THREE.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 0.6 });
  private readonly metal = new THREE.MeshStandardMaterial({ color: 0xb9bec3, roughness: 0.45, metalness: 0.25 });
  private readonly rubber = new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.9 });

  constructor(private readonly scene: THREE.Scene) {}

  private make(): One {
    const stick = new THREE.Group(), frame = new THREE.Group();
    // the stick, 1 m long along its y (scaled to the hand's height), a crook at the top
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 1, 10).translate(0, -0.5, 0), this.wood);
    shaft.name = 'shaft';
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.1, 4, 10).rotateX(Math.PI / 2).translate(0, 0, 0.005), this.wood);
    stick.add(shaft, grip);
    // the frame: in its person's axes, grips at FRAME
    const tube = (a: [number, number, number], b: [number, number, number], r = 0.012, m: THREE.Material = this.metal) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m);
      t.position.copy(A).add(B).multiplyScalar(0.5);
      t.quaternion.setFromUnitVectors(this.up, d.normalize());
      frame.add(t);
    };
    const [x, y, z] = FRAME, back = z - 0.2, on = z + 0.24;
    for (const s of [-x, x]) {
      tube([s, 0.02, back], [s, y - 0.03, z - 0.08]);
      tube([s, 0.06, on], [s, y - 0.03, z + 0.1]);
      tube([s, y - 0.03, z - 0.08], [s, y - 0.03, z + 0.1]);
      tube([s, 0.3, back + 0.04], [s, 0.3, on - 0.05], 0.009);
      tube([s, y - 0.03, z - 0.07], [s, y - 0.03, z + 0.06], 0.017, this.rubber);
      tube([s, 0, back], [s, 0.04, back], 0.016, this.rubber);
      tube([s - 0.014, 0.06, on], [s + 0.014, 0.06, on], 0.06, this.rubber);
    }
    tube([-x, y - 0.03, z + 0.1], [x, y - 0.03, z + 0.1]);
    tube([-x, 0.5, z + 0.17], [x, 0.5, z + 0.17], 0.01);
    for (const g of [stick, frame]) { g.traverse((o) => { o.castShadow = true; }); g.visible = false; this.scene.add(g); }
    return { stick, frame, tip: new THREE.Vector3(), has: false, rz: 0, swing: false, t: 0 };
  }

  /** once a frame: the newest snapshot, and the status that says who walks how and where their wrists rest */
  update(c: Float32Array, st: PgStatus | null): void {
    for (const o of this.all.values()) { o.stick.visible = false; o.frame.visible = false; }
    if (!st) return;
    for (const p of st.people) {
      const d = p.doing;
      if (!d || d.style < 3 || p.mode !== 0) continue;
      let o = -1;
      for (let i = 0; i < Math.min(CHR_CAP, c[S.nChr]); i++) if (c[CHR_OFF + i * CHR_REC + 8] === p.slot) { o = CHR_OFF + i * CHR_REC; break; }
      if (o < 0) continue;
      let one = this.all.get(p.slot);
      if (!one) this.all.set(p.slot, one = this.make());
      const x = c[o] + c[S.ox], y = c[o + 1], z = c[o + 2] - c[S.oy], a = c[o + 3], cos = Math.cos(a), sin = Math.sin(a);
      if (d.style === 4) {
        if (d.state !== 0) continue;
        one.frame.position.set(x, y, z);
        one.frame.rotation.y = a;
        one.frame.visible = true;
        continue;
      }
      // the right wrist, in the person's own axes (their turn and where it rests: wasm/accra-phys anim.rs write_rows)
      const m = o + CHR_HEAD + HAND_R * 12, skel = c[o + 5];
      const h = d.wrists.slice(3) as [number, number, number];
      const rot = (vx: number, vy: number, vz: number, out: THREE.Vector3) => out.set(
        c[m] * vx + c[m + 1] * vy + c[m + 2] * vz, c[m + 4] * vx + c[m + 5] * vy + c[m + 6] * vz, c[m + 8] * vx + c[m + 9] * vy + c[m + 10] * vz);
      const t = skel > 0 ? o + CHR_HEAD + ROWS_RIG + HAND_R * 4 : -1;
      rot(h[0], h[1], h[2], this.v);
      this.v.x += t < 0 ? c[m + 3] : c[t]; this.v.y += t < 0 ? c[m + 7] : c[t + 1]; this.v.z += t < 0 ? c[m + 11] : c[t + 2];
      // (the palm: along the hand, which rests pointing down its arm)
      rot(0, -PALM, 0, this.w);
      this.v.add(this.w);
      const px = x + cos * this.v.x + sin * this.v.z, py = y + this.v.y, pz = z - sin * this.v.x + cos * this.v.z;
      // (its reach ahead of the body: falling from its furthest, the tip stands; rising from its least, it swings on)
      const rz = this.v.z, dt = Math.min(Math.max(c[S.time] - one.t, 0), 0.1);
      one.t = c[S.time];
      if (one.swing) { if (rz > one.rz) one.rz = rz; else if (rz < one.rz - 0.004) { one.swing = false; one.rz = rz; } }
      else if (rz < one.rz) one.rz = rz; else if (rz > one.rz + 0.012) { one.swing = true; one.rz = rz; }
      const gx = px + sin * AHEAD - cos * OUT, gz = pz + cos * AHEAD + sin * OUT, off = Math.hypot(gx - one.tip.x, gz - one.tip.z);
      if (!one.has || off > 1.1) { one.tip.set(gx, y, gz); one.has = true; }
      else if (one.swing || off > 0.6) {
        one.tip.x += (gx - one.tip.x) * (1 - Math.exp(-6 * dt));
        one.tip.z += (gz - one.tip.z) * (1 - Math.exp(-6 * dt));
      }
      one.tip.y = y + (one.swing ? Math.min(0.05, off * 0.25) : 0);
      const dir = this.w.set(one.tip.x - px, one.tip.y - py, one.tip.z - pz), len = dir.length();
      one.stick.position.set(px, py, pz);
      one.stick.quaternion.setFromUnitVectors(this.up, dir.multiplyScalar(-1 / len));
      const shaft = one.stick.children[0];
      shaft.scale.y = len;
      one.stick.visible = true;
    }
  }
}
