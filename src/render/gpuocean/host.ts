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
import type { CoastGrid } from '../../gen/terrainSampler';
import { fromHalf } from '../../gen/terrainMaps';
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
/** the surface's second target (its normal, roughness and foam for the reflection of the surroundings) */
const AUX_FORMAT: GPUTextureFormat = 'rgba8unorm';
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

export { OCEAN_PARAMS } from './params';

/** a half-float grid over a rectangle of the world (rows north first, bounds as xmin, ymin, xmax, ymax in local
 *  metres), with its coarser levels if it has any (each half the size of the one before, rounded down) */
export interface Grid16 { data: Uint16Array; w: number; h: number; bounds: readonly number[]; res: number; mips?: Uint16Array[] }

/**
 * What one instance of gpuocean renders over: the sea, or the inland water (scenes.ts). The shaders read either
 * through the same functions (vendor/shaders/wave_common.wgsl accraSea, accraInland, accraLevel).
 */
export interface WaterScene {
  /** the sea: height of the ground under it (m, + on land), near and far. Inland water (`level` set): `bedDetail` is
   *  instead where there is any water at all, with coarser levels (water.worker.ts InlandAssets.wet) */
  bedDetail: Grid16;
  bedRing: Grid16;
  /** signed distance to the shore (m, + on land; +-4096 where it is not known), or none */
  shore: Grid16 | null;
  /** inland water: the height of its surface; null = sea level */
  level: Grid16 | null;
  /** the sea: where it is sheltered water (0 to 1, on `bedDetail`'s grid), which is stiller and siltier than the look
   *  (`calmLook`: its turbidity, its chlorophyll, the share of the waves it lacks; `calmBed`: the ground under it) */
  calm: Grid16 | null;
  calmLook: readonly [number, number, number];
  calmBed: readonly [number, number, number];
  /** the sea: the coast field, for the beach film (null: no film) */
  coast: CoastGrid | null;
  /** inland water: how far (m) `shore` has the water reach beyond the game's own water edge, and the slope its bed
   *  falls away at from there */
  reach: number;
  bedSlope: number;
  /** albedo of the ground under the water */
  bedColor: readonly [number, number, number];
  /** lowest the bed and highest the surface can be (m): what the culling takes the water's extent in height to be */
  heights: readonly [number, number];
  /** whether any of this water can be on screen */
  inView(camera: THREE.PerspectiveCamera): boolean;
  /** inland water: the height of its surface at world (x, z), NaN where there is none (the camera's depth under it) */
  levelAt?(x: number, z: number): number;
  /** whether a rectangle of the world (min x, min z, max x, max z) holds any of this water; null = any may */
  occupied: ((x0: number, z0: number, x1: number, z1: number) => boolean) | null;
}

/** what the instances share: the device, the wave noise and the foam plates */
export interface GpuShared {
  device: GPUDevice;
  noise: ReturnType<typeof generateGravityNoiseSet>;
  capNoise: ReturnType<typeof generateCapillaryNoiseTexture>;
  foamPattern: ReturnType<typeof generateFoamPatternTexture>;
  foamPlates: Awaited<ReturnType<typeof loadFoamPlates>>;
}

export interface GpuOceanOptions {
  scene: WaterScene;
  /** gpuocean's parameters to start from (OCEAN_PARAMS for the sea) */
  params: OceanParams;
  /** 'high' or 'ultra' (gpuocean's quality level) */
  quality: string;
  /** size of the ocean frame relative to the game's drawing buffer */
  scale: number;
  /** MSAA samples of the ocean frame (1 or 4) */
  samples: number;
  /** size of the sea floor's refraction target relative to the ocean frame */
  refraction: number;
  /** whether the wave foam buffer is simulated (whitecaps; not worth it on water without them) */
  foam: boolean;
  /** whether the surface can also hand over its normal, roughness and foam (the game's reflection of the surroundings
   *  in it, composite.ts envSea: a second target, drawn while `env` is on) */
  aux?: boolean;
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
  readonly params: OceanParams;
  /** how far the camera is under the waves' surface (m; negative in the air), as of the last render */
  camDepth = -1e9;
  /** the sea bed's heights near the city (the scene's bedDetail; null for the inland water's instance) */
  private bedTex: GPUTexture | null = null;
  /** and beyond it (the scene's bedRing) */
  private bedRingTex: GPUTexture | null = null;
  /** inland water: the distance to its banks (the scene's shore), which the editor's hidden bodies are written into */
  private shoreTex: GPUTexture | null = null;

