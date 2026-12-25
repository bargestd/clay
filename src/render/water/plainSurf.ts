// The surf of Low and Medium (Quality.surf 1): the plain sheet (plainSea.ts) with the same waves, bed and tide as High and
// Ultra, drawn in its own pixels. The sheet stays flat: a wave is its slope, its colour and its foam, the wash a thin film
// that runs up the sand. What it reads is made in Rust (wasm/accra-sea swell.rs, class PlainSurf): the table of what the bed
// does to a wave, the waves on their way in, the map of places near the camera, and a tile of the wind's own small waves
// (plainwind.rs). The maths is ../gpuocean/surf.wgsl's, less what a flat sheet cannot show. Under it the ground is the
// terrain's own (SEA_BED), seen through the shallows, so the sheet lets its colour through as clear water does: red goes
// first, which is what makes pale sand turquoise.
import { RAIN_RINGS_GLSL } from './rainRings';
import * as THREE from 'three';
import type { CoastGrid } from '../../gen/terrainSampler';
import { COAST_FIELD_GLSL } from '../terrain';
import { PlainSurfKernel, initSea, seaMemory } from '../gpuocean/sea';
import { SWELL } from './swell';
import { BEACH_GLSL, BEACH_NEAR, BEACH_REACH } from './beachGlsl';
import { BED_GLSL } from './bedGlsl';
import { BED, bedVectors, ownBedVectors, type Beach } from './beach';

/** the sheet lies this much over the sea's level (m), so that the wash can run up the sand on it; its pixels end where the
 *  water does */
export const PLAIN_LIFT = 0.36;
const WAVES = 20, CELL = 8;

type Shared = { uCoast: { value: THREE.Texture | null }; uCoastR: { value: THREE.Vector4 }; uCoastB: { value: THREE.Vector4 }; uCoastBand: { value: THREE.Vector4[] }; uCoastW: { value: THREE.Vector4 } };

