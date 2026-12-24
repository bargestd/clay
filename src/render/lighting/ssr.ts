// Screen-space reflections on the authored glass (Ultra; PLAN §4 later task 1, ARCHITECTURE §8.5). The glass writes
// a marker and its reflectivity into the alpha of the HDR scene buffer (everything else writes 1), the only free
// channel without a second render target. For glass pixels the pass marches the reflected view ray across the depth
// buffer (normals from the depth's screen derivatives: the panes are flat), refines the hit, and blends the reflected
// scene in by Fresnel and confidence (screen edge, ray length, rays towards the camera). Where the ray leaves the screen
// the probe's reflection already in the glass stays.
import * as THREE from 'three';
import { Pass } from 'postprocessing';

/** glass alpha: 0.25 + 0.5 x reflectivity; opaque surfaces write 1 */
export const GLASS_ALPHA_GLSL = /* glsl */ `gl_FragColor.a = 0.25 + 0.5 * clamp(vCol.a, 0.0, 1.0);`;

const FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform mat4 uProj;
  uniform mat4 uProjInv;
  uniform vec2 uRes;
  uniform float uMaxDist;
  uniform float uIntensity;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv, float z) {
    vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    return v.xyz / v.w;
  }
  void main() {
    vec4 c = texture2D(tColor, vUv);
    float z = texture2D(tDepth, vUv).r;
    vec3 P = viewPos(vUv, z);
    vec3 N = normalize(cross(dFdx(P), dFdy(P)));          // (derivatives before any branch)
    // (and the inland water's mark, below 0.2, kept for the sea's composite pass after the AO: render/terrain.ts WATER_MARK)
    // (and the ground's, near 1: GROUND_MARK there)
    if (c.a > 0.8 || c.a < 0.2) { gl_FragColor = vec4(c.rgb, (c.a < 0.2 && c.a > 0.05) || (c.a > 0.86 && c.a < 0.985) ? c.a : 1.0); return; }
    float refl = (c.a - 0.25) * 2.0;
    if (dot(N, P) > 0.0) N = -N;
    vec3 V = normalize(P);
    vec3 R = reflect(V, N);
    float cosv = clamp(dot(-V, N), 0.0, 1.0);
    // coated glass: F0 from the reflectivity as the glass shader does (tint left out)
    float F0 = mix(0.045, 0.35, refl);
    float F = F0 + (1.0 - F0) * pow(1.0 - cosv, 5.0);
    if (R.z > 0.2) { gl_FragColor = vec4(c.rgb, 1.0); return; }      // towards the camera: nothing on screen to see
    // march in view space with growing steps, jittered per pixel
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float t = 0.4 + ign * 0.6, dt = 0.6, hit = 0.0;
    vec2 huv = vUv;
    vec3 Q = P;
    for (int i = 0; i < 40; i++) {
      Q = P + R * t;
      if (Q.z > -0.1) break;
      vec4 s = uProj * vec4(Q, 1.0);
      vec2 uv = s.xy / s.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
      float sz = viewPos(uv, texture2D(tDepth, uv).r).z;
      float dz = sz - Q.z;                                  // > 0: the scene is in front of the ray point
      if (dz > 0.0 && dz < max(dt * 1.5, 0.6)) {
        // refine between the last two points
        float a = t - dt, b = t;
        for (int j = 0; j < 5; j++) {
          float m = 0.5 * (a + b);
          vec3 M = P + R * m;
          vec4 ms = uProj * vec4(M, 1.0);
          vec2 muv = ms.xy / ms.w * 0.5 + 0.5;
          if (viewPos(muv, texture2D(tDepth, muv).r).z - M.z > 0.0) b = m; else a = m;
          huv = muv;
        }
        hit = 1.0;
        break;
      }
      t += dt;
      dt *= 1.12;
      if (t > uMaxDist) break;
    }
    if (hit < 0.5) { gl_FragColor = vec4(c.rgb, 1.0); return; }
    vec2 e = smoothstep(0.0, 0.08, huv) * smoothstep(0.0, 0.08, 1.0 - huv);
    float conf = e.x * e.y * (1.0 - smoothstep(uMaxDist * 0.6, uMaxDist, t)) * (1.0 - smoothstep(-0.2, 0.2, R.z));
    vec3 h = texture2D(tColor, huv).rgb;
    gl_FragColor = vec4(mix(c.rgb, h, clamp(F * conf * uIntensity, 0.0, 1.0)), 1.0);
  }`;

export class SSRPass extends Pass {
  private readonly material: THREE.ShaderMaterial;

  constructor(private readonly viewCamera: THREE.PerspectiveCamera) {
    super('SSRPass');
    this.needsDepthTexture = true;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() },
        uRes: { value: new THREE.Vector2(1, 1) }, uMaxDist: { value: 250 }, uIntensity: { value: 1 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: FRAG, depthTest: false, depthWrite: false,
    });
    this.fullscreenMaterial = this.material;
  }

  /** blend strength (0 keeps the probe's reflection; the pass still resets the glass marker in alpha) */
  get intensity(): number { return this.material.uniforms.uIntensity.value; }
  set intensity(v: number) { this.material.uniforms.uIntensity.value = v; }

  override setDepthTexture(t: THREE.Texture): void { this.material.uniforms.tDepth.value = t; }
  override setSize(w: number, h: number): void { this.material.uniforms.uRes.value.set(w, h); }

  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget, outputBuffer: THREE.WebGLRenderTarget): void {
    const u = this.material.uniforms;
    u.tColor.value = inputBuffer.texture;
    u.uProj.value.copy(this.viewCamera.projectionMatrix);
    u.uProjInv.value.copy(this.viewCamera.projectionMatrixInverse);
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(this.scene, this.camera);
  }
}
