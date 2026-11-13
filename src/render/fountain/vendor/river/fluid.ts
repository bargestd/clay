// A real 3D particle fluid at the foot of the biggest fall: FLIP (Zhu & Bridson 2005) on the GPU in WebGL2 fragment
// passes, in a box round where the fall lands (`Quality.waterFluid`: particles; 0 = none). The fall pours into it from
// the box's top at the speed it has there; the water folds, heaps, splashes and runs back down, and is drawn as a
// surface (screen-space fluid: spheres' depth, a bilateral blur, normals from the blurred depth, refraction and
// reflection; white where the water is full of air). It shows only where it stands above the river's own surface (its
// depth is tested against the frame's), and fades out toward the box's sides, so it rises out of the river. With it,
// the plunge pools' old simulation is off (water.ts, SIM_ON; `Quality.waterSimOn` 0): this is the moving water at the
// fall's foot.
//
// The simulation, a step (1/120 s; one or two a frame, stepped only while the box is in view):
//   1. particles to grid: each particle drawn as a 3x3 point into 3 slices of a staggered (MAC) grid laid out in 2D,
//      added up: the weighted velocity and the weights a face, and the particles a cell (float blending)
//   2. normalise, gravity, walls (the box's sides and floor, and the ground inside it), a sponge in a band at the sides
//   3. divergence (less where particles have packed too densely: the volume is kept)
//   4. pressure: Jacobi, warm-started
//   5. subtract the pressure's gradient
//   6. grid to particles (FLIP 0.95: the change on the grid added to the particle's own velocity), then moved, kept in
//      the box and above the ground; the fall's particles (a fifth) go back to the top once they have sunk
// Positions and velocities are in cells (the box's own frame: x across the fall, y up, z downstream).
import * as THREE from 'three';
import type { FallOut } from './build';
import { TINTS } from './model';

export const STEP = 1 / 120;
export const PW = 256;

/** what can be tuned (the panel's fall foot > fluid debug). Live: read every step and frame. `box` ones take a
 *  rebuild (the cell's size and the particles' first packing follow from them). The defaults are the tuned look. */
export interface FluidTune {
  // the simulation
  paused: boolean;
  /** slow motion (or faster): the sim's clock against the frame's */
  timeScale: number;
  maxSteps: number;
  pressureIters: number;
  /** FLIP against PIC: 1 all FLIP (lively, noisy), 0 all PIC (smooth, viscous) */
  flip: number;
  /** how hard the packing is kept at rest (x a tenth of the error put right a step) */
  density: number;
  /** x 9.81 m/s² */
  gravity: number;
  /** m/s² upward on water full of air, under the surface */
  buoyancy: number;
  /** how hard the sides are eased toward the river's current, and how wide that band is (of the box's width) */
  sponge: number;
  spongeWidth: number;
  /** the pool's current, x the river's flow */
  current: number;
  /** the fastest a particle moves, in cells a step */
  vmax: number;
  /** m/s over which the water takes air (white), and how long it keeps it (s) */
  whiteSpeed: number;
  whiteFade: number;
  // the fall pouring in
  /** the fall's speed into the box at most (m/s; a broken sheet's speed) */
  inletSpeed: number;
  /** x the fall's half-width */
  inletWidth: number;
  /** m along the flow */
  inletThickness: number;
  /** x the fall's own scatter */
  inletJitter: number;
  /** s: how long a fall's particle lives in the pool before it is taken away again */
  jetLife: number;
  /** 1/s: how fast the fall's water, once under the surface, gives up its speed to the pool's current. A broken
   *  sheet full of air loses its energy in turbulence as it goes in (the boil wells up at its foot); undamped, solid
   *  water at 12 m/s hit the floor of the 1.5 m pool and shot out along the surface at 4-5 m/s, scouring a trough a
   *  metre deep in front of the curtain and heaping the water behind it and at the box's far end */
  impactDamp: number;
  // the box (rebuild)
  ppc: number;
  jetFraction: number;
  /** m of water and air in the box */
  poolDepth: number;
  air: number;
  /** m: how far under the river's level the pool rests */
  restBelow: number;
  /** m across past the fall's width, behind where it lands, and downstream of it */
  margin: number;
  back: number;
  fwd: number;
  // the drawing
  /** each particle's sphere, x the cell */
  radius: number;
  /** a sphere's size on the screen at most (of the half-size target's height) */
  maxPx: number;
  blurPasses: number;
  /** x the cell, and the depth that still counts as the same surface (x the cell) */
  blurRadius: number;
  blurSigma: number;
  /** the blur's reach at most, texels */
  blurMaxPx: number;
  /** coverage under which a pixel is dropped, and over which it is solid */
  coverMin: number;
  coverFull: number;
  /** the water's thickness as it reads (x) */
  thickness: number;
  /** drawn over the river's own surface where it dips under it (else hidden by it) */
  overRiver: boolean;
  /** shows only water standing clear of the river: from lo to hi cells over its level */
  levelFade: boolean;
  levelFadeLo: number;
  levelFadeHi: number;
  /** fades in from the box's sides: starting this many cells in, over this fraction of the box */
  sideFade: boolean;
  sideInset: number;
  sideWidth: number;
  /** the water behind the fall's curtain hidden */
  curtainHide: boolean;
  /** how white the water round the fall's foot is drawn */
  footWhite: number;
  /** the fall's water still falling not drawn (the sheet is that), under this fraction of its speed */
  hideFalling: boolean;
  fallV: number;
}

export const FLUID_DEFAULTS: Readonly<FluidTune> = Object.freeze({
  paused: false, timeScale: 1, maxSteps: 3, pressureIters: 40, flip: 0.95, density: 1, gravity: 1, buoyancy: 12, sponge: 0.06, spongeWidth: 0.12,
  current: 0.6, vmax: 0.9, whiteSpeed: 2.2, whiteFade: 1.3,
  inletSpeed: 12, inletWidth: 1, inletThickness: 0.5, inletJitter: 1, jetLife: 0.45, impactDamp: 25,
  ppc: 4, jetFraction: 0.2, poolDepth: 1.5, air: 3, restBelow: 0.1, margin: 3.4, back: 2.2, fwd: 5.6,
  radius: 0.62, maxPx: 0.08, blurPasses: 2, blurRadius: 2.2, blurSigma: 1.6, blurMaxPx: 14, coverMin: 0.12, coverFull: 0.45, thickness: 0.6,
  overRiver: false, levelFade: true, levelFadeLo: 0.35, levelFadeHi: 1.3, sideFade: true, sideInset: 2.5, sideWidth: 0.22, curtainHide: true,
  footWhite: 0.9, hideFalling: true, fallV: 0.55,
});
/** the keys that take a rebuild */
export const FLUID_BOX_KEYS: readonly (keyof FluidTune)[] = ['ppc', 'jetFraction', 'poolDepth', 'air', 'restBelow', 'margin', 'back', 'fwd'];

/** what the surface pass shows: the water as it is, or one of its buffers in false colour */
export const FLUID_VIEWS = ['shaded', 'why hidden', 'sphere depth', 'blurred depth', 'coverage', 'normals', 'white', 'thickness', 'none'] as const;
export type FluidView = (typeof FLUID_VIEWS)[number];

export const HEAD = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D;
`;

// the grid's nodes (0..N on each axis) laid out in 2D: slices of z side by side
export const GRID = /* glsl */ `
  uniform ivec3 uN;
  uniform sampler2D uGround;
  ivec2 tx(ivec3 c) { return ivec2(c.z * (uN.x + 1) + c.x, c.y); }
  ivec3 nodeOf(ivec2 f) { int k = f.x / (uN.x + 1); return ivec3(f.x - k * (uN.x + 1), f.y, k); }
  bool solid(ivec3 c) {
    if (c.x < 0 || c.z < 0 || c.x >= uN.x || c.z >= uN.z || c.y < 0) return true;
    if (c.y >= uN.y) return false;
    return float(c.y) + 0.5 < texelFetch(uGround, ivec2(c.x, c.z), 0).r;
  }
`;

// a false-colour ramp (Turbo, Google 2019), sRGB
export const TURBO = /* glsl */ `
  vec3 turbo(float x) {
    x = clamp(x, 0.0, 1.0);
    vec4 v4 = vec4(1.0, x, x * x, x * x * x);
    vec2 v2 = v4.zw * v4.z;
    // (the polynomial dips a little under 0 near its ends: clamped, or pow() of it is NaN, which the bloom spreads)
    return clamp(vec3(dot(v4, vec4(0.13572138, 4.61539260, -42.66032258, 132.13108234)) + dot(v2, vec2(-152.94239396, 59.28637943)),
                dot(v4, vec4(0.09140261, 2.19418839, 4.84296658, -14.18503333)) + dot(v2, vec2(4.27729857, 2.82956604)),
                dot(v4, vec4(0.10667330, 12.64194608, -60.58204836, 110.36276771)) + dot(v2, vec2(-89.90310912, 27.34824973))), 0.0, 1.0);
  }
