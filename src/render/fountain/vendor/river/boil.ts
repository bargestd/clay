// The boil at the fall's foot drawn as froth: the particle fluid's water (fluid.ts) where it wells up to the river's
// surface or heaps over it, each particle a clump of small bubbles riding it. Drawn as its glassy surface, a particle
// standing clear of the river was a sphere a third of a metre across: the boil read as marbles bobbing on the water.
// A bubble of a clump lasts a moment, swelling as it comes up, then pops, and another comes up elsewhere in the clump,
// so the froth seethes where the water is; it floats (never under the river's surface; what the boil carries higher
// stays where its water is). How many of a clump's bubbles show is how white its water is: beaten with air (round
// the fall's foot, or run fast), all of them; water standing over the river but not white, a few (whole bubbles,
// never faint ones). Each is a dome's silhouette: a see-through middle, a rim that mirrors the sky, the sun's glint
// where the sun reaches it (the sun's shadow map: no glints in the cliff's shadow); a pale bead when too small to see
// its rim, fainter as it covers less of its pixel. Nothing of its own is stepped: each bubble's life is worked out
// from the fluid's clock, its place from its particle's.
// Only the bubbles that froth are drawn: a small pass a frame works out how much of each particle's clump froths (a
// byte a particle, four to a texel), read back without waiting (a frame or two later), and the bubbles of those that
// do are listed, a little more than they need (the list is that old); the draw is the list, each still tested
// against its particle as it is now. Drawn as every particle times its clump, the boil was two million quads a frame,
// nine in ten of them thrown away, 3 ms of the frame.
// Cost: a pass over the particles (49 thousand texels), a read of 48 KB, a loop over the particles on the CPU, and one
// draw of quads (the bubbles that froth), after the water, tested against its depth.
import * as THREE from 'three';
import type GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { HEAD, PW, QUAD_VERT, type FluidBox } from './fluid';
import { TINTS } from './model';

const STORE = 'fountain:boil';

export interface BoilTune {
  on: boolean;
  /** bubbles a particle's clump at most (the draw is the particles x this); x the share of the water that froths */
  count: number;
  density: number;
  /** cm: a bubble's width, typically; how varied (doublings either way); the share of big ones, and how much bigger */
  size: number;
  variety: number;
  big: number;
  bigSize: number;
  /** m: how wide a clump is; how round (0 flat on the water, 1 a ball) */
  clump: number;
  round: number;
  /** s: how long a bubble lasts before it pops; m/s it drifts in its clump meanwhile */
  life: number;
  drift: number;
  /** how white the water must be to froth fully (0..1), and the share of a clump that shows where it is not */
  white: number;
  sparse: number;
  /** m past the curtain the water is white to, and where its white has faded out (the glassy surface's too) */
  reachFrom: number;
  reachTo: number;
  /** m under the river's level its water may be and still froth at the surface */
  below: number;
  /** where it is: m moved downstream (- toward the cliff) and across (+ to the fall's right, looking downstream),
   *  m over the water it floats at, how wide across the fall it reaches (x the fall's width), and m behind the
   *  curtain's foot it starts (- in front of it) */
  along: number;
  across: number;
  lift: number;
  span: number;
  behind: number;
  bright: number;
  opacity: number;
  /** how see-through a bubble's middle is: 0 clear, 1 as white as its rim */
  body: number;
  glint: number;
  /** the fluid's glassy surface (the old drawing): how much of it shows, and its spheres' size (x) */
  glassy: number;
  glassySize: number;
}

const DEFAULTS: Readonly<BoilTune> = Object.freeze({
  on: true, count: 16, density: 1, size: 1, variety: 1.2, big: 0.05, bigSize: 2.5, clump: 0.14, round: 0.45, life: 0.9, drift: 0.04,
  white: 0.35, sparse: 0.2, reachFrom: 0.4, reachTo: 2, below: 0.12, along: 0, across: 0, lift: 0, span: 1, behind: 0.25, bright: 1, opacity: 0.95, body: 0.4, glint: 1,
  glassy: 0, glassySize: 1,
});

/** a bubble of the list: its particle x 64 + its number in the clump (so at most 64 a clump) */
const CLUMP_MAX = 64;

