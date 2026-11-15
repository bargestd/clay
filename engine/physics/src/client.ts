// The page's end of the physics worker: calls into the world (each a promise for its answer), the items as the worker
// describes them, the events, and the newest few snapshots with the world's time of each, for drawing between the two
// either side of a time.
//
// Cost on the page, per frame: one read of the newest shared slot (or of the newest transferred buffer) into a buffer
// of its own; no allocation once the buffers have their size. Memory: RING + 1 snapshot buffers.
import { CTL, H, ITEM_REC, MAT, SLOTS, SNAP_HEAD, packBody, sharedBytes, type BodySpec, type FromWorker, type ItemDesc, type NerveDef, type ToWorker } from './protocol';

export interface Stats { stepMs: number; steps: number; time: number; items: number }
type Listener<T> = (v: T) => void;

/** snapshots kept: a page drawing two steps behind the newest needs the three before it as well */
const RING = 4;

export class PhysicsClient {
  readonly worker: Worker;
  readonly ready: Promise<void>;
  /** items as the worker last described them, by slot */
  readonly items = new Map<number, ItemDesc>();
  stats: Stats = { stepMs: 0, steps: 0, time: 0, items: 0 };
  /** the two newest snapshots (older, newer) */
  prev: Float32Array = new Float32Array(0);
  cur: Float32Array = new Float32Array(0);
  /** set by `between`: the snapshots either side of the time asked (older, newer) and how far between them it is */
  a: Float32Array = this.cur;
  b: Float32Array = this.cur;
  k = 1;
  private ring: Float32Array[] = [];
  /** the world's time of each kept snapshot (-Infinity: none) */
  private times = new Float64Array(RING).fill(-Infinity);
  private head = 0;
  private scratch: Float32Array = new Float32Array(0);
  private sab: SharedArrayBuffer | null = null;
  private ctl: Int32Array | null = null;
  private slots: Float32Array[] = [];
  private lastSlotTime = -1;
  private nextId = 1;
  private waiting = new Map<number, (r: { value: number | boolean | string; out?: Float32Array }) => void>();
  private itemListeners: Listener<{ added: ItemDesc[]; removed: number[] }>[] = [];
  private eventListeners: Listener<Float32Array>[] = [];
  private incoming: ArrayBuffer | null = null;
  scale = 1;
  paused = false;

