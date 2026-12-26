// Fallen and falling leaves under the plants and planted areas that were given them in the editor (Kobina, 18 Dec 2026:
// "let's bring the fallen leaves work into the game ... something we can apply to plants/clusters of plants when we
// want"). The leaves are the leaf playground's own (playground/leaves.html): its crate wasm/accra-leaves lays them, flies
// them, picks their level and paints them, in a worker of their own (src/workers/leaves.worker.ts), and both draw with
// the same shader parts (leafGlsl.ts). The page puts the worker's lists on the GPU and draws:
//
//   leaf 0   a curled sheet of 64 triangles, its relief, light through it     a leaf of many pixels
//   leaf 1   the same of 12 triangles
//   leaf 2   two triangles and no relief                                      a leaf of a few pixels
//   sheet    the ground's cover as one skin over ground and pavement, its colour the leaves' litter, cut to where they
//            lie: rising through the single leaves as they thin out (from 0.4 of Quality.leafReach to all of it), in fine
//            tiles where a heap stands, 1 m steps further off, 2 m past 45 m; gone by Quality.leafFar (fade.ts leafSheet)
//
// The single leaves' reach shrinks by itself where more would be drawn than Quality.leaves. Nothing at all is loaded or
// run until a plant with leaves is in a loaded chunk; a chunk's beds come with its plants (VegChunk.beds).
//
// Cost (perf-gate): four programs, nine draws at most, no shadow casters (a leaf is under a shadow texel); a message and
// a buffer each way a frame; the leaves' pictures 7 MB a kind of leaf in use, painted in the worker. Measured numbers:
// docs/worklog/leaves-session.md.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { wind, windVelocity2 } from '../core/wind';
import type { TerrainSampler } from '../gen/terrainSampler';
import { H } from '../npc/layout';
import type { StreetLife } from '../npc/life';
import { memory } from '../stream/memory';
import type { VegHost } from '../veg/layer';
import { ANTI_TILE_GLSL, AT_CELL } from './antiTile';
import { FADE_GLSL, fadeUniform } from './fade';
import { HEAP_GLSL, LEAF_SHAPE_GLSL, LEAF_TINT_GLSL, N_GLSL } from './leafGlsl';
import { CARS_AT, F_HEAD, LEAF_U, MAT, OUT, SHEET_F, STREET_MAX, wordsFor, type LeafReply, type LeafRequest } from './leafWire';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { warmPrograms } from './warm';

export interface LeavesOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  q: Quality;
  shared: SharedUniforms;
  terrain: TerrainSampler;
  /** the detail domain (west, south, east, north) */
  detail: readonly number[];
  /** the layer its meshes draw on */
  layer: number;
  life: () => StreetLife | null;
  game: (out: Float32Array, cap: number) => number;
}

/** the terrain's corners the leaves ask for are this far apart (m; wasm game.rs STEP), and this many are answered a frame */
const CORNER = 3.90625, CORNERS = 384;
const GAME_CARS = 16;
/** how far off a vehicle of the street's stirs any leaf (m from the camera's foot; wasm/accra-leaves game.rs street) */
const STIR = 60;
/** sheet tiles a row of the heights' texture */
const SLOTW = 32;
/** what lies on the ground and bears leaves (grass.ts LIE, without the drains' masks), and what does not */
const LIE = ['roads_', 'detail_', 'landmark_', 'drawn_roads', 'surfpatch', 'structures'];
const NONE = ['detail_streetlights', 'detail_roadsigns', 'detail_signalheads', 'landmarkglass'];
const lies = (n: string): boolean => LIE.some((p) => n.startsWith(p)) && !NONE.some((p) => n.startsWith(p));

/** the sheet tiles there is room for: its wide ones to the reach, and the fine ones round the camera */
const slotsFor = (far: number): number => Math.ceil((Math.PI * ((far + 40) / 16) ** 2 + 400) / SLOTW) * SLOTW;

// ---------------------------------------------------------------------------------------------------------- the shaders

const SRGB = /* glsl */ `
  // (the leaves' pictures are kept as they are and turned to light here: a driver writes an sRGB texture ten times slower)
  vec3 lfLin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }`;

/** the sun's light and direction as three's light loop leaves them (as the trees, hedges and grass take them) */
function lightsWithSun(): string {
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(call)) throw new Error('leaves: three\'s light loop changed');
  return 'vec3 lfSun = vec3(0.0); vec3 lfSunDir = vec3(0.0, 1.0, 0.0);\n' + chunk.split(call).join(`lfSun = directLight.color; lfSunDir = directLight.direction;\n${call}`);
}

interface Common { uCol: { value: THREE.Texture }; uNrm: { value: THREE.Texture }; uLit: { value: THREE.Texture }; uH: { value: THREE.Texture }; uLfTime: { value: number }; uReach: { value: number }; uOrgW: { value: THREE.Vector2 } }

