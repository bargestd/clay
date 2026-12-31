//! A thing's parts as triangles: its boxes with their edges taken off, its rounds, rings and stones, the pieces it broke
//! into, and the marks on them: a dent moves the sheet in, a crack is a thin dark line on its face. Made again only when
//! the thing changes. Five streams, a draw's worth: where, which way it faces, where on the part it is (so what is painted
//! on it does not swim when it is dented), its colour with its material, and what the face is.
use super::kinds::Shape;
use super::shatter::{Dice, Solid};
use super::table::*;
use super::shell::{self, Shell};
use super::{rock, Form, Part, Thing};
use rapier3d::prelude::*;

/// a face's kind: its own skin, the inside a break shows, a crack's line
const SKIN: u8 = 0;
const INSIDE: u8 = 1;
const CRACK: u8 = 2;

#[derive(Default)]
pub struct Mesh {
    pub pos: Vec<f32>,
    pub nrm: Vec<f32>,
    pub loc: Vec<f32>,
    /// red, green, blue, material
    pub col: Vec<u8>,
    /// the face's kind, the look, 0 .. 255 at random by the part, and what runs along it: corrugated as a roofing sheet
    /// (1), as a container's wall by x (2) or z (3); a timber's grain along x, y or z (4, 5, 6)
    pub tag: Vec<u8>,
    pub idx: Vec<u32>,
}
struct Pen<'a> { m: &'a mut Mesh, at: Pose, col: [u8; 4], look: u8, seed: u8, ribs: u8, /** the shell it is welded into, and how that is caved in */ shell: Option<(Shell, &'a [super::Mark])>, /** a leaning frame: how far a metre up it goes over */ lean: Vector }
impl Pen<'_> {
    fn v(&mut self, p: Vector, n: Vector, l: Vector, kind: u8) -> u32 {
        let i = (self.m.pos.len() / 3) as u32;
        let (mut w, d) = (self.at.transform_point(p), self.at.rotation * n);
        w += self.lean * (w.y - self.at.translation.y);
        self.m.pos.extend_from_slice(&[w.x, w.y, w.z]);
        self.m.nrm.extend_from_slice(&[d.x, d.y, d.z]);
        self.m.loc.extend_from_slice(&[l.x, l.y, l.z]);
        self.m.col.extend_from_slice(&self.col);
        self.m.tag.extend_from_slice(&[kind, self.look, self.seed, self.ribs]);
        i
    }
    fn solid(&mut self, s: &Solid) {
        for f in &s.f {
            let n = (1..f.p.len() - 1).fold(Vector::ZERO, |a, k| a + (f.p[k] - f.p[0]).cross(f.p[k + 1] - f.p[0])).normalize_or(Vector::Y);
            let i: Vec<u32> = f.p.iter().map(|p| self.v(*p, n, *p, if f.cut { INSIDE } else { SKIN })).collect();
            for k in 1..i.len() - 1 { self.m.idx.extend_from_slice(&[i[0], i[k], i[k + 1]]); }
        }
    }
    /// a patch of `nu` by `nv` cells through `f`, moved by the part's dents, its normals from its own shape
    fn patch(&mut self, nu: usize, nv: usize, marks: &[super::Mark], f: impl Fn(f32, f32) -> Vector) {
        let even = |n: usize| -> Vec<f32> { (0..=n).map(|i| i as f32 / n as f32).collect() };
        self.sheet(&even(nu), &even(nv), marks, f);
    }
    /// the same with its lines where they are wanted
    fn sheet(&mut self, us: &[f32], vs: &[f32], marks: &[super::Mark], f: impl Fn(f32, f32) -> Vector) {
        let (nu, nv) = (us.len() - 1, vs.len() - 1);
        let id = |i: usize, j: usize| i * (nv + 1) + j;
        let flat: Vec<Vector> = us.iter().flat_map(|u| vs.iter().map(move |v| (*u, *v))).map(|(u, v)| f(u, v)).collect();
        let bent: Vec<Vector> = flat.iter().map(|p| match self.shell { None => dent(*p, marks), Some((s, m)) => { let q = self.at.transform_point(*p); self.at.inverse_transform_point(q + shell::buckle(q, m, &s, false)) } }).collect();
        let base = (self.m.pos.len() / 3) as u32;
        for i in 0..=nu {
            for j in 0..=nv {
                let du = bent[id((i + 1).min(nu), j)] - bent[id(i.saturating_sub(1), j)];
                let dv = bent[id(i, (j + 1).min(nv))] - bent[id(i, j.saturating_sub(1))];
                self.v(bent[id(i, j)], du.cross(dv).normalize_or(Vector::Y), flat[id(i, j)], SKIN);
            }
        }
        for i in 0..nu { for j in 0..nv {
            let (a, b, c, d) = (base + id(i, j) as u32, base + id(i + 1, j) as u32, base + id(i + 1, j + 1) as u32, base + id(i, j + 1) as u32);
            self.m.idx.extend_from_slice(&[a, b, c, a, c, d]);
        } }
    }
}