  constructor(maxItems = 8192) {
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.ready = new Promise((resolve, reject) => {
      this.worker.onmessage = (e: MessageEvent<FromWorker>) => {
        const m = e.data;
        switch (m.type) {
          case 'ready':
            this.ring = Array.from({ length: RING }, () => new Float32Array(m.snapCap));
            this.prev = this.cur = this.a = this.b = this.ring[0];
            this.scratch = new Float32Array(m.snapCap);
            if (this.sab) {
              this.ctl = new Int32Array(this.sab, 0, CTL);
              for (let k = 0; k < SLOTS; k++) this.slots.push(new Float32Array(this.sab, CTL * 4 + k * m.snapCap * 4, m.snapCap));
            }
            resolve();
            break;
          case 'reply':
            this.waiting.get(m.id)?.(m);
            this.waiting.delete(m.id);
            break;
          case 'items':
            for (const r of m.removed) this.items.delete(r);
            for (const a of m.added) this.items.set(a.id, a);
            for (const l of this.itemListeners) l(m);
            break;
          case 'events':
            for (const l of this.eventListeners) l(m.data);
            break;
          case 'snap':
            if (this.incoming) this.send({ type: 'snapBack', buf: this.incoming });
            this.incoming = m.buf;
            break;
          case 'stats':
            this.stats = m;
            break;
          case 'error':
            console.error('[physics]', m.message);
            reject(new Error(m.message));
            break;
        }
      };
    });
    const isolated = typeof SharedArrayBuffer !== 'undefined' && (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;
    // (the snapshot's capacity, as the crate sizes it: SNAP_HEAD + maxItems x ITEM_REC, maxItems clamped to 16..65536)
    const items = Math.min(65536, Math.max(16, maxItems));
    if (isolated) this.sab = new SharedArrayBuffer(sharedBytes(SNAP_HEAD + items * ITEM_REC));
    this.send({ type: 'init', maxItems: items, sab: this.sab });
  }

  private send(m: ToWorker, t: Transferable[] = []): void {
    this.worker.postMessage(m, t);
  }

  /** The step's work in ms (mean, median, 95th percentile, worst): `steps` steps run back to back on a woken core.
   *  `stats.stepMs` is wall time on a core that idles between steps, several times this. The world moves on by them. */
  async measure(steps = 240): Promise<[number, number, number, number]> {
    const id = this.nextId++;
    const r = await new Promise<{ out?: Float32Array }>((resolve) => {
      this.waiting.set(id, resolve);
      this.send({ type: 'measure', id, steps });
    });
    const o = r.out ?? new Float32Array(4);
    return [o[0], o[1], o[2], o[3]];
  }

  /** A call on the world: `out` floats of its `out` buffer come back with the answer (-1: as many as it returns). */
  call(fn: string, args: number[] = [], params?: Float32Array, out = 0): Promise<{ value: number | boolean | string; out?: Float32Array }> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      this.send({ type: 'call', id, fn, args, params, out });
    });
  }

  async spawn(b: BodySpec): Promise<number> {
    return Number((await this.call('spawn', [], packBody(b))).value);
  }
  remove(id: number): void { void this.call('remove', [id]); }
  async clear(groundHalf = 200, groundMaterial = MAT.concrete): Promise<number> {
    await this.call('clear');
    return Number((await this.call('ground', [groundHalf, groundMaterial])).value);
  }
  impulse(id: number, j: [number, number, number], at: [number, number, number]): void { void this.call('impulse', [id, ...j, ...at]); }
  kick(id: number, dv: [number, number, number]): void { void this.call('kick', [id, ...dv]); }
  async explode(at: [number, number, number], radius: number, power: number): Promise<number> {
    return Number((await this.call('explode', [...at, radius, power])).value);
  }
  async joint(kind: number, a: number, b: number, at: [number, number, number], axis: [number, number, number], limits: [number, number] = [0, 0], breakForce = 0, breakTorque = 0): Promise<number> {
    return Number((await this.call('joint', [kind, a, b, ...at, ...axis, ...limits, breakForce, breakTorque])).value);
  }
  async pick(from: [number, number, number], dir: [number, number, number], max = 500): Promise<{ item: number; point: [number, number, number]; normal: [number, number, number] } | null> {
    const r = await this.call('pick', [...from, ...dir, max], undefined, 6);
    const o = r.out!;
    return Number(r.value) < 0 && o[0] === 0 && o[1] === 0 ? null : { item: Number(r.value), point: [o[0], o[1], o[2]], normal: [o[3], o[4], o[5]] };
  }
  async grab(item: number, at: [number, number, number], strength = 6): Promise<boolean> {
    return Boolean((await this.call('grab', [item, ...at, strength])).value);
  }
  grabMove(at: [number, number, number]): void { void this.call('grab_move', at); }
  release(): void { void this.call('release'); }
  setMaterial(id: number, material: number): void { void this.call('set_material', [id, material]); }
  setGravity(g: number): void { void this.call('set_gravity', [g]); }
  setSolver(iterations: number): void { void this.call('set_solver', [iterations]); }
  async info(id: number): Promise<{ mass: number; vel: [number, number, number]; angvel: [number, number, number]; ke: number } | null> {
    const r = await this.call('item_info', [id], undefined, 8);
    if (!r.value) return null;
    const o = r.out!;
    return { mass: o[0], vel: [o[1], o[2], o[3]], angvel: [o[4], o[5], o[6]], ke: o[7] };
  }
  async energy(): Promise<{ ke: number; momentum: [number, number, number] }> {
    const r = await this.call('energy', [], undefined, 3);
    const o = r.out!;
    return { ke: Number(r.value), momentum: [o[0], o[1], o[2]] };
  }

  // ---- creatures
  /** a human standing at (x, z) facing `heading` (rad): its id, or -1 */
  async human(x: number, z: number, heading = 0, height = 1.75, mass = 75, female = 0, strength = 1): Promise<number> {
    return Number((await this.call('creature_human', [x, z, heading, height, mass, female, strength])).value);
  }
  /** an animal (0 dog, 1 goat, 2 cow): its id, or -1 */
  async animal(kind: number, x: number, z: number, heading = 0, mass = 30): Promise<number> {
    return Number((await this.call('creature_animal', [kind, x, z, heading, mass])).value);
  }
  removeCreature(id: number): void { void this.call('creature_remove', [id]); }
  async nerveDefs(): Promise<NerveDef[]> {
    return JSON.parse(String((await this.call('creature_params')).value)) as NerveDef[];
  }
  async partNames(id: number): Promise<string[]> {
    return JSON.parse(String((await this.call('creature_parts', [id])).value)) as string[];
  }
  setNerve(id: number, k: number, v: number): void { void this.call('creature_set', [id, k, v]); }
  /** what the creature senses and does now (CR offsets), or null */
  async report(id: number): Promise<Float32Array | null> {
    const r = await this.call('creature_report', [id], undefined, -1);
    return r.out && r.out.length ? r.out : null;
  }
  async joints(id: number): Promise<Float32Array | null> {
    const r = await this.call('creature_joints', [id], undefined, -1);
    return r.out && r.out.length ? r.out : null;
  }
  creaturePush(id: number, part: number, j: [number, number, number], at: [number, number, number]): void { void this.call('creature_push', [id, part, ...j, ...at]); }
  creatureVelocity(id: number, v: [number, number, number]): void { void this.call('creature_velocity', [id, ...v]); }
  creatureSolver(id: number, extra: number): void { void this.call('creature_solver', [id, extra]); }
  /** moves by motion capture on the clip for `use` (CLIP_USE: walk, run) the way `heading` (rad, 0 faces +z); false
   *  when there is no such clip */
  async creatureMove(id: number, use: number, heading: number): Promise<boolean> { return Boolean((await this.call('creature_move', [id, use, heading])).value); }
  creatureStop(id: number): void { void this.call('creature_stop', [id]); }
  /** walks back and forth between (x0, z0) and (x1, z1) on the clip for `use` */
  async creatureRoute(id: number, use: number, x0: number, z0: number, x1: number, z1: number): Promise<boolean> {
    return Boolean((await this.call('creature_route', [id, use, x0, z0, x1, z1])).value);
  }
  // ---- vehicles (crate/src/vehicle.rs)
  /** a vehicle (VEHICLE: saloon, van, bicycle, motorbike) on the ground at (x, z) facing `heading` (rad, 0 faces +z),
   *  moving at `speed` m/s and holding it; its driver brakes hard `brakeAfter` s after it strikes someone (< 0 drives
   *  on). A two-wheeler stands only while someone rides it (`ride`). Its id, or -1 */
  async vehicle(kind: number, x: number, z: number, heading: number, speed: number, brakeAfter = 0): Promise<number> {
    return Number((await this.call('vehicle_add', [kind, x, z, heading, speed, brakeAfter])).value);
  }
  /** holds `cruise` m/s (< 0: rolls), brakes by `brake` (0..1), turns its front wheels `steer` rad */
  vehicleDrive(id: number, cruise: number, brake: number, steer = 0): void { void this.call('vehicle_drive', [id, cruise, brake, steer]); }
  /** a two-wheeler's rider steers for `heading` (rad, 0 faces +z; NaN: vehicleDrive's steer stands) */
  vehicleHeading(id: number, heading: number): void { void this.call('vehicle_heading', [id, heading]); }
  /** creature `creature` (a person) riding two-wheeler `vehicle`: seated on it, moving with it; false when it cannot */
  async ride(creature: number, vehicle: number): Promise<boolean> {
    return Boolean((await this.call('ride', [creature, vehicle])).value);
  }
  /** its speed (m/s), seconds since it struck someone (-1 not yet), its speed then, where it is (x y z), its rider (0
   *  none, 1 sitting still, 2 simulated on its holds), whether it is down (1), its lean (rad, + to its left); or null */
  async vehicleReport(id: number): Promise<Float32Array | null> {
    const r = await this.call('vehicle_report', [id], undefined, -1);
    return r.out && r.out.length ? r.out : null;
  }
  vehicleRemove(id: number): void { void this.call('vehicle_remove', [id]); }
  /** may go kinematic (its cheapest tier) while it walks calmly on a clip */
  creatureTier(id: number, kinematic: boolean): void { void this.call('creature_tier', [id, kinematic ? 1 : 0]); }
  /** how many creatures, how many kinematic, then how many in each mode (MODES order) */
  async creaturesSummary(): Promise<Float32Array> { return (await this.call('creatures_summary', [], undefined, -1)).out ?? new Float32Array(9); }

  /** the clock: slowed (a share of real time), held, or a number of single steps while held */
  setClock(scale: number, paused: boolean): void {
    this.scale = scale;
    this.paused = paused;
    this.send({ type: 'clock', scale, paused });
  }
  step(n = 1): void { this.send({ type: 'step', n }); }

  onItems(l: Listener<{ added: ItemDesc[]; removed: number[] }>): () => void {
    this.itemListeners.push(l);
    return () => { this.itemListeners = this.itemListeners.filter((x) => x !== l); };
  }
  onEvents(l: Listener<Float32Array>): () => void {
    this.eventListeners.push(l);
    return () => { this.eventListeners = this.eventListeners.filter((x) => x !== l); };
  }

  /** Takes the newest snapshot if there is one the page has not seen; true when it did. */
  poll(now: number): boolean {
    let s: Float32Array;
    if (this.ctl) {
      const slot = Atomics.load(this.ctl, 0);
      const before = Atomics.load(this.ctl, 1 + slot);
      if (before & 1) return false;
      s = this.slots[slot];
    } else if (this.incoming) {
      s = new Float32Array(this.incoming);
    } else {
      return false;
    }
    if (s[H.time] === this.lastSlotTime) return false;
    const n = Math.min(this.scratch.length, SNAP_HEAD + s[H.slots] * ITEM_REC);
    if (this.scratch.length !== this.cur.length) this.scratch = new Float32Array(this.cur.length);
    this.scratch.set(s.subarray(0, n));
    // (a slot the worker rewrote while it was being copied is dropped; the next frame takes the next one)
    if (this.ctl) {
      const slot = Atomics.load(this.ctl, 0);
      if (this.slots[slot] === s && (Atomics.load(this.ctl, 1 + slot) & 1)) return false;
    }
    const time = this.scratch[H.time];
    // (the world started again: what was kept is not its past)
    if (time < this.lastSlotTime) this.times.fill(-Infinity);
    this.head = (this.head + 1) % RING;
    const old = this.ring[this.head];
    this.ring[this.head] = this.scratch;
    this.times[this.head] = time;
    this.scratch = old;
    this.prev = this.cur;
    this.cur = this.ring[this.head];
    this.lastSlotTime = time;
    return true;
  }

  /** Picks the kept snapshots either side of the world's time `t` into `a` and `b`, `k` of the way from one to the
   *  other; before the oldest kept or past the newest, that one alone. */
  between(t: number): void {
    let ia = -1, ib = -1;
    for (let i = 0; i < RING; i++) {
      const ti = this.times[i];
      if (ti === -Infinity) continue;
      if (ti <= t) { if (ia < 0 || ti > this.times[ia]) ia = i; }
      else if (ib < 0 || ti < this.times[ib]) ib = i;
    }
    if (ia < 0 || ib < 0) {
      const one = ia >= 0 ? ia : ib;
      this.a = this.b = one >= 0 ? this.ring[one] : this.cur;
      this.k = 1;
      return;
    }
    this.a = this.ring[ia];
    this.b = this.ring[ib];
    this.k = (t - this.times[ia]) / (this.times[ib] - this.times[ia]);
  }
}
