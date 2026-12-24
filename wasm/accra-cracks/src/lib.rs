//! Accra Flight crack networks (wasm): grown the way cracks form, baked into a texture the road shader reads
//! (src/render/crackNet.ts), in a worker of their own at load (src/workers/cracks.worker.ts).
//!
//! Kobina, 10 Dec 2026, of the Voronoi cells the shader drew: "it's not realistic and looks ugly". Of the three ways in
//! the research (the private page "Road cracks without cells") he chose "grown then baked". The model is the one that
//! matched real crack networks best in arXiv 2603.24171 (2026, cracks in drying films), the same successive division
//! that pavement cracks follow: take a piece (by its area squared), start a crack on its edge near the middle of its
//! longer side, let it wander a little at each step, turn it to meet the nearest crack ahead square on, stop where it
//! touches one. Repeat until the pieces are small. So cracks meet in T-junctions at about a right angle, as real ones do,
//! and each is one generation younger than the younger of the two it runs between: the first are the longest, the
//! later ones shorter and, in the shader, narrower.
//!
//! A tile is grown on a grid of texels that wraps along x, and along y too for the surfaces with no direction (an old
//! lane's block cracking, a yard's concrete, dried mud), so the shader can start it anywhere and never see an edge. A
//! wheel path's band does not wrap across: its first cracks are the long ones along it (fatigue cracking begins so),
//! its sides are walls the shader never shows.
//!
//! Out, RGBA8 a texel: r, g the way to the nearest crack (texels, -REACH .. REACH: the crack's crumbling and its
//! widening where it meets another taken off), b that crack's generation (GEN_B: 0 the first .. 216 the seventh; 255
//! no crack within HOLD, the shader's line between them at 242), a the number of the piece the texel lies in (its own tone and tilt in the shader). The way, not the
//! distance: the distance to a line, filtered between texels, never reaches nought unless the line runs through a
//! texel's middle, so a crack thinner than a texel came out dotted (10 Dec, first bake); the way to a straight line
//! changes evenly across it and filters exactly, and its length is the distance.
//!
//! One call a tile at load, in a generation worker; nothing here runs in a frame.

use wasm_bindgen::prelude::*;

const EMPTY: i32 = -1;
/// the band's sides (outside the grid across, when it does not wrap)
const EDGE: i32 = -2;
/// how far the stored distances reach, in texels (255 in a byte)
/// how far (texels) the way to a crack is kept
pub const REACH: f32 = 2.0;
/// how far a texel counts as by a crack: a filtered sample within half a texel of a line reads only texels this near,
/// and the texels half way between two cracks a few texels apart, whose ways point opposite and filter to nought, do
/// not count (they drew short false lines, 10 Dec)
pub const HOLD: f32 = 1.5;
const UNLAB: u32 = u32::MAX;

#[inline]
fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    x
}

struct Rng(u64);
impl Rng {
    fn new(seed: u32) -> Self {
        Rng((hash32(seed) as u64) << 32 | hash32(seed ^ 0x9e37_79b9) as u64)
    }
    #[inline]
    fn next(&mut self) -> u64 {
        // splitmix64
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    /// 0 .. 1
    #[inline]
    fn f(&mut self) -> f32 {
        (self.next() >> 40) as f32 / 16_777_216.0
    }
    #[inline]
    fn gauss(&mut self) -> f32 {
        let u = self.f().max(1e-7);
        let v = self.f();
        (-2.0 * u.ln()).sqrt() * (6.283_185_5 * v).cos()
    }
}

/// a smooth 1D value noise, 0 .. 1
#[inline]
fn noise1(x: f32, salt: u32) -> f32 {
    let i = x.floor();
    let f = x - i;
    let u = f * f * (3.0 - 2.0 * f);
    let i = i as i32 as u32;
    let a = hash32(i.wrapping_mul(0x9E37_79B1) ^ salt) as f32 / 4_294_967_296.0;
    let b = hash32(i.wrapping_add(1).wrapping_mul(0x9E37_79B1) ^ salt) as f32 / 4_294_967_296.0;
    a + (b - a) * u
}

/// The tile's recipe. Lengths in texels.
#[derive(Clone, Copy)]
pub struct Params {
    pub w: usize,
    pub h: usize,
    /// wraps across as well as along
    pub wrap_y: bool,
    pub seed: u32,
    /// pieces smaller than this (texels²) are not split again
    pub smin: f32,
    /// how much a crack turns at each step (radians, the spread)
    pub wav: f32,
    /// how much longer than wide the pieces stay along x (1: no direction)
    pub aniso: f32,
    /// the first cracks: long ones along x, this many (a band), or one (a surface that wraps both ways)
    pub lines: usize,
    /// their wander across (texels)
    pub line_amp: f32,
    /// a crack's crumbling, the most it widens or narrows its edges (texels), at generation 1
    pub spall: f32,
    /// how much wider a crack is where it meets another (texels)
    pub junc: f32,
    /// the last generation in the second distance
    /// how far ahead a crack feels the one it will meet: this times the piece's size
    pub attract: f32,
    pub max_cracks: usize,
    /// how far from the middle of its piece a crack may start (a share of the piece's length, the spread)
    pub mid: f32,
}

struct Region {
    seed: usize,
    area: u32,
    fails: u8,
    /// its shape, kept from when it was formed: sums of the cells' places from the seed's (unwrapped), and their
    /// products; whether it wraps round the tile along x, across
    sum: [f64; 5],
    wx: bool,
    wy: bool,
}

impl Region {
    fn empty(seed: usize) -> Self {
        Region { seed, area: 0, fails: 0, sum: [0.0; 5], wx: false, wy: false }
    }
}

struct Crack {
    pts: Vec<[f32; 2]>,
    gen: u8,
    /// its ends meet other cracks (a first crack along a band closes on itself)
    ends: bool,
}

pub struct Net {
    p: Params,
    occ: Vec<i32>,
    lab: Vec<u32>,
    stamp: Vec<u32>,
    epoch: u32,
    ux: Vec<i32>,
    uy: Vec<i32>,
    regions: Vec<Region>,
    cracks: Vec<Crack>,
    rng: Rng,
    queue: Vec<usize>,
    cells: Vec<usize>,
    bnd: Vec<usize>,
    own: Vec<usize>,
    pts: Vec<[f32; 2]>,
    /// crack cells in each 4 x 4 block of cells (w and h are multiples of 4)
    blk: Vec<u16>,
    bw: i32,
    bh: i32,
    /// work done: growth steps, cells scanned, cells filled, cells searched ahead, cracks thrown away
    pub stats: [u64; 5],
    tries: usize,
}

const GEN_F: [f32; 8] = [1.0, 1.0, 0.8, 0.62, 0.5, 0.42, 0.36, 0.32];
/// a generation as b holds it (src/render/crackNet.ts reads it as b / 0.85, 0 .. 1)
const GEN_B: [u8; 8] = [0, 0, 36, 72, 108, 144, 180, 216];

impl Net {
    pub fn new(p: Params) -> Self {
        let n = p.w * p.h;
        Net {
            p,
            occ: vec![EMPTY; n],
            lab: vec![UNLAB; n],
            stamp: vec![0; n],
            epoch: 0,
            ux: vec![0; n],
            uy: vec![0; n],
            regions: Vec::with_capacity(4096),
            cracks: Vec::with_capacity(p.max_cracks + 8),
            rng: Rng::new(p.seed),
            queue: Vec::with_capacity(n / 4),
            cells: Vec::with_capacity(n / 4),
            bnd: Vec::with_capacity(4096),
            own: Vec::with_capacity(4096),
            pts: Vec::with_capacity(4096),
            stats: [0; 5],
            tries: 0,
            blk: vec![0; (p.w / 4 + 1) * (p.h / 4 + 1)],
            bw: (p.w / 4) as i32,
            bh: (p.h / 4) as i32,
        }
    }

