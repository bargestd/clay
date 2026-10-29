// The faces of Kobina's Sketchfab people (tools/npc/people/lowpoly.py): one face kit a sex (eyes, brows, lips, lashes,
// eyeliner, his beards), shaped per person by the people's vertex shader (src/npc/materials.ts) from a face's numbers.
// The simulation gives everyone one of its sixteen faces (wasm/accra-sim ped.rs dress(): 0 to 7 men's, 8 to 15
// women's); here each is a set of numbers, edited in the editor's face library (src/editor/ui/PeopleLibrary.tsx), saved
// in the world edits (settings.faces) and read back when the game starts. Kobina, 18 Oct 2026: "add a face library to
// the assets so I can select one and edit it in a modal".
// Kobina, the same evening: "with the face editing settings, add shape options, head width, head height, nose (shape
// options, height, top width, bottom width), chin (height, width, protrusion, shape), more lip settings (philtrum,
// cupid's bow, oral commissures)": the head's own shape, which the people's shader lays over the head as smooth fields
// from its landmarks (src/npc/headMorph.ts). A face's numbers go to the GPU as a row of a small texture.
// Cost: a 13 x 16 float texture (3.3 kB), made when street life starts, written again only on a change; read by the
// Sketchfab heads' vertices and their skin between the nose and the chin (headMorph.ts); nothing a frame on the CPU.
import * as THREE from 'three';
import type { SettingValue } from '../data/worldEdits';
import { memory } from '../stream/memory';
import { HEAD_TEXEL0, HEAD_TEXELS } from './headMorph';

/** the simulation's faces: men's 0 to 7, women's 8 to 15 */
export const FACE_SLOTS = 16;
/** texels a face takes in the shader's texture (a row each): the face parts' three, then the head's */
export const FACE_VEC4 = HEAD_TEXEL0 + HEAD_TEXELS;

/** a face part's kind (the high byte of a vertex's `aHair`: lowpoly.py K_*) */
export const K = { eye: 1, brow: 2, lips: 3, lashes: 4, liner: 5, beard: 6, goatee: 7, short: 8, shaven: 9 } as const;
/** a man's beard */
export const BEARDS = ['None', 'Full', 'Goatee', 'Short'] as const;

export interface FaceParams {
  /** the eyes' width and height (1: the model's), and how far they are raised (mm) */
  eyeW: number; eyeH: number; eyeLift: number;
  /** the iris: 0 dark brown .. 1 hazel */
  eyeTone: number;
  /** the brows' thickness (1: the model's), how far they are raised (mm), how much higher their middle is (mm) */
  browThick: number; browLift: number; browArch: number;
  /** the lips' width and fullness (1: the model's), and their colour: 0 the skin's own, darker .. 1 a deep plum */
  lipW: number; lipH: number; lipTint: number;
  /** a man's beard (BEARDS); a woman's eyeliner and lashes */
  beard: number; liner: boolean; lashes: boolean;
  /** the face's shape (SHAPES: the one last picked, which set the five after the head's size) */
  shape: number;
  /** the head's width and height (1: the model's; taller from the chin up) */
  headW: number; headH: number;
  /** the face's width at the forehead, the cheekbones and the jaw (1: the model's), the jaw's corners (-1 round .. 1
   *  square), the lower face's length (1: the model's) */
  forehead: number; cheeks: number; jaw: number; jawCorner: number; faceLen: number;
  /** the nose (NOSES: the shape last picked, which set the rest): its length (root to base), its width at the root and
   *  at the wings (1: the model's), its bridge (-1 low .. 1 high), a hump (below 0 a dip), its tip's lift (-1 down .. 1
   *  up) and how far it stands out */
  nose: number; noseLen: number; noseTop: number; noseBase: number; bridge: number; hump: number; tipLift: number; tipOut: number;
  /** the chin (CHINS: the type last picked, which set the rest): its height and width (1: the model's), how far it
   *  stands out (mm); its form: pointed (1) or square (-1), a cleft, a double chin, fleshy, crooked */
  chin: number; chinH: number; chinW: number; chinOut: number; chinPoint: number; cleft: number; double: number; fleshy: number; crooked: number;
  /** the philtrum: how much lower the mouth is (mm), its width and its depth (mm); the cupid's bow (mm); the mouth's
   *  corners (the oral commissures): raised (mm; below 0 lowered) and drawn in (mm) */
  philH: number; philW: number; philD: number; bow: number; cornerLift: number; cornerIn: number;
  /** the forehead: its height above the brows (1: the model's), how far it leans back (-1 .. 1), the brow ridge and
   *  its fullness (mm) */
  foreH: number; foreSlope: number; browRidge: number; foreFull: number;
  /** his beard's hair: how long (mm) and how thick (0 .. 1) */
  beardLen: number; beardDense: number;
  /** the temples' width (1: the model's), and how far the lips stand out (mm) */
  templeW: number; lipOut: number;
  /** how full the temples are (mm: below 0 hollow) */
  templeFull: number;
}

