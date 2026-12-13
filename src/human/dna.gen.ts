// Generated from wasm/accra-human/src/schema.rs by `cargo run --example dna_ts --locked -- --write`.
// Do not edit: `cargo test` fails when this file and the schema differ.

export const DNA_SCHEMA_VERSION = 1;

export type Color = [r: number, g: number, b: number];
export type HairColour = [melanin: number, redness: number, grey: number];
export type Vec3 = [x: number, y: number, z: number];

export type FaceRegion = 'brow' | 'eyes' | 'nose' | 'cheeks' | 'mouth' | 'jaw' | 'chin' | 'ears';
export const FACE_REGIONS = ['brow', 'eyes', 'nose', 'cheeks', 'mouth', 'jaw', 'chin', 'ears'] as const;

export type BodyHairRegion = 'chest' | 'abdomen' | 'back' | 'shoulders' | 'arms' | 'forearms' | 'legs' | 'hands' | 'feet';
export const BODY_HAIR_REGIONS = ['chest', 'abdomen', 'back', 'shoulders', 'arms', 'forearms', 'legs', 'hands', 'feet'] as const;

export type MakeupLayerName = 'foundation' | 'blush' | 'eyeshadow' | 'eyeliner' | 'lips';
export const MAKEUP_LAYER_NAMES = ['foundation', 'blush', 'eyeshadow', 'eyeliner', 'lips'] as const;

export interface HumanDNA {
  schemaVersion: number;
  /** the targets and meshes this DNA was authored against */
  assetBundleVersion: string;
  /** for procedurally generated people */
  seed?: number;
  body: HumanBody;
  face: HumanFace;
  skin: HumanSkin;
  eyes: HumanEyes;
  mouth: HumanMouth;
  nails: HumanNails;
  /** owned by the hair system */
  hair: HairLibraryRef;
  facialHair?: HairLibraryRef;
  eyebrows: HairLibraryRef;
  eyelashes: HairLibraryRef;
  bodyHair: Partial<Record<BodyHairRegion, BodyHair>>;
  /** body hair takes the head hair's colour */
  colorFromHair: boolean;
  /** owned by the clothing library */
  wardrobe?: WardrobeRef[];
  /** parameter groups locked against randomise and blend */
  pins: string[];
  /** a designer's label (never shown as a person's identity) */
  name?: string;
  /** designer-editable tags */
  tags?: string[];
}

export interface HumanBody {
  /** years, continuous (0–100 years, default 30) */
  age: number;
  /** 0 female .. 1 male, a continuous blend (0–1, default 0.5) */
  sex: number;
  /** normalised; the editor shows cm (0–1, default 0.5) */
  height: number;
  /** normalised mass for the height (0–1, default 0.5) */
  weight: number;
  /** 0–1, default 0.5 */
  muscle: number;
  /** independent of weight where plausible (0–1, default 0.5) */
  bodyFat: number;
  /** how far the muscles show through the skin: 0 as the mesh makes them .. 1 ripped (ADR-0044) (0–1, default 0) */
  definition?: number;
  /** proportion controls by name (limb lengths, torso, shoulders, hips, neck, hands, feet), -1..1 */
  proportions: Record<string, number>;
  /** regional controls by name (chest, abdomen, glutes...), -1..1 (the bust's and the seat's fuller ones to 2) */
  regionalShape: Record<string, number>;
  /** measurements pinned in the measurement UI */
  measurementsLocked?: MeasurementPins;
}

export interface MeasurementPins {
  /** stature, floor to crown (40–230 cm, default 170) */
  height?: number;
  /** chest or bust girth (30–200 cm, default 95) */
  chest?: number;
  /** waist girth (30–200 cm, default 80) */
  waist?: number;
  /** hip girth (30–200 cm, default 98) */
  hips?: number;
  /** crotch to floor (15–110 cm, default 78) */
  inseam?: number;
  /** shoulder point to wrist (15–90 cm, default 60) */
  armLength?: number;
  /** shoulder point to shoulder point (10–70 cm, default 40) */
  shoulderWidth?: number;
  /** neck girth (15–70 cm, default 37) */
  neck?: number;
  /** head girth over the brow (30–70 cm, default 56) */
  headCircumference?: number;
  /** wrist to middle fingertip (5–25 cm, default 19) */
  handLength?: number;
  /** heel to longest toe (6–35 cm, default 26) */
  footLength?: number;
}