    #[inline]
    fn at(&self, x: i32, y: i32) -> Option<usize> {
        let (w, h) = (self.p.w as i32, self.p.h as i32);
        // (a branch for the usual step of a cell or a window over the edge; the remainder only beyond)
        let xx = if x < 0 { if x >= -w { x + w } else { x.rem_euclid(w) } } else if x >= w { if x < 2 * w { x - w } else { x.rem_euclid(w) } } else { x };
        let yy = if y >= 0 && y < h {
            y
        } else if !self.p.wrap_y {
            return None;
        } else {
            y.rem_euclid(h)
        };
        Some(yy as usize * self.p.w + xx as usize)
    }

    /// a cell becomes part of a crack, or stops being one
    #[inline]
    fn set_occ(&mut self, c: usize, o: i32) {
        let was = self.occ[c] != EMPTY;
        let now = o != EMPTY;
        self.occ[c] = o;
        if was != now {
            let b = (c / self.p.w / 4) * self.bw as usize + (c % self.p.w) / 4;
            if now {
                self.blk[b] += 1;
            } else {
                self.blk[b] -= 1;
            }
        }
    }

    #[inline]
    fn occ_at(&self, x: i32, y: i32) -> i32 {
        match self.at(x, y) {
            Some(c) => self.occ[c],
            None => EDGE,
        }
    }

    #[inline]
    fn gen_of(&self, id: i32) -> u8 {
        if id >= 0 {
            self.cracks[id as usize].gen
        } else {
            0
        }
    }

    /// the cells a segment crosses, one boundary at a time (so a crack is a wall nothing leaks through diagonally),
    /// its first cell left out; `f` false stops it
    fn walk<F: FnMut(&mut Self, i32, i32) -> bool>(&mut self, a: [f32; 2], b: [f32; 2], mut f: F) -> bool {
        let (mut x, mut y) = (a[0].floor() as i32, a[1].floor() as i32);
        let (bx, by) = (b[0].floor() as i32, b[1].floor() as i32);
        let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
        let sx = if dx > 0.0 { 1 } else { -1 };
        let sy = if dy > 0.0 { 1 } else { -1 };
        let tdx = if dx != 0.0 { (1.0 / dx).abs() } else { f32::INFINITY };
        let tdy = if dy != 0.0 { (1.0 / dy).abs() } else { f32::INFINITY };
        let mut tmx = if dx > 0.0 {
            ((x + 1) as f32 - a[0]) / dx
        } else if dx < 0.0 {
            (x as f32 - a[0]) / dx
        } else {
            f32::INFINITY
        };
        let mut tmy = if dy > 0.0 {
            ((y + 1) as f32 - a[1]) / dy
        } else if dy < 0.0 {
            (y as f32 - a[1]) / dy
        } else {
            f32::INFINITY
        };
        let mut guard = 0;
        while (x != bx || y != by) && guard < 4096 {
            if tmx < tmy {
                x += sx;
                tmx += tdx;
            } else {
                y += sy;
                tmy += tdy;
            }
            if !f(self, x, y) {
                return false;
            }
            guard += 1;
        }
        true
    }

    fn mark_poly(&mut self, pts: &[[f32; 2]], id: i32) {
        if let Some(c) = self.at(pts[0][0].floor() as i32, pts[0][1].floor() as i32) {
            if self.occ[c] == EMPTY {
                self.set_occ(c, id);
            }
        }
        for k in 1..pts.len() {
            self.walk(pts[k - 1], pts[k], |s, x, y| {
                if let Some(c) = s.at(x, y) {
                    if s.occ[c] == EMPTY {
                        s.set_occ(c, id);
                    }
                }
                true
            });
        }
    }

