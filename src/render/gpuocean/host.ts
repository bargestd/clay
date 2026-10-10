// The gpuocean renderer running inside the game (High and Ultra, where the browser has WebGPU). gpuocean is a WebGPU /
// WGSL project and the game is WebGL, and the two cannot share a framebuffer, so they run side by side: gpuocean's own
// code (vendor/, see its README) draws the sea on its own device into an offscreen canvas, with the game's camera, sun
// and coast, as linear radiance with a coverage mask in alpha; the canvas is then uploaded as a texture and composited
// into the game's HDR scene by depth, before its haze and grade (composite.ts).
// This file is gpuocean's src/main.js (the frame loop) refitted for that: no sky pass, land, island or boulders of its
// own, a floating origin (gpuocean's world was a few hundred metres across; Accra's coordinates reach 40 km, too
// coarse in 32-bit floats for its centimetre ripples), and the coast traced from the terrain's coast field
// (accraCoast.ts) in place of the authored one.
// What it adds for the game's sake is all about cost. gpuocean drew its whole camera-centred grid every frame, twice
// (the surface, and the sea floor for the refraction): here the grid is cut into blocks and only those in the view
// frustum are drawn; the floor is drawn at half the frame's size and not at all from high up, where its parallax is
// under a pixel; the foam and swash simulations rest while what they feed is out of sight; and nothing is rendered
// when no sea is in view. The shader's own savings are in vendor/shaders (marked ACCRA).
import * as THREE from 'three';
import type { TerrainData } from '../../gen/terrainSampler';
import type { WaterAssets, WaterRequest } from '../water/water.worker';
import { AccraCoast } from './accraCoast';
import { ChainSim, SLOPE, sampleWaveHeight, sampleWaveLevel } from './vendor/chain';
import { Clouds } from './vendor/clouds';
import { FoamSim } from './vendor/foam';
import { generateCapillaryNoiseTexture, generateFoamPatternTexture, generateGravityNoiseSet, loadFoamPlates } from './vendor/noise';
import { Ocean } from './vendor/ocean';
import type { OceanParams } from './vendor/types';
import { WaveField } from './vendor/waveField';
import atmosphereCode from './vendor/shaders/atmosphere.wgsl?raw';
import filmFoamCode from './vendor/shaders/filmfoam.wgsl?raw';
import foamCode from './vendor/shaders/foam.wgsl?raw';
import oceanCode from './vendor/shaders/ocean.wgsl?raw';
import waveCommonCode from './vendor/shaders/wave_common.wgsl?raw';
import waveFieldCode from './vendor/shaders/wave_field.wgsl?raw';

const GRAVITY = 9.81;
const CAPILLARY_SIGMA_RHO = 7.4e-5;
const CAP_DISPERSION = 1.5;
/** linear radiance with headroom, so the game's exposure and tone mapping see what gpuocean computed */
const FORMAT: GPUTextureFormat = 'rgba16float';
/** the local frame's origin moves in steps of this (a whole number of foam-buffer texels and foam-plate tiles) */
const ORIGIN_STEP = 1000;
/** the chain's mainland columns (vendor/chain.js MAIN_COLS) */
const MAIN_COLS = 160;

/** gpuocean's quality levels (src/ui.js QUALITY): the grid's near cell and extent, wave layers, ripple range */
const QUALITY: Record<string, { cell: number; linearCells: number; gridN: number; ribbonCells: number; maxLayers: number; lodScale: number }> = {
  medium: { cell: 0.55, linearCells: 116, gridN: 418, ribbonCells: 105, maxLayers: 5, lodScale: 0.7 },
  high: { cell: 0.4, linearCells: 160, gridN: 512, ribbonCells: 140, maxLayers: 8, lodScale: 1 },
  ultra: { cell: 0.28, linearCells: 229, gridN: 656, ribbonCells: 190, maxLayers: 8, lodScale: 1.6 },
};

