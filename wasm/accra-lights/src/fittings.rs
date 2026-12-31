//! The lamps themselves (Kobina, 27 Dec 2026: "let's build lamp and lamp types"): the bulbs, battens, ceiling lights, pendants and
//! floods a placed light may be, and what holds them (a rose, a cord, a stem, a wall arm, a pole, a tripod). Every shape is made here once, at
//! load, in two levels, and drawn as instances wherever it stands (src/render/lights/fittings.ts); a lamp placed is a row of numbers.
//!
//! A shape is in its light's own frame: the light's place at the origin, z the way it faces, x its long axis, y = z × x. What holds it is
//! upright: y up, z the way the lamp looks along the ground, the origin where the lamp's back ends. Metres. Beside its place a corner has how it
//! goes with the lamp's size (`e`, -1 to 1 of the three numbers in the row: half its length, half its height, or how long its cord or pole is),
//! so a tube of any length or a pole of any height is the same shape, its caps and base not stretched.

use crate::placed::{burn, cross, lin, lit, DEF, EXT};
use crate::REC;
use std::collections::HashMap;
use std::f32::consts::PI;
use wasm_bindgen::prelude::*;

type V = [f32; 3];
fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn mul(a: V, k: f32) -> V { [a[0] * k, a[1] * k, a[2] * k] }
fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn unit(a: V) -> V { mul(a, 1.0 / dot(a, a).sqrt().max(1e-9)) }

/// the lamps, in the order of src/render/lights/fixtures.ts LAMPS (0: none)
pub const CFL: usize = 1;
pub const ONION: usize = 2;
pub const TUBE_BARE: usize = 3;
pub const BATTEN: usize = 4;
pub const BATTEN2: usize = 5;
pub const FLAT_ROUND: usize = 6;
pub const FLAT_SQUARE: usize = 7;
pub const DOWN_ROUND: usize = 8;
pub const DOWN_SQUARE: usize = 9;
pub const DOME: usize = 10;
pub const BULKHEAD: usize = 11;
pub const GLOBE: usize = 12;
pub const WOVEN: usize = 13;
pub const ENAMEL: usize = 14;
pub const CHANDELIER: usize = 15;
pub const SLAB: usize = 16;
pub const TWIN: usize = 17;
pub const QUAD: usize = 18;
pub const STADIUM: usize = 19;
pub const HALOGEN: usize = 20;
pub const TORCH_A: usize = 21;
pub const TORCH_B: usize = 22;
/// what holds them: a bulb's (with its holder), then a head's
pub const ROSE_B: usize = 23;
pub const CORD_B: usize = 24;
pub const ARM_B: usize = 25;
pub const POLE_B: usize = 26;
pub const CORD: usize = 27;
pub const STEM: usize = 28;
pub const ARM: usize = 29;
pub const POLE: usize = 30;
pub const TRIPOD: usize = 31;
/// a torch's lit glass
pub const LENS: usize = 32;
/// the short arm that holds a lamp off its pole
pub const BRACKET: usize = 33;
pub const SHAPES: usize = 34;

/// what a surface is: colour (linear), how rough, metal or not, and how it takes the light (over 0: lit glass; under 0: it takes the lamp's own colour)
#[derive(Clone, Copy)]
struct Mat { c: V, r: f32, m: bool, l: f32 }
const fn mat(c: V, r: f32, m: bool, l: f32) -> Mat { Mat { c, r, m, l } }
const GLASS: Mat = mat([0.80, 0.80, 0.76], 0.28, false, 1.0);
const WHITE: Mat = mat([0.74, 0.74, 0.71], 0.42, false, -1.0);
const BRASS: Mat = mat([0.72, 0.47, 0.17], 0.30, true, -1.0);
const NICKEL: Mat = mat([0.62, 0.60, 0.56], 0.34, true, 0.0);
const STEEL: Mat = mat([0.48, 0.49, 0.50], 0.52, true, -1.0);
const BLACK: Mat = mat([0.028, 0.029, 0.031], 0.50, false, -1.0);
const DARK: Mat = mat([0.02, 0.02, 0.02], 0.7, false, 0.0);
const SILVER: Mat = mat([0.80, 0.80, 0.80], 0.22, true, 0.0);
const YELLOW: Mat = mat([0.78, 0.42, 0.02], 0.45, false, -1.0);

/// the frame a part is made in
#[derive(Clone, Copy)]
struct At { o: V, x: V, y: V, z: V, e: V }
const HERE: At = At { o: [0.0; 3], x: [1.0, 0.0, 0.0], y: [0.0, 1.0, 0.0], z: [0.0, 0.0, 1.0], e: [0.0; 3] };
impl At {
    /// a frame with its z along `z`
    fn along(o: V, z: V) -> At {
        let z = unit(z);
        let x = unit(cross(if z[1].abs() > 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] }, z));
        At { o, x, y: cross(z, x), z, e: [0.0; 3] }
    }
    fn way(&self, p: V) -> V { add(add(mul(self.x, p[0]), mul(self.y, p[1])), mul(self.z, p[2])) }
}

#[derive(Default, Clone)]
pub struct Shape { pub pos: Vec<f32>, pub nrm: Vec<i8>, pub ext: Vec<i16>, pub col: Vec<u8>, pub idx: Vec<u16> }
/// a profile's point: along the axis, out from it, and how each goes with the size
type P4 = [f32; 4];

struct Make { s: Shape, /** near: fine */ fine: bool, mat: Mat }
impl Make {
    fn seg(&self, near: usize, far: usize) -> usize { if self.fine { near } else { far } }
    fn v(&mut self, p: V, n: V, e: V) -> u16 {
        let i = self.s.pos.len() / 3;
        self.s.pos.extend_from_slice(&p);
        let n = unit(n);
        self.s.nrm.extend(n.iter().map(|x| (x * 127.0).round() as i8).chain([0]));
        self.s.ext.extend(e.iter().chain([&self.mat.l]).map(|x| (x.clamp(-1.0, 1.0) * 32767.0).round() as i16));
        // (colour as its square root, so the dark ones keep their steps; the fourth: metal in the top half)
        let r = self.mat.r * 0.49 + if self.mat.m { 0.5 } else { 0.0 };
        self.s.col.extend(self.mat.c.iter().map(|x| (x.sqrt() * 255.0).round() as u8).chain([(r * 255.0).round() as u8]));
        i as u16
    }
    fn tri(&mut self, a: u16, b: u16, c: u16) { self.s.idx.extend_from_slice(&[a, b, c]); }

