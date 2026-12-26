// What stands, swims or floats in a lagoon, a lake or a river, seen through its water (High and Ultra).
//
// The terrain lays gpuocean's inland frame on its own pixels (terrain.ts setWater), so whatever was not the ground had no water before it: a swimmer
// hung in front of the lagoon down to the feet, 25 Dec 2026. Here the sea's pass (composite.ts), which has the depth and the lakes' levels, lays the
// same frame over what of a thing is under the level: what the water takes from its light over the metres before it, what the water gives, and the
// surface's mirror over that. And over the ground under the level that the terrain left dry: it lays the frame by its cells of land cover, 10 m each, so
// a shore ended in straight cuts, with a tree in the water before dry earth.
//
// Cost: on the sky and the sea nothing but the mark's test; one read of the frame on everything else; the depth only where the frame has water; on Ultra the march of the surroundings there, as on the water beside it. Off away from a lake (LAKE_FAR over it), under water, and on Low and Medium, whose lakes are sheets with a depth of their own.
import type { Matrix4, Vector3 } from 'three';
import { FLOAT_UNDER } from '../kit/material';
import { GROUND_MARK } from '../terrain';

/** the eye this far (m) over the water, or from where it last had water under it or before it, it is let be: a body in it is a few pixels */
const LAKE_FAR = 60;
/** how far ahead of the eye its water is looked for (m) */
const AHEAD = [0, 4, 12, 28];
/** The level of the water the eye looks into: the one under it, or the first ahead of it; kept while it looks aside to the bank. (Not the coarse grid the
 *  reflections march by: 80 m a texel, it blends in the bank's height and the next water's. By the lagoon at Labadi it stood 0.7 m too high, and a hat
 *  out of the water was drawn in it: 25 Dec 2026.) A frame: up to four looks into the 20 m grid of levels */
export class LakeLevel {
  private x = 1e9;
  private z = 1e9;
  private level = NaN;
  /** the level (m), or NaN: no water near, or the eye under it or far over it */
  at(s: { levelAt(x: number, z: number): number }, eye: Vector3, turned: Matrix4): number {
    const e = turned.elements, l = Math.max(1e-3, Math.hypot(e[8], e[10])), dx = -e[8] / l, dz = -e[10] / l;
    for (let i = 0; i < AHEAD.length; i++) {
      const x = eye.x + dx * AHEAD[i], z = eye.z + dz * AHEAD[i], v = s.levelAt(x, z);
      if (v === v) { this.x = x; this.z = z; this.level = v; break; }
    }
    const up = eye.y - this.level;
    return up > 0 && up < LAKE_FAR && Math.abs(eye.x - this.x) < LAKE_FAR && Math.abs(eye.z - this.z) < LAKE_FAR ? this.level : NaN;
  }
}

