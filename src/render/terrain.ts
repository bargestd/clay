// GPU terrain (M3). One 20 x 20-quad patch drawn instanced over terrain nodes picked each frame, either from a quadtree
// by 3D distance (CDLOD; a node partly in the next finer range draws its far quarters as quarter patches) or as nested
// square rings around the camera (geometry clipmap); ?qset=terrain:clipmap.
// The vertex shader fetches heights from the 31.25 m detail and 62.5 m ring heightmaps with the same Catmull-Rom
// bicubic and edge cross-fade as TerrainSampler, so roads, buildings and the camera stand on what is drawn. Odd
// vertices slide onto the coarser grid towards the end of each LOD's range (morphing): no cracks, no popping. Near the
// sea the coast model (TerrainSampler coastHeight) gives a smooth waterline and the bluffs at Jamestown, Osu and La.
// Shading: per-pixel normals from slope maps (full detail at any mesh LOD), Sentinel-2 colour (the city as photographed
// beyond the road radius, the ground without roofs and roads inside it, a 40 m ring outside the detail domain), and
// close up nine CC0 ground textures splatted by the 10 m ground classes, modulating that colour rather than replacing it.
// Beyond the building streaming radius a built-up carpet takes over from the buildings: the ground rises by building
// coverage times the ring's mean height, putting back what the bare-earth step took off (a pixel at most at those
// ranges; the far city's look is the photographed colour, its mass comes with M5's LOD2).
import * as THREE from 'three';
import { COAST_BANDS, COAST_NONE, coastAtlas, NODE, nodeLevelOffset, type CoastAtlas, type Grid8, type SlopeLevel } from '../gen/terrainMaps';
import { GRADE_CELL, GRADE_MAX, type GradeField } from '../gen/terrainSampler';
import { SCULPT_N, SCULPT_P } from '../gen/sculpt';
import { PAINT_CLASSES } from '../gen/groundPaint';
import { BED_N, COAST, COAST_ACTIVE, CUT_TILE, EDGE_FADE, FLAT_TOL, GRADE_REACH, MESH_STEP, type CoastGrid, type HeightGrid, type TerrainData } from '../gen/terrainSampler';
import { BED_PER_ROW, type BedAtlas } from './bedAtlas';
import type { TerrainMaps } from '../workers/protocol';
import { GRASS_CANOPY_GLSL, GRASS_GLSL, TURF_LOOK_GLSL, TURF_MAP_GLSL, grassCanopyLight, grassDry, grassWind, turfU } from './grassGlsl';
import { RAIN_RINGS_GLSL } from './water/rainRings';
import { seaMaskTexture } from './water/seaExtent';
import { warmPrograms } from './warm';
import { BED_GLSL as SEA_BED_GLSL, bedLook } from './water/bedGlsl';
import { SEA_NET_GLSL } from './seaLife/light';
import { BEACH_GLSL, BEACH_NEAR, BEACH_REACH, SHORE_MAP_GLSL } from './water/beachGlsl';
import { ownBedVectors } from './water/beach';
import { SAND_CELL, SAND_EARLY, SAND_GRAIN, SAND_GROUND, SAND_LAY, SAND_LOW, SAND_NOISE, SAND_PARS, SAND_SHELLS, SAND_WEED, SAND_CLOUD, SAND_WET, sandLight, sandU, winU } from './shore/sandGlsl';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, analyticDfg, streetLightUniforms, type SharedUniforms, wetPatch } from './materials';
import { ANTI_TILE_GLSL, AT_CELL } from './antiTile';
import { FADE_GLSL, fadeUniform, setFadeSplat } from './fade';
import { GROUND_PARS } from './groundGlsl';
import { mainCull } from './mainCull';
import type { Part } from '../core/frame/plan';

/** the rivers' carved ground (setRiverCut), shared with what grows on the terrain and must not grow in a river (the
 *  grass blades: src/render/grass.ts): heights on a grid (1e4 where the ground is the terrain's own), the grid's world x
 *  and z at its first texel and its spacing, its size ((1, 1): no rivers) */
export const RIVER_CUT_U = { uRiv: { value: null as THREE.Texture | null }, uRivR: { value: new THREE.Vector3() }, uRivN: { value: new THREE.Vector2(1, 1) } };
/** GLSL: the rivers' cut (RIVER_CUT_U), for the terrain and what grows on it. `riverCut(xz, y)`: whether ground at
 *  world (x, y, z) gives way to a river's own (carved) ground there. Not along a line (Kobina, 12 Nov 2026: "the bank
 *  edge ends abruptly, it should fade out"): the ground as it was reaches out over the bank's top in patches (two
 *  octaves of noise, a metre or so across), fewer the further the bank has been cut down below it, none past 0.3 m */
export const RIVER_CUT_FN = /* glsl */ `
  float rvHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float rvNoise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rvHash(i), rvHash(i + vec2(1.0, 0.0)), u.x), mix(rvHash(i + vec2(0.0, 1.0)), rvHash(i + vec2(1.0, 1.0)), u.x), u.y); }
  bool riverCut(vec2 xz, float y) {
    if (uRivN.x < 1.5) return false;
    vec2 rg = (xz - uRivR.xy) / uRivR.z;
    if (rg.x < 0.0 || rg.y < 0.0 || rg.x > uRivN.x - 1.001 || rg.y > uRivN.y - 1.001) return false;
    ivec2 ri = ivec2(floor(rg));
    vec2 rf = rg - vec2(ri);
    float a = texelFetch(uRiv, ri, 0).r, b = texelFetch(uRiv, ri + ivec2(1, 0), 0).r;
    float c = texelFetch(uRiv, ri + ivec2(0, 1), 0).r, d = texelFetch(uRiv, ri + ivec2(1, 1), 0).r;
    float ch = max(max(a, b), max(c, d)) < 5000.0 ? mix(mix(a, b, rf.x), mix(c, d, rf.x), rf.y) : texelFetch(uRiv, ivec2(floor(rg + 0.5)), 0).r;
    float cut = y - ch;
    if (ch >= 5000.0 || cut <= 0.04) return false;
    float n = rvNoise(xz * 0.9) * 0.65 + rvNoise(xz * 3.1 + 7.3) * 0.35;
    return n >= 1.0 - smoothstep(0.04, 0.3, cut);
  }`;
export const RIVER_CUT_GLSL = /* glsl */ `
  uniform sampler2D uRiv; uniform vec3 uRivR; uniform vec2 uRivN;
  ${RIVER_CUT_FN}`;

const P = 20;                          // quads per patch edge; NODE.size0 = P * MESH_STEP
const MAX_NODES = 6000;
/** nodes over a cutting's trench a frame (their own draws: CUT_DROP), up to this level (62.5 m spacing: beyond it a
 *  cutting is a few pixels across), and the tiles a trench is kept as (m) */
/** patches under the sand's window (82 m across at most: four nodes of 156 m, or their quarters and fine patches) */
const MAX_WIN = 36;
const MAX_CUT_NODES = 512;
const CUT_LEVEL = 3;
/** the level under the finest, drawn over sculpted ground only (fineNode): half the spacing, so each triangle of the
 *  finest level is four, on the sculpting's own lattice; patches of half the side. MAX_FINE is more than fit inside its
 *  longest reach, all round the camera (1,050 m on Ultra's ranges: about 700) */
const FINE_STEP = MESH_STEP / 2, FINE_SIZE = NODE.size0 / 2, MAX_FINE = 1024;
/** how far sculpted ground goes back in depth (m) where that level gives way to the coarser mesh (the vertex shader) */
const FINE_BACK = 0.5;
/** how far all ground goes back in depth (m) for the camera. Roads and paving lie on it exactly, and the ground as the GPU
 *  draws it stands up to about 12 mm over them in places (a hundred road spots over the city, 18 Nov 2026): seen square on,
 *  where a polygon offset is next to nothing, it came through them in patches. Taken from the ground, so what lies on the
 *  roads (markings 12 mm up, kerbs) keeps its order with them */
const GROUND_BACK = 0.012;
export type TerrainMode = 'cdlod' | 'clipmap';

/** ground texture layers = ground classes 0..8 (pipeline ground.py CLASSES; 9 is water, untextured) */
export const GROUND_LAYERS = ['laterite', 'earth', 'grass', 'leaves', 'sparse', 'sand', 'mud', 'rock', 'concrete'];
/** metres per texture repeat: the scans at about their own size (Poly Haven's are 1.3 to 3 m; stretched to twice that,
 *  as they were until 3 Dec 2026, their stones doubled in size and their grain blurred close up). After the classes'
 *  nine, the layers no class has: wet sand, the strand's shingle, a second, stained concrete (GL_WET..) */
const GTILE = [2.0, 2.0, 2.6, 2.0, 1.6, 1.8, 1.6, 5.0, 3.0, 2.0, 3.0, 3.0];
const GL_WET = 9, GL_SHINGLE = 10, GL_CONC2 = 11;
/** each scan's own colour times this, close up: the laterite scan is of damp red soil and the stained concrete of a dark
 *  floor; Accra's dry-season laterite and its yards are lighter. (A uniform: as a constant array in the shader, looked up
 *  by the layer, it cost 0.2 ms a screen of ground at 1080p, 4 Dec 2026) */
const GGAIN = [1.9, 1.0, 1.0, 1.2, 1.2, 1.0, 1.2, 1.0, 1.25, 1.0, 1.0, 2.4];
// (the ground scans' anti-tiling: src/render/antiTile.ts, hex tiling on one grid of cells GCELL metres apart for all the
// layers a pixel reads. Until 5 Dec 2026 a second sample of the tile turned and 2.1 times larger: from the air its dark
// blotches stood in a grid. Kobina: "the worst one is texture tiling and repetition")
const GCELL = 1.3;
/** mean building height in the ring (pipeline terrain.py RING_BUILT_H): the carpet's full height */
const CARPET_H = 4.5;

export interface TerrainOptions {
  mode: TerrainMode;
  /** CDLOD: LOD range in grid spacings (>= 128 keeps neighbours within one LOD); clipmap: ring half-size in blocks (even) */
  ratio: number;
  rings: number;
  /** the level under the finest, over sculpted ground (Quality.terrainFine): its reach in its own grid spacings, 0 none */
  fine?: number;
  /** ground splat distance (m) */
  splatFar: number;
  /** 'blend' (four cells, height-blended) or 'nearest' (dominant class) */
  splat: string;
  /** the grass shader (Quality.grass): 0 none (no shader code), 1 its colour, 2 with blades close up and the wind */
  grass?: number;
  /** the grass lit as blades, not a surface (Quality.grassCanopy; grassGlsl.ts GRASS_CANOPY_GLSL): 0 none (no shader
   *  code), 1 without its sheen, the sun by the direction it is seen from, denser seen from low down, 2 also tufts */
  grassCanopy?: number;
  /** the ground's own look between its scans (Quality.groundDetail): 0 none (no shader code), 1 colours, bumps and
   *  soft class edges, 2 also the fine relief, beach ripples and wrack */
  groundDetail?: number;
  /** the beach's sand by kinds (Quality.sandKinds; src/render/shore/sandGlsl.ts): 0 none (no shader code), 1 all
   *  nine. Needs groundDetail, and
   *  ground_normal_sand.ktx2 for its normals (setGroundTextures) */
  sandKinds?: number;
  /** the most steps of the look down into its prints (Quality.sandRelief), 0 none */
  sandRelief?: number;
  /** the squares of the sand's window (Quality.shoreSand; src/render/shore/sandWindow.ts), 0 none: no program, no meshes */
  sandWindow?: number;
  /** gpuocean's inland water may be laid on this terrain (Quality.ocean 2; see setWater). Without it the water
   *  frame's sampler is not in the shader: one of the fragment stage's 16 texture units back */
  water?: boolean;
  /** rain makes rings on the water the terrain paints itself (Quality.rainLook) */
  rainRings?: boolean;
  /** the sea bed of the new look (Quality.surf, with gpuocean only): the beach's own sand running on under the water into
   *  a bed with grain, ripple marks and patches; 0 the flat one as it was (nothing of it in the shader) */
  seaBed?: number;
}

const fract = (x: number) => x - Math.floor(x);

/** the scene's alpha where the terrain lays the inland water's frame (setWaterMark): between 0.05 and 0.2, below the
 *  glass's marks (lighting/ssr.ts: 0.25 to 0.75) and above nothing else */
export const WATER_MARK = 0.125;
/** and where it lays any ground, with the beaches' beds in it (SEA_BED): what has no such mark in the wash stands in it, a car's
 *  boot or a shoulder too (gpuocean/composite.ts). Near 1, so that what is blended over it goes to solid and never to glass */
export const GROUND_MARK = 0.9;

