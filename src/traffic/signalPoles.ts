// The traffic signals on High and Ultra (Quality.streetPoles; Kobina, 21 Oct 2026): the signal sites' heads
// (src/traffic/signals.ts: the pipeline's and those of lights placed in the editor) drawn as the kit's models
// (src/render/kit/poles.ts): green steel poles, a mast with an arm over the carriageway and 2 to 4 heads hung over its
// lanes, or a corner post with 1 to 4 heads on brackets facing their own ways. Every head is an instance of its own
// carrying its approach's timing, and the street program (src/render/kit/streetMaterial.ts) lights its lens from the
// signals' clock, as src/traffic/signalHeads.ts (Low and Medium) does, so a head never disagrees with the vehicles.
// The pipeline's heads become poles here: a mast's sets are its approach's lanes (2 to 4), and its posts within 2.5 m
// of each other stand as one post with their heads round it; a placed light says its own (SignalHead.sets, .pole).
//
// Cost (perf-gate): poles and heads within Quality.signalRadius, gathered through a 256 m grid when the camera has
// moved 60 m or the sites changed (Signals.version); per frame one distance test and the clock. Eight instanced draws at
// most (three masts, the post, two kinds of head at two levels) in the kit's one program; a mast 460 triangles, a post
// 350, a head 840 to 940 within Quality.streetPoles m and 150 beyond. A junction has 2 to 15 heads. The poles cast
// shadows with the props (the first two cascades); the heads none.
import * as THREE from 'three';
import { CORNER, OVER, signalHead, signalPole } from '../render/kit/poles';
import { sigClock } from '../render/kit/streetMaterial';
import { kitGeometry, shareGeometry } from '../render/streetLights';
import { warmPrograms } from '../render/warm';
import type { Signals } from './signals';
import { ROAD_Y, SIDEWALK_UP } from '../gen/roadKinds';
import { broken } from '../game/broken';
import { viewCull } from '../render/viewCull';
import { F_NIGHT, F_SIGNAL, REC, SIGNAL_RGB, writeLight } from '../render/lights/records';

/** a signal lens's light (the local lights, src/render/lights: a 300 mm LED lens, a few hundred candela on its axis,
 *  seen on the pole, the road and the cars at the line): candela, range (m), its cone (full to INNER degrees off its
 *  axis, gone by OUTER), the lenses' heights in the head (red, amber, green) and how far in front of the housing */
const LENS_CD = 300, LENS_RANGE = 10, LENS_INNER = 18, LENS_OUTER = 65, LENS_Y = [0.31, 0, -0.31], LENS_Z = -0.16;

const CELL = 256;
/** the camera moves this far (m) before the poles in range are gathered again */
const REFRESH = 60;
/** poles of an archetype and heads of a mount in the buffers at once (the busiest junction has 15 heads) */
const POLE_CAP = 160, HEAD_CAP = 384;
/** floats a pole: matrix, archetype (0..2 a mast of 2..4 heads, 3 a post), its heads' first index and count */
const PS = 19;
/** floats a head: matrix, mount (0 hung, 1 on a bracket), timing (cycle, green's start, green's length) */
const HS = 20;

