//! A bounding-volume hierarchy over a triangle mesh (B1; ADR-0016): the closest point (triangle id and
//! barycentrics), every triangle within a radius, the k nearest, and ray casts.
//!
//! - **Build:** a median split on the centroids' longest axis, ties broken by triangle id, so the tree is the same on
//!   every run and machine; at most LEAF triangles a leaf. The median split keeps the tree balanced, so its depth is
//!   ceil(log2(t / LEAF)) + 1 and a traversal stack of STACK entries can never overflow (asserted at build: ADR-0016
//!   asked for stacks that never drop a node, and a bound proved at build is that without an allocation per query).
//! - **Refit:** the same topology at new positions (another pose or shape of the same body) keeps the tree and
//!   recomputes the boxes.
//! - **Ties** are deterministic: equal distances go to the lower triangle id, results come sorted by (distance,
//!   triangle id) or (t, triangle id).

use super::vec::*;

/// the closest point on a triangle
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Near {
    pub tri: u32,
    pub bary: [f32; 3],
    pub point: V3,
    pub d2: f32,
}

/// a ray's hit: the ray's parameter and the triangle's barycentrics
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hit {
    pub tri: u32,
    pub t: f32,
    pub bary: [f32; 3],
}

#[derive(Clone, Copy, Debug)]
struct Node {
    lo: V3,
    hi: V3,
    /// a leaf: the first of its triangles in `order`; an inner node: its left child (the right is first + 1)
    first: u32,
    /// a leaf's triangle count; 0 for an inner node
    count: u32,
}

pub const LEAF: usize = 4;
const STACK: usize = 64;

#[derive(Clone, Debug)]
pub struct Bvh {
    nodes: Vec<Node>,
    /// (the triangles and their order in Rc: the same for every body a fork is made for, refit moves only the
    /// boxes and the points; Adam, 13 Dec 2026)
    order: std::rc::Rc<Vec<u32>>,
    pub tris: std::rc::Rc<Vec<[u32; 3]>>,
    pub pos: Vec<f32>,
    depth: usize,
}

#[inline]
fn box_d2(p: V3, lo: V3, hi: V3) -> f32 {
    let mut d = 0.0;
    for a in 0..3 {
        let e = if p[a] < lo[a] {
            lo[a] - p[a]
        } else if p[a] > hi[a] {
            p[a] - hi[a]
        } else {
            0.0
        };
        d += e * e;
    }
    d
}

/// the slab test: the entry parameter if the ray (origin o, inverse direction inv) meets the box before tmax
#[inline]
fn box_ray(o: V3, inv: V3, lo: V3, hi: V3, tmax: f32) -> Option<f32> {
    let (mut t0, mut t1) = (0.0f32, tmax);
    for a in 0..3 {
        let (mut ta, mut tb) = ((lo[a] - o[a]) * inv[a], (hi[a] - o[a]) * inv[a]);
        if ta > tb {
            std::mem::swap(&mut ta, &mut tb);
        }
        // NaN (0 × inf, a ray in the slab's plane) keeps the interval as it is
        if ta > t0 {
            t0 = ta;
        }
        if tb < t1 {
            t1 = tb;
        }
        if t0 > t1 {
            return None;
        }
    }
    Some(t0)
}

/// Möller and Trumbore, both sides: (t, barycentrics)
#[inline]
pub fn ray_triangle(o: V3, d: V3, a: V3, b: V3, c: V3) -> Option<(f32, [f32; 3])> {
    let e1 = sub(b, a);
    let e2 = sub(c, a);
    let pv = cross(d, e2);
    let det = dot(e1, pv);
    if det.abs() < 1e-18 {
        return None;
    }
    let inv = 1.0 / det;
    let tv = sub(o, a);
    let u = dot(tv, pv) * inv;
    if !(0.0..=1.0).contains(&u) {
        return None;
    }
    let qv = cross(tv, e1);
    let v = dot(d, qv) * inv;
    if v < 0.0 || u + v > 1.0 {
        return None;
    }
    let t = dot(e2, qv) * inv;
    Some((t, [1.0 - u - v, u, v]))
}