/**
 * gpuocean's panel parameters at their defaults (src/ui.js SPEC), except where Accra's sea differs from its scene:
 * - waveDir: the swell runs in from the south-west;
 * - wavelength 22 (10), amplitude 0.3 (0.2), layers 8 (5): gpuocean's camera sat a few metres above a cove, this one
 *   flies; a longer sea keeps its waves and whitecaps readable from a few hundred metres up (10 m waves are under a
 *   pixel from there, and the whitecaps stopped at a line 1 km out);
 * - cloudCover 0: the sky above this sea is the game's, which the reflections take (vendor ocean.wgsl accraSky); a
 *   deck of gpuocean's own would not be the one overhead, and its march is most of the shader's cost.
 */
export const OCEAN_PARAMS: OceanParams = {
  quality: 'high',
  skyTurbidity: 2.6, rayleigh: 1.1, intensity: 1,
  cloudCover: 0, cloudAltitude: 1800, cloudThickness: 700, cloudDensity: 0.04, cloudScale: 1400, cloudSoftness: 0.2, cloudDetail: 0.6,
  cloudAnvil: 0.2, cloudAbsorption: 0.15, cloudAmbient: 1, cloudWindSpeed: 7, cloudWindDir: 0, cloudShear: 0.25, cloudShadow: 0.7,
  wavelength: 22, amplitude: 0.3, choppiness: 1.5, layers: 8, spread: 40, waveDir: -70, dispersion: 1, lean: 0.5,
  ripple: 0.2, rippleScale: 0.5, rippleAniso: 0.8, rippleBias: 0.8,
  sCaustics: 1, sChlorophyll: 1, sTurbidity: 0.12, sss: 1.5, depth: 8,
  uwTurbidity: 0.35, uwFog: 1, uwCaustics: 1.2, distortionStrength: 1, distortionScale: 1, particleDensity: 0.35, rippleStrength: 0.6, waterlineThickness: 0.3,
  chlorophyll: 0.4,
  plate: 'sparse', foam: 0.6, foamLife: 4, shoreWidth: 1, lapOvershoot: 0.6, noiseScale: 1, noiseSpeed: 1, laceLow: 0.12, laceHigh: 0.35,
  crestStart: 0.72, crestFull: 0.97, opacity: 1, crestScale: 1, surgeRate: 1, contactWidth: 0.5, streaks: 0.5, persistence: 1,
  pause: false, wireframe: false,
};

export interface GpuOceanOptions {
  data: TerrainData;
  /** 'high' or 'ultra' (gpuocean's quality level) */
  quality: string;
  /** size of the ocean frame relative to the game's drawing buffer */
  scale: number;
  /** MSAA samples of the ocean frame (1 or 4) */
  samples: number;
  /** size of the sea floor's refraction target relative to the ocean frame */
  refraction: number;
}

interface Targets { depth: GPUTexture; msaa: GPUTexture | null; refrColor: GPUTexture; refrDepth: GPUTexture }

/** the grid is drawn in this many blocks a side, each tested against the view frustum */
const BLOCKS = 16;
/** growth of the grid's cells per ring beyond the uniform centre (vendor/shaders/ocean.wgsl WARP_GROWTH) */
const WARP_GROWTH = 1.12;
/** above this height over the sea the floor's refraction is not drawn: its parallax is under a pixel, and the surface
 *  shader falls back to the same floor without it */
const NO_FLOOR_ABOVE = 260;

/**
 * The grid's triangles regrouped into BLOCKS x BLOCKS blocks, with each block's extent after the vertex shader's warp
 * (relative to the grid's snapped centre). gpuocean's index buffer runs row by row over the whole grid; this one has
 * the same triangles block by block, so a run of blocks is one drawIndexed.
 */
