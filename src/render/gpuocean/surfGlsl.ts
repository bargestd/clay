// The new look's part of the composite (Quality.surf; composite.ts lays gpuocean's frame over the game's picture): what the
// surface's own shader (vendor ocean.wgsl, SURF) cannot know, because it runs on another device and has never seen the
// game. The ground, rocks, plants, posts and feet standing in the shallows, seen through the water and bent by it
// (seaBack); the city's shadows on it (seaSun, seaShade); and the game's own sky, clouds and all, in its mirror (skyIn).
//
// How the two share a pixel: gpuocean's frame carries, premultiplied, the light the water sends out itself (what it
// scatters, its mirror, its foam), and in alpha how much it hides, the water standing above sea level counted in. What is
// left, 1 - alpha, is the game's own colour there, dimmed here by the water between sea level and whatever that is.

import { FLOAT_ABOVE } from '../kit/material';
import { HULL_GLSL } from '../water/hullGlsl';
import { GROUND_MARK } from '../terrain';

/** The sun's light in the water, for what stands in it (the composite) and for its shafts (GOD_FRAG): the net the moving surface gathers it into, from
 *  gpuocean's own ripple field (tField; its vendor ocean.wgsl causticWeb), and the boats' shade (HULLS: the block the sea is kept out of them by). Kobina,
 *  23 Dec 2026: "I no more see caustics ... no longer the object's shadow". The net had been taken out everywhere for being wrong at the shore: it is
 *  back in the open water, and stays out of the breakers and the wash. Wants uCamPos and uGodDir */
export const SEA_LIGHT = /* glsl */ `
  uniform sampler2D tField;
  /** the net's two lookups (uv in the field) at the eye, and by the metre: x, y their scales, z, w how the second is turned (cosine, sine), so that no
   *  tile of the two comes round again */
  uniform vec4 uGodUv, uGodS;
  /** the field's two layers where the light comes in, q (level m from the eye): gpuocean's net lies where their sum is 0 */
  vec2 netField(vec2 q) {
    return vec2(texture2D(tField, uGodUv.xy + q * uGodS.x).r, texture2D(tField, uGodUv.zw + vec2(q.x * uGodS.z - q.y * uGodS.w, q.x * uGodS.w + q.y * uGodS.z) * uGodS.y).r);
  }
  #if HULLS > 0
  ${HULL_GLSL}
  /** how far the light goes level by the metre it goes up, where the boats' shade falls: as it is bent in the water, or, with the city's own shadows
   *  drawn, as those fall */
  uniform vec2 uShade;
  /** the share of the sun a boat leaves a place P (m from the eye): her outline, pointed at both ends, swept along the light from her keel to her gunwale,
   *  its edge the softer the farther it falls. a, b, m: the 1st, 2nd and 9th four of her numbers (place and turn, length; m.yzw amidships) */
  float hullShade1(vec3 P, vec4 a, vec4 b, vec4 m) {
    vec3 at = a.xyz - uCamPos;
    float h = at.y + m.z - P.y;
    if (h < 0.0) return 1.0;
    float H = m.w - m.z, w = 0.06 + 0.17 * h, L = 0.5 * b.w, r = L + 0.5 + w + H;
    vec2 d = P.xz + uShade * h - at.xz;
    if (dot(d, d) > r * r) return 1.0;
    vec2 ex = normalize(vec2(1.0 - 2.0 * (b.x * b.x + b.y * b.y), 2.0 * (a.w * b.y - b.z * b.x))), ez = vec2(-ex.y, ex.x);
    vec2 l = vec2(dot(d, ex), dot(d, ez)), s = vec2(dot(uShade, ex), dot(uShade, ez)) * (1.3 * H);
    float u = clamp((l.x + 0.5 * s.x) / L, -1.0, 1.0), wide = m.y * pow(max(1.0 - u * u, 0.0), 0.55);
    vec4 e = vec4(0.25 * max(-s.y, 0.0) - 0.9 * max(s.y, 0.0) - wide, wide + 0.9 * max(-s.y, 0.0) - 0.25 * max(s.y, 0.0), -L - 0.9 * max(s.x, 0.0), L + 0.9 * max(-s.x, 0.0));
    vec4 c = smoothstep(-1.0, 1.0, (e - l.yyxx) / w);
    // (water throws the light about on its way down, and the lit sand all round lights it from the side: half of the day is left a metre down,
    // two thirds of it at two and a half. It left a black hole on the sand there: Kobina, 24 Dec 2026, "opacity of the shadow seems too much")
    return 1.0 - (c.y - c.x) * (c.w - c.z) * 0.84 * exp(-0.2 * h);
  }
  #endif
`;

