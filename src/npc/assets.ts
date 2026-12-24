// The street-life models (tools/npc/pack_models.py -> public/data/v1/npc): vehicles, people with their rig and clips,
// the dog. One geometry per model per level of detail, made once here and instanced by src/npc/life.ts; the far
// vehicles of every model share one geometry and one draw. With the near level (lifeDetail 2 and up) come its two
// textures, and only then: the vehicles' atlas (lamp lenses, grilles, number plates) and the people's faces.
import { barMeta, fetchBar, withBar } from './barClips';
import * as THREE from 'three';
import { MAX_VARIANT, MODELS, MODEL_STRIDE, N_MODEL, N_ROLE } from './layout';
import { HK, type FaceHairMeta } from './faceHair';
import type { ClothMeta } from './clothLook';
import { FINGER_W, N_SHAPE, fingerTexture, gripRows, type FingerMeta } from './fingers';
import { cabinData, type CabinData, type CabinJson } from './vehicleLook';
import type { DriverJson } from './driver';
import { memory } from '../stream/memory';
import { setSkelFits } from '../hair/scalp';
import { setSkelEyes } from './eyes';

/** clips, in the simulation's order (wasm/accra-sim/src/ped.rs C_*, tools/npc/pack_models.py CLIPS) */
export const N_CLIP = 48;
/** the clips' texture's rows a band (src/npc/materials.ts skinGlsl: keep in step) */
export const ANIM_BAND = 2048;

export interface LodRec { nv: number; ni?: number; nt?: number; v: number; i: number; /** 1: in the converted cars' near file */ f?: number; /** 1: in the editor's own file (a car left out of the game) */ e?: number; /** 1: 32-bit indices (a level of more than 65,535 vertices) */ i32?: number }
export interface VehiclesJson {
  vertex: number;
  /** the near level's vertex size (with the atlas coordinate) and its atlas */
  vertex0?: number; atlas?: { file: string };
  /** the converted cars' near levels (tools/npc/carpack.py) */
  near_c?: string;
  /** the same reduced, as the game draws them (tools/npc/carlod.mjs: each car's `g`) */
  near_g?: string;
  /** their outer level (tools/npc/carlod.mjs: each car's `o`; Quality.lifeCarOuter) */
  near_o?: string;
  /** the hash of the cars' edits it was packed with, where the editor packed it (src/editor/carPack.ts editsHash) */
  edits?: string;
  /** `wheels`: for the near and the middle level, the axles' x, the wheel's radius, the front wheels' centre from the
   *  middle and whether they steer (tools/npc/pack_models.py) */
  /** the built models by their role's name, then the converted cars with the `role` they play and how common they are
   *  among its models (`weight`), at two levels (near, middle) */
  models: { name: string; role?: string; weight?: number; title?: string; len?: number; wid?: number; hgt?: number; lods: LodRec[]; wheels?: (WheelJson | null)[];
    /** 1: left out of the game by the editor (src/npc/carEdits.ts `<id>:o`): no weight, its near level in the editor's file */
    off?: number;
    /** a converted car's near level as the game draws it, in `near_g` (tools/npc/carlod.mjs) */
    g?: LodRec;
    /** a converted car's outer level, in `near_o` (tools/npc/carlod.mjs) */
    o?: LodRec;
    /** the cabin's box, the driver's seat, how bowed the panels are (tools/npc/cabin.py; src/npc/vehicleLook.ts) */
    cabin?: CabinJson;
    /** its doors', lids' and bumpers' hinges (tools/npc/carpack.py hinges): twelve slots of [kind, pivot x y z, angle,
     *  axis x y z, belt, slide x z] */
    panels?: number[][];
    /** its panels' outlines as tools/npc/panels.json has them (the vehicles editor shows and redraws them) */
    outlines?: Record<string, PanelOutline>;
    /** the materials the editor gave its surfaces, twelve numbers each (src/render/surfaceMaterial.ts encode; src/npc/vehicleLook.ts vehicleMats) */
    mats?: number[];
    /** the steps up to its driver's door where its sill is high (tools/npc/carpack.py steps_under; the player climbs them,
     *  wasm/accra-phys board.rs): their tops, where along (x from, to), their outer edge (|z|), the sill, the door's back edge */
    steps?: { y: number[]; x: [number, number]; z: number; sill: number; back?: number };
    /** where the hands go (tools/npc/carpack.py grips, or as the editor placed them: `<id>:i`): the steering wheel's rim
     *  (its middle, the way its face looks (back at the driver), its radius) and each door's handles, the door shut (0
     *  front left .. 3 rear right: outside x y z, inside x y z; empty where it has no such door) */
    grips?: { wheel?: number[]; doors?: number[][] };
    /** a police vehicle (tools/npc/police.py: Quality.lifePolice) */
    police?: number;
    /** a police vehicle's paint (sRGB, 0-255): its police paint's colour (part 25), which the editor gives a surface made
     *  police paint or paint (src/editor/carMesh.ts withParts) as the packer does */
    livery?: number[];
    /** a bicycle's (tools/npc/bikes.py; the role `bicycle`, which the street never spawns: the game's alone): the head
     *  tube's axis, the cranks, the rider's places */
    bike?: BikeJson;
    /** the beaches' quad bike (tools/npc/quad.py; the role `quad`: never in the traffic, wasm/accra-sim rides.rs) */
    quad?: QuadJson;
    /** where its lamps are, five numbers each of eight (src/npc/reflectors.ts lampExtents; tools/npc/pack_models.py lamp_extents) */
    lamps?: number[] }[];
  /** the seated driver's pose per skeleton of the people (tools/npc/cabin.py; src/npc/driver.ts) */
  driver?: DriverJson;
}
/** the sheets of painted faces (tools/npc/people/faces.py): cells of `px`, men's, women's, boys', girls'; the skin they
 *  are painted in (linear); how a cell is laid round the head (the angle it reaches each way, how much closer its
 *  columns are at the front, the heights of its top and bottom edge); the second sheet (the surface's direction, and
 *  how matt it is as a fraction of `gloss`) */
export interface FaceSheet { file: string; forms?: string; cols: number; rows: number; px: number; men: number; women: number; ref: number[]; thMax: number; warp: number; yTop: number; yBot: number;
  gloss?: number }
interface PeopleJson {
  vertex: number; childUnit?: number; nb: number; bones: { name: string; head: number[] }[]; frames: number; anim: number;
  faces?: FaceSheet;
  variants: { name: string; female: boolean; walk: number; lods: LodRec[]; load: string | null; closed?: string;
    dress?: boolean; skirt?: boolean; suit?: boolean; formal?: boolean; sport?: boolean; print?: boolean;
    /** Kobina's Sketchfab people (tools/npc/people/lowpoly.py): a body of its own (no child of it, no build), the
     *  skeleton whose clips it plays, how far its stride carries it against the rig's, worn at the beach only */
    own?: boolean; skel?: number; stride?: number; beach?: boolean;
    /** the garments it has for some to wear, a bit a switch (lowpoly.py G_*: src/npc/clothLook.ts GARMENT) */
    garments?: number }[];
  /** the pack's version (7: the Sketchfab people's garments, which the outfits switch: wasm/accra-sim ped.rs OUTFITS) */
  v?: number;
  /** a tunic's and a skirt's lengths, as shares of the longest (lowpoly.LENGTHS) */
  lengths?: { tunic: number[]; skirt: number[] };
  /** where the cloth looks' places are on the Sketchfab man and woman (lowpoly.cloth_info) */
  cloth?: Partial<ClothMeta>;
  /** the skeletons the clips are baked for, side by side in each frame's row (the rig's first) */
  skeletons?: number;
  /** the finger bones (the Sketchfab people's near and close levels; src/npc/fingers.ts) */
  fingers?: FingerMeta;
  /** and of a Sketchfab dress's skirt's drop from the waist */
  skirtUnit?: number;
  /** the file the close levels are in */
  closeFile?: string;
  /** the Sketchfab heads' landmarks, the man's and the woman's (lowpoly.landmarks: six vec4s each), which the face
   *  library's shapes are laid out from (src/npc/headMorph.ts) */
  heads?: { m: number[]; f: number[] };
  /** their faces' hair's (tools/npc/people/facehair.py): each sex's brow */
  hair?: FaceHairMeta;
  dog: { lods: LodRec[]; parts: Record<string, number>; pivots: Record<string, number[]> };
  clips: { name: string; row: number; len: number; stride: number }[];
}

