//! The plants' textures as the GPU takes them (Kobina, 12 Dec 2026: "i need this rust migration for the entire eden
//! tree"): a decoded picture's rows turned bottom-first and its channels put in RGBA order; a cut-out's own mip levels
//! that keep its cover (src/veg/coverMips.ts: the twig atlas, 4096 x 2048, 513 ms in TypeScript in the worker); a flat
//! picture's or a strip of layers' sides halved by a box of four. Byte for byte what the TypeScript made
//! (tools/veg/texcheck.ts), its tables (the sRGB decode as f32, the encode as 4096 bytes) handed over as they are.
//!
//! Run in a worker of its own that is closed once the textures are in (src/workers/vegTex.worker.ts): the 32 MB picture
//! and its levels pass through this module's memory, which a wasm instance never gives back.

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct TexKit {
    lin: Vec<f32>,
    enc: Vec<u8>,
    /// the picture being worked on (RGBA, bottom row first)
    px: Vec<u8>,
    w: usize,
    h: usize,
    /// the levels made below it, one after another, and where each starts, its width and height
    out: Vec<u8>,
    at: Vec<u32>,
    lw: Vec<u32>,
    lh: Vec<u32>,
}

/// Math.round for the non-negative numbers here: the nearest integer, a half up
#[inline]
fn round(v: f64) -> f64 {
    let f = v.floor();
    if v - f >= 0.5 { f + 1.0 } else { f }
}

#[wasm_bindgen]
impl TexKit {
    #[wasm_bindgen(constructor)]
    pub fn new(lin: &[f32], enc: &[u8]) -> TexKit {
        TexKit { lin: lin.to_vec(), enc: enc.to_vec(), px: Vec::new(), w: 0, h: 0, out: Vec::new(), at: Vec::new(), lw: Vec::new(), lh: Vec::new() }
    }

    /// Room for a w x h picture (RGBA): its bytes are written straight into it (`px_ptr`), then `load` sorts them
    pub fn room(&mut self, w: u32, h: u32) -> *mut u8 {
        self.w = w as usize;
        self.h = h as usize;
        self.px.clear();
        self.px.resize(self.w * self.h * 4, 0);
        self.px.as_mut_ptr()
    }

    /// The picture written into `room` as the decoder gave it (top row first), made RGBA with alpha as stored and bottom
    /// row first, within each of `layers` bands of rows on its own (a strip of square layers: each layer's rows turned
    /// in place, as src/workers/veg.worker.ts flipInto did). `fmt`: 0 RGBA, 1 RGBX (alpha 255), 2 BGRA, 3 BGRX.
    pub fn load(&mut self, fmt: u32, layers: u32) {
        let (w, h) = (self.w, self.h);
        let px = &mut self.px;
        if fmt == 2 || fmt == 3 {
            for i in (0..px.len()).step_by(4) {
                px.swap(i, i + 2);
            }
        }
        if fmt == 1 || fmt == 3 {
            for i in (3..px.len()).step_by(4) {
                px[i] = 255;
            }
        }
        let layers = layers.max(1) as usize;
        let lh = h / layers;
        let row = w * 4;
        for l in 0..layers {
            let y0 = l * lh;
            for j in 0..lh / 2 {
                let (a, b) = (y0 + j, y0 + lh - 1 - j);
                let (top, bottom) = px.split_at_mut(b * row);
                top[a * row..a * row + row].swap_with_slice(&mut bottom[..row]);
            }
        }
    }

    pub fn px_ptr(&self) -> *const u8 {
        self.px.as_ptr()
    }
    pub fn px_len(&self) -> usize {
        self.px.len()
    }

