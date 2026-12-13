import type { GroomOp } from '../hair/groom';
import type { HairColor } from '../hair/style';
import { noise3 } from '../math/noise';
import { mix, smoothstep } from '../math/scalar';
import { activeScalp, earClearance } from './scalp';

/**
 * Facial hair: beard, moustache and eyebrows as regions on the face, each with a
 * length and a density. They are drawn by the same painted follicles and fur shells
 * as the scalp, from the same scalp map, so a beard can meet the sideburns and take
 * the hair's colour and curl.
 *
 * The regions are placed by the landmarks below, measured on the bundled head. A
 * different head needs its own (the mouth, the base of the nose, the chin, the brows).
 */
export const FACE_LANDMARKS = {
  /** Height of the line between the lips, and half the mouth's width. */
  mouthY: -0.0745,
  mouthHalf: 0.0245,
  /** Top edge of the upper lip and bottom edge of the lower lip, at the middle. */
  lipTop: -0.066,
  lipBottom: -0.0865,
  /** Base of the nose, and half its width at the nostrils. */
  noseBase: -0.0525,
  noseHalf: 0.016,
  /** Bottom of the chin, and the jaw's angle below the ear (|x|, y). */
  chinY: -0.119,
  jawAngle: [0.058, -0.095] as const,
  /** Height of the brow ridge. */
  browY: 0.012,
  /** The margins of the upper and the lower eyelid, from the inner corner of the eye to the outer: [|x|, y, z]. */
  upperLid: [
    [0.019, -0.005, 0.0625], [0.0215, -0.004, 0.062], [0.024, -0.0025, 0.0623], [0.0265, -0.0015, 0.0632], [0.029, -0.0012, 0.0643],
    [0.0315, -0.001, 0.0649], [0.034, -0.0013, 0.0643], [0.0365, -0.0017, 0.0631], [0.039, -0.0027, 0.0615], [0.0415, -0.0042, 0.059],
  ] as ReadonlyArray<readonly [number, number, number]>,
  lowerLid: [
    [0.0215, -0.0095, 0.061], [0.024, -0.01, 0.0617], [0.0265, -0.0105, 0.0615], [0.029, -0.011, 0.062], [0.0315, -0.011, 0.0619],
    [0.034, -0.011, 0.0624], [0.0365, -0.0105, 0.062], [0.039, -0.0095, 0.059],
  ] as ReadonlyArray<readonly [number, number, number]>,
};

/**
 * A point of an outline line that has been moved by hand:
 * [where along the line, how far the line is moved up (+) or down (−) there (m), corner (1 = sharp)].
 */
export type FaceKnot = [number, number] | [number, number, number];

/**
 * An outline shaped by hand, point by point, as the hairline is. Each line keeps the shape
 * its sliders give it and is moved from there by its points, so the sliders go on working.
 */
export interface FaceOutline {
  /** Points of each line on the character's left side (+x); the other side mirrors them unless `other` is set. */
  lines: Record<string, FaceKnot[]>;
  /** Points of the other side (−x) when the two sides differ. */
  other?: Record<string, FaceKnot[]>;
}

export type ChinShape = 'round' | 'point' | 'fork' | 'square';
export const CHIN_SHAPES: Array<[ChinShape, string]> = [['round', 'Rounded'], ['point', 'Pointed'], ['fork', 'Forked'], ['square', 'Squared']];

export interface BeardParams {
  /** Hair length at the chin (m); 0 = clean shaven. */
  length: number;
  /** Length on the cheeks as a fraction of the chin's (below 1 fades the beard up into the sideburns). */
  sides: number;
  /** Cheek line: 0 = low, along the jaw; 1 = high and natural. */
  cheekLine: number;
  /** Neckline: 0 = at the jaw's edge; 1 = low on the neck. */
  neckLine: number;
  /** How much of the cheeks and jaw, the chin, and the patch under the lip is covered, 0..1. */
  cheeks: number;
  chin: number;
  soulPatch: number;
  /** Width of the chin beard (m, half-width). */
  chinWidth: number;
  /** Density, 0..1: the share of follicles that carry a hair. */
  density: number;
  /** Width of the soft edge (m): ~0.001 lined up, ~0.006 natural. */
  softness: number;
  /** The cheek line runs up into the sideburn (true) or stops at the ear lobe. */
  join: boolean;
  /** Fullness, 0..1: how much body it has. 0 lies close to the face, 1 stands out and is bushy. */
  fullness: number;
  /** The hair coils (tightly curled, nappy hair) instead of growing straight. */
  coil: boolean;
  /** How much the hair curls when it coils, 0..1: waves, then curls, then tight coils. */
  curliness: number;
  /** Width of a curl (m). */
  coilSize: number;
  /** Frizz, 0..1: sleek and of one mind .. kinked and unruly. */
  frizz: number;
  /** Relaxed, 0..2: straightened by relaxer or heat. Up to 1 the curls open, the hair hangs longer, lies flatter and takes a gloss; past 1 it is pressed sleeker and flatter still. */
  relax: number;
  /** A colour of its own; absent, it takes the hair's. */
  color?: HairColor;
  /** Patchiness, 0..1: bare and thin patches, the cheeks first, as in a beard that has not filled in. */
  patchy: number;
  /** How far back along the jaw the hair of the cheeks and jaw runs, 0..1: 1 reaches the ear, 0.3 stops a third of the way. */
  reach: number;
  /** Fade: the height below the cheek line over which the hair grows from `fadeTo` to its full length (m); 0 = no fade. */
  fade: number;
  /** Length at the top of the fade (m); 0 = skin. */
  fadeTo: number;
  /** Neck taper: the height above the neckline over which the hair grows to its full length (m); 0 = a hard line. */
  neckFade: number;
  /** What a long beard's hair is drawn to below the chin: nothing (rounded), one point, two points (forked), or a flat bottom (squared). */
  chinShape: ChinShape;
  /** Clumping, 0..1: how strongly the hairs gather into locks. */
  clump: number;
  /** The cheek line and the neckline, moved by hand. */
  outline?: FaceOutline;
}

export interface MoustacheParams {
  /** Hair length (m); 0 = none. */
  length: number;
  /** How much of the upper lip it covers, 0..1 (0.35 is a pencil moustache). */
  thickness: number;
  /** How far it runs past the corners of the mouth (m, may be negative). */
  width: number;
  /** How far the ends run down beside the mouth (m): a horseshoe. */
  droop: number;
  /** Half-width of a gap under the nose (m). */
  gap: number;
  /** Density, 0..1: the share of follicles that carry a hair. */
  density: number;
  /** Fullness, 0..1: how much body it has. 0 lies close to the lip, 1 stands out and is bushy. */
  fullness: number;
  /** The hair coils (tightly curled, nappy hair) instead of growing straight. */
  coil: boolean;
  /** How much the hair curls when it coils, 0..1: waves, then curls, then tight coils. */
  curliness: number;
  /** Width of a curl (m). */
  coilSize: number;
  /** Frizz, 0..1: sleek and of one mind .. kinked and unruly. */
  frizz: number;
  /** Relaxed, 0..2: straightened by relaxer or heat. Up to 1 the curls open, the hair hangs longer, lies flatter and takes a gloss; past 1 it is pressed sleeker and flatter still. */
  relax: number;
  /** A colour of its own; absent, it takes the hair's. */
  color?: HairColor;
  /** How far the ends turn up (m): a handlebar. */
  curl: number;
  /** A strip of bare skin between the moustache and the lip (m). */
  lift: number;
  /** Combed down, 0..1: the hair hangs straight down over the lip (a walrus) instead of running out to the sides. */
  down: number;
  /** Clumping, 0..1: how strongly the hairs gather into locks. */
  clump: number;
  /** Its upper and lower edges, moved by hand. */
  outline?: FaceOutline;
}

