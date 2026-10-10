// Puts the sea's gpuocean frame (host.ts) into the game's HDR scene. The two renderers share a camera but no depth
// buffer, so the sea is laid over the scene per pixel: the ocean frame carries premultiplied linear radiance and, in
// alpha, how much water or foam covers the ground there; the scene's own depth says whether something of the city
// stands in front of the water. Runs after the ambient occlusion (the sea bed's must not show through) and before the
// grade, so the sea takes the game's haze, exposure and tone mapping like everything else.
// (The inland water has no one level to test the depth against, and needs no pass: the terrain lays its frame on its
// own water pixels, see terrain.ts setWater.)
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
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(tColor, vUv);
    vec4 o = texture2D(tOcean, vec2(vUv.x, 1.0 - vUv.y));
    if (uDebug > 0.5) { gl_FragColor = vec4(uDebug > 1.5 ? vec3(o.a) : o.rgb * uGain, 1.0); return; }
    if (o.a < 0.004) { gl_FragColor = vec4(c.rgb, 1.0); return; }
    float z = texture2D(tDepth, vUv).r;
    vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec3 rel = (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;      // from the eye to the scene's surface
    float tScene = length(rel);
    vec3 dir = rel / tScene;
    // The water's own depth is not known here, but it lies within a wave's height of sea level: the scene is in front
    // of it where its surface comes before the ray's crossing of that level. Near the camera the level is raised to
    // the top of the swash, so the film gpuocean runs up the beach shows on the beach (the frame's alpha says where
    // the film is); far away it is sea level itself, which the land (never below 0.4 m) always clears.
    float tSea = dir.y < -1e-5 ? uCamPos.y / -dir.y : 1e9;
    float lift = uSwash * (1.0 - smoothstep(600.0, 2200.0, tSea));
    float tWater = dir.y < -1e-5 ? max(uCamPos.y - lift, 0.0) / -dir.y : 1e9;
    if (z < 1.0 && tScene < tWater) { gl_FragColor = vec4(c.rgb, 1.0); return; }
    // the game's haze over the water, as on the terrain (materials.ts HAZE_FOG)
    float hz = clamp(1.0 - exp(-pow(min(tSea, 90000.0) / uHaze, 1.3)), 0.0, 0.9);
    vec3 w = mix(o.rgb * uGain, uFogColor * o.a, hz);
    gl_FragColor = vec4(c.rgb * (1.0 - o.a) + w, 1.0);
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
