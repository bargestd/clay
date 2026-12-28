//! The towers, each made from a short description after the ones that stand in Accra (docs/research/power-grid): square
//! lattice bodies of steel angles on four concrete stubs, braced crosswise with the small struts a big panel has, arms of
//! four chords to a tip. A tower grows by its foot, 3 m at a time, its legs going on down at their own slope, as real
//! ones are ordered; nothing is stretched.
use crate::mesh::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Shape { Three, Triangle, Delta, Multi, CableEnd, Column, Beam, Terminal, Low }
impl Shape {
    pub fn of(k: u32) -> Shape { [Shape::Three, Shape::Triangle, Shape::Delta, Shape::Multi, Shape::CableEnd, Shape::Column, Shape::Beam, Shape::Terminal, Shape::Low][(k as usize).min(8)] }
    /// its height over the ground with no extension (m), to its peak
    pub fn height(self) -> f32 { match self { Shape::Three => 38.0, Shape::Triangle => 35.0, Shape::Delta => 36.0, Shape::Multi | Shape::CableEnd => 45.0, Shape::Column => 18.0, Shape::Beam => 1.0, Shape::Terminal => 19.0, Shape::Low => 22.5 } }
}
/// one step of a foot's extension (m), the least and the most
pub const EXT: f32 = 3.0;
pub const EXT_RANGE: (i32, i32) = (-2, 6);

type Quad = [P; 4];
/// the four corners of a level piece at height y, half as wide as given, about x = cx
fn at(y: f32, hx: f32, hz: f32, cx: f32) -> Quad { [[cx + hx, y, hz], [cx + hx, y, -hz], [cx - hx, y, -hz], [cx - hx, y, hz]] }
fn qmix(a: &Quad, b: &Quad, t: f32) -> Quad { [0, 1, 2, 3].map(|k| mix(a[k], b[k], t)) }
fn mid(q: &Quad) -> P { mul(add(add(q[0], q[1]), add(q[2], q[3])), 0.25) }

#[derive(Clone, Copy, PartialEq)]
enum Lace { Cross, Zig }