export interface BrowParams {
  /** Half-thickness at the inner end (m). */
  thickness: number;
  /** Height of the arch (m). */
  arch: number;
  /** Length from the inner end to the tail (m). */
  length: number;
  /** Tilt of the whole brow (radians, + = outer end higher). */
  tilt: number;
  /** Gap between the two brows (m). */
  spacing: number;
  /** How far the tail drops (m). */
  tail: number;
  density: number;
  /** Shaved slits near the tail. */
  slits: number;
  /** Relaxed, 0..2: the hairs straightened, as on every other part: they lie sleek along the brow, longer and glossier
   *  (Adam: no longer brushed up as well, which is `brushUp`; Kobina, 21 Nov 2026: "the relax slider is
   *  confusing. increasing the value makes the hair stand up rather"). */
  relax: number;
  /** Length of a brow hair (m); 0 leaves the brows painted on the skin only. */
  hairLength: number;
  /** The hair coils (tightly curled hair) instead of growing straight. */
  coil: boolean;
  /** How much the hair curls when it coils, 0..1. */
  curliness: number;
  /** Width of a curl (m). */
  coilSize: number;
  /** Frizz, 0..1: sleek and of one mind .. kinked and unruly. */
  frizz: number;
  /** A colour of its own; absent, it takes the hair's (a shade darker). */
  color?: HairColor;
  /** The upper and lower edges, moved by hand. */
  outline?: FaceOutline;
  // (Adam, Kobina 21 Nov 2026: "the current inner edge is always a vertical ... sometimes it's round, or angled
  // between -65 deg and 65deg"; "the hair density gets lower as you reach there, giving it a faded out look ... also
  // needed for the outer edge"; "no setting defines which vertical position on the face the brows sit"; "a height
  // control for the inner edge". Optional, so Clay's own code and older saves read as before: absent is the default.)
  /** How far the whole brow sits above (+) or below (−) where the face puts it (m). */
  raise?: number;
  /** The inner end's height, as a share of what Thickness gives it (1 as before), easing into the brow by a third of its length. */
  innerHeight?: number;
  /**
   * The inner edge's slant (radians, −65°..65°), turning about its bottom: 0 upright, + its top leaning out toward
   * the tail (clockwise on the character's left brow seen from the front, mirrored on the right), − leaning in.
   */
  innerAngle?: number;
  /** How round the inner end is, 0 (the slant's straight edge) .. 1 (a half circle). */
  innerRound?: number;
  /** How far in from the inner end the hairs thin out to nothing, 0 (a hard stop) .. 1 (half the brow's length). */
  innerFade?: number;
  /** The same at the tail. */
  outerFade?: number;
  /** (Adam) Brushed up and out and set, as laminated brows are, 0..1: what his Relaxed did to the brows' hairs
   *  (at 1, his relax 2). */
  brushUp?: number;
}

export interface LashParams {
  /** Length of the upper lashes (m); 0 = none. */
  length: number;
  /** Length of the lower lashes (m); 0 = none. */
  lower: number;
  /** How far the upper lashes curl up, 0..1. */
  curl: number;
  /** Density, 0..1: how many lashes grow. */
  density: number;
}

export interface FaceConfig {
  beard: BeardParams;
  moustache: MoustacheParams;
  brows: BrowParams;
  lashes: LashParams;
  /** Brush strokes and razor lines on the hair of the face (comb, lift, length, erase, razor), in the order they were made. */
  groom?: GroomOp[];
}

const NO_BEARD: BeardParams = {
  length: 0, sides: 1, cheekLine: 0.6, neckLine: 0.5, cheeks: 1, chin: 1, soulPatch: 1, chinWidth: 0.027, density: 0.9, softness: 0.004, join: true,
  fullness: 0.5, coil: false, curliness: 1, coilSize: 0.003, frizz: 0.5, relax: 0, patchy: 0, reach: 1, fade: 0, fadeTo: 0, neckFade: 0, chinShape: 'round', clump: 0,
};
const NO_MOUSTACHE: MoustacheParams = { length: 0, thickness: 0.85, width: 0.004, droop: 0, gap: 0, density: 0.9, fullness: 0.5, coil: false, curliness: 1, coilSize: 0.003, frizz: 0.5, relax: 0, curl: 0, lift: 0, down: 0, clump: 0 };
export const DEFAULT_BEARD = NO_BEARD;
export const DEFAULT_MOUSTACHE = NO_MOUSTACHE;
export const DEFAULT_BROWS: BrowParams = { thickness: 0.0052, arch: 0.0062, length: 0.046, tilt: 0, spacing: 0.024, tail: 0.0035, density: 0.9, slits: 0, relax: 0, hairLength: 0.007, coil: false, curliness: 1, coilSize: 0.003, frizz: 0.3, raise: 0, innerHeight: 1, innerAngle: 0, innerRound: 0, innerFade: 0, outerFade: 0, brushUp: 0 };

export const DEFAULT_LASHES: LashParams = { length: 0.008, lower: 0.0045, curl: 0.6, density: 0.8 };

export const DEFAULT_FACE: FaceConfig = { beard: NO_BEARD, moustache: NO_MOUSTACHE, brows: DEFAULT_BROWS, lashes: DEFAULT_LASHES };

/**
 * Beard styles. `moustache` names the moustache style a beard is worn with (a circle beard
 * is a chin beard joined to a moustache; a chin curtain has none): choosing the beard sets it.
 * A style without one leaves the moustache as it is.
 */
