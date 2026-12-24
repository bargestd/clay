// The accra-human worker's messages (src/human/worker.ts). Every request carries an id and its reply the same id;
// requests are answered in the order sent. A request about a DNA carries the DNA, as JSON text or the binary form;
// the worker validates it (a repeat of the text set last is not validated again) and answers with what the validator
// changed. A DNA the validator refuses gets a 'refused' reply and changes nothing. Mesh-sized answers are typed
// arrays, copied out of wasm memory and transferred.
import type { MeasurementPins } from './dna.gen';
import type { LayerShapeSetup } from './baseLayer';
import type { FormAsk, FormBody, LayerForm } from './layerForm';
import type { ShoePress } from './wardrobe/shoes/shoe';
import type { HairBudget } from './levelSpec';

/** MeasurementPins' keys in the order the worker's measurements come back (wasm/accra-human/src/measure.rs NAMES) */
export const MEASURES = [
  'height', 'chest', 'waist', 'hips', 'inseam', 'armLength', 'shoulderWidth', 'neck', 'headCircumference', 'handLength',
  'footLength',
] as const satisfies readonly (keyof MeasurementPins)[];
export type MeasureName = (typeof MEASURES)[number];

/** a DNA: canonical or not, JSON text or the binary form (wasm/accra-human/src/dna.rs) */
export type DnaInput = string | Uint8Array;

/**
 * a parameter as the affected set names it (ADR-0001): 'body.age', 'body.sex', 'body.height', 'body.weight',
 * 'body.muscle', 'body.bodyFat', 'body.definition', 'body.proportions:<control>', 'body.regionalShape:<control>',
 * 'face.presetBlend:<index>', 'face.regionBlends:<region>:<index>'
 */
export type ParamName = string;

export type HumanRequest =
  /** make the Human from the pack in this folder (an absolute URL, or one relative to the worker's location) */
  | { id: number; type: 'load'; url: string; light?: boolean; /** Adam's wasm compiled once by the kit (a pooled worker's) */ module?: WebAssembly.Module }
  /** a pooled person gone (Adam's pool, src/human/pool.ts): its slot's Human freed */
  | { id: number; type: 'drop' }
  /** pose 'street': posed into the street rig's rest (arms hanging, palms in) for Clay's clips (ADR-0008); the bake
   *  then carries the street skeleton's joints */
  | { id: number; type: 'bake'; dna: DnaInput; pose?: 'morphed' | 'street'; expr?: boolean; levels?: boolean }
  | { id: number; type: 'affected'; dna: DnaInput; param: ParamName }
  /** solve the DNA's own pins (body.measurementsLocked) */
  | { id: number; type: 'solve'; dna: DnaInput }
  | { id: number; type: 'encode'; dna: DnaInput }
  /** the canonical JSON of a DNA (from the binary form, or text to canonicalise) */
  | { id: number; type: 'canonical'; dna: DnaInput }
  /** pose the DNA's street body (ADR-0003, wasm/accra-human/src/pose.rs) by the street's 18 bones' 3 × 4 matrices (by
   *  rows, street rest to pose, on the body's own joints: Clay's ownMatrices). The full rig is made for the DNA on its
   *  first pose (a street bake and its corrective shapes) and kept until the DNA changes */
  | { id: number; type: 'pose'; dna: DnaInput; street: Float32Array; skin?: Skin; extra?: Float32Array }
  /** the full rig's bone matrices alone for a street pose (Human.pose_bones: no skinning, no normals, no finish), for
   *  a body skinned on the GPU on the full rig (gpuSkin.ts FullPalette, the near levels); `extra` as a pose's */
  | { id: number; type: 'bones'; dna: DnaInput; street: Float32Array; extra?: Float32Array }
  /** the placed shoes' press made at the shoes' still pose (`street` and `extra`: their heel's pitch and its toes bent
   *  back, heel.ts) on the full rig, as a pose's is (finish.ts), and taken back to the rest the poses skin from
   *  (Human.unskin_moves): for a body skinned on the GPU on the full rig (gpuSkin.ts FullPalette, spawn.ts) */
  | { id: number; type: 'restPress'; dna: DnaInput; street: Float32Array; extra?: Float32Array; shoes: ShoePress }
  /** what the worker does to each pose after skinning it, so the page only draws it (a crowd's person: spawn.ts; the
   *  window never asks): the placed shoes' press (null: none) and the base layer's shape (null: none, or not shown),
   *  each with its version, which the pose's Finished carries back */
  | { id: number; type: 'finish'; shoes: ShoePress | null; shoesKey: number; layer: LayerShapeSetup | null; layerKey: number; form?: number;
      /** finished by finish.ts in TypeScript, not its Rust port (finish.rs; the same answer to the byte): the A/B's */ ts?: boolean }
  /** a switch of the body's level's base layer made here (a crowd's person: spawn.ts, layerForm.ts makeForm), its
   *  number `seq`; the body it is made on sent with the first and again when it changes (null: the one sent last). A
   *  'finish' naming its number (`form`) shapes the poses with its layer */
  | { id: number; type: 'form'; seq: number; body: FormBody | null; ask: FormAsk }
  /** make the DNA's full rig now (as a first pose would) and say where its street skeleton stands (ADR-0013: the
   *  editor poses on the body's own joints) */
  | { id: number; type: 'rig'; dna: DnaInput }
  /** the DNA's street rest (its street bake's render positions and normals, the rest its street skin's poses move:
   *  gpuSkin.ts), for a body skinned on the GPU */
  | { id: number; type: 'streetRest'; dna: DnaInput }
  /** the shared far body (farbody.rs, farBody.ts): the DNA's street rest at the far level's vertices fitted by each
   *  variant's (their DNA's texts), scaled about the feet */
  | { id: number; type: 'farFit'; dna: string; variants: string[] }
  /** the street's levels cut again from the pack's body to these budgets (levelSpec.ts specNumbers, cut.rs): the Adam
   *  window's Levels panel. This worker's people draw them from now; nothing is written */
  | { id: number; type: 'recut'; spec: Float32Array }
  /** the live drag preview (ADR-0001 as amended in Phase 4): the DNA's bake, and the slopes of its positions and
   *  normals for one parameter, stepped `up` and `down` (0 at a bound) */
  | { id: number; type: 'live'; dna: DnaInput; param: ParamName; up: number; down: number };

