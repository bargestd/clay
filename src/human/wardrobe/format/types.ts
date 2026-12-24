// The Wardrobe's data types (PROMPT §5 and §6; A1). Pure: no three, no Clay. The manifest is JSON (manifest.ts
// validates and migrates it), a level's buffers are HGLD v1 (lod.ts; wardrobe/format.rs writes and reads the same
// bytes), and the registries (bands, layers, categories, fit templates) are data in registry.json.

import type { BodyRegion, LandmarkName } from '../../contract';

export type AgeBand = 'infant' | 'child' | 'teen' | 'adult';
export type Category =
  | 'top.longSleeve' | 'top.shortSleeve' | 'top.sleeveless'
  | 'bottom.shorts' | 'bottom.trousers'
  | 'headwear.hat' | 'eyewear' | 'footwear'
  // Bespoke D9 (ADR-0029): the base layer's own (bras, bikinis, briefs), the skirt, and the two that fill both the top
  // slot and the bottom slot
  | 'base.top' | 'base.bottom' | 'bottom.skirt' | 'dress' | 'onepiece';
/** Bespoke D3: who a garment is for (registry.json lines). The fit is the same for every line */
export type GarmentLine = 'unisex' | 'women' | 'men' | 'toddler';
export type LayerSlot = 'base' | 'inner' | 'mid' | 'outer' | 'head' | 'face' | 'feet';
export type FitTemplate = 'skinTight' | 'fitted' | 'regular' | 'loose';
/** the body's levels a garment has buffers for (Adam §11.1): the editor's, then the street's four */
export type GarmentLevel = 'editor' | 'close' | 'near' | 'middle' | 'far';
export type RGB = [number, number, number];
/** the people program's colour classes a tint slot can take (W15) */
export type TintClass = 'TOP' | 'BOTTOM' | 'SHOES' | 'OUTER' | 'ACC' | 'DARK' | 'WHITE' | 'SOLE' | 'GOLD';

export const AGE_BANDS: readonly AgeBand[] = ['infant', 'child', 'teen', 'adult'];
export const CATEGORIES: readonly Category[] = [
  'top.longSleeve', 'top.shortSleeve', 'top.sleeveless', 'bottom.shorts', 'bottom.trousers', 'headwear.hat', 'eyewear', 'footwear',
  'base.top', 'base.bottom', 'bottom.skirt', 'dress', 'onepiece',
];
export const GARMENT_LINES: readonly GarmentLine[] = ['unisex', 'women', 'men', 'toddler'];
export const LAYER_SLOTS: readonly LayerSlot[] = ['base', 'inner', 'mid', 'outer', 'head', 'face', 'feet'];
export const FIT_TEMPLATES: readonly FitTemplate[] = ['skinTight', 'fitted', 'regular', 'loose'];
export const GARMENT_LEVELS: readonly GarmentLevel[] = ['editor', 'close', 'near', 'middle', 'far'];

/** a garment's material: its tint slot (W15) or none, its textures by file in the garment's folder, and its tiling
 *  (real-scale UVs: metres a UV unit, so 1 is 1 m, authoring guide §11) */
export interface GarmentMaterial {
  name: string;
  /** the tint slot this material takes (tintSlots' name), or none: it is drawn as authored */
  tint?: string;
  baseColor: RGB;
  map?: string;
  normalMap?: string;
  roughnessMap?: string;
  roughness?: number;
  /** metres a UV unit (1 for real-scale UVs) */
  uvScale?: number;
  /** Bespoke P3.3: the shared fabric library's entry it is drawn in (public/data/v1/npc/fabrics/<name>/: diff, nor and
   *  rough jpgs; the colour map greyed, the tint giving the colour, unless the name ends `.colour`), and the size in
   *  metres one tile of it covers, and `scale` when the recipe draws it finer or coarser than the library's tile (a
   *  polo's piqué is the waffle's weave at a quarter, Make's fabric scale); the editor's alone (the street draws none) */
  /** its fabric: a library name, the metres a tile covers, the recipe's scale, and (in its own colours) its palette's colours as
   *  changed, in the palette's order (the editor's recolour.ts) */
  fabric?: { name: string; tileM: [number, number]; scale?: number; colours?: RGB[] };
  /** a `*_rigid` material: its triangles' components are rigid groups (W6) */
  rigid?: boolean;
}

