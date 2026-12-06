// Vegetation (M8): the trees and shrubs of the city, drawn at whatever each is worth on screen.
//
// The models are spiderbench's own (tools/veg/bake.mjs runs its tree code and reads the geometry back): leaf-card
// canopies round a lumpy core, swept trunks, solid crowns for the middle distance. The shaders below are its leaf,
// crown and bark shaders, changed only where this renderer differs (said at each place).
//
// The ladder, chosen by a plant's height on screen in pixels (never by distance alone):
//   cards     leaf-card canopy and the trunk's mid mesh              one instanced draw a model, each
//   mid       the solid crown of 240 to 400 triangles, a far trunk    "
//   far       the solid crown of 60 to 100 triangles                  "
//   impostor  two triangles facing the camera, shaded as an ellipsoid  one draw a block of 16,384 plants
// The first three are lists the selector (wasm/accra-veg, Rust, in its own worker) writes when the camera has moved or turned enough;
// each has a cap from the preset, and when a cap is reached its pixel threshold rises, so the nearest plants keep
// the rung and the rest step down. The impostors are vertices the worker packs into blocks, a run a chunk; it lists
// the runs in view and a block draws them in one call; their vertex shader drops the ones that are under a couple of
// pixels or that a crown is standing in for.
//
// Nothing about a plant is computed, copied or kept on the main thread: this file's work there is WebGL (buffers,
// textures and programs made, the worker's buffers handed to the GPU) and a few uniforms a frame.
// Between rungs a plant cross-fades by a screen-door dither on the same pixel height, so nothing pops.
//
// Inside the card rung the level of detail is continuous: every card has a rank, a plant shows the share of its cards
// its size on screen calls for (spread evenly through the crown) and the rest shrink to nothing in the vertex shader,
// the survivors growing to keep the crown as dense. And only the side of a crown that faces the camera keeps its
// deepest cards: those on the far side, behind the core and the near cards, are shrunk away too.
//
// Cost (perf-gate): `Quality.veg*`. Nothing here runs, loads or draws when `vegRadius` is 0.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { fetchContainer, type Container } from '../data/container';
import { memory, textureBytes } from '../stream/memory';
import type { Attached, Cell } from '../stream/streaming';
import { vegFarVerts, vegRadiusAt, type VegHost } from '../veg/layer';
import { VEG_MODEL_INFO } from '../veg/models.gen';
import { VEG_ARCH, VEG_BARK, VEG_BEND_STEP, VEG_MODELS, VEG_SHAPE, VEG_SPECIES, VEG_STEM, VEG_TONES } from '../veg/species';
import type { GenChunkResult } from '../workers/protocol';
import { VEG_H, VEG_HEAD, type VegAnswer, type VegRequest } from '../veg/wire';
import { N_SHRUB, SHRUB_BANANA, SHRUB_KINDS, SHRUB_SCALE, SHRUB_SP, shrubPalette } from '../veg/shrubs';
import { SHRUB_MODEL_INFO } from '../veg/shrubs.gen';
import { HAZE_FOG, HAZE_PARS, type SharedUniforms } from './materials';
import { shrubMaterial, shrubPaletteTexture } from './shrubs';
import type { CanopyAtlas } from './canopyAtlas';
import { FADE } from './fade';

interface PartInfo { verts: number; tris: number; cards?: number; coreTris?: number }
interface ModelInfo {
  name: string; leafCrown: boolean; height: number; parts: Record<string, PartInfo>;
  /** the palm: its crowns are fronds (open, two-sided blades), on every rung */
  frond?: boolean;
  /** a palm whose near crown has every leaflet (tools/veg/palms.mjs), with its midrib points and ranks */
  nearFronds?: boolean;
  crown: { centre: [number, number, number]; radii: [number, number, number] };
}

const N_SP = VEG_SPECIES.length, N_MODEL = VEG_MODELS.length;
/** the trees' lists (model * 4 + rung) come first; then two a shrub kind, near and far (wasm/accra-veg N_TREE_LIST) */
const N_TREE_LIST = N_MODEL * 4;
/** a near shrub shows every leaf from this height on screen (px) */
const SHRUB_FULL = 300;
/** the game's trees struck (swaying) and knocked down (not drawn where they stood) the shaders hear of at once */
const HITS = 4, GONE = 32;
const R_CARD = 0, R_MID = 1, R_FAR = 2, R_SHADOW = 3, N_RUNG = 4;
/** fade band: a rung cross-fades over this share of its threshold on each side */
const BAND = 0.1;
/** share kept beyond the band for the camera's travel between two selections */
const KEEP = 0.05;
/** the frustum the selector culls with is this much wider than the camera's (degrees of vertical field) */
const WIDE = 14;
/** a full canopy's cards are all shown from this height on screen (px) */
const CLOD_FULL = 320;

// ---------------------------------------------------------------------------------------------- shader text
export const UNIT = '0.0009765625';       // 1 / 1024: the models' positions are int16 in 1/1024 m

/** per instance: its shape, turn, size on screen and where it is on the ladder */
export const VERT_PARS = /* glsl */ `
  attribute vec4 aInst;      // x, ground height, z from the mesh's origin; scale + 4 * the rung of the list it is on
  attribute vec4 aPrm;       // yaw | species, tone << 3, height class << 6 | width class, bend << 3, seed << 7 | seed
  uniform vec4 uVegLod;      // pixels a metre of plant covers at a metre; fade band; time; wind
  uniform vec2 uVegRungs[4]; // a rung is drawn between these heights on screen (px): cards, mid, far, shadow casters
  uniform float uVegEdge;    // the radius vegetation is kept within now (m): plants dither out towards it
  uniform vec2 uVegShape[${N_SP}];
  uniform float uVegH[${N_SP}];
  uniform float uVegTrunk[${N_SP}]; // the trunk's length at scale 1 (m): a plant's bend is along it, its crown rides on
  // shrubs (species 5, src/render/shrubs.ts): a kind's height at scale 1, and the shrubs' own rungs (near, far; an
  // impostor's: its own place at 0)
  uniform float uShrubH[${N_SHRUB}];
  uniform vec2 uShrubRungs[2];
  // The game (src/game, Kobina, 25 Oct 2026: "just like the air move the trees, vehicle hits should shake them,
  // especially the leafy parts"; "trees don't break yet"): the last trees struck, which sway and settle, the crown most
  // and its leaves quickest; the trees knocked down, not drawn where they stood; and a knocked-down one's copy, drawn
  // where its body is (Vegetation.debris: its rung + 4 marks it, its turn a quaternion). With nothing struck or down
  // the two loops do not start (their counts are 0).
  attribute vec4 aRot;       // a knocked-down tree's turn; (0, 0, 0, 1), no buffer, for every other
  uniform vec4 uVegHitP[4];  // a tree struck: where (world x, z), when (the clock), how hard (0 .. 1)
  uniform vec2 uVegHitD[4];  // the push's way (world x, z)
  uniform int uVegHits;
  uniform vec2 uVegGone[32]; // trees knocked down (world x, z)
  uniform int uVegGoneN;
  uniform vec4 uVegGoneBox;  // their bounds (x0, z0, x1, z1): one test before the list
  varying vec2 vVegFade;
  varying vec3 vVegW;
  vec3 vgScale; vec3 vgView; float vgCos; float vgSin; float vgPx; float vgEdge; float vgSeed; float vgSeed2; float vgTone; float vgS; int vgSp; bool vgGone;
  float vgBend; float vgTrunk; bool vgLoose; vec3 vgShake; int vgKind;
  void vegInstance() {
    // (the rung rides on the scale, which is under 4: one material then serves a model's part on every rung; a
    // knocked-down tree's is 4 more)
    float rk = floor(aInst.w * 0.25);
    vgS = aInst.w - rk * 4.0;
    vgLoose = rk > 3.5;
    if (vgLoose) rk -= 4.0;
    float p1 = aPrm.y, p2 = aPrm.z;
    vgSp = int(mod(p1, 8.0) + 0.5);
    // (a shrub keeps its kind where a tree keeps its bend and a seed bit, five bits, and has its own rungs)
    vgKind = vgSp == ${SHRUB_SP} ? int(mod(floor(p2 / 8.0), 32.0) + 0.5) : -1;
    vec2 rung = vgKind >= 0 ? uShrubRungs[min(int(rk), 1)] : uVegRungs[int(rk)];
    vgTone = mod(floor(p1 / 8.0), 8.0);
    float hk = floor(p1 / 64.0), wk = mod(p2, 8.0);
    vgSeed = aPrm.w / 255.0; vgSeed2 = floor(p2 / 128.0);
    // the trunk's bend: ${VEG_BEND_STEP} degrees a step, towards the plant's own +x (its yaw turns it with the rest)
    vgBend = vgKind >= 0 ? 0.0 : mod(floor(p2 / 8.0), 16.0) * ${(VEG_BEND_STEP * Math.PI / 180).toFixed(7)};
    float ht = hk < 0.5 ? 0.86 : (hk < 1.5 ? 1.0 : (hk < 2.5 ? 1.14 : 1.3));
    float wd = 0.8 + wk * 0.0714286;
    vec2 shp = uVegShape[vgSp];
    vgScale = vec3(wd * shp.x, ht * shp.y, wd * shp.x) * vgS;
    vgTrunk = max(uVegTrunk[vgSp] * vgScale.y, 0.5);
    float yaw = aPrm.x * 0.02454369;
    vgCos = cos(yaw); vgSin = sin(yaw);
    // height on screen: the same numbers the selector uses (wasm/accra-veg walk())
    float h = (vgKind >= 0 ? uShrubH[vgKind] : uVegH[vgSp]) * vgS * ht;
    vec3 wc = (modelMatrix * vec4(aInst.xyz + vec3(0.0, h * 0.6, 0.0), 1.0)).xyz;
    vec3 tc = cameraPosition - wc;
    float d = max(length(tc), 1.0);
    vgView = tc / d;
    vgPx = h * uVegLod.x / d;
    float b = uVegLod.y;
    vVegFade = vec2(smoothstep(rung.x * (1.0 - b), rung.x * (1.0 + b), vgPx),
                    1.0 - smoothstep(rung.y * (1.0 - b), rung.y * (1.0 + b), vgPx));
    vgEdge = 1.0 - smoothstep(uVegEdge * 0.8, uVegEdge * 0.96, length(tc.xz));
    vVegFade.x *= vgEdge;
    vgGone = vVegFade.x <= 0.0 || vVegFade.y <= 0.0;
    vgShake = vec3(0.0);
    if (vgLoose || (uVegHits == 0 && uVegGoneN == 0)) return;
    vec2 wb = (modelMatrix * vec4(aInst.xyz, 1.0)).xz;
    if (uVegGoneN > 0 && wb.x > uVegGoneBox.x && wb.y > uVegGoneBox.y && wb.x < uVegGoneBox.z && wb.y < uVegGoneBox.w) {
      for (int i = 0; i < 32; i++) {
        if (i >= uVegGoneN) break;
        vec2 d = wb - uVegGone[i];
        if (dot(d, d) < 0.36) { vgGone = true; vVegFade.y = 0.0; }
      }
    }
    for (int i = 0; i < 4; i++) {
      if (i >= uVegHits) break;
      vec4 hp = uVegHitP[i];
      vec2 d = wb - hp.xy;
      float r2 = dot(d, d), t = uVegLod.z - hp.z;
      if (r2 > 9.0 || t < 0.0 || t > 5.0) continue;
      float a = hp.w * exp(-1.4 * t) * (1.0 - r2 / 9.0);
      // (the sway: pushed the way it was struck, swinging back past where it stood, settling in a couple of seconds)
      vgShake.xz += uVegHitD[i] * (a * sin(t * 8.0 + 0.4));
      vgShake.y = max(vgShake.y, a);
    }
  }
  /** a knocked-down tree's turn (aRot, a unit quaternion) */
  vec3 vegRot(vec3 v) { vec3 t = 2.0 * cross(aRot.xyz, v); return v + aRot.w * t + cross(aRot.xyz, t); }
  vec3 vegTurn(vec3 v) { return vgLoose ? vegRot(v) : vec3(v.x * vgCos + v.z * vgSin, v.y, v.z * vgCos - v.x * vgSin); }
  // The trunk's bend (Kobina, 17 Oct 2026: "a trunk bend setting"): the trunk's axis an arc in the plant's x-y plane,
  // turning by vgBend over the trunk's length; everything above the trunk (the crown) rides on its end, turned with it.
  // A point at height y is moved to where the arc is at that height, its offset from the axis turned by the arc's angle
  // there. Below the ground, and with no bend, nothing moves.
  vec3 vegBend(vec3 q) {
    if (vgBend <= 0.0) return q;
    float s = clamp(q.y, 0.0, vgTrunk), a = vgBend * s / vgTrunk, R = vgTrunk / vgBend, ca = cos(a), sa = sin(a);
    float oy = q.y - s;
    return vec3(R * (1.0 - ca) + q.x * ca + oy * sa, R * sa - q.x * sa + oy * ca, q.z);
  }
  /** a normal turned as the bend turns the point at model height y (m, before the plant's scale) */
  vec3 vegBendN(vec3 n, float y) {
    if (vgBend <= 0.0) return n;
    float a = vgBend * clamp(y * vgScale.y, 0.0, vgTrunk) / vgTrunk, ca = cos(a), sa = sin(a);
    return vec3(n.x * ca + n.y * sa, n.y * ca - n.x * sa, n.z);
  }
  vec3 vegPlace(vec3 p) {
    vec3 q = vegBend(p * vgScale), w = vegTurn(q) + aInst.xyz;
    if (vgShake.y > 0.0) {
      // struck: the whole tree leans with the sway, more the higher, and the crown's leaves flutter quickly besides
      float hh = max(q.y, 0.0), crown = smoothstep(vgTrunk * 0.6, vgTrunk * 1.3, hh), t = uVegLod.z;
      w.xz += vgShake.xz * (hh * 0.09);
      w += vec3(sin(t * 23.0 + p.x * 7.1 + p.y * 3.3), 0.5 * sin(t * 19.0 + p.z * 6.7), cos(t * 21.0 + p.y * 5.9 + p.z * 2.1)) * (0.12 * vgShake.y * crown);
    }
    return w;
  }
  // the crown leans with the wind, more with height; trunk and crown use the same motion so they stay together
  vec3 vegSway(vec3 p) {
    float ph = vgSeed * 6.2831853 + aInst.x * 0.13 + aInst.z * 0.17, t = uVegLod.z;
    p.xz += vec2(sin(t * 1.3 + ph + p.y * 0.4), cos(t * 1.1 + ph)) * (0.006 * uVegLod.w) * p.y;
    return p;
  }`;

/** the tone pair of the instance: its stand's greens, a little of its own, the season's dust */
const TONE_PARS = /* glsl */ `
  uniform sampler2D uVegPal;  // x = tone * 2 + (0 sunlit, 1 shaded), y = species; square roots of linear colour
  uniform vec2 uVegSeason;    // dryness 0..1
  vec3 vegTone(int shaded) {
    vec3 c = texelFetch(uVegPal, ivec2(int(vgTone + 0.5) * 2 + shaded, vgSp), 0).rgb;
    c *= c;
    c *= 0.93 + 0.14 * vgSeed;
    c *= vec3(0.975 + 0.05 * vgSeed2, 1.0, 0.975 + 0.05 * fract(vgSeed * 7.31));
    // harmattan: the greens go towards khaki and lose a little depth
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return mix(c, mix(c, vec3(l), 0.25) * vec3(1.22, 1.02, 0.84), uVegSeason.x);
  }`;