function gridBlocks(device: GPUDevice, n: number, cell: number, linearCells: number): { index: GPUBuffer; first: Uint32Array; count: Uint32Array; box: Float32Array } {
  const size = Math.ceil(n / BLOCKS), half = n / 2, linear = linearCells * cell;
  const idx = new Uint32Array(n * n * 6), first = new Uint32Array(BLOCKS * BLOCKS), count = new Uint32Array(BLOCKS * BLOCKS), box = new Float32Array(BLOCKS * BLOCKS * 4);
  // the vertex shader's warpVertex: identity out to `linear`, then cells growing geometrically
  const warp = (ix: number, iz: number, out: number[]) => {
    const px = (ix - half) * cell, pz = (iz - half) * cell, r = Math.hypot(px, pz);
    if (r <= linear) { out[0] = px; out[1] = pz; return; }
    const g = WARP_GROWTH ** Math.min((r - linear) / cell, 110), rw = linear + (cell * (g - 1)) / (WARP_GROWTH - 1);
    out[0] = (px * rw) / r; out[1] = (pz * rw) / r;
  };
  const p = [0, 0];
  let t = 0;
  for (let bz = 0; bz < BLOCKS; bz++) {
    for (let bx = 0; bx < BLOCKS; bx++) {
      const b = bz * BLOCKS + bx, x0 = bx * size, x1 = Math.min(x0 + size, n), z0 = bz * size, z1 = Math.min(z0 + size, n);
      first[b] = t;
      let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          // (the warp is monotone along a ray from the centre: a block's outline bounds it)
          if (z === z0 || z === z1 || x === x0 || x === x1) {
            warp(x, z, p);
            minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]);
          }
          if (z === z1 || x === x1) continue;
          const v0 = z * (n + 1) + x, v1 = v0 + 1, v2 = v0 + n + 1, v3 = v2 + 1;
          idx[t++] = v0; idx[t++] = v2; idx[t++] = v1; idx[t++] = v1; idx[t++] = v2; idx[t++] = v3;
        }
      }
      count[b] = t - first[b];
      box.set([minX, minZ, maxX, maxZ], b * 4);
    }
  }
  const index = device.createBuffer({ size: idx.byteLength, usage: GPUBufferUsage.INDEX, mappedAtCreation: true });
  new Uint32Array(index.getMappedRange()).set(idx);
  index.unmap();
  return { index, first, count, box };
}

