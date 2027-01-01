// Road materials (M4). Solid road geometry samples three KTX2 texture arrays (albedo, normal, AO/roughness; one layer
// per surface material) with world-space UVs: top projection for roads and sidewalks, side projection for kerbs, walls
// and drains. No scan is read plainly: each place of the world reads it shifted its own way (src/render/antiTile.ts).
// UVs are taken relative to a floating origin near the camera (uOrigin) plus per-layer fract() offsets computed in
// double precision, so textures stay crisp 20 km from the frame origin where float32 world UVs would swim.
// Decals (markings, ruts, edge dust, patches, potholes, stains) are procedural and alpha-blended over the surface.
// Open drains cut the terrain with the stencil buffer: the mask writes 1, terrain and road surfaces skip those pixels.
import * as THREE from 'three';
import { stencilCut } from './stencilCut';
import { loadKtx2 } from './ktx2';
import { grainTexture, NOISE_CELLS, wearNoiseTexture } from './wearNoise';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms, wetPatch } from './materials';
import { GRASS_CANOPY_GLSL, GRASS_GLSL, TURF_MASK_GLSL, grassCanopyLight, grassDry, grassWind, turfMask } from './grassGlsl';
import { CONC_WEATHER_GLSL, GROUND_PARS } from './groundGlsl';
import { crackUniforms } from './roadCracks';
import { CN, CRACK_NET_GLSL, crackNetUniforms, type CrackNetUniforms } from './crackNet';
import { ANTI_TILE_GLSL, AT_CELL } from './antiTile';
import { BEADS, retroPatch } from './retro';
import { FADE_GLSL, fadeUniform } from './fade';
import { STONE_GLSL, STONE_KINDS, type StoneLook } from '../surface/stone';
import { CANOPY_GLSL, type CanopyAtlas } from './canopyAtlas';
import { GRATE_L, GRATE_W } from '../gen/roadKinds';

/** texture-array layers, mirrored in pipeline/accra_pipeline/textures.py LAYERS and src/gen/roads.ts L */
export const ROAD_LAYERS = ['asphalt', 'asphalt_worn', 'asphalt_light', 'concrete', 'concrete_old', 'pavers', 'laterite', 'gravel', 'concrete_clean', 'laterite_rough', 'ballast'];
/** metres per texture repeat (the earth and gravel scans at about their own size: Poly Haven's are 1.5 to 2 m) */
const TILE = [2.2, 3.0, 4.0, 2.5, 2.2, 1.7, 2.0, 2.0, 3.2, 2.2, 2.0];
/** flat colours (sRGB) until the textures arrive: the textures' mean colours */
const FLAT = [0x413d37, 0x5e5d58, 0x76736f, 0x8a8172, 0x60564a, 0x939089, 0x8e5840, 0x807a73, 0xc4c4c2, 0x9a5a3a, 0x7a7772];
/** albedo multiplier per layer: tones the CC0 scans towards the reference pass (laterite less saturated; old concrete,
 *  Concrete044D since 5 Dec 2026, to the dusty brown-grey of the cracked scan it replaced; the ballast a little warm) */
const TINT = [0xffffff, 0xffffff, 0xb4b0aa, 0xffffff, 0xf0e0cf, 0xdcdcdc, 0xffffff, 0xe0dcd8, 0xffffff, 0xffffff, 0xfff6ed];
/** and a gain over a scan darker than the surface it stands for (linear): brushed concrete, the damp red laterite, the
 *  ballast (Kobina, 10 Dec 2026: "the ballast look darker than it should"; gravel_stones averages sRGB 79 78 76, Accra's
 *  in daylight photos 121 115 111 to 140 137 133: docs/research/railways/01-track.md; 2.5 and the tint give 122 119 114) */
const GAIN = [1, 1, 1, 1.7, 1.15, 1, 2.1, 1, 1, 1.35, 2.5];
const NL = TILE.length;
/** the relief of earth and gravel close up (Quality.dirtRelief): metres from the scan's lowest to its highest point,
 *  per layer (0: none) */
const RELIEF_M = [0, 0, 0, 0, 0, 0, 0.035, 0.03, 0, 0.09, 0.03];
/** laterite keeps the scan's detail, its colour pulled to the dry-season street's dusty orange-tan (the road shader and
 *  the decals that lay the road's earth over its edges take the same) */
const LAT_PULL = (v: string): string => `mix(${v}, dot(${v}, vec3(0.2126, 0.7152, 0.0722)) * vec3(1.38, 0.98, 0.66), 0.55)`;
/** the terrain's grass: its ground-texture layer and metres a repeat (src/render/terrain.ts GROUND_LAYERS, GTILE) */
const GRASS_LAYER = 2, GRASS_TILE = 2.6;

export interface RoadUniforms extends CrackNetUniforms {
  uAlbedo: { value: THREE.Texture | null };
  uNormal: { value: THREE.Texture | null };
  uOrm: { value: THREE.Texture | null };
  uTex: { value: number };
  uOrigin: { value: THREE.Vector3 };
  uOff: { value: THREE.Vector3[] };      // per layer: fract(Ox / tile), fract(Oz / tile), fract(-Oz / tile)
  uTile: { value: number[] };
  uFlat: { value: THREE.Color[] };
  uTint: { value: THREE.Color[] };
  /** seconds, for the heat shimmer */
  uTime: { value: number };
  /** 0..1 strength of the hot-asphalt mirage (daytime) */
  uHeat: { value: number };
  /** road wear's lookups (wearNoise.ts): smooth noise and the exposed aggregate; null when Quality.roadWear is off */
  uWearNoise: { value: THREE.Texture | null };
  /** how far each kind of detail reaches (src/render/fade.ts: one array, shared with the ground) */
  uFade: typeof fadeUniform;
  uGrainTex: { value: THREE.Texture | null };
  /** the terrain's ground textures (albedo, normal arrays: setRoadGrass), for the roads' grass; 1 once they are in */
  uGrAlb: { value: THREE.Texture | null };
  uGrNrm: { value: THREE.Texture | null };
  uGrOn: { value: number };
  /** the look painted in the editor (src/render/groundLook.ts), as the terrain has it (terrain.ts uLook) */
  uLook: { value: THREE.Texture | null };
  uLookR: { value: THREE.Vector4 };
  uLookOn: { value: number };
  /** the grass layer's origin terms, as uOff is the roads' */
  uGrOff: { value: THREE.Vector3 };
  /** the relief of earth and gravel (Quality.dirtRelief): metres from the camera at which it has faded out */
  uReliefFar: { value: number };
  /** a railway's ballast (Quality.ballast): the metres by which its depth has faded out, and that depth (m) */
  uBalast: { value: THREE.Vector2 };
  /** where roads have cracked and how (CRACK_SITE; src/render/roadCracks.ts, the editor's Road cracks row) */
  uCrackSite: { value: THREE.Vector4 };
  uCrackLook: { value: THREE.Vector4 };
  uCrackHole: { value: number };
  /** where the game's trees stand (src/render/canopyAtlas.ts: setRoadCanopy), read where the roads' fallen leaves
   *  may lie: only under them */
  uCan: { value: THREE.Texture | null };
  uCanQ: { value: THREE.Vector4 };
}

/** the roads' fallen leaves lie under the trees the vegetation's worker puts in `atlas` (the texture is replaced when
 *  it grows: read through the uniform whenever the materials compiled) */
export function setRoadCanopy(u: RoadUniforms, atlas: CanopyAtlas): void {
  Object.defineProperty(u.uCan, 'value', { get: () => atlas.texture, configurable: true });
  u.uCanQ.value = atlas.q;
}

/** `wear`: Quality.roadWear; its lookup textures are made only when it is on (WEAR_TEX_BYTES of GPU memory). `ground`:
 *  Quality.groundDetail, whose painted look reads the smooth noise too (NOISE_TEX_BYTES when road wear is off)
 *  `crack`: Quality.crackNet, the crack networks' texture (crackNet.ts; filled in after the city is flyable) */
export function createRoadUniforms(wear = 0, ground = 0, crack = 0): RoadUniforms {
  return {
    uWearNoise: { value: wear > 0 || ground > 0 ? wearNoiseTexture() : null }, uFade: fadeUniform, uGrainTex: { value: wear > 0 ? grainTexture() : null },
    uAlbedo: { value: null }, uNormal: { value: null }, uOrm: { value: null }, uTex: { value: 0 },
    uOrigin: { value: new THREE.Vector3() },
    uOff: { value: TILE.map(() => new THREE.Vector3()) },
    uTile: { value: TILE.slice() },
    uFlat: { value: FLAT.map((c) => new THREE.Color(c)) },
    uTint: { value: TINT.map((c, k) => new THREE.Color(c).multiplyScalar(GAIN[k])) },
    uTime: { value: 0 },
    uHeat: { value: 1 },
    uGrAlb: { value: null }, uGrNrm: { value: null }, uGrOn: { value: 0 }, uGrOff: { value: new THREE.Vector3() },
    uReliefFar: { value: 30 }, uBalast: { value: new THREE.Vector2(12, 0.035) },
    ...crackUniforms(), ...crackNetUniforms(crack),
    uLook: { value: null }, uLookR: { value: new THREE.Vector4(0, 0, 1, 1) }, uLookOn: { value: 0 },
    uCan: { value: null }, uCanQ: { value: new THREE.Vector4(0, 0, 500, 1) },
  };
}

/** the terrain's ground textures, once they are in: the roads' grass (planted medians, the drawn roads' verges and
 *  islands) is the terrain's (Quality.grass) */
export function setRoadGrass(u: RoadUniforms, albedo: THREE.Texture, normal: THREE.Texture): void {
  u.uGrAlb.value = albedo; u.uGrNrm.value = normal; u.uGrOn.value = 1;
}

const fract = (x: number) => x - Math.floor(x);

/** Move the floating UV origin near the camera (call every frame; cheap unless the origin changes). */
export function updateRoadOrigin(u: RoadUniforms, camera: THREE.Camera): void {
  const ox = Math.round(camera.position.x / 512) * 512, oz = Math.round(camera.position.z / 512) * 512;
  const o = u.uOrigin.value;
  if (o.x === ox && o.z === oz) return;
  o.set(ox, 0, oz);
  // top projection uv = (x, -z) / tile
  for (let k = 0; k < TILE.length; k++) {
    const t = u.uTile.value[k], ux = ox / t, uy = -oz / t;
    u.uOff.value[k].set(fract(ux), fract(oz / t), fract(uy));
  }
  { const t = GRASS_TILE, ux = ox / t, uy = -oz / t;
    u.uGrOff.value.set(fract(ux), fract(oz / t), fract(uy)); }
}

/** a StoneLook as the shader's StSurf */
function stSurf(k: StoneLook): string {
  const f = (v: number) => v.toFixed(3);
  return `StSurf(${f(k.kind)}, ${f(k.shape)}, ${f(k.size)}, ${f(k.depth)}, ${f(k.joint)}, ${f(k.mortar)}, ${f(k.round)})`;
}

/** grouted riprap's stones about a point (in stone units): the offset from the nearest stone's middle, its hash, and
 *  how high the face is there (0 in the grout, 1 on a stone's crown) */
const RIPRAP_GLSL = /* glsl */ `
  vec4 rrStone(vec2 p0) {
    // (the point warped a little first: the stones' edges wander, not the straight lines between their middles)
    vec2 p = p0 + (vec2(rnoise(p0 * 1.9 + 3.1), rnoise(p0 * 1.9 + 11.7)) - 0.5) * 0.34;
    vec2 si = floor(p), sf = fract(p), near = vec2(0.0), sid = si;
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = g + 0.12 + 0.76 * vec2(rhash(si + g), rhash(si + g + 17.31));
      float d = length(o - sf);
      if (d < d1) { d2 = d1; d1 = d; sid = si + g; near = o; } else if (d < d2) d2 = d;
    }
    // (the grout wider here and there; each stone a pillow: its crown flat, rounding down to the grout)
    float gw = 0.03 + 0.04 * rnoise(p0 * 0.7 + 5.0);
    float h = sqrt(smoothstep(gw, gw + 0.2, (d2 - d1) * 0.5));
    return vec4(sf - near, rhash(sid + 5.3), h);
  }`;

/** Fallen leaves on the roads (Quality.groundDetail 2; Kobina, 5 Dec 2026: "they look like they're part of the road
 *  as the road texture is visible through them and they appear even in places with not trees and flat not piling and
 *  depth"). Only under the game's own trees: the canopy the vegetation's worker lays from the plants it holds
 *  (src/render/canopyAtlas.ts: a crown and a metre or so past it, about 4 m a texel), so a leaf lies only where a
 *  tree you can see stands over it. Heaped: the heap is a height (up to 7 cm where most leaves lie, lumpy over half a
 *  metre); its body is the ground's leaf-litter scan read where the eye's ray meets its top, its edge ragged along the
 *  scan's own leaves; loose leaves lie on it and round it, each with its shade round its edge, and a few stand proud of
 *  it, each read where the ray crosses its height, so the heap stands off the road and its leaves slide over each other
 *  as the eye moves; its slopes lit by the sun, its hollows in its own shade. Opaque: what it covers of the road is
 *  gone, colour, relief and shine (the caller's leafCov). The loose leaves close up only; the heap's body, the scan,
 *  as far as fade.ts's `leaves` keeps it. Cost: five fetches of the canopy where the rules put leaves (a strip along
 *  the edges), then the scan's one to three fetches where leaves lie, and close up a few hashes a lattice (four). */
const ROAD_LEAVES = /* glsl */ `
  ${CANOPY_GLSL}
  // one lattice of leaves (groundGlsl.ts leafCell) over what lies under it: colour and slope premultiplied, cover
  void leafOver(vec2 q, float d, float px, int salt, float sh, inout vec3 pc, inout vec2 pg, inout float cov){
    vec3 t = vec3(0.0); vec2 tg = vec2(0.0); float ao = 0.0;
    float a = leafCell(q, d, px, salt, t, tg, ao);
    // (first its shade round its edge on what it lies on: a leaf lying on the road, not printed into it)
    ao *= 0.45; pc *= 1.0 - ao; pg *= 1.0 - ao; cov = cov * (1.0 - ao) + ao;
    pc = pc * (1.0 - a) + t * sh; pg = pg * (1.0 - a) + tg; cov = cov * (1.0 - a) + a;
  }
  // a heap where dens (0..1) of the leaves lie, at p (as wxz); px metres a pixel, farK how much of its far look is
  // left (fade.ts), V to the eye, dPx and dPy the map's metres over the screen. c its colour, g its slope (on the
  // map's axes, as grain); returns how much of the road it hides
  float leafPile(vec2 p, float dens, float px, float farK, vec3 V, vec2 dPx, vec2 dPy, inout vec3 c, inout vec2 g){
    // the loose leaves close up only (under a pixel past a couple of centimetres); the heap's body as far as its fade
    // keeps it (farK), read from the scan at every distance: a flat colour in its place read as spilt mud from 10 m on
    float nK = 1.0 - smoothstep(0.012, 0.03, px), mK = max(nK, farK);
    if (mK <= 0.0) return 0.0;
    // its height (m): lumps half a metre and a hand across where the leaves lie thickest, up to 7 cm
    float hn = gvn(p * 1.9, 71) * 0.6 + gvn(p * 5.3, 73) * 0.4;
    float H = 0.07 * smoothstep(0.1, 0.45, dens) * smoothstep(0.15, 0.6, hn);
    float deep = smoothstep(0.0, 0.025, H);
    vec3 pc = vec3(0.0); vec2 pg = vec2(0.0); float cov = 0.0;
    vec3 lm = vec3(0.16, 0.1, 0.05);
    #if GRASS > 0
    if (uGrOn > 0.5) lm = textureLod(uGrAlb, vec3(0.5, 0.5, 3.0), 12.0).rgb;
    #endif
    // the leaf-litter scan where the ray meets the heap's top (close up: further off the shift is under a pixel): the
    // heap's body, and the grain inside every leaf
    vec2 par = V.xz / max(V.y, 0.3) * nK;
    vec2 s = par * H;
    vec3 mc = lm; float ml = 0.0;
    #if GRASS > 0
    if (uGrOn > 0.5) {
      vec2 luv = (vec2(vRel.x, -vRel.z) + vec2(s.x, -s.y)) * 0.5 + fract(vec2(uOrigin.x, -uOrigin.z) * 0.5);
      AtS lat = roadAt(luv, vec2(p.x + s.x, -p.y - s.y) * 0.5);
      AT_ALBM(mc, lat, uGrAlb, 3.0, dPx * vec2(0.5, -0.5), dPy * vec2(0.5, -0.5), lm);
      ml = dot(mc, vec3(0.2126, 0.7152, 0.0722)) / max(dot(lm, vec3(0.2126, 0.7152, 0.0722)), 0.02) - 1.0;
    }
    #endif
    // at its foot the road in its shade; then its body, whole leaves of the scan in or out at its edge (the light ones,
    // on top, holding on longest), never a film the road shows through: the edge as wide as the heap's own rise over a
    // pixel, not the scan's (whose speckle, a pixel to the next, made a band 10 to 20 cm wide where the heap was thin
    // half the road and half the leaves, 5 Dec 2026)
    float me = H + ml * 0.01, m = clamp((me - 0.008) / max(0.0004, 1.5 * fwidth(H) + 0.2 * fwidth(ml) * 0.01), 0.0, 1.0);
    cov = 0.3 * smoothstep(0.0, 0.008, H) * (1.0 - m);
    // its hollows in its own shade, its tops in the light, its slopes turned to the sun or from it (the rise drawn half
    // as steep again as it is, no steeper than one in two: steeper, its shaded sides went black as ink)
    pc = mc * 1.25 * mix(0.72, 1.05, smoothstep(0.008, 0.05, H)) * m; cov = cov * (1.0 - m) + m;
    vec2 gH = mapGrad(H * 1.5, dPx, dPy);
    float gl = length(gH);
    if (gl > 0.5) gH *= 0.5 / gl;
    pg = mapGrad(ml * 0.003, dPx, dPy) * m * nK;
    if (nK > 0.0) {
      // leaves on its top and round it, the scan's grain in them, then a few standing proud of it
      vec3 pc0 = pc; vec2 pg0 = pg; float cv0 = cov;
      vec2 qa = p + par * H;
      float da = mix(dens, 0.95, smoothstep(0.004, 0.015, H));
      float gr = clamp(1.0 + ml * 0.45, 0.65, 1.35), sa = mix(1.0, 0.9, deep) * gr;
      leafOver(qa, da, px, 11, sa, pc, pg, cov);
      leafOver(qa + vec2(0.12, 0.07), da, px, 23, sa, pc, pg, cov);
      if (deep > 0.0) {
        vec2 qb = p + par * (H + 0.015);
        leafOver(qb + vec2(0.05, 0.17), 0.8 * deep, px, 31, gr * 1.1, pc, pg, cov);
        leafOver(qb + vec2(0.17, 0.02), 0.8 * deep, px, 43, gr * 1.1, pc, pg, cov);
      }
      pc = mix(pc0, pc, nK); pg = mix(pg0, pg, nK); cov = mix(cv0, cov, nK);
    }
    pg += gH * cov;
    pc *= mK; pg *= mK; cov *= mK;
    if (cov <= 1e-4) return 0.0;
    c = pc / cov; g = pg / cov;
    return min(cov, 1.0);
  }`;

/** the road scans' anti-tiling (src/render/antiTile.ts): its noise at a point of the world, and a layer's places there.
 *  The road shader and the decals that lay a road's earth over its edges take the same, so they meet without a seam */
const ROAD_AT = /* glsl */ `
  ${ANTI_TILE_GLSL}
  // a road scan's cells at a point (src/render/antiTile.ts): uv its coordinate, wuv the world's in the same tiles and
  // axes (uv plus the floating origin's whole tiles)
  AtS roadAt(vec2 uv, vec2 wuv){ return atAt(atHex(wuv * ${(1 / AT_CELL).toFixed(4)}), uv, floor(wuv - uv + 0.5), true); }
  ${FADE_GLSL}
  // the mask that moves the fades' lines (src/render/fade.ts) at a point of the world (map metres): the wear noise's
  // where it is loaded, else the plain line
  #if ROAD_WEAR > 0 || GROUND_DETAIL > 0
  #define FADE_M(p) nz4((p) * 0.09, 53).g
  #else
  #define FADE_M(p) 0.5
  #endif`;

const NOISE = /* glsl */ `
  // rhash and rnoise are for coarse cells only: p * 456.21 runs out of float32 digits a few km from the origin, and
  // past about 18,000 cells the hash stops changing along that axis (fine cells then come out as long straight stripes)
  float rhash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float rnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rhash(i), rhash(i + vec2(1,0)), u.x), mix(rhash(i + vec2(0,1)), rhash(i + vec2(1,1)), u.x), u.y); }
  // fine cells: p from the floating origin, the cells repeating every n (128 m of them, so that the origin's 512 m
  // steps do not show and the hash keeps all its digits anywhere in the city)
  float rnoiseT(vec2 p, float n){ vec2 i = floor(p), f = p - i; vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rhash(mod(i, n)), rhash(mod(i + vec2(1,0), n)), u.x), mix(rhash(mod(i + vec2(0,1), n)), rhash(mod(i + vec2(1,1), n)), u.x), u.y); }
`;


/**
 * Road wear (Quality.roadWear): helpers shared by the surface and decal shaders. Smooth noise is one fetch from a small
 * repeating texture (src/render/wearNoise.ts: 64 cells a side, four independent noises in its channels), where it used
 * to be four integer hashes and an interpolation, twenty to thirty times a pixel. The shader then fetches only where a
 * feature can reach: a pixel away from every crack line, patch outline and pothole pays for the lane and dust lookups
 * (two or three fetches) and nothing else. `salt` moves the lookup to another part of the tile. The tile repeats
 * every 64 cells, and the floating origin moves in 512 m steps, so a world-space noise of f cycles a metre needs no
 * origin term as long as 8 f is whole (`wn`). `ih` is the integer hash, for the few values that belong to a whole cell
 * (a patch, a stretch, a pothole): it is exact however far from the origin.
 */
const WEAR_NOISE = /* glsl */ `
  uniform sampler2D uWearNoise;
  float ih(ivec2 c){ uvec2 u = uvec2(c); uint h = (u.x * 1664525u) ^ (u.y * 22695477u + 2654435769u);
    h ^= h >> 16u; h *= 2246822519u; h ^= h >> 13u; h *= 3266489917u; h ^= h >> 16u; return float(h & 65535u) / 65535.0; }
  vec4 nz4(vec2 p, int salt){ return textureLod(uWearNoise, (p + vec2(float(salt) * 7.31, float(salt) * 3.17)) * ${(1 / NOISE_CELLS).toFixed(6)}, 0.0); }
  float nz(vec2 p, int salt){ return nz4(p, salt).r; }
  float in1(float x, int salt){ return nz(vec2(x, 0.5), salt); }
  float in2(vec2 p, int salt){ return nz(p, salt); }
  float wn(vec2 rel, float f, int salt){ return nz(rel * f, salt); }
  // coverage of a line w metres wide at distance d from its middle, seen at px metres a pixel: anti-aliased while it
  // resolves, then fading by its share of the pixel
  float lineCov(float d, float w, float px){
    return px < w ? clamp((0.5 * w - abs(d)) / max(px, 1e-5) + 0.5, 0.0, 1.0) : max(0.0, 1.0 - abs(d) / px) * (w / px); }`;

/**
 * Where a road has cracked (Kobina, 5 Dec 2026: "the cracks should be only in max 1, 2 places on a road and spaced very
 * widely and occur in rare locations ... I should be able to control the appearance"). A road is cut along its length
 * into cells of uCrackSite.x metres; a share of them (uCrackSite.y, fewer on roads less worn than uCrackSite.w) holds one
 * cracked place of up to uCrackSite.z metres, somewhere inside the cell, its ends ragged across the road. Everything
 * that cracks (the lines, the alligator cracking, the potholes, a concrete slab's crack) is drawn only there; the rest of
 * the road fetches nothing for it. Off a centre line (car parks, yards) the cells are squares and the places round.
 * uCrackLook: x how far a place has cracked (0 a hairline or two .. 1 broken up), y the cracks' width, z their strength
 * (dark and sunk), w how much of it is alligator cracking; uCrackHole: the share of places with a pothole. The editor's
 * Road cracks row sets them (src/editor/panels/ground.tsx), world.json keeps them (src/render/roadCracks.ts).
 */
