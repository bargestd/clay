// Where falls land, the water is simulated: a square of the river a few strides round the falls' feet (build.ts picks
// them: PlungeOut), on a grid on the GPU, a step a frame. Three things are solved in it:
//   - how the surface water moves (two-dimensional, incompressible): it is carried along by itself, eased toward the
//     river's own flow, pushed about at random where the falls land, and made to well up there (a source the pressure
//     turns into flow outward along the surface). The banks and the rocks standing out of the water are walls: it
//     goes round them, turns back in their lee, and eddies spin off them;
//   - the foam and the air the falls beat into it: made where they land, carried by that flow (so they wind into
//     its eddies and streak away downstream), the air gone in a couple of seconds, the foam in five or so;
//   - the shape of the surface (metres: the river's shader moves the vertices of the square's fine mesh by it): the
//     wave equation, carried along by the flow. Where a fall lands the surface is pressed down and thrown about in
//     blows; round that the water it took down wells back up in a ring that throbs; and wherever the water is full of
//     air it heaves in short quick lumps (the crumpled look of white water). The waves all this throws run out,
//     bounce off the banks and the rocks and cross each other. Crests that stand high break into foam.
// The river's shader reads two textures a square: (flow x z, foam, air) and (height, its rate, slope x z).
// A river's settings scale it (set): how hard it is stirred, how much foam the falls make, how far it sinks, and
// how long the foam lasts.
// Cost: its own small passes only, 4 + PRESSURE_STEPS a step (Quality.waterSim texels a side: none on Low), for the
// squares within reach of the camera; nothing of the frame's size.
import * as THREE from 'three';
import { FULL_VERT } from '../fountain/glsl';
import { PLUNGE_FALLS, type BuildOut, type PlungeOut } from './build';
import { DEFAULT_SETTINGS, type RiverSettings } from './model';

const PRESSURE_STEPS = 16;
const STEP = 1 / 60;

const HEAD = /* glsl */ `
  uniform sampler2D uBase;
  uniform vec2 uTexel;
  uniform float uDx;
  uniform float uDt;
  uniform vec4 uBox;
  uniform vec4 uFall[${PLUNGE_FALLS}];
  uniform float uPow[${PLUNGE_FALLS}];
  // the river's settings: stirring, foam made, sinking (each x the usual), the foam's life (x)
  uniform vec4 uSet;
  varying vec2 vUv;
  // how far a point is from the line a fall lands on
  float lineDist(vec2 p, vec4 f) {
    vec2 d = p - f.xy;
    return length(d - f.zw * clamp(dot(d, f.zw) / max(dot(f.zw, f.zw), 1e-4), -1.0, 1.0));
  }
`;

// the flow carried along by itself, eased toward the river's, stirred where the falls land; foam and air made there
const ADVECT = HEAD + /* glsl */ `
  uniform sampler2D uF;
  uniform sampler2D uW;
  uniform sampler2D uNoise;
  uniform float uTime;
  void main() {
    vec4 base = texture(uBase, vUv);
    if (base.b < 0.5) { gl_FragColor = vec4(0.0); return; }
    vec2 v = texture(uF, vUv).xy;
    vec4 s = texture(uF, vUv - v * uDt / uBox.z);
    vec2 p = uBox.xy + vUv * uBox.z;
    vec2 vel = mix(s.xy, base.xy, 1.0 - exp(-uDt * 0.3));
    float foam = s.z * exp(-uDt / (4.5 * uSet.w)), air = s.w * exp(-uDt / (1.3 * sqrt(uSet.w)));
    // (the push where a fall lands: slow large gusts and quick small ones, never the same twice; and the foam it
    // makes comes off in rafts, here and then there along the line, not as one sheet)
    vec2 n = texture(uNoise, p * 0.09 + uTime * vec2(0.11, -0.07)).rg - 0.5, n2 = texture(uNoise, p * 0.31 - uTime * vec2(0.05, 0.13)).rg - 0.5;
    float raft = smoothstep(0.55, 0.66, texture(uNoise, p * 0.21 + uTime * vec2(-0.3, 0.21)).r);
    for (int k = 0; k < ${PLUNGE_FALLS}; k++) {
      float d = lineDist(p, uFall[k]), m = exp(-d * d / 0.2) * uPow[k];
      vel += (n * 12.0 + n2 * 7.0) * m * uDt * uSet.x;
      foam += m * uDt * (0.04 + 3.0 * raft) * uSet.y;
      air += m * uDt * 4.0 * uSet.y;
    }
    // (a crest that stands high breaks: foam, and a little air, where the surface is thrown up)
    float crest = smoothstep(0.09, 0.22, texture(uW, vUv).r);
    foam += crest * uDt * 0.8 * uSet.y;
    air += crest * uDt * 0.35 * uSet.y;
    gl_FragColor = vec4(vel, min(foam, 1.5), min(air, 1.4));
  }
`;

