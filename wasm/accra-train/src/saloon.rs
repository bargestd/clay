//! The saloon of unit 002 (docs/research/train, step 3; Kobina, 29 Dec 2026: "build the saloon with my seats"): its lining and windows' reveals, stepped
//! ceiling with its two lamp ducts, racks, heaters, floors at three heights with their steps, toilet, gangway, the cab's door from this side, poles, signs; and
//! the table of where Kobina's two seats stand. From the photographs of the Links (docs/screens/rail/refs/train/link-saloon-*.jpg, sources.md); 002's own inside
//! is in one photograph alone, so its seats' places are ours, laid to its windows, which are known.
//! Light: every corner of it, and every corner of every seat where that seat stands, carries how much of the sky the windows show it and how much of the ceiling's
//! lamps, with the seats, the toilet and the cupboards in the way. A map of what stands how high says so here, and in the shader where the sun is stopped.
//! A car's axes: x to its cab from the joint, y to its left, z up from the rails.
use crate::cab::{extinguisher, id::*, loft, pierced, ring, sheet, WAY};
use crate::desk::Fr;
use crate::pesa::{self, Body, DOOR};
use crate::skin::{Shape, Skin, Surface};
use crate::solid::{add, cross, dot, mul, sub, unit, Solid, V3};
use std::f32::consts::PI;

/// the saloon's own paints, after the cab's (src/rail/pesaDesk.ts PAINT, in this order)
pub mod own {
    pub const RACK: u8 = 43; pub const HEATER: u8 = 44; pub const PERF: u8 = 45; pub const GLOSS: u8 = 46; pub const PANEL: u8 = 47; pub const FOLD: u8 = 48; pub const RAIL: u8 = 49; pub const PANE_IN: u8 = 50; pub const SIGN: u8 = 51; pub const SHOW: u8 = 52; /** a door's button (its ring is lit once it is released), the lamp over a doorway, a mirror */ pub const BUTTON: u8 = 53; pub const WARN: u8 = 54; pub const MIRROR: u8 = 55;
}
use own::*;

const BACK: f32 = 17.96; const FRONT: f32 = 0.34; const HIGH: f32 = 1.12; const LOW: f32 = 0.62; const JOINT: f32 = 1.0; const TOP: f32 = 3.16; const CEIL: f32 = 3.45;
/// where the steps' edges are, from the low floor up each way
const UP: [f32; 3] = [10.36, 10.63, 10.90]; const DOWN: [f32; 2] = [3.27, 3.0];
/// the toilet of the red car: from, to, its wall on the aisle
const WC: [f32; 3] = [3.96, 6.80, -0.12];
/// the cupboards by the steps: from, to, how far in, how high
const CUP: [f32; 4] = [10.40, 10.93, 0.66, 2.30];
pub(crate) fn floor_at(x: f32) -> f32 { if x > UP[2] { HIGH } else if x > UP[1] { LOW + 0.3333 } else if x > UP[0] { LOW + 0.1667 } else if x > DOWN[0] { LOW } else if x > DOWN[1] { LOW + 0.19 } else { JOINT } }
fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

// ------------------------------------------------------------------ the seats
/// where a seat stands: its back's foot, which way it looks (1: the cab), which it is (0 the bench for two, 1 the single)
#[derive(Clone, Copy)]
pub struct Seat { pub p: V3, pub f: f32, pub kind: usize }
pub fn seats(red: bool) -> Vec<Seat> {
    let mut o = vec![]; const Y: f32 = 1.335 - 0.514;
    for d in [1.0f32, -1.0] {
        let mut bench = |x: f32, f: f32| o.push(Seat { p: [x, d * Y, floor_at(x + f * 0.2)], f, kind: 0 });
        // (bays between the windows' middles; by the cab's door and by the steps the last looks away from the wall)
        for (x, f) in [(12.535, -1.0), (12.56, 1.0), (14.345, -1.0), (14.37, 1.0), (16.13, -1.0), (16.155, 1.0), (17.94, -1.0)] { bench(x, f); }
        if !red { for (x, f) in [(3.32, 1.0), (5.09, -1.0), (5.115, 1.0), (6.885, -1.0)] { bench(x, f); } }
        for (x, f) in [(1.07, 1.0), (2.86, -1.0)] { bench(x, f); }
        // the singles by the wall: they are held to it on their left, so those on the other side look the other way
        let at: &[f32] = if red && d > 0.0 { &[3.42, 4.26, 5.10, 5.94, 6.92, 7.76] } else { &[6.96, 7.80] };
        for &x in at { o.push(Seat { p: [if d > 0.0 { x } else { x + 0.54 }, d * (1.335 - 0.24), LOW], f: d, kind: 1 }); }
    }
    o
}
/// Kobina's seats as tools/train/seatpack.py packs them: the bench near, middle and far, then the single; y up, x ahead of the sitter
pub struct Mesh { pub p: Vec<V3>, pub n: Vec<V3>, pub uv: Vec<u16>, pub i: Vec<u32> }
pub fn unpack(b: &[u8]) -> Vec<Mesh> {
    assert!(&b[..4] == b"SEA1"); let u = |o: usize| u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) as usize; let h = |o: usize| u16::from_le_bytes([b[o], b[o + 1]]);
    let mut o = 52; (0..6).map(|k| { let (nv, ni) = (u(4 + k * 8), u(8 + k * 8));
        let p = (0..nv).map(|i| [0, 1, 2].map(|e| h(o + i * 6 + e * 2) as i16 as f32 * 1e-4)).collect(); o += nv * 6;
        let n = (0..nv).map(|i| [0, 1, 2].map(|e| b[o + i * 3 + e] as i8 as f32 / 127.0)).collect(); o += nv * 3;
        let uv = (0..nv * 2).map(|i| h(o + i * 2)).collect(); o += nv * 4;
        let i = (0..ni).map(|i| h(o + i * 2) as u32).collect(); o += ni * 2; Mesh { p, n, uv, i } }).collect()
}
/// a seat's own place or way in the car's axes
fn put(s: &Seat, p: V3, w: f32) -> V3 { [s.p[0] * w + s.f * p[0], s.p[1] * w - s.f * p[2], s.p[2] * w + p[1]] }

// ------------------------------------------------------------------ what stands in the light's way
pub const NX: usize = 728; pub const NY: usize = 112; const CELL: f32 = 0.025; pub const BASE: f32 = 0.5; pub const TALL: f32 = 3.1;
/// how high what stands on each 2.5 cm of the floor is, from 0.5 m over the rails (0) to 3.6 (255)
pub struct Tops(pub Vec<u8>);
impl Tops {
    pub fn new(red: bool) -> Tops {
        let mut t = vec![0.0f32; NX * NY]; let all = seats(red);
        for j in 0..NY { let y = (j as f32 + 0.5) * CELL - 1.4; for i in 0..NX { let x = (i as f32 + 0.5) * CELL; let mut z = floor_at(x);
            if red && x > WC[0] && x < WC[1] && y < WC[2] { z = 3.6; }
            if x > CUP[0] && x < CUP[1] && y.abs() > CUP[2] { z = z.max(CUP[3]); }
            for s in &all { let (a, b) = ((x - s.p[0]) * s.f, (y - s.p[1]).abs()); if a < 0.0 || b > if s.kind == 0 { 0.514 } else { 0.236 } { continue; }
                let h = if s.kind == 0 { if a < 0.16 { 1.17 } else if a < 0.26 { 0.85 } else if a < 0.71 { 0.50 } else { continue } } else if a < 0.12 { 0.83 } else if a < 0.20 { 0.65 } else if a < 0.54 { 0.44 } else { continue }; z = z.max(s.p[2] + h); }
            t[j * NX + i] = z; } }
        Tops(t.iter().map(|z| ((z - BASE) / TALL * 255.0).round().clamp(0.0, 255.0) as u8).collect())
    }
    fn at(&self, x: f32, y: f32) -> f32 { let (i, j) = ((x / CELL) as i32, ((y + 1.4) / CELL) as i32); if i < 0 || j < 0 || i >= NX as i32 || j >= NY as i32 { return 0.0; } self.0[j as usize * NX + i as usize] as f32 / 255.0 * TALL + BASE }
    fn blocked(&self, a: V3, d: V3) -> bool { let l = (d[0] * d[0] + d[1] * d[1]).sqrt(); let n = ((l / 0.10) as i32).clamp(1, 24); (1..n).any(|k| { let t = k as f32 / n as f32; let z = a[2] + d[2] * t; z < 2.4 && self.at(a[0] + d[0] * t, a[1] + d[1] * t) > z + 0.02 || z >= 2.4 && z < 3.3 && self.at(a[0] + d[0] * t, a[1] + d[1] * t) > 3.3 }) }
}

