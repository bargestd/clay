// Road materials (M4). Solid road geometry samples three KTX2 texture arrays (albedo, normal, AO/roughness; one layer
// per surface material) with world-space UVs: top projection for roads and sidewalks, side projection for kerbs, walls
// and drains. A second, rotated and rescaled albedo sample blended by low-frequency noise breaks up the tiling.
// UVs are taken relative to a floating origin near the camera (uOrigin) plus per-layer fract() offsets computed in
// double precision, so textures stay crisp 20 km from the frame origin where float32 world UVs would swim.
// Decals (markings, ruts, edge dust, patches, potholes, stains) are procedural and alpha-blended over the surface.
// Open drains cut the terrain with the stencil buffer: the mask writes 1, terrain and road surfaces skip those pixels.
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';

/** texture-array layers, mirrored in pipeline/accra_pipeline/textures.py LAYERS and src/gen/roads.ts L */
export const ROAD_LAYERS = ['asphalt', 'asphalt_worn', 'asphalt_light', 'concrete', 'concrete_old', 'pavers', 'laterite', 'gravel', 'concrete_clean'];
/** metres per texture repeat */
const TILE = [4.0, 4.0, 1.8, 3.0, 2.6, 1.7, 4.5, 1.6, 3.2];
/** flat colours (sRGB) until the textures arrive: the textures' mean colours */
const FLAT = [0x3c3c3b, 0x464543, 0x77746f, 0xb4aa95, 0x6c6863, 0x939089, 0xa4613f, 0x807a73, 0xc4c4c2];
/** albedo multiplier per layer: tones the CC0 scans towards the reference pass (laterite less saturated) */
const TINT = [0xffffff, 0xffffff, 0xf2f0ec, 0xe8e8e8, 0xffffff, 0xdcdcdc, 0xffffff, 0xd8d8d8, 0xffffff];
const ROT = { c: 0.8, s: 0.6, scale: 0.71 };       // second (anti-tiling) sample: uv2 = R * uv * scale

export interface RoadUniforms {
  uAlbedo: { value: THREE.Texture | null };
  uNormal: { value: THREE.Texture | null };
  uOrm: { value: THREE.Texture | null };
  uTex: { value: number };
  uOrigin: { value: THREE.Vector3 };
  uOff: { value: THREE.Vector3[] };      // per layer: fract(Ox / tile), fract(Oz / tile), fract(-Oz / tile)
  uOff2: { value: THREE.Vector2[] };     // per layer: fract of the rotated second sample's origin term
  uTile: { value: number[] };
  uFlat: { value: THREE.Color[] };
  uTint: { value: THREE.Color[] };
  /** seconds, for the heat shimmer */
  uTime: { value: number };
  /** 0..1 strength of the hot-asphalt mirage (daytime) */
  uHeat: { value: number };
}

export function createRoadUniforms(): RoadUniforms {
  return {
    uAlbedo: { value: null }, uNormal: { value: null }, uOrm: { value: null }, uTex: { value: 0 },
    uOrigin: { value: new THREE.Vector3() },
    uOff: { value: TILE.map(() => new THREE.Vector3()) },
    uOff2: { value: TILE.map(() => new THREE.Vector2()) },
    uTile: { value: TILE.slice() },
    uFlat: { value: FLAT.map((c) => new THREE.Color(c)) },
    uTint: { value: TINT.map((c) => new THREE.Color(c)) },
    uTime: { value: 0 },
    uHeat: { value: 1 },
  };
}

const fract = (x: number) => x - Math.floor(x);

/** Move the floating UV origin near the camera (call every frame; cheap unless the origin changes). */
export function updateRoadOrigin(u: RoadUniforms, camera: THREE.Camera): void {
  const ox = Math.round(camera.position.x / 512) * 512, oz = Math.round(camera.position.z / 512) * 512;
  const o = u.uOrigin.value;
  if (o.x === ox && o.z === oz) return;
  o.set(ox, 0, oz);
  // top projection uv = (x, -z) / tile; the rotated sample is R * uv * scale with R = [[c, -s], [s, c]]
  for (let k = 0; k < TILE.length; k++) {
    const t = TILE[k], ux = ox / t, uy = -oz / t;
    u.uOff.value[k].set(fract(ux), fract(oz / t), fract(uy));
    u.uOff2.value[k].set(fract((ROT.c * ux - ROT.s * uy) * ROT.scale), fract((ROT.s * ux + ROT.c * uy) * ROT.scale));
  }
}

