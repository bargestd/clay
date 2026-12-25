// Splashes, drips and the rings they leave (Quality.shoreSplash, shoreWater; docs/research/sea-shore/03-interaction.md 4.5,
// 4.6; 05, section 3): what a foot, a hoof, a tyre or a thing dropped does to water, and what runs off a wet leg. Which, how
// hard and how many is Rust's (wasm/accra-shore splash.rs), told as groups of sixteen drops, crowns and rings; each drop's
// flight is worked out in the vertex shader from the moment it was thrown, so nothing is kept or moved here.
//
// Among the drops are clumps that spread and thin as they fly (`how` 6, the white of a splash seen from afar) and what spouts in
// through a boat's hole (7: src/render/shore/boats.ts), and torn film, long the way it flies: the white that comes off a boat under
// way (8: wasm/accra-sea spray.rs, with a picture of its own for `foam`), and handfuls of round drops off it (9). On High and Ultra the rings are not drawn here: they go on to the sea's
// own water (ripples.ts), which moves them on.
//
// Drawn in a pass of its own after the sea's (gpuocean lays the sea over the frame, so what is drawn before it is painted
// over), against the scene's depth read in the shader. Near, a drop is a lens: the ground above, the sky below, a bright
// rim, a point of sun; far, its own size spread over a pixel, thinner for it, so the spray keeps its light and never sparkles.
//
// Which of them are in the air, where each stands in its row and when the last is down is wasm/accra-sea splashes.rs.
//
// Cost: with nothing in the air, one compare a frame and no pass. Else three instanced draws of what is: at most shoreSplash
// quads, 0 / 2 / 6 / 12 crowns of 320 triangles, shoreWater ring quads. (TypeScript: GPU calls, the copies to and from the kernel,
// and the waves' height, which is asked of the sea.)
import * as THREE from 'three';
import * as built from '../../wasm/sea/accra_sea.js';
import { Pass } from 'postprocessing';
import type { SplashSheet } from '../../shore/client';
import { memory } from '../../stream/memory';
import { initSea, seaMemory } from '../gpuocean/sea';
import type { Ripples } from './ripples';
import { shoreNow } from '../../shore/clock';

const INST = 12, DROPS = 16;
export const crownsOf = (drops: number): number => (drops >= 3000 ? 12 : drops >= 1000 ? 6 : drops >= 300 ? 2 : 0);
export interface SplashLight { sun: { position: THREE.Vector3; color: THREE.Color; intensity: number }; hemi: THREE.HemisphereLight }

const HEAD = /* glsl */ `
  uniform float uTime; uniform vec3 uSunDir, uSunCol, uSkyCol, uHor, uGround; uniform sampler2D uFoam, uFilm; uniform float uFilmed;`;
const DEPTH = /* glsl */ `
  uniform highp sampler2D uDepth;
  // (white water in this light: Splashes.lit)
  uniform vec3 uWhite; vec3 white() { return uWhite; } uniform vec2 uRes; uniform vec2 uNF;
  // (what stands in front hides it: the scene's depth, as the buffer holds none after the sea's pass)
  bool behind(float z, float by) {
  #ifdef IN_SCENE
    return false;
  #else
    float d = texture(uDepth, gl_FragCoord.xy / uRes).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)) < z - by;
  #endif
  }
  // (Low and Medium draw them with the scene, straight to the screen: its tone and its curve are laid on here. They are for a colour, not for a
  // share of one: laid on what had been multiplied by its share, a third of white came out as six tenths, and all that is thin glowed whiter than
  // white with a cyan rim, 25 Dec 2026. Light that only adds (a glint, no share of its own) is as much of a cover as it is bright)
  vec4 seen(vec4 c) {
  #ifdef TONE_MAPPING
    float a = clamp(max(c.a, max(c.r, max(c.g, c.b))), 0.0, 1.0);
    if (a < 0.002) return vec4(0.0);
    return vec4(linearToOutputTexel(vec4(toneMapping(c.rgb / a), 1.0)).rgb * a, a);
  #else
    return linearToOutputTexel(c);
  #endif
  }`;
const VHEAD = /* glsl */ `
  in vec4 iA; in vec4 iB; in vec4 iC;`;
