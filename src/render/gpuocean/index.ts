// gpuocean in the game (High and Ultra): its own chunk, fetched only when the quality asks for it and the post chain
// is there to composite into. See host.ts (the renderer), scenes.ts (the sea and the inland water as it sees them),
// inland.ts (the inland water's looks) and composite.ts (the pass that lays the sea's frame over the scene; the inland
// water's is laid on by the terrain).
import { hullUniforms } from '../water/hullGlsl';
import * as THREE from 'three';
import { EffectPass, type EffectComposer, type Pass } from 'postprocessing';
import type { TerrainData } from '../../gen/terrainSampler';
import type { GroundTerrain } from '../../gen/groundKernel';
import { OceanCompositePass, type SeaShadow } from './composite';
import { BED_SEEN, GpuOcean, OCEAN_PARAMS } from './host';
import { SEA_NET } from './params';
import { InlandLooks } from './inland';
import { InlandHidden, type WaterMask } from './hidden';
import { inlandScene, seaScene, type InlandScene, type InlandSource } from './scenes';
import { seaShow } from '../water/seaParts';
import { wind } from '../../core/wind';
import type { CityShadow } from '../lighting/sunShadow';

export type { GpuOcean } from './host';
export type { OceanCompositePass } from './composite';
export type { InlandLooks, InlandCustom } from './inland';
export type { InlandSource } from './scenes';
export type { WaterMask } from './hidden';

/** the inland water (lagoons, the reservoir, rivers): a second instance of the renderer on the sea's device */
export interface GpuInland {
  ocean: GpuOcean;
  looks: InlandLooks;
  scene: InlandScene;
  /** wanted (a debug switch): off, the terrain paints its own water again */
  on: boolean;
  /** the surroundings reflected in it (the Water bodies group's switch; a body's own look may say otherwise: its
   *  `reflEnv`); its surface's heights for that, as a texture over `levelRect` (x min, z of the north edge, width and
   *  depth in m) */
  env: boolean;
  /** how much of them it reflects (the Water bodies group's amount; a body's own look may say otherwise: its
   *  `reflEnvAmt`) */
  envAmount: number;
  levelTex: THREE.DataTexture;
  levelRect: readonly number[];
  /** ms it took to make: the worker's part, and the renderer's on the main thread (its pipelines are compiled there) */
  ms: { data: number; gpu: number };
}

export interface GpuSea {
  ocean: GpuOcean;
  pass: OceanCompositePass;
  /** wanted (debug switches turn it off); the pass itself is on only while the ocean has a frame to show */
  on: boolean;
  /** scene radiance per unit of gpuocean's by day, and the share of it that its moonlit water gets at night (the
   *  game's night is far darker than gpuocean's, whose full moon lights the water like a dim day) */
  gain: number;
  nightGain: number;
  /** there once the ground classes have arrived and addInland has made it */
  inland: GpuInland | null;
  /** the camera may go under the sea (Quality.underwater, then the editor's Under the water switch) */
  dive: boolean;
  /** the surroundings reflected in the sea (the editor's switch; Quality.waterEnv the march, 0: never), and how much */
  env: boolean;
  envAmount: number;
  /** the height (m) below which the terrain's sea bed need not be drawn while the sea covers it: with the new look
   *  (Quality.surf) the shallows' bed is the game's own and shows through the water */
  readonly bedCull: number;
  /** the new look, a frame before the sea's render (nothing with Quality.surf at 0): the share of the sun that comes
   *  through the cloud and the rain (src/render/weather.ts); the wind is the one wind's */
  weather(sun: number, rain: number): void;
  /** and after it: what the composite needs of the frame just drawn (`own` false: it lays an inland water's instead) */
  shallows(own?: boolean): void;
  /** makes the inland water (once: the ground classes come in after the city is flyable) */
  addInland(src: InlandSource): Promise<void>;
  /** makes it again from these classes (the editor's water bodies changed the painted ground) and swaps it in */
  refreshInland(src: InlandSource): Promise<void>;
  /** a water body hidden in the editor (its cells: no water is laid there) or shown again (null): written into the
   *  inland water as it is, and into each one made after it (hidden.ts) */
  hideInland(id: string, mask: WaterMask | null): void;
  /** whether the editor has this body hidden */
  inlandHidden(id: string): boolean;
  /** takes its pass out of the chain and lets its textures go (after its device was lost: host.ts `failed`) */
  dispose(): void;
}

