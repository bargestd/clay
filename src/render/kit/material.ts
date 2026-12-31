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
// The boats' own pictures (src/render/craft.ts: the jet skis, the outboard, the canoes' painted sides) are arrays of their own,
// loaded with the first boat: layers from CRAFT on in `aKit`. A canoe's painted side is a picture over the kit's painted wood, whose
// relief, lines and chips show through it.
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import { loadKtx2 } from '../ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../materials';
import { rainPatch, rainThing, rainWet } from '../rainWet';

export interface KitTextures { albedo: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; level: number; signs: string[] }

/** one texel in one layer: until the pictures are here */
const texel = (r: number, g: number, b: number): THREE.DataArrayTexture => { const t = new THREE.DataArrayTexture(new Uint8Array([r, g, b, 255]), 1, 1, 1); t.needsUpdate = true; return t; };
const uniforms = { uKitA: { value: null as THREE.Texture | null }, uKitN: { value: null as THREE.Texture | null }, uKitO: { value: null as THREE.Texture | null },
  uCraftA: { value: texel(128, 128, 128) as THREE.Texture }, uCraftN: { value: texel(128, 128, 255) as THREE.Texture } };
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

let craft: Promise<void> | null = null;
/** the boats' pictures, once, before the first of them is drawn: `full` 1024 texels a side (15.4 MB on the GPU), else 512 (3.8); their
 *  normals (2.1 MB) where the kit has its own (Quality.kitTex 2) */
export function craftTextures(renderer: THREE.WebGLRenderer, level: number, full: boolean): Promise<void> {
  return (craft ??= (async () => {
    if (level <= 0) return;
    try {
      const r = await loadKtx2(renderer, [`${TEX_ROOT}craft_albedo${full ? '' : '_half'}.ktx2`, ...(level >= 2 ? [`${TEX_ROOT}craft_normal.ktx2`] : [])], { repeat: true, color: [true, false], aniso: 4 });
      memory.add('kit', r.gpuBytes);
      uniforms.uCraftA.value = r.textures[0];
      if (r.textures[1]) uniforms.uCraftN.value = r.textures[1];
    } catch (e) { console.warn('craft textures', e); }
  })());
}

/** the canoes' designs (wasm/accra-sea craft.rs paints, from the place worker with the first of them): what each size's sides and paint are in
 *  each. A size of canoe is one model, and its design is in its placement's colour, two a design over its red (src/render/assetGeo.ts batchesOf) */
export const craftPaints = { value: new Float32Array(36 * 4) };
const CRAFT_PARS = '#ifdef KIT_CRAFT\nuniform vec4 uCraftPaint[36];\nvec2 gCraft;\n#endif';
const CRAFT_COLOUR = `#include <color_vertex>
  #ifdef KIT_CRAFT
    gCraft = vec2(aKit.x, 0.0);
    float kOf = 0.0;
    #ifdef USE_INSTANCING_COLOR
      kOf = floor(instanceColor.r * 0.5);
      vColor.rgb = color * vec3(instanceColor.r - 2.0 * kOf, instanceColor.gb);
    #endif
    if (aKit.x > 95.5) {
      int kCode = int(aKit.x + 0.5) - 96, kSize = kCode / 3, kWhat = kCode - kSize * 3;
      vec4 kFirst = uCraftPaint[kSize * 9];
      if (kWhat < 2) { gCraft.x = kFirst.w; vColor.rgb *= uCraftPaint[kSize * 9 + 1 + kWhat * 4 + int(kOf)].rgb; }
      else { float kN = mod(kOf, kFirst.z), kIn = floor((kN + 0.5) / kFirst.y); gCraft = vec2(kFirst.x + kIn, (kN - kIn * kFirst.y) / kFirst.y); }
    }
  #endif`;

/** the first layer in `aKit` of the canoes' painted sides (wasm/accra-sea craft.rs CRAFT + BANDS, tools/models/craftpack.mjs) */
const CRAFT_SIDES = 39;

/** whether what floats rides gpuocean's waves (1: the place worker's buoyancy, src/gen/place/buoy.ts, in each floating
 *  batch's aBuoy and aBuoyV) or the clock's slow swell (0: no gpuocean) */
export const buoyOn = { value: 0 };
/** without those answers (Low and Medium): how high the flat sheet stands (m; Quality.surf: with the tide), which what floats
 *  rocks about; 0 where the sheet is at sea level (src/render/water/floats.ts sets it) */
export const buoyLift = { value: 0 };