impl Model {
    /// a lattice box from one square to another: legs, and each face braced a panel at a time. `cuts` where the panels part
    /// (0 to 1, both ends in), `leg` and `brace` the angles' widths; a wide panel has its small struts
    fn lattice(&mut self, a: &Quad, b: &Quad, cuts: &[f32], leg: f32, brace: f32, lace: Lace) {
        let first = self.mstrips.len();
        let c = mid(a);
        for k in 0..4 {
            let (n, p) = ((k + 1) % 4, (k + 3) % 4);
            self.angle(a[k], b[k], sub(a[n], a[k]), sub(a[p], a[k]), leg, leg * 0.1);
        }
        let legs = self.mstrips.len();
        for (i, w) in cuts.windows(2).enumerate() {
            let (q0, q1) = (qmix(a, b, w[0]), qmix(a, b, w[1]));
            for k in 0..4 {
                let j = (k + 1) % 4;
                let (a0, b0, a1, b1) = (q0[k], q0[j], q1[k], q1[j]);
                let wide = len(sub(b0, a0)).max(len(sub(b1, a1)));
                if wide < 0.12 { continue; }
                let up = norm(sub(a1, a0));
                let out = norm(cross(sub(b0, a0), up));
                let out = if dot(out, sub(mix(a0, b0, 0.5), c)) < 0.0 { mul(out, -1.0) } else { out };
                let inn = mul(out, -1.0);
                // (the second of a cross lies behind the first, on the leg's inner side)
                let back = |p: P| add(p, mul(inn, leg * 0.12 + brace * 0.12));
                if lace == Lace::Cross {
                    self.angle(a0, b1, up, inn, brace, brace * 0.1);
                    self.angle(back(b0), back(a1), up, inn, brace, brace * 0.1);
                } else if i % 2 == 0 { self.angle(a0, b1, up, inn, brace, brace * 0.1); } else { self.angle(b0, a1, up, inn, brace, brace * 0.1); }
                if i + 2 < cuts.len() || lace == Lace::Cross { self.angle(a1, b1, mul(up, -1.0), inn, brace, brace * 0.1); }
                let tall = len(sub(a1, a0));
                if lace == Lace::Cross && wide > 2.4 && tall > 2.2 {
                    // where the two cross, then a strut from the leg to the middle of each half and up to the leg's own middle
                    let (wa, wb) = (len(sub(b0, a0)), len(sub(b1, a1)));
                    let t = wa / (wa + wb);
                    let x = mix(a0, b1, t);
                    let s = brace * 0.72;
                    for (l0, l1) in [(a0, a1), (b0, b1)] {
                        let half = mix(l0, l1, t);
                        for (end, f) in [(l0, 0.5 * t), (l1, 1.0 - 0.5 * (1.0 - t))] {
                            let m = mix(end, x, 0.5);
                            self.angle(mix(l0, l1, f), m, up, inn, s, s * 0.1);
                            self.angle(half, m, up, inn, s, s * 0.1);
                        }
                    }
                }
            }
        }
        // the plates the braces are bolted to, on each leg at each part (near only)
        for w in &cuts[1..cuts.len() - 1] {
            let q = qmix(a, b, *w);
            for k in 0..4 {
                for j in [(k + 1) % 4, (k + 3) % 4] {
                    let (u, up) = (norm(sub(q[j], q[k])), norm(sub(b[k], a[k])));
                    let n = norm(cross(u, up));
                    let n = if dot(n, sub(q[k], mid(&q))) < 0.0 { mul(n, -1.0) } else { n };
                    let (g, h) = ((brace * 3.4).min(0.34), (brace * 3.0).min(0.3));
                    self.near.bx(add(q[k], add(mul(u, g * 0.62), mul(n, -leg * 0.16))), mul(u, g * 0.5), mul(up, h), mul(n, 0.005), mat::STEEL, F_STEEL);
                }
            }
        }
        // far: the legs as they are, and between them how much of the face its braces cover
        let area = |s: &Strip| { let d = sub(s.b, s.a); 1.7 * s.r * (d[1] * d[1] + 0.5 * (d[0] * d[0] + d[2] * d[2])).sqrt() };
        let (ca, cb) = (mid(a), mid(b));
        let half = |q: &Quad| { let c = mid(q); (0..4).map(|k| len(sub(q[k], c))).sum::<f32>() / 4.0 * 0.86 };
        let (ra, rb) = (half(a), half(b));
        let face = (ra + rb) * len(sub(cb, ca)).max(0.01);
        let open: f32 = self.mstrips[legs..].iter().map(area).sum::<f32>() / face;
        if ra.max(rb) > 0.75 {
            for s in first..legs { let s = self.mstrips[s]; self.far.push(Fat { a: s.a, b: s.b, ra: s.r, rb: s.r, dens: 0.95, mat: mat::STEEL }); }
            self.far.push(Fat { a: ca, b: cb, ra, rb, dens: 1.0 - (-open).exp(), mat: mat::STEEL });
        } else {
            let legs: f32 = self.mstrips[first..legs].iter().map(area).sum::<f32>() / face;
            self.far.push(Fat { a: ca, b: cb, ra: ra.max(0.06), rb: rb.max(0.06), dens: 1.0 - (-open - legs).exp(), mat: mat::STEEL });
        }
    }
    /// an arm: from the body's face (its foot there at y0, its root at y1, half as deep as hz) to a tip
    fn arm(&mut self, face: f32, y0: f32, y1: f32, hz: f32, tip: P, end: f32, leg: f32) {
        let a = [[face, y0, hz], [face, y0, -hz], [face, y1, -hz], [face, y1, hz]];
        let b = [[tip[0], tip[1], end], [tip[0], tip[1], -end], [tip[0], tip[1] + 0.14, -end], [tip[0], tip[1] + 0.14, end]];
        let n = ((tip[0] - face).abs() / 1.15).round().max(2.0) as usize;
        let cuts: Vec<f32> = (0..=n).map(|k| k as f32 / n as f32).collect();
        self.lattice(&a, &b, &cuts, leg, leg * 0.62, Lace::Zig);
        // the tip's plate, which the string's shackle hangs from
        self.near.bx([tip[0], tip[1] - 0.05, tip[2]], [0.09, 0.0, 0.0], [0.0, 0.16, 0.0], [0.0, 0.0, 0.008], mat::STEEL, F_STEEL);
    }
    /// where the panels part on a body from y0 to y1, each about as tall as `k` times its width there
    fn panels(y0: f32, y1: f32, w: impl Fn(f32) -> f32, k: f32) -> Vec<f32> {
        let mut y = y0;
        let mut c = vec![0.0];
        while y < y1 - 0.01 { y += (w(y) * k).max(1.1); c.push(y - y0); }
        let e = *c.last().unwrap();
        // (one left over that is only a sliver goes into the rest)
        if c.len() > 2 && (y1 - y0) - c[c.len() - 2] < 0.35 * (e - c[c.len() - 2]) { c.pop(); }
        let e = *c.last().unwrap();
        c.iter().map(|x| x / e).collect()
    }
    /// the lower body: from the ground, an open portal under its first belt (a man walks through), then crossed panels up to
    /// the waist; feet, what keeps climbers off, the number and danger plates, the step bolts up one leg
    fn body(&mut self, foot: f32, waist: f32, wy: f32, ext: f32, leg: f32, brace: f32) {
        let slope = (foot - waist) / wy;
        let h = |y: f32| waist + (wy - y) * slope;
        let g = -ext;                                       // (the ground, in the tower's own heights)
        let y1 = g + h(g) * 1.35;
        let (a, b) = (at(0.0, h(g), h(g), 0.0), at(y1 - g, h(y1), h(y1), 0.0));
        // the portal
        let first = self.mstrips.len();
        for k in 0..4 {
            let (n, p) = ((k + 1) % 4, (k + 3) % 4);
            self.angle([a[k][0] * 1.0, 0.25, a[k][2]], b[k], sub(a[n], a[k]), sub(a[p], a[k]), leg, leg * 0.1);
            let (a0, b0, a1, b1) = (a[k], a[n], b[k], b[n]);
            let top = mix(a1, b1, 0.5);
            let up = norm(sub(a1, a0));
            let inn = norm(sub([0.0, 0.0, 0.0], [top[0], 0.0, top[2]]));
            self.angle(a1, b1, mul(up, -1.0), inn, brace, brace * 0.1);
            for (l0, l1) in [(a0, a1), (b0, b1)] {
                let low = mix(l0, l1, 0.07);
                self.angle(low, top, up, inn, brace, brace * 0.1);
                let s = brace * 0.7;
                for (f, g) in [(0.36, 0.36), (0.68, 0.68), (0.68, 0.36), (1.0, 0.68)] { self.angle(mix(l0, l1, f), mix(low, top, g), up, inn, s, s * 0.1); }
            }
        }
        let legs: Vec<Strip> = (0..4).map(|k| self.mstrips[first + k * ((self.mstrips.len() - first) / 4)]).collect();
        for s in legs { self.far.push(Fat { a: s.a, b: s.b, ra: s.r, rb: s.r, dens: 0.95, mat: mat::STEEL }); }
        self.far.push(Fat { a: [0.0, 0.0, 0.0], b: [0.0, y1 - g, 0.0], ra: h(g), rb: h(y1), dens: 0.13, mat: mat::STEEL });
        // the rest up to the waist
        let c = Model::panels(y1, wy, |y| 2.0 * h(y), 0.92);
        self.lattice(&b, &at(wy - g, waist, waist, 0.0), &c, leg, brace, Lace::Cross);
        // the feet: a stub of concrete round each leg, down into a slope
        for p in a {
            for m in [&mut self.near, &mut self.mid] { m.stub(p[0], p[2], -2.4, 0.38, 0.42, 0.27, mat::CONCRETE); }
            self.solids.push(([p[0] - 0.04 * p[0].signum(), 1.0, p[2] - 0.04 * p[2].signum()], [0.3, 1.0, 0.3]));
        }
        // climbers: a frame of brackets and four strands of barbed wire round the body at 3.2 m
        let yy = 3.2f32.min(y1 - g - 0.3);
        for s in 0..4 {
            let (y, o) = (yy + s as f32 * 0.12, 0.1 + s as f32 * 0.1);
            let q = at(y, h(g + y) + o, h(g + y) + o, 0.0);
            for k in 0..4 { self.rod(q[k], q[(k + 1) % 4], 0.004, mat::STEEL, false); }
        }
        for k in 0..4 {
            let q = at(yy - 0.06, h(g + yy), h(g + yy), 0.0)[k];
            self.rod(q, [q[0] + 0.45 * q[0].signum(), yy + 0.42, q[2] + 0.45 * q[2].signum()], 0.018, mat::STEEL, false);
        }
        // his keep-out plate and the danger triangle (the masts' cabinet door has both: src/render/masts.ts layer 5)
        let ph = h(g + 2.4);
        for s in [1.0f32, -1.0] {
            let z = s * (ph + 0.012);
            for (x, y, w, hh, uv) in [(0.0, 2.55, 0.3, 0.26, [0.365, 0.305, 0.635, 0.405]), (0.0, 2.18, 0.3, 0.1, [0.365, 0.434, 0.635, 0.498])] {
                let x = x + ph - 0.45;
                let [u0, v0, u1, v1] = uv;
                let q = [[x - s * w * 0.5, y - hh * 0.5, z], [x + s * w * 0.5, y - hh * 0.5, z], [x + s * w * 0.5, y + hh * 0.5, z], [x - s * w * 0.5, y + hh * 0.5, z]];
                self.near.quad_uv(q, [0.0, 0.0, s], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], mat::SIGN, 0);
            }
            self.near.bx([ph - 0.45, 2.36, z - s * 0.008], [0.19, 0.0, 0.0], [0.0, 0.36, 0.0], [0.0, 0.0, 0.004], mat::STEEL, 0);
        }
        // the step bolts up one leg, one each 40 cm, a face then the other
        let (p0, p1) = (a[0], at(wy - g, waist, waist, 0.0)[0]);
        let n = ((wy - g - 3.4) / 0.4) as usize;
        for k in 0..n {
            let p = mix(p0, p1, (3.4 + k as f32 * 0.4) / (wy - g));
            self.rod(p, add(p, if k % 2 == 0 { [0.17, 0.0, 0.0] } else { [0.0, 0.0, 0.17] }), 0.009, mat::STEEL, false);
        }
    }
    /// the cage over the waist: straight pieces between the given heights, half as wide as `h` says
    fn cage(&mut self, ys: &[f32], h: impl Fn(f32) -> f32, up: f32, leg: f32, brace: f32) {
        let (y0, y1) = (ys[0], ys[ys.len() - 1]);
        let mut from = 0;
        // (a piece for every straight run, so its legs are whole)
        for k in 1..ys.len() {
            let bend = k + 1 < ys.len() && { let s = |a: f32, b: f32| (h(b) - h(a)) / (b - a); (s(ys[k - 1], ys[k]) - s(ys[k], ys[k + 1])).abs() > 1e-4 };
            if !bend && k + 1 < ys.len() { continue; }
            let (a, b) = (ys[from], ys[k]);
            let cuts: Vec<f32> = ys[from..=k].iter().map(|y| (y - a) / (b - a)).collect();
            self.lattice(&at(a + up, h(a), h(a), 0.0), &at(b + up, h(b), h(b), 0.0), &cuts, leg, brace, Lace::Cross);
            from = k;
        }
        self.solids.push(([0.0, (y0 + y1) * 0.5 + up, 0.0], [h(y0), (y1 - y0) * 0.5, h(y0)]));
    }
}