// what the pressure has to undo: the flow's divergence, less the water welling up where the falls land. Kept with
// last step's pressure (the solve starts from it) and which of the four neighbours are water (1, 2, 4, 8)
const DIVERGE = HEAD + /* glsl */ `
  uniform sampler2D uF;
  uniform sampler2D uP;
  void main() {
    if (texture(uBase, vUv).b < 0.5) { gl_FragColor = vec4(0.0); return; }
    vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y);
    float div = (texture(uF, vUv + dx).x - texture(uF, vUv - dx).x + texture(uF, vUv + dy).y - texture(uF, vUv - dy).y) / (2.0 * uDx);
    vec2 p = uBox.xy + vUv * uBox.z;
    for (int k = 0; k < ${PLUNGE_FALLS}; k++) { float d = lineDist(p, uFall[k]); div -= exp(-d * d / 0.2) * uPow[k] * 0.9; }
    float open = step(0.5, texture(uBase, vUv - dx).b) + 2.0 * step(0.5, texture(uBase, vUv + dx).b) + 4.0 * step(0.5, texture(uBase, vUv - dy).b) + 8.0 * step(0.5, texture(uBase, vUv + dy).b);
    gl_FragColor = vec4(texture(uP, vUv).r, div, open, 1.0);
  }
`;

const NEIGHBOURS = /* glsl */ `
    float m = c.b, mt = step(8.0, m); m -= 8.0 * mt;
    float mb = step(4.0, m); m -= 4.0 * mb;
    float mr = step(2.0, m), ml = m - 2.0 * mr;
    vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y);
    float pl = texture(uP, vUv - dx).r, pr = texture(uP, vUv + dx).r, pb = texture(uP, vUv - dy).r, pt = texture(uP, vUv + dy).r;
`;

// one pass of the pressure's solve (Jacobi): no flow through a wall; the square's own edge is open water
const PRESSURE = HEAD + /* glsl */ `
  uniform sampler2D uP;
  void main() {
    vec4 c = texture(uP, vUv);
    vec2 e = min(vUv, 1.0 - vUv);
    if (c.b < 0.5 || min(e.x, e.y) < uTexel.x * 1.5) { gl_FragColor = vec4(0.0, c.gba); return; }
    ${NEIGHBOURS}
    gl_FragColor = vec4((ml * pl + mr * pr + mb * pb + mt * pt - uDx * uDx * c.g) / max(ml + mr + mb + mt, 1.0), c.gba);
  }
`;

// the flow, less the pressure's slope: what is left neither piles up nor thins out (but where the falls feed it)
const PROJECT = HEAD + /* glsl */ `
  uniform sampler2D uF;
  uniform sampler2D uP;
  void main() {
    vec4 f = texture(uF, vUv), c = texture(uP, vUv);
    if (c.b < 0.5) { gl_FragColor = vec4(0.0); return; }
    ${NEIGHBOURS}
    f.xy -= vec2(mix(c.r, pr, mr) - mix(c.r, pl, ml), mix(c.r, pt, mt) - mix(c.r, pb, mb)) / (2.0 * uDx);
    gl_FragColor = f;
  }
`;