export const BEARD_PRESETS: Record<string, { name: string; group: string; beard: Partial<BeardParams>; moustache?: string }> = {
  none: { name: 'Clean shaven', group: 'Stubble & short', beard: { length: 0 } },
  fiveOclock: { name: "Five o'clock shadow", group: 'Stubble & short', beard: { length: 0.0008, density: 0.5, softness: 0.0025, cheekLine: 0.6, neckLine: 0.5, fullness: 0.3 } },
  stubble: { name: 'Stubble', group: 'Stubble & short', beard: { length: 0.0012, density: 0.55, softness: 0.008, cheekLine: 0.7, neckLine: 0.6 } },
  heavyStubble: { name: 'Heavy stubble', group: 'Stubble & short', beard: { length: 0.0028, density: 0.8, softness: 0.006, cheekLine: 0.65, neckLine: 0.5 } },
  patchy: { name: 'Patchy', group: 'Stubble & short', beard: { length: 0.004, density: 0.6, softness: 0.009, cheekLine: 0.6, neckLine: 0.5, patchy: 0.7 } },
  boxed: { name: 'Short boxed', group: 'Stubble & short', beard: { length: 0.006, sides: 0.8, cheekLine: 0.45, neckLine: 0.35, softness: 0.0015 } },
  lined: { name: 'Lined-up beard', group: 'Stubble & short', beard: { length: 0.007, sides: 0.6, cheekLine: 0.3, neckLine: 0.25, softness: 0.001 } },
  faded: { name: 'Faded beard', group: 'Stubble & short', beard: { length: 0.009, sides: 0.7, cheekLine: 0.6, neckLine: 0.4, softness: 0.0015, fade: 0.034, fadeTo: 0.0005, neckFade: 0.008 } },
  beardstache: { name: 'Beardstache', group: 'Stubble & short', beard: { length: 0.002, density: 0.7, softness: 0.005, cheekLine: 0.65, neckLine: 0.5 }, moustache: 'beardstache' },

  corporate: { name: 'Corporate beard', group: 'Full beards', beard: { length: 0.012, sides: 1, cheekLine: 0.6, neckLine: 0.45, softness: 0.002 } },
  full: { name: 'Full beard', group: 'Full beards', beard: { length: 0.011, sides: 0.75, cheekLine: 0.75, neckLine: 0.6, softness: 0.004 } },
  tapered: { name: 'Tapered beard', group: 'Full beards', beard: { length: 0.018, sides: 0.35, cheekLine: 0.5, neckLine: 0.45, softness: 0.003, fade: 0.02, fadeTo: 0.003, neckFade: 0.01 } },
  big: { name: 'Big beard', group: 'Full beards', beard: { length: 0.0125, sides: 1, cheekLine: 0.9, neckLine: 0.85, softness: 0.005, chinWidth: 0.034 } },
  ducktail: { name: 'Ducktail', group: 'Full beards', beard: { length: 0.036, sides: 0.3, cheekLine: 0.8, neckLine: 0.5, softness: 0.002, chinWidth: 0.02, fullness: 0.35, chinShape: 'point', clump: 0.25 } },
  frenchFork: { name: 'French fork', group: 'Full beards', beard: { length: 0.046, sides: 0.45, cheekLine: 0.75, neckLine: 0.55, softness: 0.003, fullness: 0.4, chinShape: 'fork', clump: 0.3 } },
  garibaldi: { name: 'Garibaldi', group: 'Full beards', beard: { length: 0.05, sides: 0.75, cheekLine: 0.85, neckLine: 0.6, softness: 0.006, chinWidth: 0.038, fullness: 0.7, clump: 0.2 } },
  oldDutch: { name: 'Old Dutch', group: 'Full beards', beard: { length: 0.042, sides: 0.7, cheekLine: 0.35, neckLine: 0.5, softness: 0.004, chinWidth: 0.04, fullness: 0.8 }, moustache: 'none' },
  shenandoah: { name: 'Shenandoah', group: 'Full beards', beard: { length: 0.034, sides: 0.7, cheekLine: 0.7, neckLine: 0.9, softness: 0.006, fullness: 0.6 }, moustache: 'none' },

  goatee: { name: 'Goatee', group: 'Goatees & chin', beard: { length: 0.007, cheeks: 0, chin: 1, softness: 0.002 } },
  circle: { name: 'Circle beard', group: 'Goatees & chin', beard: { length: 0.006, cheeks: 0, chin: 1, chinWidth: 0.031, softness: 0.002 }, moustache: 'connected' },
  hollywoodian: { name: 'Extended goatee', group: 'Goatees & chin', beard: { length: 0.008, sides: 0.9, cheekLine: 0.08, neckLine: 0.45, chinWidth: 0.031, softness: 0.002, reach: 0.62, join: false }, moustache: 'connected' },
  vanDyke: { name: 'Pointed chin', group: 'Goatees & chin', beard: { length: 0.009, cheeks: 0, chin: 1, chinWidth: 0.019, softness: 0.002 } },
  balbo: { name: 'Balbo', group: 'Goatees & chin', beard: { length: 0.005, cheekLine: 0, neckLine: 0.12, chinWidth: 0.03, softness: 0.0015, reach: 0.3, join: false }, moustache: 'chevron' },
  anchor: { name: 'Anchor', group: 'Goatees & chin', beard: { length: 0.004, cheekLine: 0, neckLine: 0.06, chinWidth: 0.017, softness: 0.0012, reach: 0.34, join: false }, moustache: 'pencil' },
  royale: { name: 'Royale', group: 'Goatees & chin', beard: { length: 0.005, cheeks: 0, chin: 1, chinWidth: 0.0085, softness: 0.0015 }, moustache: 'chevron' },
  chinPuff: { name: 'Chin puff', group: 'Goatees & chin', beard: { length: 0.014, cheeks: 0, chin: 1, chinWidth: 0.011, softness: 0.002, neckLine: 0.2, fullness: 0.7 }, moustache: 'none' },
  soulPatch: { name: 'Soul patch', group: 'Goatees & chin', beard: { length: 0.005, cheeks: 0, chin: 0, soulPatch: 1, softness: 0.0015 } },

  chinstrap: { name: 'Chinstrap', group: 'Jaw & cheeks', beard: { length: 0.004, cheekLine: 0, neckLine: 0.05, softness: 0.0012, soulPatch: 0 } },
  brett: { name: 'Brett', group: 'Jaw & cheeks', beard: { length: 0.008, sides: 0.5, cheekLine: 0, neckLine: 0.1, softness: 0.0015, chinWidth: 0.03 }, moustache: 'none' },
  chinCurtain: { name: 'Chin curtain', group: 'Jaw & cheeks', beard: { length: 0.016, sides: 0.85, cheekLine: 0.22, neckLine: 0.3, softness: 0.0025, soulPatch: 0 }, moustache: 'none' },
  muttonChops: { name: 'Mutton chops', group: 'Jaw & cheeks', beard: { length: 0.008, chin: 0, soulPatch: 0, cheekLine: 0.7, neckLine: 0.3, softness: 0.003 } },
  friendlyChops: { name: 'Friendly mutton chops', group: 'Jaw & cheeks', beard: { length: 0.012, chin: 0, soulPatch: 0, cheekLine: 0.75, neckLine: 0.3, softness: 0.003 }, moustache: 'horseshoeShort' },
  imperial: { name: 'Imperial', group: 'Jaw & cheeks', beard: { length: 0.02, chin: 0, soulPatch: 0, cheekLine: 0.85, neckLine: 0.2, softness: 0.004, fullness: 0.7 }, moustache: 'imperial' },
};

/**
 * Moustache styles, grouped as barbers group them: natural (as it grows, trimmed), thin,
 * handlebar (ends grown out and styled) and hybrid (part beard). `beard` names the beard a
 * hybrid is worn with: choosing the moustache sets it.
 */
export const MOUSTACHE_PRESETS: Record<string, { name: string; group: string; moustache: Partial<MoustacheParams>; beard?: string }> = {
  none: { name: 'None', group: 'Natural', moustache: { length: 0 } },
  stubble: { name: 'Stubble', group: 'Natural', moustache: { length: 0.0014, density: 0.55, width: 0.003 } },
  natural: { name: 'Natural', group: 'Natural', moustache: { length: 0.005, thickness: 0.8, width: 0.004, lift: 0.0008, fullness: 0.45 } },
  chevron: { name: 'Chevron', group: 'Natural', moustache: { length: 0.006, width: 0.005 } },
  lampshade: { name: 'Lampshade', group: 'Natural', moustache: { length: 0.005, thickness: 0.8, width: 0, lift: 0.0016 } },
  walrus: { name: 'Walrus', group: 'Natural', moustache: { length: 0.0105, thickness: 1, width: 0.008, droop: 0.008, down: 0.85 } },
  painterBrush: { name: "Painter's brush", group: 'Natural', moustache: { length: 0.007, thickness: 1, width: 0.001 } },
  toothbrush: { name: 'Toothbrush', group: 'Natural', moustache: { length: 0.004, thickness: 1, width: -0.0085, down: 0.5 } },
  pyramid: {
    name: 'Pyramid', group: 'Natural',
    // A broad base rising in straight sides to a point under the nose: the upper edge drawn in from the chevron's.
    moustache: { length: 0.008, thickness: 1, width: 0.002, down: 0.6, outline: { lines: { top: [[0, 0], [0.3, -0.0025], [0.6, -0.0058], [0.85, -0.0009], [1, 0]] } } },
  },
  parted: { name: 'Parted', group: 'Natural', moustache: { length: 0.005, width: 0.005, gap: 0.003 } },
  heavy: { name: 'Heavy', group: 'Natural', moustache: { length: 0.011, thickness: 1, width: 0.007, droop: 0.006, fullness: 0.6 } },

  pencil: { name: 'Pencil', group: 'Thin', moustache: { length: 0.003, thickness: 0.3, width: 0.002 } },
  partedPencil: { name: 'Parted pencil', group: 'Thin', moustache: { length: 0.003, thickness: 0.3, width: 0.002, gap: 0.0022 } },

  handlebar: { name: 'Handlebar', group: 'Handlebar', moustache: { length: 0.008, thickness: 0.9, width: 0.014, curl: 0.012, fullness: 0.35 } },
  petiteHandlebar: { name: 'Petite handlebar', group: 'Handlebar', moustache: { length: 0.006, thickness: 0.85, width: 0.001, curl: 0.004, gap: 0.0012 } },
  english: { name: 'English', group: 'Handlebar', moustache: { length: 0.006, thickness: 0.45, width: 0.015, curl: 0.0015, lift: 0.001, fullness: 0.25 } },
  hungarian: { name: 'Hungarian', group: 'Handlebar', moustache: { length: 0.013, thickness: 1, width: 0.013, curl: 0.006, fullness: 0.75, down: 0.3 } },
  dali: { name: 'Dalí', group: 'Handlebar', moustache: { length: 0.0035, thickness: 0.25, width: 0.014, curl: 0.02, fullness: 0.2 } },
  fuManchu: { name: 'Fu Manchu', group: 'Handlebar', moustache: { length: 0.004, thickness: 0.35, width: 0.004, droop: 0.04, gap: 0.006 } },

  horseshoe: { name: 'Horseshoe', group: 'Hybrid', moustache: { length: 0.006, width: 0.006, droop: 0.034 } },
  zappa: { name: 'Zappa', group: 'Hybrid', moustache: { length: 0.007, thickness: 1, width: 0.006, droop: 0.028 }, beard: 'soulPatch' },
  imperial: {
    name: 'Imperial', group: 'Hybrid',
    // Ends that curl straight up and stay full, taking in a little of the cheek: the upper edge let out at the ends.
    moustache: { length: 0.011, thickness: 1, width: 0.012, curl: 0.017, fullness: 0.65, outline: { lines: { top: [[0, 0], [0.3, 0], [0.6, 0.0008], [0.85, 0.0028], [1, 0.004]] } } },
  },
  beardstache: { name: 'Beardstache', group: 'Hybrid', moustache: { length: 0.01, thickness: 1, width: 0.006, droop: 0.004, fullness: 0.55 }, beard: 'beardstache' },
  connected: { name: 'Joined to beard', group: 'Hybrid', moustache: { length: 0.006, width: 0.005, droop: 0.016 } },
  horseshoeShort: { name: 'Downturned', group: 'Hybrid', moustache: { length: 0.007, thickness: 1, width: 0.006, droop: 0.02 } },
};

