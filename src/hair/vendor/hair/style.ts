import type { ScalpPoint } from '../head/scalp';
import type { StripTag } from './atlas';
import type { MassBall, MassParams } from './mass';
import type { SectionSample } from './sections';
import type { FadeParams, GuideCurl, OriginParams, PartParams, SectionParams, ShapeParams, ShellLook, TextureParams } from './settings';

export type Vec3 = [number, number, number];

/**
 * One layer of cards. Styles stack a dense base layer near the scalp, mid layers
 * that carry the shape, and sparse outer layers for breakup and silhouette.
 */
export interface CardLayer {
  name: string;
  /** Roots per cm² of full-density scalp at LOD0. */
  density: number;
  /** Card width at the root, metres. */
  width: number;
  /** Height of the root above the scalp, metres. */
  rootHeight: number;
  /** Multiplies the style's length at the root. */
  lengthScale: number;
  /** Random length variation, fraction. */
  lengthJitter: number;
  /** Atlas strip tags the layer picks from (all tags must match). */
  strips: StripTag[][];
  /** Extra randomness in growth direction for this layer (radians). */
  scatter: number;
  /** Random twist of the card about its own axis (radians, at the tip). */
  twist: number;
  /** Multiplies the style's lift for this layer (outer layers stand off more). */
  liftScale: number;
  /** Lowest LOD that still draws this layer (0 = LOD0 only, 3 = every LOD). */
  maxLod: number;
  /** Strips carrying any of these tags are never picked (e.g. no spiky tips on a sleek style). */
  avoid?: StripTag[];
  /** Long curly hair: repeat the strip every `tile` metres along the card instead of stretching it. */
  tile?: number;
}

export interface GrowthParams {
  /** Bend towards -Y as strands grow (0 = none, 1 = strong). */
  gravity: number;
  /** Stiffness of the pull towards the target height above the head (0..1). */
  follow: number;
  /** 0..1: blend from the root direction to the direction field as strands grow. */
  fieldFollow: number;
  /** Height of full volume above the scalp (metres) where lift() = 1. */
  volume: number;
  /** Fraction of the strand over which it rises to its volume height. */
  rise: number;
  /** Most of a strand's length that can go into standing off the head (default 0.45; an afro stands on ~0.8). */
  stand?: number;
  /** Fraction of volume kept at the tip (0 = settles back onto the head, 1 = holds). */
  liftHold: number;
  /** Low-frequency waviness of the guide path and its spatial frequency (1/m). */
  wander: number;
  wanderFreq: number;
  /** Tips lift away from the head (metres at the very tip); negative tucks them in. */
  tipFlick: number;
  /** Long hair: below this height (y, m) strands leave the head and hang freely. */
  hang?: number;
  /** Blunt cuts: strands are trimmed where they first cross one of these planes. */
  cuts?: CutPlane[];
}

/**
 * A cut line: points below y + tilt·z + side·x (within zMin..zMax) are cut off.
 * tilt > 0 makes the cut lower at the back; jitter softens it (m, per strand).
 */
export interface CutPlane {
  y: number;
  tilt?: number;
  side?: number;
  zMin?: number;
  zMax?: number;
  jitter?: number;
  /** Cut what is above the line instead (a flat top). */
  above?: boolean;
}

/** A bun, knot or puff: cards wound around (or standing out from) an ellipsoid. */
export interface BunParams {
  centre: Vec3;
  radius: Vec3;
  /** Number of wraps (cards). */
  cards: number;
  /** Card layer the wraps use (index into cards.layers). */
  layer: number;
  /** 0 = wraps wound round the bun (default); 1 = a puff: cards stand out from its surface. */
  puff?: number;
}

/** A ponytail: hair gathered at a tie on the head, hanging from it as one bundle. */
export interface TailParams {
  /** Where it is tied: a point just off the head. */
  tie: Vec3;
  /** The way it leaves the tie; it falls under its own weight from there. */
  out: Vec3;
  /** Its length (m). */
  length: number;
  /** How far it carries on the way it was tied before it has given in to gravity (m). */
  carry: number;
  /** Radius of the bundle at its fullest (m); the tie gathers it to a fraction of that. */
  girth: number;
  /** Cards in it at full detail. */
  cards: number;
  /** Card layer its cards use (index into cards.layers). */
  layer: number;
}

export interface CardParams {
  layers: CardLayer[];
  /** Cross-section bend: the card centre bulges outward by bend × width. */
  bend: number;
  /** Fraction of card width lost by the tip. */
  taper: number;
  /** Target card segment length at LOD0, metres. */
  segment: number;
}

export interface ScalpParams {
  /** Painted hair on the scalp (0..1) under the cards: hides gaps and draws the fade. */
  coverage(sp: ScalpPoint): number;
  /** Shell fur length (metres) for buzzed/faded regions; 0 = no shells. */
  shellLength(sp: ScalpPoint): number;
  /** Share of follicles that carry a shell strand, 0..1 (default 1): a skin fade thins out to dots. */
  shellDensity?(sp: ScalpPoint): number;
}

/**
 * A cornrow follows the scalp front to back. Its path is described by where it
 * crosses three planes of constant x: at the front hairline, over the crown and at
 * the nape (metres, positive = character's left).
 */
export interface BraidRow {
  xFront: number;
  xCrown: number;
  xBack: number;
  /** Braid width at the start, metres. */
  width: number;
  /**
   * Rotates the slicing planes about the z axis (radians). 0 = planes of constant x
   * (rows over the top); ±π/2 = near-horizontal planes for rows along the sides.
   */
  tilt?: number;
  /** Angle range within the plane (0 = forward, π = back); found from the hairline if omitted. */
  thetaStart?: number;
  thetaEnd?: number;
}

