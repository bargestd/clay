// Fire and smoke (docs/game/vehicle-life.md, docs/research/vehicle-fire; playground/fire.html): an engine that steams and smokes, an old one's exhaust, a vehicle on
// fire, an explosion and what it throws, sparks of metal on the road, and the black patch left behind. What lives, where, and how it is lit is Rust
// (wasm/accra-ground blaze.rs); here are the draws, sent from that memory, and the hand-over.
//
// A puff is a moment of a burst, a puff or a flame that was worked out as a fluid once (tools/fire/bake) and kept as pictures: how thick, how hot, and how much light
// gets to it from each of six sides, so the sun, the sky, the fire under it and a street lamp each light it from where they are. Two neighbouring moments are
// blended along the way the gas moved between them, so sixty-four pictures play smooth at any speed, and slowed down.
//
// Where there is a post chain (High, Ultra) everything in the air is drawn by one pass just before the haze and the grade, after the ambient occlusion: at half size
// into a picture of its own, soft where it meets what stands in it, and laid over by depth. The burnt patches are projected onto whatever lies in them (road, kerb,
// grass blades, a wall). Without one (Low, Medium) there is no picture of the depth: the puffs are drawn with the scene, soft by their height over the ground, and
// the patches are cloths laid over the ground.
//
// Cost (perf-gate): nothing alive: one call a frame that returns at once, no pass, no draw. Alive: the kernel's step (the puffs' shading is spread over up to 8
// frames), one send of the list (80 B a puff), one draw at half size within the part of the screen they are in, one laying over, one draw each of sparks and pieces.
// Numbers: docs/research/vehicle-fire/README.md. Off (no puffs): nothing made, nothing loaded.
import * as THREE from 'three';
import type { EffectComposer, Pass } from 'postprocessing';
import { windVelocity2 } from '../core/wind';
import { memory } from '../stream/memory';
import { groundApi, groundMemory, initGround, smallGround, type GroundTerrain } from '../gen/groundKernel';
import { loadKtx2 } from '../render/ktx2';
import type { Blaze as Kernel } from '../wasm/ground/accra_ground.js';
import type * as Ground from '../wasm/ground/accra_ground.js';

/** how much of it a preset has (Quality fields; docs/research/vehicle-fire) */
export interface BlazeCaps {
  /** puffs of smoke and fire alive at once (0: none of this at all) */ puffs: number;
  /** sparks and embers */ sparks: number;
  /** broken pieces lying about */ pieces: number;
  /** burnt patches kept on the ground and on walls, the oldest going first */ marks: number;
  /** the air's own picture beside the screen's size (1, 0.5); only with a post chain */ scale: number;
  /** the air shaking over a fire, and the ring a blast sends through the picture */ shimmer: boolean;
  /** the pictures at half their size (5 MB of the card's memory in place of 21) */ small?: boolean;
}
/** what each step of `Quality.gameFire` (0 to 4) has room for: 0 is none of it, then Low, Medium, High, Ultra */
export const FIRES: readonly (BlazeCaps | null)[] = [
  null,
  { puffs: 90, sparks: 60, pieces: 16, marks: 8, scale: 1, shimmer: false, small: true },
  { puffs: 180, sparks: 140, pieces: 32, marks: 16, scale: 1, shimmer: false, small: true },
  { puffs: 420, sparks: 320, pieces: 64, marks: 32, scale: 0.5, shimmer: false },
  { puffs: 700, sparks: 600, pieces: 96, marks: 48, scale: 0.5, shimmer: true },
];
/** what it is lit by and where it is drawn */
export interface BlazeAir {
  renderer: THREE.WebGLRenderer;
  /** the sun and the sky as the scene has them now */ sun: () => THREE.Light & { target?: THREE.Object3D }; hemi: () => THREE.HemisphereLight;
  /** the haze's colour and how far it lets one see (materials.ts uHaze) */ fog: () => THREE.Color | null; haze: { value: number };
  /** the post chain, where there is one */ composer?: EffectComposer | null;
  /** lights that move, a frame: the light system's (LocalLights.moving) */ lights?: ((recs: Float32Array) => void) | null;
  /** how much lamplight falls at a place at night (1: a lit street), for smoke under a street lamp */ lamp?: ((p: THREE.Vector3) => number) | null;
  /** what stands near a blast: from (x, y, z) along (dx, dz), how far to a wall within `reach` and its way out (out: far, nx, nz); false: none */
  wall?: ((x: number, y: number, z: number, dx: number, dz: number, reach: number, out: Float32Array) => boolean) | null;
}

const PUFF = 20, SPARK = 8, BIT = 16, MARK = 12, CLOTH = 17, POINT = 6, LIGHT = 20;
const O = { puffs: 0, sparks: 1, bits: 2, lights: 3, marks: 4, laid: 5, ox: 6, oz: 7, x0: 8, y0: 9, x1: 10, y1: 11, any: 12, shock: 13, shockT: 16, shockS: 17, bitsMoved: 18, asks: 19, n: 20 } as const;
const HEALTH = 24, CAR_IN = 46;
/** the record's numbers that say whether there is anything to do (src/game/shared.ts HL) */
const FIRE = 4, SMOKE = 6, FUMES = 16, GRIND = 22;