/**
 * how a pose is skinned: 'street' Clay's own program (18 bones, 4 influences); 'full' the full rig with its twist
 * bones; 'corrected' the full rig with its pose-space correctives (the editor's); 'dq' dual quaternions on the full
 * rig (the correctives' reference)
 */
export type Skin = 'street' | 'full' | 'corrected' | 'dq';
export const SKINS: readonly Skin[] = ['street', 'full', 'corrected', 'dq'];

/** a drag of dc shows position + max(dc, 0)·slope up + min(dc, 0)·slope down (normals likewise, renormalised) */
export interface Live {
  /** the hash of the DNA's own bake (the base the slopes start from) */
  hash: number;
  /** 3 per vertex: the DNA's bake */
  position: Float32Array;
  normal: Float32Array;
  /** 4 × 3 per vertex, one after the other: positions up, positions down, normals up, normals down (per unit) */
  slopes: Float32Array;
  ms: number;
}

export interface Posed {
  /** the determinism hash of the posed body */
  hash: number;
  /** 3 per vertex, metres */
  position: Float32Array;
  /** 3 per vertex, from the posed surface */
  normal: Float32Array;
  /** the full rig's bones' skin matrices: 12 per bone (3 × 4 by rows, street rest to pose; RigInfo.bones' order) */
  bones: Float32Array;
  /** the map the hair rides when the full rig skins it (Human.pose_hair_head: the full rig's head after the street
   *  head's map from the rest; 3 × 4 by rows, the body's rest to the pose); absent at the street's skin */
  hairHead?: Float32Array;
  /** in the worker, the full rig's making included when it happened (prepareMs) */
  ms: number;
  prepareMs?: number;
  /** what the worker did to it after the skinning ('finish'; none asked: absent) */
  finished?: Finished;
}

/** a pose as its worker finished it (finish.ts): `position` already squeezed and pressed into the shoes; the layer's
 *  shape over it; its bounds */