// ------------------------------------------------------------------ light
struct Pane { p: V3, n: V3, a: f32 }
pub struct Light { panes: Vec<Pane>, lamps: Vec<V3>, pub tops: Tops }
const LAMPS: usize = 9;
/// a lamp's middle and half its length, along each duct
fn lamp(k: usize) -> (f32, f32) { (1.35 + 1.9 * k as f32, 0.46) }
impl Light {
    pub fn new(red: bool) -> Light {
        let mut panes = vec![];
        for left in [true, false] { let d = if left { 1.0f32 } else { -1.0 };
            for r in pesa::sides(red, left).panes.iter().copied().chain([[8.90, 9.18, 1.45, 2.78], [9.58, 9.86, 1.45, 2.78]]) {
                let (nx, nz) = ((((r[1] - r[0]) / 0.38).ceil() as usize).max(1), 3); for i in 0..nx { for j in 0..nz { let (w, h) = ((r[1] - r[0]) / nx as f32, (r[3] - r[2]) / nz as f32);
                    panes.push(Pane { p: [r[0] + w * (i as f32 + 0.5), d * 1.41, r[2] + h * (j as f32 + 0.5)], n: [0.0, -d, 0.0], a: w * h }); } } } }
        let lamps = (0..LAMPS).flat_map(|k| { let (x, h) = lamp(k); [-0.37f32, 0.37].into_iter().flat_map(move |y| [-0.5f32, 0.5].map(|t| [x + h * t, y, CEIL - 0.04])) }).collect();
        Light { panes, lamps, tops: Tops::new(red) }
    }
    /// at a place that faces `n`: the share of its sky that is window, with what the pale walls give back; the lamps' light. (roots, in bytes)
    pub fn at(&self, p: V3, n: V3) -> [u8; 2] {
        let o = add(p, mul(n, 0.05)); let mut e = 0.0f32;
        for q in &self.panes { let d = sub(q.p, o); if d[0].abs() > 5.0 { continue; } let g = -d[1] * q.n[1]; let c = dot(d, n); if c <= 0.0 || g <= 0.0 { continue; }
            let l2 = dot(d, d); let k = c * g * q.a / (PI * l2 * l2.max(q.a * 0.5)); if k < 4e-4 || self.tops.blocked(o, d) { continue; } e += k; }
        // (what the pale lining, the ceiling and the floor give back; less of it down between the seats)
        let z = o[2] - floor_at(o[0]); let open = { let mut u = 0.0; for (a, b) in [(0.25f32, 0.0f32), (-0.25, 0.0), (0.0, 0.25), (0.0, -0.25)] { if self.tops.at(o[0] + a, o[1] + b) < o[2] + 0.15 { u += 0.25; } } u };
        let back = (0.075 + 0.060 * smooth(0.0, 1.6, z)) * (0.45 + 0.55 * open) * (1.0 + 0.25 * n[2]);
        let mut m = (0.13 + 0.07 * smooth(0.0, 2.2, z)) * (0.45 + 0.55 * open);
        for q in &self.lamps { let d = sub(*q, o); if d[0].abs() > 4.0 { continue; } let l2 = dot(d, d).max(0.03); let l = l2.sqrt(); let (c, g) = (dot(d, n) / l, d[2] / l); if c <= 0.0 || g <= 0.0 { continue; } let k = 0.17 * c * g.max(0.15) / l2; if k < 2e-3 || self.tops.blocked(o, d) { continue; } m += k; }
        let b = |v: f32| (v.clamp(0.0, 1.0).sqrt() * 255.0) as u8; [b(e.min(0.9) + back), b(m * 0.8)]
    }
}
/// every seat of a kind in both cars (a row each), every corner of its three levels one after another: its light, two bytes
pub fn seat_light(all: &[Mesh], kind: usize, light: &[Light]) -> Vec<u8> {
    let mut o = vec![];
    for red in [false, true] { for s in seats(red).iter().filter(|s| s.kind == kind) { for m in &all[kind * 3..kind * 3 + 3] { for (p, n) in m.p.iter().zip(&m.n) { o.extend(light[red as usize].at(put(s, *p, 1.0), put(s, *n, 0.0))); } } } }
    o
}
/// how far each place on a side is from its panes' edges (first byte) and its doors' slots' (second): 0.5 on the edge, 0.16 m either way
pub const MW: usize = 576; pub const MH: usize = 88;
pub fn mask() -> Vec<u8> {
    let mut o = Vec::with_capacity(MW * MH * 8);
    for red in [false, true] { for left in [true, false] { let panes = pesa::sides(red, left).panes; for j in 0..MH { let z = BASE + 2.8 * (j as f32 + 0.5) / MH as f32; for i in 0..MW { let x = 18.2 * (i as f32 + 0.5) / MW as f32;
        let f = |r: &[[f32; 4]], c: f32| ((0.5 + r.iter().fold(9.0f32, |m, r| m.min(pesa::rect(x, z, *r, c))) / 0.32).clamp(0.0, 1.0) * 255.0) as u8;
        o.push(f(&panes, 0.09)); o.push(f(&[[8.90, 9.18, 1.45, 2.78], [9.58, 9.86, 1.45, 2.78]], 0.12)); } } } }
    o
}

// ------------------------------------------------------------------ the shell
/// the lining: the body's surface moved in, drawn back round each window
struct Lining { win: Vec<[f32; 4]> }
impl Lining { fn off(&self, p: V3) -> f32 { self.win.iter().fold(9.0f32, |m, r| m.min(pesa::rect(p[0], p[2], *r, 0.11))) } }
impl Surface for Lining {
    fn at(&self, u: f32, v: f32) -> V3 { let p = Body.at(u, v); sub(p, mul(Body.normal(u, v), 0.066 + 0.032 * smooth(0.016, 0.085, self.off(p)))) }
    fn normal(&self, u: f32, v: f32) -> V3 { let (e, h) = (3e-4, 8e-4); let (u0, u1) = ((u - e).max(0.0), u + e); unit(cross(sub(self.at(u, v + h), self.at(u, v - h)), sub(self.at(u1, v), self.at(u0, v)))) }
}
/// the inside face of a side, `d` 1 for the left: u is right as one looks at it, n into the car
fn side(d: f32, x: f32, z: f32) -> Fr { Fr { o: [x, d * 1.334, z], u: [d, 0.0, 0.0], v: [0.0, 0.0, 1.0], n: [0.0, -d, 0.0] } }
fn block(s: &mut Solid, f: &Fr, lo: V3, hi: V3, r: f32, id: u8) { s.cuboid_at(f.u, f.v, f.n, f.o, lo, hi, r, id); }
/// a box by its corners in any order
fn bx(s: &mut Solid, a: V3, b: V3, r: f32, id: u8) { let lo = [0, 1, 2].map(|k| a[k].min(b[k])); let hi = [0, 1, 2].map(|k| a[k].max(b[k])); s.cuboid(lo, hi, r, id); }