const DROP_VS = /* glsl */ `${HEAD}${VHEAD}
  in vec3 aC;             // corner, which of the sixteen
  uniform float uPx, uClear;      // a pixel at 1 m (m); nothing of it nearer than this (m)
  out vec2 vC; out vec4 vD; flat out vec2 vAx; flat out vec3 vPf;      // corner; opacity, how much it is seen as a lens, soft edge, distance; way on the screen; clump: seed, thinness, a pixel over its cell
  vec4 h4(float n) { vec4 p = fract(vec4(n) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p += dot(p, p.wzxy + 33.33); return fract((p.xxyz + p.yzzw) * p.zywx); }
  void main() {
    float how = floor(iC.z), share = fract(iC.z) / 0.99, t = uTime - iA.w, k = aC.z;
    // (a boat's sixteen go one after another along the way she makes till her next, not out of one place at once: each handful was a puff of its own
    // there, five metres from the last one at a ski's full speed, 25 Dec 2026. wasm/accra-sea spray.rs \`stretch\`)
    float wide = iC.x, floor0 = iC.y, span = 0.0; vec3 base = iA.xyz;
    if (iC.x < 0.0) {
      float u = min((k + 0.5) / (${DROPS.toFixed(1)} * max(share, 0.01)), 1.0); wide = fract(-iC.x); span = floor(-iC.x) * 0.01;
      base += (vec3(mod(iC.y, 256.0), floor(iC.y / 65536.0), floor(mod(iC.y, 65536.0) / 256.0)) - 128.0) / vec3(16.0, 128.0, 16.0) * u; t -= span * u; floor0 = base.y - 0.08;
    }
    // (before anything is worked out: not thrown yet, not one of this group's, or down again whatever its dice: the fastest up, the latest
    // to start, the farthest to fall. What drips has no height it goes up to)
    float most = 1.3 * sqrt(19.62 * iB.z);
    if (t < 0.0 || (k + 0.5) / ${DROPS.toFixed(1)} > share || ((how < 2.5 || how > 3.5) && t > 0.12 + (most + sqrt(most * most + 19.62 * (max(base.y - floor0, 0.0) + wide + 0.06))) / 9.81)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec4 h = h4(iC.w * 971.0 + k * 13.7 + how), g = h4(iC.w * 613.0 + k * 7.3 + 91.0);
    float sp = length(iB.xy), up = sqrt(19.62 * iB.z) * (0.35 + 0.65 * h.y), a = h.x * 6.2832, low = base.y - 0.015;
    vec2 dir = sp > 1e-3 ? iB.xy / sp : vec2(1.0, 0.0), sd = vec2(-dir.y, dir.x), o = vec2(cos(a), sin(a)), px = vec2(0.0), vx = vec2(0.0);
    float py = 0.0;
    if (how < 0.5) { px = o * wide * (0.6 + 0.6 * h.z); vx = o * up * mix(0.15, 0.6, h.w) + iB.xy * 0.3 * g.x; }
    else if (how < 1.5) { float b = (h.x - 0.5) * 2.2; vec2 d = dir * cos(b) + sd * sin(b); px = d * wide; vx = d * (sp * (0.3 + 0.6 * h.w) + 0.5 * up); }
    else if (how < 2.5) { float s = sign(h.x - 0.5); px = sd * s * wide + dir * (h.z - 0.5) * 0.3; vx = sd * s * up * (0.25 + 0.7 * h.w) + dir * sp * (0.35 * g.x - 0.1); }
    else if (how < 3.5) { t -= h.x * 0.5; px = iB.xy * h.x + sd * (h.z - 0.5) * 0.3; py = iB.z * (0.25 + 0.75 * h.w); up = 0.0; low = floor0 - 0.01; }
    else if (how < 4.5) { t -= g.y * 0.1; px = o * wide * h.z; vx = (o * 0.3 * sqrt(h.w) + iB.xy * 0.4) * up; }
    else if (how < 5.5) { t -= h.z * 0.07; px = o * wide * h.w; vx = o * up * 0.05; up *= 1.25 - 0.4 * h.z; }
    // (beads: a handful of round drops at a time, some thrown far higher and wider than the rest)
    else if (how > 8.5) { t -= h.x * 0.06; px = sd * (h.z - 0.5) * 2.4 * wide; vx = iB.xy * (0.45 + 0.85 * g.y) + sd * (g.x - 0.5) * 0.55 * sp; up = sqrt(19.62 * iB.z) * (0.45 + 0.85 * h.y); low = floor0 - 0.02; }
    // (film: the way it is told, faster and slower side by side, so that it draws out into a fan)
    else if (how > 7.5) { t -= h.x * 0.05; px = sd * (h.z - 0.5) * 2.0 * wide; vx = iB.xy * (0.7 + 0.55 * g.y) + sd * (g.x - 0.5) * 0.3 * sp; up = sqrt(19.62 * iB.z) * (0.4 + 0.65 * h.y); low = floor0 - 0.04; }
    // (what spouts in through a hull's hole: the way it is told, breaking up as it goes)
    else if (how > 6.5) { t -= h.x * 0.09; px = sd * (h.z - 0.5) * 2.0 * wide; py = (h.w - 0.5) * 2.0 * wide; vx = iB.xy * (0.9 + 0.2 * g.y) + sd * (g.x - 0.5) * 0.25 * sp; up = sqrt(19.62 * iB.z) * (0.6 + 0.5 * h.y); low = floor0 - 0.01; }
    else { t -= g.y * 0.04; up *= 1.1; px = o * wide * (0.3 + 0.7 * h.z); vx = o * up * mix(0.08, 0.38, h.w) + iB.xy * 0.25 * g.x; }
    // (the air holds the small ones back)
    float drag = 0.9, f = (1.0 - exp(-drag * max(t, 0.0))) / drag;
    vec3 p = vec3(base.x + px.x + vx.x * f, base.y + py + up * t - 4.905 * t * t, base.z + px.y + vx.y * f), v = vec3(vx.x * exp(-drag * t), up - 9.81 * t, vx.y * exp(-drag * t));
    p = (modelMatrix * vec4(p, 1.0)).xyz;
    vec3 c = (viewMatrix * vec4(p, 1.0)).xyz, w = mat3(viewMatrix) * v;
    if (t < 0.0 || p.y < low || c.z > -0.06) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float r = iB.w * 0.5 * mix(0.45, 1.6, g.z * g.z), pixel = -c.z * uPx, l = r + length(w.xy) * 0.006;
    // (a boat's drops are round, as drops are: drawn out along their way they were strokes of a brush, Kobina, 24 Dec 2026: "I see not real
    // water droplets in splashes")
    // (and the shore's, where its water is drawn finely: uFilmed)
    bool round_ = uClear > 0.0 || uFilmed > 0.0;
    if (round_) { r = min(r * mix(0.55, 1.5, h.w * h.w * h.w), 0.011); l = r + min(length(w.xy) * 0.0015, 0.5 * r); }
    float R = sqrt(r * r + 0.42 * pixel * pixel), L = sqrt(l * l + 0.42 * pixel * pixel);
    vec2 ax = length(w.xy) > 1e-3 ? normalize(w.xy) : vec2(0.0, 1.0);
    vPf = vec3(-1.0);
    if (how > 5.5 && how < 6.5) {
      // (a clump opens as it flies and is gone before it is down)
      float T = up / 4.905, q = clamp(t / T, 0.0, 1.0);
      R = iB.w * (0.35 + 0.5 * g.z) * (0.5 + 1.5 * q); L = R * (1.15 + min(length(w.xy) * 0.34, 2.0) * (1.0 - 0.8 * q));
      vPf = vec3(g.w * 61.0, q, pixel * 6.5 / R);
      if (q >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    } else if (how > 8.5) {
      // (they part as they fly)
      float q = clamp(t * 4.905 / max(up, 0.05), 0.0, 1.0);
      R = iB.w * (0.6 + 0.8 * g.z) * (0.5 + 1.5 * q); L = R * 1.15;
      vPf = vec3(200.0 + g.w * 61.0, q, pixel / R);
      if (q >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    } else if (how > 7.5) {
      // (a piece of film is as long as it flies in some hundredths of a second, opens and parts as it goes, and is gone before it is down)
      float q = clamp(t * 4.905 / max(up, 0.05), 0.0, 1.0);
      R = iB.w * (1.3 + 1.6 * g.z) * (0.6 + 1.0 * q) + 0.4 * pixel; L = R;
      // (each turned its own way: all along the way they fly they lay side by side like the hairs of a brush, Kobina, 24 Dec 2026)
      float turn = (g.w - 0.5) * 2.4; ax = vec2(ax.x * cos(turn) - ax.y * sin(turn), ax.x * sin(turn) + ax.y * cos(turn));
      vPf = vec3(100.0 + g.w * 61.0, q, 0.0);
      if (q >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    }
    bool white1 = how > 7.5 || (how > 5.5 && how < 6.5);   // (what has a picture or a field of its own, and no single drop)
    vC = aC.xy; vAx = ax;
    vD = vec4((white1 ? 1.0 : min(1.0, (r * l) / (R * L))) * smoothstep(0.0, 0.03, t) * (white1 ? smoothstep(0.7, 2.4, -c.z) : smoothstep(0.12, 0.6, -c.z)), smoothstep(1.0, 3.0, r / pixel), clamp(pixel / R, 0.08, 1.0), -c.z);
    // (thrown fast, off a boat under way, it is a streak and no drop to see into: a hand long, they were panes of glass in the air, 24 Dec 2026)
    if (!white1 && !round_) { float fast = smoothstep(3.0, 7.0, length(w)); vD.y *= 1.0 - fast; vD.x *= mix(1.0, min(1.0, 2.4 * R / L) * smoothstep(0.7, 2.2, -c.z), fast); }
    // (what a boat throws is seen into from two pixels up; one so near that it would be as big as a hand is not there. The small ones are
    // bright for their size: each has the sun in it)
    if (!white1 && round_) { vD.y = smoothstep(1.1, 2.4, r / pixel); vD.x = pow(vD.x, 0.6) * (1.0 - smoothstep(0.012, 0.03, r / -c.z)); }
    // (y: the largest a drop of the handful may be, in the handful's own measure: water holds together to a finger's breadth, and larger ones
    // were soap bubbles)
    if (how > 8.5) { vD.x = smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.25, 0.6, R / -c.z)); vD.y = 0.010 / R; }
    vec2 off = vec2(ax.y, -ax.x) * aC.x * R + ax * aC.y * L;
    // (none of a piece of film shows under the water it was torn from: how far this corner stands over it, in hands)
    // (close by the picture's own drops are as long as a finger and flat white, strokes of a brush: there the round ones carry it)
    if (how > 7.5 && how < 8.5) vD.x *= 1.0 - 0.8 * smoothstep(0.05, 0.18, R / -c.z);
    if (how > 7.5 && how < 8.5) vD.y = (p.y + dot(off, viewMatrix[1].xy) - base.y + 0.02) / 0.08;
    c.xy += off;
    gl_Position = projectionMatrix * vec4(c, 1.0);
  }`;
