// Materials for authored buildings (docs/ARCHITECTURE.md §7.5.1; streams in src/gen/hero/out.ts).
// Opaque: physically based, per-vertex sRGB colour, finish, roughness, metalness, baked occlusion and wear; procedural
// detail per finish (concrete mottling, render, cladding, stone joints, louvres), rain streaks and dust near the ground.
// Glass: tinted coated glass (metalness 1 so the diffuse term is zero and F0 is the tinted reflectance), the sky from
// the environment map above the horizon and a dark city below it, and interior mapping behind every pane: a room box
// (floor, ceiling with light panels, side and back walls, desks), blinds at random heights, some rooms lit, more at night.
// Packed faces (Quality.heroPack; streams in src/gen/hero/out.ts): the chunk meshes are instances of one unit quad, a
// face each. The `faces` variants of the materials pick the face's corner for each of the quad's four vertices, take
// its normal from the corners, and its uv from the two the record holds; from there on the shaders are the same.
import * as THREE from 'three';
import { loadKtx2 } from './ktx2';
import type { HeroFaces, HeroMeshPart } from '../gen/hero/out';
import { GRASS_CANOPY_GLSL, GRASS_GLSL, grassCanopyLight, grassDry } from './grassGlsl';
import { CONC_WEATHER_GLSL } from './groundGlsl';
import { kitTex } from './kit/material';
import { FACADE, HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, type SharedUniforms, streetLightUniforms, wetPatch } from './materials';
import { SHOP_ROOM_GLSL, type ShopStockUniforms } from './shopStock';
import { SURFACE_GLSL, reliefTexture } from './surfaces';
import { memory, textureBytes } from '../stream/memory';
import { ANTI_TILE_GLSL, AT_CELL } from './antiTile';
import { FADE_GLSL, fadeUniform } from './fade';
import { BEACH_GLSL } from '../surface/beach';
import { THATCH_BODY, THATCH_GLSL } from '../surface/thatch';
import { BAR0, BAR_BODY, BAR_COLOUR, BAR_FILES, BAR_GLSL, BAR_PAVE, LEDGE } from '../surface/bar';
import { LEDGE_GLSL, ledgeBody, loadScans, noScans, type Scans } from '../surface/ledge';
import { POOL, POOL_COLOUR, POOL_GLSL } from '../surface/pool';
import { MORTAR_TILE, STONE_GLSL, STONE_KINDS, STONE_LAYER } from '../surface/stone';

/** the stones on the landmarks' "Stone pitching" finish (src/surface/stone.ts, Quality.stone): on, the depth's
 *  steps and the technique, and the road arrays they read (shared with the road material: one copy on the GPU) */
function heroStSurf(): string {
  const k = STONE_KINDS.pitch, f = (v: number) => v.toFixed(3);
  return `StSurf(${f(k.kind)}, ${f(k.shape)}, ${f(k.size)}, ${f(k.depth)}, ${f(k.joint)}, ${f(k.mortar)}, ${f(k.round)})`;
}

export interface HeroStone {
  opt: [number, number, number];
  uA: { value: THREE.Texture | null };
  uN: { value: THREE.Texture | null };
  uTex: { value: number };
}

/** Tileable value noise, four octaves in RGBA (4, 8, 16 and 32 cells across), sampled with mipmaps: one texture
 *  fetch replaces a dozen hashes per pixel, and distant surfaces get filtered noise instead of aliasing. */
function noiseTexture(): THREE.DataTexture {
  const N = 256, data = new Uint8Array(N * N * 4);
  const h = (x: number, y: number, s: number) => {
    let v = Math.imul(x * 374761393 + y * 668265263 + s * 2147483647, 0x27d4eb2d);
    v = Math.imul(v ^ (v >>> 15), 0x85ebca6b);
    return ((v ^ (v >>> 13)) >>> 0) / 4294967295;
  };
  [4, 8, 16, 32].forEach((cells, ch) => {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * cells, fy = (y / N) * cells;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const a = h(ix % cells, iy % cells, ch), b = h((ix + 1) % cells, iy % cells, ch);
        const c = h(ix % cells, (iy + 1) % cells, ch), d = h((ix + 1) % cells, (iy + 1) % cells, ch);
        data[(y * N + x) * 4 + ch] = Math.round(255 * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty));
      }
    }
  });
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const COMMON = /* glsl */ `
  uniform sampler2D uNoise;
  float hh12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  // value noise with one cell per unit, and three-octave fbm, from the noise texture (16 units per tile)
  float vn(vec2 p){ return texture2D(uNoise, p * 0.25).r; }
  float fbm3(vec2 p){ vec4 n = texture2D(uNoise, p * 0.25); return dot(n.rgb, vec3(0.5, 0.25, 0.125)) + 0.0625; }
  vec3 srgb2lin(vec3 c){ return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
  // dither out at the edge of the building streaming radius, like the procedural buildings
  void streamFade(vec3 wp, float R) {
    float fd = length(wp.xz - cameraPosition.xz);
    float fade = smoothstep(R * 0.86, R * 0.99, fd);
    float ign = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (fade > ign + 0.001) discard;
  }`;

/** Packed faces, vertex shader: the instance's corners and uv, and the quad vertex's pick of them. `position` is the
 *  unit quad's corner: (0,0) a, (1,0) b, (1,1) c, (0,1) d. Picked, never blended: a corner two faces share is the same
 *  bits in both, as it was when each face had its own vertices. */
const FACE_PARS = /* glsl */ `
        attribute vec3 aFA; attribute vec3 aFB; attribute vec3 aFC; attribute vec3 aFD; attribute vec4 aFUv;`;
// (the normal is rounded to 1/127 as the vertex format stored it in signed bytes: the sun's glint on the glass moves
// with a quarter of a degree of normal, and the picture is to be the same in both formats)
const FACE_NORMAL = /* glsl */ `
        vec3 objectNormal = floor(normalize(cross(aFC - aFA, aFD - aFB)) * 127.0 + 0.5) / 127.0;`;
const FACE_BEGIN = /* glsl */ `
        vec3 transformed = position.y < 0.5 ? (position.x < 0.5 ? aFA : aFB) : (position.x < 0.5 ? aFD : aFC); /* core: corners aFA aFB aFC aFD */`;
const FACE_UV = /* glsl */ `
        vUv = vec2(position.x < 0.5 ? aFUv.x : aFUv.z, position.y < 0.5 ? aFUv.y : aFUv.w);`;

/** Depth-only material for the packed faces: three's own depth material draws a mesh from its `position`, which
 *  here is the unit quad. For the sun's shadow passes (a mesh's `customDepthMaterial`) and, with `rgba`, the picker. */
