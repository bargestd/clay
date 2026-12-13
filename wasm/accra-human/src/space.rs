//! The plausibility space (PROMPT.md §3; PLAN.md Phase 2): a Gaussian over identity coefficients, fitted to examples,
//! with Mahalanobis distance to say how unusual a face is and a pull back inside when randomise or blend overshoots.
//!
//! - **Fit:** the mean and covariance of the samples, then the covariance's eigenvectors by cyclic Jacobi rotations
//!   (fixed sweep order, so the same samples give the same basis everywhere), sorted by variance.
//! - **Distance:** d² = Σ_k (v_k · (x − μ))² / (λ_k + floor). The floor gives every direction some variance, so a
//!   direction the samples never moved in counts, at the samples' own scale, and the distance stays finite.
//! - **Pull:** d is a norm in the whitened space, so moving x toward μ scales d linearly: x' = μ + (x − μ)·(d_max / d).
//!
//! Today it is fitted to the face's 16 placeholder presets (`FaceSpace`): the machinery, not a model of faces. The
//! face library (Phase 4b) replaces the samples; nothing here changes.

use crate::dna::Params;
use crate::morph;
use crate::pack::{ControlKind, Group, Pack};

#[derive(Clone)]
pub struct Space {
    pub dim: usize,
    pub samples: usize,
    pub mean: Vec<f64>,
    /// variances, largest first
    pub eigvals: Vec<f64>,
    /// eigenvectors, one per row (row k goes with eigvals[k])
    pub eigvecs: Vec<f64>,
    pub floor: f64,
}

/// eigenvalues and eigenvectors (rows) of a symmetric matrix by cyclic Jacobi; `a` is destroyed
pub fn jacobi(a: &mut [f64], n: usize) -> (Vec<f64>, Vec<f64>) {
    let mut v = vec![0.0f64; n * n];
    for i in 0..n {
        v[i * n + i] = 1.0;
    }
    for _sweep in 0..64 {
        let mut off = 0.0;
        for p in 0..n {
            for q in p + 1..n {
                off += a[p * n + q] * a[p * n + q];
            }
        }
        if off < 1e-30 {
            break;
        }
        for p in 0..n {
            for q in p + 1..n {
                let apq = a[p * n + q];
                if apq.abs() < 1e-300 {
                    continue;
                }
                let theta = (a[q * n + q] - a[p * n + p]) / (2.0 * apq);
                let t = theta.signum() / (theta.abs() + (theta * theta + 1.0).sqrt());
                let t = if theta == 0.0 { 1.0 } else { t };
                let c = 1.0 / (t * t + 1.0).sqrt();
                let s = t * c;
                for k in 0..n {
                    let (akp, akq) = (a[k * n + p], a[k * n + q]);
                    a[k * n + p] = c * akp - s * akq;
                    a[k * n + q] = s * akp + c * akq;
                }
                for k in 0..n {
                    let (apk, aqk) = (a[p * n + k], a[q * n + k]);
                    a[p * n + k] = c * apk - s * aqk;
                    a[q * n + k] = s * apk + c * aqk;
                }
                for k in 0..n {
                    let (vkp, vkq) = (v[k * n + p], v[k * n + q]);
                    v[k * n + p] = c * vkp - s * vkq;
                    v[k * n + q] = s * vkp + c * vkq;
                }
            }
        }
    }
    // columns of v are the eigenvectors; sort by eigenvalue, largest first (ties by index: stable)
    let mut order: Vec<usize> = (0..n).collect();
    order.sort_by(|&i, &j| a[j * n + j].total_cmp(&a[i * n + i]).then(i.cmp(&j)));
    let vals = order.iter().map(|&i| a[i * n + i]).collect();
    let mut rows = vec![0.0f64; n * n];
    for (r, &i) in order.iter().enumerate() {
        // a sign convention so the basis is the same wherever it is computed: the largest component positive
        let col: Vec<f64> = (0..n).map(|k| v[k * n + i]).collect();
        let big = col.iter().enumerate().max_by(|a, b| a.1.abs().total_cmp(&b.1.abs()).then(b.0.cmp(&a.0))).map(|(k, _)| k).unwrap_or(0);
        let sign = if col[big] < 0.0 { -1.0 } else { 1.0 };
        for k in 0..n {
            rows[r * n + k] = sign * col[k];
        }
    }
    (vals, rows)
}