    /// a round thing: its profile from its front, out and back; an edge sharper than 35 degrees stays sharp. `size`: the size its slopes are worked out for
    fn lathe(&mut self, at: At, pts: &[P4], seg: usize, size: f32) {
        let real = |p: &P4| (p[0] + p[2] * size, p[1] + p[3] * size);
        let norm: Vec<(f32, f32)> = pts.windows(2).map(|w| { let (a, b) = (real(&w[0]), real(&w[1])); let (dz, dr) = (b.0 - a.0, b.1 - a.1); let l = (dz * dz + dr * dr).sqrt().max(1e-9); (-dz / l, dr / l) }).collect();
        for j in 0..norm.len() {
            let near = |k: Option<&(f32, f32)>| match k { Some(m) if m.0 * norm[j].0 + m.1 * norm[j].1 > 0.82 => (m.0 + norm[j].0, m.1 + norm[j].1), _ => norm[j] };
            let ends = [near(if j > 0 { norm.get(j - 1) } else { None }), near(norm.get(j + 1))];
            let mut ring = [[0u16; 2]; 65];
            for (i, r) in ring.iter_mut().enumerate().take(seg + 1) {
                let (s, c) = (i as f32 / seg as f32 * 2.0 * PI).sin_cos();
                for k in 0..2 {
                    let (p, n) = (pts[j + k], ends[k]);
                    let e = add(at.e, at.way([c * p[3], s * p[3], p[2]]));
                    r[k] = self.v(add(at.o, at.way([c * p[1], s * p[1], p[0]])), at.way([c * n.0, s * n.0, n.1]), e);
                }
            }
            for i in 0..seg {
                let ([a, d], [b, c]) = (ring[i], ring[i + 1]);
                if real(&pts[j + 1]).1 > 1e-6 { self.tri(d, c, b); }
                if real(&pts[j]).1 > 1e-6 { self.tri(d, b, a); }
            }
        }
    }
    /// a box with its edges cut by `cut`; `ce`, `he`: how its middle and its half sides go with the size
    fn block(&mut self, at: At, c: V, h: V, ce: V, he: V, cut: f32) {
        let cut = if self.fine { cut } else { 0.0 };
        let mut face = [[[0u16; 4]; 2]; 3];
        for ax in 0..3 {
            let (u, w) = ((ax + 1) % 3, (ax + 2) % 3);
            for (si, s) in [-1.0f32, 1.0].into_iter().enumerate() {
                let mut n = [0.0; 3];
                n[ax] = s;
                for (k, (a, b)) in [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)].into_iter().enumerate() {
                    let (mut p, mut e) = (c, ce);
                    p[ax] += s * h[ax]; e[ax] += s * he[ax];
                    p[u] += a * (h[u] - cut); e[u] += a * he[u];
                    p[w] += b * (h[w] - cut); e[w] += b * he[w];
                    face[ax][si][k] = self.v(add(at.o, at.way(p)), at.way(n), add(at.e, at.way(e)));
                }
                let f = face[ax][si];
                if si == 1 { self.tri(f[0], f[1], f[2]); self.tri(f[0], f[2], f[3]); } else { self.tri(f[0], f[2], f[1]); self.tri(f[0], f[3], f[2]); }
            }
        }
        if cut <= 0.0 { return; }
        // the cut edges, their corners the faces' own, so the light turns over them
        let id = |ax: usize, s: [usize; 3]| -> u16 { let (a, b) = (s[(ax + 1) % 3], s[(ax + 2) % 3]); face[ax][s[ax]][[[0, 3], [1, 2]][a][b]] };
        let quad = |m: &mut Make, v: [u16; 4], out: V| {
            let g = |i: u16| { let i = i as usize; [0, 1, 2].map(|a| m.s.pos[i * 3 + a] + m.s.ext[i * 4 + a] as f32 / 32767.0 * 0.3) };
            let flip = dot(cross(sub(g(v[1]), g(v[0])), sub(g(v[2]), g(v[0]))), at.way(out)) < 0.0;
            if flip { m.tri(v[0], v[2], v[1]); if v[3] != v[0] { m.tri(v[0], v[3], v[2]); } } else { m.tri(v[0], v[1], v[2]); if v[3] != v[0] { m.tri(v[0], v[2], v[3]); } }
        };
        let sg = |i: usize| i as f32 * 2.0 - 1.0;
        for ax in 0..3 {
            let (u, w) = ((ax + 1) % 3, (ax + 2) % 3);
            for (i, j) in [(0, 0), (0, 1), (1, 0), (1, 1)] {
                let s = |k: usize| { let mut q = [0; 3]; q[ax] = k; q[u] = i; q[w] = j; q };
                let mut out = [0.0; 3];
                out[u] = sg(i); out[w] = sg(j);
                quad(self, [id(u, s(0)), id(u, s(1)), id(w, s(1)), id(w, s(0))], out);
            }
        }
        for i in 0..8 { let s = [i & 1, i >> 1 & 1, i >> 2]; let a = id(0, s); quad(self, [a, id(1, s), id(2, s), a], [sg(s[0]), sg(s[1]), sg(s[2])]); }
    }
    /// a bent rod: its places (and how each goes with the size), as thick as `r`
    fn rod(&mut self, path: &[(V, V)], r: f32, sides: usize, caps: bool) {
        let n = path.len();
        let way = |i: usize| unit(sub(path[(i + 1).min(n - 1)].0, path[i.saturating_sub(1)].0));
        let mut x = At::along([0.0; 3], way(0)).x;
        let mut last: Vec<u16> = Vec::new();
        for i in 0..n {
            let z = way(i);
            x = unit(sub(x, mul(z, dot(x, z))));
            let y = cross(z, x);
            let ring: Vec<u16> = (0..=sides).map(|k| { let (s, c) = (k as f32 / sides as f32 * 2.0 * PI).sin_cos(); let d = add(mul(x, c), mul(y, s)); self.v(add(path[i].0, mul(d, r)), d, path[i].1) }).collect();
            if i > 0 { for k in 0..sides { self.tri(last[k], last[k + 1], ring[k + 1]); self.tri(last[k], ring[k + 1], ring[k]); } }
            last = ring;
        }
        if caps {
            for (i, s) in [(0, -1.0f32), (n - 1, 1.0)] {
                let mut a = At::along(path[i].0, mul(way(i), s));
                a.e = path[i].1;
                self.lathe(a, &[[0.0, 0.0, 0.0, 0.0], [0.0, r, 0.0, 0.0]], sides, 0.0);
            }
        }
    }
}
const Z4: V = [0.0; 3];
fn p(z: f32, r: f32) -> P4 { [z, r, 0.0, 0.0] }
/// a frame that hangs: its front down, for what hangs from a cord
const HANG: At = At { o: Z4, x: [1.0, 0.0, 0.0], y: [0.0, 0.0, 1.0], z: [0.0, -1.0, 0.0], e: Z4 };
const STAND: At = At { o: Z4, x: [1.0, 0.0, 0.0], y: [0.0, 0.0, -1.0], z: [0.0, 1.0, 0.0], e: Z4 };

