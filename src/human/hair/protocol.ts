// The hair worker's messages (grow.ts) and what it hands back: a style grown by Clay's hair system on the hair's head
// (head.ts), everything in his head space; fit.ts carries it onto a character.
import type { FaceConfig } from '../../hair/vendor/head/face';
import type { StyleSettings } from '../../hair/vendor/hair/settings';
import type { GroomOp } from '../../hair/vendor/hair/groom';
import type { HairColor } from '../../hair/vendor/hair/style';
import type { EarPlacement, HairlineKnot, HairlineShape, SideburnShape } from '../../hair/vendor/head/scalp';
import type { Binding, CardRest, ShellGarment } from './fit';
import type { HatVolume } from './hat';

/** which kinds of hair are grown and drawn (his HairParts) */
export interface HairShow { hair: boolean; sideburns: boolean; beard: boolean; moustache: boolean; brows: boolean }

/** his hairline sliders, as a hairline in the DNA keeps them */
export type HairlineSliders = Partial<Pick<HairlineShape, 'forehead' | 'temples' | 'peak' | 'nape' | 'softness' | 'irregular'>>;
/** a hairline of the character's own, saved (HairPanel's Hairline tab, "Save as custom"): his points (`left`: the other
 *  side's, when the two are not mirrored) and his sliders */
export type HairlineOwn = { knots: HairlineKnot[]; left?: HairlineKnot[] } & HairlineSliders;
/** the hairline in the DNA (the hair's extra `hairline`): a preset (his, or 'custom': the character's own, `custom`),
 *  his sliders over it, and its points where they were moved on the head (his knots, and `left` as in his shape); the
 *  saved own one is kept whatever is picked */
export type HairlineDna = { preset?: string; knots?: HairlineKnot[]; left?: HairlineKnot[]; custom?: HairlineOwn } & HairlineSliders;

/** the scalp's own (his ScalpConfig, per character): the hairline (one of his presets and his sliders over it), the
 *  ears' clear zone (his sizes, and its place moved from the hair head's own ears: dy, dz), the sideburns (his shape) */
export interface HairScalp {
  hairline?: HairlineDna;
  ears?: Partial<Pick<EarPlacement, 'height' | 'depth' | 'tilt'>> & { dy?: number; dz?: number };
  sideburns?: Partial<SideburnShape>;
}

export interface GrowRequest {
  type: 'grow';
  id: number;
  /** his style's id (none: no hair on the head, the face's alone) */
  style: string | null;
  settings: StyleSettings;
  edits: GroomOp[];
  face: FaceConfig;
  show: HairShow;
  /** the hairline, the ears' zone and the sideburns (none: his defaults on the hair's head) */
  scalp?: HairScalp;
  /** his level of detail for the cards (0 the finest) */
  lod: number;
  /** short hair as strands (near) or as the cards that stand in for them (far, a game's) */
  as: 'strands' | 'cards';
  /** the beard's, the moustache's and the sideburns' stand-in cards with the head's (where the face's strands are not
   *  drawn, lod.ts); the brows' and the lashes' never: they are strands or the skin's paint */
  faceCards?: boolean;
  /** the most it may cost (none: as his system grows it) */
  most?: HairMost;
}
/** what a level's hair may cost (Kobina, 20 Dec 2026: 60,000 triangles a full human at LOD 1; lod.ts HAIR_AT) */
export interface HairMost {
  /** the head's cards, triangles (a style over it is grown a level coarser first, `coarsest` at most) */
  cards: number;
  coarsest: number;
  /** strands: the head's short hair, then his STRAND_PARTS: beard, moustache, brows, sideburns, upper and lower lashes */
  strands: readonly number[];
  segments: number;
  /** the most a strand is widened for those left out */
  wider: number;
}
/** the hair placed in the worker (a crowd's person, place.ts): what it is placed on, each given when it changes: the
 *  character's render positions (its rest's: a crowd's poses carry the hair with the head), the clothes worn at rest,
 *  the hat's inside. Placed at once on the style grown last, and on each grown after */
export interface PlaceRequest { type: 'place'; seq: number; pos?: Float32Array; clothes?: ShellGarment[] | null; hat?: HatVolume | null }
/** `place`: the worker keeps each style's binding and places it (PlaceRequest) */
/** (init's `ts`: the worker binds by fit.ts, not its Rust port (wasm/accra-hair), for the A/B; a pooled worker takes
 *  its first init's) */
/** (init's `keep`: the bytes of grows the worker keeps to answer a request asked again (grow.ts growCached; 0 none);
 *  `keepCheck`: each answered so grown again too and the two compared, counted in Grown.keep, for the proof) */
export type HairRequest = { type: 'init'; root: string; place?: boolean; ts?: boolean; keep?: number; keepCheck?: boolean } | GrowRequest | PlaceRequest
  /** a pooled worker's person gone (Adam's pool, 13 Dec 2026: its slot let go) */
  | { type: 'drop' };

