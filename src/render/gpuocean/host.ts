// The gpuocean renderer running inside the game (High and Ultra, where the browser has WebGPU). gpuocean is a WebGPU /
// WGSL project and the game is WebGL, and the two cannot share a framebuffer, so they run side by side: gpuocean's own
// code (vendor/, see its README) draws the sea on its own device into an offscreen canvas, with the game's camera, sun
// and coast, as linear radiance with a coverage mask in alpha; the canvas is then uploaded as a texture and composited
// into the game's HDR scene by depth, before its haze and grade (composite.ts).
// This file is gpuocean's src/main.js (the frame loop) refitted for that: no sky pass, land, island or boulders of its
// own, a floating origin (gpuocean's world was a few hundred metres across; Accra's coordinates reach 40 km, too
// coarse in 32-bit floats for its centimetre ripples), and the coast traced from the terrain's coast field
// (wasm/accra-sea coast.rs) in place of the authored one.
// What it adds for the game's sake is all about cost. gpuocean drew its whole camera-centred grid every frame, twice
// (the surface, and the sea floor for the refraction): here the grid is cut into blocks and only those in the view
// frustum are drawn; the floor is drawn at half the frame's size and not at all from high up, where its parallax is
// under a pixel; the foam and swash simulations rest while what they feed is out of sight; and nothing is rendered
// when no sea is in view. The shader's own savings are in vendor/shaders (marked ACCRA).
import * as THREE from 'three';
import type { CoastGrid } from '../../gen/terrainSampler';
import { fromHalf } from '../../gen/terrainMaps';
import { PORT } from './port';
import { FrameSums, SeaKernel, WAVES, frothPlates, gridMesh, initSea, noFroth, noiseHeights, noiseTextures, ribbonMesh, seaNoise, seaPictures, type FrothPlates, type GridMesh, type RibbonMesh, type SeaFrame, type WaterCells } from './sea';
import type { FrothMade } from './pictures';
import { WindSea } from './windsea';
import { foamSkin } from './foamSkin';
import { MOST_WAKES, Wakes } from './wake';
import { MAY, Programs } from './programs';
import { PipesAhead } from './pipesAhead';
import type { SeaMeshes } from './vendor/ocean';
import { SkyOnce } from './skyOnce';
import { SprayDrops } from './sprayDrops';
import { SurfColumns } from './surfColumns';
import { SLOPE } from './vendor/chain';
import { Clouds } from './vendor/clouds';
import { FoamSim } from './vendor/foam';
import { loadFoamPlates } from './vendor/noise';
import { Ocean } from './vendor/ocean';
import type { NoiseSet, OceanParams } from './vendor/types';
import { WaveField } from './vendor/waveField';
import atmosphereCode from './vendor/shaders/atmosphere.wgsl?raw';
import filmFoamCode from './vendor/shaders/filmfoam.wgsl?raw';
import foamCode from './vendor/shaders/foam.wgsl?raw';
import oceanCode from './vendor/shaders/ocean.wgsl?raw';
import waveCommonCode from './vendor/shaders/wave_common.wgsl?raw';
import skyOnceCode from './skyOnce.wgsl?raw';
import surfCode from './surf.wgsl?raw';
import frothCode from './froth.wgsl?raw';
import hullCode from './hull.wgsl?raw';
import rippleCode from './ripple.wgsl?raw';
import surfMeshCode from './surfMesh.wgsl?raw';
import wakeReadCode from './wakeRead.wgsl?raw';
import waveFieldCode from './vendor/shaders/wave_field.wgsl?raw';
import { GpuTimes, seaTimes } from './gpuTimes';

const GRAVITY = 9.81;
const CAP_DISPERSION = 1.5;
/** linear radiance with headroom, so the game's exposure and tone mapping see what gpuocean computed */
const FORMAT: GPUTextureFormat = 'rgba16float';
/** the surface's second target (its normal, roughness and foam for the reflection of the surroundings) */
const AUX_FORMAT: GPUTextureFormat = 'rgba8unorm';
/** the local frame's origin moves in steps of this (a whole number of foam-buffer texels and foam-plate tiles) */
const ORIGIN_STEP = 1000;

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
  /** where this water can show, as boxes (seaSeen.ts; Quality.seaHide), when that has changed since it was last asked; else null */
  boxes?(camera: THREE.PerspectiveCamera): Float32Array | null;
  /** whether the camera is in or beside one of those */
  by?(camera: THREE.PerspectiveCamera): boolean;
  /** inland water: the height of its surface at world (x, z), NaN where there is none (the camera's depth under it) */
  levelAt?(x: number, z: number): number;
  /** where there is any of this water, on a coarse grid: blocks of the surface over none are not drawn; null = any may */
  wet: WaterCells | null;
}

/** what the instances share: the device, the wave noise and the foam plates */
export interface GpuShared {
  device: GPUDevice;
  noise: NoiseSet;
  /** its heights, field after field, until they are handed over (waveNoise) */
  heights: Float32Array | null;
  /** the same noise in the module that samples it here (sea.ts) */
  seaNoise: ReturnType<typeof seaNoise>;
  capNoise: NoiseSet;
  /** its heights, until the god rays have their picture of them (index.ts) */
  capHeights: Float32Array | null;
  foamPattern: { texture: GPUTexture };
  /** the photographs of foam. (With the surf `skin`, which has them in its first channel: then they are not kept beside it) */
  foamPlates: Awaited<ReturnType<typeof loadFoamPlates>>;
  /** what the surf's foam and ripples are drawn from (froth.wgsl): made for the first water that has them */
  froth?: FrothPlates;
  /** the bytes of those, until they are on the device */
  frothMade: FrothMade | null;
  /** the surface's grid for the waters that are not drawn in pieces */
  grid?: GridMesh;
  /** `foamPlates` with their slopes beside them (foamSkin.ts): the same */
  skin?: Awaited<ReturnType<typeof loadFoamPlates>>;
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
  /** the look its shader is made for (Quality.surf; 0: as it was) */
  surf?: number;
  /** with the new look: how many pixels wide a cell of its meshes is to be (Quality.seaLod; 0: every cell is drawn) */
  lod?: number;
  /** and the wash on the beach worked out in a worker (Quality.seaWorker) */
  apart?: boolean;
  /** with the new look: how plainly the wash and what is far off are drawn (Quality.seaPlain, 0 to 1) */
  plain?: number;
  /** the most boats the water is kept out of (Quality.hulls; 0: it stands in them) */
  hulls?: number;
  /** whether it reads the rings the shore makes round whoever wades (Quality.shoreWater; setRipples) */
  ripples?: boolean;
  /** over 0: the wakes of the boats under way are drawn on it, with the new look (Quality.wakes; setWakes) */
  wakes?: number;
}

/** what the sky and the city do to the water this frame, for the new look (Quality.surf): the share of the sun that comes
 *  through the cloud, the rain (0 to 1), the wind (m/s, and the way it blows as x, z). src/render/gpuocean/index.ts `air` */
export interface SeaAir { sun: number; rain: number; wind: number; wx: number; wz: number }

/** the new look's own settings (the editor's Sea > Surface): how much the ripples differ from patch to patch, how much sand
 *  the wash carries; the foam's see-through rims, relief and bubbles, how much of the city's shadows shows on the water. All 0 to 1 */