/// a bayonet cap, from `z` back 25 mm
fn cap(m: &mut Make, z: f32) {
    m.mat = NICKEL;
    let s = m.seg(20, 8);
    m.lathe(HERE, &[p(z, 0.0115), p(z - 0.022, 0.011), p(z - 0.025, 0.008), p(z - 0.025, 0.0)], s, 0.0);
}
/// a flood's head: lit glass in a case with fins, over this part of its face (x0, x1, y0, y1: -1 to 1 of half its sides)
fn flood(m: &mut Make, r: [f32; 4], deep: f32, rows: usize) {
    let (cx, cy, hx, hy) = ((r[0] + r[1]) * 0.5, (r[2] + r[3]) * 0.5, (r[1] - r[0]) * 0.5, (r[3] - r[2]) * 0.5);
    m.mat = BLACK;
    // the rim round the glass, the case behind it, a step smaller
    let (ce, rim) = ([cx, cy, 0.0], 0.010);
    m.block(HERE, [0.0, 0.0, -0.009], [rim, rim, 0.0075], ce, [hx, hy, 0.0], 0.003);
    m.block(HERE, [0.0, 0.0, -0.016 - deep * 0.3], [-0.006, -0.006, deep * 0.3], ce, [hx * 0.94, hy * 0.9, 0.0], 0.003);
    let fins = m.seg(11, 0);
    for i in 0..fins {
        let x = (i as f32 + 0.5) / fins as f32 * 2.0 - 1.0;
        m.block(HERE, [0.0, 0.0, -0.016 - deep * 0.8], [0.0014, -0.012, deep * 0.2], [cx + x * hx * 0.84, cy, 0.0], [0.0, hy * 0.86, 0.0], 0.0);
    }
    // its lit glass, in rows on the large ones
    for k in 0..rows {
        let (a, n) = ((k as f32 + 0.5) / rows as f32 * 2.0 - 1.0, rows as f32);
        m.mat = GLASS;
        m.block(HERE, [0.0, 0.0, -0.0022], [-0.003, if rows > 1 { -0.006 } else { -0.003 }, 0.0021], [cx, cy + a * hy, 0.0], [hx, hy / n, 0.0], 0.0015);
    }
}
/// the bent bar a flood turns in, from its sides to where it is bolted, `back` behind its face
fn yoke(m: &mut Make, back: f32) {
    m.mat = STEEL;
    for s in [-1.0f32, 1.0] {
        m.block(HERE, [s * 0.0155, 0.0, -0.012 - (back - 0.012) * 0.5], [0.0022, 0.012, (back - 0.012) * 0.5], [s, 0.0, 0.0], Z4, 0.0008);
        let mut a = HERE;
        a.x = [0.0, s, 0.0]; a.y = [0.0, 0.0, 1.0]; a.z = [s, 0.0, 0.0];
        a.o = [s * 0.024, 0.0, -0.016]; a.e = [s, 0.0, 0.0];
        let seg = m.seg(12, 6);
        m.lathe(a, &[p(0.0, 0.0), p(0.0, 0.009), p(-0.007, 0.009)], seg, 0.0);
    }
    m.block(HERE, [0.0, 0.0, -back + 0.0022], [0.0177, 0.012, 0.0022], Z4, [1.0, 0.0, 0.0], 0.0008);
}
fn lamp(m: &mut Make, k: usize) {
    match k {
        CFL => {
            // two strands of glass wound up together, joined over the top: 2 3/4 turns each
            m.mat = GLASS;
            let (steps, sides) = (m.seg(56, 22), m.seg(8, 4));
            let mut path: Vec<(V, V)> = Vec::new();
            let at = |t: f32, o: f32| { let (s, c) = (t * 2.75 * 2.0 * PI + o).sin_cos(); [0.0225 * c, 0.0225 * s, -0.026 + 0.052 * t] };
            for i in 0..=steps { path.push((at(i as f32 / steps as f32, 0.0), Z4)); }
            // (over the top: a soft S through the middle)
            let (a, b) = (at(1.0, 0.0), at(1.0, PI));
            for i in 1..m.seg(8, 4) { let t = i as f32 / m.seg(8, 4) as f32; let q = add(mul(a, 1.0 - t), mul(b, t)); path.push(([q[0], q[1], 0.026 + 0.005 * (t * PI).sin()], Z4)); }
            for i in (0..=steps).rev() { path.push((at(i as f32 / steps as f32, PI), Z4)); }
            m.rod(&path, 0.0043, sides, false);
            m.mat = WHITE;
            let s = m.seg(28, 10);
            m.lathe(HERE, &[p(-0.0285, 0.0), p(-0.0285, 0.0225), p(-0.031, 0.0252), p(-0.043, 0.0258), p(-0.056, 0.0225), p(-0.069, 0.0150), p(-0.076, 0.0125)], s, 0.0);
            cap(m, -0.076);
        }
        ONION => {
            m.mat = GLASS;
            let s = m.seg(32, 10);
            let all = [p(0.0355, 0.0), p(0.0348, 0.0075), p(0.0318, 0.0160), p(0.0262, 0.0238), p(0.0180, 0.0300), p(0.0080, 0.0338), p(-0.0030, 0.0345), p(-0.0140, 0.0320), p(-0.0240, 0.0272), p(-0.0320, 0.0232), p(-0.0360, 0.0215)];
            let some: Vec<P4> = if m.fine { all.to_vec() } else { [0, 2, 4, 6, 8, 10].iter().map(|i| all[*i]).collect() };
            m.lathe(HERE, &some, s, 0.0);
            m.mat = WHITE;
            m.lathe(HERE, &[p(-0.0360, 0.0215), p(-0.0365, 0.0224), p(-0.0400, 0.0222), p(-0.0600, 0.0170), p(-0.0690, 0.0128), p(-0.0705, 0.0120)], s, 0.0);
            // (the ribs its heat leaves by)
            for i in 0..m.seg(16, 0) { let (sn, c) = (i as f32 / 16.0 * 2.0 * PI).sin_cos(); let a = At { o: [0.0193 * c, 0.0193 * sn, -0.0520], x: [c, sn, 0.0], y: [-sn, c, 0.0], z: [0.0, 0.0, 1.0], e: Z4 };
                m.block(a, Z4, [0.0024, 0.0008, 0.0105], Z4, Z4, 0.0); }
            cap(m, -0.0705);
        }
        TUBE_BARE | BATTEN | BATTEN2 => {
            let ys: &[f32] = if k == BATTEN2 { &[-0.036, 0.036] } else { &[0.0] };
            let s = m.seg(18, 7);
            for y in ys {
                let a = At { o: [0.0, *y, 0.0], x: [0.0, 1.0, 0.0], y: [0.0, 0.0, 1.0], z: [1.0, 0.0, 0.0], e: Z4 };
                m.mat = GLASS;
                m.lathe(a, &[[-0.022, 0.0130, 1.0, 0.0], [0.022, 0.0130, -1.0, 0.0]], s, 0.6);
                m.mat = NICKEL;
                for e in [1.0f32, -1.0] { let mut b = a; b.z = [e, 0.0, 0.0]; b.y = [0.0, 0.0, e]; m.lathe(b, &[[-0.008, 0.0, 1.0, 0.0], [-0.008, 0.0125, 1.0, 0.0], [-0.010, 0.0136, 1.0, 0.0], [-0.022, 0.0136, 1.0, 0.0]], s, 0.6); }
                // the holders its pins turn in
                m.mat = WHITE;
                let deep = if k == TUBE_BARE { 0.021 } else { 0.0165 };
                for e in [1.0f32, -1.0] { m.block(HERE, [e * -0.001, *y, 0.0135 - deep], [0.0062, 0.0125, deep], [e, 0.0, 0.0], Z4, 0.0025); }
            }
            m.mat = WHITE;
            match k {
                TUBE_BARE => m.block(HERE, [0.0, 0.0, -0.0275], [-0.004, 0.0085, 0.0025], Z4, [1.0, 0.0, 0.0], 0.001),
                _ => {
                    let w = if k == BATTEN2 { 0.064 } else { 0.022 };
                    m.block(HERE, [0.0, 0.0, -0.0400], [0.006, w, 0.0200], Z4, [1.0, 0.0, 0.0], 0.0035);
                    // (the two trays it was folded from)
                    if m.fine { m.mat = DARK; for e in [1.0f32, -1.0] { m.block(HERE, [0.0, 0.0, -0.0400], [0.0006, w + 0.0003, 0.0202], [e * 0.94, 0.0, 0.0], Z4, 0.0); } }
                }
            }
        }
        FLAT_ROUND | DOWN_ROUND | DOME | BULKHEAD => {
            // (a round one's size is half its diameter, in every way)
            let s = m.seg(48, 16);
            m.mat = if k == DOME { BRASS } else { WHITE };
            match k {
                FLAT_ROUND => {
                    m.lathe(HERE, &[[-0.001, -0.007, 0.0, 1.0], [0.0006, -0.0055, 0.0, 1.0], [-0.0010, -0.0015, 0.0, 1.0], [-0.0050, 0.0, 0.0, 1.0], [-0.0320, -0.002, 0.0, 1.0]], s, 0.12);
                    m.mat = GLASS;
                    m.lathe(HERE, &[[0.0, 0.0, 0.0, 0.0], [0.0, -0.012, 0.0, 1.0], [-0.001, -0.007, 0.0, 1.0]], s, 0.12);
                }
                DOWN_ROUND => {
                    m.lathe(HERE, &[[-0.0045, 0.0, 0.0, 0.93], [-0.0004, 0.001, 0.0, 1.0], [0.0, 0.003, 0.0, 1.0], [-0.0006, 0.012, 0.0, 1.0], [-0.0045, 0.0145, 0.0, 1.0]], s, 0.06);
                    m.mat = GLASS;
                    m.lathe(HERE, &[[-0.0015, 0.0, 0.0, 0.0], [-0.0015, 0.0, 0.0, 0.955]], s, 0.06);
                }
                DOME => {
                    m.lathe(HERE, &[[-0.052, 0.002, 0.0, 0.93], [-0.052, 0.008, 0.0, 0.95], [-0.057, 0.013, 0.0, 0.95], [-0.080, 0.014, 0.0, 0.95], [-0.085, 0.010, 0.0, 0.95]], s, 0.15);
                    m.mat = GLASS;
                    let n = m.seg(9, 4);
                    let pts: Vec<P4> = (0..=n).map(|i| { let (sn, c) = (i as f32 / n as f32 * PI * 0.5).sin_cos(); [-0.055 + 0.055 * c, 0.0, 0.18 * c, 0.95 * sn] }).collect();
                    m.lathe(HERE, &pts, s, 0.15);
                    m.mat = BRASS;
                    let z = At { e: [0.0, 0.0, 0.18], ..HERE };
                    m.lathe(z, &[p(0.013, 0.0), p(0.011, 0.005), p(0.006, 0.0065), p(0.002, 0.004), p(0.0, 0.009), p(-0.002, 0.010)], m.seg(16, 6), 0.0);
                }
                _ => {
                    // the round one with a guard, on walls outside: glass in a cast case
                    m.mat = BLACK;
                    m.lathe(HERE, &[[-0.020, -0.012, 0.0, 1.0], [-0.012, -0.010, 0.0, 1.0], [-0.012, 0.001, 0.0, 1.0], [-0.018, 0.004, 0.0, 1.0], [-0.055, 0.0, 0.0, 1.0]], s, 0.1);
                    m.mat = GLASS;
                    let n = m.seg(7, 3);
                    let pts: Vec<P4> = (0..=n).map(|i| { let (sn, c) = (i as f32 / n as f32 * PI * 0.5).sin_cos(); [-0.022 + 0.026 * c, -0.012 * sn, 0.14 * c, sn] }).collect();
                    m.lathe(HERE, &pts, s, 0.1);
                    m.mat = BLACK;
                    let (n, sd) = (m.seg(12, 5), m.seg(6, 4));
                    for a in [0.0f32, 0.5] {
                        let (sn, c) = (a * PI).sin_cos();
                        let path: Vec<(V, V)> = (0..=n).map(|i| { let (u, w) = ((i as f32 / n as f32 - 0.5) * PI).sin_cos(); ([0.0, 0.0, -0.016 + 0.028 * w], [c * u, sn * u, 0.14 * w]) }).collect();
                        // (its bends are worked out at its usual size)
                        m.rod_sized(&path, 0.0035, sd, 0.1);
                    }
                }
            }
        }
        FLAT_SQUARE | DOWN_SQUARE => {
            let deep = if k == FLAT_SQUARE { 0.032 } else { 0.0045 };
            let out = if k == FLAT_SQUARE { 0.0 } else { 0.012 };
            m.mat = WHITE;
            // a frame of four bars, and the glass a little behind its face
            let w = if k == FLAT_SQUARE { 0.0035 } else { 0.0065 };
            for (ax, s) in [(0usize, 1.0f32), (0, -1.0), (1, 1.0), (1, -1.0)] {
                let (mut c, mut h, mut ce, mut he) = ([0.0, 0.0, -deep * 0.5], [out, out, deep * 0.5], Z4, Z4);
                c[ax] = s * (out - w); h[ax] = w; ce[ax] = s;
                he[1 - ax] = 1.0;
                m.block(HERE, c, h, ce, he, 0.0012);
            }
            m.mat = GLASS;
            m.block(HERE, [0.0, 0.0, -0.0022], [-0.004, -0.004, 0.001], Z4, [1.0, 1.0, 0.0], 0.0);
        }
        GLOBE => {
            m.mat = GLASS;
            let (s, n) = (m.seg(36, 12), m.seg(20, 8));
            let pts: Vec<P4> = (0..=n).map(|i| { let (sn, c) = (i as f32 / n as f32 * PI * 0.94).sin_cos(); [0.0, 0.0, c, sn] }).collect();
            m.lathe(HERE, &pts, s, 0.1);
            m.mat = BRASS;
            let a = At { e: [0.0, 0.0, -1.0], ..HERE };
            m.lathe(a, &[[0.010, 0.0, 0.0, 0.30], [0.004, 0.004, 0.0, 0.32], [-0.012, 0.004, 0.0, 0.32], [-0.020, 0.0, 0.0, 0.24], [-0.030, 0.009, 0.0, 0.0], [-0.040, 0.012, 0.0, 0.0], [-0.044, 0.030, 0.0, 0.0], [-0.050, 0.032, 0.0, 0.0], [-0.050, 0.0, 0.0, 0.0]], s, 0.1);
        }
        WOVEN => {
            // grass wound in a coil, as the baskets of Bolgatanga: every round of it a ridge, its bands dyed
            let (s, n) = (m.seg(40, 14), m.seg(17, 6));
            let arc = |t: f32| { let (sn, c) = (t * PI * 0.5).sin_cos(); (-0.015 - 0.155 * sn.powf(1.25), 0.195 * c.powf(0.72).max(0.13)) };
            for side in [1.0f32, -1.0] {
                for i in 0..n {
                    let band = i * 17 / n;
                    let dyed: V = match band { 3 | 4 | 11 => [0.20, 0.018, 0.020], 7 | 8 => [0.035, 0.022, 0.018], 13 => [0.42, 0.13, 0.015], _ => [0.52, 0.34, 0.15] };
                    // (thin enough that a little of its light comes through; inside, lit by its bulb)
                    m.mat = mat(if side > 0.0 { dyed } else { [0.55, 0.38, 0.19] }, 0.88, false, if side > 0.0 { 0.012 } else { 0.05 });
                    let (a, b) = (arc(i as f32 / n as f32), arc((i + 1) as f32 / n as f32));
                    let l = ((b.0 - a.0).powi(2) + (b.1 - a.1).powi(2)).sqrt();
                    let (nz, nr) = ((a.1 - b.1) / l, (a.0 - b.0) / l);
                    let bump = |t: f32, h: f32| p(a.0 + (b.0 - a.0) * t + nz * h * side, a.1 + (b.1 - a.1) * t + nr * h * side);
                    let ring = if m.fine { vec![bump(0.0, 0.0006), bump(0.25, 0.0036), bump(0.75, 0.0036), bump(1.0, 0.0006)] } else { vec![bump(0.0, 0.002), bump(1.0, 0.002)] };
                    let ring: Vec<P4> = if side > 0.0 { ring } else { ring.into_iter().rev().collect() };
                    m.lathe(HERE, &ring, s, 0.0);
                }
            }
            m.mat = BLACK;
            m.lathe(HERE, &[p(-0.166, 0.027), p(-0.174, 0.026), p(-0.190, 0.010), p(-0.190, 0.0)], m.seg(20, 8), 0.0);
            // the bulb in it
            m.mat = GLASS;
            m.lathe(HERE, &[p(0.0, 0.0), p(-0.003, 0.012), p(-0.012, 0.024), p(-0.030, 0.030), p(-0.050, 0.025), p(-0.068, 0.014)], m.seg(20, 8), 0.0);
            m.mat = WHITE;
            m.lathe(HERE, &[p(-0.068, 0.014), p(-0.10, 0.013), p(-0.17, 0.016)], m.seg(16, 6), 0.0);
        }
        ENAMEL => {
            let s = m.seg(44, 14);
            let out = [p(-0.002, 0.178), p(0.002, 0.181), p(0.001, 0.184), p(-0.006, 0.182), p(-0.040, 0.166), p(-0.078, 0.130), p(-0.102, 0.082), p(-0.114, 0.044), p(-0.124, 0.036), p(-0.160, 0.034), p(-0.170, 0.024), p(-0.178, 0.010), p(-0.178, 0.0)];
            m.mat = mat([0.012, 0.060, 0.035], 0.22, false, -1.0);
            m.lathe(HERE, &out, s, 0.0);
            // (white inside, and lit by its bulb)
            m.mat = mat([0.80, 0.80, 0.76], 0.3, false, 0.10);
            m.lathe(HERE, &[p(-0.114, 0.0), p(-0.112, 0.042), p(-0.100, 0.080), p(-0.076, 0.128), p(-0.039, 0.163), p(-0.002, 0.178)], s, 0.0);
            m.mat = GLASS;
            m.lathe(HERE, &[p(-0.004, 0.0), p(-0.007, 0.012), p(-0.016, 0.024), p(-0.034, 0.030), p(-0.054, 0.025), p(-0.072, 0.014)], m.seg(20, 8), 0.0);
            m.mat = WHITE;
            m.lathe(HERE, &[p(-0.072, 0.014), p(-0.112, 0.013)], m.seg(16, 6), 0.0);
        }
        CHANDELIER => {
            // hung with its front down: its candles stand up (-z), six arms from a turned brass body
            m.mat = BRASS;
            let (s, sd, n) = (m.seg(24, 8), m.seg(8, 4), m.seg(14, 6));
            m.lathe(HERE, &[p(0.205, 0.0), p(0.200, 0.008), p(0.190, 0.010), p(0.182, 0.006), p(0.170, 0.022), p(0.150, 0.036), p(0.125, 0.040), p(0.100, 0.026), p(0.085, 0.012), p(0.050, 0.011), p(0.030, 0.020), p(0.010, 0.024), p(-0.010, 0.018), p(-0.030, 0.009), p(-0.140, 0.008), p(-0.155, 0.018), p(-0.170, 0.020), p(-0.185, 0.009), p(-0.230, 0.006), p(-0.230, 0.0)], s, 0.0);
            for i in 0..6 {
                let (sn, c) = (i as f32 / 6.0 * 2.0 * PI).sin_cos();
                let path: Vec<(V, V)> = (0..=n).map(|j| { let t = j as f32 / n as f32; let r = 0.030 + 0.260 * t; let z = 0.120 + 0.060 * (t * PI * 1.15).sin() - 0.075 * t * t * t; ([c * r, sn * r, z], Z4) }).collect();
                m.mat = BRASS;
                m.rod(&path, 0.0055, sd, false);
                let e = path[n].0;
                let up = At { o: e, x: [1.0, 0.0, 0.0], y: [0.0, -1.0, 0.0], z: [0.0, 0.0, -1.0], e: Z4 };
                let q = m.seg(16, 6);
                m.lathe(up, &[p(0.016, 0.0), p(0.016, 0.030), p(0.012, 0.033), p(0.006, 0.020), p(-0.008, 0.008), p(-0.016, 0.005), p(-0.018, 0.0)], q, 0.0);
                m.mat = mat([0.72, 0.68, 0.56], 0.5, false, 0.03);
                m.lathe(up, &[p(0.080, 0.0), p(0.080, 0.0115), p(0.016, 0.0125)], q, 0.0);
                m.mat = GLASS;
                m.lathe(up, &[p(0.146, 0.0), p(0.138, 0.0035), p(0.124, 0.0095), p(0.108, 0.0150), p(0.096, 0.0155), p(0.086, 0.0110), p(0.080, 0.0085)], q, 0.0);
            }
        }
        SLAB => { flood(m, [-1.0, 1.0, -1.0, 1.0], 0.040, 1); yoke(m, 0.075); }
        TWIN | QUAD => {
            // two heads side by side, or two over two, on a frame behind them
            let ys: &[[f32; 2]] = if k == TWIN { &[[-1.0, 1.0]] } else { &[[-1.0, -0.1], [0.1, 1.0]] };
            for y in ys { for x in [[-1.0f32, -0.1], [0.1, 1.0]] { flood(m, [x[0], x[1], y[0], y[1]], 0.045, if k == QUAD { 2 } else { 1 }); } }
            m.mat = STEEL;
            for y in ys {
                let c = (y[0] + y[1]) * 0.5;
                m.block(HERE, [0.0, 0.0, -0.082], [0.020, 0.018, 0.018], [0.0, c, 0.0], [1.0, 0.0, 0.0], 0.003);
                for x in [-0.55f32, 0.55] { m.block(HERE, [0.0, 0.0, -0.058], [0.014, 0.022, 0.010], [x, c, 0.0], Z4, 0.0); }
            }
            m.block(HERE, [0.0, 0.0, -0.110], [0.030, 0.045, 0.020], Z4, if k == QUAD { [0.0, 0.55, 0.0] } else { Z4 }, 0.004);
        }
        STADIUM => { flood(m, [-1.0, 1.0, -1.0, 1.0], 0.085, 4); yoke(m, 0.140); m.mat = BLACK; m.block(HERE, [0.0, 0.0, -0.092], [0.085, 0.045, 0.026], Z4, Z4, 0.006); }
        HALOGEN => {
            // the yellow work light: a bright trough with its burner across it, a wire guard, a handle
            m.mat = SILVER;
            m.block(HERE, [0.0, 0.0, -0.030], [-0.002, -0.002, 0.001], Z4, [1.0, 1.0, 0.0], 0.0);
            for s in [1.0f32, -1.0] {
                m.mat = YELLOW;
                m.block(HERE, [0.0, s * 0.006, -0.020], [0.012, 0.006, 0.020], [0.0, s, 0.0], [1.0, 0.0, 0.0], 0.003);
                m.block(HERE, [s * 0.006, 0.0, -0.020], [0.006, 0.0, 0.020], [s, 0.0, 0.0], [0.0, 1.0, 0.0], 0.003);
            }
            m.mat = mat([0.8, 0.8, 0.78], 0.25, false, 0.22);
            m.block(HERE, [0.0, 0.0, -0.0265], [-0.004, -0.004, 0.0008], Z4, [1.0, 1.0, 0.0], 0.0);
            m.mat = GLASS;
            let a = At { o: [0.0, 0.0, -0.016], x: [0.0, 1.0, 0.0], y: [0.0, 0.0, 1.0], z: [1.0, 0.0, 0.0], e: Z4 };
            m.lathe(a, &[[0.0, 0.0, 0.72, 0.0], [0.0, 0.006, 0.72, 0.0], [0.0, 0.006, -0.72, 0.0], [0.0, 0.0, -0.72, 0.0]], m.seg(12, 6), 0.09);
            m.mat = BLACK;
            m.block(HERE, [0.0, 0.0, -0.055], [-0.010, -0.010, 0.016], Z4, [0.9, 0.9, 0.0], 0.006);
            m.mat = STEEL;
            let w = m.seg(5, 3);
            for i in 0..w { let x = ((i as f32 + 0.5) / w as f32 * 2.0 - 1.0) * 0.92; m.rod(&[([0.0, -0.010, 0.003], [x, -1.0, 0.0]), ([0.0, 0.010, 0.0031], [x, 1.0, 0.0])], 0.0014, m.seg(6, 4), false); }
            for y in [-0.45f32, 0.45] { m.rod(&[([-0.010, 0.0, 0.005], [-1.0, y, 0.0]), ([0.010, 0.0, 0.0051], [1.0, y, 0.0])], 0.0014, m.seg(6, 4), false); }
            yoke(m, 0.095);
        }
        ROSE_B => {
            m.mat = WHITE;
            let s = m.seg(28, 10);
            m.lathe(HERE, &[p(0.016, 0.0125), p(0.022, 0.0155), p(0.021, 0.0185), p(0.004, 0.0195), p(0.003, 0.0210), p(-0.020, 0.0215), p(-0.026, 0.026), p(-0.029, 0.037), p(-0.034, 0.041), p(-0.045, 0.042)], s, 0.0);
        }
        CORD_B | CORD => {
            let s = m.seg(20, 8);
            m.mat = if k == CORD_B { WHITE } else { BLACK };
            if k == CORD_B { m.lathe(HANG, &[p(0.016, 0.0125), p(0.022, 0.0155), p(0.021, 0.0180), p(0.004, 0.0190), p(-0.018, 0.0185), p(-0.030, 0.0140), p(-0.038, 0.0060), p(-0.046, 0.0045)], s, 0.0); }
            m.lathe(HANG, &[[if k == CORD_B { -0.040 } else { 0.004 }, 0.0032, 0.0, 0.0], [0.010, 0.0032, -1.0, 0.0]], m.seg(8, 4), 0.5);
            let a = At { e: [0.0, 1.0, 0.0], ..HANG };
            m.lathe(a, &[p(0.034, 0.0035), p(0.030, 0.0070), p(0.025, 0.018), p(0.020, 0.031), p(0.012, 0.0365), p(0.0, 0.037)], s, 0.0);
        }
        STEM => {
            m.mat = BRASS;
            let s = m.seg(24, 8);
            m.lathe(HANG, &[p(0.006, 0.0085), p(0.004, 0.0095), p(-0.010, 0.0095), p(-0.014, 0.0060), [0.010, 0.0060, -1.0, 0.0]], m.seg(12, 5), 0.5);
            let a = At { e: [0.0, 1.0, 0.0], ..HANG };
            m.lathe(a, &[p(0.044, 0.0065), p(0.040, 0.012), p(0.032, 0.020), p(0.022, 0.044), p(0.012, 0.055), p(0.0, 0.056)], s, 0.0);
        }
        ARM_B => {
            // a pipe out from the wall, bent down to the holder
            m.mat = BLACK;
            let n = m.seg(8, 4);
            let mut path = vec![([0.0, 0.085, 0.0], [0.0, 0.0, -1.0])];
            for i in 0..=n { let (s, c) = (i as f32 / n as f32 * PI * 0.5).sin_cos(); path.push(([0.0, 0.045 + 0.040 * c, -0.040 + 0.040 * s], Z4)); }
            path.push(([0.0, 0.020, 0.0], Z4));
            m.rod_sized(&path, 0.0085, m.seg(10, 5), 0.3);
            let a = At { o: [0.0, 0.085, 0.0], e: [0.0, 0.0, -1.0], ..HERE };
            m.lathe(a, &[p(0.012, 0.0085), p(0.012, 0.016), p(0.008, 0.040), p(0.0, 0.042)], m.seg(24, 8), 0.0);
            m.lathe(HANG, &[p(0.016, 0.0125), p(0.022, 0.0155), p(0.021, 0.0190), p(0.004, 0.0200), p(-0.018, 0.0195), p(-0.030, 0.0140), p(-0.034, 0.0080)], m.seg(20, 8), 0.0);
        }
        ARM => {
            m.mat = STEEL;
            m.block(HERE, Z4, [0.0125, 0.0125, 0.006], [0.0, 0.0, -0.5], [0.0, 0.0, 0.5], 0.002);
            let a = At { e: [0.0, 0.0, -1.0], ..HERE };
            m.block(a, [0.0, 0.0, 0.004], [0.045, 0.060, 0.004], Z4, Z4, 0.0015);
            for (x, y) in [(-0.032f32, 0.045f32), (0.032, 0.045), (-0.032, -0.045), (0.032, -0.045)] { let mut b = a; b.o = [x, y, 0.0]; if m.fine { m.lathe(b, &[p(0.0135, 0.0), p(0.0135, 0.006), p(0.008, 0.0065)], 6, 0.0); } }
        }
        POLE | POLE_B => {
            // a steel pole, wider at its foot, on a plate with gussets and bolts in a block of concrete
            let (s, z) = (m.seg(20, 8), if k == POLE_B { -0.24 } else { 0.0 });
            let top = if k == POLE_B { 0.11 } else { 0.006 };
            m.mat = STEEL;
            let a = At { o: [0.0, 0.0, z], ..STAND };
            m.lathe(a, &[[top, 0.0, 0.0, 0.0], [top, 0.012, 0.0, 0.42], [top - 0.004, 0.014, 0.0, 0.44], [0.0, 0.020, -1.0, 1.0]], s, 0.05);
            let foot = At { o: [0.0, 0.0, z], e: [0.0, -1.0, 0.0], ..HERE };
            m.block(foot, [0.0, 0.056, 0.0], [0.080, 0.006, 0.080], Z4, [0.9, 0.0, 0.9], 0.002);
            if m.fine {
                for (x, y) in [(1.0f32, 0.0f32), (-1.0, 0.0), (0.0, 1.0), (0.0, -1.0)] { m.block(foot, [x * 0.045, 0.092, y * 0.045], [if x != 0.0 { 0.020 } else { 0.003 }, 0.032, if y != 0.0 { 0.020 } else { 0.003 }], [x, 0.0, y], Z4, 0.0); }
                for (x, y) in [(1.0f32, 1.0f32), (-1.0, 1.0), (1.0, -1.0), (-1.0, -1.0)] { let mut b = At { o: [x * 0.060, 0.062, z + y * 0.060], ..STAND }; b.e = [x * 0.9, -1.0, y * 0.9]; m.lathe(b, &[p(0.022, 0.0), p(0.022, 0.006), p(0.014, 0.006), p(0.014, 0.011), p(0.0, 0.011)], 6, 0.0); }
            }
            m.mat = mat([0.36, 0.34, 0.31], 0.92, false, 0.0);
            m.block(foot, [0.0, -0.10, 0.0], [0.13, 0.15, 0.13], Z4, [1.0, 0.0, 1.0], 0.010);
            if k == POLE_B {
                m.mat = STEEL;
                let n = m.seg(8, 4);
                let mut path = vec![([0.0, 0.075, z], Z4), ([0.0, 0.075, -0.040], Z4)];
                for i in 1..=n { let (sn, c) = (i as f32 / n as f32 * PI * 0.5).sin_cos(); path.push(([0.0, 0.035 + 0.040 * c, -0.040 + 0.040 * sn], Z4)); }
                path.push(([0.0, 0.018, 0.0], Z4));
                m.rod(&path, 0.0085, m.seg(10, 5), false);
                m.mat = BLACK;
                m.lathe(HANG, &[p(0.016, 0.0125), p(0.022, 0.0155), p(0.021, 0.0190), p(0.004, 0.0200), p(-0.018, 0.0195), p(-0.030, 0.0140), p(-0.034, 0.0080)], m.seg(20, 8), 0.0);
            }
        }
        TRIPOD => {
            let sd = m.seg(10, 5);
            m.mat = BLACK;
            m.rod_sized(&[(Z4, Z4), ([0.0, 0.22, 0.0], [0.0, -1.0, 0.0])], 0.0125, sd, 1.0);
            m.mat = YELLOW;
            m.rod(&[([0.0, 0.80, 0.0], [0.0, -1.0, 0.0]), ([0.0, 0.18, 0.0], [0.0, -1.0, 0.0])], 0.0175, sd, true);
            m.mat = BLACK;
            let hub = |y: f32| At { o: [0.0, y, 0.0], e: [0.0, -1.0, 0.0], ..STAND };
            for y in [0.80f32, 0.60, 0.26] { m.lathe(hub(y), &[p(0.020, 0.018), p(0.020, 0.028), p(-0.020, 0.028), p(-0.020, 0.018)], m.seg(14, 6), 0.0); }
            for i in 0..3 {
                let (s, c) = ((i as f32 / 3.0 + 0.25) * 2.0 * PI).sin_cos();
                let at = |r: f32, y: f32| ([c * r, y, s * r], [0.0, -1.0, 0.0]);
                m.mat = YELLOW;
                m.rod(&[at(0.026, 0.60), at(0.46, 0.015)], 0.0105, sd, true);
                m.rod(&[at(0.026, 0.26), at(0.235, 0.318)], 0.007, m.seg(8, 4), true);
                m.mat = BLACK;
                m.rod(&[at(0.440, 0.042), at(0.473, 0.0)], 0.0145, sd, true);
            }
        }
        BRACKET => {
            m.mat = STEEL;
            m.block(HERE, Z4, [0.0125, 0.0125, 0.006], [0.0, 0.0, -0.5], [0.0, 0.0, 0.5], 0.002);
            m.block(At { e: [0.0, 0.0, -1.0], ..HERE }, [0.0, -0.006, 0.0], [0.019, 0.024, 0.019], Z4, Z4, 0.003);
        }
        LENS => { m.mat = GLASS; let s = m.seg(28, 10); m.lathe(HERE, &[[0.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 1.0]], s, 0.02); }
        _ => {}
    }
}
impl Make {
    /// a rod whose bends come from its size (`size` its usual one)
    fn rod_sized(&mut self, path: &[(V, V)], r: f32, sides: usize, size: f32) {
        let real: Vec<(V, V)> = path.iter().map(|(a, e)| (add(*a, mul(*e, size)), Z4)).collect();
        let from = self.s.pos.len() / 3;
        self.rod(&real, r, sides, false);
        for (i, (_, e)) in path.iter().enumerate() {
            for k in 0..=sides {
                let v = from + i * (sides + 1) + k;
                for a in 0..3 { self.s.pos[v * 3 + a] -= e[a] * size; self.s.ext[v * 4 + a] = (e[a].clamp(-1.0, 1.0) * 32767.0).round() as i16; }
            }
        }
    }
}
/// a lamp or a holder, near (level 0) or far (1)
pub fn shape(k: usize, level: usize) -> Shape {
    let mut m = Make { s: Shape::default(), fine: level == 0, mat: WHITE };
    lamp(&mut m, k);
    m.s
}

