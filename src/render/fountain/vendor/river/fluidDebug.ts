// The particle fluid's debug mode (fluid.ts): the panel's fall foot > fluid debug. A toggle, and with it:
//   - the surface in false colour (FluidBox.view): why a pixel is hidden (which fade), the spheres' depth before and
//     after the blur, coverage (magenta: dropped, orange to yellow: see-through, green: solid), normals, white,
//     thickness
//   - the particles as points, coloured by kind (blue the pool's, orange the fall's, red the fall's still falling and
//     not drawn), speed, white, height round the river's level, or the packing in their cell
//   - the box and its markers: the box (grey), the river's level (cyan), the pool's at rest (blue), the curtain
//     (yellow), the fall's inlet and its speed (orange), where the side fade starts and ends (dark red, red), the
//     sponge's band (magenta)
//   - a slice through the grid: the cells' kind (blue water, grey ground, red air under the pool's rest level: a gap),
//     their packing, divergence, pressure, speed or velocity
//   - a readout (read back from the GPU four times a second: debug only, it stalls the frame): steps, the fall's
//     particles, speeds, the packing, gaps inside the water, how much of the surface is under the river's
//   - every tuning knob (FluidTune), kept in this browser (localStorage) until "defaults"; "copy settings" puts the
//     ones changed on the clipboard
import * as THREE from 'three';
import type GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { FLUID_BOX_KEYS, FLUID_DEFAULTS, FLUID_VIEWS, GRID, HEAD, PW, TURBO, type FluidBox, type FluidInternals, type FluidTune, type FluidView } from './fluid';

const STORE = 'fountain:fluid-debug';
const COLOURS = ['kind', 'speed', 'white', 'height', 'packing'] as const;
const WHICH = ['all', 'pool', 'fall'] as const;
const SLICES = ['off', 'side (along the flow)', 'front (across the flow)', 'top (level)'] as const;
const SLICE_OF = ['cell kind', 'packing', 'divergence', 'pressure', 'speed', 'velocity'] as const;

interface DebugState {
  on: boolean;
  view: FluidView;
  stats: boolean;
  particles: boolean;
  colour: (typeof COLOURS)[number];
  which: (typeof WHICH)[number];
  pointPx: number;
  /** speed (m/s) or height (m either side of the river's level) at the ramp's top */
  colourRange: number;
  box: boolean;
  xray: boolean;
  riverWater: boolean;
  slice: (typeof SLICES)[number];
  sliceAt: number;
  sliceOf: (typeof SLICE_OF)[number];
  sliceRange: number;
  sliceAlpha: number;
}
const DEBUG_DEFAULTS: DebugState = {
  on: false, view: 'shaded', stats: true, particles: false, colour: 'kind', which: 'all', pointPx: 3, colourRange: 6, box: true, xray: true, riverWater: true,
  slice: 'off', sliceAt: 0.5, sliceOf: 'cell kind', sliceRange: 4, sliceAlpha: 0.75,
};

const PART_VERT = /* glsl */ `${HEAD}${TURBO}
  in vec3 position;
  uniform sampler2D uPos, uVel, uVW;
  uniform mat4 modelViewMatrix, projectionMatrix;
  uniform ivec3 uN;
  uniform int uPool, uMode, uWhich;
  uniform float uPx, uSpeed, uFallV, uPPC, uLevel, uRange;
  out vec3 vC;
  void main() {
    ivec2 t = ivec2(gl_VertexID % ${PW}, gl_VertexID / ${PW});
    vec4 P = texelFetch(uPos, t, 0), V = texelFetch(uVel, t, 0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(P.xyz + position * 0.0, 1.0);
    gl_PointSize = uPx;
    bool jet = gl_VertexID >= uPool;
    if (uMode == 0) vC = jet ? (V.y < -uFallV ? vec3(1.0, 0.18, 0.1) : vec3(1.0, 0.62, 0.1)) : vec3(0.2, 0.58, 1.0);
    else if (uMode == 1) vC = turbo(length(V.xyz) / uSpeed);
    else if (uMode == 2) vC = turbo(V.w);
    else if (uMode == 3) vC = turbo((P.y - uLevel) / uRange * 0.5 + 0.5);
    else { ivec3 c = clamp(ivec3(floor(P.xyz)), ivec3(0), uN - 1); vC = turbo(texelFetch(uVW, ivec2(c.z * (uN.x + 1) + c.x, c.y), 0).w / uPPC * 0.5); }
    // (asleep: a fall's particle waiting its turn; or not the kind asked for)
    if (P.w < 0.0 || (uWhich == 1 && jet) || (uWhich == 2 && !jet)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const PART_FRAG = /* glsl */ `${HEAD}
  in vec3 vC;
  out vec4 o;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(q, q);
    if (r2 > 1.0) discard;
    o = vec4(pow(clamp(vC, 0.0, 1.0), vec3(2.2)) * (0.55 + 0.45 * sqrt(1.0 - r2)), 1.0);
  }