/** the angle between two headings (radians) */
const turn = (a: number, b: number) => Math.abs(((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);

/** a pole as the sites make it: where (local metres, its foot's height), its turn, its archetype (0..2 a mast of 2..4
 *  heads, 3 a corner post), and its heads */
export interface PoleBuild { x: number; y: number; z: number; rot: number; arch: number; key?: number; sets: { face: number; tim: number[] }[] }

/** The poles of the signal sites: a mast where a head hangs over the road, and the posts within 2.5 m of each other
 *  as one post with its heads round it (a placed light says its own). Drawn here on High and Ultra; on every preset
 *  the game's collision (src/game/game.ts) stands one at each. */
export function signalPoleSites(sig: Signals, ground: (x: number, y: number) => number): PoleBuild[] {
  const poles: PoleBuild[] = [];
  sig.sites.forEach((s, si) => {
    if (s.dead) return;
    const cyc = sig.cycle[si];
    const timing = (ai: number) => {
      const st = s.approaches[ai].stage, g = sig.greenStart(si, st);
      return [cyc, (((g - s.offset) % cyc) + cyc) % cyc, s.stages[st]];
    };
    const posts: PoleBuild[] = [];
    for (const h of s.heads) {
      const a = s.approaches[h.a];
      if (!a) continue;
      const z = ground(h.x, h.y) + (h.sw ? ROAD_Y + SIDEWALK_UP : ROAD_Y), face = (h.hd * Math.PI) / 180, tim = timing(h.a);
      if (h.mast) {
        const n = Math.max(2, Math.min(4, h.sets ?? a.lanes));
        poles.push({ x: h.x, y: h.y, z, rot: face, arch: n - 2, sets: Array.from({ length: n }, () => ({ face, tim })) });
        continue;
      }
      let p = h.pole !== undefined ? posts.find((c) => c.key === h.pole)
        : posts.find((c) => c.key === undefined && c.sets.length < 4 && Math.hypot(c.x - h.x, c.y - h.y) < 2.5);
      if (!p) {
        p = { x: h.x, y: h.y, z, rot: face, arch: 3, key: h.pole, sets: [] };
        posts.push(p);
        poles.push(p);
      }
      // (the city's second head the same way on one post shows nothing more)
      if (h.pole === undefined && p.sets.some((q) => turn(q.face, face) < 0.35)) continue;
      p.sets.push({ face, tim });
    }
  });
  return poles;
}

export class SignalPoles {
  readonly group = new THREE.Group();
  /** poles in the data, and in range now (in the buffers or not: the view chooses, Quality.viewCull) */
  count = 0;
  shown = 0;
  private poleMeshes: THREE.InstancedMesh[] = [];
  /** by level (near, far) and mount (hung, bracket): [near hung, near bracket, far hung, far bracket] */
  private headMeshes: THREE.InstancedMesh[] = [];
  private pole = new Float32Array(0);
  private head = new Float32Array(0);
  private pos = new Float32Array(0);
  private cellStart = new Uint32Array(1);
  private cellItems = new Uint32Array(0);
  private gx0 = 0; private gy0 = 0; private gw = 1; private gh = 1;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the poles were gathered for (Quality.viewCull) */
  private cullVersion = -1;
  private built = -1;
  private warmed: (() => boolean) | null;

  /** `radius`: Quality.signalRadius; `near`: Quality.streetPoles (heads in full within it); `material`: the street
   *  program's (StreetLights.material) */
  constructor(scene: THREE.Scene, private readonly signals: Signals, private readonly ground: (x: number, y: number) => number,
    private readonly radius: number, private readonly near: number, material: THREE.Material,
    private readonly lights: { set(owner: string, recs: Float32Array | null): void } | null = null) {
    const make = (geom: THREE.BufferGeometry, cap: number, name: string) => {
      const g = shareGeometry(geom);
      const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      inst.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aInst', inst);
      const m = new THREE.InstancedMesh(g, material, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;                     // what is in range lies all round the camera
      m.matrixAutoUpdate = false;
      m.name = name;
      return m;
    };
    for (let a = 0; a < 4; a++) {
      this.poleMeshes.push(make(kitGeometry(`sigpole${a}`, () => signalPole(a < 3 ? 'over' : 'corner', a + 2)), POLE_CAP, 'props'));
    }
    // (the heads cast no shadow, as the low-poly heads did not: a 30 cm head's shadow cannot be seen from the road,
    // and it cost draws in two cascades; out of the probes, as the far lamps)
    for (const near of [true, false]) {
      for (const mount of ['hung', 'bracket'] as const) {
        this.headMeshes.push(make(kitGeometry(`sighead-${mount}${near ? '' : ':1'}`, () => signalHead(mount, near)), HEAD_CAP, 'detail_signalheads'));
      }
    }
    for (const m of [...this.poleMeshes, ...this.headMeshes]) this.group.add(m);
    this.group.name = 'signals';
    scene.add(this.group);
    // one of no size of each, drawn while the city loads: the program used and every vertex buffer on the GPU before
    // the first junction comes into range (src/render/warm.ts)
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, [...this.poleMeshes, ...this.headMeshes].map((m) => {
      const w = make(m.geometry, 1, m.name);
      w.setMatrixAt(0, none);
      return w;
    }), true);
    this.build();
    // (a pole the game knocked down is left out from the next gathering on)
    broken.onChange(() => { this.lastX = Infinity; });
  }

  /** a knocked-down pole of an archetype as the game's debris (src/game/draw.ts): the pole without its heads */
  debrisMesh(arch: number, cap: number): THREE.InstancedMesh {
    const g = shareGeometry(this.poleMeshes[Math.max(0, Math.min(3, arch))].geometry);
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    const m = new THREE.InstancedMesh(g, this.poleMeshes[0].material, cap);
    m.count = 0;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = 'props';
    return m;
  }

  /** every pole and head, flat, and a grid over the poles (at construction and when the sites change) */
  private build(): void {
    this.built = this.signals.version;
    this.lastX = Infinity;
    const poles = signalPoleSites(this.signals, this.ground);
    let nh = 0;
    for (const p of poles) nh += p.sets.length;
    this.count = poles.length;
    this.pole = new Float32Array(poles.length * PS);
    this.head = new Float32Array(nh * HS);
    this.pos = new Float32Array(poles.length * 2);
    const m4 = new THREE.Matrix4(), hm = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    let h = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    poles.forEach((p, i) => {
      m4.compose(p3.set(p.x, p.z, -p.y), q.setFromAxisAngle(up, -p.rot), one).toArray(this.pole, i * PS);
      this.pole[i * PS + 16] = p.arch; this.pole[i * PS + 17] = h; this.pole[i * PS + 18] = p.sets.length;
      p.sets.forEach((s, k) => {
        if (p.arch < 3) hm.copy(m4).multiply(new THREE.Matrix4().makeTranslation(OVER.headX(k), OVER.armY, 0));
        else hm.compose(p3.set(p.x, p.z + CORNER.headY, -p.y), q.setFromAxisAngle(up, -s.face), one);
        hm.toArray(this.head, h * HS);
        this.head[h * HS + 16] = p.arch < 3 ? 0 : 1;
        this.head[h * HS + 17] = s.tim[0]; this.head[h * HS + 18] = s.tim[1]; this.head[h * HS + 19] = s.tim[2];
        h++;
      });
      this.pos[i * 2] = p.x; this.pos[i * 2 + 1] = p.y;
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    });
    // a grid over the poles, by counting sort (two flat arrays)
    const n = poles.length;
    this.gx0 = n ? x0 : 0; this.gy0 = n ? y0 : 0;
    this.gw = n ? Math.floor((x1 - x0) / CELL) + 1 : 1; this.gh = n ? Math.floor((y1 - y0) / CELL) + 1 : 1;
    this.cellStart = new Uint32Array(this.gw * this.gh + 1);
    this.cellItems = new Uint32Array(n);
    const cellOf = (i: number) => Math.floor((this.pos[i * 2 + 1] - this.gy0) / CELL) * this.gw + Math.floor((this.pos[i * 2] - this.gx0) / CELL);
    for (let i = 0; i < n; i++) this.cellStart[cellOf(i) + 1]++;
    for (let c = 0; c < this.gw * this.gh; c++) this.cellStart[c + 1] += this.cellStart[c];
    const fill = this.cellStart.slice(0, this.gw * this.gh);
    for (let i = 0; i < n; i++) this.cellItems[fill[cellOf(i)]++] = i;
    if (this.lights) this.lights.set('signals', this.lensLights(h));
  }

  /** every head's three lenses as lights, each lit while its head shows it (the signals' clock, in the wasm) */
  private lensLights(nh: number): Float32Array | null {
    if (!nh) return null;
    const out = new Float32Array(nh * 3 * REC), m = new THREE.Matrix4(), v = new THREE.Vector3(), d = new THREE.Vector3();
    const rgb = [SIGNAL_RGB.red, SIGNAL_RGB.amber, SIGNAL_RGB.green];
    const dir: [number, number, number] = [0, 0, 0];
    let o = 0;
    for (let h = 0; h < nh; h++) {
      m.fromArray(this.head, h * HS);
      // (a hung head's middle is under the arm, a bracket's out in front of the post: src/render/kit/poles.ts signalHead)
      const hung = this.head[h * HS + 16] === 0, cy = hung ? -0.82 : 0, cz = hung ? 0 : -0.3;
      // facing its approach (-Z), a little down to the drivers
      d.set(0, -0.08, -1).transformDirection(m);
      dir[0] = d.x; dir[1] = d.y; dir[2] = d.z;
      for (let k = 0; k < 3; k++) {
        v.set(0, cy + LENS_Y[k], cz + LENS_Z).applyMatrix4(m);
        writeLight(out, o, { x: v.x, y: v.y, z: v.z, range: LENS_RANGE, dir, inner: LENS_INNER, outer: LENS_OUTER,
          rgb: rgb[k], cd: LENS_CD, radius: 0.1, flags: F_NIGHT | F_SIGNAL });
        out[o + 16] = this.head[h * HS + 17]; out[o + 17] = this.head[h * HS + 18]; out[o + 18] = this.head[h * HS + 19];
        out[o + 19] = k + 1;
        o += REC;
      }
    }
    return out;
  }

  /** the ground under the poles changed (a road chunk's ground laid flat under its roads): stood again at the next update */
  reground(): void { this.built = -1; }

  /** once a frame: the camera's local position (x east, y north) and its height above ground */
  update(x: number, y: number, agl: number, maxAgl: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (this.built !== this.signals.version) this.build();
    sigClock.uSigTime.value = this.signals.time;
    sigClock.uAmber.value = this.signals.amber;
    const on = this.radius > 0 && agl < maxAgl;
    this.group.visible = on;
    if (!on) { this.lastX = Infinity; return; }
    if (Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const R = this.radius + REFRESH * 1.5, R2 = R * R, N2 = this.near * this.near;
    const i0 = Math.max(0, Math.floor((x - R - this.gx0) / CELL)), i1 = Math.min(this.gw - 1, Math.floor((x + R - this.gx0) / CELL));
    const j0 = Math.max(0, Math.floor((y - R - this.gy0) / CELL)), j1 = Math.min(this.gh - 1, Math.floor((y + R - this.gy0) / CELL));
    for (const m of this.poleMeshes) m.count = 0;
    for (const m of this.headMeshes) m.count = 0;
    let shown = 0;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const c = j * this.gw + i;
        for (let t = this.cellStart[c]; t < this.cellStart[c + 1]; t++) {
          const p = this.cellItems[t], dx = this.pos[p * 2] - x, dy = this.pos[p * 2 + 1] - y;
          if (dx * dx + dy * dy > R2) continue;
          if (broken.count && broken.near(this.pos[p * 2], this.pos[p * 2 + 1])) continue;
          shown++;
          // (the view's choice, Quality.viewCull: a mast's sphere about the middle of its arm (the arm along the pole's
          // own x, as long as its heads need, 7.7 m high), a post's 2.4 m round a point 1.9 m up (3.7 m high, its heads
          // on brackets). The pole casts with the props, so its shadow's reach keeps it too; its heads cast nothing, so a
          // pole kept only for its shadow stands without them)
          const o = p * PS, arch = this.pole[o + 16], mast = arch < 3, L = mast ? OVER.armLen(arch + 2) * 0.5 : 0;
          const cx = this.pole[o + 12] + this.pole[o] * L, cy = this.pole[o + 13] + (mast ? 3.9 : 1.9), cz = this.pole[o + 14] + this.pole[o + 2] * L;
          const cr = mast ? Math.hypot(L, 4) + 0.3 : 2.4;
          const seen = viewCull.keeps(cx, cy, cz, cr);
          if (!seen && !viewCull.keeps(cx, cy, cz, cr, mast ? OVER.armY + 1.1 : CORNER.top)) continue;
          const pm = this.poleMeshes[arch];
          if (pm.count >= POLE_CAP) continue;
          const h0 = this.pole[o + 17], hn = seen ? this.pole[o + 18] : 0;
          const hmesh = this.headMeshes[(hn ? this.head[h0 * HS + 16] : 0) + (dx * dx + dy * dy < N2 ? 0 : 2)];
          if (hmesh.count + hn > HEAD_CAP) continue;
          (pm.instanceMatrix.array as Float32Array).set(this.pole.subarray(o, o + 16), pm.count * 16);
          pm.count++;
          const im = hmesh.instanceMatrix.array as Float32Array, ia = hmesh.geometry.getAttribute('aInst').array as Float32Array;
          for (let k = h0; k < h0 + hn; k++) {
            im.set(this.head.subarray(k * HS, k * HS + 16), hmesh.count * 16);
            ia[hmesh.count * 4] = this.head[k * HS + 17]; ia[hmesh.count * 4 + 1] = this.head[k * HS + 18]; ia[hmesh.count * 4 + 2] = this.head[k * HS + 19];
            hmesh.count++;
          }
        }
      }
    }
    for (const l of [this.poleMeshes, this.headMeshes]) {
      for (const m of l) {
        m.visible = m.count > 0;
        if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('aInst').needsUpdate = true; }
      }
    }
    this.shown = shown;
  }
}