/** and on what it falls: the net and the shade laid on the game's own picture of all that stands in the water, at the place the pixel has there */
const LIGHT_IN = /* glsl */ `
  #if GOD_STEPS > 0 && SURF > 1
  /** x, y how strong the net is from in the water and from the air, z how sharp at its best depth, w the sun's share (0: none, at night) */
  uniform vec4 uNet;
  /** the slow field that gathers it here and lets it go there, at the eye (uv) */
  uniform vec2 uNetG;
  #if HULLS > 0
  /** a circle round the middles of all the boats (HULLS_ROUND): its middle (x, z) and radius, and how high the highest of them stands (m from the eye) */
  varying vec4 vHulls;
  float hullShade(vec3 P) {
    float s = 1.0;
    // (nowhere near any of them, with the way their shade is thrown to the side counted in: none is asked for its place)
    vec2 e = P.xz - vHulls.xy;
    float r = vHulls.z + length(uShade) * max(vHulls.w - P.y, 1.0);
    if (dot(e, e) > r * r) return s;
    for (int k = 0; k < int(uHullN); k++) {
      vec4 a = hullAt(k, 0);
      vec2 d = P.xz + uShade * (a.y - uCamPos.y - P.y) - (a.xz - uCamPos.xz);
      // (none of them is longer than some twenty metres)
      if (dot(d, d) < 170.0) s *= hullShade1(P, a, hullAt(k, 1), hullAt(k, 8));
    }
    return s;
  }
  #endif
  /** a net of sharpness k over its mean (gpuocean's, four times by itself), a hair wider in the blue than in the red: water bends them apart. Its strands
   *  alone ran beside each other like worms; where the layers' difference is 0 lies a second net, fainter, that ties them together, and where both
   *  cross is the brightest */
  vec3 netOf(vec2 f, float k) {
    vec3 K = k * vec3(1.1, 1.0, 0.92), w = max(1.0 - K * abs(f.x + f.y), 0.0), v = max(1.0 - 1.15 * K * abs(f.x - f.y), 0.0);
    w *= w; v *= v;
    w = w * w; v = v * v;
    return (0.62 * w + 0.38 * v + 0.9 * w * v) * (1.0 + 4.5 * K + 6.0 * K * K) * 0.9;
  }
  /** what the sun makes of a place in the water, against even light: P (m from the eye), D the water over it, up how squarely it faces the light (level
   *  ground 1), px a pixel's width there, amt the net's strength, shaded: the city's shadows are in its colour already, hull: it is a boat's own planks,
   *  air: it is seen from over the water, whose own waves blur it: broad soft dapples, and lines only close by over shallow sand (as sharp as from
 *  below it lay there like a cracked pane, 24 Dec 2026) */
  vec3 lightIn(vec3 P, float D, float up, float px, float amt, bool shaded, bool hull, bool air) {
    float s = 1.0, f = 0.68 * up;
    #if HULLS > 0
    if (!hull && uHullN > 0.5) s = hullShade(P);
    #endif
    f *= uNet.w / (f + 0.32);
    vec3 net = vec3(0.0);
    amt *= exp(-D * 0.12) * (1.0 - smoothstep(0.05, 0.22, px));
    if (amt > 0.004) {
      float slow = clamp(texture2D(tField, uNetG + P.xz * (uGodS.x * 0.17)).r, -1.5, 1.5), g = 1.0 + 0.3 * slow;
      if (s * up > 0.02) {
        net = netOf(netField(P.xz + uGodDir.xz / uGodDir.y * D), uNet.z * (air ? mix(0.2, 0.55, (1.0 - smoothstep(4.0, 13.0, length(P))) * (1.0 - smoothstep(0.9, 2.2, D))) : 1.0) * g * mix(0.5, 1.0, smoothstep(0.2, 1.6, D)) * exp(-max(D - 3.5, 0.0) / 10.0));
        if (air) { net = 3.4 * (1.0 - exp(-net * 0.34)); amt *= 0.95 * mix(0.35, 1.25, smoothstep(-1.0, 1.0, slow)) * exp(-0.45 * max(D - 1.3, 0.0)); }
        net = amt * smoothstep(0.1, 1.2, D) * (net - 1.0);
      }
      // (and off the bright sand under her it plays on a boat's bottom, wide and faint)
      if (hull) return 1.0 + f * net + uNet.w * 0.5 * amt * (1.0 - up) * (netOf(netField(P.xz * 1.3 + 3.1), 0.32) - 1.0);
    }
    return shaded ? 1.0 + f * s * net : 1.0 + f * ((1.0 + net) * s - 1.0);
  }
  #endif
`;

