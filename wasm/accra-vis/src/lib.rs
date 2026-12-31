//! Occlusion for Accra Flight (wasm, in its own worker: src/workers/vis.worker.ts; Quality.occlusion).
//!
//! The buildings near the camera, as walls from their ground to under their eaves (src/gen/occluders.ts), are
//! rasterised into a small depth buffer; the boxes of the city's drawn objects are tested against it, and those wholly
//! behind are reported, so the page leaves them out of the main view (they still cast shadows: src/render/mainCull.ts).
//!
//! Conservative throughout, so nothing that shows is ever left out:
//! - an occluder is inside its building (walls up to the lowest eaves any roof has, from the ground at its centre);
//! - a wall pixel is written only where the pixel's centre is covered, at the farthest depth the wall reaches inside
//!   that pixel;
//! - a box is hidden only when every texel of its screen rectangle, grown by a pixel on each side, holds something
//!   nearer than the box's nearest corner (a max-depth pyramid answers that in a few reads);
//! - a box that crosses the near plane, or lies outside the view, is not judged (three's own test has it).
//!
//! Depth is the clip-space w, the distance along the view axis, for walls and boxes alike.
//!
//! Cost per request: the buildings in range and in view (a sphere test each), their walls facing the camera, clipped
//! and drawn at the buffer's size (512 x 256 by default); then one pyramid and one rectangle test per box. Nothing is
//! allocated per request once the buffers have grown to the city's busiest moment.

use wasm_bindgen::prelude::*;

/// a wall vertex nearer than this (clip w, m) is clipped away
const NEAR: f32 = 0.05;
/// clipping against x and y is to this many times the view (keeps screen coordinates small and exact)
const GUARD: f32 = 4.0;
/// a box's rectangle is tested at the pyramid level where it is at most this many texels across (a coarser level
/// mixes in the sky beside the box and calls it seen; a finer one reads more texels: at most 17 x 17 a box)
const TEST_TEXELS: usize = 16;
/// buildings drawn smaller than this on screen (pixels) hide too little to draw
const MIN_PX: f32 = 1.5;

/// per building, from a chunk's records: where its vertices start, how many, its heights and bounding circle
struct Building {
    v: u32,
    n: u16,
    y0: f32,
    y1: f32,
    /// bounding circle in three's axes (x, z) and radius
    cx: f32,
    cz: f32,
    r: f32,
    /// one wall seen from both sides (a model's upright, not a building's ring)
    two: bool,
}

/// numbers to a model's upright wall (wasm/accra-tops uprights.rs WALL): its ends (east, north; its seen side on the right from the first to the second), bottom, top, 1 where it
/// is seen from both sides, and four the vehicles' own culling uses
const UPRIGHT: usize = 11;

struct Chunk {
    key: i32,
    /// the box of its buildings in three's x and z
    x0: f32,
    x1: f32,
    z0: f32,
    z1: f32,
    buildings: Vec<Building>,
    /// vertices in three's x and z (m, world), each building's run in order
    xz: Vec<f32>,
}

#[wasm_bindgen]
pub struct Vis {
    w: usize,
    h: usize,
    /// level 0 (the wall depths), then each pyramid level, in one buffer
    depth: Vec<f32>,
    /// how far an edge may move in each column, then in each row, at a metre's depth (pixels)
    share: Vec<f32>,
    /// one line of it as it was drawn, while its edges give way
    line: Vec<f32>,
    /// the buildings drawn for this answer (chunk, building), for the second go, and which walls of one face the eye
    drew: Vec<[u32; 2]>,
    faces: Vec<bool>,
    /// the strip at its sides that is drawn but judged by nothing
    inset: [usize; 2],
    level_off: Vec<usize>,
    level_w: Vec<usize>,
    level_h: Vec<usize>,
    chunks: Vec<Chunk>,
    /// six numbers a box (min x, y, z, max x, y, z; three's axes), NaN where the id is free
    boxes: Vec<f32>,
    /// per box: 1 when wholly hidden at the last request
    out: Vec<u8>,
    /// per box: 1 where what it is of casts the sun's shadow
    casts: Vec<u8>,
    /// per box: a bit for each of the sun's cascades a shadow of it may be seen in, at the last `shade`
    shaded: Vec<u8>,
    /// the last request's picture, as it was drawn (the wider view)
    m: [f32; 16],
    /// where its eye was, and how far it may turn before the answer is used (the sine)
    eye: [f32; 3],
    round: f32,
    /// the lowest ground round each square of a grid (m), its corner (three's x and z), a square's side and how many each way
    low: Vec<f32>,
    low_at: [f32; 3],
    low_n: [usize; 2],
    walls: u32,
    drawn_buildings: u32,
    hidden: u32,
}

/// a shadow ends this far under the lowest ground known about there (m)
const BELOW: f32 = 6.0;
/// and where none is known: under everything
const DEEP: f32 = -60.0;
/// a sun lower than this (sine of its height) shades too far to follow
const LOW_SUN: f32 = 0.06;
/// a shadow is followed in no more pieces than this
const PIECES: usize = 24;

/// how much wider than the camera's view the walls are drawn at most, for its turning
const WIDEST: f32 = 1.8;

#[wasm_bindgen]
impl Vis {
    #[wasm_bindgen(constructor)]
    pub fn new(w: usize, h: usize) -> Vis {
        let (w, h) = (w.max(8), h.max(8));
        let (mut level_off, mut level_w, mut level_h) = (Vec::new(), Vec::new(), Vec::new());
        let (mut lw, mut lh, mut off) = (w, h, 0usize);
        loop {
            level_off.push(off);
            level_w.push(lw);
            level_h.push(lh);
            off += lw * lh;
            if lw == 1 && lh == 1 {
                break;
            }
            lw = (lw + 1) / 2;
            lh = (lh + 1) / 2;
        }
        Vis {
            w,
            h,
            depth: vec![f32::INFINITY; off],
            share: Vec::with_capacity(w + h),
            line: Vec::with_capacity(w.max(h)),
            drew: Vec::new(),
            faces: Vec::new(),
            inset: [0, 0],
            level_off,
            level_w,
            level_h,
            chunks: Vec::new(),
            boxes: Vec::new(),
            out: Vec::new(),
            casts: Vec::new(),
            shaded: Vec::new(),
            m: [0.0; 16],
            eye: [0.0; 3],
            round: 0.0,
            low: Vec::new(),
            low_at: [0.0, 0.0, 1.0],
            low_n: [0, 0],
            walls: 0,
            drawn_buildings: 0,
            hidden: 0,
        }
    }

    /// A building chunk's occluders (src/gen/occluders.ts): per building n, y0, y1 (dm), then n vertices (dm from the
    /// chunk centre, x east, y north), counter-clockwise. `ox`, `oy`: the chunk centre (m; x east, y north).
    pub fn add_chunk(&mut self, key: i32, ox: f32, oy: f32, data: &[i16]) {
        self.remove_chunk(key);
        let mut c = Chunk {
            key,
            x0: f32::INFINITY,
            x1: f32::NEG_INFINITY,
            z0: f32::INFINITY,
            z1: f32::NEG_INFINITY,
            buildings: Vec::new(),
            xz: Vec::with_capacity(data.len()),
        };
        let mut i = 0usize;
        while i + 3 <= data.len() {
            let n = data[i] as usize;
            if n < 3 || i + 3 + 2 * n > data.len() {
                break;
            }
            let y0 = data[i + 1] as f32 * 0.1;
            let y1 = data[i + 2] as f32 * 0.1;
            let v = (c.xz.len() / 2) as u32;
            let (mut sx, mut sz) = (0.0f32, 0.0f32);
            for k in 0..n {
                let x = ox + data[i + 3 + 2 * k] as f32 * 0.1;
                let z = -(oy + data[i + 4 + 2 * k] as f32 * 0.1);
                c.xz.push(x);
                c.xz.push(z);
                sx += x;
                sz += z;
            }
            let (cx, cz) = (sx / n as f32, sz / n as f32);
            let mut r2 = 0.0f32;
            for k in 0..n {
                let dx = c.xz[(v as usize + k) * 2] - cx;
                let dz = c.xz[(v as usize + k) * 2 + 1] - cz;
                r2 = r2.max(dx * dx + dz * dz);
            }
            let r = r2.sqrt();
            c.x0 = c.x0.min(cx - r);
            c.x1 = c.x1.max(cx + r);
            c.z0 = c.z0.min(cz - r);
            c.z1 = c.z1.max(cz + r);
            c.buildings.push(Building { v, n: n as u16, y0, y1, cx, cz, r, two: false });
            i += 3 + 2 * n;
        }
        if !c.buildings.is_empty() {
            self.chunks.push(c);
        }
    }

