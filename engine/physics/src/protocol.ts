// What crosses between the page and the physics worker, and the layouts of the buffers both read. Every offset here
// mirrors one in the crate (crate/src/world.rs, crate/src/api.rs); change both together.

// ---- the snapshot (world.rs): a header, then ITEM_REC floats for each item slot in use
export const SNAP_HEAD = 8;
export const ITEM_REC = 8;
export const H = { time: 0, steps: 1, slots: 2, layout: 3 } as const;
/** an item slot's state float: 0 empty, 1 alive, 2 asleep; plus its generation x 16 */
export const stateOf = (f: number) => f & 15;
export const genOf = (f: number) => f >> 4;

// ---- events (world.rs)
export const EV_REC = 12;
export const EV = { impact: 1, break: 2, removed: 3, added: 4, creature: 10 } as const;

// ---- spawning (api.rs): the head of `params`, then PRIM_REC floats a primitive
export const SPAWN_HEAD = 21;
export const PRIM_REC = 13;

// ---- items and primitives (world.rs)
export const K = { static: 1, prop: 2, part: 3, vehicle: 4, virtual: 5, debris: 6 } as const;
/** box: half extents; sphere: radius; capsule and cylinder: half height (along y), radius; round box: half extents and
 *  rounding */
export const P = { box: 0, sphere: 1, capsule: 2, cylinder: 3, roundbox: 4, plane: 5 } as const;
export const O = { none: 0, creature: 1, vehicle: 2 } as const;

// ---- materials (material.rs), by index
export const MATERIALS = ['default', 'concrete', 'wood', 'steel', 'rubber', 'glass', 'plastic', 'ice', 'flesh', 'foam', 'asphalt', 'mud', 'tyre',
  'crush', 'sole', 'bearing'] as const;
export type MaterialName = (typeof MATERIALS)[number];
/** density (kg/m3), friction, restitution, as material.rs has them */
export const MATERIAL_PROPS: readonly [number, number, number][] = [
  [1000, 0.6, 0.2], [2400, 0.8, 0.15], [700, 0.5, 0.35], [7850, 0.45, 0.3], [1100, 1.0, 0.8], [2500, 0.4, 0.25], [950, 0.35, 0.45],
  [917, 0.03, 0.1], [1050, 0.7, 0.05], [60, 0.9, 0.1], [2300, 0.9, 0.1], [1800, 0.35, 0.0], [1100, 1.0, 0.3], [600, 0.5, 0.0], [1100, 1.1, 0.02],
  [7850, 0.15, 0.95]];
export const MAT = Object.fromEntries(MATERIALS.map((m, i) => [m, i])) as Record<MaterialName, number>;

// ---- joints (body.rs)
export const J = { fixed: 0, hinge: 1, ball: 2, slider: 3, rope: 4 } as const;

export interface Prim {
  shape: number;
  dims: [number, number, number, number];
  /** position and rotation (x y z w) in the item's frame */
  pos: [number, number, number];
  rot: [number, number, number, number];
  tint: number;
}

export interface ItemDesc {
  id: number;
  kind: number;
  material: number;
  okind: number;
  owner: number;
  part: number;
  gen: number;
  prims: Prim[];
}

export interface BodySpec {
  prims: Prim[];
  material?: number;
  fixed?: boolean;
  ccd?: boolean;
  kind?: number;
  /** kg; 0 or absent: from the material's density */
  mass?: number;
  pos: [number, number, number];
  rot?: [number, number, number, number];
  vel?: [number, number, number];
  angvel?: [number, number, number];
  linearDamping?: number;
  angularDamping?: number;
}

/** a call the page makes on the worker's Physics: the function, its number arguments, and floats for `params` */
export interface CallMsg { type: 'call'; id: number; fn: string; args: number[]; params?: Float32Array; out?: number }

export type ToWorker =
  | { type: 'init'; maxItems: number; sab: SharedArrayBuffer | null }
  | CallMsg
  | { type: 'clock'; scale: number; paused: boolean }
  | { type: 'step'; n: number }
  /** the step's work: `steps` steps back to back on a woken core, timed one by one (the world moves on by them) */
  | { type: 'measure'; id: number; steps: number }
  | { type: 'snapBack'; buf: ArrayBuffer };

export type FromWorker =
  | { type: 'ready'; snapCap: number }
  | { type: 'reply'; id: number; value: number | boolean | string; out?: Float32Array }
  | { type: 'items'; added: ItemDesc[]; removed: number[] }
  | { type: 'events'; data: Float32Array }
  | { type: 'snap'; buf: ArrayBuffer }
  | { type: 'stats'; stepMs: number; steps: number; time: number; items: number }
  | { type: 'error'; message: string };