  /** the wave noise the layers scroll (the same for every instance), copied, for what floats (src/gen/place/buoy.ts) */
  waveNoise(): { size: number; heights: Float32Array[] } {
    return { size: this.noise.size, heights: this.noise.heights.map((h) => h.slice()) };
  }

  /** the waves as they are now, for what floats: the floating origin, the scrolled copies, each layer's numbers (dx, dz,
   *  1 / tile, amplitude, scroll u, v); the arrays are new each time (they go to the place worker) */
  /** the share of the waves the water at (x, z) (three.js) lacks, as the shaders cut them there (wave_common.wgsl
   *  accraCalm: sheltered water, a harbour basin or a lagoon open to the sea, has only a share of the sea's waves) */
  calmAt(x: number, z: number): number {
    const c = this.o.scene.calm;
    if (!c) return 0;
    const fx = Math.min(Math.max((x - c.bounds[0]) / c.res - 0.5, 0), c.w - 1.001), fy = Math.min(Math.max((z + c.bounds[3]) / c.res - 0.5, 0), c.h - 1.001);
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, o = j * c.w + i, d = c.data;
    const v = (fromHalf(d[o]) * (1 - tx) + fromHalf(d[o + 1]) * tx) * (1 - ty) + (fromHalf(d[o + c.w]) * (1 - tx) + fromHalf(d[o + c.w + 1]) * tx) * ty;
    return v * this.o.scene.calmLook[2];
  }

  waveState(): { ox: number; oz: number; copies: Float32Array; layers: Float32Array } {
    const ls = this.ocean.layerCache as unknown as { dx: number; dz: number; invL: number; amp: number; su: number; sv: number }[];
    const layers = new Float32Array(ls.length * 6);
    ls.forEach((l, i) => layers.set([l.dx, l.dz, l.invL, l.amp, l.su, l.sv], i * 6));
    return { ox: this.origin[0], oz: this.origin[1], copies: this.waveField.data.slice(), layers };
  }

  /** the editor's sculpting of the sea bed: a rectangle of the bed's grid (texels from the north-west, half floats of
   *  the heights, as the water worker's bedTexels writes them), so the waves shoal and the water shows the bed over it */
  setBed(i0: number, j0: number, w: number, h: number, data: Uint16Array): void {
    if (!this.bedTex || this.failed) return;
    this.device.queue.writeTexture({ texture: this.bedTex, origin: [i0, j0] }, data as Uint16Array<ArrayBuffer>, { bytesPerRow: w * 2 }, [w, h]);
  }

  /** inland water: a rectangle of its shore field (texels from the north-west, half floats), rewritten where the
   *  editor hides a body (src/render/gpuocean/hidden.ts: its cells read as land, so no water is drawn there) */
  setShore(i0: number, j0: number, w: number, h: number, data: Uint16Array): void {
    if (!this.shoreTex || this.failed) return;
    this.device.queue.writeTexture({ texture: this.shoreTex, origin: [i0, j0] }, data as Uint16Array<ArrayBuffer>, { bytesPerRow: w * 2 }, [w, h]);
  }

