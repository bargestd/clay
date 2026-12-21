//! The painter: every species' twigs and leaf clusters, and its bark, drawn in software (no photographs, nothing
//! borrowed). A leaf is an outline (a function of how far along it is), a midrib, side veins, a fold and a curl; a
//! twig lays leaves along its shoot; a cluster lays twigs in a clump.
//!
//! The leaf atlas keeps the code the leaf shader reads (src/render/vegetation.ts leafMaterial):
//!   colour  R brightness, G the leaf's own hue between the species' two tones (0.97 and up: wood), B shade within the
//!           spray, A coverage;
//!   normal  R G the surface's slope in the card's frame, B light through the leaf (1 in the blade, low on its veins,
//!           0 on wood): the vein picture seen against the sun.
//! Each cell is painted at twice its size and filtered down; colour bleeds into the empty pixels so mip levels do not
//! fringe dark.
use crate::math::{hash2, smoothstep, Rng};
use crate::species::Twig;
use std::f32::consts::{PI, TAU};

/// the twig atlas: 16 by 8 cells of 256 px, eight blocks of 2 by 2 a row, four rows (11 Dec 2026: every kind of the
/// game's trees, the colour looks, the bushes, the old generator's three and the palms, tools/veg/treebake.mjs)
pub const ATLAS_W: usize = 4096;
pub const ATLAS_H: usize = 2048;
pub const CELL: usize = 256;
const SS: usize = 2;

/** a 2D affine map: (x, y) -> (a x + c y + e, b x + d y + f) */
#[derive(Clone, Copy, Debug)]
pub struct Af { a: f32, b: f32, c: f32, d: f32, e: f32, f: f32 }
impl Af {
    pub fn id() -> Af { Af { a: 1.0, b: 0.0, c: 0.0, d: 1.0, e: 0.0, f: 0.0 } }
    /** a frame at (x, y), its y axis turned to `ang` (radians from up, clockwise), `s` units a unit */
    pub fn at(x: f32, y: f32, ang: f32, s: f32) -> Af {
        let (sn, cs) = ang.sin_cos();
        Af { a: cs * s, b: -sn * s, c: sn * s, d: cs * s, e: x, f: y }
    }
    pub fn then(self, o: Af) -> Af {
        // o applied after self
        Af {
            a: o.a * self.a + o.c * self.b, b: o.b * self.a + o.d * self.b,
            c: o.a * self.c + o.c * self.d, d: o.b * self.c + o.d * self.d,
            e: o.a * self.e + o.c * self.f + o.e, f: o.b * self.e + o.d * self.f + o.f,
        }
    }
    pub fn ap(&self, x: f32, y: f32) -> (f32, f32) { (self.a * x + self.c * y + self.e, self.b * x + self.d * y + self.f) }
    fn inv(&self) -> Af {
        let det = self.a * self.d - self.b * self.c;
        let (a, b, c, d) = (self.d / det, -self.b / det, -self.c / det, self.a / det);
        Af { a, b, c, d, e: -(a * self.e + c * self.f), f: -(b * self.e + d * self.f) }
    }
    fn scale(&self) -> f32 { (self.a * self.d - self.b * self.c).abs().sqrt() }
    /** a direction (x, y) in its frame, on the page, unit */
    fn dir(&self, x: f32, y: f32) -> (f32, f32) {
        let (u, v) = (self.a * x + self.c * y, self.b * x + self.d * y);
        let l = (u * u + v * v).sqrt().max(1e-9);
        (u / l, v / l)
    }
}

/** one cell's canvas, at SS times its size; y up from the cell's foot */
pub struct Canvas {
    pub w: usize,
    pub h: usize,
    /** R G B A as in the atlas */
    pub col: Vec<[f32; 4]>,
    /** slope x, slope y, light through */
    pub nrm: Vec<[f32; 3]>,
}

#[derive(Clone, Copy)]
pub struct LeafStyle {
    /** outline: half width at its widest (a share of the length), how it rises and falls (u^a (1-u)^b) */
    pub w: f32,
    pub a: f32,
    pub b: f32,
    /** saw teeth on the margin (count, depth) */
    pub teeth: f32,
    pub tooth: f32,
    /** side veins a side, the midrib's width (share of length); 0: too small for veins */
    pub veins: f32,
    pub rib: f32,
    /** folded up along the midrib, curled along it */
    pub fold: f32,
    pub curl: f32,
    /** brightness */
    pub light: f32,
}

impl Canvas {
    pub fn new(cells_w: usize, cells_h: usize) -> Canvas {
        let (w, h) = (cells_w * CELL * SS, cells_h * CELL * SS);
        Canvas { w, h, col: vec![[0.0; 4]; w * h], nrm: vec![[0.0, 0.0, 0.0]; w * h] }
    }
    /** page coordinates: 0..1 across the canvas's width, y in the same unit */
    fn px(&self) -> f32 { self.w as f32 }

    /** a leaf: its foot at the origin of `m`, pointing along its +y, length 1 in its units */
    pub fn leaf(&mut self, m: Af, st: &LeafStyle, hue: f32, shade: f32, tilt: (f32, f32), seed: u32) {
        let pm = m.then(Af { a: self.px(), b: 0.0, c: 0.0, d: self.px(), e: 0.0, f: 0.0 });
        let inv = pm.inv();
        let mut lo = (f32::MAX, f32::MAX);
        let mut hi = (f32::MIN, f32::MIN);
        for (x, y) in [(-st.w, 0.0), (st.w, 0.0), (-st.w, 1.0), (st.w, 1.0)] {
            let (u, v) = pm.ap(x, y);
            lo = (lo.0.min(u), lo.1.min(v));
            hi = (hi.0.max(u), hi.1.max(v));
        }
        let peak = {
            let u = st.a / (st.a + st.b);
            u.powf(st.a) * (1.0 - u).powf(st.b)
        };
        let flip = if pm.a * pm.d - pm.b * pm.c < 0.0 { -1.0 } else { 1.0 };
        let small = st.veins <= 0.0 || pm.scale() < 14.0;
        let x0 = lo.0.floor().max(0.0) as i32;
        let x1 = (hi.0.ceil() as i32).min(self.w as i32 - 1);
        let y0 = lo.1.floor().max(0.0) as i32;
        let y1 = (hi.1.ceil() as i32).min(self.h as i32 - 1);
        for py in y0..=y1 {
            for px in x0..=x1 {
                let (x, y) = inv.ap(px as f32 + 0.5, py as f32 + 0.5);
                if !(0.0..=1.0).contains(&y) { continue; }
                let mut hw = st.w * y.powf(st.a) * (1.0 - y).powf(st.b) / peak;
                if st.teeth > 0.0 {
                    let t = (y * st.teeth).fract();
                    hw *= 1.0 - st.tooth * (1.0 - t) * smoothstep(0.05, 0.25, y);
                }
                if x.abs() > hw || hw <= 0.0 { continue; }
                let s = x / hw;
                let (mut light, through, mut nx, ny);
                let mid = if small { 0.0 } else { 1.0 - smoothstep(st.rib * 0.5, st.rib * (1.0 - 0.6 * y), x.abs()) };
                let side = if small { 0.0 } else {
                    // side veins run out from the midrib towards the tip, curving along the margin
                    let q = (y - x.abs() * 0.75 / st.w.max(0.05) * st.w * 1.4) * st.veins;
                    let d = (q.fract() - 0.5).abs();
                    (1.0 - smoothstep(0.03, 0.09, d)) * smoothstep(0.08, 0.3, s.abs()) * (1.0 - smoothstep(0.85, 1.0, s.abs()))
                };
                let n = hash2(px, py, seed) - 0.5;
                light = st.light * (0.72 + 0.28 * (1.0 - s * s * s * s)) * (0.8 + 0.4 * hash2(seed as i32, 7, 1)) + 0.12 * mid + 0.05 * side + 0.06 * n;
                light *= 0.92 + 0.08 * smoothstep(0.0, 0.3, y);
                through = (1.0 - 0.5 * side - 0.85 * mid).max(0.05);
                // the slope: folded up from the midrib, curled down to the tip, a groove along each vein
                nx = -s * st.fold - side * 0.15 * s.signum();
                ny = -(y - 0.45) * st.curl;
                if mid > 0.0 { nx += mid * 0.25 * s.signum() * 0.5; }
                let (dx, dy) = m.dir(1.0, 0.0);
                let (ex, ey) = m.dir(0.0, 1.0);
                let (gx, gy) = (dx * nx * flip + ex * ny + tilt.0, dy * nx * flip + ey * ny + tilt.1);
                let i = py as usize * self.w + px as usize;
                self.col[i] = [light.clamp(0.0, 1.0), if hue < 0.0 { 0.0 } else { (hue + 0.06 * y).clamp(0.04, 0.95) }, shade, 1.0];
                self.nrm[i] = [gx.clamp(-0.95, 0.95), gy.clamp(-0.95, 0.95), through];
            }
        }
    }

