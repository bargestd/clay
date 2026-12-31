//! The room's triangles in a tree, and what a ray meets first (docs/research/room-light). Built once a scene, in the worker.
pub type V = [f32; 3];
#[inline] pub fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
#[inline] pub fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
#[inline] pub fn mad(a: V, b: V, k: f32) -> V { [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k] }
#[inline] pub fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }

struct Node { lo: V, hi: V, /** leaf: its first triangle; else its right child (the left one is next) */ at: u32, n: u32 }
struct Tri { a: V, e1: V, e2: V }
pub struct Scene { nodes: Vec<Node>, tris: Vec<Tri>, /** its way out, its colour, 0 always there, 1 with the doors open, 2 with them shut */ pub face: Vec<(V, V, u8)> }
pub struct Hit { pub t: f32, pub tri: u32 }

const LEAF: usize = 4;
impl Scene {
    /// `pos` nine floats a triangle (three's axes, metres), `rgb` three (linear), `when` one byte
    pub fn new(pos: &[f32], rgb: &[f32], when: &[u8]) -> Scene {
        let n = pos.len() / 9;
        let v = |i: usize, k: usize| -> V { [pos[i * 9 + k * 3], pos[i * 9 + k * 3 + 1], pos[i * 9 + k * 3 + 2]] };
        let mut ids: Vec<u32> = (0..n as u32).filter(|&i| { let c = cross(sub(v(i as usize, 1), v(i as usize, 0)), sub(v(i as usize, 2), v(i as usize, 0))); dot(c, c) > 1e-16 }).collect();
        let bounds: Vec<(V, V)> = (0..n).map(|i| { let (mut lo, mut hi) = (v(i, 0), v(i, 0)); for k in 1..3 { let p = v(i, k); for a in 0..3 { lo[a] = lo[a].min(p[a]); hi[a] = hi[a].max(p[a]); } } (lo, hi) }).collect();
        let mut nodes = Vec::with_capacity(ids.len().max(1));
        if ids.is_empty() { nodes.push(Node { lo: [1e30; 3], hi: [-1e30; 3], at: 0, n: 1 }); } else { let m = ids.len(); build(&mut nodes, &mut ids, 0, m, &bounds); }
        let mut tris = Vec::with_capacity(ids.len());
        let mut face = Vec::with_capacity(ids.len());
        for &i in &ids {
            let i = i as usize;
            let (a, e1, e2) = (v(i, 0), sub(v(i, 1), v(i, 0)), sub(v(i, 2), v(i, 0)));
            let c = cross(e1, e2); let l = 1.0 / dot(c, c).sqrt();
            tris.push(Tri { a, e1, e2 });
            face.push(([c[0] * l, c[1] * l, c[2] * l], [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]], when[i]));
        }
        Scene { nodes, tris, face }
    }
    /// the nearest thing within `far`; `gone`: which triangles are not there (1 or 2); `any`: the first found will do
    pub fn hit(&self, o: V, d: V, far: f32, gone: u8, any: bool) -> Option<Hit> {
        if self.tris.is_empty() { return None; }
        let inv = [1.0 / d[0], 1.0 / d[1], 1.0 / d[2]];
        let enter = |n: &Node, t: f32| -> f32 {
            let (mut a, mut b) = (0.0f32, t);
            for k in 0..3 { let (x, y) = ((n.lo[k] - o[k]) * inv[k], (n.hi[k] - o[k]) * inv[k]); a = a.max(x.min(y)); b = b.min(x.max(y)); }
            if a <= b { a } else { f32::INFINITY }
        };
        let (mut stack, mut top) = ([(0u32, 0f32); 64], 1usize);
        let (mut t, mut best) = (far, u32::MAX);
        if enter(&self.nodes[0], t).is_infinite() { return None; }
        while top > 0 {
            top -= 1;
            let (at, from) = stack[top];
            if from > t { continue; }
            let n = &self.nodes[at as usize];
            if n.n > 0 {
                for i in n.at..n.at + n.n {
                    let q = &self.tris[i as usize];
                    let p = cross(d, q.e2);
                    let det = dot(q.e1, p);
                    if det.abs() < 1e-12 { continue; }
                    let (k, s) = (1.0 / det, sub(o, q.a));
                    let u = dot(s, p) * k;
                    if !(0.0..=1.0).contains(&u) { continue; }
                    let c = cross(s, q.e1);
                    let v = dot(d, c) * k;
                    if v < 0.0 || u + v > 1.0 { continue; }
                    let h = dot(q.e2, c) * k;
                    if h > 1e-5 && h < t { let w = self.face[i as usize].2; if w != 0 && w == gone { continue; } t = h; best = i; if any { return Some(Hit { t, tri: best }); } }
                }
            } else {
                let (l, r) = (at + 1, n.at);
                let (a, b) = (enter(&self.nodes[l as usize], t), enter(&self.nodes[r as usize], t));
                let ((n0, t0), (n1, t1)) = if a <= b { ((l, a), (r, b)) } else { ((r, b), (l, a)) };
                if t1.is_finite() { stack[top] = (n1, t1); top += 1; }
                if t0.is_finite() { stack[top] = (n0, t0); top += 1; }
            }
        }
        (best != u32::MAX).then_some(Hit { t, tri: best })
    }
}
fn build(nodes: &mut Vec<Node>, ids: &mut [u32], from: usize, to: usize, b: &[(V, V)]) {
    let (mut lo, mut hi, mut cl, mut ch) = ([1e30f32; 3], [-1e30f32; 3], [1e30f32; 3], [-1e30f32; 3]);
    for &i in &ids[from..to] { let (l, h) = b[i as usize]; for k in 0..3 { lo[k] = lo[k].min(l[k]); hi[k] = hi[k].max(h[k]); let c = l[k] + h[k]; cl[k] = cl[k].min(c); ch[k] = ch[k].max(c); } }
    let me = nodes.len();
    nodes.push(Node { lo, hi, at: from as u32, n: (to - from) as u32 });
    let ax = (0..3).max_by(|&x, &y| (ch[x] - cl[x]).total_cmp(&(ch[y] - cl[y]))).unwrap();
    if to - from <= LEAF || ch[ax] - cl[ax] < 1e-6 { return; }
    // (cut where the two halves' areas times their counts are least, of sixteen places)
    const B: usize = 16;
    let bin = |i: u32| { let (l, h) = b[i as usize]; (((l[ax] + h[ax] - cl[ax]) / (ch[ax] - cl[ax]) * B as f32) as usize).min(B - 1) };
    let mut bins = [([1e30f32; 3], [-1e30f32; 3], 0u32); B];
    for &i in &ids[from..to] { let (l, h) = b[i as usize]; let q = &mut bins[bin(i)]; for k in 0..3 { q.0[k] = q.0[k].min(l[k]); q.1[k] = q.1[k].max(h[k]); } q.2 += 1; }
    let sweep = |r: &mut dyn Iterator<Item = usize>| { let (mut l, mut h, mut n) = ([1e30f32; 3], [-1e30f32; 3], 0u32); let mut out = [0.0f32; B];
        for i in r { for k in 0..3 { l[k] = l[k].min(bins[i].0[k]); h[k] = h[k].max(bins[i].1[k]); } n += bins[i].2; let s = [h[0] - l[0], h[1] - l[1], h[2] - l[2]]; out[i] = if n == 0 { 0.0 } else { (s[0] * s[1] + s[1] * s[2] + s[2] * s[0]) * n as f32 }; } out };
    let (l, r) = (sweep(&mut (0..B)), sweep(&mut (0..B).rev()));
    let cut = (1..B).min_by(|&x, &y| (l[x - 1] + r[x]).total_cmp(&(l[y - 1] + r[y]))).unwrap();
    let mut m = from;
    for i in from..to { if bin(ids[i]) < cut { ids.swap(i, m); m += 1; } }
    if m == from || m == to { m = (from + to) / 2; }
    nodes[me].n = 0;
    build(nodes, ids, from, m, b);
    nodes[me].at = nodes.len() as u32;
    build(nodes, ids, m, to, b);
}
