// The light the rippled surface focuses onto what lies under it, made a frame at a time on the GPU: a fine grid of
// points on a tile of moving ripples (waves a few centimetres to half a metre long, a whole number of cycles across the
// tile, each at its own speed as ripples of its length run: the pattern lives and never repeats in time), each point's
// ray of sunlight bent down through the surface and carried to a plane at a depth; every triangle of the grid lands
// somewhere, and its light is the area it had over the area it lands on (Wallace's caustics: the lines are where the
// triangles crowd and fold over; a folded one lands face down, so both faces are drawn). Its average is 1: the light is
// only moved, never made. Two depths, a channel each: R where the ripples focus into a soft web, G deeper, where the
// web has drawn tight and folded (the beds sample between them by their depth and blur it deeper still by its mip
// levels). It tiles: the grid reaches past the tile on every side, so light bent in across an edge is there. Cost: two
// draws a frame of 2 x (n-1)^2 triangles into a small target, and its mips (~0.04 ms on the M3 Pro).
import * as THREE from 'three';

/** the tile's size (m): the beds sample it by world position over this */
export const CAUST_TILE = 2.4;
/** the two depths the light is gathered at (m): R, G */
export const CAUST_DEPTHS: [number, number] = [0.32, 1.1];

const VERT = /* glsl */ `
  precision highp float;
  in vec2 position;
  uniform float uTime;
  uniform float uDepth;
  uniform float uSlope;
  uniform vec4 uWaves[WAVES];
  uniform vec2 uPhase[WAVES];
  out vec2 vSrc;
  const float L = ${CAUST_TILE.toFixed(3)};
  void main() {
    // (the grid over the tile and a margin round it: tile units -M..1+M)
    vec2 p = position * L;
    // the surface's slope here: waves (direction x cycles across the tile, amplitude as slope, angular speed)
    vec2 g = vec2(0.0);
    for (int i = 0; i < WAVES; i++) {
      vec4 w = uWaves[i];
      vec2 k = w.xy * (6.2831853 / L);
      float ph = dot(k, p) - w.w * uTime + uPhase[i].x;
      g += k / length(k) * w.z * cos(ph);
    }
    g *= uSlope;
    vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
    // the sun's ray straight down, bent into the water by the surface here, run down to the plane
    vec3 r = refract(vec3(0.0, -1.0, 0.0), n, 0.75);
    vec2 hit = p + r.xz * (uDepth / max(-r.y, 0.2));
    vSrc = p;
    gl_Position = vec4(hit / L * 2.0 - 1.0, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  in vec2 vSrc;
  uniform float uTexel;
  uniform vec4 uMask;
  out vec4 outColor;
  void main() {
    // the area this triangle had on the surface over the area it covers here (a pixel's: uTexel^2)
    vec2 a = dFdx(vSrc), b = dFdy(vSrc);
    float src = abs(a.x * b.y - a.y * b.x);
    float I = min(src / (uTexel * uTexel), 40.0);
    outColor = uMask * I;
  }
`;

export class CausticMap {
  readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat: THREE.RawShaderMaterial;
  private readonly mesh: THREE.Mesh;
  /** how steep the ripples are (x), how fast they run (x) */
  slope = 1;
  speed = 0.55;
  private time = 0;

