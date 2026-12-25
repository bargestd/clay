//! The fuel stations as solids for the game's collision: the canopy, the columns, the pump islands with what stands on
//! them, the price totem and the entry and exit signs, of the sizes and in the places their kit draws them
//! (src/gen/fuel/kit.ts; its small dressing left out: bands, logos, screens, nozzles, bows of a few centimetres). A row a
//! station (src/gen/solids.ts stationRows says what each number is), each part on the ground the kit stands it on.
use crate::solids::Faces;

/// an island's width (m), and a pipe's or a hoop's half width
const WIDE: f64 = 1.25;
const PIPE: f64 = 0.04;
/// steps the curved parts are laid in: a cover's or a portal's leg
const BOWS: usize = 6;
const LEG: usize = 4;

/// a frame on the plan: u along the bearing `h` (degrees from north), v to its right
#[derive(Clone, Copy)]
struct Frame { o: [f64; 2], u: [f64; 2], v: [f64; 2] }
impl Frame {
    fn new(x: f64, y: f64, h: f64) -> Frame {
        let (s, c) = h.to_radians().sin_cos();
        Frame { o: [x, y], u: [s, c], v: [c, -s] }
    }
    fn at(&self, u: f64, v: f64) -> [f64; 2] { [self.o[0] + self.u[0] * u + self.v[0] * v, self.o[1] + self.u[1] * u + self.v[1] * v] }
    fn p(&self, u: f64, v: f64, z: f64) -> [f64; 3] { let q = self.at(u, v); [q[0], q[1], z] }
}

/// a face turned to look along `out` (frame u, v, up)
fn face(to: &mut Faces, f: &Frame, c: &[[f64; 3]], out: [f64; 3]) {
    let e = |i: usize, k: usize| c[i][k] - c[0][k];
    // (the frame's u, v, up are a left-handed set: u east of north, v to its right)
    let n = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)];
    let turned = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0.0;
    let mut w = [[0.0; 3]; 8];
    let k = c.len();
    for (i, p) in c.iter().enumerate() { w[if turned { k - 1 - i } else { i }] = f.p(p[0], p[1], p[2]); }
    to.face(&w[..k]);
}

/// a box in a frame, all its sides
fn block(to: &mut Faces, f: &Frame, u: [f64; 2], v: [f64; 2], z: [f64; 2]) {
    let c = |i: usize, j: usize, k: usize| [u[i], v[j], z[k]];
    for s in 0..2 {
        let d = [-1.0, 1.0][s];
        face(to, f, &[c(s, 0, 0), c(s, 1, 0), c(s, 1, 1), c(s, 0, 1)], [d, 0.0, 0.0]);
        face(to, f, &[c(0, s, 0), c(1, s, 0), c(1, s, 1), c(0, s, 1)], [0.0, d, 0.0]);
        face(to, f, &[c(0, 0, s), c(1, 0, s), c(1, 1, s), c(0, 1, s)], [0.0, 0.0, d]);
    }
}

/// a square bar between two points of a frame
fn bar(to: &mut Faces, f: &Frame, a: [f64; 3], b: [f64; 3], r: f64) {
    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    let cross = |p: [f64; 3], q: [f64; 3]| [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let unit = |p: [f64; 3]| { let l = (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt(); [p[0] / l, p[1] / l, p[2] / l] };
    let n = unit(cross(d, if d[2].abs() > 0.9 * (d[0].abs() + d[1].abs() + d[2].abs()) { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] }));
    let m = unit(cross(d, n));
    let at = |p: [f64; 3], s: f64, t: f64| [0, 1, 2].map(|k| p[k] + r * (s * n[k] + t * m[k]));
    for (s, t, out) in [((1.0, 1.0), (1.0, -1.0), n), ((-1.0, 1.0), (-1.0, -1.0), n.map(|x| -x)), ((1.0, 1.0), (-1.0, 1.0), m), ((1.0, -1.0), (-1.0, -1.0), m.map(|x| -x))] {
        face(to, f, &[at(a, s.0, s.1), at(b, s.0, s.1), at(b, t.0, t.1), at(a, t.0, t.1)], out);
    }
}

/// a round column of eight sides
fn column(to: &mut Faces, f: &Frame, r: f64, z: [f64; 2]) {
    for k in 0..8 {
        let a = |j: f64| (j * std::f64::consts::FRAC_PI_4).sin_cos();
        let ((s0, c0), (s1, c1), (sm, cm)) = (a(k as f64 - 0.5), a(k as f64 + 0.5), a(k as f64));
        face(to, f, &[[r * c0, r * s0, z[0]], [r * c1, r * s1, z[0]], [r * c1, r * s1, z[1]], [r * c0, r * s0, z[1]]], [cm, sm, 0.0]);
    }
}

/// numbers read in order
struct Row<'a>(&'a [f64], usize);
impl Row<'_> {
    fn n(&mut self) -> f64 { let v = self.0.get(self.1).copied().unwrap_or(0.0); self.1 += 1; v }
    fn some<const N: usize>(&mut self) -> [f64; N] { std::array::from_fn(|_| self.n()) }
    fn done(&self) -> bool { self.1 >= self.0.len() }
}

