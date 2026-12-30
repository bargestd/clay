// The Pesa Link off its rails (Kobina, 29 Dec 2026: "the train should be able to get derailed"). The driving says when and how (wasm/accra-train drive.rs `off`);
// from then on its two cars are bodies in the game's physics (wasm/accra-phys wreck.rs) and this reads their places into the train's state. Its wheels throw up
// earth and leave furrows through the game's own tyre marks and dust (src/game/tyres.ts): each bogie is told to it as a vehicle whose wheels slide on soft ground.
// This is the playground's thin host, with a world of its own; in the game the same `Wreck` goes in the game worker's world, among its cars and buildings.
// Cost: nothing, and nothing loaded, until a train first comes off; then two bodies a step till they lie still, and the marks' and puffs' two draws.
import * as THREE from 'three';
import { S, V, VEH_CAP, VEH_OFF, VEH_REC } from '../game/shared';
import { Tyres } from '../game/tyres';
import type { WreckYard } from '../wasm/phys/accra_phys.js';
import type { Driving } from '../wasm/train/accra_train.js';

/** half the ground looked at round it (m), and between its heights */
const HALF = 200, CELL = 4;
const BOGIES: [number, number, number][] = [[0, 16.82, 1.05], [0, 0, 1.3], [1, 16.82, 1.05]];
export interface OffHost {
  ground(x: number, y: number): number;
  /** the lines within `r` m of a place: east, north, the rails' top at every 4 m of each, and half their ballast's top */
  lines(x: number, y: number, r: number): { p: number[]; half: number }[];
  /** what stands by the line there: middle (east, north, up), half sizes (along, up, across), its turn */
  blocks?(x: number, y: number, r: number): number[][];
}
export class PesaOff {
  /** its cars' matrices, green then red, while it is off */
  readonly cars = new Float32Array(32);
  on = false;
  private yard: WreckYard | null = null; private memory: WebAssembly.Memory | null = null; private tyres: Tyres | null = null;
  private readonly snap = new Float32Array(VEH_OFF + VEH_REC * VEH_CAP); private t = 0; private coming: Promise<void> | null = null;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3();
  constructor(private readonly scene: THREE.Scene, private readonly host: OffHost, private readonly sun: () => THREE.Vector3, private readonly dust: { marks: number; puffs: number }) {}

  /** the physics fetched and made ready: before it is first wanted, so that nothing waits when it comes off */
  load(): Promise<void> {
    return (this.coming ??= (async () => {
      const K = await import('../wasm/phys/accra_phys.js'); this.memory = (await K.default()).memory; this.yard = new K.WreckYard();
      if (this.dust.marks + this.dust.puffs > 0) this.tyres = new Tyres(this.scene, 0, this.dust.marks, this.dust.puffs, false, null, (x, y) => this.host.ground(x, y), (_x, _y, o) => { o[0] = 0.9; o[1] = 0; }, this.sun);
    })());
  }
  /** what is about it told to the physics */
  private around(): void {
    const y = this.yard!, cx = this.cars[12], cy = -this.cars[14], n = (2 * HALF) / CELL + 1, h = new Float32Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) h[i * n + j] = this.host.ground(cx - HALF + j * CELL, cy + HALF - i * CELL);
    y.ground(cx - HALF, cy + HALF, n, CELL, h);
    for (const l of this.host.lines(cx, cy, HALF - 10)) if (l.p.length > 5) y.bed(Float64Array.from(l.p), l.half);
    for (const b of this.host.blocks?.(cx, cy, HALF) ?? []) y.block(b[0], b[1], b[2], b[3], b[4], b[5], b[6]);
  }
  /** let go of, as its cars stand now, at the driving's speed; `bend` 1/m, plus to the green end's left */
  start(green: THREE.Matrix4, red: THREE.Matrix4, drive: Driving, bend: number): boolean {
    // (not fetched yet: asked for again next frame, the train standing where it left the rails)
    if (!this.yard) { void this.load(); return false; }
    this.cars.set(green.elements); this.cars.set(red.elements, 16); this.around();
    this.yard.off(this.cars, drive.mass(), drive.velocity(), drive.off(), bend, Math.round(this.cars[12]) + 3 * Math.round(drive.velocity())); this.on = true; return true;
  }
  /** as it was saved, lying where it lay */
  async lie(cars: ArrayLike<number>, drive: Driving): Promise<void> { await this.load(); this.cars.set(cars); this.around(); this.yard!.lie(this.cars, drive.mass()); this.on = true; }
  back(): void { this.yard?.clear(); this.on = false; }
  /** a frame on: where it is now, and what the driving is told of it */
  step(dt: number, drive: Driving, night: number, eye: THREE.Vector3): void {
    if (!this.on || !this.yard) { if (this.tyres) this.tyres.update(this.snap, WHEELS, night, eye.x, eye.z); return; }
    const y = this.yard; y.step(dt); this.cars.set(new Float32Array(this.memory!.buffer, y.cars_ptr(), 32));
    const v = y.speed(); drive.thrown(y.rest() ? 0 : v, y.jolt(), y.over());
    if (!this.tyres) return;
    // (its bogies as three vehicles sliding on earth; a car on its side: where its lower side drags, as if a vehicle stood there upright)
    const c = this.snap; c[S.time] = this.t += dt; c[S.nVeh] = 0; c[S.ox] = Math.round(this.cars[12] / 256) * 256; c[S.oy] = -Math.round(this.cars[14] / 256) * 256;
    if (v > 0.4) for (const [k, x, axle] of BOGIES) {
      this.m.fromArray(this.cars, k * 16); this.p.set(x, 0, 0).applyMatrix4(this.m); this.m.decompose(this.s, this.q, _one);
      if (this.m.elements[5] <= 0.6) { const e = this.m.elements; this.p.set(x * 0.8, 2.2, e[9] > 0 ? -1.35 : 1.35).applyMatrix4(this.m); this.p.y = this.host.ground(this.p.x, -this.p.z); this.q.setFromAxisAngle(_up, Math.atan2(-e[2], e[0])); }
      const o = VEH_OFF + VEH_REC * c[S.nVeh]++, r = c.subarray(o, o + VEH_REC), way = Math.sign(drive.velocity() || 1) * (k ? -1 : 1);
      r.fill(0); r[0] = this.p.x - c[S.ox]; r[1] = this.p.y; r[2] = this.p.z + c[S.oy]; r[3] = this.q.x; r[4] = this.q.y; r[5] = this.q.z; r[6] = this.q.w;
      r[V.model] = axle > 1.2 ? 1 : 0; r[V.speed] = v * way; r[V.wheels] = 4; r[V.role] = 5; r[V.slot] = c[S.nVeh] - 1;
      const slides = Math.min(1, 0.35 + v / 14); for (let w = 0; w < 4; w++) { r[V.wheelY + w] = 0.39; r[V.tyres + w] = slides; } r[V.tyres + 4] = 255;
    }
    this.tyres.update(c, WHEELS, night, eye.x, eye.z);
  }
}
const _one = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const WHEELS = [1.05, 1.3].map((a) => ({ axleF: a, axleR: -a, r: 0.39, track: 0.72, wid: 0.14 }));