/// (distance, triangle) order
#[inline]
fn before(a: &Near, d2: f32, tri: u32) -> bool {
    d2 < a.d2 || (d2 == a.d2 && tri < a.tri)
}

impl Bvh {
    pub fn new(pos: &[f32], tris: &[[u32; 3]]) -> Bvh {
        let t = tris.len();
        let centroid: Vec<V3> = tris.iter().map(|tr| scale(add(add(get(pos, tr[0] as usize), get(pos, tr[1] as usize)), get(pos, tr[2] as usize)), 1.0 / 3.0)).collect();
        let mut order: Vec<u32> = (0..t as u32).collect();
        let mut nodes = vec![Node { lo: [0.0; 3], hi: [0.0; 3], first: 0, count: t as u32 }];
        let mut work = vec![(0usize, 1usize)];
        let mut depth = 1;
        while let Some((n, d)) = work.pop() {
            depth = depth.max(d);
            let (first, count) = (nodes[n].first as usize, nodes[n].count as usize);
            if count <= LEAF {
                continue;
            }
            let slice = &mut order[first..first + count];
            let (mut lo, mut hi) = ([f32::INFINITY; 3], [f32::NEG_INFINITY; 3]);
            for &tr in slice.iter() {
                lo = min3(lo, centroid[tr as usize]);
                hi = max3(hi, centroid[tr as usize]);
            }
            let ext = sub(hi, lo);
            let axis = if ext[0] >= ext[1] && ext[0] >= ext[2] { 0 } else if ext[1] >= ext[2] { 1 } else { 2 };
            let mid = count / 2;
            slice.select_nth_unstable_by(mid, |&x, &y| centroid[x as usize][axis].total_cmp(&centroid[y as usize][axis]).then(x.cmp(&y)));
            let left = nodes.len();
            nodes.push(Node { lo: [0.0; 3], hi: [0.0; 3], first: first as u32, count: mid as u32 });
            nodes.push(Node { lo: [0.0; 3], hi: [0.0; 3], first: (first + mid) as u32, count: (count - mid) as u32 });
            nodes[n].first = left as u32;
            nodes[n].count = 0;
            work.push((left + 1, d + 1));
            work.push((left, d + 1));
        }
        assert!(depth < STACK, "bvh: depth {depth}");
        let mut bvh = Bvh { nodes, order: std::rc::Rc::new(order), tris: std::rc::Rc::new(tris.to_vec()), pos: pos.to_vec(), depth };
        bvh.boxes();
        bvh
    }

    /// new positions, the same triangles: the boxes again, bottom-up (a child's index is above its parent's)
    pub fn refit(&mut self, pos: &[f32]) {
        assert_eq!(pos.len(), self.pos.len(), "bvh: refit with another vertex count");
        self.pos.copy_from_slice(pos);
        self.boxes();
    }

    fn boxes(&mut self) {
        for n in (0..self.nodes.len()).rev() {
            let Node { first, count, .. } = self.nodes[n];
            let (mut lo, mut hi) = ([f32::INFINITY; 3], [f32::NEG_INFINITY; 3]);
            if count > 0 {
                for &tr in &self.order[first as usize..(first + count) as usize] {
                    for &v in &self.tris[tr as usize] {
                        let p = get(&self.pos, v as usize);
                        lo = min3(lo, p);
                        hi = max3(hi, p);
                    }
                }
            } else {
                let (l, r) = (self.nodes[first as usize], self.nodes[first as usize + 1]);
                lo = min3(l.lo, r.lo);
                hi = max3(l.hi, r.hi);
            }
            self.nodes[n].lo = lo;
            self.nodes[n].hi = hi;
        }
    }

    pub fn depth(&self) -> usize {
        self.depth
    }

    pub fn triangles(&self) -> usize {
        self.tris.len()
    }