/// GOIL's cover: a flat fascia along each long side, over each end a band following the curve, a barrel roof, a flat soffit
fn cover(to: &mut Faces, f: &Frame, l: f64, d: f64, y: f64, deep: f64, rise: f64) {
    let (hu, hv) = (l / 2.0, d / 2.0);
    let at = |m: usize| { let v = -hv + d * m as f64 / BOWS as f64; (v, y + rise * (1.0 - (v / hv) * (v / hv))) };
    for s in [-1.0, 1.0] {
        face(to, f, &[[-hu, s * hv, y], [hu, s * hv, y], [hu, s * hv, y + deep], [-hu, s * hv, y + deep]], [0.0, s, 0.0]);
        for m in 0..BOWS {
            let ((va, ya), (vb, yb)) = (at(m), at(m + 1));
            face(to, f, &[[s * hu, va, y], [s * hu, vb, y], [s * hu, vb, yb + deep], [s * hu, va, ya + deep]], [s, 0.0, 0.0]);
        }
    }
    for m in 0..BOWS {
        let ((va, ya), (vb, yb)) = (at(m), at(m + 1));
        face(to, f, &[[-hu, va, ya + deep], [hu, va, ya + deep], [hu, vb, yb + deep], [-hu, vb, yb + deep]], [0.0, 0.0, 1.0]);
    }
    face(to, f, &[[-hu, -hv, y + 0.02], [hu, -hv, y + 0.02], [hu, hv, y + 0.02], [-hu, hv, y + 0.02]], [0.0, 0.0, -1.0]);
}

/// GOIL's portal frame over an island (kit.ts portal): a flat top and two plate legs curving out and down
fn portal(to: &mut Faces, f: &Frame, li: f64, h: f64, w: f64, y: f64) {
    let (vo, t) = (li / 2.0 - 0.15, 0.16);
    let vt = 0.5 * vo;
    let vi = (vo - 0.62).max(vt * 0.5 + 0.3);
    let vti = (vt - 0.42).min(vi - 0.2);
    let bez = |p: [[f64; 2]; 4], s: f64| {
        let r = 1.0 - s;
        let c = [r * r * r, 3.0 * s * r * r, 3.0 * s * s * r, s * s * s];
        [0, 1].map(|k| (0..4).map(|i| c[i] * p[i][k]).sum::<f64>())
    };
    let (mut outer, mut inner) = (vec![[0.0, h]], vec![[0.0, h - t]]);
    for k in 0..=LEG {
        let s = k as f64 / LEG as f64;
        outer.push(bez([[vt, h], [vt + 0.53 * (vo - vt), h], [vo - 0.05, 0.57 * h], [vo, 0.0]], s));
        inner.push(bez([[vti, h - t], [vti + 0.5 * (vi - vti), h - t], [vi - 0.03, 0.53 * (h - t)], [vi, 0.0]], s));
    }
    let hw = w / 2.0;
    for e in [-1.0, 1.0] {
        for k in 0..outer.len() - 1 {
            let (oa, ob, ia, ib) = (outer[k], outer[k + 1], inner[k], inner[k + 1]);
            for s in [-1.0, 1.0] { face(to, f, &[[e * oa[0], s * hw, y + oa[1]], [e * ob[0], s * hw, y + ob[1]], [e * ib[0], s * hw, y + ib[1]], [e * ia[0], s * hw, y + ia[1]]], [0.0, s, 0.0]); }
            for (a, b, out) in [(oa, ob, 1.0), (ia, ib, -1.0)] {
                // (the edge's normal, away from the plate)
                let n = [-(b[1] - a[1]) * out, (b[0] - a[0]) * out];
                face(to, f, &[[e * a[0], -hw, y + a[1]], [e * b[0], -hw, y + b[1]], [e * b[0], hw, y + b[1]], [e * a[0], hw, y + a[1]]], [e * n[0], 0.0, n[1]]);
            }
        }
    }
}

