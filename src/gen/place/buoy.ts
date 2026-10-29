// Buoyancy, in the place worker: what floats (the canoes afloat, a mooring buoy; src/render/assetGeo.ts batchesOf)
// rides gpuocean's own waves. The page hands over, a few times a second, the waves as gpuocean's host has them at that
// moment (its scrolled copies and its layers: GpuOcean.waveState; the noise they scroll once, waveNoise), and here
// each hull's water is sampled where gpuocean's CPU sampler samples it for the camera (vendor/chain.js
// sampleWaveHeight): at its middle, bow, stern and both sides. Out of that come its heave, pitch and roll, and how fast
// each is changing, which the floating program (kit/material.ts FLOAT_GLSL) carries forward to the frame being drawn.
// The sampler was checked against the drawn surface on a frozen sea (a camera stepped down through it: they agree to
// the camera's near plane); sampling where the surface's sideways shift brings it from was tried, and put hulls 0.2 m
// low. Sheltered water (a harbour basin, a lagoon open to the sea) has a share of the waves, as gpuocean draws it there
// (GpuOcean.calmAt, sent once a build). gpuocean keeps its waves' full height into the shallows (it stretches them
// sideways there: ocean.wgsl sampleWaves' shallowAmp), so the heave is full too, cut down only in the last metre and a
// half before the sand (it was cut by the depth down to 4 m, and the drawn crests rose over canoes' middles).
import { sampleWaveHeight } from '../../render/gpuocean/vendor/chain';
import { FLOATER } from '../../render/assetGeo';
import type { LayerCache, NoiseSet } from '../../render/gpuocean/vendor/types';

/** the waves of one gpuocean instance at a moment: its floating origin, its scrolled copies, its layers (6 numbers
 *  each: dx, dz, 1 / tile, amplitude, scroll u, v) */
export interface WaveState { ox: number; oz: number; copies: Float32Array; layers: Float32Array }

let noise: NoiseSet | null = null;
/** the floaters of the batches the page has now (their generation), and each one's last heave, pitch, roll and when */
let gen = -1;
let hulls: Float32Array[] = [];
let last: Float32Array[] = [];
let lastT = 0;
/** each floater's share of the waves its water lacks (sheltered water: GpuOcean.calmAt), by batch; the generation it is
 *  for */
let calm: Float32Array[] = [];
let calmGen = -1;

/** the floaters' sheltered shares, for the batches of generation `g` */
export function setCalm(g: number, list: Float32Array[]): void { calmGen = g; calm = list; }

export function setWaveNoise(n: { size: number; heights: Float32Array[] }): void { noise = n as unknown as NoiseSet; }

/** the floating batches' hulls (in the order of the batches the page draws), under a new generation */
export function setFloaters(g: number, list: Float32Array[]): void {
  gen = g;
  hulls = list;
  last = list.map((h) => new Float32Array((h.length / FLOATER) * 3));
  lastT = 0;
}

const layersOf = (s: WaveState): LayerCache[] => {
  const out: LayerCache[] = [];
  for (let i = 0; i + 5 < s.layers.length; i += 6) {
    out.push({ dx: s.layers[i], dz: s.layers[i + 1], invL: s.layers[i + 2], amp: s.layers[i + 3], su: s.layers[i + 4], sv: s.layers[i + 5] } as unknown as LayerCache);
  }
  return out;
};

/**
 * Every floater's heave (m), pitch and roll (rad) at time `t` (s, the page's clock) and their rates (per s), batch by
 * batch: `a` 4 a floater (heave, pitch, roll, t), `v` 3 (their rates). Null when the page's batches are of another
 * generation, or there is no noise yet.
 */
export function buoyStep(g: number, t: number, sea: WaveState | null, inland: WaveState | null): { a: Float32Array; v: Float32Array }[] | null {
  if (g !== gen || !noise) return null;
  const st = [sea, inland], ly = [sea ? layersOf(sea) : null, inland ? layersOf(inland) : null], fld = [{ data: sea?.copies ?? new Float32Array(0) }, { data: inland?.copies ?? new Float32Array(0) }];
  const dtT = lastT > 0 ? Math.max(1e-3, t - lastT) : 0;
  const out = hulls.map((h, b) => {
    const n = h.length / FLOATER, a = new Float32Array(n * 4), v = new Float32Array(n * 3), prev = last[b];
    for (let i = 0; i < n; i++) {
      const o = i * FLOATER, x = h[o], z = h[o + 1], cx = h[o + 2], sx = h[o + 3], L = h[o + 4], B = h[o + 5], kind = h[o + 6] | 0, depth = h[o + 7];
      const s = st[kind], layers = ly[kind];
      let heave = 0, pitch = 0, roll = 0;
      if (s && layers) {
        // (the hull's own frame: its length along (cos, -sin) of its turn in three.js x, z; its beam across that)
        const ax = cx, az = -sx, bx = sx, bz = cx;
        // (sheltered water has a share of the sea's waves, as gpuocean draws it there)
        const damp = kind === 0 && calmGen === gen ? 1 - (calm[b]?.[i] ?? 0) : 1;
        const H = (dx: number, dz: number) => sampleWaveHeight(x + dx - s.ox, z + dz - s.oz, noise!, fld[kind], layers) * damp;
        const k = kind === 0 ? Math.min(1, Math.max(0, (depth - 0.3) / 1.2)) : 1;
        const hb = H(ax * L * 0.45, az * L * 0.45), hs = H(-ax * L * 0.45, -az * L * 0.45);
        const hp = H(bx * B * 0.5, bz * B * 0.5), hq = H(-bx * B * 0.5, -bz * B * 0.5), hm = H(0, 0);
        heave = ((hb + hs + hp + hq) * 0.125 + hm * 0.5) * k;
        // (a hull spans its waves: it pitches and rolls by the slope across it, a little less than the water does)
        pitch = Math.atan2((hb - hs) * k, L * 0.9) * 0.85;
        roll = Math.atan2((hq - hp) * k, B) * 0.6;
      }
      a.set([heave, pitch, roll, t], i * 4);
      if (dtT > 0) {
        const lim = (x: number, m: number) => Math.max(-m, Math.min(m, x));
        v.set([lim((heave - prev[i * 3]) / dtT, 3), lim((pitch - prev[i * 3 + 1]) / dtT, 1), lim((roll - prev[i * 3 + 2]) / dtT, 1)], i * 3);
      }
      prev.set([heave, pitch, roll], i * 3);
    }
    return { a, v };
  });
  lastT = t;
  return out;
}
