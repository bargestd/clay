//! What a thing goes to pieces as: the cells round scattered points (a Voronoi cut), each a solid with flat faces, cut from
//! the thing's own shape. Where the points lie and how they are stretched is what makes one material's pieces unlike
//! another's: shards crowd round the blow in glass, lumps are even in block, splinters run along the grain in wood, a
//! bottle's or a tank's are cut from its wall and bent round it. The same blow and seed always break the same way.
use rapier3d::prelude::Vector;

#[derive(Clone, Copy)]
pub struct Dice(pub u32);
impl Dice {
    pub fn f(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        ((t ^ (t >> 14)) >> 8) as f32 / 16_777_216.0
    }
    /// -1 .. 1
    pub fn s(&mut self) -> f32 { self.f() * 2.0 - 1.0 }
}

/// a face: its corners in order (from outside, anticlockwise), and whether it is a broken one
#[derive(Clone)]
pub struct Face { pub p: Vec<Vector>, pub cut: bool }
#[derive(Clone)]
pub struct Solid { pub f: Vec<Face> }

impl Solid {
    pub fn cuboid(h: Vector) -> Solid {
        let v = |x: f32, y: f32, z: f32| Vector::new(x * h.x, y * h.y, z * h.z);
        let f = |p: [Vector; 4]| Face { p: p.to_vec(), cut: false };
        Solid { f: vec![
            f([v(1., -1., -1.), v(1., 1., -1.), v(1., 1., 1.), v(1., -1., 1.)]), f([v(-1., -1., -1.), v(-1., -1., 1.), v(-1., 1., 1.), v(-1., 1., -1.)]),
            f([v(-1., 1., -1.), v(-1., 1., 1.), v(1., 1., 1.), v(1., 1., -1.)]), f([v(-1., -1., -1.), v(1., -1., -1.), v(1., -1., 1.), v(-1., -1., 1.)]),
            f([v(-1., -1., 1.), v(1., -1., 1.), v(1., 1., 1.), v(-1., 1., 1.)]), f([v(-1., -1., -1.), v(-1., 1., -1.), v(1., 1., -1.), v(1., -1., -1.)]),
        ] }
    }
    /// an upright round of `n` sides: its radii at the foot and the top, half its height
    pub fn round(r0: f32, r1: f32, h: f32, n: usize) -> Solid {
        let at = |k: usize, r: f32, y: f32| { let a = k as f32 / n as f32 * std::f32::consts::TAU; Vector::new(a.cos() * r, y, -a.sin() * r) };
        let mut f: Vec<Face> = (0..n).map(|k| Face { p: vec![at(k, r0, -h), at(k + 1, r0, -h), at(k + 1, r1, h), at(k, r1, h)], cut: false }).collect();
        f.push(Face { p: (0..n).map(|k| at(k, r1, h)).collect(), cut: false });
        f.push(Face { p: (0..n).rev().map(|k| at(k, r0, -h)).collect(), cut: false });
        Solid { f }
    }
    /// what of it lies on the side of the plane where `n . x <= d`, closed with a broken face
    pub fn clip(&mut self, n: Vector, d: f32) {
        const EPS: f32 = 1e-6;
        let mut rim: Vec<Vector> = vec![];
        let mut any = false;
        for f in self.f.iter_mut() {
            let k = f.p.len();
            let mut out = Vec::with_capacity(k + 1);
            for i in 0..k {
                let (a, b) = (f.p[i], f.p[(i + 1) % k]);
                let (da, db) = (n.dot(a) - d, n.dot(b) - d);
                if da <= EPS { out.push(a); } else { any = true; }
                if (da > EPS && db < -EPS) || (da < -EPS && db > EPS) {
                    let c = a + (b - a) * (da / (da - db));
                    out.push(c);
                    rim.push(c);
                } else if da.abs() <= EPS { rim.push(a); }
            }
            f.p = out;
        }
        self.f.retain(|f| f.p.len() >= 3);
        if !any || rim.len() < 3 || self.f.is_empty() { return; }
        // (the cut's corners in order round their middle)
        let mid = rim.iter().fold(Vector::ZERO, |s, p| s + *p) / rim.len() as f32;
        let u = (if n.x.abs() < 0.7 { Vector::X } else { Vector::Y }).cross(n).normalize();
        let w = n.cross(u);
        rim.sort_by(|a, b| { let g = |p: &Vector| { let q = *p - mid; q.dot(w).atan2(q.dot(u)) }; g(a).total_cmp(&g(b)) });
        rim.dedup_by(|a, b| (*a - *b).length_squared() < 1e-10);
        if rim.len() > 2 && (rim[0] - rim[rim.len() - 1]).length_squared() < 1e-10 { rim.pop(); }
        if rim.len() >= 3 { self.f.push(Face { p: rim, cut: true }); }
    }
    /// its volume and its middle
    pub fn weigh(&self) -> (f32, Vector) {
        let o = self.f.iter().flat_map(|f| f.p.iter()).fold((Vector::ZERO, 0.0), |s, p| (s.0 + *p, s.1 + 1.0));
        let o = o.0 / f32::max(o.1, 1.0);
        let (mut v, mut c) = (0.0, Vector::ZERO);
        for f in &self.f {
            for k in 1..f.p.len() - 1 {
                let (a, b, e) = (f.p[0] - o, f.p[k] - o, f.p[k + 1] - o);
                let t = a.dot(b.cross(e)) / 6.0;
                v += t;
                c += (a + b + e) * (t * 0.25);
            }
        }
        if v.abs() < 1e-12 { (0.0, o) } else { (v, o + c / v) }
    }
    pub fn points(&self) -> Vec<Vector> {
        let mut out: Vec<Vector> = vec![];
        for p in self.f.iter().flat_map(|f| f.p.iter()) { if !out.iter().any(|q| (*q - *p).length_squared() < 1e-9) { out.push(*p); } }
        out
    }
}

