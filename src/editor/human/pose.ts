// Rig, Pose and Anim modes' work (ADR-0013; ui-spec.md §3): the character posed on the full rig, in the window's view.
// - The pose is Clay's (PoseData: what Clay's People window and the game pose with) and the full rig's additions
//   (src/human/rig/full.ts HumanPose: IK goals, extra turns, the face's joints). It is solved here, in TypeScript, on
//   the body's own street skeleton (the worker's 'rig' answer), within the age's joint limits, and posed in the worker
//   on the full rig (its twist bones, its correctives); the stage shows the posed body (stage.ts setPosed).
// - Poses are kept by name in Clay's own pose list (src/editor/rig/poseRow.ts, the People window's: the solved
//   PoseData), and whole (the goals, the extras, the face) in the humans row's `poses`. Both are editor rows: undo
//   takes a save back, Save writes them.
// - Anim plays Clay's clips through the runtime controller (src/human/rig/controller.ts), retargeted to the body, the
//   feet locked through their contacts; the floor's grid moves under the feet as the body would travel.
// - Rig shows the skeleton and the age's limits, and sweeps a joint through its range (the ROM check); the picked
//   bone's skin weights over the body (the stage's weights view, from the street skin: Topology.skin).
// - Pose turns the picked bone by its rings at the joint (jointGizmo.ts), each within the age's range; Rest, T and A
//   are poses to start from (Clay's People window's STARTS).
// - Outside the three modes the pose in hand stays on the body (the toolbox's poses put one on from any mode, Reset
//   pose the A pose): posed again after each bake, and taken off only while Head's tools are in hand and the pose
//   moves the head from where their dots are. The body as modelled is drawn at rest, as it always was.
// - Anim's transport is the bar under the window's top bar (AnimBar.tsx): play, a frame back or on, the loop, the
//   speed, the timeline; the clip played to its end and held there when the loop is off.
// Bones are numbered as the street skeleton's 48 where a list or the weights need them (Clay's 18, then the fingers'
// 30: ALL_PARENT); the pose's own `bone` is one of the 18, a finger joint picked in the Rig's tree its hand.
import * as THREE from 'three';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { ALL_PARENT, B, BONES, N_BONE, type Bone, type V3 } from '../../npc/pose';
import { controlTurns, copySide, mirrorPose, poseTurns, restPose, tidyPose, type PoseData } from '../../rig/skeleton';
import { RIG_ROW, posesNowOf } from '../rig/poseRow';
import { toolCursor } from '../gizmo';
import { NODE_CURSOR } from '../../ui/nodeCursor';
import { SKINS, type RigInfo, type Skin } from '../../human/protocol';
import { expect } from '../../human/client';
import { limitsAt, type Limits } from '../../human/rig/limits';
import { goalOf, LIMB_BONES, LIMBS, streetMatrices, type Limb } from '../../human/rig/ik';
import { extraOf, extraQuats, faceWeights, solvePose, type HumanPose } from '../../human/rig/full';
import { CLIP_FILES, loadClips, type ClipInfo, type Clips } from '../../human/rig/clips';
import { ClipPlayer } from '../../human/rig/retarget';
import { HumanRig } from '../../human/rig/controller';
import { headMatrix, headMoved, onRest } from '../../human/rig/posed';
import type { Weights } from '../../human/expressions';
import { HUMANS, useHuman, type HumanEditor } from './model';
import type { StageTool } from './stage';
export { headMatrix };
import { JointGizmo, RingDrag, hitRing, ringsOf } from './jointGizmo';
import { SkeletonDraw, type SkeletonLook } from './skeletonDraw';
import { heelToes, withHeel } from '../../human/wardrobe/runtime/heel';

import { PEOPLE_PACK_URL as PEOPLE_URL } from '../../human/roots';
export { PEOPLE_URL };
export type PoseMode = 'rig' | 'pose' | 'anim';
const isPoseMode = (m: string): m is PoseMode => m === 'rig' || m === 'pose' || m === 'anim';

export interface Slide { free: number; locked: number; unscaled: number; ratio: number; speed: number; contacts: number }
export interface PoseUi {
  /** the body's street skeleton (null: not asked yet, or another DNA's) */
  rig: RigInfo | null;
  /** the pose in hand */
  pose: HumanPose;
  /** the bone picked (Pose and Rig) */
  bone: Bone | null;
  /** a finger joint picked in the Rig's tree (0..29, N_FINGER's order; `bone` is then its hand), or none */
  finger: number | null;
  /** the street bone (0..47) under the pointer, in the view or the tree: lit in both */
  hover: number | null;
  /** Rig: the picked bone's skin weights over the body */
  weights: boolean;
  limitsOn: boolean;
  /** the skeleton drawn over the body in Rig and Pose (the Rig's "Show the skeleton") */
  skeleton: boolean;
  /** Anim: the skeleton drawn over the body (the bar's "Show rig"); off at first, the body alone (Kobina, 25 Nov) */
  animRig: boolean;
  skin: Skin;
  /** the extra turns' and the face joints' values by key (full.ts EXTRA_GROUPS, FACE_JOINTS) */
  extras: Record<string, number>;
  face: Record<string, number>;
  /** the look: off, at the camera; the eyes alone */
  look: 'off' | 'camera';
  eyesOnly: boolean;
  /** Anim: the clips, the one in hand, its time, playing, its speed, played round again or held at its end, the feet
   *  locked, retargeted, the slides measured */
  clips: ClipInfo[];
  clip: string;
  playing: boolean;
  t: number;
  speed: number;
  loop: boolean;
  footLock: boolean;
  retarget: boolean;
  slide: Slide | null;
  /** Rig: a joint's range swept (its axis) */
  sweep: { bone: Bone; axis: 0 | 1 | 2 } | null;
  /** the last pose's timings (ms): the solve here, the worker's, a frame's whole */
  ms: { solve: number; worker: number };
  busy: boolean;
}

