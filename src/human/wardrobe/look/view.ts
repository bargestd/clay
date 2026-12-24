// The outfit drawn on the stage (I1, I2): a mesh a garment in the stage's `garments` group, its materials by the
// manifest's triangle ranges (its level's groups), each tinted by its slot's colour. They follow the stage's look (the
// skin look draws them as authored and tinted, clay draws them in clay, normal in normals) and the pose (the wardrobe
// worker poses them with the body: driver.ts).
//
// The overlays (I2) are the fit's own numbers: the strain a triangle (§14: warn past 0.25, fail past 0.5), drawn as a
// heat-map over the garment; the vertices inside the skin (the fit's signed distance below 0), drawn as dots over
// everything; the rigid groups, each in a colour of its own over the cloth's grey; and the body's triangles the
// outfit hides, drawn tinted on the body with the garments see-through over them.
import * as THREE from 'three';
import { retireTexture } from '../retire';
import { MAP_LEVELS } from '../mapLevels';
import { PictureLoader } from '../../pictures';
import type { GarmentArt, GarmentColours } from '../../contract';
import type { FittedGarment, SkinnedGarment } from '../runtime/fitter';
import { garmentSkin, isSkinned, rigidSkin, skinMesh, type StreetPalette, FullPalette, garmentSkin8, patchSkin8, putSkin, rigidSkin8, setSkin8, skin8Depth, type GpuPalette } from '../../gpuSkin';
import type { GarmentDetail, RGB } from '../format/types';
import type { HumanFigure, Look } from '../../figure';
import { GARMENTS_URL } from './library';
import { ZONE_KEYS, artTexture, artUniforms, patchArt, setArt, zonesOf, type ArtUniforms } from './paint';
import { blockPlaces, colourUniforms, patchColours, setBlocks, setPalette, type ColourUniforms } from './recolour';
import { colourBlockSlot, type ColourBlock } from '../bespoke/recipe';
import { buttonTone } from '../bespoke/parts';
/** two colours the same to a 255th */
const sameRgb = (a: readonly number[], b: readonly number[]) => a.every((x, k) => Math.abs(x - b[k]) < 0.004);
import { fabricIndex, fabricIndexNow, fabricOfKey, insteadOf, paletteOf, tileOf } from './fabrics';
import { FABRICS_URL, atlasReady, detailIslandsOn, detailTexture, detailUniforms, dropAtlas, foldRings, patchDetail, setDetail, setFolds, takeAtlas, type DetailUniforms } from './detail';
import { patchWrinkles, wrinkleField, wrinkleLambda, wrinkleRest, wrinkleUniforms, type WrinkleRest, type WrinkleUniforms } from './wrinkles';
import type { PosedGarment } from '../runtime/protocol';
import { garmentDirtOrders, patchClothDirt, stainField, type DirtPrograms, type DirtUniforms } from '../../dirt';
import { garmentWetOrders, patchClothWet, type WetGrid } from '../../wet';
// (the loops below in wasm, accra-look, unless ?look=ts: lookWasm.ts)
import { LookGarment, PLACE_FOLDS, PLACE_SPHERE, PLACE_WRINKLE, lookFoldRings, lookInside, lookNum, lookOut, lookPlace, lookRs, lookTuck, loadLook } from './lookWasm';

/** how far a pose takes a garment out of the bounds of the pose it was last drawn in on the CPU (m): an arm raised from
 *  the side, a skirt kicked out; the sphere it is culled by while skinned on the GPU (gpuSkin) */
const GPU_REACH = 0.9;

/** a live cloth frame (the editor's live cloth, wardrobe/live.ts): each garment's positions and normals now, null for a
 *  garment it does not move */
/** (`wrinkle`: the garment's wrinkle field on the frame, worked out by the cloth's worker, liveWorker.ts) */
export type LiveFrame = ({ positions: Float32Array; normals: Float32Array; wrinkle?: Float32Array; wrinkleUvScale?: number } | null)[];
/** where the picture's ray meets a garment: its index in the fit, its UVs there, the point and the cloth's normal, and
 *  the same on the fitted rest */
export interface GarmentHit { i: number; uv: [number, number]; point: THREE.Vector3; normal: THREE.Vector3; rest: THREE.Vector3; restNormal: THREE.Vector3 }

export type GarmentColour = 'material' | 'strain' | 'rigid';
/** a worn garment's look from its outfit item: its tints by slot, its colour zones, its print, its fabric in place of
 *  its material's (the fabric picker's key, fabrics.ts) and its weave's scale */
export interface ItemLook { tint?: Record<string, RGB>; colours?: GarmentColours; art?: GarmentArt[]; fabric?: string; fabricScale?: number; fabricColours?: RGB[];
  /** the colour blocks drawn in place of the ones it was made with (Make's, as edited: each in its own tint unless the
   *  outfit tints its slot) */
  blocks?: ColourBlock[] }
export interface Overlays { colour: GarmentColour; dots: boolean; hidden: boolean }
export const OVERLAYS0: Overlays = { colour: 'material', dots: false, hidden: false };

const CLAY = 0xb9b1a6;
const WARN = 0.25, FAIL = 0.5;
/** the rigid groups' colours (a group's id picks one; the cloth is grey) */
const RIGID = [0x4e79a7, 0xf28e2b, 0x59a14f, 0xb07aa1, 0x76b7b2, 0xedc948, 0xff9da7, 0x9c755f];

interface Drawn {
  g: FittedGarment;
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mats: THREE.MeshStandardMaterial[];
  /** the sphere it is culled by while skinned on the GPU (gpuSkin) */
  reach?: THREE.Sphere;
  /** the fitted rest (the pose comes back to it) */
  rest: { positions: Float32Array; normals: Float32Array };
  /** its stand-off (the shader's uLevelPush: GarmentView.pushOf) */
  push: { value: number };
  dots: THREE.Points | null;
  /** the render vertices inside the skin */
  inside: ArrayLike<number>;
  /** its numbers in accra-look (lookWasm.ts: its folds, its rest's bends, sphere and lowest point, its wrinkles' rest),
   *  null when drawn by the TypeScript (?look=ts, or made before the module was in) */
  rs: LookGarment | null;
  /** its fold regions (detail.ts foldRings' count: `rings` by the TypeScript, its LookGarment's by the Rust) */
  regions: number;
  /** its colour zones a render vertex (paint.ts), made when first wanted */
  zones: Uint8Array | null;
  /** its prints' uniforms (shared by its materials) */
  art: ArtUniforms;
  /** its colours past its tint a material (recolour.ts): its colour blocks (the main cloth's) and its fabric's palette */
  colours: ColourUniforms[];
  /** a made garment's detail (Bespoke P3.3): its uniforms, its atlas's source, its fold regions' rings */
  detail: DetailUniforms;
  detailFrom: GarmentDetail | null;
  /** where its atlas comes from: a packed file (shared by every view that draws it, detail.ts takeAtlas) or the bytes
   *  the Make section holds; taken while the level draws the detail (below 3), let go above it */
  atlasFrom: string | { rgba: Uint8Array; size: [number, number] } | null;
  rings: number[][][];
  /** its wrinkles (wrinkles.ts): their uniforms, the fitted triangles they are measured against (made when first
   *  wanted), the strength, and whether the field is zero (the garment at its rest) */
  wr: WrinkleUniforms;
  wrRest: WrinkleRest | null;
  /** its UVs' metres a unit as its wrinkles' rest in accra-look has them (WrinkleRest.uvScale) */
  wrScale: number;
  wrinkles: number;
  wrZero: boolean;
  /** its live cloth's pins as dots (the Physics tab's): the render vertices, and the points drawn */
  pinAt: Uint32Array | null;
  pinDots: THREE.Points | null;
  /** the body's wet orders its own were made from (the stage's wetStamp; -1 none yet: never wet) */
  wetStamp: number;
  /** the body's dirt orders its own were made from (the stage's dirtStamp; -1 none yet: never dirty), the stains its
   *  fields are of, and each vertex's facing turned outward (1 or -1) */
  dirtStamp: number;
  stainStamp: number;
  flip: Int8Array | null;
}

