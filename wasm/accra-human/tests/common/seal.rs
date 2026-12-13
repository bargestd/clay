//! The eyelid seal check (PROMPT §9: "The eye socket, eyelids and caruncle must seal against the eyeball with no gaps
//! at any face shape or expression; add an automated check for this"; ADR-0010, "The seal"). Shared by the test
//! (tests/seal.rs) and the full check (examples/seal_check.rs).
//!
//! hm08's eye is a pocket: the lids' skin rolls inward at their margins into a lining that closes behind the eyeball,
//! so there is no hole, and the eyeball (face.rs's part, an open cap: cornea, iris and sclera, about 240° across) sits
//! in the pocket. What a gap is, then, is what a viewer would see:
//! - **the socket**: the lining (the pocket's inside) seen past a lid's margin. Each eye is drawn from five views
//!   (front; 30° from its own side and from across the nose; 20° from above and from below), orthographic, 0.1 mm
//!   pixels for an adult's eye, with a depth test over the body's triangles near it and the eyeball's; each pixel is
//!   the nearest surface's: skin, lining, eyeball, or a back face (a hole: the head's inside). The lining is the body's
//!   triangles that face the eyeball's centre (within 60°) and lie within 6 mm of its surface, labelled once at the
//!   character's rest. A gap is measured by its width (twice the furthest pixel's distance from its edge, a 3-4
//!   chamfer), not its area: a hairline along a margin is not a gap;
//! - **the caruncle**: the same within 3.5 mm of the eye's inner corner (eye-inner-l, eye-inner-r), where hm08's
//!   lining stands in for the caruncle and a little of it shows by design: measured apart, with its own limit;
//! - **a closed eye**: at a blink (the eye's eyeBlink at 1) no eyeball shows, from any view;
//! - **poke-through**: no lid skin inside the eyeball. Each skin vertex (not the lining's) within 3 mm of the
//!   eyeball's sphere is checked along the ray from the eyeball's centre: the eyeball's outermost surface on that ray
//!   (the cornea's, where it is) must not lie beyond it.
//!
//! The positions are the core's (`pose_expression`): the rest bake plus Σ w·move from the carry's lists, the eyeballs
//! turned whole by the looks, the lids sealed (expr.rs; tests/expr.rs holds the GPU's to these within 0.01 mm).

use accra_human::expr::Look;
use accra_human::json::{self, Json};

/// what a pixel shows
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Px {
    Nothing = 0,
    Skin = 1,
    Lining = 2,
    Eyeball = 3,
    Back = 4,
}

pub const VIEWS: [&str; 5] = ["front", "own side", "across", "above", "below"];
/// a view's direction toward the camera, for the left eye (the right's mirrored in x)
fn view_dir(k: usize, side: usize) -> [f64; 3] {
    let (s30, c30) = (0.5f64, 0.75f64.sqrt());
    let (s20, c20) = (20f64.to_radians().sin(), 20f64.to_radians().cos());
    let x = if side == 0 { 1.0 } else { -1.0 };
    match k {
        0 => [0.0, 0.0, 1.0],
        1 => [x * s30, 0.0, c30],
        2 => [-x * s30, 0.0, c30],
        3 => [0.0, s20, c20],
        _ => [0.0, -s20, c20],
    }
}

/// pixels across the half-width of a view
pub const HALF_PX: usize = 180;
/// the half-width of a view, in the eyeball's radii
const HALF_R: f64 = 1.25;
const LINING_FACING: f64 = 0.5;
const LINING_DEPTH_M: f64 = 0.006;
const NEAR_M: f64 = 0.045;
pub const CARUNCLE_M: f64 = 0.0035;
const POKE_SHELL_M: f64 = 0.003;

/// what the check knows of hm08's eyes, from one reference character (the default DNA): the topology is every
/// character's, so a lid's lining is the lining on any face
#[derive(Clone)]
pub struct Labels {
    /// per body triangle: skin or lining
    tri: Vec<Px>,
    /// per side: the lid's vertices near the eyeball and outside it at rest (the ones a poke-through is looked for on)
    lid: [Vec<u32>; 2],
}