export const usePose = create<PoseUi>(() => ({
  rig: null, pose: { ...restPose() }, bone: null, finger: null, hover: null, weights: true, limitsOn: true, skeleton: true, animRig: false, skin: 'corrected', extras: {}, face: {},
  look: 'off', eyesOnly: false, clips: [], clip: 'walk', playing: false, t: 0, speed: 1, loop: true, footLock: true, retarget: true, slide: null,
  sweep: null, ms: { solve: 0, worker: 0 }, busy: false,
}));
const set = usePose.setState;
const get = usePose.getState;

/** what a pose is made of in the store: the pose (its goals in it), the toes and palm, the face's joints */
export type PoseState = Pick<PoseUi, 'pose' | 'extras' | 'face'>;
const nonZero = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).filter(([, v]) => Math.abs(v) > 1e-6).sort(([a], [b]) => (a < b ? -1 : 1)));
/** a pose's identity: two poses with the same key pose the body alike (the menu's check by the pose in hand) */
export function poseKey(s: PoseState): string {
  const ik = Object.entries(s.pose.ik ?? {}).filter(([, g]) => g?.on).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([tidyPose(s.pose), ik, nonZero(s.extras), nonZero(s.face)]);
}
const REST_KEY = poseKey({ pose: restPose(), extras: {}, face: {} });
/** the body as modelled: nothing to pose (outside Rig, Pose and Anim the body is then drawn at rest, as it was) */
export const atRest = (s: PoseState): boolean => poseKey(s) === REST_KEY;

/** the poses to start from (Clay's People window's STARTS): as modelled, T and A */
export type StartPose = 'rest' | 'T' | 'A';
export const STARTS: { kind: StartPose; label: string; hint: string }[] = [
  { kind: 'rest', label: 'At rest', hint: 'As modelled: standing, the arms down' },
  { kind: 'T', label: 'T pose', hint: 'The arms straight out to the sides' },
  { kind: 'A', label: 'A pose', hint: 'The arms half way out' },
];
export function startState(kind: StartPose): PoseState {
  const out = kind === 'T' ? 84 : 40;
  return { pose: kind === 'rest' ? { ...restPose() } : { ...restPose(), v: { armOutL: out, armOutR: out } }, extras: {}, face: {} };
}

// ---- the poses kept by name: the humans row's `poses` (whole), Clay's pose list (the solved PoseData)
export function savedPoses(): Record<string, HumanPose> {
  const t = useEditor.getState().entities[HUMANS]?.data?.poses;
  try { return typeof t === 'string' && t ? JSON.parse(t) as Record<string, HumanPose> : {}; } catch { return {}; }
}
/** a pose kept by name, as the store holds it (the extras come back as their groups' values, the face as its joints') */
export function savedState(name: string): PoseState | null {
  const p = savedPoses()[name];
  if (!p) return null;
  const q = p as HumanPose & { extras?: Record<string, number> };
  return { pose: { v: p.v ?? {}, t: p.t ?? {}, at: p.at ?? [0, 0, 0], ik: p.ik }, extras: q.extras ?? {}, face: (p.face as Record<string, number>) ?? {} };
}
/** one undo step: the humans row's poses become `all`; Clay's People window's list (when its row is there) gets
 *  `name`'s solved pose, or loses `name` (`solved` null), in its own format (poseRow.ts writePoses') */
function writeSaved(all: Record<string, HumanPose>, name: string, solved: PoseData | null, label: string): void {
  const st = useEditor.getState(), row = st.entities[HUMANS];
  if (!row) return;
  st.pushHistory(label);
  const data = { ...row.data };
  if (Object.keys(all).length) data.poses = JSON.stringify(all); else delete data.poses;
  st.updateEntity(HUMANS, { data });
  const clay = st.entities[RIG_ROW];
  if (clay) {
    const list = posesNowOf().filter((p) => p.name !== name);
    if (solved) list.push({ name, pose: solved });
    const next: Record<string, unknown> = { ...clay.data, poses: list.length ? JSON.stringify(list.map((p) => ({ name: p.name, pose: tidyPose(p.pose) }))) : '' };
    if (!list.length) delete next.poses;
    st.updateEntity(RIG_ROW, { data: next });
  }
}

const deg = (x: number) => (x * 180) / Math.PI;

/** a left limb's name for the right (and back) */
const otherLimb = (l: Limb): Limb => (l.endsWith('L') ? `${l.slice(0, -1)}R` : `${l.slice(0, -1)}L`) as Limb;

/** the pose the other way round (Clay's mirrorPose, and the goals, the extras and the face's sides) */
export function mirrorHuman(p: HumanPose): HumanPose {
  const out: HumanPose = { ...mirrorPose(p) };
  if (p.ik) out.ik = Object.fromEntries(Object.entries(p.ik).map(([k, g]) => [otherLimb(k as Limb), g && { ...g, at: [-g.at[0], g.at[1], g.at[2]] as V3, pole: g.pole && ([-g.pole[0], g.pole[1], g.pole[2]] as V3) }]));
  return out;
}