// ------------------------------------------------------------------------------------------------ where they stand
/// one part of a lamp where it stands
#[derive(Clone, Copy)]
struct Part {
    shape: u8,
    o: V,
    /// its turn
    q: [f32; 4],
    ext: V,
    tint: [f32; 4],
    /// a sphere round it, and what of it the eye sees (its largest side; a thin thing counts for less)
    mid: V, r: f32, see: f32,
    /// its light among the static ones, and its lit area (0: nothing of it is lit)
    slot: u32, area: f32,
}
fn quat(x: V, y: V, z: V) -> [f32; 4] {
    let t = x[0] + y[1] + z[2];
    if t > 0.0 { let s = (t + 1.0).sqrt() * 2.0; [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, 0.25 * s] }
    else if x[0] > y[1] && x[0] > z[2] { let s = (1.0 + x[0] - y[1] - z[2]).sqrt() * 2.0; [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s] }
    else if y[1] > z[2] { let s = (1.0 + y[1] - x[0] - z[2]).sqrt() * 2.0; [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s] }
    else { let s = (1.0 + z[2] - x[0] - y[1]).sqrt() * 2.0; [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s] }
}
const CELL: f32 = 64.0;
/// floats a part's row: its place from the origin and nothing, its turn, its size and nothing, its colour and whether it has one
pub const ROW: usize = 16;
const FAR: f32 = 320.0;

