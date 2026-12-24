//! The ground's height: `src/gen/terrainSampler.ts` (TerrainSampler) and `src/gen/sculpt.ts` (SculptField's heights) in
//! Rust, bit for bit (tools/terrain/portcheck.mjs, 19 Dec 2026). Where the model is explained is there; here only what
//! differs from it:
//!   - the heightmaps stay the 16-bit numbers they come as, made metres as they are read (the same f32 the TypeScript kept
//!     in a second copy, 14.6 MB a worker);
//!   - the gradings have an index (500 m cells, a bit a patch), so a point off every cutting tests none of them;
//!   - the mesh corners' bare heights are kept once for the terrain, not once a MeshGround: the jobs of a worker share them.
//! One thread, and nothing here calls out: the caches are plain cells.
use accra_sea::bed::{Beach, NEAR, REACH};
use std::cell::{Cell, RefCell, UnsafeCell};
use std::rc::Rc;

/// the finest terrain mesh's spacing (terrainSampler.ts MESH_STEP)
pub const MESH_STEP: f64 = 7.8125;
const EDGE_FADE: f64 = 600.0;
const GRADE_MAX: usize = 32;
const CUT_TILE: f64 = 125.0;
const GRADE_REACH: f64 = 1.4143 * 2.0 * MESH_STEP * 2.0;
const FINE_SQUARE: f64 = MESH_STEP * 10.0;
const ROAD_CLEAR: f64 = 0.004;
const ROAD_CLEAR_RATE: f64 = 0.16;
pub const SCULPT_N: usize = 128;
pub const SCULPT_P: usize = SCULPT_N + 1;
const CURVE_IN: f64 = 0.05;
/// a road chunk's mesh cells a side
pub const BED_N: usize = 64;
/// corners kept (a power of two): 128 x 128
const CORNERS: usize = 1 << 14;
const EMPTY: u32 = 0xffff_ffff;

/// `Math.min` and `Math.max` (no NaN comes here but in a height asked for at NaN, which comes out NaN by its weights)
#[inline(always)]
fn mn(a: f64, b: f64) -> f64 { if a < b { a } else { b } }
#[inline(always)]
fn mx(a: f64, b: f64) -> f64 { if a > b { a } else { b } }

pub struct Grid {
    pub data: Vec<u16>,
    pub w: i32,
    pub h: i32,
    pub x0: f64,
    pub y0: f64,
    pub x1: f64,
    pub y1: f64,
    pub res: f64,
}

#[inline(always)]
fn cr(t: f64) -> [f64; 4] {
    let t2 = t * t;
    let t3 = t2 * t;
    [0.5 * (-t3 + 2.0 * t2 - t), 0.5 * (3.0 * t3 - 5.0 * t2 + 2.0), 0.5 * (-3.0 * t3 + 4.0 * t2 + t), 0.5 * (t3 - t2)]
}

impl Grid {
    /// `b`: west, south, east, north
    pub fn new(data: Vec<u16>, w: usize, h: usize, b: &[f64], res: f64) -> Grid {
        assert!(data.len() == w * h && w >= 4 && h >= 4);
        Grid { data, w: w as i32, h: h as i32, x0: b[0], y0: b[1], x1: b[2], y1: b[3], res }
    }

    #[inline]
    fn bicubic(&self, off: f64, step: f64, x: f64, y: f64) -> f64 {
        let fx = (x - self.x0) / self.res - 0.5;
        let fy = (self.y1 - y) / self.res - 0.5;
        let (gx, gy) = (fx.floor(), fy.floor());
        let wx = cr(fx - gx);
        let wy = cr(fy - gy);
        let (ix, iy) = (gx as i32, gy as i32);
        let z = |u: u16| (off + u as f64 * step) as f32 as f64;
        let mut acc = 0.0;
        if ix >= 1 && iy >= 1 && ix < self.w - 2 && iy < self.h - 2 {
            let w = self.w as usize;
            let o = (iy as usize - 1) * w + ix as usize - 1;
            for b in 0..4 {
                let r = &self.data[o + b * w..o + b * w + 4];
                let mut row = 0.0;
                for a in 0..4 { row += z(r[a]) * wx[a]; }
                acc += row * wy[b];
            }
        } else {
            for b in 0..4i32 {
                let r = iy.saturating_sub(1).saturating_add(b).clamp(0, self.h - 1) * self.w;
                let mut row = 0.0;
                for a in 0..4i32 {
                    row += z(self.data[(r + ix.saturating_sub(1).saturating_add(a).clamp(0, self.w - 1)) as usize]) * wx[a as usize];
                }
                acc += row * wy[b as usize];
            }
        }
        acc
    }

