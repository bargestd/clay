//! The Wardrobe's geometry kernel (Phase B; ADR-0016): everything the fit (Phase C), the weight transfer (D), the
//! layers (E), the hide masks (F) and the importer (H) measure and solve with. No dependency: our BVH, CG and SVD.
//!
//!   vec        3-vectors (f32, as the bakes), Ericson's closest point on a triangle
//!   bvh        B1: closest point with triangle id and barycentrics, radius and k-nearest queries, rays, refit
//!   frame      B2: §7.1's triangle frames, vertex frames, offsets in them
//!   laplacian  B3: uniform and cotangent Laplacians, lumped mass, smoothing with pins
//!   csr, cg    B4: a sparse matrix and the Jacobi-preconditioned conjugate gradient, with a Dirichlet solve
//!   svd3       B5: the 3×3 SVD and Kabsch with the reflection guard (§7.5)
//!   sdf        B6: signed distance by angle-weighted pseudo-normals
//!   strain     B7: §7.9's strain from the deformation gradient
//!
//! Benches: examples/wardrobe_geom_bench.rs (B8).

pub mod bvh;
pub mod cg;
pub mod csr;
pub mod frame;
pub mod laplacian;
pub mod sdf;
pub mod strain;
pub mod svd3;
pub mod vec;

/// the base mesh's triangles, quads split on their 0–2 diagonal (as the bake and contract.ts split them)
pub fn base_triangles(faces: &[[u16; 4]]) -> Vec<[u32; 3]> {
    let mut t = Vec::with_capacity(faces.len() * 2);
    for f in faces {
        t.push([f[0] as u32, f[1] as u32, f[2] as u32]);
        if f[3] != crate::pack::NO_CORNER {
            t.push([f[0] as u32, f[2] as u32, f[3] as u32]);
        }
    }
    t
}

#[cfg(test)]
pub(crate) mod tests {
    /// hm08 at rest: positions and triangles
    pub fn hm08() -> (Vec<f32>, Vec<[u32; 3]>) {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/human/base.bin");
        let base = crate::pack::read_base(&std::fs::read(path).unwrap_or_else(|e| panic!("{path}: {e}"))).unwrap();
        let tris = super::base_triangles(&base.faces);
        (base.pos, tris)
    }

    /// a small fixed random stream (splitmix64), so every test sees the same numbers
    pub struct Rng(pub u64);

    impl Rng {
        pub fn next(&mut self) -> u64 {
            self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
            let mut z = self.0;
            z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
            z ^ (z >> 31)
        }
        /// [0, 1)
        pub fn unit(&mut self) -> f32 {
            (self.next() >> 40) as f32 / (1u64 << 24) as f32
        }
        /// [−1, 1)
        pub fn signed(&mut self) -> f32 {
            2.0 * self.unit() - 1.0
        }
        pub fn below(&mut self, n: usize) -> usize {
            (self.next() % n as u64) as usize
        }
    }

    #[test]
    fn hm08_is_the_base_mesh() {
        let (pos, tris) = hm08();
        assert_eq!(pos.len() / 3, 13380);
        assert_eq!(tris.len(), 26756);
    }
}
