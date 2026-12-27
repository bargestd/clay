//! A sign's geometry, made once at load for each shape and level (src/render/signs/signs.ts SIGN; metres, its foot at the
//! origin, its face looking -z, +x the reader's left). Near: a plate with rounded corners, its edge returned behind it, its
//! stiffening rails, the clamps that hold it to its post, bolt heads through its face, capped posts in concrete collars; a
//! street's name in an angle-iron frame flagged off one side of its post, printed on both sides; the overhead board on two
//! arms off a flanged mast. Far: the same outlines as flat plates on four-sided posts.
//!
//! A vertex is STRIDE floats: place, normal; the face's u and v (0..1 over the design's square or the board, v down), its
//! part, how much of the face layer's height the drawing takes; then for a printed face what the grime needs: the plate's size (the uv's metres), its bolts' columns (m
//! either side of the middle), their rows (m in from its top and bottom).
use wasm_bindgen::prelude::*;

pub const STRIDE: usize = 14;
/// the parts, as the shader tells them apart (src/render/signs/material.ts)
const GALV: f32 = 0.0;
const PRINT: f32 = 1.0;
const BACK: f32 = 2.0;
const CONCRETE: f32 = 3.0;
const ANGLE: f32 = 4.0;
const FIXING: f32 = 5.0;

type V = [f32; 3];
type P2 = [f32; 2];
const TAU: f32 = std::f32::consts::TAU;

fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn add(a: V, b: V, k: f32) -> V { [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k] }
fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn unit(a: V) -> V { let l = dot(a, a).sqrt().max(1e-9); [a[0] / l, a[1] / l, a[2] / l] }

struct M { v: Vec<f32>, part: f32, plate: [f32; 4], drawn: f32 }

