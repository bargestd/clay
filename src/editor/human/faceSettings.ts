// The face's named settings (Kobina, 20 Nov 2026: "Add new panel groups for Nose, Lips and Chin: check the Clay people
// modal ... on the face the lips lack so many settings"): Clay's people window's nose, lips and chin lists
// (PeopleLibrary.tsx faceItems; @clay/npc/faces FaceParams, NOSES and CHINS) on our face, and each Transform feature's
// one slider ("each panel group item should have a slider below it as well").
//
// Our DNA names no face controls (the face is presets, region blends and the sculpt; ADR-0009), so a setting is a
// direction over the sculpt: per unit, a move of some of face.json's landmarks, in millimetres on the face's own frame
// (x out from the midline, y up, z forward) or a scale about a point (a ratio, 1 as the face has it). The core's solve
// takes the offsets into the face's identity as it does a dragged dot, so a setting reaches as far as a real face can.
// - Read: a group's values are the least-squares fit of its directions to the sculpt on their landmarks, so a dot
//   dragged or a feature moved with the Transform tool shows in the sliders; what no setting explains stays as it is.
// - Write: (new − old) × the setting's direction added to the offsets (each kept to the schema's ±30 mm), so the
//   group's other settings and any hand sculpt stay put.
// - Directions come from the landmarks as they would be unsculpted (editor.landmarks' second half) over the face's
//   scale (offset = move / scale): a setting's millimetre is a millimetre on this head. They do not depend on the
//   sculpt, so they hold for a whole drag.
// What the landmarks cannot say is left out: the cleft, double and fleshy chins (their forms; their types keep their
// sizes). The philtrum's depth and the cupid's bow are fields (below): the face's solve moved the bow's landmarks a
// third of what was asked. So are Clay's nose top width and hump, the forehead's width and height and the face's fat
// (Kobina, 21 Nov 2026), the DNA's face.shape: MakeHuman's targets for each (morph.rs SHAPE_CONTROLS), since no landmark
// sits on the bridge's sides or halfway down it, and the solve's identity space moved the forehead all of a piece.
//
// The lips' own fields (Kobina, 20 Nov 2026: "the lower lip is bigger than the upper one (an underbite) and each of them
// is not separately customisable ... I can't see the lip color slider"): each lip's fullness and height and the bite
// are the DNA's face.lips (MakeHuman's lip targets and the jaw's prognathism, about the bake's normal bite: morph.rs
// NORMAL_BITE), the lips' natural colour the DNA's skin.lipColor (the skin shader, on the vermilion); each lip's
// protrusion is a direction over the sculpt like the rest (no target moves one lip alone). The philtrum's groove and the
// cupid's bow (Kobina, 21 Nov 2026: "philtrum has no depth setting ... cupid's bow max value is small so it shows no real
// peak") are face.lips too, MakeHuman's philtrum and bow targets: real shape, from the side as from the front. The
// philtrum's columns are no setting of their own: they are the groove's edges, raised by its depth, set apart by its
// width, and the bow's peaks are their feet (no target or landmark moves a column alone).
import { CHINS, NOSES } from '../../npc/faces';
import { DNA_RANGES, type HumanDNA, type HumanEarSide, type HumanEyeSide, type HumanFaceShape, type HumanLips, type Vec3 } from '../../human/dna.gen';
import type { FaceInfo } from './head';

type V = [number, number, number];

/** a part of a setting's direction: per unit, the landmarks moved (mm), or scaled about a point */
export interface Term {
  ids: readonly string[];
  /** x out from the midline (a midline landmark's: toward the face's left), y up, z forward */
  mm?: V;
  /** the axes scaled about the midline (x only), the landmarks' own centre, or a landmark; `gain` a fraction of it */
  scale?: { axes: 'x' | 'y' | 'xyz'; about: 'mid' | 'centre' | (string & {}); gain?: number };
}

export interface FaceSetting {
  id: string;
  label: string;
  hint: string;
  min: number;
  max: number;
  def: number;
  step: number;
  precision: number;
  suffix?: string;
  /** the Transform feature it moves (using the slider picks it on the face) */
  feature: string;
  terms: Term[];
}

export interface FacePreset { name: string; values: Readonly<Record<string, number>> }

/** a DNA field a group shows among its sculpt settings: the lips' own (face.lips), the face's shapes (face.shape), the
 *  lips' colour, how much of it shows and their gloss (skin.lipColor, lipOpacity, lipGloss, lipGlossSharpness) */
export type FaceFieldPath = `face.lips.${keyof HumanLips & string}` | `face.shape.${keyof HumanFaceShape & string}` | `skin.${LipSkinKey}` | SidePath;
/** the skin's fields the Lips group shows */
export type LipSkinKey = 'lipColor' | 'lipOpacity' | 'lipGloss' | 'lipGlossSharpness';
/** a side's field of an eye or an ear (face.eyeShape, face.earShape) */
export type Side = 'l' | 'r';
export type SideGroup = 'eyeShape' | 'earShape';
export type SidePath = `face.eyeShape.${Side}.${keyof HumanEyeSide & string}` | `face.earShape.${Side}.${keyof HumanEarSide & string}`;
/** a field shown in other units than the DNA's (the nose's top width as Clay's ratio) */
export interface FieldShown { min: number; max: number; def: number; step: number; precision: number; suffix?: string; to(v: number): number; from(x: number): number }
export interface FaceField {
  id: string;
  label: string;
  hint: string;
  path: FaceFieldPath;
  /** the Transform feature it belongs to (using the slider picks it on the face) */
  feature: string;
  /** a bake's field (a drag previews the bake) or the skin's (a drag sets the shader's uniforms, no bake) */
  skin?: boolean;
  /** named values as buttons over the slider (the bite's three) */
  presets?: { name: string; value: number; hint: string }[];
  /** shown in other units */
  shown?: FieldShown;
}

