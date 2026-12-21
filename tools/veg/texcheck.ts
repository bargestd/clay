// The plants' textures made both ways and compared byte for byte: the TypeScript the vegetation's worker ran until
// 12 Dec 2026 (src/veg/coverMips.ts, and halve / halveFlat / flipInto kept here as they were in
// src/workers/veg.worker.ts) against the Rust the textures' worker runs now (wasm/accra-veg tex.rs,
// src/workers/vegTex.worker.ts). Every file the game loads, at every halving a preset asks for. In a page of the game's
// dev or look server:
//   const T = await import('/tools/veg/texcheck.ts'); window.job = T.texCheck().then((r) => (window.res = r));
import init, { TexKit } from '../../src/wasm/veg/accra_veg.js';
import { ENC, LIN, coverMips } from '../../src/veg/coverMips';

// ---- the reference, as src/workers/veg.worker.ts had it
function halve(src: Uint8Array, n: number, layers: number): Uint8Array {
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
function flipInto(dst: Uint8Array, at: number, src: Uint8Array, w: number, y0: number, h: number): void {
  for (let y = 0; y < h; y++) dst.set(src.subarray((y0 + h - 1 - y) * w * 4, (y0 + h - y) * w * 4), at + y * w * 4);
}
function halveFlat(src: Uint8Array, w: number, h: number, srgb: boolean): Uint8Array {
  const mw = w >> 1, mh = h >> 1, out = new Uint8Array(mw * mh * 4);
  const enc = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const i = (y * 2 * w + x * 2) * 4, j = i + w * 4, o = (y * mw + x) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = srgb ? enc((LIN[src[i + c]] + LIN[src[i + 4 + c]] + LIN[src[j + c]] + LIN[src[j + 4 + c]]) * 0.25)
      : (src[i + c] + src[i + 4 + c] + src[j + c] + src[j + 4 + c] + 2) >> 2;
    out[o + 3] = (src[i + 3] + src[i + 7] + src[j + 3] + src[j + 7] + 2) >> 2;
  }
  return out;
}