impl M {
    /// a triangle, turned to face its normals
    fn tri(&mut self, p: [V; 3], n: [V; 3], uv: [P2; 3]) {
        let g = cross(sub(p[1], p[0]), sub(p[2], p[0]));
        if dot(g, g) < 1e-16 {
            return;
        }
        let o = if dot(g, add(add(n[0], n[1], 1.0), n[2], 1.0)) >= 0.0 { [0, 1, 2] } else { [0, 2, 1] };
        for i in o {
            self.v.extend_from_slice(&p[i]);
            self.v.extend_from_slice(&n[i]);
            self.v.extend_from_slice(&[uv[i][0], uv[i][1], self.part, self.drawn]);
            self.v.extend_from_slice(&self.plate);
        }
    }
    fn quad(&mut self, p: [V; 4], n: [V; 4]) {
        let z = [[0.0; 2]; 3];
        self.tri([p[0], p[1], p[2]], [n[0], n[1], n[2]], z);
        self.tri([p[0], p[2], p[3]], [n[0], n[2], n[3]], z);
    }
    fn block(&mut self, part: f32, c: V, s: V) {
        self.part = part;
        for a in 0..3 {
            for d in [-1.0f32, 1.0] {
                let (b, e) = ((a + 1) % 3, (a + 2) % 3);
                let mut n = [0.0; 3];
                n[a] = d;
                let at = |x: f32, y: f32| { let mut p = c; p[a] += d * s[a] * 0.5; p[b] += x * s[b] * 0.5; p[e] += y * s[e] * 0.5; p };
                self.quad([at(-1.0, -1.0), at(1.0, -1.0), at(1.0, 1.0), at(-1.0, 1.0)], [n; 4]);
            }
        }
    }
    /// a round bar from `a` to `b`, `ra` and `rb` its radii there; `caps`: which ends are closed
    fn bar(&mut self, part: f32, a: V, b: V, ra: f32, rb: f32, sides: usize, caps: (bool, bool)) {
        self.part = part;
        let ax = unit(sub(b, a));
        let u = unit(cross(ax, if ax[1].abs() > 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] }));
        let w = cross(ax, u);
        let dir = |k: usize| { let t = k as f32 / sides as f32 * TAU; let (s, c) = t.sin_cos(); add(add([0.0; 3], u, c), w, s) };
        for k in 0..sides {
            let (d0, d1) = (dir(k), dir(k + 1));
            self.quad([add(a, d0, ra), add(a, d1, ra), add(b, d1, rb), add(b, d0, rb)], [d0, d1, d1, d0]);
            let back = add([0.0; 3], ax, -1.0);
            if caps.0 { self.tri([a, add(a, d0, ra), add(a, d1, ra)], [back; 3], [[0.0; 2]; 3]); }
            if caps.1 { self.tri([b, add(b, d0, rb), add(b, d1, rb)], [ax; 3], [[0.0; 2]; 3]); }
        }
    }
    /// a plate of outline `o` (round its middle `c`), its face at `z`, printed: `uv` of a point of it; near: its edge
    /// returned `d` behind it, 2.5 mm thick, and its bare back
    #[allow(clippy::too_many_arguments)]
    fn plate(&mut self, o: &[P2], c: P2, z: f32, d: f32, near: bool, plate: [f32; 4], uv: &dyn Fn(f32, f32) -> P2) {
        let at = |p: P2, z: f32| [p[0], p[1], z];
        let inn = |p: P2| { let (x, y) = (p[0] - c[0], p[1] - c[1]); let l = x.hypot(y).max(1e-6); let k = 1.0 - 0.005 / l; [c[0] + x * k, c[1] + y * k] };
        let (front, rear) = ([0.0, 0.0, -1.0], [0.0, 0.0, 1.0]);
        let zb = if near { z + 0.0025 } else { z + 0.004 };
        for i in 0..o.len() {
            let (a, b) = (o[i], o[(i + 1) % o.len()]);
            self.plate = plate;
            self.part = PRINT;
            self.tri([at(c, z), at(a, z), at(b, z)], [front; 3], [uv(c[0], c[1]), uv(a[0], a[1]), uv(b[0], b[1])]);
            self.plate = [0.0; 4];
            self.part = BACK;
            self.tri([at(c, zb), at(a, zb), at(b, zb)], [rear; 3], [[0.0; 2]; 3]);
            if near {
                let e = [b[1] - a[1], a[0] - b[0]];
                let m = [(a[0] + b[0]) * 0.5 - c[0], (a[1] + b[1]) * 0.5 - c[1]];
                let k = if e[0] * m[0] + e[1] * m[1] < 0.0 { -1.0 } else { 1.0 } / e[0].hypot(e[1]).max(1e-9);
                let n = [e[0] * k, e[1] * k, 0.0];
                let (ia, ib) = (inn(a), inn(b));
                self.quad([at(a, z), at(b, z), at(b, z + d), at(a, z + d)], [n; 4]);
                self.quad([at(a, z + d), at(b, z + d), at(ib, z + d), at(ia, z + d)], [rear; 4]);
                let q = [-n[0], -n[1], 0.0];
                self.quad([at(ia, z + d), at(ib, z + d), at(ib, zb), at(ia, zb)], [q; 4]);
            }
        }
    }
    /// a bolt through a plate's face: a washer and a six-sided head
    fn bolt(&mut self, x: f32, y: f32, z: f32) {
        self.bar(FIXING, [x, y, z], [x, y, z - 0.0025], 0.015, 0.0145, 10, (false, true));
        self.bar(FIXING, [x, y, z - 0.0025], [x, y, z - 0.009], 0.0085, 0.008, 6, (false, true));
    }
    /// a post `h` high: near, capped and in a concrete collar
    fn post(&mut self, x: f32, z: f32, h: f32, r: f32, near: bool) {
        self.bar(GALV, [x, if near { -0.25 } else { 0.0 }, z], [x, h, z], r, r, if near { 14 } else { 4 }, (false, !near));
        if near {
            self.bar(GALV, [x, h - 0.02, z], [x, h, z], r + 0.004, r + 0.004, 14, (true, false));
            self.bar(GALV, [x, h, z], [x, h + 0.012, z], r + 0.004, r * 0.5, 14, (false, true));
            self.bar(CONCRETE, [x, -0.3, z], [x, 0.012, z], r * 4.0, r * 3.8, 14, (false, false));
            self.bar(CONCRETE, [x, 0.012, z], [x, 0.03, z], r * 3.8, r * 1.2, 14, (false, true));
        }
    }
    /// a saddle clamp round a post at height `y`, bolted to what is `reach` ahead of the post's middle
    fn clamp(&mut self, x: f32, y: f32, z: f32, r: f32, reach: f32) {
        self.bar(FIXING, [x, y - 0.02, z], [x, y + 0.02, z], r + 0.005, r + 0.005, 14, (true, true));
        for s in [-1.0f32, 1.0] {
            self.block(FIXING, [x + s * (r + 0.018), y, z - r * 0.35], [0.034, 0.04, 0.006]);
            let bx = x + s * (r + 0.022);
            self.bar(FIXING, [bx, y, z - reach], [bx, y, z - r * 0.35 + 0.02], 0.0055, 0.0055, 6, (false, true));
            self.bar(FIXING, [bx, y, z - r * 0.35 + 0.003], [bx, y, z - r * 0.35 + 0.012], 0.0105, 0.0105, 6, (false, true));
        }
    }
}