/** a level's wheels: the axles' x, the wheel's radius, the front wheels' centre from the middle, whether they steer, and
 *  where the editor moved a wheel the centre each turns about (front left, front right, rear left, rear right: x, y, z) */
export interface WheelJson { axles: number[]; r: number; track: number; steer: number; at?: number[][] }
/** per model slot: the axles' x (four), [radius, track, steers, 0], and a table of each wheel's centre where moved */
/** a bicycle's numbers (tools/npc/bikes.py; the model's frame, m): the steering axis (a point on it, its way up), the
 *  cranks (the bottom bracket's x and y, the pedals' circle, the left pedal's angle at rest from +x towards +y), the
 *  pedals' half spacing, the rider's hip over the saddle, the left hand's grip, the rear wheel's turns a crank turn,
 *  the rider's trunk forward of upright (rad) */
export interface BikeJson { head: number[]; crank: number[]; pedal: number; saddle: number[]; grip: number[]; ratio: number; lean: number }
/** a quad bike's numbers (tools/npc/quad.py; the model's frame, m): the steering column (a point on it, its way up), the
 *  rider's hip joint over the saddle, the left hand's grip, the left ankle, the trunk forward of upright (rad) */
export interface QuadJson { head: number[]; saddle: number[]; grip: number[]; foot: number[]; lean: number }
export interface VehicleWheels { axle: Float32Array; wheel: Float32Array; at: THREE.DataTexture }
export function newWheels(): VehicleWheels {
  const at = new THREE.DataTexture(new Float32Array(N_MODEL * WHEEL_ROW), WHEEL_ROW / 4, N_MODEL, THREE.RGBAFormat, THREE.FloatType);
  at.minFilter = at.magFilter = THREE.NearestFilter;
  at.generateMipmaps = false;
  at.needsUpdate = true;
  return { axle: new Float32Array(N_MODEL * 4), wheel: new Float32Array(N_MODEL * 4), at };
}
/** the table's row a model: four wheels' centres where moved, then its steering wheel's middle (w 1) and the way it faces
 *  (a bicycle's steering axis instead: w 2), then a bicycle's cranks (setBike) */
const WHEEL_ROW = 28;
/** slot `m`'s wheels from its record (null: none); `at` in place of the record's own centres (the viewer's live moves) */
export function setWheels(w: VehicleWheels, m: number, k: WheelJson | null | undefined, at: readonly (readonly number[])[] | null = k?.at ?? null): void {
  w.wheel.set([k?.r ?? 0.32, k?.track ?? 0.75, k?.steer ?? 0, 0], m * 4);
  w.axle.fill(0, m * 4, m * 4 + 4);
  (k?.axles ?? []).slice(0, 4).forEach((x, a) => { w.axle[m * 4 + a] = x; });
  const d = w.at.image.data as Float32Array;
  d.fill(0, m * WHEEL_ROW, m * WHEEL_ROW + 16);
  if (at) at.slice(0, 4).forEach((c, i) => d.set([c[0], c[1], c[2], 1], m * WHEEL_ROW + i * 4));
  w.at.needsUpdate = true;
}
/** slot `m`'s steering wheel (vehicles.json grips.wheel: middle, the way its face looks, radius; null: none, it stays
 *  still): its vertices (tools/npc/carpack.py WHEEL_TURNS) turn about it with the steering (materials.ts) */
export function setSteering(w: VehicleWheels, m: number, wheel: readonly number[] | null | undefined): void {
  const d = w.at.image.data as Float32Array, o = m * WHEEL_ROW + 16;
  if (wheel && wheel.length >= 6) d.set([wheel[0], wheel[1], wheel[2], 1, wheel[3], wheel[4], wheel[5], 0], o);
  else d.fill(0, o, o + 8);
  w.at.needsUpdate = true;
}
/** slot `m` as a bicycle (null: not one): its fork, stem and bars turn about the head tube's axis with the steering,
 *  its front wheel with them, its cranks by the crank's angle (materials.ts) */
export function setBike(w: VehicleWheels, m: number, bike: BikeJson | null | undefined): void {
  if (!bike) return;
  const d = w.at.image.data as Float32Array, o = m * WHEEL_ROW + 16;
  d.set([bike.head[0], bike.head[1], bike.head[2], 2, bike.head[3], bike.head[4], bike.head[5], 0, bike.crank[0], bike.crank[1], bike.crank[2], bike.crank[3]], o);
  w.at.needsUpdate = true;
}
/** slot `m` as a quad bike (null: not one): its bars and stem turn about the column as far as its front wheels are turned
 *  (w 3), which steer each about its own upright, as a car's */
export function setQuad(w: VehicleWheels, m: number, quad: QuadJson | null | undefined): void {
  if (!quad) return;
  (w.at.image.data as Float32Array).set([quad.head[0], quad.head[1], quad.head[2], 3, quad.head[3], quad.head[4], quad.head[5], 0], m * WHEEL_ROW + 16);
  w.at.needsUpdate = true;
}
/** a panel's outline (tools/npc/panels.json): its side view polygon (x forwards, y up, m), and for doors the sides it
 *  is on and how far in it reaches; for lids the half width; its hinge, angle and seal */
export interface PanelOutline { at: number[][]; sides?: string; inner?: number; w?: number; hinge?: string; deg?: number; seal?: number }
/** per model slot, its doors', lids' and bumpers' hinges (tools/npc/carpack.py hinges, `panels` in vehicles.json) for the
 *  near level's program (Quality.lifePanels): twelve slots (the front doors, the rear doors, the bonnet, the boot, the
 *  front bumper, the rear one; each left then right) of three texels: pivot and full angle (0: none), axis and the
 *  door's belt, slide x and z and the kind (0 turned, 1 slid, 2 dropped) */
