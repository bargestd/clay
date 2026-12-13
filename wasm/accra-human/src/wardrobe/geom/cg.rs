//! Jacobi-preconditioned conjugate gradient in f64 (B4; ADR-0016), and the Dirichlet solve the weight inpainting
//! (§7.6) and the relaxation (§7.4) use: some values fixed, the rest solved for.
//!
//! Deterministic: sums in a fixed order, no parallel reductions. Scratch buffers are kept in the solver, so several
//! right-hand sides (one per bone in §7.6) share the matrix, the preconditioner and the memory.

use super::csr::Csr;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct CgReport {
    pub iterations: u32,
    /// ‖b − A·x‖ / ‖b‖ at the end
    pub residual: f64,
    pub converged: bool,
}

/// a solver for one symmetric positive-definite matrix
#[derive(Clone, Debug)]
pub struct Pcg {
    inv_diag: Vec<f64>,
    r: Vec<f64>,
    z: Vec<f64>,
    p: Vec<f64>,
    q: Vec<f64>,
}

#[inline]
fn dot(a: &[f64], b: &[f64]) -> f64 {
    let mut s = 0.0;
    for i in 0..a.len() {
        s += a[i] * b[i];
    }
    s
}

impl Pcg {
    pub fn new(a: &Csr) -> Pcg {
        let n = a.n;
        let inv_diag = a.diag().iter().map(|&d| if d.abs() > 1e-300 { 1.0 / d } else { 1.0 }).collect();
        Pcg { inv_diag, r: vec![0.0; n], z: vec![0.0; n], p: vec![0.0; n], q: vec![0.0; n] }
    }

    /// A·x = b from the guess in x, to a relative residual of `tol` or `max_iter` iterations
    pub fn solve(&mut self, a: &Csr, b: &[f64], x: &mut [f64], tol: f64, max_iter: u32) -> CgReport {
        let n = a.n;
        let bn = dot(b, b).sqrt();
        if bn == 0.0 {
            x.iter_mut().for_each(|v| *v = 0.0);
            return CgReport { iterations: 0, residual: 0.0, converged: true };
        }
        a.mul(x, &mut self.q);
        for i in 0..n {
            self.r[i] = b[i] - self.q[i];
            self.z[i] = self.inv_diag[i] * self.r[i];
            self.p[i] = self.z[i];
        }
        let mut rz = dot(&self.r, &self.z);
        let mut res = dot(&self.r, &self.r).sqrt() / bn;
        let mut it = 0;
        while res > tol && it < max_iter {
            a.mul(&self.p, &mut self.q);
            let pq = dot(&self.p, &self.q);
            if pq <= 0.0 {
                // not positive definite along p (or p is zero): stop where it is
                break;
            }
            let alpha = rz / pq;
            for i in 0..n {
                x[i] += alpha * self.p[i];
                self.r[i] -= alpha * self.q[i];
                self.z[i] = self.inv_diag[i] * self.r[i];
            }
            let rz2 = dot(&self.r, &self.z);
            let beta = rz2 / rz;
            rz = rz2;
            for i in 0..n {
                self.p[i] = self.z[i] + beta * self.p[i];
            }
            res = dot(&self.r, &self.r).sqrt() / bn;
            it += 1;
        }
        CgReport { iterations: it, residual: res, converged: res <= tol }
    }
}

/// A·x = rhs with the entries `fixed` marks held at their values in x: the unknown block solved alone,
/// A_uu·x_u = rhs_u − A_uf·x_f, which is symmetric positive definite when A is a Laplacian and one fixed vertex at
/// least touches each part of the mesh.
#[derive(Clone, Debug)]
pub struct Dirichlet {
    block: Csr,
    /// each unknown's index in the full system
    unknown: Vec<u32>,
    fixed: Vec<bool>,
    pcg: Pcg,
    b: Vec<f64>,
    xu: Vec<f64>,
}