    /// the first cracks: long, gently wandering, closing on themselves round the tile along x
    fn seed_lines(&mut self) {
        const K: [u32; 10] = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
        let (w, h) = (self.p.w as f32, self.p.h as f32);
        let n = self.p.lines.max(1);
        for l in 0..n {
            let y0 = if self.p.wrap_y {
                self.rng.f() * h
            } else {
                // (a band's long cracks near its lanes' middles: a wheel path's down its middle, give or take 2 %)
                h * (l as f32 + 0.5) / n as f32 + (self.rng.f() - 0.5) * 0.04 * h
            };
            let mut amp = [0f32; 10];
            let mut ph = [0f32; 10];
            for k in 0..10 {
                if (K[k] as f32) < w / 6.0 {
                    amp[k] = self.p.line_amp * (0.4 + 0.6 * self.rng.f()) / K[k] as f32;
                }
                ph[k] = self.rng.f() * 6.283_185_5;
            }
            let id = self.cracks.len() as i32;
            let mut pts = Vec::with_capacity(self.p.w / 2 + 2);
            let mut i = 0usize;
            while i <= self.p.w {
                let x = i as f32;
                let mut y = y0;
                for k in 0..10 {
                    if amp[k] > 0.0 {
                        y += amp[k] * (6.283_185_5 * K[k] as f32 * x / w + ph[k]).sin();
                    }
                }
                if !self.p.wrap_y {
                    y = y.clamp(1.0, h - 1.5);
                }
                pts.push([x, y]);
                i += 2;
            }
            if pts.last().map(|q| q[0]) != Some(w) {
                let y = pts[0][1];
                pts.push([w, y]);
            }
            self.mark_poly(&pts, id);
            self.cracks.push(Crack { pts, gen: 1, ends: false });
        }
    }

    #[inline]
    fn neighbours(&self, c: usize) -> [Option<usize>; 4] {
        let (x, y) = ((c % self.p.w) as i32, (c / self.p.w) as i32);
        [self.at(x - 1, y), self.at(x + 1, y), self.at(x, y - 1), self.at(x, y + 1)]
    }

    /// the empty cells joined to c0 that carry `from`, given `to`; their number
    fn fill(&mut self, c0: usize, from: u32, to: u32) -> Region {
        let ep = self.epoch;
        let (w, h) = (self.p.w as i32, self.p.h as i32);
        let mut reg = Region::empty(c0);
        self.queue.clear();
        self.queue.push(c0);
        self.stamp[c0] = ep;
        self.lab[c0] = to;
        let (x0, y0) = ((c0 % self.p.w) as i32, (c0 / self.p.w) as i32);
        self.ux[c0] = x0;
        self.uy[c0] = y0;
        let mut k = 0;
        let mut sum = [0f64; 5];
        while k < self.queue.len() {
            let c = self.queue[k];
            k += 1;
            self.stats[2] += 1;
            let (x, y) = (self.ux[c], self.uy[c]);
            let (dx, dy) = ((x - x0) as f64, (y - y0) as f64);
            sum[0] += dx;
            sum[1] += dy;
            sum[2] += dx * dx;
            sum[3] += dx * dy;
            sum[4] += dy * dy;
            for (ox, oy) in [(-1, 0), (1, 0), (0, -1), (0, 1)] {
                let Some(nb) = self.at(x + ox, y + oy) else { continue };
                if self.occ[nb] != EMPTY {
                    continue;
                }
                if self.stamp[nb] != ep {
                    if self.lab[nb] == from {
                        self.stamp[nb] = ep;
                        self.lab[nb] = to;
                        self.ux[nb] = x + ox;
                        self.uy[nb] = y + oy;
                        self.queue.push(nb);
                    }
                } else if self.lab[nb] == to {
                    if (self.ux[nb] - (x + ox)).abs() >= w / 2 {
                        reg.wx = true;
                    }
                    if (self.uy[nb] - (y + oy)).abs() >= h / 2 {
                        reg.wy = true;
                    }
                }
            }
        }
        reg.area = self.queue.len() as u32;
        reg.sum = sum;
        reg
    }

    fn label_all(&mut self) {
        self.epoch += 1;
        for c in 0..self.occ.len() {
            if self.occ[c] == EMPTY && self.lab[c] == UNLAB {
                let r = self.regions.len() as u32;
                let reg = self.fill(c, UNLAB, r);
                self.regions.push(reg);
            }
        }
    }

    /// a region's cells, with coordinates unwrapped from its seed, and those along its walls; whether it wraps round
    /// the tile along x and across
    fn scan(&mut self, r: u32) -> (bool, bool) {
        self.epoch += 1;
        let ep = self.epoch;
        let (w, h) = (self.p.w as i32, self.p.h as i32);
        let c0 = self.regions[r as usize].seed;
        self.cells.clear();
        self.bnd.clear();
        self.cells.push(c0);
        self.stamp[c0] = ep;
        self.ux[c0] = (c0 % self.p.w) as i32;
        self.uy[c0] = (c0 / self.p.w) as i32;
        let (mut wx, mut wy) = (false, false);
        let mut k = 0;
        while k < self.cells.len() {
            let c = self.cells[k];
            k += 1;
            let (x, y) = (self.ux[c], self.uy[c]);
            self.stats[1] += 1;
            let mut edge = false;
            for (dx, dy) in [(-1, 0), (1, 0), (0, -1), (0, 1)] {
                match self.at(x + dx, y + dy) {
                    None => edge = true,
                    Some(nb) => {
                        if self.occ[nb] != EMPTY {
                            edge = true;
                        } else if self.lab[nb] == r {
                            if self.stamp[nb] != ep {
                                self.stamp[nb] = ep;
                                self.ux[nb] = x + dx;
                                self.uy[nb] = y + dy;
                                self.cells.push(nb);
                            } else {
                                if (self.ux[nb] - (x + dx)).abs() >= w / 2 {
                                    wx = true;
                                }
                                if (self.uy[nb] - (y + dy)).abs() >= h / 2 {
                                    wy = true;
                                }
                            }
                        }
                    }
                }
            }
            if edge {
                self.bnd.push(c);
            }
        }
        (wx, wy)
    }