/**
 * Riding the water, for the kit's and the look's floating programs: a hull's heave (m), pitch (about its length's
 * normal, z) and roll (about its length, x) applied to the model in its own frame, normals too. With gpuocean
 * (uBuoyOn 1): as the place worker last sampled its waves (aBuoy: heave, pitch, roll and when, the page's clock), carried
 * forward by their rates (aBuoyV) to this frame, at most 0.12 s; without: a slow heave and roll from the clock, each
 * instance at its own phase. A few instructions a vertex; nothing on the CPU a frame.
 */
export const FLOAT_PARS = 'attribute vec4 aBuoy;\nattribute vec3 aBuoyV;\nattribute vec4 aWave;\nattribute float aWL;\nuniform float uBuoyOn, uBuoyLift;\nvarying float vWL;';
/**
 * What floats marks its pixels in the scene's alpha, above its waterline or under it (the sea's composite pass then
 * shows the one and draws the water over the other, src/render/gpuocean/composite.ts, instead of cutting it at sea
 * level, which a hull riding the waves is not at). Its waterline (aWL: m in its model's own frame, its draft less its
 * lift) rides with it as it heaves, pitches and rolls; and with the wind's waves (Quality.surf 2 and up) the water stands against
 * it as it is there now (aWave: over that line, how it slopes along and across it and bends along it, each packed with its rate:
 * wasm/accra-sea buoy.rs; without it, 0, 0, 0, 1: nothing). Both marks below 0.2, which the screen-space reflections keep
 * (render/lighting/ssr.ts), and apart from the inland water's (terrain.ts WATER_MARK, 0.125).
 * That line is a plane bent along her, and the short waves at her side stand off it by a hand or two: so what is above it says how far
 * above, up to 40 cm (FLOAT_ABOVE less and more 0.025), and near it the pass asks the sea's own frame (composite.ts hullOf).
 */