/** the nose's top width as Clay's ratio (0.8 .. 1.3, 1 as the face has it) and the DNA's -1..1 */
export const noseTopOf = (r: number) => (r >= 1 ? (r - 1) / 0.3 : (r - 1) / 0.2);
const NOSE_TOP_SHOWN: FieldShown = { min: 0.8, max: 1.3, def: 1, step: 0.01, precision: 2, suffix: '×', to: (v) => (v >= 0 ? 1 + 0.3 * v : 1 + 0.2 * v), from: noseTopOf };

/** a panel group: its settings (read and written together), its sections, and Clay's presets if it has them. A
 *  section's ids are its settings' or its fields' (FACE_FIELDS), in the order shown */
export interface FaceGroup {
  id: string;
  title: string;
  settings: FaceSetting[];
  sections: { title: string; ids: string[]; presets?: boolean }[];
  presets?: { title: string; hint: string; list: FacePreset[] };
  note?: string;
}

// ---- the builders: a ratio (1 as the face has it), millimetres, or an amount (Clay's −1 .. 1)
const ratio = (id: string, label: string, feature: string, [min, max]: [number, number], hint: string, terms: Term[]): FaceSetting =>
  ({ id, label, feature, min, max, def: 1, step: 0.01, precision: 2, suffix: '×', hint, terms });
const mm = (id: string, label: string, feature: string, [min, max]: [number, number], hint: string, terms: Term[]): FaceSetting =>
  ({ id, label, feature, min, max, def: 0, step: 0.1, precision: 1, suffix: ' mm', hint, terms });
const amount = (id: string, label: string, feature: string, [min, max]: [number, number], hint: string, terms: Term[]): FaceSetting =>
  ({ id, label, feature, min, max, def: 0, step: 0.05, precision: 2, hint, terms });

const WINGS = ['nose-wing-l', 'nose-wing-r'];
const CORNERS = ['mouth-corner-l', 'mouth-corner-r'];
const PEAKS = ['bow-peak-l', 'bow-peak-r'];
const MOUTH = ['upper-lip', 'stomion', 'lower-lip', ...CORNERS, ...PEAKS];
const JAW_ANGLES = ['jaw-angle-l', 'jaw-angle-r'];
const JAW_MIDS = ['jaw-mid-l', 'jaw-mid-r'];

// ---- Nose (Clay: Shape, Height, Top width, Bottom width; Bridge, Hump, Tip lift, Tip protrusion)
const NOSE: FaceSetting[] = [
  ratio('nose-height', 'Height', 'nose', [0.8, 1.2], 'How long the nose is from its root, between the eyes, to its base: 1 as the face has it.',
    [{ ids: ['nose-tip', 'subnasale', ...WINGS], scale: { axes: 'y', about: 'nasion' } }]),
  ratio('nose-base', 'Bottom width', 'nose', [0.8, 1.45], 'How wide the nose is across its wings, at the nostrils: 1 as the face has it.',
    [{ ids: WINGS, scale: { axes: 'x', about: 'mid' } }]),
  amount('nose-bridge', 'Bridge', 'nose', [-1, 1], 'How high the bridge stands from the face at its root: towards 1 high (3 mm out), towards −1 low and flat.',
    [{ ids: ['nasion'], mm: [0, 0, 3] }]),
  amount('nose-tip-lift', 'Tip lift', 'nose', [-3, 1], 'The tip turned up (towards 1: 3 mm up) or down (towards −1).',
    [{ ids: ['nose-tip'], mm: [0, 3, -1] }, { ids: ['subnasale'], mm: [0, 1, 0] }]),
  amount('nose-tip-out', 'Tip protrusion', 'nose', [-1, 1], 'How far the tip stands out from the face (1: 4 mm further).',
    [{ ids: ['nose-tip'], mm: [0, 0, 4] }, { ids: ['subnasale'], mm: [0, 0, 1] }]),
];

// ---- Lips (Clay: Width, Fullness, Protrusion, Colour; the philtrum's height, width and depth; the cupid's bow; the
//      corners' lift and depth), with the lips' line and the upper lip against the lower, which Clay lacks
const LIPS: FaceSetting[] = [
  ratio('lip-width', 'Width', 'mouth', [0.8, 1.25], 'How wide the mouth is: 1 as the face has it.',
    [{ ids: [...CORNERS, ...PEAKS], scale: { axes: 'x', about: 'mid' } }]),
  ratio('lip-full', 'Fullness', 'mouth', [0.7, 1.6], 'How full the lips are, taller about where they meet and a little further out: 1 as the face has them.',
    [{ ids: ['upper-lip', 'lower-lip', ...PEAKS], scale: { axes: 'y', about: 'stomion' } }, { ids: ['upper-lip', 'stomion', 'lower-lip'], mm: [0, 0, 2.5] }]),
  mm('lip-line', 'Lips\' line', 'mouth', [-3, 3], 'Where the lips meet, lowered: the upper lip fuller and the lower thinner (below 0, raised: the lower lip fuller).',
    [{ ids: ['stomion'], mm: [0, -1, 0] }]),
  mm('lip-out', 'Protrusion', 'mouth', [-4, 6], 'How far the lips stand out, the mouth with them (below 0, set back).',
    [{ ids: MOUTH, mm: [0, 0, 1] }]),
  mm('lip-upper-out', 'Protrusion', 'mouth', [-3, 4], 'How far the upper lip stands out, its cupid\'s bow with it (below 0, set back).',
    [{ ids: ['upper-lip'], mm: [0, 0, 1] }, { ids: PEAKS, mm: [0, 0, 0.6] }]),
  mm('lip-lower-out', 'Protrusion', 'mouth', [-4, 3], 'How far the lower lip stands out (below 0, tucked back under the upper).',
    [{ ids: ['lower-lip'], mm: [0, 0, 1] }]),
  mm('phil-height', 'Height', 'mouth', [-3, 5], 'How much lower the mouth sits, the philtrum between it and the nose that much longer (below 0, higher and shorter).',
    [{ ids: MOUTH, mm: [0, -1, 0] }]),
  mm('phil-width', 'Width', 'mouth', [-4, 6], 'How much further apart the philtrum\'s two columns are; the cupid\'s bow peaks under them (0: as the face has it).',
    [{ ids: PEAKS, mm: [0.5, 0, 0] }]),
  mm('corner-lift', 'Lift', 'mouth', [-3, 3], 'The mouth\'s corners (the oral commissures) raised, a smile; below 0 lowered.',
    [{ ids: CORNERS, mm: [0, 1, 0] }]),
  mm('corner-in', 'Depth', 'mouth', [-1, 3], 'How far the corners are drawn into the face.',
    [{ ids: CORNERS, mm: [0, 0, -1] }]),
];