export const BROW_PRESETS: Record<string, { name: string; brows: Partial<BrowParams> }> = {
  natural: { name: 'Natural', brows: {} },
  thick: { name: 'Thick', brows: { thickness: 0.0068, density: 1 } },
  thin: { name: 'Thin', brows: { thickness: 0.0034, arch: 0.0072 } },
  arched: { name: 'High arch', brows: { arch: 0.0098, tail: 0.0055, thickness: 0.0046 } },
  straight: { name: 'Straight', brows: { arch: 0.0022, tail: 0.0008, thickness: 0.0054 } },
  bold: { name: 'Bold & long', brows: { thickness: 0.0074, length: 0.052, density: 1, arch: 0.005 } },
  angled: { name: 'Angled', brows: { tilt: 0.14, arch: 0.004, tail: 0.006 } },
  close: { name: 'Close set', brows: { spacing: 0.014, thickness: 0.0058 } },
  slit: { name: 'One slit', brows: { slits: 1 } },
  slits: { name: 'Two slits', brows: { slits: 2, thickness: 0.0056 } },
  sparse: { name: 'Sparse', brows: { density: 0.5, thickness: 0.0046 } },
  none: { name: 'None', brows: { density: 0 } },
};

export const beardPreset = (id: string): BeardParams => clonePart(NO_BEARD, (BEARD_PRESETS[id] ?? BEARD_PRESETS.none).beard);
export const moustachePreset = (id: string): MoustacheParams => clonePart(NO_MOUSTACHE, (MOUSTACHE_PRESETS[id] ?? MOUSTACHE_PRESETS.none).moustache);
export const browPreset = (id: string): BrowParams => clonePart(DEFAULT_BROWS, (BROW_PRESETS[id] ?? BROW_PRESETS.natural).brows);

/**
 * What belongs to the hair itself rather than to a style: whether and how much it curls,
 * how frizzy it is, how far it has been relaxed. A change of style leaves these as they are.
 * (Adam: and where on the face the brows sit, `raise`, which is the face's.)
 */
const NATURE = ['coil', 'curliness', 'coilSize', 'frizz', 'relax', 'color', 'raise', 'brushUp'] as const;
function withNature<T extends object>(style: T, from: object): T {
  const out = { ...style } as Record<string, unknown>, own = from as Record<string, unknown>;
  for (const k of NATURE) {
    if (k === 'color') {
      // (A colour of its own is there or not.)
      if (own.color) out.color = { ...(own.color as object) };
      else delete out.color;
    } else if (k in out && k in own) out[k] = own[k];
  }
  return out as T;
}

/**
 * Put a moustache style on a face; a hybrid brings the beard it is worn with, unless
 * `withBeard` is false. The hair's own nature (curl, frizz, relaxing) stays as it is.
 */
export function applyMoustachePreset(face: FaceConfig, id: string, withBeard = true) {
  const p = MOUSTACHE_PRESETS[id];
  if (!p) return;
  face.moustache = withNature(moustachePreset(id), face.moustache);
  if (p.beard && withBeard) face.beard = withNature(beardPreset(p.beard), face.beard);
}

/** Put a beard style on a face, with the moustache it is worn with if it has one. The hair's own nature stays as it is. */
export function applyBeardPreset(face: FaceConfig, id: string) {
  const p = BEARD_PRESETS[id];
  if (!p) return;
  face.beard = withNature(beardPreset(id), face.beard);
  if (p.moustache) applyMoustachePreset(face, p.moustache, false);
}

/** Put an eyebrow style on a face. Relaxing stays as it is. */
export function applyBrowPreset(face: FaceConfig, id: string) {
  if (!BROW_PRESETS[id]) return;
  face.brows = withNature(browPreset(id), face.brows);
}

const PART_BASE = { beard: NO_BEARD, moustache: NO_MOUSTACHE, brows: DEFAULT_BROWS } as const;

/** Put a saved style of one's own (a part's numbers as they were saved) on a face. The hair's own nature stays as it is. */
export function applyPartStyle(face: FaceConfig, part: FacePart, data: object) {
  const styled = withNature(clonePart(PART_BASE[part] as BeardParams, data as Partial<BeardParams>), face[part]);
  (face as unknown as Record<string, unknown>)[part] = styled;
}

/** Whether a part is exactly a saved style (whatever its hair's nature). */
export function isPartStyle(face: FaceConfig, part: FacePart, data: object): boolean {
  return plain(clonePart(PART_BASE[part] as BeardParams, data as Partial<BeardParams>)) === plain(face[part]);
}

/** A style's numbers with the hair's own nature left out, for telling which style is in use. */
const plain = (o: object) => {
  const out = { ...o } as Record<string, unknown>;
  for (const k of NATURE) if (k in out) out[k] = 0;
  delete out.color;
  return JSON.stringify(out);
};

/** The eyebrow style in use, if the brows are exactly one of them (relaxed or not). */
export function browPresetOf(b: BrowParams): string | null {
  const key = plain(b);
  return Object.keys(BROW_PRESETS).find((id) => plain(browPreset(id)) === key) ?? null;
}

/** The beard style in use, if the beard is exactly one of them (whether or not its hair coils). */
export function beardPresetOf(b: BeardParams): string | null {
  const key = plain(b);
  return Object.keys(BEARD_PRESETS).find((id) => plain(beardPreset(id)) === key) ?? null;
}

export function moustachePresetOf(m: MoustacheParams): string | null {
  const key = plain(m);
  return Object.keys(MOUSTACHE_PRESETS).find((id) => plain(moustachePreset(id)) === key) ?? null;
}

const cloneLines = (l: Record<string, FaceKnot[]>) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v.map((p) => p.slice() as FaceKnot)]));

export function cloneOutline(o: FaceOutline | undefined): FaceOutline | undefined {
  if (!o) return undefined;
  const out: FaceOutline = { lines: cloneLines(o.lines) };
  if (o.other) out.other = cloneLines(o.other);
  return out;
}

/** A copy of a beard's or a moustache's numbers; an outline moved by hand is copied too (and left out when there is none). */
function clonePart<T extends { outline?: FaceOutline; color?: HairColor }>(base: T, p: Partial<T> | undefined): T {
  const out = { ...base, ...p };
  const outline = cloneOutline(p?.outline);
  if (outline) out.outline = outline;
  else delete out.outline;
  if (p?.color) out.color = { ...p.color };
  else delete out.color;
  return out;
}

export function cloneFaceConfig(f: FaceConfig): FaceConfig {
  const out: FaceConfig = { beard: clonePart(NO_BEARD, f.beard), moustache: clonePart(NO_MOUSTACHE, f.moustache), brows: clonePart(DEFAULT_BROWS, f.brows), lashes: { ...DEFAULT_LASHES, ...f.lashes } };
  // (Edits are never changed once made: the list is copied, not its edits.)
  if (f.groom?.length) out.groom = f.groom.slice();
  return out;
}

