//! A bounding-volume tree over triangles: the nearest point of a surface, and what a ray meets first.
//!
//! Built once over the model that was loaded; every later stage asks it where the original surface is (cleaning and
//! relaxing the new mesh, measuring how far it strays, and the bake, which asks once or more a texel).
//! Median splits on the longest axis of the centroids, four triangles a leaf, the triangles copied in leaf order.

use crate::math::{closest_on_tri, ray_tri, V3};

const LEAF: usize = 4;

#[derive(Clone, Copy, Default)]
struct Node {
    lo: V3,
    hi: V3,
    /// a leaf: its first triangle (leaf order); otherwise its first child (the second is the next node)
    a: u32,
    /// a leaf's triangles; 0 for an inner node
    n: u32,
}

pub struct Bvh {
    nodes: Vec<Node>,
    tri: Vec<[V3; 3]>,
    /// leaf order to the caller's triangle number
    id: Vec<u32>,
}

/// a point of the surface: the caller's triangle, the weights of its three corners, the point
#[derive(Clone, Copy, Debug)]
pub struct Near {
    pub tri: u32,
    pub b: [f32; 3],
    pub p: V3,
    /// squared distance for a nearest-point query, the ray's t for a ray
    pub d: f32,
}

#[inline]
fn box_d2(n: &Node, p: V3) -> f32 {
    let dx = (n.lo.x - p.x).max(0.0).max(p.x - n.hi.x);
    let dy = (n.lo.y - p.y).max(0.0).max(p.y - n.hi.y);
    let dz = (n.lo.z - p.z).max(0.0).max(p.z - n.hi.z);
    dx * dx + dy * dy + dz * dz
}

/// the nearest t at which the ray enters the box, if it does before `tmax`
#[inline]
fn box_ray(n: &Node, o: V3, inv: V3, tmax: f32) -> Option<f32> {
    let mut t0 = 0.0f32;
    let mut t1 = tmax;
    for k in 0..3 {
        let a = (n.lo.get(k) - o.get(k)) * inv.get(k);
        let b = (n.hi.get(k) - o.get(k)) * inv.get(k);
        t0 = t0.max(a.min(b));
        t1 = t1.min(a.max(b));
    }
    if t0 <= t1 {
        Some(t0)
    } else {
        None
    }
}