/// laid as an outside, then turned about: the saloon sees its other face
fn inside(s: &mut Solid, k: &Skin, ids: &[u8], lift: f32, left: bool) {
    let mut t = Solid::new(s.fine); k.lay(&mut t, &|t| ids.contains(&t.id), lift, left);
    for n in t.n.iter_mut() { *n = -*n; } for q in t.i.chunks_exact_mut(3) { q.swap(1, 2); }
    let b = s.count(); s.p.extend(&t.p); s.n.extend(&t.n); s.a.extend(&t.a); s.i.extend(t.i.iter().map(|i| i + b));
}
fn lining(s: &mut Solid, g: &mut Solid, red: bool, near: bool) {
    let (du, nv) = if near { (0.30, 18) } else { (1.2, 6) }; let (v0, v1) = (Body::v_of(0.55), Body::v_of(TOP + 0.10));
    let n = (15.25f32 / du) as usize; let us: Vec<f32> = (0..=n).map(|k| k as f32 / n as f32).chain((1..=if near { 9 } else { 3 }).map(|k| 1.0 + 0.45 * k as f32 / if near { 9.0 } else { 3.0 })).collect();
    let vs: Vec<f32> = (0..=nv).map(|k| v0 + (v1 - v0) * k as f32 / nv as f32).collect();
    for left in [true, false] {
        let sf = Lining { win: pesa::sides(red, left).panes };
        let f_end = |p: V3| (BACK - p[0]).min(p[0] - FRONT).min(TOP - p[2]);
        let f_foot = |p: V3| (p[2] - 1.08).max(10.98 - p[0]).min((p[2] - 0.96).max(p[0] - 2.95)).min(p[2] - 0.60);
        let f_win = |p: V3| sf.off(p) - 0.016; let f_door = |p: V3| pesa::rect(p[0], p[2], DOOR, 0.05); let f_trim = |p: V3| f_door(p) - 0.045; let f_hole = |p: V3| f_door(p) + 0.005;      // (a little inside the skin's own edge: the two would fight)
        let mut k = Skin::grid(&sf, &us, &vs, LINING);
        let sh: Vec<Shape> = vec![Box::new(f_end), Box::new(f_foot), Box::new(f_win), Box::new(f_hole)];
        k.refine(&sh, if near { 0.0055 } else { 0.04 }, if near { 0.007 } else { 0.04 });
        k.cut(&f_end, &[LINING], OUT); k.cut(&f_foot, &[LINING], OUT);
        k.cut(&f_win, &[LINING], OUT - 2); k.cut(&f_hole, &[LINING], OUT - 3); k.cut(&f_trim, &[LINING], DARK);
        inside(s, &k, &[LINING, DARK], 0.0, left);
        for (i, j, t) in k.rim(&|t| t.id == LINING || t.id == DARK, Some(&|t| t.id == OUT - 2 || t.id == OUT - 3)) {
            let m = |q: V3| if left { q } else { [q[0], -q[1], q[2]] }; let door = t.id == DARK; let deep = if door { 0.050 } else { 0.012 };
            let at = |i: u32, f: f32| { let q = k.uv[i as usize]; let a = k.p[i as usize]; let b = sub(Body.at(q[0], q[1]), mul(Body.normal(q[0], q[1]), deep)); add(a, mul(sub(b, a), f)) };
            let (a, b, c, e) = (m(at(i, 0.0)), m(at(j, 0.0)), m(at(j, 1.0)), m(at(i, 1.0))); let p = k.p[i as usize];
            let r = if door { DOOR } else { *sf.win.iter().min_by(|a, b| pesa::rect(p[0], p[2], **a, 0.1).total_cmp(&pesa::rect(p[0], p[2], **b, 0.1))).unwrap() };
            let hole = [0.5 * (r[0] + r[1]), a[1], 0.5 * (r[2] + r[3])]; let idp = t.id;
            if dot(cross(sub(b, a), sub(c, a)), sub(hole, a)) > 0.0 { s.face(&[a, b, c, e], idp) } else { s.face(&[a, e, c, b], idp) }
        }
        // the doors' leaves from within, each a pressed panel with its slot of glass (parts 1 and 2: they go with the leaves outside)
        let mut k = Skin::grid(&Body, &[0.545, 0.60, 0.655], &[Body::v_of(0.6), Body::v_of(1.0), Body::v_of(1.45), Body::v_of(2.1), Body::v_of(2.78), Body::v_of(3.05)], LINING);
        let slots = |p: V3| pesa::rect(p[0], p[2], [8.90, 9.18, 1.45, 2.78], 0.12).min(pesa::rect(p[0], p[2], [9.58, 9.86, 1.45, 2.78], 0.12)); let gap = |p: V3| f_door(p).max(0.007 - (p[0] - 9.38).abs()) + 0.012;
        k.refine(&[Box::new(slots) as Shape, Box::new(gap)], 0.004, if near { 0.005 } else { 0.03 });
        k.cut_part(&|p| p[0] - 9.38, &[LINING], LINING, Some(2)); k.cut_part(&|p| 9.38 - p[0], &[LINING], LINING, Some(1));
        k.cut(&|p| -gap(p), &[LINING], OUT); k.cut(&|p| slots(p) - 0.030, &[LINING], DARK); k.cut(&slots, &[DARK], OUT - 2);
        inside(s, &k, &[LINING, DARK], -0.046, left); if near { inside(g, &k, &[OUT - 2], -0.030, left); }
        // the windows' own glass from within
        if near { let q = k_glass(&sf.win, near); inside(g, &q, &[PANE_IN], -0.016, left); }
    }
    for a in g.a.chunks_exact_mut(4) { if a[0] == OUT - 2 { a[0] = PANE_IN; } }
}
fn k_glass<'a>(win: &[[f32; 4]], near: bool) -> Skin<'a> {
    let us: Vec<f32> = (0..=30).map(|k| k as f32 / 30.0).chain([1.08, 1.16, 1.24, 1.32, 1.40]).collect(); let vs: Vec<f32> = (0..=5).map(|k| Body::v_of(1.55 + 1.5 * k as f32 / 5.0)).collect();
    let mut k = Skin::grid(&Body, &us, &vs, OUT); let f = |p: V3| win.iter().fold(9.0f32, |m, r| m.min(pesa::rect(p[0], p[2], *r, 0.09))); k.refine(&[Box::new(f) as Shape], 0.006, if near { 0.006 } else { 0.03 }); k.cut(&f, &[OUT], PANE_IN); k
}

/// half the ceiling's section from the lining to its middle: out, up, paint; a smooth run where the paint is the same
const ROOF: [([f32; 2], u8); 17] = [([1.322, 3.150], LINING), ([1.312, 3.20], LINING), ([1.285, 3.250], LINING), ([1.235, 3.292], LINING), ([1.16, 3.322], PANEL), ([0.90, 3.368], PERF), ([0.665, 3.408], GLOSS), ([0.655, 3.372], GLOSS), ([0.625, 3.345], GLOSS), ([0.57, 3.332], GLOSS), ([0.51, 3.335], GLOSS), ([0.465, 3.352], GLOSS), ([0.442, 3.385], GLOSS), ([0.438, 3.418], LAMP), ([0.312, 3.430], DARK), ([0.300, 3.440], PANEL), ([0.0, CEIL], PANEL)];
fn ceiling(s: &mut Solid, near: bool) {
    let step = if near { 0.34 } else { 1.6 }; let mut xs = vec![FRONT]; for k in 0..LAMPS { let (x, h) = lamp(k); xs.push(x - h); xs.push(x + h); } xs.push(BACK);
    let mut xs: Vec<f32> = xs.windows(2).flat_map(|w| { let n = ((w[1] - w[0]) / step).ceil().max(1.0) as usize; (0..n).map(|k| w[0] + (w[1] - w[0]) * k as f32 / n as f32).collect::<Vec<_>>() }).collect(); xs.push(BACK);
    let on = |x: f32| (0..LAMPS).any(|k| { let (m, h) = lamp(k); (x - m).abs() < h });
    let q = &ROOF;
    let flat = |i: usize| { let (a, b) = (q[i].0, q[i + 1].0); let v = [b[0] - a[0], b[1] - a[1]]; let l = v[0].hypot(v[1]); [-v[1] / l, v[0] / l] };        // (it looks down and in)
    let shared = |i: usize, k: usize| { let (f, e) = (flat(i), flat(k)); if q[i].1 == q[k].1 { [f[0] + e[0], f[1] + e[1]] } else { f } };
    for d in [1.0f32, -1.0] { for j in 0..q.len() - 1 { let (a, b, id) = (q[j].0, q[j + 1].0, q[j].1);
        let (n0, n1) = (shared(j, j.max(1) - 1), shared(j, (j + 1).min(q.len() - 2))); let look = |n: [f32; 2]| unit([0.0, n[0] * d, n[1]]); let (n0, n1) = (look(n0), look(n1));
        for i in 0..xs.len() - 1 { let (x0, x1) = (xs[i], xs[i + 1]); let id = if id == LAMP && !on(0.5 * (x0 + x1)) { PANEL } else { id };
            let c = [s.v([x0, a[0] * d, a[1]], n0, id, [0, 0]), s.v([x1, a[0] * d, a[1]], n0, id, [0, 0]), s.v([x1, b[0] * d, b[1]], n1, id, [0, 0]), s.v([x0, b[0] * d, b[1]], n1, id, [0, 0])];
            if d > 0.0 { s.tri(c[0], c[1], c[2]); s.tri(c[0], c[2], c[3]); } else { s.tri(c[0], c[2], c[1]); s.tri(c[0], c[3], c[2]); } } } }
    if !near { return; }
    let f = Fr { o: [0.0, 0.0, CEIL], u: [0.0, 1.0, 0.0], v: [1.0, 0.0, 0.0], n: [0.0, 0.0, -1.0] };
    // the smoke's domes, the loudspeakers' and the air's grilles between the ducts; the cameras over the aisle's ends
    for x in [2.3f32, 6.1, 9.9, 13.7, 16.9] { s.lathe(f.at(0.0, x, 0.0), f.n, &[[0.0, 0.056], [0.010, 0.055], [0.016, 0.046], [0.030, 0.040], [0.042, 0.026], [0.045, 0.0]], CHIP); }
    for x in [3.3f32, 7.1, 11.1, 14.7] { block(s, &f, [-0.07, x - 0.09, 0.0], [0.07, x + 0.09, 0.006], 0.002, HEATER); }
    for (x, y) in [(1.0f32, 0.80f32), (10.6, -0.80), (17.3, 0.80)] { let o = [x, y, 3.386]; s.lathe(o, [0.0, 0.0, -1.0], &[[0.0, 0.066], [0.016, 0.066], [0.022, 0.058], [0.022, 0.046]], CHIP); s.lathe(o, [0.0, 0.0, -1.0], &[[0.018, 0.046], [0.036, 0.036], [0.048, 0.018], [0.051, 0.0]], SMOKED); }
}

