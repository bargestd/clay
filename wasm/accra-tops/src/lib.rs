//! Surface tops for Accra Flight (wasm; Quality.nearTops): the highest flat surface in each 8 m cell of a generation
//! result (roofs, roof decks, parapet caps, bridge and flyover decks, landmarks' floors), so the page's near plane
//! follows the height above whatever is under the camera, not the terrain alone (src/gen/tops.ts is the glue, used by
//! src/workers/gen.worker.ts and src/workers/structures.worker.ts; the page reads the grids in src/render/surfaceTops.ts).
//!
//! A triangle counts when it faces up or down within 70° of level, and marks every cell of its box with its highest
//! corner. Cells whose top stands no more than GROUND_KEEP over the lowest terrain round them (a 32 m lattice, sampled
//! by the caller between `marked` and `finish`) are emptied, and the grid is cropped to the cells left.
//!
//! One kernel a worker, one grid at a time: `begin`, then any number of `mesh*` / `faces` calls (each reads what the
//! caller wrote into the staging buffers), then `marked`, the lattice's heights, `finish`. Every buffer is kept and
//! reused, so once they have grown to the busiest chunk nothing is allocated. The arithmetic is f64 on the f32 inputs
//! and the tops are stored as f32, as the TypeScript it replaced did, so the result is the same byte for byte.
//!
//! And the solid upright walls of a landmark, which hide what stands behind them (uprights.rs, Quality.lifeCull): the same
//! meshes, staged the same way.

use wasm_bindgen::prelude::*;

pub mod uprights;

/// cell size (m); src/gen/tops.ts TOPS_CELL
const CELL: f64 = 8.0;
/// a top this far over the lowest terrain round it or less is the ground's (m)
const GROUND_KEEP: f64 = 1.5;
/// the terrain is sampled every LATTICE cells (32 m)
const LATTICE: i64 = 4;
/// a triangle counts as a floor or roof when its normal's vertical part is at least this much of it (cos 70°)
const FLAT: f64 = 0.34;
/// how far beyond its chunk's square a result's surfaces are kept (an authored building reaches 190 m at most)
const REACH: f64 = 200.0;

#[wasm_bindgen]
pub struct Tops {
    x0: f64,
    y0: f64,
    nx: i64,
    ny: i64,
    /// per cell, the highest flat surface marked (three's y, m), -inf where none
    top: Vec<f32>,
    any: bool,
    /// staging, written by the caller through `pos_ptr` / `idx_ptr` / `corner_ptr`
    pos: Vec<f32>,
    idx: Vec<u32>,
    idx16: Vec<u16>,
    corner: Vec<f32>,
    /// per lattice corner, 1 where a square beside it holds a marked cell (only those are sampled)
    need: Vec<u8>,
    /// the marked cells' box and the lattice over it, from `marked`
    i0: i64,
    j0: i64,
    i1: i64,
    j1: i64,
    lx: i64,
    ly: i64,
    low: Vec<f32>,
    /// the result, from `finish`
    out: Vec<u8>,
    ox0: f64,
    oy0: f64,
    onx: u32,
    ony: u32,
    base: f64,
    /// the walls that can hide a vehicle, and the colours staged for them
    up: uprights::Uprights,
    col: Vec<u8>,
}

#[wasm_bindgen]
impl Tops {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Tops {
        Tops {
            x0: 0.0, y0: 0.0, nx: 0, ny: 0, top: Vec::new(), any: false,
            pos: Vec::new(), idx: Vec::new(), idx16: Vec::new(), corner: Vec::new(), need: Vec::new(),
            i0: 0, j0: 0, i1: -1, j1: -1, lx: 0, ly: 0, low: Vec::new(),
            out: Vec::new(), ox0: 0.0, oy0: 0.0, onx: 0, ony: 0, base: 0.0, up: Default::default(), col: Vec::new(),
        }
    }