export const FRAG_PARS = /* glsl */ `
  varying vec2 vVegFade;
  varying vec3 vVegW;
  ${HAZE_PARS}
  float vegIGN(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
/** the cross-fade between rungs: complementary thresholds on the same noise, so one of the two always covers a pixel */
export const FRAG_FADE = /* glsl */ `#include <clipping_planes_fragment>
  { float vfn = vegIGN(floor(gl_FragCoord.xy)); if (vfn >= vVegFade.x || vfn < 1.0 - vVegFade.y) discard; }`;
export const FRAG_HAZE = HAZE_FOG.replace(/vHazeW/g, 'vVegW');
/** a plant that is not on this rung is not rasterised at all */
export const VERT_END = /* glsl */ `#include <project_vertex>
  vVegW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  if (vgGone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`;

/** the sun's light and direction as the light loop leaves them (three's chunk, with a line added after each light) */
export function lightsWithSunCapture(): string {
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(call)) throw new Error('vegetation: three\'s light loop changed');
  return 'vec3 leafSun = vec3(0.0); vec3 leafSunDir = vec3(0.0, 1.0, 0.0);\n' + chunk.split(call).join(`leafSun = directLight.color; leafSunDir = directLight.direction;\n${call}`);
}

export type U = Record<string, { value: unknown }>;

/**
 * Leaf cards (spiderbench trees.js leafMaterial). Changed for this renderer: the instance is unpacked from two
 * attributes instead of a matrix; the dithered alpha has no per-frame offset (there is no TAA to resolve one); the sky
 * light through the leaves takes a uniform instead of spiderbench's ambient data; the haze replaces three's fog.
 * `clod`: this material draws full canopies (cards carry ranks to drop by).
 */
function leafMaterial(common: U, clod: THREE.Vector4, tex: { col: THREE.Texture; nrm: THREE.Texture | null }, key: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: tex.col, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78 });
  const nrm = !!tex.nrm;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, { uVegClod: { value: clod }, uLeafN: { value: tex.nrm } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}${TONE_PARS}
      attribute vec2 aLeaf; attribute vec3 aCard; attribute float aRank;
      uniform vec4 uVegClod;       // 1 / the height at which a canopy shows every card; least share kept; far-side cut; -
      uniform vec3 uVegCrownC[${N_SP}]; uniform vec3 uVegCrownR[${N_SP}];
      varying vec2 vLeaf; varying vec3 vTA; varying vec3 vTB;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(vegBendN(objectNormal, position.y * ${UNIT}));`)
      .replace('#include <begin_vertex>', `
      vLeaf = vec2(aLeaf.x * 4.0, aLeaf.y); vTA = vegTone(0); vTB = vegTone(1);
      vec3 vgp = position * ${UNIT};
      if (aRank >= 0.0) {
        // the share of the cards this crown shows at its size on screen: the first by rank, spread through every clump;
        // the next few shrink to nothing as the share falls, and the ones kept grow so the crown stays as dense
        vec3 cc = aCard * ${UNIT};
        float keep = clamp(vgPx * uVegClod.x, uVegClod.y, 1.0);
        float k = 1.0 - smoothstep(keep - 0.04, keep + 0.04, aRank * (1.0 / 32767.0));
        // which side: a card deep on the far side of the crown is behind the core and the near cards. Not close up,
        // where the crown is open enough to see through
        vec3 o = vegTurn(normalize((cc - uVegCrownC[vgSp]) / uVegCrownR[vgSp]));
        float cut = mix(uVegClod.z, -1.3, smoothstep(0.55, 1.0, keep));
        k *= smoothstep(cut - 0.25, cut, dot(o, vgView));
        vgp = cc + (vgp - cc) * (k * mix(1.0, inversesqrt(keep), 0.55));
        // leaf-spray flutter, outer cards only
        vgp += vec3(sin(uVegLod.z * 4.1 + dot(vgp, vec3(3.1, 1.7, 2.3))), 0.0, sin(uVegLod.z * 3.3 + dot(vgp, vec3(1.9, 2.9, 1.3)))) * (0.035 * uVegLod.w) * vLeaf.x;
      }
      vec3 transformed = vegPlace(vegSway(vgp));`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}
      varying vec2 vLeaf; varying vec3 vTA; varying vec3 vTB; uniform sampler2D uLeafN; uniform float uVegSky;`)
      .replace('#include <clipping_planes_fragment>', FRAG_FADE)
      .replace('#include <map_fragment>', `
        bool core = vLeaf.x >= 1.5;
        vec2 luv = core ? fract(vMapUv) : vMapUv;
        vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv);
        vec4 tx = textureGrad(map, luv, gx, gy);
        float expo = core ? (vLeaf.x - 2.0) : vLeaf.x;
        if (core) { // solid inner mass: leaf texture where it has coverage, otherwise deep shade
          vec4 t2 = textureGrad(map, fract(vMapUv * 0.7 + 0.31), gx * 0.7, gy * 0.7);
          float cov = max(tx.a, t2.a);
          tx = tx.a > 0.5 ? tx : t2;
          tx.r = tx.g > 0.96 ? 0.55 : (tx.a > 0.5 ? tx.r * 0.85 : 0.45); tx.b = 0.0; tx.g = min(tx.g, 0.94);
          // grazing core surface (its silhouette) takes the leaf coverage, so the solid mass never shows a faceted edge
          float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
          tx.a = facing > 0.45 ? 1.0 : cov;
        }
        if (!core) { // cards seen edge-on smear the texture: dissolve them (the neighbouring cards fill in)
          vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          tx.a *= smoothstep(0.12, 0.4, abs(dot(fn, normalize(vViewPosition))));
        }
        diffuseColor.a *= tx.a;
        float twig = step(0.97, tx.g);
        float hsel = tx.g * 0.8 + vLeaf.y * 0.55 - 0.18;
        vec3 leaf = mix(vTA, vTB, smoothstep(0.15, 0.85, hsel));
        // a scatter of dry brown / yellowing leaves
        float odd = fract(tx.g * 13.7 + vLeaf.y * 5.3);
        leaf = odd > 0.955 ? vec3(0.13, 0.06, 0.025) : (odd < 0.03 ? vec3(0.16, 0.14, 0.035) : leaf);
        leaf *= 0.42 + 0.72 * tx.r;
        // self-occlusion: deep / underside leaves and the back of each spray fall into shade
        float occ = mix(0.4, 1.0, pow(clamp(expo, 0.0, 1.0), 1.4)) * mix(0.62, 1.0, tx.b);
        if (core) occ = mix(0.24, 0.42, clamp(expo, 0.0, 1.0));
        vec3 c = twig > 0.5 ? vec3(0.085, 0.06, 0.042) : leaf;
        diffuseColor.rgb *= c * occ;
        float leafExpo = core ? 0.0 : clamp(expo, 0.0, 1.0);
      `)
      .replace('#include <alphatest_fragment>', `
        { float n = vegIGN(floor(gl_FragCoord.xy) + 17.0);
          if (diffuseColor.a < mix(0.3, 0.58, n)) discard; diffuseColor.a = 1.0; }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);
        ${nrm ? `{ // per-leaf normals from the atlas, in the derivative tangent frame (the core: strong, so it never shades as a ball)
          vec3 mapN = texture2D(uLeafN, core ? fract(vMapUv) : vMapUv).xyz * 2.0 - 1.0;
          if (core) mapN.xy *= 2.2;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 Tt = q1p * gx.x + q0p * gy.x, Bt = q1p * gx.y + q0p * gy.y;
          float det = max(dot(Tt, Tt), dot(Bt, Bt));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(normal * max(mapN.z, 0.3) + (Tt * mapN.x + Bt * mapN.y) * sc * 0.9);
        }` : ''}`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture())
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // thin-leaf translucency: sun shining through the outer leaves toward the camera, plus wrapped back-light
          vec3 V = normalize(vViewPosition);
          float thr = pow(clamp(dot(-V, leafSunDir), 0.0, 1.0), 4.0);
          float back = clamp(dot(-normal, leafSunDir), 0.0, 1.0);
          float k = leafExpo * leafExpo * (1.0 - twig);
          reflectedLight.directDiffuse += diffuseColor.rgb * leafSun * RECIPROCAL_PI * k * (thr * 2.2 + back * 0.6);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.13, 0.1, 0.06) * uVegSky; // skylight through the leaves (warm)')
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => `veg-leaf-${nrm ? 'n' : ''}`;
  mat.name = key;
  return mat;
}

/**
 * Solid crowns for the middle distance (spiderbench trees.js crownMaterial): procedural clumps, a dithered ragged
 * silhouette. Changed: the instance unpacking; the noise is laid in the tree's own space (its position turned and
 * scaled, plus a phase from its seed) so it stays put when the lists' origin moves; no per-frame dither offset.
 */
function crownMaterial(common: U, key: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}${TONE_PARS}
      attribute vec2 aLeaf;
      varying vec2 vLeaf; varying vec3 vTA; varying vec3 vTB; varying vec3 vCW;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(vegBendN(objectNormal, position.y * ${UNIT}));`)
      .replace('#include <begin_vertex>', `
      vLeaf = vec2(aLeaf.x * 4.0, aLeaf.y); vTA = vegTone(0); vTB = vegTone(1);
      vec3 vgp = vegSway(position * ${UNIT});
      vec3 transformed = vegPlace(vgp);
      vCW = vegTurn(vgp * vgScale) + vec3(vgSeed * 37.0, vgSeed2 * 19.0, fract(vgSeed * 5.3) * 41.0);`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}
      varying vec2 vLeaf; varying vec3 vTA; varying vec3 vTB; varying vec3 vCW; uniform float uVegSky; float crClump;
      float crH3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float crVn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(crH3(i), crH3(i + vec3(1, 0, 0)), f.x), mix(crH3(i + vec3(0, 1, 0)), crH3(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(crH3(i + vec3(0, 0, 1)), crH3(i + vec3(1, 0, 1)), f.x), mix(crH3(i + vec3(0, 1, 1)), crH3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <clipping_planes_fragment>', FRAG_FADE)
      .replace('#include <map_fragment>', `
        // procedural foliage (no texture: a tiled leaf atlas reads as a checker from afar): clumps (~2.4 m) of
        // sub-clumps (~0.7 m) of leaf speckle (~0.25 m), per-crown phase; dark gaps between the clumps
        vec3 cp = vCW;
        float n1 = crVn(cp * 0.62), n2 = crVn(cp * 2.1 + 3.1), n3 = crVn(cp * 5.3 + 7.7);
        crClump = n1 * 0.65 + n2 * 0.35;
        vec4 tx = vec4(n3, n2, 0.0, 1.0);
        float cov = smoothstep(0.18, 0.55, crClump * 0.8 + n3 * 0.35);
        float expo = clamp(vLeaf.x, 0.0, 1.0);
        float hsel = 0.5 + (n2 - 0.5) * 0.7 + (vLeaf.y - 0.5) * 0.35 + (n1 - 0.5) * 0.4;
        vec3 leaf = mix(vTA, vTB, smoothstep(0.1, 0.9, hsel));
        leaf *= 0.74 + 0.34 * n3;
        leaf = fract(n3 * 17.3 + vLeaf.y * 3.1) > 0.97 ? leaf * vec3(0.55, 0.4, 0.3) : leaf; // dry leaves
        vec3 c = mix(vTB * 0.42, leaf, smoothstep(0.3, 0.62, crClump + n3 * 0.22));
        c *= mix(vec3(1.0), vec3(1.12, 1.1, 0.8), smoothstep(0.62, 0.9, n2) * 0.6); // sunlit yellowing leaf tips
        float occ = mix(0.3, 1.14, pow(expo, 1.25)) * mix(0.66, 1.1, smoothstep(0.3, 0.75, crClump));
        diffuseColor.rgb *= c * occ;
        // silhouette: grazing faces keep only the leaf coverage -> ragged, see-through crown edges
        float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float alpha = mix(cov * 1.25, 1.0, smoothstep(0.3, 0.72, facing));
        { float n = vegIGN(floor(gl_FragCoord.xy) + 5.0); if (alpha < mix(0.25, 0.75, n)) discard; }
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = normalize(dFdx(-vViewPosition)), sy2 = normalize(dFdy(-vViewPosition));
          vec2 dh = vec2(dFdx(crClump), dFdy(crClump)) * 3.0 + (vec2(dFdx(tx.r), dFdy(tx.r)) * 0.5);
          vec3 r1 = cross(sy2, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          if (det != 0.0) normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.11, 0.095, 0.06) * expo * expo * uVegSky;')
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => 'veg-crown';
  mat.name = key;
  return mat;
}

/** Trunks (spiderbench treetrunk.js barkMaterial): the bark array by species, its normals in the derivative frame. */
function barkMaterial(common: U, tex: { col: { value: THREE.Texture }; nrm: { value: THREE.Texture } | null }, key: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0 });
  const nrm = !!tex.nrm;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, { tBarkC: tex.col, tBarkN: tex.nrm ?? { value: null } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}
      attribute float aAo; attribute vec2 aBuv; uniform vec4 uVegBark[${N_SP}]; varying vec4 vBark; varying vec2 vBUv; varying float vAo;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(vegBendN(objectNormal, position.y * ${UNIT}));`)
      .replace('#include <begin_vertex>', `
      vBark = uVegBark[vgSp]; vBark.yzw *= 0.7 + 0.22 * vgSeed; vBUv = aBuv; vAo = aAo;
      vec3 transformed = vegPlace(vegSway(position * ${UNIT}));`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}
      uniform highp sampler2DArray tBarkC; uniform highp sampler2DArray tBarkN; varying vec4 vBark; varying vec2 vBUv; varying float vAo;`)
      .replace('#include <clipping_planes_fragment>', FRAG_FADE)
      .replace('#include <map_fragment>', `
        vec3 bkUv = vec3(vBUv, floor(vBark.x + 0.5));
        vec4 bkC = texture(tBarkC, bkUv);
        diffuseColor.rgb *= bkC.rgb * vBark.yzw * vAo;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${nrm ? `{ // bark normal map in the derivative tangent frame (no tangent attribute)
          vec3 mapN = texture(tBarkN, bkUv).xyz * 2.0 - 1.0; mapN.xy *= 1.35;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vBUv), st1 = dFdy(vBUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 Tt = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
          float det = max(dot(Tt, Tt), dot(Bt, Bt));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(Tt * (mapN.x * sc) + Bt * (mapN.y * sc) + normal * mapN.z);
        }` : ''}`)
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => `veg-bark-${nrm ? 'n' : ''}`;
  mat.name = key;
  return mat;
}

/**
 * The palms' parts (tools/veg/palms.mjs), coloured by kind: 0 a leaflet (or a cheaper crown's blade), 1 the rachis, 2 the
 * royal palm's crownshaft, 3 a nut, 4 fibre (frond bases, the boot, a bunch's stalk), 5 the spear, 6 a dead leaflet,
 * 7 a dead rachis. `along` is how far along its leaflet (or frond) the point is, `across` where across a leaflet (0 its
 * midrib), `vary` the frond's (a nut's ripeness, the way round a crownshaft), `h` a hash of the leaflet.
 */
const PALM_PARS = /* glsl */ `
  float palmRough = 0.6; float palmThin = 0.0;
  vec3 palmColour(float kind, float along, float across, float vary, float expo, float h, vec3 ta, vec3 tb, bool back) {
    vec3 leaf = mix(tb, ta, clamp(expo * 0.8 + 0.2 * vary, 0.0, 1.0));
    float occ = mix(0.42, 1.06, pow(clamp(expo, 0.0, 1.0), 1.15));
    if (kind < 0.5 || kind > 5.5 && kind < 6.5) {
      palmThin = 1.0;
      if (kind > 5.5) { // dead: straw to grey-brown, dull
        palmRough = 0.85;
        return mix(vec3(0.33, 0.235, 0.11), vec3(0.2, 0.155, 0.1), h) * (0.75 + 0.35 * along) * occ;
      }
      // a leaflet: glossy, its midrib a paler line (until it is under a pixel), a little yellower where it leaves the
      // rachis, the tips of a few dry; paler and greyer underneath
      palmRough = 0.42;
      vec3 c = leaf * vec3(0.9, 1.0, 0.78) * mix(vec3(1.14, 1.08, 0.8), vec3(1.0), smoothstep(0.0, 0.28, along));
      float fw = fwidth(across);
      c = mix(c, c * vec3(1.35, 1.3, 0.8), (1.0 - smoothstep(0.0, max(0.14, fw * 1.5), abs(across))) * (1.0 - smoothstep(0.2, 0.6, fw)));
      c = mix(c, vec3(0.25, 0.17, 0.08), smoothstep(0.78, 0.98, along) * step(0.84, h));
      c *= 0.9 + 0.2 * h;
      if (back) c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 1.12, 1.0), 0.15) * 1.04;
      return c * occ;
    }
    if (kind < 1.5) { palmRough = 0.55; return vec3(0.27, 0.27, 0.075) * (0.8 + 0.4 * vary) * mix(0.7, 1.0, along) * occ; }
    if (kind < 2.5) { // the crownshaft: glossy green, fine lines up it, a little lighter towards its top
      palmRough = 0.3;
      float ln = 0.94 + 0.06 * sin(vary * 6.2831853 * 46.0) * (1.0 - smoothstep(0.3, 0.8, fwidth(vary * 46.0)));
      return vec3(0.115, 0.15, 0.02) * mix(0.85, 1.12, along) * ln;
    }
    if (kind < 3.5) { // a nut: green, then yellow, then brown as it ripens
      palmRough = 0.36;
      vec3 c = vary < 0.5 ? mix(vec3(0.07, 0.17, 0.025), vec3(0.42, 0.3, 0.035), vary * 2.0) : mix(vec3(0.42, 0.3, 0.035), vec3(0.16, 0.085, 0.03), vary * 2.0 - 1.0);
      return c * mix(0.55, 1.0, along);
    }
    if (kind < 4.5) { palmRough = 0.95; return vec3(0.1, 0.064, 0.034) * (0.75 + 0.5 * fract(sin(along * 91.3 + vary * 17.1) * 437.5)); }
    if (kind < 5.5) { palmThin = 0.6; palmRough = 0.5; return vec3(0.32, 0.36, 0.1) * occ; }
    palmRough = 0.85;
    return vec3(0.24, 0.18, 0.11) * (0.8 + 0.3 * along);
  }`;

/** sun through the thin parts (leaflets, the spear) towards the camera, and wrapped onto their backs */
const PALM_LIGHT = /* glsl */ `#include <lights_fragment_end>
  if (palmThin > 0.0) {
    vec3 V = normalize(vViewPosition);
    float thr = pow(clamp(dot(-V, leafSunDir), 0.0, 1.0), 4.0);
    float back = clamp(dot(-normal, leafSunDir), 0.0, 1.0);
    float k = clamp(vPalmExpo, 0.0, 1.0) * palmThin;
    reflectedLight.directDiffuse += diffuseColor.rgb * leafSun * RECIPROCAL_PI * k * (thr * 1.6 + back * 0.45);
  }`;

/**
 * Palm crowns for the middle and far distance (tools/veg/palms.mjs: a frond's side as one folded blade; the royal palm's
 * crownshaft; a coconut palm's boot and dead fronds): open two-sided blades, lit as leaves, brighter towards their tips,
 * swinging from the crown; on High and Ultra, the leaf-card rung's palms in place of the near crown when
 * `Quality.vegPalm` is 0. No texture and no cut-out: the blades are geometry.
 */
function frondMaterial(common: U, key: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}${TONE_PARS}
      attribute vec4 aLeaf;
      varying vec4 vLeaf; varying float vKind; varying vec3 vTA; varying vec3 vTB; varying float vPalmExpo;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(vegBendN(objectNormal, position.y * ${UNIT}));`)
      .replace('#include <begin_vertex>', `
      float kb = floor(aLeaf.w * 255.0 + 0.5);
      vKind = floor(kb / 32.0);
      vLeaf = vec4(aLeaf.x * 4.0, aLeaf.y, aLeaf.z, 1.0); vPalmExpo = vLeaf.x; vTA = vegTone(0); vTB = vegTone(1);
      vec3 vgp = position * ${UNIT};
      // a frond rides up and down from where it leaves the crown, most at its tip
      if (vKind != 2.0 && vKind != 4.0) vgp.y += sin(uVegLod.z * 1.7 + vgSeed * 6.2831853 + aLeaf.y * 20.0) * (0.14 * uVegLod.w) * vLeaf.x * vLeaf.x;
      vec3 transformed = vegPlace(vegSway(vgp));`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}${PALM_PARS}
      varying vec4 vLeaf; varying float vKind; varying vec3 vTA; varying vec3 vTB; varying float vPalmExpo; uniform float uVegSky;`)
      .replace('#include <clipping_planes_fragment>', FRAG_FADE)
      .replace('#include <map_fragment>', `
        float expo = clamp(vLeaf.x, 0.0, 1.0);
        // (a blade as the palm's cheaper crowns have always had it; the other parts by their kind)
        vec3 pc = palmColour(vKind, vLeaf.z, vLeaf.w, vLeaf.y, expo, vLeaf.y, vTA, vTB, !gl_FrontFacing);
        if (vKind < 0.5) { pc = mix(vTB, vTA, expo * 0.75 + 0.25 * vLeaf.y) * mix(0.5, 1.08, expo); palmRough = 0.62; }
        diffuseColor.rgb *= pc;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = palmRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.12, 0.1, 0.05) * expo * palmThin * uVegSky;')
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => 'veg-frond';
  mat.name = key;
  return mat;
}

