// Bubbles under the fall: the air the fall drives into its pool, as particles of their own riding the particle fluid
// (fluid.ts). Each is born where one of the fall's particles has just gone into the water, with its speed; from then
// on it goes where the fluid's water goes (its grid's velocity, a step at a time), plus its own rise (larger rise
// faster) and a swirl finer than the grid's cells. It bursts at the river's surface, dissolves when it has lived its
// time (the fine ones), or is lost out of the box. So they are driven down under the curtain, swept out and round by
// the pool's eddies and boil back up, as the fluid's own water does.
// Three kinds, a slot's for good: froth (pinheads churned in just under the surface, gone in a second or so), fine
// (a millimetre or two, carried down and off downstream), and big (a centimetre or more, flattened, wobbling up).
// A fine or froth particle stands for a little cloud of them (seven beads a few centimetres across, moving with it):
// the haze of pinheads a plunge pool is full of, at a seventh of the particles.
// Drawn twice from the same state: with the camera dry, into the scene before the frame's copy (so the water above
// them refracts and tints them); with it under water, after the water, writing their depth (so the final pass's fog
// is the bubble's own distance's, not what is behind it). Each is a sphere's silhouette: a pale body, a rim that
// mirrors the bright surface above and the dark bed below (total internal reflection), a glint; drawn out along its
// motion (a camera's streak); a bead when too small to see its rim, fainter as it covers less of its pixel. Under
// water its depth is written (the final pass's fog is its own distance's): what shows through its see-through body
// and edge is given the fog of the water between it and the bubble, and how faint it is (a streak, a fading one, a
// bead smaller than a pixel) is drawn as how many of its pixels are drawn, so the bed never shows through unfogged.
// Cost: one pass a fluid step over the bubbles' texture (128 wide), one draw of quads a frame (all of a cloud's beads
// close to, fewer far off).
import * as THREE from 'three';
import type GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { GRID, HEAD, PW, QUAD_VERT, STEP, type FluidBox, type FluidInternals } from './fluid';
import { TINTS } from './model';

const BW = 128;
/** instances a slot: the beads of a fine or froth one's cloud */
const BEADS = 7;
const STORE = 'fountain:bubbles';

export interface PlumeTune {
  on: boolean;
  /** drawn with the camera dry too (seen through the water) */
  above: boolean;
  /** slots (rounded to rows of 128); a change starts them again */
  count: number;
  /** x their radius */
  size: number;
  /** the share of big ones and of froth (the rest fine) */
  big: number;
  froth: number;
  /** x their own rise */
  rise: number;
  /** x the water's velocity they take */
  follow: number;
  /** m under the surface a fall's particle may be and still give one its birth, and how fast it must still be
   *  going down (m/s: one swept off downstream is not where the air goes in) */
  deep: number;
  plunge: number;
  /** m/s and m: the swirl finer than the grid */
  swirl: number;
  swirlSize: number;
  /** s: how long the fine ones last (froth about a second, big ones twice this) */
  life: number;
  /** x how wide the cloud of beads each fine or froth particle stands for is */
  cloud: number;
  wobble: number;
  /** s of motion drawn as a streak */
  streak: number;
  bright: number;
  opacity: number;
  /** debug: froth blue, fine green, big red */
  byKind: boolean;
}

const BASE: Omit<PlumeTune, 'count'> = {
  on: true, above: true, size: 1.2, big: 0.15, froth: 0.35, rise: 1, follow: 1, deep: 1.2, plunge: 1.5, swirl: 0.25, swirlSize: 0.35,
  life: 1.5, cloud: 2, wobble: 1, streak: 0.008, bright: 2.2, opacity: 0.9, byKind: false,
};

// ---- what the step and the drawing agree on: a slot's kind, a bubble's life
const KIND = /* glsl */ `
  uniform float uBig, uFroth, uLife;
  vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
  // 0 froth, 1 fine, 2 big
  float kindOf(int id) { float u = h3(vec2(float(id) * 0.173 + 0.31, 5.17)).x; return u < uBig ? 2.0 : (u > 1.0 - uFroth ? 0.0 : 1.0); }
  // (s; from the radius's last digits: a random number each bubble carries from its birth)
  float lifeOf(float kind, float r) { float u = fract(r * 1e5); return kind > 1.5 ? uLife * 2.0 : kind > 0.5 ? uLife * (0.5 + 0.5 * u) : 0.4 + 0.8 * u; }
`;