impl Dirichlet {
    pub fn new(a: &Csr, fixed: &[bool]) -> Dirichlet {
        let keep: Vec<bool> = fixed.iter().map(|&f| !f).collect();
        let (block, _) = a.block(&keep);
        let unknown: Vec<u32> = (0..a.n as u32).filter(|&i| !fixed[i as usize]).collect();
        let pcg = Pcg::new(&block);
        let m = unknown.len();
        Dirichlet { block, unknown, fixed: fixed.to_vec(), pcg, b: vec![0.0; m], xu: vec![0.0; m] }
    }

    pub fn unknowns(&self) -> usize {
        self.unknown.len()
    }

    /// x's fixed entries are the boundary values, its unknown entries the first guess; they are replaced by the
    /// solution. `rhs` is zero when None (the Laplace equation, as the inpainting's)
    pub fn solve(&mut self, a: &Csr, x: &mut [f64], rhs: Option<&[f64]>, tol: f64, max_iter: u32) -> CgReport {
        for (k, &i) in self.unknown.iter().enumerate() {
            let i = i as usize;
            let (cols, vals) = a.row(i);
            let mut s = rhs.map_or(0.0, |r| r[i]);
            for j in 0..cols.len() {
                let c = cols[j] as usize;
                if self.fixed[c] {
                    s -= vals[j] * x[c];
                }
            }
            self.b[k] = s;
            self.xu[k] = x[i];
        }
        let rep = self.pcg.solve(&self.block, &self.b, &mut self.xu, tol, max_iter);
        for (k, &i) in self.unknown.iter().enumerate() {
            x[i as usize] = self.xu[k];
        }
        rep
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wardrobe::geom::tests::Rng;

    #[test]
    fn poisson_1d_meets_its_analytic_solution() {
        // −u'' = π² sin(πx) on (0, 1), u(0) = u(1) = 0: u = sin(πx); second order in h
        let n = 199;
        let h = 1.0 / (n + 1) as f64;
        let mut t = Vec::new();
        for i in 0..n as u32 {
            t.push((i, i, 2.0 / (h * h)));
            if i > 0 {
                t.push((i, i - 1, -1.0 / (h * h)));
            }
            if (i as usize) < n - 1 {
                t.push((i, i + 1, -1.0 / (h * h)));
            }
        }
        let a = Csr::from_triplets(n, &mut t);
        let pi = std::f64::consts::PI;
        let b: Vec<f64> = (0..n).map(|i| pi * pi * (pi * (i + 1) as f64 * h).sin()).collect();
        let mut x = vec![0.0; n];
        let rep = Pcg::new(&a).solve(&a, &b, &mut x, 1e-12, 2000);
        assert!(rep.converged, "{rep:?}");
        let err = (0..n).map(|i| (x[i] - (pi * (i + 1) as f64 * h).sin()).abs()).fold(0.0, f64::max);
        assert!(err < 3e-5, "{err}");
    }

    #[test]
    fn laplace_2d_reproduces_a_harmonic_quadratic() {
        // the 5-point stencil is exact for u = x² − y² (harmonic): the solve gives it back to the tolerance
        let (w, h) = (24usize, 17usize);
        let idx = |x: usize, y: usize| (y * w + x) as u32;
        let mut t = Vec::new();
        for y in 0..h {
            for x in 0..w {
                let i = idx(x, y);
                let mut d = 0.0;
                for (dx, dy) in [(-1i32, 0i32), (1, 0), (0, -1), (0, 1)] {
                    let (nx, ny) = (x as i32 + dx, y as i32 + dy);
                    if nx >= 0 && ny >= 0 && (nx as usize) < w && (ny as usize) < h {
                        t.push((i, idx(nx as usize, ny as usize), -1.0));
                        d += 1.0;
                    }
                }
                t.push((i, i, d));
            }
        }
        let a = Csr::from_triplets(w * h, &mut t);
        assert!(a.is_symmetric(0.0));
        let u = |x: usize, y: usize| (x as f64 * 0.1).powi(2) - (y as f64 * 0.1).powi(2);
        let fixed: Vec<bool> = (0..w * h).map(|i| i % w == 0 || i % w == w - 1 || i / w == 0 || i / w == h - 1).collect();
        let mut x: Vec<f64> = (0..w * h).map(|i| if fixed[i] { u(i % w, i / w) } else { 0.0 }).collect();
        let mut d = Dirichlet::new(&a, &fixed);
        let rep = d.solve(&a, &mut x, None, 1e-13, 5000);
        assert!(rep.converged, "{rep:?}");
        let err = (0..w * h).map(|i| (x[i] - u(i % w, i / w)).abs()).fold(0.0, f64::max);
        assert!(err < 1e-10, "{err}");
    }

    #[test]
    fn random_spd_systems_match_a_dense_cholesky() {
        let mut rng = Rng(42);
        for n in [5usize, 30, 120] {
            // A = Bᵀ·B + I with a sparse B
            let mut dense = vec![vec![0.0f64; n]; n];
            let mut bm = vec![vec![0.0f64; n]; n];
            for (i, row) in bm.iter_mut().enumerate() {
                row[i] = 1.0 + rng.unit() as f64;
                for _ in 0..3 {
                    row[rng.below(n)] += rng.signed() as f64;
                }
            }
            for i in 0..n {
                for j in 0..n {
                    dense[i][j] = (0..n).map(|k| bm[k][i] * bm[k][j]).sum::<f64>() + if i == j { 1.0 } else { 0.0 };
                }
            }
            let mut t = Vec::new();
            for (i, row) in dense.iter().enumerate() {
                for (j, &v) in row.iter().enumerate() {
                    if v != 0.0 {
                        t.push((i as u32, j as u32, v));
                    }
                }
            }
            let a = Csr::from_triplets(n, &mut t);
            let b: Vec<f64> = (0..n).map(|_| rng.signed() as f64).collect();
            // dense Cholesky: L·Lᵀ = A, then two triangular solves
            let mut l = vec![vec![0.0f64; n]; n];
            for i in 0..n {
                for j in 0..=i {
                    let s: f64 = (0..j).map(|k| l[i][k] * l[j][k]).sum();
                    l[i][j] = if i == j { (dense[i][i] - s).sqrt() } else { (dense[i][j] - s) / l[j][j] };
                }
            }
            let mut y = vec![0.0; n];
            for i in 0..n {
                y[i] = (b[i] - (0..i).map(|k| l[i][k] * y[k]).sum::<f64>()) / l[i][i];
            }
            let mut want = vec![0.0; n];
            for i in (0..n).rev() {
                want[i] = (y[i] - (i + 1..n).map(|k| l[k][i] * want[k]).sum::<f64>()) / l[i][i];
            }
            let mut x = vec![0.0; n];
            let rep = Pcg::new(&a).solve(&a, &b, &mut x, 1e-12, 10 * n as u32);
            assert!(rep.converged, "n {n}: {rep:?}");
            let scale = want.iter().fold(0.0f64, |m, v| m.max(v.abs()));
            let err = x.iter().zip(&want).fold(0.0f64, |m, (a, b)| m.max((a - b).abs()));
            assert!(err <= 1e-9 * scale.max(1.0), "n {n}: {err}");
        }
    }

    #[test]
    fn the_same_system_gives_the_same_bits() {
        let mut t = vec![(0, 0, 4.0), (0, 1, -1.0), (1, 0, -1.0), (1, 1, 4.0), (1, 2, -1.0), (2, 1, -1.0), (2, 2, 4.0)];
        let a = Csr::from_triplets(3, &mut t);
        let b = [1.0, 2.0, 3.0];
        let (mut x, mut y) = ([0.0; 3], [0.0; 3]);
        Pcg::new(&a).solve(&a, &b, &mut x, 1e-14, 50);
        Pcg::new(&a).solve(&a, &b, &mut y, 1e-14, 50);
        assert_eq!(x.map(f64::to_bits), y.map(f64::to_bits));
    }
}