/// x at height y along a line of points whose heights run one way; past its ends, the nearer end's (kit.ts xAt)
fn x_at(p: &[[f64; 2]], y: f64) -> f64 {
    for w in p.windows(2) {
        if (y - w[0][1]) * (y - w[1][1]) <= 0.0 { return if w[0][1] == w[1][1] { w[0][0] } else { w[0][0] + (w[1][0] - w[0][0]) * (y - w[0][1]) / (w[1][1] - w[0][1]) }; }
    }
    let (a, b) = (p[0], p[p.len() - 1]);
    if (y - a[1]).abs() < (y - b[1]).abs() { a[0] } else { b[0] }
}

/// a sign shaped as a blade (kit.ts blade), its bow of a few centimetres left out: the panel in rows on its foot
fn blade(to: &mut Faces, r: &mut Row, height: &dyn Fn(f64, f64) -> f64) {
    let [x, y, h, w, tall, d, foot] = r.some::<7>();
    let mut line = || -> Vec<[f64; 2]> { let n = r.n().clamp(0.0, 64.0) as usize; (0..n).map(|_| r.some::<2>()).collect() };
    let (left, top, right) = (line(), line(), line());
    if left.is_empty() || top.is_empty() || right.is_empty() { return; }
    let (f, g, hd) = (Frame::new(x, y, h), height(x, y), d / 2.0);
    let u = |x: f64| w / 2.0 - x * w;
    let yc = right[0][1];
    let rows: Vec<f64> = (0..=4).map(|j| yc * j as f64 / 4.0).chain((1..=3).map(|j| yc + (1.0 - yc) * j as f64 / 3.0)).collect();
    let ends = |t: f64| (u(x_at(&left, t)), u(if t <= yc + 1e-9 { x_at(&right, t) } else { x_at(&top, t) }), g + foot + t * tall);
    for p in rows.windows(2) {
        let ((la, ra, za), (lb, rb, zb)) = (ends(p[0]), ends(p[1]));
        for s in [-1.0, 1.0] { face(to, &f, &[[la, s * hd, za], [ra, s * hd, za], [rb, s * hd, zb], [lb, s * hd, zb]], [0.0, s, 0.0]); }
        face(to, &f, &[[la, -hd, za], [lb, -hd, zb], [lb, hd, zb], [la, hd, za]], [1.0, 0.0, 0.0]);
        face(to, &f, &[[ra, -hd, za], [rb, -hd, zb], [rb, hd, zb], [ra, hd, za]], [-1.0, 0.0, if p[0] >= yc { 1.0 } else { 0.0 }]);
    }
    let ends = [u(right[right.len() - 1][0] - 0.02), u(left[0][0] + 0.02)];
    block(to, &f, ends, [-hd - 0.04, hd + 0.04], [g - 0.25, g + foot]);
}