/**
 * The palms' near crowns, on the leaf-card rung of High and Ultra (Kobina, 17 Oct 2026: "high and ultra should step up
 * the realism"): every leaflet a shape of its own (tools/veg/palms.mjs), glossy, its midrib paler, the sun through it.
 * The level of detail inside the rung is continuous, as the leaf cards': each leaflet has a rank, a palm shows the share
 * its height on screen calls for (all of them from `clod.x`'s reciprocal in pixels), the rest shrink onto their midribs
 * (no area, no pixels), and the ones kept grow wider as fewer are kept and never go under `clod.z` pixels across: a
 * far palm keeps its density and does not shimmer. No texture, no cut-out: opaque geometry, two-sided.
 */
function palmFrondMaterial(common: U, clod: THREE.Vector4, tex: PalmTex | null, key: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide });
  // (the royal palm's crownshaft: PlantCatalog's colour and normals, once round it and its height once)
  if (tex) mat.defines = { PALM_TEX: 1 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, { uPalmClod: { value: clod }, tShaftC: { value: tex?.shaftC ?? null }, tShaftN: { value: tex?.shaftN ?? null } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}${TONE_PARS}
      attribute vec4 aLeaf; attribute vec3 aCard; attribute float aRank;
      uniform vec4 uPalmClod;
      varying vec4 vLeaf; varying float vKind; varying float vLeafH; varying vec3 vTA; varying vec3 vTB; varying float vPalmExpo;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(vegBendN(objectNormal, position.y * ${UNIT}));`)
      .replace('#include <begin_vertex>', `
      vec3 vgp = position * ${UNIT}, cc = aCard * ${UNIT};
      float k = 1.0, keep = 1.0;
      if (aRank >= 0.0) {
        keep = clamp(vgPx * uPalmClod.x, uPalmClod.y, 1.0);
        k = 1.0 - smoothstep(keep - 0.03, keep + 0.03, aRank * (1.0 / 32767.0));
      }
      // (a leaflet shrunk away, or a palm not on this rung: nothing more to do for this vertex)
      if (k <= 0.0 || vgGone) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float kb = floor(aLeaf.w * 255.0 + 0.5);
      vKind = floor(kb / 32.0);
      vLeaf = vec4(aLeaf.x * 4.0, aLeaf.y, aLeaf.z, (kb - vKind * 32.0) / 15.5 - 1.0);
      vPalmExpo = vLeaf.x; vTA = vegTone(0); vTB = vegTone(1);
      vLeafH = fract(sin(dot(cc, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
      if (aRank >= 0.0) {
        // (metres a pixel covers at this palm, from its height on screen)
        float mpp = uVegH[vgSp] * vgS / max(vgPx, 1.0);
        float hw = length(vgp - cc) * vgS;
        float wide = max(mix(1.0, inversesqrt(keep), 0.6), uPalmClod.z * mpp / max(2.0 * hw, 1e-3));
        vgp = cc + (vgp - cc) * (k * min(wide, 6.0));
        // a leaflet flutters, the more the further out along it
        vgp += vec3(sin(uVegLod.z * 5.3 + vLeafH * 40.0), 0.6 * cos(uVegLod.z * 4.1 + vLeafH * 31.0), sin(uVegLod.z * 4.7 + vLeafH * 23.0)) * (0.03 * uVegLod.w * vLeaf.z * vLeaf.z);
      }
      // a frond rides up and down from where it leaves the crown, the more the further out it is (a leaflet with the
      // point of its rachis it hangs from: its midrib point)
      if (vKind != 2.0 && vKind != 4.0) { float r = length(cc.xz) * 0.22; vgp.y += sin(uVegLod.z * 1.7 + vgSeed * 6.2831853 + aLeaf.y * 20.0) * (0.14 * uVegLod.w) * r * r; }
      vec3 transformed = vegPlace(vegSway(vgp));`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}${PALM_PARS}
      varying vec4 vLeaf; varying float vKind; varying float vLeafH; varying vec3 vTA; varying vec3 vTB; varying float vPalmExpo; uniform float uVegSky;
      #ifdef PALM_TEX
      uniform sampler2D tShaftC; uniform sampler2D tShaftN;
      #endif`)
      .replace('#include <clipping_planes_fragment>', FRAG_FADE)
      .replace('#include <map_fragment>', `
        float expo = clamp(vLeaf.x, 0.0, 1.0);
        vec3 pc = palmColour(vKind, vLeaf.z, vLeaf.w, vLeaf.y, expo, vLeafH, vTA, vTB, !gl_FrontFacing);
        #ifdef PALM_TEX
        // (the crownshaft's image runs from its foot, the brown ring where it meets the trunk, up: v from its top row)
        vec2 suv = vec2(vLeaf.y, 1.0 - vLeaf.z * 0.95);
        if (vKind == 2.0) pc = texture(tShaftC, suv).rgb * mix(0.9, 1.08, vLeaf.z);
        #endif
        diffuseColor.rgb *= pc;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = palmRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef PALM_TEX
        if (vKind == 2.0) { // the crownshaft's normals, in the derivative tangent frame
          vec3 mapN = texture(tShaftN, suv).xyz * 2.0 - 1.0;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(suv), st1 = dFdy(suv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 Tt = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
          float det = max(dot(Tt, Tt), dot(Bt, Bt));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(Tt * (mapN.x * sc) + Bt * (mapN.y * sc) + normal * mapN.z);
        }
        #endif`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture())
      .replace('#include <lights_fragment_end>', PALM_LIGHT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.12, 0.1, 0.05) * expo * palmThin * uVegSky;')
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => `veg-palm-fronds${tex ? '-tex' : ''}`;
  mat.name = key;
  return mat;
}

/**
 * The palms' stems (tools/veg/palms.mjs). A coconut palm's is evolveduk's bark (Kobina, 17 Oct 2026: "I don't like the
 * trunk texture of the coconut palms", and his flight-sim assets; the "Coconut Palm" model's trunk colour and normals,
 * CC-BY 4.0, ATTRIBUTION.md): once round the stem and a tile every half metre up it, as that model lays it, browner
 * towards the crown and damp and dark at its foot; the brown fibrous boot under the crown is drawn here. A royal palm's
 * is a smooth pale column with faint rings and rain streaks (no texture yet). Without the bark (`tex` null) a coconut
 * palm's stem is drawn as the royal's is, rings and grain from noise.
 */
function palmBarkMaterial(common: U, tex: PalmTex | null, key: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  if (tex) mat.defines = { PALM_TEX: 1 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, {
      tPalmC: { value: tex?.col ?? null }, tPalmN: { value: tex?.nrm ?? null }, tRoyC: { value: tex?.royalC ?? null }, tRoyN: { value: tex?.royalN ?? null },
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}
      attribute float aAo; attribute vec2 aBuv; attribute vec2 aTrk; varying vec2 vBUv; varying float vAo; varying vec2 vTrk; varying vec2 vPb;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(vegBendN(objectNormal, position.y * ${UNIT}));`)
      .replace('#include <begin_vertex>', `
      vBUv = aBuv; vAo = aAo; vTrk = aTrk; vPb = vec2(vgSp == 7 ? 1.0 : 0.0, vgSeed);
      vec3 transformed = vegPlace(vegSway(position * ${UNIT}));`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}
      varying vec2 vBUv; varying float vAo; varying vec2 vTrk; varying vec2 vPb; float pbH; float pbTex;
      #ifdef PALM_TEX
      uniform sampler2D tPalmC; uniform sampler2D tPalmN; uniform sampler2D tRoyC; uniform sampler2D tRoyN;
      #endif
      float pbHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float pbNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(pbHash(i), pbHash(i + vec2(1.0, 0.0)), f.x), mix(pbHash(i + vec2(0.0, 1.0)), pbHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <clipping_planes_fragment>', FRAG_FADE)
      .replace('#include <map_fragment>', `
        float y = vBUv.y, th = vBUv.x * 6.2831853, t = vTrk.x, seed = vPb.y * 37.0;
        bool royal = vPb.x > 0.5, boot = vTrk.y > 0.002;
        // the way round as a coordinate that wraps (the noise is laid on the stem's cylinder)
        vec2 cyl = vec2(cos(th), sin(th));
        vec3 c;
        pbH = 0.0; pbTex = 0.0;
        #ifdef PALM_TEX
        // (the coconut palm's bark once round and a tile every half metre up, as evolveduk's model lays it; the royal
        // palm's trunk twice round and a tile every metre and a half, as PlantCatalog's does)
        vec2 tuv = royal ? vec2(vBUv.x * 2.0, y / 1.5) : vec2(vBUv.x, y * 2.0);
        if (!boot) {
          float blot = pbNoise(vec2(cyl.x * 2.0 + cyl.y * 3.0 + seed, y * 0.4));
          if (royal) {
            c = texture(tRoyC, tuv).rgb * (1.2 + 0.22 * blot);
            c = mix(c, c * vec3(0.55, 0.53, 0.5), (1.0 - smoothstep(0.0, 0.9, y)) * 0.6);      // dirt at the foot
            c = mix(c, c * vec3(0.88, 1.0, 0.82), smoothstep(0.75, 1.0, t) * 0.5);              // a little green high up
          } else {
            c = texture(tPalmC, tuv).rgb * (0.86 + 0.24 * blot);
            c = mix(c, c * vec3(0.74, 0.64, 0.52), smoothstep(0.55, 0.97, t));                  // browner towards the crown
            c = mix(c, c * vec3(0.42, 0.44, 0.34), (1.0 - smoothstep(0.0, 0.55, y)) * 0.7);    // the damp foot
          }
          pbTex = 1.0;
        } else
        #endif
        if (royal) {
          // a smooth pale column: faint rings, streaks down it, darker at its foot, a little green high up
          float ph = y / 0.16 + 0.25 * sin(th + seed);
          float fw = fwidth(ph), fade = 1.0 - smoothstep(0.25, 0.6, fw);
          float ring = (1.0 - smoothstep(0.0, 0.12, fract(ph))) * fade;
          float streak = pbNoise(vec2(cyl.x * 3.0 + cyl.y * 5.0 + seed, y * 0.35)) * pbNoise(vec2(th * 6.0, y * 0.12 + seed));
          c = vec3(0.35, 0.34, 0.315) * (0.9 + 0.16 * pbNoise(vec2(th * 2.0 + seed, y * 0.5)));
          c *= 1.0 - 0.08 * ring - 0.16 * smoothstep(0.3, 0.7, streak);
          c = mix(c, vec3(0.16, 0.15, 0.12), (1.0 - smoothstep(0.0, 0.9, y)) * 0.55);
          c = mix(c, c * vec3(0.85, 1.0, 0.8), smoothstep(0.7, 1.0, t) * 0.5);
          pbH = -ring * 0.4;
        } else if (boot) {
          // the boot: brown fibre, in strands down the stem
          float n = pbNoise(vec2(th * 14.0, y * 2.5)) * 0.6 + pbNoise(vec2(th * 40.0, y * 7.0)) * 0.4;
          c = vec3(0.1, 0.066, 0.035) * (0.6 + 0.8 * n);
          pbH = n * 0.8;
        } else {
          // leaf scars: a ring every 6 to 11 cm, the spacing wandering up the stem, each ring wavy, a little tilted, and
          // of its own depth
          float ph = y / 0.085 + 0.9 * sin(y * 0.55 + seed) + 0.22 * sin(th + seed * 1.7) + 0.07 * sin(3.0 * th + seed);
          float f = fract(ph), fw = fwidth(ph), fade = 1.0 - smoothstep(0.22, 0.55, fw), rh = pbHash(vec2(floor(ph), seed));
          // (a groove narrower than a pixel or so is drawn wider and fainter: the same darkness on average, no dotted line)
          float gw0 = 0.07 + 0.07 * rh, gw = max(gw0, 1.6 * fw);
          float groove = (1.0 - smoothstep(0.0, gw, f)) * (gw0 / gw) * fade * (0.55 + 0.45 * rh);
          float lip = smoothstep(0.05, 0.25, f) * (1.0 - smoothstep(0.4, 0.9, f)) * fade;
          // the fibrous grain between them: noise drawn out up the stem, in streaks
          float grain = pbNoise(vec2(cyl.x * 14.0 + cyl.y * 21.0 + seed, y * 0.8)) * (1.0 - smoothstep(0.3, 0.7, fw));
          float blot = pbNoise(vec2(cyl.x * 2.0 + cyl.y * 3.0 + seed, y * 0.4));
          c = mix(vec3(0.19, 0.172, 0.148), vec3(0.135, 0.105, 0.075), smoothstep(0.5, 0.97, t));
          c *= 0.78 + 0.28 * blot + 0.18 * (grain - 0.5);
          c = mix(c, vec3(0.3, 0.3, 0.26), smoothstep(0.8, 0.88, pbNoise(vec2(th * 5.0 + seed, y * 2.3))) * 0.45);    // lichen
          c = mix(c, vec3(0.07, 0.072, 0.048), (1.0 - smoothstep(0.0, 0.55, y)) * 0.6);                                     // the damp foot
          c *= 1.0 - 0.55 * groove;
          pbH = lip * 0.12 - groove * 0.55 + (grain - 0.5) * 0.35;
        }
        diffuseColor.rgb *= c * vAo;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vPb.x > 0.5 ? 0.78 : 0.92;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef PALM_TEX
        if (pbTex > 0.5) { // the bark's normals, in the derivative tangent frame (no tangent attribute)
          vec3 mapN = (vPb.x > 0.5 ? texture(tRoyN, tuv) : texture(tPalmN, tuv)).xyz * 2.0 - 1.0;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(tuv), st1 = dFdy(tuv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 Tt = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
          float det = max(dot(Tt, Tt), dot(Bt, Bt));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(Tt * (mapN.x * sc) + Bt * (mapN.y * sc) + normal * mapN.z);
        } else
        #endif
        { // the rings, cracks and fibre as a bump on the normal, from the screen's derivatives (no tangents needed)
          vec3 sx = normalize(dFdx(-vViewPosition)), sy2 = normalize(dFdy(-vViewPosition));
          vec2 dh = vec2(dFdx(pbH), dFdy(pbH)) * 0.6;
          vec3 r1 = cross(sy2, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          if (det != 0.0) normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`)
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => `veg-palm-bark${tex ? '-tex' : ''}`;
  mat.name = key;
  return mat;
}

/** what the sun's shadow passes draw the trees with: their far crown, placed like the rest, no fades */
function shadowDepthMaterial(common: U): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({});
  m.customProgramCacheKey = () => 'veg-depth';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}`)
      .replace('#include <begin_vertex>', `vegInstance();
        // (a shrub's level is judged by its height on screen, which the light's camera does not see: in the shadow pass
        // its own lists, the banana's, already say which stand near)
        if (vgKind >= 0) vgGone = false;
        vec3 transformed = vegPlace(position * ${UNIT});`)
      // (a shadow caster's rung holds every tree near the camera: only one the game knocked down is left out)
      .replace('#include <project_vertex>', `#include <project_vertex>\n  if (vgGone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
  };
  return m;
}

/**
 * The far impostor: two triangles facing the camera, shaded as the crown's ellipsoid (sun, sky, a darker underside,
 * a clump mottle), after spiderbench's far canopy blobs (canopy.js). A cheap shader of its own, lit from uniforms:
 * there can be tens of thousands on screen, a few pixels each.
 */
function farMaterial(common: U, light: U, shared: SharedUniforms, verts: number, farRung: THREE.Vector2, shrubRung: THREE.Vector2): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'veg-far',
    defines: { FAR_MASK: verts - 1 },
    // (an impostor's record carries no rung: its own thresholds stand at the first place, a shrub's at its own)
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...common, ...light, uHaze: shared.uHaze, uVegRungs: { value: [farRung, farRung, farRung, farRung] },
      uShrubRungs: { value: [shrubRung, shrubRung] },
      // (the shrubs' atlas, once it is loaded and Quality.shrubFarLeaves says so: a kind's spray over its stand-in)
      tShrC: { value: null }, uShrubTex: { value: 0 }, uShrubFarLayer: { value: Float32Array.from(SHRUB_MODEL_INFO, (m) => m.farLayer) } },
    fog: true,
    vertexShader: /* glsl */ `${VERT_PARS}${TONE_PARS}
      uniform vec3 uVegCrownC[${N_SP}]; uniform vec3 uVegCrownR[${N_SP}]; uniform float uVegStem[${N_SP}];
      uniform vec3 uShrubCrownC[${N_SHRUB}]; uniform vec3 uShrubCrownR[${N_SHRUB}]; uniform sampler2D uShrubPal;
      uniform vec3 uVegSunDir; uniform float uShrubFarLayer[${N_SHRUB}];
      varying vec2 vUv; varying vec3 vTA; varying vec3 vTB; varying vec3 vSun; varying vec2 vUp; varying float vSeed; varying float vShrLayer;
      // a plant's vertices all carry its record: the corner is the vertex's number (0 to 3 the crown's quad; 4 to 7,
      // where the impostor is the whole tree, its trunk strip: z = 1, x across it, y up it)
      const vec3 FQ[8] = vec3[8](vec3(-1.0, -1.0, 0.0), vec3(1.0, -1.0, 0.0), vec3(1.0, 1.0, 0.0), vec3(-1.0, 1.0, 0.0),
                                 vec3(-1.0, 0.0, 1.0), vec3(1.0, 0.0, 1.0), vec3(1.0, 1.0, 1.0), vec3(-1.0, 1.0, 1.0));
      void main() {
        vec3 corner = FQ[gl_VertexID & FAR_MASK];
        vegInstance();
        // under a couple of pixels, or a crown is standing in for it: nothing
        float lo = uVegRungs[0].x;
        vVegFade = vec2(smoothstep(lo, lo * 1.6, vgPx) * vgEdge, vVegFade.y);
        vTA = vegTone(0); vTB = vegTone(1); vSeed = vgSeed;
        vec3 C = uVegCrownC[vgSp], R = uVegCrownR[vgSp];
        vShrLayer = vgKind >= 0 ? uShrubFarLayer[vgKind] : -1.0;
        if (vgKind >= 0) {
          // a shrub: its kind's outline, and its kind's and tone's colour (leaves, margins, flowers: src/veg/shrubs.ts)
          C = uShrubCrownC[vgKind]; R = uShrubCrownR[vgKind];
          int row = vgKind * 8 + int(vgTone + 0.5);
          vTA = texelFetch(uShrubPal, ivec2(11, row), 0).rgb; vTA *= vTA;
          vTB = texelFetch(uShrubPal, ivec2(12, row), 0).rgb; vTB *= vTB;
        }
        // (the crown's middle where the trunk's bend carries it)
        vec3 cTop = vegTurn(vegBend(vec3(0.0, C.y * vgScale.y, 0.0)));
        vec3 wc = (modelMatrix * vec4(aInst.xyz + cTop, 1.0)).xyz;
        vec3 V = normalize(cameraPosition - wc);
        vec3 right = normalize(vec3(V.z, 0.0, -V.x) + vec3(1e-5, 0.0, 0.0));
        vec3 up = cross(V, right);
        float rh = max(R.x, R.z) * vgScale.x, rv = R.y * vgScale.y;
        // the ellipsoid's outline from this side: its full width, and its height foreshortened by the view's slope
        float hv = sqrt(rh * rh * V.y * V.y + rv * rv * (1.0 - V.y * V.y));
        vUv = corner.xy;
        vec3 wp = wc + right * (corner.x * rh) + up * (corner.y * hv);
        if (corner.z > 0.5) {
          // the trunk (where the impostor is the whole tree, on Low): a strip from the ground to the crown's middle,
          // dropped while it is under a pixel wide
          float tr = uVegStem[vgSp] * uVegH[vgSp] * vgS;
          wp = (modelMatrix * vec4(aInst.xyz, 1.0)).xyz + right * (corner.x * tr) + (modelMatrix * vec4(cTop, 0.0)).xyz * corner.y;
          vUv = vec2(9.0, corner.x);
          if (vgPx < 14.0 || vgKind >= 0) vVegFade.x = 0.0;
        }
        vVegW = wp;
        vSun = vec3(dot(right, uVegSunDir), dot(up, uVegSunDir), dot(V, uVegSunDir));
        vUp = vec2(up.y, V.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        if (vVegFade.x <= 0.0 || vVegFade.y <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      ${FRAG_PARS}
      uniform vec3 uVegSun; uniform vec3 uVegSkyC; uniform vec3 uVegGroundC; uniform vec3 uVegEnv;
      uniform highp sampler2DArray tShrC; uniform float uShrubTex;
      varying vec2 vUv; varying vec3 vTA; varying vec3 vTB; varying vec3 vSun; varying vec2 vUp; varying float vSeed; varying float vShrLayer;
      void main() {
        float n = vegIGN(floor(gl_FragCoord.xy));
        if (n >= vVegFade.x || n < 1.0 - vVegFade.y) discard;
        if (vUv.x > 4.0) {
          // trunk: bark, rounded by its own width
          vec3 bark = vec3(0.1, 0.075, 0.055) * (0.55 + 0.45 * sqrt(max(1.0 - vUv.y * vUv.y, 0.0)));
          gl_FragColor = vec4(bark * (uVegSun * 0.45 + uVegSkyC + uVegEnv), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          ${FRAG_HAZE}
          return;
        }
        float r2 = dot(vUv, vUv);
        vec3 leafc = vec3(-1.0);
        if (vShrLayer >= 0.0 && uShrubTex > 0.5) {
          // a shrub: its kind's spray painted over the crown, 1.7 times across from its seed's place; solid towards the
          // middle, the painted leaves' own outline towards the rim (its gradients from the unwrapped place: no seams)
          vec2 t = (vUv * 0.5 + 0.5) * 1.7 + vec2(vSeed, vSeed * 1.7);
          vec4 lc = textureGrad(tShrC, vec3(fract(t), vShrLayer), dFdx(t), dFdy(t));
          float core = 1.0 - smoothstep(0.2, 0.7, r2);
          if (r2 > 1.0 || max(core, lc.a * 1.5 * (1.0 - smoothstep(0.7, 1.0, r2))) < 0.5) discard;
          leafc = mix(vTA * 1.25, lc.rgb * 0.8, lc.a * (1.0 - 0.5 * core));
        } else if (r2 > 0.78 + 0.22 * vegIGN(floor(gl_FragCoord.xy) + 5.0)) discard;   // a ragged rim
        float w = sqrt(max(1.0 - r2, 0.0));
        float nl = vUv.x * vSun.x + vUv.y * vSun.y + w * vSun.z;
        float ny = vUv.y * vUp.x + w * vUp.y;
        // clumps: soft lumps of tone over the crown, by its seed
        float ph = vSeed * 31.0;
        float clump = 0.5 + 0.27 * sin(vUv.x * 5.3 + ph) * sin(vUv.y * 4.7 + ph * 1.7) + 0.23 * sin((vUv.x + vUv.y) * 8.9 + ph * 2.3) * sin((vUv.x - vUv.y) * 7.3 + ph);
        vec3 alb = leafc.x >= 0.0 ? leafc * (0.72 + 0.4 * clump) : mix(vTB, vTA, 0.35 + 0.5 * clump) * (0.62 + 0.3 * clump);
        alb *= mix(0.45, 1.05, smoothstep(-0.9, 0.7, ny));         // dark underside / inner crown
        vec3 lit = uVegSun * max(nl * 0.8 + 0.2, 0.0) + mix(uVegGroundC, uVegSkyC, ny * 0.5 + 0.5) + uVegEnv;
        gl_FragColor = vec4(alb * lit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${FRAG_HAZE}
      }`,
  });
}

// ---------------------------------------------------------------------------------------------- geometry
/** one model part's vertex data, shared by every geometry that draws it */
interface Base { attrs: Record<string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute>; index: THREE.BufferAttribute; tris: number; bytes: number }

/** a part's kind: a leaf-card canopy, a solid crown (a palm's cheaper crowns too), a palm's near crown (every leaflet
 *  with its midrib point and rank: tools/veg/palms.mjs), a trunk */
function basePart(c: Container, key: string, kind: 'canopy' | 'crown' | 'fronds' | 'trunk' | 'shrub'): Base {
  const pos = c.i16(`${key}_pos`), nrm = c.i8(`${key}_nrm`);
  const pb = new THREE.InterleavedBuffer(pos, 4), nb = new THREE.InterleavedBuffer(nrm, 4);
  const attrs: Base['attrs'] = {
    position: new THREE.InterleavedBufferAttribute(pb, 3, 0, false),
    normal: new THREE.InterleavedBufferAttribute(nb, 3, 0, true),
  };
  let bytes = pos.byteLength + nrm.byteLength;
  if (kind === 'shrub') {
    // (a shrub's part, tools/veg/shrubs.mjs: its rank, how much it is lit as the plant's volume, its leaf's attach
    // point, exposure / variation / along / atlas layer, and where it is in the atlas: u16, u x 65535 and v x 4096)
    attrs.aRank = new THREE.InterleavedBufferAttribute(pb, 1, 3, false);
    attrs.aVol = new THREE.InterleavedBufferAttribute(nb, 1, 3, true);
    const card = c.i16(`${key}_card`), leaf = c.u8(`${key}_leaf`), uv = c.u16(`${key}_uv`);
    attrs.aCard = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(card, 4), 3, 0, false);
    attrs.aLeaf = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(leaf, 4), 4, 0, true);
    attrs.aUv = new THREE.BufferAttribute(uv, 2, false);
    bytes += card.byteLength + leaf.byteLength + uv.byteLength;
    const idx = c.u16(`${key}_idx`);
    return { attrs, index: new THREE.BufferAttribute(idx, 1), tris: idx.length / 3, bytes: bytes + idx.byteLength };
  }
  if (kind === 'canopy' || kind === 'fronds') {
    attrs.aRank = new THREE.InterleavedBufferAttribute(pb, 1, 3, false);
    const card = c.i16(`${key}_card`);
    attrs.aCard = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(card, 4), 3, 0, false);
    bytes += card.byteLength;
    if (kind === 'canopy') {
      const uv = c.f32(`${key}_uv`);
      attrs.uv = new THREE.BufferAttribute(uv, 2);
      bytes += uv.byteLength;
    }
  }
  if (kind !== 'trunk') {
    // (all four bytes: the palms keep how far along a leaflet a vertex is and its kind in the last two; zero elsewhere)
    const leaf = c.u8(`${key}_leaf`);
    attrs.aLeaf = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(leaf, 4), 4, 0, true);
    bytes += leaf.byteLength;
  } else {
    const ao = c.u8(`${key}_ao`), uv = c.f32(`${key}_uv`), ab = new THREE.InterleavedBuffer(ao, 4);
    attrs.aAo = new THREE.InterleavedBufferAttribute(ab, 1, 0, true);
    // (a palm's stem: how far up it a vertex is, and its kind: the bark or the fibrous boot under the crown)
    attrs.aTrk = new THREE.InterleavedBufferAttribute(ab, 2, 1, true);
    attrs.aBuv = new THREE.BufferAttribute(uv, 2);
    bytes += ao.byteLength + uv.byteLength;
  }
  const idx = c.u16(`${key}_idx`);
  return { attrs, index: new THREE.BufferAttribute(idx, 1), tris: idx.length / 3, bytes: bytes + idx.byteLength };
}

interface Range { start: number; count: number }

/**
 * The instance records of one list (a model on a rung). They are `cap` records at record `at` of the two buffers every
 * list shares, which is where the worker writes them: the vertex attributes below point there once and for all, so an
 * answer from the worker is drawn by swapping its buffers in. Nothing is copied on the main thread.
 */
class List {
  readonly inst: THREE.InterleavedBufferAttribute;
  readonly prm: THREE.InterleavedBufferAttribute;
  readonly geos: THREE.InstancedBufferGeometry[] = [];
  readonly meshes: THREE.Mesh[] = [];
  /** its part of the two buffers, as the ranges sent to the GPU after an answer (floats, bytes) */
  readonly rf: Range;
  readonly rb: Range;
  count = 0;
  constructor(readonly at: number, readonly cap: number, f: THREE.InstancedInterleavedBuffer, b: THREE.InstancedInterleavedBuffer) {
    // (the offset is from the buffer's start, not within a record: it is the list's place)
    this.inst = new THREE.InterleavedBufferAttribute(f, 4, at * 4);
    this.prm = new THREE.InterleavedBufferAttribute(b, 4, at * 4);
    this.rf = { start: at * 4, count: 0 };
    this.rb = { start: at * 4, count: 0 };
  }
}

const FAR_SPHERE = new THREE.Sphere(new THREE.Vector3(), 1e7);

function instanced(base: Base, list: List): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  for (const k in base.attrs) g.setAttribute(k, base.attrs[k]);
  g.setIndex(base.index);
  g.setAttribute('aInst', list.inst);
  g.setAttribute('aPrm', list.prm);
  g.instanceCount = 0;
  g.boundingSphere = FAR_SPHERE;      // the lists are culled before they are written
  list.geos.push(g);
  return g;
}

/**
 * A block of impostors: two vertex buffers the worker's chunks are put into, a run each (four vertices a plant, or
 * eight with a trunk strip), and one mesh. A frame draws the runs the worker's last answer listed as in view, all in
 * one call, so the draws do not grow with the chunks loaded. The buffers are WebGL's alone: no copy stays in the page.
 */
interface FarBlock {
  mesh: THREE.Mesh; geo: THREE.BufferGeometry; f: WebGLBuffer; b: WebGLBuffer;
  /** the runs to draw: first index byte and indices of each; triangles of all but the first */
  starts: Int32Array; counts: Int32Array; n: number; rest: number;
}
/** runs a block can draw at once */
const BLOCK_RUNS = 128;

// ---------------------------------------------------------------------------------------------- the system
export interface VegOptions {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; q: Quality; shared: SharedUniforms;
  /** the light the scene is lit with: the sun in force (its position is the direction to it), the hemisphere, the sky
   *  dome's colours high up and at the horizon, the environment's intensity */
  sun: () => THREE.Light; hemi: THREE.HemisphereLight; top: { value: THREE.Color }; horizon: { value: THREE.Color }; env: () => number;
  /** what the scene is drawn into (the post chain's buffer, or null for the screen): programs are compiled for it */
  sceneTarget: () => THREE.WebGLRenderTarget | null;
  /** dryness of the season, 0 (rains) to 1 (harmattan) */
  season: number;
  /** the layer the impostors are drawn on (the lighting's reflection probes leave one layer out) */
  layer: number;
  /** where the trees stand, for what lies under them (the roads' fallen leaves): the worker fills it, or null */
  canopy?: CanopyAtlas | null;
}

/**
 * The main thread's part of the vegetation. It is WebGL and nothing else: it creates the buffers, textures and
 * programs, hands what the worker sends to the GPU, and three draws the meshes. It never holds or walks a plant: a
 * chunk's records pass through to the worker untouched, the lists come back ready, and the textures arrive decoded.
 */
export class Vegetation implements VegHost {
  /** models, textures and programs are in place: the layer streams from then on */
  ready = false;
  /** the leaf atlas (and its normals on High and Ultra) and the sky's light through leaves, once loaded: the hedges
   *  drawn in the editor fake their leaves with them as the canopies do (src/render/lines.ts) */
  leafKit: { col: THREE.Texture; nrm: THREE.Texture | null; sky: { value: number }; season: { value: THREE.Vector2 } } | null = null;
  /** what the picker must leave out */
  get roots(): THREE.Object3D[] { return [this.group, this.farGroup]; }
  failed = false;
  /** the instance lists' meshes, and the blocks of impostors: its two roots in the scene (nothing else may draw them:
   *  their shape comes from their vertex shaders) */
  private readonly group = new THREE.Group();
  private readonly farGroup = new THREE.Group();
  private readonly lists: List[] = [];
  private listF: THREE.InstancedInterleavedBuffer | null = null;
  private listB: THREE.InstancedInterleavedBuffer | null = null;
  /** the worker (src/workers/veg.worker.ts) and the two pairs of buffers that go back and forth: one holds the lists
   *  being drawn, the other is free for the next request (null while it is with the worker: one request at a time) */
  private worker: Worker | null = null;
  private spare: { f: Float32Array; b: Uint8Array } | null = null;
  private cur: { f: Float32Array; b: Uint8Array } | null = null;
  private away: { f: Float32Array; b: Uint8Array } | null = null;
  private readonly selMsg: Extract<VegRequest, { type: 'select' }> = { type: 'select', id: 0, f: new Float32Array(0), b: new Uint8Array(0), runs: 0 };
  private readonly selMove: Transferable[] = [];
  /** the last request's: the origin its lists are written from, and the radius its impostors were culled to */
  private reqOx = 0;
  private reqOz = 0;
  private reqEdge = 0;
  private again = false;
  private benchDone: ((r: { min: number; p50: number; p99: number; max: number; visited: number }) => void) | null = null;
  // ---- impostors
  private readonly farV: number;
  private readonly farPlants: number;
  private readonly blocks: (FarBlock | undefined)[] = [];
  private farIndex: Uint16Array | null = null;
  private multiDraw: WEBGL_multi_draw | null = null;
  private farMat: THREE.ShaderMaterial | null = null;
  private depthMat: THREE.MeshDepthMaterial | null = null;
  private readonly rung = [new THREE.Vector2(1e9, 1e9), new THREE.Vector2(1e9, 1e9), new THREE.Vector2(1e9, 1e9)];
  private readonly farRung = new THREE.Vector2(2, 1e9);
  /** the shrubs' rungs (near, far) and their impostors' (src/render/shrubs.ts) */
  private readonly shrubRung = [new THREE.Vector2(1e9, 1e9), new THREE.Vector2(1e9, 1e9)];
  private readonly shrubFarRung = new THREE.Vector2(2, 1e9);
  private readonly common: U;
  private readonly lightU: U;
  private readonly lastPos = new THREE.Vector3(1e9, 0, 0);
  private readonly lastQuat = new THREE.Quaternion();
  private lastF = 0;
  private dirty = true;
  private time = 0;
  /** the game's (shake, gone, debris): the next slot of the trees struck and when the last stops swaying; the next
   *  slot of the trees down; each model's parts a knocked-down one is drawn with (the near rung's, else the middle's) */
  private hitAt = 0;
  private hitUntil = -1;
  private goneAt = 0;
  private readonly looseParts: { base: Base; mat: THREE.Material }[][] = [];
  private readonly wide = new THREE.PerspectiveCamera();
  private readonly frustum = new THREE.Frustum();
  private readonly m4 = new THREE.Matrix4();
  private readonly size = new THREE.Vector2();
  private readonly tmpC = new THREE.Color();
  private enabled = true;
  /** running numbers for the overlay and the harness */
  private st = { card: 0, mid: 0, far: 0, shadow: 0, shrubNear: 0, shrubFar: 0, selects: 0, selectMs: 0, selectMsMax: 0, applyMs: 0, applyMsMax: 0, visited: 0, chunks: 0, impostors: 0, tris: 0, blocks: 0, runs: 0 };
  /** the main thread's time in this file since resetMain() (ms, and how often), for tools/veg/mainprof.mjs: update()
   *  each frame, a request to the worker, its answer, a chunk arriving or leaving */
  private mm = { frames: 0, frame: 0, requests: 0, request: 0, answers: 0, answer: 0, answerMax: 0, chunks: 0, chunk: 0 };
  /** the longest unbroken stretches of load() on the main thread (ms), by what they did */
  private readonly loadMs: Record<string, number> = {};
  private readonly triCard: number[] = [];
  /** the palms on the leaf-card rung: their near crown and stem's triangles, and the cheaper ones' */
  private readonly triPalm: ([number, number] | undefined)[] = [];
  /** the palms on the leaf-card rung draw their near crowns (setPalmDetail) */
  private palmNear = true;
  /** the shrubs draw their models, near and far (setShrubDetail; off: every shrub its impostor) */
  private shrubOn = true;
  private readonly triMid: number[] = [];
  private readonly triFar: number[] = [];
  /** what the worker has sent of the textures, and whoever waits for more */
  private readonly texGot = new Map<string, VegAnswer>();
  private wake: (() => void) | null = null;

  constructor(private readonly o: VegOptions) {
    const { q } = o;
    // an impostor is two triangles; where it is the whole tree (no crowns on this preset) it has a trunk strip too
    this.farV = vegFarVerts(q);
    this.farPlants = 65536 / this.farV;               // (16-bit indices)
    // the tone table: 16 x species, square roots of the linear colours (8 bits hold the dark greens better that way)
    const pal = new Uint8Array(16 * N_SP * 4);
    VEG_TONES.forEach((row, sp) => row.forEach((pair, t) => pair.forEach((c, k) => {
      const at = (sp * 16 + t * 2 + k) * 4;
      for (let a = 0; a < 3; a++) pal[at + a] = Math.round(Math.sqrt(Math.min(1, c[a])) * 255);
      pal[at + 3] = 255;
    })));
    const palTex = new THREE.DataTexture(pal, 16, N_SP, THREE.RGBAFormat);
    palTex.magFilter = palTex.minFilter = THREE.NearestFilter;
    palTex.needsUpdate = true;
    this.common = {
      uVegLod: { value: new THREE.Vector4(900, BAND, 0, q.vegWind ? 1 : 0) },
      // (a shrub's model is its own shape, at SHRUB_SCALE times its record's scale)
      uVegShape: { value: VEG_SHAPE.map(([a, b], sp) => sp === SHRUB_SP ? new THREE.Vector2(SHRUB_SCALE, SHRUB_SCALE) : new THREE.Vector2(a, b)) },
      uVegH: { value: new Float32Array(N_SP).fill(10) },
      uVegTrunk: { value: Float32Array.from({ length: N_SP }, (_, sp) => VEG_MODEL_INFO[VEG_ARCH[sp]]?.trunk ?? 3) },
      uVegPal: { value: palTex },
      uVegSeason: { value: new THREE.Vector2(o.season, 0) },
      uVegCrownC: { value: Array.from({ length: N_SP }, () => new THREE.Vector3(0, 8, 0)) },
      uVegCrownR: { value: Array.from({ length: N_SP }, () => new THREE.Vector3(5, 4, 5)) },
      uVegBark: { value: VEG_BARK.map((b) => new THREE.Vector4(...b)) },
      uVegStem: { value: Float32Array.from(VEG_STEM) },
      // (the shrubs: a kind's height and crown, their rungs, their palette by kind and tone)
      uShrubH: { value: Float32Array.from(SHRUB_MODEL_INFO, (m) => m.height * SHRUB_SCALE) },
      uShrubRungs: { value: this.shrubRung },
      uShrubCrownC: { value: SHRUB_MODEL_INFO.map((m) => new THREE.Vector3(...m.centre)) },
      uShrubCrownR: { value: SHRUB_MODEL_INFO.map((m) => new THREE.Vector3(...m.radii)) },
      uShrubPal: { value: shrubPaletteTexture(shrubPalette()) },
      uVegSky: { value: 1 },
      uVegEdge: { value: q.vegRadius },
      // (the shadow casters' place holds everything: a caster is drawn whole or not at all)
      uVegRungs: { value: [this.rung[R_CARD], this.rung[R_MID], this.rung[R_FAR], new THREE.Vector2(0, 1e9)] },
      uHaze: o.shared.uHaze,
      // (the game's: trees struck and knocked down, VERT_PARS)
      uVegHitP: { value: Array.from({ length: HITS }, () => new THREE.Vector4()) },
      uVegHitD: { value: Array.from({ length: HITS }, () => new THREE.Vector2()) },
      uVegHits: { value: 0 },
      uVegGone: { value: Array.from({ length: GONE }, () => new THREE.Vector2()) },
      uVegGoneN: { value: 0 },
      uVegGoneBox: { value: new THREE.Vector4() },
    };
    this.lightU = {
      uVegSunDir: { value: new THREE.Vector3(0, 1, 0) }, uVegSun: { value: new THREE.Vector3(1, 1, 1) },
      uVegSkyC: { value: new THREE.Vector3() }, uVegGroundC: { value: new THREE.Vector3() }, uVegEnv: { value: new THREE.Vector3() },
    };
    this.farRung.set(q.vegMinPx, 1e9);
    this.group.name = 'veg';
    this.group.matrixAutoUpdate = false;
    this.farGroup.name = 'vegfar';
    this.farGroup.matrixAutoUpdate = false;
  }

  // ---- the streamed layer (src/veg/layer.ts): a chunk's plants go straight on to the worker, as they came
  attach(c: Cell, r: GenChunkResult): Attached | null {
    const v = r.veg;
    if (!v || !this.worker) return null;
    const t0 = performance.now();
    this.st.chunks++;
    this.worker.postMessage({ type: 'add', key: c.key, ox: v.centre[0], oz: -v.centre[1], inst: v.inst, prm: v.prm, cells: v.cells } satisfies VegRequest,
      [v.inst.buffer, v.prm.buffer, v.cells.buffer]);
    this.dirty = true;
    this.mm.chunk += performance.now() - t0; this.mm.chunks++;
    // (its bytes on the GPU are its block's, counted where the block is made)
    return { objects: [], bytes: 0, tris: 0, items: v.n };
  }

  detach(c: Cell, _a: Attached): void {
    const t0 = performance.now();
    this.st.chunks--;
    this.worker?.postMessage({ type: 'remove', key: c.key } satisfies VegRequest);
    this.dirty = true;
    this.mm.chunk += performance.now() - t0;
  }

  // ---- impostors: blocks of vertices, filled as the worker says
  private blockBytes(): number { return this.farPlants * this.farV * 20 + (this.farIndex?.byteLength ?? 0); }

  private block(i: number, ox: number, oz: number): FarBlock {
    let blk = this.blocks[i];
    if (!blk) {
      const gl = this.o.renderer.getContext() as WebGL2RenderingContext;
      const nv = this.farPlants * this.farV;
      const f = gl.createBuffer(), b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, f);
      gl.bufferData(gl.ARRAY_BUFFER, nv * 16, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, nv * 4, gl.DYNAMIC_DRAW);
      const geo = new THREE.BufferGeometry();
      // (buffers of WebGL's own, which three draws from and never fills)
      geo.setAttribute('aInst', new THREE.GLBufferAttribute(f, gl.FLOAT, 4, 4, nv) as unknown as THREE.BufferAttribute);
      geo.setAttribute('aPrm', new THREE.GLBufferAttribute(b, gl.UNSIGNED_BYTE, 4, 1, nv) as unknown as THREE.BufferAttribute);
      // (its own attribute object over the shared array: three frees a geometry's buffers with it, shared or not)
      geo.setIndex(new THREE.BufferAttribute(this.farIndex!, 1));
      geo.boundingSphere = FAR_SPHERE;
      const mesh = new THREE.Mesh(geo, this.farMat!);
      mesh.name = `vegfar_${i}`;
      mesh.frustumCulled = false;                     // (its runs are the chunks in view already)
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.layers.set(this.o.layer);
      const made: FarBlock = { mesh, geo, f, b, starts: new Int32Array(BLOCK_RUNS), counts: new Int32Array(BLOCK_RUNS), n: 0, rest: 0 };
      // three draws the first run (the geometry's draw range); the others follow in one call, with the program and
      // the vertex array three has just bound
      mesh.onAfterRender = (renderer) => {
        if (made.n < 2) return;
        const g = renderer.getContext();
        if (this.multiDraw) this.multiDraw.multiDrawElementsWEBGL(g.TRIANGLES, made.counts, 1, g.UNSIGNED_SHORT, made.starts, 1, made.n - 1);
        else for (let k = 1; k < made.n; k++) g.drawElements(g.TRIANGLES, made.counts[k], g.UNSIGNED_SHORT, made.starts[k]);
        renderer.info.render.calls++;
        renderer.info.render.triangles += made.rest;
      };
      this.farGroup.add(mesh);
      memory.add('veg', this.blockBytes());
      this.st.blocks++;
      blk = this.blocks[i] = made;
    }
    const m = blk.mesh;
    if (m.position.x !== ox || m.position.z !== oz) {
      m.position.set(ox, 0, oz);
      m.updateMatrix();
      m.updateMatrixWorld(true);
    }
    return blk;
  }

  private freeBlock(i: number): void {
    const blk = this.blocks[i];
    if (!blk) return;
    this.blocks[i] = undefined;
    this.farGroup.remove(blk.mesh);
    blk.geo.dispose();
    // (three deletes them only if it has drawn the block)
    const gl = this.o.renderer.getContext();
    gl.deleteBuffer(blk.f);
    gl.deleteBuffer(blk.b);
    memory.remove('veg', this.blockBytes());
    this.st.blocks--;
  }

  /** a chunk's impostors from the worker: straight into their run of the block's buffers */
  private onFar(m: Extract<VegAnswer, { type: 'far' }>): void {
    const t0 = performance.now();
    if (m.emptied >= 0) this.freeBlock(m.emptied);
    const blk = this.block(m.block, m.ox, m.oz);
    const gl = this.o.renderer.getContext() as WebGL2RenderingContext, at = m.start * this.farV;
    gl.bindBuffer(gl.ARRAY_BUFFER, blk.f);
    gl.bufferSubData(gl.ARRAY_BUFFER, at * 16, m.vf);
    gl.bindBuffer(gl.ARRAY_BUFFER, blk.b);
    gl.bufferSubData(gl.ARRAY_BUFFER, at * 4, m.vb);
    this.mm.chunk += performance.now() - t0;
  }

  // ---- loading
  private async got(name: string): Promise<VegAnswer> {
    while (!this.texGot.has(name)) {
      if (this.failed) throw new Error('the vegetation worker failed');
      await new Promise<void>((r) => { this.wake = r; });
    }
    return this.texGot.get(name)!;
  }

  private onMessage(m: VegAnswer): void {
    if (m.type === 'lists') this.onLists(m);
    else if (m.type === 'far') this.onFar(m);
    else if (m.type === 'freed') this.freeBlock(m.block);
    else if (m.type === 'canopy') this.o.canopy?.set(m.ox, m.oz, m.tile);
    else {
      if (m.type === 'failed') { console.error('vegetation worker:', m.what); this.failed = true; } else this.texGot.set(m.type === 'ready' ? 'ready' : m.name, m);
      const w = this.wake;
      this.wake = null;
      w?.();
    }
  }

  /** Fetch and build everything (after the city is flyable). Resolves when the layer may stream. */
  async load(): Promise<void> {
    const { o } = this, { q, renderer } = o;
    const base = new URL(`${import.meta.env.BASE_URL}veg/`, location.href).href;
    // (a stretch of this function between two awaits is one task on the main thread: the longest of each kind is kept)
    let lapT = performance.now();
    const lap = (name: string) => { const t = performance.now(); this.loadMs[name] = +Math.max(this.loadMs[name] ?? 0, t - lapT).toFixed(2); lapT = t; };
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => { lapT = performance.now(); r(); }));
    try {
      const cards = q.vegCardPx > 0, crowns = q.vegCrownPx > 0, nrm = q.preset === 'high' || q.preset === 'ultra';
      // species tables: plant height and crown (tools/veg/bake.mjs writes them), through the model each species is drawn with
      const H = this.common.uVegH.value as Float32Array;
      const CC = this.common.uVegCrownC.value as THREE.Vector3[], CR = this.common.uVegCrownR.value as THREE.Vector3[];
      const heights = new Float32Array(8).fill(10), arch = new Uint8Array(8);
      for (let sp = 0; sp < N_SP; sp++) {
        const a = VEG_ARCH[sp], m = VEG_MODEL_INFO[a];
        H[sp] = heights[sp] = m.height * VEG_SHAPE[sp][1];
        arch[sp] = a;
        CC[sp].set(...m.centre);
        CR[sp].set(...m.radii);
      }
      // ---- the worker: the selector, and the textures on their way while the models come
      const capCard = cards ? Math.ceil(q.vegCardMax * 1.35) + 8 : 0;
      const capMid = crowns ? Math.ceil((q.vegCrownMax / 3) * 1.35) + 8 : 0, capFar = crowns ? Math.ceil(q.vegCrownMax * 1.35) + 8 : 0;
      const capShadow = crowns && q.light && q.shadowCascades > 0 && q.vegShadowR > 0 ? q.vegShadowMax : 0;
      // (the shrubs' near and far lists, a pair a kind: Quality.shrub*)
      const shrubs = crowns && q.shrubFarPx > 0 && q.shrubFarMax > 0;
      const capSN = shrubs && q.shrubPx > 0 ? Math.ceil(q.shrubMax * 1.35) + 8 : 0, capSF = shrubs ? Math.ceil(q.shrubFarMax * 1.35) + 8 : 0;
      const caps = [capCard, capMid, capFar, capShadow, capSN, capSF];
      const worker = this.worker = new Worker(new URL('../workers/veg.worker.ts', import.meta.url), { type: 'module', name: 'veg' });
      worker.onmessage = (e: MessageEvent) => this.onMessage(e.data as VegAnswer);
      worker.onerror = (e) => { console.error('vegetation worker', e.message); this.failed = true; this.wake?.(); };
      worker.postMessage({ type: 'init', caps: Uint32Array.from(caps), heights, arch, shrubH: this.common.uShrubH.value as Float32Array, farVerts: this.farV, farPlants: this.farPlants, canopy: o.canopy ? Math.ceil(FADE.leaves.far * q.fade + 300) : 0 } satisfies VegRequest);
      if (crowns) worker.postMessage({ type: 'textures', base, leaf: true, leafN: nrm && cards, bark: true, barkN: nrm, palm: cards && q.vegPalm > 0, shrub: shrubs, shrubPx: q.shrubTexPx } satisfies VegRequest);
      const [models, shrubModels] = await Promise.all([crowns ? fetchContainer(base + 'models.bin') : null, shrubs ? fetchContainer(base + 'shrubs.bin') : null]);
      const info = models ? (models.container.meta.species as ModelInfo[]) : [];
      const ready = await this.got('ready');
      lapT = performance.now();
      this.farIndex = (ready as Extract<VegAnswer, { type: 'ready' }>).index;
      this.multiDraw = renderer.extensions.get('WEBGL_multi_draw') as WEBGL_multi_draw | null;
      this.farMat = farMaterial(this.common, this.lightU, o.shared, this.farV, this.farRung, this.shrubFarRung);
      const warm: THREE.Object3D[] = [];
      {
        const g = new THREE.BufferGeometry();
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(3), 1));
        warm.push(new THREE.Mesh(g, this.farMat));
      }
      lap('tables');
      if (models) {
        const c = models.container;
        // ---- textures: the leaf atlas (and its normals on High and Ultra), the bark arrays, as the worker decoded them
        const tex = await this.textures({ leaf: true, leafN: nrm && cards, bark: true, barkN: nrm, palm: cards && q.vegPalm > 0, shrub: shrubs, aniso: q.texAniso }, frame);
        // (the shrubs' far stand-ins paint their kind's spray once the atlas is here: Quality.shrubFarLeaves)
        if (tex.shrub && q.shrubFarLeaves && this.farMat) { this.farMat.uniforms.tShrC.value = tex.shrub.col.value; this.farMat.uniforms.uShrubTex.value = 1; }
        memory.add('vegTextures', tex.bytes);
        this.leafKit = { col: tex.leaf!, nrm: tex.leafN, sky: this.common.uVegSky as { value: number }, season: this.common.uVegSeason as { value: THREE.Vector2 } };
        await frame();
        // ---- the lists: one pair of buffers for all of them, each list at its own place
        const total = (capCard + capMid + capFar + capShadow) * N_MODEL + (capSN + capSF) * N_SHRUB, recs = VEG_HEAD + total;
        const pair = () => ({ f: new Float32Array(recs * 4), b: new Uint8Array(recs * 4) });
        this.cur = pair();
        this.spare = pair();
        const lf = this.listF = new THREE.InstancedInterleavedBuffer(this.cur.f, 4), lb = this.listB = new THREE.InstancedInterleavedBuffer(this.cur.b, 4);
        lf.setUsage(THREE.DynamicDrawUsage);
        lb.setUsage(THREE.DynamicDrawUsage);
        const clodOn = new THREE.Vector4(q.vegClod ? 1 / CLOD_FULL : 1e6, 0.22, q.vegSides ? -0.3 : -1.3, 0);
        const palms = cards && q.vegPalm > 0 && info.some((m) => m.nearFronds);
        const clodOff = new THREE.Vector4(1e6, 1, -1.3, 0);
        // one material a look, whatever the rung (the rung is in each record): each more is another set of uniforms
        // three sends every frame, on this thread
        const mats = {
          leafCard: cards ? leafMaterial(this.common, clodOn, { col: tex.leaf!, nrm: tex.leafN }, 'veg-leaf-card') : null,
          leaf: leafMaterial(this.common, clodOff, { col: tex.leaf!, nrm: null }, 'veg-leaf'),
          crown: crownMaterial(this.common, 'veg-crown'),
          barkCard: cards && tex.barkN ? barkMaterial(this.common, { col: tex.bark!, nrm: tex.barkN }, 'veg-bark-card') : null,
          bark: barkMaterial(this.common, { col: tex.bark!, nrm: null }, 'veg-bark'),
          frond: frondMaterial(this.common, 'veg-frond'),
          // (the palms' near crowns and stems, on the leaf-card rung: Quality.vegPalm)
          palmFronds: palms ? palmFrondMaterial(this.common, new THREE.Vector4(1 / q.vegPalm, 0.3, 0.8, 0), tex.palm, 'veg-palm-fronds') : null,
          palmBark: palms ? palmBarkMaterial(this.common, tex.palm, 'veg-palm-bark') : null,
          // (every shrub kind's near and far model: src/render/shrubs.ts)
          shrub: shrubModels && tex.shrub ? shrubMaterial(this.common, new THREE.Vector4(1 / SHRUB_FULL, 0.2, 0.9, 0), this.common.uShrubPal.value as THREE.Texture, tex.shrub, 'veg-shrub') : null,
        };
        this.depthMat = capShadow ? shadowDepthMaterial(this.common) : null;
        const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
        let bytes = recs * 20 * 3, at = VEG_HEAD;       // (the buffer on the GPU and the two that travel)
        for (let a = 0; a < N_MODEL; a++) {
          const m = info[a], name = VEG_MODELS[a];
          const ls = caps.slice(0, 4).map((cap) => { const l = new List(at, cap, lf, lb); at += cap; return l; });
          this.lists.push(...ls);
          const add = (base: Base, list: List, mat: THREE.Material, part: string) => {
            const mesh = new THREE.Mesh(instanced(base, list), mat);
            mesh.name = `veg_${part}_${name}`;
            mesh.frustumCulled = false;
            mesh.matrixAutoUpdate = false;
            mesh.visible = false;
            list.meshes.push(mesh);
            this.group.add(mesh);
            bytes += base.bytes;
            return mesh;
          };
          const leafy = m.leafCrown, frond = !!m.frond;
          const crownMid = basePart(c, `${name}_crownMid`, leafy ? 'canopy' : 'crown'), crownFar = basePart(c, `${name}_crownFar`, leafy ? 'canopy' : 'crown');
          const trunkMid = basePart(c, `${name}_trunkMid`, 'trunk');
          const trunkFar = m.parts.trunkFar ? basePart(c, `${name}_trunkFar`, 'trunk') : trunkMid;
          // a palm's near crown: every leaflet, and its detailed stem (Quality.vegPalm; at 0 its cheaper crown and stem)
          const nearPalm = frond && !!m.nearFronds && !!mats.palmFronds;
          if (cards) {
            const canopy = nearPalm ? basePart(c, `${name}_canopy`, 'fronds') : frond ? (m.nearFronds ? crownMid : basePart(c, `${name}_canopy`, 'crown')) : basePart(c, `${name}_canopy`, 'canopy');
            const trunk = frond && m.nearFronds && !nearPalm ? trunkFar : trunkMid;
            const mc = add(canopy, ls[R_CARD], nearPalm ? mats.palmFronds! : frond ? mats.frond : mats.leafCard!, 'canopy');
            const mt = add(trunk, ls[R_CARD], frond && mats.palmBark ? mats.palmBark : mats.barkCard ?? mats.bark, 'trunk');
            this.looseParts[a] = [{ base: canopy, mat: mc.material as THREE.Material }, { base: trunk, mat: mt.material as THREE.Material }];
            this.triCard[a] = canopy.tris + trunk.tris;
            if (nearPalm) {
              // (and the cheaper crown and stem on the same rung, hidden: setPalmDetail switches between the two on one
              // page, for the measuring tools; they share the middle rung's vertex data, so this costs no GPU memory)
              mc.userData.palm = mt.userData.palm = 'near';
              const ac = add(crownMid, ls[R_CARD], mats.frond, 'canopyalt'), at2 = add(trunkFar, ls[R_CARD], mats.palmBark!, 'trunkalt');
              ac.userData.palm = at2.userData.palm = 'alt';
              this.triPalm[a] = [canopy.tris + trunk.tris, crownMid.tris + trunkFar.tris];
            }
          }
          const mcm = add(crownMid, ls[R_MID], frond ? mats.frond : leafy ? mats.leaf : mats.crown, 'crown');
          // (a palm's stem the same on the middle rung as on the near one, where the near one is drawn)
          const mtf = add(trunkFar, ls[R_MID], frond && mats.palmBark ? mats.palmBark : mats.bark, 'trunkfar');
          this.looseParts[a] ??= [{ base: crownMid, mat: mcm.material as THREE.Material }, { base: trunkFar, mat: mtf.material as THREE.Material }];
          add(crownFar, ls[R_FAR], frond ? mats.frond : leafy ? mats.leaf : mats.crown, 'crownfar');
          this.triMid[a] = crownMid.tris + trunkFar.tris;
          this.triFar[a] = crownFar.tris;
          if (capShadow) {
            // the shadow passes draw the far crown for every tree near the camera; the main pass draws none of it
            const list = ls[R_SHADOW];
            const sg = instanced(crownFar, list);
            const mesh = new THREE.Mesh(sg, proxyMat);
            mesh.name = `vegshadow_${name}`;
            mesh.frustumCulled = false;
            mesh.matrixAutoUpdate = false;
            mesh.customDepthMaterial = this.depthMat!;
            mesh.onBeforeShadow = () => { sg.instanceCount = list.count; };
            mesh.onAfterShadow = () => { sg.instanceCount = 0; };
            list.geos.length = 0;                      // (its count is set only inside the shadow pass)
            list.meshes.push(mesh);
            this.group.add(mesh);
          }
        }
        // the shrubs: each kind's near model on its near list, its far model on its far one, after the trees' lists (the
        // selector's order: wasm/accra-veg N_TREE_LIST + kind * 2 + rung). A draw is a few microseconds here: one a kind
        // costs less than one mesh of every far model whose vertices each far shrub would walk (measured, worklog)
        const sc = shrubModels?.container;
        for (let k = 0; k < N_SHRUB; k++) {
          for (const [r, cap] of [[0, capSN], [1, capSF]] as const) {
            const list = new List(at, cap, lf, lb);
            at += cap;
            this.lists.push(list);
            if (!sc || !cap) continue;
            const base = basePart(sc, `${SHRUB_KINDS[k]}_${r ? 'far' : 'near'}`, 'shrub');
            const mesh = new THREE.Mesh(instanced(base, list), mats.shrub!);
            mesh.name = `veg_shrub${r ? 'far' : ''}_${SHRUB_KINDS[k]}`;
            mesh.frustumCulled = false;
            mesh.matrixAutoUpdate = false;
            mesh.visible = false;
            list.meshes.push(mesh);
            this.group.add(mesh);
            bytes += base.bytes;
            if (k === SHRUB_BANANA && this.depthMat) {
              // (a banana stands where a tree would and casts a shadow as one: its far model in the shadow passes only,
              // from its own lists, its count set inside the pass)
              const sg = instanced(r ? base : basePart(sc, `${SHRUB_KINDS[k]}_far`, 'shrub'), list);
              list.geos.pop();
              const sm = new THREE.Mesh(sg, proxyMat);
              sm.name = `vegshadow_banana${r}`;
              sm.frustumCulled = false;
              sm.matrixAutoUpdate = false;
              sm.customDepthMaterial = this.depthMat;
              sm.onBeforeShadow = () => { sg.instanceCount = list.count; };
              sm.onAfterShadow = () => { sg.instanceCount = 0; };
              list.meshes.push(sm);
              this.group.add(sm);
            }
          }
        }
        memory.add('vegModels', bytes);
        warm.push(...Object.values(mats).filter((m): m is THREE.MeshStandardMaterial => !!m).map((m) => {
          const proto = this.group.children.find((ch) => (ch as THREE.Mesh).material === m) as THREE.Mesh;
          return new THREE.Mesh(proto.geometry, m);
        }));
        lap('lists and meshes');
      } else {
        // (no lists on this preset: the buffers that travel carry the camera out and the impostors' runs back)
        const pair = () => ({ f: new Float32Array(VEG_HEAD * 4), b: new Uint8Array(VEG_HEAD * 4) });
        this.cur = pair();
        this.spare = pair();
      }
      // ---- every program now, not on the frame the first tree appears (compiled for the buffer the scene is drawn
      // into), one a frame: three puts a program's source together on this thread
      const done: Promise<unknown>[] = [];
      for (const w of warm) {
        await frame();
        const g = new THREE.Group();
        g.add(w);
        const target = renderer.getRenderTarget();
        renderer.setRenderTarget(o.sceneTarget());
        done.push(renderer.compileAsync(g, o.camera, o.scene));
        renderer.setRenderTarget(target);
        lap('compile a program');
      }
      if (this.depthMat) {
        await frame();
        const proto = this.group.children.find((ch) => ch.name.startsWith('vegshadow_')) as THREE.Mesh;
        const dg = new THREE.Group();
        dg.add(new THREE.Mesh(proto.geometry, this.depthMat));
        done.push(renderer.compileAsync(dg, o.camera, new THREE.Scene()));
        lap('compile a program');
      }
      await Promise.all(done);
      o.scene.add(this.group, this.farGroup);
      // ---- and every program drawn once, on nothing. A compiled program is not yet the GPU's pipeline: that is made
      // at its first draw (233 ms for the leaf cards on Apple's GPU, the first time the bench flight came close enough
      // to a tree, at the same second of two flights). One record of zeros a list (a plant of no size, on no rung) and
      // four such vertices for the impostors, for a few frames, while the layer is not yet streaming
      const show = (n: number) => {
        for (const l of this.lists) {
          l.count = n;
          for (const g of l.geos) g.instanceCount = n;
          for (const m of l.meshes) m.visible = n > 0;
        }
      };
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('aInst', new THREE.BufferAttribute(new Float32Array(16), 4));
      wg.setAttribute('aPrm', new THREE.BufferAttribute(new Uint8Array(16), 4));
      wg.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
      wg.boundingSphere = FAR_SPHERE;
      const wm = new THREE.Mesh(wg, this.farMat);
      wm.frustumCulled = false;
      wm.layers.set(o.layer);
      this.farGroup.add(wm);
      show(1);
      for (let k = 0; k < 6; k++) await frame();
      show(0);
      this.farGroup.remove(wm);
      wg.dispose();
      this.ready = !this.failed;
    } catch (e) {
      console.error('vegetation', e);
      this.failed = true;
    }
  }

  /** The textures as the worker decoded them, put on the GPU a piece a frame. */
  private async textures(want: { leaf: boolean; leafN: boolean; bark: boolean; barkN: boolean; palm: boolean; shrub: boolean; aniso: number }, frame: () => Promise<void>): Promise<VegTextures> {
    const { renderer } = this.o, laps = this.loadMs;
    const timed = (name: string, f: () => void) => { const t = performance.now(); f(); laps[name] = +Math.max(laps[name] ?? 0, performance.now() - t).toFixed(2); };
    const aniso = Math.min(want.aniso || 4, renderer.capabilities.getMaxAnisotropy());
    let bytes = 0;
    const flat = async (name: string, srgb = false): Promise<THREE.Texture> => {
      const m = await this.got(name);
      let t: THREE.Texture, side: number;
      if (m.type === 'layers') {
        // pixels: one plain copy into WebGL
        t = new THREE.DataTexture(m.data, m.size, m.h ?? m.size, THREE.RGBAFormat);
        t.magFilter = THREE.LinearFilter;
        side = Math.sqrt(m.size * (m.h ?? m.size));
      } else {
        // (a bitmap, where the worker could not hand over pixels: its upload can wait on the GPU process)
        const bm = (m as Extract<VegAnswer, { type: 'bitmap' }>).bitmap;
        t = new THREE.Texture(bm);
        side = bm.width;
      }
      t.flipY = false;                                    // flipped while decoding
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.needsUpdate = true;
      await frame();
      timed('texture upload', () => renderer.initTexture(t));
      bytes += textureBytes(side, side);
      return t;
    };
    const array = async (name: string, srgb: boolean): Promise<{ value: THREE.Texture }> => {
      const m = await this.got(name) as Extract<VegAnswer, { type: 'layers' }>;
      const t = new THREE.DataArrayTexture(m.data, m.size, m.size, m.layers);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.anisotropy = aniso;
      // a layer a frame (the first makes the texture's storage)
      for (let l = 0; l < m.layers; l++) {
        t.addLayerUpdate(l);
        t.needsUpdate = true;
        await frame();
        timed('texture layer upload', () => renderer.initTexture(t));
      }
      bytes += textureBytes(m.size, m.size) * m.layers;
      return { value: t };
    };
    const leaf = want.leaf ? await flat('leaf') : null;
    const leafN = want.leafN ? await flat('leafN') : null;
    const bark = want.bark ? await array('bark', true) : null;
    const barkN = want.barkN ? await array('barkN', false) : null;
    const palm = want.palm ? {
      col: await flat('palmC', true), nrm: await flat('palmN'), royalC: await flat('royalC', true), royalN: await flat('royalN'),
      shaftC: await flat('shaftC', true), shaftN: await flat('shaftN'),
    } : null;
    // the shrubs' painted atlas (tools/veg/shrubtex.ts)
    const shrub = want.shrub ? { col: await array('shrubC', true), nrm: await array('shrubN', false) } : null;
    return { leaf, leafN, bark, barkN, palm, shrub, bytes };
  }

  /** Draw or hide all of it, and stop or resume its work each frame: the measuring tools' on and off on one page
   *  (what is loaded stays loaded) */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.group.visible = this.farGroup.visible = on;
    this.dirty = true;
  }

  /** The palms on the leaf-card rung with their near crowns and stems (every leaflet: Quality.vegPalm) or with their
   *  cheaper ones, on one page: the measuring tools' on and off (tools/veg/prof.mjs --toggle=palms) */
  /** The shrubs' models on or off on one page (tools/veg/prof.mjs --toggle=shrubs): off, every shrub is its impostor. */
  setShrubDetail(on: boolean): void {
    this.shrubOn = on;
    this.dirty = true;
  }

  setPalmDetail(on: boolean): void {
    this.palmNear = on;
    for (const l of this.lists) for (const m of l.meshes) { const pk = m.userData.palm; if (pk !== undefined) m.visible = l.count > 0 && (pk === 'near') === on; }
  }

  /** Time `n` selections in the worker at the camera's pose (ms: least, median, 99th percentile, longest), for the
   *  measuring tools */
  benchSelect(n = 200): Promise<{ min: number; p50: number; p99: number; max: number; visited: number } | null> {
    if (!this.worker) return Promise.resolve(null);
    return new Promise((resolve) => {
      const go = () => {
        if (!this.spare) { setTimeout(go, 10); return; }
        this.benchDone = resolve;
        this.request(this.o.camera, this.lastF || 900, n);
      };
      go();
    });
  }

  setSeason(dry: number): void { (this.common.uVegSeason.value as THREE.Vector2).x = Math.max(0, Math.min(1, dry)); }

  /** A tree struck by a vehicle (the game: src/game/game.ts): where it stands (world x, z), the way it was pushed and how
   *  hard (0 .. 1). It sways and settles in a few seconds, its crown's leaves fluttering (VERT_PARS); the last four
   *  struck at once. Nothing a frame: a few uniforms set here, and the shaders' loop over them stops when they have. */
  shake(x: number, z: number, dx: number, dz: number, s: number): void {
    const k = this.hitAt, c = this.common;
    (c.uVegHitP.value as THREE.Vector4[])[k].set(x, z, this.time, s);
    (c.uVegHitD.value as THREE.Vector2[])[k].set(dx, dz);
    this.hitAt = (k + 1) % HITS;
    c.uVegHits.value = Math.min(HITS, (c.uVegHits.value as number) + 1);
    this.hitUntil = this.time + 5;
  }

  /** A tree knocked down (the game): not drawn where it stood (world x, z) from now on, on any rung; the last 32. */
  gone(x: number, z: number): void {
    const c = this.common, list = c.uVegGone.value as THREE.Vector2[];
    list[this.goneAt].set(x, z);
    this.goneAt = (this.goneAt + 1) % GONE;
    const n = c.uVegGoneN.value = Math.min(GONE, (c.uVegGoneN.value as number) + 1);
    const b = c.uVegGoneBox.value as THREE.Vector4;
    b.set(Infinity, Infinity, -Infinity, -Infinity);
    for (let i = 0; i < n; i++) b.set(Math.min(b.x, list[i].x - 1), Math.min(b.y, list[i].y - 1), Math.max(b.z, list[i].x + 1), Math.max(b.w, list[i].y + 1));
  }

  /**
   * A knocked-down tree's copy, drawn where its body is (src/game/draw.ts drawLoose): `look` its second byte (species,
   * tone, height class: the model), `cap` how many at once. Its parts are the near rung's (else the middle's), with the
   * same materials and programs and their own small instance buffers: the place and scale (aInst, its rung the always
   * drawn one + 4), the look (aPrm: its third and fourth bytes from the loose record) and the turn (aRot). Null before
   * the models are in.
   */
  debris(look: number, cap: number): THREE.Object3D | null {
    const parts = this.looseParts[VEG_ARCH[look & 7] ?? 0];
    if (!parts) return null;
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    const prm = new THREE.InstancedBufferAttribute(new Uint8Array(cap * 4), 4);
    const rot = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [inst, prm, rot]) a.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.Group(), geos: THREE.InstancedBufferGeometry[] = [];
    for (const p of parts) {
      const geo = new THREE.InstancedBufferGeometry();
      for (const k in p.base.attrs) geo.setAttribute(k, p.base.attrs[k]);
      geo.setIndex(p.base.index);
      geo.setAttribute('aInst', inst);
      geo.setAttribute('aPrm', prm);
      geo.setAttribute('aRot', rot);
      geo.instanceCount = 0;
      geo.boundingSphere = FAR_SPHERE;
      const m = new THREE.Mesh(geo, p.mat);
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      // (a shadow caster in the nearest cascades with the trees' own depth program, as the lists' shadow meshes are:
      // src/render/lighting casts by this name)
      m.name = 'vegshadow_loose';
      if (this.depthMat) m.customDepthMaterial = this.depthMat;
      geos.push(geo);
      g.add(m);
    }
    g.matrixAutoUpdate = false;
    const fa = inst.array as Float32Array, ba = prm.array as Uint8Array, ra = rot.array as Float32Array;
    g.userData.place = (k: number, at: THREE.Vector3, qq: THREE.Quaternion, rec: Float32Array, o: number) => {
      // (the loose record: its scale at 8, its look's third and fourth bytes as one number at 11)
      fa[k * 4] = at.x; fa[k * 4 + 1] = at.y; fa[k * 4 + 2] = at.z; fa[k * 4 + 3] = Math.min(3.99, rec[o + 8]) + 4 * (3 + 4);
      const more = rec[o + 11];
      ba[k * 4] = 0; ba[k * 4 + 1] = look; ba[k * 4 + 2] = more & 255; ba[k * 4 + 3] = (more >> 8) & 255;
      ra[k * 4] = qq.x; ra[k * 4 + 1] = qq.y; ra[k * 4 + 2] = qq.z; ra[k * 4 + 3] = qq.w;
    };
    g.userData.count = (n: number) => {
      for (const geo of geos) geo.instanceCount = n;
      if (n) inst.needsUpdate = prm.needsUpdate = rot.needsUpdate = true;
    };
    return g;
  }

  /** Every frame, before the render: the light, the time and the size of a pixel for the shaders, and a word to the
   *  worker when the camera has moved or turned enough. `agl`: the camera's height above the ground (m). */
  update(camera: THREE.PerspectiveCamera, agl: number, dt: number): void {
    if (!this.ready || !this.enabled) return;
    const t0 = performance.now(), mm = this.mm;
    const { o } = this, { q } = o;
    this.time += dt;
    // (the trees struck have settled: the shaders' loop over them stops)
    if (this.hitUntil >= 0 && this.time > this.hitUntil) { this.common.uVegHits.value = 0; this.hitUntil = -1; }
    // the light, for the impostors and the leaves' sky light
    const sun = o.sun(), hemi = o.hemi, env = o.env();
    const sunI = sun.intensity / Math.PI;
    (this.lightU.uVegSunDir.value as THREE.Vector3).copy(sun.position).normalize();
    (this.lightU.uVegSun.value as THREE.Vector3).set(sun.color.r * sunI, sun.color.g * sunI, sun.color.b * sunI);
    const hI = hemi.intensity / Math.PI;
    (this.lightU.uVegSkyC.value as THREE.Vector3).set(hemi.color.r * hI, hemi.color.g * hI, hemi.color.b * hI);
    (this.lightU.uVegGroundC.value as THREE.Vector3).set(hemi.groundColor.r * hI, hemi.groundColor.g * hI, hemi.groundColor.b * hI);
    const e = this.tmpC.copy(o.horizon.value).lerp(o.top.value, 0.35);
    (this.lightU.uVegEnv.value as THREE.Vector3).set(e.r * env, e.g * env, e.b * env);
    this.common.uVegSky.value = Math.min(1.6, sunI * 0.36);
    o.renderer.getDrawingBufferSize(this.size);
    const F = this.size.y / (2 * Math.tan((camera.fov * Math.PI) / 360));
    (this.common.uVegLod.value as THREE.Vector4).set(F, BAND, this.time, q.vegWind ? 1 : 0);
    // the radius kept at this height (src/veg/layer.ts), eased so the edge does not jump as the camera climbs
    const edge = this.common.uVegEdge as { value: number };
    edge.value += (Math.max(vegRadiusAt(q, agl), 1) - edge.value) * Math.min(1, dt * 3);
    // ask again when the camera has gone far enough for a plant to change rung or come into view: a share of the
    // distance to the nearest plants (which is at least the height above them), or a turn of a few degrees; or when
    // the radius has grown by a twentieth since
    const moved = camera.position.distanceTo(this.lastPos), turned = camera.quaternion.angleTo(this.lastQuat);
    if (this.dirty || this.again || moved > Math.max(0.8, 0.04 * (agl - 15)) || turned > 0.08 || F !== this.lastF || Math.abs(edge.value - this.reqEdge) > 0.05 * this.reqEdge + 1) {
      this.request(camera, F);
    }
    mm.frame += performance.now() - t0; mm.frames++;
  }

  /** Ask the worker for the lists and the impostors' runs at this camera: the camera goes in the head of the free
   *  pair of buffers. One request at a time: while one is out, the next waits for it. */
  private request(camera: THREE.PerspectiveCamera, F: number, runs = 0): void {
    const sp = this.spare;
    if (!sp) { this.again = true; return; }
    const t0 = performance.now();
    const q = this.o.q, P = sp.f;
    this.dirty = this.again = false;
    this.lastPos.copy(camera.position);
    this.lastQuat.copy(camera.quaternion);
    this.lastF = F;
    // the lists' origin: near the camera, so the GPU works in small numbers; moved in 64 m steps
    const ox = this.reqOx = Math.round(camera.position.x / 64) * 64, oz = this.reqOz = Math.round(camera.position.z / 64) * 64;
    // (the view matrix as the camera stands now: the renderer brings it up to date only when it draws, and after a
    // jump last frame's frustum would cull everything round the new place until the camera next moved)
    camera.updateMatrixWorld();
    const w = this.wide;
    w.fov = Math.min(camera.fov + WIDE, 150); w.aspect = camera.aspect; w.near = camera.near; w.far = camera.far;
    w.updateProjectionMatrix();
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(w.projectionMatrix, camera.matrixWorldInverse));
    P[0] = camera.position.x; P[1] = camera.position.y; P[2] = camera.position.z; P[3] = F;
    P[4] = q.vegCardPx; P[5] = q.vegCrownPx * 2.6; P[6] = q.vegCrownPx; P[7] = BAND; P[8] = KEEP;
    P[9] = q.vegCardMax; P[10] = q.vegCrownMax / 3; P[11] = q.vegCrownMax;
    const shadowCap = this.lists.length ? this.lists[R_SHADOW].cap : 0;
    P[12] = shadowCap ? q.vegShadowR : 0; P[13] = shadowCap;
    P[14] = ox; P[15] = oz;
    for (let k = 0; k < 6; k++) {
      const pl = this.frustum.planes[k];
      P[16 + k * 4] = pl.normal.x; P[17 + k * 4] = pl.normal.y; P[18 + k * 4] = pl.normal.z; P[19 + k * 4] = pl.constant;
    }
    // the impostors: within the radius in force, over the height on screen where they vanish
    this.reqEdge = (this.common.uVegEdge as { value: number }).value;
    P[40] = this.reqEdge; P[41] = q.vegMinPx;
    // the shrubs' ladder (no lists on this preset: none, and every shrub is its impostor)
    const sn = this.shrubOn ? this.lists[N_TREE_LIST]?.cap ?? 0 : 0, sf = this.shrubOn ? this.lists[N_TREE_LIST + 1]?.cap ?? 0 : 0;
    P[42] = sn ? q.shrubPx : 0; P[43] = sf ? q.shrubFarPx : 0; P[44] = sn ? q.shrubMax : 0; P[45] = sf ? q.shrubFarMax : 0;
    this.spare = null;
    this.away = sp;
    const msg = this.selMsg, move = this.selMove;
    msg.id++; msg.f = sp.f; msg.b = sp.b; msg.runs = runs;
    move[0] = sp.f.buffer; move[1] = sp.b.buffer;
    this.worker!.postMessage(msg, move);
    this.mm.request += performance.now() - t0; this.mm.requests++;
  }

  /** The worker's answer. Its buffers become the lists' vertex data as they are (the ranges that hold records go to
   *  the GPU at the next draw), and the pair that was drawn until now is free for the next request. */
  private onLists(m: Extract<VegAnswer, { type: 'lists' }>): void {
    const t0 = performance.now();
    const f = m.f, st = this.st, got = this.away;
    if (!got) return;
    got.f = f; got.b = m.b;
    this.away = null;
    this.spare = this.cur;
    this.cur = got;
    const ms = f[VEG_H.ms];
    st.selects++; st.selectMs += (ms - st.selectMs) * 0.1; st.selectMsMax = Math.max(st.selectMsMax, ms); st.visited = f[VEG_H.visited];
    st.impostors = f[VEG_H.plants];
    if (f[VEG_H.bench] >= 0 && this.benchDone) {
      this.benchDone({ min: f[VEG_H.bench], p50: f[VEG_H.bench + 1], p99: f[VEG_H.bench + 2], max: f[VEG_H.bench + 3], visited: st.visited });
      this.benchDone = null;
    }
    // (the origin is the one this answer was made for: requests go one at a time)
    const ox = this.reqOx, oz = this.reqOz;
    if (ox !== this.group.position.x || oz !== this.group.position.z) {
      this.group.position.set(ox, 0, oz);
      this.group.updateMatrix();
      this.group.updateMatrixWorld(true);
    }
    st.card = st.mid = st.far = st.shadow = st.shrubNear = st.shrubFar = st.tris = 0;
    const lf = this.listF, lb = this.listB;
    if (lf && lb) {
      lf.array = f; lb.array = m.b;
      const rf = lf.updateRanges, rb = lb.updateRanges;
      rf.length = rb.length = 0;
      for (let l = 0; l < this.lists.length; l++) {
        const list = this.lists[l], a = l >> 2, r = l & 3;
        const n = list.count = Math.min(f[l], list.cap);
        if (n) {
          list.rf.count = list.rb.count = n * 4;
          rf.push(list.rf); rb.push(list.rb);
        }
        for (let k = 0; k < list.geos.length; k++) list.geos[k].instanceCount = n;
        for (let k = 0; k < list.meshes.length; k++) { const m = list.meshes[k], pk = m.userData.palm; m.visible = n > 0 && (pk === undefined || (pk === 'near') === this.palmNear); }
        if (l >= N_TREE_LIST) {
          const k = (l - N_TREE_LIST) >> 1, info = SHRUB_MODEL_INFO[k];
          if ((l - N_TREE_LIST) & 1) { st.shrubFar += n; st.tris += n * info.farTris; } else { st.shrubNear += n; st.tris += n * info.nearTris; }
        } else if (r === R_CARD) { st.card += n; st.tris += n * (this.triPalm[a] ? this.triPalm[a]![this.palmNear ? 0 : 1] : (this.triCard[a] ?? 0)); }
        else if (r === R_MID) { st.mid += n; st.tris += n * (this.triMid[a] ?? 0); }
        else if (r === R_FAR) { st.far += n; st.tris += n * (this.triFar[a] ?? 0); }
        else st.shadow += n;
      }
      if (rf.length) { lf.needsUpdate = true; lb.needsUpdate = true; }
    }
    // the impostors: each block's runs in view
    const blocks = this.blocks;
    for (let i = 0; i < blocks.length; i++) { const blk = blocks[i]; if (blk) blk.n = blk.rest = 0; }
    const runs = st.runs = f[VEG_H.runs];
    for (let k = 0; k < runs; k++) {
      const o = VEG_H.run0 + k * 3, blk = blocks[f[o]];
      if (!blk || blk.n >= BLOCK_RUNS) continue;
      blk.starts[blk.n] = f[o + 1]; blk.counts[blk.n] = f[o + 2];
      if (blk.n > 0) blk.rest += f[o + 2] / 3;
      blk.n++;
    }
    for (let i = 0; i < blocks.length; i++) {
      const blk = blocks[i];
      if (!blk) continue;
      blk.mesh.visible = blk.n > 0;
      if (blk.n) blk.geo.setDrawRange(blk.starts[0] / 2, blk.counts[0]);
    }
    // the thresholds in force go to the shaders, which fade by them
    const T = (k: number) => Math.min(f[VEG_H.thr + k], 1e9);
    this.rung[R_CARD].set(T(0), 1e9);
    this.rung[R_MID].set(T(1), T(0));
    this.rung[R_FAR].set(T(2), T(1));
    this.farRung.set(this.o.q.vegMinPx, T(2));
    const TS = (k: number) => Math.min(f[VEG_H.shrubThr + k], 1e9);
    this.shrubRung[0].set(TS(0), 1e9);
    this.shrubRung[1].set(TS(1), TS(0));
    this.shrubFarRung.set(this.o.q.vegMinPx, TS(1));
    const took = performance.now() - t0;
    st.applyMs += (took - st.applyMs) * 0.1; st.applyMsMax = Math.max(st.applyMsMax, took);
    const mm = this.mm;
    mm.answer += took; mm.answers++; if (took > mm.answerMax) mm.answerMax = took;
  }

  resetMain(): void { const m = this.mm; m.frames = m.frame = m.requests = m.request = m.answers = m.answer = m.answerMax = m.chunks = m.chunk = 0; }

  stats(): Record<string, unknown> {
    const s = this.st, mm = this.mm;
    return { ready: this.ready, chunks: s.chunks, plants: s.impostors, cards: s.card, mid: s.mid, far: s.far, shadow: s.shadow, shrubNear: s.shrubNear, shrubFar: s.shrubFar, listTris: s.tris,
      // (impostors: blocks of vertices in use, and the runs of them drawn)
      blocks: s.blocks, runs: s.runs,
      selects: s.selects, selectMs: +s.selectMs.toFixed(3), selectMsMax: +s.selectMsMax.toFixed(3), visited: s.visited,
      // (selectMs: in the worker; applyMs: the main thread's part of an answer)
      applyMs: +s.applyMs.toFixed(3), applyMsMax: +s.applyMsMax.toFixed(3),
      main: { frame: mm.frame / Math.max(1, mm.frames), request: mm.request / Math.max(1, mm.requests), answer: mm.answer / Math.max(1, mm.answers),
        answerMax: mm.answerMax, answersPerFrame: mm.answers / Math.max(1, mm.frames), chunk: mm.chunk / Math.max(1, mm.chunks) },
      load: this.loadMs,
      thresholds: [this.rung[0].x, this.rung[1].x, this.rung[2].x].map((v) => (v >= 1e9 ? null : +v.toFixed(1))) };
  }
}

/** the palms' textures (tools/veg/palmpatch.mjs) */
interface PalmTex { col: THREE.Texture; nrm: THREE.Texture; royalC: THREE.Texture; royalN: THREE.Texture; shaftC: THREE.Texture; shaftN: THREE.Texture }
interface VegTextures {
  leaf: THREE.Texture | null; leafN: THREE.Texture | null;
  bark: { value: THREE.Texture } | null; barkN: { value: THREE.Texture } | null;
  /** the palms': the coconut palm's bark, the royal palm's trunk and its crownshaft, colour and normals each */
  palm: PalmTex | null;
  /** the shrubs' atlas: colour (alpha the outline), and relief / gloss / tint flag */
  shrub: { col: { value: THREE.Texture }; nrm: { value: THREE.Texture } } | null;
  bytes: number;
}
