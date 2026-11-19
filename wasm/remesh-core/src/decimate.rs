//! Triangle decimation by edge collapse with quadric error metrics (Garland and Heckbert 1997): for models whose
//! shape is flat panels and hard edges, where a field-aligned quad mesh would round the edges off.
//!
//! Each vertex carries the sum of the squared distances to the planes of the triangles around it; collapsing an edge
//! puts one vertex where that sum, for both ends together, is least. Edges are collapsed cheapest first until the
//! triangle count is met. Open edges and edges sharper than the crease angle add planes standing on them, so borders
//! and creases stay where they are. A collapse that would turn a triangle over is not made.

use crate::math::V3;
use crate::poly::{PolyMesh, NONE};
use crate::source::Source;
use std::cmp::Ordering;
use std::collections::{BinaryHeap, HashMap};

/// a symmetric 4 x 4 as its ten distinct numbers, in f64 (the sums cancel heavily)
#[derive(Clone, Copy, Default)]
struct Quadric([f64; 10]);

impl Quadric {
    fn plane(n: [f64; 3], d: f64, w: f64) -> Quadric {
        let (a, b, c) = (n[0], n[1], n[2]);
        Quadric([a * a * w, a * b * w, a * c * w, a * d * w, b * b * w, b * c * w, b * d * w, c * c * w, c * d * w, d * d * w])
    }
    fn add(&mut self, o: &Quadric) {
        for k in 0..10 {
            self.0[k] += o.0[k];
        }
    }
    fn sum(a: &Quadric, b: &Quadric) -> Quadric {
        let mut q = *a;
        q.add(b);
        q
    }
    fn eval(&self, p: [f64; 3]) -> f64 {
        let q = &self.0;
        let (x, y, z) = (p[0], p[1], p[2]);
        q[0] * x * x + 2.0 * q[1] * x * y + 2.0 * q[2] * x * z + 2.0 * q[3] * x + q[4] * y * y + 2.0 * q[5] * y * z + 2.0 * q[6] * y + q[7] * z * z + 2.0 * q[8] * z + q[9]
    }
    /// where the error is least, if the quadric says (it does not for a flat or a straight neighbourhood)
    fn best(&self) -> Option<[f64; 3]> {
        let q = &self.0;
        let (a, b, c, e, f, i) = (q[0], q[1], q[2], q[4], q[5], q[7]);
        let det = a * (e * i - f * f) - b * (b * i - f * c) + c * (b * f - e * c);
        let scale = (a.abs() + e.abs() + i.abs()).max(1e-300);
        if det.abs() < 1e-10 * scale * scale * scale {
            return None;
        }
        let (r0, r1, r2) = (-q[3], -q[6], -q[8]);
        let x = (r0 * (e * i - f * f) - b * (r1 * i - f * r2) + c * (r1 * f - e * r2)) / det;
        let y = (a * (r1 * i - f * r2) - r0 * (b * i - f * c) + c * (b * r2 - r1 * c)) / det;
        let z = (a * (e * r2 - r1 * f) - b * (b * r2 - r1 * c) + r0 * (b * f - e * c)) / det;
        Some([x, y, z])
    }
}

struct Cand {
    cost: f64,
    a: u32,
    b: u32,
    /// the two ends' versions when this was costed: stale once either has moved
    va: u32,
    vb: u32,
    at: [f64; 3],
}
impl PartialEq for Cand {
    fn eq(&self, o: &Self) -> bool {
        self.cost == o.cost
    }
}
impl Eq for Cand {}
impl PartialOrd for Cand {
    fn partial_cmp(&self, o: &Self) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}
impl Ord for Cand {
    // (a max-heap: the cheapest is the greatest)
    fn cmp(&self, o: &Self) -> Ordering {
        o.cost.total_cmp(&self.cost).then(o.a.cmp(&self.a)).then(o.b.cmp(&self.b))
    }
}

