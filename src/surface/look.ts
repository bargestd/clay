// The look of a surface as it ages: the one description every editor sets and every shader reads (Kobina, 10 Dec 2026:
// "a way to set different kinds of concrete textures and weathering amount and base or body algae/moss ... growing
// upward or downward", in one texture tab "universally capable of all texture settings ... ensuring code reuse so that
// we can keep building on it and not have isolated versions of the same thing"). Plain data, no three.js: the workers
// read it too (a bridge's concrete is built with its look in its vertices, src/bridges/build.ts).
//
// Three parts, each optional on a record (what is not set comes from the object's default, so a record holds only what
// was changed):
//   concrete: which of the library's concretes (pipeline concrete.py, public/textures/conc.json), how old it is, and what
//     the years have done to it: grime, rain runs from its top edges, white leaching, rust bled from its steel, algae and
//     moss from its foot or its top, the ground's splash at its foot, cracks, spalls with their rebar, its joints;
//   paint: a painted line or kerb's wear (the road markings' and kerbs' own settings say the same in their own panes:
//     paintOfWear and wearOfPaint translate);
//   metal: steel's rust, chipped paint and galvanising gone dull.
// The age is the master: `aged(age)` is what a surface that old looks like with nothing else set, and the editor's Age
// slider moves every amount not set by hand with it.
//
// Each object without a look of its own gets one from its id (`defaultConcrete`), so no two bridges age alike: a few new,
// most ten to thirty years old, some neglected (Kobina, 10 Dec 2026: "you've made all the bridges look like they've
// aged and all ages the same, which is not true").

/** the library's base concretes, in its layer order (public/textures/conc.json: layers 0..4) */
export const CONC_KINDS = ['fence', 'barrier', 'formwork', 'precast', 'panel'] as const;
export type ConcKind = typeof CONC_KINDS[number];
export const CONC_LABEL: Record<ConcKind, string> = {
  fence: 'Cast in place', barrier: 'Smooth precast', formwork: 'Formwork', precast: 'Precast panel', panel: 'Weathered wall',
};
/** the library's other layers (conc.json order): growths, rust, the masks and stamps */
export const CONC_LAYER = { algae: 5, moss: 6, rust: 7, leaks: 8, cracks: 9, spalls: 10 } as const;

export const GROW_FROM = ['base', 'top', 'both'] as const;
export type GrowFrom = typeof GROW_FROM[number];
export const GROWTHS = ['algae', 'moss', 'mixed'] as const;
export type Growth = typeof GROWTHS[number];

export interface ConcreteLook {
  kind: ConcKind;
  /** lighter or darker than the kind's own, -1 .. 1 */
  tone: number;
  /** 0 new (cast this year) .. 1 forty years and more, never cleaned */
  age: number;
  /** dirt in its pores and hollows, the face darkened, 0 .. 1 */
  grime: number;
  /** dark rain runs down its upright faces from their top edges, 0 .. 1 */
  runs: number;
  /** white leaching (efflorescence) down from joints and cracks, 0 .. 1 */
  leach: number;
  /** rust bled from the steel in it and on it, 0 .. 1 */
  rust: number;
  /** algae and moss, 0 .. 1, which, from where and how far up or down they reach (m) */
  growth: number;
  growthKind: Growth;
  growFrom: GrowFrom;
  reach: number;
  /** the red earth thrown up its foot by the rain, 0 .. 1 */
  splash: number;
  /** cracks and spalls (broken off to the rebar), how many, 0 .. 1 */
  cracks: number;
  spalls: number;
  /** a joint every so many metres along its upright faces (0: none) */
  joints: number;
}

export interface PaintLook {
  /** worn through to what is under it, 0 .. 1 */
  wear: number;
  /** dirt over it, 0 .. 1 */
  dirt: number;
  /** its colour gone pale in the sun, 0 .. 1 */
  fade: number;
}

export interface MetalLook {
  /** rust, 0 .. 1 (0: none; 0.5: ISO 4628-3 Ri 3, a few per cent of the face; 1: Ri 5, half of it) */
  rust: number;
  /** its paint chipped off to the metal, 0 .. 1 */
  chips: number;
  /** a galvanised or bright finish gone dull and grey, 0 .. 1 */
  dull: number;
}

