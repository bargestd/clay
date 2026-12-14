// The hair on the stage (ADR-0012): asks the worker (grow.ts) for a style, keeps the latest answer, and puts it on the
// character after every bake (fit.ts): the strands bound to hm08's triangles, the cards warped through the anchors.
// The expressions reach the strands through the stage's own lists (stage.ts EXPR_GLSL), copied at each root's nearest
// corner when either changes.
import { RoutedPool } from '../pool';
import * as THREE from 'three';
import { dyeBaseColor, hairBaseColor } from '../../hair/vendor/hair/color';
import { CROWN, DEFAULT_SCALP, cloneScalpConfig, type ScalpConfig } from '../../hair/vendor/head/scalp';
import { FACE_LANDMARKS } from '../../hair/vendor/head/face';
import type { HairColor } from '../../hair/vendor/hair/style';
import { baseTriangles, readBase, toHead, type HairHeadJson } from './head';
import { bodyHairField, folliclePool, growBody, type BodyHairField, type BodyHairOrder, type FolliclePool } from './body';
import { paintUniforms } from './paint';
import { type ShellGarment, type VertexTris } from './fit';
import { nearAnchors, placeCtx, placeHair, placeMemo, SET_REACH, type PlaceCtx, type PlaceSet } from './place';
import { CARDS_VIEW, CardMesh, StrandMesh, cardDepthMaterial, cardLineMaterial, cardMaterial, hairShared, strandMaterial, type LiveDrag } from './draw';
import { decodeSdfGrid } from '../../hair/vendor/head/sdfGrid';
import { headFieldTexture } from '../../hair/vendor/render/swing';
import { supportLost } from '../../hair/vendor/hair/swing';
import type { GrowRequest, Grown, HairPlaced, HairReply, PlaceRequest } from './protocol';
import type { HatVolume } from './hat';
import type { BodyLevel } from './lod';

// his strand atlas (2048 square: hair_mask R alpha, G root to tip, B a strand's number; hair_flow RG the strand's
// direction in the card, B occlusion), read where it is in Clay: an asset URL, not a copy (a build takes it into ours)
const MASK_URL = new URL('../../../tools/hair/vendor/public/textures/hair_mask.png', import.meta.url);
const FLOW_URL = new URL('../../../tools/hair/vendor/public/textures/hair_flow.png', import.meta.url);

export type HairOrder = Omit<GrowRequest, 'type' | 'id'>;

/** the wind: his push on the cards at his speed 1 (the length of his (0.004, 0, 0.0025), m), and that speed in metres
 *  a second (a light breeze; the cloth's, liveCloth.ts BREEZE) */
const HAIR_PUSH = Math.hypot(0.004, 0.0025), BREEZE = 3.5;
/** the most loose hair trails the head's turn on the shoulders by (radians): his HairSystem's TRAIL_MOST, a quarter turn */
const TRAIL_MOST = Math.PI / 2;
/** the hair kept out of the clothes and the body (14 Dec 2026): `push` the cards lie on the clothes as drawn (their
 *  stand-off, setClothes), `turn` hair on the shoulders stays with them as the head turns (update's uTurn). Off: as
 *  before (the street playground's ?hairpush=0, ?hairturn=0, for the A/B) */
export const HAIR_BODY = { push: true, turn: true };
/** the body levels at which the hair answers the head's turn on the shoulders (HAIR_BODY.turn): its cost is his swing
 *  shader's turned field walked at every card vertex below the neck while the head is turned, so it is paid per turned
 *  person's hair draw, by its vertices (14 Dec 2026, the street playground on High, 60 people, the crowd held, each
 *  level's turn flipped alone on one page, 24 block pairs of GPU timer queries: the 7 close people's, 275k card
 *  triangles, +0.27 and +0.35 ms a frame; the 16 near people's, 42k to 46k, +0.07 and -0.09, nothing to measure). The
 *  look showed it at close (hair on the shoulder going into it with the turn off) and nothing at near (the street's
 *  coarse cards: the same with it off), so it is kept where it shows; the gate saves near's small share, under the
 *  noise. The cost is capped by the close people a preset allows (humanLadder: 0 / 2 / 7 / 10). The street
 *  playground's ?hairturnat=near turns it on at near too, for the A/B */
export const HAIR_TURN_AT: Record<BodyLevel, boolean> = { editor: true, close: true, near: false, middle: false, far: false };
/** how much further (m) the cards lie off the clothes at each of the garments' levels (GARMENT_LEVELS' order: editor,
 *  close, near, middle, far) than the gap the fit leaves (fit.ts CLOTH_GAP, 3 mm): a coarse level's cards are broad
 *  quads a few centimetres a side, laid on a coarse cloth drawn standing off its fit (view.ts garmentPush), and the
 *  few millimetres either is off between its corners brought them through the cloth in patches (14 Dec 2026, the near
 *  level's look). Near 12 mm: the look of three long-haired women at 0, 4, 8 and 12 mm (jw hairgaplook, the remeshed
 *  near clothes) had the patches on the back fewest at 12. Middle and far draw no cards (HAIR_AT: the scalp's paint).
 *  The street playground's ?hairgap=near,middle,far (m) sets it for the A/B */
export const HAIR_CLOTH_GAP = [0, 0, 0.012, 0, 0];
/** the cards' stand-off over a garment drawn `push` off its fit, at a garments' level: what setClothes' pushOf gives */
export const hairOnClothes = (level: number, push: number): number => push + (HAIR_CLOTH_GAP[level] ?? 0);
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _c = new THREE.Vector3(), _r = new THREE.Vector3();
const CROWN_Y = CROWN[1];

// ---- a grow's buffers sent ahead (8 Dec 2026, Kobina: "do the uploads next"). A crowd's level switch grows the hair
//      again, and the new meshes' buffers, 10 to 23 MB (the strands' roots, turns and lists; the cards' places and
//      slopes), all went to the GPU in the frame they were shown: the frames after stalled 50 to 150 ms. Now a grow's
//      meshes are made, carried and placed when it comes, their buffers sent a share a frame by a mesh of none drawn
//      (HumanHair.stage), and shown once all are there; the hair on show stays till then
/** the bytes of the hair's buffers sent ahead a frame, for every person on the page together */
const STAGE_BYTES = 4 << 20;
/** a batch not on the GPU after this many frames (its person not drawn): the grow shown as it is */
const STAGE_WAIT = 3;
let stageAt = -1, stageLeft = 0;
/** what is left of this frame's share (the frame's time: the same for every call within it) */
function stageShare(): number {
  const t = Number(document.timeline?.currentTime ?? performance.now());
  if (t !== stageAt) { stageAt = t; stageLeft = STAGE_BYTES; }
  return stageLeft;
}
/** a grow's meshes */
interface HairMeshes { strands: StrandMesh | null; face: StrandMesh | null; cards: CardMesh | null }
/** a grow whose buffers are being sent ahead: its meshes, the attributes to send and the next of them, the batch sent
 *  and not yet on the GPU, the frames that batch has waited, the carry it was carried at */
/** the stager's material: never drawn (three sends a mesh's attributes before it looks at whether its material is
 *  visible, and leaves a mesh with no visible material out of the frame) */
const STAGER_MATERIAL = new THREE.MeshBasicMaterial({ visible: false });
interface Staged { g: Grown; m: HairMeshes; list: Sent[]; next: number; waiting: Set<Uploaded>; waited: number; carried: number }
/** what three keeps a buffer for and calls back when it sends it: an attribute, or the interleaved buffer under one */
type Uploaded = THREE.BufferAttribute | THREE.InterleavedBuffer;
/** an attribute to send: itself (given to the stager), what three sends it as, its bytes */
interface Sent { attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; key: Uploaded; bytes: number }

export interface HairStatus { growMs: number; fitMs: number; strands: number; face: number; cardTris: number; style: string | null; error: string | null;
  /** the body's hair: its strands, the last build's time (ms) */
  body: number; bodyMs: number;
  /** the cards' vertices the last fit pushed back out onto the body and the clothes over it (fit.ts restCards) */
  rested: number;
  /** the clothes they rest on: the last fit's time for them (ms) and their triangles kept (fit.ts ClothesShell) */
  clothesMs?: number; clothesTris?: number;
  /** under a hat (G5): the strands hidden in the crown, the cards' vertices pulled inside it and pressed under its rim */
  hat?: { hidden: number; inside: number; pressed: number } | null;
  /** the worker's kept grows, as its last grow told (Grown.keep) */
  keep?: Grown['keep'] }