    /// the way into the piece from a cell on its wall (away from the cracks round it), and the crack it leaves
    fn inward(&self, x: i32, y: i32) -> ([f32; 2], i32) {
        let (mut nx, mut ny) = (0f32, 0f32);
        let mut parent = EMPTY;
        let mut best = 99;
        for dy in -2i32..=2 {
            for dx in -2i32..=2 {
                let o = self.occ_at(x + dx, y + dy);
                if o != EMPTY {
                    nx -= dx as f32;
                    ny -= dy as f32;
                    let d = dx * dx + dy * dy;
                    if d < best {
                        best = d;
                        parent = o;
                    }
                }
            }
        }
        let l = (nx * nx + ny * ny).sqrt();
        if l < 1e-6 {
            return ([0.0, 0.0], parent);
        }
        ([nx / l, ny / l], parent)
    }

    /// the nearest crack cell ahead within r, not the crack's own (nor, at first, the one it leaves)
    fn nearest_ahead(&self, pos: [f32; 2], h: [f32; 2], r: i32, id: i32, parent: i32, early: bool) -> Option<(f32, f32, f32)> {
        let (cx, cy) = (pos[0].floor() as i32, pos[1].floor() as i32);
        let r2 = (r * r) as f32;
        let mut best = f32::INFINITY;
        let (mut bx, mut by) = (0f32, 0f32);
        // (by blocks of 4 x 4 cells, the empty ones skipped; past the band's sides every cell is a wall)
        let (bx0, bx1) = ((cx - r).div_euclid(4), (cx + r).div_euclid(4));
        let (by0, by1) = ((cy - r).div_euclid(4), (cy + r).div_euclid(4));
        for bj in by0..=by1 {
            let outside = !self.p.wrap_y && (bj < 0 || bj >= self.bh);
            for bi in bx0..=bx1 {
                if !outside {
                    let bjw = if self.p.wrap_y { bj.rem_euclid(self.bh) } else { bj };
                    if self.blk[(bjw * self.bw + bi.rem_euclid(self.bw)) as usize] == 0 {
                        continue;
                    }
                }
                for y in bj * 4..bj * 4 + 4 {
                    for x in bi * 4..bi * 4 + 4 {
                        let o = self.occ_at(x, y);
                        if o == EMPTY || o == id || (early && o == parent) {
                            continue;
                        }
                        let ex = x as f32 + 0.5 - pos[0];
                        let ey = y as f32 + 0.5 - pos[1];
                        if ex * h[0] + ey * h[1] <= 0.0 {
                            continue;
                        }
                        let d = ex * ex + ey * ey;
                        if d < best && d <= r2 {
                            best = d;
                            bx = ex;
                            by = ey;
                        }
                    }
                }
            }
        }
        if best.is_finite() {
            Some((bx, by, best.sqrt()))
        } else {
            None
        }
    }

    /// one crack from `pos` heading `h`; what it ran into, or None (and nothing kept) when it failed
    fn grow(&mut self, id: i32, mut pos: [f32; 2], mut h: [f32; 2], parent: i32, width: f32) -> Option<i32> {
        self.own.clear();
        self.pts.clear();
        self.pts.push(pos);
        let c0 = self.at(pos[0].floor() as i32, pos[1].floor() as i32)?;
        if self.occ[c0] != EMPTY {
            return None;
        }
        self.set_occ(c0, id);
        self.own.push(c0);
        let r = (self.p.attract * width).clamp(3.0, 22.0) as i32;
        let maxn = 4 * (self.p.w + self.p.h);
        let mut hit = EMPTY;
        for n in 0..maxn {
            self.stats[0] += 1;
            let a = self.rng.gauss() * self.p.wav;
            let (sa, ca) = a.sin_cos();
            h = [h[0] * ca - h[1] * sa, h[0] * sa + h[1] * ca];
            if n >= 2 {
                if let Some((ex, ey, d)) = self.nearest_ahead(pos, h, r, id, parent, n < 8) {
                    let q = d / r as f32;
                    let wgt = (1.0 - q * q).max(0.0);
                    let (hx, hy) = (h[0] * (1.0 - wgt) + ex / d * wgt, h[1] * (1.0 - wgt) + ey / d * wgt);
                    let l = (hx * hx + hy * hy).sqrt().max(1e-6);
                    h = [hx / l, hy / l];
                }
            }
            let np = [pos[0] + h[0], pos[1] + h[1]];
            let mut stop = EMPTY;
            self.walk(pos, np, |s, x, y| match s.at(x, y) {
                None => {
                    stop = EDGE;
                    false
                }
                Some(c) => {
                    let o = s.occ[c];
                    if o == EMPTY {
                        s.set_occ(c, id);
                        s.own.push(c);
                        true
                    } else if o == id {
                        true
                    } else {
                        stop = o;
                        false
                    }
                }
            });
            pos = np;
            self.pts.push(pos);
            if stop != EMPTY {
                hit = stop;
                break;
            }
        }
        let curled = hit == parent && (self.own.len() as f32) < 0.6 * width;
        let short = (self.own.len() as f32) < (0.3 * width).max(3.0);
        let (p0, p1) = (self.pts[0], self.pts[self.pts.len() - 1]);
        let gone = ((p1[0] - p0[0]).powi(2) + (p1[1] - p0[1]).powi(2)).sqrt();
        let looped = gone < (0.3 * width).max(4.0) || gone < 0.45 * self.own.len() as f32;
        // a crack that runs beside another, a few texels off it, cuts a sliver that the next cracks chop into ticks
        // (10 Dec): not kept when a quarter of its middle is within two texels of another
        let m = self.pts.len();
        let mut beside = false;
        if hit != EMPTY && m > 8 {
            let mut close = 0;
            for k in 3..m - 3 {
                if self.wall_near(self.pts[k], id) {
                    close += 1;
                }
            }
            beside = close * 4 > m - 6;
        }
        if hit == EMPTY || short || curled || looped || beside {
            self.stats[4] += 1;
            for k in 0..self.own.len() {
                let c = self.own[k];
                self.set_occ(c, EMPTY);
            }
            return None;
        }
        // its ends on the lines of the cracks it runs between, not a fraction of a texel short or past them (a stub
        // showed beyond each junction, 10 Dec)
        let n = self.pts.len();
        if let Some(q) = self.nearest_on(hit, self.pts[n - 1]) {
            self.pts[n - 1] = q;
        }
        if let Some(q) = self.nearest_on(parent, self.pts[0]) {
            self.pts.insert(0, q);
        }
        Some(hit)
    }