    #[inline]
    pub fn corners(&self, t: u32) -> (V3, V3, V3) {
        let tr = self.tris[t as usize];
        (get(&self.pos, tr[0] as usize), get(&self.pos, tr[1] as usize), get(&self.pos, tr[2] as usize))
    }

    /// the closest point to p on triangle t
    #[inline]
    pub fn near(&self, p: V3, t: u32) -> Near {
        let (a, b, c) = self.corners(t);
        let w = closest_bary(p, a, b, c);
        let q = bary(a, b, c, w);
        Near { tri: t, bary: w, point: q, d2: len2(sub(p, q)) }
    }

    /// the closest point within sqrt(max_d2)
    pub fn closest(&self, p: V3, max_d2: f32) -> Option<Near> {
        self.closest_where(p, max_d2, |_| true)
    }

    /// the closest point on the triangles `accept` takes (a region's, say), within sqrt(max_d2)
    pub fn closest_where(&self, p: V3, max_d2: f32, accept: impl Fn(u32) -> bool) -> Option<Near> {
        if self.tris.is_empty() {
            return None;
        }
        let mut best: Option<Near> = None;
        let mut bound = max_d2;
        let mut stack = [0u32; STACK];
        let mut sp = 1;
        while sp > 0 {
            sp -= 1;
            let node = self.nodes[stack[sp] as usize];
            if box_d2(p, node.lo, node.hi) > bound {
                continue;
            }
            if node.count > 0 {
                for &t in &self.order[node.first as usize..(node.first + node.count) as usize] {
                    if !accept(t) {
                        continue;
                    }
                    let q = self.near(p, t);
                    if q.d2 <= bound && best.as_ref().is_none_or(|b| before(b, q.d2, t)) {
                        bound = q.d2;
                        best = Some(q);
                    }
                }
            } else {
                let (l, r) = (node.first, node.first + 1);
                let dl = box_d2(p, self.nodes[l as usize].lo, self.nodes[l as usize].hi);
                let dr = box_d2(p, self.nodes[r as usize].lo, self.nodes[r as usize].hi);
                // the nearer child on top
                let (near, far, dn, df) = if dl <= dr { (l, r, dl, dr) } else { (r, l, dr, dl) };
                if df <= bound {
                    stack[sp] = far;
                    sp += 1;
                }
                if dn <= bound {
                    stack[sp] = near;
                    sp += 1;
                }
            }
        }
        best
    }

    /// every accepted triangle within r of p, sorted by (distance, triangle id)
    pub fn within(&self, p: V3, r: f32, accept: impl Fn(u32) -> bool, out: &mut Vec<Near>) {
        out.clear();
        if self.tris.is_empty() {
            return;
        }
        let r2 = r * r;
        let mut stack = [0u32; STACK];
        let mut sp = 1;
        while sp > 0 {
            sp -= 1;
            let node = self.nodes[stack[sp] as usize];
            if box_d2(p, node.lo, node.hi) > r2 {
                continue;
            }
            if node.count > 0 {
                for &t in &self.order[node.first as usize..(node.first + node.count) as usize] {
                    if accept(t) {
                        let q = self.near(p, t);
                        if q.d2 <= r2 {
                            out.push(q);
                        }
                    }
                }
            } else {
                stack[sp] = node.first;
                stack[sp + 1] = node.first + 1;
                sp += 2;
            }
        }
        out.sort_unstable_by(|a, b| a.d2.total_cmp(&b.d2).then(a.tri.cmp(&b.tri)));
    }