/** the order a face's numbers are saved in (the head's after the parts': a face saved before them reads as it was) */
const KEYS: (keyof FaceParams)[] = ['eyeW', 'eyeH', 'eyeLift', 'eyeTone', 'browThick', 'browLift', 'browArch', 'lipW', 'lipH', 'lipTint', 'beard', 'liner', 'lashes',
  'shape', 'headW', 'headH', 'forehead', 'cheeks', 'jaw', 'jawCorner', 'faceLen',
  'nose', 'noseLen', 'noseTop', 'noseBase', 'bridge', 'hump', 'tipLift', 'tipOut',
  'chin', 'chinH', 'chinW', 'chinOut', 'chinPoint', 'cleft', 'double', 'fleshy', 'crooked',
  'philH', 'philW', 'philD', 'bow', 'cornerLift', 'cornerIn', 'foreH', 'foreSlope', 'browRidge', 'foreFull', 'beardLen', 'beardDense', 'templeW', 'lipOut', 'templeFull'];

type Preset<K extends keyof FaceParams> = { name: string; v: Pick<FaceParams, K> };
/** the face shapes (Kobina's reference: oval, round, square, heart, diamond, rectangle, triangle, inverted triangle) */
export const SHAPES: Preset<'forehead' | 'templeW' | 'cheeks' | 'jaw' | 'jawCorner' | 'faceLen' | 'chinW'>[] = [
  { name: 'As made', v: { forehead: 1, templeW: 1, cheeks: 1, jaw: 1, jawCorner: 0, faceLen: 1, chinW: 1 } },
  { name: 'Oval', v: { forehead: 0.97, templeW: 0.98, cheeks: 1, jaw: 0.94, jawCorner: 0.1, faceLen: 1.06, chinW: 1 } },
  { name: 'Round', v: { forehead: 1.03, templeW: 1.02, cheeks: 1.07, jaw: 1.07, jawCorner: 0.3, faceLen: 0.92, chinW: 1.25 } },
  { name: 'Square', v: { forehead: 1.05, templeW: 1.03, cheeks: 1.03, jaw: 1.08, jawCorner: 0.6, faceLen: 0.97, chinW: 1.4 } },
  { name: 'Heart', v: { forehead: 1.08, templeW: 1.06, cheeks: 1.03, jaw: 0.88, jawCorner: -0.5, faceLen: 1, chinW: 0.6 } },
  { name: 'Diamond', v: { forehead: 0.9, templeW: 0.92, cheeks: 1.1, jaw: 0.9, jawCorner: -0.3, faceLen: 1.04, chinW: 0.75 } },
  { name: 'Rectangle', v: { forehead: 1.03, templeW: 1.02, cheeks: 1, jaw: 1.05, jawCorner: 0.5, faceLen: 1.12, chinW: 1.3 } },
  { name: 'Triangle (pear)', v: { forehead: 0.9, templeW: 0.93, cheeks: 0.98, jaw: 1.1, jawCorner: 0.4, faceLen: 1, chinW: 1.3 } },
  { name: 'Inverted triangle', v: { forehead: 1.1, templeW: 1.07, cheeks: 1.04, jaw: 0.88, jawCorner: -0.2, faceLen: 1.02, chinW: 0.8 } },
];
/** the noses */
export const NOSES: Preset<'noseLen' | 'noseTop' | 'noseBase' | 'bridge' | 'hump' | 'tipLift' | 'tipOut'>[] = [
  { name: 'As made', v: { noseLen: 1, noseTop: 1, noseBase: 1, bridge: 0, hump: 0, tipLift: 0, tipOut: 0 } },
  { name: 'Straight', v: { noseLen: 1.03, noseTop: 0.95, noseBase: 0.97, bridge: 0.5, hump: 0, tipLift: 0, tipOut: 0.15 } },
  { name: 'Broad', v: { noseLen: 0.97, noseTop: 1.15, noseBase: 1.3, bridge: -0.4, hump: 0, tipLift: 0, tipOut: -0.1 } },
  { name: 'Flat', v: { noseLen: 0.94, noseTop: 1.12, noseBase: 1.22, bridge: -1, hump: 0, tipLift: 0.15, tipOut: -0.4 } },
  { name: 'Button', v: { noseLen: 0.88, noseTop: 0.95, noseBase: 1.05, bridge: -0.3, hump: 0, tipLift: 0.35, tipOut: 0.1 } },
  { name: 'Upturned', v: { noseLen: 0.96, noseTop: 1, noseBase: 1, bridge: -0.1, hump: -0.6, tipLift: 0.9, tipOut: 0.15 } },
  { name: 'Aquiline (Roman)', v: { noseLen: 1.08, noseTop: 1, noseBase: 1, bridge: 0.6, hump: 1, tipLift: -0.6, tipOut: 0.25 } },
  { name: 'Nubian', v: { noseLen: 1.07, noseTop: 1.04, noseBase: 1.25, bridge: 0.4, hump: 0, tipLift: 0, tipOut: 0.15 } },
  { name: 'Greek', v: { noseLen: 1.05, noseTop: 0.95, noseBase: 0.95, bridge: 1, hump: 0, tipLift: 0, tipOut: 0.1 } },
];
/** the chins (Kobina's reference: its thirteen types), after the standard one (the model's, its pad 6 mm further out:
 *  Kobina, 18 Oct 2026); the long, short, narrow, wide, weak and protruding ones are their height, width and protrusion,
 *  the rest a form of their own */