/** which particles froth, and how much of their clumps: the draw's and the list's */
const FROTH = /* glsl */ `
  uniform sampler2D uPos, uVel;
  uniform vec3 uN;
  uniform vec4 uFoot;
  uniform vec2 uFootZ;
  uniform int uPool;
  uniform float uLevel, uFallV, uCurtainZ, uFadeCells, uSideInset, uFootWhite, uWhite, uSparse, uBelow, uDensity, uSpan, uBehind;
  // where a particle may froth at all (0: not): awake, not too deep whatever its water is doing, not toward the box's
  // sides (the surface fades there) nor behind the curtain
  float placeOf(vec4 P) {
    if (P.w < 0.0 || P.y - uLevel < -uBelow - 0.3) return 0.0;
    float edge = min(min(P.x, uN.x - P.x), min(P.z, uN.z - P.z));
    return (uFadeCells > 0.0 ? smoothstep(uSideInset, uSideInset + uFadeCells, edge) : 1.0) * smoothstep(uCurtainZ - uBehind - 1.0, uCurtainZ - uBehind + 1.0, P.z);
  }
  // the share of its clump that froths: white water at the surface (from a little under it) or over it; other water
  // only where it heaps over the river, and sparsely. None for the fall's water still falling (its sheet is that)
  float shareOf(int id, vec4 P, vec4 V, float place) {
    if (place <= 0.0 || (id >= uPool && V.y < -uFallV)) return 0.0;
    // how white its water is: beaten with air, or round the fall's foot (the surface's own reckoning, fluid.ts)
    float foot = (1.0 - smoothstep(uFoot.x + uFootZ.x, uFoot.x + uFootZ.y, P.z)) * smoothstep(uFoot.y - 3.0, uFoot.y - 0.5, P.y)
               * (1.0 - smoothstep(uFoot.w * uSpan, uFoot.w * uSpan + 3.0, abs(P.x - uFoot.z)));
    float wf = smoothstep(uWhite - 0.15, uWhite + 0.15, max(V.w, uFootWhite * foot));
    float dy = P.y - uLevel;
    float share = wf * smoothstep(-uBelow - 0.3, -uBelow, dy) + (1.0 - wf) * uSparse * smoothstep(0.2, 0.8, dy);
    return min(1.0, share * place * uDensity);
  }
`;

/** the list's pass: each texel four particles' shares, as bytes (any froth at all is at least one) */
const MARK_FRAG = /* glsl */ `${HEAD}
  ${FROTH}
  out vec4 o;
  float at(ivec2 t) {
    vec4 P = texelFetch(uPos, t, 0);
    float place = placeOf(P);
    if (place <= 0.0) return 0.0;
    float s = shareOf(t.y * ${PW} + t.x, P, texelFetch(uVel, t, 0), place);
    return s > 0.0 ? max(s, 1.0 / 255.0) : 0.0;
  }
  void main() {
    ivec2 f = ivec2(gl_FragCoord.xy), t = ivec2(f.x * 4, f.y);
    o = vec4(at(t), at(t + ivec2(1, 0)), at(t + ivec2(2, 0)), at(t + ivec2(3, 0)));
  }
`;