    /// the k nearest accepted triangles within sqrt(max_d2), sorted by (distance, triangle id)
    pub fn nearest_k(&self, p: V3, k: usize, max_d2: f32, accept: impl Fn(u32) -> bool, out: &mut Vec<Near>) {
        out.clear();
        if self.tris.is_empty() || k == 0 {
            return;
        }
        let mut stack = [0u32; STACK];
        let mut sp = 1;
        while sp > 0 {
            sp -= 1;
            let node = self.nodes[stack[sp] as usize];
            let bound = if out.len() == k { out[k - 1].d2 } else { max_d2 };
            if box_d2(p, node.lo, node.hi) > bound {
                continue;
            }
            if node.count > 0 {
                for &t in &self.order[node.first as usize..(node.first + node.count) as usize] {
                    if !accept(t) {
                        continue;
                    }
                    let q = self.near(p, t);
                    let full = out.len() == k;
                    if q.d2 > max_d2 || (full && !before(&out[k - 1], q.d2, t)) {
                        continue;
                    }
                    let at = out.partition_point(|a| !before(a, q.d2, t));
                    if full {
                        out.pop();
                    }
                    out.insert(at, q);
                }
            } else {
                let (l, r) = (node.first, node.first + 1);
                let dl = box_d2(p, self.nodes[l as usize].lo, self.nodes[l as usize].hi);
                let dr = box_d2(p, self.nodes[r as usize].lo, self.nodes[r as usize].hi);
                let (near, far) = if dl <= dr { (l, r) } else { (r, l) };
                stack[sp] = far;
                stack[sp + 1] = near;
                sp += 2;
            }
        }
    }

    /// the first hit along o + t·d, 0 ≤ t ≤ tmax, on a triangle `accept(tri, t)` takes (d need not be a unit vector)
    pub fn ray(&self, o: V3, d: V3, tmax: f32, mut accept: impl FnMut(u32, f32) -> bool) -> Option<Hit> {
        if self.tris.is_empty() {
            return None;
        }
        let inv = [1.0 / d[0], 1.0 / d[1], 1.0 / d[2]];
        let mut best: Option<Hit> = None;
        let mut bound = tmax;
        let mut stack = [0u32; STACK];
        let mut sp = 1;
        while sp > 0 {
            sp -= 1;
            let node = self.nodes[stack[sp] as usize];
            if box_ray(o, inv, node.lo, node.hi, bound).is_none() {
                continue;
            }
            if node.count > 0 {
                for &t in &self.order[node.first as usize..(node.first + node.count) as usize] {
                    let (a, b, c) = self.corners(t);
                    if let Some((s, w)) = ray_triangle(o, d, a, b, c) {
                        let closer = best.as_ref().is_none_or(|h| s < h.t || (s == h.t && t < h.tri));
                        if s >= 0.0 && s <= bound && closer && accept(t, s) {
                            bound = s;
                            best = Some(Hit { tri: t, t: s, bary: w });
                        }
                    }
                }
            } else {
                let (l, r) = (node.first, node.first + 1);
                let tl = box_ray(o, inv, self.nodes[l as usize].lo, self.nodes[l as usize].hi, bound);
                let tr = box_ray(o, inv, self.nodes[r as usize].lo, self.nodes[r as usize].hi, bound);
                match (tl, tr) {
                    (Some(a), Some(b)) => {
                        let (near, far) = if a <= b { (l, r) } else { (r, l) };
                        stack[sp] = far;
                        stack[sp + 1] = near;
                        sp += 2;
                    }
                    (Some(_), None) => {
                        stack[sp] = l;
                        sp += 1;
                    }
                    (None, Some(_)) => {
                        stack[sp] = r;
                        sp += 1;
                    }
                    (None, None) => {}
                }
            }
        }
        best
    }

