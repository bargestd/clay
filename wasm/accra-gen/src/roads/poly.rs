//! Polygons as the road generators handle them (src/gen/roads.ts, Rust since 20 Dec 2026, bit for bit: tools/terrain/
//! portcheck.mjs): rings end to end, what is inside them, convex pieces clipped by lines, and a triangulation merged
//! into convex pieces.
use accra_ground::drape::Pieces;
use earcut::Earcut;

/// JavaScript's Math.min and Math.max for numbers that are numbers
#[inline(always)]
pub fn lo(a: f64, b: f64) -> f64 { if b < a { b } else { a } }
#[inline(always)]
pub fn hi(a: f64, b: f64) -> f64 { if b > a { b } else { a } }

pub const NO_BOX: [f64; 4] = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];

/// the box of points (x, y pairs)
pub fn box_of(p: &[f64]) -> [f64; 4] { grow(NO_BOX, p) }
pub fn grow(mut b: [f64; 4], p: &[f64]) -> [f64; 4] {
    for q in p.chunks_exact(2) {
        if q[0] < b[0] { b[0] = q[0]; }
        if q[0] > b[2] { b[2] = q[0]; }
        if q[1] < b[1] { b[1] = q[1]; }
        if q[1] > b[3] { b[3] = q[1]; }
    }
    b
}