  constructor(size: number, grid: number) {
    this.target = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true,
    });
    this.target.texture.name = 'caustics';
    // ripples: wavelengths 6 cm to 60 cm, in every direction, slope falling a little with length; each runs at the
    // speed a ripple of its length runs (gravity and surface tension)
    const waves: number[] = [], phases: number[] = [];
    const h = (i: number, s: number) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
    const N = 22;
    for (let i = 0; i < N; i++) {
      const lam = 0.06 * Math.pow(10, h(i, 1)), ang = (i / N) * Math.PI * 2 + h(i, 2) * 0.9;
      const f = CAUST_TILE / lam;
      let kx = Math.round(Math.cos(ang) * f), ky = Math.round(Math.sin(ang) * f);
      if (!kx && !ky) kx = 2;
      const k = (2 * Math.PI * Math.hypot(kx, ky)) / CAUST_TILE;
      const omega = Math.sqrt(9.81 * k + (0.074 / 1000) * k * k * k);
      waves.push(kx, ky, 0.05 * Math.pow(lam / 0.06, -0.15), omega);
      phases.push(h(i, 3) * Math.PI * 2, 0);
    }
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines: { WAVES: N },
      uniforms: {
        uTime: { value: 0 }, uDepth: { value: CAUST_DEPTHS[0] }, uSlope: { value: 1 }, uTexel: { value: CAUST_TILE / size }, uMask: { value: new THREE.Vector4(1, 0, 0, 0) },
        uWaves: { value: Array.from({ length: N }, (_, i) => new THREE.Vector4(waves[i * 4], waves[i * 4 + 1], waves[i * 4 + 2], waves[i * 4 + 3])) },
        uPhase: { value: Array.from({ length: N }, (_, i) => new THREE.Vector2(phases[i * 2], 0)) },
      },
      vertexShader: VERT, fragmentShader: FRAG,
      depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    // the grid: the tile and a quarter of it again round each side (light bent in across an edge comes from there)
    const M = 0.25, n = grid, pos = new Float32Array(n * n * 2), idx = new Uint32Array((n - 1) * (n - 1) * 6);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 2; pos[k] = -M + (1 + 2 * M) * (i / (n - 1)); pos[k + 1] = -M + (1 + 2 * M) * (j / (n - 1)); }
    let t = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[t++] = a; idx[t++] = b; idx[t++] = d; idx[t++] = a; idx[t++] = d; idx[t++] = c; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    // (its positions are two numbers each: three would make the sphere it sorts by from three, and get NaN)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  get texture(): THREE.Texture { return this.target.texture; }

  /** the frame's light: both depths, then its mips */
  update(renderer: THREE.WebGLRenderer, dt: number): void {
    this.time = (this.time + dt * this.speed) % 4000;
    const u = this.mat.uniforms, was = renderer.getRenderTarget(), clear = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    u.uTime.value = this.time;
    u.uSlope.value = this.slope;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    // (mips made once, after the second draw)
    this.target.texture.generateMipmaps = false;
    u.uDepth.value = CAUST_DEPTHS[0]; u.uMask.value.set(1, 0, 0, 0);
    renderer.render(this.scene, this.cam);
    this.target.texture.generateMipmaps = true;
    u.uDepth.value = CAUST_DEPTHS[1]; u.uMask.value.set(0, 1, 0, 0);
    renderer.render(this.scene, this.cam);
    renderer.setRenderTarget(was);
    renderer.setClearColor(clear, ca);
  }

  get bytes(): number { return this.target.width * this.target.height * 4 * 1.34; }

  dispose(): void { this.target.dispose(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}

/** what the beds and the rocks under water share: the web of light at a point `depth` under the surface (1 on
 *  average; more in its lines), drifting with the flow there, sharper where the ripples focus it, broader and fainter
 *  deeper, gone in cloudy water; and how the water takes the sun's light on its way down there */
export const CAUSTIC_GLSL = /* glsl */ `
  uniform sampler2D uCaust;
  uniform vec4 uCaustK;
  // the sun's ray in the water (pointing down; bent at the surface)
  vec3 sunInWater() { return refract(-normalize(uSunDir), vec3(0.0, 1.0, 0.0), 0.75); }
  // (dx, dy: the pixel's gradients of p.xz; it is read in branches)
  float causticAt(vec3 p, float depth, vec2 flow, float murk, vec2 dx, vec2 dy) {
    vec3 sr = sunInWater();
    float down = max(-sr.y, 0.25);
    // (where on the surface its light came in: up the bent ray)
    vec2 q = p.xz - sr.xz * (depth / down);
    // carried along with the flow in two phases (never stretching), crossing over only near each one's end
    float T = 5.0, t = uTime / T, ph = fract(t), ph2 = fract(t + 0.5);
    float w = smoothstep(0.0, 0.2, ph) * smoothstep(1.0, 0.8, ph);
    w = w / max(w + smoothstep(0.0, 0.2, ph2) * smoothstep(1.0, 0.8, ph2), 1e-3);
    float invL = 1.0 / ${CAUST_TILE.toFixed(3)};
    // (deeper, blurrier: the sun's disc, the ripples' own spread)
    float bias = exp2(clamp((depth - ${CAUST_DEPTHS[1].toFixed(2)}) * 1.2, 0.0, 3.0) + uCaustK.y) * invL;
    vec2 a = textureGrad(uCaust, (q - flow * ph * T) * invL, dx * bias, dy * bias).rg;
    vec2 b = textureGrad(uCaust, (q - flow * ph2 * T) * invL + vec2(0.37, 0.61), dx * bias, dy * bias).rg;
    vec2 c = mix(b, a, w);
    float I = mix(c.r, c.g, smoothstep(${CAUST_DEPTHS[0].toFixed(2)}, ${CAUST_DEPTHS[1].toFixed(2)}, depth));
    // (a film of water focuses nothing yet; deep, the web washes out; in cloudy water it is scattered away)
    float k = smoothstep(0.0, ${CAUST_DEPTHS[0].toFixed(2)}, depth) * exp(-max(depth - ${CAUST_DEPTHS[1].toFixed(2)}, 0.0) * 0.45) * exp(-murk * depth * 3.0);
    return max(0.0, 1.0 + (I - 1.0) * k * uCaustK.x);
  }
`;
