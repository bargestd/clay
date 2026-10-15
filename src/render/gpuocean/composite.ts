// Puts the sea's gpuocean frame (host.ts) into the game's HDR scene. The two renderers share a camera but no depth
// buffer, so the sea is laid over the scene per pixel: the ocean frame carries premultiplied linear radiance and, in
// alpha, how much water or foam covers the ground there; the scene's own depth says whether something of the city
// stands in front of the water. Runs after the ambient occlusion (the sea bed's must not show through) and before the
// grade, so the sea takes the game's haze, exposure and tone mapping like everything else.
// (The inland water has no one level to test the depth against, and needs no pass: the terrain lays its frame on its
// own water pixels, see terrain.ts setWater.)
// With the camera under the sea (it may go there since 15 Oct 2026), the view from inside the water is made here too,
// as gpuocean's own sky pass and murk made it (its atmosphere.wgsl waterSigma, waterHue, waterFogAlong, underwaterAt,
// the host passing the numbers): every ray that runs in the water, to the bed, to anything under the surface or up to
// the surface's underside (gpuocean's frame there), loses its light to the water's extinction and takes the murk's
// colour along its length; the waterline splits the view by the port's radius (lensR) as gpuocean's does.
import * as THREE from 'three';
import { Pass } from 'postprocessing';

const FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tOcean;
  uniform mat4 uProjInv;
  uniform mat4 uCamWorld;
  uniform vec3 uCamPos;
  uniform float uGain;
  uniform float uSwash;
  uniform float uHaze;
  uniform vec3 uFogColor;
  uniform float uDebug;
  /** under the water: x how far the camera is under the surface (m, + under), y the port's radius (lensR) */
  uniform vec2 uSub;
  /** the water's extinction along a ray (1/m, rgb), and the murk's colour at the camera's depth (scene radiance) */
  uniform vec3 uSigma;
  uniform vec3 uMurk;
  varying vec2 vUv;
  /** a ray in the water: its light dimmed over its length and the murk's colour taken on (gpuocean waterFogAlong) */
  vec3 inWater(vec3 base, vec3 dir, float t) {
    vec3 ext = exp(-uSigma * t);
    return base * ext + uMurk * mix(0.55, 1.4, clamp(dir.y * 0.5 + 0.5, 0.0, 1.0)) * (1.0 - ext);
  }
  void main() {
    vec4 c = texture2D(tColor, vUv);
    vec4 o = texture2D(tOcean, vec2(vUv.x, 1.0 - vUv.y));
    if (uDebug > 0.5) { gl_FragColor = vec4(uDebug > 1.5 ? vec3(o.a) : o.rgb * uGain, 1.0); return; }
    // (above the water, where the frame has no water: the scene as it is, before any depth is read)
    bool sub = uSub.x > -uSub.y;
    if (!sub && o.a < 0.004) { gl_FragColor = vec4(c.rgb, 1.0); return; }
    float z = texture2D(tDepth, vUv).r;
    vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec3 rel = (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;      // from the eye to the scene's surface
    float tScene = length(rel);
    vec3 dir = rel / tScene;
    // under the water (gpuocean underwaterAt: by the port's radius, the waterline splits the view near the surface)
    float thr = uSub.x / max(uSub.y, 1e-3), band = 0.035 + 0.5 * clamp(uSub.y, 0.0, 1.0);
    float uw = sub ? smoothstep(thr + band, thr - band, dir.y) : 0.0;
    if (uw > 0.999) {
      // the ray leaves the water at the surface if it rises to it; before that, what it meets is under the water
      float tSurf = dir.y > 1e-4 ? uSub.x / dir.y : 1e9;
      bool scene = z < 1.0 && tScene < tSurf;
      vec3 base = scene ? c.rgb : c.rgb * (1.0 - o.a) + o.rgb * uGain;
      gl_FragColor = vec4(inWater(base, dir, scene ? tScene : min(tSurf, 4000.0)), 1.0);
      return;
    }
    vec3 under = c.rgb;
    if (uw > 0.001) under = inWater(z < 1.0 ? c.rgb : c.rgb * (1.0 - o.a) + o.rgb * uGain, dir, z < 1.0 ? tScene : 60.0);
    if (o.a < 0.004) { gl_FragColor = vec4(mix(c.rgb, under, uw), 1.0); return; }
    // The water's own depth is not known here, but it lies within a wave's height of sea level: the scene is in front
    // of it where its surface comes before the ray's crossing of that level. Near the camera the level is raised to
    // the top of the swash, so the film gpuocean runs up the beach shows on the beach (the frame's alpha says where
    // the film is); far away it is sea level itself, which the land (never below 0.4 m) always clears.
    float tSea = dir.y < -1e-5 ? uCamPos.y / -dir.y : 1e9;
    float lift = uSwash * (1.0 - smoothstep(600.0, 2200.0, tSea));
    float tWater = dir.y < -1e-5 ? max(uCamPos.y - lift, 0.0) / -dir.y : 1e9;
    if (z < 1.0 && tScene < tWater) { gl_FragColor = vec4(mix(c.rgb, under, uw), 1.0); return; }
    // the game's haze over the water, as on the terrain (materials.ts HAZE_FOG)
    float hz = clamp(1.0 - exp(-pow(min(tSea, 90000.0) / uHaze, 1.3)), 0.0, 0.9);
    vec3 w = mix(o.rgb * uGain, uFogColor * o.a, hz);
    gl_FragColor = vec4(mix(c.rgb * (1.0 - o.a) + w, under, uw), 1.0);
  }`;

export class OceanCompositePass extends Pass {
  private readonly material: THREE.ShaderMaterial;

  /** `ocean()` returns this frame's ocean texture (it is replaced when the frame is resized) */
  constructor(private readonly viewCamera: THREE.PerspectiveCamera, private readonly ocean: () => THREE.Texture, private readonly fog: THREE.Fog,
    haze: { value: number }) {
    super('OceanCompositePass');
    this.needsDepthTexture = true;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, tOcean: { value: null }, uProjInv: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uGain: { value: 1 }, uSwash: { value: 0.7 },
        uHaze: haze, uFogColor: { value: new THREE.Color() }, uDebug: { value: 0 },
        uSub: { value: new THREE.Vector2(-1e9, 0.17) }, uSigma: { value: new THREE.Vector3() }, uMurk: { value: new THREE.Vector3() },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.fullscreenMaterial = this.material;
  }

  /** scene radiance per unit of gpuocean's (its picture was exposed by its own tonemap; the game's grade is another) */
  get gain(): number { return this.material.uniforms.uGain.value; }
  set gain(v: number) { this.material.uniforms.uGain.value = v; }

  /** height the film may reach above sea level near the camera (m) */
  set swash(v: number) { this.material.uniforms.uSwash.value = v; }

  /**
   * The view from under the sea, a frame: `camDepth` how far the camera is under the waves (m, + under; gpuocean's
   * host), `p` the sea's parameters (its under-water turbidity, fog, chlorophyll, waterline thickness), `sun` the sun's
   * level (0 night .. 1 high sun). gpuocean's waterSigma and waterHue (atmosphere.wgsl), with its WATER_SIGMA.
   */
  under(camDepth: number, p: { uwTurbidity: number; uwFog: number; chlorophyll: number; waterlineThickness: number }, sun: number): void {
    const u = this.material.uniforms, lens = 0.02 + p.waterlineThickness * 0.5;
    (u.uSub.value as THREE.Vector2).set(camDepth, lens);
    if (camDepth <= -lens) return;
    const t = Math.min(1, Math.max(0, p.uwTurbidity)), ch = p.chlorophyll, k = 1 + 3.5 * t;
    const sg = [(0.25 + 0.02 * ch) * k, (0.04 + 0.004 * ch) * k, (0.02 + 0.085 * ch) * k];
    (u.uSigma.value as THREE.Vector3).set(sg[0] * p.uwFog, sg[1] * p.uwFog, sg[2] * p.uwFog);
    const g = Math.min(1, Math.max(0, ch / 1.5)), hue = [0.09 + 0.08 * g, 0.34 + 0.04 * g, 0.46 - 0.27 * g].map((h, i) => h + ([0.34, 0.38, 0.32][i] - h) * 0.5 * t);
    // (the daylight left at the camera's depth, in gpuocean's radiance, made the scene's by the pass's gain)
    const d = Math.max(camDepth, 0), gain = u.uGain.value as number;
    (u.uMurk.value as THREE.Vector3).set(...(hue.map((h, i) => h * Math.exp(-sg[i] * d) * sun * gain) as [number, number, number]));
  }

  /** 0 off, 1 the ocean frame alone, 2 its coverage */
  set debug(v: number) { this.material.uniforms.uDebug.value = v; }

  override setDepthTexture(t: THREE.Texture): void { this.material.uniforms.tDepth.value = t; }

  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget, outputBuffer: THREE.WebGLRenderTarget): void {
    const u = this.material.uniforms;
    u.tColor.value = inputBuffer.texture;
    u.tOcean.value = this.ocean();
    u.uProjInv.value.copy(this.viewCamera.projectionMatrixInverse);
    u.uCamWorld.value.copy(this.viewCamera.matrixWorld);
    u.uCamPos.value.copy(this.viewCamera.position);
    u.uFogColor.value.copy(this.fog.color);
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(this.scene, this.camera);
  }
}