// ---- a step: carried by the fluid's water. State: position (cells) + age (s; < 0 waiting to be born), velocity
// (cells/s) + radius (m)
const STEP_FRAG = /* glsl */ `${HEAD}${GRID}${KIND}
  uniform sampler2D uPos, uVel, uNew, uW, uFPos, uFVel;
  uniform int uPool, uFN;
  uniform float uDt, uTime, uLevel, uH, uFollow, uRise, uSize, uSwirl, uSwirlK, uDeep, uPlunge;
  layout(location = 0) out vec4 oPos;
  layout(location = 1) out vec4 oVel;
  // the water's velocity at p (cells/s) from the faces that had water near; have: how much of each there was (least)
  vec3 water(vec3 p, out float have) {
    vec3 v = vec3(0.0), ws = vec3(0.0);
    for (int a = 0; a < 3; a++) {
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
        v[a] += w * texelFetch(uNew, f, 0)[a];
        ws[a] += w;
      }
    }
    have = min(ws.x, min(ws.y, ws.z));
    return v / max(ws, vec3(1e-5));
  }
  float radius(float kind, float u) {
    if (kind > 1.5) return mix(0.004, 0.015, u * u);
    if (kind > 0.5) return mix(0.0005, 0.0024, u * sqrt(u));
    return mix(0.0003, 0.0009, u);
  }
  // m/s: a pinhead barely rises; from a couple of millimetres they all rise at about a quarter of a metre a second
  float riseOf(float r) { return (0.03 + 0.26 * smoothstep(0.0002, 0.0018, r)) * uRise; }
  void main() {
    ivec2 t = ivec2(gl_FragCoord.xy);
    int id = t.y * ${BW} + t.x;
    vec4 P = texelFetch(uPos, t, 0), V = texelFetch(uVel, t, 0);
    vec3 p = P.xyz, v = V.xyz;
    float age = P.w + uDt, r = V.w, kind = kindOf(id);
    if (P.w < 0.0 && age < 0.0) { oPos = vec4(p, age); oVel = V; return; }
    bool die = P.w < 0.0;
    if (!die) {
      float have;
      vec3 u = water(p, have);
      bool wet = have > 0.3;
      // eddies finer than the grid's cells: a slow field of swirls, the same for bubbles side by side
      vec3 q = p * (uH / max(uSwirlK, 0.03));
      vec3 sw = vec3(sin(q.y * 1.7 + uTime * 1.3 + 2.0 * sin(q.z * 1.1 + uTime * 0.7)),
                     0.6 * sin(q.z * 1.3 - uTime * 1.1 + 2.0 * sin(q.x * 1.5 - uTime * 0.5)),
                     sin(q.x * 1.9 + uTime * 0.9 + 2.0 * sin(q.y * 1.2 + uTime * 0.6)));
      // (a bubble has next to no mass of its own: it takes the water's velocity almost at once; froth takes only part
      // of a downward push, so it churns near the top where it is made. Where there is no water near, the air between
      // the fluid's surface and the river's, it keeps on as it was going, its rise slowing a fall: one born as the
      // fall goes in goes on down into the water, not stopped and burst in that thin gap)
      vec3 uf = u * uFollow;
      if (kind < 0.5 && uf.y < 0.0) uf.y *= 0.3;
      vec3 want = wet ? uf + sw * (uSwirl / uH) : v;
      want.y += riseOf(r) / uH;
      v = mix(v, want, wet ? 0.45 : 0.12);
      float sp = length(v), vm = 0.9 / uDt;
      if (sp > vm) v *= vm / sp;
      p += v * uDt;
      // out of the box (downstream the fluid's own water is taken away there too); kept over the ground
      if (p.x < 0.02 || p.x > float(uN.x) - 0.02 || p.z < 0.02 || p.z > float(uN.z) - 1.5) die = true;
      float gh = max(texelFetch(uGround, ivec2(clamp(ivec2(floor(p.xz)), ivec2(0), uN.xz - 1)), 0).r, 0.0) + 0.05;
      if (p.y < gh) { p.y = gh; v.y = max(v.y, 0.0); }
      // at the surface it bursts; the fine ones dissolve
      if (p.y > uLevel - r / uH || age > lifeOf(kind, r)) die = true;
    }
    if (die) {
      // born again where one of the fall's particles has just gone in under the surface: still plunging, at its speed
      // (one carried off downstream near the top is not where the air goes in). A few tried; none: it waits a moment
      for (int k = 0; k < 8; k++) {
        vec3 hk = h3(vec2(float(id) * 0.37 + float(k) * 13.1, fract(uTime * 0.371 + float(k) * 0.17) * 613.0));
        int j = uPool + min(int(hk.x * float(uFN - uPool)), uFN - uPool - 1);
        ivec2 jt = ivec2(j % ${PW}, j / ${PW});
        vec4 J = texelFetch(uFPos, jt, 0);
        float under = (uLevel - J.y) * uH;
        if (J.w <= 0.0 || under < 0.04 || under > uDeep) continue;
        vec3 jv = texelFetch(uFVel, jt, 0).xyz;
        if (jv.y * uH > -uPlunge) continue;
        p = J.xyz + (h3(hk.zy * 91.7) - 0.5) * 0.5;
        oPos = vec4(p, 0.0);
        oVel = vec4(jv, radius(kind, hk.y) * uSize);
        return;
      }
      vec3 hw = h3(vec2(float(id) * 0.71 + 0.13, fract(uTime * 0.618) * 977.0));
      oPos = vec4(p, -0.02 - 0.06 * hw.x);
      oVel = vec4(0.0, 0.0, 0.0, r);
      return;
    }
    oPos = vec4(p, age); oVel = vec4(v, r);
  }
`;
// (all waiting, each its own time: they are born over the first second)
const INIT_FRAG = /* glsl */ `${HEAD}
  layout(location = 0) out vec4 oPos;
  layout(location = 1) out vec4 oVel;
  void main() {
    vec2 f = gl_FragCoord.xy;
    oPos = vec4(0.0, 0.0, 0.0, -0.01 - fract(sin(dot(f, vec2(12.9898, 78.233))) * 43758.5453));
    oVel = vec4(0.0);
  }
`;

