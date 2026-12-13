// The Wardrobe's live cloth (ADR-0043): the worn garments simulated as cloth while the window shows
// them, every one the same way (runtime/live.ts), in a worker of their own (runtime/liveWorker.ts). The window's driver
// (src/editor/human/wardrobe/driver.ts) or a spawned person (spawn.ts) gives it the outfit as fitted with the body it was fitted to, then the body and the skinned garments as
// they are posed; the frame loop steps it (tick) and each step's cloth is drawn in place of the skinned
// garment (view.ts placeLive). It sleeps when nothing has moved for half a second and no wind blows.
//
// The wind is the world's one (src/core/wind.ts; Kobina, 7 Dec 2026: "wind (direction, speed, etc) should have a single
// source of truth"), turned into the person's own space by its figure (figure.ts `air`), so the hair and the clothes
// blow together and the way it really blows; how it moves the cloth stays the cloth's (live.ts).
//
// The window's Physics (src/editor/human/wardrobe/live.ts) keeps its switch and its state in its stores; here the cloth
// itself, the window's and a spawned person's alike.
import type { FittedGarment } from './fitter';
import { liveCategory, liveStiffness, type LiveBodyMesh, type LiveCloth as ClothOf } from './live';
import type { LiveReply, LiveRequest } from './liveWorker';
import type { LiveSpecWasm } from './liveWasm';
import type { LiveFrame } from '../look/view';

/** a light breeze, m/s: the hair's speed 1 (hair/runtime.ts BREEZE) */
export const BREEZE = 3.5;
/** the longest frame stepped (a stall is not caught up) */
const LONGEST = 1 / 20;

/** a worn garment's cloth as the driver gives it: its stiffness (0 to 1) and its weight (g/m²), each its kind's when
 *  not given; what carries it by rule, and its render vertices pinned and unpinned by hand (LiveSpec's) */
export interface GarmentCloth {
  stiffness?: number; weight?: number;
  carry?: { opening?: boolean; rest?: boolean }; pins?: Uint32Array; unpins?: Uint32Array;
}
/** the cloth the solver gets: the stiffness its kind's when not given, the weight in kg/m² */
function clothOf(g: FittedGarment, c: GarmentCloth | undefined): ClothOf {
  return { stiffness: c?.stiffness ?? liveStiffness(g.manifest.category, g.manifest.layer), ...(c?.weight !== undefined ? { weight: c.weight / 1000 } : {}) };
}

/** cloth this near a worn shoe's surface as fitted rests on it, m (a trouser hem's over a boot's shaft: 3-8 mm) */
const ON_SHOE = 0.015;

/** each garment's render vertices resting on a worn shoe or boot as fitted (LiveSpec.shod): the shoes are not simulated,
 *  so the cloth is told where they carry it */
function shodOf(garments: FittedGarment[]): (Uint32Array | null)[] {
  const shoes = garments.filter((g) => g.manifest.category === 'footwear');
  if (!shoes.length) return garments.map(() => null);
  const cell = (x: number) => Math.floor(x / ON_SHOE), grid = new Map<string, number[]>();
  for (const s of shoes) for (let i = 0; i < s.positions.length; i += 3) {
    const k = `${cell(s.positions[i])},${cell(s.positions[i + 1])},${cell(s.positions[i + 2])}`;
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(s.positions[i], s.positions[i + 1], s.positions[i + 2]);
  }
  return garments.map((g) => {
    if (!liveCategory(g.manifest.category)) return null;
    const P = g.positions, out: number[] = [], r2 = ON_SHOE * ON_SHOE;
    for (let v = 0; v < P.length / 3; v++) {
      const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2], cx = cell(x), cy = cell(y), cz = cell(z);
      let on = false;
      for (let a = -1; a <= 1 && !on; a++) for (let b = -1; b <= 1 && !on; b++) for (let c = -1; c <= 1 && !on; c++) {
        const q = grid.get(`${cx + a},${cy + b},${cz + c}`);
        if (q) for (let i = 0; i < q.length && !on; i += 3) on = (q[i] - x) ** 2 + (q[i + 1] - y) ** 2 + (q[i + 2] - z) ** 2 <= r2;
      }
      if (on) out.push(v);
    }
    return out.length ? Uint32Array.from(out) : null;
  });
}

