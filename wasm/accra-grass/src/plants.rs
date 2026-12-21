//! The plants that grow in the grass, ported from src/grass/plants.ts (which says what each is and how its vertices are
//! laid out), the same order of work and of seeded numbers, so the same plants (tools/grass/portcheck.mjs).
use crate::make::Rng;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

type V3 = [f64; 3];
#[inline] fn add(a: V3, b: V3) -> V3 { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
#[inline] fn mul(a: V3, k: f64) -> V3 { [a[0] * k, a[1] * k, a[2] * k] }
#[inline] fn cross(a: V3, b: V3) -> V3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
#[inline] fn lerp3(a: V3, b: V3, t: f64) -> V3 { [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] }
/// Math.hypot of three (V8's: over the largest, the rounding carried along)
fn hypot3(a: V3) -> f64 {
    let m = a[0].abs().max(a[1].abs()).max(a[2].abs());
    if m == 0.0 { return 0.0; }
    let (mut sum, mut comp) = (0.0f64, 0.0f64);
    for x in a { let n = x.abs() / m; let s = n * n - comp; let p = sum + s; comp = (p - sum) - s; sum = p; }
    sum.sqrt() * m
}
fn norm(a: V3) -> V3 { let l = hypot3(a); let l = if l == 0.0 { 1.0 } else { l }; [a[0] / l, a[1] / l, a[2] / l] }
fn jround(x: f64) -> f64 { (x + 0.5).floor() }
/// an sRGB hex as linear light
fn lin(c: u32) -> V3 {
    [c >> 16, c >> 8 & 255, c & 255].map(|v| { let x = v as f64 / 255.0; if x <= 0.04045 { x / 12.92 } else { ((x + 0.055) / 1.055).powf(2.4) } })
}
/// a leaf's or stem's colour (brought to the blades' brightness), and a flower part's own
fn g(h: u32) -> V3 { mul(lin(h), 2.1) }
const LEAF: f64 = 0.0;
const PETAL: f64 = 1.0;
const OWN: f64 = 0.5;

/// (lift: how far the normals lean up, so a leaf's back is lit as its front; the plume's fine bristles, seen edge on and
/// from below, most of all)
struct Builder { p: Vec<f64>, c: Vec<f64>, s: Vec<f64>, i: Vec<u16>, h: f64, lift: f64 }
impl Builder {
    fn v(&mut self, at: V3, col: V3, kind: f64) -> usize {
        self.p.extend_from_slice(&at);
        self.c.extend_from_slice(&[col[0], col[1], col[2], kind]);
        self.s.push((at[1] / self.h.max(0.05)).max(0.0).min(1.0).powf(1.3));
        self.p.len() / 3 - 1
    }
    fn tri(&mut self, a: usize, b: usize, c: usize) { self.i.extend_from_slice(&[a as u16, b as u16, c as u16]); }
}

struct Leaf<'a> { shape: &'a dyn Fn(f64) -> f64, segs: usize, fold: f64, droop: f64, base: V3, tip: V3, vein: f64, kind: f64 }

#[allow(clippy::too_many_arguments)]
fn leaf(b: &mut Builder, o: V3, dir: V3, side: V3, len: f64, wid: f64, l: Leaf) {
    let (d, sd, segs) = (norm(dir), norm(side), l.segs);
    let (mut at, mut dd) = (o, d);
    let mut prev: [usize; 3] = [0; 3];
    let mut rows: Vec<[usize; 3]> = Vec::with_capacity(segs + 1);
    for k in 0..=segs {
        let t = k as f64 / segs as f64;
        if k > 0 {
            let ang = l.droop / segs as f64;
            let dn = norm(cross(dd, sd));
            dd = norm(add(mul(dd, ang.cos()), mul(dn, -ang.sin())));
            at = add(at, mul(dd, len / segs as f64));
        }
        let (w, n) = ((l.shape)(t) * wid * 0.5, norm(cross(sd, dd)));
        let col = lerp3(l.base, l.tip, t);
        let (edge, vein, lift) = (mul(col, 0.86), mul(col, l.vein), l.fold * w);
        prev[0] = b.v(add(add(at, mul(sd, -w)), mul(n, -lift)), edge, l.kind);
        prev[1] = b.v(at, vein, l.kind);
        prev[2] = b.v(add(add(at, mul(sd, w)), mul(n, -lift)), edge, l.kind);
        rows.push(prev);
    }
    for k in 0..segs {
        let ([l0, m0, r0], [l1, m1, r1]) = (rows[k], rows[k + 1]);
        b.tri(l0, m0, l1); b.tri(l1, m0, m1); b.tri(m0, r0, m1); b.tri(m1, r0, r1);
    }
}