export class PoseEditor {
  private clips: Clips | null = null;
  private clipsLoad: Promise<Clips> | null = null;
  private rest48: Float32Array | null = null;
  private limits: Limits | null = null;
  private rigFor = '';
  private controller: HumanRig | null = null;
  private player: ClipPlayer | null = null;
  private last = 0;
  private mode: PoseMode | null = null;
  /** the window's mode, a pose mode or not (Head's tools want the face where its dots are) */
  private view = '';
  /** the pose in hand drawn on the body outside Rig, Pose and Anim */
  private outside = false;
  /** taken off the body: a pose in the worker then is not drawn */
  private seq = 0;
  private unsub: (() => void)[] = [];
  /** the face's weights from the pose (its joints, the look's eyes and blink): the expression driver mixes them in */
  faceNow: Weights | null = null;
  /** the skeleton drawn over the body, the IK handles, the grid under the feet */
  private readonly skeleton = new SkeletonDraw();
  /** what the skeleton shows picked, under the pointer, held by IK (kept, its fields set at each drawing) */
  private skDist = 0;
  private readonly skLook: SkeletonLook = { picked: -1, hover: null, thin: 1, held: (b) => LIMBS.some((l) => !!get().pose.ik?.[l]?.on && B[l] === b) };
  /** the joints' matrices as last posed (the bones' ends are drawn from them) */
  private readonly streetNow = new Float32Array(48 * 12);
  private readonly handles = new THREE.Group();
  private readonly grid: THREE.GridHelper;
  /** where the joints (48) are posed now, in the view */
  joints: V3[] = [];
  private readonly tool: PoseTool;
  /** Pose: the picked bone's rings, and the one under the pointer or in hand */
  readonly gizmo = new JointGizmo();
  gizmoHot: number | null = null;

  constructor(readonly editor: HumanEditor) {
    this.handles.renderOrder = 20;
    this.handles.frustumCulled = false;
    this.handles.visible = false;
    this.grid = new THREE.GridHelper(6, 24, 0x8a857c, 0x7b766e);
    this.grid.position.y = 0.002;
    this.grid.visible = false;
    this.tool = new PoseTool(this);
    editor.poseFace = () => (this.onBody ? this.faceNow : null);
    editor.poser = this;
    // (new shoes, a new stance: the pose on show stands in it)
    // (a placed shoe's stance stands the body in it at rest too: keep() puts the rest pose on, or takes it off)
    editor.onHeel = () => { if (this.mode) this.settle(); else void this.keep(); };
    // (a new bake is a new body: its skeleton asked again while posing, or while a pose is kept on it)
    this.unsub.push(useHuman.subscribe((s, prev) => { if (s.baked !== prev.baked && (this.mode || this.kept())) void this.ensureRig(true); }));
    this.unsub.push(usePose.subscribe((s, prev) => {
      if (!this.mode) {
        // (outside Rig, Pose and Anim: a pose picked (the toolbox's poses) put on the body, the rest taking it off)
        if (s.pose !== prev.pose || s.extras !== prev.extras || s.face !== prev.face || s.limitsOn !== prev.limitsOn || s.skin !== prev.skin) void this.keep();
        return;
      }
      if (s.clip !== prev.clip || s.retarget !== prev.retarget || s.footLock !== prev.footLock || s.limitsOn !== prev.limitsOn) this.newClip();
      else if (s.pose !== prev.pose || s.limitsOn !== prev.limitsOn || s.skin !== prev.skin || s.extras !== prev.extras || s.face !== prev.face
        || (this.mode === 'anim' && !s.playing && s.t !== prev.t)) this.refresh();
      if (s.skeleton !== prev.skeleton || s.animRig !== prev.animRig || s.bone !== prev.bone || s.finger !== prev.finger || s.hover !== prev.hover) this.drawSkeleton();
      if (s.bone !== prev.bone || s.finger !== prev.finger || s.weights !== prev.weights) this.showWeights();
    }));
  }

  /** the window's mode: posing on (Rig, Pose, Anim), or off: the pose in hand kept on the body in every other mode (the
   *  body at rest when the pose is), as the toolbox's poses put it there (Kobina, 26 Nov 2026: "it's annoying that I
   *  can't pose the person any other way apart from go to the pose view, then come to normal view and the pose is
   *  lost") */
  async use(mode: string): Promise<void> {
    const st = this.editor.stage;
    const m = isPoseMode(mode) ? mode : null;
    const view = this.view;
    this.view = mode;
    if (m === this.mode) {
      // (into Head or out of it: its tools want the face where its dots are, below)
      if (!m && (view === 'head') !== (mode === 'head')) void this.keep();
      return;
    }
    const was = this.mode;
    this.mode = m;
    if (st && !st.overlay.children.includes(this.skeleton.group)) { st.overlay.add(this.skeleton.group, this.handles, this.gizmo.group); st.scene.add(this.grid); }
    if (!m) {
      set({ playing: false, sweep: null, hover: null });
      for (const o of [this.skeleton.group, this.handles, this.grid]) o.visible = false;
      this.gizmo.show([], null);
      if (st) { st.setRigWeights(null, null); st.handAt = null; if (st.tool === this.tool) st.tool = null; }
      // (Anim's clip and the look's frames are the modes' own: the pose in hand comes back, or the rest)
      void this.keep();
      return;
    }
    if (st) {
      st.tool = this.tool;
      // (the Hands framing on the posed hand: the wrist and its middle finger's knuckle's middle)
      st.handAt = () => {
        const J = this.joints, k = N_BONE + 6; // (the left middle finger's first joint: clay/src/npc/pose.ts fingerOf)
        if (!this.mode || !J.length) return null;
        const w = J[B.handL], n = J[k] ?? w;
        return new THREE.Vector3((w[0] + n[0]) / 2, (w[1] + n[1]) / 2, (w[2] + n[2]) / 2);
      };
    }
    if (m === 'anim' && !this.clips) void this.loadClips();
    if (m !== 'anim') set({ playing: false });
    this.grid.visible = m === 'anim';
    this.showWeights();
    await this.ensureRig(false);
    this.refresh();
    this.drawSkeleton();
    void was;
  }

