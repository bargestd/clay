// The runtime API (PROMPT §5.4, ADR-0013), one per character:
//   human.pose.setIK('handL', target, { weight, pole })
//   human.pose.lookAt(worldPos, { eyesOnly? })
//   human.anim.play(clip, { layer, blendIn })
//   human.face.setExpression({...})
//   human.face.playViseme(sequence)
// stepped once a frame by `update(dt)`, which answers the pose on the body's own joints (Clay's PoseData, the clips
// retargeted), its 48 street matrices for the worker or the skin, the root's travel, and the face's ARKit weights.
// Positions are the body's own space (its street rest standing on y 0, facing +Z). The IK runs here, in TypeScript:
// the main character's and the editor's handful of chains (PROMPT: "measure it": ADR-0013 has the timings); crowds
// keep Clay's clips as they are.
import { B, BONES, CONTROL, type V3 } from '../../npc/pose';
import { jointOf, poseMatrices, poseTurns, restPose, type PoseData } from '../../editor/rig/skeleton';
import { eulerQ, qEuler, slerp, streetMatrices, type Limb, type Q } from './ik';
import { dirTo, headControls, LookAt } from './look';
import { solvePose, type HumanPose } from './full';
import { ClipPlayer } from './retarget';
import type { ClipInfo, Clips } from './clips';
import type { Limits } from './limits';
import { mix, visemeWeights, type ExprInfo, type Weights } from '../expressions';
import { withHeel, type HeelStance } from '../wardrobe/runtime/heel';

export interface PlayOpts { layer?: number; blendIn?: number; loop?: boolean; speed?: number; footLock?: boolean }
export interface VisemeKey { viseme: string; at: number; dur?: number; strength?: number }

/** what a step makes (HumanRig.update); the street's are constants (spawn.ts), none made a step */
export interface StepOpts { readonly street?: boolean; readonly rootOnly?: boolean }
const WHOLE: StepOpts = {};

interface Layer { clip: ClipInfo; t: number; speed: number; w: number; blend: number; footLock: boolean; out?: { from: number; dur: number } }

/** a pose's bones as quaternions (whole turns from the controls and their own) and the hips' move */
function quats(p: PoseData): { q: Q[]; at: V3 } {
  return { q: poseTurns(p).map((t) => eulerQ(t)), at: [...p.at] as V3 };
}
function fromQuats(q: Q[], at: V3): PoseData {
  const p = restPose(), deg = (x: number) => (x * 180) / Math.PI;
  q.forEach((x, b) => { if (BONES[b] !== 'prop') { const e = qEuler(x); p.t[BONES[b]] = [deg(e[0]), deg(e[1]), deg(e[2])]; } });
  p.at = at;
  return p;
}

export class HumanRig {
  private layers: (Layer | null)[] = [];
  private base: PoseData = restPose();
  private ik: Partial<Record<Limb, { at: V3; pole?: V3; weight: number }>> = {};
  private look: { at: V3 | null; eyesOnly: boolean } = { at: null, eyesOnly: false };
  /** each hand closed round a thing it holds (held.ts), over every clip: its fingers' and its thumb's curl (°) */
  private grip: { L: { fingers: number; thumb: number } | null; R: { fingers: number; thumb: number } | null } = { L: null, R: null };
  private heel: HeelStance | null = null;
  private looker: LookAt;
  private expr: Weights = {};
  private visemes: { keys: VisemeKey[]; t0: number } | null = null;
  private now = 0;
  private player: ClipPlayer | null;
  readonly street = new Float32Array(48 * 12);
  /** the last update's timing (ms): the IK, the whole step */
  readonly ms = { ik: 0, step: 0 };

  constructor(private rest: ArrayLike<number>, private clips: Clips | null = null, private limits: Limits | null = null, private info: ExprInfo | null = null) {
    this.looker = new LookAt(limits);
    this.player = clips ? new ClipPlayer(clips, rest, { limits }) : null;
  }

