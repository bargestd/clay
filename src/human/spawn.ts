// Adam as a library: a person from a DNA, groomed and dressed, in any three.js scene (Kobina, 6 Dec 2026:
// "calling a function and passing it all the appropriate data should spawn a human with clothing and everything a human
// has that clay provides"). The steps are the Adam window's own, from the code the window runs:
//
//   const kit = await HumanKit.load();          // once a page: the topology, the garment library, Clay's clips
//   const h = await kit.spawn(dna);             // the DNA (or its JSON text, as the window saves it)
//   scene.add(h.object);                        // place and turn it as any Object3D
//   h.play('walk');                             // a clip from Clay's people pack, retargeted to this body
//   each frame: h.update(dt); h.beforeRender(camera); renderer.render(scene, camera); h.afterRender();
//   (a crowd: view = crowdView(camera, sun) once a frame, then h.see(view) before each h.update: nothing for those
//   out of view; and its levels: kit.spawn(dna, { ladder: n }), then a Ladder's pick once a frame (ladder.ts), each
//   person switching as the window switches its Levels)
//   h.hold(flag, 'handR');                       // a thing held in a hand, carried by it, the hand closed round it (held.ts)
//   h.dispose();
//
// - The body: baked by the accra-human worker, drawn by HumanFigure (figure.ts, the window's person), its look from
//   the DNA by person.ts (the window's store's steps): skin, eyes, mouth, lines, definition, the face's parts, the
//   hair of the head, the face and the body, the base layer under 18.
// - The clothes: the DNA's `wardrobe`, worn as the window wears it (wardrobe/dress.ts: the age's versions, the minors'
//   base layer, the pants), fitted by the wardrobe's worker at the body's level, drawn by GarmentView
//   (wardrobe/look/view.ts: materials, fabrics, prints, wrinkles), the hat over the hair; a placed shoe drawn on its
//   own as the window draws it (wardrobe/shoes/placed.ts), the poses stood in the shoes' stance; the jewellery worn
//   (wardrobe/jewellery/placed.ts: rigid at its places, carried by its bones, a chain at its rest round the neck).
// - The face: the expressions carried onto the body in its bake, weighed each frame as the window's Expr mode weighs
//   them (expressions.ts: the asked, none is Neutral with the lips closed; idle life; the rig's face over them).
// - The motion: Clay's clips through the rig's controller (rig/controller.ts), posed in the worker on the full rig with
//   its correctives (the window's Anim mode), the clothes posed with it, the hair following the head.
// - The cloth: skinned with the body at every level, over the outfit's one-time drape where it has one (OutfitItem.drape;
//   Kobina, 20 Dec 2026: "for clothing we'll disable draping"). Live cloth (ADR-0043, wardrobe/runtime/liveCloth.ts:
//   simulated in workers of its own, each pose held until its cloth is in) only where `cloth: 'live'` asks for it, at
//   the editor's and the close levels.
// Each person has its own workers (the body's, the clothes', the cloth's): a worker holds one body and one fit, and
// poses them every frame. That is the close people's way, a handful at a time; the street's crowds are posed on the GPU from
// the street levels (the crowd work).
import * as THREE from 'three';
import { HumanFigure, type StagePose } from './figure';
import { HumanClient, expect } from './client';
import type { RigInfo, Topology } from './protocol';
import { SKINS, type Skin } from './protocol';
import type { HumanDNA } from './dna.gen';
import { showLook, type Grown } from './person';
import { readHatVolume } from './hair/hat';
import { headDrawnAt, type BodyLevel } from './hair/lod';
import { WardrobeClient, expectReply } from './wardrobe/runtime/client';
import type { HeelStance } from './wardrobe/runtime/heel';
import { heelToes, withHeel } from './wardrobe/runtime/heel';
import { streetMatrices } from './rig/ik';
import { restPose } from '../editor/rig/skeleton';
import { GARMENT_LEVELS } from './wardrobe/format/types';
import { GARMENTS_URL, loadLibrary, outfitOf, type LibraryGarment } from './wardrobe/look/library';
import { GarmentView, garmentPush } from './wardrobe/look/view';
import { PlacedShoes, type RestPress } from './wardrobe/shoes/placed';
import { PlacedJewellery } from './wardrobe/jewellery/placed';
import { jewelleryOf } from './wardrobe/jewellery/jewel';
import { clothOfRows, clothRows, fitItems, pantsUnder, showFit, trimsPants, wornBy } from './wardrobe/dress';
import type { LayerForm } from './layerForm';
import { LiveCloth } from './wardrobe/runtime/liveCloth';
import { wind } from '../core/wind';
import type { LiveFrame } from './wardrobe/look/view';
import { HumanRig, type PlayOpts, type StepOpts } from './rig/controller';
import { loadRig, RigBatch, WasmHumanRig, type WasmStepOpts } from './rig/wasm';
import { PooledHumanRig, RigPool } from './rigPool';
import { loadClips, type Clips } from './rig/clips';
import { limitsAt } from './rig/limits';
import { extraQuats } from './rig/full';
import { headMatrix } from './rig/posed';
import { askedWeights, cycleWeights, idleWeights, mix, seedOf, shapeWeights, talkWeights, type FaceAsk, type Weights } from './expressions';
import { FACE, faceShows, HIDDEN_LEVEL, LADDER, LADDER_LOW, SMALL_SHADOWS, type Rung } from './ladder';
import { SHADOW_TWINS, ShadowTwins } from './shadowTwin';
import { showHair } from './person';
import type { WardrobeReply, WearItem } from './wardrobe/runtime/protocol';
import type { FittedGarment, SkinnedGarment } from './wardrobe/runtime/fitter';
import { FullPalette, StreetPalette, bodySkin8, fullSlots, isSkinned, setSkin8, skinMesh, type GpuPalette } from './gpuSkin';
import { FAR_FIT_MOST, FarBodies, FarStandIn } from './farBody';
import { FarBatch, farSig, loadCrowd, type FarEntry, type FarPerson } from './farBatch';
import { ProgramWarmer, type WarmDrawer, type WarmInfo, type WarmMesh, type WarmVariant } from './warmPrograms';
import type { ItemLook } from './wardrobe/look/view';
import { Held, type Hand, type HoldOptions } from './held';
import { WorkerPool, poolSize } from './pool';
import { hairOnClothes, setHairPool } from './hair/runtime';
import { loadLook } from './wardrobe/look/lookWasm';
import { loadFigure, loadLayerShapes } from './figureWasm';
import type { HumanReply } from './protocol';
import { picturesDrawnBy } from './pictures';

/** the pack the window reads (model.ts PACK_URL) and Clay's people pack, whose clips the window's Anim mode plays */
export const HUMAN_PACK_URL = '/data/v1/npc/human/';
export const PEOPLE_PACK_URL = '/data/v1/npc/';

export interface KitOptions {
  packUrl?: string; garmentsUrl?: string; peopleUrl?: string;
  /** Adam's pool (pool.ts): the most workers the crowd's bodies share, and as many for their clothes (default
   *  poolSize(): a third of the cores each); 0: each person its own workers, as before 13 Dec 2026 */
  pool?: number;
  /** Adam's rig workers (rigPool.ts, the game's Quality.humanRigPool): the people's rigs stepped in this many workers,
   *  not on the page (the same answers to the bit, a frame later); 0 (the default), or a page that cannot share memory
   *  with its workers: on the page. `rigPoolCheck`: every person stepped on the page too and each answer compared
   *  ('break': one step of the page's put off by a hair, to show the check sees it) */
  rigPool?: number;
  rigPoolCheck?: 'on' | 'break' | null;
}

export interface SpawnOptions {
  /** the body's level (hair/lod.ts): 'editor' the window's, 'close' … 'far' the street's. Its hair and its clothes
   *  are at the same level, as in the window's Levels mode */
  level?: BodyLevel;
  /** its level on the six levels' ladder (ladder.ts: 0 … 5), in place of `level`: made at that level's body, and
   *  moved from one to another by setLevel (a Ladder's pick). Where live cloth is asked for, it is at L0 alone */
  ladder?: number;
  /** the skinning the worker poses with (protocol.ts SKINS): the window's default, its correctives */
  skin?: Skin;
  /** the clothes skinned (the default), or as live cloth at the editor's and the close levels */
  cloth?: 'live' | 'skinned';
  /** the most workers a person's live cloth is shared among (the window's: 4, for one person) */
  clothWorkers?: number;
  /** the person's id: its idle life's seed (the window's: the character's id). The DNA's name when not given */
  id?: string;
  /** each pose finished in the body's worker (finish.ts: the shoes' press, the layer's shape, the bounds), the page
   *  only drawing it; false: on the page, as the window does (the same pose either way). Default true */
  finish?: boolean;
  /** the worker's finish in TypeScript (finish.ts), not its Rust port (finish.rs, the default; the same answer to the
   *  byte): for the A/B */
  finishTs?: boolean;
  /** the rig stepped by controller.ts in TypeScript, not its Rust port (wasm/accra-rig, rig/wasm.ts, the default; the
   *  same numbers to the bit): for the A/B */
  rigTs?: boolean;
  /** the face's weights a frame made by faceTick in TypeScript (expressions.ts), not by the rig's kernel (wasm/accra-rig
   *  face.rs, the default with the Rust rig; the same weights to the bit): for the A/B */
  faceTs?: boolean;
  /** the clothes worker's render copy, normals and wrinkles in TypeScript (cloth.ts, wrinkleField.ts), not their Rust
   *  port (clothrender.rs, the default; the same answer to the byte): for the A/B */
  clothesTs?: boolean;
  /** at the levels whose skin is the street's (ladder.ts: the far level), the body, its layer and its clothes skinned
   *  on the GPU by the pose's street matrices (gpuSkin.ts), their workers asked for nothing but a switch's pose; false:
   *  posed in the workers at every level. The positions the same to 0.3 µm, the normals the rest's turned (the
   *  game's Quality.humanGpuSkin). Default true */
  gpuSkin?: boolean;
  /** at the levels whose skin is the full rig's (ladder.ts: the near level, the middle level's upper part), the body,
   *  its layer and its clothes skinned on the GPU too, by the full rig's matrices (gpuSkin.ts FullPalette): the body's
   *  worker asked for the matrices alone, the clothes' for nothing. Needs gpuSkin and 1,024 vertex uniform vectors
   *  (the game's Quality.humanGpuSkinNear). Default false */
  gpuSkinNear?: boolean;
  /** the shared far body (farBody.ts): a person at the far level this many seconds (skinned on the GPU, gpuSkin) drawn
   *  by its variant's far body and its own full-size body let go, in the page, on the GPU and in its workers, until it
   *  comes nearer; 0 (the default): never (the game's Quality.humanSharedFar) */
  sharedFar?: number;
  /** the programs a switch of the body's level draws with made ahead, before it is shown, and its shadow cast from
   *  then (warmPrograms.ts); false: made in the switch's first frame, its shadow cast as the level is asked (for the
   *  A/B). Default true */
  warmSwitch?: boolean;
  /** a switch of the body's level made off the page (Kobina, 7 Dec 2026, "move it"): the hair placed in its worker on
   *  the body at rest, once a switch (hair/place.ts; the poses carry it with the head), and the body's hair, which no
   *  pose of a crowd's draws, never grown; false: on the page, as the window does. Default true */
  switchThere?: boolean;
  /** a pose sends the GPU only the runs of the level drawn (figure.ts sendBody, the pack's render order); false: the
   *  whole arrays every pose. Default false: on ANGLE Metal the runs made the long frames worse (figure.ts levelRuns) */
  levelRuns?: boolean;
}

/** the face asked of a person: the window's Expr panel (a preset, a viseme, ARKit weights; none at all is Neutral,
 *  the lips closed), its clip ('none', 'talk': visemes in a seeded run, 'cycle': the presets in turn) and its idle
 *  life (blinks, glances, breath) */
export interface Face extends FaceAsk { idle: boolean }

/** a pose held for its cloth longer than this (ms) is drawn anyway (the window's driver's) */
const HELD_MS = 250;
/** the stack's fit over the coarse levels in the clothes workers (wasm wardrobe_set_clearance's bits: 1 the clearance
 *  from below, 2 the lines at every vertex; Adam at scale, item 8b, 14 Dec 2026): both, unless the street's ?overclear=
 *  asks otherwise, for the A/B. Sent with each clothes 'load' */
export const CLEARANCE = { mode: 3 };
/** the garments' street levels as Kobina's remesh made them again from their editor levels (Adam at scale, items 3 and
 *  4, 14 Dec 2026; tools/human/wardrobe/remesh_levels.mjs), or as they were (`on` false: the street's ?remesh=0), for
 *  the A/B. Sent with each clothes 'load' */
export const REMESH = { on: true };
/** a hang's hold off the legs where its clothes are posed on the CPU (the editor and close levels: L0 with live cloth
 *  off, L1; wasm wardrobe skin::hold; Kobina, 14 Dec 2026: "the legs tear through her dress when live cloth is off"):
 *  on, unless the street's ?leghold=0 asks otherwise, for the A/B. Sent with each clothes 'load' */
export const LEG_HOLD = { on: true };
/** a hang's folds untangled after its skinning on the CPU (the editor and close levels; wasm wardrobe skin::untangle;
 *  Kobina, 14 Dec 2026: "my biggest gripe is with the clothes tearing it's so consistent"): on, unless the street's
 *  ?untangle=0 asks otherwise, for the A/B. Sent with each clothes 'load' */
export const UNTANGLE = { on: true };
/** a hang's inner face carried by its outer face after the skinning, the hold and the untangle on the CPU (the editor
 *  and close levels; wasm wardrobe skin::shell: the shell's two faces crossed in a stride and showed as shards): on,
 *  unless the street's ?shell=0 asks otherwise, for the A/B. Sent with each clothes 'load' */