export interface BraidParams {
  rows: BraidRow[];
  /** Length of the free tail below the nape, metres. */
  tail: number;
  /** Full weave periods per metre. */
  frequency: number;
  /** Braid thickness (height off the scalp), fraction of width. */
  thickness: number;
  /** Rows laid out by number and spacing (straight backs over the whole head) instead of listed one by one. */
  layout?: { count: number; spacing: number };
  /** The hair on the scalp drawn in to each braid: how far out from the braid it grows, as a share of the way to the part (default 1), and how wavy it is, 0..1. */
  baseLength?: number;
  baseWave?: number;
}

/** Hair on the scalp that is drawn in to a rope or a braid: which way it lies, how far it reaches. */
export interface GatherSample {
  dx: number;
  dy: number;
  dz: number;
  /** Length of the gathered hair here (m). */
  length: number;
  /** 0 on a part line, 1 away from it. */
  part: number;
  /** How far out from its braid the hair grows: 0 at the braid, 1 at the part half way to the next braid. */
  reach?: number;
  /** Root hair under longer hair (not drawn in to anything): it lies along the way the hair is combed. */
  cover?: boolean;
}

/** Locs / twists: rope-like tubes grown along guides, wrapped in a coil texture. */
export interface LocParams {
  /** Roots per cm² where the style's length() is non-zero. */
  density: number;
  /** Tube radius at the root, metres. */
  radius: number;
  /** Atlas tags for the rope surface. */
  strips: StripTag[];
  /** Random direction scatter at the root (radians). */
  scatter: number;
  /** Radians of twist over the length (default: a random 4–9). Braids and twists use more. */
  twist?: number;
  /** Fraction of the root radius kept at the tip (default 0.72). */
  taper?: number;
  /** Roots sit on a regular grid of parted sections of this size (m), as box braids do. */
  grid?: number;
}

export interface HairColor {
  /** 0 = white/blonde, 1 = black. Eumelanin concentration in the physical model. */
  melanin: number;
  /** 0..1: share of pheomelanin (red/auburn tones). */
  redness: number;
  /** 0..1: fraction of unpigmented (grey) strands. */
  grey: number;
}

export interface HairStyle {
  id: string;
  name: string;
  description: string;
  /** Which reference render the style follows, if any. */
  reference?: string;
  /** Library group in the viewer (default 'men'). */
  category?: 'men' | 'women' | 'afro-men' | 'afro-women';
  seed: number;
  /** Length at a root, metres. Roots where this is below ~4 mm get no cards. */
  length(sp: ScalpPoint): number;
  /** Growth direction field (world space; it is projected onto the scalp). Writes into out. */
  direction(sp: ScalpPoint, out: Vec3): Vec3;
  /** Volume at a root, 0..1 of growth.volume: how far the hair stands off the head. */
  lift(sp: ScalpPoint): number;
  growth: GrowthParams;
  cards: CardParams;
  scalp: ScalpParams;
  braids?: BraidParams;
  bun?: BunParams;
  /** More buns, knots or puffs (bantu knots, two puffs). */
  buns?: BunParams[];
  /** Ponytails: hair gathered at a tie and hanging from it. */
  tails?: TailParams[];
  locs?: LocParams;
  /** Clipper work on the sides and back. With it, `length` is the hair's length before clipping. */
  fade?: FadeParams;
  /** The hair's texture; inferred from the card layers when omitted. */
  texture?: Partial<TextureParams>;
  shape?: Partial<ShapeParams>;
  part?: Partial<PartParams>;
  /** How the fur shells draw very short hair. */
  shell?: Partial<ShellLook>;
  /** Coily hair that stands as a mass (afros, crops, high-tops): a lumpy body with coiling shells on it. */
  mass?: MassParams;
  /** Balls of coily hair: puffs, poms. */
  balls?: MassBall[];
  /** Ropes (locs, braids, twists) grow from parted sections of the scalp. */
  sections?: Partial<SectionParams>;
  /** Shading softness, 0 (glossy, defined highlights) .. 1 (matte and soft, as coily hair is). */
  softness?: number;
  /** Where the hair starts from on top of the head, relative to the head's own crown. */
  origin?: Partial<OriginParams>;
  /** Set by resolveStyle: height of the mass's body above the scalp at a point (m), under the shell strands. */
  massHeight?(sp: ScalpPoint): number;
  /** Set by resolveStyle: the parted section at a scalp point, and all the sections. */
  sectionAt?(x: number, y: number, z: number, out: SectionSample): SectionSample;
  sectionCells?(): Array<{ id: number; point: Vec3; corners: Vec3[] }>;
  /** Set by resolveStyle: the hair lying on the scalp that is gathered into a rope or a braid; false where there is none. */
  gatherAt?(x: number, y: number, z: number, out: GatherSample): boolean;
  /** Set by resolveStyle: the hold length of the style's loose hair (m): how long a strand can be before gravity bends it (see swing.ts). */
  holdLength?: number;
  /** Set by resolveStyle: the hold length of hair that hangs loose from a tie (a ponytail), however the rest is held (m). */
  holdLoose?: number;
  /** Set by resolveStyle: curl applied to grown guides. */
  guideCurl?: GuideCurl;
  /** Set by resolveStyle: razor lines and hard parts. Below 0.8 hair thins; at −0.2 it is gone. */
  cutEdge?(x: number, y: number, z: number): number;
  color: HairColor;
  /** Roughness of the hair fibre (0.2 = glossy product, 0.45 = dry/matte). */
  roughness: number;
  /** Follicle spacing of the fur shells, metres (larger = coarser, more visible strands). */
  shellCell?: number;
}
