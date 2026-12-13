// A made garment's look in the editor (Bespoke P3.3): its fabric at real scale, its seams and its folds. The fabric
// is the shared library's (public/data/v1/npc/fabrics/<name>/: the colour, normal and roughness maps of one tile,
// repeated by the metres the tile covers over the UVs, which are in metres). The detail is the garment's own atlas
// (bespoke/look.ts: R the seams, GB the folds' normal, A the fold region), read through each UV island's place in it.
// The folds come in by the bend at their joint: each region's three rings measured on the posed garment (their
// centroids' turn at the middle one, less the fitted rest's), from 0.1 at rest to the whole by 70°; a hem's are
// always 0.6. G and B are slopes of ∓2 at 0 and 1 (look.ts FOLD_SLOPE). The street draws none of it: the editor alone (I2).
import * as THREE from 'three';
import type { FittedGarment } from '../runtime/fitter';
import type { GarmentDetail } from '../format/types';
import { KNIT_RIB, STITCH_REACH, STITCH_ROWS, STITCH_STEP } from '../bespoke/look';

export const FABRICS_URL = '/data/v1/npc/fabrics/';
/** the islands the shader can place (look.ts numbers them 0–3 the garment's, 6 on its parts) */
export const DETAIL_ISLANDS = 32;
/** the regions A can name (look.ts REGION_STEP 24: 9 at most, 255 / 24 - 1) */
export const DETAIL_REGIONS = 9;
const REGION_STEP = 24, ISLAND_U = 3, FOLD_SLOPE = 2;
const FOLD_REST = 0.1, FOLD_HEM = 0.6, FOLD_FULL = (70 * Math.PI) / 180;
// (look.ts STITCH_REACH, STITCH_STEP and STITCH_ROWS: R's full scale, A's step a code, each code's rows and thread)
// (the codes whose distance is signed: R's middle the line; a fly's J, and a row at a distance its texels carry)
const SIGNED = STITCH_ROWS.map((r, k) => (r.signed ? `code == ${k}` : '')).filter(Boolean).join(' || ') || 'false';
// (the codes of a line cut into the cloth (look.ts CUT, a front pocket's mouth): R's plus the front panel's side)
const CUT = STITCH_ROWS.map((r, k) => (r.cut ? `code == ${k}` : '')).filter(Boolean).join(' || ') || 'false';
/** a cut's turned edge (m): the front panel's edge rolls down onto the facing behind it across this (a quarter round,
 *  two plies of a light cloth), its slope at most CUT_SLOPE; the crease where it meets the facing, its half width and
 *  its shade */
const CUT_ROLL = 0.0012, CUT_SLOPE = 2.5, CUT_CREASE = 0.0002, CUT_DARK = 0.55;
/** the rows as GLSL: each code's two rows' distances (a second of -1 none), its thread's half width and R's scale */
const rowsGlsl = () => `vec4 stitchRows(int c) {\n${STITCH_ROWS.map((r, k) => `  if (c == ${k}) return vec4(${(r.rows[0] ?? -1).toFixed(5)}, ${(r.rows[1] ?? -1).toFixed(5)}, ${r.half.toFixed(5)}, ${(r.reach ?? STITCH_REACH).toFixed(5)});`).join('\n')}\n  return vec4(-1.0);\n}
float stitchWave(int c) {\n${STITCH_ROWS.map((r, k) => (r.wave ? `  if (c == ${k}) return ${r.wave.toFixed(1)};` : '')).filter(Boolean).join('\n')}\n  return 1.0;\n}`;
/** a knit rib's ridges (look.ts KNIT_RIB): their shade in the grooves between them, and their slope's most */
const RIB_SHADE = 0.16, RIB_SLOPE = 0.45;
/** KNIT_RIB as GLSL: the k-th code's axis (0 u, 1 v) and pitch */
const ribGlsl = () => `vec2 knitRib(float k) {\n${KNIT_RIB.map((r, i) => `  if (k < ${i}.5) return vec2(${r.along === 'v' ? 1 : 0}.0, ${r.pitch});`).join('\n')}\n  return vec2(0.0, 1.0);\n}`;
if (KNIT_RIB.some((r, i) => r.code !== KNIT_RIB[0].code + 6 * i)) throw new Error('detail: KNIT_RIB\'s codes 6 apart');

