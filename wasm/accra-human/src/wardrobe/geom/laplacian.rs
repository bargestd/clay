//! Laplacians and smoothing (B3; PROMPT §7.3, §7.4, §7.6).
//!
//! - `uniform` and `cotangent` give L as a positive semi-definite matrix: L_ij = −w_ij off the diagonal, L_ii = Σ_j
//!   w_ij, with w_ij = 1 (uniform) or (cot α_ij + cot β_ij) / 2 (cotangent, in f64). Then wᵀ·L·w is the Dirichlet
//!   energy §7.6 minimises, and a constant has none.
//! - `lumped_mass`: a third of each triangle's area to each corner.
//! - `smooth`: explicit uniform smoothing, p ← p + λ·(mean of the neighbours − p), Jacobi style (every vertex from the
//!   previous pass's positions, so the order of the vertices doesn't matter), with pinned vertices held.

use super::csr::Csr;
use super::vec::*;

/// each vertex's neighbours, sorted, from the triangles
#[derive(Clone, Debug, PartialEq)]
pub struct Adjacency {
    start: Vec<u32>,
    nb: Vec<u32>,
}

impl Adjacency {
    pub fn of(n: usize, tris: &[[u32; 3]]) -> Adjacency {
        let mut pairs: Vec<(u32, u32)> = Vec::with_capacity(tris.len() * 6);
        for t in tris {
            for k in 0..3 {
                let (a, b) = (t[k], t[(k + 1) % 3]);
                pairs.push((a, b));
                pairs.push((b, a));
            }
        }
        pairs.sort_unstable();
        pairs.dedup();
        let mut start = vec![0u32; n + 1];
        for &(a, _) in &pairs {
            start[a as usize + 1] += 1;
        }
        for v in 0..n {
            start[v + 1] += start[v];
        }
        Adjacency { start, nb: pairs.into_iter().map(|p| p.1).collect() }
    }

    #[inline]
    pub fn neighbours(&self, v: usize) -> &[u32] {
        &self.nb[self.start[v] as usize..self.start[v + 1] as usize]
    }

    pub fn vertices(&self) -> usize {
        self.start.len() - 1
    }
}

pub fn uniform(n: usize, tris: &[[u32; 3]]) -> Csr {
    let adj = Adjacency::of(n, tris);
    let mut t = Vec::with_capacity(adj.nb.len() + n);
    for v in 0..n {
        let nb = adj.neighbours(v);
        for &u in nb {
            t.push((v as u32, u, -1.0));
        }
        t.push((v as u32, v as u32, nb.len() as f64));
    }
    Csr::from_triplets(n, &mut t)
}

#[inline]
fn d3(p: &[f32], i: u32) -> [f64; 3] {
    let i = i as usize * 3;
    [p[i] as f64, p[i + 1] as f64, p[i + 2] as f64]
}

/// cot of the angle at o between a and b
#[inline]
fn cot(o: [f64; 3], a: [f64; 3], b: [f64; 3]) -> f64 {
    let u = [a[0] - o[0], a[1] - o[1], a[2] - o[2]];
    let v = [b[0] - o[0], b[1] - o[1], b[2] - o[2]];
    let d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    let c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let s = (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]).sqrt();
    if s < 1e-24 {
        0.0
    } else {
        (d / s).clamp(-1e6, 1e6)
    }
}

pub fn cotangent(pos: &[f32], tris: &[[u32; 3]]) -> Csr {
    let n = pos.len() / 3;
    let mut t = Vec::with_capacity(tris.len() * 12);
    for tr in tris {
        for k in 0..3 {
            // the edge opposite corner k gets half the cot of the angle at k
            let (o, a, b) = (tr[k], tr[(k + 1) % 3], tr[(k + 2) % 3]);
            let w = 0.5 * cot(d3(pos, o), d3(pos, a), d3(pos, b));
            t.push((a, b, -w));
            t.push((b, a, -w));
            t.push((a, a, w));
            t.push((b, b, w));
        }
    }
    Csr::from_triplets(n, &mut t)
}

pub fn lumped_mass(pos: &[f32], tris: &[[u32; 3]]) -> Vec<f64> {
    let mut m = vec![0.0f64; pos.len() / 3];
    for tr in tris {
        let (a, b, c) = (d3(pos, tr[0]), d3(pos, tr[1]), d3(pos, tr[2]));
        let u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        let area = 0.5 * (x[0] * x[0] + x[1] * x[1] + x[2] * x[2]).sqrt();
        for &k in tr {
            m[k as usize] += area / 3.0;
        }
    }
    m
}