// the surface's shape: the wave equation, carried by the flow, a wall sending waves back, the square's edge soaking
// them up. What drives it is in the header's comment
const WAVE = HEAD + /* glsl */ `
  uniform sampler2D uW;
  uniform sampler2D uF;
  uniform sampler2D uNoise;
  uniform float uTime;
  void main() {
    if (texture(uBase, vUv).b < 0.5) { gl_FragColor = vec4(0.0); return; }
    vec4 f = texture(uF, vUv);
    // (what was here is what the flow has brought: the lumps ride downstream)
    vec2 back = vUv - f.xy * uDt * 0.7 / uBox.z;
    vec4 c = texture(uW, back);
    vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y);
    float hl = mix(c.r, texture(uW, back - dx).r, step(0.5, texture(uBase, vUv - dx).b)), hr = mix(c.r, texture(uW, back + dx).r, step(0.5, texture(uBase, vUv + dx).b));
    float hb = mix(c.r, texture(uW, back - dy).r, step(0.5, texture(uBase, vUv - dy).b)), ht = mix(c.r, texture(uW, back + dy).r, step(0.5, texture(uBase, vUv + dy).b));
    // (waves run at about 1.7 m/s, as waves two strides long do)
    float hv = c.g + 2.9 * (hl + hr + hb + ht - 4.0 * c.r) / (uDx * uDx) * uDt;
    vec2 p = uBox.xy + vUv * uBox.z;
    // the blows where a fall lands: two fields sliding through each other, their difference, so they push up as much
    // as down; at the pace a stride-long wave takes them up
    // (quick: a blow is over in a fifth of a second. Water that is pushed slowly looks thick)
    float na = texture(uNoise, p * 0.4 + uTime * vec2(1.7, 1.25)).r - texture(uNoise, p * 0.4 - uTime * vec2(1.4, 1.8) + 0.5).r;
    float nb = texture(uNoise, p * 0.5 + uTime * vec2(2.3, -1.7)).g - texture(uNoise, p * 0.5 - uTime * vec2(1.5, 2.6) + 0.5).g;
    // (how the ring wells up: here and then there round it)
    float throb = texture(uNoise, p * 0.16 + uTime * vec2(0.3, -0.42)).r;
    // (what the fall throws up comes down again all round its foot: drops, each a sharp tap that starts a small ring;
    // the rings cross, and it is their crossing that reads as water)
    // (as many up as down: all one way, they pushed the whole pool under)
    vec2 ta = texture(uNoise, p * 1.05 + uTime * vec2(5.3, -3.9)).rg, tb = texture(uNoise, p * 0.83 - uTime * vec2(4.1, 6.2) + 0.4).rg;
    float taps = max(0.0, ta.g + tb.r - 1.18) - max(0.0, ta.r + tb.g - 1.18);
    for (int k = 0; k < ${PLUNGE_FALLS}; k++) {
      float d = lineDist(p, uFall[k]), on = exp(-d * d / 0.3), ring = exp(-(d - 1.25) * (d - 1.25) / 0.45);
      hv += uDt * uPow[k] * uSet.x * (on * na * 8.0 + exp(-d * d / 6.0) * nb * 2.6 - exp(-d * d / 14.0) * taps * 34.0);
      // pressed down where it lands, welling up round it (as much up as down, or the whole pool would sink)
      hv += uDt * uPow[k] * uSet.z * (-on * 0.5 + ring * (0.04 + 0.42 * throb));
    }
    // water full of air heaves: short quick lumps, as hard as there is air in it
    // (lumps a forearm to a stride across: the simulation's grid and the mesh it moves can hold no finer)
    float nc = texture(uNoise, p * 0.62 + uTime * vec2(1.8, -1.3)).r - texture(uNoise, p * 0.62 - uTime * vec2(1.2, 2.0) + 0.3).r;
    float nd = texture(uNoise, p * 0.47 - uTime * vec2(2.1, 1.5)).g - texture(uNoise, p * 0.47 + uTime * vec2(1.7, -2.4) + 0.7).g;
    hv += uDt * min(f.w, 1.0) * uSet.x * (nc * 3.2 + nd * 5.0);
    // (the level is drawn back to the river's, gently, and the waves lose little as they go: they ring on, cross
    // and reach the banks. Heavily damped, each lump only rose and sank where it was, as in syrup)
    hv = (hv - 1.0 * c.r * uDt) * exp(-uDt * 0.32);
    vec2 e = min(vUv, 1.0 - vUv);
    float keep = mix(0.86, 1.0, smoothstep(0.0, 0.1, min(e.x, e.y)));
    float h = clamp((c.r + hv * uDt) * keep, -0.45, 0.45);
    gl_FragColor = vec4(h, clamp(hv * keep, -6.0, 6.0), (hr - hl) / (2.0 * uDx), (ht - hb) / (2.0 * uDx));
  }
`;

