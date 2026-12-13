//! Signed distance to a closed mesh (B6; PROMPT §7.4): the BVH's closest point, signed by the angle-weighted
//! pseudo-normal of the feature it lies on (Bærentzen and Aanæs 2005): the face's normal inside a face, the sum of the
//! two faces' normals on an edge, the angle-weighted vertex normal at a corner. That sign is right for every point
//! near a closed, consistently wound mesh, where a face normal alone is wrong near edges and corners. Outside is
//! positive.

use super::bvh::{Bvh, Near};
use super::vec::*;

#[derive(Clone, Debug)]
pub struct Sdf {
    pub bvh: Bvh,
    face_n: Vec<V3>,
    /// per triangle, the pseudo-normal of its edge k (corner k to corner k + 1)
    edge_n: Vec<[V3; 3]>,
    vert_n: Vec<V3>,
    /// per triangle, the triangle across its edge k, or u32::MAX on an open edge
    pub across: std::rc::Rc<Vec<[u32; 3]>>,
}

impl Sdf {
    pub fn new(pos: &[f32], tris: &[[u32; 3]]) -> Sdf {
        let mut e: Vec<(u32, u32, u32, u8)> = Vec::with_capacity(tris.len() * 3);
        for (t, tr) in tris.iter().enumerate() {
            for k in 0..3 {
                let (a, b) = (tr[k], tr[(k + 1) % 3]);
                e.push((a.min(b), a.max(b), t as u32, k as u8));
            }
        }
        e.sort_unstable();
        let mut across = vec![[u32::MAX; 3]; tris.len()];
        let mut i = 0;
        while i < e.len() {
            let mut j = i + 1;
            while j < e.len() && (e[j].0, e[j].1) == (e[i].0, e[i].1) {
                j += 1;
            }
            // a manifold edge pairs two triangles; more than two keeps the first pair
            if j - i >= 2 {
                across[e[i].2 as usize][e[i].3 as usize] = e[i + 1].2;
                across[e[i + 1].2 as usize][e[i + 1].3 as usize] = e[i].2;
            }
            i = j;
        }
        let mut s = Sdf { bvh: Bvh::new(pos, tris), face_n: Vec::new(), edge_n: Vec::new(), vert_n: Vec::new(), across: std::rc::Rc::new(across) };
        s.normals();
        s
    }

    /// new positions, the same triangles
    pub fn refit(&mut self, pos: &[f32]) {
        self.bvh.refit(pos);
        self.normals();
    }

    fn normals(&mut self) {
        let bvh = &self.bvh;
        let t = bvh.tris.len();
        self.face_n.clear();
        self.face_n.extend((0..t as u32).map(|k| {
            let (a, b, c) = bvh.corners(k);
            normalize(cross(sub(b, a), sub(c, a)))
        }));
        self.vert_n.clear();
        self.vert_n.resize(bvh.pos.len() / 3, [0.0; 3]);
        for k in 0..t {
            let tr = bvh.tris[k];
            let (a, b, c) = bvh.corners(k as u32);
            let p = [a, b, c];
            for i in 0..3 {
                let (u, w) = (normalize(sub(p[(i + 1) % 3], p[i])), normalize(sub(p[(i + 2) % 3], p[i])));
                let angle = dot(u, w).clamp(-1.0, 1.0).acos();
                let v = tr[i] as usize;
                self.vert_n[v] = mad(self.vert_n[v], self.face_n[k], angle);
            }
        }
        self.edge_n.clear();
        self.edge_n.extend((0..t).map(|k| {
            let mut out = [self.face_n[k]; 3];
            for (e, o) in out.iter_mut().enumerate() {
                let other = self.across[k][e];
                if other != u32::MAX {
                    *o = add(*o, self.face_n[other as usize]);
                }
            }
            out
        }));
    }

    /// the pseudo-normal at a closest point (not unit length)
    pub fn pseudo_normal(&self, q: &Near) -> V3 {
        let t = q.tri as usize;
        let w = q.bary;
        let zeros = w.iter().filter(|&&x| x == 0.0).count();
        match zeros {
            2 => {
                let k = w.iter().position(|&x| x != 0.0).unwrap_or(0);
                self.vert_n[self.bvh.tris[t][k] as usize]
            }
            1 => {
                // the edge opposite the zero corner z runs from corner z + 1 to z + 2: edge index (z + 1) % 3
                let z = w.iter().position(|&x| x == 0.0).unwrap();
                self.edge_n[t][(z + 1) % 3]
            }
            _ => self.face_n[t],
        }
    }