const DROP_FS = /* glsl */ `${HEAD}${DEPTH}
  in vec2 vC; in vec4 vD; flat in vec2 vAx; flat in vec3 vPf;
  vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  // (a field of drops, one to a cell and of every size, stretched the way they fly)
  float field(vec2 p) { vec2 i = floor(p); vec3 h = h3(i + 17.0); vec2 d = p - i - 0.3 - 0.4 * h.xy; return smoothstep(1.0, 0.45, length(d * vec2(1.0, 0.75)) / (0.08 + 0.32 * h.z * h.z)); }
  out vec4 o;
  // a drop seen into, at q from its middle (1 at its rim) on the picture, r = q.q: what is under it above, upside down, the sky below; its
  // rim holds the sky all round
  vec3 lensOf(vec2 q, float r) {
    vec3 n = vec3(q, sqrt(max(1.0 - r, 0.0))), nw = transpose(mat3(viewMatrix)) * n, s = mat3(viewMatrix) * uSunDir;
    vec3 c = mix(mix(uGround, uHor, 0.35), mix(uHor, uSkyCol, 0.35), smoothstep(-0.55, 0.75, -nw.y)) + uHor * 0.45 * r * r * r * r * r;
    return c + uSunCol * (pow(max(dot(reflect(-s, n), vec3(0.0, 0.0, 1.0)), 0.0), 60.0) * 6.0 + pow(max(dot(normalize(s.xy + 1e-4), -q), 0.0), 8.0) * r * 0.5);
  }
  // round drops, one to a cell of a field of N across, each its own size, thinning out towards the edge of the handful and as it goes;
  // pix: a pixel in the handful's own measure. Premultiplied
  vec4 beads(vec2 at, float N, float seed, float q, float pix, float most, vec3 far, vec2 x, vec2 y) {
    vec2 p = at * N + seed, i = floor(p); vec3 h = h3(i + seed * 3.1), g = h3(i * 1.7 + seed + 9.0);
    vec2 m = i + 0.28 + 0.44 * h.xy, d = p - m; float px1 = pix * N, rad = min((0.10 + 0.32 * h.z * h.z) / (0.5 + 1.5 * q), most * N * (0.22 + 0.78 * pow(fract(h.z * 7.0 + g.x), 3.0))), R = min(max(rad, 0.62 * px1), 0.5);
    float in1 = 1.0 - smoothstep(0.35, 1.0, length(m - seed) / N + 0.4 * g.x), a = in1 * step(q * 0.85, g.y) * (1.0 - smoothstep(R - 0.5 * px1, R + 0.5 * px1, length(d))) * pow(rad / max(R, rad), 0.9);
    if (a < 0.004) return vec4(0.0);
    vec2 e = d / R; float into = smoothstep(1.1, 2.6, rad / px1);
    vec3 c = far * mix(0.8, 1.15, g.z) + uSunCol * step(0.86, g.z) * 0.8;
    if (into > 0.0) c = mix(c, lensOf(x * e.x + y * e.y, min(dot(e, e), 1.0)), into);
    a *= mix(1.0, mix(0.82, 0.95, smoothstep(0.3, 1.0, dot(e, e))), into);
    return vec4(c * a, a);
  }
  void main() {
    float r = dot(vC, vC);
    // (a handful's drops lie to an eighth past its rim: nothing in its corners either)
    if ((r > 1.0 && (vPf.x < 99.0 || (vPf.x >= 199.0 && r > 1.27))) || behind(vD.w, 0.03)) discard;
    vec3 far = white();
    if (vPf.x >= 199.0) {
      vec2 x = vec2(vAx.y, -vAx.x), y = vAx;
      vec4 a = beads(vC, 4.1, vPf.x - 199.0, vPf.y, vPf.z, vD.y, far, x, y), b = beads(vC, 8.3, vPf.x - 180.0, vPf.y, vPf.z, vD.y, far, x, y);
      a = (a + b * (1.0 - a.a)) * (vD.x * smoothstep(1.0, 0.85, vPf.y));
      if (a.a < 0.004) discard;
      o = seen(a);
      return;
    }
    if (vPf.x >= 99.0) {
      // (a picture of torn water, threads and beads and the thin sheet at their foot, one of four and either way round; each bit of it lasts its
      // own time (wasm/accra-sea froth.rs film: uFoam is that picture where this kind is thrown). White as a whole it was a petal, cut out of
      // foam a sheaf of brush strokes, 24 Dec 2026)
      float s = vPf.x, q = vPf.y, way = fract(s * 7.3) > 0.5 ? 1.0 : -1.0;
      vec2 at = (floor(fract(vec2(s * 1.7, s * 3.1)) * 2.0) + vec2(vC.x * way, vC.y) * 0.5 + 0.5) * 0.5;
      vec4 f = uFilmed > 0.0 ? texture(uFilm, at) : texture(uFoam, at);
      float a = min(f.r * 1.2, 1.0) * smoothstep(q - 0.30, q + 0.05, f.a * 1.05 + 0.10 * (1.0 - q)) * vD.x * smoothstep(1.0, 0.8, q) * smoothstep(0.0, 1.0, vD.y);
      if (a < 0.004) discard;
      // (lit as thrown water is: on the side that faces the sun, and through it where it is thin and the sun is behind it)
      vec2 l = (f.gb - 0.502) * vec2(2.0 * way, 2.0);
      vec3 n = normalize(vec3(vec2(vAx.y, -vAx.x) * l.x + vAx * l.y, 0.7)), s1 = mat3(viewMatrix) * uSunDir;
      // (and no two pieces quite as bright, their foot in the shade of what flies before it: piled up they came to one flat grey)
      float lit = (0.70 + 0.42 * smoothstep(-0.6, 0.9, dot(n, s1)) + 0.35 * pow(max(-s1.z, 0.0), 3.0) * (1.0 - 0.6 * f.a)) * mix(0.78, 1.1, fract(s * 5.7)) * mix(0.84, 1.06, smoothstep(-1.0, 0.2, vC.y));
      o = seen(vec4(far * lit * a, a));
      return;
    }
    if (vPf.x >= 0.0) {
      vec2 p = vC + vPf.x;
      float body = texture(uFoam, p * vec2(0.13, 0.09)).r * 0.75 + texture(uFoam, p * vec2(0.31, 0.2) + 0.4).r * 0.5;
      // (torn at its edge by the same picture, so that none is a disc from above nor a ball beside a wheel, 24 Dec 2026)
      float edge = max(1.0 - r - 2.2 * max(0.5 - body, 0.0) * (0.35 + r), 0.0);
      float dense = edge * (1.25 - vPf.y) * body * 2.1 - 0.2 - 0.35 * vPf.y, fine = vPf.z;
      // (each size of drop melts into a mist before a pixel is as big as its cell)
      float a = (mix(field(p * 6.5), 0.2, smoothstep(0.22, 0.6, fine)) + 0.8 * mix(field(p * 13.0 + 5.0), 0.2, smoothstep(0.11, 0.3, fine))) * clamp(dense * 2.2, 0.0, 1.0) + smoothstep(0.35, 1.2, dense) * 0.45;
      // (and where its drops are finer than a pixel, the picture of torn water a boat's spray has: soft patches of one white were petals)
      if (uFilmed > 0.0 && fine > 0.1) {
        float s = vPf.x, w = fract(s * 7.3) > 0.5 ? 1.0 : -1.0;
        vec4 f = texture(uFilm, (floor(fract(vec2(s * 1.7, s * 3.1)) * 2.0) + vec2(vC.x * w, vC.y) * 0.5 + 0.5) * 0.5);
        a = mix(a, min(f.r * 1.2, 1.0) * smoothstep(vPf.y - 0.3, vPf.y + 0.05, f.a * 1.05 + 0.1 * (1.0 - vPf.y)), smoothstep(0.1, 0.35, fine));
      }
      a = min(a, 1.0) * vD.x * (1.0 - vPf.y * vPf.y);
      if (a < 0.004) discard;
      // (lit on the side that faces the sun, no two quite as bright: piled up they came to one flat white)
      vec2 s2 = (mat3(viewMatrix) * uSunDir).xy, at = vec2(vAx.y, -vAx.x) * vC.x + vAx * vC.y;
      o = seen(vec4(far * (0.62 + 0.45 * body + 0.22 * dot(at, s2)) * mix(0.8, 1.12, fract(vPf.x * 5.7)) * a, a));
      return;
    }
    vec2 q = vec2(vAx.y, -vAx.x) * vC.x + vAx * vC.y;
    vec3 lens = lensOf(q, r);
    float a = vD.x * mix(0.85, mix(0.72, 0.95, smoothstep(0.3, 1.0, r)), vD.y) * (1.0 - smoothstep(1.0 - vD.z, 1.0, sqrt(r)));
    o = seen(vec4(mix(far, lens, vD.y) * a, a));
  }`;