  /** a new body (its street joints) or age (its limits) */
  setBody(rest: ArrayLike<number>, limits: Limits | null): void {
    this.rest = rest;
    this.limits = limits;
    this.looker.setLimits(limits);
    this.player = this.clips ? new ClipPlayer(this.clips, rest, { limits }) : null;
  }

  readonly pose = {
    /** a held pose under the clips (FK): the editor's, or none */
    set: (p: PoseData) => { this.base = p; },
    /** a limb's end to `target` (null: back to FK), `weight` 0..1, `pole` the point the elbow or knee bends toward */
    setIK: (limb: Limb, target: V3 | null, o: { weight?: number; pole?: V3 } = {}) => {
      if (!target) delete this.ik[limb];
      else this.ik[limb] = { at: target, pole: o.pole, weight: o.weight ?? 1 };
    },
    /** J5: standing in shoes (the fit's stance: Fitter.stance, the wardrobe worker's 'stance'): each foot pitched after
     *  its own turn, the hips lifted, under the IK; null barefoot */
    setHeel: (s: HeelStance | null) => { this.heel = s; },
    /** a hand closed round something it holds (held.ts: the flagman's flag), its fingers and thumb curled (°, the
     *  Fingers controls' `fingersCurl…` and `thumbCurl…`) over whatever the clips do (Clay's clips have no fingers);
     *  null: the hand as the clips leave it */
    setGrip: (side: 'L' | 'R', g: { fingers: number; thumb: number } | null) => { this.grip[side] = g ? { ...g } : null; },
    /** the head and the eyes toward `worldPos` (null: ahead); `eyesOnly` the head stays */
    lookAt: (worldPos: V3 | null, o: { eyesOnly?: boolean } = {}) => {
      this.look = { at: worldPos, eyesOnly: !!o.eyesOnly };
      (this.looker.o as { eyesOnly?: boolean }).eyesOnly = !!o.eyesOnly;
    },
  };

  readonly anim = {
    /** a clip (by name or info) on a layer (0 the base; a higher one over it), faded in over `blendIn` s */
    play: (clip: string | ClipInfo, o: PlayOpts = {}) => {
      const c = typeof clip === 'string' ? this.clips?.clips.find((x) => x.name === clip) : clip;
      if (!c) throw new Error(`anim: no clip ${String(clip)}`);
      const k = o.layer ?? 0;
      const was = this.layers[k];
      this.layers[k] = { clip: c, t: 0, speed: o.speed ?? 1, w: was ? 0 : (o.blendIn ?? 0.2) > 0 ? 0 : 1, blend: o.blendIn ?? 0.2, footLock: o.footLock ?? true };
      // (a clip replacing one on the same layer cross-fades: the old one's pose is held while the new fades in)
      if (was) this.fading = { pose: this.layerPose(was), w: 1, dur: o.blendIn ?? 0.2, layer: k };
    },
    /** a layer faded out over `blendOut` s */
    stop: (layer = 0, blendOut = 0.2) => { const l = this.layers[layer]; if (l) l.out = { from: l.w, dur: Math.max(1e-3, blendOut) }; },
    /** the layer's clip and time */
    state: (layer = 0) => { const l = this.layers[layer]; return l ? { clip: l.clip.name, t: l.t, w: l.w } : null; },
    seek: (t: number, layer = 0) => { const l = this.layers[layer]; if (l) l.t = t; },
    setSpeed: (s: number, layer = 0) => { const l = this.layers[layer]; if (l) l.speed = s; },
  };

  readonly face = {
    setExpression: (w: Weights) => { this.expr = { ...w }; },
    /** visemes at times (s from now), each held `dur` (0.12 s) and blended into the next */
    playViseme: (sequence: VisemeKey[] | string[]) => {
      const keys = typeof sequence[0] === 'string' ? (sequence as string[]).map((v, i) => ({ viseme: v, at: i * 0.11 })) : (sequence as VisemeKey[]);
      this.visemes = { keys, t0: this.now };
    },
  };

  private fading: { pose: PoseData; w: number; dur: number; layer: number } | null = null;
  private root: V3 = [0, 0, 0];