    /// bilinear (TerrainSampler.sample)
    pub fn bilinear(&self, off: f64, step: f64, x: f64, y: f64) -> f64 {
        let (w, h) = (self.w as f64 - 1.001, self.h as f64 - 1.001);
        let mut fx = (x - self.x0) / self.res - 0.5;
        let mut fy = (self.y1 - y) / self.res - 0.5;
        fx = if fx < 0.0 { 0.0 } else if fx > w { w } else { fx };
        fy = if fy < 0.0 { 0.0 } else if fy > h { h } else { fy };
        let (i, j) = (fx as usize, fy as usize);
        let (tx, ty) = (fx - i as f64, fy - j as f64);
        let z = |o: usize| (off + self.data[o] as f64 * step) as f32 as f64;
        let (o, w) = (j * self.w as usize + i, self.w as usize);
        (z(o) * (1.0 - tx) + z(o + 1) * tx) * (1.0 - ty) + (z(o + w) * (1.0 - tx) + z(o + w + 1) * tx) * ty
    }
}

/// the coast field (terrainSampler.ts CoastGrid): a column span a row, four numbers a texel
pub struct Coast {
    pub x0: f64,
    pub y0: f64,
    pub x1: f64,
    pub y1: f64,
    pub res: f64,
    pub w: i32,
    pub h: i32,
    pub rows: Vec<i32>,
    pub data: Vec<f32>,
    /// the beaches' beds under the surf (Quality.surf; wasm/accra-sea bed.rs). None: the shallows run out at 1:29
    pub beach: Option<Box<Beach>>,
}

#[inline]
fn smoothstep(a: f64, b: f64, x: f64) -> f64 {
    let t = if x <= a { 0.0 } else if x >= b { 1.0 } else { (x - a) / (b - a) };
    t * t * (3.0 - 2.0 * t)
}

/// terrainSampler.ts coastModel (COAST: up 0.06, down 0.035, beachIn 20, beachOut 45, bluffK 1.4, fMin 8, fMax 30)
fn coast_model(base: f64, dw: f64, s: f64, top: f64, toe: f64, fade: f64) -> f64 {
    let wb = (1.0 - smoothstep(20.0, 45.0, dw.abs())) * fade;
    let h = base + ((if dw > 0.0 { dw * 0.06 } else { dw * 0.035 }) - base) * wb;
    bluff(h, s, top, toe, fade)
}

/// the bluffs over the beach or the heightmap (`h`)
#[inline]
fn bluff(mut h: f64, s: f64, top: f64, toe: f64, fade: f64) -> f64 {
    let rise = top - toe;
    let f = mn(30.0, mx(8.0, 1.4 * rise));
    let hb = toe + rise * smoothstep(-0.5, 0.5, s / f);
    let lo = mn(h, hb);
    let hi = mx(h, hb);
    let hs = lo + (hi - lo) * smoothstep(-2.0, 2.0, s);
    let w = smoothstep(1.0, 3.0, rise) * (1.0 - smoothstep(f * 0.5 + 10.0, f * 0.5 + 70.0, s)) * smoothstep(-(f * 0.5 + 90.0), -(f * 0.5 + 40.0), s) * fade;
    h += (hs - h) * w;
    h
}

impl Coast {
    /// signed distance to the open sea's smooth waterline (m, + on land) at world (x, z), bilinear on the stored texels; NaN
    /// where none are (src/render/gpuocean/coastField.ts coastDistance)
    #[cfg(feature = "turf")]
    #[inline]
    pub fn distance(&self, x: f64, z: f64) -> f64 {
        let fx = (x - self.x0) / self.res - 0.5;
        let fy = (self.y1 + z) / self.res - 0.5;
        if !(fx >= 0.0 && fy >= 0.0 && fx < self.w as f64 - 1.0 && fy < self.h as f64 - 1.0) { return f64::NAN; }
        let (gi, gj) = (fx.floor(), fy.floor());
        let (i, j) = (gi as i32, gj as usize);
        let r = &self.rows[j * 4..j * 4 + 8];
        if i < r[0] || i + 1 >= r[1] || i < r[4] || i + 1 >= r[5] { return f64::NAN; }
        let (tx, ty) = (fx - gi, fy - gj);
        let a = &self.data[(r[2] + (i - r[0]) * 4) as usize..][..5];
        let b = &self.data[(r[6] + (i - r[4]) * 4) as usize..][..5];
        (a[0] as f64 * (1.0 - tx) + a[4] as f64 * tx) * (1.0 - ty) + (b[0] as f64 * (1.0 - tx) + b[4] as f64 * tx) * ty
    }