  // ---- the street bones (48) as the lists and the weights number them
  /** the street bone picked: a finger joint, else the bone (null: none) */
  pickedStreet(): number | null {
    const s = get();
    return s.finger !== null ? N_BONE + s.finger : s.bone ? B[s.bone] : null;
  }
  /** pick street bone `b` (a finger joint: its hand is the pose's bone; null: none) */
  pickStreet(b: number | null): void {
    if (b === null) set({ bone: null, finger: null });
    else if (b < N_BONE) set({ bone: BONES[b], finger: null });
    else set({ bone: b - N_BONE < 15 ? 'handL' : 'handR', finger: b - N_BONE });
  }
  /** the street skin's bones (48, Topology.skin's order) and how many body vertices each moves (any share) */
  private countsOf: { skin: Uint8Array; n: Uint32Array } | null = null;
  boneCounts(): Uint32Array | null {
    const topo = this.editor.topologyNow(), sk = topo?.skin;
    if (!topo || !sk) return null;
    if (this.countsOf?.skin === sk.index) return this.countsOf.n;
    // (a bone is among a vertex's influences once: each influence with a share counts its vertex)
    const n = new Uint32Array(48);
    for (let i = 0; i < sk.index.length; i++) if (sk.weight[i] > 0.002 && sk.index[i] < 48) n[sk.index[i]]++;
    this.countsOf = { skin: sk.index, n };
    return n;
  }
  /** Rig: the picked bone's weights over the body while they are on (the stage's weights view) */
  private showWeights(): void {
    const st = this.editor.stage;
    if (!st) return;
    const s = get(), b = this.pickedStreet(), sk = this.editor.topologyNow()?.skin ?? null;
    st.setRigWeights(this.mode === 'rig' && s.weights ? sk : null, b);
  }

  /** the body posed again as the mode shows it (a clip's frame in Anim), the hair fitted (carried with the head while
   *  an edit is live) */
  refresh(): void {
    const hair = this.hairNext;
    if (this.mode === 'anim') { if (!get().playing) void this.animFrame(0, hair); }
    else if (this.mode || this.kept()) void this.apply(hair);
    else this.unpose();
  }
  /** a pose is on the body: posing (Rig, Pose, Anim), or the pose in hand kept on it outside them */
  private get onBody(): boolean { return !!this.mode || this.outside; }
  /** the pose in hand is one to keep on the body outside the pose modes (not the body as modelled) */
  kept(): boolean { return !atRest(get()) || !!this.editor.heel?.placed; }
  /** outside Rig, Pose and Anim: the pose in hand put on the body (the body's skeleton asked for first), or the rest */
  private async keep(): Promise<void> {
    if (this.mode) return;
    if (!this.kept()) { this.unpose(); return; }
    await this.ensureRig(false);
    if (!this.mode) this.refresh();
  }
  /** the body back at rest, its garments too (a pose still in the worker is not drawn) */
  private unpose(): void {
    this.seq++;
    this.faceNow = null;
    this.posedNow = null;
    this.outside = false;
    const st = this.editor.stage;
    if (st && (st.posed || st.holdingPoses)) { st.setPosed(null); this.editor.onPosed?.(null); }
  }
  private hairNext: 'fit' | 'follow' = 'fit';
  /** an edit: `live` (a drag going on) poses with the hair carried, not fitted; the release fits it */
  edit(live: boolean, fn: () => void): void {
    this.hairNext = live ? 'follow' : 'fit';
    try { fn(); } finally { this.hairNext = 'fit'; }
  }

  dispose(): void { for (const u of this.unsub) u(); this.unsub = []; this.gizmo.dispose(); this.skeleton.dispose(); }

  private loadClips(): Promise<Clips> {
    this.clipsLoad ??= loadClips(PEOPLE_URL, CLIP_FILES).then((c) => {
      this.clips = c;
      set({ clips: c.clips });
      this.newClip();
      return c;
    });
    return this.clipsLoad;
  }

  /** the DNA's street skeleton from the worker (again when `again` or for another DNA) */
  private async ensureRig(again: boolean): Promise<void> {
    const dna = useHuman.getState().dna;
    if (!dna) return;
    const text = JSON.stringify(dna);
    if (!again && text === this.rigFor && this.rest48) return;
    const r = await this.editor.client.latest('rig', { type: 'rig', dna: text });
    if (!r) return;
    const { rig } = expect(r, 'rig');
    this.rigFor = text;
    this.rest48 = rig.street;
    this.limits = limitsAt(dna.body.age, dna.body.sex);
    this.controller = null;
    this.player = null;
    this.looker = null;
    set({ rig });
    this.newClip();
    this.showWeights();
    if (again) this.refresh();
  }

  /** the age's limits (when on) */
  limitsNow(): Limits | null { return get().limitsOn ? this.limits : null; }
  get rest(): Float32Array | null { return this.rest48; }

  /** the pose as solved now (Pose's and Rig's: the pose in hand, a sweep's joint) */
  solved(): PoseData | null {
    const r = this.rest48;
    if (!r) return null;
    const s = get();
    let p: HumanPose = s.pose;
    if (s.sweep && this.mode === 'rig') p = this.sweepPose(s.sweep, this.sweepT);
    const t0 = performance.now();
    const out = solvePose(p, r, this.limitsNow());
    set({ ms: { ...s.ms, solve: performance.now() - t0 } });
    return out;
  }

  private sweepT = 0;
  /** a joint's range swept: the rest with `bone` turned about `axis` from its low limit to its high and back (u 0..1) */
  sweepPose(sw: { bone: Bone; axis: 0 | 1 | 2 }, u: number): HumanPose {
    const l = this.limits?.[sw.bone], p = restPose();
    const r = l ? [l.x, l.y, l.z][sw.axis] : [-90, 90];
    const k = 0.5 - 0.5 * Math.cos(2 * Math.PI * u);
    const t: V3 = [0, 0, 0];
    t[sw.axis] = r[0] + (r[1] - r[0]) * k;
    p.t[sw.bone] = t;
    return p;
  }