/** what a river's material takes for one square: its two textures (the uniforms themselves: their values change as
 *  the simulation steps), and where it is (x, z of its corner, its size, the water's level) */
export interface PlungeSlot { uF: THREE.IUniform<THREE.Texture | null>; uW: THREE.IUniform<THREE.Texture | null>; box: THREE.Vector4 }

interface Square {
  river: string; slot: PlungeSlot; base: THREE.DataTexture; sphere: THREE.Sphere;
  f: THREE.WebGLRenderTarget[]; p: THREE.WebGLRenderTarget[]; w: THREE.WebGLRenderTarget[];
  fi: number; pi: number; wi: number; owed: number; fresh: boolean;
  falls: THREE.Vector4[]; pow: number[]; set: THREE.Vector4;
}

export class PlungeSims {
  private squares: Square[] = [];
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mats: Record<'advect' | 'diverge' | 'pressure' | 'project' | 'wave', THREE.ShaderMaterial>;
  private readonly frustum = new THREE.Frustum();
  private readonly m = new THREE.Matrix4();
  private readonly clear = new THREE.Color();
  /** squares stepped last frame (the readout's) */
  stepped = 0;

  constructor(private readonly res: number, noise: THREE.Texture) {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    const mat = (name: string, frag: string, extra: Record<string, THREE.IUniform>) => {
      const falls: THREE.Vector4[] = [];
      for (let k = 0; k < PLUNGE_FALLS; k++) falls.push(new THREE.Vector4());
      const m = new THREE.ShaderMaterial({
        uniforms: {
          uBase: { value: null }, uTexel: { value: new THREE.Vector2(1 / res, 1 / res) }, uDx: { value: 1 }, uDt: { value: STEP }, uBox: { value: new THREE.Vector4() },
          uFall: { value: falls }, uPow: { value: new Array<number>(PLUNGE_FALLS).fill(0) }, uSet: { value: new THREE.Vector4(1, 1, 1, 1) }, ...extra,
        },
        vertexShader: FULL_VERT, fragmentShader: frag, depthTest: false, depthWrite: false,
      });
      m.name = `plunge-${name}`;
      return m;
    };
    this.mats = {
      advect: mat('advect', ADVECT, { uF: { value: null }, uW: { value: null }, uNoise: { value: noise }, uTime: { value: 0 } }),
      diverge: mat('diverge', DIVERGE, { uF: { value: null }, uP: { value: null } }),
      pressure: mat('pressure', PRESSURE, { uP: { value: null } }),
      project: mat('project', PROJECT, { uF: { value: null }, uP: { value: null } }),
      wave: mat('wave', WAVE, { uW: { value: null }, uF: { value: null }, uNoise: { value: noise }, uTime: { value: 0 } }),
    };
  }

