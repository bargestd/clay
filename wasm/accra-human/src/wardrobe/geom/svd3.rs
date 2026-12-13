//! The 3×3 SVD and Kabsch (B5; PROMPT §7.5, ADR-0016), in f64.
//!
//! - **SVD:** cyclic Jacobi on AᵀA (V and Σ²), then U = A·V·Σ⁻¹ made orthonormal by Gram-Schmidt, with the columns of
//!   vanishing singular values completed by cross products. Σ comes sorted, largest first.
//! - **Kabsch (§7.5):** H = Σ (x_i − c)(y_i − c′)ᵀ = U·Σ·Vᵀ, R = V·diag(1, 1, det(V·Uᵀ))·Uᵀ, t = c′ − s·R·c. The
//!   determinant term means a reflection is never returned. `rigidScaled` adds s = trace(Σ·D) / Σ|x_i − c|²,
//!   clamped.
//! - **Degenerate groups:** one point only translates; points on a line turn by the shortest arc from the line's
//!   direction to its fitted direction, so the twist about the line stays the identity's (ADR-0016).

use super::vec::V3;

/// row-major: m[row][column]
pub type M3 = [[f64; 3]; 3];

pub const I3: M3 = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

#[inline]
pub fn mul(a: &M3, b: &M3) -> M3 {
    let mut m = [[0.0; 3]; 3];
    for (i, row) in m.iter_mut().enumerate() {
        for (j, x) in row.iter_mut().enumerate() {
            *x = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
        }
    }
    m
}
#[inline]
pub fn transpose(a: &M3) -> M3 {
    [[a[0][0], a[1][0], a[2][0]], [a[0][1], a[1][1], a[2][1]], [a[0][2], a[1][2], a[2][2]]]
}
#[inline]
pub fn det(a: &M3) -> f64 {
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0])
}
#[inline]
pub fn apply(a: &M3, v: [f64; 3]) -> [f64; 3] {
    [a[0][0] * v[0] + a[0][1] * v[1] + a[0][2] * v[2], a[1][0] * v[0] + a[1][1] * v[1] + a[1][2] * v[2], a[2][0] * v[0] + a[2][1] * v[1] + a[2][2] * v[2]]
}
#[inline]
fn col(a: &M3, j: usize) -> [f64; 3] {
    [a[0][j], a[1][j], a[2][j]]
}
#[inline]
fn set_col(a: &mut M3, j: usize, v: [f64; 3]) {
    for (i, x) in v.iter().enumerate() {
        a[i][j] = *x;
    }
}
#[inline]
fn ddot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
#[inline]
fn dcross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
#[inline]
fn dnorm(a: [f64; 3]) -> [f64; 3] {
    let l = ddot(a, a).sqrt();
    if l > 1e-300 {
        [a[0] / l, a[1] / l, a[2] / l]
    } else {
        [0.0; 3]
    }
}
/// a unit vector at right angles to the unit vector a, picked the same way every time
fn perpendicular(a: [f64; 3]) -> [f64; 3] {
    let e = if a[0].abs() <= a[1].abs() && a[0].abs() <= a[2].abs() {
        [1.0, 0.0, 0.0]
    } else if a[1].abs() <= a[2].abs() {
        [0.0, 1.0, 0.0]
    } else {
        [0.0, 0.0, 1.0]
    };
    dnorm(dcross(a, e))
}

const SWEEPS: usize = 12;

/// the symmetric s's eigenvalues and eigenvectors (V's columns), by cyclic Jacobi
fn jacobi(mut s: M3) -> ([f64; 3], M3) {
    let mut v = I3;
    let scale = s[0][0].abs() + s[1][1].abs() + s[2][2].abs();
    for _ in 0..SWEEPS {
        let off = s[0][1] * s[0][1] + s[0][2] * s[0][2] + s[1][2] * s[1][2];
        if off <= 1e-30 * scale * scale || off == 0.0 {
            break;
        }
        for (p, q) in [(0usize, 1usize), (0, 2), (1, 2)] {
            if s[p][q] == 0.0 {
                continue;
            }
            // the rotation that zeroes s[p][q] (Golub and Van Loan's symmetric Schur step)
            let theta = (s[q][q] - s[p][p]) / (2.0 * s[p][q]);
            let t = theta.signum() / (theta.abs() + (theta * theta + 1.0).sqrt());
            let t = if theta == 0.0 { 1.0 } else { t };
            let c = 1.0 / (t * t + 1.0).sqrt();
            let sn = t * c;
            let mut j = I3;
            j[p][p] = c;
            j[q][q] = c;
            j[p][q] = sn;
            j[q][p] = -sn;
            s = mul(&transpose(&j), &mul(&s, &j));
            s[p][q] = 0.0;
            s[q][p] = 0.0;
            v = mul(&v, &j);
        }
    }
    ([s[0][0], s[1][1], s[2][2]], v)
}

