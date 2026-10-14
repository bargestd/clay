/**
 * Heightfield: a square grid of elevation samples that backs the terrain.
 * Stored as a flat Float32Array (row-major) for cache-friendly access and
 * cheap serialization. World-space size is independent of resolution.
 */
import { Noise2D } from './noise';
import type { NoiseType } from './noise';
import { clamp, smoothstep } from './prng';

export interface TerrainPreset {
  name: string;
  noise: NoiseType;
  frequency: number;
  octaves: number;
  amplitude: number;
  ridgeBias: number; // 0..1 blend toward ridged peaks
  terraceSteps: number; // 0 = off (plateaus/canyons)
}

export const TERRAIN_PRESETS: Record<string, TerrainPreset> = {
  rollingHills: { name: 'Rolling Hills', noise: 'perlin', frequency: 1.5, octaves: 4, amplitude: 12, ridgeBias: 0, terraceSteps: 0 },
  mountains:    { name: 'Rugged Mountains', noise: 'ridged', frequency: 2.2, octaves: 6, amplitude: 60, ridgeBias: 0.9, terraceSteps: 0 },
  plateaus:     { name: 'Plateaus', noise: 'fbm', frequency: 1.2, octaves: 4, amplitude: 35, ridgeBias: 0.2, terraceSteps: 6 },
  canyons:      { name: 'Canyons', noise: 'ridged', frequency: 1.8, octaves: 5, amplitude: 45, ridgeBias: 0.6, terraceSteps: 10 },
  island:       { name: 'Island', noise: 'fbm', frequency: 1.6, octaves: 5, amplitude: 28, ridgeBias: 0.3, terraceSteps: 0 },
  coastal:      { name: 'Coastal', noise: 'perlin', frequency: 1.3, octaves: 4, amplitude: 18, ridgeBias: 0.1, terraceSteps: 0 },
};

export class Heightfield {
  readonly resolution: number; // samples per side (e.g. 257)
  readonly size: number;       // world units per side
  data: Float32Array;
  min = 0;
  max = 0;

  constructor(resolution: number, size: number, data?: Float32Array) {
    this.resolution = resolution;
    this.size = size;
    this.data = data ?? new Float32Array(resolution * resolution);
    if (data) this.recomputeBounds();
  }

  idx(ix: number, iz: number): number {
    return iz * this.resolution + ix;
  }

  get(ix: number, iz: number): number {
    ix = clamp(ix, 0, this.resolution - 1) | 0;
    iz = clamp(iz, 0, this.resolution - 1) | 0;
    return this.data[this.idx(ix, iz)];
  }

  /** Bilinear sample in world space (origin centered). */
  sampleWorld(wx: number, wz: number): number {
    const half = this.size / 2;
    const fx = ((wx + half) / this.size) * (this.resolution - 1);
    const fz = ((wz + half) / this.size) * (this.resolution - 1);
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const tx = fx - x0;
    const tz = fz - z0;
    const h00 = this.get(x0, z0);
    const h10 = this.get(x0 + 1, z0);
    const h01 = this.get(x0, z0 + 1);
    const h11 = this.get(x0 + 1, z0 + 1);
    const a = h00 + (h10 - h00) * tx;
    const b = h01 + (h11 - h01) * tx;
    return a + (b - a) * tz;
  }

  recomputeBounds() {
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = 0; i < this.data.length; i++) {
      const v = this.data[i];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    this.min = mn;
    this.max = mx;
  }

  /** Procedurally fill from a preset + seed. Island applies a radial falloff. */
  generate(preset: TerrainPreset, seed: number, island = false) {
    const noise = new Noise2D(seed);
    const res = this.resolution;
    const f = preset.frequency / res;
    for (let z = 0; z < res; z++) {
      for (let x = 0; x < res; x++) {
        const nx = x * f;
        const nz = z * f;
        let h: number;
        switch (preset.noise) {
          case 'ridged':
            h = noise.ridged(nx, nz, preset.octaves);
            break;
          case 'fbm':
            h = noise.fbm(nx, nz, preset.octaves) * 0.5 + 0.5;
            break;
          case 'simplex':
            h = noise.fbm(nx, nz, preset.octaves, 2, 0.5, 'simplex') * 0.5 + 0.5;
            break;
          default:
            h = noise.perlin(nx, nz) * 0.5 + 0.5;
        }
        if (preset.ridgeBias > 0) {
          const r = noise.ridged(nx * 1.7, nz * 1.7, preset.octaves);
          h = h * (1 - preset.ridgeBias) + r * preset.ridgeBias;
        }
        if (preset.terraceSteps > 0) {
          h = Math.round(h * preset.terraceSteps) / preset.terraceSteps;
        }
        if (island) {
          const cx = (x / (res - 1)) * 2 - 1;
          const cz = (z / (res - 1)) * 2 - 1;
          const d = Math.sqrt(cx * cx + cz * cz);
          h *= 1 - smoothstep(0.55, 1.0, d);
        }
        this.data[this.idx(x, z)] = h * preset.amplitude;
      }
    }
    this.recomputeBounds();
  }

  clone(): Heightfield {
    return new Heightfield(this.resolution, this.size, this.data.slice());
  }
}

/**
 * The same terrain on a different grid.
 *
 * Resizing the world is not "make a new empty field of the new size" — that
 * throws the author's landscape away for a change they made to fit more of it
 * on screen. Every sample of the new grid is taken from the old one *in world
 * space*, so the shape stays where it was: a hill at (120, −40) is still at
 * (120, −40) afterwards, whatever the span or the sample count.
 *
 * ## The two directions behave differently, and both are deliberate
 *
 * **Shrinking** crops. Samples outside the new span are simply not visited, so
 * the landscape is trimmed rather than squashed — a mountain that falls outside
 * the new edge is gone, which is what "the world is smaller now" means.
 *
 * **Growing** edge-extends, because `sampleWorld` clamps to the old field's
 * bounds. The new border repeats whatever the old border was, which is a flat
 * skirt at the old height. The alternative is a cliff to zero all the way round
 * the old world, and a moat is a worse default than a plain.
 *
 * Changing only the resolution is the same operation with the same span, and it
 * is a genuine resample — bilinear on the way up, point-sampled on the way down.
 * Detail below the new spacing is lost, as it must be.
 */
export function resampleHeightfield(
  from: Heightfield,
  resolution: number,
  size: number,
): Heightfield {
  const next = new Heightfield(resolution, size);
  const half = size / 2;
  // `resolution - 1` intervals, so the first and last samples land exactly on
  // the edges — the same convention `sampleWorld` reads by.
  const step = size / (resolution - 1);
  for (let iz = 0; iz < resolution; iz++) {
    const wz = -half + iz * step;
    for (let ix = 0; ix < resolution; ix++) {
      next.data[next.idx(ix, iz)] = from.sampleWorld(-half + ix * step, wz);
    }
  }
  next.recomputeBounds();
  return next;
}