export function heroFaceDepth(rgba = false): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial(rgba ? { depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide } : {});
  m.customProgramCacheKey = () => 'hero-face-depth';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>${FACE_PARS}`)
      .replace('#include <begin_vertex>', FACE_BEGIN);
  };
  return m;
}

/** what the lamps of a fuel station's shop throw on everything in it, as a share of its colour: by day to lift it out of the shade, by night less (the local lights do the rest) */
export const INDOORS_GLSL = 'mix(vec3(0.50, 0.475, 0.42), vec3(0.17, 0.165, 0.15), uNight)';
/** three's light loop with the sun (a SunLight: src/render/lighting/sunShadow.ts) kept off the walls and ceilings of the shops one walks into */
function sunOutOfShops(): string {
  const at = 'getSunLightInfo( sunLight, directLight );', chunk = THREE.ShaderChunk.lights_fragment_begin; if (!chunk.includes(at)) throw new Error('hero: three\'s light loop changed');
  return chunk.replace(at, `${at}\n\t\tdirectLight.color *= 1.0 - hIndoors * step(vWN.y, 0.5);`);
}
export interface HeroMaterials {
  /** the chunk meshes are packed faces (Quality.heroPack): `opaque`, `detail` and `glass` are the variants for them */
  faces: boolean;
  /** packed faces: what the sun's shadow passes draw them with */
  depth: THREE.MeshDepthMaterial | null;
  opaque: THREE.MeshStandardMaterial;
  /** the small parts: the opaque material with a dithered fade out to `detailR` */
  detail: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  /** double-sided twins for the hand-built landmark models (src/render/landmarks.ts), whose faces are not all wound
   *  outwards: same shaders, no back-face culling */
  landmark: THREE.MeshStandardMaterial;
  /** the landmarks' near parts (a stadium's seats: near_* in Blender), double-sided, dithered out to `detailR` */
  landmarkDetail: THREE.MeshStandardMaterial;
  /** another of `landmarkDetail`, dithered out to a range of its own (the beach bars' fittings, src/render/nearKits.ts):
   *  the same program, so nothing is compiled for it */
  nearTo(range: { value: number }): THREE.MeshStandardMaterial;
  landmarkGlass: THREE.MeshStandardMaterial;
  /** the landmark models' clear glass (balustrades, glass boxes): seen through, blended after the opaque scene */
  landmarkClear: THREE.MeshStandardMaterial;
  detailR: { value: number };
  /** the fuel stations' signs (src/fuel/atlas.ts): a blank texel until loadFuelSigns() (Quality.fuel) */
  logos: { value: THREE.Texture };
  /** how near the glass of a fuel station's shop one walks into gives way to what is in it (m; 0: never), set once its racks' pictures are in (src/fuel/forecourt.ts) */
  fuelIn: { value: number };
  /** the landmarks' murals atlas (4 x 4 tiles, tools/hero/murals_paint.py): a blank texel until loadMurals()
   *  (Quality.murals) */
  murals: { value: THREE.Texture };
  /** thatch's scans (Quality.thatch, src/surface/thatch.ts): `want` is called when the first thatch comes in, and
   *  loads them once; until then, and with none, a thatch is its straw's mean colour */
  thatch: Scans;
  /** the beach bars' scans and pictures (Quality.barTex, src/surface/bar.ts), as thatch's: `want` when the first model
   *  with them comes in; until then their mean colour */
  bar: { a: { value: THREE.Texture }; n: { value: THREE.Texture }; p: { value: THREE.Texture }; on: { value: number }; want: () => void };
}

/** The fuel stations' signs (Quality.fuel): one 2048 x 4096 KTX2 sheet of 16 square cells over 16 wide ones (src/fuel/atlas.ts), drawn by tools/fuel/signs.mjs. Faces
 *  whose finish is 16 + a cell show it (wasm/accra-fuel canopy.rs `sign`); loaded once, after the city, only with the stations on. */
export function loadFuelSigns(m: HeroMaterials, renderer: THREE.WebGLRenderer): void {
  loadKtx2(renderer, [`${import.meta.env.BASE_URL}textures/fuel-signs.ktx2`], { color: [false], aniso: 8 }).then((r) => {
    if (!r.textures[0]) return;
    m.logos.value = r.textures[0];               // (the shader takes the texels as sRGB: srgb2lin)
    memory.add('fuelSigns', r.gpuBytes);
  }).catch((e) => console.warn('fuel signs:', e));
}

/** The landmarks' painted murals (Quality.murals; the Flower Pot Interchange's columns and caps): one 2048 x 2048 KTX2
 *  atlas of 4 x 4 tiles, painted by tools/hero/murals_paint.py. Faces whose finish is 49 + a tile show it at their own
 *  texture coordinates (src/gen/landmark.ts, materials mu_<tile>); loaded once, after the city. */
export function loadMurals(m: HeroMaterials, renderer: THREE.WebGLRenderer): void {
  loadKtx2(renderer, [`${import.meta.env.BASE_URL}textures/murals-flowerpot.ktx2`], { color: [false], aniso: 4 }).then((r) => {
    const t = r.textures[0];
    if (!t) return;
    m.murals.value = t;                          // (the shader takes the texels as sRGB: srgb2lin, as the logos)
    memory.add('murals', r.gpuBytes);
  }).catch((e) => console.warn('murals:', e));
}

/** Thatch's scans (Quality.thatch, src/surface/thatch.ts), once: 1024 the colour with its height and the slopes, hollows
 *  and roughness, 512 the colour alone at half size. Sent to the GPU one at a time, a frame apart. */
export function loadThatch(m: HeroMaterials, renderer: THREE.WebGLRenderer, size: number): void {
  loadScans(m.thatch, renderer, size);
}

/** The beach bars' materials (Quality.barTex, src/surface/bar.ts), once: 1024 the colours, three files put together as one
 *  array, and the slopes; 768 the scans' colours at half size and the pictures whole; 512 both at half size, in one array.
 *  Sent to the GPU a layer a frame. */
export function loadBar(m: HeroMaterials, renderer: THREE.WebGLRenderer, size: number): void {
  m.bar.want = () => {};
  const at = `${import.meta.env.BASE_URL}textures/`, full = size > 768, own = size > 512 && !full;
  const files = full ? [...BAR_FILES, 'bar_n'] : ['bar_half', own ? BAR_FILES[BAR_FILES.length - 1] : 'bar_half_art'];
  loadKtx2(renderer, files.map((f) => `${at}${f}.ktx2`), { repeat: true, color: files.map((f) => f !== 'bar_n'), aniso: full ? 8 : 4 }).then(async (r) => {
    // (all but the slopes, or the pictures of an array of their own, are one array)
    const apart = full || own ? r.textures.length - 1 : r.textures.length, colours = r.textures.slice(0, apart);
    const n = full ? r.textures[apart] : null, pics = own ? r.textures[apart] : null;
    const a = colours.length > 1 ? joinArrays(colours as THREE.CompressedArrayTexture[]) : colours[0] as THREE.CompressedArrayTexture;
    for (const t of [a, n as THREE.CompressedArrayTexture | null, pics as THREE.CompressedArrayTexture | null]) {
      if (!t) continue;
      const depth = (t.image as unknown as { depth: number }).depth;
      for (let l = 0; l < depth; l++) {
        await new Promise((ok) => setTimeout(ok, 17));
        t.addLayerUpdate(l);
        t.needsUpdate = true;
        renderer.initTexture(t);
      }
    }
    m.bar.a.value = a;
    if (n) m.bar.n.value = n;
    if (pics) m.bar.p.value = pics;
    m.bar.on.value = 1;
    memory.add('barTex', r.gpuBytes);
  }).catch((e) => console.warn('bar textures:', e));
}

/** texture arrays of one size and format, one after the other in a single array */
function joinArrays(ts: THREE.CompressedArrayTexture[]): THREE.CompressedArrayTexture {
  const t0 = ts[0], depth = ts.reduce((s, t) => s + (t.image as unknown as { depth: number }).depth, 0);
  if (ts.some((t) => t.format !== t0.format)) throw new Error(`formats differ: ${ts.map((t) => t.format).join(', ')}`);
  const mips = (t0.mipmaps as unknown as { data: Uint8Array; width: number; height: number }[]).map((m0, i) => {
    const parts = ts.map((t) => (t.mipmaps as unknown as { data: Uint8Array }[])[i].data);
    const data = new Uint8Array(parts.reduce((s, p) => s + p.byteLength, 0));
    let o = 0;
    for (const p of parts) { data.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), o); o += p.byteLength; }
    return { data, width: m0.width, height: m0.height };
  });
  const t = new THREE.CompressedArrayTexture(mips as unknown as THREE.CompressedTextureMipmap[] as never, t0.image.width, t0.image.height, depth, t0.format, t0.type);
  t.wrapS = t0.wrapS; t.wrapT = t0.wrapT;
  t.minFilter = t0.minFilter; t.magFilter = t0.magFilter;
  t.anisotropy = t0.anisotropy;
  t.colorSpace = t0.colorSpace;
  return t;
}

/** World position and normal for the haze, fades and weathering. Instanced landmark parts (src/render/landmarks.ts:
 *  a market's screen blocks) go through their instance matrix, and get the facade uv that convert() gives merged parts
 *  (metres along the wall, height above the model's base, which is the mesh's own position). */
const INSTANCED_WORLD = `
        #ifdef USE_INSTANCING
          vec4 hIW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          vHazeW = hIW.xyz;
          vWN = normalize(mat3(instanceMatrix) * normal);
          float hIL = length(vWN.xz) + 1e-6;
          #ifdef BEACH_FIN
          // (the beach bars' scans keep the shape's own coordinates, each part at a place of its own along the grain and
          // a little lighter or darker than the next; a painted picture stays in its frame)
          if (aCol.a * 255.0 > ${BAR0 - 0.5} && aCol.a * 255.0 < ${LEDGE - 0.5}) {
            // (nothing of the kind for a part there is one of, its origin the model's; the slabs are cut from corners of
            // their layer, not strips)
            float hIR = fract(dot(instanceMatrix[3].xyz, vec3(1.7183, 0.8191, 2.6651)));
            if (aCol.a * 255.0 < ${BAR0 + 10.5} && dot(instanceMatrix[3].xyz, instanceMatrix[3].xyz) > 0.0) { vUv.y += hIR; vCol.rgb *= 0.86 + 0.2 * fract(hIR * 7.31); }
          } else
          #endif
          vUv = abs(vWN.y) < 0.7 ? vec2(hIW.x * (-vWN.z / hIL) + hIW.z * (vWN.x / hIL), hIW.y - modelMatrix[3].y) : vec2(hIW.x, -hIW.z);
        #else
          vHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vWN = normal;
        #endif`;

