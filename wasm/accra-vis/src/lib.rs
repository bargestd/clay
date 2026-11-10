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
}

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
    level_off: Vec<usize>,
    level_w: Vec<usize>,
    level_h: Vec<usize>,
    chunks: Vec<Chunk>,
    /// six numbers a box (min x, y, z, max x, y, z; three's axes), NaN where the id is free
    boxes: Vec<f32>,
    /// per box: 1 when wholly hidden at the last request
    out: Vec<u8>,
    walls: u32,
    drawn_buildings: u32,
    hidden: u32,
}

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
            level_off,
            level_w,
            level_h,
            chunks: Vec::new(),
            boxes: Vec::new(),
            out: Vec::new(),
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
            c.buildings.push(Building { v, n: n as u16, y0, y1, cx, cz, r });
            i += 3 + 2 * n;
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
    pub fn set_boxes(&mut self, ids: &[u32], boxes: &[f32]) {
        for (k, &id) in ids.iter().enumerate() {
            let id = id as usize;
            if (id + 1) * 6 > self.boxes.len() {
                self.boxes.resize((id + 1) * 6, f32::NAN);
                self.out.resize(id + 1, 0);
            }
            self.boxes[id * 6..id * 6 + 6].copy_from_slice(&boxes[k * 6..k * 6 + 6]);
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
    /// the occluders' range (m) and the view's focal length in buffer pixels (half the height over tan of half the
    /// vertical angle). Returns how many boxes are hidden; `out()` holds 1 for each.
    pub fn cull(&mut self, vp: &[f32], cx: f32, cy: f32, cz: f32, range: f32, focal: f32) -> u32 {
        let m: [f32; 16] = {
            let mut a = [0.0f32; 16];
            a.copy_from_slice(&vp[..16]);
            a
        };
        let n0 = self.w * self.h;
        self.depth[..n0].fill(f32::INFINITY);
        self.walls = 0;
        self.drawn_buildings = 0;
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
                let (v, n, y0, y1, bcx, bcz, br) = {
                    let b = &self.chunks[ci].buildings[bi];
                    (b.v as usize, b.n as usize, b.y0, b.y1, b.cx, b.cz, b.r)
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
                for k in 0..n {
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
            hidden += h as u32;
        }
        self.hidden = hidden;
        hidden
    }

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
        if x1 < 0.0 || y1 < 0.0 || x0 > self.w as f32 || y0 > self.h as f32 {
            return 0;
        }
        // the rectangle of texels it touches, grown by one on each side (the walls' edge pixels are claimed whole)
        let px0 = ((x0.floor() as i32) - 1).max(0) as usize;
        let py0 = ((y0.floor() as i32) - 1).max(0) as usize;
        let px1 = ((x1.floor() as i32) + 1).min(self.w as i32 - 1).max(0) as usize;
        let py1 = ((y1.floor() as i32) + 1).min(self.h as i32 - 1).max(0) as usize;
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
        1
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
        v.set_boxes(&[0, 1], &[-1.0, 0.0, -61.0, 1.0, 2.0, -59.0, 40.0, 0.0, -61.0, 42.0, 2.0, -59.0]);
        let m = vp();
        // projection times the view of a camera 2 m up: y' = y - 2
        let mut view_vp = m;
        for c in 0..4 {
            view_vp[12 + c] = m[12 + c] - 2.0 * m[4 + c];
        }
        let hidden = v.cull(&view_vp, 0.0, 2.0, 0.0, 500.0, 64.0);
        assert_eq!(v.out[0], 1, "the box behind the building");
        assert_eq!(v.out[1], 0, "the box beside it");
        assert_eq!(hidden, 1);
    }

    #[test]
    fn a_box_in_front_of_a_building_shows() {
        let mut v = Vis::new(128, 128);
        v.add_chunk(1, 0.0, 0.0, &square(0.0, 30.0, 10.0, 15.0));
        v.set_boxes(&[0], &[-1.0, 0.0, -11.0, 1.0, 2.0, -9.0]);
        let m = vp();
        let mut view_vp = m;
        for c in 0..4 {
            view_vp[12 + c] = m[12 + c] - 2.0 * m[4 + c];
        }
        v.cull(&view_vp, 0.0, 2.0, 0.0, 500.0, 64.0);
        assert_eq!(v.out[0], 0);
    }
}