`;

export const QUAD_VERT = /* glsl */ `${HEAD}
  in vec3 position;
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// ---- 1. particles to grid
const P2G_VERT = /* glsl */ `${HEAD}${GRID}
  in vec3 position;
  uniform sampler2D uPos, uVel;
  uniform int uCount;
  uniform vec2 uGridSize;
  flat out vec3 vP; flat out vec3 vV; flat out int vK;
  void main() {
    int id = gl_VertexID % uCount, dz = gl_VertexID / uCount;
    ivec2 t = ivec2(id % ${PW}, id / ${PW});
    vec4 P = texelFetch(uPos, t, 0);
    vec3 p = P.xyz, v = texelFetch(uVel, t, 0).xyz;
    ivec3 b = ivec3(floor(p - 0.5));
    int k = b.z + dz;
    vP = p; vV = v; vK = k;
    // the nodes it reaches: on each axis b and b + 1, and b + 2 only when it lies in the lower half of its cell (the
    // component on that axis sits on the cell's face, the others at its middle). So the third slice only then, and a
    // 3 x 3 point only when x or y needs its third; else 2 x 2, on the corner between its four. (What is left out
    // would add nothing: the same sums, 28% fewer fragments added up)
    vec3 fr = p - floor(p);
    bool three = fr.x < 0.5 || fr.y < 0.5;
    gl_PointSize = three ? 3.0 : 2.0;
    gl_Position = vec4((vec2(float(k * (uN.x + 1) + b.x + 1), float(b.y + 1)) + (three ? 0.5 : 0.0)) / uGridSize * 2.0 - 1.0, position.x * 0.0, 1.0);
    // (asleep: a fall's particle waiting its turn; a slice out of the grid; or the third slice, not reached)
    if (P.w < 0.0 || k < 0 || k > uN.z || (dz == 2 && fr.z >= 0.5)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const P2G_FRAG = /* glsl */ `${HEAD}${GRID}
  flat in vec3 vP; flat in vec3 vV; flat in int vK;
  layout(location = 0) out vec4 oVW;
  layout(location = 1) out vec4 oW;
  float hat(float r) { return max(0.0, 1.0 - abs(r)); }
  void main() {
    ivec2 f = ivec2(gl_FragCoord.xy);
    int i = f.x - vK * (uN.x + 1);
    if (i < 0 || i > uN.x) discard;
    vec3 d = vP - vec3(float(i), float(f.y), float(vK));
    float wu = hat(d.x) * hat(d.y - 0.5) * hat(d.z - 0.5);
    float wv = hat(d.x - 0.5) * hat(d.y) * hat(d.z - 0.5);
    float ww = hat(d.x - 0.5) * hat(d.y - 0.5) * hat(d.z);
    float c = ivec3(floor(vP)) == ivec3(i, f.y, vK) ? 1.0 : 0.0;
    // (w: the particles' weight at the cell's centre, a smooth density: PPC at rest)
    oVW = vec4(wu * vV.x, wv * vV.y, ww * vV.z, hat(d.x - 0.5) * hat(d.y - 0.5) * hat(d.z - 0.5));
    oW = vec4(wu, wv, ww, c);
  }
`;

// ---- 2. normalise; gravity, walls, sponge. out0: the grid's velocity as transferred, out1: with the forces
const NORM_FRAG = /* glsl */ `${HEAD}${GRID}
  uniform sampler2D uVW, uW;
  uniform float uDt, uG, uSponge, uSpongeW, uCurrent;
  layout(location = 0) out vec4 oOld;
  layout(location = 1) out vec4 oNew;
  void main() {
    ivec2 f = ivec2(gl_FragCoord.xy);
    ivec3 c = nodeOf(f);
    vec4 a = texelFetch(uVW, f, 0), w = texelFetch(uW, f, 0);
    vec3 valid = step(1e-4, w.xyz);
    vec3 v = valid * a.xyz / max(w.xyz, 1e-4);
    oOld = vec4(v, 0.0);
    v.y -= uG * uDt * valid.y;
    // walls: a face is shut where either cell beside it is solid
    if (solid(c - ivec3(1, 0, 0)) || solid(c)) v.x = 0.0;
    if (solid(c - ivec3(0, 1, 0)) || solid(c)) v.y = 0.0;
    if (solid(c - ivec3(0, 0, 1)) || solid(c)) v.z = 0.0;
    // the sponge: at the box's sides the water is eased toward the river's own current (downstream, z), so waves die
    // there instead of coming back off the walls, and the pool drains the way the river runs
    vec3 q = vec3(c);
    float edge = min(min(q.x, float(uN.x) - q.x), min(q.z, float(uN.z) - q.z));
    float s = uSponge * (1.0 - smoothstep(0.0, float(uN.x) * uSpongeW + 2.0, edge));
    v = mix(v, vec3(0.0, 0.0, valid.z * uCurrent), s);
    if (solid(c - ivec3(0, 0, 1)) || solid(c)) v.z = 0.0;
    oNew = vec4(v, 0.0);
  }
`;

// ---- 3. divergence (r), fluid (g), solid (b)
const DIV_FRAG = /* glsl */ `${HEAD}${GRID}
  uniform sampler2D uV, uW, uVW;
  uniform float uDens, uPPC;
  out vec4 o;
  // 1: water, 0: air, -1: solid
  float kind(ivec3 c) { if (solid(c)) return -1.0; if (c.y >= uN.y) return 0.0; return texelFetch(uW, tx(c), 0).w > 0.5 ? 1.0 : 0.0; }
  void main() {
    ivec2 f = ivec2(gl_FragCoord.xy);
    ivec3 c = nodeOf(f);
    if (c.x >= uN.x || c.y >= uN.y || c.z >= uN.z) { o = vec4(0.0); return; }
    bool so = solid(c);
    float n = texelFetch(uW, f, 0).w;
    if (so || n < 0.5) { o = vec4(0.0, 0.0, so ? 1.0 : 0.0, 0.0); return; }
    vec3 v = texelFetch(uV, f, 0).xyz;
    float div = texelFetch(uV, tx(c + ivec3(1, 0, 0)), 0).x - v.x
              + texelFetch(uV, tx(c + ivec3(0, 1, 0)), 0).y - v.y
              + texelFetch(uV, tx(c + ivec3(0, 0, 1)), 0).z - v.z;
    // the volume kept: packed tighter than at rest, pushed apart; inside the water (water all round), looser than at
    // rest, drawn together (one-sided, the noise in the packing only ever pushed apart, and the water swelled)
    float rho = texelFetch(uVW, f, 0).w / uPPC;
    float k0 = kind(c + ivec3(1, 0, 0)), k1 = kind(c - ivec3(1, 0, 0)), k2 = kind(c + ivec3(0, 1, 0)), k3 = kind(c - ivec3(0, 1, 0)), k4 = kind(c + ivec3(0, 0, 1)), k5 = kind(c - ivec3(0, 0, 1));
    bool inside = min(min(min(k0, k1), min(k2, k3)), min(k4, k5)) > 0.5;
    bool walled = min(min(min(k0, k1), min(k2, k3)), min(k4, k5)) < -0.5;
    float e = inside ? clamp(rho - 1.0, -0.5, 1.0) : max(0.0, rho - (walled ? 1.25 : 1.0));
    div -= uDens * e;
    o = vec4(div, 1.0, 0.0, 0.0);
  }
`;

// ---- 4. pressure (Jacobi)
const PRES_FRAG = /* glsl */ `${HEAD}${GRID}
  uniform sampler2D uP, uD;
  out vec4 o;
  void nb(ivec3 c, inout float s, inout float n) {
    if (c.y >= uN.y) { n += 1.0; return; }
    if (solid(c)) return;
    n += 1.0;
    s += texelFetch(uP, tx(c), 0).r;
  }
  void main() {
    ivec2 f = ivec2(gl_FragCoord.xy);
    ivec3 c = nodeOf(f);
    vec4 d = texelFetch(uD, f, 0);
    if (d.g < 0.5) { o = vec4(0.0); return; }
    float s = 0.0, n = 0.0;
    nb(c + ivec3(1, 0, 0), s, n); nb(c - ivec3(1, 0, 0), s, n);
    nb(c + ivec3(0, 1, 0), s, n); nb(c - ivec3(0, 1, 0), s, n);
    nb(c + ivec3(0, 0, 1), s, n); nb(c - ivec3(0, 0, 1), s, n);
    o = vec4((s - d.r) / max(n, 1.0), 0.0, 0.0, 0.0);
  }
`;

// ---- 5. subtract the gradient
const PROJ_FRAG = /* glsl */ `${HEAD}${GRID}
  uniform sampler2D uV, uP;
  out vec4 o;
  float p(ivec3 c) { return (c.x < 0 || c.y < 0 || c.z < 0 || c.x >= uN.x || c.y >= uN.y || c.z >= uN.z) ? 0.0 : texelFetch(uP, tx(c), 0).r; }
  void main() {
    ivec2 f = ivec2(gl_FragCoord.xy);
    ivec3 c = nodeOf(f);
    vec3 v = texelFetch(uV, f, 0).xyz;
    float pc = p(c);
    bool sc = solid(c);
    ivec3 X = c - ivec3(1, 0, 0), Y = c - ivec3(0, 1, 0), Z = c - ivec3(0, 0, 1);
    v.x = (sc || solid(X)) ? 0.0 : v.x - (pc - p(X));
    v.y = (sc || solid(Y)) ? 0.0 : v.y - (pc - p(Y));
    v.z = (sc || solid(Z)) ? 0.0 : v.z - (pc - p(Z));
    o = vec4(v, 0.0);
  }
