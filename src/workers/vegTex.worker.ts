// The plants' textures, decoded to the bytes the GPU takes (Kobina, 12 Dec 2026: "i need this rust migration for the
// entire eden tree"): each file in public/veg decoded straight into the Rust's memory (wasm/accra-veg tex.rs), its rows
// turned bottom-first and its channels put in RGBA order there, the twig atlas's own cover levels made there (513 ms
// in TypeScript: src/veg/coverMips.ts, which stays the reference, tools/veg/texcheck.ts), a preset's smaller sides
// halved there; then copied out once and handed to the page, as the vegetation's worker did before.
//
// A worker of its own, made by src/render/vegetation.ts for the load and closed when the textures are sent: the 4096 x
// 2048 atlas and its levels pass through the module's memory (about 110 MB at the top), which a wasm instance never
// gives back, so it must not live in a worker that stays.
import init, { TexKit } from '../wasm/veg/accra_veg.js';
import { ENC, LIN } from '../veg/coverMips';
import type { VegAnswer, VegTexWant } from '../veg/wire';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope & { close(): void };
const post = (m: VegAnswer, transfer: Transferable[] = []) => scope.postMessage(m, transfer);
let kit: TexKit;
let memory: WebAssembly.Memory;

/** the module's bytes from `at` (`n` of them), copied out to travel */
const copyOut = (at: number, n: number) => new Uint8Array(memory.buffer, at, n).slice();

