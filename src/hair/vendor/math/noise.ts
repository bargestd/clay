import { hash2 } from './random';

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Smooth 3D value noise in [-1, 1]. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fade(fx), v = fade(fy), w = fade(fz);
  // The eight corners of the lattice cell, each hashed once: hash(hash(hash(ix, iy), iz), seed) / 2^31 − 1.
  const h00 = hash2(ix, iy), h10 = hash2(ix + 1, iy), h01 = hash2(ix, iy + 1), h11 = hash2(ix + 1, iy + 1);
  const k = 1 / 2147483648, iz1 = iz + 1;
  const c000 = hash2(hash2(h00, iz), seed) * k - 1, c100 = hash2(hash2(h10, iz), seed) * k - 1;
  const c010 = hash2(hash2(h01, iz), seed) * k - 1, c110 = hash2(hash2(h11, iz), seed) * k - 1;
  const c001 = hash2(hash2(h00, iz1), seed) * k - 1, c101 = hash2(hash2(h10, iz1), seed) * k - 1;
  const c011 = hash2(hash2(h01, iz1), seed) * k - 1, c111 = hash2(hash2(h11, iz1), seed) * k - 1;
  const x00 = c000 + (c100 - c000) * u;
  const x10 = c010 + (c110 - c010) * u;
  const x01 = c001 + (c101 - c001) * u;
  const x11 = c011 + (c111 - c011) * u;
  const y0 = x00 + (x10 - x00) * v;
  const y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}

/** Fractal noise, roughly in [-1, 1]. */
export function fbm3(x: number, y: number, z: number, octaves = 3, seed = 0): number {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * f, y * f, z * f, seed + i * 101);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}