// ---- drawn: a quad a bead, drawn out along its motion. A slot has BEADS instances: a big one draws the first alone;
// a fine or froth one all of them, each a bead where its cloud's own numbers put it in a ball round the particle
// (each bead its own small quad: one quad as wide as the cloud shaded mostly nothing, at a great many pixels). The
// instances run bead by bead (every slot's first, then every slot's second...), so far off, where a cloud is a few
// pixels or less, the draw stops after fewer of them, and further still after a share of the slots' first beads; what
// is drawn stands for what is not (its cover, x uThin: what a pixel gets of them stays the same). Drawn all the time,
// 172 thousand quads cost 1.7 ms a frame seen from across the valley, a pixel or two of bubbles taking them all
const DRAW_VERT = /* glsl */ `${KIND}
  uniform sampler2D uPos, uVel;
  uniform mat4 uModel;
  uniform float uLevelY, uPx, uShutter, uOpacity, uWobble, uByKind, uCloud, uThin, uThinCloud;
  uniform int uSlots;
  uniform vec3 uLight, uAbsorb;
  varying vec2 vQ; varying vec3 vS; varying vec2 vDir; varying vec3 vL; varying vec3 vWorld;
  varying float vA; varying float vKeep; varying float vSmall; varying float vViewZ; varying float vDither;
  void main() {
    int id = gl_InstanceID % uSlots, bead = gl_InstanceID / uSlots;
    ivec2 t = ivec2(id % ${BW}, id / ${BW});
    vec4 P = texelFetch(uPos, t, 0), V = texelFetch(uVel, t, 0);
    float kind = kindOf(id);
    if (P.w < 0.0 || (bead > 0 && (kind > 1.5 || uCloud <= 0.0))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float r = V.w, age = P.w;
    vec3 p = (uModel * vec4(P.xyz, 1.0)).xyz, wv = mat3(uModel) * V.xyz;
    vec3 hb = h3(vec2(float(id) * 0.917 + 0.5, float(bead) * 3.71 + 1.3));
    if (kind < 1.5) {
      // a bead of the cloud: somewhere in a ball round the particle, a little larger or smaller than its own size,
      // the cloud slowly turning over
      vec3 b = normalize(hb * 2.0 - 1.0 + 1e-3) * pow(fract(hb.x * 7.31 + hb.z), 0.33);
      float ca = age * (0.6 + hb.y), cs = cos(ca), sn = sin(ca);
      b.xz = mat2(cs, -sn, sn, cs) * b.xz;
      if (bead > 0) { p += b * uCloud * (kind > 0.5 ? 0.035 : 0.05); r *= 0.6 + 0.8 * hb.z; }
    }
    // the big ones zigzag as they rise, and their flattening breathes
    float big = smoothstep(0.0022, 0.005, r) * uWobble, ph = float(id) * 2.39, w = 34.5;
    p.xz += big * r * 1.4 * vec2(sin(age * w + ph), cos(age * w * 0.83 + ph * 1.7));
    // the light that reaches it, through the water above it
    vec3 L = uLight * exp(-uAbsorb * max(uLevelY - p.y, 0.0));
    #ifndef UNDER
      // (seen from above it is seen up through that water too: deep in cloudy water, nothing of it is left to draw)
      if (dot(L, vec3(0.333)) * exp(-min(uAbsorb.r, min(uAbsorb.g, uAbsorb.b)) * max(uLevelY - p.y, 0.0)) < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    #endif
    if (uByKind > 0.5) L = (kind > 1.5 ? vec3(1.0, 0.3, 0.2) : kind > 0.5 ? vec3(0.3, 1.0, 0.35) : vec3(0.3, 0.5, 1.0)) * max(dot(L, vec3(0.333)), 0.3) * 2.0;
    vec4 mv = viewMatrix * vec4(p, 1.0), mv0 = viewMatrix * vec4(p - wv * uShutter, 1.0);
    float d = max(-mv.z, 1e-3), pxW = d * uPx;
    // (at least most of a pixel: smaller, it counts for less)
    float rd = max(r, pxW * 0.7), cov = (r * r) / (rd * rd);
    // flattened (big ones), seen from the side; round from above or below
    float asp = 1.0 - 0.38 * smoothstep(0.0025, 0.008, r) + 0.1 * big * sin(age * w * 1.3 + ph);
    float ys = mix(asp, 1.0, abs(normalize(p - cameraPosition).y));
    vec2 seg = mv.xy - mv0.xy;
    float len = length(seg);
    vec2 dir = len > 1e-6 ? seg / len : vec2(1.0, 0.0), perp = vec2(-dir.y, dir.x);
    float rA = rd * length(vec2(dir.x, ys * dir.y)), rP = rd * length(vec2(perp.x, ys * perp.y));
    vQ = vec2(position.x * (len * 0.5 + rA), position.y * rP);
    vS = vec3(len * 0.5, rA, rP);
    vDir = dir;
    vL = L;
    // fades: in as it is born, near the eye, out as a fine one dissolves; a streak's light spread along it
    float life = lifeOf(kind, V.w);
    float fade = smoothstep(0.0, 0.05, age) * smoothstep(0.04, 0.2, d) * (kind > 1.5 ? 1.0 : 1.0 - smoothstep(0.7 * life, life, age));
    vA = uOpacity * fade * (2.0 * rA) / (len + 2.0 * rA);
    vKeep = min(1.0, cov * uThin * (kind < 1.5 ? uThinCloud : 1.0));
    vWorld = p; vViewZ = d;
    // (under water, a bubble a few pixels across or less is drawn faint by drawing fewer of its pixels; a larger one
    // by its alpha)
    vDither = 1.0 - smoothstep(2.0, 4.0, min(rA, rP) / pxW);
    vSmall = 1.0 - smoothstep(1.2, 3.5, rd / pxW);
    gl_Position = projectionMatrix * vec4((mv.xy + mv0.xy) * 0.5 + dir * vQ.x + perp * vQ.y, mv.z, 1.0);
  }
`;
const DRAW_FRAG = /* glsl */ `
  varying vec2 vQ; varying vec3 vS; varying vec2 vDir; varying vec3 vL; varying vec3 vWorld;
  varying float vA; varying float vKeep; varying float vSmall; varying float vViewZ; varying float vDither;
  #ifdef UNDER
    // the frame's copy (colour, view depth) and the camera's fog under water (the final pass's, post.ts)
    uniform sampler2D uRefr;
    uniform vec2 uRes;
    uniform vec3 uFogAbsorb, uFogCol;
    uniform float uWaterY;
  #endif
  void main() {
    // where on the sphere's silhouette (the streak's straight middle is all the sphere's middle, across)
    float ax = max(abs(vQ.x) - vS.x, 0.0) / vS.y;
    vec2 n2 = vec2(sign(vQ.x) * ax, vQ.y / vS.z);
    float rho = length(n2);
    if (rho > 1.0) discard;
    vec2 ns = vDir * n2.x + vec2(-vDir.y, vDir.x) * n2.y;
    // a pale body; a rim past the angle the water mirrors all of (the bright surface above it, the bed below); a glint
    float rim = smoothstep(0.5, 0.95, rho);
    vec3 rimC = vL * mix(0.35, 2.4, smoothstep(-0.7, 0.7, ns.y));
    vec2 g = ns - vec2(-0.3, 0.45);
    // (drawn out by its motion, it is its look averaged: flat, no glint)
    float smear = vS.x / (vS.x + vS.y);
    vec3 col = mix(mix(vL * 0.85, rimC, rim) + vL * 3.0 * exp(-dot(g, g) * 40.0), vL * 1.1, smear);
    float a = mix(0.62, 0.97, rim) * (1.0 - smoothstep(0.85, 1.0, rho));
    // too small to see its rim: a pale bead
    col = mix(col, vL * 1.2, vSmall);
    a = mix(a, 1.0 - smoothstep(0.5, 1.0, rho), vSmall);
    #ifdef UNDER
      // (how much of it there is here, a streak's spread light, a fading one, a bead smaller than its pixel: for a
      // small one, as how many pixels it is drawn in, not how faint; a pixel not drawn shows what is behind with its
      // own fog and shafts, which a faint pixel writing the bubble's depth would cut short, a dark thread)
      float cover = vA * vKeep;
      if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > mix(1.0, cover, vDither)) discard;
      a *= mix(cover, 1.0, vDither);
      // Its depth is written, so the final pass fogs this pixel as far off as the bubble. What shows through it is
      // further: put on it the fog of the water between the two (k of the light from behind gets through that water;
      // the rest is the fog's own colour), so it comes out as fogged as it would without the bubble. Exact for one
      // channel (k's weighted mean, in the alpha), near for the others
      vec3 rd = vWorld - cameraPosition;
      float db = length(rd);
      rd /= max(db, 1e-4);
      float behind = textureLod(uRefr, gl_FragCoord.xy / uRes, 0.0).a * db / max(vViewZ, 1e-3);
      float toSurf = rd.y > 1e-4 ? max((uWaterY - cameraPosition.y) / rd.y, 0.0) : 1e5;
      float d0 = min(db, toSurf), d1 = max(min(behind, toSurf), d0);
      vec3 k = exp(-uFogAbsorb * (d1 - d0));
      vec3 fog = uFogCol * exp(-uFogAbsorb * max(uWaterY - cameraPosition.y, 0.0) * 0.5);
      gl_FragColor = vec4(col * a + (1.0 - a) * fog * (1.0 - k), 1.0 - (1.0 - a) * dot(k, vec3(0.25, 0.5, 0.25)));
    #else
      a *= vA * vKeep;
      gl_FragColor = vec4(col * a, a);
    #endif
  }
`;

