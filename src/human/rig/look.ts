// The head's and eyes' look-at (PROMPT §5.4 "head/eye look-at with natural saccades and blink coupling", ADR-0013):
// - **The gaze jumps; the head follows.** A new target is taken by a saccade: the eyes reach it in the main sequence's
//   time (about 21 ms + 2.2 ms a degree: Carpenter, "Movements of the Eyes", 1988; Bahill et al. 1975), the head
//   turning after them, slower and smooth (a critically damped follow, a third of a second).
// - **The eyes hold the target as the head moves** (the vestibulo-ocular reflex): between saccades the gaze stays on
//   the target in the world, so the eyes turn against the head; a target moving slowly is followed (smooth pursuit,
//   up to 30°/s), faster it is caught by saccades.
// - **Within reach.** The eyes turn as far as their look shapes go (30° in and out, 25° up, 30° down: the manifest's),
//   at most 15° to 20° kept as they settle; the head and the neck take the rest, together, within the age's limits
//   (limits.ts: the neck's share 0.35, the head's 0.65). `eyesOnly` keeps the head still.
// - **Blinks come with big gaze shifts** (Evinger et al., "Eyelid movements", Exp Brain Res 1994: few under 25°,
//   nearly every one past 33°), a quick one as the saccade starts.
// The answer is the head's and the neck's turns (Clay's head controls: nod down +X, turn left +Y) and ARKit's look and
// blink weights, for the pose and the face.
import type { V3 } from '../../npc/pose';
import type { Limits } from './limits';
import { blinkProfile } from '../expressions';

export interface LookOptions { eyesOnly?: boolean }
export interface LookOut {
  /** the head's turn (degrees: nod down +, turn to their left +), the neck's and the head's together */
  nod: number; turn: number;
  /** the eyes' turn in the head (degrees: to their left +, up +) */
  eyeYaw: number; eyePitch: number;
  /** ARKit weights: the looks and a blink coupled to the gaze */
  weights: Record<string, number>;
}

/** the eyes' reach (degrees: the look shapes' at 1) and how far they rest off centre before the head takes over */
const EYE = { out: 30, up: 25, down: 30, rest: 17 };
/** the head's follow (s to settle) and the smooth pursuit's top speed (°/s) */
const HEAD_T = 0.33, PURSUIT = 30;
/** the main sequence (ms): a saccade's time by its size */
export const saccadeMs = (deg: number) => 21 + 2.2 * Math.abs(deg);
/** the chance a gaze shift of `deg` brings a blink */
export const blinkChance = (deg: number) => Math.max(0, Math.min(1, (Math.abs(deg) - 25) / 8));

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * a look-at, stepped each frame: the head's and the eyes' state, their target. Directions are given as yaw and pitch
 * (degrees) from the chest's forward; `dirTo` makes them from points
 */