    /** wood (or, with `leafy`, a green strand): a tapered stroke from p0 to p1 in page units */
    pub fn stem(&mut self, p0: (f32, f32), p1: (f32, f32), w0: f32, w1: f32, shade: f32, leafy: Option<f32>, seed: u32) {
        let s = self.px();
        let (ax, ay, bx, by) = (p0.0 * s, p0.1 * s, p1.0 * s, p1.1 * s);
        let (w0, w1) = (w0 * s * 0.5, w1 * s * 0.5);
        let r = w0.max(w1) + 1.0;
        let x0 = (ax.min(bx) - r).floor().max(0.0) as i32;
        let x1 = ((ax.max(bx) + r).ceil() as i32).min(self.w as i32 - 1);
        let y0 = (ay.min(by) - r).floor().max(0.0) as i32;
        let y1 = ((ay.max(by) + r).ceil() as i32).min(self.h as i32 - 1);
        let (dx, dy) = (bx - ax, by - ay);
        let ll = (dx * dx + dy * dy).max(1e-6);
        let len = ll.sqrt();
        let (nxv, nyv) = (-dy / len, dx / len);
        for py in y0..=y1 {
            for px in x0..=x1 {
                let (qx, qy) = (px as f32 + 0.5 - ax, py as f32 + 0.5 - ay);
                let t = ((qx * dx + qy * dy) / ll).clamp(0.0, 1.0);
                let (ex, ey) = (qx - dx * t, qy - dy * t);
                let d = (ex * ex + ey * ey).sqrt();
                let hw = (w0 + (w1 - w0) * t).max(0.6);
                if d > hw { continue; }
                let side = (ex * nxv + ey * nyv) / hw;
                let i = py as usize * self.w + px as usize;
                let n = hash2(px, py, seed) - 0.5;
                match leafy {
                    None => {
                        self.col[i] = [(0.5 + 0.35 * (1.0 - side * side) + 0.08 * n).clamp(0.0, 1.0), 1.0, shade, 1.0];
                        self.nrm[i] = [nxv * side * 0.8, nyv * side * 0.8, 0.0];
                    }
                    Some(hue) => {
                        // a jointed green strand (casuarina): a darker ring at each joint
                        let joint = ((t * len / s) / 0.035).fract();
                        let ring = 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.12, joint));
                        self.col[i] = [((0.62 + 0.3 * (1.0 - side * side)) * ring + 0.05 * n).clamp(0.0, 1.0), hue, shade, 1.0];
                        self.nrm[i] = [nxv * side * 0.7, nyv * side * 0.7, 0.55 * ring];
                    }
                }
            }
        }
    }

    /** a flat smooth patch (a crownshaft's skin): page units, its light, hue, occlusion and light through */
    pub fn fill(&mut self, x0: f32, y0: f32, x1: f32, y1: f32, light: f32, hue: f32, shade: f32, through: f32, seed: u32) {
        let s = self.px();
        let (a, b) = ((x0 * s).max(0.0) as usize, ((x1 * s) as usize).min(self.w));
        let (c, d) = ((y0 * s).max(0.0) as usize, ((y1 * s) as usize).min(self.h));
        for py in c..d {
            for px in a..b {
                let n = hash2(px as i32 / 6, py as i32 / 40, seed) - 0.5;
                let i = py * self.w + px;
                self.col[i] = [(light + 0.06 * n).clamp(0.0, 1.0), hue, shade, 1.0];
                self.nrm[i] = [0.04 * n, 0.0, through];
            }
        }
    }

    /** down to the atlas: a box filter over SS x SS, coverage into alpha, colour bled into the empty pixels */
    pub fn resolve(&self) -> (Vec<[f32; 4]>, Vec<[f32; 3]>, usize, usize) {
        let (w, h) = (self.w / SS, self.h / SS);
        let mut col = vec![[0.0f32; 4]; w * h];
        let mut nrm = vec![[0.0f32; 3]; w * h];
        for y in 0..h {
            for x in 0..w {
                let mut c = [0.0f32; 4];
                let mut n = [0.0f32; 3];
                let mut k = 0.0;
                for sy in 0..SS {
                    for sx in 0..SS {
                        let i = (y * SS + sy) * self.w + x * SS + sx;
                        let a = self.col[i][3];
                        if a > 0.0 {
                            for j in 0..3 { c[j] += self.col[i][j]; n[j] += self.nrm[i][j]; }
                            k += 1.0;
                        }
                    }
                }
                let o = y * w + x;
                if k > 0.0 {
                    col[o] = [c[0] / k, c[1] / k, c[2] / k, k / (SS * SS) as f32];
                    nrm[o] = [n[0] / k, n[1] / k, n[2] / k];
                }
            }
        }
        bleed(&mut col, &mut nrm, w, h);
        (col, nrm, w, h)
    }
}

/** empty pixels take their covered neighbours' colour (alpha stays 0), ring by ring */
fn bleed(col: &mut [[f32; 4]], nrm: &mut [[f32; 3]], w: usize, h: usize) {
    let mut have: Vec<bool> = col.iter().map(|c| c[3] > 0.0).collect();
    for _ in 0..24 {
        let mut add = Vec::new();
        for y in 0..h {
            for x in 0..w {
                let i = y * w + x;
                if have[i] { continue; }
                let mut c = [0.0f32; 3];
                let mut n = [0.0f32; 3];
                let mut k = 0.0;
                for (dx, dy) in [(-1i32, 0i32), (1, 0), (0, -1), (0, 1)] {
                    let (u, v) = (x as i32 + dx, y as i32 + dy);
                    if u < 0 || v < 0 || u >= w as i32 || v >= h as i32 { continue; }
                    let j = v as usize * w + u as usize;
                    if !have[j] { continue; }
                    for q in 0..3 { c[q] += col[j][q]; n[q] += nrm[j][q]; }
                    k += 1.0;
                }
                if k > 0.0 { add.push((i, [c[0] / k, c[1] / k, c[2] / k], [n[0] / k, n[1] / k, n[2] / k])); }
            }
        }
        if add.is_empty() { break; }
        for (i, c, n) in add { col[i] = [c[0], c[1], c[2], 0.0]; nrm[i] = n; have[i] = true; }
    }
}

// ------------------------------------------------------------------------------------------------ twigs
// A twig is drawn in its own frame: foot at (0, 0), up +y, the cell 1 wide, x from -0.5 to 0.5. `m` maps that frame
// to the page; `z` is where in the clump it sits (0 deep, 1 outside), which sets its shade.

/** a curved shoot from `p` heading `ang`, bending by `bend` over its length; points along it */
fn shoot(p: (f32, f32), ang: f32, len: f32, bend: f32, n: usize) -> Vec<(f32, f32, f32)> {
    let mut out = Vec::with_capacity(n + 1);
    let (mut x, mut y, mut a) = (p.0, p.1, ang);
    out.push((x, y, a));
    for _ in 0..n {
        x += a.sin() * len / n as f32;
        y += a.cos() * len / n as f32;
        a += bend / n as f32;
        out.push((x, y, a));
    }
    out
}

fn stem_in(cv: &mut Canvas, m: Af, a: (f32, f32), b: (f32, f32), w0: f32, w1: f32, shade: f32, seed: u32) {
    let s = m.scale();
    cv.stem(m.ap(a.0, a.1), m.ap(b.0, b.1), w0 * s, w1 * s, shade, None, seed);
}