export class TerrainRenderer {
  /** the terrain in the scene: full patches and quarter patches, one material */
  readonly object = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>[];
  readonly pickMaterial: THREE.MeshDepthMaterial;
  readonly u = {
    uHD: { value: null as THREE.Texture | null }, uHR: { value: null as THREE.Texture | null },
    uSlD: { value: null as THREE.Texture | null }, uSlR: { value: null as THREE.Texture | null },
    uDRect: { value: new THREE.Vector4() }, uRRect: { value: new THREE.Vector4() },
    uDB: { value: new THREE.Vector4() }, uRB: { value: new THREE.Vector4() },
    uHQ: { value: new THREE.Vector2() },
    uExag: { value: 1 }, uCurv: { value: 0 }, uCheb: { value: 0 }, uRelief: { value: 1.5 },
    uMorph: { value: Array.from({ length: NODE.levels }, () => new THREE.Vector2(1e9, 1)) },
    uMacC: { value: null as THREE.Texture | null }, uMacG: { value: null as THREE.Texture | null }, uMacR: { value: null as THREE.Texture | null },
    uMacGOn: { value: 0 }, uRoadNear: { value: 0 },
    /** grade of the Sentinel colour until M2's lighting: saturation, then a warm balance */
    uMacSat: { value: 1.2 }, uMacWarm: { value: new THREE.Vector3(1.0, 0.99, 0.84) }, uMacBG: { value: 0.65 },
    /** interim inland water: linear colour, share of the photographed colour kept */
    uWater: { value: new THREE.Vector4(0.011, 0.045, 0.05, 0.3) },
    /** gpuocean's inland water (setWater): its frame for this view, the size of the drawing buffer it was rendered
     *  for, scene radiance per unit of its own, and whether this render takes it */
    uWaterTex: { value: null as THREE.Texture | null }, uWaterRes: { value: new THREE.Vector2(1, 1) }, uWaterGain: { value: 1 }, uWaterOn: { value: 0 },
    /** 1: the pixels the inland frame covers are marked in the scene's alpha (setWaterMark) */
    uWaterMark: { value: 0 },
    /** 1 while gpuocean is the water (setWaterOwned): the terrain then never paints water of its own, only the wet bed */
    uWaterOwn: { value: 0 },
    /** rain on the water the terrain paints (setRain; Quality.rainLook): how hard, 0, the clock */
    uRainOn: { value: new THREE.Vector3() },
    /** the camera under the sea: the light's caustic web on what lives there (src/render/seaLife; the bed has none, Kobina,
     *  22 Dec 2026): x its strength, 0 above the water, y the clock */
    uCaust: { value: new THREE.Vector2(0, 0) },
    /** Quality.bedRelief: the bed's ripples and mounds (0: none) */
    uBedRelief: { value: 0 },
    uCls: { value: null as THREE.Texture | null }, uClsOn: { value: 0 },
    /** the look painted in the editor (src/render/groundLook.ts: wet, leaves, dust, bumps a 10 m cell, filtered), its
     *  south-west corner and one over its size (local m), and whether there is any (GROUND_DETAIL > 0 reads it) */
    uLook: { value: null as THREE.Texture | null }, uLookR: { value: new THREE.Vector4(0, 0, 1, 1) }, uLookOn: { value: 0 },
    uGAlb: { value: null as THREE.Texture | null }, uGNrm: { value: null as THREE.Texture | null }, uGOrm: { value: null as THREE.Texture | null },
    uGTex: { value: 0 },
    /** how far each kind of detail reaches (src/render/fade.ts: one array, shared with the roads) */
    uFade: fadeUniform,
    /** splatting A/B: 0 = the four nearest cells height-blended, 1 = the dominant class only (one texture set) */
    uSplat1: { value: 0 },
    /** grass: time (s), dryness of the season (0 the rains .. 1 harmattan), -, - */
    uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) },
    /** the one wind over the grass (grassGlsl.ts grassWind): the way it blows, its speed, its gust */
    uWindAir: grassWind.uWindAir,
    /** beyond this distance (m) only the dominant ground class is textured */
    uSplatNear: { value: 150 },
    uGOff: { value: GTILE.map(() => new THREE.Vector3()) }, uGTile: { value: GTILE.slice() }, uGGain: { value: GGAIN.slice() },
    /** built-up coverage on the ring grid, and the carpet height (m) at full coverage */
    uCover: { value: null as THREE.Texture | null }, uCarpetH: { value: CARPET_H },
    /** ground below this height (m) is not drawn: the sea covers it (setSeaCull); only inside the sea's extent (its mask
     *  on the ring grid: src/render/water/seaExtent.ts), so ground lowered elsewhere stays drawn */
    // (the surf's: the beds, the map of places near the camera, the tide; water/beachGlsl.ts, setShore)
    uBeach: { value: new Float32Array(28) }, uShoreMap: { value: null as THREE.Texture | null }, uShoreWin: { value: new THREE.Vector4() }, uTide: { value: 0 },
    uSeaCull: { value: -1e9 }, uSeaMask: { value: seaMaskTexture() as THREE.Texture },
    /** coast field: texture (an atlas of bands: terrainMaps.ts coastAtlas), (x0, y1, 1 / res, on), bounds, the bands
     *  (first grid column, first grid row, first atlas row, rows), (band width, bands, grid width, grid height) */
    uCoast: { value: null as THREE.Texture | null }, uCoastR: { value: new THREE.Vector4() }, uCoastB: { value: new THREE.Vector4() },
    uCoastBand: { value: Array.from({ length: COAST_BANDS }, () => new THREE.Vector4()) }, uCoastW: { value: new THREE.Vector4() },
    /** grading (TerrainData.grade): the patches stacked in one texture, the mesh grid (x0, y1, 1 / res), and per patch
     *  its rectangle on that grid (i0, j0, w, h) and its first row in the texture (four a vector); and the index's size
     *  (its columns, rows, and the texture's width: gradeTexture) */
    uGrade: { value: null as THREE.Texture | null }, uGrQ: { value: new THREE.Vector3() },
    uGrR: { value: Array.from({ length: GRADE_MAX }, () => new THREE.Vector4()) }, uGrO: { value: Array.from({ length: GRADE_MAX / 4 }, () => new THREE.Vector4()) },
    uGrX: { value: new THREE.Vector4() },
    /** the editor's sculpting (setSculpt): its texture, the block grid and the tiles a row, the blocks east and north */
    uSculpt: { value: null as THREE.Texture | null }, uScQ: { value: new THREE.Vector4() }, uScG: { value: new THREE.Vector2() },
    /** the level under the finest (setFine): where its sculpted detail starts to go, and 1 / how far it goes */
    uFineM: { value: new THREE.Vector2(1e9, 0) },
    /** the ground laid flat under the roads (setBed: src/render/bedAtlas.ts): its texture; the detail domain's west and
     *  north edges, chunks east and north (none yet: an empty table) */
    uBed: { value: emptyBed() as THREE.Texture }, uBedQ: { value: new THREE.Vector4(0, 0, 0, 0) }, uBedT: { value: 0 },
    /** the rivers' carved ground (setRiverCut: src/render/fountain/rivers.ts): its heights on a grid (1e4 where the
     *  ground is the terrain's own), the grid's world x and z at its first texel and its spacing, and its size */
    ...RIVER_CUT_U,
  };
  /** the rivers' carved ground as map squares (x0, y0, x1, y1), the nodes over it drawn with the cut material */
  private riverBB: [number, number, number, number] | null = null;
  /** materials that sample the terrain's heights and take SCULPT with it (the grass blades' field) */
  readonly sculptMaterials: THREE.Material[] = [];
  /** materials of others that read the sand patches' map where there is one (SAND_MAP, compiled in with the ground's: the
   *  grass's field, which grows none under them); empty without Quality.sandKinds */
  readonly sandMaterials: THREE.Material[] = [];
  /** whether the ground takes sand patches at all (Quality.sandKinds), and whether it has some */
  sandKinds = false;
  sandMapOn = false;
  /** how far the sculpting raises and lowers the ground at most (m): the nodes' culling boxes grow by it */
  private sculptUp = 0;
  private sculptDown = 0;
  /** the level under the finest, over sculpted ground (fineNode): its patches (none when the preset has no such level),
   *  how many this frame, which ground is sculpted, how far it reaches (m, 0 not drawn) and in its own spacings */
  private instF: THREE.InstancedBufferAttribute | null = null;
  private nf = 0;
  private fineAtlas: { live(x0: number, y0: number, x1: number, y1: number): boolean } | null = null;
  private fineRange = 0;
  private fineSpacings = 0;
  private readonly fineBox = new THREE.Box3();
  /** the grading's patches compiled into the shaders (GRADE_N): what anything sampling the terrain's heights compiles with */
  readonly gradeN: number;
  private waterCamera: THREE.Camera | null = null;
  private gradeBytes = 0;
  private coastBytes = 0;
  /** the grading's patches as map rectangles (x0, y0, x1, y1): a node over one may draw vertices past its own sides */
  private readonly gradeRects: [number, number, number, number][] = [];
  /** the cuttings' trenches (the ground inside a cutting's edge): per patch its bounds and the CUT_TILE tiles it
   *  touches, as map rectangles out by a vertex's snap. A node over one is drawn by the cut draws, whose shader drops
   *  what a coarse mesh slants up from the floor (CUT_DROP) */
  private readonly cutRects: { bb: [number, number, number, number]; tiles: [number, number, number, number][] }[] = [];
  /** the nodes over a trench (full and quarter patches), and the material that draws them */
  private readonly instC: THREE.InstancedBufferAttribute;
  private readonly instCQ: THREE.InstancedBufferAttribute;
  private warmed: (() => boolean) | null = null;
  private nc = 0;
  private ncq = 0;
  private readonly cutMaterial: THREE.MeshStandardMaterial;
  /** the finest nodes under the sand's window while it has something to show (setSandWindow): the same ground in a program
   *  that reads the window in place of the two maps of the land beyond the city's own, which are no part of it here (the
   *  ground is at the 16 textures a shader may have): whole, quarter and fine patches */
  private win: { material: THREE.MeshStandardMaterial; meshes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>[]; inst: THREE.InstancedBufferAttribute[]; n: number[]; box: readonly [number, number, number, number] | null } | null = null;
  /** raw top (m, without the carpet) of the node nodeBox() was last asked for, and whether it is all inside the sea's
   *  extent (seaNodes: only such a node is left out under the sea) */
  private nodeTop = 0;
  private nodeSea = true;
  private seaNodes: Uint8Array | null = null;
  /** nodes drawn last frame, per LOD */
  readonly drawn = new Array<number>(NODE.levels).fill(0);
  private readonly inst: THREE.InstancedBufferAttribute;
  private readonly instQ: THREE.InstancedBufferAttribute;
  private nq = 0;
  private readonly nb: Float32Array;
  private readonly lvlOff: number[];
  private readonly range: number[] = [];
  private n = 0;
  private readonly frustum = new THREE.Frustum();
  /** the part of the picture the open air shows in, from indoors (src/render/mainCull.ts outlook) */
  private readonly out = new Float32Array(4);
  private readonly pv = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  private lastOrigin = new THREE.Vector3(NaN, NaN, NaN);
  private mode: TerrainMode;

  constructor(private readonly t: TerrainData, maps: TerrainMaps, shared: SharedUniforms,
    private readonly origin: { value: THREE.Vector3 }, private readonly o: TerrainOptions) {
    this.mode = o.mode;
    // (the grass's time and season are the game's, shared with the lawns and the blades)
    this.u.uGrass = shared.uGrass;
    this.nb = maps.nodeBounds;
    this.lvlOff = Array.from({ length: NODE.levels }, (_, l) => nodeLevelOffset(l));
    const u = this.u;
    u.uHD.value = heightTexture(t.detail);
    u.uHR.value = heightTexture(t.ring);
    u.uSlD.value = slopeTexture(maps.slopeDetail);
    u.uSlR.value = slopeTexture(maps.slopeRing);
    u.uCover.value = coverTexture(maps.coverRing);
    const c = t.coast;
    const ca = coastAtlas(c ?? { bounds: [0, 0, 1, 1], res: 1, w: 1, h: 1, rows: new Int32Array(4), data: new Float32Array(0) });
    u.uCoast.value = coastTexture(ca);
    this.coastBytes = ca.w * ca.h * 8;
    if (c) {
      u.uCoastR.value.set(c.bounds[0], c.bounds[3], 1 / c.res, 1);
      u.uCoastB.value.set(c.bounds[0], c.bounds[1], c.bounds[2], c.bounds[3]);
      for (let b = 0; b < COAST_BANDS; b++) u.uCoastBand.value[b].fromArray(ca.bands, b * 4);
      u.uCoastW.value.set(ca.bandW, ca.n, c.w, c.h);
    }
    if (t.grade) {
      const gt = gradeTexture(t.grade, u.uGrR.value, u.uGrO.value, t.detail.bounds, u.uGrX.value);
      u.uGrade.value = gt;
      this.gradeBytes = gt.image.width * gt.image.height * 8;
      u.uGrQ.value.set(t.grade.x0, t.grade.y1, 1 / t.grade.res);
      for (const p of t.grade.patches.slice(0, GRADE_MAX)) {
        const x0 = t.grade.x0 + p.i0 * t.grade.res, y1 = t.grade.y1 - p.j0 * t.grade.res;
        this.gradeRects.push([x0, y1 - (p.h - 1) * t.grade.res, x0 + (p.w - 1) * t.grade.res, y1]);
        // (the vertices inside the cutting's edge; a patch with none, an earthworks' grading, has no trench)
        let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
        const tiles = new Map<string, [number, number, number, number]>();
        for (let jj = 0; jj < p.h; jj++) {
          for (let ii = 0; ii < p.w; ii++) {
            if (p.sd[jj * p.w + ii] >= 0) continue;
            const x = x0 + ii * t.grade.res, y = y1 - jj * t.grade.res;
            a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y);
            const tx = Math.floor(x / CUT_TILE), ty = Math.floor(y / CUT_TILE);
            if (!tiles.has(`${tx},${ty}`)) {
              tiles.set(`${tx},${ty}`, [tx * CUT_TILE - GRADE_REACH, ty * CUT_TILE - GRADE_REACH, (tx + 1) * CUT_TILE + GRADE_REACH, (ty + 1) * CUT_TILE + GRADE_REACH]);
            }
          }
        }
        if (a <= c) this.cutRects.push({ bb: [a - GRADE_REACH, b - GRADE_REACH, c + GRADE_REACH, d + GRADE_REACH], tiles: [...tiles.values()] });
      }
    }
    const d = t.detail.bounds, r = t.ring.bounds;
    u.uDRect.value.set(d[0], d[3], 1 / t.detail.res, 0);
    u.uRRect.value.set(r[0], r[3], 1 / t.ring.res, 0);
    u.uDB.value.set(d[0], d[1], d[2], d[3]);
    u.uRB.value.set(r[0], r[1], r[2], r[3]);
    u.uHQ.value.set(t.hOffset, t.hStep);
    setFadeSplat(o.splatFar);
    u.uSplat1.value = o.splat === 'nearest' ? 1 : 0;
    // integer samplers need an integer texture bound even while unused (three's placeholder is a float texture)
    this.setClasses(new Uint8Array(1), 1, 1);
    u.uClsOn.value = 0;
    this.setMode(o.mode);

    const pos = new Float32Array((P + 1) * (P + 1) * 3);
    for (let j = 0; j <= P; j++) for (let i = 0; i <= P; i++) { const v = j * (P + 1) + i; pos[v * 3] = i; pos[v * 3 + 2] = j; }
    const idx = new Uint16Array(P * P * 6);
    let k = 0;
    // the north-west quadrant's cells first: drawn alone (drawRange) they make the quarter patch
    for (const quadrant of [true, false]) {
      for (let j = 0; j < P; j++) {
        for (let i = 0; i < P; i++) {
          if ((i < P / 2 && j < P / 2) !== quadrant) continue;
          // tl-bl-tr, tr-bl-br: the diagonal runs tr-bl, the family x/s + y/s = const the roads are split along
          const tl = j * (P + 1) + i, tr = tl + 1, bl = tl + P + 1, br = bl + 1;
          idx[k++] = tl; idx[k++] = bl; idx[k++] = tr; idx[k++] = tr; idx[k++] = bl; idx[k++] = br;
        }
      }
    }
    const posAttr = new THREE.BufferAttribute(pos, 3), idxAttr = new THREE.BufferAttribute(idx, 1);
    const patch = (inst: THREE.InstancedBufferAttribute, indexCount: number) => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', posAttr);
      geo.setIndex(idxAttr);
      inst.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aNode', inst);
      geo.setDrawRange(0, indexCount);
      geo.instanceCount = 0;
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
      return geo;
    };
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NODES * 4), 4);
    this.instQ = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NODES * 4), 4);
    this.instC = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CUT_NODES * 4), 4);
    this.instCQ = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CUT_NODES * 4), 4);
    const g = patch(this.inst, P * P * 6), gq = patch(this.instQ, (P / 2) * (P / 2) * 6);
    const gc = patch(this.instC, P * P * 6), gcq = patch(this.instCQ, (P / 2) * (P / 2) * 6);
    const fine = (o.fine ?? 0) > 0 && o.mode === 'cdlod' ? 1 : 0;
    if (fine) this.instF = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FINE * 4), 4);
    const gf = this.instF ? patch(this.instF, P * P * 6) : null;

    // the M0 sky's blue ambient comes twice (hemisphere light and environment map); less of the latter on the ground
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.8 });
    // the grading is compiled for the patches the data has: none, and it is not in the shader at all
    const gradeN = this.gradeN = Math.min(GRADE_MAX, t.grade?.patches.length ?? 0);
    const grass = Math.max(0, Math.min(2, Math.round(o.grass ?? 0)));
    const canopy = grass > 0 ? Math.max(0, Math.min(2, Math.round(o.grassCanopy ?? 0))) : 0;
    const water = o.water ? 1 : 0, bed = (o.seaBed ?? 0) > 0 ? 1 : 0;
    bedLook.value = bed;
    const gd = Math.max(0, Math.min(2, Math.round(o.groundDetail ?? 0)));
    // (with no ground detail, Low: the editor's sand patches alone, as flat colour; no scans, no prints)
    const sand = gd > 0 ? Math.max(0, Math.min(2, Math.round(o.sandKinds ?? 0))) : 0, sandFlat = gd === 0 && (o.sandKinds ?? 0) > 0 ? 1 : 0, sandDeep = sand ? Math.max(0, Math.round(o.sandRelief ?? 0)) : 0;
    this.sandKinds = sand + sandFlat > 0;
    m.defines = { ...m.defines, GRADE_N: gradeN, GRASS: grass, GRASS_CANOPY: canopy, WATER_TEX: water, RAIN_RINGS: o.rainRings ? 1 : 0, SCULPT: 0, SCULPT_FINE: fine, PAINT: 0, TURF: 0, CUT_DROP: 0, RIVER_CUT: 0, GROUND_DETAIL: gd, SAND_KINDS: sand, SAND_FLAT: sandFlat, SAND_RELIEF: sandDeep, SAND_MAP: 0, SAND_WIN: 0, SEA_BED: bed, LL_NO_SHADOW: 1 };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, grassDry, turfU, sand || sandFlat ? sandU : null, sand || sandFlat || sh.defines?.SAND_WIN ? winU : null, streetLightUniforms(shared), { uOrigin: origin, uNight: shared.uNight, uHaze: shared.uHaze, uFadeR: shared.uFadeR });
      wetPatch(sh, shared);
      sh.vertexShader = patchVertex(sh.vertexShader);
      // (the grass's light: read from the defines, which the program's key carries)
      if (Number(sh.defines?.GRASS_CANOPY ?? 0) > 0) sh.fragmentShader = grassCanopyLight(sh.fragmentShader);
      // (with the ground's detail it reads the painted look: a texture unit more than the 16 the High and Ultra terrain
      // had, so three's split-sum lookup goes for its analytic fit, materials.ts analyticDfg)
      if (Number(sh.defines?.GROUND_DETAIL ?? 0) > 0) sh.fragmentShader = analyticDfg(sh.fragmentShader);
      // (after it: three's light chunks are written out there)
      if (Number(sh.defines?.SAND_KINDS ?? 0) > 0) sh.fragmentShader = sandLight(sh.fragmentShader);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
        .replace('#include <map_fragment>', FRAG_MAP)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
        .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if RAIN_RINGS > 0
        // (behind the rain's cloud there is no sun in the water)
        if (uWaterOwn < 0.5) reflectedLight.directSpecular *= 1.0 - gWet * min(uRainOn.x * 3.0, 1.0);
        #endif`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));      // by day the night texture is not read`)
        // gpuocean's inland water goes on where the terrain has water (gLay), under the haze (see setWater): its frame is
        // premultiplied linear radiance with its coverage in alpha, first row at the top
        .replace('#include <fog_fragment>', `
          #if SEA_BED > 0
          gl_FragColor.a = ${GROUND_MARK.toFixed(3)};
          #endif
          #if WATER_TEX > 0
          if (uWaterOn > 0.5 && gLay > 0.02) {
            vec4 wo = texture2D(uWaterTex, vec2(gl_FragCoord.x, uWaterRes.y - gl_FragCoord.y) / uWaterRes);
            gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - gLay * wo.a) + gLay * wo.rgb * uWaterGain;
            if (uWaterMark > 0.5 && gLay * wo.a > 0.5) gl_FragColor.a = ${WATER_MARK.toFixed(3)};
          }
          #endif
          ${HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)')}`);
    };
    m.customProgramCacheKey = () => `terrain-m3-gd${gd}-g${gradeN}-gr${grass}-gc${this.material?.defines?.GRASS_CANOPY ?? 0}-w${water}-s${this.material?.defines?.SCULPT ?? 0}-sf${fine}-p${this.material?.defines?.PAINT ?? 0}-t${this.material?.defines?.TURF ?? 0}${sand || sandFlat ? `-sd${sand}${sandFlat}${this.material?.defines?.SAND_MAP ?? 0}r${sandDeep}` : ''}${bed ? '-bed' : ''}`;
    this.material = m;
    // the nodes over a cutting: the same material, but where a coarse mesh (one row of vertices inside a 20 m cutting
    // from 15.6 m spacing on) slants up from the floor to the land, those pixels are dropped and the cutting's model and
    // road show (a discard costs a draw the GPU's early rejection of hidden pixels: only these nodes pay it). Drawn
    // only with grading
    const mc = this.cutMaterial = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.8 });
    mc.defines = { ...m.defines, CUT_DROP: gradeN > 0 ? 1 : 0, RIVER_CUT: 0 };
    mc.onBeforeCompile = m.onBeforeCompile;
    mc.customProgramCacheKey = () => `terrain-m3-cut-gd${gd}-rc${mc.defines?.RIVER_CUT ?? 0}-g${gradeN}-gr${grass}-gc${mc.defines?.GRASS_CANOPY ?? 0}-w${mc.defines?.WATER_TEX ?? water}-s${mc.defines?.SCULPT ?? 0}-sf${fine}-p${mc.defines?.PAINT ?? 0}-t${mc.defines?.TURF ?? 0}${sand || sandFlat ? `-sd${sand}${sandFlat}${mc.defines?.SAND_MAP ?? 0}r${sandDeep}` : ''}${bed ? '-bed' : ''}`;
    this.meshes = (gf ? [g, gq, gc, gcq, gf] : [g, gq, gc, gcq]).map((geo, n) => {
      const mesh = new THREE.Mesh(geo, n === 2 || n === 3 ? mc : m);
      // (the water frame is one camera's view: the reflection probes' captures keep the terrain's own water)
      mesh.onBeforeRender = (r, _s, camera) => { u.uWaterOn.value = this.waterCamera !== null && camera === this.waterCamera ? 1 : 0; mainCull.cut(r, camera, true); };
      mesh.onAfterRender = (r, _s, camera) => { mainCull.cut(r, camera, false); };
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.name = ['terrain', 'terrain-quarters', 'terrain-cut', 'terrain-cut-quarters', 'terrain-fine'][n];
      mesh.visible = n < 4;
      this.object.add(mesh);
      return mesh;
    });
    const winN = sand && o.mode === 'cdlod' ? Math.max(0, Math.min(4, Math.round(o.sandWindow ?? 0))) : 0;
    if (winN) {
      const mw = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.8 });
      mw.defines = { ...m.defines, SAND_WIN: winN };
      mw.onBeforeCompile = m.onBeforeCompile;
      mw.customProgramCacheKey = () => { const f = mw.defines!; return `terrain-m3-win${winN}-gd${gd}-g${gradeN}-gr${grass}-gc${f.GRASS_CANOPY}-w${water}-s${f.SCULPT}-sf${fine}-p${f.PAINT}-t${f.TURF}-sd${sand}${f.SAND_MAP}r${sandDeep}${bed ? '-bed' : ''}`; };
      const inst = [0, 1, 2].map(() => new THREE.InstancedBufferAttribute(new Float32Array(MAX_WIN * 4), 4));
      const meshes = inst.map((a, k) => {
        const mesh = new THREE.Mesh(patch(a, k === 1 ? (P / 2) * (P / 2) * 6 : P * P * 6), mw);
        mesh.onBeforeRender = this.meshes[0].onBeforeRender; mesh.onAfterRender = this.meshes[0].onAfterRender;
        mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
        mesh.name = ['terrain', 'terrain-quarters', 'terrain-fine'][k];
        this.object.add(mesh);
        return mesh;
      });
      this.win = { material: mw, meshes, inst, n: [0, 0, 0], box: null };
      // (in the list with the rest of the ground: left out of it, no click landed on the sand near the camera, main.ts)
      this.meshes.push(...meshes);
      this.warmWin(patch);
    }
    this.setFine(o.fine ?? 0);
    // the cut nodes' program is used while the city loads, not on the frame the first cutting comes in range
    // (src/render/warm.ts): one node of no size (spacing 0, every vertex on one point), drawn for the first seconds
    if (this.cutRects.length) {
      const wg = patch(new THREE.InstancedBufferAttribute(new Float32Array(4), 4), 6);
      wg.instanceCount = 1;
      const w = new THREE.Mesh(wg, mc);
      w.onBeforeRender = this.meshes[2].onBeforeRender; w.onAfterRender = this.meshes[2].onAfterRender;
      w.name = 'terrain-cut';
      this.warmed = warmPrograms(this.object, [w], true);
    }

    // the picker renders depth with this (the patch grid only becomes terrain in the vertex shader)
    this.pickMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    // (every switch the height code asks for: without one it does not build, and nothing on bare ground can be clicked)
    this.pickMaterial.defines = { ...this.pickMaterial.defines, GRADE_N: gradeN, GRASS: 0, SCULPT: 0, SCULPT_FINE: fine, SEA_BED: bed };
    this.pickMaterial.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, { uOrigin: origin, uFadeR: shared.uFadeR });
      sh.vertexShader = patchVertex(sh.vertexShader);
    };
    this.pickMaterial.customProgramCacheKey = () => `terrain-m3-pick-g${gradeN}-s${this.pickMaterial?.defines?.SCULPT ?? 0}-sf${fine}`;
  }

  /** the window's program made while the city loads, not at the first footprint (as the cut nodes') */
  private warmedWin: (() => boolean) | null = null;
  private warmWin(patch: (inst: THREE.InstancedBufferAttribute, n: number) => THREE.InstancedBufferGeometry): void {
    const g = patch(new THREE.InstancedBufferAttribute(new Float32Array(4), 4), 6);
    g.instanceCount = 1;
    const w = new THREE.Mesh(g, this.win!.material);
    w.onBeforeRender = this.meshes[0].onBeforeRender; w.onAfterRender = this.meshes[0].onAfterRender;
    w.name = 'terrain';
    this.warmedWin = warmPrograms(this.object, [w], true);
  }

  /** where the sand's window lies now (x0, y0, x1, y1), or null with nothing in it to show: the finest nodes it touches are
   *  drawn with the program that reads it, the rest of the city never */
  setSandWindow(box: readonly [number, number, number, number] | null): void {
    if (!this.win) return;
    // (the maps it leaves out end 600 m inside the city's own land)
    const d = this.t.detail.bounds, far = EDGE_FADE + NODE.size0;
    this.win.box = box && box[0] > d[0] + far && box[1] > d[1] + far && box[2] < d[2] - far && box[3] < d[3] - far ? box : null;
  }
  /** a finest patch given to the window's program: k 0 whole, 1 a quarter, 2 fine */
  private winAdd(k: number, x0: number, y1: number, size: number, step: number, l: number): boolean {
    const w = this.win, b = w?.box;
    if (!b || w.n[k] >= MAX_WIN || x0 > b[2] || x0 + size < b[0] || y1 < b[1] || y1 - size > b[3]) return false;
    const a = w.inst[k].array as Float32Array, i = w.n[k]++ * 4;
    a[i] = x0; a[i + 1] = y1; a[i + 2] = step; a[i + 3] = l;
    return true;
  }

  /** how far the level under the finest reaches over sculpted ground, in its own grid spacings (0: not drawn; changes
   *  nothing else, no recompiling). It stops short of where the finest level starts sliding onto the next (0.75 of its
   *  range): the two never meet. The sculpted detail goes over its last quarter, done 2 m before the end, so its edge
   *  is on the finest level's triangles exactly */
  setFine(spacings: number): void {
    if (!this.instF) return;
    this.fineSpacings = spacings;
    const end = Math.min(spacings * FINE_STEP, 0.7 * this.range[0]);
    this.fineRange = spacings > 0 ? end : 0;
    if (spacings > 0) this.u.uFineM.value.set(0.75 * end, 1 / Math.max(1, 0.25 * end - 2));
  }

  /** the editor's sculpting: the level as far as it can go (0.7 of the finest level's range), so the brush's work shows
   *  from as far as the ground is drawn fine at all */
  holdFine(): void { if (this.fineSpacings > 0) this.setFine(1e9); }

  /** the ground laid flat under the roads (src/render/bedAtlas.ts): the vertex shader adds its tiles at the corners */
  setBed(atlas: BedAtlas): void {
    const u = this.u;
    u.uBed.value = atlas.texture;
    u.uBedQ.value.copy(atlas.q);
    u.uBedT.value = atlas.tableRows;
    atlas.onGrow = (t) => { u.uBed.value = t; };
  }

  /** the editor's sculpting (src/render/sculptAtlas.ts), or none: compiled in or out of the shaders (SCULPT), so the
   *  first stroke of a session without sculpting compiles the terrain once; `up`/`down`: its extremes (m) */
  setSculpt(atlas: { texture: THREE.Texture; q: THREE.Vector4; g: THREE.Vector2; live(x0: number, y0: number, x1: number, y1: number): boolean } | null, up = 0, down = 0): void {
    const u = this.u, on = atlas ? 1 : 0;
    u.uSculpt.value = atlas?.texture ?? null;
    this.fineAtlas = atlas;
    if (atlas) { u.uScQ.value.copy(atlas.q); u.uScG.value.copy(atlas.g); }
    this.sculptUp = up;
    this.sculptDown = down;
    for (const m of [...this.grounds, this.pickMaterial, ...this.sculptMaterials] as (THREE.Material & { defines?: Record<string, unknown> })[]) {
      if (!m.defines || m.defines.SCULPT === on) continue;
      m.defines.SCULPT = on;
      m.needsUpdate = true;
    }
  }

  /** the editor's painted ground (src/render/groundPaint.ts): its class texture (the ground classes with the paint in
   *  a second byte) once it is made, and whether the shader reads the paint at all (PAINT: compiled in only for a world
   *  that has some, at load or at the first stroke) */
  setPaint(on: boolean, classes: THREE.Texture | null = null): void {
    if (classes) {
      const old = this.u.uCls.value;
      this.u.uCls.value = classes;
      this.u.uClsOn.value = 1;
      if (old && old !== classes) old.dispose();
    }
    for (const m of this.grounds as (THREE.Material & { defines: Record<string, unknown> })[]) {
      if (m.defines.PAINT === (on ? 1 : 0)) continue;
      m.defines.PAINT = on ? 1 : 0;
      m.needsUpdate = true;
    }
  }

  /** whether the shader reads the grass patches' turf map (src/render/turfMap.ts; TURF): compiled in only for a world
   *  with a patch that needs it (settings.ts mapNeeded), at load or at the first such edit, and kept from then on */
  setTurf(): void {
    for (const m of this.grounds as (THREE.Material & { defines: Record<string, unknown> })[]) {
      if (m.defines.TURF === 1) continue;
      m.defines.TURF = 1;
      m.needsUpdate = true;
    }
  }

  /** the ground's own materials: the plain one, the one over cuttings, the one under the sand's window */
  private get grounds(): THREE.Material[] { return [this.material, this.cutMaterial, ...(this.win ? [this.win.material] : [])]; }

  /** whether the shader reads the sand patches' map (src/render/shore/sandMap.ts; SAND_MAP), as setTurf */
  setSandMap(): void {
    if (!this.sandKinds) return;
    this.sandMapOn = true;
    for (const m of [...this.grounds, ...this.sandMaterials] as (THREE.Material & { defines: Record<string, unknown> })[]) {
      if (m.defines.SAND_MAP === 1) continue;
      m.defines.SAND_MAP = 1;
      m.needsUpdate = true;
    }
  }

  /** the look painted in the editor (src/render/groundLook.ts), or none */
  setLook(tex: THREE.Texture | null, rect: THREE.Vector4): void {
    this.u.uLook.value = tex;
    this.u.uLookR.value.copy(rect);
    this.u.uLookOn.value = tex ? 1 : 0;
  }

  setMode(mode: TerrainMode): void {
    this.mode = mode;
    const u = this.u;
    u.uCheb.value = mode === 'clipmap' ? 1 : 0;
    for (let l = 0; l < NODE.levels; l++) {
      const s = MESH_STEP * 2 ** l, size = s * P;
      let start: number, end: number;
      if (mode === 'cdlod') {
        end = this.o.ratio * s;
        start = end * 0.75;
        this.range[l] = end;
      } else {
        end = (this.o.rings - 1) * size;              // the level's outer edge is never nearer than this (Chebyshev)
        start = end - 1.4 * size;
      }
      u.uMorph.value[l].set(start, 1 / (end - start));
    }
  }

  get modeName(): TerrainMode { return this.mode; }

  /**
   * The sea bed is not drawn where the sea hides it: nodes wholly below `h` (m) are left out of the selection, and in
   * the others the vertices far enough below it for their triangles to be under water all over are put behind the far
   * plane. At a sea view the bed was most of the screen, shaded and then covered (2 to 3 ms a frame at 1080p).
   * `h` = -Infinity draws everything (no sea drawn: the debug views).
   */
  setSeaCull(h: number): void { this.u.uSeaCull.value = Math.max(h, -1e9); }

  /** the surf's shore (Quality.surf, with `seaBed`): the map of places near the camera as the waves' kernel made it (`side` x
   *  `side` cells: how much of its bar, the swell's share, how late, how much of the drawn bed), its middle (east, north) and
   *  how wide it is (m); `own`: that drawn bed (water/beach.ts ownBedVectors) */
  setShore(map: Uint8Array, side: number, x: number, y: number, wide: number, own: Float64Array): void {
    const u = this.u;
    ownBedVectors(own, u.uBeach.value);
    let t = u.uShoreMap.value as THREE.DataTexture | null;
    if (!t) {
      t = u.uShoreMap.value = new THREE.DataTexture(new Uint8Array(side * side * 4), side, side, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
    }
    (t.image.data as Uint8Array).set(map);
    t.needsUpdate = true;
    u.uShoreWin.value.set(x - wide / 2, y + wide / 2, 1 / wide, 1);
  }

  /**
   * The heightmaps' rows [j0, j1) of each grid changed in place (the editor's sea bed, src/render/water/seaBed.ts),
   * with new slope maps and culling boxes for them. Only those rows go to the GPU (and each slope level's share of
   * them), and not all at once: some 16 MB for the whole sea, which Chromium's 16 MB transfer buffer to its GPU process
   * took 0.73 s to pass in one frame. They go at `rateMB` a second (Quality.stageRateMB, the rate the streaming keeps
   * to), a share each frame (sendRows); the bed under the water is a mix of old and new rows for a second or so. The
   * boxes only grow (a box a little too big costs a node drawn, one too small a hole).
   */
  setHeights(renderer: THREE.WebGLRenderer, rowsD: readonly [number, number], rowsR: readonly [number, number], slopeD: SlopeLevel[], slopeR: SlopeLevel[], nb: Float32Array,
    rateMB: number): void {
    this.rowRenderer = renderer;
    this.rowRate = rateMB * 1048576;
    const u = this.u, gl = renderer.getContext() as WebGL2RenderingContext;
    // (a newer bed replaces what is still waiting of an older one)
    this.rows.length = 0;
    const add = (tex: THREE.DataTexture, level: number, w: number, h: number, j0: number, j1: number, data: Uint16Array, ch: number, format: number, type: number) => {
      const a = Math.max(0, Math.min(h, j0)), b = Math.max(a, Math.min(h, j1));
      if (b > a) this.rows.push({ tex, level, w, j: a, j1: b, data, ch, format, type });
    };
    add(u.uHD.value as THREE.DataTexture, 0, this.t.detail.w, this.t.detail.h, rowsD[0], rowsD[1], this.t.detail.data, 1, gl.RED_INTEGER, gl.UNSIGNED_SHORT);
    add(u.uHR.value as THREE.DataTexture, 0, this.t.ring.w, this.t.ring.h, rowsR[0], rowsR[1], this.t.ring.data, 1, gl.RED_INTEGER, gl.UNSIGNED_SHORT);
    for (const [tex, levels, [j0, j1]] of [[u.uSlD.value, slopeD, rowsD], [u.uSlR.value, slopeR, rowsR]] as [THREE.DataTexture, SlopeLevel[], readonly [number, number]][]) {
      // (the slope at a row reads its neighbours: a row more either side; each level halves the rows)
      levels.forEach((l, k) => add(tex, k, l.w, l.h, Math.max(0, ((j0 - 1) >> k) - 1), ((j1 + 1) >> k) + 2, l.data, 2, gl.RG, gl.HALF_FLOAT));
      // (and the arrays three would upload again, after a lost context)
      tex.image.data = levels[0].data;
      levels.forEach((l, k) => { (tex.mipmaps as unknown as { data: Uint16Array }[])[k].data = l.data; });
    }
    const b = this.nb;
    for (let k = 0; k < b.length; k += 2) { if (nb[k] < b[k]) b[k] = nb[k]; if (nb[k + 1] > b[k + 1]) b[k + 1] = nb[k + 1]; }
  }

  /** rows of the heightmaps' textures waiting to go to the GPU (setHeights), and how fast they go (bytes a second) */
  private readonly rows: { tex: THREE.DataTexture; level: number; w: number; j: number; j1: number; data: Uint16Array; ch: number; format: number; type: number }[] = [];
  private rowRenderer: THREE.WebGLRenderer | null = null;
  private rowRate = 12 * 1048576;
  private rowAt = 0;

  /** a frame's share of the waiting rows (nothing to do: one length test) */
  private sendRows(): void {
    const r = this.rowRenderer;
    if (!this.rows.length || !r) return;
    const now = performance.now(), dt = this.rowAt ? Math.min((now - this.rowAt) / 1000, 0.05) : 1 / 120;
    this.rowAt = now;
    const gl = r.getContext() as WebGL2RenderingContext, state = r.state as unknown as {
      bindTexture(type: number, tex: WebGLTexture): void; pixelStorei(k: number, v: number | boolean): void };
    let budget = Math.max(65536, this.rowRate * dt);
    while (this.rows.length && budget > 0) {
      const q = this.rows[0], row = q.w * q.ch * 2, n = Math.max(1, Math.min(q.j1 - q.j, Math.floor(budget / row)));
      const glTex = (r.properties.get(q.tex) as { __webglTexture?: WebGLTexture }).__webglTexture;
      if (glTex) {
        state.bindTexture(gl.TEXTURE_2D, glTex);
        state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        state.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texSubImage2D(gl.TEXTURE_2D, q.level, 0, q.j, q.w, n, q.format, q.type, q.data.subarray(q.j * q.w * q.ch, (q.j + n) * q.w * q.ch));
      }
      q.j += n;
      budget -= n * row;
      if (q.j >= q.j1) this.rows.shift();
    }
    if (!this.rows.length) this.rowAt = 0;
  }
  /** the sea's extent (src/render/water/seaExtent.ts): its quadtree nodes wholly inside (one byte a node, levels as
   *  nodeLevelOffset lays them out in pairs); the mask itself is the shared texture uSeaMask */
  setSeaNodes(nodes: Uint8Array): void { this.seaNodes = nodes; }
  /** the node nodeBox() was last asked for is under the sea, and left out */
  private underSea(): boolean { return this.nodeTop < this.u.uSeaCull.value && this.nodeSea; }

  /**
   * gpuocean's inland water for this frame (High and Ultra; null: the terrain paints its own). `frame` is its picture
   * of the lagoons, the reservoir and the rivers as `camera` sees them, rendered for a drawing buffer of `width` x
   * `height` (gpuocean/host.ts: premultiplied linear radiance, coverage in alpha); `gain` is scene radiance per unit
   * of it. The two renderers share no depth buffer, and a lagoon lies among banks, bridges and boats at any height, so
   * the terrain is what puts that water in the scene: where it has water it paints the ground under it, wet, and lays
   * the frame's pixel over that. The water then has the terrain's edge, and whatever is drawn over the terrain covers
   * it like anything else.
   */
  setWater(frame: THREE.Texture | null, width: number, height: number, gain: number, camera: THREE.Camera | null): void {
    this.u.uWaterTex.value = frame;
    this.u.uWaterRes.value.set(width, height);
    this.u.uWaterGain.value = gain;
    this.waterCamera = frame ? camera : null;
  }

  /** mark the pixels where the inland frame is laid in the scene's alpha (WATER_MARK), for the reflection of the
   *  surroundings in them (gpuocean/composite.ts envInland, which reads the mark and writes alpha 1 back): only on the
   *  frames the composite pass runs for it */
  setWaterMark(on: boolean): void { this.u.uWaterMark.value = on ? 1 : 0; }

  /**
   * Whether gpuocean is the water (High and Ultra, once it has started on WebGPU). While it is, the terrain's own painted
   * water (the dark teal body that was the inland water before gpuocean, and the sea's cells on the bed) is gone: what
   * the terrain draws where the ground classes say water is the wet bed under gpuocean's water, also where that water
   * is switched off or hidden. Without gpuocean (Low, Medium, a browser without WebGPU) it is still the water there.
   */
  setWaterOwned(own: boolean): void { this.u.uWaterOwn.value = own ? 1 : 0; }
  /** how hard it rains on the water the terrain paints (0: nothing is worked out for it) */
  setRain(rain: number): void { this.u.uRainOn.value.set(rain, 0, (performance.now() / 1000) % 3600); }

  setMacro(carpet: THREE.Texture | null, ring: THREE.Texture | null, ground: THREE.Texture | null): void {
    if (carpet) this.u.uMacC.value = carpet;
    if (ring) this.u.uMacR.value = ring;
    if (ground) { this.u.uMacG.value = ground; this.u.uMacGOn.value = 1; }
  }

  setClasses(data: Uint8Array, w: number, h: number): void {
    const tex = new THREE.DataTexture(data, w, h, THREE.RedIntegerFormat, THREE.UnsignedByteType);
    tex.internalFormat = 'R8UI';
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    this.u.uCls.value = tex;
    this.u.uClsOn.value = 1;
  }

  setGroundTextures(albedo: THREE.Texture, normal: THREE.Texture, orm: THREE.Texture): void {
    this.u.uGAlb.value = albedo; this.u.uGNrm.value = normal; this.u.uGOrm.value = orm;
    this.u.uGTex.value = 1;
  }

  /** GPU bytes of the textures this owns (heights, slopes, coast field) */
  get gpuBytes(): number {
    const t = this.t;
    return (t.detail.w * t.detail.h + t.ring.w * t.ring.h) * 2 + Math.round((t.detail.w * t.detail.h + t.ring.w * t.ring.h) * 4 * 4 / 3)
      + this.coastBytes + this.gradeBytes;
  }

  get triangles(): number { return (this.n + this.nc + this.nf) * P * P * 2 + (this.nq + this.ncq) * (P / 2) * (P / 2) * 2; }

  /** nodes drawn last frame: full patches, quarter patches */
  get nodes(): [number, number] { return [this.n + this.nc + this.nf, this.nq + this.ncq]; }

  /** patches of the level under the finest drawn last frame */
  get fineNodes(): number { return this.nf; }

  /** pick the nodes for this frame */
  update(camera: THREE.Camera, agl: number, pieces: Part | null = null): void {
    this.sendRows();
    this.updateOrigin();
    if (this.warmed?.()) this.warmed = null;
    if (this.warmedWin?.()) this.warmedWin = null;
    if (pieces && !pieces.due(mainCull.indoors || this.mode)) return;
    if (this.win) this.win.n.fill(0);
    this.pv.copy(camera.projectionMatrix); if (mainCull.outlook(0.2, this.out, 'ground')) mainCull.narrow(this.pv, camera.projectionMatrix, this.out);
    this.pv.multiply(camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    this.n = this.nq = this.nc = this.ncq = this.nf = 0;
    this.drawn.fill(0);
    const c = camera.position;
    if (this.mode === 'cdlod') this.visit(NODE.levels - 1, 0, 0, c);
    else this.clipmap(c, agl);
    const upload = (mesh: THREE.Mesh<THREE.InstancedBufferGeometry>, inst: THREE.InstancedBufferAttribute, n: number) => {
      mesh.geometry.instanceCount = n;
      mesh.visible = n > 0;
      if (!n) return;
      inst.clearUpdateRanges();
      inst.addUpdateRange(0, n * 4);
      inst.needsUpdate = true;
    };
    upload(this.meshes[0], this.inst, this.n);
    upload(this.meshes[1], this.instQ, this.nq);
    upload(this.meshes[2], this.instC, this.nc);
    upload(this.meshes[3], this.instCQ, this.ncq);
    if (this.instF) upload(this.meshes[4], this.instF, this.nf);
    if (this.win) for (let k = 0; k < 3; k++) if (this.win.n[k] > 0 || this.win.meshes[k].visible) upload(this.win.meshes[k], this.win.inst[k], this.win.n[k]);
  }

  private nodeBox(l: number, i: number, j: number, c: THREE.Vector3): THREE.Box3 {
    const size = NODE.size0 * 2 ** l, n = NODE.n0 >> l;
    const x0 = NODE.x0 + i * size, y1 = NODE.y1 - j * size;
    const o = this.lvlOff[l] + (j * n + i) * 2;
    const k = this.u.uExag.value;
    this.nodeTop = (this.nb[o + 1] + this.sculptUp + BED_REACH) * k;
    this.nodeSea = !this.seaNodes || this.seaNodes[o / 2] === 1;
    let lo = (this.nb[o] - this.sculptDown - BED_REACH) * k;
    const hi = (this.nb[o + 1] + this.sculptUp + BED_REACH) * k + this.u.uCarpetH.value;
    if (this.u.uCurv.value > 0) {
      const dx = Math.max(Math.abs(x0 - c.x), Math.abs(x0 + size - c.x)), dz = Math.max(Math.abs(-y1 - c.z), Math.abs(-y1 + size - c.z));
      lo -= this.u.uCurv.value * (dx * dx + dz * dz);
    }
    this.box.min.set(x0, lo, -y1);
    this.box.max.set(x0 + size, hi, -y1 + size);
    // over a cutting the mesh's vertices are moved onto the wall's line, up to 45 m from where they were
    for (const r of this.gradeRects) {
      if (x0 > r[2] || x0 + size < r[0] || y1 < r[1] || y1 - size > r[3]) continue;
      this.box.min.x -= GRADE_REACH; this.box.min.z -= GRADE_REACH; this.box.max.x += GRADE_REACH; this.box.max.z += GRADE_REACH;
      break;
    }
    return this.box;
  }

  /** the rivers' carved ground (src/render/fountain/rivers.ts), or none: heights on a grid in world x and z (`h`, 1e4
   *  where the ground is the terrain's own), from (x0, z0) every `step` m, nx by nz. The nodes over it are drawn with
   *  the cut material, which drops the terrain's pixels standing above the carved ground (the river's own ground mesh
   *  is drawn there); its program takes the river's part the first time (RIVER_CUT) */
  setRiverCut(c: { h: Float32Array; x0: number; z0: number; step: number; nx: number; nz: number } | null): void {
    const u = this.u, mc = this.cutMaterial;
    (u.uRiv.value as THREE.DataTexture | null)?.dispose();
    if (!c) { u.uRiv.value = null; u.uRivN.value.set(1, 1); this.riverBB = null; return; }
    const t = new THREE.DataTexture(c.h, c.nx, c.nz, THREE.RedFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    u.uRiv.value = t;
    u.uRivR.value.set(c.x0, c.z0, c.step);
    u.uRivN.value.set(c.nx, c.nz);
    this.riverBB = [c.x0, -(c.z0 + c.step * (c.nz - 1)), c.x0 + c.step * (c.nx - 1), -c.z0];
    // (the cut material is at the fragment shader's 16 textures: with the rivers' it leaves out gpuocean's inland water
    // frame, laid on the terrain's own painted water, which a river's carved ground does not have)
    if (mc.defines!.RIVER_CUT !== 1) { mc.defines!.RIVER_CUT = 1; mc.defines!.WATER_TEX = 0; mc.needsUpdate = true; }
  }

  /** whether the map square [x0, x1] x [y0, y1] reaches a cutting's trench, or the rivers' carved ground */
  private overCut(x0: number, y0: number, x1: number, y1: number): boolean {
    const r = this.riverBB;
    if (r && x0 <= r[2] && x1 >= r[0] && y0 <= r[3] && y1 >= r[1]) return true;
    for (const { bb, tiles } of this.cutRects) {
      if (x0 > bb[2] || x1 < bb[0] || y0 > bb[3] || y1 < bb[1]) continue;
      for (const r of tiles) if (x0 <= r[2] && x1 >= r[0] && y0 <= r[3] && y1 >= r[1]) return true;
    }
    return false;
  }

  private add(l: number, i: number, j: number): void {
    const size = NODE.size0 * 2 ** l;
    const x0 = NODE.x0 + i * size, y1 = NODE.y1 - j * size;
    const cut = l <= CUT_LEVEL && (this.cutRects.length > 0 || this.riverBB !== null) && this.nc < MAX_CUT_NODES && this.overCut(x0, y1 - size, x0 + size, y1);
    if (!cut && l === 0 && this.winAdd(0, x0, y1, size, size / P, l)) { this.drawn[l]++; return; }
    if (!cut && this.n >= MAX_NODES) return;
    const a = (cut ? this.instC : this.inst).array as Float32Array, k = (cut ? this.nc : this.n) * 4;
    a[k] = x0; a[k + 1] = y1; a[k + 2] = size / P; a[k + 3] = l;
    if (cut) this.nc++; else this.n++;
    this.drawn[l]++;
  }

  /** the area of child node (ci, cj) of a level-`l` node, drawn at level l's spacing (the patch's north-west quarter) */
  private addQuarter(l: number, ci: number, cj: number): void {
    const half = NODE.size0 * 2 ** (l - 1);
    const x0 = NODE.x0 + ci * half, y1 = NODE.y1 - cj * half;
    const cut = l <= CUT_LEVEL && (this.cutRects.length > 0 || this.riverBB !== null) && this.ncq < MAX_CUT_NODES && this.overCut(x0, y1 - half, x0 + half, y1);
    if (!cut && l === 0 && this.winAdd(1, x0, y1, half, (2 * half) / P, l)) { this.drawn[l] += 0.25; return; }
    if (!cut && this.nq >= MAX_NODES) return;
    const a = (cut ? this.instCQ : this.instQ).array as Float32Array, k = (cut ? this.ncq : this.nq) * 4;
    a[k] = x0; a[k + 1] = y1; a[k + 2] = (2 * half) / P; a[k + 3] = l;
    if (cut) this.ncq++; else this.nq++;
    this.drawn[l] += 0.25;
  }

  /** whether the quarter of a finest-level node with north-west corner (x, y1) is drawn by the level under it: in reach
   *  (`b`: its box), sculpted there or within a triangle of it, and not over a cutting or a river's carved ground, which
   *  keep the mesh they have */
  private fineQuarter(x: number, y1: number, b: THREE.Box3, c: THREE.Vector3): boolean {
    const s = FINE_SIZE, m = MESH_STEP + FINE_STEP;
    return b.distanceToPoint(c) <= this.fineRange && this.fineAtlas!.live(x - m, y1 - s - m, x + s + m, y1 + m) && !this.overCut(x, y1 - s, x + s, y1);
  }

  /**
   * The finest node (i, j), its box in this.box: true when any quarter of it is drawn by the level under the finest
   * (each triangle into four, over sculpted ground only); its other quarters are then drawn as they are. Nothing near
   * sculpted ground, or none in reach: false at once, and the node is drawn whole as ever. A few byte reads a node.
   */
  private fineNode(i: number, j: number, c: THREE.Vector3): boolean {
    if (this.fineRange <= 0 || !this.fineAtlas || this.box.distanceToPoint(c) > this.fineRange) return false;
    const f = this.fineBox.copy(this.box), s = FINE_SIZE;
    let want = 0;
    for (let q = 0; q < 4; q++) {
      const x = NODE.x0 + (2 * i + (q & 1)) * s, y1 = NODE.y1 - (2 * j + (q >> 1)) * s;
      f.min.x = x; f.max.x = x + s; f.min.z = -y1; f.max.z = -y1 + s;
      if (this.fineQuarter(x, y1, f, c)) want |= 1 << q;
    }
    if (!want) return false;
    for (let q = 0; q < 4; q++) {
      const ci = 2 * i + (q & 1), cj = 2 * j + (q >> 1);
      if (!(want & (1 << q))) { this.addQuarter(0, ci, cj); continue; }
      const x = NODE.x0 + ci * s, y1 = NODE.y1 - cj * s;
      f.min.x = x; f.max.x = x + s; f.min.z = -y1; f.max.z = -y1 + s;
      if (this.frustum.intersectsBox(f)) this.addFine(x, y1);
    }
    return true;
  }

  /** a patch of the level under the finest, its corner at (x, y1). The fourth number is -(1 + the sides, 1 north, 2 east,
   *  4 south, 8 west, that meet a cutting's coarser mesh: their vertices keep to that mesh's, so no crack opens there) */
  private addFine(x: number, y1: number): void {
    if (this.nf >= MAX_FINE) return;
    const s = FINE_SIZE;
    let sides = 0;
    if (this.cutRects.length > 0 || this.riverBB !== null) {
      if (this.overCut(x, y1, x + s, y1 + s)) sides |= 1;
      if (this.overCut(x + s, y1 - s, x + 2 * s, y1)) sides |= 2;
      if (this.overCut(x, y1 - 2 * s, x + s, y1 - s)) sides |= 4;
      if (this.overCut(x - s, y1 - s, x, y1)) sides |= 8;
    }
    if (this.winAdd(2, x, y1, s, FINE_STEP, -(1 + sides))) return;
    const a = this.instF!.array as Float32Array, k = this.nf++ * 4;
    a[k] = x; a[k + 1] = y1; a[k + 2] = FINE_STEP; a[k + 3] = -(1 + sides);
  }

  /**
   * CDLOD: a node is drawn at its LOD unless part of it lies within the next finer LOD's range; then each quarter
   * that does is refined and each that does not is drawn at this LOD
   */
  private visit(l: number, i: number, j: number, c: THREE.Vector3): void {
    const b = this.nodeBox(l, i, j, c);
    if (this.underSea() || !this.frustum.intersectsBox(b)) return;
    if (l === 0) { if (!this.fineNode(i, j, c)) this.add(l, i, j); return; }
    if (b.distanceToPoint(c) > this.range[l - 1]) { this.add(l, i, j); return; }
    for (let q = 0; q < 4; q++) {
      const ci = 2 * i + (q & 1), cj = 2 * j + (q >> 1);
      const cb = this.nodeBox(l - 1, ci, cj, c);
      if (this.underSea() || !this.frustum.intersectsBox(cb)) continue;
      if (cb.distanceToPoint(c) > this.range[l - 1]) this.addQuarter(l, ci, cj);
      else this.visit(l - 1, ci, cj, c);
    }
  }

  /** clipmap: per level a square of 2h x 2h blocks around the camera, minus the next finer level's square */
  private clipmap(c: THREE.Vector3, agl: number): void {
    const h = this.o.rings;
    let lmin = 0;
    while (lmin < NODE.levels - 1 && h * NODE.size0 * 2 ** lmin < 1.5 * agl) lmin++;
    let hole: [number, number] | null = null;               // finer level's centre in its own node units
    for (let l = lmin; l < NODE.levels; l++) {
      const size = NODE.size0 * 2 ** l, n = NODE.n0 >> l;
      const ci = 2 * Math.round((c.x - NODE.x0) / size / 2), cj = 2 * Math.round((NODE.y1 + c.z) / size / 2);
      const hi0 = hole ? (hole[0] - h) / 2 : 0, hi1 = hole ? (hole[0] + h) / 2 : 0;
      const hj0 = hole ? (hole[1] - h) / 2 : 0, hj1 = hole ? (hole[1] + h) / 2 : 0;
      for (let j = Math.max(0, cj - h); j < Math.min(n, cj + h); j++) {
        for (let i = Math.max(0, ci - h); i < Math.min(n, ci + h); i++) {
          if (hole && i >= hi0 && i < hi1 && j >= hj0 && j < hj1) continue;
          if (this.frustum.intersectsBox(this.nodeBox(l, i, j, c)) && !this.underSea()) this.add(l, i, j);
        }
      }
      if (ci - h <= 0 && cj - h <= 0 && ci + h >= n && cj + h >= n) break;     // this level covers the whole domain
      hole = [ci, cj];
    }
  }

  /** ground texture coordinates relative to the floating origin (exact: the origin is a multiple of 512 m) */
  private updateOrigin(): void {
    const o = this.origin.value;
    if (o.equals(this.lastOrigin)) return;
    this.lastOrigin.copy(o);
    for (let k = 0; k < GTILE.length; k++) {
      const t = GTILE[k], ux = o.x / t, uy = -o.z / t;
      this.u.uGOff.value[k].set(fract(ux), fract(o.z / t), fract(uy));
    }
  }
}

function heightTexture(g: HeightGrid): THREE.DataTexture {
  const tex = new THREE.DataTexture(g.data, g.w, g.h, THREE.RedIntegerFormat, THREE.UnsignedShortType);
  tex.internalFormat = 'R16UI';
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 2;
  tex.needsUpdate = true;
  return tex;
}

function coverTexture(g: Grid8): THREE.DataTexture {
  const tex = new THREE.DataTexture(g.data, g.w, g.h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.internalFormat = 'R8';
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

/** RGBA16F; texelFetch in the vertex shader (exactly the CPU's values), filtered in the fragment shader */
function coastTexture(a: CoastAtlas): THREE.DataTexture {
  const tex = new THREE.DataTexture(a.data, a.w, a.h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.internalFormat = 'RGBA16F';
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 8;
  tex.needsUpdate = true;
  return tex;
}

/** the grading's patches stacked in one RGBA16F texture (rows of patch k start at offs[k]): hi, lo, sd per mesh vertex
 *  (terrainSampler.ts GradePatch); texelFetch in the vertex shader, filtered in the fragment shader for the slope of
 *  `hi` and the distance to a cutting's edge. `hi` is zero along the borders, so nothing bleeds between patches.
 *  Its fourth channel holds the index (read texel by texel from the start, `size` its columns, rows and the texture's
 *  width): per GRADE_CELL x GRADE_CELL vertices of the mesh grid over the detail domain (125 m), the first patch whose
 *  rectangle (a vertex wider) meets them + 1, or 0. A vertex reads it once and tests only that patch and the ones
 *  after it, as gradeAt would; one with 0 tests none, so the shader can take many patches (GRADE_MAX) and ground away
 *  from every cutting pays one fetch (the fragment shader has no texture unit to spare for an index of its own). */
function gradeTexture(g: GradeField, rects: THREE.Vector4[], offs: THREE.Vector4[], detail: readonly number[], size: THREE.Vector4): THREE.DataTexture {
  const ps = g.patches.slice(0, GRADE_MAX);
  const cells = (v: number) => Math.ceil(v / g.res / GRADE_CELL) + 1;
  const iw = cells(detail[2] - g.x0), ih = cells(g.y1 - detail[1]);
  const index = new Uint8Array(iw * ih);
  ps.forEach((p, k) => {
    const c0 = Math.max(0, Math.floor((p.i0 - 1) / GRADE_CELL)), c1 = Math.min(iw - 1, Math.floor((p.i0 + p.w) / GRADE_CELL));
    const r0 = Math.max(0, Math.floor((p.j0 - 1) / GRADE_CELL)), r1 = Math.min(ih - 1, Math.floor((p.j0 + p.h) / GRADE_CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (!index[r * iw + c]) index[r * iw + c] = k + 1;
  });
  const w = Math.max(1, ...ps.map((p) => p.w));
  const h = Math.max(1, ps.reduce((a, p) => a + p.h, 0), Math.ceil(index.length / w));
  const data = new Uint16Array(w * h * 4);
  const far = THREE.DataUtils.toHalfFloat(60);
  for (let k = 2; k < data.length; k += 4) data[k] = far;
  let row = 0;
  ps.forEach((p, k) => {
    for (let j = 0; j < p.h; j++) {
      for (let i = 0; i < p.w; i++) {
        const o = ((row + j) * w + i) * 4, q = j * p.w + i;
        data[o] = THREE.DataUtils.toHalfFloat(p.hi[q]); data[o + 1] = THREE.DataUtils.toHalfFloat(p.lo[q]);
        data[o + 2] = THREE.DataUtils.toHalfFloat(p.sd[q]);
      }
    }
    rects[k].set(p.i0, p.j0, p.w, p.h);
    offs[k >> 2].setComponent(k & 3, row);
    row += p.h;
  });
  for (let t = 0; t < index.length; t++) data[t * 4 + 3] = THREE.DataUtils.toHalfFloat(index[t]);
  size.set(iw, ih, w, 0);
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.internalFormat = 'RGBA16F';
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 8;
  tex.needsUpdate = true;
  return tex;
}

function slopeTexture(levels: SlopeLevel[]): THREE.DataTexture {
  const tex = new THREE.DataTexture(levels[0].data, levels[0].w, levels[0].h, THREE.RGFormat, THREE.HalfFloatType);
  tex.internalFormat = 'RG16F';
  tex.mipmaps = levels.map((l) => ({ data: l.data, width: l.w, height: l.h })) as unknown as typeof tex.mipmaps;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 4;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------------------------------------ shaders
const f1 = (v: number) => v.toFixed(4);
/** central-difference step (m) for the coast model's slope in the fragment shader */
const CD = 3;
/**
 * The coast field's uniforms and its atlas (terrainMaps.ts coastAtlas): `coastAtlas` takes a position on the field's
 * grid in texels (texel k spans k..k+1) to the atlas, or to x < 0 where no band keeps that texel's neighbourhood (the
 * field is not there: the ground is left alone). Shared by the terrain, the grass and the GLSL sea.
 */
export const COAST_FIELD_GLSL = /* glsl */ `
  uniform highp sampler2D uCoast;
  uniform vec4 uCoastR;      // x0, y1, 1 / res, on
  uniform vec4 uCoastB;      // bounds
  uniform vec4 uCoastBand[${COAST_BANDS}];
  uniform vec4 uCoastW;      // band width (grid columns), bands, grid width, grid height
  vec2 coastAtlas(vec2 g) {
    if (g.x < 0.5 || g.y < 0.5 || g.x > uCoastW.z - 0.5 || g.y > uCoastW.w - 0.5) return vec2(-1.0);
    int b = int(clamp(floor((g.x - 0.5) / uCoastW.x), 0.0, uCoastW.y - 1.0));
    vec4 bd = uCoastBand[b];
    float r = g.y - bd.y;
    if (r < 1.0 || r > bd.w - 1.0) return vec2(-1.0);
    return vec2(g.x - bd.x, bd.z + r);
  }`;

/** the coast model on one sample of the field: mirrors terrainSampler.ts coastModel */
const COAST_GLSL = /* glsl */ `
  ${COAST_FIELD_GLSL}
  #if SEA_BED > 0
  ${BEACH_GLSL}
  #endif
  float coastFade(vec2 p) {
    float e = min(min(p.x - uCoastB.x, uCoastB.z - p.x), min(p.y - uCoastB.y, uCoastB.w - p.y));
    return smoothstep(0.0, ${f1(COAST.edge)}, e);
  }
  float coastModel(float base, vec4 c, float fade) {
    #if SEA_BED > 0
    // (the surf's: a real beach's bed under the water, water/beachGlsl.ts)
    float wb = (c.x > 0.0 ? 1.0 - smoothstep(${f1(COAST.beachIn)}, ${f1(COAST.beachOut)}, c.x) : 1.0 - smoothstep(${f1(BEACH_NEAR)}, ${f1(BEACH_REACH)}, -c.x)) * fade;
    float h = wb > 0.0 ? base + ((c.x > 0.0 ? c.x * ${f1(COAST.up)} : -beachDepth(-c.x)) - base) * wb : base;
    #else
    float wb = (1.0 - smoothstep(${f1(COAST.beachIn)}, ${f1(COAST.beachOut)}, abs(c.x))) * fade;
    float h = base + ((c.x > 0.0 ? c.x * ${f1(COAST.up)} : c.x * ${f1(COAST.down)}) - base) * wb;
    #endif
    float rise = c.z - c.w;
    float f = clamp(${f1(COAST.bluffK)} * rise, ${f1(COAST.fMin)}, ${f1(COAST.fMax)});
    float hb = c.w + rise * smoothstep(-0.5, 0.5, c.y / f);
    float lo = min(h, hb), hi = max(h, hb);
    float hs = lo + (hi - lo) * smoothstep(-2.0, 2.0, c.y);
    float w = smoothstep(1.0, 3.0, rise) * (1.0 - smoothstep(f * 0.5 + 10.0, f * 0.5 + 70.0, c.y))
            * smoothstep(-(f * 0.5 + 90.0), -(f * 0.5 + 40.0), c.y) * fade;
    return h + (hs - h) * w;
  }`;

/** the grading: mirrors terrainSampler.ts gradeAt (hi, lo and sd linear on the finest mesh's own triangles; the ground
 *  is lo inside a cutting's edge, hi outside it). gradeSnap moves a vertex within reach of that edge onto it, so the
 *  step is drawn as a vertical face. For the fragment shader: the slope of hi (east, north) and the distance to the
 *  edge, from the filtered texture. */
export const GRADE_GLSL = /* glsl */ `
  #if GRADE_N > 0
  uniform highp sampler2D uGrade;       // per mesh vertex: hi, lo, sd
  uniform vec3 uGrQ;                    // mesh grid: x0, y1, 1 / res
  uniform vec4 uGrR[GRADE_N];           // per patch: i0, j0, w, h
  uniform vec4 uGrO[(GRADE_N + 3) / 4]; // its first row in the texture, four a vector
  uniform vec4 uGrX;                    // the index in the texture's fourth channel: its columns, rows; the texture's width
  float grO(int k) { return uGrO[k >> 2][k & 3]; }
  // the first patch a point on the mesh grid (f) can be in (GRADE_N: none near it)
  int gradeFirst(vec2 f) {
    ivec2 c = ivec2(floor(f / ${GRADE_CELL.toFixed(1)}));
    int iw = int(uGrX.x), tw = int(uGrX.z);
    if (c.x < 0 || c.y < 0 || c.x >= iw || c.y >= int(uGrX.y)) return GRADE_N;
    int t = c.y * iw + c.x;
    int k = int(texelFetch(uGrade, ivec2(t % tw, t / tw), 0).a + 0.5);
    return k == 0 ? GRADE_N : k - 1;
  }
  vec3 gradeF(vec2 p) {
    vec2 f = vec2(p.x - uGrQ.x, uGrQ.y - p.y) * uGrQ.z;
    int k0 = gradeFirst(f);
    for (int k9 = 0; k9 < GRADE_N; k9++) {
      int k = k0 + k9;
      if (k >= GRADE_N) break;
      vec4 r = uGrR[k];
      vec2 q = f - r.xy;
      if (q.x >= 0.0 && q.y >= 0.0 && q.x <= r.z - 1.0 && q.y <= r.w - 1.0) {
        vec2 c = min(floor(q), r.zw - 2.0), t = q - c;
        ivec2 i = ivec2(c) + ivec2(0, int(grO(k) + 0.5));
        vec3 tr = texelFetch(uGrade, i + ivec2(1, 0), 0).rgb, bl = texelFetch(uGrade, i + ivec2(0, 1), 0).rgb;
        if (t.x + t.y <= 1.0) { vec3 tl = texelFetch(uGrade, i, 0).rgb; return tl + (tr - tl) * t.x + (bl - tl) * t.y; }
        vec3 br = texelFetch(uGrade, i + ivec2(1, 1), 0).rgb;
        return br + (bl - br) * (1.0 - t.x) + (tr - br) * (1.0 - t.y);
      }
    }
    return vec3(0.0, 0.0, 1e4);
  }
  float gradeOf(vec3 g) { return g.z < 0.0 ? g.y : g.x; }
  // a vertex near a cutting's edge (f = gradeF(p), |f.z| within reach): p goes onto the edge and g is the grading of
  // its own side there
  bool gradeSnap(inout vec2 p, vec3 f, out float g) {
    g = 0.0;
    float e = 1.0 / uGrQ.z;
    vec2 gr = vec2(gradeF(p + vec2(e, 0.0)).z - gradeF(p - vec2(e, 0.0)).z, gradeF(p + vec2(0.0, e)).z - gradeF(p - vec2(0.0, e)).z);
    float gl = length(gr);
    if (gl < 1e-4) return false;
    gr /= gl;
    vec2 q = p - gr * f.z;
    q -= gr * gradeF(q).z;                // once more: the field is piecewise linear
    vec3 fq = gradeF(q);
    if (abs(fq.x - fq.y) < 0.05) return false;        // no step here (the cutting has run out)
    p = q;
    g = f.z < 0.0 ? fq.y : fq.x;
    return true;
  }
  // the cutting at p: the signed distance to its edge and the floor's grading (lo), from the filtered texture
  vec2 gradeFloor(vec2 p) {
    vec2 f = vec2(p.x - uGrQ.x, uGrQ.y - p.y) * uGrQ.z;
    vec2 sz = vec2(textureSize(uGrade, 0));
    int k0 = gradeFirst(f);
    for (int k9 = 0; k9 < GRADE_N; k9++) {
      int k = k0 + k9;
      if (k >= GRADE_N) break;
      vec4 r = uGrR[k];
      vec2 q = f - r.xy;
      if (q.x >= 0.0 && q.y >= 0.0 && q.x <= r.z - 1.0 && q.y <= r.w - 1.0) return texture(uGrade, (q + vec2(0.5, 0.5 + grO(k))) / sz).bg;
    }
    return vec2(1e4, 0.0);
  }
  vec3 gradeSlope(vec2 p) {
    vec2 f = vec2(p.x - uGrQ.x, uGrQ.y - p.y) * uGrQ.z;
    vec2 sz = vec2(textureSize(uGrade, 0));
    int k0 = gradeFirst(f);
    for (int k9 = 0; k9 < GRADE_N; k9++) {
      int k = k0 + k9;
      if (k >= GRADE_N) break;
      vec4 r = uGrR[k];
      vec2 q = f - r.xy;
      if (q.x >= 0.0 && q.y >= 0.0 && q.x <= r.z - 1.0 && q.y <= r.w - 1.0) {
        vec2 uv = (q + vec2(0.5, 0.5 + grO(k))) / sz;
        vec2 c = texture(uGrade, uv).rb;
        return vec3(vec2(texture(uGrade, uv + vec2(1.0 / sz.x, 0.0)).r - c.x, texture(uGrade, uv - vec2(0.0, 1.0 / sz.y)).r - c.x) * uGrQ.z, c.y);
      }
    }
    return vec3(0.0, 0.0, 1e4);
  }
  #endif`;

/** the editor's sculpting (src/gen/sculpt.ts, src/render/sculptAtlas.ts): metres added at p and their slope east and
 *  north; mirrors SculptField.at (bilinear on the 3.9 m lattice: the atlas's own filtering). One fetch where a block
 *  is not sculpted. Not in the shaders at all without sculpting (SCULPT 0). */
export const SCULPT_GLSL = /* glsl */ `
  #if SCULPT > 0
  uniform highp sampler2D uSculpt;      // per tile texel: metres, slope east, slope north; texel (ci, cj) of slot 0: the block's slot
  uniform vec4 uScQ;                    // west and south edges of the block grid, block size, tiles a row of the texture
  uniform vec2 uScG;                    // blocks east and north
  vec3 sculptAt(vec2 p) {
    vec2 b = (p - uScQ.xy) / uScQ.z, bi = floor(b);
    if (bi.x < 0.0 || bi.y < 0.0 || bi.x >= uScG.x || bi.y >= uScG.y) return vec3(0.0);
    float s = texelFetch(uSculpt, ivec2(bi), 0).r;
    if (s < 0.5) return vec3(0.0);
    float k = floor(s + 0.5);
    vec2 o = vec2(mod(k, uScQ.w), floor(k / uScQ.w)) * ${SCULPT_P}.0;
    vec2 f = min((b - bi) * ${SCULPT_N}.0, vec2(${SCULPT_N}.0));
    return texture(uSculpt, (o + f + 0.5) / vec2(textureSize(uSculpt, 0))).rgb;
  }
  #endif`;

/** how far the ground laid flat under the roads moves at most (m): the nodes' culling boxes grow by it */
const BED_REACH = FLAT_TOL * 2;

/** an empty bed (no chunk has a tile): one zero texel */
function emptyBed(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return t;
}

/** The ground laid flat under the roads (src/render/bedAtlas.ts, mirrors RoadBed.corner and RoadBed.at): metres added
 *  at a mesh corner (bedAt: p at the corner, or the corner nearest it), and flat between three corners (bedFlat). */
export const BED_GLSL = /* glsl */ `
  uniform highp sampler2D uBed;         // first uBedT tile rows: texel (ci, cj) the chunk's slot + 1; then 64 x 64 tiles, row 0 the north edge
  uniform vec4 uBedQ;                   // detail domain's west and north edges, chunks east and north
  uniform float uBedT;
  float bedCorner(ivec2 c) {
    if (c.x < 0 || c.y < 0) return 0.0;
    ivec2 b = c / ${BED_N};
    int gy = int(uBedQ.w);
    if (b.x >= int(uBedQ.z) || b.y >= gy) return 0.0;
    float s = texelFetch(uBed, ivec2(b.x, gy - 1 - b.y), 0).r;
    if (s < 0.5) return 0.0;
    int k = int(s + 0.5) - 1;
    return texelFetch(uBed, ivec2(k % ${BED_PER_ROW}, int(uBedT) + k / ${BED_PER_ROW}) * ${BED_N} + c - b * ${BED_N}, 0).r;
  }
  float bedAt(vec2 p) {
    return bedCorner(ivec2(floor(vec2(p.x - uBedQ.x, uBedQ.y - p.y) / ${MESH_STEP} + 0.5)));
  }
  float bedFlat(vec2 p) {
    vec2 f = vec2(p.x - uBedQ.x, uBedQ.y - p.y) / ${MESH_STEP}, fi = floor(f), t = f - fi;
    ivec2 i = ivec2(fi);
    if (t.x + t.y <= 1.0) { float tl = bedCorner(i); return tl + (bedCorner(i + ivec2(1, 0)) - tl) * t.x + (bedCorner(i + ivec2(0, 1)) - tl) * t.y; }
    float br = bedCorner(i + ivec2(1, 1));
    return br + (bedCorner(i + ivec2(0, 1)) - br) * (1.0 - t.x) + (bedCorner(i + ivec2(1, 0)) - br) * (1.0 - t.y);
  }`;

/** heights: mirrors TerrainSampler.heightAt (Catmull-Rom on u16 samples, ring outside the detail domain, cross-fade,
 * the coast model, the grading) */
export const HEIGHT_GLSL = /* glsl */ `
  uniform highp usampler2D uHD;
  uniform highp usampler2D uHR;
  uniform vec4 uDRect;      // detail heightmap: x0, y1, 1 / res
  uniform vec4 uRRect;
  uniform vec4 uDB;         // detail domain x0, y0, x1, y1
  uniform vec2 uHQ;         // hOffset, hStep
  uniform float uExag;
  float bicubicH(highp usampler2D t, vec4 rect, vec2 p) {
    ivec2 mx = textureSize(t, 0) - 1;
    vec2 f = vec2(p.x - rect.x, rect.y - p.y) * rect.z - 0.5;
    vec2 fi = floor(f), u = f - fi, u2 = u * u, u3 = u2 * u;
    vec2 w0 = 0.5 * (-u3 + 2.0 * u2 - u), w1 = 0.5 * (3.0 * u3 - 5.0 * u2 + 2.0);
    vec2 w2 = 0.5 * (-3.0 * u3 + 4.0 * u2 + u), w3 = 0.5 * (u3 - u2);
    ivec2 b = ivec2(fi) - 1;
    int x0 = clamp(b.x, 0, mx.x), x1 = clamp(b.x + 1, 0, mx.x), x2 = clamp(b.x + 2, 0, mx.x), x3 = clamp(b.x + 3, 0, mx.x);
    float acc = 0.0;
    for (int k = 0; k < 4; k++) {
      int y = clamp(b.y + k, 0, mx.y);
      float row = float(texelFetch(t, ivec2(x0, y), 0).r) * w0.x + float(texelFetch(t, ivec2(x1, y), 0).r) * w1.x
                + float(texelFetch(t, ivec2(x2, y), 0).r) * w2.x + float(texelFetch(t, ivec2(x3, y), 0).r) * w3.x;
      acc += row * (k == 0 ? w0.y : k == 1 ? w1.y : k == 2 ? w2.y : w3.y);
    }
    return uHQ.x + uHQ.y * acc;
  }
  float terrainBase(vec2 p) {
    float e = min(min(p.x - uDB.x, uDB.z - p.x), min(p.y - uDB.y, uDB.w - p.y));
    float h;
    if (e <= 0.0) h = bicubicH(uHR, uRRect, p);
    else {
      h = bicubicH(uHD, uDRect, p);
      if (e < ${EDGE_FADE.toFixed(1)}) {
        float k = e / ${EDGE_FADE.toFixed(1)};
        k = k * k * (3.0 - 2.0 * k);
        h = bicubicH(uHR, uRRect, p) * (1.0 - k) + h * k;
      }
    }
    return h;
  }
  ${COAST_GLSL}
  #if SEA_BED > 0
  ${SHORE_MAP_GLSL}
  #endif
  // mirrors terrainSampler.ts coastHeight: the same four texels, bilinear in float; a texel the CPU does not store
  // (|dw| = COAST_NONE) leaves the ground alone, as on the CPU
  float coastH(float base, vec2 p) {
    if (uCoastR.w < 0.5) return base;
    vec2 g = vec2(p.x - uCoastR.x, uCoastR.y - p.y) * uCoastR.z;
    vec2 a = coastAtlas(g);
    if (a.x < 0.0) return base;
    vec2 f = a - 0.5;                    // (the atlas is the grid shifted by whole texels: the same weights)
    ivec2 i = ivec2(floor(f));
    vec2 t = f - floor(f);
    vec4 c00 = texelFetch(uCoast, i, 0), c10 = texelFetch(uCoast, i + ivec2(1, 0), 0);
    vec4 c01 = texelFetch(uCoast, i + ivec2(0, 1), 0), c11 = texelFetch(uCoast, i + ivec2(1, 1), 0);
    if (max(max(abs(c00.x), abs(c10.x)), max(abs(c01.x), abs(c11.x))) > 1000.0) return base;
    vec4 c = (c00 * (1.0 - t.x) + c10 * t.x) * (1.0 - t.y) + (c01 * (1.0 - t.x) + c11 * t.x) * t.y;
    #if SEA_BED > 0
    if (c.x < -8.0 && c.x > ${f1(-BEACH_REACH)}) { gBeach = vec3(1.0, 0.0, 0.0); shoreAt(p); }
    #endif
    return coastModel(base, c, coastFade(p));
  }`;

function patchVertex(vs: string): string {
  return vs
    .replace('#include <common>', /* glsl */ `#include <common>
      attribute vec4 aNode;       // west x, north y, grid spacing, LOD
      uniform vec2 uMorph[${NODE.levels}];
      uniform float uCheb;
      uniform float uCurv;
      uniform vec3 uOrigin;
      uniform sampler2D uCover;
      uniform float uCarpetH;
      uniform float uFadeR;
      uniform float uSeaCull;
      uniform sampler2D uSeaMask;
      varying vec3 vRel;
      varying vec2 vLoc;
      varying float vBase;
      #if SCULPT > 0
      varying vec2 vScl;
      #endif
      #if SEA_BED > 0
      varying vec3 vBeach;
      #endif
      ${HEIGHT_GLSL}
      ${BED_GLSL}
      ${GRADE_GLSL}
      ${SCULPT_GLSL}
      #if SCULPT > 0 && SCULPT_FINE > 0
      uniform vec2 uFineM;        // the level under the finest: where its sculpted detail starts to go, 1 / how far
      // a corner of the finest level, as that level has it before the sculpting: the heightmaps, the coast, the grading,
      // the ground laid flat under the roads; b the bare height
      float fineCorner(vec2 p, out float b) {
        b = terrainBase(p);
        #if GRADE_N > 0
        return (coastH(b, p) + gradeOf(gradeF(p)) + bedAt(p)) * uExag;
        #else
        return (coastH(b, p) + bedAt(p)) * uExag;
        #endif
      }
      #endif`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
    .replace('#include <begin_vertex>', /* glsl */ `
      vec2 gi = position.xz;
      float sp = aNode.z;
      vec2 p0 = vec2(aNode.x + gi.x * sp, aNode.y - gi.y * sp);
      vec3 dc;
      vec2 gm, pl, pc, snap = vec2(0.0);
      float bl, h;
      #if SCULPT > 0 && SCULPT_FINE > 0
      bool sculptedHere = false;
      if (aNode.w < -0.5) {
        // The level under the finest, over sculpted ground (fineNode): each triangle of the finest level into four by
        // its edges' midpoints. Unsculpted ground stays on the finest level's triangles exactly (a new corner is the mean
        // of the two corners of the edge it halves, never the heightmaps' own curve, which stands up to 7 cm off them);
        // the atlas's metres at a new corner carry that curve where there is sculpting (src/gen/sculpt.ts drawnSculpt),
        // so sculpted ground stands where the sculptor set it. Past 3/4 of the reach it goes over to what the finest
        // level draws, and at the end this is that level's surface.
        vec2 odd = fract(gi * 0.5) * 2.0;
        bool half2 = odd.x + odd.y > 1.5;       // the middle of a cell: it halves the cell's diagonal, tr-bl
        vec2 ga = half2 ? gi + vec2(1.0, -1.0) : gi - odd;
        vec2 pa = vec2(aNode.x + ga.x * sp, aNode.y - ga.y * sp);
        float ba;
        float ha = fineCorner(pa, ba);
        vec3 sa = sculptAt(pa), sl = sa;
        float hs = ha;
        bl = ba;
        gm = gi;
        pl = p0;
        if (odd.x + odd.y > 0.5) {
          vec2 gb = half2 ? gi + vec2(-1.0, 1.0) : gi + odd;
          vec2 pb = vec2(aNode.x + gb.x * sp, aNode.y - gb.y * sp);
          float bb;
          float hb = fineCorner(pb, bb);
          vec3 sb = sculptAt(pb), sm = sculptAt(p0);
          hs = 0.5 * (ha + hb);
          bl = 0.5 * (ba + bb);
          dc = vec3(p0.x, hs, -p0.y) - cameraPosition;
          float mk = clamp((length(dc) - uFineM.x) * uFineM.y, 0.0, 1.0);
          // on the patch's edge: towards a neighbour that may be the finest level. Where that is, or where nothing is
          // sculpted, the vertex goes onto its first corner, along the edge, so the two meshes have the same vertices
          // there and no crack can open (inside a patch vertices stay put: moved, triangles would fold)
          bool edge = gi.x < 0.5 || gi.y < 0.5 || gi.x > ${P - 0.5} || gi.y > ${P - 0.5};
          if (edge) {
            int sides = int(0.5 - aNode.w) - 1;
            if ((gi.y < 0.5 && (sides & 1) != 0) || (gi.x > ${P - 0.5} && (sides & 2) != 0)
                || (gi.y > ${P - 0.5} && (sides & 4) != 0) || (gi.x < 0.5 && (sides & 8) != 0)) mk = 1.0;
          }
          sl = mix(sm, 0.5 * (sa + sb), mk);
          if (edge && (mk >= 1.0 || max(abs(sm.x), max(abs(sa.x), abs(sb.x))) < 0.002)) {
            gm = ga;
            pl = pa;
            hs = ha;
            bl = ba;
            sl = sa;
          }
        }
        dc = vec3(pl.x, hs, -pl.y) - cameraPosition;
        pc = pl;
        h = hs + sl.x * uExag;
        vBase = bl;
        vScl = sl.yz * uExag;
        sculptedHere = abs(sl.x) > 0.002;
      } else
      #endif
      {
      float b0 = terrainBase(p0);
      #if GRADE_N > 0
      vec3 g0 = gradeF(p0);
      float h0 = (coastH(b0, p0) + gradeOf(g0)) * uExag;
      #else
      float h0 = coastH(b0, p0) * uExag;
      #endif
      dc = vec3(p0.x, h0, -p0.y) - cameraPosition;
      float dm = uCheb > 0.5 ? max(abs(dc.x), abs(dc.z)) : length(dc);
      vec2 mp = uMorph[int(aNode.w + 0.5)];
      float mk = clamp((dm - mp.x) * mp.y, 0.0, 1.0);
      // odd vertices slide west / north onto the next LOD's grid
      vec2 odd = fract(gi * 0.5) * 2.0;
      gm = gi - odd * mk;
      pl = vec2(aNode.x + gm.x * sp, aNode.y - gm.y * sp);
      bool moved = mk > 0.0 && odd.x + odd.y > 0.0;
      pc = pl;                             // (where it stands on the grid, before a cutting's wall takes it: the bed's)
      bl = moved ? terrainBase(pl) : b0;
      #if GRADE_N > 0
      vec3 gl = moved ? gradeF(pl) : g0;
      h = moved ? (coastH(bl, pl) + gradeOf(gl)) * uExag : h0;
      // the walls of a cutting: vertices within an edge's length of its edge stand on it (the two finest levels)
      if (sp < 20.0 && abs(gl.z) < 1.4143 * sp * (1.0 + mk)) {
        vec2 q = pl;
        float gq;
        if (gradeSnap(q, gl, gq)) {
          snap = q - pl;
          pl = q;
          bl = terrainBase(pl);
          h = (coastH(bl, pl) + gq) * uExag;
        }
      }
      #else
      h = moved ? coastH(bl, pl) * uExag : h0;
      #endif
      // the ground laid flat under the roads (TerrainSampler.heightAt's bed): at the vertex's own mesh corner, on every
      // level (a block laid flat at 2^L cells is exactly level L's two triangles there, so each level draws the blocks
      // as coarse as itself and finer ones on their planes); a vertex sliding onto the next level's grid follows the
      // finest triangles as it goes, so it meets that level's vertex where it lands
      h += (moved ? bedFlat(pc) : bedAt(pc)) * uExag;
      vBase = bl;
      #if SCULPT > 0
      // the editor's sculpting, last (TerrainSampler.heightAt): its slope goes to the fragment shader's normal
      vec3 sc = sculptAt(pl);
      h += sc.x * uExag;
      vScl = sc.yz * uExag;
      #if SCULPT_FINE > 0
      sculptedHere = abs(sc.x) > 0.002;
      #endif
      #endif
      }
      // the built-up carpet rises where the buildings have streamed out (they dither out by 0.99 of the radius)
      {
        float cfade = clamp((length(vec2(pl.x - cameraPosition.x, -pl.y - cameraPosition.z)) - uFadeR) / (0.25 * uFadeR), 0.0, 1.0);
        if (cfade > 0.0) {
          // (over the ring's extent: the coverage may be coarser than the ring's heights, 125 m since 15 Oct 2026)
          vec2 cuv = vec2(pl.x - uRRect.x, uRRect.y - pl.y) * uRRect.z / vec2(textureSize(uHR, 0));
          h += uCarpetH * cfade * textureLod(uCover, cuv, 0.0).r;
        }
      }
      vec3 transformed = vec3(pl.x, h, -pl.y);
      vRel = vec3((aNode.x - uOrigin.x) + gm.x * sp + snap.x, h, (-aNode.y - uOrigin.z) + gm.y * sp - snap.y);
      vLoc = pl;
      #if SEA_BED > 0
      vBeach = gBeach;
      #endif
      transformed.y -= uCurv * dot(dc.xz, dc.xz);`)
    // under the sea (setSeaCull): the margin grows with the grid spacing by more than the bed can rise over a triangle
    // (it shelves at 1:29 at most), so a vertex put away takes no triangle that reaches the waterline with it
    .replace('#include <project_vertex>', `#include <project_vertex>
      if (projectionMatrix[3][3] < 0.5) {
        float back = ${f1(GROUND_BACK)};
        #if SCULPT > 0 && SCULPT_FINE > 0
        // Roads over sculpted ground lie on the shape the level under the finest draws. Where that level goes over to the
        // coarser mesh with distance, the mesh can stand over the road between its corners (by 20 cm on the sculpts of
        // Nov 2026) and broke it into dashes from the air: sculpted ground goes back this far in depth there, and nowhere
        // else.
        if (sculptedHere) back += ${f1(FINE_BACK)} * clamp((length(dc) - uFineM.x) * uFineM.y, 0.0, 1.0);
        #endif
        // The vertex moved out along its own ray from the eye: the same pixel, \`back\` further (times the cosine off the
        // view's axis), and a triangle reaching behind the eye still lies behind the one it was everywhere in front. The
        // depth was pushed in clip space before (z less P[3][2] * back / (w + back)), exact at a vertex but not across a
        // triangle: a corner just behind the eye (w a little under 0) took a large push the other way, and the big
        // triangles round a low camera came forward over the roads and the kerbs beside it as bare earth (Kobina, 3 Dec
        // 2026: "places where I reshaped the curbs and they revealed dirt below instead of the tarred road continuing")
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 + back / max(length(mvPosition.xyz), 1e-3)), 1.0);
      }
      if (h < uSeaCull - 0.09 * sp
          && textureLod(uSeaMask, vec2(pl.x - uRRect.x, uRRect.y - pl.y) * uRRect.z / vec2(textureSize(uSeaMask, 0)), 0.0).r > 0.99)
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`);
}

// Texture units, counted in the running game on 12 Oct 2026 (WebGL gives a fragment shader 16): this fragment shader
// uses 14 on Low and Medium (the two slope maps, three macro textures, the class map, three ground arrays, the night
// texture, the coast and grade fields, three's environment map and its DFG table) and, with gpuocean's water frame
// and the sun's shadow atlas, 16 of 16 on High and Ultra. There is no room for another sampler there: one more and
// the program does not link. Before adding one, take one out or put two in one texture. (The vertex shader's five
// are counted apart: heights x2, cover, coast, grade.)
const FRAG_PARS = /* glsl */ `
  #if GROUND_DETAIL > 0
  #define GROUND_SOFT 0.26
  // (one soil into another, G_CELL: the pick's width, and how far the half-metre wobble and the stones move its line.
  // Medium has no 1 m noise in the dirt and no grade, and at High's narrow pick its laterite in a yard of earth was a
  // hard dark-red stain with a spattered edge, drops of it round the patch; wider and moved less, the edge is soft and
  // still not the smear of before 5 Dec. Kobina, 6 Dec 2026: "Yes, soften it")
  #if GROUND_DETAIL > 1
  #define SOIL_SOFT 0.05
  #define SOIL_WOB 0.9
  #define SOIL_STONE 0.37
  #else
  #define SOIL_SOFT 0.2
  #define SOIL_WOB 0.45
  #define SOIL_STONE 0.2
  #endif
  uniform sampler2D uLook;
  uniform vec4 uLookR;
  uniform float uLookOn;
  ${GROUND_PARS}
  #else
  #define GROUND_SOFT 0.16
  #endif
  uniform sampler2D uSlD;
  #if SAND_WIN == 0
  uniform sampler2D uSlR;
  #endif
  uniform vec4 uDB;
  uniform vec4 uRB;
  uniform float uExag;
  uniform float uRelief;
  uniform sampler2D uMacC;
  uniform sampler2D uMacG;
  #if SAND_WIN == 0
  uniform sampler2D uMacR;
  #endif
  uniform float uMacGOn;
  uniform float uRoadNear;
  uniform float uMacSat;
  uniform vec3 uMacWarm;
  uniform float uMacBG;
  uniform vec4 uWater;
  #if WATER_TEX > 0
  uniform sampler2D uWaterTex;           // gpuocean's inland water frame (presets that have it: TerrainOptions.water)
  uniform vec2 uWaterRes;
  uniform float uWaterGain;
  #endif
  uniform float uWaterOn;
  uniform float uWaterMark;
  uniform float uWaterOwn;
  #if RAIN_RINGS > 0
  uniform vec3 uRainOn;
  ${RAIN_RINGS_GLSL}
  #endif
  uniform float uBedRelief;
  // (the bed of sand: where the surf's shore is, and on Low and Medium, which have no gpuocean, while the eye is under their
  // plain sheet: water/plainUnder.ts. The photograph of the sea lay there, a dark smear with nothing on it, 25 Dec 2026)
  #if SEA_BED > 0 || WATER_TEX == 0
  #define BED_SAND 1
  ${SEA_BED_GLSL}
  #else
  #define BED_SAND 0
  #endif
  #if WATER_TEX == 0
  uniform vec2 uCaust;                   // the net of light the waves throw on the bed: how strong, its clock (s)
  ${SEA_NET_GLSL}
  #endif
  #if SEA_BED > 0
  uniform float uTide;                   // m over the mean sea
  varying vec3 vBeach;
  // how much of a shadow of the sun the water over the bed takes out of it: it throws the light about, and the lit sand all
  // round lights it from the side (as a boat's own shade, gpuocean/surfGlsl.ts hullShade1: Kobina, 24 Dec 2026)
  float gSeaSoft = 0.0;
  #endif
  uniform highp usampler2D uCls;
  uniform float uClsOn;
  #if PAINT > 0
  // the painted classes' colours (src/gen/groundPaint.ts PAINT_CLASSES), linear
  const vec3 GPAL[9] = vec3[9](${PAINT_CLASSES.map((c) => { const k = new THREE.Color(c.colour); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; }).join(', ')});
  #endif
  uniform mediump sampler2DArray uGAlb;
  uniform mediump sampler2DArray uGNrm;
  uniform mediump sampler2DArray uGOrm;
  uniform float uGTex;
  ${FADE_GLSL}
  uniform float uSplat1;
  uniform float uSplatNear;
  #if GRASS > 0
  uniform vec4 uGrass;
  uniform vec4 uWindAir;
  ${GRASS_GLSL}
  uniform vec4 uGDry;                    // All grass's withering (grassGlsl.ts grassWither)
  #if PAINT > 0
  ${TURF_MAP_GLSL}
  ${TURF_LOOK_GLSL}
  #endif
  #endif
  #if GRASS_CANOPY > 0
  ${GRASS_CANOPY_GLSL}
  #endif
  uniform vec3 uGOff[${GTILE.length}];
  uniform float uGTile[${GTILE.length}];
  uniform vec3 uOrigin;
  uniform float uNight;
  #if RIVER_CUT > 0
  uniform sampler2D uRiv;
  uniform vec3 uRivR;
  uniform vec2 uRivN;
  ${RIVER_CUT_FN}
  #endif
  ${HAZE_PARS}
  varying vec3 vRel;
  varying vec2 vLoc;
  varying float vBase;
  #if SCULPT > 0
  varying vec2 vScl;
  #endif
  ${STREETLIGHT_GLSL}
  ${COAST_GLSL}
  ${GRADE_GLSL}
  float ghash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float gnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(ghash(i), ghash(i + vec2(1,0)), u.x), mix(ghash(i + vec2(0,1)), ghash(i + vec2(1,1)), u.x), u.y); }
  // gnoise(p) (x) with its gradient by p (yz): the same four hashes
  vec3 gnoised(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
    float a = ghash(i), b = ghash(i + vec2(1,0)), c = ghash(i + vec2(0,1)), d = ghash(i + vec2(1,1)), k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx)); }
  float glum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  uniform float uGGain[${GTILE.length}];
  // one ground layer: albedo relative to the layer's mean (so the Sentinel colour keeps the hue), tangent normal, ORM
  // (its blue the scan's height), and the scan's own colour (ab) with its mean (mean): close up the ground is the scan's
  // colour, not the 10 m photograph's (GROUND_DETAIL)
  // (the ground's metres' derivatives on the screen, set once a pixel before any layer is read: a layer is read in
  // branches, where a derivative is not to be taken)
  vec2 gDx, gDy;
  ${ANTI_TILE_GLSL}
  ${SAND_PARS}
  vec3 gLayer(int li, vec2 rel, AtHex hx, bool near, out vec3 tn, out vec3 orm, out vec3 ab, out vec3 mean) {
    float tile = uGTile[li];
    vec2 uv = rel / tile + uGOff[li].xz, dx = gDx / tile, dy = gDy / tile;
    // (never the tile plainly: the hex grid's cells round the pixel each read it shifted and turned their own way,
    // src/render/antiTile.ts; uv + the whole tiles of the floating origin is the world's coordinate. The wet sand's
    // streaks run down the beach: shifted only)
    AtS at = atAt(hx, uv, floor(vec2(uOrigin.x, -uOrigin.z) / tile - uGOff[li].xz + 0.5), li != ${GL_WET});
    float L = float(li);
    mean = textureLod(uGAlb, vec3(0.5, 0.5, L), 12.0).rgb;
    vec3 a; AT_ALBM(a, at, uGAlb, L, dx, dy, mean);
    // (the normal and the ORM from every cell that shows where the normal matters, up close; else the strongest's)
    vec4 n4, o4;
    if (near) { AT_NRM3(n4, at, uGNrm, L, dx, dy); AT_TEX3(o4, at, uGOrm, L, dx, dy); }
    else { AT_NRM1(n4, at, uGNrm, L, dx, dy); AT_TEX1(o4, at, uGOrm, L, dx, dy); }
    tn = vec3(n4.xy, n4.z * 2.0 - 1.0);
    orm = o4.rgb;
    // (bare earth and the sparse ground warmer: Accra's ground is the laterite of its roads, greyed, not a tan of its own)
    vec3 hue = li == 1 || li == 4 ? vec3(1.12, 0.96, 0.82) : vec3(1.0);
    ab = a * uGGain[li] * hue;
    vec3 rc = a / max(mean, vec3(0.02));
    vec3 rel0 = clamp(mix(vec3(glum(a) / max(glum(mean), 0.02)), rc, 0.35), 0.3, 2.2);
    mean *= uGGain[li] * hue;
    return rel0;
  }
  // a cell's ground: its class's layer and, with GROUND_DETAIL, a second where two kinds of one ground meet (the scan
  // with the higher stones and clods comes through the other). gx: how much of the stained concrete, of the wet sand and
  // of the shingle there is here, and the border noise
  // (the packed sand's light and dark, most of its colour the sand's own: compressed, the scan is blotched with pink and
  // green, and the lift to the dry sand's colour made them stronger, a mauve beach with green flecks on Medium, 22 Dec 2026)
  #define G_GREY(M, AB, ME) { M = mix(vec3(glum(M)), M, 0.25); AB = mix(ME * (glum(AB) / max(glum(ME), 0.001)), AB, 0.25); }
  vec3 gCell(int ci, vec2 rel, AtHex hx, bool near, vec4 gx, out vec3 tn, out vec3 orm, out vec3 ab, out vec3 mean) {
    #if SAND_KINDS > 0${SAND_CELL}
    #endif
    int la = ci;
    #if GROUND_DETAIL > 0
    float xm = 0.0, x0 = 0.0; int xl = 0; bool two = false;
    if (ci == 8) { xm = gx.x; xl = ${GL_CONC2}; }
    else if (ci == 5 && gx.y > 0.0) { xm = gx.y; xl = ${GL_WET}; }
    else if (ci == 5 && gx.z > 0.0) { xm = gx.z; xl = ${GL_SHINGLE}; }
    // (the scans' own heights and light and dark move the edge between the two by GX_SCAN at most, so further from it
    // than that only the one that shows is read. Both were read wherever there was any of the second: 0.4 ms a screen
    // of slab at 1080p, 4 Dec 2026)
    const float GX_SCAN = 0.4;
    if (xm > 0.01) {
      x0 = xm * 1.3 - 0.65 + (ci == 8 ? (gx.w - 0.5) * 0.3 : 0.0);
      if (x0 > GX_SCAN + 0.07) la = xl; else two = x0 > -GX_SCAN - 0.07;
    }
    #endif
    vec3 m = gLayer(la, rel, hx, near, tn, orm, ab, mean);
    #if GROUND_DETAIL > 0
    // (the wet sand's scan is darker than the dry one's: lifted to the dry one's light where they meet, its own at the water)
    vec3 lift = vec3(1.0);
    if (ci == 5 && gx.y > 0.0) {
      vec3 dry = textureLod(uGAlb, vec3(0.5, 0.5, 5.0), 12.0).rgb, wet = textureLod(uGAlb, vec3(0.5, 0.5, ${GL_WET}.0), 12.0).rgb;
      lift = dry * uGGain[5] / max(wet * uGGain[${GL_WET}], vec3(0.02)) * mix(1.0, 0.94, smoothstep(0.55, 1.0, gx.y));
      if (la == ${GL_WET}) { ab *= lift; mean *= lift; G_GREY(m, ab, mean); }
    }
    if (two) {
      vec3 xn, xo, xa, xe;
      vec3 xr = gLayer(xl, rel, hx, near, xn, xo, xa, xe);
      if (xl == ${GL_WET}) { xa *= lift; xe *= lift; G_GREY(xr, xa, xe); }
      // (a ragged edge a hand or two wide: over 30 cm of even fade the two concretes met along a soft ruled line. The
      // two scans' own light and dark move it too, or the stained slab ended along a smooth curve like a sticker:
      // 4 Dec 2026)
      float xk = smoothstep(-0.07, 0.07, x0 + clamp((xo.b - orm.b) * 0.5 + (ci == 8 ? (glum(xr) - glum(m)) * 0.45 : 0.0), -GX_SCAN, GX_SCAN));
      m = mix(m, xr, xk); tn = mix(tn, xn, xk); orm = mix(orm, xo, xk); ab = mix(ab, xa, xk); mean = mix(mean, xe, xk);
    }
    #endif
    return m;
  }`;

/** one of the four class cells round a pixel, written out with its number: looped over, with the cells' layers in arrays
 *  indexed by the loop's counter, the GPU kept them in memory and a screen of ground cost 0.9 ms more at 1080p (0.3 with
 *  no ground detail), one cell with any weight or four (4 Dec 2026). Its height: by the scans' heights the stones of one
 *  ground stand through the other where they meet (its AO stood in for the height until 3 Dec 2026). With GROUND_DETAIL
 *  the edge between two grounds is broken into patches a couple of metres across (dirt runs into the grass in tongues and
 *  islands, not along a line: one pair of noises for all the classes, each class weighing the two its own way, so any
 *  two classes' offsets differ; a noise of its own a class cost up to four noises a pixel), and by the scan's own grain,
 *  its pale stones standing through (with the patches alone two grounds met along round-cornered cut-outs). One soil into
 *  another (earth, bare, sparse and mud) is a pick, one or the other at each point (gSoft), along a line that wanders a
 *  metre or so either way: the same two noises at under two thirds of the strength (at full strength the bare ground
 *  between a town's plots was a camouflage of red and tan cut-outs from above) and a third, half a metre across (gjf:
 *  with the two alone the line ran in round lobes, like spilt paint), with the stones of each through it. Mixed over metres, as until 5 Dec 2026, a strip of laterite cells in a yard of earth was a red airbrushed smear
 *  (Kobina: "the dirt merging and fading into other dirt is well made in places but some are shit") */
const G_CELL = (k: number) => /* glsl */ `
      m4[${k}] = vec3(1.0); n4[${k}] = vec3(0.0, 0.0, 1.0); o4[${k}] = vec3(1.0, 1.0, 0.5); a4[${k}] = vec3(0.2); e4[${k}] = vec3(0.2); hb[${k}] = -1.0;
      if (w[${k}] > 0.0) {
        if (c[${k}] < 9) m4[${k}] = gCell(c[${k}], gRelW, hx, dist < 120.0, gx, n4[${k}], o4[${k}], a4[${k}], e4[${k}]);
        hb[${k}] = w[${k}] + (c[${k}] < 9 ? o4[${k}].b : 0.55) * 0.55;
        #if GROUND_DETAIL > 0
        bool soil = c[${k}] == 0 || c[${k}] == 1 || c[${k}] == 4 || c[${k}] == 6;
        if (soil) soilW += w[${k}];
        // (a soil's stones move its edge a third as far (a fifth on Medium: SOIL_STONE), about its own mean: two soils' heights are two unrelated
        // textures, and at full strength, where one soil's cells were a thin strip in the other, the two were picked
        // stone by stone right across it, which from 60 m is a pink mix)
        if (soil) hb[${k}] -= (o4[${k}].b - 0.5) * SOIL_STONE;
        float fc = soil ? 0.0 : float(c[${k}]);
        hb[${k}] += dot(gj.zw - 0.5, vec2(fract(fc * 0.618034), fract(fc * 0.381966 + 0.29)) - 0.5) * 1.1 + (glum(m4[${k}]) - 1.0) * 0.35;
        // (the finer noise is the earth scan's height stretched 7.3 times and blurred three steps: a smooth field with
        // blobs of half a metre, one fetch from a texture this shader holds already (all 16 of its textures are in use,
        // the roads' noise texture cannot be added). Its repeat, 15 m, only moves a line the other noises and
        // the stones move as well. A hashed noise cost 0.17 ms a frame at a 30 m slant over a yard wherever it was
        // read (in each cell, once before them and held across their reads, or in a pass after them); this, under 0.1.
        // A fold of the two noises held already cost nothing but drew rings round their peaks, red loops like
        // handwriting on the earth. 5 Dec 2026)
        float fs = soil ? float(c[${k}]) : 0.0, gjf = clamp(0.5 + (textureGrad(uGOrm, vec3(wxz / (uGTile[1] * 7.3) + vec2(0.31, 0.57), 1.0),
          gDx * (8.0 / (uGTile[1] * 7.3)), gDy * (8.0 / (uGTile[1] * 7.3))).b - 0.5) * 2.5, 0.0, 1.0);
        hb[${k}] += dot((vec3(gj.zw, gjf) - 0.5) * vec3(0.7, 0.7, SOIL_WOB), vec3(fract(fs * 0.618034), fract(fs * 0.381966 + 0.29), fract(fs * 0.618034)) - 0.5);
        #endif
        if (hb[${k}] > hmax) { hmax = hb[${k}]; cb = c[${k}]; }
      }`;
/** and its share of the blend (grass keeps the photograph's light and its own greens: grassGlsl.ts) */
const G_MIX = (k: number) => /* glsl */ `
      {
        float b = max(hb[${k}] - (hmax - gSoft), 0.0);
        tot += b; sm += m4[${k}] * b; sn += n4[${k}] * b; so += o4[${k}] * b;
        #if SAND_KINDS > 0
        if (c[${k}] == 5) b *= sdShC;
        #endif
        if (c[${k}] != 2 && c[${k}] < 9) { totA += b; sa += a4[${k}] * b; se += e4[${k}] * b; }
      }`;

const FRAG_MAP = /* glsl */ `
  #if RIVER_CUT > 0
  {
    // (the nodes over a river's carved ground: its own ground mesh is drawn there; the terrain's pixels standing above
    // it are dropped. Its heights bilinear where all four are the river's, else the nearest)
    vec3 rp = vRel + uOrigin;
    if (riverCut(rp.xz, rp.y)) discard;
  }
  #endif
  #if CUT_DROP > 0 && GRADE_N > 0
  {
    // (the nodes over a cutting) well inside its edge and above its floor: a coarse triangle slanting from the floor up
    // to the land on the other side (Tantra Hills' 20 m cutting has one row of vertices in it from 15.6 m spacing on).
    // Nothing of the ground is drawn there: the road, the verges and the walls are the cutting's model and roads
    vec2 cf = gradeFloor(vLoc);
    if (cf.x < -1.0 && vRel.y > (vBase + cf.y) * uExag + 0.25) discard;
  }
  #endif
  #if GRASS_CANOPY > 0
  grsCanopy = 0.0;
  #endif
  vec3 wpos = vRel + uOrigin;
  vec2 wxz = vec2(wpos.x, -wpos.z);                  // local x, y: low-frequency noise only
  vec3 toCam = cameraPosition - wpos;
  float dist = length(toCam);
  float dH = length(toCam.xz);
  float eD = min(min(vLoc.x - uDB.x, uDB.z - vLoc.x), min(vLoc.y - uDB.y, uDB.w - vLoc.y));
  vec2 dUv = vec2((vLoc.x - uDB.x) / (uDB.z - uDB.x), (uDB.w - vLoc.y) / (uDB.w - uDB.y));
  vec2 rUv = vec2((vLoc.x - uRB.x) / (uRB.z - uRB.x), (uRB.w - vLoc.y) / (uRB.w - uRB.y));
  // ---- slopes -> macro normal (world)
  #if SAND_WIN > 0
  vec2 sl = texture(uSlD, dUv).rg;      // (never near the edge of the city's own land: setSandWindow)
  #else
  vec2 sl = texture(uSlR, rUv).rg;
  if (eD > 0.0) {
    float k = smoothstep(0.0, 1.0, clamp(eD / ${EDGE_FADE.toFixed(1)}, 0.0, 1.0));
    sl = mix(sl, texture(uSlD, dUv).rg, k);
  }
  #endif
  // ---- near the sea the coast model reshapes the ground (waterline, bluff faces): its slope by central differences of
  // the model, the heightmap carried along by its own slope
  float cSteep = 0.0, cBeach = 0.0, cDw = 1e4;
  if (uCoastR.w > 0.5) {
    vec2 csz = vec2(textureSize(uCoast, 0));
    vec2 ca = coastAtlas(vec2(vLoc.x - uCoastR.x, uCoastR.y - vLoc.y) * uCoastR.z);
    vec2 cuv = ca / csz;
    vec4 c0 = ca.x < 0.0 ? vec4(${COAST_NONE.toFixed(1)}, ${COAST_NONE.toFixed(1)}, 0.0, 0.0) : texture(uCoast, cuv);
    // the open coast's beach and shallows, where the coast model has shaped the ground
    cBeach = (1.0 - smoothstep(${f1(COAST.beachOut)}, ${f1(COAST.beachOut + 13)}, abs(c0.x))) * coastFade(vLoc);
    cDw = c0.x;
    // (to the millimetre where the waves wet the sand, as far off as it shows: a card mixes the four texels by 256ths, some six centimetres at a time here,
    // and the wet sand ended along straight strips of that width, 25 Dec 2026)
    if (cBeach > 0.0 && cDw > -2.0 && cDw < 24.0 && dist < 30.0) {
      vec2 cg = ca - 0.5, cf = fract(cg);
      ivec2 ci = ivec2(floor(cg));
      cDw = mix(mix(texelFetch(uCoast, ci, 0).x, texelFetch(uCoast, ci + ivec2(1, 0), 0).x, cf.x), mix(texelFetch(uCoast, ci + ivec2(0, 1), 0).x, texelFetch(uCoast, ci + ivec2(1, 1), 0).x, cf.x), cf.y);
    }
    if (abs(c0.x) < ${COAST_ACTIVE.dw.toFixed(1)} || abs(c0.y) < ${COAST_ACTIVE.s.toFixed(1)}) {
      float fade = coastFade(vLoc);
      #if SEA_BED > 0
      gBeach = vBeach;
      #endif
      vec2 de = vec2(${CD.toFixed(1)} * uCoastR.z / csz.x, 0.0), ds = vec2(0.0, ${CD.toFixed(1)} * uCoastR.z / csz.y);
      float hE = coastModel(vBase + ${CD.toFixed(1)} * sl.x, texture(uCoast, cuv + de), fade);
      float hW = coastModel(vBase - ${CD.toFixed(1)} * sl.x, texture(uCoast, cuv - de), fade);
      float hN = coastModel(vBase + ${CD.toFixed(1)} * sl.y, texture(uCoast, cuv - ds), fade);
      float hS = coastModel(vBase - ${CD.toFixed(1)} * sl.y, texture(uCoast, cuv + ds), fade);
      sl = vec2(hE - hW, hN - hS) / ${(2 * CD).toFixed(1)};
      cSteep = length(sl);
    }
  }
  #if SCULPT > 0
  sl += vScl;                          // the editor's sculpting bends the ground's normal with it
  #endif
  // ---- where a road was dug through the ground (the grading): the banks' own slope
  // (and the face of its wall, where no modelled wall stands in front of it: the mesh's own vertical triangles)
  float gSteep = 0.0, gWall = 0.0;
  vec3 gFace = vec3(0.0, 1.0, 0.0);
  #if GRADE_N > 0
  {
    vec3 gs = gradeSlope(vLoc);
    sl += gs.xy; gSteep = length(gs.xy);
    if (abs(gs.z) < 2.0) {
      gFace = normalize(cross(dFdx(vRel), dFdy(vRel)));
      if (dot(gFace, toCam) < 0.0) gFace = -gFace;
      gWall = 1.0 - smoothstep(0.35, 0.7, abs(gFace.y));
    }
  }
  #endif
  sl *= uExag * uRelief;
  vec3 nMacro = gWall > 0.5 ? gFace : normalize(vec3(-sl.x, 1.0, sl.y));
  #if SEA_BED > 0
  // ---- where nothing but the sea's bed shows (under the sea, off the beach, in cells that are water to the last one, no sand
  // patch drawn there): the bed below covers whatever the ground's own look comes to, so none of that is worked out. What the
  // cells would have said of the water is known: it is all water. (The picture is the same with it and without.)
  bool bedOnly = false;
  float bedWet = 0.0;
  // (the derivatives of the ground's metres for the scans, taken here: further down they would be in a branch that some of a
  // quad's pixels skip)
  gDx = dFdx(vec2(vRel.x, -vRel.z)); gDy = dFdy(vec2(vRel.x, -vRel.z));
  #if WATER_TEX > 0
  const float BED_ONLY = 0.65;
  #else
  const float BED_ONLY = 2.0;           // (the wet cells' border wanders there, and a land cell's scan shows a little through the shallows)
  #endif
  if (uWaterOwn > 0.5 && cBeach <= 0.0 && uTide - wpos.y > BED_ONLY) {
    if (uClsOn > 0.5 && eD > 0.0) {
      vec2 gb = vec2(vLoc.x - uDB.x, uDB.w - vLoc.y) * 0.1 - 0.5;
      ivec2 b0 = ivec2(floor(gb)), bm = ivec2((uDB.zw - uDB.xy) * 0.1 + 0.5) - 1;
      uvec4 bk = uvec4(texelFetch(uCls, clamp(b0, ivec2(0), bm), 0).r, texelFetch(uCls, clamp(b0 + ivec2(1, 0), ivec2(0), bm), 0).r,
        texelFetch(uCls, clamp(b0 + ivec2(0, 1), ivec2(0), bm), 0).r, texelFetch(uCls, clamp(b0 + ivec2(1, 1), ivec2(0), bm), 0).r) & 15u;
      bedOnly = all(equal(bk, uvec4(9u)));
      #if SAND_MAP > 0 && SAND_KINDS + SAND_FLAT > 0
      // (a patch of sand shows through the water down to 5 m: below)
      if (bedOnly && uTide - wpos.y < 5.0) bedOnly = !sandAt(vec2(wxz.x, -wxz.y));
      #endif
      bedWet = bedOnly ? 1.0 : 0.0;
    } else bedOnly = true;              // (off the city's own land there are no cells)
  }
  #else
  const bool bedOnly = false;
  #endif
  // ---- Sentinel-2 colour: ring outside the detail domain; inside, the city as photographed, except within the road
  // radius where the ground without roofs and roads lies under the road and building meshes
  #if SAND_WIN > 0
  vec3 mac = vec3(0.0);
  #else
  vec3 mac = texture(uMacR, rUv).rgb;
  #endif
  if (eD > 0.0) {
    float nearW = uRoadNear > 0.0 ? 1.0 - smoothstep(uRoadNear * 0.86, uRoadNear * 0.98, dH) : 0.0;
    vec3 md = texture(uMacC, dUv).rgb;
    if (nearW * uMacGOn > 0.0) md = mix(md, texture(uMacG, dUv).rgb, nearW * uMacGOn);
    mac = mix(mac, md, smoothstep(0.0, 300.0, eD));
  }
  mac = max(mix(vec3(glum(mac)), mac, uMacSat), 0.0) * uMacWarm;
  // bare faces of the coastal bluffs: weathered laterite and rock whatever the 10 m photo caught there
  float rk = smoothstep(0.45, 0.85, cSteep);
  // (bLab: Labadi's and Laboma's beaches, from La Palm's end of them. A steep bank there is the beach's own sand, against
  // La Palm's sea wall and at the foot of the bars: as rock it was a smeared pink band across the sand, 22 Dec 2026)
  float bLab = smoothstep(8270.0, 8330.0, wxz.x) * (1.0 - smoothstep(9940.0, 10000.0, wxz.x)) * step(wxz.y, -4900.0);
  rk *= 1.0 - cBeach * bLab;
  if (!bedOnly) mac = mix(mac, vec3(0.20, 0.12, 0.075) * (0.85 + 0.3 * gnoise(wxz * 0.15)), rk * 0.75);
  // the banks of a cutting: cut laterite, greyed where it has been pitched with stone
  #if GRADE_N > 0
  float bank = smoothstep(0.22, 0.5, gSteep);
  if (!bedOnly) mac = mix(mac, mix(vec3(0.115, 0.062, 0.036), vec3(0.085, 0.08, 0.07), smoothstep(0.5, 0.8, gnoise(wxz * 0.07))) * (0.75 + 0.5 * gnoise(wxz * 0.9)),
    bank * (0.45 + 0.4 * smoothstep(0.3, 0.7, gnoise(wxz * 0.19 + 5.0))));
  #endif
  // bare and built ground keeps its blue well under its green (dusty ground here is about 0.63 in linear terms): mixed
  // 10 m pixels of red, grey and blue roofs come out mauve, and the M0 sky light pushes further that way. Water keeps
  // its colour (below).
  vec3 macW = mac;
  mac.b = min(mac.b, mac.g * uMacBG);
  // on Labadi's and Laboma's beaches (bLab) the photo caught the sea and the tide's own wet sand by the water, so there it
  // is the dry sand's colour, and what the water does to it is drawn below
  mac = mix(mac, vec3(0.447, 0.35, 0.2275), bLab * cBeach * (1.0 - smoothstep(8.0, 34.0, cDw)) * 0.8);
  #if SEA_BED > 0
  // (and on every beach, from the waterline out: the photo has the sea's own blue there and its surf, which showed
  // through the water as the colour of the sand)
  // (from 8 m up nothing of it is left, whatever the noise says)
  if (cBeach > 0.0 && cDw < 8.0) mac = mix(mac, vec3(0.43, 0.338, 0.221), cBeach * (1.0 - smoothstep(-7.0, 5.0, cDw + (gnoise(wxz * 0.11) - 0.5) * 6.0)) * (1.0 - 0.8 * bLab));
  #endif
  // ---- ground classes: the four nearest 10 m cells (jittered borders) at any distance for water; close up their
  // textures, height-blended
  vec3 gMod = vec3(1.0);
  // (GROUND_DETAIL: the scans' own colour close up, its mean, and how much of the ground here takes it)
  vec3 gAbsC = vec3(0.0), gAbsM = vec3(0.2); float gAbsK = 0.0;
  vec3 gTn = vec3(0.0, 0.0, 1.0);
  float tRough = 0.94, gAo = 1.0, gWet = 0.0, gGrass = 0.0;
  // (how much of the ground here is earth, mud, sand and concrete: GROUND_DETAIL)
  float gDirt = 0.0, gMud = 0.0, gSand = 0.0, gConc = 0.0;
  // (where gpuocean's inland water frame is laid: see WATER_TEX below)
  float gLay = 0.0;
  #if GRASS > 0 && PAINT > 0 && TURF > 0
  bool tfHas = false;
  float tfK = 1.0;
  vec2 tfG = vec2(-1.0);
  #endif
  #if PAINT > 0
  float gPaint = 0.0;
  vec3 pCol = vec3(0.0);
  #endif
  // (the four noises that wander the class borders: GROUND_DETAIL's edges and its painted look take theirs from them)
  vec4 gj = vec4(0.5);
  #if SEA_BED > 0
  gWet = gLay = bedWet;
  #endif
  if (uClsOn > 0.5 && eD > 0.0 && !bedOnly) {
    vec2 gp = vec2(vLoc.x - uDB.x, uDB.w - vLoc.y) * 0.1 - 0.5;
    gj = vec4(gnoise(wxz * 0.11), gnoise(wxz * 0.11 + 5.7), gnoise(wxz * 0.7 + 1.3), gnoise(wxz * 0.7 + 9.1));
    gp += (gj.xy - 0.5) * 1.3 + (gj.zw - 0.5) * 0.4;
    ivec2 i0 = ivec2(floor(gp));
    vec2 f = gp - floor(gp);
    ivec2 mx = ivec2((uDB.zw - uDB.xy) * 0.1 + 0.5) - 1;
    int c[4];
    #if PAINT > 0
    // (the painted ground rides in the same texels' second byte: the painted class, and how strongly, out of 15)
    uvec2 t0 = texelFetch(uCls, clamp(i0, ivec2(0), mx), 0).rg, t1 = texelFetch(uCls, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).rg;
    uvec2 t2 = texelFetch(uCls, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).rg, t3 = texelFetch(uCls, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).rg;
    c[0] = int(t0.r & 15u); c[1] = int(t1.r & 15u); c[2] = int(t2.r & 15u); c[3] = int(t3.r & 15u);
    #else
    c[0] = int(texelFetch(uCls, clamp(i0, ivec2(0), mx), 0).r & 15u);
    c[1] = int(texelFetch(uCls, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).r & 15u);
    c[2] = int(texelFetch(uCls, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).r & 15u);
    c[3] = int(texelFetch(uCls, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).r & 15u);
    #endif
    float w[4];
    w[0] = (1.0 - f.x) * (1.0 - f.y); w[1] = f.x * (1.0 - f.y); w[2] = (1.0 - f.x) * f.y; w[3] = f.x * f.y;
    #if PAINT > 0
    vec4 pw = vec4(float(t0.g & 15u), float(t1.g & 15u), float(t2.g & 15u), float(t3.g & 15u)) / 15.0 * vec4(w[0], w[1], w[2], w[3]);
    gPaint = pw.x + pw.y + pw.z + pw.w;
    if (gPaint > 0.0) pCol = (GPAL[min(int(t0.g >> 4u), 8)] * pw.x + GPAL[min(int(t1.g >> 4u), 8)] * pw.y
      + GPAL[min(int(t2.g >> 4u), 8)] * pw.z + GPAL[min(int(t3.g >> 4u), 8)] * pw.w) / gPaint;
    #endif
    #if GRASS > 0 && PAINT > 0 && TURF > 0
    // in a grass patch with a sharp edge the ground is the patch's up to its outline (grassGlsl.ts TURF_MAP_GLSL), not its
    // cells': the cells there are grass, or bare where the patch is hidden or empty
    if (turfAt(vec2(wxz.x, -wxz.y))) {
      tfHas = true;
      float rag = 1.0 - tfS, px = dist * 0.0011 * inversesqrt(max(toCam.y / dist, 0.05));
      float tfd = tfD + rag * turfWander(gj);
      tfK = smoothstep(-1.0, 1.0, tfd / (0.02 + px * 0.6 + rag * 1.5));
      tfG = vec2(turfCover(tfI), turfCover(tfO));
      float own = tfd > 0.0 ? tfG.x : tfG.y;
      // (just inside a sharp patch the classes are still the ground's round it (settings.ts SHARP_IN): what the edge
      // passes over to there. Taken for none, a lawn in a field had a thin line of bare earth round it, 20 Dec 2026)
      if (tfG.y < 0.0 && tfG.x >= 0.0 && tfd > 0.0) tfG.y = tfK < 1.0 ? (c[0] == 2 ? w[0] : c[0] == 4 ? 0.4 * w[0] : 0.0) + (c[1] == 2 ? w[1] : c[1] == 4 ? 0.4 * w[1] : 0.0)
        + (c[2] == 2 ? w[2] : c[2] == 4 ? 0.4 * w[2] : 0.0) + (c[3] == 2 ? w[3] : c[3] == 4 ? 0.4 * w[3] : 0.0) : 0.0;
      if (own >= 0.0 && c[0] != 9) {
        c[0] = own > 0.02 ? 2 : 1;
        w[0] = 1.0; w[1] = 0.0; w[2] = 0.0; w[3] = 0.0;
        gPaint = 0.0;
      }
      if (tfG.x < 0.0 && tfG.y >= 0.0 && tfd <= 0.0) tfG.x = tfG.y;
    }
    #endif
    #if SAND_KINDS + SAND_FLAT > 0${SAND_EARLY}
    #endif
    // (cells the 10 m land cover calls water that are the beach's dry side, as the coast model has it, are its sand: drawn
    // as water's, with no scan, they stood in the damp sand as pale squares, 22 Dec 2026)
    #if SEA_BED > 0
    // (and with the new look's sea its wet side too: the beach's sand runs on under the water)
    if (cBeach > 0.95) {
    #else
    if (cBeach > 0.95 && cDw > -4.0) {
    #endif
      c[0] = c[0] == 9 ? 5 : c[0]; c[1] = c[1] == 9 ? 5 : c[1]; c[2] = c[2] == 9 ? 5 : c[2]; c[3] = c[3] == 9 ? 5 : c[3];
    }
    // (cells of one class are one: the later one's weight goes to the first. Written out, as every use of the cells is:
    // one index by a variable and the GPU keeps the four cells in memory, G_CELL)
    if (w[1] > 0.0 && w[0] > 0.0 && c[1] == c[0]) { w[0] += w[1]; w[1] = 0.0; }
    if (w[2] > 0.0 && w[0] > 0.0 && c[2] == c[0]) { w[0] += w[2]; w[2] = 0.0; }
    if (w[2] > 0.0 && w[1] > 0.0 && c[2] == c[1]) { w[1] += w[2]; w[2] = 0.0; }
    if (w[3] > 0.0 && w[0] > 0.0 && c[3] == c[0]) { w[0] += w[3]; w[3] = 0.0; }
    if (w[3] > 0.0 && w[1] > 0.0 && c[3] == c[1]) { w[1] += w[3]; w[3] = 0.0; }
    if (w[3] > 0.0 && w[2] > 0.0 && c[3] == c[2]) { w[2] += w[3]; w[3] = 0.0; }
    float wet = 0.0;
    wet = (c[0] == 9 ? w[0] : 0.0) + (c[1] == 9 ? w[1] : 0.0) + (c[2] == 9 ? w[2] : 0.0) + (c[3] == 9 ? w[3] : 0.0);
    // (cells the 10 m land cover calls water on the open beach are surf: the beach there is the coast model's, and
    // the water the sea's)
    gWet = smoothstep(0.35, 0.65, wet) * (1.0 - cBeach);
    gLay = gWet;
    #if WATER_TEX > 0
    // While gpuocean is the water (High and Ultra) its edge is its own: crisp, from its distance to the bank, and drawn
    // back from the bank by the edge offset (vendor ocean.wgsl fsMain). So its frame is laid wherever the cells without
    // the jitter hold any water (out to half a cell past their edge, which keeps its edge inside), and the wet bed
    // keeps inside that edge: jittered, it strayed out past it as a frayed ring of bare bed.
    if (uWaterOwn > 0.5) {
      vec2 gu = vec2(vLoc.x - uDB.x, uDB.w - vLoc.y) * 0.1 - 0.5;
      ivec2 u0 = ivec2(floor(gu));
      vec2 fu = gu - floor(gu);
      vec4 wu = vec4((texelFetch(uCls, clamp(u0, ivec2(0), mx), 0).r & 15u) == 9u,
        (texelFetch(uCls, clamp(u0 + ivec2(1, 0), ivec2(0), mx), 0).r & 15u) == 9u,
        (texelFetch(uCls, clamp(u0 + ivec2(0, 1), ivec2(0), mx), 0).r & 15u) == 9u,
        (texelFetch(uCls, clamp(u0 + ivec2(1, 1), ivec2(0), mx), 0).r & 15u) == 9u);
      float wet0 = mix(mix(wu.x, wu.y, fu.x), mix(wu.z, wu.w, fu.x), fu.y);
      gLay = step(0.001, wet0) * (1.0 - cBeach);
      gWet = smoothstep(0.6, 0.85, wet0) * (1.0 - cBeach);
    }
    #endif
    gDirt += c[0] == 0 || c[0] == 1 || c[0] == 6 ? w[0] : (c[0] == 4 ? 0.6 * w[0] : 0.0);
    gMud += c[0] == 6 ? w[0] : 0.0; gSand += c[0] == 5 ? w[0] : 0.0; gConc += c[0] == 8 ? w[0] : 0.0;
    gDirt += c[1] == 0 || c[1] == 1 || c[1] == 6 ? w[1] : (c[1] == 4 ? 0.6 * w[1] : 0.0);
    gMud += c[1] == 6 ? w[1] : 0.0; gSand += c[1] == 5 ? w[1] : 0.0; gConc += c[1] == 8 ? w[1] : 0.0;
    gDirt += c[2] == 0 || c[2] == 1 || c[2] == 6 ? w[2] : (c[2] == 4 ? 0.6 * w[2] : 0.0);
    gMud += c[2] == 6 ? w[2] : 0.0; gSand += c[2] == 5 ? w[2] : 0.0; gConc += c[2] == 8 ? w[2] : 0.0;
    gDirt += c[3] == 0 || c[3] == 1 || c[3] == 6 ? w[3] : (c[3] == 4 ? 0.6 * w[3] : 0.0);
    gMud += c[3] == 6 ? w[3] : 0.0; gSand += c[3] == 5 ? w[3] : 0.0; gConc += c[3] == 8 ? w[3] : 0.0;
    // the four-cell blend up close; beyond uSplatNear only the dominant class (one texture set instead of up to four),
    // switched over a band dithered on a 0.5 m world grid so there is no ring
    if (uSplat1 > 0.5 || dist > uSplatNear * (0.8 + 0.4 * ghash(floor(wxz * 2.0)))) {
      int best = 0;
      float wb = w[0];
      if (w[1] > wb) { wb = w[1]; best = 1; }
      if (w[2] > wb) { wb = w[2]; best = 2; }
      if (w[3] > wb) { wb = w[3]; best = 3; }
      w[0] = best == 0 ? 1.0 : 0.0; w[1] = best == 1 ? 1.0 : 0.0; w[2] = best == 2 ? 1.0 : 0.0; w[3] = best == 3 ? 1.0 : 0.0;
    }
    // (how much of this ground is grass: the grass class, and under half of the sparse one)
    gGrass += c[0] == 2 ? w[0] : (c[0] == 4 ? 0.4 * w[0] : 0.0);
    gGrass += c[1] == 2 ? w[1] : (c[1] == 4 ? 0.4 * w[1] : 0.0);
    gGrass += c[2] == 2 ? w[2] : (c[2] == 4 ? 0.4 * w[2] : 0.0);
    gGrass += c[3] == 2 ? w[3] : (c[3] == 4 ? 0.4 * w[3] : 0.0);
    #if GRASS > 0 && PAINT > 0 && TURF > 0
    if (tfHas && max(tfG.x, tfG.y) >= 0.0) gGrass = mix(tfG.y < 0.0 ? gGrass : tfG.y, tfG.x < 0.0 ? gGrass : tfG.x, tfK);
    #endif
    // (how far each detail reaches: src/render/fade.ts, its line moved about by the border noises, fixed to the world)
    float fm = gj.x * 0.65 + gj.z * 0.35;
    float splat = uGTex * fadeK(uFade[FADE_SPLAT], dist, fm);
    #if SAND_KINDS > 0
    splat0 = splat;
    #endif
    if (splat > 0.0) {
      // the anti-tiling's cells round the pixel, fixed to the world, one grid for every layer read here (gLayer,
      // src/render/antiTile.ts), and the ground's derivatives
      AtHex hx = atHex(wxz * ${(1 / GCELL).toFixed(5)});
      vec2 gRel = vec2(vRel.x, -vRel.z);
      #if SEA_BED == 0
      gDx = dFdx(gRel); gDy = dFdy(gRel);
      #endif
      #if GROUND_DETAIL > 0
      // (the scans laid a little off true, by the border noises: a scan's rows of brush marks and its one clump of litter
      // stood in a grid across a yard, from 3 m and from the air, 4 Dec 2026. No fetch more; a mark is drawn out by a
      // tenth, at most a third)
      vec2 gRelW = gRel + (gj.xy - 0.5) * 2.2 + (gj.zw - 0.5) * 0.3;
      #else
      vec2 gRelW = gRel;
      #endif
      vec3 m4[4]; vec3 n4[4]; vec3 o4[4]; vec3 a4[4]; vec3 e4[4]; float hb[4];
      float hmax = -1.0;
      int cb = c[0];                    // (the class on top: the grain at your feet is its)
      vec4 gx = vec4(0.0);
      #if GROUND_DETAIL > 0
      float soilW = 0.0;
      // the beach's sand by where it lies: wet and packed where the swash reaches (to a metre or so above the sea), the
      // strand's shingle and shell along the last high tide's line (about 1.5 m up, in stretches), dry sand above
      // (the packed sand's own scan only there: the damp sand above it is the dry one's, darker by degrees, below. Picked up
      // to a metre above the sea, the scan's darker brown ended along the outline of a stain, seen from the air beside
      // Kobina's drone pictures of Labadi, 22 Dec 2026)
      float bWet = cBeach * (1.0 - smoothstep(0.1, 0.6, wpos.y + (gj.z - 0.5) * 0.12 + (gj.x - 0.5) * 0.15));
      // (as wide in height as before on a steep beach, and at most some 3 m of ground on a flat one: there the height alone
      // made a field of shingle 20 m wide with holes in it, seen among Labadi's umbrellas, 22 Dec 2026)
      float shH = abs(wpos.y - 1.55 - (gj.x - 0.5) * 0.5);
      float bShin = cBeach * (1.0 - smoothstep(0.2, 0.75, max(shH, shH * 0.22 / max(length(sl), 0.015)))) * smoothstep(0.38, 0.6, gj.y) * (1.0 - bLab);
      // concrete of two kinds over a yard, in areas some 10 m across with ragged edges: cleaner slab and stained, patched
      // slab (Kobina, 3 Dec 2026: "no variation just one style like the world is new")
      float cVar = smoothstep(0.44, 0.6, gj.y * 0.7 + gj.w * 0.3);
      gx = vec4(cVar, bWet, bShin, gj.z);
      #if SAND_KINDS > 0${SAND_SHELLS}
      #endif
      #endif
      // (the four cells, each written out: G_CELL)${[0, 1, 2, 3].map(G_CELL).join('')}
      float tot = 0.0, totA = 0.0;
      vec3 sm = vec3(0.0), sn = vec3(0.0), so = vec3(0.0), sa = vec3(0.0), se = vec3(0.0);
      #if GROUND_DETAIL > 0
      // (two grounds meet at a hand's width; soils alone are one or the other at every point, a pick, not a mix: shared
      // out over the hand's width, a strip of laterite cells in a yard of earth was laterite and earth mixed for metres
      // either side of it, a pink smear from 60 m. G_CELL. Medium's pick is wider: SOIL_SOFT)
      float gSoft = mix(GROUND_SOFT, SOIL_SOFT, smoothstep(0.75, 1.0, soilW));
      #else
      float gSoft = GROUND_SOFT;
      #endif${[0, 1, 2, 3].map(G_MIX).join('')}
      sm /= tot; sn /= tot; so /= tot;
      float absW = totA / tot;
      sa /= max(totA, 1e-4); se /= max(totA, 1e-4);
      // steep ground (the coast's bluff faces) is rock
      if (rk > 0.0) {
        vec3 rn, ro, ra, re;
        vec3 rm = gLayer(7, gRelW, hx, dist < 120.0, rn, ro, ra, re);
        sm = mix(sm, rm, rk); sn = mix(sn, rn, rk); so = mix(so, ro, rk);
        absW *= 1.0 - rk;                 // (its colour is the bluff's, set above)
      }
      #if GROUND_DETAIL > 0
      // the grain at your feet: the ground's main scan again at five times the scale (0.4 mm a texel), its light and
      // dark and its normal over the first one's (Kobina, 3 Dec 2026: "I see no beach sand up close")
      float mdK = fadeK(uFade[FADE_GRAIN], dist, fm) * splat;
      #if SAND_KINDS > 0
      if (mdK > 0.0 && cb == 5) {${SAND_GRAIN}
      } else
      #endif
      if (mdK > 0.0 && cb < 9 && cb != 2) {
        // (concrete takes the sand's grain, at under half: its own scan this small is a lattice of its litter, seen in
        // a yard on 3 Dec 2026)
        int dl = cb == 8 ? 5 : cb;
        float dS = cb == 8 ? 0.45 : 1.0;
        float dT = uGTile[dl] * 0.2, dLf = float(dl);
        vec2 duv = (gRel / uGTile[dl] + uGOff[dl].xz) * 5.0 + vec2(0.37, 0.61), ddx = gDx / dT, ddy = gDy / dT;
        // (anti-tiled as the scans are, on its own grid of cells: src/render/antiTile.ts; its world coordinate is five
        // times the layer's, so its origin's whole tiles are five times the layer's)
        AtS dat = atAt(atHex(wxz / (dT * ${AT_CELL.toFixed(2)})), duv, 5.0 * floor(vec2(uOrigin.x, -uOrigin.z) / uGTile[dl] - uGOff[dl].xz + 0.5), true);
        vec3 dA; AT_ALB(dA, dat, uGAlb, dLf, ddx, ddy);
        // (against the scan's own mean, both as the texture holds them: the layer's mean with its gain in it (e4)
        // darkened laterite by a quarter at your feet and flattened the grain it was there to give)
        float dr = glum(dA) / max(glum(textureLod(uGAlb, vec3(0.5, 0.5, dLf), 12.0).rgb), 0.02);
        float dm = mix(1.0, clamp(dr, 0.55, 1.6), mdK * 0.6 * dS);
        sa *= dm; sm *= dm;
        vec4 dn4; AT_NRM3(dn4, dat, uGNrm, dLf, ddx, ddy);
        vec2 dn = dn4.xy;
        sn = vec3(sn.xy + dn * mdK * 0.8 * dS, sn.z);
      }
      gAbsK = absW * splat * fadeK(uFade[FADE_SCAN_COLOUR], dist, fm);
      gAbsC = sa; gAbsM = se;
      #endif
      // detail fades with distance before it can alias; up close a little stronger
      float near = fadeK(uFade[FADE_SCAN_NEAR], dist, fm);
      float s = splat * mix(0.75, 1.0, near);
      gMod = mix(vec3(1.0), sm, s);
      #if GROUND_DETAIL > 0
      // (close up the scans' normals at more than their own strength, their AO nearly whole and their roughness over
      // most of its range: under a high sun and a bright sky the ground read as a flat picture)
      gTn = normalize(vec3(sn.xy * s * mix(0.55, 1.45, near), max(sn.z, 0.2)));
      gAo = mix(1.0, so.r, mix(0.55, 0.9, near) * s);
      tRough = mix(tRough, clamp(so.g * 1.05, mix(0.8, 0.6, near), 1.0), s);
      #else
      gTn = normalize(vec3(sn.xy * s * mix(0.55, 1.0, near), max(sn.z, 0.2)));
      gAo = mix(1.0, so.r, 0.55 * s);
      // ground is rough at any scale that shows here: the scans' roughness only varies it (no sheen towards the sun)
      tRough = mix(tRough, clamp(so.g * 1.05, 0.8, 1.0), s);
      #endif
    }
  }
  #if PAINT > 0
  // ---- painted ground (Paint Ground in the editor): the painted class's colour over the photograph, as strongly as it
  // was painted, keeping a little of the photograph's light and shade; its textures and grass are its class's (above)
  if (gPaint > 0.0) mac = mix(mac, pCol * mix(1.0, glum(mac) / max(glum(pCol), 0.02), 0.35), gPaint);
  #endif
  #if GROUND_DETAIL > 0
  // ---- close up the ground is its scans' own colour (Kobina, 3 Dec 2026: "almost one color", "I want PBR textures that
  // look real"): the 10 m photograph gave every patch one colour and the scans only shaded it. The scan keeps a third of
  // the photograph's hue and light there, so a red yard and a grey one differ still and the change to the photograph's
  // colour, between 45 and 140 m, has less to cross. (mac * gMod is the ground's colour below: gMod divided out here)
  if (gAbsK > 0.0) {
    float ml = max(glum(mac), 0.02), el = max(glum(gAbsM), 0.02);
    vec3 hue = clamp((mac / ml) / max(gAbsM / el, vec3(0.05)), 0.75, 1.35);
    vec3 ac = gAbsC * mix(vec3(1.0), hue, 0.3) * mix(1.0, clamp(ml / el, 0.7, 1.4), 0.3);
    mac = mix(mac, ac / max(gMod, vec3(0.05)), gAbsK);
  }
  #endif
  // open water inside the detail domain (lagoons, the reservoir, rivers) until M7 brings real water: a dark teal body
  // keeping a little of the photographed murk, glossy, so the sky's reflection carries it like on the sea
  // Where gpuocean is the water (High and Ultra once it runs: uWaterOwn, and uWaterOn in its own view) this is never
  // drawn: the ground under that water instead, wet, seen only through its thin edge (or with the water hidden).
  #if GRASS > 0
  // ---- grass, where the ground classes say grass (Quality.grass). The photograph is of the dry season, when grass is
  // straw: its light and dark are kept (paths, worn patches, shade) and its hue goes to grass, greener in the rains
  // (uGrass.y, the season), in patches. Level 2: close up, blades (a grain drawn out along the wind) and, at any
  // range, gusts crossing it as bands of lighter, laid-over grass. (The look is grassGlsl.ts's, which the blades and the
  // hand-built sites' lawns share; the blades' field (grass.ts) takes its density from the same classes.)
  if (gGrass > 0.02) {
    // (withered, mown, and its season: its patch's, or All grass's)
    #if PAINT > 0 && TURF > 0
    vec4 gLook;
    if (tfHas) {
      float lpx = dist * 0.0011 * inversesqrt(max(toCam.y / dist, 0.05));
      vec2 ltc = vec2(toCam.x, -toCam.z) / dist;
      gLook = turfLook(tfK > 0.5 ? tfI : tfO, wxz, lpx, ltc);
      if (tfK > 0.0 && tfK < 1.0) { vec4 lo = turfLook(tfK > 0.5 ? tfO : tfI, wxz, lpx, ltc); gLook = mix(lo, gLook, max(tfK, 1.0 - tfK)); }
    } else gLook = vec4(grassWither(wxz, uGDry), 1.0, 0.0, uGrass.y);
    #else
    vec4 gLook = vec4(grassWither(wxz, uGDry), 1.0, 0.0, uGrass.y);
    #endif
    float lush = grassLush(gLook.w);
    float gPatch = grassPatch(wxz);
    // (mown grass is kept: watered, even, whole)
    lush = mix(lush, max(lush, 0.85), gLook.z);
    gPatch = mix(gPatch, 0.62, 0.8 * gLook.z);
    vec3 green = grassGreen(gPatch, lush);
    float cover = mix(grassCover(gGrass, gPatch, lush), gGrass, gLook.z);
    vec3 gc = green * mix(clamp(glum(mac) / 0.15, 0.55, 1.5), 1.0, 0.8 * gLook.z) * gLook.y;
    if (gLook.x > 0.0) { gc = grassStraw(gc, gLook.x); cover *= 1.0 - 0.28 * smoothstep(0.5, 1.0, gLook.x); }
    #if GRASS_CANOPY > 0
    // a layer of blades (grassGlsl.ts GRASS_CANOPY_GLSL): from low down more of it is grass, less the ground between
    float gMv = max(toCam.y, 0.0) / dist;
    cover = grassSeen(cover, gMv);
    #if GRASS_CANOPY > 1
    // tufts and hollows (a pixel's size on the ground: 1080p's, stretched along the view as it nears the horizon)
    vec3 gTuft = grassTufts(wxz, dist * 0.0011 * inversesqrt(max(gMv, 0.05)), gMv, 1.0 - 0.85 * gLook.z);
    gTn = normalize(gTn - vec3(gTuft.xy * cover, 0.0));
    gc *= gTuft.z;
    #endif
    #endif
    // under the grass blades (grass.ts, uGrass.z their radius): the ground between them, in their shade
    if (uGrass.z > 0.0) gc *= mix(0.72, 1.0, smoothstep(uGrass.z * 0.45, uGrass.z, dist));
    #if GRASS > 1
    vec2 wdir = uWindAir.xy;
    float gust = grassGust(wxz, uGrass.x);
    gc *= 1.0 + (0.24 * gust - 0.1) * uGrass.w * uWindAir.z;   // (uGrass.w: the wind, the Grass settings'; uWindAir.z the one wind's speed)
    float gNear = fadeK(uFade[FADE_BLADES], dist, gj.x * 0.65 + gj.z * 0.35);
    if (gNear > 0.0) {
      // blades: a fine grain, drawn out along the wind and leaning with the gust
      vec2 bp = vec2(dot(wxz, vec2(-wdir.y, wdir.x)) * 11.0, dot(wxz, wdir) * 2.6 + gust * 1.5);
      float blade = gnoise(bp) * 0.6 + gnoise(bp * 2.7 + 7.3) * 0.4;
      gc *= 1.0 + (blade - 0.5) * 0.55 * gNear;
      gTn = normalize(gTn + vec3(wdir * (blade - 0.5) * 0.5 * gNear, 0.0) * cover);
    }
    gTn = normalize(gTn + vec3(wdir * (gust - 0.5) * 0.22, 0.0) * cover);
    tRough = mix(tRough, 0.82, cover * gust);
    #endif
    mac = mix(mac, gc, cover);
    #if GRASS_CANOPY > 0
    grsCanopy = cover * (1.0 - 0.5 * uWet);      // (rain lays the blades flat and wets them: some of the sheen back)
    #endif
  }
  #endif
  #if SAND_KINDS > 0${SAND_GROUND}
  #elif SAND_FLAT > 0${SAND_LOW}
  #endif
  // (after the grass, beside the painted look that shares its noises: made before the grass, they stayed alive in
  // registers through it, and Medium's bare ground paid 0.1 ms a screen for it, 3 Dec 2026)
  // ---- Accra's beach sand is a pinkish beige; the scan's and the photograph's are yellower (their red over blue 1.44 on the
  // screen, 1.18 to 1.31 in Kobina's pictures of Labadi: 22 Dec 2026)
  mac *= mix(vec3(1.0), vec3(1.0, 0.985, 1.2), max(gSand * bLab, cBeach) * (1.0 - gWet));
  #if GROUND_DETAIL > 0
  // ---- the ground's own look between its scans (Quality.groundDetail; Kobina, 3 Dec 2026: "dirt grounds just look
  // glossy, flat, almost one color, no bumpy terrain ... beach sand ... concrete grounds show no texture or wear").
  // The 10 m photograph gives each patch one colour and the scans repeat; real ground varies at every scale. Noise the
  // shader has already (gnoised: value and gradient from the same four hashes), each scale faded out by a pixel's size on
  // the ground before it can shimmer.
  gSand = max(gSand, cBeach);
  float gdK = fadeK(uFade[FADE_GROUND_NOISE], dist, gj.x) * (1.0 - gWet);
  bool gdOn = gdK > 0.0 && gDirt + gSand + gConc > 0.02;
  // the painted look (below), read here so the detail's noises are made once for both
  vec2 luv0 = (vLoc - uLookR.xy) * uLookR.zw;
  vec4 lk = uLookOn > 0.5 && !bedOnly && luv0.x > 0.0 && luv0.y > 0.0 && luv0.x < 1.0 && luv0.y < 1.0 ? texture(uLook, luv0) : vec4(0.0);
  bool lkOn = lk.r + lk.g + lk.b + lk.a > 0.002;
  // a pixel's size on the ground at 1080p, stretched as the view grazes it
  float gdPx = dist * 0.0011 / max(abs(toCam.y) / dist, 0.08);
  // (each scale on its own rotated axes, its gradient turned back to the map's: on the noise's square lattice, a scale
  // read as a grid of blobs from the air, 3 Dec 2026)
  vec3 gn1 = vec3(0.5, 0.0, 0.0), gn2 = gn1, gn3 = gn1;
  float f2 = 1.0 - smoothstep(0.6, 2.0, gdPx), f3 = 0.0;
  #if SAND_KINDS > 0
  if ((gdOn && cBeach < 1.0) || lkOn) {
  #else
  if (gdOn || lkOn) {
  #endif
    const mat2 GR1 = mat2(0.643, 0.766, -0.766, 0.643), GR2 = mat2(0.866, 0.5, -0.5, 0.866);
    gn1 = gnoised(GR1 * wxz * 0.045 + 3.1); gn1.yz = gn1.yz * GR1;    // patches ~22 m across
    gn2 = gnoised(GR2 * wxz * 0.21 + 7.7); gn2.yz = gn2.yz * GR2;     // ~5 m
    #if GROUND_DETAIL > 1
    const mat2 GR3 = mat2(0.469, -0.883, 0.883, 0.469);
    gn3 = gnoised(GR3 * wxz * 0.9 + 1.9); gn3.yz = gn3.yz * GR3;      // ~1.1 m
    #endif
  }
  #if GROUND_DETAIL > 1
  if (gdOn || lkOn) f3 = 1.0 - smoothstep(0.12, 0.45, gdPx);
  #endif
  #if SAND_KINDS > 0${SAND_NOISE}
  #endif
  if (gdOn) {
    // -- earth, laterite and mud: patches of red laterite, ash-brown earth and sun-bleached dust; low mounds a few metres
    // across and clods under a metre in the normal; damp, darker hollows. Dry earth has next to no sheen at a grazing
    // view (the "glossy" ground was the dielectric's Fresnel off a surface rough at every scale); the hollows and mud keep
    // some, and in the rain only they turn to standing water, the rest goes dark (wetPatch)
    float dK = gDirt * gdK;
    if (dK > 0.0) {
      // (each of these is a pick with a ragged edge, not a soft blend of noise: soft, they read as airbrushed blotches
      // of dark and red, Kobina 5 Dec 2026, "the dirt merging and fading into other dirt ... some are shit". The scans'
      // stones move each line (gHt: dust settles between them, water lies round them, the grey crust breaks at them)
      // and the 1 m noise does from further off; each edge is widened by how much its noise changes across a pixel, so
      // it never shimmers)
      // (the stones from the scans' occlusion, which is carried to here for the light anyway, high on a stone, low in
      // the gaps: carrying the scans' height past the grass as well cost 0.17 ms a frame at a 30 m slant over a yard,
      // 5 Dec 2026. Taken about the soils' mean occlusion (mud's is higher) and over the share it was mixed in by
      // (gAo above, its fades made again from what is held), so the pattern is the same at every distance, and 0.5
      // where no scan is read)
      float fmA = gj.x * 0.65 + gj.z * 0.35, nrA = fadeK(uFade[FADE_SCAN_NEAR], dist, fmA);
      float aoK = mix(0.55, 0.9, nrA) * mix(0.75, 1.0, nrA) * uGTex * fadeK(uFade[FADE_SPLAT], dist, fmA) * (1.0 - mix(0.365, 0.11, gMud));
      float gHt = 0.5 + clamp((gAo - 1.0 + aoK) / max(aoK, 0.01), -1.3, 1.3) * 0.38 * smoothstep(0.01, 0.05, aoK);
      float hgt = gn2.x * 0.55 + gn3.x * 0.45;
      float aw = 0.025 + (length(gn2.yz) * 0.116 + length(gn3.yz) * 0.405) * gdPx;
      float rg3 = (gn3.x - 0.5) * f3;
      // grey dust crust or the red earth under it, in areas some 20 m across
      float red = smoothstep(0.5 - aw - 0.04, 0.5 + aw + 0.04, gn1.x + (gHt - 0.5) * 0.12 + rg3 * 0.1);
      vec3 tint = mix(vec3(0.93, 0.97, 1.05), vec3(1.12, 0.95, 0.82), red);
      // pale dust drifts in the low places
      float dust = smoothstep(0.68 - aw, 0.68 + aw, gn2.x + (0.5 - gHt) * 0.3 + rg3 * 0.25) * f2;
      tint = mix(tint, vec3(1.12, 1.08, 1.0), dust * 0.55);
      tint = mix(tint, vec3(1.0), 0.4 * gAbsK);
      // damp hollows: darker, a little deeper red, the stones standing dry out of them
      float hollow = (1.0 - smoothstep(0.22 - aw, 0.22 + aw, hgt + (gHt - 0.5) * 0.2)) * f2;
      tint *= mix(vec3(1.0), vec3(1.03, 0.97, 0.94), hollow);
      float lum = 1.0 + (gn2.x - 0.5) * 0.1 * f2 + (gn3.x - 0.5) * 0.12 * f3 - hollow * 0.14;
      mac = mix(mac, mac * tint * lum * mix(1.0, 0.8, gMud), dK);
      vec2 grad = gn2.yz * (0.21 * 0.55) * f2 + gn3.yz * (0.9 * 0.07) * f3;
      gTn = normalize(gTn - vec3(grad * dK, 0.0));
      gAo *= 1.0 - 0.12 * hollow * dK;
      float damp = max(hollow, gMud);
      tRough = mix(tRough, mix(0.97, 0.82, damp), dK);
      accraSpec = mix(accraSpec, mix(0.4, 0.8, damp), dK);
      accraWetGloss = mix(accraWetGloss, mix(0.3, 1.0, damp), dK);
    }
    // -- sand: on the open beach (cDw: metres inland of the waterline) dark and glossy where the swash wets it, then the
    // wrack the last high tide left, then dry and pale; trampled dips; close up, wind ripples across the sea breeze
    float sK = gSand * gdK;
    if (sK > 0.0) {
      // (by how far inland of the waterline it is, and its height above the sea, whose mean level is 0: damp over some 15 m,
      // darker by degrees with no line where it starts, and packed smooth and shining with the sky over the last five, where
      // the swash runs; a steep beach dries sooner)
      float hS = wpos.y + (gn2.x - 0.5) * 0.2 + (gn1.x - 0.5) * 0.2, wS = cDw + (gn1.x - 0.5) * 7.0 + (gn2.x - 0.5) * 2.5;
      float dmp = cBeach * (1.0 - smoothstep(3.0, 18.0, wS)) * (1.0 - smoothstep(0.9, 1.9, hS));
      float wetS = cBeach * (1.0 - smoothstep(1.5, 7.0, wS)) * (1.0 - smoothstep(0.55, 1.1, hS));
      #if SAND_KINDS > 0${SAND_LAY}
      #else
      vec3 sd = mac * (1.0 + (gn2.x - 0.5) * 0.12 * f2 + (gn3.x - 0.5) * 0.1 * f3);
      sd *= mix(vec3(1.0), vec3(0.88, 0.872, 0.87), dmp) * mix(1.0, 0.9, wetS);
      vec2 sg = (gn2.yz * (0.21 * 0.25) * f2 + gn3.yz * (0.9 * 0.05) * f3) * (1.0 - 0.75 * wetS);   // (the swash smooths it)
      #endif
      #if GROUND_DETAIL > 1
      #if SAND_KINDS == 0
      // trampled: feet have been everywhere on it. The dips are the shingle scan's stones, five times their size and the
      // other way up (dimples 10 to 30 cm across with sharp crests between), off the same anti-tiling sampler
      float trod = cBeach * (1.0 - wetS) * mix(1.0, 0.55, dmp) * gAbsK * (1.0 - smoothstep(0.05, 0.14, gdPx));
      if (trod > 0.01) {
        const float TR = 4.0;
        float tT = uGTile[${GL_SHINGLE}] * TR;
        vec2 wt = floor(vec2(uOrigin.x, -uOrigin.z) / uGTile[${GL_SHINGLE}] - uGOff[${GL_SHINGLE}].xz + 0.5);
        AtS tat = atAt(atHex(wxz / (tT * ${AT_CELL.toFixed(2)})), (vec2(vRel.x, -vRel.z) / uGTile[${GL_SHINGLE}] + uGOff[${GL_SHINGLE}].xz + mod(wt, TR)) / TR, floor(wt / TR), true);
        vec4 tn4; AT_NRM3(tn4, tat, uGNrm, ${GL_SHINGLE}.0, gDx / tT, gDy / tT);
        sg += tn4.xy * 0.85 * trod;
        sd *= 1.0 - 0.3 * trod * min(dot(tn4.xy, tn4.xy) * 3.0, 0.6);
      }
      #endif
      // the quads' tracks along the two beaches they run on: pairs of ruts a metre apart, each pair wandering its own way
      // along the shore, some stretches without, older ones fainter across them; pressed down to the damp sand, so darker,
      // with the tread in them close up
      // (not with SAND_KINDS: they follow the lines of equal distance to the water, so from above they read as thin dark
      // contours all along the beach; ruts are then the wheels' own, and the editor's tracks: the sand map)
      #if SAND_KINDS == 0
      float trk = (1.0 - wetS) * bLab * cBeach * (1.0 - smoothstep(0.1, 0.35, gdPx));
      if (trk > 0.0 && cDw > 3.0 && cDw < 42.0) {
        float along = dot(wxz, vec2(0.966, 0.259)), tread = 1.0 - smoothstep(0.008, 0.025, gdPx);
        for (int tk = 0; tk < 2; tk++) {
          vec3 T = tk == 0 ? vec3(5.5, 0.017, 1.0) : vec3(3.9, 0.031, 0.5);       // (a lane's width, its wandering, how plain)
          float tl = cDw / T.x, ti = floor(tl), ts = ti * 7.7 + float(tk) * 31.0;
          float tx = (tl - ti - 0.5) * T.x - (gnoise(vec2(along * T.y + ts, ti * 3.1)) - 0.5) * (T.x - 1.4) * 0.9, te = abs(tx) - 0.52;
          float rut = exp(-te * te * 90.0);
          if (rut < 0.02) continue;
          rut *= trk * T.z * smoothstep(0.4, 0.6, gnoise(vec2(along * 0.011 + ts * 0.43, ti * 5.7 + 40.0)));
          float tr = tread * sin(along * 42.0 + abs(te) * 55.0);
          sd *= 1.0 - 0.17 * rut + 0.06 * tr * rut;
          sg += vec2(-0.259, 0.966) * sign(tx) * te * 7.0 * rut + vec2(0.966, 0.259) * tr * 0.14 * rut;
        }
      }
      #endif
      #endif
      #if GROUND_DETAIL > 1 || SAND_KINDS > 0
      // the wrack: a broken strand of dried weed, twigs and litter along the line the last high tide reached (about
      // 1.5 m above the sea, wandering with it), a metre or so wide where it lies, gone for metres between; under it the
      // sand greyed by finer stuff, which is all that is left of it from afar. Its width in metres from the beach's
      // slope, so a steep beach and a flat one both get a strand, not a field.
      float wm = abs(wpos.y - 1.5 - (gn1.x - 0.5) * 0.45) / max(length(sl), 0.015);
      #if SAND_KINDS > 0
      wm *= max(length(sl), 0.015) / max(length(sl), max(sdSlope, 0.015));
      #endif
      #if SAND_KINDS == 0
      float band = cBeach * (1.0 - smoothstep(0.35, 1.4, wm + (gn2.x - 0.5) * 0.8)) * smoothstep(0.38, 0.55, gnoise(wxz * 0.31 + 5.3));
      #else
      float band = cBeach * (1.0 - smoothstep(0.35, 1.4, wm + (gn2.x - 0.5) * 0.8));
      // (thick and thin along it, and none of it behind the berm, where the ground is as low again but no tide comes)
      if (band > 0.0) band *= smoothstep(0.38, 0.6, sandNoise(wxz * 0.31 + 5.3).x) * mix(0.45, 1.1, sandNoise(wxz * 1.1 + 2.7).x) * (1.0 - smoothstep(34.0, 46.0, cDw)) * (1.0 - sdPK) * uSdW.x;
      #if SAND_MAP > 0
      band = max(band, sdWr);
      float sdW1 = sdP1 * uSdK[sdI1 * 3 + 2].w, sdW2 = sdP2 * uSdK[sdI2 * 3 + 2].w;
      if (sdW1 + sdW2 > 0.0) band = max(band, sandStrand(wxz, sdW1 > sdW2 ? uSdK[sdI1 * 3 + 2].w : uSdK[sdI2 * 3 + 2].w) * min((sdW1 > 0.0 ? sdP1 : 0.0) + (sdW2 > 0.0 ? sdP2 : 0.0), 1.0));
      #endif
      #endif
      if (band > 0.0) {
        #if SAND_KINDS > 0${SAND_WEED}
        #else
        sd *= 1.0 - 0.12 * band;
        float fc = 1.0 - smoothstep(0.03, 0.12, gdPx);
        if (fc > 0.0) {
          // the weed itself: tangles 10 to 40 cm across, darker where it is thick, a dry brown at its edges
          float tn1 = gnoise(wxz * 3.7 + 1.3), tn2 = gnoise(wxz * 11.0 + 4.1);
          float deb = smoothstep(0.62, 0.74, tn1 * 0.62 + tn2 * 0.38 + band * 0.18);
          vec3 weed = mix(vec3(0.16, 0.12, 0.07), vec3(0.05, 0.045, 0.03), smoothstep(0.74, 0.86, tn1 * 0.62 + tn2 * 0.38 + band * 0.18));
          sd = mix(sd, weed, deb * band * fc);
          sg += (vec2(tn2, tn1) - 0.5) * 0.25 * deb * band * fc;
        }
        #endif
      }
      #if SAND_KINDS == 0
      float fr = (1.0 - smoothstep(0.02, 0.06, gdPx)) * (1.0 - wetS);
      if (fr > 0.0) { vec2 rd = vec2(0.6, 0.8); sg += rd * (cos((dot(wxz, rd) + gn3.x * 0.6) * 52.0) * 0.06 * fr); }
      #endif
      #endif
      #if SAND_KINDS > 0${SAND_WET}
      #else
      mac = mix(mac, sd, sK);
      gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), 0.8 * wetS * sK) - vec3(sg * sK, 0.0));
      tRough = mix(tRough, mix(mix(0.96, 0.8, dmp), 0.15, wetS), sK);
      accraSpec = mix(accraSpec, mix(0.5, 1.0, wetS), sK);
      accraWetGloss = mix(accraWetGloss, 0.5, sK);
      #endif
    }
    // -- concrete yards: weathered. Dark with mould and damp where water stands and runs, in ragged areas tens of metres
    // across; laterite dust washed over it from the bare earth beside, in drifts; stains of oil and run-off a few metres
    // across. No bays or sawn joints: the class has no yard's edges to lay them by, and a grid on north over a yard
    // that faces any way was "expansion gaps just anywhere" (Kobina, 3 Dec 2026). Its cracks and patches are its scans'
    // (two of them, above)
    float cK = gConc * gdK;
    if (cK > 0.0) {
      // (broad soft edges: a narrow step on these noises drew the damp and the wash as blobs with outlines)
      float damp = smoothstep(0.42, 0.82, gn1.x * 0.6 + gn2.x * 0.4);
      float wash = smoothstep(0.4, 0.86, gj.x * 0.6 + (1.0 - gn2.x) * 0.4) * (1.0 - damp);
      float stain = smoothstep(0.6, 0.86, gn2.x) * 0.2 * f2 + smoothstep(0.64, 0.9, gn3.x) * 0.14 * f3;
      vec3 cc = mac * (1.0 - stain) * (1.0 + (gn2.x - 0.5) * 0.14 * f2);
      cc = mix(cc, cc * vec3(0.58, 0.61, 0.57), damp * 0.75);
      cc = mix(cc, mix(cc, vec3(0.27, 0.17, 0.105), 0.5), wash * 0.55);
      mac = mix(mac, cc, cK);
      tRough = mix(tRough, mix(0.86, 0.68, damp), cK);
      accraSpec = mix(accraSpec, mix(0.7, 0.9, damp), cK);
    }
  }
  #endif
  #if GROUND_DETAIL > 0
  // ---- the look painted in the editor (src/render/groundLook.ts; Kobina, 3 Dec 2026: "make it possible to edit dirt
  // places"): wet, leaves, dust and bumps a 10 m cell, smoothed across the cells, their edges wandering as the classes'
  // do; the detail drawn here: the water stands in the hollows first, the leaves lie one by one
  // (one read: the filtered cells fall off over a cell round a painted one, and a noise on that fall breaks the straight
  // edges up, as the roads' (roadMaterial.ts LOOK_MAIN); a second read where a noise moved the pixel cost a dependent
  // fetch for the same)
  // (the look was read above, with the detail's noises; its own noises, three more a pixel and one for its edge, cost
  // 0.3 ms a screen of painted ground at 1080p, 3 Dec 2026: it takes the detail's and the class borders')
  if (lkOn) {
    lk = clamp(lk * (0.35 + 1.3 * gj.y) * 1.25 - 0.1, 0.0, 1.0) * fadeK(uFade[FADE_PAINTED], dist, gj.x) * (1.0 - gWet);
    if (lk.r + lk.g + lk.b + lk.a > 0.004) {
      float lpx = gdPx;
      vec3 ln = gn2, ln3 = gn3;
      float lb = gn1.x, lf2 = f2, lf3 = f3;
      // (the fine scale breaks the outline: where it is not made (Medium) or has faded, the class borders' 1.4 m noise
      // does it; with the broad and middle scales alone the puddles were round discs, Medium's look check, 3 Dec 2026)
      float hf = mix(mix(0.5, gj.z, 1.0 - smoothstep(0.3, 0.8, lpx)), ln3.x, lf3);
      float hol = smoothstep(0.56, 0.3, lb * 0.4 + ln.x * 0.42 + hf * 0.18);
      // bumps: mounds a few metres across and clods in the normal, the dips darker
      if (lk.a > 0.0) {
        gTn = normalize(gTn - vec3((ln.yz * (0.21 * 0.9) * lf2 + ln3.yz * (0.9 * 0.12) * lf3) * lk.a, 0.0));
        mac *= 1.0 - 0.12 * lk.a * hol * lf2;
        gAo *= 1.0 - 0.1 * lk.a * hol * lf2;
      }
      // dust: pale and matte, the detail under it softened
      if (lk.b > 0.0) {
        float dd = lk.b * (0.75 + 0.25 * mix(0.5, ln3.x, lf3));
        mac = mix(mac, vec3(0.36, 0.29, 0.21) * (0.9 + 0.2 * ln.x), dd * 0.8);
        tRough = mix(tRough, 0.98, dd);
        accraSpec = mix(accraSpec, 0.35, dd);
        gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), dd * 0.5));
      }
      // leaves: one by one close up, their colour from afar
      if (lk.g > 0.0) {
        #if GROUND_DETAIL > 1
        float lfK = 1.0 - smoothstep(0.012, 0.035, lpx);
        mac = mix(mac, vec3(0.2, 0.12, 0.055), lk.g * 0.45 * (1.0 - lfK));
        if (lfK > 0.0) {
          vec3 lc = mac; vec2 lg = vec2(0.0);
          float la = leafLitter(wxz, min(0.95, lk.g * 1.1), lpx, lc, lg) * lfK;
          mac = mix(mac, lc, la);
          gTn = normalize(gTn - vec3(lg * la, 0.0));
          tRough = mix(tRough, 0.8, la);
        }
        #else
        mac = mix(mac, vec3(0.2, 0.12, 0.055), lk.g * 0.45);
        #endif
      }
      // wet: damp and dark first, then mud on earth, then water standing in the hollows, joining up as it gets wetter
      if (lk.r > 0.0) {
        // (wetter in the low ground, drier on the rises: a painted patch is not one wetness, and its edge breaks up)
        float w = clamp(lk.r * (0.7 + 0.6 * (1.0 - lb)), 0.0, 1.0), damp = smoothstep(0.0, 0.5, w);
        mac *= mix(1.0, 0.55, damp);
        float mudK = smoothstep(0.3, 0.7, w) * gDirt;
        mac = mix(mac, vec3(0.085, 0.06, 0.04), mudK * 0.6);
        gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), 0.35 * mudK));       // (mud slumps over the clods)
        // (damp earth soaks the water up: darker, a little glossier, not a mirror; the sun's highlight over it at 0.35 was
        // a white glare across the ground, 3 Dec 2026)
        tRough = mix(tRough, mix(0.78, 0.58, mudK), smoothstep(0.1, 0.5, w));
        accraSpec = mix(accraSpec, mix(0.55, 0.75, mudK), smoothstep(0.1, 0.5, w));
        accraWetGloss = mix(accraWetGloss, 1.2, damp);
        // (only in the hollows: a third of the ground at the wettest), a soaked dark rim round each; the water muddy, as
        // reflective as water is (F0 0.02, half a dielectric's), its surface stirred a little so it is not a mirror
        float px = w * 0.55 + hol - 1.08;
        float pool = smoothstep(0.0, 0.05, px), rim = smoothstep(-0.14, 0.0, px) * (1.0 - pool);
        mac *= 1.0 - 0.35 * rim;
        mac = mix(mac, vec3(0.05, 0.038, 0.026), pool);
        if (pool > 0.0) {
          tRough = mix(tRough, 0.05, pool);
          // (the ripples only in the water: two noises' gradients, a few centimetres and a few millimetres across)
          #if GROUND_DETAIL > 1
          vec2 rip = gnoised(wxz * 5.0 + 3.3).yz * 0.02 + gnoised(wxz * 17.0 + 1.7).yz * 0.01;
          #else
          vec2 rip = vec2(0.0);                        // (Medium: still water)
          #endif
          gTn = normalize(mix(gTn, vec3(rip, 1.0), pool));
          accraSpec = mix(accraSpec, 0.5, pool);
          gAo = mix(gAo, 1.0, pool);
        }
      }
    }
  }
  #endif
  bool wBed = uWaterOn > 0.5 || uWaterOwn > 0.5;
  vec3 waterCol = wBed ? mac * gMod * gAo * 0.5 : mix(uWater.rgb, macW * 0.35, uWater.a);
  diffuseColor.rgb = mix(mac * gMod * gAo, waterCol, gWet);
  tRough = mix(tRough, wBed ? 0.45 : 0.05, gWet);
  gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), gWet));
  #if RAIN_RINGS > 0
  // (rings where the drops strike, a dull surface beaten rough farther off, and no sun in it: water/plainSurf.ts)
  if (!wBed && gWet > 0.02 && uRainOn.x > 0.0) {
    float rnPx = dist * 0.0011 / max(abs(toCam.y) / dist, 0.1);
    vec3 ring = rainRings(wxz, rnPx, uRainOn.x, uRainOn.z) * gWet;
    gTn = normalize(gTn - vec3(ring.xy, 0.0));
    tRough = mix(tRough, 0.2 + 0.25 * smoothstep(0.004, 0.08, rnPx), gWet * min(uRainOn.x * 3.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5), 0.8 * ring.z);
  }
  #endif
  // ---- while gpuocean is the water (uWaterOwn), what is under it is its bed, not the photograph (which, taken from
  // above, is the water's own colour): under the sea wet sand at the waterline going to dark silt with depth, under
  // the lagoons and rivers mud. Seen through the water's thin edge, or with the water hidden in the editor.
  if (uWaterOwn > 0.5) {
    #if SEA_BED > 0
    float depth = uTide - wpos.y, under = smoothstep(-0.05, 0.3, depth);
    // (the new look, Quality.surf: no line where the beach stops. Its own damp sand runs on down to a metre or two and
    // gives way to the bed over a stretch that wanders with the ground's noises)
    // (from the waterline on: kept down to half a metre it lay along the beach as a dark strip between the clear water and the sand)
    under *= 1.0 - cBeach * (1.0 - smoothstep(0.0, 0.5, depth + (gj.x - 0.5) * 0.2));
    gSeaSoft = (1.0 - 0.84 * exp(-0.2 * max(depth, 0.0))) * smoothstep(0.05, 0.5, depth);
    #define getSunShadow(M, L, I) mix(getSunShadow(M, L, I), 1.0, gSeaSoft)
    #if SAND_KINDS > 0 && SAND_MAP > 0
    // (a sand patch drawn in the shallows is as it was drawn, down to a few metres: src/render/shore/sandGlsl.ts)
    under *= 1.0 - clamp(sdP1 + sdP2, 0.0, 1.0) * (1.0 - smoothstep(2.0, 5.0, depth));
    #endif
    #else
    float depth = -wpos.y, under = smoothstep(0.1, 0.6, depth);
    #endif
    float bedAmt = max(under, gWet);
    if (bedAmt > 0.0) {
      vec3 bnd = gnoised(wxz * 0.13);
      float bn = bnd.x;
      // a pixel's length on the bed at 1080p (no derivatives in this branch): what is finer fades out before it aliases
      float bdPx = dist * 0.0011 / max(abs(toCam.y) / dist, 0.1);
      // wet sand at the waterline going to dark silt with depth; the mottling some 8 m across fades out from the air
      #if BED_SAND > 0
      // the same sand, sorted by the waves: paler and greyer, then silt with depth (water/bedGlsl.ts, the rocks' drifts take
      // it too), in patches tens of metres across where weed, shell and silt lie, its grain the beach's own scan close by
      vec3 bed = seaBedCol(depth);
      float bdBig = gnoise(wxz * 0.021 + 3.7) * 0.62 + gnoise(wxz * 0.06 + 9.2) * 0.23 + bn * 0.15;
      bed *= mix(vec3(1.0), vec3(0.6, 0.66, 0.58), smoothstep(0.53, 0.7, bdBig) * smoothstep(1.0, 3.5, depth)) * (1.0 + 0.16 * (0.5 - bdBig));
      float bdScan = (1.0 - smoothstep(0.03, 0.12, bdPx)) * uGTex;
      if (bdScan > 0.0) {
        float tl = uGTile[5];
        AtS bat = atAt(atHex(wxz * ${(1 / GCELL).toFixed(5)}), vec2(vRel.x, -vRel.z) / tl + uGOff[5].xz, floor(vec2(uOrigin.x, -uOrigin.z) / tl - uGOff[5].xz + 0.5), true);
        vec3 bmn = textureLod(uGAlb, vec3(0.5, 0.5, 5.0), 12.0).rgb, bal; vec4 bnr;
        AT_ALBM(bal, bat, uGAlb, 5.0, gDx / tl, gDy / tl, bmn);
        AT_NRM1(bnr, bat, uGNrm, 5.0, gDx / tl, gDy / tl);
        bed *= mix(1.0, clamp(glum(bal) / max(glum(bmn), 0.02), 0.35, 1.9), bdScan * bedAmt);
        gTn = normalize(gTn + vec3(bnr.xy * (0.6 * bdScan * bedAmt), 0.0));
      }
      #else
      vec3 bed = mix(vec3(0.176, 0.149, 0.105), vec3(0.07, 0.075, 0.065), smoothstep(0.5, 12.0, depth));
      #endif
      float bdFine = 1.0 - smoothstep(0.6, 2.5, bdPx);
      bed = mix(bed, vec3(0.075, 0.068, 0.055), gWet * (1.0 - under)) * (1.0 + (0.4 * bn - 0.2) * bdFine);
      diffuseColor.rgb = mix(diffuseColor.rgb, bed, bedAmt);
      tRough = mix(tRough, 0.6, bedAmt);
      // its relief, which the heightmap's 31 m texels cannot hold, in its normal, from the mottling's own noise (bnd: no
      // lookup of its own): low mounds some 8 m across, and sand ripples about a metre apart, their crests across the
      // swell running in from the south-west, bent around the mounds and strongest in the hollows between them. They
      // are wave ripples: they give way below the depth the swell stirs. Both fade out before they could alias.
      if (uBedRelief > 0.0) {
        vec2 rpDir = vec2(0.6, 0.8);
        #if BED_SAND > 0
        // (as wave ripples lie: a hand or two apart, breaking off and bending, and only in patches; from more than some
        // thirty metres they are gone. A metre apart and all one way they ruled the whole bed like a page, 23 Dec 2026)
        float rpPh = (dot(wxz, rpDir) + 2.2 * bn + 0.5 * gnoise(wxz * 0.9 + 5.1)) * 12.0;
        float rpK = (1.0 - smoothstep(0.03, 0.1, bdPx)) * (1.0 - smoothstep(18.0, 40.0, depth)) * smoothstep(0.62, 0.3, bdBig) * mix(1.0, 0.35, bn);
        #else
        float rpPh = (dot(wxz, rpDir) + 2.2 * bn) * 5.7;
        float rpK = (1.0 - smoothstep(0.15, 0.4, bdPx / 1.1)) * (1.0 - smoothstep(18.0, 40.0, depth)) * mix(1.0, 0.35, bn);
        #endif
        // (sharper crests than troughs: the slope of sin + sin 2x / 4; the mounds 0.6 m high)
        vec2 rpG = (rpDir * ((cos(rpPh) + 0.5 * cos(2.0 * rpPh)) * 0.17 * rpK) + bnd.yz * (0.08 * bdFine)) * bedAmt * uBedRelief;
        gTn = normalize(gTn - vec3(rpG, 0.0));
        #if BED_SAND > 0
        // (their crests washed pale, the darker coarse grains and shell bits lying in the troughs)
        diffuseColor.rgb *= 1.0 + (0.1 * sin(rpPh) - 0.04 * cos(2.0 * rpPh)) * rpK * bedAmt * smoothstep(0.4, 1.4, depth) * uBedRelief;
        #endif
      }
      #if WATER_TEX == 0
      // (under the plain sheet: the same net as on what swims over it, seaLife/light.ts seaNet)
      float ntK = uCaust.x * 2.5 * exp(-0.12 * max(depth, 0.0)) * under * (1.0 - smoothstep(0.02, 0.1, bdPx));
      if (ntK > 0.001) {
        diffuseColor.rgb *= 1.0 + ntK * seaNet(vec2(wxz.x, -wxz.y), uCaust.y);
      }
      #endif
    }
  }
  #if SEA_BED > 0
  else {
    // (under the plain sheet of Low and Medium: what is under water has no mirror of its own, the sheet is the mirror. Left as wet as the
    // swash leaves it, the sand there threw the sun up through the water as white blobs, seen from 60 m, 24 Dec 2026. At a low angle it
    // stays: there the two mirror the same sky, and without the sand's the shallows went a dull brown)
    float sunk = smoothstep(0.0, 0.2, uTide - wpos.y) * max(cBeach, gWet) * smoothstep(0.25, 0.7, toCam.y / dist);
    tRough = mix(tRough, 0.92, sunk);
    #if GROUND_DETAIL > 0
    accraSpec *= 1.0 - sunk;
    #endif
  }
  #endif
  ${SAND_CLOUD}
  #if GRADE_N > 0
  if (gWall > 0.0) {
    // cast concrete, weathered: streaks down the face, a darker foot
    float streak = gnoise(vec2(dot(wxz, vec2(gFace.z, gFace.x)) * 0.55, wpos.y * 0.05));
    vec3 wc = vec3(0.30, 0.29, 0.265) * (0.82 + 0.3 * streak) * (0.9 + 0.1 * gnoise(vec2(wpos.y * 2.3, dot(wxz, vec2(gFace.z, gFace.x)) * 0.2)));
    diffuseColor.rgb = mix(diffuseColor.rgb, wc, gWall);
    gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), gWall));
    tRough = mix(tRough, 0.9, gWall);
  }
  #endif
  #if GRASS_CANOPY > 0
  grsCanopy *= (1.0 - gWet) * (1.0 - gWall);
  #endif`;

const FRAG_NORMAL = /* glsl */ `
  {
    vec3 T = normalize(vec3(1.0, 0.0, 0.0) - nMacro * nMacro.x), B = cross(nMacro, T);
    vec3 nP = normalize(T * gTn.x + B * gTn.y + nMacro * gTn.z);
    normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);
    #ifdef RAIN_WET
    rwUp = nMacro;
    #endif
  }`;