/** `faces`: the chunk meshes' materials are for packed faces (the landmark models' twins never are). */
/** `relief`: Quality.facadeRelief, the surfaces' relief close up (m; 0 none), as on the procedural buildings */
/** `weather`: Quality.groundDetail, concrete's rain runs and mould (groundGlsl.ts concWeather); 0 the plain streaks */
export function createHeroMaterials(shared: SharedUniforms, detailR: number, faces = false, relief = 0, canopy = 0, weather = 0, stone?: HeroStone, shops: { level: number; u: ShopStockUniforms } | null = null, straw: [size: number, steps: number] = [0, 0],
  bars = 0): HeroMaterials {
  const st = stone && stone.opt[0] > 0 ? stone : undefined;
  const rt = relief > 0 ? reliefTexture() : null;
  const uNoise = { value: noiseTexture() };
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  const uLogos = { value: blank as THREE.Texture };
  const uMurals = { value: blank as THREE.Texture };
  const blank2 = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2);
  blank2.needsUpdate = true;
  const thatch: HeroMaterials['thatch'] = noScans();
  const bar: HeroMaterials['bar'] = { a: { value: blank2 }, n: { value: blank2 }, p: { value: blank2 }, on: { value: 0 }, want: () => {} };
  const uDetailR = { value: detailR }, fuelIn = { value: 0 };
  // ---------------------------------------------------------------------------------------------- opaque
  const makeOpaque = (detail: boolean, double = false, packed = false, range = uDetailR) => {
  const opaque = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: double ? THREE.DoubleSide : THREE.FrontSide });
  // (the lawns lit as a layer of blades: Quality.grassCanopy, grassGlsl.ts)
  opaque.defines = detail ? { USE_UV: '', HERO_DETAIL: '', GRASS_CANOPY: canopy } : { USE_UV: '', GRASS_CANOPY: canopy };
  (opaque.defines as Record<string, string>).SUN_FLAT = '';    // (its normals are its faces' own: sunShadow.ts)
  // (not on the hand-built landmarks, the double-sided ones: their uv is the model's, not metres on the facade)
  const rl = double ? null : rt;
  if (rl) (opaque.defines as Record<string, string>).HERO_RELIEF = '';
  if (weather > 0) (opaque.defines as Record<string, string>).CONC_WEATHER = '';
  if (st) Object.assign(opaque.defines as Record<string, number>, { STONE: 1, ST_RELIEF: st.opt[1], ST_METHOD: st.opt[2] });
  // (bamboo and corrugated zinc, the landmarks' finishes 68 and 69: src/surface/beach.ts; thatch, 70:
  // src/surface/thatch.ts, its scans on all but the small near parts)
  if (double) Object.assign(opaque.defines as Record<string, string | number>, { BEACH_FIN: '', LL_FRONT: '', THATCH: straw[1], LEDGE: straw[1], BAR_TEX: bars }, straw[0] && !detail ? { THATCH_TEX: straw[0], LEDGE_TEX: straw[0], ...(straw[0] > 512 ? { LEDGE_FULL: '' } : {}) } : {});
  opaque.customProgramCacheKey = () => (detail ? 'hero-detail' : 'hero-opaque') + (double ? '-2s' : '') + (packed ? '-f' : '') + (rl ? '-r' : '') + (canopy ? `-gc${canopy}` : '') + (weather > 0 ? '-cw' : '') + (st ? `-st${st.opt[1]}.${st.opt[2]}` : '') + (double ? `-th${detail ? 0 : straw[0]}.${straw[1]}-bar${bars}` : '');
  opaque.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight, uHaze: shared.uHaze, uFadeR: shared.uFadeR, uNoise, uDetailR: range, uGrass: shared.uGrass, uGDry: grassDry.uGDry, uLogos,
      uMurals, uKitA: kitTex.uKitA, uKitN: kitTex.uKitN });
    if (rl) Object.assign(sh.uniforms, { uFacade: FACADE.uFacade, uRelief: { value: rl.tex }, uReliefG: { value: rl.g }, uProbe: { value: null }, uProbeInfo: { value: new THREE.Vector4() } });
    if (st) Object.assign(sh.uniforms, { uStA: st.uA, uStN: st.uN, uStTex: st.uTex, uFade: fadeUniform });
    if (double) Object.assign(sh.uniforms, { uFade: fadeUniform, uThA: thatch.a, uThN: thatch.n, uThOn: thatch.on, uBarA: bar.a, uBarN: bar.n, uBarP: bar.p, uBarOn: bar.on }, streetLightUniforms(shared));
    wetPatch(sh, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aCol; attribute vec4 aPbr;${packed ? FACE_PARS : ''}
        varying vec4 vCol; varying vec4 vPbr; varying vec3 vHazeW; varying vec3 vWN;`);
    if (packed) {
      // (a flat polygon's faces carry finish + 128: their uv is their place on the map)
      sh.vertexShader = sh.vertexShader
        .replace('#include <uv_vertex>', '')
        .replace('#include <beginnormal_vertex>', FACE_NORMAL)
        .replace('#include <begin_vertex>', `${FACE_BEGIN}
        vPbr = aPbr;
        vHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = objectNormal;
        float fMap = step(0.5, aCol.a);
        vCol = vec4(aCol.rgb, aCol.a - fMap * (128.0 / 255.0));
        ${FACE_UV}
        if (fMap > 0.5) vUv = vec2(vHazeW.x, -vHazeW.z);`);
    } else {
      sh.vertexShader = sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCol = aCol; vPbr = aPbr;
        ${INSTANCED_WORLD}`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vCol; varying vec4 vPbr; varying vec3 vHazeW; varying vec3 vWN;
        uniform float uNight; uniform float uFadeR; uniform float uDetailR; uniform vec4 uGrass; uniform vec4 uGDry; uniform sampler2D uLogos; uniform sampler2D uMurals;
        uniform sampler2DArray uKitA; uniform sampler2DArray uKitN;
        #ifdef BEACH_FIN
        ${STREETLIGHT_GLSL}
        #endif
        ${HAZE_PARS}
        ${COMMON}
        #ifdef CONC_WEATHER
        #define CWN(p) texture2D(uNoise, (p) * 0.03125).a
        #define CWB(p) texture2D(uNoise, (p) * 0.03125).ag
        #define CWH(c) hh12(c)
        ${CONC_WEATHER_GLSL}
        #endif
        ${GRASS_GLSL}
        #if GRASS_CANOPY > 0
        ${GRASS_CANOPY_GLSL}
        #endif
        #ifdef STONE
        uniform sampler2DArray uStA; uniform sampler2DArray uStN; uniform float uStTex;
        ${ANTI_TILE_GLSL}
        ${FADE_GLSL}
        #define ST_N uStN
        ${STONE_GLSL}
        #endif
        #ifdef BEACH_FIN
        #ifndef STONE
        ${ANTI_TILE_GLSL}
        ${FADE_GLSL}
        #endif
        ${BEACH_GLSL}
        ${THATCH_GLSL}
        #define LG_H(p) hh12(p)
        #define LG_N(p) vn(p)
        ${LEDGE_GLSL}
        ${BAR_GLSL}
        ${POOL_GLSL}
        #endif`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        streamFade(vHazeW, uFadeR);
        #ifdef HERO_DETAIL
        {
          // small parts dither out between 70% and 100% of their range; the glass draws the mullion lines beyond
          float dd = length(vHazeW - cameraPosition);
          float fd = smoothstep(uDetailR * 0.7, uDetailR, dd);
          float ign = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy) + 17.0, vec2(0.06711056, 0.00583715))));
          if (fd > ign + 0.001) discard;
        }
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #if GRASS_CANOPY > 0
        grsCanopy = 0.0;
        #endif
        float hFin = floor(vCol.a * 255.0 + 0.5);
        vec3 hBase = srgb2lin(vCol.rgb);
        vec2 hFu = vUv;                                     // metres along the facade, metres above the datum
        float hPx = max(max(fwidth(hFu.x), fwidth(hFu.y)), 1e-4);
        vec2 hFuX = dFdx(hFu), hFuY = dFdy(hFu);
        float hNear = 1.0 - smoothstep(0.02, 0.12, hPx);    // fine detail fades with the size of a pixel
        float hHoriz = step(0.7, abs(vWN.y));
        vec2 hWq = hHoriz > 0.5 ? vHazeW.xz : hFu;
        float hMot = fbm3(hWq * vec2(0.9, 0.7));
        float hK = 1.0;
        #ifdef BEACH_FIN
        barLit = 0.0; barDay = 0.0;
        ${BAR_PAVE}
        #endif
        float hRufA = 0.0, hMetK = 1.0;                     // (the beach finishes' own: rust is rough and no metal)
        vec2 hRockSl = vec2(0.0);                           // (crushed rock: its stones' faces' tilt, lit in the landmarks' normal step)
        float hLogo = step(15.5, hFin) * step(hFin, 47.5);
        float hMural = step(48.5, hFin) * step(hFin, 64.5);
        // a lamp (the landmarks' lamp finish, 48: a soffit light, a fountain's step lights): its colour given off, a
        // little by day and fully at night (the bloom spreads it)
        float hLamp = step(47.5, hFin) * step(hFin, 48.5);
        // floodlit at night (the finish 65: the Nkrumah statue at Circle, Kobina 8 Nov 2026 "will be nice if it lights up
        // at night"): its own colour given off at night only, as if lit from its foot, no light of its own
        float hLit = step(64.5, hFin) * step(hFin, 65.5);
        if (hLogo > 0.5) {              // a sign (the fuel stations' sheet, src/fuel/atlas.ts): cell hFin - 16 at the face's uv, v up across the
          // cell, rows from the top; 0 to 15 a quarter of the sheet wide, 16 to 31 a half. Clear texels are not there (the face behind
          // shows). Any wear: one of the copies behind a raised letter, which are its sides, darker
          float lt = hFin - 16.0;
          vec2 lq = lt < 15.5 ? vec2((mod(lt, 4.0) + vUv.x) / 4.0, (floor(lt / 4.0) + 1.0 - vUv.y) / 8.0)
            : vec2((mod(lt, 2.0) + vUv.x) / 2.0, 0.5 + (floor((lt - 16.0) / 2.0) + 1.0 - vUv.y) / 16.0);
          vec4 lg = texture2D(uLogos, lq);
          if (lg.a < 0.5) discard;
          hBase = srgb2lin(lg.rgb) * (vPbr.w > 0.5 ? 0.42 : 1.0);
        } else if (hMural > 0.5) {      // a mural (the murals' atlas, 4 x 4 tiles, rows from the top): tile hFin - 49 at the
          // face's own uv. Tiles 0-11 wrap a column once (u round it, v up it), inside an 8 px gutter; 12-15 are prints
          // that repeat (a cap's uv in repeats). Sampled with the uv's own gradients, so a repeat's seam takes no mip jump
          float mt = hFin - 49.0;
          vec2 mc = vec2(mod(mt, 4.0), floor(mt / 4.0));
          bool rep = mt > 11.5;
          vec2 mu = rep ? fract(vUv) : 0.015625 + clamp(vUv, 0.0, 1.0) * 0.96875;
          vec2 mg = (rep ? vec2(0.25) : vec2(0.25 * 0.96875)) * vec2(1.0, -1.0);
          vec4 mx = textureGrad(uMurals, (mc + vec2(mu.x, 1.0 - mu.y)) * 0.25, dFdx(vUv) * mg, dFdy(vUv) * mg);
          hBase = srgb2lin(mx.rgb);
          hK = 0.94 + 0.08 * hMot;        // (paint on concrete: a little of its mottling)
        } else if (hFin < 0.5) {        // render / paint
          hK = 0.93 + 0.1 * hMot + hNear * 0.05 * (vn(hWq * 9.0) - 0.5);
        } else if (hFin < 1.5) {        // concrete: mottling and formwork lines
          hK = 0.86 + 0.24 * hMot;
          float tie = hNear * (1.0 - smoothstep(0.0, 0.02, abs(fract(hWq.y / 1.2) - 0.5) - 0.48));
          hK *= 1.0 - 0.06 * tie;
        } else if (hFin < 2.5) {        // aluminium composite panels: faint per-panel tone
          vec2 pid = floor(hWq / vec2(1.25, 0.95));
          hK = 0.95 + 0.08 * hh12(pid);
        } else if (hFin < 3.5) {        // stone cladding: joints every 0.6 x 1.2 m
          vec2 sq = hWq / vec2(1.2, 0.6);
          sq.x += 0.5 * mod(floor(sq.y), 2.0);
          vec2 sf = fract(sq);
          float j = hNear * (1.0 - smoothstep(0.0, 0.025, min(min(sf.x, 1.0 - sf.x) * 1.2, min(sf.y, 1.0 - sf.y) * 0.6)));
          hK = (0.9 + 0.16 * hh12(floor(sq))) * (1.0 - 0.35 * j);
        } else if (hFin < 4.5) {        // tile
          vec2 tf = fract(hWq / 0.3);
          float j = hNear * (1.0 - smoothstep(0.0, 0.05, min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y))));
          hK = (0.94 + 0.08 * hh12(floor(hWq / 0.3))) * (1.0 - 0.3 * j);
        } else if (hFin < 5.5) {        // brick
          vec2 bq = hWq / vec2(0.225, 0.075);
          bq.x += 0.5 * mod(floor(bq.y), 2.0);
          vec2 bf = fract(bq);
          float j = hNear * (1.0 - smoothstep(0.0, 0.1, min(min(bf.x, 1.0 - bf.x) * 3.0, min(bf.y, 1.0 - bf.y))));
          hK = (0.85 + 0.25 * hh12(floor(bq))) * (1.0 - 0.4 * j);
        } else if (hFin < 6.5) {        // metal: brushed
          hK = 0.96 + 0.06 * vn(hWq * vec2(0.5, 30.0));
        } else if (hFin < 7.5) {        // precast
          hK = 0.9 + 0.14 * hMot;
        #ifdef BEACH_FIN
        } else if (hFin > ${LEDGE - 0.5}) {      // stacked ledgestone: drawn in the normal step below, which has the face's frame
          hK = 1.0;
        } else if (hFin > ${POOL - 0.5}) {       // a swimming pool's water: src/surface/pool.ts
          ${POOL_COLOUR}
        } else if (hFin > 70.5) {       // the beach bars' scans and painted pictures (71 + a layer): src/surface/bar.ts
          ${BAR_COLOUR}
        } else if (hFin > 69.5) {       // thatch (70): drawn in the normal step below, which has the face's frame
          hK = 1.0;
        } else if (hFin > 67.5) {       // corrugated zinc (68), bamboo (69): src/surface/beach.ts
          beachFin(hFin, hFu, hFuX, hFuY, hPx, vPbr.w, hBase, hK, hRockSl, hRufA, hMetK);
        #endif
        } else if (hFin > 66.5) {       // bare earth (67), where a site's grass was deleted in the editor: the colour of the
          // ground beside it (pipeline siteground.py), with what the terrain's ground has over its colour: patches of pale
          // dust and redder laterite, clods and stones (a flat colour read as card, 17 Dec 2026)
          // (on the world's ground plan at any slope short of a wall, as the terrain's: a bank's own facade coordinates run
          // along its slope and drew it in streaks. Each scale two reads of the noise, turned and scaled apart, so no grid
          // of its 4-unit tile shows: the rule on repetition)
          vec2 sW = abs(vWN.y) > 0.35 ? vHazeW.xz : vec2(abs(vWN.x) > abs(vWN.z) ? vHazeW.z : vHazeW.x, vHazeW.y);
          vec2 sR = mat2(0.8, -0.6, 0.6, 0.8) * sW * 1.37 + 17.3;
          float sPx = max(max(fwidth(sW.x), fwidth(sW.y)), 1e-4);
          // the ground's patches, as the terrain's: pale dust, and redder laterite, some metres to tens across
          float sDust = smoothstep(0.42, 0.62, 0.5 * (vn(sW * 0.16) + vn(sR * 0.12)));
          float sRed = smoothstep(0.5, 0.68, 0.5 * (vn(sW * 0.23 + 5.3) + vn(sR * 0.19 + 2.1)));
          hBase *= mix(mix(vec3(1.0), vec3(0.95, 0.74, 0.6), sRed), vec3(1.3, 1.3, 1.36), sDust * 0.85);
          float sMid = 0.3 * (0.5 * (vn(sW * 1.3) + vn(sR * 1.1)) - 0.5) + 0.22 * (0.5 * (vn(sW * 4.1 + 3.7) + vn(sR * 3.3)) - 0.5);
          // stones of a few centimetres, darker, where a pixel is small enough to hold them
          float sStone = smoothstep(0.56, 0.7, 0.5 * (vn(sW * 6.0 + 11.0) + vn(sR * 5.1 + 3.0))) * (1.0 - smoothstep(0.015, 0.06, sPx));
          hK = (0.86 + 0.2 * vn(sR * 0.5)) * (1.0 + sMid) * (1.0 - 0.45 * sStone);
        } else if (hFin > 65.5) {       // crushed rock on a bank (66): loose grey stones of 5 to 12 cm, no mortar, the gaps
          // between them in shadow; as the pitching, on the face's own coordinates (a model's bank gives metres along and
          // up it). Kobina, 14 Nov 2026, the Alajo bridge's banks: crushed rock, not stone pitching
          // (the stones only where they show: beyond hNear's reach the face is its far mean alone, no cells worked out
          // and nothing fetched for them; 15 Nov 2026, the frontage road's view of the embankment +0.26 ms at 4 MP with
          // them everywhere)
          // (beyond the stones the mean of stones and gaps, about 0.62, with a speckle of 35 cm that lasts further: at 0.9
          // and plain the face read as pale plaster from 20 m on; Street View has it a grainy mid grey from 40 m)
          // (two fetches at scales and turns that do not share a period: the noise texture repeats every 4 cells)
          float spk = vn(hFu / 0.35) + vn(mat2(0.8, -0.6, 0.6, 0.8) * hFu / 0.27 + 7.3) - 1.0;
          float far = 0.62 + 0.22 * spk * (1.0 - smoothstep(0.15, 0.6, hPx));      // (the near look's mean, gaps and all)
          // (the stones fade with the other fine detail (hNear): faded by 4.5 cm a pixel instead, the face turned from stones
          // to a pale even grain in a band 25-60 m off, which read as sand (15 Nov 2026); they cost ~0.15 ms at 4 MP where
          // the face fills the view)
          float rNear = hNear;
          float tone = far, gap = 0.0, chip = 0.0;
          if (rNear > 0.0) {
            // (the cells' edges wobbled by a noise: straight-edged cells packed edge to edge read as paving, 15 Nov 2026)
            vec2 pw = vec2(vn(hFu / 0.21), vn(hFu / 0.19 + 3.1)) - 0.5;
            vec2 pq = hFu / 0.09 + pw * 0.7, pi = floor(pq), pf = pq - pi;
            float d1 = 9.0, d2 = 9.0;
            vec2 pid = pi, r1 = vec2(0.0);
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 o = vec2(float(i), float(j));
              vec2 r = o + vec2(hh12(pi + o), hh12(pi + o + 17.3)) - pf;     // (jittered right across: stones of uneven size)
              float dd = dot(r, r);
              if (dd < d1) { d2 = d1; d1 = dd; pid = pi + o; r1 = r; } else if (dd < d2) d2 = dd;
            }
            // each stone a lump lit from above (r1 runs from the pixel to its stone's middle, y up the face): its upper side
            // bright, its lower side in its own shade; dark stones among the grey; the gaps wide and irregular, black where
            // they open between three. Flat cells with thin dark joints read as crazy paving, not loose rock (14 Nov 2026)
            float edge = sqrt(d2) - sqrt(d1);
            float lump = clamp(-0.25 * r1.y + 0.05 * r1.x, -0.12, 0.12);
            // (broken stone: each split by a line through its middle at an angle of its own into two faces; the crease fades
            // with the pixel's size in stones)
            float fa = 6.2832 * hh12(pid + 5.1);
            vec2 fdir = vec2(cos(fa), sin(fa));
            float fw = max(hPx / 0.09, 0.02);
            float side = 2.0 * smoothstep(-fw, fw, dot(r1, fdir)) - 1.0;
            float face = side * (0.05 + 0.07 * hh12(pid + 7.7));
            // (and each stone darker towards its rim, in its neighbours' shade)
            tone = (0.42 + 0.78 * hh12(pid + 3.7)) * (1.0 + lump + face) * mix(0.62, 1.0, smoothstep(0.0, 0.25, edge));
            gap = rNear * (1.0 - smoothstep(0.03, 0.14 + 0.2 * hh12(pid + 9.1), edge));    // (a third of a loose pile is the dark between its stones)
            // (lit as stones, not painted: each one's faces tilted in the lighting, its middle standing proud of its rim
            // (r1 runs to the middle) and its two faces leaning their own ways either side of the crease; a flat face shaded
            // in its colour read as crazy paving close up, 15 Nov 2026. Nothing in the gaps, nothing beyond the stones)
            hRockSl = (0.55 * r1 + side * (0.3 + 0.35 * hh12(pid + 2.3)) * fdir) * rNear * (1.0 - gap);
            // (between the stones not black but the small stuff a pile holds: chips of 2-3 cm, most in shadow)
            chip = 0.1 + 0.32 * smoothstep(0.55, 0.75, vn(hFu / 0.022 + 5.7)) * (1.0 - smoothstep(0.004, 0.012, hPx));
          }
          hK = mix(mix(far, tone, rNear), chip, gap) * (0.88 + 0.24 * hMot);
        } else if (hFin > 14.5) {       // timber (the hand-built landmarks): the props kit's timber scan, as the canoes' insides
          // have it (layer 5, 2 m a tile), its grain up a wall and along x on a soffit; the scan over its own mean colour, so
          // the vertex colour is the wood's (with the 1-texel means before the arrays arrive, the plain colour)
          hBase *= texture(uKitA, vec3((hHoriz > 0.5 ? vHazeW.xz : hFu.yx) * 0.5, 5.0)).rgb / vec3(0.1000, 0.0762, 0.0595);
        } else if (hFin > 13.5) {       // a lawn (the hand-built sites): the grass shader's look (grassGlsl.ts), watered,
          // with faint mowing stripes; the grass blades (grass.ts) stand on it on the presets that have them
          vec2 hLw = vec2(vHazeW.x, -vHazeW.z);
          float hLp = grassPatch(hLw);
          hBase = grassGreen(hLp, max(grassLush(uGrass.y), 0.85)) * (0.9 + 0.22 * grassGust(hLw, uGrass.x));
          hBase = grassStraw(hBase, grassWither(hLw, uGDry));   // (All grass's withering)
          float hStripe = step(0.5, fract(hLw.x / 2.4 + 0.15 * vn(hLw * 0.05)));
          hK = (0.94 + 0.08 * vn(hLw * 0.9)) * (1.0 + hNear * 0.05 * (hStripe - 0.5));
          // under the grass blades (uGrass.z their radius, 0 without them): the lawn between them, in their shade
          if (uGrass.z > 0.0) hK *= mix(0.72, 1.0, smoothstep(uGrass.z * 0.45, uGrass.z, length(vHazeW - cameraPosition)));
          #if GRASS_CANOPY > 0
          grsCanopy = hHoriz * (1.0 - 0.5 * uWet);
          #endif
        } else if (hFin > 12.5) {       // grass on made ground beside the terrain's: patches of a few metres, and a finer grain
          hK = 0.86 + 0.18 * vn(hWq * 0.07) + 0.10 * vn(hWq * 0.9);
          #if GRASS_CANOPY > 0
          grsCanopy = hHoriz * (1.0 - 0.5 * uWet);
          #endif
        } else if (hFin > 11.5) {       // stone pitching on a bank: rubble of about 0.4 m set in paler mortar (on the
          // face's own coordinates at any slope: a model's bank gives its own, metres along and up it; without them a
          // gentle face's are the world's x and z)
          #ifdef STONE
          // (the stones from scans: drawn in the normal step below, which has the face's frame; the weathering here
          // kept as a factor on them)
          hK = 1.0;
          #else
          vec2 pq = hFu / 0.42, pi = floor(pq), pf = pq - pi;
          float d1 = 9.0, d2 = 9.0;
          vec2 pid = pi;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec2 r = o + 0.1 + 0.8 * vec2(hh12(pi + o), hh12(pi + o + 17.3)) - pf;
            float dd = dot(r, r);
            if (dd < d1) { d2 = d1; d1 = dd; pid = pi + o; } else if (dd < d2) d2 = dd;
          }
          float joint = hNear * (1.0 - smoothstep(0.03, 0.13, sqrt(d2) - sqrt(d1)));
          hK = mix(0.7 + 0.5 * hh12(pid + 3.7), 1.3, joint) * (0.9 + 0.2 * hMot);
          #endif
        } else if (hFin > 10.5) {       // precast facing panels on a retaining wall: 1.5 x 0.75 m in running bond
          vec2 pq = hWq / vec2(1.5, 0.75);
          pq.x += 0.5 * mod(floor(pq.y), 2.0);
          vec2 pf = fract(pq);
          float j = hNear * (1.0 - smoothstep(0.0, 0.035, min(min(pf.x, 1.0 - pf.x) * 1.5, min(pf.y, 1.0 - pf.y) * 0.75)));
          hK = (0.9 + 0.14 * hh12(floor(pq))) * (0.92 + 0.1 * hMot) * (1.0 - 0.45 * j);
        } else if (hFin > 9.5) {        // ribbed metal cladding: vertical ribs every 0.2 m, panel seams every 6 m
          float rb = fract(hWq.x / 0.2);
          hK = mix(0.86, 1.04, smoothstep(0.1, 0.3, rb) * (1.0 - smoothstep(0.6, 0.85, rb)));
          hK = mix(0.96, hK, hNear) * (0.94 + 0.08 * hh12(vec2(floor(hWq.x / 1.0), 3.0)));
        } else if (hFin < 8.5) {        // louvres: horizontal blades every 0.12 m
          float bl = fract(hWq.y / 0.12);
          hK = mix(0.45, 1.05, smoothstep(0.0, 0.25, bl) * (1.0 - smoothstep(0.75, 1.0, bl)));
          hK = mix(0.8, hK, hNear);
        }
        hBase *= hK;
        // occlusion baked by the generator (reveals, soffits); a hand-built model's byte is its lamps' light (below)
        #ifndef BEACH_FIN
        hBase *= vPbr.z;
        #endif
        // weathering: rain streaks below edges (vertical surfaces) and dust near the ground
        #ifdef BEACH_FIN
        if (hFin < 69.5) {               // (thatch and the bars' scans have their own)
        #else
        {
        #endif
        float hWear = vPbr.w * (1.0 - hLogo);
        // (concrete, precast and facing panels in the weather: rain runs, mould and washed streaks, groundGlsl.ts; any
        // wear at all gives them, a material made with none (_w0) stays new)
        #ifdef CONC_WEATHER
        bool hConc = (hFin > 0.5 && hFin < 1.5) || (hFin > 6.5 && hFin < 7.5) || (hFin > 10.5 && hFin < 11.5);
        bool hUnder = vWN.y < -0.7;
        float hCwPx = max(length(dFdx(vHazeW)), length(dFdy(vHazeW)));
        if (hConc && (hHoriz < 0.5 || hUnder)) {
          float cwK = min(1.0, hWear * 4.0);
          // the world's own coordinates, as the roads' structures take them: a face's own (hFu) start afresh on every face
          // of a model, which cut the stains into blocks (Alajo's parapet, 4 Dec 2026)
          vec4 cw = concWeather(hUnder ? vHazeW.xz : vec2(abs(vWN.x) > abs(vWN.z) ? vHazeW.z : vHazeW.x, vHazeW.y), hCwPx, hUnder);
          hBase *= mix(vec3(1.0), vec3(0.45, 0.44, 0.4), cw.x * 0.9 * cwK) * mix(vec3(1.0), vec3(0.4, 0.44, 0.38), cw.y * 0.8 * cwK)
            * (1.0 + 0.14 * cw.z * cwK) * (1.0 + (0.32 * cw.w - 0.16) * cwK);
        }
        #else
        bool hConc = false;
        #endif
        if (hHoriz < 0.5) {
          if (!hConc) {
            float streak = smoothstep(0.55, 0.85, fbm3(vec2(hFu.x * 2.3, hFu.y * 0.08))) * (0.6 + 0.4 * fract(hFu.y / 3.6));
            hBase *= 1.0 - 0.22 * hWear * streak;
          }
          float dust = 1.0 - smoothstep(0.0, 1.4, hFu.y + 0.3 * vn(hFu * 1.7));
          hBase = mix(hBase, hBase * vec3(0.78, 0.6, 0.48), dust * 0.5 * (1.0 - hLogo) * (1.0 - hMural));
        } else if (!hConc || vWN.y > 0.0) {
          hBase *= 1.0 - 0.18 * hWear * smoothstep(0.5, 0.8, fbm3(vHazeW.xz * 0.25));
        }
        }
        diffuseColor.rgb = hBase;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(vPbr.x + 0.08 * (hMot - 0.5) + hRufA, 0.04, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = vPbr.y * hMetK;`)
      // (in a shop the sun falls on the floor alone: on its walls and ceiling its shadow, a few centimetres out at a roof's edge, drew teeth along the joint)
      .replace('#include <lights_fragment_begin>', sunOutOfShops())
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // (inside a fuel station's shop, wasm/accra-fuel frame.rs INDOORS: its lamps are on by day too)
        float hIndoors = step(2.5, vPbr.y * 255.0) * step(vPbr.y * 255.0, 3.5);
        totalEmissiveRadiance += hLamp * mix(hBase, vec3(0.96, 0.93, 0.86), hIndoors) * mix(0.6 + 2.0 * hIndoors, 4.0, uNight) + hIndoors * (1.0 - hLamp) * hBase * ${INDOORS_GLSL};
        totalEmissiveRadiance += hLit * hBase * 1.6 * uNight;
        // (a ceiling with lamps in it, wasm/accra-fuel frame.rs UNDERLIT: what the lit floor gives back to it)
        if (uNight > 0.0 && hFin > 9.5 && hFin < 10.5 && abs(vPbr.y * 255.0 - 2.0) < 0.5) totalEmissiveRadiance += uNight * 0.3 * hBase;
        // (the stations' signs are lit from within, the sides of their letters a little)
        totalEmissiveRadiance += hLogo * hBase * uNight * (vPbr.w > 0.5 ? 0.25 : 1.15);
        #ifdef BEACH_FIN
        totalEmissiveRadiance += barLit * hBase * mix(mix(0.25, 2.0, barDay), 3.2, uNight);
        // (paving in the open is lit as the ground beside it: the city's painted night light)
        if (hPave && uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(hBase, streetLight(vHazeW));
        // the light a hand-built model's own lamps give it at night, where they are no real lights: past those's reach, and
        // everywhere on Low (worked into its vertices as it is loaded, wasm/accra-gen lamplight.rs: 255 less the byte is
        // 7 bits of the light's square root, the top bit the side of the face it falls on)
        if (uNight > 0.0 && vPbr.z < 0.998) {
          float lgQ = (1.0 - vPbr.z) * 255.0;
          bool lgBack = lgQ > 127.5;
          if (lgBack != gl_FrontFacing) {
            float lgK = (lgBack ? lgQ - 128.0 : lgQ) / 127.0;
            lgK *= lgK * 4.0 * uNight;
            if (uLLFade.x > 0.0) lgK *= smoothstep(0.8 * uLLFade.x, uLLFade.x, length(vHazeW - cameraPosition));
            totalEmissiveRadiance += hBase * vec3(1.717, 0.85, 0.379) * lgK;
          }
        }
        #endif`)
      .replace('#include <fog_fragment>', HAZE_FOG);
    if (double) {
      // timber's grain in relief, from the kit's normal scan, in a frame made from the screen derivatives (no tangents
      // stored), as the kit's material does; the derivatives outside the branch
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 wUv = (hHoriz > 0.5 ? vHazeW.xz : hFu.yx) * 0.5;
          vec3 wP0 = dFdx(-vViewPosition), wP1 = dFdy(-vViewPosition);
          vec2 wU0 = dFdx(wUv), wU1 = dFdy(wUv);
          vec2 rU0 = dFdx(hFu), rU1 = dFdy(hFu);           // (crushed rock's frame: its own coordinates, metres along and up)
          if (hFin > 14.5 && hFin < 15.5) {
            vec3 kN = texture(uKitN, vec3(wUv, 5.0)).xyz * 2.0 - 1.0;
            vec3 c1 = cross(wP1, normal), c0 = cross(normal, wP0);
            vec3 wT = c1 * wU0.x + c0 * wU1.x, wB = c1 * wU0.y + c0 * wU1.y;
            float wD = max(dot(wT, wT), dot(wB, wB));
            float wS = wD == 0.0 ? 0.0 : inversesqrt(wD);
            normal = normalize(wT * (kN.x * wS) + wB * (kN.y * wS) + normal * max(kN.z, 0.2));
          }
          if (hFin > 65.5 && dot(hRockSl, hRockSl) > 0.0) {
            vec3 c1 = cross(wP1, normal), c0 = cross(normal, wP0);
            vec3 rT = c1 * rU0.x + c0 * rU1.x, rB = c1 * rU0.y + c0 * rU1.y;
            rT *= inversesqrt(max(dot(rT, rT), 1e-24));
            rB *= inversesqrt(max(dot(rB, rB), 1e-24));
            normal = normalize(normal - (hRockSl.x * rT + hRockSl.y * rB));
          }
        }
        ${THATCH_BODY}
        ${ledgeBody(LEDGE)}
        ${BAR_BODY}`);
    }
    if (st) {
      // stone pitching from scans (src/surface/stone.ts): the face's frame from how hFu runs over the screen (as the
      // crushed rock's), the eye's direction in it, the mortar's grain the road arrays' old concrete, anti-tiled; the
      // colour, roughness and normal set here, the finish's weathering (its occlusion, dust, streaks) kept as a factor
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sP0 = dFdx(-vViewPosition), sP1 = dFdy(-vViewPosition);
          vec2 sU0 = dFdx(hFu), sU1 = dFdy(hFu);
          if (hFin > 11.5 && hFin < 12.5) {
            vec3 c1 = cross(sP1, normal), c0 = cross(normal, sP0);
            vec3 sT = c1 * sU0.x + c0 * sU1.x, sB = c1 * sU0.y + c0 * sU1.y;
            sT *= inversesqrt(max(dot(sT, sT), 1e-24));
            sB *= inversesqrt(max(dot(sB, sB), 1e-24));
            vec3 sV = normalize(vViewPosition);
            vec3 sVt = vec3(dot(sV, sT), dot(sV, sB), dot(sV, normal));
            float sDist = length(vViewPosition), sM = vn(vHazeW.xz * 0.09);
            float sPxM = max(length(sU0), length(sU1));
            float stNear = fadeK(uFade[FADE_STONE], sDist, sM) * (1.0 - smoothstep(0.08, 0.15, sPxM)) * uStTex;
            float stRel = fadeK(uFade[FADE_STONE_RELIEF], sDist, sM);
            vec3 mK = vec3(1.0);
            if (stNear > 0.0) {
              AtS ma = atAt(atHex(hFu / ${(MORTAR_TILE * AT_CELL).toFixed(3)}), hFu / ${MORTAR_TILE.toFixed(1)}, vec2(0.0), true);
              vec3 mMean = textureLod(uStA, vec3(0.5, 0.5, ${STONE_LAYER.mortar}.0), 16.0).rgb, mSc;
              AT_ALBM(mSc, ma, uStA, ${STONE_LAYER.mortar}.0, sU0 / ${MORTAR_TILE.toFixed(1)}, sU1 / ${MORTAR_TILE.toFixed(1)}, mMean);
              mK = mSc / max(mMean, vec3(0.02));
            }
            StOut so = stoneSurface(${heroStSurf()}, hFu, sU0, sU1, sVt, vec3(0.0, 0.0, 1.0), stNear, stRel, mK);
            diffuseColor.rgb = so.col * diffuseColor.rgb / max(srgb2lin(vCol.rgb), vec3(0.004));
            roughnessFactor = so.rough;
            normal = normalize(sT * so.tn.x + sB * so.tn.y + normal * so.tn.z);
          }
        }`);
    }
    if (canopy > 0) {
      sh.fragmentShader = grassCanopyLight(sh.fragmentShader);
      // the lawns' tufts (mown: lower than a field's) and the made ground's grass's, in relief on the level faces
      if (canopy > 1) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (grsCanopy > 0.0) {
          float hMv = max(normalize(cameraPosition - vHazeW).y, 0.0);
          vec3 hTf = grassTufts(vec2(vHazeW.x, -vHazeW.z), hPx, hMv, hFin > 13.5 ? 0.35 : 0.8);
          // (the slope on the map's axes, east and north, to the world's x and z = -north, then to the view's)
          normal = normalize(normal + mat3(viewMatrix) * vec3(-hTf.x, 0.0, hTf.y) * grsCanopy);
          diffuseColor.rgb *= mix(1.0, hTf.z, grsCanopy);
        }`);
    }
    if (rl) {
      // the surfaces' relief close up (Quality.facadeRelief; surfaces.ts), as on the procedural buildings: render's
      // coarse sand finish, concrete's and precast's pores, stone and brick (their joints raked back), ribbed cladding
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uFacade;')
        .replace('#include <envmap_physical_pars_fragment>', `#include <envmap_physical_pars_fragment>\n${SURFACE_GLSL}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // (the derivatives first, outside any branch)
          vec2 sUv = hHoriz > 0.5 ? vec2(vHazeW.x, -vHazeW.z) : vUv;
          vec3 sP0 = dFdx(-vViewPosition), sP1 = dFdy(-vViewPosition);
          vec2 sU0 = dFdx(sUv), sU1 = dFdy(sUv);
          vec3 sC1 = cross(sP1, normal), sC0 = cross(normal, sP0);
          vec3 sT = sC1 * sU0.x + sC0 * sU1.x, sB = sC1 * sU0.y + sC0 * sU1.y;
          sT *= inversesqrt(max(dot(sT, sT), 1e-24));
          sB *= inversesqrt(max(dot(sB, sB), 1e-24));
          float sPx = max(max(length(sU0), length(sU1)), 1e-5);
          float sDist = length(vHazeW - cameraPosition);
          if (sDist < uFacade.y && hLogo < 0.5 && hFin < 10.5) {
            float sK = 1.0 - smoothstep(uFacade.y * 0.55, uFacade.y, sDist);
            vec2 sSl = vec2(0.0);
            if (hFin < 0.5) {
              // (the grain only where a pixel is under 15 mm, as on the procedural buildings: farther it is flat)
              vec4 r1 = reliefAt(vec2(sUv.y, -sUv.x) + 3.7, 3.3, 0.0, 0.014, vec2(sU0.y, -sU0.x), vec2(sU1.y, -sU1.x));
              sSl = vec2(-r1.y, r1.x);
              if (sPx < 0.015) sSl += reliefAt(sUv, 1.15, 0.0, 0.003, sU0, sU1).xy;
            } else if (hFin < 1.5 || (hFin > 6.5 && hFin < 7.5)) {
              sSl = reliefAt(sUv + 2.1, 3.9, 0.0, 0.006, sU0, sU1).xy;
              if (sPx < 0.015) {
                vec4 c0 = reliefAt(sUv, 0.8, 1.0, 0.0025, sU0, sU1);
                sSl += c0.xy;
                diffuseColor.rgb *= 1.0 - 0.2 * step(0.75, c0.w) * sK;
              }
            } else if (hFin > 2.5 && hFin < 5.5) {
              // stone (1.2 x 0.6 m) and brick (225 x 75 mm): a face's grain, the joints 6 mm back
              bool brick = hFin > 4.5;
              vec2 sz = brick ? vec2(0.225, 0.075) : vec2(1.2, 0.6);
              sSl = reliefAt(sUv, brick ? 0.4 : 0.9, 1.0, brick ? 0.003 : 0.004, sU0, sU1).xy;
              if (hFin < 3.5 || hFin > 4.5) {
                vec2 q = sUv / sz;
                q.x += 0.5 * mod(floor(q.y), 2.0);
                vec2 d = (fract(q) - 0.5) * sz, e = 0.5 * sz - abs(d);
                float jw = brick ? 0.005 : 0.008, jl = 1.0 - smoothstep(jw * 0.6, jw * 2.0, sPx);
                sSl += sign(d) * 0.7 * (1.0 - smoothstep(jw * 0.5, jw * 1.5, e)) * step(jw * 0.25, e) * jl;
              }
            } else if (hFin > 5.5 && hFin < 6.5) {
              sSl = reliefAt(sUv * vec2(0.08, 1.0), 0.6, 0.0, 0.0006, sU0 * vec2(0.08, 1.0), sU1 * vec2(0.08, 1.0)).xy * vec2(0.08, 1.0);
            } else if (hFin > 9.5) {
              // ribbed cladding: the flanks of the ribs every 0.2 m
              float rb = fract(sUv.x / 0.2), rl = 1.0 - smoothstep(0.02, 0.06, sPx);
              sSl.x = (smoothstep(0.08, 0.12, rb) * (1.0 - smoothstep(0.28, 0.32, rb)) * 0.8 - smoothstep(0.63, 0.67, rb) * (1.0 - smoothstep(0.83, 0.87, rb)) * 0.8) * rl;
            }
            normal = normalize(normal - sK * (sSl.x * sT + sSl.y * sB));
          }
        }`);
    }
  };
  return opaque;
  };
  const opaque = makeOpaque(false, false, faces), detail = makeOpaque(true, false, faces), landmark = makeOpaque(false, true);
  const landmarkDetail = makeOpaque(true, true);

  // ---------------------------------------------------------------------------------------------- glass
  const makeGlass = (double = false, packed = false) => {
  const glass = new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 1, side: double ? THREE.DoubleSide : THREE.FrontSide });
  glass.defines = { USE_UV: '', SHOP_ROOM: shops?.level ?? 0 };
  glass.customProgramCacheKey = () => 'hero-glass' + (shops ? `-s${shops.level}` : '') + (double ? '-2s' : '') + (packed ? '-f' : '');
  glass.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight, uHaze: shared.uHaze, uFadeR: shared.uFadeR, uNoise, uDetailR, uFuelIn: fuelIn, ...(shops?.u ?? {}) });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aCol; attribute vec4 aRoom; attribute vec4 aFrame;${packed ? FACE_PARS : ''}
        varying vec4 vCol; varying vec4 vRoom; varying vec4 vFrame; varying vec3 vHazeW; varying vec3 vWN;`);
    if (packed) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <uv_vertex>', '')
        .replace('#include <beginnormal_vertex>', FACE_NORMAL)
        .replace('#include <begin_vertex>', `${FACE_BEGIN}
        vCol = aCol; vRoom = aRoom; vFrame = aFrame;
        vHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = objectNormal;
        ${FACE_UV}`);
    } else {
      sh.vertexShader = sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCol = aCol; vRoom = aRoom; vFrame = aFrame;
        ${INSTANCED_WORLD}`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vCol; varying vec4 vRoom; varying vec4 vFrame; varying vec3 vHazeW; varying vec3 vWN;
        uniform float uNight; uniform float uFadeR; uniform float uDetailR; uniform float uFuelIn;
        ${HAZE_PARS}
        ${COMMON}
        ${shops ? SHOP_ROOM_GLSL : ''}
        // interior behind a pane: returns radiance (emitted, linear)
        vec3 interior(vec2 uv, vec3 dirW, vec3 nW, float roomW, float floorH, float seed, float night, float litCls) {
          // (a pane facing straight up has no horizontal tangent: any will do, and the zero vector normalised is a NaN,
          // which bloom spreads over the whole frame at night)
          vec3 T = cross(vec3(0.0, 1.0, 0.0), nW);
          T = dot(T, T) > 1e-12 ? normalize(T) : vec3(1.0, 0.0, 0.0);
          vec3 d = vec3(dot(dirW, T), dirW.y, dot(dirW, nW));
          d.z = min(d.z, -1e-3);
          float depth = mix(4.5, 8.0, hh12(vec2(seed, 3.1)));
          vec3 p = vec3(clamp(uv.x, 0.0, roomW), clamp(uv.y, 0.0, floorH), 0.0);
          float tx = d.x > 0.0 ? (roomW - p.x) / d.x : -p.x / min(d.x, -1e-4);
          float ceilH = floorH - 0.6;                       // suspended ceiling below the slab
          // (a ray entering above the suspended ceiling and rising meets it at once, not behind the glass: rising a hair
          // above level, as on the eye-level row at street height, it met it hundreds of metres back, the falloff below
          // overflowed to Inf, and Inf times the night's zero daylight is a NaN, the whole frame's once bloom spreads it)
          float ty = d.y > 0.0 ? max(ceilH - p.y, 0.0) / d.y : -p.y / min(d.y, -1e-4);
          float tz = -depth / d.z;
          float t = min(tx, min(ty, tz));
          vec3 h = p + d * t;
          float lit = step(night > 0.5 ? 0.45 : 0.62, hh12(vec2(seed, 7.7)));
          if (litCls > 0.5) lit = step(night > 0.5 ? 0.25 : 0.4, hh12(vec2(seed, 7.7)));
          if (litCls > 1.5) lit = 1.0;
          if (litCls > 2.5) lit = 0.0;
          float warm = step(0.6, hh12(vec2(seed, 9.2)));
          vec3 lightC = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.82, 0.6), warm);
          vec3 wallC = mix(vec3(0.62, 0.6, 0.56), vec3(0.75, 0.74, 0.7), hh12(vec2(seed, 1.3)));
          vec3 c;
          vec3 em = vec3(0.0);
          if (t == ty && d.y > 0.0) {
            // ceiling tiles with light panels on a 1.2 m grid
            vec2 g = fract(h.xz / 1.2);
            float panel = step(0.3, g.x) * step(g.x, 0.7) * step(0.15, g.y) * step(g.y, 0.85);
            c = vec3(0.7);
            em = panel * lightC * lit * (night > 0.5 ? 1.6 : 0.55);
          } else if (t == ty) {
            c = mix(vec3(0.16, 0.15, 0.15), vec3(0.3, 0.27, 0.24), hh12(vec2(seed, 5.5)));   // floor
          } else if (t == tz) {
            c = wallC;
            // desks and partitions along the back
            float dx = fract(h.x / 2.4 + hh12(vec2(seed, 2.0)));
            float desk = step(h.y, 1.1) * step(0.12, dx) * step(dx, 0.85);
            c = mix(c, vec3(0.12, 0.11, 0.1), desk * 0.85);
          } else {
            c = wallC * 0.85;                               // side walls (room dividers)
            float door = step(h.y, 2.1) * step(abs(-h.z - depth * 0.7), 0.5);
            c = mix(c, vec3(0.2, 0.17, 0.14), door);
          }
          // light falls off away from the window, rooms are lit by daylight and their panels
          float day = 1.0 - night;
          float fall = exp(-(-h.z) * 0.18);
          vec3 amb = vec3(0.1) * day * (0.5 + 0.5 * fall) + lightC * lit * (night > 0.5 ? 0.22 : 0.05);
          return c * amb + em;
        }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        streamFade(vHazeW, uFadeR);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gTint = srgb2lin(vCol.rgb);
        float gRefl = vCol.a;
        float gRoomW = vRoom.x * 25.5;                      // 0.1 m units
        float gFloorH = vRoom.y * 12.75;                    // 0.05 m units
        float gSeedR = vRoom.z * 255.0;
        float gFlags = floor(vRoom.w * 255.0 + 0.5);
        float gRooms = mod(gFlags, 2.0);
        float gPanes = mod(floor(gFlags / 2.0), 8.0) + 1.0;
        float gSpandrel = mod(floor(gFlags / 16.0), 2.0);
        float gRail = mod(floor(gFlags / 32.0), 2.0);
        float gLit = floor(gFlags / 64.0);                  // 0 offices, 1 busier, 2 always lit (lobbies, shops), 3 never
        vec3 gNW = normalize(vWN);
        vec3 gDirW = normalize(vHazeW - cameraPosition);
        float gCosv = clamp(dot(-gDirW, gNW), 0.0, 1.0);
        // F0 of coated glass, tinted; metalness 1 makes the diffuse term zero
        vec3 gF0 = mix(vec3(0.045), gTint * 0.9 + 0.05, gRefl);
        diffuseColor.rgb = gF0;
        vec3 gFv = gF0 + (1.0 - gF0) * pow(1.0 - gCosv, 5.0);
        vec3 gInside = vec3(0.012, 0.014, 0.016);
        float gPxm = max(max(fwidth(vUv.x), fwidth(vUv.y)), 1e-4);
        if (gRooms > 0.5 && gSpandrel < 0.5) {
          gInside = interior(vUv, gDirW, gNW, gRoomW, gFloorH, gSeedR, uNight, gLit);
          // blinds: per room, a random share of the window from the top, horizontal slats
          float gBlind = hh12(vec2(gSeedR, 11.0));
          gBlind = gBlind < 0.35 || gLit > 1.5 ? 0.0 : gBlind * gBlind;
          float gBl = step(gFloorH * (1.0 - gBlind) - 0.3, vUv.y);
          float gSlat = mix(0.85, 1.0, step(0.5, fract(vUv.y / 0.05))) ;
          gSlat = mix(0.93, gSlat, 1.0 - smoothstep(0.004, 0.02, gPxm));
          vec3 gBlindC = mix(vec3(0.55, 0.52, 0.47), vec3(0.36, 0.38, 0.4), step(0.5, hh12(vec2(gSeedR, 13.0))));
          gInside = mix(gInside, gBlindC * gSlat * (0.09 * (1.0 - uNight) + 0.04 * uNight), gBl);
          // the panes' own joints
          float gPu = fract(vUv.x / (gRoomW / gPanes));
          float gJoint = 1.0 - smoothstep(0.0, 0.004 + gPxm, min(gPu, 1.0 - gPu) * (gRoomW / gPanes));
          gInside *= 1.0 - 0.7 * gJoint;
          // far away the interiors average out
          float gFarv = smoothstep(0.08, 0.6, gPxm);
          // (lit rooms stay lit: per room, so nothing flickers as the camera moves)
          float gLitFar = step(gLit > 1.5 ? -1.0 : (gLit > 0.5 ? 0.25 : 0.45), hh12(vec2(gSeedR, 7.7))) * (gLit > 2.5 ? 0.0 : 1.0);
          vec3 gFarC = vec3(0.02, 0.022, 0.024) * (1.0 - uNight) + mix(vec3(0.004), vec3(1.0, 0.8, 0.55) * 0.75, gLitFar) * uNight;
          gInside = mix(gInside, gFarC, gFarv);
        }
        if (gRail > 0.5) gInside = vec3(0.05, 0.055, 0.06);
        // a shop's opening (src/gen/hero/build.ts shopRoomPane): its stocked room, glass in front of it or none
        float gOpen = 0.0;
        #if SHOP_ROOM > 0
        if (gRail * gSpandrel > 0.5) {
          // (the one a fuel station's walk-in shop has: gone from near, its real room behind it)
          if (uFuelIn > 0.0 && vFrame.a > 0.99 && vFrame.r + vFrame.g + vFrame.b < 0.01 && smoothstep(uFuelIn, uFuelIn * 0.8, length(vHazeW - cameraPosition)) > fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;
          gOpen = 1.0 - step(0.5, vCol.a);
          gF0 = mix(vec3(0.06), vec3(0.0), gOpen);
          gTint = vec3(0.93, 0.97, 0.96); gRefl = 0.0;
          diffuseColor.rgb = gF0;
          gFv = gF0 + (1.0 - gOpen) * (1.0 - gF0) * pow(1.0 - gCosv, 5.0);
          vec3 gT = normalize(cross(vec3(0.0, 1.0, 0.0), gNW));
          vec3 gSun = vec3(dot(uShopSunDir, gT), uShopSunDir.y, dot(uShopSunDir, gNW));
          float gBay = floor(vCol.b * 255.0 / 4.0 + 0.5), gNo = gBay * 7.0 + gSeedR;
          gInside = shopRoom(vUv, vec3(dot(gDirW, gT), gDirW.y, dot(gDirW, gNW)), vec4(0.0, gRoomW, 0.0, gFloorH), vec3(gRoomW, max(3.1, gFloorH + 0.3), 2.4 + 2.1 * hh12(vec2(gSeedR, 4.4))),
            vec4(floor(vCol.r * 255.0 / 40.0), vCol.g, gNo, step(0.33, hh12(vec2(gNo, 9.0)))), gSun, step(0.0, gSun.z), uNight, length(vHazeW - cameraPosition),
            max(min(fwidth(vUv.x), fwidth(vUv.y)), 1e-4));
        }
        #endif
        // mullion lines where the detail geometry has faded out (near the camera the real mullions cover them)
        float gMw = vFrame.w * 255.0 * 0.005;
        float gLine = 0.0;
        if (gMw > 0.0) {
          float gPw = gRoomW / gPanes;
          float gDu = min(fract(vUv.x / gPw), 1.0 - fract(vUv.x / gPw)) * gPw;
          float gDv = min(fract(vUv.y / gFloorH), 1.0 - fract(vUv.y / gFloorH)) * gFloorH;
          float gD = min(gDu, gDv);
          gLine = (1.0 - smoothstep(gMw * 0.5, gMw * 0.5 + gPxm, gD)) * min(1.0, (gMw + 0.25 * gPxm) / gPxm);
          gLine *= smoothstep(uDetailR * 0.55, uDetailR * 0.75, length(vHazeW - cameraPosition));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, srgb2lin(vFrame.rgb), gLine);
        gInside *= 1.0 - gLine;
        vec3 gTrans = (1.0 - gFv) * mix(vec3(1.0), gTint, 0.85) * (1.0 - 0.55 * gRefl);
        vec3 gGlassEmit = gInside * gTrans;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // each pane bows a little: a tiny normal tilt per pane breaks up the reflection like real glazing
        roughnessFactor = 0.035 + 0.03 * hh12(floor(vUv * vec2(1.0 / max(gRoomW / gPanes, 0.3), 0.3)) + gSeedR);
        roughnessFactor = mix(mix(roughnessFactor, 0.4, gLine), 1.0, gOpen);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = 1.0 - gOpen;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( RE_IndirectSpecular ) && !defined( HERO_PROBE )
        {
          // the environment map is only sky: below the horizon the glass would mirror the city and the ground
          // (skipped when the lighting upgrade sets HERO_PROBE and a captured city probe as the envMap)
          // (the sky dome is horizon-coloured down there): hazy city towards the horizon, sunlit ground straight down
          vec3 gRv = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
          float gAbove = smoothstep(-0.03, 0.06, gRv.y);
          vec3 gBelow = mix(vec3(0.62, 0.6, 0.58), vec3(0.5, 0.44, 0.37), smoothstep(-0.02, -0.45, gRv.y));
          radiance *= mix(gBelow, vec3(1.0), gAbove);
        }
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += gGlassEmit;`)
      .replace('#include <fog_fragment>', HAZE_FOG);
  };
  return glass;
  };
  const glass = makeGlass(false, faces), landmarkGlass = makeGlass(true);

  // ---------------------------------------------------------------------------------------------- clear glass
  // Float glass seen through (the hand-built models' balustrades and glass boxes, `cg_` in blender/lib/accra.py):
  // the scene behind shows, dimmed by the face-on opacity in aCol.a and tinted by a little of the glass's own colour
  // (a light green), and the sky's or the probe's reflection grows towards the edges (Schlick, F0 0.04). Written
  // premultiplied (src ONE, dst ONE_MINUS_SRC_ALPHA) so the reflection is not dimmed with the transmission; the
  // target's alpha is left as it was (the reflections pass reads the glass marks there). No depth write, no shadow
  // (its meshes' names are not among the lighting's casters). One extra draw per model that has any.
  const landmarkClear = new THREE.MeshStandardMaterial({ roughness: 0.04, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  // (in one pass: three draws a two-sided blended material back faces then front faces otherwise, marking it changed
  // twice a frame, which looks its program up again every frame; with the panes not sorted the two passes gain nothing)
  landmarkClear.forceSinglePass = true;
  landmarkClear.blending = THREE.CustomBlending;
  landmarkClear.blendEquation = THREE.AddEquation;
  landmarkClear.blendSrc = THREE.OneFactor;
  landmarkClear.blendDst = THREE.OneMinusSrcAlphaFactor;
  landmarkClear.blendSrcAlpha = THREE.ZeroFactor;
  landmarkClear.blendDstAlpha = THREE.OneFactor;
  landmarkClear.customProgramCacheKey = () => 'hero-clear';
  landmarkClear.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uHaze: shared.uHaze, uFadeR: shared.uFadeR, uNoise });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aCol; attribute vec4 aPbr;
        varying vec4 vCol; varying vec3 vHazeW; varying vec3 vWN; varying float vRoof;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCol = aCol; vRoof = aPbr.w;
        ${INSTANCED_WORLD}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vCol; varying vec3 vHazeW; varying vec3 vWN; varying float vRoof;
        uniform float uFadeR;
        ${HAZE_PARS}
        ${COMMON}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        streamFade(vHazeW, uFadeR);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 cTint = srgb2lin(vCol.rgb);
        diffuseColor.rgb = cTint * 0.5;                    // the little light the glass itself scatters, in its tint
        float cA = vCol.a;`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 cN = normalize(vWN);
          float cCos = abs(dot(normalize(cameraPosition - vHazeW), cN));
          float cF = 0.04 + 0.96 * pow(1.0 - cCos, 5.0);
          float cAlpha = clamp(cA + (1.0 - cA) * cF, 0.0, 1.0);
          // diffuse in proportion to how much the glass takes away; the specular (reflection) at full strength
          // (under a roof, a chiller's door in a bar: the open front mirrored as a band at the eye's height, the ceiling over
          // it and the counter and floor under it dark, where the sky's own reflection has light all round; its lamps small
          // glints, not flares over what stands behind)
          float cUp = reflect(normalize(vHazeW - cameraPosition), cN).y;
          float cMir = 1.0 - vRoof * mix(1.0, 1.6, max(smoothstep(0.1, 0.4, cUp), 0.7 * smoothstep(0.05, 0.4, -cUp)));
          vec3 cOut = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * cAlpha
            + reflectedLight.directSpecular * (1.0 - 0.85 * min(1.0, vRoof * 1.7)) + reflectedLight.indirectSpecular * max(cMir, 0.0);
          gl_FragColor = vec4(cOut, cAlpha);
        }`)
      .replace('#include <fog_fragment>', `
        #ifdef USE_FOG
          {
            float hzd = length(vHazeW - cameraPosition);
            float hz = clamp(1.0 - exp(-pow(hzd / uHaze, 1.3)), 0.0, 0.9);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, hz);
          }
        #endif`);
  };
  return { fuelIn, faces, depth: faces ? heroFaceDepth() : null, opaque, detail, glass, landmark, landmarkDetail, nearTo: (range) => makeOpaque(true, true, false, range), landmarkGlass, landmarkClear, detailR: uDetailR, logos: uLogos, murals: uMurals, thatch, bar };
}