export const PANEL_SLOTS = 12;
export function newPanels(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Float32Array(N_MODEL * PANEL_SLOTS * 12), PANEL_SLOTS * 3, N_MODEL, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
export function setPanels(t: THREE.DataTexture, m: number, slots: readonly (readonly number[])[] | null | undefined): void {
  const d = t.image.data as Float32Array, o = m * PANEL_SLOTS * 12;
  d.fill(0, o, o + PANEL_SLOTS * 12);
  (slots ?? []).slice(0, PANEL_SLOTS).forEach((s, k) => d.set([s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[10], s[0], 0], o + k * 12));
  t.needsUpdate = true;
}
export interface VehicleModels {
  /** per model: near and middle geometry (null where the preset does not draw that level or the model is missing) */
  near: (THREE.BufferGeometry | null)[];
  mid: (THREE.BufferGeometry | null)[];
  /** the level the game draws model `m` at (src/game/draw.ts): its near level, else its middle one; on a preset that
   *  makes neither (Low) its middle level made on the first call (null: a model never drawn, or the game not on) */
  game(m: number): THREE.BufferGeometry | null;
  /** bytes of middle levels kept for `game` and not made yet (JS heap, Low with the game alone) */
  kept(): number;
  /** every model's far level in one geometry: `aModel` says whose a vertex is */
  far: THREE.BufferGeometry;
  /** length, width, wheel radius, role and weight per model slot (for the simulation: layout.ts MODEL_STRIDE) and half
   *  length, half width, height (for the shaders) */
  sizes: Float32Array;
  /** the beaches' quad bike (Quality.beachRides; null: off): its slot, its own far level and its numbers */
  quad: { m: number; far: THREE.InstancedBufferGeometry; json: QuadJson } | null;
  /** per model slot: the role it plays (the far level is the role's built model; vehicleRole) */
  role: Float32Array;
  /** per model slot: its name (null: an empty slot) */
  names: (string | null)[];
  /** the wheels of the near level and of the middle one, for the programs that turn them: per model the axles' x (four
   *  floats), then radius, the front wheels' centre from the middle, whether they steer (four floats) */
  wheels: VehicleWheels[];
  /** the hinges of the converted cars' doors, lids and bumpers (setPanels) */
  panels: THREE.DataTexture;
  half: Float32Array; halfW: Float32Array; height: Float32Array;
  /** lamp lenses, grilles and number plates for the near level (null where the preset has no near level) */
  atlas: THREE.Texture | null;
  /** per model: the near level's windows as a geometry of their own over the same vertices, drawn blended
   *  (Quality.lifeGlass; null where the preset has them closed in the body, or the model has none) */
  glass: (THREE.InstancedBufferGeometry | null)[];
  /** per model: the converted cars' outer level and its windows (Quality.lifeCarOuter; null for the built models, which
   *  draw their near level there too, and where the field is 0) */
  outer: (THREE.InstancedBufferGeometry | null)[];
  outerGlass: (THREE.InstancedBufferGeometry | null)[];
  /** the cabins' and the drivers' numbers per model (src/npc/vehicleLook.ts) */
  cabin: CabinData;
  /** the seated driver's pose (null: a pack without one) */
  driver: DriverJson | null;
  /** per model slot its steering wheel (grips.wheel; null: none found or placed), which its driver holds (driver.ts) */
  steering: (number[] | null)[];
  bytes: number; download: number;
}

/** the parts of a cabin (tools/npc/cabin.py): trim, seats, the dash and the wheel */
const CABIN_PARTS = [10, 11, 12];
/** glass (tools/npc/cars.py GLASS) */
const GLASS_PART = 3;

/** The near level of a model in two over the same vertices: what the body's draw keeps, and the windows (null: none).
 *  `pane`: the windows are their own draw and the cabin is drawn; else the windows stay in the body and the cabin, which
 *  closed glass would hide, is left out. The okada's few panes (lamp covers) stay where they are. */
export function splitNear(g: THREE.InstancedBufferGeometry, pane: boolean, okada: boolean): { glass: THREE.InstancedBufferGeometry | null; bytes: number } {
  const pm = g.attributes.aPM.array as Uint8Array, idx = g.index!.array as Uint16Array | Uint32Array;
  const part = (i: number) => pm[i * 2] & 31;
  const keep: number[] = [], glass: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const p = part(idx[t]);
    if (pane && !okada && p === GLASS_PART) glass.push(idx[t], idx[t + 1], idx[t + 2]);
    else if (pane || !CABIN_PARTS.includes(p)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  if (keep.length === idx.length) return { glass: null, bytes: 0 };
  const Arr = idx instanceof Uint32Array ? Uint32Array : Uint16Array;
  // (the measuring switch, ?vehab=1: the index as it was without the cabin, to swap in: src/npc/life.ts debugLook)
  if (pane && new URLSearchParams(location.search).has('vehab')) {
    const plain: number[] = [];
    for (let t = 0; t < idx.length; t += 3) if (!CABIN_PARTS.includes(part(idx[t]))) plain.push(idx[t], idx[t + 1], idx[t + 2]);
    g.userData.plain = new THREE.BufferAttribute(new Arr(plain), 1);
  }
  g.setIndex(new THREE.BufferAttribute(new Arr(keep), 1));
  if (!glass.length) return { glass: null, bytes: (keep.length - idx.length) * Arr.BYTES_PER_ELEMENT };
  const w = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) w.setAttribute(k, g.attributes[k]);
  w.setIndex(new THREE.BufferAttribute(new Arr(glass), 1));
  w.boundingSphere = g.boundingSphere;
  w.instanceCount = 0;
  return { glass: w, bytes: (keep.length + glass.length - idx.length) * Arr.BYTES_PER_ELEMENT };
}
/** what the people's shaders need beyond the models: the sheet of faces (the texture on the presets that draw it, and
 *  within how many metres: the paint fades out just short of that) and at which level it is drawn (0 the near one; 1 on
 *  the preset whose nearest level is the middle one), and whether prints are drawn */
export interface PeopleLook {
  /** frames of clips a skeleton has (a record's clip row is the frame plus this times its skeleton) */
  frames: number;
  /** the clips' texture's width a band of ANIM_BAND frames (0: one band, as a live texture of the game's is) */
  animW?: number;
  /** and of a Sketchfab skirt's drop from the waist */
  skirtUnit: number;
  sheet: FaceSheet | null; faces: THREE.Texture | null; forms: THREE.Texture | null; faceFar: number; faceLevel: number; prints: boolean;
  /** metres to one step of a vertex's aChild (where it moves to on a child) */
  childUnit: number;
  /** the Sketchfab heads' landmarks (null: no shapes, Quality.faceShapes 0, or a pack without them) */
  heads: { m: number[]; f: number[] } | null;
  /** and their fine grooves drawn per pixel (Quality.faceShapes 2) */
  grooves: boolean;
  /** what the shader needs of their faces' hair (people.json `hair`: src/npc/faceHair.ts) */
  hair: FaceHairMeta | null;
  /** a tunic's and a skirt's lengths (null: drawn as made) and the cloth looks' places (src/npc/clothLook.ts) */
  lengths: { tunic: number[]; skirt: number[] } | null; cloth: Partial<ClothMeta> | null;
  /** the hand shapes' texture and the clips whose hands grip ([first row, hands]); null: a pack without finger bones
   *  (src/npc/fingers.ts) */
  fingers?: { tex: THREE.Texture; grips: [number, number][] } | null;
  /** the same for what the bars' drinkers hold, also where the fingers stay still (Quality.lifeFingers off); null: no
   *  drinking motion (Quality.barLife under 2) */
  holds?: { tex: THREE.Texture; grips: [number, number][] } | null;
  /** the pack's near and close levels have finger bones (drawn with their hand where `fingers` is null) */
  fingerBones?: boolean;
  /** Adam's people's face presets and fabrics (assets.ts loadHumans; null: none) */
  dm?: DmLook | null }

export interface PeopleModels {
  /** [variant][level]; level 0 only where the preset draws it */
  lods: (THREE.BufferGeometry | null)[][];
  /** [variant][level]: the Sketchfab people's face hair (brows, lashes, beards), drawn apart and cut away where it is
   *  not hair (cutGeometry); null for the people built here */
  cuts: (THREE.InstancedBufferGeometry | null)[][];
  dog: THREE.BufferGeometry[];
  dogParts: Record<string, number>; dogPivots: Record<string, number[]>;
  anim: THREE.DataTexture;
  /** row, frames, stride per clip, and per variant woman / walk clip / what it wears / its closed shoe / its stride
   *  against the rig's / its skeleton's first row (VTAB numbers each): the simulation's tables */
  clips: Float32Array; variants: Float32Array;
  /** the variants' names, in the simulation's order */
  names: string[];
  look: PeopleLook;
  /** the Sketchfab man's and woman's rest finger joints (30 x 3; null: a pack without them), for posing a driver's */
  fingerRest: { m: number[] | null; f: number[] | null };
  bytes: number; download: number;
}

async function bin(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.arrayBuffer();
}
async function json<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return (await r.json()) as T;
}
/** A colour texture with its mipmaps (v runs down, as the packer's coordinates do). `bytes`: what it holds on the GPU.
 *  Null when it cannot be had: the models are then drawn as they are without it. */