/// a point of a sheet moved by the dents near it: a hollow with a crease round it and a few folds
pub fn dent(p: Vector, marks: &[super::Mark]) -> Vector {
    let mut o = p;
    for m in marks {
        if m.deep <= 0.0 { continue; }
        let d = p - m.at;
        let mut side = d - m.n * d.dot(m.n);
        // (folded round something large: flat as far as its face goes)
        if m.core[0] > 0.0 { let (u, v) = shell::axes(m.n); let g = |a: Vector, c: f32| { let x = side.dot(a); a * ((x.abs() - c).max(0.0) * x.signum()) }; side = g(u, m.core[0]) + g(v, m.core[1]); }
        let q = side.length() / m.r;
        if q >= 1.0 { continue; }
        let k = 1.0 - q * q;
        let s = (m.seed % 628) as f32 * 0.01;
        let u = if m.n.x.abs() < 0.7 { Vector::X } else { Vector::Y }.cross(m.n).normalize_or(Vector::X);
        let a = side.dot(m.n.cross(u)).atan2(side.dot(u));
        let fold = 1.0 + 0.22 * q * ((a * 3.0 + s).sin() + 0.6 * (a * 5.0 - s * 1.7).sin());
        o += m.n * (m.deep * k.powf(1.35) * fold);
    }
    o
}

/// where a dented sheet is folded along one of its ways (0..1): its ends, and lines through and round each dent, the deepest
/// first, no closer than shows and no more than LINES. A flat part of a sheet is two triangles, however large
fn lines(l: f32, way: usize, marks: &[super::Mark]) -> Vec<f32> {
    const LINES: usize = 22;
    let mut o = vec![-l, l];
    let mut by: Vec<&super::Mark> = marks.iter().filter(|m| m.deep > 0.0).collect();
    by.sort_unstable_by(|a, b| b.deep.total_cmp(&a.deep));
    for m in by {
        let gap = (m.r * 0.2).max(0.012);
        if m.core[0] > 0.0 { shell::cuts(m, way, &mut |t| if o.len() < LINES + 6 && t > -l + 0.01 && t < l - 0.01 && o.iter().all(|q| (q - t).abs() > gap.min(0.05)) { o.push(t); }); continue; }
        for k in [0.0f32, 0.5, -0.5, 1.0, -1.0, 0.25, -0.25, 0.75, -0.75] {
            let t = m.at[way] + m.r * k;
            if o.len() < LINES && t > -l && t < l && o.iter().all(|q| (q - t).abs() > gap) { o.push(t); }
        }
    }
    o.sort_unstable_by(f32::total_cmp);
    o.iter().map(|t| (t / l) * 0.5 + 0.5).collect()
}

