//! What a footbridge is put together from: convex prisms of concrete, steel boxes and tubes, and see-through rail
//! panels. All in the structure's own axes, (u, v, h): u along it, v to its left, h up, which go out as three.js local
//! axes (u, h, -v).
use crate::conc::{cross, sub, unit, Conc};

pub type P = [f32; 3];
pub type C = [u8; 3];

/// the tint of concrete that is walked on
const DUST: C = [196, 178, 152];

#[inline]
fn out3(p: P) -> P {
    [p[0], p[2], -p[1]]
}
#[inline]
pub fn lerp(a: P, b: P, t: f32) -> P {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
#[inline]
pub fn dist(a: P, b: P) -> f32 {
    let d = sub(a, b);
    (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt()
}

/// Walks a convex prism between two matching rings: calls `f` with each face counter-clockwise from outside.
/// `skip`: bit i leaves out the side between points i and i + 1; bits 14 and 15 the caps at `a` and `b`.
fn prism(a: &[P], b: &[P], skip: u16, mut f: impl FnMut(&[P])) {
    let n = a.len();
    let mut c = [0.0f32; 3];
    for p in a.iter().chain(b) {
        for k in 0..3 {
            c[k] += p[k] / (2 * n) as f32;
        }
    }
    let mut face = |q: &mut [P]| {
        let nn = if q.len() == 4 { cross(sub(q[2], q[0]), sub(q[3], q[1])) } else { cross(sub(q[1], q[0]), sub(q[2], q[0])) };
        let m = sub(q[0], c);
        if nn[0] * m[0] + nn[1] * m[1] + nn[2] * m[2] < 0.0 {
            q.reverse();
        }
        f(q);
    };
    for i in 0..n {
        if skip >> i & 1 == 0 {
            let j = (i + 1) % n;
            face(&mut [a[i], a[j], b[j], b[i]]);
        }
    }
    for (r, bit) in [(a, 14), (b, 15)] {
        if skip >> bit & 1 == 0 {
            if n == 4 {
                face(&mut [r[0], r[1], r[2], r[3]]);
            } else {
                for i in 1..n - 1 {
                    face(&mut [r[0], r[i], r[i + 1]]);
                }
            }
        }
    }
}

/// a cross-section's place along a way: its middle in plan, and the way's left (longer than one at a mitred corner)
#[derive(Clone, Copy)]
pub struct Frame {
    pub p: [f32; 2],
    pub n: [f32; 2],
}

impl Frame {
    pub fn at(&self, o: f32, h: f32) -> P {
        [self.p[0] + self.n[0] * o, self.p[1] + self.n[1] * o, h]
    }
    /// the rectangle from `a` to `b` across and `h.0` to `h.1` up: its sides are 0 the bottom, 1 left, 2 the top, 3 right
    pub fn ring(&self, a: f32, b: f32, h: (f32, f32)) -> [P; 4] {
        [self.at(a, h.0), self.at(b, h.0), self.at(b, h.1), self.at(a, h.1)]
    }
}

pub struct Face {
    p: [P; 4],
    n: u8,
    tint: C,
    ground: f32,
    top: f32,
}

/// The concrete: faces kept with the heights their weathering needs, written out at the end in the concrete program's
/// vertices (High, Ultra) or in the road material's (Low, Medium: a colour and a texture layer).
#[derive(Default)]
pub struct Concrete {
    pub faces: Vec<Face>,
    /// the ground under the part being made, and its tint
    pub g: f32,
    pub tint: C,
}

impl Concrete {
    pub fn prism(&mut self, a: &[P], b: &[P], skip: u16) {
        let top = a.iter().chain(b).fold(f32::NEG_INFINITY, |m, p| m.max(p[2]));
        let (g, tint) = (self.g, self.tint);
        prism(a, b, skip, |q| {
            let mut p = [q[0]; 4];
            p[..q.len()].copy_from_slice(q);
            // (what is walked on lies under the red dust the feet and the wind bring up)
            let n = if q.len() == 4 { cross(sub(q[2], q[0]), sub(q[3], q[1])) } else { cross(sub(q[1], q[0]), sub(q[2], q[0])) };
            let tint = if n[2] > 0.95 * (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt() { DUST } else { tint };
            self.faces.push(Face { p, n: q.len() as u8, tint, ground: g, top });
        });
    }

    /// a box along a line in plan, its bottom and top at both ends
    pub fn beam(&mut self, a: [f32; 2], b: [f32; 2], w: f32, h0: (f32, f32), h1: (f32, f32), skip: u16) {
        let (ra, rb) = rings(a, b, w, h0, h1);
        self.prism(&ra, &rb, skip);
    }

    /// an upright prism of `sides`, from radius r0 at the foot to r1 at the top; `sx`, `sy` stretch it along and across
    pub fn column(&mut self, u: f32, v: f32, r0: f32, r1: f32, h0: f32, h1: f32, sides: usize) {
        let ring = |r: f32, h: f32| -> Vec<P> {
            (0..sides).map(|k| {
                let a = k as f32 / sides as f32 * std::f32::consts::TAU;
                [u + a.cos() * r, v + a.sin() * r, h]
            }).collect()
        };
        self.prism(&ring(r0, h0), &ring(r1, h1), 1 << 14);
    }

    /// an upright frustum with a rectangular plan, `l` along `d` by `w` across it
    #[allow(clippy::too_many_arguments)]
    pub fn block(&mut self, u: f32, v: f32, d: [f32; 2], l0: f32, w0: f32, l1: f32, w1: f32, h0: f32, h1: f32, skip: u16) {
        let ring = |l: f32, w: f32, h: f32| -> [P; 4] { plan(u, v, d, l, w, h) };
        self.prism(&ring(l0, w0, h0), &ring(l1, w1, h1), skip);
    }

    pub fn tris(&self) -> u32 {
        self.faces.iter().map(|f| f.n as u32 - 2).sum()
    }

    pub fn conc(&self, look: &[u8]) -> Conc {
        let mut c = Conc::new();
        c.reserve(self.faces.len() * 4, self.faces.len() * 6);
        for f in &self.faces {
            let p = [out3(f.p[0]), out3(f.p[1]), out3(f.p[2]), out3(f.p[3])];
            c.face(&p[..f.n as usize], [0.0; 3], look, f.tint, f.ground, f.top);
        }
        c
    }

    pub fn plain(&self, layer: u8) -> (Vec<f32>, Vec<u8>, Vec<u8>, Vec<u32>) {
        let n = self.faces.len();
        let (mut pos, mut col, mut idx) = (Vec::with_capacity(n * 12), Vec::with_capacity(n * 12), Vec::with_capacity(n * 6));
        for f in &self.faces {
            let v0 = (pos.len() / 3) as u32;
            for p in &f.p[..f.n as usize] {
                pos.extend_from_slice(&out3(*p));
                // (that concrete is near white: down to the grey of the concrete program's)
                col.extend([0, 1, 2].map(|i| (f.tint[i] as f32 * [0.66, 0.68, 0.7][i]) as u8));
            }
            idx.extend_from_slice(&[v0, v0 + 1, v0 + 2]);
            if f.n == 4 {
                idx.extend_from_slice(&[v0, v0 + 2, v0 + 3]);
            }
        }
        let lay = vec![layer; pos.len() / 3];
        (pos, col, lay, idx)
    }
}

/// the four corners of a rectangle in plan, `l` along `d` by `w` across
pub fn plan(u: f32, v: f32, d: [f32; 2], l: f32, w: f32, h: f32) -> [P; 4] {
    let n = [-d[1], d[0]];
    let at = |a: f32, b: f32| [u + d[0] * a * l * 0.5 + n[0] * b * w * 0.5, v + d[1] * a * l * 0.5 + n[1] * b * w * 0.5, h];
    [at(-1.0, -1.0), at(1.0, -1.0), at(1.0, 1.0), at(-1.0, 1.0)]
}

/// the rings of a box along a line: side 0 its bottom, 1 its left, 2 its top, 3 its right
fn rings(a: [f32; 2], b: [f32; 2], w: f32, h0: (f32, f32), h1: (f32, f32)) -> ([P; 4], [P; 4]) {
    let (du, dv) = (b[0] - a[0], b[1] - a[1]);
    let l = (du * du + dv * dv).sqrt().max(1e-6);
    let n = [-dv / l * w * 0.5, du / l * w * 0.5];
    let ring = |c: [f32; 2], h: (f32, f32)| [[c[0] - n[0], c[1] - n[1], h.0], [c[0] + n[0], c[1] + n[1], h.0], [c[0] + n[0], c[1] + n[1], h.1], [c[0] - n[0], c[1] - n[1], h.1]];
    (ring(a, h0), ring(b, h1))
}

/// Painted steel: a colour a vertex and its normal (boxes flat, tubes smooth).
#[derive(Default)]
pub struct Steel {
    pub pos: Vec<f32>,
    pub nor: Vec<i8>,
    pub col: Vec<u8>,
    pub idx: Vec<u32>,
    pub paint: C,
}

impl Steel {
    fn vert(&mut self, p: P, n: P, c: C) -> u32 {
        let i = (self.pos.len() / 3) as u32;
        self.pos.extend_from_slice(&out3(p));
        self.nor.extend(out3(n).map(|x| (x * 127.0) as i8));
        self.col.extend_from_slice(&c);
        i
    }

    fn face(&mut self, q: &[P], c: C) {
        let Some(n) = unit(if q.len() == 4 { cross(sub(q[2], q[0]), sub(q[3], q[1])) } else { cross(sub(q[1], q[0]), sub(q[2], q[0])) }) else { return };
        let i: Vec<u32> = q.iter().map(|p| self.vert(*p, n, c)).collect();
        self.idx.extend_from_slice(&[i[0], i[1], i[2]]);
        if q.len() == 4 {
            self.idx.extend_from_slice(&[i[0], i[2], i[3]]);
        }
    }

    pub fn shade(&self, k: f32) -> C {
        // (the paint is in linear light: `k` is how dark it looks)
        let k = k.powf(2.2);
        self.paint.map(|x| (x as f32 * k).min(255.0) as u8)
    }

    pub fn prism(&mut self, a: &[P], b: &[P], skip: u16, c: C) {
        prism(a, b, skip, |q| self.face(q, c));
    }

    pub fn beam(&mut self, a: [f32; 2], b: [f32; 2], w: f32, h0: (f32, f32), h1: (f32, f32), c: C) {
        let (ra, rb) = rings(a, b, w, h0, h1);
        self.prism(&ra, &rb, 0, c);
    }

    /// a square bar between two points anywhere, `w` across and `d` deep
    pub fn bar(&mut self, a: P, b: P, w: f32, d: f32, caps: bool, c: C) {
        let Some(t) = unit(sub(b, a)) else { return };
        let side = unit(cross([0.0, 0.0, 1.0], t)).unwrap_or([1.0, 0.0, 0.0]);
        let up = cross(t, side);
        let ring = |o: P| -> [P; 4] {
            [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)].map(|(s, r): (f32, f32)| {
                let (s, r) = (s * w * 0.5, r * d * 0.5);
                [o[0] + side[0] * s + up[0] * r, o[1] + side[1] * s + up[1] * r, o[2] + side[2] * s + up[2] * r]
            })
        };
        self.prism(&ring(a), &ring(b), if caps { 0 } else { 3 << 14 }, c);
    }

    /// an I-beam along a line: web and flanges
    pub fn ibeam(&mut self, a: [f32; 2], b: [f32; 2], w: f32, h0: (f32, f32), h1: (f32, f32), c: C) {
        self.beam(a, b, 0.03, h0, h1, c);
        let t = 0.04;
        self.beam(a, b, w, (h0.0, h0.0 + t), (h1.0, h1.0 + t), c);
        self.beam(a, b, w, (h0.1 - t, h0.1), (h1.1 - t, h1.1), c);
    }

    /// a round plate at `o` that faces along `d`
    pub fn disc(&mut self, o: P, d: P, r: f32, sides: usize, c: C) {
        let Some(t) = unit(d) else { return };
        let n1 = unit([-t[1], t[0], 0.0]).unwrap_or([1.0, 0.0, 0.0]);
        let n2 = cross(t, n1);
        let m = self.vert(o, t, c);
        for s in 0..=sides {
            let a = s as f32 / sides as f32 * std::f32::consts::TAU;
            let v = self.vert([0, 1, 2].map(|i| o[i] + (n1[i] * a.cos() + n2[i] * a.sin()) * r), t, c);
            if s > 0 { self.idx.extend_from_slice(&[m, v - 1, v]); }
        }
    }

    /// a round tube along a line of points
    pub fn tube(&mut self, pts: &[P], r: f32, sides: usize, c: C) {
        let mut prev = 0u32;
        for k in 0..pts.len() {
            let Some(t) = unit(sub(pts[(k + 1).min(pts.len() - 1)], pts[k.saturating_sub(1)])) else { continue };
            let n1 = unit([-t[1], t[0], 0.0]).unwrap_or([1.0, 0.0, 0.0]);
            let n2 = cross(t, n1);
            let first = (self.pos.len() / 3) as u32;
            for s in 0..sides {
                let a = s as f32 / sides as f32 * std::f32::consts::TAU;
                let n = [0, 1, 2].map(|i| n1[i] * a.cos() + n2[i] * a.sin());
                self.vert([0, 1, 2].map(|i| pts[k][i] + n[i] * r), n, c);
            }
            if k > 0 {
                for s in 0..sides as u32 {
                    let s2 = (s + 1) % sides as u32;
                    self.idx.extend_from_slice(&[prev + s, prev + s2, first + s2, prev + s, first + s2, first + s]);
                }
            }
            prev = first;
        }
    }
}

/// The rails' see-through parts: panels of upright bars (kind 0) or of welded mesh (kind 1), drawn by the rail
/// program (src/roads/structures.ts): a place along the panel and up it in metres, and the kind.
#[derive(Default)]
pub struct Panels {
    pub pos: Vec<f32>,
    pub nor: Vec<i8>,
    pub uvk: Vec<f32>,
    pub col: Vec<u8>,
    pub idx: Vec<u32>,
}

impl Panels {
    pub fn quad(&mut self, a: P, b: P, h: f32, along: f32, kind: f32, c: C) {
        let l = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
        if l < 1e-3 {
            return;
        }
        let n = out3([-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0.0]).map(|x| (x * 127.0) as i8);
        let i = (self.pos.len() / 3) as u32;
        for (p, up, s) in [(a, 0.0, along), (b, 0.0, along + l), (b, h, along + l), (a, h, along)] {
            self.pos.extend_from_slice(&out3([p[0], p[1], p[2] + up]));
            self.nor.extend_from_slice(&n);
            self.uvk.extend_from_slice(&[s, up, kind]);
            self.col.extend_from_slice(&c);
        }
        self.idx.extend_from_slice(&[i, i + 1, i + 2, i, i + 2, i + 3]);
    }
}
