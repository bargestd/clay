// M0 materials, ported from the reference viewer: procedural window shader on metre-space facade UVs, flat-shaded
// vertex-coloured buildings, painted-ground terrain with fbm micro-variation. All GLSL lives in src/render/ so a WebGPU
// port (TSL) only touches this folder (docs/ARCHITECTURE.md §8.9).
import * as THREE from 'three';
import type { RoadUniforms } from './roadMaterial';

export const BAY = 3.0;      // facade bay width (m)
export const FLOOR = 3.2;    // storey height (m)

export interface SharedUniforms {
  uNight: { value: number };
  /** aerial haze on ground surfaces: e-folding distance (m); the ridges 25 km out still read through it */
  uHaze: { value: number };
  /** building streaming radius (m): buildings dither out over its last 14% instead of fogging into pale ghosts */
  uFadeR: { value: number };
  /** painted street-light illuminance over the detail domain (the ground night texture), lit surfaces multiply it */
  uNightTex: { value: THREE.Texture | null };
  /** detail domain for uNightTex: x0, y1, 1 / width, 1 / height (local metres) */
  uGroundRect: { value: THREE.Vector4 };
}

/** Replaces three's fog on ground-level surfaces: haze grows with distance, never quite hides distant terrain. */
export const HAZE_FOG = /* glsl */ `
  #ifdef USE_FOG
    {
      float hzd = length(vHazeW - cameraPosition);
      float hz = 1.0 - exp(-pow(hzd / uHaze, 1.3));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(hz, 0.0, 0.9));
    }
  #endif`;
export const HAZE_PARS = /* glsl */ `uniform float uHaze;`;

/** GLSL: street-light illuminance at a world position (three.js axes), 0 outside the detail domain. */
export const STREETLIGHT_GLSL = /* glsl */ `
  uniform sampler2D uNightTex;
  uniform vec4 uGroundRect;
  vec3 streetLight(vec3 wp) {
    vec2 g = vec2((wp.x - uGroundRect.x) * uGroundRect.z, (uGroundRect.y + wp.z) * uGroundRect.w);
    if (g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0) return vec3(0.0);
    return texture2D(uNightTex, g).rgb;
  }
  // surfaces reflect the street lighting by their albedo, plus a faint haze so black asphalt is not a void
  // falls off faster than the painted glow (pools under the lamps), keeps its hue, a little whiter than sodium
  vec3 streetLit(vec3 albedo, vec3 light) {
    float l = dot(light, vec3(0.2126, 0.7152, 0.0722));
    return mix(vec3(l), light, 0.7) * l * (albedo * 1.9 + 0.006);
  }`;

export function streetLightUniforms(shared: SharedUniforms): Record<string, { value: unknown }> {
  return { uNightTex: shared.uNightTex, uGroundRect: shared.uGroundRect };
}

const NOISE_GLSL = /* glsl */ `
  float vhash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(vhash(i), vhash(i + vec2(1,0)), u.x), mix(vhash(i + vec2(0,1)), vhash(i + vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int k = 0; k < 4; k++){ s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }`;

export function createBuildingMaterial(shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight, uHaze: shared.uHaze, uFadeR: shared.uFadeR });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHazeW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_fragment>', HAZE_FOG)
      .replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
        {
          // screen-door fade at the streaming edge (M2's TAA will smooth it)
          float fd = length(vHazeW.xz - cameraPosition.xz);
          float fade = smoothstep(uFadeR * 0.86, uFadeR * 0.99, fd);
          // interleaved gradient noise: no visible hatching, unlike an ordered pattern
          float ign = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
          if (fade > ign + 0.001) discard;
        }`)
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vHazeW;
        ${HAZE_PARS}
        uniform float uFadeR;
        uniform float uNight;
        float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        {
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float isRoof = step(0.35, dot(normal, upV));
          float noWin = step(5000.0, vUv.x);            // kiosks, sheds, warehouses, gables
          vec2 cellF = vec2(mod(vUv.x, 5000.0), vUv.y) / vec2(${BAY.toFixed(2)}, ${FLOOR.toFixed(2)});
          vec2 cell = fract(cellF), cellId = floor(cellF);
          vec2 aa = fwidth(cellF) * 1.2;
          float win = smoothstep(.2 - aa.x, .2 + aa.x, cell.x) * (1. - smoothstep(.8 - aa.x, .8 + aa.x, cell.x))
                    * smoothstep(.32 - aa.y, .32 + aa.y, cell.y) * (1. - smoothstep(.82 - aa.y, .82 + aa.y, cell.y));
          float wall = (1.0 - isRoof) * step(0.6, vUv.y) * (1.0 - noWin);
          float tiny = smoothstep(0.3, 0.55, max(aa.x, aa.y) / 1.2);
          win *= wall * (1.0 - tiny);
          diffuseColor.rgb *= mix(mix(0.58, 1.0, smoothstep(0.0, 5.0, vUv.y)), 1.0, max(isRoof, step(vUv.y, -0.5)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.06, 0.075), win * 0.85 + wall * tiny * 0.25);
          roughnessFactor = mix(roughnessFactor, 0.14, win);
          float seed = hash12(cellId + vColor.rg * 131.0);
          vec3 warm = mix(vec3(1.0, 0.68, 0.34), vec3(0.78, 0.86, 1.0), step(0.9, seed));
          totalEmissiveRadiance += uNight * (win * step(0.62, seed) * warm * 1.6 + wall * tiny * vec3(1.0, 0.72, 0.42) * 0.16);
        }`);
  };
  return m;
}