/** pinnate: leaflets in pairs along a rachis (neem, khaya); `odd` adds the end leaflet */
fn pinnate(cv: &mut Canvas, m: Af, rng: &mut Rng, base: (f32, f32), ang: f32, len: f32, bend: f32, pairs: usize, ll: f32, st: &LeafStyle,
           spread: f32, odd: bool, hue: f32, z: f32, alt: f32) {
    let pts = shoot(base, ang, len, bend, 12);
    for k in 0..pts.len() - 1 { stem_in(cv, m, (pts[k].0, pts[k].1), (pts[k + 1].0, pts[k + 1].1), 0.007, 0.004, z * 0.7 + 0.2, rng.u64() as u32); }
    for i in 0..pairs {
        let t = 0.12 + 0.86 * (i as f32 + 0.5) / pairs as f32;
        let size = ll * (0.75 + 0.35 * (t * PI).sin()) * rng.range(0.9, 1.1);
        for side in [-1.0f32, 1.0] {
            let tt = (t + side * alt * 0.5 / pairs as f32).clamp(0.0, 1.0);
            let k = ((tt * 12.0) as usize).min(11);
            let f = tt * 12.0 - k as f32;
            let (x, y, a) = (pts[k].0 + (pts[k + 1].0 - pts[k].0) * f, pts[k].1 + (pts[k + 1].1 - pts[k].1) * f, pts[k].2);
            let la = a + side * (spread + rng.range(-0.12, 0.12));
            let lm = Af::at(x, y, la, size).then(m);
            let lm = if side < 0.0 { Af { a: -lm.a, b: -lm.b, ..lm } } else { lm };
            let h = (hue + rng.range(-0.05, 0.05)).clamp(0.05, 0.9);
            cv.leaf(lm, st, h, (0.62 + 0.38 * z) * rng.range(0.92, 1.0), (rng.range(-0.25, 0.25), rng.range(-0.25, 0.25)), rng.u64() as u32);
        }
    }
    if odd {
        let (x, y, a) = *pts.last().unwrap();
        let lm = Af::at(x, y, a, ll * 1.05).then(m);
        cv.leaf(lm, st, hue, 0.62 + 0.38 * z, (0.0, 0.0), rng.u64() as u32);
    }
}

/** bipinnate: each leaf's pinnae carry many leaflets, a fern-like spray (flamboyant: 9 pinnae pairs of 13 tiny
 *  leaflet pairs; rain tree: fewer and bigger) */
fn bipinnate(cv: &mut Canvas, m: Af, rng: &mut Rng, z: f32, hue: f32, pairs: usize, leaflets: usize, size: f32) {
    let st = LeafStyle { w: 0.3, a: 0.5, b: 0.5, teeth: 0.0, tooth: 0.0, veins: 0.0, rib: 0.0, fold: 0.1, curl: 0.1, light: 0.68 };
    let tip = (0.0, 0.2);
    stem_in(cv, m, (0.0, 0.0), tip, 0.028, 0.016, 0.45 + 0.3 * z, rng.u64() as u32);
    let n = 5;
    for i in 0..n {
        let f = i as f32 / (n - 1) as f32 * 2.0 - 1.0;
        let ang = f * 1.35 + rng.range(-0.1, 0.1);
        let len = 0.56 * (0.68 + 0.32 * ang.cos());
        let pts = shoot(tip, ang, len, f * 0.5, 12);
        for k in 0..12 { stem_in(cv, m, (pts[k].0, pts[k].1), (pts[k + 1].0, pts[k + 1].1), 0.006, 0.004, 0.5, rng.u64() as u32); }
        for j in 0..pairs {
            let t = 0.12 + 0.86 * (j as f32 + 0.5) / pairs as f32;
            let k = ((t * 12.0) as usize).min(11);
            let (x, y, a) = pts[k];
            let pl = 0.17 * (0.6 + 0.4 * (t * PI).sin());
            for side in [-1.0f32, 1.0] {
                let pa = a + side * 1.15;
                let pp = shoot((x, y), pa, pl, side * 0.2, 6);
                let zz = z * (0.7 + 0.3 * (1.0 - f.abs()));
                for q in 0..leaflets {
                    let u = 0.08 + 0.9 * q as f32 / leaflets as f32;
                    let kk = ((u * 6.0) as usize).min(5);
                    let (lx, ly, la) = pp[kk];
                    for s2 in [-1.0f32, 1.0] {
                        let lm = Af::at(lx, ly, la + s2 * 1.25, size * (1.1 - 0.4 * u)).then(m);
                        cv.leaf(lm, &st, (hue + rng.range(-0.06, 0.06)).clamp(0.05, 0.9), 0.62 + 0.38 * zz, (0.0, 0.0), rng.u64() as u32);
                    }
                }
            }
        }
    }
}

/** leaves one by one along a shoot, alternate, each at `spread` from it (orange; the masquerade's, hanging) */
fn alternate(cv: &mut Canvas, m: Af, rng: &mut Rng, base: (f32, f32), ang: f32, len: f32, bend: f32, n: usize, ll: f32, st: &LeafStyle, spread: f32, hue: f32, z: f32) {
    let pts = shoot(base, ang, len, bend, 10);
    for k in 0..10 { stem_in(cv, m, (pts[k].0, pts[k].1), (pts[k + 1].0, pts[k + 1].1), 0.008, 0.005, z * 0.7 + 0.2, rng.u64() as u32); }
    for i in 0..n {
        let t = 0.1 + 0.9 * (i as f32 + 0.5) / n as f32;
        let k = ((t * 10.0) as usize).min(9);
        let (x, y, a) = pts[k];
        let side = if i % 2 == 0 { -1.0f32 } else { 1.0 };
        let la = a + side * (spread + rng.range(-0.15, 0.15));
        let lm = Af::at(x, y, la, ll * rng.range(0.85, 1.1) * (0.8 + 0.25 * t)).then(m);
        let lm = if side < 0.0 { Af { a: -lm.a, b: -lm.b, ..lm } } else { lm };
        cv.leaf(lm, st, (hue + rng.range(-0.07, 0.07)).clamp(0.05, 0.9), (0.62 + 0.38 * z) * rng.range(0.88, 1.0), (rng.range(-0.25, 0.25), rng.range(-0.25, 0.25)), rng.u64() as u32);
    }
}

/** a twig in flower: the species' own twig with its flowers over it, their petals painted at hue 0 (a leaf's is 0.04
 *  and up; leaf() paints a negative hue as 0), which the shader
 *  shows in the tree's flowering tone (src/render/vegetation.ts leafMaterial, vFlower). The flamboyant's big red
 *  flowers in clusters at the shoots' ends, the rain tree's powder puffs, the ceiba's few pale flowers, and the small
 *  white flowers in sprays of neem, orange, Indian almond and mango; khaya, casuarina and masquerade show none */
fn flower_twig(cv: &mut Canvas, kind: Twig, rng: &mut Rng) {
    branchlet(cv, kind, Af::at(0.5, 0.0, 0.0, 1.0), rng, 1.0);
    let petal = LeafStyle { w: 0.42, a: 0.7, b: 1.1, teeth: 0.0, tooth: 0.0, veins: 0.0, rib: 0.0, fold: 0.3, curl: 0.3, light: 0.85 };
    let thread = LeafStyle { w: 0.035, a: 0.5, b: 0.6, teeth: 0.0, tooth: 0.0, veins: 0.0, rib: 0.0, fold: 0.0, curl: 0.0, light: 0.9 };
    let (clusters, per, size, puff) = match kind {
        Twig::Flamboyant => (5, 7, 0.055, false),
        Twig::RainTree => (8, 1, 0.08, true),
        Twig::Ceiba => (6, 3, 0.035, false),
        Twig::Neem | Twig::Orange | Twig::Almond | Twig::Mango => (9, 10, 0.016, false),
        _ => return,
    };
    for _ in 0..clusters {
        let c = (rng.range(0.18, 0.82), rng.range(0.35, 0.92));
        for _ in 0..per {
            let f = (c.0 + rng.range(-0.07, 0.07), c.1 + rng.range(-0.06, 0.06));
            let rot = rng.range(0.0, TAU);
            if puff {
                for k in 0..24 {
                    let a = rot + k as f32 * TAU / 24.0 + rng.range(-0.1, 0.1);
                    cv.leaf(Af::at(f.0, f.1, a, size * rng.range(0.7, 1.0)), &thread, -1.0, 1.0, (0.0, 0.0), rng.u64() as u32);
                }
            } else {
                for k in 0..5 {
                    let a = rot + k as f32 * TAU / 5.0;
                    cv.leaf(Af::at(f.0, f.1, a, size * rng.range(0.85, 1.1)), &petal, -1.0, 1.0, (0.0, 0.0), rng.u64() as u32);
                }
            }
        }
    }
}