export class LookAt {
  /** the gaze in the world (the eyes' line, from the chest's forward) and the head's */
  private gaze: [number, number] = [0, 0];
  private head: [number, number] = [0, 0];
  private headV: [number, number] = [0, 0];
  private sac: { from: [number, number]; to: [number, number]; t0: number; ms: number } | null = null;
  private blinkT0 = -1;
  private seed = 1;
  constructor(private limits: Limits | null = null, readonly o: LookOptions = {}) {}
  setLimits(l: Limits | null): void { this.limits = l; }
  /** the head's reach (degrees), the neck's and the head's limits together */
  private reach(): { turn: number; up: number; down: number } {
    const l = this.limits;
    if (!l?.head || !l.neck) return { turn: 80, up: 60, down: 50 };
    return { turn: l.head.y[1] + l.neck.y[1], up: -(l.head.x[0] + l.neck.x[0]), down: l.head.x[1] + l.neck.x[1] };
  }
  /** step to `now` (s) looking toward `want` (yaw, pitch: degrees from the chest's forward, to their left +, up +); null:
   *  ahead, resting */
  step(now: number, dt: number, want: [number, number] | null): LookOut {
    const w: [number, number] = want ?? [0, 0];
    // a saccade when the gaze is off the target by more than pursuit can close this frame
    const off = Math.hypot(w[0] - this.gaze[0], w[1] - this.gaze[1]);
    if (!this.sac && off > Math.max(1, PURSUIT * dt * 1.5)) {
      const amp = off, ms = saccadeMs(amp);
      this.sac = { from: [...this.gaze], to: [...w], t0: now, ms };
      if (rand(this.seed++) < blinkChance(amp)) this.blinkT0 = now;
    }
    if (this.sac) {
      const u = clamp(((now - this.sac.t0) * 1000) / this.sac.ms, 0, 1);
      // (a saccade's speed rises and falls: a smooth step in time)
      const s = u * u * (3 - 2 * u);
      this.gaze = [lerp(this.sac.from[0], this.sac.to[0], s), lerp(this.sac.from[1], this.sac.to[1], s)];
      if (u >= 1) this.sac = null;
    } else {
      // smooth pursuit
      const k = Math.min(1, (PURSUIT * dt) / Math.max(1e-6, off));
      this.gaze = [lerp(this.gaze[0], w[0], k), lerp(this.gaze[1], w[1], k)];
    }
    // the head: toward the gaze less what the eyes keep, within its reach (none with eyesOnly)
    const r = this.reach();
    let hy = 0, hp = 0;
    if (!this.o.eyesOnly) {
      const ex = w[0] - clamp(w[0], -EYE.rest, EYE.rest), ep = w[1] - clamp(w[1], -EYE.rest * 0.6, EYE.rest * 0.6);
      hy = clamp(ex, -r.turn, r.turn);
      hp = clamp(ep, -r.down, r.up);
    }
    // (critically damped: ω = 4.6 / settle time)
    const om = 4.6 / HEAD_T;
    for (const [i, goal] of [[0, hy], [1, hp]] as const) {
      const a = om * om * (goal - this.head[i]) - 2 * om * this.headV[i];
      this.headV[i] += a * dt;
      this.head[i] += this.headV[i] * dt;
    }
    // the eyes: the gaze less the head (the reflex), within their reach
    const eyeYaw = clamp(this.gaze[0] - this.head[0], -EYE.out, EYE.out);
    const eyePitch = clamp(this.gaze[1] - this.head[1], -EYE.down, EYE.up);
    const weights: Record<string, number> = {};
    for (const side of ['Left', 'Right'] as const) {
      const toward = eyeYaw > 0 ? (side === 'Left' ? 'Out' : 'In') : side === 'Left' ? 'In' : 'Out';
      weights[`eyeLook${toward}${side}`] = Math.abs(eyeYaw) / EYE.out;
      weights[`eyeLook${eyePitch > 0 ? 'Up' : 'Down'}${side}`] = Math.abs(eyePitch) / (eyePitch > 0 ? EYE.up : EYE.down);
    }
    // the coupled blink, from the saccade's start (blinkProfile's: 0.26 s, in seconds)
    if (this.blinkT0 >= 0) {
      const u = now - this.blinkT0;
      if (u > 0.26) this.blinkT0 = -1;
      else { const b = blinkProfile(u); weights.eyeBlinkLeft = b; weights.eyeBlinkRight = b; }
    }
    // (nod down is +; the head's pitch up is +)
    return { nod: -this.head[1], turn: this.head[0], eyeYaw, eyePitch, weights };
  }
  /** the head and the eyes back ahead at once */
  reset(): void { this.gaze = [0, 0]; this.head = [0, 0]; this.headV = [0, 0]; this.sac = null; this.blinkT0 = -1; }
}

/** a point's yaw and pitch (degrees) from `from` (the eyes' middle), in a frame whose forward is `fwd` and up `up`
 *  (the chest's), to their left + and up + */
export function dirTo(from: V3, p: V3, fwd: V3 = [0, 0, 1], up: V3 = [0, 1, 0]): [number, number] {
  const d: V3 = [p[0] - from[0], p[1] - from[1], p[2] - from[2]];
  const left: V3 = [up[1] * fwd[2] - up[2] * fwd[1], up[2] * fwd[0] - up[0] * fwd[2], up[0] * fwd[1] - up[1] * fwd[0]];
  const f = d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2], l = d[0] * left[0] + d[1] * left[1] + d[2] * left[2], u = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
  return [(Math.atan2(l, f) * 180) / Math.PI, (Math.atan2(u, Math.hypot(f, l)) * 180) / Math.PI];
}

/** the head's turn as Clay's head controls (which part it between the neck and the head: limits.ts NECK_SHARE) */
export const headControls = (o: Pick<LookOut, 'nod' | 'turn'>): Record<string, number> => ({ headNod: o.nod, headTurn: o.turn });

function rand(i: number): number {
  let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