export interface SurfLook { patches: number; sand: number; lace: number; relief: number; bubbles: number; shade: number; spray: number }
/** the beach under the water for the foam's passes, which have not surf.wgsl's tables (accraBeach): its plain shape does */
const FOAM_BEACH = (surf: boolean) => surf ? `
// (the waves that flood over the wash's foot are white themselves: they swallow none of its foam. filmfoam.wgsl)
const FILM_SWALLOWS: f32 = 0.0;
fn accraBeach(dw: f32, xz: vec2f) -> vec2f { return vec2f(max(dw * 0.06, -1.7), 1.0 - smoothstep(20.0, 45.0, dw)) * step(-58.0, dw); }
// how much the wind's own short waves draw the water together there (windsea.wgsl; 0: not at all, less: a crest). up: how high the
// long waves stand there, in heights of theirs: the short ones break where a long one lifts them, so the white lies along the crests
// one sees (counted the same everywhere it lay about in dots, 23 Dec 2026). ocean.wgsl surfaceNormal too
@group(0) @binding(27) var seaTex: texture_2d_array<f32>;
fn windFold(xz: vec2f, up: f32) -> f32 {
  // (no more of it is made: foamRests)
  if (u.foamScaleUnused > 1.5) { return 10.0; }
  let a = accra.sheets[0];
  let fold = textureSampleLevel(seaTex, samp, vec2f(xz.x * a.x + xz.y * a.y, xz.y * a.x - xz.x * a.y) * a.z + accra.sheets[1].xy, 3, 0.0).y - 1.0;
  return fold * mix(0.12, 0.55, smoothstep(0.2, 1.3, up)) - 0.08 * smoothstep(0.7, 1.7, up);
}
`
  : `
const FILM_SWALLOWS: f32 = 1.0;
fn windFold(xz: vec2f, up: f32) -> f32 { return 0.0; }
fn accraBeach(dw: f32, xz: vec2f) -> vec2f { return vec2f(dw * 0.035, (1.0 - smoothstep(20.0, 45.0, abs(dw))) * step(dw, 0.0)); }
`;
export const SURF_LOOK: Readonly<SurfLook> = { patches: 0.6, sand: 0.04, lace: 0.6, relief: 0.8, bubbles: 0.6, shade: 0.9, spray: 1 };
/** the eye nearer the water than this (m, under 0 over it) and there may be some before the picture: ocean.wgsl EYE_NEAR */
const EYE_NEAR = -0.95;
/** the block of boats (hull.wgsl; HEADER + MOST x HULL floats of wasm/accra-sea hull.rs) */
const HULL_BYTES = 483 * 4;
/** the drops of spray thrown up where lips come down, by Quality.surf (surfMesh.wgsl vs_spray: a square each, nothing kept) */
const SPRAY = [0, 0, 4500, 12000];

/** with the new look gpuocean's own layers are the four longest: the wind's waves (windsea.ts) carry on from there, in as much as the
 *  params ask for more than these */
const LONG_LAYERS = 4;
/** the still depths (m) over which the sea's bed passes from the game's own ground to gpuocean's flat one, a look each
 *  (Quality.surf): 1, 2, 3 */
export const BED_SEEN: readonly (readonly [number, number])[] = [[0, 0], [3.2, 4.8], [4.6, 7.4], [6, 9.5]];

/** the pale sand of the sea's bed (water/bedGlsl.ts seaBedCol: 0.62, 0.55, 0.4) as the game's light leaves it, in this
 *  sea's own units: the two are laid side by side where the shader's flat floor takes over from the host's ground, and with
 *  the bare colour the sea turned from pale turquoise to green there. Fitted on the page against the drawn bed at depths of
 *  1 to 2.4 m, in sun and under cloud, and then taken down with it (surfGlsl.ts seaBack: 0.86 for 1.6; 23 Dec 2026) */
const BED_PALE = [0.62, 0.457, 0.414] as const;

/** seconds the wakes' picture is kept after the last boat near */
const WAKES_KEPT = 20;

/** the film's columns along the shore (MAIN_COLS in vendor/shaders), the rows of its foam that are read */
const FILM_ROWS = 160;

interface Targets { depth: GPUTexture; msaa: GPUTexture | null; refrColor: GPUTexture; refrDepth: GPUTexture }

/** above this height over the sea the floor's refraction is not drawn: its parallax is under a pixel, and the surface
 *  shader falls back to the same floor without it */
const NO_FLOOR_ABOVE = 260;

export class GpuOcean {
  /** look-dev: gpuocean's parameters, read every frame */
  readonly params: OceanParams;
  /** the new look's own settings, read every frame */
  readonly look: SurfLook = { ...SURF_LOOK };
  /** the weather over it, set by the page before render (Quality.surf) */
  readonly air: SeaAir = { sun: 1, rain: 0, wind: 4.5, wx: 0.57, wz: -0.82 };
  /** how far the wind has carried the ruffled patches (m) */
  private readonly drift = [0, 0];
  /** how far the camera is under the waves' surface (m; negative in the air), as of the last render */
  camDepth = -1e9;
  /** the sea bed's heights near the city (the scene's bedDetail; null for the inland water's instance) */
  private bedTex: GPUTexture | null = null;
  /** and beyond it (the scene's bedRing) */
  private bedRingTex: GPUTexture | null = null;
  /** inland water: the distance to its banks (the scene's shore), which the editor's hidden bodies are written into */
  private shoreTex: GPUTexture | null = null;

  /** the wave noise the layers scroll (the same for every instance), for what floats (src/gen/place/buoy.ts). Handed over, not kept beside the
   *  module's own; asked for again, it is made again */
  waveNoise(): { size: number; heights: Float32Array[] } {
    const all = this.common.heights;
    this.common.heights = null;
    return { size: this.noise.size, heights: noiseHeights(this.noise.size, all) };
  }
  private readonly common: GpuShared;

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

  waveState(): { ox: number; oz: number; copies: Float32Array; layers: Float32Array; surf?: Float64Array; wind?: Float64Array } {
    const ls = this.ocean.layerCache as unknown as { dx: number; dz: number; invL: number; amp: number; su: number; sv: number }[];
    const layers = new Float32Array(ls.length * 6);
    ls.forEach((l, i) => layers.set([l.dx, l.dz, l.invL, l.amp, l.su, l.sv], i * 6));
    return { ox: this.origin[0], oz: this.origin[1], copies: this.waveField.data.slice(), layers, ...(this.surfy ? { surf: this.sea.surfState() } : {}), ...(this.windSea ? { wind: this.windSea.now.slice() } : {}) };
  }

  /** the same waves for whoever is in the water, written each frame into `out` from `o` on (src/game/seaFeed.ts; wasm/accra-phys water/sea.rs WAVE_ROW):
   *  how many layers, the origin, the copies, the layers. And the surf's and the wind's (4 and 12: SURF, WIND), where the water has them */
  tellWaves(out: Float64Array, o: number): void {
    const ls = this.ocean.layerCache as unknown as { dx: number; dz: number; invL: number; amp: number; su: number; sv: number }[], c = this.waveField.data;
    out[o] = ls.length; out[o + 1] = this.origin[0]; out[o + 2] = this.origin[1];
    for (let k = 0; k < c.length; k++) out[o + 3 + k] = c[k];
    // (the shaders read the frame's picture of the waves between its texels' middles, wasm/accra-sea waves.rs between their corners: half a texel, 0.45 m of the
    // longest waves, and up to 15 cm of height, 25 Dec 2026. Told moved by it; if waves.rs comes to read as they do, this goes)
    const half = 0.5 / this.noise.size;
    for (let k = 0, q = o + 3 + 20; k < ls.length; k++, q += 6) { const l = ls[k]; out[q] = l.dx; out[q + 1] = l.dz; out[q + 2] = l.invL; out[q + 3] = l.amp; out[q + 4] = l.su - half; out[q + 5] = l.sv - half; }
  }
  tellSurf(out: Float64Array, surf: number, wind: number): void { if (this.surfy) out.set(this.sea.surfState(), surf); if (this.windSea) out.set(this.windSea.now, wind); }
  /** how they lean (ocean.wgsl sampleWaves `disp`): choppiness, the lean of tall crests (x, z), 1 over their height, their number a metre */
  tellLean(out: Float64Array): void {
    const p = this.params as unknown as { choppiness: number; amplitude: number; wavelength: number }, s = this.ocean.sums;
    out[0] = p.choppiness; out[1] = s?.[112] ?? 0; out[2] = s?.[113] ?? 0; out[3] = 1 / Math.max(p.amplitude, 0.01); out[4] = (2 * Math.PI) / p.wavelength;
  }
  /** its fields a place is looked up in, and what the calm one is taken times: how far off the shore, how sheltered (scenes.ts) */
  get fields(): { shore: WaterScene['shore']; calm: WaterScene['calm']; calmBy: number } { const s = this.o.scene; return { shore: s.shore, calm: s.calm, calmBy: s.calmLook[2] }; }