`;

// ---- 6. grid to particles, move, keep in, the fall's particles back to the top
const G2P_FRAG = /* glsl */ `${HEAD}${GRID}
  uniform sampler2D uPos, uVel, uOld, uNew, uW;
  uniform float uDt, uG, uTime, uVmax, uLevel, uLife, uWhiteSpeed, uWhiteFade, uBuoy, uCurrent, uRest, uFlip, uJitter, uImpact;
  uniform int uPool;
  // the fall: where its particles come in (cells), across half-width, thickness, velocity (cells/s)
  uniform vec3 uInlet, uInletV;
  uniform vec2 uInletSize;
  layout(location = 0) out vec4 oPos;
  layout(location = 1) out vec4 oVel;
  vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
  // one component off the staggered grid, only from faces that had particles near (else none: w = 0)
  void comp(int a, vec3 p, inout vec3 vN, inout vec3 vO, inout vec3 wsum) {
    vec3 off = vec3(0.5); off[a] = 0.0;
    vec3 g = p - off;
    ivec3 b = ivec3(floor(g));
    vec3 t = g - vec3(b);
    for (int k = 0; k < 8; k++) {
      ivec3 e = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
      ivec3 c = b + e;
      if (c.x < 0 || c.y < 0 || c.z < 0 || c.x > uN.x || c.y > uN.y || c.z > uN.z) continue;
      ivec2 f = tx(c);
      if (texelFetch(uW, f, 0)[a] < 1e-4) continue;
      vec3 wt = mix(1.0 - t, t, vec3(e));
      float w = wt.x * wt.y * wt.z;
      vN[a] += w * texelFetch(uNew, f, 0)[a];
      vO[a] += w * texelFetch(uOld, f, 0)[a];
      wsum[a] += w;
    }
  }
  void main() {
    ivec2 t = ivec2(gl_FragCoord.xy);
    int id = t.y * ${PW} + t.x;
    vec4 P = texelFetch(uPos, t, 0), V = texelFetch(uVel, t, 0);
    vec3 p = P.xyz, v = V.xyz;
    float age = P.w, white = V.w;
    bool jet = id >= uPool;
    if (jet) age += uDt;
    if (jet && age < 0.0) { oPos = vec4(p, age); oVel = V; return; }
    // a fall's particle that has sunk (or flown long enough) comes in again at the top
    // (absorbed once it is in the water and has slowed there: the box has no outflow, so the fall's water must go)
    // (or has run out of the box downstream)
    bool out_ = p.z > float(uN.z) - 1.5 && v.z > 0.0;
    if (jet && ((age > uLife && p.y < uLevel + 0.5 && dot(v, v) < uWhiteSpeed * uWhiteSpeed) || age > uLife * 4.0 || age < uDt || out_)) {
      vec3 r = h3(vec2(float(id) * 0.37 + 0.11, fract(uTime * 0.618) * 977.0));
      p = uInlet + vec3((r.x * 2.0 - 1.0) * uInletSize.x, -r.y * length(uInletV) * uDt, (r.z - 0.5) * uInletSize.y);
      vec3 j = h3(vec2(r.z * 311.0, float(id))) - 0.5;
      v = uInletV + j * vec3(0.08, 0.06, 0.12) * uJitter * length(uInletV);
      oPos = vec4(p, uDt * 2.0); oVel = vec4(v, 1.0);
      return;
    }
    // the box is open downstream: the pool's water that runs out of its far end comes in again spread through the
    // bottom half of the whole pool, at the river's pace. The volume is kept, and there is a current the way the river
    // runs (closed, the fall's push piled the water against the far wall and it ran back over the surface toward the
    // fall). (Put back in one strip behind the fall, it piled up there between the cliff and the curtain, a metre over
    // the river: a dark glassy mound under the fall)
    if (!jet && out_) {
      vec3 r = h3(vec2(float(id) * 0.71 + 0.3, fract(uTime * 0.371) * 613.0));
      p = vec3(0.3 + r.x * (float(uN.x) - 0.6), mix(0.3, uRest * 0.55, r.y), 0.3 + r.z * (float(uN.z) - 2.5));
      oPos = vec4(p, age); oVel = vec4(0.0, 0.0, uCurrent, 0.0);
      return;
    }
    vec3 vN = vec3(0.0), vO = vec3(0.0), ws = vec3(0.0);
    comp(0, p, vN, vO, ws); comp(1, p, vN, vO, ws); comp(2, p, vN, vO, ws);
    for (int a = 0; a < 3; a++) {
      if (ws[a] > 1e-5) {
        float pic = vN[a] / ws[a], dlt = pic - vO[a] / ws[a];
        v[a] = mix(pic, v[a] + dlt, uFlip);
      } else if (a == 1) v.y -= uG * uDt;
    }
    // the air the fall drives down: water full of it is lighter and rises (the boil a plunge pool heaps up)
    // (only under the surface at rest, easing off toward it: pushed on up to the river's level, which the pool stands
    // a little under, it lifted lumps of white water clear of the surface that floated off like cotton)
    v.y += uBuoy * white * uDt * (1.0 - smoothstep(uRest - 2.0, uRest - 0.5, p.y));
    // the fall's water, once it is under the surface, gives up its speed to the pool's current (impactDamp): it wells
    // up where it lands and goes off downstream with the pool, as a broken sheet does, not on to the floor and out
    if (jet) v = mix(v, vec3(0.0, 0.0, uCurrent), 1.0 - exp(-uDt * uImpact * smoothstep(uLevel, uLevel - 1.0, p.y)));
    float sp = length(v);
    if (sp > uVmax) v *= uVmax / sp;
    p += v * uDt;
    // kept in the box and over the ground
    vec3 lo = vec3(0.02), hi = vec3(uN) - 0.02;
    if (p.x < lo.x || p.x > hi.x) { p.x = clamp(p.x, lo.x, hi.x); v.x = 0.0; }
    if (p.z < lo.z || p.z > hi.z) { p.z = clamp(p.z, lo.z, hi.z); v.z = 0.0; }
    if (p.y > hi.y) { p.y = hi.y; v.y = min(v.y, 0.0); }
    float gh = max(texelFetch(uGround, ivec2(clamp(ivec2(floor(p.xz)), ivec2(0), uN.xz - 1)), 0).r, 0.0) + 0.02;
    if (p.y < gh) { p.y = gh; v.y = max(v.y, 0.0); }
    // the air beaten into it: white where it runs fast, fading
    white = max(white * exp(-uDt / uWhiteFade), clamp((sp - uWhiteSpeed) / (uWhiteSpeed * 2.0), 0.0, 1.0));
    oPos = vec4(p, age); oVel = vec4(v, white);
  }