export interface DetailUniforms {
  [k: string]: THREE.IUniform;
  detailMap: THREE.IUniform<THREE.Texture | null>;
  detailSize: THREE.IUniform<THREE.Vector2>;
  detailPx: THREE.IUniform<number>;
  /** an island's (index, x offset, y offset, 1 placed or 0): texel = (u − 3 index, v) × px + offset */
  detailIsland: THREE.IUniform<THREE.Vector4[]>;
  foldBlend: THREE.IUniform<number[]>;
  /** the folds' strength: the outfit's `wrinkles` (0 to 2, 1 as made; wrinkles.ts) */
  foldScale: THREE.IUniform<number>;
  threadColour: THREE.IUniform<THREE.Color>;
  threadOwn: THREE.IUniform<number>;
  /** the seams drawn in the colour (0: the overlays' colours, the normals alone) */
  detailColour: THREE.IUniform<number>;
  /** the topstitching's half's offset in texels (the look's width), 0 an atlas without it */
  detailStitch: THREE.IUniform<number>;
  /** the threads' width over their rows' own (look.ts STITCH_ROWS) */
  threadScale: THREE.IUniform<number>;
}

export function detailUniforms(): DetailUniforms {
  return {
    detailMap: { value: null }, detailSize: { value: new THREE.Vector2(1, 1) }, detailPx: { value: 800 },
    detailIsland: { value: Array.from({ length: DETAIL_ISLANDS }, () => new THREE.Vector4(-1, 0, 0, 0)) },
    foldBlend: { value: new Array(DETAIL_REGIONS).fill(FOLD_REST) }, foldScale: { value: 1 },
    threadColour: { value: new THREE.Color(1, 1, 1) }, threadOwn: { value: 0 }, detailColour: { value: 1 },
    detailStitch: { value: 0 }, threadScale: { value: 1 },
  };
}

/** the uniforms set from a garment's detail and its atlas (null: none yet, the view takes one when it draws it) */
export function setDetail(u: DetailUniforms, d: GarmentDetail, tex: THREE.Texture | null): void {
  u.detailMap.value = tex;
  u.detailSize.value.set(d.size[0], d.size[1]);
  u.detailPx.value = d.pxPerM;
  for (const v of u.detailIsland.value) v.set(-1, 0, 0, 0);
  for (const i of d.islands) if (i.island >= 0 && i.island < DETAIL_ISLANDS) u.detailIsland.value[i.island].set(i.island, i.at[0] - i.uv[0] * d.pxPerM, i.at[1] - i.uv[1] * d.pxPerM, tex ? 1 : 0);
  u.detailStitch.value = d.stitches ? d.size[0] / 2 : 0;
  u.threadOwn.value = d.thread ? 1 : 0;
  if (d.thread) u.threadColour.value.setRGB(d.thread[0], d.thread[1], d.thread[2], THREE.SRGBColorSpace);
}

/** a detail atlas as a texture, its bytes exact (no premultiplied alpha, no colour conversion: A is a code, GB a
 *  normal), rows top down as look.ts writes them */