`;

// a slice through the grid: a quad across the box at one cell's middle
const SLICE_VERT = /* glsl */ `${HEAD}
  in vec3 position;
  uniform mat4 modelViewMatrix, projectionMatrix;
  uniform ivec3 uN;
  uniform int uAxis;
  uniform float uAt;
  out vec3 vL;
  void main() {
    vec3 N = vec3(uN);
    vec3 L = uAxis == 0 ? vec3(uAt, position.x * N.y, position.y * N.z) : uAxis == 1 ? vec3(position.x * N.x, uAt, position.y * N.z) : vec3(position.x * N.x, position.y * N.y, uAt);
    vL = L;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(L, 1.0);
  }
`;
const SLICE_FRAG = /* glsl */ `${HEAD}${GRID}${TURBO}
  uniform sampler2D uW, uVW, uDiv, uP, uV;
  uniform int uQty, uAxis;
  uniform float uRange, uAlpha, uRest, uPPC, uH;
  in vec3 vL;
  out vec4 o;
  vec3 diverge(float x) { x = clamp(x, -1.0, 1.0); return x < 0.0 ? mix(vec3(0.92), vec3(0.1, 0.3, 1.0), -x) : mix(vec3(0.92), vec3(1.0, 0.15, 0.05), x); }
  void main() {
    ivec3 c = clamp(ivec3(floor(vL)), ivec3(0), uN - 1);
    ivec2 f = tx(c);
    vec3 col;
    float a = uAlpha;
    bool so = solid(c), water = texelFetch(uW, f, 0).w > 0.5;
    if (uQty == 0) {
      if (so) col = vec3(0.4);
      else if (water) col = vec3(0.15, 0.45, 1.0);
      // (a gap: air under the pool's level at rest)
      else if (float(c.y) + 0.5 < uRest) col = vec3(1.0, 0.08, 0.05);
      else { col = vec3(0.0); a *= 0.2; }
    } else if (so) col = vec3(0.35);
    else if (uQty == 1) col = water ? turbo(texelFetch(uVW, f, 0).w / uPPC * 0.5) : vec3(0.0);
    else if (uQty == 2) col = water ? diverge(texelFetch(uDiv, f, 0).r / uRange) : vec3(0.0);
    else if (uQty == 3) col = water ? turbo(texelFetch(uP, f, 0).r / uRange) : vec3(0.0);
    else {
      // (the velocity at the cell's middle: the mean of its faces, m/s)
      vec3 v0 = texelFetch(uV, f, 0).xyz;
      vec3 v1 = vec3(texelFetch(uV, tx(c + ivec3(1, 0, 0)), 0).x, texelFetch(uV, tx(c + ivec3(0, 1, 0)), 0).y, texelFetch(uV, tx(c + ivec3(0, 0, 1)), 0).z);
      vec3 v = 0.5 * (v0 + v1) * uH;
      col = uQty == 4 ? turbo(length(v) / uRange) : clamp(0.5 + 0.5 * v / uRange, 0.0, 1.0);
      if (!water) a *= 0.25;
    }
    // the cells' edges, faintly
    vec3 g = abs(fract(vL) - 0.5), w = fwidth(vL);
    vec3 e = smoothstep(0.5 - w * 1.2, vec3(0.5), g);
    e[uAxis] = 0.0;
    col *= 1.0 - 0.45 * max(max(e.x, e.y), e.z);
    o = vec4(pow(clamp(col, 0.0, 1.0), vec3(2.2)), a);
  }