/** Fills in what older saved configurations lack. */
export function normalizeFaceConfig(f: Partial<FaceConfig> | undefined): FaceConfig {
  const out: FaceConfig = { beard: clonePart(NO_BEARD, f?.beard), moustache: clonePart(NO_MOUSTACHE, f?.moustache), brows: clonePart(DEFAULT_BROWS, f?.brows), lashes: { ...DEFAULT_LASHES, ...f?.lashes } };
  if (Array.isArray(f?.groom) && f.groom.length) out.groom = f.groom.slice();
  return out;
}

/** Facial hair at a point of the face. */
export interface FaceSample {
  /** Soft edge of the region the point is in (hair is at full density from 0.8, gone at −0.2). */
  edge: number;
  /** Hair length (m). */
  length: number;
  /** Density, 0..1. */
  density: number;
  /** Painted coverage on the skin, 0..1 (short stubble lets skin show through). */
  cover: number;
  /** How far painted strands are stretched along their direction (brows are long, stubble is dots). */
  stretch: number;
  /** Growth direction. */
  dx: number;
  dy: number;
  dz: number;
  /** Which hair this is: 0 none, 1 beard, 2 moustache, 3 eyebrow. */
  part: number;
}

const L = FACE_LANDMARKS;

// ----- outline lines

export type FacePart = 'beard' | 'moustache' | 'brows';

/** A line of a beard's, a moustache's or an eyebrow's outline that can be shaped by hand. */
export interface FaceLine {
  id: string;
  name: string;
  /**
   * What its points are placed by. Beard lines run round the face: the angle from the middle
   * of the face (radians). Moustache lines run out from the middle of the lip: 0 there, 1 at the tip.
   * Eyebrow lines run along the brow: 0 at its inner end, 1 at its tail.
   */
  range: readonly [number, number];
  /** Where its points sit until some are added or removed. */
  knots: readonly number[];
  /** It starts on the middle of the face: its first point belongs to both sides. */
  mid: boolean;
}

export const FACE_LINES: Record<FacePart, FaceLine[]> = {
  beard: [
    { id: 'cheek', name: 'Cheek line', range: [0.32, 1.38], knots: [0.32, 0.58, 0.85, 1.12, 1.38], mid: false },
    { id: 'neck', name: 'Neckline', range: [0, 1.7], knots: [0, 0.42, 0.85, 1.28, 1.7], mid: true },
  ],
  moustache: [
    { id: 'top', name: 'Upper edge', range: [0, 1], knots: [0, 0.3, 0.6, 0.85, 1], mid: true },
    { id: 'bottom', name: 'Lower edge', range: [0, 1], knots: [0, 0.3, 0.6, 0.85, 1], mid: true },
  ],
  brows: [
    { id: 'browTop', name: 'Upper edge', range: [0, 1], knots: [0, 0.25, 0.5, 0.75, 1], mid: false },
    { id: 'browBottom', name: 'Lower edge', range: [0, 1], knots: [0, 0.25, 0.5, 0.75, 1], mid: false },
  ],
};

const LINE: Record<string, FaceLine> = Object.fromEntries(Object.values(FACE_LINES).flat().map((l) => [l.id, l]));

const TABLE = 128;
const tables = new WeakMap<FaceKnot[], Float32Array>();

/**
 * How far a line is moved at each of TABLE + 1 steps across its range: a smooth curve
 * through its points (sharp at corner points), level beyond the first and the last.
 */
function offsetTable(knots: FaceKnot[], r0: number, r1: number, mid: boolean): Float32Array {
  const k = knots.slice().sort((a, b) => a[0] - b[0]);
  const n = k.length, out = new Float32Array(TABLE + 1);
  if (!n) return out;
  const secant = (i: number, j: number) => (k[j][1] - k[i][1]) / Math.max(1e-6, k[j][0] - k[i][0]);
  // Slope at point i, as the stretch on its `dir` side sees it.
  const slope = (i: number, dir: 1 | -1) => {
    // A line that starts on the middle of the face crosses it level, so the two sides meet without a kink (unless that point is a corner).
    if (i === 0) return n > 1 && !(mid && k[0][2] !== 1) ? secant(0, 1) : 0;
    if (i === n - 1) return secant(n - 2, n - 1);
    if (k[i][2] === 1) return dir > 0 ? secant(i, i + 1) : secant(i - 1, i);
    return secant(i - 1, i + 1);
  };
  let seg = 0;
  for (let s = 0; s <= TABLE; s++) {
    const p = r0 + ((r1 - r0) * s) / TABLE;
    if (p <= k[0][0]) out[s] = k[0][1];
    else if (p >= k[n - 1][0]) out[s] = k[n - 1][1];
    else {
      while (seg < n - 2 && p > k[seg + 1][0]) seg++;
      const h = k[seg + 1][0] - k[seg][0], t = (p - k[seg][0]) / Math.max(1e-6, h);
      const t2 = t * t, t3 = t2 * t;
      out[s] = (2 * t3 - 3 * t2 + 1) * k[seg][1] + (t3 - 2 * t2 + t) * h * slope(seg, 1) + (-2 * t3 + 3 * t2) * k[seg + 1][1] + (t3 - t2) * h * slope(seg + 1, -1);
    }
  }
  return out;
}

/** How far a line's points move it at p (0 for a line that has not been touched). */
function lineOffset(knots: FaceKnot[] | undefined, line: FaceLine, p: number): number {
  if (!knots || !knots.length) return 0;
  let t = tables.get(knots);
  if (!t) tables.set(knots, (t = offsetTable(knots, line.range[0], line.range[1], line.mid)));
  const f = Math.min(1, Math.max(0, (p - line.range[0]) / (line.range[1] - line.range[0]))) * TABLE;
  const i = Math.min(TABLE - 1, f | 0);
  return t[i] + (t[i + 1] - t[i]) * (f - i);
}

const sideLines = (o: FaceOutline | undefined, side: number) => (o ? (side < 0 && o.other ? o.other : o.lines) : undefined);

/** The cheek line where the sliders put it: a parabola through the mouth end, the middle of the cheek and the sideburn. */
function cheekBase(bd: BeardParams, az: number): number {
  const ears = activeScalp();
  const earTop = ears.ears.y + ears.ears.height;
  const atEar = bd.join ? earTop - ears.sideburns.length + 0.006 : ears.ears.y - ears.ears.height * 0.8;
  const atMouth = mix(-0.09, L.lipTop, bd.cheekLine);
  const mid = mix(-0.094, -0.05, bd.cheekLine);
  const u = smoothstep(0.32, 1.38, az);
  return atMouth * (1 - u) * (1 - 2 * u) + mid * 4 * u * (1 - u) + atEar * u * (2 * u - 1);
}

/** The neckline where its slider puts it: a U from a point under the chin up to the jaw's angles. */
function neckBase(bd: BeardParams, az: number): number {
  const low = mix(L.chinY - 0.004, -0.17, bd.neckLine);
  const q = Math.min(1, az / 1.7);
  return low + (L.jawAngle[1] - 0.004 - low) * q * q;
}

/** Half the moustache's width (m): the mouth's, and as far past its corners as the moustache runs. */
export const moustacheHalf = (m: MoustacheParams) => Math.max(0.004, L.mouthHalf + m.width);

/** The line between the lips and the skin above them, at |x|. */
const lipLine = (ax: number) => mix(L.lipTop, L.mouthY, smoothstep(0.008, L.mouthHalf, ax));

/** The bars of a drooping moustache run down beside the mouth between these two |x| (m). */
const barInner = L.mouthHalf + 0.0015;
const barOuter = (m: MoustacheParams) => barInner + 0.0085 * Math.max(0.35, m.thickness);

/** How far the moustache's ends are turned up at |x| (m). */
const tipRise = (m: MoustacheParams, ax: number, half: number) => (m.curl > 0 ? m.curl * smoothstep(L.mouthHalf * 0.55, half, ax) ** 2 : 0);

/** The moustache's upper edge where the sliders put it, at |x|; `full` is the edge at full thickness. */
function moustacheTop(m: MoustacheParams, ax: number, half: number, out?: { full: number }): number {
  const bottom = lipLine(ax) + 0.0006;
  // Ends that turn up are drawn out to points.
  const top0 = mix(L.noseBase, bottom + mix(0.0045, 0.0016, Math.min(1, m.curl / 0.008)), smoothstep(L.noseHalf * 0.8, half, ax));
  if (out) out.full = top0 + tipRise(m, ax, half);
  // However thin the moustache, ends that turn up keep enough width to be seen.
  return bottom + Math.max((top0 - bottom) * m.thickness, m.curl > 0 ? 0.0026 * smoothstep(0, 0.004, m.curl) : 0) + tipRise(m, ax, half);
}