const VERT = /* glsl */ `
  ${FROTH}
  attribute float aBub;
  uniform mat4 uModel;
  uniform int uCount;
  uniform float uLevelY, uTime, uPx;
  uniform float uSize, uVariety, uBig, uBigSize, uClump, uRound, uLife, uDrift, uOpacity;
  uniform float uLift;
  uniform vec3 uShift;
  uniform vec3 uSunDir;
  uniform sampler2DShadow uShadow;
  uniform mat4 uShadowMat;
  varying vec2 vQ; varying vec2 vGlint; varying float vA; varying float vSmall; varying float vSun;
  vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
  void cull() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; }
  void main() {
    // (the list's bubble: its particle and its number in the clump)
    int idk = int(aBub + 0.5), id = idk / ${CLUMP_MAX}, k = idk - id * ${CLUMP_MAX};
    ivec2 t = ivec2(id % ${PW}, id / ${PW});
    vec4 P = texelFetch(uPos, t, 0);
    // (its particle as it is now: the list is a frame or two old. The first of a clump's bubbles show, as many as
    // its share of the clump)
    float place = placeOf(P);
    if (place <= 0.0) { cull(); return; }
    float share = shareOf(id, P, texelFetch(uVel, t, 0), place);
    if (float(k) >= share * float(uCount)) { cull(); return; }
    vec3 hb = h3(vec2(float(id) * 0.917 + 0.5, float(k) * 3.71 + 1.3));
    // its life: it comes up, swells, pops; another comes up elsewhere in the clump
    float life = uLife * (0.6 + 0.8 * hb.y), tt = uTime / life + hb.z, cyc = floor(tt), ph = tt - cyc;
    vec3 hc = h3(vec2(float(id) * 0.31 + cyc * 7.13, float(k) * 1.7 + 0.2));
    vec3 hd = h3(vec2(hc.x * 91.0 + float(k), cyc * 1.37 + 3.3));
    float r = 0.005 * uSize * exp2((hc.x * 2.0 - 1.0) * uVariety);
    if (hc.y < uBig) r *= uBigSize;
    r *= mix(0.45, 1.0, smoothstep(0.0, 0.15, ph));
    // where in the clump (flattened toward the water), drifting as it lasts
    vec3 off = normalize(hd * 2.0 - 1.0 + 1e-3) * pow(hc.z, 0.33) * uClump;
    off.y *= uRound;
    off += normalize(h3(vec2(hd.y * 13.0 + 0.7, cyc + float(k))) * 2.0 - 1.0 + 1e-3) * uDrift * ph * life;
    vec3 p = (uModel * vec4(P.xyz, 1.0)).xyz + off + uShift;
    // (afloat: never under the river's surface)
    p.y = max(p.y + uLift, uLevelY + uLift + r * 0.5);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    float d = max(-mv.z, 1e-3), pxW = d * uPx;
    // (at least most of a pixel: smaller, it counts for less)
    float rd = max(r, pxW * 0.7), cov = (r * r) / (rd * rd);
    vSmall = 1.0 - smoothstep(1.2, 3.5, rd / pxW);
    // fades: in as it comes up, gone as it pops, near the eye
    vA = uOpacity * cov * smoothstep(0.0, 0.06, ph) * (1.0 - step(0.97, ph)) * smoothstep(0.05, 0.3, d);
    // the sun where it reaches it; its glint where the half way between the eye and the sun meets the dome
    vec4 sc = uShadowMat * vec4(p, 1.0);
    sc.xyz /= sc.w;
    vSun = (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) ? 1.0 : texture(uShadow, vec3(sc.xy, sc.z - 0.0006));
    vec3 sv = mat3(viewMatrix) * uSunDir;
    vGlint = normalize(sv + vec3(0.0, 0.0, 1.0)).xy;
    vQ = position.xy;
    gl_Position = projectionMatrix * vec4(mv.xy + position.xy * rd, mv.z, 1.0);
  }
`;
const FRAG = /* glsl */ `
  uniform vec3 uSkyCol, uSunCol, uSunDir, uFoamTint;
  uniform float uBright, uBody, uGlint;
  varying vec2 vQ; varying vec2 vGlint; varying float vA; varying float vSmall; varying float vSun;
  void main() {
    float rho = length(vQ);
    if (rho > 1.0 || vA <= 0.0) discard;
    // the dome's normal (the eye's frame, then the world's), lit as the river's foam is: the sky, more from above;
    // the sun as it faces it, where it reaches
    vec3 n = vec3(vQ, sqrt(max(1.0 - rho * rho, 0.0)));
    vec3 N = n * mat3(viewMatrix);
    float sunUp = smoothstep(-0.05, 0.1, uSunDir.y);
    vec3 L = (uSkyCol * (0.7 + 0.3 * N.y) * 1.1 + uSunCol * sunUp * vSun * (0.25 + 0.75 * max(dot(N, uSunDir), 0.0)) * 0.55) * vec3(0.92, 0.96, 0.97) * uFoamTint * uBright;
    // a see-through middle; a rim that mirrors the sky (brighter on its upper side); the sun's glint
    float rim = smoothstep(0.55, 0.95, rho);
    vec3 col = mix(L * 0.8, L * mix(0.9, 1.5, smoothstep(-0.6, 0.8, N.y)), rim);
    float a = mix(uBody, 0.95, rim) * (1.0 - smoothstep(0.88, 1.0, rho));
    vec2 g = vQ - vGlint * 0.7;
    vec3 glint = uSunCol * sunUp * vSun * uGlint * 4.0 * exp(-dot(g, g) * 60.0) * (1.0 - vSmall);
    // too small to see its rim: a pale bead
    col = mix(col, L * 1.05, vSmall);
    a = mix(a, 1.0 - smoothstep(0.5, 1.0, rho), vSmall) * vA;
    gl_FragColor = vec4(col * a + glint * vA, a);
  }
`;