`;

const raw = (vert: string, frag: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms, ...extra });

type Num = { [K in keyof FluidTune]: FluidTune[K] extends number ? K : never }[keyof FluidTune];
type Bool = { [K in keyof FluidTune]: FluidTune[K] extends boolean ? K : never }[keyof FluidTune];

export class FluidDebug {
  readonly state: DebugState = { ...DEBUG_DEFAULTS };
  private readonly tune: FluidTune;
  private readonly points: THREE.Points;
  private readonly pm: THREE.RawShaderMaterial;
  private readonly lines: THREE.LineSegments;
  private linesKey = '';
  private readonly slice: THREE.Mesh;
  private readonly sm: THREE.RawShaderMaterial;
  private frameNo = 0;
  private text = '';
  private folder: GUI | null = null;

  constructor(private readonly box: FluidBox, private readonly water: THREE.Object3D) {
    this.tune = box.tune;
    this.load();
    box.view = this.state.on ? this.state.view : 'shaded';
    water.visible = !this.state.on || this.state.riverWater;
    const t = () => ({ value: null as THREE.Texture | null });
    this.pm = raw(PART_VERT, PART_FRAG, {
      uPos: t(), uVel: t(), uVW: t(), uN: { value: new THREE.Vector3() }, uPool: { value: 0 }, uMode: { value: 0 }, uWhich: { value: 0 },
      uPx: { value: 3 }, uSpeed: { value: 1 }, uFallV: { value: 1e9 }, uPPC: { value: 4 }, uLevel: { value: 0 }, uRange: { value: 1 },
    }, { depthTest: true, depthWrite: false });
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(box.count * 3), 3));
    this.points = new THREE.Points(pg, this.pm);
    this.points.frustumCulled = false;
    this.points.matrixAutoUpdate = false;
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true }));
    this.lines.frustumCulled = false;
    this.lines.matrixAutoUpdate = false;
    this.sm = raw(SLICE_VERT, SLICE_FRAG, {
      uN: { value: new THREE.Vector3() }, uGround: t(), uW: t(), uVW: t(), uDiv: t(), uP: t(), uV: t(), uAxis: { value: 0 }, uAt: { value: 0 }, uQty: { value: 0 },
      uRange: { value: 1 }, uAlpha: { value: 0.75 }, uRest: { value: 0 }, uPPC: { value: 4 }, uH: { value: 0.2 },
    }, { depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide });
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
    sg.setIndex([0, 1, 2, 0, 2, 3]);
    this.slice = new THREE.Mesh(sg, this.sm);
    this.slice.frustumCulled = false;
    this.slice.matrixAutoUpdate = false;
  }

  // ---- kept in this browser
  private load(): void {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { tune?: Partial<FluidTune>; debug?: Partial<DebugState> } | null;
      if (!s) return;
      for (const [k, v] of Object.entries(s.tune ?? {})) if (k in FLUID_DEFAULTS && typeof v === typeof FLUID_DEFAULTS[k as keyof FluidTune]) (this.tune as unknown as Record<string, unknown>)[k] = v;
      for (const [k, v] of Object.entries(s.debug ?? {})) if (k in DEBUG_DEFAULTS && typeof v === typeof DEBUG_DEFAULTS[k as keyof DebugState]) (this.state as unknown as Record<string, unknown>)[k] = v;
      if (!(FLUID_VIEWS as readonly string[]).includes(this.state.view)) this.state.view = 'shaded';
    } catch { /* none kept, or not readable */ }
    // (never paused on a fresh page)
    this.tune.paused = false;
  }
  private save(): void {
    try { localStorage.setItem(STORE, JSON.stringify({ tune: this.changed(), debug: this.state })); } catch { /* storage off */ }
  }
  /** the tuning that differs from the defaults */
  changed(): Partial<FluidTune> {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(FLUID_DEFAULTS) as (keyof FluidTune)[]) if (k !== 'paused' && this.tune[k] !== FLUID_DEFAULTS[k]) out[k] = this.tune[k];
    return out as Partial<FluidTune>;
  }

  // ---- the panel
  /** the debug toggle and its folder, in the fall foot folder */
  gui(parent: GUI): void {
    const S = this.state, T = this.tune, box = this.box;
    const changed = () => { this.save(); this.linesKey = ''; };
    parent.add(S, 'on').name('fluid debug mode').onChange((v: boolean) => { box.view = v ? S.view : 'shaded'; this.water.visible = !v || S.riverWater; this.folder?.show(v); changed(); });
    const f = (this.folder = parent.addFolder('fluid debug'));
    f.show(S.on);
    const num = (g: GUI, k: Num, lo: number, hi: number, step: number, name: string, rebuild = false) => {
      const c = g.add(T, k, lo, hi, step).name(name);
      if (rebuild) c.onFinishChange(() => { box.reset(); changed(); }); else c.onChange(changed);
      return c;
    };
    const bool = (g: GUI, k: Bool, name: string) => g.add(T, k).name(name).onChange(changed);

    // what is shown
    const sh = f.addFolder('show');
    sh.add(S, 'view', [...FLUID_VIEWS]).name('surface view').onChange((v: FluidView) => { box.view = v; changed(); });
    sh.add(S, 'stats').name('readout').onChange(changed);
    sh.add(S, 'particles').name('particles').onChange(changed);
    sh.add(S, 'colour', [...COLOURS]).name('  colour by').onChange(changed);
    sh.add(S, 'which', [...WHICH]).name('  which').onChange(changed);
    sh.add(S, 'pointPx', 1, 12, 0.5).name('  size (px)').onChange(changed);
    sh.add(S, 'colourRange', 0.5, 20, 0.1).name('  ramp top (m/s, m)').onChange(changed);
    sh.add(S, 'box').name('box & markers').onChange(changed);
    sh.add(S, 'xray').name('x-ray (through all)').onChange(changed);
    sh.add(S, 'riverWater').name('river water').onChange((v: boolean) => { this.water.visible = v; changed(); });
    sh.add(S, 'slice', [...SLICES]).name('grid slice').onChange(changed);
    sh.add(S, 'sliceAt', 0, 1, 0.005).name('  at').onChange(changed);
    sh.add(S, 'sliceOf', [...SLICE_OF]).name('  shows').onChange(changed);
    sh.add(S, 'sliceRange', 0.05, 50, 0.05).name('  ramp top').onChange(changed);
    sh.add(S, 'sliceAlpha', 0.1, 1, 0.05).name('  opacity').onChange(changed);

    // the clock
    const ck = f.addFolder('clock');
    bool(ck, 'paused', 'pause the fluid');
    ck.add({ step: () => box.stepOnce() }, 'step').name('step once (paused)');
    num(ck, 'timeScale', 0.02, 2, 0.01, 'time scale (slow motion)');
    num(ck, 'maxSteps', 1, 8, 1, 'steps a frame at most');
    ck.add({ reset: () => box.reset() }, 'reset').name('reset the particles');

    const sim = f.addFolder('simulation');
    num(sim, 'pressureIters', 1, 200, 1, 'pressure iterations');
    num(sim, 'flip', 0, 1, 0.01, 'FLIP (1) / PIC (0)');
    num(sim, 'density', 0, 5, 0.05, 'keep the packing (x)');
    num(sim, 'gravity', 0, 3, 0.05, 'gravity (x)');
    num(sim, 'buoyancy', 0, 40, 0.5, 'white water rises (m/s²)');
    num(sim, 'sponge', 0, 0.5, 0.005, 'sponge at the sides');
    num(sim, 'spongeWidth', 0, 0.5, 0.01, 'sponge band (of the width)');
    num(sim, 'current', 0, 3, 0.05, 'pool current (x river flow)');
    num(sim, 'vmax', 0.1, 3, 0.05, 'max speed (cells a step)');
    num(sim, 'whiteSpeed', 0.2, 10, 0.1, 'white above (m/s)');
    num(sim, 'whiteFade', 0.05, 10, 0.05, 'white lasts (s)');

    const fall = f.addFolder('the fall pouring in');
    num(fall, 'inletSpeed', 1, 25, 0.1, 'speed in, at most (m/s)');
    num(fall, 'inletWidth', 0.1, 2, 0.01, 'width (x the fall)');
    num(fall, 'inletThickness', 0.05, 3, 0.05, 'thickness (m)');
    num(fall, 'inletJitter', 0, 4, 0.05, 'scatter (x)');
    num(fall, 'jetLife', 0.05, 3, 0.01, 'its water lives (s)');
    num(fall, 'impactDamp', 0, 40, 0.5, 'gives up its speed in the pool (1/s)');

    const dr = f.addFolder('drawing (the surface)');
    num(dr, 'radius', 0.2, 2, 0.01, 'sphere radius (x cell)');
    num(dr, 'maxPx', 0.01, 0.5, 0.005, 'sphere max (of screen)');
    num(dr, 'blurPasses', 0, 3, 1, 'blur passes');
    num(dr, 'blurRadius', 0, 8, 0.05, 'blur radius (x cell)');
    num(dr, 'blurSigma', 0.05, 8, 0.05, 'blur depth edge (x cell)');
    num(dr, 'blurMaxPx', 1, 48, 1, 'blur max (texels)');
    num(dr, 'coverMin', 0, 1, 0.01, 'coverage: dropped under');
    num(dr, 'coverFull', 0, 1, 0.01, 'coverage: solid over');
    num(dr, 'thickness', 0.05, 3, 0.05, 'thickness (x)');
    bool(dr, 'overRiver', 'drawn over the river');
    bool(dr, 'levelFade', 'level fade');
    num(dr, 'levelFadeLo', -10, 10, 0.05, '  from (cells over river)');
    num(dr, 'levelFadeHi', -10, 10, 0.05, '  to (cells over river)');
    bool(dr, 'sideFade', 'side fade');
    num(dr, 'sideInset', 0, 10, 0.1, '  starts (cells in)');
    num(dr, 'sideWidth', 0.01, 0.5, 0.01, '  over (of the box)');
    bool(dr, 'curtainHide', 'hide behind the curtain');
    num(dr, 'footWhite', 0, 1, 0.01, 'white at the foot');
    bool(dr, 'hideFalling', 'hide the falling water');
    num(dr, 'fallV', 0, 1.5, 0.01, '  falling faster than (x in)');

    const bx = f.addFolder('the box (rebuilds, resets)');
    num(bx, 'ppc', 1, 16, 0.5, 'particles a cell', true);
    num(bx, 'jetFraction', 0.02, 0.6, 0.01, 'the fall\'s share', true);
    num(bx, 'poolDepth', 0.3, 4, 0.05, 'pool depth (m)', true);
    num(bx, 'restBelow', 0, 1, 0.01, 'rests under the river (m)', true);
    num(bx, 'air', 0.5, 8, 0.1, 'air over it (m)', true);
    num(bx, 'margin', 0, 12, 0.1, 'margin across (m)', true);
    num(bx, 'back', 0.5, 8, 0.1, 'behind the foot (m)', true);
    num(bx, 'fwd', 1, 20, 0.1, 'downstream (m)', true);
    bx.close();

    f.add({ copy: () => {
      const j = JSON.stringify(this.changed(), null, 2);
      console.log('fluid tuning (changed from the defaults):', j);
      void navigator.clipboard?.writeText(j).catch(() => {});
    } }, 'copy').name('copy settings (changed ones)');
    f.add({ defaults: () => {
      const rebuild = FLUID_BOX_KEYS.some((k) => T[k] !== FLUID_DEFAULTS[k]);
      Object.assign(T, FLUID_DEFAULTS);
      if (rebuild) box.reset();
      f.controllersRecursive().forEach((c) => c.updateDisplay());
      changed();
    } }, 'defaults').name('tuning back to the defaults');
  }

  // ---- a frame
  /** the debug drawing into the frame (after the fluid's surface) */
  draw(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, frame: THREE.WebGLRenderTarget): void {
    const S = this.state;
    if (!S.on) return;
    const I = this.box.internals();
    if (!I) return;
    if (S.stats && (this.frameNo++ % 30) === 0) this.readStats(r, I);
    if (!S.particles && !S.box && S.slice === 'off') return;
    const prev = r.getRenderTarget();
    r.setRenderTarget(frame);
    if (S.slice !== 'off') {
      // (side: a plane across x, the box's across; front: across z, downstream; top: across y)
      const u = this.sm.uniforms, axis = [0, 2, 1][SLICES.indexOf(S.slice) - 1], n = [I.N.x, I.N.y, I.N.z][axis];
      u.uAxis.value = axis; u.uAt.value = Math.min(n - 1, Math.floor(S.sliceAt * n)) + 0.5;
      (u.uN.value as THREE.Vector3).copy(I.N); u.uGround.value = I.ground;
      u.uW.value = I.p2g.textures[1]; u.uVW.value = I.p2g.textures[0]; u.uDiv.value = I.div.texture; u.uP.value = I.pres.texture; u.uV.value = I.proj.texture;
      u.uQty.value = SLICE_OF.indexOf(S.sliceOf); u.uRange.value = S.sliceRange; u.uAlpha.value = S.sliceAlpha; u.uRest.value = I.rest; u.uPPC.value = I.ppc; u.uH.value = I.h;
      this.slice.matrix.copy(I.model); this.slice.matrixWorld.copy(I.model);
      r.render(this.slice, camera);
    }
    if (S.particles) {
      const u = this.pm.uniforms;
      u.uPos.value = I.parts.textures[0]; u.uVel.value = I.parts.textures[1]; u.uVW.value = I.p2g.textures[0];
      (u.uN.value as THREE.Vector3).copy(I.N); u.uPool.value = I.pool; u.uMode.value = COLOURS.indexOf(S.colour); u.uWhich.value = WHICH.indexOf(S.which);
      u.uPx.value = S.pointPx * r.getPixelRatio(); u.uSpeed.value = S.colourRange / I.h; u.uFallV.value = I.fallV; u.uPPC.value = I.ppc; u.uLevel.value = I.level; u.uRange.value = S.colourRange / I.h;
      this.pm.depthTest = !S.xray;
      this.points.matrix.copy(I.model); this.points.matrixWorld.copy(I.model);
      r.render(this.points, camera);
    }
    if (S.box) {
      this.markers(I);
      (this.lines.material as THREE.LineBasicMaterial).depthTest = !S.xray;
      this.lines.matrix.copy(I.model); this.lines.matrixWorld.copy(I.model);
      r.render(this.lines, camera);
    }
    r.setRenderTarget(prev);
  }

  /** the box's lines (cells, in the box's frame), made again when what they show changes */
  private markers(I: FluidInternals): void {
    const T = this.tune, N = I.N;
    const fade = Math.min(N.x, N.z) * T.sideWidth, sponge = N.x * T.spongeWidth + 2;
    const key = [N.x, N.y, N.z, I.level, I.rest, I.curtainZ, I.inlet.x, I.inlet.y, I.inlet.z, I.inletV.y, I.inletV.z, I.inletSize.x, I.inletSize.y, T.sideFade, T.sideInset, fade, sponge, T.curtainHide].join();
    if (key === this.linesKey) return;
    this.linesKey = key;
    const p: number[] = [], c: number[] = [];
    const seg = (a: number[], b: number[], col: number[]) => { p.push(...a, ...b); c.push(...col, ...col); };
    const rect = (y: number, x0: number, z0: number, x1: number, z1: number, col: number[]) => {
      seg([x0, y, z0], [x1, y, z0], col); seg([x1, y, z0], [x1, y, z1], col); seg([x1, y, z1], [x0, y, z1], col); seg([x0, y, z1], [x0, y, z0], col);
    };
    const grey = [0.7, 0.7, 0.7], cyan = [0.1, 0.95, 1], blue = [0.2, 0.4, 1], yellow = [1, 0.9, 0.1], orange = [1, 0.55, 0.05], red = [1, 0.15, 0.1], dark = [0.5, 0.05, 0.05], mag = [1, 0.2, 1];
    // the box
    rect(0, 0, 0, N.x, N.z, grey); rect(N.y, 0, 0, N.x, N.z, grey);
    for (const [x, z] of [[0, 0], [N.x, 0], [0, N.z], [N.x, N.z]]) seg([x, 0, z], [x, N.y, z], grey);
    // the river's level and the pool's at rest
    rect(I.level, 0, 0, N.x, N.z, cyan);
    rect(I.rest, 0, 0, N.x, N.z, blue);
    // where the side fade starts and where it is done
    if (T.sideFade) {
      const a = T.sideInset, b = T.sideInset + fade;
      if (a < Math.min(N.x, N.z) / 2) rect(I.level + 0.02, a, a, N.x - a, N.z - a, dark);
      if (b < Math.min(N.x, N.z) / 2) rect(I.level + 0.04, b, b, N.x - b, N.z - b, red);
    }
    // the sponge's band (eased toward the current outside it)
    if (sponge < Math.min(N.x, N.z) / 2) rect(I.rest - 0.02, sponge, sponge, N.x - sponge, N.z - sponge, mag);
    // the curtain (hidden behind it)
    if (T.curtainHide) { seg([0, I.rest, I.curtainZ], [N.x, I.rest, I.curtainZ], yellow); seg([0, I.level, I.curtainZ], [N.x, I.level, I.curtainZ], yellow); seg([0, 0, I.curtainZ], [0, N.y, I.curtainZ], yellow); seg([N.x, 0, I.curtainZ], [N.x, N.y, I.curtainZ], yellow); }
    // the inlet, and where its water goes in a tenth of a second
    const X = I.inlet.x, Y = I.inlet.y, Z = I.inlet.z, w = I.inletSize.x, t = I.inletSize.y / 2;
    rect(Y, X - w, Z - t, X + w, Z + t, orange);
    seg([X, Y, Z], [X + I.inletV.x * 0.1, Y + I.inletV.y * 0.1, Z + I.inletV.z * 0.1], orange);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    this.lines.geometry.dispose();
    this.lines.geometry = g;
  }

  // ---- the readout
  private read(r: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, index: number): Float32Array {
    const w = rt.width, h = rt.height, half = rt.textures[index].type === THREE.HalfFloatType;
    if (!half) { const b = new Float32Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, b, undefined, index); return b; }
    const b = new Uint16Array(w * h * 4);
    r.readRenderTargetPixels(rt, 0, 0, w, h, b, undefined, index);
    const out = new Float32Array(b.length);
    for (let k = 0; k < b.length; k++) out[k] = THREE.DataUtils.fromHalfFloat(b[k]);
    return out;
  }

  /** what the fluid is doing, read back from the GPU (debug only: it waits for the GPU) */
  private readStats(r: THREE.WebGLRenderer, I: FluidInternals): void {
    try {
      const N = I.N, NX = N.x, NY = N.y, NZ = N.z, RW = (NX + 1) * (NZ + 1), h = I.h;
      const W = this.read(r, I.p2g, 1), VW = this.read(r, I.p2g, 0), V = this.read(r, I.proj, 0), V0 = this.read(r, I.gridV, 1), D = this.read(r, I.div, 0);
      const pos = this.read(r, I.parts, 0), vel = this.read(r, I.parts, 1);
      const at = (i: number, j: number, k: number) => (j * RW + k * (NX + 1) + i) * 4;
      const solid = (i: number, j: number, k: number) => i < 0 || k < 0 || i >= NX || k >= NZ || j < 0 || (j < NY && j + 0.5 < I.groundCells[k * NX + i]);
      const isWater = (i: number, j: number, k: number) => !solid(i, j, k) && j < NY && W[at(i, j, k) + 3] > 0.5;
      let water = 0, poolCells = 0, below = 0, pockets = 0, rhoSum = 0, sparse = 0, packed = 0, resSum = 0, corrSum = 0;
      const dv = (F: Float32Array, i: number, j: number, k: number) => { const a = at(i, j, k); return F[at(i + 1, j, k)] - F[a] + F[at(i, j + 1, k) + 1] - F[a + 1] + F[at(i, j, k + 1) + 2] - F[a + 2]; };
      for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        if (solid(i, j, k)) continue;
        const rest = j + 0.5 < I.rest;
        if (rest) poolCells++;
        const a = at(i, j, k);
        if (W[a + 3] > 0.5) {
          water++;
          const rho = VW[a + 3] / I.ppc;
          rhoSum += rho; if (rho < 0.5) sparse++; if (rho > 1.5) packed++;
          // (the pressure solve asks for the volume correction's divergence, not none: what it missed is its residual)
          const corr = dv(V0, i, j, k) - D[a];
          resSum += Math.abs(dv(V, i, j, k) - corr); corrSum += Math.abs(corr);
        } else {
          if (rest) below++;
          // (an air pocket: water on four sides or more)
          let nb = 0;
          if (isWater(i + 1, j, k)) nb++; if (isWater(i - 1, j, k)) nb++; if (isWater(i, j + 1, k)) nb++; if (isWater(i, j - 1, k)) nb++; if (isWater(i, j, k + 1)) nb++; if (isWater(i, j, k - 1)) nb++;
          if (nb >= 4) pockets++;
        }
      }
      // the particles
      const top = new Float32Array(NX * NZ).fill(-1);
      let awake = 0, falling = 0, sp = 0, spMax = 0, white = 0, live = 0, clear = 0;
      for (let p = 0; p < I.n; p++) {
        const o = p * 4, jet = p >= I.pool;
        if (pos[o + 3] < 0) continue;
        live++;
        if (jet) { awake++; if (vel[o + 1] < -I.fallV) { falling++; continue; } }
        const s = Math.hypot(vel[o], vel[o + 1], vel[o + 2]) * h;
        sp += s; spMax = Math.max(spMax, s);
        if (vel[o + 3] > 0.3) white++;
        if (pos[o + 1] > I.level) clear++;
        const i = Math.floor(pos[o]), k = Math.floor(pos[o + 2]);
        if (i >= 0 && i < NX && k >= 0 && k < NZ) top[k * NX + i] = Math.max(top[k * NX + i], pos[o + 1]);
      }
      // the surface: each column's highest particle against the river's level (under it, the river's surface hides it)
      let cols = 0, under = 0, dry = 0, topSum = 0;
      for (let q = 0; q < NX * NZ; q++) {
        if (I.groundCells[q] > I.rest - 0.5) continue;
        cols++;
        if (top[q] < 0) { dry++; continue; }
        topSum += top[q] - I.level;
        if (top[q] < I.level) under++;
      }
      const pc = (a: number, b: number) => `${b ? ((100 * a) / b).toFixed(0) : 0}%`, m = (x: number) => (x * h).toFixed(2);
      const T = this.tune;
      this.text =
        `\nfluid  ${NX}x${NY}x${NZ} cells of ${h.toFixed(3)} m   ${I.n} particles (${I.pool} pool, ${I.n - I.pool} fall)` +
        `\n  steps ${this.box.stepped}/frame   iters ${Math.round(T.pressureIters)}   x${T.timeScale.toFixed(2)}${T.paused ? '   PAUSED' : ''}` +
        `\n  fall: ${awake} awake, ${falling} still falling (not drawn)` +
        `\n  speed mean ${(live - falling ? sp / (live - falling) : 0).toFixed(2)}  max ${spMax.toFixed(1)} m/s   white ${pc(white, live - falling)}` +
        `\n  water cells ${water} (the pool at rest ${poolCells})` +
        `\n  pressure residual ${((resSum / Math.max(1, water)) / 120 * 100).toFixed(2)}% of a cell's volume a step   packing correction ${((corrSum / Math.max(1, water)) / 120 * 100).toFixed(2)}%` +
        `\n  packing mean ${(rhoSum / Math.max(1, water)).toFixed(2)}   sparse (<0.5) ${pc(sparse, water)}   packed (>1.5) ${pc(packed, water)}` +
        `\n  gaps: ${pockets} air pockets in the water, ${below} air cells under the rest level (${pc(below, poolCells)})` +
        `\n  surface: ${pc(under, cols)} of columns under the river's level${T.overRiver ? '' : ' (hidden)'}, ${pc(dry, cols)} dry` +
        `\n    top mean ${m(topSum / Math.max(1, cols - dry))} m over the river; ${pc(clear, live - falling)} of the water stands clear` +
        (Object.keys(this.changed()).length ? `\n  tuned: ${Object.entries(this.changed()).map(([k, v]) => `${k} ${typeof v === 'number' ? +v.toFixed(3) : v}`).join(', ')}` : '');
    } catch (e) {
      this.text = `\nfluid readout: ${(e as Error).message}`;
    }
  }

  /** for the readout (app.ts' hud) */
  hud(): string {
    if (!this.state.on || !this.state.stats) return '';
    if (!this.box.active) return '\nfluid: no box (no fall high enough in this world)';
    return this.text || '\nfluid: waiting for its first step';
  }

  dispose(): void {
    this.points.geometry.dispose(); this.pm.dispose();
    this.lines.geometry.dispose(); (this.lines.material as THREE.Material).dispose();
    this.slice.geometry.dispose(); this.sm.dispose();
  }
}