const PUFF_VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute vec4 aD; attribute vec4 aE;
uniform vec3 uAt; uniform vec3 uSunDir; uniform float uFloor; uniform float uPx;
varying vec2 vUv; varying vec3 vPos;
flat varying vec4 vC; flat varying vec4 vD; flat varying vec3 vCol; flat varying vec3 vSun; flat varying vec3 vUp; flat varying vec3 vFire; flat varying vec3 vBook; flat varying vec2 vDeep;
void main() {
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), T = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 r = R * aB.x + U * aB.y, u = U * aB.x - R * aB.y;
  float w = abs(aB.z), m = sign(aB.z);
  vec3 c = aA.xyz + uAt, p = c + r * (corner.x * w) + u * (corner.y * aA.w);
  vUv = vec2(corner.x * m, -corner.y) * 0.5 + 0.5;
  vC = aC; vD = aD;
  vCol = vec3(floor(aD.w / 65536.0), floor(mod(aD.w, 65536.0) / 256.0), mod(aD.w, 256.0)) / 255.0;
  // (where the light comes from as the picture has it: to its right, up, towards the eye)
  vSun = vec3(dot(uSunDir, r) * m, dot(uSunDir, u), dot(uSunDir, T));
  vUp = vec3(r.y * m, u.y, T.y);
  vFire = vec3(dot(aE.xyz, r) * m, dot(aE.xyz, u), dot(aE.xyz, T));
  vBook = vec3(floor(aE.w + 1e-3), fract(aE.w), m);
  vec4 v = viewMatrix * vec4(p, 1.0);
  vPos = vec3(p.y - uFloor, v.z, length(v.xyz));
  // (how many points of the screen one of its picture's covers: 1 from 1.6 on)
  vDeep = vec2(min(w, aA.w), smoothstep(1.6, 3.0, aA.w * 2.0 / ((vBook.x < 0.5 ? CELL : vBook.x < 1.5 ? CELL * 0.5 : CELL * 0.75) * max(-v.z, 0.1) * uPx)));
  gl_Position = projectionMatrix * v;
}`;
const PUFF_FRAG = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tA; uniform sampler2DArray tB; uniform sampler2DArray tV;
uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uGroundCol; uniform vec3 uFog; uniform vec3 uLamp; uniform float uHaze; uniform float uGlow; uniform float uFireLight; uniform float uReach;
#ifdef DEEP
uniform highp sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNF; uniform float uStep;
#endif
varying vec2 vUv; varying vec3 vPos;
flat varying vec4 vC; flat varying vec4 vD; flat varying vec3 vCol; flat varying vec3 vSun; flat varying vec3 vUp; flat varying vec3 vFire; flat varying vec3 vBook; flat varying vec2 vDeep;
#ifndef DEEP
#ifndef TONE_MAPPING
#include <tonemapping_pars_fragment>
#endif
#endif
// how much of what comes from way d gets to what is seen here (the six pictures: right, top, back; left, bottom, front)
float six(vec3 a, vec3 b, vec3 d) { vec3 p = max(d, 0.0), n = max(-d, 0.0); p *= p; n *= n; return dot(vec3(a.x, a.y, b.z), p) + dot(vec3(b.x, b.y, a.z), n); }
// a sooty flame's colour by how hot it looks: dull red at its edge, orange, and yellow where it is thickest; never white
vec3 hot(float t) { vec3 c = mix(vec3(0.6, 0.085, 0.007), vec3(1.0, 0.25, 0.022), smoothstep(0.03, 0.3, t)); c = mix(c, vec3(1.0, 0.42, 0.075), smoothstep(0.28, 0.72, t)); return mix(c, vec3(1.0, 0.6, 0.2), smoothstep(0.7, 1.2, t)); }
void main() {
  vec2 q = vUv * 2.0 - 1.0; float rr = dot(q, q);
  if (vBook.x > 2.5) {
    // (the flash: a soft ball of light)
    float e = max(1.0 - rr, 0.0); e *= e * e; e = (0.03 * e + 0.97 * e * e * e) * vC.y;
    if (e < 0.002) discard;
    vec3 c = vec3(1.0, 0.55, 0.2) * (e * uGlow * 1.05);
#ifndef DEEP
    c = ACESFilmicToneMapping(c); gl_FragColor = vec4(c, 0.0); gl_FragColor = linearToOutputTexel(gl_FragColor); return;
#else
    gl_FragColor = vec4(c, 0.0); return;
#endif
  }
  if (rr >= 1.0) discard; // (the rim, below: nothing of it is left out here)
  float soft = 1.0;
#ifdef DEEP
  // (its surface bulges towards the eye, so it stands in things as a ball does and not as a card)
  float z = texelFetch(tDepth, min(ivec2(gl_FragCoord.xy * uStep), ivec2(uRes) - 1), 0).r, vz = uNF.x * uNF.y / ((uNF.y - uNF.x) * min(z, 0.9999999) - uNF.y);
  float mine = vPos.y + vDeep.x * (vBook.x > 1.5 ? 0.15 : 0.5) * max(1.0 - rr, 0.0);
  soft = clamp((mine - vz) / (vDeep.x * (vBook.x > 1.5 ? 0.25 : 0.55) + 0.03), 0.0, 1.0);
  if (soft <= 0.0) discard;
  soft = soft * soft * (3.0 - 2.0 * soft);
#else
  soft = smoothstep(0.0, 0.25 + 0.35 * vDeep.x, vPos.x + 0.06);
#endif
  // the two moments it is between, and where each one's gas is by now
  float f0 = floor(vC.x), k = vC.x - f0, f1 = vBook.x > 1.5 ? mod(f0 + 1.0, 64.0) : min(f0 + 1.0, 63.0);
  vec2 cell = vBook.x < 0.5 ? vec2(0.125) : vBook.x < 1.5 ? vec2(0.0625) : vec2(0.0625, 0.09375), at = vBook.x > 1.5 ? vec2(0.5, 0.0) : vec2(0.0);
  float layer = vBook.x < 0.5 ? 0.0 : 1.0;
  vec2 c0 = at + vec2(mod(f0, 8.0), floor(f0 / 8.0)) * cell, c1 = at + vec2(mod(f1, 8.0), floor(f1 / 8.0)) * cell, uv = clamp(vUv, 0.012, 0.988);
  // (the ball held at its last picture, most of an old cloud: that one alone, and nothing of where the gas goes next)
  bool held = vBook.x < 0.5 && f0 > 43.5; vec2 u0 = clamp(uv, 0.006, 0.994) * cell + c0, u1 = held ? u0 : u0 - c0 + c1;
  if (held) k = 0.5;
  else if (vBook.x > 0.5 || f0 < 36.0) { // (and from its 36th on it hardly moves from one to the next)
    vec2 v = (texture(tV, vec3(c0 + clamp(uv, 0.03, 0.97) * cell, layer)).xy - 0.50196) * (2.0 * uReach);
    u0 = clamp(uv - v * k, 0.006, 0.994) * cell + c0; u1 = clamp(uv + v * (1.0 - k), 0.006, 0.994) * cell + c1;
  }
  vec4 a, b;
  if (vDeep.y > 0.0) {
    // right up against it the pictures' compression would show its squares of four: read either side, across one way for the one and the other way for the next
    vec2 d = vec2(1.5 * vDeep.y / (CELL * 8.0)), e = vec2(d.x, -d.x);
    a = mix(textureLod(tA, vec3(u0 + d, layer), 0.0) + textureLod(tA, vec3(u0 - d, layer), 0.0), textureLod(tA, vec3(u1 + e, layer), 0.0) + textureLod(tA, vec3(u1 - e, layer), 0.0), k) * 0.5;
    b = mix(textureLod(tB, vec3(u0 + d, layer), 0.0) + textureLod(tB, vec3(u0 - d, layer), 0.0), textureLod(tB, vec3(u1 + e, layer), 0.0) + textureLod(tB, vec3(u1 - e, layer), 0.0), k) * 0.5;
  } else if (held) { a = texture(tA, vec3(u0, layer)); b = texture(tB, vec3(u0, layer)); }
  else { a = mix(texture(tA, vec3(u0, layer)), texture(tA, vec3(u1, layer)), k); b = mix(texture(tB, vec3(u0, layer)), texture(tB, vec3(u1, layer)), k); }
  // (gone before the card's own edge, whatever the picture holds there: the ball's late pictures reach into the corners the card has not got, and
  //  a flame's foot is wide; the line of it follows the lumps, so it is never a circle)
  float rim = 1.0 - smoothstep(0.66, 0.93, rr + 0.17 * (a.r - 0.4)), eaten = max(vC.w * 0.8, (1.0 - rim) * 0.6);
  float thick = clamp((a.a - eaten) / (1.0 - eaten), 0.0, 1.0) * rim * vC.y * soft, heat = (vBook.x < 0.5 ? pow(max(b.a - 0.06, 0.0), 1.22) * 1.2 : b.a * b.a * 1.25) * vC.z * rim;
  if (thick + heat < 0.004) discard;
  // light: the sun through what stands before it, the sky from over it, what the ground throws back, and the fire
  // (lit from in front all of it would be as bright: each lump's edges turn away, by how unlike its two sides are lit)
  vec2 turn = a.xy - b.xy; float face = 1.0 - 0.62 * min(dot(turn, turn) * 1.9, 1.0); b.z *= face;
  float s = six(a.rgb, b.rgb, vSun);
  // (thin smoke with the sun behind it is bright at its edges: soot throws light forwards)
  float ahead = max(-vSun.z, 0.0); s += ahead * ahead * ahead * 0.9 * (1.0 - a.a) * a.b;
  vec3 L = uSunCol * (s * vD.x * 1.25);
  float round = (a.r + b.r + b.b) * 0.3333;
  L += uSkyCol * (vD.y * (0.45 * round + 0.55 * six(a.rgb, b.rgb, vUp))) + uGroundCol * (0.5 * (0.5 + 0.5 * vD.y) * six(a.rgb, b.rgb, -vUp));
  L += uLamp * (vBook.y * round);
  float g = max(length(vFire), 1e-4);
  float lit = (uFireLight * (vBook.x < 0.5 ? mix(1.0, 0.3, min(heat * 3.0, 1.0)) : 1.0) * (g * six(a.rgb, b.rgb, vFire / g) + max(vD.z - g, 0.0) * round));
  L += vec3(1.0, 0.4, 0.11) * (lit / (1.0 + 0.5 * lit));
  // (old smoke has lost its weight: greyer where it is thin)
  vec3 col = vCol * vCol * L;
  // (a flame has no hard foot: it comes out of what burns, clear at first)
  float foot = smoothstep(0.0, 0.24, 1.0 - vUv.y + 0.04 * sin(vUv.x * 17.0) - 0.03);
  float in_ = vBook.x > 1.5 ? thick * foot : thick;
  float e = heat * vC.y * soft * (vBook.x > 1.5 ? foot : 1.0);
  vec3 fire = hot(heat) * (e * (0.35 + 0.65 * min(heat, 1.3)) * uGlow);
  float alpha = vBook.x > 1.5 ? in_ * 0.42 : in_;
  col = col * alpha + fire;
  float hz = (1.0 - exp(-pow(vPos.z / uHaze, 1.3))) * 0.9;
  col = mix(col, uFog * alpha, hz);
#ifndef DEEP
  float ae = clamp(max(alpha, 1.0 - exp(-max(max(fire.r, fire.g), fire.b) * 1.5)), 1e-3, 1.0);
  col = linearToOutputTexel(vec4(ACESFilmicToneMapping(col / ae), 1.0)).rgb * ae; alpha = max(alpha, ae * 0.65);
#endif
  gl_FragColor = vec4(col, alpha);
}`;