/// a convex outline with its corners rounded to radius `r`
fn rounded(p: &[P2], r: f32, seg: usize) -> Vec<P2> {
    let n = p.len();
    let mut out = Vec::with_capacity(n * (seg + 1));
    for i in 0..n {
        let (a, q, b) = (p[(i + n - 1) % n], p[i], p[(i + 1) % n]);
        let to = |t: P2| { let (x, y) = (t[0] - q[0], t[1] - q[1]); let l = x.hypot(y); [x / l, y / l] };
        let (u, v) = (to(a), to(b));
        let half = (u[0] * v[0] + u[1] * v[1]).clamp(-1.0, 1.0).acos() * 0.5;
        let t = r / half.tan();
        let m = [u[0] + v[0], u[1] + v[1]];
        let k = r / half.sin() / m[0].hypot(m[1]);
        let c = [q[0] + m[0] * k, q[1] + m[1] * k];
        let (d0, d1) = ([q[0] + u[0] * t - c[0], q[1] + u[1] * t - c[1]], [q[0] + v[0] * t - c[0], q[1] + v[1] * t - c[1]]);
        for s in 0..=seg {
            let f = s as f32 / seg as f32;
            let (x, y) = (d0[0] + (d1[0] - d0[0]) * f, d0[1] + (d1[1] - d0[1]) * f);
            let l = r / x.hypot(y).max(1e-9);
            out.push([c[0] + x * l, c[1] + y * l]);
        }
    }
    out
}
fn ngon(n: usize, r: f32, rot: f32, cy: f32) -> Vec<P2> {
    (0..n).map(|k| { let (s, c) = (rot + k as f32 / n as f32 * TAU).sin_cos(); [c * r, cy + s * r] }).collect()
}
fn rect(cx: f32, cy: f32, w: f32, h: f32) -> Vec<P2> {
    vec![[cx - w / 2.0, cy - h / 2.0], [cx + w / 2.0, cy - h / 2.0], [cx + w / 2.0, cy + h / 2.0], [cx - w / 2.0, cy + h / 2.0]]
}