/** that circle, once a picture: in the head of the pass's vertex shader and in its main. Its three corners all have the same */
export const HULLS_ROUND_PARS = /* glsl */ `
  #if GOD_STEPS > 0 && SURF > 1 && HULLS > 0
  uniform highp sampler2D uHulls;
  uniform float uHullN;
  uniform vec3 uCamPos;
  varying vec4 vHulls;
  #endif
`;
export const HULLS_ROUND = /* glsl */ `
  #if GOD_STEPS > 0 && SURF > 1 && HULLS > 0
  vec3 lo = vec3(1e6), hi = vec3(-1e6);
  for (int k = 0; k < int(uHullN); k++) { vec3 a = texelFetch(uHulls, ivec2(0, k), 0).xyz - uCamPos; lo = min(lo, a); hi = max(hi, a); }
  // (13 m and a little: how far from her middle a boat's shade is looked for, hullShade)
  vHulls = uHullN > 0.5 ? vec4(0.5 * (lo.xz + hi.xz), 0.5 * length(hi.xz - lo.xz) + 13.2, hi.y) : vec4(0.0);
  #endif
`;

/** the uniforms and functions; SEA_CASCADES is how many shadow cascades the pass was made for (0: no shadows on the water) */
export const SURF_PARS = /* glsl */ `
  #if SURF > 0
  #if ENV_STEPS == 0
  uniform sampler2D tAux;
  #endif
  /** a pixel's width a metre off */
  uniform float uPx;
  ${LIGHT_IN}
  // (the ground has the city's shadows in its colour where they are drawn: a boat's falls on it there with no help)
  #define GROUND(A) ((A) > ${(GROUND_MARK - 0.04).toFixed(3)} && (A) < ${((1 + GROUND_MARK) / 2 + 0.035).toFixed(3)})
  #if SEA_CASCADES > 0
  #define SHADED(A) (uShadowK.x > 0.0 && GROUND(A))
  #else
  #define SHADED(A) false
  #endif
  /** x: 1 while the shallows are seen through, y: how far the water bends what lies under it (m a metre of depth and unit of
   *  slope), z: 1 while the surface's normals are there (tAux), w: 1 while the real sky is mirrored */
  uniform vec4 uBed;
  /** the sea's extinction (1/m, rgb), as its own shader has it */
  uniform vec3 uSeaSigma;
  #if SEA_CASCADES > 0
  uniform sampler2DShadow tShadow;
  uniform mat4 uShadowM[SEA_CASCADES];
  uniform vec4 uShadowC[SEA_CASCADES];
  /** x: how much of a shadow shows (0: none asked for), y: the depth offset */
  uniform vec2 uShadowK;
  /** the share of the sun that reaches the water at rel (from the eye): the city's own cascades (lighting/sunShadow.ts),
   *  as every lit surface reads them, four taps; one where the map's texels are no more than three pixels wide, whose own filter is soft enough there */
  float seaSun(vec3 rel) {
    float vd = -dot(rel, uCamWorld[2].xyz), s = 1.0;
    vec2 px = 1.0 / vec2(textureSize(tShadow, 0));
    for (int i = SEA_CASCADES - 1; i >= 0; i--) {
      vec4 cs = uShadowC[i];
      if (vd < cs.x || vd >= cs.y) continue;
      vec4 q = uShadowM[i] * vec4(uCamPos + rel, 1.0);
      vec3 h = q.xyz / q.w + vec3(0.0, 0.0, uShadowK.y * max(cs.w, 0.02) * 2.0);
      float v;
      if (cs.w > 3.0 * uPx * vd) v = 0.25 * (textureLod(tShadow, h + vec3(px * vec2(0.8, 0.4), 0.0), 0.0) + textureLod(tShadow, h + vec3(px * vec2(-0.4, 0.8), 0.0), 0.0)
        + textureLod(tShadow, h + vec3(px * vec2(-0.8, -0.4), 0.0), 0.0) + textureLod(tShadow, h + vec3(px * vec2(0.4, -0.8), 0.0), 0.0));
      else v = textureLod(tShadow, h, 0.0);
      s = mix(v, s, smoothstep(cs.z, cs.y, vd));
    }
    return s;
  }
  /** the water's own light (premultiplied by a) in the city's shadow: no glitter (nothing brighter than the sky by the
   *  horizon), less light scattered from inside and off the foam; its mirror, which is the sky's, stays */
  vec3 seaShade(vec3 col, float a, vec3 dir, vec3 rel) {
    if (uShadowK.x <= 0.0) return col;
    float dark = (1.0 - seaSun(rel)) * uShadowK.x;
    if (dark <= 0.0) return col;
    float m = clamp((0.02 + 0.98 * pow(1.0 - max(-dir.y, 0.0), 4.0)) / max(a, 0.02), 0.0, 1.0);
    return mix(col, min(col, uFogColor * a) * mix(0.52, 0.96, m), dark);
  }
  #endif
  /** what the game has behind the water at this pixel: here is its colour, z its depth, rel the way to it, tSea the way to
   *  sea level. Seen through ripples it swims: the tap moves by the surface's slope and the depth, never above the water,
   *  and near the frame's edge less and less, where there is nothing to fetch. ax: the surface at this pixel (tAux) */
  vec3 seaBack(vec3 here, float z, vec3 rel, vec3 dir, float tSea, vec4 ax) {
    if (z >= 1.0) return vec3(0.0);
    float d = uLevel - uCamPos.y - rel.y;
    if (d <= 0.0) return here;
    if (uBed.y > 0.0 && uBed.z > 0.5) {
      if (ax.a > 0.05) {
        // (a slope of 256 steps: less than one of them either way at random, or the sand under the ripples is drawn in contour lines)
        vec2 g = fract(52.9829189 * fract(vec2(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)), dot(gl_FragCoord.yx + 41.0, vec2(0.06711056, 0.00583715))))) - 0.5;
        vec3 q = rel;
        q.xz -= (ax.xy / ax.a * 2.0 - 1.0 + g / 127.5) * (uBed.y * min(d, 2.0) * clamp(d * 4.0, 0.0, 1.0));
        vec4 h = uProj * vec4(transpose(mat3(uCamWorld)) * q, 1.0);
        vec2 e = min(vUv, 1.0 - vUv), o = (h.xy / h.w * 0.5 + 0.5 - vUv) * clamp(12.0 * min(e.x, e.y), 0.0, 1.0);
        o *= min(1.0, 0.03 / max(length(o), 1e-5));
        vec2 p = vUv + o;
        float zp = texture2D(tDepth, p).r;
        vec4 v = uProjInv * vec4(p * 2.0 - 1.0, zp * 2.0 - 1.0, 1.0);
        float dp = uLevel - uCamPos.y - (uCamWorld * vec4(v.xyz / v.w, 0.0)).y;
        // (nor is what floats and stands dry seen through the water beside it, however low it rides: a jet ski's black edge lay round her in
        // rags, 23 Dec 2026)
        vec4 c = texture2D(tColor, p);
        vec3 P = rel;
        if (zp < 1.0 && dp > 0.03 && abs(c.a - ${FLOAT_ABOVE.toFixed(3)}) > 0.03) {
          here = c.rgb; d = dp;
          P = mix(rel, (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz, 0.15);
        }
        #if GOD_STEPS > 0 && SURF > 1
        // (none where the waves break and the sheet runs up the sand: Kobina, 22 Dec 2026. Nor under foam. Its place less bent than the
        // sand's: bent by every ripple, the net was torn to scribbles. And looked along, through more ripples than one, its lines run into one
        // another: on the front of a swell it lay like cracked glass, 24 Dec 2026)
        if (uNet.w > 0.0) here *= lightIn(P, d, 1.0, length(P) * uPx / max(-dir.y, 0.1), uNet.y * smoothstep(1.0, 2.4, d) * smoothstep(0.06, 0.38, -dir.y) * ax.a, SHADED(c.a), false, true);
        #endif
      }
    }
    // (down from the sun, then along the bent ray to the eye: gpuocean's own two ways, ocean.wgsl pathLen. Wet ground is darker
    // than dry, and some of the day stays above the water: it was lit up by uGain here, a bed brighter than the beach beside it
    // under water of one pale mint, 23 Dec 2026. host.ts BED_PALE is this bed in the sea's own units)
    return here * mix(1.0, 0.86, smoothstep(0.02, 0.5, d)) * exp(-uSeaSigma * (d * (1.0 / sqrt(1.0 - (1.0 - dir.y * dir.y) * 0.5655) + 1.4)));
  }
  #if ENV_STEPS > 0 && SURF > 1
  /** the game's own sky in the water, where the mirrored ray (R in view space) looks at a piece of it that is on screen: its
   *  clouds, its glow, at night its moon. Off screen gpuocean's gradient stays, and it goes over to that softly */
  vec3 skyIn(vec3 col, float cov, vec3 R, float F) {
    if (uBed.w < 0.5 || R.z > -0.05) return col;
    vec4 q = uProj * vec4(R * 1000.0, 1.0);
    vec2 uv = q.xy / q.w * 0.5 + 0.5, e = smoothstep(0.0, 0.12, uv) * smoothstep(0.0, 0.12, 1.0 - uv);
    if (e.x * e.y <= 0.0 || texture2D(tDepth, uv).r < 1.0) return col;
    vec3 s = min(texture2D(tColor, uv).rgb, uFogColor * 1.6);
    return mix(col, s * cov, clamp(F / max(cov, 0.02), 0.0, 1.0) * e.x * e.y);
  }
  #endif
  #endif
`;