const NOISE = /* glsl */ `
  float rhash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float rnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rhash(i), rhash(i + vec2(1,0)), u.x), mix(rhash(i + vec2(0,1)), rhash(i + vec2(1,1)), u.x), u.y); }
  // half the gap between the nearest two cell centres: distance to a crack in a cellular (alligator) pattern
  float cellEdge(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)); vec2 o = vec2(rhash(i + g), rhash(i + g + 17.31));
      float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return (d2 - d1) * 0.5; }`;

/** origin-relative world position (exact: the origin is a multiple of 512 m) */
const VERT_REL = /* glsl */ `
  vRel = (modelMatrix * vec4(transformed, 1.0)).xyz - uOrigin;`;

function stencilCut(m: THREE.Material): void {
  m.stencilWrite = true;                 // enables the stencil test in three.js
  m.stencilWriteMask = 0x00;
  m.stencilRef = 1;
  m.stencilFunc = THREE.NotEqualStencilFunc;
}

/** Terrain and road surfaces skip pixels inside open drains (drawn after the mask). */
export function applyDrainCut(m: THREE.Material): void { stencilCut(m); }

export function createRoadMaterial(u: RoadUniforms, shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  stencilCut(m);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight, uHaze: shared.uHaze }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute float aLayer;
        flat varying float vLayer;
        varying vec3 vRel;
        uniform vec3 uOrigin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLayer = aLayer;${VERT_REL}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2DArray uAlbedo;
        uniform sampler2DArray uNormal;
        uniform sampler2DArray uOrm;
        uniform float uTex;
        uniform vec3 uOff[9];
        uniform vec2 uOff2[9];
        uniform float uTile[9];
        uniform vec3 uFlat[9];
        uniform vec3 uTint[9];
        uniform vec3 uOrigin;
        uniform float uNight;
        uniform float uTime;
        uniform float uHeat;
        ${HAZE_PARS}
        flat varying float vLayer;
        varying vec3 vRel;
        ${NOISE}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          int li = int(vLayer + 0.5);
          float tile = uTile[li];
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);     // flat geometric normal, world space
          vec2 uv; vec3 T, B;
          bool top = abs(nW.y) > 0.6;
          if (top) { uv = vec2(vRel.x, -vRel.z) / tile + uOff[li].xz; T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, -1.0); }
          else if (abs(nW.x) > abs(nW.z)) { uv = vec2(vRel.z / tile + uOff[li].y, vRel.y / tile); T = vec3(0.0, 0.0, 1.0); B = vec3(0.0, 1.0, 0.0); }
          else { uv = vec2(vRel.x / tile + uOff[li].x, vRel.y / tile); T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
          vec2 wxz = vRel.xz + uOrigin.xz;                                  // only for low-frequency noise
          vec3 alb = texture(uAlbedo, vec3(uv, vLayer)).rgb;
          if (top) {
            vec2 uv2 = mat2(${ROT.c}, ${ROT.s}, ${-ROT.s}, ${ROT.c}) * ((uv - uOff[li].xz) * ${ROT.scale}) + uOff2[li];
            vec3 alb2 = texture(uAlbedo, vec3(uv2, vLayer)).rgb;
            float bl = smoothstep(0.3, 0.7, rnoise(wxz * 0.045 + 17.0));
            alb = mix(alb, alb2, bl);
          }
          vec3 orm = texture(uOrm, vec3(uv, vLayer)).rgb;
          vec3 tn = texture(uNormal, vec3(uv, vLayer)).xyz * 2.0 - 1.0;
          float macro = rnoise(wxz * 0.021) * 0.6 + rnoise(wxz * 0.13) * 0.4;
          vec3 toCam = cameraPosition - (vRel + uOrigin);
          float dist = length(toCam);
          vec3 V = toCam / max(dist, 1e-3);
          bool asphalt = li <= 2;
          float rough = mix(0.92, clamp(orm.g * 1.05, 0.35, 1.0), uTex);
          // close range: a 4x detail sample of the same scan (about 1 mm a texel at your feet)
          float nearF = top ? (1.0 - smoothstep(5.0, 22.0, dist)) * uTex : 0.0;
          if (nearF > 0.0) {
            vec2 duv = uv * 4.03 + 0.37;
            vec3 dA = texture(uAlbedo, vec3(duv, vLayer)).rgb, dM = textureLod(uAlbedo, vec3(0.5, 0.5, vLayer), 12.0).rgb;
            float r = dot(dA, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(dM, vec3(0.2126, 0.7152, 0.0722)));
            alb *= mix(1.0, clamp(r, 0.5, 1.6), nearF * 0.55);
            vec3 dN = texture(uNormal, vec3(duv, vLayer)).xyz * 2.0 - 1.0;
            tn = normalize(vec3(tn.xy + dN.xy * nearF * 0.7, tn.z));
          }
          // cracking on worn and dusty asphalt, in patches; faded out before it can alias
          if (top && (li == 1 || li == 2) && dist < 60.0 && uTex > 0.5) {
            // ~0.45 m cells in patches a few metres across, hairline and low-contrast like real fatigue cracking
            vec2 cp = wxz * 2.2;
            float wpx = fwidth(cp.x) + fwidth(cp.y);
            float zone = smoothstep(0.62, 0.8, rnoise(wxz * 0.11 + 3.1)) * (li == 1 ? 1.0 : 0.55);
            if (zone > 0.0 && wpx < 0.3) {
              float e = cellEdge(cp + (rnoise(wxz * 1.9) - 0.5) * 0.45);
              float crack = (1.0 - smoothstep(0.018, 0.018 + wpx * 1.2, e)) * zone
                * (1.0 - smoothstep(25.0, 60.0, dist)) * (1.0 - smoothstep(0.12, 0.3, wpx));
              alb *= 1.0 - 0.42 * crack;
              rough = mix(rough, 1.0, crack * 0.5);
            }
          }
          // aggregate glints: a few stone faces tilted at random and nearly polished catch the sun as you move
          if (top && asphalt && dist < 30.0 && uTex > 0.5) {
            vec2 sc = wxz * 40.0;
            float fw = fwidth(sc.x) + fwidth(sc.y);
            vec2 ci = floor(sc);
            float chip = step(0.962, rhash(ci + 3.7)) * (1.0 - smoothstep(0.6, 1.2, fw)) * (1.0 - smoothstep(15.0, 30.0, dist));
            if (chip > 0.0) {
              vec2 rd = vec2(rhash(ci + 9.1), rhash(ci + 4.2)) * 2.0 - 1.0;
              tn = normalize(mix(tn, vec3(rd * 0.4, 1.0), chip));
              rough = mix(rough, 0.1, chip);
            }
          }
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
          float farF = smoothstep(40.0, 160.0, dist);
          tn.xy *= mix(1.0, 0.35, farF);
          rough = mix(rough, max(rough, 0.85), smoothstep(80.0, 250.0, dist));
          // laterite: keep the scan's detail but pull its colour to the dry-season street tone (sRGB ~180,128,92)
          if (li == 6) { float ll = dot(alb, vec3(0.2126, 0.7152, 0.0722)); alb = mix(alb, ll * vec3(1.62, 0.92, 0.6), 0.6); }
          else if (li == 5) alb = mix(alb, vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), 0.75); // grey concrete pavers
          vec3 base = mix(uFlat[li], alb * uTint[li], uTex);
          diffuseColor.rgb *= base * (0.86 + 0.28 * macro) * mix(1.0, mix(1.0, orm.r, 0.55), uTex);
          // the mirage is a reflection: darker albedo, near-mirror roughness, the sky comes from the environment map
          diffuseColor.rgb *= 1.0 - 0.6 * mir;
          roughnessFactor = mix(rough, 0.04, mir);
          vec3 nP = normalize(T * tn.x * uTex + B * tn.y * uTex + nW * mix(1.0, max(tn.z, 0.2), uTex));
          normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);
        }`);
  };
  m.customProgramCacheKey = () => 'road-solid';
  return m;
}

/** Procedural decals: kinds from src/gen/roads.ts DK. */
export function createDecalMaterial(u: RoadUniforms, shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    transparent: true, depthWrite: false, flatShading: true, roughness: 0.75, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  stencilCut(m);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uOrigin: u.uOrigin, uNight: shared.uNight, uHaze: shared.uHaze }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec2 aUv;
        attribute vec4 aPrm;
        varying vec2 vDUv;
        flat varying vec4 vPrm;
        varying vec3 vRel;
        uniform vec3 uOrigin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDUv = aUv; vPrm = aPrm;${VERT_REL}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vDUv;
        flat varying vec4 vPrm;
        varying vec3 vRel;
        uniform vec3 uOrigin;
        uniform float uNight;
        ${HAZE_PARS}
        ${NOISE}
        ${STREETLIGHT_GLSL}
        // signed coverage of [a, b] along x, anti-aliased by the pixel footprint w
        float band(float x, float a, float b, float w){ return clamp(min(x - a, b - x) / max(w, 1e-4) + 0.5, 0.0, 1.0); }`)
      .replace('#include <map_fragment>', /* glsl */ `
        float dRough = 0.62;
        {
          int kind = int(vPrm.x + 0.5);
          float fade = vPrm.y / 255.0, seed = vPrm.z;
          float along = vDUv.x, across = vDUv.y;
          vec2 wxz = vRel.xz + uOrigin.xz;
          float fw = fwidth(along) * 1.2;
          vec3 paint = vec3(0.74, 0.73, 0.69);
          vec3 col = paint; float a = 0.0; float rough = 0.62;
          float fineW = 1.0 - smoothstep(0.3, 1.0, fwidth(wxz.x * 2.7) + fwidth(wxz.y * 2.7));
          float wear = smoothstep(0.18, 0.62, mix(0.5, rnoise(wxz * 2.7 + seed), fineW) * 0.6 + rnoise(wxz * 0.35 + seed) * 0.4 + fade * 0.45 - 0.2);
          if (kind == 1) { float ph = mod(along + seed * 0.03, 9.0); a = band(ph, 0.0, 3.0, fw); }
          else if (kind == 2 || kind == 4 || kind == 5) { a = 1.0; }
          else if (kind == 3) { float ph = mod(along + seed * 0.03, 12.0); a = band(ph, 0.0, 3.0, fw); }
          else if (kind == 6) { float ph = mod(along, 1.0); a = band(ph, 0.25, 0.75, fw); }
          if (kind >= 1 && kind <= 6) { a *= fade * wear; }
          else if (kind == 7) {                      // wheel ruts: compacted, darker laterite
            col = vec3(0.22, 0.10, 0.055); rough = 0.8;
            a = (1.0 - across * across) * (0.25 + 0.2 * rnoise(wxz * 0.9 + seed));
          } else if (kind == 8) {                    // dust on asphalt edges / loose laterite spilling off unpaved roads
            bool spill = vPrm.w > 0.5;
            col = spill ? vec3(0.30, 0.16, 0.085) : vec3(0.33, 0.21, 0.13); rough = 0.95;
            float t = 1.0 - clamp(across, 0.0, 1.0);
            float br = rnoise(wxz * 0.8 + seed) * 0.65 + rnoise(wxz * 3.1 + seed) * 0.35;
            a = fade * t * t * smoothstep(0.15, 0.75, br) * (spill ? 0.9 : 0.75);
          } else {                                   // blobs: uv in 0..1
            vec2 p = vec2(along, across);
            vec2 q = (p - 0.5) * 2.0;
            float n = rnoise(wxz * 1.7 + seed);
            if (kind == 9) {                         // patch: fresher or greyer asphalt, ragged edges
              float e = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
              a = smoothstep(0.0, 0.08, e + (n - 0.5) * 0.14) * fade * 0.45;
              col = mod(seed, 2.0) < 1.0 ? vec3(0.022, 0.022, 0.021) : vec3(0.07, 0.068, 0.064);
              rough = 0.9;
            } else if (kind == 12) {                 // gully grate: iron frame with slots, along the kerb
              float fr = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
              float slots = step(0.5, fract(p.x * 7.0)) * step(0.16, fr);
              a = 0.95; col = mix(vec3(0.05, 0.048, 0.045), vec3(0.006), slots); rough = 0.55;
            } else if (kind == 13) {                 // manhole cover: round, ringed, a little shiny
              float r = length(q);
              a = 1.0 - smoothstep(0.9, 1.0, r);
              float ring = smoothstep(0.78, 0.82, r) * (1.0 - smoothstep(0.86, 0.9, r));
              float hatch = step(0.5, fract((p.x + p.y) * 9.0)) * 0.3;
              col = mix(vec3(0.045, 0.043, 0.04) * (0.85 + hatch), vec3(0.11, 0.1, 0.09), ring); rough = 0.45;
            } else if (kind == 14) {                 // lane arrow: p.x from tail (0) to tip (1), q.y across
              int at = int(vPrm.w + 0.5);
              float v = p.y, fwv = fwidth(v) * 1.5 + 0.02;      // the arrow quad spans v = -1..1 across
              float shaft = band(v, -0.11, 0.11, fwv) * band(p.x, 0.0, 0.66, fwidth(p.x) + 0.01);
              float head = 0.0;
              if (at == 1) head = band(v, -(1.0 - p.x) / 0.34 * 0.95, (1.0 - p.x) / 0.34 * 0.95, fwv) * step(0.6, p.x);
              else {
                float sgn = at == 2 ? -1.0 : 1.0;    // left arrows bend to -v (left of travel), right ones to +v
                float bendU = clamp((p.x - 0.5) / 0.3, 0.0, 1.0);
                float arm = band(v * sgn, 0.0, 0.25 + 0.6 * bendU, fwv) * band(p.x, 0.5, 0.72, fwidth(p.x) + 0.01);
                float tip = band(v * sgn, 0.55, 0.55 + (0.85 - abs(p.x - 0.61) * 4.0) * 0.5, fwv) * band(p.x, 0.4, 0.82, fwidth(p.x) + 0.01);
                head = max(arm, tip);
                shaft *= step(p.x, 0.72);
              }
              a = max(shaft, head) * fade * wear;
            } else if (kind == 15) {                 // puddle in a laterite low spot: dark, wet, glossy, muddy rim
              float r = length(q) + (n - 0.5) * 0.45;
              a = (1.0 - smoothstep(0.55, 0.95, r)) * 0.85;
              col = mix(vec3(0.045, 0.03, 0.022), vec3(0.16, 0.085, 0.05), smoothstep(0.35, 0.85, r));
              rough = mix(0.08, 0.7, smoothstep(0.4, 0.8, r));
            } else if (kind == 10) {                 // pothole: dark hollow, crumbly rim
              float r = length(q) + (n - 0.5) * 0.35;
              a = (1.0 - smoothstep(0.75, 0.95, r)) * fade;
              col = mix(vec3(0.008, 0.007, 0.006), vec3(0.09, 0.07, 0.055), smoothstep(0.3, 0.85, r));
              rough = 1.0;
            } else {                                 // oil stain: soft and a little glossy
              float r = length(q);
              a = (1.0 - smoothstep(0.15, 1.0, r)) * (0.55 + 0.45 * n) * 0.5 * fade;
              col = vec3(0.006, 0.006, 0.006); rough = 0.35;
            }
          }
          if (a < 0.004) discard;
          diffuseColor = vec4(col, a * opacity);
          dRough = rough;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dRough;')
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));`);
  };
  m.customProgramCacheKey = () => 'road-decal';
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