    /// src/veg/coverMips.ts coverMips over the loaded picture: its levels below it down to 1 x 1 (`levels()` of them),
    /// `ch` the cover's channel, `cut` the shader's test, `srgb` the colour averaged as light. Each value as the
    /// TypeScript makes it, in the same order (a byte's cover and its sRGB decode read from tables of what the division
    /// and the decode give; a texel's place among the tiles from per-column and per-row tables), rows walked as slices
    pub fn cover(&mut self, ch: u32, cut: f64, srgb: bool) -> u32 {
        let (w, h) = (self.w, self.h);
        let ch = ch as usize;
        self.out.clear();
        self.out.reserve(w * h * 4 / 3 + 64);
        self.at.clear();
        self.lw.clear();
        self.lh.clear();
        // a byte's cover (f32, as the TypeScript keeps it) and whether it is over the cut
        let mut cov_of = [0f32; 256];
        let mut on_of = [0u32; 256];
        for v in 0..256 {
            cov_of[v] = (v as f64 / 255.0) as f32;
            on_of[v] = ((cov_of[v] as f64) >= cut) as u32;
        }
        // the colour a byte stands for in the means: its light (the f32 decode) or itself
        let mut col_of = [0f64; 256];
        for v in 0..256 {
            col_of[v] = if srgb { self.lin[v] as f64 } else { v as f64 };
        }
        // level 0's texels over the cut, counted in blocks of BLOCK a side and summed from the corner: every tile's
        // corner (at every level) falls on a block's corner or on the picture's edge, so a tile's count is four reads,
        // the same integers a summed table of every texel gives
        let (bw, bh) = (w.div_ceil(BLOCK), h.div_ceil(BLOCK));
        let mut pass0 = vec![0u32; (bw + 1) * (bh + 1)];
        let mut line = vec![0u32; bw];
        for by in 0..bh {
            line.fill(0);
            for y in by * BLOCK..h.min((by + 1) * BLOCK) {
                let src = &self.px[y * w * 4..(y + 1) * w * 4];
                for (bx, n) in line.iter_mut().enumerate() {
                    for x in bx * BLOCK..w.min((bx + 1) * BLOCK) {
                        *n += on_of[src[x * 4 + ch] as usize];
                    }
                }
            }
            let mut row = 0u32;
            for bx in 0..bw {
                row += line[bx];
                pass0[(by + 1) * (bw + 1) + bx + 1] = pass0[by * (bw + 1) + bx + 1] + row;
            }
        }
        let sat = Sat { s: pass0, bw, w, h };
        // (the cover of the level above, carried down as floats: level 0's read from its bytes through the table)
        let mut cov: Vec<f32> = Vec::new();
        let mut src_at: Option<usize> = None;
        let (mut sw, mut sh) = (w, h);
        let mut lv = 1u32;
        let mut cx: Vec<[usize; 2]> = Vec::new();
        while sw > 1 || sh > 1 {
            let dw = (sw >> 1).max(1);
            let dh = (sh >> 1).max(1);
            let base = self.out.len();
            self.out.resize(base + dw * dh * 4, 0);
            let mut dc = vec![0f32; dw * dh];
            // each column's two source columns (the last one twice where the level is one wide)
            cx.clear();
            cx.extend((0..dw).map(|x| [(sw - 1).min(2 * x), (sw - 1).min(2 * x + 1)]));
            {
                let (head, dst) = self.out.split_at_mut(base);
                let src: &[u8] = match src_at { None => &self.px, Some(a) => &head[a..a + sw * sh * 4] };
                let k = Kernel { col_of: &col_of, enc: &self.enc, srgb, cx: &cx };
                for y in 0..dh {
                    let sy = [(sh - 1).min(2 * y), (sh - 1).min(2 * y + 1)];
                    let rows = [&src[sy[0] * sw * 4..(sy[0] + 1) * sw * 4], &src[sy[1] * sw * 4..(sy[1] + 1) * sw * 4]];
                    let drow = &mut dst[y * dw * 4..(y + 1) * dw * 4];
                    let dcr = &mut dc[y * dw..(y + 1) * dw];
                    if src_at.is_none() {
                        k.row(rows, &ByteCover { rows, ch, of: &cov_of }, drow, dcr);
                    } else {
                        k.row(rows, &FloatCover([&cov[sy[0] * sw..(sy[0] + 1) * sw], &cov[sy[1] * sw..(sy[1] + 1) * sw]]), drow, dcr);
                    }
                }
            }
            // the cover: the mean, scaled tile by tile so the share over the cut is level 0's there
            let sc = cover_scales(&dc, dw, dh, lv, &sat, cut);
            {
                let (col, row) = (sc.place(dw, sc.tw), sc.place(dh, sc.th));
                let dst = &mut self.out[base..];
                for (y, &(y0, y1, ay)) in row.iter().enumerate() {
                    let (s0, s1) = (&sc.s[y0 * sc.tw..(y0 + 1) * sc.tw], &sc.s[y1 * sc.tw..(y1 + 1) * sc.tw]);
                    let drow = &mut dst[y * dw * 4..(y + 1) * dw * 4];
                    let dcr = &dc[y * dw..(y + 1) * dw];
                    for (x, &(x0, x1, ax)) in col.iter().enumerate() {
                        let (a, b, c, d) = (s0[x0] as f64, s0[x1] as f64, s1[x0] as f64, s1[x1] as f64);
                        let ka = if a > 0.0 { (1.0 - ax) * (1.0 - ay) } else { 0.0 };
                        let kb = if b > 0.0 { ax * (1.0 - ay) } else { 0.0 };
                        let kc = if c > 0.0 { (1.0 - ax) * ay } else { 0.0 };
                        let kd = if d > 0.0 { ax * ay } else { 0.0 };
                        let ws = ka + kb + kc + kd;
                        let s = if ws > 0.0 { (a * ka + b * kb + c * kc + d * kd) / ws } else { 0.0 };
                        drow[x * 4 + ch] = round(255.0 * (dcr[x] as f64 * s).min(1.0)) as u8;
                        if ch != 3 {
                            drow[x * 4 + 3] = 255;
                        }
                    }
                }
            }
            self.at.push(base as u32);
            self.lw.push(dw as u32);
            self.lh.push(dh as u32);
            src_at = Some(base);
            cov = dc;
            sw = dw;
            sh = dh;
            lv += 1;
        }
        self.at.len() as u32
    }