/// a tower: its shape, whether it takes the wires' pull (a corner, an end) and so is stouter, its extension in steps
pub fn make(shape: Shape, pull: bool, step: i32) -> Model {
    let mut m = Model::default();
    let e = step as f32 * EXT;
    let st = if pull { 1.28 } else { 1.0 };
    match shape {
        Shape::Three => {
            // two circuits, three arms a side, two short ears over them for the earth wires
            let (wy, waist) = (24.2, 0.98 * st);
            m.body(3.35 * st, waist, wy, e, 0.15 * st, 0.08 * st);
            let top = 37.0;
            let h = |y: f32| waist + (0.62 * st - waist) * (y - wy) / (top - wy);
            let (rise, gap) = (1.7, 4.4);
            let arms = [25.0, 25.0 + gap, 25.0 + 2.0 * gap];
            m.cage(&[wy, 25.0, 26.7, 28.05, 29.4, 31.1, 32.45, 33.8, 35.5, top], h, e, 0.12 * st, 0.065 * st);
            for (y, r) in [(arms[2], 3.7), (arms[1], 4.35), (arms[0], 3.9)] {
                for s in [1.0f32, -1.0] {
                    let tip = [s * r, y + e, 0.0];
                    m.arm(s * h(y), y + e, y + rise + e, h(y), tip, if pull { 0.22 } else { 0.1 }, 0.08 * st);
                    m.holds.push(Hold { p: [tip[0], tip[1] - 0.18, 0.0], earth: false });
                }
            }
            for s in [1.0f32, -1.0] {
                let tip = [s * 2.5, 37.75 + e, 0.0];
                m.arm(s * h(35.5), 35.6 + e, top + e, h(36.0), tip, 0.06, 0.07 * st);
                m.holds.push(Hold { p: [tip[0], tip[1] - 0.1, 0.0], earth: true });
            }
        }
        Shape::Triangle => {
            // one circuit up a slim tower, an arm one side and then the other, a point for the earth wire
            let (wy, waist) = (18.6, 0.8 * st);
            m.body(2.65 * st, waist, wy, e, 0.13 * st, 0.07 * st);
            let top = 31.6;
            let h = move |y: f32| if y <= top { waist + (0.52 * st - waist) * (y - wy) / (top - wy) } else { 0.52 * st + (0.06 - 0.52 * st) * (y - top) / (34.9 - top) };
            m.cage(&[wy, 20.2, 21.8, 23.45, 25.1, 26.7, 28.35, 30.0, top, 33.0, 34.0, 34.9], h, e, 0.105 * st, 0.06 * st);
            for (y, s) in [(30.0, 1.0f32), (25.1, -1.0), (20.2, 1.0)] {
                let tip = [s * 3.55, y + e, 0.0];
                m.arm(s * h(y), y + e, y + 1.6 + e, h(y), tip, if pull { 0.2 } else { 0.1 }, 0.075 * st);
                m.holds.push(Hold { p: [tip[0], tip[1] - 0.18, 0.0], earth: false });
            }
            m.holds.push(Hold { p: [0.0, 34.95 + e, 0.0], earth: true });
        }
        Shape::Delta => {
            // 330 kV, one circuit side by side: a body to its waist, two frames that open round the middle phase, a beam
            // across them, a peak over each
            let (wy, wx, wz) = (17.0, 1.5 * st, 1.25 * st);
            m.body(3.9 * st, wx, wy, e, 0.17 * st, 0.09 * st);
            let (by, bt) = (26.6, 28.6);
            for s in [1.0f32, -1.0] {
                // (a frame: from half the waist out to the beam)
                let a = at(wy + e, wx * 0.5, wx, s * wx * 0.5);
                let b = at(22.2 + e, 0.62, wz * 0.92, s * 4.5);
                let c = at(by + e, 0.75, wz * 0.8, s * 5.0);
                m.lattice(&a, &b, &[0.0, 0.25, 0.5, 0.75, 1.0], 0.12 * st, 0.065 * st, Lace::Cross);
                m.lattice(&b, &c, &[0.0, 0.33, 0.66, 1.0], 0.12 * st, 0.065 * st, Lace::Cross);
                // the peak
                m.lattice(&at(bt + e, 0.75, wz * 0.75, s * 5.0), &at(35.9 + e, 0.05, 0.05, s * 5.5), &[0.0, 0.24, 0.46, 0.66, 0.84, 1.0], 0.09 * st, 0.055 * st, Lace::Cross);
                // the beam's end past the frame, to its tip
                m.arm(s * 5.75, by + e, bt + e, wz * 0.8, [s * 9.6, by + e, 0.0], if pull { 0.3 } else { 0.14 }, 0.09 * st);
            }
            let z = wz * 0.8;
            let (a, b) = ([[-5.75, by + e, z], [-5.75, by + e, -z], [-5.75, bt + e, -z], [-5.75, bt + e, z]], [[5.75, by + e, z], [5.75, by + e, -z], [5.75, bt + e, -z], [5.75, bt + e, z]]);
            m.lattice(&a, &b, &(0..=8).map(|k| k as f32 / 8.0).collect::<Vec<_>>(), 0.1 * st, 0.06 * st, Lace::Cross);
            m.near.bx([0.0, by + e - 0.06, 0.0], [0.09, 0.0, 0.0], [0.0, 0.16, 0.0], [0.0, 0.0, 0.008], mat::STEEL, F_STEEL);
            // (the middle phase hangs from the beam's middle)
            for x in [9.6, 0.0, -9.6] { m.holds.push(Hold { p: [x, by + e - 0.18, 0.0], earth: false }); }
            for s in [1.0f32, -1.0] { m.holds.push(Hold { p: [s * 5.5, 35.95 + e, 0.0], earth: true }); }
            m.solids.push(([0.0, 27.6 + e, 0.0], [9.6, 1.0, 1.0]));
        }
        Shape::Multi | Shape::CableEnd => {
            // the heavy one: six short arms a side
            let (wy, waist) = (19.0, 1.3);
            m.body(3.5, waist, wy, e, 0.2, 0.09);
            let top = 42.6;
            let h = |y: f32| if y <= top { waist + (0.75 - waist) * (y - wy) / (top - wy) } else { 0.75 + (0.08 - 0.75) * (y - top) / 2.3 };
            let mut ys = vec![wy];
            for k in 0..6 { let y = 20.6 + k as f32 * 3.8; ys.extend([y, y + 1.3]); if k < 5 { ys.push(y + 2.55); } }
            ys.extend([top, 43.8, 44.9]);
            m.cage(&ys, h, e, 0.16, 0.075);
            for k in (0..6).rev() {
                let y = 20.6 + k as f32 * 3.8;
                for s in [1.0f32, -1.0] {
                    let tip = [s * 3.4, y + e, 0.0];
                    m.arm(s * h(y), y + e, y + 1.3 + e, h(y), tip, 0.22, 0.09);
                    m.holds.push(Hold { p: [tip[0], tip[1] - 0.18, 0.0], earth: false });
                }
            }
            m.holds.push(Hold { p: [0.0, 44.95 + e, 0.0], earth: true });
            if shape == Shape::CableEnd { ducts(&mut m, e, wy, h); }
        }
        Shape::Terminal => {
            // the 33 kV one at each end of the Tabora No. 2 station (Flower St and Nii Amarkai St): low and stout, three short arms a side,
            // one peak; from every arm a brown cable end slants in to the leg and its black cable goes down it into the ground (0.8 m, for a slope)
            let (wy, waist) = (11.4, 0.72);
            m.body(1.65, waist, wy, e, 0.13, 0.07);
            let top = 17.2;
            let h = |y: f32| if y <= top { waist + (0.5 - waist) * (y - wy) / (top - wy) } else { 0.5 + (0.05 - 0.5) * (y - top) / 1.75 };
            m.cage(&[wy, 12.2, 13.1, 13.9, 14.8, 15.6, 16.5, top, 18.1, 18.95], h, e, 0.1, 0.055);
            for y in [15.6f32, 13.9, 12.2] {
                for s in [1.0f32, -1.0] {
                    m.arm(s * h(y), y + e, y + 0.9 + e, h(y), [s * TERMINAL_ARM, y + e, 0.0], 0.16, 0.07);
                    m.holds.push(Hold { p: [s * TERMINAL_ARM, y + e - 0.18, 0.0], earth: false });
                    let half = |y: f32| if y >= wy { h(y) } else { waist + (wy - y) * (1.65 - waist) / wy };
                    // (its place across the leg: the three of a side beside one another)
                    let z = (y - 13.9) / 1.7 * 0.16;
                    let (a, b) = (tail(Shape::Terminal, s, y, e), [s * (half(y - 1.3) + 0.12), y - 1.3 + e, z]);
                    let (d, l) = (norm(sub(b, a)), len(sub(b, a)));
                    m.near.lathe(a, mul(d, -1.0), &[(0.0, 0.022), (0.09, 0.022), (0.1, 0.0)], 8, mat::ALU, 0);
                    let mut shed = vec![(0.0, 0.0), (0.0, 0.04)];
                    for k in (0..9).step_by(if coarse() { 2 } else { 1 }) { let t = 0.05 + k as f32 / 9.0 * (l - 0.18); let w = if k % 2 == 0 { 0.105 } else { 0.08 }; shed.extend([(t, 0.045), (t + 0.012, w), (t + 0.026, w), (t + 0.045, 0.048)]); }
                    shed.extend([(l - 0.1, 0.045), (l, 0.036)]);
                    m.near.lathe(a, d, &shed, 10, mat::PORCELAIN, 0);
                    m.mstrips.push(Strip { a, b, r: 0.075, mat: mat::PORCELAIN, fl: 0 });
                    // the cable down the leg's slope, a clamp each 1.5 m
                    let (k1, foot) = ([s * (half(wy) + 0.12), wy + e, z], [s * (half(-e - 0.8) + 0.12), -0.8, z]);
                    let mut p = b;
                    for q in [k1, foot] { if p[1] > q[1] + 0.05 { m.near.lathe(q, sub(p, q), &[(0.0, 0.036), (len(sub(p, q)), 0.036)], 8, mat::RUBBER, 0); m.mstrips.push(Strip { a: p, b: q, r: 0.036, mat: mat::RUBBER, fl: 0 }); p = q; } }
                    if y < 12.5 { let mut c = 1.2; while c < wy + e { let w = half(c - e); m.near.bx([s * (w + 0.075), c, 0.0], [0.006, 0.0, 0.0], [0.0, 0.02, 0.0], [0.0, 0.0, w.min(0.6)], mat::STEEL, 0); c += 1.5; } }
                }
            }
            m.holds.push(Hold { p: [0.0, 19.0 + e, 0.0], earth: true });
        }
        Shape::Low => {
            // the 33 kV line's own, up Flower St to Nii Boi Town: narrow, short arms, one peak
            let (wy, waist) = (14.9, 0.56 * st);
            m.body(1.2 * st, waist, wy, e, 0.11 * st, 0.06 * st);
            let top = 20.7;
            let h = |y: f32| if y <= top { waist + (0.42 * st - waist) * (y - wy) / (top - wy) } else { 0.42 * st + (0.05 - 0.42 * st) * (y - top) / 1.75 };
            m.cage(&[wy, 15.7, 16.6, 17.4, 18.3, 19.1, 20.0, top, 21.6, 22.45], h, e, 0.09 * st, 0.05 * st);
            for y in [19.1f32, 17.4, 15.7] { for s in [1.0f32, -1.0] {
                m.arm(s * h(y), y + e, y + 0.9 + e, h(y), [s * TERMINAL_ARM, y + e, 0.0], if pull { 0.16 } else { 0.08 }, 0.06 * st);
                m.holds.push(Hold { p: [s * TERMINAL_ARM, y + e - 0.18, 0.0], earth: false });
            } }
            m.holds.push(Hold { p: [0.0, 22.5 + e, 0.0], earth: true });
        }
        Shape::Column => {
            // a yard's gantry column: narrow, 1.5 m square at the foot, a spike over the beam for the earth wire
            let (a, b, c) = (at(0.0, 0.8, 0.8, 0.0), at(12.0, 0.42, 0.42, 0.0), at(18.0, 0.05, 0.05, 0.0));
            m.lattice(&a, &b, &(0..=9).map(|k| { let t = k as f32 / 9.0; t * (1.25 - 0.25 * t) }).collect::<Vec<_>>(), 0.11, 0.06, Lace::Cross);
            m.lattice(&b, &c, &[0.0, 0.2, 0.38, 0.55, 0.7, 0.85, 1.0], 0.08, 0.05, Lace::Cross);
            for p in a { for q in [&mut m.near, &mut m.mid] { q.stub(p[0], p[2], -1.2, 0.2, 0.3, 0.25, mat::CONCRETE); } }
            m.solids.push(([0.0, 3.0, 0.0], [0.8, 3.0, 0.8]));
            m.holds.push(Hold { p: [0.0, 18.0, 0.0], earth: true });
        }
        Shape::Beam => {
            // a gantry's beam, 15 m between its columns' middles (`BEAM`), its foot at y 0
            let (x, h, z) = (BEAM / 2.0 - 0.42, 0.95, 0.42);
            m.lattice(&[[-x, 0.0, z], [-x, 0.0, -z], [-x, h, -z], [-x, h, z]], &[[x, 0.0, z], [x, 0.0, -z], [x, h, -z], [x, h, z]], &(0..=14).map(|k| k as f32 / 14.0).collect::<Vec<_>>(), 0.09, 0.05, Lace::Zig);
            for k in [-1.0f32, 0.0, 1.0] { m.holds.push(Hold { p: [k * PHASE, 0.1, 0.0], earth: false }); }
        }
    }
    m
}
/// a gantry's bay (m between its columns) and how far apart its phases are
pub const BEAM: f32 = 15.0;
pub const PHASE: f32 = 3.6;