export interface GpuSeaOptions {
  data: TerrainData;
  /** the page's ground in Rust, once it has one: what tells whether any water is in view reads it (scenes.ts) */
  ground: () => GroundTerrain;
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  /** the ambient occlusion pass, if the chain has one: the sea goes in right after it */
  ao: Pass | null;
  fog: THREE.Fog;
  haze: { value: number };
  /** gpuocean's quality level, the ocean frame's size relative to the drawing buffer and its MSAA samples (1 or 4) */
  quality: string;
  scale: number;
  samples: number;
  /** the sea floor's refraction target relative to the ocean frame */
  refraction: number;
  /** Quality.underwater, Quality.waterEnv and Quality.waterEnvOn */
  dive: boolean;
  envSteps: number;
  envOn: boolean;
  /** Quality.godRays: the god rays' march under the water (0: none, not in the shader) */
  godSteps?: number;
  /** Quality.surf: which look the sea is made for (0: as it was), and the city's shadows for it, if there are any */
  surf?: number;
  /** Quality.seaLod: how many pixels wide a cell of the sea's meshes is to be, with the surf */
  lod?: number;
  /** Quality.seaWorker, with the surf */
  apart?: boolean;
  /** Quality.seaPlain: how plainly the wash and what is far off are drawn, with the surf */
  plain?: number;
  /** Quality.hulls: the most boats the sea is kept out of */
  hulls?: number;
  /** whether it reads the rings the shore makes round whoever wades (Quality.shoreWater; ocean.setRipples) */
  ripples?: boolean;
  /** Quality.wakes: over 0, the wakes of the boats under way are drawn on it (ocean.setWakes) */
  wakes?: number;
  shadow?: CityShadow | null;
  /** the folder under public/ its three foam plates are in (none said: the city's) */
  plates?: string;
}

/** the inland water's frame relative to the sea's: its ripples are finer than a pixel of either from most of where it
 *  is seen, and its edge is the terrain's (compared up close at 0.6 and 0.75 of the drawing buffer: no visible loss) */
const INLAND_SCALE = 0.8;

// gpuocean exposed its picture with 1 - exp(-1.8 c); under the game's exposure and ACES curve this gain puts its
// mid-tones and its foam where its own tonemap had them
const GAIN = 1.6;

/** the city's sun shadows as the composite reads them (three keeps a sun's cascades in fields of its own) */
function cityShade(s: CityShadow): SeaShadow {
  const S = s as unknown as { _matrices: THREE.Matrix4[]; _cascadeData: THREE.Vector4[] };
  return { cascades: s.cascades, matrices: S._matrices, ranges: S._cascadeData, map: () => s.map?.depthTexture ?? null, bias: () => s.bias };
}