#[derive(Default)]
pub struct Fittings {
    pub on: bool,
    parts: Vec<Option<Part>>,
    free: Vec<u32>,
    owners: HashMap<u32, Vec<u32>>,
    cells: HashMap<(i32, i32), Vec<u32>>,
    dirty: bool,
    at: V,
    /// the parts by the camera (`rows` in the same order), then this frame's lists
    near: Vec<u32>,
    pub rows: Vec<f32>,
    pub glow: Vec<f32>,
    pub list: Vec<f32>,
    /// start and count of each shape's two levels in `list`
    pub runs: Vec<u32>,
    was: Vec<f32>,
    was_runs: Vec<u32>,
    pub origin: [f32; 3],
    pub known: u32,
    /// a torch was put somewhere (its files are asked for then, not when it is first near)
    pub torch: bool,
}
fn cell(o: V) -> (i32, i32) { ((o[0] / CELL).floor() as i32, (o[2] / CELL).floor() as i32) }

impl Fittings {
    pub fn remove(&mut self, owner: u32) {
        for i in self.owners.remove(&owner).unwrap_or_default() {
            if let Some(p) = self.parts[i as usize].take() { if let Some(c) = self.cells.get_mut(&cell(p.o)) { c.retain(|x| *x != i); } self.known -= 1; }
            self.free.push(i);
            self.dirty = true;
        }
    }
    fn put(&mut self, owner: u32, p: Part) {
        let i = match self.free.pop() { Some(i) => { self.parts[i as usize] = Some(p); i } None => { self.parts.push(Some(p)); self.parts.len() as u32 - 1 } };
        self.cells.entry(cell(p.o)).or_default().push(i);
        self.owners.entry(owner).or_default().push(i);
        self.known += 1;
        self.dirty = true;
    }
    /// a light's lamp and what holds it, from the numbers it was set with (placed.rs DEF)
    pub fn set(&mut self, owner: u32, d: &[f32], e: &[f32], rec: &[f32], slot: u32) {
        debug_assert_eq!(d.len(), DEF);
        let k = d[33] as usize;
        if k == 0 || k > TORCH_B || d[32] < 0.5 { return; }
        self.torch |= k >= TORCH_A;
        let (sb, cb) = (d[12] * PI / 180.0).sin_cos();
        let (st, ct) = (d[13] * PI / 180.0).sin_cos();
        let f = [sb * ct, -st, -cb * ct];
        let (o, x) = ([d[0], d[1], d[2]], [e[1], e[2], e[3]]);
        let y = cross(f, x);
        let tint = [lin(d[36]), lin(d[37]), lin(d[38]), if d[36] >= 0.0 { 1.0 } else { 0.0 }];
        let (hl, hh, rad) = (d[15] * 0.5, d[16] * 0.5, d[17]);
        // its size, its half diagonal, and its lit area
        let (ext, r, area) = match k {
            TUBE_BARE | BATTEN | BATTEN2 => ([hl, 0.0, 0.0], hl + 0.05, 4.0 * hl * 0.013),
            FLAT_ROUND | DOWN_ROUND | DOME | BULKHEAD => ([hl; 3], hl + 0.05, PI * hl * hl),
            GLOBE => ([rad; 3], rad + 0.04, PI * rad * rad),
            FLAT_SQUARE | DOWN_SQUARE | SLAB | TWIN | QUAD | STADIUM | HALOGEN => ([hl, hh, 0.0], (hl * hl + hh * hh).sqrt() + 0.06, 4.0 * hl * hh),
            CHANDELIER => ([0.0; 3], 0.36, 0.01),
            WOVEN | ENAMEL => ([0.0; 3], 0.22, 0.003),
            _ => ([0.0; 3], 0.10, 0.003),
        };
        let q = quat(x, y, f);
        let see = match k { CHANDELIER => 0.5, TUBE_BARE | BATTEN | BATTEN2 => hl * 0.7, _ => r * 1.6 };
        self.put(owner, Part { shape: k as u8, o, q, ext, tint, mid: add(o, mul(f, -0.05)), r: r + 0.05, see, slot, area });
        if k >= TORCH_A { self.put(owner, Part { shape: LENS as u8, o, q, ext: [rec[12]; 3], tint: [0.0; 4], mid: o, r: 0.05, see: 0.16, slot, area: PI * rec[12] * rec[12] }); return; }
        // what holds it, from where the lamp's back ends
        let (len, a) = (d[35].max(0.02), add(o, mul(f, -d[39])));
        let bulb = k <= ONION;
        let h = match d[34] as u32 { 1 => if bulb { ROSE_B } else { return }, 2 => if bulb { CORD_B } else { CORD }, 3 => if bulb { CORD_B } else { STEM }, 4 => if bulb { ARM_B } else { ARM }, 5 => if bulb { POLE_B } else { POLE }, 6 => TRIPOD, _ => return };
        let up = [0.0, 1.0, 0.0];
        // a pole stands clear of what it holds, on a bracket: a flood tipped down brings its lower edge back over the pole, a shade hangs round it
        let mut a = a;
        if (h == POLE || h == TRIPOD) && k != GLOBE && k != CHANDELIER {
            let clear = match k { WOVEN | ENAMEL => 0.22, SLAB | TWIN | QUAD | STADIUM | HALOGEN | FLAT_SQUARE | DOWN_SQUARE => hh * st.abs(), _ => hl * st.abs() };
            let s = clear + if h == POLE { 0.014 + 0.44 * (len * 0.0075).min(0.12) } else { 0.0125 } + 0.03;
            let back = [-sb, 0.0, cb];
            self.put(owner, Part { shape: BRACKET as u8, o: a, q: quat([-cb, 0.0, -sb], up, [sb, 0.0, -cb]), ext: [0.0, 0.0, s], tint, mid: add(a, mul(back, s * 0.5)), r: s * 0.5 + 0.12, see: 0.10 + s * 0.3, slot, area: 0.0 });
            a = add(a, mul(back, s));
        }
        let (hq, ext, mid, r, see) = match h {
            ROSE_B => (q, [0.0; 3], a, 0.07, 0.12),
            CORD_B | CORD | STEM => (quat([-cb, 0.0, -sb], up, [sb, 0.0, -cb]), [0.0, len, 0.0], add(a, [0.0, len * 0.5, 0.0]), len * 0.5 + 0.06, 0.10),
            ARM_B | ARM => (quat([-cb, 0.0, -sb], up, [sb, 0.0, -cb]), [0.0, 0.0, len], add(a, mul([sb, 0.0, -cb], -len * 0.5)), len * 0.5 + 0.12, 0.10 + len * 0.3),
            _ => { let w = (len * 0.0075).min(0.12); (quat([-cb, 0.0, -sb], up, [sb, 0.0, -cb]), [w, len, w], add(a, [0.0, -len * 0.5, 0.0]), len * 0.5 + 0.6, 0.3 + len * 0.18) }
        };
        self.put(owner, Part { shape: h as u8, o: a, q: hq, ext, tint, mid, r, see, slot, area: 0.0 });
    }