fn floors(s: &mut Solid, near: bool) {
    let c = if near { 0.17 } else { 0.8 }; let w = 1.375;
    let mut flat = |x0: f32, x1: f32, z: f32| sheet(s, [x0, -w, z], [x1 - x0, 0.0, 0.0], [0.0, 2.0 * w, 0.0], c, FLOORING);
    flat(FRONT - 0.34, DOWN[1], JOINT); flat(DOWN[1], DOWN[0], LOW + 0.19); flat(DOWN[0], UP[0], LOW); flat(UP[0], UP[1], LOW + 0.1667); flat(UP[1], UP[2], LOW + 0.3333); flat(UP[2], BACK, HIGH);
    // the risers, and each step's edge ribbed in black and yellow
    for (k, x) in UP.iter().enumerate() { let z = LOW + 0.16667 * k as f32; sheet(s, [*x, w, z], [0.0, -2.0 * w, 0.0], [0.0, 0.0, 0.1667], c, FLOORING); s.cuboid([x - 0.004, -1.32, z + 0.1667 - 0.026], [x + 0.045, 1.32, z + 0.1667 + 0.003], 0.002, NOSING); }
    for (x, z) in [(DOWN[0], LOW), (DOWN[1], LOW + 0.19)] { sheet(s, [x, -w, z], [0.0, 2.0 * w, 0.0], [0.0, 0.0, 0.19], c, FLOORING); s.cuboid([x - 0.045, -1.32, z + 0.19 - 0.026], [x + 0.004, 1.32, z + 0.193], 0.002, NOSING); }
    // the doorways' sills: a plate of bars, a yellow line before it
    for d in [1.0f32, -1.0] { bx(s, [DOOR[0] + 0.02, d * 1.28, LOW - 0.01], [DOOR[1] - 0.02, d * 1.372, LOW + 0.004], 0.002, METAL); bx(s, [DOOR[0] - 0.05, d * 1.235, LOW], [DOOR[1] + 0.05, d * 1.28, LOW + 0.002], 0.0, RAIL); }
    // the sill of the cab's door, a step up to it
    s.cuboid([BACK - 0.26, -0.42, HIGH], [BACK, 0.42, HIGH + 0.15], 0.008, FLOORING); s.cuboid([BACK - 0.264, -0.42, HIGH + 0.124], [BACK - 0.215, 0.42, HIGH + 0.153], 0.002, NOSING);
    if near { for (x0, x1, z) in [(11.9f32, 12.8f32, HIGH), (14.6, 15.5, HIGH), (7.2, 8.1, LOW)] { for y in [-0.24f32, 0.24] { bx(s, [x0, y - 0.004, z], [x1, y + 0.004, z + 0.0012], 0.0, METAL); } for x in [x0, x1] { bx(s, [x - 0.004, -0.24, z], [x + 0.004, 0.24, z + 0.0012], 0.0, METAL); }
        for y in [-0.21f32, 0.21] { for x in [x0 + 0.03, x1 - 0.03] { s.lathe([x, y, z], [0.0, 0.0, 1.0], &[[0.0, 0.010], [0.0014, 0.009], [0.0014, 0.0]], METAL); } } } }
}

/// the end by the cab with its door of dark glass, and the end by the joint with the way through
fn ends(s: &mut Solid, g: &mut Solid, near: bool) {
    let m = if near { 14 } else { 4 }; let wide = |_: f32| 1.366;
    let mut wall = |x: f32, y0: f32, y1: f32, z0: f32, z1: f32, way: f32| { let rows = if near { ((z1 - z0) / 0.16).ceil() as u32 } else { 2 }; let b = s.count();
        for i in 0..=rows { let z = z0 + (z1 - z0) * i as f32 / rows as f32; let w = wide(z); for j in 0..=m { let y = (y0 + (y1 - y0) * j as f32 / m as f32).clamp(-w, w); s.v([x, y, z], [way, 0.0, 0.0], WALL, [0, 0]); } }
        for i in 0..rows { for j in 0..m { let q = b + i * (m + 1) + j; let (a, c, d, e) = (q, q + 1, q + m + 2, q + m + 1); if way > 0.0 { s.tri(a, c, d); s.tri(a, d, e); } else { s.tri(a, d, c); s.tri(a, e, d); } } } };
    wall(FRONT, -1.4, -0.46, JOINT - 0.02, 3.46, 1.0); wall(FRONT, 0.46, 1.4, JOINT - 0.02, 3.46, 1.0); wall(FRONT, -0.46, 0.46, 3.02, 3.46, 1.0);
    pierced(s, BACK, -1.0, HIGH - 0.02, 3.46, &wide, near, WALL);
    // the cab's door (part 3, it swings into the cab): its frame, the dark glass, the handle on the other hand from the cab's side, the display over it
    let f = Fr { o: [BACK, 0.0, 0.0], u: [0.0, -1.0, 0.0], v: [0.0, 0.0, 1.0], n: [-1.0, 0.0, 0.0] }; let z0 = HIGH + 0.15;
    for (a, c) in [([-0.385, z0, 0.0], [-0.325, 3.28, 0.026]), ([0.325, z0, 0.0], [0.385, 3.28, 0.026]), ([-0.385, WAY[2], 0.0], [0.385, 3.28, 0.026]), ([-0.325, z0, 0.0], [0.325, WAY[1], 0.014])] { block(s, &f, a, c, 0.005, DARK); }
    for (a, c) in [([-0.337, WAY[1] - 0.01, -0.07], [-0.324, WAY[2] + 0.01, 0.0]), ([0.324, WAY[1] - 0.01, -0.07], [0.337, WAY[2] + 0.01, 0.0]), ([-0.33, WAY[2] - 0.001, -0.07], [0.33, WAY[2] + 0.012, 0.0]), ([-0.33, WAY[1] - 0.012, -0.07], [0.33, WAY[1] + 0.001, 0.0])] { block(s, &f, a, c, 0.0, DARK); }
    s.part = 3; block(s, &f, [-0.318, WAY[1] + 0.006, -0.036], [0.318, WAY[2] - 0.006, -0.004], 0.003, SMOKED); s.part = 0;
    // (the stop it shuts against: without it the day shows round its edges)
    for q in [[-0.335, WAY[1], -0.302, WAY[2]], [0.302, WAY[1], 0.335, WAY[2]], [-0.335, WAY[2] - 0.022, 0.335, WAY[2] + 0.004], [-0.335, WAY[1] - 0.01, 0.335, WAY[1] + 0.022]] { block(s, &f, [q[0], q[1], -0.003], [q[2], q[3], 0.011], 0.0, DARK); }
    block(s, &f, [-0.31, 3.295, 0.0], [0.31, 3.405, 0.060], 0.008, DARK); shown(s, &f, [-0.285, 3.310, 0.285, 3.392], 0.0606);
    if near {
        s.part = 3; { let f = Fr { o: add(f.o, [0.017, 0.0, 0.0]), ..f }; block(s, &f, [-0.285, 2.20, 0.013], [-0.235, 2.40, 0.021], 0.004, METAL); s.lathe(f.at(-0.26, 2.34, 0.02), f.n, &[[0.0, 0.012], [0.038, 0.011], [0.038, 0.0]], METAL); s.tube(&[f.at(-0.262, 2.34, 0.054), f.at(-0.21, 2.34, 0.056), f.at(-0.145, 2.338, 0.054)], 0.0095, METAL); } s.part = 0;
        for z in [1.60, 2.35, 3.02] { s.tube(&[f.at(0.322, z - 0.05, 0.028), f.at(0.322, z + 0.05, 0.028)], 0.010, METAL); }
        // cupboards each side of it: their joints, their locks
        for (a, b) in [(-1.16f32, -0.47f32), (0.47, 1.16)] { for (z0, z1) in [(1.98f32, 2.98f32)] { for q in [[a, z0, b, z0 + 0.004], [a, z1 - 0.004, b, z1], [a, z0, a + 0.004, z1], [b - 0.004, z0, b, z1]] { block(s, &f, [q[0], q[1], 0.0], [q[2], q[3], 0.0012], 0.0, METAL); }
            let u = if a > 0.0 { a + 0.045 } else { b - 0.045 }; for z in [z0 + 0.2, z1 - 0.2] { s.lathe(f.at(u, z, 0.0), f.n, &[[0.0, 0.016], [0.003, 0.015], [0.004, 0.010], [0.002, 0.0]], METAL); } } }
        sign(g, &f, [-0.93, 3.03, -0.81, 3.15], 0.003, 5); sign(g, &f, [0.55, 3.03, 0.79, 3.15], 0.003, 0); sign(g, &f, [0.72, 2.30, 0.90, 2.48], 0.003, 7);
    }
    // the way through: a dark portal, its sill, half the folds (the other car has the other half)
    let f = Fr { o: [FRONT, 0.0, 0.0], u: [0.0, 1.0, 0.0], v: [0.0, 0.0, 1.0], n: [1.0, 0.0, 0.0] };
    for (a, c) in [([-0.56, JOINT, -0.03], [-0.455, 3.10, 0.045]), ([0.455, JOINT, -0.03], [0.56, 3.10, 0.045]), ([-0.56, 2.995, -0.03], [0.56, 3.10, 0.045])] { block(s, &f, a, c, 0.012, DARK); }
    let n = if near { 9 } else { 2 }; let r = |k: usize| { let o = if k & 1 == 0 { 0.0 } else { 0.034 }; let x = FRONT - 0.03 - (FRONT - 0.03) * k as f32 / n as f32; [[x, -0.455 - o, JOINT], [x, -0.455 - o, 2.96 + o], [x, -0.42, 2.995 + o], [x, 0.42, 2.995 + o], [x, 0.455 + o, 2.96 + o], [x, 0.455 + o, JOINT]] };
    for k in 0..n { let (a, b) = (r(k), r(k + 1)); for j in 0..5 { s.face(&[a[j], a[j + 1], b[j + 1], b[j]], FOLD); } }
    bx(s, [0.0, -0.45, JOINT + 0.001], [FRONT + 0.10, 0.45, JOINT + 0.010], 0.003, HEATER); s.cuboid([FRONT + 0.10, -0.52, JOINT], [FRONT + 0.14, 0.52, JOINT + 0.011], 0.002, NOSING);
    if near { sign(g, &f, [-1.08, 2.30, -0.78, 2.75], 0.003, 9); sign(g, &f, [0.66, 2.86, 0.90, 2.98], 0.003, 0); for y in [-0.60f32, 0.60] { s.tube(&[f.at(y, 1.75, 0.0), f.at(y, 1.75, 0.055), f.at(y, 1.82, 0.06), f.at(y, 2.45, 0.06), f.at(y, 2.52, 0.055), f.at(y, 2.52, 0.0)], 0.015, RAIL); } }
}
/// a cell of the signs' picture on a face, over what it lies on (src/rail/pesaSaloon.ts draws them in this order)
fn cell(k: u8) -> [u8; 4] { match k { 0 => [0, 0, 64, 32], 1 => [64, 0, 128, 32], 9 => [0, 64, 64, 160], 10 => [64, 64, 255, 112], 11 => [64, 112, 160, 160], _ => { let c = (k - 2) * 32; [c, 32, c + 32, 64] } } }
fn sign(g: &mut Solid, f: &Fr, r: [f32; 4], n: f32, k: u8) { g.picture([f.at(r[0], r[1], n), f.at(r[2], r[1], n), f.at(r[2], r[3], n), f.at(r[0], r[3], n)], SIGN, cell(k)); }
fn shown(s: &mut Solid, f: &Fr, r: [f32; 4], n: f32) { s.picture([f.at(r[0], r[1], n), f.at(r[2], r[1], n), f.at(r[2], r[3], n), f.at(r[0], r[3], n)], SHOW, [0, 0, 255, 64]); }
/// the side's inside at x and z, a frame lying on it
fn on(sf: &Lining, d: f32, x: f32, z: f32) -> Fr { let q = Body::side(x, z); let (p, n) = (sf.at(q[0], q[1]), sf.normal(q[0], q[1])); let m = |v: V3| [v[0], v[1] * d, v[2]]; let n = mul(m(n), -1.0); let u = unit(cross([0.0, 0.0, 1.0], n)); Fr { o: m(p), u, v: cross(n, u), n } }

