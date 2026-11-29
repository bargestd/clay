// A dirty river's drifting trash, moved on the GPU a step a frame: each loose piece and each drifting heap a body
// (trash.ts lays them down), its place on the river (s along, across: left +), its speed, its turn and how fast it
// turns. Two passes a step:
//   1 the bodies laid on a grid along and across the river (a point each, added): each its shape on the water, a
//     capsule as a dome (highest along its middle line, nothing past its round and a soft edge), so the grid holds how
//     much of something is where
//   2 each body moved (a texel each, four out): the water takes it along at its pace there (slower toward the banks,
//     parting round a rock and slack in its lee, out from a fall's foot: the river's own field) and turns it where it
//     runs faster one side of it than the other; what it overlaps of the others on the grid (its own dome taken off)
//     pushes it off them and turns it (the push where it overlaps; a long piece swings round on what it meets), held
//     off the harder the faster the overlap grows, so they meet and stop and never bounce; what stands still (a field
//     of how far from the banks, the rocks standing out of the water and the caught heaps, baked with the build)
//     pushes it back out, stops it going in and turns it along it, sliding. Over a fall it is thrown along the path's
//     arc and nothing touches it; under at the fall's foot, the same. Gone at the end, it comes up again at the start.
//     Then where it is in the world for the drawing (trashDraw.ts): on the water's surface as its vertices move it
//     (rough water heaving, a fall's foot surging), which way it points, how far through a fall it is.
// So the vertex shader fetches a body's four texels and nothing else; before, each vertex found its own piece's row,
// went round the rocks itself and read the field and the noise (some 100 vertices a piece).
// Cost: a heap's grid footprint is taken every few cells (a few hundred fetches); a bottle's a few dozen. All of it a
// few thousand fragments a step.
import * as THREE from 'three';
import { FLOW_RANGE } from './build';
import { ROUGH } from './water';
import { SHORE_GLSL } from './shore';
import { SIM_W, type TrashOut } from './trash';

const HEAD = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D;
`;

/** the path (trash.ts Path.texture): its rows by s */
const PATH = /* glsl */ `
  uniform sampler2D uPath;
  // the path: its rows, its inverse table's entries (where its rows start), the texture's width; the river's length (m,
  // as its field is laid) and its margin past the banks (m), its first row's s and its last's
  uniform vec4 uPathA;
  uniform vec4 uPathB;
  vec4 pathAt(float i) { int k = int(i + 0.5), W = int(uPathA.z); return texelFetch(uPath, ivec2(k % W, k / W), 0); }
  // a row's texel f (0..3), between rows
  vec4 rowF(float e, float f) {
    float e0 = floor(e), e1 = min(e0 + 1.0, uPathA.x - 1.0);
    return mix(pathAt(uPathA.y + e0 * 4.0 + f), pathAt(uPathA.y + e1 * 4.0 + f), e - e0);
  }
  // the row (fractional) s metres along
  float rowAtS(float s) {
    float k = clamp((s - uPathB.z) / max(uPathB.w - uPathB.z, 1e-3), 0.0, 1.0) * (uPathA.y - 1.0), k0 = floor(k);
    return mix(pathAt(k0).r, pathAt(min(k0 + 1.0, uPathA.y - 1.0)).r, k - k0);
  }
`;

/** a body's dome on the grid, as the grid holds it and as the step takes its own off it */
const KERNEL = /* glsl */ `
  // the grid: its cell (m), cells along and across, how far across either way (m); where along it starts (m)
  uniform vec4 uGridA;
  uniform float uGridS;
  // its round (never under half a cell: a bottle is found however small), how far its dome reaches past its middle
  // line, how far that is in cells; a heap's footprint taken every few cells (its dome as much softer)
  void kernelOf(float e, float r, out float rk, out float rr, out int R, out int stride) {
    float c = uGridA.x;
    rk = max(r, 0.5 * c);
    stride = max(1, int(ceil((e + rk + 0.5 * c) / c)) / 6);
    rr = rk + max(0.5 * c, 0.6 * float(stride) * c);
    R = int(ceil((e + rr) / c));
  }
  // its dome at x: 1 on its middle line (from c, ax its way, e either way of c), nothing rr from it; n from the line's
  // nearest point q out to x, dl how far
  float dome(vec2 x, vec2 c, vec2 ax, float e, float rr, out vec2 n, out float dl, out vec2 q) {
    vec2 d = x - c;
    q = c + ax * clamp(dot(d, ax), -e, e);
    n = x - q;
    dl = length(n);
    return 1.0 - smoothstep(0.0, rr, dl);
  }