    /// A hand-built model's solid upright walls (UPRIGHT numbers each, metres of the world), by a key of its own: each hides like a building of one wall.
    pub fn add_uprights(&mut self, key: i32, data: &[f32]) {
        self.remove_chunk(key);
        let mut c = Chunk { key, x0: f32::INFINITY, x1: f32::NEG_INFINITY, z0: f32::INFINITY, z1: f32::NEG_INFINITY, buildings: Vec::new(), xz: Vec::with_capacity(data.len() / UPRIGHT * 4) };
        for w in data.chunks_exact(UPRIGHT) {
            let (cx, cz, r) = ((w[0] + w[2]) * 0.5, -(w[1] + w[3]) * 0.5, (w[2] - w[0]).hypot(w[3] - w[1]) * 0.5);
            c.x0 = c.x0.min(cx - r);
            c.x1 = c.x1.max(cx + r);
            c.z0 = c.z0.min(cz - r);
            c.z1 = c.z1.max(cz + r);
            c.buildings.push(Building { v: (c.xz.len() / 2) as u32, n: 2, y0: w[4], y1: w[5], cx, cz, r, two: w[6] != 0.0 });
            c.xz.extend([w[0], -w[1], w[2], -w[3]]);
        }
        if !c.buildings.is_empty() {
            self.chunks.push(c);
        }
    }

    pub fn remove_chunk(&mut self, key: i32) {
        if let Some(i) = self.chunks.iter().position(|c| c.key == key) {
            self.chunks.swap_remove(i);
        }
    }

    /// Boxes to judge: `ids[k]` takes `boxes[6k .. 6k + 6]` (min x, y, z, max x, y, z in three's axes).
    /// `casts[k]`: 1 where what it is of casts the sun's shadow (none given: none does).
    pub fn set_boxes(&mut self, ids: &[u32], boxes: &[f32], casts: &[u8]) {
        for (k, &id) in ids.iter().enumerate() {
            let id = id as usize;
            if (id + 1) * 6 > self.boxes.len() {
                self.boxes.resize((id + 1) * 6, f32::NAN);
                self.out.resize(id + 1, 0);
                self.casts.resize(id + 1, 0);
            }
            self.boxes[id * 6..id * 6 + 6].copy_from_slice(&boxes[k * 6..k * 6 + 6]);
            self.casts[id] = casts.get(k).copied().unwrap_or(0);
        }
    }

    /// Ids no longer judged.
    pub fn free_boxes(&mut self, ids: &[u32]) {
        for &id in ids {
            let id = id as usize;
            if id * 6 < self.boxes.len() {
                self.boxes[id * 6] = f32::NAN;
                self.out[id] = 0;
            }
        }
    }

    /// One request: `vp` the camera's projection times view (16 numbers, column-major), the camera in three's axes,
    /// the occluders' range (m). `side`, `up`: how far along the ground and up or down the eye may be from there when the
    /// answer is used (m): the walls' edges are drawn in by as much as they can move against what is behind them. `turn`: how
    /// far it may have turned by then (radians): the walls are drawn over that much more than the view. Returns how many boxes
    /// are hidden; `out()` holds for each 1 where it is, 2 where it is and goes on past the side of what was drawn (it holds
    /// only while the camera has turned no more than that), 0 where it may show.
    #[allow(clippy::too_many_arguments)]
    pub fn cull(&mut self, vp: &[f32], cx: f32, cy: f32, cz: f32, range: f32, side: f32, up: f32, turn: f32) -> u32 {
        let mut m: [f32; 16] = {
            let mut a = [0.0f32; 16];
            a.copy_from_slice(&vp[..16]);
            a
        };
        // tan of the view's half angles, across and up: the matrix's first two rows are as long as 1 over them
        let half = |m: &[f32; 16], r: usize| 1.0 / (m[r] * m[r] + m[4 + r] * m[4 + r] + m[8 + r] * m[8 + r]).sqrt();
        let (tx, ty) = (half(&m, 0), half(&m, 1));
        self.inset = [0, 0];
        if turn > 0.0 {
            // the view's corners however it turns by that much, and past them a strip the edges just outside may move over
            let a = turn.tan();
            let den = (1.0 - a * (tx * tx + ty * ty).sqrt()).max(0.3);
            self.inset = [self.w / 32, self.h / 16];
            let kx = ((tx + a * (1.0 + ty * ty).sqrt()) / den / tx).min(WIDEST) * self.w as f32 / (self.w - 2 * self.inset[0]) as f32;
            let ky = ((ty + a * (1.0 + tx * tx).sqrt()) / den / ty).min(WIDEST) * self.h as f32 / (self.h - 2 * self.inset[1]) as f32;
            for c in 0..4 {
                m[c * 4] /= kx;
                m[c * 4 + 1] /= ky;
            }
        }
        self.m = m;
        self.eye = [cx, cy, cz];
        self.round = turn.sin();
        let half = [half(&m, 0), half(&m, 1)];
        let focal = self.h as f32 * 0.5 / half[1];
        let n0 = self.w * self.h;
        self.depth[..n0].fill(f32::INFINITY);
        self.walls = 0;
        self.drawn_buildings = 0;
        self.drew.clear();
        let planes = frustum(&m);
        let range2 = range * range;
        // the camera in the occluders' ground plane: x east, y north
        let (camx, camy) = (cx, -cz);
        for ci in 0..self.chunks.len() {
            let (bx0, bx1, bz0, bz1) = {
                let c = &self.chunks[ci];
                (c.x0, c.x1, c.z0, c.z1)
            };
            // the chunk: within range of the camera at all
            let dx = (bx0 - cx).max(0.0).max(cx - bx1);
            let dz = (bz0 - cz).max(0.0).max(cz - bz1);
            if dx * dx + dz * dz > range2 {
                continue;
            }
            let nb = self.chunks[ci].buildings.len();
            for bi in 0..nb {
                let (v, n, y0, y1, bcx, bcz, br, two) = {
                    let b = &self.chunks[ci].buildings[bi];
                    (b.v as usize, b.n as usize, b.y0, b.y1, b.cx, b.cz, b.r, b.two)
                };
                let ddx = bcx - cx;
                let ddz = bcz - cz;
                let d2 = ddx * ddx + ddz * ddz;
                if d2 > (range + br) * (range + br) {
                    continue;
                }
                // in view, as a sphere round the walls
                let hy = (y1 - y0) * 0.5;
                let sr = (br * br + hy * hy).sqrt();
                if !sphere_in(&planes, bcx, y0 + hy, bcz, sr) {
                    continue;
                }
                // big enough on screen to hide anything worth it
                let dist = (d2 + (y0 + hy - cy) * (y0 + hy - cy)).sqrt();
                if dist > sr && (y1 - y0).min(2.0 * br) * focal < MIN_PX * (dist - sr) {
                    continue;
                }
                self.drawn_buildings += 1;
                self.drew.push([ci as u32, bi as u32]);
                // (a ring of two is one wall: its way back is its other side)
                for k in 0..if n == 2 && !two { 1 } else { n } {
                    let k2 = if k + 1 == n { 0 } else { k + 1 };
                    let (ax, az, bxx, bzz) = {
                        let xz = &self.chunks[ci].xz;
                        (xz[(v + k) * 2], xz[(v + k) * 2 + 1], xz[(v + k2) * 2], xz[(v + k2) * 2 + 1])
                    };
                    // facing the camera: the ring is counter-clockwise in (x east, y north), outward is to the right
                    let (ay, by) = (-az, -bzz);
                    let (ex, ey) = (bxx - ax, by - ay);
                    if ey * (camx - ax) - ex * (camy - ay) <= 0.0 {
                        continue;
                    }
                    self.wall(&m, ax, az, bxx, bzz, y0, y1);
                }
            }
        }
        if side > 0.0 || up > 0.0 {
            self.draw_in(&m, half, side, up);
            self.draw_short(&m, side, up);
            self.sides();
        }
        self.pyramid();
        let mut hidden = 0u32;
        let nbx = self.boxes.len() / 6;
        for id in 0..nbx {
            let b = &self.boxes[id * 6..id * 6 + 6];
            if b[0].is_nan() {
                self.out[id] = 0;
                continue;
            }
            let bb = [b[0], b[1], b[2], b[3], b[4], b[5]];
            let h = self.test_box(&m, &bb);
            self.out[id] = h;
            hidden += (h != 0) as u32;
        }
        self.hidden = hidden;
        hidden
    }

