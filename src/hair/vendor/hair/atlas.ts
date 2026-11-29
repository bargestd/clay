/**
 * Layout of the strand texture atlas, shared by the offline baker
 * (scripts/bake-atlas.ts) and the card generator, which maps each card onto one
 * strip. A strip is a vertical lock of strands: roots at the top of its rectangle
 * (v0), tips at the bottom (v1).
 *
 * Two RGB textures are baked (RGB, not RGBA, so browsers never premultiply data):
 *   hair_mask.png  R = coverage (alpha)   G = root-to-tip of the front strand   B = strand ID
 *   hair_flow.png  RG = strand direction in the strip (0.5 = no deflection)    B = ambient occlusion
 */

export type StripTag =
  | 'base' // dense, covers the scalp and inner layers
  | 'mid' // general clumps
  | 'top' // thinner clumps for the outer layer
  | 'flyaway' // sparse strays for the silhouette
  | 'long'
  | 'short'
  | 'wavy'
  | 'curly'
  | 'spiky' // strands converge to sharp tips (textured crops, quiffs)
  | 'braid' // dense tight strands for braid ribbons
  | 'fuzz' // short scattered strands for hairline and fade edges
  | 'loc' // matted hair, wrapped round a loc (tiles along and around it)
  | 'halo' // loose hairs standing off a loc: a fin along it, its left edge in the loc's surface
  | 'twist' // a two-strand twist, wrapped once round a rope (tiles along it)
  | 'plait' // a three-strand braid, wrapped once round a rope (tiles along it)
  | 'tuft'; // a clump of tight coils lying every which way, for the surface of an afro

export interface StripSpec {
  name: string;
  /** Size in pixels at the reference atlas size (2048). */
  width: number;
  height: number;
  strands: number;
  /** Strand width at the root, px at 2048. */
  strandWidth: number;
  /** 0..1, how strongly strands converge towards the lock centre at the tip. */
  clump: number;
  /** Fraction of the strip width the roots spread over. */
  spread: number;
  /** Coherent wave across the whole lock: amplitude (fraction of width) and cycles along the length. */
  wave: number;
  waveFreq: number;
  /** Per-strand helix (curls/coils): radius as a fraction of width and turns along the length. */
  curl: number;
  curlFreq: number;
  /** High-frequency wobble, px. */
  frizz: number;
  /** Fraction of the length by which roots start late / tips end early. */
  rootJitter: number;
  tipJitter: number;
  /** Fraction of each strand's length that tapers to a point. */
  taper: number;
  flyaways: number;
  opacity: number;
  seed: number;
  tags: StripTag[];
}