/** the bubbles under the fall the particle fluid is at the foot of */
export class BubblePlume {
  readonly tune: PlumeTune;
  private readonly defaults: PlumeTune;
  /** drawn with the camera dry (into the scene, before the frame's copy) and under water (after the water) */
  readonly above: THREE.Mesh;
  readonly under: THREE.Mesh;
  private state: THREE.WebGLRenderTarget[] = [];
  private si = 0;
  private rows = 0;
  private gen = -1;
  private fresh = true;
  private time = 0;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly stepM: THREE.RawShaderMaterial;
  private readonly initM: THREE.RawShaderMaterial;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly u: Record<string, THREE.IUniform>;

  /** env: the frame's copy and its size, and the final pass's fog under water (for the under-water draw) */
  constructor(private readonly box: FluidBox, count: number, env: { uRefr: THREE.IUniform; uRes: THREE.IUniform; uFogAbsorb: THREE.IUniform; uFogCol: THREE.IUniform; uWaterY: THREE.IUniform }) {
    this.defaults = { ...BASE, count: Math.max(BW, Math.round(count / BW) * BW) };
    this.tune = { ...this.defaults };
    this.load();
    const raw = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    const t = () => ({ value: null as THREE.Texture | null });
    const kind = { uBig: { value: 0.15 }, uFroth: { value: 0.35 }, uLife: { value: 6 } };
    this.stepM = raw(STEP_FRAG, {
      ...kind, uN: { value: new THREE.Vector3() }, uGround: t(), uPos: t(), uVel: t(), uNew: t(), uW: t(), uFPos: t(), uFVel: t(), uPool: { value: 0 }, uFN: { value: 0 },
      uDt: { value: STEP }, uTime: { value: 0 }, uLevel: { value: 0 }, uH: { value: 0.25 }, uFollow: { value: 1 }, uRise: { value: 1 }, uSize: { value: 1 }, uSwirl: { value: 0 }, uSwirlK: { value: 0.35 }, uDeep: { value: 1.2 }, uPlunge: { value: 1 },
    });
    this.initM = raw(INIT_FRAG, {});
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.geo.instanceCount = 0;
    this.u = {
      ...kind, uPos: t(), uVel: t(), uModel: { value: new THREE.Matrix4() }, uLevelY: { value: 0 }, uPx: { value: 0.001 }, uShutter: { value: 0.012 }, uOpacity: { value: 0.85 },
      uWobble: { value: 1 }, uByKind: { value: 0 }, uCloud: { value: 1 }, uThin: { value: 1 }, uThinCloud: { value: 1 }, uSlots: { value: 1 }, ...env, uLight: { value: new THREE.Vector3(1, 1, 1) }, uAbsorb: { value: new THREE.Vector3(0.7, 0.09, 0.14) },
    };
    const mat = (under: boolean) => new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: DRAW_VERT, fragmentShader: DRAW_FRAG, defines: under ? { UNDER: '' } : {},
      transparent: true, depthTest: true, depthWrite: under,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = (under: boolean) => {
      const m = new THREE.Mesh(this.geo, mat(under));
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false;
      m.renderOrder = under ? 39 : 0;
      m.name = under ? 'bubbles-under' : 'bubbles-above';
      return m;
    };
    this.above = mesh(false);
    this.under = mesh(true);
  }