/// a character, carried: its rest and what the check needs to pose and draw it
pub struct Face {
    pub n: usize,
    pub rest: Vec<f32>,
    /// per side: centre and radius
    pub eyes: [[f64; 4]; 2],
    /// the body's triangles, each with its label (skin or lining; the lining is each eye's)
    pub body: Vec<([u32; 3], Px)>,
    /// per side: the eyeball's triangles
    ball: [Vec<[u32; 3]>; 2],
    /// per side: the cornea's place (the seal's table's front, where Phase 7's cornea goes; MakeHuman's cornea shell
    /// was left out with its texture) at the last pose, triangles
    cornea: std::cell::RefCell<[Vec<[[f64; 3]; 3]>; 2]>,
    /// the seal's held table (expr.rs), both sides
    table: Vec<f32>,
    pub labels: Labels,
    /// per side: the inner corner at rest
    pub corner: [[f64; 3]; 2],
}

fn view<T: Copy>(p: *const T, n: usize) -> Vec<T> {
    unsafe { std::slice::from_raw_parts(p, n) }.to_vec()
}
fn p3(p: &[f32], v: usize) -> [f64; 3] {
    [p[3 * v] as f64, p[3 * v + 1] as f64, p[3 * v + 2] as f64]
}
fn sub(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn norm(a: [f64; 3]) -> f64 {
    dot(a, a).sqrt()
}

impl Face {
    /// the character of the human's last rest bake (`bake`), carried (`expressions`); `looks` from load_expressions'
    /// answer, `corners` the inner corners' landmark indices (face.json's order); `labels` the reference's (None: this
    /// character is the reference)
    pub fn new(h: &mut accra_human::Human, corners: [usize; 2], labels: Option<&Labels>) -> Face {
        h.bake();
        let ans = json::parse(&h.expressions().unwrap()).unwrap();
        let e: Vec<f64> = ans.get("eyes").unwrap().arr().unwrap().iter().map(|x| x.num().unwrap()).collect();
        let eyes = [[e[0], e[1], e[2], e[3]], [e[4], e[5], e[6], e[7]]];
        let n = h.vertex_count() as usize;
        let rest = view(h.position_ptr(), 3 * n);
        let idx = view(h.index_ptr(), h.index_count() as usize);
        let groups = view(h.groups_ptr(), 2 * h.group_count() as usize);
        let flags = h.eye_flags();
        let lm = h.landmark_positions();
        let corner = corners.map(|k| [lm[3 * k] as f64, lm[3 * k + 1] as f64, lm[3 * k + 2] as f64]);
        let tri = |t: usize| [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]];
        let body_tris: Vec<[u32; 3]> = (groups[0] as usize / 3..(groups[0] + groups[1]) as usize / 3).map(tri).collect();
        let mut ball: [Vec<[u32; 3]>; 2] = [Vec::new(), Vec::new()];
        for t in groups[2] as usize / 3..(groups[2] + groups[3]) as usize / 3 {
            let v = tri(t);
            let f = flags[v[0] as usize];
            if f > 0 {
                ball[f as usize - 1].push(v);
            }
        }
        let table = view(h.expr_seal_table_ptr(), h.expr_seal_table_len() as usize);
        let mut face = Face {
            n,
            rest,
            eyes,
            body: Vec::new(),
            ball,
            cornea: Default::default(),
            table,
            labels: Labels { tri: Vec::new(), lid: [Vec::new(), Vec::new()] },
            corner,
        };
        let rest = face.rest.clone();
        face.turned(&rest);
        face.labels = match labels {
            Some(l) => l.clone(),
            None => face.label(&body_tris),
        };
        face.body = body_tris.iter().zip(&face.labels.tri).map(|(&t, &l)| (t, l)).collect();
        face
    }

    /// the lining (the body's triangles near an eye that face its centre, within 60°, and lie within 6 mm of its
    /// surface) and the lid's vertices near the eyeball and outside it, on this character at rest
    fn label(&self, body: &[[u32; 3]]) -> Labels {
        let p = &self.rest;
        let mut tri = vec![Px::Skin; body.len()];
        let mut lid: [Vec<u32>; 2] = [Vec::new(), Vec::new()];
        for side in 0..2 {
            let c = [self.eyes[side][0], self.eyes[side][1], self.eyes[side][2]];
            let r = self.eyes[side][3];
            let mut seen = vec![false; self.n];
            for (k, v) in body.iter().enumerate() {
                let (a, b, d) = (p3(p, v[0] as usize), p3(p, v[1] as usize), p3(p, v[2] as usize));
                let cen = [(a[0] + b[0] + d[0]) / 3.0, (a[1] + b[1] + d[1]) / 3.0, (a[2] + b[2] + d[2]) / 3.0];
                let to = sub(c, cen);
                let dist = norm(to);
                if dist > NEAR_M {
                    continue;
                }
                let nr = cross(sub(b, a), sub(d, a));
                let facing = dot(nr, to) / (norm(nr) * dist).max(1e-30);
                if facing > LINING_FACING && dist < r + LINING_DEPTH_M {
                    tri[k] = Px::Lining;
                    continue;
                }
                for &j in v {
                    let j = j as usize;
                    if seen[j] {
                        continue;
                    }
                    seen[j] = true;
                    let q = sub(p3(p, j), c);
                    if norm(q) < r + POKE_SHELL_M && self.inside(p, side, q) <= 1e-4 {
                        lid[side].push(j as u32);
                    }
                }
            }
        }
        Labels { tri, lid }
    }

    /// how far the point `q` (from the eyeball's centre) lies inside the eyeball, along the ray from the centre (m;
    /// negative outside, or where the ray misses the eyeball)
    fn inside(&self, p: &[f32], side: usize, q: [f64; 3]) -> f64 {
        let e = self.eyes[side];
        let c = [e[0], e[1], e[2]];
        let d = norm(q);
        if d < 1e-9 {
            return 0.0;
        }
        let u = [q[0] / d, q[1] / d, q[2] / d];
        let mut far = f64::NEG_INFINITY;
        for t in &self.ball[side] {
            if let Some(s) = ray_tri(c, u, t.map(|j| p3(p, j as usize))) {
                far = far.max(s);
            }
        }
        for &t in &self.cornea.borrow()[side] {
            if let Some(s) = ray_tri(c, u, t) {
                far = far.max(s);
            }
        }
        if far.is_finite() { far - d } else { -1.0 }
    }

    /// the positions at `weights` (one a shape): the core's own (`pose_expression`: the lists, the looks, the seal;
    /// tests/expr.rs holds the GPU's to it)
    pub fn pose(&self, h: &mut accra_human::Human, w: &[f32]) -> Vec<f32> {
        h.pose_expression(w).unwrap();
        let p = view(h.position_ptr(), 3 * self.n);
        self.turned(&p);
        p
    }

    /// the cornea's place at positions `p`: each eyeball's turn (from two of its vertices, rest and now) on the
    /// table's front (rows within its dome, 32°)
    fn turned(&self, p: &[f32]) {
        use accra_human::expr::{SEAL_COLS, SEAL_STEP_P, SEAL_STEP_T};
        const DOME_ROWS: usize = 9;
        let mut out: [Vec<[[f64; 3]; 3]>; 2] = Default::default();
        for side in 0..2 {
            let e = self.eyes[side];
            let c = [e[0], e[1], e[2]];
            let ball = &self.ball[side];
            if ball.is_empty() {
                continue;
            }
            let frame = |p: &[f32]| {
                let a = sub(p3(p, ball[0][0] as usize), c);
                let a = [a[0] / norm(a), a[1] / norm(a), a[2] / norm(a)];
                let mut far = (0.0, ball[0][0]);
                for t in ball {
                    for &v in t {
                        let q = sub(p3(p, v as usize), c);
                        let x = norm(cross(a, q));
                        if x > far.0 {
                            far = (x, v);
                        }
                    }
                }
                let b = sub(p3(p, far.1 as usize), c);
                let b = sub(b, [a[0] * dot(a, b), a[1] * dot(a, b), a[2] * dot(a, b)]);
                let b = [b[0] / norm(b), b[1] / norm(b), b[2] / norm(b)];
                (far.1, [a, b, cross(a, b)])
            };
            let (v1, f0) = frame(&self.rest);
            // the same two vertices now
            let a = sub(p3(p, ball[0][0] as usize), c);
            let a = [a[0] / norm(a), a[1] / norm(a), a[2] / norm(a)];
            let b = sub(p3(p, v1 as usize), c);
            let b = sub(b, [a[0] * dot(a, b), a[1] * dot(a, b), a[2] * dot(a, b)]);
            let b = [b[0] / norm(b), b[1] / norm(b), b[2] / norm(b)];
            let f1 = [a, b, cross(a, b)];
            // m = f1ᵀ-columns · f0-rows: m x = Σ_i f1[i] (f0[i] · x)
            let turn = |x: [f64; 3]| {
                let mut y = [0.0; 3];
                for i in 0..3 {
                    let k = dot(f0[i], x);
                    for j in 0..3 {
                        y[j] += f1[i][j] * k;
                    }
                }
                y
            };
            let t = &self.table[side * accra_human::expr::SEAL_ROWS * SEAL_COLS..];
            let at = |row: usize, col: usize| {
                let (th, ph) = ((row as f64 * SEAL_STEP_T as f64).to_radians(), ((col % SEAL_COLS) as f64 * SEAL_STEP_P as f64).to_radians());
                let r = t[row * SEAL_COLS + col % SEAL_COLS] as f64;
                let u = turn([th.sin() * ph.cos(), th.sin() * ph.sin(), th.cos()]);
                [c[0] + r * u[0], c[1] + r * u[1], c[2] + r * u[2]]
            };
            for row in 0..DOME_ROWS - 1 {
                for col in 0..SEAL_COLS {
                    let (a, b, cc, d) = (at(row, col), at(row, col + 1), at(row + 1, col), at(row + 1, col + 1));
                    out[side].push([a, cc, d]);
                    if row > 0 {
                        out[side].push([a, d, b]);
                    }
                }
            }
        }
        *self.cornea.borrow_mut() = out;
    }

    /// one eye from one view: what each pixel shows, (2·HALF_PX)², rows from the top
    pub fn draw(&self, p: &[f32], side: usize, k: usize) -> Image {
        let e = self.eyes[side];
        let c = [e[0], e[1], e[2]];
        let v = view_dir(k, side);
        let a = {
            let x = cross([0.0, 1.0, 0.0], v);
            let l = norm(x);
            [x[0] / l, x[1] / l, x[2] / l]
        };
        let b = cross(v, a);
        let half = HALF_R * e[3];
        let px = half / HALF_PX as f64;
        let w = 2 * HALF_PX;
        let mut img = Image { w, px, depth: vec![f64::NEG_INFINITY; w * w], what: vec![Px::Nothing; w * w], tri: vec![u32::MAX; w * w], corner: [0.0; 2] };
        let to = |q: [f64; 3]| {
            let d = sub(q, c);
            [(dot(d, a) + half) / px, (half - dot(d, b)) / px, dot(d, v)]
        };
        let cc = to(self.corner[side]);
        img.corner = [cc[0], cc[1]];
        let tris = self.body.iter().copied().chain(self.ball[side].iter().map(|&t| (t, Px::Eyeball)));
        let mut i = 0u32;
        for (t, label) in tris {
            let q = t.map(|k| to(p3(p, k as usize)));
            img.fill(q, label, i);
            i += 1;
        }
        for t in &self.cornea.borrow()[side] {
            img.fill(t.map(to), Px::Eyeball, i);
            i += 1;
        }
        img
    }

    /// poke-through: the deepest any of the lid's vertices (outside the eyeball at the reference's rest) lies inside
    /// the eyeball (m; 0 when none does)
    pub fn poke(&self, p: &[f32], side: usize) -> f64 {
        self.poke_at(p, side).0
    }
    /// the poke and the vertex it is deepest at
    pub fn poke_at(&self, p: &[f32], side: usize) -> (f64, u32) {
        let e = self.eyes[side];
        let c = [e[0], e[1], e[2]];
        let mut worst = (0.0f64, u32::MAX);
        for &k in &self.labels.lid[side] {
            let q = sub(p3(p, k as usize), c);
            if norm(q) > e[3] + POKE_SHELL_M {
                continue;
            }
            let x = self.inside(p, side, q);
            if x > worst.0 {
                worst = (x, k);
            }
        }
        worst
    }
    /// how far a render vertex lies inside the eyeball at positions `p` (m)
    pub fn inside_at(&self, p: &[f32], side: usize, v: u32) -> f64 {
        let e = self.eyes[side];
        self.inside(p, side, sub(p3(p, v as usize), [e[0], e[1], e[2]]))
    }
}