async function image(url: string, anisotropy: number, colour = true): Promise<{ tex: THREE.Texture; bytes: number; download: number } | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const blob = await r.blob();
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const tex = new THREE.Texture(bmp);
    tex.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.flipY = false;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return { tex, bytes: Math.round((bmp.width * bmp.height * 4 * 4) / 3), download: blob.size };
  } catch (e) {
    console.warn(`street life: ${url} is missing (${e instanceof Error ? e.message : String(e)})`);
    return null;
  }
}

/** 20-byte vertices: position, normal + part, colour + occlusion. The near level's are 24: with the atlas coordinate
 *  (two normalised u16; 0, 0 where the colour is the vertex's own) */
export function vehicleGeometry(buf: ArrayBuffer, L: LodRec, model: number, size = 20): { pos: Float32Array; nrm: Int8Array; col: Uint8Array; part: Uint8Array; uv: Uint16Array | null; idx: Uint16Array | Uint32Array; model: number } {
  const n = L.nv, u8 = new Uint8Array(buf, L.v, n * size), f32 = new DataView(buf, L.v, n * size);
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), col = new Uint8Array(n * 4), part = new Uint8Array(n);
  const uv = size >= 24 ? new Uint16Array(n * 2) : null;
  for (let i = 0; i < n; i++) {
    const o = i * size;
    pos[i * 3] = f32.getFloat32(o, true); pos[i * 3 + 1] = f32.getFloat32(o + 4, true); pos[i * 3 + 2] = f32.getFloat32(o + 8, true);
    nrm[i * 3] = (u8[o + 12] << 24) >> 24; nrm[i * 3 + 1] = (u8[o + 13] << 24) >> 24; nrm[i * 3 + 2] = (u8[o + 14] << 24) >> 24;
    part[i] = u8[o + 15];
    col[i * 4] = u8[o + 16]; col[i * 4 + 1] = u8[o + 17]; col[i * 4 + 2] = u8[o + 18]; col[i * 4 + 3] = u8[o + 19];
    if (uv) { uv[i * 2] = f32.getUint16(o + 20, true); uv[i * 2 + 1] = f32.getUint16(o + 22, true); }
  }
  const ni = L.ni ?? 0;
  return { pos, nrm, col, part, uv, idx: L.i32 ? new Uint32Array(buf.slice(L.i, L.i + ni * 4)) : new Uint16Array(buf.slice(L.i, L.i + ni * 2)), model };
}