  private layerPose(l: Layer): PoseData {
    if (!this.player) return this.base;
    return this.player.sample(l.clip, l.t, l.footLock).pose;
  }

  /** a step of `dt` s: the pose (the body's own joints), its street matrices, the root's travel, the face's weights.
   *  `o.street` false: the street matrices not made (a caller that makes its own from the pose, with the shoes' heel:
   *  spawn.ts; `street` then keeps the last ones made). `o.rootOnly`: only the time on, the weights and the root's
   *  travel (a person out of view: the street reads its root alone), the pose not made, `pose` the last one; the
   *  same as a whole step for every later step (the clips' poses are read from their times, the foot locks' places
   *  from the clip; the look, which carries its own state from step to step, makes it a whole step while used)
   *  (Adam at scale, 13 Dec 2026: the street made its own street matrices and read only the root out of view: the
   *  step's street matrices were 15 % of it, and an unseen person's whole step went for its root) */
  update(dt: number, o: StepOpts = WHOLE): { pose: PoseData; street: Float32Array; root: V3; face: Weights } {
    const t0 = performance.now();
    this.now += dt;
    if (o.rootOnly && !this.lookUsed && !this.look.at) {
      for (let k = 0; k < this.layers.length; k++) {
        const l = this.layers[k];
        if (!l) continue;
        l.t += dt * l.speed;
        if (l.out) { l.w -= (dt / l.out.dur) * l.out.from; if (l.w <= 0) { this.layers[k] = null; continue; } }
        else l.w = Math.min(1, l.w + (l.blend > 0 ? dt / l.blend : 1));
        if (k === 0 && this.player) this.root = this.player.rootAt(l.clip, l.t * this.clips!.fps);
      }
      if (this.fading) { this.fading.w -= dt / Math.max(1e-3, this.fading.dur); if (this.fading.w <= 0) this.fading = null; }
      if (this.visemes && this.info) {
        const ks = this.visemes.keys, last = ks[ks.length - 1];
        if (last && this.now - this.visemes.t0 >= last.at + (last.dur ?? 0.12)) this.visemes = null;
      }
      this.ms.ik = 0;
      this.ms.step = performance.now() - t0;
      return { pose: this.lastPose, street: this.street, root: this.root, face: this.lastFace };
    }
    // the layers, base first, each over what is under it by its weight
    let pose: PoseData = this.base;
    for (let k = 0; k < this.layers.length; k++) {
      const l = this.layers[k];
      if (!l) continue;
      l.t += dt * l.speed;
      if (l.out) { l.w -= (dt / l.out.dur) * l.out.from; if (l.w <= 0) { this.layers[k] = null; continue; } }
      else l.w = Math.min(1, l.w + (l.blend > 0 ? dt / l.blend : 1));
      const lp = this.layerPose(l);
      if (k === 0 && this.player) this.root = this.player.rootAt(l.clip, l.t * this.clips!.fps);
      pose = blendPose(pose, lp, l.w);
    }
    if (this.fading) {
      this.fading.w -= dt / Math.max(1e-3, this.fading.dur);
      if (this.fading.w <= 0) this.fading = null;
      else pose = blendPose(pose, this.fading.pose, this.fading.w);
    }
    // the look: the head's controls added, the eyes' weights for the face
    let lookW: Weights = {};
    if (this.look.at) this.lookUsed = true;
    if (this.lookUsed) {
      const m = poseMatrices(this.rest, pose), head = jointOf(m, this.rest, B.head);
      const eyes: V3 = [head[0], head[1] + 0.07, head[2] + 0.08];
      const chest = rotOfChest(m);
      const want = this.look.at ? dirTo(eyes, [this.look.at[0] - this.root[0], this.look.at[1] - this.root[1], this.look.at[2] - this.root[2]], chest.fwd, chest.up) : null;
      const o = this.looker.step(this.now, dt, want);
      const hc = headControls(o);
      pose = { ...pose, v: { ...pose.v, headNod: (pose.v.headNod ?? 0) + hc.headNod, headTurn: (pose.v.headTurn ?? 0) + hc.headTurn } };
      lookW = o.weights;
    }
    // a hand's grip round what it holds, over the clips' hands
    const gl = this.grip.L, gr = this.grip.R;
    if (gl || gr) {
      const v = { ...pose.v };
      if (gl) { v.fingersCurlL = gl.fingers; v.thumbCurlL = gl.thumb; }
      if (gr) { v.fingersCurlR = gr.fingers; v.thumbCurlR = gr.thumb; }
      pose = { ...pose, v };
    }
    // the shoes' stance (J5), then the IK goals over it all
    pose = withHeel(pose, this.heel);
    const t1 = performance.now();
    const hp: HumanPose = { ...pose, ik: Object.fromEntries(Object.entries(this.ik).map(([k, g]) => [k, { on: true, at: [g!.at[0] - this.root[0], g!.at[1] - this.root[1], g!.at[2] - this.root[2]] as V3, pole: g!.pole, weight: g!.weight }])) };
    pose = solvePose(hp, this.rest, this.limits);
    this.ms.ik = performance.now() - t1;
    if (o.street !== false) streetMatrices(this.rest, pose, this.street);
    // the face: the expression, the visemes now, the look's eyes and blink
    let face = mix(this.expr, lookW);
    if (this.visemes && this.info) {
      const t = this.now - this.visemes.t0, ks = this.visemes.keys;
      let i = ks.length - 1;
      while (i >= 0 && ks[i].at > t) i--;
      if (i >= 0) {
        const a = ks[i], b = ks[i + 1], dur = a.dur ?? 0.12;
        const u = b ? Math.min(1, Math.max(0, (t - a.at) / Math.max(1e-3, b.at - a.at))) : Math.min(1, (t - a.at) / dur);
        const wa = visemeWeights(this.info, a.viseme, a.strength ?? 1);
        const wv = b ? lerpW(wa, visemeWeights(this.info, b.viseme, b.strength ?? 1), smooth((u - 0.4) / 0.6)) : lerpW(wa, {}, smooth((u - 0.5) / 0.5));
        face = mix(face, wv);
        if (!b && u >= 1) this.visemes = null;
      }
    }
    this.ms.step = performance.now() - t0;
    this.lastPose = pose;
    this.lastFace = face;
    return { pose, street: this.street, root: this.root, face };
  }
  /** (the look steps on once used, so the head eases back ahead when its target goes) */
  private lookUsed = false;
  /** the last whole step's pose and face (a root-only step's answer) */
  private lastPose: PoseData = this.base;
  private lastFace: Weights = {};
}