/** a garment's material wet (src/human/wet.ts patchClothWet), after its other patches: its orders the `aWet`
 *  attribute, its rest the print's (patchArt's `vArtPos`) */
function patchWet(mat: THREE.MeshStandardMaterial, u: () => { value: THREE.Vector4 }): void {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  // (the stage's uniform when it is compiled: another stage's canvas is another renderer, which compiles it again)
  mat.onBeforeCompile = (sh, r) => { before.call(mat, sh, r); patchClothWet(sh, { uWet: u() }, 'attribute'); };
  mat.customProgramCacheKey = () => `${key}-wet1`;
}

/** a garment's material dirty (src/human/dirt.ts patchClothDirt), after its wet: its orders and its stains' fields the
 *  `aDirt` and `aStain` attributes */
function patchDirt(mat: THREE.MeshStandardMaterial, u: () => DirtUniforms, programs: DirtPrograms): void {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { before.call(mat, sh, r); patchClothDirt(sh, { ...u() }, 'attribute'); };
  mat.customProgramCacheKey = () => `${key}-dirt1`;
  programs.add(mat);
}

/** how far a level's garments stand off along their normals (m, GARMENT_LEVELS' order): a coarse body's broad
 *  triangles reach from under the cloth to the skin left bare (a far chest's from the waist to the neck: only those
 *  covered all round are hidden) and came through the coarse cloth over them; a centimetre or two is nothing at the
 *  level's distance. The far level's 3 cm since its garments were made again by Kobina's remesh (items 3 and 4, 14 Dec
 *  2026): they hug the body now, and in a held pose 2 cm left the body through a woman's shorts and a slit in a man's
 *  trousers, which 3 cm cleared (the extra centimetre a fifth of a pixel at the level's 35 px) */
const LEVEL_PUSH = [0, 0, 0.004, 0.009, 0.03];
/** how much further a level's garment stands off for each garment it was fitted over (m, GARMENT_LEVELS' order;
 *  FittedGarment.under): a coarse level's broad triangles cut the chords of the cloth they were fitted over, and the
 *  one under came through them (14 Dec 2026: the chino shorts through an untucked check shirt at the near level, up to
 *  6 mm, and two women's skirt and trousers through their tanks, 6 and 8 mm; at the close level the gap the fit leaves
 *  holds). At the near level 8 mm cleared all three, at rest and held in a pose; at the middle 6 mm cleared two and the
 *  third at rest (in one held pose a few of the trousers' points stay out, ~1.5 cm, which 1.2 cm more would not clear
 *  either: a third of a pixel at that level). Kept that low for the chains: a chain rests over its clothes as drawn
 *  (jewel.ts dressedSkin), and over a collar stood 18 mm or more off it a cuban link found no rest at any of its sizes.
 *  The far level's is its own stand-off (no chains there): 3 cm with the remeshed levels, where a man's jeans'
 *  waistband showed through his tee at 2 (a sliver of it still at 4) */
const LAYER_PUSH = [0, 0, 0.008, 0.006, 0.03];
/** the street's ?levelpush= and ?layerpush= (near, middle, far, m): the two stand-offs set for the A/B of the street
 *  levels made again by Kobina's remesh (Adam at scale, items 3 and 4, 14 Dec 2026), before anyone is drawn */
export function setGarmentPush(level?: readonly number[], layer?: readonly number[]): void {
  level?.forEach((x, i) => { LEVEL_PUSH[2 + i] = x; });
  layer?.forEach((x, i) => { LAYER_PUSH[2 + i] = x; });
}
/** a garment's stand-off at a level: LEVEL_PUSH, and LAYER_PUSH for each garment it was fitted over (m) */
export const garmentPush = (level: number, g: Pick<FittedGarment, 'under'>): number => (LEVEL_PUSH[level] ?? 0) + (LAYER_PUSH[level] ?? 0) * (g.under ?? 0);

/** a garment's material on the full rig's eight bones a vertex when skinned there (gpuSkin.ts patchSkin8, ADAM_SKIN8) */
function patchSkin8Mat(mat: THREE.MeshStandardMaterial): void {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { before.call(mat, sh, r); patchSkin8(sh); };
  mat.customProgramCacheKey = () => `${key}-s8`;
}