    /// a new grid over the chunk's square (world x east, y north, m) and REACH round it
    pub fn begin(&mut self, cx0: f64, cy0: f64, cx1: f64, cy1: f64) {
        self.x0 = ((cx0 - REACH) / CELL).floor() * CELL;
        self.y0 = ((cy0 - REACH) / CELL).floor() * CELL;
        self.nx = ((cx1 + REACH - self.x0) / CELL).ceil() as i64;
        self.ny = ((cy1 + REACH - self.y0) / CELL).ceil() as i64;
        self.top.clear();
        self.top.resize((self.nx * self.ny) as usize, f32::NEG_INFINITY);
        self.any = false;
    }

    /// room for n floats of positions; the caller writes them at the pointer returned (a view made after this call)
    pub fn pos_ptr(&mut self, n: usize) -> *mut f32 {
        if self.pos.len() < n { self.pos.resize(n, 0.0); }
        self.pos.as_mut_ptr()
    }

    /// room for n indices
    pub fn idx_ptr(&mut self, n: usize) -> *mut u32 {
        if self.idx.len() < n { self.idx.resize(n, 0); }
        self.idx.as_mut_ptr()
    }

    /// room for n 16-bit indices (a mesh whose indices are a Uint16Array, staged without widening)
    pub fn idx16_ptr(&mut self, n: usize) -> *mut u16 {
        if self.idx16.len() < n { self.idx16.resize(n, 0); }
        self.idx16.as_mut_ptr()
    }

    /// an indexed mesh: n_pos floats of positions (three's axes, about (ox, 0, oz)) and n_idx indices, as staged
    pub fn mesh(&mut self, n_pos: usize, n_idx: usize, ox: f64, oz: f64) {
        let g = Grid { x0: self.x0, y0: self.y0, nx: self.nx, ny: self.ny };
        self.any |= indexed(&g, &mut self.top, &self.pos[..n_pos], &self.idx[..n_idx], ox, oz);
    }

    /// the same with the 16-bit indices staged through `idx16_ptr`
    pub fn mesh16(&mut self, n_pos: usize, n_idx: usize, ox: f64, oz: f64) {
        let g = Grid { x0: self.x0, y0: self.y0, nx: self.nx, ny: self.ny };
        self.any |= indexed(&g, &mut self.top, &self.pos[..n_pos], &self.idx16[..n_idx], ox, oz);
    }

    /// listed triangles: n_pos floats, nine a triangle
    pub fn listed(&mut self, n_pos: usize, ox: f64, oz: f64) {
        let pos = &self.pos[..n_pos];
        let g = Grid { x0: self.x0, y0: self.y0, nx: self.nx, ny: self.ny };
        let top = &mut self.top[..];
        let mut any = false;
        for p in pos.chunks_exact(9) {
            any |= g.tri(top,
                p[0] as f64 + ox, p[1] as f64, p[2] as f64 + oz,
                p[3] as f64 + ox, p[4] as f64, p[5] as f64 + oz,
                p[6] as f64 + ox, p[7] as f64, p[8] as f64 + oz);
        }
        self.any |= any;
    }

    /// an indexed mesh in an object's own axes, turned about the vertical (cosine c, sine s of three's rotation.y)
    /// and standing at (ox, oy, oz) in three's axes
    pub fn turned(&mut self, n_pos: usize, n_idx: usize, ox: f64, oy: f64, oz: f64, c: f64, s: f64) {
        let pos = &self.pos[..n_pos];
        let idx = &self.idx[..n_idx];
        let g = Grid { x0: self.x0, y0: self.y0, nx: self.nx, ny: self.ny };
        let top = &mut self.top[..];
        let mut any = false;
        let at = |k: usize| -> (f64, f64, f64) {
            let (x, y, z) = (pos[k] as f64, pos[k + 1] as f64, pos[k + 2] as f64);
            (ox + x * c + z * s, y + oy, oz - x * s + z * c)
        };
        for t in idx.chunks_exact(3) {
            let (a, b, d) = (t[0] as usize * 3, t[1] as usize * 3, t[2] as usize * 3);
            if a + 2 >= n_pos || b + 2 >= n_pos || d + 2 >= n_pos { continue; }
            let (ax, ay, az) = at(a);
            let (bx, by, bz) = at(b);
            let (dx, dy, dz) = at(d);
            any |= g.tri(top, ax, ay, az, bx, by, bz, dx, dy, dz);
        }
        self.any |= any;
    }

