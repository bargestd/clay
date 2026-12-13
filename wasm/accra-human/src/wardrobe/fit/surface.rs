//! The body's skin as the fit measures it (C4, C6): the signed distance (geom::sdf), each body triangle's region, and
//! a tracked closest point.
//!
//! - **Regions.** A garment vertex is measured only against the skin of its own region and the regions linked to it
//!   (bind::linked): a heavy body's inner thighs touch, and a left trouser leg pushed out of the right thigh's skin
//!   would be pushed into its own thigh, round after round (the first run of the Phase C check found it 47 mm deep).
//!   Between touching limbs the cloth stays outside its own limb and is left inside the other: there is no room for
//!   it, and it is hidden there. The report counts that apart (`contact`).
//! - **Tracking.** The import finds each probed vertex's closest skin triangle on the authoring body (Probe::start).
//!   A fit walks from it over the skin, across an edge to a nearer triangle or, at a corner, round the corner's ring,
//!   until no neighbour is nearer: a few triangle tests a vertex where a BVH query takes dozens. The binding keeps a
//!   vertex in the same place relative to the body, so its closest triangle there is the rest one or near it.

use super::super::body::Cage;
use super::super::geom::bvh::Near;
use super::super::geom::sdf::Sdf;
use super::super::geom::vec::*;

/// the most steps a walk takes (a step crosses one triangle, about 1.5 cm on hm08)
pub const WALK: u32 = 64;

#[derive(Clone, Debug)]
pub struct Surface {
    pub sdf: Sdf,
    /// each body triangle's region (body::REGIONS): the majority of its corners' (the cage's map), corner 0's on a tie
    pub region: std::rc::Rc<Vec<u8>>,
    ring_start: std::rc::Rc<Vec<u32>>,
    ring: std::rc::Rc<Vec<u32>>,
}

impl Surface {
    pub fn new(pos: &[f32], tris: &[[u32; 3]], cage: &Cage) -> Surface {
        let vr = |v: u32| cage.region[cage.map_tri[v as usize] as usize];
        let region = tris
            .iter()
            .map(|t| {
                let r = [vr(t[0]), vr(t[1]), vr(t[2])];
                if r[1] == r[2] && r[1] != r[0] {
                    r[1]
                } else {
                    r[0]
                }
            })
            .collect();
        let n = pos.len() / 3;
        let mut ring_start = vec![0u32; n + 1];
        for t in tris {
            for &v in t {
                ring_start[v as usize + 1] += 1;
            }
        }
        for v in 0..n {
            ring_start[v + 1] += ring_start[v];
        }
        let mut fill = ring_start.clone();
        let mut ring = vec![0u32; 3 * tris.len()];
        for (i, t) in tris.iter().enumerate() {
            for &v in t {
                ring[fill[v as usize] as usize] = i as u32;
                fill[v as usize] += 1;
            }
        }
        Surface { sdf: Sdf::new(pos, tris), region: std::rc::Rc::new(region), ring_start: std::rc::Rc::new(ring_start), ring: std::rc::Rc::new(ring) }
    }

    pub fn refit(&mut self, pos: &[f32]) {
        self.sdf.refit(pos);
    }

    #[inline]
    fn takes(&self, t: u32, mask: u32) -> bool {
        mask >> self.region[t as usize] & 1 == 1
    }

    /// the closest skin point among the regions in `mask`, within max_d (a BVH query)
    pub fn closest(&self, p: V3, max_d: f32, mask: u32) -> Option<Near> {
        self.sdf.bvh.closest_where(p, max_d * max_d, |t| self.takes(t, mask))
    }

    /// signed distance to the skin of the regions in `mask`, within max_d (positive outside)
    pub fn signed(&self, p: V3, max_d: f32, mask: u32) -> Option<(f32, Near)> {
        let q = self.closest(p, max_d, mask)?;
        Some((self.sign(p, &q), q))
    }

    #[inline]
    fn sign(&self, p: V3, q: &Near) -> f32 {
        let d = q.d2.sqrt();
        if dot(sub(p, q.point), self.sdf.pseudo_normal(q)) < 0.0 {
            -d
        } else {
            d
        }
    }

    /// the signed distance by a walk from triangle `start` over the regions in `mask` (see the module's note)
    pub fn track(&self, p: V3, start: u32, mask: u32) -> (f32, Near) {
        let bvh = &self.sdf.bvh;
        let mut cur = bvh.near(p, start);
        let better = |a: &Near, b: &Near| b.d2 < a.d2 || (b.d2 == a.d2 && b.tri < a.tri);
        for _ in 0..WALK {
            let mut best = cur;
            for &t in &self.sdf.across[cur.tri as usize] {
                if t != u32::MAX && self.takes(t, mask) {
                    let q = bvh.near(p, t);
                    if better(&best, &q) {
                        best = q;
                    }
                }
            }
            // at a corner (the closest point's barycentrics are exactly 0 on the other two), every triangle round it
            if cur.bary.iter().filter(|&&w| w == 0.0).count() == 2 {
                let k = cur.bary.iter().position(|&w| w != 0.0).unwrap_or(0);
                let v = bvh.tris[cur.tri as usize][k] as usize;
                for &t in &self.ring[self.ring_start[v] as usize..self.ring_start[v + 1] as usize] {
                    if t != cur.tri && self.takes(t, mask) {
                        let q = bvh.near(p, t);
                        if better(&best, &q) {
                            best = q;
                        }
                    }
                }
            }
            if best.tri == cur.tri {
                break;
            }
            cur = best;
        }
        (self.sign(p, &cur), cur)
    }
}