  /** pose the body: solve, then the worker, then the stage (the latest wins). `hair`: fitted, or carried with the head */
  async apply(hair: 'fit' | 'follow', posed?: PoseData, face?: Weights): Promise<void> {
    const st = this.editor.stage, r = this.rest48, rig = get().rig, dna = useHuman.getState().dna;
    if (!st || !r || !rig || !dna || !(this.mode || this.kept())) return;
    const p = posed ?? this.solved();
    if (!p) return;
    // (in the shoes worn: J5's stance, after the pose's own turns of the feet; posedNow keeps the pose without it)
    let street = streetMatrices(r, withHeel(p, this.editor.heel));
    // (outside the pose modes the pose stands where the rest does: the street skeleton's rest stands a few mm above the
    // bake's (3.3 mm at 30), and a pose kept stepped up off the rest and down onto it, its face off Head's dots)
    if (!this.mode) street = onRest(street, r, rig.fromRest);
    const head = headMatrix(street, rig.fromRest);
    // (Head's tools work on the face as baked, their dots where the rest has it: a pose kept that moves the head is
    // taken off while Head is in hand, and put back on leaving it; an A or T pose leaves the head where it is)
    if (!this.mode && this.view === 'head' && headMoved(head)) { this.unpose(); return; }
    const seq = this.seq;
    const s = get();
    // (the toes bent back with the shoes' toe box, J5)
    const extra = extraQuats(heelToes(extraOf(s.extras), this.editor.heel), rig.bones);
    this.faceNow = face ?? (Object.keys(s.face).length ? faceWeights(s.face) : null);
    set({ busy: true });
    const res = await this.editor.client.latest('pose', { type: 'pose', dna: JSON.stringify(dna), street, skin: s.skin, extra });
    set({ busy: false });
    if (!res || seq !== this.seq || !(this.mode || this.kept())) return;
    const { posed: out } = expect(res, 'pose');
    set({ ms: { ...get().ms, worker: out.ms } });
    st.setPosed({ position: out.position, normal: out.normal, head, hair, street, bones: out.bones });
    this.editor.onPosed?.({ street, skin: SKINS.indexOf(s.skin), extra });
    this.posedNow = p;
    this.outside = !this.mode;
    this.applied++;
    this.drawSkeleton(street);
  }
  posedNow: PoseData | null = null;
  /** poses landed on the stage (the shots wait on it) */
  applied = 0;

  /** where the 48 joints stand in a street pose */
  private jointsOf(street: Float32Array): V3[] {
    const r = this.rest48!;
    const out: V3[] = [];
    for (let b = 0; b < 48; b++) {
      const o = b * 12, x = r[b * 3], y = r[b * 3 + 1], z = r[b * 3 + 2];
      out.push([street[o] * x + street[o + 1] * y + street[o + 2] * z + street[o + 3], street[o + 4] * x + street[o + 5] * y + street[o + 6] * z + street[o + 7], street[o + 8] * x + street[o + 9] * y + street[o + 10] * z + street[o + 11]]);
    }
    return out;
  }

  /** the skeleton over the body: Anim's own switch there, the Rig's elsewhere */
  rigShown(): boolean {
    const s = get();
    return !!this.mode && (this.mode === 'anim' ? s.animRig : s.skeleton);
  }
  inAnim(): boolean { return this.mode === 'anim'; }