export const PLAIN_SURF_PARS = /* glsl */ `
  ${COAST_FIELD_GLSL}
  ${BEACH_GLSL}
  ${BED_GLSL}
  uniform sampler2D uSurfTab, uShoreMap, uNear, uFoamTile, uRipTile, uLookCol, uLookIs;
  uniform vec4 uShoreWin, uNearR, uSurfNow, uTabN, uWindNow;
  uniform vec2 uDrift;
  // (uWindNow: the way the wind blows, east and north; the metres its waves have run; how hard, 1 at 4.5 m/s)
  uniform vec4 uWaves[${WAVES}];
  // how far off the shore (m, more than 0 at sea): by the coast's own field, 1e4 where it has none
  float coastAt(vec2 p) {
    vec2 a = coastAtlas(vec2(p.x - uCoastR.x, uCoastR.y - p.y) * uCoastR.z);
    return a.x < 0.0 ? 1e4 : -texture(uCoast, a / vec2(textureSize(uCoast, 0))).x;
  }
  // the same without the steps: a card mixes a texture's four texels by 256ths, which over the field's cells is some six centimetres at a time. Everything
  // the wash does within a stride hung on those: its front and its end stood in them as a staircase of straight bands (25 Dec 2026)
  float coastFine(vec2 p) {
    vec2 a = coastAtlas(vec2(p.x - uCoastR.x, uCoastR.y - p.y) * uCoastR.z) - 0.5, f = fract(a);
    ivec2 i = ivec2(floor(a));
    return -mix(mix(texelFetch(uCoast, i, 0).x, texelFetch(uCoast, i + ivec2(1, 0), 0).x, f.x), mix(texelFetch(uCoast, i + ivec2(0, 1), 0).x, texelFetch(uCoast, i + ivec2(1, 1), 0).x, f.x), f.y);
  }
  // and the water's depth at mean tide with it, both from the coarse map
  vec2 farAt(vec2 p) {
    vec2 uv = vec2(p.x - uNearR.x, uNearR.y - p.y) * uNearR.zw;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return vec2(2000.0, 60.0);
    vec2 n = texture(uNear, uv).rg;
    return vec2(n.y * 512.0 + 2.0, n.x * n.x * 64.0);
  }
  // how much of a place s m off the shore is the coarse map's: from ${BEACH_NEAR} m out the field's goes over into it, as the ground under it does (terrain.ts
  // coastModel). From the one to the other at once the water changed its depth and its waves along a ruled line, 23 Dec 2026
  float farIs(float s) { return smoothstep(${BEACH_NEAR.toFixed(1)}, ${(BEACH_REACH - 2).toFixed(1)}, s); }
  // the two together: how far off, how deep, and how far off by the coarse map alone (from ${BEACH_NEAR} m out)
  vec3 seaAt(vec2 p) {
    float s = coastAt(p);
    if (s < ${BEACH_NEAR.toFixed(1)} && s > -58.0) return vec3(s, min(0.06 * s, 0.0), 0.0);
    vec2 f = farAt(p);
    return vec3(s > 0.0 && s < ${(BEACH_REACH - 2).toFixed(1)} ? mix(s, f.x, farIs(s)) : f.x, f.y, f.x);
  }
  // (the table begins 12 m up the beach from the mean waterline: at high water the sea stands there. ../gpuocean/surf.wgsl T_IN)
  float surfX(float s) { return sqrt(clamp(s + 12.0, 0.0, uTabN.w) / uTabN.w); }
  // (a wave's clock between two of them: gpuocean/surf.wgsl surfStage)
  float surfStage(float a, float b, float f) { return (a > 4.5 && b < -1.0) || (a < -1.0 && b > 4.5) ? (f > 0.5 ? b : a) : mix(a, b, f); }
  vec4 surfTap(float at, float y) {
    float x = at * (uTabN.x - 1.0) + 0.5;
    vec2 size = vec2(uTabN.x, uTabN.y * uTabN.z);
    vec4 w = texture(uSurfTab, vec2(x, y) / size);
    if (w.g > 0.01) {
      vec2 c = floor(vec2(x, y) - 0.5), f = vec2(x, y) - 0.5 - c;
      ivec2 p = ivec2(c), e = ivec2(size) - 1;
      float z00 = texelFetch(uSurfTab, clamp(p, ivec2(0), e), 0).b, z10 = texelFetch(uSurfTab, clamp(p + ivec2(1, 0), ivec2(0), e), 0).b;
      float z01 = texelFetch(uSurfTab, clamp(p + ivec2(0, 1), ivec2(0), e), 0).b, z11 = texelFetch(uSurfTab, clamp(p + ivec2(1, 1), ivec2(0), e), 0).b;
      w.b = surfStage(surfStage(z00, z10, f.x), surfStage(z01, z11, f.x), f.y);
    }
    return w;
  }
  vec4 surfRow(float at, float row, float bar, float own) {
    float k = own > 0.5 ? 2.0 : 0.0;
    vec4 b = surfTap(at, (k + 1.0) * uTabN.y + row + 0.5);
    if (bar > 0.98) return b;
    vec4 a = surfTap(at, k * uTabN.y + row + 0.5), w = mix(a, b, bar);
    w.b = surfStage(a.b, b.b, bar);
    return w;
  }
  // (when a wave is there, in two halves and mixed here: gpuocean/surf.wgsl surfWayTap)
  vec4 surfWayTap(float at, float k) {
    float x = clamp(at, 0.0, 1.0) * (uTabN.x - 1.0), i = min(floor(x), uTabN.x - 2.0);
    ivec2 p = ivec2(int(i), int(k * uTabN.y + uTabN.y - 2.0));
    vec4 a = texelFetch(uSurfTab, p, 0), b = texelFetch(uSurfTab, p + ivec2(1, 0), 0);
    return mix(vec4(a.r + a.a, a.gb, 0.0), vec4(b.r + b.a, b.gb, 0.0), x - i);
  }
  vec4 surfWay(float at, float bar, float own) {
    float k = own > 0.5 ? 2.0 : 0.0;
    vec4 b = surfWayTap(at, k + 1.0);
    return bar > 0.98 ? b : mix(surfWayTap(at, k), b, bar);
  }
  // (how far off the mean waterline a wave is that has so many seconds to go to the water's edge; past that a metre a second: surf.wgsl surfComes)
  float surfComesTap(float to, float k) {
    float x = clamp(to / 64.0, 0.0, 1.0) * (uTabN.x - 1.0), i = min(floor(x), uTabN.x - 2.0);
    ivec2 p = ivec2(int(i), int(k * uTabN.y + uTabN.y - 1.0));
    return mix(texelFetch(uSurfTab, p, 0).r, texelFetch(uSurfTab, p + ivec2(1, 0), 0).r, x - i);
  }
  float surfComes(float to, float bar, float own) {
    float k = own > 0.5 ? 2.0 : 0.0, b = surfComesTap(to, k + 1.0);
    return (bar > 0.98 ? b : mix(surfComesTap(to, k), b, bar)) + min(to, 0.0);
  }
  vec4 surfWave(float h0, float s, float bar, float own) { return surfRow(surfX(s), clamp(h0 / 2.25, 0.0, 1.0) * (uTabN.y - 3.0), bar, own); }
  // (the stretches a wave comes in, each at an angle of its own: surf.wgsl surfPiece. x: how old the wave is at a place, less what it is late by
  // there; y: how high it was in deep water)
  uint surfMixed(uint x) { x ^= x >> 16; x *= 0x21f0aaadu; x ^= x >> 15; x *= 0x735a2d97u; return x ^ (x >> 15); }
  vec2 surfPiece(vec4 w, vec2 p, float sway) {
    uint key = floatBitsToUint(w.z);
    float at = (0.9659 * p.x + 0.2588 * p.y) / 84.0 + float(surfMixed(key) & 4095u) / 4096.0, j = floor(at), f = at - j;
    uint h = surfMixed(key ^ (uint(int(j)) * 0x9e3779b1u));
    vec4 a = vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0;
    float wide = mix(0.2, 0.41, a.x), e = (f - mix(wide + 0.06, 0.94 - wide, a.y)) / wide, m = min(abs(e), 1.0);
    float top = a.z < 0.14 ? 0.14 : mix(0.72, 1.14, (a.z - 0.14) / 0.86), lean = mix(0.9, 2.0, a.w) * ((w.z >= 0.5) != (a.w < 0.16) ? -1.0 : 1.0);
    float late = smoothstep(0.0, 0.1, min(f, 1.0 - f)) * (lean * clamp(e, -1.25, 1.25) - 0.35 * (1.0 - m * m));
    m = min(abs(e + sway / (84.0 * wide)), 1.0);
    return vec2(w.x - late * uSurfNow.z / 6.0, w.y * (0.14 + (top - 0.14) * (1.0 - smoothstep(0.3, 1.0, m))) * mix(0.25, 1.0, smoothstep(0.02, 0.13, min(f, 1.0 - f))));
  }
  // how much of a wave is broken. (Its third number between -3 and 0 is no moment of any wave: the table goes over there from one that never breaks to one
  // that does. Read as it stands, white stood upright in the green by itself, a stroke at the end of every stretch, 23 Dec 2026)
  float surfBroken(vec4 w) {
    float now = max(w.y, smoothstep(0.02, 0.15, w.y) * smoothstep(0.0, 0.35, w.z) * (1.0 - smoothstep(3.0, 5.0, w.z)));
    return now * (1.0 - smoothstep(-3.0, -2.0, w.z) * (1.0 - smoothstep(-0.15, 0.1, w.z))) * (w.z < -1.0 ? smoothstep(0.3, 0.8, w.y) : 1.0);
  }
  float sech2(float x) { float e = exp(min(abs(x), 16.0)), c = 2.0 / (e + 1.0 / e); return c * c; }
  // The wind's waves (23 Dec 2026: two tiles of them laid plainly lay in rows from the air and wove like cloth). One tile, made in Rust
  // (plainwind.rs: red and green the slope down the wind and across it, blue the wind's patches, alpha the slope squared), is laid in six-sided
  // cells fixed to the map, each with a piece of it from somewhere else, turned a little and running at a pace of its own, as the High sea's is
  // (../gpuocean/froth.wgsl): no row of it is ever there twice
  uint ripHash(ivec2 c) {
    uint h = (uint(c.x) * 0x27d4eb2du) ^ (uint(c.y) * 0x165667b1u + 0x9e3779b9u);
    h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u;
    return h ^ (h >> 15);
  }
  // one cell's piece, o metres east and north of the eye (by way of the eye: on the map a place is known to a millimetre, which close to it shows):
  // the slope east, the slope north, the patches, the slope squared
  vec4 ripCell(ivec2 c, vec2 o, float side, float lod, float go) {
    uint h = ripHash(c);
    vec4 r = vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0;
    vec2 d = vec2(cameraPosition.x, -cameraPosition.z) - vec2(float(c.x) + 0.5 * float(c.y), 0.8660254 * float(c.y)) * (0.6 * side) + o;
    vec2 u = normalize(uWindNow.xy + vec2(-uWindNow.y, uWindNow.x) * (0.6 * r.z - 0.3));
    vec4 t = textureLod(uRipTile, vec2(dot(d, u) - go * (0.8 + 0.4 * r.w), u.x * d.y - u.y * d.x) / side + r.xy, lod);
    vec2 s = t.rg * 6.0 - 3.0;
    return vec4(u.x * s.x - u.y * s.y, u.y * s.x + u.x * s.y, t.b, t.a * 9.0);
  }
  // the six-sided cell a place lies in (q: the place, in cells) and the next one to it: how much that one has to say there, nothing in a cell's middle
  // and half of it on the border
  float ripShare(vec2 q, out ivec2 one, out ivec2 two) {
    vec2 sk = vec2(q.x - 0.57735027 * q.y, 1.15470054 * q.y), b = floor(sk), f = sk - b;
    int up = f.x + f.y > 1.0 ? 1 : 0;
    float g = 2.0 * float(up) - 1.0;
    vec3 v = vec3((f.x + f.y - 1.0) * g, float(up) - f.y * g, float(up) - f.x * g);
    // (the two nearest of the three corners)
    ivec2 c = ivec2(b), t;
    one = c + up; two = c + ivec2(up, 1 - up);
    if (v.y > v.x) { v.xy = v.yx; t = one; one = two; two = t; }
    if (v.z > v.y) { v.yz = v.zy; two = c + ivec2(1 - up, up); }
    if (v.y > v.x) { v.xy = v.yx; t = one; one = two; two = t; }
    vec2 x = v.xy - v.z;
    float w = clamp(4.0 * x.y / max(x.x + x.y, 1e-5) - 1.0, 0.0, 1.0);
    return 0.5 * w * w * (2.0 - w);
  }
  // the waves of one size (side: the tile's, m; px: the pixel's; go: how far they have run): their slope east and north, the wind's patches, and
  // how much of the slope squared is too fine for the pixel and is the roughness's to show. Gone before they are down to two pixels, and then
  // nothing is read. One read in the middle of a cell, a second towards its edge (the two put together as waves are, by the root of the sum of
  // the squares: blended as colours are they went calm along every edge)
  vec4 ripSheet(vec2 o, float side, float px, float go) {
    float lod = log2(max(px * 256.0 / side, 1.0));
    if (lod > 4.7) return vec4(0.0, 0.0, 0.5, 1.0);
    ivec2 one, two;
    float e = ripShare((vec2(cameraPosition.x, -cameraPosition.z) + o) / (0.6 * side), one, two);
    vec2 k = normalize(vec2(1.0 - e, e));
    vec4 a = ripCell(one, o, side, lod, go);
    vec2 s = a.xy * k.x;
    float lost = max(a.w - dot(a.xy, a.xy), 0.0) * k.x * k.x, gust = a.z;
    if (k.y > 0.0) {
      vec4 n = ripCell(two, o, side, lod, go);
      s += n.xy * k.y; lost += max(n.w - dot(n.xy, n.xy), 0.0) * k.y * k.y; gust = mix(a.z, n.z, e);
    }
    float on = 1.0 - smoothstep(2.6, 4.7, lod);
    return vec4(s * on, mix(0.5, gust, on), mix(1.0, lost * min(2.0 * lod, 1.0), on * on));
  }
  // The photograph of foam, laid the same way (23 Dec 2026: laid plainly, one star in it stood in rows down the beach): cells of a few strides, each with
  // its own piece of it, turned any way and a little larger or smaller, about its middle line: the star, a mark printed in one corner, comes into no
  // cell. o: from the eye, as above; px: the pixel's length there
  float foamCell(ivec2 c, vec2 o, float px) {
    uint h = ripHash(c + 5113);
    vec4 r = vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0;
    float side = mix(4.2, 6.8, r.z);
    vec2 u = normalize(r.xy - 0.4985), d = vec2(cameraPosition.x, -cameraPosition.z) + uDrift - vec2(float(c.x) + 0.5 * float(c.y), 0.8660254 * float(c.y)) * 2.4 + o;
    return textureLod(uFoamTile, vec2(dot(d, u), u.x * d.y - u.y * d.x) / side + vec2(r.w, 0.5), log2(max(px * 1024.0 / side, 1.0))).r;
  }
  float foamAt(vec2 o, float px) {
    ivec2 one, two;
    float e = ripShare((vec2(cameraPosition.x, -cameraPosition.z) + uDrift + o) / 2.4, one, two), f = foamCell(one, o, px);
    if (e > 0.0) { vec2 k = normalize(vec2(1.0 - e, e)); f = 0.635 + (f - 0.635) * k.x + (foamCell(two, o, px) - 0.635) * k.y; }
    return f;
  }
  // The sun in them (23 Dec 2026: it lay on the sheet as round white blobs, and near the eye as smears). Where the waves are finer than a pixel its
  // mirror is not one soft shine but a few of them at a time that catch it: cells of the water, each dark nearly always, with a flash now and then,
  // 1 on the mean. l: how wide a cell is (its log2, m); k: how wide one is straight below the eye, one number for the whole picture, by which it is
  // drawn out away from the eye; bend: its borders by the slopes there, or they were squares
  // (x how hard it rains, y how overcast it is, z the clock)
  uniform vec3 uRainOn;
  ${RAIN_RINGS_GLSL}
  float sunFlash(vec2 q, float l, float k, vec2 bend, float time) {
    vec2 c = floor(q / vec2(exp2(l + clamp(floor(l - k + 0.5), 0.0, 7.0)), exp2(l)) + bend);
    uint h = ripHash(ivec2(c) + ivec2(int(l) * 7919, 0));
    float u = abs(2.0 * fract(float(h & 65535u) / 65536.0 + time * (0.5 + 0.7 * float((h >> 16) & 255u) / 255.0)) - 1.0);
    u *= u; u *= u; u *= u; u *= u;
    return 17.0 * u;
  }
  // cells some three pixels wide that lie towards the eye (v), in steps, so that they stay where they are in the water; an even sheen where many of
  // them share a pixel. wide, area: the pixel's on the water; down: how near it is to the picture's middle (a cosine)
  float sunTwinkle(vec2 p, vec3 v, float wide, float area, float down, vec2 bend, float time) {
    float turn = floor(atan(v.z, v.x + 1e-6) * 10.185916 + 0.5) / 10.185916, co = cos(turn), si = sin(turn), up = max(v.y, 0.003);
    vec2 q = vec2(p.x * co - p.y * si, p.x * si + p.y * co);
    float k = log2(max(3.714 * up * sqrt(area * up / (down * down * down)), 1e-6)), l = log2(max(2.6 * wide, 1e-4)), l0 = floor(l);
    return mix(1.0, mix(sunFlash(q, l0, k, bend, time), sunFlash(q, l0 + 1.0, k, bend, time), l - l0), 1.0 / sqrt(1.0 + 2.0 * wide * wide / up));
  }
  // and the same with the moments its lip is on the way down in it
  float surfOver(vec4 w) { float b = surfBroken(w); return w.z > -1.5 ? max(b, smoothstep(0.02, 0.5, w.w + b) * (1.0 - smoothstep(0.8, 2.4, w.z))) : b; }
  // how white a wave is y of its heights before its crest (0: on it and behind it), st seconds after it broke. Where it crashes none is seen till its lip is
  // down (fall s): the white is born at its foot, climbs to the crest within the second; where it spills it comes over the crest and down
  float surfWhite(float y, float st, float lip, float fall, float foot) {
    float since = st - fall, up = mix(0.9, 1.5, lip) * (1.0 - smoothstep(0.0, 0.55, since)) - 0.9 * smoothstep(0.3, 0.75, since);
    return mix(smoothstep(-0.4, 0.2, st) * (1.0 - smoothstep(-0.2, 0.15, y - 1.1 * foot * smoothstep(-0.4, 0.9, st))), smoothstep(-0.02, 0.12, since) * smoothstep(up - 0.15, up + 0.35, y), smoothstep(0.15, 0.4, lip));
  }
  // what a wave left s m off the shore, where it was broken, age seconds ago: thick for a second or two, then torn open; a wave a hand high leaves no thick
  // white (thicker than its own front, it began behind the crest in a ruled line). h0: how high it was out at sea
  float surfLeft(float h0, float age, float s, float bar, float own) {
    vec4 w = surfWave(h0, s, bar, own);
    float here = smoothstep(0.02, 0.95, w.y) * smoothstep(0.1, 0.35, h0);
    // (none before its lip was down: it lay behind the crest from the moment that went by, and ended along it in a ruled line)
    here *= mix(1.0, smoothstep(-0.1, 0.5, w.z + age - smoothstep(0.15, 0.4, w.w) * (0.58 * sqrt(max(w.x, 0.06)) + 0.4)), smoothstep(-1.5, 0.0, w.z));
    return here * (0.45 * smoothstep(0.12, 0.5, w.x) * exp(-age / 2.8) + 0.5 * exp(-age / mix(3.0, 13.0, here)));
  }
  // What tears the white water (23 Dec 2026: it ended in lines ruled across it, and in a step where two stretches of a wave meet): the wind's tile again,
  // 34 m a side, in cells of nine metres, each turned any way. Three noises, each 0 in its middle and 1 its usual step: the slope down the tile's
  // wind (x), the slope across it (y: the one whose strokes lie no one way), its patches, a few strides wide (z)
  vec3 tearCell(ivec2 c, vec2 p, float lod) {
    uint h = ripHash(c + 2311);
    vec4 r = vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0;
    vec2 u = normalize(r.xy - 0.4985), d = p - vec2(float(c.x) + 0.5 * float(c.y), 0.8660254 * float(c.y)) * 9.0;
    vec3 t = textureLod(uRipTile, vec2(dot(d, u), u.x * d.y - u.y * d.x) / 34.0 + r.zw, lod).rgb;
    return vec3((t.rg * 2.0 - 1.0) * vec2(4.2, 6.8), (t.b - 0.5) * 4.7);
  }
  vec3 tearAt(vec2 p, float lod) {
    ivec2 one, two;
    float e = ripShare(p / 9.0, one, two);
    vec3 t = tearCell(one, p, lod);
    if (e > 0.0) { vec2 k = normalize(vec2(1.0 - e, e)); t = t * k.x + tearCell(two, p, lod) * k.y; }
    return t;
  }
  // how high the water stands (x), its slope out to sea (y), how much of it is foam (z), how far up the sand the wash is (w). place: what the
  // map of places says here; px: the pixel's size (m)
  vec4 surfAt(vec2 p, vec4 place, float s, float d, float px) {
    if (s > min(420.0, uWaves[6].w) || uSurfNow.y <= 0.0) return vec4(0.0);
    float rip = max(1.0 - place.r * 2.0, 0.0), sT = s + uSurfNow.x / 0.06;
    place.r = max(place.r * 2.0 - 1.0, 0.0);
    float on = uSurfNow.y * (1.0 - smoothstep(min(300.0, 0.6 * uWaves[6].w), min(420.0, uWaves[6].w), s)), T = uSurfNow.z, own = place.a;
    vec4 way = surfWay(surfX(s), place.r, own);
    float c = way.z, late = way.x + (place.b * 2.0 - 1.0) * 3.0 + p.x * uWaves[0].w - p.y * uWaves[1].w + uWaves[2].w;
    // (its patches take a stretch's end from a little farther along: it lies crooked)
    vec3 tear = vec3(0.0); float sway = 0.0;
    if (sT >= 0.5) {
      tear = tearAt(p + uDrift, max(log2(px * 7.53), 2.0));
      sway = smoothstep(0.5, 6.0, sT) * 2.2 * tear.z;
    }
    int n = int(uSurfNow.w), i = clamp(int(floor((late - uWaves[0].x) / T)), 0, n - 2);
    vec2 q = surfPiece(uWaves[i], p, sway), w = surfPiece(uWaves[i + 1], p, sway);
    if (q.x >= late && i > 0) { i--; w = q; q = surfPiece(uWaves[i], p, sway); }
    else if (w.x < late && i < n - 2) { i++; q = w; w = surfPiece(uWaves[i + 1], p, sway); }
    vec2 old = surfPiece(uWaves[min(i + 2, n - 1)], p, sway);   // (the one before that)
    float ap = max(w.x - late, 0.0), aq = max(late - q.x, 0.0), share = place.g * 2.0 * on;
    float hp0 = w.y * share, hq0 = q.y * share;
    if (sT < 0.5) {
      // the wash: the last two waves gone by, running up the sand and back, from the tide's own waterline (the way there from its last
      // metre: a metre a second). wasm/accra-sea swell.rs wash() has the same sum, for whoever stands in it
      vec2 t = clamp(vec2(ap, old.x - late) / min(8.5, T), 0.0, 1.0);
      vec2 film = (2.2 + 3.4 * sqrt(max(vec2(hp0, old.y * share), 0.0))) * 4.0 * t * (1.0 - t);
      return vec4(0.0, 0.0, 0.0, max(film.x, film.y));
    }
    // (nor is a wave as high from one few strides to the next: it breaks here and not there, and towards the ends of a stretch in tatters)
    float low = 1.0 - 0.34 * clamp(0.5 + 0.22 * tear.z + 0.12 * tear.y, 0.0, 1.0), hr0 = old.y * share * low;
    hp0 *= low; hq0 *= low;
    float xp = ap * c, xq = aq * c, wet = smoothstep(-0.5, 2.0, sT), by = 1.0 - smoothstep(20.0, 30.0, sT);
    // (by the shore by where the two crests are: by the time and the speed here, which is next to nothing at the water's edge, the last metres all stood
    // as near to the crest and went white at once: surf.wgsl surfOf, 24 Dec 2026)
    if (by > 0.0) {
      float to = surfWay(0.0, place.r, own).x + late - way.x;
      xp = mix(xp, max(s - surfComes(to - w.x, place.r, own), 0.0), by);
      xq = mix(xq, max(surfComes(to - q.x, place.r, own) - s, 0.0), by);
    }
    vec4 P = surfWave(hp0, s - xp, place.r, own), Q = surfWave(hq0, s + xq, place.r, own);
    P.x *= wet; Q.x *= wet;
    float e = max(d, 0.15), far = 4.6 / max(c * T, 4.0), Bq = surfBroken(Q);
    float kp = clamp(sqrt(0.75 * P.x / (e * e * e)), far, 1.6), kb = clamp(sqrt(0.75 * Q.x / (e * e * e)), far, 1.6);
    // the front of the one that comes (surf.wgsl surfFront): steep under its crest, out to the flat water in one curve; broken, a heap
    float hq = max(Q.x, 0.12), hp = max(P.x, 0.12), fall = 0.58 * sqrt(max(Q.x, 0.06)), rears = smoothstep(-2.6, 0.1, Q.z) * (1.0 - smoothstep(3.0, 5.5, Q.z));
    float wide = mix(1.15 / kb, max(Q.x, 0.08) * mix(0.9, 0.52, smoothstep(0.1, 0.5, Q.w)), rears), t = xq / wide, k = 1.0 + t * t;
    // (a heap from when its lip is down; broken since long ago, always)
    float heap = Bq * (Q.z < -2.0 ? 1.0 : smoothstep(0.95 * fall, 1.95 * fall, Q.z)), toe = hq * (Q.z < -2.0 ? 2.35 : mix(1.9, 2.4, smoothstep(0.0, 3.5, Q.z - fall)));
    // (its foot in lobes, out farther here than there)
    toe *= clamp(1.0 + 0.2 * (min(abs(tear.x), 1.6) - 0.8) + 0.2 * tear.z, 0.65, 1.5);
    float v = min(xq / toe, 1.0), r = sqrt(max(1.0 - v * v, 0.0));
    float a = P.x * sech2(kp * xp), b = Q.x * mix(1.0 / (k * sqrt(k)), pow(r, 1.6), heap);
    // (d/ds of the two: the wave gone by lies nearer the shore, the one to come farther out. Level again past the heap's foot: the flat water before it
    // was shaded as its wall. tanh of no more than 16: past 88 some drivers' is not a number)
    float rise = -2.0 * kp * a * tanh(min(kp * xp, 16.0)) + Q.x * mix(3.0 * t / (k * k * sqrt(k) * wide), 1.6 * v / (toe * pow(max(r, 0.2), 0.4)) * (1.0 - smoothstep(0.92, 1.05, xq / toe)), heap);
    float foam = surfLeft(hp0, ap, s, place.r, own), ph = ap / max(ap + aq, 1e-3);
    // (and what the one before it left, gone by the time the next crest is here and it is out of the sums: it ended along that crest, in a ruled line)
    if (hr0 > 0.1 && ph < 1.0) foam = max(foam, surfLeft(hr0, max(old.x - late, ap), s, place.r, own) * (1.0 - smoothstep(0.45, 1.0, ph)));
    // (how much of it, by its slider, to twice as much: thin foam comes to twice, thick foam to the whole and no more. Over the whole, what tears it below cut
    // clean holes in the thickest, 23 Dec 2026)
    foam *= (uWaves[3].w - max(uWaves[3].w - 1.0, 0.0) * foam) * (1.0 - 0.8 * rip);
    // its white water (fray: here a little sooner, there a little later; thin: a wave a hand high breaks thin and full of holes, as solid as a big one's its
    // white lay by the sand like cut paper)
    float fray = 0.14 * tear.y;
    vec2 thin = mix(vec2(0.62), vec2(1.0), smoothstep(0.12, 0.5, vec2(Q.x, P.x)));
    float front = surfOver(Q) * (1.0 - smoothstep(0.82, 1.1, xq / toe + 0.05 * tear.y)) * thin.x;
    if (front > 0.0 && Q.z > -2.0) front *= surfWhite(xq / hq + 0.08 * tear.y, Q.z + fray, Q.w, fall, toe / hq);
    float back = surfOver(P) * thin.y;
    if (back > 0.0 && P.z > -2.0) {
      float down = 0.58 * sqrt(max(P.x, 0.06)), gone = P.z + fray - smoothstep(0.15, 0.4, P.w) * (down + 0.4);
      back *= surfWhite(0.0, P.z + fray, P.w, down, 1.9) * (1.0 - smoothstep(0.3, 1.0, xp / (hp * min(max(4.8 + 1.2 * tear.y + 1.6 * tear.z, 1.0), (0.4 + 3.0 * max(gone, 0.0)) * clamp(1.0 + 0.3 * tear.y, 0.4, 1.7)))));
    } else if (back > 0.0) back *= 1.0 - smoothstep(0.3, 1.0, xp / (hp * max(4.8 + 1.2 * tear.y + 1.6 * tear.z, 1.0)));
    foam = max(foam, max(front, back));
    foam = clamp(foam + 1.27 * foam * (1.0 - foam) * tear.y, 0.0, 1.0);
    // (down to the wash's own share of foam where the sheet runs out on the sand: it ended there at one line, in the coast field's steps)
    return vec4(a + b, rise, foam * smoothstep(0.0, 0.25, on) * mix(0.28, 1.0, smoothstep(0.5, 6.0, sT)), 1e3);
  }`;