fn block(pen: &mut Pen, h: Vector, marks: &[super::Mark]) {
    if marks.iter().any(|m| m.deep > 0.0) {
        let (nx, ny, nz) = (lines(h.x, 0, marks), lines(h.y, 1, marks), lines(h.z, 2, marks));
        let (x, y, z) = (h.x, h.y, h.z);
        let s = |t: f32| t * 2.0 - 1.0;
        pen.sheet(&ny, &nz, marks, |u, v| Vector::new(x, s(u) * y, s(v) * z));
        pen.sheet(&nz, &ny, marks, |u, v| Vector::new(-x, s(v) * y, s(u) * z));
        pen.sheet(&nz, &nx, marks, |u, v| Vector::new(s(v) * x, y, s(u) * z));
        pen.sheet(&nx, &nz, marks, |u, v| Vector::new(s(u) * x, -y, s(v) * z));
        pen.sheet(&nx, &ny, marks, |u, v| Vector::new(s(u) * x, s(v) * y, z));
        pen.sheet(&ny, &nx, marks, |u, v| Vector::new(s(v) * x, s(u) * y, -z));
        return;
    }
    let mut s = Solid::cuboid(h);
    let c = (h.x.min(h.y).min(h.z) * 0.18).min(0.007);
    if c > 0.0008 {
        let e = [h.x, h.y, h.z];
        for (a, b) in [(0, 1), (1, 2), (0, 2)] { for (i, j) in [(1.0f32, 1.0f32), (1.0, -1.0), (-1.0, 1.0), (-1.0, -1.0)] {
            let mut n = [0.0f32; 3];
            n[a] = i;
            n[b] = j;
            s.clip(Vector::new(n[0], n[1], n[2]).normalize(), (e[a] + e[b] - c) * std::f32::consts::FRAC_1_SQRT_2);
        } }
        for f in &mut s.f { f.cut = false; }
    }
    pen.solid(&s);
}
fn round(pen: &mut Pen, r0: f32, r1: f32, h: f32, marks: &[super::Mark], open: bool) {
    let bent = marks.iter().any(|m| m.deep > 0.0);
    let (n, v) = if bent { (32, 14) } else { (if r0.max(r1) > 0.1 { 32 } else { 18 }, 1) };
    let tau = std::f32::consts::TAU;
    let at = |u: f32, r: f32, y: f32| { let a = u * tau; Vector::new(a.cos() * r, y, -a.sin() * r) };
    pen.patch(n, v, marks, |u, t| at(u, r0 + (r1 - r0) * t, (t * 2.0 - 1.0) * h));
    // (its seam faces the way it does, not half of it)
    if !open { pen.patch(n, if bent { 4 } else { 1 }, marks, |u, t| at(u, r1 * (1.0 - t).max(0.001), h)); }
    pen.patch(n, if bent { 4 } else { 1 }, marks, |u, t| at(u, r0 * t.max(0.001), -h));
}

/// thin lines from where it was struck: a few long ones, short ones off them, and in glass rings between them
fn cracks(pen: &mut Pen, p: &Part, s: Vector) {
    for m in p.marks.iter().filter(|m| m.deep <= 0.0) {
        let mut d = Dice(m.seed);
        let e = [s.x, s.y, s.z];
        let ax = if m.n.x.abs() > m.n.y.abs() && m.n.x.abs() > m.n.z.abs() { 0 } else if m.n.y.abs() > m.n.z.abs() { 1 } else { 2 };
        let (u, v) = ((ax + 1) % 3, (ax + 2) % 3);
        let c = [m.at.x, m.at.y, m.at.z];
        if m.core[1] > 0.0 { tear(pen, p, m); continue; }
        let nv = [m.n.x, m.n.y, m.n.z];
        let glass = MATS[p.mat as usize].look == L_GLASS;
        let wide = if glass { 0.0007 } else { 0.0016 };
        let mut line = |a: [f32; 2], b: [f32; 2], w0: f32, w1: f32| {
            let lim = |q: [f32; 2]| q[0].abs() <= e[u] && q[1].abs() <= e[v];
            if !lim(a) { return false; }
            // (stopped at the part's edge)
            let mut t = 1.0f32;
            for (k, x) in [(0usize, e[u]), (1, e[v])] { let g = b[k] - a[k]; if b[k].abs() > x && g.abs() > 1e-6 { t = t.min(((x * g.signum()) - a[k]) / g); } }
            let b = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            let l = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
            if l < 1e-4 { return false; }
            let q = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
            for side in [1.0f32, -1.0] {
                if !glass && side * -nv[ax].signum() < 0.0 { continue; }
                let mut n = [0.0f32; 3];
                n[ax] = side;
                let n = Vector::new(n[0], n[1], n[2]);
                let mut put = |x: [f32; 2], w: f32| { let mut o = [0.0f32; 3]; o[ax] = side * (e[ax] + 0.0004); o[u] = x[0] + q[0] * w; o[v] = x[1] + q[1] * w; let o = Vector::new(o[0], o[1], o[2]); pen.v(o, n, o, CRACK) };
                let i = [put(a, -w0), put(b, -w1), put(b, w1), put(a, w0)];
                let f = if side > 0.0 { [0, 1, 2, 0, 2, 3] } else { [0, 2, 1, 0, 3, 2] };
                pen.m.idx.extend(f.map(|k| i[k]));
            }
            t >= 1.0
        };
        let arms = 5 + (d.f() * 4.0) as usize + if glass { 5 } else { 0 };
        let mut rings: Vec<Vec<[f32; 2]>> = vec![];
        for k in 0..arms {
            let mut a = (k as f32 + d.s() * 0.35) / arms as f32 * std::f32::consts::TAU;
            let mut q = [c[u], c[v]];
            let steps = 6;
            let len = m.r * (0.5 + 0.6 * d.f()) / steps as f32;
            let mut ring = vec![];
            for i in 0..steps {
                a += d.s() * if glass { 0.12 } else { 0.55 };
                let n = [q[0] + a.cos() * len, q[1] + a.sin() * len];
                let w = |i: usize| wide * (1.0 - i as f32 / (steps as f32 + 0.5));
                if !line(q, n, w(i), w(i + 1)) { break; }
                if !glass && i > 0 && d.f() < 0.5 { let b = a + if d.f() < 0.5 { 0.9 } else { -0.9 }; line(n, [n[0] + b.cos() * len * 0.9, n[1] + b.sin() * len * 0.9], w(i + 1) * 0.8, 0.0); }
                q = n;
                ring.push(q);
            }
            rings.push(ring);
        }
        if glass { for k in 0..rings.len() { let o = (k + 1) % rings.len(); for i in 0..rings[k].len().min(rings[o].len()) { if d.f() < 0.75 - 0.08 * i as f32 { line(rings[k][i], rings[o][i], wide * 0.6, wide * 0.6); } } } }
    }
}

