//! The minimap's map, for its worker (src/workers/minimap.worker.ts). The ground classes and the overview's roads,
//! waterways, railways and runways are held here once a session, with a grid over the lines; for each tile the worker
//! paints, this answers the ground's colours as RGBA and the lines' points in the tile's pixels: cut to the tile,
//! thinned to what a pixel shows, in the order they are drawn. The worker makes only the canvas calls.
use wasm_bindgen::prelude::*;

pub mod route;
pub mod signs;

/// line groups, in the order they are drawn (the worker's STYLES has one style each)
pub const G_STREAM: u8 = 0;
pub const G_RIVER: u8 = 1;
pub const G_RUNWAY: u8 = 2;
pub const G_PATH: u8 = 3;
pub const G_SERVICE: u8 = 4;
pub const G_MINOR: u8 = 5;
pub const G_RAIL: u8 = 6;
pub const G_TERTIARY: u8 = 7;
pub const G_MAJOR: u8 = 8;
pub const G_HIGHWAY: u8 = 9;
pub const NG: usize = 10;
/// a line not drawn (dams and weirs)
const SKIP: u8 = 255;
/// the grid over the lines (m)
const CELL: f32 = 500.0;
/// the largest picture the worker asks for, pixels a side (a tile, or the cells under one and a margin)
const TILE_MAX: usize = 260;

/// road classes (pipeline overview.py ROAD_CLASS) to their group
fn road_group(c: u8) -> u8 {
    match c {
        0 | 1 | 5 | 6 => G_HIGHWAY,
        2 | 3 | 7 | 8 => G_MAJOR,
        4 | 9 => G_TERTIARY,
        13 | 14 => G_SERVICE,
        15..=19 => G_PATH,
        _ => G_MINOR,
    }
}

#[wasm_bindgen]
pub struct MapData {
    x0: f32,
    y0: f32,
    y1: f32,
    // the ground: class in the low nibble, built cover 0..15 in the high (pipeline ground.py), rows north-first
    res: f32,
    gw: usize,
    gh: usize,
    ground: Vec<u8>,
    /// the rows of the grid one kept row is made of, while it comes in (`ground_band`), and the grid's width
    band: Vec<u8>,
    band_w: usize,
    lut: Vec<[u8; 3]>,
    void: [u8; 3],
    // the lines: points relative to (x0, y0) in m; per line its first point, count, group and width (m)
    vx: Vec<f32>,
    vy: Vec<f32>,
    first: Vec<u32>,
    count: Vec<u32>,
    group: Vec<u8>,
    width: Vec<f32>,
    // the grid: a cell's lines are clines[cstart[c]..cstart[c + 1]]
    cw: usize,
    ch: usize,
    cstart: Vec<u32>,
    clines: Vec<u32>,
    stamp: Vec<u32>,
    tick: u32,
    sel: Vec<u32>,
    // a tile's answers
    rgba: Vec<u8>,
    col_cell: Vec<i32>,
    row_cell: Vec<i32>,
    pts: Vec<f32>,
    runs: Vec<u32>,
    run_w: Vec<f32>,
    group_end: [u32; NG],
}

#[wasm_bindgen]
impl MapData {
    /// a map over the bounds (local m: x east, y north)
    #[wasm_bindgen(constructor)]
    pub fn new(x0: f32, y0: f32, x1: f32, y1: f32) -> MapData {
        let cw = ((x1 - x0) / CELL).ceil().max(1.0) as usize;
        let ch = ((y1 - y0) / CELL).ceil().max(1.0) as usize;
        MapData {
            x0, y0, y1, res: 10.0, gw: 0, gh: 0, ground: Vec::new(), band: Vec::new(), band_w: 0, lut: vec![[0; 3]; 256], void: [0; 3],
            vx: Vec::new(), vy: Vec::new(), first: Vec::new(), count: Vec::new(), group: Vec::new(), width: Vec::new(),
            cw, ch, cstart: vec![0; cw * ch + 1], clines: Vec::new(), stamp: Vec::new(), tick: 0, sel: Vec::new(),
            rgba: Vec::with_capacity(TILE_MAX * TILE_MAX * 4), col_cell: Vec::with_capacity(TILE_MAX * 4),
            row_cell: Vec::with_capacity(TILE_MAX * 4), pts: Vec::new(), runs: Vec::new(), run_w: Vec::new(), group_end: [0; NG],
        }
    }