export interface Finished {
  /** the shoes' press's version it was pressed with (-1: not pressed), and their hide (the triangles inside them) */
  shoes: number;
  shoeHide: Uint32Array | null;
  /** the layer setup's version it was shaped with (-1: none), and the shape (null: the layer not shown, not shaped):
   *  render vertices, as the figure's layer geometry has them; `out*` the shape kept outside the skin */
  layer: number;
  shape: { pos: Float32Array; nrm: Float32Array; outPos: Float32Array | null; outNrm: Float32Array | null } | null;
  /** the posed skin's box (min x y z, max x y z) and sphere (centre x y z, radius), as three's computeBoundingBox and
   *  computeBoundingSphere make them (doubles, as their vectors hold them) */
  bounds: Float64Array;
  /** the worker's time for this (ms) */
  ms: number;
}

/** a DNA's street skeleton, for posing on the body's own joints (ADR-0013) */
export interface RigInfo {
  /** the street bake's determinism hash */
  hash: number;
  /** the 48 street joints in the street rest (Clay's 18, then the fingers'), 3 per bone */
  street: Float32Array;
  /** each street bone's map from the body's rest (the morphed bake's) to the street rest: 12 per bone (3 × 4 by rows) */
  fromRest: Float32Array;
  /** the full rig's bones, rig.json's order (the extra turns' and Posed.bones') */
  bones: string[];
  /** each foot's toes' joints in the body's rest, their middle: the left's, then the right's (the placed shoes') */
  toes: Float32Array;
  ms: number;
}

export interface DnaReport {
  ok: true;
  /** what the validator changed: a clamp, a default filled in, an unknown field dropped */
  issues: { path: string; what: string }[];
  /** control names and preset ids the pack doesn't know (kept in the DNA, moving nothing) */
  unknown: string[];
  /** the stature the bake has (crown to sole, m) */
  statureM: number;
  /** the stature the DNA's age, sex and height ask for, before the body and face controls (m) */
  askedStatureM: number;
  /** the uniform scale the stature calibration applies */
  scale: number;
  /** the face's Mahalanobis distance in the plausibility space; past `unusual` the editor says so. The identity block
   *  (ADR-0009): its distance from the mean face (whitened), the sculpt's worst miss (mm), the nearest source identity
   *  (whitened; −1 with none), whether the guard pushed the face out to dMin, and the face's scale (k_face × the stature
   *  scale: a sculpt offset of 1 mm moves its landmark this many mm) */
  face: {
    d: number; sampleMax: number; unusual: number;
    identityD: number; sculptMissMm: number; nearestSource: number; pushed: boolean; dMin: number; faceScale: number;
  };
}

export interface DnaRefused {
  ok: false;
  refused: string;
}

/** the pack's fixed topology: read once */
export interface Topology {
  vertices: number;
  targets: number;
  /** 2 per vertex */
  uv: Float32Array;
  /** 3 per triangle, counter-clockwise from the front */
  index: Uint32Array;
  /** the street skin (the full rig's weights folded onto Clay's bones, ADR-0004): 4 bones and 4 weights per vertex;
   *  `full` the full rig's skin as its poses skin it (pose.rs Influences::cut): 8 bones (rig.json's order) and weights a
   *  vertex, the missing at no weight (gpuSkin.ts, the near levels on the GPU) */
  skin: { bones: string[]; parent: number[]; index: Uint8Array; weight: Float32Array; full?: { index: Uint8Array; weight: Float32Array; bones: number; /** the full rig's head (placed glasses) */ head: number } };
  /** the triangle groups, (first index, index count) pairs: the body, then each face part in `parts`' order */
  groups: Uint32Array;
  /** the face's parts (face.json, ADR-0009): id, kind ('eyes' | 'teeth' | 'tongue' | 'lashes'), its texture's file */
  parts: { id: string; kind: string; texture: string }[];
  /** per vertex: its face region (FACE_REGIONS' index), 255 for none (a part's vertices: none) */
  regions: Uint8Array;
  /** the street's levels (levels.bin, ADR-0014), when the pack has them: close, near, middle, far */
  levels?: LevelTopology[];
  /** what the head's hair may cost at each kind of level (levels.json `hair`, hair/lod.ts setHairMost); none: the code's */
  hairMost?: HairBudget;
  /** the expressions (expressions.json, ADR-0010): the shapes in order (the ARKit 52, then idle life's internal ones),
   *  and the looks: a look shape turns its eye (yaw toward +x, the person's left; pitch up; degrees at 1) */
  expressions: {
    /** a corrective fires at the product of its pair's (`of`) weights; an `always` shape is always at 1 (the lips'
     *  seal: hm08's lips rest apart, ICT's shut) */
    shapes: { name: string; kind: 'arkit' | 'internal' | 'corrective'; of?: [string, string]; always?: boolean }[];
    looks: { shape: number; eye: 'l' | 'r'; yawDeg: number; pitchDeg: number }[];
    /** the visemes (Meta's 15) as ARKit weights */
    visemes: Record<string, Record<string, number>>;
    /** the presets: FACS units and the ARKit weights they make */
    presets: Record<string, { facs: Record<string, number>; arkit: Record<string, number> }>;
    /** the age-scaled cap (PROMPT §6): every weight but the exempt, capped by age (years, cap) rows, linear between */
    limits: { exempt: string[]; byAge: [number, number][] };
  };
}