    /// the signed distance to the surface within max_d (positive outside), and the closest point
    pub fn signed(&self, p: V3, max_d: f32) -> Option<(f32, Near)> {
        let q = self.bvh.closest(p, max_d * max_d)?;
        let d = q.d2.sqrt();
        let s = if dot(sub(p, q.point), self.pseudo_normal(&q)) < 0.0 { -d } else { d };
        Some((s, q))
    }

    /// the face normal of a closest point's triangle (the push-out direction of §7.4)
    pub fn face_normal(&self, t: u32) -> V3 {
        self.face_n[t as usize]
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::wardrobe::geom::bvh::tests::points_round;
    use crate::wardrobe::geom::tests::{hm08, Rng};

    /// an icosphere of radius 1, subdivided `levels` times, counter-clockwise from outside
    pub fn icosphere(levels: usize) -> (Vec<f32>, Vec<[u32; 3]>) {
        let g = (1.0 + 5f32.sqrt()) / 2.0;
        let mut v: Vec<V3> = [[-1.0, g, 0.0], [1.0, g, 0.0], [-1.0, -g, 0.0], [1.0, -g, 0.0], [0.0, -1.0, g], [0.0, 1.0, g], [0.0, -1.0, -g], [0.0, 1.0, -g], [g, 0.0, -1.0], [g, 0.0, 1.0], [-g, 0.0, -1.0], [-g, 0.0, 1.0]].iter().map(|&p| normalize(p)).collect();
        let mut f: Vec<[u32; 3]> = vec![[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
        for _ in 0..levels {
            let mut mid = std::collections::BTreeMap::new();
            let mut nf = Vec::new();
            for t in &f {
                let mut m = [0u32; 3];
                for k in 0..3 {
                    let (a, b) = (t[k].min(t[(k + 1) % 3]), t[k].max(t[(k + 1) % 3]));
                    m[k] = *mid.entry((a, b)).or_insert_with(|| {
                        v.push(normalize(scale(add(v[a as usize], v[b as usize]), 0.5)));
                        (v.len() - 1) as u32
                    });
                }
                nf.extend([[t[0], m[0], m[2]], [t[1], m[1], m[0]], [t[2], m[2], m[1]], [m[0], m[1], m[2]]]);
            }
            f = nf;
        }
        (v.into_iter().flatten().collect(), f)
    }

    #[test]
    fn a_sphere_has_its_signed_distance() {
        let (pos, tris) = icosphere(3);
        let sdf = Sdf::new(&pos, &tris);
        let mut rng = Rng(31);
        for _ in 0..3000 {
            let p = [rng.signed() * 1.6, rng.signed() * 1.6, rng.signed() * 1.6];
            let (d, _) = sdf.signed(p, 10.0).unwrap();
            let want = len(p) - 1.0;
            // the facets sit inside the sphere by up to 1 − cos(the half edge angle): about 3 mm here
            assert!((d - want).abs() < 0.006, "{p:?}: {d} vs {want}");
            if want.abs() > 0.006 {
                assert_eq!(d < 0.0, want < 0.0, "{p:?}");
            }
        }
    }

    #[test]
    fn the_sign_agrees_with_ray_parity_on_hm08() {
        let (pos, tris) = hm08();
        let sdf = Sdf::new(&pos, &tris);
        let mut rng = Rng(32);
        let mut hits = Vec::new();
        let (mut inside, mut checked) = (0, 0);
        for p in points_round(&pos, &tris, &mut rng, 1500, 0.03) {
            let (d, _) = sdf.signed(p, 1.0).unwrap();
            if d.abs() < 1e-3 {
                continue;
            }
            // three rays vote (one may graze an edge); hits closer than 1e-6 apart are one crossing
            let mut votes = 0;
            for dir in [[0.31, 0.95, 0.07], [-0.6, 0.1, 0.79], [0.2, -0.97, -0.13]] {
                sdf.bvh.ray_all(p, normalize(dir), 10.0, &mut hits);
                hits.dedup_by(|a, b| (a.t - b.t).abs() < 1e-6);
                if hits.len() % 2 == 1 {
                    votes += 1;
                }
            }
            assert_eq!(votes >= 2, d < 0.0, "{p:?}: {d}, {votes} votes");
            checked += 1;
            if d < 0.0 {
                inside += 1;
            }
        }
        assert!(checked > 1200 && inside > 300, "{checked} checked, {inside} inside");
    }
}
