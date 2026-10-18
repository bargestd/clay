// Hair (the editor's hair library, src/editor/ui/PeopleLibrary.tsx's Hair tab; Kobina, 18 Oct 2026: "hair next"): the
// simulation's sixteen hairstyles (a man's eight, then a woman's: tools/npc/people/build.py STYLES_M, STYLES_F), each
// with a shape the people's vertex shader gives the Sketchfab people's version of it (src/npc/materials.ts: its width,
// height and depth from the head's centre, and how long what hangs is) and how common it is (the simulation's weights,
// wasm/accra-sim set_hair_weights: for everyone, as the style is everyone's); and the four hair colours everyone's hair
// is drawn in. Saved in the world edits (settings.hair), read when street life starts.
// The hair itself (Kobina, 18 Oct 2026: "make hair that looks like hair up close and degrades the farther the camera
// is"): each style's hair length, density and curl, which the hair's layers draw (src/npc/hairShell.ts).
// Cost: 16 + 16 + 4 uniforms; the shaping is the hairstyles' vertices' only (a few hundred a person, a multiply-add).
import type { SettingValue } from '../data/worldEdits';

export const HAIR_SLOTS = 16;
export const HAIR_NAMES = ['shaved', 'low', 'fade', 'waves', 'short', 'high top', 'locs', 'afro', 'puff', 'bun', 'short', 'braids', 'rows', 'head tie', 'afro', 'bob'];
/** what hangs (plaits, locs, a bob's fall): the styles whose length is theirs to change */
export const HANGS = new Set([6, 11, 15]);

export interface HairParams {
  /** the style's width, height (above the head's middle) and depth (front to back), 1 as it comes */
  width: number; height: number; depth: number;
  /** how far what hangs reaches, 1 as it comes */
  length: number;
  /** how common it is among the people of its sex: a weight against the other seven */
  weight: number;
  /** its hairs: how long (mm), how thick they grow (0 .. 1), how tightly they coil (0 straight .. 1) */
  hairLen: number; density: number; curl: number;
}

/** the simulation's weights as built (wasm/accra-sim ped.rs HAIR_M, HAIR_F), in tenths */
const WEIGHTS = [10, 28, 24, 10, 12, 4, 6, 6, 14, 12, 12, 22, 12, 12, 6, 10];
/** each style's hairs as they come: length (mm), density, curl (a head tie, 13, has none: it is cloth) */
const HAIRS: [number, number, number][] = [
  [1.2, 0.9, 1], [3, 0.95, 1], [4, 0.95, 1], [3.5, 0.95, 0.55], [6, 0.95, 1], [8, 0.95, 1], [2.5, 0.75, 0.6], [9, 0.95, 1],
  [5, 0.95, 1], [3, 0.95, 0.8], [5, 0.95, 1], [2, 0.7, 0.4], [2, 0.8, 0.4], [0, 0, 0], [9, 0.95, 1], [4, 0.95, 0.25],
];
/** the styles whose hair is cut shorter low on the sides and the back (a fade) */
export const FADES = new Set([2]);
export const HAIR_DEFAULTS: readonly HairParams[] = WEIGHTS.map((w, k) => ({ width: 1, height: 1, depth: 1, length: 1, weight: w / 10,
  hairLen: HAIRS[k][0], density: HAIRS[k][1], curl: HAIRS[k][2] }));
export const HAIR_RANGES: Record<keyof HairParams, [number, number, number]> = {
  width: [0.7, 1.5, 0.01], height: [0.6, 2, 0.01], depth: [0.7, 1.5, 0.01], length: [0.4, 2.5, 0.01], weight: [0, 5, 0.1],
  hairLen: [0, 25, 0.1], density: [0, 1, 0.01], curl: [0, 1, 0.01],
};
const KEYS: (keyof HairParams)[] = ['width', 'height', 'depth', 'length', 'weight', 'hairLen', 'density', 'curl'];

