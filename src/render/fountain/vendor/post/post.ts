// The frame's targets and passes: the scene drawn into a half-float target with its depth; half-size copies of it with
// the depth in alpha (one before the pools for their refraction, one after them for the jets' and the mist's); bloom
// down and up a chain of halves (for the sun's glints on the water and the drops); then the exposure, Khronos PBR Neutral tone mapping
// and sRGB, and FXAA to the screen. Targets are made once and resized only when the canvas is.
import * as THREE from 'three';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { FULL_VERT } from '../fountain/glsl';

const COPY_FRAG = /* glsl */ `
  #include <packing>
  uniform sampler2D uColor;
  uniform sampler2D uDepth;
  uniform float uNear;
  uniform float uFar;
  varying vec2 vUv;
  void main() {
    float z = texture(uDepth, vUv).r;
    float viewZ = -perspectiveDepthToViewZ(z, uNear, uFar);
    gl_FragColor = vec4(texture(uColor, vUv).rgb, viewZ);
  }
`;

// Jimenez's 13-tap downsample; the first level (from the frame) four filtered reads, a soft threshold and the Karis
// average (no single bright pixel flickers the bloom)
const DOWN_FRAG = /* glsl */ `
  uniform sampler2D uSrc;
  uniform vec2 uTexel;
  uniform float uFirst;
  uniform float uThreshold;
  varying vec2 vUv;
  vec3 s(vec2 o) { return texture(uSrc, vUv + o * uTexel).rgb; }
  float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  vec3 karis(vec3 c) { return c / (1.0 + lum(c)); }
  void main() {
    vec3 j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
    vec3 col;
    if (uFirst > 0.5) {
      // (the first level from the frame itself: four filtered reads at the corners, each the mean of a 2 x 2 block, a
      // 4 x 4 box together, each weighted by Karis. Thirteen reads of the full-size frame for every pixel of the half
      // size one were the most of the bloom)
      col = 0.25 * (karis(j) + karis(k) + karis(l) + karis(m));
      col /= max(1.0 - lum(col), 1e-3);
      float br = lum(col);
      col *= clamp((br - uThreshold) / max(br, 1e-4), 0.0, 1.0);
    } else {
      vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2));
      vec3 d = s(vec2(-2, 0)), e = s(vec2(0, 0)), f = s(vec2(2, 0));
      vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2));
      col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

const UP_FRAG = /* glsl */ `
  uniform sampler2D uSrc;
  uniform vec2 uTexel;
  uniform float uRadius;
  varying vec2 vUv;
  void main() {
    vec2 o = uTexel * uRadius;
    vec3 c = texture(uSrc, vUv).rgb * 4.0;
    c += (texture(uSrc, vUv + vec2(-o.x, 0.0)).rgb + texture(uSrc, vUv + vec2(o.x, 0.0)).rgb + texture(uSrc, vUv + vec2(0.0, -o.y)).rgb + texture(uSrc, vUv + vec2(0.0, o.y)).rgb) * 2.0;
    c += texture(uSrc, vUv + vec2(-o.x, -o.y)).rgb + texture(uSrc, vUv + vec2(o.x, -o.y)).rgb + texture(uSrc, vUv + vec2(-o.x, o.y)).rgb + texture(uSrc, vUv + vec2(o.x, o.y)).rgb;
    gl_FragColor = vec4(c / 16.0, 1.0);
  }