    /// the ground's colours: the ten classes (r, g, b each), the colour built-over ground goes to, the colour off the
    /// map, and the cover over which a cell goes from its class's colour to the built one (smoothly: 0.15 to 0.6 keeps
    /// the scattered cover of the outskirts from speckling); water is never built
    pub fn set_palette(&mut self, land: &[u8], built: &[u8], void: &[u8], lo: f32, hi: f32) {
        let mix = |a: u8, b: u8, t: f32| (a as f32 + (b as f32 - a as f32) * t).round() as u8;
        for b in 0..256usize {
            let cls = if (b & 15) < 10 { b & 15 } else { 0 };
            let u = (((b >> 4) as f32 / 15.0 - lo) / (hi - lo)).clamp(0.0, 1.0);
            let t = if cls == 9 { 0.0 } else { u * u * (3.0 - 2.0 * u) };
            let c = &land[cls * 3..cls * 3 + 3];
            self.lut[b] = [mix(c[0], built[0], t), mix(c[1], built[1], t), mix(c[2], built[2], t)];
        }
        self.void = [void[0], void[1], void[2]];
    }

    /// the ground grid to come (`w` x `h` cells of `res` m over the map's bounds, rows north-first), kept at `keep` m (a
    /// whole multiple): the rows each kept row is made of, a band. Kept as it comes, the worker copies the whole grid
    /// to `ground_ptr` at once; kept coarser, a band at a time (`ground_band`), so the whole grid is never in wasm's
    /// memory
    pub fn ground_begin(&mut self, w: usize, h: usize, res: f32, keep: f32) -> u32 {
        let f = ((keep / res).round() as usize).max(1);
        self.gw = w / f;
        self.gh = h / f;
        self.res = res * f as f32;
        self.ground = vec![0; self.gw * self.gh];
        self.band = if f > 1 { vec![0; w * f] } else { Vec::new() };
        self.band_w = w;
        f as u32
    }

    /// where the worker copies the grid (kept as it comes) or the next band
    pub fn ground_ptr(&mut self) -> *mut u8 {
        if self.band.is_empty() { self.ground.as_mut_ptr() } else { self.band.as_mut_ptr() }
    }

    /// the band copied in made kept row `r`: each cell the class most of the cells under it have, their cover averaged
    pub fn ground_band(&mut self, r: usize) {
        let w = self.band_w;
        let f = self.band.len() / w;
        if f == 0 || r >= self.gh {
            return;
        }
        for c in 0..self.gw {
            let mut n = [0u16; 16];
            let mut cov = 0u32;
            for dr in 0..f {
                for &b in &self.band[dr * w + c * f..][..f] {
                    n[(b & 15) as usize] += 1;
                    cov += (b >> 4) as u32;
                }
            }
            let mut best = 0;
            for k in 1..16 {
                if n[k] > n[best] {
                    best = k;
                }
            }
            let cov = (cov + (f * f / 2) as u32) / (f * f) as u32;
            self.ground[r * self.gw + c] = best as u8 | ((cov.min(15) as u8) << 4);
        }
    }

    /// the ground is all in: the band goes
    pub fn ground_end(&mut self) {
        self.band = Vec::new();
    }