export interface GarmentManifest {
  schemaVersion: number;
  id: string; name: string; version: string;
  category: Category;
  layer: LayerSlot;
  ageBands: AgeBand[];
  fitTemplate: FitTemplate;
  /** the reference it was made on: its band, and its sex when not the band's reference's 0.5 (Bespoke D5: a women's
   *  garment is cut on the sex-0 reference, a men's on the sex-1) */
  authoredOn: { band: AgeBand; bodyBundleVersion: string; sex?: number;
    /** the body's own DNA when it was made on a wearer, not on a reference (the editor's Make section: made on the
     *  character it is shown on, so the fit starts from that body) */
    dna?: string };
  /** Bespoke D3: who it is for; none for a garment that is not a line's (the artists', the fixtures) */
  line?: GarmentLine;
  /** the ages it is worn at, when it is made for some only (W11 since 7 Dec 2026; over its line's). None: any age wears
   *  it, fitted to the body (Kobina: "unless a piece of clothing has age range set, any human at any age should be able
   *  to wear it. resized to fit their body size") */
  ages?: AgeRange;
  /** Bespoke D8: the recipe it was made from (its block and parameters decide whether it is adult-only, D4) */
  recipe?: RecipeRef;
  options: { tuckable?: boolean; defaultTucked?: boolean };
  /** footwear, metres */
  heel?: { heelHeight: number; ballSoleThickness: number; toeStiffness: number };
  /** eyewear, vertex ids at the editor level */
  eyewear?: { bridgeAnchor: number; hingeL: number; hingeR: number; templeTipL: number; templeTipR: number };
  /** id 1..255 (0 is the deformable cloth), in rigidGroup's numbering */
  rigidGroups: { id: number; name: string; mode: 'rigid' | 'rigidScaled' }[];
  /** at the editor level */
  openings: { name: string; loopVertexIds: number[]; landmark: string }[];
  /** each slot takes one of the street's colour classes (registry.json tintClasses; W15): the street's palettes colour
   *  it by its class, and a print belongs to a traditional garment's own material, never to a slot (ADR-0015) */
  tintSlots: { name: string; materialIndex: number; class: TintClass; default: RGB }[];
  materials: GarmentMaterial[];
  simulation: 'none';
  /** one per level, editor first; `groups` the level's triangles by material (the importer sorts them so: `first` and
   *  `count` in triangles, one draw each; ADR-0024), none: all of it the first material; `openings` a coarser level's
   *  own, in its render vertices (levelOpenings; read them by openingsAt) */
  lods: { level: GarmentLevel; file: string; vertexCount: number; triangleCount: number; groups?: { material: number; first: number; count: number }[]; openings?: GarmentManifest['openings'];
    /** the two-scale detail's strength this level is bound at (WardrobeGarment.set_detail; the fit template's own
     *  when none): Kobina's remeshed levels are bound at 0, their cloth itself to the cage (a level of a few hundred
     *  triangles has no folds, and its smoothed self stood off it by centimetres, which the fit turned on other bodies) */
    detail?: number;
    /** a street level made again by Kobina's remesh from the editor level (tools/human/wardrobe/remesh_levels.mjs, 14 Dec
     *  2026): the level as it was, its file kept beside the new one for the street's ?remesh=0, until the A/B is
     *  judged */
    was?: { file: string; vertexCount: number; triangleCount: number; groups?: { material: number; first: number; count: number }[]; openings?: GarmentManifest['openings'] } }[];
  license: { source: string; licence: string; author: string; url?: string };
  /** Bespoke P3.3: the editor level's detail (bespoke/look.ts), an RGBA atlas of its outer surfaces' UV islands */
  detail?: GarmentDetail;
}

/** a level's openings, in that level's own render vertices: the editor's are the manifest's, a coarser level's its own
 *  (`lods[k].openings`, the importer's levelOpenings). A coarser level numbers its vertices its own way: read through
 *  the editor's numbering, every level past it took its waist and hems at vertices anywhere on the garment, and the
 *  waistband's weights and the live cloth's pins with them (a ring round the right shin skinned to the pelvis: Kobina,
 *  7 Dec 2026, "the shorts and trousers' right legs get messed up completely"). A level packed without its own has none */
export function openingsAt(m: GarmentManifest, level: number | GarmentLevel = 0): GarmentManifest['openings'] {
  const name = typeof level === 'number' ? GARMENT_LEVELS[level] : level;
  if (!name || name === 'editor') return m.openings;
  return m.lods.find((l) => l.level === name)?.openings ?? [];
}

/** the two-scale detail's strength a level is bound at (its entry's `detail`: Kobina's remeshed street levels, 0), none
 *  for the fit template's own */
export function detailAt(m: GarmentManifest, level: number | GarmentLevel = 0): number | undefined {
  const name = typeof level === 'number' ? GARMENT_LEVELS[level] : level;
  return m.lods.find((l) => l.level === name)?.detail;
}

/** Bespoke P3.3 (look.ts): R the seams (under ½ a groove's shadow, over ½ a thread's cover), G and B the folds' normal
 *  slopes along u and v (½ flat, 0 and 1 a slope of ∓2), A the fold region ((index + 1) × 24). An island's UV (u less 3 m an island) is at texel
 *  `(uv - island.uv) × pxPerM + island.at`; each region's rings are boxes on the UVs whose bend the view measures */
