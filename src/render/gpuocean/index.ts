// gpuocean in the game (High and Ultra): its own chunk, fetched only when the quality asks for it and the post chain
// is there to composite into. See host.ts (the renderer) and composite.ts (the pass that lays its frame over the scene).
import type * as THREE from 'three';
import { EffectPass, type EffectComposer, type Pass } from 'postprocessing';
import type { TerrainData } from '../../gen/terrainSampler';
import { OceanCompositePass } from './composite';
import { GpuOcean } from './host';

export type { GpuOcean } from './host';
export type { OceanCompositePass } from './composite';

export interface GpuSea {
  ocean: GpuOcean;
  pass: OceanCompositePass;
  /** wanted (debug switches turn it off); the pass itself is on only while the ocean has a frame to show */
  on: boolean;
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

/** null where gpuocean cannot run (no WebGPU): the caller keeps its own sea */
export async function createGpuSea(o: GpuSeaOptions): Promise<GpuSea | null> {
  const ocean = await GpuOcean.create({ data: o.data, quality: o.quality, scale: o.scale, samples: o.samples, refraction: o.refraction });
  if (!ocean) return null;
  const pass = new OceanCompositePass(o.camera, () => ocean.texture, o.fog, o.haze);
  pass.swash = 0.7;
  // gpuocean exposed its picture with 1 - exp(-1.8 c); under the game's exposure and ACES curve this gain puts its
  // mid-tones and its foam where its own tonemap had them
  pass.gain = 1.6;
  // after the ambient occlusion, before the grade (the first effect pass)
  const passes = o.composer.passes;
  const at = o.ao && passes.includes(o.ao) ? passes.indexOf(o.ao) + 1 : passes.findIndex((p) => p instanceof EffectPass);
  o.composer.addPass(pass, at < 0 ? undefined : at);
  return { ocean, pass, on: true };
}