  // ---- kept in this browser
  private load(): void {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<PlumeTune> | null;
      for (const [k, v] of Object.entries(s ?? {})) if (k in this.defaults && typeof v === typeof this.defaults[k as keyof PlumeTune]) (this.tune as unknown as Record<string, unknown>)[k] = v;
    } catch { /* none kept, or not readable */ }
  }
  private save(): void {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(this.defaults) as (keyof PlumeTune)[]) if (this.tune[k] !== this.defaults[k]) out[k] = this.tune[k];
    try { localStorage.setItem(STORE, JSON.stringify(out)); } catch { /* storage off */ }
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.Material, target: THREE.WebGLRenderTarget): void {
    this.quad.material = m;
    r.setRenderTarget(target);
    r.render(this.quad, this.cam);
  }

  /** the kind uniforms, the step's and the drawing's (the share of big ones and froth never more than all) */
  private kinds(): void {
    const T = this.tune, big = THREE.MathUtils.clamp(T.big, 0, 1);
    this.u.uBig.value = big; this.u.uFroth.value = THREE.MathUtils.clamp(T.froth, 0, 1 - big); this.u.uLife.value = Math.max(0.1, T.life);
  }

  /** a step of the fluid (its afterStep): the bubbles carried by its water as it now is */
  step(r: THREE.WebGLRenderer): void {
    const T = this.tune;
    if (!T.on) return;
    const I = this.box.internals();
    if (!I) return;
    const rows = Math.max(1, Math.round(T.count / BW));
    if (rows !== this.rows || this.gen !== this.box.generation) {
      for (const s of this.state) s.dispose();
      const S = () => new THREE.WebGLRenderTarget(BW, rows, { count: 2, type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
      this.state = [S(), S()];
      this.rows = rows; this.gen = this.box.generation; this.fresh = true;
    }
    if (this.fresh) { this.pass(r, this.initM, this.state[0]); this.si = 0; this.fresh = false; }
    this.time += STEP;
    this.kinds();
    const u = this.stepM.uniforms, src = this.state[this.si];
    this.bind(u, I);
    u.uPos.value = src.textures[0]; u.uVel.value = src.textures[1];
    u.uTime.value = this.time % 1000;
    u.uFollow.value = T.follow; u.uRise.value = T.rise; u.uSize.value = T.size; u.uSwirl.value = T.swirl; u.uSwirlK.value = T.swirlSize; u.uDeep.value = T.deep; u.uPlunge.value = T.plunge;
    this.pass(r, this.stepM, this.state[this.si ^ 1]);
    this.si ^= 1;
  }
  private bind(u: Record<string, THREE.IUniform>, I: FluidInternals): void {
    u.uN.value = I.uN.value; u.uGround.value = I.uGround.value;
    u.uNew.value = I.proj.texture; u.uW.value = I.p2g.textures[1];
    u.uFPos.value = I.parts.textures[0]; u.uFVel.value = I.parts.textures[1];
    u.uPool.value = I.pool; u.uFN.value = I.n; u.uLevel.value = I.level; u.uH.value = I.h;
  }

  /** a frame: which of the two draws shows (the camera under water or not), lit by the light that reaches the pool */
  frame(camera: THREE.PerspectiveCamera, under: boolean, light: THREE.Color, shown: boolean, heightPx: number): void {
    const T = this.tune, I = T.on && shown && !this.fresh && this.gen === this.box.generation ? this.box.internals() : null;
    let vis = !!I && this.state.length > 0;
    // (the box seen: its corners in the view, within 140 m, not hidden behind what was drawn in front of it)
    if (I && vis) vis = this.box.seen;
    this.above.visible = vis && !under && T.above;
    this.under.visible = vis && under;
    if (!I || !vis) return;
    this.kinds();
    const u = this.u, cur = this.state[this.si];
    u.uPos.value = cur.textures[0]; u.uVel.value = cur.textures[1];
    (u.uModel.value as THREE.Matrix4).copy(I.model);
    u.uLevelY.value = I.model.elements[13] + I.level * I.h;
    u.uPx.value = 2 / (camera.projectionMatrix.elements[5] * Math.max(1, heightPx));
    // (the streak is a camera's shutter, in the frame's time: in slow motion each bubble moves less in it)
    u.uShutter.value = T.streak * this.box.tune.timeScale; u.uOpacity.value = T.opacity; u.uWobble.value = T.wobble; u.uByKind.value = T.byKind ? 1 : 0; u.uCloud.value = T.cloud;
    // how much is drawn by how small it is on the screen: every bead of a cloud while the cloud is a few pixels
    // across, fewer as it shrinks to one, then a share of the slots (their first beads) as the bubbles get smaller
    // than a twentieth of a pixel; what is drawn covering for what is not
    const slots = this.rows * BW, pxW = camera.position.distanceTo(I.sphere.center) * (u.uPx.value as number);
    const cloudPx = (0.045 * T.cloud) / pxW, beads = T.cloud <= 0 ? 1 : cloudPx < 2 ? 1 : cloudPx < 8 ? 3 : BEADS;
    const share = beads > 1 ? 1 : THREE.MathUtils.clamp(0.002 / pxW / 0.05, 0.15, 1);
    u.uSlots.value = Math.max(1, slots);
    u.uThinCloud.value = BEADS / beads;
    u.uThin.value = 1 / share;
    this.geo.instanceCount = beads > 1 ? slots * beads : Math.ceil(slots * share);
    (u.uLight.value as THREE.Vector3).set(light.r, light.g, light.b).multiplyScalar(T.bright);
    // (the water's colour: the pool's river's tint and clarity, as the camera's fog under water reckons it)
    const s = I.fall.settings, tint = TINTS[s.tint] ?? TINTS.mint, k = (2.2 / Math.max(0.3, s.clarity ?? 2.2)) * 1.6;
    (u.uAbsorb.value as THREE.Vector3).set(tint.absorb[0] * k, tint.absorb[1] * k, tint.absorb[2] * k);
  }

  // ---- the panel
  gui(parent: GUI): void {
    const T = this.tune, save = () => this.save();
    const f = parent.addFolder('bubbles under the fall');
    f.add(T, 'on').name('bubbles').onChange(save);
    f.add(T, 'above').name('seen from above too').onChange(save);
    f.add(T, 'count', BW, 32768, BW).name('how many').onFinishChange(save);
    f.add(this.box.tune, 'timeScale', 0.02, 2, 0.01).name('slow motion (the fluid’s clock)');
    f.add(T, 'size', 0.2, 4, 0.01).name('size (x)').onChange(save);
    f.add(T, 'big', 0, 0.8, 0.01).name('big ones (share)').onChange(save);
    f.add(T, 'froth', 0, 0.8, 0.01).name('froth (share)').onChange(save);
    f.add(T, 'rise', 0, 3, 0.01).name('rise (x)').onChange(save);
    f.add(T, 'follow', 0, 1.5, 0.01).name('carried by the water (x)').onChange(save);
    f.add(T, 'deep', 0.1, 3, 0.01).name('born down to (m)').onChange(save);
    f.add(T, 'plunge', 0, 8, 0.05).name('born where it plunges (m/s)').onChange(save);
    f.add(T, 'swirl', 0, 1.5, 0.01).name('fine swirl (m/s)').onChange(save);
    f.add(T, 'swirlSize', 0.05, 2, 0.01).name('fine swirl size (m)').onChange(save);
    f.add(T, 'life', 0.5, 20, 0.1).name('fine ones last (s)').onChange(save);
    f.add(T, 'cloud', 0, 4, 0.01).name('cloud of beads (x)').onChange(save);
    f.add(T, 'wobble', 0, 2, 0.01).name('wobble').onChange(save);
    f.add(T, 'streak', 0, 0.05, 0.001).name('motion streak (s)').onChange(save);
    f.add(T, 'bright', 0, 4, 0.01).name('brightness').onChange(save);
    f.add(T, 'opacity', 0, 1, 0.01).name('opacity').onChange(save);
    f.add(T, 'byKind').name('debug: colour by kind').onChange(save);
    f.add({ again: () => { this.fresh = true; } }, 'again').name('start them again');
    f.add({ defaults: () => {
      Object.assign(T, this.defaults);
      for (const c of f.controllersRecursive()) c.updateDisplay();
      this.fresh = true; save();
    } }, 'defaults').name('back to the defaults');
  }

  dispose(): void {
    for (const s of this.state) s.dispose();
    this.stepM.dispose(); this.initM.dispose(); this.geo.dispose();
    (this.above.material as THREE.Material).dispose(); (this.under.material as THREE.Material).dispose();
  }
}