// laid over the scene by depth: each pixel takes of the four small ones round it those that were as far away as it is
const OVER_VERT = /* glsl */ `uniform vec4 uRect; void main() { gl_Position = vec4(mix(uRect.xy, uRect.zw, position.xy), 0.0, 1.0); }`;
const OVER_FRAG = /* glsl */ `
uniform highp sampler2D tHalf; uniform highp sampler2D tDepth; uniform vec2 uNF; uniform vec2 uRes;
float vz(ivec2 p) { return uNF.x * uNF.y / (uNF.y - (uNF.y - uNF.x) * min(texelFetch(tDepth, p, 0).r, 0.9999999)); }
void main() {
#ifdef FULL
  gl_FragColor = texelFetch(tHalf, ivec2(gl_FragCoord.xy), 0);
  if (gl_FragColor.a + gl_FragColor.r < 0.0015) discard;
#else
  vec2 h = gl_FragCoord.xy * 0.5 - 0.5; ivec2 j = ivec2(floor(h)), m = textureSize(tHalf, 0) - 1; vec2 f = h - vec2(j);
  ivec2 a = clamp(j, ivec2(0), m), b = clamp(j + 1, ivec2(0), m);
  vec4 c0 = texelFetch(tHalf, a, 0), c1 = texelFetch(tHalf, ivec2(b.x, a.y), 0), c2 = texelFetch(tHalf, ivec2(a.x, b.y), 0), c3 = texelFetch(tHalf, b, 0), s = c0 + c1 + c2 + c3;
  if (s.a + s.r < 0.004) discard;
  ivec2 e = ivec2(uRes) - 1; float z = vz(ivec2(gl_FragCoord.xy));
  vec4 zs = vec4(vz(min(a * 2, e)), vz(min(ivec2(b.x, a.y) * 2, e)), vz(min(ivec2(a.x, b.y) * 2, e)), vz(min(b * 2, e)));
  vec4 d = abs(zs - z) / z, w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y) / (1.0 + 900.0 * d * d) + 1e-5;
  gl_FragColor = (c0 * w.x + c1 * w.y + c2 * w.z + c3 * w.w) / dot(w, vec4(1.0));
#endif
  // (a number that is none would be the whole picture's once the bloom spreads it)
  if (!(gl_FragColor.r + gl_FragColor.g + gl_FragColor.b + gl_FragColor.a < 1e4)) discard;
}`;

const SPARK_VERT = /* glsl */ `
attribute vec2 corner; attribute vec4 aA; attribute vec4 aB;
uniform vec3 uAt; uniform float uPx;
varying vec2 vUv; flat varying float vHeat; varying float vZ;
void main() {
  // a streak along the way it went in the last fiftieth of a second, never thinner than a pixel (dimmer instead)
  vec3 p = aA.xyz + uAt, way = aB.xyz * 0.019; vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(p - way, 1.0);
  float px = -a.z * uPx, w = max(aA.w, px * 0.62); vec2 d = b.xy - a.xy; float l = length(d); d = l > 1e-5 ? d / l : vec2(1.0, 0.0);
  vec4 v = mix(a, b, corner.x); v.xy += d * (corner.x * 2.0 - 1.0) * w + vec2(-d.y, d.x) * (corner.y * w);
  vUv = vec2(corner.x, corner.y); vHeat = aB.w * min(1.0, aA.w / w * 1.6) * smoothstep(0.15, 0.6, -a.z); vZ = v.z;
  gl_Position = -a.z < 0.1 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
}`;
const SPARK_FRAG = /* glsl */ `
uniform float uBright;
#ifdef DEEP
uniform highp sampler2D tDepth; uniform vec2 uNF;
#else
#ifndef TONE_MAPPING
#include <tonemapping_pars_fragment>
#endif
#endif
varying vec2 vUv; flat varying float vHeat; varying float vZ;
void main() {
#ifdef DEEP
  if (vZ < uNF.x * uNF.y / ((uNF.y - uNF.x) * min(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, 0.9999999) - uNF.y) - 0.02) discard;
#endif
  float e = (1.0 - vUv.y * vUv.y) * (1.0 - vUv.x * 0.85) * vHeat; if (e < 0.01) discard;
  vec3 c = mix(vec3(1.0, 0.17, 0.02), vec3(1.0, 0.43, 0.11), smoothstep(0.3, 1.0, vHeat)) * (e * uBright);
#ifndef DEEP
  c = linearToOutputTexel(vec4(ACESFilmicToneMapping(c), 1.0)).rgb;
#endif
  gl_FragColor = vec4(c, 0.0);
}`;