/** a hair colour wet (`w` 0..1): Clay's wet cloth's darkening, the darker channels most */
function wetRgb(c: readonly number[], w: number): [number, number, number] {
  if (w <= 0) return [c[0], c[1], c[2]];
  const f = (x: number) => x * (1 + w * (0.42 + 0.45 * Math.sqrt(x) - 1));
  return [f(c[0]), f(c[1]), f(c[2])];
}

/** a hair colour dirty (`k` 0..1): the soil's dust over the strands */
function dirtRgb(c: readonly number[], k: number, soil: readonly number[]): [number, number, number] {
  const f = (i: number) => c[i] + (soil[i] * 0.8 - c[i]) * 0.42 * k;
  return k <= 0 ? [c[0], c[1], c[2]] : [f(0), f(1), f(2)];
}

/** the hair's worker as a person reaches it: its own, or its seat in the kit's pool */
type HairPort = Pick<Worker, 'terminate'> & { postMessage(m: object, transfer?: Transferable[]): void };
/** the kit's hair pool (Adam, 13 Dec 2026: a crowd's hair grown in a few workers shared by all, not one a person) */
let hairPool: RoutedPool<HairReply & { slot?: number }> | null = null;
/** the hair's workers bind by fit.ts itself, not its Rust port (wasm/accra-hair, the same answers to the bit), for the
 *  A/B (the playground's ?hair=ts); workers made after it is changed take it */
let hairTs = false;
export function hairInTs(on: boolean): void { hairTs = on; }
/** the bytes of grows each hair worker made from now keeps, to answer a request asked again (grow.ts growCached;
 *  Quality.humanHairKeep), and whether each so answered is grown again and compared (the proof) */
let hairKeepBytes = 0, hairKeepCheck = false;
export function hairKeep(mb: number, check = false): void { hairKeepBytes = Math.max(0, mb) * 1048576; hairKeepCheck = check; }
/** the hair's workers for a crowd's people made from now: at most `n` (0: each its own, as before) */
export function setHairPool(n: number): void {
  if ((hairPool?.size ?? 0) === n) return;
  hairPool = n > 0 ? new RoutedPool<HairReply & { slot?: number }>(() => new Worker(new URL('./grow.ts', import.meta.url), { type: 'module' }), n) : null;
}

/** the pack's hair files and what is made from them (13 Dec 2026, Kobina: "one shared copy"): head.json, the base,
 *  the rig and its weights, the head's field as a texture, what placing reads (place.ts placeCtx), his strand atlas,
 *  and the body hair's field and follicles when first asked; read and made once a pack, for everyone's hair (each
 *  person's used to fetch, decode and upload its own) */
interface HairFiles {
  json: HairHeadJson; field: ReturnType<typeof headFieldTexture>; pc: PlaceCtx; atlas: [THREE.Texture, THREE.Texture];
  body(): { field: BodyHairField; pool: FolliclePool };
}
const hairFiles = new Map<string, Promise<HairFiles>>();
/** the live slopes' texture of zeros, by its rows: one for everyone with none (liveSlopes) */
const zeroLive = new Map<number, THREE.DataTexture>();
const isZeroLive = (t: THREE.Texture) => t instanceof THREE.DataTexture && zeroLive.get(t.image.height / 2) === t;
function hairFilesOf(root: string): Promise<HairFiles> {
  let p = hairFiles.get(root);
  if (p) return p;
  p = (async () => {
    const get = (f: string) => fetch(root + f).then((r) => { if (!r.ok) throw new Error(`${f.replace('../', '')}: HTTP ${r.status}`); return r; });
    const [json, base, rig, weights, sdf] = await Promise.all([
      get('head.json').then((r) => r.json() as Promise<HairHeadJson>),
      get('../base.bin').then((r) => r.arrayBuffer()),
      get('../rig.json').then((r) => r.json()),
      get('../rig-weights.bin').then((r) => r.arrayBuffer()),
      get('head_sdf.bin').then((r) => r.arrayBuffer()),
    ]);
    // the head's field on the GPU (his render/swing.ts): the cards swing round the head, never through it
    const field = headFieldTexture(decodeSdfGrid(sdf));
    const pc = placeCtx(json, base);
    // his strand atlas at its full size (his viewer's; the street's is the same, halved, for its far heads)
    const tex = (url: URL) => new THREE.TextureLoader().loadAsync(url.href).then((t) => {
      t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.generateMipmaps = true;
      return t;
    }, (e: unknown) => {
      // (the loader rejects with the picture's bare error event, logged as "[object Event]": named here)
      throw new Error(`${url.href}: the picture did not load (${e instanceof Event ? `${e.type} event` : String(e)})`);
    });
    const atlas = await Promise.all([tex(MASK_URL), tex(FLOW_URL)]) as [THREE.Texture, THREE.Texture];
    let body: { field: BodyHairField; pool: FolliclePool } | null = null;
    return {
      json, field, pc, atlas,
      body: () => {
        if (!body) { const bm = readBase(base), bt = baseTriangles(bm), f = bodyHairField(bm.pos, bt.normals, bt.tri, rig, weights); body = { field: f, pool: folliclePool(f) }; }
        return body;
      },
    };
  })();
  hairFiles.set(root, p);
  p.catch(() => hairFiles.delete(root));
  return p;
}

export class HumanHair {
  readonly group = new THREE.Group();
  readonly shared = hairShared();
  /** the skin's paint (paint.ts): its own uniforms with the hair's it reads (the same objects) */
  readonly paint: Record<string, THREE.IUniform>;
  /** the cards' colour and look (street hair's: roughness, softness, specular, scatter) */
  private readonly look = { base: { value: new THREE.Vector3(0.1, 0.06, 0.03) }, grey: { value: 0 }, look: { value: new THREE.Vector4(0.32, 0.2, 0.5, 0.75) } };
  private worker: HairPort | null = null;
  private ready: Promise<boolean> | null = null;
  private json: HairHeadJson | null = null;
  private basePos: Float32Array | null = null;
  private renderOf: Uint32Array | null = null;
  private renderSrc: Uint32Array | null = null;
  private grown: Grown | null = null;
  /** the skin's hair paint wanted (setPaint): it stays on where the grown hair is not drawn (the far levels) */
  private paintOn = false;
  private anchorSrc: Float32Array | null = null;
  private anchorHead = 0;
  /** the anchors' places in his head space */
  private anchorAt: Float32Array | null = null;
  private atlas: THREE.Texture[] = [];
  private cardMat: THREE.MeshStandardMaterial | null = null;
  private cardDepth: THREE.MeshDepthMaterial | null = null;
  private cardLines: THREE.ShaderMaterial | null = null;
  /** gravity (his HairSystem.swingTo: a damped spring on the sphere of directions): "down" in his head space now, its
   *  speed, and whether the hair answers to it; the wind on the cards and its clock; the view (his debug) */
  private hang = new THREE.Vector3(0, -1, 0);
  private hangVel = new THREE.Vector3();
  /** how far round loose hair has come after the head's turn on the shoulders, and how fast it is turning (his
   *  HairSystem turnFollowed, turnSpeed) */
  private turnFollowed = 0;
  private turnSpeed = 0;
  gravity = true;
  /** the air on the person, m/s in its own space (the world's one wind, src/core/wind.ts, as the figure turns it in:
   *  figure.ts update); zero, still air */
  readonly air = new THREE.Vector3();
  private windClock = 0;
  private view = 0;
  private nextId = 1;
  private busy = false;
  private queued: HairOrder | null = null;
  private strands: StrandMesh | null = null;
  private face: StrandMesh | null = null;
  private cards: CardMesh | null = null;
  /** the character's render positions, last bake */
  private renderPos: Float32Array | null = null;
  /** the worn hat's inside (G5; the Wardrobe's fit measures it), the head's hair hidden in it and pressed under its rim */
  private hat: HatVolume | null = null;
  /** the worn clothes as fitted at rest (the Wardrobe's fit): the cards that rest on the shoulders, the back and the
   *  chest rest on them (fit.ts ClothesShell), each with its push (as told: `clothesIn`, `clothesPush`) */
  private clothes: readonly ShellGarment[] | null = null;
  private clothesIn: readonly ShellGarment[] | null = null;
  private clothesPush: number[] | null = null;
  /** the body's hair (body.ts): its own group (shown apart from the head's), the field and the follicles, built once
   *  from the base and the rig; the strands of the order asked for */
  readonly bodyGroup = new THREE.Group();
  private bodyField: BodyHairField | null = null;
  private bodyPool: FolliclePool | null = null;
  private bodyMesh: StrandMesh | null = null;
  private bodyOrder: BodyHairOrder | null = null;
  private bodyCover: Float32Array | null = null;
  /** the body hair's own uniforms: its scale (grown on the base, not his head), its parts' colours, no dye */
  private readonly bodyOwn: Record<string, THREE.IUniform> = {
    uBScale: { value: 1 },
    uPartColor: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    uPartFlags: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    uDye: { value: new THREE.Vector4(0, 0.5, -1, 0.12) },
    // (the head's hair views are the head's: the body's stays as it looks)
    uDebug: { value: 0 },
  };
  private bodyGrey = 0;
  status: HairStatus = { growMs: 0, fitMs: 0, strands: 0, face: 0, cardTris: 0, style: null, error: null, body: 0, bodyMs: 0, rested: 0 };
  /** a grow under way or waiting */
  get growing(): boolean { return this.busy || !!this.queued || !!this.staged; }
  /** resolves when no grow is under way or waiting (at once if none; also when the worker could not start) */
  whenGrown(): Promise<void> {
    if (!this.growing || this.status.error) return Promise.resolve();
    return new Promise((done) => this.grownWaiters.push(done));
  }
  private grownWaiters: (() => void)[] = [];
  private grownNow(): void {
    if (this.growing && !this.status.error) return;
    const w = this.grownWaiters;
    this.grownWaiters = [];
    for (const f of w) f();
  }
  /** something drawn changed */
  onChange: (() => void) | null = null;