    /// a crack other than `id`, or the band's side, within two cells of `p`
    fn wall_near(&self, p: [f32; 2], id: i32) -> bool {
        let (x, y) = (p[0].floor() as i32, p[1].floor() as i32);
        for dy in -2i32..=2 {
            for dx in -2i32..=2 {
                let o = self.occ_at(x + dx, y + dy);
                if o != EMPTY && o != id {
                    return true;
                }
            }
        }
        false
    }

    /// the nearest point to `p` on crack `cid`'s line, within two texels (in p's frame, the tile's wrap allowed for)
    fn nearest_on(&self, cid: i32, p: [f32; 2]) -> Option<[f32; 2]> {
        if cid < 0 || cid as usize >= self.cracks.len() {
            return None;
        }
        let (w, h) = (self.p.w as f32, self.p.h as f32);
        let pts = &self.cracks[cid as usize].pts;
        let mut best = 4.0f32;
        let mut out = None;
        for k in 1..pts.len() {
            let (mut a, mut b) = (pts[k - 1], pts[k]);
            let ox = ((p[0] - a[0]) / w).round() * w;
            let oy = if self.p.wrap_y { ((p[1] - a[1]) / h).round() * h } else { 0.0 };
            a = [a[0] + ox, a[1] + oy];
            b = [b[0] + ox, b[1] + oy];
            let (sx, sy) = (b[0] - a[0], b[1] - a[1]);
            let l2 = sx * sx + sy * sy;
            let u = if l2 > 1e-9 { (((p[0] - a[0]) * sx + (p[1] - a[1]) * sy) / l2).clamp(0.0, 1.0) } else { 0.0 };
            let q = [a[0] + u * sx, a[1] + u * sy];
            let d2 = (q[0] - p[0]).powi(2) + (q[1] - p[1]).powi(2);
            if d2 < best {
                best = d2;
                out = Some(q);
            }
        }
        out
    }

    /// the piece's cells after a crack cut it: one region or more
    fn relabel(&mut self, ri: usize) {
        for k in 0..self.own.len() {
            let c = self.own[k];
            self.lab[c] = UNLAB;
        }
        self.epoch += 1;
        let ep = self.epoch;
        let mut first = true;
        for k in 0..self.own.len() {
            let c = self.own[k];
            for nb in self.neighbours(c).into_iter().flatten() {
                if self.occ[nb] == EMPTY && self.lab[nb] == ri as u32 && self.stamp[nb] != ep {
                    let to = if first { ri as u32 } else { self.regions.len() as u32 };
                    let reg = self.fill(nb, ri as u32, to);
                    if first {
                        self.regions[ri] = reg;
                        first = false;
                    } else {
                        self.regions.push(reg);
                    }
                }
            }
        }
        if first {
            self.regions[ri].area = 0;
        }
    }

    /// one crack across piece ri; false when none would grow
    fn split(&mut self, ri: usize) -> bool {
        let (wx, wy, area) = (self.regions[ri].wx, self.regions[ri].wy, self.regions[ri].area);
        if !wx && !wy && area >= 16 && self.regions[ri].fails < 3 {
            return self.split_quick(ri);
        }
        self.split_scan(ri)
    }

    /// one crack across piece ri from the shape kept for it: no pass over its cells
    fn split_quick(&mut self, ri: usize) -> bool {
        let r = &self.regions[ri];
        let n = r.area as f64;
        let (x0, y0) = ((r.seed % self.p.w) as f32, (r.seed / self.p.w) as f32);
        let (mx, my) = (r.sum[0] / n, r.sum[1] / n);
        let cxx = r.sum[2] / n - mx * mx;
        let cxy = r.sum[3] / n - mx * my;
        let cyy = r.sum[4] / n - my * my;
        let (cx, cy) = (x0 + mx as f32, y0 + my as f32);
        let an = self.p.aniso as f64;
        let th = 0.5 * (2.0 * cxy / an).atan2(cxx / (an * an) - cyy);
        let (a1x, a1y) = (th.cos(), th.sin());
        let side = if self.rng.f() < 0.5 { -1.0f32 } else { 1.0 };
        let d = [(-a1y * an) as f32, a1x as f32];
        let dl = (d[0] * d[0] + d[1] * d[1]).sqrt();
        let dir = [d[0] / dl * side, d[1] / dl * side];
        let a1 = [(a1x * an) as f32, a1y as f32];
        let al = (a1[0] * a1[0] + a1[1] * a1[1]).sqrt();
        let a1 = [a1[0] / al, a1[1] / al];
        let var = (a1[0] * a1[0]) as f64 * cxx + 2.0 * (a1[0] * a1[1]) as f64 * cxy + (a1[1] * a1[1]) as f64 * cyy;
        let vd = (dir[0] * dir[0]) as f64 * cxx + 2.0 * (dir[0] * dir[1]) as f64 * cxy + (dir[1] * dir[1]) as f64 * cyy;
        let width = (12.0 * vd as f32).sqrt().max(3.0);
        for _ in 0..3 {
            let off = self.rng.gauss() * self.p.mid * 2.0 * (var.max(0.0) as f32).sqrt();
            let (mut px, mut py) = (cx + a1[0] * off, cy + a1[1] * off);
            let inside = |s: &Self, x: f32, y: f32| match s.at(x.floor() as i32, y.floor() as i32) {
                Some(c) => s.occ[c] == EMPTY && s.lab[c] == ri as u32,
                None => false,
            };
            if !inside(self, px, py) {
                continue;
            }
            // back along the crack's way to the wall
            let mut guard = 0;
            while guard < 8192 && inside(self, px - dir[0], py - dir[1]) {
                px -= dir[0];
                py -= dir[1];
                guard += 1;
            }
            let (sx, sy) = (px.floor() as i32, py.floor() as i32);
            if self.at_corner(sx, sy) {
                continue;
            }
            let Some(c) = self.at(sx, sy) else { continue };
            self.ux[c] = sx;
            self.uy[c] = sy;
            if self.try_from(c, dir, width) {
                self.relabel(ri);
                return true;
            }
        }
        false
    }