export function toGeometry(parts: ReturnType<typeof vehicleGeometry>[], radius: number): { geom: THREE.BufferGeometry; bytes: number } {
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.part.length; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Uint8Array(nv * 4), pm = new Uint8Array(nv * 2);
  const idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  let v0 = 0, i0 = 0;
  for (const p of parts) {
    pos.set(p.pos, v0 * 3); nrm.set(p.nrm, v0 * 3); col.set(p.col, v0 * 4);
    for (let i = 0; i < p.part.length; i++) { pm[(v0 + i) * 2] = p.part[i]; pm[(v0 + i) * 2 + 1] = p.model; }
    for (let i = 0; i < p.idx.length; i++) idx[i0 + i] = p.idx[i] + v0;
    v0 += p.part.length; i0 += p.idx.length;
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('aPM', new THREE.BufferAttribute(pm, 2));
  // the near level alone: where in the atlas (a model on its own, so the one array is the geometry's)
  const uv = parts.length === 1 ? parts[0].uv : null;
  if (uv) g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
  g.instanceCount = 0;
  return { geom: g, bytes: pos.byteLength + nrm.byteLength + col.byteLength + pm.byteLength + idx.byteLength + (uv?.byteLength ?? 0) };
}

/** `detail`: Quality.lifeDetail (0 = far models only, 1 = with the middle ones, 2 and 3 = with the near ones) */
/** `art`: Quality.lifeArt (the atlas on the near vehicles; without it no texture is fetched and their program is the plain one) */
/** `pane`: Quality.lifeGlass above 0 (the near windows a draw of their own, the cabin behind them drawn) */
/** `cars`: Quality.lifeCars (0 = the built models alone; 1 = the converted cars with them; 2 = the converted cars in place
 *  of the built models of the roles they play). A model never drawn has no geometry made and its near file is not fetched */
/** `outer`: Quality.lifeCarOuter above 0 (the converted cars' outer level made, vehicles0o.bin fetched) */
/** `police`, `motos`: Quality.lifePolice, lifeMotos (the police vehicles, the ARCADE motorbikes beside the okada; off:
 *  their weights 0, nothing of theirs made) */
/** `game`: the game may draw its own vehicles with these models (src/game/draw.ts). Where `detail` is 0 (Low) the street
 *  makes no near or middle level, so each model's middle level is kept as its packed bytes (a copy out of vehicles.bin,
 *  which Low fetches anyway) and made the first time the game draws one: `VehicleModels.game` */
/** `quads`: Quality.beachRides above 0 (the quad bike's levels made) */
export async function loadVehicles(root: string, detail: number, art: boolean, pane = false, cars = 2, outer = false, police = true, motos = true, game = false, quads = false): Promise<VehicleModels> {
  const meta = await json<VehiclesJson>(root + 'vehicles.json');
  // the slots: the roles' own models, then the converted cars (as many as there are slots)
  const own = MODELS.map((name) => meta.models.find((x) => x.name === name));
  // (the bicycles among them, the game's alone: they play the okada's role in the slots, which the street never spawns)
  const conv = cars > 0 ? meta.models.filter((x) => x.role && x.role !== x.name && ((MODELS as readonly string[]).includes(x.role) || x.bike || (x.quad && quads))).slice(0, N_MODEL - N_ROLE) : [];
  const roleOf = (x: VehiclesJson['models'][number]) => (x.bike || x.quad ? MODELS.indexOf('moto') : MODELS.indexOf(x.role as (typeof MODELS)[number]));
  const recs = [...own, ...conv];
  // (the converted cars' near level as the game draws it: each one's source reduced until a surface would move 5 mm,
  // tools/npc/carlod.mjs; `?carlod=full` draws the source, as the editor shows it, to compare)
  const reduced = !!meta.near_g && conv.every((x) => x.off || x.g) && new URLSearchParams(location.search).get('carlod') !== 'full';
  const nearC = reduced ? meta.near_g : meta.near_c;
  const withOuter = outer && reduced && !!meta.near_o && conv.every((x) => x.off || x.o || x.quad);
  const [buf, buf0, bufC, bufO] = await Promise.all([bin(root + 'vehicles.bin'), detail >= 2 ? bin(root + 'vehicles0.bin') : Promise.resolve(null),
    detail >= 2 && conv.length && nearC ? bin(root + nearC) : Promise.resolve(null),
    detail >= 2 && conv.length && withOuter ? bin(root + meta.near_o!) : Promise.resolve(null)]);
  // the atlas only with the level that shows it; anisotropy 4 (plates are read along the side of a queue)
  const atlas = art && buf0 && meta.atlas && (meta.vertex0 ?? 20) >= 24 ? await image(root + meta.atlas.file, 4) : null;
  const near: (THREE.BufferGeometry | null)[] = [], mid: (THREE.BufferGeometry | null)[] = [], far: ReturnType<typeof vehicleGeometry>[] = [];
  const glass: (THREE.InstancedBufferGeometry | null)[] = Array.from({ length: N_MODEL }, () => null);
  const outerG: (THREE.InstancedBufferGeometry | null)[] = Array.from({ length: N_MODEL }, () => null);
  const outerGlass: (THREE.InstancedBufferGeometry | null)[] = Array.from({ length: N_MODEL }, () => null);
  const sizes = new Float32Array(N_MODEL * MODEL_STRIDE), half = new Float32Array(N_MODEL), halfW = new Float32Array(N_MODEL), height = new Float32Array(N_MODEL);
  const role = new Float32Array(N_MODEL), names: (string | null)[] = [];
  const wheels: VehicleWheels[] = [newWheels(), newWheels()];
  const panels = newPanels();
  // (the roles the converted cars fill: their built models hidden where `cars` is 2)
  // (not the okada's: the motorbikes ride beside it, Kobina's own built one with its rider)
  const filled = new Set(conv.filter((x) => !x.bike && !x.quad && x.role !== 'moto').map(roleOf));
  // (?car=<id>, for looking at and measuring one car: every vehicle of its role is that car)
  const only = new URLSearchParams(location.search).get('car');
  const onlyRole = only ? conv.find((x) => x.name === only)?.role : undefined;
  let bytes = 0, keptBytes = 0;
  let quad: VehicleModels['quad'] = null;
  const kept: ({ b: ArrayBuffer; L: LodRec; len: number } | null)[] = Array.from({ length: N_MODEL }, () => null);
  for (let m = 0; m < N_MODEL; m++) {
    const rec = recs[m];
    const name = m < N_ROLE ? MODELS[m] : rec?.name ?? null;
    const r = m < N_ROLE ? m : rec ? roleOf(rec) : 0;
    let weight = !rec && m >= N_ROLE ? 0 : m < N_ROLE ? (cars === 2 && filled.has(m) ? 0 : 1) : rec?.off || rec?.bike || rec?.quad ? 0 : rec?.weight ?? 1;
    if (rec && m >= N_ROLE && ((rec.police && !police) || (rec.role === 'moto' && !rec.police && !motos))) weight = 0;
    if (onlyRole && (m < N_ROLE ? MODELS[m] === onlyRole : rec?.role === onlyRole)) weight = rec?.name === only ? 1 : 0;
    names.push(rec || m < N_ROLE ? name : null);
    role[m] = r;
    // a model not built yet: the simulation still has it as a road user of a plausible size, and nothing is drawn
    const len = rec?.len ?? 2, wid = rec?.wid ?? 0.8;
    // the packed width takes in the mirrors: the body is narrower
    const o = m * MODEL_STRIDE;
    const moto = r === MODELS.indexOf('moto') && !rec?.bike;
    sizes[o] = len; sizes[o + 1] = moto ? wid : wid * 0.84; sizes[o + 2] = rec?.wheels?.[0]?.r ?? 0.32; sizes[o + 3] = r; sizes[o + 4] = weight;
    half[m] = len / 2; halfW[m] = sizes[o + 1] / 2; height[m] = rec?.hgt ?? 1.4;
    wheels.forEach((w, level) => { setWheels(w, m, rec?.wheels?.[level]); setSteering(w, m, rec?.grips?.wheel); setBike(w, m, rec?.bike); setQuad(w, m, rec?.quad); });
    setPanels(panels, m, rec?.panels);
    if (m < N_ROLE && rec && rec.lods.length >= 3) far.push(vehicleGeometry(buf, rec.lods[2], m));
    // (a slot the simulation never fills has nothing made; but the built saloon and hatchback are the taxis where no
    // car has a taxi's weight (Kobina, 28 Oct 2026: the low-poly picks are never taxis), so they are made though the
    // converted cars take their place in the rest of the traffic: wasm/accra-sim veh.rs spawn_at)
    const taxiStandIn = m < N_ROLE && (MODELS[m] === 'sedan' || MODELS[m] === 'hatch') && !onlyRole;
    // (and a bicycle, which only the game draws, and the beaches' quad bike)
    if (!rec || (weight <= 0 && !taxiStandIn && !rec.bike && !rec.quad) || rec.lods.length < 2) { near.push(null); mid.push(null); continue; }
    const mk = (b: ArrayBuffer, L: LodRec, size = 20) => { const g = toGeometry([vehicleGeometry(b, L, m, size)], len); bytes += g.bytes; return g.geom; };
    if (rec.quad) quad = { m, far: mk(buf, rec.lods[2]) as THREE.InstancedBufferGeometry, json: rec.quad };
    const nb = rec.lods[0].f ? bufC : buf0, L0 = rec.lods[0].f && reduced && rec.g ? rec.g : rec.lods[0];
    const n0 = nb ? mk(nb, L0, meta.vertex0 ?? meta.vertex) as THREE.InstancedBufferGeometry : null;
    if (n0) {
      // the windows apart, or the cabin out (once, here)
      const s = splitNear(n0, pane, moto);
      glass[m] = s.glass;
      bytes += s.bytes;
    }
    near.push(n0);
    // (the outer level: the same vertex and windows as the near one, fewer of them)
    if (n0 && bufO && rec.lods[0].f && rec.o) {
      const o0 = mk(bufO, rec.o, meta.vertex0 ?? meta.vertex) as THREE.InstancedBufferGeometry;
      const s = splitNear(o0, pane, moto);
      outerG[m] = o0;
      outerGlass[m] = s.glass;
      bytes += s.bytes;
    }
    // (the quad's on every preset: a handful, ridden past within a few metres)
    mid.push(detail >= 1 || rec.quad ? mk(buf, rec.lods[1]) : null);
    if (detail < 1 && game && !rec.quad) {
      // (its middle level's vertices and triangles, out of the file into a buffer of their own, for the game alone)
      const L = rec.lods[1], vb = L.nv * 20, ib = (L.ni ?? 0) * (L.i32 ? 4 : 2), b = new Uint8Array(vb + ib);
      b.set(new Uint8Array(buf, L.v, vb));
      b.set(new Uint8Array(buf, L.i, ib), vb);
      kept[m] = { b: b.buffer, L: { ...L, v: 0, i: vb }, len };
      keptBytes += b.byteLength;
    }
  }
  // the game's level of a model: the nearest the street made, or the middle one made now from its kept bytes (once a
  // model; its bytes then go, the geometry holds them)
  const made: (THREE.BufferGeometry | null)[] = Array.from({ length: N_MODEL }, () => null);
  const gameLevel = (m: number): THREE.BufferGeometry | null => {
    const have = near[m] ?? mid[m] ?? made[m];
    if (have) return have;
    const k = kept[m];
    if (!k) return null;
    const g = toGeometry([vehicleGeometry(k.b, k.L, m)], k.len);
    made[m] = g.geom;
    kept[m] = null;
    keptBytes -= k.b.byteLength;
    memory.add('life', g.bytes);
    return g.geom;
  };
  const f = toGeometry(far, 8);
  return { near, mid, quad, game: gameLevel, kept: () => keptBytes, far: f.geom, sizes, role, names, half, halfW, height, wheels, panels, atlas: atlas?.tex ?? null, glass, outer: outerG, outerGlass,
    cabin: cabinData(names.map((x) => x ?? ''), recs.concat(Array.from({ length: N_MODEL - recs.length }, () => undefined))), driver: meta.driver ?? null,
    steering: Array.from({ length: N_MODEL }, (_, m) => recs[m]?.grips?.wheel ?? null),
    bytes: bytes + f.bytes + (atlas?.bytes ?? 0),
    download: buf.byteLength + (buf0?.byteLength ?? 0) + (bufC?.byteLength ?? 0) + (bufO?.byteLength ?? 0) + (atlas?.download ?? 0) };
}

/** `stride`-byte vertices: position, normal + region, bones, weights, occlusion, optional-part bits, the hairstyles it is
 *  part of; and from byte 28 (the people's 32-byte vertices) where the vertex moves to on a child, three signed bytes */
function personGeometry(buf: ArrayBuffer, L: LodRec, stride = 28): { geom: THREE.BufferGeometry; bytes: number } {
  const n = L.nv, u8 = new Uint8Array(buf, L.v, n * stride), dv = new DataView(buf, L.v, n * stride);
  const child = stride >= 32 ? new Int8Array(n * 3) : null;
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ra = new Uint8Array(n * 4);
  const hair = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * stride;
    pos[i * 3] = dv.getFloat32(o, true); pos[i * 3 + 1] = dv.getFloat32(o + 4, true); pos[i * 3 + 2] = dv.getFloat32(o + 8, true);
    for (let k = 0; k < 3; k++) nrm[i * 3 + k] = (u8[o + 12 + k] << 24) >> 24;
    ra[i * 4] = u8[o + 15];
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = u8[o + 16 + k]; sw[i * 4 + k] = u8[o + 20 + k]; }
    ra[i * 4 + 1] = u8[o + 24]; ra[i * 4 + 2] = u8[o + 25];
    // (the spare byte: a Sketchfab person's ramp, and what a face hair draws on it: pack_models.py person_vertices)
    if (stride >= 32) ra[i * 4 + 3] = u8[o + 31];
    hair[i] = dv.getUint16(o + 26, true);
    if (child) for (let k = 0; k < 3; k++) child[i * 3 + k] = (u8[o + 28 + k] << 24) >> 24;
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
  g.setAttribute('aSI', new THREE.BufferAttribute(si, 4));
  g.setAttribute('aSW', new THREE.BufferAttribute(sw, 4, true));
  g.setAttribute('aRA', new THREE.BufferAttribute(ra, 4));
  g.setAttribute('aHair', new THREE.BufferAttribute(hair, 1));
  if (child) g.setAttribute('aChild', new THREE.BufferAttribute(child, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(L.i, L.i + (L.nt ?? 0) * 6)), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.3);
  g.instanceCount = 0;
  return { geom: g, bytes: pos.byteLength + nrm.byteLength + si.byteLength * 2 + ra.byteLength + hair.byteLength + (child?.byteLength ?? 0) + (L.nt ?? 0) * 6 };
}