    #[inline]
    fn height(&self, base: f64, x: f64, y: f64) -> f64 {
        let fx = (x - self.x0) / self.res - 0.5;
        let fy = (self.y1 - y) / self.res - 0.5;
        if !(fx >= 0.0 && fy >= 0.0 && fx < self.w as f64 - 1.0 && fy < self.h as f64 - 1.0) { return base; }
        let (gi, gj) = (fx.floor(), fy.floor());
        let (i, j) = (gi as i32, gj as usize);
        let r = &self.rows[j * 4..j * 4 + 8];
        if i < r[0] || i + 1 >= r[1] || i < r[4] || i + 1 >= r[5] { return base; }
        let (tx, ty) = (fx - gi, fy - gj);
        let a = &self.data[(r[2] + (i - r[0]) * 4) as usize..][..8];
        let b = &self.data[(r[6] + (i - r[4]) * 4) as usize..][..8];
        let ch = |k: usize| (a[k] as f64 * (1.0 - tx) + a[4 + k] as f64 * tx) * (1.0 - ty) + (b[k] as f64 * (1.0 - tx) + b[4 + k] as f64 * tx) * ty;
        let edge = mn(mn(x - self.x0, self.x1 - x), mn(y - self.y0, self.y1 - y));
        let (dw, fade) = (ch(0), smoothstep(0.0, 300.0, edge));
        // (under the surf's water: a real beach's bed; src/render/terrain.ts coastModel, SEA_BED)
        if let (Some(b), true) = (&self.beach, dw <= 0.0) {
            let wb = (1.0 - smoothstep(NEAR, REACH, -dw)) * fade;
            let h = if wb > 0.0 { base + (b.height(-dw, x, y) - base) * wb } else { base };
            return bluff(h, ch(1), ch(2), ch(3), fade);
        }
        coast_model(base, dw, ch(1), ch(2), ch(3), fade)
    }
}

pub struct Patch {
    pub i0: i32,
    pub j0: i32,
    pub w: i32,
    pub h: i32,
    pub hi: Vec<f32>,
    pub lo: Vec<f32>,
    pub sd: Vec<f32>,
}

/// the gradings (terrainSampler.ts GradeField), with an index: a bit a patch per cell of 64 mesh steps
pub struct Grade {
    pub x0: f64,
    pub y1: f64,
    pub res: f64,
    pub patches: Vec<Patch>,
    cw: i32,
    ch: i32,
    cell: Vec<u32>,
}

#[inline]
fn grade_tri(d: &[f32], o: usize, w: usize, tx: f64, ty: f64) -> f64 {
    let (tr, bl) = (d[o + 1] as f64, d[o + w] as f64);
    if tx + ty <= 1.0 {
        let tl = d[o] as f64;
        return tl + (tr - tl) * tx + (bl - tl) * ty;
    }
    let br = d[o + w + 1] as f64;
    br + (bl - br) * (1.0 - tx) + (tr - br) * (1.0 - ty)
}

impl Patch {
    /// metres added at (fu, fv) mesh steps from the field's corner; None outside the patch
    #[inline]
    fn at(&self, fu: f64, fv: f64, high: bool) -> Option<f64> {
        let (qx, qy) = (fu - self.i0 as f64, fv - self.j0 as f64);
        if !(qx >= 0.0 && qy >= 0.0 && qx <= (self.w - 1) as f64 && qy <= (self.h - 1) as f64) { return None; }
        let (i, j) = (mn(qx.floor(), (self.w - 2) as f64), mn(qy.floor(), (self.h - 2) as f64));
        let (tx, ty) = (qx - i, qy - j);
        let w = self.w as usize;
        let o = j as usize * w + i as usize;
        let d = if high || grade_tri(&self.sd, o, w, tx, ty) >= 0.0 { &self.hi } else { &self.lo };
        Some(grade_tri(d, o, w, tx, ty))
    }
}