const CROWN_VS = /* glsl */ `${HEAD}${VHEAD}
  in vec2 aC;             // round, up
  out vec4 vU; out vec3 vN, vV; out float vZ;
  float wob(float a, float s) { float k = sin(a * 3.0 + s * 40.0) * 0.35 + sin(a * 7.0 + s * 71.0) * 0.3 + sin(a * 13.0 + s * 13.0 + sin(a * 5.0)) * 0.35; return k; }
  void main() {
    float t = uTime - iA.w, T = 1.7 * sqrt(2.0 * iB.z / 9.81), q = t / T, a = aC.x * 6.2832, s = iC.w;
    if (t < 0.0 || q > 1.1) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // (never a whole bowl: higher ahead of what threw it than behind, gone in one or two places, its lip in fingers)
    vec2 way = iB.xy / max(length(iB.xy), 0.6);
    float gap = smoothstep(-0.75, 0.35, sin(a + s * 23.0) + 0.7 * sin(a * 2.0 + s * 57.0) + 0.25 * wob(a, s + 0.9)), fing = pow(abs(sin(a * 6.5 + s * 31.0 + 0.8 * sin(a * 3.0 + s * 11.0))), 3.0);
    float H = iB.z * 4.0 * q * (1.0 - min(q, 1.0)) * (0.18 + 0.82 * gap) * (1.0 + 0.45 * dot(vec2(cos(a), sin(a)), way)) * (1.0 + (0.4 * wob(a, s) + 0.35 * fing * q) * aC.y), base = iB.w + iC.x * sqrt(t), y = H * aC.y, r = base + (0.42 + 0.2 * wob(a, s + 0.7)) * H * pow(aC.y, 1.6) + 0.12 * base * wob(a, s + 0.3);
    vec2 d = vec2(cos(a), sin(a));
    vec3 p = vec3(iA.x + d.x * r + iB.x * 0.12 * y, iA.y + y - 0.01, iA.z + d.y * r + iB.y * 0.12 * y);
    p = (modelMatrix * vec4(p, 1.0)).xyz;
    vN = normalize(vec3(d.x, -0.67 * pow(aC.y + 0.01, 0.6), d.y)); vV = cameraPosition - p;
    vU = vec4(aC.x, aC.y, q, s);
    vec4 c = viewMatrix * vec4(p, 1.0); vZ = -c.z;
    gl_Position = projectionMatrix * c;
  }`;