/// a = U·diag(σ)·Vᵀ, σ largest first and never negative, U and V orthogonal. σᵢ is |A·vᵢ| rather than √λᵢ, which
/// would keep only half the digits of a small singular value; a column of U whose σ vanishes (or whose Gram-Schmidt
/// residual does) is completed by a cross product, so U is always orthonormal.
pub fn svd3(a: &M3) -> (M3, [f64; 3], M3) {
    let (_, v0) = jacobi(mul(&transpose(a), a));
    let norm = |x: [f64; 3]| ddot(x, x).sqrt();
    let mut pairs: [(f64, usize); 3] = [0, 1, 2].map(|i| (norm(apply(a, col(&v0, i))), i));
    pairs.sort_by(|x, y| y.0.total_cmp(&x.0).then(x.1.cmp(&y.1)));
    let mut v = [[0.0; 3]; 3];
    let mut sig = [0.0; 3];
    for (k, &(s, i)) in pairs.iter().enumerate() {
        set_col(&mut v, k, col(&v0, i));
        sig[k] = s;
    }
    let tiny = 1e-12 * sig[0].max(1e-300);
    let rest = |w: [f64; 3], us: &[[f64; 3]]| {
        let mut r = w;
        for u in us {
            let d = ddot(*u, r);
            r = [r[0] - d * u[0], r[1] - d * u[1], r[2] - d * u[2]];
        }
        r
    };
    let u1 = if sig[0] > 1e-300 { dnorm(apply(a, col(&v, 0))) } else { [1.0, 0.0, 0.0] };
    let w2 = rest(apply(a, col(&v, 1)), &[u1]);
    let u2 = if sig[1] > tiny && norm(w2) > tiny { dnorm(w2) } else { perpendicular(u1) };
    let w3 = rest(apply(a, col(&v, 2)), &[u1, u2]);
    let u3 = if sig[2] > tiny && norm(w3) > tiny { dnorm(w3) } else { dcross(u1, u2) };
    let mut u = [[0.0; 3]; 3];
    set_col(&mut u, 0, u1);
    set_col(&mut u, 1, u2);
    set_col(&mut u, 2, u3);
    for s in sig.iter_mut().skip(1) {
        if *s <= tiny {
            *s = 0.0;
        }
    }
    (u, sig, v)
}

/// a rigid (or uniformly scaled) motion: y = s·R·x + t
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rigid {
    pub r: M3,
    pub t: [f64; 3],
    pub s: f64,
}

impl Rigid {
    pub const IDENTITY: Rigid = Rigid { r: I3, t: [0.0; 3], s: 1.0 };

    #[inline]
    pub fn apply(&self, x: V3) -> V3 {
        let p = apply(&self.r, [x[0] as f64, x[1] as f64, x[2] as f64]);
        [(self.s * p[0] + self.t[0]) as f32, (self.s * p[1] + self.t[1]) as f32, (self.s * p[2] + self.t[2]) as f32]
    }
}

/// the rotation taking unit a to unit b by the shortest arc
fn arc(a: [f64; 3], b: [f64; 3]) -> M3 {
    let c = ddot(a, b);
    if c < -1.0 + 1e-12 {
        // half a turn about an axis at right angles to a
        let k = perpendicular(a);
        let mut m = [[0.0; 3]; 3];
        for (i, row) in m.iter_mut().enumerate() {
            for (j, x) in row.iter_mut().enumerate() {
                *x = 2.0 * k[i] * k[j] - if i == j { 1.0 } else { 0.0 };
            }
        }
        return m;
    }
    let v = dcross(a, b);
    let k = 1.0 / (1.0 + c);
    // R = I + [v]× + [v]×²/(1 + c)
    [
        [1.0 - k * (v[1] * v[1] + v[2] * v[2]), -v[2] + k * v[0] * v[1], v[1] + k * v[0] * v[2]],
        [v[2] + k * v[0] * v[1], 1.0 - k * (v[0] * v[0] + v[2] * v[2]), -v[0] + k * v[1] * v[2]],
        [-v[1] + k * v[0] * v[2], v[0] + k * v[1] * v[2], 1.0 - k * (v[0] * v[0] + v[1] * v[1])],
    ]
}