/** what a record holds: only what was set */
export interface SurfaceLook {
  concrete?: Partial<ConcreteLook>;
  paint?: Partial<PaintLook>;
  metal?: Partial<MetalLook>;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** what years do to concrete with nothing set by hand (Kobina's Accra: a tropical rain season each year, red dust in
 *  the dry one, little frost or salt): grime and runs from the first rains, algae on the damp feet in a few years,
 *  leaching and the first cracks later, spalls and rust only on old, neglected concrete */
export function aged(age: number): Omit<ConcreteLook, 'kind' | 'tone' | 'growthKind' | 'growFrom' | 'joints'> {
  const a = clamp01(age);
  return {
    age: a,
    grime: clamp01(0.1 + a * 0.75),
    runs: clamp01(a * 1.3 - 0.05),
    leach: clamp01(a * 0.9 - 0.25),
    rust: clamp01(a * 1.1 - 0.55),
    growth: clamp01(a * 1.1 - 0.2),
    reach: 0.4 + a * 1.6,
    splash: clamp01(0.25 + a * 0.6),
    cracks: clamp01(a * 1.2 - 0.3),
    spalls: clamp01(a * 1.4 - 0.8),
  };
}

export const CONCRETE_NEW: ConcreteLook = { kind: 'fence', tone: 0, growthKind: 'algae', growFrom: 'base', joints: 0, ...aged(0) };

/** a small hash of an id, 0 .. 1 for each salt (the same in every worker and on the page) */
export function idHash(id: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** the look of an object that was given none: its age drawn so that a few are new, most ten to thirty years old and
 *  some neglected; its kind, growth and the rest from the same draw */
export function defaultConcrete(id: string, kinds: readonly ConcKind[] = ['fence', 'formwork', 'formwork', 'precast', 'fence']): ConcreteLook {
  const r = idHash(id, 1);
  const age = r < 0.12 ? 0.05 + r * 1.2 : r < 0.82 ? 0.25 + (r - 0.12) * 0.6 : 0.68 + (r - 0.82) * 1.7;
  const k = kinds[Math.floor(idHash(id, 2) * kinds.length) % kinds.length];
  const base = aged(age);
  const g = idHash(id, 3), f = idHash(id, 4);
  return {
    kind: k, tone: (idHash(id, 5) - 0.5) * 0.5, ...base,
    growth: clamp01(base.growth * (0.5 + g)),
    growthKind: g < 0.55 ? 'algae' : g < 0.85 ? 'mixed' : 'moss',
    growFrom: f < 0.7 ? 'base' : f < 0.85 ? 'both' : 'top',
    joints: 0,
  };
}

/** a record's concrete over its object's default: an age of its own brings every amount it does not set with it */
export function concreteOf(look: SurfaceLook | null | undefined, fallback: ConcreteLook): ConcreteLook {
  return resolveConcrete(look?.concrete ?? {}, fallback);
}

/** the record with the amounts taken back to what its age gives (the editor's "As its age" button): only the choices
 *  (kind, tone, growth's kind and direction, joints) and the age are kept */
export function resetToAge(set: Partial<ConcreteLook>): Partial<ConcreteLook> {
  const out: Partial<ConcreteLook> = {};
  for (const k of ['kind', 'tone', 'age', 'growthKind', 'growFrom', 'joints'] as const) if (set[k] !== undefined) (out as Record<string, unknown>)[k] = set[k];
  return out;
}

/** the amounts a record's age implies wherever the record does not set them (used when the age moves: an amount set by
 *  hand stays, the rest follow the age) */
export function resolveConcrete(set: Partial<ConcreteLook>, fallback: ConcreteLook): ConcreteLook {
  const base = set.age !== undefined && set.age !== fallback.age ? { ...fallback, ...aged(set.age) } : fallback;
  return { ...base, ...set };
}

// ------------------------------------------------------------------ the bytes a vertex carries (12: three u8 x 4)
/** bytes per vertex of a look (the shader's aSurfA, aSurfB, aSurfC) */
export const LOOK_BYTES = 12;

/** a concrete look as the shader reads it:
 *  A: kind | growth's kind << 4 | where it grows from << 6, age, grime, tone (128 its own)
 *  B: runs, leaching, rust, growth
 *  C: reach (5 cm steps), splash, cracks | spalls << 4 (0..15 each), joints (10 cm steps) */
export function packConcrete(c: ConcreteLook, out: Uint8Array = new Uint8Array(LOOK_BYTES), at = 0): Uint8Array {
  const b = (x: number) => Math.round(clamp01(x) * 255);
  const n16 = (x: number) => Math.round(clamp01(x) * 15);
  out[at] = Math.max(0, CONC_KINDS.indexOf(c.kind)) | (Math.max(0, GROWTHS.indexOf(c.growthKind)) << 4) | (Math.max(0, GROW_FROM.indexOf(c.growFrom)) << 6);
  out[at + 1] = b(c.age); out[at + 2] = b(c.grime); out[at + 3] = Math.round(128 + Math.max(-1, Math.min(1, c.tone)) * 127);
  out[at + 4] = b(c.runs); out[at + 5] = b(c.leach); out[at + 6] = b(c.rust); out[at + 7] = b(c.growth);
  out[at + 8] = Math.min(255, Math.round(c.reach * 20)); out[at + 9] = b(c.splash);
  out[at + 10] = n16(c.cracks) | (n16(c.spalls) << 4); out[at + 11] = Math.min(255, Math.round(c.joints * 10));
  return out;
}

// ------------------------------------------------------------------ paint: the markings' and kerbs' own wear numbers
/** a painted line's wear as its own pane sets it (the markings' and kerbs' `wear`, 0 fresh .. 1 gone) in this umbrella's
 *  terms, and back: the panes keep their places, the numbers mean the same thing everywhere */
export const paintOfWear = (wear: number, dirt = wear * 0.6): PaintLook => ({ wear: clamp01(wear), dirt: clamp01(dirt), fade: clamp01(wear * 0.8) });
export const wearOfPaint = (p: Partial<PaintLook>): number => clamp01(p.wear ?? 0);

// ------------------------------------------------------------------ the fields, as every editor shows them
/** one amount of a look as an editor shows it: its label, what it does, its range and step, and how it is shown (a
 *  percentage, metres, years). The one list: the Age tab (src/editor/ui/look/AgeTab.tsx) draws its rows from these, and
 *  a pane of its own (the markings' Wear) takes its words and range from the same entry */
export interface LookField<K extends string> { key: K; label: string; hint: string; min: number; max: number; step: number; unit?: '%' | 'm' }

/** concrete's amounts, in the Age tab's order and groups */
export const CONC_FIELDS: Record<'weather' | 'growth' | 'damage', LookField<keyof ConcreteLook>[]> = {
  weather: [
    { key: 'grime', label: 'Grime', hint: 'Dirt in its pores and hollows: the face darkened', min: 0, max: 1, step: 0.01, unit: '%' },
    { key: 'runs', label: 'Rain runs', hint: 'Dark streaks down its upright faces from their top edges; older concrete\'s run further down', min: 0, max: 1, step: 0.01, unit: '%' },
    { key: 'leach', label: 'Leaching', hint: 'White lime washed out of it (efflorescence), down from its edges, joints and cracks', min: 0, max: 1, step: 0.01, unit: '%' },
    { key: 'rust', label: 'Rust bleed', hint: 'Rust run out of the steel in it and on it', min: 0, max: 1, step: 0.01, unit: '%' },
    { key: 'splash', label: 'Splash', hint: 'The red earth thrown up its foot by the rain', min: 0, max: 1, step: 0.01, unit: '%' },
  ],
  growth: [
    { key: 'growth', label: 'Algae and moss', hint: 'How much has grown on it: the damp hollows first, then in patches', min: 0, max: 1, step: 0.01, unit: '%' },
    { key: 'reach', label: 'Reach', hint: 'How far it climbs up from the foot or hangs down from the top', min: 0.1, max: 4, step: 0.05, unit: 'm' },
  ],
  damage: [
    { key: 'cracks', label: 'Cracks', hint: 'How many cracks', min: 0, max: 1, step: 0.01, unit: '%' },
    { key: 'spalls', label: 'Spalls', hint: 'Pieces broken off to the rebar', min: 0, max: 1, step: 0.01, unit: '%' },
    { key: 'joints', label: 'Joints every', hint: 'A joint along its upright faces every so many metres (0: none)', min: 0, max: 12, step: 0.25, unit: 'm' },
  ],
};

/** paint's amounts (a marking's or a kerb's, in its own pane: their Wear is `wear`) */
export const PAINT_FIELDS: LookField<keyof PaintLook>[] = [
  { key: 'wear', label: 'Wear', hint: 'How worn the paint is: 0 freshly painted, 1 almost worn away', min: 0, max: 1, step: 0.05 },
  { key: 'dirt', label: 'Dirt', hint: 'Dirt and tyre rubber over it', min: 0, max: 1, step: 0.05 },
  { key: 'fade', label: 'Faded', hint: 'Its colour gone pale in the sun', min: 0, max: 1, step: 0.05 },
];

/** metal's amounts */
export const METAL_FIELDS: LookField<keyof MetalLook>[] = [
  { key: 'rust', label: 'Rust', hint: 'From a few spots (ISO 4628-3 Ri 1) to half of it (Ri 5)', min: 0, max: 1, step: 0.01, unit: '%' },
  { key: 'chips', label: 'Chipped paint', hint: 'Its paint chipped off to the metal', min: 0, max: 1, step: 0.01, unit: '%' },
  { key: 'dull', label: 'Dull', hint: 'A galvanised or bright finish gone grey', min: 0, max: 1, step: 0.01, unit: '%' },
];

/** an age as years (the Age slider: 0 cast this year .. 1 forty years and more) */
export const YEARS = 40;

/** a SurfaceLook off an entity for its record: undefined where nothing is set */
export const surfaceLookOf = (d: Record<string, unknown>): SurfaceLook | undefined => {
  const l = d.surfaceLook as SurfaceLook | null | undefined;
  return l && typeof l === 'object' && Object.values(l).some((p) => p && Object.keys(p).length > 0) ? l : undefined;
};