const QUAD_POS = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
const QUAD_NRM = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
const QUAD_IDX = new Uint16Array([0, 1, 2, 0, 2, 3]);

/** Geometry for one stream of packed faces: the unit quad, a face an instance. The mesh stands at the chunk's centre.
 *  The instance buffers are added to `bufs` (the streamer puts them on the GPU ahead of the mesh); the quad's own
 *  twelve floats and six indices go up when the mesh is first drawn. */
export function heroFaceGeometry(m: HeroFaces, glass: boolean, bufs: THREE.BufferAttribute[]): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  // (its own attribute objects over the shared arrays: three frees a geometry's buffers with it, shared or not)
  g.setAttribute('position', new THREE.BufferAttribute(QUAD_POS, 3));
  // never read (the shader has the face's own normal), but three looks for the attribute: without it the material is
  // compiled flat-shaded from screen derivatives and the shadow lookup loses its offset along the normal
  g.setAttribute('normal', new THREE.BufferAttribute(QUAD_NRM, 3));
  g.setIndex(new THREE.BufferAttribute(QUAD_IDX, 1));
  const set = (name: string, a: THREE.InstancedBufferAttribute) => { g.setAttribute(name, a); bufs.push(a); };
  set('aFA', new THREE.InstancedBufferAttribute(m.a, 3));
  set('aFB', new THREE.InstancedBufferAttribute(m.b, 3));
  set('aFC', new THREE.InstancedBufferAttribute(m.c, 3));
  set('aFD', new THREE.InstancedBufferAttribute(m.d, 3));
  set('aFUv', new THREE.InstancedBufferAttribute(m.uvs, 4));
  set('aCol', new THREE.InstancedBufferAttribute(m.colors, 4, true));
  set(glass ? 'aRoom' : 'aPbr', new THREE.InstancedBufferAttribute(m.extra, 4, true));
  if (glass && m.frame) set('aFrame', new THREE.InstancedBufferAttribute(m.frame, 4, true));
  g.instanceCount = m.count;
  const b = m.bounds;
  g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