/// §7.5's fit of the rest points x to the fitted points y. `scale`: rigidScaled's clamp on s, or None for rigid
pub fn kabsch(x: &[V3], y: &[V3], scale: Option<(f64, f64)>) -> Rigid {
    let n = x.len().min(y.len());
    if n == 0 {
        return Rigid::IDENTITY;
    }
    let mut c = [0.0f64; 3];
    let mut c2 = [0.0f64; 3];
    for i in 0..n {
        for a in 0..3 {
            c[a] += x[i][a] as f64;
            c2[a] += y[i][a] as f64;
        }
    }
    for a in 0..3 {
        c[a] /= n as f64;
        c2[a] /= n as f64;
    }
    let mut h = [[0.0f64; 3]; 3];
    let mut spread = 0.0;
    for i in 0..n {
        let dx = [x[i][0] as f64 - c[0], x[i][1] as f64 - c[1], x[i][2] as f64 - c[2]];
        let dy = [y[i][0] as f64 - c2[0], y[i][1] as f64 - c2[1], y[i][2] as f64 - c2[2]];
        for r in 0..3 {
            for k in 0..3 {
                h[r][k] += dx[r] * dy[k];
            }
        }
        spread += ddot(dx, dx);
    }
    let (u, sig, v) = svd3(&h);
    let (r, tr) = if n == 1 || sig[0] <= 1e-300 {
        (I3, 0.0)
    } else if sig[1] <= 1e-9 * sig[0] {
        // on a line: H = σ₁·u₁·v₁ᵀ, so the line's direction u₁ goes to v₁
        (arc(col(&u, 0), col(&v, 0)), sig[0])
    } else {
        let d = det(&mul(&v, &transpose(&u)));
        let d = if d < 0.0 { -1.0 } else { 1.0 };
        let dm = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, d]];
        (mul(&v, &mul(&dm, &transpose(&u))), sig[0] + sig[1] + d * sig[2])
    };
    let s = match scale {
        Some((lo, hi)) if spread > 1e-300 => (tr / spread).clamp(lo, hi),
        _ => 1.0,
    };
    let rc = apply(&r, c);
    Rigid { r, t: [c2[0] - s * rc[0], c2[1] - s * rc[1], c2[2] - s * rc[2]], s }
}