/** a garment's render vertices worn on the leg itself (LiveSpec.worn): a sock's, the material so named */
function wornOf(g: FittedGarment): Uint32Array | null {
  const m = g.manifest, at = new Set<number>();
  for (const x of m.lods[0]?.groups ?? []) {
    if (!/sock/i.test(m.materials[x.material]?.name ?? '')) continue;
    for (let i = 3 * x.first; i < 3 * (x.first + x.count); i++) at.add(g.index[i]);
  }
  return at.size ? Uint32Array.from(at) : null;
}

/** a garment's render vertices of a tape sewn flat on its cloth (LiveSpec.taped): a hi-vis top's, the material so named.
 *  The groups are the fitted level's own (its counts matched, as the fitter's belt: the street's close level is not the
 *  editor's) */
function tapedOf(g: FittedGarment): Uint32Array | null {
  const m = g.manifest, at = new Set<number>();
  const lod = m.lods.find((l) => l.vertexCount === g.positions.length / 3 && l.triangleCount * 3 === g.index.length);
  for (const x of lod?.groups ?? []) {
    if (!/(^|\.)tape$/i.test(m.materials[x.material]?.name ?? '')) continue;
    for (let i = 3 * x.first; i < 3 * (x.first + x.count); i++) at.add(g.index[i]);
  }
  return at.size ? Uint32Array.from(at) : null;
}

/** a worn garment's cloth spec (null: not simulated, a shoe, a hat, glasses, the base layer); `shod` its cloth resting
 *  on the shoes */
function specOf(g: FittedGarment, c: GarmentCloth | undefined, shod: Uint32Array | null = null): LiveSpecWasm | null {
  const m = g.manifest;
  if (!liveCategory(m.category)) return null;
  const worn = wornOf(g), taped = tapedOf(g);
  // (the level's own openings: the manifest's are the editor level's vertices, anywhere on a coarser level's)
  const sup = g.openings.find((o) => o.name === 'neck') ?? g.openings.find((o) => o.name === 'waist');
  return {
    positions: g.positions, index: g.index, rigid: g.rigid,
    // (its UVs: the cloth's worker works out its wrinkle field on each frame, liveWorker.ts)
    uvs: g.uvs,
    support: Uint32Array.from(sup?.loopVertexIds ?? []),
    ...(shod ? { shod } : {}), ...(worn ? { worn } : {}), ...(taped ? { taped } : {}),
    ...clothOf(g, c),
    ...(c?.carry ? { carry: c.carry } : {}), ...(c?.pins?.length ? { pins: c.pins } : {}), ...(c?.unpins?.length ? { unpins: c.unpins } : {}),
  };
}

/** the most workers an outfit's cloth is shared among (each steps its share of the garments at once) */
const MOST_WORKERS = 4;

// (Adam, 13 Dec 2026: a crowd's people step in and out of the live cloth's level as they walk, and each time an
// outfit's cloth made its workers anew and ended them after: 60 people made 149 workers in a few minutes, each a
// module loaded and started. Now an outfit's workers go back to these spares when it stops, its cloth dropped there,
// and the next outfit takes them; the serials are counted for all outfits, so a spare's late answer to the outfit it
// left is never taken by the one it joins)
const spare: Worker[] = [];
/** the spares kept (beyond these, ended) */
const SPARE_MOST = 8;
let serials = 0;

/** the cloth stepped by live.ts itself in its workers, not its Rust port (wasm/accra-live, the same numbers to the
 *  bit), for the A/B (the playground's ?live=ts); an outfit made after it is changed takes it */
let inTs = false;
export function liveClothInTs(on: boolean): void { inTs = on; }