/** a palm frond, the whole of it in a canvas one wide and two tall: the rachis up the middle from its foot (y 0) to
 *  its tip (y 2), the leaflets out on both sides towards the tip, short at the foot and the tip; a few torn away. The
 *  mesh folds it along the rachis (palm.rs) */
fn frond(cv: &mut Canvas, royal: bool, rng: &mut Rng) {
    let rachis = LeafStyle { w: 0.008, a: 0.12, b: 0.7, teeth: 0.0, tooth: 0.0, veins: 0.0, rib: 0.0, fold: 0.7, curl: 0.0, light: 0.66 };
    let st = if royal {
        LeafStyle { w: 0.04, a: 0.3, b: 1.1, teeth: 0.0, tooth: 0.0, veins: 0.0, rib: 0.0, fold: 0.45, curl: 0.35, light: 0.54 }
    } else {
        LeafStyle { w: 0.05, a: 0.35, b: 0.9, teeth: 0.0, tooth: 0.0, veins: 0.0, rib: 0.0, fold: 0.5, curl: 0.2, light: 0.6 }
    };
    let n = if royal { 64 } else { 74 };
    let hue0 = if royal { 0.3 } else { 0.42 };
    for side in [-1.0f32, 1.0] {
        for j in 0..n {
            let t = (j as f32 + rng.range(0.2, 0.8)) / n as f32;
            if !royal && rng.f() < 0.05 { continue; }
            let y = 0.05 + 1.9 * t;
            let len = 0.53 * (PI * (0.06 + 0.9 * t)).sin().powf(0.55) * rng.range(0.9, 1.04);
            // (the royal palm's two ranks: every other leaflet a little steeper)
            let rank = if royal && j % 2 == 1 { 0.16 } else { 0.0 };
            let ang = side * ((1.05 - 0.35 * t + rank) + rng.range(-0.05, 0.05));
            let m = Af::at(0.5 + side * 0.01, y, ang, len);
            let shade = 0.8 + 0.2 * rng.f();
            cv.leaf(m, &st, (hue0 + rng.range(-0.08, 0.08) - 0.12 * t).clamp(0.05, 0.9), shade, (0.0, 0.0), rng.u64() as u32);
        }
    }
    cv.leaf(Af::at(0.5, 0.0, 0.0, 2.0), &rachis, 0.8, 1.0, (0.0, 0.0), rng.u64() as u32);
}

/** a coconut palm's dead frond, hanging: a brown rachis and its leaflets fallen in along it (wood colours) */
fn dead_frond(cv: &mut Canvas, rng: &mut Rng) {
    for side in [-1.0f32, 1.0] {
        for j in 0..44 {
            let t = (j as f32 + rng.f()) / 44.0;
            let y = 0.04 + 0.94 * t;
            let ang = side * (0.32 + rng.range(-0.08, 0.1));
            let len = 0.42 * (PI * (0.08 + 0.88 * t)).sin().powf(0.6) * rng.range(0.85, 1.05);
            let end = (0.5 + ang.sin() * len, y + ang.cos() * len);
            cv.stem((0.5, y), end, 0.012, 0.004, 0.7 + 0.3 * rng.f(), None, rng.u64() as u32);
        }
    }
    cv.stem((0.5, 0.0), (0.5, 1.0), 0.04, 0.012, 1.0, None, rng.u64() as u32);
}

/** a nut's skin (coconut: green going yellow) or the royal palm's fruit: a round patch filling the cell */
fn nut(cv: &mut Canvas, royal: bool, rng: &mut Rng) {
    let st = LeafStyle { w: 0.5, a: 1.0, b: 1.0, teeth: 0.0, tooth: 0.0, veins: 0.0, rib: 0.0, fold: 0.4, curl: 0.4, light: 0.62 };
    cv.leaf(Af::at(0.5, 0.04, 0.0, 0.92), &st, if royal { 0.85 } else { 0.62 }, 1.0, (0.0, 0.0), rng.u64() as u32);
}

/** the royal palm's crownshaft: smooth glossy green, a faint grain along it */
fn shaft(cv: &mut Canvas, rng: &mut Rng) {
    cv.fill(0.0, 0.0, 1.0, 1.0, 0.6, 0.2, 1.0, 0.08, rng.u64() as u32);
}