export interface HumanFace {
  /** the global blend of head presets */
  presetBlend: PresetWeight[];
  /** local blends by face region */
  regionBlends: Partial<Record<FaceRegion, PresetWeight[]>>;
  /** landmark offsets in metres, solved into the face space (Phase 5) */
  sculpt: Record<string, Vec3>;
  /** 0–1, default 0 */
  asymmetry: number;
  /** the lips' fullness and height, the bite, the philtrum's groove and the cupid's bow, over the presets' */
  lips?: HumanLips;
  /** the nose's top width and hump, the forehead's width and height, the face's and the cheeks' fat, over the presets' */
  shape?: HumanFaceShape;
  /** each eye's opening, size, place, tilt, depth and folds, over the presets' */
  eyeShape?: HumanEyeShape;
  /** each ear's size, outwardness, place, turn and lobe, over the presets' */
  earShape?: HumanEarShape;
}

export interface PresetWeight {
  presetId: string;
  /** 0–1, default 0 */
  weight: number;
}

export interface HumanLips {
  /** the upper lip's fullness: -1 thin .. 1 full (-1–1, default 0) */
  upperVolume?: number;
  /** the upper lip's height: -1 short .. 1 tall (-1–1, default 0) */
  upperHeight?: number;
  /** the lower lip's fullness: -1 thin .. 1 full (-1–1, default 0) */
  lowerVolume?: number;
  /** the lower lip's height: -1 short .. 1 tall (-1–1, default 0) */
  lowerHeight?: number;
  /** the jaw: -1 an overbite (the lower lip and chin back) .. 0 a normal bite .. 1 an underbite (-1–1, default 0) */
  bite?: number;
  /** the philtrum's groove between its columns: -1 filled, flat .. 1 deep (-1–1, default 0) */
  philtrum?: number;
  /** the cupid's bow: -1 flat .. 1 marked, its peaks high under the philtrum's columns (-1–1, default 0) */
  bow?: number;
}

export interface HumanFaceShape {
  /** the nose's width at its root, between the eyes: -1 narrow .. 1 broad (-1–1, default 0) */
  noseTop?: number;
  /** a hump halfway down the nose's bridge: -1 a dip .. 1 a hump (-1–1, default 0) */
  hump?: number;
  /** the forehead's width at the temples: -1 narrow .. 1 wide (-1–1, default 0) */
  foreheadWidth?: number;
  /** the forehead's height above the brows: -1 low .. 1 high (-1–1, default 0) */
  foreheadHeight?: number;
  /** the face's own fat over the body's: -1 lean .. 1 full, the lower face and the jaw (-1–1, default 0) */
  fat?: number;
  /** the cheeks' fat between the cheekbone and the jaw: -1 hollow .. 1 full (-1–1, default 0) */
  cheekFat?: number;
}

export interface HumanEyeShape {
  /** the left eye (the face's own left) */
  l?: HumanEyeSide;
  /** the right eye */
  r?: HumanEyeSide;
}

export interface HumanEyeSide {
  /** how open the eye is, its lids parted at the middle: -1 narrowed .. 1 wide open (-1–1, default 0) */
  open?: number;
  /** the eye's height, the lids and the skin round them about the eyeball: -1 0.7× .. 1 1.35× (-1–1, default 0) */
  height?: number;
  /** the eye's width, corner to corner about the eyeball: -1 0.75× .. 1 1.25× (-1–1, default 0) */
  width?: number;
  /** the eye raised (lowered below 0), its eyeball with it (-5–6 mm, default 0) */
  up?: number;
  /** the eye moved out from the midline (in, toward the nose, below 0) (-4–5 mm, default 0) */
  apart?: number;
  /** the eye forward, protruding (set back, deep-set, below 0), its eyeball with it (-3–3 mm, default 0) */
  depth?: number;
  /** the eye turned about its centre, clockwise as the face is looked at (-105–105 °, default 0) */
  tilt?: number;
  /** the upper lid's fold: -1 low, hooding the lid .. 1 high, a deep crease (-1–1, default 0) */
  fold?: number;
  /** the inner corner's fold: -1 none, the corner open .. 1 a full epicanthic fold (-1–1, default 0) */
  epicanthus?: number;
}