`;

// ---- drawing: each particle a sphere's depth (and its white) into a half-size target
const SPRITE_VERT = /* glsl */ `${HEAD}
  in vec3 position;
  uniform sampler2D uPos, uVel;
  uniform mat4 modelViewMatrix, projectionMatrix;
  uniform float uR, uH, uMaxPx, uFallV, uFootWhite;
  uniform int uPool;
  // the fall's foot (cells): where it lands along the box, the surface at rest, its middle across, its half width
  uniform vec4 uFoot;
  uniform vec2 uFootZ;
  out float vZ; out float vR; out float vWhite;
  void main() {
    ivec2 t = ivec2(gl_VertexID % ${PW}, gl_VertexID / ${PW});
    vec4 P = texelFetch(uPos, t, 0);
    vec4 V = texelFetch(uVel, t, 0);
    vec4 mv = modelViewMatrix * vec4(P.xyz + position * 0.0, 1.0);
    gl_Position = projectionMatrix * mv;
    vZ = -mv.z; vR = uR; vWhite = V.w;
    // (round the fall's foot and behind its curtain the water is beaten white, however slow it runs there: drawn
    // clear, the water heaped between the curtain and the cliff was a dark glass mound under the fall. For the
    // drawing only: as air in the simulation it would rise and heap it higher)
    // (white as far out as the boil wells up: to uFootZ cells past the curtain, fading over the rest)
    float foot = (1.0 - smoothstep(uFoot.x + uFootZ.x, uFoot.x + uFootZ.y, P.z)) * smoothstep(uFoot.y - 3.0, uFoot.y - 0.5, P.y)
               * (1.0 - smoothstep(uFoot.w, uFoot.w + 3.0, abs(P.x - uFoot.z)));
    vWhite = max(vWhite, uFootWhite * foot);
    gl_PointSize = min(uMaxPx, 2.0 * uR * projectionMatrix[1][1] * uH * 0.5 / max(vZ, 0.05));
    // (the fall's water still falling is the fall's sheet, drawn already: it shows once it has struck and slowed)
    bool falling = gl_VertexID >= uPool && V.y < -uFallV;
    if (P.w < 0.0 || vZ < 0.05 || falling) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const DEPTH_FRAG = /* glsl */ `${HEAD}
  uniform sampler2D uOpaque;
  in float vZ; in float vR; in float vWhite;
  out vec4 o;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(q, q);
    if (r2 > 1.0) discard;
    float z = vZ - sqrt(1.0 - r2) * vR;
    if (z > texelFetch(uOpaque, ivec2(gl_FragCoord.xy), 0).a) discard;
    o = vec4(z, vWhite, 1.0, 0.0);
  }
`;

// a bilateral blur of the depth (separable), keeping edges between near and far water; the coverage blurred too
const BLUR_FRAG = /* glsl */ `${HEAD}
  uniform sampler2D uSrc;
  uniform ivec2 uDir;
  uniform float uPxR, uZRef, uSigma, uMaxR;
  out vec4 o;
  void main() {
    ivec2 f = ivec2(gl_FragCoord.xy), sz = textureSize(uSrc, 0);
    vec4 c = texelFetch(uSrc, f, 0);
    bool has = c.b > 0.01;
    float zc = has ? c.r : uZRef;
    float R = clamp(uPxR / zc, 1.0, uMaxR), stp = R / 7.0;
    float sw = 0.0, cov = 0.0, zw = 0.0, z = 0.0, wh = 0.0;
    for (int k = -7; k <= 7; k++) {
      ivec2 g = clamp(f + uDir * int(round(float(k) * stp)), ivec2(0), sz - 1);
      vec4 s = texelFetch(uSrc, g, 0);
      float x = float(k) / 7.0, w = exp(-x * x * 2.0);
      sw += w;
      cov += w * s.b;
      if (s.b <= 0.01) continue;
      float dz = has ? (s.r - zc) / uSigma : 0.0;
      float wr = w * s.b * exp(-dz * dz);
      zw += wr; z += wr * s.r; wh += wr * s.g;
    }
    o = zw > 0.0 ? vec4(z / zw, wh / zw, cov / sw, 0.0) : vec4(0.0, 0.0, 0.0, 0.0);
  }
`;

// the surface over the frame (full size): normals from the blurred depth, lit; its depth written
const COMP_FRAG = /* glsl */ `${HEAD}${TURBO}
  uniform sampler2D uSurf, uRefr;
  uniform samplerCube uEnv;
  uniform vec2 uRes, uHalf;
  uniform mat4 uProj, uViewInv, uBoxInv;
  uniform vec3 uCam, uSunDir, uSunCol, uSkyCol, uBox, uTint;
  // the river's colour: what its water scatters back, and its foam's (fluid.ts takes them from the fall's river's tint)
  uniform vec3 uScat, uFoamTint;
  uniform float uLevelLocal, uFadeCells, uSideInset, uThick;
  // how much of it is drawn (FluidBox.look.surface: the boil's froth, boil.ts, draws the water standing over the
  // river in its stead)
  uniform float uSurface;
  uniform vec2 uLevelFade, uCover;
  // the debug views (FLUID_VIEWS: 0 the water as it is), and the depths their ramp spans
  uniform int uView;
  uniform vec2 uZRange;
  // where the fall's curtain comes down (cells along the box)
  uniform float uCurtainZ;
  out vec4 o;
  // the half-size surface, bilinear among the texels that hold water
  vec4 surf(vec2 hp) {
    vec2 b = floor(hp - 0.5), t = hp - 0.5 - b;
    ivec2 B = ivec2(b), mx = textureSize(uSurf, 0) - 1;
    vec4 s = vec4(0.0); float ws = 0.0, cov = 0.0;
    for (int k = 0; k < 4; k++) {
      ivec2 e = ivec2(k & 1, k >> 1);
      vec4 v = texelFetch(uSurf, clamp(B + e, ivec2(0), mx), 0);
      float w = (e.x == 1 ? t.x : 1.0 - t.x) * (e.y == 1 ? t.y : 1.0 - t.y);
      cov += w * v.b;
      if (v.r <= 0.0) continue;
      s += w * v; ws += w;
    }
    return ws > 0.0 ? vec4(s.r / ws, s.g / ws, cov, 1.0) : vec4(0.0);
  }
  vec3 viewPos(vec2 uv, float z) {
    vec2 ndc = uv * 2.0 - 1.0;
    return vec3((ndc.x + uProj[2][0]) * z / uProj[0][0], (ndc.y + uProj[2][1]) * z / uProj[1][1], -z);
  }
  void main() {
    vec2 uv = gl_FragCoord.xy / uRes, hp = uv * uHalf;
    vec4 s = surf(hp);
    if (s.w <= 0.0 || (s.b < uCover.x && uView != 1 && uView != 4)) discard;
    vec3 P = viewPos(uv, s.r);
    // normal: the nearer of the two sides each way (no smearing across an edge)
    vec2 du = vec2(1.0, 0.0), dv = vec2(0.0, 1.0);
    vec4 r = surf(hp + du), l = surf(hp - du), u = surf(hp + dv), d = surf(hp - dv);
    vec3 pr = r.w > 0.0 ? viewPos((hp + du) / uHalf, r.r) - P : vec3(1e9);
    vec3 pl = l.w > 0.0 ? P - viewPos((hp - du) / uHalf, l.r) : vec3(1e9);
    vec3 pu = u.w > 0.0 ? viewPos((hp + dv) / uHalf, u.r) - P : vec3(1e9);
    vec3 pd = d.w > 0.0 ? P - viewPos((hp - dv) / uHalf, d.r) : vec3(1e9);
    vec3 dx = abs(pr.z) < abs(pl.z) ? pr : pl, dy = abs(pu.z) < abs(pd.z) ? pu : pd;
    vec3 nV = (dx.x > 1e8 || dy.x > 1e8) ? vec3(0.0, 0.0, 1.0) : normalize(cross(dx, dy));
    vec3 N = normalize(mat3(uViewInv) * nV);
    vec3 W = (uViewInv * vec4(P, 1.0)).xyz;
    vec3 V = normalize(uCam - W);
    if (dot(N, V) < 0.0) N = normalize(N - 1.1 * dot(N, V) * V);
    // fades: toward the box's sides, and down into the river's own surface (only water standing clear of the river
    // shows: the boil, crests, what is thrown; at its level the river's own surface and foam are the better picture)
    vec3 L = (uBoxInv * vec4(W, 1.0)).xyz;
    float edge = min(min(L.x, uBox.x - L.x), min(L.z, uBox.z - L.z));
    // (the side fade starts a few cells in: what the curtain throws back spills round its two ends and piles a little
    // against the box's side walls, drawn as glassy lumps there)
    // (behind the curtain, between it and the cliff, the water the fall throws back heaps up against the rock: hidden
    // there by the fall itself, and drawn it was a flat ledge with a ruled edge along the fall's foot)
    float fC = smoothstep(uCover.x, max(uCover.y, uCover.x + 1e-3), s.b);
    float fS = uFadeCells > 0.0 ? smoothstep(uSideInset, uFadeCells + uSideInset, edge) : 1.0;
    float fL = smoothstep(uLevelLocal + uLevelFade.x, uLevelLocal + max(uLevelFade.y, uLevelFade.x + 1e-3), L.y);
    float fK = smoothstep(uCurtainZ - 1.5, uCurtainZ + 0.5, L.z);
    float a = fC * fS * fL * fK;
    // (its thickness: from its front to what stands behind it, the frame's copy before the water, at most a metre)
    float th0 = clamp(texelFetch(uRefr, ivec2(clamp(hp, vec2(0.0), uHalf - 1.0)), 0).a - s.r, 0.05, 1.0);
    float th = th0 * uThick;
    float white = clamp(s.g, 0.0, 1.0);
    if (uView > 0) {
      // a debug view: the buffer in false colour, solid, wherever there is any surface (no fades)
      vec3 dc;
      if (uView == 1) {
        // why a pixel is hidden: shown ones grey by how much they show; hidden ones in the colour of what hides them
        // (magenta: too little coverage, red: the box's sides, blue: under the river's level, yellow: behind the curtain)
        float m = min(min(fC, fS), min(fL, fK));
        vec3 k = m == fC ? vec3(1.0, 0.1, 1.0) : m == fS ? vec3(1.0, 0.15, 0.1) : m == fL ? vec3(0.15, 0.35, 1.0) : vec3(1.0, 0.9, 0.1);
        dc = mix(k * (0.35 + 0.65 * (1.0 - m)), vec3(0.85), smoothstep(0.0, 0.6, a));
      } else if (uView == 2 || uView == 3) dc = turbo((s.r - uZRange.x) / max(uZRange.y - uZRange.x, 1e-3));
      else if (uView == 4) dc = s.b < uCover.x ? vec3(0.8, 0.0, 0.8) : s.b < uCover.y ? mix(vec3(1.0, 0.5, 0.0), vec3(1.0, 1.0, 0.2), (s.b - uCover.x) / max(uCover.y - uCover.x, 1e-3)) : vec3(0.2, 0.9, 0.3);
      else if (uView == 5) dc = N * 0.5 + 0.5;
      else if (uView == 6) dc = turbo(white);
      else dc = turbo(th0);
      o = vec4(pow(clamp(dc, 0.0, 1.0), vec3(2.2)), 1.0);
      vec4 cl = uProj * vec4(P, 1.0);
      gl_FragDepth = cl.z / cl.w * 0.5 + 0.5;
      return;
    }
    a *= uSurface;
    if (a < 0.01) discard;
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 R = reflect(-V, N);
    // (a ray mirrored downward would meet more water, not the probe's dark ground: the sky instead)
    R.y = abs(R.y);
    vec3 refl = textureLod(uEnv, R, 1.0).rgb;
    float sunUp = smoothstep(-0.05, 0.1, uSunDir.y);
    vec3 H = normalize(V + uSunDir);
    float spec = pow(max(dot(N, H), 0.0), 600.0) * 40.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.4;
    // through it: the bed behind, bent and taken by the water's colour by the depth crossed
    // (the river's own formula, its mint water: the light it crosses is this water and the river under it)
    vec3 behind = texture(uRefr, uv + nV.xy * min(th, 0.6) * 0.06).rgb;
    vec3 ext = exp(-uTint * (th + 0.8));
    vec3 inLight = uSunCol * max(uSunDir.y, 0.0) * 0.3 + uSkyCol * 0.8;
    vec3 sc = uScat;
    // (stirred water is milky with fine bubbles before it is white)
    vec3 water = behind * ext + inLight * (sc * 1.3 + sc / 0.15 * (0.06 + 0.35 * white)) * (1.0 - ext);
    vec3 foam = (uSunCol * sunUp * (0.25 + 0.75 * max(dot(N, uSunDir), 0.0)) * 0.55 + uSkyCol * (0.7 + 0.3 * N.y) * 1.1) * vec3(0.92, 0.96, 0.97) * uFoamTint;
    float wf = smoothstep(0.3, 0.9, white);
    vec3 col = mix(mix(water, refl, F), foam, wf) + uSunCol * spec * sunUp * (1.0 - 0.8 * wf);
    o = vec4(col, a * mix(clamp(th * 3.0 + F, 0.35, 1.0), 1.0, white));
    vec4 clip = uProj * vec4(P, 1.0);
    gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
  }
`;

const raw = (vert: string, frag: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });

const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true } as const;

/** what the debug drawing reads of the box (fluidDebug.ts): its buffers as they stand after the last step */
export interface FluidInternals {
  N: THREE.Vector3;
  /** the cell (m), cells to world, world to cells */
  h: number;
  model: THREE.Matrix4;
  inv: THREE.Matrix4;
  /** particles: all, the pool's (the rest are the fall's) */
  n: number;
  pool: number;
  /** the particles (textures[0] position + age, [1] velocity + white), PW wide */
  parts: THREE.WebGLRenderTarget;
  /** the grid: p2g ([0] weighted velocity + smooth density, [1] weights + particles a cell), the velocity after the
   *  forces ([1] of gridV), the divergence, the pressure, the velocity made incompressible */
  p2g: THREE.WebGLRenderTarget;
  gridV: THREE.WebGLRenderTarget;
  div: THREE.WebGLRenderTarget;
  pres: THREE.WebGLRenderTarget;
  proj: THREE.WebGLRenderTarget;
  ground: THREE.DataTexture;
  /** the ground's height a column (cells) */
  groundCells: Float32Array;
  uN: { value: THREE.Vector3 };
  uGround: { value: THREE.Texture | null };
  /** cells: the river's level, the pool's at rest, where the curtain comes down (along), the fall's inlet */
  level: number;
  rest: number;
  curtainZ: number;
  inlet: THREE.Vector3;
  inletV: THREE.Vector3;
  inletSize: THREE.Vector2;
  /** cells/s: under this downward speed a fall's particle is still falling (not drawn) */
  fallV: number;
  ppc: number;
  /** the box's bounding sphere (world) */
  sphere: THREE.Sphere;
  /** the fall it is round */
  fall: FallOut;
  /** cells: the fall's foot (where it lands along the box, the surface at rest, its middle across, its half width),
   *  how far past the curtain its water is white (all of it, none), and how white */
  foot: THREE.Vector4;
  footZ: THREE.Vector2;
  footWhite: number;
  /** cells: the side fade's width (0 none) and how far in it starts */
  fadeCells: number;
  sideInset: number;
}

/** the fluid in its box: one, at the foot of the biggest fall (none until a world is built) */
export class FluidBox {
  private readonly n: number;
  private readonly ph: number;
  private readonly fType: THREE.TextureDataType;
  private parts: THREE.WebGLRenderTarget[] = [];
  private pi = 0;
  private p2g: THREE.WebGLRenderTarget | null = null;
  private gridV: THREE.WebGLRenderTarget | null = null;
  private proj: THREE.WebGLRenderTarget | null = null;
  private div: THREE.WebGLRenderTarget | null = null;
  private pres: THREE.WebGLRenderTarget[] = [];
  private ground: THREE.DataTexture | null = null;
  private groundCells = new Float32Array(0);
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly p2gPts: THREE.Points;
  private readonly sprites: THREE.Points;
  private readonly m: Record<'p2g' | 'norm' | 'div' | 'pres' | 'proj' | 'g2p' | 'depth' | 'blur' | 'comp', THREE.RawShaderMaterial>;
  private readonly N = new THREE.Vector3();
  /** the box: its frame (cells to world), its inverse (world to cells), its cell (m) */
  private readonly model = new THREE.Matrix4();
  private readonly inv = new THREE.Matrix4();
  private h = 0.2;
  private on = false;
  private owed = 0;
  private time = 0;
  private readonly sphere = new THREE.Sphere();
  private readonly frustum = new THREE.Frustum();
  private readonly mtx = new THREE.Matrix4();
  /** the box seen this frame (see()): in the view, near enough, and not hidden behind what the frame before drew in
   *  front of it. Not seen, nothing of it runs or is drawn: not its steps, the bubbles under the fall, the froth */
  seen = false;
  private inFrustum = false;
  /** the camera in the box or at its edge (the query's faces would be cut by the near plane: never hidden) */
  private atBox = false;
  private readonly corners = Array.from({ length: 8 }, () => new THREE.Vector3());
  private readonly camCells = new THREE.Vector3();
  /** the box's faces drawn against the frame's depth inside an occlusion query (the result comes a frame or two
   *  later); one in flight at a time; stale when the box left the view or the camera came to it after it was asked */
  private readonly occMesh: THREE.Mesh;
  private occQ: WebGLQuery | null = null;
  private occPending = false;
  private occStale = true;
  private occHidden = false;
  private readonly gl: WebGL2RenderingContext;
  // drawing (half size)
  private surf: THREE.WebGLRenderTarget[] = [];
  private readonly clear = new THREE.Color();
  /** stepped this frame (for the readout) */
  stepped = 0;
  /** what can be tuned (live, but for the box's: `rebuildBox()`) */
  readonly tune: FluidTune = { ...FLUID_DEFAULTS };
  /** how its water is drawn, set by the boil's panel (boil.ts): how much of its glassy surface shows (0 none: the
   *  froth draws the water standing over the river), its spheres' size (x the tuned radius), and how far past the
   *  curtain the water round the fall's foot is white (m: all of it to `footFrom`, fading out by `footTo`) */
  readonly look = { surface: 1, size: 1, footFrom: 0.4, footTo: 2 };
  /** the surface as it is, or a debug view of it */
  view: FluidView = 'shaded';
  /** steps owed while paused (the panel's "step once") */
  private stepsAsked = 0;
  /** called after each step, its grid and particles as they stand (the bubbles under the fall: plume.ts) */
  afterStep: ((r: THREE.WebGLRenderer) => void) | null = null;
  /** counts the boxes built (a new one: what rides on the old one's cells starts again) */
  generation = 0;
  /** the last world (to build the box again: reset, or a box setting changed) */
  private last: { falls: FallOut[]; heightAt: (x: number, z: number) => number } | null = null;
  /** the fall the box is round and the box as it was built (for the fall's inlet, worked out again each step) */
  private built: { f: FallOut; H: number; flow: number; depth: number; back: number; restTop: number; pool: number } | null = null;