pub fn twig(cv: &mut Canvas, kind: Twig, m: Af, rng: &mut Rng, z: f32) {
    let hue = rng.range(0.3, 0.6);
    match kind {
        // (a palm's frond is painted whole: frond())
        Twig::Coconut | Twig::RoyalPalm => {}
        Twig::Neem => {
            // leaves crowded at the shoot's end, spreading in a fan, the outer ones drooping
            let st = LeafStyle { w: 0.12, a: 0.5, b: 1.45, teeth: 9.0, tooth: 0.18, veins: 6.0, rib: 0.03, fold: 0.45, curl: 0.4, light: 0.62 };
            let tip = (rng.range(-0.04, 0.04), 0.24);
            stem_in(cv, m, (0.0, 0.0), tip, 0.03, 0.018, 0.45 + 0.3 * z, rng.u64() as u32);
            let n = 8 + rng.below(3);
            let mut order: Vec<usize> = (0..n).collect();
            order.sort_by_key(|&i| ((i as f32 - (n - 1) as f32 / 2.0).abs() * -100.0) as i32);
            for &i in &order {
                let f = i as f32 / (n - 1) as f32 * 2.0 - 1.0;
                let ang = f * 1.55 + rng.range(-0.12, 0.12);
                let len = 0.54 * (0.74 + 0.26 * ang.cos()) * rng.range(0.85, 1.0);
                let bend = f * 0.55;
                let zz = z * (0.75 + 0.25 * (1.0 - f.abs()));
                let np = 6 + rng.below(3);
                pinnate(cv, m, rng, tip, ang, len, bend, np, 0.125, &st, 0.95, true, hue + f * 0.04, zz, 0.6);
            }
        }
        Twig::Khaya => {
            let st = LeafStyle { w: 0.3, a: 0.8, b: 0.75, teeth: 0.0, tooth: 0.0, veins: 8.0, rib: 0.025, fold: 0.2, curl: 0.3, light: 0.55 };
            let tip = (rng.range(-0.04, 0.04), 0.22);
            stem_in(cv, m, (0.0, 0.0), tip, 0.034, 0.02, 0.45 + 0.3 * z, rng.u64() as u32);
            let n = 6 + rng.below(2);
            for i in 0..n {
                let f = i as f32 / (n - 1) as f32 * 2.0 - 1.0;
                let ang = f * 1.5 + rng.range(-0.15, 0.15);
                let len = 0.5 * (0.72 + 0.28 * ang.cos());
                let np = 3 + rng.below(2);
                pinnate(cv, m, rng, tip, ang, len, f * 0.35, np, 0.2, &st, 0.85, false, hue + f * 0.03, z * (0.8 + 0.2 * (1.0 - f.abs())), 0.2);
            }
        }
        Twig::Flamboyant => bipinnate(cv, m, rng, z, hue, 9, 13, 0.022),
        // the rain tree's: fewer, bigger leaflets on the same plan
        Twig::RainTree => bipinnate(cv, m, rng, z, hue, 6, 6, 0.05),
        Twig::Mango => {
            // a whorl of long lance leaves at the shoot's end, hanging round it
            let st = LeafStyle { w: 0.13, a: 0.75, b: 1.1, teeth: 0.0, tooth: 0.0, veins: 14.0, rib: 0.022, fold: 0.3, curl: 0.55, light: 0.5 };
            let tip = (rng.range(-0.03, 0.03), 0.42);
            stem_in(cv, m, (0.0, 0.0), tip, 0.034, 0.022, 0.45 + 0.3 * z, rng.u64() as u32);
            let n = 16 + rng.below(4);
            let mut leaves: Vec<(f32, f32)> = (0..n).map(|i| {
                let a = i as f32 / n as f32 * TAU + rng.range(-0.2, 0.2);
                (a, rng.f())
            }).collect();
            // the ones hanging down are behind the ones held up
            leaves.sort_by(|a, b| a.0.cos().total_cmp(&b.0.cos()).reverse());
            for (a, r) in leaves {
                let up = a.cos();
                let len = 0.5 * (0.7 + 0.3 * r) * (0.82 + 0.18 * (1.0 - up.abs()));
                let lm = Af::at(tip.0, tip.1, a, len).then(m);
                let young = up > 0.6 && r > 0.6;
                let h = if young { 0.88 } else { (hue - 0.1 + 0.2 * r).clamp(0.05, 0.85) };
                cv.leaf(lm, &st, h, (0.62 + 0.38 * z) * (0.85 + 0.15 * up), (rng.range(-0.3, 0.3), rng.range(-0.2, 0.3)), rng.u64() as u32);
            }
        }
        Twig::Almond => {
            // a rosette of big leaves at the end of a level shoot, broad towards their tips, a few turned red
            let st = LeafStyle { w: 0.36, a: 1.5, b: 0.55, teeth: 0.0, tooth: 0.0, veins: 9.0, rib: 0.03, fold: 0.2, curl: 0.3, light: 0.56 };
            let tip = (rng.range(-0.03, 0.03), 0.3);
            stem_in(cv, m, (0.0, 0.0), tip, 0.04, 0.03, 0.45 + 0.3 * z, rng.u64() as u32);
            let n = 7 + rng.below(3);
            let mut leaves: Vec<(f32, f32)> = (0..n).map(|i| (i as f32 / n as f32 * TAU + rng.range(-0.25, 0.25), rng.f())).collect();
            leaves.sort_by(|a, b| a.0.cos().total_cmp(&b.0.cos()).reverse());
            for (a, r) in leaves {
                let len = 0.56 * (0.75 + 0.25 * r);
                let lm = Af::at(tip.0, tip.1, a, len).then(m);
                let h = if r > 0.9 { 0.9 } else { (hue - 0.05 + 0.15 * r).clamp(0.05, 0.85) };
                cv.leaf(lm, &st, h, (0.62 + 0.38 * z) * (0.85 + 0.15 * a.cos()), (rng.range(-0.3, 0.3), rng.range(-0.2, 0.3)), rng.u64() as u32);
            }
        }
        Twig::Ceiba => {
            // hand-shaped leaves: five to seven leaflets from the end of a long stalk
            let st = LeafStyle { w: 0.16, a: 0.9, b: 1.0, teeth: 0.0, tooth: 0.0, veins: 8.0, rib: 0.025, fold: 0.3, curl: 0.3, light: 0.6 };
            let tip = (rng.range(-0.03, 0.03), 0.2);
            stem_in(cv, m, (0.0, 0.0), tip, 0.026, 0.018, 0.45 + 0.3 * z, rng.u64() as u32);
            let leaves = 5 + rng.below(2);
            for i in 0..leaves {
                let f = i as f32 / (leaves - 1) as f32 * 2.0 - 1.0;
                let ang = f * 1.4 + rng.range(-0.12, 0.12);
                let pl = 0.22 * rng.range(0.85, 1.1);
                let end = (tip.0 + ang.sin() * pl, tip.1 + ang.cos() * pl);
                stem_in(cv, m, tip, end, 0.008, 0.006, 0.5, rng.u64() as u32);
                let k = 5 + rng.below(3);
                for j in 0..k {
                    let g = j as f32 / (k - 1) as f32 * 2.0 - 1.0;
                    let la = ang + g * 1.15;
                    let lm = Af::at(end.0, end.1, la, 0.24 * (1.0 - 0.3 * g.abs())).then(m);
                    cv.leaf(lm, &st, (hue + rng.range(-0.05, 0.05)).clamp(0.05, 0.9), 0.62 + 0.38 * z, (0.0, 0.0), rng.u64() as u32);
                }
            }
        }
        Twig::Orange => {
            // short shoots crowded with small glossy oval leaves
            let st = LeafStyle { w: 0.26, a: 0.8, b: 0.9, teeth: 0.0, tooth: 0.0, veins: 7.0, rib: 0.03, fold: 0.25, curl: 0.25, light: 0.5 };
            let base = (0.0, 0.0);
            let n = 4 + rng.below(2);
            for i in 0..n {
                let f = i as f32 / (n - 1) as f32 * 2.0 - 1.0;
                let ang = f * 1.1 + rng.range(-0.15, 0.15);
                alternate(cv, m, rng, base, ang, 0.62 * (0.8 + 0.2 * ang.cos()), f * 0.3, 9, 0.17, &st, 0.85, hue - 0.08, z * (0.8 + 0.2 * (1.0 - f.abs())));
            }
        }
        Twig::Masquerade => {
            // hanging shoots from a branchlet along the top of the cell, long narrow wavy leaves hanging from them
            let st = LeafStyle { w: 0.1, a: 0.7, b: 1.3, teeth: 7.0, tooth: 0.22, veins: 12.0, rib: 0.02, fold: 0.35, curl: 0.5, light: 0.45 };
            let top = (rng.range(-0.05, 0.05), 0.96);
            stem_in(cv, m, (-0.3, 0.98), (0.3, 0.92), 0.014, 0.009, 0.45 + 0.3 * z, rng.u64() as u32);
            let n = 4;
            for i in 0..n {
                let x = -0.27 + 0.18 * i as f32 + rng.range(-0.04, 0.04);
                let ang = PI + rng.range(-0.3, 0.3);
                let (bend, zz) = (rng.range(-0.3, 0.3), z * rng.range(0.75, 1.0));
                alternate(cv, m, rng, (x + top.0, top.1 - 0.03 * i as f32), ang, 0.82, bend, 9, 0.3, &st, 0.45, hue - 0.12, zz);
            }
        }
        Twig::Casuarina => {
            // hanging strands from a branchlet along the top of the cell
            let tw: Vec<((f32, f32), (f32, f32))> = (0..3).map(|k| {
                let x = -0.3 + 0.3 * k as f32 + rng.range(-0.05, 0.05);
                ((x - 0.12, rng.range(0.9, 0.97)), (x + 0.12, rng.range(0.84, 0.92)))
            }).collect();
            for &(a, b) in &tw { stem_in(cv, m, a, b, 0.012, 0.007, 0.45 + 0.3 * z, rng.u64() as u32); }
            let n = 36 + rng.below(8);
            for _ in 0..n {
                let (a, b) = tw[rng.below(3)];
                let t = rng.f();
                let (x, y) = (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t);
                let ang = PI + rng.range(-0.45, 0.45);
                let len = rng.range(0.45, 0.82);
                let pts = shoot((x, y), ang, len, rng.range(-0.3, 0.3), 9);
                let h = (hue + rng.range(-0.08, 0.08)).clamp(0.05, 0.9);
                let s = m.scale();
                let zz = 0.62 + 0.38 * z * rng.range(0.7, 1.0);
                for k in 0..9 {
                    let w = 0.011 * (1.0 - 0.4 * k as f32 / 9.0) * s;
                    cv.stem(m.ap(pts[k].0, pts[k].1), m.ap(pts[k + 1].0, pts[k + 1].1), w, w * 0.9, zz, Some(h), rng.u64() as u32);
                }
            }
        }
    }
}

/** a branchlet: a few shoots off a short stem, each ending in the species' leaves at about their real size (the
 *  card is a metre or more; one shoot's leaves on it would be twice life size) */
pub fn branchlet(cv: &mut Canvas, kind: Twig, m: Af, rng: &mut Rng, z: f32) {
    if matches!(kind, Twig::Casuarina | Twig::Flamboyant | Twig::RainTree | Twig::Masquerade) { return twig(cv, kind, m, rng, z); }
    let (n, s) = match kind { Twig::Mango => (3, 0.56), Twig::Neem => (4, 0.52), Twig::Almond => (3, 0.6), Twig::Orange => (4, 0.46), _ => (4, 0.5) };
    let top = (rng.range(-0.04, 0.04), 0.42);
    stem_in(cv, m, (0.0, 0.0), top, 0.04, 0.025, 0.45 + 0.3 * z, rng.u64() as u32);
    // the side shoots first (behind), the leader last
    let mut shoots: Vec<(f32, (f32, f32), f32)> = (0..n).map(|i| {
        let f = if n == 1 { 0.0 } else { i as f32 / (n - 1) as f32 * 2.0 - 1.0 };
        let t = 0.35 + 0.65 * rng.f();
        let at = (top.0 * t, top.1 * t);
        (f * 0.95 + rng.range(-0.15, 0.15), at, f.abs())
    }).collect();
    shoots.sort_by(|a, b| b.2.total_cmp(&a.2));
    for (ang, at, side) in shoots {
        // a shoot reaches out from the stem, its leaves at its end, kept inside the cell
        let reach = 0.16 * (0.6 + 0.4 * side);
        let tip = (at.0 + ang.sin() * reach, at.1 + ang.cos() * reach);
        stem_in(cv, m, at, tip, 0.022, 0.014, 0.45 + 0.3 * z, rng.u64() as u32);
        let sc = s * rng.range(0.88, 1.05);
        let tm = Af::at(tip.0, tip.1 - sc * 0.12, ang * 0.8, sc);
        twig(cv, kind, tm.then(m), rng, z * (0.8 + 0.2 * (1.0 - side)));
    }
}