    /// face records (src/gen/hero/out.ts HeroFaces), staged as the corners a, b, c, d one after the other (count * 3
    /// floats each), about (ox, 0, oz): the triangles a, b, c and a, c, d
    pub fn faces(&mut self, count: usize, ox: f64, oz: f64) {
        let n = count * 3;
        let pos = &self.pos[..n * 4];
        let (a, rest) = pos.split_at(n);
        let (b, rest) = rest.split_at(n);
        let (c, d) = rest.split_at(n);
        let g = Grid { x0: self.x0, y0: self.y0, nx: self.nx, ny: self.ny };
        let top = &mut self.top[..];
        let mut any = false;
        for (((a, b), c), d) in a.chunks_exact(3).zip(b.chunks_exact(3)).zip(c.chunks_exact(3)).zip(d.chunks_exact(3)) {
            let (ax, ay, az) = (a[0] as f64 + ox, a[1] as f64, a[2] as f64 + oz);
            let (cx, cy, cz) = (c[0] as f64 + ox, c[1] as f64, c[2] as f64 + oz);
            any |= g.tri(top, ax, ay, az, b[0] as f64 + ox, b[1] as f64, b[2] as f64 + oz, cx, cy, cz);
            any |= g.tri(top, ax, ay, az, cx, cy, cz, d[0] as f64 + ox, d[1] as f64, d[2] as f64 + oz);
        }
        self.any |= any;
    }

    /// the box of the cells marked and the lattice over it: the number of lattice corners whose terrain the caller
    /// is to write through `corner_ptr` (corner (a, b) at x = corner_x0 + a * 32, y = corner_y0 + b * 32, row by row),
    /// 0 when nothing was marked
    pub fn marked(&mut self) -> u32 {
        if !self.any { return 0; }
        let (nx, ny) = (self.nx, self.ny);
        let (mut i0, mut i1, mut j0, mut j1) = (nx, -1i64, ny, -1i64);
        for j in 0..ny {
            let row = &self.top[(j * nx) as usize..((j + 1) * nx) as usize];
            // the first and last marked cell of the row
            let Some(f) = row.iter().position(|v| *v != f32::NEG_INFINITY) else { continue };
            let l = row.iter().rposition(|v| *v != f32::NEG_INFINITY).unwrap_or(f);
            i0 = i0.min(f as i64);
            i1 = i1.max(l as i64);
            if j < j0 { j0 = j; }
            j1 = j;
        }
        if i1 < 0 { return 0; }
        self.i0 = i0; self.i1 = i1; self.j0 = j0; self.j1 = j1;
        self.lx = (i1 - i0) / LATTICE + 2;
        self.ly = (j1 - j0) / LATTICE + 2;
        let (lx, n) = (self.lx as usize, (self.lx * self.ly) as usize);
        if self.corner.len() < n { self.corner.resize(n, 0.0); }
        self.need.clear();
        self.need.resize(n, 0);
        // the corners of the lattice squares holding a marked cell: the only ones finish reads
        for j in j0..=j1 {
            let b = ((j - j0) / LATTICE) as usize;
            let row = &self.top[(j * nx + i0) as usize..=(j * nx + i1) as usize];
            let mut last = usize::MAX;
            for (i, v) in row.iter().enumerate() {
                if *v == f32::NEG_INFINITY { continue; }
                let a = i / LATTICE as usize;
                if a == last { continue; }
                last = a;
                let k = b * lx + a;
                self.need[k] = 1; self.need[k + 1] = 1; self.need[k + lx] = 1; self.need[k + lx + 1] = 1;
            }
        }
        n as u32
    }

    pub fn need_ptr(&self) -> *const u8 { self.need.as_ptr() }

    pub fn corner_ptr(&mut self) -> *mut f32 { self.corner.as_mut_ptr() }
    pub fn corner_x0(&self) -> f64 { self.x0 + self.i0 as f64 * CELL }
    pub fn corner_y0(&self) -> f64 { self.y0 + self.j0 as f64 * CELL }
    pub fn corner_nx(&self) -> u32 { self.lx as u32 }
    pub fn corner_ny(&self) -> u32 { self.ly as u32 }

