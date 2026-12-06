// The vegetation's worker: everything about the plants that is not a WebGL call (wasm/accra-veg, Rust). It holds the
// plants of the loaded chunks, and nothing of them stays on the page's main thread:
//   - a chunk's records come here as the generator's worker made them (transferred through the page untouched); what
//     goes back is its impostors as vertices and the place in a block of vertices they were given ('far');
//   - when the camera has moved or turned enough the page sends two buffers with the camera in the head of the first,
//     and gets them back holding the instance lists, each at its own fixed place (the page's vertex buffers point at
//     those places once; it swaps the buffers in and copies nothing), with the counts and the runs of impostors in
//     view in the head ('lists');
//   - the textures are fetched, decoded and cut into layers here ('textures').
// What is left on the main thread is WebGL: the uploads of these buffers and the draws.
import init, { Selector } from '../wasm/veg/accra_veg.js';
import { VEG_H, VEG_HEAD, VEG_HEAD_IN, VEG_HEAD_OUT, VEG_RUNS, type VegAnswer, type VegRequest, type VegTexWant } from '../veg/wire';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;
let sel: Selector | null = null;
let memory: WebAssembly.Memory | null = null;
let farVerts = 4;
const queue: VegRequest[] = [];
const NONE = 0xffffffff;
const post = (m: VegAnswer, t: Transferable[] = []) => scope.postMessage(m, t);
// the canopy tiles (src/render/canopyAtlas.ts): kept for the chunks near the camera (within `canopyR` each way, let go
// 150 m past it), from the loaded chunks' centres by key. A tile takes the trees of its neighbours too, so theirs are
// sent again when a chunk comes or goes
let canopyR = 0, camX = 1e9, camZ = 1e9;
const centres = new Map<number, [number, number]>();
const sent = new Set<number>();
const CHUNK = 500, CAN_N = 128;
function canopyTile(ox: number, oz: number): void {
  if (!sel || !memory) return;
  sel.canopy(ox, oz, CHUNK / 2);
  const tile = new Uint8Array(CAN_N * CAN_N);
  tile.set(new Uint8Array(memory.buffer, sel.canopy_ptr(), CAN_N * CAN_N));
  post({ type: 'canopy', ox, oz, tile }, [tile.buffer]);
}
function canopyAround(ox: number, oz: number): void {
  for (const [k, [x, z]] of centres) if (sent.has(k) && Math.abs(x - ox) < CHUNK * 1.5 && Math.abs(z - oz) < CHUNK * 1.5 && (x !== ox || z !== oz)) canopyTile(x, z);
}
const near = (x: number, z: number, r: number) => Math.max(Math.abs(x - camX), Math.abs(z - camZ)) < r;
function canopyNear(): void {
  for (const [k, [x, z]] of centres) {
    if (!sent.has(k) && near(x, z, canopyR)) { sent.add(k); canopyTile(x, z); }
    else if (sent.has(k) && !near(x, z, canopyR + 150)) { sent.delete(k); post({ type: 'canopy', ox: x, oz: z, tile: null }); }
  }
}

function handle(m: VegRequest): void {
  if (!sel || !memory) return;
  if (m.type === 'add') {
    sel.add_chunk(m.key, m.ox, m.oz, m.inst, m.prm, m.cells);
    if (canopyR > 0) {
      centres.set(m.key, [m.ox, m.oz]);
      if (sent.has(m.key) || near(m.ox, m.oz, canopyR)) {
        sent.add(m.key);
        canopyTile(m.ox, m.oz);
        canopyAround(m.ox, m.oz);
      }
    }
    const block = sel.far_block(), emptied = sel.far_emptied();
    if (block === NONE) {
      if (emptied !== NONE) post({ type: 'freed', block: emptied });
      return;
    }
    const n = sel.far_n(), nv = n * farVerts;
    // its vertices, copied once out of the selector's memory into buffers that travel
    const vf = new Float32Array(nv * 4), vb = new Uint8Array(nv * 4);
    vf.set(new Float32Array(memory.buffer, sel.far_f_ptr(), nv * 4));
    vb.set(new Uint8Array(memory.buffer, sel.far_b_ptr(), nv * 4));
    post({ type: 'far', key: m.key, block, start: sel.far_start(), n, ox: sel.far_ox(), oz: sel.far_oz(), vf, vb, emptied: emptied === NONE ? -1 : emptied }, [vf.buffer, vb.buffer]);
  } else if (m.type === 'remove') {
    sel.remove_chunk(m.key);
    const c = centres.get(m.key);
    centres.delete(m.key);
    if (c && sent.delete(m.key)) {
      post({ type: 'canopy', ox: c[0], oz: c[1], tile: null });
      canopyAround(c[0], c[1]);
    }
    const emptied = sel.far_emptied();
    if (emptied !== NONE) post({ type: 'freed', block: emptied });
  } else if (m.type === 'select') {
    const { f, b } = m, p = f.subarray(0, VEG_HEAD_IN);
    if (canopyR > 0) { camX = p[0]; camZ = p[2]; canopyNear(); }
    let ms = 0;
    let bench: number[] | null = null;
    if (m.runs) {
      const t: number[] = [];
      for (let k = 0; k < m.runs; k++) { const t0 = performance.now(); sel.select(p); t.push(performance.now() - t0); }
      t.sort((x, y) => x - y);
      bench = [t[0], t[t.length >> 1], t[Math.floor(t.length * 0.99)], t[t.length - 1]];
      ms = bench[1];
    } else {
      const t0 = performance.now();
      sel.select(p);
      ms = performance.now() - t0;
    }
    // the lists, each at its place, and the head: one copy each out of the selector's memory
    const total = sel.out_len(), runs = Math.min(sel.ranges_len(), VEG_RUNS);
    if (total) {
      f.set(new Float32Array(memory.buffer, sel.out_f_ptr(), total * 4), VEG_HEAD * 4);
      b.set(new Uint8Array(memory.buffer, sel.out_b_ptr(), total * 4), VEG_HEAD * 4);
    }
    f.set(new Float32Array(memory.buffer, sel.head_ptr(), VEG_HEAD_OUT), 0);
    f.set(new Float32Array(memory.buffer, sel.ranges_ptr(), runs * 3), VEG_H.run0);
    f[VEG_H.runs] = runs;
    f[VEG_H.ms] = ms;
    for (let k = 0; k < 4; k++) f[VEG_H.bench + k] = bench ? bench[k] : -1;
    post({ type: 'lists', id: m.id, f, b }, [f.buffer, b.buffer]);
  }
}