/** the boil at the foot of the fall the particle fluid is at, as froth */
export class BoilFroth {
  readonly tune: BoilTune = { ...DEFAULTS };
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly u: Record<string, THREE.IUniform>;
  private time = 0;
  // the list: the pass that marks the particles that froth, its target and what is read back of it, the bubbles listed
  // (particle x 64 + number), whether a read is on its way
  private readonly markM: THREE.RawShaderMaterial;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private markRT: THREE.WebGLRenderTarget | null = null;
  private readBuf = new Uint8Array(0);
  private list: THREE.InstancedBufferAttribute;
  private reading = false;
  private shown = false;

  /** env: the sky's light and the sun's, its direction, and its shadow map (as the rivers' water reads it) */
  constructor(private readonly box: FluidBox, env: { uSkyCol: THREE.IUniform; uSunCol: THREE.IUniform; uSunDir: THREE.IUniform; uShadow: THREE.IUniform; uShadowMat: THREE.IUniform }) {
    this.load();
    this.apply();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.list = new THREE.InstancedBufferAttribute(new Float32Array(4096), 1).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('aBub', this.list);
    this.geo.instanceCount = 0;
    const t = () => ({ value: null as THREE.Texture | null }), f = (v = 0) => ({ value: v });
    this.u = {
      uPos: t(), uVel: t(), uModel: { value: new THREE.Matrix4() }, uN: { value: new THREE.Vector3() }, uFoot: { value: new THREE.Vector4() }, uFootZ: { value: new THREE.Vector2() },
      uPool: f(), uCount: f(1), uLevel: f(), uLevelY: f(), uFallV: f(1e9), uCurtainZ: f(), uFadeCells: f(), uSideInset: f(), uFootWhite: f(), uTime: f(), uPx: f(0.001),
      uSize: f(), uVariety: f(), uBig: f(), uBigSize: f(), uClump: f(), uRound: f(), uLife: f(1), uDrift: f(), uWhite: f(), uSparse: f(), uBelow: f(), uOpacity: f(),
      uBright: f(1), uBody: f(), uGlint: f(), uDensity: f(1), uLift: f(), uSpan: f(1), uBehind: f(), uShift: { value: new THREE.Vector3() }, uFoamTint: { value: new THREE.Vector3(1, 1, 1) }, ...env,
    };
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
    this.mesh.renderOrder = 40;
    this.mesh.name = 'boil-froth';
    this.markM = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: QUAD_VERT, fragmentShader: MARK_FRAG, depthTest: false, depthWrite: false });
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri, this.markM);
    this.quad.frustumCulled = false;
  }

  /** a frame's list: the particles that froth marked (after frame(): its uniforms), read back without waiting; when
   *  it comes, the bubbles of those that froth listed for the draw (one read on its way at a time) */
  mark(r: THREE.WebGLRenderer): void {
    const I = this.shown ? this.box.internals() : null;
    if (!I) { this.geo.instanceCount = 0; return; }
    if (this.reading) return;
    const w = PW / 4, h = Math.ceil(I.n / PW);
    if (!this.markRT || this.markRT.height !== h) {
      this.markRT?.dispose();
      this.markRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
      this.readBuf = new Uint8Array(w * h * 4);
    }
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.markRT);
    r.render(this.quad, this.cam);
    r.setRenderTarget(prev);
    this.reading = true;
    const count = Math.max(1, Math.min(CLUMP_MAX, Math.round(this.tune.count))), n = I.n, buf = this.readBuf;
    r.readRenderTargetPixelsAsync(this.markRT, 0, 0, w, h, buf).then(() => {
      // each that froths: its share of the clump and a little more (the list is a frame or two old: its water may
      // be whiter now)
      let len = 0;
      for (let i = 0; i < n; i++) if (buf[i]) len += Math.min(count, Math.ceil(Math.min(1, buf[i] / 255 + 0.08) * count));
      if (len > this.list.count) {
        this.geo.deleteAttribute('aBub');
        this.list = new THREE.InstancedBufferAttribute(new Float32Array(Math.ceil(len * 1.5)), 1).setUsage(THREE.DynamicDrawUsage);
        this.geo.setAttribute('aBub', this.list);
      }
      const L = this.list.array as Float32Array;
      let j = 0;
      for (let i = 0; i < n; i++) {
        if (!buf[i]) continue;
        const m = Math.min(count, Math.ceil(Math.min(1, buf[i] / 255 + 0.08) * count));
        for (let k = 0; k < m; k++) L[j++] = i * CLUMP_MAX + k;
      }
      this.list.clearUpdateRanges();
      this.list.addUpdateRange(0, Math.max(1, j));
      this.list.needsUpdate = true;
      this.geo.instanceCount = j;
    }).catch(() => { /* lost: the next frame reads again */ }).finally(() => { this.reading = false; });
  }

  // ---- kept in this browser
  private load(): void {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<BoilTune> | null;
      for (const [k, v] of Object.entries(s ?? {})) if (k in DEFAULTS && typeof v === typeof DEFAULTS[k as keyof BoilTune]) (this.tune as unknown as Record<string, unknown>)[k] = v;
    } catch { /* none kept, or not readable */ }
  }
  private save(): void {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(DEFAULTS) as (keyof BoilTune)[]) if (this.tune[k] !== DEFAULTS[k]) out[k] = this.tune[k];
    try { localStorage.setItem(STORE, JSON.stringify(out)); } catch { /* storage off */ }
  }
  /** what the fluid's own drawing takes from this panel */
  private apply(): void {
    const T = this.tune, L = this.box.look;
    L.surface = T.glassy; L.size = T.glassySize; L.footFrom = T.reachFrom; L.footTo = T.reachTo;
  }

  /** a frame: shown with the camera dry, the fluid on and its box in view */
  frame(camera: THREE.PerspectiveCamera, dt: number, under: boolean, shown: boolean, heightPx: number): void {
    const T = this.tune, F = this.box.tune;
    this.apply();
    if (!F.paused) this.time += dt * F.timeScale;
    const I = T.on && shown && !under ? this.box.internals() : null;
    let vis = !!I;
    // (the box seen, as the fluid has it, and within 120 m)
    if (I) vis = this.box.seen && camera.position.distanceTo(I.sphere.center) < 120;
    this.mesh.visible = vis;
    this.shown = vis;
    if (!I || !vis) return;
    const u = this.u, h = I.h, count = Math.max(1, Math.min(CLUMP_MAX, Math.round(T.count)));
    u.uPos.value = I.parts.textures[0]; u.uVel.value = I.parts.textures[1];
    (u.uModel.value as THREE.Matrix4).copy(I.model);
    (u.uN.value as THREE.Vector3).copy(I.N);
    (u.uFoot.value as THREE.Vector4).copy(I.foot); (u.uFootZ.value as THREE.Vector2).copy(I.footZ);
    u.uPool.value = I.pool; u.uCount.value = count; u.uLevel.value = I.level; u.uLevelY.value = I.model.elements[13] + I.level * h;
    u.uFallV.value = I.fallV; u.uCurtainZ.value = I.curtainZ; u.uFadeCells.value = I.fadeCells; u.uSideInset.value = I.sideInset; u.uFootWhite.value = I.footWhite;
    u.uTime.value = this.time % 3600;
    u.uPx.value = 2 / (camera.projectionMatrix.elements[5] * Math.max(1, heightPx));
    u.uSize.value = Math.max(0.01, T.size); u.uVariety.value = T.variety; u.uBig.value = T.big; u.uBigSize.value = T.bigSize;
    u.uClump.value = T.clump; u.uRound.value = T.round; u.uLife.value = Math.max(0.05, T.life); u.uDrift.value = T.drift;
    u.uWhite.value = T.white; u.uSparse.value = T.sparse; u.uBelow.value = T.below / h; u.uOpacity.value = T.opacity;
    u.uBright.value = T.bright; u.uBody.value = T.body; u.uGlint.value = T.glint;
    // (froth the colour of the river's foam: tan on a muddy one)
    (u.uFoamTint.value as THREE.Vector3).set(...(TINTS[I.fall.settings.tint] ?? TINTS.mint).foam);
    u.uDensity.value = Math.max(0, T.density); u.uLift.value = T.lift; u.uSpan.value = Math.max(0, T.span); u.uBehind.value = T.behind / h;
    // (the box's axes: x across the fall, z downstream)
    const e = I.model.elements, sh = u.uShift.value as THREE.Vector3;
    sh.set(e[0], e[1], e[2]).multiplyScalar(T.across / h).add(this.az.set(e[8], e[9], e[10]).multiplyScalar(T.along / h));
  }
  private readonly az = new THREE.Vector3();

  // ---- the panel
  gui(parent: GUI): void {
    const T = this.tune, save = () => { this.apply(); this.save(); };
    const f = parent.addFolder('the boil (froth at the foot)');
    f.add(T, 'on').name('froth').onChange(save);
    const size = f.addFolder('size');
    size.add(T, 'size', 0.1, 10, 0.05).name('bubble size (cm across)').onChange(save);
    size.add(T, 'variety', 0, 3, 0.05).name('size variety (doublings)').onChange(save);
    size.add(T, 'big', 0, 0.5, 0.01).name('big ones (share)').onChange(save);
    size.add(T, 'bigSize', 1, 8, 0.1).name('big ones (x size)').onChange(save);
    const dens = f.addFolder('how many');
    dens.add(T, 'count', 1, 64, 1).name('bubbles a clump').onChange(save);
    dens.add(T, 'density', 0, 4, 0.01).name('density (x)').onChange(save);
    dens.add(T, 'white', 0, 1, 0.01).name('white needed to froth').onChange(save);
    dens.add(T, 'sparse', 0, 1, 0.01).name('froth where not white (share)').onChange(save);
    dens.add(T, 'clump', 0, 0.6, 0.005).name('clump width (m)').onChange(save);
    dens.add(T, 'round', 0, 1, 0.01).name('clump: flat (0) to round (1)').onChange(save);
    const pos = f.addFolder('where');
    pos.add(T, 'along', -3, 3, 0.01).name('move downstream (m)').onChange(save);
    pos.add(T, 'across', -3, 3, 0.01).name('move across (m)').onChange(save);
    pos.add(T, 'lift', -0.2, 1, 0.005).name('height over the water (m)').onChange(save);
    pos.add(T, 'span', 0, 1.5, 0.01).name('width across the fall (x)').onChange(save);
    pos.add(T, 'behind', -2, 2, 0.01).name('starts behind the curtain (m)').onChange(save);
    pos.add(T, 'reachFrom', 0, 6, 0.05).name('white out from the curtain to (m)').onChange(save);
    pos.add(T, 'reachTo', 0.1, 10, 0.05).name('white faded out by (m)').onChange(save);
    pos.add(T, 'below', 0, 1, 0.01).name('froths from under the surface (m)').onChange(save);
    const look = f.addFolder('look');
    look.add(T, 'life', 0.05, 5, 0.05).name('a bubble lasts (s)').onChange(save);
    look.add(T, 'drift', 0, 0.5, 0.005).name('drift in its clump (m/s)').onChange(save);
    look.add(T, 'bright', 0, 3, 0.01).name('brightness').onChange(save);
    look.add(T, 'opacity', 0, 1, 0.01).name('opacity').onChange(save);
    look.add(T, 'body', 0, 1, 0.01).name('bubble middle: clear (0) to white (1)').onChange(save);
    look.add(T, 'glint', 0, 3, 0.01).name('sun glints').onChange(save);
    look.add(T, 'glassy', 0, 1, 0.01).name('glassy water lumps (old look)').onChange(save);
    look.add(T, 'glassySize', 0.2, 2, 0.01).name('glassy lumps size (x)').onChange(save);
    f.add({ defaults: () => {
      Object.assign(T, DEFAULTS);
      for (const c of f.controllersRecursive()) c.updateDisplay();
      save();
    } }, 'defaults').name('back to the defaults');
  }

  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.markM.dispose(); this.quad.geometry.dispose(); this.markRT?.dispose();
  }
}