/** the four hair colours (the simulation's choice: black, a softer black, brown, grey), sRGB hex */
export const COLOUR_NAMES = ['Black', 'Soft black', 'Brown', 'Grey'];
export const COLOUR_DEFAULTS = ['#1c1a19', '#292320', '#3f2e22', '#959391'];

export const hairName = (slot: number): string => `${HAIR_NAMES[slot][0].toUpperCase()}${HAIR_NAMES[slot].slice(1)} (${slot < 8 ? 'men' : 'women'})`;
export const hairKey = (slot: number): string => `s${slot}`;
export const colourKey = (k: number): string => `c${k}`;

export function toArray(p: HairParams): number[] { return KEYS.map((k) => p[k]); }
export function fromArray(a: readonly number[] | undefined, slot: number): HairParams {
  const out = { ...HAIR_DEFAULTS[slot] };
  if (Array.isArray(a)) KEYS.forEach((k, i) => { const v = Number(a[i]); if (Number.isFinite(v)) out[k] = v; });
  return out;
}

/** the shader's: per style (width, height, depth, length) */
export const hairUniform = { value: new Float32Array(HAIR_SLOTS * 4) };
/** the four colours, linear */
export const hairColourUniform = { value: new Float32Array(4 * 3) };
/** the shader's: per style its hairs (length m, density, curl, fade 1) */
export const hairShellUniform = { value: new Float32Array(HAIR_SLOTS * 4) };

const now: HairParams[] = HAIR_DEFAULTS.map((d) => ({ ...d }));
const colours: string[] = [...COLOUR_DEFAULTS];
/** where the weights go (street life's simulation worker; set when it starts) */
let sink: ((w: Float32Array) => void) | null = null;

export function hair(slot: number): HairParams { return now[slot]; }
export function hairColour(k: number): string { return colours[k]; }

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** an sRGB hex colour, linear */
export function linear(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
}

export function weights(): Float32Array { return new Float32Array(now.map((p) => p.weight)); }

export function setHair(slot: number, p: HairParams): void {
  const weightChanged = now[slot].weight !== p.weight;
  now[slot] = { ...p };
  hairUniform.value.set([p.width, p.height, p.depth, p.length], slot * 4);
  hairShellUniform.value.set([p.hairLen / 1000, p.density, p.curl, FADES.has(slot) ? 1 : 0], slot * 4);
  if (weightChanged) sink?.(weights());
}

export function setHairColour(k: number, hex: string): void {
  colours[k] = /^#[0-9a-f]{6}$/i.test(hex) ? hex : COLOUR_DEFAULTS[k];
  hairColourUniform.value.set(linear(colours[k]), k * 3);
}

/** street life's simulation takes the weights from now on (and has them at once) */
export function hairWeightsTo(fn: ((w: Float32Array) => void) | null): void {
  sink = fn;
  fn?.(weights());
}

/** the saved hair (world edits' settings.hair: a style's numbers by hairKey, a colour by colourKey), the rest as built */
export function loadHair(saved: Record<string, SettingValue> | undefined): void {
  for (let s = 0; s < HAIR_SLOTS; s++) setHair(s, fromArray(saved?.[hairKey(s)] as number[] | undefined, s));
  for (let k = 0; k < 4; k++) setHairColour(k, String(saved?.[colourKey(k)] ?? COLOUR_DEFAULTS[k]));
}
loadHair(undefined);

/** a hairstyle's vertex moved by the style's shape (as the shader does it: materials.ts): `a` its place from the
 *  head's centre, `ramp` how much of it moves, `hangs` whether it is part of what hangs */
export function shapeHair(p: readonly number[], a: readonly number[], ramp: number, hangs: boolean, q: HairParams, out: number[]): void {
  const sy = a[1] >= 0 ? q.height : hangs ? q.length : 1;
  out[0] = p[0] + ramp * a[0] * (q.width - 1);
  out[1] = p[1] + ramp * a[1] * (sy - 1);
  out[2] = p[2] + ramp * a[2] * (q.depth - 1);
}
