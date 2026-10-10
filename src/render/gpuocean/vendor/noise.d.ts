import type { NoiseSet } from './types';
export function generateGravityNoiseSet(device: GPUDevice, opts?: Record<string, unknown>): NoiseSet & { textures: GPUTexture[]; heights: Float32Array[] };
export function generateCapillaryNoiseTexture(device: GPUDevice, opts?: Record<string, unknown>): NoiseSet & { texture: GPUTexture };
export function generateFoamPatternTexture(device: GPUDevice, opts?: Record<string, unknown>): { texture: GPUTexture; size: number };
export function loadFoamPlates(device: GPUDevice, urls: (string | URL)[]): Promise<{ texture: GPUTexture; size: number; layers: number }>;