export interface HumanEarShape {
  /** the left ear (the face's own left) */
  l?: HumanEarSide;
  /** the right ear */
  r?: HumanEarSide;
}

export interface HumanEarSide {
  /** the ear's size: -1 small .. 1 large (-1–1, default 0) */
  size?: number;
  /** how far the ear stands out from the head, all of it: -1 flat to the head .. 1 out (-1–1, default 0) */
  out?: number;
  /** how far the ear's upper part stands out, the lobe still: -1 in .. 1 out (-1–1, default 0) */
  outTop?: number;
  /** the ear raised (lowered below 0): ±1 about 20 mm (-1–1, default 0) */
  up?: number;
  /** the ear forward (back below 0): 1 about 12 mm, -1 about 10 mm (-1–1, default 0) */
  forward?: number;
  /** the ear turned, its top back (forward below 0) (-1–1, default 0) */
  turn?: number;
  /** the lobe: -1 short .. 1 long (-1–1, default 0) */
  lobe?: number;
}

export interface HumanSkin {
  /** 0–1, default 0.5 */
  melanin: number;
  /** 0–1, default 0.5 */
  pheomelaninRatio: number;
  /** 0–1, default 0.5 */
  hemoglobin: number;
  /** 0–1, default 0.5 */
  roughness: number;
  /** 0–1, default 0.5 */
  ageDetail: number;
  /** 0–1, default 0 */
  freckles: number;
  moles: SeededLayer;
  blemishes: SeededLayer;
  makeup?: Partial<Record<MakeupLayerName, MakeupLayer>>;
  detailMapSet: string;
  /** the pores' depth over the age's, 1 as the age gives (0–2, default 1) */
  pores?: number;
  /** the detail tile's size (pores and fine furrows), 1 a life-size pore (0.25–4, default 1) */
  poreSize?: number;
  /** the fine furrows' and pores' relief over the age's (0–2, default 1) */
  detail?: number;
  /** the pores' and furrows' tone: -1 darker .. 1 lighter than the skin round them (-1–1, default 0) */
  detailBrightness?: number;
  /** the light's reach under the skin over the age's (0–3, default 1) */
  subsurface?: number;
  /** the lips' own colour against the skin's: -1 pale pink, -0.5 rosy, 0 as the skin gives, 1 deep brown (-1–1, default 0) */
  lipColor?: number;
  /** how much the lips' own colour shows over the skin round them: 0 none (the skin's tone), 1 all of it (0–1, default 1) */
  lipOpacity?: number;
  /** how glossy the lips are: 0 dry and matte, 0.25 as lips are, 1 wet, a high-shine gloss (over lipstick too) (0–1, default 0.25) */
  lipGloss?: number;
  /** the gloss's highlight above the lips' own: 0 a soft satin sheen spread wide .. 1 a crisp, mirror-like highlight (0–1, default 0.5) */
  lipGlossSharpness?: number;
  /** the age spots where the sun falls: 0 none .. 1 many; when absent, as the age gives (from 45, more with age detail) (0–1, default 0) */
  ageSpots?: number;
  /** the face's lines at rest (forehead, frown, crow's feet, under the eyes, nasolabial and marionette folds, round the lips): 0 none .. 1 deeply lined; when absent, as the age gives (from 35) (0–1, default 0) */
  wrinkles?: number;
  /** the patches of lighter and redder skin across the body (the shared template's mottling); false an even tone, the lips, nipples, palms, soles and the face's own shading kept */
  unevenTone?: boolean;
}

export interface SeededLayer {
  seed: number;
  /** 0–1, default 0 */
  density: number;
}

export interface MakeupLayer {
  color: Color;
  /** 0–1, default 0 */
  amount: number;
}

export interface HumanEyes {
  irisColor: Color;
  irisPattern: string;
  /** 0–1, default 0 */
  scleraTint: number;
  /** 0–1, default 0.5 */
  pupil: number;
  /** 0–1, default 0.5 */
  limbalRing: number;
}

export interface HumanMouth {
  teethSet: string;
  /** 0–1, default 0.5 */
  teethColor: number;
  /** 0–1, default 0.5 */
  teethAlignment: number;
  tongue: string;
}

export interface HumanNails {
  /** 0–1, default 0 */
  length: number;
  color?: Color;
}