impl Grade {
    pub fn new(x0: f64, y1: f64, res: f64) -> Grade {
        Grade { x0, y1, res, patches: Vec::new(), cw: 0, ch: 0, cell: Vec::new() }
    }

    /// the index, once the patches are in (none, and every patch tried, when there are more than it has bits for)
    pub fn index(&mut self) {
        let p = &self.patches;
        self.cell.clear();
        self.cw = 0;
        self.ch = 0;
        if p.len() > 32 || p.iter().any(|q| q.i0 < 0 || q.j0 < 0) { return; }
        self.cw = p.iter().map(|q| ((q.i0 + q.w - 1) >> 6) + 1).max().unwrap_or(0);
        self.ch = p.iter().map(|q| ((q.j0 + q.h - 1) >> 6) + 1).max().unwrap_or(0);
        self.cell.resize((self.cw * self.ch) as usize, 0);
        for (k, q) in p.iter().enumerate() {
            for j in q.j0 >> 6..=(q.j0 + q.h - 1) >> 6 {
                for i in q.i0 >> 6..=(q.i0 + q.w - 1) >> 6 { self.cell[(j * self.cw + i) as usize] |= 1 << k; }
            }
        }
    }

    /// terrainSampler.ts gradeAt: the first patch that holds the point
    #[inline]
    pub fn at(&self, x: f64, y: f64, high: bool) -> f64 {
        let (fu, fv) = ((x - self.x0) / self.res, (self.y1 - y) / self.res);
        if self.cw == 0 {
            return self.patches.iter().find_map(|p| p.at(fu, fv, high)).unwrap_or(0.0);
        }
        if !(fu >= 0.0 && fv >= 0.0) { return 0.0; }
        let (i, j) = (fu as i32 >> 6, fv as i32 >> 6);
        if i >= self.cw || j >= self.ch { return 0.0; }
        let mut m = self.cell[(j * self.cw + i) as usize];
        while m != 0 {
            if let Some(h) = self.patches[m.trailing_zeros() as usize].at(fu, fv, high) { return h; }
            m &= m - 1;
        }
        0.0
    }
}

/// the squares where the level over sculpted ground is not drawn (terrainSampler.ts noFineSquares), a bit a square
struct NoFine {
    i0: i32,
    j0: i32,
    w: i32,
    h: i32,
    bits: Vec<u64>,
}

impl NoFine {
    fn new(g: Option<&Grade>) -> NoFine {
        let none = NoFine { i0: 0, j0: 0, w: 0, h: 0, bits: Vec::new() };
        let Some(g) = g else { return none };
        let mut tiles: Vec<(i32, i32)> = Vec::new();
        for p in g.patches.iter().take(GRADE_MAX) {
            let x0 = g.x0 + p.i0 as f64 * g.res;
            let y1 = g.y1 - p.j0 as f64 * g.res;
            for jj in 0..p.h {
                for ii in 0..p.w {
                    if p.sd[(jj * p.w + ii) as usize] >= 0.0 { continue; }
                    let t = (((x0 + ii as f64 * g.res) / CUT_TILE).floor() as i32, ((y1 - jj as f64 * g.res) / CUT_TILE).floor() as i32);
                    if tiles.last() != Some(&t) { tiles.push(t); }
                }
            }
        }
        crate::small::sort(&mut tiles, |a, b| a < b);
        tiles.dedup();
        if tiles.is_empty() { return none; }
        let s = FINE_SQUARE;
        let span = |t: i32| {
            let a = t as f64 * CUT_TILE - GRADE_REACH;
            let c = (t + 1) as f64 * CUT_TILE + GRADE_REACH;
            ((a / s).ceil() as i32 - 1, (c / s).floor() as i32)
        };
        let (mut i0, mut i1, mut j0, mut j1) = (i32::MAX, i32::MIN, i32::MAX, i32::MIN);
        for &(tx, ty) in &tiles {
            let (a, b) = (span(tx), span(ty));
            i0 = i0.min(a.0); i1 = i1.max(a.1); j0 = j0.min(b.0); j1 = j1.max(b.1);
        }
        let (w, h) = (i1 - i0 + 1, j1 - j0 + 1);
        let mut bits = vec![0u64; ((w * h) as usize + 63) / 64];
        for &(tx, ty) in &tiles {
            let (a, b) = (span(tx), span(ty));
            for j in b.0..=b.1 {
                for i in a.0..=a.1 {
                    let k = ((j - j0) * w + i - i0) as usize;
                    bits[k >> 6] |= 1 << (k & 63);
                }
            }
        }
        NoFine { i0, j0, w, h, bits }
    }