  /** the whole sea bed made again (the sea's extent reshaped: src/render/water/seaExtent.ts), both textures */
  setBeds(detail: Uint16Array, ring: Uint16Array): void {
    if (!this.bedTex || !this.bedRingTex || this.failed) return;
    const { bedDetail: d, bedRing: r } = this.o.scene;
    this.device.queue.writeTexture({ texture: this.bedTex }, detail as Uint16Array<ArrayBuffer>, { bytesPerRow: d.w * 2 }, [d.w, d.h]);
    this.device.queue.writeTexture({ texture: this.bedRingTex }, ring as Uint16Array<ArrayBuffer>, { bytesPerRow: r.w * 2 }, [r.w, r.h]);
  }
  /** the ocean frame as the game's texture (premultiplied linear radiance, coverage in alpha, first row at the top) */
  texture: THREE.Texture;
  /** with `aux`: the surface's normal x, z (0.5 + 0.5 n), its unresolved roughness and, in alpha, the share of it not
   *  under foam (the three premultiplied by it), as the game's texture; drawn and uploaded only while `env` is on */
  auxTexture: THREE.Texture | null = null;
  /** the surroundings are reflected (the editor's switch): the surface draws its second target */
  env = false;
  /** the second target is there to read (drawn this frame or one of the last `envEvery`: the composite marches then) */
  envDrawn = false;
  /** the second target is drawn and uploaded every this many frames (the normals move a few centimetres a frame;
   *  it is mostly the upload that costs) */
  envEvery = 1;
  /** bytes of the second target on the game's side once it has been uploaded at this size (0 before) */
  auxBytes = 0;
  private envFrame = 0;
  private readonly auxCanvas: OffscreenCanvas | null = null;
  private readonly auxContext: GPUCanvasContext | null = null;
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
  private readonly accraData = new Float32Array(60);
  /** radiance of the game's scene per unit of gpuocean's (the composite pass's gain): the sky colours go in divided by it */
  gain = 1;
  /** the film and its ribbon are drawn within this distance (m) of the coast point nearest the camera, while the
   *  camera is within `filmRange` of that point. From farther off a film of centimetres cannot be told from the
   *  shoreline the grid draws without it (compared at 150 and 300 m: tools/watershots.mjs shore150, shore300), and it
   *  is the dearest thing here: the swash simulation is 1 ms of CPU a frame, the ribbon up to another of GPU. */
  filmRadius = 140;
  filmRange = 200;
  /** profiling (tools/waterprof.mjs): the ocean frame's size relative to the drawing buffer, and passes to leave out */
  scale: number;
  readonly skip = { floor: false, foam: false, ribbon: false };
  /** look-dev: reflect gpuocean's own sky (Preetham, and its cloud deck if `params.cloudCover` > 0) instead of the game's */
  ownSky = false;
  /** how much of the sky's reflection and of the sun's glitter the surface shows (the editor's reflection switches;
   *  1 is gpuocean's own; vendor ocean.wgsl, accra.frame.zw): a uniform each, nothing compiled */
  readonly refl = { sky: 1, sun: 1 };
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
  /** frames since water was last found in view (the scene's inView) */
  private dry = 0;
  /** false while the water is out of view: nothing was rendered, and the pass has nothing to composite */
  visible = true;
  private readonly m = new THREE.Matrix4();
  private readonly t = new THREE.Matrix4();
  private readonly viewProj = new Float32Array(16);
  private readonly eye = [0, 0, 0];
  private readonly sun = [0, 1, 0];
  private readonly moon = [0, -1, 0];

  private readonly device: GPUDevice;