/// a direction board's width, height and the height of its foot, of two ways out or fewer, and of three
/// (src/workers/game.worker.ts signsInto has the same for the collision)
pub const BOARDS: [[f32; 3]; 2] = [[2.4, 1.8, 2.1], [3.0, 2.25, 2.0]];
/// the overhead board's width, height, foot, how far its middle is from its mast
pub const OVERHEAD: [f32; 4] = [5.0, 2.0, 5.2, 5.1];
/// how much of a face layer's height (4:3) the overhead board's drawing takes
pub const OVERHEAD_V: f32 = OVERHEAD[1] / OVERHEAD[0] / 0.75;
/// a street name's plate: width, height, its middle's height
pub const NAME: [f32; 3] = [1.08, 0.18, 2.45];

/// shape `shape` at the near level or the far one: STRIDE floats a vertex, three a triangle
#[wasm_bindgen]
pub fn shape(shape: u32, near: bool) -> Vec<f32> {
    let mut m = M { v: Vec::new(), part: 0.0, plate: [0.0; 4], drawn: if shape == 7 { OVERHEAD_V } else { 1.0 } };
    let seg = if near { 5 } else { 1 };
    const R: f32 = 0.038;
    const D: f32 = 0.025;
    /// a plate on one post: its outline about (0, cy), uv over a square of side `s` whose top is at `top`
    fn single(m: &mut M, o: &[P2], cy: f32, s: f32, top: f32, rows: (f32, f32), half: f32, post: f32, near: bool) {
        let z = -0.002;
        m.post(0.0, D + R + 0.004, post, R, near);
        m.plate(o, [0.0, cy], z, D, near, [s, s, 0.0, top - rows.0], &|x, y| [0.5 - x / s, (top - y) / s]);
        if near {
            for y in [rows.0, rows.1] {
                m.block(BACK, [0.0, y, D - 0.012], [half * 2.0, 0.038, 0.022]);
                m.clamp(0.0, y, D + R + 0.004, R, R + 0.01);
                m.bolt(0.0, y, z);
            }
        }
    }
    match shape {
        0 => {
            let r = 0.41;
            single(&mut m, &rounded(&ngon(8, r, TAU / 16.0, 2.1), 0.02, if near { 3 } else { 1 }), 2.1, r * 2.0, 2.1 + r, (2.33, 1.87), 0.26, 2.42, near);
        }
        1 => {
            let (s, top) = (0.9, 2.5);
            let o = rounded(&[[0.0, top - s * 0.866], [s / 2.0, top], [-s / 2.0, top]], 0.035, seg);
            single(&mut m, &o, top - s * 0.32, s, top + 0.06 * s, (2.38, 2.05), 0.14, 2.46, near);
        }
        2 => single(&mut m, &ngon(if near { 40 } else { 14 }, 0.3, 0.0, 2.15), 2.15, 0.6, 2.45, (2.29, 2.01), 0.2, 2.42, near),
        3 => single(&mut m, &rounded(&rect(0.0, 2.45, 0.56, 0.56), 0.03, seg), 2.45, 0.56, 2.73, (2.62, 2.362), 0.24, 2.7, near),
        4 => {
            let ([w, h, y], r) = (NAME, 0.03);
            let cx = r + 0.02 + w / 2.0;
            m.post(0.0, 0.0, y + h / 2.0 + 0.09, r, near);
            for side in [-1.0f32, 1.0] {
                let z = side * 0.002;
                let o = if near { rect(cx, y, w, h) } else { rect(cx, y, w + 0.02, h + 0.02) };
                m.plate = [w, h, w * 0.5 - 0.035, 0.03];
                m.part = PRINT;
                for (i, j, k) in [(0, 1, 2), (0, 2, 3)] {
                    let q = [o[i], o[j], o[k]];
                    m.tri(q.map(|p| [p[0], p[1], z]), [[0.0, 0.0, side]; 3], q.map(|p| [(0.5 + side * (p[0] - cx) / w).clamp(0.0, 1.0), ((y + h / 2.0 - p[1]) / h).clamp(0.0, 1.0)]));
                }
                m.plate = [0.0; 4];
            }
            if near {
                // the angle iron round it, on both sides of the plate, and its two straps to the post
                for s in [-1.0f32, 1.0] {
                    m.block(ANGLE, [cx, y + s * (h / 2.0 + 0.001), 0.0], [w + 0.024, 0.014, 0.026]);
                    m.block(ANGLE, [cx + s * (w / 2.0 + 0.005), y, 0.0], [0.014, h + 0.016, 0.026]);
                    m.clamp(0.0, y + s * (h / 2.0 - 0.03), 0.0, r, 0.0);
                    m.block(ANGLE, [r + 0.012, y + s * (h / 2.0 - 0.03), 0.0], [0.03, 0.03, 0.008]);
                    for z in [-1.0f32, 1.0] {
                        m.bar(FIXING, [cx + s * (w / 2.0 - 0.035), y + h / 2.0 - 0.03, z * 0.002], [cx + s * (w / 2.0 - 0.035), y + h / 2.0 - 0.03, z * 0.007], 0.007, 0.005, 8, (false, true));
                        m.bar(FIXING, [cx + s * (w / 2.0 - 0.035), y - h / 2.0 + 0.03, z * 0.002], [cx + s * (w / 2.0 - 0.035), y - h / 2.0 + 0.03, z * 0.007], 0.007, 0.005, 8, (false, true));
                    }
                }
            }
        }
        5 | 6 => {
            let [w, h, foot] = BOARDS[shape as usize - 5];
            let (r, d, px, inset) = (0.046, 0.04, w * 0.32, h * 0.13);
            let (cy, zp) = (foot + h / 2.0, d + r + 0.03);
            for s in [-1.0f32, 1.0] { m.post(s * px, zp, foot + h - 0.05, r, near); }
            m.plate(&rounded(&rect(0.0, cy, w, h), 0.07, seg), [0.0, cy], -0.002, d, near, [w, h, px, inset], &|x, y| [0.5 - x / w, (foot + h - y) / h]);
            if near {
                for y in [foot + inset, cy, foot + h - inset] {
                    m.block(BACK, [0.0, y, d - 0.004], [w - 0.03, 0.05, 0.05]);
                    for s in [-1.0f32, 1.0] {
                        m.clamp(s * px, y, zp, r, r + 0.03);
                        m.bolt(s * px, y, -0.002);
                    }
                }
            }
        }
        7 => {
            let [w, h, foot, bx] = OVERHEAD;
            let (arms, z, d) = ([6.75f32, 5.7], -0.2, 0.05);
            let top = 7.5;
            m.bar(GALV, [0.0, if near { 0.03 } else { 0.0 }, 0.0], [0.0, top, 0.0], 0.175, 0.13, if near { 18 } else { 5 }, (false, true));
            for y in arms {
                let end = bx + w * 0.36;
                m.bar(GALV, [0.0, y, 0.0], [end, y + 0.05, 0.0], 0.085, 0.06, if near { 12 } else { 4 }, (false, true));
                if near {
                    m.block(GALV, [0.17, y, 0.0], [0.03, 0.34, 0.3]);
                    m.bar(GALV, [0.1, y, 0.0], [0.24, y, 0.0], 0.11, 0.11, 14, (false, true));
                }
            }
            let cy = foot + h / 2.0;
            m.plate(&rounded(&rect(bx, cy, w, h), 0.09, seg), [bx, cy], z, d, near, [w, h, w * 0.36, h * 0.13], &|x, y| [0.5 - (x - bx) / w, (foot + h - y) / h]);
            if near {
                // the uprights between the board and its arms, the flange with its bolts and gussets, the door in the mast
                for k in [-0.36f32, 0.0, 0.36] {
                    m.block(GALV, [bx + k * w, cy, z + d + 0.03], [0.07, h * 0.92, 0.06]);
                    for y in arms { m.clamp(bx + k * w, y, 0.0, 0.08, 0.1); }
                }
                for y in [foot + h * 0.13, cy, foot + h * 0.87] {
                    m.block(BACK, [bx, y, z + d - 0.01], [w - 0.04, 0.05, 0.04]);
                    for k in [-0.36f32, 0.0, 0.36] { m.bolt(bx + k * w, y, z); }
                }
                m.block(CONCRETE, [0.0, -0.09, 0.0], [0.8, 0.26, 0.8]);
                m.block(GALV, [0.0, 0.055, 0.0], [0.56, 0.028, 0.56]);
                for (sx, sz) in [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
                    let (x, z) = (sx * 0.22, sz * 0.22);
                    m.bar(FIXING, [x, 0.068, z], [x, 0.09, z], 0.026, 0.026, 6, (false, true));
                    m.bar(FIXING, [x, 0.09, z], [x, 0.13, z], 0.013, 0.013, 8, (false, true));
                }
                for k in 0..4 {
                    let (s, c) = (k as f32 * TAU / 4.0).sin_cos();
                    m.part = GALV;
                    for f in [-1.0f32, 1.0] {
                        let o = [-s * 0.006 * f, 0.0, c * 0.006 * f];
                        let p = |r: f32, y: f32| [c * r + o[0], y, s * r + o[2]];
                        m.tri([p(0.16, 0.07), p(0.27, 0.07), p(0.16, 0.27)], [[-s * f, 0.0, c * f]; 3], [[0.0; 2]; 3]);
                    }
                }
                m.block(GALV, [0.0, 0.95, 0.168], [0.13, 0.42, 0.012]);
            }
        }
        8 => {
            // a triangle point up over its plate, both printed from one square design (faces 'ramp')
            let (side, apex, q) = (0.9, 2.95, 1.25);
            let (base, top) = (apex - side * 0.866, apex + 0.02 * q);
            let o = rounded(&[[-side / 2.0, base], [side / 2.0, base], [0.0, apex]], 0.03, seg);
            single(&mut m, &o, base + side * 0.3, q, top, (base + 0.42, base + 0.12), 0.13, apex - 0.14, near);
            let (y0, y1) = (top - 0.96 * q, top - 0.7 * q);
            let p = rounded(&rect(0.0, (y0 + y1) / 2.0, 0.76 * q, y1 - y0), 0.02, seg);
            m.plate(&p, [0.0, (y0 + y1) / 2.0], -0.002, D, near, [q, q, 0.0, 0.83 * q], &|x, y| [0.5 - x / q, (top - y) / q]);
            if near {
                m.block(BACK, [0.0, (y0 + y1) / 2.0, D - 0.012], [0.8, 0.038, 0.022]);
                m.clamp(0.0, (y0 + y1) / 2.0, D + R + 0.004, R, R + 0.01);
            }
        }
        _ => {
            let (s, apex) = (0.9, 2.85);
            let base = apex - s * 0.866;
            let o = rounded(&[[-s / 2.0, base], [s / 2.0, base], [0.0, apex]], 0.035, seg);
            single(&mut m, &o, base + s * 0.3, s, apex + 0.06 * s, (base + 0.45, base + 0.1), 0.13, apex - 0.14, near);
        }
    }
    m.v
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_shape_is_whole_and_small_enough() {
        for near in [true, false] {
            for s in 0..10 {
                let v = shape(s, near);
                let t = v.len() / STRIDE / 3;
                println!("shape {s} near {near}: {t} triangles");
                assert!(v.iter().all(|x| x.is_finite()) && t > 8 && t < if near { 3200 } else { 120 });
                for p in v.chunks_exact(STRIDE) {
                    assert!((dot([p[3], p[4], p[5]], [p[3], p[4], p[5]]) - 1.0).abs() < 1e-3);
                    assert!(p[8] != PRINT || (p[6] > -0.01 && p[6] < 1.01 && p[7] > -0.01 && p[7] < 1.01), "shape {s}: uv {} {}", p[6], p[7]);
                }
            }
        }
    }
}