export class GpuOcean {
  /** look-dev: gpuocean's parameters, read every frame */
  readonly params: OceanParams = { ...OCEAN_PARAMS };
  /** the ocean frame as the game's texture (premultiplied linear radiance, coverage in alpha, first row at the top) */
  texture: THREE.Texture;
  /** set when the device is lost: the game falls back */
  failed = false;
  /** ms of the last frame's CPU side (the chain, the uniforms, encoding) */
  cpuMs = 0;
  private readonly canvas: OffscreenCanvas;
  private readonly context: GPUCanvasContext;
  private readonly noise: ReturnType<typeof generateGravityNoiseSet>;
  private readonly capNoise: ReturnType<typeof generateCapillaryNoiseTexture>;
  private readonly waveField: WaveField;
  private readonly capField: WaveField;
  private readonly foam: FoamSim;
  private readonly filmFoam: FoamSim;
  private readonly chain: ChainSim;
  private readonly clouds: Clouds;
  private readonly ocean: Ocean;
  private readonly coast: AccraCoast;
  private readonly accra: GPUBuffer;
  private readonly accraData = new Float32Array(40);
  /** radiance of the game's scene per unit of gpuocean's (the composite pass's gain): the sky colours go in divided by it */
  gain = 1;
  /** the film and its ribbon are drawn within this distance (m) of the coast point nearest the camera, while the
   *  camera is within `filmRange` of that point (from farther off a film of centimetres cannot be seen) */
  filmRadius = 140;
  filmRange = 450;
  /** look-dev: reflect gpuocean's own sky (Preetham, and its cloud deck if `params.cloudCover` > 0) instead of the game's */
  ownSky = false;
  private readonly c4 = new Float32Array(4);
  private targets: Targets | null = null;
  private readonly origin: [number, number] = [NaN, NaN];
  private coastT = 1;
  private readonly blocks: ReturnType<typeof gridBlocks>;
  private readonly cell: number;
  /** runs of blocks in view this frame: first index, index count */
  private readonly runs: number[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly box = new THREE.Box3();
  /** drawn last frame: grid blocks out of BLOCKS x BLOCKS, and whether the floor was */
  readonly drawn = { blocks: 0, floor: false };
  /** frames since sea was last found in view (seaInView) */
  private dry = 0;
  /** false while the sea is out of view: nothing was rendered, and the pass has nothing to composite */
  visible = true;
  private readonly ray = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly t = new THREE.Matrix4();
  private readonly viewProj = new Float32Array(16);
  private readonly eye = [0, 0, 0];
  private readonly sun = [0, 1, 0];
  private readonly moon = [0, -1, 0];

  private constructor(private readonly device: GPUDevice, private readonly o: GpuOceanOptions, a: WaterAssets,
    foamPlates: Awaited<ReturnType<typeof loadFoamPlates>>) {
    const q = QUALITY[o.quality] ?? QUALITY.high;
    this.params.quality = o.quality in QUALITY ? o.quality : 'high';
    this.canvas = new OffscreenCanvas(4, 4);
    this.context = this.canvas.getContext('webgpu') as GPUCanvasContext;
    this.context.configure({ device, format: FORMAT, alphaMode: 'premultiplied' });
    this.texture = this.makeTexture();

    const r16 = (data: Uint16Array, w: number, h: number): GPUTextureView => {
      const tex = device.createTexture({ size: [w, h], format: 'r16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      device.queue.writeTexture({ texture: tex }, data, { bytesPerRow: w * 2 }, [w, h]);
      return tex.createView();
    };
    const { detail, ring, coast } = o.data;
    const coastView = coast && a.coastDw ? r16(a.coastDw, coast.w, coast.h) : r16(new Uint16Array(1), 1, 1);
    this.accra = device.createBuffer({ size: this.accraData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const accra = { bedDetailView: r16(a.bedDetail, detail.w, detail.h), bedRingView: r16(a.bedRing, ring.w, ring.h), buffer: this.accra };

    // from here on, gpuocean's main() (src/main.js)
    this.noise = generateGravityNoiseSet(device);
    this.capNoise = generateCapillaryNoiseTexture(device);
    this.waveField = new WaveField(device, waveFieldCode, this.noise);
    this.capField = new WaveField(device, waveFieldCode, this.capNoise);
    const foamPattern = generateFoamPatternTexture(device);
    this.foam = new FoamSim(device, waveCommonCode + foamCode);
    this.coast = new AccraCoast(device, coast ?? null);
    this.chain = new ChainSim(device, this.coast);
    this.filmFoam = new FoamSim(device, waveCommonCode + filmFoamCode, [128, 256]);
    this.clouds = new Clouds(device);
    this.ocean = new Ocean(device, atmosphereCode + waveCommonCode + oceanCode, this.waveField.texture, this.capField.texture,
      this.foam.views, this.filmFoam.views, foamPattern, foamPlates, this.chain.view, this.chain.coastView,
      coastView, this.coast.mainTableView, this.clouds.buffer, FORMAT,
      { gridN: q.gridN, ribbonCells: q.ribbonCells, cell: q.cell, linearCells: q.linearCells, sampleCount: o.samples, accra });
    this.foam.bind(this.ocean.uniform, this.waveField.texture, null, coastView, [
      { binding: 13, resource: accra.bedDetailView }, { binding: 14, resource: accra.bedRingView }, { binding: 16, resource: { buffer: this.accra } }]);
    this.filmFoam.bind(this.ocean.uniform, null, this.chain.view, null);
    this.ocean.chain = this.chain;
    this.ocean.bodies = [];
    this.cell = q.cell;
    this.blocks = gridBlocks(device, q.gridN, q.cell, q.linearCells);
    device.lost.then(() => { this.failed = true; });
  }

  /** null when the browser has no WebGPU (or no adapter, or the canvas cannot be floating point): the caller falls back */
  static async create(o: GpuOceanOptions): Promise<GpuOcean | null> {
    if (!('gpu' in navigator) || typeof OffscreenCanvas === 'undefined') return null;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const base = `${import.meta.env.BASE_URL}water/`;
    const assets = new Promise<WaterAssets>((resolve, reject) => {
      const w = new Worker(new URL('../water/water.worker.ts', import.meta.url), { type: 'module', name: 'water' });
      w.onmessage = (e: MessageEvent<WaterAssets>) => { w.terminate(); resolve(e.data); };
      w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
      const { detail, ring, hOffset, hStep, coast } = o.data;
      const req: WaterRequest = {
        detail: { data: detail.data, w: detail.w, h: detail.h }, ring: { data: ring.data, w: ring.w, h: ring.h }, hOffset, hStep, coast,
      };
      w.postMessage(req);
    });
    // coverage ramp order (sparse lace, mid sheets, dense raft), as gpuocean loads them
    const plates = loadFoamPlates(device, ['foam_sparse.jpg', 'foam_mid.jpg', 'foam_dense.jpg'].map((f) => new URL(base + f, location.href)));
    device.pushErrorScope('validation');
    const ocean = new GpuOcean(device, o, await assets, await plates);
    const err = await device.popErrorScope();
    if (err) throw new Error(`gpuocean: ${err.message}`);
    device.addEventListener('uncapturederror', (e) => console.error('gpuocean', (e as GPUUncapturedErrorEvent).error.message));
    return ocean;
  }

  private makeTexture(): THREE.Texture {
    const tex = new THREE.Texture(this.canvas as unknown as HTMLCanvasElement);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.HalfFloatType;
    tex.internalFormat = 'RGBA16F';
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.flipY = false;
    tex.premultiplyAlpha = true;          // the canvas is premultiplied: taken as it is
    return tex;
  }

  /** everything that depends on the frame's size; the refraction target is single-sampled (it is only ever sampled at
   *  a wobbling offset and multiplied by extinction) */
  private resize(w: number, h: number): void {
    const t = this.targets;
    if (t) for (const x of [t.depth, t.msaa, t.refrColor, t.refrDepth]) x?.destroy();
    this.canvas.width = w;
    this.canvas.height = h;
    const d = this.device, n = this.o.samples;
    // the floor is only ever seen through the surface, at a wobbling offset and under extinction: a smaller target does
    const rw = Math.max(2, Math.round(w * this.o.refraction)), rh = Math.max(2, Math.round(h * this.o.refraction));
    const make = (format: GPUTextureFormat, usage: number, sampleCount: number) => d.createTexture({ size: [w, h], format, sampleCount, usage });
    this.targets = {
      depth: make('depth24plus', GPUTextureUsage.RENDER_ATTACHMENT, n),
      msaa: n > 1 ? make(FORMAT, GPUTextureUsage.RENDER_ATTACHMENT, n) : null,
      refrColor: d.createTexture({ size: [rw, rh], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }),
      refrDepth: d.createTexture({ size: [rw, rh], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT }),
    };
    this.accraData[36] = w; this.accraData[37] = h;
    this.ocean.setRefractionTarget(this.targets.refrColor.createView());
    // (the game's texture has immutable storage: a new one for a new size)
    this.texture.dispose();
    this.texture = this.makeTexture();
  }

  /** the frame of reference follows the camera in whole kilometres; everything held in local coordinates moves with it */
  private setOrigin(x: number, z: number): void {
    const [ox, oz] = this.origin;
    this.origin[0] = x; this.origin[1] = z;
    this.ocean.origin = [x, z];
    this.coast.origin = [x, z];
    if (this.ocean.foamC && !Number.isNaN(ox)) { this.ocean.foamC[0] -= x - ox; this.ocean.foamC[1] -= z - oz; }
    this.coast.upload();
    // (the film's mainland columns hold local positions)
    if (this.chain.juncWorld) for (let j = 0; j < MAIN_COLS; j++) this.chain.mainlandGeometry(j);
    const { detail, ring, coast } = this.o.data, a = this.accraData;
    const rect = (o: number, b: readonly number[], res: number, on: number) => { a[o] = b[0] - x; a[o + 1] = -b[3] - z; a[o + 2] = 1 / res; a[o + 3] = on; };
    const bounds = (o: number, b: readonly number[]) => { a[o] = b[0] - x; a[o + 1] = -b[3] - z; a[o + 2] = b[2] - x; a[o + 3] = -b[1] - z; };
    rect(0, coast?.bounds ?? [0, 0, 1, 1], coast?.res ?? 1, coast ? 1 : 0);
    rect(4, detail.bounds, detail.res, 1);
    rect(8, ring.bounds, ring.res, 1);
    bounds(12, coast?.bounds ?? [0, 0, 0, 0]);
    bounds(16, detail.bounds);
    a[20] = x; a[21] = z;
  }

  /**
   * Renders the ocean for this frame: `camera` is the game's (matrices up to date), `sunDir` points at the sun (below
   * the horizon at night, when gpuocean's moon takes over), `sky` is the game's sky for the sea to reflect (scene
   * radiance high up and at the horizon, and the strength of the glow around the sun; null = gpuocean's own sky),
   * `width` x `height` is the game's drawing buffer.
   */
  render(dt: number, camera: THREE.PerspectiveCamera, sunDir: THREE.Vector3, sky: { top: THREE.Color; horizon: THREE.Color; glow: number } | null,
    width: number, height: number): void {
    if (this.failed) return;
    const t0 = performance.now();
    // nothing to do while the camera looks at land only (a few frames of grace, then the simulations simply pause)
    this.dry = this.seaInView(camera) ? 0 : this.dry + 1;
    this.visible = this.dry < 8;
    if (!this.visible) return;
    const { device, params, ocean, chain, noise, capNoise, waveField, capField, foam, filmFoam } = this;
    const w = Math.max(4, Math.round(width * this.o.scale)), h = Math.max(4, Math.round(height * this.o.scale));
    if (w !== this.canvas.width || h !== this.canvas.height || !this.targets) this.resize(w, h);
    const targets = this.targets!;

    const p = camera.position;
    if (Number.isNaN(this.origin[0]) || Math.abs(p.x - this.origin[0]) > 0.8 * ORIGIN_STEP || Math.abs(p.z - this.origin[1]) > 0.8 * ORIGIN_STEP) {
      this.setOrigin(Math.round(p.x / ORIGIN_STEP) * ORIGIN_STEP, Math.round(p.z / ORIGIN_STEP) * ORIGIN_STEP);
    }
    const [ox, oz] = this.origin;
    // the coast table follows the camera along the shore (checked a few times a second; a trace is well under a ms)
    this.coastT += dt;
    if (this.coastT > 0.3) {
      this.coastT = 0;
      const moved = this.coast.follow(p.x, p.z);
      if (moved === 'reset') { chain.zBase = 0; chain.key = ''; } else if (moved !== null) chain.zBase += moved;
    }
    // the film: along the traced coast near the camera, if the camera is close enough to see it
    const a = this.accraData;
    let film = 0;
    if (this.coast.traced) {
      const tCam = this.coast.nearestMainArc(p.x - ox, p.z - oz), c = this.c4;
      this.coast.sampleMain(tCam, c);
      if (Math.hypot(c[0] - (p.x - ox), p.y, c[1] - (p.z - oz)) < this.filmRange) {
        film = this.filmRadius;
        a[24] = c[0]; a[25] = c[1];
        ocean.tableRange = [Math.max(this.coast.range[0], tCam - film - 30), Math.min(this.coast.range[1], tCam + film + 30)];
      }
    }
    a[26] = film;
    const g = 1 / Math.max(this.gain, 1e-3);
    if (sky && !this.ownSky) {
      a[28] = sky.top.r * g; a[29] = sky.top.g * g; a[30] = sky.top.b * g; a[31] = 1;
      a[32] = sky.horizon.r * g; a[33] = sky.horizon.g * g; a[34] = sky.horizon.b * g; a[35] = sky.glow * g;
    } else a[31] = 0;
    device.queue.writeBuffer(this.accra, 0, a);

    // the game's projection is OpenGL's clip space (z in -1..1); gpuocean's is WebGPU's (0..1). Then the view, and the
    // shift into the local frame, multiplied in doubles
    const e = this.m.copy(camera.projectionMatrix).elements;
    for (let c = 0; c < 4; c++) e[c * 4 + 2] = 0.5 * (e[c * 4 + 2] + e[c * 4 + 3]);
    this.m.multiply(camera.matrixWorldInverse).multiply(this.t.makeTranslation(ox, 0, oz));
    this.viewProj.set(this.m.elements);
    const eye = this.eye;
    eye[0] = p.x - ox; eye[1] = p.y; eye[2] = p.z - oz;
    this.sun[0] = sunDir.x; this.sun[1] = sunDir.y; this.sun[2] = sunDir.z;
    // (gpuocean's full moon rides opposite the sun)
    this.moon[0] = -sunDir.x; this.moon[1] = -sunDir.y; this.moon[2] = -sunDir.z;

    // ---- from here on, gpuocean's frame() (src/main.js)
    const waveDt = params.pause ? 0 : dt;
    const lambda = params.wavelength;
    waveField.update(waveDt, Math.sqrt((GRAVITY * lambda) / (2 * Math.PI)) / (lambda * noise.wavesPerTile), params.dispersion);
    const capK = (2 * Math.PI) / params.rippleScale;
    capField.update(waveDt, Math.sqrt(GRAVITY / capK + CAPILLARY_SIGMA_RHO * capK) / (params.rippleScale * capNoise.wavesPerTile), CAP_DISPERSION);
    // (the swash chain is a CPU simulation of 256 columns: it rests while no film is drawn; its first update sets it up)
    if (film > 0 || !chain.juncWorld) chain.update(waveDt, params, (x, z) => sampleWaveLevel(x, z, noise, waveField, ocean.layerCache), eye[0], eye[2]);
    else chain.lastShift = 0;
    // which side of the surface the camera is on, in metres (the game keeps it above; negative in air)
    const camDepth = sampleWaveHeight(eye[0], eye[2], noise, waveField, ocean.layerCache) - eye[1];
    const q = QUALITY[params.quality] ?? QUALITY.high;
    // (the deck lives in world coordinates: vendor/shaders/atmosphere.wgsl cloudShade)
    this.clouds.update(dt, params, [p.x, p.y, p.z], h, THREE.MathUtils.degToRad(camera.fov));
    // exactly once per frame: this advances the wave phases
    ocean.update(waveDt, params, noise, capNoise, this.viewProj, eye, this.sun, this.moon, camDepth, q.lodScale, q.maxLayers);

    // ---- which blocks of the grid are in view (the same blocks serve the surface and the floor under it)
    const runs = this.runs, blocks = this.blocks, bb = blocks.box;
    runs.length = 0;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // (the vertex shader's snap of the grid's centre, in world coordinates; the margin covers the choppy displacement)
    const cx = Math.floor(eye[0] / this.cell + 0.5) * this.cell + ox, cz = Math.floor(eye[2] / this.cell + 0.5) * this.cell + oz, pad = 4;
    let nb = 0;
    for (let b = 0; b < BLOCKS * BLOCKS; b++) {
      this.box.min.set(cx + bb[b * 4] - pad, -60, cz + bb[b * 4 + 1] - pad);
      this.box.max.set(cx + bb[b * 4 + 2] + pad, 8, cz + bb[b * 4 + 3] + pad);
      if (!this.frustum.intersectsBox(this.box)) continue;
      nb++;
      const f = blocks.first[b], k = runs.length;
      if (k && runs[k - 2] + runs[k - 1] === f) runs[k - 1] += blocks.count[b]; else runs.push(f, blocks.count[b]);
    }
    const low = p.y < NO_FLOOR_ABOVE;
    this.drawn.blocks = nb; this.drawn.floor = low;
    const drawGrid = (pass: GPURenderPassEncoder) => {
      pass.setVertexBuffer(0, ocean.vertexBuffer);
      pass.setIndexBuffer(blocks.index, 'uint32');
      for (let k = 0; k < runs.length; k += 2) pass.drawIndexed(runs[k + 1], 1, runs[k]);
    };

    const encoder = device.createCommandEncoder();
    waveField.render(encoder);
    capField.render(encoder);
    // while paused the decay factors are exp(0) = 1 but generation would keep pumping the accumulation to saturation;
    // the film's foam is only read on the ribbon
    if (waveDt > 0) {
      foam.render(encoder);
      if (film > 0) filmFoam.render(encoder);
    }
    // the sea floor, drawn first into its own linear target so the surface can refract it
    const refr = encoder.beginRenderPass({
      colorAttachments: [{ view: targets.refrColor.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
      depthStencilAttachment: { view: targets.refrDepth.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 1 },
    });
    if (low) {
      refr.setBindGroup(0, ocean.refrBindGroups[foam.index]);
      refr.setBindGroup(1, ocean.filmGroups[filmFoam.index]);
      refr.setPipeline(ocean.refractPipeline);
      drawGrid(refr);
    }
    refr.end();
    // the surface: the open-sea grid, then the shore ribbon along the traced coast. Nothing else of gpuocean's scene is
    // drawn: where there is no water the frame stays transparent and the game's own picture shows.
    const frame = this.context.getCurrentTexture().createView();
    const pass = encoder.beginRenderPass({
      colorAttachments: [targets.msaa
        ? { view: targets.msaa.createView(), resolveTarget: frame, loadOp: 'clear', storeOp: 'discard', clearValue: { r: 0, g: 0, b: 0, a: 0 } }
        : { view: frame, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
      depthStencilAttachment: { view: targets.depth.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 1 },
    });
    pass.setBindGroup(0, ocean.bindGroups[foam.index]);
    pass.setBindGroup(1, ocean.filmGroups[filmFoam.index]);
    pass.setPipeline(ocean.fillGridPipeline);
    drawGrid(pass);
    if (film > 0) {
      pass.setPipeline(ocean.fillRibbonPipeline);
      pass.setVertexBuffer(0, ocean.ribbonVertexBuffer);
      pass.setIndexBuffer(ocean.ribbonTriIndices, 'uint32');
      pass.drawIndexed(ocean.ribbonTriCount);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
    this.texture.needsUpdate = true;
    this.cpuMs += (performance.now() - t0 - this.cpuMs) * 0.05;
  }

  /**
   * Whether any sea can be on screen: rays through a grid of screen points are followed down to sea level (or out to
   * the far plane) and the ring heightmap is asked, at steps along the ground between the camera and each ray's end,
   * whether it is sea there. Coarse, and that is enough: the sea is large, and a miss only delays it by a frame or two
   * as the camera turns (the samples jitter from frame to frame).
   */
  private seaInView(camera: THREE.PerspectiveCamera): boolean {
    const { ring, hOffset, hStep } = this.o.data, p = camera.position, r = this.ray, b = ring.bounds;
    const sea = (x: number, z: number): boolean => {
      const i = Math.min(ring.w - 1, Math.max(0, Math.floor((x - b[0]) / ring.res))), j = Math.min(ring.h - 1, Math.max(0, Math.floor((b[3] + z) / ring.res)));
      return hOffset + ring.data[j * ring.w + i] * hStep < 0;
    };
    if (sea(p.x, p.z)) return true;
    const jx = Math.random() - 0.5, jy = Math.random() - 0.5;
    for (let a = 0; a < 9; a++) {
      for (let c = 0; c < 5; c++) {
        r.set(((a + 0.5 + jx) / 9) * 2 - 1, ((c + 0.5 + jy) / 5) * 2 - 1, 0.5).unproject(camera).sub(p).normalize();
        // where the ray meets sea level; rays at or above the horizon reach out along the ground to the far plane
        const reach = Math.min(r.y < -1e-4 ? p.y / -r.y : Infinity, camera.far) * Math.hypot(r.x, r.z);
        const hl = Math.hypot(r.x, r.z) || 1, dx = r.x / hl, dz = r.z / hl;
        for (let k = 1; k <= 12; k++) {
          const d = reach * (k / 12) ** 2;
          if (sea(p.x + dx * d, p.z + dz * d)) return true;
        }
      }
    }
    return false;
  }

  /** the beach slope the film runs on (the terrain's, above the waterline) */
  get slope(): number { return SLOPE; }
}