  constructor(shared: GpuShared, private readonly o: GpuOceanOptions) {
    const { device, foamPattern, foamPlates } = shared, scene = o.scene;
    this.device = device;
    const q = QUALITY[o.quality] ?? QUALITY.high;
    this.scale = o.scale;
    this.params = { ...o.params };
    this.skip.foam = !o.foam;
    this.params.quality = o.quality in QUALITY ? o.quality : 'high';
    this.canvas = new OffscreenCanvas(4, 4);
    this.context = this.canvas.getContext('webgpu') as GPUCanvasContext;
    this.context.configure({ device, format: FORMAT, alphaMode: 'premultiplied' });
    this.texture = this.makeTexture();
    if (o.aux) {
      this.auxCanvas = new OffscreenCanvas(4, 4);
      this.auxContext = this.auxCanvas.getContext('webgpu') as GPUCanvasContext;
      this.auxContext.configure({ device, format: AUX_FORMAT, alphaMode: 'premultiplied' });
      this.auxTexture = this.makeAuxTexture();
    }

    let lastTex: GPUTexture | null = null;
    const r16 = (data: Uint16Array, w: number, h: number, mips: Uint16Array[] = []): GPUTextureView => {
      const tex = (lastTex = device.createTexture({ size: [w, h], format: 'r16float', mipLevelCount: 1 + mips.length,
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }));
      [data, ...mips].forEach((level, k) => {
        const lw = Math.max(1, w >> k), lh = Math.max(1, h >> k);
        device.queue.writeTexture({ texture: tex, mipLevel: k }, level, { bytesPerRow: lw * 2 }, [lw, lh]);
      });
      return tex.createView();
    };
    const grid = (g: Grid16 | null) => (g ? r16(g.data, g.w, g.h, g.mips) : r16(new Uint16Array(1), 1, 1));
    const coastView = grid(scene.shore);
    if (scene.level && scene.shore) this.shoreTex = lastTex;
    this.accra = device.createBuffer({ size: this.accraData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const bedDetailView = grid(scene.bedDetail);
    // (kept: the editor's sculpting of the sea bed is written into it, setBed; and both are made again when the sea's
    // extent is reshaped, setBeds)
    if (!scene.level && !scene.bedDetail.mips?.length) this.bedTex = lastTex;
    const bedRingView = grid(scene.bedRing);
    if (!scene.level) this.bedRingTex = lastTex;
    const accra = { bedDetailView, bedRingView, buffer: this.accra, levelView: grid(scene.level),
      calmView: grid(scene.calm) };

    // from here on, gpuocean's main() (src/main.js); the noise is the same for every instance, the fields it is
    // scrolled into are each instance's own (they move at its own waves' speed)
    this.noise = shared.noise;
    this.capNoise = shared.capNoise;
    this.waveField = new WaveField(device, waveFieldCode, this.noise);
    this.capField = new WaveField(device, waveFieldCode, this.capNoise);
    this.foam = new FoamSim(device, waveCommonCode + foamCode);
    this.coast = new AccraCoast(device, scene.coast);
    this.chain = new ChainSim(device, this.coast);
    this.chain.cols = MAIN_COLS;          // (no island)
    this.filmFoam = new FoamSim(device, waveCommonCode + filmFoamCode, [128, 256]);
    this.clouds = new Clouds(device);
    this.ocean = new Ocean(device, atmosphereCode + waveCommonCode + oceanCode, this.waveField.texture, this.capField.texture,
      this.foam.views, this.filmFoam.views, foamPattern, foamPlates, this.chain.view, this.chain.coastView,
      coastView, this.coast.mainTableView, this.clouds.buffer, FORMAT,
      { gridN: q.gridN, ribbonCells: q.ribbonCells, cell: q.cell, linearCells: q.linearCells, sampleCount: o.samples, accra,
        ...(o.aux ? { auxFormat: AUX_FORMAT } : {}) });
    this.foam.bind(this.ocean.uniform, this.waveField.texture, null, coastView, [
      { binding: 13, resource: accra.bedDetailView }, { binding: 14, resource: accra.bedRingView }, { binding: 16, resource: { buffer: this.accra } }]);
    this.filmFoam.bind(this.ocean.uniform, null, this.chain.view, null);
    this.ocean.chain = this.chain;
    this.ocean.bodies = [];
    this.cell = q.cell;
    this.blocks = gridBlocks(device, q.gridN, q.cell, q.linearCells);
    device.lost.then(() => { this.failed = true; });
  }

  /** The device and what every instance shares. null when the browser has no WebGPU (or no adapter): the caller falls
   *  back. */
  static async shared(): Promise<GpuShared | null> {
    if (!('gpu' in navigator) || typeof OffscreenCanvas === 'undefined') return null;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    device.addEventListener('uncapturederror', (e) => console.error('gpuocean', (e as GPUUncapturedErrorEvent).error.message));
    const base = `${import.meta.env.BASE_URL}water/`;
    // coverage ramp order (sparse lace, mid sheets, dense raft), as gpuocean loads them
    const foamPlates = await loadFoamPlates(device, ['foam_sparse.jpg', 'foam_mid.jpg', 'foam_dense.jpg'].map((f) => new URL(base + f, location.href)));
    return { device, noise: generateGravityNoiseSet(device), capNoise: generateCapillaryNoiseTexture(device), foamPattern: generateFoamPatternTexture(device), foamPlates };
  }

  /** an instance, with the shader and pipeline errors of its making thrown rather than left to the console */
  static async create(shared: GpuShared, o: GpuOceanOptions): Promise<GpuOcean> {
    shared.device.pushErrorScope('validation');
    const ocean = new GpuOcean(shared, o);
    const err = await shared.device.popErrorScope();
    if (err) throw new Error(`gpuocean: ${err.message}`);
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

  private makeAuxTexture(): THREE.Texture {
    const tex = new THREE.Texture(this.auxCanvas as unknown as HTMLCanvasElement);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.internalFormat = 'RGBA8';
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.flipY = false;
    tex.premultiplyAlpha = true;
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
    if (this.auxCanvas && this.auxTexture) {
      this.auxCanvas.width = w;
      this.auxCanvas.height = h;
      this.auxTexture.dispose();
      this.auxTexture = this.makeAuxTexture();
      this.auxBytes = 0;
    }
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
    const { bedDetail, bedRing, shore, level, reach, bedSlope, bedColor, calm, calmLook, calmBed } = this.o.scene, a = this.accraData;
    const rect = (o: number, g: Grid16 | null) => { const b = g?.bounds ?? [0, 0, 1, 1]; a[o] = b[0] - x; a[o + 1] = -b[3] - z; a[o + 2] = 1 / (g?.res ?? 1); a[o + 3] = g ? 1 : 0; };
    const bounds = (o: number, b: readonly number[]) => { a[o] = b[0] - x; a[o + 1] = -b[3] - z; a[o + 2] = b[2] - x; a[o + 3] = -b[1] - z; };
    rect(0, shore);
    rect(4, bedDetail);
    rect(8, bedRing);
    bounds(12, shore?.bounds ?? [0, 0, 0, 0]);
    bounds(16, bedDetail.bounds);
    a[20] = x; a[21] = z;
    rect(40, level);
    a[44] = reach; a[45] = bedSlope;
    a[48] = bedColor[0]; a[49] = bedColor[1]; a[50] = bedColor[2];
    a[52] = calmLook[0]; a[53] = calmLook[1]; a[54] = calmLook[2]; a[55] = calm ? 1 : 0;
    a[56] = calmBed[0]; a[57] = calmBed[1]; a[58] = calmBed[2];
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
    // (and always with the camera in the water: under the sea, it is all there is)
    this.dry = camera.position.y < 1 || this.o.scene.inView(camera) ? 0 : this.dry + 1;
    this.visible = this.dry < 8;
    if (!this.visible) return;
    const { device, params, ocean, chain, noise, capNoise, waveField, capField, foam, filmFoam } = this;
    const w = Math.max(4, Math.round(width * this.scale)), h = Math.max(4, Math.round(height * this.scale));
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
    a[38] = this.refl.sky; a[39] = this.refl.sun;
    a[46] = Number(params.edgeOffset ?? 0);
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
    // (inland water's surface is its body's level: the camera's depth is taken from there; NaN, none here)
    const lvlCam = this.o.scene.levelAt ? this.o.scene.levelAt(p.x, p.z) : 0;
    const camDepth = lvlCam === lvlCam ? sampleWaveHeight(eye[0], eye[2], noise, waveField, ocean.layerCache) - (eye[1] - lvlCam) : -1e9;
    this.camDepth = camDepth;
    const q = QUALITY[params.quality] ?? QUALITY.high;
    // (the deck lives in world coordinates: vendor/shaders/atmosphere.wgsl cloudShade)
    this.clouds.update(dt, params, [p.x, p.y, p.z], h, THREE.MathUtils.degToRad(camera.fov));
    // exactly once per frame: this advances the wave phases
    ocean.update(waveDt, params, noise, capNoise, this.viewProj, eye, this.sun, this.moon, camDepth, q.lodScale, q.maxLayers);

    // ---- which blocks of the grid are in view (the same blocks serve the surface and the floor under it)
    const runs = this.runs, blocks = this.blocks, bb = blocks.box, occupied = this.o.scene.occupied, [yMin, yMax] = this.o.scene.heights;
    runs.length = 0;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // (the vertex shader's snap of the grid's centre, in world coordinates; the margin covers the choppy displacement)
    const cx = Math.floor(eye[0] / this.cell + 0.5) * this.cell + ox, cz = Math.floor(eye[2] / this.cell + 0.5) * this.cell + oz, pad = 4;
    let nb = 0;
    for (let b = 0; b < BLOCKS * BLOCKS; b++) {
      this.box.min.set(cx + bb[b * 4] - pad, yMin, cz + bb[b * 4 + 1] - pad);
      this.box.max.set(cx + bb[b * 4 + 2] + pad, yMax, cz + bb[b * 4 + 3] + pad);
      if (!this.frustum.intersectsBox(this.box)) continue;
      if (occupied && !occupied(this.box.min.x, this.box.min.z, this.box.max.x, this.box.max.z)) continue;
      nb++;
      const f = blocks.first[b], k = runs.length;
      if (k && runs[k - 2] + runs[k - 1] === f) runs[k - 1] += blocks.count[b]; else runs.push(f, blocks.count[b]);
    }
    const low = p.y < NO_FLOOR_ABOVE && !this.skip.floor;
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
      if (!this.skip.foam) foam.render(encoder);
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
    // (with the surroundings reflected, the surface's second target too: single-sampled, as the game draws it)
    const envOn = this.env && this.auxContext !== null && ocean.envGridPipeline !== undefined && !targets.msaa;
    // (drawn the first frame it is on, then every envEvery frames)
    const env = envOn && (!this.envDrawn || ++this.envFrame % this.envEvery === 0);
    const pass = encoder.beginRenderPass({
      colorAttachments: [targets.msaa
        ? { view: targets.msaa.createView(), resolveTarget: frame, loadOp: 'clear', storeOp: 'discard', clearValue: { r: 0, g: 0, b: 0, a: 0 } }
        : { view: frame, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } },
      ...(env ? [{ view: this.auxContext!.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } } as GPURenderPassColorAttachment] : [])],
      depthStencilAttachment: { view: targets.depth.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 1 },
    });
    pass.setBindGroup(0, ocean.bindGroups[foam.index]);
    pass.setBindGroup(1, ocean.filmGroups[filmFoam.index]);
    pass.setPipeline(env ? ocean.envGridPipeline! : ocean.fillGridPipeline);
    drawGrid(pass);
    if (film > 0 && !this.skip.ribbon) {
      pass.setPipeline(env ? ocean.envRibbonPipeline! : ocean.fillRibbonPipeline);
      pass.setVertexBuffer(0, ocean.ribbonVertexBuffer);
      pass.setIndexBuffer(ocean.ribbonTriIndices, 'uint32');
      pass.drawIndexed(ocean.ribbonTriCount);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
    this.texture.needsUpdate = true;
    this.envDrawn = envOn && (env || this.envDrawn);
    if (env) { this.auxTexture!.needsUpdate = true; this.auxBytes = w * h * 4; }
    this.cpuMs += (performance.now() - t0 - this.cpuMs) * 0.05;
  }

  /** the beach slope the film runs on (the terrain's, above the waterline) */
  get slope(): number { return SLOPE; }

  /** for the god rays under it (composite.ts GodSource): its ripple field's five scrolled copies as this frame left them
   *  (uv offset x, y, weight, -: what gpuocean's capTex, and so its caustic web, is made of), its clock (the web's drift
   *  runs on it) and its sun (below the horizon at night) */
  get ripples(): Float32Array { return this.capField.data; }
  get clock(): number { return this.ocean.time; }
  get sunDir(): readonly number[] { return this.sun; }
}