export interface HairLibraryRef {
  /** the hair library's slot key (src/hair/slots.ts); empty for none */
  slot: string;
  /** [melanin, redness, grey], as the hair library's colours */
  colour?: HairColour;
  /** owned by another system: other fields are kept as they are */
  [extra: string]: unknown;
}

export interface BodyHair {
  /** how much terminal hair grows (the fine vellus is the age's) (0–1, default 0) */
  density: number;
  /** its length, 0 short .. 1 the region's longest (0–1, default 0) */
  length: number;
  /** a turn of the region's natural flow about the skin: -1 a quarter turn one way .. 1 the other (-1–1, default 0) */
  direction?: number;
}

export interface WardrobeRef {
  /** the clothing library's id */
  id: string;
  /** owned by another system: other fields are kept as they are */
  [extra: string]: unknown;
}

/** every number's [min, max, default] by path; a record's values under `*`, a list's items under `[]` */
export const DNA_RANGES: Readonly<Record<string, readonly [number, number, number]>> = {
  'schemaVersion': [1, 1, 1],
  'seed': [0, 4294967295, 0],
  'body.age': [0, 100, 30],
  'body.sex': [0, 1, 0.5],
  'body.height': [0, 1, 0.5],
  'body.weight': [0, 1, 0.5],
  'body.muscle': [0, 1, 0.5],
  'body.bodyFat': [0, 1, 0.5],
  'body.definition': [0, 1, 0],
  'body.proportions.*': [-2, 2, 0],
  'body.regionalShape.*': [-2, 2, 0],
  'body.measurementsLocked.height': [40, 230, 170],
  'body.measurementsLocked.chest': [30, 200, 95],
  'body.measurementsLocked.waist': [30, 200, 80],
  'body.measurementsLocked.hips': [30, 200, 98],
  'body.measurementsLocked.inseam': [15, 110, 78],
  'body.measurementsLocked.armLength': [15, 90, 60],
  'body.measurementsLocked.shoulderWidth': [10, 70, 40],
  'body.measurementsLocked.neck': [15, 70, 37],
  'body.measurementsLocked.headCircumference': [30, 70, 56],
  'body.measurementsLocked.handLength': [5, 25, 19],
  'body.measurementsLocked.footLength': [6, 35, 26],
  'face.presetBlend[].weight': [0, 1, 0],
  'face.regionBlends.*[].weight': [0, 1, 0],
  'face.sculpt.*': [-0.03, 0.03, 0],
  'face.asymmetry': [0, 1, 0],
  'face.lips.upperVolume': [-1, 1, 0],
  'face.lips.upperHeight': [-1, 1, 0],
  'face.lips.lowerVolume': [-1, 1, 0],
  'face.lips.lowerHeight': [-1, 1, 0],
  'face.lips.bite': [-1, 1, 0],
  'face.lips.philtrum': [-1, 1, 0],
  'face.lips.bow': [-1, 1, 0],
  'face.shape.noseTop': [-1, 1, 0],
  'face.shape.hump': [-1, 1, 0],
  'face.shape.foreheadWidth': [-1, 1, 0],
  'face.shape.foreheadHeight': [-1, 1, 0],
  'face.shape.fat': [-1, 1, 0],
  'face.shape.cheekFat': [-1, 1, 0],
  'face.eyeShape.l.open': [-1, 1, 0],
  'face.eyeShape.l.height': [-1, 1, 0],
  'face.eyeShape.l.width': [-1, 1, 0],
  'face.eyeShape.l.up': [-5, 6, 0],
  'face.eyeShape.l.apart': [-4, 5, 0],
  'face.eyeShape.l.depth': [-3, 3, 0],
  'face.eyeShape.l.tilt': [-105, 105, 0],
  'face.eyeShape.l.fold': [-1, 1, 0],
  'face.eyeShape.l.epicanthus': [-1, 1, 0],
  'face.eyeShape.r.open': [-1, 1, 0],
  'face.eyeShape.r.height': [-1, 1, 0],
  'face.eyeShape.r.width': [-1, 1, 0],
  'face.eyeShape.r.up': [-5, 6, 0],
  'face.eyeShape.r.apart': [-4, 5, 0],
  'face.eyeShape.r.depth': [-3, 3, 0],
  'face.eyeShape.r.tilt': [-105, 105, 0],
  'face.eyeShape.r.fold': [-1, 1, 0],
  'face.eyeShape.r.epicanthus': [-1, 1, 0],
  'face.earShape.l.size': [-1, 1, 0],
  'face.earShape.l.out': [-1, 1, 0],
  'face.earShape.l.outTop': [-1, 1, 0],
  'face.earShape.l.up': [-1, 1, 0],
  'face.earShape.l.forward': [-1, 1, 0],
  'face.earShape.l.turn': [-1, 1, 0],
  'face.earShape.l.lobe': [-1, 1, 0],
  'face.earShape.r.size': [-1, 1, 0],
  'face.earShape.r.out': [-1, 1, 0],
  'face.earShape.r.outTop': [-1, 1, 0],
  'face.earShape.r.up': [-1, 1, 0],
  'face.earShape.r.forward': [-1, 1, 0],
  'face.earShape.r.turn': [-1, 1, 0],
  'face.earShape.r.lobe': [-1, 1, 0],
  'skin.melanin': [0, 1, 0.5],
  'skin.pheomelaninRatio': [0, 1, 0.5],
  'skin.hemoglobin': [0, 1, 0.5],
  'skin.roughness': [0, 1, 0.5],
  'skin.ageDetail': [0, 1, 0.5],
  'skin.freckles': [0, 1, 0],
  'skin.moles.seed': [0, 4294967295, 0],
  'skin.moles.density': [0, 1, 0],
  'skin.blemishes.seed': [0, 4294967295, 0],
  'skin.blemishes.density': [0, 1, 0],
  'skin.makeup.*.color': [0, 1, 0.5],
  'skin.makeup.*.amount': [0, 1, 0],
  'skin.pores': [0, 2, 1],
  'skin.poreSize': [0.25, 4, 1],
  'skin.detail': [0, 2, 1],
  'skin.detailBrightness': [-1, 1, 0],
  'skin.subsurface': [0, 3, 1],
  'skin.lipColor': [-1, 1, 0],
  'skin.lipOpacity': [0, 1, 1],
  'skin.lipGloss': [0, 1, 0.25],
  'skin.lipGlossSharpness': [0, 1, 0.5],
  'skin.ageSpots': [0, 1, 0],
  'skin.wrinkles': [0, 1, 0],
  'eyes.irisColor': [0, 1, 0.36],
  'eyes.scleraTint': [0, 1, 0],
  'eyes.pupil': [0, 1, 0.5],
  'eyes.limbalRing': [0, 1, 0.5],
  'mouth.teethColor': [0, 1, 0.5],
  'mouth.teethAlignment': [0, 1, 0.5],
  'nails.length': [0, 1, 0],
  'nails.color': [0, 1, 0.5],
  'hair.colour': [0, 1, 0.8],
  'facialHair.colour': [0, 1, 0.8],
  'eyebrows.colour': [0, 1, 0.8],
  'eyelashes.colour': [0, 1, 0.8],
  'bodyHair.*.density': [0, 1, 0],
  'bodyHair.*.length': [0, 1, 0],
  'bodyHair.*.direction': [-1, 1, 0],
};

/** the default DNA (assetBundleVersion is filled from the pack) */
export const DNA_DEFAULT: HumanDNA = {"schemaVersion":1,"assetBundleVersion":"","body":{"age":30,"sex":0.5,"height":0.5,"weight":0.5,"muscle":0.5,"bodyFat":0.5,"proportions":{},"regionalShape":{}},"face":{"presetBlend":[],"regionBlends":{},"sculpt":{},"asymmetry":0},"skin":{"melanin":0.5,"pheomelaninRatio":0.5,"hemoglobin":0.5,"roughness":0.5,"ageDetail":0.5,"freckles":0,"moles":{"seed":0,"density":0},"blemishes":{"seed":0,"density":0},"detailMapSet":"default"},"eyes":{"irisColor":[0.36,0.25,0.16],"irisPattern":"default","scleraTint":0,"pupil":0.5,"limbalRing":0.5},"mouth":{"teethSet":"default","teethColor":0.5,"teethAlignment":0.5,"tongue":"default"},"nails":{"length":0},"hair":{"slot":""},"eyebrows":{"slot":""},"eyelashes":{"slot":""},"bodyHair":{},"colorFromHair":true,"pins":[]};