/** the sheet's own colour, slope and cover, in place of one flat navy (after color_fragment) */
export const PLAIN_SURF_COLOUR = /* glsl */ `
  // the pixel on the water: how long it is, its size, and the one number a picture laid there is read by (m)
  vec3 pxX = dFdx(vViewPosition), pxY = dFdy(vViewPosition);
  float pxL = sqrt(max(dot(pxX, pxX), dot(pxY, pxY))), pxA = length(cross(pxX, pxY)), px = max(sqrt(pxA), 0.4 * pxL);
  vec2 pN = vec2(vHazeW.x, -vHazeW.z), fromEye = (vec4(vViewPosition, 0.0) * viewMatrix).xz * vec2(-1.0, 1.0);
  vec3 sea = seaAt(pN);
  float tide = uSurfNow.x, s = sea.x, sT = s + tide / 0.06;
  // (the wash, and the first strides of the sea)
  if (sT > -9.0 && sT < 4.0) { s = coastFine(pN); sea.xy = vec2(s, min(0.06 * s, 0.0)); sT = s + tide / 0.06; }
  // the map of places, read once: for the beach's bed, and for the waves
  vec4 placeS = vec4(1.0, 0.5, 0.5, 0.0);
  if (uShoreWin.w > 0.5 && s < 420.0) {
    vec2 uv = vec2(pN.x - uShoreWin.x, uShoreWin.y - pN.y) * uShoreWin.z;
    float e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
    if (e > 0.004) {
      vec4 m = texture(uShoreMap, uv);
      if (s > 8.0 && s < ${BEACH_REACH.toFixed(1)}) gBeach = shoreIs(m, pN);
      placeS = mix(placeS, m, smoothstep(0.004, 0.06, e));
    }
  }
  float still = (s > 0.0 && s < ${(BEACH_REACH - 2).toFixed(1)} ? mix(beachDepth(s), sea.y, farIs(s)) : sea.y) + tide;
  vec4 sf = surfAt(pN, placeS, s, max(still, 0.05), px);
  // (dry sand past anything the front's unevenness below could reach: nothing more is read for it)
  if (still <= 0.0 && sT + sf.w < -0.6) discard;
  // the sea's waves are flat by where the wash begins, and come up from there: cut off at it, the wash ended along a ruled line (25 Dec 2026)
  sf.xy *= smoothstep(0.5, 2.5, sT);
  float dSea = still + sf.x;
  // the wash: a film to its front, which is a hand of foam, and holes in what it leaves
  // (its front as uneven as the ripples are: smooth, it showed the coast field's steps)
  bool afar = px > 0.43, vast = px > 4.2;
  vec4 fine = ripSheet(fromEye, afar ? 150.0 : 4.2, px, uWindNow.z * (afar ? 0.65 : 0.13));
  float uneven = 0.12 * fine.x + fine.z - 0.5, past = -sT - sf.w + uneven * 0.45, film = sT < 0.5 ? 1.0 - smoothstep(-0.25, 0.05, past) : 0.0;
  // (skin: the film, and gone over the first strides of the sea)
  float skin = sT < 0.5 ? film : 1.0 - smoothstep(0.5, 3.5, sT);
  dSea = max(dSea, skin * 0.05);
  if (dSea <= 0.0) discard;
  float distW = length(vHazeW - cameraPosition), foamK = sf.z;
  // (a hand wide here, a stride and more there, and in places none: as wide everywhere it was a line drawn with a pen from the air)
  // (the photograph of foam, that small, runs from 0.5 to 0.75. In tatters where the film meets the still water: it was cut off there by a ruler down the
  // whole beach, 23 Dec 2026)
  foamK = max(foamK, 0.25 * (sT < 0.5 ? film : skin * skin));
  if (film > 0.0 && past > -4.5 && sT + 1.3 * uneven < 0.05) {
    float hand = 0.6 * textureLod(uFoamTile, pN / 83.0, 5.0).r + 0.4 * textureLod(uFoamTile, pN.yx / 31.0 + 0.3, 5.0).r;
    foamK = max(foamK, film * (0.25 + 0.25 * smoothstep(0.55, 0.7, hand) * smoothstep(-mix(1.0, 4.5, smoothstep(0.6, 0.72, hand)), -0.2, past) * (1.0 - smoothstep(-0.25, 0.05, sT + 1.3 * uneven))));
  }
  // the way down through it and the sun's to the bottom
  vec3 eyeW = normalize(cameraPosition - vHazeW);
  float path = dSea * (1.0 / sqrt(1.0 - (1.0 - eyeW.y * eyeW.y) * 0.5625) + 1.4);
  // the water look drawn here, if any (surf.wgsl surfLook)
  vec4 lkC = vec4(0.0), lkI = vec4(0.0, 0.5, 0.0, 0.0);
  if (uWaves[4].w > 0.5) {
    vec2 uv = vec2(pN.x - uShoreWin.x, uShoreWin.y - pN.y) * uShoreWin.z;
    float e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
    if (e > 0.004) { lkC = texture(uLookCol, uv); lkI = texture(uLookIs, uv); lkC.a *= smoothstep(0.004, 0.06, e); }
    foamK = min(foamK * mix(1.0, lkI.y * 2.0, lkC.a), 1.0);   // (never more than all of it: the sheet's cover went over 1 far off, 23 Dec 2026)
  }
  vec3 T = exp(-(vec3(0.36, 0.062, 0.05) + vec3(4.2, 4.0, 4.6) * (lkI.x * lkI.x * lkC.a)) * path);
  vec3 bedC = seaBedCol(max(still, 0.0));
  vec3 seaC = mix(vec3(0.012, 0.062, 0.08), lkC.rgb * lkC.rgb, lkC.a) * (1.0 - T) + bedC * (T - T.r);
  float cover = 1.0 - T.r;
  // the wash is cloudy with the sand and the air it carries: clear, a hand of water over the sand was not to be seen, and feet in it looked dry (25 Dec 2026)
  float murk = 0.4 * smoothstep(0.0, 0.07, dSea) * (1.0 - smoothstep(0.5, 2.0, dSea)) * (sT < 0.5 ? film : 1.0) * (1.0 - lkC.a);
  if (murk > 0.0) { float all = cover + (1.0 - cover) * murk; seaC = mix(vec3(0.2, 0.29, 0.255), seaC, cover / max(all, 1e-4)); cover = all; }
  // the wind's waves, 7 cm to 9 m long in two sizes; close to the eye the short crisp ones too, and far off, where the small are too fine for a pixel,
  // the sea's long ones in their place. The small ones stand steeper in the wind's patches. What is too fine to see (lost, by its slope squared) goes
  // to the roughness, so the sun's path widens to a sheen far off
  float open = smoothstep(0.5, 2.0, sT), nk = (1.0 - smoothstep(0.004, 0.014, px)) * open, mk = smoothstep(0.43, 1.3, px) * open, fk = smoothstep(4.2, 9.0, px) * open;
  vec4 wide = ripSheet(fromEye, vast ? 430.0 : 41.0, px, uWindNow.z * (vast ? 0.9 : 0.33)), more = vec4(0.0);
  if (nk > 0.0) more = ripSheet(fromEye, 1.37, px, uWindNow.z * 0.07);
  float gust = 0.5 + (wide.z - 0.5) * (vast ? 0.4 * fk : 1.0) + (afar ? 0.35 * mk * (fine.z - 0.5) : 0.0), riffle = mix(0.65, 1.3, smoothstep(0.3, 0.7, gust));
  // (stir: how much of them the wind raises now, never none: a calm drawn dead flat mirrored the sun as one white egg. unseen: how much a pixel cannot
  // show, as it is in the sea breeze: what the sun's flashes come by, for by what was lost itself it lay on a calm sea in smears. 23 Dec 2026)
  vec3 am = vec3(afar ? 0.06 * mk : 0.23 * riffle, vast ? 0.045 * fk : 0.11, 0.19 * riffle * nk);
  float stir = max((0.35 + 0.65 * uWindNow.w) * (1.0 - 0.5 * skin) * (1.0 - lkI.z * lkC.a), 0.15);
  float unseen = dot(vec3(fine.w, wide.w, more.w), am * am) + (afar ? 0.0529 * riffle * riffle : 0.0) + (vast ? 0.0121 : 0.0), lost = unseen * stir * stir;
  vec2 rip = (fine.xy * am.x + wide.xy * am.y + more.xy * am.z) * stir;
  // which way the shore lies, only where there is a wave to lean on it
  vec2 outN = vec2(0.0);
  // (by the field two metres on, not from pixel to pixel: this far from the map's middle a place is known to a millimetre and the
  // field in steps of three centimetres, and near the eye that was rows of dashes)
  // rain: rings where the drops strike, and further off a surface beaten rough (gpuocean's rainRings)
  float drops = 0.0;
  if (uRainOn.x > 0.0) { vec3 ring = rainRings(fromEye, px, uRainOn.x, uRainOn.z); rip -= vec2(ring.x, ring.y); drops = ring.z; lost += 0.045 * uRainOn.x * smoothstep(0.004, 0.08, px); }
  if (abs(sf.y) > 0.004) {
    outN = sea.z > 0.0 ? vec2(farAt(pN + vec2(24.0, 0.0)).x, farAt(pN + vec2(0.0, 24.0)).x) - sea.z : vec2(coastAt(pN + vec2(2.0, 0.0)), coastAt(pN + vec2(0.0, 2.0))) - s;
    outN /= max(length(outN), 1e-3);
  }
  vec3 seaN = normalize(vec3(-rip.x - outN.x * sf.y, 1.0, rip.y + outN.y * sf.y));
  // (a face that leans away from the eye is behind its wave, and none mirrors what is under the water: turned back as far as it has to be)
  float ahead = dot(seaN, eyeW), least = 0.25 * eyeW.y + 0.03;
  seaN = normalize(seaN + eyeW * (sqrt(ahead * ahead + least * least) - ahead));
  // light through a wave that stands up (as high as a knee: by its slope alone a ripple of a few centimetres shone as green as a breaker, one thin line ruled
  // through the wash, 25 Dec 2026)
  seaC += vec3(0.02, 0.2, 0.17) * smoothstep(0.1, 0.6, abs(sf.y)) * smoothstep(0.08, 0.45, sf.x) * (1.0 - foamK);
  // the foam: a photograph of it, thinned from its thin parts as it grows old. It shades the white too: one flat white, it lay on the water like paper
  float white = 0.0, froth = 0.635;   // (the photograph's own mean)
  if (foamK > 0.02) {
    if (distW < 500.0) froth = foamAt(fromEye, pxL);
    white = smoothstep(0.0, 0.3, froth - (1.02 - foamK * (1.1 - 0.36 * foamK) - 0.08 * smoothstep(0.5, 0.8, foamK)));   // (never quite whole: at its thickest it was one white sheet)
    white = mix(white, foamK * 0.7, smoothstep(120.0, 500.0, distW));
  }
  white = max(white, 0.8 * drops);
  cover = mix(cover, 1.0, white);
  // (held at nothing: straight above flat water the two come to a hair over 1, and a power of less than nothing is not a number: that one pixel went
  // through the bloom over the whole picture, 23 Dec 2026)
  float mirror = 0.02 + 0.98 * pow(clamp(1.0 - dot(seaN, eyeW), 0.0, 1.0), 5.0);
  // (under rain grey-green, as ocean.wgsl has it; fair weather is as it was)
  seaC = mix(seaC, dot(seaC, vec3(0.25, 0.6, 0.15)) * vec3(1.15, 1.0, 0.72), 0.8 * smoothstep(0.03, 0.5, uRainOn.x));
  diffuseColor.rgb = mix(seaC * (0.9 + 0.2 * gust) * mix(vec3(1.0), vec3(0.62, 0.55, 0.52), uRainOn.y), vec3(0.82, 0.84, 0.85) * (0.62 + 0.6 * clamp(froth, 0.3, 0.9)), white);
  diffuseColor.a = cover + (1.0 - cover) * mirror * (sT < 0.5 ? film : 1.0);`;