/// how the points are scattered
#[derive(Clone, Copy, PartialEq)]
pub enum Cut { Lumps, Shards, Splinters, Crumbs }

/// `n` pieces of `s`, struck at `at` (its own axes), `h` half its extents
pub fn cut(s: &Solid, h: Vector, at: Vector, n: usize, how: Cut, dice: &mut Dice) -> Vec<Solid> {
    if n < 2 { return vec![s.clone()]; }
    let axes = [h.x, h.y, h.z];
    let (mut long, mut thin) = (0, 0);
    for k in 1..3 { if axes[k] > axes[long] { long = k; } if axes[k] < axes[thin] { thin = k; } }
    let big = axes[long];
    // (the pieces' shape: distances along the grain count for less, so cells grow long that way)
    let mut m = [1.0f32; 3];
    if how == Cut::Splinters { m[long] = 0.02; }
    let flat = axes[thin] < big * 0.2;
    let reach = big * 0.9;
    let mut pts: Vec<Vector> = Vec::with_capacity(n);
    for k in 0..n {
        let mut p = [0.0f32; 3];
        for a in 0..3 { p[a] = axes[a] * dice.s() * 0.98; }
        // (glass: most of the points crowd round where it was struck; the rest a few at a time)
        let near = match how { Cut::Shards => 0.75, Cut::Lumps => 0.45, Cut::Crumbs => 0.25, Cut::Splinters => 0.55 };
        if k > 0 && (k as f32) < n as f32 * near {
            let e = [at.x, at.y, at.z];
            for a in 0..3 {
                let q = dice.s();
                p[a] = (e[a] + q.abs().powf(1.6) * q.signum() * reach).clamp(-axes[a] * 0.98, axes[a] * 0.98);
            }
        }
        if flat && (how != Cut::Lumps || axes[thin] < big * 0.1) { p[thin] = 0.0; }
        pts.push(Vector::new(p[0], p[1], p[2]));
    }
    let mul = |v: Vector| Vector::new(v.x * m[0], v.y * m[1], v.z * m[2]);
    let mut out = Vec::with_capacity(n);
    for (i, a) in pts.iter().enumerate() {
        let mut c = s.clone();
        for (j, b) in pts.iter().enumerate() {
            if i == j { continue; }
            let g = mul(*b - *a);
            let l = g.length();
            if l < 1e-6 { continue; }
            c.clip(g / l, 0.5 * (b.dot(mul(*b)) - a.dot(mul(*a))) / l);
            if c.f.is_empty() { break; }
        }
        if c.f.len() >= 4 { out.push(c); }
    }
    out
}