    /// with the lattice's terrain written (each at least 0): empties the cells at the ground's height and crops; the
    /// result's length in bytes (0 when no cell is left), read through out_ptr and the out_* numbers
    pub fn finish(&mut self) -> u32 {
        let (lx, ly) = (self.lx, self.ly);
        self.low.clear();
        for b in 0..ly - 1 {
            for a in 0..lx - 1 {
                let k = (b * lx + a) as usize;
                let c = &self.corner;
                self.low.push(c[k].min(c[k + 1]).min(c[k + lx as usize]).min(c[k + lx as usize + 1]));
            }
        }
        let nx = self.nx;
        let (mut lo, mut ki0, mut ki1, mut kj0, mut kj1) = (f64::INFINITY, nx, -1i64, self.ny, -1i64);
        for j in self.j0..=self.j1 {
            let lrow = ((j - self.j0) / LATTICE) * (lx - 1);
            for i in self.i0..=self.i1 {
                let k = (j * nx + i) as usize;
                let t = self.top[k];
                if t == f32::NEG_INFINITY { continue; }
                let ground = self.low[(lrow + (i - self.i0) / LATTICE) as usize] as f64;
                if t as f64 <= ground + GROUND_KEEP { self.top[k] = f32::NEG_INFINITY; continue; }
                if (t as f64) < lo { lo = t as f64; }
                if i < ki0 { ki0 = i; }
                if i > ki1 { ki1 = i; }
                if j < kj0 { kj0 = j; }
                if j > kj1 { kj1 = j; }
            }
        }
        self.out.clear();
        if ki1 < 0 { return 0; }
        let base = lo.floor() - 1.0;
        let (cx, cy) = (ki1 - ki0 + 1, kj1 - kj0 + 1);
        self.out.resize((cx * cy) as usize, 0);
        for j in 0..cy {
            let row = &self.top[((j + kj0) * nx + ki0) as usize..((j + kj0) * nx + ki0 + cx) as usize];
            let dst = &mut self.out[(j * cx) as usize..((j + 1) * cx) as usize];
            for (o, v) in dst.iter_mut().zip(row) {
                if *v != f32::NEG_INFINITY { *o = (*v as f64 - base).ceil().min(255.0) as u8; }
            }
        }
        self.ox0 = self.x0 + ki0 as f64 * CELL;
        self.oy0 = self.y0 + kj0 as f64 * CELL;
        self.onx = cx as u32;
        self.ony = cy as u32;
        self.base = base;
        self.out.len() as u32
    }

    pub fn out_ptr(&self) -> *const u8 { self.out.as_ptr() }
    pub fn out_x0(&self) -> f64 { self.ox0 }
    pub fn out_y0(&self) -> f64 { self.oy0 }
    pub fn out_nx(&self) -> u32 { self.onx }
    pub fn out_ny(&self) -> u32 { self.ony }
    pub fn out_base(&self) -> f64 { self.base }

    /// room for n bytes of colours, four a corner: the fourth is the finish (src/render/heroMaterial.ts)
    pub fn col_ptr(&mut self, n: usize) -> *mut u8 {
        if self.col.len() < n { self.col.resize(n, 0); }
        self.col.as_mut_ptr()
    }