// ---- textures: spiderbench's files as it ships them (public/veg, copied by tools/veg/bake.mjs), decoded here to the
// bytes the GPU takes, so that the page's part is one copy into WebGL
async function bitmap(url: string, flip: boolean): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  // (the leaf atlas's channels are data, not colour: nothing may be premultiplied or converted)
  return createImageBitmap(await res.blob(), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** A file's pixels, top row first, RGBA as stored (alpha not multiplied in): null where the browser has no decoder
 *  that gives them (the callers then fall back on a bitmap). */
async function pixels(url: string): Promise<{ data: Uint8Array; w: number; h: number } | null> {
  if (typeof ImageDecoder === 'undefined') return null;
  try {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    // (premultiplyAlpha is Chromium's: its decoder multiplies alpha in unless told not to; others ignore the word)
    const init = { data: res.body, type: res.headers.get('content-type') ?? (url.endsWith('.png') ? 'image/png' : 'image/webp'), premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    const dec = new ImageDecoder(init as ImageDecoderInit);
    const { image } = await dec.decode();
    const w = image.displayWidth, h = image.displayHeight, fmt = image.format;
    const data = new Uint8Array(w * h * 4);
    let ok = fmt === 'RGBA' || fmt === 'RGBX' || fmt === 'BGRA' || fmt === 'BGRX';
    if (ok) {
      await image.copyTo(data);
      if (fmt === 'BGRA' || fmt === 'BGRX') for (let i = 0; i < data.length; i += 4) { const t = data[i]; data[i] = data[i + 2]; data[i + 2] = t; }
      if (fmt === 'RGBX' || fmt === 'BGRX') for (let i = 3; i < data.length; i += 4) data[i] = 255;
    } else if (fmt) {
      // (a planar format: the decoder converts where it can)
      try { await image.copyTo(data, { format: 'RGBA' }); ok = true; } catch { ok = false; }
    }
    image.close();
    dec.close();
    return ok ? { data, w, h } : null;
  } catch {
    return null;
  }
}

/** square RGBA layers of side `n`, each to side n / 2 by the mean of four texels */
function halve(src: Uint8Array, n: number, layers: number): Uint8Array<ArrayBuffer> {
  const m = n >> 1, out = new Uint8Array(m * m * 4 * layers);
  for (let l = 0; l < layers; l++) {
    const a = l * n * n * 4, b = l * m * m * 4;
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const i = a + (y * 2 * n + x * 2) * 4, j = i + n * 4, o = b + (y * m + x) * 4;
      for (let c = 0; c < 4; c++) out[o + c] = (src[i + c] + src[i + 4 + c] + src[j + c] + src[j + 4 + c] + 2) >> 2;
    }
  }
  return out;
}

/** rows `y0` to `y0 + h` of `src` (w wide), bottom row first, into `dst` at `at` */
function flipInto(dst: Uint8Array, at: number, src: Uint8Array, w: number, y0: number, h: number): void {
  for (let y = 0; y < h; y++) dst.set(src.subarray((y0 + h - 1 - y) * w * 4, (y0 + h - y) * w * 4), at + y * w * 4);
}

async function textures(w: VegTexWant): Promise<void> {
  const flat = async (name: string, file: string) => {
    const px = await pixels(w.base + file);
    if (px) {
      const data = new Uint8Array(px.data.length);
      flipInto(data, 0, px.data, px.w, 0, px.h);
      post({ type: 'layers', name, data, size: px.w, layers: 0, h: px.h }, [data.buffer]);
      return;
    }
    const bm = await bitmap(w.base + file, true);
    post({ type: 'bitmap', name, bitmap: bm }, [bm]);
  };
  // the bark files are strips of square layers, top to bottom; `div`: each layer's side halved that many times (a box
  // filter, as a mip level is made), for a preset that takes smaller layers (Quality.shrubTexPx)
  const strip = async (name: string, file: string, div = 0) => {
    const px = await pixels(w.base + file);
    if (px) {
      const size = px.w, layers = Math.round(px.h / size);
      let data = new Uint8Array(size * size * 4 * layers);
      for (let l = 0; l < layers; l++) flipInto(data, l * size * size * 4, px.data, size, l * size, size);
      let sz = size;
      for (let k = 0; k < div && sz > 8; k++) { data = halve(data, sz, layers); sz >>= 1; }
      post({ type: 'layers', name, data, size: sz, layers }, [data.buffer]);
      return;
    }
    // (opaque, so a canvas reads them back exactly)
    const bm = await bitmap(w.base + file, false);
    const size = bm.width, layers = Math.round(bm.height / size);
    const cv = new OffscreenCanvas(size, size), cx = cv.getContext('2d', { willReadFrequently: true })!;
    let data = new Uint8Array(size * size * 4 * layers);
    for (let l = 0; l < layers; l++) {
      cx.setTransform(1, 0, 0, -1, 0, size);
      cx.clearRect(0, 0, size, size);
      cx.drawImage(bm, 0, l * size, size, size, 0, 0, size, size);
      data.set(cx.getImageData(0, 0, size, size).data, l * size * size * 4);
    }
    bm.close();
    let sz = size;
    for (let k = 0; k < div && sz > 8; k++) { data = halve(data, sz, layers); sz >>= 1; }
    post({ type: 'layers', name, data, size: sz, layers }, [data.buffer]);
  };
  if (w.leaf) await flat('leaf', 'leaves_col.png');
  if (w.leafN) await flat('leafN', 'leaves_nrm.png');
  if (w.bark) await strip('bark', 'bark_col.webp');
  if (w.barkN) await strip('barkN', 'bark_nrm.webp');
  // the shrubs' painted atlas (tools/veg/shrubtex.ts): colour with the outline in alpha; relief, gloss and the tint flag
  if (w.shrub) {
    const div = Math.max(0, Math.round(Math.log2(256 / (w.shrubPx || 256))));
    await strip('shrubC', 'shrub_col.webp', div); await strip('shrubN', 'shrub_nrm.webp', div);
  }
  // the coconut palm's bark (evolveduk's, CC-BY 4.0: tools/veg/palmpatch.mjs)
  // the palms': the coconut palm's bark (evolveduk's), the royal palm's trunk and crownshaft (PlantCatalog's); CC-BY 4.0,
  // taken out of their models by tools/veg/palmpatch.mjs
  if (w.palm) {
    for (const [name, file] of [['palmC', 'palm_bark_col.webp'], ['palmN', 'palm_bark_nrm.webp'], ['royalC', 'royal_trunk_col.png'],
      ['royalN', 'royal_trunk_nrm.png'], ['shaftC', 'royal_shaft_col.png'], ['shaftN', 'royal_shaft_nrm.png']]) await flat(name, file);
  }
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as VegRequest;
  if (m.type === 'init') {
    init().then((wasm) => {
      memory = wasm.memory;
      sel = new Selector(m.caps);
      sel.set_species(m.heights, m.arch);
      sel.set_shrubs(m.shrubH);
      farVerts = m.farVerts;
      canopyR = m.canopy ?? 0;
      // (a chunk within 4 km of its block's origin: a float there is good to half a millimetre)
      sel.set_far(m.farVerts, m.farPlants, 4000);
      // the impostors' indices: two triangles to every four vertices
      const quads = (m.farPlants * m.farVerts) / 4, index = new Uint16Array(quads * 6);
      for (let k = 0; k < quads; k++) {
        const v = k * 4, o = k * 6;
        index[o] = v; index[o + 1] = v + 1; index[o + 2] = v + 2; index[o + 3] = v; index[o + 4] = v + 2; index[o + 5] = v + 3;
      }
      post({ type: 'ready', index }, [index.buffer]);
      for (const q of queue.splice(0)) handle(q);
    }).catch((err: unknown) => post({ type: 'failed', what: `selector: ${String(err)}` }));
  } else if (m.type === 'textures') {
    // (the textures do not wait for the selector)
    textures(m).catch((err: unknown) => post({ type: 'failed', what: `textures: ${String(err)}` }));
  } else if (!sel) queue.push(m);
  else handle(m);
};
