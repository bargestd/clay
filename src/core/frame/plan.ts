// The plan of the frame (docs/core/README.md part 4): what runs in a frame is what something needs in that frame. A pass, a bake, an upload or a choice says once, where it is made, what it
// needs (the sun, rain, water in the picture) and what makes its last result old (the camera has gone or turned so far, something changed, so many frames went by). `due()` answers the
// rest: resting is what happens by itself. Frames going by are no reason; a part that has to run in every one says why (`always`).
//
//   const mirror = plan.part('pool mirror', { needs: WET | LOW });
//   const pieces = plan.part('ground pieces', { gone: 0.05, turned: 0.0005 });
//   ... in the frame: if (mirror.due()) ...;   if (pieces.due(terrain.version)) ...
//
// `due` is a mask, a count and at most one distance; nothing is allocated. Parts due every so many frames get turns of their own, so that two of them never fall into one frame.

/** what there is in this frame, one bit each */
export const SUN = 1, NIGHT = 2, RAIN = 4, WET = 8, WATER = 16, OUTSIDE = 32, LOW = 64, PICTURE = 128, TIME = 256;
const NAMES = ['the sun', 'night', 'rain', 'wet ground', 'water in the picture', 'the open air', 'the ground near', 'the picture shown', 'time running'];

export interface Asks {
  /** bits that must all be there. The picture being shown is asked for by itself: `hidden: true` for what must go on under the map */
  needs?: number;
  hidden?: boolean;
  /** old once the camera has gone this far (m), or turned this far (radians) */
  gone?: number;
  turned?: number;
  /** old after this many frames */
  every?: number;
  /** runs in every frame its needs are met, for this reason */
  always?: string;
}

/** where the camera is, as last told (three's axes): its place, its way ahead and up, and its angle */
const eye = new Float64Array(10);

export class Part {
  /** times it ran and rested */
  ran = 0;
  rested = 0;
  private readonly was = new Float64Array(10);
  private seen: unknown = undefined;
  private last = -1e9;
  private readonly mask: number;
  private readonly cos: number;
  readonly name: string;
  readonly asks: Asks;
  private readonly plan: Plan;
  private readonly turn: number;
  constructor(name: string, asks: Asks, plan: Plan, turn: number) {
    this.name = name; this.asks = asks; this.plan = plan; this.turn = turn;
    this.mask = (asks.needs ?? 0) | (asks.hidden ? 0 : PICTURE); this.cos = Math.cos(asks.turned ?? 0);
    if (!asks.always && asks.needs === undefined && asks.gone === undefined && asks.turned === undefined && asks.every === undefined) throw new Error(`${name}: nothing says when it is due`);
  }

  /** whether it runs in this frame. `version`: whatever its result is made of besides, another when that is */
  due(version?: unknown): boolean {
    const p = this.plan, a = this.asks;
    if ((this.mask & p.now) !== this.mask || !(a.always !== undefined || this.old(version))) { this.rested++; return false; }
    this.ran++; this.last = p.frame; this.seen = version; this.was.set(eye); return true;
  }
  /** its last result is no good any more: it runs as soon as its needs are met */
  forget(): void { this.last = -1e9; }

  private old(version: unknown): boolean {
    const a = this.asks, w = this.was, p = this.plan;
    if (this.last < 0 || version !== this.seen) return true;
    if (a.every !== undefined && p.frame - this.last >= a.every && (a.every < 3 || (p.frame + this.turn) % a.every === 0 || p.frame - this.last >= 2 * a.every)) return true;
    if (a.gone !== undefined) { const x = eye[0] - w[0], y = eye[1] - w[1], z = eye[2] - w[2]; if (x * x + y * y + z * z > a.gone * a.gone) return true; }
    if (a.turned !== undefined) {
      if (eye[9] !== w[9]) return true;
      if (a.turned === 0) { for (let i = 3; i < 9; i++) if (eye[i] !== w[i]) return true; } else if (eye[3] * w[3] + eye[4] * w[4] + eye[5] * w[5] < this.cos || eye[6] * w[6] + eye[7] * w[7] + eye[8] * w[8] < this.cos) return true;
    }
    // (needs alone: in every frame they are met)
    return a.gone === undefined && a.turned === undefined && a.every === undefined && version === undefined;
  }
}

export class Plan {
  now = PICTURE | TIME;
  frame = 0;
  private readonly parts: Part[] = [];

  part(name: string, asks: Asks): Part {
    // (turns: each a golden step from the last, so any few that share a beat are spread over it)
    const p = new Part(name, asks, this, Math.floor(this.parts.length * 0.618033988 * (asks.every ?? 1) + this.parts.length)); this.parts.push(p); return p;
  }

  /** once a frame, after the camera is where it draws from: its world matrix and its projection, and what there is */
  begin(world: ArrayLike<number>, projection: ArrayLike<number>, now: number): void {
    this.frame++; this.now = now; const m = world;
    eye[0] = m[12]; eye[1] = m[13]; eye[2] = m[14]; eye[3] = m[8]; eye[4] = m[9]; eye[5] = m[10]; eye[6] = m[4]; eye[7] = m[5]; eye[8] = m[6]; eye[9] = projection[5] * 4096 + projection[0];
  }
  /** what is known only on the way through the frame */
  also(bits: number, on: boolean): void { this.now = on ? this.now | bits : this.now & ~bits; }

  /** for the tools: each part, the share of frames it ran in since the last asking, and what it waits for now */
  stats(): { name: string; ran: number; of: number; waits: string }[] {
    return this.parts.map((p) => {
      const o = { name: p.name, ran: p.ran, of: p.ran + p.rested, waits: NAMES.filter((_, i) => ((p.asks.needs ?? 0) | (p.asks.hidden ? 0 : PICTURE)) & (1 << i) & ~this.now).join(', ') };
      p.ran = p.rested = 0; return o;
    });
  }
}

/** the game's; main.ts begins it */
export const plan = new Plan();