export interface GarmentDetail {
  file: string;
  size: [number, number];
  pxPerM: number;
  islands: { island: number; uv: [number, number]; at: [number, number] }[];
  regions: { name: string; kind: 'elbow' | 'knee' | 'crotch' | 'waist' | 'hem'; rings: [number, number, number, number][][] }[];
  /** the topstitching's colour where it is not the cloth's own (denim's gold) */
  thread?: RGB;
  /** the atlas's right half is the topstitching (bespoke/look.ts): `size`'s width is both halves' */
  stitches?: boolean;
}

/** what a manifest keeps of its recipe: enough to make it again and to read its shape (src/human/wardrobe/bespoke) */
export interface RecipeRef { schema: number; block: string; params: Record<string, string | number | boolean>; [k: string]: unknown }

/** a level's buffers, as HGLD v1 holds them (lod.ts). The binding is quantised so it fits §13.1's 64 bytes a vertex
 *  (62 at K = 4, ADR-0018): cage triangles as u16, barycentrics as unorm16 (alpha, beta; gamma = 1 - alpha - beta),
 *  offsets as i16 times `offsetScale` metres (o1, o2 in the anchor triangle's plane, along e1 and e2; o3 a height along
 *  the cage's vertex normals blended at the anchor's point, or along the triangle's normal where the authoring cage
 *  folds sharply there: ADR-0024), anchor weights as unorm16 (they sum to
 *  65535 and are renormalised when read), and the detail (§7.3) in the smoothed surface's frame as i16 times
 *  `detailScale` metres. Every array is a view on one ArrayBuffer, so the whole level is one transferable. */
export interface GarmentLod {
  level: number;
  /** K, the anchors a vertex */
  anchors: number;
  influences: number;
  /** 0: the full rig's bones (rig.json `bones`), 1: the street rig's (rig.json `street.bones`) */
  skeleton: number;
  vertices: number;
  triangles: number;
  cageVertices: number;
  cageTriangles: number;
  bodyTriangles: number;
  offsetScale: number;
  detailScale: number;
  /** the base mesh's check (contract.json base.check): a level is refused on another body bundle (I3) */
  bodyCheck: number;
  flags: number;
  /** the manifest's rigid group count (no vertex's group is above it) */
  rigidGroups: number;
  positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array;
  binding: {
    cageTri: Uint16Array;
    bary: Uint16Array;
    localOffset: Int16Array;
    anchorWeight: Uint16Array;
    detail: Int16Array;
  };
  skin: { boneIndex: Uint16Array; boneWeight: Float32Array };
  /** per vertex, 0 the deformable cloth, else a rigid group's id */
  rigidGroup: Uint8Array;
  /** cage-topology order (the body cage's vertices), on the authoring body */
  innerCage: Float32Array; outerCage: Float32Array;
  /** a bit per body triangle at the matching body level: set where the garment hides it; or with
   *  HGLD_FLAG_HIDE_VERTICES a bit per base vertex covered (lod.ts) */
  bodyHideMask: Uint32Array;
  /** the reference body's correctives (bodyCorrectiveId the body key), and a made garment's own (ADR-0030: the id's
   *  top bit set over the key), which a fit on another body adds to the body's carried across */
  correctives: { bodyCorrectiveId: number; vertexIds: Uint32Array; deltas: Float32Array }[];
}

/** the binding decoded to floats (what §6's interface names), for tools and checks; the fit reads the quantised one */
export interface GarmentBinding {
  cageTri: Uint32Array; bary: Float32Array; localOffset: Float32Array; anchorWeight: Float32Array; detail: Float32Array;
}

// ---- §5's body contract additions

/** the body cage (HCAG v1, tools/human/wardrobe/cage.py): every cage vertex is a base vertex, so a body's cage is its
 *  bake gathered there; each base vertex maps to its closest cage triangle on the rest body */
export interface BodyCage {
  /** the base vertex each cage vertex is */
  vertex: Uint16Array;
  /** counter-clockwise from the front */
  triangles: Uint16Array;
  /** a cage triangle per base vertex, and its barycentrics on the triangle's first two corners (0..1) */
  mapTri: Uint16Array; mapA: Float32Array; mapB: Float32Array;
  /** BODY_REGIONS' index, a cage triangle */
  region: Uint8Array;
  baseCheck: number;
}

/** the reference body of an age band (W1): its DNA, as wardrobe_bodies.rs and export_refs.mjs bake it */
export interface ReferenceBody { band: AgeBand; age: number; dna: { schemaVersion: 1; body: { age: number; sex: number } } }