fn fittings(s: &mut Solid, g: &mut Solid, red: bool, near: bool) {
    for d in [1.0f32, -1.0] {
        let wc = red && d < 0.0; let sf = Lining { win: pesa::sides(red, d > 0.0).panes };
        // the racks: a tray of slotted sheet between a beam on the wall and a rail, its ends, its brackets; the coats' hooks under them
        let mut runs = vec![(11.12f32, 17.88f32, 3.055f32), (0.46, 2.90, 3.02)]; if wc { runs.push((6.92, 8.44, 2.86)); } else { runs.push((3.36, 8.44, 2.86)); }
        for &(x0, x1, z) in &runs {
            let t = 0.10f32; let (ex, ey, ez) = ([1.0, 0.0, 0.0], [0.0, -d * t.cos(), t.sin()], [0.0, d * t.sin(), t.cos()]); let (ey, ez) = if d > 0.0 { (mul(ey, -1.0), ez) } else { (ey, ez) }; let e = if d > 0.0 { -1.0 } else { 1.0 };
            let b = |s: &mut Solid, a: V3, c: V3, r: f32, id: u8| { let lo = [a[0], (a[1] * e).min(c[1] * e), a[2]]; let hi = [c[0], (a[1] * e).max(c[1] * e), c[2]]; s.cuboid_at(ex, ey, ez, [0.0, d * 1.335, z], lo, hi, r, id); };
            b(s, [x0, 0.0, -0.045], [x1, 0.055, 0.018], 0.008, DARK); b(s, [x0, 0.055, -0.004], [x1, 0.335, 0.004], 0.0, RACK); b(s, [x0, 0.330, -0.020], [x1, 0.366, 0.022], 0.012, DARK);
            for x in [x0, x1 - 0.02] { b(s, [x, 0.0, -0.022], [x + 0.02, 0.36, 0.026], 0.004, DARK); }
            if near { let n = ((x1 - x0) / 0.95) as usize; for k in 0..=n { let x = x0 + 0.12 + (x1 - x0 - 0.24) * k as f32 / n.max(1) as f32; b(s, [x - 0.016, 0.05, -0.024], [x + 0.016, 0.335, -0.004], 0.004, DARK);
                let q = |y: f32, h: f32| add([x + 0.09, d * 1.335, z], add(mul([0.0, -d, 0.0], y), [0.0, 0.0, h])); s.tube(&[q(0.045, -0.04), q(0.05, -0.075), q(0.075, -0.088), q(0.098, -0.070)], 0.0055, METAL); } }
        }
        // the heaters along the floor
        let mut h = vec![(0.42f32, 2.95f32, JOINT), (10.98, 17.9, HIGH), (6.85, 8.44, LOW)]; if !wc { h.push((3.32, 6.85, LOW)); }
        for (x0, x1, z) in h { let f = side(d, 0.0, z); let (a, b) = ((x0 * d).min(x1 * d), (x0 * d).max(x1 * d)); block(s, &f, [a, 0.028, 0.0], [b, 0.175, 0.085], 0.012, HEATER); block(s, &f, [a, 0.0, 0.0], [b, 0.028, 0.066], 0.0, DARK); }
        // the cupboards by the steps, the red one with the extinguisher
        { let y = d * CUP[2]; bx(s, [CUP[0], y, LOW], [CUP[1], d * 1.36, CUP[3]], 0.018, WALL); bx(s, [CUP[0] - 0.004, y - d * 0.004, CUP[3]], [CUP[1] + 0.004, d * 1.36, CUP[3] + 0.022], 0.008, DARK);
          if near { let f = Fr { o: [CUP[0], d * 0.99, 0.0], u: [0.0, -1.0, 0.0], v: [0.0, 0.0, 1.0], n: [-1.0, 0.0, 0.0] }; for q in [[-0.28, 0.80, 0.28, 0.804], [-0.28, 2.20, 0.28, 2.204], [-0.28, 0.80, -0.276, 2.20], [0.276, 0.80, 0.28, 2.20]] { block(s, &f, [q[0], q[1], 0.0], [q[2], q[3], 0.0012], 0.0, METAL); }
            for z in [1.1, 1.9] { s.lathe(f.at(0.22 * d, z, 0.0), f.n, &[[0.0, 0.016], [0.003, 0.015], [0.004, 0.010], [0.002, 0.0]], METAL); } sign(g, &f, [-0.08, 1.60, 0.08, 1.76], 0.003, if d > 0.0 { 7 } else { 2 });
            s.tube(&[[CUP[0] + 0.05, y - d * 0.0, 1.35], [CUP[0] + 0.05, y - d * 0.05, 1.36], [CUP[0] + 0.12, y - d * 0.055, 1.42], [CUP[1] - 0.05, y - d * 0.055, 1.90], [CUP[1] - 0.02, y - d * 0.05, 1.95], [CUP[1] - 0.02, y, 1.95]], 0.016, RAIL); } }
        // the screens by the doors: a pole, a pane from it to the wall
        for x in if wc { vec![8.50f32] } else { vec![8.50f32, 10.28] } { let z = LOW; s.tube(&[[x, d * 0.80, z], [x, d * 0.80, 3.37]], 0.0165, RAIL);
            if near { for z in [z, 3.352] { s.lathe([x, d * 0.80, z], [0.0, 0.0, 1.0], &[[0.0, 0.034], [0.012, 0.032], [0.018, 0.02]], METAL); }
                for z in [z + 0.30, z + 1.42] { bx(s, [x - 0.012, d * 0.79, z], [x + 0.012, d * 0.86, z + 0.05], 0.004, METAL); bx(s, [x - 0.012, d * 1.29, z], [x + 0.012, d * 1.335, z + 0.05], 0.004, METAL); }
                let q = [[x, d * 0.835, z + 0.16], [x, d * 1.325, z + 0.16], [x, d * 1.325, z + 1.62], [x, d * 0.835, z + 1.62]]; g.face(&q, PANE_IN); let r = [q[1], q[0], q[3], q[2]]; g.face(&r, PANE_IN);
                bx(s, [x - 0.004, d * 0.835, z + 1.62], [x + 0.004, d * 1.325, z + 1.626], 0.0, METAL); } }
        // the rails over one's head in the doorway, their straps
        s.tube(&[[7.0, d * 0.47, 2.70], [10.25, d * 0.47, 2.70]], 0.0155, RAIL);
        if near { for x in [7.02f32, 8.1, 9.18, 10.22] { s.tube(&[[x, d * 0.47, 2.70], [x, d * 0.47, 3.36]], 0.011, METAL); }
            for x in [7.35f32, 7.75, 8.45, 8.85, 9.45, 9.85] { bx(s, [x - 0.014, d * 0.47 - 0.017, 2.50], [x + 0.014, d * 0.47 + 0.017, 2.722], 0.004, MOULD); let r = |a: f32| [x + 0.052 * a.sin(), d * 0.47, 2.445 + 0.052 * a.cos()]; let q: Vec<V3> = (0..=18).map(|k| r(PI * k as f32 / 9.0)).collect(); s.tube(&q, 0.0085, MOULD); } }
        if !near { continue; }
        // a small table with a bin under it at each bay's window
        let mut bays = vec![(13.455f32, HIGH), (15.25, HIGH), (17.05, HIGH), (1.965, JOINT)]; if !wc && !red { bays.push((4.205, LOW)); bays.push((6.0, LOW)); }
        for (x, z) in bays { let o = [x, d * 1.30, z + 0.70]; let e = |h: f32, a: f32, b: f32| -> Vec<V3> { let mut q = ring([o[0], o[1], o[2] + h], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0], a, b, 2.6, 36); for p in q.iter_mut() { p[1] = p[1].clamp(-1.352, 1.352); } q }; loft(s, &[e(0.0, 0.180, 0.232), e(0.006, 0.188, 0.240), e(0.018, 0.188, 0.240), e(0.024, 0.180, 0.232)], CHIP);
            loft(s, &[e(-0.24, 0.085, 0.120), e(-0.232, 0.095, 0.130), e(-0.02, 0.118, 0.160), e(0.0, 0.118, 0.160)], MOULD); }
        // by the doors: the button that opens them, the alarm's handle, what to do; the signs along the windows
        { let f = on(&sf, d, 8.555, 1.86); block(s, &f, [-0.035, -0.075, 0.0], [0.035, 0.075, 0.016], 0.008, DARK); s.lathe(f.at(0.0, 0.026, 0.016), f.n, &[[0.0, 0.027], [0.006, 0.026], [0.007, 0.018]], BUTTON); s.lathe(f.at(0.0, 0.026, 0.016), f.n, &[[0.007, 0.018], [0.004, 0.0]], GREEN);
          { let f = on(&sf, d, 9.38, 3.135); block(s, &f, [-0.075, 0.056, 0.0], [0.075, 0.086, 0.024], 0.006, WARN); } s.lathe(f.at(0.0, -0.040, 0.016), f.n, &[[0.0, 0.014], [0.004, 0.012], [0.004, 0.0]], RED);
          let f = on(&sf, d, 10.22, 2.05); block(s, &f, [-0.045, -0.085, 0.0], [0.045, 0.085, 0.030], 0.008, RED); s.tube(&[f.at(-0.026, 0.02, 0.03), f.at(-0.026, -0.03, 0.055), f.at(0.026, -0.03, 0.055), f.at(0.026, 0.02, 0.03)], 0.006, CHIP); sign(g, &on(&sf, d, 10.22, 2.24), [-0.06, -0.06, 0.06, 0.06], 0.004, 8); }
        sign(g, &on(&sf, d, 9.38, 3.135), [-0.22, -0.066, 0.22, 0.044], 0.016, 10);
        for (x, z, k) in [(12.55f32, 2.78f32, if d > 0.0 { 1 } else { 0 }), (16.07, 2.78, if d > 0.0 { 1 } else { 0 }), (6.70, 2.60, if d > 0.0 { 0 } else { 1 })] { if wc && x < 7.0 { continue; } sign(g, &on(&sf, d, x, z), [-0.11, -0.055, 0.11, 0.055], 0.004, k); }
        for (x, z, k) in [(14.355f32, 2.78f32, 3u8), (12.55, 2.62, 6), (8.40, 2.55, 6)] { sign(g, &on(&sf, d, x, z), [-0.05, -0.05, 0.05, 0.05], 0.004, k); }
        if !wc { sign(g, &on(&sf, d, 4.86, 2.30), [-0.14, -0.14, 0.14, 0.14], 0.004, 11); }
        extinguisher(s, if d > 0.0 { [0.62, 1.225, JOINT] } else { [10.18, -1.225, LOW] }, near);
    }
    if red { toilet(s, g, near); }
}
/// the red car's toilet: rounded corners, a sliding door with its frame, handle and lamp
fn toilet(s: &mut Solid, g: &mut Solid, near: bool) {
    let r = 0.09f32; let (x0, x1, y) = (WC[0], WC[1], WC[2]); let mut q: Vec<([f32; 2], [f32; 2])> = vec![([x0, -1.37], [-1.0, 0.0])]; let n = if near { 5 } else { 2 };
    for m in 1..=3 { q.push(([x0, -1.37 + (y - r + 1.37) * m as f32 / 3.0], [-1.0, 0.0])); }
    for k in 1..=n { let a = PI * 0.5 * k as f32 / n as f32; q.push(([x0 + r - r * a.cos(), y - r + r * a.sin()], [-a.cos(), a.sin()])); }
    let (h0, h1) = (4.93f32, 5.83f32); let mut line = |a: f32, b: f32, k: usize| for m in 1..=k { q.push(([a + (b - a) * m as f32 / k as f32, y], [0.0, 1.0])); }; let w = if near { 5 } else { 1 }; line(x0 + r, h0, w); line(h0, h1, w); line(h1, x1 - r, w);
    for k in 1..=n { let a = PI * 0.5 * k as f32 / n as f32; q.push(([x1 - r + r * a.sin(), y - r + r * a.cos()], [a.sin(), a.cos()])); } for m in 1..=3 { q.push(([x1, y - r - (y - r + 1.37) * m as f32 / 3.0], [1.0, 0.0])); }
    let head = LOW + 2.11; let (ra, rb) = if near { (11u32, 4u32) } else { (1, 1) }; let rows = ra + rb; let b = s.count(); for i in 0..=rows { let z = if i <= ra { LOW + (head - LOW) * i as f32 / ra as f32 } else { head + (3.455 - head) * (i - ra) as f32 / rb as f32 }; for (p, n) in &q { s.v([p[0], p[1], z], [n[0], n[1], 0.0], WALL, [0, 0]); } }
    let m = q.len() as u32; for i in 0..rows { for j in 0..m - 1 { let mid = 0.5 * (q[j as usize].0[0] + q[j as usize + 1].0[0]); if i < ra && q[j as usize].1[1] > 0.99 && q[j as usize + 1].1[1] > 0.99 && mid > h0 && mid < h1 { continue; } let k = b + i * m + j; s.tri(k, k + m + 1, k + 1); s.tri(k, k + m, k + m + 1); } }
    let f = Fr { o: [5.38, y, LOW], u: [-1.0, 0.0, 0.0], v: [0.0, 0.0, 1.0], n: [0.0, 1.0, 0.0] };
    for (a, c) in [([-0.50, 0.0, -0.075], [-0.45, 2.16, 0.022]), ([0.45, 0.0, 0.0], [0.50, 2.16, 0.022]), ([-0.50, 2.11, 0.0], [0.50, 2.18, 0.022]), ([0.45, 0.0, -0.075], [0.50, 2.16, -0.042]), ([-0.50, 2.11, -0.075], [0.50, 2.18, -0.042]), ([-0.46, 0.0, -0.075], [0.46, 0.012, 0.004])] { block(s, &f, a, c, 0.006, DARK); }
    s.part = 4; block(s, &f, [-0.45, 0.014, -0.038], [0.47, 2.13, -0.006], 0.003, PANEL); s.part = 0;
    closet(s, g, near);
    if !near { return; }
    let wall = f; let f = Fr { o: add(f.o, [0.0, -0.014, 0.0]), ..f }; s.part = 4; g.part = 4;
    s.tube(&[f.at(-0.37, 0.92, 0.008), f.at(-0.37, 0.93, 0.05), f.at(-0.37, 0.98, 0.058), f.at(-0.37, 1.22, 0.058), f.at(-0.37, 1.27, 0.05), f.at(-0.37, 1.28, 0.008)], 0.013, METAL); block(s, &f, [-0.405, 1.36, 0.008], [-0.335, 1.44, 0.016], 0.004, METAL); s.lathe(f.at(-0.37, 1.40, 0.016), f.n, &[[0.0, 0.017], [0.004, 0.016], [0.004, 0.0]], GREEN);
    sign(g, &wall, [-0.76, 1.42, -0.58, 1.60], 0.004, 4); g.part = 0; sign(g, &wall, [-0.06, 2.30, 0.06, 2.42], 0.003, 4); block(s, &f, [0.10, 0.18, 0.008], [0.40, 0.42, 0.012], 0.002, HEATER); s.part = 0; g.part = 0;
    // a folded table to change a child would be inside; on its wall toward the doors the timetable
    let e = Fr { o: [x1, -0.75, LOW], u: [0.0, 1.0, 0.0], v: [0.0, 0.0, 1.0], n: [1.0, 0.0, 0.0] }; sign(g, &e, [-0.22, 1.10, 0.22, 1.76], 0.004, 9); block(s, &e, [-0.24, 1.08, 0.0], [0.24, 1.78, 0.003], 0.0, DARK);
}