// what burnt ground looks like, by the patch's picture (ash, oil, grit, how black): a darkening of what lies there, and never brighter than it was but for the ash
const BURNT = /* glsl */ `
vec3 burnt(vec2 p, float seed, float strength, float wall, out float a) {
  float t = seed * 6.2831853; vec2 q = mat2(cos(t), sin(t), -sin(t), cos(t)) * p * (vSmall > 0.5 ? 0.6 : 1.0); if (fract(seed * 7.31) > 0.5) q.x = -q.x;
  vec4 m = texture(tA, vec3(vec2(0.0, 0.5) + clamp(q * 0.5 + 0.5, 0.004, 0.996) * 0.5, 1.0));
  a = clamp(m.a * (0.45 + 0.75 * strength), 0.0, 1.0) * smoothstep(0.0, 0.35, strength + m.a * 0.3);
  if (wall > 0.5) {
    // up a wall it climbs: narrow and black where the blast stood, wider and thinner over it, its edge licked about
    vec4 n = texture(tA, vec3(vec2(0.0, 0.5) + (0.5 + 0.22 * vec2(p.x + seed, p.y * 0.6 - seed)) * 0.5, 1.0)); float up = p.y * 0.5 + 0.5, torn = (n.b - 0.5) * 0.5 + (n.r - 0.25) * 0.35 + 0.06 * sin(p.x * 11.0 + seed * 50.0);
    a = (1.0 - smoothstep(0.15, 1.0, abs(p.x) / (0.38 + 0.5 * up) + torn)) * (1.0 - smoothstep(0.25, 0.92, up + torn * 0.9)) * smoothstep(0.0, 0.06, up) * (0.3 + 0.8 * strength) * (0.8 + 0.4 * n.b);
  }
  else if (vSmall > 0.5) { float an = atan(p.y, p.x); a = (1.0 - smoothstep(0.1, 0.9, length(p) + 0.55 * (m.b - 0.5) + 0.07 * sin(an * 3.0 + seed * 40.0) + 0.05 * sin(an * 7.0 + seed * 91.0))) * (0.35 + 1.0 * strength) * (0.75 + 0.5 * m.b); }
  vec3 c = mix(vec3(1.0), vec3(0.085, 0.078, 0.073), pow(a, 0.8)); c *= 1.0 - 0.35 * m.g * a;
  return mix(c, c + vec3(0.17, 0.165, 0.155) * (0.6 + 0.8 * m.b), m.r * a * (1.0 - wall) * strength);
}`;
const PROJ_VERT = /* glsl */ `
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; uniform vec3 uAt;
flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC; varying vec3 vRay;
void main() {
  vec3 n = vec3(aC.x, 0.0, aC.y), c = aA.xyz + uAt;
  // (on the ground a slab half a metre up and down, more where the ground leans; on a wall one against it)
  float lean = aB.z < 0.5 ? (abs(aC.x) + abs(aC.y)) * aA.w : 0.0;
  vec3 p = aB.z < 0.5 ? position * vec3(aA.w, 0.5 + lean, aA.w) : vec3(-n.z, 0.0, n.x) * (position.x * aA.w) + vec3(0.0, position.y * aA.w, 0.0) + n * (position.z * 0.3);
  vA = vec4(c, aA.w); vB = aB; vC = aC; vec4 v = viewMatrix * vec4(c + p, 1.0); vRay = v.xyz; gl_Position = projectionMatrix * v;
}`;
const PROJ_FRAG = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tA; uniform highp sampler2D tDepth; uniform vec2 uNF; uniform mat4 uInv; uniform float uHaze;
flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC; varying vec3 vRay;
#define vSmall (vB.z < 0.5 && vB.y < 0.6 ? 1.0 : 0.0)
${BURNT}
void main() {
  float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, vz = uNF.x * uNF.y / ((uNF.y - uNF.x) * min(z, 0.9999999) - uNF.y);
  vec3 v = vRay * (vz / vRay.z), d = (uInv * vec4(v, 1.0)).xyz - vA.xyz;
  vec2 p; float off;
  if (vB.z < 0.5) { p = d.xz / vA.w; off = d.y - dot(vC.xy, d.xz); off = off > 0.0 ? 1.0 - smoothstep(0.16, 0.42, off) : 1.0 - smoothstep(0.3, 0.5, -off); }
  else { p = vec2(dot(d.xz, vec2(-vC.y, vC.x)), d.y) / vA.w; off = 1.0 - smoothstep(0.12, 0.28, abs(dot(d.xz, vC.xy))); }
  if ((vB.z < 0.5 ? dot(p, p) : max(abs(p.x), abs(p.y))) > 1.0 || off <= 0.0) discard;
  float a; vec3 c = burnt(p, vB.x, vB.y, vB.z, a);
  off *= exp(-pow(length(v) / uHaze, 1.3)) * (1.0 - smoothstep(180.0, 260.0, length(v)));
  gl_FragColor = vec4(mix(vec3(0.5), c * 0.5, off), 1.0);
}`;
const CLOTH_VERT = /* glsl */ `
attribute vec3 aP; uniform vec3 uAt; varying vec2 vUv; flat varying vec3 vS; varying float vFar;
void main() { float w = step(64.0, aP.z); vec4 v = viewMatrix * vec4(position + uAt, 1.0); vUv = aP.xy; vS = vec3(floor(aP.z - 64.0 * w) / 64.0, fract(aP.z), w); vFar = -v.z; gl_Position = projectionMatrix * v; }`;
const CLOTH_FRAG = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tA; uniform float uHaze; varying vec2 vUv; flat varying vec3 vS; varying float vFar;
#define vSmall (vS.y < 0.6 ? 1.0 : 0.0)
${BURNT}
void main() { if (vS.z < 0.5 && dot(vUv, vUv) > 1.0) discard; float a; vec3 c = burnt(vUv, vS.x, vS.y, vS.z, a); gl_FragColor = vec4(mix(vec3(0.5), sqrt(c) * 0.5, exp(-pow(vFar / uHaze, 1.3)) * (1.0 - smoothstep(180.0, 260.0, vFar))), 1.0); }`;

// the air over a fire, and a blast's ring: the picture itself bent (Ultra)
const SHAKE_FRAG = /* glsl */ `
uniform sampler2D tPic; uniform highp sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNF; uniform vec4 uHot[4]; uniform vec4 uRing; uniform float uTime; uniform float uAspect;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, o = vec2(0.0); float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, d = uNF.x * uNF.y / (uNF.y - (uNF.y - uNF.x) * min(z, 0.9999999));
  for (int i = 0; i < 4; i++) { vec4 h = uHot[i]; if (h.z <= 0.0) break; vec2 q = (uv - h.xy) * vec2(uAspect, 1.0) / h.z; q.y -= 0.9; q.x /= 0.55 + 0.25 * max(q.y, 0.0); float m = (1.0 - smoothstep(0.2, 1.0, length(q * vec2(1.0, 0.62)))) * step(h.w, d);
    if (m > 0.0) { vec2 p = q * 5.0 - vec2(0.0, uTime * 5.5); o += m * h.z * 0.016 * vec2(sin(p.x * 2.1 + sin(p.y * 1.7) * 2.0) + 0.5 * sin(p.y * 4.3 + p.x * 3.1), 0.6 * sin(p.y * 2.9 + sin(p.x * 2.3) * 1.6)); } }
  if (uRing.w > 0.0) { vec2 q = (uv - uRing.xy) * vec2(uAspect, 1.0); float r = length(q), e = (r - uRing.z) / (0.12 * uRing.z + 0.012); o -= q / max(r, 1e-3) * exp(-e * e) * uRing.w; }
  gl_FragColor = texture2D(tPic, clamp(uv + o, vec2(0.001), vec2(0.999)));
}`;

