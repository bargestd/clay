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
import { GRASS_CANOPY_GLSL, GRASS_GLSL, GRASS_WIND, grassCanopyLight } from './grassGlsl';
import { seaMaskTexture } from './water/seaExtent';
import { warmPrograms } from './warm';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms, wetPatch } from './materials';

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
/** metres per texture repeat */
const GTILE = [4.0, 3.6, 2.6, 3.0, 3.4, 3.6, 3.2, 5.0, 3.4];
const ROT = { c: 0.8, s: 0.6, scale: 0.71 };       // anti-tiling second sample, as on the roads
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
  /** gpuocean's inland water may be laid on this terrain (Quality.ocean 2; see setWater). Without it the water
   *  frame's sampler is not in the shader: one of the fragment stage's 16 texture units back */
  water?: boolean;
}

const fract = (x: number) => x - Math.floor(x);

/** the scene's alpha where the terrain lays the inland water's frame (setWaterMark): between 0.05 and 0.2, below the
 *  glass's marks (lighting/ssr.ts: 0.25 to 0.75) and above nothing else */
export const WATER_MARK = 0.125;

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
    /** the camera under the sea: the light's caustic web on the bed (x its strength, gpuocean's under-water caustics times
     *  the sun's level; 0 above the water: nothing drawn), y the clock */
    uCaust: { value: new THREE.Vector2(0, 0) },
    /** Quality.bedRelief: the bed's ripples and mounds (0: none) */
    uBedRelief: { value: 0 },
    uCls: { value: null as THREE.Texture | null }, uClsOn: { value: 0 },
    uGAlb: { value: null as THREE.Texture | null }, uGNrm: { value: null as THREE.Texture | null }, uGOrm: { value: null as THREE.Texture | null },
    uGTex: { value: 0 }, uSplatFar: { value: 500 },
    /** splatting A/B: 0 = the four nearest cells height-blended, 1 = the dominant class only (one texture set) */
    uSplat1: { value: 0 },
    /** grass: time (s), dryness of the season (0 the rains .. 1 harmattan), -, - */
    uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) },
    /** beyond this distance (m) only the dominant ground class is textured */
    uSplatNear: { value: 150 },
    uGOff: { value: GTILE.map(() => new THREE.Vector3()) }, uGOff2: { value: GTILE.map(() => new THREE.Vector2()) }, uGTile: { value: GTILE.slice() },
    /** built-up coverage on the ring grid, and the carpet height (m) at full coverage */
    uCover: { value: null as THREE.Texture | null }, uCarpetH: { value: CARPET_H },
    /** ground below this height (m) is not drawn: the sea covers it (setSeaCull); only inside the sea's extent (its mask
     *  on the ring grid: src/render/water/seaExtent.ts), so ground lowered elsewhere stays drawn */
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
    u.uSplatFar.value = o.splatFar;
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
    const water = o.water ? 1 : 0;
    m.defines = { ...m.defines, GRADE_N: gradeN, GRASS: grass, GRASS_CANOPY: canopy, WATER_TEX: water, SCULPT: 0, SCULPT_FINE: fine, PAINT: 0, CUT_DROP: 0, RIVER_CUT: 0 };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, streetLightUniforms(shared), { uOrigin: origin, uNight: shared.uNight, uHaze: shared.uHaze, uFadeR: shared.uFadeR });
      wetPatch(sh, shared);
      sh.vertexShader = patchVertex(sh.vertexShader);
      // (the grass's light: read from the defines, which the program's key carries)
      if (Number(sh.defines?.GRASS_CANOPY ?? 0) > 0) sh.fragmentShader = grassCanopyLight(sh.fragmentShader);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
        .replace('#include <map_fragment>', FRAG_MAP)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
        .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));      // by day the night texture is not read`)
        // gpuocean's inland water goes on where the terrain has water (gLay), under the haze (see setWater): its frame is
        // premultiplied linear radiance with its coverage in alpha, first row at the top
        .replace('#include <fog_fragment>', `
          #if WATER_TEX > 0
          if (uWaterOn > 0.5 && gLay > 0.02) {
            vec4 wo = texture2D(uWaterTex, vec2(gl_FragCoord.x, uWaterRes.y - gl_FragCoord.y) / uWaterRes);
            gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - gLay * wo.a) + gLay * wo.rgb * uWaterGain;
            if (uWaterMark > 0.5 && gLay * wo.a > 0.5) gl_FragColor.a = ${WATER_MARK.toFixed(3)};
          }
          #endif
          ${HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)')}`);
    };
    m.customProgramCacheKey = () => `terrain-m3-g${gradeN}-gr${grass}-gc${this.material?.defines?.GRASS_CANOPY ?? 0}-w${water}-s${this.material?.defines?.SCULPT ?? 0}-sf${fine}-p${this.material?.defines?.PAINT ?? 0}`;
    this.material = m;
    // the nodes over a cutting: the same material, but where a coarse mesh (one row of vertices inside a 20 m cutting
    // from 15.6 m spacing on) slants up from the floor to the land, those pixels are dropped and the cutting's model and
    // road show (a discard costs a draw the GPU's early rejection of hidden pixels: only these nodes pay it). Drawn
    // only with grading
    const mc = this.cutMaterial = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.8 });
    mc.defines = { ...m.defines, CUT_DROP: gradeN > 0 ? 1 : 0, RIVER_CUT: 0 };
    mc.onBeforeCompile = m.onBeforeCompile;
    mc.customProgramCacheKey = () => `terrain-m3-cut-rc${mc.defines?.RIVER_CUT ?? 0}-g${gradeN}-gr${grass}-gc${mc.defines?.GRASS_CANOPY ?? 0}-w${mc.defines?.WATER_TEX ?? water}-s${mc.defines?.SCULPT ?? 0}-sf${fine}-p${mc.defines?.PAINT ?? 0}`;
    this.meshes = (gf ? [g, gq, gc, gcq, gf] : [g, gq, gc, gcq]).map((geo, n) => {
      const mesh = new THREE.Mesh(geo, n === 2 || n === 3 ? mc : m);
      // (the water frame is one camera's view: the reflection probes' captures keep the terrain's own water)
      mesh.onBeforeRender = (_r, _s, camera) => { u.uWaterOn.value = this.waterCamera !== null && camera === this.waterCamera ? 1 : 0; };
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.name = ['terrain', 'terrain-quarters', 'terrain-cut', 'terrain-cut-quarters', 'terrain-fine'][n];
      mesh.visible = n < 4;
      this.object.add(mesh);
      return mesh;
    });
    this.setFine(o.fine ?? 0);
    // the cut nodes' program is used while the city loads, not on the frame the first cutting comes in range
    // (src/render/warm.ts): one node of no size (spacing 0, every vertex on one point), drawn for the first seconds
    if (this.cutRects.length) {
      const wg = patch(new THREE.InstancedBufferAttribute(new Float32Array(4), 4), 6);
      wg.instanceCount = 1;
      const w = new THREE.Mesh(wg, mc);
      w.onBeforeRender = this.meshes[2].onBeforeRender;
      w.name = 'terrain-cut';
      this.warmed = warmPrograms(this.object, [w], true);
    }

    // the picker renders depth with this (the patch grid only becomes terrain in the vertex shader)
    this.pickMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.pickMaterial.defines = { ...this.pickMaterial.defines, GRADE_N: gradeN, GRASS: 0, SCULPT: 0, SCULPT_FINE: fine };
    this.pickMaterial.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, { uOrigin: origin, uFadeR: shared.uFadeR });
      sh.vertexShader = patchVertex(sh.vertexShader);
    };
    this.pickMaterial.customProgramCacheKey = () => `terrain-m3-pick-g${gradeN}-s${this.pickMaterial?.defines?.SCULPT ?? 0}-sf${fine}`;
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
    for (const m of [this.material, this.cutMaterial, this.pickMaterial, ...this.sculptMaterials] as (THREE.Material & { defines?: Record<string, unknown> })[]) {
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
    for (const m of [this.material, this.cutMaterial] as (THREE.Material & { defines: Record<string, unknown> })[]) {
      if (m.defines.PAINT === (on ? 1 : 0)) continue;
      m.defines.PAINT = on ? 1 : 0;
      m.needsUpdate = true;
    }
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
  update(camera: THREE.Camera, agl: number): void {
    this.sendRows();
    this.updateOrigin();
    if (this.warmed?.()) this.warmed = null;
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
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
      this.u.uGOff2.value[k].set(fract((ROT.c * ux - ROT.s * uy) * ROT.scale), fract((ROT.s * ux + ROT.c * uy) * ROT.scale));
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
  float coastFade(vec2 p) {
    float e = min(min(p.x - uCoastB.x, uCoastB.z - p.x), min(p.y - uCoastB.y, uCoastB.w - p.y));
    return smoothstep(0.0, ${f1(COAST.edge)}, e);
  }
  float coastModel(float base, vec4 c, float fade) {
    float wb = (1.0 - smoothstep(${f1(COAST.beachIn)}, ${f1(COAST.beachOut)}, abs(c.x))) * fade;
    float h = base + ((c.x > 0.0 ? c.x * ${f1(COAST.up)} : c.x * ${f1(COAST.down)}) - base) * wb;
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
    for (int k = gradeFirst(f); k < GRADE_N; k++) {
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
    for (int k = gradeFirst(f); k < GRADE_N; k++) {
      vec4 r = uGrR[k];
      vec2 q = f - r.xy;
      if (q.x >= 0.0 && q.y >= 0.0 && q.x <= r.z - 1.0 && q.y <= r.w - 1.0) return texture(uGrade, (q + vec2(0.5, 0.5 + grO(k))) / sz).bg;
    }
    return vec2(1e4, 0.0);
  }
  vec3 gradeSlope(vec2 p) {
    vec2 f = vec2(p.x - uGrQ.x, uGrQ.y - p.y) * uGrQ.z;
    vec2 sz = vec2(textureSize(uGrade, 0));
    for (int k = gradeFirst(f); k < GRADE_N; k++) {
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
      transformed.y -= uCurv * dot(dc.xz, dc.xz);`)
    // under the sea (setSeaCull): the margin grows with the grid spacing by more than the bed can rise over a triangle
    // (it shelves at 1:29 at most), so a vertex put away takes no triangle that reaches the waterline with it
    .replace('#include <project_vertex>', `#include <project_vertex>
      if (projectionMatrix[3][3] < 0.5) gl_Position.z -= projectionMatrix[3][2] * ${f1(GROUND_BACK)} / (gl_Position.w + ${f1(GROUND_BACK)});
      #if SCULPT > 0 && SCULPT_FINE > 0
      // Roads over sculpted ground lie on the shape the level under the finest draws. Where that level goes over to the
      // coarser mesh with distance, the mesh can stand over the road between its corners (by 20 cm on the sculpts of Nov
      // 2026) and broke it into dashes from the air: sculpted ground goes back this far in depth there, and nowhere else.
      if (sculptedHere && projectionMatrix[3][3] < 0.5) {
        float back = ${f1(FINE_BACK)} * clamp((length(dc) - uFineM.x) * uFineM.y, 0.0, 1.0);
        gl_Position.z -= projectionMatrix[3][2] * back / (gl_Position.w + back);
      }
      #endif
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
  uniform sampler2D uSlD;
  uniform sampler2D uSlR;
  uniform vec4 uDB;
  uniform vec4 uRB;
  uniform float uExag;
  uniform float uRelief;
  uniform sampler2D uMacC;
  uniform sampler2D uMacG;
  uniform sampler2D uMacR;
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
  uniform vec2 uCaust;
  uniform float uBedRelief;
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
  uniform float uSplatFar;
  uniform float uSplat1;
  uniform float uSplatNear;
  #if GRASS > 0
  uniform vec4 uGrass;
  ${GRASS_GLSL}
  #endif
  #if GRASS_CANOPY > 0
  ${GRASS_CANOPY_GLSL}
  #endif
  uniform vec3 uGOff[9];
  uniform vec2 uGOff2[9];
  uniform float uGTile[9];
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
  // one ground layer: albedo relative to the layer's mean (so the Sentinel colour keeps the hue), tangent normal, ORM
  vec3 gLayer(int li, vec2 rel, float bl, bool near, out vec3 tn, out vec3 orm) {
    vec2 uv = rel / uGTile[li] + uGOff[li].xz;
    vec2 uv2 = mat2(${ROT.c}, ${ROT.s}, ${-ROT.s}, ${ROT.c}) * ((uv - uGOff[li].xz) * ${ROT.scale}) + uGOff2[li];
    float L = float(li);
    vec3 a = mix(texture(uGAlb, vec3(uv, L)).rgb, texture(uGAlb, vec3(uv2, L)).rgb, bl);
    // the normal map's anti-tiling sample only matters up close
    tn = (near ? mix(texture(uGNrm, vec3(uv, L)).xyz, texture(uGNrm, vec3(uv2, L)).xyz, bl) : texture(uGNrm, vec3(uv, L)).xyz) * 2.0 - 1.0;
    orm = texture(uGOrm, vec3(uv, L)).rgb;
    vec3 mean = textureLod(uGAlb, vec3(0.5, 0.5, L), 12.0).rgb;
    vec3 rc = a / max(mean, vec3(0.02));
    return clamp(mix(vec3(glum(a) / max(glum(mean), 0.02)), rc, 0.35), 0.3, 2.2);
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
  vec2 sl = texture(uSlR, rUv).rg;
  if (eD > 0.0) {
    float k = smoothstep(0.0, 1.0, clamp(eD / ${EDGE_FADE.toFixed(1)}, 0.0, 1.0));
    sl = mix(sl, texture(uSlD, dUv).rg, k);
  }
  // ---- near the sea the coast model reshapes the ground (waterline, bluff faces): its slope by central differences of
  // the model, the heightmap carried along by its own slope
  float cSteep = 0.0, cBeach = 0.0;
  if (uCoastR.w > 0.5) {
    vec2 csz = vec2(textureSize(uCoast, 0));
    vec2 ca = coastAtlas(vec2(vLoc.x - uCoastR.x, uCoastR.y - vLoc.y) * uCoastR.z);
    vec2 cuv = ca / csz;
    vec4 c0 = ca.x < 0.0 ? vec4(${COAST_NONE.toFixed(1)}, ${COAST_NONE.toFixed(1)}, 0.0, 0.0) : texture(uCoast, cuv);
    // the open coast's beach and shallows, where the coast model has shaped the ground
    cBeach = (1.0 - smoothstep(${f1(COAST.beachOut)}, ${f1(COAST.beachOut + 13)}, abs(c0.x))) * coastFade(vLoc);
    if (abs(c0.x) < ${COAST_ACTIVE.dw.toFixed(1)} || abs(c0.y) < ${COAST_ACTIVE.s.toFixed(1)}) {
      float fade = coastFade(vLoc);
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
  // ---- Sentinel-2 colour: ring outside the detail domain; inside, the city as photographed, except within the road
  // radius where the ground without roofs and roads lies under the road and building meshes
  vec3 mac = texture(uMacR, rUv).rgb;
  if (eD > 0.0) {
    float nearW = uRoadNear > 0.0 ? 1.0 - smoothstep(uRoadNear * 0.86, uRoadNear * 0.98, dH) : 0.0;
    vec3 md = texture(uMacC, dUv).rgb;
    if (nearW * uMacGOn > 0.0) md = mix(md, texture(uMacG, dUv).rgb, nearW * uMacGOn);
    mac = mix(mac, md, smoothstep(0.0, 300.0, eD));
  }
  mac = max(mix(vec3(glum(mac)), mac, uMacSat), 0.0) * uMacWarm;
  // bare faces of the coastal bluffs: weathered laterite and rock whatever the 10 m photo caught there
  float rk = smoothstep(0.45, 0.85, cSteep);
  mac = mix(mac, vec3(0.20, 0.12, 0.075) * (0.85 + 0.3 * gnoise(wxz * 0.15)), rk * 0.75);
  // the banks of a cutting: cut laterite, greyed where it has been pitched with stone
  #if GRADE_N > 0
  float bank = smoothstep(0.22, 0.5, gSteep);
  mac = mix(mac, mix(vec3(0.115, 0.062, 0.036), vec3(0.085, 0.08, 0.07), smoothstep(0.5, 0.8, gnoise(wxz * 0.07))) * (0.75 + 0.5 * gnoise(wxz * 0.9)),
    bank * (0.45 + 0.4 * smoothstep(0.3, 0.7, gnoise(wxz * 0.19 + 5.0))));
  #endif
  // bare and built ground keeps its blue well under its green (dusty ground here is about 0.63 in linear terms): mixed
  // 10 m pixels of red, grey and blue roofs come out mauve, and the M0 sky light pushes further that way. Water keeps
  // its colour (below).
  vec3 macW = mac;
  mac.b = min(mac.b, mac.g * uMacBG);
  // ---- ground classes: the four nearest 10 m cells (jittered borders) at any distance for water; close up their
  // textures, height-blended
  vec3 gMod = vec3(1.0);
  vec3 gTn = vec3(0.0, 0.0, 1.0);
  float tRough = 0.94, gAo = 1.0, gWet = 0.0, gGrass = 0.0;
  // (where gpuocean's inland water frame is laid: see WATER_TEX below)
  float gLay = 0.0;
  #if PAINT > 0
  float gPaint = 0.0;
  vec3 pCol = vec3(0.0);
  #endif
  if (uClsOn > 0.5 && eD > 0.0) {
    vec2 gp = vec2(vLoc.x - uDB.x, uDB.w - vLoc.y) * 0.1 - 0.5;
    gp += (vec2(gnoise(wxz * 0.11), gnoise(wxz * 0.11 + 5.7)) - 0.5) * 1.3 + (vec2(gnoise(wxz * 0.7 + 1.3), gnoise(wxz * 0.7 + 9.1)) - 0.5) * 0.4;
    ivec2 i0 = ivec2(floor(gp));
    vec2 f = gp - floor(gp);
    ivec2 mx = textureSize(uCls, 0) - 1;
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
    for (int k = 1; k < 4; k++) for (int q = 0; q < k; q++) if (w[k] > 0.0 && w[q] > 0.0 && c[k] == c[q]) { w[q] += w[k]; w[k] = 0.0; }
    float wet = 0.0;
    for (int k = 0; k < 4; k++) wet += c[k] == 9 ? w[k] : 0.0;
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
    // the four-cell blend up close; beyond uSplatNear only the dominant class (one texture set instead of up to four),
    // switched over a band dithered on a 0.5 m world grid so there is no ring
    if (uSplat1 > 0.5 || dist > uSplatNear * (0.8 + 0.4 * ghash(floor(wxz * 2.0)))) {
      int best = 0;
      for (int k = 1; k < 4; k++) if (w[k] > w[best]) best = k;
      for (int k = 0; k < 4; k++) w[k] = k == best ? 1.0 : 0.0;
    }
    // (how much of this ground is grass: the grass class, and under half of the sparse one)
    for (int k = 0; k < 4; k++) gGrass += c[k] == 2 ? w[k] : (c[k] == 4 ? 0.4 * w[k] : 0.0);
    float splat = uGTex * (1.0 - smoothstep(uSplatFar * 0.6, uSplatFar, dist));
    if (splat > 0.0) {
      float bl = smoothstep(0.3, 0.7, gnoise(wxz * 0.045 + 17.0));
      vec2 gRel = vec2(vRel.x, -vRel.z);
      vec3 m4[4]; vec3 n4[4]; vec3 o4[4]; float hb[4];
      float hmax = -1.0;
      for (int k = 0; k < 4; k++) {
        m4[k] = vec3(1.0); n4[k] = vec3(0.0, 0.0, 1.0); o4[k] = vec3(1.0, 1.0, 0.0); hb[k] = -1.0;
        if (w[k] <= 0.0) continue;
        if (c[k] < 9) m4[k] = gLayer(c[k], gRel, bl, dist < 120.0, n4[k], o4[k]);
        hb[k] = w[k] + (c[k] < 9 ? o4[k].r : 0.55) * 0.5;
        hmax = max(hmax, hb[k]);
      }
      float tot = 0.0;
      vec3 sm = vec3(0.0), sn = vec3(0.0), so = vec3(0.0);
      for (int k = 0; k < 4; k++) {
        float b = max(hb[k] - (hmax - 0.16), 0.0);
        tot += b; sm += m4[k] * b; sn += n4[k] * b; so += o4[k] * b;
      }
      sm /= tot; sn /= tot; so /= tot;
      // steep ground (the coast's bluff faces) is rock
      if (rk > 0.0) {
        vec3 rn, ro;
        vec3 rm = gLayer(7, gRel, bl, dist < 120.0, rn, ro);
        sm = mix(sm, rm, rk); sn = mix(sn, rn, rk); so = mix(so, ro, rk);
      }
      // detail fades with distance before it can alias; up close a little stronger
      float near = 1.0 - smoothstep(25.0, 140.0, dist);
      float s = splat * mix(0.75, 1.0, near);
      gMod = mix(vec3(1.0), sm, s);
      gTn = normalize(vec3(sn.xy * s * mix(0.55, 1.0, near), max(sn.z, 0.2)));
      gAo = mix(1.0, so.r, 0.55 * s);
      // ground is rough at any scale that shows here: the scans' roughness only varies it (no sheen towards the sun)
      tRough = mix(tRough, clamp(so.g * 1.05, 0.8, 1.0), s);
    }
  }
  #if PAINT > 0
  // ---- painted ground (Paint Ground in the editor): the painted class's colour over the photograph, as strongly as it
  // was painted, keeping a little of the photograph's light and shade; its textures and grass are its class's (above)
  if (gPaint > 0.0) mac = mix(mac, pCol * mix(1.0, glum(mac) / max(glum(pCol), 0.02), 0.35), gPaint);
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
    float lush = grassLush(uGrass.y);
    float gPatch = grassPatch(wxz);
    vec3 green = grassGreen(gPatch, lush);
    float cover = grassCover(gGrass, gPatch, lush);
    vec3 gc = green * clamp(glum(mac) / 0.15, 0.55, 1.5);
    #if GRASS_CANOPY > 0
    // a layer of blades (grassGlsl.ts GRASS_CANOPY_GLSL): from low down more of it is grass, less the ground between
    float gMv = max(toCam.y, 0.0) / dist;
    cover = grassSeen(cover, gMv);
    #if GRASS_CANOPY > 1
    // tufts and hollows (a pixel's size on the ground: 1080p's, stretched along the view as it nears the horizon)
    vec3 gTuft = grassTufts(wxz, dist * 0.0011 * inversesqrt(max(gMv, 0.05)), gMv, 1.0);
    gTn = normalize(gTn - vec3(gTuft.xy * cover, 0.0));
    gc *= gTuft.z;
    #endif
    #endif
    // under the grass blades (grass.ts, uGrass.z their radius): the ground between them, in their shade
    if (uGrass.z > 0.0) gc *= mix(0.72, 1.0, smoothstep(uGrass.z * 0.45, uGrass.z, dist));
    #if GRASS > 1
    vec2 wdir = vec2(${GRASS_WIND[0]}, ${GRASS_WIND[1]});
    float gust = grassGust(wxz, uGrass.x);
    gc *= 1.0 + (0.24 * gust - 0.1) * uGrass.w;        // (uGrass.w: the wind, the Grass settings')
    float gNear = 1.0 - smoothstep(18.0, 75.0, dist);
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
  bool wBed = uWaterOn > 0.5 || uWaterOwn > 0.5;
  vec3 waterCol = wBed ? mac * gMod * gAo * 0.5 : mix(uWater.rgb, macW * 0.35, uWater.a);
  diffuseColor.rgb = mix(mac * gMod * gAo, waterCol, gWet);
  tRough = mix(tRough, wBed ? 0.45 : 0.05, gWet);
  gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), gWet));
  // ---- while gpuocean is the water (uWaterOwn), what is under it is its bed, not the photograph (which, taken from
  // above, is the water's own colour): under the sea wet sand at the waterline going to dark silt with depth, under
  // the lagoons and rivers mud. Seen through the water's thin edge, or with the water hidden in the editor.
  if (uWaterOwn > 0.5) {
    float depth = -wpos.y, under = smoothstep(0.1, 0.6, depth), bedAmt = max(under, gWet);
    if (bedAmt > 0.0) {
      vec3 bnd = gnoised(wxz * 0.13);
      float bn = bnd.x;
      // a pixel's length on the bed at 1080p (no derivatives in this branch): what is finer fades out before it aliases
      float bdPx = dist * 0.0011 / max(abs(toCam.y) / dist, 0.1);
      // wet sand at the waterline going to dark silt with depth; the mottling some 8 m across fades out from the air
      vec3 bed = mix(vec3(0.176, 0.149, 0.105), vec3(0.07, 0.075, 0.065), smoothstep(0.5, 12.0, depth));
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
        float rpPh = (dot(wxz, rpDir) + 2.2 * bn) * 5.7;
        float rpK = (1.0 - smoothstep(0.15, 0.4, bdPx / 1.1)) * (1.0 - smoothstep(18.0, 40.0, depth)) * mix(1.0, 0.35, bn);
        // (sharper crests than troughs: the slope of sin + sin 2x / 4; the mounds 0.6 m high)
        vec2 rpG = (rpDir * ((cos(rpPh) + 0.5 * cos(2.0 * rpPh)) * 0.17 * rpK) + bnd.yz * (0.08 * bdFine)) * bedAmt * uBedRelief;
        gTn = normalize(gTn - vec3(rpG, 0.0));
      }
      // the sun's light focused by the waves into a moving web on the bed, seen from under the water (two layers of
      // noise drifting apart; brightest just under the surface)
      if (uCaust.x > 0.0 && under > 0.0) {
        vec2 cp = wxz * 0.45;
        float c1 = gnoise(cp + vec2(uCaust.y * 0.31, uCaust.y * 0.17)), c2 = gnoise(cp * 1.37 - vec2(uCaust.y * 0.23, -uCaust.y * 0.29));
        float web = pow(clamp(1.0 - abs(c1 - c2) * 5.0, 0.0, 1.0), 6.0);
        diffuseColor.rgb *= 1.0 + web * uCaust.x * 2.5 * exp(-depth * 0.12) * under;
      }
    }
  }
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
  }`;