    /// The solid upright walls among listed triangles (n_pos floats, nine a triangle, in world axes, and their colours, as
    /// staged) drawn from both sides: how many (uprights.rs WALL numbers each at `walls_ptr`)
    pub fn walls(&mut self, n_pos: usize) -> usize {
        let (pos, col) = (&self.pos[..n_pos], &self.col[..n_pos / 3 * 4]);
        if n_pos < 9 { return 0; }
        let u = &mut self.up;
        u.begin(pos[0] as f64, -pos[2] as f64);
        u.two = true;
        for (p, c) in pos.as_chunks::<9>().0.iter().zip(col.as_chunks::<12>().0) {
            if uprights::holed(c[3]) { continue; }
            let p = p.map(f64::from);
            u.tri(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8]);
        }
        u.finish()
    }

    /// The same among an indexed mesh's triangles (in world axes, about (x, z)), each seen from its own side alone: a chunk's compound walls. None under a metre
    /// wide is told: their piers' faces are two thirds of them and hide next to nothing
    pub fn walls_of(&mut self, n_pos: usize, n_idx: usize, x: f64, z: f64) -> usize {
        let (pos, idx) = (&self.pos[..n_pos], &self.idx[..n_idx]);
        if n_pos < 9 { return 0; }
        let u = &mut self.up;
        u.begin(x, -z);
        u.wide = 1.0;
        let at = |i: u32| { let p = &pos[i as usize * 3..i as usize * 3 + 3]; [p[0] as f64, p[1] as f64, p[2] as f64] };
        for t in idx.as_chunks::<3>().0 {
            let (a, b, c) = (at(t[0]), at(t[1]), at(t[2]));
            u.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        }
        u.finish()
    }

    /// the staged corners put where they stand: by three's own sixteen numbers, in place (before `walls_of`)
    pub fn stand(&mut self, n_pos: usize, m: &[f32]) {
        for p in self.pos[..n_pos].as_chunks_mut::<3>().0 {
            let [x, y, z] = *p;
            *p = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
        }
    }
    pub fn walls_ptr(&self) -> *const f32 { self.up.out.as_ptr() }
}

impl Default for Tops {
    fn default() -> Self { Self::new() }
}

/// the grid's frame, copied out of the kernel so the loops borrow `top` alone
#[derive(Clone, Copy)]
struct Grid { x0: f64, y0: f64, nx: i64, ny: i64 }

impl Grid {
    /// one triangle in three's axes (x east, y up, z south), world metres; true when it marked a cell
    #[inline(always)]
    #[allow(clippy::too_many_arguments)]
    fn tri(&self, top: &mut [f32], ax: f64, ay: f64, az: f64, bx: f64, by: f64, bz: f64, cx: f64, cy: f64, cz: f64) -> bool {
        let (ux, uy, uz, vx, vy, vz) = (bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az);
        let (nx, ny, nz) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        let n2 = nx * nx + ny * ny + nz * nz;
        if n2 == 0.0 || ny * ny < FLAT * FLAT * n2 { return false; }
        let t = ay.max(by).max(cy) as f32;
        // (north is -z)
        let mut i0 = ((ax.min(bx).min(cx) - self.x0) / CELL).floor() as i64;
        let mut i1 = ((ax.max(bx).max(cx) - self.x0) / CELL).floor() as i64;
        let mut j0 = ((-az.max(bz).max(cz) - self.y0) / CELL).floor() as i64;
        let mut j1 = ((-az.min(bz).min(cz) - self.y0) / CELL).floor() as i64;
        if i1 < 0 || j1 < 0 || i0 >= self.nx || j0 >= self.ny { return false; }
        i0 = i0.max(0);
        j0 = j0.max(0);
        i1 = i1.min(self.nx - 1);
        j1 = j1.min(self.ny - 1);
        for j in j0..=j1 {
            let row = &mut top[(j * self.nx + i0) as usize..=(j * self.nx + i1) as usize];
            for v in row { if *v < t { *v = t; } }
        }
        true
    }
}

/// an index of a staged mesh, 16 or 32 bits
trait Index: Copy { fn at(self) -> usize; }
impl Index for u32 { #[inline(always)] fn at(self) -> usize { self as usize } }
impl Index for u16 { #[inline(always)] fn at(self) -> usize { self as usize } }

/// an indexed mesh's triangles into the grid; true when one marked a cell
fn indexed<I: Index>(g: &Grid, top: &mut [f32], pos: &[f32], idx: &[I], ox: f64, oz: f64) -> bool {
    let n_pos = pos.len();
    let mut any = false;
    for t in idx.chunks_exact(3) {
        let (a, b, c) = (t[0].at() * 3, t[1].at() * 3, t[2].at() * 3);
        if a + 2 >= n_pos || b + 2 >= n_pos || c + 2 >= n_pos { continue; }
        any |= g.tri(top,
            pos[a] as f64 + ox, pos[a + 1] as f64, pos[a + 2] as f64 + oz,
            pos[b] as f64 + ox, pos[b + 1] as f64, pos[b + 2] as f64 + oz,
            pos[c] as f64 + ox, pos[c + 1] as f64, pos[c + 2] as f64 + oz);
    }
    any
}