/** a clump of twigs filling a cell: the merged card of the middle distance */
pub fn cluster(cv: &mut Canvas, kind: Twig, m: Af, rng: &mut Rng) {
    let n = 24;
    let lobes = 3.0 + rng.below(3) as f32;
    let ph = rng.range(0.0, TAU);
    let mut tw: Vec<(f32, f32, f32, f32)> = (0..n).map(|i| {
        let r = (i as f32 + 0.5) / n as f32;
        let a = i as f32 * 2.39996 + rng.range(-0.3, 0.3);
        let rr = r.sqrt() * 0.25 * (0.8 + 0.25 * (lobes * a + ph).cos());
        (rr * a.sin(), rr * a.cos(), a, rng.f())
    }).collect();
    tw.sort_by(|a, b| a.3.total_cmp(&b.3));
    for (x, y, a, z) in tw {
        let (cx, cy) = (0.5 + x, 0.5 + y);
        let s = rng.range(0.42, 0.52);
        let tm = match kind {
            Twig::Casuarina | Twig::Masquerade => Af::at(cx - 0.0, cy - s * 0.55, rng.range(-0.4, 0.4), s),
            _ => {
                // pointing out from the clump's middle
                let out = if x * x + y * y < 0.004 { rng.range(-PI, PI) } else { x.atan2(y) } + rng.range(-0.5, 0.5);
                let _ = a;
                Af::at(cx - out.sin() * s * 0.25, cy - out.cos() * s * 0.25, out, s)
            }
        };
        branchlet(cv, kind, tm.then(m), rng, 0.25 + 0.75 * z);
    }
}

/** the cell's outline as an 8-sided polygon round everything it covers, counter-clockwise, in cell units (0..1) */
pub fn octagon(col: &[[f32; 4]], w: usize, x0: usize, y0: usize, cw: usize, ch: usize) -> [(f32, f32); 8] {
    let (mut xmin, mut xmax, mut ymin, mut ymax) = (1.0f32, 0.0f32, 1.0f32, 0.0f32);
    let (mut smin, mut smax, mut dmin, mut dmax) = (2.0f32, -2.0f32, 2.0f32, -2.0f32);
    for y in 0..ch {
        for x in 0..cw {
            if col[(y0 + y) * w + x0 + x][3] < 0.25 { continue; }
            for (ox, oy) in [(0.0, 0.0), (1.0, 0.0), (0.0, 1.0), (1.0, 1.0)] {
                let u = (x as f32 + ox) / cw as f32;
                let v = (y as f32 + oy) / ch as f32;
                xmin = xmin.min(u); xmax = xmax.max(u); ymin = ymin.min(v); ymax = ymax.max(v);
                smin = smin.min(u + v); smax = smax.max(u + v); dmin = dmin.min(u - v); dmax = dmax.max(u - v);
            }
        }
    }
    let c = |x: f32, y: f32| (x.clamp(xmin, xmax), y.clamp(ymin, ymax));
    [
        c(dmax + ymin, ymin), c(xmax, xmax - dmax), c(xmax, smax - xmax), c(smax - ymax, ymax),
        c(dmin + ymax, ymax), c(xmin, xmin - dmin), c(xmin, smin - xmin), c(smin - ymin, ymin),
    ]
}

pub fn polygon_area(p: &[(f32, f32)]) -> f32 {
    let mut a = 0.0;
    for i in 0..p.len() { let (x0, y0) = p[i]; let (x1, y1) = p[(i + 1) % p.len()]; a += x0 * y1 - x1 * y0; }
    a.abs() * 0.5
}

/** a species' cells in the atlas: two twigs (256 px) and a clump (512 px), as rectangles in atlas uv (0..1) with
 *  their outlines */
#[derive(Clone, Copy, Debug)]
pub struct Cell { pub u0: f32, pub v0: f32, pub du: f32, pub dv: f32, pub hull: [(f32, f32); 8] }
pub struct SpeciesCells { pub twigs: [Cell; 2], pub clump: Cell }

pub struct Atlas { pub col: Vec<u8>, pub nrm: Vec<u8>, pub cells: Vec<SpeciesCells> }

/** the twig atlas, in 256 px cells, 16 by 8: block i a square of 2 by 2 (two twigs; under them its clump and a cell
 *  kept for its flowers and fruit), eight blocks a row. A block given a painted kind is painted here; one given none
 *  is left for the photo cells tools/veg/treebake.mjs puts in (its cells' places returned all the same) */
pub fn atlas(kinds: &[Option<Twig>]) -> Atlas {
    let (gw, gh) = (ATLAS_W / CELL, ATLAS_H / CELL);
    let per_row = gw / 2;
    let mut col = vec![[0.0f32; 4]; ATLAS_W * ATLAS_H];
    let mut nrm = vec![[0.0f32; 3]; ATLAS_W * ATLAS_H];
    let mut cells = Vec::new();
    let full = [(0.0, 0.0), (0.5, 0.0), (1.0, 0.0), (1.0, 0.5), (1.0, 1.0), (0.5, 1.0), (0.0, 1.0), (0.0, 0.5)];
    let at = |cx: usize, cy: usize| Cell { u0: (cx * CELL) as f32 / ATLAS_W as f32, v0: (cy * CELL) as f32 / ATLAS_H as f32,
        du: CELL as f32 / ATLAS_W as f32, dv: CELL as f32 / ATLAS_H as f32, hull: full };
    for (i, k) in kinds.iter().enumerate() {
        let bx = (i % per_row) * 2;
        let by = (i / per_row) * 2;
        assert!(by + 2 <= gh && bx + 2 <= gw, "atlas full");
        let Some(k) = *k else {
            cells.push(SpeciesCells { twigs: [at(bx, by), at(bx + 1, by)], clump: at(bx, by + 1) });
            continue;
        };
        let mut rng = Rng::new(1000 + i as u64);
        let mut put = |cx: usize, cy: usize, cwc: usize, chc: usize, draw: &mut dyn FnMut(&mut Canvas, &mut Rng)| -> Cell {
            let mut cv = Canvas::new(cwc, chc);
            draw(&mut cv, &mut rng);
            let (c, n, w, h) = cv.resolve();
            let (x0, y0) = (cx * CELL, cy * CELL);
            for y in 0..h { for x in 0..w { col[(y0 + y) * ATLAS_W + x0 + x] = c[y * w + x]; nrm[(y0 + y) * ATLAS_W + x0 + x] = n[y * w + x]; } }
            let hull = octagon(&c, w, 0, 0, w, h);
            let pad = 1.5 / w as f32;
            let hull = hull.map(|(x, y)| ((x + (x - 0.5).signum() * pad).clamp(0.0, 1.0), (y + (y - 0.5).signum() * pad).clamp(0.0, 1.0)));
            Cell { u0: x0 as f32 / ATLAS_W as f32, v0: y0 as f32 / ATLAS_H as f32, du: w as f32 / ATLAS_W as f32, dv: h as f32 / ATLAS_H as f32, hull }
        };
        // a palm: its frond one cell wide and two tall, then the dead frond (the royal palm: its crownshaft) and the nut
        if matches!(k, Twig::Coconut | Twig::RoyalPalm) {
            let royal = k == Twig::RoyalPalm;
            let f = put(bx, by, 1, 2, &mut |cv, r| frond(cv, royal, r));
            let t1 = put(bx + 1, by, 1, 1, &mut |cv, r| if royal { shaft(cv, r) } else { dead_frond(cv, r) });
            let c = put(bx + 1, by + 1, 1, 1, &mut |cv, r| nut(cv, royal, r));
            cells.push(SpeciesCells { twigs: [f, t1], clump: c });
            continue;
        }
        // a twig fills its cell: its frame is the cell (1 wide), foot at the bottom middle
        let t0 = put(bx, by, 1, 1, &mut |cv, r| branchlet(cv, k, Af::at(0.5, 0.0, 0.0, 1.0), r, 1.0));
        let t1 = put(bx + 1, by, 1, 1, &mut |cv, r| branchlet(cv, k, Af::at(0.5, 0.0, 0.0, 1.0), r, 1.0));
        // (under the second twig: the first in flower; the shader swaps a share of a flowering tree's cards onto it)
        let _flower = put(bx + 1, by + 1, 1, 1, &mut |cv, r| flower_twig(cv, k, r));
        let c = put(bx, by + 1, 1, 1, &mut |cv, r| cluster(cv, k, Af::id(), r));
        cells.push(SpeciesCells { twigs: [t0, t1], clump: c });
    }
    // to bytes, the image's top row first (the worker flips it back: v = 0 at the bottom)
    let mut cb = vec![0u8; ATLAS_W * ATLAS_H * 4];
    let mut nb = vec![0u8; ATLAS_W * ATLAS_H * 4];
    let q = |v: f32| (v.clamp(0.0, 1.0) * 255.0).round() as u8;
    for y in 0..ATLAS_H {
        for x in 0..ATLAS_W {
            let i = y * ATLAS_W + x;
            let o = ((ATLAS_H - 1 - y) * ATLAS_W + x) * 4;
            let c = col[i];
            cb[o..o + 4].copy_from_slice(&[q(c[0]), q(c[1]), q(c[2]), q(c[3])]);
            let n = nrm[i];
            nb[o..o + 4].copy_from_slice(&[q(n[0] * 0.5 + 0.5), q(n[1] * 0.5 + 0.5), q(n[2]), 255]);
        }
    }
    Atlas { col: cb, nrm: nb, cells }
}

