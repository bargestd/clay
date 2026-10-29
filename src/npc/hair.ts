// Hair (the editor's hair library, src/editor/ui/PeopleLibrary.tsx's Hair tab; Kobina, 18 Oct 2026: "hair next"): the
// simulation's sixteen hairstyles (a man's eight, then a woman's: tools/npc/people/build.py STYLES_M, STYLES_F), each
// with a shape the people's vertex shader gives the Sketchfab people's version of it (src/npc/materials.ts: its width,
// height and depth from the head's centre, and how long what hangs is) and how common it is (the simulation's weights,
// wasm/accra-sim set_hair_weights: for everyone, as the style is everyone's); and the four hair colours everyone's hair
// is drawn in. Saved in the world edits (settings.hair), read when street life starts.
// The hair itself (Kobina, 18 Oct 2026: "make hair that looks like hair up close and degrades the farther the camera
// is"): each style's hair length, density and curl, which the hair's layers draw (src/npc/hairShell.ts). Kobina, 19 Oct
// 2026: the men's hairline lined up as a barber does it, with faded sides; laid hair in place of the bob; cornrows,
// box braids and locs redone (tools/npc/people/lowhair.py): each style's look, which src/npc/hairLook.ts draws.
// Kobina, the same day: "add hair control tools so I can hand edit the hair": the men's hairline as a path he moves on
// the head (twelve knots: an angle round the head and a height), and each style's pieces (a bun, a puff, a ponytail and
// its band, each loc, the braids) moved and sized, kept here and in the world edits with the rest.
// Cost: 16 x 3 + 4 + 12 uniforms and a 64 x 16 float texture (16 kB) of the pieces; the shaping is the hairstyles'
// vertices' only (a few hundred a person, a multiply-add), a piece's one texture fetch more.
import * as THREE from 'three';
import type { SettingValue } from '../data/worldEdits';
import { memory } from '../stream/memory';
import type { HairMeta } from './hairLook';

export const HAIR_SLOTS = 16;
export const HAIR_NAMES = ['shaved', 'low', 'fade', 'waves', 'short', 'high top', 'locs', 'afro', 'puff', 'bun', 'short', 'braids', 'cornrows', 'head tie', 'afro', 'laid'];
/** what hangs (box braids, a ponytail): the styles whose length is theirs to change */
export const HANGS = new Set([11, 15]);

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
/** each style's hairs as they come: length (mm), density, curl (a head tie, 13, has none: it is cloth; braids, cornrows
 *  and laid hair are drawn on their surface: their hairs are those of what stands off it, the locs, the ponytail) */
const HAIRS: [number, number, number][] = [
  [1.2, 0.9, 1], [3, 0.95, 1], [6, 0.95, 1], [3.5, 0.95, 0.55], [6, 0.95, 1], [8, 0.95, 1], [3, 0.9, 1], [9, 0.95, 1],
  [5, 0.95, 1], [3, 0.95, 0.8], [5, 0.95, 1], [2, 0.7, 0.4], [2, 0.8, 0.4], [0, 0, 0], [9, 0.95, 1], [7, 0.95, 1],
];
/** each style's look (hairLook.ts uHairLook): lined up as a barber does it (the men's: Kobina's references), the fade's
 *  start above the line and its height (m; 0 none: a fade from bare skin to the full top, a taper under locs, a high
 *  top's sides), the grain of what is not patterned (0 curls, 1 waves) */