// ---- the shared snapshot: a control block of Int32 (latest slot, then each slot's write count), then SLOTS buffers
export const SLOTS = 3;
export const CTL = 4;
export function sharedBytes(snapCap: number): number {
  return CTL * 4 + SLOTS * snapCap * 4;
}

/** packs a body for `params` (SPAWN_HEAD, then PRIM_REC a primitive) */
export function packBody(b: BodySpec): Float32Array {
  const p = new Float32Array(SPAWN_HEAD + b.prims.length * PRIM_REC);
  const r = b.rot ?? [0, 0, 0, 1], v = b.vel ?? [0, 0, 0], w = b.angvel ?? [0, 0, 0];
  p.set([b.prims.length, b.material ?? 0, b.fixed ? 1 : 0, b.ccd ? 1 : 0, b.kind ?? K.prop, b.mass ?? 0, ...b.pos, ...r, ...v, ...w,
    b.linearDamping ?? 0, b.angularDamping ?? 0.05]);
  b.prims.forEach((q, k) => p.set([q.shape, ...q.dims, ...q.pos, ...q.rot, q.tint], SPAWN_HEAD + k * PRIM_REC));
  return p;
}

/** reads `describe`'s output */
export function unpackItem(id: number, o: Float32Array): ItemDesc {
  const n = o[6];
  const prims: Prim[] = [];
  for (let k = 0; k < n; k++) {
    const b = 7 + k * PRIM_REC;
    prims.push({ shape: o[b], dims: [o[b + 1], o[b + 2], o[b + 3], o[b + 4]], pos: [o[b + 5], o[b + 6], o[b + 7]], rot: [o[b + 8], o[b + 9], o[b + 10], o[b + 11]], tint: o[b + 12] });
  }
  return { id, kind: o[0], material: o[1], okind: o[2], owner: o[3], part: o[4], gen: o[5], prims };
}

/** a primitive at the item's origin, or placed */
export const prim = (shape: number, dims: number[], pos: [number, number, number] = [0, 0, 0], rot: [number, number, number, number] = [0, 0, 0, 1], tint = 0): Prim =>
  ({ shape, dims: [dims[0] ?? 0, dims[1] ?? 0, dims[2] ?? 0, dims[3] ?? 0], pos, rot, tint });

// ---- creatures (crate/src/api.rs creature_*, creature/nerves)
/** the nervous system's modes, by number */
export const MODES = ['stand', 'fall', 'air', 'ground', 'limp', 'get up', 'move', 'ride'] as const;
/** a creature's report (api.rs creature_report): offsets of what it carries */
export const CR = {
  mode: 0, modeT: 1, cpX: 2, cpZ: 3, cpIn: 4, swing: 5, steps: 6, conscious: 7, arousal: 8, pain: 9, fatigue: 10, threat: 11, layers: 12,
  comX: 13, comY: 14, comZ: 15, speed: 16, tilt: 17, orient: 18, weak: 19,
  lean: 20, groundY: 21, toX: 22, toY: 23, toZ: 24, polyN: 25, polyX: 26, polyZ: 27, velX: 28, velY: 29, velZ: 30, shiftX: 31, shiftZ: 32, poly: 33,
  /** the get-up helper's or a moving body's pins' force, against the body's weight */
  help: 65,
  /** moving on a clip (nerves/moving.rs): how far the pelvis is off its path (m), how far up to speed (0..1), whether
   *  it is asked to move */
  off: 66, go: 67, wants: 68,
  /** in its kinematic tier (its parts following its clip exactly) */
  kin: 69,
  /** stumbling on in its walk after a knock (0..1: how much the pins have eased off) */
  stumble: 70,
} as const;
export const CREATURE_REPORT = 33 + 32 + 6;
/** what a motion clip is for (crate/src/creature/clip.rs ClipUse), by the bake's `use` */
export const CLIP_USE: Record<string, number> = { back: 0, front: 1, prone: 2, walk: 3, run: 4 };
/** vehicles' kinds (vehicle.rs Kind), and how far each one's front stands ahead of its middle (m) */
export const VEHICLE = { saloon: 0, van: 1, bicycle: 2, motorbike: 3 } as const;
export const VEHICLE_FRONT = [2.3, 2.5, 0.86, 0.94];
/** floats a joint in creature_joints: now x y z, target x y z (rad), effort (share of strength), load held (N m) */
export const JOINT_REC = 8;
/** a nervous-system number as the crate describes it (params.rs) */
export interface NerveDef { key: string; group: string; label: string; unit: string; def: number; min: number; max: number; doc: string }