fn frame(n: V3) -> (V3, V3) {
    let u = norm(cross(n, if n[1].abs() > 0.9 { [1., 0., 0.] } else { [0., 1., 0.] }));
    (u, cross(n, u))
}

fn stem(b: &mut Builder, pts: &[V3], r0: f64, r1: f64, c0: V3, c1: V3) {
    const SIDES: usize = 3;
    let mut prev: Option<[usize; SIDES]> = None;
    for k in 0..pts.len() {
        let t = k as f64 / (pts.len() - 1) as f64;
        let (a, z) = (pts[k.max(1) - 1], pts[(k + 1).min(pts.len() - 1)]);
        let (u, w) = frame(norm([z[0] - a[0], z[1] - a[1], z[2] - a[2]]));
        let r = r0 + (r1 - r0) * t;
        let mut ring = [0; SIDES];
        for (s, o) in ring.iter_mut().enumerate() {
            let th = s as f64 / SIDES as f64 * PI * 2.0;
            *o = b.v(add(pts[k], add(mul(u, th.cos() * r), mul(w, th.sin() * r))), lerp3(c0, c1, t), LEAF);
        }
        if let Some(p) = prev { for s in 0..SIDES { let s1 = (s + 1) % SIDES; b.tri(p[s], ring[s], p[s1]); b.tri(p[s1], ring[s], ring[s1]); } }
        prev = Some(ring);
    }
}

fn curve(o: V3, dir: V3, len: f64, n: usize, bend: V3) -> Vec<V3> {
    let (mut pts, mut d, mut at) = (vec![o], norm(dir), o);
    for _ in 0..n { d = norm(add(d, bend)); at = add(at, mul(d, len / n as f64)); pts.push(at); }
    pts
}

#[allow(clippy::too_many_arguments)]
fn flower(b: &mut Builder, c: V3, nrm: V3, r: f64, n: usize, petal: &dyn Fn(f64) -> f64, eye: Option<V3>, cup: f64, segs: usize, phase: f64) {
    let nn = norm(nrm);
    let (u, w) = frame(nn);
    for k in 0..n {
        let th = (k as f64 + phase) / n as f64 * PI * 2.0;
        let out = add(mul(u, th.cos()), mul(w, th.sin()));
        let (dir, side) = (norm(add(out, mul(nn, cup))), norm(cross(nn, out)));
        leaf(b, add(c, mul(out, r * 0.12)), dir, side, r, r * 0.9, Leaf { shape: petal, segs, fold: 0.1, droop: -cup * 0.4, base: [0.85, 0., 0.], tip: [1., 0., 0.], vein: 1.0, kind: PETAL });
    }
    if let Some(e) = eye { disc(b, add(c, mul(nn, r * 0.08)), nrm, r * 0.28, 6, e); }
}

fn disc(b: &mut Builder, c: V3, nrm: V3, r: f64, sides: usize, col: V3) {
    let nn = norm(nrm);
    let (u, w) = frame(nn);
    let mid = b.v(add(c, mul(nn, r * 0.35)), col, OWN);
    for s in 0..sides { let th = s as f64 / sides as f64 * PI * 2.0; b.v(add(c, add(mul(u, th.cos() * r), mul(w, th.sin() * r))), mul(col, 0.8), OWN); }
    for s in 0..sides { b.tri(mid, mid + 1 + s, mid + 1 + (s + 1) % sides); }
}

fn puff(b: &mut Builder, c: V3, r: f64, spikes: usize, g: &mut Rng) {
    let col = [1., 0., 0.];
    for _ in 0..spikes {
        let z = g.next() * 2.0 - 1.0;
        let th = g.next() * PI * 2.0;
        let s = (1.0 - z * z).sqrt();
        let d = norm([s * th.cos(), z.abs() * 0.8 + 0.2, s * th.sin()]);
        let (u, _) = frame(d);
        let w = r * 0.16;
        let a = b.v(add(c, mul(u, -w)), mul(col, 0.8), PETAL);
        let q = b.v(add(c, mul(u, w)), mul(col, 0.8), PETAL);
        let t = b.v(add(c, mul(d, r)), col, PETAL);
        b.tri(a, q, t);
    }
}