    /// This frame's lamps: those by the camera, in view, by shape and level. `reach`: how many metres off a metre of lamp is drawn, `cap`: parts at most.
    /// What changed since the last frame: 1 the rows, 2 the lists, 4 the light of the lit parts
    pub fn frame(&mut self, cam: &[f32], cap: usize, reach: f32, recs: &[f32], ext: &[f32], time: f32, hour: f32) -> u32 {
        if !self.on { return 0; }
        let (eye, mut out) = ([cam[16], cam[17], cam[18]], 0);
        let moved = sub(eye, self.at);
        if self.dirty || dot(moved, moved) > 16.0 {
            out |= 1;
            self.dirty = false;
            self.at = eye;
            self.near.clear();
            let n = (FAR / CELL).ceil() as i32;
            let (cx, cz) = cell(eye);
            let parts = &self.parts;
            for x in cx - n..=cx + n { for z in cz - n..=cz + n {
                let Some(c) = self.cells.get(&(x, z)) else { continue };
                // (four metres more: the camera goes that far before they are gathered again)
                self.near.extend(c.iter().copied().filter(|i| { let p = parts[*i as usize].as_ref().unwrap(); let d = sub(p.mid, eye); let far = (p.see * reach).min(FAR) + 4.0; dot(d, d) < far * far }));
            } }
            let far = |i: &u32| { let p = parts[*i as usize].as_ref().unwrap(); let d = sub(p.mid, eye); dot(d, d) / (p.see * p.see) };
            if self.near.len() > cap { self.near.select_nth_unstable_by(cap, |a, b| far(a).total_cmp(&far(b))); self.near.truncate(cap); }
            self.near.sort_unstable_by_key(|i| parts[*i as usize].as_ref().unwrap().shape);
            self.origin = [eye[0].round(), eye[1].round(), eye[2].round()];
            // (as the texture has them: four lines of `cap` texels, a part's four one under the other)
            self.rows.resize(cap * 16, 0.0);
            for (k, i) in self.near.iter().enumerate() {
                let p = parts[*i as usize].as_ref().unwrap();
                let o = sub(p.o, self.origin);
                for (line, v) in [[o[0], o[1], o[2], 0.0], p.q, [p.ext[0], p.ext[1], p.ext[2], 0.0], p.tint].iter().enumerate() { self.rows[(line * cap + k) * 4..][..4].copy_from_slice(v); }
            }
        }
        core::mem::swap(&mut self.list, &mut self.was);
        core::mem::swap(&mut self.runs, &mut self.was_runs);
        self.list.clear();
        self.runs.clear();
        self.runs.resize(SHAPES * 4, 0);
        self.glow.resize(self.near.len() * 4, 0.0);
        // the view's four sides, as ways in view space
        let (ty, tx) = (cam[19], cam[19] * cam[20]);
        let (ky, kx) = (1.0 / (1.0 + ty * ty).sqrt(), 1.0 / (1.0 + tx * tx).sqrt());
        let (units, night) = (cam[26], cam[25] > 0.5);
        let mut j = 0;
        while j < self.near.len() {
            let shape = self.parts[self.near[j] as usize].as_ref().unwrap().shape;
            let end = j + self.near[j..].iter().take_while(|i| self.parts[**i as usize].as_ref().unwrap().shape == shape).count();
            for level in 0..2 {
                let from = self.list.len();
                for row in j..end {
                    let q = self.parts[self.near[row] as usize].as_ref().unwrap();
                    let d = sub(q.mid, eye);
                    let (d2, far) = (dot(d, d), (q.see * reach).min(FAR));
                    if d2 > far * far { continue; }
                    // (finer within an eighth of how far it is drawn)
                    let close = far * 0.125 + q.r;
                    if (d2 > close * close) != (level == 1) { continue; }
                    let v = |r: usize| cam[r] * q.mid[0] + cam[r + 4] * q.mid[1] + cam[r + 8] * q.mid[2] + cam[r + 12];
                    let (x, y, z) = (v(0), v(1), -v(2));
                    if z < -q.r || (x.abs() - z * tx) * kx > q.r || (y.abs() - z * ty) * ky > q.r { continue; }
                    self.list.push(row as f32);
                    if q.area > 0.0 {
                        let s = q.slot as usize;
                        let (r, e) = (&recs[s * REC..(s + 1) * REC], &ext[s * EXT..(s + 1) * EXT]);
                        let mut g = [0.0; 3];
                        if lit(e, r[14] as u32, night, hour) {
                            // (as its lit face alone is drawn, bodies.ts: what a picture can show of its brightness)
                            let l = mul([r[8], r[9], r[10]], burn(e, time, hour) * units / q.area);
                            let y = (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]).max(1e-5);
                            g = mul(l, 6.0 / (y + 14.0));
                        }
                        let o = &mut self.glow[row * 4..row * 4 + 3];
                        if (o[0] - g[0]).abs() + (o[1] - g[1]).abs() + (o[2] - g[2]).abs() > 0.004 { o.copy_from_slice(&g); out |= 4; }
                    }
                }
                let at = (shape as usize * 2 + level) * 2;
                self.runs[at] = from as u32;
                self.runs[at + 1] = (self.list.len() - from) as u32;
            }
            j = end;
        }
        if self.list != self.was || self.runs != self.was_runs { out |= 2; }
        // (the rows moved: their light with them)
        if out & 1 != 0 { out |= 4; }
        out
    }
}