/** a set of roots placed (aBRoot and aBRot, 4 a root) and its sphere as bound (StrandMesh.bound: x, y, z, r) */
export interface PlacedSet { root: Float32Array; rot: Float32Array; sphere: [number, number, number, number] | null }
/** a placing made in the worker (place.ts placeHair on the style `id`): what the stage draws, as runtime.ts fit leaves it */
export interface HairPlaced {
  id: number; seq: number;
  bScale: number;
  strands: PlacedSet | null; face: PlacedSet | null;
  /** the cards placed (position, hN, hT) and their sphere (three's, and the swing's reach) */
  cards: { pos: Float32Array; nrm: Int8Array; tan: Int8Array; sphere: [number, number, number, number] } | null;
  rest: { rested: number; clothesMs: number; clothesTris: number } | null;
  hat: { hidden: number; inside: number; pressed: number } | null;
  ms: number;
}

/** a style's cards (his card mesh at the level, the stand-ins asked for, an afro's body): Clay's street pack's vertex
 *  (src/hair/slots.ts HAIR_VERTEX), in his head space. nrm.w: 0 a card, 1 short hair standing in for strands, 2 a
 *  clump of coils on an afro's coat, 3 an afro's body */
export interface GrownCards {
  pos: Float32Array; nrm: Int8Array; tan: Int8Array; uv: Uint16Array; data: Uint8Array;
  index: Uint32Array;
  /** gravity (his cards' swing, hair/cards.ts): per vertex the arm the strand's line swings on and its share of the
   *  turn (free, and held up by the head), where the vertex rides on that line, how far it rests on the shoulders;
   *  zero for the stand-ins and an afro's body (they do not swing) */
  swing: Int16Array; held: Int16Array; ride: Int16Array; rest8: Uint8Array;
  cards: number; standIns: number; body: number;
  /** the vertices hanging near the skin below the head, bound to it to rest on any body (fit.ts restCards) */
  rest: CardRest | null;
}

/** one set of his strands (render/strandMaterial.ts's instance attributes), in his head space */
export interface GrownStrands {
  count: number;
  root: Float32Array; nrm: Float32Array; comb: Float32Array; rnd: Float32Array; map: Float32Array;
  /** the head's short hair: drawn in to a braid (>0) or root hair under longer (<0) */
  gather?: Float32Array;
  /** the face's: length, a brush's lift, where the tip is drawn to */
  len?: Float32Array; lift?: Float32Array; pull?: Float32Array;
  /** segments along a strand at full detail */
  segments: number;
  /** each root on hm08's triangles (fit.ts): where it grows on any character */
  bind: Binding;
  /** the material's numbers (uniform name -> value: numbers, or Vector4 lists as flat arrays) */
  uniforms: Record<string, number | number[]>;
}

export interface Grown {
  id: number;
  style: { id: string; name: string; roughness: number; softness: number; color: HairColor; hold: number } | null;
  cards: GrownCards | null;
  strands: GrownStrands | null;
  face: GrownStrands | null;
  /** his scalp map (render/scalpMap.ts): six faces of size² RGBA8 (edge, shell length, coverage, density), looked up
   *  by direction from `centre`. `faces` empty: the map is the one this worker sent last (the page keeps it) */
  scalp: { size: number; faces: Uint8Array; centre: [number, number, number]; edgeNoise: number };
  /** his coat's numbers for the style (render/HairSystem.ts applyStyle), which his strands and the skin's paint read: how
   *  far short hair lies along its combing, the 360 waves' ripples, the crown they run out from (his head space) */
  shell: { lean: number; waves: number; crown: [number, number, number] };
  /** the skin's paint, per hm08 vertex (the base mesh's): the combing direction (xyz) and (stretch, coverage, part, length) */
  comb: Float32Array; edit: Float32Array;
  /** the brows the skin draws hair by hair (his head material's uBrowA, uBrowB, uBrowY, uBrowRelax; the override's
   *  uBrowC: the inner edge's slant and roundness, the inner and outer fades, uBrowH: the inner end's height, uBrowUp:
   *  brushed up, 0..2) */
  brows: { a: number[]; b: number[]; c: number[]; h: number; y: number; relax: number; up: number };
  ms: number;
  /** placed in the worker (PlaceRequest): the cards' nearest anchors (runtime.ts's drag), and the style placed on what
   *  it was last given (null: nothing given yet) */
  near?: { at: Uint32Array; w: Float32Array } | null;
  placed?: HairPlaced | null;
  /** the worker's kept grows (grow.ts growCached): requests answered by a copy, grown, the ms spent answering them all
   *  (grown or copied; the check's grows again not counted), the copies' bytes and count, and
   *  (keepCheck) the answers grown again that came out different */
  keep?: { worker: number; hits: number; misses: number; ms: number; bytes: number; n: number; checked: number; bad: number; badWhat: string };
}

export type HairReply = { type: 'ready' } | { type: 'grown'; grown: Grown } | { type: 'placed'; seq: number; placed: HairPlaced | null } | { type: 'error'; id: number; message: string };
