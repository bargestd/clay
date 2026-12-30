//! A car's skin: one smooth surface given by a formula, cut into triangles only as fine as it needs, then cut again along
//! the edge of every window, door, stripe and field of paint. An edge is split by what lies along that edge alone, so the
//! two triangles beside it always agree and nothing cracks; the cuts are where a shape's distance is nought, so an edge of
//! paint or glass is as sharp as its outline at every level.
use crate::solid::{add, cross, dot, mul, sub, unit, Solid, V3};
use std::hash::{BuildHasherDefault, Hasher};

/// (the keys are pairs of small numbers: one multiply each, not the library's keyed hash)
#[derive(Default)]
pub struct Quick(u64);
impl Hasher for Quick {
    fn finish(&self) -> u64 { self.0 ^ self.0 >> 29 }
    fn write(&mut self, b: &[u8]) { for &x in b { self.write_u32(x as u32); } }
    fn write_u8(&mut self, x: u8) { self.write_u32(x as u32); }
    fn write_u32(&mut self, x: u32) { self.0 = (self.0.rotate_left(5) ^ x as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15); }
}
type HashMap<K, V> = std::collections::HashMap<K, V, BuildHasherDefault<Quick>>;

pub trait Surface { fn at(&self, u: f32, v: f32) -> V3; fn normal(&self, u: f32, v: f32) -> V3; }
/// how far a place on the surface is outside a shape (inside: less than nought), metres
pub type Shape<'a> = Box<dyn Fn(V3) -> f32 + 'a>;

#[derive(Clone, Copy)]
pub struct Tri { pub v: [u32; 3], pub id: u8, pub part: u8 }
pub struct Skin<'a> { pub s: &'a dyn Surface, pub uv: Vec<[f32; 2]>, pub p: Vec<V3>, pub t: Vec<Tri> }

fn key(a: u32, b: u32) -> (u32, u32) { if a < b { (a, b) } else { (b, a) } }