const CROWN_FS = /* glsl */ `${HEAD}${DEPTH}
  in vec4 vU; in vec3 vN, vV; in float vZ;
  out vec4 o;
  void main() {
    if (behind(vZ, 0.03)) discard;
    // a thin sheet that tears from its top down into strings, and the strings into nothing: the drops carry on
    float web = texture(uFoam, vec2(vU.x * 3.0 + vU.w, vU.y * 0.45 - vU.z * 0.25)).r, str = texture(uFoam, vec2(vU.x * 7.0 + vU.w * 3.0, vU.y * 0.12 + 0.3)).r;
    float tear = 0.2 + 0.62 * vU.z + 0.5 * vU.y * vU.y * (0.4 + vU.z), k = smoothstep(tear - 0.1, tear + 0.12, web * 0.6 + str * 0.55);
    k *= (1.0 - smoothstep(0.7, 1.0, vU.z)) * smoothstep(0.0, 0.18, vU.y + 0.08);
    if (k < 0.01) discard;
    vec3 v = normalize(vV), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
    n = normalize(n + (web - 0.5) * 0.7 * cross(n, vec3(0.0, 1.0, 0.0)));
    float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0), wht = smoothstep(0.3, 0.75, web * 0.6 + str * 0.5) * (0.35 + 0.6 * vU.y + 0.3 * vU.z);
    vec3 r = reflect(-v, n), sky = mix(uHor, uSkyCol, clamp(r.y, 0.0, 1.0)), spray = white();
    vec3 c = sky * f + uSunCol * pow(max(dot(r, uSunDir), 0.0), 90.0) * 3.0;
    float a = clamp(0.1 + f + wht, 0.0, 1.0) * k;
    o = seen(vec4((c * (1.0 - 0.6 * wht) + spray * (wht + 0.08)) * k, a));
  }`;
const RING_VS = /* glsl */ `${HEAD}${VHEAD}
  in vec2 aC;
  out vec2 vP; out vec3 vW; flat out vec4 vR; flat out vec4 vF; out float vZ;      // metres from its middle; world; time, strength, half its thing's width, speed; foam, life, seed, depth
  void main() {
    float t = uTime - iA.w, big = iB.y * 0.5 + iB.z * t + 0.3 + iB.y;
    if (t < 0.0 || t > iB.w * 1.6) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vP = aC * big;
    vW = (modelMatrix * vec4(iA.x + vP.x, iA.y + 0.012, iA.z + vP.y, 1.0)).xyz;
    vR = vec4(t, iB.x, iB.y * 0.5, iB.z); vF = vec4(iC.x, iB.w, iC.w, iC.y);
    vec4 c = viewMatrix * vec4(vW, 1.0); vZ = -c.z;
    gl_Position = projectionMatrix * c;
  }`;
const RING_FS = /* glsl */ `${HEAD}${DEPTH}
  uniform float uPx;
  in vec2 vP; in vec3 vW; flat in vec4 vR; flat in vec4 vF; in float vZ;
  out vec4 o;
  void main() {
    if (behind(vZ, 0.02 + 0.12 * min(vF.w, 1.0))) discard;
    float t = vR.x, d = length(vP), R = vR.z + vR.w * t, gone = exp(-2.4 * t / vF.y) * (1.0 - smoothstep(1.2, 1.6, t / vF.y));
    // a packet of three or four rings, the longest ahead, spreading as it runs
    float wl = 0.045 + 0.05 * min(t, 1.5) + 0.25 * vR.z, w = (R - d) / wl, env = exp(-pow((w - 1.1) / (0.9 + 0.7 * t), 2.0)) * step(0.0, R + wl - d);
    float s = vR.y * 0.34 * sin(6.2832 * w * (1.0 + 0.12 * w)) * env * gone * sqrt(vR.z + 0.06) / sqrt(max(d, 0.05) + 0.06) * smoothstep(0.35, 0.15, uPx * vZ / wl);
    float lace = texture(uFoam, vW.xz / 1.1 + vF.z).r, big = texture(uFoam, vW.zx / 3.7 + vF.z * 1.7).r;
    // (as it runs the sea's own waves break it up: whole all the way round, a swimmer's rings one in another were a record's grooves)
    s *= mix(1.0, 1.35 * smoothstep(0.15, 0.6, big), smoothstep(0.15, 0.9, t));
    vec3 v = normalize(cameraPosition - vW), n = normalize(vec3(-vP.x / max(d, 1e-3) * s, 1.0, -vP.y / max(d, 1e-3) * s)), r = reflect(-v, n), r0 = vec3(-v.x, v.y, -v.z);
    float f = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0), f0 = 0.02 + 0.98 * pow(1.0 - max(v.y, 0.0), 5.0);
    vec3 dl = mix(uHor, uSkyCol, sqrt(clamp(r.y, 0.0, 1.0))) * f - mix(uHor, uSkyCol, sqrt(clamp(r0.y, 0.0, 1.0))) * f0;
    // (the sun in it is what a ring adds to the sun in the flat of it: all of it, and the ring's whole square was a white pane toward the sun. The
    // sheet's own ripples break it into sparks, and it has little of the sun to lose: a mirror's, they were a zebra's stripes, 25 Dec 2026)
    float glint = pow(max(dot(r, uSunDir), 0.0), 120.0) - pow(max(dot(r0, uSunDir), 0.0), 120.0);
    dl += uSunCol * ((glint > 0.0 ? 1.4 * lace * lace : 0.05) * glint + s * dot(normalize(uSunDir.xz + 1e-4), vP / max(d, 1e-3)) * -0.05);
    // what it leaves in the middle: foam, broken up as the sea's is, spread by the ring and soon gone
    float fo = vF.x * (1.0 - smoothstep(0.25, 1.0, (d + (big - 0.5) * vR.z * 1.6) / (vR.z * 2.4 + 0.12 + 0.5 * min(t, 1.2)))) * exp(-t / 1.5);
    fo = smoothstep(0.0, 0.55, fo * 0.95 + lace * 0.9 + big * 0.35 - 0.98) * 0.9;
    vec3 foam = white() * (0.7 + 0.4 * lace);
    float dark = clamp(-min(dl.r, min(dl.g, dl.b)) / 0.25, 0.0, 0.5);
    o = seen(vec4(max(dl, 0.0) * (1.0 - fo) + foam * fo, max(dark, fo)));
  }`;