export const PLAIN_SURF_NORMAL = /* glsl */ `normal = normalize((viewMatrix * vec4(seaN, 0.0)).xyz);`;
/** never so smooth that a flat piece mirrors the sun as a disc (the 0.0006: the ripples under the tile's finest) */
export const PLAIN_SURF_ROUGH = /* glsl */ `roughnessFactor = mix(sqrt(sqrt(pow4(roughness) + 0.0006 + lost)), 0.95, white);`;
/** the sun's own mirror, after three has lit it (lights_fragment_begin: the sun is the last light there). The sea's slopes are spread as a bell is, with
 *  none of three's long skirts, which lay round every glint as a haze; and what is finer than a pixel is made of flashes (sunTwinkle) */
export const PLAIN_SURF_SUN = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0 || NUM_SUN_LIGHTS > 0
  if (max(max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g), reflectedLight.directSpecular.b) > 1e-4) {
    float nh = max(dot(normal, normalize(directLight.direction + geometryViewDir)), 0.01), x = (1.0 / (nh * nh) - 1.0) / pow4(material.roughness);
    float many = smoothstep(0.002, 0.012, unseen) * smoothstep(0.004, 0.018, px) * (1.0 - skin) * (1.0 - white), lit = exp(-x) * (1.0 + x) * (1.0 + x);
    if (many > 0.0) lit *= mix(1.0, sunTwinkle(pN, eyeW, pxA / max(pxL, 1e-9), pxA, vViewPosition.z / length(vViewPosition), 0.8 * (fine.xy + wide.xy), uWindNow.z / 4.5), many);
    // (behind cloud there is no sun in it: ocean.wgsl)
    reflectedLight.directSpecular *= lit * (1.0 - uRainOn.y) * (1.0 - uRainOn.y) * max(1.0 - 3.0 * uRainOn.x, 0.0);
  }
  #endif`;