/// inside the toilet: its lining, floor and ceiling with a lamp; a bowl, a basin with its mirror, the rails, a paper holder, a bin
const IN: [f32; 5] = [4.03, 6.73, -1.285, -0.193, 2.76];
fn closet(s: &mut Solid, g: &mut Solid, near: bool) {
    let [x0, x1, y0, y1, top] = IN; let c = if near { 0.26 } else { 3.0 }; let (l, w, h) = (x1 - x0, y1 - y0, top - LOW);
    sheet(s, [x0, y0, LOW + 0.005], [l, 0.0, 0.0], [0.0, w, 0.0], c, FLOORING); sheet(s, [x0, y0, top], [0.0, w, 0.0], [l, 0.0, 0.0], c, PANEL);
    sheet(s, [x0, y0, LOW], [0.0, w, 0.0], [0.0, 0.0, h], c, WALL); sheet(s, [x1, y1, LOW], [0.0, -w, 0.0], [0.0, 0.0, h], c, WALL); sheet(s, [x1, y0, LOW], [-l, 0.0, 0.0], [0.0, 0.0, h], c, WALL);
    // (the side with the door: beside it and over it)
    let (h0, h1, z) = (4.93f32, 5.83f32, LOW + 2.11); for (a, b, z0, z1) in [(x0, h0, LOW, z), (h1, x1, LOW, z), (x0, x1, z, top)] { sheet(s, [a, y1, z0], [b - a, 0.0, 0.0], [0.0, 0.0, z1 - z0], c, WALL); }
    let up = [0.0, 0.0, 1.0]; bx(s, [5.05, -0.90, top - 0.016], [5.70, -0.62, top], 0.004, DARK); bx(s, [5.07, -0.88, top - 0.020], [5.68, -0.64, top - 0.010], 0.0, LAMP);
    if !near { return; }
    // the bowl on its foot against the end wall, its seat, the raised lid, the button behind it
    let (bx0, by) = (4.42f32, -0.78f32); let e = |z: f32, x: f32, a: f32, b: f32| ring([x, by, LOW + z], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0], a, b, 2.3, 28);
    loft(s, &[e(0.0, bx0 - 0.03, 0.17, 0.115), e(0.02, bx0 - 0.03, 0.175, 0.12), e(0.18, bx0 - 0.02, 0.165, 0.12), e(0.30, bx0, 0.225, 0.165), e(0.385, bx0 + 0.02, 0.250, 0.183), e(0.40, bx0 + 0.02, 0.245, 0.180)], CHIP);
    for (z0, z1, a, b, hole, id) in [(0.402f32, 0.424f32, 0.235f32, 0.182f32, 0.68f32, MOULD)] { let (o, i, u, v) = (e(z0, bx0 + 0.03, a, b), e(z0, bx0 + 0.045, a * hole, b * hole), e(z1, bx0 + 0.03, a, b), e(z1, bx0 + 0.045, a * hole, b * hole)); let n = o.len(); for k in 0..n { let j = (k + 1) % n; s.face(&[o[k], o[j], u[j], u[k]], id); s.face(&[u[k], u[j], v[j], v[k]], id); s.face(&[v[k], v[j], i[j], i[k]], id); } 
        let (r, b) = (e(0.401, bx0 + 0.045, a * 0.72, b * 0.72), e(0.27, bx0 + 0.02, 0.10, 0.075)); for k in 0..n { let j = (k + 1) % n; s.face(&[r[k], r[j], b[j], b[k]], CHIP); } s.face(&b, SMOKED); }
    { let q = |z: f32, k: f32| ring([x0 + 0.055 - z * 0.05, by, LOW + 0.43 + 0.22 + z * 0.0], up, [0.0, 1.0, 0.0], 0.215 * k, 0.182 * k, 2.4, 28); loft(s, &[q(0.0, 0.96), q(0.1, 1.0), q(0.4, 1.0), q(0.5, 0.96)], MOULD); }
    bx(s, [x0, by - 0.20, LOW + 0.92], [x0 + 0.11, by + 0.20, LOW + 1.0], 0.02, WALL); s.lathe([x0, by, LOW + 1.18], [1.0, 0.0, 0.0], &[[0.0, 0.040], [0.010, 0.038], [0.013, 0.028], [0.010, 0.0]], METAL);
    // the rails each side of it, the paper
    for y in [by - 0.36, by + 0.36] { let o = |x: f32, z: f32| [x, y, LOW + z]; s.tube(&[o(x0, 0.74), o(x0 + 0.60, 0.74), o(x0 + 0.68, 0.70), o(x0 + 0.68, 0.64), o(x0 + 0.60, 0.60), o(x0, 0.60)], 0.0155, RAIL); for z in [0.60, 0.74] { s.lathe(o(x0, z), [1.0, 0.0, 0.0], &[[0.0, 0.034], [0.010, 0.032], [0.010, 0.0]], METAL); } }
    bx(s, [4.56, y0, LOW + 0.80], [4.86, y0 + 0.13, LOW + 1.08], 0.03, CHIP); s.lathe([4.71, y0 + 0.128, LOW + 0.94], [0.0, 1.0, 0.0], &[[0.0, 0.012], [0.004, 0.011], [0.004, 0.0]], MOULD);
    // the basin by the outer wall, its tap, the mirror over it, the soap, the dryer; the bin
    let b = |z: f32, a: f32, d: f32| { let mut q = ring([5.60, y0 + d, LOW + z], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0], a, d, 3.0, 32); for p in q.iter_mut() { p[1] = p[1].max(y0 + 0.001); } q };
    loft(s, &[b(0.62, 0.10, 0.08), b(0.66, 0.17, 0.13), b(0.76, 0.245, 0.185), b(0.815, 0.26, 0.20), b(0.83, 0.255, 0.195)], CHIP);
    { let o = |z: f32, a: f32, c: f32| ring([5.60, y0 + 0.215, LOW + z], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0], a, c, 2.6, 32); let (r, m, d) = (o(0.8315, 0.205, 0.135), o(0.79, 0.185, 0.115), o(0.745, 0.05, 0.04)); let n = r.len(); for k in 0..n { let j = (k + 1) % n; s.face(&[r[k], r[j], m[j], m[k]], METAL); s.face(&[m[k], m[j], d[j], d[k]], METAL); } s.face(&d, SMOKED); }
    s.tube(&[[5.60, y0 + 0.055, LOW + 0.83], [5.60, y0 + 0.055, LOW + 0.94], [5.60, y0 + 0.075, LOW + 0.975], [5.60, y0 + 0.13, LOW + 0.975], [5.60, y0 + 0.165, LOW + 0.955]], 0.0125, METAL); s.lathe([5.60, y0 + 0.055, LOW + 0.83], up, &[[0.0, 0.026], [0.008, 0.024], [0.012, 0.013]], METAL);
    bx(s, [5.25, y0, LOW + 1.12], [5.95, y0 + 0.012, LOW + 1.92], 0.004, METAL); s.face(&[[5.94, y0 + 0.0125, LOW + 1.13], [5.26, y0 + 0.0125, LOW + 1.13], [5.26, y0 + 0.0125, LOW + 1.91], [5.94, y0 + 0.0125, LOW + 1.91]], MIRROR);
    bx(s, [5.03, y0, LOW + 1.10], [5.13, y0 + 0.10, LOW + 1.32], 0.02, CHIP); bx(s, [6.12, y0, LOW + 1.06], [6.38, y0 + 0.17, LOW + 1.34], 0.03, METAL); bx(s, [6.16, y0 + 0.03, LOW + 1.054], [6.34, y0 + 0.14, LOW + 1.062], 0.0, MOULD);
    s.lathe([6.52, y0 + 0.19, LOW + 0.006], up, &[[0.0, 0.0], [0.0, 0.13], [0.42, 0.145], [0.44, 0.15], [0.47, 0.14], [0.50, 0.08], [0.505, 0.0]], MOULD);
    // on the leaf's inner face: the pull and the bolt; a hook on the end wall; no smoking
    { let f = Fr { o: [5.38, WC[2] - 0.038, LOW], u: [1.0, 0.0, 0.0], v: up, n: [0.0, -1.0, 0.0] }; s.part = 4; s.tube(&[f.at(0.37, 0.95, 0.0), f.at(0.37, 0.96, 0.034), f.at(0.37, 1.20, 0.034), f.at(0.37, 1.21, 0.0)], 0.011, METAL); s.lathe(f.at(0.37, 1.32, 0.0), f.n, &[[0.0, 0.026], [0.006, 0.024], [0.006, 0.0]], METAL); block(s, &f, [0.34, 1.312, 0.006], [0.40, 1.328, 0.018], 0.004, RED); s.part = 0; }
    s.tube(&[[x1, -0.70, LOW + 1.62], [x1 - 0.05, -0.70, LOW + 1.62], [x1 - 0.065, -0.70, LOW + 1.66]], 0.006, METAL);
    let f = Fr { o: [x1, -0.76, LOW], u: [0.0, 1.0, 0.0], v: up, n: [-1.0, 0.0, 0.0] }; let f = Fr { u: [0.0, -1.0, 0.0], ..f }; sign(g, &f, [-0.07, 1.30, 0.07, 1.44], 0.003, 2);
}
/// the toilet's own lamp at a place in it, and what its pale walls give back (as `Light::at`; hardly any sky)
fn closet_light(p: V3, n: V3) -> [u8; 2] {
    let o = add(p, mul(n, 0.03)); let mut m = 0.42 + 0.14 * smooth(LOW, 2.7, p[2]) + 0.03 * n[2];
    for x in [5.15f32, 5.38, 5.60] { let d = sub([x, -0.76, IN[4] - 0.03], o); let l2 = dot(d, d).max(0.03); let l = l2.sqrt(); let (c, g) = (dot(d, n) / l, d[2] / l); if c > 0.0 && g > 0.0 { m += 0.36 * c * g.max(0.15) / l2; } }
    // (dark under the basin and round the bowl's foot)
    let b = |v: f32| (v.clamp(0.0, 1.0).sqrt() * 255.0) as u8; [b(0.012), b(m * 0.8)]
}