    /// a set of the overview's polylines (pipeline pack.py encode_lines: a start in `unit` m, then int16 deltas split
    /// into byte planes): `kind` 0 roads, 1 waterways, 2 railways, 3 aeroways, with their classes and widths (dm) where
    /// the set has them
    #[allow(clippy::too_many_arguments)]
    pub fn add_lines(&mut self, kind: u8, unit: f32, len: &[u32], start: &[i32], lo: &[u8], hi: &[u8], cls: &[u8], width: &[u16]) {
        let total: usize = len.iter().map(|&l| l as usize).sum();
        self.vx.reserve(total);
        self.vy.reserve(total);
        let mut d = 0usize;
        for (i, &n) in len.iter().enumerate() {
            let (mut x, mut y) = (start[2 * i], start[2 * i + 1]);
            let f = self.vx.len() as u32;
            self.vx.push(x as f32 * unit - self.x0);
            self.vy.push(y as f32 * unit - self.y0);
            for _ in 1..n {
                x += ((hi[d] as i8 as i32) << 8) | lo[d] as i32;
                y += ((hi[d + 1] as i8 as i32) << 8) | lo[d + 1] as i32;
                d += 2;
                self.vx.push(x as f32 * unit - self.x0);
                self.vy.push(y as f32 * unit - self.y0);
            }
            let c = cls.get(i).copied().unwrap_or(0);
            // (the roads have none yet: 0 everywhere; the worker's styles give each group its own)
            let dm = width.get(i).map(|&w| w as f32 * 0.1).filter(|&w| w > 0.0);
            let (g, w) = match kind {
                0 => (road_group(c), dm.unwrap_or(0.0)),
                1 => match c {
                    0 => (G_RIVER, 14.0),
                    1 => (G_RIVER, 8.0),
                    5 => (SKIP, 0.0),
                    _ => (G_STREAM, 3.0),
                },
                2 => (G_RAIL, 3.0),
                _ => (G_RUNWAY, dm.unwrap_or(30.0) * if c == 0 { 1.0 } else { 0.6 }),
            };
            self.first.push(f);
            self.count.push(n);
            self.group.push(g);
            self.width.push(w);
        }
    }

    /// the grid over the lines, once they are all in: each line listed once in every cell its segments cross
    pub fn build_index(&mut self) {
        let ncell = self.cw * self.ch;
        let mut last = vec![u32::MAX; ncell];
        let mut cnt = vec![0u32; ncell];
        for pass in 0..2 {
            if pass == 1 {
                let mut t = 0u32;
                for c in 0..ncell {
                    self.cstart[c] = t;
                    t += cnt[c];
                    cnt[c] = self.cstart[c];
                }
                self.cstart[ncell] = t;
                self.clines = vec![0; t as usize];
                last.fill(u32::MAX);
            }
            for l in 0..self.first.len() {
                if self.group[l] == SKIP || self.count[l] < 2 {
                    continue;
                }
                let f = self.first[l] as usize;
                for k in f..f + self.count[l] as usize - 1 {
                    let (i0, i1) = self.span(self.vx[k].min(self.vx[k + 1]), self.vx[k].max(self.vx[k + 1]), self.cw);
                    let (j0, j1) = self.span(self.vy[k].min(self.vy[k + 1]), self.vy[k].max(self.vy[k + 1]), self.ch);
                    for j in j0..=j1 {
                        for i in i0..=i1 {
                            let c = j * self.cw + i;
                            if last[c] != l as u32 {
                                last[c] = l as u32;
                                if pass == 0 {
                                    cnt[c] += 1;
                                } else {
                                    self.clines[cnt[c] as usize] = l as u32;
                                    cnt[c] += 1;
                                }
                            }
                        }
                    }
                }
            }
        }
        self.stamp = vec![0; self.first.len()];
    }

    /// the cells (clamped to the grid) over [a, b] m
    fn span(&self, a: f32, b: f32, n: usize) -> (usize, usize) {
        let lo = ((a / CELL).floor().max(0.0) as usize).min(n - 1);
        let hi = ((b / CELL).floor().max(0.0) as usize).min(n - 1);
        (lo, hi)
    }