    /// The ground's heights on a grid (rows from north to south, `nx` a row; three's x and z of the first; `step` apart, m): where the sun's shadows end
    pub fn set_ground(&mut self, x0: f32, z0: f32, step: f32, nx: usize, heights: &[f32]) {
        let nz = heights.len() / nx.max(1);
        self.low_at = [x0, z0, step];
        self.low_n = [nx, nz];
        self.low.clear();
        // (the lowest of the nine round it, and a little: a drain, a cutting's foot between two of them)
        for z in 0..nz { for x in 0..nx {
            let mut l = f32::INFINITY;
            for j in z.saturating_sub(1)..(z + 2).min(nz) { for i in x.saturating_sub(1)..(x + 2).min(nx) { l = l.min(heights[j * nx + i]); } }
            self.low.push(l - BELOW);
        } }
    }

    /// Whose shadow may be seen, after `cull` and by its picture: `(sx, sy, sz)` the way to the sun (a unit), `ends` three numbers a cascade: the view depths it is read between and how
    /// far off a shadow's soft edge is read (m; one after the other, at most eight cascades). Each caster's box goes down along the light to the ground, a piece at a time; a piece out of the wider view, or behind the walls,
    /// shades nothing that is seen. `shaded_ptr` holds a bit a cascade for each box. As the answers `2` of `cull`, it holds only while the eye has gone and turned no more than was asked for.
    /// Returns how many casters shade nothing that is seen
    pub fn shade(&mut self, sx: f32, sy: f32, sz: f32, side: f32, ends: &[f32]) -> u32 {
        let n = self.casts.len();
        let cascades = (ends.len() / 3).min(8);
        let every = ((1u32 << cascades) - 1) as u8;
        self.shaded.clear();
        self.shaded.resize(n, every);
        if sy < LOW_SUN || cascades == 0 { return 0; }
        let m = self.m;
        let planes = frustum(&m);
        let mut none = 0;
        for id in 0..n {
            if self.casts[id] == 0 || self.boxes[id * 6].is_nan() { continue; }
            let b = &self.boxes[id * 6..id * 6 + 6];
            let b = [b[0], b[1], b[2], b[3], b[4], b[5]];
            let bits = self.falls(&m, &planes, &b, [sx, sy, sz], side, &ends[..cascades * 3], every);
            self.shaded[id] = bits;
            none += (bits == 0) as u32;
        }
        none
    }
    pub fn shaded_ptr(&self) -> *const u8 { self.shaded.as_ptr() }
    pub fn shaded_len(&self) -> usize { self.shaded.len() }

    pub fn out_ptr(&self) -> *const u8 {
        self.out.as_ptr()
    }
    pub fn out_len(&self) -> usize {
        self.out.len()
    }
    /// walls drawn at the last request
    pub fn walls(&self) -> u32 {
        self.walls
    }
    /// buildings drawn at the last request
    pub fn buildings(&self) -> u32 {
        self.drawn_buildings
    }
    pub fn chunk_count(&self) -> u32 {
        self.chunks.len() as u32
    }
}

/// the six planes of the view (a, b, c, d with a x + b y + c z + d >= 0 inside), normalised
fn frustum(m: &[f32; 16]) -> [[f32; 4]; 6] {
    let row = |i: usize| [m[i], m[4 + i], m[8 + i], m[12 + i]];
    let (r0, r1, r2, r3) = (row(0), row(1), row(2), row(3));
    let mut p = [[0.0f32; 4]; 6];
    for j in 0..4 {
        p[0][j] = r3[j] + r0[j];
        p[1][j] = r3[j] - r0[j];
        p[2][j] = r3[j] + r1[j];
        p[3][j] = r3[j] - r1[j];
        p[4][j] = r3[j] + r2[j];
        p[5][j] = r3[j] - r2[j];
    }
    for q in p.iter_mut() {
        let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2]).sqrt();
        if l > 0.0 {
            for v in q.iter_mut() {
                *v /= l;
            }
        }
    }
    p
}

#[inline]
fn sphere_in(p: &[[f32; 4]; 6], x: f32, y: f32, z: f32, r: f32) -> bool {
    for q in p {
        if q[0] * x + q[1] * y + q[2] * z + q[3] < -r {
            return false;
        }
    }
    true
}

#[inline]
fn clip_of(m: &[f32; 16], x: f32, y: f32, z: f32) -> [f32; 4] {
    [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
        m[3] * x + m[7] * y + m[11] * z + m[15],
    ]
}

/// a polygon of up to 12 clip-space vertices
struct Poly {
    v: [[f32; 4]; 12],
    n: usize,
}

/// Sutherland-Hodgman against one plane `d(v) >= 0`
fn clip_poly(src: &Poly, dst: &mut Poly, d: impl Fn(&[f32; 4]) -> f32) {
    dst.n = 0;
    if src.n == 0 {
        return;
    }
    let mut prev = src.v[src.n - 1];
    let mut dp = d(&prev);
    for i in 0..src.n {
        let cur = src.v[i];
        let dc = d(&cur);
        if (dp >= 0.0) != (dc >= 0.0) && dst.n < 12 {
            let t = dp / (dp - dc);
            let mut x = [0.0f32; 4];
            for j in 0..4 {
                x[j] = prev[j] + (cur[j] - prev[j]) * t;
            }
            dst.v[dst.n] = x;
            dst.n += 1;
        }
        if dc >= 0.0 && dst.n < 12 {
            dst.v[dst.n] = cur;
            dst.n += 1;
        }
        prev = cur;
        dp = dc;
    }
}

impl Vis {
    /// one wall, from (ax, az) to (bx, bz) in three's x and z, between heights y0 and y1
    fn wall(&mut self, m: &[f32; 16], ax: f32, az: f32, bx: f32, bz: f32, y0: f32, y1: f32) {
        let mut a = Poly { v: [[0.0; 4]; 12], n: 4 };
        a.v[0] = clip_of(m, ax, y0, az);
        a.v[1] = clip_of(m, bx, y0, bz);
        a.v[2] = clip_of(m, bx, y1, bz);
        a.v[3] = clip_of(m, ax, y1, az);
        // wholly outside one side of the view: nothing to draw
        let out = |f: &dyn Fn(&[f32; 4]) -> bool| a.v[..4].iter().all(|v| f(v));
        if out(&|v| v[0] < -v[3]) || out(&|v| v[0] > v[3]) || out(&|v| v[1] < -v[3]) || out(&|v| v[1] > v[3]) || out(&|v| v[3] < NEAR) {
            return;
        }
        let mut b = Poly { v: [[0.0; 4]; 12], n: 0 };
        clip_poly(&a, &mut b, |v| v[3] - NEAR);
        clip_poly(&b, &mut a, |v| GUARD * v[3] + v[0]);
        clip_poly(&a, &mut b, |v| GUARD * v[3] - v[0]);
        clip_poly(&b, &mut a, |v| GUARD * v[3] + v[1]);
        clip_poly(&a, &mut b, |v| GUARD * v[3] - v[1]);
        if b.n < 3 {
            return;
        }
        self.walls += 1;
        // to the buffer's pixels, with 1 / w for depth
        let (fw, fh) = (self.w as f32, self.h as f32);
        let mut s = [[0.0f32; 3]; 12];
        for i in 0..b.n {
            let iw = 1.0 / b.v[i][3];
            s[i] = [(b.v[i][0] * iw * 0.5 + 0.5) * fw, (b.v[i][1] * iw * 0.5 + 0.5) * fh, iw];
        }
        for i in 1..b.n - 1 {
            self.tri(s[0], s[i], s[i + 1]);
        }
    }