/** a street level (wasm/accra-human/src/levels.rs, ADR-0014): cut offline from the editor's topology, so each level
 *  vertex is one of the bake's render vertices; fixed per pack */
export interface LevelTopology {
  name: 'close' | 'near' | 'middle' | 'far';
  vertices: number;
  /** 3 per triangle, counter-clockwise from the front, into the level's vertices */
  index: Uint32Array;
  /** 2 per level vertex; null at the far level (colour per vertex) */
  uv: Float32Array | null;
  /** per level vertex: the render vertex it gathers (so any per-vertex attribute of the editor's carries over) */
  render: Uint32Array;
  /** the triangle groups: part -1 the body, else Topology.parts' index; first index and index count */
  groups: { part: number; first: number; count: number }[];
  /** the influences kept, and whether the fingers fold into the hands (Clay's 18-bone street rig) */
  influences: number;
  fold: boolean;
  /** 4 street bones (Topology.skin.bones' order, heaviest first) and 4 weights per level vertex; the unused weigh 0 */
  skin: { index: Uint8Array; weight: Float32Array };
}

/** a level's bake: gathered from the editor's */
export interface LevelBake {
  position: Float32Array;
  normal: Float32Array;
  /** null without UVs (the far level) */
  tangent: Float32Array | null;
}

/** the expressions carried onto a character (wasm/accra-human/src/expr.rs), for the GPU: per vertex a list of
 *  (shape, move, normal change) entries; the vertex adds Σ w[shape]·move at rest, before any skinning */
export interface ExprCarry {
  /** 2 per vertex: its first entry, its entry count */
  offsets: Float32Array;
  /** 8 per entry (two RGBA texels): dx, dy, dz, shape, then the normal's change nx, ny, nz, shape */
  entries: Float32Array;
  /** per vertex: 0, or 1 / 2 for the left / right eyeball (a look turns them about their centres) */
  eyeFlags: Uint8Array;
  /** the eyeballs fitted: left then right, [cx, cy, cz, r] each (m) */
  eyes: number[];
  /** the seal (expr.rs): 3 per vertex, its hold (0: none), its rest gap to the eyeball (m) and its side (0 left, 1 right) */
  seal: Float32Array;
  /** the eyeballs' outer radii by direction in their rest frames (m): left then right, rows (θ from the gaze, by
   *  stepDeg[0]) of cols (φ = atan2(y, x), by stepDeg[1]) */
  sealTable: Float32Array;
  sealDims: { rows: number; cols: number; stepDeg: [number, number] };
  /** the blinks' scale on this character (left, right): the blinks' moves are carried scaled already */
  blinkGain: [number, number];
  /** the face's size against the pack's base (the moves are scaled by it) */
  scale: number;
  /** the longest list */
  most: number;
  ms: number;
}