// ---- Chin (Clay: the jaw's width and corners; the chin's type, width, height and protrusion), with the point and the
//      crook Clay's types carry
const JAW_WIDTH = ratio('jaw-width', 'Jaw width', 'jaw', [0.8, 1.2], 'How wide the jaw is at its corners: 1 as the face has it.',
  [{ ids: JAW_ANGLES, scale: { axes: 'x', about: 'mid' } }, { ids: JAW_MIDS, scale: { axes: 'x', about: 'mid', gain: 0.5 } }]);
const CHIN_OUT = mm('chin-out', 'Protrusion', 'chin', [-10, 8], 'How far the chin stands out (below 0, set back: a receding chin).',
  [{ ids: ['chin'], mm: [0, 0, 1] }, { ids: ['menton'], mm: [0, 0, 0.7] }, { ids: ['chin-fold'], mm: [0, 0, 0.3] }]);
const CHIN: FaceSetting[] = [
  JAW_WIDTH,
  amount('jaw-corner', 'Jaw corners', 'jaw', [-1, 1], 'How the jaw line runs from its corners to the chin: towards 1 square (the corners lower, the line fuller), towards −1 to a point; 0 as the face has it.',
    [{ ids: JAW_ANGLES, mm: [0, -4, 0] }, { ids: JAW_MIDS, mm: [1.5, 0, 0] }]),
  ratio('chin-width', 'Chin width', 'chin', [0.4, 2.2], 'How wide the chin is where the jaw line ends at it, the jaw line\'s front half with it: 1 as the face has it.',
    [{ ids: JAW_MIDS, scale: { axes: 'x', about: 'mid', gain: 0.25 } }]),
  ratio('chin-height', 'Chin height', 'chin', [0.6, 1.5], 'How long the chin is below the lower lip (from the fold under it): 1 as the face has it.',
    [{ ids: ['chin', 'menton'], scale: { axes: 'y', about: 'chin-fold' } }]),
  CHIN_OUT,
  amount('chin-point', 'Pointed', 'chin', [-1, 1], 'The chin\'s point: towards 1 pointed (its lowest point 3 mm down and forward), towards −1 square and flatter.',
    [{ ids: ['menton'], mm: [0, -3, 1] }]),
  mm('chin-crooked', 'Crooked', 'chin', [-6, 6], 'The chin off the middle, toward the face\'s left (below 0, its right).',
    [{ ids: ['chin', 'menton'], mm: [1, 0, 0] }, { ids: ['chin-fold'], mm: [0.5, 0, 0] }]),
];

export const FACE_GROUPS: readonly FaceGroup[] = [
  {
    id: 'nose', title: 'Nose', settings: NOSE,
    sections: [{ title: 'Shape', ids: ['nose-height', 'nose-top', 'nose-base'], presets: true }, { title: 'Profile', ids: ['nose-bridge', 'nose-hump', 'nose-tip-lift', 'nose-tip-out'] }],
    presets: {
      title: 'Nose shapes',
      hint: 'sets the sliders below as Clay\'s shape has them',
      list: NOSES.map((p) => ({ name: p.name, values: { 'nose-height': p.v.noseLen, 'nose-top': noseTopOf(p.v.noseTop), 'nose-base': p.v.noseBase, 'nose-bridge': p.v.bridge, 'nose-hump': p.v.hump, 'nose-tip-lift': p.v.tipLift, 'nose-tip-out': p.v.tipOut } })),
    },
  },
  {
    id: 'lips', title: 'Lips', settings: LIPS,
    sections: [
      { title: 'Lips', ids: ['lip-width', 'lip-full', 'lip-line', 'lip-out', 'lip-colour', 'lip-opacity'] },
      { title: 'Gloss', ids: ['lip-gloss', 'lip-gloss-sharp'] },
      { title: 'Upper lip', ids: ['upper-volume', 'upper-height', 'lip-upper-out'] },
      { title: 'Lower lip', ids: ['lower-volume', 'lower-height', 'lip-lower-out'] },
      { title: 'Bite', ids: ['bite'] },
      { title: 'Philtrum', ids: ['phil-height', 'phil-width', 'phil-depth'] },
      { title: 'Cupid\'s bow', ids: ['bow'] },
      { title: 'Corners', ids: ['corner-lift', 'corner-in'] },
    ],
    note: 'Lipstick is Skin › Makeup › Lips; the gloss goes over it. The philtrum\'s columns are its groove\'s edges: its depth raises them, its width sets them apart, and the cupid\'s bow\'s peaks are their feet.',
  },
  {
    id: 'chin', title: 'Chin', settings: CHIN,
    sections: [{ title: 'Jaw', ids: ['jaw-width', 'jaw-corner'] }, { title: 'Chin', ids: ['chin-width', 'chin-height', 'chin-out', 'chin-point', 'chin-crooked'], presets: true }],
    presets: {
      title: 'Chin types',
      hint: 'sets the chin\'s sliders as Clay\'s type has them (a cleft, a double or a fleshy chin keeps only its sizes)',
      // Clay's protrusion counts from its model's chin, its standard 6 mm out: here 0 is the face's own
      list: CHINS.map((p) => ({ name: p.name, values: { 'chin-height': p.v.chinH, 'chin-width': p.v.chinW, 'chin-out': p.v.chinOut - 6, 'chin-point': p.v.chinPoint, 'chin-crooked': p.v.crooked * 6 } })),
    },
  },
  // (Kobina, 21 Nov 2026: "forehead seems to change a lot at the same time; let's add forehead width and height
  // settings for finer control"; "check fat ... and general facial fat settings, because body fat settings don't
  // affect the face")
  {
    id: 'forehead', title: 'Forehead', settings: [],
    sections: [{ title: 'Forehead', ids: ['forehead-width', 'forehead-height'] }],
  },
  {
    id: 'fat', title: 'Fat', settings: [],
    sections: [{ title: 'Fat', ids: ['face-fat', 'cheek-fat'] }],
    note: 'The body\'s fat (Body › Body fat) fills the face too: these go over it.',
  },
];

