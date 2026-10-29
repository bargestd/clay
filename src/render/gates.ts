// Compound gates on High and Ultra (Quality.gates; Kobina, 24 Oct 2026: "the gates you made are crap (they look like
// walls) ... let's make gate variations too ... like walls, we should also be able to place gates"). The walls job
// (src/gen/walls.ts) sends each chunk's gates as records (GATE_REC: where, facing, width, height, style, paint, the
// piers' colour, lamps) and builds their piers in its own mesh; here they are the kit's models (src/render/kit/gates.ts):
// a leaf model per style and width class stretched to the gate's width and height, and a globe lamp on the piers of
// some. With Quality.gates 0 the walls job draws the old leaf and posts in its own mesh instead.
//
// Cost (perf-gate): one program (the kit's, with the instance's paint); a draw per archetype in use (8 styles x 3 widths
// near, 2 x 3 far, a lamp near and far). The gates of the loaded wall chunks within Quality.gateFar m sorted into near (full
// model, within Quality.gates m, a shadow caster with the props) and far (a frame and its sheet or a few bars, no
// shadow) when the chunks change or the camera has moved REFRESH m; nothing a frame otherwise. Models made once, the
// first time an archetype is needed (a few milliseconds each, one a frame at most).
import * as THREE from 'three';
import { kitMaterial, kitMeans } from './kit/material';
import { BARRED, GATE_CLASSES, GATE_LEAF_H, PAINTED, PIER_TOP, PIER_W, STYLES, gateClass, gateLeaves, pierLamp } from './kit/gates';
import type { SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { shareGeometry } from './streetLights';
import { warmPrograms } from './warm';
import { GATE_REC } from '../gen/walls';

/** the camera moves this far (m) before the gates are sorted again */
const REFRESH = 20;
const UP = new THREE.Vector3(0, 1, 0);
const CLASSES = GATE_CLASSES.length;
/** archetypes: near leaves (style x class), far leaves (see-through or not x class), a pier's lamp near and far */
const NEAR0 = 0, FAR0 = STYLES * CLASSES, LAMP0 = FAR0 + 2 * CLASSES, ARCHES = LAMP0 + 2;

/** the kit's material with the gates' paint: the instance's colour on the surfaces marked PAINTED */
function gateMaterial(shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = kitMaterial(shared, THREE.FrontSide);
  const kit = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    kit(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aInst;      // the paint (linear rgb)')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aKit.z > ${PAINTED - 0.5} && aKit.z < ${PAINTED + 0.5}) vColor.rgb *= aInst.rgb;`);
  };
  m.customProgramCacheKey = () => 'propskit-gate';
  return m;
}

export class Gates {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  /** gates in the instance buffers now, near and far */
  shown = [0, 0];
  private readonly chunks = new Map<number, Float32Array>();
  private readonly meshes: (THREE.InstancedMesh | null)[] = new Array(ARCHES).fill(null);
  private readonly geoms: (THREE.BufferGeometry | null)[] = new Array(ARCHES).fill(null);
  private readonly fill = new Int32Array(ARCHES);
  /** archetypes wanted and not made yet */
  private readonly wanted = new Set<number>();
  private dirty = false;
  private lastX = Infinity; private lastY = Infinity;
  private warmed: (() => boolean) | null;
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly c = new THREE.Color();

  /** `near`: Quality.gates (m of full models), `far`: Quality.gateFar (m of any) */
  constructor(scene: THREE.Scene, shared: SharedUniforms, private readonly near: number, private readonly far: number,
    private readonly ground: (x: number, y: number) => number) {
    void kitMeans();
    this.material = gateMaterial(shared);
    this.group.name = 'gates';
    scene.add(this.group);
    // the program used while the city loads (one of no size drawn), with the most common archetype's buffers
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, [NEAR0 + 1, LAMP0].map((a) => {
      const w = new THREE.InstancedMesh(shareGeometry(this.geom(a)), this.material, 1);
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      w.setMatrixAt(0, zero);
      w.name = 'props';
      return w;
    }), true);
  }

  /** an archetype's model, made the first time */
  private geom(a: number): THREE.BufferGeometry {
    let g = this.geoms[a];
    if (g) return g;
    const kit = a < FAR0 ? gateLeaves(Math.floor(a / CLASSES), GATE_CLASSES[a % CLASSES], true)
      : a < LAMP0 ? gateLeaves((a - FAR0) >= CLASSES ? 1 : 0, GATE_CLASSES[(a - FAR0) % CLASSES], false)
      : pierLamp(a === LAMP0);
    g = kit.done().single!;
    memory.add('gates', g.getAttribute('position').count * 36);
    this.geoms[a] = g;
    return g;
  }

  /** an archetype's mesh holding `cap` instances (a bigger one replaces the old) */
  private mesh(a: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[a];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('gates', old.instanceMatrix.count * 80); }
    const g = shareGeometry(this.geom(a));
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    inst.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInst', inst);
    const m = new THREE.InstancedMesh(g, this.material, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // near: a shadow caster with the props, out of the reflection probes; far: neither (src/render/lighting)
    m.name = a < FAR0 || a === LAMP0 ? 'props' : 'detail_gates';
    memory.add('gates', cap * 80);
    this.meshes[a] = m;
    this.group.add(m);
    return m;
  }

  /** a chunk's gates (the walls job's records), or null */
  set(chunkKey: number, recs: Float32Array | null): void {
    if (recs?.length) this.chunks.set(chunkKey, recs);
    else if (!this.chunks.delete(chunkKey)) return;
    this.dirty = true;
  }

  /** the gates of the chunks loaded now, by chunk key (the editor's picking) */
  each(f: (chunkKey: number, recs: Float32Array) => void): void { for (const [k, r] of this.chunks) f(k, r); }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (this.warmed?.()) this.warmed = null;
    // (an archetype wanted and not made: one a frame)
    if (this.wanted.size) {
      const a = this.wanted.values().next().value as number;
      this.wanted.delete(a);
      this.geom(a);
      this.dirty = true;
    }
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    const near2 = this.near * this.near, far2 = this.far * this.far, f = this.fill;
    /** a gate's leaf archetype at a level, and its piers' */
    const leafOf = (r: Float32Array, i: number, nearL: boolean) => {
      const span = r[i + 4] - 2 * (0.06 + PIER_W / 2), c = gateClass(span), st = r[i + 6] | 0;
      return nearL ? NEAR0 + st * CLASSES + c : FAR0 + (BARRED.has(st) ? CLASSES : 0) + c;
    };
    /** its piers' lamps (none: -1) */
    const lampOf = (r: Float32Array, i: number, nearL: boolean) => ((r[i + 9] & 3) === 3 ? LAMP0 + (nearL ? 0 : 1) : -1);
    // count, so each buffer is big enough before any is written (an archetype not made yet waits for its model)
    f.fill(0);
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += GATE_REC) {
        const dx = r[i] - x, dy = r[i + 1] - y, d2 = dx * dx + dy * dy;
        if (d2 > far2) continue;
        const nl = d2 < near2;
        f[leafOf(r, i, nl)]++;
        const la = lampOf(r, i, nl);
        if (la >= 0) f[la] += 2;
      }
    }
    for (let a = 0; a < ARCHES; a++) {
      if (!f[a]) continue;
      if (!this.geoms[a]) { this.wanted.add(a); f[a] = 0; continue; }
      const m = this.meshes[a];
      if (!m || f[a] > m.instanceMatrix.count) this.mesh(a, Math.max(16, Math.ceil(f[a] * 1.5)));
    }
    const want = f.slice();
    f.fill(0);
    let nearN = 0, farN = 0;
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += GATE_REC) {
        const gx = r[i], gy = r[i + 1], dx = gx - x, dy = gy - y, d2 = dx * dx + dy * dy;
        if (d2 > far2) continue;
        const nl = d2 < near2, face = r[i + 3], w = r[i + 4], h = r[i + 5];
        const la = leafOf(r, i, nl);
        if (!want[la]) continue;
        if (nl) nearN++; else farN++;
        this.q.setFromAxisAngle(UP, -face);
        // the leaves between the piers, stretched to the span and to the gate's height
        const span = Math.max(0.6, w - 2 * (0.06 + PIER_W / 2));
        this.put(la, this.p.set(gx, r[i + 2], -gy), this.s.set(span / GATE_CLASSES[gateClass(w - 2 * (0.06 + PIER_W / 2))], h / GATE_LEAF_H, 1), r[i + 7]);
        const pa = lampOf(r, i, nl);
        if (pa < 0 || !want[pa]) continue;
        // (on the piers' caps at the gap's ends, as the walls job stands them; the gate's +x is clockwise from its facing)
        const ex = Math.cos(face), ey = -Math.sin(face), o = w / 2 - 0.06;
        for (const sg of [-1, 1]) {
          const lx = gx + ex * o * sg, ly = gy + ey * o * sg;
          this.put(pa, this.p.set(lx, this.ground(lx, ly) + h + PIER_TOP, -ly), this.s.set(1, 1, 1), 0xffffff);
        }
      }
    }
    for (let a = 0; a < ARCHES; a++) {
      const m = this.meshes[a];
      if (!m) continue;
      m.count = f[a];
      m.visible = m.count > 0;
      if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('aInst').needsUpdate = true; }
    }
    this.shown[0] = nearN; this.shown[1] = farN;
  }

  /** an instance of archetype `a` at p, scaled by s, turned by this.q, painted `rgb` (0xrrggbb) */
  private put(a: number, p: THREE.Vector3, s: THREE.Vector3, rgb: number): void {
    const m = this.meshes[a]!, n = this.fill[a]++;
    this.m4.compose(p, this.q, s).toArray(m.instanceMatrix.array, n * 16);
    this.c.setHex(rgb);
    const inst = m.geometry.getAttribute('aInst').array as Float32Array;
    inst[n * 4] = this.c.r; inst[n * 4 + 1] = this.c.g; inst[n * 4 + 2] = this.c.b;
  }

  /** draw calls now */
  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; return n; }
  /** triangles an archetype's model (the editor's and the profiler's) */
  trianglesOf(a: number): number { return this.geom(a).getAttribute('position').count / 3; }
}

export { ARCHES, NEAR0, FAR0, LAMP0, CLASSES };