/** a pose over another by `w`: each bone's whole turn slerped, the hips' move mixed */
export function blendPose(a: PoseData, b: PoseData, w: number): PoseData {
  if (w >= 1) return b;
  if (w <= 0) return a;
  const qa = quats(a), qb = quats(b);
  const out = fromQuats(qa.q.map((x, i) => slerp(x, qb.q[i], w)), [qa.at[0] + (qb.at[0] - qa.at[0]) * w, qa.at[1] + (qb.at[1] - qa.at[1]) * w, qa.at[2] + (qb.at[2] - qa.at[2]) * w]);
  // (the fingers are controls, not turns: theirs mixed)
  for (const k of new Set([...Object.keys(a.v), ...Object.keys(b.v)])) {
    const c = CONTROL[k];
    if (c && (c.kind === 'curl' || c.kind === 'spread')) out.v[k] = (a.v[k] ?? 0) * (1 - w) + (b.v[k] ?? 0) * w;
  }
  return out;
}

/** the chest's forward and up in the pose (its rest +Z and +Y, turned) */
function rotOfChest(m: ArrayLike<number>): { fwd: V3; up: V3 } {
  const o = B.chest * 12;
  return { fwd: [m[o + 2], m[o + 6], m[o + 10]], up: [m[o + 1], m[o + 5], m[o + 9]] };
}

const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
function lerpW(a: Weights, b: Weights, t: number): Weights {
  const out: Weights = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = (a[k] ?? 0) * (1 - t) + (b[k] ?? 0) * t;
  return out;
}