`;

const FINAL_FRAG = /* glsl */ `
  uniform sampler2D uHdr;
  uniform sampler2D uBloom;
  uniform sampler2D uMist;
  uniform float uMistOn;
  // under water (rivers): the camera near or below the water; its level here, how the water takes the light per metre
  // and what it scatters back; the depth, to know how much water each pixel is seen through
  uniform float uUnder;
  uniform float uWaterY;
  uniform vec3 uFogAbsorb;
  uniform vec3 uFogCol;
  // (where another river's water is mixed in: each water's own fog, blended by its share, as the surface blends their
  // looks: their absorption averaged, a third of clear water turned a muddy river clear and green)
  uniform vec3 uFogAbsA, uFogColA, uFogAbsB, uFogColB;
  uniform float uFogMix;
  uniform sampler2D uDepth;
  uniform mat4 uInvViewProj;
  uniform vec3 uCamPos;
  uniform float uTimeU;
  uniform sampler2D uCaustU;
  uniform vec3 uSunDirU;
  uniform vec3 uSunColU;
  uniform float uShafts;
  // (the caustic texture's tiling: cycles a metre; and whether it holds two depths, R and G, to sample between)
  uniform vec2 uCaustScale;
  // (the camera in the earth: what no surface covers is the earth too, not the sky under the world)
  uniform float uEarth;
  vec3 worldAt(vec2 uv, float z) { vec4 p = uInvViewProj * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  uniform float uBloomOn;
  uniform float uBloomK;
  uniform float uExposure;
  varying vec2 vUv;
  // Khronos PBR Neutral: keeps hues (AgX turned the sky teal), rolls highlights off to white
  vec3 neutral(vec3 c) {
    float x = min(c.r, min(c.g, c.b));
    float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
    c -= off;
    float peak = max(c.r, max(c.g, c.b));
    if (peak < 0.76) return c;
    float d = 0.24, np = 1.0 - d * d / (peak + d - 0.76);
    c *= np / peak;
    float g = 1.0 - 1.0 / (0.15 * (peak - np) + 1.0);
    return mix(c, vec3(np), g);
  }
  vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  void main() {
    vec2 uv = vUv;
    float sub = 0.0, line = 0.0;
    vec3 np = vec3(0.0);
    if (uUnder > 0.5) {
      // which pixels see from under the water: the near plane's point here against the water's (waving) level
      np = worldAt(vUv, 0.0);
      float wy = uWaterY + 0.025 * sin(np.x * 2.3 + uTimeU * 1.7) + 0.02 * sin(np.z * 3.1 - uTimeU * 2.1);
      sub = smoothstep(wy + 0.003, wy - 0.003, np.y);
      line = 1.0 - smoothstep(0.0, 0.012, abs(np.y - wy));
      // (the water bends what is seen through it, a slow wobble)
      uv += sub * 0.0035 * vec2(sin(vUv.y * 40.0 + uTimeU * 2.3), cos(vUv.x * 33.0 + uTimeU * 1.9));
    }
    vec3 c = texture(uHdr, uv).rgb;
    if (uEarth > 0.5 && texture(uDepth, uv).r >= 0.9999) c = vec3(0.03, 0.024, 0.018);
    if (uBloomOn > 0.5) c += texture(uBloom, uv).rgb * uBloomK;
    // the half-resolution mist over it (premultiplied)
    if (uMistOn > 0.5) { vec4 m = texture(uMist, uv); c = c * (1.0 - m.a) * (1.0 - sub) + m.rgb * (1.0 - sub) + c * sub; }
    if (sub > 0.0) {
      // the water between the eye and what it sees: to the surface at most (above it, the world through the window)
      float z = texture(uDepth, uv).r;
      vec3 wp = worldAt(uv, z), rd = wp - uCamPos;
      float dist = z >= 0.9999 ? 400.0 : length(rd);
      rd = normalize(rd);
      float toSurf = rd.y > 1e-4 ? (uWaterY - uCamPos.y) / rd.y : 1e5;
      float d = min(dist, max(toSurf, 0.0));
      // (deeper is darker: the light left by the time it reaches there)
      float depthHere = max(uWaterY - uCamPos.y, 0.0);
      vec3 sr = normalize(refract(-uSunDirU, vec3(0.0, 1.0, 0.0), 0.75));
      // (the water sends the sun's light on mostly the way it was going: looking toward the sun the haze is brighter)
      float mu = dot(rd, -sr), g = 0.6, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
      float ph = mix(1.0, 0.8 + 0.2 * hg, step(0.0, uSunDirU.y));
      vec3 TA = exp(-uFogAbsA * d), TB = exp(-uFogAbsB * d);
      vec3 under = mix(c * TA + uFogColA * exp(-uFogAbsA * depthHere * 0.5) * ph * (1.0 - TA), c * TB + uFogColB * exp(-uFogAbsB * depthHere * 0.5) * ph * (1.0 - TB), uFogMix);
      // shafts of sun from the surface: through the water between the eye and what it sees, the light the ripples
      // focus (the caustics, as the bed gets them, blurred) where each point lies under them, the sun's own light as
      // the water has filtered it on its way down there and then on to the eye, seen most looking toward the sun
      if (uShafts > 0.0 && uSunDirU.y > 0.0) {
        float down = max(-sr.y, 0.25), reach = min(d, 16.0);
        vec3 acc = vec3(0.0);
        float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        for (int k = 0; k < 8; k++) {
          float t = (float(k) + jit) / 8.0 * reach;
          vec3 p = uCamPos + rd * t;
          float dp = max(uWaterY - p.y, 0.0);
          vec2 qs = p.xz - sr.xz * (dp / down);
          vec2 cs = textureLod(uCaustU, qs * uCaustScale.x, 2.5).rg;
          float I = uCaustScale.y > 0.5 ? mix(cs.r, cs.g, smoothstep(0.3, 1.1, dp)) : cs.r * cs.r * 2.0;
          acc += max(I - 0.9, 0.0) * smoothstep(0.0, 0.25, dp) * exp(-uFogAbsorb * (dp / down + t));
        }
        under += uSunColU * acc * (reach / 8.0) * 0.012 * (0.4 + hg) * uShafts;
      }
      c = mix(c, under, sub);
    }
    // the waterline where the camera is half in: a dark thin edge of water on the lens
    if (uUnder > 0.5) c = mix(c, c * 0.35 + uFogCol * 0.4, line * 0.85);
    c = neutral(c * uExposure);
    c = srgb(clamp(c, 0.0, 1.0));
    // FXAA reads the luma from alpha
    gl_FragColor = vec4(c, dot(c, vec3(0.299, 0.587, 0.114)));
  }
`;

export class Post {
  readonly scene: THREE.WebGLRenderTarget;
  readonly refrA: THREE.WebGLRenderTarget;
  /** the mist at half resolution (when the preset draws it so) */
  readonly mist: THREE.WebGLRenderTarget | null;
  readonly mistRes = { value: new THREE.Vector2(1, 1) };
  private readonly ldr: THREE.WebGLRenderTarget;
  private readonly bloom: THREE.WebGLRenderTarget[] = [];
  private readonly quad: THREE.Mesh;
  /** the bloom's levels: the quality's less one, from a quarter of the frame's size */
  private readonly chain: number;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly copy: THREE.ShaderMaterial;
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;
  private readonly final: THREE.ShaderMaterial;
  private readonly fxaa: THREE.ShaderMaterial;
  /** the scene target's size in pixels (the shaders' uRes) */
  readonly res = { value: new THREE.Vector2(1, 1) };
  readonly refrATex = { value: null as THREE.Texture | null };
  /** the last frame as it was drawn (half size), and the view it was drawn from: what a river's water mirrors is
   *  looked up here, so it mirrors the falls, the spray and other water too, which the frame's copy (taken before any
   *  water is drawn) has none of. Kept only when a page asks (`keep`) */
  private prev: THREE.WebGLRenderTarget | null = null;
  readonly prevTex = { value: null as THREE.Texture | null };
  readonly prevViewProj = { value: new THREE.Matrix4() };
  private readonly keepMat: THREE.ShaderMaterial;
  exposure = 1;
  bloomK = 0.06;
  /** under water: set by the page a frame (uUnder 0 costs nothing) */
  readonly under = {
    uUnder: { value: 0 }, uWaterY: { value: 0 }, uFogAbsorb: { value: new THREE.Vector3(0.4, 0.09, 0.12) }, uFogCol: { value: new THREE.Color(0.02, 0.06, 0.05) },
    uFogAbsA: { value: new THREE.Vector3(0.4, 0.09, 0.12) }, uFogColA: { value: new THREE.Color(0.02, 0.06, 0.05) }, uFogAbsB: { value: new THREE.Vector3(0.4, 0.09, 0.12) }, uFogColB: { value: new THREE.Color(0.02, 0.06, 0.05) }, uFogMix: { value: 0 },
    uDepth: { value: null as THREE.Texture | null }, uInvViewProj: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
    uTimeU: { value: 0 }, uCaustU: { value: null as THREE.Texture | null }, uSunDirU: { value: new THREE.Vector3(0, 1, 0) }, uSunColU: { value: new THREE.Color() }, uShafts: { value: 1 }, uCaustScale: { value: new THREE.Vector2(0.18, 0) }, uEarth: { value: 0 },
  };
  /** the mist target holds this frame's mist (else the final pass leaves it out) */
  mistDrawn = false;

  /** the mist's target: the frame's size over this each way (2 or 4) */
  private readonly mistDiv: number;

  constructor(private readonly renderer: THREE.WebGLRenderer, private levels: number, mistHalf = false, mistQuarter = false) {
    this.mistDiv = mistQuarter ? 4 : 2;
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.scene = new THREE.WebGLRenderTarget(1, 1, { ...hdr, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.scene.texture.name = 'scene-hdr';
    this.refrA = new THREE.WebGLRenderTarget(1, 1, { ...hdr, depthBuffer: false });
    this.ldr = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.mist = mistHalf ? new THREE.WebGLRenderTarget(1, 1, { ...hdr, depthBuffer: false }) : null;
    // (the chain from a quarter of the frame's size, a level fewer: its widest glow as wide as before; its finest at
    // half size was the most of the bloom, 0.45 ms of an empty frame at 2.5 MP, and the glints' glow is soft anyway)
    this.chain = levels > 0 ? Math.max(1, levels - 1) : 0;
    for (let i = 0; i < this.chain; i++) this.bloom.push(new THREE.WebGLRenderTarget(1, 1, { ...hdr, depthBuffer: false }));
    this.refrATex.value = this.refrA.texture;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    const mat = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
    this.copy = mat(COPY_FRAG, { uColor: { value: this.scene.texture }, uDepth: { value: this.scene.depthTexture }, uNear: { value: 0.1 }, uFar: { value: 1000 } });
    this.keepMat = mat('uniform sampler2D uColor; varying vec2 vUv; void main() { gl_FragColor = vec4(texture(uColor, vUv).rgb, 1.0); }', { uColor: { value: this.scene.texture } });
    this.down = mat(DOWN_FRAG, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uThreshold: { value: 1.2 } });
    this.up = mat(UP_FRAG, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1 } });
    this.up.blending = THREE.AdditiveBlending;
    this.up.transparent = true;
    this.final = mat(FINAL_FRAG, { uHdr: { value: this.scene.texture }, uBloom: { value: this.bloom[0]?.texture ?? null }, uBloomOn: { value: levels > 0 ? 1 : 0 }, uBloomK: { value: 0.06 }, uExposure: { value: 1 }, uMist: { value: this.mist?.texture ?? null }, uMistOn: { value: this.mist ? 1 : 0 }, ...this.under });
    this.under.uDepth.value = this.scene.depthTexture;
    // (the canvas must end opaque: FXAA would pass the luma it keeps in alpha through to the page). Its luma is the
    // final pass's, kept in alpha; and only the four nearest are read before it knows whether the pixel is on an edge
    // at all (most are not): three's read all eight round it first, 0.3 to 0.4 ms of a frame at 2.5 MP
    let fxaaFrag = FXAAShader.fragmentShader.replace('gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );', 'gl_FragColor = vec4( ApplyFXAA( tDiffuse, resolution.xy, vUv ).rgb, 1.0 );');
    const lumaWas = fxaaFrag;
    fxaaFrag = fxaaFrag.replace(/return dot\( Sample\( tex2D, uv \)\.rgb, vec3\( 0\.3, 0\.59, 0\.11 \) \);/, 'return Sample( tex2D, uv ).a;');
    const early = fxaaFrag.replace(/LuminanceData luminance = SampleLuminanceNeighborhood\( tex2D, texSize, uv \);\s*if \( ShouldSkipPixel\( luminance \) \) \{\s*return Sample\( tex2D, uv \);\s*\}/, `vec4 centre = Sample( tex2D, uv );
      LuminanceData luminance;
      luminance.m = centre.a;
      luminance.n = SampleLuminance( tex2D, texSize, uv, 0.0, 1.0 );
      luminance.e = SampleLuminance( tex2D, texSize, uv, 1.0, 0.0 );
      luminance.s = SampleLuminance( tex2D, texSize, uv, 0.0, -1.0 );
      luminance.w = SampleLuminance( tex2D, texSize, uv, -1.0, 0.0 );
      luminance.highest = max( max( max( max( luminance.n, luminance.e ), luminance.s ), luminance.w ), luminance.m );
      luminance.lowest = min( min( min( min( luminance.n, luminance.e ), luminance.s ), luminance.w ), luminance.m );
      luminance.contrast = luminance.highest - luminance.lowest;
      if ( ShouldSkipPixel( luminance ) ) return centre;
      luminance.ne = SampleLuminance( tex2D, texSize, uv, 1.0, 1.0 );
      luminance.nw = SampleLuminance( tex2D, texSize, uv, -1.0, 1.0 );
      luminance.se = SampleLuminance( tex2D, texSize, uv, 1.0, -1.0 );
      luminance.sw = SampleLuminance( tex2D, texSize, uv, -1.0, -1.0 );`);
    // (three's shader as it was if it has changed under us: correct, only slower)
    fxaaFrag = early !== fxaaFrag && fxaaFrag !== lumaWas ? early : lumaWas;
    this.fxaa = new THREE.ShaderMaterial({ fragmentShader: fxaaFrag, vertexShader: FULL_VERT, uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), depthTest: false, depthWrite: false });
    this.fxaa.uniforms.tDiffuse.value = this.ldr.texture;
  }

  setSize(w: number, h: number): void {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (this.res.value.x === w && this.res.value.y === h) return;
    this.res.value.set(w, h);
    this.scene.setSize(w, h);
    this.ldr.setSize(w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), mw = Math.max(1, Math.round(w / this.mistDiv)), mh = Math.max(1, Math.round(h / this.mistDiv));
    this.refrA.setSize(hw, hh);
    this.mist?.setSize(mw, mh);
    this.prev?.setSize(hw, hh);
    if (this.mist) this.mistRes.value.set(mw, mh); else this.mistRes.value.set(w, h);
    this.bloom.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))));
    this.fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
  }

  get bytes(): number {
    const { x: w, y: h } = this.res.value;
    let b = w * h * (8 + 4 + 4) + (w >> 1) * (h >> 1) * (8 + (this.prev ? 8 : 0)) + (this.mist ? Math.round(w / this.mistDiv) * Math.round(h / this.mistDiv) * 8 : 0);
    this.bloom.forEach((_, i) => { b += (w >> (i + 2)) * (h >> (i + 2)) * 8; });
    return b;
  }

  private pass(m: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.cam);
  }

  /** a half-size copy of the scene so far, its view depth in alpha */
  copyTo(target: THREE.WebGLRenderTarget, camera: THREE.PerspectiveCamera): void {
    this.copy.uniforms.uNear.value = camera.near;
    this.copy.uniforms.uFar.value = camera.far;
    this.pass(this.copy, target);
    this.renderer.setRenderTarget(this.scene);
  }

  /** keep this frame (all that has been drawn into the scene so far) for the next one's water to mirror */
  keep(camera: THREE.PerspectiveCamera): void {
    if (!this.prev) {
      this.prev = new THREE.WebGLRenderTarget(Math.max(1, this.res.value.x >> 1), Math.max(1, this.res.value.y >> 1), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
      this.prevTex.value = this.prev.texture;
    }
    this.pass(this.keepMat, this.prev);
    this.prevViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }

  /** the mist's own target, cleared, for the mist to be drawn into (when it is drawn at half resolution) */
  beginMist(): void {
    if (!this.mist) return;
    this.renderer.setRenderTarget(this.mist);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, false, false);
  }

  /** bloom, tone mapping, FXAA to the screen */
  finish(): void {
    const r = this.renderer;
    if (this.chain > 0) {
      let src: THREE.Texture = this.scene.texture, sw = this.res.value.x, sh = this.res.value.y;
      for (let i = 0; i < this.chain; i++) {
        this.down.uniforms.uSrc.value = src;
        this.down.uniforms.uTexel.value.set(1 / sw, 1 / sh);
        this.down.uniforms.uFirst.value = i === 0 ? 1 : 0;
        this.pass(this.down, this.bloom[i]);
        src = this.bloom[i].texture; sw = this.bloom[i].width; sh = this.bloom[i].height;
      }
      for (let i = this.chain - 2; i >= 0; i--) {
        const s = this.bloom[i + 1];
        this.up.uniforms.uSrc.value = s.texture;
        this.up.uniforms.uTexel.value.set(1 / s.width, 1 / s.height);
        this.pass(this.up, this.bloom[i]);
      }
    }
    this.final.uniforms.uExposure.value = this.exposure;
    this.final.uniforms.uMistOn.value = this.mist && this.mistDrawn ? 1 : 0;
    this.final.uniforms.uBloomK.value = this.bloomK / Math.max(1, this.levels * 0.5);
    this.pass(this.final, this.ldr);
    this.pass(this.fxaa, null);
    void r;
  }
}