  private drawSkeleton(street?: Float32Array): void {
    const s = get(), on = this.rigShown() && !!this.rest48;
    this.skeleton.group.visible = on;
    this.handles.visible = !!this.mode && this.mode === 'pose';
    if (!this.rest48) return;
    if (street || !this.joints.length) {
      const m = street ?? streetMatrices(this.rest48, this.posedNow ?? restPose());
      this.streetNow.set(m.subarray(0, Math.min(m.length, this.streetNow.length)));
      this.joints = this.jointsOf(m);
    }
    if (on) {
      this.skeleton.setRest(this.rest48);
      this.skLook.picked = this.pickedStreet() ?? -1;
      this.skLook.hover = s.hover;
      this.skDist = this.editor.stage?.viewDist ?? this.skDist;
      this.skLook.thin = Math.max(0.35, Math.min(1, this.skDist / 2.4));
      this.skeleton.update(this.joints, this.streetNow, this.skLook);
    }
    // the IK goals and their poles
    this.handles.clear();
    for (const l of LIMBS) {
      const g = s.pose.ik?.[l];
      if (!g?.on) continue;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.022), new THREE.MeshBasicMaterial({ color: 0xff7a59, depthTest: false, wireframe: true }));
      m.position.set(...g.at);
      m.userData = { limb: l, kind: 'goal' };
      this.handles.add(m);
      if (g.pole) {
        const pm = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc04d, depthTest: false }));
        pm.position.set(...g.pole);
        pm.userData = { limb: l, kind: 'pole' };
        this.handles.add(pm);
      }
    }
    this.drawGizmo();
    this.editor.stage?.redraw();
  }

  /** the bone the rings turn (Pose, a bone picked that its turns move: not an IK limb's, whose turns the solve
   *  makes), or null */
  gizmoBone(): Bone | null {
    const s = get(), b = s.bone;
    if (this.mode !== 'pose' || !b || b === 'prop' || !this.rest48 || !this.joints.length) return null;
    if (LIMBS.some((l) => s.pose.ik?.[l]?.on && (l === b || LIMB_BONES[l].includes(b)))) return null;
    return b;
  }
  /** Pose's rings at the picked bone's joint, as it is posed now */
  drawGizmo(): void {
    const b = this.gizmoBone();
    if (!b) { this.gizmo.show([], null); this.gizmoDist = 0; return; }
    const turns = poseTurns(this.posedNow ?? get().pose) as V3[];
    const rings = ringsOf(B[b], turns, this.rest48!, this.joints[B[b]], this.limitsNow()?.[b] ?? null);
    // (sized for the view as well as the bone: no ring wider than about a quarter of the picture's height, so a close
    // framing (the face's) keeps the rings round the joint instead of across the view)
    const cam = this.editor.stage?.camera;
    if (cam && rings.length) {
      const d = cam.position.distanceTo(rings[0].centre);
      const cap = d * Math.tan((cam.fov * Math.PI) / 360) / 4;
      const k = Math.min(1, cap / Math.max(...rings.map((g) => g.r)));
      for (const g of rings) g.r *= k;
      this.gizmoDist = d;
    }
    this.gizmo.show(rings, this.gizmoHot);
  }
  /** the camera's distance from the rings when they were last drawn (they are drawn again when it moves much) */
  private gizmoDist = 0;

  // ---- edits (each an update of the store; the subscription poses)
  setPose(p: HumanPose): void { set({ pose: p }); }
  /** a bone's whole turn (degrees X Y Z): its own turn becomes what is left over its controls' */
  setTurn(bone: Bone, t: V3): void {
    const p = get().pose, c = controlTurns(p.v).turns[B[bone]];
    this.setPose({ ...p, t: { ...p.t, [bone]: [t[0] - deg(c[0]), t[1] - deg(c[1]), t[2] - deg(c[2])] } });
  }
  /** a bone's whole turn now (degrees), as solved (IK included) */
  turnOf(bone: Bone): V3 {
    const p = this.posedNow ?? get().pose, w = poseTurns(p)[B[bone]];
    return [deg(w[0]), deg(w[1]), deg(w[2])];
  }
  /** a limb to IK (its goal taken where it is: matching) or back to FK (its solved turns kept) */
  setIK(limb: Limb, on: boolean): void {
    const p = get().pose, r = this.rest48;
    if (!r) return;
    if (on) {
      const g = goalOf(this.posedNow ?? p, r, limb);
      this.setPose({ ...p, ik: { ...p.ik, [limb]: { ...g, turn: undefined } } });
    } else {
      // (FK from where IK left it: the solved turns of the limb's bones written as the pose's own)
      const solved = this.posedNow ?? p, ik = { ...p.ik };
      delete ik[limb];
      const t = { ...p.t };
      for (const b of [...LIMB_BONES[limb], limb]) { const w = poseTurns(solved)[B[b]], c = controlTurns(p.v).turns[B[b]]; t[b] = [deg(w[0] - c[0]), deg(w[1] - c[1]), deg(w[2] - c[2])]; }
      this.setPose({ ...p, t, ik });
    }
  }
  setGoal(limb: Limb, patch: Partial<NonNullable<HumanPose['ik']>[Limb]>): void {
    const p = get().pose, g = p.ik?.[limb];
    if (!g) return;
    this.setPose({ ...p, ik: { ...p.ik, [limb]: { ...g, ...patch } } });
  }
  mirror(): void { this.setPose(mirrorHuman(get().pose)); }
  copySide(from: 'L' | 'R'): void { const p = get().pose; this.setPose({ ...p, ...copySide(p, from) }); }
  /** Reset pose: from any pose to the A pose (Kobina, 26 Nov 2026: "reset pose (which changes pose from any pose to A
   *  pose)") */
  reset(): void { set(startState('A')); }

  /** the pose in hand kept by name (an undo step) */
  save(name: string): void {
    const s = get(), all = { ...savedPoses(), [name]: { ...s.pose, extra: extraOf(s.extras), face: s.face, extras: s.extras } as HumanPose };
    writeSaved(all, name, this.posedNow ?? s.pose, `Save pose ${name}`);
  }
  load(name: string): void {
    const s = savedState(name);
    if (s) set(s);
  }
  remove(name: string): void {
    const all = { ...savedPoses() };
    delete all[name];
    writeSaved(all, name, null, `Remove pose ${name}`);
  }

  // ---- Anim
  private newClip(): void {
    const c = this.clips, r = this.rest48, s = get();
    if (!c || !r) return;
    const info = c.clips.find((x) => x.name === s.clip) ?? c.clips[0];
    this.player = new ClipPlayer(c, r, { limits: this.limitsNow(), ratio: s.retarget ? undefined : 1, footLock: s.footLock });
    this.controller = new HumanRig(r, c, this.limitsNow(), this.editor.topologyNow()?.expressions ?? null);
    this.controller.anim.play(info, { blendIn: 0, footLock: s.footLock });
    this.controller.anim.seek(s.t);
    // the slides measured (one cycle): unscaled (the rig's speed), scaled, locked
    const u = new ClipPlayer(c, r, { limits: this.limitsNow(), ratio: 1 }).slide(info, 1), m = this.player.slide(info, 1);
    set({ slide: { free: m.free.max, locked: m.locked.max, unscaled: u.free.max, ratio: this.player.ratio, speed: this.player.speed(info), contacts: m.contacts } });
    if (this.mode === 'anim' && !s.playing) void this.animFrame(0, 'fit');
  }

  /** a frame of the clip at the store's time (`dt` s on from it) */
  private async animFrame(dt: number, hair: 'fit' | 'follow'): Promise<void> {
    const c = this.controller;
    if (!c || !this.player) return;
    const s = get();
    c.pose.lookAt(s.look === 'camera' && this.editor.stage ? this.editor.stage.camera.position.toArray() as V3 : null, { eyesOnly: s.eyesOnly });
    const info = this.clips!.clips.find((x) => x.name === s.clip);
    const len = info ? info.len / this.clips!.fps : 1, end = info ? (info.len - 1) / this.clips!.fps : 1;
    // (the loop off: played to the last frame and held there; played again from there, from the start)
    let t0 = s.t, held = false;
    if (s.playing && !s.loop && t0 >= end - 1e-6) t0 = 0;
    if (s.playing && !s.loop && t0 + dt * s.speed >= end) { dt = Math.max(0, (end - t0) / Math.max(1e-3, s.speed)); held = true; }
    // (the controller's time is the store's: seeked there, then stepped on by dt, as the store's is)
    c.anim.setSpeed(s.speed);
    c.anim.seek(t0);
    const out = c.update(dt);
    // (the grid moves back under the feet as the body travels)
    const cell = 0.25;
    this.grid.position.z = -(((out.root[2] % cell) + cell) % cell);
    // (a loop runs on, its root with it; another clip starts again at its end)
    if (held) set({ t: end, playing: false });
    else if (s.playing) set({ t: (t0 + dt * s.speed) % (info?.kind === 'loop' ? len * 1000 : len) });
    await this.apply(held ? 'fit' : hair, out.pose, mixW(out.face, Object.keys(s.face).length ? faceWeights(s.face) : {}));
  }

  // ---- Anim's transport (AnimBar.tsx; Space in the window)
  /** frames a second of the clips (Clay's: 30) */
  get fps(): number { return this.clips?.fps ?? 30; }
  /** the clip in hand */
  clipNow(): ClipInfo | null { const s = get(); return s.clips.find((x) => x.name === s.clip) ?? null; }
  /** play or pause (`on`: that); at the end with the loop off, playing starts again from the start */
  play(on = !get().playing): void {
    set({ playing: on });
    if (!on) this.settle();
  }
  /** the clip at time `t` (s), paused; `live`: a scrub going on (the hair carried, fitted on its release) */
  seek(t: number, live: boolean): void {
    const c = this.clipNow(), end = c ? (c.len - 1) / this.fps : 0;
    this.edit(live, () => set({ t: Math.max(0, Math.min(end, t)), playing: false }));
  }
  /** `n` frames on (back when negative) from the frame shown, paused */
  step(n: number): void {
    const c = this.clipNow();
    if (!c) return;
    const len = c.len / this.fps, f = Math.round((((get().t % len) + len) % len) * this.fps);
    this.seek(Math.max(0, Math.min(c.len - 1, f + n)) / this.fps, false);
  }
  /** another clip, from its start */
  setClip(name: string): void { set({ clip: name, t: 0 }); }

  // ---- Pose: the poses a pose starts from (Clay's People window's STARTS): as modelled, T and A
  start(kind: StartPose): void { set(startState(kind)); }

  /** the window's frame loop: a clip playing, a sweep, the look following the camera */
  private inFlight = false;
  tick(now: number): void {
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    if (!this.mode || this.inFlight) return;
    // (the rings keep their size in the view as the camera comes closer or goes back)
    if (this.mode === 'pose' && this.gizmoDist > 0 && this.gizmo.group.visible) {
      const cam = this.editor.stage?.camera, c = this.gizmo.rings[0]?.centre;
      if (cam && c && Math.abs(cam.position.distanceTo(c) / this.gizmoDist - 1) > 0.08) this.drawGizmo();
    }
    // (the skeleton thinner as the camera comes close: a hand's bones should not hide the hand. Drawn again when the
    // camera has come or gone a good way)
    const sd = this.editor.stage?.viewDist ?? 0;
    if (this.skeleton.group.visible && sd > 0 && Math.abs(sd / Math.max(1e-3, this.skDist) - 1) > 0.1) { this.skDist = sd; this.drawSkeleton(); }
    const s = get();
    let job: Promise<void> | null = null;
    if (this.mode === 'anim' && (s.playing || s.look === 'camera')) job = this.animFrame(s.playing ? dt : 0, 'follow');
    else if (this.mode === 'rig' && s.sweep) { this.sweepT = (this.sweepT + dt / 4) % 1; job = this.apply('follow'); }
    else if (this.mode === 'pose' && s.look === 'camera') job = this.lookFrame(dt);
    if (job) { this.inFlight = true; void job.finally(() => { this.inFlight = false; }); }
  }
  private looker: HumanRig | null = null;
  private async lookFrame(dt: number): Promise<void> {
    const r = this.rest48, st = this.editor.stage;
    if (!r || !st) return;
    this.looker ??= new HumanRig(r, null, this.limitsNow(), this.editor.topologyNow()?.expressions ?? null);
    const s = get();
    this.looker.pose.set(solvePose(s.pose, r, this.limitsNow()));
    this.looker.pose.lookAt(st.camera.position.toArray() as V3, { eyesOnly: s.eyesOnly });
    const out = this.looker.update(dt);
    await this.apply('follow', out.pose, mixW(out.face, Object.keys(s.face).length ? faceWeights(s.face) : {}));
  }
  /** a play paused or a sweep stopped: the hair fitted again */
  settle(): void { void this.apply('fit', this.posedNow ?? undefined, this.faceNow ?? undefined); }
}