  constructor(count: number, env: { uEnv: THREE.IUniform; uRefr: THREE.IUniform; uSunDir: THREE.IUniform; uSunCol: THREE.IUniform; uSkyCol: THREE.IUniform }, gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.n = Math.max(PW, Math.round(count / PW) * PW);
    this.ph = this.n / PW;
    // (float blending is what lets the particles be added up on the grid in full precision; else half floats)
    this.fType = gl.getExtension('EXT_float_blend') ? THREE.FloatType : THREE.HalfFloatType;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    const g = { uN: { value: new THREE.Vector3() }, uGround: { value: null as THREE.Texture | null } };
    // (uN is an ivec3: three uploads a Vector3 to it as ints)
    const G = () => ({ uN: g.uN, uGround: g.uGround });
    const t = () => ({ value: null as THREE.Texture | null });
    this.m = {
      p2g: raw(P2G_VERT, P2G_FRAG, { ...G(), uPos: t(), uVel: t(), uCount: { value: this.n }, uGridSize: { value: new THREE.Vector2() } }, ADD),
      norm: raw(QUAD_VERT, NORM_FRAG, { ...G(), uVW: t(), uW: t(), uDt: { value: STEP }, uG: { value: 0 }, uSponge: { value: 0.06 }, uSpongeW: { value: 0.12 }, uCurrent: { value: 0 } }),
      div: raw(QUAD_VERT, DIV_FRAG, { ...G(), uV: t(), uW: t(), uVW: t(), uDens: { value: 0 }, uPPC: { value: 4 } }),
      pres: raw(QUAD_VERT, PRES_FRAG, { ...G(), uP: t(), uD: t() }),
      proj: raw(QUAD_VERT, PROJ_FRAG, { ...G(), uV: t(), uP: t() }),
      g2p: raw(QUAD_VERT, G2P_FRAG, {
        ...G(), uPos: t(), uVel: t(), uOld: t(), uNew: t(), uW: t(), uDt: { value: STEP }, uG: { value: 0 }, uTime: { value: 0 }, uVmax: { value: 0 },
        uLevel: { value: 0 }, uLife: { value: 0.45 }, uImpact: { value: 10 }, uWhiteSpeed: { value: 0 }, uWhiteFade: { value: 1.3 }, uBuoy: { value: 0 }, uCurrent: { value: 0 }, uRest: { value: 0 }, uFlip: { value: 0.95 }, uJitter: { value: 1 },
        uPool: { value: this.n }, uInlet: { value: new THREE.Vector3() }, uInletV: { value: new THREE.Vector3() }, uInletSize: { value: new THREE.Vector2() },
      }),
      depth: raw(SPRITE_VERT, DEPTH_FRAG, { uPos: t(), uVel: t(), uR: { value: 0 }, uH: { value: 1 }, uMaxPx: { value: 48 }, uFallV: { value: 1e9 }, uFootWhite: { value: 0.9 }, uPool: { value: 0 }, uFoot: { value: new THREE.Vector4(0, 0, 0, 0) }, uFootZ: { value: new THREE.Vector2(1.5, 5) }, uOpaque: env.uRefr }, { depthTest: true, depthWrite: true }),
      blur: raw(QUAD_VERT, BLUR_FRAG, { uSrc: t(), uDir: { value: new THREE.Vector2(1, 0) }, uPxR: { value: 1 }, uZRef: { value: 10 }, uSigma: { value: 0.2 }, uMaxR: { value: 14 } }),
      comp: raw(QUAD_VERT, COMP_FRAG, {
        uSurf: t(), uRefr: env.uRefr, uEnv: env.uEnv, uRes: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2() },
        uProj: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() }, uBoxInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
        uSunDir: env.uSunDir, uSunCol: env.uSunCol, uSkyCol: env.uSkyCol, uBox: { value: new THREE.Vector3() }, uTint: { value: new THREE.Vector3(0.46, 0.055, 0.085) }, uScat: { value: new THREE.Vector3(0.05, 0.15, 0.12) }, uFoamTint: { value: new THREE.Vector3(1, 1, 1) },
        uLevelLocal: { value: 0 }, uFadeCells: { value: 6 }, uSideInset: { value: 2.5 }, uThick: { value: 0.6 }, uLevelFade: { value: new THREE.Vector2(0.35, 1.3) }, uCover: { value: new THREE.Vector2(0.12, 0.45) },
        uCurtainZ: { value: 0 }, uView: { value: 0 }, uZRange: { value: new THREE.Vector2(0, 1) }, uSurface: { value: 1 },
      }, { depthTest: true, depthWrite: true, transparent: true, blending: THREE.NormalBlending }),
    };
    this.uN = g.uN; this.uGround = g.uGround;
    // (points drawn by number: gl_VertexID picks the particle)
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3 * 3), 3));
    this.p2gPts = new THREE.Points(pg, this.m.p2g);
    this.p2gPts.frustumCulled = false;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    this.sprites = new THREE.Points(sg, this.m.depth);
    this.sprites.frustumCulled = false;
    this.sprites.matrixAutoUpdate = false;
    // (the box's twelve triangles, both faces, writing nothing: only whether any of it passes the depth test)
    const og = new THREE.BufferGeometry();
    og.setIndex([0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]);
    og.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3));
    this.occMesh = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: true, side: THREE.DoubleSide }));
    this.occMesh.frustumCulled = false;
    this.occMesh.matrixAutoUpdate = false;
  }
  private readonly uN: { value: THREE.Vector3 };
  private readonly uGround: { value: THREE.Texture | null };

  get active(): boolean { return this.on; }
  get count(): number { return this.n; }
  /** the cell (m) and the grid (cells), for the readout */
  get cell(): number { return this.h; }
  get grid(): THREE.Vector3 { return this.N; }
  /** the grid is added up in half floats (no float blending here: coarser sums) */
  get halfGrid(): boolean { return this.fType === THREE.HalfFloatType; }
  get bytes(): number {
    if (!this.on) return 0;
    const g = (this.N.x + 1) * (this.N.y + 1) * (this.N.z + 1) * 16;
    return this.n * 32 * 2 + g * 7 + this.surf.reduce((s, t) => s + t.width * t.height * 16, 0);
  }

  /** the box's buffers for the debug drawing (null until there is a box and its first step is done) */
  internals(): FluidInternals | null {
    if (!this.on || this.fresh || !this.built) return null;
    const u = this.m.g2p.uniforms;
    return {
      N: this.N, h: this.h, model: this.model, inv: this.inv, n: this.n, pool: this.built.pool,
      parts: this.parts[this.pi], p2g: this.p2g!, gridV: this.gridV!, div: this.div!, pres: this.pres[this.pk], proj: this.proj!,
      ground: this.ground!, groundCells: this.groundCells, uN: this.uN, uGround: this.uGround,
      level: u.uLevel.value as number, rest: u.uRest.value as number, curtainZ: this.built.back / this.h,
      inlet: u.uInlet.value as THREE.Vector3, inletV: u.uInletV.value as THREE.Vector3, inletSize: u.uInletSize.value as THREE.Vector2,
      fallV: this.m.depth.uniforms.uFallV.value as number, ppc: this.m.div.uniforms.uPPC.value as number, sphere: this.sphere, fall: this.built.f,
      foot: this.m.depth.uniforms.uFoot.value as THREE.Vector4, footZ: this.m.depth.uniforms.uFootZ.value as THREE.Vector2, footWhite: this.m.depth.uniforms.uFootWhite.value as number,
      fadeCells: this.m.comp.uniforms.uFadeCells.value as number, sideInset: this.m.comp.uniforms.uSideInset.value as number,
    };
  }

  /** the particles put back as they started (the box built again, as it is tuned) */
  reset(): void { if (this.last) this.rebuild(this.last.falls, this.last.heightAt); }
  /** one step while paused */
  stepOnce(): void { this.stepsAsked++; }

  /** a new world: the box goes to the foot of its biggest fall, filled to the river's level */
  rebuild(falls: FallOut[], heightAt: (x: number, z: number) => number): void {
    this.disposeGrid();
    this.last = { falls, heightAt };
    this.built = null;
    const T = this.tune;
    const f = [...falls].sort((a, b) => (b.lip[1] - b.landY) * b.half - (a.lip[1] - a.landY) * a.half)[0];
    if (!f || f.lip[1] - f.landY < 2) return;
    const H = f.lip[1] - f.landY;
    // the box: across the fall and a margin, from just behind where it lands to a few strides downstream
    const PPC = Math.max(1, T.ppc);
    const across = 2 * f.half + T.margin, back = T.back, fwd = T.fwd, along = back + fwd, depth = T.poolDepth, air = T.air;
    const fx = f.face[0], fz = f.face[1];
    const ax = new THREE.Vector3(fz, 0, -fx), ay = new THREE.Vector3(0, 1, 0), az = new THREE.Vector3(fx, 0, fz);
    const origin = new THREE.Vector3(f.land[0], f.landY - depth, f.land[1]).addScaledVector(ax, -across / 2).addScaledVector(az, -back);
    const pool = Math.round(this.n * (1 - THREE.MathUtils.clamp(T.jetFraction, 0.02, 0.9)));
    // the cell: as many cells of water at rest as the pool's particles fill at PPC a cell (the ground in it counted)
    const groundAt = (x: number, z: number) => { const y = heightAt(x, z); return Number.isNaN(y) ? -1e9 : y; };
    let h = Math.cbrt((across * along * depth * PPC) / pool);
    const restTop = Math.max(0.2, depth - T.restBelow);
    let cells: number[] = [];
    let NX = 0, NY = 0, NZ = 0, gh = new Float32Array(0);
    const w = new THREE.Vector3();
    for (let it = 0; it < 4; it++) {
      NX = Math.max(8, Math.round(across / h)); NZ = Math.max(8, Math.round(along / h)); NY = Math.max(8, Math.round((depth + air) / h));
      const hx = across / NX, hz = along / NZ;
      h = (hx + hz) / 2;
      gh = new Float32Array(NX * NZ);
      cells = [];
      for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
        w.copy(origin).addScaledVector(ax, (i + 0.5) * h).addScaledVector(az, (k + 0.5) * h);
        const g = (groundAt(w.x, w.z) - origin.y) / h;
        gh[k * NX + i] = Math.min(NY, g);
        for (let j = 0; j < NY && (j + 0.5) * h < restTop; j++) if (j + 0.5 >= g) cells.push(i, j, k);
      }
      const have = cells.length / 3;
      if (!have) return;
      const k = Math.cbrt((have * PPC) / pool);
      if (Math.abs(k - 1) < 0.03) break;
      h *= k;
    }
    this.h = h;
    this.N.set(NX, NY, NZ);
    this.uN.value.set(NX, NY, NZ);
    const ground = new THREE.DataTexture(gh, NX, NZ, THREE.RedFormat, THREE.FloatType);
    ground.minFilter = ground.magFilter = THREE.NearestFilter;
    ground.needsUpdate = true;
    this.ground = ground; this.uGround.value = ground; this.groundCells = gh;
    // the frame: cells to world
    const basis = new THREE.Matrix4().makeBasis(ax, ay, az);
    this.model.copy(basis).scale(new THREE.Vector3(h, h, h)).setPosition(origin);
    this.inv.copy(this.model).invert();
    this.sphere.set(origin.clone().addScaledVector(ax, across / 2).addScaledVector(az, along / 2).addScaledVector(ay, (depth + air) / 2), 0.5 * Math.hypot(across, along, depth + air));
    // its corners (world), half a metre out all round: what the frustum and the occlusion query test
    const pad = 0.5 / h, occ = new Float32Array(24);
    for (let k = 0; k < 8; k++) {
      this.corners[k].set(k & 1 ? NX + pad : -pad, k & 2 ? NY + pad : -pad, k & 4 ? NZ + pad : -pad).applyMatrix4(this.model);
      this.corners[k].toArray(occ, k * 3);
    }
    this.occMesh.geometry.setAttribute('position', new THREE.BufferAttribute(occ, 3));
    this.occMesh.geometry.computeBoundingSphere();
    this.occStale = true; this.occHidden = false;
    // the particles: the pool's spread through the water at rest, the fall's asleep (each wakes at its own time)
    const pos = new Float32Array(this.n * 4), vel = new Float32Array(this.n * 4);
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const nc = cells.length / 3;
    for (let p = 0; p < this.n; p++) {
      if (p < pool) {
        const c = (p % nc) * 3;
        pos.set([cells[c] + rnd(), cells[c + 1] + rnd(), cells[c + 2] + rnd(), 0], p * 4);
      } else pos.set([NX / 2, NY - 1, 1, -rnd() * T.jetLife], p * 4);
    }
    const P = () => new THREE.WebGLRenderTarget(PW, this.ph, { count: 2, type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.parts = [P(), P()];
    this.initPos = new THREE.DataTexture(pos, PW, this.ph, THREE.RGBAFormat, THREE.FloatType); this.initPos.needsUpdate = true;
    this.initVel = new THREE.DataTexture(vel, PW, this.ph, THREE.RGBAFormat, THREE.FloatType); this.initVel.needsUpdate = true;
    const GW = (NX + 1) * (NZ + 1), GH = NY + 1;
    const RT = (count: number, type: THREE.TextureDataType = THREE.FloatType) => new THREE.WebGLRenderTarget(GW, GH, { count, type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.p2g = RT(2, this.fType); this.gridV = RT(2); this.proj = RT(1); this.div = RT(1); this.pres = [RT(1), RT(1)];
    (this.m.p2g.uniforms.uGridSize.value as THREE.Vector2).set(GW, GH);
    const u = this.m.g2p.uniforms;
    u.uLevel.value = depth / h; u.uPool.value = pool;
    u.uRest.value = restTop / h;
    this.m.depth.uniforms.uPool.value = pool;
    (this.m.depth.uniforms.uFoot.value as THREE.Vector4).set(back / h, restTop / h, NX / 2, f.half / h);
    const c = this.m.comp.uniforms;
    (c.uBox.value as THREE.Vector3).set(NX, NY, NZ);
    // (the fall's river's colour)
    const tint = TINTS[f.settings.tint] ?? TINTS.mint;
    (c.uTint.value as THREE.Vector3).set(...tint.absorb); (c.uScat.value as THREE.Vector3).set(...tint.scatter); (c.uFoamTint.value as THREE.Vector3).set(...tint.foam);
    c.uBoxInv.value = this.inv; c.uLevelLocal.value = depth / h;
    this.sprites.matrix.copy(this.model);
    this.sprites.matrixWorld.copy(this.model);
    this.built = { f, H, flow: f.settings.flow ?? 1.2, depth, back, restTop, pool };
    this.applyTune();
    this.fresh = true;
    this.on = true;
    this.generation++;
  }
  private initPos: THREE.DataTexture | null = null;
  private initVel: THREE.DataTexture | null = null;
  private fresh = false;

  /** the tuning into the uniforms (each step and frame: a few dozen numbers) */
  private applyTune(): void {
    const B = this.built;
    if (!B) return;
    const T = this.tune, h = this.h, N = this.N, g = 9.81 * T.gravity, M = this.m;
    // the fall: where it comes into the box (just under the top), how fast, how wide
    // (a sheet broken up and full of air falls not much faster than 10 m/s: its drops' terminal speed; it also keeps
    // the 1.5 m pool from being blasted to its floor)
    const g0 = 9.81, top = (N.y - 0.6) * h - B.depth, vLand = Math.min(T.inletSpeed, Math.sqrt(2 * g0 * B.H));
    const vIn = Math.min(vLand, Math.sqrt(2 * g0 * Math.max(0.1, B.H - top)));
    // (out along its face as fast as the sheet is going when it comes down: the air has slowed it from the lip's speed)
    const vOut = B.f.landV?.[0] ?? B.f.speed;
    const dtFall = top / Math.max(0.1, (vIn + vLand) / 2), backOff = vOut * dtFall;
    const u = M.g2p.uniforms;
    (u.uInlet.value as THREE.Vector3).set(N.x / 2, N.y - 0.6, (B.back - backOff) / h);
    (u.uInletV.value as THREE.Vector3).set(0, -vIn / h, vOut / h);
    (u.uInletSize.value as THREE.Vector2).set((B.f.half * T.inletWidth) / h, T.inletThickness / h);
    u.uG.value = M.norm.uniforms.uG.value = g / h;
    u.uVmax.value = T.vmax / STEP; u.uWhiteSpeed.value = T.whiteSpeed / h; u.uWhiteFade.value = Math.max(0.01, T.whiteFade); u.uBuoy.value = T.buoyancy / h;
    u.uLife.value = T.jetLife; u.uFlip.value = T.flip; u.uJitter.value = T.inletJitter; u.uImpact.value = Math.max(0, T.impactDamp);
    // (the pool's current: the river's flow, slower in the pool's width and depth)
    u.uCurrent.value = M.norm.uniforms.uCurrent.value = (T.current * B.flow) / h;
    M.norm.uniforms.uSponge.value = T.sponge; M.norm.uniforms.uSpongeW.value = T.spongeWidth;
    // (a tenth of the error put right a step)
    M.div.uniforms.uDens.value = (0.1 * T.density) / STEP; M.div.uniforms.uPPC.value = Math.max(1, T.ppc);
    const d = M.depth.uniforms;
    d.uR.value = h * T.radius * Math.max(0.05, this.look.size); d.uFallV.value = T.hideFalling ? (T.fallV * vIn) / h : 1e9; d.uFootWhite.value = T.footWhite;
    // (the boil wells up a metre or two out from the curtain, the fall's water giving up its speed: white at the
    // curtain, milky by 2 m out)
    const L = this.look;
    (d.uFootZ.value as THREE.Vector2).set(Math.max(0, L.footFrom) / h, Math.max(L.footFrom + 0.05, L.footTo) / h);
    M.blur.uniforms.uMaxR.value = Math.max(1, T.blurMaxPx);
    const c = M.comp.uniforms;
    c.uCurtainZ.value = T.curtainHide ? B.back / h : -1e6;
    c.uFadeCells.value = T.sideFade ? Math.max(0.01, Math.min(N.x, N.z) * T.sideWidth) : 0;
    c.uSideInset.value = T.sideInset; c.uThick.value = T.thickness; c.uSurface.value = THREE.MathUtils.clamp(this.look.surface, 0, 1);
    (c.uLevelFade.value as THREE.Vector2).set(T.levelFade ? T.levelFadeLo : -1e6, T.levelFade ? T.levelFadeHi : -1e6 + 10);
    (c.uCover.value as THREE.Vector2).set(T.coverMin, T.coverFull);
    c.uView.value = FLUID_VIEWS.indexOf(this.view);
    M.comp.depthTest = !T.overRiver;
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.Material, target: THREE.WebGLRenderTarget): void {
    this.quad.material = m;
    r.setRenderTarget(target);
    r.render(this.quad, this.cam);
  }

  /** whether the box is seen this frame (before its step, the bubbles' and the froth's frames): some corner inside
   *  every plane of the view, within 140 m, and not found hidden by the last query (the camera at the box: seen) */
  see(camera: THREE.PerspectiveCamera): boolean {
    this.inFrustum = false;
    if (this.on && this.built && camera.position.distanceTo(this.sphere.center) <= 140) {
      this.frustum.setFromProjectionMatrix(this.mtx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      this.inFrustum = this.frustum.planes.every((pl) => this.corners.some((c) => pl.distanceToPoint(c) >= 0));
    }
    if (this.inFrustum) {
      const p = this.camCells.copy(camera.position).applyMatrix4(this.inv), m = (1 + camera.near) / this.h, N = this.N;
      this.atBox = p.x > -m && p.y > -m && p.z > -m && p.x < N.x + m && p.y < N.y + m && p.z < N.z + m;
    }
    if (!this.inFrustum || this.atBox) { this.occHidden = false; this.occStale = true; }
    this.seen = this.inFrustum && !this.occHidden;
    return this.seen;
  }

  /** after the rivers' water is drawn into the frame (its depth complete but for the drops and the mist): the last
   *  query's answer if it has come, and a new one (the box's faces against that depth) while the box is in view */
  occlude(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, frame: THREE.WebGLRenderTarget): void {
    const gl = r.getContext() as WebGL2RenderingContext;
    if (this.occPending && this.occQ && gl.getQueryParameter(this.occQ, gl.QUERY_RESULT_AVAILABLE)) {
      const any = gl.getQueryParameter(this.occQ, gl.QUERY_RESULT) as number;
      this.occPending = false;
      if (!this.occStale) this.occHidden = !any;
    }
    if (!this.inFrustum || this.atBox || this.occPending) return;
    this.occQ ??= gl.createQuery();
    if (!this.occQ) return;
    this.occStale = false;
    const prev = r.getRenderTarget();
    r.setRenderTarget(frame);
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, this.occQ);
    r.render(this.occMesh, camera);
    gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
    r.setRenderTarget(prev);
    this.occPending = true;
  }

  /** steps owed (1/120 s each), while the box is seen (see()) */
  step(r: THREE.WebGLRenderer, dt: number, camera: THREE.PerspectiveCamera): void {
    this.stepped = 0;
    if (!this.on) return;
    const T = this.tune;
    this.applyTune();
    const prev = r.getRenderTarget(), M = this.m;
    r.getClearColor(this.clear);
    const alpha = r.getClearAlpha();
    if (this.fresh) {
      // (the first state: the particles copied in from the data made at rebuild)
      const copy = raw(QUAD_VERT, `${HEAD} uniform sampler2D uA, uB; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
        void main() { ivec2 f = ivec2(gl_FragCoord.xy); a = texelFetch(uA, f, 0); b = texelFetch(uB, f, 0); }`, { uA: { value: this.initPos }, uB: { value: this.initVel } });
      this.pass(r, copy, this.parts[0]);
      copy.dispose(); this.initPos?.dispose(); this.initVel?.dispose(); this.initPos = this.initVel = null;
      r.setClearColor(0x000000, 0);
      for (const t of this.pres) { r.setRenderTarget(t); r.clear(true, false, false); }
      this.pi = 0; this.pk = 0; this.fresh = false;
    }
    if (T.paused ? this.stepsAsked <= 0 : dt <= 0) { r.setRenderTarget(prev); r.setClearColor(this.clear, alpha); return; }
    if (!this.seen) { r.setRenderTarget(prev); r.setClearColor(this.clear, alpha); return; }
    const maxSteps = Math.max(1, Math.round(T.maxSteps)), iters = Math.max(1, Math.round(T.pressureIters));
    // (small on the screen, it runs slower: under 6% of it, at half speed; under 2%, a quarter. What it carries of the
    // boil keeps its own clock, so the froth still seethes; only its drift slows, a few hundred pixels across)
    const share = this.screenShare(camera);
    this.rate = share < 0.02 ? 0.25 : share < 0.06 ? 0.5 : 1;
    if (T.paused) { this.owed = STEP; this.stepsAsked--; } else this.owed = Math.min(this.owed + dt * T.timeScale * this.rate, maxSteps * STEP);
    r.setClearColor(0x000000, 0);
    for (; this.owed >= STEP * 0.75; this.owed -= STEP) {
      this.time += STEP;
      const src = this.parts[this.pi], dst = this.parts[this.pi ^ 1];
      // 1
      M.p2g.uniforms.uPos.value = src.textures[0]; M.p2g.uniforms.uVel.value = src.textures[1];
      r.setRenderTarget(this.p2g); r.clear(true, false, false);
      r.render(this.p2gPts, this.cam);
      // 2
      M.norm.uniforms.uVW.value = this.p2g!.textures[0]; M.norm.uniforms.uW.value = this.p2g!.textures[1];
      this.pass(r, M.norm, this.gridV!);
      // 3
      M.div.uniforms.uV.value = this.gridV!.textures[1]; M.div.uniforms.uW.value = this.p2g!.textures[1]; M.div.uniforms.uVW.value = this.p2g!.textures[0];
      this.pass(r, M.div, this.div!);
      // 4
      M.pres.uniforms.uD.value = this.div!.texture;
      // (warm-started: from where the last step's pressure ended)
      for (let k = 0; k < iters; k++) { M.pres.uniforms.uP.value = this.pres[this.pk].texture; this.pass(r, M.pres, this.pres[this.pk ^ 1]); this.pk ^= 1; }
      // 5
      M.proj.uniforms.uV.value = this.gridV!.textures[1]; M.proj.uniforms.uP.value = this.pres[this.pk].texture;
      this.pass(r, M.proj, this.proj!);
      // 6
      const u = M.g2p.uniforms;
      u.uPos.value = src.textures[0]; u.uVel.value = src.textures[1]; u.uOld.value = this.gridV!.textures[0]; u.uNew.value = this.proj!.texture; u.uW.value = this.p2g!.textures[1];
      u.uTime.value = this.time % 1000;
      this.pass(r, M.g2p, dst);
      this.pi ^= 1;
      this.stepped++;
      this.afterStep?.(r);
      if (T.paused) break;
    }
    if (T.paused) this.owed = 0;
    r.setRenderTarget(prev);
    r.setClearColor(this.clear, alpha);
  }
  /** the pressure buffer the last step ended in */
  private pk = 0;
  /** how fast it runs for how much of the screen it covers (1, 0.5, 0.25: the readout) */
  rate = 1;

  /** how much of the screen the box's corners cover (1 with one behind the camera) */
  private screenShare(camera: THREE.PerspectiveCamera): number {
    const r = this.screenRect(camera, 1000, 1000);
    return r ? (r.z * r.w) / 1e6 : 0;
  }

  /** the surface, drawn into the frame (after the rivers' water, whose depth it is tested against) */
  draw(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, frame: THREE.WebGLRenderTarget): void {
    if (!this.on || this.fresh || !this.seen || this.view === 'none' || (this.view === 'shaded' && this.look.surface <= 0)) return;
    this.applyTune();
    const T = this.tune;
    const W = frame.width, H = frame.height, hw = Math.max(1, W >> 1), hh = Math.max(1, H >> 1);
    if (!this.surf.length || this.surf[0].width !== hw || this.surf[0].height !== hh) {
      for (const t of this.surf) t.dispose();
      const o = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
      this.surf = [new THREE.WebGLRenderTarget(hw, hh, { ...o, depthBuffer: true }), new THREE.WebGLRenderTarget(hw, hh, { ...o, depthBuffer: false }), new THREE.WebGLRenderTarget(hw, hh, { ...o, depthBuffer: false })];
    }
    // only the box's rectangle on the screen is worked on
    const rect = this.screenRect(camera, hw, hh);
    if (!rect) return;
    const prev = r.getRenderTarget(), M = this.m;
    r.getClearColor(this.clear);
    const alpha = r.getClearAlpha();
    const cur = this.parts[this.pi];
    M.depth.uniforms.uPos.value = cur.textures[0]; M.depth.uniforms.uVel.value = cur.textures[1];
    M.depth.uniforms.uH.value = hh; M.depth.uniforms.uMaxPx.value = Math.max(2, hh * T.maxPx);
    const scissor = (t: THREE.WebGLRenderTarget, on: boolean) => { t.scissor.set(rect.x, rect.y, rect.z, rect.w); t.scissorTest = on; };
    r.setClearColor(0x000000, 0);
    // (cleared wider than drawn: the blur reaches its most texels past the rectangle, and last frame's water may lie there)
    const mg = Math.ceil(Math.max(1, T.blurMaxPx)) + 2;
    for (const t of this.surf) {
      t.scissor.set(Math.max(0, rect.x - mg), Math.max(0, rect.y - mg), Math.min(hw, rect.x + rect.z + mg) - Math.max(0, rect.x - mg), Math.min(hh, rect.y + rect.w + mg) - Math.max(0, rect.y - mg));
      t.scissorTest = true;
      r.setRenderTarget(t); r.clear(true, t === this.surf[0], false);
    }
    // the spheres' depth
    scissor(this.surf[0], true);
    r.setRenderTarget(this.surf[0]);
    this.sprites.material = M.depth;
    r.render(this.sprites, camera);
    // blurred, across then down (and again, smaller)
    const dist = camera.position.distanceTo(this.sphere.center);
    const b = M.blur.uniforms, pxPerM = camera.projectionMatrix.elements[5] * hh * 0.5;
    b.uZRef.value = dist; b.uSigma.value = this.h * Math.max(0.01, T.blurSigma);
    const blur = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, dx: number, dy: number, worldR: number) => {
      b.uSrc.value = src.texture; (b.uDir.value as THREE.Vector2).set(dx, dy); b.uPxR.value = worldR * pxPerM;
      scissor(dst, true);
      this.pass(r, M.blur, dst);
    };
    // (each pass half the last one's reach; none: the spheres as they are)
    const R0 = this.h * T.blurRadius, passes = Math.max(0, Math.min(3, Math.round(T.blurPasses)));
    let src = this.surf[0];
    for (let k = 0; k < passes; k++) { blur(src, this.surf[1], 1, 0, R0 * 0.5 ** k); blur(this.surf[1], this.surf[2], 0, 1, R0 * 0.5 ** k); src = this.surf[2]; }
    // over the frame
    const c = M.comp.uniforms;
    c.uSurf.value = this.view === 'sphere depth' ? this.surf[0].texture : src.texture;
    (c.uZRange.value as THREE.Vector2).set(Math.max(0.05, dist - this.sphere.radius), dist + this.sphere.radius * 0.5);
    (c.uRes.value as THREE.Vector2).set(W, H); (c.uHalf.value as THREE.Vector2).set(hw, hh);
    (c.uProj.value as THREE.Matrix4).copy(camera.projectionMatrix); (c.uViewInv.value as THREE.Matrix4).copy(camera.matrixWorld);
    (c.uCam.value as THREE.Vector3).copy(camera.position);
    const fs = frame.scissor.clone(), ft = frame.scissorTest;
    frame.scissor.set(rect.x * 2, rect.y * 2, rect.z * 2 + 2, rect.w * 2 + 2); frame.scissorTest = true;
    this.pass(r, M.comp, frame);
    frame.scissor.copy(fs); frame.scissorTest = ft;
    for (const t of this.surf) t.scissorTest = false;
    r.setRenderTarget(prev);
    r.setClearColor(this.clear, alpha);
  }

  /** the box's corners on the half-size screen: x, y, width, height (null: behind the camera or off it) */
  private screenRect(camera: THREE.PerspectiveCamera, w: number, h: number): THREE.Vector4 | null {
    const N = this.N, v = new THREE.Vector3();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
    for (let k = 0; k < 8; k++) {
      v.set(k & 1 ? N.x : 0, k & 2 ? N.y : 0, k & 4 ? N.z : 0).applyMatrix4(this.model).applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -camera.near) { behind = true; break; }
      v.applyMatrix4(camera.projectionMatrix);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    // (a corner behind the camera: the whole screen)
    if (behind) return new THREE.Vector4(0, 0, w, h);
    const X0 = Math.max(0, Math.floor((x0 * 0.5 + 0.5) * w) - 4), X1 = Math.min(w, Math.ceil((x1 * 0.5 + 0.5) * w) + 4);
    const Y0 = Math.max(0, Math.floor((y0 * 0.5 + 0.5) * h) - 4), Y1 = Math.min(h, Math.ceil((y1 * 0.5 + 0.5) * h) + 4);
    if (X1 <= X0 || Y1 <= Y0) return null;
    return new THREE.Vector4(X0, Y0, X1 - X0, Y1 - Y0);
  }

  private disposeGrid(): void {
    this.on = false;
    for (const t of [...this.parts, this.p2g, this.gridV, this.proj, this.div, ...this.pres]) t?.dispose();
    this.parts = []; this.pres = []; this.p2g = this.gridV = this.proj = this.div = null;
    this.ground?.dispose(); this.ground = null;
  }

  dispose(): void {
    this.disposeGrid();
    for (const t of this.surf) t.dispose();
    for (const m of Object.values(this.m)) m.dispose();
    this.occMesh.geometry.dispose(); (this.occMesh.material as THREE.Material).dispose();
    if (this.occQ) this.gl.deleteQuery(this.occQ);
  }
}