const LOOKS: [number, number, number, number][] = [
  [1, 0, 0, 0], [1, 0, 0, 0], [1, 0.006, 0.06, 0], [1, 0, 0, 1], [1, 0, 0, 0], [1, 0.002, 0.03, 0], [1, -0.002, 0.016, 0], [1, 0, 0, 0],
  [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
];
/** a style's look (hairLook.ts) */
export const hairLookUniform = { value: new Float32Array(LOOKS.flat()) };

// ---- the men's hairline: a path round the head, the same both sides (tools/npc/people/lowhair.py LINEUP is the line
// as it comes; LINE_MIN the lowest the surface under it reaches)
/** its knots: (degrees round the head from the front, about the head's centre; height m) */
export const LINE_KNOTS = 12;
export const LINE_DEFAULT: readonly number[] = [0, 1.716, 20, 1.716, 36, 1.716, 50, 1.69, 62, 1.662, 64.5, 1.613, 80, 1.613, 84, 1.652,
  100, 1.652, 122, 1.58, 150, 1.578, 180, 1.576];
export const LINE_KEY = 'line';
/** the shader's (hairLook.ts uHairLine) */
export const hairLineUniform = { value: new Float32Array(LINE_DEFAULT) };
export function hairLine(): number[] { return Array.from(hairLineUniform.value, (x) => +x.toFixed(4)); }
/** a line from the saved settings (its knots kept in order round the head), or the line as it comes */
export function lineFrom(a: readonly number[] | undefined): number[] {
  if (!Array.isArray(a) || a.length !== LINE_KNOTS * 2 || !a.every((x) => Number.isFinite(Number(x)))) return [...LINE_DEFAULT];
  const out = a.map(Number);
  for (let k = 1; k < LINE_KNOTS; k++) out[k * 2] = Math.max(out[k * 2], out[(k - 1) * 2] + 0.5);
  return out;
}
export function setHairLine(a: readonly number[]): void { hairLineUniform.value.set(lineFrom(a)); }

// ---- a style's pieces: each moved (m) and sized about its middle (lowhair.py piece_centres)
export const PIECES = 32;
/** a piece's change: moved (dx, dy, dz m), sized (1 as it comes) */
export type PieceEdit = [number, number, number, number];
export const pieceKey = (slot: number): string => `k${slot}`;
const pieceData = new Float32Array(PIECES * 2 * HAIR_SLOTS * 4);
for (let s = 0; s < HAIR_SLOTS; s++) for (let k = 0; k < PIECES; k++) pieceData[(s * PIECES * 2 + k) * 4 + 3] = 1;
let pieceTex: THREE.DataTexture | null = null;
/** the pieces' texture (hairLook.ts uHairPieces): a row a style, a piece's change in its first 32 texels and its
 *  middle in the next 32 */
export function pieceTexture(): THREE.DataTexture {
  if (!pieceTex) {
    pieceTex = new THREE.DataTexture(pieceData, PIECES * 2, HAIR_SLOTS, THREE.RGBAFormat, THREE.FloatType);
    pieceTex.minFilter = pieceTex.magFilter = THREE.NearestFilter;
    pieceTex.generateMipmaps = false;
    pieceTex.needsUpdate = true;
    memory.add('life', pieceData.byteLength);
  }
  return pieceTex;
}
/** each style's pieces' middles, as the pack has them: the men's eight, then the women's */
let centres: number[][][] = [];
export function setPieceCentres(meta: HairMeta | null | undefined): void {
  centres = [...(meta?.m?.pieces ?? []).slice(0, 8), ...Array(8).fill([])].slice(0, 8).concat([...(meta?.f?.pieces ?? []).slice(0, 8), ...Array(8).fill([])].slice(0, 8));
  centres.forEach((list, s) => list.slice(0, PIECES).forEach((c, k) => pieceData.set([c[0], c[1], c[2], 0], (s * PIECES * 2 + PIECES + k) * 4)));
  if (pieceTex) pieceTex.needsUpdate = true;
}
/** how many pieces a style has (0: none but its surface), and where each is */
export function pieceCentres(slot: number): number[][] { return centres[slot] ?? []; }
const pieceNow: Record<number, PieceEdit>[] = Array.from({ length: HAIR_SLOTS }, () => ({}));
export function pieces(slot: number): Record<number, PieceEdit> { return pieceNow[slot]; }
/** a style's pieces' changes from the saved settings (id, dx, dy, dz, size, ...) */
export function piecesFrom(a: readonly number[] | undefined): Record<number, PieceEdit> {
  const out: Record<number, PieceEdit> = {};
  if (Array.isArray(a)) for (let i = 0; i + 4 < a.length; i += 5) {
    const id = Math.round(Number(a[i])), e = a.slice(i + 1, i + 5).map(Number) as PieceEdit;
    if (id >= 1 && id <= PIECES && e.every(Number.isFinite)) out[id] = e;
  }
  return out;
}
export function piecesArray(p: Record<number, PieceEdit>): number[] {
  return Object.entries(p).flatMap(([id, e]) => [Number(id), ...e.map((x) => +x.toFixed(4))]);
}
export function setPieces(slot: number, p: Record<number, PieceEdit>): void {
  pieceNow[slot] = { ...p };
  for (let k = 0; k < PIECES; k++) pieceData.set(p[k + 1] ?? [0, 0, 0, 1], (slot * PIECES * 2 + k) * 4);
  if (pieceTex) pieceTex.needsUpdate = true;
}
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
/** the shader's: per style its hairs (length m, density, curl, 0) */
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
  hairShellUniform.value.set([p.hairLen / 1000, p.density, p.curl, 0], slot * 4);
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

/** the saved hair (world edits' settings.hair: a style's numbers by hairKey, a colour by colourKey, the men's hairline
 *  by LINE_KEY, a style's pieces by pieceKey), the rest as built */
export function loadHair(saved: Record<string, SettingValue> | undefined): void {
  for (let s = 0; s < HAIR_SLOTS; s++) {
    setHair(s, fromArray(saved?.[hairKey(s)] as number[] | undefined, s));
    setPieces(s, piecesFrom(saved?.[pieceKey(s)] as number[] | undefined));
  }
  for (let k = 0; k < 4; k++) setHairColour(k, String(saved?.[colourKey(k)] ?? COLOUR_DEFAULTS[k]));
  setHairLine(saved?.[LINE_KEY] as number[] | undefined ?? LINE_DEFAULT);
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