/// a car's saloon near (0) or plain (1): what is solid; its glass and signs, seen near alone
pub fn shell(red: bool, level: u32, light: &Light) -> (Solid, Solid) {
    let near = level == 0; let (mut s, mut g) = (Solid::new(if near { 20 } else { 10 }), Solid::new(8));
    lining(&mut s, &mut g, red, near); ceiling(&mut s, near); floors(&mut s, near); ends(&mut s, &mut g, near); fittings(&mut s, &mut g, red, near);
    let lit = |s: &mut Solid| for i in 0..s.count() as usize { let part = s.a[i * 4 + 1]; let (p, n) = ([s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]], [s.n[i * 3], s.n[i * 3 + 1], s.n[i * 3 + 2]]); let b = if red && p[0] > WC[0] && p[0] < WC[1] && p[1] < WC[2] - 0.002 && p[2] < 3.0 { if p[1] < -0.188 || (part == 4 && n[1] < 0.0) { closet_light(p, n) } else { light.at([p[0], WC[2] + 0.03, p[2]], n) } } else { light.at(p, n) };
        // (a picture's corners say where in it they are: its light goes where a door's leaf would be told)
        if s.a[i * 4] == SIGN || s.a[i * 4] == SHOW { s.a[i * 4 + 1] = b[0].max(3); } else { s.a[i * 4 + 2] = b[0]; s.a[i * 4 + 3] = b[1]; } };
    lit(&mut s); lit(&mut g); (s, g)
}

