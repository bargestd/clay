// gpuocean in the game (High and Ultra): its own chunk, fetched only when the quality asks for it and the post chain
// is there to composite into. See host.ts (the renderer), scenes.ts (the sea and the inland water as it sees them),
// inland.ts (the inland water's looks) and composite.ts (the pass that lays the sea's frame over the scene; the inland
// water's is laid on by the terrain).
import type * as THREE from 'three';
import { EffectPass, type EffectComposer, type Pass } from 'postprocessing';
import type { TerrainData } from '../../gen/terrainSampler';
import { OceanCompositePass } from './composite';
import { GpuOcean, OCEAN_PARAMS } from './host';
import { InlandLooks } from './inland';
import { inlandScene, seaScene, type InlandScene, type InlandSource } from './scenes';

export type { GpuOcean } from './host';
export type { OceanCompositePass } from './composite';
export type { InlandLooks } from './inland';
export type { InlandSource } from './scenes';

/** the inland water (lagoons, the reservoir, rivers): a second instance of the renderer on the sea's device */
export interface GpuInland {
  ocean: GpuOcean;
  looks: InlandLooks;
  scene: InlandScene;
  /** wanted (a debug switch): off, the terrain paints its own water again */
  on: boolean;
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
  /** makes the inland water (once: the ground classes come in after the city is flyable) */
  addInland(src: InlandSource): Promise<void>;
  /** makes it again from these classes (the editor's water bodies changed the painted ground) and swaps it in */
  refreshInland(src: InlandSource): Promise<void>;
  /** takes its pass out of the chain and lets its textures go (after its device was lost: host.ts `failed`) */
  dispose(): void;
}

export interface GpuSeaOptions {
  data: TerrainData;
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
}

/** the inland water's frame relative to the sea's: its ripples are finer than a pixel of either from most of where it
 *  is seen, and its edge is the terrain's (compared up close at 0.6 and 0.75 of the drawing buffer: no visible loss) */
const INLAND_SCALE = 0.8;

// gpuocean exposed its picture with 1 - exp(-1.8 c); under the game's exposure and ACES curve this gain puts its
// mid-tones and its foam where its own tonemap had them
const GAIN = 1.6;

/** null where gpuocean cannot run (no WebGPU): the caller keeps its own sea */
export async function createGpuSea(o: GpuSeaOptions): Promise<GpuSea | null> {
  const [shared, scene] = await Promise.all([GpuOcean.shared(), seaScene(o.data)]);
  if (!shared) return null;
  const { quality, scale, samples, refraction } = o;
  const ocean = await GpuOcean.create(shared, { scene, params: OCEAN_PARAMS, quality, scale, samples, refraction, foam: true });
  const pass = new OceanCompositePass(o.camera, () => ocean.texture, o.fog, o.haze);
  pass.swash = 0.7;
  pass.gain = GAIN;
  // after the ambient occlusion, before the grade (the first effect pass)
  const passes = o.composer.passes;
  const at = o.ao && passes.includes(o.ao) ? passes.indexOf(o.ao) + 1 : passes.findIndex((p) => p instanceof EffectPass);
  o.composer.addPass(pass, at < 0 ? undefined : at);
  /** the inland water from these ground classes: its scene (in the water worker) and its own instance of the renderer */
  const makeInland = async (src: InlandSource): Promise<GpuInland | null> => {
    const t0 = performance.now();
    const inland = await inlandScene(src);
    if (!inland.cells) return null;
    const t1 = performance.now();
    // (no whitecaps on water this calm: the foam buffer is not simulated)
    const water = await GpuOcean.create(shared, { scene: inland, params: InlandLooks.params('lagoon'), quality, scale: scale * INLAND_SCALE, samples,
      refraction, foam: false });
    return { ocean: water, looks: new InlandLooks(water, inland), scene: inland, on: true,
      ms: { data: Math.round(t1 - t0), gpu: Math.round(performance.now() - t1) } };
  };
  const sea: GpuSea = {
    ocean, pass, on: true, gain: GAIN, nightGain: 0.4, inland: null,
    async addInland(src) {
      if (sea.inland) return;
      const made = await makeInland(src);
      if (made && !sea.inland) sea.inland = made;
    },
    async refreshInland(src) {
      const made = await makeInland(src), old = sea.inland;
      if (!made) return;
      made.on = old?.on ?? true;
      sea.inland = made;
      old?.ocean.texture.dispose();
    },
    dispose() {
      pass.enabled = false;
      o.composer.removePass(pass);
      pass.dispose();
      ocean.texture.dispose();
      sea.inland?.ocean.texture.dispose();
      sea.inland = null;
    },
  };
  return sea;
}