export const SHELL = { on: true };
/** a 3 × 4 map by rows, as the workers send one (Posed.hairHead), as a three.js matrix; none sent or empty: undefined */
function rows34(a: Float32Array | undefined): THREE.Matrix4 | undefined {
  return a && a.length >= 12 ? new THREE.Matrix4().set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1) : undefined;
}

/** a fit's answer (the wardrobe worker's) */
type Fit = Extract<WardrobeReply, { type: 'fit' }>;
/** a body level asked for and its fit, shown with the first pose posed at it (Human.setLevel) */
interface Reform {
  to: BodyLevel; fit: { f: Fit; level: number } | null;
  /** its base layer made in the body worker (layerForm.ts; null: made on the page at the switch), its number there,
   *  what it was made against (figure.ts formStamp), and the key its shape is finished with (given at the pose that
   *  shows it) */
  form: { seq: number; f: LayerForm; stamp: unknown[]; key: number | null } | null;
  /** its number (Human.reformTicket): its fit set aside under it in the clothes' worker (`staged`), taken by its first
   *  pose */
  ticket: number; staged: boolean;
  /** when each part of it ended (performance.now(), ms): Human.switchLog */
  at: SwitchAt;
}
/** a switch's parts' ends (ms, performance.now()): asked by the ladder, a switch's pose under way waited for, the fit,
 *  the layer, the programs, its first pose asked; and the fit's own time in its worker (ms) and the body level shown */
interface SwitchAt { from: BodyLevel; asked: number; waited: number; fitted: number; fitWorker: number; formed: number; warmed: number; posed: number; warmInfo?: WarmInfo;
  /** the time it was ready and its person out of view (ms): not posed, so its first pose waited for it to be seen */
  away: number }
/** a switch of a body's level timed (Human.switchLog), ms from the one part's end to the next: `wait` a switch's pose
 *  under way, `fit` the clothes' worker's answer (`fitWorker` of it its own time, the rest its turn behind the others'
 *  work), `form` the base layer in the body's worker, `warm` the programs made ahead, `next` till its first pose was
 *  asked (the level shown posed meanwhile), `pose` that pose (the workers, then the frame's turn, formSlot), `apply` the
 *  page's own time showing it (the main thread's, in one frame), `total` the ladder's ask to shown */
export interface SwitchTimes { from: BodyLevel; to: BodyLevel; wait: number; fit: number; fitWorker: number; form: number; warm: number; next: number; pose: number; apply: number; total: number; warmInfo?: WarmInfo;
  /** of `next`, the time its person was out of view (not posed), and the rest, in view */
  away: number; nextSeen: number }
/** the switches each person keeps timed (Human.switchLog), the oldest let go */
const SWITCH_LOG = 32;
/** the level shown posed through a switch of the body's level, on its own fit (14 Dec 2026). Off (street-life's
 *  ?switchpose=0, the A/B): as before, no pose asked from the switch's start to its first pose, the person carried on
 *  standing still in its last one. `soon`: a switch made ready posed at the next frame, not at its level's next pose
 *  (27 ms at the median, 97 at the 90th percentile, sweeping 40 people; ?switchsoon=0: at the level's rate). A switch's
 *  first pose put ahead of the other people's poses in the workers was tried (14 Dec 2026): a tie at best, taken out */
export const SWITCH_POSE = { on: true, soon: true };

/** what the camera sees, for a crowd's culling (Human.see): made once a frame by crowdView. `light` the way the sun's
 *  light goes (unit, world), for the shadows of people out of view that fall into it; null: no shadows */
export interface CrowdView { readonly frustum: THREE.Frustum; light: THREE.Vector3 | null }
const _vp = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** the camera's view this frame (and the sun's way, if it casts shadows), into `out` (no allocation once made) */
export function crowdView(camera: THREE.Camera, sun: THREE.DirectionalLight | null, out: CrowdView = { frustum: new THREE.Frustum(), light: null }): CrowdView {
  camera.updateMatrixWorld();
  _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  out.frustum.setFromProjectionMatrix(_vp);
  if (sun?.castShadow) {
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    out.light = (out.light ?? new THREE.Vector3()).copy(sun.target.getWorldPosition(_a).sub(sun.getWorldPosition(_b))).normalize();
  } else out.light = null;
  return out;
}
/** a person's reach round its middle (m): a tall man's head and feet, his arms out, a wide skirt's hem, with room for
 *  a frame's turn of the camera, so one coming into view is posed before he shows */
const REACH = 1.3;
/** the most a person's shadow is followed out (m): the shadow of a low sun's, past that too faint to matter */
const SHADOW_REACH = 12;
/** out of view, the rig is stepped one frame in this many, by the time owed (where a walker goes is its clip's; how
 *  it stands is not seen). 0.16 ms a rig a frame on the main thread (19 people: 3 ms of a 3.5 ms frame with one in view) */
const UNSEEN_RIG_EVERY = 4;
/** the rig's steps as the street takes them (HumanRig.update): its street matrices made here, with the heel; out of
 *  view, the root alone (Adam at scale, 13 Dec 2026) */
const STEP_SEEN: StepOpts = { street: false }, STEP_AWAY: StepOpts = { street: false, rootOnly: true };
/** the same in Rust (rig/wasm.ts), the street's matrices in the shoes' stance made in the same call (the `heeled`:
 *  streetMatrices(info.street, withHeel(pose, heel)), bit for bit) */
const STEP_SEEN_RS: WasmStepOpts = { street: false, heeled: true }, STEP_AWAY_RS: WasmStepOpts = STEP_AWAY;

/** one switch of a body's level shown a frame, on the page (Human.applyForm): the ladder starts one a frame, but they
 *  land when their poses do, and several came in one frame when the camera jumped (7 at once: 6 to 19 MB of geometry
 *  uploaded and a shader or two made in that frame's draw, 45 to 80 ms). A switch that finds the frame's taken waits
 *  for the next frame's turn, in order */
let formSlotAt: number | null = null;
const formSlotQueue: (() => void)[] = [];
function formSlot(): Promise<void> {
  const now = (document.timeline.currentTime as number | null) ?? performance.now();
  if (formSlotAt !== now && !formSlotQueue.length) { formSlotAt = now; return Promise.resolve(); }
  return new Promise((go) => { if (formSlotQueue.push(go) === 1) requestAnimationFrame(nextFormSlot); });
}
function nextFormSlot(): void {
  formSlotAt = (document.timeline.currentTime as number | null) ?? performance.now();
  formSlotQueue.shift()?.();
  if (formSlotQueue.length) requestAnimationFrame(nextFormSlot);
}

/** what every person of a page shares: the body's topology, the garment library, the clips */
export class HumanKit {
  private constructor(
    readonly packUrl: string, readonly garmentsUrl: string,
    readonly topology: Topology, readonly library: LibraryGarment[], readonly clips: Clips,
    /** the workers the people's bodies and clothes share (null: each person its own) */
    readonly bodyPool: WorkerPool<HumanReply> | null, readonly clothesPool: WorkerPool<WardrobeReply> | null,
  ) {}

  private readonly byId = new Map<string, LibraryGarment>();
  garment(id: string): LibraryGarment | undefined {
    if (!this.byId.size) for (const g of this.library) this.byId.set(g.id, g);
    return this.byId.get(id);
  }

  /** the renderer the people are drawn by, their scene and camera (drawnBy): a switch to the GPU's skinning has its
   *  programs made there first, in parallel (KHR_parallel_shader_compile), so no frame waits on a compile. Null: made
   *  when first drawn */
  drawer: WarmDrawer | null = null;
  /** `into`: the target the scene's main pass is drawn into (null: the canvas), for the programs made ahead */
  drawnBy(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, into: THREE.WebGLRenderTarget | null = null): void { this.drawer = { renderer, scene, camera, into }; picturesDrawnBy(renderer); }
  /** the programs a switch draws with made ahead (warmPrograms.ts), and a palette for those of a person not yet
   *  skinned on the GPU */
  readonly warmer = new ProgramWarmer();
  warmPalette: StreetPalette | null = null;
  /** the same for the full rig's (gpuSkinNear) */
  warmFull: FullPalette | null = null;
  /** the full rig's palette's slots (the bones that carry weight), null when the GPU cannot take them as a uniform
   *  array beside the skin's own (BONES_GLSL: 3 vec4 a slot) or the pack has no full skin */
  get fullSlots() {
    if (this.fullSlotsNow === undefined) {
      const f = this.topology.skin.full, d = this.drawer;
      const most = d ? d.renderer.capabilities.maxVertexUniforms : 1024;
      const s = f ? fullSlots(f) : null;
      // (the skin's own program takes 285 vec4 besides: room for it and the slots, and a margin)
      this.fullSlotsNow = s && 3 * s.n + 400 <= most ? s : null;
    }
    return this.fullSlotsNow;
  }
  private fullSlotsNow: ReturnType<typeof fullSlots> | null | undefined = undefined;

  /** Adam's rig workers (rigPool.ts; KitOptions.rigPool): the people's rigs stepped there, not on the page; null: on
   *  the page (a RigBatch) */
  rigPool: RigPool | null = null;
  private rigLoad: Promise<RigBatch> | null = null;
  /** the people's rigs in Rust (wasm/accra-rig: Adam's rig step ported bit for bit; Kobina, 13 Dec 2026, "rust/wasm
   *  from TS is very important to me"): one batch a kit, its clips and the face's channels sent once, each person a
   *  slot of it */
  rigBatch(): Promise<RigBatch> {
    return (this.rigLoad ??= loadRig().then(() => new RigBatch(this.clips, this.topology.expressions, 64)));
  }

  private farNow: FarBodies | null | undefined = undefined;
  /** the shared far bodies (farBody.ts): the far level's vertices and skin read once, the variants' shapes made once
   *  each; null when the pack has no far level */
  get farBodies(): FarBodies | null {
    if (this.farNow === undefined) this.farNow = FarBodies.of(this.topology, this.packUrl);
    return this.farNow;
  }
  /** the far crowd's batches (farBatch.ts, Quality.humanFarBatch): everyone drawn by a stand-in drawn in four draws;
   *  null: each by its own objects */
  farBatch: FarBatch | null = null;
  /** the batches made for `people` at most and `layers` pictures of each kind on the kit's renderer (drawnBy first),
   *  their programs made there before any draw */
  async useFarBatch(people: number, layers: number): Promise<FarBatch | null> {
    if (!(people > 0) || !this.drawer) return null;
    this.farBatch ??= await FarBatch.make(this.drawer, people, layers);
    return this.farBatch;
  }

  /** how many people the kit can make at once without them queueing behind each other: its pools' workers (1 with
   *  none: each person's own workers, made one after another as before) */
  get makeAtOnce(): number { return Math.max(1, this.bodyPool?.size ?? 1); }

  static async load(o: KitOptions = {}): Promise<HumanKit> {
    const packUrl = new URL(o.packUrl ?? HUMAN_PACK_URL, location.href).href;
    const garmentsUrl = new URL(o.garmentsUrl ?? GARMENTS_URL, location.href).href;
    const n = o.pool ?? poolSize();
    setHairPool(n);
    const bodyPool = n > 0 ? new WorkerPool<HumanReply>(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), n) : null;
    const clothesPool = n > 0 ? new WorkerPool<WardrobeReply>(() => new Worker(new URL('./wardrobe/runtime/worker.ts', import.meta.url), { type: 'module' }), n) : null;
    // (pooled: the topology read by the body pool's first worker, which keeps the pack for the people to come)
    const c = bodyPool ? new HumanClient(bodyPool.seat()) : new HumanClient();
    try {
      // (the wasm compiled once here and sent to every pooled worker with its 'load': none compiles its own)
      const module = n > 0 ? await WebAssembly.compileStreaming(fetch(HUMAN_WASM_URL)).catch(() => undefined) : undefined;
      // (and every pooled worker made and given the pack now, in parallel, so no person waits on a pack read)
      // (the garment view's loops' wasm too, before anyone is dressed: accra-look, lookWasm.ts)
      const [r, library, clips] = await Promise.all([c.ask({ type: 'load', url: packUrl, module }), loadLibrary(garmentsUrl), loadClips(o.peopleUrl ?? PEOPLE_PACK_URL),
        bodyPool?.warm({ type: 'load', url: packUrl, light: true, module }), clothesPool?.warm({ type: 'load', packUrl, garmentsUrl, module }), loadLook(),
        // (the figure's loops' wasm, accra-figure, and the page's instance of this one for the layer's shape: figureWasm.ts)
        loadFigure(), loadLayerShapes(module),
        // (the far crowd's kernel: the stand-ins' layer shape and the far batch, accra-crowd)
        loadCrowd()]);
      const kit = new HumanKit(packUrl, garmentsUrl, expect(r, 'load').topology, library, clips, bodyPool, clothesPool);
      // (the rigs' workers given the clips and the expressions: rigPool.ts)
      kit.rigPool = await RigPool.make(o.rigPool ?? 0, clips, kit.topology.expressions, o.rigPoolCheck ?? null);
      return kit;
    } finally { c.terminate(); }
  }

  /** a person from a DNA (its JSON text or the object): baked, looked, groomed, dressed and rigged */
  async spawn(dna: HumanDNA | string, o: SpawnOptions = {}): Promise<Human> {
    const h = new Human(this, typeof dna === 'string' ? JSON.parse(dna) as HumanDNA : structuredClone(dna), o);
    try { await h.ready; } catch (e) { h.dispose(); throw e; }
    return h;
  }
}

/** Adam's wasm, compiled once for a kit's pooled workers (as the workers' own import names it) */
const HUMAN_WASM_URL = new URL('../wasm/human/accra_human_bg.wasm', import.meta.url).href;