    /// src/workers/veg.worker.ts halveFlat, `times` over (each while both sides are over 8): the loaded picture's sides
    /// halved, its colour averaged as light where `srgb`, its alpha as it is. The result is the picture (`px`, `width`,
    /// `height`)
    pub fn halve_flat(&mut self, times: u32, srgb: bool) {
        for _ in 0..times {
            if self.w <= 8 || self.h <= 8 {
                break;
            }
            let (w, h) = (self.w, self.h);
            let (mw, mh) = (w >> 1, h >> 1);
            let mut out = vec![0u8; mw * mh * 4];
            let src = &self.px;
            let enc = |v: f64| -> u8 {
                let e = if v <= 0.0031308 { v * 12.92 } else { 1.055 * v.powf(1.0 / 2.4) - 0.055 };
                round(255.0 * e) as i64 as u8
            };
            for y in 0..mh {
                for x in 0..mw {
                    let i = (y * 2 * w + x * 2) * 4;
                    let j = i + w * 4;
                    let o = (y * mw + x) * 4;
                    for c in 0..3 {
                        out[o + c] = if srgb {
                            let l = &self.lin;
                            enc((l[src[i + c] as usize] as f64 + l[src[i + 4 + c] as usize] as f64 + l[src[j + c] as usize] as f64 + l[src[j + 4 + c] as usize] as f64) * 0.25)
                        } else {
                            ((src[i + c] as u32 + src[i + 4 + c] as u32 + src[j + c] as u32 + src[j + 4 + c] as u32 + 2) >> 2) as u8
                        };
                    }
                    out[o + 3] = ((src[i + 3] as u32 + src[i + 7] as u32 + src[j + 3] as u32 + src[j + 7] as u32 + 2) >> 2) as u8;
                }
            }
            self.px = out;
            self.w = mw;
            self.h = mh;
        }
    }

