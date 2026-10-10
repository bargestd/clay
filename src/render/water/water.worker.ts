// Water worker (High and Ultra): what the sea needs that takes CPU time, off the main thread. For both oceans the sea
// bed as half floats the GPU can filter (the terrain's own height textures are integers); for the GLSL ocean
// (ocean.ts) the wave noise textures (noise.ts) and the photographic foam plates decoded to single-channel density;
// for gpuocean (../gpuocean, which makes its own noise on its device) the coast field's distance channel.
import { coastTexels, toHalf } from '../../gen/terrainMaps';
import type { CoastGrid } from '../../gen/terrainSampler';
import { capillaryNoise, gravityNoiseSet, type CapillaryNoise, type GravityNoise } from './noise';

/** land is capped here in the sea-bed textures: only its sign matters, and a bluff must not bleed into the filtered depth */
export const BED_LAND_CAP = 0.5;

export interface WaterRequest {
  /** the GLSL ocean's noise and foam plates, in coverage ramp order (sparse lace, mid sheets, dense raft) */
  plateUrls?: string[];
  /** gpuocean: the coast field, for its distance to the waterline as a texture */
  coast?: CoastGrid;
  detail: { data: Uint16Array; w: number; h: number };
  ring: { data: Uint16Array; w: number; h: number };
  hOffset: number;
  hStep: number;
}

export interface WaterAssets {
  gravity: GravityNoise | null;
  capillary: CapillaryNoise | null;
  /** the plates as one R8 stack (size x size x count), or null when they could not be decoded */
  plates: Uint8Array | null;
  plateSize: number;
  plateCount: number;
  /** sea bed heights (m, capped on land) as R16F, north-first rows like the heightmaps */
  bedDetail: Uint16Array;
  bedRing: Uint16Array;
  /** signed distance to the waterline (m, + on land) as R16F over the coast field's grid; +-4096 where it is not stored */
  coastDw: Uint16Array | null;
  ms: number;
}

// Decoded with colorSpaceConversion 'none' on purpose: these are density masks compared against a threshold, not
// radiometric colour, and a colour-managed decode would silently re-tune the erosion ramp.
async function loadPlates(urls: string[]): Promise<{ data: Uint8Array; size: number } | null> {
  if (typeof OffscreenCanvas === 'undefined') return null;
  try {
    const bitmaps = await Promise.all(urls.map(async (url) => createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' })));
    const size = bitmaps[0].width;
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const data = new Uint8Array(size * size * bitmaps.length);
    bitmaps.forEach((bm, layer) => {
      ctx.drawImage(bm, 0, 0, size, size);
      bm.close();
      const px = ctx.getImageData(0, 0, size, size).data;
      const o = layer * size * size;
      for (let i = 0; i < size * size; i++) data[o + i] = px[i * 4];
    });
    return { data, size };
  } catch {
    return null;
  }
}

function bedTexels(u: Uint16Array, hOffset: number, hStep: number): Uint16Array {
  const out = new Uint16Array(u.length);
  for (let i = 0; i < u.length; i++) out[i] = toHalf(Math.min(hOffset + u[i] * hStep, BED_LAND_CAP));
  return out;
}

self.onmessage = async (e: MessageEvent<WaterRequest>) => {
  const t0 = performance.now();
  const m = e.data;
  const platesP = m.plateUrls ? loadPlates(m.plateUrls) : null;
  const gravity = m.plateUrls ? gravityNoiseSet() : null;
  const capillary = m.plateUrls ? capillaryNoise() : null;
  const bedDetail = bedTexels(m.detail.data, m.hOffset, m.hStep), bedRing = bedTexels(m.ring.data, m.hOffset, m.hStep);
  let coastDw: Uint16Array | null = null;
  if (m.coast) {
    const rgba = coastTexels(m.coast);
    coastDw = new Uint16Array(m.coast.w * m.coast.h);
    for (let i = 0; i < coastDw.length; i++) coastDw[i] = rgba[i * 4];
  }
  const plates = await platesP;
  const out: WaterAssets = {
    gravity, capillary, plates: plates?.data ?? null, plateSize: plates?.size ?? 1, plateCount: m.plateUrls?.length ?? 0,
    bedDetail, bedRing, coastDw, ms: performance.now() - t0,
  };
  const transfer: Transferable[] = [bedDetail.buffer, bedRing.buffer];
  if (gravity && capillary) transfer.push(...gravity.variants.map((v) => v.buffer), capillary.texels.buffer);
  if (coastDw) transfer.push(coastDw.buffer);
  if (plates) transfer.push(plates.data.buffer);
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(out, transfer);
};