    /// a triangle in pixels with 1 / w: pixels whose centre it covers take the farthest depth it has in them
    fn tri(&mut self, p0: [f32; 3], p1: [f32; 3], p2: [f32; 3]) {
        let area = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1]);
        if area.abs() < 1e-6 {
            return;
        }
        let inv = 1.0 / area;
        let (w, h) = (self.w as i32, self.h as i32);
        let x0 = (p0[0].min(p1[0]).min(p2[0]) - 0.5).ceil().max(0.0) as i32;
        let x1 = (p0[0].max(p1[0]).max(p2[0]) - 0.5).floor().min((w - 1) as f32) as i32;
        let y0 = (p0[1].min(p1[1]).min(p2[1]) - 0.5).ceil().max(0.0) as i32;
        let y1 = (p0[1].max(p1[1]).max(p2[1]) - 0.5).floor().min((h - 1) as f32) as i32;
        if x0 > x1 || y0 > y1 {
            return;
        }
        // 1 / w is affine in the screen: its gradient, and so how much farther the wall reaches within half a pixel
        let dzx = ((p1[2] - p0[2]) * (p2[1] - p0[1]) - (p2[2] - p0[2]) * (p1[1] - p0[1])) * inv;
        let dzy = ((p2[2] - p0[2]) * (p1[0] - p0[0]) - (p1[2] - p0[2]) * (p2[0] - p0[0])) * inv;
        let slack = 0.5 * (dzx.abs() + dzy.abs());
        let w_ = self.w;
        for py in y0..=y1 {
            let fy = py as f32 + 0.5;
            let row = py as usize * w_;
            for px in x0..=x1 {
                let fx = px as f32 + 0.5;
                // barycentric weights by edge functions (either winding)
                let e0 = ((p1[0] - fx) * (p2[1] - fy) - (p2[0] - fx) * (p1[1] - fy)) * inv;
                let e1 = ((p2[0] - fx) * (p0[1] - fy) - (p0[0] - fx) * (p2[1] - fy)) * inv;
                let e2 = 1.0 - e0 - e1;
                if e0 < 0.0 || e1 < 0.0 || e2 < 0.0 {
                    continue;
                }
                let iw = e0 * p0[2] + e1 * p1[2] + e2 * p2[2] - slack;
                if iw <= 1e-9 {
                    continue;
                }
                let d = 1.0 / iw;
                let o = row + px as usize;
                if d < self.depth[o] {
                    self.depth[o] = d;
                }
            }
        }
    }

    /// Each edge of what is drawn moved over it by as much as it can move on the screen when the eye goes `side` metres any way along
    /// the ground and `up` metres up or down: a thing just past the edge of a near wall may show by then. An edge is where the depth
    /// steps, not where a wall goes away from the eye. Along the
    /// rows by the column's share, down the columns by the row's: at the horizon nothing rises or falls as the eye goes along the
    /// ground, and there a garden wall's top stands. (The picture's own sides: `sides`)
    fn draw_in(&mut self, m: &[f32; 16], half: [f32; 2], side: f32, up: f32) {
        let (w, h) = (self.w, self.h);
        // the view's pitch: the matrix's last row is the way it looks
        let sinp = m[7].clamp(-1.0, 1.0);
        let cosp = (1.0 - sinp * sinp).sqrt();
        self.share.clear();
        for x in 0..w {
            let t = ((x as f32 + 0.5) / w as f32 * 2.0 - 1.0) * half[0];
            self.share.push(w as f32 * 0.5 / half[0] * (side * (1.0 + t * t * cosp * cosp).sqrt() + up * (t * sinp).abs()));
        }
        for y in 0..h {
            let t = ((y as f32 + 0.5) / h as f32 * 2.0 - 1.0) * half[1];
            self.share.push(h as f32 * 0.5 / half[1] * (side * (sinp + t * cosp).abs() + up * (cosp - t * sinp).abs()));
        }
        for (n, m, along, across, at) in [(h, w, 1usize, w, 0), (w, h, w, 1usize, w)] {
            let share = &self.share[at..at + m];
            for r in 0..n {
                let line = &mut self.depth[r * across..];
                give(line, along, share, &mut self.line);
            }
        }
    }

    /// The same walls again, each with its own free ends and top drawn in by as much as the eye's going can matter, so that what is left hides whatever is behind it from every place the eye may
    /// be in. After `draw_in`, which knows of an edge only that something ends there: a wall that goes on behind a nearer one's corner hides through this. (That one keeps what this cannot: walls
    /// of two buildings that touch.) A run of walls that face the eye goes round it one way, from one free end to the other; a line from the eye that passes a free end by `side` or more still
    /// passes on the same side of it from anywhere within `side`, so the run is cut by the two lines from the eye that pass its ends by just that
    fn draw_short(&mut self, m: &[f32; 16], side: f32, up: f32) {
        let [ex, eh, ez] = self.eye;
        let kept = self.walls;
        for k in 0..self.drew.len() {
            let [ci, bi] = self.drew[k];
            let (v, n, y0, y1, two) = { let b = &self.chunks[ci as usize].buildings[bi as usize]; (b.v as usize, b.n as usize, b.y0, b.y1, b.two) };
            let mut faces = std::mem::take(&mut self.faces);
            faces.clear();
            // (from here on the eye is at nought)
            let at = |c: &Chunk, i: usize| { let i = v + i % n; [c.xz[i * 2] - ex, c.xz[i * 2 + 1] - ez] };
            for i in 0..n {
                let (a, b) = (at(&self.chunks[ci as usize], i), at(&self.chunks[ci as usize], i + 1));
                faces.push((n > 2 || two || i == 0) && a[0] * b[1] - a[1] * b[0] > 0.0);
            }
            for i in 0..n {
                // the first of a run: the one before it looks away
                if !faces[i] || (n > 2 && faces[(i + n - 1) % n]) { continue; }
                let mut j = i;
                while n > 2 && j + 1 < i + n && faces[(j + 1) % n] { j += 1; }
                let c = &self.chunks[ci as usize];
                let (l, r) = (at(c, i), at(c, j + 1));
                let (ll, rr) = (l[0].hypot(l[1]), r[0].hypot(r[1]));
                if ll <= side * 1.01 || rr <= side * 1.01 { continue; }
                // the way to each end, turned into the run
                let turned = |p: [f32; 2], d: f32, way: f32| { let s = side / d * way; let c = (1.0 - s * s).sqrt(); [p[0] / d * c - p[1] / d * s, p[0] / d * s + p[1] / d * c] };
                let (lo, hi) = (turned(l, ll, 1.0), turned(r, rr, -1.0));
                // how far along its line of sight a wall is met later or sooner, for a step aside
                let along = |a: [f32; 2], b: [f32; 2]| {
                    let (dx, dz) = (b[0] - a[0], b[1] - a[1]);
                    let len = dx.hypot(dz).max(1e-6);
                    let off = (a[0] * b[1] - a[1] * b[0]) / len;
                    let far = a[0].hypot(a[1]).max(b[0].hypot(b[1])) + side;
                    (side * far / off.max(1e-3)).min(len + side)
                };
                for q in i..=j {
                    let c = &self.chunks[ci as usize];
                    let (a, b) = (at(c, q), at(c, q + 1));
                    // (how much of it lies past the two lines: `f` grows into the run)
                    let past = |p: [f32; 2], w: [f32; 2], s: f32| s * (w[0] * p[1] - w[1] * p[0]);
                    let (mut t0, mut t1) = (0.0f32, 1.0f32);
                    for (w, s) in [(lo, 1.0f32), (hi, -1.0)] {
                        let (fa, fb) = (past(a, w, s), past(b, w, s));
                        if fa < 0.0 && fb < 0.0 { t1 = -1.0; break; }
                        if fa < 0.0 { t0 = t0.max(fa / (fa - fb)); } else if fb < 0.0 { t1 = t1.min(fa / (fa - fb)); }
                    }
                    if t1 <= t0 { continue; }
                    let mut slip = along(a, b);
                    if q > i { slip = slip.max(along(at(c, q - 1), a)); }
                    if q < j { slip = slip.max(along(b, at(c, q + 2))); }
                    let near = ((a[0] * b[1] - a[1] * b[0]) / (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-6) - side).max(0.1);
                    let (top, foot) = (y1 - up - slip * (y1 - eh).abs() / near, y0 + up + slip * (y0 - eh).abs().min(8.0) / near);
                    if top <= foot { continue; }
                    let to = |t: f32| [ex + a[0] + (b[0] - a[0]) * t, ez + a[1] + (b[1] - a[1]) * t];
                    let (a, b) = (to(t0), to(t1));
                    self.wall(m, a[0], a[1], b[0], b[1], foot, top);
                }
            }
            self.faces = faces;
        }
        self.walls = kept;
    }

    /// The picture's own sides are edges too, whatever is drawn there: what stands just past them may come in by as much as an edge can move
    fn sides(&mut self) {
        let (w, h) = (self.w, self.h);
        for (n, m, along, across, at) in [(h, w, 1usize, w, 0), (w, h, w, 1usize, w)] {
            for r in 0..n {
                for (first, step) in [(0, 1isize), (m - 1, -1)] {
                    let at_ = |k: usize| r * across + k * along;
                    let d = self.depth[at_(first)];
                    if !d.is_finite() { continue; }
                    let g = ((self.share[at + first] / d).ceil() as usize).min(m);
                    for q in 0..g { self.depth[at_((first as isize + q as isize * step) as usize)] = f32::INFINITY; }
                }
            }
        }
    }

    /// each level the farthest of the four texels under it
    fn pyramid(&mut self) {
        for l in 1..self.level_off.len() {
            let (pw, ph, po) = (self.level_w[l - 1], self.level_h[l - 1], self.level_off[l - 1]);
            let (lw, lh, lo) = (self.level_w[l], self.level_h[l], self.level_off[l]);
            for y in 0..lh {
                let ya = (y * 2).min(ph - 1);
                let yb = (y * 2 + 1).min(ph - 1);
                for x in 0..lw {
                    let xa = (x * 2).min(pw - 1);
                    let xb = (x * 2 + 1).min(pw - 1);
                    let d = self.depth[po + ya * pw + xa]
                        .max(self.depth[po + ya * pw + xb])
                        .max(self.depth[po + yb * pw + xa])
                        .max(self.depth[po + yb * pw + xb]);
                    self.depth[lo + y * lw + x] = d;
                }
            }
        }
    }

    /// the lowest ground under a stretch of x and z; far below where none is known
    fn floor(&self, x0: f32, z0: f32, x1: f32, z1: f32) -> f32 {
        let ([gx, gz, step], [nx, nz]) = (self.low_at, self.low_n);
        if nx == 0 { return DEEP; }
        let at = |v: f32, o: f32| ((v - o) / step).round();
        let (i0, i1, j0, j1) = (at(x0, gx), at(x1, gx), at(z0, gz), at(z1, gz));
        if i0 < 0.0 || j0 < 0.0 || i1 >= nx as f32 || j1 >= nz as f32 { return DEEP; }
        let mut l = f32::INFINITY;
        for j in j0 as usize..=j1 as usize { for i in i0 as usize..=i1 as usize { l = l.min(self.low[j * nx + i]); } }
        l
    }

    /// the cascades a box's shadow may be seen in
    #[allow(clippy::too_many_arguments)]
    fn falls(&self, m: &[f32; 16], planes: &[[f32; 4]; 6], b: &[f32; 6], s: [f32; 3], side: f32, ends: &[f32], every: u8) -> u8 {
        let far = ends[ends.len() - 2];
        let blur = ends.iter().skip(2).step_by(3).fold(0.0f32, |a, &v| a.max(v));
        // (how far down the light it goes: to the lowest ground under all of it, found in two goes, and never farther than the shadows are drawn)
        let most = (2.0 * far).min((b[4] - DEEP) / s[1]);
        let reach = |t: f32| {
            let (dx, dz) = (-s[0] * t, -s[2] * t);
            self.floor(b[0] + dx.min(0.0), b[2] + dz.min(0.0), b[3] + dx.max(0.0), b[5] + dz.max(0.0))
        };
        let first = ((b[4] - reach(0.0)) / s[1] + 60.0).clamp(0.0, most);
        let mut foot = reach(first);
        let mut t = ((b[4] - foot) / s[1]).max(0.0);
        // (the ground falls away under it: as far as it may ever go)
        if t > first { foot = reach(most); t = ((b[4] - foot) / s[1]).max(0.0); }
        let t = t.min(most);
        // pieces about as long as the box is wide, so that the box round each is not much more than the shadow in it
        let slant = (s[0] * s[0] + s[2] * s[2]).sqrt();
        let wide = (b[3] - b[0]).max(b[5] - b[2]).max(b[4] - b[1]).max(4.0);
        let n = ((t * slant / wide).ceil() as usize).clamp(1, PIECES);
        let mut bits = 0u8;
        for k in 0..n {
            let (t0, t1) = (t * k as f32 / n as f32, t * (k + 1) as f32 / n as f32);
            let mut c = [0.0f32; 6];
            for a in 0..3 {
                c[a] = b[a] - (s[a] * t0).max(s[a] * t1);
                c[a + 3] = b[a + 3] - (s[a] * t0).min(s[a] * t1);
            }
            c[1] = c[1].max(foot);
            if c[1] >= c[4] { continue; }
            let (mid, half) = ([(c[0] + c[3]) * 0.5, (c[1] + c[4]) * 0.5, (c[2] + c[5]) * 0.5], [(c[3] - c[0]) * 0.5 + side + blur, (c[4] - c[1]) * 0.5 + side + blur, (c[5] - c[2]) * 0.5 + side + blur]);
            if planes[..4].iter().any(|q| q[0] * mid[0] + q[1] * mid[1] + q[2] * mid[2] + q[3] + q[0].abs() * half[0] + q[1].abs() * half[1] + q[2].abs() * half[2] < 0.0) { continue; }
            // its depths in the view: the cascades that are read there
            let w = m[3] * mid[0] + m[7] * mid[1] + m[11] * mid[2] + m[15];
            let e = m[3].abs() * half[0] + m[7].abs() * half[1] + m[11].abs() * half[2];
            // (and as the camera turns, what is off to the side of its way is nearer or farther along it)
            let d = |a: usize| { let v = (mid[a] - self.eye[a]).abs() + half[a]; v * v };
            let off = side + self.round * (d(0) + d(1) + d(2)).sqrt();
            if w + e + off < 0.0 { continue; }
            let (mut own, mut soft) = (0u8, 0.0f32);
            for (i, d) in ends.chunks_exact(3).enumerate() { if bits & (1 << i) == 0 && w + e + off >= d[0] * 0.98 && w - e - off <= d[1] * 1.02 { own |= 1 << i; soft = soft.max(d[2]); } }
            if own == 0 { continue; }
            // (as far out as its soft edge is read: a shadow whose hard outline lies just behind a corner showed past it, 30 Dec 2026)
            for a in 0..3 { c[a] -= soft; c[a + 3] += soft; }
            if self.test_box(m, &c) != 0 { continue; }
            bits |= own;
            if bits == every { break; }
        }
        bits
    }

    /// 1 when the box (three's axes) is wholly behind what was drawn, 0 when it may show or is not judged
    fn test_box(&self, m: &[f32; 16], b: &[f32; 6]) -> u8 {
        let (mut x0, mut y0, mut x1, mut y1, mut wmin) = (f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY, f32::INFINITY);
        for i in 0..8 {
            let x = if i & 1 != 0 { b[3] } else { b[0] };
            let y = if i & 2 != 0 { b[4] } else { b[1] };
            let z = if i & 4 != 0 { b[5] } else { b[2] };
            let c = clip_of(m, x, y, z);
            if c[3] < NEAR {
                return 0;
            }
            let iw = 1.0 / c[3];
            let sx = (c[0] * iw * 0.5 + 0.5) * self.w as f32;
            let sy = (c[1] * iw * 0.5 + 0.5) * self.h as f32;
            x0 = x0.min(sx);
            x1 = x1.max(sx);
            y0 = y0.min(sy);
            y1 = y1.max(sy);
            wmin = wmin.min(c[3]);
        }
        // outside the view: not ours to judge
        let (l0, b0, r0, t0) = (self.inset[0] as i32, self.inset[1] as i32, self.w as i32 - 1 - self.inset[0] as i32, self.h as i32 - 1 - self.inset[1] as i32);
        if x1 < l0 as f32 || y1 < b0 as f32 || x0 > (r0 + 1) as f32 || y0 > (t0 + 1) as f32 {
            return 0;
        }
        // the rectangle of texels it touches, grown by one on each side (the walls' edge pixels are claimed whole)
        let (qx0, qy0, qx1, qy1) = (x0.floor() as i32 - 1, y0.floor() as i32 - 1, x1.floor() as i32 + 1, y1.floor() as i32 + 1);
        let whole = l0 == 0 || (qx0 >= l0 && qy0 >= b0 && qx1 <= r0 && qy1 <= t0);
        let (px0, py0) = (qx0.clamp(l0, r0) as usize, qy0.clamp(b0, t0) as usize);
        let (px1, py1) = (qx1.clamp(l0, r0) as usize, qy1.clamp(b0, t0) as usize);
        let mut l = 0usize;
        while l + 1 < self.level_off.len() && (((px1 - px0) >> l) > TEST_TEXELS || ((py1 - py0) >> l) > TEST_TEXELS) {
            l += 1;
        }
        let (lw, lo) = (self.level_w[l], self.level_off[l]);
        for y in (py0 >> l)..=(py1 >> l) {
            for x in (px0 >> l)..=(px1 >> l) {
                if self.depth[lo + y * lw + x] >= wmin {
                    return 0;
                }
            }
        }
        if whole { 1 } else { 2 }
    }
}

