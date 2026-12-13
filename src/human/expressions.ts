// Expressions (ADR-0010): what the shapes' weights are, from what a person asks of the face. Plain functions, the
// editor's and (from Phase 10) the street's:
// - an expression is ARKit weights (by name), from a preset at an intensity, a viseme, or the 52 set one by one;
// - capped for the age (PROMPT §6: a child's face the same rig, its intensity limited), the blink and the looks free;
// - the correctives for common pairs fire at the product of their pair's weights;
// - idle life (blinks, micro-saccades, breathing) is a function of time and a seed: the same person blinks the same
//   way every run, and a street person needs nothing but its seed.
import type { Topology } from './protocol';

export type ExprInfo = Topology['expressions'];
export type Weights = Record<string, number>;

/** ARKit weights by name for a preset at an intensity (0..1) */
export function presetWeights(info: ExprInfo, preset: string, intensity = 1): Weights {
  const p = info.presets[preset];
  if (!p) return {};
  return Object.fromEntries(Object.entries(p.arkit).map(([k, v]) => [k, v * intensity]));
}

/** a viseme's ARKit weights at a strength (0..1) */
export function visemeWeights(info: ExprInfo, viseme: string, strength = 1): Weights {
  return Object.fromEntries(Object.entries(info.visemes[viseme] ?? {}).map(([k, v]) => [k, v * strength]));
}

/** the cap on an expressive weight at an age (years): the manifest's byAge table, linear between its rows */
export function ageCap(info: ExprInfo, age: number): number {
  const t = info.limits.byAge;
  if (!t.length) return 1;
  if (age <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (age <= t[i][0]) {
      const [a0, c0] = t[i - 1], [a1, c1] = t[i];
      return c0 + ((c1 - c0) * (age - a0)) / (a1 - a0);
    }
  }
  return t[t.length - 1][1];
}

/** add `b` into `a` (several sources at once: a preset, a viseme, idle life), each shape clamped to 0..1 */
export function mix(a: Weights, b: Weights, k = 1): Weights {
  const out = { ...a };
  for (const [n, v] of Object.entries(b)) out[n] = Math.max(0, Math.min(1, (out[n] ?? 0) + k * v));
  return out;
}

/** an expression set's lookups for shapeWeights, made once a set (Adam at scale, 13 Dec 2026: a face's tick made them
 *  again each time, 0.2 ms a frame at 19 people); the same tables, so the same weights */
const LOOKUPS = new WeakMap<ExprInfo, { exempt: Set<string>; at: Map<string, number> }>();
function lookups(info: ExprInfo): { exempt: Set<string>; at: Map<string, number> } {
  let l = LOOKUPS.get(info);
  if (!l) LOOKUPS.set(info, (l = { exempt: new Set(info.limits.exempt), at: new Map(info.shapes.map((s, i) => [s.name, i])) }));
  return l;
}

/**
 * the shader's weights, one per shape in the manifest's order: the asked ones (capped for the age but the exempt),
 * then each corrective at its pair's product; an `always` shape (the lips' seal) at 1, whatever is asked. Unknown
 * names are ignored.
 */
export function shapeWeights(info: ExprInfo, asked: Weights, age: number, out = new Float32Array(info.shapes.length)): Float32Array {
  const cap = ageCap(info, age), { exempt, at } = lookups(info);
  out.fill(0);
  for (const [n, v] of Object.entries(asked)) {
    const i = at.get(n);
    if (i === undefined || info.shapes[i].kind === 'corrective') continue;
    out[i] = Math.max(0, Math.min(exempt.has(n) ? 1 : cap, v));
  }
  info.shapes.forEach((s, i) => {
    if (s.kind === 'corrective' && s.of) out[i] = out[at.get(s.of[0]) ?? -1] * out[at.get(s.of[1]) ?? -1] || 0;
    if (s.always) out[i] = 1;
  });
  return out;
}

// ---- idle life
/** lowbias32 (the crate's hash32, Clay's src/core/hash.ts): the same numbers here, in GLSL and in Rust */
export function hash32(x: number): number {
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}
const unit = (x: number) => hash32(x) / 4294967296;

/** a blink's lid weight at `u` seconds into it: down in 0.08 s, held 0.04 s, up in 0.14 s */
export function blinkProfile(u: number): number {
  if (u < 0 || u > 0.26) return 0;
  if (u < 0.08) { const x = u / 0.08; return x * x * (3 - 2 * x); }
  if (u < 0.12) return 1;
  const x = 1 - (u - 0.12) / 0.14;
  return x * x * (3 - 2 * x);
}
/** blinks: one in each 5 s slot, at a seeded time in its first 4.5 s (so 0.5 to 9.5 s apart, 12 a minute) */
export const BLINK_SLOT = 5;
export function blinkAt(t: number, seed: number): number {
  const k = Math.floor(t / BLINK_SLOT);
  let w = 0;
  for (const j of [k - 1, k]) {
    const at = j * BLINK_SLOT + unit(seed ^ Math.imul(j, 0x9e3779b9)) * (BLINK_SLOT - 0.5);
    w = Math.max(w, blinkProfile(t - at));
  }
  return w;
}

/** breaths a minute by age: a baby's 35, a child's 22 at 6, an adult's 14 */
export function breathRate(age: number): number {
  if (age <= 1) return 35;
  if (age <= 6) return 35 - ((35 - 22) * (age - 1)) / 5;
  if (age <= 16) return 22 - ((22 - 14) * (age - 6)) / 10;
  return 14;
}