/// every station of the rows
pub fn lay(rows: &[f64], height: &dyn Fn(f64, f64) -> f64, to: &mut Faces) {
    let mut r = Row(rows, 0);
    while !r.done() {
        let [x, y, h, l, d, soffit] = r.some::<6>();
        let [across, per, fascia, rise] = r.some::<4>();
        let [col, round, turned, len, base, chamfer] = r.some::<6>();
        let [frame_h, frame_w, one, cabinet, guards, hoops] = r.some::<6>();
        let (f, top) = (Frame::new(x, y, h), height(x, y) + soffit);
        if l > 0.0 && d > 0.0 {
            if rise > 0.0 { cover(to, &f, l, d, top, fascia, rise); } else { block(to, &f, [-l / 2.0, l / 2.0], [-d / 2.0, d / 2.0], [top, top + fascia]); }
            for i in 0..across as usize * per as usize {
                let (row, k) = ((i / per as usize) as f64, (i % per as usize) as f64);
                let c = f.at(-l / 2.0 + l * (k + 0.5) / per, -d / 2.0 + d * (row + 0.5) / across);
                let fi = Frame::new(c[0], c[1], h + if turned != 0.0 { 90.0 } else { 0.0 });
                let room = if turned != 0.0 { d / across } else { l / per };
                let li = if len > 0.0 { len.min(room - 2.4).max(3.2) } else { (room - 2.6).min(7.5).max(3.2) };
                let gk = height(c[0], c[1]);
                let yt = gk + base;
                // the island (its corners cut as drawn), its column up to the soffit
                let (p, q) = (li / 2.0, WIDE / 2.0);
                if chamfer > 0.0 {
                    let o = [[-p, -q + chamfer], [-p + chamfer, -q], [p - chamfer, -q], [p, -q + chamfer], [p, q - chamfer], [p - chamfer, q], [-p + chamfer, q], [-p, q - chamfer]];
                    for k in 0..8 {
                        let (a, b) = (o[k], o[(k + 1) % 8]);
                        face(to, &fi, &[[a[0], a[1], gk - 0.3], [b[0], b[1], gk - 0.3], [b[0], b[1], yt], [a[0], a[1], yt]], [b[1] - a[1], a[0] - b[0], 0.0]);
                    }
                    face(to, &fi, &o.map(|a| [a[0], a[1], yt]), [0.0, 0.0, 1.0]);
                } else {
                    block(to, &fi, [-p, p], [-q, q], [gk - 0.3, yt]);
                }
                let c = col / 2.0;
                if round != 0.0 { column(to, &fi, c, [yt, top]); } else { block(to, &fi, [-c, c], [-c, c], [yt, top]); }
                if frame_h > 0.0 { portal(to, &fi, li - 2.0 * chamfer + 0.2, frame_h.min(top - yt - 1.2), frame_w, yt); }
                if one != 0.0 {
                    let u = c + 0.6;
                    block(to, &fi, [u - 0.48, u + 0.48], [-0.27, 0.27], [yt, yt + 2.0]);
                } else {
                    for e in [-1.0, 1.0] { let u = e * (p - 0.9).min(1.9); block(to, &fi, [u - 0.47, u + 0.47], [-0.27, 0.27], [yt, yt + 1.95]); }
                }
                if cabinet != 0.0 { block(to, &fi, [-c - 0.62, -c - 0.15], [-0.22, 0.22], [yt, yt + 1.2]); }
                for e in [-1.0, 1.0] {
                    if guards != 0.0 {
                        let (u0, u1, v, z) = (e * (p - 0.7), e * (p + 0.25), q + 0.12, gk + 0.95);
                        for s in [-1.0, 1.0] { bar(to, &fi, [u0, s * v, gk - 0.1], [u1, s * v, z], PIPE); }
                        bar(to, &fi, [u1, -v, z], [u1, v, z], PIPE);
                    }
                    if hoops != 0.0 {
                        let (u, v) = (e * (p + 0.35), q - 0.05);
                        for s in [-1.0, 1.0] { bar(to, &fi, [u, s * v, gk - 0.1], [u, s * v, gk + 0.9], 0.05); }
                        bar(to, &fi, [u, -v, gk + 0.85], [u, v, gk + 0.85], 0.05);
                    }
                }
            }
        }
        // the totem: 0 none, 1 a slab on a plinth, 2 a panel on posts (its own blade comes with the signs)
        let kind = r.n();
        if kind > 0.0 {
            let [x, y, h, w, d, tall, posts, panels, edge] = r.some::<9>();
            let (f, g) = (Frame::new(x, y, h), height(x, y));
            let up = g + tall;
            let from = if kind == 1.0 { g - 0.2 } else { up - panels - 0.15 };
            block(to, &f, [-w / 2.0, w / 2.0 + edge], [-d / 2.0, d / 2.0], [from, up]);
            if kind == 1.0 { block(to, &f, [-w / 2.0 - 0.25, w / 2.0 + 0.25], [-d / 2.0 - 0.25, d / 2.0 + 0.25], [g - 0.2, g + 0.3]); } else {
                let at = w / 2.0 - 0.11;
                let us = match posts as i32 { 2 => [-at + 0.05, at - 0.05], 1 => [at - 0.1; 2], _ => [0.0; 2] };
                for &u in &us[..if posts == 2.0 { 2 } else { 1 }] { block(to, &f, [u - 0.11, u + 0.11], [-0.11, 0.11], [g - 0.1, from + 0.05]); }
            }
        }
        for _ in 0..r.n() as usize { blade(to, &mut r, height); }
    }
}