    /// the same, with a pass over the piece's cells (a ring round the tile, or a piece the quick way failed on)
    fn split_scan(&mut self, ri: usize) -> bool {
        let (wx, wy) = self.scan(ri as u32);
        let n = self.cells.len();
        if self.bnd.is_empty() || n < 4 {
            self.regions[ri].fails = 99;
            return false;
        }
        let area = n as f32;
        let side = if self.rng.f() < 0.5 { -1.0f32 } else { 1.0 };
        let mut start = usize::MAX;
        let mut dir = [0f32, 0f32];
        // the piece's width across the way the crack will run
        let mut width = area.sqrt();
        if wx != wy {
            width = area / if wx { self.p.w as f32 } else { self.p.h as f32 };
            // a ring round the tile: a crack across it, from a wall square on
            dir = if wx { [0.0, side] } else { [side, 0.0] };
            for _ in 0..64 {
                let c = self.bnd[(self.rng.f() * self.bnd.len() as f32) as usize % self.bnd.len()];
                let (x, y) = (self.ux[c], self.uy[c]);
                if self.occ_at(x - dir[0] as i32, y - dir[1] as i32) != EMPTY {
                    start = c;
                    break;
                }
            }
        } else if !wx {
            // the piece's middle and its long axis (x counted shorter by aniso, so pieces stay long along it)
            let (mut sx, mut sy) = (0f64, 0f64);
            for &c in &self.cells {
                sx += self.ux[c] as f64;
                sy += self.uy[c] as f64;
            }
            let (cx, cy) = ((sx / n as f64) as f32, (sy / n as f64) as f32);
            let (mut cxx, mut cxy, mut cyy) = (0f64, 0f64, 0f64);
            for &c in &self.cells {
                let dx = (self.ux[c] as f32 - cx) as f64;
                let dy = (self.uy[c] as f32 - cy) as f64;
                cxx += dx * dx;
                cxy += dx * dy;
                cyy += dy * dy;
            }
            let an = self.p.aniso as f64;
            let (sxx, sxy, syy) = (cxx / n as f64 / (an * an), cxy / n as f64 / an, cyy / n as f64);
            let th = 0.5 * (2.0 * sxy).atan2(sxx - syy);
            let (a1x, a1y) = (th.cos(), th.sin());
            // the crack runs along the short axis, across the long one
            let d = [(-a1y * an) as f32, a1x as f32];
            let dl = (d[0] * d[0] + d[1] * d[1]).sqrt();
            dir = [d[0] / dl * side, d[1] / dl * side];
            let a1 = [(a1x * an) as f32, a1y as f32];
            let al = (a1[0] * a1[0] + a1[1] * a1[1]).sqrt();
            let a1 = [a1[0] / al, a1[1] / al];
            let var = (a1[0] * a1[0]) as f64 * cxx / n as f64 + 2.0 * (a1[0] * a1[1]) as f64 * cxy / n as f64 + (a1[1] * a1[1]) as f64 * cyy / n as f64;
            let off = self.rng.gauss() * self.p.mid * 2.0 * (var as f32).sqrt();
            // (the length across: the spread along the crack's way, as a strip's is its width over the root of 12)
            let vd = (dir[0] * dir[0]) as f64 * cxx / n as f64 + 2.0 * (dir[0] * dir[1]) as f64 * cxy / n as f64 + (dir[1] * dir[1]) as f64 * cyy / n as f64;
            width = (12.0 * vd as f32).sqrt().max(3.0);
            let (lx, ly) = (cx + a1[0] * off, cy + a1[1] * off);
            let nrm = [-dir[1], dir[0]];
            let mut best = f32::INFINITY;
            for k in 0..self.bnd.len() {
                let c = self.bnd[k];
                let (px, py) = (self.ux[c] as f32 - lx, self.uy[c] as f32 - ly);
                if px * dir[0] + py * dir[1] >= 0.0 {
                    continue;
                }
                let s = (px * nrm[0] + py * nrm[1]).abs() + if self.at_corner(self.ux[c], self.uy[c]) { 1e4 } else { 0.0 };
                if s < best {
                    best = s;
                    start = c;
                }
            }
        }
        for attempt in 0..4 {
            if start == usize::MAX || attempt > 0 {
                for _ in 0..16 {
                    start = self.bnd[(self.rng.f() * self.bnd.len() as f32) as usize % self.bnd.len()];
                    if !self.at_corner(self.ux[start], self.uy[start]) {
                        break;
                    }
                }
            }
            if self.try_from(start, dir, width) {
                self.relabel(ri);
                return true;
            }
        }
        false
    }

    /// two different walls within 3 cells: a corner, where a crack would only cut off a sliver
    fn at_corner(&self, x: i32, y: i32) -> bool {
        let mut first = EMPTY;
        for dy in -3i32..=3 {
            for dx in -3i32..=3 {
                let o = self.occ_at(x + dx, y + dy);
                if o != EMPTY {
                    if first == EMPTY {
                        first = o;
                    } else if o != first {
                        return true;
                    }
                }
            }
        }
        false
    }