async function bitmap(url: string, flip: boolean): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  // (the leaf atlas's channels are data, not colour: nothing may be premultiplied or converted)
  return createImageBitmap(await res.blob(), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** A file decoded into the module (`kit.room`), sorted there to RGBA, bottom row first within each of `layers` bands
 *  (0: one band of the whole height, a flat picture; else the file is a strip of square layers its width a side);
 *  false where the browser has no decoder that gives the pixels (the callers then fall back on a bitmap) */
async function decode(url: string, layers: number): Promise<boolean> {
  if (typeof ImageDecoder === 'undefined') return false;
  try {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    // (premultiplyAlpha is Chromium's: its decoder multiplies alpha in unless told not to; others ignore the word)
    const init = { data: res.body, type: res.headers.get('content-type') ?? (url.endsWith('.png') ? 'image/png' : 'image/webp'), premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    const dec = new ImageDecoder(init as ImageDecoderInit);
    const { image } = await dec.decode();
    let code = -1;
    try {
      const w = image.displayWidth, h = image.displayHeight, fmt = image.format;
      const at = kit.room(w, h), into = new Uint8Array(memory.buffer, at, w * h * 4);
      code = fmt === 'RGBA' ? 0 : fmt === 'RGBX' ? 1 : fmt === 'BGRA' ? 2 : fmt === 'BGRX' ? 3 : -1;
      if (code >= 0) await image.copyTo(into);
      else if (fmt) {
        // (a planar format: the decoder converts where it can)
        try { await image.copyTo(into, { format: 'RGBA' }); code = 0; } catch { code = -1; }
      }
    } finally {
      // (the frame and the decoder closed however the copy went)
      image.close();
      dec.close();
    }
    if (code < 0) return false;
    kit.load(code, layers > 0 ? Math.round(kit.height() / kit.width()) : 1);
    return true;
  } catch {
    return false;
  }
}

/** The loaded picture's mip levels down to 1 x 1, made in the Rust (TexKit.mips: within 2 of 255 of the GPU's own,
 *  tools/veg/texcheck.ts mipCheck) and copied out to travel, each holding all `layers` layers: the page sends them
 *  as they are, so the GPU builds no mipmaps while the game runs (three.js rebuilt a texture array's every level after
 *  each layer, 118 times for the barks and the shrubs, about 17 ms of the GPU a time; 13 Dec 2026) */
function levels(layers: number, srgb: boolean): Uint8Array<ArrayBuffer>[] {
  const n = kit.mips(layers, srgb), out: Uint8Array<ArrayBuffer>[] = [];
  for (let l = 1; l <= n; l++) out.push(copyOut(kit.out_ptr() + kit.level_at(l), kit.level_w(l) * kit.level_h(l) * 4 * layers));
  return out;
}

async function textures(w: VegTexWant): Promise<void> {
  // `cut`: a cut-out picture (the twig atlas), its levels made here so the leaves keep their cover as they get smaller
  // on screen (the GPU's own mips thin them away), the shader's alpha test the cut
  const flat = async (name: string, file: string, div = 0, srgb = false, cut = 0) => {
    if (await decode(w.base + file, 0)) {
      if (cut > 0) {
        const t0 = performance.now(), n = kit.cover(3, cut, srgb);
        // (level 0 the picture; the first level whose sides are both over 8, `div` levels down at most, the base)
        const lw = (l: number) => (l === 0 ? kit.width() : kit.level_w(l)), lh = (l: number) => (l === 0 ? kit.height() : kit.level_h(l));
        let k = 0;
        while (k < div && lw(k) > 8 && lh(k) > 8) k++;
        const at = (l: number) => (l === 0 ? kit.px_ptr() : kit.out_ptr() + kit.level_at(l));
        const d0 = copyOut(at(k), lw(k) * lh(k) * 4), mips: Uint8Array<ArrayBuffer>[] = [];
        for (let l = k + 1; l <= n; l++) mips.push(copyOut(at(l), lw(l) * lh(l) * 4));
        post({ type: 'layers', name, data: d0, size: lw(k), layers: 0, h: lh(k), mips, ms: performance.now() - t0 }, [d0.buffer, ...mips.map((m) => m.buffer)]);
        kit.clear();
        return;
      }
      kit.halve_flat(div, srgb);
      const data = copyOut(kit.px_ptr(), kit.px_len()), mips = levels(1, srgb);
      post({ type: 'layers', name, data, size: kit.width(), layers: 0, h: kit.height(), mips }, [data.buffer, ...mips.map((m) => m.buffer)]);
      kit.clear();
      return;
    }
    const bm = await bitmap(w.base + file, true);
    post({ type: 'bitmap', name, bitmap: bm }, [bm]);
  };
  // the bark files are strips of square layers, top to bottom; `div`: each layer's side halved that many times (a box
  // filter, as a mip level is made), for a preset that takes smaller layers (Quality.shrubTexPx)
  const strip = async (name: string, file: string, div = 0, srgb = false) => {
    let layers: number;
    if (await decode(w.base + file, 1)) layers = Math.round(kit.height() / kit.width());
    else {
      // (opaque, so a canvas reads them back exactly, each layer turned as it is drawn)
      const bm = await bitmap(w.base + file, false);
      const size = bm.width;
      layers = Math.round(bm.height / size);
      const cv = new OffscreenCanvas(size, size), cx = cv.getContext('2d', { willReadFrequently: true })!;
      const at = kit.room(size, size * layers);
      for (let l = 0; l < layers; l++) {
        cx.setTransform(1, 0, 0, -1, 0, size);
        cx.clearRect(0, 0, size, size);
        cx.drawImage(bm, 0, l * size, size, size, 0, 0, size, size);
        new Uint8Array(memory.buffer, at + l * size * size * 4, size * size * 4).set(cx.getImageData(0, 0, size, size).data);
      }
      bm.close();
    }
    kit.halve_layers(div, layers);
    const data = copyOut(kit.px_ptr(), kit.px_len()), mips = levels(layers, srgb);
    post({ type: 'layers', name, data, size: kit.width(), layers, mips }, [data.buffer, ...mips.map((m) => m.buffer)]);
    kit.clear();
  };
  // (the far shrubs' pictures first: tools/veg/shrubfar.py)
  if (w.shrubFar) await strip('shrubF', 'shrub_far.webp', 0, true);
  if (w.leaf) await flat('leaf', 'leaves_col.png');
  if (w.leafN) await flat('leafN', 'leaves_nrm.png');
  // our trees' twig atlas (tools/veg/treebake.mjs: the playground's photo leaves, sRGB) and their scanned barks
  if (w.twig) await flat('twig', 'eden_twigs_col.webp', w.twigDiv ?? 0, true, 0.42);
  if (w.twigN) await flat('twigN', 'eden_twigs_nrm.webp', w.twigDiv ?? 0);
  if (w.bark) await strip('bark', 'eden_bark_col.webp', 0, true);
  if (w.barkN) await strip('barkN', 'eden_bark_nrm.webp');
  // (the far trees' impostors are KTX2, transcoded on the page: src/render/vegetation.ts textures)
  // the shrubs' painted atlas (tools/veg/shrubtex.ts): colour with the outline in alpha; relief, gloss and the tint flag
  if (w.shrub) {
    const div = Math.max(0, Math.round(Math.log2(256 / (w.shrubPx || 256))));
    await strip('shrubC', 'shrub_col.webp', div, true); await strip('shrubN', 'shrub_nrm.webp', div);
  }
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as { type: 'textures' } & VegTexWant;
  if (m.type !== 'textures') return;
  init().then((wasm) => {
    memory = wasm.memory;
    kit = new TexKit(LIN, ENC);
    return textures(m);
  }).catch((err: unknown) => post({ type: 'failed', what: `textures: ${String(err)}` }))
    // (all sent: the worker and its memory go; the messages already posted still arrive)
    .finally(() => scope.close());
};
