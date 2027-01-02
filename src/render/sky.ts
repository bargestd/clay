// M0 sky and lighting, ported from the reference viewer (gradient dome, sun glow, hemisphere + sun light, distance
// fog, PMREM environment). M2 replaces it with the takram physically based sky / aerial perspective A/B.
import * as THREE from 'three';
import type { SharedUniforms } from './materials';

const DAY = { top: 0x5f8fc4, horizon: 0xd9dfdf, fog: 0xc9d3d6, hemiSky: 0xdce8f4, hemiGround: 0x8d6d52, hemi: 0.95, sun: 2.5, exposure: 1.0 };
const NIGHT = { top: 0x050914, horizon: 0x1b2333, fog: 0x121a28, hemiSky: 0x2a3550, hemiGround: 0x120e0c, hemi: 0.22, sun: 0.0, exposure: 1.15 };
/** the sun's own colour, high in a clear sky */
const SUN_COLOUR = 0xfff0d8;
/** the sun the day look was tuned under (Airport City, 8 Oct 2026), about 38° up */
const TUNED_SUN = new THREE.Vector3(-0.45, 0.62, 0.64).normalize();

// The sun's light through the air at its height (Kobina, 10 Dec 2026: it should go down as the sun goes lower, not
// only once it is night). Air mass by Kasten and Young (1989); optical depths at sea level for red, green and blue:
// Rayleigh scattering (0.05, 0.10, 0.21) and a light coastal haze (0.12 at 550 nm, Angstrom exponent 1.3). Taken
// relative to the tuned sun and held at most its brightness, so a higher sun keeps the tuned look and a lower one dims
// and reddens: 0.92 of it at 30°, 0.76 at 20°, 0.43 at 10°, 0.17 at 5°, 0.03 at 2°.
const TAU = [0.147, 0.217, 0.37];
function airMass(elDeg: number): number {
  const h = Math.max(elDeg, 0);
  return 1 / (Math.sin(THREE.MathUtils.degToRad(h)) + 0.50572 * Math.pow(h + 6.07995, -1.6364));
}
const elOf = (d: THREE.Vector3) => THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(d.y / d.length(), -1, 1)));
const TUNED_M = airMass(elOf(TUNED_SUN));

export interface SkyGives { sun?: number; sunColour?: THREE.Color; sky?: THREE.Color; ground?: THREE.Color; hemi?: number; haze?: THREE.Color }

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  /** the sun's and the fill's light as the hour has them, before any cloud (Low and Medium: a rain cloud takes from these each frame,
   *  Weather.overcastLight) */
  readonly lit: [number, number] = [0, 0];
  /** the look's exposure without the lighting chain (which has its own) */
  exposure = 1;
  readonly sun = new THREE.DirectionalLight(SUN_COLOUR, 2.5);
  /** the sky's share of its daytime fill at the sun's height now (1 at night, where the night palette is the fill):
   *  the hemisphere light and, where no volumetric sky colours it, the dome the environment is made from. The lighting
   *  chain multiplies its own hemisphere fill by it. */
  fill = 1;
  private readonly tint = new THREE.Color();
  readonly fog = new THREE.Fog(DAY.fog, 900, 2400);
  night = false;
  private readonly uni = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
    uSunDir: { value: TUNED_SUN.clone() }, uNight: { value: 0 },
  };
  private readonly pmrem: THREE.PMREMGenerator;
  /** the sky alone, as the environment sees it (the water features' probe draws it too: src/render/fountain) */
  readonly envScene = new THREE.Scene();
  private envRT: THREE.WebGLRenderTarget | null = null;
  /** colours from the volumetric sky (linear) instead of the day or night palette: the dome's, and the distance haze's */
  private override: { dome: { top: THREE.Color; horizon: THREE.Color } | null; haze: THREE.Color } | null = null;

  /** the light a sky of a project's own gives (src/systems/sky), in place of the palette's where it says: colours linear; `sun` 1 as strong as ours at its height, `hemi` 1 as our
   *  sky's own fill by day; none: ours */
  private theirs: SkyGives | null = null;
  setTheirs(g: SkyGives | null): void { this.theirs = g; this.set(this.night); }
  /** our own sky in what is lit and mirrored (another's stands in `envScene` in its place) */
  readonly envSky: THREE.Mesh;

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
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(70000, 32, 16), mat); this.mesh.name = 'sky';
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.sun.position.copy(this.uni.uSunDir.value);
    scene.add(this.mesh, this.hemi, this.sun);
    scene.fog = this.fog;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const envSky = this.envSky = this.mesh.clone();
    envSky.scale.setScalar(0.001);
    this.envScene.add(envSky);
    this.set(false);
  }

  set(night: boolean): void {
    const P = night ? NIGHT : DAY;
    this.night = night;
    this.shared.uNight.value = night ? 1 : 0;
    // by day the sun's light through the air at its height (TAU), and the sky's fill: a quarter of the day's at the
    // switch to night (4° below the horizon), all of it from 25° up
    let k = 1;
    this.tint.setRGB(1, 1, 1);
    this.fill = 1;
    if (!night) {
      const el = elOf(this.uni.uSunDir.value), dm = airMass(el) - TUNED_M;
      this.tint.setRGB(Math.exp(-dm * TAU[0]), Math.exp(-dm * TAU[1]), Math.exp(-dm * TAU[2]));
      const lum = this.tint.r * 0.2126 + this.tint.g * 0.7152 + this.tint.b * 0.0722;
      this.tint.multiplyScalar(1 / lum);
      // (and gone as the disc sets: half a degree of it, lifted half a degree by refraction)
      k = Math.min(1, lum) * THREE.MathUtils.smoothstep(el, -0.8, 0.6);
      this.fill = 0.25 + 0.75 * THREE.MathUtils.smoothstep(el, -4, 25);
    }
    this.uni.uTop.value.set(P.top).multiplyScalar(this.fill); this.uni.uHorizon.value.set(P.horizon).multiplyScalar(this.fill);
    this.uni.uNight.value = this.shared.uNight.value;
    this.hemi.color.set(P.hemiSky); this.hemi.groundColor.set(P.hemiGround); this.hemi.intensity = this.lit[1] = P.hemi * this.fill;
    this.sun.color.set(SUN_COLOUR).multiply(this.tint);
    this.sun.intensity = this.lit[0] = P.sun * k;
    this.renderer.toneMappingExposure = this.exposure = P.exposure;
    this.fog.color.set(P.fog).multiplyScalar(this.fill);
    if (this.override) {
      const { dome, haze } = this.override;
      if (dome) { this.uni.uTop.value.copy(dome.top); this.uni.uHorizon.value.copy(dome.horizon); }
      this.fog.color.copy(haze);
    }
    const g = this.theirs;
    if (g) {
      if (g.haze) this.fog.color.copy(g.haze);
      if (g.sun !== undefined) this.sun.intensity = this.lit[0] = DAY.sun * g.sun;
      if (g.sunColour) this.sun.color.copy(g.sunColour);
      if (g.sky) this.hemi.color.copy(g.sky);
      if (g.ground) this.hemi.groundColor.copy(g.ground);
      if (g.hemi !== undefined) { this.fill = g.hemi; this.hemi.intensity = this.lit[1] = DAY.hemi * g.hemi; }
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