/// `iterations` passes of uniform smoothing with step λ; `pinned` vertices keep their places. `scratch` is reused.
pub fn smooth(pos: &mut [f32], adj: &Adjacency, iterations: u32, lambda: f32, pinned: Option<&[bool]>, scratch: &mut Vec<f32>) {
    let n = adj.vertices();
    scratch.clear();
    scratch.extend_from_slice(&pos[..3 * n]);
    for _ in 0..iterations {
        for v in 0..n {
            let nb = adj.neighbours(v);
            if nb.is_empty() || pinned.is_some_and(|p| p[v]) {
                continue;
            }
            let mut m = [0.0f32; 3];
            for &u in nb {
                m = add(m, get(scratch, u as usize));
            }
            let p = get(scratch, v);
            set(pos, v, mad(p, sub(scale(m, 1.0 / nb.len() as f32), p), lambda));
        }
        scratch[..3 * n].copy_from_slice(&pos[..3 * n]);
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::wardrobe::geom::cg::Dirichlet;
    use crate::wardrobe::geom::tests::Rng;

    /// a w × h grid in z = 0, spacing s, two triangles a cell (counter-clockwise from +z)
    pub fn grid(w: usize, h: usize, s: f32) -> (Vec<f32>, Vec<[u32; 3]>) {
        let pos = (0..w * h).flat_map(|i| [(i % w) as f32 * s, (i / w) as f32 * s, 0.0]).collect();
        let mut tris = Vec::new();
        for y in 0..h - 1 {
            for x in 0..w - 1 {
                let v = (y * w + x) as u32;
                let w = w as u32;
                tris.push([v, v + 1, v + w + 1]);
                tris.push([v, v + w + 1, v + w]);
            }
        }
        (pos, tris)
    }

    #[test]
    fn the_laplacians_are_symmetric_and_kill_constants() {
        let (mut pos, tris) = grid(9, 7, 0.1);
        let mut rng = Rng(9);
        for x in pos.iter_mut() {
            *x += rng.signed() * 0.02;
        }
        for l in [uniform(63, &tris), cotangent(&pos, &tris)] {
            assert!(l.is_symmetric(1e-12));
            let mut y = vec![0.0; 63];
            l.mul(&vec![3.5; 63], &mut y);
            assert!(y.iter().all(|v| v.abs() < 1e-9), "{y:?}");
        }
    }

    #[test]
    fn the_cotangent_laplacian_is_zero_on_a_linear_function_of_a_flat_mesh() {
        // on a planar mesh, L·f = 0 at every interior vertex for linear f (whatever the triangles' shapes)
        let (w, h) = (10, 8);
        let (mut pos, tris) = grid(w, h, 0.1);
        let mut rng = Rng(4);
        for v in 0..w * h {
            let (x, y) = (v % w, v / w);
            if x > 0 && y > 0 && x < w - 1 && y < h - 1 {
                // (under a quarter of the spacing, so no triangle turns over)
                pos[3 * v] += rng.signed() * 0.015;
                pos[3 * v + 1] += rng.signed() * 0.015;
            }
        }
        let l = cotangent(&pos, &tris);
        let f: Vec<f64> = (0..w * h).map(|v| 2.0 * pos[3 * v] as f64 - 0.7 * pos[3 * v + 1] as f64 + 1.0).collect();
        let mut y = vec![0.0; w * h];
        l.mul(&f, &mut y);
        for v in 0..w * h {
            let (x, yy) = (v % w, v / w);
            if x > 0 && yy > 0 && x < w - 1 && yy < h - 1 {
                assert!(y[v].abs() < 1e-5, "{v}: {}", y[v]);
            }
        }
        // equilateral triangles: each edge's weight is cot 60° = 1/√3 (half from each side)
        let s3 = 3f32.sqrt() / 2.0;
        let pos = [0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.5, s3, 0.0, 0.5, -s3, 0.0];
        let l = cotangent(&pos, &[[0, 1, 2], [1, 0, 3]]);
        assert!((l.get(0, 1) + 1.0 / 3f64.sqrt()).abs() < 1e-6, "{}", l.get(0, 1));
        let m = lumped_mass(&pos, &[[0, 1, 2], [1, 0, 3]]);
        assert!((m.iter().sum::<f64>() - 2.0 * 0.5 * s3 as f64).abs() < 1e-6);
    }

    #[test]
    fn inpainting_on_a_strip_comes_out_linear() {
        // §7.6's solve on a strip: weight 1 down the left edge, 0 down the right, the rest unknown
        let (w, h) = (21, 4);
        let (pos, tris) = grid(w, h, 0.05);
        let l = cotangent(&pos, &tris);
        let fixed: Vec<bool> = (0..w * h).map(|v| v % w == 0 || v % w == w - 1).collect();
        let mut x: Vec<f64> = (0..w * h).map(|v| if v % w == 0 { 1.0 } else { 0.0 }).collect();
        let rep = Dirichlet::new(&l, &fixed).solve(&l, &mut x, None, 1e-12, 2000);
        assert!(rep.converged);
        for v in 0..w * h {
            let want = 1.0 - (v % w) as f64 / (w - 1) as f64;
            // (to the f32 rounding of the grid's positions)
            assert!((x[v] - want).abs() < 1e-7, "{v}: {} vs {want}", x[v]);
        }
    }

    #[test]
    fn smoothing_holds_pins_and_flattens_noise() {
        let (w, h) = (12, 12);
        let (mut pos, tris) = grid(w, h, 0.05);
        let mut rng = Rng(6);
        for v in 0..w * h {
            pos[3 * v + 2] = rng.signed() * 0.01;
        }
        let before = pos.clone();
        let pinned: Vec<bool> = (0..w * h).map(|v| v % 5 == 0).collect();
        let adj = Adjacency::of(w * h, &tris);
        let mut scratch = Vec::new();
        smooth(&mut pos, &adj, 10, 0.5, Some(&pinned), &mut scratch);
        let rough = |p: &[f32]| (0..w * h).filter(|&v| !pinned[v]).map(|v| p[3 * v + 2].abs()).sum::<f32>();
        for v in 0..w * h {
            if pinned[v] {
                assert_eq!(get(&pos, v), get(&before, v));
            }
        }
        assert!(rough(&pos) < 0.5 * rough(&before), "{} vs {}", rough(&pos), rough(&before));
        // a flat grid stays flat, its z unchanged
        let (mut flat, _) = grid(w, h, 0.05);
        smooth(&mut flat, &adj, 10, 0.5, None, &mut scratch);
        assert!((0..w * h).all(|v| flat[3 * v + 2] == 0.0));
    }
}