  /** the boats near the camera (../water/floats.ts): the block of numbers hull.wgsl reads, and how many are in it */
  setHulls(block: Float32Array, n: number): void {
    this.accraData[167] = n;
    // (a hull: 60 numbers after a head of three; her middle, and at the ninth her circle. Foam lies to a metre round her, and the waves there stand up)
    const b = this.seaFrame.boats;
    b.fill(0);
    for (let k = 0; k < n; k++) { const a = 3 + k * 60, o = k * 4; b[o] = block[a]; b[o + 1] = block[a + 1]; b[o + 2] = block[a + 2]; b[o + 3] = block[a + 8] + 3; }
    if (n > 0 && this.o.hulls) this.device.queue.writeBuffer(this.hullBuffer, 0, block as Float32Array<ArrayBuffer>);
  }
  private readonly hullBuffer: GPUBuffer;
  /** the wakes of the boats under way near the camera (../water/boatRuns.ts), for the next `render`: wake.ts set */
  setWakes(trail: Float32Array, tiles: Float64Array, n: number, boxes: Float64Array): void {
    if (this.failed || !this.wakeKit) return;
    if (n > 0 && !this.wakes) { this.wakes = new Wakes(this.device, this.o.wakes); this.ocean.setWakes({ view: this.wakes.view, high: this.wakes.highView }); }
    this.wakes?.set(trail, tiles, n);
    // (and what of the water they lie on: wasm/accra-sea run.rs)
    const w = this.seaFrame.wakes, m = (this.wakes?.count ?? 0) * 16;
    for (let k = 0; k < 64; k++) w[k] = k < m ? boxes[k] : 0;
  }
  /** their picture, some 13 MB: there while a boat goes near, and WAKES_KEPT s after */
  private wakes: Wakes | null = null;
  private wakesIdle = 0;
  /** one that has let go of its picture: its programs are compiled with the sea, not when the first boat comes */
  private readonly wakeKit: Wakes | null = null;

  /** the wash as numbers (docs/research/sea-shore/CONTRACT.md, "the sea block"; read by wasm/accra-sea/src/read.rs): this
   *  frame's, a view of the module's memory, to be copied by whoever keeps it. Made only while it is asked for */
  block(on: boolean): Float32Array | null { return this.failed ? null : this.sea.block(on); }

  /** the level of the water as it is drawn at (x, z) (three.js), m over the mean sea, as of the last render: its waves, the surf and
   *  the tide. For what is thrown up off it, asked once when that is made. In the wash `block` has it */
  levelAt(x: number, z: number): number { return this.failed ? this.tide : this.sea.level(x, z, this.surfy ? this.offShore(x, z) : NaN, this.calmAt(x, z)); }

  /** the device the sea is drawn on, for what makes a picture the sea reads (src/render/shore/ripples.ts). What it submits
   *  before `render` is in this frame */
  get gpu(): GPUDevice { return this.device; }
  /** the rings round whoever wades (ripple.wgsl): an rgba16float picture (height in m, its slope along x and z, foam 0 to 1) and
   *  32 bytes (its corner in the world x, z, one over its side, how strong, four spare); null: none. Bound once, then written */
  setRipples(r: { view: GPUTextureView; uniform: GPUBuffer } | null): void { if (this.o.ripples && !this.failed) this.ocean.setRipples(r); }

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
  /** the second target is there to read at all (the new look reads its normals with nothing reflected too) */
  auxDrawn = false;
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
  /** ms of the last frame's CPU side (the kernel, the uniforms, encoding) */
  cpuMs = 0;
  private readonly canvas: OffscreenCanvas;
  private readonly context: GPUCanvasContext;
  private readonly noise: NoiseSet;
  private readonly capNoise: NoiseSet;
  /** the sums of both fields and of the layers, a frame's in one call (sea.ts) */
  private readonly sums = new FrameSums();
  private readonly waveField: WaveField;
  private readonly capField: WaveField;
  private readonly foam: FoamSim;
  private readonly filmFoam: FoamSim;
  private readonly clouds: Clouds;
  private readonly ocean: Ocean;
  /** the wash, the waterline, the waves' height and the blocks in view, in Rust (sea.ts) */
  readonly sea: SeaKernel;
  private readonly accra: GPUBuffer;
  private readonly accraData = new Float32Array(88 + WAVES * 4 + 56);
  /** how many pixels wide a cell of the surface's meshes is to be with the surf (Quality.seaLod; 0: every cell is drawn) */
  lod = 0;
  /** how far those may grow where that is not seen (Quality.seaPlain). What of it is in the shader stays as the sea was made */
  plain = 0;
  /** the water as it is seen from in it, for the surface's underside (composite.ts under() writes it: the light it gives back and how fast
   *  the daylight goes with depth, then what a ray loses a metre) */
  readonly inWater = new Float32Array(8);
  /** whether the surface tells its underside by itself (composite.ts uPort) */
  get port(): boolean { return this.surf > 0; }
  /** the wind's own short waves (windsea.ts), with the new look */
  private readonly windSea: WindSea | null = null;
  /** the surf, for the new look (Quality.surf): the tide now, m over the mean sea */
  tide = 0;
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
  readonly skip = { floor: false, foam: false, ribbon: false, sheet: false };
  /** which of its parts show (the sea's: src/render/water/seaParts.ts, the editor's eyes; an inland instance has all).
   *  None of the surface: no frame at all. No foam: its two simulations do not run and no foam is read. No bed, or no
   *  water to see it through: no floor pass. No reflections: no second target */
  show: Readonly<{ water: boolean; foam: boolean; reflections: boolean; bed: boolean; surface: boolean }> = { water: true, foam: true, reflections: true, bed: true, surface: true };
  /** look-dev: reflect gpuocean's own sky (Preetham, and its cloud deck if `params.cloudCover` > 0) instead of the game's */
  ownSky = false;
  /** how much of the sky's reflection and of the sun's glitter the surface shows (the editor's reflection switches;
   *  1 is gpuocean's own; vendor ocean.wgsl, accra.frame.zw): a uniform each, nothing compiled */
  readonly refl = { sky: 1, sun: 1 };
  private targets: Targets | null = null;
  private floorPass: GPURenderPassDescriptor | null = null;
  private surfacePass: { own: GPURenderPassColorAttachment; second: GPURenderPassColorAttachment; plain: GPURenderPassDescriptor; env: GPURenderPassDescriptor } | null = null;
  /** frames in a row with none of the surface shown */
  private idle = 0;
  readonly origin: [number, number] = [NaN, NaN];
  /** with the surf, the triangles of the meshes' pieces (wasm/accra-sea lod.rs); without it the grid, which all such waters share, and by a coast the ribbon */
  private readonly index: GPUBuffer | null = null;
  private readonly grid: GridMesh | null = null;
  private readonly ribbon: RibbonMesh | null = null;
  /** how many draws the grid took, last time */
  private gridDraws = 0;
  /** the surf's own mesh (surfMesh.wgsl), a strip a wave: drawn while the film is, so near the shore only */
  /** and what the rows of each of its columns have alike, worked out once a frame before it is drawn */
  private columns: SurfColumns | null = null;
  /** the drops of spray, each worked out once before they are drawn */
  private thrown: SprayDrops | null = null;
  /** the sky's state, once a frame */
  private readonly skyOnce: SkyOnce;
  /** the surface's program for what there is in a frame (with the surf) */
  readonly programs: Programs | null = null;
  /** drops of spray this frame */
  private get drops(): number { return this.sheetOn && this.show.foam && this.show.water ? Math.round(SPRAY[Math.min(3, this.surf)] * Math.min(1, Math.max(0, this.look.spray))) : 0; }
  private get sheetOn(): boolean { return this.surfy && !this.skip.sheet && this.sea.sheet > 0 && this.sea.strips > 0; }
  /** drawn last frame: grid blocks out of 16 x 16, and whether the floor was */
  readonly drawn = { blocks: 0, floor: false, ribbon: false };
  /** frames since water was last found in view (the scene's inView) */
  private dry = 0;
  /** false while the water is out of view: nothing was rendered, and the pass has nothing to composite */
  visible = true;
  private readonly m = new THREE.Matrix4();
  private readonly t = new THREE.Matrix4();
  private readonly viewProj = new Float32Array(16);
  /** what the module is told of a frame (kept: nothing is made each frame) */
  private readonly seaFrame: SeaFrame = { dt: 0, waveDt: 0, depth: 0, camera: new THREE.Vector3(), filmRange: 0, filmRadius: 0, level: 0, yMin: 0, yMax: 0, viewProj: this.m.elements, copies: new Float32Array(20), layers: [], tide: 0, off: NaN, calm: 0, sheet: true, boats: new Float64Array(32), wakes: new Float64Array(64), px: 0, lod: 0, plain: 0, wind: null };
  private readonly eye = [0, 0, 0];
  private readonly at = [0, 0, 0];
  private readonly sun = [0, 1, 0];
  private readonly moon = [0, -1, 0];