    /// every hit along o + t·d, 0 ≤ t ≤ tmax, sorted by (t, triangle id)
    pub fn ray_all(&self, o: V3, d: V3, tmax: f32, out: &mut Vec<Hit>) {
        out.clear();
        if self.tris.is_empty() {
            return;
        }
        let inv = [1.0 / d[0], 1.0 / d[1], 1.0 / d[2]];
        let mut stack = [0u32; STACK];
        let mut sp = 1;
        while sp > 0 {
            sp -= 1;
            let node = self.nodes[stack[sp] as usize];
            if box_ray(o, inv, node.lo, node.hi, tmax).is_none() {
                continue;
            }
            if node.count > 0 {
                for &t in &self.order[node.first as usize..(node.first + node.count) as usize] {
                    let (a, b, c) = self.corners(t);
                    if let Some((s, w)) = ray_triangle(o, d, a, b, c) {
                        if (0.0..=tmax).contains(&s) {
                            out.push(Hit { tri: t, t: s, bary: w });
                        }
                    }
                }
            } else {
                stack[sp] = node.first;
                stack[sp + 1] = node.first + 1;
                sp += 2;
            }
        }
        out.sort_unstable_by(|a, b| a.t.total_cmp(&b.t).then(a.tri.cmp(&b.tri)));
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::wardrobe::geom::tests::{hm08, Rng};

    fn brute_closest(pos: &[f32], tris: &[[u32; 3]], p: V3) -> Near {
        let mut best = Near { tri: u32::MAX, bary: [0.0; 3], point: [0.0; 3], d2: f32::INFINITY };
        for (t, tr) in tris.iter().enumerate() {
            let (a, b, c) = (get(pos, tr[0] as usize), get(pos, tr[1] as usize), get(pos, tr[2] as usize));
            let w = closest_bary(p, a, b, c);
            let q = bary(a, b, c, w);
            let d2 = len2(sub(p, q));
            if d2 < best.d2 {
                best = Near { tri: t as u32, bary: w, point: q, d2 };
            }
        }
        best
    }

    /// random points round a mesh: on its surface, pushed off by up to `spread`
    pub fn points_round(pos: &[f32], tris: &[[u32; 3]], rng: &mut Rng, count: usize, spread: f32) -> Vec<V3> {
        (0..count)
            .map(|_| {
                let t = tris[rng.below(tris.len())];
                let (u, v) = (rng.unit(), rng.unit());
                let (u, v) = if u + v > 1.0 { (1.0 - u, 1.0 - v) } else { (u, v) };
                let q = bary(get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize), [1.0 - u - v, u, v]);
                add(q, [rng.signed() * spread, rng.signed() * spread, rng.signed() * spread])
            })
            .collect()
    }

    #[test]
    fn closest_is_brute_force_on_hm08() {
        let (pos, tris) = hm08();
        let bvh = Bvh::new(&pos, &tris);
        assert!(bvh.depth() <= 14, "depth {}", bvh.depth());
        let mut rng = Rng(7);
        for p in points_round(&pos, &tris, &mut rng, 3000, 0.05) {
            let b = brute_closest(&pos, &tris, p);
            let q = bvh.closest(p, f32::INFINITY).unwrap();
            // the same distance; the same triangle unless two are equally close (a shared edge or corner)
            assert!((q.d2.sqrt() - b.d2.sqrt()).abs() <= 1e-6, "{p:?}: {} vs {}", q.d2.sqrt(), b.d2.sqrt());
            if q.tri != b.tri {
                assert!((q.d2 - b.d2).abs() <= 1e-9 && len(sub(q.point, b.point)) < 1e-5, "{p:?}: {} vs {}", q.tri, b.tri);
            }
            assert!((q.bary.iter().sum::<f32>() - 1.0).abs() < 1e-5);
        }
        // a bound that excludes everything finds nothing
        assert!(bvh.closest([5.0, 5.0, 5.0], 1.0).is_none());
    }