export function detailTexture(src: string | { rgba: Uint8Array; size: [number, number] }, done: () => void): THREE.Texture {
  const set = (t: THREE.Texture) => {
    t.colorSpace = THREE.NoColorSpace;
    t.flipY = false;
    t.premultiplyAlpha = false;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    return t;
  };
  if (typeof src !== 'string') {
    const t = set(new THREE.DataTexture(src.rgba, src.size[0], src.size[1], THREE.RGBAFormat));
    t.needsUpdate = true;
    return t;
  }
  const t = set(new THREE.Texture());
  void fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${src}: ${r.status}`))))
    .then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' }))
    .then((img) => { t.image = img; t.needsUpdate = true; done(); })
    .catch((e) => console.warn('wardrobe: the detail atlas', e));
  return t;
}

/** the packed atlases, one texture a file for every view that draws it: fetched, decoded and sent to the GPU once,
 *  however many people wear the garment and however often a level change remakes its mesh (8 Dec 2026: each remade
 *  mesh fetched its own, 16 MB decoded, and drew it black until the image came); let go DETAIL_KEEP_MS after the last
 *  view lets go, so a person crossing a level and back does not fetch it again */
interface Atlas { url: string; t: THREE.Texture; users: number; ready: boolean; waiting: (() => void)[]; bye: ReturnType<typeof setTimeout> | null }
const atlases = new Map<string, Atlas>();
const DETAIL_KEEP_MS = 8000;

/** the shared atlas at `url`, taken by one more view; `done` once its image is in (not called if it already is) */
export function takeAtlas(url: string, done: () => void): THREE.Texture {
  let a = atlases.get(url);
  if (!a) {
    const made: Atlas = { url, t: null as unknown as THREE.Texture, users: 0, ready: false, waiting: [], bye: null };
    made.t = detailTexture(url, () => { made.ready = true; for (const w of made.waiting.splice(0)) w(); });
    made.t.userData.atlas = made;
    atlases.set(url, (a = made));
  }
  if (a.bye) { clearTimeout(a.bye); a.bye = null; }
  a.users++;
  if (!a.ready) a.waiting.push(done);
  return a.t;
}

/** a view lets go of its atlas: a shared one is disposed a while after its last view, one of its own (edited bytes) now */
export function dropAtlas(t: THREE.Texture | null): void {
  if (!t) return;
  const a = t.userData.atlas as Atlas | undefined;
  if (!a) { t.dispose(); return; }
  if (--a.users > 0) return;
  a.bye = setTimeout(() => { if (a.users > 0) return; atlases.delete(a.url); a.t.dispose(); }, DETAIL_KEEP_MS);
}

/** the atlas's image is in: the shader may read it (an empty texture reads as 0, a seam and a fold everywhere: black) */
export const atlasReady = (t: THREE.Texture | null): boolean => !!t && !!t.image;

/** the garment's islands read from the atlas (on) or none of them (off: the shader's own path where no island is, the
 *  cloth as without the detail), the shader itself the same either way. 9 Dec 2026: the detail switched off until its
 *  atlas was in made a program of its own at the finest levels, compiled in the frame (street_bench: frames of 90 to
 *  150 ms at the switches) */
export function detailIslandsOn(u: DetailUniforms, on: boolean): void {
  for (const v of u.detailIsland.value) v.w = on && v.x >= 0 ? 1 : 0;
}

/** a material taught the detail, after whatever patch it has (the print's): `DETAIL` defined while it has one */
export function patchDetail(mat: THREE.MeshStandardMaterial, u: DetailUniforms): void {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
#ifdef DETAIL
varying vec2 vDetailUv;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef DETAIL
vDetailUv = uv;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
#ifdef DETAIL
uniform sampler2D detailMap; uniform vec2 detailSize; uniform float detailPx; uniform vec4 detailIsland[${DETAIL_ISLANDS}];
uniform float foldBlend[${DETAIL_REGIONS}]; uniform float foldScale; uniform vec3 threadColour; uniform float threadOwn; uniform float detailColour;
uniform float detailStitch; uniform float threadScale;
varying vec2 vDetailUv;
${rowsGlsl()}
${ribGlsl()}
#endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef DETAIL
// (the island's place: the same across a triangle, so the gradients are the UVs' own)
vec2 dDx = dFdx(vDetailUv) * detailPx / detailSize, dDy = dFdy(vDetailUv) * detailPx / detailSize;
int dIsl = int(floor(vDetailUv.x / ${ISLAND_U}.0 + 0.5));
vec4 dTex = vec4(0.5, 0.5, 0.5, 0.0);
// (the topstitching's thread over the cloth, 0 to 1, and its shade at its sides; a cut's: on one, its signed distance,
// its pixel's width and its gradient on the UVs, toward the front panel)
float dThread = 0.0, dSide = 0.0, dCutOn = 0.0, dCutD = 0.0, dCutW = 1.0;
vec2 dCutG = vec2(0.0);
if (dIsl >= 0 && dIsl < ${DETAIL_ISLANDS}) {
  vec4 I = detailIsland[dIsl];
  if (I.w > 0.5) {
    vec2 dAt = (vDetailUv - vec2(${ISLAND_U}.0 * I.x, 0.0)) * detailPx + I.yz;
    dTex = textureGrad(detailMap, dAt / detailSize, dDx, dDy);
    if (detailStitch > 0.0) {
      // (the line's rows by its code at the texel, unfiltered; its distance and phase filtered)
      int code = int(floor(texelFetch(detailMap, ivec2(dAt + vec2(detailStitch, 0.0)), 0).a * 255.0 / ${STITCH_STEP}.0 + 0.5));
      vec4 rows = stitchRows(code);
      float threadHalf = rows.z * threadScale;
      if (rows.x >= 0.0) {
        vec4 sT = textureGrad(detailMap, (dAt + vec2(detailStitch, 0.0)) / detailSize, dDx, dDy);
        float d = (${SIGNED}) ? (sT.r - 0.5) * 2.0 * rows.w : sT.r * rows.w;
        float r = d - rows.x;
        if (rows.y >= 0.0 && abs(d - rows.y) < abs(r)) r = d - rows.y;
        // (its width on screen: the thread fades to its share of the pixel when finer than one)
        float aw = max(fwidth(d), 1e-6);
        float across = clamp((threadHalf - abs(r)) / aw + 0.5, 0.0, 1.0) * min(1.0, 2.0 * threadHalf / aw);
        // (the stitch: on top for 72 % of its length; its ends rounded)
        // (a phase stored a wave of stitches long, the stitch's own within it)
        float f = fract((atan(sT.b * 2.0 - 1.0, sT.g * 2.0 - 1.0) / 6.2831853 + 0.5) * stitchWave(code));
        float af = max(min(fwidth(f), fwidth(fract(f + 0.5))), 1e-4);
        float on = af > 0.35 ? 0.72 : clamp((0.72 - f) / af + 0.5, 0.0, 1.0) * clamp(f / af + 0.5, 0.0, 1.0);
        dThread = across * on;
        // (the cloth pulled in either side of the thread and at the needle's holes)
        float out_ = max(0.0, abs(r) - threadHalf);
        // (the pucker either side, about a millimetre: what shows of a fine thread from a step away)
        float sw = max(2.0 * threadHalf, 0.0004);
        dSide = exp(-out_ * out_ / (sw * sw)) * (1.0 - on * 0.5) * min(1.0, sw / aw);
        if (${CUT}) {
          // (its gradient from the texels either side, unfiltered by the mips: the way across the edge)
          vec2 sA = (dAt + vec2(detailStitch, 0.0)) / detailSize, e = 1.0 / detailSize;
          dCutG = vec2(textureLod(detailMap, sA + vec2(e.x, 0.0), 0.0).r - textureLod(detailMap, sA - vec2(e.x, 0.0), 0.0).r,
            textureLod(detailMap, sA + vec2(0.0, e.y), 0.0).r - textureLod(detailMap, sA - vec2(0.0, e.y), 0.0).r);
          dCutOn = 1.0; dCutD = d; dCutW = aw;
        }
      }
    }
  }
}
// (a knit rib's ridges across its band, no triangles: its islands' A past the regions' codes and the axis they are
// counted along (look.ts KNIT_RIB), each ridge round and the groove between them in shade; faded to their mean where a
// ridge is finer than a few pixels)
float dRibA = dTex.a * 255.0, dRibK = floor((dRibA - ${KNIT_RIB[0].code - 3}.0) / 6.0);
float dRibOn = dRibK >= 0.0 && dRibK < ${KNIT_RIB.length}.0 && abs(dRibA - (${KNIT_RIB[0].code}.0 + 6.0 * dRibK)) < 2.5 ? 1.0 : 0.0;
vec2 dRib = knitRib(dRibK);
float dRibPh = (dRib.x > 0.5 ? vDetailUv.y : vDetailUv.x) / dRib.y;
float dRibFade = dRibOn * (1.0 - smoothstep(0.18, 0.45, fwidth(dRibPh)));
float dRibH = dRibOn > 0.5 ? 0.5 - 0.5 * cos(6.2831853 * dRibPh) : 0.5;
if (detailColour > 0.5) {
  if (dRibOn > 0.5) diffuseColor.rgb *= 1.0 - ${RIB_SHADE} * mix(0.4, 1.0 - pow(dRibH, 0.6), dRibFade);
  // (a cut's crease: where the front panel's turned edge meets the facing under it, a fine dark line just past the
  // edge, its share of the pixel when finer than one)
  if (dCutOn > 0.5) diffuseColor.rgb *= 1.0 - ${CUT_DARK} * clamp((${CUT_CREASE} - abs(dCutD + ${CUT_CREASE})) / dCutW + 0.5, 0.0, 1.0) * min(1.0, ${2 * CUT_CREASE} / dCutW);
  if (dTex.r < 0.5) diffuseColor.rgb *= dTex.r / 0.502;
  else diffuseColor.rgb = mix(diffuseColor.rgb, threadOwn > 0.5 ? threadColour : diffuseColor.rgb * 0.8, clamp((dTex.r - 0.502) / 0.498, 0.0, 1.0));
  diffuseColor.rgb *= 1.0 - 0.22 * dSide;
  diffuseColor.rgb = mix(diffuseColor.rgb, threadOwn > 0.5 ? threadColour : diffuseColor.rgb * 1.15 + 0.035, dThread);
}
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef DETAIL
{
  int reg = int(floor(dTex.a * 255.0 / ${REGION_STEP}.0 + 0.5)) - 1;
  float k = reg >= 0 && reg < ${DETAIL_REGIONS} ? foldBlend[reg] * foldScale : 0.0;
  vec2 sl = (dTex.gb * 2.0 - 1.0) * (${FOLD_SLOPE}.0 * k);
  if (k > 0.0 && dot(sl, sl) > 1e-6) {
    // (the UVs' own tangent frame, as three's getTangentFrame: the fabric's normal map may be on another set of UVs)
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(vDetailUv), st1 = dFdy(vDetailUv);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
    float det = max(dot(T, T), dot(B, B));
    float sc = det == 0.0 ? 0.0 : inversesqrt(det);
    normal = normalize(T * sc * faceDirection * sl.x + B * sc * faceDirection * sl.y + normal);
  }
}
if (dRibFade > 0.0) {
  // (the ridges' slope across them: along the UVs' own axis the rib's ridges are counted on)
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vDetailUv), st1 = dFdy(vDetailUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 D = dRib.x > 0.5 ? q1p * st0.y + q0p * st1.y : q1p * st0.x + q0p * st1.x;
  float dd = dot(D, D);
  if (dd > 0.0) normal = normalize(normal - D * inversesqrt(dd) * faceDirection * (${RIB_SLOPE} * sin(6.2831853 * dRibPh) * dRibFade));
}
// (a cut's turned edge: the front panel's height a quarter round down to the facing over CUT_ROLL, h = √(R² − (R − d)²)
// − R, its normal turned toward the facing as it falls, along the distance's gradient on the UVs as a surface direction
// (the UVs' own tangent frame); faded where the roll is under a pixel or two)
if (dCutOn > 0.5 && dCutD > 0.0 && dCutD < ${CUT_ROLL}) {
  float x = 1.0 - dCutD / ${CUT_ROLL}, sl = min(${CUT_SLOPE.toFixed(2)}, x / sqrt(max(1e-4, 1.0 - x * x)));
  float k = sl * (1.0 - smoothstep(${(0.35 * CUT_ROLL).toFixed(6)}, ${(1.2 * CUT_ROLL).toFixed(6)}, dCutW));
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(vDetailUv), st1 = dFdy(vDetailUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 D = (q1p * st0.x + q0p * st1.x) * dCutG.x + (q1p * st0.y + q0p * st1.y) * dCutG.y;
  float dd = dot(D, D);
  if (k > 0.0 && dd > 0.0) normal = normalize(normal - D * inversesqrt(dd) * faceDirection * k);
}
#endif`);
  };
  mat.customProgramCacheKey = () => `${key}-detail`;
}