// ---- the DNA's own fields among the groups' settings
export const FACE_FIELDS: Readonly<Record<string, FaceField>> = {
  'lip-colour': { id: 'lip-colour', label: 'Colour', path: 'skin.lipColor', feature: 'mouth', skin: true,
    hint: 'The lips\' own colour against the skin\'s: −1 pale pink, −0.5 rosy, 0 as the skin gives, 1 deep brown (lipstick goes over it)' },
  'lip-opacity': { id: 'lip-opacity', label: 'Opacity', path: 'skin.lipOpacity', feature: 'mouth', skin: true,
    hint: 'How much the lips\' own colour shows over the skin round them: 1 all of it, 0 none (the lips the skin\'s tone, their shape and lines kept)' },
  // (Kobina, 25 Nov 2026: "add settings for controlling how glossy the lips look"; skin.ts lipGlossOf)
  'lip-gloss': { id: 'lip-gloss', label: 'Gloss', path: 'skin.lipGloss', feature: 'mouth', skin: true,
    hint: 'How glossy the lips are: 0 dry and matte, 0.25 as lips are, 0.5 a sheer balm, 1 wet, a high-shine gloss (over lipstick too)' },
  'lip-gloss-sharp': { id: 'lip-gloss-sharp', label: 'Sharpness', path: 'skin.lipGlossSharpness', feature: 'mouth', skin: true,
    hint: 'The gloss\'s highlight: 0 a soft satin sheen spread wide, 1 a crisp, mirror-like one (with the gloss above 0.25)' },
  'nose-top': { id: 'nose-top', label: 'Top width', path: 'face.shape.noseTop', feature: 'nose', shown: NOSE_TOP_SHOWN,
    hint: 'How wide the nose is at its root, between the eyes, narrowing to its base as before: 1 as the face has it' },
  'nose-hump': { id: 'nose-hump', label: 'Hump', path: 'face.shape.hump', feature: 'nose',
    hint: 'A hump halfway down the bridge (1: 4 mm out); below 0 a dip' },
  'forehead-width': { id: 'forehead-width', label: 'Width', path: 'face.shape.foreheadWidth', feature: 'forehead',
    hint: 'How wide the forehead is at the temples (1: 6.5 mm wider a side; −1: 8 mm narrower)' },
  'forehead-height': { id: 'forehead-height', label: 'Height', path: 'face.shape.foreheadHeight', feature: 'forehead',
    hint: 'How high the forehead rises above the brows, the crown with it (±1: about 17 mm)' },
  'face-fat': { id: 'face-fat', label: 'Face', path: 'face.shape.fat', feature: 'jaw',
    hint: 'The face\'s own fat over the body\'s: 1 full (the jaw\'s corners 14 mm out and down, the lower face rounder), −1 lean (the cheeks drawn in)' },
  'cheek-fat': { id: 'cheek-fat', label: 'Cheeks', path: 'face.shape.cheekFat', feature: 'cheek-l',
    hint: 'The cheeks\' fat between the cheekbone and the jaw: 1 full (9.5 mm out and forward), −1 hollow' },
  'upper-volume': { id: 'upper-volume', label: 'Fullness', path: 'face.lips.upperVolume', feature: 'mouth',
    hint: 'How full the upper lip is: −1 thin, 0 as a normal bite has it, 1 full' },
  'upper-height': { id: 'upper-height', label: 'Height', path: 'face.lips.upperHeight', feature: 'mouth',
    hint: 'How tall the upper lip\'s red is, from the mouth\'s line to its border: −1 short, 1 tall' },
  'lower-volume': { id: 'lower-volume', label: 'Fullness', path: 'face.lips.lowerVolume', feature: 'mouth',
    hint: 'How full the lower lip is: −1 thin, 0 as a normal bite has it, 1 full (it comes forward as it fills)' },
  'lower-height': { id: 'lower-height', label: 'Height', path: 'face.lips.lowerHeight', feature: 'mouth',
    hint: 'How tall the lower lip\'s red is, down from the mouth\'s line: −1 short, 1 tall' },
  'phil-depth': { id: 'phil-depth', label: 'Depth', path: 'face.lips.philtrum', feature: 'mouth',
    hint: 'How deep the groove down the middle of the philtrum is, its two columns standing out by as much: −1 filled and flat, 0 a normal groove (1 mm), 1 deep (2.5 mm)' },
  bow: { id: 'bow', label: 'Depth', path: 'face.lips.bow', feature: 'mouth',
    hint: 'How marked the cupid\'s bow is: its two peaks raised under the philtrum\'s columns, its middle dipped (1: the peaks 6 mm up); −1 flat' },
  bite: { id: 'bite', label: 'Bite', path: 'face.lips.bite', feature: 'chin',
    hint: 'The jaw from the side: −1 an overbite (the lower lip and the chin back, the upper lip ahead), 0 a normal bite, 1 an underbite (the lower jaw forward)',
    presets: [
      { name: 'Overbite', value: -0.5, hint: 'The lower jaw back: the upper lip well ahead of the lower' },
      { name: 'Normal', value: 0, hint: 'The upper lip just ahead of the lower, the lower tucked behind it' },
      { name: 'Underbite', value: 0.5, hint: 'The lower jaw forward: the lower lip ahead of the upper' },
    ] },
};