impl<'a> Skin<'a> {
    /// a grid over the surface, its lines at `us` and `vs`
    pub fn grid(s: &'a dyn Surface, us: &[f32], vs: &[f32], id: u8) -> Self {
        let mut k = Skin { s, uv: vec![], p: vec![], t: vec![] };
        for &v in vs { for &u in us { k.vert([u, v]); } }
        let w = us.len() as u32;
        for j in 0..vs.len() as u32 - 1 { for i in 0..w - 1 {
            let a = j * w + i;
            k.t.push(Tri { v: [a, a + 1, a + w + 1], id, part: 0 }); k.t.push(Tri { v: [a, a + w + 1, a + w], id, part: 0 });
        } }
        k
    }
    fn vert(&mut self, uv: [f32; 2]) -> u32 { self.uv.push(uv); self.p.push(self.s.at(uv[0], uv[1])); self.p.len() as u32 - 1 }
    fn mid(&self, a: u32, b: u32, t: f32) -> [f32; 2] { let (a, b) = (self.uv[a as usize], self.uv[b as usize]); [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }

    /// split till no edge is further than `tol` from the surface, nor any shape's outline further than `edge` from the cut it will get
    pub fn refine(&mut self, shapes: &[Shape], tol: f32, edge: f32) {
        let mut f: Vec<Vec<f32>> = self.p.iter().map(|&p| shapes.iter().map(|s| s(p)).collect()).collect();
        for _ in 0..16 {
            let mut cut: HashMap<(u32, u32), u32> = HashMap::default();
            let mut seen: HashMap<(u32, u32), ()> = HashMap::default();
            for k in 0..self.t.len() { let t = self.t[k].v; for e in 0..3 {
                let (a, b) = (t[e], t[(e + 1) % 3]);
                if seen.insert(key(a, b), ()).is_some() { continue; }
                let (pa, pb) = (self.p[a as usize], self.p[b as usize]);
                let d = sub(pb, pa); let len = dot(d, d).sqrt();
                if len < edge * 1.5 { continue; }
                let uv = self.mid(a, b, 0.5); let m = self.s.at(uv[0], uv[1]);
                let off = sub(m, mul(add(pa, pb), 0.5));
                let fm: Vec<f32> = shapes.iter().map(|s| s(m)).collect();
                let bent = dot(off, off).sqrt() > tol || fm.iter().enumerate().any(|(i, &x)| {
                    let (x0, x1) = (f[a as usize][i], f[b as usize][i]);
                    x.abs().min(x0.abs()).min(x1.abs()) < len * 0.5 && (x - 0.5 * (x0 + x1)).abs() > edge });
                if bent { let n = self.vert(uv); f.push(fm); cut.insert(key(a, b), n); }
            } }
            if cut.is_empty() { return; }
            let mut out = Vec::with_capacity(self.t.len() * 2);
            for q in &self.t {
                let v = q.v;
                let m = [0, 1, 2].map(|e| cut.get(&key(v[e], v[(e + 1) % 3])).copied());
                let mut put = |a, b, c| out.push(Tri { v: [a, b, c], ..*q });
                match m.iter().flatten().count() {
                    0 => put(v[0], v[1], v[2]),
                    3 => { let [a, b, c] = m.map(|x| x.unwrap()); put(v[0], a, c); put(a, v[1], b); put(c, b, v[2]); put(a, b, c); }
                    1 => { let e = m.iter().position(|x| x.is_some()).unwrap(); let n = m[e].unwrap(); put(v[e], n, v[(e + 2) % 3]); put(n, v[(e + 1) % 3], v[(e + 2) % 3]); }
                    _ => { // (two: the corner between them off, the four-cornered rest in two)
                        let e = m.iter().position(|x| x.is_none()).unwrap(); let (a, b, c) = (v[e], v[(e + 1) % 3], v[(e + 2) % 3]);
                        let (n, o) = (m[(e + 1) % 3].unwrap(), m[(e + 2) % 3].unwrap());
                        put(n, c, o); put(a, b, n); put(a, n, o); }
                }
            }
            self.t = out;
        }
    }

    /// the triangles whose paint is in `of` cut along the shape's outline, what lies inside given the paint `to`
    pub fn cut(&mut self, f: &dyn Fn(V3) -> f32, of: &[u8], to: u8) { self.cut_part(f, of, to, None); }
    pub fn cut_part(&mut self, f: &dyn Fn(V3) -> f32, of: &[u8], to: u8, part: Option<u8>) {
        let mut d: Vec<f32> = self.p.iter().map(|&p| f(p)).collect();
        // (a corner a hair from the outline is on it: no slivers)
        for x in d.iter_mut() { if x.abs() < 2e-4 { *x = 0.0; } }
        let mut at: HashMap<(u32, u32), u32> = HashMap::default();
        let old = std::mem::take(&mut self.t);
        for q in old {
            if !of.contains(&q.id) { self.t.push(q); continue; }
            let inside = Tri { v: q.v, id: to, part: part.unwrap_or(q.part) };
            let s = q.v.map(|v| d[v as usize]);
            if s.iter().all(|&x| x <= 0.0) { self.t.push(inside); continue; }
            if s.iter().all(|&x| x >= 0.0) { self.t.push(q); continue; }
            let (mut a, mut b): (Vec<u32>, Vec<u32>) = (vec![], vec![]);
            for e in 0..3 {
                let (i, j) = (q.v[e], q.v[(e + 1) % 3]); let (x, y) = (d[i as usize], d[j as usize]);
                if x <= 0.0 { a.push(i); }
                if x >= 0.0 { b.push(i); }
                if x * y < 0.0 {
                    let n = match at.get(&key(i, j)) { Some(&n) => n, None => {
                        let (i, j) = key(i, j); let (mut lo, mut hi, mut fl, mut fh) = (0.0f32, 1.0f32, d[i as usize], d[j as usize]);
                        let mut t = fl / (fl - fh);
                        for _ in 0..4 { let uv = self.mid(i, j, t); let x = f(self.s.at(uv[0], uv[1])); if (x < 0.0) == (fl < 0.0) { lo = t; fl = x; } else { hi = t; fh = x; } if (fl - fh).abs() < 1e-7 { break; } t = lo + (hi - lo) * fl / (fl - fh); }
                        let uv = self.mid(i, j, t); let n = self.vert(uv); d.push(0.0); at.insert((i, j), n); n } };
                    a.push(n); b.push(n);
                }
            }
            for (l, tri) in [(a, inside), (b, q)] { for k in 1..l.len().max(2) - 1 { self.t.push(Tri { v: [l[0], l[k], l[k + 1]], ..tri }); } }
        }
    }

    /// the edges where a triangle for which `a` holds meets one for which `b` holds (or, `b` none, nothing), as the first runs them
    pub fn rim(&self, a: &dyn Fn(&Tri) -> bool, b: Option<&dyn Fn(&Tri) -> bool>) -> Vec<(u32, u32, Tri)> {
        let mut by: HashMap<(u32, u32), usize> = HashMap::default();
        for (k, t) in self.t.iter().enumerate() { for e in 0..3 { by.insert((t.v[e], t.v[(e + 1) % 3]), k); } }
        let mut out = vec![];
        for t in self.t.iter().filter(|t| a(t)) { for e in 0..3 {
            let (i, j) = (t.v[e], t.v[(e + 1) % 3]);
            let hit = match (by.get(&(j, i)), b) { (Some(&k), Some(b)) => b(&self.t[k]), (None, None) => true, _ => false };
            if hit { out.push((i, j, *t)); }
        } }
        out
    }

    /// the triangles for which `keep` holds into a solid, `lift` metres off the surface; `left`: a car's other side, y turned about
    pub fn lay(&self, out: &mut Solid, keep: &dyn Fn(&Tri) -> bool, lift: f32, left: bool) {
        let mut at: HashMap<(u32, u8, u8), u32> = HashMap::default();
        for t in self.t.iter().filter(|t| keep(t)) {
            let mut c = [0u32; 3];
            for k in 0..3 { let v = t.v[k]; c[k] = match at.get(&(v, t.id, t.part)) { Some(&n) => n, None => {
                let uv = self.uv[v as usize]; let n = self.s.normal(uv[0], uv[1]); let p = add(self.p[v as usize], mul(n, lift));
                let m = |q: V3| if left { q } else { [q[0], -q[1], q[2]] };
                out.part = t.part; let i = out.v(m(p), m(n), t.id, [0, 0]); at.insert((v, t.id, t.part), i); i } }; }
            if c[0] == c[1] || c[1] == c[2] || c[2] == c[0] { continue; }
            // (a sliver by a sharp turn can end up facing in: it is turned to face as its corners do)
            let [a, b, d] = [0, 1, 2].map(|k| self.p[t.v[k] as usize]); let nn = t.v.map(|v| { let q = self.uv[v as usize]; self.s.normal(q[0], q[1]) });
            let over = dot(cross(sub(b, a), sub(d, a)), add(nn[0], add(nn[1], nn[2]))) > 0.0;
            if left != over { out.tri(c[0], c[2], c[1]) } else { out.tri(c[0], c[1], c[2]) }
        }
        out.part = 0;
    }
    /// a lip from each edge, from `from` to `to` metres off the surface, facing the hole
    pub fn lip(&self, out: &mut Solid, rim: &[(u32, u32, Tri)], from: f32, to: f32, id: u8, left: bool) {
        for &(i, j, t) in rim {
            let (a, b) = (self.uv[i as usize], self.uv[j as usize]);
            let (na, nb) = (self.s.normal(a[0], a[1]), self.s.normal(b[0], b[1])); let (pa, pb) = (self.p[i as usize], self.p[j as usize]);
            let m = |q: V3| if left { q } else { [q[0], -q[1], q[2]] };
            // (the grid runs clockwise seen from outside: the surface lies to the right of i to j, the hole to its left)
            let n = m(unit(cross(na, sub(pb, pa))));
            let q = [m(add(pa, mul(na, from))), m(add(pb, mul(nb, from))), m(add(pb, mul(nb, to))), m(add(pa, mul(na, to)))];
            out.part = t.part; let k = q.map(|p| out.v(p, n, id, [0, 0]));
            let g = cross(sub(q[1], q[0]), sub(q[2], q[0]));
            if dot(g, n) > 0.0 { out.tri(k[0], k[1], k[2]); out.tri(k[0], k[2], k[3]); } else { out.tri(k[0], k[2], k[1]); out.tri(k[0], k[3], k[2]); }
        }
        out.part = 0;
    }
}