/** the people's hair region (tools/npc/people/rig.py HAIR) */
const HAIR_REGION = 4;

/** A Sketchfab variant's level in two: the body and all that is drawn whole (its index, in place), and its beards,
 *  brows and lashes (another geometry over the same vertices), whose draw cuts away what of them is not hair
 *  (materials.ts `cut`): no skin round a brow or at a beard's edge. The body's draw cuts nothing, so its pixels are still
 *  rejected by depth before they are shaded. */
function cutGeometry(g: THREE.BufferGeometry): THREE.InstancedBufferGeometry | null {
  const ra = g.attributes.aRA.array as Uint8Array, hair = g.attributes.aHair.array as Uint16Array, idx = g.index!.array as Uint16Array;
  const cut = (i: number) => {
    const kind = (hair[i] >> 8) & 127;
    return ra[i * 4] === HAIR_REGION && hair[i] >= 0x8000 && (kind === HK.brows || kind === HK.lashes || (kind >= 6 && kind <= 8));
  };
  const keep: number[] = [], out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) (cut(idx[t]) && cut(idx[t + 1]) && cut(idx[t + 2]) ? out : keep).push(idx[t], idx[t + 1], idx[t + 2]);
  if (!out.length) return null;
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1));
  const c = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
  c.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1));
  c.boundingSphere = g.boundingSphere;
  c.instanceCount = 0;
  return c;
}

/** Adam's people (moved into Clay on 6 Dec 2026: tools/npc/people/adam.py, pack_models.py
 *  `humans/`): its bodies, and every outfit of them the street wears (the Wardrobe's and the police's uniforms), each in
 *  files of its own: `<file>.0.bin` its near level, `<file>.bin` its middle and far levels. The page holds a window of
 *  them in its slots (src/npc/outfits.ts) */
export interface HumanBody { female: boolean; age: number; minor: boolean; skel: number; stride: number; walk: number; load: string | null;
  /** its rest joints, the rig's eighteen (x y z): a car's driver is posed on them (src/npc/driverPose.ts) */
  joints: number[];
  /** its head put on its sex's style head, the street's hairstyles' (src/hair/scalp.ts setSkelFits; tools/npc/people/
   *  scalpfit.py): p * s + t as (sx sy sz tx ty tz), and how far out its scalp lies from the style head's in each direction
   *  (base64, an octahedral map a byte a direction) */
  fit?: number[]; dr?: string;
  /** its left eyeball's centre and radius (cx cy cz r), for the iris drawn per pixel (src/npc/eyes.ts) */
  eyes?: number[] }
export interface HumanOutfit {
  body: string; kind: string; police: boolean; beach: boolean; hat: boolean; weight: number; dressy: boolean; sport: boolean;
  /** the palettes (ped.rs P_*) of its top, bottom, shoes and outer, and colours of its own in their place (0xRRGGBB; -1:
   *  the palette's) */
  palettes: number[]; colours: number[]; shoe: number; load: boolean; file: string;
  /** near, middle, far, close (Adam's LOD 0: `uv`, its own attribute) */
  lods: (LodRec & { uv?: boolean })[];
  /** how far its shoes lift the person (m): the simulation puts it under them (adam.py _stance) */
  lift?: number;
}
export interface HumansJson { v: number; bodies: Record<string, HumanBody & { /** its first row in faces.bin and its rows */ face?: [number, number] }>; outfits: HumanOutfit[];
  /** per level (near, middle, far, close), the largest's vertices and triangles */ max: number[][];
  /** Adam's face presets, every body's (tools/npc/people/adam.py face_table): `width` x `height` texels, half
   *  floats, `texels` a face row (each preset's move and its normal's change) */
  faces?: { file: string; width: number; height: number; presets: number; texels: number };
  /** the fabrics the close level wears (adam.py fabric_table): a file a size, each layer its colour (sRGB) and
   *  roughness, then its normal's x and y; whether each is in its own colours */
  fabrics?: { files: Record<string, string>; layers: number; fabrics: { name: string; own: boolean; title: string }[] };
  /** the face's marks the close level draws in its skin (adam.py marks_table): RGBA bytes, `width` x `height`, over
   *  `box` of hm08's UV (u0, v0, u1, v1): the brows' hair, how near their middle line, the lips' vermilion */
  marks?: { file: string; box: number[]; width: number; height: number } }

type Plane = readonly [string, number, number, typeof Float32Array | typeof Uint16Array | typeof Int8Array | typeof Uint8Array, boolean];
/** a level's attributes in an Adam outfit's file, one after another (pack_models.py put_planar): name, bytes a vertex,
 *  numbers a vertex, its array, normalised. The people's other attributes' (personGeometry); then each vertex's face row
 *  (Adam's face presets: 0 none) */
const HUMAN_PLANES: readonly Plane[] = [['position', 12, 3, Float32Array, false], ['aHair', 2, 1, Uint16Array, false], ['normal', 3, 3, Int8Array, true],
  ['aSI', 4, 4, Uint8Array, false], ['aSW', 4, 4, Uint8Array, true], ['aRA', 4, 4, Uint8Array, false], ['aChild', 3, 3, Int8Array, false], ['aFace', 2, 1, Uint16Array, false]];
/** and the close level's (Adam's LOD 0): each vertex's place on its fabric's tile (its fabric in aRA.w) */
const CLOSE_PLANES: readonly Plane[] = [...HUMAN_PLANES, ['aUV', 8, 2, Float32Array, false]];

/** A geometry with room for `nv` vertices and `nt` triangles, holding nothing yet: a slot's level, filled by
 *  setHumanLevel. Its bytes on the GPU in `bytes`. `close`: room for the close level's own attribute too */
function humanRoom(nv: number, nt: number, close = false): { geom: THREE.InstancedBufferGeometry; bytes: number } {
  const g = new THREE.InstancedBufferGeometry();
  let bytes = nt * 6;
  for (const [name, b, items, A, norm] of close ? CLOSE_PLANES : HUMAN_PLANES) {
    g.setAttribute(name, new THREE.BufferAttribute(new A(nv * items), items, norm).setUsage(THREE.DynamicDrawUsage));
    bytes += nv * b;
  }
  const idx = new THREE.BufferAttribute(new Uint16Array(nt * 3), 1).setUsage(THREE.DynamicDrawUsage);
  // (what is drawn is the outfit's triangles, not the room's: the index's count, which three draws to, and which every
  // geometry sharing the index, the cast shadow's and the game's people's, sees: drawnTo)
  drawnTo(idx, 0);
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.3);
  g.instanceCount = 0;
  return { geom: g, bytes };
}