export class Human {
  readonly figure = new HumanFigure();
  readonly ready: Promise<void>;
  /** the body's level drawn now (hair/lod.ts) */
  get level(): BodyLevel { return this.form; }
  /** its level on the ladder (ladder.ts; -1: made at a fixed level, not on the ladder) */
  get ladderLevel(): number { return this.rung; }
  /** whether it is in its level's lower part (ladder.ts LowerPart: a slower pose, the street's skinning, no jewellery) */
  get ladderLow(): boolean { return this.low; }
  /** the stature its bake has (crown to sole, m): its height on the screen for the ladder */
  statureM = 1.7;
  /** its height on the screen (drawn px), set by the ladder's pick (ladder.ts OnLadder.screenPx): its face is ticked by
   *  it (faceTicked) */
  screenPx = NaN;
  /** the rig's controller: play clips, set a held pose, IK goals, the look (rig/controller.ts) */
  rig: HumanRig | WasmHumanRig | PooledHumanRig | null = null;
  /** the stance the Rust rig's `heeled` matrices were last given (undefined: none yet) */
  private rigHeel: HeelStance | null | undefined = undefined;
  private readonly rigTs: boolean;
  /** SpawnOptions.faceTs, and the rig its face was last asked of (faceTick: the ask sent to the kernel when it changes) */
  private readonly faceTs: boolean;
  private faceSent: WasmHumanRig | PooledHumanRig | null = null;
  private readonly clothesTs: boolean;
  /** the GPU's skinning at the street's levels (SpawnOptions.gpuSkin) and its palette, made when first wanted */
  private readonly gpuOn: boolean;
  private palette: StreetPalette | null = null;
  /** the same at the full rig's levels (SpawnOptions.gpuSkinNear) and its palette; the fit its garments could not be
   *  skinned on it (a bone of theirs with no slot: posed by the workers there) */
  private readonly nearOn: boolean;
  private full: FullPalette | null = null;
  private nearRefused: readonly FittedGarment[] | null = null;
  /** the placed shoes' press the street rest in the buffers was given (pressRest's version; -1 none) */
  private restPressed = -1;
  /** the shoes' press at their still pose taken back to the rest the full rig's GPU skin moves (the body worker's
   *  'restPress'): what it was made for (the DNA, the press's version, the heel) and what it moved; and the one asked */
  private restPress: (RestPress & { text: string; heel: HeelStance | null }) | null = null;
  private restPressAsked: { text: string; version: number; heel: HeelStance | null } | null = null;
  /** the garments shown (the fit's, showFit) and their skinned rest asked of the clothes worker for them */
  private shownFit: readonly FittedGarment[] | null = null;
  private skinned: { of: readonly FittedGarment[]; level: 0 | 2; g: SkinnedGarment[] } | null = null;
  private skinnedAsked: { of: readonly FittedGarment[]; level: 0 | 2 } | null = null;
  /** the street rest asked of the body worker for the GPU's skinning (its DNA's), kept only until it is in the
   *  buffers */
  private streetRest: { text: string; position: Float32Array; normal: Float32Array } | null = null;
  private streetRestAsked: string | null = null;
  /** the look the GPU's programs were made for (its body level and fit: warmGpu), and one being made */
  private gpuWarm: { form: string; fit: readonly FittedGarment[] | null; full: boolean } | null = null;
  private gpuWarming = false;
  /** the body's street skeleton and its maps from the rest (the worker's 'rig') */
  info: RigInfo | null = null;
  /** the shoes' stance (the fit's), the poses stand in it */
  heel: HeelStance | null = null;
  /** the root's travel in the clip playing (m, the body's own space): a walker's place moves by it */
  root: [number, number, number] = [0, 0, 0];
  /** each frame's numbers: the body's pose and the clothes' in their workers (ms), the controller's step */
  readonly ms = { body: 0, clothes: 0, rig: 0, warm: 0 };
  private readonly body: HumanClient;
  private clothes: WardrobeClient | null = null;
  private view: GarmentView | null = null;
  private shoes: PlacedShoes | null = null;
  private jewels: PlacedJewellery | null = null;
  private live: LiveCloth | null = null;
  /** the skinned garments of the poses held for their cloth, by the pose's number */
  private heldGarments: { n: number; gs: { positions: Float32Array; normals: Float32Array }[] }[] = [];
  private readonly clothOpt: SpawnOptions['cloth'];
  private readonly clothWorkers: number | undefined;
  private readonly finishThere: boolean;
  private readonly finishTs: boolean;
  private readonly switchThere: boolean;
  private rigInfo: Promise<RigInfo> | null = null;
  private text: string;
  private dnaNow: HumanDNA;
  private readonly skin: Skin;
  private grown: Grown = { hair: '', bodyHair: '' };
  private extra: Float32Array | null = null;
  private posing = false;
  /** the setups' versions last sent to the body worker for finishing the poses (finish.ts): the shoes' press's, the
   *  layer's shape's */
  private sentShoes = -1;
  private sentLayer = -1;
  /** the switches' base layers made in the body worker (Reform.form): the last's number, the bake last sent with one */
  private formSeq = 0;
  private formBodySent: object | null = null;
  private made = false;
  private dead = false;
  /** seen by the camera or its shadow is (see): unseen, it is not posed and nothing of it is drawn */
  private seen = true;
  /** back in view: shown once a pose asked since has landed, never in the pose it had when it went */
  private waking = false;
  /** out of view: the frames since the rig was stepped, and the time it owes */
  private rigSkip = 0;
  private rigOwed = 0;
  private readonly middle = new THREE.Sphere(new THREE.Vector3(), REACH);
  private readonly shade = new THREE.Sphere();
  /** the face asked (Human.setFace), the shader's weights made from it, whether they need making again */
  private readonly faceAsk: Face = { preset: null, intensity: 1, viseme: null, strength: 1, arkit: {}, clip: 'none', idle: false };
  private faceW: Float32Array<ArrayBuffer> | null = null;
  private faceDirty = true;
  private faceClipT0 = 0;
  private readonly seed: number;
  private t = 0;
  /** the body's level drawn, and the one last asked (a switch under way between them) */
  private form: BodyLevel;
  private formAsked: BodyLevel;
  /** its ladder level (-1: a fixed level), and what that level does (the fixed one's: every frame, everything) */
  private rung = -1;
  private low = false;
  private readonly fixed: Rung;
  private get step(): Rung { return this.rung < 0 ? this.fixed : (this.low ? LADDER_LOW : LADDER)[this.rung]; }
  /** a switch of the body's level: its fit under way, then the level and its fit waiting for the next pose; the latest
   *  asked wins. The level shown is posed meanwhile, on its own skinning (`skinShown`) and its own fit, which the clothes'
   *  worker keeps posed until the switch's first pose takes the new one (Fitter.stage). 14 Dec 2026: no pose was asked
   *  meanwhile (so none landed on the wrong fit), and a walker stood still in its last pose while carried on: Kobina,
   *  "while it's about to happen the char at the current LOD stop the movement anim and glides" */
  private reforming = false;
  private reformTicket = 0;
  private pendingForm: Reform | null = null;
  private posedWaiters: (() => void)[] = [];
  /** a switch's first pose under way (a switch after it waits for it: its layer is made against the body it shows) */
  private swapping = false;
  /** the skinning the level shown was last posed with (kept through a switch until its first pose) */
  private skinShown: Skin | null = null;
  /** its last switches of the body's level, timed (SwitchTimes), the newest last */
  readonly switchLog: SwitchTimes[] = [];
  /** the poses drawn on the GPU or by a stand-in (with the figure's own: posesShown) */
  private gpuShown = 0;
  /** the poses drawn of it so far, any way: one that does not change while it walks stands still in its last pose */
  get posesShown(): number { return this.figure.poseNumber + this.gpuShown; }
  /** the outfit as fitted (what a switch fits again): the worker's items, their looks, whether all are the library's */
  private items: WearItem[] = [];
  private looks: ItemLook[] = [];
  private libraryFit = false;
  private wornNow: ReturnType<typeof wornBy>['worn'] | null = null;
  /** between poses at a level's rate: the time owed, and the root's travel a second carried on meanwhile */
  private rootRate: [number, number, number] = [0, 0, 0];
  private readonly rootAt: [number, number, number] = [0, 0, 0];
  private castsNow = true;
  /** its small parts cast shadows now (ladder.ts SMALL_SHADOWS) */
  private castsSmallNow = true;
  /** its meshes drawn into the shadow map in one call each through twins (shadowTwin.ts) */
  private readonly twins = SHADOW_TWINS.on ? new ShadowTwins(this.figure.root) : null;
  /** SpawnOptions.warmSwitch */
  private warmOn = true;
  /** the shared far body (SpawnOptions.sharedFar): the seconds at the far level before it, the time there so far, the
   *  stand-in drawn (asleep: its own body let go; rousing: being made again), and what it stands in with */
  private farAfter: number;
  private farFor = 0;
  private farStand: FarStandIn | null = null;
  private asleep = false;
  private rousing = false;
  private sleepBusy = false;
  /** the stand-in's variant (null: the person's own far rest), its scale and how far it is from the person's own at
   *  the 95th percentile and the farthest vertex (m); and how long its last sleep and wake took (ms) */
  farFit: { variant: string | null; scale: number; p95: number; most: number } | null = null;
  readonly farMs = { sleep: 0, rouse: 0 };
  /** in the kit's far batch (farBatch.ts): its place there, the group its own objects wait in meanwhile (out of the
   *  scene: three walks none of them), what it is taken as, and its time when it may be offered again after a refusal */
  private batched: FarEntry | null = null;
  private readonly batchHolder = new THREE.Group();
  private batchAs: FarPerson | null = null;
  private batchAgain = 0;
  /** drawn by the far batch now */
  get inFarBatch(): boolean { return !!this.batched; }
  /** drawn by its far stand-in (the shared far body, farBody.ts), its own body let go or being made again */
  get standingIn(): boolean { return !!this.farStand; }
  get sleeping(): boolean { return this.asleep; }

  /** the person: put it in the scene, move and turn it */
  get object(): THREE.Group { return this.figure.root; }

  /** the person's DNA, as the worker made it canonical (the window's commit: every field there, each in its range) */
  get dna(): HumanDNA { return this.dnaNow; }

  constructor(readonly kit: HumanKit, dna: HumanDNA, o: SpawnOptions) {
    this.body = kit.bodyPool ? new HumanClient(kit.bodyPool.seat()) : new HumanClient();
    this.skin = o.skin ?? 'corrected';
    this.fixed = { body: o.level ?? 'editor', cloth: 'live', poseHz: 0, face: true, skin: this.skin, shadow: true, jewels: true, drawn: true, px: 0, shoe: 0 };
    if (o.ladder !== undefined) this.rung = Math.max(0, Math.min(HIDDEN_LEVEL, Math.round(o.ladder)));
    this.form = this.formAsked = this.step.body;
    this.clothOpt = o.cloth;
    this.clothWorkers = o.clothWorkers;
    this.finishThere = o.finish ?? true;
    this.finishTs = o.finishTs ?? false;
    this.rigTs = o.rigTs ?? false;
    this.faceTs = o.faceTs ?? false;
    this.clothesTs = o.clothesTs ?? false;
    this.gpuOn = o.gpuSkin ?? true;
    this.nearOn = this.gpuOn && (o.gpuSkinNear ?? false);
    this.farAfter = this.gpuOn ? Math.max(0, o.sharedFar ?? 0) : 0;
    this.warmOn = o.warmSwitch ?? true;
    this.switchThere = o.switchThere ?? true;
    this.figure.levelRuns = o.levelRuns ?? false;
    // (a person on the ladder is a crowd's, drawn by the one renderer: its tables' CPU copies go once uploaded)
    this.figure.dropUploaded = o.ladder !== undefined;
    this.dnaNow = dna;
    this.text = JSON.stringify(dna);
    this.seed = seedOf(o.id ?? dna.name ?? '');
    this.ready = this.make();
  }