/** Load the three road texture arrays (KTX2, Basis Universal transcoded to what the GPU supports). */
export async function loadRoadTextures(renderer: THREE.WebGLRenderer, u: RoadUniforms, albedoVariant: 'uastc' | 'etc1s'): Promise<{ bytes: number; gpuBytes: number; format: string }> {
  const base = `${import.meta.env.BASE_URL}`;
  const loader = new KTX2Loader().setTranscoderPath(`${base}basis/`).detectSupport(renderer);
  const files = [albedoVariant === 'etc1s' ? 'roads_albedo_etc1s.ktx2' : 'roads_albedo.ktx2', 'roads_normal.ktx2', 'roads_orm.ktx2'];
  let bytes = 0;
  const texs = await Promise.all(files.map(async (f) => {
    const url = `${base}textures/${f}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    bytes += buf.byteLength;
    return new Promise<THREE.CompressedArrayTexture>((resolve, reject) => loader.parse(buf, resolve as (t: THREE.CompressedTexture) => void, reject));
  }));
  loader.dispose();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  let gpuBytes = 0;
  texs.forEach((t, i) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = aniso;
    if (i > 0) t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
    for (const mip of t.mipmaps as unknown as { data: ArrayBufferView }[]) gpuBytes += mip.data.byteLength;
  });
  u.uAlbedo.value = texs[0]; u.uNormal.value = texs[1]; u.uOrm.value = texs[2];
  u.uTex.value = 1;
  return { bytes, gpuBytes, format: String(texs[0].format) };
}