/** a field's value in a DNA (its default where absent) */
export function fieldValue(d: HumanDNA, path: FaceFieldPath): number {
  const def = DNA_RANGES[path][2];
  if (path.startsWith('skin.')) return d.skin[path.slice('skin.'.length) as LipSkinKey] ?? def;
  if (path.startsWith('face.eyeShape.') || path.startsWith('face.earShape.')) {
    const [, g, side, k] = path.split('.') as [string, SideGroup, Side, string];
    return (d.face[g]?.[side] as Record<string, number | undefined> | undefined)?.[k] ?? def;
  }
  if (path.startsWith('face.shape.')) return d.face.shape?.[path.slice('face.shape.'.length) as keyof HumanFaceShape] ?? def;
  return d.face.lips?.[path.slice('face.lips.'.length) as keyof HumanLips] ?? def;
}

/** the DNA with a field set (left out at its default, so a reset gives back the very DNA) */
export function withField(d: HumanDNA, path: FaceFieldPath, v: number): HumanDNA {
  const [min, max, def] = DNA_RANGES[path];
  const x = Math.round(Math.min(max, Math.max(min, v)) * 1000) / 1000;
  if (path.startsWith('skin.')) {
    const k = path.slice('skin.'.length) as LipSkinKey;
    const skin = { ...d.skin };
    if (x === def) delete skin[k]; else skin[k] = x;
    return { ...d, skin };
  }
  if (path.startsWith('face.eyeShape.') || path.startsWith('face.earShape.')) {
    const [, g, side, k] = path.split('.') as [string, SideGroup, Side, string];
    const one: Record<string, number> = { ...(d.face[g]?.[side] as Record<string, number> | undefined) };
    if (x === def) delete one[k]; else one[k] = x;
    const both: Record<string, unknown> = { ...d.face[g] };
    if (Object.keys(one).length) both[side] = one; else delete both[side];
    const face: HumanDNA['face'] = { ...d.face, [g]: both };
    if (!Object.keys(both).length) delete face[g];
    return { ...d, face };
  }
  if (path.startsWith('face.shape.')) {
    const k = path.slice('face.shape.'.length) as keyof HumanFaceShape;
    const shape: HumanFaceShape = { ...d.face.shape };
    if (x === def) delete shape[k]; else shape[k] = x;
    const face: HumanDNA['face'] = { ...d.face, shape };
    if (!Object.keys(shape).length) delete face.shape;
    return { ...d, face };
  }
  const k = path.slice('face.lips.'.length) as keyof HumanLips;
  const lips: HumanLips = { ...d.face.lips };
  if (x === def) delete lips[k]; else lips[k] = x;
  const face: HumanDNA['face'] = { ...d.face, lips };
  if (!Object.keys(lips).length) delete face.lips;
  return { ...d, face };
}

// ---- the eyes' and the ears' own fields (Kobina, 24 Nov 2026: the eye's row "somehow touches what controls how much
// of the ears can be seen ... even the shoulder and neck"; "let's make panel groups (Eye, Ear)"): each side's DNA
// fields, MakeHuman's per-side targets and a warp about the eyeball (morph.rs EYE_CONTROLS, EAR_CONTROLS; face.rs
// shape_eyes), so an eye's or an ear's setting moves that eye or that ear and nothing else. Symmetry sets the other
// side the same (the tilt mirrored: clockwise on one side is anticlockwise on the other as the face is looked at)

/** a side's field: its key in face.eyeShape.l / face.earShape.l, how it shows (a ratio's `shown`), and `mirror` -1
 *  where the other side's mirror is its negative */
export interface SideField {
  key: string;
  label: string;
  hint: string;
  step: number;
  precision: number;
  suffix?: string;
  shown?: FieldShown;
  mirror?: -1;
}
/** a ratio shown for a field of -1 .. 1 whose ends are `lo`× and `hi`× (morph.rs EYE_HEIGHT, EYE_WIDTH) */
const ratioShown = (lo: number, hi: number): FieldShown => ({
  min: lo, max: hi, def: 1, step: 0.01, precision: 2, suffix: '×',
  to: (v) => (v >= 0 ? 1 + (hi - 1) * v : 1 + (1 - lo) * v),
  from: (x) => (x >= 1 ? (x - 1) / (hi - 1) : (x - 1) / (1 - lo)),
});
export const EYE_HEIGHT_SHOWN = ratioShown(0.7, 1.35);
export const EYE_WIDTH_SHOWN = ratioShown(0.75, 1.25);