/// a hole knocked in a plate: its points lie `inner` (of the angle, and how far the edge is that way) from where it was struck,
/// on `n` rays. What stays round it, and what falls out of it
pub fn star(h: Vector, at: Vector, n: usize, dice: &mut Dice, mut inner: impl FnMut(usize, f32, &mut Dice) -> f32) -> (Vec<Solid>, Vec<Solid>) {
    let e = [h.x, h.y, h.z];
    let t = if e[0] <= e[1] && e[0] <= e[2] { 0 } else if e[1] <= e[2] { 1 } else { 2 };
    let (u, v) = ((t + 1) % 3, (t + 2) % 3);
    let a = [at.x, at.y, at.z];
    let c = [a[u].clamp(-e[u] * 0.92, e[u] * 0.92), a[v].clamp(-e[v] * 0.92, e[v] * 0.92)];
    let way = |x: f32, y: f32| { let mut o = [0.0f32; 3]; o[u] = x; o[v] = y; Vector::new(o[0], o[1], o[2]) };
    let mid = way(c[0], c[1]);
    let turn = std::f32::consts::TAU / n as f32;
    let rays: Vec<(f32, f32)> = (0..n).map(|k| {
        let g = (k as f32 + dice.s() * 0.28) * turn;
        let far = |d: f32, c: f32, e: f32| if d.abs() < 1e-4 { 1e3 } else { (e * d.signum() - c) / d };
        let edge = far(g.cos(), c[0], e[u]).min(far(g.sin(), c[1], e[v]));
        (g, inner(k, edge, dice).max(0.01))
    }).collect();
    let (mut stay, mut out) = (vec![], vec![]);
    for k in 0..n {
        let ((g, r), (q, w)) = (rays[k], rays[(k + 1) % n]);
        let mut s = Solid::cuboid(h);
        let (l, m) = (way(g.sin(), -g.cos()), way(-q.sin(), q.cos()));
        s.clip(l, l.dot(mid));
        if !s.f.is_empty() { s.clip(m, m.dot(mid)); }
        if s.f.is_empty() { continue; }
        let (p, z) = (mid + way(g.cos(), g.sin()) * r, mid + way(q.cos(), q.sin()) * w);
        let d = z - p;
        let mut o = way(d.dot(way(0.0, 1.0)), -d.dot(way(1.0, 0.0))).normalize_or(Vector::Y);
        if o.dot(p - mid) < 0.0 { o = -o; }
        let mut i = s.clone();
        s.clip(-o, -o.dot(p));
        i.clip(o, o.dot(p));
        if s.f.len() >= 4 { stay.push(s); }
        if i.f.len() >= 4 { out.push(i); }
    }
    (stay, out)
}

/// a round's wall in pieces: cut flat, as it would unroll, and bent round; its foot a piece of its own
pub fn cut_shell(r0: f32, r1: f32, h: f32, t: f32, at: Vector, n: usize, dice: &mut Dice) -> Vec<Solid> {
    let r = (r0 + r1) * 0.5;
    let half = Vector::new(std::f32::consts::PI * r, h, t * 0.5);
    let a = (-at.z).atan2(at.x);
    let mut out = vec![];
    // (eight staves at the least, or a piece's face would cut the corner)
    // (six for what is tall and narrow, a vase: each is cut across as well, or it would go into planks)
    let tall = h / (half.x / 6.0 * 1.6);
    let staves = if tall > 1.5 { 6 } else { 8 };
    let w = half.x / staves as f32;
    let per = (n / staves).max(if tall > 1.5 { (tall + 0.5) as usize } else { 1 }).min(4);
    for k in 0..staves {
        let mid = -half.x + w * (2 * k + 1) as f32;
        let hs = Vector::new(w, h, half.z);
        for mut c in cut(&Solid::cuboid(hs), hs, Vector::new((a * r - mid).clamp(-w, w), at.y, 0.0), per + (dice.f() * 1.6) as usize, Cut::Crumbs, dice) {
            for p in c.f.iter_mut().flat_map(|f| f.p.iter_mut()) {
                let (g, y) = ((p.x + mid) / r, p.y);
                let rr = r0 + (r1 - r0) * (y / h * 0.5 + 0.5) + p.z - half.z;
                *p = Vector::new(g.cos() * rr, y, -g.sin() * rr);
            }
            out.push(c);
        }
    }
    let mut foot = Solid::round(r0 - t, r0 - t, t * 0.5, 10);
    for p in foot.f.iter_mut().flat_map(|f| f.p.iter_mut()) { p.y -= h - t * 0.5; }
    out.push(foot);
    out
}

/// a hollow box in pieces: each of its six walls cut by itself
pub fn cut_box(h: Vector, t: f32, at: Vector, n: usize, dice: &mut Dice) -> Vec<Solid> {
    let mut out = vec![];
    for a in 0..3 {
        for s in [-1.0f32, 1.0] {
            let mut hs = [h.x, h.y, h.z];
            let mut o = [0.0f32; 3];
            o[a] = s * (hs[a] - t * 0.5);
            hs[a] = t * 0.5;
            for b in 0..a { hs[b] = (hs[b] - t).max(t); }
            let (hs, o) = (Vector::new(hs[0], hs[1], hs[2]), Vector::new(o[0], o[1], o[2]));
            for mut c in cut(&Solid::cuboid(hs), hs, at - o, (n / 6).max(1), Cut::Shards, dice) {
                for p in c.f.iter_mut().flat_map(|f| f.p.iter_mut()) { *p += o; }
                out.push(c);
            }
        }
    }
    out
}