    #[test]
    fn within_and_nearest_k_are_sorted_brute_force() {
        let (pos, tris) = hm08();
        let bvh = Bvh::new(&pos, &tris);
        let mut rng = Rng(11);
        let mut out = Vec::new();
        for p in points_round(&pos, &tris, &mut rng, 300, 0.03) {
            let mut all: Vec<Near> = (0..tris.len() as u32).map(|t| bvh.near(p, t)).collect();
            all.sort_by(|a, b| a.d2.total_cmp(&b.d2).then(a.tri.cmp(&b.tri)));
            let r = 0.02;
            bvh.within(p, r, |_| true, &mut out);
            let want: Vec<u32> = all.iter().filter(|q| q.d2 <= r * r).map(|q| q.tri).collect();
            assert_eq!(out.iter().map(|q| q.tri).collect::<Vec<_>>(), want);
            bvh.nearest_k(p, 4, f32::INFINITY, |_| true, &mut out);
            assert_eq!(out.iter().map(|q| q.tri).collect::<Vec<_>>(), all[..4].iter().map(|q| q.tri).collect::<Vec<_>>());
            // a filter: the even triangles only
            bvh.nearest_k(p, 3, 0.01, |t| t % 2 == 0, &mut out);
            let want: Vec<u32> = all.iter().filter(|q| q.tri % 2 == 0 && q.d2 <= 0.01).take(3).map(|q| q.tri).collect();
            assert_eq!(out.iter().map(|q| q.tri).collect::<Vec<_>>(), want);
        }
    }

    #[test]
    fn rays_find_the_first_hit_and_every_hit() {
        let (pos, tris) = hm08();
        let bvh = Bvh::new(&pos, &tris);
        let mut rng = Rng(3);
        let mut all = Vec::new();
        let mut checked = 0;
        let aims = points_round(&pos, &tris, &mut rng, 400, 0.02);
        for (k, aim) in aims.into_iter().enumerate() {
            // from round the body, at a point near it (every fourth ray in a random direction instead)
            let o = [rng.signed() * 0.6, 0.1 + rng.unit() * 1.6, rng.signed() * 0.6];
            let d = if k % 4 == 0 { normalize([rng.signed(), rng.signed(), rng.signed()]) } else { normalize(sub(aim, o)) };
            let mut brute: Vec<Hit> = Vec::new();
            for (t, tr) in tris.iter().enumerate() {
                if let Some((s, w)) = ray_triangle(o, d, get(&pos, tr[0] as usize), get(&pos, tr[1] as usize), get(&pos, tr[2] as usize)) {
                    if (0.0..=3.0).contains(&s) {
                        brute.push(Hit { tri: t as u32, t: s, bary: w });
                    }
                }
            }
            brute.sort_by(|a, b| a.t.total_cmp(&b.t).then(a.tri.cmp(&b.tri)));
            bvh.ray_all(o, d, 3.0, &mut all);
            assert_eq!(all, brute);
            assert_eq!(bvh.ray(o, d, 3.0, |_, _| true), brute.first().copied());
            // skipping the first hit's triangle gives the next one
            if let Some(f) = brute.first() {
                let next = brute.iter().find(|h| h.tri != f.tri).copied();
                assert_eq!(bvh.ray(o, d, 3.0, |t, _| t != f.tri), next);
                checked += 1;
            }
        }
        assert!(checked > 250, "{checked} rays hit the body");
    }

    #[test]
    fn a_refit_is_a_rebuild_and_the_tree_is_deterministic() {
        let (pos, tris) = hm08();
        let mut moved = pos.clone();
        for (i, x) in moved.iter_mut().enumerate() {
            *x *= 1.0 + 0.1 * ((i % 7) as f32 / 7.0);
        }
        let mut a = Bvh::new(&pos, &tris);
        a.refit(&moved);
        let b = Bvh::new(&moved, &tris);
        let c = Bvh::new(&moved, &tris);
        let mut rng = Rng(5);
        let pts = points_round(&moved, &tris, &mut rng, 500, 0.04);
        let mut h = [0u64; 3];
        for (k, bvh) in [&a, &b, &c].into_iter().enumerate() {
            for &p in &pts {
                let q = bvh.closest(p, f32::INFINITY).unwrap();
                h[k] = h[k].wrapping_mul(1099511628211) ^ (q.tri as u64) ^ ((q.d2.to_bits() as u64) << 32);
            }
        }
        // a refit tree answers as a fresh one (its boxes differ, its answers don't); two builds are the same tree
        assert_eq!(h[0], h[1]);
        assert_eq!(h[1], h[2]);
        assert_eq!(b.order, c.order);
    }
}