const CRACK_SITE = /* glsl */ `
  uniform vec4 uCrackSite;
  uniform vec4 uCrackLook;
  uniform float uCrackHole;
  float csh(ivec2 c){ uvec2 u = uvec2(c); uint h = (u.x * 1664525u) ^ (u.y * 22695477u + 2654435769u);
    h ^= h >> 16u; h *= 2246822519u; h ^= h >> 13u; h *= 3266489917u; h ^= h >> 16u; return float(h & 65535u) / 65535.0; }
  // 0 almost everywhere, 1 in a cracked place; along a road (ax) by s, its ragged ends by t; elsewhere round places
  float crackSite(float s, float t, bool ax, int seed, float wearL){
    float L = max(uCrackSite.x, 20.0);
    float p = uCrackSite.y * smoothstep(uCrackSite.w - 0.2, uCrackSite.w + 0.2, wearL);
    if (ax) {
      float c = floor(s / L); ivec2 ci = ivec2(int(c), seed + 300);
      if (csh(ci) >= p) return 0.0;
      float hl = min(uCrackSite.z * (0.3 + 0.2 * csh(ci + ivec2(0, 1))), L * 0.4);
      float cs = (c + 0.5) * L + (csh(ci + ivec2(0, 2)) - 0.5) * max(L - 2.0 * hl - 2.0, 0.0);
      float d = abs(s - cs) + (rnoise(vec2(t * 0.45 + c * 1.7, float(seed) * 0.37)) - 0.5) * hl * 0.9;
      return 1.0 - smoothstep(hl * 0.6, hl, d);
    }
    vec2 st = vec2(s, t), c2 = floor(st / L); ivec2 ci = ivec2(c2) + ivec2(seed * 7 + 300, seed * 3);
    if (csh(ci) >= p) return 0.0;
    float r = min(uCrackSite.z * (0.3 + 0.2 * csh(ci + ivec2(5, 1))), L * 0.4);
    vec2 cc = (c2 + 0.5) * L + (vec2(csh(ci + ivec2(5, 2)), csh(ci + ivec2(5, 3))) - 0.5) * max(L - 2.0 * r - 2.0, 0.0);
    float d = length(st - cc) + (rnoise(st * 0.2 + float(seed) * 0.37) - 0.5) * r * 0.9;
    return 1.0 - smoothstep(r * 0.6, r, d);
  }`;

/**
 * Asphalt wear in road coordinates (vRd: metres along the road, offset from its centre line, half width; the vertex
 * colour carries lanes, traffic, wear and a seed: src/gen/roads.ts Axis). Away from any centre line (parking, aprons,
 * bridge decks) the same wear is laid out on map axes without the lane features.
 */
/** The earth roads' tone at a point of the map (laterite, gravel, rough laterite; Quality.groundDetail): what DIRT_MAIN
 *  multiplies the scan by, and the decals that lay a road's earth out over its edges with it, so the two are one
 *  colour. Patches of red laterite, ash-brown earth and bleached dust some 20 m across, damp darker hollows. */
const DIRT_TONE = /* glsl */ `
  vec3 dirtTone(vec2 wxz, float gpx, out float n2, out float n3, out float f2, out float f3, out float hollow){
    f2 = 1.0 - smoothstep(0.5, 1.6, gpx);
    // (two octaves each, on domains turned off the map's axes: one value noise on its own showed its lattice as a
    // checker of 5 m squares from the air, 3 Dec 2026)
    vec2 q1 = mat2(0.866, 0.5, -0.5, 0.866) * wxz, q2 = mat2(0.469, -0.883, 0.883, 0.469) * wxz;
    float n1 = (rnoise(q1 * 0.045 + 3.1) * 0.62 + rnoise(q2 * 0.079 + 9.4) * 0.38 - 0.5) * 1.3 + 0.5;
    n2 = (rnoise(q1 * 0.21 + 7.7) * 0.6 + rnoise(q2 * 0.37 + 1.3) * 0.4 - 0.5) * 1.3 + 0.5;
    #if GROUND_DETAIL > 1
    f3 = 1.0 - smoothstep(0.1, 0.4, gpx); n3 = gvn(wxz * 0.9, 31);
    #else
    f3 = 0.0; n3 = 0.5;
    #endif
    vec3 tint = mix(vec3(0.92, 0.97, 1.06), vec3(1.12, 0.95, 0.82), smoothstep(0.28, 0.72, n1));
    tint = mix(tint, vec3(1.12, 1.08, 1.0), smoothstep(0.58, 0.86, n2) * 0.5 * f2);
    hollow = smoothstep(0.4, 0.2, n2 * 0.55 + n3 * 0.45) * f2;
    return tint * (1.0 + (n2 - 0.5) * 0.3 * f2 + (n3 - 0.5) * 0.24 * f3 - hollow * 0.16);
  }`;

const WEAR_PARS = /* glsl */ `
  // a repair patch in its cell of the road (cells of len metres along it): the signed distance to its outline (m,
  // negative inside), a random number for its look, and the outward direction of the nearest edge; nothing where the
  // cell's draw is above prob
  vec4 patchAt(float s, float t, float hw, float len, float maxLen, vec2 wid, int salt, float prob){
    float c = floor(s / len); ivec2 ci = ivec2(int(c), salt);
    float h0 = ih(ci);
    if (h0 > prob) return vec4(1e3, 0.0, 0.0, 0.0);
    float h1 = ih(ci + ivec2(0, 1)), h2 = ih(ci + ivec2(0, 2)), h3 = ih(ci + ivec2(0, 3)), h4 = ih(ci + ivec2(0, 4));
    float cs = (c + 0.5 + (h1 - 0.5) * 0.5) * len;
    float room = (0.5 - abs(h1 - 0.5) * 0.5) * len - 0.2;                 // to the cell's nearer end
    float hl = min(mix(0.45, 0.5 * maxLen, h2 * h2), room);
    float hwd = min(mix(wid.x, wid.y, h3), hw - 0.1);
    float ct = (h4 * 2.0 - 1.0) * max(hw - hwd - 0.12, 0.0);
    vec2 q = abs(vec2(s - cs, t - ct)) - vec2(hl, hwd);
    vec2 g = q.x > q.y ? vec2(s < cs ? -1.0 : 1.0, 0.0) : vec2(0.0, t < ct ? -1.0 : 1.0);
    return vec4(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), h0 / prob, g); }
  // a crack running along one road axis, d metres from its middle: its coverage, and its groove's slope across it
  // (the relief is shaded from slopes worked out here, not from screen derivatives, which sparkle on hairlines)
  float crackLine(float d, float w, float px, float amt, inout float sl){
    float c = lineCov(d, w, px) * amt; sl += (d < 0.0 ? -0.9 : 0.9) * c; return c; }`;

const WEAR_MAIN = /* glsl */ `
          if (top && asphalt) {
            bool ax = vRd.z > 0.05;
            float s = wxz.x, t = wxz.y, hw = 4.0;
            float lanes = 2.0, traffic = 0.3, wearL = 0.5; int seed = 7;
            // (away from a centre line a vertex may still carry its road's parameters, flagged in vRd.w: the junction
            // pads, car parks and bus bays of the roads drawn in the editor, worn as their roads are: src/roads/cityMesh.ts)
            if (ax || vRd.w > 0.5) {
              if (ax) { s = vRd.x; t = vRd.y; hw = vRd.z; }
              vec3 prm = vColor.rgb; diffuseColor.rgb = vec3(1.0);    // the colour is the road, not a tint
              float pa = floor(prm.r * 255.0 + 0.5);
              lanes = max(1.0, mod(pa, 16.0)); traffic = floor(pa / 32.0) / 7.0;
              wearL = prm.g; seed = int(prm.b * 255.0 + 0.5);
            }
            // (a drawn road's or a bridge's dust, carried on top of the fourth coordinate: 64 times a code, the amount in
            // eighths plus 32 with the edge dust off; src/roads/cityMesh.ts dustCode. The city's roads carry none)
            float rw = vRd.w, dustAmt = 1.0, edgeDust = 1.0;
            if (rw > 32.0) {
              float code = floor((rw + 32.0) / 64.0);
              rw -= code * 64.0;
              code -= 1.0;
              if (code >= 31.5) { edgeDust = 0.0; code -= 32.0; }
              dustAmt = code / 8.0;
            }
            float e = hw - abs(t);                              // metres in from the road's own (nominal) edge
            float eK = ax ? clamp(e - rw, 0.0, 6.0) : 6.0;      // metres to the surface's real edge (kerb, verge), up to 6
            float inRoad = ax ? 1.0 - smoothstep(0.15, 1.5, -e) : 0.0;   // lane features fade past the road's width
            float tp = ax ? t : mod(t, 8.0) - 4.0;              // off the roads: rows 8 m wide
            // (each row its own draw of patches: with the one seed for all of them a car park's patches stood in columns,
            // the same in every row, from the air, 5 Dec 2026)
            int pseed = ax ? seed : seed + 101 * int(floor(t / 8.0));
            float px = max(fwidth(s), fwidth(t));               // metres a pixel
            vec2 st = vec2(s, t);
            // the road's axes on the map (unit vectors along and across), to turn slopes in road coordinates into normals
            if (ax) {
              vec2 dPx = dFdx(vRel.xz), dPy = dFdy(vRel.xz);
              float det = dPx.x * dPy.y - dPx.y * dPy.x;
              vec2 ds = vec2(dFdx(s), dFdy(s)), dt = vec2(dFdx(t), dFdy(t));
              vec2 a = vec2(ds.x * dPy.y - ds.y * dPx.y, ds.y * dPx.x - ds.x * dPy.x), b = vec2(dt.x * dPy.y - dt.y * dPx.y, dt.y * dPx.x - dt.x * dPy.x);
              if (abs(det) > 1e-14 && dot(a, a) > 0.0 && dot(b, b) > 0.0) { gS = normalize(a / det); gT = normalize(b / det); }
            }

            // ---- the stretch: a joint where the next begins; on some stretches one side of the centre line was relaid
            // later. The tone is a noise fixed to the world, so pieces of one surface that meet share it: each stretch
            // its own tone, by its piece's seed, drew a car park's aisle strips, triangles and pads as a patchwork of
            // straight-edged shades from the air (the car park by the Court, 5 Dec 2026)
            float secL = 70.0 + 90.0 * ih(ivec2(seed, 11));
            float sc = s / secL, si = floor(sc);
            float age = clamp((nz4(wxz * 0.011, 71).r - 0.5) * 2.4 + 0.5, 0.0, 1.0);
            if (ih(ivec2(int(si), seed + 5)) > 0.7) age = mix(age, ih(ivec2(int(si), seed + 6)), clamp(t / max(px, 1e-4) + 0.5, 0.0, 1.0) * inRoad);
            // (from the air the stretches' tones would read as a patchwork: they close up with distance)
            float tone = mix(1.0, mix(0.8, 1.2, age), (0.25 + 0.5 * wearL) * (1.0 - 0.6 * smoothstep(0.04, 0.25, px)));
            float jd = (0.5 - abs(fract(sc) - 0.5)) * secL;     // metres to the stretch's joint
            float joint = jd < 0.1 + px ? lineCov(jd + (in1(t * 1.7, seed + 8) - 0.5) * 0.06, 0.012, px) * 0.8 : 0.0;

            // ---- lanes: wheel tracks polished dark and swept clean, drips down the middle
            float lw = 2.0 * hw / lanes;
            float lx = (t + hw) / lw, lane = clamp(floor(lx), 0.0, lanes - 1.0);
            float u = (lx - lane - 0.5) * lw;                   // metres from the lane's middle
            float tro = min(0.86, lw * 0.3);
            float qt = (abs(u) - tro) / 0.3, trk = exp(-qt * qt) * inRoad;
            float sideK = lane * 2.0 + step(0.0, u);
            // one fetch for the lane: how polished its left and right tracks are along the road, and the drips
            vec4 ln = nz4(vec2(s * 0.05, lane * 3.1 + 0.5), seed + 12);
            float polish = trk * (0.45 + 0.55 * (u < 0.0 ? ln.r : ln.g)) * (0.3 + 0.7 * traffic);
            float oil = exp(-u * u * 7.716) * inRoad * smoothstep(0.2, 0.7, traffic) * (0.3 + 0.7 * ln.b);

            // ---- repairs: patches, a trench along the road, a trench across it
            vec4 pa1 = vec4(1e3, 0.0, 0.0, 0.0);
            bool patches = px < 0.6;                            // past that a patch is a pixel or two of another grey
            if (patches) {
              pa1 = patchAt(s + float(pseed), tp, hw, 9.0, 7.0, vec2(0.35, min(1.8, hw * 0.55)), pseed + 30, mix(0.04, 0.6, wearL));
              vec4 pa2 = patchAt(s + float(pseed) * 3.0, tp, hw, 37.0, 30.0, vec2(0.28, 0.55), pseed + 40, mix(0.02, 0.4, wearL));
              if (pa2.x < pa1.x) pa1 = vec4(pa2.x, fract(pa2.y * 0.6 + 0.4), pa2.zw);
            }
            float c3 = floor(s / 53.0), h3 = patches ? ih(ivec2(int(c3), seed + 50)) : 1.0, p3 = mix(0.03, 0.4, wearL);
            if (ax && h3 < p3) {
              float s3 = (c3 + 0.3 + 0.4 * ih(ivec2(int(c3), seed + 51))) * 53.0 + (ih(ivec2(int(c3), seed + 54)) - 0.5) * 0.5 * t;
              float end3 = ih(ivec2(int(c3), seed + 53)) < 0.45 ? 0.0 : -hw - 2.0;      // nearly half stop at the centre line
              float w3 = abs(s - s3) - 0.26 - 0.3 * ih(ivec2(int(c3), seed + 52));
              float d3 = max(w3, end3 - t);
              if (d3 < pa1.x) pa1 = vec4(d3, fract(h3 / p3 * 0.55 + 0.45), w3 > end3 - t ? vec2(s < s3 ? -1.0 : 1.0, 0.0) : vec2(0.0, -1.0));
            }
            float look = pa1.y, rag = fract(look * 7.31);       // look: 0 fresh .. 1 old; rag: how hand-laid the outline is
            float pd = pa1.x, tarW = 0.07;
            if (abs(pd) < 0.35 + px) {                          // near the outline: how ragged it is, how wide the tar
              vec4 pn = nz4(st * 2.3, seed + 60);
              pd += (pn.r - 0.5) * (rag > 0.6 ? 0.2 : 0.012);
              tarW *= 0.6 + 0.8 * pn.g;
            }
            float pin = clamp(0.5 - pd / max(px, 1e-4), 0.0, 1.0);
            float fresh = pin * (1.0 - smoothstep(0.3, 0.5, look));
            float pTone = look < 0.4 ? 0.56 + 0.3 * look : mix(0.8, 1.2, (look - 0.4) / 0.6);
            float seam = lineCov(pd, 0.014, px) * 0.75;
            float tar = fract(look * 3.17) < 0.3 ? lineCov(pd, tarW, px) : 0.0;
            slope += pa1.zw * lineCov(pd, 0.03, px) * (look < 0.4 ? -0.3 : 0.3);      // a new patch stands proud, an old one has sunk

            // ---- cracks: only in the road's few cracked places (crackSite), as far gone there as uCrackLook.x says
            float crk = 0.0;
            float site = px < 0.3 ? crackSite(s, t, ax, seed, wearL) : 0.0;
            float cw = clamp(uCrackLook.x * (0.75 + 0.5 * wearL), 0.0, 1.0);
            float thr = mix(0.94, 0.36, cw), cWid = uCrackLook.y;
            // (a crack is 4 to 17 mm wide: past 10 cm a pixel it is a few percent of one, and not worked out)
            float crkFade = 1.0 - smoothstep(0.05, 0.1, px);
            if (px < 0.1 && site > 0.0) {
              // Each line is worked out only by the pixels it can reach (its nominal place, its wander, a pixel): the
              // rest of the road fetches nothing here.
              // along the road: the paving joints between lanes
              float kj = floor(lx + 0.5), dj = t - (kj * lw - hw);
              if (ax && kj > 0.5 && kj < lanes - 0.5 && abs(dj) < 0.14 + px) {
                float open = smoothstep(thr - 0.2, thr - 0.08, nz(vec2(s * 0.04, kj * 5.3 + 0.5), seed + 20)) * site;
                if (open > 0.0) {
                  vec4 a = nz4(vec2(s * 0.45, kj * 9.1 + 0.5), seed + 21);          // r its wander, g its width
                  crk = max(crk, crackLine(dj - (a.r - 0.5) * 0.2 - (in1(s * 3.3, seed + 22) - 0.5) * 0.03, mix(0.005, 0.017, a.g) * cWid, px, open, slope.y));
                }
              }
              #if CRACK_NET == 0
              // in the wheel tracks (with the networks on, their first crack: below)
              float dw = u - (u < 0.0 ? -tro : tro);
              if (abs(dw) < 0.21 + px) {
                float open = smoothstep(thr + 0.06, thr + 0.18, nz(vec2(s * 0.05, sideK * 3.9 + 0.5), seed + 24)) * inRoad * site;
                if (open > 0.0) {
                  vec4 a = nz4(vec2(s * 0.6, sideK * 4.7 + 0.5), seed + 25);
                  crk = max(crk, crackLine(dw - (a.r - 0.5) * 0.34 - (in1(s * 4.1 + sideK, seed + 26) - 0.5) * 0.04, mix(0.004, 0.012, a.g) * cWid, px, open, slope.y));
                }
              }
              #endif
              // half a metre in from the edge
              float sg = t < 0.0 ? -1.0 : 1.0, de = t - sg * (hw - 0.5);
              if (abs(de) < 0.17 + px) {
                float open = smoothstep(thr, thr + 0.12, nz(vec2(s * 0.045, sg * 11.0 + 0.5), seed + 28)) * inRoad * site;
                if (open > 0.0) crk = max(crk, crackLine(de - (in1(s * 0.5 + sg * 3.0, seed + 29) - 0.5) * 0.3, 0.008 * cWid, px, open, slope.y));
              }
              // across the road
              float lt = mix(19.0, 6.5, cw), cz = floor(s / lt);
              if (ih(ivec2(int(cz), seed + 40)) < mix(0.1, 0.85, cw)) {
                float ds0 = s - (cz + 0.5 + (ih(ivec2(int(cz), seed + 41)) - 0.5) * 0.45) * lt;
                if (abs(ds0) < 0.46 + px) {
                  float mnd = (in1(t * 0.8 + cz * 3.7, seed + 42) - 0.5) * 0.8 + (in1(t * 5.0 + cz, seed + 43) - 0.5) * 0.07;
                  float ext = ih(ivec2(int(cz), seed + 44));
                  float gate = ext < 0.5 ? 1.0 : smoothstep(-0.3, 0.3, (ext < 0.75 ? t : -t) + (ext - 0.75) * hw);
                  gate *= (ax ? smoothstep(-0.2, 0.3, e) : smoothstep(0.35, 0.6, in1(t * 0.11 + cz, seed + 45))) * site;
                  crk = max(crk, crackLine(ds0 - mnd, mix(0.005, 0.015, ih(ivec2(int(cz), seed + 46))) * cWid, px, gate, slope.x));
                }
              }
            }
            crk *= crkFade;
            // fatigue (alligator) cracking: in the wheel tracks and along the edges, in a cracked place, as much of it
            // as uCrackLook.w says
            float gband = ax ? max(exp(-qt * qt * 0.2975) * inRoad, smoothstep(1.3, 0.2, eK) * 0.5) : 1.0;
            float gthr = mix(1.02, 0.3, cw * uCrackLook.w);
            float zone = 0.0, blk = 0.0;
            if (px < 0.07 && gband > 0.02 && site > 0.0 && uCrackLook.w > 0.0) {
              float z0 = smoothstep(gthr, gthr + 0.12, ax ? in2(vec2(s * 0.07, sideK * 1.7), seed + 50) : in2(st * 0.07, seed + 50));
              if (z0 > 0.0) zone = z0 * smoothstep(0.25, 0.6, gband + (in2(st * 0.9, seed + 51) - 0.5) * 0.5) * site;
            }
            #if CRACK_NET > 0
            // The network (src/render/crackNet.ts, Kobina 10 Dec: no cells), one fetch. Along a road, a wheel path's band:
            // its first crack the long one down the track that fatigue starts as, open where the single line was drawn
            // before; the rest grows off it as the zone deepens, the later and finer cracks only where it is deepest, so
            // a patch is left unfinished round its edges. The band's draw is the place's, mirrored and moved for each,
            // and another stretch of it for each track. Where a road has no axis, the square tile, turned and moved for
            // each place. The widest crack is 13 mm at Width 1.
            float dwB = u - (u < 0.0 ? -tro : tro);
            float openL = 0.0;
            // (the first crack lies within 18 cm of the band's middle: looked for only there)
            if (ax && px < 0.1 && site > 0.0 && abs(dwB) < 0.3)
              openL = smoothstep(thr + 0.06, thr + 0.18, nz(vec2(s * 0.05, sideK * 3.9 + 0.5), seed + 24)) * inRoad * site;
            if ((zone > 0.01 || openL > 0.0) && (!ax || abs(dwB) < 0.98)) {
              float cL = max(uCrackSite.x, 20.0), tm;
              vec2 way, wayW;
              vec3 cn;
              // (where one track's band meets the next, at the lane's middle and its joints, the network fades: their
              // draws differ)
              float sf = 1.0;
              if (ax) {
                float ph = csh(ivec2(int(floor(s / cL)), seed + 310));
                vec2 fl = vec2(ph < 0.5 ? 1.0 : -1.0, fract(ph * 7.31) < 0.5 ? 1.0 : -1.0);
                cn = crackNet(uCnF, vec2(s * fl.x / ${CN.fatigueLen.toFixed(4)} + fract(ph * 13.7) + sideK * 0.381, dwB * fl.y / ${CN.fatigueWid.toFixed(4)} + 0.5), false, way);
                wayW = way * fl; tm = ${CN.fatigueTexel.toFixed(4)};
                float djB = t - (floor(lx + 0.5) * lw - hw);
                sf = smoothstep(0.03, 0.2, abs(u)) * smoothstep(0.03, 0.2, abs(djB)) * smoothstep(0.98, 0.8, abs(dwB));
              } else {
                ivec2 pc = ivec2(floor(st / cL)) + ivec2(seed * 7 + 310, seed * 3);
                int k = int(csh(pc) * 8.0);
                cn = crackNet(uCnB, cnTurn(st / ${CN.blockTile.toFixed(1)}, k) + vec2(csh(pc + ivec2(1, 0)), csh(pc + ivec2(0, 1))), true, way);
                wayW = cnUnturn(way, k); tm = ${CN.blockTexel.toFixed(4)};
              }
              float fadeA = 1.0 - smoothstep(0.025, 0.07, px);
              if (cn.y < 1.5) {
                float vis = smoothstep(cn.y * 0.8, cn.y * 0.8 + 0.15, zone) * sf * fadeA;
                if (cn.y < 0.05) vis = max(vis, openL * crkFade);
                float wd = 0.013 * cWid * (0.6 + 0.4 * max(zone, openL)) * (1.0 - 0.6 * cn.y);
                float a1 = cnLine(cn.x * tm, wd, px) * vis;
                crk = max(crk, a1);
                if (cn.x > 1e-3) slope -= wayW / cn.x * 0.9 * a1 * (1.0 - 0.5 * cn.y);   // its groove
              }
              // the pieces settle unevenly and weather apart, where the network is whole
              // (half what the cells had: whole, they made a checker of light and dark pieces from 25 m up)
              float pz = smoothstep(0.7, 1.0, zone) * fadeA * sf * 0.5;
              blk = (cn.z - 0.5) * pz;
              slope += (vec2(cn.z, fract(cn.z * 57.31)) - 0.5) * 0.3 * pz;
            }
            #endif
            // potholes: in a share of the cracked places (uCrackHole), where the cracking has gone furthest; the laterite
            // base shows. (One a place at most: its cell is the place's, the hole at the place's middle)
            float hole = 0.0, holeRim = 0.0;
            vec3 holeCol = vec3(0.0);
            if (px < 0.3 && site > 0.0) {
              float cq = floor(s / 17.0); ivec2 ci = ivec2(int(cq), seed + 70);
              float sp = (cq + 0.25 + 0.5 * ih(ci + ivec2(0, 1))) * 17.0;
              if (ih(ci) < uCrackHole * (1.0 - 0.5 * traffic) && crackSite(sp, ax ? 0.0 : t, ax, seed, wearL) > 0.5) {
                float tq = ax ? (floor(ih(ci + ivec2(0, 2)) * lanes) + 0.5) * lw - hw + (ih(ci + ivec2(0, 3)) < 0.5 ? -tro : tro)
                              : (ih(ci + ivec2(0, 2)) - 0.5) * 6.0;
                float r = mix(0.16, 0.55, ih(ci + ivec2(0, 4)));
                vec2 hq = vec2(s - sp, (tp - tq) * 1.25);
                float dq = length(hq) / r + (in2(st * 3.0, seed + 71) - 0.5) * 0.55 + (in2(st * 11.0, seed + 72) - 0.5) * 0.15;
                hole = 1.0 - smoothstep(0.78, 0.78 + max(px / r, 0.03), dq);
                holeRim = smoothstep(1.5, 0.85, dq) * (1.0 - hole);
                slope += normalize(hq + 1e-4) * smoothstep(0.4, 0.66, dq) * (1.0 - smoothstep(0.7, 0.9, dq)) * 0.8;     // the hole's wall
                if (hole > 0.0) holeCol = vec3(0.2, 0.115, 0.07) * (0.55 + 0.7 * in2(st * 23.0, seed + 73)) * (0.75 + 0.5 * in2(st * 5.0, seed + 74));
              }
            }
            // oil: dark, a little glossy, mostly down the middle of the lane
            float stain = 0.0;
            if (ax && px < 0.25) {
              float cg = floor(s / 5.0); ivec2 ci = ivec2(int(cg), int(lane) * 131 + seed + 80);
              if (ih(ci) < 0.1 + 0.5 * traffic) {
                vec2 c0 = vec2((cg + 0.2 + 0.6 * ih(ci + ivec2(0, 1))) * 5.0, (lane + 0.5) * lw - hw + (ih(ci + ivec2(0, 2)) - 0.5) * 0.9);
                float r = mix(0.08, 0.42, pow(ih(ci + ivec2(0, 3)), 2.0));
                stain = (1.0 - smoothstep(0.3, 1.0, length(st - c0) / r + (in2(st * 6.0, seed + 81) - 0.5) * 0.7)) * inRoad * 0.7;
              }
            }
            // laterite dust: off the wheel tracks, thick towards the edges and in the gutter line, less the busier the road
            // on a road it lies in streaks along the traffic that sweeps it; on open surfaces in drifts
            // (one fetch: r the long streaks, g a finer break-up, b the edge drifts; close up a second for the grain of it)
            vec4 dz = ax ? nz4(vec2(s * 0.06, t * 0.9), seed + 90) : nz4(vRel.xz * 0.25, 3);
            float dfine = px < 0.2 ? mix(0.5, wn(vRel.xz, 1.75, 4), 1.0 - smoothstep(0.03, 0.2, px)) : 0.5;
            float dn = dz.r * 0.6 + dz.g * 0.25 + dfine * 0.15;
            // it gathers against the real edge: the kerb or the verge, wherever the road's nominal width ends
            float dEdge = ax && eK < 3.0 ? (exp(-eK * 2.0) * 0.3 + exp(-eK * 10.0) * 0.45) * (0.45 + 0.55 * (dz.b * 0.6 + dfine * 0.4)) * edgeDust : 0.0;
            float dust = clamp((mix(0.6, 0.2, traffic) * (0.55 + 0.5 * wearL) * (li == 2 ? 1.2 : li == 0 ? 0.7 : 1.0) * 0.55 + dEdge)
              * smoothstep(0.3, 0.8, dn + dEdge * 0.35) * (1.0 - 0.85 * trk) * dustAmt, 0.0, 1.0);

            // ---- put together
            crk *= (1.0 - fresh) * uCrackLook.z;                // a new patch has not cracked yet
            float dark = max(crk, max(seam, joint));
            float tones = mix(tone, pTone, pin) * (1.0 + blk * 0.25);
            wMul = vec3(tones * (1.0 - 0.2 * polish) * (1.0 - 0.3 * oil * (1.0 - fresh)) * (1.0 - 0.72 * dark) * (1.0 - 0.6 * stain) * (1.0 - 0.4 * holeRim));
            rough = clamp(rough * (1.0 - 0.16 * polish - 0.1 * oil) - 0.05 * fresh, 0.3, 1.0);
            rough = mix(mix(rough, 1.0, max(dark, holeRim * 0.6)), 0.4, stain * 0.7);
            // overlays, each over what is below: tar-sealed edges, the pothole's floor, dust on top of everything
            wKeep = (1.0 - tar) * (1.0 - hole);
            wAdd = mix(vec3(0.012) * tar, holeCol, hole);
            rough = mix(mix(rough, 0.32, tar), 1.0, hole);
            float da = dust * 0.5 + max(crk, hole) * 0.12 * (0.4 + 0.6 * wearL);
            // (Kobina, 5 Dec 2026: the 3 Dec sand drifts at the kerb went: "take me back to what was there before")
            wKeep *= 1.0 - da; wAdd = mix(wAdd, vec3(0.32, 0.205, 0.125), da);
            rough = mix(rough, 0.96, da);
            tn.xy *= 1.0 - 0.6 * max(da, max(tar, fresh * 0.5));
            slope *= (1.0 - smoothstep(0.015, 0.06, px)) * (1.0 - smoothstep(20.0, 50.0, dist));

            // ---- exposed aggregate: where traffic and the sun have taken the binder off, the stones stand proud, paler
            // and a little polished on top, with the dark binder left between them (Kobina's reference, 11 Oct). The
            // more worn the road the more of it, most in the wheel tracks, none on a fresh patch, under oil, tar or dust.
            // Stones of about 14 mm resolve within a few metres; farther off they blur into a paler, rougher grey.
            float expo = max(0.2, smoothstep(0.2, 0.75, wearL + (age - 0.5) * 0.3 + polish * 0.35)) * (li == 0 ? 0.65 : 1.0)
              * (1.0 - fresh) * (1.0 - stain) * wKeep * (1.0 - dark);
            float gpx = sqrt(length(dFdx(vRel.xz)) * length(dFdy(vRel.xz)));      // metres a pixel, mean of the two axes
            float grainVis = 1.0 - smoothstep(0.003, 0.011, gpx);
            if (grainVis > 0.0 && expo > 0.0) {
              // 64 x 64 stones a tile of 8 / 9 m (wearNoise.ts): the floating origin moves by whole tiles
              vec4 gt = textureLod(uGrainTex, vRel.xz * 1.125, 0.0);
              vec2 dm = (gt.rg - 0.5) * 3.0; float stone = gt.b, sid = gt.a;
              float k = expo * grainVis;
              grain = dm * (1.7 * stone + 0.25) * k * (0.6 + 0.8 * sid);         // each stone a dome: slope towards its middle
              wMul *= mix(1.0, mix(0.5, 0.8 + 0.7 * sid, stone), k * 0.85);
              rough = mix(rough, mix(1.0, 0.45 + 0.35 * sid, stone), k * 0.75);
            }
            wMul *= 1.0 + 0.1 * expo * (1.0 - grainVis);
            #if GROUND_DETAIL > 0
            {
              // the dust's height (a few mm) and so its slope; close up its grains, and blown into it (GROUND_DETAIL 2) leaves, where trees stand over the road
              vec2 dPx = dFdx(vRel.xz), dPy = dFdy(vRel.xz);
              float dK = 1.0 - smoothstep(0.02, 0.08, px);
              if (dK > 0.0) {
                float dh = dust * 0.004 * (0.75 + 0.5 * dfine);
                grain += mapGrad(dh, dPx, dPy) * dK;
              }
              #if GROUND_DETAIL > 1
              // (only under trees: ROAD_LEAVES)
              // heaped against the kerb in drifts that come and go along it, a metre and more into the lane here and a
              // hand there, thinning out into loose leaves; swept from the outer wheel track, its edge as ragged as the
              // tyres leave it (the plain track's band cut every heap along one straight line, 5 Dec 2026)
              float dens = smoothstep(0.4, 0.8, rnoise(wxz * 0.025 + 13.0)) * edgeDust * (ax ? step(eK, 2.5) : 1.0);
              if (dens > 0.0) {
                if (ax) {
                  float reach = 0.35 + 1.5 * rnoise(wxz * 0.16 + 4.0);
                  float sw = (abs(u) - tro + (rnoise(wxz * 0.9 + 7.0) - 0.5) * 0.6) / 0.45;
                  dens *= (0.75 * (1.0 - smoothstep(reach * 0.25, reach, eK)) + 0.12 * exp(-eK * 0.7)) * (1.0 - 0.85 * exp(-sw * sw) * inRoad);
                } else dens *= smoothstep(0.5, 0.85, dz.b) * 0.35;
              }
              float lfar = fadeK(uFade[FADE_LEAVES], dist, fdM);
              
            #if TREE_LEAVES > 0
            if (dens > 0.01 && lfar > 0.0) dens *= smoothstep(0.1, 0.6, canopyAt(wxz)); else dens = 0.0;
            #else
            dens = 0.0; // (the trees' own fallen leaves instead: src/render/leaves.ts, Quality.leafTrees)
            #endif
              if (dens > 0.01) {
                vec3 lc = vec3(0.0); vec2 lg = vec2(0.0);
                float la = leafPile(wxz, dens, px, lfar, V, dPx, dPy, lc, lg);
                wKeep *= 1.0 - la; wAdd = mix(wAdd, lc, la); grain = mix(grain, lg, la); rough = mix(rough, 0.82, la); leafCov = max(leafCov, la);
              }
              #endif
            }
            #endif
          }`;