/// a split in a tank's or a can's wall: a dark gap, wide in the middle, up and down it
fn tear(pen: &mut Pen, p: &Part, m: &super::Mark) {
    let round = if let Form::Of(Shape::Round(a, ..)) = p.form { Some(a) } else { None };
    let out = if round.is_some() { Vector::new(m.at.x, 0.0, m.at.z).normalize_or(Vector::X) } else { (m.at - m.n * m.at.dot(m.n)).normalize_or(-m.n) };
    let out = if round.is_none() { -m.n } else { out };
    let side = if out.y.abs() > 0.7 { Vector::X } else { Vector::Y.cross(out).normalize_or(Vector::X) };
    let up = out.cross(side);
    let n = 7;
    let mut d = Dice(m.seed);
    let mut i: Vec<[u32; 2]> = vec![];
    for k in 0..=n {
        let t = k as f32 / n as f32 * 2.0 - 1.0;
        let y = (m.at.dot(up) + t * m.core[1]).clamp(-p.half.dot(up.abs()) * 0.96, p.half.dot(up.abs()) * 0.96);
        let c = side * (m.at.dot(side) + d.s() * 0.012) + up * y;
        let w = m.r * (1.0 - t * t) + 0.0008;
        let mut put = |s: f32| { let q = c + side * (w * s); let q = match round { Some(r) => { let h = Vector::new(m.at.x, 0.0, m.at.z).normalize_or(Vector::X) * r + side * (w * s + d.s() * 0.002); Vector::new(h.x, q.y, h.z) } None => q - out * q.dot(out) + out * p.half.dot(out.abs()) }; let q = dent(q, &p.marks) + out * 0.004; pen.v(q, out, q, CRACK) };
        i.push([put(-1.0), put(1.0)]);
    }
    for k in 0..n { let (a, b) = (i[k], i[k + 1]); pen.m.idx.extend_from_slice(&[a[0], a[1], b[1], a[0], b[1], b[0], a[0], b[1], a[1], a[0], b[0], b[1]]); }
}

