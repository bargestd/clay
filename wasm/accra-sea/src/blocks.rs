//! gpuocean's surface grid in blocks, and the blocks in view (src/render/gpuocean/host.ts gridBlocks and its loop, in
//! TypeScript until 23 Dec 2026): the grid follows the camera, wider and wider cells away from it; only the blocks the
//! view reaches, and for the inland water only those over some water, are drawn, in runs of the index buffer.
use crate::js::hypot;

/// blocks along each side
pub const BLOCKS: usize = 16;
/// the growth of the cells past the even part: WARP_GROWTH in vendor/shaders/ocean.wgsl warpVertex
const WARP_GROWTH: f64 = 1.12;
/// how the even part is drawn in about an eye near the water: DRAWN_IN there too
const DRAWN_IN: f64 = 2.4;
/// room for the waves' sideways shift, m
const PAD: f64 = 4.0;

/// where there is any water at all: the inland water's coarse grid, counted from its north-west corner
pub struct Cells {
    w: usize,
    h: usize,
    cell: f64,
    x0: f64,
    y1: f64,
    sum: Vec<u32>,
}

impl Cells {
    pub fn new(look: &[u8], w: usize, h: usize, cell: f64, x0: f64, y1: f64) -> Self {
        let mut sum = vec![0u32; (w + 1) * (h + 1)];
        for j in 0..h {
            let mut row = 0;
            for i in 0..w {
                row += (look[j * w + i] != 0) as u32;
                sum[(j + 1) * (w + 1) + i + 1] = sum[j * (w + 1) + i + 1] + row;
            }
        }
        Cells { w, h, cell, x0, y1, sum }
    }
    /// whether any cell of a rectangle of the world (x, z) has water
    fn any(&self, x0: f64, z0: f64, x1: f64, z1: f64) -> bool {
        let col = |x: f64| ((x - self.x0) / self.cell).floor().clamp(0.0, self.w as f64) as usize;
        let row = |z: f64| ((self.y1 + z) / self.cell).floor().clamp(0.0, self.h as f64) as usize;
        let (ia, ib) = (col(x0), (col(x1) + 1).min(self.w));
        let (ja, jb) = (row(z0), (row(z1) + 1).min(self.h));
        let at = |j: usize, i: usize| self.sum[j * (self.w + 1) + i] as i64;
        at(jb, ib) - at(ja, ib) - at(jb, ia) + at(ja, ia) > 0
    }
}

pub struct Blocks {
    n: usize,
    /// a block's first index and how many
    first: Vec<u32>,
    count: Vec<u32>,
    /// its reach round the grid's middle: min x, min z, max x, max z; and with the grid drawn in
    bb: Vec<[f32; 4]>,
    low: Vec<[f32; 4]>,
    pub cells: Option<Cells>,
    /// this frame's: first index, index count, a run
    pub runs: Vec<u32>,
}

