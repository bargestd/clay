// Mip levels for a cut-out picture (leaf cards, twig atlases, an alpha map) that keep its cover (12 Dec 2026, Kobina:
// "the leaves texture seems heavily compressed in the forest view than individual view"). A GPU's own mips average a
// leaf's cut-out with the empty space round it, so a smaller level's alpha falls under the shader's cut and the leaves
// vanish as a tree gets smaller on screen: the near trees went thin and bare in the line-up and the forest, and their
// impostors, baked from every leaf, looked twice as full as they did. Here each level's colour is the mean of the
// texels above it weighted by their cover (the empty space lends it nothing), and its cover is the plain mean scaled
// so that the texels that pass the cut are as many as level 0's in the same place (I. Castano's coverage-preserving
// mips, as The Witness made its foliage's): the scale is found for each tile of the level from the level's own
// values (the share level 0 covers there picks the quantile the cut must fall at) and blended between tiles' middles,
// so no tile's edge shows. The cover stays smooth: no dither, no pattern of dots (the first version of this, 12 Dec,
// error-diffused it all or nothing and the far crowns showed hatching from the air). Level 0 is kept as it is. Pure:
// for the page or a worker.

export interface MipLevel { data: Uint8Array; width: number; height: number }

/** the sRGB decode of a byte (f32) and the encode of 4096 steps of light, as the levels use them; handed to the Rust
 *  (wasm/accra-veg tex.rs) as they are, so its levels are these to the byte */
export const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export const ENC = Uint8Array.from({ length: 4096 }, (_, i) => { const v = i / 4095; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); });

/** `rgba` level 0 (w x h, RGBA8), `ch` the channel that is the cover (3 alpha; 1 green, three's alphaMap), `cut` the
 *  shader's test, `srgb` its colour averaged as light; the levels down to 1 x 1, level 0 first (its own bytes) */
export function coverMips(rgba: Uint8Array, w: number, h: number, ch = 3, cut = 0.5, srgb = false): MipLevel[] {
  const out: MipLevel[] = [{ data: rgba, width: w, height: h }];
  // (the cover in floats, carried down: the next level's mean is of the true cover, not of the dithered bytes)
  let cov = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) cov[i] = rgba[i * 4 + ch] / 255;
  // (level 0's texels over the cut, summed over the rectangle from the corner: any tile's count in four reads)
  const pass0 = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += cov[y * w + x] >= cut ? 1 : 0;
      pass0[(y + 1) * (w + 1) + x + 1] = pass0[y * (w + 1) + x + 1] + row;
    }
  }
  let src = rgba, sw = w, sh = h;
  while (sw > 1 || sh > 1) {
    const dw = Math.max(1, sw >> 1), dh = Math.max(1, sh >> 1);
    const dst = new Uint8Array(dw * dh * 4), dc = new Float32Array(dw * dh);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      let r = 0, g = 0, b = 0, a = 0, wsum = 0, pr = 0, pg = 0, pb = 0, n = 0;
      for (let oy = 0; oy < 2; oy++) for (let ox = 0; ox < 2; ox++) {
        const sx = Math.min(sw - 1, 2 * x + ox), sy = Math.min(sh - 1, 2 * y + oy), i = sy * sw + sx, k = i * 4, c = cov[i];
        const cr = srgb ? LIN[src[k]] : src[k], cg = srgb ? LIN[src[k + 1]] : src[k + 1], cb = srgb ? LIN[src[k + 2]] : src[k + 2];
        r += cr * c; g += cg * c; b += cb * c; wsum += c;
        pr += cr; pg += cg; pb += cb; a += c; n++;
      }
      const o = (y * dw + x) * 4;
      if (wsum > 1e-4) { r /= wsum; g /= wsum; b /= wsum; } else { r = pr / n; g = pg / n; b = pb / n; }
      if (srgb) { dst[o] = ENC[Math.round(r * 4095)]; dst[o + 1] = ENC[Math.round(g * 4095)]; dst[o + 2] = ENC[Math.round(b * 4095)]; }
      else { dst[o] = r; dst[o + 1] = g; dst[o + 2] = b; }
      dst[o + 3] = 255;
      dc[y * dw + x] = a / n;
    }
    // the cover: the mean, scaled tile by tile so the share over the cut is level 0's there
    const lv = out.length;                       // (this level's number: a texel is 2^lv of level 0's across)
    const scale = coverScales(dc, dw, dh, lv, pass0, w, h, cut);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      const i = y * dw + x;
      dst[i * 4 + ch] = Math.round(255 * Math.min(1, dc[i] * scaleAt(scale, x, y, lv)));
      if (ch !== 3) dst[i * 4 + 3] = 255;
    }
    out.push({ data: dst, width: dw, height: dh });
    src = dst; cov = dc; sw = dw; sh = dh;
  }
  return out;
}