/// a part's, or (a soft thing's skin is drawn from its points: yard.rs) nothing
pub fn part(m: &mut Mesh, p: &Part, salt: u32, shell: Option<(Shell, &[super::Mark])>, lean: Vector) {
    let k = p.mat as usize;
    let hue = if p.hue != 0 { p.hue } else { MATS[k].hue };
    let seed = (salt.wrapping_mul(2_654_435_761) >> 13) as u8 ^ p.nth.wrapping_mul(57);
    let ribs = match (MATS[k].id, &p.form) { ("roofing" | "aluminium_sheet", Form::Of(Shape::Cuboid(x, _, z))) if *x > 0.1 && *z > 0.1 => 1, ("roofing", _) => 1, ("container", Form::Of(Shape::Cuboid(x, _, z))) if p.half.y > 0.1 => if x > z { 2 } else { 3 }, ("container", _) if p.half.y < 0.05 => 2, _ if MATS[k].look == L_WOOD => if p.half.x >= p.half.y && p.half.x >= p.half.z { 4 } else if p.half.y >= p.half.z { 5 } else { 6 }, _ => 0 };
    let mut pen = Pen { m, at: p.at, col: [(hue >> 16) as u8, (hue >> 8) as u8, hue as u8, p.mat], look: MATS[k].look, seed, ribs, shell, lean };
    // (the shell's hollows as this part has them)
    let mine: Vec<super::Mark> = shell.map_or(vec![], |s| s.1.iter().map(|m| super::Mark { at: p.at.inverse_transform_point(m.at), n: p.at.rotation.inverse() * m.n, ..*m }).collect());
    let bent: &[super::Mark] = if shell.is_some() { &mine } else { &p.marks };
    match &p.form {
        Form::Solid(s) => pen.solid(s),
        Form::Of(s) => match *s {
            Shape::Cuboid(x, y, z) => block(&mut pen, Vector::new(x, y, z), bent),
            Shape::Round(a, b, h) => round(&mut pen, a, b, h, &p.marks, false),
            Shape::Ball(r) => {
                let (tau, pi) = (std::f32::consts::TAU, std::f32::consts::PI);
                // (a fruit is not quite a ball)
                let lump = if MATS[k].look == L_FRUIT { 0.05 } else { 0.0 };
                pen.patch(24, 14, &p.marks, |u, v| { let (a, b) = (u * tau, (v.clamp(0.002, 0.998) - 0.5) * pi); let q = r * (1.0 + lump * ((a * 3.0).sin() * b.cos() + (b * 4.0).sin() * 0.7)); Vector::new(a.cos() * b.cos() * q, b.sin() * q, -a.sin() * b.cos() * q) });
            }
            Shape::Ring(big, r) => {
                let tau = std::f32::consts::TAU;
                pen.patch(36, 14, &[], |u, v| { let (a, b) = (u * tau, v * tau); let (cb, sb) = (b.cos(), b.sin()); let sq = |x: f32| x.signum() * x.abs().powf(0.7); let q = big + r * sq(cb); Vector::new(a.cos() * q, a.sin() * q, r * 0.86 * sq(sb)) });
            }
            Shape::Stone(x, y, z) => pen.solid(&{ let mut s = rock(Vector::new(x, y, z), 7); for f in &mut s.f { f.cut = false; } s }),
            Shape::Cloth(x, z, n, how) => {
                // (hung and still: sagged as it would be)
                let n = n as usize;
                let at = |u: f32, v: f32| { let (a, b) = (u * 2.0 - 1.0, v * 2.0 - 1.0); let sag = if how == 0 { -0.16 * x * (1.0 - a * a * 0.5 - b * b * 0.5 ).max(0.0) } else { 0.004 }; Vector::new(a * x, sag, b * z) };
                // (its two faces, a finger's breadth of nothing apart: seen from under it too, and it casts its shade)
                pen.patch(n, n, &[], |v, u| at(u, v));
                pen.patch(n, n, &[], |u, v| at(u, v) - Vector::new(0.0, 0.004, 0.0));
            }
            Shape::Soft(x, y, z, _) => pen.patch_soft(Vector::new(x, y, z)),
        },
    }
    if p.marks.iter().any(|m| m.deep <= 0.0) { let h = p.half; cracks(&mut pen, p, h); }
}
impl Pen<'_> {
    /// a cushion: a box with its corners well rounded
    fn patch_soft(&mut self, h: Vector) {
        let f = |q: Vector| { let l = (q.x.powi(6) + q.y.powi(6) + q.z.powi(6)).powf(1.0 / 6.0); Vector::new(q.x / l * h.x, q.y / l * h.y, q.z / l * h.z) };
        let s = |t: f32| t * 2.0 - 1.0;
        self.patch(8, 8, &[], |u, v| f(Vector::new(1.0, s(u), s(v))));
        self.patch(8, 8, &[], |u, v| f(Vector::new(-1.0, s(v), s(u))));
        self.patch(8, 8, &[], |u, v| f(Vector::new(s(v), 1.0, s(u))));
        self.patch(8, 8, &[], |u, v| f(Vector::new(s(u), -1.0, s(v))));
        self.patch(8, 8, &[], |u, v| f(Vector::new(s(u), s(v), 1.0)));
        self.patch(8, 8, &[], |u, v| f(Vector::new(s(v), s(u), -1.0)));
    }
}