/** null where gpuocean cannot run (no WebGPU): the caller keeps its own sea */
export async function createGpuSea(o: GpuSeaOptions): Promise<GpuSea | null> {
  const [shared, scene] = await Promise.all([GpuOcean.shared((o.surf ?? 0) >= 1, o.plates), seaScene(o.data, o.ground, (o.surf ?? 0) >= 1)]);
  if (!shared) return null;
  const { quality, scale, samples, refraction } = o, surf = Math.min(3, Math.max(0, Math.round(o.surf ?? 0)));
  const ocean = await GpuOcean.create(shared, { scene, params: surf > 1 ? { ...OCEAN_PARAMS, ...SEA_NET } : OCEAN_PARAMS, quality, scale, samples, refraction, foam: true, aux: (o.envSteps > 0 || surf > 0) && samples === 1, surf, apart: o.apart, lod: o.lod, plain: o.plain, hulls: o.hulls, ripples: o.ripples, wakes: o.wakes });
  if (o.data.beach) ocean.setBeach(o.data.beach);
  // (the god rays make gpuocean's ripple field from its own capillary noise, which every instance shares)
  const pass = new OceanCompositePass(o.camera, () => ocean.texture, o.fog, o.haze, ocean.auxTexture ? o.envSteps : 0, () => ocean.auxTexture,
    o.godSteps ?? 0, { size: shared.capNoise.size, height: shared.capHeights! }, surf,
    surf > 0 && o.shadow ? cityShade(o.shadow) : null, o.hulls ? hullUniforms() : null);
  shared.capHeights = null;
  // (the surface's normals for what it mirrors and for the bed bent under it: every frame with the new look. Every other frame, as High had it, they
  // were the waves of the frame before: Kobina, 26 Dec 2026)
  ocean.envEvery = surf > 0 || o.envSteps > 24 ? 1 : 2;
  // (the new look's waves stand higher in front of the beach than the wash ever ran)
  pass.swash = surf > 0 ? 1.4 : 0.7;
  pass.gain = GAIN;
  // after the ambient occlusion, before the grade (the first effect pass)
  const passes = o.composer.passes;
  const at = o.ao && passes.includes(o.ao) ? passes.indexOf(o.ao) + 1 : passes.findIndex((p) => p instanceof EffectPass);
  o.composer.addPass(pass, at < 0 ? undefined : at);
  // (the sea's own parts, each with its eye in the editor: src/render/water/seaParts.ts)
  ocean.show = seaShow;
  /** the bodies the editor hides, on the ground classes' grid (made with the first inland water) */
  const hidden = new InlandHidden();
  /** the inland water from these ground classes: its scene (in the water worker) and its own instance of the renderer */
  const makeInland = async (src: InlandSource): Promise<GpuInland | null> => {
    hidden.w = src.w;
    hidden.h = src.h;
    const t0 = performance.now();
    const inland = await inlandScene(src, o.ground);
    if (!inland.cells) return null;
    const t1 = performance.now();
    // (no whitecaps on water this calm: the foam buffer is not simulated)
    const water = await GpuOcean.create(shared, { scene: inland, params: InlandLooks.params('lagoon'), quality, scale: scale * INLAND_SCALE, samples,
      refraction, foam: false, aux: o.envSteps > 0 && samples === 1 });
    // (every other frame on every preset: inland water's normals move slowly, and on Ultra every frame cost Weija's
    // low view 1.6 ms)
    water.envEvery = 2;
    const lc = inland.levelCoarse, levelTex = new THREE.DataTexture(lc.data, lc.w, lc.h, THREE.RedFormat, THREE.HalfFloatType);
    Object.assign(levelTex, { internalFormat: 'R16F', minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
    // (no floor for the camera over the editor's hidden bodies)
    const levelAt = inland.levelAt;
    inland.levelAt = (x, z) => {
      if (!hidden.size) return levelAt(x, z);
      const b = inland.shore!.bounds, r = inland.shore!.res;
      return hidden.at(Math.floor((x - b[0]) / r), Math.floor((b[3] + z) / r)) ? NaN : levelAt(x, z);
    };
    return { ocean: water, looks: new InlandLooks(water, inland, src.custom), scene: inland, on: true, env: o.envOn, envAmount: 1, levelTex,
      levelRect: [lc.bounds[0], -lc.bounds[3], lc.w * lc.res, lc.h * lc.res],
      ms: { data: Math.round(t1 - t0), gpu: Math.round(performance.now() - t1) } };
  };
  /** the editor's hidden bodies written into an inland water just swapped in (their cells land again) */
  const hide = (i: GpuInland): void => {
    if (hidden.size && i.scene.shore) hidden.write(hidden.all(), i.scene.shore, (i0, j0, w, h, d) => i.ocean.setShore(i0, j0, w, h, d));
  };
  const sea: GpuSea = {
    ocean, pass, on: true, gain: GAIN, nightGain: 0.018, inland: null, dive: o.dive, env: ocean.auxTexture !== null && o.envOn, envAmount: 1,
    bedCull: surf > 0 ? -(BED_SEEN[surf][1] * 1.3 + 1) : -1,
    weather(sun, rain) {
      if (surf === 0) return;
      const a = ocean.air, to = ((wind.from + 180) * Math.PI) / 180;
      if (sea.inland) sea.inland.ocean.air.rain = rain;
      a.sun = sun; a.rain = rain; a.wind = wind.speed; a.wx = Math.sin(to); a.wz = -Math.cos(to);
    },
    shallows(own = true) {
      const p = ocean.params as unknown as { sTurbidity: number; chlorophyll: number; sChlorophyll: number; distortionStrength: number };
      pass.shallows(own && seaShow.water && seaShow.bed, p, own && ocean.auxDrawn, 0.25 * p.distortionStrength, ocean.look.shade * ocean.air.sun);
    },
    async addInland(src) {
      if (sea.inland) return;
      const made = await makeInland(src);
      if (made && !sea.inland) { sea.inland = made; hide(made); }
    },
    async refreshInland(src) {
      const made = await makeInland(src), old = sea.inland;
      if (!made) return;
      made.on = old?.on ?? true;
      made.env = old?.env ?? made.env;
      made.envAmount = old?.envAmount ?? made.envAmount;
      sea.inland = made;
      hide(made);
      old?.ocean.dispose();
      old?.levelTex.dispose();
    },
    hideInland(id, mask) {
      if (!mask && !hidden.has(id)) return;
      const tiles = hidden.set(id, mask), i = sea.inland;
      if (i?.scene.shore) hidden.write(tiles, i.scene.shore, (i0, j0, w, h, d) => i.ocean.setShore(i0, j0, w, h, d));
    },
    inlandHidden: (id) => hidden.has(id),
    dispose() {
      pass.enabled = false;
      o.composer.removePass(pass);
      pass.dispose();
      ocean.dispose();
      sea.inland?.ocean.dispose();
      shared.seaNoise.free();
      shared.grid?.vertices.destroy();
      shared.grid?.index.destroy();
      sea.inland = null;
    },
  };
  return sea;
}
