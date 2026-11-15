// The props kit's material (the editor's Accra asset library, src/render/kit/models.ts): one MeshStandardMaterial (one
// program, front and two-sided) for every kit model and for Clay's procedural props made over in it, so a model is one
// draw a block however many surfaces it has. Its surfaces sample one texture array (public/textures/props_*.ktx2,
// pipeline props_textures.py: CC0 scans and this project's signs), the layer, paint, metalness and glow per vertex
// (`aKit`), the texture coordinates per vertex in the layer's tiles (`aKUv`). Where the scan is paint (the AO/roughness
// texture's third channel) the vertex colour times the placement's colour tints it, over its own chips and rust.
// Normals from the normal map in a frame made from the screen derivatives (no tangents stored). On the wood scans, which
// have no paint, `paint` is a stain: the wood's own grain in the colour (the treated power poles). At night the city's
// street light and the signs' own glow, as the street furniture's look material does. Quality.kitTex: 2 every texture,
// 1 the colours only (Low: the signs and the scans' colour, flat normals and each layer's mean roughness), 0 none (each
// layer its mean colour): the same program whichever, nothing loaded at 0.
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import { loadKtx2 } from '../ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../materials';

export interface KitTextures { albedo: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; level: number; signs: string[] }

const uniforms = { uKitA: { value: null as THREE.Texture | null }, uKitN: { value: null as THREE.Texture | null }, uKitO: { value: null as THREE.Texture | null } };
/** the kit's texture arrays, for the materials that sample its scans too (the landmarks' timber, heroMaterial.ts): the
 *  same uniform objects, so they follow the means and the arrays as they arrive */
export const kitTex = uniforms;
let loading: Promise<KitTextures> | null = null;

const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;

type KitMeta = { layers: string[]; mean: number[][]; signs: string[] };
let meta: Promise<KitMeta> | null = null;
const metaOf = () => (meta ??= fetch(`${TEX_ROOT}props.json`).then((r) => r.json() as Promise<KitMeta>));

/** one texel a layer: its mean colour, a flat normal, its mean AO, roughness and paint */
function meanTextures(meta: KitMeta): KitTextures {
  const n = meta.layers.length;
  const layer = (f: (k: number) => number[], srgb: boolean) => {
    const d = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) d.set(f(k), k * 4);
    const tx = new THREE.DataArrayTexture(d, 1, 1, n);
    tx.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tx.needsUpdate = true;
    return tx;
  };
  return { albedo: layer((k) => [...meta.mean[k].slice(0, 3), 255], true), normal: layer(() => [128, 128, 255, 255], false),
    orm: layer((k) => [...meta.mean[k].slice(3, 6), 255], false), level: 0, signs: meta.signs };
}

/** each layer's mean on the kit's material until kitTextures has its arrays (props.json alone, 3.5 kB): for what the
 *  kit draws before the city is flyable, whose textures are not on the way to it (src/render/streetLights.ts) */
export function kitMeans(): Promise<void> {
  return metaOf().then((m) => {
    if (uniforms.uKitA.value) return;
    const t = meanTextures(m);
    uniforms.uKitA.value = t.albedo; uniforms.uKitN.value = t.normal; uniforms.uKitO.value = t.orm;
  });
}

/** the kit's textures, loaded once (Quality.kitTex: 2 all, 1 the colours, 0 one texel a layer) */
export function kitTextures(renderer: THREE.WebGLRenderer, level: number): Promise<KitTextures> {
  loading ??= (async () => {
    const t = meanTextures(await metaOf());
    if (level > 0) {
      try {
        const kinds = level >= 2 ? ['albedo', 'normal', 'orm'] : ['albedo'];
        const r = await loadKtx2(renderer, kinds.map((k) => `${TEX_ROOT}props_${k}.ktx2`), { repeat: true, color: kinds.map((k) => k === 'albedo'), aniso: 4 });
        memory.add('kit', r.gpuBytes);
        t.albedo = r.textures[0];
        if (level >= 2) { t.normal = r.textures[1]; t.orm = r.textures[2]; }
        t.level = level;
      } catch (e) { console.warn('kit textures', e); }
    }
    uniforms.uKitA.value = t.albedo; uniforms.uKitN.value = t.normal; uniforms.uKitO.value = t.orm;
    return t;
  })();
  return loading;
}