    fn try_from(&mut self, start: usize, dir: [f32; 2], width: f32) -> bool {
        let (x, y) = (self.ux[start], self.uy[start]);
        let (nin, parent) = self.inward(x, y);
        if nin[0] == 0.0 && nin[1] == 0.0 {
            return false;
        }
        // leave the wall square on, turned towards the way across the piece
        let mut h = if dir[0] * nin[0] + dir[1] * nin[1] > 0.2 {
            let (hx, hy) = (nin[0] * 0.6 + dir[0] * 0.4, nin[1] * 0.6 + dir[1] * 0.4);
            let l = (hx * hx + hy * hy).sqrt();
            [hx / l, hy / l]
        } else {
            nin
        };
        let a = self.rng.gauss() * 0.12;
        let (sa, ca) = a.sin_cos();
        h = [h[0] * ca - h[1] * sa, h[0] * sa + h[1] * ca];
        let id = self.cracks.len() as i32;
        let pos = [x as f32 + 0.5, y as f32 + 0.5];
        match self.grow(id, pos, h, parent, width) {
            Some(hit) => {
                let gen = (self.gen_of(parent).max(self.gen_of(hit)) + 1).min(7);
                let pts = self.pts.clone();
                self.cracks.push(Crack { pts, gen, ends: true });
                true
            }
            None => false,
        }
    }

    pub fn run(&mut self) {
        self.start();
        while !self.step(u32::MAX) {}
    }

    /// the first cracks, and the pieces they leave
    pub fn start(&mut self) {
        self.seed_lines();
        self.label_all();
        self.tries = 0;
    }

    /// work done so far, in cells looked at (a growth step counted as twenty)
    fn work(&self) -> u64 {
        self.stats[1] + self.stats[2] + 20 * self.stats[0]
    }

    /// more splits until about `budget` cells have been looked at (one at least); true once the network is whole (no
    /// piece left to split)
    pub fn step(&mut self, budget: u32) -> bool {
        let smin = self.p.smin;
        let w0 = self.work();
        let mut first = true;
        while first || self.work() - w0 < budget as u64 {
            first = false;
            if self.cracks.len() >= self.p.max_cracks || self.tries >= self.p.max_cracks * 4 {
                return true;
            }
            self.tries += 1;
            let mut tot = 0f64;
            for r in &self.regions {
                if r.area as f32 > smin && r.fails < 6 {
                    tot += (r.area as f64) * (r.area as f64);
                }
            }
            if tot <= 0.0 {
                return true;
            }
            let mut pick = self.rng.f() as f64 * tot;
            let mut ri = usize::MAX;
            for (i, r) in self.regions.iter().enumerate() {
                if r.area as f32 > smin && r.fails < 6 {
                    ri = i;
                    pick -= (r.area as f64) * (r.area as f64);
                    if pick <= 0.0 {
                        break;
                    }
                }
            }
            if ri == usize::MAX {
                return true;
            }
            if !self.split(ri) {
                self.regions[ri].fails = self.regions[ri].fails.saturating_add(1);
            }
        }
        false
    }

    pub fn crack_count(&self) -> usize {
        self.cracks.len()
    }

    /// the largest piece left whole (texels²)
    pub fn largest_piece(&self) -> u32 {
        self.regions.iter().map(|r| r.area).max().unwrap_or(0)
    }

    /// the texels (RGBA8, w x h)
    pub fn bake(&self) -> Vec<u8> {
        let (w, h) = (self.p.w, self.p.h);
        let n = w * h;
        // per texel: the way to the nearest crack (after its crumbling), how far that is, and its generation
        let mut vx_ = vec![0f32; n];
        let mut vy_ = vec![0f32; n];
        let mut best = vec![f32::INFINITY; n];
        let mut gen_ = vec![0u8; n];
        let most = self.p.spall * 1.5 + self.p.junc * 2.0;
        let reach = REACH + most + 1.0;
        for (id, c) in self.cracks.iter().enumerate() {
            let gf = GEN_F[c.gen as usize];
            let amp = self.p.spall * gf;
            let jn = if c.ends { self.p.junc * gf } else { 0.0 };
            let salt = hash32(id as u32 ^ self.p.seed.wrapping_mul(0x85eb_ca6b));
            let mut total = 0f32;
            for k in 1..c.pts.len() {
                let (dx, dy) = (c.pts[k][0] - c.pts[k - 1][0], c.pts[k][1] - c.pts[k - 1][1]);
                total += (dx * dx + dy * dy).sqrt();
            }
            // (how far its edges have crumbled, worked out at each point of it and carried smoothly between them: held
            // for a whole step it jumped at every point, and a crack much thinner than a texel came out beaded)
            let crumble_at = |sm: f32| {
                let mut c = amp * (noise1(sm * 0.33, salt) * 2.0 - 1.0) + amp * 0.5 * (noise1(sm * 1.1, salt ^ 0x51) * 2.0 - 1.0);
                if jn > 0.0 {
                    c += jn * ((-sm * 0.5).exp() + (-(total - sm) * 0.5).exp());
                }
                c
            };
            let mut acc = 0f32;
            let mut c0 = crumble_at(0.0);
            for k in 1..c.pts.len() {
                let (a, b) = (c.pts[k - 1], c.pts[k]);
                let (sx, sy) = (b[0] - a[0], b[1] - a[1]);
                let l2 = sx * sx + sy * sy;
                let len = l2.sqrt();
                if len < 1e-6 {
                    continue;
                }
                let c1 = crumble_at(acc + len);
                let x0 = (a[0].min(b[0]) - reach).floor() as i32;
                let x1 = (a[0].max(b[0]) + reach).ceil() as i32;
                let y0 = (a[1].min(b[1]) - reach).floor() as i32;
                let y1 = (a[1].max(b[1]) + reach).ceil() as i32;
                for iy in y0..=y1 {
                    for ix in x0..=x1 {
                        let Some(t) = self.at(ix, iy) else { continue };
                        let (px, py) = (ix as f32 + 0.5 - a[0], iy as f32 + 0.5 - a[1]);
                        let u = ((px * sx + py * sy) / l2).clamp(0.0, 1.0);
                        // (from the texel to the crack)
                        let (qx, qy) = (u * sx - px, u * sy - py);
                        let d = (qx * qx + qy * qy).sqrt();
                        if d >= reach {
                            continue;
                        }
                        let dd = (d - (c0 + (c1 - c0) * u)).max(0.0);
                        if dd < best[t] {
                            best[t] = dd;
                            let k = if d > 1e-6 { dd / d } else { 0.0 };
                            vx_[t] = qx * k;
                            vy_[t] = qy * k;
                            gen_[t] = c.gen;
                        }
                    }
                }
                acc += len;
                c0 = c1;
            }
        }
        let enc = |v: f32| ((v / REACH).clamp(-1.0, 1.0) * 127.5 + 127.5 + 0.5).min(255.0) as u8;
        let mut out = vec![0u8; n * 4];
        for t in 0..n {
            let mut l = self.lab[t];
            if l == UNLAB {
                let (x, y) = ((t % w) as i32, (t / w) as i32);
                'look: for r in 1..=3i32 {
                    for dy in -r..=r {
                        for dx in -r..=r {
                            if let Some(c) = self.at(x + dx, y + dy) {
                                if self.lab[c] != UNLAB {
                                    l = self.lab[c];
                                    break 'look;
                                }
                            }
                        }
                    }
                }
            }
            let pid = if l == UNLAB { 0 } else { (hash32(l ^ self.p.seed.wrapping_mul(0x27d4_eb2d)) >> 24) as u8 };
            // (past REACH the way is kept at REACH's length, so that a texel beside one within it filters sensibly)
            // (and a texel no crack came near holds a way of that length too, never none: none reads as a crack)
            let (mut vx, mut vy) = (vx_[t], vy_[t]);
            let d = best[t];
            if !d.is_finite() {
                vx = REACH;
                vy = 0.0;
            } else if d > REACH {
                let k = REACH / d;
                vx *= k;
                vy *= k;
            }
            out[t * 4] = enc(vx);
            out[t * 4 + 1] = enc(vy);
            out[t * 4 + 2] = if d <= HOLD { GEN_B[gen_[t].clamp(1, 7) as usize] } else { 255 };
            out[t * 4 + 3] = pid;
        }
        out
    }
}