  /** `body`: the body's geometry (its expression attributes and the drag's slopes, read for the hair; the paint's,
   *  written); `live` the drag's uniforms (the stage's) */
  constructor(private readonly expr: Record<string, THREE.IUniform>, private readonly exprGlsl: string, private readonly body: () => THREE.BufferGeometry | null,
    private readonly live: LiveDrag,
    /** a channel of the body set, shared with everyone whose is the same (the figure's setChannel: the paint's are never
     *  written where they are, Adam 13 Dec 2026) */
    private readonly channel: (name: string, data: Float32Array) => void = (name, data) => {
      const a = this.body()?.attributes[name] as THREE.BufferAttribute | undefined;
      if (a) { (a.array as Float32Array).set(data); a.needsUpdate = true; }
    }) {
    this.group.name = 'hair';
    this.bodyGroup.name = 'body-hair';
    const u = this.shared;
    this.paint = {
      ...paintUniforms(),
      uScalpMap: u.uScalpMap, uScalpCentre: u.uScalpCentre, uEdgeNoise: u.uEdgeNoise, uHairBase: u.uHairBase, uGrey: u.uGrey,
      uDyeColor: u.uDyeColor, uDye: u.uDye, uPartColor: u.uPartColor, uScalpShade: u.uScalpShade, uShellWaves: u.uShellWaves, uCrown: u.uCrown,
    };
  }