/** each fold region's rings as the garment's render vertices in their boxes (a region with none: a hem's) */
export function foldRings(g: FittedGarment): number[][][] {
  const d = g.manifest.detail;
  if (!d) return [];
  return d.regions.map((r) => r.rings.map((boxes) => {
    const out: number[] = [];
    for (let v = 0; v < g.uvs.length / 2; v++) {
      const u = g.uvs[2 * v], w = g.uvs[2 * v + 1];
      if (boxes.some((b) => u >= b[0] && u <= b[2] && w >= b[1] && w <= b[3])) out.push(v);
    }
    return out;
  }));
}

/** a region's bend at its middle ring on `pos`: the turn of its rings' centroids (radians), or null */
function bendOf(rings: number[][], pos: Float32Array): number | null {
  if (rings.length !== 3 || rings.some((r) => !r.length)) return null;
  const c = rings.map((r) => {
    let x = 0, y = 0, z = 0;
    for (const v of r) { x += pos[3 * v]; y += pos[3 * v + 1]; z += pos[3 * v + 2]; }
    return [x / r.length, y / r.length, z / r.length];
  });
  const a = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]], b = [c[2][0] - c[1][0], c[2][1] - c[1][1], c[2][2] - c[1][2]];
  const la = Math.hypot(a[0], a[1], a[2]), lb = Math.hypot(b[0], b[1], b[2]);
  if (la < 1e-6 || lb < 1e-6) return null;
  return Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb))));
}

/** the folds' blends on the posed garment against its rest */
export function setFolds(u: DetailUniforms, g: FittedGarment, rings: number[][][], posed: Float32Array): void {
  const d = g.manifest.detail;
  if (!d) return;
  d.regions.forEach((r, k) => {
    if (k >= DETAIL_REGIONS) return;
    if (r.kind === 'hem' || !rings[k]?.length) { u.foldBlend.value[k] = FOLD_HEM; return; }
    const now = bendOf(rings[k], posed), rest = bendOf(rings[k], g.positions);
    const t = now === null || rest === null ? 0 : Math.min(1, Math.max(0, (now - rest) / FOLD_FULL));
    u.foldBlend.value[k] = FOLD_REST + (1 - FOLD_REST) * t * t * (3 - 2 * t);
  });
}