    #[inline]
    fn has(&self, x: f64, y: f64) -> bool {
        if self.w == 0 { return false; }
        let (i, j) = ((x / FINE_SQUARE).floor() as i32 - self.i0, (y / FINE_SQUARE).floor() as i32 - self.j0);
        if i < 0 || j < 0 || i >= self.w || j >= self.h { return false; }
        let k = (j * self.w + i) as usize;
        self.bits[k >> 6] >> (k & 63) & 1 != 0
    }
}

/// the editor's sculpting (src/gen/sculpt.ts SculptField): metres on a lattice, by block
pub struct Sculpt {
    pub x0: f64,
    pub y0: f64,
    pub chunk: f64,
    pub gx: i32,
    pub gy: i32,
    grid: Vec<Option<Box<[f32]>>>,
    /// a block's chords, made the first time they are asked for
    curve: Vec<UnsafeCell<Option<Box<[f32]>>>>,
    /// the highest raise and the deepest cut of any tile it has held (m, >= 0): the terrain's culling boxes grow by them
    pub up: f64,
    pub down: f64,
}

/// sculpt.ts drawnSculpt
#[inline]
pub fn drawn_sculpt(v: f64, chord: f64) -> f64 { v + chord * mn(1.0, v.abs() / CURVE_IN) }

impl Sculpt {
    pub fn new(x0: f64, y0: f64, chunk: f64, gx: i32, gy: i32) -> Sculpt {
        let n = (gx * gy) as usize;
        Sculpt { x0, y0, chunk, gx, gy, grid: (0..n).map(|_| None).collect(), curve: (0..n).map(|_| UnsafeCell::new(None)).collect(), up: 0.0, down: 0.0 }
    }

    pub fn set(&mut self, ci: i32, cj: i32, t: Option<Box<[f32]>>) {
        if ci < 0 || cj < 0 || ci >= self.gx || cj >= self.gy { return; }
        assert!(t.as_ref().map_or(true, |t| t.len() == SCULPT_P * SCULPT_P));
        if let Some(t) = &t {
            let (lo, hi) = t.iter().fold((0f32, 0f32), |(lo, hi), &v| (lo.min(v), hi.max(v)));
            self.up = self.up.max(hi as f64);
            self.down = self.down.max(-lo as f64);
        }
        self.grid[(ci * self.gy + cj) as usize] = t;
    }

    pub fn tile(&self, ci: i32, cj: i32) -> Option<&[f32]> {
        if ci < 0 || cj < 0 || ci >= self.gx || cj >= self.gy { return None; }
        self.grid[(ci * self.gy + cj) as usize].as_deref()
    }

    pub fn forget_chords(&mut self) { for c in &mut self.curve { *c.get_mut() = None; } }

    /// the point's block (its number, its tile) and its place in it, in lattice steps
    #[inline]
    fn find(&self, x: f64, y: f64) -> Option<(i32, i32, &[f32], f64, f64)> {
        let (bx, by) = ((x - self.x0) / self.chunk, (y - self.y0) / self.chunk);
        let (ci, cj) = (bx.floor(), by.floor());
        if !(ci >= 0.0 && cj >= 0.0 && ci < self.gx as f64 && cj < self.gy as f64) { return None; }
        let t = self.grid[(ci as i32 * self.gy + cj as i32) as usize].as_deref()?;
        Some((ci as i32, cj as i32, t, (bx - ci) * SCULPT_N as f64, (by - cj) * SCULPT_N as f64))
    }

    /// metres added at (x, y), bilinear (SculptField.at)
    #[inline]
    pub fn at(&self, x: f64, y: f64) -> f64 {
        let Some((_, _, t, fx, fy)) = self.find(x, y) else { return 0.0 };
        let (i, j) = (mn((SCULPT_N - 1) as f64, fx.floor()), mn((SCULPT_N - 1) as f64, fy.floor()));
        let (tx, ty) = (fx - i, fy - j);
        let o = j as usize * SCULPT_P + i as usize;
        let t = &t[o..o + SCULPT_P + 2];
        (t[0] as f64 * (1.0 - tx) + t[1] as f64 * tx) * (1.0 - ty) + (t[SCULPT_P] as f64 * (1.0 - tx) + t[SCULPT_P + 1] as f64 * tx) * ty
    }
}