    /// the ground's colours over `w` x `h` pixels of `px` m, the top-left corner at (x, y): each pixel the mean of up to
    /// 4 x 4 samples of the cells under it (RGBA, opaque). Read through `rgba` until the next call
    pub fn paint_ground(&mut self, x: f32, y: f32, px: f32, w: usize, h: usize) -> *const u8 {
        let (w, h) = (w.min(TILE_MAX), h.min(TILE_MAX));
        let k = ((px / self.res).ceil() as usize).clamp(1, 4);
        let step = px / k as f32;
        self.col_cell.clear();
        self.row_cell.clear();
        for c in 0..w * k {
            let ci = ((x + (c as f32 + 0.5) * step - self.x0) / self.res).floor();
            self.col_cell.push(if ci >= 0.0 && (ci as usize) < self.gw { ci as i32 } else { -1 });
        }
        for r in 0..h * k {
            let ri = ((self.y1 - (y - (r as f32 + 0.5) * step)) / self.res).floor();
            self.row_cell.push(if ri >= 0.0 && (ri as usize) < self.gh { ri as i32 } else { -1 });
        }
        self.rgba.resize(w * h * 4, 255);
        let n = (k * k) as u32;
        let (rows, cols, g, gw) = (&self.row_cell, &self.col_cell, &self.ground, self.gw);
        for r in 0..h {
            let out = &mut self.rgba[r * w * 4..(r + 1) * w * 4];
            for c in 0..w {
                let mut s = [0u32; 3];
                for &ri in &rows[r * k..r * k + k] {
                    for &ci in &cols[c * k..c * k + k] {
                        let v = if ri < 0 || ci < 0 { self.void } else { self.lut[g[ri as usize * gw + ci as usize] as usize] };
                        s[0] += v[0] as u32;
                        s[1] += v[1] as u32;
                        s[2] += v[2] as u32;
                    }
                }
                out[c * 4] = ((s[0] + n / 2) / n) as u8;
                out[c * 4 + 1] = ((s[1] + n / 2) / n) as u8;
                out[c * 4 + 2] = ((s[2] + n / 2) / n) as u8;
                out[c * 4 + 3] = 255;
            }
        }
        self.rgba.as_ptr()
    }

    /// the lines of the groups in `mask` over a tile (`size` px of `mpp` m, its top-left corner at x, y) as runs of
    /// points in the tile's pixels: cut to the tile grown by `pad` px, a point dropped while it is within `tol` px of
    /// the last one kept; in group order (`group_end`). The number of runs
    #[allow(clippy::too_many_arguments)]
    pub fn select(&mut self, x: f32, y: f32, mpp: f32, size: f32, mask: u32, pad: f32, tol: f32) -> u32 {
        let (rx0, ry1) = (x - self.x0, y - self.y0);
        let (t, p) = (size * mpp, pad * mpp);
        let rect = [rx0 - p, rx0 + t + p, ry1 - t - p, ry1 + p];
        self.pts.clear();
        self.runs.clear();
        self.run_w.clear();
        self.group_end = [0; NG];
        self.sel.clear();
        let off = rect[1] < 0.0 || rect[3] < 0.0 || rect[0] > self.cw as f32 * CELL || rect[2] > self.ch as f32 * CELL;
        if self.stamp.is_empty() || off {
            return 0;
        }
        self.tick = self.tick.wrapping_add(1);
        if self.tick == 0 {
            self.stamp.fill(0);
            self.tick = 1;
        }
        let (i0, i1) = self.span(rect[0], rect[1], self.cw);
        let (j0, j1) = self.span(rect[2], rect[3], self.ch);
        for j in j0..=j1 {
            for i in i0..=i1 {
                let c = j * self.cw + i;
                for &l in &self.clines[self.cstart[c] as usize..self.cstart[c + 1] as usize] {
                    let l = l as usize;
                    if self.stamp[l] != self.tick && mask & (1 << self.group[l]) != 0 {
                        self.stamp[l] = self.tick;
                        self.sel.push(l as u32);
                    }
                }
            }
        }
        let (inv, tol2) = (1.0 / mpp, tol * tol);
        for g in 0..NG {
            if mask & (1 << g) != 0 {
                for &l in &self.sel {
                    let l = l as usize;
                    if self.group[l] as usize != g {
                        continue;
                    }
                    let f = self.first[l] as usize;
                    let n = self.count[l] as usize;
                    emit(&self.vx[f..f + n], &self.vy[f..f + n], &rect, rx0, ry1, inv, tol2, self.width[l],
                        &mut self.pts, &mut self.runs, &mut self.run_w);
                }
            }
            self.group_end[g] = (self.runs.len() / 2) as u32;
        }
        (self.runs.len() / 2) as u32
    }