/** The earth roads' look (laterite, gravel, rough laterite; Quality.groundDetail): patches, mounds, damp hollows, a few
 *  leaves; the wheel ruts are the decals' (kind 7). */
const DIRT_MAIN = /* glsl */ `
          if (top && !turf && (li == 6 || li == 7 || li == 9)) {
            // the scan is one patch of one colour, repeated: over it patches of red laterite, ash-brown earth and
            // bleached dust some 20 m across, low mounds and clods in the normal, damp darker hollows. Dry earth keeps
            // next to no sheen at a grazing view (the "glossy" was the dielectric's Fresnel); damp keeps some
            vec2 dPx = dFdx(vRel.xz), dPy = dFdy(vRel.xz);
            float gpx = max(length(dPx), length(dPy));
            float n2, n3, f2, f3, hollow;
            // (the wheel ruts are the road pack's rut lines, drawn as decals: the decal shader's kind 7)
            wMul *= dirtTone(wxz, gpx, n2, n3, f2, f3, hollow);
            float damp = hollow * 0.8;
            // its relief in metres, and the slope of that on the map: mounds, clods, the ruts' sides
            float hM = n2 * 0.06 * f2 + n3 * 0.012 * f3;
            grain += mapGrad(hM, dPx, dPy) * (1.0 - smoothstep(30.0, 90.0, dist));
            rough = mix(rough, mix(0.97, 0.78, damp), 0.85);
            // in the rain the hollows fill and shine first, the rest goes dark (wetPatch)
            accraWetGloss = mix(0.3, 1.2, damp);
            accraSpec = mix(0.45, 0.85, damp);
            #if GROUND_DETAIL > 1
            // (only under trees: ROAD_LEAVES)
            float dens = smoothstep(0.45, 0.8, rnoise(wxz * 0.025 + 13.0)) * smoothstep(0.55, 0.85, rnoise(wxz * 0.33 + 2.0)) * 0.35;
            float lfar = fadeK(uFade[FADE_LEAVES], dist, fdM);
            
            #if TREE_LEAVES > 0
            if (dens > 0.01 && lfar > 0.0) dens *= smoothstep(0.1, 0.6, canopyAt(wxz)); else dens = 0.0;
            #else
            dens = 0.0; // (the trees' own fallen leaves instead: src/render/leaves.ts, Quality.leafTrees)
            #endif
            if (dens > 0.01) {
              vec3 lc = vec3(0.0); vec2 lg = vec2(0.0);
              float la = leafPile(wxz, dens, gpx, lfar, V, dPx, dPy, lc, lg);
              wKeep *= 1.0 - la; wAdd = mix(wAdd, lc, la); grain = mix(grain, lg, la); rough = mix(rough, 0.82, la); leafCov = max(leafCov, la);
            }
            #endif
          }`;

/** Concrete grounds and roads' wear (concrete, old concrete and the drawn clean concrete, not the precast pieces;
 *  Quality.groundDetail). */
const CONC_MAIN = /* glsl */ `
          if (top && !under && !turf && !panel && !kerb && !tactile && !pav && !pitch && !riprap && !timber && (li == 3 || li == 4 || li == 8)) {
            // (Kobina, 3 Dec 2026: "you put expansion gaps just anywhere which is nonsense. it also lacks depth and
            // weathering. no variation just one style like the world is new") No bays laid out on the map's north. A
            // concrete road has its joints where a road has them: sawn across it every 5 m and along its middle, sealed
            // with tar, in the road's own coordinates; a yard has none. What makes it old is on all of it: another
            // pour of concrete in patches (the other scan, broken in by the scans' height), damp and mould in dark
            // blotches, laterite dust washed over it and lying in the texture's hollows, stains, tyre-dark wheel paths
            // and oil down a lane's middle on a road, cracks that wander and stop
            float age = li == 4 ? 1.0 : li == 3 ? 0.6 : 0.3;
            vec2 dPx = dFdx(vRel.xz), dPy = dFdy(vRel.xz);
            float gpx = max(length(dPx), length(dPy));
            float f2 = 1.0 - smoothstep(0.5, 1.6, gpx), f3 = 1.0 - smoothstep(0.012, 0.045, gpx);
            vec2 q1 = mat2(0.866, 0.5, -0.5, 0.866) * wxz, q2 = mat2(0.469, -0.883, 0.883, 0.469) * wxz;
            float n1 = rnoise(q1 * 0.047 + 1.7) * 0.6 + rnoise(q2 * 0.083 + 4.2) * 0.4;
            float n2 = rnoise(q2 * 0.19 + 5.1) * 0.6 + rnoise(q1 * 0.43 + 2.3) * 0.4;
            float n3 = rnoise(q1 * 0.031 + 11.3) * 0.55 + rnoise(q2 * 0.11 + 6.6) * 0.45;
            // ---- another pour
            int lo = li == 3 ? 4 : 3;
            float ok = smoothstep(-0.1, 0.1, (n3 - (li == 4 ? 0.6 : li == 3 ? 0.52 : 0.64)) * 2.2 + (scanH - 0.5) * 0.35) * uTex;
            #ifdef PLACE_CLEAN
            ok = 0.0;
            #endif
            if (ok > 0.003) {
              // (anti-tiled as the road's own scan: src/render/antiTile.ts)
              float oT = uTile[lo], oL = float(lo);
              vec2 oDx = dFdx(vRel.xz) * vec2(1.0, -1.0) / oT, oDy = dFdy(vRel.xz) * vec2(1.0, -1.0) / oT;
              AtS oat = roadAt(vec2(vRel.x, -vRel.z) / oT + uOff[lo].xz, vec2(wxz.x, -wxz.y) / oT);
              vec3 oa; AT_ALB(oa, oat, uAlbedo, oL, oDx, oDy);
              vec4 ont, oo4; AT_NRM1(ont, oat, uNormal, oL, oDx, oDy); AT_TEX1(oo4, oat, uOrm, oL, oDx, oDy);
              vec3 oorm = oo4.rgb;
              alb = mix(alb, oa * (uTint[lo] / uTint[li]), ok);
              vec3 otn = vec3(ont.xy, 0.0); otn.z = sqrt(max(0.04, 1.0 - dot(otn.xy, otn.xy)));
              tn = normalize(mix(tn, otn, ok));
              orm = mix(orm, oorm, ok);
              rough = mix(rough, clamp(oorm.g * 1.05, 0.35, 1.0), ok);
              age = mix(age, lo == 4 ? 1.0 : 0.6, ok);
            }
            // ---- the weather on it
            float damp = smoothstep(0.58, 0.72, n1 * 0.5 + n2 * 0.5 - (scanH - 0.5) * 0.3) * (0.3 + 0.7 * age);
            float wash = smoothstep(0.54, 0.76, (1.0 - n1) * 0.45 + n3 * 0.2 + n2 * 0.35 - (scanH - 0.5) * 0.45) * (1.0 - damp);
            #ifdef PLACE_CLEAN
            damp *= 0.35; wash *= 0.25;
            #endif
            float stain = smoothstep(0.6, 0.85, rnoise(q1 * 0.9 + 3.3) * 0.5 + n2 * 0.5) * 0.22 * f2 * (0.4 + 0.6 * age);
            float joint = 0.0, crack = 0.0, tyre = 0.0, slab = 0.5, edgeK = 0.0;
            float crackR = 1.0;   // how much of a crack's relief shows (a yard's network: none finer than a few pixels)
            #if ROAD_WEAR > 0
            bool onRoad = vRd.z > 0.05;
            if (onRoad) {
              float s = vRd.x, t = vRd.y, hw = vRd.z;
              float sb = s / 5.0, si = floor(sb + 0.5);
              float jm = min(abs(sb - si) * 5.0, hw > 2.7 ? abs(t) : 1e3);      // metres to the nearest joint
              float jw = 0.007 + 0.006 * age;
              // (gone by a pixel of 9 cm: finer than that they alias)
              joint = (1.0 - smoothstep(jw, jw + max(gpx, 0.003), jm)) * (1.0 - smoothstep(0.03, 0.09, gpx));
              slab = gdh(ivec2(int(floor(sb)), t > 0.0 || hw <= 2.7 ? 1 : 0), 5);
              float lc = hw > 2.7 ? abs(abs(t) - hw * 0.5) : abs(t);           // metres off the lane's middle
              tyre = (exp(-lc * lc * 6.0) * 0.16 + smoothstep(0.55, 0.85, rnoise(vec2(s * 0.13, t * 1.9) + 7.0)) * 0.12) * f2 * (0.4 + 0.6 * age);
              edgeK = exp(-max(hw - abs(t), 0.0) * 1.6);
              #if GROUND_DETAIL > 1
              // a slab that has broken: one crack across it, wandering, jagged close up; only in the road's few cracked
              // places (crackSite: its concrete carries no seed of its own, so its width picks the pattern)
              ivec2 bi = ivec2(int(floor(sb)), 3);
              float cS = f3 > 0.0 ? crackSite(s, t, true, 11 + int(hw * 4.0), age) : 0.0;
              if (cS > 0.0 && gdh(bi, 21) < mix(0.15, 0.95, uCrackLook.x)) {
                float cs = (floor(sb) + 0.3 + 0.4 * gdh(bi, 22)) * 5.0;
                float dl = s - cs + (gdh(bi, 23) - 0.5) * 0.5 * t + (gvn(vec2(t * 1.1, float(bi.x)), 51) - 0.5) * 0.35 + (gvn(vec2(t * 9.0, float(bi.x)), 52) - 0.5) * 0.035;
                float cw = (0.0015 + 0.003 * age) * uCrackLook.y;
                crack = (1.0 - smoothstep(cw, cw + gpx, abs(dl))) * f3 * cS * uCrackLook.z;
              }
              #endif
            }
            #else
            bool onRoad = false;
            #endif
            #if GROUND_DETAIL > 1
            if (!onRoad && f3 > 0.0) {
              // a yard: the cracks of old concrete, some metres apart, wandering, starting and stopping, in its few cracked
              // places (crackSite, round ones here)
              float cz = crackSite(wxz.x, wxz.y, false, 13, age) * mix(0.5, 1.0, age);
              #if CRACK_NET > 0
              if (cz > 0.0) {
                // its network (src/render/crackNet.ts), the tile turned and moved for each place
                ivec2 pc = ivec2(floor(wxz / max(uCrackSite.x, 20.0))) + ivec2(13 * 7 + 320, 13 * 3);
                int k = int(csh(pc) * 8.0);
                vec2 way;
                vec3 cn = crackNet(uCnY, cnTurn(vRel.xz / ${CN.yardTile.toFixed(1)}, k) + vec2(csh(pc + ivec2(1, 0)), csh(pc + ivec2(0, 1))), true, way);
                // (3 to 10 mm across: drawn by how much of the pixel it covers, so one finer than a pixel does not
                // stair-step)
                float cw = (0.003 + 0.007 * age) * uCrackLook.y * (1.0 - 0.5 * min(cn.y, 1.0));
                // (its relief only where it is a few pixels wide: taken from the pixels' differences, a finer one came
                // out as a stair of light and dark)
                crackR = smoothstep(1.5, 4.0, cw / max(gpx, 1e-5));
                if (cn.y < 1.5) crack = cnLine(cn.x * ${CN.yardTexel.toFixed(5)}, cw, gpx) * f3 * cz * smoothstep(0.6 - 0.4 * uCrackLook.x, 0.8 - 0.4 * uCrackLook.x, rnoise(q2 * 0.29 + 13.0)) * uCrackLook.z;
              }
              #endif
            }
            #endif
            float tone = 1.0 + (slab - 0.5) * 0.16 * (1.0 - smoothstep(0.06, 0.15, gpx)) + (n1 - 0.5) * 0.2 + (n2 - 0.5) * 0.12 * f2;
            vec3 cm = vec3(tone * (1.0 - stain) * (1.0 - tyre) * (1.0 - 0.7 * joint) * (1.0 - 0.5 * crack));
            wMul *= mix(cm, cm * vec3(0.56, 0.59, 0.54), damp * 0.8);
            // the dust lies over it
            float dust = clamp(wash * 0.28 + edgeK * 0.5 * smoothstep(0.3, 0.6, n2 - (scanH - 0.5) * 0.5), 0.0, 0.85) * (0.45 + 0.55 * age);
            wKeep *= 1.0 - dust; wAdd = mix(wAdd, vec3(0.29, 0.175, 0.105) * (0.85 + 0.3 * n2), dust);
            rough = mix(rough, mix(0.92, 0.6, damp), 0.7);
            rough = mix(rough, 0.97, max(dust, max(joint, crack) * 0.6));
            // its relief: the joints and cracks sunk, the dust a skin over it, the scan's own grain stronger close up
            float hC = -joint * 0.006 - crack * crackR * 0.004 + dust * 0.002;
            grain += mapGrad(hC, dPx, dPy) * (1.0 - smoothstep(20.0, 60.0, dist));
            tn.xy *= mix(1.0, 1.5, (1.0 - smoothstep(4.0, 30.0, dist)) * (1.0 - dust));
            accraSpec = mix(accraSpec, 0.8, 0.8);
            #if GROUND_DETAIL > 1
            // leaves blown into the corners and along the walls, where the yard's dust drifts
            // (only under trees: ROAD_LEAVES)
            float dens = smoothstep(0.5, 0.85, rnoise(wxz * 0.025 + 13.0)) * smoothstep(0.6, 0.9, rnoise(wxz * 0.3 + 2.0)) * 0.45;
            float lfar = fadeK(uFade[FADE_LEAVES], dist, fdM);
            
            #if TREE_LEAVES > 0
            if (dens > 0.01 && lfar > 0.0) dens *= smoothstep(0.1, 0.6, canopyAt(wxz)); else dens = 0.0;
            #else
            dens = 0.0; // (the trees' own fallen leaves instead: src/render/leaves.ts, Quality.leafTrees)
            #endif
            if (dens > 0.01) {
              vec3 lc = vec3(0.0); vec2 lg = vec2(0.0);
              float la = leafPile(wxz, dens, gpx, lfar, V, dPx, dPy, lc, lg);
              wKeep *= 1.0 - la; wAdd = mix(wAdd, lc, la); grain = mix(grain, lg, la); rough = mix(rough, 0.82, la); leafCov = max(leafCov, la);
            }
            #endif
          }`;

/** Concrete that stands in the weather (Quality.groundDetail; groundGlsl.ts concWeather): the upright faces and the
 *  undersides of the concrete layers: decks' sides and soffits, piers, parapets, retaining walls. */
const STRUCT_MAIN = /* glsl */ `
          if ((!top || under) && !turf && !kerb && !tactile && !pav && !pitch && !riprap && !timber && (li == 3 || li == 4 || li == 8)) {
            vec3 wPs = vRel + uOrigin;
            vec4 cw = concWeather(under ? wPs.xz : vec2(abs(nW.x) > abs(nW.z) ? wPs.z : wPs.x, wPs.y), sPx, under);
            #ifdef PLACE_CLEAN
            cw *= vec4(0.25, 0.1, 1.0, 1.0);
            #endif
            // (the runs dark grey-brown, the mould black-green, the washed streaks a little paler than the face, the
            // face's own cloudy tone; the years on all of it. Level 2's presets light a soffit by the sky's blue alone,
            // where the ground's own warm light would reach it: there it is dusted the laterite's tan, or it read
            // steel-blue beside Kobina's picture of a bridge from below, 4 Dec 2026. Level 1's presets have no such
            // light and the same tan read as pink: a plain dusty grey there)
            #if GROUND_DETAIL > 1
            const vec3 soffit = vec3(0.68, 0.48, 0.37);
            #else
            const vec3 soffit = vec3(0.66, 0.62, 0.56);
            #endif
            #ifdef PLACE_CLEAN
            const vec3 STRUCT_TONE = vec3(0.68, 0.68, 0.67);
            #else
            const vec3 STRUCT_TONE = vec3(0.68, 0.655, 0.61);
            #endif
            wMul *= mix(vec3(1.0), vec3(0.45, 0.44, 0.4), cw.x * 0.9) * mix(vec3(1.0), vec3(0.4, 0.44, 0.38), cw.y * 0.8)
              * (1.0 + 0.14 * cw.z) * (0.78 + 0.44 * cw.w) * (under ? soffit : STRUCT_TONE);
            rough = mix(rough, 0.95, max(cw.x, cw.y) * 0.6);
          }`;