export const EYE_SIDE_FIELDS: readonly SideField[] = [
  { key: 'open', label: 'Eye Open', step: 0.01, precision: 2, hint: 'How open the eye is, the lids parted at the middle: −1 narrowed, 1 wide open. The eye alone moves' },
  { key: 'height', label: 'Height', step: 0.01, precision: 2, shown: EYE_HEIGHT_SHOWN, hint: 'The eye\'s height, its lids and the skin round them about the eyeball: 1 as the face has it (its lid dots on the face)' },
  { key: 'width', label: 'Width', step: 0.01, precision: 2, shown: EYE_WIDTH_SHOWN, hint: 'The eye\'s width, corner to corner about the eyeball: 1 as the face has it (its corner dots on the face)' },
  { key: 'up', label: 'Vertical position', step: 0.1, precision: 1, suffix: ' mm', hint: 'The eye raised, its eyeball with it (below 0, lowered): its centre dot dragged up or down' },
  { key: 'apart', label: 'Spacing', step: 0.1, precision: 1, suffix: ' mm', hint: 'The eye moved out from the nose (below 0, in toward it): its centre dot dragged out or in' },
  { key: 'tilt', label: 'Angle', step: 1, precision: 0, suffix: '°', mirror: -1, hint: 'The eye turned about its centre, clockwise from north as the face is looked at (−105° .. 105°): Alt + drag one of its dots. With symmetry the other eye turns the other way, both outer corners up or both down' },
  { key: 'depth', label: 'Depth', step: 0.1, precision: 1, suffix: ' mm', hint: 'The eye forward, protruding (below 0, set back: deep-set), its eyeball with it' },
  { key: 'fold', label: 'Lid fold', step: 0.01, precision: 2, hint: 'The upper lid\'s fold: −1 low, hooding the lid, 1 high, a deep crease' },
  { key: 'epicanthus', label: 'Inner fold', step: 0.01, precision: 2, hint: 'The fold over the inner corner (epicanthic): −1 none, the corner open, 1 a full fold' },
];

export const EAR_SIDE_FIELDS: readonly SideField[] = [
  { key: 'size', label: 'Size', step: 0.01, precision: 2, hint: 'The ear\'s size: −1 small, 1 large (⇧ + drag one of its dots)' },
  { key: 'out', label: 'Outwardness', step: 0.01, precision: 2, hint: 'How far the whole ear stands out from the head, as the face is looked at: −1 flat to the head, 1 out (its lobe dot dragged out or in)' },
  { key: 'outTop', label: 'Upper outwardness', step: 0.01, precision: 2, hint: 'How far the ear\'s upper part stands out, the lobe still: −1 in, 1 out (its top dot dragged out or in)' },
  { key: 'up', label: 'Vertical position', step: 0.01, precision: 2, hint: 'The ear raised (below 0, lowered): ±1 about 19 mm' },
  { key: 'forward', label: 'Forward', step: 0.01, precision: 2, hint: 'The ear forward (below 0, back): 1 about 12 mm, −1 about 10 mm' },
  { key: 'turn', label: 'Turn', step: 0.01, precision: 2, hint: 'The ear turned, its top back (below 0, forward): Alt + drag one of its dots' },
  { key: 'lobe', label: 'Lobe', step: 0.01, precision: 2, hint: 'The lobe: −1 short, 1 long' },
];

export const sidePath = (g: SideGroup, side: Side, key: string) => `face.${g}.${side}.${key}` as SidePath;
export const otherSide = (s: Side): Side => (s === 'l' ? 'r' : 'l');
export const sideFields = (g: SideGroup) => (g === 'eyeShape' ? EYE_SIDE_FIELDS : EAR_SIDE_FIELDS);

/** a side's field in a DNA */
export const sideValue = (d: HumanDNA, g: SideGroup, side: Side, key: string) => fieldValue(d, sidePath(g, side, key));

/** the DNA with some of a side's fields set (`to`: by key), the other side's the same while symmetry is on */
export function withSides(d: HumanDNA, g: SideGroup, side: Side, to: Readonly<Record<string, number>>, symmetry: boolean): HumanDNA {
  const fields = sideFields(g);
  let out = d;
  for (const [key, v] of Object.entries(to)) {
    out = withField(out, sidePath(g, side, key), v);
    if (symmetry) out = withField(out, sidePath(g, otherSide(side), key), fields.find((f) => f.key === key)?.mirror ? -v : v);
  }
  return out;
}

/** an eye shape: each field's value on the left eye (the right's mirrored); the fields it leaves out stay as they are */
export interface EyeShape { name: string; hint: string; values: Readonly<Record<string, number>> }
// (the shapes the makeup and anatomy guides name, Harvard's Mass. Eye and Ear among them, on our fields: an eye is
// "almond" when it is longer than tall with its outer corner a little up, "round" when the white shows round the iris,
// "hooded" when a fold of skin hangs over the crease, "monolid" with no crease and an inner fold, "upturned" and
// "downturned" by the line through its corners (a canthal tilt of some 4-8° is the usual, a few degrees past it marked),
// "deep-set" or "protruding" by where the eyeball sits under the brow, "close-set" or "wide-set" by the gap between
// them against an eye's width)
const SHAPE_KEYS = ['open', 'height', 'width', 'tilt', 'depth', 'fold', 'epicanthus'];
const shape = (name: string, hint: string, v: Record<string, number>): EyeShape =>
  ({ name, hint, values: Object.fromEntries(SHAPE_KEYS.map((k) => [k, v[k] ?? 0])) });