impl Space {
    pub fn fit(samples: &[Vec<f64>], floor: f64) -> Space {
        let n = samples.len();
        let dim = samples.first().map(|s| s.len()).unwrap_or(0);
        let mut mean = vec![0.0; dim];
        for s in samples {
            for k in 0..dim {
                mean[k] += s[k];
            }
        }
        for m in mean.iter_mut() {
            *m /= n.max(1) as f64;
        }
        let mut cov = vec![0.0; dim * dim];
        for s in samples {
            for i in 0..dim {
                let di = s[i] - mean[i];
                if di == 0.0 {
                    continue;
                }
                for j in 0..dim {
                    cov[i * dim + j] += di * (s[j] - mean[j]);
                }
            }
        }
        let denom = (n.max(2) - 1) as f64;
        for c in cov.iter_mut() {
            *c /= denom;
        }
        let (mut eigvals, eigvecs) = jacobi(&mut cov, dim);
        for e in eigvals.iter_mut() {
            *e = e.max(0.0); // rounding can leave a tiny negative on a rank-deficient covariance
        }
        Space { dim, samples: n, mean, eigvals, eigvecs, floor }
    }

    /// whitened coordinates: per component, (v_k · (x − μ)) / sqrt(λ_k + floor)
    pub fn whiten(&self, x: &[f64]) -> Vec<f64> {
        (0..self.dim)
            .map(|k| {
                let row = &self.eigvecs[k * self.dim..(k + 1) * self.dim];
                let p: f64 = row.iter().zip(x).zip(&self.mean).map(|((v, x), m)| v * (x - m)).sum();
                p / (self.eigvals[k] + self.floor).sqrt()
            })
            .collect()
    }

    pub fn mahalanobis(&self, x: &[f64]) -> f64 {
        self.whiten(x).iter().map(|z| z * z).sum::<f64>().sqrt()
    }

    /// x moved straight toward the mean until its distance is at most d_max
    pub fn pull(&self, x: &[f64], d_max: f64) -> Vec<f64> {
        let d = self.mahalanobis(x);
        if d <= d_max || d == 0.0 {
            return x.to_vec();
        }
        let f = d_max / d;
        x.iter().zip(&self.mean).map(|(x, m)| m + (x - m) * f).collect()
    }

    /// the share of the samples' variance the first k components hold
    pub fn explained(&self, k: usize) -> f64 {
        let total: f64 = self.eigvals.iter().sum();
        if total == 0.0 {
            return 0.0;
        }
        self.eigvals.iter().take(k).sum::<f64>() / total
    }
}

/// the face's space: one coordinate per face control, fitted to the pack's presets
#[derive(Clone)]
pub struct FaceSpace {
    pub space: Space,
    /// face controls' indices in the pack, in coordinate order
    pub controls: Vec<usize>,
    /// the largest distance among the samples, and the threshold called unusual (1.5 times it)
    pub sample_max: f64,
    pub unusual: f64,
}

/// the variance floor as a share of the samples' mean variance per coordinate (shrinkage toward a sphere). With 16
/// samples in 98 dimensions most directions are ones the samples never moved in: there they say nothing, they don't
/// forbid. A fixed floor of 1e-3 (s.d. 0.03) called a two-preset blend with another preset's nose unusual (d 12 against
/// 5.6); a floor at the samples' own scale keeps "unusual" for faces far from all of them.
pub const FACE_FLOOR_SHARE: f64 = 1.0;

impl FaceSpace {
    pub fn new(pack: &Pack) -> FaceSpace {
        // the shape block only: the asymmetry rides on face.asymmetry, and the identity block is measured on its own (ADR-0009)
        let controls: Vec<usize> = (0..pack.controls.len()).filter(|&c| pack.controls[c].group == Group::Face && pack.controls[c].kind == ControlKind::Shape).collect();
        let samples: Vec<Vec<f64>> = pack
            .presets
            .iter()
            .map(|p| {
                let mut v = vec![0.0; controls.len()];
                for &(c, x) in &p.controls {
                    if let Ok(i) = controls.binary_search(&(c as usize)) {
                        v[i] = x as f64;
                    }
                }
                v
            })
            .collect();
        let mut space = Space::fit(&samples, 0.0);
        let mean_var = space.eigvals.iter().sum::<f64>() / space.dim.max(1) as f64;
        space.floor = if mean_var > 0.0 { FACE_FLOOR_SHARE * mean_var } else { 1e-3 };
        let sample_max = samples.iter().map(|s| space.mahalanobis(s)).fold(0.0, f64::max);
        FaceSpace { space, controls, sample_max, unusual: 1.5 * sample_max }
    }

    /// a DNA's face as coordinates: its control values after the preset and region blends
    pub fn coords(&self, pack: &Pack, p: &Params) -> Vec<f64> {
        let mut unknown = Vec::new();
        let v = morph::face_values(pack, p, &mut unknown);
        self.controls.iter().map(|&c| v[c] as f64).collect()
    }
}