/** The look painted in the editor over the roads (src/render/groundLook.ts; Quality.groundDetail): dust, leaves, wet
 *  (puddles in the low spots, then joined up), bumps on the earth roads. */
const LOOK_MAIN = /* glsl */ `
          vec2 luv0 = (vec2(wxz.x, -wxz.y) - uLookR.xy) * uLookR.zw;       // (local metres: east, north)
          // (one read: the filtered cells fall off over a cell round a painted one, and a noise on that fall breaks the
          // straight edges up. A second read where a noise moved the pixel did the same and cost a dependent fetch in a
          // shader this size: 0.35 ms a screen at 1080p, 3 Dec 2026)
          vec4 lk = uLookOn > 0.5 && top && luv0.x > 0.0 && luv0.y > 0.0 && luv0.x < 1.0 && luv0.y < 1.0 ? texture(uLook, luv0) : vec4(0.0);
          if (lk.r + lk.g + lk.b + lk.a > 0.002) {
            // (the noises are two reads of the wear noise, four smooth noises a read, each read on its own rotated axes
            // so no lattice lines up with the map: the three value noises they replace, worked out per pixel, cost
            // 0.24 ms a screen of painted road at 1080p, the two reads 0.04, 3 Dec 2026. wxz is whole map metres, so
            // the reads need no origin term)
            const mat2 LR1 = mat2(0.866, 0.5, -0.5, 0.866);
            vec4 ln1 = nz4(LR1 * wxz * 0.11, 13);
            lk = clamp(lk * (0.35 + 1.3 * ln1.r) * 1.25 - 0.1, 0.0, 1.0) * fadeK(uFade[FADE_PAINTED], dist, ln1.g);
            if (lk.r + lk.g + lk.b + lk.a > 0.004) {
              bool earth = li == 6 || li == 7 || li == 9;
              const mat2 LR2 = mat2(0.469, -0.883, 0.883, 0.469);
              vec4 ln2 = nz4(LR2 * wxz * 0.55, 17);
              // (broad, middle and fine: 9, 3 and 1.8 m across; with one scale the puddles came out as round discs, like
              // manhole covers, on Medium's look check, 3 Dec 2026)
              float hb = ln1.g, h1 = ln1.b * 0.6 + ln2.r * 0.4, h3 = ln2.g;
              float hol = smoothstep(0.56, 0.3, hb * 0.4 + h1 * 0.42 + h3 * 0.18);
              #if GROUND_DETAIL > 1
              vec2 dPx = dFdx(vRel.xz), dPy = dFdy(vRel.xz);
              float lpx = max(length(dPx), length(dPy));
              // bumps (the earth roads): mounds and clods
              if (lk.a > 0.0 && earth) grain += mapGrad((h1 * 0.08 + h3 * 0.02) * lk.a, dPx, dPy) * (1.0 - smoothstep(30.0, 90.0, dist));
              #endif
              // (Medium has the colours, the gloss and the puddles, without the relief or the ripples: 0.26 against 0.32
              // ms a screen of painted road, 3 Dec 2026)
              // dust: pale and matte over the road, its detail softened
              if (lk.b > 0.0) {
                float dd = lk.b * (0.75 + 0.25 * h3) * 0.85;
                wKeep *= 1.0 - dd; wAdd = mix(wAdd, vec3(0.34, 0.27, 0.19) * (0.9 + 0.2 * h1), dd);
                rough = mix(rough, 0.97, dd); tn.xy *= 1.0 - 0.6 * dd; grain *= 1.0 - 0.6 * dd;
              }
              #if GROUND_DETAIL > 1
              if (lk.g > 0.0) {
                float lfK = 1.0 - smoothstep(0.012, 0.03, lpx);
                if (lfK > 0.0) {
                  // (heaped and opaque as the leaves under trees: ROAD_LEAVES; their far look is the tint below)
                  vec3 lc = vec3(0.0); vec2 lg = vec2(0.0);
                  float la = leafPile(wxz, min(0.95, lk.g * 1.1), lpx, 0.0, V, dPx, dPy, lc, lg);
                  wKeep *= 1.0 - la; wAdd = mix(wAdd, lc, la); grain = mix(grain, lg, la); rough = mix(rough, 0.82, la); leafCov = max(leafCov, la);
                }
                wKeep *= 1.0 - lk.g * 0.4 * (1.0 - lfK); wAdd = mix(wAdd, vec3(0.2, 0.12, 0.055), lk.g * 0.4 * (1.0 - lfK));
              }
              #else
              wKeep *= 1.0 - lk.g * 0.4; wAdd = mix(wAdd, vec3(0.2, 0.12, 0.055), lk.g * 0.4);
              #endif
              // wet: darker and glossy, then water standing in the low spots, joining up as it gets wetter
              if (lk.r > 0.0) {
                float w = clamp(lk.r * (0.7 + 0.6 * (1.0 - hb)), 0.0, 1.0), damp = smoothstep(0.0, 0.5, w);
                wMul *= mix(1.0, earth ? 0.55 : 0.65, damp); wAdd *= mix(1.0, 0.6, damp);
                // the water fills the pores, the cracks and the joints: their relief goes under it (left standing, every
                // crack's groove and every stone of the asphalt caught the sky once the surface was glossy: white lines
                // and a frosted road, 3 Dec 2026)
                float film = damp * (earth ? 0.4 : 1.0);
                slope *= 1.0 - 0.8 * film; tn.xy *= 1.0 - 0.7 * film; grain *= 1.0 - 0.7 * film;
                // (damp earth soaks it up, a paved surface keeps a film: as the terrain's. In proportion to how rough it
                // was: a crack or a joint full of wet dust stays rougher than the stones round it; one gloss for all of it
                // made the flat crack floors mirror the sky)
                rough = mix(rough, rough * (earth ? 0.78 : 0.5), smoothstep(0.1, 0.6, w));
                accraSpec = mix(accraSpec, earth ? 0.6 : 0.85, damp);
                // (only in the hollows: a third of the ground at the wettest), a soaked rim round each; the water as
                // reflective as water is and stirred a little (as the terrain's: src/render/terrain.ts)
                float px = w * 0.55 + hol - 1.08;
                float pool = smoothstep(0.0, 0.05, px), rim = smoothstep(-0.14, 0.0, px) * (1.0 - pool);
                wMul *= (1.0 - 0.45 * pool) * (1.0 - 0.3 * rim); wAdd *= 1.0 - 0.6 * pool;
                if (earth) wAdd += vec3(0.05, 0.035, 0.022) * pool;
                if (pool > 0.0) {
                  rough = mix(rough, 0.05, pool); tn.xy *= 1.0 - pool; slope *= 1.0 - pool;
                  #if GROUND_DETAIL > 1
                  grain = mix(grain, (vec2(gvn(wxz * 5.0, 81), gvn(wxz * 5.0, 82)) - 0.5) * 0.05, pool);
                  #else
                  grain *= 1.0 - pool;
                  #endif
                  accraSpec = mix(accraSpec, 0.5, pool);
                }
              }
            }
          }`;

/** Precast kerbstones (layer 10, with road wear): vRd = metres along the kerb, back from the road face, above the road. */
const KERB_MAIN = /* glsl */ `
          if (kerb) {
            vec3 paint = vColor.rgb; diffuseColor.rgb = vec3(1.0);    // the colour is the paint (black = bare concrete)
            float ks = vRd.x / 0.915, ku = floor(ks), kh = vRd.z, ko = vRd.y;
            float pxk = max(fwidth(vRd.x), 1e-4);
            float jointK = lineCov((0.5 - abs(ks - ku - 0.5)) * 0.915, 0.012, pxk);
            float fine = 1.0 - smoothstep(0.01, 0.06, pxk);
            vec2 kp = vec2(vRd.x, ko + kh);                     // along the stone and round its section
            float n1 = in2(kp * vec2(1.3, 9.0), 5), n2 = 0.5, n3 = 0.5;
            if (fine > 0.0) { n2 = mix(0.5, in2(kp * vec2(9.0, 40.0), 6), fine); n3 = mix(0.5, in2(kp * vec2(31.0, 120.0), 7), fine); }
            float unit = ih(ivec2(int(ku), 77));
            vec3 conc = base * (0.84 + 0.26 * unit) * (0.9 + 0.2 * n1);
            vec3 col = conc;
            float nose = smoothstep(0.1, 0.145, kh) * (1.0 - smoothstep(0.03, 0.09, ko));    // the rounded top edge takes the knocks
            if (paint.r + paint.g + paint.b > 0.02) {
              // painted block by block; the paint goes from the nose first, chips anywhere, thins with the stone's age
              vec3 pc = mod(ku, 2.0) > 0.5 ? vec3(0.022, 0.022, 0.024) : paint;
              float keep = smoothstep(0.0, 0.14, n1 * 0.35 + n2 * 0.4 + n3 * 0.25 - mix(0.22, 0.5, nose) - 0.22 * unit + 0.14);
              col = mix(conc * 0.92, pc * (0.8 + 0.25 * n1), keep);
              rough = mix(rough, 0.6, keep);
            }
            col = mix(col, conc * 1.25, smoothstep(0.62, 0.8, n2 * 0.5 + n3 * 0.5) * nose * 0.8);     // chipped arris: fresh concrete
            // grime: dark at the foot where water and dust sit, tyre scuffs on the face, dust on the top
            col *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.07, kh)) * (0.5 + 0.5 * n1);
            col = mix(col, vec3(0.018), smoothstep(0.6, 0.85, in2(vec2(vRd.x * 0.7, 3.0), 9)) * smoothstep(0.02, 0.06, kh) * (1.0 - smoothstep(0.1, 0.14, kh)) * (0.4 + 0.6 * n2) * 0.6);
            if (top) col = mix(col, vec3(0.32, 0.205, 0.125), smoothstep(0.35, 0.8, wn(vRel.xz, 0.375, 3) * 0.6 + n2 * 0.4) * 0.3);
            base = col * (1.0 - 0.75 * jointK);
            // each stone bedded a little differently
            tn = normalize(tn + vec3((unit - 0.5) * 0.09, (ih(ivec2(int(ku), 78)) - 0.5) * 0.09, 0.0));
          }`;

/**
 * Interlocking concrete block paving, drawn procedurally so the joints stay crisp at your feet and fade cleanly with
 * distance. The pavers layer's vertex colour carries the pattern (src/gen/roadKinds.ts paverParams): laying direction,
 * pattern (0 herringbone 200 x 100 mm, 1 zig-zag "uni" 225 x 112.5 mm, 2 stretcher bond), colour scheme and tone.
 * Pattern coordinates are relative to the floating origin, reduced by the pattern's period (in double precision terms:
 * the large origin term is wrapped before it meets the per-fragment term), and brick ids are made global again so the
 * per-brick colours never change when the origin moves.
 */
const PAVERS_GLSL = /* glsl */ `
  uint pvHash(ivec3 v){ uvec3 u = uvec3(v) * uvec3(1664525u, 22695477u, 2891336453u);
    uint h = u.x ^ (u.y >> 3u) ^ (u.z << 7u); h ^= h >> 16u; h *= 2246822519u; h ^= h >> 13u; h *= 3266489917u; h ^= h >> 16u; return h; }
  float pvRand(ivec3 v, uint salt){ return float(pvHash(v + ivec3(int(salt) * 7919, int(salt) * 104729, 0)) & 65535u) / 65535.0; }
  // herringbone of 2 x 1 bricks (units): lattice (1,1), (2,-2); tile A = [0,2]x[0,1] horizontal, B = [0,1]x[1,3] vertical.
  // returns the distance to the brick's edge (units), the outward direction to that edge, and the brick id (m, n, type)
  float pvHerring(vec2 p, out vec2 dir, out ivec3 id){
    vec2 mn = floor(vec2((p.x + p.y) * 0.5, (p.x - p.y) * 0.25));
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 c = mn + vec2(float(i), float(j));
      vec2 q = p - vec2(c.x + 2.0 * c.y, c.x - 2.0 * c.y);
      vec4 e = vec4(-1.0);
      if (q.x >= 0.0 && q.x <= 2.0 && q.y >= 0.0 && q.y <= 1.0) { e = vec4(q.x, 2.0 - q.x, q.y, 1.0 - q.y); id = ivec3(c, 0); }
      else if (q.x >= 0.0 && q.x <= 1.0 && q.y >= 1.0 && q.y <= 3.0) { e = vec4(q.x, 1.0 - q.x, q.y - 1.0, 3.0 - q.y); id = ivec3(c, 1); }
      if (e.x >= 0.0) {
        float d = min(min(e.x, e.y), min(e.z, e.w));
        dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
        return d;
      }
    }
    dir = vec2(0.0); id = ivec3(0); return 1.0;
  }
  // running bond of 2 x 1 bricks along x, every other row shifted half a brick
  float pvStretcher(vec2 p, out vec2 dir, out ivec3 id){
    float r = floor(p.y);
    float x = p.x + mod(r, 2.0);
    float col = floor(x * 0.5);
    float fx = x - col * 2.0, fy = p.y - r;
    vec4 e = vec4(fx, 2.0 - fx, fy, 1.0 - fy);
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    id = ivec3(int(col), int(r), 2);
    return d;
  }
  // zig-zag "uni" pavers: 2 x 1 units with wavy long sides (two waves a side), rows shifted half a brick
  float pvUni(vec2 p, out vec2 dir, out ivec3 id){
    float w = abs(fract(p.x * 1.0 + 0.25) - 0.5) * 2.0 - 0.5;        // triangle wave, period 1 unit (half a brick)
    float amp = 0.11;
    float y = p.y - amp * w;
    float r = floor(y);
    float x = p.x + mod(r, 2.0);
    float col = floor(x * 0.5);
    float fx = x - col * 2.0, fy = y - r;
    // the wave makes the long-side distance shorter by its slope: scale by cos(atan(2 * 2 * amp))
    float k = 0.75;
    vec4 e = vec4(fx, 2.0 - fx, fy * k, (1.0 - fy) * k);
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    id = ivec3(int(col), int(r), 3);
    return d;
  }
  // basketweave: 2 x 2 squares of two bricks, laid along x and across it square by square
  float pvBasket(vec2 p, out vec2 dir, out ivec3 id){
    vec2 c = floor(p * 0.5), q = p - c * 2.0;
    bool along = mod(c.x + c.y, 2.0) < 0.5;
    vec4 e; float r;
    if (along) { r = floor(q.y); float fy = q.y - r; e = vec4(q.x, 2.0 - q.x, fy, 1.0 - fy); id = ivec3(int(c.x) * 2 + int(r), int(c.y), 4); }
    else { r = floor(q.x); float fx = q.x - r; e = vec4(fx, 1.0 - fx, q.y, 2.0 - q.y); id = ivec3(int(c.x) * 2 + int(r), int(c.y), 5); }
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    return d;
  }
  // square concrete slabs, 400 mm (four units), in a grid; their joints drawn as the blocks' are (a unit is 0.1 m)
  float pvSlab(vec2 p, out vec2 dir, out ivec3 id){
    vec2 c = floor(p * 0.25), q = p - c * 4.0;
    vec4 e = vec4(q.x, 4.0 - q.x, q.y, 4.0 - q.y);
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    id = ivec3(int(c.x), int(c.y), 6);
    return d * 0.5;                                    // (a slab's chamfer and joint read at the blocks' widths)
  }
  // stack bond: 2 x 1 bricks in straight rows and columns
  float pvStack(vec2 p, out vec2 dir, out ivec3 id){
    float r = floor(p.y), col = floor(p.x * 0.5);
    float fx = p.x - col * 2.0, fy = p.y - r;
    vec4 e = vec4(fx, 2.0 - fx, fy, 1.0 - fy);
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    id = ivec3(int(col), int(r), 7);
    return d;
  }`;

/** origin-relative world position (exact: the origin is a multiple of 512 m) */
const VERT_REL = /* glsl */ `
  vRel = (modelMatrix * vec4(transformed, 1.0)).xyz - uOrigin;`;

/**
 * Beyond the terrain's finest LOD the terrain mesh is coarser than the roads draped on its 7.8 m grid, and in hollows its
 * chords pass above the road; a lift growing with distance (under a pixel at that range) keeps the road on top.
 */
const FAR_LIFT = /* glsl */ `
  transformed.y += max(length((modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition) - 500.0, 0.0) * 0.0005; /* core: room 2 */`;

/** Terrain and road surfaces skip pixels inside open drains (drawn after the mask). */
export function applyDrainCut(m: THREE.Material): void { stencilCut(m); }

/**
 * The roads' grass (layer 11: planted medians, the drawn roads' verges, medians and islands) as the terrain's
 * (Kobina, 22 Oct 2026: "the medians ... don't use the grass texture that looks like grass at close ups and also has a
 * grass shader"; terrain.ts, grassGlsl.ts): the grass class's ground scan with its anti-tiling sample and normal, the
 * grass shader's green in its patches over the dry season's straw, as much of it as the terrain's grass covers, darker
 * in the blades' shade within their reach, and with grass level 2 the grain drawn out along the wind and the gusts. The
 * blades stand on it there (grass.ts: road grass is wild grass to the blades' field). It costs the four fetches of the
 * scan it replaces (two albedo, a normal and its mean; the road scan is not fetched for it) and the grass noise.
 */
const GRASS_MAIN = /* glsl */ `
          if (turf) {
            vec2 gw = vec2(wxz.x, -wxz.y);                      // (map axes: grassGlsl.ts)
            float lush = grassLush(uGrass.y), gpch = grassPatch(gw);
            // (the terrain lays the green over its photograph's dry-season straw as far as the grass covers; here the
            // straw, its light and dark in patches as the photograph's, and drier patches where the island is walked on)
            float gdry = smoothstep(0.45, 0.75, rnoise(gw * 0.083 + 41.0));
            vec3 straw = mix(vec3(0.2, 0.17, 0.085), vec3(0.24, 0.18, 0.1), gdry) * (0.85 + 0.3 * rnoise(gw * 0.21 + 3.0));
            float gcov = grassCover(1.0, gpch, lush) * (1.0 - 0.45 * gdry);
            #if GRASS_CANOPY > 0
            gcov = grassSeen(gcov, max(V.y, 0.0));          // (a layer of blades: from low down more of it green)
            grsCanopy = 1.0 - 0.5 * uWet;
            #endif
            vec3 gc = mix(straw, grassGreen(gpch, lush) * (0.9 + 0.25 * rnoise(gw * 0.6 + 9.0)), gcov);
            gc = grassStraw(gc, grassWither(gw, uGDryR));      // (Road grass's withering)
            tn = vec3(0.0, 0.0, 1.0);
            if (uGrOn > 0.5) {
              // (anti-tiled as the terrain's grass: src/render/antiTile.ts)
              vec2 guv = vec2(vRel.x, -vRel.z) / ${GRASS_TILE.toFixed(2)} + uGrOff.xz;
              vec2 gDx = dFdx(vRel.xz) * vec2(1.0, -1.0) / ${GRASS_TILE.toFixed(2)}, gDy = dFdy(vRel.xz) * vec2(1.0, -1.0) / ${GRASS_TILE.toFixed(2)};
              AtS gat = roadAt(guv, gw / ${GRASS_TILE.toFixed(2)});
              vec3 ga; AT_ALB(ga, gat, uGrAlb, ${GRASS_LAYER}.0, gDx, gDy);
              vec3 gmean = textureLod(uGrAlb, vec3(0.5, 0.5, ${GRASS_LAYER}.0), 12.0).rgb;
              float gl = dot(ga, vec3(0.2126, 0.7152, 0.0722)), gml = max(dot(gmean, vec3(0.2126, 0.7152, 0.0722)), 0.02);
              vec3 gm = clamp(mix(vec3(gl / gml), ga / max(gmean, vec3(0.02)), 0.35), 0.3, 2.2);
              // (as the terrain's splat: a little stronger up close, gone before it can alias)
              float gnear = fadeK(uFade[FADE_SCAN_NEAR], dist, FADE_M(gw)), gs = mix(0.75, 1.0, gnear) * (1.0 - smoothstep(300.0, 500.0, dist));
              gc *= mix(vec3(1.0), gm, gs);
              vec4 gn4; AT_NRM1(gn4, gat, uGrNrm, ${GRASS_LAYER}.0, gDx, gDy);
              vec3 gn = vec3(gn4.xy, gn4.z * 2.0 - 1.0);
              tn = normalize(vec3(gn.xy * gs * mix(0.55, 1.0, gnear), max(gn.z, 0.2)));
            }
            if (uGrass.z > 0.0) gc *= mix(0.72, 1.0, smoothstep(uGrass.z * 0.45, uGrass.z, dist));
            #if GRASS > 1
            vec2 wdir = uWindAir.xy;
            float gust = grassGust(gw, uGrass.x);
            gc *= 1.0 + (0.24 * gust - 0.1) * uGrass.w * uWindAir.z;
            float gNear = fadeK(uFade[FADE_BLADES], dist, FADE_M(gw));
            if (gNear > 0.0) {
              vec2 bp = vec2(dot(gw, vec2(-wdir.y, wdir.x)) * 11.0, dot(gw, wdir) * 2.6 + gust * 1.5);
              float blade = grsNoise(bp) * 0.6 + grsNoise(bp * 2.7 + 7.3) * 0.4;
              gc *= 1.0 + (blade - 0.5) * 0.55 * gNear;
              tn = normalize(tn + vec3(wdir * (blade - 0.5) * 0.5 * gNear, 0.0));
            }
            tn = normalize(tn + vec3(wdir * (gust - 0.5) * 0.22, 0.0));
            #endif
            #if GRASS_CANOPY > 1
            { // tufts and hollows (grassGlsl.ts)
              vec3 gt = grassTufts(gw, dist * 0.0011 * inversesqrt(max(V.y, 0.05)), max(V.y, 0.0), 1.0);
              tn = normalize(tn - vec3(gt.xy, 0.0));
              gc *= gt.z;
            }
            #endif
            base = gc; rough = 0.94; macro = 0.5; orm = vec3(1.0);
          }`;

/** `wear`: Quality.roadWear (0 off, 1 road wear and kerbstones, 2 with close-range relief); `grass`: Quality.grass
 *  (0 the roads' grass on the laterite scan, 1 the terrain's grass, 2 with its grain and gusts: GRASS_MAIN); `relief`:
 *  Quality.dirtRelief, the steps the earth and gravel's relief takes through their height (0: none, no code); `stone`:
 *  Quality.stone, Quality.stoneRelief and the technique (src/surface/stone.ts ST_METHOD); `clean`: a place without the city's weather on its concrete
 *  and paving (other pours, damp, laterite dust: a project's own roads, src/roads/own) */