    /// src/workers/veg.worker.ts halve, `times` over (while a layer's side is over 8): a strip of `layers` square layers
    /// each to half its side, the mean of four texels. The result is the picture (`width` its layers' side)
    pub fn halve_layers(&mut self, times: u32, layers: u32) {
        let layers = layers.max(1) as usize;
        for _ in 0..times {
            let n = self.w;
            if n <= 8 {
                break;
            }
            let m = n >> 1;
            let mut out = vec![0u8; m * m * 4 * layers];
            let src = &self.px;
            for l in 0..layers {
                let a = l * n * n * 4;
                let b = l * m * m * 4;
                for y in 0..m {
                    for x in 0..m {
                        let i = a + (y * 2 * n + x * 2) * 4;
                        let j = i + n * 4;
                        let o = b + (y * m + x) * 4;
                        for c in 0..4 {
                            out[o + c] = ((src[i + c] as u32 + src[i + 4 + c] as u32 + src[j + c] as u32 + src[j + 4 + c] as u32 + 2) >> 2) as u8;
                        }
                    }
                }
            }
            self.px = out;
            self.w = m;
            self.h = m * layers;
        }
    }

    /// The mip levels below the loaded picture, down to 1 x 1, made here so the GPU makes none while the game runs
    /// (13 Dec 2026: three.js rebuilt a texture array's every level after each layer it sent, 118 times for the barks
    /// and the shrubs, about 17 ms of the GPU's time each). The picture is a strip of `layers` layers, each `width` x
    /// height / `layers` (one: a flat picture); each texel the mean of the four under it, its colour averaged as light
    /// where `srgb` (the sRGB decode table, the 4096-step encode), its alpha and a linear picture's channels as they
    /// are, rounded. Each level holds all the layers one after another (`level_at`, and `level_w` x `level_h` a layer);
    /// returns how many levels. Checked against the GPU's own generateMipmap: tools/veg/texcheck.ts mipCheck
    pub fn mips(&mut self, layers: u32, srgb: bool) -> u32 {
        let layers = layers.max(1) as usize;
        let (w0, h0) = (self.w, self.h / layers);
        self.at.clear();
        self.lw.clear();
        self.lh.clear();
        // the levels' sizes and the bytes of all of them
        let (mut w, mut h, mut total) = (w0, h0, 0usize);
        while w > 1 || h > 1 {
            w = (w >> 1).max(1);
            h = (h >> 1).max(1);
            self.at.push(total as u32);
            self.lw.push(w as u32);
            self.lh.push(h as u32);
            total += w * h * 4 * layers;
        }
        self.out.clear();
        self.out.resize(total, 0);
        let (lin, enc) = (&self.lin, &self.enc);
        let (mut sw, mut sh) = (w0, h0);
        for k in 0..self.at.len() {
            let (dw, dh) = (self.lw[k] as usize, self.lh[k] as usize);
            let (done, rest) = self.out.split_at_mut(self.at[k] as usize);
            let src: &[u8] = if k == 0 { &self.px } else { &done[self.at[k - 1] as usize..] };
            let dst = &mut rest[..dw * dh * 4 * layers];
            // (a side already 1 reads its one texel twice: the mean of the two there are)
            let dx = if sw > 1 { 4 } else { 0 };
            let dy = if sh > 1 { sw * 4 } else { 0 };
            for l in 0..layers {
                let (s0, d0) = (l * sw * sh * 4, l * dw * dh * 4);
                for y in 0..dh {
                    let srow = s0 + (y * 2).min(sh - 1) * sw * 4;
                    let drow = d0 + y * dw * 4;
                    for x in 0..dw {
                        let i = srow + (x * 2).min(sw - 1) * 4;
                        let (a, b, c, d) = (i, i + dx, i + dy, i + dx + dy);
                        let o = drow + x * 4;
                        if srgb {
                            for ch in 0..3 {
                                let v = (lin[src[a + ch] as usize] + lin[src[b + ch] as usize] + lin[src[c + ch] as usize] + lin[src[d + ch] as usize]) * 0.25;
                                dst[o + ch] = enc[((v * 4095.0 + 0.5) as usize).min(4095)];
                            }
                        } else {
                            for ch in 0..3 {
                                dst[o + ch] = ((src[a + ch] as u32 + src[b + ch] as u32 + src[c + ch] as u32 + src[d + ch] as u32 + 2) >> 2) as u8;
                            }
                        }
                        dst[o + 3] = ((src[a + 3] as u32 + src[b + 3] as u32 + src[c + 3] as u32 + src[d + 3] as u32 + 2) >> 2) as u8;
                    }
                }
            }
            sw = dw;
            sh = dh;
        }
        self.at.len() as u32
    }