const RAIN = 24, GRID = 25;      // (m across; its heights, a metre apart)
const RAIN_VS = /* glsl */ `${HEAD}
  uniform vec4 uAtR; uniform vec2 uRain; uniform sampler2D uHigh; uniform float uPx;
  in vec2 aC;
  out vec2 vC; flat out vec3 vQ; out float vZ;
  float h1(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
  void main() {
    // each is one drop after another, a third of a second apart, somewhere else in the square every time
    float i = float(gl_InstanceID), life = 0.34, c = uTime / life + h1(i + 3.0), n = mod(floor(c), 997.0), q = fract(c) * 1.6;
    vec2 g = vec2(h1(i * 1.7 + n * 13.1), h1(i * 2.3 + n * 7.7 + 51.0)) * 2.0 - 1.0;
    // (closest together where the camera is near)
    g = sign(g) * pow(abs(g), vec2(1.45)) * 0.5 + 0.5;
    vec2 w = (g - 0.5) * ${RAIN.toFixed(1)};
    vec2 t = (g * ${(GRID - 1).toFixed(1)} + 0.5) / ${GRID.toFixed(1)};
    float high = texture(uHigh, t).r, r = 0.02 + 0.03 * h1(i + n * 3.3), far = length(vec3(w, uAtR.y));
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (q > 1.0 || high < -90.0 || h1(i + 0.5) > uRain.x) return;
    vec4 p = viewMatrix * vec4(uAtR.x + w.x, uAtR.y + high, uAtR.z + w.y, 1.0);
    float R = max(r, -p.z * uPx * 3.0);
    vC = aC; vZ = -p.z; vQ = vec3(q, min(1.0, 1.6 * r / R) * (1.0 - smoothstep(0.6, 1.0, length(w) / ${(RAIN / 2).toFixed(1)})), h1(i + n));
    p.xy += vec2(aC.x * R, (aC.y * 0.5 + 0.45) * R);
    gl_Position = projectionMatrix * p;
  }`;
const RAIN_FS = /* glsl */ `${HEAD}${DEPTH}
  in vec2 vC; flat in vec3 vQ; in float vZ;
  out vec4 o;
  void main() {
    if (behind(vZ, 0.05)) discard;
    // (five droplets thrown out of where it struck, and the little cup they leave)
    float a = 0.0, q = vQ.x;
    for (int k = 0; k < 5; k++) {
      vec2 s = fract(sin(vec2(float(k) * 12.99 + vQ.z * 78.2, float(k) * 39.35 + vQ.z * 11.1)) * 437.5);
      vec2 p = vec2((s.x - 0.5) * 2.0 * q, -0.85 + (0.35 + 1.2 * s.y) * 4.0 * q * (1.0 - q));
      a += smoothstep(0.05 + 0.13 * s.y * s.x, 0.03, length((vC - p) * vec2(1.0, 0.7)));
    }
    a += smoothstep(0.14, 0.0, abs(length(vec2(vC.x, (vC.y + 0.85) * 3.0)) - 0.6 * q)) * (1.0 - q);
    a = min(a, 1.0) * (1.0 - q * q) * vQ.y;
    if (a < 0.004) discard;
    o = seen(vec4(white() * a, a));
  }`;

/** a row of instances as the kernel keeps them (splashes.rs Row): those in the air first, and only they are drawn */
class Row {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private from: Float32Array | null = null;
  constructor(private readonly most: number, g: THREE.InstancedBufferGeometry, m: THREE.ShaderMaterial) {
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(most * INST), INST);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4)));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    memory.add('shore', most * INST * 4);
  }
  /** the row as it lies at `at` in the kernel's memory, whole: a part of a buffer the GPU is still reading costs more to send than all of it */
  send(at: number): void {
    const m = seaMemory().buffer;
    if (this.from?.buffer !== m || this.from.byteOffset !== at) this.from = new Float32Array(m, at, this.most * INST);
    this.buf.array.set(this.from);
    this.buf.needsUpdate = true;
  }
}
const inst = (at: number[], size: number, ix: number[]): THREE.InstancedBufferGeometry => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('aC', new THREE.Float32BufferAttribute(at, size));
  g.setIndex(ix);
  return g;
};
const quad = [[-1, -1], [1, -1], [-1, 1], [1, 1]], QUAD = [0, 1, 2, 2, 1, 3];