impl Bvh {
    /// over the triangles given as (the caller's number, its corners); degenerate ones are best left out
    pub fn build(items: &[(u32, [V3; 3])]) -> Bvh {
        let n = items.len();
        let mut order: Vec<u32> = (0..n as u32).collect();
        let cent: Vec<V3> = items.iter().map(|(_, t)| (t[0] + t[1] + t[2]) * (1.0 / 3.0)).collect();
        let mut nodes: Vec<Node> = Vec::with_capacity(n / 2 + 2);
        nodes.push(Node::default());
        let mut stack = vec![(0usize, 0usize, n)];
        while let Some((ni, s, e)) = stack.pop() {
            let mut lo = v3f(f32::INFINITY);
            let mut hi = v3f(f32::NEG_INFINITY);
            let mut clo = lo;
            let mut chi = hi;
            for &k in &order[s..e] {
                let t = &items[k as usize].1;
                for c in t {
                    lo = lo.min(*c);
                    hi = hi.max(*c);
                }
                clo = clo.min(cent[k as usize]);
                chi = chi.max(cent[k as usize]);
            }
            let count = e - s;
            let ext = chi - clo;
            let ax = if ext.x >= ext.y && ext.x >= ext.z {
                0
            } else if ext.y >= ext.z {
                1
            } else {
                2
            };
            if count <= LEAF || !(ext.get(ax) > 0.0) {
                nodes[ni] = Node { lo, hi, a: s as u32, n: count as u32 };
                continue;
            }
            let half = count / 2;
            order[s..e].select_nth_unstable_by(half, |a, b| cent[*a as usize].get(ax).total_cmp(&cent[*b as usize].get(ax)));
            let l = nodes.len();
            nodes.push(Node::default());
            nodes.push(Node::default());
            nodes[ni] = Node { lo, hi, a: l as u32, n: 0 };
            stack.push((l, s, s + half));
            stack.push((l + 1, s + half, e));
        }
        Bvh {
            nodes,
            tri: order.iter().map(|&k| items[k as usize].1).collect(),
            id: order.iter().map(|&k| items[k as usize].0).collect(),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.tri.is_empty()
    }

    /// the nearest point of the surface to `p`, if one lies within the squared distance `max_d2`
    pub fn closest(&self, p: V3, max_d2: f32) -> Option<Near> {
        if self.tri.is_empty() {
            return None;
        }
        let mut best = max_d2;
        let mut out = None;
        let mut stack = [0u32; 96];
        let mut sp = 1usize;
        while sp > 0 {
            sp -= 1;
            let node = &self.nodes[stack[sp] as usize];
            if box_d2(node, p) >= best {
                continue;
            }
            if node.n > 0 {
                for k in node.a..node.a + node.n {
                    let t = &self.tri[k as usize];
                    let (q, b) = closest_on_tri(p, t[0], t[1], t[2]);
                    let d2 = (q - p).len2();
                    if d2 < best {
                        best = d2;
                        out = Some(Near { tri: self.id[k as usize], b, p: q, d: d2 });
                    }
                }
            } else {
                let (l, r) = (node.a, node.a + 1);
                let dl = box_d2(&self.nodes[l as usize], p);
                let dr = box_d2(&self.nodes[r as usize], p);
                // the nearer child on top, so it is looked into first
                let (first, df, second, ds) = if dl <= dr { (l, dl, r, dr) } else { (r, dr, l, dl) };
                if ds < best && sp < 95 {
                    stack[sp] = second;
                    sp += 1;
                }
                if df < best && sp < 95 {
                    stack[sp] = first;
                    sp += 1;
                }
            }
        }
        out
    }

    /// what the ray o + t d (0 <= t <= tmax) meets first among the triangles `accept` lets through
    /// (it is asked with the caller's triangle number)
    pub fn ray<F: FnMut(u32) -> bool>(&self, o: V3, d: V3, tmax: f32, mut accept: F) -> Option<Near> {
        if self.tri.is_empty() {
            return None;
        }
        let inv = crate::math::v3(1.0 / d.x, 1.0 / d.y, 1.0 / d.z);
        let mut best = tmax;
        let mut out = None;
        let mut stack = [0u32; 96];
        let mut sp = 1usize;
        while sp > 0 {
            sp -= 1;
            let node = &self.nodes[stack[sp] as usize];
            if box_ray(node, o, inv, best).is_none() {
                continue;
            }
            if node.n > 0 {
                for k in node.a..node.a + node.n {
                    let t = &self.tri[k as usize];
                    if let Some((tt, u, v)) = ray_tri(o, d, t[0], t[1], t[2]) {
                        if tt >= 0.0 && tt < best && accept(self.id[k as usize]) {
                            best = tt;
                            out = Some(Near { tri: self.id[k as usize], b: [1.0 - u - v, u, v], p: o + d * tt, d: tt });
                        }
                    }
                }
            } else {
                let (l, r) = (node.a, node.a + 1);
                let tl = box_ray(&self.nodes[l as usize], o, inv, best);
                let tr = box_ray(&self.nodes[r as usize], o, inv, best);
                match (tl, tr) {
                    (Some(a), Some(b)) => {
                        let (first, second) = if a <= b { (l, r) } else { (r, l) };
                        if sp < 94 {
                            stack[sp] = second;
                            stack[sp + 1] = first;
                            sp += 2;
                        }
                    }
                    (Some(_), None) => {
                        if sp < 95 {
                            stack[sp] = l;
                            sp += 1;
                        }
                    }
                    (None, Some(_)) => {
                        if sp < 95 {
                            stack[sp] = r;
                            sp += 1;
                        }
                    }
                    (None, None) => {}
                }
            }
        }
        out
    }
}

#[inline]
fn v3f(v: f32) -> V3 {
    crate::math::v3(v, v, v)
}