/// One line of the buffer: on both sides of every edge what stands there gives way by the edge's share over its own depth, and nothing is known to hide there any more. Not what is
/// farther runs on under it: that may end just behind the edge too (two walls that met at one line of sight were a closed wall to it, and a step aside opened them). `was` is the line as it
/// was drawn, so that no edge gives way twice
#[inline]
fn give(line: &mut [f32], along: usize, share: &[f32], was: &mut Vec<f32>) {
    const STEP: f32 = 1.08;
    was.clear();
    was.extend((0..share.len()).map(|k| line[k * along]));
    let n = was.len();
    for k in 1..n {
        let (a, b) = (was[k - 1], was[k]);
        if a * STEP >= b && b * STEP >= a { continue; }
        if a.is_finite() {
            let g = (share[k - 1] / a).ceil() as usize;
            for q in k.saturating_sub(g)..k { line[q * along] = f32::INFINITY; }
        }
        if b.is_finite() {
            let g = (share[k] / b).ceil() as usize;
            for q in k..k.saturating_add(g).min(n) { line[q * along] = f32::INFINITY; }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a camera at the origin looking down -z (three's), 90 degrees, square buffer: projection times view
    fn vp() -> [f32; 16] {
        let (n, f) = (0.2f32, 1000.0f32);
        // perspective, column-major
        [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -(f + n) / (f - n), -1.0, 0.0, 0.0, -2.0 * f * n / (f - n), 0.0]
    }

    fn square(cx: f32, north: f32, half: f32, y1: f32) -> Vec<i16> {
        // counter-clockwise in (x east, y north), dm from the chunk centre (0, 0)
        let mut d = vec![4, 0, (y1 * 10.0) as i16];
        for (x, y) in [(cx - half, north - half), (cx + half, north - half), (cx + half, north + half), (cx - half, north + half)] {
            d.push((x * 10.0) as i16);
            d.push((y * 10.0) as i16);
        }
        d
    }

    #[test]
    fn a_box_behind_a_building_is_hidden_and_one_beside_it_is_not() {
        let mut v = Vis::new(128, 128);
        // a 20 m square building 30 m ahead (north = -z in three), 15 m tall; the camera 2 m up
        v.add_chunk(1, 0.0, 0.0, &square(0.0, 30.0, 10.0, 15.0));
        // behind it: 60 m ahead, small; beside it: well to the side of the building at the same distance
        v.set_boxes(&[0, 1], &[-1.0, 0.0, -61.0, 1.0, 2.0, -59.0, 40.0, 0.0, -61.0, 42.0, 2.0, -59.0], &[]);
        let m = vp();
        // projection times the view of a camera 2 m up: y' = y - 2
        let mut view_vp = m;
        for c in 0..4 {
            view_vp[12 + c] = m[12 + c] - 2.0 * m[4 + c];
        }
        let hidden = v.cull(&view_vp, 0.0, 2.0, 0.0, 500.0, 0.0, 0.0, 0.0);
        assert_eq!(v.out[0], 1, "the box behind the building");
        assert_eq!(v.out[1], 0, "the box beside it");
        assert_eq!(hidden, 1);
    }

    #[test]
    fn a_models_wall_hides_from_its_seen_side() {
        let boxes = [-1.0, 0.0, -61.0, 1.0, 2.0, -59.0, 40.0, 0.0, -61.0, 42.0, 2.0, -59.0];
        let mut m = vp();
        for c in 0..4 {
            m[12 + c] -= 2.0 * m[4 + c];
        }
        // (its seen side on the right going from the first end to the second: east along it, that is south, the camera's)
        for (a, b, two, hides) in [(-10.0, 10.0, 0.0, 1), (10.0, -10.0, 0.0, 0), (10.0, -10.0, 1.0, 1)] {
            let mut v = Vis::new(128, 128);
            v.add_uprights(-3, &[a, 30.0, b, 30.0, 0.0, 15.0, two, -1.0, -1.0, -1.0, -1.0]);
            v.set_boxes(&[0, 1], &boxes, &[]);
            v.cull(&m, 0.0, 2.0, 0.0, 500.0, 0.0, 0.0, 0.0);
            assert_eq!(v.out, [hides, 0], "{a} to {b}, both sides {two}");
            v.remove_chunk(-3);
            assert_eq!(v.cull(&m, 0.0, 2.0, 0.0, 500.0, 0.0, 0.0, 0.0), 0, "gone");
        }
    }

    #[test]
    fn what_a_step_aside_uncovers_is_not_called_hidden() {
        // a wall 3 m ahead, from 6 m left to 1 m right; a small box 60 m ahead, just behind its right end: a step of 30 cm to the right shows it (20 times as far off)
        let mut v = Vis::new(256, 256);
        v.add_uprights(-3, &[-6.0, 3.0, 1.0, 3.0, -4.0, 6.0, 1.0, -1.0, -1.0, -1.0, -1.0]);
        let near = [16.0, 0.0, -61.0, 17.0, 1.0, -59.0];
        let deep = [0.0, 0.0, -61.0, 1.0, 1.0, -59.0];
        v.set_boxes(&[0, 1], &[near, deep].concat(), &[]);
        v.cull(&vp(), 0.0, 0.0, 0.0, 500.0, 0.0, 0.0, 0.0);
        assert_eq!(v.out[..2], [1, 1]);
        v.cull(&vp(), 0.0, 0.0, 0.0, 500.0, 0.3, 0.0, 0.0);
        assert_eq!(v.out[..2], [0, 1]);
        // and from 30 cm to the right it does show
        let mut m = vp();
        for r in 0..4 { m[12 + r] -= 0.3 * m[r]; }
        v.cull(&m, 0.3, 0.0, 0.0, 500.0, 0.0, 0.0, 0.0);
        assert_eq!(v.out[0], 0);
        // the same wall no higher than half a metre over the eye still hides what stands on the ground behind it, however the eye goes along it
        let mut low = Vis::new(256, 256);
        low.add_uprights(-3, &[-30.0, 3.0, 30.0, 3.0, -1.7, 0.5, 1.0, -1.0, -1.0, -1.0, -1.0]);
        low.set_boxes(&[0], &[-2.0, -1.7, -31.0, 2.0, 0.2, -29.0], &[]);
        low.cull(&vp(), 0.0, 0.0, 0.0, 500.0, 0.3, 0.02, 0.0);
        assert_eq!(low.out[0], 1);
        // random boxes behind it and two others, the eye level and looking up and down: what is hidden with the slack is hidden from every step up to it
        let walls = [[-6.0f32, 3.0, 1.0, 3.0, -4.0, 6.0], [4.0, 6.0, 12.0, 14.0, -2.0, 2.0], [-20.0, 30.0, 20.0, 34.0, -2.0, 8.0]];
        for (k, w) in walls.iter().enumerate() {
            v.add_uprights(-3 - k as i32, &[w[0], w[1], w[2], w[3], w[4], w[5], 1.0, -1.0, -1.0, -1.0, -1.0]);
        }
        let mut seen = 0;
        let mut s = 7u32;
        let mut rnd = || { s = s.wrapping_mul(1664525).wrapping_add(1013904223); (s >> 8) as f32 / 16777216.0 };
        let boxes: Vec<f32> = (0..2000).flat_map(|k| { let (x, y, z, w) = (rnd() * 120.0 - 60.0, rnd() * 20.0 - 6.0, -(rnd() * 150.0 + 4.0), if k % 2 == 0 { 1.0 } else { 14.0 }); [x, y, z - 1.0, x + w, y + 1.0, z] }).collect();
        v.set_boxes(&(0..2000).collect::<Vec<u32>>(), &boxes, &[]);
        let mut n = [0, 0];
        for (pitch, go, rise, turn) in [(0.0f32, 0.3f32, 0.1f32, 0.15f32), (0.4, 0.3, 0.1, 0.15), (-0.5, 0.3, 0.1, 0.15), (0.0, 0.06, 0.02, 0.1), (-0.2, 0.06, 0.02, 0.25)] {
            v.cull(&eye(0.0, pitch, [0.0; 3]), 0.0, 0.0, 0.0, 500.0, go, rise, turn);
            let safe = v.out.clone();
            for k in 1..3 { n[k as usize - 1] += safe.iter().filter(|&&o| o == k).count(); }
            for k in 0..48 {
                let (a, dy) = ((k % 8) as f32 * 0.785, ((k / 8 % 3) as f32 - 1.0) * rise);
                let at = [a.cos() * go, dy, a.sin() * go];
                let (yaw, tilt) = if k < 24 { (0.0, 0.0) } else { ((k as f32 * 1.1).cos() * turn * 0.99, (k as f32 * 1.1).sin() * turn * 0.99) };
                let m = eye(yaw, pitch + tilt, at);
                // (held against the walls themselves, a line of sight to points all over it: the buffer's own answer from there is a careful one too)
                for i in 0..2000 {
                    if safe[i] == 0 { continue; }
                    let b = &boxes[i * 6..i * 6 + 6];
                    for c in 0..27 {
                        let mix = |a: usize, n: usize| b[a] + (b[a + 3] - b[a]) * n as f32 * 0.5;
                        let q = [mix(0, c % 3), mix(1, c / 3 % 3), mix(2, c / 9)];
                        let s = clip_of(&m, q[0], q[1], q[2]);
                        // (one that is wholly behind them is so whatever way the camera looks)
                        if safe[i] == 2 && (s[0].abs() > s[3] || s[1].abs() > s[3]) { continue; }
                        let behind = walls.iter().any(|w| {
                            // where the line from the eye to the corner goes through the wall's plane, in x east and y north
                            let (ax, ay, dx, dy) = (w[0], w[1], w[2] - w[0], w[3] - w[1]);
                            let (ex, ey, vx, vy) = (at[0], -at[2], q[0] - at[0], -q[2] + at[2]);
                            let den = vx * dy - vy * dx;
                            let t = ((ax - ex) * dy - (ay - ey) * dx) / den;
                            let u = ((ax - ex) * vy - (ay - ey) * vx) / den;
                            let z = at[1] + (q[1] - at[1]) * t;
                            t > 0.0 && t < 1.0 && (0.0..=1.0).contains(&u) && z >= w[4] && z <= w[5]
                        });
                        assert!(behind, "box {i} {b:?} ({}) at {q:?} pitch {pitch} step {k}", safe[i]);
                        seen += 1;
                    }
                }
            }
        }
        assert!(seen > 50000 && n[0] > 500 && n[1] > 50, "{seen} {n:?}");
    }
    /// looking north from `at`, round to the left by `yaw` and up by `pitch`
    fn eye(yaw: f32, pitch: f32, at: [f32; 3]) -> [f32; 16] {
        let (p, (s, c), (sy, cy)) = (vp(), pitch.sin_cos(), yaw.sin_cos());
        // the view's rows: right, up, back
        let r = [[cy, 0.0, -sy], [s * -sy, c, s * cy * -1.0 * -1.0], [c * sy, -s, c * cy]];
        let mut o = [0.0f32; 16];
        for col in 0..4 {
            let v: Vec<f32> = r.iter().map(|q| if col < 3 { q[col] } else { -(q[0] * at[0] + q[1] * at[1] + q[2] * at[2]) }).collect();
            for row in 0..4 { o[col * 4 + row] = p[row] * v[0] + p[4 + row] * v[1] + p[8 + row] * v[2] + if col == 3 { p[12 + row] } else { 0.0 }; }
        }
        o
    }

    #[test]
    fn a_shadow_is_left_out_only_where_no_point_of_it_is_seen() {
        // three walls, the sun high to the left and behind; boxes all about. Any that is said to shade nothing is held against the exact lines of sight from every pose it is to hold for
        let walls = [[-6.0f32, 12.0, 6.0, 12.0, -2.0, 9.0], [10.0, 20.0, 26.0, 34.0, -2.0, 6.0], [-60.0, 50.0, 30.0, 58.0, -2.0, 14.0]];
        let mut v = Vis::new(256, 256);
        for (k, w) in walls.iter().enumerate() { v.add_uprights(-3 - k as i32, &[w[0], w[1], w[2], w[3], w[4], w[5], 1.0, -1.0, -1.0, -1.0, -1.0]); }
        let mut s = 11u32;
        let mut rnd = || { s = s.wrapping_mul(1664525).wrapping_add(1013904223); (s >> 8) as f32 / 16777216.0 };
        let n = 1500;
        let boxes: Vec<f32> = (0..n).flat_map(|k| { let (x, z, w, h) = (rnd() * 200.0 - 100.0, -(rnd() * 180.0 - 40.0), if k % 2 == 0 { 1.0 } else { 9.0 }, 1.0 + rnd() * 9.0); let y = if k % 3 == 0 { rnd() * 8.0 } else { 0.0 }; [x, y, z, x + w, y + h, z + w] }).collect();
        v.set_boxes(&(0..n).collect::<Vec<u32>>(), &boxes, &vec![1; n as usize]);
        v.set_ground(-1000.0, -1000.0, 100.0, 21, &[0.0; 441]);
        let ends = [0.0, 40.0, 0.4, 35.0, 300.0, 3.0];
        let (mut none, mut lit, mut tried) = (0, [0, 0], 0);
        for (sun, go, turn) in [([-0.5f32, 0.7, 0.51], 0.06f32, 0.03f32), ([0.6, 0.45, -0.66], 0.3, 0.15)] {
            v.cull(&eye(0.0, 0.0, [0.0, 1.7, 0.0]), 0.0, 1.7, 0.0, 500.0, go, 0.02, turn);
            none += v.shade(sun[0], sun[1], sun[2], go, &ends);
            let bits = v.shaded.clone();
            for b in &bits { lit[0] += (b & 1) as u32; lit[1] += (b >> 1 & 1) as u32; }
            for k in 0..12 {
                let a = k as f32 * 0.52;
                let at = [a.cos() * go, 1.7 + a.sin() * 0.02, a.sin() * go];
                let m = eye((a * 1.7).cos() * turn * 0.99, (a * 1.7).sin() * turn * 0.99, at);
                for i in 0..n as usize {
                    if bits[i] == 3 { continue; }
                    let b = &boxes[i * 6..i * 6 + 6];
                    for (c, j) in (0..60).map(|c| (c, c % 4 / 2)) {
                        // a point of the box, and one down the light from it, over the ground
                        let f = |q: usize| (c * q + q / 2) as f32 * 0.618 % 1.0;
                        let p = [b[0] + (b[3] - b[0]) * f(3), b[1] + (b[4] - b[1]) * f(5), b[2] + (b[5] - b[2]) * f(7)];
                        let t = p[1] / sun[1] * if c % 2 == 0 { 1.0 } else { f(11) };
                        // (and off it as far as the soft edge of cascade j is read)
                        let (soft, w) = (ends[j * 3 + 2] * 0.99, c as f32 * 2.4);
                        let q = [p[0] - sun[0] * t + w.cos() * soft, p[1] - sun[1] * t, p[2] - sun[2] * t + w.sin() * soft];
                        let e = clip_of(&m, q[0], q[1], q[2]);
                        if e[3] < 0.1 || e[0].abs() > e[3] || e[1].abs() > e[3] { continue; }
                        let own = if e[3] >= ends[j * 3] && e[3] <= ends[j * 3 + 1] { 1u8 << j } else { 0 };
                        if own & !bits[i] == 0 { continue; }
                        let behind = walls.iter().any(|w| {
                            let (ax, ay, dx, dy) = (w[0], w[1], w[2] - w[0], w[3] - w[1]);
                            let (ex, ey, vx, vy) = (at[0], -at[2], q[0] - at[0], -q[2] + at[2]);
                            let den = vx * dy - vy * dx;
                            let t = ((ax - ex) * dy - (ay - ey) * dx) / den;
                            let u = ((ax - ex) * vy - (ay - ey) * vx) / den;
                            let z = at[1] + (q[1] - at[1]) * t;
                            t > 0.0 && t < 1.0 && (0.0..=1.0).contains(&u) && z >= w[4] && z <= w[5]
                        });
                        assert!(behind, "box {i} {b:?} shades {q:?} (depth {}), said {:02b}", e[3], bits[i]);
                        tried += 1;
                    }
                }
            }
        }
        assert!(none > 900 && lit[0] > 40 && lit[1] > 200 && tried > 2000, "{none} {lit:?} {tried}");
    }

    #[test]
    fn two_walls_that_meet_in_the_picture_hide_nothing_at_the_join() {
        // the far one begins where the near one ends, seen from here: a step aside opens a way between them
        let mut v = Vis::new(256, 256);
        for (k, w) in [[-6.0f32, 12.0, 6.0, 12.0, -2.0, 9.0], [10.0, 20.0, 26.0, 34.0, -2.0, 9.0]].iter().enumerate() { v.add_uprights(-3 - k as i32, &[w[0], w[1], w[2], w[3], w[4], w[5], 1.0, -1.0, -1.0, -1.0, -1.0]); }
        // on that line of sight; well behind the near wall; well behind the far one
        v.set_boxes(&[0, 1, 2], &[24.7, 0.5, -50.2, 25.3, 1.5, -49.8, 4.7, 0.5, -50.2, 5.3, 1.5, -49.8, 34.7, 0.5, -50.2, 35.3, 1.5, -49.8], &[1; 3]);
        v.cull(&eye(0.0, 0.0, [0.0; 3]), 0.0, 0.0, 0.0, 500.0, 0.3, 0.02, 0.05);
        assert_eq!(v.out[0], 0);
        assert!(v.out[1] != 0 && v.out[2] != 0, "{:?}", v.out);
    }

    #[test]
    fn a_wall_that_goes_on_behind_a_corner_still_hides_there() {
        // the far wall runs from well behind the near one: what is behind it at the near one's corner is hidden from every place within a step
        let mut v = Vis::new(256, 256);
        for (k, w) in [[-6.0f32, 12.0, 6.0, 12.0, -2.0, 9.0], [-10.0, 30.0, 40.0, 30.0, -2.0, 9.0]].iter().enumerate() { v.add_uprights(-3 - k as i32, &[w[0], w[1], w[2], w[3], w[4], w[5], 1.0, -1.0, -1.0, -1.0, -1.0]); }
        v.set_boxes(&[0], &[24.7, 0.5, -50.2, 25.3, 1.5, -49.8], &[1]);
        v.cull(&eye(0.0, 0.0, [0.0; 3]), 0.0, 0.0, 0.0, 500.0, 0.3, 0.02, 0.05);
        assert_ne!(v.out[0], 0);
    }

    #[test]
    fn what_buildings_hide_is_hidden_from_every_place_within_a_step() {
        // towns of buildings of three to six corners, some with a notch, seen level and from above; every box called hidden is held against the exact lines of sight to points all over it
        let mut s = 5u32;
        let mut rnd = || { s = s.wrapping_mul(1664525).wrapping_add(1013904223); (s >> 8) as f32 / 16777216.0 };
        let (mut held, mut hid, mut plain) = (0, 0, 0);
        for town in 0..24 {
            let mut v = Vis::new(256, 256);
            let mut rings: Vec<(Vec<[f32; 2]>, f32)> = Vec::new();
            for b in 0..26 {
                // (east, north) round a middle the eye is not in, the way the packs have them
                let (e, nn, q, a0, top) = (rnd() * 90.0 - 45.0, 9.0 + rnd() * 70.0, 2.0 + rnd() * 5.0, rnd() * 6.28, 3.0 + rnd() * 7.0);
                let c = 3 + (rnd() * 4.0) as usize;
                let mut ring: Vec<[f32; 2]> = (0..c).map(|k| { let a = a0 + k as f32 * 6.2832 / c as f32; let r = if b % 3 == 0 && k == 1 { q * 0.3 } else { q }; [e + a.cos() * r, nn + a.sin() * r] }).collect();
                for p in ring.iter_mut() { *p = [(p[0] * 10.0).round() / 10.0, (p[1] * 10.0).round() / 10.0]; }
                rings.push((ring, top));
            }
            let mut ch = Chunk { key: 1, x0: -200.0, x1: 200.0, z0: -200.0, z1: 200.0, buildings: vec![], xz: vec![] };
            for (r, top) in &rings {
                let k = r.len() as f32;
                let (cx, cn) = (r.iter().map(|p| p[0]).sum::<f32>() / k, r.iter().map(|p| p[1]).sum::<f32>() / k);
                ch.buildings.push(Building { v: (ch.xz.len() / 2) as u32, n: r.len() as u16, y0: 0.0, y1: *top, cx, cz: -cn, r: r.iter().map(|p| (p[0] - cx).hypot(p[1] - cn)).fold(0.0, f32::max), two: false });
                ch.xz.extend(r.iter().flat_map(|p| [p[0], -p[1]]));
            }
            v.chunks.push(ch);
            let n = 700;
            let boxes: Vec<f32> = (0..n).flat_map(|_| { let (x, z, y, w) = (rnd() * 120.0 - 60.0, -(14.0 + rnd() * 80.0), 0.2 + rnd() * 3.0, 0.2 + rnd() * 1.5); [x, y, z, x + w, y + w, z + w] }).collect();
            v.set_boxes(&(0..n).collect::<Vec<u32>>(), &boxes, &vec![1; n as usize]);
            let (high, pitch, go, up) = [(1.7f32, 0.0f32, 0.3f32, 0.05f32), (1.7, 0.1, 0.06, 0.02), (6.0, -0.15, 0.3, 0.1), (20.0, -0.4, 0.5, 0.2)][town % 4];
            v.cull(&eye(0.0, pitch, [0.0, high, 0.0]), 0.0, high, 0.0, 500.0, 0.0, 0.0, 0.0);
            plain += v.out.iter().filter(|&&o| o != 0).count();
            v.cull(&eye(0.0, pitch, [0.0, high, 0.0]), 0.0, high, 0.0, 500.0, go, up, 0.0);
            for i in (0..n as usize).filter(|&i| v.out[i] != 0) {
                hid += 1;
                let b = &boxes[i * 6..i * 6 + 6];
                for k in 0..14 {
                    let (a, r) = (k as f32 * 0.9, if k == 0 { 0.0 } else { go * 0.999 });
                    let o = [a.cos() * r, high + if k % 3 == 0 { 0.0 } else if k % 3 == 1 { up } else { -up } * 0.999, a.sin() * r];
                    for c in 0..27 {
                        let mix = |a: usize, n: usize| b[a] + (b[a + 3] - b[a]) * n as f32 * 0.5;
                        let q = [mix(0, c % 3), mix(1, c / 3 % 3), mix(2, c / 9)];
                        let e = clip_of(&eye(0.0, pitch, o), q[0], q[1], q[2]);
                        // (2: only what of it the picture shows)
                        if v.out[i] == 2 && (e[0].abs() > e[3] || e[1].abs() > e[3]) { continue; }
                        let hidden = rings.iter().any(|(r, top)| (0..r.len()).any(|i| {
                            let (w, u) = (r[i], r[(i + 1) % r.len()]);
                            let (dx, dy, ex, ey, vx, vy) = (u[0] - w[0], u[1] - w[1], o[0], -o[2], q[0] - o[0], -q[2] + o[2]);
                            let den = vx * dy - vy * dx;
                            let t = ((w[0] - ex) * dy - (w[1] - ey) * dx) / den;
                            let g = ((w[0] - ex) * vy - (w[1] - ey) * vx) / den;
                            let z = o[1] + (q[1] - o[1]) * t;
                            t > 0.0 && t < 1.0 && (0.0..=1.0).contains(&g) && z >= 0.0 && z <= *top
                        }));
                        assert!(hidden, "town {town} box {i} {b:?} point {q:?} from {o:?}");
                        held += 1;
                    }
                }
            }
        }
        assert!(held > 100_000 && hid * 10 > plain * 7, "{held} lines, {hid} hidden for a step, {plain} for none");
        println!("{held} lines, {hid} hidden for a step, {plain} for none");
    }

    #[test]
    fn a_box_in_front_of_a_building_shows() {
        let mut v = Vis::new(128, 128);
        v.add_chunk(1, 0.0, 0.0, &square(0.0, 30.0, 10.0, 15.0));
        v.set_boxes(&[0], &[-1.0, 0.0, -11.0, 1.0, 2.0, -9.0], &[]);
        let m = vp();
        let mut view_vp = m;
        for c in 0..4 {
            view_vp[12 + c] = m[12 + c] - 2.0 * m[4 + c];
        }
        v.cull(&view_vp, 0.0, 2.0, 0.0, 500.0, 0.0, 0.0, 0.0);
        assert_eq!(v.out[0], 0);
    }
}