/** §5's bake: what the fit reads for one body at one level (worker-safe, transferable) */
export interface BodyBake {
  level: GarmentLevel;
  positions: Float32Array; normals: Float32Array; tangents?: Float32Array;
  cagePositions: Float32Array;
  landmarkPositions: Float32Array;
  /** the skeleton's bind (inverse bind matrices, 16 a bone, column-major) */
  skeletonBind?: Float32Array;
}

// ---- the registries (registry.json)

/** an opening: its centre the landmarks' weighted mean (`at`), and the segment between two such mixes (`axis`) that
 *  passes through it, a limb's or the torso's line (Phase G's matching, ADR-0023) */
export interface OpeningSpec { name: string; at: [LandmarkName, number][]; axis: [[LandmarkName, number][], [LandmarkName, number][]] }
export interface SkinZone { regions: BodyRegion[]; allow: string[]; near?: { at: LandmarkName; radius: number; allow: string[] } }
export interface CategorySpec {
  part: string;
  /** the parts it takes in its slot when not just its own (Bespoke D9: a dress and a onepiece fill the top and the
   *  bottom) */
  fills?: string[];
  /** Bespoke D2: cloth that hangs from a support ring and doesn't follow the legs (the skirt, a dress's skirt) */
  hang?: boolean;
  layer: LayerSlot;
  fit: 'wrap' | 'landmark';
  budget: number;
  tuckable: boolean;
  binds: BodyRegion[];
  openings: OpeningSpec[];
  rigid: string[];
  rigidMode?: Record<string, 'rigid' | 'rigidScaled'>;
  /** rigid groups the fit's push-out leaves where the binding puts them (G3: a shoe's sole and heel are what the foot
   *  stands on; the foot inside them is hidden, not the sole pushed off it) */
  anchored?: string[];
  /** body regions the push-out does not hold the garment's vertices bound to them off the skin (G3: a shoe's toe box:
   *  worn on a pitched foot the street's toes go down through it, hidden, and the editor's toe joint lays them in it) */
  pushIgnore?: BodyRegion[];
  sides?: boolean;
  /** the band of cloth within `width` (m, over the cloth) of an opening takes only these bones (G2: a waistband
   *  stays on the pelvis when the legs move) */
  waistband?: { opening: string; width: number; allow: string[] };
  skin: { allow: string[]; zones: SkinZone[] };
  hide: { regions: BodyRegion[]; margin?: number; optional?: boolean };
}
export interface TemplateSpec {
  epsilon: number; sigma: number; radius: number; detail: number; scaleNormal: boolean; inflate: number;
  hideDistance: number; relax: number;
  /** the half-width (m) of the band about the midline where the binding takes both sides, blended (bind.rs) */
  midline?: number;
}
export interface Registry {
  version: number;
  bands: { name: AgeBand; from: number; to: number; reference: number }[];
  levels: GarmentLevel[];
  tintClasses: Record<TintClass, number>;
  layers: { stack: LayerSlot[]; attach: LayerSlot[]; maxStack: number };
  templates: Record<FitTemplate, TemplateSpec>;
  fit: {
    anchors: number; smoothIterations: number; smoothLambda: number; resolveRounds: number; rigidFalloffRings: number;
    rigidScale: [number, number]; headScale: [number, number]; strainWarn: number; strainFail: number; rigidRmsMax: number;
    penetrationRest: number; penetrationRom: number; detailEnergyMin: number;
  };
  skinTransfer: { dMax: number; thetaMax: number; influences: number; smoothPasses: number; cgTolerance: number; cgMaxIterations: number };
  hide: { rays: number; coneDeg: number; openingMargin: number };
  rigid: { materialSuffix: string; maxComponentVertices: number; maxComponentFraction: number };
  correctives: { dropBelow: number };
  lines: Record<GarmentLine, LineSpec>;
  adultOnly: AdultOnlySpec;
  categories: Record<Category, CategorySpec>;
}
/** an age range, years, half-open (from ≤ age < to); a side left out is open (from 0, to any age) */
export interface AgeRange { from?: number; to?: number }
/** a line's garments: the bands they are made and packed for, the ages they are worn at when the line gives them (the
 *  toddler line's under 3), its wearers' sex range (half-open: from ≤ sex < below) */
export interface LineSpec {
  bands: AgeBand[]; ages?: AgeRange; sexFrom?: number; sexBelow?: number;
  /** the sex its reference is cut for (ADR-0035): the QA's bodies, the street's wearers; outside it the editor makes the
   *  garment again on the wearer */
  cutFor?: { sexFrom?: number; sexBelow?: number };
}
/** Bespoke D4: the shapes that make a garment adult-only */
export interface AdultOnlySpec {
  categories: Category[];
  shapes: { name: string; blocks: string[]; param?: string; is?: string[] }[];
  slit: { name: string; blocks: string[]; side: string; height: string; length: string; above: number };
  drop: Record<string, number>;
  lengths: Record<string, string>;
}