    pub fn width(&self) -> u32 {
        self.w as u32
    }
    pub fn height(&self) -> u32 {
        self.h as u32
    }
    pub fn out_ptr(&self) -> *const u8 {
        self.out.as_ptr()
    }
    /// level `l` (1 the first below the picture)'s start in `out`, width and height
    pub fn level_at(&self, l: u32) -> u32 {
        self.at[(l - 1) as usize]
    }
    pub fn level_w(&self, l: u32) -> u32 {
        self.lw[(l - 1) as usize]
    }
    pub fn level_h(&self, l: u32) -> u32 {
        self.lh[(l - 1) as usize]
    }
    /// the memory let go (the worker keeps the module for the next picture)
    pub fn clear(&mut self) {
        self.px = Vec::new();
        self.out = Vec::new();
    }
}

/// a texel's cover in the level above: level 0's read from its bytes through the table, the others' carried floats
trait Cover {
    fn at(&self, oy: usize, sx: usize) -> f32;
}
struct ByteCover<'a> {
    rows: [&'a [u8]; 2],
    ch: usize,
    of: &'a [f32; 256],
}
impl Cover for ByteCover<'_> {
    #[inline(always)]
    fn at(&self, oy: usize, sx: usize) -> f32 {
        self.of[self.rows[oy][sx * 4 + self.ch] as usize]
    }
}
struct FloatCover<'a>([&'a [f32]; 2]);
impl Cover for FloatCover<'_> {
    #[inline(always)]
    fn at(&self, oy: usize, sx: usize) -> f32 {
        self.0[oy][sx]
    }
}

/// one row of a level's means (src/veg/coverMips.ts, the loop over a level's texels): colour weighted by cover
struct Kernel<'a> {
    col_of: &'a [f64; 256],
    enc: &'a [u8],
    srgb: bool,
    cx: &'a [[usize; 2]],
}
impl Kernel<'_> {
    #[inline(always)]
    fn row<C: Cover>(&self, rows: [&[u8]; 2], cov: &C, drow: &mut [u8], dcr: &mut [f32]) {
        let col_of = self.col_of;
        for (x, (d, dc)) in drow.chunks_exact_mut(4).zip(dcr.iter_mut()).enumerate() {
            let (mut r, mut g, mut b, mut a, mut wsum) = (0f64, 0f64, 0f64, 0f64, 0f64);
            let (mut pr, mut pg, mut pb) = (0f64, 0f64, 0f64);
            let [x0, x1] = self.cx[x];
            for (oy, row) in rows.iter().enumerate() {
                for sx in [x0, x1] {
                    let k = sx * 4;
                    let c = cov.at(oy, sx) as f64;
                    let (cr, cg, cb) = (col_of[row[k] as usize], col_of[row[k + 1] as usize], col_of[row[k + 2] as usize]);
                    r += cr * c;
                    g += cg * c;
                    b += cb * c;
                    wsum += c;
                    pr += cr;
                    pg += cg;
                    pb += cb;
                    a += c;
                }
            }
            let n = 4.0;
            if wsum > 1e-4 {
                r /= wsum;
                g /= wsum;
                b /= wsum;
            } else {
                r = pr / n;
                g = pg / n;
                b = pb / n;
            }
            if self.srgb {
                d[0] = self.enc[round(r * 4095.0) as usize];
                d[1] = self.enc[round(g * 4095.0) as usize];
                d[2] = self.enc[round(b * 4095.0) as usize];
            } else {
                d[0] = r as u8;
                d[1] = g as u8;
                d[2] = b as u8;
            }
            d[3] = 255;
            *dc = (a / n) as f32;
        }
    }
}

