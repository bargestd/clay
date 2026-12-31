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
import type { Signals } from './signals';
import { ROAD_Y, SIDEWALK_UP } from '../gen/roadKinds';
import { broken } from '../game/broken';
import { CopyStore } from '../core/scene/copies';
import type { Records } from '../render/lights/index';

const CELL = 256;
/** the camera moves this far (m) before the poles in range are gathered again */
const REFRESH = 20;
/** drawn so much farther than the preset's radius (m), as ever */
const REACH = 90;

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
  private readonly store = new CopyStore('signals', { own: 4, whole: true, step: REFRESH });
  readonly group = this.store.group;
  /** poles in the data */
  count = 0;
  private built = -1;
  private readonly squares = new Set<number>();

  /** `radius`: Quality.signalRadius; `near`: Quality.streetPoles (heads in full within it); `material`: the street
   *  program's (StreetLights.material) */
  constructor(scene: THREE.Scene, private readonly signals: Signals, private readonly ground: (x: number, y: number) => number,
    private readonly radius: number, near: number, private readonly material: THREE.Material,
    private readonly lights: { set(owner: string, recs: Records): void } | null = null) {
    const s = this.store, own = { aInst: [0, 4] as [number, number] }, far = radius + REACH;
    // (a mast's ball about the middle of its arm, as long as its heads need, 7.7 m high; a post's round a point 1.9 m up, 3.7 m high, its heads on brackets)
    for (let a = 0; a < 4; a++) { const mast = a < 3, L = mast ? OVER.armLen(a + 2) / 2 : 0; s.mesh({ geometry: poleModel(a), material, name: 'props', casts: true, own }); s.kind(a, { levels: [[a, far]], lift: mast ? 3.9 : 1.9, ball: mast ? Math.hypot(L, 4) + 0.3 + L : 2.4, high: mast ? OVER.armY + 1.1 : CORNER.top }); }
    // (the heads cast no shadow, as the low-poly heads did not: a 30 cm head's shadow cannot be seen from the road,
    // and it cost draws in two cascades; out of the probes, as the far lamps)
    for (const mount of ['hung', 'bracket'] as const) {
      const [a, b] = [true, false].map((full) => s.mesh({ geometry: kitGeometry(`sighead-${mount}${full ? '' : ':1'}`, () => signalHead(mount, full)), material, name: 'detail_signalheads', own }));
      s.kind(mount === 'hung' ? 4 : 5, { levels: [[a, near], [b, far]], lift: 0, ball: 1.2 });
    }
    scene.add(this.group); this.build();
    // (a pole the game knocked down is gone, its heads with it)
    broken.onChange(() => { this.built = -1; });
  }

  /** a knocked-down pole of an archetype as the game's debris (src/game/draw.ts): the pole without its heads */
  debrisMesh(arch: number, cap: number): THREE.InstancedMesh {
    const g = shareGeometry(poleModel(Math.max(0, Math.min(3, arch))));
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    const m = new THREE.InstancedMesh(g, this.material, cap);
    m.count = 0;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = 'props';
    return m;
  }

  /** every pole and head into the store, by squares of CELL m (at construction, when the sites change, when one is knocked down) */
  private build(): void {
    this.built = this.signals.version;
    const poles = signalPoleSites(this.signals, this.ground); this.count = poles.length;
    const heads: number[] = [], bySquare = new Map<number, PoleBuild[]>();
    for (const p of poles) {
      const k = (Math.floor(p.x / CELL) + 4096) * 8192 + Math.floor(p.y / CELL) + 4096; let l = bySquare.get(k); if (!l) bySquare.set(k, l = []);
      if (!(broken.count && broken.near(p.x, p.y))) l.push(p);
    }
    for (const k of this.squares) if (!bySquare.has(k)) this.store.set(k, null);
    this.squares.clear();
    const m4 = new THREE.Matrix4(), hm = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    for (const [k, l] of bySquare) {
      for (const p of l) {
        m4.compose(p3.set(p.x, p.z, -p.y), q.setFromAxisAngle(up, -p.rot), one); this.store.putWhole(m4.elements, 0, p.arch);
        p.sets.forEach((s, i) => {
          if (p.arch < 3) hm.copy(m4).multiply(new THREE.Matrix4().makeTranslation(OVER.headX(i), OVER.armY, 0));
          else hm.compose(p3.set(p.x, p.z + CORNER.headY, -p.y), q.setFromAxisAngle(up, -s.face), one);
          const kind = p.arch < 3 ? 0 : 1; this.store.putWhole(hm.elements, 0, 4 + kind, s.tim[0], s.tim[1], s.tim[2]); heads.push(...hm.elements, kind, ...s.tim);
        });
      }
      this.squares.add(k); this.store.end(k);
    }
    // (each head's three lenses as lights, each lit while its head shows it: wasm/accra-lights street.rs)
    this.lights?.set('signals', heads.length ? (m) => m.signal_lenses(new Float32Array(heads)) : null);
  }

  /** the ground under the poles changed (a road chunk's ground laid flat under its roads): stood again at the next update */
  reground(): void { this.built = -1; }
  /** poles in the lists now */
  get shown(): number { return this.store.counts([0, 1, 2, 3]); }

  /** once a frame: the camera's height above ground */
  update(agl: number, maxAgl: number): void {
    if (this.built !== this.signals.version) this.build();
    sigClock.uSigTime.value = this.signals.time;
    sigClock.uAmber.value = this.signals.amber;
    this.store.setShown(this.radius > 0 && agl < maxAgl);
  }
}
const poleModel = (a: number): THREE.BufferGeometry => kitGeometry(`sigpole${a}`, () => signalPole(a < 3 ? 'over' : 'corner', a + 2));