`;

// ---- 1. the bodies on the grid
const SPLAT_VERT = /* glsl */ `${HEAD}${PATH}${KERNEL}
  in vec3 position;
  uniform sampler2D uS0, uS1, uB0, uB1;
  uniform int uSW;
  flat out vec2 vC;
  flat out vec2 vAx;
  flat out vec2 vK;
  void main() {
    ivec2 t = ivec2(gl_VertexID % uSW, gl_VertexID / uSW);
    vec4 S0 = texelFetch(uS0, t, 0), S1 = texelFetch(uS1, t, 0), B0 = texelFetch(uB0, t, 0), B1 = texelFetch(uB1, t, 0);
    float rk, rr; int R, stride;
    kernelOf(B0.x, B0.y, rk, rr, R, stride);
    vC = S0.xy;
    float ang = S1.x + B1.x;
    vAx = vec2(cos(ang), sin(ang));
    vK = vec2(B0.x, rr);
    vec2 g = vec2((S0.x - uGridS) / uGridA.x, (S0.y + uGridA.w) / uGridA.x);
    gl_Position = vec4(g / uGridA.yz * 2.0 - 1.0, position.x * 0.0, 1.0);
    gl_PointSize = float(2 * R + 2);
    // (in the air over a fall, under at its foot, gone at an end: nothing to run into)
    float e = rowAtS(S0.x);
    vec4 r2 = rowF(e, 2.0), r3 = rowF(e, 3.0);
    if (r2.z > 0.5 || r2.w > 0.3 || r3.x < 0.3) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const SPLAT_FRAG = /* glsl */ `${HEAD}${KERNEL}
  flat in vec2 vC;
  flat in vec2 vAx;
  flat in vec2 vK;
  layout(location = 0) out vec4 o;
  void main() {
    vec2 x = vec2(uGridS, -uGridA.w) + gl_FragCoord.xy * uGridA.x, n, q;
    float dl, K = dome(x, vC, vAx, vK.x, vK.y, n, dl, q);
    if (K <= 0.0) discard;
    o = vec4(K, 0.0, 0.0, 0.0);
  }
`;

// ---- 2. each body moved; where it is in the world
const STEP_VERT = /* glsl */ `${HEAD}
  in vec3 position;
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const STEP_FRAG = /* glsl */ `${HEAD}${PATH}${KERNEL}
  #define FLOW_RANGE ${FLOW_RANGE.toFixed(1)}
  uniform sampler2D uS0, uS1, uB0, uB1, uGrid, uSdf, uField, uField2, uNoise;
  // the still things' field: its cell (m), texels along and across
  uniform vec3 uSdfA;
  uniform int uSW, uN;
  uniform float uDt, uTime, uSimOn;
  uniform vec4 uSurf, uRipple2;
  // how hard they push one another off, how hard they are held off as they close (1/s), how hard the still things
  // push back (share of the way out a step)
  uniform vec3 uTune;
  ${ROUGH}
  ${SHORE_GLSL}
  layout(location = 0) out vec4 oS0;
  layout(location = 1) out vec4 oS1;
  layout(location = 2) out vec4 oP0;
  layout(location = 3) out vec4 oP1;

  // how far from what stands still (m), and the way out of it
  float still(vec2 p) { return texture(uSdf, vec2(p.x - uGridS, p.y + uGridA.w) / (uSdfA.x * uSdfA.yz)).r; }
  vec2 stillGrad(vec2 p) {
    float h = 0.5 * uSdfA.x;
    return vec2(still(p + vec2(h, 0.0)) - still(p - vec2(h, 0.0)), still(p + vec2(0.0, h)) - still(p - vec2(0.0, h))) / (2.0 * h);
  }
  // where on the river's field (s, across)
  vec2 fieldUV(vec2 p, vec4 r1) { return vec2(p.x / uPathB.x, (p.y + r1.w + uPathB.y) / (r1.z + r1.w + 2.0 * uPathB.y)); }
  // the water's motion at p (along, across): the river's own at the row, slower toward its banks; and how it parts
  // round a rock, is slack in its lee and runs out from a fall's foot (the field)
  vec2 water(vec2 p, vec4 r1, float vRow) {
    float w = p.y >= 0.0 ? r1.z : r1.w, sh = min(abs(p.y) / max(w, 0.1), 1.0);
    vec2 bend = (textureLod(uField2, fieldUV(p, r1), 0.0).rg - 128.0 / 255.0) * (2.0 * FLOW_RANGE);
    return vec2(vRow * (1.0 - 0.55 * sh * sh * sh) + bend.x, bend.y);
  }

  void main() {
    ivec2 f = ivec2(gl_FragCoord.xy);
    if (f.y * uSW + f.x >= uN) { oS0 = oS1 = oP0 = oP1 = vec4(0.0); return; }
    vec4 S0 = texelFetch(uS0, f, 0), S1 = texelFetch(uS1, f, 0), B0 = texelFetch(uB0, f, 0), B1 = texelFetch(uB1, f, 0);
    vec2 c = S0.xy, v = S0.zw;
    float th = S1.x, om = S1.y, E0 = S1.z, dt = uDt;
    float e = B0.x, r = B0.y, m = B0.z, tau = B0.w, phi = B1.x, spin = B1.y, seed = B1.z;
    float ei = rowAtS(c.x);
    vec4 r1 = rowF(ei, 1.0), r2 = rowF(ei, 2.0), r3 = rowF(ei, 3.0);
    float vRow = r2.x, E = E0;
    // (going under at its end, or not yet up at its start: carried on, nothing touching it. At a dead end the water
    // all but stops: left to it, what drifts gathered there, unseen, and never came round again)
    bool gone = r3.x < 0.3, sinking = r3.x < 0.99 && c.x > 0.5 * (uPathB.z + uPathB.w);
    if (r2.z > 0.5 || r2.w > 0.3 || gone) {
      // thrown over a fall, under at its foot: carried along the path, nothing touching it
      v = vec2(max(vRow, sinking ? 0.4 : 0.0), 0.0);
      om *= exp(-dt);
      E = 0.0;
    } else if (dt > 0.0) {
      // the water takes it along, wandering a little across as what floats does
      vec2 u = water(c, r1, vRow);
      u.y += 0.04 * sin(uTime * (0.11 + 0.07 * seed) + seed * 41.0) * min(1.0, 0.3 + vRow);
      v += (u - v) * (1.0 - exp(-dt / tau));
      // and turns it where it runs faster one side of it than the other; its own slow turning
      float h = 0.3 + 0.5 * (e + r);
      vec2 ua = water(c + vec2(0.0, h), r1, vRow), ub = water(c - vec2(0.0, h), r1, vRow);
      vec2 uc = water(c + vec2(h, 0.0), r1, vRow), ud = water(c - vec2(h, 0.0), r1, vRow);
      float curl = 0.25 * ((uc.y - ud.y) - (ua.x - ub.x)) / h;
      om += (curl + spin - om) * (1.0 - exp(-dt / (1.0 + 1.5 * (e + r))));
      // ---- the others: what of theirs overlaps its own dome on the grid (its own taken off)
      float rk, rr; int R, stride;
      kernelOf(e, r, rk, rr, R, stride);
      float ang = th + phi;
      vec2 ax = vec2(cos(ang), sin(ang));
      ivec2 g0 = ivec2(floor(vec2((c.x - uGridS) / uGridA.x, (c.y + uGridA.w) / uGridA.x)));
      ivec2 gn = ivec2(uGridA.yz);
      vec2 F = vec2(0.0);
      float T = 0.0;
      E = 0.0;
      float cs = uGridA.x;
      for (int j = -R; j <= R; j += stride) {
        int gy = g0.y + j;
        if (gy < 0 || gy >= gn.y) continue;
        // (only the cells of this line its dome reaches: a long piece lying along or across the grid covers few of each)
        float y = (float(gy) + 0.5) * cs - uGridA.w - c.y, t0 = -e, t1 = e;
        if (abs(ax.y) > 1e-4) { float ta = (y - rr) / ax.y, tb = (y + rr) / ax.y; t0 = max(-e, min(ta, tb)); t1 = min(e, max(ta, tb)); }
        else if (abs(y) > rr) continue;
        if (t0 > t1) continue;
        float xa = c.x + ax.x * t0 - uGridS, xb = c.x + ax.x * t1 - uGridS;
        int i0 = max(int(ceil((min(xa, xb) - rr) / cs - 0.5)), 0), i1 = min(int(floor((max(xa, xb) + rr) / cs - 0.5)), gn.x - 1);
        // (on the body's own lattice, as a heap takes every few cells)
        i0 = g0.x + stride * int(ceil(float(i0 - g0.x) / float(stride)));
        for (int gx = i0; gx <= i1; gx += stride) {
          vec2 x = vec2(uGridS, -uGridA.w) + (vec2(gx, gy) + 0.5) * cs, n, q;
          float dl, K = dome(x, c, ax, e, rr, n, dl, q);
          if (dl >= rr) continue;
          float o = texelFetch(uGrid, ivec2(gx, gy), 0).r - K;
          if (o <= 0.002) continue;
          // (pushed off it where they overlap: down the slope of its own dome, as hard as theirs is high there)
          float t = dl / rr;
          vec2 fij = -o * 6.0 * t * (1.0 - t) / rr * n / max(dl, 1e-4);
          F += fij;
          T += (q.x - c.x) * fij.y - (q.y - c.y) * fij.x;
          E += o * K;
        }
      }
      float cell2 = uGridA.x * uGridA.x * float(stride * stride);
      F *= cell2; T *= cell2; E *= cell2;
      float I = m * (e * e / 3.0 + 0.5 * r * r) + 1e-5;
      v += F * (uTune.x / m) * dt;
      om += T * (uTune.x / I) * dt;
      // (held off the harder the faster its overlap grows: what closes on it is stopped, never thrown back)
      float Fl = length(F);
      if (Fl > 1e-6 && E > E0) v += F / Fl * min((E - E0) / (Fl * dt), 3.0) * min(1.0, uTune.y * dt);
      // ---- what stands still: the banks (never narrower than it is wide), the rocks, the caught heaps
      float rs = min(r, 0.45 * (r1.z + r1.w));
      int NS = e > 0.4 * r ? 5 : 1;
      vec2 dc = vec2(0.0), nAll = vec2(0.0);
      float dth = 0.0, hits = 0.0;
      for (int k = 0; k < 5; k++) {
        if (k >= NS) break;
        float tk = NS == 1 ? 0.0 : float(k) / float(NS - 1) * 2.0 - 1.0;
        vec2 p = c + ax * (tk * e);
        float d = still(p);
        if (d >= rs) continue;
        vec2 g = stillGrad(p);
        float gl = length(g);
        vec2 nn = gl > 1e-4 ? g / gl : vec2(0.0, c.y > 0.0 ? -1.0 : 1.0);
        float pen = rs - d;
        dc += nn * pen;
        dth += ((p.x - c.x) * nn.y - (p.y - c.y) * nn.x) * pen / (e * e + r * r);
        nAll += nn * pen;
        hits += 1.0;
      }
      if (hits > 0.0) {
        c += dc / hits * uTune.z;
        th += 0.5 * dth / hits;
        vec2 nA = normalize(nAll);
        float vn = dot(v, nA);
        if (vn < 0.0) v -= nA * vn;
        // (sliding along it, slowed)
        v -= (v - nA * dot(v, nA)) * (1.0 - exp(-dt * 2.0));
        om *= exp(-dt * 2.0);
      }
      if (sinking) v.x = max(v.x, 0.4 * (1.0 - r3.x));
      float vmax = 1.5 * vRow + 1.5, vl = length(v);
      if (vl > vmax) v *= vmax / vl;
      om = clamp(om, -3.0, 3.0);
    }
    c += v * dt;
    th += om * dt;
    th = mod(th + 3.14159265, 6.2831853) - 3.14159265;
    // (gone at its end, it comes up again at its start: as far across, by its share of the width there)
    float s0 = uPathB.z, s1 = uPathB.w;
    if (c.x >= s1) {
      float w1 = c.y >= 0.0 ? r1.z : r1.w;
      c.x = s0 + mod(c.x - s1, 1.0);
      vec4 n1 = rowF(rowAtS(c.x), 1.0);
      c.y *= (c.y >= 0.0 ? n1.z : n1.w) / max(w1, 0.1);
    }
    if (c.x < s0) { c.x = s0; v.x = max(v.x, 0.0); }
    // ---- where it is in the world, for the drawing
    float ej = rowAtS(c.x);
    vec4 q0 = rowF(ej, 0.0), q1 = rowF(ej, 1.0), q2 = rowF(ej, 2.0), q3 = rowF(ej, 3.0);
    vec2 head = q1.xy / max(length(q1.xy), 1e-4), left = vec2(head.y, -head.x);
    vec3 anchor = vec3(q0.x + left.x * c.y, q0.z, q0.y + left.y * c.y);
    float turbV = q2.y, air = q2.z, dive = q2.w, spd = max(v.x, 0.0);
    vec2 fuv = fieldUV(c, q1);
    // the surface it floats on, moved as the water's vertices are (water.ts): a fall's foot surges, rough water heaves
    if (air < 0.5) {
      vec4 fA = textureLod(uField, fuv, 0.0), fB = textureLod(uField2, fuv, 0.0);
      anchor.y += (0.1 * fA.a + 0.035 * fB.a) * heave(anchor.xz, uTime) * uSimOn;
      turbV = min(clamp(turbV + fA.g * 2.8, 0.0, 4.0) + 1.8 * fastK(spd), 4.0);
      float A = roughA(turbV, spd, uSurf, uRipple2);
      if (A > 1e-3) {
        vec2 fl = head * spd;
        float ph = fract(uTime / 2.4 + 0.6 * texture(uNoise, anchor.xz * 0.011).r), wB = abs(ph * 2.0 - 1.0);
        float wn = inversesqrt(wB * wB + (1.0 - wB) * (1.0 - wB));
        vec2 ra = anchor.xz - fl * ph * 2.4, rb = anchor.xz - fl * fract(ph + 0.5) * 2.4 + vec2(0.37, 0.19);
        anchor.y += A * ((1.0 - wB) * wn * roughN(uNoise, ra, uRipple2) + wB * wn * roughN(uNoise, rb, uRipple2));
      }
    }
    oS0 = vec4(c, v);
    oS1 = vec4(th, om, E, q3.x);
    oP0 = vec4(anchor, q3.y);
    // (its length's way in the world; how far into the air over a fall and how far under at its foot, in one; how
    // rough the water is; how far across the river's field)
    oP1 = vec4(atan(head.y, head.x) - th, floor(clamp(air, 0.0, 1.0) * 255.0) + clamp(dive, 0.0, 0.999), min(turbV, 2.0), fuv.y);
  }
`;

const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true } as const;

/** what the drawing reads of a river's bodies (by reference: the textures change each step): where each is on the
 *  river and its speed, its turn and how faded, where it is in the world, which way it points and how far through a
 *  fall; the textures' width */
export interface TrashSimUniforms { uSimS0: THREE.IUniform; uSimS1: THREE.IUniform; uSimP0: THREE.IUniform; uSimP1: THREE.IUniform; uSimW: THREE.IUniform; /** ACCRA: how long ago (s) the state drawn was, the drawing moving each on by its speed and turn for it */ uSimAge: THREE.IUniform }

/** a river's drifting trash, moved (one per dirty river with anything drifting) */
export class TrashSim {
  readonly u: TrashSimUniforms = { uSimS0: { value: null }, uSimS1: { value: null }, uSimP0: { value: null }, uSimP1: { value: null }, uSimW: { value: SIM_W }, uSimAge: { value: 0 } };
  /** how hard they push one another off, how hard they are held off as they close (1/s), how much of the way out of
   *  a bank or a rock a step (the console's: __rivers.rivers.trashSims[0].tune) */
  readonly tune = new THREE.Vector3(2.5, 25, 0.7);
  /** stepped at least once (its pose textures hold something: the drawing waits for it) */
  ready = false;
  private readonly states: THREE.WebGLRenderTarget[];
  private readonly grid: THREE.WebGLRenderTarget;
  private readonly owned: { dispose(): void }[] = [];
  private readonly init: THREE.DataTexture[];
  private readonly splat: THREE.RawShaderMaterial;
  private readonly stepM: THREE.RawShaderMaterial;
  private readonly points: THREE.Points;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly clear = new THREE.Color();
  private cur = -1;
  /** ACCRA: the river's time the last step took it on (s): how much older the state drawn is than the newest */
  private lastH = 0;

  constructor(t: TrashOut, field: THREE.Texture, field2: THREE.Texture, shared: { uTime: THREE.IUniform; uNoise: THREE.IUniform; uSimOn: THREE.IUniform }, water: Record<string, THREE.IUniform>) {
    const H = t.simH, block = SIM_W * H * 4;
    const data = (b: number) => {
      const d = new THREE.DataTexture(t.sim.subarray(b * block, (b + 1) * block), SIM_W, H, THREE.RGBAFormat, THREE.FloatType);
      d.minFilter = d.magFilter = THREE.NearestFilter;
      d.generateMipmaps = false;
      d.needsUpdate = true;
      this.owned.push(d);
      return d;
    };
    this.init = [data(0), data(1)];
    const b0 = data(2), b1 = data(3);
    const path = new THREE.DataTexture(t.path, t.pathW, t.pathH, THREE.RGBAFormat, THREE.FloatType);
    path.minFilter = path.magFilter = THREE.NearestFilter;
    path.generateMipmaps = false;
    path.needsUpdate = true;
    const sdf = new THREE.DataTexture(t.sdf, t.sdfW, t.sdfH, THREE.RedFormat, THREE.HalfFloatType);
    sdf.minFilter = sdf.magFilter = THREE.LinearFilter;
    sdf.wrapS = sdf.wrapT = THREE.ClampToEdgeWrapping;
    sdf.generateMipmaps = false;
    sdf.needsUpdate = true;
    const rt = () => new THREE.WebGLRenderTarget(SIM_W, H, { count: 4, type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.states = [rt(), rt(), rt()];
    const [cell, gw, gh, reach, gs] = t.grid;
    this.grid = new THREE.WebGLRenderTarget(gw, gh, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.owned.push(path, sdf, ...this.states, this.grid);
    const [rows, K, s0, s1, length, margin] = t.info;
    const common = {
      uPath: { value: path }, uPathA: { value: new THREE.Vector4(rows, K, t.pathW, 0) }, uPathB: { value: new THREE.Vector4(length, margin, s0, s1) },
      uGridA: { value: new THREE.Vector4(cell, gw, gh, reach) }, uGridS: { value: gs },
      uS0: { value: this.init[0] }, uS1: { value: this.init[1] }, uB0: { value: b0 }, uB1: { value: b1 }, uSW: { value: SIM_W },
    };
    this.splat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SPLAT_VERT, fragmentShader: SPLAT_FRAG, uniforms: common, depthTest: false, depthWrite: false, ...ADD });
    this.stepM = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: STEP_VERT, fragmentShader: STEP_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        ...common, uGrid: { value: this.grid.texture }, uSdf: { value: sdf }, uSdfA: { value: new THREE.Vector3(t.sdfCell, t.sdfW, t.sdfH) },
        uField: { value: field }, uField2: { value: field2 }, uNoise: shared.uNoise, uTime: shared.uTime, uSimOn: shared.uSimOn,
        uSurf: water.uSurf, uRipple2: water.uRipple2, uN: { value: t.bodies }, uDt: { value: 0 }, uTune: { value: this.tune },
      },
    });
    this.owned.push(this.splat, this.stepM);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(t.bodies * 3), 3));
    this.points = new THREE.Points(pg, this.splat);
    this.points.frustumCulled = false;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri, this.stepM);
    this.quad.frustumCulled = false;
    this.owned.push(pg, tri);
  }

  /** a step (dt s: a long frame in two steps, never more than 1/15 s of the river's time). The drawing reads what
   *  the last frame's step left, never what this one writes: drawn from the step just made, the frame's scene waited
   *  for the GPU to finish it (0.45 ms of a 3.6 ms frame, for 0.05 ms of work). So three states: the one drawn, and the
   *  two a long frame's steps write */
  step(renderer: THREE.WebGLRenderer, dt: number, sub = 1 / 50): void { // ACCRA: `sub` the longest step taken whole (a far river's: 1/30 s, as a long frame's halves)
    if (this.cur >= 0) this.show(this.cur);
    const prev = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    renderer.setClearColor(0x000000, 0);
    const n = dt > sub ? 2 : 1, h = Math.min(dt, 1 / 15) / n;
    this.lastH = this.cur >= 0 ? h * n : 0; // ACCRA
    for (let k = 0; k < n; k++) {
      const s0 = this.cur < 0 ? this.init[0] : this.states[this.cur].textures[0], s1 = this.cur < 0 ? this.init[1] : this.states[this.cur].textures[1];
      this.splat.uniforms.uS0.value = this.stepM.uniforms.uS0.value = s0;
      this.splat.uniforms.uS1.value = this.stepM.uniforms.uS1.value = s1;
      renderer.setRenderTarget(this.grid);
      renderer.clear(true, false, false);
      renderer.render(this.points, this.cam);
      const next = (this.cur + 1) % 3;
      this.stepM.uniforms.uDt.value = h;
      renderer.setRenderTarget(this.states[next]);
      renderer.render(this.quad, this.cam);
      this.cur = next;
    }
    renderer.setRenderTarget(prev);
    renderer.setClearColor(this.clear, alpha);
    // (the first: nothing before it to draw)
    if (!this.ready) { this.show(this.cur); this.ready = true; }
  }
  /** ACCRA: how long ago the state drawn was (the last step's time and `owed` since it, s; a quarter of a second at
   *  most): what it is drawn moved on by, so a river stepped less often than it is drawn still moves every frame */
  age(owed: number): void { this.u.uSimAge.value = Math.min(this.lastH + owed, 0.25); }
  /** its programs made before its first step (going dirty does not wait on them) */
  warm(renderer: THREE.WebGLRenderer): Promise<unknown> {
    return Promise.all([renderer.compileAsync(this.points, this.cam), renderer.compileAsync(this.quad, this.cam)]).catch(() => {});
  }
  private show(i: number): void {
    const tx = this.states[i].textures;
    this.u.uSimS0.value = tx[0]; this.u.uSimS1.value = tx[1]; this.u.uSimP0.value = tx[2]; this.u.uSimP1.value = tx[3];
  }

  /** what its textures hold on the GPU (bytes) */
  get bytes(): number {
    const g = this.grid, st = this.states[0];
    return g.width * g.height * 2 + st.width * st.height * 16 * 4 * this.states.length;
  }

  dispose(): void { for (const o of this.owned) o.dispose(); }
}
