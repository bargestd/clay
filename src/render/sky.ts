// M0 sky and lighting, ported from the reference viewer (gradient dome, sun glow, hemisphere + sun light, distance
// fog, PMREM environment). M2 replaces it with the takram physically based sky / aerial perspective A/B.
import * as THREE from 'three';
import type { SharedUniforms } from './materials';

const DAY = { top: 0x5f8fc4, horizon: 0xd9dfdf, fog: 0xc9d3d6, hemiSky: 0xdce8f4, hemiGround: 0x8d6d52, hemi: 0.95, sun: 2.5, exposure: 1.0 };
const NIGHT = { top: 0x050914, horizon: 0x1b2333, fog: 0x121a28, hemiSky: 0x2a3550, hemiGround: 0x120e0c, hemi: 0.22, sun: 0.0, exposure: 1.15 };

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  readonly sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
  readonly fog = new THREE.Fog(DAY.fog, 900, 2400);
  night = false;
  private readonly uni = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(-0.45, 0.62, 0.64).normalize() }, uNight: { value: 0 },
  };
  private readonly pmrem: THREE.PMREMGenerator;
  /** the sky alone, as the environment sees it (the water features' probe draws it too: src/render/fountain) */
  readonly envScene = new THREE.Scene();
  private envRT: THREE.WebGLRenderTarget | null = null;
  /** colours from the volumetric sky (linear) instead of the day or night palette: the dome's, and the distance haze's */
  private override: { dome: { top: THREE.Color; horizon: THREE.Color } | null; haze: THREE.Color } | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly shared: SharedUniforms) {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: /* glsl */ `uniform vec3 uTop, uHorizon, uSunDir; uniform float uNight; varying vec3 vDir;
        void main(){ float h = clamp(vDir.y, 0.0, 1.0);
          vec3 c = mix(uHorizon, uTop, pow(h, 0.55));
          float s = max(dot(normalize(vDir), uSunDir), 0.0);
          c += (1.0 - uNight) * (vec3(1.0, 0.85, 0.6) * pow(s, 220.0) * 2.0 + vec3(1.0, 0.8, 0.55) * pow(s, 8.0) * 0.18);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(70000, 32, 16), mat);
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.sun.position.copy(this.uni.uSunDir.value);
    scene.add(this.mesh, this.hemi, this.sun);
    scene.fog = this.fog;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const envSky = this.mesh.clone();
    envSky.scale.setScalar(0.001);
    this.envScene.add(envSky);
    this.set(false);
  }

  set(night: boolean): void {
    const P = night ? NIGHT : DAY;
    this.night = night;
    this.shared.uNight.value = night ? 1 : 0;
    this.uni.uTop.value.set(P.top); this.uni.uHorizon.value.set(P.horizon); this.uni.uNight.value = this.shared.uNight.value;
    this.hemi.color.set(P.hemiSky); this.hemi.groundColor.set(P.hemiGround); this.hemi.intensity = P.hemi;
    this.sun.intensity = P.sun;
    this.renderer.toneMappingExposure = P.exposure;
    this.fog.color.set(P.fog);
    if (this.override) {
      const { dome, haze } = this.override;
      if (dome) { this.uni.uTop.value.copy(dome.top); this.uni.uHorizon.value.copy(dome.horizon); }
      this.fog.color.copy(haze);
    }
    this.envRT?.dispose();
    this.envRT = this.pmrem.fromScene(this.envScene, 0.02);
    this.scene.environment = this.envRT.texture;
  }

  /** High and Ultra, where the volumetric sky is drawn instead of the dome: the distance haze takes that sky's horizon
   *  colour (linear, as rendered), and the dome, which the reflection probes and the environment still see, its
   *  colours high up and at the horizon (`dome` null keeps the palette's). `haze` null = the palette again. */
  setColours(haze: THREE.Color | null, dome: { top: THREE.Color; horizon: THREE.Color } | null = null): void {
    this.override = haze ? { haze: haze.clone(), dome: dome ? { top: dome.top.clone(), horizon: dome.horizon.clone() } : null } : null;
    this.set(this.night);
  }

  /** look-dev: move the sun (unit vector towards it); the dome's glow, the light and the environment follow */
  setSunDirection(d: THREE.Vector3): void {
    this.uni.uSunDir.value.copy(d).normalize();
    this.sun.position.copy(this.uni.uSunDir.value);
    this.set(this.night);
  }

  follow(camera: THREE.Camera): void {
    this.mesh.position.copy(camera.position);
  }
}