/** whether what floats rides gpuocean's waves (1: the place worker's buoyancy, src/gen/place/buoy.ts, in each floating
 *  batch's aBuoy and aBuoyV) or the clock's slow swell (0: no gpuocean) */
export const buoyOn = { value: 0 };

/**
 * Riding the water, for the kit's and the look's floating programs: a hull's heave (m), pitch (about its length's
 * normal, z) and roll (about its length, x) applied to the model in its own frame, normals too. With gpuocean
 * (uBuoyOn 1): as the place worker last sampled its waves (aBuoy: heave, pitch, roll and when, the page's clock), carried
 * forward by their rates (aBuoyV) to this frame, at most 0.12 s; without: a slow heave and roll from the clock, each
 * instance at its own phase. A few instructions a vertex; nothing on the CPU a frame.
 */
export const FLOAT_PARS = 'attribute vec4 aBuoy;\nattribute vec3 aBuoyV;\nattribute float aWL;\nuniform float uBuoyOn;\nvarying float vWL;';
/**
 * What floats marks its pixels in the scene's alpha, above its waterline or under it (the sea's composite pass then
 * shows the one and draws the water over the other, src/render/gpuocean/composite.ts, instead of cutting it at sea
 * level, which a hull riding the waves is not at). Its waterline (aWL: m in its model's own frame, its draft less its
 * lift) rides with it as it heaves, pitches and rolls. Both marks below 0.2, which the screen-space reflections keep
 * (render/lighting/ssr.ts), and apart from the inland water's (terrain.ts WATER_MARK, 0.125).
 */
export const FLOAT_ABOVE = 0.07, FLOAT_UNDER = 0.18;
export const FLOAT_FRAG_PARS = 'varying float vWL;';
export const FLOAT_MARK = `#include <dithering_fragment>
  gl_FragColor.a = vWL >= 0.0 ? ${FLOAT_ABOVE.toFixed(2)} : ${FLOAT_UNDER.toFixed(2)};`;
export const FLOAT_NORMAL = `#include <beginnormal_vertex>
  vWL = position.y - aWL;
  #ifdef USE_INSTANCING
    float bPh = dot(instanceMatrix[3].xz, vec2(0.131, 0.0719));
  #else
    float bPh = 0.0;
  #endif
  float bHeave, bPitch, bRoll;
  if (uBuoyOn > 0.5) {
    float bdt = clamp(uGrass.x - aBuoy.w, 0.0, 0.12);
    bHeave = aBuoy.x + aBuoyV.x * bdt; bPitch = aBuoy.y + aBuoyV.y * bdt; bRoll = aBuoy.z + aBuoyV.z * bdt;
  } else {
    bHeave = sin(uGrass.x * 0.83 + bPh) * 0.09; bPitch = sin(uGrass.x * 0.47 + bPh * 0.6) * 0.008; bRoll = -sin(uGrass.x * 0.61 + bPh * 1.7) * 0.035;
  }
  float bcp = cos(bPitch), bsp = sin(bPitch), bcr = cos(bRoll), bsr = sin(bRoll);
  mat3 bRot = mat3(1.0, 0.0, 0.0, 0.0, bcr, bsr, 0.0, -bsr, bcr) * mat3(bcp, bsp, 0.0, -bsp, bcp, 0.0, 0.0, 0.0, 1.0);
  objectNormal = bRot * objectNormal;`;
export const FLOAT_VERTEX = 'transformed = bRot * transformed + vec3(0.0, bHeave, 0.0);';