fn trumpet(b: &mut Builder, c: V3, dir: V3, len: f64, r: f64, sides: usize, throat: V3) {
    let d = norm(dir);
    let (u, w) = frame(d);
    let mouth = add(c, mul(d, len));
    let first = b.p.len() / 3;
    for s in 0..sides {
        let th = s as f64 / sides as f64 * PI * 2.0;
        let o = add(mul(u, th.cos()), mul(w, th.sin()));
        b.v(add(c, mul(o, r * 0.18)), throat, OWN);
        b.v(add(add(mouth, mul(o, r)), mul(d, -r * 0.15)), [1., 0., 0.], PETAL);
    }
    let (i, o) = (|s: usize| first + s * 2, |s: usize| first + s * 2 + 1);
    for s in 0..sides { let s1 = (s + 1) % sides; b.tri(i(s), o(s), i(s1)); b.tri(i(s1), o(s), o(s1)); }
}

// leaf outlines
fn ovate(t: f64) -> f64 { (PI * (t * 0.95 + 0.04).min(1.0)).sin().powf(0.8) * (1.0 - 0.25 * t) }
fn lance(t: f64) -> f64 { (PI * (t * 0.97 + 0.02).min(1.0)).sin().powf(1.2) }
fn toothed(k: f64) -> impl Fn(f64) -> f64 { move |t| ovate(t) * (1.0 - 0.16 * (t * PI * k).sin().abs()) }
fn heart(t: f64) -> f64 { (if t < 0.25 { 0.75 + t } else { 1.0 }) * (PI * (0.15 + t * 0.85).min(1.0)).sin().powf(0.7) }
fn tri(t: f64) -> f64 { ((1.0 - t) * 1.6).min(1.0) * (0.35 + t * 2.4).min(1.0) }
fn pinnate(k: f64) -> impl Fn(f64) -> f64 { move |t| (0.55 + 0.45 * (t * PI * k).sin().abs()) * ((1.0 - t) * 3.0).min(1.0) * (0.3 + t * 4.0).min(1.0) }
fn ray(t: f64) -> f64 { (t * 3.0 + 0.25).min(1.0) * (1.0 - 0.35 * (t * PI * 3.0).sin().abs()) * (if t > 0.85 { (1.0 - t) / 0.15 * 0.6 + 0.4 } else { 1.0 }) }
fn round_petal(t: f64) -> f64 { (PI * (0.1 + t * 0.9).min(1.0)).sin().powf(0.6) }

/// One kind's model (PLANT_KINDS' order), near (lod 0) or far (lod 1), a plant of height h (m). Each array is taken once.
#[wasm_bindgen]
pub struct Plant { pos: Vec<f32>, nrm: Vec<i8>, col: Vec<u8>, sway: Vec<u8>, index: Vec<u16> }
#[wasm_bindgen]
impl Plant {
    #[wasm_bindgen(constructor)]
    pub fn new(kind: u32, lod: u32, h: f64, seed: u32) -> Plant {
        let mut b = Builder { p: Vec::new(), c: Vec::new(), s: Vec::new(), i: Vec::new(), h, lift: if kind == 7 { 2.5 } else { 0.6 } };
        grow(&mut b, kind, lod > 0, h, &mut Rng::new(seed.wrapping_mul(7919).wrapping_add(kind * 104729).wrapping_add(lod)));
        b.mesh()
    }
    pub fn pos(&mut self) -> Vec<f32> { std::mem::take(&mut self.pos) }
    pub fn nrm(&mut self) -> Vec<i8> { std::mem::take(&mut self.nrm) }
    pub fn col(&mut self) -> Vec<u8> { std::mem::take(&mut self.col) }
    pub fn sway(&mut self) -> Vec<u8> { std::mem::take(&mut self.sway) }
    pub fn index(&mut self) -> Vec<u16> { std::mem::take(&mut self.index) }
}
impl Builder {
    fn mesh(self) -> Plant {
        let n = self.p.len() / 3;
        let at = |i: u16| { let k = i as usize * 3; [self.p[k], self.p[k + 1], self.p[k + 2]] };
        // (added up in single precision, as the TypeScript's Float32Array did)
        let mut acc = vec![0f32; n * 3];
        for t in self.i.chunks_exact(3) {
            let (a, b, c) = (at(t[0]), at(t[1]), at(t[2]));
            let f = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
            for &k in t { for j in 0..3 { let o = &mut acc[k as usize * 3 + j]; *o = (*o as f64 + f[j]) as f32; } }
        }
        let (mut nrm, mut col) = (Vec::with_capacity(n * 3), Vec::with_capacity(n * 4));
        for k in 0..n {
            let u = norm([acc[k * 3] as f64, acc[k * 3 + 1] as f64, acc[k * 3 + 2] as f64]);
            for x in norm([u[0], u[1].abs() + self.lift, u[2]]) { nrm.push(jround(x * 127.0) as i8); }
            for j in 0..3 { col.push(jround(self.c[k * 4 + j].max(0.0).min(1.0) * 255.0) as u8); }
            let f = self.c[k * 4 + 3];
            col.push(if f == OWN { 128 } else if f > 0.0 { 255 } else { 0 });
        }
        Plant { pos: self.p.iter().map(|&x| x as f32).collect(), nrm, col, sway: self.s.iter().map(|&x| jround(x * 255.0) as u8).collect(), index: self.i }
    }
}