/** a ground's coarse map of the sea near the shore (water.worker.ts seaBed `near`): depth and distance, two bytes a cell */
export interface NearMap { data: Uint8Array; w: number; h: number; bounds: readonly [number, number, number, number] | readonly number[] }

export class PlainSurf {
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly k: PlainSurfKernel;
  private readonly tab: THREE.DataTexture;
  private readonly map: THREE.DataTexture;
  private readonly lookCol: THREE.DataTexture;
  private readonly lookIs: THREE.DataTexture;
  private readonly side: number;
  private readonly drift = new THREE.Vector2();
  /** the waves on their way in: a view of the module's memory */
  private waves = new Float32Array(0);
  /** m over the mean sea */
  tide = 0;
  /** where the sheet is drawn (m over the mean sea): flat, its waves are only shaded on it */
  get level(): number { return this.tide + PLAIN_LIFT; }
  /** the map of places, made again: for the terrain's own bed (terrain.ts setShore) */
  mapMade = 0; mapX = 0; mapY = 0;
  get mapSide(): number { return this.side; }
  get mapWide(): number { return this.side * CELL; }
  mapBytes(): Uint8Array { return this.map.image.data as Uint8Array; }
  ownBed(): Float64Array { return this.k.bed(); }

  private constructor(near: NearMap, shared: Shared, beach: Beach, row: Float64Array, foam: THREE.Texture) {
    const [ns, rows, blocks, side] = PlainSurfKernel.size();
    this.k = new PlainSurfKernel();
    this.k.beach(row);
    this.side = side;
    const tex = (d: THREE.TypedArray, w: number, h: number, f: THREE.PixelFormat, t: THREE.TextureDataType, linear = true) => {
      const x = new THREE.DataTexture(d as unknown as Uint8Array<ArrayBuffer>, w, h, f, t);
      x.minFilter = x.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
      x.generateMipmaps = false;
      x.needsUpdate = true;
      return x;
    };
    this.tab = tex(new Uint16Array(ns * rows * blocks * 4), ns, rows * blocks, THREE.RGBAFormat, THREE.HalfFloatType);
    this.map = tex(new Uint8Array(side * side * 4), side, side, THREE.RGBAFormat, THREE.UnsignedByteType);
    // (the water looks' two maps: a texel each until one is drawn)
    this.lookCol = tex(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.lookIs = tex(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    // (the wind's waves: wasm/accra-sea plainwind.rs)
    const rip = tex(PlainSurfKernel.ripples(256), 256, 256, THREE.RGBAFormat, THREE.UnsignedByteType);
    rip.wrapS = rip.wrapT = THREE.RepeatWrapping; rip.generateMipmaps = true; rip.minFilter = THREE.LinearMipmapLinearFilter;
    const beds = new Float32Array(28), b = near.bounds;
    bedVectors(beach.bed ?? BED, beds, 0); beds.copyWithin(12, 0, 12);
    this.uniforms = {
      uCoast: shared.uCoast, uCoastR: shared.uCoastR, uCoastB: shared.uCoastB, uCoastBand: shared.uCoastBand, uCoastW: shared.uCoastW,
      uBeach: { value: beds }, uSurfTab: { value: this.tab }, uShoreMap: { value: this.map }, uLookCol: { value: this.lookCol }, uLookIs: { value: this.lookIs }, uShoreWin: { value: new THREE.Vector4() },
      uNear: { value: tex(near.data, near.w, near.h, THREE.RGFormat, THREE.UnsignedByteType) }, uNearR: { value: new THREE.Vector4(b[0], b[3], 1 / (b[2] - b[0]), 1 / (b[3] - b[1])) },
      uFoamTile: { value: foam }, uRipTile: { value: rip }, uTabN: { value: new THREE.Vector4(ns, rows, blocks, 1000) },
      // (no waves till the first update has brought them)
      uSurfNow: { value: new THREE.Vector4(0, 0, SWELL.period, WAVES) }, uWindNow: { value: new THREE.Vector4(1, 0, 0, 1) }, uDrift: { value: this.drift },
      uWaves: { value: new Float32Array(WAVES * 4) }, uRainOn: { value: new THREE.Vector3() },
    };
  }
  static async make(near: NearMap, shared: Shared, beach: Beach, row: Float64Array): Promise<PlainSurf> {
    const foam = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}water/foam_mid.jpg`);
    await initSea();
    const t = await foam;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new PlainSurf(near, shared, beach, row, t);
  }

  /** the coarse map made again (water.worker.ts seaBed `near`) */
  setNear(data: Uint8Array<ArrayBuffer>): void { const t = this.uniforms.uNear.value as THREE.DataTexture; (t.image as { data: Uint8Array }).data = data; t.needsUpdate = true; }

  setBeach(beach: Beach, row: Float64Array): void {
    this.k.beach(row);
    bedVectors(beach.bed, this.uniforms.uBeach.value as Float32Array, 0);
  }

  /** a frame: the waves come in, the sheet at the tide's level. `wind` m/s, the way it blows (x, z) */
  update(sheet: THREE.Object3D, dt: number, x: number, z: number, wind: number, wx: number, wz: number): void {
    const u = this.uniforms, k = this.k, dirty = k.step(dt, x, -z, this.tide);
    const now = u.uSurfNow.value as THREE.Vector4;
    now.x = this.tide; now.y = k.ease(); now.z = k.period();
    this.drift.x -= wx * wind * 0.09 * dt; this.drift.y += wz * wind * 0.09 * dt;
    const w = u.uWindNow.value as THREE.Vector4, l = Math.hypot(wx, wz);
    if (l > 1e-3) { w.x = wx / l; w.y = -wz / l; }
    // (how fast a wave runs comes of its length, not of the wind: in a dead calm they go slower but never stand still, in a gale hardly faster)
    w.z = (w.z + Math.min(5.58, 2.7 + 0.4 * wind) * dt) % 65536; w.w = Math.min(1.6, Math.max(0.15, wind / 4.5));
    const m = seaMemory();
    if (dirty & 1) { const to = this.tab.image.data as unknown as Uint16Array; to.set(new Uint16Array(m.buffer, k.tables(), to.length)); this.tab.needsUpdate = true; }
    if (dirty & 2) {
      (this.map.image.data as Uint8Array).set(new Uint8Array(m.buffer, k.map(), this.side * this.side * 4));
      this.map.needsUpdate = true;
      if (k.looks()) for (const [i, t] of [this.lookCol, this.lookIs].entries()) {
        const n = this.side * this.side * 4;
        // (its size changes when the first look is drawn: three makes the texture again after a dispose)
        if (t.image.width !== this.side) { t.dispose(); (t as { image: unknown }).image = { data: new Uint8Array(n), width: this.side, height: this.side }; }
        (t.image.data as Uint8Array).set(new Uint8Array(m.buffer, k.map() + n * (i + 1), n));
        t.needsUpdate = true;
      }
      this.mapMade++; this.mapX = k.mid_x(); this.mapY = k.mid_y();
      ownBedVectors(k.bed(), u.uBeach.value as Float32Array);
      (u.uShoreWin.value as THREE.Vector4).set(this.mapX - this.mapWide / 2, this.mapY + this.mapWide / 2, 1 / this.mapWide, 1);
    }
    if (this.waves.buffer !== m.buffer) this.waves = new Float32Array(m.buffer, k.waves(), WAVES * 4);
    (u.uWaves.value as Float32Array).set(this.waves);
    if (Math.abs(sheet.position.y - this.level) > 1e-3) { sheet.position.y = this.level; sheet.updateMatrix(); }
  }
  /** the wash as numbers, for the sand and whoever wades (the sea block: docs/research/sea-shore/CONTRACT.md), for the waves as
   *  `update` left them: a view of the module's memory. `coast`: the coast field, taken in when it is first asked for */
  block(coast: CoastGrid, x: number, z: number): Float32Array {
    const k = this.k;
    this.coastIn(coast);
    const n = k.film(x, z), at = k.film_ptr(), m = seaMemory();
    if (this.film.buffer !== m.buffer || this.film.byteOffset !== at || this.film.length !== n) this.film = new Float32Array(m.buffer, at, n);
    return this.film;
  }
  private coastIn(coast: CoastGrid): void {
    if (this.hasCoast) return;
    this.hasCoast = true;
    this.k.set_coast(coast.bounds[0], coast.bounds[3], coast.res, coast.w, coast.h, coast.rows, coast.data.length / 4);
    for (let o = 0; o < coast.data.length; o += 1 << 18) this.k.coast_texels(coast.data.subarray(o, o + (1 << 18)));
  }
  /** for whoever is in the water (src/game/seaFeed.ts): the surf's waves now (swell.rs state), and how far off the shore the places round about are,
   *  `n` a side of the coast field's own texels from (`i`, `j`), half floats, less than 0 at sea */
  surfState(): Float64Array { return this.k.state(); }
  shoreWindow(coast: CoastGrid, i: number, j: number, n: number): Uint16Array {
    this.coastIn(coast);
    const near = this.uniforms.uNear.value as THREE.DataTexture, r = this.uniforms.uNearR.value as THREE.Vector4, im = near.image as { data: Uint8Array; width: number; height: number };
    const res = 1 / (r.z * im.width), x0 = coast.bounds[0] + i * coast.res, z0 = -coast.bounds[3] + j * coast.res, side = Math.ceil((n * coast.res) / res) + 1;
    const a = Math.max(0, Math.floor((x0 - r.x) / res)), b = Math.max(0, Math.floor((z0 + r.y) / res)), w = Math.max(0, Math.min(side, im.width - a)), h = Math.max(0, Math.min(side, im.height - b));
    const cut = new Uint8Array(w * h * 2);
    for (let q = 0; q < h; q++) cut.set(im.data.subarray(((b + q) * im.width + a) * 2, ((b + q) * im.width + a + w) * 2), q * w * 2);
    return this.k.shore_window(i, j, n, cut, w, r.x + a * res, -r.y + b * res, res);
  }
  private hasCoast = false;
  private film = new Float32Array(0);

  dispose(): void { this.k.free(); this.tab.dispose(); this.map.dispose(); this.lookCol.dispose(); this.lookIs.dispose(); for (const k of ['uNear', 'uFoamTile', 'uRipTile']) (this.uniforms[k].value as THREE.Texture).dispose(); }
}
