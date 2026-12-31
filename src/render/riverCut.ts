// The ground a river is let into gives way to the river's own carved ground (src/render/fountain/rivers.ts): where, for whatever is drawn as
// ground: the terrain and what grows on it, and a project's flat floor (out of src/render/terrain.ts, which it does not have).
import * as THREE from 'three';

/** the rivers' carved ground (setRiverCut), shared with what grows on the terrain and must not grow in a river (the
 *  grass blades: src/render/grass.ts): heights on a grid (1e4 where the ground is the terrain's own), the grid's world x
 *  and z at its first texel and its spacing, its size ((1, 1): no rivers) */
export const RIVER_CUT_U = { uRiv: { value: null as THREE.Texture | null }, uRivR: { value: new THREE.Vector3() }, uRivN: { value: new THREE.Vector2(1, 1) } };
/** GLSL: the rivers' cut (RIVER_CUT_U), for the terrain and what grows on it. `riverCut(xz, y)`: whether ground at
 *  world (x, y, z) gives way to a river's own (carved) ground there. Not along a line (Kobina, 12 Nov 2026: "the bank
 *  edge ends abruptly, it should fade out"): the ground as it was reaches out over the bank's top in patches (two
 *  octaves of noise, a metre or so across), fewer the further the bank has been cut down below it, none past 0.3 m */
export const RIVER_CUT_FN = /* glsl */ `
  float rvHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float rvNoise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rvHash(i), rvHash(i + vec2(1.0, 0.0)), u.x), mix(rvHash(i + vec2(0.0, 1.0)), rvHash(i + vec2(1.0, 1.0)), u.x), u.y); }
  bool riverCut(vec2 xz, float y) {
    if (uRivN.x < 1.5) return false;
    vec2 rg = (xz - uRivR.xy) / uRivR.z;
    if (rg.x < 0.0 || rg.y < 0.0 || rg.x > uRivN.x - 1.001 || rg.y > uRivN.y - 1.001) return false;
    ivec2 ri = ivec2(floor(rg));
    vec2 rf = rg - vec2(ri);
    float a = texelFetch(uRiv, ri, 0).r, b = texelFetch(uRiv, ri + ivec2(1, 0), 0).r;
    float c = texelFetch(uRiv, ri + ivec2(0, 1), 0).r, d = texelFetch(uRiv, ri + ivec2(1, 1), 0).r;
    float ch = max(max(a, b), max(c, d)) < 5000.0 ? mix(mix(a, b, rf.x), mix(c, d, rf.x), rf.y) : texelFetch(uRiv, ivec2(floor(rg + 0.5)), 0).r;
    float cut = y - ch;
    if (ch >= 5000.0 || cut <= 0.04) return false;
    #ifdef RIVER_CLEAN
    return true;
    #endif
    float n = rvNoise(xz * 0.9) * 0.65 + rvNoise(xz * 3.1 + 7.3) * 0.35;
    return n >= 1.0 - smoothstep(0.04, 0.3, cut);
  }`;
export const RIVER_CUT_GLSL = /* glsl */ `
  uniform sampler2D uRiv; uniform vec3 uRivR; uniform vec2 uRivN;
  ${RIVER_CUT_FN}`;

export interface RiverCut { h: Float32Array; x0: number; z0: number; step: number; nx: number; nz: number }
/** the rivers' heights as they are now, for everything that reads them; none: no ground gives way */
export function layRiverCut(c: RiverCut | null): void {
  const u = RIVER_CUT_U;
  u.uRiv.value?.dispose();
  if (!c) { u.uRiv.value = null; u.uRivN.value.set(1, 1); return; }
  const t = new THREE.DataTexture(c.h, c.nx, c.nz, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  u.uRiv.value = t;
  u.uRivR.value.set(c.x0, c.z0, c.step);
  u.uRivN.value.set(c.nx, c.nz);
}