/** a level's tiles: TILE texels a side (TILE << level of level 0's), never fewer than MIN_TILE */
const TILE = 32, MIN_TILE = 4;
interface Scales { s: Float32Array; tw: number; th: number; tile: number }

/** each tile's scale: the cut over the value its texels' share-over-the-cut must start at (level 0's share of the same
 *  ground), found from a histogram of the tile's means */
function coverScales(dc: Float32Array, dw: number, dh: number, lv: number, pass0: Uint32Array, w: number, h: number, cut: number): Scales {
  const tile = Math.max(MIN_TILE, TILE >> lv);
  const tw = Math.ceil(dw / tile), th = Math.ceil(dh / tile), S = new Float32Array(tw * th);
  const hist = new Uint32Array(256);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const x0 = tx * tile, y0 = ty * tile, x1 = Math.min(dw, x0 + tile), y1 = Math.min(dh, y0 + tile);
    // level 0's share over the cut on the same ground
    const X0 = Math.min(w, x0 << lv), Y0 = Math.min(h, y0 << lv), X1 = Math.min(w, x1 << lv), Y1 = Math.min(h, y1 << lv);
    const area = (X1 - X0) * (Y1 - Y0);
    const on = area > 0 ? pass0[Y1 * (w + 1) + X1] - pass0[Y0 * (w + 1) + X1] - pass0[Y1 * (w + 1) + X0] + pass0[Y0 * (w + 1) + X0] : 0;
    if (on === 0) { S[ty * tw + tx] = 0; continue; }
    hist.fill(0);
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { hist[Math.min(255, Math.floor(dc[y * dw + x] * 256))]++; n++; }
    // the texels to keep over the cut, from the top of the histogram down
    const want = (on / area) * n;
    let cum = 0, b = 255;
    for (; b > 0; b--) { cum += hist[b]; if (cum >= want) break; }
    S[ty * tw + tx] = cut / Math.max(b / 256, 1 / 512);
  }
  return { s: S, tw, th, tile };
}

/** a texel's scale: its tiles' scales blended by where it is between their middles (a tile with no cover gives its
 *  neighbours' its own nothing only within itself) */
function scaleAt(sc: Scales, x: number, y: number, _lv: number): number {
  const fx = Math.min(sc.tw - 1, Math.max(0, (x + 0.5) / sc.tile - 0.5)), fy = Math.min(sc.th - 1, Math.max(0, (y + 0.5) / sc.tile - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(sc.tw - 1, x0 + 1), y1 = Math.min(sc.th - 1, y0 + 1);
  const ax = fx - x0, ay = fy - y0, s = sc.s, tw = sc.tw;
  const a = s[y0 * tw + x0], b = s[y0 * tw + x1], c = s[y1 * tw + x0], d = s[y1 * tw + x1];
  // (an empty tile's 0 is left out of the blend: its own texels' cover is 0 anyway, and its neighbours keep theirs)
  const ka = a > 0 ? (1 - ax) * (1 - ay) : 0, kb = b > 0 ? ax * (1 - ay) : 0, kc = c > 0 ? (1 - ax) * ay : 0, kd = d > 0 ? ax * ay : 0;
  const wsum = ka + kb + kc + kd;
  return wsum > 0 ? (a * ka + b * kb + c * kc + d * kd) / wsum : 0;
}