/** Its lower edge: the lip (or a strip above it), and the feet of its bars beside the mouth. */
function moustacheBottom(m: MoustacheParams, ax: number, half: number): number {
  if (m.droop > 0 && ax > barInner && ax < barOuter(m)) return L.mouthY - m.droop;
  return lipLine(ax) + 0.0006 + m.lift + tipRise(m, ax, half);
}

/** Height (y, m) of an outline line where its sliders put it, before its points move it. */
/** The middle of the brow and half its thickness, t along it (0 inner end .. 1 tail). */
function browBand(b: BrowParams, t: number, out: { centre: number; half: number }) {
  out.centre = L.browY + 0.0015 + (b.raise ?? 0) + b.arch * Math.sin(Math.PI * Math.pow(t, 0.8)) - b.tail * t * t + Math.tan(b.tilt) * (t * b.length);
  // (Adam: the inner end's own height, easing into the brow's by a third of its length)
  out.half = mix(b.thickness, b.thickness * 0.33, t) * mix(b.innerHeight ?? 1, 1, smoothstep(0, 0.35, t));
  return out;
}
const band = { centre: 0, half: 0 };

/** (Adam) the visible inner end's bottom stands this far in from `spacing / 2` (the brow's measure's 0): where
 *  his inner limit, (|x| − spacing/2) · 0.6 + 2 mm, comes to nothing */
const BROW_INNER_IN = 0.002 / 0.6;

/**
 * (Adam) How far in from the brow's inner edge a point is, across the face (m, + inside), the edge's slant and
 * roundness included. v is the point's height over the brow's lower edge there and h the brow's height there (the
 * brow's own frame, so a slant cuts the inner end and not the arch); h0 is the inner end's height. Upright and square
 * this is his (|x| − spacing/2) + 2 mm / 0.6 (his limit, over 0.6). Slanted, the edge turns about its bottom, + its
 * top out toward the tail; − its top in toward the nose, the bottom stepping out so the top is where the bottom was
 * (the innermost hair stays where Spacing puts it: the brows never meet). Round, a half circle the brow's height across.
 */
export function browInnerIn(b: BrowParams, ax: number, v: number, h: number, h0: number): number {
  const ta = Math.tan(Math.max(-1.1345, Math.min(1.1345, b.innerAngle ?? 0)));
  const slant = (ta < 0 ? -h0 * ta : 0) + v * ta;
  const round = Math.max(0, Math.min(1, b.innerRound ?? 0));
  const r = Math.max(1e-4, h * 0.5), q = v - r;
  const arc = r - Math.sqrt(Math.max(r * r - q * q, 0));
  return ax - (b.spacing * 0.5 - BROW_INNER_IN) - (slant + (arc - slant) * round);
}

/** (Adam) How much of the brow's density is left at a point this far in from its inner edge and its tail (m):
 *  each end thins out to nothing over its fade, a share of half the brow's length */
export function browFade(b: BrowParams, inner: number, tail: number): number {
  const fi = b.innerFade ?? 0, fo = b.outerFade ?? 0;
  const k = (f: number, d: number) => (f > 0 ? smoothstep(0, f * 0.5 * b.length, d) : 1);
  return k(fi, inner) * k(fo, tail);
}
const band0 = { centre: 0, half: 0 };

export function faceLineBase(f: FaceConfig, part: FacePart, id: string, p: number): number {
  if (part === 'beard') return id === 'cheek' ? cheekBase(f.beard, p) : neckBase(f.beard, p);
  if (part === 'brows') {
    browBand(f.brows, Math.min(1, Math.max(0, p)), band);
    return id === 'browTop' ? band.centre + band.half : band.centre - band.half;
  }
  const m = f.moustache, half = moustacheHalf(m);
  return id === 'top' ? moustacheTop(m, p * half, half) : moustacheBottom(m, p * half, half);
}

/**
 * Height (y, m) of an outline line where it is now, the points' moves included. p is the
 * line's own measure (see FaceLine.range); side is +1 on the character's left (+x), −1 on the other.
 */
export function faceLineY(f: FaceConfig, part: FacePart, id: string, p: number, side: 1 | -1 = 1): number {
  return faceLineBase(f, part, id, p) + lineOffset(sideLines(f[part].outline, side)?.[id], LINE[id], p);
}

/** A line's measure at a point of the face (see FaceLine.range). */
export function faceLineAt(f: FaceConfig, part: FacePart, x: number, z: number): number {
  if (part === 'beard') return Math.atan2(Math.abs(x), z);
  if (part === 'brows') return (Math.abs(x) - f.brows.spacing * 0.5) / f.brows.length;
  return Math.abs(x) / moustacheHalf(f.moustache);
}

/** How far from the middle of the face (|x|, m) a moustache's or an eyebrow's line is at p. */
export function faceLineX(f: FaceConfig, part: FacePart, p: number): number {
  return part === 'brows' ? f.brows.spacing * 0.5 + p * f.brows.length : p * moustacheHalf(f.moustache);
}

/** The points of a line on one side: those moved by hand, or the untouched ones it starts with. */
export function faceLineKnots(f: FaceConfig, part: FacePart, id: string, side: 1 | -1 = 1): FaceKnot[] {
  const own = sideLines(f[part].outline, side)?.[id];
  return own ? own.map((p) => p.slice() as FaceKnot) : LINE[id].knots.map((p) => [p, 0] as FaceKnot);
}

/**
 * Change the points of a line (`edit` gets the list to change in place). The part's outline is
 * created on first use, with every line's starting points, so a line can be shaped at once.
 * With `both`, the other side's own points get the same change (for a point on the middle of the face).
 */
export function editFaceLine(f: FaceConfig, part: FacePart, id: string, side: 1 | -1, edit: (knots: FaceKnot[], own: boolean) => void, both = false) {
  const p = f[part];
  const fresh = () => Object.fromEntries(FACE_LINES[part].map((l) => [l.id, l.knots.map((k) => [k, 0] as FaceKnot)]));
  p.outline ??= { lines: fresh() };
  const o = p.outline;
  for (const l of FACE_LINES[part]) {
    o.lines[l.id] ??= l.knots.map((k) => [k, 0] as FaceKnot);
    if (o.other) o.other[l.id] ??= o.lines[l.id].map((k) => k.slice() as FaceKnot);
  }
  // A changed line is a new list, so nothing worked out for the old one is used again.
  const change = (lines: Record<string, FaceKnot[]>, own: boolean) => {
    const list = lines[id].map((k) => k.slice() as FaceKnot);
    edit(list, own);
    lines[id] = list.sort((a, b) => a[0] - b[0]);
  };
  const mine = side < 0 && o.other ? o.other : o.lines;
  change(mine, true);
  if (both && o.other) change(mine === o.lines ? o.other : o.lines, false);
}

/** Give each side of an outline its own points (false), or make the other side mirror the character's left again (true). */
export function setOutlineSymmetric(f: FaceConfig, part: FacePart, symmetric: boolean) {
  const p = f[part];
  if (symmetric) {
    if (p.outline) delete p.outline.other;
    return;
  }
  editFaceLine(f, part, FACE_LINES[part][0].id, 1, () => {});
  p.outline!.other ??= cloneLines(p.outline!.lines);
}

// ----- brushes and razor lines on the hair of the face

/** Soft edge of a razor line or an erased patch (m). */
const CUT_SOFT = 0.0007;
/** The brushes that work on the hair of the face. */
export const FACE_TOOLS = ['comb', 'lift', 'length', 'erase'] as const;

interface Cut {
  points: ArrayLike<number>;
  half: number;
  box: number[];
}
const cutsOf = new WeakMap<GroomOp[], Cut[]>();