interface Raw { data: Uint8Array; w: number; h: number; fmt: number }
async function raw(url: string): Promise<Raw> {
  const res = await fetch(url);
  const dec = new ImageDecoder({ data: res.body!, type: res.headers.get('content-type') ?? 'image/webp', premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as ImageDecoderInit);
  const { image } = await dec.decode();
  const w = image.displayWidth, h = image.displayHeight, f = image.format;
  const data = new Uint8Array(w * h * 4);
  let fmt = f === 'RGBA' ? 0 : f === 'RGBX' ? 1 : f === 'BGRA' ? 2 : f === 'BGRX' ? 3 : -1;
  if (fmt >= 0) await image.copyTo(data);
  else { await image.copyTo(data, { format: 'RGBA' }); fmt = 0; }   // (a planar format, converted by the decoder, as the workers do)
  image.close(); dec.close();
  return { data, w, h, fmt };
}
/** the old worker's pixels(): RGBA, alpha as stored */
function sorted(r: Raw): Uint8Array {
  const d = r.data.slice();
  if (r.fmt === 2 || r.fmt === 3) for (let i = 0; i < d.length; i += 4) { const t = d[i]; d[i] = d[i + 2]; d[i + 2] = t; }
  if (r.fmt === 1 || r.fmt === 3) for (let i = 3; i < d.length; i += 4) d[i] = 255;
  return d;
}
const diff = (a: Uint8Array, b: Uint8Array): number => {
  if (a.length !== b.length) return -1;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
};

export async function texCheck(base = '/veg/'): Promise<Record<string, unknown>> {
  const wasm = await init();
  const kit = new TexKit(LIN, ENC);
  const mem = () => wasm.memory.buffer;
  const put = (r: Raw, layers: number) => { const at = kit.room(r.w, r.h); new Uint8Array(mem(), at, r.w * r.h * 4).set(r.data); kit.load(r.fmt, layers); };
  const out: Record<string, unknown> = {};
  // flat pictures: flipped whole, then halved `div` times (srgb or not), or a cut-out's cover levels
  for (const [file, div, srgb, cut] of [['leaves_col.png', 0, false, 0], ['leaves_nrm.png', 0, false, 0], ['eden_twigs_nrm.webp', 0, false, 0], ['eden_twigs_nrm.webp', 1, false, 0],
    ['eden_twigs_col.webp', 1, true, 0], ['eden_twigs_col.webp', 0, true, 0.42], ['leaves_col.png', 0, false, 0.5]] as const) {
    const r = await raw(base + file), px = sorted(r);
    const ref0 = new Uint8Array(px.length);
    flipInto(ref0, 0, px, r.w, 0, r.h);
    const tag = `${file} div ${div}${srgb ? ' srgb' : ''}${cut ? ` cut ${cut}` : ''}`;
    if (cut > 0) {
      const t0 = performance.now(), lv = coverMips(ref0.slice(), r.w, r.h, 3, cut, srgb), tsMs = performance.now() - t0;
      put(r, 1);
      const t1 = performance.now(), n = kit.cover(3, cut, srgb), rsMs = performance.now() - t1;
      const bad: number[] = [diff(lv[0].data, new Uint8Array(mem(), kit.px_ptr(), kit.px_len()))];
      for (let l = 1; l <= n; l++) bad.push(lv[l].width === kit.level_w(l) && lv[l].height === kit.level_h(l)
        ? diff(lv[l].data, new Uint8Array(mem(), kit.out_ptr() + kit.level_at(l), kit.level_w(l) * kit.level_h(l) * 4)) : -1);
      out[tag] = { levels: [lv.length - 1, n], badBytesByLevel: bad, tsMs: +tsMs.toFixed(1), rsMs: +rsMs.toFixed(1) };
    } else {
      let ref = ref0, pw = r.w, ph = r.h;
      for (let k = 0; k < div && pw > 8 && ph > 8; k++) { ref = halveFlat(ref, pw, ph, srgb); pw >>= 1; ph >>= 1; }
      put(r, 1);
      kit.halve_flat(div, srgb);
      out[tag] = { size: [pw, ph, kit.width(), kit.height()], badBytes: diff(ref, new Uint8Array(mem(), kit.px_ptr(), kit.px_len())) };
    }
    kit.clear();
  }
  // strips of square layers: each layer flipped, then halved `div` times
  for (const [file, div] of [['eden_bark_col.webp', 0], ['eden_bark_nrm.webp', 0], ['shrub_col.webp', 0], ['shrub_col.webp', 1], ['shrub_nrm.webp', 2]] as const) {
    const r = await raw(base + file), px = sorted(r);
    const size = r.w, layers = Math.round(r.h / size);
    let ref = new Uint8Array(size * size * 4 * layers), sz = size;
    for (let l = 0; l < layers; l++) flipInto(ref, l * size * size * 4, px, size, l * size, size);
    for (let k = 0; k < div && sz > 8; k++) { ref = halve(ref, sz, layers); sz >>= 1; }
    put(r, layers);
    kit.halve_layers(div, layers);
    out[`${file} div ${div}`] = { size: [sz, kit.width()], layers, fmt: r.fmt, badBytes: diff(ref, new Uint8Array(mem(), kit.px_ptr(), kit.px_len())) };
    kit.clear();
  }
  kit.free();
  return out;
}

/** The Rust's mip levels (TexKit.mips, made in the textures' worker since 13 Dec 2026) against the GPU's own
 *  generateMipmap through the same driver, for every picture that takes them in the game: each level of each layer read
 *  back from a framebuffer and compared byte for byte (largest and mean difference, and the share over 1 and over 2).
 *  The sRGB pictures also compared with their colour averaged as stored, to show which way the GPU averages. */
export async function mipCheck(base = '/veg/'): Promise<Record<string, unknown>> {
  const wasm = await init();
  const kit = new TexKit(LIN, ENC);
  const mem = () => wasm.memory.buffer;
  const put = (r: Raw, layers: number) => { const at = kit.room(r.w, r.h); new Uint8Array(mem(), at, r.w * r.h * 4).set(r.data); kit.load(r.fmt, layers); };
  const gl = new OffscreenCanvas(4, 4).getContext('webgl2')!;
  const fb = gl.createFramebuffer();
  const out: Record<string, unknown> = {};
  // [file, layers (0: a flat picture), sides halved first (a preset's smaller layers), sRGB]
  const cases = [['eden_bark_col.webp', 1, 0, true], ['eden_bark_nrm.webp', 1, 0, false], ['shrub_col.webp', 1, 0, true], ['shrub_col.webp', 1, 1, true],
    ['shrub_nrm.webp', 1, 0, false], ['eden_twigs_nrm.webp', 0, 0, false], ['eden_twigs_nrm.webp', 0, 1, false], ['leaves_nrm.png', 0, 0, false]] as const;
  for (const [file, isArray, div, srgb] of cases) {
    const r = await raw(base + file);
    const layers = isArray ? Math.round(r.h / r.w) : 1;
    put(r, layers);
    if (isArray) kit.halve_layers(div, layers); else kit.halve_flat(div, srgb);
    const w = kit.width(), h = kit.height() / layers;
    const level0 = new Uint8Array(mem(), kit.px_ptr(), kit.px_len()).slice();
    const grab = (s: boolean) => {
      const t0 = performance.now(), n = kit.mips(layers, s), ms = performance.now() - t0;
      const lv: Uint8Array[] = [];
      for (let l = 1; l <= n; l++) lv.push(new Uint8Array(mem(), kit.out_ptr() + kit.level_at(l), kit.level_w(l) * kit.level_h(l) * 4 * layers).slice());
      return { lv, ms };
    };
    const rs = grab(srgb), alt = srgb ? grab(false) : null;
    // the GPU's: level 0 sent, generateMipmap, every level and layer read back
    const target = isArray ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tex = gl.createTexture();
    gl.bindTexture(target, tex);
    const fmt = srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, levels = rs.lv.length + 1;
    if (isArray) { gl.texStorage3D(target, levels, fmt, w, h, layers); gl.texSubImage3D(target, 0, 0, 0, 0, w, h, layers, gl.RGBA, gl.UNSIGNED_BYTE, level0); }
    else { gl.texStorage2D(target, levels, fmt, w, h); gl.texSubImage2D(target, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, level0); }
    gl.generateMipmap(target);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const stat = (mine: Uint8Array[]) => {
      let max = 0, sum = 0, over1 = 0, over2 = 0, count = 0;
      const byLevel: number[] = [];
      for (let l = 1; l < levels; l++) {
        const lw = kit.level_w(l), lh = kit.level_h(l), m = mine[l - 1];
        const got = new Uint8Array(lw * lh * 4);
        let lmax = 0;
        for (let z = 0; z < layers; z++) {
          if (isArray) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, l, z);
          else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, l);
          gl.readPixels(0, 0, lw, lh, gl.RGBA, gl.UNSIGNED_BYTE, got);
          const o = z * lw * lh * 4;
          for (let i = 0; i < got.length; i++) {
            const d = Math.abs(got[i] - m[o + i]);
            if (d > lmax) lmax = d;
            sum += d; count++;
            if (d > 1) over1++;
            if (d > 2) over2++;
          }
        }
        byLevel.push(lmax);
        if (lmax > max) max = lmax;
      }
      return { max, mean: +(sum / count).toFixed(4), over1: +(over1 / count).toFixed(5), over2: +(over2 / count).toFixed(5), maxByLevel: byLevel };
    };
    out[`${file}${div ? ` div ${div}` : ''}${srgb ? ' srgb' : ''}`] = {
      size: [w, h, layers], levels: levels - 1, rustMs: +rs.ms.toFixed(1), vsGpu: stat(rs.lv), ...(alt ? { vsGpuIfAveragedAsStored: stat(alt.lv) } : {}),
      glError: gl.getError(),
    };
    gl.deleteTexture(tex);
    kit.clear();
  }
  gl.deleteFramebuffer(fb);
  kit.free();
  return out;
}