/// a cable terminal's arms (m from its middle)
pub const TERMINAL_ARM: f32 = 2.05;
/// where a cable end's own end is, which a loop from the wire comes to: the side s, the arm's height y, the foot's extension
pub fn tail(shape: Shape, s: f32, y: f32, e: f32) -> P {
    match shape { Shape::Terminal => [s * (TERMINAL_ARM - 0.12), y + e - 0.42, (y - 13.9) / 1.7 * 0.16], _ => [s * 3.3, y + e - 1.6, 0.9] }
}

/// a cable end's tails and ducts, as the one at Kwabenya: a dozen pipes side by side down one face, blue over the waist, grey
/// under it to the ground, and a black cable from each arm's string round into its pipe
fn ducts(m: &mut Model, e: f32, wy: f32, h: impl Fn(f32) -> f32) {
    let (yb, yt) = (12.5 + e, 40.0 + e);
    let half = |y: f32| if y - e >= wy { h(y - e) } else { h(wy) + (wy + e - y) * (3.5 - 1.3) / wy };
    for k in 0..12 {
        let f = (k as f32 - 5.5) / 5.5;
        let level = 20.6 + (k / 2) as f32 * 3.8 + e;
        let top = (level - 0.6).min(yt);
        let p = |y: f32| [f * (half(y) - 0.25).min(1.0), y, half(y) + 0.1];
        for (a, b, mt) in [(p(-0.8), p(yb), mat::DUCT_GREY), (p(yb), p(wy + e), mat::DUCT_BLUE), (p(wy + e), p(top.max(wy + e + 0.5)), mat::DUCT_BLUE)] {
            m.near.lathe(a, sub(b, a), &[(0.0, 0.075), (len(sub(b, a)), 0.075)], 8, mt, 0);
            m.mstrips.push(Strip { a, b, r: 0.075, mat: mt, fl: 0 });
        }
        // (the tail: out under the arm, down, and into the pipe)
        let s = if k % 2 == 0 { 1.0 } else { -1.0 };
        let (from, to) = ([s * 3.3, level - 1.6, 0.9], p(top.max(wy + e + 0.5)));
        let mut last = from;
        for i in 1..=8 {
            let t = i as f32 / 8.0;
            let q = add(mix(from, to, t), [0.0, -2.2 * t * (1.0 - t), 0.9 * (t * std::f32::consts::PI).sin()]);
            m.rod(last, q, 0.045, mat::RUBBER, true);
            last = q;
        }
    }
    m.far.push(Fat { a: [0.0, 0.0, half(0.0)], b: [0.0, yt, half(yt)], ra: 0.95, rb: 0.6, dens: 0.8, mat: mat::DUCT_BLUE });
    // the clamps that hold the pipes, each 3 m
    let mut y = 1.5;
    while y < wy + e { let w = (half(y) - 0.1).min(1.1); m.near.bx([0.0, y, half(y) + 0.19], [w, 0.0, 0.0], [0.0, 0.03, 0.0], [0.0, 0.0, 0.01], mat::STEEL, 0); y += 3.0; }
}