/// a leaf's usual ways: folded a quarter, its midrib a little lighter
fn lf(shape: &dyn Fn(f64) -> f64, segs: usize, droop: f64, base: u32, tip: u32) -> Leaf<'_> { Leaf { shape, segs, fold: 0.25, droop, base: g(base), tip: g(tip), vein: 1.18, kind: LEAF } }
/// the point a share of the way along a stem (Math.round, held to its last)
fn along(pts: &[V3], f: f64) -> V3 { pts[(jround(f * (pts.len() - 1) as f64) as usize).min(pts.len() - 1)] }

fn grow(b: &mut Builder, kind: u32, far: bool, h: f64, q: &mut Rng) {
    const TAU: f64 = PI * 2.0;
    let segs = if far { 1 } else { 3 };
    let pick = |f: usize, n: usize| if far { f } else { n };
    let leaf_n = |n: usize| if far { (jround(n as f64 / 3.0) as usize).max(2) } else { n };
    let lk = if far { 1.45 } else { 1.0 };
    match kind {
        0 => { // coat buttons
            let n = leaf_n(6);
            for k in 0..n {
                let th = k as f64 / n as f64 * PI * 2.0 + q.r(-0.3, 0.3);
                let out = [th.cos(), 0.0, th.sin()];
                let d = add(out, [0.0, q.r(0.3, 0.6), 0.0]);
                let len = q.r(0.05, 0.07) * lk;
                leaf(b, [0.0, 0.005, 0.0], d, [-out[2], 0.0, out[0]], len, 0.03 * lk, lf(&toothed(5.0), segs, 0.5, 0x2c4416, 0x4a6324));
            }
            for _ in 0..pick(2, 3) {
                let th = q.r(0.0, TAU);
                let lean = [th.cos() * 0.35, 1.0, th.sin() * 0.35];
                let pts = curve([0.0, 0.005, 0.0], lean, h * q.r(0.75, 1.0), pick(2, 4), [0.0, 0.05, 0.0]);
                let top = pts[pts.len() - 1];
                if far { stem(b, &[pts[0], top], 0.002, 0.0016, g(0x46592a), g(0x5b6a32)); } else { stem(b, &pts, 0.0016, 0.0012, g(0x46592a), g(0x5b6a32)); }
                flower(b, top, [lean[0] * 0.8, 1.0, lean[2] * 0.8], 0.013, pick(4, 5), &ray, Some(lin(0xe2b422)), 0.15, pick(1, 2), 0.0);
            }
        }
        1 => { // sensitive plant
            let n = pick(3, 4);
            for k in 0..n {
                let th = k as f64 / n as f64 * PI * 2.0 + q.r(-0.4, 0.4);
                let pts = curve([0.0, 0.01, 0.0], [th.cos(), 0.25, th.sin()], q.r(0.22, 0.35), pick(2, 4), [0.0, 0.06, 0.0]);
                stem(b, &pts, 0.002, 0.0014, g(0x5a2418), g(0x6e3020));
                let leaves = pick(1, 3);
                for j in 1..=leaves {
                    let at = along(&pts, j as f64 / (leaves as f64 + 0.5));
                    let pinnae = pick(2, 3);
                    for i in 0..pinnae {
                        let a = th + (i as f64 - (pinnae as f64 - 1.0) / 2.0) * 0.45;
                        let d = [a.cos(), q.r(0.5, 0.9), a.sin()];
                        let len = q.r(0.045, 0.06) * lk;
                        leaf(b, add(at, [0.0, 0.03, 0.0]), d, [-a.sin(), 0.0, a.cos()], len, 0.016 * lk,
                            Leaf { fold: 0.05, ..lf(&pinnate(if far { 3.0 } else { 7.0 }), pick(1, 4), 0.35, 0x2e4a1c, 0x476628) });
                    }
                }
                if k % 2 == 0 { puff(b, add(pts[pts.len() - 1], [0.0, 0.045, 0.0]), 0.014, pick(8, 20), q); }
            }
        }
        2 => { // lantana
            let (rad, stems) = (h * q.r(0.55, 0.7), pick(3, 5));
            for k in 0..stems {
                let th = k as f64 / stems as f64 * PI * 2.0;
                stem(b, &curve([0.0; 3], [th.cos() * 0.6, 1.0, th.sin() * 0.6], h * 0.75, pick(1, 3), [0.0, -0.04, 0.0]), 0.008, 0.004, g(0x4d3b26), g(0x5a5030));
            }
            let n = leaf_n(28);
            for k in 0..n {
                let f = (k as f64 + 0.5) / n as f64;
                let (el, az) = ((1.0 - f * 0.9).asin(), k as f64 * 2.39996);
                let out = [az.cos() * el.cos(), el.sin(), az.sin() * el.cos()];
                let at = [out[0] * rad, h * 0.25 + out[1] * (h * 0.7), out[2] * rad];
                let jx = q.r(-0.3, 0.3);
                let jz = q.r(-0.3, 0.3);
                let len = q.r(0.045, 0.065) * lk;
                leaf(b, at, add(out, [jx, 0.2, jz]), [-out[2], 0.0, out[0]], len, 0.035 * lk, Leaf { fold: 0.3, ..lf(&toothed(6.0), pick(1, 2), 0.4, 0x24401a, 0x3a5a26) });
            }
            for _ in 0..pick(6, 10) {
                let az = q.r(0.0, TAU);
                let el = q.r(0.6, 1.4);
                let out = [az.cos() * el.cos(), el.sin(), az.sin() * el.cos()];
                let c = [out[0] * rad * 1.02, h * 0.28 + out[1] * h * 0.72, out[2] * rad * 1.02];
                let (u, w) = frame(norm(add(out, [0.0, 1.0, 0.0])));
                let ring = pick(4, 6);
                for j in 0..ring {
                    let th = j as f64 / ring as f64 * PI * 2.0;
                    let o = add(mul(u, th.cos() * 0.013), mul(w, th.sin() * 0.013));
                    flower(b, add(c, o), add(out, [0.0, 1.2, 0.0]), 0.0066, 4, &round_petal, None, 0.2, 1, j as f64 * 0.5);
                }
                disc(b, add(c, [0.0, 0.004, 0.0]), add(out, [0.0, 1.5, 0.0]), 0.009, pick(5, 7), lin(0xf0c42c));
            }
        }
        3 => { // siam weed
            for _ in 0..pick(2, 4) {
                let th = q.r(0.0, TAU);
                let pts = curve([th.cos() * 0.03, 0.0, th.sin() * 0.03], [th.cos() * 0.18, 1.0, th.sin() * 0.18], h * q.r(0.75, 1.0), pick(3, 6), [0.0; 3]);
                stem(b, &pts, 0.005, 0.0022, g(0x4a5a2a), g(0x5b6a34));
                let pairs = pick(2, 5);
                for j in 1..=pairs {
                    let at = along(&pts, j as f64 / (pairs as f64 + 1.0));
                    for turn in [0.0, PI] {
                        let a = th + j as f64 * 1.57 + turn;
                        let o = [a.cos(), q.r(0.1, 0.35), a.sin()];
                        let len = q.r(0.07, 0.1) * lk;
                        leaf(b, at, o, [-a.sin(), 0.0, a.cos()], len, 0.055 * lk, lf(&tri, pick(1, 3), 0.7, 0x2a4a1c, 0x3d6026));
                    }
                }
                let top = pts[pts.len() - 1];
                for _ in 0..pick(3, 6) {
                    let x = q.r(-0.03, 0.03);
                    let y = q.r(0.0, 0.025);
                    let z = q.r(-0.03, 0.03);
                    puff(b, add(top, [x, y, z]), 0.008, pick(5, 9), q);
                }
            }
        }
        4 => { // blue snakeweed
            for _ in 0..pick(2, 3) {
                let th = q.r(0.0, TAU);
                let d = [th.cos() * 0.3, 1.0, th.sin() * 0.3];
                let pts = curve([0.0; 3], d, h * q.r(0.5, 0.65), pick(2, 4), [0.0, 0.02, 0.0]);
                stem(b, &pts, 0.004, 0.0025, g(0x3e5228), g(0x4a5c2e));
                for j in 0..pick(1, 3) {
                    let at = pts[(j + 1).min(pts.len() - 1)];
                    for turn in [0.0, PI] {
                        let a = th + j as f64 * 1.2 + turn;
                        let o = [a.cos(), q.r(0.1, 0.4), a.sin()];
                        let len = q.r(0.06, 0.08) * lk;
                        leaf(b, at, o, [-a.sin(), 0.0, a.cos()], len, 0.032 * lk, lf(&toothed(9.0), pick(1, 3), 0.5, 0x26421a, 0x3a5c24));
                    }
                }
                let sp = curve(pts[pts.len() - 1], [d[0] * 0.5, 1.0, d[2] * 0.5], h * q.r(0.35, 0.45), pick(2, 4), [0.02, 0.0, 0.0]);
                stem(b, &sp, 0.0028, 0.0012, g(0x24361a), g(0x2c3a1e));
                let at = sp[(jround(sp.len() as f64 * 0.55) as usize).min(sp.len() - 1)];
                let fl = pick(2, 4);
                for j in 0..fl {
                    let a = j as f64 / fl as f64 * PI * 2.0;
                    let o = [a.cos(), 0.6, a.sin()];
                    flower(b, add(at, mul(o, 0.006)), o, 0.0085, 5, &round_petal, None, 0.1, 1, 0.0);
                }
            }
        }
        5 => { // wireweed
            let stems = pick(3, 5);
            for k in 0..stems {
                let th = k as f64 / stems as f64 * PI * 2.0 + q.r(-0.3, 0.3);
                let pts = curve([0.0; 3], [th.cos() * 0.45, 1.0, th.sin() * 0.45], h * q.r(0.8, 1.05), pick(2, 4), [0.0, 0.03, 0.0]);
                stem(b, &pts, 0.003, 0.0015, g(0x4f4a2a), g(0x5d6232));
                let n = leaf_n(10);
                for j in 0..n {
                    let at = pts[(1 + (j as f64 / n as f64 * (pts.len() - 1) as f64).floor() as usize).min(pts.len() - 1)];
                    let a = th + j as f64 * 2.4;
                    let o = [a.cos(), q.r(0.2, 0.6), a.sin()];
                    let len = q.r(0.05, 0.07) * lk;
                    leaf(b, at, o, [-a.sin(), 0.0, a.cos()], len, 0.018 * lk, lf(&lance, pick(1, 2), 0.3, 0x2e4a1e, 0x44622a));
                    if j % 3 == 1 { flower(b, add(at, mul(o, 0.012)), add(o, [0.0, 1.0, 0.0]), 0.012, 5, &round_petal, Some(lin(0xe0b030)), 0.25, pick(1, 2), 0.0); }
                }
            }
        }
        6 => { // morning glory
            let vines = pick(2, 4);
            for k in 0..vines {
                let th = k as f64 / vines as f64 * PI * 2.0 + q.r(-0.4, 0.4);
                let d = [th.cos(), 0.02, th.sin()];
                let len = q.r(0.35, 0.6);
                let bx = q.r(-0.15, 0.15);
                let bz = q.r(-0.15, 0.15);
                let pts = curve([0.0, 0.015, 0.0], d, len, pick(3, 6), [bx, 0.0, bz]);
                stem(b, &pts, 0.0022, 0.0015, g(0x4d5a2a), g(0x5a6a30));
                for j in (1..pts.len()).step_by(pick(2, 1)) {
                    let a = th + if j % 2 == 1 { 1.2 } else { -1.2 };
                    let o = [a.cos() * 0.5, 1.0, a.sin() * 0.5];
                    let len = q.r(0.045, 0.06) * lk;
                    leaf(b, add(pts[j], [0.0, 0.03 + h * 0.3, 0.0]), add(o, [a.cos() * 0.8, -0.2, a.sin() * 0.8]), [-a.sin(), 0.0, a.cos()], len, 0.05 * lk,
                        Leaf { fold: 0.15, ..lf(&heart, pick(1, 3), 0.6, 0x2a4a1c, 0x3e6428) });
                }
                if k % 2 == 0 { trumpet(b, add(pts[pts.len() - 1], [0.0, 0.03, 0.0]), [d[0] * 0.5, 1.0, d[2] * 0.5], 0.04, 0.026, pick(5, 8), lin(0xf4eef8)); }
            }
        }
        // (a young palm was the eighth: taken out, 20 Dec 2026)
        7 => { // Mission grass's heads (not one of the editor's plant kinds: the blades' Mission grass brings them, settings.ts
            // PLUME_KIND). Kobina, 21 Dec 2026: "build real plume geometry for the Mission grass heads". A tuft's seed
            // stalks, each nodding under a spike of spikelets whose bristles stand out from it: feathery up close, a tan
            // spindle further off
            let stalks = pick(4, 6);
            for k in 0..stalks {
                let th = k as f64 / stalks as f64 * TAU + q.r(-0.5, 0.5);
                let out = [th.cos(), 0.0, th.sin()];
                let lean = q.r(0.12, 0.38);
                let len = h * q.r(0.8, 1.08);
                // (it bows outward, more towards its top: the head's weight)
                let nod = q.r(0.05, 0.11);
                let pts = curve([out[0] * 0.02, 0.0, out[2] * 0.02], [out[0] * lean, 1.0, out[2] * lean], len, pick(3, 6), [out[0] * nod, -nod * 0.6, out[2] * nod]);
                stem(b, &pts, 0.0024, 0.0012, g(0x55602c), g(0x7a7444));
                // the head: the stalk's last fifth, its spikelets in a spiral up it, longest a little below its middle
                let n = pts.len() - 1;
                let hs = n as f64 - q.r(0.9, 1.2) * if far { 0.5 } else { 1.0 };
                let at_t = |t: f64| -> (V3, V3) {
                    // (a point t (0..1) up the head, along the stalk's last segments, and the way it runs there)
                    let f = hs + (n as f64 - hs) * t;
                    let i = (f.floor() as usize).min(n - 1);
                    let u = f - i as f64;
                    (lerp3(pts[i], pts[i + 1], u), norm([pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]]))
                };
                let spk = pick(7, 34);
                let (base, tip) = ([0.5, 0.4, 0.28], [0.8, 0.7, 0.52]);
                for j in 0..spk {
                    let t = (j as f64 + q.r(0.2, 0.8)) / spk as f64;
                    let (c, d) = at_t(t);
                    let (u, w) = frame(d);
                    let a = j as f64 * 2.39996 + q.r(-0.3, 0.3);
                    let o = add(mul(u, a.cos()), mul(w, a.sin()));
                    // (a spindle: widest 40% up, a blunt tip; the bristles lean up the head)
                    let wide = (1.0 - ((t - 0.4) / 0.62).powi(2)).max(0.25);
                    let blen = q.r(0.024, 0.036) * wide * if far { 1.5 } else { 1.0 };
                    let dir = norm(add(mul(o, 0.75), mul(d, 0.85)));
                    // (a bristle: one triangle, its foot across, its point out and up)
                    let (side, w) = (norm(cross(dir, o)), if far { 0.012 } else { 0.0045 });
                    let foot = add(c, mul(o, 0.002));
                    let (v0, v1) = (b.v(add(foot, mul(side, -w)), base, LEAF), b.v(add(foot, mul(side, w)), base, LEAF));
                    let v2 = b.v(add(foot, mul(dir, blen)), tip, LEAF);
                    b.tri(v0, v1, v2);
                }
            }
        }
        _ => {}
    }
}