/** An Adam outfit's level `L` from its file `buf` into `g` (a slot's, humanRoom): each attribute's bytes copied whole,
 *  and only they sent to the GPU on its next draw */
export function setHumanLevel(g: THREE.BufferGeometry, buf: ArrayBuffer, L: LodRec & { uv?: boolean }): void {
  const n = L.nv;
  let at = L.v;
  for (const [name, b] of L.uv ? CLOSE_PLANES : HUMAN_PLANES) {
    const a = g.attributes[name] as THREE.BufferAttribute, arr = a.array as ArrayLike<number> & ArrayBufferView;
    new Uint8Array(arr.buffer, arr.byteOffset, n * b).set(new Uint8Array(buf, at, n * b));
    a.clearUpdateRanges();
    a.addUpdateRange(0, n * a.itemSize);
    a.needsUpdate = true;
    at += n * b;
  }
  const idx = g.index!, nt3 = (L.nt ?? 0) * 3;
  (idx.array as Uint16Array).set(new Uint16Array(buf, L.i, nt3));
  idx.clearUpdateRanges();
  idx.addUpdateRange(0, nt3);
  idx.needsUpdate = true;
  drawnTo(idx, nt3);
}

/** an index's count, which three r186 draws to (WebGLRenderer renderBufferDirect: `Math.min(drawEnd, index.count)`). Its
 *  types have it read-only, as it is the array's length for an attribute made whole; a slot's index has room for any
 *  outfit and holds one. */
function drawnTo(idx: THREE.BufferAttribute, n: number): void {
  (idx as { count: number }).count = n;
}

/** one Adam outfit's level as a geometry of its own (the drivers': src/npc/driver.ts) */
export function humanGeometry(buf: ArrayBuffer, L: LodRec & { uv?: boolean }): { geom: THREE.InstancedBufferGeometry; bytes: number } {
  const r = humanRoom(L.nv, L.nt ?? 0, !!L.uv);
  setHumanLevel(r.geom, buf, L);
  return r;
}

export interface HumanSlots {
  meta: HumansJson;
  /** [slot][level]: near (null where the preset draws no near level), middle, far, and close: Adam's LOD 0 (null without
   *  `close`); empty until the window puts an outfit in */
  lods: (THREE.InstancedBufferGeometry | null)[][];
  /** the nearest few are drawn as Adam's LOD 0 (Quality.humanClose, lifeFull), the others near by as the near level */
  close: boolean;
  /** what the people's program draws of Adam's (PeopleLook.dm) */
  dm: DmLook;
  bytes: number;
}

/** Adam's people's own in the people's program (src/npc/materials.ts): their face presets' table (null: each body
 *  the face it was made with), and for the close level, Adam's LOD 0, the fabrics it wears (null: none) */
export interface DmLook { faces: THREE.DataTexture | null; cloth: THREE.DataArrayTexture | null; clothN: THREE.DataArrayTexture | null; facePresets: number;
  /** the brows and lips in the close level's skin (null: none), and where in hm08's UV: u0, v0, 1 / its width, 1 / its height */
  marks: THREE.DataTexture | null; markBox: THREE.Vector4 }

/** Adam's index and `slots` slots, each with room for the largest outfit at each level the preset draws (`detail`
 *  as loadPeople's: the near level at 2 and above; `close`: Adam's LOD 0 with it, for the nearest few,
 *  Quality.humanClose, lifeFull), and their faces' and fabrics' textures (`faces`: Quality.humanFaces; `cloth`: the fabrics'
 *  size, Quality.humanCloth: 0 none) */