/// rings as they are staged: how many, how many numbers each has, then the numbers; the place after them
#[derive(Clone, Copy)]
pub struct Rings<'a> { pub len: &'a [f64], pub v: &'a [f64] }
impl<'a> Rings<'a> {
    pub fn read(a: &'a [f64], k: &mut usize) -> Rings<'a> {
        let n = a[*k] as usize;
        let len = &a[*k + 1..*k + 1 + n];
        let total: usize = len.iter().map(|l| *l as usize).sum();
        let s = *k + 1 + n;
        *k = s + total;
        Rings { len, v: &a[s..s + total] }
    }
    pub fn each(&self) -> impl Iterator<Item = &'a [f64]> + 'a {
        let (len, v) = (self.len, self.v);
        let mut at = 0;
        len.iter().map(move |l| { let a = at; at += *l as usize; &v[a..at] })
    }
    pub fn first(&self) -> &'a [f64] { &self.v[..self.len[0] as usize] }
}

/// whether (x, y) is inside rings (even-odd)
pub fn in_rings(x: f64, y: f64, r: Rings) -> bool {
    let mut inside = false;
    for r in r.each() { in_ring(x, y, r, &mut inside); }
    inside
}
#[inline]
fn in_ring(x: f64, y: f64, r: &[f64], inside: &mut bool) {
    let n = r.len() / 2;
    if n == 0 { return; }
    let (mut xj, mut yj) = (r[2 * n - 2], r[2 * n - 1]);
    for q in r.chunks_exact(2) {
        let (xi, yi) = (q[0], q[1]);
        if (yi > y) != (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi { *inside = !*inside; }
        xj = xi;
        yj = yi;
    }
}

/// rings held, their edges in bands of y, so "is it inside" asks those of one band
#[derive(Default)]
pub struct Area {
    pub id: f64,
    pub bb: [f64; 4],
    /// the rings as they were staged (Rings)
    raw: Vec<f64>,
    /// every edge: its end and its start, as in_ring pairs them
    e: Vec<[f64; 4]>,
    start: Vec<u32>,
    list: Vec<u32>,
    inv: f64,
}
const BAND: f64 = 4.0;
impl Area {
    /// `bb`: the box it answers in (the outer ring's, or every ring's: as the caller's own list had it)
    pub fn new(id: f64, r: Rings, bb: [f64; 4]) -> Area {
        let mut e = Vec::with_capacity(r.v.len() / 2);
        for r in r.each() {
            let n = r.len() / 2;
            if n == 0 { continue; }
            let mut j = n - 1;
            for i in 0..n { e.push([r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1]]); j = i; }
        }
        let h = (bb[3] - bb[1]).max(0.0);
        let nb = if h.is_finite() { ((h / BAND) as usize + 1).min(256) } else { 1 };
        let inv = if h > 0.0 && h.is_finite() { nb as f64 / h } else { 0.0 };
        let mut raw = Vec::with_capacity(1 + r.len.len() + r.v.len());
        raw.push(r.len.len() as f64);
        raw.extend_from_slice(r.len);
        raw.extend_from_slice(r.v);
        let mut a = Area { id, bb, raw, e, start: vec![0; nb + 1], list: Vec::new(), inv };
        for q in &a.e { let (p, r) = a.span(q); for b in p..=r { a.start[b + 1] += 1; } }
        for b in 0..nb { a.start[b + 1] += a.start[b]; }
        a.list = vec![0; a.start[nb] as usize];
        let mut at = a.start.clone();
        for k in 0..a.e.len() {
            let (p, r) = a.span(&a.e[k]);
            for b in p..=r { a.list[at[b] as usize] = k as u32; at[b] += 1; }
        }
        a
    }
    #[inline]
    fn band(&self, y: f64) -> usize { (((y - self.bb[1]) * self.inv) as usize).min(self.start.len() - 2) }
    fn span(&self, q: &[f64; 4]) -> (usize, usize) { (self.band(lo(q[1], q[3])), self.band(hi(q[1], q[3]))) }
    #[inline]
    pub fn out_of_box(&self, x: f64, y: f64) -> bool { x < self.bb[0] || x > self.bb[2] || y < self.bb[1] || y > self.bb[3] }
    pub fn holds(&self, x: f64, y: f64) -> bool {
        let b = self.band(y);
        let mut inside = false;
        for &k in &self.list[self.start[b] as usize..self.start[b + 1] as usize] {
            let [xi, yi, xj, yj] = self.e[k as usize];
            if (yi > y) != (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi { inside = !inside; }
        }
        inside
    }
    pub fn rings(&self) -> Rings<'_> { Rings::read(&self.raw, &mut 0) }
    pub fn edges(&self) -> &[[f64; 4]] { &self.e }
}

/// a list of areas, each by its box first
#[derive(Default)]
pub struct Areas { pub a: Vec<Area> }
impl Areas {
    pub fn at(&self, x: f64, y: f64, but: f64) -> bool { self.a.iter().any(|a| a.id != but && !a.out_of_box(x, y) && a.holds(x, y)) }
}

/// the part of a convex polygon (x, y pairs) where nx * x + ny * y <= c, added to `out`
#[inline]
pub fn clip(p: &[f64], nx: f64, ny: f64, c: f64, out: &mut Vec<f64>) {
    let n = p.len() / 2;
    if n == 0 { return; }
    let f0 = nx * p[0] + ny * p[1] - c;
    let mut fi = f0;
    for i in 0..n {
        let j = if i + 1 == n { 0 } else { i + 1 };
        let fj = if j == 0 { f0 } else { nx * p[2 * j] + ny * p[2 * j + 1] - c };
        if fi <= 0.0 { out.extend_from_slice(&[p[2 * i], p[2 * i + 1]]); }
        if (fi < 0.0 && fj > 0.0) || (fi > 0.0 && fj < 0.0) {
            let t = fi / (fi - fj);
            out.extend_from_slice(&[p[2 * i] + (p[2 * j] - p[2 * i]) * t, p[2 * i + 1] + (p[2 * j + 1] - p[2 * i + 1]) * t]);
        }
        fi = fj;
    }
}

/// which side of a line a convex polygon was found on
#[derive(PartialEq, Clone, Copy)]
pub enum Side { Under, Over, Both }

/// both parts of a convex polygon at once: where nx * x + ny * y <= c added to `under`, where >= c to `over`, the same
/// numbers as two `clip`s (the second's every value is the first's negated). Wholly on one side: neither is touched
pub fn split(p: &[f64], nx: f64, ny: f64, c: f64, at: &mut Vec<f64>, under: &mut Vec<f64>, over: &mut Vec<f64>) -> Side {
    let (mut neg, mut pos) = (true, true);
    at.clear();
    at.extend(p.chunks_exact(2).map(|q| { let f = nx * q[0] + ny * q[1] - c; neg &= f < 0.0; pos &= f > 0.0; f }));
    if neg { return Side::Under; }
    if pos { return Side::Over; }
    let n = at.len();
    for i in 0..n {
        let j = if i + 1 == n { 0 } else { i + 1 };
        let (fi, fj) = (at[i], at[j]);
        if fi <= 0.0 { under.extend_from_slice(&[p[2 * i], p[2 * i + 1]]); }
        if fi >= 0.0 { over.extend_from_slice(&[p[2 * i], p[2 * i + 1]]); }
        if (fi < 0.0 && fj > 0.0) || (fi > 0.0 && fj < 0.0) {
            let t = fi / (fi - fj);
            let q = [p[2 * i] + (p[2 * j] - p[2 * i]) * t, p[2 * i + 1] + (p[2 * j + 1] - p[2 * i + 1]) * t];
            under.extend_from_slice(&q);
            over.extend_from_slice(&q);
        }
    }
    Side::Both
}
pub fn area(p: &[f64]) -> f64 {
    let n = p.len() / 2;
    let mut a = 0.0;
    for i in 0..n {
        let j = if i + 1 == n { 0 } else { i + 1 };
        a += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1];
    }
    a / 2.0
}

/// parameters in (0, 1) where the segment p0-p1 crosses the rings' edges, added to `out`
pub fn cross_t(x0: f64, y0: f64, x1: f64, y1: f64, a: &Area, out: &mut Vec<f64>) {
    let (dx, dy) = (x1 - x0, y1 - y0);
    // (an edge runs from its ring's corner before: Area keeps the corner it ends at first)
    for &[bx, by, ax, ay] in a.edges() {
        let (ex, ey) = (bx - ax, by - ay);
        let den = dx * ey - dy * ex;
        if den.abs() < 1e-12 { continue; }
        let t = ((ax - x0) * ey - (ay - y0) * ex) / den;
        let u = ((ax - x0) * dy - (ay - y0) * dx) / den;
        if t > 1e-6 && t < 1.0 - 1e-6 && (0.0..=1.0).contains(&u) { out.push(t); }
    }
}

const GONE: u32 = u32::MAX;

/// Rings cut into convex pieces: earcut, its triangles turned counter-clockwise (facing up), then Hertel-Mehlhorn:
/// diagonals dropped, longest first, where both end corners stay convex (roads.ts convexMerge, with why)
#[derive(Default)]
pub struct Convex {
    ear: Earcut<f64>,
    tris: Vec<u32>,
    holes: Vec<u32>,
    /// directed edges a -> b, in the order they came, and the polygon each is of now
    edge: Vec<(u32, u32)>,
    own: Vec<u32>,
    table: Vec<u32>,
    mask: usize,
    /// the polygons' corners end to end (a merged one is written anew at the end), and where each lies
    corner: Vec<u32>,
    poly: Vec<(u32, u32)>,
    diag: Vec<(u32, u32, f64)>,
}

impl Convex {
    #[inline]
    fn slot(&self, a: u32, b: u32) -> usize {
        let h = (a as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15) ^ (b as u64).wrapping_mul(0xc2b2_ae3d_27d4_eb4f);
        let mut k = (h >> 32) as usize & self.mask;
        loop {
            let e = self.table[k];
            if e == GONE || self.edge[e as usize] == (a, b) { return k; }
            k = (k + 1) & self.mask;
        }
    }
    fn set(&mut self, a: u32, b: u32, id: u32) {
        let k = self.slot(a, b);
        if self.table[k] == GONE {
            self.table[k] = self.edge.len() as u32;
            self.edge.push((a, b));
            self.own.push(id);
        } else { self.own[self.table[k] as usize] = id; }
    }
    #[inline]
    fn find(&self, a: u32, b: u32) -> Option<usize> { let e = self.table[self.slot(a, b)]; (e != GONE).then_some(e as usize) }