/** a single leaf's material: `far` the two-triangle leaf, with no relief */
function leafMaterial(shared: SharedUniforms, u: Common, far: boolean, tex = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, streetLightUniforms(shared), { uNight: shared.uNight, uHaze: shared.uHaze, uCol: u.uCol, uNrm: u.uNrm, uTime: u.uLfTime });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute uvec4 iA; attribute uvec4 iB;
        uniform float uTime;
        #define uFlat ${far ? '1.0' : '0.0'}
        varying vec2 vUVl; varying vec3 vT; varying vec3 vPW; flat varying float vL; flat varying vec4 vLf;
        vec4 a1, a2, a3;
        ${LEAF_SHAPE_GLSL}`)
      .replace('#include <beginnormal_vertex>', `
        a1 = normalize(vec4(unpackSnorm2x16(iA.w), unpackSnorm2x16(iB.x)));
        a2 = vec4(vec2(iB.y & 0xffffu, iB.y >> 16) / 131070.0, float((iB.z >> 8) & 0xffu) / 255.0, float(iB.z >> 16) / 65535.0);
        a3 = vec4(vec3(iB.w & 0xffu, (iB.w >> 8) & 0xffu, (iB.w >> 16) & 0xffu) / 255.0, 0.0);
        vec3 lfP, lfN, lfT;
        leafForm(position.x, position.y, lfP, lfN, lfT);
        vec3 objectNormal = qr(a1, lfN);`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = uintBitsToFloat(iA.xyz) + qr(a1, lfP);
        vT = (viewMatrix * vec4(qr(a1, normalize(lfT)), 0.0)).xyz;
        vUVl = vec2(position.x * 0.5 + 0.5, position.y); vL = float(iB.z & 0xffu); vLf = vec4(a3.xy, a2.w, 0.0);
        vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uCol, uNrm; uniform float uNight;
        varying vec2 vUVl; varying vec3 vT; varying vec3 vPW; flat varying float vL; flat varying vec4 vLf;
        ${SRGB}${LEAF_TINT_GLSL}
        ${HAZE_PARS}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `
        vec4 lfC = texture(uCol, vec3(vUVl, vL));
        { // the outline kept as the leaf shrinks on the screen: a small mip's cover is spread thin
          vec2 px = vUVl * vec2(128.0, 256.0);
          float lod = log2(max(max(length(dFdx(px)), length(dFdy(px))), ${1 << tex}.0)); // (Quality.leafTex: its finest level is that one)
          if (lfC.a * (1.0 + lod * 0.28) < 0.5) discard;
        }
        bool lfBackF = dot(vNormal, vViewPosition) < 0.0;
        vec3 lfA = leafTint(lfLin(lfC.rgb), vLf.z);
        ${far ? 'vec4 lfM = vec4(0.5, 0.5, 0.35, 0.25);' : 'vec4 lfM = texture(uNrm, vec3(vUVl, vL)); if (lfBackF) lfA = leafBack(lfA);'}
        lfA *= mix(1.0, 0.5, vLf.y * 0.85);
        diffuseColor.rgb = lfA;`)
      .replace('#include <roughnessmap_fragment>', `
        float lfGl = mix(lfM.a * (lfBackF ? 0.4 : 1.0), 0.82, vLf.y * 0.8);
        float roughnessFactor = mix(0.85, 0.24, lfGl);`)
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.0;
        vec3 normal = normalize(vNormal);
        ${far ? '' : `{ vec3 t = normalize(vT - normal * dot(normal, vT)), b = cross(normal, t);
          vec2 g = (lfM.xy - 0.5) * 2.0;
          normal = normalize(normal + (b * g.x + t * g.y) * 0.9); }`}
        if (lfBackF) normal = -normal;
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_begin>', lightsWithSun())
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // the sun through the leaf, and the shade of those lying on it
          vec3 V = normalize(vViewPosition);
          float th = lfM.b * (1.0 - vLf.y * 0.45), bt = max(-dot(normal, lfSunDir), 0.0) * 0.75 + 0.25 * pow(max(dot(-V, lfSunDir), 0.0), 4.0);
          reflectedLight.directDiffuse += pow(lfA, vec3(0.72)) * vec3(1.15, 1.1, 0.5) * lfSun * RECIPROCAL_PI * th * bt * 0.95;
          float ao = vLf.x * mix(0.65, 1.0, vLf.x);
          reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vPW'));
  };
  m.customProgramCacheKey = () => `fallen-leaf${far ? '-far' : ''}-${tex}`;
  return m;
}

/** the sheet's: `solid` the near heaps', cut out and written to depth; else laid over the ground like a decal */
function sheetMaterial(shared: SharedUniforms, u: Common, solid: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, transparent: !solid, depthWrite: solid,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, streetLightUniforms(shared), { uNight: shared.uNight, uHaze: shared.uHaze, uFade: fadeUniform, uLit: u.uLit, uH: u.uH, uReach: u.uReach, uOrgW: u.uOrgW, uWetS: shared.uWet });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 iS; attribute vec4 iT;
        uniform highp sampler2D uH; uniform float uReach; uniform vec2 uOrgW;
        varying vec3 vPW; varying vec2 vPl; varying vec4 vF; flat varying vec4 vTn;
        vec4 lfAt(ivec2 g) { int s = int(iS.w + 0.5); g = clamp(g, ivec2(0), ivec2(${MAT - 1})); return texelFetch(uH, ivec2(s % ${SLOTW}, s / ${SLOTW}) * ${MAT} + g, 0); }
        // the top of what lies there: the ground and heap, and the loose leaves as far as the sheet stands for them
        float lfTop(vec4 h, float k) { return h.x + h.y * k * 0.012; }`)
      .replace('#include <beginnormal_vertex>', `
        ivec2 lfG = ivec2(position.xz * ${(MAT - 1).toFixed(1)} + 0.5);
        vec4 lfH = lfAt(lfG);
        vec2 lfXZ = iS.xy + position.xz * iS.z;
        float lfD = length((modelMatrix * vec4(lfXZ.x, lfH.x, lfXZ.y, 1.0)).xyz - cameraPosition);
        float lfK = smoothstep(uReach * 0.4, uReach, lfD);
        float lfS = iS.z / ${(MAT - 1).toFixed(1)};
        ivec2 lfA = max(lfG - 1, ivec2(0)), lfB = min(lfG + 1, ivec2(${MAT - 1}));
        vec3 objectNormal = normalize(vec3(
          (lfTop(lfAt(ivec2(lfA.x, lfG.y)), lfK) - lfTop(lfAt(ivec2(lfB.x, lfG.y)), lfK)) / (float(lfB.x - lfA.x) * lfS), 1.0,
          (lfTop(lfAt(ivec2(lfG.x, lfA.y)), lfK) - lfTop(lfAt(ivec2(lfG.x, lfB.y)), lfK)) / (float(lfB.y - lfA.y) * lfS)));`)
      .replace('#include <begin_vertex>', `
        // (a little off the ground, more where it is drawn from coarser triangles; a heap's own skin where it is)
        vec3 transformed = vec3(lfXZ.x, lfTop(lfH, lfK) + 0.003 + min(lfD * 0.0005, 0.08), lfXZ.y);
        vPW = (modelMatrix * vec4(transformed, 1.0)).xyz; vPl = lfXZ + uOrgW; vF = vec4(lfH.yzw, lfK); vTn = iT;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uLit; uniform float uNight, uWetS;
        varying vec3 vPW; varying vec2 vPl; varying vec4 vF; flat varying vec4 vTn;
        ${SRGB}${N_GLSL}${HEAP_GLSL}
        ${ANTI_TILE_GLSL}
        ${FADE_GLSL}
        ${HAZE_PARS}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `
        float lfDist = length(vViewPosition), lfPx = max(length(dFdx(vPW)), length(dFdy(vPW)));
        float lfFd = fadeK(uFade[FADE_LEAF_SHEET], lfDist, vn(vPl * 0.11));
        float lfCv = clamp(vF.x, 0.0, 1.0) * vF.w, lfHp = vF.y;
        if (lfFd <= 0.0 || (lfCv < 0.004 && lfHp < 0.004)) discard;
        float lfL = vTn.x * 3.0;
        vec2 lfU = vPl * 0.5, lfDx = dFdx(lfU), lfDy = dFdy(lfU);
        AtS lfS = atAt(atHex(lfU / ${AT_CELL.toFixed(2)}), lfU, vec2(0.0), true);
        vec4 lfT = vec4(0.0); float lfM = 0.0;
        // its top: whole loose leaves, as many as lie there, where they are no longer drawn one by one
        if (lfCv > 0.004) {
          AT_TEX3(lfT, lfS, uLit, lfL + 2.0, lfDx, lfDy);
          float e = 0.03 + smoothstep(0.008, 0.05, lfPx) * 0.45;
          lfM = smoothstep(-e, e, lfT.a - 1.0 + lfCv) * smoothstep(0.004, 0.03, lfCv);
        }
        // the heap's body under them
        float lfCm = 0.0;
        if (lfHp > 0.004 && lfM < 0.98) {
          vec4 c0; AT_TEX3(c0, lfS, uLit, lfL, lfDx, lfDy);
          ${solid ? 'if (vF.z > 0.02) { vec4 c1; AT_TEX3(c1, lfS, uLit, lfL + 1.0, lfDx, lfDy); c0 = mix(c0, c1, vF.z); }' : '// (far off the rotten layer is its colour alone: heapCore)'}
          lfCm = smoothstep(0.0, 0.004 + lfPx * 0.2, lfHp + c0.a * 0.014 - 0.016);
          lfT = mix(c0, lfT, lfM);
        }
        float lfAl = max(lfM, lfCm) * lfFd;
        ${solid ? 'if (lfAl < 0.5) discard;' : 'if (lfAl < 0.01) discard; diffuseColor.a = lfAl;'}
        float lfTp = lfM / max(max(lfM, lfCm), 1e-4), lfRot = vF.z * (1.0 - lfTp);
        vec3 lfC = lfLin(lfT.rgb);
        lfC = mix(heapCore(lfC, vF.z), heapTop(lfC) * SPECK(vPl, lfPx), lfTp) * mix(vTn.yzw, vec3(1.0), lfRot);
        float lfW = max(uWetS, lfRot * (0.55 + 0.35 * fb(vPl * 3.0)));
        lfC *= mix(1.0, 0.78, lfW);
        float lfAo = 0.45 + 0.55 * lfT.a;
        diffuseColor.rgb = lfC;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.34, lfW * smoothstep(0.2, 0.7, lfT.a));')
      .replace('#include <normal_fragment_maps>', `
        { // the leaves' own relief, gone before it is under a pixel
          float hd = lfT.a * mix(0.005, 0.011, lfTp) * (1.0 - smoothstep(0.003, 0.014, lfPx));
          vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition), r1 = cross(dp2, normal), r2 = cross(normal, dp1);
          float det = dot(dp1, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(hd) * r1 + dFdy(hd) * r2) * 0.8);
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= lfAo; reflectedLight.indirectSpecular *= lfAo;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vPW'));
  };
  m.customProgramCacheKey = () => `fallen-sheet${solid ? '-solid' : ''}`;
  return m;
}

// -------------------------------------------------------------------------------------------------------- the geometry

/** a flat sheet of nu x nv cells: a leaf's (u -1..1, v 0..1), or (`ground`) a tile's (x, z 0..1) */
function sheetGeometry(nu: number, nv: number, ground: boolean): THREE.InstancedBufferGeometry {
  const p: number[] = [], ix: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...(ground ? [i / nu, 0, j / nv] : [(i / nu) * 2 - 1, j / nv, 0]));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; ix.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  // (never read: three shades a mesh with no normals flat, and its shader then has none of ours)
  g.setAttribute('normal', new THREE.Int8BufferAttribute(new Int8Array(p.length).fill(1), 3));
  g.setIndex(ix);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  g.instanceCount = 0;
  return g;
}
function withLeaves(g: THREE.InstancedBufferGeometry, cap: number): THREE.InstancedInterleavedBuffer {
  const b = new THREE.InstancedInterleavedBuffer(new Uint32Array(cap * LEAF_U), LEAF_U);
  b.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0));
  g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4));
  return b;
}
function withTiles(g: THREE.InstancedBufferGeometry, cap: number): THREE.InstancedInterleavedBuffer {
  const b = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * SHEET_F), SHEET_F);
  b.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iS', new THREE.InterleavedBufferAttribute(b, 4, 0));
  g.setAttribute('iT', new THREE.InterleavedBufferAttribute(b, 4, 4));
  return b;
}

/** one draw: its mesh and the buffer its list goes into */
interface Draw { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer; stride: number }
interface Pics { cap: number; gen: number; tex: THREE.DataArrayTexture[]; done: number }

export class FallenLeaves {
  readonly group = new THREE.Group();
  /** what there is now (the Debug pane, tools): plants with leaves near, tiles, sheets, in the air, waiting, lying;
   *  drawn: lying, in the air, sheets; the worker's ms; the single leaves' reach */
  readonly st = { beds: 0, tiles: 0, sheets: 0, air: 0, waiting: 0, lying: 0, drawn: [0, 0, 0], ms: 0, reach: 0, paintMs: 0, frames: 0, meshes: 0 };
  enabled = true;
  private worker: Worker | null = null;
  private readonly q: Quality;
  private readonly slots: number;
  private readonly u: Common;
  private draws: Draw[] = [];
  private heights: THREE.DataTexture | null = null;
  private warm: (() => boolean) | null = null;
  private readonly warmGroup = new THREE.Group();
  /** the buffer that goes to and fro (null while the worker has it) */
  private buf: ArrayBuffer | null = null;
  private owedDt = 0;
  private near = 0;
  private asked = 0;
  private wet = -1;
  private halves = false;
  /** the loaded chunks' beds (bedAt) */
  private readonly own = new Map<number, { beds: Float32Array; cx: number; cz: number }>();
  /** whether a plant standing at (x, z) (world, three's axes) has a bed in a loaded chunk: for the editor, whose plants
   *  with no leaves set shed the road-side trees' default ones where the generation gave them a bed (Quality.leafTrees) */
  bedAt(x: number, z: number): boolean {
    for (const { beds, cx, cz } of this.own.values()) for (let i = 0; i < beds.length; i += 16) if (Math.abs(cx + beds[i] - x) < 0.2 && Math.abs(cz + beds[i + 1] - z) < 0.2) return true;
    return false;
  }
  /** chunks' beds as they came and went since the last frame, and which attachment holds a chunk's now */
  private readonly changed = new Map<number, { beds: Float32Array | null; cx: number; cz: number }>();
  private readonly held = new Map<number, unknown>();
  private readonly boxes = new Map<number, Float64Array>();
  /** meshes that lie on the ground: the number the worker has them under, 0 if it has not */
  private readonly ground = new Map<THREE.Mesh, number>();
  private readonly watched = new Set<THREE.Object3D>();
  private nextMesh = 1;
  private walk: IterableIterator<[THREE.Mesh, number]> | null = null;
  /** corners asked for and not yet answered (pairs) */
  private readonly ask = new Int32Array(16384);
  private askFrom = 0;
  private askN = 0;
  private pics: Pics | null = null;
  private next: Pics | null = null;
  private uploads: (() => void)[] = [];
  private readonly boxesOut = new Float32Array(GAME_CARS * 8);
  private readonly m4 = new THREE.Matrix4();
  private readonly fwd = new THREE.Vector3();
  private readonly blow = new THREE.Vector2();
  private readonly size = new THREE.Vector2();
  private readonly blank = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1);

  constructor(private readonly o: LeavesOptions) {
    this.q = o.q;
    this.slots = slotsFor(o.q.leafFar);
    this.group.name = 'fallen_leaves';
    this.group.visible = false;
    this.warmGroup.name = 'fallen_leaves_warm';
    const flat = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
    flat.needsUpdate = true; this.blank.needsUpdate = true;
    this.u = { uCol: { value: this.blank }, uNrm: { value: this.blank }, uLit: { value: this.blank }, uH: { value: flat }, uLfTime: { value: 0 }, uReach: { value: o.q.leafReach }, uOrgW: { value: new THREE.Vector2() } };
  }

  /** the vegetation's host with this listening: a chunk's beds come and go with its plants */
  wrap(v: VegHost): VegHost {
    return {
      get ready() { return v.ready; },
      attach: (c, r) => {
        const a = v.attach(c, r);
        const had = this.held.has(c.key);
        if (a && r.veg?.beds?.length) { this.held.set(c.key, a); this.set(c.key, r.veg.beds, (c.x0 + c.x1) / 2, -(c.y0 + c.y1) / 2); }
        else if (a && had) { this.held.delete(c.key); this.set(c.key, null, 0, 0); }
        return a;
      },
      detach: (c, a) => {
        // (a chunk made again: its new plants come before the old go)
        if (this.held.get(c.key) === a) { this.held.delete(c.key); this.set(c.key, null, 0, 0); }
        v.detach(c, a);
      },
    };
  }
  private set(key: number, beds: Float32Array | null, cx: number, cz: number): void {
    this.changed.set(key, { beds, cx, cz });
    if (beds) this.own.set(key, { beds, cx, cz }); else this.own.delete(key);
    if (beds && !this.worker) this.boot();
  }

  private tell(m: LeafRequest, t: Transferable[] = []): void { this.worker!.postMessage(m, t); }

  /** the first leaves anywhere: the worker, the buffers, the programs */
  private boot(): void {
    const { q, o } = { q: this.q, o: this.o };
    const w = this.worker = new Worker(new URL('../workers/leaves.worker.ts', import.meta.url), { type: 'module', name: 'leaves' });
    w.onmessage = (ev: MessageEvent<LeafReply>) => this.heard(ev.data);
    this.tell({ type: 'start', cap: q.leaves, reach: q.leafReach, air: q.leafAir, far: q.leafFar, slots: this.slots, loose: q.leafSheet > 0, x0: o.detail[0], z0: -o.detail[3], tex: q.leafTex });
    this.buf = new ArrayBuffer(Math.ceil(wordsFor(q.leaves, q.leafAir, this.slots) / 2) * 8);
    const near = leafMaterial(o.shared, this.u, false, q.leafTex), far = leafMaterial(o.shared, this.u, true, q.leafTex), solid = sheetMaterial(o.shared, this.u, true), laid = sheetMaterial(o.shared, this.u, false);
    let bytes = 0;
    const add = (g: THREE.InstancedBufferGeometry, buf: THREE.InstancedInterleavedBuffer, stride: number, mat: THREE.Material, name: string, order: number) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = name; mesh.renderOrder = order; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.raycast = () => {};
      mesh.layers.set(o.layer);
      this.group.add(mesh);
      this.draws.push({ mesh, geom: g, buf, stride });
      bytes += (buf.array as Uint32Array).byteLength;
    };
    const FORMS: [number, number][] = [[4, 8], [2, 3], [1, 1]];
    for (const [what, cap] of [['lying', q.leaves], ['air', q.leafAir]] as const) {
      FORMS.forEach(([a, b], r) => { const g = sheetGeometry(a, b, false); add(g, withLeaves(g, cap), LEAF_U, r < 2 ? near : far, `leaves_${what}${r}`, 0); });
    }
    for (let r = 0; r < 3; r++) { const n = r === 2 ? 8 : 16, g = sheetGeometry(n, n, true); add(g, withTiles(g, this.slots), SHEET_F, r === 0 ? solid : laid, `leaves_sheet${r}`, r === 0 ? 0 : 3); }
    const W = SLOTW * MAT, Hh = (this.slots / SLOTW) * MAT;
    const t = this.heights = new THREE.DataTexture(new Float32Array(W * Hh * 4), W, Hh, THREE.RGBAFormat, THREE.FloatType);
    t.needsUpdate = true;
    this.u.uH.value = t;
    bytes += W * Hh * 16;
    memory.add('leaves', bytes);
    this.group.matrixAutoUpdate = false;
    o.scene.add(this.group, this.warmGroup);
    // the programs' first use while nothing hangs on it: a leaf and a tile of no size each
    const one = (mat: THREE.Material, g: THREE.InstancedBufferGeometry) => { g.instanceCount = 1; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.layers.set(o.layer); return m; };
    const wl = [near, far].map((m) => { const g = sheetGeometry(1, 1, false); withLeaves(g, 1); return one(m, g); });
    const ws = [solid, laid].map((m) => { const g = sheetGeometry(1, 1, true); withTiles(g, 1); return one(m, g); });
    this.warm = warmPrograms(this.warmGroup, [...wl, ...ws]);
    // what lies on the ground, as it is and as it comes
    this.rescan();
    // (three's event is one shared object, and a listener before this one that moves things in another scene, as the
    // grass does, leaves it empty: then the scene is looked through again, twice a second at most)
    const onChild = (e: { type: string; child: THREE.Object3D | null }): void => {
      if (!e.child) { this.missed = true; return; }
      if (lies(e.child.name)) this.top(e.child, e.type === 'childadded');
    };
    o.scene.addEventListener('childadded', onChild);
    o.scene.addEventListener('childremoved', onChild);
  }

  // ---------------------------------------------------------------------------------------- what lies under the leaves
  private readonly tops = new Set<THREE.Object3D>();
  private missed = false;
  private rescanAt = 0;
  private top(ob: THREE.Object3D, added: boolean): void {
    if (added === this.tops.has(ob)) return;
    if (added) this.tops.add(ob); else this.tops.delete(ob);
    this.came(ob, added);
  }
  private rescan(): void {
    this.missed = false;
    const here = this.o.scene.children;
    for (const t of this.tops) if (t.parent !== this.o.scene) this.top(t, false);
    for (const c of here) if (lies(c.name)) this.top(c, true);
  }
  private readonly sub = (e: { type: string; target: unknown; child: THREE.Object3D | null }): void => {
    if (e.child) this.came(e.child, e.type === 'childadded');
    else for (let t = e.target as THREE.Object3D | null; t; t = t.parent) if (this.tops.has(t)) { this.top(t, false); this.missed = true; break; }
  };
  private came(ob: THREE.Object3D, added: boolean): void {
    if (NONE.some((p) => ob.name.startsWith(p))) return;
    const m = ob as THREE.Mesh;
    if (m.isMesh) {
      if (added) { if (!(m as unknown as THREE.InstancedMesh).isInstancedMesh && m.geometry?.getAttribute('position')?.array instanceof Float32Array) this.ground.set(m, 0); }
      else { const id = this.ground.get(m); if (id) { this.tell({ type: 'unmesh', id }); this.st.meshes--; } this.ground.delete(m); }
    } else if (added && !this.watched.has(ob)) { this.watched.add(ob); ob.addEventListener('childadded', this.sub); ob.addEventListener('childremoved', this.sub); }
    else if (!added && this.watched.delete(ob)) { ob.removeEventListener('childadded', this.sub); ob.removeEventListener('childremoved', this.sub); }
    for (const c of ob.children) this.came(c, added);
  }
  /** a few of the ground's meshes a frame: those under leaves near the camera go to the worker, one a frame, and are
   *  let go again well past them */
  private grounds(x: number, z: number): void {
    const now = performance.now();
    if (this.missed && now - this.rescanAt > 500) { this.rescanAt = now; this.rescan(); }
    if (!this.boxes.size || !this.ground.size) return;
    for (let k = 0; k < 24; k++) {
      this.walk ??= this.ground.entries();
      const e = this.walk.next();
      if (e.done) { this.walk = null; return; }
      const [m, id] = e.value, g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const s = g.boundingSphere!, me = m.matrixWorld.elements, mx = s.center.x + me[12], mz = s.center.z + me[14];
      const d = Math.hypot(mx - x, mz - z) - s.radius;
      if (id) { if (d > this.q.leafFar + 200) { this.tell({ type: 'unmesh', id }); this.ground.set(m, 0); this.st.meshes--; } continue; }
      if (d > this.q.leafFar + 60) continue;
      let over = false;
      for (const b of this.boxes.values()) if (mx + s.radius > b[0] && mx - s.radius < b[2] && mz + s.radius > b[1] && mz - s.radius < b[3]) { over = true; break; }
      if (!over) continue;
      m.updateMatrixWorld();
      const n = this.nextMesh++, pos = (g.getAttribute('position').array as Float32Array).slice();
      const ix = g.index ? (g.index.array as Uint32Array | Uint16Array).slice() : null;
      this.ground.set(m, n); this.st.meshes++;
      this.tell({ type: 'mesh', id: n, pos, index: ix, m: Float32Array.from(m.matrixWorld.elements) }, ix ? [pos.buffer, ix.buffer] : [pos.buffer]);
      return;
    }
  }
  /** the ground changed in a box (map metres: west, south, east, north) */
  groundMoved(x0: number, y0: number, x1: number, y1: number): void {
    if (this.worker) this.tell({ type: 'ground', x0, z0: -y1, x1, z1: -y0 });
  }

  // ------------------------------------------------------------------------------------------------- the worker's answers
  private heard(r: LeafReply): void {
    if (r.type === 'error') { console.error('leaves worker:', r.message); this.enabled = false; this.group.visible = false; return; }
    if (r.type === 'bounds') { this.boxes.set(r.key, r.box); return; }
    if (r.type === 'paint') { this.painted(r); return; }
    const u = new Uint32Array(r.buf), f = new Float32Array(r.buf), d = new Float64Array(r.buf, 0, 2);
    const st = this.st, inf = OUT.info;
    this.near = f[inf + 5] + f[inf + 8];
    st.beds = f[inf + 5]; st.tiles = f[inf + 6]; st.sheets = f[inf + 7]; st.air = f[inf + 8]; st.waiting = f[inf + 9]; st.lying = f[inf + 10];
    st.ms = f[OUT.ms]; st.reach = f[inf + 2]; st.frames++;
    let at = F_HEAD;
    const take = (k: number, n: number) => {
      const w = this.draws[k], c = n / w.stride;
      w.geom.instanceCount = c; w.mesh.visible = c > 0;
      if (c) {
        (w.buf.array as Uint32Array).set(w.stride === LEAF_U && k < 6 ? u.subarray(at, at + n) : f.subarray(at, at + n));
        w.buf.clearUpdateRanges(); w.buf.addUpdateRange(0, n); w.buf.needsUpdate = true;
      }
      at += n;
      return c;
    };
    if (f[inf + 3] === 1) { let n = 0; for (let k = 0; k < 3; k++) n += take(k, u[OUT.rest + k]); st.drawn[0] = n; }
    let n = 0; for (let k = 0; k < 3; k++) n += take(3 + k, u[OUT.air + k]); st.drawn[1] = n;
    n = 0; for (let k = 0; k < 3; k++) n += take(6 + k, u[OUT.sheet + k]); st.drawn[2] = n;
    // the corners asked for: kept in a ring, answered a few a frame
    const na = u[OUT.ask], ring = this.ask, I = new Int32Array(r.buf, at * 4, na);
    for (let i = 0; i < na; i++) ring[(this.askFrom + this.askN + i) & 16383] = I[i];
    this.askN += na; at += na;
    const nh = u[OUT.heights];
    if (nh) this.putHeights(f, u, at, nh);
    const ox = d[0], oz = d[1];
    if (this.group.matrix.elements[12] !== ox || this.group.matrix.elements[14] !== oz) {
      this.group.matrix.makeTranslation(ox, 0, oz); this.group.matrixWorldNeedsUpdate = true;
      this.u.uOrgW.value.set(((ox % 4096) + 4096) % 4096, ((oz % 4096) + 4096) % 4096);
    }
    this.u.uReach.value = f[inf + 2];
    this.paint(f[inf + 4]);
    this.buf = r.buf;
  }
  /** the sheet tiles just laid: each slot's 17 x 17 heights into the texture */
  private putHeights(f: Float32Array, u: Uint32Array, at: number, n: number): void {
    const r = this.o.renderer, gl = r.getContext() as WebGL2RenderingContext, t = this.heights!;
    const tex = (r.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
    const st = r.state as unknown as { bindTexture(type: number, tex: WebGLTexture): void; pixelStorei(k: number, v: number | boolean): void };
    const W = SLOTW * MAT, N = MAT * MAT * 4, data = t.image.data as unknown as Float32Array;
    if (tex) {
      st.bindTexture(gl.TEXTURE_2D, tex);
      st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    }
    for (let i = 0; i < n; i++, at += 1 + N) {
      const s = u[at], x = (s % SLOTW) * MAT, y = Math.floor(s / SLOTW) * MAT, px = f.subarray(at + 1, at + 1 + N);
      if (tex) gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, MAT, MAT, gl.RGBA, gl.FLOAT, px);
      else for (let j = 0; j < MAT; j++) data.set(px.subarray(j * MAT * 4, (j + 1) * MAT * 4), ((y + j) * W + x) * 4);
    }
  }

  // -------------------------------------------------------------------------------------------------- the leaves' pictures
  /** `n` kinds of leaf are wanted: painted in the worker, sent up a piece a frame; the textures grow 2, 4, 8 kinds */
  private paint(n: number): void {
    const p = this.next ?? this.pics;
    if (n <= this.asked) return;
    if (!p || n > p.cap) {
      const cap = n <= 2 ? 2 : n <= 4 ? 4 : 8;
      if (this.next) { for (const t of this.next.tex) t.dispose(); this.uploads = []; memory.add('leaves', -this.next.cap * kindBytes(this.q.leafTex)); }
      const s = this.q.leafTex;
      const tex = [[128, 256, 10], [128, 256, 10], [512, 512, 3]].map(([w, h, d]) => {
        const t = new THREE.DataArrayTexture(null, w >> s, h >> s, d * cap);
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        t.wrapS = t.wrapT = d === 3 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        t.anisotropy = d === 3 ? 4 : 1; t.generateMipmaps = true; t.source.dataReady = false; t.needsUpdate = true;
        this.o.renderer.initTexture(t);
        t.generateMipmaps = false;
        return t;
      });
      memory.add('leaves', cap * kindBytes(this.q.leafTex));
      this.next = { cap, gen: (p?.gen ?? 0) + 1, tex, done: 0 };
      for (let k = 0; k < n; k++) this.tell({ type: 'paint', k, gen: this.next.gen, last: k === n - 1 });
    } else for (let k = this.asked; k < n; k++) this.tell({ type: 'paint', k, gen: p.gen, last: k === n - 1 });
    this.asked = n;
  }
  private painted(r: Extract<LeafReply, { type: 'paint' }>): void {
    const p = this.next?.gen === r.gen ? this.next : this.pics?.gen === r.gen ? this.pics : null;
    this.st.paintMs = r.ms;
    if (!p) return;
    const gl = this.o.renderer.getContext() as WebGL2RenderingContext;
    const st = this.o.renderer.state as unknown as { bindTexture(type: number, tex: WebGLTexture): void; pixelStorei(k: number, v: number | boolean): void };
    r.pics.forEach((data, i) => {
      const [w0, h0, d] = i < 2 ? [128, 256, 10] : [512, 512, 3], t = p.tex[i], mips = r.mips[i];
      const put = (lv: number, w: number, h: number, px: Uint8Array) => {
        const tex = (this.o.renderer.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
        if (!tex) return;
        st.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
        st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, lv, 0, 0, r.k * d, w, h, d, gl.RGBA, gl.UNSIGNED_BYTE, px);
      };
      // (Quality.leafTex: the picture's first levels left out, its level `s` the texture's finest; a level a frame's piece)
      const s = this.q.leafTex, lv: [number, number, Uint8Array][] = [];
      for (let L = 0, w = w0, h = h0, o = 0; ; L++) {
        if (L) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
        const n = w * h * 4 * d;
        if (L >= s) lv.push([w, h, L ? mips.subarray(o, o + n) : data]);
        if (L) o += n;
        if (w === 1 && h === 1) break;
      }
      this.uploads.push(() => put(0, lv[0][0], lv[0][1], lv[0][2]));
      this.uploads.push(() => { for (let k = 1; k < lv.length; k++) put(k, lv[k][0], lv[k][1], lv[k][2]); });
    });
    this.uploads.push(() => {
      p.done++;
      if (p === this.next && p.done >= this.asked) {
        if (this.pics) { for (const t of this.pics.tex) t.dispose(); memory.add('leaves', -this.pics.cap * kindBytes(this.q.leafTex)); }
        this.pics = p; this.next = null;
        [this.u.uCol.value, this.u.uNrm.value, this.u.uLit.value] = p.tex;
      }
    });
  }

  // ------------------------------------------------------------------------------------------------------------- a frame
  /** `dt` the game's seconds since the last frame; `agl` the camera over the ground; `time` the clock (s) */
  update(camera: THREE.PerspectiveCamera, dt: number, agl: number, time: number): void {
    if (!this.worker) return;
    if (this.warm?.()) { this.warm = null; this.o.scene.remove(this.warmGroup); }
    for (const [key, c] of this.changed) {
      const beds = c.beds ? c.beds.slice() : null;
      this.tell({ type: 'beds', key, beds, cx: c.cx, cz: c.cz }, beds ? [beds.buffer] : []);
      if (!beds) this.boxes.delete(key);
      this.changed.delete(key);
    }
    this.uploads.shift()?.();
    if (!this.enabled) { this.group.visible = false; return; }
    const on = !this.warm && !!this.pics && agl < this.q.leafFar + 20;
    this.group.visible = on;
    this.u.uLfTime.value = time % 4096;
    this.owedDt = Math.min(this.owedDt + dt, 0.25);
    const p = camera.position;
    this.grounds(p.x, p.z);
    if (this.askN) this.answer();
    if (!this.buf || agl > this.q.leafFar + 40) return;
    // (no leaves near: asked a few times a second, not a frame)
    const now = performance.now();
    if (!this.near && now - this.asking < 200) return;
    this.asking = now;
    const wet = this.o.shared.uWet.value;
    if (Math.abs(wet - this.wet) > 0.03) { this.wet = wet; this.tell({ type: 'wet', wet }); }
    const buf = this.buf, f = new Float32Array(buf), u = new Uint32Array(buf), d = new Float64Array(buf, 0, 4);
    d[0] = p.x; d[1] = p.y; d[2] = p.z; d[3] = now;
    const e = camera.projectionMatrix.elements;
    f[8] = this.owedDt; this.owedDt = 0;
    f[9] = this.o.renderer.getDrawingBufferSize(this.size).y * 0.5 * e[5];
    // the view about the eye, a little wide: the lists are drawn a frame or two after they are asked for
    this.m4.copy(camera.matrixWorldInverse); const v = this.m4.elements; v[12] = v[13] = v[14] = 0;
    this.m4.premultiply(camera.projectionMatrix);
    f.set(v, 16);
    for (let k = 0; k < 4; k++) { f[16 + k * 4] *= 0.88; f[17 + k * 4] *= 0.88; }
    camera.getWorldDirection(this.fwd);
    f[32] = this.fwd.x; f[33] = this.fwd.y; f[34] = this.fwd.z;
    windVelocity2(this.blow);
    f[35] = this.blow.x; f[36] = this.blow.y; f[37] = wind.gust;
    u[10] = u[11] = 0;
    if (this.near) this.cars(f, u);
    this.buf = null;
    this.tell({ type: 'frame', buf }, [buf]);
  }
  private asking = 0;
  /** the vehicles whose air stirs the leaves: the street's as its snapshot has them, the game's own with their speed */
  private cars(f: Float32Array, u: Uint32Array): void {
    const life = this.o.life(), kit = life?.kit, img = (kit?.u.uLife.value?.image as { data?: Float32Array } | undefined)?.data;
    if (life && kit?.veh && img && life.group.visible) {
      if (!this.halves) { this.halves = true; this.tell({ type: 'halves', half: kit.veh.half.slice(), halfW: kit.veh.halfW.slice() }); }
      const at = img[H.vehRun] * 4, n = Math.min(life.nearVehicles(img, STIR), STREET_MAX);
      u[10] = n;
      if (n) f.set(img.subarray(at, at + n * 12), CARS_AT + GAME_CARS * 8);
      f[12] = kit.u.uAlpha.value; f[13] = life.stepSeconds; f[14] = life.group.position.x; f[15] = life.group.position.z;
    }
    // (their speeds from their last places are worked out in the worker's Rust: game.rs game_cars)
    const b = this.boxesOut, n = this.o.game(b, GAME_CARS);
    if (n) f.set(b.subarray(0, n * 8), CARS_AT);
    u[11] = n;
  }
  /** the terrain's heights where the leaves asked for them, as the terrain draws it */
  private answer(): void {
    const n = Math.min(this.askN >> 1, CORNERS), v = new Float32Array(n * 3), t = this.o.terrain, [x0, , , y1] = this.o.detail, r = this.ask;
    for (let k = 0; k < n; k++) {
      const i = r[(this.askFrom + k * 2) & 16383], j = r[(this.askFrom + k * 2 + 1) & 16383];
      v[k * 3] = i; v[k * 3 + 1] = j; v[k * 3 + 2] = t.drawnAt(x0 + i * CORNER, y1 - j * CORNER);
    }
    this.askFrom = (this.askFrom + n * 2) & 16383; this.askN -= n * 2;
    this.tell({ type: 'corners', v }, [v.buffer]);
  }
}
/** a kind of leaf's pictures: colour and relief (128 x 256, ten), litter (512 x 512, three), with their smaller levels */
const kindBytes = (s: number): number => Math.round(((128 * 256 * 4 * 20 + 512 * 512 * 4 * 3) * 4) / 3 / 4 ** s);