export const EYE_SHAPES: readonly EyeShape[] = [
  shape('Almond', 'Longer than tall, tapering to the corners, the outer corner a little up; the iris touches both lids', { height: EYE_HEIGHT_SHOWN.from(0.94), width: EYE_WIDTH_SHOWN.from(1.06), tilt: -4 }),
  shape('Round', 'Taller and shorter, the white showing above or below the iris', { open: 0.35, height: EYE_HEIGHT_SHOWN.from(1.2), width: EYE_WIDTH_SHOWN.from(0.94) }),
  shape('Hooded', 'A fold of skin over the crease, the lid hidden under it', { open: -0.15, fold: -0.9 }),
  shape('Monolid', 'No crease to the lid, a fold over the inner corner, flatter and narrower', { open: -0.2, height: EYE_HEIGHT_SHOWN.from(0.9), fold: -1, epicanthus: 0.8, depth: 0.6 }),
  shape('Upturned', 'The outer corners higher than the inner', { tilt: -9 }),
  shape('Downturned', 'The outer corners lower than the inner', { tilt: 7 }),
  shape('Deep-set', 'Set back under the brow, the crease deep', { depth: -2, fold: 0.5 }),
  shape('Protruding', 'Prominent, standing forward from the brow and the cheek, more of the lid showing', { open: 0.2, depth: 2, fold: 0.3 }),
];
export const EYE_SPACINGS: readonly EyeShape[] = [
  { name: 'Close-set', hint: 'Nearer each other than an eye\'s width', values: { apart: -2.5 } },
  { name: 'Average', hint: 'An eye\'s width apart, as the face has them', values: { apart: 0 } },
  { name: 'Wide-set', hint: 'Further apart than an eye\'s width', values: { apart: 3 } },
];

/** the DNA with an eye shape on both eyes (the tilt mirrored on the right) */
export function withEyeShape(d: HumanDNA, s: EyeShape): HumanDNA {
  return withSides(d, 'eyeShape', 'l', s.values, true);
}
/** whether both eyes have an eye shape's values */
export const isEyeShape = (d: HumanDNA, s: EyeShape) => Object.entries(s.values).every(([k, v]) => {
  const m = EYE_SIDE_FIELDS.find((f) => f.key === k)?.mirror ? -1 : 1;
  const tol = k === 'tilt' ? 0.5 : k === 'apart' || k === 'depth' ? 0.05 : 0.005;
  return Math.abs(sideValue(d, 'eyeShape', 'l', k) - v) < tol && Math.abs(sideValue(d, 'eyeShape', 'r', k) - m * v) < tol;
});

/** a Transform feature's one slider: its size about its middle (a brow raised, a cheek's fullness; the jaw's width
 *  and the chin's protrusion are Chin's own), the mirror's with it while symmetry is on */
export function featureSetting(face: FaceInfo, id: string, symmetry: boolean): FaceSetting | null {
  const f = face.features.find((x) => x.id === id);
  if (!f) return null;
  const m = symmetry && f.mirror ? face.features.find((x) => x.id === f.mirror) : undefined;
  const sides = m ? [f, m] : [f];
  const key = `${id}${m ? '+' : ''}`, title = f.title.toLowerCase(), both = m ? ', the other side with it' : '';
  const base = id.replace(/-[lr]$/, '');
  if (base === 'jaw') return { ...JAW_WIDTH, label: 'Width' };
  if (base === 'chin') return { ...CHIN_OUT };
  if (base === 'brow') return mm(`${key}:raised`, 'Raised', id, [-6, 6], `How far the brow sits above where the face has it${both} (below 0, lower).`,
    sides.map((s) => ({ ids: s.landmarks, mm: [0, 1, 0] })));
  if (base === 'cheek') return mm(`${key}:full`, 'Fullness', id, [-6, 6], `How far the cheek stands out, outward and forward${both} (below 0, hollower).`,
    sides.map((s) => ({ ids: s.landmarks, mm: [0.7, 0, 0.7] })));
  return ratio(`${key}:size`, 'Size', id, [0.7, 1.3], `How big the ${title} is about its middle${both}: 1 as the face has it (its dots scaled together, as ⇧ + drag does).`,
    sides.map((s) => ({ ids: s.landmarks, scale: { axes: 'xyz', about: 'centre' } })));
}

// ---- the face's frame
export interface FaceFrame {
  /** a sculpt offset of 1 moves its landmark this far (editor.faceScale()) */
  k: number;
  /** each landmark as it would be unsculpted (m) */
  at: Map<string, V>;
  /** the midline's x; which way is forward (±z) and the face's left (±x) */
  mid: number;
  fwd: number;
  left: number;
  /** the landmarks on the midline (their own twins) */
  midline: Set<string>;
}

/** the frame from the last bake's landmarks (3 each as baked, then 3 each unsculpted), or null before one */
export function faceFrame(face: FaceInfo | null, L: Float32Array | null, k: number): FaceFrame | null {
  if (!face || !L) return null;
  const n = face.landmarks.length;
  if (L.length < 6 * n || !(k > 0)) return null;
  const at = new Map<string, V>(), midline = new Set<string>();
  face.landmarks.forEach((l, i) => {
    const j = 3 * (n + i);
    at.set(l.id, [L[j], L[j + 1], L[j + 2]]);
    if (l.twin === l.id) midline.add(l.id);
  });
  const xs = [...midline].map((id) => at.get(id)![0]);
  const mid = xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0;
  const tip = at.get('nose-tip'), ears = ['ear-top-l', 'ear-top-r'].map((id) => at.get(id)).filter((x): x is V => !!x);
  const fwd = tip && ears.length ? Math.sign(tip[2] - ears.reduce((a, e) => a + e[2], 0) / ears.length) || 1 : 1;
  const eye = at.get('eye-outer-l');
  const left = eye ? Math.sign(eye[0] - mid) || 1 : 1;
  return { k, at, mid, fwd, left, midline };
}