/// the RMS distance between the motion of x and y (I6's measure)
pub fn rms(x: &[V3], y: &[V3], m: &Rigid) -> f64 {
    let n = x.len().min(y.len());
    if n == 0 {
        return 0.0;
    }
    let mut s = 0.0;
    for i in 0..n {
        let p = m.apply(x[i]);
        for a in 0..3 {
            s += ((p[a] - y[i][a]) as f64).powi(2);
        }
    }
    (s / n as f64).sqrt()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wardrobe::geom::tests::Rng;

    fn random_rotation(rng: &mut Rng) -> M3 {
        // a unit quaternion
        let q = {
            let q = [rng.signed() as f64, rng.signed() as f64, rng.signed() as f64, rng.signed() as f64];
            let l = (q.iter().map(|x| x * x).sum::<f64>()).sqrt();
            q.map(|x| x / l)
        };
        let (w, x, y, z) = (q[0], q[1], q[2], q[3]);
        [
            [1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y - w * z), 2.0 * (x * z + w * y)],
            [2.0 * (x * y + w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z - w * x)],
            [2.0 * (x * z - w * y), 2.0 * (y * z + w * x), 1.0 - 2.0 * (x * x + y * y)],
        ]
    }

    fn close(a: &M3, b: &M3, tol: f64) -> bool {
        (0..3).all(|i| (0..3).all(|j| (a[i][j] - b[i][j]).abs() <= tol))
    }

    #[test]
    fn the_svd_reconstructs_its_matrix() {
        let mut rng = Rng(21);
        for k in 0..500 {
            let mut a = [[0.0; 3]; 3];
            for row in a.iter_mut() {
                for x in row.iter_mut() {
                    *x = rng.signed() as f64;
                }
            }
            if k % 5 == 0 {
                // rank 2
                a[2] = [a[0][0] + a[1][0], a[0][1] + a[1][1], a[0][2] + a[1][2]];
            }
            let (u, s, v) = svd3(&a);
            assert!(s[0] >= s[1] && s[1] >= s[2] && s[2] >= 0.0, "{s:?}");
            let d = [[s[0], 0.0, 0.0], [0.0, s[1], 0.0], [0.0, 0.0, s[2]]];
            let back = mul(&u, &mul(&d, &transpose(&v)));
            assert!(close(&back, &a, 1e-10), "{k}: {back:?} vs {a:?}");
            assert!(close(&mul(&transpose(&u), &u), &I3, 1e-10));
            assert!(close(&mul(&transpose(&v), &v), &I3, 1e-10));
        }
    }

    #[test]
    fn kabsch_recovers_rotations_and_scales() {
        let mut rng = Rng(22);
        for _ in 0..300 {
            let r = random_rotation(&mut rng);
            let t = [rng.signed() as f64, rng.signed() as f64, rng.signed() as f64];
            let x: Vec<V3> = (0..12).map(|_| [rng.signed() * 0.05, rng.signed() * 0.05, rng.signed() * 0.05]).collect();
            let m = Rigid { r, t, s: 1.0 };
            let y: Vec<V3> = x.iter().map(|&p| m.apply(p)).collect();
            let fit = kabsch(&x, &y, None);
            assert!(close(&fit.r, &r, 1e-5), "{:?} vs {r:?}", fit.r);
            assert!(rms(&x, &y, &fit) < 1e-7);
            assert!((det(&fit.r) - 1.0).abs() < 1e-10);
            // scaled by 1.06: rigidScaled finds it, and its clamp holds it to [0.9, 1.1]
            let ms = Rigid { r, t, s: 1.06 };
            let ys: Vec<V3> = x.iter().map(|&p| ms.apply(p)).collect();
            assert!((kabsch(&x, &ys, Some((0.9, 1.1))).s - 1.06).abs() < 1e-5);
            let mb = Rigid { r, t, s: 1.5 };
            let yb: Vec<V3> = x.iter().map(|&p| mb.apply(p)).collect();
            assert!((kabsch(&x, &yb, Some((0.9, 1.1))).s - 1.1).abs() < 1e-12);
        }
    }

    #[test]
    fn a_reflection_is_never_returned() {
        let mut rng = Rng(23);
        for _ in 0..100 {
            let x: Vec<V3> = (0..10).map(|_| [rng.signed(), rng.signed(), rng.signed()]).collect();
            // the mirror image in x = 0
            let y: Vec<V3> = x.iter().map(|p| [-p[0], p[1], p[2]]).collect();
            let fit = kabsch(&x, &y, None);
            assert!((det(&fit.r) - 1.0).abs() < 1e-10);
            assert!(rms(&x, &y, &fit) > 1e-3);
        }
    }

    #[test]
    fn coplanar_collinear_and_single_points() {
        let mut rng = Rng(24);
        for _ in 0..100 {
            let r = random_rotation(&mut rng);
            let m = Rigid { r, t: [0.1, -0.2, 0.3], s: 1.0 };
            // a flat ring (a button)
            let x: Vec<V3> = (0..8).map(|k| {
                let a = k as f32 * 0.785;
                [a.cos() * 0.01, a.sin() * 0.01, 0.0]
            }).collect();
            let y: Vec<V3> = x.iter().map(|&p| m.apply(p)).collect();
            let fit = kabsch(&x, &y, None);
            assert!(rms(&x, &y, &fit) < 1e-7);
            assert!(close(&fit.r, &r, 1e-5));
            // on a line: the line goes to its fitted direction, with no twist added
            let x: Vec<V3> = (0..5).map(|k| [k as f32 * 0.02, 0.0, 0.0]).collect();
            let y: Vec<V3> = x.iter().map(|&p| m.apply(p)).collect();
            let fit = kabsch(&x, &y, None);
            assert!(rms(&x, &y, &fit) < 1e-7);
            assert!((det(&fit.r) - 1.0).abs() < 1e-10);
            let dir = apply(&fit.r, [1.0, 0.0, 0.0]);
            let want = apply(&r, [1.0, 0.0, 0.0]);
            assert!((ddot(dir, want) - 1.0).abs() < 1e-9);
            // one point: a translation
            let fit = kabsch(&[[0.1, 0.2, 0.3]], &[[0.4, 0.4, 0.4]], None);
            assert_eq!(fit.r, I3);
            assert!(rms(&[[0.1, 0.2, 0.3]], &[[0.4, 0.4, 0.4]], &fit) < 1e-7);
        }
    }
}