export function createRoadMaterial(u: RoadUniforms, shared: SharedUniforms, wear = 0, grass = 0, relief = 0, canopy = 0, ground = 0, stone: [number, number, number] = [0, 0, 3], ballast = 0, clean = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  stencilCut(m);
  const gc = grass > 0 ? canopy : 0;
  const gd = Math.max(0, Math.min(2, Math.round(ground)));
  const [st, stRelief, stMethod] = stone[0] > 0 ? stone : [0, 0, 3];
  m.defines = { ...m.defines, ROAD_WEAR: wear, GRASS: grass, GRASS_CANOPY: gc, DIRT_RELIEF: relief, BALLAST: ballast, GROUND_DETAIL: gd, TREE_LEAVES: u.uCan.value ? 1 : 0, STONE: st, ST_RELIEF: stRelief, ST_METHOD: stMethod, CRACK_NET: u.uCrackNet.value ? 1 : 0, ...(clean && { PLACE_CLEAN: 1 }) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight, uHaze: shared.uHaze, uGrass: shared.uGrass }, grassWind, grassDry, streetLightUniforms(shared), turfMask);
    wetPatch(sh, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute float aLayer;
        flat varying float vLayer;
        varying vec3 vRel;
        uniform vec3 uOrigin;
        #if ROAD_WEAR > 0
        attribute vec4 aRd;
        varying vec4 vRd;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLayer = aLayer;${FAR_LIFT}${VERT_REL}
        #if ROAD_WEAR > 0
        vRd = aRd;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2DArray uAlbedo;
        uniform sampler2DArray uNormal;
        uniform sampler2DArray uOrm;
        ${TURF_MASK_GLSL}
        uniform float uTex;
        uniform vec3 uOff[${NL}];
        uniform float uTile[${NL}];
        uniform vec3 uFlat[${NL}];
        uniform vec3 uTint[${NL}];
        uniform float uReliefFar;
        uniform vec2 uBalast;
        float balSun = 1.0;                             // how much of the sun the ballast's own stones let by
        uniform vec3 uOrigin;
        uniform float uNight;
        uniform float uTime;
        uniform float uHeat;
        ${HAZE_PARS}
        flat varying float vLayer;
        varying vec3 vRel;
        ${NOISE}
        ${ROAD_AT}
        ${CRACK_SITE}
        #if CRACK_NET > 0
        ${CRACK_NET_GLSL}
        #endif
        ${RIPRAP_GLSL}
        #if STONE > 0
        #define ST_N uNormal
        ${STONE_GLSL}
        #endif
        ${PAVERS_GLSL}
        #if GROUND_DETAIL > 0
        uniform sampler2D uLook;
        uniform vec4 uLookR;
        uniform float uLookOn;
        ${GROUND_PARS}
        ${DIRT_TONE}
        #endif
        #if ROAD_WEAR > 0 || GROUND_DETAIL > 0
        ${WEAR_NOISE}
        #endif
        #if GROUND_DETAIL > 0
        #define CWN(p) nz4(p, 37).r
        #define CWB(p) vec2(nz4(p, 41).g, nz4((p) * 0.25, 43).b)
        #define CWH(c) gdh(ivec2(c), 61)
        ${CONC_WEATHER_GLSL}
        #endif
        #if ROAD_WEAR > 0
        varying vec4 vRd;
        uniform sampler2D uGrainTex;
        ${WEAR_PARS}
        #endif
        #if GRASS > 0
        uniform vec4 uGrass;
        uniform vec4 uGDryR;
        uniform vec4 uWindAir;
        uniform mediump sampler2DArray uGrAlb;
        uniform mediump sampler2DArray uGrNrm;
        uniform float uGrOn;
        uniform vec3 uGrOff;
        ${GRASS_GLSL}
        #if GRASS_CANOPY > 0
        ${GRASS_CANOPY_GLSL}
        #endif
        #endif
        #if GROUND_DETAIL > 1
        ${ROAD_LEAVES}
        #endif
        ${STREETLIGHT_GLSL}`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));      // by day the night texture is not read`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if BALLAST >= 12
        reflectedLight.directDiffuse *= balSun; reflectedLight.directSpecular *= balSun;
        #endif`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #if GRASS_CANOPY > 0
        grsCanopy = 0.0;
        #endif
        {
          int li = int(vLayer + 0.5);
          bool panel = li == 9;                        // precast retaining-wall panels: the clean concrete scan plus joints
          bool kerb = li == 10;                        // precast kerbstones: the same scan, units and paint drawn here
          bool turf = li == 11;                        // grass on a median island: the laterite scan's grain, in green
          // (the medians edited in the editor, grassGlsl.ts turfMask: their grass where their outlines are now, on any
          // road surface but kerbs, panels, paving and the like; bare earth, the laterite's, where they were)
          {
            float tmk = turfMaskAt(vRel.xz + uOrigin.xz);
            if (tmk >= 0.0 && (li <= 4 || li == 6 || li == 7 || li == 8 || li == 11 || li == 13)) turf = tmk > 0.5;
            // (another surface's vertex colour is its own tint, not the grass's)
            if (turf && li != 11) diffuseColor.rgb = vec3(1.0);
          }
          bool pitch = li == 12;                       // stone pitching on a railway bank: the old concrete scan's grain, stones drawn here
          bool tactile = li == 14;                     // blister paving at a dropped kerb: the clean concrete scan, domes drawn here
          bool ballast = li == 15;                     // a railway's ballast: Poly Haven's gravel_stones, the array's eleventh layer
          bool riprap = li == 16;                      // grouted riprap on a bridge's retaining wall: stones drawn here, on the old concrete scan
          bool pav = li == 5;                          // block paving: drawn here, each block a patch of the clean concrete scan
          bool timber = li == 17;                      // timber boards at a level crossing: drawn here, on the old concrete scan's grain
          if (panel || kerb || tactile || pav) li = 8;
          if (turf || li == 11) li = 6;
          if (pitch || riprap || timber) li = 4;
          if (ballast) li = 10;
          if (li == 13) li = 9;                        // rough laterite: its own scan, the array's tenth layer
          float lay = float(li);
          float tile = uTile[li];
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);     // flat geometric normal, world space
          vec2 uv; vec3 T, B;
          bool top = abs(nW.y) > 0.6;
          bool under = nW.y < -0.6;                    // a soffit: a floor's coordinates, not a floor's wear
          if (top) { uv = vec2(vRel.x, -vRel.z) / tile + uOff[li].xz; T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, -1.0); }
          else if (abs(nW.x) > abs(nW.z)) { uv = vec2(vRel.z / tile + uOff[li].y, vRel.y / tile); T = vec3(0.0, 0.0, 1.0); B = vec3(0.0, 1.0, 0.0); }
          else { uv = vec2(vRel.x / tile + uOff[li].x, vRel.y / tile); T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
          // (the plain coordinate's derivatives, for every fetch of the scan: the places' shifts and the blocks' patches
          // jump, and would pick a coarser mip along their edges)
          vec2 uDx = dFdx(uv), uDy = dFdy(uv);
          vec2 wxz = vRel.xz + uOrigin.xz;                                  // only for low-frequency noise
          // block paving's pattern first: each block takes its own patch of the concrete scan (an offset per block), so
          // the fetches every layer makes give the blocks their grain, pores and wear (Kobina, 25 Oct 2026: "close up
          // pavement blocks texture"); the joints hide the seams between patches
          float pvD = 1.0, pvCa = 1.0, pvSa = 0.0, pvFw = 1.0; vec2 pvDir = vec2(0.0); ivec3 pvId = ivec3(0); int pvPat = 0, pvScheme = 0;
          if (pav) {
            vec3 prm = vColor.rgb;
            float ang = prm.r * 3.14159265, pg = floor(prm.g * 255.0 + 0.5);
            pvPat = int(pg / 64.0) + 4 * int(mod(pg, 4.0)); pvScheme = int(mod(pg, 64.0) / 4.0);
            if (pvPat == 3) { pvPat = 0; ang += 0.78539816; }       // herringbone laid at 45 degrees to the kerb
            pvCa = cos(ang); pvSa = sin(ang);
            mat2 R = mat2(pvCa, -pvSa, pvSa, pvCa);                 // map axes -> laying axes (x along the long side)
            float U = pvPat == 1 ? 0.1125 : 0.1;                    // a unit: half a brick's length
            vec2 per = pvPat == 1 ? vec2(0.45, 0.225) : vec2(0.4, 0.4);
            vec2 C = R * vec2(uOrigin.x, -uOrigin.z);
            vec2 K = floor(C / per);
            vec2 p = (R * vec2(vRel.x, -vRel.z) + (C - K * per)) / U;
            pvD = pvPat == 0 ? pvHerring(p, pvDir, pvId) : pvPat == 1 ? pvUni(p, pvDir, pvId) : pvPat == 4 ? pvBasket(p, pvDir, pvId)
              : pvPat == 5 ? pvSlab(p, pvDir, pvId) : pvPat == 6 ? pvStack(p, pvDir, pvId) : pvStretcher(p, pvDir, pvId);
            ivec2 k = ivec2(K);
            // global brick id: a period shift is a whole number of lattice steps
            if (pvPat == 0) pvId.xy += ivec2(2 * k.x + 2 * k.y, k.x - k.y);
            else if (pvPat == 1) pvId.xy += ivec2(2 * k.x, 2 * k.y);
            else if (pvPat == 4) pvId.xy += ivec2(2 * k.x, 2 * k.y);
            else if (pvPat == 5) pvId.xy += k;
            else pvId.xy += ivec2(2 * k.x, 4 * k.y);
            pvFw = length(fwidth(p));                               // units per pixel
            if (top) uv += vec2(pvRand(pvId, 11u), pvRand(pvId, 12u)) * 7.0;
          }
          // never the scan plainly: the hex grid's cells round the pixel each read it shifted and turned their own way
          // (src/render/antiTile.ts; on an upright face, cells along the face and up it). Paving blocks read it plainly:
          // each block has its own patch of it already. The relief below steps through the strongest cell's height and
          // moves every cell by what it found
          vec2 wuv = (top ? vec2(wxz.x, -wxz.y) : vec2(abs(nW.x) > abs(nW.z) ? wxz.y : wxz.x, vRel.y)) / tile;
          vec2 uvB = uv;
          AtS at; if (pav) at = atPlain(uv); else at = roadAt(uv, wuv);     // (no ?: on a struct in WebGL)
          vec2 uv0, rD; atDom(at, uv0, rD);
          uv = uv0;
          #if BALLAST > 0
          // a railway's ballast, its bank however steep (Quality.ballast; docs/research/train): the view ray stepped down
          // through the stones to the one it meets, then (12 steps and up) from there towards the sun, for the shade the
          // stones throw on each other
          if (ballast) {
            vec3 toC = cameraPosition - (vRel + uOrigin);
            float dC = length(toC), relF = 1.0 - smoothstep(uBalast.x * 0.5, uBalast.x, dC);
            if (relF > 0.0) {
              vec3 Vw = toC / max(dC, 1e-3);
              vec3 Vt = vec3(dot(Vw, T), dot(Vw, B), dot(Vw, nW));
              float depthM = uBalast.y * relF;
              vec2 dTot = atRot(rD, -Vt.xy / max(Vt.z, 0.25) * depthM / tile);
              vec2 gx = atRot(rD, uDx) * 1.5, gy = atRot(rD, uDy) * 1.5;
              float ns = max(3.0, floor(float(BALLAST) * mix(1.0, 0.5, clamp(Vt.z, 0.0, 1.0)) * mix(0.5, 1.0, relF)));
              vec2 dS = dTot / ns, cuv = uv;
              float hL = 1.0, hS = textureGrad(uNormal, vec3(uv, lay), gx, gy).b, pH = hS, pL = hL;
              for (int i = 0; i < BALLAST; i++) {
                if (hS >= hL || float(i) >= ns) break;
                pH = hS; pL = hL;
                hL -= 1.0 / ns; cuv += dS;
                hS = textureGrad(uNormal, vec3(cuv, lay), gx, gy).b;
              }
              float a = hS - hL, b = pH - pL, k = clamp(a / max(a - b, 1e-4), 0.0, 1.0);
              uv = cuv - dS * k;
              #if BALLAST >= 12 && NUM_DIR_LIGHTS > 0
              vec3 Sw = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
              vec3 St = vec3(dot(Sw, T), dot(Sw, B), dot(Sw, nW));
              if (St.z > 0.05) {
                float h0 = mix(hL, hL + 1.0 / ns, k);
                vec2 sS = atRot(rD, St.xy / max(St.z, 0.25) * depthM / tile) * (1.0 - h0) / 4.0;
                float up = (1.0 - h0) / 4.0, sh = 0.0;
                for (int i = 1; i <= 4; i++) sh = max(sh, (textureGrad(uNormal, vec3(uv + sS * float(i), lay), gx, gy).b - h0 - up * float(i)) * (1.25 - 0.2 * float(i)));
                balSun = 1.0 - relF * 0.85 * smoothstep(0.02, 0.22, sh);
              }
              #endif
            }
          }
          #endif
          #if DIRT_RELIEF > 0
          // the relief of earth and gravel close up: the view ray steps down through the scan's height (its normal map's
          // blue) until it meets the ground, and every fetch below takes the point it met (parallax occlusion)
          if (top && (li == 6 || li == 7 || li == 9 || (li == 10 && BALLAST == 0)) && !turf) {
            vec3 toC = cameraPosition - (vRel + uOrigin);
            float dC = length(toC);
            float relF = 1.0 - smoothstep(uReliefFar * 0.55, uReliefFar, dC);
            if (relF > 0.0) {
              vec3 Vw = toC / max(dC, 1e-3);
              vec3 Vt = vec3(dot(Vw, T), dot(Vw, B), dot(Vw, nW));
              float depthM = (li == 10 ? ${RELIEF_M[10]} : li == 9 ? ${RELIEF_M[9]} : li == 7 ? ${RELIEF_M[7]} : ${RELIEF_M[6]}) * relF;
              // (in the strongest cell's turned coordinate)
              vec2 dTot = atRot(rD, -Vt.xy / max(Vt.z, 0.3) * depthM / tile);
              // (the height read a mip coarser than the colour: the relief's shape, not its grain, and half the bandwidth)
              vec2 gx = atRot(rD, uDx) * 2.0, gy = atRot(rD, uDy) * 2.0;
              #if DIRT_RELIEF <= 2
              // High: offset mapping, the point the ray reaches at the depth the height says, refined once (two reads,
              // no occlusion: stones stand out, nothing hides behind them)
              vec2 cuv = uv;
              for (int i = 0; i < DIRT_RELIEF; i++) cuv = uv + dTot * (1.0 - textureGrad(uNormal, vec3(cuv, lay), gx, gy).b);
              uv = cuv;
              #else
              // Ultra: the ray steps down until it meets the ground. As many steps as the view needs: the full count at a
              // grazing angle close up, a third looking down or at the end of the range, where the parallax is a few texels
              float ns = max(3.0, float(DIRT_RELIEF) * mix(1.0, 0.35, clamp(Vt.z, 0.0, 1.0)) * mix(0.5, 1.0, relF));
              vec2 dS = dTot / ns;
              float hL = 1.0, hS = textureGrad(uNormal, vec3(uv, lay), gx, gy).b, pH = hS, pL = hL;
              vec2 cuv = uv;
              for (int i = 0; i < DIRT_RELIEF; i++) {
                if (hS >= hL || float(i) >= ns) break;
                pH = hS; pL = hL;
                hL -= 1.0 / ns; cuv += dS;
                hS = textureGrad(uNormal, vec3(cuv, lay), gx, gy).b;
              }
              // (between the last step above the ground and the first below it)
              float a = hS - hL, b = pH - pL;
              uv = cuv - dS * clamp(a / max(a - b, 1e-4), 0.0, 1.0);
              #endif
            }
          }
          #endif
          vec2 rlf = atRotT(rD, uv - uv0);                                     // the relief's step, on uv's axes
          atShift(at, rlf);
          float sPx = max(length(dFdx(vRel)), length(dFdy(vRel)));          // metres a pixel on this face
          // (the roads' grass is the terrain's: GRASS_MAIN fetches its own, not the road scan)
          #if GRASS > 0
          bool grassy = turf;
          #else
          bool grassy = false;
          #endif
          // the scan in its cells, blended by their own brightness; the normal and the ORM from every cell that shows
          // where it can be seen (a pixel under 6 cm), else from the strongest
          vec3 alb = vec3(0.17), orm = vec3(1.0);
          // Worn asphalt pays for its wear here: its stretch tones, dust and wheel tracks give the surface its
          // large-scale variation, and the exposed aggregate is its close-range detail, so it does without the macro
          // noise and the three close-range detail samples.
          #if ROAD_WEAR > 0
          bool worn = (top && li <= 2) || grassy;
          #else
          bool worn = grassy;
          #endif
          // (the normal's blue is the scan's height: z from x and y)
          vec3 tn = vec3(0.0, 0.0, 1.0);
          float scanH = 0.5;
          if (!grassy) {
            AT_ALB(alb, at, uAlbedo, lay, uDx, uDy);
            vec4 nt, o4;
            if (sPx < 0.06) { AT_TEX3(o4, at, uOrm, lay, uDx, uDy); AT_NRM3(nt, at, uNormal, lay, uDx, uDy); }
            else { AT_TEX1(o4, at, uOrm, lay, uDx, uDy); AT_NRM1(nt, at, uNormal, lay, uDx, uDy); }
            orm = o4.rgb;
            tn.xy = nt.xy; tn.z = sqrt(max(0.04, 1.0 - dot(tn.xy, tn.xy))); scanH = nt.z;
          }
          #if BALLAST > 0
          if (ballast) {
            // the hollows between the stones in their shade, the stones' own form stronger than the scan's (lit from everywhere);
            // at the foot earth lies in the gaps between the lowest stones, never over them (the vertex colour's blue: 1 at the
            // crest, 0.54 at the foot). Not cut out to the ground: a discard would slow every road
            float nearK = 1.0 - smoothstep(0.012, 0.05, sPx);
            float low = clamp((1.0 - vColor.b) / 0.46, 0.0, 1.0);
            alb *= mix(1.0, 0.42 + 0.95 * smoothstep(0.12, 0.75, scanH), 0.35 + 0.65 * nearK);
            tn = normalize(vec3(tn.xy * mix(1.0, 1.7, nearK), tn.z));
            float fill = low * 0.95 - 0.38 + (rnoiseT(vRel.xz * 2.0 + mod(uOrigin.xz * 2.0, 256.0), 256.0) - 0.5) * 0.5;
            float ek = smoothstep(-0.12, 0.12, fill - scanH);
            if (low > 0.2 && ek > 0.0) {
              vec2 euv = vec2(vRel.x, -vRel.z) / uTile[6] + uOff[6].xz;
              AtS eat = roadAt(euv, vec2(wxz.x, -wxz.y) / uTile[6]);
              vec3 ea; vec2 eDx = vec2(dFdx(vRel.x), -dFdx(vRel.z)) / uTile[6], eDy = vec2(dFdy(vRel.x), -dFdy(vRel.z)) / uTile[6];
              AT_ALB(ea, eat, uAlbedo, 6.0, eDx, eDy);
              ea = ea * uTint[6]; ea = ${LAT_PULL('ea')}; ea = mix(vec3(dot(ea, vec3(0.3, 0.6, 0.1))), ea, 0.75) * vec3(0.62, 0.66, 0.6);
              alb = mix(alb, ea / max(uTint[10], vec3(0.01)), ek);
              tn = normalize(mix(tn, vec3(0.0, 0.0, 1.0), ek * 0.8));
            }
            diffuseColor.rgb = vec3(1.0);
          }
          #endif
          // (each on its own turned axes: on the map's, the value noise's lattice showed from the air as a grid of soft
          // squares over a laterite yard, 3 Dec 2026)
          float macro = worn ? 0.5 : rnoise(mat2(0.866, 0.5, -0.5, 0.866) * wxz * 0.021) * 0.6 + rnoise(mat2(0.469, -0.883, 0.883, 0.469) * wxz * 0.13) * 0.4;
          vec3 toCam = cameraPosition - (vRel + uOrigin);
          float dist = length(toCam);
          vec3 V = toCam / max(dist, 1e-3);
          bool asphalt = li <= 2;
          float rough = mix(0.92, clamp(orm.g * 1.05, 0.35, 1.0), uTex);
          // close range: a 4x detail sample of the same scan (about 1 mm a texel at your feet)
          // (how far each detail reaches: src/render/fade.ts, its line moved about by a noise fixed to the world)
          float fdM = FADE_M(wxz);
          float nearF = top && !worn ? fadeK(uFade[FADE_ROAD_GRAIN], dist, fdM) * uTex : 0.0;
          if (nearF > 0.0) {
            // (anti-tiled on its own grid of cells, a quarter the size: its coordinate four times the layer's, moved by
            // the relief as the layer's was)
            vec2 dU = (uvB + rlf) * 4.0 + 0.37;
            AtS dat; if (pav) dat = atPlain(dU); else dat = roadAt(dU, (wuv + rlf) * 4.0 + 0.37);
            vec2 dDx = uDx * 4.0, dDy = uDy * 4.0;
            vec3 dA; AT_ALB(dA, dat, uAlbedo, lay, dDx, dDy);
            vec3 dM = textureLod(uAlbedo, vec3(0.5, 0.5, lay), 12.0).rgb;
            float r = dot(dA, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(dM, vec3(0.2126, 0.7152, 0.0722)));
            alb *= mix(1.0, clamp(r, 0.5, 1.6), nearF * 0.55);
            vec4 dN4; AT_NRM3(dN4, dat, uNormal, lay, dDx, dDy);
            vec2 dN = dN4.xy;
            tn = normalize(vec3(tn.xy + dN * nearF * 0.7, tn.z));
          }
          vec3 wMul = vec3(1.0), wAdd = vec3(0.0); float wKeep = 1.0;
          vec2 slope = vec2(0.0), gS = vec2(1.0, 0.0), gT = vec2(0.0, 1.0);    // relief: slopes in road coordinates, the road's axes on the map
          vec2 grain = vec2(0.0);                                              // the aggregate's slope, on the map's axes
          #if GROUND_DETAIL > 1
          float leafCov = 0.0;                                                 // how much fallen leaves hide of the road
          #endif
          #if ROAD_WEAR > 0
${WEAR_MAIN}
          #else
          // cracking on worn and dusty asphalt, in patches; faded out before it can alias
          if (top && (li == 1 || li == 2) && dist < 60.0 && uTex > 0.5) {
            // pieces of 0.35 to 0.5 m in patches a few metres across, like real fatigue cracking (the block tile of the
            // networks, src/render/crackNet.ts, turned and moved for each place)
            vec2 cp = vRel.xz * 2.25;
            float wpx = fwidth(cp.x) + fwidth(cp.y);
            // (in the few cracked places only, as the wear's: CRACK_SITE; round ones, with no road coordinates here)
            float zs = (wpx < 0.3 ? crackSite(wxz.x, wxz.y, false, 17, li == 1 ? 0.7 : 0.45) : 0.0)
              * smoothstep(0.62 - 0.3 * uCrackLook.x, 0.8 - 0.3 * uCrackLook.x, rnoise(wxz * 0.11 + 3.1));
            float zone = zs * uCrackLook.z;
            #if CRACK_NET > 0
            if (zone > 0.0 && wpx < 0.3) {
              ivec2 pc = ivec2(floor(wxz / max(uCrackSite.x, 20.0))) + ivec2(17 * 7 + 330, 17 * 3);
              int k = int(csh(pc) * 8.0);
              vec2 way;
              vec3 cn = crackNet(uCnB, cnTurn(vRel.xz / ${CN.blockTile.toFixed(1)}, k) + vec2(csh(pc + ivec2(1, 0)), csh(pc + ivec2(0, 1))), true, way);
              float wd = 0.013 * uCrackLook.y * (0.6 + 0.4 * zs) * (1.0 - 0.6 * min(cn.y, 1.0));
              float crack = (cn.y < 1.5 ? cnLine(cn.x * ${CN.blockTexel.toFixed(4)}, wd, wpx / 2.25) * smoothstep(cn.y * 0.8, cn.y * 0.8 + 0.15, zs) : 0.0)
                * uCrackLook.z * (1.0 - smoothstep(25.0, 60.0, dist)) * (1.0 - smoothstep(0.12, 0.3, wpx));
              alb *= 1.0 - 0.42 * crack;
              rough = mix(rough, 1.0, crack * 0.5);
            }
            #endif
          }
          #endif
          // heat shimmer: hot asphalt seen at a grazing angle mirrors the sky in wavering patches (daytime)
          float mir = 0.0;
          if (top && asphalt && uNight < 0.5 && uHeat > 0.0) {
            float graze = 1.0 - smoothstep(0.012, 0.055, abs(dot(V, nW)));
            float win = smoothstep(25.0, 70.0, dist) * (1.0 - smoothstep(450.0, 1000.0, dist));
            if (graze * win > 0.0) {
              float wob = rnoise(wxz * 0.16 + vec2(uTime * 0.33, -uTime * 0.19)) * 0.6
                + rnoise(wxz * 0.52 + vec2(-uTime * 0.85, uTime * 0.47)) * 0.4;
              mir = graze * win * smoothstep(0.35, 0.72, wob) * uHeat;
            }
          }
          // far away: calmer normals and rougher surfaces, so nothing sparkles or swims
          float farF = 1.0 - fadeK(uFade[FADE_ROAD_NEAR], dist, fdM);
          tn.xy *= mix(1.0, 0.35, farF);
          rough = mix(rough, max(rough, 0.85), smoothstep(80.0, 250.0, dist));
          // laterite: keep the scan's detail but pull its colour to the dry-season street tone (sRGB ~180,128,92)
          // (the red earth scan is near it already: a lighter pull than the old brown scan needed)
          if ((li == 6 || li == 9) && !turf) alb = ${LAT_PULL('alb')};
          #if GROUND_DETAIL > 0
${DIRT_MAIN}
${CONC_MAIN}
${STRUCT_MAIN}
${LOOK_MAIN}
          #endif
          vec3 base = mix(uFlat[li], alb * uTint[li], uTex) * wMul * wKeep + wAdd;
          #if GRASS > 0
${GRASS_MAIN}
          #else
          if (turf) {
            // the terrain's grass greens (src/render/terrain.ts), in patches a few metres across; the scan's light and
            // dark stay as the grain. No fetch of its own: the scan and the noise are the ones every layer takes
            // a dry-season median: tired grass, straw where it has dried, bare earth where it is walked on
            float tl = dot(alb, vec3(0.2126, 0.7152, 0.0722)) / 0.17;
            vec3 green = mix(vec3(0.17, 0.19, 0.075), vec3(0.075, 0.15, 0.035), smoothstep(0.3, 0.8, macro));
            float dry = smoothstep(0.45, 0.75, rnoise(wxz * 0.083 + 41.0));
            green = mix(green, vec3(0.30, 0.25, 0.12), dry * 0.55);
            base = mix(green * mix(1.0, clamp(tl, 0.55, 1.5), uTex), alb * uTint[li], smoothstep(0.3, 0.05, macro) * 0.7 * uTex);
            rough = 0.95;
          }
          #endif
          #if ROAD_WEAR > 0
${KERB_MAIN}
          #endif
          // stones laid in a face (pitching, riprap): drawn in its own coordinates where its vertices carry them (a
          // bridge's walls and slopes on High and Ultra: metres along and down it, vRd.xy, flagged by vRd.z -1), else
          // on the map's axes (a bank's slope) or an upright face's (a wall), the frame of the stones' normals made from
          // how those coordinates run over the screen
          vec2 faceP = wxz;
          bool faceOwn = false;
          if (pitch || riprap) {
            vec3 wP = vRel + uOrigin;
            #if ROAD_WEAR > 0
            faceOwn = vRd.z < -0.5;
            if (faceOwn) faceP = vRd.xy;
            #endif
            if (!faceOwn && !top) faceP = vec2(abs(nW.x) > abs(nW.z) ? wP.z : wP.x, wP.y);
            if (faceOwn || !top || riprap) {
              vec3 dp1 = dFdx(vRel), dp2 = dFdy(vRel);
              vec2 du1 = dFdx(faceP), du2 = dFdy(faceP);
              vec3 q2 = cross(dp2, nW), q1 = cross(nW, dp1);
              vec3 Tf = q2 * du1.x + q1 * du2.x, Bf = q2 * du1.y + q1 * du2.y;
              float im = inversesqrt(max(max(dot(Tf, Tf), dot(Bf, Bf)), 1e-14));
              T = Tf * im; B = Bf * im;
            }
          }
          #if STONE > 0
          if (pitch || riprap) {
            // the stones from scans (src/surface/stone.ts, Quality.stone; docs/research/stone-surfaces/README.md): their
            // frame from how faceP runs over the screen (as a face's above), the mortar's grain the old concrete's scan
            // read above (alb, anti-tiled); riprap's vertex colour its depth (r: 0.25 m at 1) and stones' size (g, m)
            if (!(faceOwn || !top || riprap)) {
              vec3 dp1 = dFdx(vRel), dp2 = dFdy(vRel);
              vec2 du1 = dFdx(faceP), du2 = dFdy(faceP);
              vec3 q2 = cross(dp2, nW), q1 = cross(nW, dp1);
              vec3 Tf = q2 * du1.x + q1 * du2.x, Bf = q2 * du1.y + q1 * du2.y;
              float im = inversesqrt(max(max(dot(Tf, Tf), dot(Bf, Bf)), 1e-14));
              T = Tf * im; B = Bf * im;
            }
            StSurf ss = ${stSurf(STONE_KINDS.pitch)};
            if (riprap) {
              ss = ${stSurf(STONE_KINDS.riprap)};
              if (vColor.r > 0.0) ss.depth = vColor.r * 0.25;
              if (vColor.g > 0.0) ss.size = max(0.15, vColor.g);
              diffuseColor.rgb = vec3(1.0);
            }
            vec3 Vt = vec3(dot(V, T), dot(V, B), dot(V, nW));
            vec2 sdx = dFdx(faceP), sdy = dFdy(faceP);
            float sPxM = max(length(sdx), length(sdy));
            float stNear = fadeK(uFade[FADE_STONE], dist, fdM) * (1.0 - smoothstep(0.08, 0.15, sPxM)) * uTex;
            float stRel = fadeK(uFade[FADE_STONE_RELIEF], dist, fdM);
            vec3 mK = alb / max(textureLod(uAlbedo, vec3(0.5, 0.5, 4.0), 16.0).rgb, vec3(0.02));
            StOut so = stoneSurface(ss, faceP, sdx, sdy, Vt, vec3(0.0, 0.0, 1.0), stNear, stRel, mK);
            base = so.col; tn = so.tn; rough = so.rough; orm.r = 1.0;
            #if ROAD_WEAR > 0 || GROUND_DETAIL > 0
            slope = vec2(0.0); grain = vec2(0.0);
            #endif
          }
          #else
          if (pitch) {
            // field stones about 0.3 m across bedded in grey mortar, a tone per stone, dust in the joints; laid on the
            // bank's slope, so drawn on the map's axes (stretched a fifth up the 1:1.5 slope), or on its own. From afar
            // their average
            vec2 sp = faceP * 3.3;
            vec2 si = floor(sp), sf = fract(sp), sid = si, near = vec2(0.5);
            float d1 = 8.0, d2 = 8.0;
            for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
              vec2 g = vec2(float(x), float(y)), o = g + 0.15 + 0.7 * vec2(rhash(si + g), rhash(si + g + 17.31));
              float d = length(o - sf);
              if (d < d1) { d2 = d1; d1 = d; sid = si + g; near = o; } else if (d < d2) d2 = d;
            }
            float edge = (d2 - d1) * 0.5, fwS = fwidth(sp.x) + fwidth(sp.y);
            float detailS = 1.0 - smoothstep(0.2, 0.7, fwS);
            float mortar = 1.0 - smoothstep(0.045, 0.045 + fwS, edge);
            float tS = rhash(sid + 5.3), gl = clamp(dot(alb, vec3(0.2126, 0.7152, 0.0722)) / 0.2, 0.6, 1.4);
            vec3 stone = mix(vec3(0.15, 0.14, 0.11), vec3(0.33, 0.30, 0.24), tS) * gl;
            vec3 mortarC = vec3(0.33, 0.32, 0.29) * mix(1.0, 0.7, smoothstep(0.5, 0.9, rnoise(wxz * 0.9 + 3.0)));
            vec3 avgS = vec3(0.25, 0.23, 0.19);
            base = mix(avgS, mix(stone, mortarC, mortar), detailS) * (1.0 - 0.25 * smoothstep(0.55, 0.9, rnoise(wxz * 0.15 + 21.0)));
            // each stone domed a little, the joints recessed
            vec2 dome = (sf - near) * (1.0 - mortar);
            if (!faceOwn && top) dome.y = -dome.y;                // (tangent space: east, north; the map's z runs south)
            tn = normalize(vec3(tn.xy * 0.4 + dome * 0.5 * detailS, 1.0));
            rough = 0.93;
          }
          if (riprap) {
            // grouted riprap (Kobina, 12 Nov 2026: "the stone pitching retaining wall material is shit, it should be a
            // grouted riprap with depth and a normal map"): quarried granite, rounded and irregular, set in a grey
            // cement grout and standing out of it. The vertex colour says how far (r: 0.25 m at 1), how big the stones
            // are (g: metres across) and a tone (b). Each stone a dome, lit by its own normal; on High and Ultra the view
            // steps into the face once (offset mapping), so the stones stand in front of the grout as the eye moves
            vec3 prm = vColor.rgb;
            diffuseColor.rgb = vec3(1.0);
            float depthM = prm.r * 0.25, size = max(0.15, prm.g), tone0 = prm.b;
            vec2 sp = faceP / size;
            float fwS = fwidth(sp.x) + fwidth(sp.y);
            float detailS = 1.0 - smoothstep(0.15, 0.6, fwS);
            #if DIRT_RELIEF > 0
            if (detailS > 0.0 && depthM > 0.0) {
              vec3 Vw = normalize(cameraPosition - (vRel + uOrigin));
              vec3 Vt = vec3(dot(Vw, T), dot(Vw, B), dot(Vw, nW));
              float h0 = rrStone(sp).w;
              sp -= Vt.xy / max(Vt.z, 0.35) * (1.0 - h0) * (depthM / size) * detailS;
            }
            #endif
            vec4 rs = rrStone(sp);
            float grout = 1.0 - smoothstep(0.0, 0.1 + fwS, rs.w);
            vec3 stoneC = mix(vec3(0.15, 0.145, 0.14), vec3(0.37, 0.355, 0.33), fract(rs.z * 7.13));
            stoneC = mix(stoneC, vec3(0.33, 0.25, 0.18), step(0.84, rs.z) * 0.7);           // the odd rust-brown stone
            stoneC = mix(stoneC, vec3(0.1, 0.1, 0.105), step(0.93, fract(rs.z * 3.7)) * 0.6);   // and the odd dark one
            float gl = clamp(dot(alb, vec3(0.2126, 0.7152, 0.0722)) / 0.2, 0.6, 1.4);
            // granite's speckle and each stone's own weathering, darker towards its rim
            float speck = rnoise(faceP * 23.0 + rs.z * 40.0);
            stoneC *= gl * mix(0.85, 1.12, tone0) * mix(0.82, 1.12, speck) * mix(0.78, 1.0, rs.w);
            vec3 groutC = vec3(0.31, 0.30, 0.28) * mix(1.0, 0.72, smoothstep(0.4, 0.9, rnoise(faceP * 1.7)));
            float ao = mix(0.5, 1.0, smoothstep(0.0, 0.5, rs.w));
            vec3 nearC = mix(stoneC, groutC, grout) * ao;
            // rain streaks down an upright face, a grimy band here and there; from afar their average
            float streak = top ? 0.0 : smoothstep(0.55, 1.0, rnoise(vec2(faceP.x * 2.3, faceP.y * 0.18))) * 0.22;
            base = mix(vec3(0.235, 0.225, 0.205), nearC, detailS) * (1.0 - streak) * (1.0 - 0.2 * smoothstep(0.55, 0.9, rnoise(faceP * 0.15 + 21.0)));
            // (a pillow: gently domed over its crown, falling away steeply at its rim)
            vec2 out2 = rs.xy / max(length(rs.xy), 1e-3);
            vec2 dome = (rs.xy * 0.7 + out2 * (1.0 - rs.w) * 1.5) * (1.0 - grout);
            tn = normalize(vec3(tn.xy * 0.35 + (speck - 0.5) * 0.25 + dome * detailS, 1.0));
            rough = mix(0.8, 0.96, grout);
          }
          #endif
          if (panel && !top) {
            // 1.5 m panels in staggered rows, 2 cm joints, a tone per panel, rain streaks under the joints
            vec2 wp = vec2(abs(nW.x) > abs(nW.z) ? vRel.z + mod(uOrigin.z, 3.0) : vRel.x + mod(uOrigin.x, 3.0), vRel.y + uOrigin.y);
            float row = floor(wp.y / 1.5);
            vec2 pc = vec2((wp.x + 0.75 * mod(row, 2.0)) / 1.5, wp.y / 1.5);
            vec2 f = fract(pc), fw2 = fwidth(pc);
            float jx = 1.0 - smoothstep(0.012, 0.012 + fw2.x * 1.5, min(f.x, 1.0 - f.x));
            float jy = 1.0 - smoothstep(0.012, 0.012 + fw2.y * 1.5, min(f.y, 1.0 - f.y));
            float joint = max(jx, jy) * (1.0 - smoothstep(0.08, 0.2, max(fw2.x, fw2.y)));
            float tonePanel = rhash(floor(pc) + vec2(row * 3.1, 7.7));
            float streak = smoothstep(0.55, 1.0, rnoise(vec2(wp.x * 3.0, wp.y * 0.25))) * (1.0 - f.y) * 0.25;
            base *= (0.9 + 0.16 * tonePanel) * (1.0 - 0.5 * joint) * (1.0 - streak);
          }
          if (pav) {
            // block paving: the vertex colour is the pattern, not a tint (src/gen/roadKinds.ts paverParams), worked out above
            vec3 prm = vColor.rgb;
            diffuseColor.rgb = vec3(1.0);
            float d = pvD, fw = pvFw, ca = pvCa, sa = pvSa;
            vec2 dir = pvDir; ivec3 id = pvId; int pat = pvPat, scheme = pvScheme;
            float detail = (1.0 - smoothstep(0.35, 1.1, fw)) * (top ? 1.0 : 0.0);
            // colours (linear): grey concrete, faded terracotta, charcoal, ochre, yellow, buff
            vec3 grey = vec3(0.19, 0.185, 0.172), red = vec3(0.25, 0.115, 0.085), dark = vec3(0.06, 0.059, 0.057), ochre = vec3(0.33, 0.2, 0.08);
            vec3 yellow = vec3(0.42, 0.31, 0.06), buff = vec3(0.34, 0.28, 0.19), charcoal = vec3(0.075, 0.073, 0.07);
            float r1 = pvRand(id, 1u), r2 = pvRand(id, 2u);
            vec3 c0 = grey, cAvg = grey;
            if (scheme == 1) { c0 = red; cAvg = red; }
            else if (scheme == 2) { bool band = pat == 0 ? (((id.x % 5) + 5) % 5 == 0) : (((id.y % 7) + 7) % 7 == 0); c0 = band ? red : grey; cAvg = mix(grey, red, 0.2); }
            else if (scheme == 3) { c0 = r2 < 0.18 ? dark : grey; cAvg = mix(grey, dark, 0.18); }
            else if (scheme == 4) { ivec2 b = (pat == 0 ? id.xy / ivec2(3) : id.xy / ivec2(3, 6)); bool odd = ((b.x + b.y) & 1) == 1; c0 = odd ? red : grey; cAvg = mix(grey, red, 0.5); }
            else if (scheme == 5) { c0 = r2 < 0.3 ? ochre : grey; cAvg = mix(grey, ochre, 0.3); }
            else if (scheme == 6) { c0 = charcoal; cAvg = charcoal; }
            else if (scheme == 7) { c0 = r2 < 0.5 ? yellow : grey; cAvg = mix(grey, yellow, 0.5); }
            else if (scheme == 8) { c0 = r2 < 0.34 ? red : r2 < 0.67 ? yellow : grey; cAvg = (red + yellow + grey) / 3.0; }
            else if (scheme == 9) { c0 = buff; cAvg = buff; }
            float tone = 0.8 + prm.b * 0.5;
            float r3 = pvRand(id, 5u);
            vec3 brick = c0 * (0.8 + 0.36 * r1) * tone * (r3 < 0.06 ? 0.72 : 1.0);    // the odd stained or newer brick
            // each block's grain: its patch of the concrete scan, as light and dark about the scan's own mean
            float gl = dot(alb, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(textureLod(uAlbedo, vec3(0.5, 0.5, lay), 12.0).rgb, vec3(0.2126, 0.7152, 0.0722)));
            brick *= mix(1.0, clamp(gl, 0.55, 1.5), 0.75 * uTex);
            // joints: 6 mm, sand and laterite dust; chamfered edges 8 mm, worn and chipped here and there
            float jw = 0.03, bw = 0.08;
            float joint = 1.0 - smoothstep(jw - fw * 0.5, jw + fw * 0.5, d);
            float bevel = 1.0 - smoothstep(jw, bw, d);
            float chip = smoothstep(0.62, 0.9, rnoise(wxz * 9.0 + vec2(float(id.x), float(id.y)) * 0.37)) * bevel;
            vec3 jointCol = vec3(0.07, 0.05, 0.038);
            float dust = smoothstep(0.45, 0.8, rnoise(wxz * 0.6 + 4.0)) * 0.5 + smoothstep(0.6, 0.9, rnoise(wxz * 3.1)) * 0.25;
            float grime = smoothstep(0.35, 0.85, rnoise(wxz * 0.22 + 9.0)) * 0.22 + smoothstep(0.55, 0.9, rnoise(wxz * 1.3 + 2.0)) * 0.12;
            vec3 dustCol = vec3(0.2, 0.12, 0.075);
            #ifdef PLACE_CLEAN
            dust *= 0.4; grime *= 0.6; dustCol = vec3(0.15, 0.14, 0.125);
            #endif
            vec3 near = mix(brick * (1.0 - 0.22 * bevel) * (1.0 - 0.35 * chip), jointCol, joint * 0.9);
            near = mix(near, dustCol, (dust * 0.4 + chip * 0.3) * (1.0 - joint));
            near *= 1.0 - grime;
            // from afar: the average of bricks and joints, with the same dust and grime
            vec3 far = mix(cAvg * tone * 0.9, dustCol, dust * 0.35) * (1.0 - grime);
            alb = mix(far, near, detail);
            base = alb;
            rough = mix(0.88, mix(0.8 + 0.12 * r2, 0.97, joint), detail);
            // chamfer and a slightly uneven bed: each brick tilts a little; the scan's pores and pits on its face
            vec2 tilt = (vec2(pvRand(id, 3u), pvRand(id, 4u)) - 0.5) * 0.05;
            vec2 g = (dir * bevel * 0.55 + tilt) * detail;
            vec2 gm = vec2(ca * g.x - sa * g.y, sa * g.x + ca * g.y);   // laying axes -> map axes
            tn = normalize(vec3(gm + tn.xy * 0.8 * detail * uTex * (1.0 - joint), 1.0));
            orm.r = mix(1.0, 0.7, joint * detail);
          }
          if (tactile) {
            // blister paving (Kobina: "for blind people"): 400 mm flags, domes 25 mm across on 66.7 mm centres, in the
            // vertex colour (buff or red) over the scan's grain. The origin is a whole number of flags and domes away
            // (512 m = 1280 flags = 7680 domes), so the pattern needs no origin term
            vec2 tp = vec2(vRel.x, -vRel.z);
            vec2 dc = tp / 0.06667, dq = fract(dc) - 0.5;
            vec2 fq = tp / 0.4, ff = fract(fq);
            float fwT = fwidth(dc.x) + fwidth(dc.y);
            float detailT = 1.0 - smoothstep(0.25, 0.7, fwT);
            float rr = length(dq) * 0.06667 / 0.0125;                 // 1 at a dome's rim
            float dome = (1.0 - smoothstep(0.85, 1.0, rr)) * detailT;
            float fwF = fwidth(fq.x) + fwidth(fq.y);
            float jointT = (1.0 - smoothstep(0.01, 0.01 + fwF, min(min(ff.x, 1.0 - ff.x), min(ff.y, 1.0 - ff.y)))) * (1.0 - smoothstep(0.05, 0.15, fwF));
            float gt = dot(alb, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(textureLod(uAlbedo, vec3(0.5, 0.5, lay), 12.0).rgb, vec3(0.2126, 0.7152, 0.0722)));
            base = vec3(0.55) * mix(1.0, clamp(gt, 0.6, 1.4), 0.6) * (1.0 - 0.45 * jointT) * (1.0 - 0.18 * smoothstep(0.7, 1.0, rr) * detailT);
            vec2 dn = dq * dome * 1.6;
            tn = normalize(vec3(dn.x + tn.x * 0.3, -dn.y + tn.y * 0.3, 1.0));
            rough = mix(0.82, 0.7, dome);
          }
          if (timber) {
            // timber boards along the track at a level crossing (wasm/accra-gen/src/roads/xing.rs; the old line by Circle,
            // docs/research/railways/02-level-crossings.md 2.2: "dark, worn boards laid along the track"): boards 0.24 m
            // wide, 2.4 or 4.8 m long with their butts staggered row by row, 8 mm gaps, the old concrete scan's light
            // and dark as their grain (anti-tiled as every scan is), worn grey where wheels go, laterite dust. The vertex
            // colour is not a tint: the boards' direction (r, 0..pi), their tone (g), their wear (b)
            vec3 prm = vColor.rgb;
            diffuseColor.rgb = vec3(1.0);
            float ang = prm.r * 3.14159265, ca = cos(ang), sa = sin(ang);
            mat2 R = mat2(ca, -sa, sa, ca);                   // map axes -> along the boards, across them (as the paving's)
            // (a whole number of rows and lengths in a period: the origin's share of it taken out, so the numbers stay
            // small)
            vec2 per = vec2(14.4, 3.84);
            vec2 C = R * vec2(uOrigin.x, -uOrigin.z);
            vec2 q = R * vec2(vRel.x, -vRel.z) + (C - floor(C / per) * per);
            float BW = 0.24, row = floor(q.y / BW), fy = q.y / BW - row;
            float lenB = 2.4 + 2.4 * step(0.5, rhash(vec2(row, 9.1)));
            float ux = (q.x + rhash(vec2(row, 3.7)) * 4.8) / lenB, bi = floor(ux), fx = ux - bi;
            vec2 bid = vec2(bi, row);
            float r1 = rhash(bid + 0.31), r2 = rhash(bid + 1.7);
            float fwY = fwidth(q.y) / BW, fwX = fwidth(ux);
            float detailB = 1.0 - smoothstep(0.25, 0.8, fwY);
            float gy = min(fy, 1.0 - fy) * BW, gx = min(fx, 1.0 - fx) * lenB;
            float gap = max(1.0 - smoothstep(0.004, 0.004 + fwY * BW, gy), 1.0 - smoothstep(0.005, 0.005 + fwX * lenB, gx)) * detailB;
            float gl = dot(alb, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(textureLod(uAlbedo, vec3(0.5, 0.5, lay), 12.0).rgb, vec3(0.2126, 0.7152, 0.0722)));
            float streak = rnoise(vec2(q.x * 0.7 + r1 * 13.0, q.y * 22.0 + r2 * 5.0));
            vec3 wood = mix(vec3(0.12, 0.088, 0.062), vec3(0.19, 0.14, 0.095), r1) * (0.75 + 0.5 * prm.g);
            wood *= mix(1.0, 0.78 + 0.44 * streak, detailB) * mix(1.0, clamp(gl, 0.6, 1.4), 0.5 * uTex);
            float worn = smoothstep(0.4, 0.9, rnoise(wxz * 0.7 + 5.0)) * (0.4 + 0.6 * prm.b);
            wood = mix(wood, vec3(0.15, 0.142, 0.132), worn * 0.45);
            wood = mix(wood, vec3(0.2, 0.12, 0.075), smoothstep(0.5, 0.85, rnoise(wxz * 1.3 + 2.0)) * 0.35);
            base = mix(wood, vec3(0.03, 0.025, 0.02), gap);
            rough = mix(0.8 + 0.08 * r2, 0.95, gap);
            // each board cupped a little across (its middle lower than its edges), its edges dark in the gaps
            float cup = (0.5 - fy) * 0.16 * detailB;
            tn = normalize(vec3(vec2(-sa, ca) * cup + tn.xy * 0.5, 1.0));
          }
          #if GROUND_DETAIL > 1
          // under fallen leaves nothing of the road shows: its relief, its scan's shade, its patches and its mirage go
          // with its colour (ROAD_LEAVES)
          if (leafCov > 0.0) { tn.xy *= 1.0 - leafCov; slope *= 1.0 - leafCov; orm.r = mix(orm.r, 1.0, leafCov); macro = mix(macro, 0.5, leafCov); mir *= 1.0 - leafCov; }
          #endif
          float useTex = pav ? 1.0 : uTex;                      // block paving is procedural: its grain waits for the textures
          #if GRASS > 0
          if (grassy) useTex = uGrOn;                           // (the grass's normal is the terrain's scan's)
          #endif
          diffuseColor.rgb *= base * (0.86 + 0.28 * macro) * mix(1.0, mix(1.0, orm.r, 0.55), useTex);
          // the mirage is a reflection: darker albedo, near-mirror roughness, the sky comes from the environment map
          diffuseColor.rgb *= 1.0 - 0.6 * mir;
          roughnessFactor = mix(rough, 0.04, mir);
          vec3 nP = normalize(T * tn.x * useTex + B * tn.y * useTex + nW * mix(1.0, max(tn.z, 0.2), useTex));
          #if ROAD_WEAR > 0 || GROUND_DETAIL > 0
          { vec2 sw = slope.x * gS + slope.y * gT + grain; nP = normalize(nP - vec3(sw.x, 0.0, sw.y)); }
          #endif
          normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);
        }`);
    if (gc > 0) sh.fragmentShader = grassCanopyLight(sh.fragmentShader);
  };
  m.customProgramCacheKey = () => `road-solid-${wear}-${grass}-${relief}-gc${gc}-gd${gd}-st${st}.${stRelief}.${stMethod}`;
  return m;
}

/** Procedural decals: kinds from src/gen/roads.ts DK. */
export function createDecalMaterial(u: RoadUniforms, shared: SharedUniforms, wear = 0, ground = 0, gully = 0, retro = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    transparent: true, depthWrite: false, flatShading: true, roughness: 0.75, metalness: 0,
    // (DECAL_Y over the road, and drawn a pixel's depth nearer than the road, whose own offset is -1, -4: src/main.ts)
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  });
  stencilCut(m);
  const gd = Math.max(0, Math.min(2, Math.round(ground)));
  m.defines = { ...m.defines, ROAD_WEAR: wear, GROUND_DETAIL: gd, GULLY_DEPTH: gully > 0 ? 1 : 0, RETRO: retro > 0 ? 1 : 0, CRACK_NET: gd > 0 && u.uCrackNet.value ? 1 : 0 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uOrigin: u.uOrigin, uWearNoise: u.uWearNoise, uFade: u.uFade, uNight: shared.uNight, uHaze: shared.uHaze }, streetLightUniforms(shared));
    // (the road's own scans under the decals: paint wears off the asphalt's stones, the verge is the road's earth)
    if (gd > 0) Object.assign(sh.uniforms, { uAlbedo: u.uAlbedo, uNormal: u.uNormal, uOrm: u.uOrm, uTex: u.uTex, uOff: u.uOff, uTile: u.uTile, uTint: u.uTint });
    if (gd > 0 && u.uCrackNet.value) Object.assign(sh.uniforms, { uCrackNet: u.uCrackNet, uCnM: u.uCnM });
    wetPatch(sh, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec2 aUv;
        attribute vec4 aPrm;
        varying vec2 vDUv;
        flat varying vec4 vPrm;
        varying vec3 vRel;
        uniform vec3 uOrigin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDUv = aUv; vPrm = aPrm;${FAR_LIFT}${VERT_REL}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vDUv;
        flat varying vec4 vPrm;
        varying vec3 vRel;
        uniform vec3 uOrigin;
        uniform float uNight;
        ${HAZE_PARS}
        ${NOISE}
        #if ROAD_WEAR > 0 || GROUND_DETAIL > 0
        ${WEAR_NOISE}
        #endif
        #if GROUND_DETAIL > 0
        ${GROUND_PARS}
        #if CRACK_NET > 0
        ${CRACK_NET_GLSL}
        #endif
        vec2 paintG = vec2(0.0);                 // the decal's slope on the map (raised paint, ruts, spills), for the normal
        uniform sampler2DArray uAlbedo;
        uniform sampler2DArray uNormal;
        uniform sampler2DArray uOrm;
        uniform float uTex;
        uniform vec3 uOff[${NL}];
        uniform float uTile[${NL}];
        uniform vec3 uTint[${NL}];
        ${ROAD_AT}
        // (the decal's metres' derivatives on the screen, set once a pixel at the top: the scan is read in branches)
        vec2 dRelX, dRelY;
        // the road's own scan under a decal, laid as the road shader lays it on a road's top, in the same cells
        // (roadAt): a layer's normal (x, y) and its height (z, 0 to 1), the strongest cell's
        vec3 roadNh(vec2 rel, int li){
          float tl = uTile[li];
          AtS at = roadAt(vec2(rel.x, -rel.y) / tl + uOff[li].xz, vec2(rel.x + uOrigin.x, -(rel.y + uOrigin.z)) / tl);
          vec4 t; AT_NRM1(t, at, uNormal, float(li), dRelX / tl, dRelY / tl);
          return t.xyz; }
        // the same from every cell that shows, blended (the paint's: from the strongest cell alone, the worn paint's
        // pattern broke along the cells' borders, a straight seam across a line, 5 Dec 2026)
        // (a cell is read only where its weight counts, as the albedo's are: most pixels read one; the height's contrast
        // kept where two blend, about the scan's middle, so the paint does not wear less along the borders)
        vec3 roadNh3(vec2 rel, int li){
          float tl = uTile[li], L = float(li);
          vec2 dx = dRelX / tl, dy = dRelY / tl;
          AtS at = roadAt(vec2(rel.x, -rel.y) / tl + uOff[li].xz, vec2(rel.x + uOrigin.x, -(rel.y + uOrigin.z)) / tl);
          vec3 w = at.w * step(vec3(AT_MIN), at.w);
          w /= max(w.x + w.y + w.z, 1e-6);
          vec3 t = vec3(0.0);
          if (w.x > 0.0) t += w.x * atN(AT_G(uNormal, at.q1, at.r1, L, dx, dy), at.r1).xyz;
          if (w.y > 0.0) t += w.y * atN(AT_G(uNormal, at.q2, at.r2, L, dx, dy), at.r2).xyz;
          if (w.z > 0.0) t += w.z * atN(AT_G(uNormal, at.q3, at.r3, L, dx, dy), at.r3).xyz;
          float k = inversesqrt(max(dot(w, w), 0.3));
          return vec3(t.xy * k, 0.55 + (t.z - 0.55) * k); }
        ${DIRT_TONE}
        // an earth road's colour as the road shader has it (6 laterite, 7 gravel, 9 rough laterite): the scan, its tint,
        // its occlusion, the earth's tone (dirtTone, the road's own) and the surface's macro noise
        vec3 roadEarth(vec2 rel, vec2 wxz, int li){
          float tl = uTile[li], L = float(li);
          vec2 dx = dRelX / tl, dy = dRelY / tl;
          AtS at = roadAt(vec2(rel.x, -rel.y) / tl + uOff[li].xz, vec2(rel.x + uOrigin.x, -(rel.y + uOrigin.z)) / tl);
          vec3 a; AT_ALB(a, at, uAlbedo, L, dx, dy);
          if (li == 6 || li == 9) a = ${LAT_PULL('a')};
          a = mix(vec3(0.24, 0.115, 0.066), a * uTint[li], uTex);
          float n2, n3, f2, f3, hollow;
          a *= dirtTone(wxz, max(length(dFdx(rel)), length(dFdy(rel))), n2, n3, f2, f3, hollow);
          vec2 q1 = mat2(0.866, 0.5, -0.5, 0.866) * wxz, q2 = mat2(0.469, -0.883, 0.883, 0.469) * wxz;
          float macro = rnoise(q1 * 0.021) * 0.6 + rnoise(q2 * 0.13) * 0.4;
          vec4 o4; AT_TEX1(o4, at, uOrm, L, dx, dy);
          return a * (0.86 + 0.28 * macro) * mix(1.0, mix(1.0, o4.r, 0.55), uTex);
        }
        // how far the top of a road marking (4.5 mm up: thermoplastic laid thick, and a little over, so its edge shows
        // from a car) lies towards the eye from the point of the road under it, on the map; 3.5 cm at the most (6 mm
        // and 5 cm read as a slab a finger thick from half a metre up, 3 Dec 2026)
        vec2 paintLean(){
          vec3 eye = cameraPosition - uOrigin - vRel;
          vec2 d = eye.xz * (0.0045 / max(eye.y, 0.25)); float l = length(d);
          return l > 0.035 ? d * (0.035 / l) : d; }
        // (Kobina, 3 Dec 2026: "can't see the lane marking thickness") Paint on a road, P of it left (0 to 1): it wears
        // off the tops of the stones first and stays longest in the hollows between them, so close up a worn line is
        // the road's own aggregate showing through in specks, not grey blots; what is left stands proud, its skin
        // following the stones under it, shaded at each remnant's rim. Farther off than the stones resolve, the same
        // share of paint as plain coverage.
        // (Kobina, 5 Dec 2026: "only visible from looking straight down and only shows on the closest marking like in a
        // 1 meter radius but the fidelity should be visible from about 40 metres away at any angle". It was switched
        // off by the pixel's size, 4 to 14 mm, both of the pixel's sides added: a line seen along the road is long on
        // the screen's vertical, so it went flat a few metres off. Now it holds to its distance, nearK (fade.ts
        // markings), and within it each part is filtered by what the pixels show: the stones by the scan's mip)
        float paintOn(float shape, float P, float nearK, vec2 rel, inout vec3 col, inout float rough){
          // (T: the height in the road's scan up to which the paint still lies; all of it at 1)
          float T = mix(0.25, 1.06, P);
          float far = smoothstep(0.2, 0.95, T);
          if (nearK <= 0.0 || shape <= 0.0) return shape * far;
          vec3 nh = roadNh3(rel, 0);
          // (the stones resolve while the scan's texels do: the pixel's footprint on the map, its long side shortened by
          // the hardware's anisotropic samples (Quality.texAniso, 4 on Medium and High), in texels of the asphalt's 1K
          // scan. Past about eight a pixel the height read is an average of many stones, and a threshold on it would
          // paint whole stretches on or off: the share of paint left is then the expected one, far)
          float fa = length(dRelX), fb = length(dRelY);
          float lod = log2(max(max(fa, fb) * 0.25, min(fa, fb)) * ${(1024 / TILE[0]).toFixed(2)} + 1e-6);
          float res = 1.0 - smoothstep(1.0, 3.5, lod);
          // (its edge softened as the pixel takes in more of the scan, so it does not crawl; by the mip, not by fwidth:
          // this runs in branches)
          float w = 0.08 * exp2(clamp(lod, 0.0, 4.0) * 0.5);
          float cov = 1.0 - smoothstep(T - w, T + w, nh.z);
          float rim = 4.0 * cov * (1.0 - cov) * res;
          paintG += vec2(-nh.x, nh.y) * (0.8 + 0.8 * rim) * nearK * shape;
          // (grime gathers in the paint's hollows between the stones; a remnant's rim is shaded)
          col *= mix(1.0, mix(0.7, 1.06, smoothstep(0.2, 0.7, nh.z)), nearK) * (1.0 - 0.3 * rim * nearK);
          rough = mix(rough, 0.5, 0.4 * nearK);
          return shape * mix(far, cov, nearK * res);
        }
        // how much of the paint's close look is left at this pixel (src/render/fade.ts markings, its line moved by the
        // world's mask): the scan's part waits for the scan (uTex)
        float paintNear(){ return fadeK(uFade[FADE_MARKINGS], length(cameraPosition - uOrigin - vRel), FADE_M(vRel.xz + uOrigin.xz)); }
        #endif
        ${STREETLIGHT_GLSL}
        // signed coverage of [a, b] along x, anti-aliased by the pixel footprint w
        float band(float x, float a, float b, float w){ return clamp(min(x - a, b - x) / max(w, 1e-4) + 0.5, 0.0, 1.0); }
        // coverage of a line w metres wide at d metres from its middle, seen at px metres a pixel (the wear's lineCov, on
        // every preset: a repair patch's seam and tar)
        float cutLine(float d, float w, float px){
          return px < w ? clamp((0.5 * w - abs(d)) / max(px, 1e-5) + 0.5, 0.0, 1.0) : max(0.0, 1.0 - abs(d) / px) * (w / px); }
        // the lane arrows' shapes: distance to a segment, signed distance to a triangle (negative inside; I. Quilez)
        float arrowSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
        float arrowTri(vec2 p, vec2 p0, vec2 p1, vec2 p2){
          vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2, v0 = p - p0, v1 = p - p1, v2 = p - p2;
          vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0), q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
          vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
          float s = sign(e0.x * e2.y - e0.y * e2.x);
          vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))),
                       vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
          return -sqrt(d.x) * sign(d.y);
        }
        // (each pixel's footprint across a ribbon and along a hatch's stripes, taken once at the top where every pixel
        // of the quad runs: markShape is also called in branches, where derivatives are not to be trusted)
        float gFwC = 1.0, gFwQ = 1.0;
        // a ribbon marking's shape at a point of it (kinds 1 to 6, and the editor's 17 to 22: src/gen/markings.ts MDK,
        // the size byte's upper six bits the kind's own number): 1 where its paint lies
        float markShape(int kind, float along, float across, float seed, int sz, float fw){
          if (kind == 1) return band(mod(along + seed * 0.03, 9.0), 0.0, 3.0, fw);
          if (kind == 2 || kind == 4 || kind == 5) return 1.0;
          if (kind == 3) return band(mod(along + seed * 0.03, 12.0), 0.0, 3.0, fw);
          if (kind == 6) return band(mod(along, 1.0), 0.25, 0.75, fw);
          if (kind >= 17 && kind <= 19) {
            // two lines in one ribbon (across -1 to 1), each a third of it, a third apart; 18 dashed on the left half
            // (3 m in 9 m), 19 on the right
            float aw = gFwC * 0.75;
            bool dl = (kind == 18 && across < 0.0) || (kind == 19 && across > 0.0);
            return max(band(across, -1.2, -1.0 / 3.0, aw), band(across, 1.0 / 3.0, 1.2, aw)) * (dl ? band(mod(along + seed * 0.03, 9.0), 0.0, 3.0, fw) : 1.0);
          }
          if (kind == 20) {
            // a hatched area: stripes at 45 degrees to its main axis (along and across are metres here), as wide as the
            // size byte says, five widths apart (1.2 m at the least)
            float sw = max(0.05, float(sz >> 2) * 0.05), per = max(1.2, sw * 5.0);
            float q = (along + across) * 0.70710678;
            return band(mod(q, per), 0.0, sw, gFwQ * 1.2);
          }
          if (kind == 21) {
            // give-way triangles along the ribbon, 0.6 wide at their bases (across 1), 1 apart, tips at across -1
            float ph = mod(along + 0.5, 1.0) - 0.5, y = (across + 1.0) * 0.5;
            return clamp(0.5 - (abs(ph) - 0.3 * y) / max(fw, 1e-4), 0.0, 1.0) * clamp(0.5 + (1.0 - abs(across)) / max(gFwC, 1e-4), 0.0, 1.0);
          }
          if (kind == 22) {
            // dashes of the editor's lengths: the dash in the size byte's upper bits, the gap in the seed (0.25 m steps)
            float dl = max(0.25, float(sz >> 2) * 0.25), gl = seed * 0.25;
            return gl <= 0.0 ? 1.0 : band(mod(along, dl + gl), 0.0, dl, fw);
          }
          return 0.0;
        }
        // a lane arrow's signed distance (metres, negative inside), qa.x along from its tail, qa.y across.
        // Types (src/gen/roads.ts arrowDecal): 1 straight, 2 left, 3 right, 4 straight and left, 5 straight and
        // right, 6 left and right. A stem, a straight head, and a turn that leaves the stem in a curve and ends in a
        // head pointing 60 degrees out (Kobina, 15 Nov 2026: the turn arrows "look ugly", and bent the wrong way)
        float arrowD(vec2 qa, int at){
          bool ahead = at == 1 || at == 4 || at == 5;
          float d = arrowSeg(qa, vec2(0.0), vec2(ahead ? 3.42 : 3.02, 0.0)) - 0.09;
          if (ahead) d = min(d, arrowTri(qa, vec2(3.3, 0.43), vec2(3.3, -0.43), vec2(5.0, 0.0)));
          if (at != 1) {
            float b0 = ahead ? 1.15 : 3.0;       // where the turn leaves the stem (lower beside a straight head)
            for (int k = 0; k < 2; k++) {
              if (k == 1 && at != 6) break;
              float side = (at == 3 || at == 5 || k == 1) ? -1.0 : 1.0;
              vec2 r = vec2(qa.x, qa.y * side);
              vec2 A = vec2(b0, 0.0), C = vec2(b0 + 0.6, 0.0), E = vec2(b0 + 0.85, 0.45);
              vec2 P1 = mix(mix(A, C, 0.34), mix(C, E, 0.34), 0.34), P2 = mix(mix(A, C, 0.67), mix(C, E, 0.67), 0.67);
              float dc = min(min(arrowSeg(r, A, P1), arrowSeg(r, P1, P2)), arrowSeg(r, P2, E)) - 0.09;
              vec2 nn = normalize(E - C), pp = vec2(-nn.y, nn.x);
              d = min(d, min(dc, arrowTri(r, E + pp * 0.38, E - pp * 0.38, E + nn * 0.7)));
            }
          }
          return d;
        }
        #if GULLY_DEPTH > 0
        // A gully grate seen in depth (Kobina, 10 Dec 2026: the grates "are flat and look like shiny patches when not
        // viewing from straight above"): an iron frame, bars across with slots between and a rib along the middle,
        // 45 mm deep, over a pit 0.45 m deep. Each pixel follows the view's ray into its slot: it meets the side of a
        // bar (lit from its side, darker down it) or goes on into the pit (its walls and its silt, dark, more so the
        // deeper). So the slots close up towards a grazing view, as a real grate's do, and nothing in a slot reflects the
        // sky. Where a slot is under about a pixel the grate is its average from that angle (no shimmer). p: the
        // decal's 0..1 along and across, the grate GRATE_L by GRATE_W (roadKinds.ts); its frame on the ground from the
        // derivatives. spec: how much of the specular it keeps. Cost: about 60 ALU a pixel of a grate, no texture.
        void gullyGrate(vec2 p, float seed, vec2 wxz, inout vec3 col, inout float rough, out float spec) {
          vec3 dPx = dFdx(vRel), dPy = dFdy(vRel);
          vec2 dUx = dFdx(p), dUy = dFdy(p);
          float det = dUx.x * dUy.y - dUx.y * dUy.x;
          vec3 Tu = (dPx * dUy.y - dPy * dUx.y) / (abs(det) > 1e-14 ? det : 1e-14);
          vec3 Tv = (dPy * dUx.x - dPx * dUy.x) / (abs(det) > 1e-14 ? det : 1e-14);
          // (its size is the generator's: from the derivatives it wavered a little from pixel to pixel, and the slots'
          // edges with it, speckled)
          const float Lu = ${GRATE_L.toFixed(3)}, Lv = ${GRATE_W.toFixed(3)};
          vec3 eu = normalize(Tu), ev = normalize(Tv), en = normalize(cross(eu, ev));
          if (en.y < 0.0) en = -en;
          // the ray from the camera into the ground, in the grate's frame (along, across, up)
          vec3 R = normalize(vRel + uOrigin - cameraPosition);
          vec3 r = vec3(dot(R, eu), dot(R, ev), min(dot(R, en), -0.02));
          float x = p.x * Lu, y = p.y * Lv;
          const float FR = 0.035, BW = 0.022, RW = 0.026, HB = 0.045, DP = 0.45;
          float nb = max(1.0, floor((Lu - 2.0 * FR) / 0.055)), P = (Lu - 2.0 * FR) / nb;
          float n1 = rnoise(wxz * 23.0 + seed), n2 = rnoise(wxz * 5.0 + seed * 1.7);
          // the iron: dark, rust in its hollows, its top polished a little by tyres
          vec3 iron = mix(vec3(0.048, 0.045, 0.042), vec3(0.075, 0.05, 0.034), smoothstep(0.55, 0.85, n2)) * (0.85 + 0.3 * n1);
          vec3 wall = vec3(0.09, 0.088, 0.083), silt = mix(vec3(0.03, 0.026, 0.02), vec3(0.055, 0.045, 0.03), n2);
          float xi = x - FR, k = floor(xi / P), f = xi - k * P;
          bool inside = x > FR && x < Lu - FR && y > FR && y < Lv - FR;
          bool rib = abs(y - 0.5 * Lv) < 0.5 * RW;
          bool slot = inside && !rib && f > 0.5 * BW && f < P - 0.5 * BW;
          vec3 c = iron; float ro = 0.62, sp = 0.75;
          vec2 g = vec2(0.0);
          if (slot) {
            float s0 = FR + k * P + 0.5 * BW, s1 = FR + (k + 1.0) * P - 0.5 * BW;
            float y0 = y < 0.5 * Lv ? FR : 0.5 * (Lv + RW), y1 = y < 0.5 * Lv ? 0.5 * (Lv - RW) : Lv - FR;
            float tx = abs(r.x) > 1e-4 ? (r.x > 0.0 ? s1 - x : x - s0) / abs(r.x) : 1e4;
            float ty = abs(r.y) > 1e-4 ? (r.y > 0.0 ? y1 - y : y - y0) / abs(r.y) : 1e4;
            float t = min(tx, ty), d = -r.z * t;
            if (d < HB) {
              // a bar's side (or the rib's, or the frame's), facing the camera, darker down it
              vec3 side = tx < ty ? -sign(r.x) * eu : -sign(r.y) * ev;
              c = iron * mix(0.75, 0.3, d / HB); ro = 0.75; sp = 0.3;
              g = -vec2(side.x, side.z) * 3.0;
            } else {
              // under the grate: the pit's walls, then its silt, in the dark
              float wx = abs(r.x) > 1e-4 ? (r.x > 0.0 ? Lu - FR - x : x - FR) / abs(r.x) : 1e4;
              float wy = abs(r.y) > 1e-4 ? (r.y > 0.0 ? Lv - FR - y : y - FR) / abs(r.y) : 1e4;
              float tf = DP / -r.z, tw = min(wx, wy), dd = -r.z * min(tw, tf);
              c = (tw < tf ? wall : silt) * mix(0.45, 0.08, smoothstep(HB, DP, dd));
              ro = 1.0; sp = 0.0;
            }
          }
          // far off: the grate as its average from this angle (the bars' tops and the sides that show, the rest the pit)
          float mpp = max(length(vec2(dFdx(x), dFdy(x))), length(vec2(dFdx(y), dFdy(y))));
          float far = smoothstep(0.3 * P, 0.9 * P, mpp);
          if (far > 0.0 && inside) {
            float fx = clamp((BW + HB * abs(r.x / r.z)) / P, 0.0, 1.0), fy = clamp((RW + HB * abs(r.y / r.z)) / (Lv - 2.0 * FR), 0.0, 1.0);
            float fi = 1.0 - (1.0 - fx) * (1.0 - fy), ft = clamp(BW / P, 0.0, 1.0);
            vec3 avg = iron * (ft + (fi - ft) * 0.5) + silt * 0.15 * (1.0 - fi);
            c = mix(c, avg, far); ro = mix(ro, 0.75, far); sp = mix(sp, 0.75 * fi, far); g *= 1.0 - far;
          }
          col = c; rough = ro; spec = sp;
          #if GROUND_DETAIL > 0
          paintG = g;
          #endif
        }
        #endif`)
      .replace('#include <map_fragment>', /* glsl */ `
        float dRough = 0.62;
        {
          int kind = int(vPrm.x + 0.5);
          float fade = vPrm.y / 255.0, seed = vPrm.z;
          float along = vDUv.x, across = vDUv.y;
          vec2 wxz = vRel.xz + uOrigin.xz;
          #if GROUND_DETAIL > 0
          dRelX = vec2(dFdx(vRel.x), -dFdx(vRel.z)); dRelY = vec2(dFdy(vRel.x), -dFdy(vRel.z));
          #endif
          float fw = fwidth(along) * 1.2;
          gFwC = fwidth(across); gFwQ = fwidth((along + across) * 0.70710678);
          vec3 paint = vec3(0.66, 0.65, 0.6);
          vec3 col = paint; float a = 0.0; float rough = 0.62;
          #if ROAD_WEAR > 0
          // road paint: worn through in patches, crazed and chipped close up, greyed by dust and tyres
          int sd = int(seed);
          float mpp = fwidth(vRel.x) + fwidth(vRel.z);                // metres a pixel
          float fineW = 1.0 - smoothstep(0.1, 0.4, mpp);
          float n2 = wn(vRel.xz, 0.375, sd);
          float wear = smoothstep(0.18, 0.62, (fineW > 0.0 ? mix(0.5, wn(vRel.xz, 2.75, sd + 1), fineW) : 0.5) * 0.6 + n2 * 0.4 + fade * 0.45 - 0.2);
          #if GROUND_DETAIL == 0
          float chipW = 1.0 - smoothstep(0.012, 0.05, mpp);
          if (chipW > 0.0) {
            float chips = smoothstep(0.56, 0.74, wn(vRel.xz, 11.0, sd + 2) * 0.55 + wn(vRel.xz, 37.0, sd + 3) * 0.45 + (1.0 - fade) * 0.22);
            wear *= 1.0 - 0.9 * chips * chipW;
          }
          #endif
          paint = mix(paint, paint * vec3(0.6, 0.54, 0.46), clamp(smoothstep(0.3, 0.8, n2) * 0.55 + (1.0 - fade) * 0.35 + 0.1, 0.0, 1.0));
          col = paint;
          #else
          float fineW = 1.0 - smoothstep(0.3, 1.0, fwidth(wxz.x * 2.7) + fwidth(wxz.y * 2.7));
          float wear = smoothstep(0.18, 0.62, mix(0.5, rnoise(wxz * 2.7 + seed), fineW) * 0.6 + rnoise(wxz * 0.35 + seed) * 0.4 + fade * 0.45 - 0.2);
          #endif
          if ((kind >= 1 && kind <= 6) || (kind >= 17 && kind <= 22)) a = markShape(kind, along, across, seed, int(vPrm.w + 0.5), fw);
          if ((kind >= 1 && kind <= 6) || (kind >= 17 && kind <= 22)) {
            // the paint's colour (the size byte: 0 white, 1 yellow, 2 a concrete slab's joint: the roads drawn in the
            // editor, src/roads/cityMesh.ts markingDecals; the city's lines are all 0)
            int pc = int(vPrm.w + 0.5) & 3;
            if (pc == 1) col *= vec3(0.86, 0.66, 0.11);
            if (pc == 2) { col = vec3(0.04, 0.039, 0.036); rough = 0.95; a *= 0.8; }
            else {
              #if GROUND_DETAIL > 0
              // (the close look holds to 40 m, fade.ts markings: paintOn. Each part below is drawn by what the pixels
              // can show of it, not cut off by the pixel's size; the slopes along and across the ribbon on the map are
              // taken here, where every pixel of the quad runs)
              float rK = paintNear();
              vec2 gA = mapGrad(along, dFdx(vRel.xz), dFdy(vRel.xz)), gC = mapGrad(across, dFdx(vRel.xz), dFdy(vRel.xz));
              a = paintOn(a, clamp(wear * (0.3 + 0.7 * fade), 0.0, 1.0), rK * uTex, vRel.xz, col, rough);
              // (Kobina, 3 Dec 2026: "can't see the lane marking thickness") the paint's edge towards the eye, seen as
              // it is: a wall 4.5 mm high, over the strip of the ribbon the eye sees it across (there the point of the
              // paint's top on the eye's ray is past the paint's edge). It faces out, so the sun lights it or leaves
              // it in shade apart from the top; a little grimed. Farther off the strip is narrower than a pixel and
              // takes its share of it (the ribbon's edge smoothed over the pixel, where a step crawled)
              if (rK > 0.0 && a > 0.0) {
                vec2 dsh = paintLean();
                float dA = dot(gA, dsh), dC = dot(gC, dsh);
                int sz = int(vPrm.w + 0.5);
                float inC = kind == 20 ? 1.0 : clamp((1.0 - abs(across + dC)) / max(gFwC, 1e-4) + 0.5, 0.0, 1.0);
                float sC = markShape(kind, along, across + dC, seed, sz, fw) * inC;
                float sT = sC < 0.5 ? sC : markShape(kind, along + dA, across + dC, seed, sz, fw) * inC;
                float wall = (1.0 - sT) * rK;
                if (wall > 0.0) {
                  vec2 wn = kind == 20 || kind == 21 ? dsh : sC < 0.5 ? gC * sign(dC) : gA * sign(dA);
                  paintG = mix(paintG, -wn / max(length(wn), 1e-6) * 2.6, wall);
                  // (grimed warm: in the shade the sky alone lit it, and it drew as a blue line)
                  col *= mix(vec3(1.0), vec3(0.8, 0.75, 0.66), wall);
                }
              }
              #if GROUND_DETAIL > 1
              // (Kobina, 3 Dec 2026: "road marking also look flat, but real life marking have visible thickness when
              // close") thermoplastic paint stands 2 to 3 mm proud and its sides are rounded: the ribbon's top falls
              // away to the road over its last 14 mm, or a pixel and a half across the line (the screen's footprint
              // across it, so a line seen down the road, narrow on the screen's width, keeps its lit and its shaded
              // side), a little darker down the side. Where those pixels would be most of the line's half, it is too
              // thin on the screen to show a side: gone
              if (rK > 0.0 && kind != 20 && a > 0.0) {
                float gl = max(length(gC), 1e-3);                  // across the ribbon, per metre on the map
                float sw = max(0.014, 1.5 * gFwC / gl);
                float sK = rK * (1.0 - smoothstep(0.3, 0.6, sw * gl));
                float side = smoothstep(0.0, sw, (1.0 - abs(across)) / gl);
                paintG -= gC / gl * sign(across) * (4.4 * side * (1.0 - side)) * sK * a;      // falling outward
                col *= 1.0 - 0.3 * (1.0 - side) * sK;
              }
              #endif
              #else
              a *= fade * wear;
              #endif
            }
          }
          else if (kind == 7) {                      // wheel ruts: compacted, darker laterite
            #if GROUND_DETAIL > 0
            // (Kobina, 3 Dec 2026: "no place shows deformations, dust, mud") pressed into the earth by the wheels: the
            // rut wanders within its ribbon, its floor compacted smooth and darker, damp and muddy on some stretches
            // (standing water when it rains: wetPatch), the earth pushed up along its sides paler; close up the tread
            // (3 Dec, first look: a narrow dark floor and a pale lip read as tram rails. A rut is a broad shallow trough
            // the width of the ribbon, its edges ragged and soft, deeper and fainter by stretches and gone in places,
            // the earth in it only a little darker and smoother than the road's; the lip is in its shape, not its colour)
            float dp = 0.35 + 0.65 * rnoise(vec2(along * 0.045, seed));
            float on = smoothstep(0.22, 0.5, rnoise(vec2(along * 0.021, seed + 3.0)));
            float x = across - (rnoise(vec2(along * 0.11, seed + 5.0)) - 0.5) * 0.35;
            float ax = abs(x) + (gvn(wxz * 5.0, 74) - 0.5) * 0.3 + (gvn(wxz * 13.0, 75) - 0.5) * 0.12;
            float flr = 1.0 - smoothstep(0.35, 0.95, ax);
            float lip = smoothstep(0.6, 0.9, ax) * (1.0 - smoothstep(0.92, 1.05, ax));
            float damp = smoothstep(0.6, 0.85, rnoise(vec2(along * 0.08, seed + 9.0))) * flr;
            // (its grain kept: the gravel pressed in, not painted over)
            col = mix(vec3(0.27, 0.135, 0.072), vec3(0.15, 0.072, 0.04), damp) * (0.88 + 0.24 * gvn(wxz * 1.9, 76)) * (0.78 + 0.44 * gvn(wxz * 14.0, 77));
            col = mix(col, vec3(0.34, 0.19, 0.11), lip * (1.0 - flr));
            a = flr * (0.2 + 0.26 * dp + 0.35 * damp) * on * (1.0 - smoothstep(0.85, 1.0, abs(across)));
            rough = mix(0.8, 0.5, damp);
            accraWetGloss = mix(0.6, 1.3, flr); accraSpec = mix(0.5, 0.9, damp);
            #if GROUND_DETAIL > 1
            float mppR = fwidth(vRel.x) + fwidth(vRel.z);
            float rK = 1.0 - smoothstep(0.02, 0.08, mppR);
            if (rK > 0.0) {
              // its section in metres: a trough up to 5 cm deep, a lip a centimetre up, close up the tread's ribs
              float tread = (1.0 - smoothstep(0.004, 0.012, mppR)) * flr * (1.0 - damp) * smoothstep(0.35, 0.65, abs(fract(along * 16.0 + abs(x) * 2.5) - 0.5) * 2.0) * 0.002;
              float h = (-0.045 * dp * flr + 0.005 * lip) * on - tread;
              vec2 g = mapGrad(h, dFdx(vRel.xz), dFdy(vRel.xz)); float gl = length(g);
              paintG = (gl > 0.8 ? g * (0.8 / gl) : g) * rK;
              // (the lip's shape needs the decal drawn where the floor is not: a trace of it, lit by its slope)
              a = max(a, lip * on * 0.12 * rK);
            }
            #endif
            #else
            col = vec3(0.22, 0.10, 0.055); rough = 0.8;
            a = (1.0 - across * across) * (0.25 + 0.2 * rnoise(wxz * 0.9 + seed));
            #endif
          } else if (kind == 8) {                    // dust on asphalt edges / loose laterite spilling off unpaved roads
            bool spill = vPrm.w > 0.5;
            #if GROUND_DETAIL > 0
            if (spill) {
              // (Kobina, 3 Dec 2026: "the dirt merging is utter trash") A road has no ruled edge on bare ground. The
              // earth of an unpaved road (its own scan, laid as the road lays it, so it runs on from the road without a
              // seam) lies out over the ground and breaks up: whole at the edge, then only where its clods and stones
              // stand highest, in tongues. Across runs -0.4 (the strip's rim on the road's side of the edge:
              // src/gen/roads.ts edgeDust), 0 the edge, 1 the rim. (A paved road's dust is the plain one below again:
              // Kobina, 5 Dec 2026, of the 4 Dec verge of earth over the asphalt, "take me back to what was there before")
              int el = vPrm.w < 1.5 ? 6 : vPrm.w < 2.5 ? 7 : 9;
              float x = clamp(across, -0.4, 1.0);
              float tng = gvn(wxz * 0.8, 61) * 0.6 + gvn(wxz * 3.1, 62) * 0.4 - 0.5;      // the tongues, about a metre and 30 cm
              vec3 eh = roadNh(vRel.xz, el);
              float lvl = x < 0.0 ? 1.3 : (1.0 - x) * 1.4 + tng * 0.9 - 0.15 - smoothstep(0.75, 1.0, x) * 1.5;
              a = smoothstep(-0.07, 0.07, lvl - (1.0 - eh.z)) * smoothstep(-0.4, -0.12, x);
              if (a >= 0.004) { col = roadEarth(vRel.xz, wxz, el); paintG = vec2(-eh.x, eh.y); }
              rough = 0.95; accraWetGloss = 0.3; accraSpec = 0.45;
            } else
            #endif
            {
              col = spill ? vec3(0.30, 0.16, 0.085) : vec3(0.33, 0.21, 0.13); rough = 0.95;
              float t = 1.0 - clamp(across, 0.0, 1.0);
              float br = rnoise(wxz * 0.8 + seed) * 0.65 + rnoise(wxz * 3.1 + seed) * 0.35;
              a = fade * t * t * smoothstep(0.15, 0.75, br) * (spill ? 0.9 : 0.75);
            }
          } else {                                   // blobs: uv in 0..1
            vec2 p = vec2(along, across);
            vec2 q = (p - 0.5) * 2.0;
            float n = rnoise(wxz * 1.7 + seed);
            if (kind == 9) {
              // A repair patch where the road has no wear of its own (Low, Medium), drawn as the wear draws its patches
              // on High and Ultra (patchAt, the same tones): cut square to the road (src/gen/roads.ts scatterBlobs turns
              // it along the carriageway's edge), its outline the uv's 0..1 with the quad reaching past it, a hand-laid
              // one ragged; inside, the road darker (fresh) or a little off its grey (old) through the alpha, its own
              // scan showing through; round it a thin dark seam, on some a band of tar. (It was a soft near-black square
              // turned anyhow, a dark diamond across the Ring Road's lanes: 10 Dec 2026.) Its metres from the screen's
              // derivatives (the uv runs linearly over a flat rectangle); about 40 ALU a pixel of a patch, no texture
              vec3 dPx = dFdx(vRel), dPy = dFdy(vRel);
              vec2 dUx = dFdx(p), dUy = dFdy(p);
              float det = dUx.x * dUy.y - dUx.y * dUy.x;
              det = abs(det) > 1e-14 ? abs(det) : 1e-14;
              float Lu = length(dPx * dUy.y - dPy * dUx.y) / det, Lv = length(dPy * dUx.x - dPx * dUy.x) / det;
              float px = max(fwidth(p.x) * Lu, fwidth(p.y) * Lv);                   // metres a pixel
              float look = seed / 255.0, rag = fract(look * 7.31);                   // 0 fresh .. 1 old; hand-laid
              float pd = -min(min(p.x, 1.0 - p.x) * Lu, min(p.y, 1.0 - p.y) * Lv);   // metres to the outline, - inside
              float tarW = 0.07;
              if (abs(pd) < 0.35 + px) {
                pd += (rnoise(wxz * 2.3 + seed) - 0.5) * (rag > 0.6 ? 0.2 : 0.012);
                tarW *= 0.6 + 0.8 * rnoise(wxz * 2.3 + seed + 7.0);
              }
              float pin = clamp(0.5 - pd / max(px, 1e-4), 0.0, 1.0);
              float pTone = look < 0.4 ? 0.56 + 0.3 * look : mix(0.8, 1.2, (look - 0.4) / 0.6);
              float seam = cutLine(pd, 0.014, px) * 0.75;
              float tar = fract(look * 3.17) < 0.3 ? cutLine(pd, tarW, px) : 0.0;
              // over the road as one colour at one alpha: the road kept by keep, the rest the colour (a lighter old
              // patch's grey, about 0.3 against the asphalt's 0.12; the tar's black)
              float lift = pTone > 1.0 ? (pTone - 1.0) * 0.67 * pin : 0.0;
              float edge = (1.0 - 0.72 * seam) * (1.0 - tar);
              float keep = mix(1.0, min(pTone, 1.0), pin) * (1.0 - lift) * edge;
              a = 1.0 - keep;
              col = (vec3(0.3, 0.295, 0.285) * lift * edge + vec3(0.012) * tar) / max(a, 1e-3);
              rough = mix(0.85, 0.32, min(tar * 2.0, 1.0));
            } else if (kind == 12) {                 // gully grate: iron frame with slots, along the kerb
              #if GULLY_DEPTH > 0
              a = 1.0;
              float gSpec;
              gullyGrate(p, seed, wxz, col, rough, gSpec);
              accraSpec = gSpec;
              #else
              float fr = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
              float slots = step(0.5, fract(p.x * 7.0)) * step(0.16, fr);
              a = 0.95; col = mix(vec3(0.05, 0.048, 0.045), vec3(0.006), slots); rough = 0.55;
              #endif
            } else if (kind == 13) {                 // manhole cover: round, ringed, a little shiny
              float r = length(q);
              a = 1.0 - smoothstep(0.9, 1.0, r);
              float ring = smoothstep(0.78, 0.82, r) * (1.0 - smoothstep(0.86, 0.9, r));
              float hatch = step(0.5, fract((p.x + p.y) * 9.0)) * 0.3;
              col = mix(vec3(0.045, 0.043, 0.04) * (0.85 + hatch), vec3(0.11, 0.1, 0.09), ring); rough = 0.45;
            } else if (kind == 14) {                 // lane arrow, in metres: qa.x along from the tail, qa.y across
              // the quad is 5 m long and +-0.45 m (straight) or +-1.1 m across, +y the left of travel (arrowD)
              int at = int(vPrm.w + 0.5);
              vec2 qa = vec2(p.x * 5.0, p.y * (at == 1 ? 0.45 : 1.1));
              float aa = max(fwidth(qa.x), fwidth(qa.y)) * 0.75 + 0.004;
              float d = arrowD(qa, at);
              #if GROUND_DETAIL > 0
              // (the close look to 40 m, as the lines')
              float rK = paintNear();
              vec2 gX = mapGrad(qa.x, dFdx(vRel.xz), dFdy(vRel.xz)), gY = mapGrad(qa.y, dFdx(vRel.xz), dFdy(vRel.xz));
              a = paintOn(clamp(0.5 - d / aa, 0.0, 1.0), clamp(wear * (0.3 + 0.7 * fade), 0.0, 1.0), rK * uTex, vRel.xz, col, rough);
              // (its edge towards the eye, as the lines')
              if (rK > 0.0 && a > 0.0) {
                vec2 dsh = paintLean();
                float wall = (1.0 - clamp(0.5 - arrowD(qa + vec2(dot(gX, dsh), dot(gY, dsh)), at) / aa, 0.0, 1.0)) * rK;
                paintG = mix(paintG, -dsh / max(length(dsh), 1e-6) * 2.6, wall);
                col *= mix(vec3(1.0), vec3(0.8, 0.75, 0.66), wall);
              }
              #else
              a = clamp(0.5 - d / aa, 0.0, 1.0) * fade * wear;
              #endif
            } else if (kind == 16) {                 // a steel finger joint across a deck, in metres: p.x along from its line, p.y across
              // (wasm/accra-gen/src/roads/decks.rs; Kobina's picture, 15 Nov 2026): two plates 0.34 m each side, a row of bolts
              // on each, their fingers interlocking across the open gap between them, which is dark; a black seal where
              // they meet the asphalt. Each edge is smoothed by its own footprint on the screen; where the fingers are
              // finer across than the pixels, the gap is drawn as its share of the cross-section at that point along
              // (darkest beyond the fingers' tips), so seen down the road it stays a dark band, not a shimmer
              float ax = fwidth(p.x) + 0.001;
              float fineY = 1.0 - smoothstep(0.01, 0.026, fwidth(p.y));
              const float JP = 0.13, JW = 0.019, JR = 0.13, JT = 0.105;
              float uA = (fract(p.y / JP) - 0.5) * JP, uB = (fract(p.y / JP + 0.5) - 0.5) * JP;
              float fA = arrowSeg(vec2(p.x, uA), vec2(-JR - 0.05, 0.0), vec2(JT - JW, 0.0)) - JW;
              float fB = arrowSeg(vec2(p.x, uB), vec2(JR + 0.05, 0.0), vec2(-JT + JW, 0.0)) - JW;
              float jsd = min(min(fA, fB), min(p.x + JR, JR - p.x));         // under 0 on the steel
              float sharp = clamp(0.5 + jsd / (fwidth(jsd) + 1e-4), 0.0, 1.0);
              float ex = abs(p.x);
              float share = mix(1.0 - 4.0 * JW / JP, 1.0 - 2.0 * JW / JP, smoothstep(JT - 2.0 * JW, JT, ex)) * clamp(0.5 + (JR - ex) / ax, 0.0, 1.0);
              float gap = mix(share, sharp, fineY);
              float by = (fract(p.y / 0.3 + (p.x > 0.0 ? 0.5 : 0.0)) - 0.5) * 0.3;
              float bd = length(vec2(ex - 0.235, by)) - 0.022;
              float bolt = clamp(0.5 - bd / (fwidth(bd) + 1e-4), 0.0, 1.0) * fineY;
              float rim = clamp(0.5 - (abs(bd + 0.008) - 0.006) / (fwidth(bd) + 1e-4), 0.0, 1.0) * fineY;
              float seal = clamp(0.5 + (ex - 0.31) / ax, 0.0, 1.0);
              vec3 steel = vec3(0.2, 0.198, 0.19) * (0.84 + 0.3 * n);
              col = mix(steel, vec3(0.01, 0.0095, 0.009), gap);
              col = mix(mix(col, steel * 0.6, bolt * 0.8), steel * 1.2, rim * 0.5);
              col = mix(col, vec3(0.016, 0.015, 0.014), seal);
              a = clamp(0.5 - (ex - 0.34) / ax, 0.0, 1.0);
              rough = mix(mix(0.58, 0.95, gap), 0.9, seal);
            } else if (kind == 15) {                 // puddle in a laterite low spot: dark, wet, glossy, muddy rim
              #if GROUND_DETAIL > 0
              // a low spot that holds water, each in its own state: a dry crust of darker mud cracked into plates, soft
              // mud, or brown standing water with a muddy rim; the rain (uWet) fills them all. Ragged, never a disc
              // (3 Dec, first look: a disc with a turtle-shell of cracks. Its outline warped at two scales, kept inside
              // its quad; the crust pale dried silt with fine dark cracks, as dried mud is)
              vec2 qw = q * 1.7 + (vec2(gvn(wxz * 0.8 + seed, 71), gvn(wxz * 0.8 + seed, 72)) - 0.5) * 0.6;
              float r = length(qw) + (gvn(wxz * 3.3, 73) - 0.5) * 0.22 + (rnoise(wxz * 9.0 + seed) - 0.5) * 0.08;
              float st = clamp(fract(seed * 0.6180339) + uWet * 0.8, 0.0, 1.0);
              float inq = 1.0 - smoothstep(0.86, 1.0, length(q));
              float hol = (1.0 - smoothstep(0.55, 0.98, r)) * inq;
              float mud = (1.0 - smoothstep(0.3, 0.8, r)) * smoothstep(0.25, 0.55, st);
              float pool = (1.0 - smoothstep(0.12, 0.38, r + (1.0 - st) * 0.6)) * smoothstep(0.5, 0.75, st);
              // (in the road's own earth: a dry low spot is the same laterite, a shade darker, not a pale disc)
              vec3 pe = roadEarth(vRel.xz, wxz, 6);
              col = mix(pe * 0.8, pe * 0.42, mud) * (0.9 + 0.2 * n);
              if (st < 0.4) {
                // the crust: pale silt in plates some 10 cm across, a little paler at their curled edges, hairline
                // dark cracks between, fading out towards the crust's ragged edge
                float crust = 1.0 - smoothstep(0.25, 0.7, r);
                col = mix(col, pe * vec3(1.1, 1.08, 1.04) + 0.01, crust * 0.6);
                #if CRACK_NET > 0
                // (the crust's own network, src/render/crackNet.ts: the decal is one tile, turned and moved for each;
                // ce in seventeenths of the crust, as its plates were cells of before)
                int k = int(fract(seed * 0.7548) * 8.0);
                vec2 way;
                vec3 cn = crackNet(uCnM, cnTurn(p, k) + fract(vec2(seed * 0.4142, seed * 0.7321)), true, way);
                float fwC = (fwidth(p.x) + fwidth(p.y)) * 17.0;
                float ce = cn.y < 1.5 ? cn.x * ${(CN.mudTexel * 17).toFixed(5)} : 1.0, cw = 0.02 * (1.0 - 0.5 * min(cn.y, 1.0));
                float ck = (1.0 - smoothstep(cw, cw + fwC, ce)) * (1.0 - smoothstep(0.25, 0.6, fwC)) * crust;
                col *= 1.0 + 0.12 * smoothstep(0.085, 0.03, ce) * crust;
                col = mix(col, col * 0.42, ck * 0.85);
                #endif
              }
              col = mix(col, vec3(0.055, 0.037, 0.024), pool);
              a = hol * 0.85;
              rough = mix(mix(0.92, 0.55, mud), 0.04, pool);
              accraSpec = mix(0.5, mix(1.0, 0.5, pool), max(mud, pool)); accraWetGloss = 1.3;
              #if GROUND_DETAIL > 1
              {
                float mppR = fwidth(vRel.x) + fwidth(vRel.z);
                float rK = 1.0 - smoothstep(0.02, 0.1, mppR);
                if (rK > 0.0) {
                  vec2 g = mapGrad(-0.04 * hol * (1.0 - pool), dFdx(vRel.xz), dFdy(vRel.xz)); float gl = length(g);
                  paintG = (gl > 0.6 ? g * (0.6 / gl) : g) * rK;
                }
              }
              #endif
              #else
              float r = length(q) + (n - 0.5) * 0.45;
              a = (1.0 - smoothstep(0.55, 0.95, r)) * 0.85;
              col = mix(vec3(0.045, 0.03, 0.022), vec3(0.16, 0.085, 0.05), smoothstep(0.35, 0.85, r));
              rough = mix(0.08, 0.7, smoothstep(0.4, 0.8, r));
              #endif
            } else if (kind == 10) {                 // pothole: dark hollow, crumbly rim
              float r = length(q) + (n - 0.5) * 0.35;
              a = (1.0 - smoothstep(0.75, 0.95, r)) * fade;
              col = mix(vec3(0.008, 0.007, 0.006), vec3(0.09, 0.07, 0.055), smoothstep(0.3, 0.85, r));
              rough = 1.0;
            } else {                                 // oil stain: soft and a little glossy
              // (a fuel station's, years of them on one spot, size byte over 127: darker, and ragged at the edge)
              float old = step(127.5, vPrm.w), r = length(q) + (n - 0.5) * 0.7 * old;
              a = (1.0 - smoothstep(0.15, 1.0 - 0.1 * old, r)) * (0.55 + 0.45 * n) * mix(0.5, 0.95, old) * fade;
              col = vec3(0.006, 0.006, 0.006); rough = 0.35;
            }
          }
          if (a < 0.004) discard;
          diffuseColor = vec4(col, a * opacity);
          dRough = rough;
          #if RETRO > 0
          // the glass beads in the paint (src/render/retro.ts, Quality.retro): what is left of them, traffic and grime take
          // them before the paint; under the rain's film most of their light is lost
          if (((kind >= 1 && kind <= 6) || (kind >= 17 && kind <= 22)) && (int(vPrm.w + 0.5) & 3) != 2 || kind == 14) {
            bool yel = kind != 14 && (int(vPrm.w + 0.5) & 3) == 1;
            float left = (0.3 + 0.7 * fade) * mix(0.35, 1.0, smoothstep(0.12, 0.5, dot(col, vec3(0.2126, 0.7152, 0.0722))));
            rtFilm = (yel ? vec3(0.95, 0.6, 0.09) : vec3(1.0, 0.99, 0.94)) * left * (1.0 - 0.75 * uWet);
          }
          #endif
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #if GROUND_DETAIL > 0
        if (paintG.x != 0.0 || paintG.y != 0.0) {
          vec3 nWd = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          normal = normalize((viewMatrix * vec4(normalize(nWd - vec3(paintG.x, 0.0, paintG.y)), 0.0)).xyz);
        }
        #endif`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));      // by day the night texture is not read`);
    if (retro > 0) retroPatch(sh, BEADS);
  };
  m.customProgramCacheKey = () => `road-decal-${wear}-gd${gd}-g${gully > 0 ? 1 : 0}-r${retro > 0 ? 1 : 0}`;
  return m;
}