// ------------------------------------------------------------------ which seats are drawn, at which level, each frame
/// both cars' seats; for each kind and level the ones in view: where (a matrix), and their row of light with the car's state
pub struct Pick { all: [Vec<Seat>; 2], row: [Vec<f32>; 2], pub m: [Vec<f32>; 6], pub a: [Vec<f32>; 6] }
impl Default for Pick { fn default() -> Self { Self::new() } }
impl Pick {
    pub fn new() -> Pick {
        let all = [seats(false), seats(true)]; let mut n = [0.0f32; 2]; let row = [0, 1].map(|c| all[c].iter().map(|s| { let r = n[s.kind]; n[s.kind] += 1.0; r }).collect::<Vec<f32>>());
        let cap = |k: usize| n[k / 3] as usize; Pick { all, row, m: [0, 1, 2, 3, 4, 5].map(|k| Vec::with_capacity(cap(k) * 16 * 4)), a: [0, 1, 2, 3, 4, 5].map(|k| Vec::with_capacity(cap(k) * 8 * 4)) }
    }
    pub fn begin(&mut self) { for k in 0..6 { self.m[k].clear(); self.a[k].clear(); } }
    /// a car: its matrix (three's), the eye and the view's planes in the world, each level's end (m), its state (doors, lights)
    pub fn car(&mut self, red: bool, w: &[f32], eye: &[f32], planes: &[f32], ends: &[f32], state: [f32; 3]) {
        let c = red as usize; let (w, planes) = (&w[..16], &planes[..24]);
        for (s, row) in self.all[c].iter().zip(&self.row[c]) {
            let (x, y, z) = (s.p[0] + s.f * 0.33, s.p[2] + 0.6, -s.p[1]); let q = [0, 1, 2].map(|k| w[k] * x + w[4 + k] * y + w[8 + k] * z + w[12 + k]);
            if planes.chunks_exact(4).any(|p| p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] < -0.85) { continue; }
            let d2 = (q[0] - eye[0]).powi(2) + (q[1] - eye[1]).powi(2) + (q[2] - eye[2]).powi(2); let l = if d2 < ends[0] * ends[0] { 0 } else if d2 < ends[1] * ends[1] { 1 } else if d2 < ends[2] * ends[2] { 2 } else { continue };
            let k = s.kind * 3 + l; if self.m[k].len() == self.m[k].capacity() { continue; }
            let (p, f) = ([s.p[0], s.p[2], -s.p[1]], s.f);
            for e in 0..4 { self.m[k].push(w[e] * f); } self.m[k].extend_from_slice(&w[4..8]); for e in 0..4 { self.m[k].push(w[8 + e] * f); } for e in 0..4 { self.m[k].push(w[e] * p[0] + w[4 + e] * p[1] + w[8 + e] * p[2] + w[12 + e]); }
            // (row, which way it looks, the car, its lights; its place in the car, three's axes; its doors in one number)
            self.a[k].extend_from_slice(&[*row, f, c as f32, state[2], p[0], p[1], p[2], state[0].min(0.999) + (state[1] * 1000.0).floor()]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn pack() -> Vec<Mesh> { unpack(&std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/textures/seats.bin")).unwrap()) }
    #[test]
    fn stands() {
        for red in [false, true] { let all = seats(red); let m = pack(); println!("{} seats: {} benches, {} singles", if red { "red" } else { "green" }, all.iter().filter(|s| s.kind == 0).count(), all.iter().filter(|s| s.kind == 1).count());
            let boxes: Vec<[V3; 2]> = all.iter().map(|s| { let (mut lo, mut hi) = ([9e9f32; 3], [-9e9f32; 3]); for p in &m[s.kind * 3].p { let q = put(s, *p, 1.0); for k in 0..3 { lo[k] = lo[k].min(q[k]); hi[k] = hi[k].max(q[k]); } } [lo, hi] }).collect();
            for (i, a) in boxes.iter().enumerate() { assert!(a[0][2] > floor_at(0.5 * (a[0][0] + a[1][0])) - 0.01 && a[0][1] > -1.36 && a[1][1] < 1.36 && a[0][0] > 0.4 && a[1][0] < 17.97, "{a:?}"); assert!((floor_at(a[0][0] + 0.01) - floor_at(a[1][0] - 0.01)).abs() < 1e-6, "over a step {a:?}"); assert!(a[1][0] < 8.5 || a[0][0] > 11.0, "in the doorway {a:?}");
                for b in &boxes[..i] { assert!(!(0..3).all(|k| a[0][k] < b[1][k] - 0.004 && b[0][k] < a[1][k] - 0.004), "two seats in one place {a:?} {b:?}"); } }
        }
    }
    /// inside the body, nothing not a number, few faces turned, not heavier than its share, and how long it takes
    #[test]
    fn made() {
        let m = pack();
        for red in [false, true] { let t = std::time::Instant::now(); let light = Light::new(red);
            for level in [0, 1] { let (s, g) = shell(red, level, &light); let n = s.i.len() / 3; println!("{} level {level}: {n} + {} triangles, {} corners, {:?}", if red { "red" } else { "green" }, g.i.len() / 3, s.count() + g.count(), t.elapsed());
                for q in [&s, &g] { let mut kinds = std::collections::BTreeMap::new(); let mut by = std::collections::BTreeMap::new(); let mut bad = 0;
                    for p in q.p.chunks(3) { assert!(p.iter().all(|v| v.is_finite()) && p[0] > -0.001 && p[0] < 18.04 && p[2] > 0.58 && p[2] < 3.47, "{p:?}"); let r = Body::row(Body::v_of(p[2])); if p[1].abs() > r[2] - 0.003 { by.entry(999u32).or_insert((0, *<&[f32; 3]>::try_from(p).unwrap())).0 += 1; } if false { panic!("through the side {p:?}"); } }
                    for t in q.i.chunks(3) { let g = |a: &Vec<f32>, i: u32| { let o = i as usize * 3; [a[o], a[o + 1], a[o + 2]] }; let id = q.a[t[0] as usize * 4]; *kinds.entry(id).or_insert(0) += 1; let c = cross(sub(g(&q.p, t[1]), g(&q.p, t[0])), sub(g(&q.p, t[2]), g(&q.p, t[0]))); if dot(c, c).sqrt() < 1e-8 { continue; }
                        if dot(unit(c), add(g(&q.n, t[0]), add(g(&q.n, t[1]), g(&q.n, t[2])))) < 0.0 { bad += 1; let e: &mut (i32, V3) = by.entry(id as u32).or_insert((0, g(&q.p, t[0]))); e.0 += 1; } }
                    println!("  {bad} turned {by:?}; by paint {kinds:?}"); assert!(bad * 150 < n); }
                assert!(n < if level == 0 { 55_000 } else { 10_000 }); } }
        let t = std::time::Instant::now(); let l = [Light::new(false), Light::new(true)]; for k in [0, 1] { println!("seats' light {k}: {} bytes, {:?}", seat_light(&m, k, &l).len(), t.elapsed()); }
        let mut p = Pick::new(); p.begin(); let w = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]; let mut planes = [0.0f32; 24]; for k in 0..6 { planes[k * 4 + 3] = 1.0; } p.car(false, &w, &[13.0, 2.4, 0.0], &planes, &[3.0, 8.0, 40.0], [0.0; 3]);
        assert_eq!(p.m.iter().map(|m| m.len() / 16).sum::<usize>(), seats(false).len());
    }
}