  /** how long each step of its making took (ms; Adam's spawn profile, 13 Dec 2026) */
  readonly makeMs: Record<string, number> = {};
  private async make(): Promise<void> {
    const { kit, figure } = this;
    let tm = performance.now();
    const lap = (k: string) => { const t = performance.now(); this.makeMs[k] = (this.makeMs[k] ?? 0) + t - tm; tm = t; };
    // (not drawn until its first pose is in, body, clothes and shoes together: made, it stood at rest in its shoes'
    // stance, the shoes off its feet, until the first pose landed, 8 Dec 2026)
    this.object.visible = false;
    // (its own index: the figure draws the body with the array it is given and writes into it, the skin under the base
    // layer and the outfit's hides (applyBaseLayer); shared, the next person copied the last one's hides as its body's
    // triangles, and its base layer was made of collapsed ones, black with no normals, 7 Dec 2026)
    figure.setTopology({ ...kit.topology, index: kit.topology.index.slice() }, kit.packUrl);
    // (every pose of a person follows (setPosed 'follow'): the hair fitted at rest and carried from there, the body's
    // hair never drawn; the placings in the hair's worker; a grow's buffers sent ahead of showing it. Before the hair
    // starts)
    if (this.switchThere) {
      figure.followsOnly = true;
      figure.hair.bodyNever = true;
      figure.hair.placeThere = true;
      figure.hair.stageTake = true;
    }
    if (this.form !== 'editor') figure.setLevel(this.form);
    expect(await this.body.ask({ type: 'load', url: kit.packUrl, light: !!kit.bodyPool }), 'load');
    lap('load');
    // (the DNA made canonical first, as the window's commit makes it: the look is shown from that one)
    this.text = expect(await this.body.ask({ type: 'canonical', dna: this.text }), 'canonical').dna;
    this.dnaNow = JSON.parse(this.text) as HumanDNA;
    const dna = this.dnaNow;
    lap('canonical');
    // the body, as the window's bake puts it on its stage (model.ts bake)
    // (the expressions carried onto it in the same bake: the window's face is never all 0, Neutral at the least)
    const r = await this.body.ask({ type: 'bake', dna: this.text, expr: true });
    if (r.type === 'refused') throw new Error(`the DNA was refused: ${r.report.refused}`);
    const { bake, report } = expect(r, 'bake');
    lap('bake');
    this.statureM = report.statureM || this.statureM;
    figure.setBase(bake.position, bake.normal);
    if (bake.expr) figure.setExprCarry(bake.expr); else figure.clearExprCarry();
    this.faceTick(null);
    figure.setWrinkleAge(dna.body.age, dna.skin.wrinkles);
    showLook(figure, dna, this.form, this.grown);
    lap('look');
    // the rig, the clothes (both on the body baked)
    this.rigInfo = this.body.ask({ type: 'rig', dna: this.text }).then((x) => expect(x, 'rig').rig);
    const rig = Promise.all([this.rigInfo, this.rigTs ? null : kit.rigBatch()]).then(([info, batch]) => {
      this.info = info;
      const limits = limitsAt(dna.body.age, dna.body.sex);
      if (this.dead) return;
      // (in the rig workers when the kit has them, rigPool.ts: not with the TypeScript's rig or face, ?rig=ts, ?face=ts)
      const pooled = batch && !this.faceTs ? kit.rigPool?.add(info.street, limits, kit.topology.expressions) ?? null : null;
      this.rig = pooled ?? (batch ? batch.add(info.street, limits, kit.topology.expressions) : new HumanRig(info.street, kit.clips, limits, kit.topology.expressions));
    });
    await Promise.all([rig, this.dress()]);
    lap('rigAndDress');
    this.stand();
    // (the hair grown and fitted on the body at rest before the first pose, as in the window: a grow landing on a
    // posed body would be fitted to the pose and then carried with the head again)
    await figure.hair.whenGrown();
    lap('hairGrown');
    await figure.hair.whenPlaced();
    lap('hairPlaced');
    this.made = true;
    this.applyStep();
    // (shown with its first pose, as one come back into view is: update)
    this.waking = this.seen && this.step.drawn;
  }

  /** the toes in the shoes' stance (the window's pose.ts: heelToes; the stance itself is put on each pose) */
  private stand(): void {
    if (!this.info) return;
    this.extra = extraQuats(heelToes({}, this.heel), this.info.bones);
  }

  /** the DNA's outfit fitted to this body at its level and drawn (the window's driver's refit and show) */
  private async dress(): Promise<void> {
    const { kit, figure, dna } = this;
    const lib = (id: string) => kit.garment(id);
    const { worn } = wornBy(dna, outfitOf(dna), kit.library, lib);
    figure.setPants(pantsUnder(dna, worn, lib));
    // (a placed shoe drawn on its own, its stance its fit's; the rest fitted in the worker: the window's driver's refit)
    const placed = worn.items.map((i) => lib(i.garment)).find((g) => g?.placed) ?? null;
    const shoes = placed ? this.wearShoes(placed) : Promise.resolve();
    // (the jewellery worn, the DNA's: drawn as the window's driver wears it)
    const jewels = this.wearJewels();
    const { items, looks } = fitItems(worn, lib);
    this.items = items;
    this.looks = looks;
    this.wornNow = worn;
    this.libraryFit = items.every((i) => !!lib(i.id));
    if (!items.length) { await Promise.all([shoes, jewels]); return; }
    const c = kit.clothesPool ? new WardrobeClient(kit.clothesPool.seat()) : new WardrobeClient();
    this.clothes = c;
    let td = performance.now();
    const dl = (k: string) => { const t = performance.now(); this.makeMs[k] = (this.makeMs[k] ?? 0) + t - td; td = t; };
    // (?clothes=ts: the slot's fits made by the TypeScript, not the Rust: the clothes' worker reads it on 'load')
    expectReply(await c.ask({ type: 'load', packUrl: kit.packUrl, garmentsUrl: kit.garmentsUrl, clearance: CLEARANCE.mode, remesh: REMESH.on, legHold: LEG_HOLD.on, untangle: UNTANGLE.on, shell: SHELL.on, ...(this.clothesTs ? { ts: true } : {}) }), 'load');
    dl('dress.load');
    // (the garments' level is the body's, each garment's own level of it; the window's driver levelFor)
    const level = this.garmentLevel(this.form), dnaText = JSON.stringify({ ...dna, wardrobe: undefined });
    // (on the ladder, its other levels made ready and fitted in the worker first, before it is shown, so a switch's fit
    // is the cache's: worker.ts 'warm'. Asked ahead of the fit below, which the worker answers after it, the one posed)
    // (the levels next to it alone: each level's fit held is ~2.5 MB of the clothes' worker a person, and a person is
    // never switched two levels at once; Adam at scale, 13 Dec 2026)
    if (this.rung >= 0 && this.libraryFit) this.warmAround(c, dnaText);
    // (without the editor's measures, the strain, the distance and the reports for its overlays, which the street does
    // not draw: the same shape, fitted sooner; fitter.ts fitOne)
    const f = expectReply(await c.ask({ type: 'fit', dna: dnaText, items, ...(level ? { level } : {}), measure: false }), 'fit');
    dl('dress.fit');
    this.makeMs['dress.fitWorker'] = f.ms;
    const view = new GarmentView(figure);
    this.view = view;
    view.setLook(figure.look);
    showFit(figure, view, f.garments, f.hidden, looks, level);
    this.shownFit = f.garments;
    // (a chain resting on the clothes: wearJewels)
    this.jewels?.setClothes(f.garments, (g) => garmentPush(level, g));
    // (each garment's cloth: its wrinkles drawn, and its live cloth at the editor's and the close levels: the driver's
    // clothAgain and startLive)
    const rows = clothRows(f.garments, { worn, garment: lib, idOf: (g) => g.id });
    view.setWrinkles(rows.map((r) => ({ wrinkles: r.now.wrinkles, stiffness: r.now.stiffness })));
    if (this.liveWanted(level)) {
      await figure.baseLayerReady;
      this.startLive(f.garments);
    }
    // (the hair resting on the clothes as on the skin, as they are drawn at the level (their push), then G5: the hair
    // hidden inside the hat's crown and pressed under its rim)
    figure.hair.setClothes(f.garments, (g) => hairOnClothes(level, garmentPush(level, g)));
    figure.hair.setHat(f.hat ? readHatVolume(f.hat) : null);
    dl('dress.show');
    // (J5: the stance the shoes give the poses; a placed shoe's is its fit's)
    if (!placed && f.garments.some((g) => g.manifest.category === 'footwear')) {
      const s = await c.ask({ type: 'stance' });
      this.heel = s.type === 'stance' ? s.stance : null;
    }
    await Promise.all([shoes, jewels]);
    dl('dress.shoesJewels');
  }

  /** the garment levels of the drawn levels either side of the one it is on, fitted in the clothes' worker ahead of a
   *  switch to them (worker.ts 'warm': the fit posed now held through them); those of the others let go there */
  private warmAround(c: WardrobeClient, dnaText: string): void {
    const n = this.rung, own = this.garmentLevel(LADDER[n].body), near = new Set<number>();
    for (const k of [n - 1, n + 1]) if (LADDER[k]?.drawn) near.add(this.garmentLevel(LADDER[k].body));
    near.delete(own);
    const levels = [...near];
    void c.ask({ type: 'warm', dna: dnaText, items: this.items, levels, measure: false, keep: [own, ...levels] })
      .then((r) => { if (r.type === 'warm' && r.issues.length) console.warn(`${this.dna.name ?? 'a person'}: ${r.issues.join('; ')}`); })
      .catch(() => {});
  }
  /** the garments' level for a body level (each garment's own level of it; the window's driver levelFor): the editor's
   *  when a garment is not the library's */
  private garmentLevel(form: BodyLevel): number {
    const n = Math.max(0, GARMENT_LEVELS.indexOf(form));
    return n && this.libraryFit ? n : 0;
  }
  /** live cloth at this garment level: the caller's ask, else the window's rule (the editor's and the close levels);
   *  on the ladder, its own level's (L0 alone) */
  private liveWanted(level: number): boolean {
    // (live cloth only where it is asked for: Kobina, 20 Dec 2026, "for clothing we'll disable draping"; the clothes are
    // as fitted, with their one-time drape if the outfit has one, OutfitItem.drape)
    return this.clothOpt === 'live' && (this.rung < 0 ? level <= 1 : this.step.cloth === 'live');
  }
  /** the outfit's live cloth started on the garments fitted (the window's driver's startLive) */
  private startLive(garments: FittedGarment[]): void {
    const view = this.view, worn = this.wornNow;
    if (!view || !worn) return;
    const rows = clothRows(garments, { worn, garment: (id) => this.kit.garment(id), idOf: (g) => g.id });
    const body = this.figure.clothBody();
    const live = new LiveCloth((fr, n) => this.liveFrame(fr, n), undefined, this.clothWorkers);
    this.live = live;
    view.setLive(live.setOutfit(garments, clothOfRows(rows, garments), body ? { pos: body.rest.pos, nrm: body.rest.nrm, tri: body.tri, part: body.part } : null));
  }
  /** the live cloth stopped: the garments skinned again, no pose held for it */
  private stopLive(): void {
    if (!this.live) return;
    this.live.dispose();
    this.live = null;
    this.view?.setLive([]);
    this.heldGarments = [];
    if (this.figure.holdingPoses) this.figure.holdPoses(false);
  }

  /** its level on the ladder (ladder.ts: 0 … 5), and whether in its lower part. A change within the level takes at once
   *  (its poses' rate, its skinning, its jewellery, its shoes); one of another body is switched as the Adam window
   *  switches its Levels (model.ts
   *  setLevel, the Wardrobe's driver's refit): the clothes fitted again at the new level in their worker, then the body's
   *  level, the hair at it and the fit shown together with the first pose posed at it, so no frame shows a body of one
   *  level in clothes of another or clothes at rest on a posed body. The last level is not drawn and not posed */
  setLevel(level: number, low = false): void {
    if (this.dead) return;
    const n = Math.max(0, Math.min(HIDDEN_LEVEL, Math.round(level)));
    const lowNow = low && !!LADDER[n].low;
    if (n === this.rung) {
      if (lowNow !== this.low) { this.low = lowNow; this.applyStep(); }
      return;
    }
    const was = this.rung < 0 ? null : LADDER[this.rung];
    this.rung = n;
    this.low = lowNow;
    const r = LADDER[n];
    if (!r.drawn) { this.object.visible = false; this.applyStep(); return; }
    // (back from the last level: shown once a pose asked since has landed, as one back in view)
    if (was && !was.drawn) this.waking = true;
    if (r.body !== this.formAsked) {
      this.formAsked = r.body;
      // (asleep: made again first, then fitted at the level asked last, rouse)
      if (this.asleep || this.rousing) void this.rouse();
      else void this.refitAt(r.body);
    }
    this.applyStep();
  }

  /** the outfit fitted again at body level `to` in the clothes' worker, kept for the next pose (pendingForm) */
  private async refitAt(to: BodyLevel): Promise<void> {
    const ticket = ++this.reformTicket;
    const at: SwitchAt = { from: this.form, asked: performance.now(), waited: 0, fitted: 0, fitWorker: 0, formed: 0, warmed: 0, posed: 0, away: 0 };
    this.reforming = true;
    this.pendingForm = null;
    // (a switch's first pose under way first: this one's layer is made against the body that shows. Not any pose: the
    // level shown goes on being posed on the fit before, which the clothes' worker keeps posed, `stage`)
    const staged = SWITCH_POSE.on;
    while (staged ? this.swapping : this.posing) await new Promise<void>((done) => this.posedWaiters.push(done));
    if (ticket !== this.reformTicket || this.dead) return;
    at.waited = performance.now();
    const warm = this.warmLevel(to, at);
    let fit: Reform['fit'] = null;
    const c = this.clothes;
    if (c && this.items.length) {
      const level = this.garmentLevel(to);
      try {
        const dnaText = JSON.stringify({ ...this.dna, wardrobe: undefined });
        const r = await c.ask({ type: 'fit', dna: dnaText, items: this.items, ...(level ? { level } : {}), measure: false, ...(staged ? { stage: ticket } : {}) });
        if (ticket !== this.reformTicket || this.dead) return;
        fit = { f: expectReply(r, 'fit'), level };
        at.fitWorker = fit.f.ms;
        // (the levels round the new one made ready after it, the ones further let go)
        if (this.rung >= 0 && this.libraryFit && this.garmentLevel(LADDER[this.rung].body) === level) this.warmAround(c, dnaText);
      } catch (e) {
        console.warn(`${this.dna.name ?? 'a person'}: the outfit at ${to}: ${e instanceof Error ? e.message : String(e)}`);
        if (ticket !== this.reformTicket) return;
        this.formAsked = this.form;
        this.reforming = false;
        return;
      }
    }
    at.fitted = performance.now();
    const form = this.switchThere && this.finishThere ? await this.formAt(to, fit) : null;
    if (ticket !== this.reformTicket || this.dead) return;
    at.formed = performance.now();
    // (its programs ready before it is shown: none made on the frame it shows, warmLevel)
    await warm;
    if (ticket !== this.reformTicket || this.dead) return;
    at.warmed = performance.now();
    this.pendingForm = { to, fit, form, ticket, staged, at };
    this.reforming = false;
  }