/// a thing's parts, the clear ones (`clear`) or the rest
/// `worn`: a vehicle that is drawn as its model (coach.rs), who is on it with it: nothing
pub fn thing(m: &mut Mesh, t: &Thing, clear: bool, worn: bool) {
    m.pos.clear(); m.nrm.clear(); m.loc.clear(); m.col.clear(); m.tag.clear(); m.idx.clear();
    for p in t.parts.iter().filter(|p| !p.gone && (MATS[p.mat as usize].look == L_GLASS) == clear) {
        if worn { continue; }
        if t.soft.is_some() && matches!(p.form, Form::Of(Shape::Cloth(..) | Shape::Soft(..))) { continue; }
        part(m, p, t.serial, t.shell.filter(|_| !t.bent.is_empty() && p.v[super::f::HOLD] == HOLD_WELD).map(|s| (s, &t.bent[..])), t.shell.map_or(Vector::ZERO, |s| t.rack * (1.0 - shell::FOOT) / (s.mid.y + s.half.y).max(0.1)));
    }
}

/// one small picture of noise every surface is worked from (src/matter/material.ts), without an edge: fine, broad, grain
/// and pits. `n` a power of two; four bytes a texel
pub fn grain(n: usize) -> Vec<u8> {
    let h = |x: usize, y: usize, s: u32| { let mut v = (x as u32).wrapping_mul(0x9e37_79b1) ^ (y as u32).wrapping_mul(0x85eb_ca77) ^ s.wrapping_mul(0xc2b2_ae3d); v ^= v >> 15; v = v.wrapping_mul(0x2c1b_3c6d); v ^= v >> 12; v = v.wrapping_mul(0x297a_2d39); v ^= v >> 15; (v & 0xffff) as f32 / 65535.0 };
    let value = |x: f32, y: f32, cells: usize, s: u32| {
        let (fx, fy) = (x * cells as f32, y * cells as f32);
        let (ix, iy) = (fx as usize, fy as usize);
        let e = |t: f32| t * t * (3.0 - 2.0 * t);
        let (u, v) = (e(fx - ix as f32), e(fy - iy as f32));
        let q = |a: usize, b: usize| h((ix + a) % cells, (iy + b) % cells, s);
        (q(0, 0) * (1.0 - u) + q(1, 0) * u) * (1.0 - v) + (q(0, 1) * (1.0 - u) + q(1, 1) * u) * v
    };
    let mut o = Vec::with_capacity(n * n * 4);
    for j in 0..n {
        for i in 0..n {
            let (x, y) = (i as f32 / n as f32, j as f32 / n as f32);
            let fine = value(x, y, 16, 1) * 0.4 + value(x, y, 32, 2) * 0.3 + value(x, y, 64, 3) * 0.3;
            let broad = value(x, y, 5, 4) * 0.5 + value(x, y, 11, 5) * 0.3 + value(x, y, 23, 6) * 0.2;
            let grain = value(x, y, n / 2, 7) * 0.6 + h(i, j, 8) * 0.4;
            // (pits: the nearest of a scatter of points, each its own size)
            let cells = 24usize;
            let (fx, fy) = (x * cells as f32, y * cells as f32);
            let mut pit = 1.0f32;
            for a in 0..3 { for b in 0..3 {
                let (cx, cy) = ((fx as usize + cells + a - 1) % cells, (fy as usize + cells + b - 1) % cells);
                let (px, py) = (fx.floor() + a as f32 - 1.0 + h(cx, cy, 9), fy.floor() + b as f32 - 1.0 + h(cx, cy, 10));
                let r = 0.12 + 0.38 * h(cx, cy, 11).powi(3);
                pit = pit.min(((fx - px).powi(2) + (fy - py).powi(2)).sqrt() / r);
            } }
            let to = |v: f32| (v.clamp(0.0, 1.0) * 255.0) as u8;
            // (value noise keeps to its middle: spread)
            let wide = |v: f32| (v - 0.5) * 1.7 + 0.5;
            o.extend_from_slice(&[to(wide(fine)), to(wide(broad)), to(grain), to(pit)]);
        }
    }
    o
}