/** Razor lines, and the patches the erase brush removed, as lines with a width. */
function faceCuts(ops: GroomOp[]): Cut[] {
  let cuts = cutsOf.get(ops);
  if (cuts) return cuts;
  cuts = [];
  const add = (points: ArrayLike<number>, half: number) => {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < points.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        box[a] = Math.min(box[a], points[i + a] - half - 0.003);
        box[a + 3] = Math.max(box[a + 3], points[i + a] + half + 0.003);
      }
    }
    cuts!.push({ points, half, box });
  };
  for (const op of ops) {
    if (op.kind === 'razor') add(op.points, op.width * 0.5);
    // A dab of the erase brush shaves a round patch (a "line" of one point).
    else if (op.kind === 'brush' && op.tool === 'erase' && op.s > 0) add([...op.c, ...op.c], op.r * 0.8);
  }
  cutsOf.set(ops, cuts);
  return cuts;
}

/** Edge value of the razor lines and erased patches at a point: below 0.8 the hair is thinned, −0.2 and below it is gone. */
function faceCutEdge(ops: GroomOp[], x: number, y: number, z: number): number {
  let e = 4;
  for (const c of faceCuts(ops)) {
    const b = c.box;
    if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
    const p = c.points;
    let best = Infinity;
    for (let i = 0; i < p.length - 3; i += 3) {
      const bx = p[i + 3] - p[i], by = p[i + 4] - p[i + 1], bz = p[i + 5] - p[i + 2];
      const px = x - p[i], py = y - p[i + 1], pz = z - p[i + 2];
      const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1e-12)));
      const d = (px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2;
      if (d < best) best = d;
    }
    e = Math.min(e, (Math.sqrt(best) - c.half) / CUT_SOFT - 0.2);
  }
  return e;
}

/** What the brushes have done to one hair of the face. */
export interface FaceGroom {
  /** Its length, as a multiple. */
  length: number;
  /** How far it has been lifted off the skin (+) or pressed down (−). */
  lift: number;
  /** Combing: a pull on its direction (added to it). */
  dx: number;
  dy: number;
  dz: number;
}

/** The brush strokes' effect on a hair rooted at a point of the face (comb, lift, length; razor and erase act on the outline instead). */
export function faceGroomAt(ops: GroomOp[] | undefined, x: number, y: number, z: number, out: FaceGroom): FaceGroom {
  out.length = 1;
  out.lift = 0;
  out.dx = out.dy = out.dz = 0;
  if (!ops) return out;
  for (const op of ops) {
    if (op.kind !== 'brush' || op.tool === 'erase') continue;
    const d2 = (x - op.c[0]) ** 2 + (y - op.c[1]) ** 2 + (z - op.c[2]) ** 2;
    if (d2 >= op.r * op.r) continue;
    const u = 1 - Math.sqrt(d2) / op.r, w = u * u * (3 - 2 * u);
    if (op.tool === 'length') out.length = Math.min(4, Math.max(0.05, out.length * (1 + 0.22 * op.s * w)));
    else if (op.tool === 'lift') out.lift = Math.min(1, Math.max(-1, out.lift + 0.3 * op.s * w));
    else if (op.tool === 'comb' && op.d) {
      const l = Math.hypot(op.d[0], op.d[1], op.d[2]);
      if (l > 1e-6) {
        const k = (1.2 * op.s * w) / l;
        out.dx += op.d[0] * k;
        out.dy += op.d[1] * k;
        out.dz += op.d[2] * k;
      }
    }
  }
  return out;
}

/** An edit made with the brushes or the razor: does it belong to the hair of the face (true) or to the hairstyle (false)? */
export function isFaceEdit(f: FaceConfig, op: GroomOp): boolean {
  let at: ArrayLike<number>;
  if (op.kind === 'razor') at = op.points.slice(Math.floor(op.points.length / 6) * 3);
  else if (op.kind === 'brush' && (FACE_TOOLS as readonly string[]).includes(op.tool)) at = op.c;
  else return false;
  // (Where the hair of the face grows, whatever has been shaved out of it since.)
  const s = faceHair(f.groom ? { ...f, groom: undefined } : f, at[0], at[1], at[2], emptyFaceSample());
  return s.part > 0 && s.edge > -0.6;
}

const topOut = { full: 0 };