/** Bytes a stream of packed faces holds on the GPU. */
export function heroFaceBytes(m: HeroFaces | null): number {
  return m ? m.a.byteLength * 4 + m.uvs.byteLength + m.colors.byteLength + m.extra.byteLength + (m.frame?.byteLength ?? 0) : 0;
}

/** BufferGeometry for one hero stream as vertices (Quality.heroPack off); its vertex buffers are added to `bufs`. */
export function heroGeometry(m: HeroMeshPart, glass: boolean, bounds: Float32Array, bufs: THREE.BufferAttribute[] = []): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const set = (name: string, a: THREE.BufferAttribute) => { g.setAttribute(name, a); bufs.push(a); };
  set('position', new THREE.BufferAttribute(m.positions, 3));
  const nb = new THREE.InterleavedBuffer(m.normals, 4);
  const na = new THREE.InterleavedBufferAttribute(nb, 3, 0, true);
  g.setAttribute('normal', na);
  bufs.push(na as unknown as THREE.BufferAttribute);     // (the stager and three both go to its `data`)
  set('uv', new THREE.BufferAttribute(m.uvs, 2));
  set('aCol', new THREE.BufferAttribute(m.colors, 4, true));
  set(glass ? 'aRoom' : 'aPbr', new THREE.BufferAttribute(m.extra, 4, true));
  if (glass && m.frame) set('aFrame', new THREE.BufferAttribute(m.frame, 4, true));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(bounds[0], bounds[1], bounds[2]), new THREE.Vector3(bounds[3], bounds[4], bounds[5]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

export function heroBytes(m: HeroMeshPart | null): number {
  return m ? m.positions.byteLength + m.normals.byteLength + m.uvs.byteLength + m.colors.byteLength + m.extra.byteLength + (m.frame?.byteLength ?? 0) + m.indices.byteLength : 0;
}