/// Möller–Trumbore: the ray's distance to the triangle, both faces
fn ray_tri(o: [f64; 3], u: [f64; 3], t: [[f64; 3]; 3]) -> Option<f64> {
    let (e1, e2) = (sub(t[1], t[0]), sub(t[2], t[0]));
    let h = cross(u, e2);
    let a = dot(e1, h);
    if a.abs() < 1e-18 {
        return None;
    }
    let f = 1.0 / a;
    let s = sub(o, t[0]);
    let bu = f * dot(s, h);
    if !(0.0..=1.0).contains(&bu) {
        return None;
    }
    let q = cross(s, e1);
    let bv = f * dot(u, q);
    if bv < 0.0 || bu + bv > 1.0 {
        return None;
    }
    let d = f * dot(e2, q);
    (d > 0.0).then_some(d)
}

/// a view's pixels
pub struct Image {
    pub w: usize,
    /// a pixel's size (m)
    pub px: f64,
    depth: Vec<f64>,
    pub what: Vec<Px>,
    /// per pixel: the triangle seen (its index in the body's then the eyeball's), u32::MAX none
    pub tri: Vec<u32>,
    /// the inner corner, in pixels
    pub corner: [f64; 2],
}

impl Image {
    fn fill(&mut self, q: [[f64; 3]; 3], label: Px, id: u32) {
        let (x0, x1) = (q[0][0].min(q[1][0]).min(q[2][0]), q[0][0].max(q[1][0]).max(q[2][0]));
        let (y0, y1) = (q[0][1].min(q[1][1]).min(q[2][1]), q[0][1].max(q[1][1]).max(q[2][1]));
        if x1 < 0.0 || y1 < 0.0 || x0 >= self.w as f64 || y0 >= self.w as f64 {
            return;
        }
        // signed area; y runs down the picture, so a triangle facing the camera winds clockwise here
        let d = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
        if d.abs() < 1e-12 {
            return;
        }
        let label = if label != Px::Eyeball && d > 0.0 { Px::Back } else { label };
        let (ix0, ix1) = ((x0.floor().max(0.0)) as usize, (x1.ceil() as usize).min(self.w - 1));
        let (iy0, iy1) = ((y0.floor().max(0.0)) as usize, (y1.ceil() as usize).min(self.w - 1));
        for y in iy0..=iy1 {
            let py = y as f64 + 0.5;
            for x in ix0..=ix1 {
                let pxx = x as f64 + 0.5;
                let l1 = ((pxx - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (py - q[0][1])) / d;
                let l2 = ((q[1][0] - q[0][0]) * (py - q[0][1]) - (pxx - q[0][0]) * (q[1][1] - q[0][1])) / d;
                let l0 = 1.0 - l1 - l2;
                if l0 < 0.0 || l1 < 0.0 || l2 < 0.0 {
                    continue;
                }
                let z = l0 * q[0][2] + l1 * q[1][2] + l2 * q[2][2];
                let i = y * self.w + x;
                if z > self.depth[i] {
                    self.depth[i] = z;
                    self.what[i] = label;
                    self.tri[i] = id;
                }
            }
        }
    }

    /// the pixels showing `what`, split by the caruncle's zone: (outside, inside)
    pub fn mask(&self, what: Px) -> (Vec<bool>, Vec<bool>) {
        let r = CARUNCLE_M / self.px;
        let mut out = vec![false; self.what.len()];
        let mut car = vec![false; self.what.len()];
        for (i, &x) in self.what.iter().enumerate() {
            if x != what {
                continue;
            }
            let (px, py) = ((i % self.w) as f64 + 0.5, (i / self.w) as f64 + 0.5);
            if (px - self.corner[0]).hypot(py - self.corner[1]) < r {
                car[i] = true;
            } else {
                out[i] = true;
            }
        }
        (out, car)
    }

    /// a mask's widest place (m): twice the furthest pixel's distance from the mask's edge (3-4 chamfer)
    pub fn width(&self, m: &[bool]) -> f64 {
        if !m.iter().any(|&x| x) {
            return 0.0;
        }
        let w = self.w;
        let big = u32::MAX / 2;
        let mut d: Vec<u32> = m.iter().map(|&x| if x { big } else { 0 }).collect();
        for y in 0..w {
            for x in 0..w {
                let i = y * w + x;
                if d[i] == 0 {
                    continue;
                }
                let mut v = d[i];
                let at = |xx: isize, yy: isize, d: &Vec<u32>| -> u32 {
                    if xx < 0 || yy < 0 || xx >= w as isize || yy >= w as isize { 0 } else { d[yy as usize * w + xx as usize] }
                };
                let (xi, yi) = (x as isize, y as isize);
                v = v.min(at(xi - 1, yi, &d) + 3).min(at(xi, yi - 1, &d) + 3).min(at(xi - 1, yi - 1, &d) + 4).min(at(xi + 1, yi - 1, &d) + 4);
                d[i] = v;
            }
        }
        let mut most = 0u32;
        for y in (0..w).rev() {
            for x in (0..w).rev() {
                let i = y * w + x;
                if d[i] == 0 {
                    continue;
                }
                let mut v = d[i];
                let at = |xx: isize, yy: isize, d: &Vec<u32>| -> u32 {
                    if xx < 0 || yy < 0 || xx >= w as isize || yy >= w as isize { 0 } else { d[yy as usize * w + xx as usize] }
                };
                let (xi, yi) = (x as isize, y as isize);
                v = v.min(at(xi + 1, yi, &d) + 3).min(at(xi, yi + 1, &d) + 3).min(at(xi + 1, yi + 1, &d) + 4).min(at(xi - 1, yi + 1, &d) + 4);
                d[i] = v;
                most = most.max(v);
            }
        }
        // a lone pixel is 3 from the edge: one pixel wide; a strip k pixels from its edge at its middle, 2k - 1
        if most == 0 {
            return 0.0;
        }
        (2.0 * most as f64 / 3.0 - 1.0).max(1.0) * self.px
    }

    pub fn count(m: &[bool]) -> usize {
        m.iter().filter(|&&x| x).count()
    }
}

/// one eye at one expression, over the five views: the worst of each measure
#[derive(Clone, Copy, Debug, Default)]
pub struct Seal {
    /// the socket's widest gap outside the caruncle's zone (m), and its view
    pub socket: f64,
    pub socket_view: usize,
    /// the widest within the caruncle's zone (m)
    pub caruncle: f64,
    pub caruncle_view: usize,
    /// the widest patch of back faces seen within the eyeball's radius of its centre (m: a fold, or a hole to the
    /// head's inside; a pixel's sliver along a silhouette is the rasteriser's), and its view
    pub back: f64,
    pub back_view: usize,
    /// a closed eye: the widest eyeball seen (m; 0 when the eye is open)
    pub closed: f64,
    pub closed_view: usize,
    /// poke-through (m)
    pub poke: f64,
    /// the eyeball seen from the front (mm²): the aperture, for the report
    pub aperture: f64,
}

/// the seal of one eye at positions `p`; `closed` when the eye's blink is at 1
pub fn seal(f: &Face, p: &[f32], side: usize, closed: bool) -> Seal {
    let mut s = Seal { poke: f.poke(p, side), ..Seal::default() };
    for k in 0..VIEWS.len() {
        let img = f.draw(p, side, k);
        let (lin, car) = img.mask(Px::Lining);
        let (wl, wc) = (img.width(&lin), img.width(&car));
        if wl > s.socket {
            (s.socket, s.socket_view) = (wl, k);
        }
        if wc > s.caruncle {
            (s.caruncle, s.caruncle_view) = (wc, k);
        }
        // (the eye's own: within its radius of its centre, seen; a fold further out, on a cheek, is the shapes' and not
        // the seal's)
        let (b0, b1) = img.mask(Px::Back);
        let (h, r) = (img.w as f64 / 2.0, f.eyes[side][3] / img.px);
        let all: Vec<bool> = b0
            .iter()
            .zip(&b1)
            .enumerate()
            .map(|(i, (a, b))| (*a || *b) && ((i % img.w) as f64 + 0.5 - h).hypot((i / img.w) as f64 + 0.5 - h) < r)
            .collect();
        let wb = img.width(&all);
        if wb > s.back {
            (s.back, s.back_view) = (wb, k);
        }
        let (e0, e1) = img.mask(Px::Eyeball);
        if k == 0 {
            s.aperture = (Image::count(&e0) + Image::count(&e1)) as f64 * img.px * img.px * 1e6;
        }
        if closed {
            let all: Vec<bool> = e0.iter().zip(&e1).map(|(a, b)| *a || *b).collect();
            let we = img.width(&all);
            if we > s.closed {
                (s.closed, s.closed_view) = (we, k);
            }
        }
    }
    s
}

/// the looks from load_expressions' answer
pub fn looks(answer: &str) -> Vec<Look> {
    let a = json::parse(answer).unwrap();
    a.get("looks")
        .unwrap()
        .arr()
        .unwrap()
        .iter()
        .map(|l| Look {
            shape: l.get("shape").and_then(Json::num).unwrap() as usize,
            eye: if l.get("eye").and_then(Json::str) == Some("l") { 0 } else { 1 },
            yaw: l.get("yawDeg").and_then(Json::num).unwrap() as f32,
            pitch: l.get("pitchDeg").and_then(Json::num).unwrap() as f32,
        })
        .collect()
}