// ------------------------------------------------------------------------------------------------ bark
pub const BARK: usize = 512;
pub const BARK_KINDS: usize = 12;

/** value noise that tiles with period `p` lattice cells */
fn vnoise(x: f32, y: f32, px: i32, py: i32, s: u32) -> f32 {
    let (ix, iy) = (x.floor() as i32, y.floor() as i32);
    let (fx, fy) = (x - ix as f32, y - iy as f32);
    let (sx, sy) = (fx * fx * (3.0 - 2.0 * fx), fy * fy * (3.0 - 2.0 * fy));
    let h = |i: i32, j: i32| hash2(i.rem_euclid(px), j.rem_euclid(py), s);
    let (a, b, c, d) = (h(ix, iy), h(ix + 1, iy), h(ix, iy + 1), h(ix + 1, iy + 1));
    a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
fn fbm(u: f32, v: f32, fx: i32, fy: i32, oct: u32, s: u32) -> f32 {
    let (mut t, mut amp, mut sum) = (0.0, 0.5, 0.0);
    for o in 0..oct {
        let k = 1 << o;
        t += amp * vnoise(u * (fx * k) as f32, v * (fy * k) as f32, fx * k, fy * k, s + o * 17);
        sum += amp;
        amp *= 0.5;
    }
    t / sum
}
/** distance to the nearest and second nearest feature point of a tiled Worley grid (cells nx by ny) */
fn worley(u: f32, v: f32, nx: i32, ny: i32, s: u32) -> (f32, f32, u32) {
    let (x, y) = (u * nx as f32, v * ny as f32);
    let (ix, iy) = (x.floor() as i32, y.floor() as i32);
    let (mut d1, mut d2, mut id) = (9.0f32, 9.0f32, 0u32);
    for j in -1..=1 {
        for i in -1..=1 {
            let (cx, cy) = (ix + i, iy + j);
            let (wx, wy) = (cx.rem_euclid(nx), cy.rem_euclid(ny));
            let px = cx as f32 + hash2(wx, wy, s);
            let py = cy as f32 + hash2(wx, wy, s + 1);
            let d = ((px - x).powi(2) + (py - y).powi(2)).sqrt();
            if d < d1 { d2 = d1; d1 = d; id = (wx * 977 + wy) as u32; } else if d < d2 { d2 = d; }
        }
    }
    (d1, d2, id)
}

/** five barks, each a 512 px square that tiles: colour (sRGB) and normals; the strip's layers top to bottom */
pub fn barks() -> (Vec<u8>, Vec<u8>) {
    let n = BARK;
    let mut col = vec![0u8; n * n * 4 * BARK_KINDS];
    let mut nrm = vec![0u8; n * n * 4 * BARK_KINDS];
    for k in 0..BARK_KINDS {
        let mut hgt = vec![0.0f32; n * n];
        let mut alb = vec![[0.0f32; 3]; n * n];
        for y in 0..n {
            for x in 0..n {
                let (u, v) = (x as f32 / n as f32, y as f32 / n as f32);
                let fine = fbm(u, v, 64, 64, 3, 91 + k as u32);
                let (h, c): (f32, [f32; 3]) = match k {
                    0 => {
                        // neem: long fissures between scaly ridges, dark grey-brown
                        let r = fbm(u, v, 10, 3, 4, 5);
                        let ridge = 1.0 - (2.0 * r - 1.0).abs();
                        let crack = smoothstep(0.82, 0.97, ridge);
                        let (d1, d2, id) = worley(u, v, 9, 5, 7);
                        let scale_edge = smoothstep(0.0, 0.06, d2 - d1);
                        let h = (1.0 - crack) * (0.6 + 0.4 * scale_edge) * (0.85 + 0.15 * fine);
                        let tone = 0.85 + 0.3 * hash2(id as i32, 1, 3);
                        let base = [0.36 * tone, 0.31 * tone, 0.27 * tone];
                        (h, [base[0] * (0.45 + 0.55 * h), base[1] * (0.45 + 0.55 * h), base[2] * (0.45 + 0.55 * h)])
                    }
                    1 => {
                        // khaya: smooth grey bark coming away in small round flakes, red-brown beneath; the flakes'
                        // edges catch the light, no dark lines between them (it is one skin, not paving)
                        let (d1, d2, id) = worley(u, v, 13, 11, 11);
                        let edge = smoothstep(0.0, 0.05, d2 - d1);
                        let patch = fbm(u, v, 5, 4, 4, 41);
                        let flaked = hash2(id as i32, 2, 5) > 0.62 + 0.25 * (patch - 0.5);
                        let lift = (1.0 - d1 * 1.6).clamp(0.0, 1.0);
                        let h = if flaked { 0.42 + 0.08 * fine } else { 0.55 + 0.12 * lift + 0.08 * fine - 0.08 * (1.0 - edge) };
                        let t = 0.85 + 0.3 * patch;
                        let c = if flaked { [0.52 * t, 0.36 * t, 0.26 * t] } else { [0.5 * t, 0.46 * t, 0.4 * t] };
                        let s = 0.88 + 0.12 * edge;
                        (h, [c[0] * s * (0.9 + 0.2 * fine), c[1] * s * (0.9 + 0.2 * fine), c[2] * s * (0.9 + 0.2 * fine)])
                    }
                    2 => {
                        // flamboyant: smooth pale grey-brown, short dark lenticels across it
                        let base = fbm(u, v, 4, 4, 4, 13);
                        let lx = (u * 40.0 + hash2((v * 90.0) as i32, 0, 3) * 7.0).fract();
                        let ly = (v * 90.0).fract();
                        let len = hash2((u * 40.0 + hash2((v * 90.0) as i32, 0, 3) * 7.0) as i32, (v * 90.0) as i32, 9);
                        let lent = if len > 0.72 { (1.0 - smoothstep(0.0, 0.25, (ly - 0.5).abs())) * (1.0 - smoothstep(0.3, 0.45, (lx - 0.5).abs())) } else { 0.0 };
                        let h = 0.6 + 0.15 * base + 0.05 * fine - 0.25 * lent;
                        let t = 0.88 + 0.2 * base;
                        (h, [0.58 * t * (1.0 - 0.45 * lent), 0.54 * t * (1.0 - 0.45 * lent), 0.48 * t * (1.0 - 0.45 * lent)])
                    }
                    3 => {
                        // mango: dark, cut into small thick blocks by deep cracks
                        let (d1, d2, id) = worley(u, v, 14, 9, 17);
                        let crack = 1.0 - smoothstep(0.0, 0.09, d2 - d1);
                        let r = fbm(u, v, 12, 4, 3, 19);
                        let vc = smoothstep(0.86, 0.96, 1.0 - (2.0 * r - 1.0).abs());
                        let c2 = crack.max(vc);
                        let h = (1.0 - c2) * (0.7 + 0.3 * fine);
                        let t = 0.8 + 0.4 * hash2(id as i32, 3, 3);
                        (h, [0.3 * t * (0.4 + 0.6 * h), 0.27 * t * (0.4 + 0.6 * h), 0.24 * t * (0.4 + 0.6 * h)])
                    }
                    5 => {
                        // Indian almond: grey-brown, shallow fissures close together, flaking thinly
                        let r = fbm(u, v, 16, 4, 4, 31);
                        let ridge = 1.0 - (2.0 * r - 1.0).abs();
                        let crack = smoothstep(0.86, 0.97, ridge);
                        let flake = fbm(u, v, 8, 8, 3, 37);
                        let h = (1.0 - 0.8 * crack) * (0.75 + 0.25 * flake) * (0.9 + 0.1 * fine);
                        let t = 0.85 + 0.3 * flake;
                        (h, [0.42 * t * (0.5 + 0.5 * h), 0.37 * t * (0.5 + 0.5 * h), 0.31 * t * (0.5 + 0.5 * h)])
                    }
                    6 => {
                        // ceiba: smooth grey-green, a few dark thorn scars, faint rings round it
                        let base = fbm(u, v, 3, 5, 4, 43);
                        let (d1, _, id) = worley(u, v, 6, 8, 47);
                        let scar = if hash2(id as i32, 4, 1) > 0.7 { 1.0 - smoothstep(0.03, 0.07, d1) } else { 0.0 };
                        let ring = 0.5 + 0.5 * (v * TAU * 9.0 + 3.0 * base).sin();
                        let h = 0.62 + 0.08 * base + 0.04 * ring + 0.04 * fine + 0.25 * scar;
                        let t = 0.88 + 0.2 * base;
                        (h, [0.5 * t * (1.0 - 0.5 * scar), 0.52 * t * (1.0 - 0.5 * scar), 0.46 * t * (1.0 - 0.5 * scar)])
                    }
                    7 => {
                        // rain tree: dark, rough, deep furrows round long corky plates
                        let r = fbm(u, v, 7, 2, 4, 53);
                        let ridge = 1.0 - (2.0 * r - 1.0).abs();
                        let crack = smoothstep(0.7, 0.95, ridge);
                        let (d1, d2, id) = worley(u, v, 8, 3, 59);
                        let plate = smoothstep(0.0, 0.1, d2 - d1);
                        let h = (1.0 - crack) * (0.55 + 0.35 * plate) * (0.85 + 0.15 * fine);
                        let t = 0.8 + 0.4 * hash2(id as i32, 5, 2);
                        (h, [0.3 * t * (0.4 + 0.6 * h), 0.25 * t * (0.4 + 0.6 * h), 0.21 * t * (0.4 + 0.6 * h)])
                    }
                    8 => {
                        // orange: thin smooth grey-brown bark, fine lines along it
                        let base = fbm(u, v, 4, 4, 3, 61);
                        let line = fbm(u, v, 48, 2, 2, 67);
                        let h = 0.62 + 0.1 * base + 0.1 * line + 0.05 * fine;
                        let t = 0.85 + 0.25 * base;
                        (h, [0.42 * t, 0.39 * t, 0.33 * t])
                    }
                    9 => {
                        // masquerade: smooth dark grey, little rings and pale lenticels
                        let base = fbm(u, v, 4, 6, 4, 71);
                        let ring = smoothstep(0.92, 0.98, (v * 34.0 + base * 2.0).fract());
                        let len = fbm(u, v, 30, 60, 2, 73);
                        let lent = smoothstep(0.72, 0.8, len);
                        let h = 0.6 + 0.1 * base - 0.12 * ring + 0.08 * lent + 0.04 * fine;
                        let t = 0.82 + 0.25 * base;
                        (h, [0.34 * t * (1.0 + 0.4 * lent), 0.33 * t * (1.0 + 0.4 * lent), 0.31 * t * (1.0 + 0.35 * lent)])
                    }
                    10 => {
                        // coconut palm: grey-brown, ringed by the scars of fallen fronds (unevenly spaced, a little
                        // tilted), fine splits up the stem between them
                        let wob = fbm(u, v, 3, 7, 3, 81);
                        let rv = v * 16.0 + 0.9 * wob + 0.25 * (u * TAU).sin();
                        let f = rv.fract();
                        let scar = 1.0 - smoothstep(0.0, 0.07, f.min(1.0 - f) - 0.02);
                        let split = smoothstep(0.7, 0.9, fbm(u, v, 40, 4, 3, 83));
                        let band = fbm(u, v, 2, 16, 3, 87);
                        let h = 0.62 - 0.3 * scar - 0.1 * split + 0.06 * fine + 0.06 * (f - 0.5);
                        let t = 0.82 + 0.3 * band;
                        let dk = 1.0 - 0.35 * scar - 0.15 * split;
                        (h, [0.54 * t * dk, 0.46 * t * dk, 0.36 * t * dk])
                    }
                    11 => {
                        // royal palm: smooth pale grey, faint close rings, soft grey-brown blotches and fine streaks
                        let wob = fbm(u, v, 3, 7, 3, 91);
                        let f = (v * 28.0 + 0.5 * wob).fract();
                        let ring = 1.0 - smoothstep(0.0, 0.05, f.min(1.0 - f) - 0.01);
                        let blot = fbm(u, v, 4, 6, 4, 93);
                        let streak = fbm(u, v, 48, 3, 2, 97);
                        let h = 0.62 - 0.1 * ring + 0.05 * streak + 0.03 * fine;
                        let t = 0.86 + 0.18 * blot;
                        let w = 1.0 - 0.18 * smoothstep(0.55, 0.8, blot) - 0.12 * ring;
                        (h, [0.66 * t * w, 0.64 * t * w, 0.58 * t * w])
                    }
                    _ => {
                        // casuarina: fibrous strips peeling up the trunk
                        let s = fbm(u, v, 40, 2, 4, 23);
                        let strip = fbm(u, v, 16, 3, 3, 29);
                        let peel = smoothstep(0.55, 0.62, strip);
                        let h = 0.4 + 0.45 * s + 0.15 * peel;
                        let t = 0.75 + 0.5 * s;
                        (h, [0.42 * t * (0.85 + 0.25 * peel), 0.36 * t, 0.31 * t * (0.9 - 0.1 * peel)])
                    }
                };
                hgt[y * n + x] = h;
                // (painted bright for the eye; bark's albedo is 0.05 to 0.2: scaled into that)
                let k = [0.26, 0.3, 0.34, 0.26, 0.3, 0.3, 0.32, 0.26, 0.3, 0.28, 0.34, 0.52][k];
                // (and a little warm: a neutral grey reads blue under the open sky)
                alb[y * n + x] = [c[0] * k * 1.08, c[1] * k, c[2] * k * 0.9];
            }
        }
        let depth = [2.6, 1.4, 0.9, 3.0, 2.2, 1.8, 0.8, 3.2, 0.7, 0.8, 2.0, 0.6][k];
        for y in 0..n {
            for x in 0..n {
                let h = |i: i32, j: i32| hgt[(j.rem_euclid(n as i32) as usize) * n + i.rem_euclid(n as i32) as usize];
                let (xi, yi) = (x as i32, y as i32);
                let dx = (h(xi + 1, yi) - h(xi - 1, yi)) * depth;
                let dy = (h(xi, yi + 1) - h(xi, yi - 1)) * depth;
                let (nx, ny, nz) = (-dx, dy, 1.0f32);
                let l = (nx * nx + ny * ny + nz * nz).sqrt();
                let o = (k * n * n + y * n + x) * 4;
                let c = alb[y * n + x];
                let srgb = |v: f32| (v.clamp(0.0, 1.0).powf(1.0 / 2.2) * 255.0).round() as u8;
                col[o..o + 4].copy_from_slice(&[srgb(c[0]), srgb(c[1]), srgb(c[2]), 255]);
                let q = |v: f32| ((v * 0.5 + 0.5).clamp(0.0, 1.0) * 255.0).round() as u8;
                nrm[o..o + 4].copy_from_slice(&[q(nx / l), q(ny / l), q(nz / l), 255]);
            }
        }
    }
    (col, nrm)
}
