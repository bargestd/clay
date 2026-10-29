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
// And the god rays (20 Oct 2026, Quality.godRays): the sun's shafts through the moving surface, marched at half size
// (GOD_FRAG) over gpuocean's own caustic web (FIELD_FRAG) and laid over that view (godAt), only while under the water.
import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { WATER_MARK } from '../terrain';
import { FLOAT_ABOVE, FLOAT_UNDER } from '../kit/material';
import { memory } from '../../stream/memory';

const FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tOcean;
  uniform mat4 uProjInv;
  uniform mat4 uCamWorld;
  uniform vec3 uCamPos;
  uniform float uGain;
  uniform float uSwash;
  uniform float uHaze;
  uniform vec3 uFogColor;
  uniform float uDebug;
  /** under the water: x how far the camera is under the surface (m, + under), y the port's radius (lensR) */
  uniform vec2 uSub;
  /** the water's extinction along a ray (1/m, rgb), and the murk's colour at the camera's depth (scene radiance) */
  uniform vec3 uSigma;
  uniform vec3 uMurk;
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
  // ---- the surroundings in the water (Kobina, 17 Oct 2026: "environment reflection"). gpuocean draws on its own
  // device and cannot see the city, so its frame reflects only the sky; here, where the sea is laid over the scene,
  // the reflected ray is marched across the scene's depth from the point where the view meets the water (as the
  // glass's SSRPass does), and where it meets something of the city its colour comes in by Fresnel. The surface is
  // gpuocean's own: its second target (tAux, vendor ocean.wgsl fs_env) has its normal, the roughness of what a pixel
  // no longer resolves (its Fresnel takes it, and so does the reflected ray, as gpuocean's sky reflection does) and
  // the share not under foam.
  uniform sampler2D tAux;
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
  /** view-space depth of the scene at a depth buffer value z */
  float envViewZ(float z) { return -uProj[3][2] / (z * 2.0 - 1.0 + uProj[2][2]); }
  /** the water's colour (scene radiance, premultiplied by cov) with the surroundings it reflects: ax the surface
   *  (gpuocean's second target at the pixel), dir the view ray, t its length to the water, floorY the water's height
   *  (nothing under it is in the reflection) */
  vec3 envReflect(vec3 col, float cov, vec4 ax, vec3 dir, float t, float floorY, vec2 steps, float amt) {
    // (a reflected ray climbs the screen nearly straight up: with nothing of the scene above this pixel, nor in the
    // columns either side, it meets nothing)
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
    return mix(col, env * cov, clamp(F * conf * amt, 0.0, 1.0));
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
    return envReflect(c, 1.0, texture2D(tAuxIn, vec2(vUv.x, 1.0 - vUv.y)), dir, t, L, uEnvStepIn, uEnvAmt.y);
  }
  #endif
  /** a ray in the water: its light dimmed over its length and the murk's colour taken on (gpuocean waterFogAlong) */
  vec3 inWater(vec3 base, vec3 dir, float t) {
    vec3 ext = exp(-uSigma * t);
    return base * ext + uMurk * mix(0.55, 1.4, clamp(dir.y * 0.5 + 0.5, 0.0, 1.0)) * (1.0 - ext);
  }
  #if GOD_STEPS > 0
  // the god rays (GOD_FRAG: the march, at half the size), taken here as four filtered taps round the pixel (a tent over
  // about three texels a side: the march's jitter, different in each texel, averages out), each by how near the end of
  // its own ray is to this pixel's, so that the edge of something near does not take the shafts behind it
  uniform vec4 uGod;
  uniform sampler2D tGod;
  /** the god rays' target: its size in texels, and one over it */
  uniform vec4 uGodTex;
  vec3 godAt(float tEnd) {
    vec2 o = 0.75 * uGodTex.zw;
    vec4 s0 = texture2D(tGod, vUv - o), s1 = texture2D(tGod, vUv + vec2(o.x, -o.y)), s2 = texture2D(tGod, vUv + vec2(-o.x, o.y)), s3 = texture2D(tGod, vUv + o);
    vec4 d = (vec4(s0.a, s1.a, s2.a, s3.a) - tEnd) / (0.05 * tEnd + 0.3);
    vec4 w = 1.0 / (1.0 + d * d);
    return (s0.rgb * w.x + s1.rgb * w.y + s2.rgb * w.z + s3.rgb * w.w) / max(dot(w, vec4(1.0)), 1e-4);
  }
  #endif
  void main() {
    vec4 c = texture2D(tColor, vUv);
    #if ENV_STEPS > 0
    // (inland water the terrain laid, marked in alpha: the surroundings in it, and nothing of the sea there)
    if (uEnvIn.x > 0.0 && abs(c.a - ${WATER_MARK.toFixed(3)}) < 0.025) { gl_FragColor = vec4(envInland(c.rgb), 1.0); return; }
    #endif
    vec4 o = uSeaOn > 0.5 ? texture2D(tOcean, vec2(vUv.x, 1.0 - vUv.y)) : vec4(0.0);
    if (uDebug > 0.5) { gl_FragColor = vec4(uDebug > 1.5 ? vec3(o.a) : o.rgb * uGain, 1.0); return; }
    // (above the water, where the frame has no water: the scene as it is, before any depth is read)
    bool sub = uSub.x > -uSub.y;
    if (!sub && o.a < 0.004) { gl_FragColor = vec4(c.rgb, 1.0); return; }
    float z = texture2D(tDepth, vUv).r;
    vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec3 rel = (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;      // from the eye to the scene's surface
    float tScene = length(rel);
    vec3 dir = rel / tScene;
    // under the water (gpuocean underwaterAt: by the port's radius, the waterline splits the view near the surface)
    float thr = uSub.x / max(uSub.y, 1e-3), band = 0.035 + 0.5 * clamp(uSub.y, 0.0, 1.0);
    float uw = sub ? smoothstep(thr + band, thr - band, dir.y) : 0.0;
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
      if (uGod.x > 0.0) col = max(col + godAt(tEnd), 0.0);
      #endif
      gl_FragColor = vec4(col, 1.0);
      return;
    }
    vec3 under = c.rgb;
    if (uw > 0.001) {
      float tU = z < 1.0 ? tScene : 60.0;
      under = inWater(z < 1.0 ? c.rgb : c.rgb * (1.0 - o.a) + o.rgb * uGain, dir, tU);
      #if GOD_STEPS > 0
      if (uGod.x > 0.0) under = max(under + godAt(tU), 0.0);
      #endif
    }
    if (o.a < 0.004) { gl_FragColor = vec4(mix(c.rgb, under, uw), 1.0); return; }
    // The water's own depth is not known here, but it lies within a wave's height of sea level: the scene is in front
    // of it where its surface comes before the ray's crossing of that level. Near the camera the level is raised to
    // the top of the swash, so the film gpuocean runs up the beach shows on the beach (the frame's alpha says where
    // the film is); far away it is sea level itself, which the land (never below 0.4 m) always clears.
    float tSea = dir.y < -1e-5 ? (uCamPos.y - uLevel) / -dir.y : 1e9;
    float lift = uSwash * (1.0 - smoothstep(600.0, 2200.0, tSea));
    float tWater = dir.y < -1e-5 ? max(uCamPos.y - uLevel - lift, 0.0) / -dir.y : 1e9;
    // (what floats says itself which of its pixels are above its waterline and which under the water: kit/material.ts
    // FLOAT_MARK; it rides the waves, not sea level)
    bool above = abs(c.a - ${FLOAT_ABOVE.toFixed(3)}) < 0.03, drowned = abs(c.a - ${FLOAT_UNDER.toFixed(3)}) < 0.015;
    if (z < 1.0 && (above || (!drowned && tScene < tWater))) { gl_FragColor = vec4(mix(c.rgb, under, uw), 1.0); return; }
    vec3 oc = o.rgb * uGain;
    #if ENV_STEPS > 0
    if (uEnv.x > 0.0 && !sub && dir.y < -1e-4) oc = envReflect(oc, o.a, texture2D(tAux, vec2(vUv.x, 1.0 - vUv.y)), dir, tSea, uLevel, vec2(uEnv.y, uEnvStep.y), uEnvAmt.x);
    #endif
    // the game's haze over the water, as on the terrain (materials.ts HAZE_FOG)
    float hz = clamp(1.0 - exp(-pow(min(tSea, 90000.0) / uHaze, 1.3)), 0.0, 0.9);
    vec3 w = mix(oc, uFogColor * o.a, hz);
    gl_FragColor = vec4(mix(c.rgb * (1.0 - o.a) + w, under, uw), 1.0);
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
  // that web is a shaft. Along the view ray, a few steps jittered by interleaved gradient noise (denser near the eye):
  // at each, the surface point its light came in at (up the refracted sun's direction), the web there, the beam dimmed
  // by the water from the surface down to it and from it to the eye (uSigma), scattered towards the eye by gpuocean's
  // forward phase (its beamGain: Henyey-Greenstein, g 0.6). What is added is what the murk (isotropic, uniform: the
  // composite's inWater) lacks: the phase's excess over its floor and the web's departure from its mean, so the shafts glow
  // towards the sun, and between them, looking across, the water is a little darker. The web loses its focus with
  // depth and where the steps cross the sheets of light more coarsely than they lie apart (its level of detail: a
  // softer web there, so no grain), and the shafts are gone by uGodR.y m down.
  uniform sampler2D tField;
  /** x 1 while drawn this frame, y the march's steps (at most GOD_STEPS), z the web's sharpness at the surface
   *  (the pass's god.sharp; gpuocean's own web has 0.6), w the depth (m) over which it loses it */
  uniform vec4 uGod;
  /** their colour at the surface: the murk's hue in the day's light (scene radiance), times the in-scatter per metre
   *  and the water's god rays strength */
  uniform vec3 uGodCol;
  /** towards the sun in the water (refracted at the mean surface) */
  uniform vec3 uGodDir;
  /** the web's two lookups (uv in the ripple field) at the camera, and per metre of the world */
  uniform vec4 uGodUv;
  uniform vec2 uGodS;
  /** x the march's reach (m), y the depth they are gone by, z the depth they begin to fade at, w the shafts' own range
   *  (m; beyond it the march's glow alone, in closed form) */
  uniform vec4 uGodR;
  /** x the share of their glow (the phase's excess, uniform), y how fast the web softens where the steps are coarse */
  uniform vec2 uGodK;
  /** gpuocean's caustic web at xz (m from the camera) with sharpness k, over its mean (so its mean is about 1) */
  float godWeb(vec2 xz, float k) {
    float cs = texture2D(tField, uGodUv.xy + xz * uGodS.x).r + texture2D(tField, uGodUv.zw + xz * uGodS.y).r;
    float w = max(1.0 - k * abs(cs), 0.0);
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
    float bg = clamp(0.64 / max(hgD * sqrt(hgD), 1e-4), 0.45, 3.0), glow = (bg - 0.45) * uGodK.x;
    vec2 slant = uGodDir.xz / uGodDir.y;
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), n = uGod.y;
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
      acc += exp(-uSigma * (D / uGodDir.y + t)) * (dt * (1.0 - smoothstep(uGodR.z, uGodR.y, D)) * (bg * (S > 0.0 ? S : 0.35 * S) + glow));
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
    float tEnd = z < 1.0 && (floating || tScene < tSurf) ? tScene : min(tSurf, 4000.0);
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
export interface GodSource { readonly ripples: Float32Array; readonly clock: number; readonly sunDir: ArrayLike<number> }
/** gpuocean's capillary noise, its heights (size x size, rows from v = 0): vendor noise.js generateCapillaryNoiseTexture */
export interface GodNoise { size: number; height: Float32Array }
/** the depth (m) the god rays are gone by, the depth they begin to fade at, the march's reach (m) and the shafts' own
 *  range (m: the steps are spent within it, the glow beyond it is taken in closed form) */
const GOD_GONE = 40, GOD_FADE = 14, GOD_REACH = 80, GOD_NEAR = 24;
/** the depth (m) over which the web loses its focus; the least light the water scatters (per m: clear ocean water's,
 *  about 0.03; gpuocean's extinction in a water set very clear, as the sea is in the editor, is a third of that) */
const GOD_FOCUS = 16, GOD_SCATTER = 0.03;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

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
  private godBytes = 0;
  private godTargetBytes = 0;

  /** `ocean()` returns this frame's ocean texture (it is replaced when the frame is resized), `aux()` its second target
   *  (GpuOcean.auxTexture); `envSteps` the surroundings' march (Quality.waterEnv: 0 leaves it out of the shader);
   *  `godSteps` the god rays' (Quality.godRays: 0 leaves them out), over gpuocean's capillary noise (`noise`) */
  constructor(private readonly viewCamera: THREE.PerspectiveCamera, private readonly ocean: () => THREE.Texture, private readonly fog: THREE.Fog,
    haze: { value: number }, readonly envSteps = 0, private readonly aux: () => THREE.Texture | null = () => null, godSteps = 0, noise: GodNoise | null = null) {
    super('OceanCompositePass');
    this.needsDepthTexture = true;
    const god = this.godSteps = noise ? Math.max(0, Math.round(godSteps)) : 0;
    this.material = new THREE.ShaderMaterial({
      defines: { ENV_STEPS: envSteps, GOD_STEPS: god },
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, tOcean: { value: null }, uProjInv: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uGain: { value: 1 }, uSwash: { value: 0.7 },
        uHaze: haze, uFogColor: { value: new THREE.Color() }, uDebug: { value: 0 },
        uSub: { value: new THREE.Vector2(-1e9, 0.17) }, uSigma: { value: new THREE.Vector3() }, uMurk: { value: new THREE.Vector3() },
        uEnv: { value: new THREE.Vector3(0, envSteps, 3000) }, uEnvStep: { value: new THREE.Vector2(0.03, envSteps > 24 ? 1.15 : 1.3) },
        uProj: { value: new THREE.Matrix4() }, tAux: { value: null }, tSky: { value: null }, uLevel: { value: 0 }, uSeaOn: { value: 1 },
        tAuxIn: { value: null }, tLevel: { value: null }, uLevelRect: { value: new THREE.Vector4() }, uEnvIn: { value: new THREE.Vector2() }, uEnvAmt: { value: new THREE.Vector2(1, 1) },
        uEnvStepIn: { value: new THREE.Vector2(Math.min(envSteps, 16), 1.3) },
        tField: { value: null }, uGod: { value: new THREE.Vector4(0, god, 0.6, GOD_FOCUS) }, uGodCol: { value: new THREE.Vector3() },
        uGodDir: { value: new THREE.Vector3(0, 1, 0) }, uGodUv: { value: new THREE.Vector4() }, uGodS: { value: new THREE.Vector2() },
        uGodR: { value: new THREE.Vector4(GOD_REACH, GOD_GONE, GOD_FADE, GOD_NEAR) }, uGodK: { value: new THREE.Vector2(0.5, 0.3) },
        tGod: { value: null }, uGodTex: { value: new THREE.Vector4(1, 1, 1, 1) },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.fullscreenMaterial = this.material;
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
      for (const k of ['tColor', 'tDepth', 'uProjInv', 'uCamWorld', 'uSub', 'uSigma', 'tField', 'uGod', 'uGodCol', 'uGodDir', 'uGodUv', 'uGodS', 'uGodR', 'uGodK']) shared[k] = u[k];
      this.godTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
      this.godMaterial = new THREE.ShaderMaterial({
        defines: { GOD_STEPS: god }, uniforms: shared,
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
    if (this.godTarget) {
      // (the god rays at half the size: rgba half floats, 8 bytes a texel)
      const gw = Math.max(1, Math.ceil(w / 2)), gh = Math.max(1, Math.ceil(h / 2));
      this.godTarget.setSize(gw, gh);
      (this.material.uniforms.uGodTex.value as THREE.Vector4).set(gw, gh, 1 / gw, 1 / gh);
      memory.remove('godRays', this.godTargetBytes);
      memory.add('godRays', (this.godTargetBytes = gw * gh * 8));
    }
    if (!this.skyTarget || !this.skyMaterial) return;
    const cols = Math.max(1, Math.ceil(w / 4));
    this.skyTarget.setSize(cols, 1);
    this.skyMaterial.uniforms.uDx.value = 1 / cols;
  }

  /** the surroundings in the sea this frame: `on` when the editor's switch is on and gpuocean drew its second target
   *  (nothing is marched otherwise) */
  env(on: boolean): void {
    (this.material.uniforms.uEnv.value as THREE.Vector3).x = on && this.march && this.envSteps > 0 ? 1 : 0;
  }

  /** how much of the surroundings the sea and the inland water reflect (the editor's amounts; 1 as Fresnel has it) */
  envAmount(sea: number, inland: number): void { (this.material.uniforms.uEnvAmt.value as THREE.Vector2).set(sea, inland); }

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

  /** whether the pass has anything to do for the inland water this frame */
  get inlandOn(): boolean { return (this.material.uniforms.uEnvIn.value as THREE.Vector2).x > 0; }
  /** profiling (tools/waterprof.mjs): false leaves the march out while gpuocean still draws its second target */
  march = true;
  /** the god rays' look (fixed here; live for look-dev): `cell` how much larger than gpuocean's caustic web the shafts'
   *  web is (its cells are about a metre: the shafts it gave were too thin and too many to read), `sharp` its sharpness
   *  at the surface (gpuocean's 0.6: thinner strands), `glow` the share of the phase's excess taken as an even glow,
   *  `lod` how fast the web softens where the march's steps cross it coarsely */
  readonly god = { cell: 2, sharp: 0.35, glow: 0.35, lod: 0.2 };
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
    this.material.uniforms.uLevel.value = tex ? level : 0;
  }

  /** scene radiance per unit of gpuocean's (its picture was exposed by its own tonemap; the game's grade is another) */
  get gain(): number { return this.material.uniforms.uGain.value; }
  set gain(v: number) { this.material.uniforms.uGain.value = v; }

  /** height the film may reach above sea level near the camera (m) */
  set swash(v: number) { this.material.uniforms.uSwash.value = v; }

  /**
   * The view from under the sea, a frame: `camDepth` how far the camera is under the waves (m, + under; gpuocean's
   * host), `p` the sea's parameters (its under-water turbidity, fog, chlorophyll, waterline thickness, and its god rays'
   * strength), `sun` the sun's level (0 night .. 1 high sun). gpuocean's waterSigma and waterHue (atmosphere.wgsl), with
   * its WATER_SIGMA. `water`: the instance the camera is under (its ripples, clock and sun, for the god rays; none: no
   * god rays).
   */
  under(camDepth: number, p: { uwTurbidity: number; uwFog: number; chlorophyll: number; waterlineThickness: number; rippleScale?: number; godRays?: number },
    sun: number, water: GodSource | null = null): void {
    const u = this.material.uniforms, lens = 0.02 + p.waterlineThickness * 0.5;
    (u.uSub.value as THREE.Vector2).set(camDepth, lens);
    (u.uGod.value as THREE.Vector4).x = 0;
    if (camDepth <= -lens) return;
    const t = Math.min(1, Math.max(0, p.uwTurbidity)), ch = p.chlorophyll, k = 1 + 3.5 * t;
    const sg = [(0.25 + 0.02 * ch) * k, (0.04 + 0.004 * ch) * k, (0.02 + 0.085 * ch) * k];
    (u.uSigma.value as THREE.Vector3).set(sg[0] * p.uwFog, sg[1] * p.uwFog, sg[2] * p.uwFog);
    const g = Math.min(1, Math.max(0, ch / 1.5)), hue = [0.09 + 0.08 * g, 0.34 + 0.04 * g, 0.46 - 0.27 * g].map((h, i) => h + ([0.34, 0.38, 0.32][i] - h) * 0.5 * t);
    // (the daylight left at the camera's depth, in gpuocean's radiance, made the scene's by the pass's gain)
    const d = Math.max(camDepth, 0), gain = u.uGain.value as number;
    (u.uMurk.value as THREE.Vector3).set(...(hue.map((h, i) => h * Math.exp(-sg[i] * d) * sun * gain) as [number, number, number]));
    if (this.godSteps > 0) this.godRays(camDepth, p, sun * gain, hue[0], hue[1], hue[2], sg[1] * p.uwFog, water);
  }

  /** the god rays this frame (under()): off above the water, below GOD_GONE, with the sun down, at strength 0 */
  private godRays(camDepth: number, p: { rippleScale?: number; godRays?: number }, light: number, h0: number, h1: number, h2: number, sigma: number,
    water: GodSource | null): void {
    if (this.godSteps === 0 || !water || !this.fieldMaterial) return;
    const s = water.sunDir, up = smooth(0.02, 0.25, s[1]), strength = Math.max(0, Number(p.godRays ?? 0)) * up;
    if (strength <= 0 || camDepth > GOD_GONE) return;
    const u = this.material.uniforms;
    (u.uGod.value as THREE.Vector4).x = 1;
    // the sun in the water: its horizontal part shrinks by the refractive index (Snell, gpuocean's sunDirWater)
    const hx = s[0] / 1.333, hz = s[2] / 1.333;
    (u.uGodDir.value as THREE.Vector3).set(hx, Math.sqrt(Math.max(1 - hx * hx - hz * hz, 1e-4)), hz);
    // their colour: the murk's hue in the day's light, scattered towards the eye at the green's rate (the water's own
    // extinction, as gpuocean's murk has it; never under GOD_SCATTER, clear ocean water's), times the strength
    const c = light * Math.max(sigma, GOD_SCATTER) * strength;
    (u.uGodCol.value as THREE.Vector3).set(h0 * c, h1 * c, h2 * c);
    // the web's lookups at the camera, in world metres (gpuocean's causticWeb: xz / (13 cs) + (0.023, 0.011) time and
    // xz / (8.7 cs) + (-0.017, 0.019) time, cs its ripple scale over 0.6), in doubles so that 40 km keeps its texels
    const cs = Math.max(Number(p.rippleScale ?? 0.6), 0.01) / 0.6 * this.god.cell, T = water.clock, e = this.viewCamera.position, a = 1 / (13 * cs), b = 1 / (8.7 * cs);
    const ug = u.uGod.value as THREE.Vector4, uk = u.uGodK.value as THREE.Vector2;
    ug.z = this.god.sharp; uk.x = this.god.glow; uk.y = this.god.lod;
    const f = (v: number) => v - Math.floor(v);
    (u.uGodUv.value as THREE.Vector4).set(f(e.x * a + 0.023 * T), f(e.z * a + 0.011 * T), f(e.x * b - 0.017 * T), f(e.z * b + 0.019 * T));
    (u.uGodS.value as THREE.Vector2).set(a, b);
    // the field's copies, as the water scrolled them this frame
    const r = water.ripples, cp = this.fieldMaterial.uniforms.uCopies.value as THREE.Vector4[];
    for (let i = 0; i < 5; i++) cp[i].set(r[i * 4], r[i * 4 + 1], r[i * 4 + 2], 0);
  }

  /** 0 off, 1 the ocean frame alone, 2 its coverage */
  set debug(v: number) { this.material.uniforms.uDebug.value = v; }

  override setDepthTexture(t: THREE.Texture): void {
    this.material.uniforms.tDepth.value = t;
    if (this.skyMaterial) this.skyMaterial.uniforms.tDepth.value = t;
  }

  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget, outputBuffer: THREE.WebGLRenderTarget): void {
    const u = this.material.uniforms;
    u.tColor.value = inputBuffer.texture;
    u.tOcean.value = this.src ?? this.ocean();
    if (u.uEnv.value.x > 0) u.tAux.value = this.aux();
    if (u.uEnvIn.value.x > 0) u.tAuxIn.value = this.auxIn();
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
  }
}
