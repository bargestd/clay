// The game worker and the street-life worker, talking to each other without the main thread (Quality.gameTraffic):
// the page makes a MessageChannel once both are running and hands one end to each (src/game/game.ts), with a
// SharedArrayBuffer when it is cross-origin isolated. Two blocks of numbers cross:
//   - the obstacles (game -> street, every tick of the game worker): the player's vehicle or the player on foot, then
//     the game's other vehicles and its people off their feet (wasm/accra-phys traffic.rs traffic_obstacles); the
//     street's vehicles brake for them and its walkers step aside (wasm/accra-sim game.rs);
//   - the near list (street -> game, after every street step, 20 a second): the street's cars within 60 m of the
//     player and its people within 40 m, with their last two places, which the game stands colliders at.
// And commands as messages, a few a minute: a car or a person taken by the game, a person handed back.
//
// With shared memory each block is a seqlock (the writer makes its count odd while it writes); the reader copies when
// the count is even and the same after the copy. Without it the blocks travel as messages: the street posts each near
// list and the game answers with its obstacles, buffers going back and forth.
//
// The layouts mirror wasm/accra-sim/src/game.rs and wasm/accra-phys/src/traffic.rs: keep the three in step.

/** obstacles: a header (count, the physics' time), then OB_REC floats each (east, north, height, the way it faces as a
 *  unit (east, north), half its length and width, its velocity (east, north), kind: 1 a vehicle, 2 a person, 3 a thing
 *  knocked down (a pole, a light, a sign, a palm), two unused, then the room beyond its faces ahead, behind, left and
 *  right of the way it faces (m; -1 not measured yet)) */
export const OB_CAP = 48, OB_REC = 16, OB_LEN = 4 + OB_CAP * OB_REC;
/** the near list: a header (vehicles, people, the street's time), then the vehicles' records, then the people's */
export const NV_CAP = 32, NV_REC = 16, NP_CAP = 24, NP_REC = 24;
export const NV_OFF = 4, NP_OFF = NV_OFF + NV_CAP * NV_REC, NEAR_LEN = NP_OFF + NP_CAP * NP_REC;
/** commands (game -> street), CMD_REC floats each: what, the street's slot and key, then for a person handed back their
 *  place (east, north, height) and yaw */
export const CMD_REC = 8;
export const CMD = { takeCar: 1, takePerson: 2, givePerson: 3, alarm: 4 } as const;
/** obstacles older than this are not believed (the game stopped, or its worker stalled): ms */
const STALE_MS = 400;

/** bytes of the shared block: the two counts, the obstacles' time (a double), the obstacles, the near list */
const OB_AT = 16 + 8, NEAR_AT = OB_AT + OB_LEN * 4;
export const LINK_BYTES = NEAR_AT + NEAR_LEN * 4;

/** the workers' common clock (ms) */
const clock = (): number => performance.timeOrigin + performance.now();

export type LinkMessage =
  | { type: 'cmd'; c: Float32Array }
  | { type: 'obs'; buf: ArrayBuffer; t: number }
  | { type: 'near'; buf: ArrayBuffer };

export class Link {
  private readonly ctl: Int32Array | null;
  private readonly obsT: Float64Array | null;
  private readonly obs: Float32Array;
  private readonly near: Float32Array;
  private seenNear = -1;
  /** a near list read out of shared memory, kept only once it is known whole */
  private readonly scratch = new Float32Array(NEAR_LEN);
  /** (no shared memory) the newest block received, waiting to be read, and when the obstacles were sent (a block a
   *  message: twenty small ones a second each way, and only where the page is not isolated) */
  private got: Float32Array | null = null;
  private gotT = 0;
  /** commands from the game (the street's side) */
  onCmd: ((c: Float32Array) => void) | null = null;

  constructor(readonly port: MessagePort, sab: SharedArrayBuffer | null) {
    this.ctl = sab ? new Int32Array(sab, 0, 4) : null;
    this.obsT = sab ? new Float64Array(sab, 16, 1) : null;
    this.obs = sab ? new Float32Array(sab, OB_AT, OB_LEN) : new Float32Array(OB_LEN);
    this.near = sab ? new Float32Array(sab, NEAR_AT, NEAR_LEN) : new Float32Array(NEAR_LEN);
    port.onmessage = (e: MessageEvent) => this.receive(e.data as LinkMessage);
  }

  private receive(m: LinkMessage): void {
    if (m.type === 'cmd') this.onCmd?.(m.c);
    else if (m.type === 'near') {
      // (the game's side, without shared memory: the newest near list, and the obstacles back in answer)
      this.got = new Float32Array(m.buf);
      const out = new Float32Array(this.obs);
      this.port.postMessage({ type: 'obs', buf: out.buffer, t: this.gotT } satisfies LinkMessage, [out.buffer]);
    } else if (m.type === 'obs') {
      this.got = new Float32Array(m.buf);
      this.gotT = m.t;
    }
  }

  private write(block: Float32Array, src: Float32Array, at: number): void {
    const c = this.ctl!;
    Atomics.add(c, at, 1);
    block.set(src);
    Atomics.add(c, at, 1);
  }
  /** a copy of a block when it is not being written: false if it was (the next read takes it) */
  private read(block: Float32Array, dst: Float32Array, at: number): number {
    const c = this.ctl!;
    const s = Atomics.load(c, at);
    if (s & 1) return -1;
    dst.set(block);
    return Atomics.load(c, at) === s ? s : -1;
  }

  // ---- the game worker's side

  /** this tick's obstacles (OB_LEN floats, wasm traffic_obstacles) */
  putObs(src: Float32Array): void {
    if (this.ctl) {
      this.write(this.obs, src, 0);
      this.obsT![0] = clock();
    } else {
      this.obs.set(src);
      this.gotT = clock();
    }
  }
  /** a near list newer than the last one taken, copied into `dst` (wasm traffic_near_ptr): whether there was one */
  takeNear(dst: Float32Array): boolean {
    if (this.ctl) {
      const s = Atomics.load(this.ctl, 1);
      if (s === this.seenNear) return false;
      const got = this.read(this.near, this.scratch, 1);
      if (got < 0) return false;
      this.seenNear = got;
      dst.set(this.scratch);
      return true;
    }
    if (!this.got) return false;
    dst.set(this.got);
    this.got = null;
    return true;
  }
  /** commands for the street */
  putCmd(c: Float32Array): void {
    this.port.postMessage({ type: 'cmd', c } satisfies LinkMessage, [c.buffer as ArrayBuffer]);
  }

  // ---- the street worker's side

  /** the obstacles into `dst` (wasm game_obs_ptr): how many hold (0 when the game is off or they are stale) */
  takeObs(dst: Float32Array): number {
    if (this.ctl) {
      // (stale, or being written as it was read: none this step)
      if (!(clock() - this.obsT![0] < STALE_MS) || this.read(this.obs, dst, 0) < 0) return 0;
    } else {
      if (!this.got || !(clock() - this.gotT < STALE_MS)) return 0;
      dst.set(this.got);
    }
    return dst[0];
  }
  /** the step's near list (wasm game_near_ptr) */
  putNear(src: Float32Array): void {
    if (this.ctl) this.write(this.near, src, 1);
    else {
      const out = new Float32Array(src);
      this.port.postMessage({ type: 'near', buf: out.buffer } satisfies LinkMessage, [out.buffer]);
    }
  }
}