/** what the cloth is doing (the window's Physics shows it: its store, wardrobe/live.ts) */
export interface LiveState {
  /** off; making the outfit's cloth; stepping; settled (asleep: nothing moved, no wind); failed */
  state: 'off' | 'making' | 'live' | 'settled' | 'error';
  error: string;
  /** a step's time in the worker (ms, smoothed), and the points simulated */
  ms: number;
  free: number;
  /** each garment's carried points as made (render vertices; null: not simulated): the pins the Physics tab shows */
  carried: (Uint32Array | null)[];
}

export class LiveCloth {
  private workers: { w: Worker; own: number[] }[] = [];
  private serial = 0;
  /** workers whose cloth is made, and whose step is out */
  private made = 0;
  private out = 0;
  private ready = false;
  private asleep = false;
  private owed = 0;
  private time = 0;
  private rest: Float32Array[] = [];
  /** the outfit the cloth was made for */
  private garments: FittedGarment[] = [];
  private msAvg = 0;
  private shown = 0;
  /** no pose sent since the setup */
  private fresh = false;
  /** the number of the last pose sent (the stage's poseNumber), and of the pose the step out was stepped in */
  private sentPose = 0;
  private stepPose = 0;
  /** the frame being gathered from the workers, whether all of them sleep, the slowest's time */
  private frame: LiveFrame = [];
  private sleepy = true;
  private slowest = 0;
  private free = 0;

  /** what it is doing now (told to `onState` as it changes) */
  private stateNow: LiveState['state'] = 'off';

  /** `onFrame`: a step's cloth, and the number of the pose it is in (the figure's held body drawn to it); `onState`: what
   *  it is doing; `most`: the most workers an outfit's cloth is shared among */
  constructor(
    private readonly onFrame: (frame: LiveFrame, pose: number) => void,
    private readonly onState: (s: Partial<LiveState>) => void = () => {},
    private readonly most = MOST_WORKERS,
  ) {}
  private told(s: Partial<LiveState>): void {
    if (s.state) this.stateNow = s.state;
    this.onState(s);
  }