function mixW(a: Weights, b: Weights): Weights { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = (o[k] ?? 0) + v; return o; }


/** the view's pointer while posing: a joint under it picks its bone; an IK goal or pole under it drags in the view's
 *  plane; in Pose, a ring of the picked bone's turns it about that axis within its range (one bone is picked at a
 *  time: no Shift or Ctrl/⌘ meaning) */
class PoseTool implements StageTool {
  private drag: { limb: Limb; kind: 'goal' | 'pole'; plane: THREE.Plane } | null = null;
  /** a ring in hand: the bone, its whole turn at the press (degrees), the axis, its range, the drag */
  private turning: { bone: Bone; t0: V3; axis: 0 | 1 | 2; lo: number; hi: number; drag: RingDrag } | null = null;
  constructor(private readonly pe: PoseEditor) {}
  /** the picked bone's ring under the pointer (Pose) */
  private ringAt(e: PointerEvent): { i: number; deg: number } | null {
    const st = this.pe.editor.stage;
    if (!st || !this.pe.gizmo.rings.length || !this.pe.gizmoBone()) return null;
    const r = st.canvas.getBoundingClientRect();
    return hitRing(this.pe.gizmo.rings, (p) => st.toScreen(p), e.clientX - r.left, e.clientY - r.top);
  }
  private setHot(i: number | null): void {
    if (this.pe.gizmoHot === i) return;
    this.pe.gizmoHot = i;
    this.pe.drawGizmo();
    this.pe.editor.stage?.redraw();
  }
  private near(e: PointerEvent): { b: number; d: number } | null {
    const st = this.pe.editor.stage;
    // (Anim with its rig hidden: no joint to pick, a press orbits the view as anywhere else)
    if (!st || (!this.pe.rigShown() && this.pe.inAnim())) return null;
    const r = st.canvas.getBoundingClientRect();
    let best: { b: number; d: number } | null = null;
    this.pe.joints.forEach((j, b) => {
      if (b >= N_BONE || b === B.prop) return;
      const s = st.toScreen(new THREE.Vector3(...j)), d = Math.hypot(s.x - (e.clientX - r.left), s.y - (e.clientY - r.top));
      if (d < 12 && (!best || d < best.d)) best = { b, d };
    });
    return best;
  }
  private handleAt(e: PointerEvent): { limb: Limb; kind: 'goal' | 'pole'; at: V3 } | null {
    const st = this.pe.editor.stage;
    if (!st) return null;
    const r = st.canvas.getBoundingClientRect(), p = usePose.getState().pose;
    for (const l of LIMBS) {
      const g = p.ik?.[l];
      if (!g?.on) continue;
      for (const [kind, at] of [['goal', g.at], ['pole', g.pole]] as const) {
        if (!at) continue;
        const s = st.toScreen(new THREE.Vector3(...at));
        if (Math.hypot(s.x - (e.clientX - r.left), s.y - (e.clientY - r.top)) < 12) return { limb: l, kind, at };
      }
    }
    return null;
  }
  down(e: PointerEvent, ray: THREE.Ray): boolean {
    const st = this.pe.editor.stage;
    if (!st) return false;
    const ring = this.ringAt(e), bone = this.pe.gizmoBone();
    if (ring && bone) {
      const g = this.pe.gizmo.rings[ring.i], r = st.canvas.getBoundingClientRect();
      this.turning = { bone, t0: this.pe.turnOf(bone), axis: g.axis, lo: g.lo, hi: g.hi, drag: new RingDrag(g, ray, e.clientX - r.left, e.clientY - r.top, ring.deg, (p) => st.toScreen(p)) };
      this.setHot(ring.i);
      st.canvas.style.cursor = toolCursor('rotate');
      return true;
    }
    const h = this.handleAt(e);
    if (h) {
      const n = st.camera.getWorldDirection(new THREE.Vector3());
      this.drag = { limb: h.limb, kind: h.kind, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...h.at)) };
      return true;
    }
    const j = this.near(e);
    if (j) { usePose.setState({ bone: BONES[j.b], finger: null }); return true; }
    return false;
  }
  move(e: PointerEvent, ray: THREE.Ray): void {
    const tu = this.turning, st = this.pe.editor.stage;
    if (tu && st) {
      // (the turn about the ring's axis, from where it was at the press, kept within the range the ring shows)
      const r = st.canvas.getBoundingClientRect(), t: V3 = [...tu.t0];
      t[tu.axis] = Math.max(tu.lo, Math.min(tu.hi, tu.t0[tu.axis] + tu.drag.delta(ray, e.clientX - r.left, e.clientY - r.top)));
      this.pe.edit(true, () => this.pe.setTurn(tu.bone, t));
      return;
    }
    if (!this.drag) return;
    const hit = ray.intersectPlane(this.drag.plane, new THREE.Vector3());
    if (!hit) return;
    const d = this.drag;
    this.pe.edit(true, () => this.pe.setGoal(d.limb, d.kind === 'goal' ? { at: hit.toArray() as V3 } : { pole: hit.toArray() as V3 }));
  }
  up(): void {
    // (the release: the body posed once more with the hair fitted, as a field's commit does)
    if (this.drag || this.turning) this.pe.refresh();
    if (this.turning) this.setHot(null);
    this.drag = null;
    this.turning = null;
  }
  hover(_ray: THREE.Ray | null, e?: PointerEvent): void {
    const st = this.pe.editor.stage;
    if (!st) return;
    if (!e) { this.setHot(null); if (usePose.getState().hover !== null) usePose.setState({ hover: null }); return; }
    const ring = this.ringAt(e);
    this.setHot(ring?.i ?? null);
    const j = ring ? null : this.near(e), hover = j ? j.b : null;
    if (usePose.getState().hover !== hover) usePose.setState({ hover });
    // (the cursors Clay's editors use: its Turn tool's over a ring, its node pointer over a joint or a limb's handle, and
    // off them the view's own, the camera tool's)
    const cur = ring ? toolCursor('rotate') : j || this.handleAt(e) ? NODE_CURSOR : '';
    if (st.canvas.style.cursor !== cur) st.canvas.style.cursor = cur;
  }
}