    pub fn rgba_len(&self) -> usize {
        self.rgba.len()
    }
    pub fn pts_ptr(&self) -> *const f32 {
        self.pts.as_ptr()
    }
    pub fn pts_len(&self) -> usize {
        self.pts.len()
    }
    /// a run is (its first point, its points)
    pub fn runs_ptr(&self) -> *const u32 {
        self.runs.as_ptr()
    }
    /// a run's line's width (m)
    pub fn run_w_ptr(&self) -> *const f32 {
        self.run_w.as_ptr()
    }
    /// the runs before each group's end, NG of them
    pub fn group_end_ptr(&self) -> *const u32 {
        self.group_end.as_ptr()
    }
    /// what is held, in bytes (the ground, the lines, the grid)
    pub fn held_bytes(&self) -> f64 {
        (self.ground.len() + (self.vx.len() + self.vy.len()) * 4 + (self.first.len() + self.count.len()) * 4
            + self.group.len() + self.width.len() * 4 + (self.cstart.len() + self.clines.len() + self.stamp.len()) * 4) as f64
    }
    /// the ground cells' size kept (m)
    pub fn ground_res(&self) -> f32 {
        self.res
    }
    pub fn lines(&self) -> u32 {
        self.first.len() as u32
    }
}

/// one line's runs over the tile: the segments that cross `rect`, joined while they follow on, in the tile's pixels
#[allow(clippy::too_many_arguments)]
fn emit(vx: &[f32], vy: &[f32], rect: &[f32; 4], rx0: f32, ry1: f32, inv: f32, tol2: f32, w: f32,
        pts: &mut Vec<f32>, runs: &mut Vec<u32>, run_w: &mut Vec<f32>) {
    let n = vx.len();
    if n < 2 {
        return;
    }
    let mut open = false;
    let mut start = 0usize;
    let (mut lx, mut ly) = (0.0f32, 0.0f32);
    let mut held = false;
    let (mut hx, mut hy) = (0.0f32, 0.0f32);
    for k in 0..n {
        let inside = k + 1 < n && {
            let (ax, ay, bx, by) = (vx[k], vy[k], vx[k + 1], vy[k + 1]);
            ax.max(bx) >= rect[0] && ax.min(bx) <= rect[1] && ay.max(by) >= rect[2] && ay.min(by) <= rect[3]
        };
        if inside {
            if !open {
                open = true;
                start = pts.len();
                lx = (vx[k] - rx0) * inv;
                ly = (ry1 - vy[k]) * inv;
                pts.push(lx);
                pts.push(ly);
            }
            let (x, y) = ((vx[k + 1] - rx0) * inv, (ry1 - vy[k + 1]) * inv);
            if (x - lx) * (x - lx) + (y - ly) * (y - ly) >= tol2 {
                pts.push(x);
                pts.push(y);
                lx = x;
                ly = y;
                held = false;
            } else {
                held = true;
                hx = x;
                hy = y;
            }
        } else if open {
            open = false;
            if held {
                pts.push(hx);
                pts.push(hy);
            }
            let np = (pts.len() - start) / 2;
            if np >= 2 {
                runs.push((start / 2) as u32);
                runs.push(np as u32);
                run_w.push(w);
            } else {
                pts.truncate(start);
            }
        }
    }
}
