// The sky and the light: the sun's path over Accra (5.6 N) on a day in November, three's physical sky with clouds, the
// sun's colour through the air it crosses, a night sky; and a reflection probe (a cube of the plaza round the
// fountains, mipmapped, and three's prefiltered copy of it for the stone's light) drawn only when the sun has moved.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

const LAT = (5.6 * Math.PI) / 180;
const SKY_SCALE = 0.42;
/** the sun's declination on 10 November */
const DECL = (-17.3 * Math.PI) / 180;

/** the direction to the sun (y up, -z north, +x east) at a local solar time in hours */
export function sunDirection(hours: number, out = new THREE.Vector3()): THREE.Vector3 {
  const H = ((hours - 12) * 15 * Math.PI) / 180;
  const el = Math.asin(Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DECL) * Math.cos(LAT)) + Math.PI;
  return out.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
}

export class SkyLight {
  readonly sky = new Sky();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0x9ec3ff, 0x5a5048, 0.15);
  readonly dir = new THREE.Vector3(0, 1, 0);
  /** what the custom shaders take: the sun's light, the sky's and the ground's, how much night */
  readonly sunCol = new THREE.Color();
  readonly skyCol = new THREE.Color();
  readonly groundCol = new THREE.Color();
  night = 0;
  exposure = 1;
  private readonly night_: THREE.Mesh;
  private readonly cube: THREE.WebGLCubeRenderTarget;
  private readonly cubeCam: THREE.CubeCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  readonly envCube: { value: THREE.Texture };
  private dirty = true;
  private lastHours = NaN;

  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, envRes: number, shadowRes: number, centre: THREE.Vector3, probe?: THREE.Vector3, shadowHalf = 80) {
    this.sky.scale.setScalar(4500);
    this.sky.name = 'sky';
    const u = this.sky.material.uniforms;
    u.turbidity.value = 3;
    u.rayleigh.value = 1.15;
    // three's sky is several times too bright against its sun: a clear sky is about a third as bright as white paper
    // in the sun. Scaled here, so the probe (and so the plaza's light from the sky) scales with it
    const scale = { value: SKY_SCALE };
    this.sky.material.onBeforeCompile = (sh) => {
      sh.uniforms.uSkyScale = scale;
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform float uSkyScale;\nvoid main() {')
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb *= uSkyScale * vec3(0.9, 0.93, 1.08);\n#include <tonemapping_fragment>');
    };
    this.sky.material.customProgramCacheKey = () => 'sky-scaled';
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    if (u.cloudCoverage) { u.cloudCoverage.value = 0.32; u.cloudDensity.value = 0.45; u.cloudSpeed.value = 0.000015; }
    scene.add(this.sky);
    // the night: a deep blue dome over the black of the physical sky, a moon's worth of light
    this.night_ = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
      uniforms: { uNight: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uNight; varying vec3 vD;
        float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        void main() {
          float up = max(vD.y, 0.0);
          vec3 c = mix(vec3(0.012, 0.018, 0.035), vec3(0.003, 0.005, 0.012), sqrt(up));
          // a few stars, fewer near the city's glow at the horizon
          vec3 q = floor(vD * 420.0);
          float s = step(0.9975, h(q)) * smoothstep(0.08, 0.35, up) * h(q + 3.1);
          gl_FragColor = vec4((c + s * 0.6) * uNight, 1.0);
        }`,
    }));
    this.night_.name = 'night-sky';
    this.night_.renderOrder = -1;
    this.night_.frustumCulled = false;
    scene.add(this.night_);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowRes, shadowRes);
    const sc = this.sun.shadow.camera;
    // (the whole plaza and the blocks round it: a smaller square showed its edge as a line across the paving)
    sc.left = -shadowHalf; sc.right = shadowHalf; sc.top = shadowHalf; sc.bottom = -shadowHalf; sc.near = 1; sc.far = 300;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.target.position.copy(centre);
    scene.add(this.sun, this.sun.target, this.hemi);
    this.cube = new THREE.WebGLCubeRenderTarget(envRes, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cubeCam = new THREE.CubeCamera(0.3, 3000, this.cube);
    this.cubeCam.position.copy(probe ?? new THREE.Vector3(centre.x, 1.6, centre.z));
    this.cubeCam.layers.set(0);
    scene.add(this.cubeCam);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envCube = { value: this.cube.texture };
  }

  /** the time of day (local solar hours); the light and the probe follow when it changes enough to see */
  setTime(hours: number): void {
    if (Math.abs(hours - this.lastHours) < 0.02) return;
    this.lastHours = hours;
    sunDirection(hours, this.dir);
    const el = this.dir.y;
    this.night = THREE.MathUtils.smoothstep(-el, 0.02, 0.16);
    const day = 1 - this.night;
    // the sun's colour through the air it crosses (a longer path near the horizon reddens it)
    const m = 1 / (Math.max(el, 0) + 0.15 * Math.pow(Math.max(0, (Math.asin(Math.max(-1, Math.min(1, el))) * 180) / Math.PI) + 3.885, -1.253));
    const tr = [Math.exp(-0.045 * m), Math.exp(-0.105 * m), Math.exp(-0.245 * m)];
    const k = 4.2 * THREE.MathUtils.smoothstep(el, -0.02, 0.06);
    this.sunCol.setRGB(tr[0] * k, tr[1] * k, tr[2] * k);
    this.sun.color.setRGB(tr[0], tr[1], tr[2]);
    this.sun.intensity = k;
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 150);
    this.sun.visible = k > 0.001;
    // the sky's light and the ground's
    const dusk = 1 - THREE.MathUtils.smoothstep(el, 0.05, 0.35);
    this.skyCol.setRGB(0.32 + 0.1 * dusk, 0.45, 0.68 - 0.1 * dusk).multiplyScalar(0.65 * (0.25 + 0.75 * day * (0.35 + 0.65 * Math.min(1, el * 3 + 0.3))));
    this.skyCol.lerp(new THREE.Color(0.012, 0.016, 0.03), this.night);
    this.groundCol.setRGB(0.32, 0.28, 0.24).multiplyScalar(0.05 + Math.max(0, el) * k * 0.3);
    this.hemi.intensity = 0.03 + 0.07 * day;
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.dir).multiplyScalar(400000);
    (this.night_.material as THREE.ShaderMaterial).uniforms.uNight.value = this.night;
    // the eye opens up at dusk and at night
    this.exposure = THREE.MathUtils.lerp(0.6, 3.2, this.night) * (1 + 0.5 * dusk * day);
    // (the probe and the shadow map only after the sun has moved about five minutes of its arc: running the day,
    // they would otherwise be redrawn several times a second)
    if (!(Math.abs(hours - this.probeHours) < 0.08)) { this.probeHours = hours; this.dirty = true; }
  }
  private probeHours = NaN;

  /** the probe and the shadow, when the light has moved: drawn here (not each frame) */
  refresh(scene: THREE.Scene, hide: THREE.Object3D[]): boolean {
    if (!this.dirty) return false;
    this.dirty = false;
    const was = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    const rt = this.renderer.getRenderTarget();
    this.cubeCam.update(this.renderer, scene);
    for (let i = 0; i < hide.length; i++) hide[i].visible = was[i];
    this.envRT?.dispose();
    this.envRT = this.pmrem.fromCubemap(this.cube.texture);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 1;
    this.renderer.setRenderTarget(rt);
    this.shadowDirty = true;
    return true;
  }

  /** the shadow map wants drawing again: the caller sets three's flag just before the plaza's render (any render
   *  call takes the flag, even one of a full-screen pass with no lights, and would leave the map empty) */
  shadowDirty = true;

  get bytes(): number { const s = this.cube.width; return s * s * 6 * 8 * 1.34 + (this.envRT ? this.envRT.width * this.envRT.height * 8 : 0); }
}