/** a garment's material stood off its body by `u` along its normals (LEVEL_PUSH), before it is posed */
export function patchPush(mat: THREE.MeshStandardMaterial, u: { value: number }): void {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    sh.uniforms.uLevelPush = u;
    sh.vertexShader = `uniform float uLevelPush;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normalize(objectNormal) * uLevelPush;');
  };
  mat.customProgramCacheKey = () => `${key}-push1`;
}

/** a garment's pins as the Physics tab shows them: the live cloth's carried points, and those pinned by hand */
export interface PinLook { carried: Uint32Array | null; mine: Uint32Array | null }

/** a garment's wrinkles as the driver gives them: their strength (0 to 2) and its cloth's stiffness */
export interface WrinkleLook { wrinkles: number; stiffness: number }

/** strain as a colour: cool at 0, yellow at the warn, red at the fail and past */
function heat(s: number, out: number[], o: number): void {
  const u = Math.max(0, Math.min(1, Math.abs(s) / FAIL)), w = WARN / FAIL;
  let r: number, g: number, b: number;
  if (u < w) { const k = u / w; r = 0.32 + 0.63 * k; g = 0.52 + 0.36 * k; b = 0.82 - 0.62 * k; }
  else { const k = (u - w) / (1 - w); r = 0.95; g = 0.88 - 0.7 * k; b = 0.2 - 0.12 * k; }
  out[o] = r; out[o + 1] = g; out[o + 2] = b;
}

/** the fabric library's maps and the garments' own, one texture an image for every view that draws it, counted by the
 *  views that took it; a view draws a fabric's through clones of its own a repeat, which share its image and its one
 *  copy on the GPU (three keeps one a source and sampling, and lets it go with the last texture on it). 13 Dec 2026:
 *  each person's view loaded its own, a copy of every fabric it wore on the GPU a person. Let go SHARED_KEEP_MS after
 *  the last view lets go, so a person spawned again soon does not load it again */
interface SharedMap { t: THREE.Texture; users: number; waiting: Set<() => void>; bye: ReturnType<typeof setTimeout> | null }
const sharedMaps = new Map<string, SharedMap>();
/** the maps that did not load (a small copy the pack has not made: the full one drawn instead) */
const failedMaps = new Set<string>();
/** a fabric's copy a view level draws (px; 0: the map as made), tools/human/wardrobe/mapLevels.mjs's: from level 2 a
 *  person draws its fabrics through mips this small or smaller (lodcheck, 13 Dec 2026, the crowd held at each level's
 *  tallest: at L3 and L4 not a pixel changed at 128; at L2 32 pixels of a person at most at 128, so 256 there) */
const fabricPx = (level: number): number => (!MAP_LEVELS.on ? 0 : level >= 3 ? 128 : level === 2 ? 256 : 0);
const FABRIC_SIZES = [0, 256, 128];
// (decoded off the page and sent a few a frame: pictures.ts; three's TextureLoader where Quality.humanPictures is 0)
const mapLoader = new PictureLoader();
const SHARED_KEEP_MS = 8000;
/** the map at `url`, taken by one more view (`set` its settings when it is first made; `done` once its image is in,
 *  if it is not yet) */
function takeMap(url: string, set: (t: THREE.Texture) => void, done: () => void, failed?: () => void): THREE.Texture {
  let e = sharedMaps.get(url);
  if (!e) {
    const made: SharedMap = { t: null as unknown as THREE.Texture, users: 0, waiting: new Set(), bye: null };
    // (its takers told when it is in, or when it failed: a small copy that failed is drawn by its full map)
    const tell = () => { for (const w of [...made.waiting]) w(); made.waiting.clear(); };
    made.t = mapLoader.load(url, tell, undefined, () => { failedMaps.add(url); tell(); failed?.(); });
    set(made.t);
    sharedMaps.set(url, (e = made));
  }
  if (e.bye) { clearTimeout(e.bye); e.bye = null; }
  e.users++;
  if (!e.t.image) e.waiting.add(done);
  return e.t;
}
/** a view lets go of the map at `url` (its `done` no longer called) */
function dropMap(url: string, done: () => void): void {
  const e = sharedMaps.get(url);
  if (!e) return;
  e.waiting.delete(done);
  if (--e.users > 0) return;
  e.bye = setTimeout(() => { if (e.users > 0) return; sharedMaps.delete(url); retireTexture(e.t); }, SHARED_KEEP_MS);
}

export class GarmentView {
  private drawn: Drawn[] = [];
  private look: Look = 'skin';
  private over: Overlays = OVERLAYS0;
  private looks: ItemLook[] = [];
  private readonly prints = new Map<string, THREE.Texture>();
  /** the shared maps this view took (takeMap), and its own clones of them, a repeat each */
  private readonly maps = new Map<string, () => void>();
  private readonly textures = new Map<string, THREE.Texture>();
  /** the maps the last restyle drew (or waits for): the others let go at its end */
  private readonly used = new Set<string>();
  private readonly details = new Map<string, { rgba: Uint8Array; size: [number, number] }>();
  private readonly normal = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  /** the body's hidden triangles (the stage's full index), for the hidden overlay */
  private hiddenIndex: Uint32Array | null = null;
  /** the garments the live cloth draws, and whether its first frame is in */
  private liveMask: boolean[] = [];
  private liveShown = false;
  /** each garment's wrinkles (in the fit's order) */
  private wrinkleLooks: WrinkleLook[] = [];
  /** the wrinkles' scratch: each vertex's weight */
  private wrSum = new Float32Array(0);

  constructor(private stage: HumanFigure) {
    stage.onWetBody = () => this.wetAll(); stage.onDirtBody = () => this.dirtAll();
    // (the street's kit loads it before anyone is dressed (spawn.ts HumanKit.load); the editor's window from here, its
    // garments made before it is in drawn by the TypeScript, the same to the bit)
    void loadLook();
  }

  /** the stage changed (the window mounted another canvas): the meshes go to the new one's group */
  rebind(stage: HumanFigure): void {
    if (stage === this.stage) return;
    for (const d of this.drawn) this.stage.garments.remove(d.mesh);
    if (this.stage.onWetBody) this.stage.onWetBody = null;
    if (this.stage.onDirtBody) this.stage.onDirtBody = null;
    this.stage = stage;
    stage.onWetBody = () => this.wetAll();
    stage.onDirtBody = () => this.dirtAll();
    for (const d of this.drawn) { stage.garments.add(d.mesh); d.wetStamp = d.dirtStamp = d.stainStamp = -1; }
    stage.setOutfitLow(this.lowest());
    stage.redraw();
  }

  get garments(): readonly FittedGarment[] { return this.drawn.map((d) => d.g); }

  /** a fit's garments (in the outfit's order), with each one's look */
  show(garments: FittedGarment[], looks: ItemLook[]): void {
    const keep = new Map<string, Drawn>();
    for (const d of this.drawn) keep.set(d.g.id, d);
    const next: Drawn[] = [];
    for (const g of garments) {
      const had = keep.get(g.id);
      if (had && had.g.positions.length === g.positions.length && had.g.index.length === g.index.length) {
        keep.delete(g.id);
        had.g = g;
        had.push.value = this.pushOf(g);
        had.rest = { positions: g.positions, normals: g.normals };
        had.zones = null;
        had.wrRest = null;
        if (had.rs) { had.rs.set_rest(g.positions); had.rs.clear_wrinkle_rest(); }
        had.wetStamp = had.dirtStamp = had.stainStamp = -1;
        this.detailOf(had);
        this.place(had, g.positions, g.normals);
        this.restAttrs(had);
        this.indexOf(had);
        next.push(had);
      } else next.push(this.make(g));
    }
    for (const d of keep.values()) this.drop(d);
    this.drawn = next;
    this.looks = looks;
    this.applyWrinkles();
    this.restyle();
    this.stage.setOutfitLow(this.lowest());
    this.wetAll();
    this.dirtAll();
  }

  // ---- the wet (src/human/wet.ts): each garment's orders from the body's (its sweat the skin's under it, its rain its
  //      own facing), made when the body is first wet and again for a new body or a refit; the levels are the stage's
  //      cloth's, shared
  private wetGrid: { pos: Float32Array | null; grid?: WetGrid } = { pos: null };
  private wetAll(): void {
    const b = this.stage.wetBody();
    if (!b) return;
    if (this.wetGrid.pos !== b.pos) this.wetGrid = { pos: b.pos };
    const body = { pos: b.pos, nrm: b.nrm, order: b.order, count: b.count, grid: this.wetGrid.grid };
    for (const d of this.drawn) {
      if (d.wetStamp === b.stamp) continue;
      const a = d.geo.attributes.aWet as THREE.BufferAttribute;
      (a.array as Float32Array).set(garmentWetOrders(d.rest.positions, d.rest.normals, d.g.rigid, d.g.manifest.layer, body, b.height));
      a.needsUpdate = true;
      d.wetStamp = b.stamp;
    }
    this.wetGrid.grid = body.grid;
    this.stage.redraw();
  }

  // ---- the dirt (src/human/dirt.ts, ADR-0045): each garment's orders from the body's, and the stains' fields on it, made
  //      when the character is first dirty (a clean garment has neither attribute) and again for a new body, a refit or
  //      a stain; the levels and the looks are the stage's cloth's, shared
  private dirtAll(): void {
    const b = this.stage.dirtBody();
    if (!b) return;
    if (this.wetGrid.pos !== b.pos) this.wetGrid = { pos: b.pos };
    const body = { pos: b.pos, nrm: b.nrm, order: b.order, count: b.count, grid: this.wetGrid.grid }, sim = this.stage.dirtSim;
    for (const d of this.drawn) {
      const n = d.rest.positions.length / 3;
      if (!d.geo.attributes.aDirt) for (const k of ['aDirt', 'aStain']) d.geo.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(4 * n), 4, true));
      if (d.dirtStamp !== b.stamp) {
        d.flip ??= new Int8Array(n);
        const a = d.geo.attributes.aDirt as THREE.BufferAttribute;
        (a.array as Uint8Array).set(garmentDirtOrders({ pos: d.rest.positions, nrm: d.rest.normals, index: d.g.index, layer: d.g.manifest.layer, openings: d.g.openings }, body, b.height, d.flip));
        a.needsUpdate = true;
        d.dirtStamp = b.stamp;
        d.stainStamp = -1;
      }
      if (d.stainStamp !== sim.stamp) {
        const a = d.geo.attributes.aStain as THREE.BufferAttribute;
        stainField(sim.stains, d.rest.positions, d.rest.normals, n, 'cloth', a.array as Uint8Array, d.flip);
        a.needsUpdate = true;
        d.stainStamp = sim.stamp;
      }
    }
    this.wetGrid.grid = body.grid;
    this.stage.redraw();
  }

  /** the outfit's lowest point as fitted (m; null: nothing worn): the shoes' soles, which the floor goes under */
  private lowest(): number | null {
    let y = Infinity;
    for (const d of this.drawn) {
      // (each garment's own lowest worked out with its rest in accra-look: the same first lowest)
      if (d.rs) { const low = d.rs.lowest(); if (low < y) y = low; continue; }
      const p = d.rest.positions; for (let i = 1; i < p.length; i += 3) if (p[i] < y) y = p[i];
    }
    return y < Infinity ? y : null;
  }

  /** each garment's wrinkles (in the fit's order): their strength and its cloth's wavelength, drawn at once */
  setWrinkles(w: WrinkleLook[]): void {
    const was = this.drawn.map((d) => d.wrinkles > 0);
    this.wrinkleLooks = w;
    this.applyWrinkles();
    if (this.drawn.some((d, i) => (d.wrinkles > 0) !== was[i])) this.restyle();
    else this.stage.redraw();
  }

  private applyWrinkles(): void {
    this.drawn.forEach((d, i) => {
      const w = this.wrinkleLooks[i];
      d.wrinkles = w ? Math.max(0, w.wrinkles) : 1;
      d.wr.wrinkleAmp.value = d.wrinkles;
      d.wr.wrinkleLambda.value = wrinkleLambda(w?.stiffness ?? 0.4);
      d.detail.foldScale.value = d.wrinkles;
      this.wrinkleOf(d, d.geo.attributes.position.array as Float32Array);
    });
  }

  /** the looks alone changed (a tint, the colours, the print) */
  setLooks(looks: ItemLook[]): void { this.looks = looks; this.restyle(); }

  /** the garments skinned on the GPU by `palette` (gpuSkin.ts): their buffers the last fit's skinned rest (Fitter.skinned,
   *  in the fit's order: its bones and weights, the street skin's for a StreetPalette, the full rig's eight for a
   *  FullPalette; placed glasses on their one bone), culled with the person. Null: drawn as posed again (place does it).
   *  False when they are not this fit's (another count or size: nothing changed), or a bone of theirs has no place in
   *  the full palette */
  gpuSkin(skinned: SkinnedGarment[] | null, palette: GpuPalette | null, fullHead = -1): boolean {
    if (!skinned || !palette) { for (const d of this.drawn) this.unskin(d); return true; }
    if (skinned.length !== this.drawn.length || skinned.some((s, i) => s.position.length !== this.drawn[i].rest.positions.length || (!s.influences && s.bone === null))) return false;
    const full = palette instanceof FullPalette ? palette.slots : null;
    // (the skins made first: one that cannot be leaves every garment as it was)
    const skins = skinned.map((s) => {
      const n = s.position.length / 3;
      // (placed glasses on the street's head: on the full rig's, `fullHead`)
      if (full) return s.influences ? garmentSkin8(s.influences, s.skinIndex, s.skinWeight, full) : fullHead < 0 || full.slot[fullHead] === 255 ? null : rigidSkin8(n, full.slot[fullHead]);
      return s.influences ? garmentSkin(s.influences, s.skinIndex, s.skinWeight) : rigidSkin(n, s.bone!);
    });
    if (skins.some((k) => !k)) return false;
    this.drawn.forEach((d, i) => {
      const s = skinned[i], geo = d.geo, sk = skins[i]!;
      if (isSkinned(d.mesh) && (d.mesh as THREE.Mesh & { skeleton?: unknown }).skeleton === palette) return;
      // (from the other palette: the rest is in, the skin changed)
      if (!isSkinned(d.mesh)) {
        (geo.attributes.position.array as Float32Array).set(s.position);
        (geo.attributes.normal.array as Float32Array).set(s.normal);
        geo.attributes.position.needsUpdate = true;
        geo.attributes.normal.needsUpdate = true;
        // (no wrinkles there: the street's and the near levels draw none, wrinkleMask)
        this.wrinkleOf(d, d.rest.positions);
      }
      putSkin(geo, sk);
      for (const m of d.mats) setSkin8(m, full ? full.n : 0);
      d.mesh.customDepthMaterial = full ? skin8Depth(full.n) : undefined;
      skinMesh(d.mesh, palette);
      // (culled still, in every pass, by a sphere no pose takes it out of: its last posed bounds grown by an arm's reach,
      // GPU_REACH; three tests a mesh's own sphere before its geometry's. 13 Dec 2026: drawn uncull'd, the middle level's
      // 19 drew 32 more a frame, the garments the shadow pass had culled. None posed yet: never culled)
      const b = geo.boundingSphere;
      if (b) (d.mesh as THREE.Mesh & { boundingSphere?: THREE.Sphere }).boundingSphere = (d.reach ??= new THREE.Sphere()).set(b.center, b.radius + GPU_REACH);
      d.mesh.frustumCulled = !!b;
    });
    this.stage.redraw();
    return true;
  }
  /** the garments' meshes */
  meshes(): THREE.Mesh[] { return this.drawn.map((d) => d.mesh); }
  /** their materials, for the warm-up to set as it compiles the full skin's programs */
  skin8Materials(): THREE.Material[] { return this.drawn.flatMap((d) => d.mats); }
  /** off the GPU's skinning (its buffers the next pose's: place) */
  private unskin(d: Drawn): void {
    if (!isSkinned(d.mesh)) return;
    skinMesh(d.mesh, null);
    for (const m of d.mats) setSkin8(m, 0);
    d.mesh.customDepthMaterial = undefined;
    delete (d.mesh as THREE.Mesh & { boundingSphere?: THREE.Sphere }).boundingSphere;
    d.mesh.frustumCulled = true;
  }

  /** the posed garments (in the fit's order), or null: back at the fitted rest (a garment the live cloth draws is left
   *  to it once its first frame is in) */
  setPosed(p: PosedGarment[] | null): void {
    this.drawn.forEach((d, i) => {
      if (this.liveShown && this.liveMask[i]) return;
      const q = p?.[i];
      if (q && q.positions.length === d.rest.positions.length) this.place(d, q.positions, q.normals, q);
      else this.place(d, d.rest.positions, d.rest.normals);
    });
    this.stage.redraw();
  }

  /** which garments' squeeze for their wrinkles the clothes' worker works out with the next pose (in the fit's order;
   *  null: none draw them): those drawing wrinkles at this level, not the live cloth's (wrinkleOf) */
  wrinkleMask(): Uint8Array | null {
    if (this.level >= 2) return null;
    let any = false;
    // (one array, refilled: the request copies it)
    if (this.wrMask.length !== this.drawn.length) this.wrMask = new Uint8Array(this.drawn.length);
    const m = this.wrMask;
    this.drawn.forEach((d, i) => { m[i] = d.wrinkles > 0 && d.geo.attributes.wrinkle && !(this.liveShown && this.liveMask[i]) ? 1 : 0; if (m[i]) any = true; });
    return any ? m : null;
  }
  private wrMask = new Uint8Array(0);

  /** which garments the live cloth draws (ADR-0043; in the fit's order) */
  setLive(mask: boolean[]): void { this.liveMask = mask; this.liveShown = false; }
  /** the live cloth's frame (in the fit's order; null: a garment it doesn't simulate) */
  placeLive(frame: LiveFrame): void {
    let any = false;
    this.drawn.forEach((d, i) => {
      const q = frame[i];
      if (!q || !this.liveMask[i] || q.positions.length !== d.rest.positions.length) return;
      this.place(d, q.positions, q.normals, q);
      any = true;
    });
    if (any) { this.liveShown = true; this.stage.redraw(); }
  }

  setLook(l: Look): void { if (l !== this.look) { this.look = l; this.restyle(); } }
  /** The level the outfit was fitted at (GARMENT_LEVELS' number): the effects a coarse level has no use for left out
   *  (Kobina, 28 Nov 2026: "remove physics and effects on LODs that don't need them"): the wrinkles from the near
   *  level on (they follow the editor level's folds), the made garments' detail atlas and the fabric's relief from the
   *  middle on (a dress there is a band of 64 triangles, a few pixels high) */
  private level = 0;
  /** a garment's stand-off at the outfit's level (garmentPush) */
  private pushOf(g: FittedGarment): number { return garmentPush(this.level, g); }
  setLevel(n: number): void {
    if (n === this.level) return;
    this.level = n;
    for (const d of this.drawn) d.push.value = this.pushOf(d.g);
    this.restyle();
  }
  setOverlays(o: Overlays): void { this.over = o; this.restyle(); }
  /** the body's triangles the outfit hides, as the body's own index (the hidden overlay tints them) */
  setHidden(index: Uint32Array | null): void { this.hiddenIndex = index; this.restyle(); }

  clear(): void { for (const d of this.drawn) this.drop(d); this.drawn = []; this.stage.setHighlight(null); this.stage.setOutfitLow(null); this.stage.redraw(); }

  dispose(): void {
    this.clear();
    this.normal.dispose();
    for (const t of this.textures.values()) retireTexture(t);
    this.textures.clear();
    for (const [url, done] of this.maps) dropMap(url, done);
    this.maps.clear();
    for (const t of this.prints.values()) retireTexture(t);
    this.prints.clear();
  }

  // ---- the meshes
  private make(g: FittedGarment): Drawn {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.positions), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.normals), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(g.uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.positions.length), 3));
    // (the print's place: the fitted rest, kept as the garment is posed)
    geo.setAttribute('artPos', new THREE.BufferAttribute(new Float32Array(g.positions), 3));
    geo.setAttribute('artNrm', new THREE.BufferAttribute(new Float32Array(g.normals), 3));
    // (its wrinkles' squeeze a vertex: wrinkles.ts)
    geo.setAttribute('wrinkle', new THREE.BufferAttribute(new Float32Array(g.positions.length), 3));
    // (its colour blocks' place a vertex, from the fitted rest: recolour.ts)
    geo.setAttribute('blk', new THREE.BufferAttribute(blockPlaces(g) ?? new Float32Array((4 * g.positions.length) / 3), 4));
    // (its wet's orders a vertex, made when the body is first wet: all 0 until then, never wet)
    geo.setAttribute('aWet', new THREE.BufferAttribute(new Float32Array((4 * g.positions.length) / 3), 4));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index.length), 1));
    // (the drawn level's own ranges, not the editor's: drawn by those, a street level's collar was its cloth's colour and
    // its hem band a zip's metal; 20 Dec 2026)
    const tris = g.index.length / 3, lods = g.manifest.lods;
    const at = lods.find((l) => l.triangleCount === tris && l.vertexCount === g.positions.length / 3) ?? lods.find((l) => l.triangleCount === tris);
    const groups = (at ?? lods[0])?.groups ?? [{ material: 0, first: 0, count: g.index.length / 3 }];
    for (const r of groups) geo.addGroup(3 * r.first, 3 * r.count, r.material);
    const mats = g.manifest.materials.map(() => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }));
    if (!mats.length) mats.push(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 }));
    const art = artUniforms(), detail = detailUniforms(), wr = wrinkleUniforms();
    const colours = mats.map(() => colourUniforms());
    const push = { value: this.pushOf(g) };
    mats.forEach((m, k) => { patchArt(m, art); patchDetail(m, detail); patchWrinkles(m, wr); patchColours(m, colours[k]); patchWet(m, () => this.stage.wetCloth); patchDirt(m, () => this.stage.dirtCloth, this.stage.dirtPrograms); patchPush(m, push); patchSkin8Mat(m); });
    const mesh = new THREE.Mesh(geo, mats);
    // (culled off the picture, as placed: place() bounds it at every pose and live frame. Kobina, 28 Nov 2026: "cull
    // all that needs to be culled": the trousers and the shoes were drawn with the camera on the face)
    mesh.frustumCulled = true;
    mesh.name = `garment ${g.id}`;
    // (its shadow on the floor and on the body, and the body's and the other garments' on it: Kobina, 28 Nov 2026,
    // "only the parts of the body not covered by clothing cast any shadow". The skin under it is not drawn, so without
    // it a dressed body's shadow was its arms, its head and pieces of it)
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // (drawn after the body: the see-through overlay over the tinted body)
    mesh.renderOrder = 2;
    this.stage.garments.add(mesh);
    const rs = lookRs() ? new LookGarment() : null;
    rs?.set_rest(g.positions);
    const d: Drawn = { g, mesh, geo, mats, rest: { positions: g.positions, normals: g.normals }, push, dots: null, inside: [], rs, regions: 0, zones: null, art, colours, detail, detailFrom: null, atlasFrom: null, rings: [],
      wr, wrRest: null, wrScale: 1, wrinkles: 1, wrZero: true, pinAt: null, pinDots: null, wetStamp: -1, dirtStamp: -1, stainStamp: -1, flip: null };
    this.indexOf(d);
    this.detailOf(d);
    return d;
  }

  /** a made garment's detail atlas and fold rings (again when its manifest's detail changed: a remake) */
  private detailOf(d: Drawn): void {
    const dt = d.g.manifest.detail ?? null;
    if (dt === d.detailFrom) return;
    d.detailFrom = dt;
    dropAtlas(d.detail.detailMap.value);
    d.detail.detailMap.value = null;
    if (d.rs) { if (dt) d.regions = lookFoldRings(d.rs, d.g); else { d.rs.no_folds(); d.regions = 0; } }
    else { d.rings = dt ? foldRings(d.g) : []; d.regions = d.rings.length; }
    d.atlasFrom = null;
    if (!dt) return;
    d.atlasFrom = this.details.get(d.g.id) ?? new URL(`${d.g.id}/${dt.file}`, new URL(GARMENTS_URL, location.href)).href;
    setDetail(d.detail, dt, null);
    if (d.rs) { lookPlace(d.rs, null, PLACE_FOLDS); this.blendsRs(d); }
    else setFolds(d.detail, d.g, d.rings, d.rest.positions);
  }

  /** the folds' blends the last place worked out in accra-look, into the garment's uniforms (setFolds' regions) */
  private blendsRs(d: Drawn): void {
    const n = d.rs!.blends(), num = lookNum(), b = d.detail.foldBlend.value;
    for (let k = 0; k < n; k++) b[k] = num[4 + k];
  }

  /** a garment's atlas taken while its level draws the detail, let go when it does not; its islands read from it
   *  only once its image is in (detail.ts detailIslandsOn) */
  private atlasOf(d: Drawn, wanted: boolean): void {
    const u = d.detail.detailMap;
    if (!wanted || !d.atlasFrom) { if (u.value) { dropAtlas(u.value); u.value = null; } detailIslandsOn(d.detail, false); return; }
    if (!u.value) {
      const from = d.atlasFrom;
      // (its islands on when its image is in, if this garment still draws it)
      const t: THREE.Texture = typeof from === 'string'
        ? takeAtlas(from, () => { if (u.value === t) { detailIslandsOn(d.detail, true); this.stage.redraw(); } })
        : detailTexture(from, () => {});
      u.value = t;
    }
    detailIslandsOn(d.detail, atlasReady(u.value));
  }

  /** a drawn garment's detail given after it was fitted (the Make section's look, made after it is worn) */
  setDetail(id: string, detail: GarmentDetail): void {
    const d = this.drawn.find((x) => x.g.id === id);
    if (!d) return;
    d.g.manifest.detail = detail;
    this.detailOf(d);
    this.restyle();
  }

  /** a garment's detail atlas held in memory (the Make section's remake, not packed): the view reads it, not its file */
  setDetailBytes(id: string, rgba: Uint8Array | null, size: [number, number] = [1, 1]): void {
    if (rgba) this.details.set(id, { rgba, size }); else this.details.delete(id);
  }

  /** the garment's index: a tucked top's triangles under the waist folded away (the ranges kept) */
  private indexOf(d: Drawn): void {
    const a = d.geo.index!.array as Uint32Array, src = d.g.index, m = d.g.tucked;
    // (how many triangles are folded away: figure.ts counts what is drawn)
    let folded = 0;
    if (m) for (let w of m) for (; w; w &= w - 1) folded++;
    d.geo.userData.folded = folded;
    if (d.rs) {
      a.set(m ? lookTuck(src, m) : src);
      d.geo.index!.needsUpdate = true;
      // (the street's fits measure nothing: no distances, nothing to send)
      d.inside = d.g.distance.length ? lookInside(d.g.distance) : [];
      return;
    }
    a.set(src);
    if (m) for (let t = 0; t < src.length / 3; t++) if ((m[t >>> 5] >>> (t & 31)) & 1) a[3 * t + 1] = a[3 * t + 2] = a[3 * t];
    d.geo.index!.needsUpdate = true;
    const inside: number[] = [];
    for (let v = 0; v < d.g.distance.length; v++) if (d.g.distance[v] < 0) inside.push(v);
    d.inside = inside;
  }

  private place(d: Drawn, pos: Float32Array, nrm: Float32Array, worked: PosedGarment | null = null): void {
    this.unskin(d);
    (d.geo.attributes.position.array as Float32Array).set(pos);
    (d.geo.attributes.normal.array as Float32Array).set(nrm);
    d.geo.attributes.position.needsUpdate = true;
    d.geo.attributes.normal.needsUpdate = true;
    // (the sphere the worker sent with the pose, three's own numbers: clothrender.rs; else three's)
    const sp = worked?.sphere, given = !!sp && pos === worked!.positions, folds = d.regions > 0 && this.level < 3;
    if (d.rs) {
      // (in accra-look, the pose sent once: three's sphere (the rest's kept), the folds' blends, the squeeze when the
      // worker did not send it)
      const field = this.wrinkleField(d, pos, worked);
      if (field) this.wrinkleRestRs(d);
      const ask = (given ? 0 : PLACE_SPHERE) | (folds ? PLACE_FOLDS : 0) | (field ? PLACE_WRINKLE : 0);
      if (ask) lookPlace(d.rs, pos === d.rest.positions ? null : pos, ask);
      if (!given) {
        const n = lookNum(), s = (d.geo.boundingSphere ??= new THREE.Sphere());
        s.center.set(n[0], n[1], n[2]); s.radius = n[3];
        if (Number.isNaN(n[3])) console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.', d.geo);
      }
    }
    if (given) { (d.geo.boundingSphere ??= new THREE.Sphere()).center.set(sp![0], sp![1], sp![2]); d.geo.boundingSphere.radius = sp![3]; }
    else if (!d.rs) d.geo.computeBoundingSphere();
    // (and what the shader moves it by: the wrinkles' squeeze and the level's stand-off, LEVEL_PUSH)
    if (d.geo.boundingSphere) d.geo.boundingSphere.radius += 0.05;
    if (folds) { if (d.rs) this.blendsRs(d); else setFolds(d.detail, d.g, d.rings, pos); }
    this.wrinkleOf(d, pos, worked, true);
    if (d.dots) this.placeDots(d);
    if (d.pinDots) this.placePins(d);
  }

  // ---- the live cloth's pins (pins.ts), and where the picture's ray meets a garment
  /** each garment's pins as dots (in the fit's order; null: none shown): the carried by rule light blue, by hand the
   *  accent's orange */
  setPins(looks: (PinLook | null)[] | null): void {
    this.drawn.forEach((d, i) => {
      const l = looks?.[i];
      if (d.pinDots) { this.stage.garments.remove(d.pinDots); d.pinDots.geometry.dispose(); (d.pinDots.material as THREE.Material).dispose(); d.pinDots = null; }
      d.pinAt = null;
      if (!l?.carried?.length) return;
      const mine = new Set(l.mine ?? []), n = l.carried.length;
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
      const col = new Float32Array(3 * n), by = new THREE.Color(0x6cc4ff), hand = new THREE.Color(0xf07b2a);
      l.carried.forEach((v, k) => { const c = mine.has(v) ? hand : by; col[3 * k] = c.r; col[3 * k + 1] = c.g; col[3 * k + 2] = c.b; });
      pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      d.pinDots = new THREE.Points(pg, new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95 }));
      d.pinDots.renderOrder = 29;
      d.pinDots.frustumCulled = false;
      d.pinDots.name = `pins ${d.g.id}`;
      d.pinAt = l.carried;
      this.stage.garments.add(d.pinDots);
      this.placePins(d);
    });
    this.stage.redraw();
  }

  /** the dots on the cloth as drawn, a little off it along its normal (over it, not in it) */
  private placePins(d: Drawn): void {
    if (!d.pinDots || !d.pinAt) return;
    const p = d.geo.attributes.position.array as Float32Array, nr = d.geo.attributes.normal.array as Float32Array, a = d.pinDots.geometry.attributes.position.array as Float32Array;
    d.pinAt.forEach((v, k) => { for (let j = 0; j < 3; j++) a[3 * k + j] = p[3 * v + j] + 0.003 * nr[3 * v + j]; });
    d.pinDots.geometry.attributes.position.needsUpdate = true;
  }

  private readonly caster = new THREE.Raycaster();
  /** the nearest garment the ray meets as drawn (its index in the fit, its UVs there, the point, the cloth's normal
   *  facing the ray), or null */
  hit(ray: THREE.Ray): GarmentHit | null {
    this.caster.ray.copy(ray);
    const meshes = this.drawn.map((d) => d.mesh);
    const h = this.caster.intersectObjects(meshes.filter((m) => m.visible), false)[0];
    if (!h || !h.uv || !h.face) return null;
    const i = meshes.indexOf(h.object as THREE.Mesh);
    if (i < 0) return null;
    const normal = h.face.normal.clone();
    if (normal.dot(ray.direction) > 0) normal.negate();
    // (the place and the facing on the fitted rest, by the triangle's corners: where a stain goes)
    const P = this.drawn[i].rest.positions, N = this.drawn[i].rest.normals, f = [h.face.a, h.face.b, h.face.c], q = this.drawn[i].geo.attributes.position.array as Float32Array;
    const w = new THREE.Vector3();
    THREE.Triangle.getBarycoord(h.point, new THREE.Vector3().fromArray(q, 3 * f[0]), new THREE.Vector3().fromArray(q, 3 * f[1]), new THREE.Vector3().fromArray(q, 3 * f[2]), w);
    const rest = new THREE.Vector3(), restN = new THREE.Vector3(), tmp = new THREE.Vector3();
    f.forEach((v, k) => { rest.addScaledVector(tmp.fromArray(P, 3 * v), w.getComponent(k)); restN.addScaledVector(tmp.fromArray(N, 3 * v), w.getComponent(k)); });
    if (w.fromArray(this.drawn[i].geo.attributes.normal.array as Float32Array, 3 * f[0]).dot(ray.direction) > 0) restN.negate();
    return { i, uv: [h.uv.x, h.uv.y], point: h.point.clone(), normal, rest, restNormal: restN.normalize() };
  }

  /** the garment's squeeze on `pos` against its fit, for its wrinkles (none at its rest, or with no wrinkles); the
   *  clothes' worker's when it worked it out with the pose (wrinkleMask) */
  private wrinkleOf(d: Drawn, pos: Float32Array, worked: PosedGarment | null = null, placed = false): void {
    const a = d.geo.attributes.wrinkle as THREE.BufferAttribute | undefined;
    if (!a) return;
    // (none from the near level on: not drawn there, so not worked out each pose either)
    const rest = pos === d.rest.positions || d.wrinkles <= 0 || this.level >= 2;
    if (rest) {
      if (!d.wrZero) { (a.array as Float32Array).fill(0); a.needsUpdate = true; d.wrZero = true; }
      return;
    }
    if (worked?.wrinkle && worked.wrinkle.length === a.array.length) {
      (a.array as Float32Array).set(worked.wrinkle);
      d.wr.wrinkleUvScale.value = worked.wrinkleUvScale ?? 1;
    } else if (d.rs) {
      // (in accra-look: worked out with the pose by place, `placed`, or here)
      this.wrinkleRestRs(d);
      if (!placed) lookPlace(d.rs, pos, PLACE_WRINKLE);
      d.wr.wrinkleUvScale.value = d.wrScale;
      (a.array as Float32Array).set(lookOut(a.array.length));
    } else {
      d.wrRest ??= wrinkleRest(d.rest.positions, d.g.uvs, d.g.index);
      d.wr.wrinkleUvScale.value = d.wrRest.uvScale;
      if (this.wrSum.length < a.count) this.wrSum = new Float32Array(a.count);
      wrinkleField(d.wrRest, pos, d.g.index, a.array as Float32Array, this.wrSum.subarray(0, a.count));
    }
    a.needsUpdate = true;
    d.wrZero = false;
  }

  /** whether wrinkleOf works the squeeze out on `pos` itself (wrinkled, posed, and not sent with the pose) */
  private wrinkleField(d: Drawn, pos: Float32Array, worked: PosedGarment | null): boolean {
    const a = d.geo.attributes.wrinkle as THREE.BufferAttribute | undefined;
    if (!a || pos === d.rest.positions || d.wrinkles <= 0 || this.level >= 2) return false;
    return !(worked?.wrinkle && worked.wrinkle.length === a.array.length);
  }
  /** the garment's wrinkles' rest made in accra-look, once a fit (wrinkleRest of its fitted rest) */
  private wrinkleRestRs(d: Drawn): void {
    if (!d.rs!.has_wrinkle_rest()) d.wrScale = d.rs!.wrinkle_rest(d.rest.positions, d.g.uvs, d.g.index);
  }

  /** the print's place: the fitted rest again (a refit) */
  private restAttrs(d: Drawn): void {
    (d.geo.attributes.artPos.array as Float32Array).set(d.g.positions);
    (d.geo.attributes.artNrm.array as Float32Array).set(d.g.normals);
    d.geo.attributes.artPos.needsUpdate = true;
    d.geo.attributes.artNrm.needsUpdate = true;
    const blk = d.geo.attributes.blk as THREE.BufferAttribute, places = blockPlaces(d.g);
    (blk.array as Float32Array).set(places ?? new Float32Array(blk.array.length));
    blk.needsUpdate = true;
  }

  private drop(d: Drawn): void {
    this.stage.garments.remove(d.mesh);
    if (d.pinDots) { this.stage.garments.remove(d.pinDots); d.pinDots.geometry.dispose(); (d.pinDots.material as THREE.Material).dispose(); }
    if (d.dots) { this.stage.garments.remove(d.dots); d.dots.geometry.dispose(); (d.dots.material as THREE.Material).dispose(); }
    d.geo.dispose();
    for (const m of d.mats) m.dispose();
    dropAtlas(d.detail.detailMap.value);
    d.detail.detailMap.value = null;
    d.rs?.free();
    d.rs = null;
  }

  /** a fabric library map: the colour in sRGB, the normal and roughness as data; repeated a tile every `tileM` metres
   *  of real-scale UVs (`uvScale` metres a UV unit) */
  /** a fabric's map, null until its image is in (an empty roughness map reads as 0: a mirror) */
  private fabricMap(name: string, kind: 'diff' | 'nor' | 'rough', uvScale: number, tileM: [number, number]): THREE.Texture | null {
    // (its level's copy, mapLevels.mjs's: the map as made where that has not loaded)
    const at = (px: number) => new URL(`${name}/${px ? `${px}/` : ''}${kind}.jpg`, new URL(FABRICS_URL, location.href)).href;
    const px = failedMaps.has(at(fabricPx(this.level))) ? 0 : fabricPx(this.level), small = px > 0, want = at(px);
    let url = want, t = this.map(want, (x) => {
      x.colorSpace = kind === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.anisotropy = 4;
    }, () => this.restyle(), () => console.warn(`wardrobe: the fabric ${name}'s ${small ? `${px} px ` : ''}${kind} map did not load${small ? ' (tools/human/wardrobe/mapLevels.mjs makes it; the full one drawn)' : ''}`));
    this.used.add(want);
    if (!t.image) {
      // (while it loads, another size this view has in: a level crossed draws what it drew till then)
      const other = FABRIC_SIZES.map(at).find((u) => u !== want && this.maps.has(u) && !!sharedMaps.get(u)?.t.image);
      if (!other) return null;
      t = sharedMaps.get(other)!.t;
      url = other;
      this.used.add(other);
    }
    // (a texture a repeat: two garments in one fabric at two scales share the image, not the repeat)
    const rx = uvScale / tileM[0], ry = uvScale / tileM[1], key = `${url}|${rx.toFixed(4)}|${ry.toFixed(4)}`;
    let r = this.textures.get(key);
    if (!r) {
      // (a clone draws its base's image, sent to the GPU once for all of them: three's clone marks the image changed,
      // which sent it again for every clone made, so its count is put back; 13 Dec 2026: 74 sends of 54 images for 19)
      const v = t.source.version;
      r = t.clone();
      r.repeat.set(rx, ry);
      t.source.version = v;
      this.textures.set(key, r);
    }
    return r;
  }

  private texture(id: string, file: string): THREE.Texture {
    const url = new URL(`${id}/${file}`, new URL(GARMENTS_URL, location.href)).href;
    this.used.add(url);
    return this.map(url, (x) => {
      x.colorSpace = THREE.SRGBColorSpace;
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
    }, () => this.stage.redraw());
  }

  /** the shared map at `url` (takeMap), taken once by this view */
  private map(url: string, set: (t: THREE.Texture) => void, done: () => void, failed?: () => void): THREE.Texture {
    if (!this.maps.has(url)) { this.maps.set(url, done); return takeMap(url, set, done, failed); }
    return sharedMaps.get(url)!.t;
  }

  /** the materials and the overlays again (the look, the tints, the overlays changed) */
  private restyle(): void {
    // (the fabric library's index first: the outfit's fabrics and the tiles' corrections read it)
    if (!fabricIndexNow()) void fabricIndex().then(() => this.restyle());
    this.used.clear();
    const o = this.over, see = o.hidden;
    this.drawn.forEach((d, i) => {
      const look = this.looks[i] ?? {}, tint = look.tint;
      const colours = o.colour !== 'material' && this.look !== 'normal';
      // the colour zones: the tinted materials' colour a vertex (as made, the skin look; clay and the overlays aside)
      const zoned = !colours && this.look === 'skin' && (look.colours?.count ?? 1) > 1;
      if (colours) this.paint(d, o.colour);
      else if (zoned) this.paintZones(d, look.colours!, tint);
      setArt(d.art, d.g, this.look === 'skin' && !colours ? look.art : undefined, (image) => artTexture(image, () => this.stage.redraw(), this.prints));
      d.mesh.material = this.look === 'normal' && !see ? this.normal : d.mats;
      // (the detail drawn below level 3 alone, its atlas read once it is in)
      this.atlasOf(d, this.look !== 'normal' && this.level < 3 && d.g.manifest.materials.some((m) => !(m.rigid || m.name === 'metal')));
      d.g.manifest.materials.forEach((m, k) => {
        const mat = d.mats[k];
        if (!mat) return;
        const slot = m.tint ? d.g.manifest.tintSlots.find((s) => s.name === m.tint) : undefined, first = d.g.manifest.tintSlots[0];
        // (a Bespoke garment's buttons tonal to its cloth as tinted (parts.ts buttonTone), and a part made in its cloth's
        // colour that colour as tinted, unless each is tinted itself or was made in a colour of its own)
        const retint = first && tint?.[first.name], tonal = m.name === 'button_rigid';
        const follows = !!retint && slot !== first && !(slot && tint?.[slot.name]) && (!slot || sameRgb(slot.default, tonal ? buttonTone(first.default) : first.default));
        const c = follows && (tonal || slot) ? (tonal ? buttonTone(retint) : retint) : slot ? (tint?.[slot.name] ?? slot.default) : m.baseColor;
        mat.vertexColors = colours || (zoned && !!slot);
        if (colours || (zoned && slot)) mat.color.setRGB(1, 1, 1);
        else if (this.look === 'clay') mat.color.set(CLAY);
        else mat.color.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
        // (its fabric: the outfit's in place of the material's on the cloth, at the library entry's real scale
        // (fabrics.ts) and the wearer's; a fabric in its own colours drawn untinted unless tinted)
        // (a zip's teeth are metal bent with the cloth: drawn as made, as the rigid hardware is)
        const asMade = m.rigid || m.name === 'metal';
        // (a part in a fabric of its own keeps it: the outfit's fabric is the cloth's)
        const ownCloth = !!m.fabric && !!d.g.manifest.materials[0]?.fabric && m.fabric.name !== d.g.manifest.materials[0].fabric!.name;
        const own = !asMade && !ownCloth && (m.fabric || m.uvScale) && look.fabric ? fabricOfKey(look.fabric) : null;
        const f = own ?? (m.fabric && insteadOf(m.fabric.name)) ?? m.fabric, sc = m.uvScale ?? 1;
        const tile = f ? tileOf(f, look.fabricScale ?? 1) : null;
        if (own?.colour && slot && !tint?.[slot.name] && !colours && this.look === 'skin') mat.color.setRGB(1, 1, 1);
        // (its fabric's own colours as chosen: the outfit's for the cloth's fabric, else as made; and on the main
        // cloth its colour blocks, each its tint slot's colour as the outfit tints it)
        const drawn = !colours && this.look === 'skin', cu = d.colours[k];
        const madeColours = f && m.fabric && f.name === m.fabric.name ? m.fabric.colours : undefined;
        setPalette(cu, drawn && f ? paletteOf(f.name) : [], (!ownCloth && !asMade ? look.fabricColours : undefined) ?? madeColours);
        const blocks = drawn && k === 0 ? look.blocks ?? (d.g.manifest.recipe as { colourBlocks?: ColourBlock[] } | undefined)?.colourBlocks : undefined;
        setBlocks(cu, blocks, (blocks ?? []).map((b, i) => tint?.[colourBlockSlot(i)] ?? (look.blocks ? b.tint : d.g.manifest.tintSlots.find((t) => t.name === colourBlockSlot(i))?.default ?? b.tint)));
        mat.map = !colours && this.look === 'skin' ? (f ? this.fabricMap(f.name, 'diff', sc, tile!) : m.map ? this.texture(d.g.id, m.map) : null) : null;
        mat.normalMap = this.look !== 'normal' && this.level < 3 ? (f ? this.fabricMap(f.name, 'nor', sc, tile!) : m.normalMap ? this.texture(d.g.id, m.normalMap) : null) : null;
        mat.roughnessMap = this.look === 'skin' && f ? this.fabricMap(f.name, 'rough', sc, tile!) : null;
        mat.roughness = mat.roughnessMap ? 1 : (m.roughness ?? (m.name === 'button_rigid' ? 0.4 : m.name.startsWith('metal') ? 0.34 : 0.85));
        mat.metalness = m.name.startsWith('metal') && this.look === 'skin' ? 0.7 : 0;
        // (the detail on the cloth, not on the buttons; its seams in the colour unless an overlay colours it)
        const detailed = !!d.atlasFrom && !asMade && this.look !== 'normal' && this.level < 3;
        const defs = (mat.defines ??= {});
        if (detailed !== 'DETAIL' in defs) { if (detailed) defs.DETAIL = ''; else delete defs.DETAIL; }
        // (its wrinkles on the cloth, not on the buttons)
        const wrinkled = d.wrinkles > 0 && !asMade && this.look !== 'normal' && this.level < 2;
        if (wrinkled !== 'WRINKLES' in defs) { if (wrinkled) defs.WRINKLES = ''; else delete defs.WRINKLES; }
        d.detail.detailColour.value = colours ? 0 : 1;
        mat.transparent = see;
        mat.opacity = see ? 0.22 : 1;
        mat.depthWrite = !see;
        mat.needsUpdate = true;
      });
      this.showDots(d, o.dots);
    });
    // (the maps it no longer draws let go, and its copies of them: a level crossed draws its own sizes)
    for (const [url, done] of this.maps) {
      if (this.used.has(url)) continue;
      dropMap(url, done);
      this.maps.delete(url);
      for (const [key, t] of this.textures) if (key.startsWith(`${url}|`)) { retireTexture(t); this.textures.delete(key); }
    }
    this.stage.setHighlight(see ? this.hiddenIndex : null);
    this.stage.redraw();
  }

  /** a garment's vertex colours: its strain (each vertex the worst of its triangles), or its rigid groups */
  private paint(d: Drawn, by: GarmentColour): void {
    const col = d.geo.attributes.color.array as Float32Array, g = d.g, n = g.positions.length / 3;
    if (by === 'strain') {
      const worst = new Float32Array(n);
      const idx = g.index, s = g.strain;
      for (let t = 0; t < idx.length / 3 && t < s.length; t++) for (let e = 0; e < 3; e++) { const v = idx[3 * t + e]; worst[v] = Math.max(worst[v], Math.abs(s[t])); }
      const tmp: number[] = [0, 0, 0];
      for (let v = 0; v < n; v++) { heat(s.length ? worst[v] : 0, tmp, 0); col[3 * v] = tmp[0]; col[3 * v + 1] = tmp[1]; col[3 * v + 2] = tmp[2]; }
    } else {
      const c = new THREE.Color();
      for (let v = 0; v < n; v++) {
        const r = g.rigid[v] ?? 0;
        if (r) c.set(RIGID[(r - 1) % RIGID.length]); else c.setRGB(0.62, 0.62, 0.6);
        col[3 * v] = c.r; col[3 * v + 1] = c.g; col[3 * v + 2] = c.b;
      }
    }
    d.geo.attributes.color.needsUpdate = true;
  }

  /** a garment's colour zones as vertex colours: the main its tint slot's colour, each zone past it the item's */
  private paintZones(d: Drawn, c: GarmentColours, tint: Record<string, RGB> | undefined): void {
    d.zones ??= zonesOf(d.g);
    const col = d.geo.attributes.color.array as Float32Array, n = d.g.positions.length / 3;
    const slot = d.g.manifest.tintSlots[0];
    const main: RGB = slot ? (tint?.[slot.name] ?? slot.default) : [0.8, 0.8, 0.8];
    const lin = [main, ...ZONE_KEYS.map((k) => c[k] ?? main)].map((x, k) => (k < c.count ? new THREE.Color().setRGB(x[0], x[1], x[2], THREE.SRGBColorSpace) : null));
    const m0 = lin[0]!;
    for (let v = 0; v < n; v++) {
      const z = lin[d.zones[v]] ?? m0;
      col[3 * v] = z.r; col[3 * v + 1] = z.g; col[3 * v + 2] = z.b;
    }
    d.geo.attributes.color.needsUpdate = true;
  }

  /** the dots: a garment's vertices inside the skin, over everything */
  private showDots(d: Drawn, on: boolean): void {
    if (!on || !d.inside.length) {
      if (d.dots) { this.stage.garments.remove(d.dots); d.dots.geometry.dispose(); (d.dots.material as THREE.Material).dispose(); d.dots = null; }
      return;
    }
    if (!d.dots || d.dots.geometry.attributes.position.count !== d.inside.length) {
      if (d.dots) { this.stage.garments.remove(d.dots); d.dots.geometry.dispose(); (d.dots.material as THREE.Material).dispose(); }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * d.inside.length), 3));
      d.dots = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xff2a1a, size: 5, sizeAttenuation: false, depthTest: false, transparent: true }));
      d.dots.renderOrder = 30;
      d.dots.frustumCulled = false;
      this.stage.garments.add(d.dots);
    }
    this.placeDots(d);
  }

  private placeDots(d: Drawn): void {
    if (!d.dots) return;
    const p = d.geo.attributes.position.array as Float32Array, a = d.dots.geometry.attributes.position.array as Float32Array;
    const ins = d.inside;
    for (let k = 0; k < ins.length; k++) { const v = ins[k]; a[3 * k] = p[3 * v]; a[3 * k + 1] = p[3 * v + 1]; a[3 * k + 2] = p[3 * v + 2]; }
    d.dots.geometry.attributes.position.needsUpdate = true;
  }
}
