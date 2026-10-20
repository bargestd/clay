// Reflection probes for the authored glass (PLAN §4 later task 1: "reflections of the city in the glass"). A cube
// capture of the city at a probe point, prefiltered with PMREM, becomes the glass material's environment map instead of
// the sky-only scene environment. Probe points sit on a grid (one per district-sized cell, `cell` m) at `height` m above
// the ground; when the camera enters another cell the probe there is captured, one cube face per frame (a face costs
// about one ordinary scene render at a fraction of the pixels), then prefiltered and swapped in. Small objects (props,
// street and facade detail, markings, cables) are on a layer the probe camera does not see.
import * as THREE from 'three';
import { setCityProbe } from '../surfaces';

/** layer of objects the main camera draws but the probes skip */
export const NO_PROBE_LAYER = 2;
/** the sky dome's extra layer: a probe face draws it alone first, then the city within `range` */
export const SKY_LAYER = 3;

export class ReflectionProbe {
  readonly cubeRT: THREE.WebGLCubeRenderTarget;
  readonly cubeCam: THREE.CubeCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  /** cell of the live probe, and of the capture in progress (face 0-5, -1 idle) */
  private liveKey = '';
  private nextKey = '';
  private face = -1;
  private readonly targets = new Set<THREE.MeshStandardMaterial>();
  cell = 400;
  height = 35;
  /** the city is drawn out to this distance in a probe face (farther it is haze over the sky colour anyway) */
  range = 3000;
  /** capture even with no target material: the procedural buildings' glass reads the capture through
   *  surfaces.ts CITY_PROBE (Quality.facadeGlass) and is not a target */
  always = false;
  /** last capture: ms spent per face render and on the prefilter */
  readonly timing = { faceMs: 0, pmremMs: 0, captures: 0 };

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, size = 256) {
    this.cubeRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cubeCam = new THREE.CubeCamera(1, 90000, this.cubeRT);      // the sky dome is 70 km out
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  /** materials that take the probe as their envMap (the authored glass) */
  addTarget(m: THREE.MeshStandardMaterial): void {
    if (this.targets.has(m)) return;
    this.targets.add(m);
    if (this.envRT) this.apply(m);
  }

  /** forces a new capture (day / night switch, sun moved) */
  invalidate(): void { this.liveKey = ''; this.face = -1; }

  /** after the frame's render: starts or continues a capture (`ground`: terrain height under the camera) */
  step(camera: THREE.Camera, ground: number): void {
    if (!this.targets.size && !this.always) return;
    const p = camera.position;
    const cx = Math.round(p.x / this.cell), cz = Math.round(p.z / this.cell);
    const key = `${cx},${cz}`;
    if (this.face < 0) {
      if (key === this.liveKey) return;
      this.nextKey = key;
      const x = cx * this.cell, z = cz * this.cell;
      this.cubeCam.position.set(x, ground + this.height, z);
      this.cubeCam.updateMatrixWorld(true);
      if (this.cubeCam.coordinateSystem !== this.renderer.coordinateSystem) {
        this.cubeCam.coordinateSystem = this.renderer.coordinateSystem;
        this.cubeCam.updateCoordinateSystem();
      }
      this.face = 0;
    }
    const r = this.renderer;
    const t0 = performance.now();
    const prevTarget = r.getRenderTarget(), prevFace = r.getActiveCubeFace(), prevLevel = r.getActiveMipmapLevel();
    const cam = this.cubeCam.children[this.face] as THREE.PerspectiveCamera;
    const autoClear = r.autoClear;
    r.setRenderTarget(this.cubeRT, this.face);
    r.autoClear = false;                                  // (the post chain keeps it off anyway)
    r.clear(true, true, true);
    // the sky dome alone with the full depth range, then the city within `range` over it (a fraction of the draws)
    cam.layers.set(SKY_LAYER); cam.far = 90000; cam.updateProjectionMatrix();
    r.render(this.scene, cam);
    r.clearDepth();
    cam.layers.set(0); cam.far = this.range; cam.updateProjectionMatrix();
    r.render(this.scene, cam);
    r.autoClear = autoClear;
    r.setRenderTarget(prevTarget, prevFace, prevLevel);
    this.timing.faceMs = performance.now() - t0;
    this.face++;
    if (this.face < 6) return;
    // all six faces done: prefilter and swap in
    const t1 = performance.now();
    this.envRT = this.pmrem.fromCubemap(this.cubeRT.texture, this.envRT ?? undefined);
    this.timing.pmremMs = performance.now() - t1;
    this.timing.captures++;
    for (const m of this.targets) this.apply(m);
    setCityProbe(this.envRT.texture);
    this.liveKey = this.nextKey;
    this.face = -1;
  }

  private apply(m: THREE.MeshStandardMaterial): void {
    if (m.envMap !== this.envRT!.texture) {
      m.envMap = this.envRT!.texture;
      // the glass shader's stand-in for the city below the horizon steps aside when a real capture is there
      m.defines = { ...(m.defines ?? {}), HERO_PROBE: '' };
      m.needsUpdate = true;
    }
  }

  get position(): THREE.Vector3 { return this.cubeCam.position; }

  dispose(): void {
    setCityProbe(null);
    this.cubeRT.dispose();
    this.envRT?.dispose();
    this.pmrem.dispose();
  }
}