  /** the pack's hair files (`root`: the pack's hair folder) and his strand atlas; the worker started */
  start(root: string): Promise<boolean> {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      try {
        // (the pack's hair files and what is made from them: one copy for everyone, hairFilesOf)
        const F = await hairFilesOf(root);
        const j = F.json;
        (this.shared.uHeadField.value as THREE.Texture).dispose();
        this.shared.uHeadField.value = F.field.texture;
        (this.shared.uFieldMin.value as THREE.Vector3).copy(F.field.min);
        (this.shared.uFieldInv.value as THREE.Vector3).copy(F.field.inv);
        this.json = j;
        // (his face kit's landmarks, hm08's, here too: the outlines' points on the face are put where the worker grows
        // them, faceNodes.ts)
        Object.assign(FACE_LANDMARKS as unknown as Record<string, unknown>, j.face);
        // (what placing the hair reads: the base places, the render vertices, the anchors, the triangles: place.ts)
        const pc = F.pc;
        this.pc = pc;
        this.basePos = pc.basePos;
        this.baseTri = pc.baseTri;
        this.baseVt = pc.baseVt;
        // the body hair's field and follicles (~30 ms, once a pack; none for a figure whose body hair is never drawn)
        if (!this.bodyNever) {
          const b = F.body();
          this.bodyField = b.field;
          this.bodyPool = b.pool;
        }
        this.renderOf = pc.renderOf;
        this.renderSrc = pc.renderSrc;
        this.anchorHead = pc.anchorHead;
        this.anchorIds = pc.anchorIds;
        this.anchorSrc = pc.anchorSrc;
        this.anchorAt = pc.anchorAt;
        this.buildBody();
        const [mask, flow] = F.atlas;
        this.atlas = [mask, flow];
        this.cardMat = cardMaterial(mask, flow, this.look, this.live, this.shared);
        this.cardDepth = cardDepthMaterial(mask, this.live, this.shared);
        this.cardLines = cardLineMaterial(this.live, this.shared);
        // (a crowd's person, placed in its worker, takes a slot in the kit's hair pool where it has one: Adam, 13 Dec 2026)
        let done!: () => void, fail!: (e: Error) => void;
        const up = new Promise<void>((a, b) => { done = a; fail = b; });
        const reply = (m: HairReply) => {
          if (m.type === 'ready') { done(); return; }
          if (m.type === 'error' && m.id === -1) { fail(new Error(m.message)); return; }
          if (m.type === 'placed' || (m.type === 'error' && m.id <= -2)) { this.placedNow(m.type === 'placed' ? m.placed : null, m.type === 'error' ? m.message : null); return; }
          this.answer(m);
        };
        const w: HairPort = this.placeThere && hairPool ? hairPool.seat(reply) : (() => {
          const own = new Worker(new URL('./grow.ts', import.meta.url), { type: 'module' });
          own.onmessage = (e: MessageEvent<HairReply>) => reply(e.data);
          return own;
        })();
        this.worker = w;
        w.postMessage({ type: 'init', root: new URL(root, location.href).href, ...(this.placeThere ? { place: true } : {}), ...(hairTs ? { ts: true } : {}), ...(hairKeepBytes ? { keep: hairKeepBytes } : {}), ...(hairKeepCheck ? { keepCheck: true } : {}) });
        await up;
        this.repaint();
        // (what to place on, given before the first grow: it is placed as it is grown)
        this.sendPlace();
        if (this.queued) this.send();
        return true;
      } catch (err) {
        this.status = { ...this.status, error: err instanceof Error ? err.message : String(err) };
        console.warn(`hair: ${this.status.error}`);
        this.onChange?.();
        this.grownNow();
        return false;
      }
    })();
    return this.ready;
  }
  private anchorIds: Uint32Array = new Uint32Array(0);
  /** what placing the hair reads (place.ts), and what it keeps from one placing to the next (the warp, the roots'
   *  vertices and turns) */
  private pc: PlaceCtx | null = null;
  private readonly memo = placeMemo();
  /** the base's triangles and each vertex's triangles */
  private baseTri: Uint32Array | null = null;
  private baseVt: VertexTris | null = null;
  /** no body hair is ever drawn on this figure (a crowd's: figure.ts followsOnly): its field isn't made. Set before start */
  bodyNever = false;

  // ---- placed in the hair's worker (Kobina, 7 Dec 2026, "move it": a crowd's level switch placed the hair on the page
  //      five or six times, ~100 ms each). Set placeThere before start: then fit, setClothes and setHat only note what
  //      changed, and one placing a turn of the page's work is asked of the worker (grow.ts 'place', the same place.ts),
  //      on the style it grew last; each grow comes placed. The window places here, as it always has
  /** the hair placed in its worker, not here */
  placeThere = false;
  /** a grow's buffers sent ahead of showing it (a crowd's: stage). The window shows a grow at once */
  stageTake = false;
  private staged: Staged | null = null;
  /** the mesh of none drawn that the buffers are sent through: three sends a geometry's attributes for a mesh in
   *  view before it looks at its material, and a material not visible draws nothing */
  private stager: THREE.Mesh | null = null;
  /** carries made (carry): one during a staging is made again on the grow when it is shown */
  private carrySeq = 0;
  /** what changed since the last placing asked (1 the positions, 2 the clothes, 4 the hat), a placing queued, the last
   *  positions sent, the placings asked and not yet answered */
  private placeDirty = 0;
  private placeQueued = false;
  private placeSeq = 0;
  private sentPos: Float32Array | null = null;
  private placeWaiting = 0;
  private placedWaiters: (() => void)[] = [];
  /** resolves once no placing is waiting to be asked or answered (at once on the page) */
  whenPlaced(): Promise<void> {
    if (!this.placeThere || (!this.placeDirty && !this.placeWaiting) || this.status.error) return Promise.resolve();
    return new Promise((done) => this.placedWaiters.push(done));
  }
  private schedulePlace(): void {
    if (this.placeQueued) return;
    this.placeQueued = true;
    queueMicrotask(() => { this.placeQueued = false; this.sendPlace(); });
  }
  private sendPlace(): void {
    const w = this.worker, d = this.placeDirty;
    if (!w || !d || !this.placeThere) return;
    this.placeDirty = 0;
    const m: PlaceRequest = { type: 'place', seq: ++this.placeSeq };
    if (d & 1 && this.renderPos && this.renderPos !== this.sentPos) { m.pos = this.renderPos; this.sentPos = this.renderPos; }
    if (d & 2) m.clothes = this.clothes ? this.clothes.map((g) => ({ manifest: { category: g.manifest.category }, positions: g.positions, index: g.index, tucked: g.tucked, ...(g.push ? { push: g.push } : {}) })) : null;
    if (d & 4) m.hat = this.hat;
    this.placeWaiting++;
    w.postMessage(m);
  }
  /** a placing answered (null: nothing to place yet, or it failed: `error`) */
  private placedNow(p: HairPlaced | null, error: string | null): void {
    this.placeWaiting = Math.max(0, this.placeWaiting - 1);
    if (error) console.warn(`hair: placing: ${error}`);
    if (p) this.takePlaced(p);
    this.placedDone();
  }
  private placedDone(): void {
    if (this.placeDirty || this.placeWaiting) return;
    const w = this.placedWaiters;
    this.placedWaiters = [];
    for (const f of w) f();
  }
  /** a placing made in the worker drawn, as fit leaves the meshes (one of an older style: dropped) */
  private takePlaced(p: HairPlaced): void {
    // (one of the grow being sent ahead: onto its meshes)
    const st = this.staged;
    if (st && p.id === st.g.id) { this.placeOnto(st.m, p); return; }
    if (!this.grown || p.id !== this.grown.id) return;
    this.placeOnto({ strands: this.strands, face: this.face, cards: this.cards }, p);
  }
  private placeOnto(on: HairMeshes, p: HairPlaced): void {
    const sphere = (s: readonly number[]) => new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]);
    for (const [m, q] of [[on.strands, p.strands], [on.face, p.face]] as const) {
      if (!m || !q || q.root.length !== m.broot.array.length) continue;
      m.broot.array = q.root;
      m.brot.array = q.rot;
      m.broot.needsUpdate = m.brot.needsUpdate = true;
      if (q.sphere) { m.geometry.boundingSphere = sphere(q.sphere); m.mesh.frustumCulled = true; }
    }
    const c = on.cards, q = p.cards;
    if (c && q && q.pos.length === c.pos.array.length) {
      c.pos.array = q.pos;
      // (the normals' bytes are shared with the geometry's normal: written in place)
      (c.nrm.array as Int8Array).set(q.nrm);
      (c.tan.array as Int8Array).set(q.tan);
      c.pos.needsUpdate = c.nrm.needsUpdate = c.tan.needsUpdate = true;
      c.geometry.boundingSphere = sphere(q.sphere);
    }
    this.shared.uBScale.value = p.bScale;
    this.status = { ...this.status, ...(p.rest ?? {}), hat: p.hat, fitMs: p.ms };
    this.onChange?.();
  }

  /** grow a style (the latest asked wins: one at a time in the worker, the newest waiting) */
  grow(order: HairOrder): void {
    this.queued = order;
    if (!this.busy && this.worker) this.send();
  }
  private send(): void {
    const order = this.queued;
    if (!order || !this.worker) return;
    this.queued = null;
    this.busy = true;
    this.worker.postMessage({ type: 'grow', id: this.nextId++, ...order } satisfies GrowRequest);
  }
  private answer(m: HairReply): void {
    this.busy = false;
    if (m.type === 'error') {
      this.status = { ...this.status, error: m.message.split('\n')[0] };
      console.warn(`hair: ${m.message}`);
    } else if (m.type === 'grown') this.stage(m.grown);
    if (this.queued) this.send();
    this.onChange?.();
    this.grownNow();
  }

  /** a grown style's meshes in place of the last */
  private take(g: Grown): void { this.swapIn(g, this.make(g), false, false); }
  /** a grow's meshes, not shown */
  private make(g: Grown): HairMeshes {
    const strands = g.strands ? new StrandMesh(g.strands, strandMaterial(this.shared, false, this.expr, this.exprGlsl, this.live), false) : null;
    const face = g.face ? new StrandMesh(g.face, strandMaterial(this.shared, true, this.expr, this.exprGlsl, this.live), true) : null;
    const cards = g.cards && this.cardMat && this.cardDepth ? new CardMesh(g.cards, this.cardMat, this.cardDepth) : null;
    if (cards) cards.near = g.near !== undefined ? g.near : this.pc ? nearAnchors(this.pc, g.cards!.pos) : null;
    return { strands, face, cards };
  }

  /** a grow come from the worker: shown at once (the window's; a first grow; hair not shown), or its meshes made,
   *  carried and placed now and their buffers sent ahead over the next frames (pumpStage), shown when all are on the
   *  GPU. A newer grow in the meantime takes the place of the one being sent */
  private stage(g: Grown): void {
    // (a scalp map sent with the grow this one replaces: the worker sends none again for the same, so it comes along)
    const was = this.staged;
    if (was?.g.scalp.faces.length && !g.scalp.faces.length) g.scalp.faces = was.g.scalp.faces;
    this.dropStage();
    if (!this.stageTake || !this.placeThere || !this.grown || !this.group.visible) { this.take(g); return; }
    const m = this.make(g);
    this.carryOnto(m);
    if (this.placeThere && g.placed) this.placeOnto(m, g.placed);
    const list: Sent[] = [];
    for (const o of [m.strands, m.face, m.cards]) if (o) for (const a of Object.values(o.geometry.attributes)) {
      const key: Uploaded = (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data : a as THREE.BufferAttribute;
      if (!list.some((x) => x.key === key)) list.push({ attr: a, key, bytes: key.array.byteLength });
    }
    this.staged = { g, m, list, next: 0, waiting: new Set(), waited: 0, carried: this.carrySeq };
    if (!this.stager) {
      const geo = new THREE.BufferGeometry();
      geo.boundingSphere = new THREE.Sphere();
      this.stager = new THREE.Mesh(geo, STAGER_MATERIAL);
      this.stager.name = 'hair-stager';
      this.stager.frustumCulled = false;
    }
    this.group.add(this.stager);
  }
  /** a frame of the sending, just before the render (the figure's beforeRender, every frame, held or not): the batch
   *  sent last frame on the GPU, the next batch given as this frame's share allows; all of it there, the grow shown */
  pumpStage(): void {
    const s = this.staged, st = this.stager;
    if (!s || !st) return;
    if (s.waiting.size && ++s.waited < STAGE_WAIT) return;
    const geo = st.geometry;
    for (const k of Object.keys(geo.attributes)) geo.deleteAttribute(k);
    if (s.next >= s.list.length || s.waiting.size) { this.finishStage(); return; }
    let left = stageShare();
    if (left <= 0) return;
    s.waited = 0;
    while (s.next < s.list.length) {
      const { attr, key, bytes } = s.list[s.next];
      if (s.waiting.size && bytes > left) break;
      s.next++;
      left -= bytes;
      s.waiting.add(key);
      key.onUploadCallback = () => { s.waiting.delete(key); delete (key as { onUploadCallback?: unknown }).onUploadCallback; };
      geo.setAttribute(`a${s.next}`, attr);
    }
    stageLeft = Math.max(0, left);
  }
  /** the grow being sent shown (the rest of its buffers, if any, go up when it is drawn, as before) */
  private finishStage(): void {
    const s = this.staged;
    if (!s) return;
    this.staged = null;
    this.clearStager(s);
    this.swapIn(s.g, s.m, true, s.carried === this.carrySeq);
    this.onChange?.();
    this.grownNow();
  }
  /** a grow being sent dropped (a newer one came, or the hair is let go) */
  private dropStage(): void {
    const s = this.staged;
    if (!s) return;
    this.staged = null;
    this.clearStager(s);
    for (const o of [s.m.strands, s.m.face, s.m.cards]) o?.dispose();
  }
  private clearStager(s: Staged): void {
    for (const a of s.waiting) delete (a as { onUploadCallback?: unknown }).onUploadCallback;
    const st = this.stager;
    if (!st) return;
    // (its attributes let go before anything else: a geometry disposed with them would delete their buffers)
    for (const k of Object.keys(st.geometry.attributes)) st.geometry.deleteAttribute(k);
    this.group.remove(st);
  }

  /** a grow's meshes shown in place of the last, with its uniforms and the skin's paint; `staged`: placed already as
   *  it was sent ahead (stage, takePlaced), `carried`: and carried with the body as it is */
  private swapIn(g: Grown, n: HairMeshes, staged: boolean, carried: boolean): void {
    for (const m of [this.strands, this.face, this.cards]) if (m) { this.group.remove(m.mesh); m.dispose(); }
    this.strands = n.strands;
    this.face = n.face;
    this.cards = n.cards;
    for (const m of [this.strands, this.face, this.cards]) if (m) this.group.add(m.mesh);
    this.memo.turnVerts = null;
    if (this.face) this.face.mesh.visible = this.faceDrawn && !this.faceHidden;
    for (const m of [this.strands, this.cards]) if (m) m.mesh.visible = !this.headHidden;
    this.showLines();
    // his scalp map (its faces come only when they changed, grow.ts: none, the one on the GPU is the same), the noise at
    // its edge, the style's own look
    if (g.scalp.faces.length) this.scalpMap(g.scalp.size, g.scalp.faces);
    (this.shared.uScalpCentre.value as THREE.Vector3).set(...g.scalp.centre);
    this.shared.uShellLean.value = g.shell.lean;
    this.shared.uShellWaves.value = g.shell.waves;
    (this.shared.uCrown.value as THREE.Vector3).set(...g.shell.crown);
    this.shared.uEdgeNoise.value = g.scalp.edgeNoise;
    if (g.style) {
      this.shared.uSoftness.value = g.style.softness;
      this.look.look.value.set(g.style.roughness, g.style.softness, 0.5, 0.75);
      this.shared.uSwingHold.value = g.style.hold;
      this.styleRough = g.style.roughness;
      this.roughen();
    }
    this.status = {
      ...this.status, growMs: g.ms, strands: g.strands?.count ?? 0, face: g.face?.count ?? 0, cardTris: (g.cards?.index.length ?? 0) / 3,
      style: g.style?.name ?? null, error: null, keep: g.keep,
    };
    this.grown = g;
    const b = g.brows, p = this.paint;
    (p.uBrowA.value as THREE.Vector4).set(b.a[0], b.a[1], b.a[2], b.a[3]);
    (p.uBrowB.value as THREE.Vector4).set(b.b[0], b.b[1], b.b[2], b.b[3]);
    (p.uBrowC.value as THREE.Vector4).set(b.c[0], b.c[1], b.c[2], b.c[3]);
    p.uBrowH.value = b.h;
    p.uBrowY.value = b.y;
    p.uBrowRelax.value = b.relax;
    p.uBrowUp.value = b.up;
    p.uStrandsOn.value = g.strands || g.face ? 1 : 0;
    // (a style grown without its short hair's strands, as cards or the scalp map alone: the skin under them carries the
    // hair's tone, as his head material does under his stand-in cards (HairSystem.selectLod: uStandIn). Without it a
    // buzz cut's stand-ins at the close level are tufts on bare skin, a chequerboard)
    p.uStandIn.value = g.style && !g.strands ? 1 : 0;
    p.uHairPaint.value = this.paintOn ? 1 : 0;
    if (!carried) this.carry();
    this.repaintFor(g);
    if (staged) return;
    // (grown in the worker placed there, on what it was given last: drawn as it came)
    if (this.placeThere) { if (g.placed) this.takePlaced(g.placed); }
    else if (this.renderPos) this.fit(this.renderPos);
  }
  /** the paint made again for a grow taken, but not when it would come out the same: the body's geometry and its paint
   *  arrays as they were, and the grow's combing and edits the same as the last painted (a level's grow of the same
   *  style: the same field) */
  private repaintFor(g: Grown): void {
    const b = this.body(), last = this.painted;
    const same = (x: Float32Array | undefined, y: Float32Array | undefined) => x === y || (!!x && !!y && x.length === y.length && x.every((v, i) => v === y[i]));
    if (last && b && last.body === b && last.at === b.attributes.aHair?.array && same(last.comb, g.comb) && same(last.edit, g.edit)) return;
    this.repaint();
  }
  /** what the paint was last made from (repaint) */
  private painted: { body: THREE.BufferGeometry; at: THREE.TypedArray; comb: Float32Array | undefined; edit: Float32Array | undefined } | null = null;

  /** his scalp map's six faces (`data`, one after another, each n² RGBA8) into the cube the hair and the paint draw
   *  from: the cube made by an earlier grow written again where it is (texSubImage2D into its storage, not a new
   *  texture), one of another size made anew */
  private scalpMap(n: number, data: Uint8Array): void {
    const face = (i: number) => data.subarray(i * n * n * 4, (i + 1) * n * n * 4);
    const own = this.scalpCube, was = this.shared.uScalpMap.value as THREE.CubeTexture;
    if (own && was === own && (own.image as THREE.DataTexture[])[0].image.width === n) {
      (own.image as THREE.DataTexture[]).forEach((t, i) => { t.image.data = face(i); });
      own.needsUpdate = true;
      return;
    }
    const faces = Array.from({ length: 6 }, (_, i) => {
      const t = new THREE.DataTexture(face(i), n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.needsUpdate = true;
      return t;
    });
    const cube = new THREE.CubeTexture(faces as unknown as HTMLImageElement[]);
    cube.format = THREE.RGBAFormat;
    cube.type = THREE.UnsignedByteType;
    cube.minFilter = cube.magFilter = THREE.LinearFilter;
    cube.generateMipmaps = false;
    cube.colorSpace = THREE.NoColorSpace;
    cube.needsUpdate = true;
    was.dispose();
    this.shared.uScalpMap.value = this.scalpCube = cube;
  }
  private scalpCube: THREE.CubeTexture | null = null;

  /** the paint's attributes on the body: each render vertex's rest place on the hair's head (w: on the head), and the
   *  grown style's combing and edits there (after a new style, or a new body topology) */
  repaint(): void {
    const g = this.body(), j = this.json, bp = this.basePos, src = this.renderSrc;
    if (!g || !j || !bp || !src || !g.attributes.aHair) return;
    // (made anew and handed to the figure, which keeps one copy of each alike: the places on the head are the pack's,
    // everyone's the same; a combing and edits grown alike are shared too)
    const count = g.attributes.aHair.count;
    const at = new Float32Array(4 * count), comb = new Float32Array(3 * count), edit = new Float32Array(4 * count);
    const n = Math.min(src.length, at.length / 4), h = [0, 0, 0];
    const gc = this.grown?.comb, ge = this.grown?.edit;
    for (let r = 0; r < n; r++) {
      const v = src[r];
      toHead(j, bp[v * 3], bp[v * 3 + 1], bp[v * 3 + 2], h);
      // (on the head as his is: his head mesh, which his scalp map paints, ends at y -0.17; faded out above that)
      const on = h[1] < 0.3 && Math.abs(h[0]) < 0.2 && Math.abs(h[2]) < 0.2 ? Math.min(1, Math.max(0, (h[1] + 0.172) / 0.015)) : 0;
      at[r * 4] = h[0]; at[r * 4 + 1] = h[1]; at[r * 4 + 2] = h[2]; at[r * 4 + 3] = on;
      for (let a = 0; a < 3; a++) comb[r * 3 + a] = gc ? gc[v * 3 + a] : a === 1 ? -1 : 0;
      for (let a = 0; a < 4; a++) edit[r * 4 + a] = ge ? ge[v * 4 + a] : 0;
    }
    this.channel('aHair', at);
    this.channel('aHairComb', comb);
    this.channel('aHairEdit', edit);
    this.painted = { body: g, at: g.attributes.aHair.array, comb: gc, edit: ge };
    this.onChange?.();
  }

  /** the paint on or off (with the hair shown or not) */
  setPaint(on: boolean): void {
    this.paintOn = on;
    this.paint.uHairPaint.value = on && this.grown ? 1 : 0;
  }

  /** onto the character baked last (its render positions) */
  fit(renderPos: Float32Array): void {
    this.renderPos = renderPos;
    if (this.placeThere) { this.placeDirty |= 1; this.schedulePlace(); return; }
    const pc = this.pc;
    if (!pc) return;
    const t0 = performance.now();
    const bound = [this.strands, this.face, this.bodyMesh].filter((s): s is StrandMesh => !!s);
    const sets: PlaceSet[] = bound.map((s) => ({ bind: s.grown.bind, rnd: s.grown.rnd, root: s.broot.array as Float32Array, rot: s.brot.array as Float32Array, keep: s.keep,
      kind: s === this.bodyMesh ? 'body' : s === this.face ? 'face' : 'head' }));
    const c = this.cards;
    const p = placeHair(pc, this.memo, renderPos, sets,
      c ? { pos: c.grown.pos, nrm: c.grown.nrm, tan: c.grown.tan, rest: c.grown.rest, outPos: c.pos.array as Float32Array, outNrm: c.nrm.array as Int8Array, outTan: c.tan.array as Int8Array } : null,
      this.clothes, this.hat, (s) => {
        const m = bound[sets.indexOf(s)];
        m.keep = s.keep;
        m.broot.needsUpdate = m.brot.needsUpdate = true;
        m.bound(SET_REACH[s.kind]);
      });
    this.shared.uBScale.value = p.bScale;
    if (p.rest) this.status = { ...this.status, ...p.rest };
    this.status = { ...this.status, hat: p.hat };
    if (c) {
      c.pos.needsUpdate = c.nrm.needsUpdate = c.tan.needsUpdate = true;
      c.geometry.computeBoundingSphere();
      // (and the swing's and the wind's reach past the cards as placed)
      if (c.geometry.boundingSphere) c.geometry.boundingSphere.radius += 0.15;
    }
    this.status = { ...this.status, fitMs: performance.now() - t0 };
    this.onChange?.();
  }

  /** the clothes worn (the Wardrobe's fit at rest) or none: the hair placed again, resting on them */
  setClothes<G extends ShellGarment>(garments: readonly G[] | null, pushOf?: (g: G) => number): void {
    // (each with how far it is drawn standing off its fit: view.ts garmentPush, the level's and the layer's; the cards
    // lie on it as drawn)
    const push = garments && pushOf && HAIR_BODY.push ? garments.map(pushOf) : null;
    if (garments === this.clothesIn && String(push) === String(this.clothesPush)) return;
    if (!garments?.length && !this.clothes?.length) return;
    this.clothesIn = garments;
    this.clothesPush = push;
    this.clothes = garments && push?.some((x) => x !== 0) ? garments.map((g, i) => ({ manifest: g.manifest, positions: g.positions, index: g.index, tucked: g.tucked, push: push[i] })) : garments;
    if (this.placeThere) { this.placeDirty |= 2; this.schedulePlace(); return; }
    if (this.renderPos) this.fit(this.renderPos);
  }

  /** the hat worn (its inside, from the Wardrobe's fit: wardrobe_hat_volume) or none: the hair placed again under it */
  setHat(vol: HatVolume | null): void {
    if (vol === this.hat) return;
    this.hat = vol;
    if (this.placeThere) { this.placeDirty |= 4; this.schedulePlace(); return; }
    if (this.renderPos) this.fit(this.renderPos);
  }

  /** the expressions' lists and the drag's slopes onto the hair (after a carry, a live set, or a new style) */
  carry(): void {
    const of = this.renderOf;
    if (!of) return;
    this.carrySeq++;
    const g = this.body(), at = (k: string) => (g?.attributes[k]?.array as Float32Array | undefined) ?? null;
    this.carryOnto({ strands: this.strands, face: this.face, cards: this.cards });
    this.bodyMesh?.carry(of, at('aExpr'), at('aEye'), at('aSeal'));
    this.liveSlopes(at('liveUp'), at('liveDown'));
    this.onChange?.();
  }
  /** the expressions' lists and the drag's slopes onto a grow's meshes */
  private carryOnto(on: HairMeshes): void {
    const of = this.renderOf;
    if (!of) return;
    const g = this.body(), at = (k: string) => (g?.attributes[k]?.array as Float32Array | undefined) ?? null;
    for (const s of [on.strands, on.face]) s?.carry(of, at('aExpr'), at('aEye'), at('aSeal'));
    on.cards?.carry(at('liveUp'), at('liveDown'));
  }

  /** the drag's slopes for the strands: a texture 1024 wide, the up slopes' rows then the down's (by render vertex) */
  private liveSlopes(up: Float32Array | null, down: Float32Array | null): void {
    if (!up || !down) return;
    const n = up.length / 3, rows = Math.max(1, Math.ceil(n / 1024));
    let t = this.shared.uLiveTex.value as THREE.DataTexture;
    // (no live set's slopes, as everyone off the live cloth: the one texture of zeros of that size, shared)
    let flat = true;
    for (let i = 0; i < up.length && flat; i++) if (up[i] !== 0 || down[i] !== 0) flat = false;
    if (flat) {
      let z = zeroLive.get(rows);
      if (!z) { z = new THREE.DataTexture(new Float32Array(1024 * rows * 2 * 4), 1024, rows * 2, THREE.RGBAFormat, THREE.FloatType); z.minFilter = z.magFilter = THREE.NearestFilter; z.needsUpdate = true; zeroLive.set(rows, z); }
      if (t !== z) { if (!isZeroLive(t)) t.dispose(); this.shared.uLiveTex.value = z; this.shared.uLiveRows.value = rows; }
      return;
    }
    if (t.image.height !== rows * 2 || isZeroLive(t)) {
      if (!isZeroLive(t)) t.dispose();
      t = new THREE.DataTexture(new Float32Array(1024 * rows * 2 * 4), 1024, rows * 2, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      this.shared.uLiveTex.value = t;
      this.shared.uLiveRows.value = rows;
    }
    const d = t.image.data as Float32Array, off = 1024 * rows * 4;
    for (let v = 0; v < n; v++) {
      d[v * 4] = up[v * 3]; d[v * 4 + 1] = up[v * 3 + 1]; d[v * 4 + 2] = up[v * 3 + 2];
      d[off + v * 4] = down[v * 3]; d[off + v * 4 + 1] = down[v * 3 + 1]; d[off + v * 4 + 2] = down[v * 3 + 2];
    }
    t.needsUpdate = true;
  }

  /** the hair's colour (melanin, redness, grey: his HairColor), and the parts' own (beard, moustache, brows, sideburns;
   *  null: the hair's) */
  setColour(c: HairColor, parts: (HairColor | null)[] = []): void {
    this.colourOf = { c, parts };
    const dirty = (x: readonly number[]) => dirtRgb(wetRgb(x, this.wet), this.dirt, this.soil);
    const [r, g, b] = dirty(hairBaseColor(c));
    (this.shared.uHairBase.value as THREE.Vector3).set(r, g, b);
    this.shared.uGrey.value = c.grey;
    this.look.base.value.set(r, g, b);
    this.look.grey.value = c.grey;
    const pc = this.shared.uPartColor.value as THREE.Vector4[];
    for (let i = 0; i < pc.length; i++) {
      const own = parts[i];
      if (own) { const [pr, pg, pb] = dirty(hairBaseColor(own)); pc[i].set(pr, pg, pb, 1); } else pc[i].set(0, 0, 0, 0);
    }
    // the painted brows: their own colour, or the hair's a shade darker without its grey (as his: fair hair usually has
    // darker brows), as it looks on skin
    const bc = parts[2] ?? { melanin: Math.min(1, c.melanin * 0.75 + 0.3), redness: c.redness, grey: 0 };
    const [br, bg, bb] = hairBaseColor({ ...bc, grey: 0 });
    (this.paint.uBrowColor.value as THREE.Vector3).set(Math.pow(br, 0.7) * 0.7, Math.pow(bg, 0.7) * 0.7, Math.pow(bb, 0.7) * 0.7);
    this.onChange?.();
  }

  /** the stage's lights for his shading (world directions toward each light; linear colours), his three: the key, the
   *  fill, the rim (the sun alone in daylight: the others dark), and the sky's and the ground's ambient */
  setLights(dirs: THREE.Vector3[], colours: THREE.Color[], sky: THREE.Color, ground: THREE.Color): void {
    const d = this.shared.uLightDir.value as THREE.Vector3[], c = this.shared.uLightColor.value as THREE.Vector3[];
    for (let i = 0; i < d.length; i++) {
      if (dirs[i]) d[i].copy(dirs[i]).normalize(); else d[i].set(0, 1, 0);
      if (colours[i]) c[i].set(colours[i].r, colours[i].g, colours[i].b); else c[i].set(0, 0, 0);
    }
    (this.shared.uSkyColor.value as THREE.Vector3).set(sky.r, sky.g, sky.b);
    (this.shared.uGroundColor.value as THREE.Vector3).set(ground.r, ground.g, ground.b);
  }

  /** the face's strands drawn or not (hair/lod.ts: beyond the close level the face's hair is grown for the skin's
   *  paint, its brows' and beard's tint, and drawn no more) */
  setFaceDrawn(on: boolean): void {
    if (on === this.faceDrawn) return;
    this.faceDrawn = on;
    if (this.face) this.face.mesh.visible = on && !this.faceHidden;
    this.onChange?.();
  }
  private faceDrawn = true;

  /** the skin the hairline's points are put on (hairlineNodes.ts): the body's geometry, its places now and each render
   *  vertex's place on the hair's head (aHair, repaint) */
  skin(): THREE.BufferGeometry | null { return this.body(); }
  /** his scalp on this head, before a character's own (grow.ts init: the ears' zone at hm08's ears); null before the
   *  hair's files are in */
  scalpBase(): ScalpConfig | null {
    const j = this.json;
    if (!j) return null;
    const sc = cloneScalpConfig(DEFAULT_SCALP);
    sc.ears = { ...sc.ears, y: j.scalp.ears.y, z: j.scalp.ears.z };
    return sc;
  }

  /** the hairline's view on the skin while it is edited (HairPanel's Hairline tab; his HairSystem.overlay and his
   *  "Show hair while editing"): `zone` paints where the head's hair grows and its outline (paint.ts), `hideHair` takes
   *  the head's strands and cards away meanwhile (the face's stay) */
  setHairlineView(zone: boolean, hideHair: boolean): void {
    this.setEditView(zone ? 1 : 0, hideHair, false);
  }
  /** the view while an outline is edited on the head or the face (his HairSystem.overlay and hairVisible, his "Show hair
   *  while editing"): `overlay` 1 the head's hair's zone and outline, 2 the face's hair's zone (paint.ts); the head's
   *  strands and cards, and the face's strands, hidden or not meanwhile */
  setEditView(overlay: 0 | 1 | 2, hideHead: boolean, hideFace: boolean): void {
    this.paint.uHairOverlay.value = overlay;
    this.headHidden = hideHead;
    this.faceHidden = hideFace;
    for (const m of [this.strands, this.cards]) if (m) m.mesh.visible = !hideHead;
    if (this.face) this.face.mesh.visible = this.faceDrawn && !hideFace;
    this.onChange?.();
  }
  private headHidden = false;
  private faceHidden = false;

  /** whether a part's strands are drawn: the lashes as strands replace the face's lash cards */
  get hasLashes(): boolean {
    const f = this.face?.grown;
    if (!f || !this.faceDrawn) return false;
    for (let i = 0; i < f.count; i++) if (f.rnd[i * 4 + 3] > 4.5) return true;
    return false;
  }

  /** the body's hair (null: none): its strands from the follicles at once (a few ms), put on the body baked last */
  setBody(order: BodyHairOrder | null): void {
    this.bodyOrder = order;
    this.buildBody();
  }
  /** a garment's cover over the body (a base vertex's, 0..1; the built-in base layer's field), or none: no body hair
   *  grows under it */
  setBodyCover(cover: Float32Array | null): void {
    if (cover === this.bodyCover) return;
    this.bodyCover = cover;
    this.buildBody();
  }
  private buildBody(): void {
    if (!this.bodyField || !this.bodyPool) return;
    if (this.bodyMesh) { this.bodyGroup.remove(this.bodyMesh.mesh); this.bodyMesh.dispose(); this.bodyMesh = null; }
    const t0 = performance.now();
    const g = this.bodyOrder ? growBody(this.bodyField, this.bodyPool, this.bodyOrder, this.bodyCover) : null;
    this.memo.turnVerts = null;
    if (g) {
      const m = (this.bodyMesh = new StrandMesh(g, strandMaterial(this.shared, true, this.expr, this.exprGlsl, this.live, this.bodyOwn), true));
      m.mesh.name = 'hair-body-strands';
      m.mesh.renderOrder = 0.55;
      this.bodyGroup.add(m.mesh);
      // (the parts' flags are the grown ones; their own greys, set with the colour)
      this.greyBody();
    }
    this.status = { ...this.status, body: g?.count ?? 0, bodyMs: performance.now() - t0 };
    if (g) { this.carry(); if (this.renderPos) this.fit(this.renderPos); }
    this.onChange?.();
  }

  /** the body hair's colour: its terminal hair's, and the vellus's (fairer: less pigment in a finer hair) */
  setBodyColour(c: HairColor): void {
    this.bodyColourOf = c;
    const pc = this.bodyOwn.uPartColor.value as THREE.Vector4[];
    const [r, g, b] = wetRgb(hairBaseColor({ ...c, grey: 0 }), this.wet);
    for (let i = 0; i < 3; i++) pc[i].set(r, g, b, 1);
    const [vr, vg, vb] = wetRgb(hairBaseColor({ melanin: c.melanin * 0.6, redness: c.redness, grey: 0 }), this.wet);
    pc[3].set(vr, vg, vb, 1);
    this.bodyGrey = c.grey;
    this.greyBody();
    this.onChange?.();
  }
  private greyBody(): void {
    const f = this.bodyOwn.uPartFlags.value as THREE.Vector4[];
    for (let i = 0; i < 3; i++) f[i].z = this.bodyGrey;
    f[3].z = this.bodyGrey * 0.5;
  }

  // ---- gravity, wind, the views, shine and dye

  /** a frame: "down" follows the head (his spring), the wind's clock runs. `head` the head's turn now (from rest),
   *  `fitted` its turn when the cards were last fitted (their frame); `turn` how far the head has turned on the
   *  shoulders since then (radians, + to its left: figure.ts neckYaw). True while the hair still moves */
  update(dt: number, head: THREE.Quaternion, fitted: THREE.Quaternion, turnNow = 0): boolean {
    const u = this.shared, turn = HAIR_BODY.turn ? turnNow : 0;
    (u.uHeadRot.value as THREE.Matrix3).setFromMatrix4(_m4.makeRotationFromQuaternion(fitted));
    // the cards hang as the last fit left them: it warped them onto the body as it was then, the shoulders included,
    // so hair that hangs from a tipped head already falls to them. Gravity turns them from there: from where down was
    // in his head space at the fit (the room's down turned back by the head's turn then) to where it is now
    const ref = _r.set(0, -1, 0).applyQuaternion(_q.copy(fitted).invert());
    const target = this.gravity ? _v.set(0, -1, 0).applyQuaternion(_q.copy(head).invert()) : _v.copy(ref);
    const RATE = 9, DAMP = 0.5, step = 1 / 120;
    let left = Math.min(dt, 0.25);
    const h = this.hang, vel = this.hangVel;
    // (the head's turn on the shoulders, his HairSystem's: hair that rests on them, and hair from the neck, stays with
    // them, turned back round the neck by the turn in his swing shader (uTurn.x; 14 Dec 2026: the crowd's heads turn
    // 3.6 degrees on the chest, 7 at the 95th, and the hair that lay on the shoulders went into them with the head);
    // loose hair follows the turn as a damped spring, his rate and damping, trailing it by uTurn.y. Hair that does not
    // answer to gravity goes with the head)
    if (!this.gravity) { this.turnFollowed = turn; this.turnSpeed = 0; }
    while (left > 1e-6) {
      const s = Math.min(step, left);
      left -= s;
      _a.copy(target).sub(h).multiplyScalar(RATE * RATE).addScaledVector(vel, -2 * DAMP * RATE);
      vel.addScaledVector(_a, s);
      h.addScaledVector(vel, s).normalize();
      vel.addScaledVector(h, -vel.dot(h));
      this.turnSpeed += ((turn - this.turnFollowed) * RATE * RATE - this.turnSpeed * 2 * DAMP * RATE) * s;
      this.turnFollowed += this.turnSpeed * s;
    }
    if (Math.abs(turn - this.turnFollowed) < 1e-4 && Math.abs(this.turnSpeed) < 1e-3) { this.turnFollowed = turn; this.turnSpeed = 0; }
    (u.uTurn.value as THREE.Vector2).set(turn, Math.max(-TRAIL_MOST, Math.min(TRAIL_MOST, turn - this.turnFollowed)));
    const moving = h.distanceToSquared(target) > 1e-8 || vel.lengthSq() > 1e-8 || turn !== this.turnFollowed;
    if (!moving) { h.copy(target); vel.set(0, 0, 0); }
    (u.uHang.value as THREE.Vector3).copy(h);
    const axis = _c.crossVectors(ref, h);
    const sin = axis.length(), angle = Math.atan2(sin, ref.dot(h));
    if (sin > 1e-6) axis.divideScalar(sin); else axis.set(1, 0, 0);
    (u.uSwing.value as THREE.Vector4).set(axis.x, axis.y, axis.z, angle > 1e-4 ? angle : 0);
    u.uSwingFree.value = supportLost(angle);
    // the wind (his HairSystem.update): its clock runs at its speed, so a change of speed never makes the hair jump.
    // His speed s blew the cards by s^0.75 along (0.004, 0, 0.0025) in his head space, a light breeze (3.5 m/s,
    // liveCloth.ts BREEZE) at s = 1: the same push for the same metres a second, now the way the air really goes, turned
    // into his head space by the head's turn now (Kobina, 7 Dec 2026: one wind; how it moves the hair stays his)
    const mps = this.air.length(), blow = mps / BREEZE;
    this.windClock += Math.min(0.1, dt) * Math.pow(blow, 4 / 3);
    u.uTime.value = this.windClock;
    const w = u.uWind.value as THREE.Vector3;
    if (mps > 0) w.copy(this.air).applyQuaternion(_q.copy(head).invert()).multiplyScalar(HAIR_PUSH / BREEZE);
    else w.set(0, 0, 0);
    return moving || mps > 0;
  }

  /** the hair's view (HAIR_VIEWS: his debug's): 0 beauty, 8 the cards view */
  setView(v: number): void {
    this.view = v;
    this.shared.uDebug.value = v;
    if (this.cardMat) {
      this.cardMat.polygonOffset = v === CARDS_VIEW;
      this.cardMat.polygonOffsetFactor = this.cardMat.polygonOffsetUnits = v === CARDS_VIEW ? 1 : 0;
      this.cardMat.alphaToCoverage = v !== CARDS_VIEW;
      this.cardMat.needsUpdate = true;
    }
    this.showLines();
    this.onChange?.();
  }
  get hairView(): number { return this.view; }
  private showLines(): void {
    const c = this.cards;
    if (!c || !this.cardLines) return;
    const wire = c.lines(this.cardLines);
    if (this.view === CARDS_VIEW) { if (!wire.parent) this.group.add(wire); } else if (wire.parent) wire.parent.remove(wire);
  }

  /** the shine (his Look › Shine: roughness 0.55 − 0.37 shine; none: the style's own) */
  setShine(shine: number | null): void {
    this.shine = shine;
    this.roughen();
    this.onChange?.();
  }
  /** the hair wet, 0..1 (src/human/wet.ts WetSim.hairShare): darker (the water between the fibres scatters less of
   *  the light back: the dark channels darken most, as a wet cloth's) and shinier (a film over it, the strands
   *  together) */
  setWet(w: number): void {
    w = Math.min(1, Math.max(0, w));
    if (Math.abs(w - this.wet) < 0.002) return;
    this.wet = w;
    if (this.colourOf) this.setColour(this.colourOf.c, this.colourOf.parts);
    if (this.bodyColourOf) this.setBodyColour(this.bodyColourOf);
    this.roughen();
    this.onChange?.();
  }
  private wet = 0;
  /** how dirty the hair is (0..1: the soil's dust over its strands, dulled), and the soil's colour (dirt.ts) */
  setDirt(k: number, soil: readonly number[]): void {
    k = Math.min(1, Math.max(0, k));
    if (Math.abs(k - this.dirt) < 0.002 && (k === 0 || soil.every((x, i) => x === this.soil[i]))) return;
    this.dirt = k;
    this.soil = [...soil];
    if (this.colourOf) this.setColour(this.colourOf.c, this.colourOf.parts);
    this.roughen();
    this.onChange?.();
  }
  private dirt = 0;
  private soil: number[] = [0, 0, 0];
  private colourOf: { c: HairColor; parts: (HairColor | null)[] } | null = null;
  private bodyColourOf: HairColor | null = null;
  private roughen(): void {
    const r = (this.shine === null ? this.styleRough : Math.max(0.05, 0.55 - 0.37 * this.shine)) * (1 - 0.5 * this.wet) + 0.3 * this.dirt * (1 - this.wet);
    this.shared.uHairRoughness.value = r;
    this.look.look.value.x = r;
  }
  private styleRough = 0.32;
  private shine: number | null = null;

  /** how much the hair darkens the skin under it, 0..1 (the paint's tone and follicles: paint.ts) */
  setScalpShade(v: number): void {
    if (this.shared.uScalpShade.value === v) return;
    this.shared.uScalpShade.value = v;
    this.onChange?.();
  }

  /** the dye (his HairSystem.setDye): none, the tips, the top or all of it, in a colour, reaching so far */
  setDye(d: { mode: 'none' | 'tips' | 'top' | 'all'; color: string; reach: number } | null): void {
    const v = this.shared.uDye.value as THREE.Vector4;
    const reach = Math.min(1, Math.max(0.05, d?.reach ?? 0.45));
    if (!d || d.mode === 'none') v.set(0, 0.5, -1, 0.12);
    else if (d.mode === 'tips') v.set(1, 1 - reach, -1, 0.12);
    else if (d.mode === 'top') v.set(1, -1, CROWN_Y + 0.012 - 0.13 * reach, 0.12);
    else v.set(1, -1, -1, 0.12);
    if (d) (this.shared.uDyeColor.value as THREE.Vector3).set(...dyeBaseColor(d.color));
    this.onChange?.();
  }

  dispose(): void {
    this.dropStage();
    this.stager?.geometry.dispose();
    this.cardLines?.dispose();
    for (const m of [this.strands, this.face, this.cards, this.bodyMesh]) m?.dispose();
    this.worker?.terminate();
    this.cardMat?.dispose();
    this.cardDepth?.dispose();
    // (the atlas is the pack's, everyone's: hairFilesOf)
    if (!isZeroLive(this.shared.uLiveTex.value as THREE.Texture)) (this.shared.uLiveTex.value as THREE.Texture).dispose();
    (this.shared.uScalpMap.value as THREE.Texture).dispose();
  }
}