/// a shape's arrays, asked for once at load
#[wasm_bindgen]
pub struct LampShape { s: Shape }
#[wasm_bindgen]
impl LampShape {
    #[wasm_bindgen(constructor)]
    pub fn new(shape_no: usize, level: usize) -> LampShape { LampShape { s: shape(shape_no, level) } }
    pub fn pos(&self) -> Vec<f32> { self.s.pos.clone() }
    pub fn nrm(&self) -> Vec<i8> { self.s.nrm.clone() }
    pub fn ext(&self) -> Vec<i16> { self.s.ext.clone() }
    pub fn col(&self) -> Vec<u8> { self.s.col.clone() }
    pub fn idx(&self) -> Vec<u16> { self.s.idx.clone() }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_shape_is_whole_and_faces_out() {
        for k in 1..SHAPES {
            if k == TORCH_A || k == TORCH_B { continue; }
            let mut counts = [0; 2];
            for level in 0..2 {
                let s = shape(k, level);
                counts[level] = s.idx.len() / 3;
                assert!(!s.idx.is_empty(), "shape {k} is empty");
                assert!(s.pos.len() / 3 < 65535 && s.pos.iter().all(|x| x.is_finite()), "shape {k}");
                // at a usual size, every triangle faces the way its corners say
                let size = match k { TUBE_BARE | BATTEN | BATTEN2 => [0.6, 0.0, 0.0], CORD | CORD_B | STEM => [0.0, 0.6, 0.0], ARM | ARM_B | BRACKET => [0.0, 0.0, 0.3], POLE | POLE_B | TRIPOD => [0.04, 4.0, 0.04], _ => [0.12; 3] };
                let at = |i: u16| { let i = i as usize; [0, 1, 2].map(|a| s.pos[i * 3 + a] + s.ext[i * 4 + a] as f32 / 32767.0 * size[a]) };
                let mut wrong = 0;
                for t in s.idx.chunks(3) {
                    let (a, b, c) = (at(t[0]), at(t[1]), at(t[2]));
                    let n = cross(sub(b, a), sub(c, a));
                    if dot(n, n) < 1e-18 { continue; }
                    let m = t.iter().fold([0.0; 3], |m, i| add(m, [0, 1, 2].map(|a| s.nrm[*i as usize * 4 + a] as f32)));
                    if dot(unit(n), unit(m)) < 0.2 { wrong += 1; }
                }
                // (the spiral bulb's glass turns tighter than it is thick where its two strands join)
                assert!(wrong * 150 <= counts[level], "shape {k} level {level}: {wrong} of {} triangles face the wrong way", counts[level]);
            }
            println!("shape {k}: {} and {} triangles", counts[0], counts[1]);
            assert!(counts[1] <= counts[0], "shape {k}: {counts:?}");
        }
    }
    #[test]
    fn a_turn_is_its_axes() {
        for (b, d) in [(0.0f32, 90.0f32), (30.0, 45.0), (200.0, -90.0), (310.0, 0.0)] {
            let ((sb, cb), (st, ct)) = ((b.to_radians()).sin_cos(), (d.to_radians()).sin_cos());
            let (f, x) = ([sb * ct, -st, -cb * ct], [cb, 0.0, sb]);
            let q = quat(x, cross(f, x), f);
            let turn = |v: V| { let u = [q[0], q[1], q[2]]; let t = mul(cross(u, v), 2.0); add(add(v, mul(t, q[3])), cross(u, t)) };
            for (v, w) in [([0.0, 0.0, 1.0], f), ([1.0, 0.0, 0.0], x)] { let g = sub(turn(v), w); assert!(dot(g, g) < 1e-6, "{b} {d}: {g:?}"); }
        }
    }
}