  /** the programs a switch to `to` draws with, asked of the GPU ahead (warmPrograms.ts): every mesh of the person as
   *  that level draws it posed on the CPU (the switch's pose is the workers'), and where the level skins on the GPU
   *  the meshes that skinning draws; and their shadows where it casts. A material done before is not asked again, a
   *  program made for anyone is found ready: a person's first switch to a level asks, the rest nothing */
  private warmLevel(to: BodyLevel, at?: SwitchAt): Promise<void> {
    const d = this.kit.drawer;
    const rungs = LADDER.filter((r) => r.body === to && r.drawn);
    if (!d || !rungs.length || !this.warmOn) return Promise.resolve();
    const shadow = rungs.some((r) => r.shadow);
    const street = this.gpuOn && rungs.some((r) => r.skin === 'street' || r.low?.skin === 'street');
    const slots = this.nearOn ? this.kit.fullSlots : null, near = !!slots && rungs.some((r) => r.skin === 'full' || r.low?.skin === 'full');
    const fg = this.figure, wire = fg.wireMesh, body = fg.bodyMesh, stand = this.farStand?.object ?? null;
    const gpuSkinned = new Set<THREE.Object3D>([...fg.skinnable(), ...(this.view?.meshes() ?? [])]);
    const all: WarmMesh[] = [], gpu: WarmMesh[] = [];
    const visit = (o: THREE.Object3D): void => {
      if (o === stand || o === wire) return;
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        const w: WarmMesh = { geometry: m.geometry, material: m === body ? fg.bodyMaterialsAt(to) : m.material, customDepth: m.customDepthMaterial, ownSkin: m instanceof THREE.SkinnedMesh };
        all.push(w);
        if (gpuSkinned.has(m)) gpu.push(w);
      }
      for (const c of o.children) visit(c);
    };
    visit(this.object);
    const variants: WarmVariant[] = [{ meshes: all, palette: null, depth: shadow }];
    if (street && gpu.length) variants.push({ meshes: gpu, palette: this.palette ?? (this.kit.warmPalette ??= new StreetPalette()), depth: shadow });
    if (near && gpu.length) variants.push({ meshes: gpu, palette: this.full ?? (this.kit.warmFull ??= new FullPalette(slots!)), depth: shadow, skin8: slots!.n });
    return this.kit.warmer.warm(d, variants, (ms, w) => { this.ms.warm = ms; if (at) at.warmInfo = w; });
  }

  /** the outfit's cover and hide as the switch's fit leaves them (null: no fit, the outfit as it is) */
  private fitCover(fit: Reform['fit']) {
    return fit ? { cover: fit.f.garments, trim: trimsPants(fit.f.garments), hide: fit.f.hidden, hideLevel: GARMENT_LEVELS[fit.level] } : undefined;
  }
  /** the switch's base layer made in the body worker (layerForm.ts: the pants' cover, the layer, the hem, the level's
   *  skin and the hides), so the page only takes it in; null if it cannot be (the page makes it at the switch) */
  private async formAt(to: BodyLevel, fit: Reform['fit']): Promise<Reform['form']> {
    const fg = this.figure, body = fg.formBody();
    if (!body) return null;
    const key = fg.formBodyKey, again = key !== this.formBodySent, stamp = fg.formStamp(), seq = ++this.formSeq;
    try {
      const r = await this.body.ask({ type: 'form', seq, body: again ? body : null, ask: fg.formAsk(to, this.fitCover(fit)) });
      if (again) this.formBodySent = key;
      return { seq, f: expect(r, 'form').form, stamp, key: null };
    } catch (e) {
      console.warn(`${this.dna.name ?? 'a person'}: the layer at ${to}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  /** a switch shown (the first pose at its fit landed): the body's level, the hair at it, the fit, the live cloth */
  private applyForm(p: Reform): void {
    const { figure } = this, t0 = performance.now();
    this.form = p.to;
    // (woken: its own body drawn from this switch on, the stand-in gone)
    if (this.farStand && !this.asleep && !this.rousing) this.dropStand();
    // (the base layer made in the body worker taken in, else made here; the live cloth stopped first, as a switch with
    // clothes always does: poses held for it would have the page shape the new layer)
    const pf = p.form;
    if (pf && p.fit && this.view) this.stopLive();
    const taken = !!pf && pf.key !== null && figure.takeForm(pf.f, pf.key, pf.stamp, this.fitCover(p.fit));
    if (!taken) figure.setLevel(p.to);
    // (the hair grown again at the level, as the window does; but not for a level whose head's hair is not drawn (the
    // scalp map's levels: the hair grown for the level before is hidden there, and its scalp paint as good), so a person
    // going out to them and back to the near level grows nothing: a grow is fitted to the head on the page)
    if (headDrawnAt(p.to)) showHair(figure, this.dna, p.to, this.grown);
    if (p.fit && this.view) {
      const { f, level } = p.fit;
      this.stopLive();
      showFit(figure, this.view, f.garments, f.hidden, this.looks, level, taken);
      this.shownFit = f.garments;
      // (a chain rested again on the level's clothes where the jewellery is drawn)
      if (this.step.jewels) this.jewels?.setClothes(f.garments, (g) => garmentPush(level, g));
      const worn = this.wornNow;
      if (worn) {
        const rows = clothRows(f.garments, { worn, garment: (id) => this.kit.garment(id), idOf: (g) => g.id });
        this.view.setWrinkles(rows.map((r) => ({ wrinkles: r.now.wrinkles, stiffness: r.now.stiffness })));
      }
      if (this.liveWanted(level)) this.startLive(f.garments);
      // (the hair placed on the clothes and under the hat only where it is drawn: each placing is a warp of the cards
      // fitted to the head on the page; back at a level that draws it, the clothes fitted there place it)
      if (headDrawnAt(p.to)) {
        figure.hair.setClothes(f.garments, (g) => hairOnClothes(level, garmentPush(level, g)));
        figure.hair.setHat(f.hat ? readHatVolume(f.hat) : null);
      }
    }
    this.applyStep(true);
    // (its times kept: what a switch waits on)
    const a = p.at, t1 = performance.now(), log = this.switchLog;
    log.push({ from: a.from, to: p.to, wait: a.waited - a.asked, fit: a.fitted - a.waited, fitWorker: a.fitWorker, form: a.formed - a.fitted, warm: a.warmed - a.formed,
      next: a.posed - a.warmed, pose: t0 - a.posed, apply: t1 - t0, total: t1 - a.asked, warmInfo: a.warmInfo, away: a.away, nextSeen: Math.max(0, a.posed - a.warmed - a.away) });
    if (log.length > SWITCH_LOG) log.shift();
  }

  /** whether the person casts now: as the level of the body shown does (a switch of the body's level on its way: the
   *  level shown's, until the switch is shown and its programs made ahead with it, warmLevel; cast at once, a far
   *  body going nearer made its shadow's programs on the next frame, 21 ms waiting on them) */
  private get shadowNow(): boolean {
    const r = this.step;
    if (!this.warmOn || this.form === this.formAsked) return r.shadow;
    return LADDER.find((x) => x.body === this.form && x.drawn)?.shadow ?? r.shadow;
  }
  /** what the level does at once: its jewellery, its shadow (every mesh of it: the garments and the hair are made
   *  again with their own, so this is put again as they come) */
  private applyStep(force = false): void {
    const r = this.step, shadow = this.shadowNow;
    if (this.jewels) {
      // (shown again: told the clothes shown, as applyForm tells them only where the jewellery is drawn: a level's fit
      // taken while it was hidden had left a chain at the last level's rest, standing off a coarser collar or sunk in
      // a finer one. The same clothes as its rest's: nothing found again)
      if (r.jewels && !this.jewels.group.visible && this.shownFit) { const level = this.garmentLevel(this.form); this.jewels.setClothes(this.shownFit, (g) => garmentPush(level, g)); }
      this.jewels.group.visible = r.jewels;
      // (the jewellery's maps by the rung: their small copies from L1 on)
      this.jewels.setLevel(this.rung);
    }
    // (the shoes' level by the rung's: ladder.ts Rung.shoe)
    this.shoes?.setLevel(r.shoe);
    // (its small parts' shadows: the base layer's and the jewellery's, none from SMALL_SHADOWS.below on)
    const small = shadow && (this.rung < 0 || this.rung < SMALL_SHADOWS.below);
    if (force || shadow !== this.castsNow || small !== this.castsSmallNow) {
      this.castsNow = shadow;
      this.castsSmallNow = small;
      this.object.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = shadow; });
      // (a far stand-in casts none: it draws only at the far level, which casts none, and a level asked of it is shown
      // on its own body. Cast in the frames before that switch, it built shadow programs of its own on first use: up
      // to 30 ms a frame waiting on them)
      this.farStand?.object.traverse((o) => { o.castShadow = false; });
      this.figure.baseMesh.castShadow = small;
      this.jewels?.castShadows(small);
      // (the body's face parts cast none: its own triangles only; a mesh with a shadow hook of its own keeps its draws)
      const body = (this.figure as unknown as { body: THREE.Mesh }).body;
      this.twins?.apply((m) => m === body ? 'first' : m.onBeforeShadow === THREE.Object3D.prototype.onBeforeShadow ? 'all' : null);
    }
  }

  /** the DNA's jewellery (wardrobe/jewellery/placed.ts: each piece rigid at its place, carried by its bone, a chain at
   *  its rest round the neck) */
  private async wearJewels(): Promise<void> {
    if (!jewelleryOf(this.dna.wardrobe).length) return;
    await this.figure.baseLayerReady;
    const rigInfo = this.rigInfo!;
    const jewels = new PlacedJewellery({ baked: () => this.dna, rig: () => rigInfo }, this.kit.packUrl);
    this.jewels = jewels;
    jewels.setLevel(this.rung);
    jewels.castShadows(this.castsSmallNow);
    jewels.attach(this.figure);
    // (a chain rests on the clothes (14 Dec 2026: over a zip-up's collar it had rested on the skin under it): those
    // shown, else, with garments being fitted, it waits for them (dress tells it them as they are shown)
    if (this.shownFit) { const level = this.garmentLevel(this.form); jewels.setClothes(this.shownFit, (g) => garmentPush(level, g)); }
    else if (this.items.length) jewels.clothesComing();
    await jewels.wear();
    if (jewels.error) console.warn(`${this.dna.name ?? 'a person'}'s jewellery: ${jewels.error}`);
  }

  /** a placed shoe worn (wardrobe/shoes/placed.ts: its model on the feet by its fit at the body's age); its stance the
   *  poses' */
  private async wearShoes(g: LibraryGarment): Promise<void> {
    // (the feet are found by the body's regions: the base layer's data, read with the topology)
    await this.figure.baseLayerReady;
    const self = this, rigInfo = this.rigInfo!;
    const shoes = new PlacedShoes({
      baked: () => self.dna,
      rig: () => rigInfo,
      get heel() { return self.heel; },
      set heel(h) { self.heel = h; },
      onHeel: () => self.stand(),
    }, { street: true });
    this.shoes = shoes;
    shoes.setLevel(this.step.shoe);
    shoes.attach(this.figure);
    await shoes.wear(g);
    if (shoes.error) console.warn(`${this.dna.name ?? 'a person'}'s shoes (${g.id}): ${shoes.error}`);
  }

  /** a thing held in a hand (held.ts): carried by the hand's bone in each pose drawn, the hand closed round it over
   *  the clips; `release()` lets it go */
  hold(object: THREE.Object3D, hand: Hand = 'handR', o: HoldOptions = {}): Held { return new Held(this, object, hand, o); }

  /** a clip from Clay's people pack (its name, people.json), retargeted to this body, on the rig's base layer */
  play(clip: string, o: PlayOpts = {}): void { this.rig?.anim.play(clip, o); }
  /** the clips' names */
  get clips(): string[] { return this.kit.clips.clips.map((c) => c.name); }

  /** a frame (`dt` s): the rig stepped, the body and its clothes posed in their workers (the latest wins: a pose still
   *  on its way when the next is asked for is dropped), the hair's wind and the wet's and the dirt's sims. The poses land
   *  a frame or so later */
  /** the face asked of it (the window's Expr panel): a preset and its intensity, a viseme, ARKit weights, idle life.
   *  The rig's own face (rig.face: its expression, the visemes played, the look's eyes) is mixed over it */
  setFace(f: Partial<Face>): void {
    if (f.clip !== undefined && f.clip !== this.faceAsk.clip) this.faceClipT0 = this.t;
    Object.assign(this.faceAsk, f);
    this.faceDirty = true;
  }
  get face(): Readonly<Face> { return this.faceAsk; }

  /** its face ticked now, by its height on the screen (faceTicked; the line's room either side) */
  private faceOn = true;
  /** whether its face's weights are made at this step (Adam at scale, 14 Dec 2026): on the ladder, while its face's
   *  largest move (a moving mouth's, or idle life's alone) is half a pixel or more at its height on the screen
   *  (ladder.ts faceShows); below, held as last made: no weights made, no eyes turned, no wrinkles or expression
   *  texture written (three.js still sends a material's array uniforms with each draw, changed or not). By its level's
   *  `face` when not on the ladder or with ?facepx=0 (FACE.px 0). Drawn by the far stand-in (no face at all there): not
   *  ticked */
  private faceTicked(r: Rung): boolean {
    if (this.rung < 0 || !(FACE.px > 0) || !(this.screenPx >= 0)) return r.face;
    if (this.farStand) return false;
    const f = this.faceAsk;
    let mouth = f.clip !== 'none' || f.preset !== null || f.viseme !== null;
    if (!mouth) for (const _ in f.arkit) { mouth = true; break; }
    return (this.faceOn = faceShows(this.screenPx, this.form, mouth, this.faceOn));
  }

  /** the face's weights, as the window's ExprDriver makes them each frame: the asked, the idle life, the rig's face over
   *  them, the age's caps and the always-on seal (expressions.ts shapeWeights). Made again only when something moves.
   *  `rigFace` the rig's face (its last step's), or the Rust rig itself: then made by its kernel (wasm/accra-rig face.rs,
   *  the same weights to the bit; 13 Dec 2026), the ask sent when it changed, the weights read from its memory, nothing
   *  made on the page; ?face=ts (faceTs) here, from the rig's face as an object */
  private faceTick(rigFace: Weights | WasmHumanRig | null): void {
    if (rigFace instanceof WasmHumanRig) {
      const rig = rigFace;
      if (!this.faceTs && rig.batch.faceNames) {
        if ((this.faceDirty || this.faceSent !== rig) && rig.faceAsk(this.faceAsk, this.seed, this.faceClipT0)) { this.faceDirty = false; this.faceSent = rig; }
        if (rig.faceStep(this.t, this.dnaNow.body.age)) this.figure.setExpression(rig.faceWeights);
        return;
      }
      rigFace = rig.result.face;
    }
    const info = this.kit.topology.expressions, f = this.faceAsk;
    let moving = f.idle || f.clip !== 'none';
    if (rigFace) for (const _ in rigFace) { moving = true; break; }
    if (!moving && !this.faceDirty && this.faceW) return;
    this.faceDirty = false;
    let w = askedWeights(info, f);
    const t = this.t - this.faceClipT0;
    if (f.clip === 'cycle') w = mix(w, cycleWeights(info, t, f.intensity).w);
    else if (f.clip === 'talk') w = mix(w, talkWeights(info, t, this.seed, f.strength));
    if (f.idle) w = mix(w, idleWeights(info, this.t, this.seed, this.dnaNow.body.age));
    if (rigFace) w = mix(w, rigFace);
    const out = (this.faceW ??= new Float32Array(info.shapes.length));
    shapeWeights(info, w, this.dnaNow.body.age, out);
    this.figure.setExpression(out);
  }

  /** whether the person is in `view` (crowdView: the camera's, this frame), or its shadow is; null: always. Called
   *  before update. Out of view (Kobina, 7 Dec 2026: "culling everything ... not running anything we don't need when
   *  we don't need them"): it is not posed, its clothes are not posed, nothing of it is drawn or casts a shadow; its rig
   *  steps on, for where a walker goes is its clip's. Back in view, it shows once a fresh pose is in. A person in live
   *  cloth is posed and its cloth stepped out of view too, only not drawn: its cloth carried from a pose long gone to
   *  the one now would tangle (the nearest few people only). The person's object's `visible` is this */
  see(view: CrowdView | null): boolean {
    let seen = true;
    if (view) {
      const o = this.object;
      o.updateWorldMatrix(true, false);
      const c = this.middle.center.set(0, 0.95, 0).applyMatrix4(o.matrixWorld);
      seen = view.frustum.intersectsSphere(this.middle);
      this.shadowSeen = false;
      const l = view.light;
      if (!seen && l && l.y < -0.05) {
        // (its shadow: from the middle along the light to the ground under the head, a sphere round that way)
        const len = Math.min(SHADOW_REACH, (c.y + 1) / -l.y);
        this.shade.center.copy(c).addScaledVector(l, len / 2);
        this.shade.radius = REACH + len / 2;
        seen = this.shadowSeen = view.frustum.intersectsSphere(this.shade);
      }
    } else this.shadowSeen = false;
    if (seen !== this.seen) {
      this.seen = seen;
      this.waking = seen;
      if (!seen) this.object.visible = false;
    }
    return seen;
  }
  /** in view (see), or no culling asked */
  get inView(): boolean { return this.seen; }
  /** in view by its shadow alone (see): its body off the screen, its shadow on it (the ladder ranks it after the rest) */
  get byShadow(): boolean { return this.shadowSeen; }
  private shadowSeen = false;
  /** made, or back in view, and not drawn until a pose lands: a page that holds time still poses it once (update(0)) */
  get waitingToShow(): boolean { return this.made && !this.dead && this.waking; }

  update(dt: number): void {
    if (this.dead) return;
    this.twins?.frame();
    // (the kit's programs made ahead, a share a frame, before anything of the frame is sent: warmPrograms.ts)
    this.kit.warmer.tick();
    this.figure.update(dt);
    const rig = this.rig, info = this.info;
    if (!this.made || !rig || !info || !this.extra) return;
    if (this.farAfter > 0) this.farTick(dt);
    const t0 = performance.now();
    // (out of view or at the last level, the rig a frame in UNSEEN_RIG_EVERY, by the time owed; back in view, the time
    // owed with this frame's. At a level that poses a few times a second, the rig steps with its poses and the root's
    // travel is carried on between them at its last rate, so a walker goes on smoothly; one waiting to be shown is
    // posed at once, not at its level's next pose)
    const r = this.step, away = (!this.seen || !r.drawn) && !this.live;
    this.rigOwed += dt;
    if (away && this.pendingForm) this.pendingForm.at.away += dt * 1000;
    // (a rig in Adam's rig workers, rigPool.ts: its step asked last frame taken now, and what it leads to done, as the
    // page's rig's is at once below; a step not yet answered: the root carried on meanwhile, nothing asked)
    const pooled = rig instanceof PooledHumanRig ? rig : null;
    let took = false;
    if (pooled?.pending) {
      if (!pooled.answered) {
        if (!away) this.carryRoot(dt);
        this.ms.rig = performance.now() - t0;
        return;
      }
      this.takePooled(pooled, dt);
      took = true;
    }
    if (away) {
      if (++this.rigSkip < UNSEEN_RIG_EVERY) { this.ms.rig = took ? performance.now() - t0 : 0; return; }
    } else if (r.poseHz > 0 && (this.posing || (this.reforming && (this.waking || !SWITCH_POSE.on)) || (this.rigOwed < 1 / r.poseHz && !this.waking && !(this.pendingForm && SWITCH_POSE.soon)))) {
      if (!took) this.carryRoot(dt);
      this.ms.rig = took ? performance.now() - t0 : 0;
      return;
    }
    this.rigSkip = 0;
    const step = this.rigOwed;
    this.rigOwed = 0;
    if (pooled) {
      this.askPooled(pooled, step, away, r, info);
      if (!took && !away) this.carryRoot(dt);
      this.ms.rig = performance.now() - t0;
      return;
    }
    // (its street matrices made below, with the heel; out of view, its root alone read)
    const rs = rig instanceof WasmHumanRig ? rig : null;
    if (rs && this.heel !== this.rigHeel) { rs.setStreetHeel(this.heel); this.rigHeel = this.heel; }
    const out = rs ? rs.update(step, away ? STEP_AWAY_RS : STEP_SEEN_RS) : (rig as HumanRig).update(step, away ? STEP_AWAY : STEP_SEEN), root = this.root;
    // (the travel's rate over this step; a clip's loop, a jump back, keeps the last)
    if (step > 0 && out.root[2] >= this.rootAt[2]) for (let i = 0; i < 3; i++) this.rootRate[i] = (out.root[i] - this.rootAt[i]) / step;
    for (let i = 0; i < 3; i++) root[i] = this.rootAt[i] = out.root[i];
    this.t += step;
    // (out of view, nothing more: no face, no pose; but the live cloth's people, see)
    if (away) { this.ms.rig = performance.now() - t0; return; }
    // (the Rust rig's face read in its kernel: no object made of it here)
    if (this.faceTicked(r)) this.faceTick(rs ?? out.face);
    this.ms.rig = performance.now() - t0;
    this.afterStep(dt, r, rs, out, info);
  }

  /** the root carried on at its last rate for `dt` s (a frame with no step, or a pooled step not yet answered) */
  private carryRoot(dt: number): void {
    const root = this.root, k = this.rootRate;
    root[0] += k[0] * dt; root[1] += k[1] * dt; root[2] += k[2] * dt;
  }
  /** what a pooled step was asked as (askPooled): out of view, its rung, its time */
  private pooledAway = false;
  private pooledRung: Rung | null = null;
  private pooledDt = 0;
  /** a step asked of a rig worker (rigPool.ts) as update steps the page's rig: the shoes' stance first when it changed,
   *  the step, the face asked when it changed, its answer (the face's weights made in the worker at the person's time,
   *  the head's map from the rest) */
  private askPooled(rig: PooledHumanRig, step: number, away: boolean, r: Rung, info: RigInfo): void {
    if (this.heel !== this.rigHeel) { rig.setStreetHeel(this.heel); this.rigHeel = this.heel; }
    rig.step(step, away ? STEP_AWAY_RS : STEP_SEEN_RS, away ? null : info.fromRest);
    this.t += step;
    const face = !away && this.faceTicked(r);
    if (face && (this.faceDirty || this.faceSent !== rig) && rig.faceAsk(this.faceAsk, this.seed, this.faceClipT0)) { this.faceDirty = false; this.faceSent = rig; }
    rig.done(face, this.t, this.dnaNow.body.age);
    this.pooledAway = away;
    this.pooledRung = r;
    this.pooledDt = step;
  }
  /** a pooled step's answer taken (the frame after it was asked): the root (carried on for the time since), its face's
   *  weights to the figure, then what the step leads to (afterStep), as update does with the page's rig's at once */
  private takePooled(rig: PooledHumanRig, dt: number): void {
    const made = rig.take(), root = this.root, at = rig.result.root, step = this.pooledDt, k = this.rootRate;
    if (step > 0 && at[2] >= this.rootAt[2]) for (let i = 0; i < 3; i++) k[i] = (at[i] - this.rootAt[i]) / step;
    for (let i = 0; i < 3; i++) this.rootAt[i] = at[i];
    // (out of view, nothing more, as the page's step does: no face, no pose)
    if (this.pooledAway) { for (let i = 0; i < 3; i++) root[i] = at[i]; return; }
    for (let i = 0; i < 3; i++) root[i] = at[i] + k[i] * this.rigOwed;
    if (made) this.figure.setExpression(rig.faceWeights);
    if (this.info) this.afterStep(dt, this.pooledRung!, rig, null, this.info);
  }

  /** what a step leads to (the page's rig's at once, a pooled rig's the frame after: takePooled): the pose drawn, on
   *  the GPU or asked of the workers. `out` the TypeScript rig's step (its pose), null for the Rust rigs */
  private afterStep(dt: number, r: Rung, rs: WasmHumanRig | PooledHumanRig | null, out: { readonly pose: Parameters<typeof withHeel>[0] } | null, info: RigInfo): void {
    // (one coming back into view with a switch on its way: not drawn till the switch is shown, so not posed before)
    if (this.posing || (this.reforming && (this.waking || !SWITCH_POSE.on))) return;
    this.posing = true;
    const waking = this.waking;
    // (a switch of the body's level, fitted: shown with this pose)
    const swap = this.pendingForm;
    this.pendingForm = null;
    if (swap) { this.swapping = true; swap.at.posed = performance.now(); }
    // (a switch on its way, not yet shown: the level shown posed as it was, on its own skinning (the GPU's where it
    // was); the switch's first pose with the new level's)
    const skin = swap || this.form === this.formAsked || !this.skinShown ? r.skin : this.skinShown;
    this.skinShown = skin;
    // (drawn by its far stand-in, no switch on its way: the palette its stand-in and its clothes are skinned by, the
    // shoes by the street's feet; nothing asked of a worker, its own body let go)
    if (this.farStand && !swap) {
      // (the rig's own buffer, not a copy: the palette and the shoes read it now and keep nothing of it)
      const street = rs ? rs.result.heeled : streetMatrices(info.street, withHeel(out!.pose, this.heel));
      if (rs instanceof PooledHumanRig) this.palette!.setLaid(rs.laid, street); else this.palette!.set(street);
      this.shoes?.placeStreet(street);
      this.farBatchPose();
      this.gpuShown++;
      this.posing = false;
      this.ms.body = this.ms.clothes = 0;
      if (waking && this.seen && r.drawn) { this.waking = false; this.object.visible = true; }
      return;
    }
    if (!this.shadowNow) this.applyStep(true);
    // (the pose finished in the body's worker: the shoes' press, the layer's shape, the bounds (finish.ts); its setups
    // sent again when they change, ahead of the pose, as the worker answers in order. A switch whose layer was made
    // there: this pose shaped with that layer, under a key of its own)
    const form = swap?.form ?? null;
    if (form) form.key ??= this.figure.layerKey();
    const sv = this.shoes?.pressVersion ?? 0, lv = form ? form.key! : this.figure.layerVersion;
    if (this.finishThere && (sv !== this.sentShoes || lv !== this.sentLayer)) {
      this.sentShoes = sv;
      this.sentLayer = lv;
      const shoes = this.shoes?.press() ?? null;
      const ts = this.finishTs || undefined;
      void this.body.ask(form ? { type: 'finish', shoes, shoesKey: sv, layer: null, layerKey: lv, form: form.seq, ts } : { type: 'finish', shoes, shoesKey: sv, layer: this.figure.layerSetup(), layerKey: lv, ts });
    }
    // (the window's Anim frame, pose.ts apply: the controller's pose in the shoes' stance, its street matrices, the head)
    // (Rust: made in the step, read out of its buffer: a copy, as it is sent to the workers and the buffer is the next
    // step's; the head's map from the rest made there too, rig/posed.ts headMatrix of the same matrices, bit for bit:
    // ?face=ts here)
    const street = rs ? rs.result.heeled.slice() : streetMatrices(info.street, withHeel(out!.pose, this.heel)), extra = this.extra!;
    const head = rs && !this.faceTs ? new THREE.Matrix4().fromArray(rs.result.head(info.fromRest)) : headMatrix(street, info.fromRest);
    // (at a street level, no switch on its way: skinned on the GPU, the workers asked for nothing)
    if (!swap && !waking && this.gpuPose(skin, street, head, rs instanceof PooledHumanRig ? rs.laid : null)) {
      this.posing = false;
      this.ms.body = this.ms.clothes = 0;
      return;
    }
    // (at a level whose skin is the full rig's, no switch on its way: skinned on the GPU by the full rig's matrices,
    // the body's worker asked for those alone, the clothes' for nothing)
    if (!swap && !waking && this.gpuNear(skin)) {
      void this.body.latest('pose', { type: 'bones', dna: this.text, street, extra }).then((x) => {
        if (!x || this.dead) return;
        const r = expect(x, 'bones');
        if (this.nearPosed(street, head, r.bones, rows34(r.hairHead))) { this.ms.body = r.ms; this.ms.clothes = 0; }
      }).catch((e: unknown) => console.warn(`${this.dna.name ?? 'a person'}: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => {
          this.posing = false;
          const w = this.posedWaiters;
          if (w.length) { this.posedWaiters = []; for (const done of w) done(); }
        });
      return;
    }
    // (the body and its clothes in the same pose, asked of their workers together and drawn together: the window's
    // pose.ts apply, then its driver's onPosed. 8 Dec 2026: the clothes were asked once the body's pose was in and the
    // body drawn meanwhile, so every pose showed the body a frame or more ahead of its clothes, the skin through them
    // where it moves fastest, the arms; most at the finest level, whose clothes take longest)
    // (with the squeeze for the clothes' wrinkles worked out there, not on the page: view.ts wrinkleMask)
    const clothesAsk = this.clothes && this.view ? this.clothes.latest('pose', { type: 'pose', street, skin: SKINS.indexOf(skin), extra, wrinkles: this.view.wrinkleMask() ?? undefined, ts: this.clothesTs || undefined, ...(swap?.fit && swap.staged ? { take: swap.ticket } : {}) }) : null;
    void this.body.latest('pose', { type: 'pose', dna: this.text, street, skin, extra }).then((x) => {
      if (!x || this.dead) { if (swap && !this.dead && !this.pendingForm && !this.reforming) this.pendingForm = swap; return false; }
      const { posed } = expect(x, 'pose');
      this.ms.body = posed.ms;
      // (a switch without clothes: shown with the body's pose; with them, with the clothes' (poseClothes). One whose layer
      // was made in the body worker shows the body in this pose with the switch too: the pose brings that layer's shape,
      // and it waits its frame's turn, formSlot)
      const pose: StagePose = { position: posed.position, normal: posed.normal, head, hairHead: rows34(posed.hairHead), hair: 'follow', street, bones: posed.bones, finished: posed.finished };
      const show = (): Promise<boolean> | boolean => {
        if (this.dead) return false;
        if (swap && !swap.fit) this.applyForm(swap);
        if (swap?.fit && swap.form) return this.poseClothes(street, extra, skin, swap, pose, clothesAsk).then(() => true);
        // (a pose, no switch: the body drawn with its clothes)
        if (!swap) return this.poseClothes(street, extra, skin, null, pose, clothesAsk).then(() => true);
        this.figure.setPosed(pose);
        return this.poseClothes(street, extra, skin, swap.fit ? swap : null, null, clothesAsk).then(() => true);
      };
      return swap && !swap.fit && this.switchThere ? formSlot().then(show) : show();
    }).then((posed) => {
      // (back in view and this pose asked since, the body and the clothes in it: shown)
      // (and a switch of its body's level asked meanwhile shown first: one come back into view far finer than it went is
      // not shown at its old level close up)
      if (posed && waking && this.waking && this.seen && this.step.drawn && this.form === this.formAsked && !this.reforming && !this.pendingForm) { this.waking = false; this.object.visible = true; }
    }).catch((e: unknown) => {
      console.warn(`${this.dna.name ?? 'a person'}: ${e instanceof Error ? e.message : String(e)}`);
      // (a switch whose first pose failed (its fit set aside no longer there): fitted again, not left at the level before
      // with another asked, which the ladder asks only once)
      if (swap && !this.dead && this.form !== this.formAsked && !this.reforming && !this.pendingForm) void this.refitAt(this.formAsked);
    }).finally(() => {
        this.posing = false;
        this.swapping = false;
        const w = this.posedWaiters;
        if (w.length) { this.posedWaiters = []; for (const done of w) done(); }
      });
    // (the live cloth stepped in the air on the person, the one wind's (figure.ts air); a pose held longer than its
    // cloth should take drawn anyway)
    if (this.live) {
      this.live.tick(dt, this.figure.air, wind.gust);
      if (this.figure.holdingPoses) this.placeHeld(this.figure.release(-1, HELD_MS));
    }
  }

  /** a pose skinned on the GPU (gpuSkin.ts), when it can be: a level whose skin is the street's, no live cloth, no
   *  poses held, the shown fit's garments' skinned rest in (asked for here when not). The body, its layer and its
   *  clothes then keep their street rest and the palette carries them; the shoes are placed by the street's feet. False:
   *  the pose goes to the workers, and the next pose they draw takes everything off the GPU again */
  private gpuPose(skin: Skin, street: Float32Array, head: THREE.Matrix4, laid: Float32Array | null = null): boolean {
    if (!this.gpuOn || skin !== 'street' || this.live || this.figure.holdingPoses) return false;
    const pal = (this.palette ??= new StreetPalette());
    // (`laid`: the palette's rows as a rig worker laid them out, rigPool.ts; the same floats as set makes of `street`)
    if (this.figure.gpuPalette !== pal) {
      if (laid) pal.setLaid(laid, street); else pal.set(street);
      if (!this.toPalette(pal)) return false;
    } else if (laid) pal.setLaid(laid, street); else pal.set(street);
    this.figure.gpuPosed(street, head);
    this.shoes?.placeStreet(street);
    this.gpuShown++;
    return true;
  }
  /** at a level whose skin is the full rig's, skinned on the GPU by its matrices (gpuSkin.ts FullPalette) when it can
   *  be: as gpuPose, the slots the GPU can take, the garments' skinned rest on the full rig's eight bones in (asked for
   *  here when not) and skinnable there. The pose's matrices are then asked of the body's worker (nearPosed) */
  private gpuNear(skin: Skin): boolean {
    if (!this.nearOn || skin !== 'full' || this.live || this.figure.holdingPoses) return false;
    const slots = this.kit.fullSlots, fit = this.shownFit;
    if (!slots || (fit && this.nearRefused === fit)) return false;
    // (what the switch onto the palette needs, asked for now: the pose's matrices then put it on, nearPosed)
    if (this.figure.gpuPalette !== this.full) return this.readyFor(true) && this.warmGpu(this.full ??= new FullPalette(slots));
    return true;
  }
  /** a pose's full-rig matrices (the body's worker's) drawn: the body and its clothes put on the full palette first
   *  when they are not on it (false when they cannot be: the workers pose the next), the shoes pressed again into the
   *  rest when their press changed, placed on the pose's feet */
  private nearPosed(street: Float32Array, head: THREE.Matrix4, bones: Float32Array, hairHead?: THREE.Matrix4): boolean {
    const slots = this.kit.fullSlots;
    if (!slots) return false;
    const pal = (this.full ??= new FullPalette(slots)), fg = this.figure;
    pal.set(bones);
    if (fg.gpuPalette !== pal && !this.toPalette(pal)) return false;
    // (another fit's press: put in once it comes, the last one kept till then)
    const sh = this.shoes;
    if (sh && sh.pressVersion !== this.restPressed && this.restPressIn()) fg.editGpuRest((pos) => { this.restPressed = sh.pressRest(pos, this.restPress); if (this.restPressed < 0) this.restPressed = sh.pressVersion; });
    fg.gpuPosed(street, head, bones, hairHead);
    sh?.placeStreet(street, bones);
    this.gpuShown++;
    return true;
  }
  /** what the body and the shown fit need to go on a palette of this kind: the garments' skinned rest at its level, the
   *  street rest (from the workers' poses), the programs made; asked for when not in. True when all are in */
  private readyFor(full: boolean): boolean {
    const fit = this.shownFit, level = full ? 0 : 2;
    if (this.view && this.clothes && fit && (this.skinned?.of !== fit || this.skinned.level !== level)) { this.askSkinned(fit, level); return false; }
    if (!this.figure.gpuSkinned && (this.streetRest?.text !== this.text || !this.info)) { this.askStreetRest(); return false; }
    if (full && !this.restPressIn()) return false;
    return true;
  }
  /** the shoes' press at their still pose for the full rig's GPU skin, for the shoes worn now: true when it is in (or
   *  there is nothing to press: `restPress` null), else asked for. Their still pose is the street rest stood in them
   *  (withHeel: each foot's pitch, the hips' lift) with the toes bent back (heelToes, the pose's `extra`): the street
   *  turns no toe, so on any pose the toes stand to the foot as there */
  private restPressIn(): boolean {
    const sh = this.shoes, info = this.info, text = this.text, heel = this.heel;
    if (!sh) return true;
    const version = sh.pressVersion, r = this.restPress, a = this.restPressAsked;
    if (r && r.text === text && r.version === version && r.heel === heel) return true;
    if (a && a.text === text && a.version === version && a.heel === heel) return false;
    const shoes = sh.press();
    if (!shoes) { this.restPress = null; return true; }
    if (!info || !this.extra) return false;
    const asked = (this.restPressAsked = { text, version, heel });
    const street = streetMatrices(info.street, withHeel(restPose(), heel));
    void this.body.ask({ type: 'restPress', dna: text, street, extra: this.extra, shoes }).then((x) => {
      if (this.restPressAsked === asked) this.restPressAsked = null;
      if (this.dead || this.text !== text) return;
      const m = expect(x, 'restPress');
      this.restPress = { moved: m.moved, moves: m.moves, hide: m.hide, version, text, heel };
    }).catch((e: unknown) => { if (this.restPressAsked === asked) this.restPressAsked = null; console.warn(`${this.dna.name ?? 'a person'}'s shoes' press at rest: ${e instanceof Error ? e.message : String(e)}`); });
    return false;
  }
  /** the body, its layer and its clothes put on `pal` (its matrices set), from the workers' poses or from the other
   *  palette: the street rest in their buffers (kept from the other palette), the palette's skin on them, the shoes'
   *  press given the rest on the full rig's (taken off on the street's, which presses nothing). False when it cannot be
   *  yet (what it needs asked for), or at all (the garments not skinnable on it: nearRefused) */
  private toPalette(pal: GpuPalette): boolean {
    const full = pal instanceof FullPalette, fg = this.figure, view = this.view, fit = this.shownFit;
    if (!this.readyFor(full)) return false;
    const info = this.info, sr = this.streetRest, fresh = !fg.gpuSkinned;
    if (fresh && (sr?.text !== this.text || !info)) return false;
    if (!this.warmGpu(pal)) return false;
    const sh = this.shoes, topo = this.kit.topology.skin;
    const press = (pos: Float32Array, anew: boolean): void => {
      this.restPressed = sh ? sh.pressRest(pos, full ? this.restPress : null, anew) : -1;
      if (full && sh && this.restPressed < 0) this.restPressed = sh.pressVersion;
    };
    const ok = fg.gpuSkin(pal, topo, fresh ? sr! : undefined, full ? bodySkin8(topo.full!) : null, press);
    if (!ok) { if (full) this.nearRefused = fit; return false; }
    if (view && !view.gpuSkin(this.skinned?.g ?? [], pal, topo.full?.head ?? -1)) {
      fg.gpuSkin(null);
      if (full) this.nearRefused = fit;
      return false;
    }
    if (fresh) this.streetRest = null;
    return true;
  }
  /** the programs the person's meshes are drawn by when skinned, made before its first switch at this level and fit
   *  (the far level's colour a vertex, a garment's maps: each its own program), in parallel where the GPU can, and the
   *  switch held until they are ready; true once they are (or there is no renderer to make them on) */
  private warmGpu(pal: GpuPalette): boolean {
    const d = this.kit.drawer, form = this.form, fit = this.shownFit, full = pal instanceof FullPalette;
    if (!d || (this.gpuWarm?.form === form && this.gpuWarm.fit === fit && this.gpuWarm.full === full)) return true;
    if (this.gpuWarming) return false;
    this.gpuWarming = true;
    // (skinned for the compile alone, then as they were: the programs are kept by three, found again at the switch;
    // on the full rig's, its materials' ADAM_SKIN8 too, gpuSkin.ts setSkin8)
    const meshes = [...this.figure.skinnable(), ...(this.view?.meshes() ?? [])].filter((m) => !isSkinned(m) || (m as THREE.Mesh & { skeleton?: unknown }).skeleton !== pal);
    const was = meshes.map((m) => (m as THREE.Mesh & { skeleton?: THREE.Skeleton | null }).skeleton ?? null);
    const mats = full ? [...this.figure.skin8Materials(), ...(this.view?.skin8Materials() ?? [])] : [];
    const s8 = mats.map((m) => Number((m as THREE.Material & { defines?: Record<string, unknown> }).defines?.ADAM_SKIN8 ?? 0));
    for (const m of meshes) skinMesh(m, pal);
    for (const m of mats) setSkin8(m, (pal as FullPalette).slots.n);
    const ready = d.renderer.compileAsync(this.object, d.camera, d.scene);
    meshes.forEach((m, i) => skinMesh(m, was[i]));
    mats.forEach((m, i) => setSkin8(m, s8[i]));
    // (the programs made held for the session: warmPrograms.ts keep)
    void ready.then(() => {
      this.gpuWarming = false;
      this.kit.warmer.keepOf(d.renderer, meshes.flatMap((m) => [...(Array.isArray(m.material) ? m.material : [m.material]), m.customDepthMaterial]));
      if (this.form === form && this.shownFit === fit) this.gpuWarm = { form, fit, full };
    });
    return false;
  }

  /** the time at the far level counted, and the shared far body asked for once it is long enough (farAfter) */
  private farTick(dt: number): void {
    if (this.farStand || this.sleepBusy || this.rousing) return;
    const ok = this.sleepable();
    this.farFor = ok ? this.farFor + dt : Math.min(this.farFor, 0);
    if (ok && this.farFor >= this.farAfter) void this.sleep();
  }
  /** at the far level, settled there (no switch, no pose, no live cloth on its way) and skinned on the GPU */
  private sleepable(): boolean {
    return !this.dead && !this.farStand && this.rung >= 0 && this.form === 'far' && this.formAsked === 'far' && !this.reforming && !this.pendingForm
      && !this.posing && !this.live && !!this.palette && this.figure.gpuPalette === this.palette && !this.figure.holdingPoses
      // (the stand-in's layer drawn without the wet and the dirt: farBody.ts)
      && !this.figure.wet && !this.figure.dirty;
  }
  /** Drawn by the shared far body (farBody.ts): the variant whose far rest comes nearest its own asked of the body's
   *  worker, its stand-in made on that (or on its own far rest when none comes within FAR_FIT_MOST) with its paint, its
   *  far triangles and its layer's, its programs made, and then its own body let go: its buffers on the GPU and its
   *  expressions' table (figure.ts releaseGpu), its Human in the body's worker, its fits in the clothes'. Its clothes,
   *  shoes and hair stay drawn as they were */
  private async sleep(): Promise<void> {
    const fb = this.kit.farBodies;
    if (!fb) { this.farAfter = 0; return; }
    this.sleepBusy = true;
    const t0 = performance.now();
    try {
      const parts = this.figure.farParts(fb.local);
      if (!parts) { this.farFor = -30; return; }
      const cands = await fb.candidates(this.dnaNow);
      const r = expect(await this.body.ask({ type: 'farFit', dna: this.text, variants: cands.map((c) => c.text) }), 'farFit');
      if (!this.sleepable()) return;
      const k = r.best, fit = k >= 0 ? r.fits.subarray(4 * k, 4 * k + 4) : null;
      const shared = !!fit && fit[3] <= FAR_FIT_MOST && !!r.position && !!r.normal;
      const shape = shared ? fb.shape(cands[k].id, r.position!, r.normal!) : fb.shape(null, r.own, r.ownNormal);
      const stand = new FarStandIn(shape, parts, shared ? fit![0] : 1, fb, this.palette!);
      await fb.warm(this.kit.drawer, stand);
      if (!this.sleepable()) { stand.dispose(); return; }
      this.object.add(stand.object);
      this.farStand = stand;
      this.asleep = true;
      this.figure.standIn = true;
      this.figure.releaseGpu();
      this.farFit = fit ? { variant: shared ? cands[k].id : null, scale: fit[0], p95: fit[2], most: fit[3] } : null;
      void this.body.ask({ type: 'drop' }).catch(() => undefined);
      if (this.clothes) void this.clothes.ask({ type: 'drop' }).catch(() => undefined);
      this.farMs.sleep = performance.now() - t0;
    } catch (e) {
      console.warn(`${this.dna.name ?? 'a person'}'s far stand-in: ${e instanceof Error ? e.message : String(e)}`);
      this.farFor = -30;
    } finally {
      this.sleepBusy = false;
    }
  }
  /** Made again from asleep: its Human in the body's worker loaded and baked as when it was made (its expressions too,
   *  which rest the lids; the page kept all it took from that bake, the same DNA's), its clothes' worker loaded; the
   *  stand-in drawn meanwhile; then fitted at the level asked last as any switch is (refitAt), the stand-in gone when
   *  that switch is shown (applyForm). Nothing of it on the page but the replies */
  private async rouse(): Promise<void> {
    if (this.rousing || !this.asleep) return;
    this.rousing = true;
    const t0 = performance.now();
    const { kit } = this;
    try {
      expect(await this.body.ask({ type: 'load', url: kit.packUrl, light: !!kit.bodyPool }), 'load');
      const clothesLoad = this.clothes ? this.clothes.ask({ type: 'load', packUrl: kit.packUrl, garmentsUrl: kit.garmentsUrl, clearance: CLEARANCE.mode, remesh: REMESH.on, legHold: LEG_HOLD.on, untangle: UNTANGLE.on, shell: SHELL.on, ...(this.clothesTs ? { ts: true } : {}) }) : null;
      const r = await this.body.ask({ type: 'bake', dna: this.text, expr: true });
      if (r.type === 'refused') throw new Error(`the DNA was refused: ${r.report.refused}`);
      expect(r, 'bake');
      if (this.dead) return;
      if (clothesLoad) expectReply(await clothesLoad, 'load');
      // (its workers' slots are new: what they were sent is sent again)
      this.sentShoes = this.sentLayer = -1;
      this.formBodySent = null;
      this.streetRestAsked = null;
      this.asleep = false;
      this.farMs.rouse = performance.now() - t0;
    } catch (e) {
      console.warn(`${this.dna.name ?? 'a person'} made again from far: ${e instanceof Error ? e.message : String(e)}`);
      this.rousing = false;
      return;
    }
    this.rousing = false;
    if (!this.dead) void this.refitAt(this.formAsked);
  }
  /** a pose drawn by its stand-in, to the far batch: its matrices there, or it taken in (asleep, and not refused in the
   *  last second); out again first when what it was taken as changed, or something was added to it */
  private farBatchPose(): void {
    const fb = this.kit.farBatch, stand = this.farStand;
    if (!fb || !stand || !this.palette) return;
    const p = this.batchAs ??= { root: this.object, body: stand.mesh, layer: stand.layer, garments: this.figure.garments, shoes: null };
    p.body = stand.mesh;
    p.layer = stand.layer;
    // (the pair's mesh, as its level has it: wardrobe/shoes/placed.ts)
    p.shoes = (this.shoes?.group.children.find((o) => (o as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh | undefined) ?? null;
    const shoeBones = (p.shoes as THREE.SkinnedMesh | null)?.skeleton?.boneMatrices ?? null, bones = this.palette.boneMatrices!;
    if (this.batched) {
      if (!this.object.children.length && farSig(p) === this.batched.sig) { fb.pose(this.batched, bones, shoeBones); return; }
      this.unbatch();
    }
    if (!this.asleep || this.rousing || this.t < this.batchAgain) return;
    const e = fb.take(p, bones, shoeBones);
    if (!e) { this.batchAgain = this.t + 1; return; }
    this.batched = e;
    const o = this.object, h = this.batchHolder;
    while (o.children.length) h.add(o.children[0]);
  }
  /** out of the far batch, its own objects back in its group */
  private unbatch(): void {
    const e = this.batched;
    if (!e) return;
    this.batched = null;
    this.kit.farBatch?.drop(e);
    const o = this.object, h = this.batchHolder;
    while (h.children.length) o.add(h.children[0]);
    // (its shadows as its level has them: set on what was in its group)
    this.applyStep(true);
  }
  /** the stand-in let go, its own body drawn again */
  private dropStand(): void {
    this.unbatch();
    this.farStand?.dispose();
    this.farStand = null;
    this.figure.standIn = false;
    this.farFor = 0;
  }

  /** the DNA's street rest from the body worker, for the next pose to go on the GPU with (asked again only for
   *  another DNA, or once it has been taken) */
  private askStreetRest(): void {
    const text = this.text;
    if (this.streetRestAsked === text) return;
    this.streetRestAsked = text;
    void this.body.ask({ type: 'streetRest', dna: text }).then((r) => {
      this.streetRestAsked = null;
      if (this.dead || this.text !== text) return;
      const x = expect(r, 'streetRest');
      this.streetRest = { text, position: x.position, normal: x.normal };
    }).catch((e: unknown) => { this.streetRestAsked = null; console.warn(`${this.dna.name ?? 'a person'}'s street rest: ${e instanceof Error ? e.message : String(e)}`); });
  }
  /** the shown fit's garments' skinned rest (the clothes worker's last fit, the one shown: asked with no switch on its
   *  way), once a fit */
  private askSkinned(fit: readonly FittedGarment[], level: 0 | 2): void {
    const c = this.clothes, a = this.skinnedAsked;
    if (!c || (a?.of === fit && a.level === level) || this.reforming || this.pendingForm) return;
    this.skinnedAsked = { of: fit, level };
    void c.ask({ type: 'skinned', level }).then((r) => {
      if (this.dead || this.shownFit !== fit) return;
      this.skinned = { of: fit, level, g: expectReply(r, 'skinned').garments };
    }).catch((e: unknown) => console.warn(`${this.dna.name ?? 'a person'}'s skinned clothes: ${e instanceof Error ? e.message : String(e)}`));
  }

  /** the clothes in the pose the figure has now (held or drawn), and the live cloth given them with the body so posed
   *  (the window's driver's pose) */
  private async poseClothes(street: Float32Array, extra: Float32Array, skin: Skin = this.skin, swap: Reform | null = null, pose: StagePose | null = null, asked: Promise<WardrobeReply | null> | null = null): Promise<void> {
    const c = this.clothes, view = this.view, st = this.figure;
    if (!c || !view) { if (swap) this.applyForm(swap); if (pose) st.setPosed(pose); return; }
    // (`asked`: the clothes' pose asked with the body's, update)
    const r = await (asked ?? c.latest('pose', { type: 'pose', street, skin: SKINS.indexOf(skin), extra, wrinkles: view.wrinkleMask() ?? undefined }));
    if (!r || this.dead) {
      // (the body's pose held for the switch drawn as it is: its layer's shape is for the switch's layer, so made here)
      if (pose && !this.dead) st.setPosed(pose);
      if (swap && !this.dead && !this.pendingForm && !this.reforming) this.pendingForm = swap;
      return;
    }
    const p = expectReply(r, 'pose'), gs = p.garments;
    this.ms.clothes = p.ms;
    // (the switch's fit, posed: the body's level, the hair and the clothes shown together, in its frame's turn; the
    // body's pose with them when it was held for the switch)
    if (swap && this.switchThere) {
      await formSlot();
      if (this.dead) return;
    }
    if (swap) this.applyForm(swap);
    if (pose) st.setPosed(pose);
    // (the live cloth's body: this pose's, drawn just now; none with a switch, which starts the cloth afresh on its fit)
    const now = this.live && !swap ? st.latestBody() : null;
    const body = now ? { pos: now.pos.slice(), nrm: now.nrm.slice() } : null;
    const n = st.poseNumber;
    if (body) this.live!.pose(gs.map((q) => q.positions), body, n);
    if (st.holdingPoses) { this.heldGarments.push({ n, gs }); return; }
    view.setPosed(gs);
  }

  /** the live cloth's frame, in pose `n`: drawn, and the body and the skinned garments drawn in that pose (the first
   *  frame starts the hold; the window's driver's liveFrame) */
  private liveFrame(f: LiveFrame, n: number): void {
    const st = this.figure;
    // (a step before any pose was sent to the cloth: its cloth at the rest it was made at. Not drawn: a street person is
    // drawn posed, the skinned garments kept until a frame in a pose is in. 14 Dec 2026: drawn, a person starting its
    // cloth showed the top at rest with the walking chest and arms through it until the cloth's next step, and for good
    // while the street was held: f32ecf1c at (2.00, 7.92), seed 7)
    if (n <= 0) return;
    this.view?.placeLive(f);
    if (!st.holdingPoses && n > 0) st.holdPoses(true);
    if (st.holdingPoses) this.placeHeld(st.release(n));
  }

  /** the skinned garments of the pose the figure drew (`n`; -1: none) placed, the older ones dropped */
  private placeHeld(n: number): void {
    if (n < 0) return;
    let k = -1;
    for (let i = 0; i < this.heldGarments.length; i++) if (this.heldGarments[i].n <= n) k = i;
    if (k < 0) return;
    this.view?.setPosed(this.heldGarments[k].gs);
    this.heldGarments = this.heldGarments.slice(k + 1);
  }

  /** the scene's light on the hair (its own shading's, which three's lights do not reach): `lit` the directional lights
   *  (three at most: a sun, or a key, a fill and a rim), `sky` the hemisphere light for its ambient, as the window's Game
   *  lighting gives them (stage.ts placeLights). Call it once placed, and again when the lights move */
  light(lit: readonly THREE.DirectionalLight[], sky: THREE.HemisphereLight | null = null): void {
    const amb = sky ? sky.intensity * 0.55 : 0;
    this.figure.lightHair(lit, sky ? sky.color.clone().multiplyScalar(amb) : new THREE.Color(0, 0, 0), sky ? sky.groundColor.clone().multiplyScalar(amb) : new THREE.Color(0, 0, 0));
  }

  /** around each render from `camera`: what the figure shows by the camera (the body's hair by its distance) */
  beforeRender(camera: THREE.Camera): void { this.figure.beforeRender(camera); }
  afterRender(): void { this.figure.afterRender(); }

  dispose(): void {
    this.dead = true;
    if (this.batched) { this.kit.farBatch?.drop(this.batched); this.batched = null; }
    if (this.rig instanceof WasmHumanRig || this.rig instanceof PooledHumanRig) this.rig.free();
    this.rig = null;
    this.object.removeFromParent();
    this.live?.dispose();
    this.view?.dispose();
    this.shoes?.dispose();
    this.jewels?.dispose();
    this.twins?.dispose();
    this.farStand?.dispose();
    // (its palette's bone texture: kept on the GPU after the person went until 13 Dec 2026, one a person made)
    this.palette?.dispose();
    this.palette = null;
    this.figure.dispose();
    this.body.terminate();
    this.clothes?.terminate();
  }
}