    /// the triangles of `rings` as earcut cuts them
    pub fn triangles(&mut self, rings: Rings) -> &[u32] {
        self.holes.clear();
        let mut at = 0u32;
        for (i, l) in rings.len.iter().enumerate() { if i > 0 { self.holes.push(at / 2); } at += *l as u32; }
        self.ear.earcut(rings.v.chunks_exact(2).map(|p| [p[0], p[1]]), &self.holes, &mut self.tris);
        &self.tris
    }
    /// the convex pieces of `rings`, into `out`
    pub fn cut(&mut self, rings: Rings, out: &mut Pieces) {
        let flat = rings.v;
        self.triangles(rings);
        let n = self.tris.len();
        self.edge.clear();
        self.own.clear();
        self.corner.clear();
        self.poly.clear();
        self.diag.clear();
        // (every edge of every merged polygon is one of the triangles')
        let want = (n * 2).next_power_of_two().max(16);
        self.table.clear();
        self.table.resize(want, GONE);
        self.mask = want - 1;
        let (px, py) = (|i: u32| flat[2 * i as usize], |i: u32| flat[2 * i as usize + 1]);
        for t in 0..n / 3 {
            let (a, b, d) = (self.tris[3 * t], self.tris[3 * t + 1], self.tris[3 * t + 2]);
            let ccw = (px(b) - px(a)) * (py(d) - py(a)) - (py(b) - py(a)) * (px(d) - px(a)) >= 0.0;
            let p = if ccw { [a, b, d] } else { [a, d, b] };
            self.poly.push((self.corner.len() as u32, 3));
            self.corner.extend_from_slice(&p);
            for i in 0..3 { self.set(p[i], p[(i + 1) % 3], t as u32); }
        }
        for k in 0..self.edge.len() {
            let (a, b) = self.edge[k];
            if a < b && self.find(b, a).is_some() {
                let (dx, dy) = (px(a) - px(b), py(a) - py(b));
                self.diag.push((a, b, dx * dx + dy * dy));
            }
        }
        accra_ground::small::sort(&mut self.diag, |x, y| y.2 < x.2);
        let turn = |o: u32, a: u32, b: u32| (px(a) - px(o)) * (py(b) - py(a)) - (py(a) - py(o)) * (px(b) - px(a));
        for d in 0..self.diag.len() {
            let (a, b, _) = self.diag[d];
            let (Some(ea), Some(eb)) = (self.find(a, b), self.find(b, a)) else { continue };
            let (pi, qi) = (self.own[ea], self.own[eb]);
            if pi == GONE || qi == GONE || pi == qi { continue; }
            let ((ps, pn), (qs, qn)) = (self.poly[pi as usize], self.poly[qi as usize]);
            let (ps, pn, qs, qn) = (ps as usize, pn as usize, qs as usize, qn as usize);
            // P runs ... a, b ...; Q runs ... b, a ...: the union is P from b round to a, then Q from a round to b
            let ia = self.corner[ps..ps + pn].iter().position(|&v| v == a);
            let jb = self.corner[qs..qs + qn].iter().position(|&v| v == b);
            let (ia, jb) = (ia.map_or(0, |i| i + 1) % pn, jb.map_or(0, |i| i + 1) % qn);
            let p = |i: usize| self.corner[ps + (ia + i) % pn];
            let q = |i: usize| self.corner[qs + (jb + i) % qn];
            if p(0) != b || p(pn - 1) != a || q(0) != a || q(qn - 1) != b { continue; }
            if turn(p(pn - 2), a, q(1)) < -1e-9 || turn(q(qn - 2), b, p(1)) < -1e-9 { continue; }
            let s = self.corner.len();
            for i in 0..pn { let v = self.corner[ps + (ia + i) % pn]; self.corner.push(v); }
            for i in 1..qn - 1 { let v = self.corner[qs + (jb + i) % qn]; self.corner.push(v); }
            let m = self.corner.len() - s;
            self.poly[pi as usize] = (s as u32, m as u32);
            self.poly[qi as usize].1 = 0;
            self.own[ea] = GONE;
            self.own[eb] = GONE;
            for i in 0..m {
                let (u, v) = (self.corner[s + i], self.corner[s + (i + 1) % m]);
                self.set(u, v, pi);
            }
        }
        for &(s, n) in &self.poly {
            if n == 0 { continue; }
            for &i in &self.corner[s as usize..(s + n) as usize] { out.v.extend_from_slice(&[px(i), py(i)]); }
            out.close();
        }
    }
}