  private readonly device: GPUDevice;

  constructor(shared: GpuShared, private readonly o: GpuOceanOptions) {
    const { device, foamPattern } = shared, scene = o.scene;
    this.device = device;
    this.common = shared;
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
    // (the sea's bed is on the device, and nothing here reads its heights again: 7 MB. Its new ones come whole, setBeds)
    if (!scene.level) scene.bedDetail.data = scene.bedRing.data = new Uint16Array(0);
    this.sea = new SeaKernel(device, shared.seaNoise, q, scene.coast, scene.wet, this.surfy, o.apart);
    this.hullBuffer = device.createBuffer({ size: o.hulls ? HULL_BYTES : 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const bare = this.surfy ? null : noFroth(device);
    // (what makes pipelines is given a device that has them made off the thread that draws: pipesAhead.ts; seated in `create`)
    const ahead = (this.ahead = new PipesAhead(device)).device;
    if (this.surfy) this.windSea = new WindSea(ahead);
    if (this.surfy && o.wakes) (this.wakeKit = new Wakes(device, o.wakes)).dispose();
    const lod = this.surfy ? this.sea.lod() : null;
    if (lod) { this.columns = new SurfColumns(ahead, lod.along); this.thrown = new SprayDrops(ahead, SPRAY[Math.min(3, o.surf ?? 0)]); }
    this.lod = o.lod ?? 0; this.plain = o.plain ?? 0;
    this.skyOnce = new SkyOnce(ahead);
    const accra = { sky: this.skyOnce.buffer, columns: this.columns?.buffer ?? null, along: this.columns?.along ?? null, drops: this.thrown?.drops ?? null, dropList: this.thrown?.list ?? null, bedDetailView, bedRingView, buffer: this.accra, levelView: grid(scene.level),
      calmView: grid(scene.calm), surfView: this.sea.surfView, placeView: this.sea.placeView, hulls: this.hullBuffer,
      froth: bare ?? (shared.froth ??= frothPlates(device, shared.frothMade!)), windSea: this.windSea?.view ?? bare!.mats, wakes: this.wakeKit !== null };
    if (shared.froth) shared.frothMade = null;
    if (this.surfy && !shared.skin) {
      shared.skin = foamSkin(device, shared.foamPlates);
      shared.foamPlates.texture.destroy();
      shared.foamPlates = shared.skin;
    }

    // from here on, gpuocean's main() (src/main.js); the noise is the same for every instance, the fields it is
    // scrolled into are each instance's own (they move at its own waves' speed)
    this.noise = shared.noise;
    this.capNoise = shared.capNoise;
    this.waveField = new WaveField(device, waveFieldCode, this.noise);
    this.capField = new WaveField(device, waveFieldCode, this.capNoise);
    const beach = FOAM_BEACH(this.surfy);
    this.foam = new FoamSim(device, waveCommonCode + beach + foamCode);
    this.filmFoam = new FoamSim(device, waveCommonCode + beach + filmFoamCode, [128, 256]);
    this.clouds = new Clouds(device);
    this.ocean = new Ocean(ahead, atmosphereCode + waveCommonCode + skyOnceCode + surfCode + hullCode + rippleCode + frothCode + wakeReadCode + oceanCode + (this.surfy ? surfMeshCode : ''), this.waveField.texture, this.capField.texture,
      this.foam.views, this.filmFoam.views, foamPattern, shared.foamPlates, this.sea.view, this.sea.coastView,
      coastView, this.sea.tableView, this.clouds.buffer, FORMAT,
      { gridN: q.gridN, ribbonCells: q.ribbonCells, cell: q.cell, linearCells: q.linearCells, sampleCount: o.samples, accra, ownIndices: true, lod: this.surfy, clip: this.surfy && device.features.has('clip-distances'), surf: o.surf ?? 0, hulls: o.hulls ?? 0, ripples: !!o.ripples, plain: this.surfy ? o.plain ?? 0 : 0, sheet: this.surfy,
        ...(o.aux ? { auxFormat: AUX_FORMAT } : {}) });
    this.foam.bind(this.ocean.uniform, this.waveField.texture, null, coastView, [
      { binding: 13, resource: accra.bedDetailView }, { binding: 14, resource: accra.bedRingView }, { binding: 16, resource: { buffer: this.accra } },
      ...(this.windSea ? [{ binding: 27, resource: this.windSea.view }] : [])]);
    this.filmFoam.bind(this.ocean.uniform, null, this.sea.view, null);
    this.ocean.chain = this.sea.wash;
    this.ocean.tableRange = this.sea.tableRange;
    this.ocean.bodies = [];
    if (lod) this.index = lod.index;
    else {
      if (shared.grid?.n !== q.gridN || shared.grid.cell !== q.cell) shared.grid = gridMesh(device, q.gridN, q.cell);
      this.grid = shared.grid;
      if (scene.coast) this.ribbon = ribbonMesh(device, q.ribbonCells, q.gridN, q.cell, q.linearCells);
    }
    this.columns?.bind(this.ocean);
    this.thrown?.bind(this.ocean);
    this.skyOnce.bind(this.ocean);
    if (this.surfy) this.programs = new Programs(this.ocean, (o.wakes ?? 0) > 0, (o.hulls ?? 0) > 0, () => this.failed);
    device.lost.then(() => { this.failed = true; });
    this.times = seaTimes.want && device.features.has('timestamp-query') ? new GpuTimes(device) : null;
  }
  private ahead: PipesAhead | null;
  /** what each pass takes on the card, where it was asked for (gpuTimes.ts; the surf page's settings pane) */
  readonly times: GpuTimes | null;

  /** The device and what every instance shares; `surf`: with what the new look is drawn from. null when the browser has no WebGPU
   *  (or no adapter): the caller falls back. */
  static async shared(surf = false): Promise<GpuShared | null> {
    if (!('gpu' in navigator) || typeof OffscreenCanvas === 'undefined') return null;
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;
    // (clip-distances: the card cuts the sea's meshes off at their ends, vendor/ocean.js `clipped`; without it the shader does, for some milliseconds)
    const want = (['clip-distances', ...(seaTimes.want ? ['timestamp-query'] : [])] as GPUFeatureName[]).filter((k) => adapter.features.has(k));
    const device = await adapter.requestDevice({ requiredFeatures: want });
    device.addEventListener('uncapturederror', (e) => console.error('gpuocean', (e as GPUUncapturedErrorEvent).error.message));
    const base = `${import.meta.env.BASE_URL}water/`, module = initSea(), pictures = seaPictures({ noise: true, froth: surf });
    // coverage ramp order (sparse lace, mid sheets, dense raft), as gpuocean loads them
    const foamPlates = await loadFoamPlates(device, ['foam_sparse.jpg', 'foam_mid.jpg', 'foam_dense.jpg'].map((f) => new URL(base + f, location.href)));
    await module;
    const { noise, froth } = await pictures, { heights, rippleHeight } = noise!, size = noise!.numbers[0];
    return { device, ...noiseTextures(device, noise!), heights, capHeights: rippleHeight, seaNoise: seaNoise({ size, heights: noiseHeights(size, heights) }), foamPlates, frothMade: froth };
  }

  /** an instance, with the shader and pipeline errors of its making thrown rather than left to the console */
  static async create(shared: GpuShared, o: GpuOceanOptions): Promise<GpuOcean> {
    shared.device.pushErrorScope('validation');
    const ocean = new GpuOcean(shared, o);
    const err = await shared.device.popErrorScope();
    if (err) throw new Error(`gpuocean: ${err.message}`);
    await ocean.ahead!.seat([ocean.ocean, ocean.windSea, ocean.columns, ocean.thrown, ocean.skyOnce]);
    ocean.ahead = null;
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
    const share = this.surf > 0 ? 0 : this.o.refraction, rw = Math.max(2, Math.round(w * share)), rh = Math.max(2, Math.round(h * share));
    const make = (format: GPUTextureFormat, usage: number, sampleCount: number) => d.createTexture({ size: [w, h], format, sampleCount, usage });
    this.targets = {
      depth: make('depth24plus', GPUTextureUsage.RENDER_ATTACHMENT, n),
      msaa: n > 1 ? make(FORMAT, GPUTextureUsage.RENDER_ATTACHMENT, n) : null,
      refrColor: d.createTexture({ size: [rw, rh], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }),
      refrDepth: d.createTexture({ size: [rw, rh], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT }),
    };
    this.accraData[36] = w; this.accraData[37] = h;
    const { refrColor, refrDepth, depth, msaa } = this.targets, clear = { loadOp: 'clear', clearValue: { r: 0, g: 0, b: 0, a: 0 } } as const, floor = refrColor.createView();
    this.ocean.setRefractionTarget(floor);
    // (what the two passes draw into, told once: only the canvases' own pictures are others every frame)
    this.floorPass = { colorAttachments: [{ view: floor, storeOp: 'store', ...clear }],
      depthStencilAttachment: { view: refrDepth.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 1 } };
    const own: GPURenderPassColorAttachment = { view: msaa ? msaa.createView() : floor, storeOp: msaa ? 'discard' : 'store', ...clear }, second: GPURenderPassColorAttachment = { view: floor, storeOp: 'store', ...clear };
    const depthStencilAttachment: GPURenderPassDepthStencilAttachment = { view: depth.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 1 };
    this.surfacePass = { own, second, plain: { colorAttachments: [own], depthStencilAttachment }, env: { colorAttachments: [own, second], depthStencilAttachment } };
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

  /** the look its shader was made for (Quality.surf) */
  get surf(): number { return this.o.surf ?? 0; }
  /** with waves that break on the shore: the new look over a sea with a coast */
  private get surfy(): boolean { return this.surf > 0 && this.o.scene.coast !== null; }
  /** the beaches' beds (../water/beach.ts beachRow) */
  setBeach(row: Float64Array): void { if (this.surfy) this.sea.setBeach(row); }
  /** whose waves are at the camera: the drawn surf's number (beachOf surf), -1 the coast's own, -2 not known yet (swell.rs state) */
  surfWhose(): number { return this.surfy ? this.sea.surfState()[6] ?? -2 : -2; }
  /** the map of places near the camera, for the terrain's own bed (terrain.ts setShore) */
  /** the water look the camera is in, under water (sea.ts look) */
  get lookIn(): Float64Array | null { return this.sea.look; }
  get shoreMap(): { mapMade: number; mapX: number; mapY: number; mapSide: number; mapWide: number; mapBytes(): Uint8Array; ownBed(): Float64Array } | null { return this.surfy ? this.sea : null; }

  /** how far off the shore (x, z) (three.js) is (m, less than 0 on land; NaN: not known), as the shaders read it */
  offShore(x: number, z: number): number {
    const c = this.o.scene.shore;
    if (!c) return NaN;
    const fx = (x - c.bounds[0]) / c.res - 0.5, fy = (z + c.bounds[3]) / c.res - 0.5, i = Math.floor(fx), j = Math.floor(fy);
    if (!(i >= 0 && j >= 0 && i < c.w - 1 && j < c.h - 1)) return NaN;
    const tx = fx - i, ty = fy - j, o = j * c.w + i, d = c.data;
    return -((fromHalf(d[o]) * (1 - tx) + fromHalf(d[o + 1]) * tx) * (1 - ty) + (fromHalf(d[o + c.w]) * (1 - tx) + fromHalf(d[o + c.w + 1]) * tx) * ty);
  }

  /** the new look's numbers this frame: the weather, the patches the wind carries, the waves it raises */
  private weather(dt: number, camera: THREE.PerspectiveCamera, high: number): void {
    const a = this.accraData, w = this.air, k = this.look, seen = BED_SEEN[Math.min(3, this.surf)], d = this.drift;
    d[0] += w.wx * w.wind * 0.35 * dt; d[1] += w.wz * w.wind * 0.35 * dt;
    a[60] = seen[0]; a[61] = seen[1]; a[62] = k.patches; a[63] = k.sand;
    a[64] = w.sun; a[65] = w.rain; a[66] = Math.min(2.2, Math.max(0.15, w.wind / 4.5)) * (1 + 0.5 * w.rain);
    // (fair-weather clouds, as many as the sky ever has over this coast, up to all of it)
    a[67] = Math.min(1, 0.34 + 0.7 * (1 - w.sun));
    a[75] = this.sea.laid;
    a[68] = w.wx; a[69] = w.wz; a[70] = d[0]; a[71] = d[1];
    a[72] = k.lace; a[73] = k.relief; a[74] = k.bubbles;
    // (the slopes of wind-raised water go up as the root of the wind: Cox and Munk, 1954. The clock: as the ocean's update leaves it)
    if (!this.windSea) return;
    const p = this.params, clock = this.ocean.time + dt * Number(p.windSpeed ?? 1), more = Math.min(1, Math.max(0, (Number(p.layers) - LONG_LAYERS) / LONG_LAYERS));
    this.windSea.update(clock, Number(p.ripple) * Math.sqrt(a[66]), Math.sqrt(more), Math.max(0.1, Number(p.rippleScale) / 0.5), w.wx, w.wz, this.origin[0], this.origin[1], this.finest(camera, high));
    a.set(this.windSea.sheets, 88 + WAVES * 4);
  }

  /** how wide a pixel is (m, the root of what it covers) on the nearest flat water in the picture, `high` m under the eye: it is so where the picture
   *  looks down the most, which is at a corner. 0 by the water or in it, and where only what stands up from it can be seen */
  private finest(camera: THREE.PerspectiveCamera, high: number): number {
    const m = camera.matrixWorld.elements, e = camera.projectionMatrix.elements, down = Math.abs(m[1] / e[0]) + Math.abs(m[5] / e[5]) + m[9];
    return high > 0 && down > 0 ? high / (0.5 * this.canvas.height * e[5] * down * Math.sqrt(down)) : 0;
  }

  /** the frame of reference follows the camera in whole kilometres; everything held in local coordinates moves with it */
  private setOrigin(x: number, z: number): void {
    const [ox, oz] = this.origin;
    this.origin[0] = x; this.origin[1] = z;
    this.ocean.origin = [x, z];
    if (this.ocean.foamC && !Number.isNaN(ox)) { this.ocean.foamC[0] -= x - ox; this.ocean.foamC[1] -= z - oz; }
    // (the waterline's table and the wash's columns hold local positions)
    this.sea.setOrigin(x, z);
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
    // (with the new look the flat bed far out is the colour of the ground it carries on from: water/bedGlsl.ts seaBedCol)
    const bedC = this.surf > 0 && bedColor[0] > 0.8 ? BED_PALE : bedColor;
    a[48] = bedC[0]; a[49] = bedC[1]; a[50] = bedC[2];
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
    const t0 = performance.now(), show = this.show;
    // (none of the surface is shown: no frame; the camera's depth from the water's mean level. Hidden for a second, its
    // frame's textures are let go too, on both devices; the next frame shown makes them again at its size)
    if (!show.surface) {
      if (this.targets && this.canvas.width > 4 && ++this.idle > 60) this.resize(4, 4);
      this.visible = this.envDrawn = this.auxDrawn = false;
      const l = this.o.scene.levelAt ? this.o.scene.levelAt(camera.position.x, camera.position.z) : 0;
      this.camDepth = l === l ? l - camera.position.y : -1e9;
      return;
    }
    // nothing to do while the camera looks at land only (a few frames of grace, then the simulations simply pause)
    // (and always with the camera in the water: under the sea, it is all there is)
    // (nor while all of it in the view stands behind the city: `hidden`)
    this.dry = camera.position.y < 1 || (!this.hidden?.() && this.o.scene.inView(camera)) ? 0 : this.dry + 1;
    this.visible = this.dry < 8;
    if (!this.visible) return;
    const { device, params, ocean, sea, noise, capNoise, waveField, capField, foam, filmFoam } = this;
    const w = Math.max(4, Math.round(width * this.scale)), h = Math.max(4, Math.round(height * this.scale));
    this.idle = 0;
    if (w !== this.canvas.width || h !== this.canvas.height || !this.targets) this.resize(w, h);
    const targets = this.targets!;

    const p = camera.position;
    if (Number.isNaN(this.origin[0]) || Math.abs(p.x - this.origin[0]) > 0.8 * ORIGIN_STEP || Math.abs(p.z - this.origin[1]) > 0.8 * ORIGIN_STEP) {
      this.setOrigin(Math.round(p.x / ORIGIN_STEP) * ORIGIN_STEP, Math.round(p.z / ORIGIN_STEP) * ORIGIN_STEP);
    }
    const [ox, oz] = this.origin;
    const a = this.accraData;
    const g = 1 / Math.max(this.gain, 1e-3);
    if (sky && !this.ownSky) {
      a[28] = sky.top.r * g; a[29] = sky.top.g * g; a[30] = sky.top.b * g; a[31] = 1;
      a[32] = sky.horizon.r * g; a[33] = sky.horizon.g * g; a[34] = sky.horizon.b * g; a[35] = sky.glow * g;
    } else a[31] = 0;
    a[38] = show.reflections ? this.refl.sky : 0; a[39] = show.reflections ? this.refl.sun : 0;
    // (what the shader leaves out: accra.origin.z the water, .w the foam, accra.film.w the bed under it; 0 = shown)
    a[22] = show.water ? 0 : 1; a[23] = show.foam ? 0 : 1; a[27] = show.bed ? 0 : 1;
    a[46] = Number(params.edgeOffset ?? 0);
    // (6 m: what the highest waves stand over the tide)
    if (this.surf > 0) this.weather(params.pause ? 0 : dt, camera, p.y - this.tide - 6);
    // (the lagoons and rivers know of the rain alone)
    else a[65] = this.air.rain;

    // the game's projection is OpenGL's clip space (z in -1..1); gpuocean's is WebGPU's (0..1). Then the view, and the
    // shift into the local frame, multiplied in doubles
    const e = this.m.copy(camera.projectionMatrix).elements;
    // (by the water its near plane is the glass one looks through, PORT m from the eye, and where that cuts the waves is the waterline: at
    // the game's own a few centimetres off it was over in a frame, and the line one cell of the grid, dead straight)
    if (this.surf > 0 && this.camDepth > -4 && camera.near < PORT) {
      const f = e[14] / (e[10] + 1);
      e[10] = -(f + PORT) / (f - PORT); e[14] = -2 * f * PORT / (f - PORT);
    }
    for (let c = 0; c < 4; c++) e[c * 4 + 2] = 0.5 * (e[c * 4 + 2] + e[c * 4 + 3]);
    this.m.multiply(camera.matrixWorldInverse).multiply(this.t.makeTranslation(ox, 0, oz));
    this.viewProj.set(this.m.elements);
    const eye = this.eye;
    eye[0] = p.x - ox; eye[1] = p.y; eye[2] = p.z - oz;
    this.sun[0] = sunDir.x; this.sun[1] = sunDir.y; this.sun[2] = sunDir.z;
    // (gpuocean's full moon rides opposite the sun)
    this.moon[0] = -sunDir.x; this.moon[1] = -sunDir.y; this.moon[2] = -sunDir.z;

    // ---- from here on, gpuocean's frame() (src/main.js)
    const waveDt = params.pause ? 0 : dt, q = QUALITY[params.quality] ?? QUALITY.high, most = this.windSea ? Math.min(LONG_LAYERS, q.maxLayers) : q.maxLayers, sums = this.sums;
    // (the two fields' copies and, for ocean.update below, the layers: the module has the last frame's of those till then, as it always had)
    sums.frame(waveDt, params, Math.min(Math.round(params.layers), most), noise.wavesPerTile, capNoise.wavesPerTile, CAP_DISPERSION, ox, oz);
    waveField.take(sums.waves);
    capField.take(sums.ripples);
    // the waterline's table, the wash along it (while the camera is near enough to see it: it rests otherwise), which side
    // of the surface the camera is on, in metres (the game keeps it above; negative in air; inland water's surface is its
    // body's level: NaN, none here), and which blocks of the grid are in view (the same serve the surface and the floor)
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const scene = this.o.scene, f = this.seaFrame;
    f.dt = dt; f.waveDt = waveDt; f.depth = params.depth; f.camera = p; f.filmRange = this.filmRange; f.filmRadius = this.filmRadius;
    f.level = scene.levelAt ? scene.levelAt(p.x, p.z) : 0; f.yMin = scene.heights[0]; f.yMax = scene.heights[1];
    f.copies = waveField.data; f.layers = ocean.layerCache;
    const surfy = this.surfy;
    f.tide = surfy ? this.tide : 0; f.off = surfy ? this.offShore(p.x, p.z) : NaN; f.calm = surfy ? Math.min(1, this.calmAt(p.x, p.z) / Math.max(scene.calmLook[2], 1e-3)) : 0;
    f.wind = this.windSea?.now ?? null;
    f.px = 0.5 * h * camera.projectionMatrix.elements[5]; f.lod = this.lod; f.plain = this.plain; f.sheet = !this.skip.sheet;
    sea.frame(f);
    const film = sea.film, camDepth = (this.camDepth = sea.camDepth), runs = sea.runs;
    if (film > 0) { a[24] = sea.filmX; a[25] = sea.filmZ; }
    a[26] = film;
    if (surfy) {
      a[76] = this.tide; a[77] = sea.ease; a[78] = sea.period; a[79] = WAVES;
      a[80] = sea.place[0]; a[81] = sea.place[1]; a[82] = sea.place[2]; a[83] = this.sheetOn ? sea.sheet : 0; a[59] = sea.strip;
      a.set(sea.waves, 84);
      a[164] = this.drops; a[165] = sea.strips; a[166] = camera.projectionMatrix.elements[5];
      a.set(this.inWater, 88 + WAVES * 4 + 24);
      a[88 + WAVES * 4 + 48] = f.lod; a[88 + WAVES * 4 + 49] = f.px; a[88 + WAVES * 4 + 50] = f.plain;
      for (let i = 0; i < 4; i++) a[88 + WAVES * 4 + 52 + i] = sea.hulls[i] * a[36 + (i & 1)];
      // (the wakes' tiles, less this frame's origin)
      const w = this.wakes, at = 88 + WAVES * 4 + 32;
      if (w) for (let i = 0; i < MOST_WAKES; i++) {
        const on = i < w.count, o = at + i * 4, t = i * 3;
        a[o] = on ? w.tiles[t] - this.origin[0] : 0; a[o + 1] = on ? w.tiles[t + 1] - this.origin[1] : 0; a[o + 2] = on ? w.tiles[t + 2] : 0; a[o + 3] = on ? 1 : 0;
      }
    }
    device.queue.writeBuffer(this.accra, 0, a);
    // (the deck lives in world coordinates: vendor/shaders/atmosphere.wgsl cloudShade)
    const at = this.at;
    at[0] = p.x; at[1] = p.y; at[2] = p.z;
    this.clouds.update(dt, params, at, h, THREE.MathUtils.degToRad(camera.fov));
    const foamOn = !this.skip.foam && show.foam && waveDt > 0 && !(surfy && this.foamRests(waveDt, p.y - this.tide, f.off));
    // exactly once per frame: this advances the water's clock
    ocean.sums = sums.layers;
    ocean.update(waveDt, params, noise, capNoise, this.viewProj, eye, this.sun, this.moon, camDepth, q.lodScale, most);

    // (with the new look the shallows' bed is the game's own ground, behind the frame: no floor of its own)
    const low = p.y < NO_FLOOR_ABOVE && !this.skip.floor && show.water && show.bed && this.surf === 0;
    this.drawn.blocks = sea.blocks; this.drawn.floor = low; this.drawn.ribbon = film > 0 && !this.skip.ribbon;

    const encoder = device.createCommandEncoder(), times = this.times;
    if (times) { times.watch(encoder); times.next = 'waves'; }
    waveField.render(encoder);
    capField.render(encoder);
    if (times) times.next = 'wind sea';
    this.windSea?.render(encoder);
    if (times) times.next = 'wakes';
    this.wakes?.render(encoder);
    if (this.wakes && (this.wakesIdle = this.wakes.count ? 0 : this.wakesIdle + dt) > WAKES_KEPT) {
      ocean.setWakes(null);
      this.wakes.dispose();
      this.wakes = null;
      this.wakesIdle = 0;
    }
    if (times) times.next = 'breakers';
    this.skyOnce.render(encoder);
    if (this.sheetOn) this.columns!.render(encoder, sea.strips);
    // (none with the eye at the water: laid over the underside they would spoil what it says of itself)
    const drops = surfy && camDepth < -0.4 && sea.strips > 0 ? this.drops : 0;
    if (times) times.next = 'spray';
    if (drops > 0) this.thrown!.render(encoder, drops);
    if (times) times.next = 'foam';
    // while paused the decay factors are exp(0) = 1 but generation would keep pumping the accumulation to saturation;
    // the film's foam is only read on the ribbon
    if (waveDt > 0) {
      if (foamOn) foam.render(encoder);
      if (film > 0 && show.foam) filmFoam.render(encoder, FILM_ROWS);
    }
    // the sea floor, drawn first into its own linear target so the surface can refract it
    // (not with the new look, whose shader never reads it)
    if (this.surf === 0) {
    const refr = encoder.beginRenderPass(this.floorPass!);
    if (low) {
      refr.setBindGroup(0, ocean.refrBindGroups[foam.index]);
      refr.setBindGroup(1, ocean.filmGroups[filmFoam.index]);
      refr.setPipeline(ocean.refractPipeline!);
      this.drawGrid(refr);
    }
    refr.end();
    }
    // the surface: the open-sea grid, then the shore ribbon along the traced coast. Nothing else of gpuocean's scene is
    // drawn: where there is no water the frame stays transparent and the game's own picture shows.
    const frame = this.context.getCurrentTexture().createView();
    if (times) times.next = 'water';
    // (with the surroundings reflected, the surface's second target too: single-sampled, as the game draws it)
    // (and with the new look whatever is reflected: the game bends the ground seen through the water by this normal. Not with the eye more
    // than a metre under: every ray then ends in the water, and nothing reads it: composite.ts, uPort 2)
    const canAux = this.auxContext !== null && ocean.envGridPipeline !== undefined && !targets.msaa, wantEnv = this.env && show.reflections;
    const envOn = canAux && (this.surf > 0 ? camDepth <= 1 : wantEnv);
    // (drawn the first frame it is on, then every envEvery frames)
    const env = envOn && (!this.auxDrawn || ++this.envFrame % this.envEvery === 0);
    const into = this.surfacePass!;
    if (targets.msaa) into.own.resolveTarget = frame; else into.own.view = frame;
    if (env) into.second.view = this.auxContext!.getCurrentTexture().createView();
    const pass = encoder.beginRenderPass(env ? into.env : into.plain);
    pass.setBindGroup(0, ocean.bindGroups[foam.index]);
    pass.setBindGroup(1, ocean.filmGroups[filmFoam.index]);
    const grid = env ? ocean.envGridPipeline! : ocean.fillGridPipeline, ribbon = env ? ocean.envRibbonPipeline! : ocean.fillRibbonPipeline, shore = film > 0 && !this.skip.ribbon;
    if (surfy) {
      // (the three in pieces, wasm/accra-sea lod.rs. The surf's own first, then the wash's: the grid lies under both, and its pixels there are not shaded)
      const m = sea.meshes, own = m[0], open = m[1], wash = m[2], lips = m[3];
      pass.setVertexBuffer(0, sea.pieces);
      // (what there is in this frame; what a piece has of boats and their wakes its draw says)
      const c = this.clouds.data, may = (camDepth > EYE_NEAR ? MAY.port : 0) | (a[65] > 0 ? MAY.rain : 0) | (c[6] > 0 && c[19] > 0 ? MAY.deck : 0) | (a[84 + 4 * 4 + 3] >= 0.5 ? MAY.looks : 0)
        | (show.water && show.foam && show.bed ? 0 : MAY.hide) | (ocean.bodies.length ? MAY.bodies : 0) | (a[43] > 0.5 ? MAY.pond : 0) | (sea.own ? MAY.own : 0);
      this.programs!.begin(may, env);
      pass.setIndexBuffer(this.index!, 'uint16');
      if (this.sheetOn) this.drawPieces(pass, 0, own, 'surf');
      if (shore) this.drawPieces(pass, own + open, wash, 'wash');
      this.drawPieces(pass, own, open, 'grid');
      if (this.sheetOn) this.drawPieces(pass, own + open + wash, lips, 'lip');
    } else {
      pass.setPipeline(grid);
      this.drawGrid(pass);
      const r = this.ribbon;
      if (shore && r) {
        pass.setPipeline(ribbon);
        pass.setVertexBuffer(0, r.vertices);
        pass.setIndexBuffer(r.index, 'uint16');
        pass.drawIndexed(r.count, 1, 0, 0);
        pass.drawIndexed(r.count, 1, 0, r.half);
      }
    }
    if (drops > 0) { pass.setPipeline(env ? ocean.envSprayPipeline! : ocean.sprayPipeline!); pass.drawIndirect(this.thrown!.list, 0); }
    pass.end();
    times?.close(encoder);
    device.queue.submit([encoder.finish()]);
    times?.read();
    this.texture.needsUpdate = true;
    this.auxDrawn = envOn && (env || this.auxDrawn);
    this.envDrawn = this.auxDrawn && wantEnv;
    if (env) { this.auxTexture!.needsUpdate = true; this.auxBytes = w * h * 4; }
    this.cpuMs += (performance.now() - t0 - this.cpuMs) * 0.05;
  }

  /** the grid's blocks in view, in their runs: a run is cut where a row of blocks ends, for every row is the first one's triangles (sea.ts GridMesh) */
  private drawGrid(pass: GPURenderPassEncoder): void {
    const g = this.grid!, runs = this.sea.runs;
    pass.setVertexBuffer(0, g.vertices);
    pass.setIndexBuffer(g.index, 'uint16');
    this.gridDraws = 0;
    for (let k = 0; k < runs.length; k += 2) for (let first = runs[k], end = first + runs[k + 1]; first < end;) {
      const row = Math.floor(first / g.row), at = first - row * g.row, n = Math.min(end - first, g.row - at);
      pass.drawIndexed(n, 1, row === g.last ? g.row + at : at, row * g.corners);
      this.gridDraws++;
      first += n;
    }
  }
  /** `n` of the surf's draws from `from` on (sea.ts draws) */
  private drawPieces(pass: GPURenderPassEncoder, from: number, n: number, mesh: keyof SeaMeshes): void {
    if (n <= 0) return;
    const d = this.sea.draws;
    let now: GPURenderPipeline | null = null;
    for (let k = from * 5, to = (from + n) * 5; k < to; k += 5) {
      const p = this.programs!.take(d[k + 3])[mesh]!;
      if (p !== now) pass.setPipeline((now = p));
      pass.drawIndexed(d[k], d[k + 1], d[k + 2], 0, d[k + 4]);
    }
  }

  /** asked once a frame: whether the city hides all of this water from here (Quality.seaHide, seaSeen.ts); null: not asked */
  hidden: (() => boolean) | null = null;
  /** for that question: whether the camera is by this water, and the scene's boxes when they are new */
  bySea(camera: THREE.PerspectiveCamera): boolean { return this.o.scene.by?.(camera) ?? true; }
  seaBoxes(camera: THREE.PerspectiveCamera): Float32Array | null { return this.o.scene.boxes?.(camera) ?? null; }

  /** seconds since the camera is too high for the whitecaps' window, how high it was, and whether the window rests */
  private foamHigh = 0;
  private foamAt = 0;
  private foamSlept = false;
  /** Whether the whitecaps' picture rests this frame (with the surf). It lies 80 m round the camera, and its foam is read to 160 m from the eye, past
   *  which the water has its share of it by the numbers alone: from higher up, and over land with no sea within it, nothing of it is seen. High up it
   *  is let die down first (the glow of its bubbles in the water is seen from any height), and coming down it goes again seconds before it is read,
   *  for the foam to build up. `high`: m over the water, `off`: m off the shore (offShore) */
  private foamRests(dt: number, high: number, off: number): boolean {
    const o = this.ocean, p = this.params, soon = Math.max(0, (this.foamAt - high) / dt) * 8;
    this.foamAt = high;
    const up = high - soon > (this.foamHigh > 0 ? 210 : 240);
    this.foamHigh = up ? this.foamHigh + dt : 0;
    o.foamDown = up;
    const rests = off < (this.foamSlept ? -220 : -250) || this.foamHigh > 2 * Math.max(2, Number(p.foamLife) * Number(p.persistence));
    // (what lay in it lay elsewhere: the window starts empty, as it does where the camera is set down)
    if (this.foamSlept && !rests && o.foamC) o.foamC[0] += 1e5;
    return (this.foamSlept = rests);
  }

  /** what each part of the surface took in the last frame (the editor's What is here, read while its pane is open): its
   *  draws, triangles and the bytes held for it on both devices */
  counts(): Record<'water' | 'foam' | 'reflections', { draws: number; tris: number; bytes: number }> {
    let idx = this.sea.triangles * 3;
    const { runs, meshes: m } = this.sea, calls = this.surfy ? m[0] + m[1] + m[2] + m[3] : this.gridDraws;
    for (let k = 1; k < runs.length; k += 2) idx += runs[k];
    const on = this.visible && this.show.surface ? 1 : 0, passes = on * (this.drawn.floor ? 2 : 1), t = this.targets;
    // (the frame twice, here and on the game's side; the surface's depth; the floor's colour and depth)
    const px = this.canvas.width * this.canvas.height, floor = t ? t.refrColor.width * t.refrColor.height * 12 : 0;
    const sims = [this.foam, this.filmFoam].reduce((s, f) => s + (f as unknown as { textures: GPUTexture[] }).textures.reduce((b, x) => b + x.width * x.height * 8, 0), 0);
    const strip = on && this.drawn.ribbon;
    return {
      water: { draws: calls * passes, tris: (idx / 3) * passes + on * (this.wakes?.triangles ?? 0), bytes: px * 20 + floor + (this.windSea?.bytes ?? 0) + (this.wakes?.bytes ?? 0) + (this.columns?.bytes ?? 0) + (this.thrown?.bytes ?? 0) },
      // (with the surf the wash is among the water's)
      foam: { draws: strip && this.show.foam && !this.surfy ? 2 : 0, tris: strip && this.show.foam ? ((this.ribbon?.count ?? 0) / 3) * 2 : 0, bytes: sims },
      reflections: { draws: 0, tris: 0, bytes: this.envDrawn ? this.auxBytes * 2 : 0 },
    };
  }

  /** lets go of what it alone holds: the module's memory for it, its meshes and the game's textures of its frame (the grid is every water's) */
  dispose(): void {
    this.failed = true;
    this.sea.dispose();
    this.sums.dispose();
    this.index?.destroy();
    this.ribbon?.vertices.destroy();
    this.ribbon?.index.destroy();
    this.windSea?.dispose();
    this.wakes?.dispose();
    this.columns?.dispose();
    this.thrown?.dispose();
    this.skyOnce.dispose();
    this.texture.dispose();
    this.auxTexture?.dispose();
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
