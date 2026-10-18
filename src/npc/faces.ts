// The faces of Kobina's Sketchfab people (tools/npc/people/lowpoly.py): one face kit a sex (eyes, brows, lips, lashes,
// eyeliner, his beards), shaped per person by the people's vertex shader (src/npc/materials.ts) from a face's numbers.
// The simulation gives everyone one of its sixteen faces (wasm/accra-sim ped.rs dress(): 0 to 7 men's, 8 to 15
// women's); here each is a set of numbers, edited in the editor's face library (src/editor/ui/PeopleLibrary.tsx), saved
// in the world edits (settings.faces) and read back when the game starts. Kobina, 18 Oct 2026: "add a face library to
// the assets so I can select one and edit it in a modal".
// Cost: one uniform array (48 vec4) read by the face parts' vertices only (a few hundred a person, at the near level);
// nothing a frame on the CPU.
import type { SettingValue } from '../data/worldEdits';

/** the simulation's faces: men's 0 to 7, women's 8 to 15 */
export const FACE_SLOTS = 16;
/** vec4s a face takes in the shader's array */
export const FACE_VEC4 = 3;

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
}

/** the order a face's numbers are saved in */
const KEYS: (keyof FaceParams)[] = ['eyeW', 'eyeH', 'eyeLift', 'eyeTone', 'browThick', 'browLift', 'browArch', 'lipW', 'lipH', 'lipTint', 'beard', 'liner', 'lashes'];

const f = (eyeW: number, eyeH: number, eyeLift: number, eyeTone: number, browThick: number, browLift: number, browArch: number,
  lipW: number, lipH: number, lipTint: number, beard: number, liner = false, lashes = false): FaceParams =>
  ({ eyeW, eyeH, eyeLift, eyeTone, browThick, browLift, browArch, lipW, lipH, lipTint, beard, liner, lashes });

/** the faces as they come (the first four of each sex are the ones the pack used to bake; 5, 7 and 13 are the
 *  simulation's older faces) */
export const FACE_DEFAULTS: readonly FaceParams[] = [
  f(1, 1, 0, 0.1, 1, 0, 0, 1, 1, 0.1, 1),
  f(1.06, 1.08, 0, 0.3, 1.35, -0.6, 0, 1, 1, 0, 0),
  f(1, 1, 0, 0.15, 1, 2, 1.5, 1.04, 1.3, 0.15, 2),
  f(0.96, 0.92, 0, 0.05, 0.8, 0, 0, 1.06, 1.1, 0.05, 3),
  f(1.03, 0.95, 0.5, 0.2, 1.15, 1, 0.5, 0.97, 1.15, 0.1, 0),
  f(0.94, 0.88, -0.5, 0.1, 1.2, -0.5, 1, 1.05, 0.95, 0, 3),
  f(1.08, 1.05, 0, 0.4, 0.9, 1.5, 2, 1.02, 1.2, 0.2, 2),
  f(0.97, 0.9, 0, 0.1, 1.3, 0, 0.5, 1.08, 1, 0.05, 1),
  f(1, 1, 0, 0.15, 1, 0, 0, 1, 1, 0.3, 0, true, true),
  f(1.07, 1.1, 0, 0.3, 0.75, 0, 0, 1, 1, 0.4, 0, true, true),
  f(1, 1, 0, 0.1, 1, 0, 0, 1.06, 1.35, 0.5, 0, false, true),
  f(0.95, 0.9, 0, 0.2, 1, 2.5, 2, 0.96, 1.1, 0.25, 0, true, true),
  f(1.04, 1.04, 0.5, 0.45, 0.9, 1, 1, 1.02, 1.2, 0.6, 0, true, false),
  f(0.95, 0.88, -0.5, 0.1, 0.85, -0.5, 0.5, 1.04, 0.95, 0.1, 0, false, false),
  f(1.1, 1, 0, 0.2, 0.8, 1.5, 1.5, 0.98, 1.25, 0.7, 0, true, true),
  f(0.98, 1.06, 0, 0.35, 1.1, 0.5, 0, 1.04, 1.15, 0.35, 0, false, true),
];

/** what each control may go to */
export const FACE_RANGES: Partial<Record<keyof FaceParams, [number, number, number]>> = {
  eyeW: [0.8, 1.25, 0.01], eyeH: [0.7, 1.3, 0.01], eyeLift: [-3, 3, 0.1], eyeTone: [0, 1, 0.01],
  browThick: [0.5, 2, 0.01], browLift: [-3, 5, 0.1], browArch: [-2, 4, 0.1],
  lipW: [0.8, 1.25, 0.01], lipH: [0.7, 1.6, 0.01], lipTint: [0, 1, 0.01],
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

/** the shader's array: per face (eyeW, eyeH, eyeLift m, browThick), (browLift m, browArch m, lipW, lipH),
 *  (beard, liner + 2 lashes, eyeTone, lipTint) */
export const faceUniform = { value: new Float32Array(FACE_SLOTS * FACE_VEC4 * 4) };

/** the faces now (the editor changes them; the shader reads faceUniform) */
const now: FaceParams[] = FACE_DEFAULTS.map((d) => ({ ...d }));

export function face(slot: number): FaceParams { return now[slot]; }

export function setFace(slot: number, p: FaceParams): void {
  now[slot] = { ...p };
  const a = faceUniform.value, o = slot * FACE_VEC4 * 4;
  a.set([p.eyeW, p.eyeH, p.eyeLift / 1000, p.browThick, p.browLift / 1000, p.browArch / 1000, p.lipW, p.lipH,
    p.beard, (p.liner ? 1 : 0) + (p.lashes ? 2 : 0), p.eyeTone, p.lipTint], o);
}

/** the saved faces (world edits' settings.faces: a face's numbers by faceKey), the others as they come */
export function loadFaces(saved: Record<string, SettingValue> | undefined): void {
  for (let s = 0; s < FACE_SLOTS; s++) setFace(s, fromArray(saved?.[faceKey(s)] as number[] | undefined, s));
}
loadFaces(undefined);

// ---- the same shaping on the CPU, for the editor's preview (keep in step with materials.ts)
/** the brows' half width: their arch is highest in the middle and nothing at their ends */
export const BROW_HALF = 0.03;

/** where a face part's vertex goes for this face: `p` its rest place, `off` its offset from its part's centre */
export function shapeFace(kind: number, p: readonly number[], off: readonly number[], q: FaceParams, out: number[]): void {
  out[0] = p[0]; out[1] = p[1]; out[2] = p[2];
  if (kind === K.brow) {
    out[1] += off[1] * (q.browThick - 1) + q.browLift / 1000 + (q.browArch / 1000) * Math.max(0, 1 - (off[0] / BROW_HALF) ** 2);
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
  if (kind === K.lashes) return q.lashes;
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
