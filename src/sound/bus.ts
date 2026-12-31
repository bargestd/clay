// The sound bus: one SharedArrayBuffer the street-life worker and the game worker write what is heard into, and the
// audio thread reads (src/sound/mixer.worklet.ts, which hands it to wasm/accra-audio). Nothing crosses the main thread
// once it is made: the page only makes it and hands it out (src/sound/mixer.ts).
//
//   Int32 header: the street's sequence, the game's sequence (each odd while its writer is writing: a seqlock), how
//   many one-shots the game has written in all, and how many the street has (its horns);
//   then the engine records, ENG_CAP of ENG_REC floats (wasm/accra-audio layout.rs): the street's first ENG_STREET, the
//   game's after them;
//   then three rings of SHOT_RING one-shot records, SHOT_REC floats each: the game's, the street's, the page's own (one writer each);
//   then what runs on (RUN_CAP of RUN_REC floats: a reel, its line), the game's, whole when its engine records are.

export const ENG_CAP = 16;
export const ENG_STREET = 12;
export const ENG_GAME = ENG_CAP - ENG_STREET;
export const ENG_REC = 12;
export const E = { id: 0, kind: 1, seed: 2, speed: 3, acc: 4, rpm: 5, gear: 6, dist: 7, pan: 8, radial: 9, flags: 10, fade: 11 } as const;
/** with EF.rpm the record's revs and gear are the physics', and `acc` is the throttle */
export const EF = { rpm: 1, own: 2, off: 4, brake: 8 } as const;
/** the vehicles' kinds: the street's roles (wasm/accra-sim lib.rs M_*) */
export const K = { sedan: 0, hatch: 1, suv: 2, pickup: 3, trotro: 4, truck: 5, bus: 6, moto: 7, train: 8 } as const;

export const SHOT_REC = 9;
export const SHOT_RING = 64;
export const SH = {
  crash: 1, glass: 2, body: 3, fall: 4, shove: 5, scuffle: 6, grunt: 7, shout: 8, argue: 9, gasp: 10, clang: 11, wood: 12,
  leaves: 13, starter: 14, door: 15, horn: 16, bump: 17,
  /** into the water: something small; a hand, a fish (param to 1) or a body (over 1); a rod swung, a line breaking, a fish slapping about */
  /** air let go: a train's brakes, its doors */
  air: 23,
  plop: 18, splash: 19, cast: 20, snap: 21, flop: 22,
  /** and from here on a thing struck, dropped, broken or dragged, one kind a sound set of the materials (wasm/accra-phys matter/table.rs SETS); param: its pitch, + 10 for the harder recordings */
  matter: 24,
} as const;
/** what runs on for as long as it is written (wasm/accra-audio run.rs): which, how fast against its recording, how loud, how far, from which side */
export const RUN_CAP = 4;
export const RUN_REC = 5;
export const R = { what: 0, rate: 1, level: 2, dist: 3, pan: 4 } as const;
/** (4 on a train's: wheels rolling, brakes squealing, the horn, the driver's buzzer, the doors' warning) */
export const RUN = { reel: 1, runs: 2, cast: 3, roll: 4, squeal: 5, horn: 6, buzz: 7, warn: 8 } as const;

export const HDR = { streetSeq: 0, gameSeq: 1, shots: 2, streetShots: 3, pageShots: 4 } as const;
const HDR_LEN = 8;
const ENG_AT = HDR_LEN * 4;
const RING_AT = ENG_AT + ENG_CAP * ENG_REC * 4;
const RUN_AT = RING_AT + 3 * SHOT_RING * SHOT_REC * 4;
/** what walls keep from the ear of each engine (0 .. 1), then how shut in the ear is and how big its room (m): the game's,
 *  by rays in its collision (src/workers/kit.ts; wasm/accra-audio room.rs) */
export const HEAR_LEN = ENG_CAP + 2;
const HEAR_AT = RUN_AT + RUN_CAP * RUN_REC * 4;
export const BUS_BYTES = HEAR_AT + HEAR_LEN * 4;

export interface BusViews {
  hdr: Int32Array;
  eng: Float32Array;
  /** the game's ring, the street's, the page's */
  ring: Float32Array;
  streetRing: Float32Array;
  pageRing: Float32Array;
  runs: Float32Array;
  hear: Float32Array;
}

export function busViews(sab: SharedArrayBuffer): BusViews {
  return {
    hdr: new Int32Array(sab, 0, HDR_LEN),
    eng: new Float32Array(sab, ENG_AT, ENG_CAP * ENG_REC),
    ring: new Float32Array(sab, RING_AT, SHOT_RING * SHOT_REC),
    streetRing: new Float32Array(sab, RING_AT + SHOT_RING * SHOT_REC * 4, SHOT_RING * SHOT_REC),
    pageRing: new Float32Array(sab, RING_AT + 2 * SHOT_RING * SHOT_REC * 4, SHOT_RING * SHOT_REC),
    runs: new Float32Array(sab, RUN_AT, RUN_CAP * RUN_REC),
    hear: new Float32Array(sab, HEAR_AT, HEAR_LEN),
  };
}

/** A worker's end: its engine records (between `begin` and `end`), and one-shots */
export class BusWriter {
  readonly v: BusViews;
  /** this writer's engine records (the street's or the game's) */
  readonly eng: Float32Array;
  /** what runs on (the game's alone writes it) */
  readonly runs: Float32Array;
  private readonly seq: number;
  private readonly count: number;
  private readonly ring: Float32Array;

  /** `page`: the page's own, which has one-shots only */
  constructor(sab: SharedArrayBuffer, game: boolean, page = false) {
    this.v = busViews(sab);
    this.seq = game ? HDR.gameSeq : HDR.streetSeq;
    this.count = page ? HDR.pageShots : game ? HDR.shots : HDR.streetShots;
    this.ring = page ? this.v.pageRing : game ? this.v.ring : this.v.streetRing;
    this.eng = game ? this.v.eng.subarray(ENG_STREET * ENG_REC) : this.v.eng.subarray(0, ENG_STREET * ENG_REC);
    this.runs = this.v.runs;
  }

  begin(): void { Atomics.add(this.v.hdr, this.seq, 1); }
  end(): void { Atomics.add(this.v.hdr, this.seq, 1); }

  /** a one-shot, into this writer's own ring */
  shot(kind: number, strength: number, dist: number, pan: number, seed: number, delay = 0, param = 0, secs = 0, behind = 0): void {
    const n = Atomics.load(this.v.hdr, this.count), o = (n % SHOT_RING) * SHOT_REC, r = this.ring;
    r[o] = kind; r[o + 1] = strength; r[o + 2] = dist; r[o + 3] = pan; r[o + 4] = seed & 0xffffff; r[o + 5] = delay; r[o + 6] = param; r[o + 7] = secs; r[o + 8] = behind;
    Atomics.store(this.v.hdr, this.count, n + 1);
  }
}

/** messages the page sends a worker about the bus: where it is (null: nothing more to write), and the preset's caps */
export interface SoundMsg { type: 'sound'; sab: SharedArrayBuffer | null; voices: number; reach: number; /** splashes heard a second at most (Quality.splashSounds); 0: none, nor the reel */ splashes: number }