impl Blocks {
    pub fn new(n: usize, cell: f64, linear_cells: f64) -> Self {
        let (size, half, linear) = (n.div_ceil(BLOCKS), n as f64 / 2.0, linear_cells * cell);
        let warp = |ix: usize, iz: usize, drawn: bool| {
            let (px, pz) = ((ix as f64 - half) * cell, (iz as f64 - half) * cell);
            let r = hypot(px, pz);
            if r <= linear {
                let k = if drawn { (r / linear).max(1e-4).powf(DRAWN_IN - 1.0) } else { 1.0 };
                return (px * k, pz * k);
            }
            let g = WARP_GROWTH.powf(((r - linear) / cell).min(110.0));
            let rw = linear + (cell * (g - 1.0)) / (WARP_GROWTH - 1.0);
            ((px * rw) / r, (pz * rw) / r)
        };
        let mut b = Blocks { n, first: Vec::with_capacity(BLOCKS * BLOCKS), count: Vec::with_capacity(BLOCKS * BLOCKS), bb: Vec::with_capacity(BLOCKS * BLOCKS), low: Vec::with_capacity(BLOCKS * BLOCKS), cells: None,
            runs: Vec::with_capacity(BLOCKS * BLOCKS * 2) };
        let mut t = 0u32;
        for bz in 0..BLOCKS {
            for bx in 0..BLOCKS {
                let (x0, z0) = (bx * size, bz * size);
                let (x1, z1) = ((x0 + size).min(n), (z0 + size).min(n));
                // (the warp is monotone along a ray from the middle: a block's outline bounds it)
                let reach = |drawn: bool| {
                    let mut q = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
                    let mut take = |x: usize, z: usize| {
                        let (a, c) = warp(x, z, drawn);
                        q = [q[0].min(a), q[1].min(c), q[2].max(a), q[3].max(c)];
                    };
                    if x0 <= x1 && z0 <= z1 {
                        for x in x0..=x1 { take(x, z0); take(x, z1); }
                        for z in z0..=z1 { take(x0, z); take(x1, z); }
                    }
                    q.map(|v| v as f32)
                };
                let c = (x1.saturating_sub(x0) * z1.saturating_sub(z0) * 6) as u32;
                b.first.push(t);
                b.count.push(c);
                b.bb.push(reach(false));
                b.low.push(reach(true));
                t += c;
            }
        }
        b
    }

    /// a row of blocks' triangles, in the order the index buffer has them
    pub fn indices(&self, bz: usize) -> Vec<u32> {
        let (n, size) = (self.n, self.n.div_ceil(BLOCKS));
        let (z0, z1) = (bz * size, (bz * size + size).min(n));
        let mut out = Vec::with_capacity(z1.saturating_sub(z0) * n * 6);
        for bx in 0..BLOCKS {
            for z in z0..z1 {
                for x in bx * size..(bx * size + size).min(n) {
                    let a = (z * (n + 1) + x) as u32;
                    let c = a + n as u32 + 1;
                    out.extend_from_slice(&[a, c, a + 1, a + 1, c, c + 1]);
                }
            }
        }
        out
    }

    /// the blocks in the view of `m` (world to clip, three's, column by column), the grid's middle at (cx, cz), the water
    /// between `y0` and `y1`: how many, their runs in `runs`. `low`: with the grid drawn in
    pub fn cull(&mut self, m: &[f64], cx: f64, cz: f64, y0: f64, y1: f64, low: bool) -> usize {
        // the six planes as three's Frustum has them: right, left, bottom, top, far, near
        let side = |r: usize, s: f64| [m[3] + s * m[r], m[7] + s * m[4 + r], m[11] + s * m[8 + r], m[15] + s * m[12 + r]];
        let planes = [side(0, -1.0), side(0, 1.0), side(1, 1.0), side(1, -1.0), side(2, -1.0), side(2, 1.0)].map(|p| {
            let inv = 1.0 / (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt();
            p.map(|v| v * inv)
        });
        self.runs.clear();
        let mut seen = 0;
        for (k, bb) in (if low { &self.low } else { &self.bb }).iter().enumerate() {
            let (x0, z0) = (cx + bb[0] as f64 - PAD, cz + bb[1] as f64 - PAD);
            let (x1, z1) = (cx + bb[2] as f64 + PAD, cz + bb[3] as f64 + PAD);
            let out = planes.iter().any(|p| {
                let x = if p[0] > 0.0 { x1 } else { x0 };
                let y = if p[1] > 0.0 { y1 } else { y0 };
                let z = if p[2] > 0.0 { z1 } else { z0 };
                p[0] * x + p[1] * y + p[2] * z + p[3] < 0.0
            });
            if out || self.cells.as_ref().is_some_and(|c| !c.any(x0, z0, x1, z1)) { continue; }
            seen += 1;
            let (f, c, n) = (self.first[k], self.count[k], self.runs.len());
            if n > 0 && self.runs[n - 2] + self.runs[n - 1] == f { self.runs[n - 1] += c; } else { self.runs.extend_from_slice(&[f, c]); }
        }
        seen
    }
}