/**
 * idle face life at time `t` (s) for a seed and an age: the blink (both lids), a micro-saccade (a small look held for
 * 0.4 to 1.6 s, up to 1.5°, as ARKit look weights) and the breath (the internal "breathe" shape, the nostrils a
 * little with it). `looks` gives the degrees a look shape turns at 1 (the manifest's), to aim the saccades in degrees
 */
export function idleWeights(info: ExprInfo, t: number, seed: number, age: number): Weights {
  const w: Weights = {};
  const b = blinkAt(t, seed);
  w.eyeBlinkLeft = b;
  w.eyeBlinkRight = b;
  // a saccade: slots of 1 s, each held from a seeded start, aimed at a seeded small offset
  const k = Math.floor(t);
  const h = hash32(seed ^ Math.imul(k + 7919, 0x85ebca6b));
  const yaw = ((h & 0xffff) / 65535 - 0.5) * 3, pitch = (((h >>> 16) & 0xffff) / 65535 - 0.5) * 2;
  const deg = (shape: string) => { const l = info.looks.find((x) => info.shapes[x.shape].name === shape); return l ? Math.abs(l.yawDeg || l.pitchDeg) : 30; };
  for (const side of ['Left', 'Right'] as const) {
    // yaw > 0 is toward the person's left: the left eye looks out, the right eye in
    const toward = yaw > 0 ? (side === 'Left' ? 'Out' : 'In') : side === 'Left' ? 'In' : 'Out';
    w[`eyeLook${toward}${side}`] = Math.abs(yaw) / deg(`eyeLook${toward}${side}`);
    const vert = pitch > 0 ? 'Up' : 'Down';
    w[`eyeLook${vert}${side}`] = Math.abs(pitch) / deg(`eyeLook${vert}${side}`);
  }
  const phase = (t * breathRate(age)) / 60;
  const br = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
  w.breathe = br;
  w.nostrilFlare = 0.3 * br;
  return w;
}

// ---- what is asked of a face (the Adam window's Expression mode, src/editor/human/expr.ts; a spawned person's,
//      spawn.ts): a preset at an intensity, a viseme at a strength, the ARKit layer, a clip having the mouth
/** what is asked of a face */
export interface FaceAsk {
  /** the preset asked (null: none, the face at rest: Neutral) and its intensity */
  preset: string | null;
  intensity: number;
  /** the viseme asked and its strength */
  viseme: string | null;
  strength: number;
  /** the ARKit layer: added over the preset and viseme */
  arkit: Weights;
  /** a clip having the mouth ('none': none) */
  clip: string;
}

/**
 * what the panel asks for, as ARKit weights (before the age's cap). No preset is Neutral, a resting tone (the lips
 * closed, the corners level: expressions.py's PRESETS), unless a viseme or a clip has the mouth (they are authored
 * over the face at rest, and the cycle brings its own Neutral)
 */
export function askedWeights(info: ExprInfo, u: FaceAsk): Weights {
  let w: Weights = {};
  const preset = u.preset ?? (u.viseme || u.clip !== 'none' ? null : 'neutral');
  if (preset) w = mix(w, presetWeights(info, preset, u.intensity));
  if (u.viseme) w = mix(w, visemeWeights(info, u.viseme, u.strength));
  return mix(w, u.arkit);
}

/** a character's seed for its idle life: its id, hashed */
export function seedOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return hash32(h >>> 0);
}

// ---- the face's clips (the window's Expr mode: the presets in turn, talk)
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const lerpW = (a: Weights, b: Weights, t: number): Weights => {
  const out: Weights = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = (a[k] ?? 0) * (1 - t) + (b[k] ?? 0) * t;
  return out;
};

/** the cycle: each preset held, then eased into the next (s) */
export const CYCLE_HOLD = 1.4, CYCLE_EASE = 0.5;
export function cycleWeights(info: ExprInfo, t: number, intensity: number): { w: Weights; name: string } {
  const names = Object.keys(info.presets);
  const step = CYCLE_HOLD + CYCLE_EASE, k = Math.floor(t / step), u = t - k * step;
  const a = names[k % names.length], b = names[(k + 1) % names.length];
  const x = smooth((u - CYCLE_HOLD) / CYCLE_EASE);
  return { w: lerpW(presetWeights(info, a, intensity), presetWeights(info, b, intensity), x), name: x < 0.5 ? a : b };
}

/** talk: a seeded run of visemes, one each 0.11 s, eased into the next; a pause (sil) after every few words */
export const TALK_STEP = 0.11;
const TALK_SOUNDS = ['PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'ih', 'oh', 'ou', 'aa', 'E', 'oh'];
function talkAt(k: number, seed: number): string {
  const h = hash32(seed ^ Math.imul(k + 1, 0x27d4eb2d));
  if (h % 23 === 0 || (k % 29) > 25) return 'sil';
  return TALK_SOUNDS[(h >>> 8) % TALK_SOUNDS.length];
}
export function talkWeights(info: ExprInfo, t: number, seed: number, strength: number): Weights {
  const k = Math.floor(t / TALK_STEP), u = (t - k * TALK_STEP) / TALK_STEP;
  const a = visemeWeights(info, talkAt(k, seed), strength), b = visemeWeights(info, talkAt(k + 1, seed), strength);
  return lerpW(a, b, smooth((u - 0.4) / 0.6));
}