export const FLOAT_ABOVE = 0.07, FLOAT_UNDER = 0.18;
export const FLOAT_FRAG_PARS = 'varying float vWL;';
export const FLOAT_MARK = `#include <dithering_fragment>
  #ifndef TONE_MAPPING   // (Low and Medium draw straight to the page's canvas: no pass reads it there, and the page shone through)
  gl_FragColor.a = vWL >= 0.0 ? ${(FLOAT_ABOVE - 0.025).toFixed(3)} + ${(0.05 / 0.4).toFixed(3)} * min(vWL, 0.4) : ${FLOAT_UNDER.toFixed(2)};
  #endif`;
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
    vec4 bV = floor((aWave + 2048.0) / 4096.0), bW = (bV + 2.0 * bdt * (aWave - bV * 4096.0)) * vec4(0.001, 0.0005, 0.0005, 0.00025);
    #ifdef USE_INSTANCING
      vec2 bS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
    #else
      vec2 bS = vec2(1.0);
    #endif
    vec2 bAt = position.xz * bS.x;
    float bShare = 1.0;
    vWL -= bShare * (bW.x + bW.y * bAt.x + bW.z * bAt.y + bW.w * bAt.x * bAt.x) / bS.y;
  } else {
    bHeave = uBuoyLift + sin(uGrass.x * 0.83 + bPh) * 0.09; bPitch = sin(uGrass.x * 0.47 + bPh * 0.6) * 0.008; bRoll = -sin(uGrass.x * 0.61 + bPh * 1.7) * 0.035;
  }
  float bcp = cos(bPitch), bsp = sin(bPitch), bcr = cos(bRoll), bsr = sin(bRoll);
  mat3 bRot = mat3(1.0, 0.0, 0.0, 0.0, bcr, bsr, 0.0, -bsr, bcr) * mat3(bcp, bsp, 0.0, -bsp, bcp, 0.0, 0.0, 0.0, 1.0);
  objectNormal = bRot * objectNormal;`;
/** the same for a boat that may take on water (define KIT_HOLES, Quality.floodBodies over 0): how she stands is in her matrix;
 *  `aLean` is her waterline then, more than aWL, and how it leans along and across her, with the share of the sea's moving she
 *  still takes (none on its bed), 0 to 1, and twice her row in `boatHoles` over it, the first being nobody's (what has none reads
 *  0, 0, 0, 1). In one, for a card takes 16 inputs a vertex and with the waves at her side (aWave) this program is at them all */
const LEAN_PARS = 'attribute vec4 aLean;\nflat varying float vHole;\nvarying vec3 vMP;';
const LEAN_NORMAL = FLOAT_NORMAL
  .replace('vWL = position.y - aWL;', 'vWL = position.y - aWL - aLean.x - aLean.y * position.x - aLean.z * position.z;\n  float bRow = floor(aLean.w * 0.5), bRide = aLean.w - 2.0 * bRow;\n  vHole = bRow; vMP = position;')
  .replace('float bShare = 1.0;', 'float bShare = bRide;')
  .replace('float bcp =', 'bHeave *= bRide; bPitch *= bRide; bRoll *= bRide;\n  float bcp =');
/** the boats' holes (wasm/accra-shore boats.rs `cuts`), a boat a row; none until there is one */
export const boatHoles = { value: new THREE.DataTexture(new Float32Array(8), 2, 1, THREE.RGBAFormat, THREE.FloatType) };
boatHoles.value.needsUpdate = true;
/** the hull is not there inside a hole's ragged edge, on her outside and her inside, and its paint is off a little further; and
 *  her engine (the layers of its pictures: craftpack.mjs) is not drawn where she has none. Boats without a hole pay one compare */
const HOLES_PARS = `uniform highp sampler2D uBoatHoles;
  flat varying float vHole;
  varying vec3 vMP;
  float hullCut() {
    int r = int(vHole + 0.5);
    vec4 h = texelFetch(uBoatHoles, ivec2(0, r), 0), e = texelFetch(uBoatHoles, ivec2(1, r), 0);
    vec3 p = vMP * vec3(h.z, e.x, h.w);
    if (h.y > 0.5 && abs(vKit.x - 33.5) < 0.75) return 1.0;
    float raw = 0.0;
    for (int k = 0; k < 64; k++) {
      if (float(k) >= h.x) break;
      vec4 a = texelFetch(uBoatHoles, ivec2(2 + k * 3, r), 0);
      float u = p.x - a.x;
      if (abs(u) > a.y * a.z * 1.3 + 0.2) continue;
      vec4 b = texelFetch(uBoatHoles, ivec2(3 + k * 3, r), 0), c = texelFetch(uBoatHoles, ivec2(4 + k * 3, r), 0);
      vec2 d;
      if (a.w < 0.0) {       // (a hull that is not round: straight in, from a hand outside of her to past her inside, or past her planks and no further)
        a.w = -1.0 - a.w;
        vec2 q = p.yz - b.xy - b.zw * u;
        float v = q.y * c.x - q.x * c.y, in1 = -dot(q, c.xy);
        if (in1 < -0.1 || in1 > c.z + c.w * abs(v)) continue;
        d = vec2(u / a.z, v) / a.y;
      } else {
        float side = c.x + c.y * u;
        vec2 q = vec2(p.z / (b.x + b.z * u), (side - p.y) / (side - b.y - b.w * u));
        if (abs(length(q) - 0.98) > 0.16) continue;
        d = vec2(u / a.z, (atan(q.y, q.x) - c.z) * c.w) / a.y;
      }
      float f = atan(d.y, d.x), edge = 1.0 + 0.13 * sin(3.0 * f + a.w) + 0.09 * sin(7.0 * f + 2.0 * a.w) + 0.06 * sin(13.0 * f + 5.0 * a.w), l = length(d);
      if (l < edge) return 1.0;
      raw = max(raw, 1.0 - smoothstep(0.0, 1.0, (l - edge) * a.y / (0.025 + 0.02 * sin(9.0 * f + a.w))));
    }
    return raw * 0.99;
  }`;
export const FLOAT_VERTEX = 'transformed = bRot * transformed + vec3(0.0, bHeave, 0.0); /* core: room 1.5 */';

/** the kit material, one-sided or two-sided (its program shared by every kit model); `float`: its own program for
 *  things afloat, which ride the water (FLOAT_NORMAL) */
/** (`craft`: it draws canoes of any design from one model a size) */
export function kitMaterial(shared: SharedUniforms, side: THREE.Side, float = false, holes = false, craft = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side });
  m.defines = { ...(float ? { KIT_FLOAT: 1 } : {}), ...(float && holes ? { KIT_HOLES: 1 } : {}), ...(craft ? { KIT_CRAFT: 1 } : {}) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uNight: shared.uNight, uGrass: shared.uGrass, uBuoyOn: buoyOn, uBuoyLift: buoyLift, ...(holes ? { uBoatHoles: boatHoles } : {}), ...(craft ? { uCraftPaint: craftPaints } : {}) }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aKit;\nattribute vec2 aKUv;\nvarying vec4 vKit;\nvarying vec2 vKUv;\nvarying vec3 vPW;\nuniform vec4 uGrass;
        #ifdef KIT_FLOAT
        ${FLOAT_PARS}
        #endif${holes ? `\n${LEAN_PARS}` : ''}\n${CRAFT_PARS}`)
      .replace('#include <color_vertex>', CRAFT_COLOUR)
      .replace('#include <beginnormal_vertex>', `#ifdef KIT_FLOAT
        ${holes ? LEAN_NORMAL : FLOAT_NORMAL}
        #else
        #include <beginnormal_vertex>
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef KIT_FLOAT
        ${FLOAT_VERTEX}
        #endif
        vKit = aKit * vec4(1.0, 1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0);
        vKUv = aKUv;
        #ifdef KIT_CRAFT
        vKit.x = gCraft.x; vKUv.y += gCraft.y;
        #endif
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
        uniform sampler2DArray uCraftA;
        uniform sampler2DArray uCraftN;
        uniform float uNight;
        varying vec4 vKit;
        varying vec2 vKUv;
        varying vec3 vPW;
        #ifdef KIT_FLOAT
        ${FLOAT_FRAG_PARS}
        #endif
        ${holes ? HOLES_PARS : ''}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <dithering_fragment>', `#ifdef KIT_FLOAT
        ${FLOAT_MARK}
        #else
        #include <dithering_fragment>
        #endif`)
      .replace('#include <color_fragment>', `${holes ? `
        float kRaw = vHole > 0.5 ? hullCut() : 0.0;
        if (kRaw >= 1.0) discard;` : ''}
        // (a boat's own picture, and a canoe's painted side, which lies on the painted wood as the rest of her hull has it: craft.rs)
        // (a picture's fourth channel is how rough it is, none of it polished metal; a larger canoe's planks have their grain under a longer
        // picture: vKit.z)
        bool kPic = vKit.x > 31.5, kSide = vKit.x > ${CRAFT_SIDES - 0.5};
        vec3 kP = kSide ? vec3(vec2(vKUv.x * 3.7333 + 0.9333, vKUv.y * 1.152) * (vKit.z > 0.0 ? 2.0 * vKit.z : 1.0), 6.0) : vec3(vKUv, vKit.x);
        vec4 kD = kPic ? texture(uCraftA, vec3(vKUv, vKit.x - 32.0)) : vec4(0.0);
        vec3 kC = kD.rgb;
        vec4 kA = vec4(kC, 1.0);
        float kShine = 1.0 - smoothstep(0.06, 0.16, kD.a);
        vec3 kO = vec3(1.0, mix(kD.a, 0.28, kShine), 0.0);
        if (kSide || !kPic) { kA = texture(uKitA, kP); kO = texture(uKitO, kP).rgb; }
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
        }
        // (the scan's paint is 0.2 bright: its lights and darks over the picture, and the wood where it has chipped)
        if (kPic) diffuseColor.rgb = kSide ? mix(kA.rgb, kC * mix(1.0, kA.g * 5.0, 0.6), kPaint) : kC * vColor.rgb;${holes ? `
        // (the wood under the paint, round a hole)
        if (kRaw > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, texture(uKitA, vec3(vKUv.yx * 0.7, 5.0)).rgb * vec3(1.35, 1.2, 0.95), kRaw);` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(kO.g, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kPic ? (kSide ? 0.0 : kShine) : vKit.z * (1.0 - kPaint);')
      .replace('#include <normal_fragment_maps>', `{
          vec3 kN = vec3(0.0, 0.0, 1.0);
          if (kSide || !kPic) kN = texture(uKitN, kP).xyz * 2.0 - 1.0;
          // (theirs are baked with the green the other way up: wasm/remesh-core source.rs tangents)
          else if (vKit.y > 0.002) kN = (texture(uCraftN, vec3(vKUv, vKit.y * 255.0 - 1.0)).xyz * 2.0 - 1.0) * vec3(1.0, -1.0, 1.0);
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(kP.xy), st1 = dFdy(kP.xy);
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
    if (rainWet() > 0) { rainPatch(sh as Parameters<typeof rainPatch>[0]); rainThing(sh as Parameters<typeof rainThing>[0]); }
  };
  m.customProgramCacheKey = () => (float ? `propskit-float${holes ? '-holes' : ''}` : 'propskit');
  return m;
}
