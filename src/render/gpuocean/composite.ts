// Puts the sea's gpuocean frame (host.ts) into the game's HDR scene. The two renderers share a camera but no depth
// buffer, so the sea is laid over the scene per pixel: the ocean frame carries premultiplied linear radiance and, in
// alpha, how much water or foam covers the ground there; the scene's own depth says whether something of the city
// stands in front of the water. Runs after the ambient occlusion (the sea bed's must not show through) and before the
// grade, so the sea takes the game's haze, exposure and tone mapping like everything else.
// (The inland water has no one level to test the depth against, and needs no pass: the terrain lays its frame on its
// own water pixels, see terrain.ts setWater.)
// With the camera under the sea (it may go there since 15 Oct 2026), the view from inside the water is made here too,
// as gpuocean's own sky pass and murk made it (its atmosphere.wgsl waterSigma, waterHue, waterFogAlong, underwaterAt,
// the host passing the numbers): every ray that runs in the water, to the bed, to anything under the surface or up to
// the surface's underside (gpuocean's frame there), loses its light to the water's extinction and takes the murk's
// colour along its length; the waterline splits the view by the port's radius (lensR) as gpuocean's does.
// (With the new look, Quality.surf, the sea's own frame says which of its pixels are its underside and how far off they are, vendor
// ocean.wgsl fromBelow, and the split is where the waves cut the ocean's near plane: uPort, the "port" part of main. 23 Dec 2026)
// And the god rays (20 Oct 2026, Quality.godRays): the sun's shafts through the moving surface, marched at half size
// (GOD_FRAG) over gpuocean's own caustic web (FIELD_FRAG) and laid over that view (godAt), only while under the water.
import type { HullUniforms } from '../water/hullGlsl';
import { lifeEnd } from '../water/bedGlsl';
import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { GROUND_MARK, WATER_MARK } from '../terrain';
import { FLOAT_ABOVE, FLOAT_UNDER } from '../kit/material';
import { memory } from '../../stream/memory';
import { HULLS_ROUND, HULLS_ROUND_PARS, SEA_LIGHT, SURF_PARS } from './surfGlsl';
import { EYE_NEAR, PORT } from './port';
import { LAKE_MAIN, LAKE_PARS, lakeSigma } from './lakeThings';

/** how far off the shafts of light are followed with the eye by the water's new look (m) */
const GOD_FAR = 60;

const FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tOcean;
  #ifdef FLOOR_CUT
  uniform sampler2D tFloor; uniform vec3 uFloor;
  float floorAt(vec2 b) { return texelFetch(tFloor, clamp(ivec2(floor(b + 0.5)) + int(uFloor.y), ivec2(0), textureSize(tFloor, 0) - 1), 0).r; }
  #endif
  uniform mat4 uProjInv;
  uniform mat4 uCamWorld;
  uniform vec3 uCamPos;
  uniform float uGain;
  uniform float uSwash;
  #if SURF > 0
  /** who stands in the wash (x, z, how far round it goes for: 0 nobody) and how high the water stands there: wade() */
  uniform vec4 uWade[8];
  #endif
  uniform float uHaze;
  uniform vec3 uFogColor;
  uniform float uDebug;
  /** under the water: x how far the camera is under the surface (m, + under), y the port's radius (lensR) */
  uniform vec2 uSub;
  /** the water's extinction along a ray (1/m, rgb), and the murk's colour at the camera's depth (scene radiance) */
  uniform vec3 uSigma;
  uniform vec3 uMurk;
  #if SURF > 0
  /** with the eye by the water or in it: 1 by it (which side a ray starts on is asked for each), 2 well under; 0 from the air, and for
   *  water that does not tell its underside (the inland water's) */
  uniform float uPort;
  /** x how fast the daylight goes with depth, against what a ray loses; y how much brighter the water is towards the sun; z 1 with the
   *  sea's haze on: what stands in it is brighter then, to an eye used to it; w all of it, less while the eye is only just in */
  uniform vec4 uInto;
  /** how deep the water is where the eye is (m), and how far off what lives on the bed is drawn */
  uniform float uInto4, uLifeEnd;
  uniform vec3 uGodDir;
  #endif
  /** the height of the water's surface laid here: the sea's 0, or the inland water's level the camera is under */
  uniform float uLevel;
  /** the surroundings in the sea (envSea): x on (0 or 1), y the march's most steps, z its reach (m); uEnvStep: x the
   *  first step per metre to the water, y each step's growth */
  uniform vec3 uEnv;
  uniform vec2 uEnvStep;
  uniform mat4 uProj;
  /** 1 while the sea's frame has anything to lay (else only the inland water's surroundings are done here) */
  uniform float uSeaOn;
  varying vec2 vUv;
  #if ENV_STEPS > 0
  uniform sampler2D tAux;
  #endif
  #if (GOD_STEPS > 0 && SURF > 1) || HULLS > 0
  ${SEA_LIGHT}
  #endif
  ${SURF_PARS}
  #if ENV_STEPS > 0
  // ---- the surroundings in the water (Kobina, 17 Oct 2026: "environment reflection"). gpuocean draws on its own
  // device and cannot see the city, so its frame reflects only the sky; here, where the sea is laid over the scene,
  // the reflected ray is marched across the scene's depth from the point where the view meets the water (as the
  // glass's SSRPass does), and where it meets something of the city its colour comes in by Fresnel. The surface is
  // gpuocean's own: its second target (tAux, vendor ocean.wgsl fs_env) has its normal, the roughness of what a pixel
  // no longer resolves (its Fresnel takes it, and so does the reflected ray, as gpuocean's sky reflection does) and
  // the share not under foam.
  /** per column of the screen, the highest point (uv y) where there is anything of the scene (SKY_FRAG): a reflected
   *  ray that rises above it can meet nothing more, so it stops there. Over open water that is at once */
  uniform sampler2D tSky;
  // The inland water is laid by the terrain inside the scene's own render (terrain.ts setWater), which marks those
  // pixels in the scene's alpha (WATER_MARK); the surface is the inland instance's (its own second target, tAuxIn) and
  // its height comes from a coarse grid of the bodies' levels (tLevel over uLevelRect: x, z of its north-west corner,
  // 1 / its width and depth in m), the ray's crossing of it found from the bed under the pixel and refined once.
  uniform sampler2D tAuxIn;
  uniform sampler2D tLevel;
  uniform vec4 uLevelRect;
  /** x: 1 while the inland water's surroundings are on and its second target drawn */
  uniform vec2 uEnvIn;
  /** how much of the surroundings each water reflects (the editor's Reflections amounts; 1 = as Fresnel has it): x the
   *  sea, y the inland water */
  uniform vec2 uEnvAmt;
  /** the inland water's march: its most steps and each step's growth (High's on every preset: a lake's far shore is
   *  above all of its water, so every pixel marches) */
  uniform vec2 uEnvStepIn;
  /** 1 with the sea's water hidden: what it mirrors is laid over the bed by itself (its coverage is Fresnel's share) */
  uniform float uBare;
  /** view-space depth of the scene at a depth buffer value z */
  float envViewZ(float z) { return -uProj[3][2] / (z * 2.0 - 1.0 + uProj[2][2]); }
  /** the water's colour (scene radiance, premultiplied by cov) with the surroundings it reflects: ax the surface
   *  (gpuocean's second target at the pixel), dir the view ray, t its length to the water, floorY the water's height
   *  (nothing under it is in the reflection) */
  vec3 envReflect(vec3 col, float cov, vec4 ax, vec3 dir, float t, float floorY, vec2 steps, float amt, float bare) {
    // (a reflected ray climbs the screen nearly straight up: with nothing of the scene above this pixel, nor in the
    // columns either side, it meets nothing)
    // (nor is the game's sky laid on it here: the sea's own shader has it already, ocean.wgsl accraSky. The two over each other were a mirror twice
    // as strong as water's, chalky sheets that slid about on the waves, Kobina, 26 Dec 2026)
    if (texture2D(tSky, vec2(vUv.x, 0.5)).r < vUv.y) return col;
    if (ax.a < 0.02) return col;
    vec3 a = ax.rgb / ax.a;
    vec2 nxz = a.xy * 2.0 - 1.0;
    vec3 N = vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.0)), nxz.y);
    float roughS = a.z, cosv = max(dot(N, -dir), 0.0);
    float F = (0.02 + 0.98 * pow(1.0 - cosv, 5.0 * exp(-2.69 * roughS)) / (1.0 + 22.7 * pow(roughS, 1.5))) * ax.a;
    // (seen steeply the water reflects a few per cent: not worth the march)
    if (F < 0.03) return col;
    // (over unresolved waves the facets that reflect towards the eye tilt towards it: gpuocean's rSky)
    vec3 Rw = normalize(reflect(dir, N) + vec3(0.0, 1.5 * roughS, 0.0));
    Rw.y = max(Rw.y, 0.01);
    Rw = normalize(Rw);
    mat3 toView = transpose(mat3(uCamWorld));
    vec3 P = toView * (dir * t), R = toView * Rw;
    if (R.z > 0.3) return col;
    // (nothing by the shore stands 150 m above the water: the ray's reach ends there)
    float reach = min(uEnv.z, 150.0 / Rw.y);
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float dt = max(1.0, uEnvStep.x * t), tr = dt * (0.5 + ign), hit = 0.0;
    vec2 huv = vec2(0.0);
    for (int i = 0; i < ENV_STEPS; i++) {
      if (float(i) >= steps.x) break;
      vec3 Q = P + R * tr;
      if (Q.z > -0.1) break;
      vec4 c4 = uProj * vec4(Q, 1.0);
      vec2 uv = c4.xy / c4.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y > texture2D(tSky, vec2(uv.x, 0.5)).r) break;
      float zs = texture2D(tDepth, uv).r;
      float dz = zs < 1.0 ? envViewZ(zs) - Q.z : -1.0;       // > 0: the scene is in front of the ray there
      if (dz > 0.0 && dz < max(dt * 2.0, 1.0 + 0.02 * -Q.z)) {
        // between the last two points
        float lo = tr - dt, hi = tr;
        for (int j = 0; j < 5; j++) {
          float m = 0.5 * (lo + hi);
          vec3 M = P + R * m;
          vec4 m4 = uProj * vec4(M, 1.0);
          vec2 muv = m4.xy / m4.w * 0.5 + 0.5;
          float mz = texture2D(tDepth, muv).r;
          if (mz < 1.0 && envViewZ(mz) - M.z > 0.0) { hi = m; huv = muv; } else lo = m;
        }
        if (huv.x == 0.0 && huv.y == 0.0) huv = uv;
        hit = 1.0;
        break;
      }
      tr += dt;
      dt *= steps.y;
      if (tr > reach) break;
    }
    if (hit < 0.5) return col;
    // (what lies under the water is not in the reflection: the ray stays above it, so a hit there is the march's
    // mistake along the shore)
    vec4 hv = uProjInv * vec4(huv * 2.0 - 1.0, texture2D(tDepth, huv).r * 2.0 - 1.0, 1.0);
    if (uCamPos.y + (uCamWorld * vec4(hv.xyz / hv.w, 0.0)).y < floorY - 0.3) return col;
    vec2 e = smoothstep(0.0, 0.06, huv) * smoothstep(0.0, 0.06, 1.0 - huv);
    float conf = e.x * e.y * (1.0 - smoothstep(uEnv.z * 0.6, uEnv.z, tr)) * (1.0 - smoothstep(0.0, 0.3, R.z));
    vec3 env = texture2D(tColor, huv).rgb;
    // The surroundings stand in front of the sky gpuocean reflected there: the pixel goes towards them by the share
    // the surface reflects. (Its sky's share is not known here, so it is not taken off first: at a slant, where
    // Fresnel is large, this is the mirror it should be; seen steeply a few per cent of each are both in.)
    // (the new look's shallows hide only a part of what is behind them: there the mirror is F of that part's F / cov)
    #if SURF > 0
    F = clamp(F / max(cov, 0.02), 0.0, 1.0);
    #endif
    return mix(col, env * cov, clamp(mix(F, 1.0, bare) * conf * amt, 0.0, 1.0));
  }
  /** the inland water's surface height at world xz (the coarse grid) */
  float levelAt(vec2 xz) { return texture2D(tLevel, (xz - uLevelRect.xy) * uLevelRect.zw).r; }
  /** an inland water pixel the terrain laid (its colour c) with the surroundings it reflects */
  vec3 envInland(vec3 c) {
    float z = texture2D(tDepth, vUv).r;
    vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec3 rel = (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;
    float tB = length(rel);
    vec3 dir = rel / tB;
    if (dir.y > -1e-4) return c;
    // (where the view crosses the surface: its height under the bed's point, then under the crossing found)
    float L = levelAt(uCamPos.xz + rel.xz), t = (uCamPos.y - L) / -dir.y;
    L = levelAt(uCamPos.xz + dir.xz * t);
    t = clamp((uCamPos.y - L) / -dir.y, 0.0, tB);
    return envReflect(c, 1.0, texture2D(tAuxIn, vec2(vUv.x, 1.0 - vUv.y)), dir, t, L, uEnvStepIn, uEnvAmt.y, 0.0);
  }
  #endif
  /** a ray in the water: its light dimmed over its length and the murk's colour taken on (gpuocean waterFogAlong) */
  vec3 inWater(vec3 base, vec3 dir, float t) {
    vec3 ext = exp(-uSigma * t);
    return base * ext + uMurk * mix(0.55, 1.4, clamp(dir.y * 0.5 + 0.5, 0.0, 1.0)) * (1.0 - ext);
  }
  #if GOD_STEPS > 0
  // the god rays (GOD_FRAG: the march, at half the size), taken here as four filtered taps round the pixel, each by how
  // near the end of its own ray is to this pixel's, so that the edge of something near does not take the shafts behind
  // it. The march starts each texel's steps at one of sixteen places, in a pattern of 4 x 4 texels; each tap lies on a
  // corner of texels, so the four together are the plain mean of 4 x 4 of them: all sixteen starts, once each, wherever
  // the pixel is. (It was a tent over three texels of a noise without a period, which leaves some of the noise in: the
  // shafts had a weave over them, 23 Dec 2026)
  uniform vec4 uGod;
  uniform sampler2D tGod;
  /** the god rays' target: its size in texels, and one over it */
  uniform vec4 uGodTex;
  #if SURF > 0
  /** whether there can be any of them along dir: the march (GOD_FRAG) gives none looking away from the sun, unless a boat's shade lies in the water
   *  (0.02 under its -0.3: the taps lie some pixels to either side) */
  bool godSeen(vec3 dir) {
    #if HULLS > 0
    if (uHullN > 0.5) return true;
    #endif
    return dot(dir, uGodDir) > -0.32;
  }
  #else
  #define godSeen(D) true
  #endif
  vec3 godAt(float tEnd) {
    #if SURF > 0
    // (the mean of the 4 x 4 texels round the pixel itself, the outermost of them by the share of it that is in them, which leaves each of the sixteen
    // starts its one sixteenth wherever the pixel is: 3 x 3 filtered taps. Snapped to the texels' corners it stood in little squares, and the water had a
    // weave like cloth, 23 Dec 2026. Past the shafts' reach all ends are one; how unlike two are goes by their ratio: under a wave that hangs down before
    // the eye all of them are far beyond it, and alike)
    vec2 x = vUv * uGodTex.xy, c = floor(x), f = x - c;
    vec3 px = vec3(c.x - 1.5 + 1.0 / (2.0 - f.x), c.x + 1.0, c.x + 2.5) * uGodTex.z, py = vec3(c.y - 1.5 + 1.0 / (2.0 - f.y), c.y + 1.0, c.y + 2.5) * uGodTex.w;
    vec3 wx = vec3(2.0 - f.x, 2.0, f.x), wy = vec3(2.0 - f.y, 2.0, f.y);
    float e = clamp(tEnd, 0.05, ${GOD_FAR.toFixed(1)});
    vec4 sum = vec4(0.0);
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
      vec4 s = texture2D(tGod, vec2(px[i], py[j]));
      float d = max(1.5 * abs(log2(clamp(s.a, 0.05, ${GOD_FAR.toFixed(1)}) / e)) - 0.3, 0.0), w = wx[i] * wy[j] / (1.0 + d * d);
      sum += vec4(s.rgb * w, w);
    }
    return sum.rgb / max(sum.a, 1e-6);
    #else
    vec2 o = uGodTex.zw, p = floor(vUv * uGodTex.xy + 0.5) * o;
    vec4 s0 = texture2D(tGod, p - o), s1 = texture2D(tGod, p + vec2(o.x, -o.y)), s2 = texture2D(tGod, p + vec2(-o.x, o.y)), s3 = texture2D(tGod, p + o);
    vec4 d = (vec4(s0.a, s1.a, s2.a, s3.a) - tEnd) / (0.05 * tEnd + 0.3), w = 1.0 / (1.0 + d * d);
    return (s0.rgb * w.x + s1.rgb * w.y + s2.rgb * w.z + s3.rgb * w.w) / max(dot(w, vec4(1.0)), 1e-4);
    #endif
  }
  #endif
  /** which way the scene's surface at this pixel (rel: from the eye) faces, not of unit length, towards the eye: by the depth of its four neighbours, the
   *  nearer of each two taken (no slope across an outline) */
  vec3 relAt(ivec2 p, ivec2 n) {
    p = clamp(p, ivec2(0), n - 1);
    vec4 v = uProjInv * vec4((vec2(p) + 0.5) / vec2(n) * 2.0 - 1.0, texelFetch(tDepth, p, 0).r * 2.0 - 1.0, 1.0);
    return (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;
  }
  vec3 faceAt(vec3 rel) {
    ivec2 n = textureSize(tDepth, 0), p = ivec2(vUv * vec2(n));
    vec3 e = relAt(p + ivec2(1, 0), n) - rel, w = rel - relAt(p - ivec2(1, 0), n);
    vec3 u = relAt(p + ivec2(0, 1), n) - rel, d = rel - relAt(p - ivec2(0, 1), n);
    return cross(dot(e, e) < dot(w, w) ? e : w, dot(u, u) < dot(d, d) ? u : d);
  }
  /** over 0 where it leans more than some 37 degrees. Asked only on the wet sand's strip */
  float steepAt(vec3 rel) { vec3 nn = faceAt(rel); return 0.8 * length(nn) - abs(nn.y); }
  #if SURF > 0
  /** what the water itself gives along a ray of t metres from the eye: what is scattered into it on the way less what the way takes,
   *  brighter the nearer the surface it runs, and towards the sun (vendor ocean.wgsl waterGives: the same, from the surface) */
  vec3 waterLight(vec3 dir, float t) {
    float k = max(1.0 - uInto.x * dir.y, 0.05), sunward = max(0.5 + 0.5 * dot(dir, uGodDir), 0.0);
    sunward *= sunward; sunward *= sunward; sunward *= sunward;
    return uMurk / k * (1.0 - exp(-uSigma * (k * t))) * (1.0 + uInto.y * sunward);
  }
  /** a ray that starts in the water: to the scene, or to the surface's underside (its light, tSurf m off), whichever comes first */
  vec3 fromIn(vec4 scene, bool any, bool floating, float tScene, vec3 surface, float tSurf, vec3 dir) {
    // (what floats lies in the surface itself: it is before it, by the plank's breadth her volume and her planks differ, and her line there is soft over a finger's)
    float first = !any ? 0.0 : floating ? clamp((tSurf * 1.01 + 0.08 - tScene) / (0.02 + 0.004 * tScene) + 0.5, 0.0, 1.0) : step(tScene, tSurf);
    // (what lives on the bed is gone into the water before its draws end, by a screen of dots that showed there as a weave: seaLife)
    if (!floating && !GROUND(scene.a)) first *= 1.0 - smoothstep(0.55, 0.93, tScene / uLifeEnd);
    float t = min(mix(tSurf, tScene, first), 4000.0);
    if (first > 0.0) {
      // (the day that reaches it has come through the water over it)
      float D = max(uSub.x - dir.y * tScene, 0.0);
      // (less of it off the bed than off what stands on it: under the game's own sun the sand at 1.6 was white all over, 25 Dec 2026)
      scene.rgb *= mix(1.0, GROUND(scene.a) ? 0.78 : 1.6, uInto.z) * exp(-uSigma * (uInto.x * D));
      #if GOD_STEPS > 0 && SURF > 1
      if (uNet.w > 0.0) {
        vec3 N = normalize(faceAt(dir * tScene));
        float up = clamp(dot(N, uGodDir) / uGodDir.y, 0.0, 1.25);
        // (none on the sand where the waves break; what stands or floats in deeper water has it to its top)
        float open = smoothstep(1.0, 2.4, GROUND(scene.a) ? D : max(D, uInto4));
        scene.rgb *= lightIn(dir * tScene, D, up, tScene * uPx / max(abs(dot(N, dir)), 0.1), uNet.x * open, SHADED(scene.a), floating, false);
      }
      #endif
    }
    vec3 col = mix(surface, scene.rgb, first) * exp(-uSigma * t) + waterLight(dir, t);
    #if GOD_STEPS > 0
    if (uGod.x > 0.0 && godSeen(dir)) col = max(col + godAt(t), 0.0);
    #endif
    return col;
  }
  /** 1 where texel q of the sea's frame is water seen from in it: its underside, or none of its surface (inside: such a ray starts in it).
   *  (The frame's alpha with the eye by the water: under -4 the underside, over 4 the surface where nothing is seen through it, both by
   *  1/64 m off the eye; between 0 and 1 the share of thin water) */
  float wetAt(ivec2 q, ivec2 n, bool inside) {
    float a = texelFetch(tOcean, clamp(q, ivec2(0), n - 1), 0).a;
    return a < -1.0 || (inside && a < 0.004) ? 1.0 : 0.0;
  }
  /** whether what floats is what the game has at texel q of the sea's frame: a boat's hull is cut out of the surface */
  bool afloatAt(ivec2 q, ivec2 n) {
    vec2 s = vec2(textureSize(tColor, 0));
    float a = texelFetch(tColor, ivec2(clamp((vec2(q.x, n.y - 1 - q.y) + 0.5) / vec2(n), 0.0, 1.0) * (s - 1.0)), 0).a;
    return a > ${(FLOAT_ABOVE - 0.03).toFixed(3)} && a < ${(FLOAT_UNDER + 0.015).toFixed(3)};
  }
  #if HULLS > 0
  float hullN(int k, int i) { return hullAt(k, i >> 2)[i & 3]; }
  /** the boat on whose planks p lies (a place in the world, of a pixel that floats), by its number in the block; -1: none's, as of what hangs off
   *  her side (a motor) or stands up out of her (a flag). in_: the boat p is in, over her floor and between her sides as they are at that height: a rock
   *  under her, no wider off than she is, counted as on board and lay bare of the water she floats on, 25 Dec 2026.
   *  (By her floor and under it her keel, her rudder and her screw too, which her shape has not: a fishing boat's stood dry in a swell) */
  int hullOf(vec3 p, bool in_) {
    for (int k = 0; k < 64; k++) {
      if (float(k) >= uHullN) break;
      vec4 a = hullAt(k, 0), b = hullAt(k, 1), e = hullAt(k, 2);
      vec3 d = p - a.xyz;
      if (dot(d.xz, d.xz) > (e.x + 0.2) * (e.x + 0.2)) continue;
      vec3 q = -vec3(a.w, b.xy), t = 2.0 * cross(q, d), l = d + b.z * t + cross(q, t);
      float x = clamp((l.x / b.w + 0.5) * 15.0, 0.0, 14.999);
      int at = 12 + int(x) * 3;
      vec3 w = mix(vec3(hullN(k, at), hullN(k, at + 1), hullN(k, at + 2)), vec3(hullN(k, at + 3), hullN(k, at + 4), hullN(k, at + 5)), fract(x));
      if (l.y < w.z + 0.4 && (!in_ || l.y > w.y) && abs(l.z) <= (e.z > 0.0 || in_ ? w.x * hullWide(k, clamp(l.y, w.y, w.z), w) + (in_ || l.y > w.y + 0.15 ? 0.05 : 0.25) : w.x + 0.09)) return k;
    }
    return -1;
  }
  /** a texel's share of water, and the number of the farthest boat it lies behind (-1: none), out of its alpha (the end of ocean.wgsl fsMain) */
  vec2 hullCode(float a) {
    if (a > 1.5) return vec2(1.0, floor(0.5 * (16.0 - log2(a))));
    if (a > -1.0) return vec2(clamp(a, 0.0, 1.0), -1.0);
    float k = floor(0.5 * (16.0 - log2(-a)));
    return vec2(clamp(-a * exp2(2.0 * k - 15.0) - 1.0, 0.0, 1.0), k);
  }
  #endif
  #endif
  #if SURF > 0
  ${LAKE_PARS}
  #endif
  void main() {
    vec4 c = texture2D(tColor, vUv);
    #if ENV_STEPS > 0
    // (inland water the terrain laid, marked in alpha: the surroundings in it, and nothing of the sea there)
    if (uEnvIn.x > 0.0 && abs(c.a - ${WATER_MARK.toFixed(3)}) < 0.025) { gl_FragColor = vec4(envInland(c.rgb), 1.0); return; }
    #endif
    #if SURF > 0
    ${LAKE_MAIN}
    #endif
    vec4 o = uSeaOn > 0.5 ? texture2D(tOcean, vec2(vUv.x, 1.0 - vUv.y)) : vec4(0.0);
    #if SURF > 0
    // (over 1: how far off the surf's surface is, up to 60 m: ocean.wgsl)
    float tWave = (o.a - 1.0) * 100.0;
    bool port = uPort > 0.5;
    #if HULLS > 0
    // (over 1.5 or under 0: some of it lies behind a boat, and says which. That is read texel by texel, there is nothing between two of them)
    int hull = -1;
    mat4 near4 = mat4(0.0);
    vec4 part = vec4(0.0), share = part, behind = vec4(-1.0);
    bool coded = !port && uHullN > 0.5 && (o.a > 1.5 || o.a < 0.0);
    if (coded) {
      ivec2 n = textureSize(tOcean, 0);
      vec2 at = vec2(vUv.x, 1.0 - vUv.y) * vec2(n) - 0.5, f = fract(at);
      ivec2 i = ivec2(floor(at));
      near4 = mat4(texelFetch(tOcean, clamp(i, ivec2(0), n - 1), 0), texelFetch(tOcean, clamp(i + ivec2(1, 0), ivec2(0), n - 1), 0),
                   texelFetch(tOcean, clamp(i + ivec2(0, 1), ivec2(0), n - 1), 0), texelFetch(tOcean, clamp(i + 1, ivec2(0), n - 1), 0));
      part = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
      for (int k = 0; k < 4; k++) { vec2 h = hullCode(near4[k].a); share[k] = h.x; behind[k] = h.y; }
      o.a = dot(part, share);
      tWave = 0.0;
    }
    #endif
    o.a = min(o.a, 1.0);
    #else
    const bool port = false;
    #endif
    // what is seen from in the water, how much of the pixel that is, and how much of its light the rest keeps (the lip, below)
    vec3 under = c.rgb;
    float uw = 0.0, rim = 1.0;
    #define OUT(X) vec4(mix((X) * rim, under, uw), 1.0)
    #if SURF > 0
    // (3: what the frame says of its surface: red seen from the air, blue from in the water, the brighter the nearer; green the share of thin water)
    if (uDebug > 2.5) { float a = texelFetch(tOcean, ivec2(vec2(vUv.x, 1.0 - vUv.y) * vec2(textureSize(tOcean, 0))), 0).a; float d = 8.0 / (8.0 + (abs(a) - 4.0) / 64.0); gl_FragColor = vec4(a < -1.0 ? vec3(0.0, 0.0, 0.1 + 0.9 * d) : a > 3.0 ? vec3(0.1 + 0.9 * d, 0.0, 0.0) : vec3(0.0, min(a, 1.0), 0.0), 1.0); return; }
    #endif
    if (uDebug > 0.5) { gl_FragColor = vec4(uDebug > 1.5 ? vec3(o.a) : o.rgb * uGain, 1.0); return; }
    // (above the water, where the frame has no water: the scene as it is, before any depth is read)
    bool sub = !port && uSub.x > -uSub.y;
    if (!sub && !port && o.a < 0.004) { gl_FragColor = vec4(c.rgb, 1.0); return; }
    float z = texture2D(tDepth, vUv).r;
    vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec3 rel = (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;      // from the eye to the scene's surface
    float tScene = length(rel);
    vec3 dir = rel / tScene;
    #if SURF > 0 && HULLS > 0
    // a boat's planks, from her keel to two hands over her mark of the waterline (all of them with the eye by the water): what of the sea stands
    // before them is for the sea's own frame to say. That mark is a plane bent along her, and the short waves at her side and her own wake stand off
    // it by a hand or two: by it alone the foam along her side showed in dashes, her sternpost was cut off square, and a strip of a jet ski's bottom
    // stood in the water before her, 24 Dec 2026
    if (uHullN > 0.5 && z < 1.0 && ((c.a > ${(FLOAT_ABOVE - 0.03).toFixed(3)} && c.a < (port ? ${(FLOAT_ABOVE + 0.03).toFixed(3)} : ${(FLOAT_ABOVE - 0.025 + (0.05 / 0.4) * 0.28).toFixed(4)})) || abs(c.a - ${FLOAT_UNDER.toFixed(3)}) < 0.015)) hull = hullOf(uCamPos + rel, false);
    if (coded && hull >= 0) {
      // (what lies behind a boat nearer than this one stands before this one)
      vec4 k = part * vec4(lessThan(behind, vec4(float(hull))));
      o = vec4((near4 * k).rgb, dot(k, share));
    }
    #endif
    #if SURF > 0
    if (port) {
      // ---- with the eye by the water or in it. The sea's frame has the surface each ray meets first, and which side of it; its texels are
      // read one by one, for the two sides have nothing between them. Where it has none the ray meets none, and starts on the side its end
      // is on: in the water if that lies under it (and the glass can be in it at all)
      bool any = z < 1.0, floating = c.a > ${(FLOAT_ABOVE - 0.03).toFixed(3)} && c.a < ${(FLOAT_UNDER + 0.015).toFixed(3)}, inside = uPort > 1.5, whole = true;
      if (!inside) {
        // (over the water as it stands under the eye, which can be a wave's height off the mean: a crest that came up to the glass was cut
        // open there, and the bare bed shone in, 23 Dec 2026)
        float up = uCamPos.y + uSub.x - uLevel, glass = dir.y * ${PORT.toFixed(2)} / max(dot(dir, -uCamWorld[2].xyz), 0.2) - uSub.x;
        inside = glass < 0.5 && (any ? uCamPos.y + rel.y - uLevel < max(up - 0.6, -0.25) : dir.y < 0.0);
        #if HULLS > 0
        if (inside && uHullN > 0.5 && inHull(uCamPos + rel * (1.0 - 0.2 / max(tScene, 0.3)))) inside = false;
        #endif
      }
      ivec2 n = textureSize(tOcean, 0);
      vec2 at = vec2(vUv.x, 1.0 - vUv.y) * vec2(n) - 0.5, f = fract(at);
      ivec2 i = ivec2(floor(at));
      // (under the underside, whatever way down it is, there is only water: a beach that rises out of it is seen through it as far as it
      // goes, though its sand lies higher than the mean of the sea; and the mesh ends a hair short of the horizon, where the sky shone in)
      // (nor is there a side seen from the air under it: far off, where the waves are a pixel high, one shone through as a red thread along the
      // horizon. lost: so it is here)
      vec4 s0 = vec4(0.0), s1 = s0, s2 = s0, s3 = s0;
      if (uSeaOn > 0.5) {
        s0 = texelFetch(tOcean, clamp(i, ivec2(0), n - 1), 0); s1 = texelFetch(tOcean, clamp(i + ivec2(1, 0), ivec2(0), n - 1), 0);
        s2 = texelFetch(tOcean, clamp(i + ivec2(0, 1), ivec2(0), n - 1), 0); s3 = texelFetch(tOcean, clamp(i + 1, ivec2(0), n - 1), 0);
      }
      vec4 A = vec4(s0.a, s1.a, s2.a, s3.a), low = vec4(lessThan(A, vec4(-1.0)));
      // (with the eye in the air the water stands up the glass from below: where the sea is seen from the air anywhere under this pixel,
      // this ray starts in the air too. What it meets the underside of is a far crest folded over, whose light lay over the boats in pale
      // smears, and where it meets nothing a boat stands before the sea, 23 Dec 2026)
      // (and where it meets the upper side of the water it started in the air, whatever crest is folded over farther up the picture: asked of the
      // column all the same, blocks of flat blue stood in the water before a breaking wave, 24 Dec 2026)
      bool dry = uSub.x < 0.0 && uPort < 1.5 && uSeaOn > 0.5;
      if (dry && (dot(low, vec4(1.0)) > 0.5 || min(min(A.x, A.y), min(A.z, A.w)) < 0.004)) {
        dry = false;
        int k3 = 3;
        for (int s9 = 0; s9 < 9; s9++) { if (dry || i.y + k3 >= n.y) break; dry = texelFetch(tOcean, ivec2(clamp(i.x, 0, n.x - 1), i.y + k3), 0).a > 0.004; k3 = k3 * 2 + 3; }
        if (dry) { A = abs(A); low = vec4(0.0); inside = false; }
      }
      bool lost = uPort > 1.5, over = max(max(A.x, A.y), max(A.z, A.w)) > 0.004;
      // (asked of the column in which one of the pixel's own four is not the underside)
      if (!lost && !dry && uSeaOn > 0.5 && dot(low, vec4(1.0)) < 3.5) for (int s9 = 0; s9 < 11; s9++) {
        int k = s9 < 1 ? 1 : 3 << (s9 - 1);
        ivec2 u = i + ivec2(low.x * low.z > 0.5 ? 1 : 0, -k), w = ivec2(n.x / 50, 0);
        float a = texelFetch(tOcean, clamp(u, ivec2(0), n - 1), 0).a;
        // (a band of it, not a crest that crosses itself: a few pixels of one hung a ladder of dark rungs under it, 23 Dec 2026)
        if (a < -1.0) {
          if (texelFetch(tOcean, clamp(u - w, ivec2(0), n - 1), 0).a < -1.0 || texelFetch(tOcean, clamp(u + w, ivec2(0), n - 1), 0).a < -1.0 || afloatAt(u - w, n) || afloatAt(u + w, n)) { inside = true; lost = true; break; }
          // (none of it to either side in this row: a thread of the far crests, or a crest crossing itself: farther up it is told, by the band or the sky)
          continue;
        }
        // (through a boat, which is cut out of it, it goes on: under her the far crests shone in as a string of dark and white dots, 23 Dec 2026)
        if (k > i.y || (over && a < 0.004 && !afloatAt(u, n))) break;
        over = over || a > 0.004;
      }
      // each of the four by its share: of the underside, of the ray that meets no surface in the water, and of the sea seen from the air
      vec4 b = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y), W = b * low, N = vec4(0.0);
      if (inside) N = lost ? b - W : (b - W) * vec4(lessThan(A, vec4(0.004)));
      b -= W + N;
      float ws = dot(W, vec4(1.0)), wn = dot(N, vec4(1.0)), ts = dot(W, max(-A - 4.0, 0.0)) / 64.0, ta = dot(b, max(A - 4.0, 0.0)) / 64.0;
      vec3 sf = s0.rgb * W.x + s1.rgb * W.y + s2.rgb * W.z + s3.rgb * W.w;
      whole = dot(b, vec4(lessThan(A, vec4(3.0)))) < 1e-4;
      #if HULLS > 0
      // (thin water behind a boat: 2 more than its share. Before her planks is what is nearer than they are, and thin water that is not behind her)
      vec4 hid = vec4(greaterThan(A, vec4(1.5))) * vec4(lessThan(A, vec4(3.5)));
      if (hull >= 0) {
        vec4 full = vec4(greaterThan(A, vec4(3.5)));
        b *= mix(1.0 - hid, vec4(lessThan((A - 4.0) / 64.0, vec4(1.003 * tScene + 0.01))), full);
        ta = (1.0 - ws - wn) * dot(b * full, A - 4.0) / (64.0 * max(dot(b, full), 1e-4));
      }
      A -= 2.0 * hid;
      #endif
      vec4 air = vec4(s0.rgb * b.x + s1.rgb * b.y + s2.rgb * b.z + s3.rgb * b.w, dot(b, clamp(A, 0.0, 1.0)));
      uw = ws + wn;
      if (uw > 0.002) {
        under = vec3(0.0);
        if (ws > 0.002) under += ws * fromIn(c, any, floating, tScene, sf / ws * uGain, ts / ws, dir);
        if (wn > 0.002) under += wn * fromIn(c, any, floating, tScene, vec3(0.0), 1e9, dir);
        under /= uw;
      }
      // where the water stands along the glass: the day comes in there, brightest at the line, and a dark thread lies over it
      if (uPort < 1.5) {
        float H = float(n.y);
        // (not under the far crests' own fringe, where the taps told of it in a weave of dots)
        if (uw > 0.002 && !lost) {
          // (looked for over it at six heights, closer together near it, begun at another place in each pixel: a slope of light, no stripes)
          float g = fract(52.9829189 * fract(dot(vec2(i), vec2(0.06711056, 0.00583715)))), lit = 0.0;
          // (over the picture's top nothing is told of it, and it counts as water: the row at the top read again lit a whole column or none, and an
          // upright step stood where the line left the picture, 25 Dec 2026)
          for (int k = 0; k < 6; k++) { float h = (float(k) + g) / 6.0; int up = 1 + int(0.07 * H * h * h); if (up <= i.y) lit += 1.0 - wetAt(i - ivec2(0, up), n, inside); }
          under *= 1.0 + 0.055 * lit;
        }
        if (uw < 0.998) rim = 1.0 - 0.35 * wetAt(i + ivec2(0, 1 + int(0.0018 * H)), n, inside);
      }
      under *= uInto.w;
      if (uw > 0.998) { gl_FragColor = vec4(under, 1.0); return; }
      o = air / (1.0 - uw);
      tWave = whole ? ta / (1.0 - uw) : 0.0;
    } else
    #endif
    {
    // under the water (gpuocean underwaterAt: by the port's radius, the waterline splits the view near the surface)
    float thr = uSub.x / max(uSub.y, 1e-3), band = 0.035 + 0.5 * clamp(uSub.y, 0.0, 1.0);
    uw = sub ? smoothstep(thr + band, thr - band, dir.y) : 0.0;
    if (uw > 0.999) {
      // the ray leaves the water at the surface if it rises to it; before that, what it meets is under the water. The
      // surface is only known over the camera, and what floats rides the waves round it: a floating thing's pixels
      // (marked in the scene's alpha: kit/material.ts FLOAT_MARK) are seen, its hull a dark shape over the camera
      float tSurf = dir.y > 1e-4 ? uSub.x / dir.y : 1e9;
      bool floating = c.a > ${(FLOAT_ABOVE - 0.03).toFixed(3)} && c.a < ${(FLOAT_UNDER + 0.015).toFixed(3)};
      bool scene = z < 1.0 && (floating || tScene < tSurf);
      vec3 base = scene ? c.rgb : c.rgb * (1.0 - o.a) + o.rgb * uGain;
      float tEnd = scene ? tScene : min(tSurf, 4000.0);
      vec3 col = inWater(base, dir, tEnd);
      #if GOD_STEPS > 0
      if (uGod.x > 0.0 && godSeen(dir)) col = max(col + godAt(tEnd), 0.0);
      #endif
      gl_FragColor = vec4(col, 1.0);
      return;
    }
    if (uw > 0.001) {
      float tU = z < 1.0 ? tScene : 60.0;
      under = inWater(z < 1.0 ? c.rgb : c.rgb * (1.0 - o.a) + o.rgb * uGain, dir, tU);
      #if GOD_STEPS > 0
      if (uGod.x > 0.0 && godSeen(dir)) under = max(under + godAt(tU), 0.0);
      #endif
    }
    }
    if (o.a < 0.004) { gl_FragColor = OUT(c.rgb); return; }
    #ifdef FLOOR_CUT
    // (a flat floor stands in this sea: what is seen through an opening in it, a lake's bed, is under the sea's level and dry of it)
    if (z < 1.0) {
      vec3 P = uCamPos + rel;
      if (P.y < uFloor.z - 0.03) {
        vec2 f = P.xz / uFloor.x, e = vec2(0.05 / uFloor.x, 0.0);
        if (min(min(floorAt(f + e), floorAt(f - e)), min(floorAt(f + e.yx), floorAt(f - e.yx))) > 0.5) { gl_FragColor = OUT(c.rgb); return; }
      }
    }
    #endif
    // The water's own depth is not known here, but it lies within a wave's height of sea level: the scene is in front
    // of it where its surface comes before the ray's crossing of that level. Near the camera the level is raised to
    // the top of the swash, so the film gpuocean runs up the beach shows on the beach (the frame's alpha says where
    // the film is); far away it is sea level itself, which the land (never below 0.4 m) always clears.
    float tSea = dir.y < -1e-5 ? (uCamPos.y - uLevel) / -dir.y : 1e9;
    #if SURF > 0
    // (with the eye by the water its level says nothing: the frame has how far off it is, where it hides what is behind it)
    if (port) tSea = tWave > 0.2 ? tWave : max(tSea, 0.3);
    #endif
    float lift = uSwash * (1.0 - smoothstep(600.0, 2200.0, tSea));
    float tWater = dir.y < -1e-5 ? max(uCamPos.y - uLevel - lift, 0.0) / -dir.y : 1e9;
    // (what floats says itself which of its pixels are above its waterline and which under the water: kit/material.ts
    // FLOAT_MARK; it rides the waves, not sea level)
    bool above = abs(c.a - ${FLOAT_ABOVE.toFixed(3)}) < 0.03, drowned = abs(c.a - ${FLOAT_UNDER.toFixed(3)}) < 0.015;
    // (between the two levels the film lies on the sand, and what stands on the sand is in front of it: legs, a horse's,
    // a bench's were washed over to the knee, 22 Dec 2026. The beach is near level, what stands on it is not)
    #if HULLS > 0
    // (Quality.hulls: a plank under her waterline but on the boat's inside is dry: the sea the ray meets lies behind it. Asked
    // two hands' breadth before it (nearer, the bend of the keel outside counted as inside), of the floating things' drowned pixels alone)
    #if SURF > 0
    if (hull >= 0) { above = false; drowned = true; } else
    #endif
    if (drowned && uHullN > 0.5 && inHull(uCamPos + rel * (1.0 - 0.2 / max(tScene, 0.3)))) above = true;
    #endif
    // (its level parts too, a car's boot lid, a shoulder: with the beaches' beds the ground says itself that it is ground
    // (terrain.ts GROUND_MARK), and what is solid without saying so stands on it. The slope is asked of the ground, for its
    // rocks and walls, and of what is blended over it)
    #if SURF > 0
    bool solid = c.a > ${((1 + GROUND_MARK) / 2 + 0.035).toFixed(3)} || (c.a > 0.2 && c.a < ${(GROUND_MARK - 0.04).toFixed(3)});
    #else
    const bool solid = false;
    #endif
    #if HULLS > 0 && SURF > 0
    // (and who sits in her: a crest higher than the seat, beside her, lay over a rider's hips, 25 Dec 2026. To two hands over her rail: they sit higher than she is deep)
    bool aboard = solid && !above && !drowned && uHullN > 0.5 && z < 1.0 && tScene >= tWater && hullOf(uCamPos + rel, true) >= 0;
    if (aboard) above = true;
    #endif
    bool stands = !drowned && z < 1.0 && tScene >= tWater && tScene < tSea && (solid || steepAt(rel) > 0.0);
    float wades = 0.0;
    #if SURF > 0
    // (but not what of it is under the water it stands in: the wash runs up over the sea's own level, and feet in it to the shin were as dry
    // as on the sand. How high the water is there is not known here, so whoever wades says it: 24 Dec 2026)
    // (and by that alone, over the sea's own level and under it: on a crest a swimmer was cut off along that level, dry over it, and in a trough
    // his shoulders lay under water that was not there, 25 Dec 2026. Where two tell of a place, between them by how near each is)
    if (uWade[0].w > 0.0 && z < 1.0 && !above && !drowned && (stands || solid)) {
      vec3 P = uCamPos + rel;
      vec2 n = vec2(0.0);
      for (int k = 0; k < 8; k++) { if (uWade[k].w <= 0.0) break; float w = max(1.0 - distance(P.xz, uWade[k].xz) / uWade[k].w, 0.0); n += w * w * vec2(uWade[k].y, 1.0); }
      if (n.y > 0.0) { wades = n.x / n.y - P.y; stands = wades < -0.01; wades = max(wades, 0.0); }
    }
    // (a wave that stands before it hides it. The farthest of three pixels: where the water's share goes over 1 the filter makes
    // something in between of it, which reads as very near, and drew a line across the boats)
    // (and over 1 in all three: at the wave's own edge the boat stays. Spray over the wave takes the share towards 1, never to it)
    #if HULLS > 0
    if (hull >= 0) stands = false; else
    #endif
    if (port) {
      // (what floats, but is no plank of hers: to the finger)
      if (tWave > 0.2 && z < 1.0) { above = above || drowned ? tScene < tWave : tScene < 0.97 * tWave - 0.05; drowned = !above; stands = false; }
    } else if (tWave > 0.2 && z < 1.0) {
      vec2 at = vec2(vUv.x, 1.0 - vUv.y), up = vec2(0.0, 1.6) / vec2(textureSize(tOcean, 0));
      float a1 = texture2D(tOcean, at + up).a, a2 = texture2D(tOcean, at - up).a;
      tWave = max(tWave, 100.0 * max(a1, a2) - 100.0);
      // (and in each of the four texels round it, unfiltered: between a wave ten metres off and the spray beside it the filter makes a wave a metre
      // off, and white scraps of a breaker lay on the trousers of a man standing before it, 25 Dec 2026)
      ivec2 n = textureSize(tOcean, 0), i = ivec2(floor(at * vec2(n) - 0.5));
      vec4 A = vec4(texelFetch(tOcean, clamp(i, ivec2(0), n - 1), 0).a, texelFetch(tOcean, clamp(i + ivec2(1, 0), ivec2(0), n - 1), 0).a, texelFetch(tOcean, clamp(i + ivec2(0, 1), ivec2(0), n - 1), 0).a, texelFetch(tOcean, clamp(i + 1, ivec2(0), n - 1), 0).a);
      tWave = max(tWave, 100.0 * max(max(A.x, A.y), max(A.z, A.w)) - 100.0);
      if (min(min(min(A.x, A.y), min(A.z, A.w)), min(a1, a2)) > 1.002 && tWave < 0.94 * tScene - 0.8) { above = false; drowned = true; stands = false; }
    }
    #endif
    if (z < 1.0 && (above || stands || (!drowned && wades <= 0.0 && tScene < tWater))) { gl_FragColor = OUT(c.rgb); return; }
    vec3 oc = o.rgb * uGain;
    #if SURF > 0
    // (the surface here, once for its mirror and for the bed seen through it)
    vec4 ax = vec4(0.0);
    if (uBed.z > 0.5 && !sub && dir.y < -1e-4) ax = texture2D(tAux, vec2(vUv.x, 1.0 - vUv.y));
    #endif
    #if ENV_STEPS > 0 && SURF > 1
    if (uEnv.x > 0.0 && uBed.z > 0.5 && !sub && dir.y < -1e-4) oc = envReflect(oc, o.a, ax, dir, tSea, uLevel, vec2(uEnv.y, uEnvStep.y), uEnvAmt.x, uBare);
    #elif ENV_STEPS > 0
    if (uEnv.x > 0.0 && !sub && dir.y < -1e-4) oc = envReflect(oc, o.a, texture2D(tAux, vec2(vUv.x, 1.0 - vUv.y)), dir, tSea, uLevel, vec2(uEnv.y, uEnvStep.y), uEnvAmt.x, uBare);
    #endif
    // the game's haze over the water, as on the terrain (materials.ts HAZE_FOG)
    float tHaze = min(tSea, 90000.0);
    #if SURF > 0
    // (what stands over the horizon is a wave or its spray close by, not the far sea)
    // (and where one stands over it, so does what is seen of it a hair under the horizon: a thread of haze lay across the wave, 23 Dec 2026)
    // (only with the eye as low as they are high. And over the horizon in this column of the picture, however the eye is tilted: a step up
    // the screen taken as if it looked level met the sea itself again at the picture's sides, which stood there without its haze, two
    // dark wedges under the horizon from 155 m up, and a black thread along it, 23 Dec 2026)
    if (port) tHaze = min(tHaze, 4000.0);
    else if (uCamPos.y - uLevel < 8.0) {
      if (abs(dir.y) < 0.02) {
        vec2 q = v.xy / -v.z;
        float to = (0.008 * length(vec3(q, 1.0)) + uCamWorld[2].y - uCamWorld[0].y * q.x) / max(uCamWorld[1].y, 0.05), up = max(to - q.y, 0.0) * uProj[1][1] * 0.5;
        tHaze = mix(tHaze, 40.0, max(smoothstep(0.0, 0.004, dir.y), vUv.y + up < 1.0 ? smoothstep(0.3, 0.9, abs(texture2D(tOcean, vec2(vUv.x, 1.0 - vUv.y - up)).a)) : 0.0));
      } else if (dir.y > 0.0) tHaze = 40.0;
    }
    #endif
    float hz = clamp(1.0 - exp(-pow(tHaze / uHaze, 1.3)), 0.0, 0.9);
    vec3 back = c.rgb;
    #if SURF > 0
    if (!sub && dir.y < -1e-4) {
      #if SEA_CASCADES > 0
      if (o.a > 0.02) oc = seaShade(oc, o.a, dir, dir * min(tSea, tScene));
      #endif
      if (uBed.x > 0.5 && o.a < 0.996) back = seaBack(c.rgb, z, rel, dir, tSea, ax);
      // (seen through what water lies over it; wet, it is darker; and the water climbs what stands in it, a line of the sky's light round it)
      // (under the sea's own level that is seaBack's, which counts from there: the rest of the way up to the water as it stands round them)
      if (wades > 0.0) {
        float d = uLevel - uCamPos.y - rel.y, way = 1.0 / sqrt(1.0 - (1.0 - dir.y * dir.y) * 0.5655) + 1.4;
        back = d > 0.0 ? back * exp(-uSeaSigma * ((wades - d) * way)) : c.rgb * mix(0.72, 0.86, smoothstep(0.02, 0.5, wades)) * exp(-uSeaSigma * (wades * way));
        back = mix(back, uFogColor * 0.8, 0.45 * (1.0 - smoothstep(0.0, 0.012, wades)));
      }
    }
    #endif
    vec3 w = mix(oc, uFogColor * o.a, hz);
    gl_FragColor = OUT(back * (1.0 - o.a) + w);
  }`;

/** the screen's skyline (tSky above): a column of four pixels a texel, from the depth buffer's rows top down; each
 *  texel takes its neighbours' too, so a ray that drifts sideways is not stopped early */
const SKY_ROWS = 270;
const SKY_FRAG = /* glsl */ `
  uniform sampler2D tDepth;
  uniform float uDx;
  varying vec2 vUv;
  void main() {
    float top = 0.0;
    for (int i = 0; i < ${SKY_ROWS}; i++) {
      float y = 1.0 - (float(i) + 0.5) / ${SKY_ROWS}.0;
      if (min(texture2D(tDepth, vec2(vUv.x, y)).r, min(texture2D(tDepth, vec2(vUv.x - uDx, y)).r, texture2D(tDepth, vec2(vUv.x + uDx, y)).r)) < 1.0) {
        top = y + 1.0 / ${SKY_ROWS}.0;
        break;
      }
    }
    gl_FragColor = vec4(top, 0.0, 0.0, 1.0);
  }`;

/** the god rays' march (Quality.godRays), drawn at half the drawing buffer's size into the pass's god target with, in
 *  alpha, where its ray ends (the composite's upsampling weighs the four texels round a pixel by it) */
const GOD_FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform mat4 uProjInv;
  uniform mat4 uCamWorld;
  uniform vec2 uSub;
  uniform vec3 uSigma;
  varying vec2 vUv;
  // God rays under the water (Kobina, 20 Oct 2026: "add God rays to the sea ... togglable in gpu ocean water").
  // The sun comes through the moving surface refracted (Snell) and focused by the ripples into the web gpuocean draws
  // on its sand (vendor ocean.wgsl causticWeb: two lookups of its ripple field, tField, which FIELD_FRAG makes each
  // frame from the same noise and the same scrolled copies as its capTex); a column of water under a bright strand of
  // that web is a shaft. Along the view ray, a few steps, started at a different place in each texel (denser near the eye):
  // at each, the surface point its light came in at (up the refracted sun's direction), the web there, the beam dimmed
  // by the water from the surface down to it and from it to the eye (uSigma), scattered towards the eye by gpuocean's
  // forward phase (its beamGain: Henyey-Greenstein, g 0.6). What is added is what the murk (isotropic, uniform: the
  // composite's inWater) lacks: the phase's excess over its floor and the web's departure from its mean, so the shafts glow
  // towards the sun, and between them, looking across, the water is a little darker. The web loses its focus with
  // depth and where the steps cross the sheets of light more coarsely than they lie apart (its level of detail: a
  // softer web there, so no grain), and the shafts are gone by uGodR.y m down.
  uniform vec3 uCamPos;
  ${SEA_LIGHT}
  /** x 1 while drawn this frame, y the march's steps (at most GOD_STEPS), z the web's sharpness at the surface
   *  (the pass's god.sharp; gpuocean's own web has 0.6), w the depth (m) over which it loses it */
  uniform vec4 uGod;
  /** their colour at the surface: the murk's hue in the day's light (scene radiance), times the in-scatter per metre
   *  and the water's god rays strength */
  uniform vec3 uGodCol;
  /** towards the sun in the water (refracted at the mean surface) */
  uniform vec3 uGodDir;
  /** x the march's reach (m), y the depth they are gone by, z the depth they begin to fade at, w the shafts' own range
   *  (m; beyond it the march's glow alone, in closed form) */
  uniform vec4 uGodR;
  /** x the share of their glow (the phase's excess, uniform), y how fast the web softens where the steps are coarse */
  uniform vec2 uGodK;
  /** gpuocean's caustic web at xz (m from the camera) with sharpness k, over its mean (so its mean is about 1) */
  float godWeb(vec2 xz, float k) {
    vec2 f = netField(xz);
    float w = max(1.0 - k * abs(f.x + f.y), 0.0);
    w *= w;
    return w * w * (1.0 + 4.5 * k + 6.0 * k * k);
  }
  /** the shafts' light along the view ray dir, to tEnd (scene radiance, added to the murk's) */
  vec3 godRays(vec3 dir, float tEnd) {
    float R = min(tEnd, uGodR.x);
    // (down to where they are gone)
    if (dir.y < -1e-3) R = min(R, (uGodR.y - uSub.x) / -dir.y);
    if (R < 0.05) return vec3(0.0);
    float cosT = dot(dir, uGodDir), sinT = sqrt(max(1.0 - cosT * cosT, 0.0));
    float hgD = 1.36 - 1.2 * cosT;
    #if SURF > 0
    // (the shafts are parallel: looked at away from the sun they run together at the point below that lies opposite to it, and seemed to
    // rise from the sea bed and spread out on their way up (Kobina, 23 Dec 2026). They are seen towards the sun, coming down from it, and
    // a little to either side; behind one there is nothing of them)
    float bg = min(0.64 / max(hgD * sqrt(hgD), 1e-4), 2.2) * smoothstep(-0.3, 0.55, cosT), glow = 0.0;
    #if HULLS > 0
    // (the two boats nearest: the water in their shade is dark, whichever way one looks)
    bool h0 = uHullN > 0.5, h1 = uHullN > 1.5;
    if (bg < 0.01 && !h0) return vec3(0.0);
    vec4 a0, b0, m0, a1, b1, m1;
    if (h0) { a0 = hullAt(0, 0); b0 = hullAt(0, 1); m0 = hullAt(0, 8); }
    if (h1) { a1 = hullAt(1, 0); b1 = hullAt(1, 1); m1 = hullAt(1, 8); }
    #else
    if (bg < 0.01) return vec3(0.0);
    #endif
    #else
    float bg = clamp(0.64 / max(hgD * sqrt(hgD), 1e-4), 0.45, 3.0), glow = (bg - 0.45) * uGodK.x;
    #endif
    vec2 slant = uGodDir.xz / uGodDir.y;
    // (where the steps start: an ordered pattern of 4 x 4 texels, whose mean the composite takes exactly, godAt)
    ivec2 gp = ivec2(gl_FragCoord.xy) & 3, gl = gp & 1, gh = gp >> 1;
    float ign = (float(4 * (2 * (gl.x ^ gl.y) + gl.y) + 2 * (gh.x ^ gh.y) + gh.y) + 0.5) / 16.0, n = uGod.y;
    // the shafts: near the eye, where they are large on screen (t = Rn u^2, the steps closer together nearer)
    float Rn = min(R, uGodR.w);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < GOD_STEPS; i++) {
      if (float(i) >= n) break;
      float u = (float(i) + ign) / n, t = Rn * u * u, dt = 2.0 * Rn * u / n;
      float D = uSub.x - dir.y * t;
      if (D < 0.0) break;
      float k = uGod.z * exp(-D / uGod.w) / (1.0 + uGodK.y * max(dt * sinT - 0.5, 0.0));
      // (the web's departure from its mean: what lies between the strands is darkened by less than they are brightened,
      // so that the shafts read as light on the murk, not as dark spokes between them)
      float S = godWeb(dir.xz * t + slant * D, k) - 1.0;
      float beam = bg * (S > 0.0 ? S : 0.35 * S) + glow;
      #if SURF > 0 && HULLS > 0
      if (h0) {
        float lit = hullShade1(dir * t, a0, b0, m0);
        if (h1) lit *= hullShade1(dir * t, a1, b1, m1);
        beam = beam * lit - 0.35 * (1.0 - lit);
      }
      #endif
      acc += exp(-uSigma * (D / uGodDir.y + t)) * (dt * (1.0 - smoothstep(uGodR.z, uGodR.y, D)) * beam);
    }
    // beyond them only their glow, in closed form: exp(-sigma (D / mu + t)) with D linear in t (its fade at the middle)
    if (R > Rn + 0.05 && glow > 0.0) {
      vec3 b = uSigma * (1.0 - dir.y / uGodDir.y), a = uSigma * (uSub.x / uGodDir.y);
      vec3 e1 = exp(-b * Rn), e2 = exp(-b * R);
      vec3 I = mix((e1 - e2) / max(abs(b), 1e-5) * sign(b + 1e-9), vec3(R - Rn) * e1, step(abs(b), vec3(1e-4)));
      float tm = 0.5 * (Rn + R), Dm = uSub.x - dir.y * tm;
      acc += exp(-a) * I * (glow * (1.0 - smoothstep(uGodR.z, uGodR.y, Dm)) * (1.0 - smoothstep(0.5 * uGodR.x, uGodR.x, tm)));
    }
    return uGodCol * acc;
  }
  void main() {
    // (the ray to the scene, and where it leaves the water: as the composite's, from the depth at this texel)
    float z = texture2D(tDepth, vUv).r;
    vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec3 rel = (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;
    float tScene = length(rel);
    vec3 dir = rel / tScene;
    float tSurf = dir.y > 1e-4 ? uSub.x / dir.y : 1e9, a = texture2D(tColor, vUv).a;
    bool floating = a > ${(FLOAT_ABOVE - 0.03).toFixed(3)} && a < ${(FLOAT_UNDER + 0.015).toFixed(3)};
    float tEnd = min(z < 1.0 && (floating || tScene < tSurf) ? tScene : tSurf, 4000.0);
    gl_FragColor = vec4(godRays(dir, tEnd), tEnd);
  }`;

/** the god rays' ripple field (tField in GOD_FRAG): gpuocean's capillary noise (its heights, unit variance) in five scrolled
 *  copies, as its wave_field.wgsl blends them into capTex each frame (each copy's uv offset and weight: the instance's
 *  waveField.js `data`, GodSource.ripples). The same texels as capTex: row 0 at v = 0 in both. */
const FIELD_FRAG = /* glsl */ `
  uniform sampler2D tNoise;
  uniform vec4 uCopies[5];
  varying vec2 vUv;
  void main() {
    float f = 0.0;
    for (int i = 0; i < 5; i++) f += uCopies[i].z * texture2D(tNoise, vUv + uCopies[i].xy).r;
    gl_FragColor = vec4(f, 0.0, 0.0, 1.0);
  }`;

/** what the god rays take from the water the camera is under (host.ts GpuOcean): its ripple field's five scrolled
 *  copies (uv offset x, y, weight, -), its clock (the web drifts with it) and the sun as it has it (below the horizon
 *  at night) */
export interface GodSource {
  readonly ripples: Float32Array; readonly clock: number; readonly sunDir: ArrayLike<number>;
  /** whether its frame tells the surface's underside by itself (Quality.surf), and what that is to be lit by: the pass writes it */
  readonly port?: boolean; readonly inWater?: Float32Array;
  /** the share of the sun that comes through the clouds, and what its clock's places are counted from (three.js x, z) */
  readonly air?: { sun: number }; readonly origin?: ArrayLike<number>;
}
/** gpuocean's capillary noise, its heights (size x size, rows from v = 0): vendor noise.js generateCapillaryNoiseTexture */
export interface GodNoise { size: number; height: Float32Array }
/** the depth (m) the god rays are gone by, the depth they begin to fade at, the march's reach (m) and the shafts' own
 *  range (m: the steps are spent within it, the glow beyond it is taken in closed form) */
const GOD_GONE = 40, GOD_FADE = 14, GOD_REACH = 80, GOD_NEAR = 24;
/** the depth (m) over which the web loses its focus; the least light the water scatters (per m: clear ocean water's,
 *  about 0.03; gpuocean's extinction in a water set very clear, as the sea is in the editor, is a third of that) */
const GOD_FOCUS = 16, GOD_SCATTER = 0.03;
/** the new look's water from in it: how fast the daylight goes with depth against what a ray loses; what mud in it looks like; what a drawn
 *  water look takes, by colour */
const INTO = 0.55, MILK = [0.17, 0.27, 0.24] as const, LOOK_LOSS = [1.05, 1, 1.15] as const;
const fract = (v: number): number => v - Math.floor(v);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** the city's shadows as the composite reads them (lighting/sunShadow.ts CityShadow): the cascades' matrices and ranges, kept
 *  up to date by the renderer, their atlas this frame (null: none) and its depth offset */
export interface SeaShadow {
  readonly cascades: number;
  readonly matrices: THREE.Matrix4[];
  readonly ranges: THREE.Vector4[];
  map(): THREE.Texture | null;
  bias(): number;
}

/** what stands for the city's shadow map while there is none (the first frames, and with the editor's `shade` at 0): three
 *  binds a colour texture for a missing one, which a shadow sampler may not read, and the whole draw was lost, the sea with it */
const NO_SHADOW = new THREE.DepthTexture(1, 1);
NO_SHADOW.compareFunction = THREE.LessEqualCompare;
NO_SHADOW.needsUpdate = true;

export class OceanCompositePass extends Pass {
  private readonly material: THREE.ShaderMaterial;
  /** the skyline (SKY_FRAG), with the surroundings' march only */
  private readonly skyTarget: THREE.WebGLRenderTarget | null = null;
  private readonly skyMaterial: THREE.ShaderMaterial | null = null;

  /** the god rays' march (Quality.godRays; 0: not in the shader, no field, nothing a frame) */
  readonly godSteps: number;
  /** the god rays' ripple field (FIELD_FRAG) and the noise it is made of, with the god rays only */
  private readonly fieldTarget: THREE.WebGLRenderTarget | null = null;
  private readonly fieldMaterial: THREE.ShaderMaterial | null = null;
  private readonly noiseTex: THREE.DataTexture | null = null;
  /** the god rays' march (GOD_FRAG), at half the drawing buffer's size */
  private readonly godTarget: THREE.WebGLRenderTarget | null = null;
  private readonly godMaterial: THREE.ShaderMaterial | null = null;
  private readonly godSigma = { value: new THREE.Vector3() };
  private godBytes = 0;
  private godTargetBytes = 0;

  /** `ocean()` returns this frame's ocean texture (it is replaced when the frame is resized), `aux()` its second target
   *  (GpuOcean.auxTexture); `envSteps` the surroundings' march (Quality.waterEnv: 0 leaves it out of the shader);
   *  `godSteps` the god rays' (Quality.godRays: 0 leaves them out), over gpuocean's capillary noise (`noise`); `surf` the
   *  new look (Quality.surf: 0 leaves it out: surfGlsl.ts) and `shadow` the city's shadows for it */
  /** a flat floor in blocks stands in the sea (../water/openSea.ts): `t`, a texel a block, x and z from the middle one; a block's side (m); how high it is over the
   *  sea's level. Not said: nothing of it is in the shader */
  floorIn(t: THREE.DataTexture, side: number, high: number): void {
    const m = this.material, u = m.uniforms;
    if (!u.uFloor) { u.uFloor = { value: new THREE.Vector3() }; u.tFloor = { value: null }; m.defines.FLOOR_CUT = 1; m.needsUpdate = true; }
    u.tFloor.value = t; (u.uFloor.value as THREE.Vector3).set(side, (t.image.width - 1) / 2, high);
  }

  constructor(private readonly viewCamera: THREE.PerspectiveCamera, private readonly ocean: () => THREE.Texture, private readonly fog: THREE.Fog,
    haze: { value: number }, readonly envSteps = 0, private readonly aux: () => THREE.Texture | null = () => null, godSteps = 0, noise: GodNoise | null = null,
    readonly surf = 0, private readonly shadow: SeaShadow | null = null,
    /** Quality.hulls: the boats the sea is kept out of (../water/floats.ts fills them); null: none */
    readonly hulls: HullUniforms | null = null) {
    super('OceanCompositePass');
    this.needsDepthTexture = true;
    const god = this.godSteps = noise ? Math.max(0, Math.round(godSteps)) : 0;
    this.material = new THREE.ShaderMaterial({
      defines: { ENV_STEPS: envSteps, GOD_STEPS: god, SURF: surf, SEA_CASCADES: surf > 0 && shadow ? shadow.cascades : 0, HULLS: hulls ? 1 : 0 },
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, tOcean: { value: null }, uProjInv: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uGain: { value: 1 }, uSwash: { value: 0.7 }, ...(surf > 0 ? { uWade: { value: this.waders } } : {}),
        uHaze: haze, uFogColor: { value: new THREE.Color() }, uDebug: { value: 0 },
        uSub: { value: new THREE.Vector2(-1e9, 0.17) }, uSigma: { value: new THREE.Vector3() }, uMurk: { value: new THREE.Vector3() },
        uEnv: { value: new THREE.Vector3(0, envSteps, 3000) }, uEnvStep: { value: new THREE.Vector2(0.03, envSteps > 24 ? 1.15 : 1.3) },
        uProj: { value: new THREE.Matrix4() }, tAux: { value: null }, tSky: { value: null }, uLevel: { value: 0 }, uSeaOn: { value: 1 },
        tAuxIn: { value: null }, tLevel: { value: null }, uLevelRect: { value: new THREE.Vector4() }, uEnvIn: { value: new THREE.Vector2() }, uEnvAmt: { value: new THREE.Vector2(1, 1) },
        uEnvStepIn: { value: new THREE.Vector2(Math.min(envSteps, 16), 1.3) }, uBare: { value: 0 },
        tField: { value: null }, uGod: { value: new THREE.Vector4(0, god, 0.6, GOD_FOCUS) }, uGodCol: { value: new THREE.Vector3() },
        uGodDir: { value: new THREE.Vector3(0, 1, 0) }, uGodUv: { value: new THREE.Vector4() }, uGodS: { value: new THREE.Vector4(0, 0, 1, 0) },
        uNet: { value: new THREE.Vector4() }, uNetG: { value: new THREE.Vector2() }, uShade: { value: new THREE.Vector2() }, uPx: { value: 0.001 }, uInto4: { value: 10 }, uLifeEnd: lifeEnd,
        uGodR: { value: new THREE.Vector4(GOD_REACH, GOD_GONE, GOD_FADE, GOD_NEAR) }, uGodK: { value: new THREE.Vector2(0.5, 0.3) },
        tGod: { value: null }, uGodTex: { value: new THREE.Vector4(1, 1, 1, 1) },
        uBed: { value: new THREE.Vector4() }, uSeaSigma: { value: new THREE.Vector3() },
        tLake: { value: null }, uLake: { value: new THREE.Vector4() }, uLakeY: { value: 0 },
        uPort: { value: 0 }, uInto: { value: new THREE.Vector4(INTO, 0.9, 1, 1) },
        ...hulls,
        ...(surf > 0 && shadow ? { tShadow: { value: NO_SHADOW }, uShadowM: { value: shadow.matrices }, uShadowC: { value: shadow.ranges }, uShadowK: { value: new THREE.Vector2() } } : {}),
      },
      vertexShader: `varying vec2 vUv; ${HULLS_ROUND_PARS} void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); ${HULLS_ROUND} }`,
      fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.fullscreenMaterial = this.material;
    if (surf > 0) {
      // (finer shafts, none of the even glow: the water is brighter towards the sun by itself, waterLight; gone within some twenty metres)
      // (their net is the one on the bed under them, in gpuocean's own size)
      Object.assign(this.god, { cell: 1, sharp: 0.5, glow: 0, lod: 0.35, turn: 1 });
      (this.material.uniforms.uGodR.value as THREE.Vector4).set(GOD_FAR, 22, 1.5, GOD_NEAR);
    }
    if (envSteps > 0) {
      this.skyTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
      this.skyMaterial = new THREE.ShaderMaterial({
        uniforms: { tDepth: { value: null }, uDx: { value: 0.001 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false,
      });
      this.material.uniforms.tSky.value = this.skyTarget.texture;
    }
    if (god > 0 && noise) {
      // (the noise once, as half floats; the field a frame while the shafts are drawn: 256 x 256, five fetches a texel)
      const n = noise.size, half = new Uint16Array(n * n);
      for (let i = 0; i < n * n; i++) half[i] = THREE.DataUtils.toHalfFloat(noise.height[i]);
      const tex = this.noiseTex = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType);
      Object.assign(tex, { internalFormat: 'R16F', wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        generateMipmaps: false, needsUpdate: true });
      this.fieldTarget = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RedFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
      this.fieldMaterial = new THREE.ShaderMaterial({
        uniforms: { tNoise: { value: tex }, uCopies: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector4()) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: FIELD_FRAG, depthTest: false, depthWrite: false,
      });
      this.material.uniforms.tField.value = this.fieldTarget.texture;
      this.godBytes = 2 * n * n * 2;
      memory.add('godRays', this.godBytes);
      // the march: its uniforms are the composite's own (one set, written once a frame)
      const u = this.material.uniforms, shared: Record<string, THREE.IUniform> = {};
      for (const k of ['tColor', 'tDepth', 'uProjInv', 'uCamWorld', 'uCamPos', 'uSub', 'uSigma', 'tField', 'uGod', 'uGodCol', 'uGodDir', 'uGodUv', 'uGodS', 'uGodR', 'uGodK', 'uShade', ...(hulls ? ['uHulls', 'uHullN'] : [])]) shared[k] = u[k];
      // (the water's own extinction, which dims the shafts whether or not its haze is shown)
      shared.uSigma = this.godSigma;
      this.godTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
      this.godMaterial = new THREE.ShaderMaterial({
        defines: { GOD_STEPS: god, SURF: surf, HULLS: hulls ? 1 : 0 }, uniforms: shared,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: GOD_FRAG, depthTest: false, depthWrite: false,
      });
      u.tGod.value = this.godTarget.texture;
    }
  }

  /** with the god rays: their two programs used once now, while the game loads, not when the camera first dives
   *  (src/render/warm.ts says why compiling ahead is not enough): the field drawn, and this pass drawn into a texel */
  override initialize(renderer: THREE.WebGLRenderer, alpha: boolean, frameBufferType: number): void {
    super.initialize(renderer, alpha, frameBufferType);
    if (!this.fieldTarget || !this.fieldMaterial || !this.godTarget || !this.godMaterial) return;
    const was = renderer.getRenderTarget(), warm = new THREE.WebGLRenderTarget(1, 1, { type: frameBufferType as THREE.TextureDataType, depthBuffer: false });
    this.fullscreenMaterial = this.fieldMaterial;
    renderer.setRenderTarget(this.fieldTarget);
    renderer.render(this.scene, this.camera);
    this.fullscreenMaterial = this.godMaterial;
    renderer.setRenderTarget(this.godTarget);
    renderer.render(this.scene, this.camera);
    this.fullscreenMaterial = this.material;
    renderer.setRenderTarget(warm);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(was);
    warm.dispose();
  }

  override dispose(): void {
    memory.remove('godRays', this.godBytes + this.godTargetBytes);
    this.godBytes = this.godTargetBytes = 0;
    super.dispose();
  }

  override setSize(w: number, h: number): void {
    this.rows = h;
    if (this.godTarget) {
      // (the god rays at half the size: rgba half floats, 8 bytes a texel)
      const gw = Math.max(1, Math.ceil(w / 2)), gh = Math.max(1, Math.ceil(h / 2));
      (this.material.uniforms.uGodTex.value as THREE.Vector4).set(gw, gh, 1 / gw, 1 / gh);
      this.godRoom(this.godFull);
    }
    if (!this.skyTarget || !this.skyMaterial) return;
    const cols = Math.max(1, Math.ceil(w / 4));
    this.skyTarget.setSize(cols, 1);
    this.skyMaterial.uniforms.uDx.value = 1 / cols;
  }

  /** the god rays' picture at its size, or a texel while the camera is nowhere near the water: 4 MB at 1080p, 16 at 2160p, that a flight over the
   *  city never looks at */
  private godRoom(full: boolean): void {
    const t = this.godTarget!, g = this.material.uniforms.uGodTex.value as THREE.Vector4, gw = full ? g.x : 1, gh = full ? g.y : 1;
    this.godFull = full;
    t.setSize(gw, gh);
    memory.remove('godRays', this.godTargetBytes);
    memory.add('godRays', (this.godTargetBytes = gw * gh * 8));
  }
  private godFull = false;
  /** how deep the camera is under the water it is nearest to, this frame (m, + under), and when it was last by it (ms) */
  private godNear = -1e9;
  private godAt = 0;

  /** the surroundings in the sea this frame: `on` when the editor's switch is on and gpuocean drew its second target
   *  (nothing is marched otherwise) */
  env(on: boolean): void {
    (this.material.uniforms.uEnv.value as THREE.Vector3).x = on && this.march && this.envSteps > 0 ? 1 : 0;
  }

  /** how much of the surroundings the sea and the inland water reflect (the editor's amounts; 1 as Fresnel has it) */
  envAmount(sea: number, inland: number): void { (this.material.uniforms.uEnvAmt.value as THREE.Vector2).set(sea, inland); }

  /** the new look, a frame: `through` while the shallows are seen through (the sea's water and bed both shown), `p` the sea's
   *  parameters (its turbidity and chlorophyll: gpuocean's waterSigma), `aux` while its normals are drawn, `bend` how far it bends what is under it, `sun` how much of the city's shadows shows on it */
  shallows(through: boolean, p: { sTurbidity: number; chlorophyll: number; sChlorophyll: number }, aux: boolean, bend: number, sun: number): void {
    if (this.surf === 0) return;
    const u = this.material.uniforms, ch = p.chlorophyll * p.sChlorophyll, k = 1 + 3.5 * p.sTurbidity;
    (u.uBed.value as THREE.Vector4).set(through ? 1 : 0, bend, aux ? 1 : 0, 0);
    (u.uSeaSigma.value as THREE.Vector3).set((0.25 + 0.02 * ch) * k, (0.04 + 0.004 * ch) * k, (0.02 + 0.085 * ch) * k);
    if (!this.shadow) return;
    const map = sun > 0 ? this.shadow.map() : null;
    u.tShadow.value = map ?? NO_SHADOW;
    (u.uShadowK.value as THREE.Vector2).set(map ? sun : 0, this.shadow.bias());
  }

  /** the sea's water is hidden (its foam or reflections are not) */
  set bare(v: boolean) { this.material.uniforms.uBare.value = v ? 1 : 0; }

  /** whether the sea's frame has anything to lay this frame (false: the pass is on for the inland water only) */
  set seaOn(v: boolean) { this.material.uniforms.uSeaOn.value = v ? 1 : 0; }

  private auxIn: () => THREE.Texture | null = () => null;
  /**
   * The surroundings in the inland water this frame: `aux` its second target (null: off), `level` the coarse grid of
   * its surface's heights (water.worker.ts levelCoarse) as a texture over `rect` (x min, z of the north edge, width,
   * depth in m). The terrain marks the pixels (TerrainRenderer.setWaterMark).
   */
  envInland(aux: (() => THREE.Texture | null) | null, level: THREE.Texture | null, rect: readonly number[] | null): void {
    const u = this.material.uniforms, on = aux !== null && level !== null && rect !== null && this.march && this.envSteps > 0;
    (u.uEnvIn.value as THREE.Vector2).x = on ? 1 : 0;
    if (!on) return;
    this.auxIn = aux;
    u.tLevel.value = level;
    (u.uLevelRect.value as THREE.Vector4).set(rect[0], rect[1], 1 / rect[2], 1 / rect[3]);
  }

  private lakeTex: (() => THREE.Texture | null) | null = null;
  /** what stands and swims in the inland water through it, this frame (lakeThings.ts): its frame, gain and numbers, and how high it
   *  stands; null: off */
  lake(frame: (() => THREE.Texture | null) | null, gain = 0, p: Parameters<typeof lakeSigma>[0] | null = null, level = NaN): void {
    const u = this.material.uniforms, on = this.surf > 0 && frame !== null && p !== null && level === level;
    this.lakeTex = on ? frame : null;
    if (!on) { (u.uLake.value as THREE.Vector4).w = 0; return; }
    lakeSigma(p, u.uLake.value as THREE.Vector4, gain);
    u.uLakeY.value = level;
  }

  /** whether the pass has anything to do for the inland water this frame */
  get inlandOn(): boolean { return (this.material.uniforms.uEnvIn.value as THREE.Vector2).x > 0; }
  /** profiling (tools/waterprof.mjs): false leaves the march out while gpuocean still draws its second target */
  march = true;
  /** the god rays' look (fixed here; live for look-dev): `cell` how much larger than gpuocean's caustic web the shafts'
   *  web is (its cells are about a metre: the shafts it gave were too thin and too many to read), `sharp` its sharpness
   *  at the surface (gpuocean's 0.6: thinner strands), `glow` the share of the phase's excess taken as an even glow,
   *  `lod` how fast the web softens where the march's steps cross it coarsely */
  readonly god = { cell: 2, sharp: 0.35, glow: 0.35, lod: 0.2, turn: 0 };
  /** the net on what stands in the water: how sharp it is at its best depth (gpuocean's: 0.6), and how strong against its two sliders */
  readonly net = { sharp: 0.7, amount: 0.32 };
  /** profiling (tools/godrays.mjs): the god rays' two passes drawn so many more times a frame (the same picture), so
   *  that a cost too small to see against the frame's own variation is multiplied (not this pass: drawn again, its
   *  1080p target would be stored and loaded again each time, which a frame never does) */
  repeat = 0;
  /** profiling: the god rays' passes to leave out (the composite then reads what they last drew) */
  readonly godSkip = { field: false, march: false };
  private src: THREE.Texture | null = null;
  /** the water laid over the scene: the sea's frame (null), or with the camera under inland water its frame and its
   *  surface's height (the terrain then does not lay it: main.ts) */
  source(tex: THREE.Texture | null, level = 0): void {
    this.src = tex;
    this.material.uniforms.uLevel.value = tex ? level : this.tideNow;
  }
  /** the sea's level now, m over the mean sea (the tide: Quality.surf) */
  set tide(v: number) { this.tideNow = v; if (!this.src) this.material.uniforms.uLevel.value = v; }
  private tideNow = 0;

  /** scene radiance per unit of gpuocean's (its picture was exposed by its own tonemap; the game's grade is another) */
  get gain(): number { return this.material.uniforms.uGain.value; }
  set gain(v: number) { this.material.uniforms.uGain.value = v; }

  /** height the film may reach above sea level near the camera (m) */
  /** who wades and swims: up to eight places, each x, z's level of the water there and how far round (m) it holds, as world x, level y, world z, radius; the rest 0. Written over in place */
  readonly waders = new Float32Array(32);
  set swash(v: number) { this.material.uniforms.uSwash.value = v; }

  /**
   * The view from under the sea, a frame: `camDepth` how far the camera is under the waves (m, + under; gpuocean's
   * host), `p` the sea's parameters (its under-water turbidity, fog, chlorophyll, waterline thickness, and its god rays'
   * strength), `sun` the sun's level (0 night .. 1 high sun). gpuocean's waterSigma and waterHue (atmosphere.wgsl), with
   * its WATER_SIGMA. `water`: the instance the camera is under (its ripples, clock and sun, for the god rays; none: no
   * god rays). `show`: which of it shows (the sea's Haze and colour, its Sun shafts: src/render/water/seaParts.ts).
   */
  /** the water look the camera is in, under water (sea.ts look: how much of it, its colour, what it takes from the light a
   *  metre more than the sea does); null: the sea's own water */
  look: Float64Array | null = null;
  /** metres of water over the ground where the camera is (the page's own ground; Quality.surf): over a pale floor near the shore the water
   *  is full of light, and turquoise */
  bed = 10;
  /** the new look's water, seen from in it: what a ray loses a metre, what the water gives back, how fast the day goes with depth */
  private inPort(camDepth: number, p: { uwTurbidity: number; uwFog: number; chlorophyll: number; rippleScale?: number; godRays?: number },
    sun: number, water: GodSource, show?: Readonly<{ haze: boolean; shafts: boolean }>): void {
    const u = this.material.uniforms, t = Math.min(1, Math.max(0, p.uwTurbidity)), ch = Math.max(0, p.chlorophyll), L = this.look, gain = u.uGain.value as number;
    // (clear warm water: the red is gone in some metres, green and blue in some thirty. gpuocean's own took the red in two and gave back a
    // third as much of it as of the green: every rock was a flat dark shape in milk, 23 Dec 2026)
    // (its fog from 0.6 up: the city's sea is set to 0.1, against gpuocean's own murk, twice as thick and more; of this water a tenth is none:
    // white sand to the horizon and the far rocks cut out of it in one flat blue, 25 Dec 2026. All of it off: the sea's Haze and colour)
    const k = (0.55 + 1.2 * t) * (0.6 + 0.4 * p.uwFog), haze = !show || show.haze ? 1 : 0, w = water.inWater!, s = this.portSigma, h = this.portHue;
    s[0] = (0.2 + 0.02 * ch) * k; s[1] = (0.053 + 0.006 * ch) * k; s[2] = (0.04 + 0.05 * ch) * k;
    const pale = Math.exp(-Math.max(this.bed, 0) / 3), green = Math.min(1, ch / 1.5) - 0.27, milk = 0.6 * t * t;
    h[0] = 0.010 + 0.025 * pale + 0.05 * green; h[1] = (0.175 + 0.225 * pale) * (1 + 0.15 * green); h[2] = (0.255 + 0.145 * pale) * (1 - 0.5 * green);
    for (let i = 0; i < 3; i++) {
      h[i] += (MILK[i] - h[i]) * milk;
      if (L) { s[i] += L[4] * LOOK_LOSS[i]; h[i] += (L[1 + i] / 0.27 - h[i]) * L[0]; }
      w[i] = h[i] * sun * haze; w[4 + i] = s[i] * haze;
    }
    w[3] = INTO;
    u.uPort.value = camDepth > -EYE_NEAR ? (camDepth > 1 ? 2 : 1) : 0;
    if (camDepth <= -EYE_NEAR) return;
    const d = Math.max(camDepth, 0), S = u.uSigma.value as THREE.Vector3, M = u.uMurk.value as THREE.Vector3, I = u.uInto.value as THREE.Vector4;
    I.z = haze; I.w = 0.62 + 0.38 * smooth(-0.1, 0.8, camDepth);
    this.godSigma.value.set(s[0], s[1], s[2]);
    S.set(s[0] * haze, s[1] * haze, s[2] * haze);
    M.set(h[0] * Math.exp(-INTO * s[0] * d), h[1] * Math.exp(-INTO * s[1] * d), h[2] * Math.exp(-INTO * s[2] * d)).multiplyScalar(sun * gain * haze);
    if (this.godSteps > 0 && (!show || show.shafts)) this.godRays(camDepth, p, sun * gain, 0.16 + h[0], 0.3 + h[1], 0.3 + h[2], s[1], water);
  }
  private readonly portSigma = [0, 0, 0];
  private readonly portHue = [0, 0, 0];
  under(camDepth: number, p: { uwTurbidity: number; uwFog: number; chlorophyll: number; waterlineThickness: number; rippleScale?: number; godRays?: number },
    sun: number, water: GodSource | null = null, show?: Readonly<{ haze: boolean; shafts: boolean }>): void {
    const u = this.material.uniforms, lens = 0.02 + p.waterlineThickness * 0.5;
    (u.uSub.value as THREE.Vector2).set(camDepth, lens);
    (u.uGod.value as THREE.Vector4).x = 0;
    u.uPort.value = 0;
    this.godNear = Math.max(this.godNear, camDepth);
    this.light(p as { rippleScale?: number; sCaustics?: number; uwCaustics?: number }, water);
    if (this.surf > 0 && water?.port) { this.inPort(camDepth, p, sun, water, show); return; }
    if (camDepth <= -lens) return;
    const t = Math.min(1, Math.max(0, p.uwTurbidity)), ch = p.chlorophyll, k = 1 + 3.5 * t;
    const sg = [(0.25 + 0.02 * ch) * k, (0.04 + 0.004 * ch) * k, (0.02 + 0.085 * ch) * k], L = this.look;
    if (L) for (let i = 0; i < 3; i++) sg[i] += L[4] * [1.05, 1, 1.15][i];
    const haze = !show || show.haze ? 1 : 0;
    this.godSigma.value.set(sg[0] * p.uwFog, sg[1] * p.uwFog, sg[2] * p.uwFog);
    (u.uSigma.value as THREE.Vector3).copy(this.godSigma.value).multiplyScalar(haze);
    const g = Math.min(1, Math.max(0, ch / 1.5)), hue = [0.09 + 0.08 * g, 0.34 + 0.04 * g, 0.46 - 0.27 * g].map((h, i) => h + ([0.34, 0.38, 0.32][i] - h) * 0.5 * t).map((h, i) => (L ? h + (L[1 + i] / 0.16 - h) * L[0] : h));
    // (the daylight left at the camera's depth, in gpuocean's radiance, made the scene's by the pass's gain)
    const d = Math.max(camDepth, 0), gain = u.uGain.value as number;
    (u.uMurk.value as THREE.Vector3).set(...(hue.map((h, i) => h * Math.exp(-sg[i] * d) * sun * gain * haze) as [number, number, number]));
    if (this.godSteps > 0 && (!show || show.shafts)) this.godRays(camDepth, p, sun * gain, hue[0], hue[1], hue[2], sg[1] * p.uwFog, water);
  }

  /** the god rays this frame (under()): off above the water, below GOD_GONE, with the sun down, at strength 0 */
  private godRays(camDepth: number, p: { rippleScale?: number; godRays?: number }, light: number, h0: number, h1: number, h2: number, sigma: number,
    water: GodSource | null): void {
    if (this.godSteps === 0 || !water || !this.fieldMaterial) return;
    const s = water.sunDir, up = smooth(0.02, 0.25, s[1]), strength = Math.max(0, Number(p.godRays ?? 0)) * up;
    if (strength <= 0 || camDepth > GOD_GONE) return;
    const u = this.material.uniforms;
    (u.uGod.value as THREE.Vector4).x = 1;
    // their colour: the murk's hue in the day's light, scattered towards the eye at the green's rate (the water's own
    // extinction, as gpuocean's murk has it; never under GOD_SCATTER, clear ocean water's), times the strength
    const c = light * Math.max(sigma, GOD_SCATTER) * strength;
    (u.uGodCol.value as THREE.Vector3).set(h0 * c, h1 * c, h2 * c);
    const ug = u.uGod.value as THREE.Vector4, uk = u.uGodK.value as THREE.Vector2;
    ug.z = this.god.sharp; uk.x = this.god.glow; uk.y = this.god.lod;
    this.aim(p, water);
  }

  /** the net the surface gathers the sun into this frame, for the shafts and for what stands in the water: where the sun is in it, and the net's lookups */
  private aim(p: { rippleScale?: number }, water: GodSource): void {
    const u = this.material.uniforms, s = water.sunDir, f = fract;
    // the sun in the water: its horizontal part shrinks by the refractive index (Snell, gpuocean's sunDirWater)
    const hx = s[0] / 1.333, hz = s[2] / 1.333, y = Math.sqrt(Math.max(1 - hx * hx - hz * hz, 1e-4));
    (u.uGodDir.value as THREE.Vector3).set(hx, y, hz);
    // the web's lookups at the camera, in world metres (gpuocean's causticWeb: xz / (13 cs) + (0.023, 0.011) time and
    // xz / (8.7 cs) + (-0.017, 0.019) time, cs its ripple scale over 0.6), in doubles so that 40 km keeps its texels
    // (with the new look the second is turned by a radian: vendor ocean.wgsl causticWeb, the same net on the deep floor)
    const cs = Math.max(Number(p.rippleScale ?? 0.6), 0.01) / 0.6 * this.god.cell, T = water.clock, a = 1 / (13 * cs), b = 1 / (8.7 * cs);
    const e = this.viewCamera.position, o = this.surf > 0 ? water.origin : undefined, x = e.x - (o ? o[0] : 0), z = e.z - (o ? o[1] : 0);
    const c = Math.cos(this.god.turn), n = Math.sin(this.god.turn);
    (u.uGodUv.value as THREE.Vector4).set(f(x * a + 0.023 * T), f(z * a + 0.011 * T), f((x * c - z * n) * b - 0.017 * T), f((x * n + z * c) * b + 0.019 * T));
    (u.uGodS.value as THREE.Vector4).set(a, b, c, n);
    (u.uNetG.value as THREE.Vector2).set(f(x * a * 0.17 + 0.004 * T), f(z * a * 0.17 - 0.003 * T));
    // the field's copies, as the water scrolled them this frame
    const r = water.ripples, cp = this.fieldMaterial!.uniforms.uCopies.value as THREE.Vector4[];
    for (let i = 0; i < 5; i++) cp[i].set(r[i * 4], r[i * 4 + 1], r[i * 4 + 2], 0);
  }

  /** the sun on what stands in the water, this frame (surfGlsl.ts SEA_LIGHT): the net's strength by its two sliders, seen from in the water and from the air */
  private light(p: { rippleScale?: number; sCaustics?: number; uwCaustics?: number }, water: GodSource | null): void {
    const u = this.material.uniforms, N = u.uNet.value as THREE.Vector4, up = this.surf > 1 && this.fieldMaterial && water?.port ? smooth(0.02, 0.25, water.sunDir[1]) * (water.air?.sun ?? 1) : 0;
    N.set(0, 0, this.net.sharp, up);
    u.uPx.value = 2 * this.viewCamera.projectionMatrixInverse.elements[5] / Math.max(1, this.rows);
    if (up <= 0 || !water) return;
    N.x = this.net.amount * Math.max(0, Number(p.uwCaustics ?? 0)) * up;
    N.y = this.net.amount * Math.max(0, Number(p.sCaustics ?? 0)) * up;
    this.aim(p, water);
    const s = water.sunDir, d = u.uGodDir.value as THREE.Vector3, drawn = u.uShadowK && (u.uShadowK.value as THREE.Vector2).x > 0;
    (u.uShade.value as THREE.Vector2).set(drawn ? s[0] / s[1] : d.x / d.y, drawn ? s[2] / s[1] : d.z / d.y);
    u.uInto4.value = Math.max(this.bed, 0);
  }
  /** the picture's rows */
  private rows = 1080;

  /** 0 off, 1 the ocean frame alone, 2 its coverage */
  set debug(v: number) { this.material.uniforms.uDebug.value = v; }

  /** what is drawn on top of the finished frame, against `depth` by hand: the rain (weather.ts over()) */
  over: THREE.Scene | null = null;
  get depth(): THREE.Texture | null { return this.material.uniforms.tDepth.value as THREE.Texture | null; }
  /** the sea's level now (m) */
  get sea(): number { return this.material.uniforms.uLevel.value as number; }

  override setDepthTexture(t: THREE.Texture): void {
    this.material.uniforms.tDepth.value = t;
    if (this.skyMaterial) this.skyMaterial.uniforms.tDepth.value = t;
  }

  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget, outputBuffer: THREE.WebGLRenderTarget): void {
    const u = this.material.uniforms;
    u.tColor.value = inputBuffer.texture;
    u.tOcean.value = this.src ?? this.ocean();
    if (u.uEnv.value.x > 0 || u.uBed.value.z > 0) u.tAux.value = this.aux();
    if (u.uEnvIn.value.x > 0) u.tAuxIn.value = this.auxIn();
    if (this.lakeTex) u.tLake.value = this.lakeTex();
    u.uProjInv.value.copy(this.viewCamera.projectionMatrixInverse);
    u.uProj.value.copy(this.viewCamera.projectionMatrix);
    u.uCamWorld.value.copy(this.viewCamera.matrixWorld);
    u.uCamPos.value.copy(this.viewCamera.position);
    u.uFogColor.value.copy(this.fog.color);
    if ((u.uEnv.value.x > 0 || u.uEnvIn.value.x > 0) && this.skyTarget && this.skyMaterial) {
      // (the skyline first: one row of texels)
      this.fullscreenMaterial = this.skyMaterial;
      renderer.setRenderTarget(this.skyTarget);
      renderer.render(this.scene, this.camera);
      this.fullscreenMaterial = this.material;
    }
    // (the net shows on what stands in the water: from in it, or through its surface where that is let through and a pixel is still finer than the
    // net's lines, which from some two hundred metres up none is: surfGlsl.ts lightIn, its px)
    const N = u.uNet.value as THREE.Vector4, B = u.uBed.value as THREE.Vector4, up = this.viewCamera.position.y - (u.uLevel.value as number);
    const net = (u.uPort.value as number) > 0 ? N.x + N.y > 0 : N.y > 0 && B.x > 0.5 && B.y > 0 && B.z > 0.5 && up * (u.uPx.value as number) < 0.22;
    if (net && u.uGod.value.x <= 0 && this.fieldTarget && this.fieldMaterial) {
      // (the net alone, from the air: its field of 256 x 256 texels)
      this.fullscreenMaterial = this.fieldMaterial;
      renderer.setRenderTarget(this.fieldTarget);
      renderer.render(this.scene, this.camera);
      this.fullscreenMaterial = this.material;
    }
    if (this.godTarget) {
      // (made as the camera comes down to the water, some metres before it can be in it; let go once it has been well over it for ten seconds)
      const now = performance.now(), rays = u.uGod.value.x > 0;
      if (rays || this.godNear > -10) this.godAt = now;
      if (this.godFull ? now - this.godAt > 10000 : rays || this.godNear > -3) { this.godRoom(!this.godFull); renderer.initRenderTarget(this.godTarget); }
      this.godNear = -1e9;
    }
    if (u.uGod.value.x > 0 && this.fieldTarget && this.fieldMaterial && this.godTarget && this.godMaterial) {
      // (the god rays: the ripple field as the water has it this frame, 256 x 256 texels; then their march, at half size)
      // (profiling: `repeat` more times, tools/godrays.mjs)
      for (let r = 0; r <= this.repeat; r++) {
        if (!this.godSkip.field) {
          this.fullscreenMaterial = this.fieldMaterial;
          renderer.setRenderTarget(this.fieldTarget);
          renderer.render(this.scene, this.camera);
        }
        if (!this.godSkip.march) {
          this.fullscreenMaterial = this.godMaterial;
          renderer.setRenderTarget(this.godTarget);
          renderer.render(this.scene, this.camera);
        }
      }
      this.fullscreenMaterial = this.material;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(this.scene, this.camera);
    if (this.over) renderer.render(this.over, this.viewCamera);
  }
}