export class Splashes {
  /** drawn in a pass of its own, or (Low, which has no passes) with the scene */
  readonly pass: Pass | null;
  private scene = new THREE.Scene();
  private mine: THREE.Mesh[] = [];
  /** drops, crowns, rings, as the kernel has them */
  private readonly rows: (Row | null)[] = [null, null, null];
  private readonly rain: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  private readonly high: THREE.DataTexture | null = null;
  /** null: the sea's module is not in yet, and what is told is not seen */
  private k: InstanceType<typeof built.SplashRows> | null = null;
  private readonly at = new THREE.Vector2(NaN, NaN);
  private until = 0;
  /** the clock what is told is thrown by (s): the page's; the boats' spray goes by the boats' own (src/render/water/boatSpray.ts) */
  now: () => number = shoreNow;
  private readonly epoch = shoreNow();
  private readonly u = { uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uWhite: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
    uFoam: { value: null as THREE.Texture | null }, uFilm: { value: null as THREE.Texture | null }, uFilmed: { value: 0 }, uDepth: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uPx: { value: 0.001 }, uClear: { value: 0 }, uAtR: { value: new THREE.Vector4(NaN, 0, NaN, 0) }, uRain: { value: new THREE.Vector2() }, uHigh: { value: null as THREE.Texture | null } };
  /** how much brighter than the shore's its white is: a boat's lies on the sea's own foam, which has more of the day in it */
  glow = 1;
  /** nothing of it is drawn nearer the eye than about this (m), nor as a drop to see into: a boat's, thrown by the bucket */
  set clear(m: number) { this.u.uClear.value = m; }
  /** the picture of torn water (src/render/water/boatSpray.ts torn), for clumps seen from afar; without it they are soft patches */
  set film(t: THREE.Texture) { this.u.uFilm.value = t; this.u.uFilmed.value = 1; }
  /** how many splashes so far, for the playground and the checks */
  told = 0;