export interface Bake {
  /** the determinism hash: the same DNA and pack give the same hash on every machine, natively and here */
  hash: number;
  /** 3 per vertex, metres, feet on y = 0 */
  position: Float32Array;
  /** 3 per vertex */
  normal: Float32Array;
  /** 4 per vertex; w is the bitangent's handedness (glTF) */
  tangent: Float32Array;
  /** the face's landmarks (face.json's order): 3 each as baked, then 3 each without the sculpt; a rest bake only */
  landmarks?: Float32Array;
  /** cm, in MEASURES' order */
  measures: Float32Array;
  /** a street bake: the street skeleton's joints in the rest, 3 per bone (Topology.skin.bones' order) */
  street?: Float32Array;
  /** a rest bake asked with `expr`: the expressions carried onto it */
  expr?: ExprCarry;
  /** a bake asked with `levels`: every street level gathered from it (Topology.levels' order), and the gather's ms */
  levels?: LevelBake[];
  levelsMs?: number;
  /** in the worker: validate (unless a repeat), weights, bake, measure, copies */
  ms: number;
}

export interface SolveReport {
  ok: true;
  pins: number;
  converged: boolean;
  /** the pins' worst relative error at the end, % */
  worstPct: number;
  iterations: number;
  evaluations: number;
  /** cm, every measurement, before and after */
  before: Record<MeasureName, number>;
  after: Record<MeasureName, number>;
  /** the values the solve would set; the DNA stays the caller's */
  changed: { field: 'body.height' | 'body.proportions'; key?: string; before: number; after: number }[];
}

export interface Affected {
  /** target ids, ascending */
  ids: Uint32Array;
  /** each target's weight at this DNA */
  weights: Float32Array;
  /** each weight's rate of change per unit of the parameter (exact for a control; a slope for a macro) */
  rates: Float32Array;
  scale: number;
  scaleRate: number;
}

export type HumanReply =
  /** `topology` is null (typed as there, for every asker but a pooled slot's) for a pooled slot's load that said it
   *  has it (`light`): only spawn.ts asks so, and reads nothing from the answer */
  | { id: number; type: 'load'; topology: Topology; ms: number }
  | { id: number; type: 'drop' }
  /** the levels as cut, and their file (levels.bin) for the clothes' worker */
  | { id: number; type: 'recut'; levels: LevelTopology[]; bytes: Uint8Array; ms: number }
  | { id: number; type: 'refused'; report: DnaRefused }
  | { id: number; type: 'bake'; report: DnaReport; bake: Bake }
  | { id: number; type: 'affected'; report: DnaReport; affected: Affected }
  | { id: number; type: 'solve'; report: DnaReport; solve: SolveReport }
  | { id: number; type: 'encode'; report: DnaReport; bytes: Uint8Array }
  | { id: number; type: 'canonical'; report: DnaReport; dna: string }
  | { id: number; type: 'pose'; report: DnaReport; posed: Posed }
  /** 12 a full bone (3 × 4 by rows, street rest to pose, rig.json's order) */
  | { id: number; type: 'bones'; report: DnaReport; bones: Float32Array; hairHead: Float32Array; ms: number }
  /** the render vertices the press moved, their moves in the rest (3 each), and the hide made at the still pose (null:
   *  none) */
  | { id: number; type: 'restPress'; report: DnaReport; moved: Uint32Array; moves: Float32Array; hide: Uint32Array | null; ms: number }
  | { id: number; type: 'finish' }
  | { id: number; type: 'form'; form: LayerForm }
  | { id: number; type: 'rig'; report: DnaReport; rig: RigInfo }
  | { id: number; type: 'streetRest'; report: DnaReport; position: Float32Array; normal: Float32Array; ms: number }
  /** each variant's fit, 4 a variant: [scale, median, 95th percentile, farthest] (m); the best by its 95th (-1: none),
   *  its far rest and that rest's own normals; the person's own far rest and its normals */
  | { id: number; type: 'farFit'; report: DnaReport; best: number; fits: Float32Array; position: Float32Array | null; normal: Float32Array | null;
      own: Float32Array; ownNormal: Float32Array; ms: number }
  | { id: number; type: 'live'; report: DnaReport; live: Live }
  | { id: number; type: 'error'; message: string };