/// the ground laid flat under the roads (terrainSampler.ts RoadBed): a tile of BED_N x BED_N metres a chunk
pub struct Bed {
    x0: f64,
    y1: f64,
    gx: i32,
    gy: i32,
    /// a chunk's place in `tiles` + 1 (0: none)
    at: Vec<u16>,
    tiles: Vec<Box<[f32]>>,
    free: Vec<u16>,
}

impl Bed {
    pub fn new(x0: f64, y1: f64, gx: i32, gy: i32) -> Bed {
        Bed { x0, y1, gx, gy, at: vec![0; (gx * gy) as usize], tiles: Vec::new(), free: Vec::new() }
    }

    pub fn set(&mut self, ci: i32, cj: i32, t: Option<Box<[f32]>>) {
        if ci < 0 || cj < 0 || ci >= self.gx || cj >= self.gy { return; }
        let k = (ci * self.gy + cj) as usize;
        let had = self.at[k];
        match t {
            Some(t) => {
                assert!(t.len() == BED_N * BED_N);
                if had > 0 { self.tiles[had as usize - 1] = t; }
                else if let Some(s) = self.free.pop() { self.tiles[s as usize] = t; self.at[k] = s + 1; }
                else { self.tiles.push(t); self.at[k] = self.tiles.len() as u16; }
            }
            None if had > 0 => {
                self.tiles[had as usize - 1] = Box::new([]);
                self.free.push(had - 1);
                self.at[k] = 0;
            }
            None => {}
        }
    }

    pub fn count(&self) -> usize { self.tiles.len() - self.free.len() }

    pub fn tile(&self, ci: i32, cj: i32) -> Option<&[f32]> {
        if ci < 0 || cj < 0 || ci >= self.gx || cj >= self.gy { return None; }
        let s = self.at[(ci * self.gy + cj) as usize];
        if s == 0 { None } else { Some(&self.tiles[s as usize - 1]) }
    }

    #[inline]
    pub fn corner(&self, i: i32, j: i32) -> f64 {
        let (bi, bj) = (i >> 6, j >> 6);
        if i < 0 || j < 0 || bi >= self.gx || bj >= self.gy { return 0.0; }
        let s = self.at[(bi * self.gy + (self.gy - 1 - bj)) as usize];
        if s == 0 { 0.0 } else { self.tiles[s as usize - 1][((j & 63) * BED_N as i32 + (i & 63)) as usize] as f64 }
    }

    #[inline]
    pub fn height(&self, x: f64, y: f64) -> f64 {
        if self.tiles.len() == self.free.len() { return 0.0; }
        tri(self.x0, self.y1, x, y, |i, j| self.corner(i, j))
    }
}

/// flat on the finest mesh's triangles between its corners' heights
#[inline(always)]
fn tri(x0: f64, y1: f64, x: f64, y: f64, c: impl Fn(i32, i32) -> f64) -> f64 {
    let (fx, fy) = ((x - x0) / MESH_STEP, (y1 - y) / MESH_STEP);
    let (gi, gj) = (fx.floor(), fy.floor());
    let (tx, ty) = (fx - gi, fy - gj);
    let (i, j) = (gi as i32, gj as i32);
    if tx + ty <= 1.0 {
        let tl = c(i, j);
        return tl + (c(i + 1, j) - tl) * tx + (c(i, j + 1) - tl) * ty;
    }
    let br = c(i + 1, j + 1);
    br + (c(i, j + 1) - br) * (1.0 - tx) + (c(i + 1, j) - br) * (1.0 - ty)
}

/// a bed several hold (the terrain, the grounds drawn on it)
pub type BedRef = Rc<RefCell<Bed>>;

pub struct Terrain {
    pub detail: Grid,
    pub ring: Grid,
    pub off: f64,
    pub step: f64,
    pub coast: Option<Coast>,
    pub grade: Option<Grade>,
    no_fine: NoFine,
    pub sculpt: Option<Sculpt>,
    pub bed: Option<BedRef>,
    /// the mesh corners' bare heights, direct-mapped (MeshGround's table)
    nk: Vec<Cell<u32>>,
    nv: Vec<Cell<f64>>,
}

