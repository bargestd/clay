// Eden Tree's options (EZ-Tree's options.js, and ours) and the flat array ez.rs reads (OPT_*): one place, read by the plant playground
// (tools/veg/plants.ts, through tools/veg/plantopts.ts), by the game's bake (tools/veg/treebake.mjs, Node strips the types) and by the trees
// of somebody's own in a project (src/veg/own.ts), so the tree the maker shows is the tree the game gets.
export type PerLevel = Record<string, number>;
export type TreeOpts = Omit<Opts, 'bark' | 'leaves'> & { bark: Omit<Opts['bark'], 'type' | 'tint'>; leaves: Omit<Opts['leaves'], 'type' | 'tint'> };
export interface Opts {
  seed: number; type: 'deciduous' | 'evergreen';
  bark: { type: string; set?: string; tint: number; flatShading: boolean; textured: boolean; textureScale: { x: number; y: number } };
  branch: { levels: number; angle: PerLevel; children: PerLevel; force: { direction: { x: number; y: number; z: number }; strength: number };
    gnarliness: PerLevel; length: PerLevel; radius: PerLevel; sections: PerLevel; segments: PerLevel; start: PerLevel; taper: PerLevel; twist: PerLevel };
  leaves: { type: string; set?: string; tint: number; billboard: 'single' | 'double'; angle: number; count: number; start: number; size: number; sizeVariance: number; alphaTest: number; roundedNormals?: boolean;
    /** a second picture (a flowering or coloured twig, Kobina 11 Dec 2026: "so we can make better branches") on `share2` of the
     *  twigs, picked by twig so a twig is in flower as a whole (the playground: tools/veg/plants.ts growGeo) */
    set2?: string; share2?: number };
  ours?: { half: number; sectionStride: number; segmentFactor: number; leafStride: number; leafScale: number; through: number; wind: number; tiles: number };
  /** the root base (ours): ez.rs OPT_FLARE .. OPT_ROOT_R */
  foot?: { flare: number; flareH: number; lobes: number; lobeAmp: number; lobeSharp: number; roots: number; rootLen: number; rootR: number };
  /** the clear trunk: the height its first branch comes at, along the trunk (ez.rs OPT_CLEAR); 0: EZ-Tree's start */
  trunk?: { clear: number };
  /** saved from the playground (tools/veg/plantsizes.py leaves an edited medium or small as it is) */
  edited?: boolean;
}

export const OURS = { half: 0, sectionStride: 1, segmentFactor: 1, leafStride: 1, leafScale: 1, through: 1, wind: 1, tiles: 1 };
export const FOOT = { flare: 0.4, flareH: 1.0, lobes: 0, lobeAmp: 0, lobeSharp: 2, roots: 0, rootLen: 5, rootR: 0.3 };

export function fill<T extends Opts | TreeOpts>(o: T): T {
  o.ours = { ...OURS, ...(o.ours ?? {}) };
  o.foot = { ...FOOT, ...(o.foot ?? {}) };
  o.trunk = { clear: 0, ...(o.trunk ?? {}) };
  if (o.leaves.roundedNormals === undefined) o.leaves.roundedNormals = true;
  o.leaves.share2 ??= 0;
  for (const k of ['angle', 'children', 'gnarliness', 'length', 'radius', 'sections', 'segments', 'start', 'taper', 'twist'] as const)
    for (let l = 0; l < 4; l++) (o.branch[k] as PerLevel)[l] ??= 0;
  return o;
}

/** the flat array ez.rs reads (OPT_*) */
export function flat(o: Opts | TreeOpts): Float32Array {
  const a = new Float32Array(71), b = o.branch, L = (r: PerLevel, at: number) => { for (let l = 0; l < 4; l++) a[at + l] = r[l] ?? 0; };
  a[0] = o.seed; a[1] = o.type === 'evergreen' ? 1 : 0; a[2] = b.levels;
  L(b.angle, 3); L(b.children, 7);
  a[11] = b.force.direction.x; a[12] = b.force.direction.y; a[13] = b.force.direction.z; a[14] = b.force.strength;
  L(b.gnarliness, 15); L(b.length, 19); L(b.radius, 23); L(b.sections, 27); L(b.segments, 31); L(b.start, 35); L(b.taper, 39); L(b.twist, 43);
  const lv = o.leaves;
  a[47] = lv.angle; a[48] = lv.count; a[49] = lv.start; a[50] = lv.size; a[51] = lv.sizeVariance; a[52] = lv.billboard === 'double' ? 1 : 0; a[53] = lv.roundedNormals ? 1 : 0;
  a[54] = o.bark.textureScale.x; a[55] = o.bark.textureScale.y;
  const u = o.ours!, f = o.foot!;
  a[56] = u.half; a[57] = u.sectionStride; a[58] = u.segmentFactor; a[59] = u.leafStride; a[60] = u.leafScale;
  a[61] = f.flare; a[62] = f.flareH; a[63] = f.lobes; a[64] = f.lobeAmp; a[65] = f.lobeSharp; a[66] = f.roots; a[67] = f.rootLen; a[68] = f.rootR;
  a[70] = o.trunk!.clear;
  return a;
}