  constructor(renderer: THREE.WebGLRenderer, private readonly view: THREE.PerspectiveCamera, private readonly light: () => SplashLight, private readonly fog: () => THREE.Color | null, drops: number, rings: number, rain: number, foam: THREE.Texture, into: THREE.Scene | null, crowns = crownsOf(drops)) {
    this.u.uFoam.value = foam;
    // (where the screen's curve is laid on here, `seen`, thin water no longer shines of itself: so much more light for all of it, 25 Dec 2026)
    if (into) this.glow = 1.5;
    const raw = (vs: string, fs: string) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: this.u, transparent: true, depthTest: !!into, defines: into ? { IN_SCENE: '' } : {}, depthWrite: false, side: THREE.DoubleSide,
      forceSinglePass: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    const c: number[] = [], ix: number[] = [];
    for (let k = 0; k < DROPS; k++) { for (const [x, y] of quad) c.push(x, y, k); for (const i of QUAD) ix.push(k * 4 + i); }
    const row = (this.rows[0] = new Row(Math.ceil(drops / DROPS), inst(c, 3, ix), raw(DROP_VS, DROP_FS)));
    if (rings > 0) { const r = (this.rows[2] = new Row(rings, inst(quad.flat(), 2, QUAD), raw(RING_VS, RING_FS))); this.scene.add(r.mesh); }
    const n = crowns;
    if (n) {
      const p: number[] = [], q: number[] = [], A = 40, B = 4;
      for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A, b / B); if (a < A && b < B) { const i = b * (A + 1) + a; q.push(i, i + 1, i + A + 1, i + A + 1, i + 1, i + A + 2); } }
      const r = (this.rows[1] = new Row(n, inst(p, 2, q), raw(CROWN_VS, CROWN_FS)));
      this.scene.add(r.mesh);
    }
    this.scene.add(row.mesh);
    if (rain > 0) {
      this.high = new THREE.DataTexture(new Uint16Array(GRID * GRID), GRID, GRID, THREE.RedFormat, THREE.HalfFloatType);
      this.high.internalFormat = 'R16F'; this.high.minFilter = this.high.magFilter = THREE.LinearFilter; this.high.unpackAlignment = 1; this.high.needsUpdate = true;
      this.u.uHigh.value = this.high;
      const g = inst(quad.flat(), 2, QUAD);
      g.instanceCount = rain;
      this.rain = new THREE.Mesh(g, raw(RAIN_VS, RAIN_FS));
      this.rain.frustumCulled = false; this.rain.visible = false;
      this.scene.add(this.rain);
    }
    if (into) {
      const own = [...this.scene.children] as THREE.Mesh[];
      for (const m of own) { m.renderOrder = 60; into.add(m); }
      // (the first of them to be drawn sets the light for all)
      this.scene = into;
      this.mine = own;
      for (const m of own) m.onBeforeRender = (r) => { this.lit(r.domElement.height); };
    }
    this.pass = into ? null : new SplashPass(this, (r, into) => this.draw(r, into), (t) => { this.u.uDepth.value = t; });
    void initSea().then(() => { this.k = new built.SplashRows(Math.ceil(drops / DROPS), n, Math.max(0, rings)); });
    // (each program's first use on the loading screen, not with the first step into the sea)
    for (const m of into ? this.mine : [this.scene]) void renderer.compileAsync(m, view, this.scene);
  }
  /** a frame: how hard it rains on the shore round the camera (0: it does not, or there is no sand near), and the ground's
   *  heights (x, y pairs), asked again when the camera has gone 3 m: 625 of them in one call */
  raining(k: number, camera: THREE.Vector3, heights: (xy: Float64Array) => ArrayLike<number>): void {
    const s = this.k;
    if (!this.rain || !s) return;
    this.rain.visible = k > 0.01;
    if (!this.rain.visible) return;
    this.u.uRain.value.x = Math.min(1, 0.15 + k * 0.85);
    this.until = Math.max(this.until, this.now() + 0.2);
    // (ahead of the camera, where they are seen)
    const a = this.u.uAtR.value, e = this.view.matrixWorld.elements, f = 5 / Math.max(0.2, Math.hypot(e[8], e[10])), x = Math.round((camera.x - e[8] * f) / 3) * 3, z = Math.round((camera.z - e[10] * f) / 3) * 3;
    if (a.x === x && a.z === z && Math.abs(a.y - camera.y) < 8) return;
    const n = GRID * GRID, y = Math.round(camera.y), at = s.rain_places(x, z), h = heights(new Float64Array(seaMemory().buffer, at, n * 2));
    new Float64Array(seaMemory().buffer, s.rain_ground(), n).set(h);
    const o = s.rain_high(this.tide, y);
    (this.high!.image.data as Uint16Array).set(new Uint16Array(seaMemory().buffer, o, n));
    this.high!.needsUpdate = true;
    a.set(x, y, z, 0);
  }
  /** where the sea reads the rings itself (ripples.ts, High and Ultra) they are laid in its water, not drawn over it */
  ripples: Ripples | null = null;
  /** the place what is told is measured from (what comes about another starts it afresh): the last one's, or one by the eye */
  from(eye: { x: number; z: number }): THREE.Vector2 { return Number.isFinite(this.at.x) && Math.hypot(this.at.x - eye.x, this.at.y - eye.z) < 400 ? this.at : this.aside.set(Math.round(eye.x), Math.round(eye.z)); }
  private readonly aside = new THREE.Vector2();
  /** the sea's level now over its mean (m), and that of its own waves at a place (world x, z), where there are any to stand on */
  tide = 0;
  level: ((x: number, z: number) => number) | null = null;
  /** groups of drops, crowns and rings just told, about (ox, oz); `own`: where they are is known exactly (a boat's spouts) */
  put(s: SplashSheet, own = false): void {
    const k = this.k, [d, c, g] = s.n;
    if (!k) return;
    const a = new Float32Array(s.data), all = d + c + g, at = k.stage(all);
    new Float32Array(seaMemory().buffer, at, all * INST).set(a.length > all * INST ? a.subarray(0, all * INST) : a);
    // (out past the wash the worker knows the tide and not the wave that stands there: up on that)
    // (and the drawn rings with them: they lay 36 cm under Low's and Medium's sheet)
    if (this.level && !own) {
      const n = k.spots(d + c + (this.ripples ? 0 : g), this.tide), o = k.spots_ptr() >> 2;
      let f = new Float32Array(seaMemory().buffer);
      for (let i = 0; i < n; i++) {
        const up = this.level(s.ox + f[o + i * 3], s.oz + f[o + i * 3 + 1]);
        // (the sea's answer may have made the memory larger)
        if (f.buffer !== seaMemory().buffer) f = new Float32Array(seaMemory().buffer);
        f[o + i * 3 + 2] = up;
      }
      if (n) k.raise();
    }
    this.lay(d, c, this.ripples ? 0 : g, s.ox, s.oz);
    if (g && this.ripples) this.ripples.put(a, d + c, g, s.ox, s.oz, 0);
  }
  /** the boats' spray: `n` groups of drops as they lie at `from` in the kernel's own memory, about (ox, oz) */
  fly(from: number, n: number, ox: number, oz: number): void {
    if (!this.k) return;
    this.k.take(from, n);
    this.lay(n, 0, 0, ox, oz);
  }
  /** what was handed to the kernel, into the rows */
  private lay(d: number, c: number, g: number, ox: number, oz: number): void {
    const k = this.k!;
    if (this.at.x !== ox || this.at.y !== oz) {
      this.at.set(ox, oz);
      k.clear();
      for (let i = 0; i < 3; i++) { const r = this.rows[i]; if (r) { r.mesh.geometry.instanceCount = 0; r.mesh.matrix.makeTranslation(ox, 0, oz); r.mesh.matrixWorldNeedsUpdate = true; } }
    }
    // (their times by the page's clock, or the boats'; from this one's beginning on, to keep a float's milliseconds)
    k.lay(d, c, g, this.epoch, this.now());
    for (let i = 0; i < 3; i++) {
      const r = this.rows[i];
      if (!r || !(i ? i > 1 ? g : c : d)) continue;
      r.mesh.geometry.instanceCount = k.live(i);
      r.send(k.row_ptr(i));
    }
    this.until = this.epoch + k.until();
    this.told++;
  }
  /** a frame, where they are drawn with the scene: none of them there with nothing in the air */
  still(): void { if (this.pass) return; const on = this.on; for (const m of this.mine) if (m !== this.rain) m.visible = on; }
  get on(): boolean { return this.now() < this.until; }
  private draw(r: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget): void {
    if (!this.on) return;
    this.u.uRes.value.set(into.width, into.height);
    this.lit(into.height);
    r.setRenderTarget(into);
    r.render(this.scene, this.view);
  }
  private lit(tall: number): void {
    const u = this.u, v = this.view;
    u.uTime.value = this.now() - this.epoch;
    airLight(u, this.light(), this.fog(), this.glow);
    u.uNF.value.set(v.near, v.far);
    u.uPx.value = (2 * Math.tan((v.fov * Math.PI) / 360)) / tall;
  }
}
/** the light water in the air is seen in: the sun, the sky over it and at its foot, the ground's own, and what white water is in them */
export interface AirLight { uSunDir: { value: THREE.Vector3 }; uSunCol: { value: THREE.Color }; uSkyCol: { value: THREE.Color }; uGround: { value: THREE.Color }; uHor: { value: THREE.Color }; uWhite: { value: THREE.Color } }
export function airLight(u: AirLight, { sun, hemi }: SplashLight, fog: THREE.Color | null, glow = 1): void {
  u.uSunDir.value.copy(sun.position).normalize();
  u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
  u.uSkyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI);
  u.uGround.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / Math.PI).lerp(u.uSunCol.value, 0.12);
  if (fog) u.uHor.value.copy(fog); else u.uHor.value.copy(u.uSkyCol.value);
  // white water: sun and sky, the sun's own colour half out of it, as spray scatters it over and over. The haze lights it by
  // day, less under a low sun; at night the haze stays pale over a black sea, and lit by it a splash glowed: the sky's own then
  const c = u.uSunCol.value, h = u.uSunDir.value.y, g = (c.r + c.g + c.b) / 3, day = Math.min(1, g / 0.3), up = Math.min(1, Math.max(0, (h - 0.05) / 0.45));
  const w = u.uWhite.value.copy(u.uHor.value).lerp(u.uSkyCol.value, 0.35).multiplyScalar(0.75 * day * (0.6 + 0.4 * up)), k = 0.3 + 0.45 * Math.max(h, 0), n = 0.7 * (1 - day), s = u.uSkyCol.value;
  w.r += (c.r * 0.4 + g * 0.6) * k + s.r * n; w.g += (c.g * 0.4 + g * 0.6) * k + s.g * n; w.b += (c.b * 0.4 + g * 0.6) * k + s.b * n; w.multiplyScalar(glow);
}
/** the pass that draws them into the frame, after the sea's */
export class SplashPass extends Pass {
  constructor(private readonly of: { readonly on: boolean }, private readonly go: (r: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget) => void, private readonly depth: (t: THREE.Texture) => void) {
    super('ShoreSplashPass');
    this.needsDepthTexture = true;
    this.needsSwap = false;
  }
  override setDepthTexture(t: THREE.Texture): void { this.depth(t); }
  override render(r: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget): void { if (this.of.on) this.go(r, inputBuffer); }
}