/** Evaluate the facial hair at a point on the face (writes into out; edge ≤ −1 means none). */
export function faceHair(f: FaceConfig, x: number, y: number, z: number, out: FaceSample): FaceSample {
  out.edge = -1;
  out.length = 0;
  out.density = 0;
  out.cover = 0;
  out.stretch = 0.45;
  out.dx = 0;
  out.dy = -1;
  out.dz = 0.15;
  out.part = 0;
  if (y < -0.2 || z < -0.03 || y > 0.04) return out;
  const ax = Math.abs(x), sx = x >= 0 ? 1 : -1;
  const take = (edge: number, length: number, density: number, part: number) => {
    if (edge > out.edge) {
      out.edge = edge;
      out.length = length;
      out.density = density;
      out.cover = density * (0.35 + 0.65 * Math.min(1, length / 0.004));
      out.part = part;
      return true;
    }
    return false;
  };

  // Eyebrows: between their upper and lower edges, from the inner end to the tail.
  const b = f.brows;
  if (b.density > 0 && y > -0.01 && z > 0.04) {
    const inner = b.spacing * 0.5;
    const t = (ax - inner) / b.length;
    if (t > -0.3 && t < 1.3) {
      const tc = Math.min(1, Math.max(0, t));
      browBand(b, tc, band);
      // (The band's middle follows the tilt by the distance from the inner end, also short of it and past the tail.)
      const centre = band.centre + Math.tan(b.tilt) * (ax - inner - tc * b.length);
      const lines = sideLines(b.outline, sx);
      const top = centre + band.half + lineOffset(lines?.browTop, LINE.browTop, tc), bottom = centre - band.half + lineOffset(lines?.browBottom, LINE.browBottom, tc);
      // (Adam: the inner edge slanted or round, about the inner end's own edges; each end's fade thins the hairs)
      browBand(b, 0, band0);
      const h0 = 2 * band0.half + lineOffset(lines?.browTop, LINE.browTop, 0) - lineOffset(lines?.browBottom, LINE.browBottom, 0);
      const dIn = browInnerIn(b, ax, y - bottom, top - bottom, h0);
      const dTail = inner + b.length - ax;
      let d = Math.min(top - y, y - bottom, dIn * 0.6, dTail);
      for (let i = 0; i < b.slits; i++) d = Math.min(d, Math.abs(t - (0.78 - i * 0.14)) * b.length - 0.0011);
      if (take(d / 0.0012, b.hairLength, b.density * browFade(b, dIn, dTail), 3)) {
        // The skin shader paints the brow under its hairs itself: nothing is painted from the map.
        out.cover = 0;
        const lateral = smoothstep(0.08, 0.35, tc);
        out.stretch = 1.4;
        // Hairs stand up at the inner end and lie along the brow from there; the upper ones lean
        // down and the lower ones up, to meet along its middle. Relaxed brows are brushed up and out.
        const mid = (top + bottom) * 0.5, halfNow = Math.max(1e-4, (top - bottom) * 0.5);
        // (Adam: relaxed hairs lie sleek along the brow, the inner ones too, and meet less; brushed up is his
        // relaxed's lift, a setting of its own)
        const sleek = Math.min(1, b.relax), up = 2 * Math.min(1, b.brushUp ?? 0);
        out.dx = sx * mix(mix(0.25, 0.7, sleek), 1, lateral);
        out.dy = mix(mix(1, 0.35, sleek), -0.12, lateral) + lateral * (0.3 * (1 - 0.6 * sleek) * Math.max(-1, Math.min(1, (mid - y) / halfNow)) + 0.45 * up);
        out.dz = 0;
      }
    }
  }
  if (y > -0.03) {
    // (A razor line through a brow is a slit drawn by hand.)
    if (f.groom && out.edge > -1) out.edge = Math.min(out.edge, faceCutEdge(f.groom, x, y, z));
    return out;
  }

  // Azimuth round the face, 0 at the middle; the lips are always bare.
  const az = Math.atan2(ax, z);
  const mouthCorner = lipLine(ax);
  const lips = Math.min(L.mouthHalf + 0.0015 - ax, y - (L.lipBottom + (L.mouthY - L.lipBottom) * smoothstep(0.012, L.mouthHalf, ax)), mouthCorner - y);

  // Moustache: between its upper and lower edges, out to its tips.
  const m = f.moustache;
  if (m.length > 0 && z > 0.04) {
    const half = moustacheHalf(m);
    const lines = sideLines(m.outline, sx);
    const offT = lineOffset(lines?.top, LINE.top, ax / half), offB = lineOffset(lines?.bottom, LINE.bottom, ax / half);
    const rise = tipRise(m, ax, half);
    const top = moustacheTop(m, ax, half, topOut) + offT;
    const bottom = mouthCorner + 0.0006 + m.lift + rise + offB;
    let d = Math.min(top - y, y - bottom, half - ax);
    if (m.droop > 0) {
      // The ends carry on down beside the mouth.
      const bar = Math.min(ax - barInner, barOuter(m) - ax, topOut.full + offT - y, y - (L.mouthY - m.droop + offB));
      d = Math.max(d, bar);
    }
    if (m.gap > 0) d = Math.min(d, ax - m.gap);
    if (take(d / 0.0015, m.length, m.density, 2)) {
      out.stretch = 1.0;
      // Out and down from the middle of the lip; ends that turn up carry their hair up with them.
      const up = m.curl > 0 ? smoothstep(L.mouthHalf * 0.6, half, ax) * Math.min(1, m.curl / 0.008) : 0;
      // Combed down, it hangs straight over the lip instead.
      const down = m.down * (1 - up);
      out.dx = sx * mix(mix(0.75, 1, up), 0.08, down);
      out.dy = mix(mix(-0.65, 0.55, up), -1, down);
      out.dz = mix(0.1, 0.28, down);
    }
  }

  // Beard.
  const bd = f.beard;
  if (bd.length > 0) {
    const ears = activeScalp();
    const soft = Math.max(0.0008, bd.softness);
    const lines = sideLines(bd.outline, sx);
    // Neckline: a U from the jaw's angles down to a point under the chin, measured by the
    // angle round the neck from the chin (0) to the jaw's angle (~1.75).
    const neck = y - (neckBase(bd, az) + lineOffset(lines?.neck, LINE.neck, az));
    const chinW = 1 - smoothstep(0.45, 1.3, az);
    // A neck taper: the hair grows to its length over a height above the neckline.
    const neckK = bd.neckFade > 0 ? mix(0.12, 1, smoothstep(0, bd.neckFade, neck)) : 1;
    const length = bd.length * mix(bd.sides, 1, chinW) * neckK;
    // Hair cut down nearly to the skin is thin as well as short.
    const thin = (len: number) => mix(0.45, 1, smoothstep(0.0002, 0.0018, len));
    // A beard that has not filled in: thin and bare patches, most of all high on the cheeks.
    let grown = 1;
    if (bd.patchy > 0) {
      const n = 0.65 * noise3(x * 105, y * 105, z * 105, 31) + 0.35 * noise3(x * 260, y * 260, z * 260, 57);
      const weak = 0.45 + 0.55 * smoothstep(-0.1, -0.065, y) * smoothstep(0.3, 0.75, az);
      grown = 1 - Math.min(1, bd.patchy * 1.25 * weak) * smoothstep(-0.3, 0.2, n);
    }
    let any = false;
    if (bd.cheeks > 0) {
      const cheek = cheekBase(bd, az) + lineOffset(lines?.cheek, LINE.cheek, az);
      // In front it stops at the mouth; below the mouth it runs on into the chin beard, if there is one.
      const front = y < L.lipBottom - 0.004 ? (bd.chin > 0 ? 1 : ax - bd.chinWidth) : ax - (L.mouthHalf + 0.002);
      // Behind, it stops at the ear, and below the ear at the back edge of the jaw.
      const back = Math.min(z - (ears.ears.z + ears.ears.depth * 0.2), (1.8 - az) * 0.06, (mix(0.42, 1.9, bd.reach) - az) * 0.08);
      const d = Math.min(cheek - y, front, back, neck);
      // A fade: from `fadeTo` at the cheek line down to the full length.
      const len = bd.fade > 0 ? mix(Math.min(bd.fadeTo, length), length, smoothstep(0, bd.fade, cheek - y)) : length;
      any = take(d / soft, len, bd.density * bd.cheeks * grown * thin(len), 1) || any;
    }
    if (bd.chin > 0) {
      const d = Math.min(L.lipBottom - 0.0035 - y, bd.chinWidth + 0.004 * smoothstep(-0.095, -0.12, y) - ax, neck, z - 0.0);
      any = take(d / soft, bd.length * neckK, bd.density * bd.chin * mix(1, grown, 0.5) * thin(bd.length * neckK), 1) || any;
    }
    if (bd.soulPatch > 0) {
      const r = Math.hypot(ax / 0.0065, (y - (L.lipBottom - 0.0055)) / 0.0055);
      const d = (1 - r) * 0.0055;
      if (z > 0.05) any = take(d / Math.min(soft, 0.0015), bd.length * 0.8, bd.density * bd.soulPatch, 1) || any;
    }
    if (any) {
      out.stretch = 0.6;
      out.dx = sx * 0.12;
      out.dy = -1;
      out.dz = 0.2;
    }
  }
  // Razor lines and patches shaved with the erase brush.
  if (f.groom && out.edge > -1) out.edge = Math.min(out.edge, faceCutEdge(f.groom, x, y, z));
  // Nothing grows on the lips, or on the ears.
  if (lips > -0.003 && out.edge > -1) out.edge = Math.min(out.edge, -lips / 0.0012 - 0.2);
  if (out.edge > -1 && ax > 0.04) {
    const clear = earClearance(x, y, z, 0.002);
    if (clear < 1) out.edge = Math.min(out.edge, clear * 1.2 - 0.2);
  }
  return out;
}

export function emptyFaceSample(): FaceSample {
  return { edge: -1, length: 0, density: 0, cover: 0, stretch: 0.45, dx: 0, dy: -1, dz: 0.15, part: 0 };
}

/** One eyelash: where it grows, the way it leaves the lid, how long it is. */
export interface LashRoot {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  length: number;
  lower: boolean;
}

/**
 * The eyelashes of both eyes: a few rows along each lid's margin, fanning from the inner
 * corner to the outer, longest in the middle. The same lashes every time for the same settings.
 */
export function lashRoots(l: LashParams): LashRoot[] {
  const out: LashRoot[] = [];
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const row = (pts: ReadonlyArray<readonly [number, number, number]>, length: number, lower: boolean) => {
    if (!(length > 0) || !(l.density > 0)) return;
    const at: number[] = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    const total = at[at.length - 1];
    const n = Math.round(total * 1000 * (lower ? 3 : 5.5) * l.density);
    for (const side of [1, -1]) {
      for (let k = 0; k < n; k++) {
        const d = ((k + rnd()) / n) * total, t = d / total;
        let i = 1;
        while (i < pts.length - 1 && at[i] < d) i++;
        const u = (d - at[i - 1]) / Math.max(1e-9, at[i] - at[i - 1]);
        const back = rnd();
        // Out from the lid and a little down, turning from the nose side to the temple side along the lid.
        let dx = mix(-0.25, 0.75, t) + (rnd() - 0.5) * 0.3, dy = (lower ? -0.7 : -0.3) + (rnd() - 0.5) * 0.2;
        const n3 = Math.hypot(dx, dy, 1);
        dx /= n3;
        dy /= n3;
        out.push({
          x: side * mix(pts[i - 1][0], pts[i][0], u),
          y: mix(pts[i - 1][1], pts[i][1], u) + (lower ? -1 : 1) * back * 0.0004,
          z: mix(pts[i - 1][2], pts[i][2], u) + 0.0002 - back * 0.0002,
          dx: side * dx, dy, dz: 1 / n3,
          length: length * (0.5 + 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.88 + 0.08))), 0.7)),
          lower,
        });
      }
    }
  };
  row(L.upperLid, l.length, false);
  row(L.lowerLid, l.lower, true);
  return out;
}

/** True if the face has any hair drawn strand by strand: a beard, a moustache, or eyebrows with hairs of their own. */
export function hasFacialHair(f: FaceConfig): boolean {
  return f.beard.length > 0 || f.moustache.length > 0 || (f.brows.density > 0 && f.brows.hairLength > 0);
}