fn params(p: &[f64]) -> Params {
    let g = |k: usize| p.get(k).copied().unwrap_or(0.0);
    Params {
        w: ((g(0) as usize).clamp(8, 4096) + 3) & !3,
        h: ((g(1) as usize).clamp(8, 4096) + 3) & !3,
        wrap_y: g(2) > 0.5,
        seed: g(3) as u32,
        smin: g(4) as f32,
        wav: g(5) as f32,
        aniso: (g(6) as f32).max(0.2),
        lines: g(7) as usize,
        line_amp: g(8) as f32,
        spall: g(9) as f32,
        junc: g(10) as f32,
        attract: g(11) as f32,
        max_cracks: (g(12) as usize).max(1),
        mid: g(13) as f32,
    }
}

/// One tile's network, grown a slice at a time (`step`), so the worker answers between slices. `p`: w, h (rounded up to
/// fours), wrap across (0 or 1), seed, smallest piece (texels²), wander (radians a step), aniso, first cracks, their
/// wander (texels), crumbling and widening at junctions (texels), attraction, most cracks, start spread.
#[wasm_bindgen]
pub struct CrackJob {
    net: Net,
}

#[wasm_bindgen]
impl CrackJob {
    #[wasm_bindgen(constructor)]
    pub fn new(p: &[f64]) -> CrackJob {
        let mut net = Net::new(params(p));
        net.start();
        CrackJob { net }
    }

    /// more cracks, until about `budget` cells have been looked at (a million is some 20 ms in wasm); true once it
    /// is whole
    pub fn step(&mut self, budget: u32) -> bool {
        self.net.step(budget)
    }

    pub fn cracks(&self) -> u32 {
        self.net.crack_count() as u32
    }
}

/// The texture the tiles go into: RGBA8, `w` x `h`, each tile with a border a texel wide that holds what lies beyond its
/// edge (the other side of the tile where it wraps, its own edge where it does not), so that the shader's one bilinear
/// fetch is seamless. Texels no tile covers hold no crack.
#[wasm_bindgen]
pub struct Atlas {
    w: usize,
    h: usize,
    px: Vec<u8>,
}

#[wasm_bindgen]
impl Atlas {
    #[wasm_bindgen(constructor)]
    pub fn new(w: usize, h: usize) -> Atlas {
        let mut px = vec![255u8; w * h * 4];
        for t in 0..w * h {
            px[t * 4 + 3] = 0;
        }
        Atlas { w, h, px }
    }

    /// bake the job's network into the atlas with its inside at (x0 + 1, y0 + 1)
    pub fn put(&mut self, job: &CrackJob, x0: usize, y0: usize) {
        let (tw, th) = (job.net.p.w, job.net.p.h);
        if x0 + tw + 2 > self.w || y0 + th + 2 > self.h {
            return;
        }
        let tile = job.net.bake();
        let wrap_y = job.net.p.wrap_y;
        for by in 0..th + 2 {
            let sy = if by == 0 {
                if wrap_y { th - 1 } else { 0 }
            } else if by == th + 1 {
                if wrap_y { 0 } else { th - 1 }
            } else {
                by - 1
            };
            let row = (y0 + by) * self.w + x0;
            for bx in 0..tw + 2 {
                let sx = if bx == 0 { tw - 1 } else if bx == tw + 1 { 0 } else { bx - 1 };
                let s = (sy * tw + sx) * 4;
                let d = (row + bx) * 4;
                self.px[d..d + 4].copy_from_slice(&tile[s..s + 4]);
            }
        }
    }

    /// the pixels, once: the atlas is empty after
    pub fn take(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.px)
    }
}