/** a setting's direction: per landmark, its offset per unit (the sculpt's metres) */
function direction(f: FaceFrame, s: FaceSetting): Map<string, V> {
  const out = new Map<string, V>();
  const add = (id: string, x: number, y: number, z: number) => {
    const o = out.get(id) ?? [0, 0, 0];
    o[0] += x / f.k; o[1] += y / f.k; o[2] += z / f.k;
    out.set(id, o);
  };
  for (const t of s.terms) {
    const ids = t.ids.filter((id) => f.at.has(id));
    if (!ids.length) continue;
    if (t.mm) {
      for (const id of ids) {
        const side = f.midline.has(id) ? f.left : Math.sign(f.at.get(id)![0] - f.mid) || 1;
        add(id, (side * t.mm[0]) / 1000, t.mm[1] / 1000, (f.fwd * t.mm[2]) / 1000);
      }
    }
    if (t.scale) {
      const { axes, about } = t.scale, g = t.scale.gain ?? 1;
      let c: V | undefined;
      if (about === 'centre') c = ids.reduce<V>((a, id) => { const u = f.at.get(id)!; return [a[0] + u[0] / ids.length, a[1] + u[1] / ids.length, a[2] + u[2] / ids.length]; }, [0, 0, 0]);
      else if (about === 'mid') c = [f.mid, 0, 0];
      else c = f.at.get(about);
      if (!c) continue;
      for (const id of ids) {
        const u = f.at.get(id)!;
        // a midline landmark stays on the midline
        const dx = axes !== 'y' && !f.midline.has(id) ? (u[0] - c[0]) * g : 0;
        const dy = axes !== 'x' ? (u[1] - c[1]) * g : 0;
        const dz = axes === 'xyz' ? (u[2] - c[2]) * g : 0;
        add(id, dx, dy, dz);
      }
    }
  }
  return out;
}

/** the coefficients that best explain the sculpt along the directions (least squares, each column scaled to one and a
 *  whisker of ridge, so a direction no landmark carries reads 0 and a near-tie stays finite) */
function fit(dirs: Map<string, V>[], sculpt: Record<string, Vec3>): number[] {
  const m = dirs.length;
  const A = dirs.map(() => new Array<number>(m).fill(0)), b = new Array<number>(m).fill(0);
  for (let i = 0; i < m; i++) {
    for (const [id, d] of dirs[i]) {
      const o = sculpt[id];
      if (o) b[i] += d[0] * o[0] + d[1] * o[1] + d[2] * o[2];
      for (let j = i; j < m; j++) {
        const e = dirs[j].get(id);
        if (e) A[i][j] += d[0] * e[0] + d[1] * e[1] + d[2] * e[2];
      }
    }
    for (let j = 0; j < i; j++) A[i][j] = A[j][i];
  }
  const n = A.map((r, i) => Math.sqrt(r[i]));
  const M = A.map((r, i) => r.map((x, j) => (n[i] > 0 && n[j] > 0 ? x / (n[i] * n[j]) : i === j ? 1 : 0) + (i === j ? 1e-9 : 0)));
  const y = b.map((x, i) => (n[i] > 0 ? x / n[i] : 0));
  // Gaussian elimination, partial pivoting
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    [y[c], y[p]] = [y[p], y[c]];
    const piv = M[c][c];
    if (Math.abs(piv) < 1e-15) continue;
    for (let r = c + 1; r < m; r++) {
      const f = M[r][c] / piv;
      if (!f) continue;
      for (let k = c; k < m; k++) M[r][k] -= f * M[c][k];
      y[r] -= f * y[c];
    }
  }
  const x = new Array<number>(m).fill(0);
  for (let r = m - 1; r >= 0; r--) {
    let s = y[r];
    for (let k = r + 1; k < m; k++) s -= M[r][k] * x[k];
    x[r] = Math.abs(M[r][r]) < 1e-15 ? 0 : s / M[r][r];
  }
  return x.map((v, i) => (n[i] > 0 ? v / n[i] : 0));
}

/** the settings' values as the DNA's sculpt has them (their defaults where nothing is sculpted) */
export function readSettings(f: FaceFrame, list: readonly FaceSetting[], sculpt: Record<string, Vec3>): number[] {
  const c = fit(list.map((s) => direction(f, s)), sculpt);
  // (the fit's crosstalk under half a shown step is the default itself, not a "-0.0")
  return list.map((s, i) => (Math.abs(c[i]) < 0.5 * 10 ** -(s.precision ?? 2) ? s.def : s.def + c[i]));
}

const [SMIN, SMAX] = DNA_RANGES['face.sculpt.*'];
const round = (x: number) => Math.round(x * 1e6) / 1e6;

/** the DNA with some of the settings set (`to`: by id; the others in `list` kept as they read) */
export function writeSettings(f: FaceFrame, list: readonly FaceSetting[], dna: HumanDNA, to: Readonly<Record<string, number>>): HumanDNA {
  const dirs = list.map((s) => direction(f, s));
  const now = fit(dirs, dna.face.sculpt);
  const sculpt: Record<string, Vec3> = { ...dna.face.sculpt };
  const touched = new Set<string>();
  list.forEach((s, i) => {
    const v = to[s.id];
    if (v === undefined || !Number.isFinite(v)) return;
    const dc = Math.max(s.min, Math.min(s.max, v)) - s.def - now[i];
    if (Math.abs(dc) < 1e-9) return;
    dirs[i].forEach((d, id) => {
      const o = sculpt[id] ?? [0, 0, 0];
      sculpt[id] = [o[0] + dc * d[0], o[1] + dc * d[1], o[2] + dc * d[2]];
      touched.add(id);
    });
  });
  if (!touched.size) return dna;
  const c = (x: number) => round(Math.max(SMIN, Math.min(SMAX, x)));
  for (const id of touched) {
    const v: Vec3 = [c(sculpt[id][0]), c(sculpt[id][1]), c(sculpt[id][2])];
    if (Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) < 2e-6) delete sculpt[id]; else sculpt[id] = v;
  }
  return { ...dna, face: { ...dna.face, sculpt } };
}