  /** `k` workers (more made, the spare ones ended) */
  private pool(k: number): void {
    while (this.workers.length > k) {
      const w = this.workers.pop()!.w;
      w.onmessage = null;
      w.onerror = null;
      if (spare.length < SPARE_MOST) { w.postMessage({ type: 'drop' } satisfies LiveRequest); spare.push(w); } else w.terminate();
    }
    while (this.workers.length < k) {
      const w = spare.pop() ?? new Worker(new URL('./liveWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (ev: MessageEvent<LiveReply>) => this.reply(ev.data);
      w.onerror = (e) => { this.told({ state: 'error', error: e.message || 'the cloth worker failed' }); this.out = 0; };
      this.workers.push({ w, own: [] });
    }
  }

  private all(m: LiveRequest): void { for (const x of this.workers) x.w.postMessage(m); }

  private reply(r: LiveReply): void {
    if (r.serial !== this.serial) return;
    if (r.type === 'error') { this.out = 0; this.told({ state: 'error', error: r.message }); return; }
    if (r.type === 'ready') {
      this.free += r.free;
      if (this.made === 0) this.told({ carried: r.carried });
      if (++this.made < this.workers.length) return;
      this.ready = true;
      this.told({ state: 'live', error: '', free: this.free });
      return;
    }
    r.garments.forEach((g, i) => { if (g) this.frame[i] = g; });
    this.sleepy &&= r.asleep;
    this.slowest = Math.max(this.slowest, r.ms);
    if (--this.out > 0 || !this.ready) return;
    this.asleep = this.sleepy;
    this.msAvg = this.msAvg ? 0.9 * this.msAvg + 0.1 * this.slowest : this.slowest;
    this.onFrame(this.frame, this.stepPose);
    const now = performance.now(), state = this.asleep ? 'settled' : 'live';
    if (this.stateNow !== state || now - this.shown > 500) { this.shown = now; this.told({ state, ms: this.msAvg }); }
  }

  /** the outfit fitted anew: its cloth made at rest on `body` (the body it was fitted to); which garments are
   *  simulated (none when the cloth is off: `on` false). The garments are shared among the workers, the larger first */
  setOutfit(garments: FittedGarment[], cloth: (GarmentCloth | undefined)[], body: LiveBodyMesh | null, on = true): boolean[] {
    const shod = shodOf(garments), specs = garments.map((g, i) => specOf(g, cloth[i], shod[i]));
    this.garments = garments;
    const sim = specs.flatMap((x, i) => (x ? [i] : []));
    if (!on || !body || !sim.length) { this.stop(); return garments.map(() => false); }
    this.serial = ++serials;
    this.ready = false;
    this.made = this.out = this.free = 0;
    this.asleep = false;
    this.rest = garments.map((g) => g.positions);
    this.fresh = true;
    const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
    this.pool(Math.max(1, Math.min(sim.length, this.most, cores - 2)));
    for (const x of this.workers) x.own = [];
    const load = this.workers.map(() => 0);
    for (const i of [...sim].sort((a, b) => garments[b].positions.length - garments[a].positions.length)) {
      const k = load.indexOf(Math.min(...load));
      this.workers[k].own.push(i);
      load[k] += garments[i].positions.length;
    }
    this.told({ state: 'making', error: '' });
    const tri = Uint32Array.from(body.tri);
    for (const x of this.workers) x.w.postMessage({ type: 'setup', serial: this.serial, specs, body: { pos: body.pos, nrm: body.nrm, tri, part: body.part ?? null }, own: x.own, ts: inTs } satisfies LiveRequest);
    return specs.map(Boolean);
  }

  /** the body posed and the skinned garments with it (null: back at rest, the body as fitted); `n` the pose's number */
  pose(guides: Float32Array[] | null, body: { pos: Float32Array; nrm: Float32Array } | null, n = 0): void {
    if (!this.workers.length || !this.rest.length) return;
    // (guides of another outfit dropped: a pose asked for before the outfit was fitted anew comes back after it with
    // the garments before, and read as this outfit's their points are past its ends, NaN in the cloth for good)
    if (guides && (guides.length !== this.rest.length || guides.some((q, i) => q.length !== this.rest[i].length))) return;
    this.sentPose = n;
    this.all({ type: 'pose', body, guides: guides ?? this.rest, snap: this.fresh });
    this.fresh = false;
    this.asleep = false;
  }

  /** the cloth dropped back onto the skinned garment, still (the Outfit's Drape again) */
  reset(): void {
    if (!this.workers.length) return;
    this.all({ type: 'reset' });
    this.asleep = false;
  }

  /** each garment's stiffness and weight changed (the Garment tab's Physics): the cloth made with it re-weighted, moving
   *  on (a garment not simulated left out) */
  tune(cloth: (GarmentCloth | undefined)[]): void {
    if (!this.workers.length || !this.garments.length) return;
    this.all({ type: 'tune', cloth: this.garments.map((g, i) => (liveCategory(g.manifest.category) ? clothOf(g, cloth[i]) : null)) });
    this.asleep = false;
  }

  /** a frame of the window's loop: a step asked for when the last one is back, unless it sleeps in still air. `air`
   *  the wind on the person in its own space (m/s; the figure's `air`), `gust` how much it gusts (the one wind's) */
  tick(dt: number, air: { x: number; y: number; z: number }, gust: number): void {
    this.time += dt;
    if (!this.ready || !this.workers.length) return;
    this.owed = Math.min(LONGEST, this.owed + dt);
    const still = air.x === 0 && air.y === 0 && air.z === 0;
    if (this.out > 0 || (this.asleep && still)) return;
    const step = Math.max(1 / 240, this.owed);
    this.owed = 0;
    this.out = this.workers.length;
    this.stepPose = this.sentPose;
    this.frame = [];
    this.sleepy = true;
    this.slowest = 0;
    this.all({ type: 'step', serial: this.serial, dt: step, air: { wind: [air.x, air.y, air.z], gust: still ? 0 : gust, time: this.time } });
  }

  /** nothing simulated (the cloth off, or nothing worn to simulate) */
  stop(): void {
    this.serial = ++serials;
    this.ready = false;
    this.out = 0;
    this.rest = [];
    this.pool(0);
    this.told({ state: 'off', ms: 0, free: 0, carried: [] });
  }

  dispose(): void { this.stop(); }
}