/** the kit material, one-sided or two-sided (its program shared by every kit model); `float`: its own program for
 *  things afloat, which ride the water (FLOAT_NORMAL) */
export function kitMaterial(shared: SharedUniforms, side: THREE.Side, float = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side });
  if (float) m.defines = { KIT_FLOAT: 1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uNight: shared.uNight, uGrass: shared.uGrass, uBuoyOn: buoyOn }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aKit;\nattribute vec2 aKUv;\nvarying vec4 vKit;\nvarying vec2 vKUv;\nvarying vec3 vPW;\nuniform vec4 uGrass;
        #ifdef KIT_FLOAT
        ${FLOAT_PARS}
        #endif`)
      .replace('#include <beginnormal_vertex>', `#ifdef KIT_FLOAT
        ${FLOAT_NORMAL}
        #else
        #include <beginnormal_vertex>
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef KIT_FLOAT
        ${FLOAT_VERTEX}
        #endif
        vKit = aKit * vec4(1.0, 1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0);
        vKUv = aKUv;
        #ifdef USE_INSTANCING
          vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2DArray uKitA;
        uniform sampler2DArray uKitN;
        uniform sampler2DArray uKitO;
        uniform float uNight;
        varying vec4 vKit;
        varying vec2 vKUv;
        varying vec3 vPW;
        #ifdef KIT_FLOAT
        ${FLOAT_FRAG_PARS}
        #endif
        ${STREETLIGHT_GLSL}`)
      .replace('#include <dithering_fragment>', `#ifdef KIT_FLOAT
        ${FLOAT_MARK}
        #else
        #include <dithering_fragment>
        #endif`)
      .replace('#include <color_fragment>', `
        vec4 kA = texture(uKitA, vec3(vKUv, vKit.x));
        vec3 kO = texture(uKitO, vec3(vKUv, vKit.x)).rgb;
        float kPaint = kO.b * vKit.y;
        // the paint: the scan's shading of it, in the vertex's (and the placement's) colour; the rest as scanned, or on a
        // surface that takes no paint, darkened or tinted by its colour (soot on an oven, a stained board)
        // (the multiplier as the hex reads, not as light: sqrt is near enough the sRGB curve)
        vec3 kOther = vKit.y > 0.002 ? vec3(1.0) : sqrt(vColor.rgb);
        diffuseColor.rgb = mix(kA.rgb * kOther, kA.rgb * vColor.rgb * 2.0, kPaint);
        // a stain: \`paint\` on a scan of wood, which has no paint in it (timber, plywood), colours the wood itself, its
        // grain's lights and darks in the vertex's colour as the paint's are (mean 0.5 under it; Kobina, 7 Nov 2026: the
        // canoes' timber, green, for the treated poles)
        float kWood = abs(vKit.x - 5.0) < 0.5 ? 0.0825 : abs(vKit.x - 12.0) < 0.5 ? 0.1424 : 0.0;
        if (kWood > 0.0 && vKit.y > 0.002) {
          float kL = dot(kA.rgb, vec3(0.2126, 0.7152, 0.0722)) / kWood;
          diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * 0.43 * (1.0 + (kL - 1.0) * 0.8), vKit.y);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(kO.g, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vKit.z * (1.0 - kPaint);')
      .replace('#include <normal_fragment_maps>', `{
          vec3 kN = texture(uKitN, vec3(vKUv, vKit.x)).xyz * 2.0 - 1.0;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vKUv), st1 = dFdy(vKUv);
          vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0);
          vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          float det = max(dot(T, T), dot(B, B));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(T * (kN.x * sc) + B * (kN.y * sc) + normal * max(kN.z, 0.2));
        }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= kO.r;
        reflectedLight.indirectSpecular *= kO.r;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vKit.w * (0.15 + uNight * 1.4);
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => (float ? 'propskit-float' : 'propskit');
  return m;
}
