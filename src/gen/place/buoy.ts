// Buoyancy, in the place worker: what floats (the canoes afloat, a mooring buoy; src/render/assetGeo.ts batchesOf)
// rides gpuocean's own waves. The page hands over, a few times a second, the waves as gpuocean's host has them at that
// moment (its scrolled copies and its layers: GpuOcean.waveState; the noise they scroll once, waveNoise), and here
// each hull's water is sampled where gpuocean's CPU sampler samples it for the camera (vendor/chain.js
// sampleWaveHeight; now waves.rs): at its middle, bow, stern and both sides. Out of that come its heave, pitch and roll, and how fast
// each is changing, which the floating program (kit/material.ts FLOAT_GLSL) carries forward to the frame being drawn.
// The sampler was checked against the drawn surface on a frozen sea (a camera stepped down through it: they agree to
// the camera's near plane); sampling where the surface's sideways shift brings it from was tried, and put hulls 0.2 m
// low. Sheltered water (a harbour basin, a lagoon open to the sea) has a share of the waves, as gpuocean draws it there
// (GpuOcean.calmAt, sent once a build). gpuocean keeps its waves' full height into the shallows (it stretches them
// sideways there: ocean.wgsl sampleWaves' shallowAmp), so the heave is full too, cut down only in the last metre and a
// half before the sand (it was cut by the depth down to 4 m, and the drawn crests rose over canoes' middles).
// The sampling and the hulls' motion are Rust (wasm/accra-sea buoy.rs, in TypeScript until 23 Dec 2026), the same to the bit
// (tools/sea/washcheck.mjs); this file is the hand-over. With the wind's own waves (Quality.surf 2 and up) the hulls have weight, and
// how the water stands against their sides comes with the answer (buoy.rs ride).
import init, { Buoys } from '../../wasm/sea/accra_sea.js';
import { FLOATER } from '../../render/assetGeo';

/** the waves of one gpuocean instance at a moment: its floating origin, its scrolled copies, its layers (6 numbers
 *  each: dx, dz, 1 / tile, amplitude, scroll u, v), and the surf's state (wasm/accra-sea swell.rs state) and the wind's waves
 *  (src/render/gpuocean/windsea.ts now) where there are any */
export interface WaveState { ox: number; oz: number; copies: Float32Array; layers: Float32Array; surf?: Float64Array; wind?: Float64Array }
/** a batch's answer: `a` 4 a floater (heave, pitch, roll, when), `v` 3 (their rates), and with the wind's waves `w` 4: the water
 *  against each one's waterline (src/render/kit/material.ts FLOAT_PARS) */
export interface Ridden { a: Float32Array; v: Float32Array; w?: Float32Array }

let kernel: Buoys | null = null;
let memory: WebAssembly.Memory | null = null;
/** the floaters of the batches the page has now (their generation), how many a batch, and all of them in a row */
let gen = 0;
let counts: number[] = [];
let hulls = new Float32Array(0);
/** each floater's share of the waves its water lacks (sheltered water: GpuOcean.calmAt), by batch, and the generation it
 *  is for */
let calm: Float32Array[] = [];
let calmGen = -1;
/** what the kernel has not been told yet */
let newHulls = false, newCalm = false;
/** the surf (Quality.surf): the beaches' row (src/render/water/beach.ts beachRow), and each floater's place off the shore (3 a
 *  floater: m, and the way out to sea, x and z), by batch */
let shore: Float64Array | null = null, off: Float32Array[] = [];
/** the boats under way (src/render/water/boatRuns.ts): their runs, the water along them (wasm/accra-sea run.rs), and how many they are */
let runs: Float64Array | null = null, along: Float32Array = new Float32Array(0), going = 0, newRuns = false;
export function setRuns(row: Float64Array, water: Float32Array): void { runs = row; along = water; newRuns = true; }
const NO_SURF = new Float64Array(0);
export function setBeaches(row: Float64Array): void { shore = row; kernel?.beach(row); }

/** the floaters' sheltered shares, for the batches of generation `g` */
export function setCalm(g: number, list: Float32Array[], shoreOff: Float32Array[] = []): void { calmGen = g; calm = list; off = shoreOff; newCalm = true; }

/** the wave noise, once: loads the kernel (`wasm` is for tools that run outside a page) */
export async function setWaveNoise(n: { size: number; heights: Float32Array[] }, wasm?: BufferSource): Promise<void> {
  memory ??= (await init(wasm ? { module_or_path: wasm } : undefined)).memory;
  const k = new Buoys(n.size);
  n.heights.forEach((h, i) => k.noise(i, h));
  kernel?.free();
  kernel = k;
  if (shore) k.beach(shore);
  newHulls = newCalm = newRuns = true;
}

const inRow = (list: readonly Float32Array[]): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(list.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of list) { out.set(a, o); o += a.length; }
  return out;
};

/** the floating batches' hulls (in the order of the batches the page draws), under a new generation */
export function setFloaters(g: number, list: Float32Array[]): void {
  gen = g;
  counts = list.map((h) => h.length / FLOATER);
  hulls = inRow(list);
  newHulls = newCalm = true;
}

const NONE = new Float32Array(0);

/**
 * Every floater's heave (m), pitch and roll (rad) at time `t` (s, the page's clock) and their rates (per s), batch by
 * batch; and one batch more, the boats under way, where they are at `run` (s, their own clock). Null when the page's batches are of
 * another generation, or there is no noise yet.
 */
export function buoyStep(g: number, t: number, sea: WaveState | null, inland: WaveState | null, run = 0): Ridden[] | null {
  const k = kernel;
  if (g !== gen || !k) return null;
  if (newHulls) { k.floaters(hulls); newHulls = false; newCalm = true; }
  if (newRuns) { newRuns = false; if (runs) going = k.under_way(runs, along); }
  if (newCalm) {
    k.calm(calmGen === gen ? inRow(counts.map((n, b) => (calm[b]?.length === n ? calm[b] : new Float32Array(n)))) : NONE);
    if (shore) k.off(calmGen === gen && off.length ? inRow(counts.map((n, b) => (off[b]?.length === n * 3 ? off[b] : new Float32Array(n * 3).fill(NaN)))) : NONE);
    newCalm = false;
  }
  if (shore) k.surf(sea?.surf ?? NO_SURF);
  const blown = !!sea?.wind;
  k.wind(sea?.wind ?? NO_SURF);
  [sea, inland].forEach((s, i) => k.waves(i, s?.ox ?? 0, s?.oz ?? 0, s?.copies ?? NONE, s?.layers ?? NONE));
  k.step(t, run);
  // (one copy out a batch: it goes to the page)
  const m = memory!.buffer;
  let o = 0;
  return (going ? [...counts, going] : counts).map((n) => {
    const r: Ridden = { a: new Float32Array(m, k.at_ptr() + o * 16, n * 4).slice(), v: new Float32Array(m, k.rate_ptr() + o * 12, n * 3).slice() };
    if (blown) r.w = new Float32Array(m, k.wave_ptr() + o * 16, n * 4).slice();
    o += n;
    return r;
  });
}