/** Writes 1 into the stencil buffer over open drains; drawn after opaque geometry that may occlude it. */
export function createDrainMaskMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: true,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    stencilWriteMask: 0xff, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
}

/** Load the three road texture arrays (KTX2, Basis Universal transcoded to what the GPU supports). `stones`
 *  (Quality.stone): the normal array with the stone faces after the set's layers (pipeline textures.py
 *  normal_stones: the same eleven layers, byte for byte, and two more; 0.5 MB more to download) */
export async function loadRoadTextures(renderer: THREE.WebGLRenderer, u: RoadUniforms, albedoVariant: 'uastc' | 'etc1s', aniso = 0, stones = false): Promise<{ bytes: number; gpuBytes: number; format: string }> {
  const base = `${import.meta.env.BASE_URL}textures/`;
  const files = [albedoVariant === 'etc1s' ? 'roads_albedo_etc1s.ktx2' : 'roads_albedo.ktx2', stones ? 'roads_normal_stones.ktx2' : 'roads_normal.ktx2', 'roads_orm.ktx2'];
  const r = await loadKtx2(renderer, files.map((f) => base + f), { repeat: true, color: [true, false, false], aniso });
  [u.uAlbedo.value, u.uNormal.value, u.uOrm.value] = r.textures;
  u.uTex.value = 1;
  return r;
}