/// the strings' lengths: from the arm's plate to the wire (m)
pub const HANG: [f32; 3] = [3.0, 4.1, 0.95];
pub const PULL: [f32; 3] = [3.5, 4.7, 1.1];
/// a string of insulators: `size` 0 161 kV (17 discs), 1 330 kV (24, toughened glass), 2 33 kV (3). Hanging: down from its
/// shackle at the origin to a yoke with a clamp for each of the two wires. Pulling: two strings side by side along +z
pub fn string(size: usize, pull: bool) -> Model {
    let mut m = Model::default();
    let (n, r, mt) = [(17, 0.127, mat::PORCELAIN), (24, 0.14, mat::GLASS), (3, 0.127, mat::PORCELAIN)][size];
    let pitch = 0.146;
    let d = if pull { [0.0, 0.0, 1.0] } else { [0.0, -1.0, 0.0] };
    let total = if pull { PULL[size] } else { HANG[size] };
    let run = n as f32 * pitch;
    let lead = if pull { 0.42 } else { (total - run) * 0.5 };
    let twin = pull && size < 2;
    for x in if twin { vec![0.23f32, -0.23] } else { vec![0.0] } {
        for k in 0..n {
            let o = add([x, 0.0, 0.0], mul(d, lead + k as f32 * pitch));
            if coarse() { m.near.lathe(o, d, &[(0.0, 0.04), (0.055, 0.05), (0.098, r), (0.1, 0.02)], 12, mt, 0); continue; }
            m.near.lathe(o, d, &[(0.0, 0.03), (0.012, 0.047), (0.062, 0.05)], 8, mat::STEEL, 0);
            m.near.lathe(o, d, &[(0.05, 0.05), (0.078, r * 0.8), (0.098, r), (0.098, r), (0.104, r * 0.96), (0.09, r * 0.45), (0.1, 0.02), (pitch, 0.012)], 12, mt, 0);
        }
        m.mstrips.push(Strip { a: add([x, 0.0, 0.0], mul(d, lead)), b: add([x, 0.0, 0.0], mul(d, lead + run)), r: r * 0.74, mat: mt, fl: 0 });
        m.rod(add([x, 0.0, 0.0], mul(d, if twin { 0.3 } else { 0.0 })), add([x, 0.0, 0.0], mul(d, lead + 0.02)), 0.014, mat::STEEL, true);
        m.rod(add([x, 0.0, 0.0], mul(d, lead + run - 0.02)), add([x, 0.0, 0.0], mul(d, if pull { lead + run + 0.12 } else { total - 0.1 })), 0.014, mat::STEEL, true);
    }
    m.far.push(Fat { a: mul(d, lead), b: mul(d, lead + run), ra: r * if twin { 1.5 } else { 0.74 }, rb: r * if twin { 1.5 } else { 0.74 }, dens: 0.9, mat: mt });
    if pull {
        if twin {
            // the yokes: a triangle at the arm, a square one at the wires
            m.rod([0.0, 0.0, 0.0], [0.0, 0.0, 0.2], 0.018, mat::STEEL, true);
            m.near.bx([0.0, 0.0, 0.26], [0.29, 0.0, 0.0], [0.0, 0.007, 0.0], [0.0, 0.0, 0.07], mat::STEEL, 0);
            m.near.bx([0.0, 0.0, lead + run + 0.17], [0.29, 0.0, 0.0], [0.0, 0.007, 0.0], [0.0, 0.0, 0.07], mat::STEEL, 0);
        }
        let z = lead + run + if twin { 0.22 } else { 0.1 };
        for x in if twin { vec![0.2f32, -0.2] } else { vec![0.0] } { m.near.lathe([x, 0.0, z], d, &[(0.0, 0.015), (0.03, 0.026), (total - z - 0.05, 0.026), (total - z, 0.014)], 8, mat::ALU, 0); }
    } else {
        let y = -total + 0.1;
        if size < 2 {
            m.near.bx([0.0, y, 0.0], [0.25, 0.0, 0.0], [0.0, 0.055, 0.0], [0.0, 0.0, 0.008], mat::STEEL, 0);
            // (arcing horn and grading ring: a hoop round the last discs)
            hoop(&mut m, [0.0, y + 0.3, 0.0], 0.24, 0.012);
        }
        for x in if size < 2 { vec![0.2f32, -0.2] } else { vec![0.0] } {
            m.near.bx([x, y - 0.075, 0.0], [0.028, 0.0, 0.0], [0.0, 0.035, 0.0], [0.0, 0.0, 0.13], mat::ALU, 0);
        }
    }
    m
}
fn hoop(m: &mut Model, c: P, r: f32, w: f32) {
    let q = |i: usize| { let (s, k) = (i as f32 / 12.0 * std::f32::consts::TAU).sin_cos(); add(c, [k * r, 0.0, s * r]) };
    for i in 0..12 { m.rod(q(i), q(i + 1), w, mat::ALU, false); }
    m.rod(q(0), q(6), w * 0.8, mat::ALU, false);
}
/// between a phase's two wires: a bar with a clamp each end
pub fn spacer() -> Model {
    let mut m = Model::default();
    m.near.bx([0.0; 3], [0.19, 0.0, 0.0], [0.0, 0.016, 0.0], [0.0, 0.0, 0.014], mat::ALU, 0);
    for x in [0.2, -0.2] { m.near.lathe([x, 0.0, -0.045], [0.0, 0.0, 1.0], &[(0.0, 0.016), (0.01, 0.036), (0.08, 0.036), (0.09, 0.016)], 8, mat::ALU, 0); }
    m
}
/// a Stockbridge damper: two weights on a bit of cable under the wire
pub fn damper() -> Model {
    let mut m = Model::default();
    m.near.bx([0.0, -0.04, 0.0], [0.014, 0.0, 0.0], [0.0, 0.055, 0.0], [0.0, 0.0, 0.022], mat::ALU, 0);
    m.rod([0.0, -0.09, -0.2], [0.0, -0.09, 0.2], 0.007, mat::STEEL, false);
    for s in [1.0f32, -1.0] { m.near.lathe([0.0, -0.09, s * 0.13], [0.0, 0.0, s], &[(0.0, 0.012), (0.0, 0.03), (0.1, 0.034), (0.12, 0.018)], 8, mat::STEEL, 0); }
    m
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_tower_stands_at_its_height_with_its_holds() {
        for (s, phases, earths) in [(Shape::Three, 6, 2), (Shape::Triangle, 3, 1), (Shape::Delta, 3, 2), (Shape::Multi, 12, 1), (Shape::CableEnd, 12, 1), (Shape::Terminal, 6, 1), (Shape::Low, 6, 1)] {
            for pull in [false, true] {
                for step in [EXT_RANGE.0, 0, EXT_RANGE.1] {
                    let m = make(s, pull, step);
                    let (h, r) = m.bounds();
                    println!("{s:?} {pull} {step:+}: {} tris, {} strips near, {} members, {} far, {h:.1} m high, r {r:.1}", m.near.i.len() / 3, m.nstrips.len(), m.mstrips.len(), m.far.len());
                    assert!((h - s.height() - step as f32 * EXT).abs() < 0.6, "{s:?} {step}: {h}");
                    assert_eq!(m.holds.iter().filter(|h| !h.earth).count(), phases);
                    assert_eq!(m.holds.iter().filter(|h| h.earth).count(), earths);
                    assert!(m.near.v.len() < 65536);
                    assert!(m.near.v.iter().all(|v| v.p.iter().chain(&v.n).all(|x| x.is_finite())));
                    // (every wire of the lowest arm well over the ground)
                    assert!(m.holds.iter().all(|h| h.p[1] > if matches!(s, Shape::Terminal | Shape::Low) { 5.9 } else { 12.0 }));
                }
            }
        }
    }
    #[test]
    fn an_angle_looks_out_on_every_side() {
        for (u, v) in [([1.0, 0.0, 0.0], [0.0, 0.0, 1.0]), ([0.0, 0.0, 1.0], [1.0, 0.0, 0.0])] {
            let mut m = Model::default();
            m.angle([0.0; 3], [0.0, 2.0, 0.0], u, v, 0.1, 0.01);
            // (the section's area by its sides' normals: a closed shape turned out has a positive volume)
            let vol: f32 = m.near.i.chunks_exact(3).map(|t| { let p = [0, 1, 2].map(|k| m.near.v[t[k] as usize].p); dot(p[0], cross(p[1], p[2])) / 6.0 }).sum();
            assert!(vol > 0.0, "{vol}");
        }
    }
    #[test]
    fn strings_end_where_the_wire_starts() {
        for k in 0..3 {
            let h = string(k, false); let p = string(k, true);
            let lo = h.near.v.iter().map(|v| v.p[1]).fold(0.0, f32::min);
            let hi = p.near.v.iter().map(|v| v.p[2]).fold(0.0, f32::max);
            assert!((lo + HANG[k]).abs() < 0.05, "{k} {lo}"); assert!((hi - PULL[k]).abs() < 0.05, "{k} {hi}");
            println!("string {k}: hang {} tris, pull {}", h.near.i.len() / 3, p.near.i.len() / 3);
        }
    }
}