fn f64v(p: V3) -> [f64; 3] {
    [p.x as f64, p.y as f64, p.z as f64]
}
fn sub(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn unit(a: [f64; 3]) -> Option<[f64; 3]> {
    let l = dot(a, a).sqrt();
    (l > 1e-300).then(|| [a[0] / l, a[1] / l, a[2] / l])
}

pub fn decimate(src: &Source, target: usize, crease_deg: f32) -> Result<PolyMesh, String> {
    if src.wtris.is_empty() {
        return Err("the model has no surface to reduce".into());
    }
    let target = target.max(4);
    let mut pos: Vec<[f64; 3]> = src.wpos.iter().map(|p| f64v(*p)).collect();
    let mut tris: Vec<[u32; 3]> = src.wtris.clone();
    let mut alive = vec![true; tris.len()];
    let nv = pos.len();
    let mut live = tris.len();

    // which triangles are at each vertex
    let mut vt: Vec<Vec<u32>> = vec![Vec::new(); nv];
    for (ti, t) in tris.iter().enumerate() {
        for &v in t {
            vt[v as usize].push(ti as u32);
        }
    }
    let tri_n = |pos: &[[f64; 3]], t: &[u32; 3]| cross(sub(pos[t[1] as usize], pos[t[0] as usize]), sub(pos[t[2] as usize], pos[t[0] as usize]));

    // quadrics: each triangle's plane, weighted by its area
    let mut q = vec![Quadric::default(); nv];
    for t in &tris {
        let n = tri_n(&pos, t);
        let area = dot(n, n).sqrt() * 0.5;
        let Some(n) = unit(n) else { continue };
        let k = Quadric::plane(n, -dot(n, pos[t[0] as usize]), area);
        for &v in t {
            q[v as usize].add(&k);
        }
    }
    // open edges and creases: a plane through the edge, square to its triangle, weighted heavily
    let mut edges: HashMap<(u32, u32), Vec<u32>> = HashMap::with_capacity(tris.len() * 2);
    for (ti, t) in tris.iter().enumerate() {
        for k in 0..3 {
            let (a, b) = (t[k], t[(k + 1) % 3]);
            edges.entry((a.min(b), a.max(b))).or_default().push(ti as u32);
        }
    }
    let cos_c = (crease_deg.clamp(1.0, 180.0) as f64).to_radians().cos();
    let mut locked_edge = vec![0u8; nv];
    for (&(a, b), fs) in &edges {
        let sharp = match fs.len() {
            1 => true,
            2 => {
                let (n0, n1) = (unit(tri_n(&pos, &tris[fs[0] as usize])), unit(tri_n(&pos, &tris[fs[1] as usize])));
                matches!((n0, n1), (Some(x), Some(y)) if dot(x, y) < cos_c)
            }
            _ => true,
        };
        if !sharp {
            continue;
        }
        locked_edge[a as usize] = locked_edge[a as usize].saturating_add(1);
        locked_edge[b as usize] = locked_edge[b as usize].saturating_add(1);
        let e = sub(pos[b as usize], pos[a as usize]);
        let len2 = dot(e, e);
        for &f in fs {
            let Some(n) = unit(tri_n(&pos, &tris[f as usize])) else { continue };
            let Some(side) = unit(cross(e, n)) else { continue };
            let k = Quadric::plane(side, -dot(side, pos[a as usize]), len2 * 8.0);
            q[a as usize].add(&k);
            q[b as usize].add(&k);
        }
    }

    let mut version = vec![0u32; nv];
    let cost_of = |q: &[Quadric], pos: &[[f64; 3]], a: u32, b: u32| -> (f64, [f64; 3]) {
        let s = Quadric::sum(&q[a as usize], &q[b as usize]);
        let (pa, pb) = (pos[a as usize], pos[b as usize]);
        let mid = [(pa[0] + pb[0]) * 0.5, (pa[1] + pb[1]) * 0.5, (pa[2] + pb[2]) * 0.5];
        let mut best = (s.eval(mid), mid);
        for c in [pa, pb] {
            let e = s.eval(c);
            if e < best.0 {
                best = (e, c);
            }
        }
        if let Some(o) = s.best() {
            // (kept near the edge: a far optimum is the quadric being nearly flat, not a better place)
            let d = sub(o, mid);
            let l2 = dot(sub(pb, pa), sub(pb, pa));
            if dot(d, d) <= l2 * 4.0 {
                let e = s.eval(o);
                if e < best.0 {
                    best = (e, o);
                }
            }
        }
        (best.0.max(0.0), best.1)
    };

    let mut heap: BinaryHeap<Cand> = BinaryHeap::with_capacity(edges.len());
    for &(a, b) in edges.keys() {
        let (cost, at) = cost_of(&q, &pos, a, b);
        heap.push(Cand { cost, a, b, va: 0, vb: 0, at });
    }
    drop(edges);

    let mut scratch: Vec<u32> = Vec::new();
    while live > target {
        let Some(c) = heap.pop() else { break };
        let (a, b) = (c.a as usize, c.b as usize);
        if version[a] != c.va || version[b] != c.vb || vt[a].is_empty() || vt[b].is_empty() {
            continue;
        }
        // the triangles on the edge go; the rest of both fans must not turn over, and the ring must stay a surface
        let mut shared = 0;
        let mut ok = true;
        for &(v, other) in &[(a, b), (b, a)] {
            for &ti in &vt[v] {
                let t = tris[ti as usize];
                if !alive[ti as usize] {
                    continue;
                }
                if t.contains(&(other as u32)) {
                    if v == a {
                        shared += 1;
                    }
                    continue;
                }
                let n0 = tri_n(&pos, &t);
                let mut moved = [pos[t[0] as usize], pos[t[1] as usize], pos[t[2] as usize]];
                for k in 0..3 {
                    if t[k] as usize == v {
                        moved[k] = c.at;
                    }
                }
                let n1 = cross(sub(moved[1], moved[0]), sub(moved[2], moved[0]));
                if dot(n0, n1) <= 0.2 * dot(n0, n0).sqrt() * dot(n1, n1).sqrt() {
                    ok = false;
                    break;
                }
            }
            if !ok {
                break;
            }
        }
        // (the ends' common neighbours must be the edge's own triangles' third corners, else the collapse pinches)
        if ok {
            scratch.clear();
            for &ti in &vt[a] {
                if alive[ti as usize] {
                    for &v in &tris[ti as usize] {
                        if v as usize != a && v as usize != b {
                            scratch.push(v);
                        }
                    }
                }
            }
            scratch.sort_unstable();
            scratch.dedup();
            let mut common = 0;
            for &ti in &vt[b] {
                if alive[ti as usize] {
                    for &v in &tris[ti as usize] {
                        if v as usize != a && v as usize != b && scratch.binary_search(&v).is_ok() {
                            common += 1;
                        }
                    }
                }
            }
            // each common neighbour is seen from two of b's triangles, but for the edge's own on an open side
            let distinct = {
                let mut seen: Vec<u32> = Vec::new();
                for &ti in &vt[b] {
                    if alive[ti as usize] {
                        for &v in &tris[ti as usize] {
                            if v as usize != a && v as usize != b && scratch.binary_search(&v).is_ok() && !seen.contains(&v) {
                                seen.push(v);
                            }
                        }
                    }
                }
                seen.len()
            };
            let _ = common;
            if distinct != shared {
                ok = false;
            }
        }
        if !ok || shared == 0 {
            continue;
        }
        // collapse b into a
        pos[a] = c.at;
        let qb = q[b];
        q[a].add(&qb);
        locked_edge[a] = locked_edge[a].max(locked_edge[b]);
        let moved: Vec<u32> = std::mem::take(&mut vt[b]);
        for ti in moved {
            if !alive[ti as usize] {
                continue;
            }
            let t = &mut tris[ti as usize];
            if t.contains(&(a as u32)) {
                alive[ti as usize] = false;
                live -= 1;
                continue;
            }
            for v in t.iter_mut() {
                if *v as usize == b {
                    *v = a as u32;
                }
            }
            vt[a].push(ti);
        }
        vt[a].retain(|&ti| alive[ti as usize]);
        version[a] += 1;
        version[b] += 1;
        scratch.clear();
        for &ti in &vt[a] {
            for &v in &tris[ti as usize] {
                if v as usize != a {
                    scratch.push(v);
                }
            }
        }
        scratch.sort_unstable();
        scratch.dedup();
        for &v in &scratch {
            let (cost, at) = cost_of(&q, &pos, a as u32, v);
            heap.push(Cand { cost, a: a as u32, b: v, va: version[a], vb: version[v as usize], at });
        }
    }

    let mut mesh = PolyMesh {
        pos: pos.iter().map(|p| crate::math::v3(p[0] as f32, p[1] as f32, p[2] as f32)).collect(),
        faces: tris.iter().zip(&alive).filter(|(_, &a)| a).map(|(t, _)| [t[0], t[1], t[2], NONE]).collect(),
    };
    mesh.compact();
    if mesh.faces.is_empty() {
        return Err("nothing was left after reducing: try a higher face count".into());
    }
    Ok(mesh)
}