export interface StripRect extends StripSpec {
  id: number;
  /** Normalized texture rectangle, v grows downwards (textures are uploaded with flipY = false). */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export const ATLAS_REFERENCE_SIZE = 2048;
const GUTTER = 12;

type Partial = Pick<StripSpec, 'name' | 'width' | 'height' | 'strands' | 'tags'> & Omit<globalThis.Partial<StripSpec>, 'name'> & {
  /** Cut the strip's rectangle into this many strips, one above the other (each baked on its own). */
  split?: number;
  /** A second, lower strip in the same column: this strip gives up that much of its height (the lower one needs its own seed). */
  under?: Pick<StripSpec, 'name' | 'height' | 'strands' | 'tags' | 'seed'> & Omit<globalThis.Partial<StripSpec>, 'name'>;
};

const DEFAULTS: Omit<StripSpec, 'name' | 'width' | 'height' | 'strands' | 'tags' | 'seed'> = {
  strandWidth: 1.6,
  clump: 0.35,
  spread: 0.9,
  wave: 0,
  waveFreq: 0,
  curl: 0,
  curlFreq: 0,
  frizz: 0.35,
  rootJitter: 0.22,
  tipJitter: 0.22,
  taper: 0.35,
  flyaways: 2,
  opacity: 0.9,
};

const L = 1000, S = 470, T = 470;

/** Rows of strips, packed left to right. Heights must match within a row. */
const ROWS: Partial[][] = [
  [
    { name: 'long-dense-a', width: 224, height: L, strands: 260, tags: ['base', 'long'], clump: 0.15, tipJitter: 0.3, flyaways: 1 },
    { name: 'long-clump-a', width: 160, height: L, strands: 120, tags: ['mid', 'long'], clump: 0.45 },
    { name: 'long-clump-b', width: 160, height: L, strands: 110, tags: ['mid', 'top', 'long'], clump: 0.55, frizz: 0.5 },
    { name: 'long-thin', width: 96, height: L, strands: 55, tags: ['top', 'long'], clump: 0.6 },
    { name: 'long-sparse', width: 96, height: L, strands: 26, tags: ['top', 'flyaway', 'long'], clump: 0.3, spread: 0.8, flyaways: 4 },
    { name: 'long-flyaway', width: 64, height: L, strands: 8, tags: ['flyaway', 'long'], clump: 0, frizz: 1.2, flyaways: 5, opacity: 0.8, strandWidth: 1.3 },
    { name: 'long-wavy-dense', width: 224, height: L, strands: 240, tags: ['base', 'long', 'wavy'], clump: 0.2, wave: 0.12, waveFreq: 1.6 },
    { name: 'long-wavy-clump', width: 160, height: L, strands: 110, tags: ['mid', 'top', 'long', 'wavy'], clump: 0.5, wave: 0.14, waveFreq: 1.8 },
    { name: 'long-wavy-thin', width: 96, height: L, strands: 50, tags: ['top', 'long', 'wavy'], clump: 0.6, wave: 0.16, waveFreq: 2.1 },
    { name: 'long-spiky', width: 128, height: L, strands: 90, tags: ['mid', 'top', 'long', 'spiky'], clump: 0.9, taper: 0.6, tipJitter: 0.12 },
    { name: 'long-spiky-thin', width: 96, height: L, strands: 50, tags: ['top', 'long', 'spiky'], clump: 0.95, taper: 0.7, tipJitter: 0.1 },
    { name: 'long-clump-c', width: 160, height: L, strands: 115, tags: ['mid', 'long'], clump: 0.4, frizz: 0.45 },
    // Clumps of coils (strands = springs in the clump): what the surface of coily hair is made of.
    { name: 'tuft-a', width: 224, height: L, split: 2, strands: 52, tags: ['tuft'], strandWidth: 2.3, opacity: 0.95, seed: 90001 },
  ],
  [
    { name: 'short-dense-a', width: 224, height: S, strands: 240, tags: ['base', 'short'], clump: 0.15, tipJitter: 0.3, strandWidth: 1.7 },
    { name: 'short-clump-a', width: 160, height: S, strands: 110, tags: ['mid', 'short'], clump: 0.5 },
    { name: 'short-clump-b', width: 160, height: S, strands: 100, tags: ['mid', 'top', 'short'], clump: 0.6, frizz: 0.5 },
    { name: 'short-thin', width: 96, height: S, strands: 48, tags: ['top', 'short'], clump: 0.65 },
    { name: 'short-spiky', width: 128, height: S, strands: 80, tags: ['mid', 'top', 'short', 'spiky'], clump: 0.92, taper: 0.65, tipJitter: 0.12 },
    { name: 'short-messy', width: 160, height: S, strands: 90, tags: ['mid', 'top', 'short'], clump: 0.35, frizz: 1.1, flyaways: 6 },
    { name: 'short-wavy', width: 160, height: S, strands: 100, tags: ['mid', 'top', 'short', 'wavy'], clump: 0.5, wave: 0.12, waveFreq: 1.3 },
    { name: 'short-flyaway', width: 64, height: S, strands: 8, tags: ['flyaway', 'short'], clump: 0, frizz: 1.2, flyaways: 5, opacity: 0.8, strandWidth: 1.3 },
    // Coils: each strand winds in loops around its ringlet's axis (curl = loop radius as a fraction
    // of the width, curlFreq = turns along the strip), and strands of one ringlet wind together.
    { name: 'coil-dense', width: 224, height: S, strands: 160, tags: ['base', 'short', 'curly'], clump: 0, curl: 0.05, curlFreq: 17, frizz: 0.5, taper: 0.3, strandWidth: 2.5, rootJitter: 0.18, tipJitter: 0.2, flyaways: 6, opacity: 0.95 },
    { name: 'coil-clump', width: 160, height: S, strands: 90, tags: ['mid', 'top', 'short', 'curly'], clump: 0, curl: 0.075, curlFreq: 14, frizz: 0.5, taper: 0.3, strandWidth: 2.5, rootJitter: 0.2, tipJitter: 0.22, flyaways: 5, opacity: 0.95 },
    { name: 'coil-small', width: 128, height: S, strands: 56, tags: ['top', 'short', 'curly'], clump: 0, curl: 0.09, curlFreq: 13, frizz: 0.6, taper: 0.35, strandWidth: 2.4, rootJitter: 0.22, tipJitter: 0.25, flyaways: 4, opacity: 0.95 },
    { name: 'tuft-b', width: 224, height: S, strands: 58, tags: ['tuft'], strandWidth: 2.3, opacity: 0.95, seed: 90011 },
  ],
  [
    { name: 'braid-strand', width: 128, height: T, strands: 150, tags: ['braid'], clump: 0.1, spread: 0.98, rootJitter: 0, tipJitter: 0.02, taper: 0.04, frizz: 0.25, flyaways: 1, opacity: 0.97, strandWidth: 1.8 },
    { name: 'braid-strand-b', width: 128, height: T, strands: 140, tags: ['braid'], clump: 0.1, spread: 0.98, rootJitter: 0, tipJitter: 0.02, taper: 0.04, frizz: 0.35, flyaways: 2, opacity: 0.97, strandWidth: 1.8 },
    { name: 'feed', width: 160, height: T, strands: 90, tags: ['mid', 'short'], clump: 0.85, spread: 1, rootJitter: 0.02, tipJitter: 0.05, taper: 0.15 },
    { name: 'fuzz', width: 256, height: T, strands: 360, tags: ['fuzz'], clump: 0, frizz: 0.8, flyaways: 0, opacity: 0.85, strandWidth: 1.3 },
    { name: 'short-dense-b', width: 224, height: T, strands: 230, tags: ['base', 'short'], clump: 0.2, tipJitter: 0.35, frizz: 0.5, strandWidth: 1.7 },
    { name: 'short-clump-c', width: 160, height: T, strands: 105, tags: ['mid', 'short'], clump: 0.45, frizz: 0.4 },
    { name: 'short-spiky-b', width: 128, height: T, strands: 75, tags: ['top', 'short', 'spiky'], clump: 0.95, taper: 0.7, tipJitter: 0.15, frizz: 0.6 },
    { name: 'coil-loose', width: 160, height: T, strands: 70, tags: ['mid', 'top', 'short', 'curly'], clump: 0, curl: 0.11, curlFreq: 9, frizz: 0.45, taper: 0.3, strandWidth: 2.5, rootJitter: 0.2, tipJitter: 0.22, flyaways: 4, opacity: 0.95 },
    { name: 'short-thin-b', width: 96, height: T, strands: 45, tags: ['top', 'flyaway', 'short'], clump: 0.55, frizz: 0.6, flyaways: 3 },
    { name: 'twist', width: 128, height: T, strands: 0, tags: ['twist'], opacity: 0.98, strandWidth: 2.2 },
    { name: 'plait', width: 128, height: T, strands: 0, tags: ['plait'], opacity: 0.98, strandWidth: 2.2 },
    {
      name: 'loc', width: 160, height: T, strands: 0, tags: ['loc'], opacity: 0.97, strandWidth: 1.7,
      under: { name: 'loc-halo', height: 96, strands: 30, tags: ['halo'], opacity: 0.85, strandWidth: 1.2, seed: 90021 },
    },
  ],
];

let cached: StripRect[] | null = null;

/** Strip rectangles in normalized atlas space. Deterministic; independent of the baked resolution. */
export function atlasStrips(): StripRect[] {
  if (cached) return cached;
  const out: StripRect[] = [];
  let y = GUTTER / 2;
  let seed = 1;
  for (const row of ROWS) {
    let x = GUTTER / 2;
    const h = row[0].height;
    for (const p of row) {
      if (p.height !== h) throw new Error(`strip ${p.name}: row heights must match`);
      const { split = 1, under, ...rest } = p;
      // A strip with its own seed leaves the others' untouched.
      const own = rest.seed ?? seed++ * 7919;
      const tall = under ? h - GUTTER - under.height : h;
      const part = (tall - (split - 1) * GUTTER) / split;
      for (let k = 0; k < split; k++) {
        const spec: StripSpec = { ...DEFAULTS, ...rest, seed: own + k * 104729, name: split > 1 ? `${p.name}-${k + 1}` : p.name, height: part } as StripSpec;
        const y0 = y + k * (part + GUTTER);
        out.push({
          ...spec,
          id: out.length,
          u0: x / ATLAS_REFERENCE_SIZE,
          v0: y0 / ATLAS_REFERENCE_SIZE,
          u1: (x + p.width) / ATLAS_REFERENCE_SIZE,
          v1: (y0 + part) / ATLAS_REFERENCE_SIZE,
        });
      }
      if (under) {
        const y0 = y + tall + GUTTER;
        out.push({
          ...({ ...DEFAULTS, ...under, width: p.width } as StripSpec),
          id: out.length,
          u0: x / ATLAS_REFERENCE_SIZE,
          v0: y0 / ATLAS_REFERENCE_SIZE,
          u1: (x + p.width) / ATLAS_REFERENCE_SIZE,
          v1: (y0 + under.height) / ATLAS_REFERENCE_SIZE,
        });
      }
      x += p.width + GUTTER;
    }
    if (x - GUTTER / 2 > ATLAS_REFERENCE_SIZE) throw new Error('atlas row overflows');
    y += h + GUTTER;
  }
  if (y - GUTTER / 2 > ATLAS_REFERENCE_SIZE) throw new Error('atlas overflows vertically');
  cached = out;
  return out;
}

/** Strips carrying every one of the given tags. */
export function stripsWith(...tags: StripTag[]): StripRect[] {
  return atlasStrips().filter((s) => tags.every((t) => s.tags.includes(t)));
}
