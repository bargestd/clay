// The shops' fronts and the doors in them (wasm/accra-mall front.rs, doors.rs), as three.js draws them: a front near by is all of it, further off its bars are
// plain boxes and its doors stand shut with the glass; the leaves of the near ones are meshes of their own, moved by the crate and only when they move.
import * as THREE from 'three';
import { still } from '../render/stillMatrices';
import { geometry } from './fitout';
import { numberOf } from './goods';
import { SIZES, type Home } from './home';
import { never, type Rest } from './staged';
import type { Sight } from './sight';
import type { Mall as Core, Piece } from '../wasm/mall/accra_mall.js';

/** the words of shops.json's `front`, in the crate's order (front.rs `Look`) */
export const FRONT = {
  kind: ['full', 'band', 'grid', 'frameless', 'opened', 'timber', 'portal', 'hatch', 'hoard'], frame: ['silver', 'white', 'black', 'bronze', 'brass', 'oak', 'walnut', 'pale', 'own'],
  door: ['pair', 'single', 'slide', 'held', 'none'], at: ['c', 'l', 'r'], sign: ['lit', 'halo', 'box', 'oval', 'flat', 'neon', 'none'], head: ['plaster', 'panel', 'slat', 'brick', 'stone', 'plank'],
} as const;
export const lookOf = (front: string): Uint8Array => {
  const w = front.split(' ');
  return Uint8Array.from(Object.values(FRONT), (list, i) => { const k = (list as readonly string[]).indexOf(w[i]); if (k < 0) throw new Error(`mall front: ${w[i]} in "${front}"`); return k; });
};
/** the leaf that is the lift's cabin (lift.rs) */
const CAR = -22;
/** metres from the eye: a front whole, its leaves apart from it */
const NEAR = 17;

/** a model of the second pack drawn in its places (its material reads them from the instances, so one alone is one instance) */
const one = (g: THREE.BufferGeometry, m: THREE.Material, name: string, n: number, at = new Float32Array(new THREE.Matrix4().elements)): THREE.InstancedMesh => {
  const o = new THREE.InstancedMesh(g, m, 0); o.name = name; o.count = n; o.matrixAutoUpdate = false; o.receiveShadow = true;
  o.instanceMatrix = new THREE.InstancedBufferAttribute(at, 16); o.instanceColor = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4).fill(255), 4, true); o.computeBoundingSphere(); return o;
};

