// Retargeting Clay's clips across proportions (PROMPT §5.4, ADR-0013): a clip made on the rig's adult plays on any
// body, a child's included.
// - **The legs' ratio**: the body's leg (hip joint to knee, knee to ankle, the ankle's height) over the rig's. The
//   hips' moves are scaled by it, and the ground speed is the clip's stride times it, a cycle a stride.
// - **The contacts**: found once a clip on the rig itself, where an ankle is low and still on the ground as the clip
//   travels (its stride along +Z).
// - **The feet locked**: through a contact the ankle is held where it came down, the leg solved to it (two bones, the
//   knee toward where it is), blended in and out at the contact's ends (two frames; a quarter of a short contact).
// - **Measured**: how far an ankle slides through its contacts on the ground, with the locks and without, at 120 Hz.
import { B, len, sub, type V3 } from '../../npc/pose';
import { jointOf, poseMatrices, type PoseData } from '../../editor/rig/skeleton';
import { LIMITED, type Limits } from './limits';
import { clampPose, solveLimb } from './ik';
import type { ClipInfo, Clips } from './clips';

type Foot = 'footL' | 'footR';
const FEET: readonly Foot[] = ['footL', 'footR'];
const at = (r: ArrayLike<number>, b: number): V3 => [r[b * 3], r[b * 3 + 1], r[b * 3 + 2]];

/** a skeleton's leg (m): hip joint to knee, knee to ankle, the ankle over the floor (both sides' mean; the rest stands
 *  on y 0) */
export function legLength(rest: ArrayLike<number>): number {
  let s = 0;
  for (const [t, k, f] of [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]]) s += len(sub(at(rest, k), at(rest, t))) + len(sub(at(rest, f), at(rest, k))) + at(rest, f)[1];
  return s / 2;
}

/** a contact: a foot on the ground from frame `from` to `to` (whole frames; `to` past the clip's length runs into the
 *  next cycle of a loop) */
export interface Contact { foot: Foot; from: number; to: number }

/** the frames a lock blends in and out over: two, or a quarter of a short contact (a run's are three or four) */
const ramp = (k: Contact) => Math.min(2, (k.to - k.from) / 4);

/** how a clip's ground speed and its root's way are read: +Z, a stride a cycle */
const rootAt = (c: ClipInfo, f: number, k = 1): V3 => [0, 0, (c.stride * k * f) / c.len];

/** the contacts of a clip, on the rig: an ankle within 3 cm of its lowest and moving slower on the ground than a third
 *  of the clip's speed (a gap of a frame closed, a contact under three frames dropped) */
export function contactsOf(clips: Clips, c: ClipInfo): Contact[] {
  const loop = c.kind === 'loop';
  const n = c.len, ank: Record<Foot, V3[]> = { footL: [], footR: [] };
  for (let f = 0; f < n; f++) {
    const m = poseMatrices(clips.rest, clips.poseAt(c, f / clips.fps, loop));
    for (const ft of FEET) { const j = jointOf(m, clips.rest, B[ft]), r = rootAt(c, f); ank[ft].push([j[0] + r[0], j[1] + r[1], j[2] + r[2]]); }
  }
  const out: Contact[] = [];
  const speed = (c.stride / n) * clips.fps;
  for (const ft of FEET) {
    const a = ank[ft], low = Math.min(...a.map((p) => p[1]));
    const on = a.map((p, f) => {
      const q = f + 1 < n ? a[f + 1] : loop ? [a[0][0], a[0][1], a[0][2] + c.stride] : a[f];
      const v = Math.hypot(q[0] - p[0], q[2] - p[2]) * clips.fps;
      return p[1] < low + 0.03 && v < Math.max(0.15, speed / 3);
    });
    // (a gap of one frame closed)
    for (let f = 0; f < n; f++) if (!on[f] && on[(f + n - 1) % n] && on[(f + 1) % n] && (loop || (f > 0 && f < n - 1))) on[f] = true;
    // runs, a loop's last joined to its first
    const runs: [number, number][] = [];
    for (let f = 0; f < n; f++) if (on[f] && (f === 0 ? !(loop && on[n - 1]) : !on[f - 1])) {
      let e = f;
      while (e + 1 < f + n && on[(e + 1) % n] && (loop || e + 1 < n)) e++;
      runs.push([f, e]);
    }
    if (loop && on.every(Boolean)) runs.splice(0, runs.length, [0, n - 1]);
    for (const [s, e] of runs) if (e - s + 1 >= 3) out.push({ foot: ft, from: s, to: e });
  }
  return out;
}

export interface PlayOptions {
  /** the feet held through their contacts (true) */
  footLock?: boolean;
  /** the body's limits (null: none) */
  limits?: Limits | null;
  /** the legs' ratio, if not the bodies' own */
  ratio?: number;
}

export interface Sampled {
  /** the pose on the body (its own joints), the hips' move scaled */
  pose: PoseData;
  /** where the body's root has travelled (m, the world): along +Z by the stride times the ratio */
  root: V3;
  /** each foot's lock's weight now (0: free) */
  lock: Record<Foot, number>;
}