impl Terrain {
    pub fn new(detail: Grid, ring: Grid, off: f64, step: f64) -> Terrain {
        Terrain { detail, ring, off, step, coast: None, grade: None, no_fine: NoFine::new(None), sculpt: None, bed: None,
            nk: vec![Cell::new(EMPTY); CORNERS], nv: vec![Cell::new(0.0); CORNERS] }
    }

    pub fn set_grade(&mut self, mut g: Grade) {
        g.index();
        self.no_fine = NoFine::new(Some(&g));
        self.grade = Some(g);
    }

    /// the heightmaps changed: nothing made from them is kept
    pub fn forget(&mut self) {
        for k in &self.nk { k.set(EMPTY); }
        if let Some(s) = &mut self.sculpt { s.forget_chords(); }
    }

    /// the heightmaps alone
    #[inline]
    pub fn base_at(&self, x: f64, y: f64) -> f64 {
        let d = &self.detail;
        let edge = mn(mn(x - d.x0, d.x1 - x), mn(y - d.y0, d.y1 - y));
        if edge <= 0.0 { return self.ring.bicubic(self.off, self.step, x, y); }
        let hd = d.bicubic(self.off, self.step, x, y);
        if edge >= EDGE_FADE { return hd; }
        let t = edge / EDGE_FADE;
        let k = t * t * (3.0 - 2.0 * t);
        self.ring.bicubic(self.off, self.step, x, y) * (1.0 - k) + hd * k
    }

    /// the heightmaps and the coast model
    #[inline]
    pub fn bare_at(&self, x: f64, y: f64) -> f64 {
        let b = self.base_at(x, y);
        match &self.coast { Some(c) => c.height(b, x, y), None => b }
    }

    #[inline]
    fn bedded(&self, x: f64, y: f64) -> f64 {
        let h = self.bare_at(x, y);
        h + match &self.bed { Some(b) => b.borrow().height(x, y), None => 0.0 }
    }

    #[inline]
    pub fn unsculpted_at(&self, x: f64, y: f64) -> f64 {
        let h = self.bedded(x, y);
        match &self.grade { Some(g) => h + g.at(x, y, false), None => h }
    }

    #[inline]
    pub fn height_at(&self, x: f64, y: f64) -> f64 {
        let h = self.unsculpted_at(x, y);
        match &self.sculpt { Some(s) => h + s.at(x, y), None => h }
    }

    pub fn natural_at(&self, x: f64, y: f64) -> f64 {
        let h = self.bedded(x, y);
        match &self.sculpt { Some(s) => h + s.at(x, y), None => h }
    }

    pub fn high_at(&self, x: f64, y: f64) -> f64 {
        let h = self.natural_at(x, y);
        match &self.grade { Some(g) => h + g.at(x, y, true), None => h }
    }

    pub fn fine_off(&self, x: f64, y: f64) -> bool { self.no_fine.has(x, y) }