  /** the squares of a new build: each one's water, walls and the river's flow in it, from the build's grid (the
   *  ground against the water's level; the rocks that stand out of it) */
  rebuild(b: BuildOut, sample: (a: Float32Array, x: number, z: number) => number): void {
    // (a square that is where one was keeps its water as it is: an edit elsewhere, or of a setting, does not still it)
    const old = this.squares;
    this.squares = [];
    const N = this.res, opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
    for (const pl of b.plunges) {
      const x0 = pl.x - pl.size / 2, z0 = pl.z - pl.size / 2, data = new Uint16Array(N * N * 4), half = THREE.DataUtils.toHalfFloat, one = half(1);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = x0 + ((i + 0.5) / N) * pl.size, z = z0 + ((j + 0.5) / N) * pl.size, o = (j * N + i) * 4;
        const lvl = sample(b.grid.water, x, z);
        // (water of this level only: a river on the cliff above is not in this pool; and deep enough to flow)
        if (!(Math.abs(lvl - pl.level) < 0.3) || pl.level - sample(b.grid.h, x, z) < 0.04) continue;
        data[o] = half(sample(b.grid.fx, x, z) || 0); data[o + 1] = half(sample(b.grid.fz, x, z) || 0); data[o + 2] = one;
      }
      // the rocks standing out of this water (or all but): walls
      for (let k = 0; k < b.rockWater.length; k++) {
        const [rx, ry, rz, rr, rh] = b.rocks.subarray(k * 5, k * 5 + 5);
        if (Math.abs(b.rockWater[k] - pl.level) > 0.3 || ry + rh < pl.level - 0.08) continue;
        const i0 = Math.floor(((rx - rr - x0) / pl.size) * N), i1 = Math.ceil(((rx + rr - x0) / pl.size) * N), j0 = Math.floor(((rz - rr - z0) / pl.size) * N), j1 = Math.ceil(((rz + rr - z0) / pl.size) * N);
        for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
          const x = x0 + ((i + 0.5) / N) * pl.size, z = z0 + ((j + 0.5) / N) * pl.size;
          if (Math.hypot(x - rx, z - rz) < rr * 0.95) data.fill(0, (j * N + i) * 4, (j * N + i) * 4 + 4);
        }
      }
      const base = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
      base.minFilter = base.magFilter = THREE.NearestFilter;
      base.wrapS = base.wrapT = THREE.ClampToEdgeWrapping;
      base.needsUpdate = true;
      const pair = (name: string) => [0, 1].map(() => { const t = new THREE.WebGLRenderTarget(N, N, opts); t.texture.name = `plunge-${name}`; return t; });
      const was = old.findIndex((s) => s.river === pl.river && Math.abs(s.slot.box.x - x0) + Math.abs(s.slot.box.y - z0) + Math.abs(s.slot.box.z - pl.size) + Math.abs(s.slot.box.w - pl.level) < 1e-3);
      const kept = was >= 0 ? old.splice(was, 1)[0] : null;
      kept?.base.dispose();
      const f = kept?.f ?? pair('flow'), p = kept?.p ?? pair('pressure'), w = kept?.w ?? pair('waves');
      const falls: THREE.Vector4[] = [], pow: number[] = [];
      for (let k = 0; k < PLUNGE_FALLS; k++) { const o = k * 5, on = o < pl.falls.length; falls.push(on ? new THREE.Vector4(pl.falls[o], pl.falls[o + 1], pl.falls[o + 2], pl.falls[o + 3]) : new THREE.Vector4(1e6, 1e6, 0, 0)); pow.push(on ? pl.falls[o + 4] : 0); }
      this.squares.push({
        river: pl.river, base, f, p, w, fi: kept?.fi ?? 0, pi: kept?.pi ?? 0, wi: kept?.wi ?? 0, owed: 0, fresh: !kept, falls, pow, set: kept?.set ?? new THREE.Vector4(1, 1, 1, 1),
        slot: { uF: { value: f[kept?.fi ?? 0].texture }, uW: { value: w[kept?.wi ?? 0].texture }, box: new THREE.Vector4(x0, z0, pl.size, pl.level) },
        sphere: new THREE.Sphere(new THREE.Vector3(pl.x, pl.level, pl.z), pl.size * 0.71),
      });
    }
    for (const s of old) { s.base.dispose(); for (const t of [...s.f, ...s.p, ...s.w]) t.dispose(); }
  }

  /** a river's settings for its squares, now */
  settings(river: string, s: RiverSettings): void {
    const d = DEFAULT_SETTINGS;
    for (const q of this.squares) if (q.river === river) q.set.set(s.plungeTurbulence ?? d.plungeTurbulence, s.plungeFoam ?? d.plungeFoam, s.plungeSink ?? d.plungeSink, Math.max(0.1, s.foamLife ?? d.foamLife));
  }

  /** a river's squares (at most two are read by its material) */
  slots(river: string): PlungeSlot[] { return this.squares.filter((s) => s.river === river).map((s) => s.slot); }

  get bytes(): number { return this.squares.length * this.res * this.res * 8 * 7; }

  /** the squares in view and within reach step (one step of 1/60 s, two if the frame was long); the others keep */
  step(renderer: THREE.WebGLRenderer, dt: number, time: number, camera: THREE.PerspectiveCamera): void {
    this.stepped = 0;
    if (!this.squares.length || dt <= 0) return;
    const prev = renderer.getRenderTarget(), M = this.mats;
    renderer.getClearColor(this.clear);
    const alpha = renderer.getClearAlpha();
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const pass = (m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => { this.quad.material = m; renderer.setRenderTarget(target); renderer.render(this.quad, this.cam); };
    for (const s of this.squares) {
      if (s.fresh) {
        renderer.setClearColor(0x000000, 0);
        for (const t of [...s.f, ...s.p, ...s.w]) { renderer.setRenderTarget(t); renderer.clear(true, false, false); }
        s.fresh = false;
      }
      if (!this.frustum.intersectsSphere(s.sphere) || camera.position.distanceTo(s.sphere.center) > 160) continue;
      s.owed = Math.min(s.owed + dt, 2 * STEP);
      for (; s.owed >= STEP * 0.75; s.owed -= STEP) {
        for (const m of Object.values(M)) {
          const u = m.uniforms;
          u.uSet.value.copy(s.set);
          u.uBase.value = s.base; u.uDx.value = s.slot.box.z / this.res; u.uBox.value.set(s.slot.box.x, s.slot.box.y, s.slot.box.z, 0);
          for (let k = 0; k < PLUNGE_FALLS; k++) { (u.uFall.value as THREE.Vector4[])[k].copy(s.falls[k]); (u.uPow.value as number[])[k] = s.pow[k]; }
        }
        M.advect.uniforms.uTime.value = M.wave.uniforms.uTime.value = time % 1000;
        M.advect.uniforms.uF.value = s.f[s.fi].texture; M.advect.uniforms.uW.value = s.w[s.wi].texture;
        pass(M.advect, s.f[(s.fi ^= 1)]);
        M.diverge.uniforms.uF.value = s.f[s.fi].texture; M.diverge.uniforms.uP.value = s.p[s.pi].texture;
        pass(M.diverge, s.p[(s.pi ^= 1)]);
        for (let k = 0; k < PRESSURE_STEPS; k++) { M.pressure.uniforms.uP.value = s.p[s.pi].texture; pass(M.pressure, s.p[(s.pi ^= 1)]); }
        M.project.uniforms.uF.value = s.f[s.fi].texture; M.project.uniforms.uP.value = s.p[s.pi].texture;
        pass(M.project, s.f[(s.fi ^= 1)]);
        M.wave.uniforms.uW.value = s.w[s.wi].texture; M.wave.uniforms.uF.value = s.f[s.fi].texture;
        pass(M.wave, s.w[(s.wi ^= 1)]);
      }
      s.slot.uF.value = s.f[s.fi].texture; s.slot.uW.value = s.w[s.wi].texture;
      this.stepped++;
    }
    renderer.setRenderTarget(prev);
    renderer.setClearColor(this.clear, alpha);
  }

  dispose(): void {
    for (const s of this.squares) { s.base.dispose(); for (const t of [...s.f, ...s.p, ...s.w]) t.dispose(); }
    this.squares = [];
  }
}

export type { PlungeOut };
