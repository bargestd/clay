// A worn garment's wrinkles in the editor (Kobina, 25 Nov: "what about ... wrinkle (even when there's no wind)
// settings"; 26 Nov: their own tab): creases where its cloth is pushed together, on every garment, as it is drawn.
//
// Each frame the drawn cloth (the live cloth's, or the skinned garment posed) is measured against the garment as
// fitted, a triangle at a time: its deformation from the fitted triangle, and that map's least stretch (under 1 where
// the cloth is squeezed) and the direction along the cloth it is squeezed in (in the UVs). Each render vertex gets its
// triangles' squeeze, weighted by their area, and its direction as a doubled angle (a direction and its opposite are
// one squeeze, and they average). The shader draws ridges across that direction (cloth buckles across the push), at a
// wavelength from the cloth's bending length (a jersey's creases fine, a denim's broad), each ridge a few wavelengths
// long and wandering, their slope from the squeeze: a little everywhere (the cloth's own unevenness, so a garment at
// rest is not a smooth shell) and steep past 12 %. Four sets of ridges 45° apart, blended by the direction, so a
// direction that turns over the cloth turns the creases with it without their phase jumping.
//
// The strength is the outfit item's `wrinkles` (0 to 2, 1 at first), which also scales a made garment's painted folds
// (detail.ts foldScale). Normals only: the silhouette is the cloth's. The editor's look alone (I2).
import * as THREE from 'three';

export interface WrinkleUniforms {
  [k: string]: THREE.IUniform;
  /** the strength (the outfit's `wrinkles`, 0 to 2) */
  wrinkleAmp: THREE.IUniform<number>;
  /** the creases' wavelength, m */
  wrinkleLambda: THREE.IUniform<number>;
  /** metres a UV unit (a made garment's UVs are in metres; another's measured) */
  wrinkleUvScale: THREE.IUniform<number>;
}

export function wrinkleUniforms(): WrinkleUniforms {
  return { wrinkleAmp: { value: 1 }, wrinkleLambda: { value: 0.05 }, wrinkleUvScale: { value: 1 } };
}

/** the creases' wavelength (m) at a stiffness (0 to 1): from the bending length (runtime/live.ts LIVE.bendSoft to
 *  bendStiff, 8 mm to 6 cm), a jersey's about 3.5 cm, a denim's 6, a canvas's 9 */
export function wrinkleLambda(stiffness: number): number {
  const s = Math.min(1, Math.max(0, stiffness));
  return 0.025 + 1.1 * 0.008 * 7.5 ** s;
}

export { wrinkleField, wrinkleRest, type WrinkleRest } from './wrinkleField';

/** a material taught the wrinkles, after whatever patch it has: `WRINKLES` defined while it has them (the `wrinkle`
 *  attribute, 3 a vertex, wrinkleField's) */
export function patchWrinkles(mat: THREE.MeshStandardMaterial, u: WrinkleUniforms): void {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
#ifdef WRINKLES
attribute vec3 wrinkle;
varying vec3 vWrinkle;
varying vec2 vWrUv;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef WRINKLES
vWrinkle = wrinkle;
vWrUv = uv;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
#ifdef WRINKLES
uniform float wrinkleAmp; uniform float wrinkleLambda; uniform float wrinkleUvScale;
varying vec3 vWrinkle;
varying vec2 vWrUv;
float wrHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wrNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), w = f * f * (3.0 - 2.0 * f);
  return mix(mix(wrHash(i), wrHash(i + vec2(1.0, 0.0)), w.x), mix(wrHash(i + vec2(0.0, 1.0)), wrHash(i + vec2(1.0, 1.0)), w.x), w.y);
}
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef WRINKLES
{
  // (metres on the cloth; the squeeze and how much it has one direction)
  vec2 wq = vWrUv * wrinkleUvScale;
  float sq = max(vWrinkle.z, 0.0);
  float one = clamp(length(vWrinkle.xy) / max(sq, 1e-4), 0.0, 1.0);
  float th = 0.5 * atan(vWrinkle.y, vWrinkle.x);
  float lam = max(wrinkleLambda, 1e-3);
  // (the slope: a little everywhere, steep where the cloth is squeezed)
  float S = wrinkleAmp * (0.16 + 0.85 * smoothstep(0.0, 0.12, sq));
  vec2 sl = vec2(0.0);
  float wsum = 0.0;
  for (int k = 0; k < 4; k++) {
    float phi = float(k) * 0.78539816;
    vec2 n = vec2(cos(phi), sin(phi)), t = vec2(-n.y, n.x);
    float c = max(0.0, cos(2.0 * (th - phi)));
    float wk = mix(0.25, c * c * c, one);
    float along = dot(wq, n) / lam, across = dot(wq, t) / lam;
    // (each ridge wandering and unevenly spaced, two or three wavelengths long: evenly spaced long ridges read as a
    // print's stripes)
    float p = along + 1.1 * wrNoise(vec2(along * 0.3, across * 0.3) + float(k) * 7.31) + 0.8 * wrNoise(vec2(along, across) * 0.11 + float(k) * 3.7);
    float A = smoothstep(0.42, 0.82, wrNoise(vec2(across * 0.4, along * 0.7) + float(k) * 13.7 + 3.1));
    // (fine on the screen: faded, not aliased)
    float fade = clamp(1.6 - 2.4 * fwidth(along), 0.0, 1.0);
    sl += n * (wk * A * fade * cos(6.2831853 * p));
    wsum += wk;
  }
  sl *= S / max(wsum, 1e-4);
  if (dot(sl, sl) > 1e-6) {
    // (the UVs' own tangent frame, as three's getTangentFrame)
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(vWrUv), st1 = dFdy(vWrUv);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
    float det = max(dot(T, T), dot(B, B));
    float sc = det == 0.0 ? 0.0 : inversesqrt(det);
    normal = normalize(T * sc * faceDirection * sl.x + B * sc * faceDirection * sl.y + normal);
  }
}
#endif`);
  };
  mat.customProgramCacheKey = () => `${key}-wrinkle`;
}