/// a level's tiles: TILE texels a side (TILE << level of level 0's), never fewer than MIN_TILE
const TILE: usize = 32;
const MIN_TILE: usize = 4;

struct Scales {
    s: Vec<f32>,
    tw: usize,
    th: usize,
    tile: usize,
}

/// level 0's texels over the cut in blocks of BLOCK a side, summed from the corner (`bw` blocks a row)
const BLOCK: usize = 32;
struct Sat {
    s: Vec<u32>,
    bw: usize,
    w: usize,
    h: usize,
}
impl Sat {
    /// the texels over the cut with x < `x` and y < `y`, where each is a multiple of BLOCK or the picture's side
    #[inline]
    fn at(&self, x: usize, y: usize) -> u32 {
        let bx = if x == self.w { self.bw } else { x / BLOCK };
        let by = if y == self.h { self.s.len() / (self.bw + 1) - 1 } else { y / BLOCK };
        debug_assert!(x == self.w || x.is_multiple_of(BLOCK));
        debug_assert!(y == self.h || y.is_multiple_of(BLOCK));
        self.s[by * (self.bw + 1) + bx]
    }
}

/// src/veg/coverMips.ts coverScales
fn cover_scales(dc: &[f32], dw: usize, dh: usize, lv: u32, sat: &Sat, cut: f64) -> Scales {
    let (w, h) = (sat.w, sat.h);
    let tile = MIN_TILE.max(TILE >> lv.min(31));
    // (a tile's side in level 0's texels is a multiple of BLOCK at every level: its corners fall on the blocks')
    debug_assert!((tile << lv).is_multiple_of(BLOCK));
    let tw = dw.div_ceil(tile);
    let th = dh.div_ceil(tile);
    let mut s = vec![0f32; tw * th];
    let mut hist = [0u32; 256];
    for ty in 0..th {
        for tx in 0..tw {
            let (x0, y0) = (tx * tile, ty * tile);
            let (x1, y1) = (dw.min(x0 + tile), dh.min(y0 + tile));
            let (bx0, by0, bx1, by1) = (w.min(x0 << lv), h.min(y0 << lv), w.min(x1 << lv), h.min(y1 << lv));
            let area = (bx1 - bx0) * (by1 - by0);
            let on: u32 = if area > 0 {
                sat.at(bx1, by1).wrapping_sub(sat.at(bx1, by0)).wrapping_sub(sat.at(bx0, by1)).wrapping_add(sat.at(bx0, by0))
            } else {
                0
            };
            if on == 0 {
                s[ty * tw + tx] = 0.0;
                continue;
            }
            hist.fill(0);
            let mut n = 0u32;
            for y in y0..y1 {
                for &v in &dc[y * dw + x0..y * dw + x1] {
                    let b = ((v as f64 * 256.0).floor() as i64).min(255) as usize;
                    hist[b] += 1;
                    n += 1;
                }
            }
            let want = (on as f64 / area as f64) * n as f64;
            let mut cum = 0u32;
            let mut b = 255usize;
            while b > 0 {
                cum += hist[b];
                if cum as f64 >= want {
                    break;
                }
                b -= 1;
            }
            s[ty * tw + tx] = (cut / (b as f64 / 256.0).max(1.0 / 512.0)) as f32;
        }
    }
    Scales { s, tw, th, tile }
}

impl Scales {
    /// src/veg/coverMips.ts scaleAt's place along one side, for each of `n` texels: the two tiles it is between and how
    /// far along (`tiles` the tiles that side)
    fn place(&self, n: usize, tiles: usize) -> Vec<(usize, usize, f64)> {
        let tile = self.tile as f64;
        (0..n)
            .map(|x| {
                let f = ((tiles - 1) as f64).min(0f64.max((x as f64 + 0.5) / tile - 0.5));
                let i0 = f.floor() as usize;
                (i0, (tiles - 1).min(i0 + 1), f - i0 as f64)
            })
            .collect()
    }
}