/** a clip played on a body whose street joints (the street rest: 18 or 48 × 3) are `own` */
export class ClipPlayer {
  readonly ratio: number;
  private contacts = new Map<string, Contact[]>();
  /** where each recent contact's ankle came down (a few kept) */
  private held = new Map<string, V3>();
  constructor(readonly clips: Clips, readonly own: ArrayLike<number>, readonly o: PlayOptions = {}) {
    this.ratio = o.ratio ?? legLength(own) / legLength(clips.rest);
  }
  /** the ground speed (m/s) of a clip on this body */
  speed(c: ClipInfo): number { return ((c.stride * this.ratio) / c.len) * this.clips.fps; }
  contactsOf(c: ClipInfo): Contact[] {
    let k = this.contacts.get(c.name);
    if (!k) { k = contactsOf(this.clips, c); this.contacts.set(c.name, k); }
    return k;
  }
  /** the clip's pose at frame `fr` (fractional, from the clip's start, past its length into the next cycles), on this
   *  body, scaled and limited, unlocked */
  free(c: ClipInfo, fr: number): PoseData {
    const p = this.clips.poseAt(c, fr / this.clips.fps);
    const q: PoseData = { ...p, at: [p.at[0] * this.ratio, p.at[1] * this.ratio, p.at[2] * this.ratio] };
    return this.o.limits ? clampPose(q, this.o.limits, LIMITED, this.own) : q;
  }
  rootAt(c: ClipInfo, fr: number): V3 { return rootAt(c, fr, this.ratio); }
  /** an ankle's place in the world at frame `fr`, unlocked */
  ankle(c: ClipInfo, fr: number, foot: Foot): V3 {
    const j = jointOf(poseMatrices(this.own, this.free(c, fr)), this.own, B[foot]), r = this.rootAt(c, fr);
    return [j[0] + r[0], j[1] + r[1], j[2] + r[2]];
  }
  /** the clip at time `t` (s, from its start; a loop runs on) on this body */
  sample(c: ClipInfo, t: number, footLock = this.o.footLock ?? true): Sampled {
    const fr = t * this.clips.fps, root = this.rootAt(c, fr);
    let pose = this.free(c, fr);
    const lock: Record<Foot, number> = { footL: 0, footR: 0 };
    if (!footLock) return { pose, root, lock };
    const n = c.len, cyc = Math.floor(fr / n), u = fr - cyc * n;
    for (const k of this.contactsOf(c)) {
      // (the contact this frame is in: this cycle's, or the last cycle's running into this one)
      let start: number | null = null;
      if (u >= k.from && u <= k.to) start = cyc * n + k.from;
      else if (u + n >= k.from && u + n <= k.to) start = (cyc - 1) * n + k.from;
      if (start === null) continue;
      const into = fr - start, left = k.to - k.from - into, rk = ramp(k);
      const w = Math.min(1, into / rk, left / rk);
      if (w <= 0) continue;
      const hk = `${c.name}|${k.foot}|${start}`;
      let held = this.held.get(hk);
      if (!held) { held = this.ankle(c, start, k.foot); this.held.set(hk, held); if (this.held.size > 16) this.held.delete(this.held.keys().next().value!); }
      const r = root;
      const target: V3 = [held[0] - r[0], held[1] - r[1], held[2] - r[2]];
      pose = solveLimb(pose, this.own, k.foot, { on: true, at: target, weight: w }, this.o.limits);
      lock[k.foot] = w;
    }
    return { pose, root, lock };
  }
  /**
   * how far each ankle slides on the ground through its contacts (mm, the largest over the contacts and the mean of
   * each contact's largest), `cycles` cycles at `hz`: with the locks and without
   */
  slide(c: ClipInfo, cycles = 2, hz = 120): { free: { max: number; mean: number }; locked: { max: number; mean: number }; contacts: number } {
    const out = { free: { max: 0, mean: 0 }, locked: { max: 0, mean: 0 }, contacts: 0 };
    const ks = this.contactsOf(c);
    for (const lockOn of [false, true]) {
      const worst: number[] = [];
      for (let cy = 0; cy < cycles; cy++) for (const k of ks) {
        const s0 = cy * c.len + k.from, s1 = cy * c.len + k.to;
        let first: V3 | null = null, most = 0;
        for (let t = s0 / this.clips.fps; t <= s1 / this.clips.fps + 1e-9; t += 1 / hz) {
          const sm = this.sample(c, t, lockOn);
          const fr = t * this.clips.fps, into = fr - s0, left = s1 - fr;
          // (the contact's middle, where a lock is whole: its ends blend; both measured there)
          if (into < ramp(k) || left < ramp(k)) continue;
          const j = jointOf(poseMatrices(this.own, sm.pose), this.own, B[k.foot]), p: V3 = [j[0] + sm.root[0], j[1] + sm.root[1], j[2] + sm.root[2]];
          if (!first) first = p;
          most = Math.max(most, Math.hypot(p[0] - first[0], p[2] - first[2]));
        }
        if (first) worst.push(most * 1000);
      }
      const r = lockOn ? out.locked : out.free;
      r.max = worst.length ? Math.max(...worst) : 0;
      r.mean = worst.length ? worst.reduce((a, b) => a + b, 0) / worst.length : 0;
      out.contacts = worst.length;
    }
    return out;
  }
}