    /// a sculpted block's chords (TerrainSampler.curveOver), made once
    pub fn chords<'a>(&self, s: &'a Sculpt, ci: i32, cj: i32) -> &'a [f32] {
        let cell = &s.curve[(ci * s.gy + cj) as usize];
        // (one thread, and making them reads the heightmaps only: nothing else holds the cell meanwhile, and once made
        // they stay until forget_chords, which takes the field whole)
        unsafe {
            if (*cell.get()).is_none() { *cell.get() = Some(self.curve_over(s, ci, cj)); }
            (*cell.get()).as_deref().unwrap()
        }
    }

    #[cold]
    fn curve_over(&self, s: &Sculpt, ci: i32, cj: i32) -> Box<[f32]> {
        const P: usize = SCULPT_P;
        let c = s.chunk / SCULPT_N as f64;
        let (x0, y0) = (s.x0 + ci as f64 * s.chunk, s.y0 + cj as f64 * s.chunk);
        let mut out = vec![0f32; P * P].into_boxed_slice();
        for j in 0..P {
            for i in 0..P { out[j * P + i] = self.bare_at(x0 + i as f64 * c, y0 + j as f64 * c) as f32; }
        }
        for j in (1..P).step_by(2) {
            for i in 0..P {
                let (o, k) = (j * P + i, i & 1);
                out[o] = (out[o] as f64 - 0.5 * (out[o - P - k] as f64 + out[o + P + k] as f64)) as f32;
            }
        }
        for j in (0..P).step_by(2) {
            for i in (1..P).step_by(2) {
                let o = j * P + i;
                out[o] = (out[o] as f64 - 0.5 * (out[o - 1] as f64 + out[o + 1] as f64)) as f32;
            }
        }
        for j in (0..P).step_by(2) {
            for i in (0..P).step_by(2) { out[j * P + i] = 0.0; }
        }
        out
    }

    /// the sculpting as the finest level draws it (SculptField.drawnAt)
    #[inline]
    fn sculpt_drawn(&self, s: &Sculpt, x: f64, y: f64) -> f64 {
        let Some((ci, cj, t, fx, fy)) = s.find(x, y) else { return 0.0 };
        let (i, j) = (mn((SCULPT_N - 1) as f64, fx.floor()), mn((SCULPT_N - 1) as f64, fy.floor()));
        let (tx, ty) = (fx - i, fy - j);
        let c = self.chords(s, ci, cj);
        let o = j as usize * SCULPT_P + i as usize;
        let p = |o: usize| drawn_sculpt(t[o] as f64, c[o] as f64);
        let (sw, ne) = (p(o), p(o + SCULPT_P + 1));
        if ty <= tx {
            let se = p(o + 1);
            return sw + (se - sw) * tx + (ne - se) * ty;
        }
        let nw = p(o + SCULPT_P);
        sw + (nw - sw) * ty + (ne - nw) * tx
    }

    /// the heightmaps and the coast at the mesh's corner (MeshGround.bare)
    #[inline]
    pub fn bare(&self, i: i32, j: i32) -> f64 {
        let k = (i.wrapping_add(32768) as u32) << 16 | j.wrapping_add(32768) as u32;
        let s = ((i & 127) | (j & 127) << 7) as usize;
        if self.nk[s].get() == k { return self.nv[s].get(); }
        self.bare_new(i, j, k, s)
    }

    #[inline(never)]
    fn bare_new(&self, i: i32, j: i32, k: u32, s: usize) -> f64 {
        let v = self.bare_at(self.detail.x0 + i as f64 * MESH_STEP, self.detail.y1 - j as f64 * MESH_STEP);
        self.nk[s].set(k);
        self.nv[s].set(v);
        v
    }

    /// MeshGround.corner
    #[inline]
    pub fn corner(&self, bed: Option<&Bed>, i: i32, j: i32, sculpted: bool) -> f64 {
        let mut v = self.bare(i, j);
        if let Some(b) = bed { v += b.corner(i, j); }
        match &self.sculpt {
            Some(s) if sculpted => v + s.at(self.detail.x0 + i as f64 * MESH_STEP, self.detail.y1 - j as f64 * MESH_STEP),
            _ => v,
        }
    }

    #[inline]
    fn mesh_at(&self, bed: Option<&Bed>, x: f64, y: f64, sculpted: bool) -> f64 {
        tri(self.detail.x0, self.detail.y1, x, y, |i, j| self.corner(bed, i, j, sculpted))
    }

    /// MeshGround.flatAt
    #[inline]
    pub fn flat_at(&self, bed: Option<&Bed>, x: f64, y: f64, sculpted: bool) -> f64 {
        match &self.sculpt {
            Some(s) if sculpted => {
                if self.no_fine.has(x, y) { self.mesh_at(bed, x, y, true) } else { self.mesh_at(bed, x, y, false) + self.sculpt_drawn(s, x, y) }
            }
            _ => self.mesh_at(bed, x, y, false),
        }
    }

    /// MeshGround.at: the ground as drawn
    #[inline]
    pub fn drawn(&self, bed: Option<&Bed>, x: f64, y: f64, high: bool) -> f64 {
        let h = self.flat_at(bed, x, y, true);
        match &self.grade { Some(g) => h + g.at(x, y, high), None => h }
    }

    /// MeshGround.roadAt: what a road lies on where the ground is sculpted
    #[inline]
    pub fn road(&self, bed: Option<&Bed>, x: f64, y: f64, high: bool) -> f64 {
        let s = match &self.sculpt { Some(s) => self.sculpt_drawn(s, x, y), None => 0.0 };
        self.drawn(bed, x, y, high) + mn(ROAD_CLEAR, s.abs() * ROAD_CLEAR_RATE)
    }
}