export class Fronts {
  readonly group = new THREE.Group();
  readonly near: THREE.Mesh[] = [];
  readonly far: THREE.Mesh[] = [];
  readonly leaves: THREE.Object3D[] = [];
  private readonly at = new THREE.Vector2(1e9, 0);
  /** the lift's cabin among the leaves, and what lights up on it and by its doors */
  private car = -1; private lit = -1; private readonly signs: THREE.Mesh[] = [];
  /** the glow under the signs: its material, for what the picture's units are */
  glow: THREE.MeshBasicMaterial | null = null;
  constructor(private readonly core: Core, private readonly sight: Sight) { this.group.name = 'mall fronts'; }
  /** all of it made; `rest`: asked between two fronts */
  async fill(solid: THREE.Material, glass: THREE.Material, home: Home | null = null, whole = true, rest: Rest = never): Promise<void> {
    const { core } = this; if (home) this.fixed(home, whole);
    const mesh = (p: Piece, m: THREE.Material, name: string): THREE.Mesh => { const g = geometry(p.positions(), p.normals(), p.colours(), p.index()); p.free(); const o = new THREE.Mesh(g, m); o.name = name; o.matrixAutoUpdate = false; o.receiveShadow = true; return o; };
    const glow = new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    glow.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tint; varying float vGlow;').replace('#include <project_vertex>', '#include <project_vertex>\nvGlow = tint.r;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vGlow * vGlow * 0.7;');
    };
    glow.customProgramCacheKey = () => 'mall-glow'; this.glow = glow;
    for (let i = 0; i < core.fronts(); i++) {
      const n = mesh(core.front_piece(i, 0), solid, `front ${i}`), f = mesh(core.front_piece(i, 1), solid, `front ${i} far`), h = core.front_piece(i, 2);
      if (h.index().length) n.add(mesh(h, glow, `front ${i} glow`));
      this.near.push(n); this.far.push(f); this.group.add(n, f); await rest();
    }
    for (let i = 0; i < core.leaves(); i++) {
      const g = new THREE.Group(), p = mesh(core.leaf_piece(i, true), glass, `leaf ${i} glass`);
      // (the mall's own doors: the frame of his automatic door, as wide as the way out asks)
      const own = core.leaf_shop(i) === 999 ? home?.near.get('door-leaf') : undefined; let frame = mesh(core.leaf_piece(i, false), solid, `leaf ${i}`);
      if (own) { const [w, h] = SIZES.get('door-leaf')!, wide = core.leaf_wide(i); frame.geometry.dispose(); frame = one(own, home!.material, `leaf ${i}`, 1); frame.matrix.makeScale(wide / w, 2.35 / h, 1.4).setPosition(wide / 2, 0, 0); }
      if (core.leaf_shop(i) === CAR && home) { const at = core.fixed_at(numberOf('lift')); if (at.length) g.add(one((whole ? home.near : home.far).get('lift')!, home.material, 'mall lift', 1, new Float32Array(new THREE.Matrix4().fromArray(core.leaf_place(i)).invert().multiply(new THREE.Matrix4().fromArray(at)).elements))); this.car = i; }
      g.name = `leaf ${i}`; p.renderOrder = 6; g.matrixAutoUpdate = false; g.add(frame, p);
      g.matrix.fromArray(core.leaf_place(i)); this.leaves.push(g); this.group.add(g); await rest();
    }
    for (let k = 0; k < core.lift_signs(); k++) { const o = mesh(core.lift_sign(k), solid, `lift sign ${k}`); o.visible = false; o.receiveShadow = false; this.signs.push(o); (core.lift_sign_rides(k) ? this.leaves[this.car] : this.group).add(o); }
    still(this.group);
  }
  /** the outside models that are no shop's goods: a kind is one instanced draw */
  fixed(home: Home, whole: boolean): void {
    ['door-eye', 'seats'].forEach((id) => {
      const at = this.core.fixed_at(numberOf(id)), n = at.length / 16; if (!n) return;
      this.group.add(one((whole ? home.near : home.far).get(id)!, id === 'seats' ? home.pierced : home.material, `mall ${id}`, n, new Float32Array(at)));
    });
  }
  get triangles(): { near: number; far: number; leaves: number } { const n = (o: THREE.Mesh): number => (o.geometry.index?.count ?? 0) / 3; return { near: this.near.reduce((a, m) => a + n(m), 0), far: this.far.reduce((a, m) => a + n(m), 0), leaves: this.leaves.reduce((a, g) => a + g.children.reduce((b, c) => b + n(c as THREE.Mesh), 0), 0) }; }
  /** the doors a step on: who is about, east and north */
  move(dt: number, who: Float32Array): boolean {
    const m = this.core.doors(dt, who);
    for (let k = 0; k < m.length; k += 17) { const g = this.leaves[m[k]]; g.matrix.fromArray(m, k + 1); g.matrixWorldNeedsUpdate = true; }
    if (m.length) still(this.group);
    const lit = this.core.lift_lit(); if (lit !== this.lit) { this.lit = lit; this.signs.forEach((o, k) => { o.visible = (lit >> k & 1) === 1; }); }
    return m.length > 0;
  }
  private seen = -2; private close: Uint8Array = new Uint8Array(0); private closeBy: Uint8Array = new Uint8Array(0);
  /** (`over`: from over the roofs, every one as from afar) */
  frame(camera: THREE.PerspectiveCamera, over = false): void {
    const east = over ? 1e5 : camera.position.x, north = -camera.position.z;
    const moved = Math.hypot(east - this.at.x, north - this.at.y) >= 0.4, seen = over ? -1 : this.sight.frame(camera); if (!moved && seen === this.seen) return;
    if (moved) { this.at.set(east, north); this.close = this.core.fronts_near(east, north, NEAR); this.closeBy = this.core.leaves_near(east, north, 45); }
    this.seen = seen; const v = this.close, l = this.closeBy, f = this.sight.fronts, d = this.sight.leaves;
    for (let i = 0; i < v.length; i++) { const on = over || f[i] === 1; this.near[i].visible = on && v[i] > 0; this.far[i].visible = on && !v[i]; }
    for (let i = 0; i < l.length; i++) this.leaves[i].visible = l[i] > 0 && (over || d[i] === 1);
  }
}