export async function loadHumans(root: string, slots: number, detail: number, close = false, faces = false, cloth = 0): Promise<HumanSlots> {
  const meta = await json<HumansJson>(root + 'humans/index.json');
  setSkelFits(meta.bodies);
  setSkelEyes(meta.bodies);
  let bytes = 0;
  const near = detail >= 2, lod0 = near && close && meta.max.length > 3;
  const lods: (THREE.InstancedBufferGeometry | null)[][] = [];
  for (let s = 0; s < slots; s++) {
    lods.push([0, 1, 2, 3].map((k) => {
      if ((k === 3 && !lod0) || (k === 0 && !near)) return null;
      const m = meta.max[k], r = humanRoom(m[0], m[1], k === 3);
      bytes += r.bytes;
      return r.geom;
    }));
  }
  const dm: DmLook = { faces: null, cloth: null, clothN: null, facePresets: 0, marks: null, markBox: new THREE.Vector4() };
  const F = meta.faces, C = meta.fabrics, M = meta.marks, size = cloth >= 2 ? '512' : '256';
  const [fb, cb, mb] = await Promise.all([faces && F ? bin(root + 'humans/' + F.file) : null, lod0 && cloth > 0 && C?.files[size] ? bin(root + 'humans/' + C.files[size]) : null,
    lod0 && faces && M ? bin(root + 'humans/' + M.file) : null]);
  if (mb && M) {
    // (the brows and lips: in the close level's skin, which carries hm08's UV; mipmapped, so a face far off reads them
    // as the shade they make)
    const t = new THREE.DataTexture(new Uint8Array(mb), M.width, M.height, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    dm.marks = t;
    dm.markBox.set(M.box[0], M.box[1], 1 / (M.box[2] - M.box[0]), 1 / (M.box[3] - M.box[1]));
    bytes += Math.round(mb.byteLength * 4 / 3);
  }
  if (fb && F) {
    // (a row a face vertex, 32 texels: no filtering, fetched by texel)
    const t = new THREE.DataTexture(new Uint16Array(fb), F.width, F.height, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    dm.faces = t;
    dm.facePresets = F.presets;
    bytes += fb.byteLength;
  }
  if (cb && C) {
    // (the colour and roughness, then the normal: a layer a fabric, mipmapped on the GPU, read through the anti-tiling
    // sampler, src/render/antiTile.ts)
    const n = +size, L = C.layers, cBytes = n * n * 4 * L;
    const arr = (data: Uint8Array, format: THREE.PixelFormat, srgb: boolean) => {
      const t = new THREE.DataArrayTexture(data, n, n, L);
      t.format = format;
      t.type = THREE.UnsignedByteType;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      t.unpackAlignment = format === THREE.RGFormat ? 2 : 4;
      t.needsUpdate = true;
      return t;
    };
    dm.cloth = arr(new Uint8Array(cb, 0, cBytes), THREE.RGBAFormat, true);
    dm.clothN = arr(new Uint8Array(cb, cBytes, n * n * 2 * L), THREE.RGFormat, false);
    bytes += Math.round(cb.byteLength * 4 / 3);
  }
  return { meta, lods, close: lod0, dm, bytes };
}

/** an outfit's files: its near level's where the preset draws it (null where not), Adam's LOD 0 (`close`; null where not),
 *  its middle and far levels' */
export interface OutfitFiles { near: ArrayBuffer | null; close: ArrayBuffer | null; rest: ArrayBuffer }
export async function fetchOutfit(root: string, o: HumanOutfit, near: boolean, close = false): Promise<OutfitFiles> {
  const [n, c, rest] = await Promise.all([near ? bin(`${root}humans/${o.file}.0.bin`) : null, near && close && o.lods[3] ? bin(`${root}humans/${o.file}.c.bin`) : null, bin(`${root}humans/${o.file}.bin`)]);
  return { near: n, close: c, rest };
}

/** numbers per variant in PeopleModels.variants */
export const VTAB = 6;

/** `variants`: how many of the people built here the preset shows, `own` how many of Kobina's Sketchfab ones (after
 *  them); `detail` as for the vehicles (the middle level is loaded on every preset: the lowest draws it for whoever is
 *  within a few metres) */
/** `art`: Quality.lifeArt (painted faces on the nearest people, prints at the near and middle levels) */
/** `close`: the Sketchfab people's close level is drawn (Quality.lifeClose): its file is fetched */
export async function loadPeople(root: string, variants: number, own: number, detail: number, art: boolean, close = false, shapes = 0, fingersOn = true, bars = 0): Promise<PeopleModels> {
  const [read, buf, buf0] = await Promise.all([json<PeopleJson>(root + 'people.json'), bin(root + 'people.bin'),
    detail >= 2 ? bin(root + 'people0.bin') : Promise.resolve(null)]);
  // (Quality.barLife: the bars' motions after the pack's own)
  const bar = bars > 0 ? await fetchBar(root, read.nb, read.skeletons ?? 1, bars) : null;
  const meta: PeopleJson = bar ? { ...read, frames: read.frames + bar.meta.frames, ...barMeta(read.clips, read.frames, read.fingers, bar) } as PeopleJson : read;
  const buf00 = close && own > 0 && meta.closeFile ? await bin(root + meta.closeFile).catch(() => null) : null;
  // the faces where there is a level close enough to show them: the near one, or the middle one where that is the nearest
  // (none for Adam's people, the only ones where `variants` and `own` are 0: their faces are their own)
  const [faces, forms] = art && detail >= 1 && meta.faces && variants + own > 0
    ? await Promise.all([image(root + meta.faces.file, 2), meta.faces.forms ? image(root + meta.faces.forms, 2, false) : null]) : [null, null];
  let bytes = (faces?.bytes ?? 0) + (forms?.bytes ?? 0);
  const lods: (THREE.BufferGeometry | null)[][] = [];
  const cutGeoms: (THREE.InstancedBufferGeometry | null)[][] = [];
  const shown = [...meta.variants.filter((V) => !V.own).slice(0, variants), ...meta.variants.filter((V) => V.own).slice(0, own)].slice(0, MAX_VARIANT);
  const vtab = new Float32Array(MAX_VARIANT * VTAB);
  for (let v = 0; v < shown.length; v++) {
    const V = shown[v];
    const mk = (b: ArrayBuffer, L: LodRec) => { const r = personGeometry(b, L, meta.vertex); bytes += r.bytes; return r.geom; };
    const closeGeom = buf00 && V.lods[3] ? mk(buf00, V.lods[3]) : null;
    const nearGeom = buf0 ? mk(buf0, V.lods[0]) : null;
    lods.push([nearGeom, mk(buf, V.lods[1]), mk(buf, V.lods[2]), closeGeom]);
    cutGeoms.push(lods[v].map((g) => { const r = V.own && g ? cutGeometry(g) : null; if (r) bytes += r.index!.array.byteLength; return r; }));
    // what it wears, as the simulation's bits (wasm/accra-sim ped.rs VK_*), and its closed shoe
    // (and from bit 10 the garments it has for some to wear: ped.rs G_*)
    const kind = (V.dress ? 1 : 0) | (V.skirt ? 2 : 0) | (V.suit ? 4 : 0) | (V.formal ? 8 : 0) | (V.sport ? 16 : 0) | (V.load ? 32 : 0) | (V.print ? 64 : 0)
      | (V.beach ? 128 : 0) | (V.own ? 256 : 0) | (closeGeom ? 512 : 0) | ((V.garments ?? 0) & 63) * 1024;
    vtab.set([V.female ? 1 : 0, V.walk, kind, V.closed === 'leather' ? 1 : V.closed === 'flat' ? 2 : 0, V.stride ?? 1, (V.skel ?? 0) * meta.frames], v * VTAB);
  }
  const dog = meta.dog.lods.map((L) => { const r = personGeometry(buf, L, meta.vertex); bytes += r.bytes; return r.geom; });
  // the clips: per frame a row of bones, three RGBA half-float texels a bone (a 3 x 4 matrix by rows), then for each
  // other skeleton one texel a bone (where it is: it turns as the rig's does)
  // (frames past ANIM_BAND go in a band of columns beside the first, and so on: WebGL2 promises 2048 rows, and the clips
  // passed them on 7 Nov 2026 with the street's manners. src/npc/materials.ts skinGlsl reads a frame's band)
  const w = meta.nb * 3 + meta.nb * ((meta.skeletons ?? 1) - 1);
  const bands = Math.ceil(meta.frames / ANIM_BAND), rowsTex = Math.min(meta.frames, ANIM_BAND);
  const packed = new Uint16Array(buf.slice(meta.anim, meta.anim + read.frames * w * 8));
  const src = bar ? withBar(packed, read.frames, w, bar) : packed;
  const texels = bands > 1 ? new Uint16Array(w * bands * rowsTex * 4) : src;
  if (bands > 1) for (let f = 0; f < meta.frames; f++) texels.set(src.subarray(f * w * 4, (f + 1) * w * 4), ((f % ANIM_BAND) * w * bands + Math.floor(f / ANIM_BAND) * w) * 4);
  const anim = new THREE.DataTexture(texels, w * bands, rowsTex, THREE.RGBAFormat, THREE.HalfFloatType);
  anim.minFilter = anim.magFilter = THREE.NearestFilter;
  anim.generateMipmaps = false;
  anim.needsUpdate = true;
  bytes += texels.byteLength;
  const clips = new Float32Array(N_CLIP * 3);
  meta.clips.slice(0, N_CLIP).forEach((c, k) => clips.set([c.row, c.len, c.stride], k * 3));
  // the hand shapes (src/npc/fingers.ts): made once here, for every skeleton
  // (off, Quality.lifeFingers: no texture; a finger bone is drawn with its hand)
  const fingers = meta.fingers && fingersOn ? { tex: fingerTexture(meta.fingers, meta.skeletons ?? 1), grips: gripRows(meta.fingers, meta.clips) } : null;
  const holds = meta.fingers?.holds && Object.values(meta.fingers.grips).some((g) => g > 3) ? fingers ?? { tex: fingerTexture(meta.fingers, meta.skeletons ?? 1), grips: gripRows(meta.fingers, meta.clips) } : null;
  if (fingers ?? holds) bytes += FINGER_W * (meta.skeletons ?? 1) * N_SHAPE * 16;
  const restOf = (female: boolean) => { const V = meta.variants.find((x) => x.own && x.female === female && x.skel !== undefined); return V ? meta.fingers?.rest[V.skel!] ?? null : null; };
  return { fingerRest: fingersOn ? { m: restOf(false), f: restOf(true) } : { m: null, f: null }, lods, cuts: cutGeoms, dog, dogParts: meta.dog.parts, dogPivots: meta.dog.pivots, anim, clips, variants: vtab, names: shown.map((V) => V.name), bytes,
    // (the levels' reach is the simulation's: wasm/accra-sim/src/out.rs. The near level reaches 13 m at detail 2 and 20 m
    // at 3; where the middle level is the nearest, faces are drawn on it within 9 m)
    look: { frames: meta.frames, animW: bands > 1 ? w : 0, skirtUnit: meta.skirtUnit ?? 0, sheet: meta.faces ?? null, faces: faces?.tex ?? null, forms: faces ? forms?.tex ?? null : null, faceFar: detail >= 3 ? 20 : detail === 2 ? 13 : 9, faceLevel: detail >= 2 ? 0 : 1, prints: art,
      childUnit: meta.vertex >= 32 ? meta.childUnit ?? 0.0005 : 0, heads: shapes > 0 ? meta.heads ?? null : null, grooves: shapes > 1, hair: meta.hair ?? null,
      lengths: meta.lengths ?? null, cloth: meta.cloth ?? null, fingers, holds, fingerBones: !!meta.fingers },
    download: (bar?.bin.byteLength ?? 0) + buf.byteLength + (buf0?.byteLength ?? 0) + (buf00?.byteLength ?? 0) + (faces?.download ?? 0) + (forms?.download ?? 0) };
}