/** a view of the kernel's memory, made again when that has grown (a view dies then) */
function viewOf<T extends { byteLength: number }>(make: () => T): () => T { let v = make(); return () => (v.byteLength ? v : (v = make())); }
/** the corners of an eight-sided card: a puff's picture is round, and its corners would be drawn for nothing */
function card(round: boolean): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  if (round) { const c = 0.44; g.setAttribute('corner', new THREE.Float32BufferAttribute([-c, -1, c, -1, 1, -c, 1, c, c, 1, -c, 1, -1, c, -1, -c], 2)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]); }
  else { g.setAttribute('corner', new THREE.Float32BufferAttribute([0, -1, 1, -1, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); }
  g.instanceCount = 0; return g;
}
/** a bent, torn bit of sheet metal, a metre across: one shape, scaled and turned for each */
function scrap(): THREE.BufferGeometry {
  const p: number[] = [], ix: number[] = [], n = 4, h = (x: number, z: number): number => 0.5 * Math.sin(x * 2.3 + 0.6) * Math.cos(z * 3.1) + 0.35 * Math.abs(x + 0.15 * z) - 0.2;
  const e = [[0, 0.1, -0.06, 0.02, 0.12], [0.08, 0, 0, 0, -0.05], [-0.05, 0, 0, 0, 0.1], [0.1, 0, 0, 0, 0], [0.16, -0.04, 0.1, -0.08, 0.2]];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (1 - e[j][i]), z = (j / n - 0.5) * (1 - e[i][j] * 1.4); p.push(x, h(x, z), z); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; if (i + j === 2 * n - 2) { ix.push(a, a + n + 1, a + 1); continue; } ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const OVER = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const TWICE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

export class Blaze {
  private k: Kernel | null = null;
  private car!: () => Float32Array; private eye!: () => Float32Array; private out!: () => Float64Array; private lit!: () => Float32Array; private ask!: () => Float32Array;
  private puffs: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  private sparks: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  private marks: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private bits: THREE.InstancedMesh | null = null;
  private puffBuf!: THREE.InstancedInterleavedBuffer; private sparkBuf: THREE.InstancedInterleavedBuffer | null = null; private markBuf: THREE.InterleavedBuffer | null = null;
  /** with a post chain: the pass, and the scenes it draws */
  private pass: Pass | null = null; private shake: Pass | null = null; private off: (() => void) | null = null;
  private readonly air = new THREE.Scene(); private readonly glints = new THREE.Scene(); private readonly laid = new THREE.Scene();
  private half: THREE.WebGLRenderTarget | null = null;
  private loading: Promise<void> | null = null; private ready = false; private deep = false; private warm = 2; private laidAt = -1; private held = 0; private gone = false;
  private readonly busy = new Uint8Array(16);
  private readonly p = new THREE.Vector3(); private readonly found = new Float32Array(3); private readonly rect = new THREE.Vector4();
  private view: THREE.PerspectiveCamera | null = null;
  /** the game's one wind (src/core/wind.ts), m/s east and south, as it is this frame */
  private readonly blow = new THREE.Vector2();
  /** what was drawn last, and how long the kernel took (ms) */
  readonly seen = { puffs: 0, sparks: 0, pieces: 0, marks: 0, lights: 0, step: 0 };
  /** set for the screen's tests: the time does not run by itself */
  private readonly u = {
    tA: { value: null as THREE.Texture | null }, tB: { value: null as THREE.Texture | null }, tV: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null },
    uAt: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0.3, 0.9, 0.3) }, uSunCol: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uLamp: { value: new THREE.Color() },
    uHaze: { value: 40000 }, uGlow: { value: 4 }, uFireLight: { value: 1 }, uReach: { value: 0.2 }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.1, 1000) }, uStep: { value: 2 }, uPx: { value: 0.001 }, uBright: { value: 8 }, uFloor: { value: 0 }, uInv: { value: new THREE.Matrix4() },
    uTime: { value: 0 },
  };

  /** `terrain`: the ground it stands on (none: `ground`'s height, as on the playground's page) */
  constructor(private readonly scene: THREE.Scene, private readonly layer: number, readonly caps: BlazeCaps, private readonly terrain: GroundTerrain | null, private readonly ground: number, private readonly at: BlazeAir) {
    if (caps.puffs > 0) void initGround().then(async () => {
      if (this.gone) return;
      const a = groundApi() as unknown as typeof Ground; if (a.Blaze) this.start(a.Blaze, groundMemory); else { const g = await smallGround(); if (!this.gone) this.start(g.api.Blaze, g.memory); }
    });
  }

  private start(K: typeof Ground.Blaze, mem: () => ArrayBuffer): void {
    const { caps } = this, k = new K(caps.puffs, caps.sparks, caps.pieces, caps.marks), deep = this.deep = !!this.at.composer, u = this.u;
    if (this.terrain) k.on(this.terrain); else k.flat(this.ground);
    this.car = viewOf(() => new Float32Array(mem(), k.car_ptr(), CAR_IN)); this.eye = viewOf(() => new Float32Array(mem(), k.eye_ptr(), 20)); this.out = viewOf(() => new Float64Array(mem(), k.out_ptr(), O.n));
    this.lit = viewOf(() => new Float32Array(mem(), k.light_ptr(), 12 * LIGHT)); this.ask = viewOf(() => new Float32Array(mem(), k.ask_ptr(), 6));
    const ring = (make: () => Float32Array<ArrayBuffer>, stride: number): THREE.InstancedInterleavedBuffer => { const v = viewOf(make), b = new THREE.InstancedInterleavedBuffer(v(), stride, 1).setUsage(THREE.DynamicDrawUsage); Object.defineProperty(b, 'array', { get: v }); memory.add('game', v().byteLength); return b; };
    const defines: Record<string, string> = { CELL: caps.small ? '128.0' : '256.0', ...(deep ? { DEEP: '' } : {}) }, part = (b: THREE.InterleavedBuffer, n: number, o: number): THREE.InterleavedBufferAttribute => new THREE.InterleavedBufferAttribute(b, n, o);
    const put = (m: THREE.Mesh, name: string, to: THREE.Scene, order: number): void => {
      m.name = name; m.matrixAutoUpdate = false; m.renderOrder = order; m.visible = false;
      m.frustumCulled = false; // core: the kernel lists only what is in view
      if (!deep) m.layers.set(this.layer); to.add(m);
    };
    { const g = card(true); this.puffBuf = ring(() => new Float32Array(mem(), k.puff_ptr(), k.puff_room() * PUFF), PUFF);
      ['aA', 'aB', 'aC', 'aD', 'aE'].forEach((n, i) => g.setAttribute(n, part(this.puffBuf, 4, i * 4)));
      this.puffs = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, uniforms: u, defines, ...OVER, depthTest: !deep, side: THREE.DoubleSide })); put(this.puffs, 'game_blaze', deep ? this.air : this.scene, 24); }
    if (caps.sparks > 0) { const g = card(false); this.sparkBuf = ring(() => new Float32Array(mem(), k.spark_ptr(), caps.sparks * SPARK), SPARK); g.setAttribute('aA', part(this.sparkBuf, 4, 0)); g.setAttribute('aB', part(this.sparkBuf, 4, 4));
      this.sparks = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: u, defines, ...OVER, depthTest: !deep, side: THREE.DoubleSide })); put(this.sparks, 'game_blazesparks', deep ? this.glints : this.scene, 25); }
    if (caps.marks > 0 && deep) {
      const g = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(2, 2, 2); g.setAttribute('position', box.getAttribute('position')); g.setIndex(box.index); g.instanceCount = 0;
      const b = this.markBuf = ring(() => new Float32Array(mem(), k.mark_ptr(), caps.marks * MARK), MARK); ['aA', 'aB', 'aC'].forEach((n, i) => g.setAttribute(n, part(b, 4, i * 4)));
      this.marks = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PROJ_VERT, fragmentShader: PROJ_FRAG, uniforms: u, ...TWICE, depthTest: false, side: THREE.BackSide })); put(this.marks, 'game_burnt', this.laid, 0);
    } else if (caps.marks > 0) {
      k.cloths(); const n = CLOTH * CLOTH, at = viewOf(() => new Float32Array(mem(), k.cloth_ptr(), caps.marks * n * POINT)), b = this.markBuf = new THREE.InterleavedBuffer(at(), POINT).setUsage(THREE.DynamicDrawUsage), g = new THREE.BufferGeometry(); Object.defineProperty(b, 'array', { get: at });
      const ix = new Uint32Array(caps.marks * (CLOTH - 1) * (CLOTH - 1) * 6); for (let m = 0, o = 0; m < caps.marks; m++) for (let j = 0; j < CLOTH - 1; j++) for (let i = 0; i < CLOTH - 1; i++) { const a = m * n + j * CLOTH + i; ix.set([a, a + CLOTH, a + 1, a + 1, a + CLOTH, a + CLOTH + 1], o); o += 6; }
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aP', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0); memory.add('game', at().byteLength + ix.byteLength);
      this.marks = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: CLOTH_VERT, fragmentShader: CLOTH_FRAG, uniforms: u, ...TWICE, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); put(this.marks, 'game_burnt', this.scene, 2);
    }
    if (caps.pieces > 0) {
      const m = this.bits = new THREE.InstancedMesh(scrap(), new THREE.MeshStandardMaterial({ color: 0x35312d, roughness: 0.7, metalness: 0.45, side: THREE.DoubleSide }), caps.pieces), v = viewOf(() => new Float32Array(mem(), k.bit_ptr(), caps.pieces * BIT));
      Object.defineProperty(m.instanceMatrix, 'array', { get: v }); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.name = 'game_blazebits'; m.count = 0; m.visible = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.layers.set(this.layer); this.scene.add(m); memory.add('game', v().byteLength);
    }
    this.k = k;
    if (deep) void this.join(this.at.composer!);
  }

  /** the pictures (2.4 MB), once: at the first fire, or when the game has nothing better to do */
  load(): Promise<void> {
    return (this.loading ??= (async () => {
      if (!this.caps.puffs) return;
      const base = `${import.meta.env.BASE_URL}fx/`, half = this.caps.small ? '_half' : '';
      const [t, j] = await Promise.all([loadKtx2(this.at.renderer, [`${base}fire_a${half}.ktx2`, `${base}fire_b${half}.ktx2`, `${base}fire_v.ktx2`], { color: [false, false, false], aniso: 1, array: true }), fetch(`${base}fire.json`).then((r) => r.json() as Promise<{ reach: number; books: number[] }>)]);
      if (this.gone) { for (const x of t.textures) x.dispose(); return; }
      [this.u.tA.value, this.u.tB.value, this.u.tV.value] = t.textures; this.u.uReach.value = j.reach; memory.add('game', t.gpuBytes);
      while (!this.k) await new Promise((ok) => setTimeout(ok, 30));
      this.k.set_books(Float32Array.from(j.books)); this.ready = true;
    })());
  }

  // ------------------------------------------------------------------ what happens
  /** a vehicle this snapshot: where it is, the box of its model in its own axes (x ahead, y up, z to its right; six numbers, least then most), its health record.
   *  Costs nothing for one that neither smokes nor burns */
  vehicle(slot: number, matrix: THREE.Matrix4, box: ArrayLike<number>, hl: ArrayLike<number>, at = 0): void {
    const k = this.k; if (!k || slot < 0 || slot > 15) return;
    const on = hl[at + SMOKE] > 0.02 || hl[at + FIRE] > 0.02 || hl[at + FUMES] > 0.02 || hl[at + GRIND] > 0.02;
    if (!on) { if (this.busy[slot]) { this.busy[slot] = 0; k.forget(slot); } return; }
    this.busy[slot] = 1; void this.load();
    const c = this.car(); c.set(matrix.elements); for (let i = 0; i < 6; i++) c[16 + i] = box[i]; for (let i = 0; i < HEALTH; i++) c[22 + i] = hl[at + i];
    k.vehicle(slot);
  }
  /** EV_BLAST: an explosion at (x east, height, y north); `strength` 1 is a car's tank; `slot`: whose (-1: nobody's, and the ground burns on).
   *  `walls`: what stands near it, eight times (how far or -1, its way out nx east, nz south), way i being i eighths of a turn from east towards south, from 0.9 m over the blast */
  blast(x: number, height: number, y: number, strength = 1, slot = -1, walls?: Float32Array): void {
    const k = this.k; if (!k) return; void this.load(); k.blast(x, height, -y, strength, slot);
    const w = this.at.wall, r = Math.cbrt(strength), f = this.found; if (!w && !walls) return;
    // soot on what stands close: the nearest wall each of eight ways (way i: (i / 8) of a turn from east towards south, from 0.9 m over the blast)
    for (let i = 0, last = -1; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), far = 5.5 * r;
      if (walls) { f[0] = walls[i * 3]; f[1] = walls[i * 3 + 1]; f[2] = walls[i * 3 + 2]; if (!(f[0] >= 0 && f[0] <= far)) continue; } else if (!w!(x, height + 0.9, -y, dx, dz, far, f)) continue;
      if (-(dx * f[1] + dz * f[2]) < 0.75) continue; const key = Math.round(Math.atan2(f[2], f[1]) * 3); if (key === last) continue; last = key;
      
      // (with no picture of the depth nothing cuts it off at the wall's top: it is kept to what any wall has)
      const wide = (3.1 - 0.25 * f[0]) * r, half = this.at.composer ? wide : Math.min(wide, 1.15);
      k.mark(x + dx * f[0], height + half - 0.6, -y + dz * f[0], half, Math.max(0.25, 1 - f[0] / (6 * r)), f[1], f[2]);
    }
  }
  /** EV_CATCH where no vehicle's record says it burns (spilt petrol, a bin): how wide (m), how long (s) */
  catchFire(x: number, height: number, y: number, wide = 1, secs = 12): void { const k = this.k; if (!k) return; void this.load(); k.catch(x, height, -y, wide, secs); }
  /** EV_SPARK: metal on the road at (x, height, y), going (vx east, vz south) m/s, how hard 0 .. 1 */
  spark(x: number, height: number, y: number, vx: number, vz: number, hard = 1): void { this.k?.spark(x, height, -y, vx, vz, hard); }
  /** all of it gone at once; `seed` fixes what comes next (the playground's scrub) */
  clear(seed = 1): void { this.k?.clear(seed); this.busy.fill(0); }

  // ------------------------------------------------------------------ a frame
  /** once a frame: everything moved on by `dt` s, and what is seen of it from `camera`; `night` 0 .. 1 */
  update(dt: number, camera: THREE.PerspectiveCamera, night: number): void {
    const k = this.k; if (!k) return;
    const e = this.eye(), m = camera.matrixWorld.elements, u = this.u, sun = this.at.sun();
    u.uSunDir.value.copy(sun.position); if (sun.target) u.uSunDir.value.sub(sun.target.position); u.uSunDir.value.normalize();   // (three's SunLight has no target: where it stands is its way)
    e[0] = m[12]; e[1] = m[13]; e[2] = m[14]; e[3] = -m[8]; e[4] = -m[9]; e[5] = -m[10]; e[6] = m[0]; e[7] = m[1]; e[8] = m[2]; e[9] = m[4]; e[10] = m[5]; e[11] = m[6];
    e[13] = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / camera.zoom; e[12] = e[13] * camera.aspect;
    e[14] = u.uSunDir.value.x; e[15] = u.uSunDir.value.y; e[16] = u.uSunDir.value.z; windVelocity2(this.blow); e[17] = this.blow.x; e[18] = this.blow.y; e[19] = 0.45 + 0.55 * night;
    const t = performance.now(); k.step(dt); const o = this.out(), any = o[O.any] > 0, seen = this.seen; seen.step = performance.now() - t; this.view = camera;
    // the marks stay when all else has gone
    if (o[O.laid] !== this.laidAt) { this.laidAt = o[O.laid]; if (this.markBuf) this.markBuf.needsUpdate = true; u.uAt.value.set(o[O.ox], 0, o[O.oz]); if (this.bits) { this.bits.position.copy(u.uAt.value); this.bits.updateMatrix(); this.bits.matrixWorldNeedsUpdate = true; } }
    const n = seen.marks = o[O.marks]; if (this.marks) { this.marks.visible = this.ready && n > 0; const g = this.marks.geometry; if ((g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) (g as THREE.InstancedBufferGeometry).instanceCount = n; else g.setDrawRange(0, n * (CLOTH - 1) * (CLOTH - 1) * 6); }
    if (!any) {
      seen.puffs = seen.sparks = seen.lights = 0; if (this.puffs) this.puffs.visible = false; if (this.sparks) this.sparks.visible = false;
      if (this.pass) this.pass.enabled = this.ready && n > 0 || this.warm > 0;
      // (drawn with nothing to show, once the pictures are there: the shimmer's program, and with no pass of its own the smoke's; the scraps', which the view leaves out, compiled ahead)
      const first = this.ready && this.warm > 0; if (this.bits && first && this.warm > 1) void this.at.renderer.compileAsync(this.bits, camera, this.scene); if (this.shake) this.shake.enabled = first; if (first && !this.deep) this.first();
      if (n > 0 && this.pass) this.lens(camera, night); return;
    }
    u.uTime.value += dt; u.uAt.value.set(o[O.ox], 0, o[O.oz]);
    const np = seen.puffs = this.ready ? o[O.puffs] : 0, ns = seen.sparks = o[O.sparks], nb = seen.pieces = o[O.bits], nl = seen.lights = o[O.lights];
    if (this.puffs) { this.puffs.visible = np > 0; this.puffs.geometry.instanceCount = np; if (np) { this.puffBuf.clearUpdateRanges(); this.puffBuf.addUpdateRange(0, np * PUFF); this.puffBuf.needsUpdate = true; } }
    if (this.sparks) { this.sparks.visible = ns > 0; this.sparks.geometry.instanceCount = ns; if (ns) { this.sparkBuf!.clearUpdateRanges(); this.sparkBuf!.addUpdateRange(0, ns * SPARK); this.sparkBuf!.needsUpdate = true; } }
    if (this.bits) { this.bits.visible = nb > 0; this.bits.count = nb; if (o[O.bitsMoved] > 0) { this.bits.position.copy(u.uAt.value); this.bits.updateMatrix(); this.bits.matrixWorldNeedsUpdate = true; this.bits.instanceMatrix.needsUpdate = true; } }
    if (nl && this.at.lights) this.at.lights(this.lit().subarray(0, nl * LIGHT));
    if (night > 0.5 && this.at.lamp && o[O.asks] > 0) { const a = this.ask(), p = this.p; k.told(this.at.lamp(p.set(a[0] + o[O.ox], a[1], a[2] + o[O.oz])), this.at.lamp(p.set(a[3] + o[O.ox], a[4], a[5] + o[O.oz]))); }
    this.lens(camera, night);
    if (this.pass) { this.pass.enabled = np > 0 || ns > 0 || n > 0 || this.warm > 0; this.rect.set(Math.max(-1, o[O.x0]), Math.max(-1, o[O.y0]), Math.min(1, o[O.x1]), Math.min(1, o[O.y1])); }
    if (this.shake) this.hot(camera, o, nl);
  }
  /** what every draw needs of the light and the view */
  private lens(c: THREE.PerspectiveCamera, night: number): void {
    const u = this.u, sun = this.at.sun(), h = this.at.hemi(), fog = this.at.fog();
    u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI); u.uSkyCol.value.copy(h.color).multiplyScalar(h.intensity / Math.PI); u.uGroundCol.value.copy(h.groundColor).multiplyScalar(h.intensity / Math.PI); u.uGroundCol.value.r += u.uSunCol.value.r * 0.09; u.uGroundCol.value.g += u.uSunCol.value.g * 0.08; u.uGroundCol.value.b += u.uSunCol.value.b * 0.065;
    if (fog) u.uFog.value.copy(fog); else u.uFog.value.copy(u.uSkyCol.value); u.uHaze.value = this.at.haze.value;
    u.uLamp.value.setRGB(0.9, 0.72, 0.46).multiplyScalar(night);
    // (a flame is as bright by day as by night; the eye opens wider at night, and the grade with it)
    u.uGlow.value = 7.5 - 3.9 * night; u.uFireLight.value = 3.6 + 2.6 * night; u.uBright.value = 6.5 - 2.9 * night;
    u.uNF.value.set(c.near, c.far); u.uInv.value.copy(c.matrixWorld); const s = this.at.renderer.getDrawingBufferSize(u.uRes.value as THREE.Vector2); u.uPx.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / c.zoom / s.y;
  }

  // ------------------------------------------------------------------ with a post chain
  private async join(c: EffectComposer): Promise<void> {
    const { Pass, EffectPass } = await import('postprocessing'); if (this.gone) return;
    const me = this, u = this.u, { caps } = this, tri = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), flat = new THREE.Camera(), step = caps.scale >= 0.99 ? 1 : 2; u.uStep.value = step;
    const half = this.half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const over = new THREE.Mesh(tri, new THREE.ShaderMaterial({ vertexShader: OVER_VERT, fragmentShader: OVER_FRAG, uniforms: { ...u, tHalf: { value: half.texture }, uRect: { value: this.rect } }, defines: step === 1 ? { FULL: '' } : {}, ...OVER })); over.frustumCulled = false; // core: laid over the picture itself
    const top = new THREE.Scene(); top.add(over); const black = new THREE.Color(0, 0, 0), was = new THREE.Color();
    class BlazePass extends Pass {
      constructor() { super('BlazePass'); this.needsDepthTexture = true; this.needsSwap = false; }
      override setDepthTexture(t: THREE.Texture): void { u.tDepth.value = t; }
      override setSize(w: number, h: number): void { const a = Math.max(1, Math.ceil(w / step)), b = Math.max(1, Math.ceil(h / step)); half.setSize(a, b); memory.add('game', a * b * 8 - me.held); me.held = a * b * 8; }
      override render(r: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget): void {
        const cam = me.view; if (!cam || !me.ready) return;
        if (me.warm > 0) me.first();
        const info = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
        if (me.marks?.visible) { r.setRenderTarget(into); r.render(me.laid, cam); } // core: into the picture the chain hands it
        if (me.puffs?.visible) {
          const q = me.rect, w = half.width, h = half.height, x = Math.floor((q.x * 0.5 + 0.5) * w), y = Math.floor((q.y * 0.5 + 0.5) * h), x1 = Math.ceil((q.z * 0.5 + 0.5) * w), y1 = Math.ceil((q.w * 0.5 + 0.5) * h);
          if (x1 > x && y1 > y) {
            half.scissorTest = true; half.scissor.set(x, y, x1 - x, y1 - y); r.setRenderTarget(half); // core: the air's own small picture, drawn only while something is in it and only where that is
            r.getClearColor(was); const a = r.getClearAlpha(); r.setClearColor(black, 0); r.clear(true, false, false); r.setClearColor(was, a); r.render(me.air, cam);
            r.setRenderTarget(into); r.render(top, flat); // core: into the picture the chain hands it
          }
        }
        if (me.sparks?.visible) { r.setRenderTarget(into); r.render(me.glints, cam); } // core: into the picture the chain hands it
        r.shadowMap.autoUpdate = info;
      }
    }
    const p = this.pass = new BlazePass(); const size = this.at.renderer.getDrawingBufferSize(new THREE.Vector2()); p.setSize(size.x, size.y);
    const own: Pass[] = [p];
    if (caps.shimmer) {
      const mat = new THREE.ShaderMaterial({ vertexShader: OVER_VERT, fragmentShader: SHAKE_FRAG, uniforms: { ...u, tPic: { value: null }, uHot: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uRing: { value: new THREE.Vector4(0, 0, 0, 0) }, uAspect: { value: 1 }, uRect: { value: new THREE.Vector4(-1, -1, 1, 1) } }, depthTest: false, depthWrite: false }), q = new THREE.Mesh(tri, mat), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); // core: the whole picture
      class ShakePass extends Pass {
        constructor() { super('BlazeShakePass'); this.needsDepthTexture = true; this.needsSwap = true; this.enabled = false; }
        readonly of = mat.uniforms;
        override setDepthTexture(): void { /* (the other pass has it) */ }
        override render(r: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget): void { mat.uniforms.tPic.value = from.texture; r.setRenderTarget(to); r.render(s, flat); } // core: into the picture the chain hands it
      }
      own.push(this.shake = new ShakePass());
    }
    // just before the first of the effects, whoever else has joined meanwhile (src/render/shore/beach.ts does the same)
    const first = c.passes.findIndex((x) => x instanceof EffectPass); own.forEach((x, i) => c.addPass(x, first < 0 ? undefined : first + i));
    this.off = () => { for (const x of own) c.removePass(x); half.dispose(); tri.dispose(); };
  }
  /** each program drawn once with nothing to show, when the pictures have come: a card's first draw waits for its program */
  private first(): void { this.warm--; for (const m of [this.puffs, this.sparks, this.marks]) if (m) { m.visible = true; const g = m.geometry as THREE.InstancedBufferGeometry; if (g.isInstancedBufferGeometry && !g.instanceCount) g.instanceCount = 1; } this.rect.set(-1, -1, -0.98, -0.98); }
  /** where the air shakes, on the screen */
  private hot(c: THREE.PerspectiveCamera, o: Float64Array, nl: number): void {
    const f = (this.shake as unknown as { of: { uHot: { value: THREE.Vector4[] }; uRing: { value: THREE.Vector4 }; uAspect: { value: number } } }).of, l = this.lit(), p = this.p, tall = Math.tan(THREE.MathUtils.degToRad(c.fov * 0.5)); let n = 0;
    for (const h of f.uHot.value) h.z = 0;
    for (let i = 0; i < nl && n < 4; i++) { const a = i * LIGHT, pow = l[a + 8] / 9100; if (pow < 0.12) continue; p.set(l[a], l[a + 1], l[a + 2]).applyMatrix4(c.matrixWorldInverse); const d = -p.z; if (d < 1 || d > 60) continue; p.applyMatrix4(c.projectionMatrix); f.uHot.value[n++].set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.min(0.6, (1.4 * Math.min(2, pow ** 0.4)) / (d * tall)), d - 0.6); }
    const t = o[O.shockT], s = o[O.shockS]; f.uRing.value.w = 0;
    if (t < 0.28) { p.set(o[O.shock] + o[O.ox], o[O.shock + 1] + 0.6, o[O.shock + 2] + o[O.oz]).applyMatrix4(c.matrixWorldInverse); const d = -p.z; if (d > 1 && d < 160) { p.applyMatrix4(c.projectionMatrix); const r = (2 + t * 95) * Math.cbrt(s); f.uRing.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, r / (2 * d * tall), 0.018 * (1 - t / 0.28) * Math.min(1, 14 / d)); } }
    f.uAspect.value = c.aspect; this.shake!.enabled = n > 0 || f.uRing.value.w > 0;
  }

  dispose(): void {
    this.gone = true; this.off?.(); for (const m of [this.puffs, this.sparks, this.marks, this.bits]) if (m) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.bits?.dispose(); this.u.tA.value?.dispose(); this.u.tB.value?.dispose(); this.u.tV.value?.dispose(); this.k?.free(); this.k = null;
  }
}