export interface TerrainOptions {
  /** road texture arrays and floating origin (src/render/roadMaterial.ts): close-range ground detail */
  road?: RoadUniforms;
  /** paved road coverage mask (detail domain only): roads are painted beyond the road-mesh radius */
  roadMask?: { value: THREE.Texture | null };
  /** road-mesh radius around the camera (m); 0 = painted roads everywhere */
  roadNear?: { value: number };
}

export function createTerrainMaterial(shared: SharedUniforms, map: THREE.Texture | null, night: THREE.Texture | null, o: TerrainOptions = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : 0xa8805e, map, roughness: 0.97, metalness: 0,
    emissive: 0xffffff, emissiveMap: night, emissiveIntensity: 0,
  });
  const detail = !!o.road, masked = !!o.roadMask;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight;
    sh.uniforms.uHaze = shared.uHaze;
    if (o.road) Object.assign(sh.uniforms, { uAlbedo: o.road.uAlbedo, uNormal: o.road.uNormal, uTex: o.road.uTex, uOrigin: o.road.uOrigin, uOff: o.road.uOff, uTile: o.road.uTile });
    if (o.roadMask) Object.assign(sh.uniforms, { uRoadMask: o.roadMask, uRoadNear: o.roadNear ?? { value: 0 } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
      #ifdef USE_EMISSIVEMAP
        totalEmissiveRadiance *= streetLit(diffuseColor.rgb, texture2D(emissiveMap, vEmissiveMapUv).rgb);
      #endif`);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec2 vGUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vWPos'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        varying vec2 vGUv;
        ${HAZE_PARS}
        vec3 streetLit(vec3 albedo, vec3 light) {
          float l = dot(light, vec3(0.2126, 0.7152, 0.0722));
          return mix(vec3(l), light, 0.7) * l * (albedo * 1.9 + 0.006);
        }
        ${masked ? 'uniform sampler2D uRoadMask; uniform float uRoadNear;' : ''}
        ${detail ? 'uniform sampler2DArray uAlbedo; uniform sampler2DArray uNormal; uniform float uTex; uniform vec3 uOrigin; uniform vec3 uOff[9]; uniform float uTile[9];' : ''}
        ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        float tdist = length(vWPos - cameraPosition);
        float nz = fbm(vWPos.xz * 0.045) * 0.6 + mix(fbm(vWPos.xz * 0.37), 0.5, smoothstep(250.0, 900.0, tdist)) * 0.4;
        diffuseColor.rgb *= 0.82 + 0.36 * nz;
        ${masked ? `{
          // paved roads from the mask, only where no road meshes are loaded
          float rm = texture2D(uRoadMask, vGUv).r;
          float dh = length(vWPos.xz - cameraPosition.xz);
          float far = uRoadNear > 0.0 ? smoothstep(uRoadNear * 0.86, uRoadNear * 0.98, dh) : 1.0;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.052, 0.056), rm * far);
        }` : ''}
        ${detail ? `
        // close range: the laterite scan's luminance and bumps over the painted colour (M3 replaces this with splatting)
        float gd = (1.0 - smoothstep(70.0, 260.0, length(vWPos - cameraPosition))) * uTex;
        vec3 gRel = vWPos - uOrigin;
        vec2 guv = vec2(gRel.x, -gRel.z) / uTile[6] + uOff[6].xz;
        if (gd > 0.0) {
          vec3 g1 = texture(uAlbedo, vec3(guv, 6.0)).rgb, g2 = texture(uAlbedo, vec3(guv * 0.37 + 0.31, 7.0)).rgb;
          vec3 gm1 = textureLod(uAlbedo, vec3(0.5, 0.5, 6.0), 12.0).rgb, gm2 = textureLod(uAlbedo, vec3(0.5, 0.5, 7.0), 12.0).rgb;
          float l1 = dot(g1, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(gm1, vec3(0.2126, 0.7152, 0.0722)));
          float l2 = dot(g2, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(gm2, vec3(0.2126, 0.7152, 0.0722)));
          diffuseColor.rgb *= mix(1.0, clamp(mix(l1, l2, 0.35), 0.45, 1.7), gd * 0.8);
        }` : ''}`);
    if (detail) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (gd > 0.0) {
          vec3 tn = texture(uNormal, vec3(guv, 6.0)).xyz * 2.0 - 1.0;
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          vec3 T = normalize(vec3(1.0, 0.0, 0.0) - nW * nW.x), B = cross(nW, T);
          vec3 nP = normalize(T * tn.x * gd + B * tn.y * gd + nW * mix(1.0, max(tn.z, 0.2), gd));
          normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);
        }`);
    }
  };
  m.customProgramCacheKey = () => `terrain-${detail ? 1 : 0}${masked ? 1 : 0}`;
  return m;
}

export function groundTexture(img: ImageBitmap, renderer: THREE.WebGLRenderer, srgb = true): THREE.Texture {
  const t = new THREE.Texture(img);
  t.flipY = false;                       // ImageBitmap rows are north-first; terrain UVs use v = (ymax - y) / height
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