/** `uLake`: what a ray loses a metre in the water (rgb), and the frame's gain (0: off); `uLakeY`: how high it stands */
export const LAKE_PARS = /* glsl */ `
  uniform sampler2D tLake;
  uniform vec4 uLake;
  uniform float uLakeY;
  /** the surroundings in what is laid here, k of them, as the terrain's own pixels of the lake have them (composite.ts envInland). Without, a trunk's foot
   *  and the bank under the level showed the bare sky, pale patches with straight edges in the trees' reflection (Ultra, 26 Dec 2026) */
  vec3 lakeEnv(vec3 seen, vec3 rel, float deep, float k) {
    #if ENV_STEPS > 0
    if (uEnvIn.x > 0.0 && k > 0.0 && rel.y < -1e-3) {
      float far = length(rel), t = clamp(far * (1.0 + deep / rel.y), 0.0, far);
      return mix(seen, envReflect(seen, 1.0, texture2D(tAuxIn, vec2(vUv.x, 1.0 - vUv.y)), rel / far, t, uLakeY, uEnvStepIn, uEnvAmt.y, 0.0), k);
    }
    #endif
    return seen;
  }
  /** the scene's c at this pixel (its mark in alpha) through the lake it lies in; false: it lies in none */
  bool inLake(vec4 c, out vec3 seen) {
    // (the ground, solid things, and a hull's planks under her waterline: not what of a boat is over it)
    bool ground = abs(c.a - ${GROUND_MARK.toFixed(3)}) < 0.03;
    if (!(ground || c.a > ${((1 + GROUND_MARK) / 2 + 0.035).toFixed(3)} || (c.a > 0.2 && c.a < ${(GROUND_MARK - 0.04).toFixed(3)}) || abs(c.a - ${FLOAT_UNDER.toFixed(3)}) < 0.015)) return false;
    vec4 w = texture2D(tLake, vec2(vUv.x, 1.0 - vUv.y));
    if (w.a < 0.02) return false;
    float z = texture2D(tDepth, vUv).r;
    if (z >= 1.0) return false;
    vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec3 rel = (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;
    float deep = uLakeY - uCamPos.y - rel.y;
    if (deep <= 0.0) return false;
    if (ground) {
      // (as terrain.ts lays it; where it has been already, the same again. Gone by the way off at which the level is let go of)
      float k = smoothstep(0.5, 0.75, w.a) * smoothstep(0.0, 0.05, deep) * (1.0 - smoothstep(${(LAKE_FAR * 0.55).toFixed(1)}, ${(LAKE_FAR * 0.9).toFixed(1)}, length(rel)));
      if (k <= 0.0) return false;
      seen = mix(c.rgb, c.rgb * (1.0 - w.a) + w.rgb * uLake.a, k);
      seen = lakeEnv(seen, rel, deep, k);
      return true;
    }
    #if HULLS > 0
    // (who sits in a canoe, lower than the water round her)
    if (uHullN > 0.5 && inHull(uCamPos + rel * (1.0 - 0.2 / max(length(rel), 0.3)))) return false;
    #endif
    // (down to it and up again to the eye: the light has come through the water over it too)
    float far = length(rel), down = -rel.y / far, m = deep / max(down, 0.02);
    vec3 left = exp(-uLake.rgb * min(m, far)), lit = exp(-uLake.rgb * deep * 0.5);
    float mirror = (0.02 + 0.98 * pow(1.0 - clamp(down, 0.0, 1.0), 5.0)) * smoothstep(0.0, 0.04, deep);
    // (what of the frame is the sky on the surface lies over them whole: it is near white, and the water gives no red of its own. Laid by the
    // metres of water before them as the rest is, it was nearly gone on a body at the top, which hung before the lagoon like cut out: 25 Dec 2026)
    vec3 face = w.rgb / w.a * uLake.a, sky = min(face, face.rrr) * smoothstep(0.0, 0.04, deep);
    vec3 through = left * lit * (1.0 - mirror);
    // (the thing's own colour has its haze already; the water laid over it takes the same, as the terrain's does: a swimmer far off in a thick one
    // stood out dark)
    float hz = clamp(1.0 - exp(-pow(far / uHaze, 1.3)), 0.0, 0.9);
    seen = c.rgb * through + mix(sky + (face - sky) * (1.0 - left * (1.0 - mirror)), uFogColor * (1.0 - through), hz);
    seen = lakeEnv(seen, rel, deep, smoothstep(0.0, 0.04, deep));
    return true;
  }`;

export const LAKE_MAIN = /* glsl */ `
    vec3 seen;
    if (uLake.a > 0.0 && inLake(c, seen)) { gl_FragColor = vec4(seen, 1.0); return; }`;

/** of a water's numbers, those its clearness comes from */
export interface LakeWater { sTurbidity: number; chlorophyll: number; sChlorophyll: number }
/** what a ray loses a metre in it: gpuocean's waterSigma, and what the silt in it hides, which has no colour (SILT a metre at a turbidity of 1) */
const SILT = 0.9;
export function lakeSigma(p: LakeWater, out: { set(x: number, y: number, z: number, w: number): unknown }, gain: number): void {
  const ch = p.chlorophyll * p.sChlorophyll, k = 1 + 3.5 * p.sTurbidity, silt = SILT * p.sTurbidity;
  out.set((0.25 + 0.02 * ch) * k + silt, (0.04 + 0.004 * ch) * k + silt, (0.02 + 0.085 * ch) * k + silt, gain);
}
