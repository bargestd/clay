//! Solids for the trains: boxes with their edges taken off, turned parts, bars and hoses along a line, plates cut to an
//! outline, springs. Everything goes into one `Solid`: places, normals, and four bytes a corner (paint, the part that
//! moves it, a picture's u and v). x along the car to its cab, y to its left, z up from the rails.
use std::f32::consts::{PI, TAU};

pub type V3 = [f32; 3];
pub fn add(a: V3, b: V3) -> V3 { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
pub fn sub(a: V3, b: V3) -> V3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
pub fn mul(a: V3, k: f32) -> V3 { [a[0] * k, a[1] * k, a[2] * k] }
pub fn dot(a: V3, b: V3) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
pub fn cross(a: V3, b: V3) -> V3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
pub fn unit(a: V3) -> V3 { let l = dot(a, a).sqrt(); if l > 1e-12 { mul(a, 1.0 / l) } else { [0.0, 0.0, 1.0] } }

#[derive(Default)]
pub struct Solid { pub p: Vec<f32>, pub n: Vec<f32>, pub a: Vec<u8>, pub i: Vec<u32>, /** sides of a round part of 10 cm, and whether edges are taken off */ pub fine: u32, pub part: u8 }

impl Solid {
    pub fn new(fine: u32) -> Self { Solid { fine, ..Default::default() } }
    pub fn count(&self) -> u32 { (self.p.len() / 3) as u32 }
    pub fn v(&mut self, p: V3, n: V3, id: u8, uv: [u8; 2]) -> u32 {
        let k = self.count();
        self.p.extend_from_slice(&p); self.n.extend_from_slice(&n); self.a.extend_from_slice(&[id, self.part, uv[0], uv[1]]);
        k
    }
    pub fn tri(&mut self, a: u32, b: u32, c: u32) { self.i.extend_from_slice(&[a, b, c]); }
    /** a flat face with corners in order round it, counter-clockwise from its outside */
    pub fn face(&mut self, q: &[V3], id: u8) {
        let n = unit(cross(sub(q[1], q[0]), sub(q[2], q[0])));
        let b = self.count();
        for &p in q { self.v(p, n, id, [0, 0]); }
        for k in 1..q.len() as u32 - 1 { self.tri(b, b + k, b + k + 1); }
    }
    /** a picture's cell on a flat face (corners from its bottom left, as it is read); uv in 255ths: left, top, right, bottom */
    pub fn picture(&mut self, q: [V3; 4], id: u8, c: [u8; 4]) {
        let n = unit(cross(sub(q[1], q[0]), sub(q[2], q[0])));
        let uv = [[c[0], c[3]], [c[2], c[3]], [c[2], c[1]], [c[0], c[1]]];
        let b = self.count();
        for k in 0..4 { self.v(q[k], n, id, uv[k]); }
        self.tri(b, b + 1, b + 2); self.tri(b, b + 2, b + 3);
    }
    /** a box, its edges taken off by `r` (0, or a coarse level: sharp) */
    pub fn cuboid(&mut self, lo: V3, hi: V3, r: f32, id: u8) { self.cuboid_at([1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0], [0.0; 3], lo, hi, r, id); }
    #[allow(clippy::too_many_arguments)]
    pub fn cuboid_at(&mut self, ex: V3, ey: V3, ez: V3, o: V3, lo: V3, hi: V3, r: f32, id: u8) {
        let r = if self.fine < 16 { 0.0 } else { r.min((hi[0] - lo[0]) * 0.5).min((hi[1] - lo[1]) * 0.5).min((hi[2] - lo[2]) * 0.5) };
        let w = |p: V3| add(o, add(mul(ex, p[0]), add(mul(ey, p[1]), mul(ez, p[2]))));
        let wn = |p: V3| add(mul(ex, p[0]), add(mul(ey, p[1]), mul(ez, p[2])));
        // (each face's four corners, drawn in by r; the bevels between them share the faces' own normals, so an edge shades round)
        let mut id_of = [[0u32; 8]; 3];
        for ax in 0..3 { for c in 0..8 {
            let s = [c & 1, c >> 1 & 1, c >> 2 & 1];
            let mut p = [0.0; 3];
            for k in 0..3 { p[k] = if s[k] == 1 { hi[k] - if k == ax { 0.0 } else { r } } else { lo[k] + if k == ax { 0.0 } else { r } }; }
            let mut n = [0.0; 3]; n[ax] = if s[ax] == 1 { 1.0 } else { -1.0 };
            id_of[ax][c] = self.v(w(p), wn(n), id, [0, 0]);
        } }
        for ax in 0..3 { let (b, c) = ((ax + 1) % 3, (ax + 2) % 3); for s in 0..2 {
            let q = |i: usize, j: usize| id_of[ax][(s << ax) | (i << b) | (j << c)];
            let (a0, a1, a2, a3) = (q(0, 0), q(1, 0), q(1, 1), q(0, 1));
            if s == 1 { self.tri(a0, a1, a2); self.tri(a0, a2, a3); } else { self.tri(a0, a2, a1); self.tri(a0, a3, a2); }
        } }
        if r <= 0.0 { return; }
        for ax in 0..3 { let (b, c) = ((ax + 1) % 3, (ax + 2) % 3); for i in 0..2 { for j in 0..2 {
            let at = |f: usize, e: usize| id_of[f][(e << ax) | (i << b) | (j << c)];
            let (p, q, s, t) = (at(b, 0), at(b, 1), at(c, 1), at(c, 0));
            if (i + j) & 1 == 0 { self.tri(p, s, q); self.tri(p, t, s); } else { self.tri(p, q, s); self.tri(p, s, t); }
        } } }
        for c in 0..8usize { let (a, b, d) = (id_of[0][c], id_of[1][c], id_of[2][c]);
            if c.count_ones() & 1 == 1 { self.tri(a, b, d); } else { self.tri(a, d, b); } }
    }
    fn sides(&self, r: f32) -> usize { ((self.fine as f32 * (r / 0.1).powf(0.4)) as usize).clamp(if self.fine < 6 { 4 } else { 5 }, 40) }
    /** a turned part: (distance along the axis, radius) from one end to the other; a sharp edge where a point is given twice */
    pub fn lathe(&mut self, o: V3, axis: V3, prof: &[[f32; 2]], id: u8) {
        let rmax = prof.iter().fold(0.0f32, |m, p| m.max(p[1]));
        let (z, n) = (unit(axis), self.sides(rmax));
        let x = unit(cross(if z[2].abs() < 0.9 { [0.0, 0.0, 1.0] } else { [1.0, 0.0, 0.0] }, z));
        let y = cross(z, x);
        for k in 1..prof.len() {
            let (a, b) = (prof[k - 1], prof[k]);
            let (dh, dr) = (b[0] - a[0], b[1] - a[1]);
            let l = (dh * dh + dr * dr).sqrt();
            if l < 1e-6 { continue; }
            // (flat shaded along the profile, round about the axis: machined parts have edges)
            let (nz, nr) = (-dr / l, dh / l);
            let base = self.count();
            for j in 0..=n {
                let t = TAU * j as f32 / n as f32;
                let d = add(mul(x, t.cos()), mul(y, t.sin()));
                let nn = add(mul(d, nr), mul(z, nz));
                self.v(add(o, add(mul(z, a[0]), mul(d, a[1]))), nn, id, [0, 0]);
                self.v(add(o, add(mul(z, b[0]), mul(d, b[1]))), nn, id, [0, 0]);
            }
            for j in 0..n as u32 { let q = base + j * 2;
                if a[1] > 1e-6 { self.tri(q, q + 2, q + 1); }
                if b[1] > 1e-6 { self.tri(q + 1, q + 2, q + 3); } }
        }
    }
    /** a cylinder with its ends */
    pub fn rod(&mut self, a: V3, b: V3, r: f32, id: u8) { let d = sub(b, a); let l = dot(d, d).sqrt(); self.lathe(a, d, &[[0.0, 0.0], [0.0, r], [l, r], [l, 0.0]], id); }
    /** a bar or hose along a line, round, its corners shared (smooth) */
    pub fn tube(&mut self, line: &[V3], r: f32, id: u8) {
        let n = self.sides(r).min(12);
        let mut x: V3 = [0.0; 3];
        let base = self.count();
        for k in 0..line.len() {
            let t = unit(sub(line[(k + 1).min(line.len() - 1)], line[k.max(1) - 1]));
            if k == 0 { x = unit(cross(if t[2].abs() < 0.9 { [0.0, 0.0, 1.0] } else { [1.0, 0.0, 0.0] }, t)); }
            x = unit(sub(x, mul(t, dot(x, t))));
            let y = cross(t, x);
            for j in 0..n { let a = TAU * j as f32 / n as f32; let d = add(mul(x, a.cos()), mul(y, a.sin())); self.v(add(line[k], mul(d, r)), d, id, [0, 0]); }
        }
        for k in 0..line.len() as u32 - 1 { for j in 0..n as u32 {
            let (a, b) = (base + k * n as u32 + j, base + k * n as u32 + (j + 1) % n as u32);
            self.tri(a, b, b + n as u32); self.tri(a, b + n as u32, a + n as u32);
        } }
    }
    /** a coil spring standing at `o` */
    pub fn spring(&mut self, o: V3, h: f32, r: f32, wire: f32, turns: f32, id: u8) {
        if self.fine < 12 { self.lathe(o, [0.0, 0.0, 1.0], &[[0.0, r], [h, r]], id); return; }
        let n = (turns * 12.0) as usize;
        let l: Vec<V3> = (0..=n).map(|k| { let t = k as f32 / n as f32; let a = t * turns * TAU; [o[0] + r * a.cos(), o[1] + r * a.sin(), o[2] + wire + (h - 2.0 * wire) * t] }).collect();
        self.tube(&l, wire, id);
    }
    /** a plate cut to an outline in x and z (counter-clockwise seen from y below, i.e. x right, z up), from y0 to y1 */
    pub fn plate(&mut self, q: &[[f32; 2]], y0: f32, y1: f32, id: u8) {
        let (y0, y1) = (y0.min(y1), y0.max(y1));
        let t = ears(q);
        for (y, s) in [(y0, true), (y1, false)] {
            let b = self.count();
            for p in q { self.v([p[0], y, p[1]], [0.0, if s { -1.0 } else { 1.0 }, 0.0], id, [0, 0]); }
            for c in t.chunks(3) { if s { self.tri(b + c[0], b + c[1], b + c[2]) } else { self.tri(b + c[0], b + c[2], b + c[1]) } }
        }
        for k in 0..q.len() { let (a, b) = (q[k], q[(k + 1) % q.len()]);
            self.face(&[[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], id); }
        // (that face's outside: the outline runs counter-clockwise, so its outside is to the right of a to b)
    }
    /** a half-round of `n` bolts on a circle about y at `o` */
    pub fn bolts(&mut self, o: V3, out: f32, ring: f32, n: usize, r: f32, id: u8) {
        if self.fine < 12 { return; }
        let keep = self.fine; self.fine = 12;
        for k in 0..n { let a = TAU * k as f32 / n as f32 + PI / n as f32; self.rod([o[0] + ring * a.cos(), o[1], o[2] + ring * a.sin()], [o[0] + ring * a.cos(), o[1] + out, o[2] + ring * a.sin()], r, id); }
        self.fine = keep;
    }
}

/** triangles of a simple outline, counter-clockwise, by its ears */
pub fn ears(q: &[[f32; 2]]) -> Vec<u32> {
    let mut l: Vec<u32> = (0..q.len() as u32).collect();
    let mut out = Vec::new();
    let c = |a: u32, b: u32, d: u32| { let (a, b, d) = (q[a as usize], q[b as usize], q[d as usize]); (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) };
    while l.len() > 3 {
        let n = l.len();
        let k = (0..n).find(|&k| { let (a, b, d) = (l[(k + n - 1) % n], l[k], l[(k + 1) % n]);
            c(a, b, d) > 1e-9 && l.iter().all(|&p| p == a || p == b || p == d || !(c(a, b, p) >= 0.0 && c(b, d, p) >= 0.0 && c(d, a, p) >= 0.0)) }).unwrap_or(0);
        out.extend_from_slice(&[l[(k + n - 1) % n], l[k], l[(k + 1) % n]]);
        l.remove(k);
    }
    out.extend_from_slice(&l);
    out
}