export const CHINS: Preset<'chinH' | 'chinW' | 'chinOut' | 'chinPoint' | 'cleft' | 'double' | 'fleshy' | 'crooked'>[] = [
  { name: 'Standard', v: { chinH: 1, chinW: 1, chinOut: 6, chinPoint: 0, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Cleft', v: { chinH: 1, chinW: 1.2, chinOut: 7, chinPoint: 0, cleft: 1, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Double', v: { chinH: 1, chinW: 1.15, chinOut: 6, chinPoint: 0, cleft: 0, double: 1, fleshy: 0.5, crooked: 0 } },
  { name: 'Weak or receding', v: { chinH: 0.92, chinW: 0.95, chinOut: 0, chinPoint: 0, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Protruding', v: { chinH: 1.05, chinW: 1.05, chinOut: 12, chinPoint: 0, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Square', v: { chinH: 1, chinW: 1.8, chinOut: 7, chinPoint: -1, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Round', v: { chinH: 1, chinW: 1.35, chinOut: 6, chinPoint: -0.3, cleft: 0, double: 0, fleshy: 0.3, crooked: 0 } },
  { name: 'Pointed', v: { chinH: 1.1, chinW: 0.5, chinOut: 7.5, chinPoint: 1, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Long', v: { chinH: 1.4, chinW: 1, chinOut: 7, chinPoint: 0, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Short', v: { chinH: 0.7, chinW: 1.05, chinOut: 6, chinPoint: 0, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Fleshy', v: { chinH: 1, chinW: 1.25, chinOut: 8, chinPoint: 0, cleft: 0, double: 0.3, fleshy: 1, crooked: 0 } },
  { name: 'Narrow', v: { chinH: 1, chinW: 0.6, chinOut: 6, chinPoint: 0.3, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Wide', v: { chinH: 1, chinW: 1.7, chinOut: 6, chinPoint: -0.3, cleft: 0, double: 0, fleshy: 0, crooked: 0 } },
  { name: 'Crooked', v: { chinH: 1, chinW: 1, chinOut: 6, chinPoint: 0, cleft: 0, double: 0, fleshy: 0, crooked: 1 } },
];
const pick = <T extends { name: string }>(list: T[], name: string): number => Math.max(0, list.findIndex((p) => p.name === name));

/** a face with a shape, a nose and a chin of the lists, and its mouth (philtrum height, depth; cupid's bow; corners) */
const f = (eyeW: number, eyeH: number, eyeLift: number, eyeTone: number, browThick: number, browLift: number, browArch: number,
  lipW: number, lipH: number, lipTint: number, beard: number, liner: boolean, lashes: boolean,
  shape: string, nose: string, chin: string, [philH, philD, bow, cornerLift]: number[], [headW, headH] = [1, 1], [browRidge, foreSlope] = [0, 0]): FaceParams => {
  const sh = pick(SHAPES, shape), no = pick(NOSES, nose), ch = pick(CHINS, chin === 'As made' ? 'Standard' : chin);
  return { eyeW, eyeH, eyeLift, eyeTone, browThick, browLift, browArch, lipW, lipH, lipTint, beard, liner, lashes,
    shape: sh, headW, headH, ...SHAPES[sh].v, nose: no, ...NOSES[no].v, chin: ch, ...CHINS[ch].v,
    philH, philW: 10, philD, bow, cornerLift, cornerIn: 0, foreH: 1, foreSlope, browRidge, foreFull: 0,
    beardLen: beard === 1 ? 9 : beard === 3 ? 2.5 : 6, beardDense: 0.85, lipOut: 0, templeFull: 0 };
};

/** the faces as they come (the first four of each sex are the ones the pack used to bake; 5, 7 and 13 are the
 *  simulation's older faces): the heads as made (Kobina, 18 Oct 2026: "looks like you broke the default appearance"),
 *  the eyes, brows, lips and beards their own */
export const FACE_DEFAULTS: readonly FaceParams[] = [
  f(1, 1, 0, 0.1, 1, 0, 0, 1, 1, 0.1, 1, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1.06, 1.08, 0, 0.3, 1.35, -0.6, 0, 1, 1, 0, 0, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1, 1, 0, 0.15, 1, 2, 1.5, 1.04, 1.3, 0.15, 2, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(0.96, 0.92, 0, 0.05, 0.8, 0, 0, 1.06, 1.1, 0.05, 3, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1.03, 0.95, 0.5, 0.2, 1.15, 1, 0.5, 0.97, 1.15, 0.1, 0, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(0.94, 0.88, -0.5, 0.1, 1.2, -0.5, 1, 1.05, 0.95, 0, 3, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1.08, 1.05, 0, 0.4, 0.9, 1.5, 2, 1.02, 1.2, 0.2, 2, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(0.97, 0.9, 0, 0.1, 1.3, 0, 0.5, 1.08, 1, 0.05, 1, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1, 1, 0, 0.15, 1, 0, 0, 1, 1, 0.3, 0, true, true, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1.07, 1.1, 0, 0.3, 0.75, 0, 0, 1, 1, 0.4, 0, true, true, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1, 1, 0, 0.1, 1, 0, 0, 1.06, 1.35, 0.5, 0, false, true, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(0.95, 0.9, 0, 0.2, 1, 2.5, 2, 0.96, 1.1, 0.25, 0, true, true, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1.04, 1.04, 0.5, 0.45, 0.9, 1, 1, 1.02, 1.2, 0.6, 0, true, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(0.95, 0.88, -0.5, 0.1, 0.85, -0.5, 0.5, 1.04, 0.95, 0.1, 0, false, false, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(1.1, 1, 0, 0.2, 0.8, 1.5, 1.5, 0.98, 1.25, 0.7, 0, true, true, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
  f(0.98, 1.06, 0, 0.35, 1.1, 0.5, 0, 1.04, 1.15, 0.35, 0, false, true, 'As made', 'As made', 'As made', [0, 0, 0, 0]),
];

/** what each control may go to */
export const FACE_RANGES: Partial<Record<keyof FaceParams, [number, number, number]>> = {
  eyeW: [0.8, 1.25, 0.01], eyeH: [0.7, 1.3, 0.01], eyeLift: [-3, 3, 0.1], eyeTone: [0, 1, 0.01],
  browThick: [0.5, 2, 0.01], browLift: [-3, 5, 0.1], browArch: [-2, 4, 0.1],
  lipW: [0.8, 1.25, 0.01], lipH: [0.7, 1.6, 0.01], lipTint: [0, 1, 0.01],
  headW: [0.85, 1.15, 0.005], headH: [0.88, 1.12, 0.005],
  forehead: [0.85, 1.15, 0.005], cheeks: [0.85, 1.15, 0.005], jaw: [0.8, 1.2, 0.005], jawCorner: [-1, 1, 0.05], faceLen: [0.85, 1.15, 0.005],
  noseLen: [0.8, 1.2, 0.005], noseTop: [0.8, 1.3, 0.005], noseBase: [0.8, 1.45, 0.005], bridge: [-1, 1, 0.05], hump: [-1, 1, 0.05], tipLift: [-3, 1, 0.05], tipOut: [-1, 1, 0.05],
  chinH: [0.6, 1.5, 0.005], chinW: [0.4, 2.2, 0.01], chinOut: [-8, 14, 0.1], templeW: [0.85, 1.15, 0.005], templeFull: [-5, 5, 0.1], lipOut: [-4, 6, 0.1],
  philH: [-3, 5, 0.1], philW: [6, 16, 0.1], philD: [0, 1.5, 0.05], bow: [0, 1.5, 0.05], cornerLift: [-3, 3, 0.1], cornerIn: [-1, 3, 0.1],
  foreH: [0.85, 1.2, 0.005], foreSlope: [-1, 1, 0.05], browRidge: [-2, 4, 0.1], foreFull: [-2, 4, 0.1],
  beardLen: [1, 25, 0.5], beardDense: [0, 1, 0.01],
};

export const isMan = (slot: number): boolean => slot < 8;
/** the simulation's older faces */
export const OLDER = new Set([5, 7, 13]);
export const faceName = (slot: number): string => `${isMan(slot) ? 'Man' : 'Woman'} ${(slot % 8) + 1}${OLDER.has(slot) ? ' (older)' : ''}`;
/** a face's key in the saved settings */
export const faceKey = (slot: number): string => `${isMan(slot) ? 'm' : 'f'}${slot % 8}`;

export function toArray(p: FaceParams): number[] {
  return KEYS.map((k) => Number(p[k]));
}

export function fromArray(a: readonly number[] | undefined, slot: number): FaceParams {
  const d = FACE_DEFAULTS[slot];
  if (!Array.isArray(a)) return { ...d };
  const out = { ...d } as Record<keyof FaceParams, number | boolean>;
  KEYS.forEach((k, i) => {
    const v = Number(a[i]);
    if (Number.isFinite(v)) out[k] = typeof d[k] === 'boolean' ? v > 0.5 : v;
  });
  return out as unknown as FaceParams;
}

/** the shader's numbers, a row a face: (eyeW, eyeH, eyeLift m, browThick), (browLift m, browArch m, lipW, lipH),
 *  (beard, liner + 2 lashes, eyeTone, lipTint), then the head's (headMorph.ts: its size and shape, the nose, the chin,
 *  the mouth) */
const faceData = new Float32Array(FACE_SLOTS * FACE_VEC4 * 4);
let faceTex: THREE.DataTexture | null = null;

/** the faces' texture (made on first use: street life's materials, the editor's preview) */
export function faceTexture(): THREE.DataTexture {
  if (!faceTex) {
    faceTex = new THREE.DataTexture(faceData, FACE_VEC4, FACE_SLOTS, THREE.RGBAFormat, THREE.FloatType);
    faceTex.minFilter = faceTex.magFilter = THREE.NearestFilter;
    faceTex.generateMipmaps = false;
    faceTex.needsUpdate = true;
    memory.add('life', faceData.byteLength);
  }
  return faceTex;
}

/** the faces now (the editor changes them; the shader reads faceUniform) */
const now: FaceParams[] = FACE_DEFAULTS.map((d) => ({ ...d }));

export function face(slot: number): FaceParams { return now[slot]; }

export function setFace(slot: number, p: FaceParams): void {
  now[slot] = { ...p };
  faceData.set([p.eyeW, p.eyeH, p.eyeLift / 1000, p.browThick, p.browLift / 1000, p.browArch / 1000, p.lipW, p.lipH,
    p.beard, (p.liner ? 1 : 0) + (p.lashes ? 2 : 0), p.eyeTone, p.lipTint,
    p.headW, p.headH, p.forehead, p.cheeks, p.jaw, p.jawCorner, p.faceLen, p.noseLen,
    p.noseTop, p.noseBase, p.bridge, p.hump, p.tipLift, p.tipOut, p.chinH, p.chinW,
    p.chinOut, p.chinPoint, p.cleft, p.double, p.fleshy, p.crooked, p.philH, p.philW,
    p.philD, p.bow, p.cornerLift, p.cornerIn, p.foreH, p.foreSlope, p.browRidge, p.foreFull,
    p.beardLen, p.beardDense, p.templeW, p.lipOut, p.templeFull, 0, 0, 0], slot * FACE_VEC4 * 4);
  if (faceTex) faceTex.needsUpdate = true;
}

/** the saved faces (world edits' settings.faces: a face's numbers by faceKey), the others as they come */
export function loadFaces(saved: Record<string, SettingValue> | undefined): void {
  for (let s = 0; s < FACE_SLOTS; s++) setFace(s, fromArray(saved?.[faceKey(s)] as number[] | undefined, s));
}
loadFaces(undefined);

// ---- the same shaping on the CPU, for the editor's preview (keep in step with materials.ts)

/** where a face part's vertex goes for this face: `p` its rest place, `off` its offset from its part's centre. `fields`:
 *  the eyes' and lips' sizes are the head's fields (headMorph.ts, in the shader), and only the brows are shaped here */
export function shapeFace(kind: number, p: readonly number[], off: readonly number[], q: FaceParams, out: number[], fields = false): void {
  out[0] = p[0]; out[1] = p[1]; out[2] = p[2];
  // (the brows are drawn per pixel from the face's numbers, on a patch that does not move: src/npc/hairLook.ts hairBrow)
  if (kind === K.brow) {
    return;
  } else if (fields) {
    return;
  } else if (kind === K.lips) {
    out[0] += off[0] * (q.lipW - 1);
    out[1] += off[1] * (q.lipH - 1);
  } else if (kind === K.eye || kind === K.lashes || kind === K.liner) {
    out[0] += off[0] * (q.eyeW - 1);
    out[1] += off[1] * (q.eyeH - 1) + q.eyeLift / 1000;
  }
}

/** whether a face part of this kind is worn by this face */
export function wornBy(kind: number, q: FaceParams): boolean {
  // (lashes are everyone's, as they grow; the flag makes them long: hairLook.ts hairLash)
  if (kind === K.lashes) return true;
  if (kind === K.liner) return q.liner;
  if (kind === K.beard) return Math.round(q.beard) === 1;
  if (kind === K.goatee) return Math.round(q.beard) === 2;
  if (kind === K.short) return Math.round(q.beard) === 3;
  if (kind === K.shaven) return Math.round(q.beard) === 0 || Math.round(q.beard) === 2;
  return true;
}

/** the iris's colour (linear) and the lips' (from the skin's), as the shader makes them */
export function irisColour(q: FaceParams): [number, number, number] {
  const t = q.eyeTone;
  return [0.022 + (0.11 - 0.022) * t, 0.012 + (0.06 - 0.012) * t, 0.007 + (0.02 - 0.007) * t];
}
export function lipColour(skin: readonly number[], q: FaceParams): [number, number, number] {
  const t = q.lipTint, a = [skin[0] * 0.72, skin[1] * 0.5, skin[2] * 0.48], b = [0.11, 0.025, 0.035];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
