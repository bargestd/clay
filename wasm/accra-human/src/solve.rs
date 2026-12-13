//! The measurement solve (PROMPT.md §3 `measurementsLocked`, the measurement UI): find the body parameters that give
//! the pinned measurements. Levenberg–Marquardt over a few unknowns, with a Jacobian by forward differences, each
//! evaluation measured from weights alone (measure.rs's fast path), so a solve is a few hundred cheap evaluations.
//!
//! - **Unknowns:** each pinned measurement brings its own controls (a fixed table): height the DNA's height, chest
//!   the bust girth control, the inseam both leg-height controls, and so on. The head's girth has none here: the face
//!   is presets and the sculpt (Phase 5), so it is measured and reported but not solved.
//! - **Residuals:** each pin's relative error, plus a small pull of every unknown toward where it started, so the
//!   solve changes as little as it can and an underdetermined pin (two leg controls for one inseam) has one answer.
//! - Unknowns stay in their ranges. A pin out of reach ends as close as it can get, and the report says by how much.

use crate::dna::Params;
use crate::measure::{Measurer, COUNT, NAMES};
use crate::morph;
use crate::pack::Pack;

/// what each measurement may move (names in body.proportions; HEIGHT is body.height)
pub const HEIGHT: &str = "body.height";
pub const UNKNOWNS: [&[&str]; COUNT] = [
    &[HEIGHT],
    &["measure/measure-bust-circ"],
    &["measure/measure-waist-circ"],
    &["measure/measure-hips-circ"],
    &["measure/measure-upperleg-height", "measure/measure-lowerleg-height"],
    &["measure/measure-upperarm-length", "measure/measure-lowerarm-length"],
    &["measure/measure-shoulder-dist"],
    &["measure/measure-neck-circ"],
    &[],
    &["armslegs/hand-scale"],
    &["armslegs/foot-scale"],
];

const PULL: f64 = 1e-4; // staying put: a tie-breaker for underdetermined pins, too weak to trade against a pin
const STEP: f64 = 1e-3;
const TOL: f64 = 2e-4; // 0.02 %

#[derive(Clone, Debug, PartialEq)]
pub struct Report {
    pub before: [f32; COUNT],
    pub after: [f32; COUNT],
    /// the pins' worst relative error at the end
    pub worst: f32,
    pub iterations: u32,
    pub evaluations: u32,
    pub converged: bool,
    /// (unknown, value before, value after)
    pub changed: Vec<(String, f32, f32)>,
}

fn get(p: &Params, name: &str) -> f32 {
    if name == HEIGHT {
        return p.height;
    }
    p.proportions.binary_search_by(|(k, _)| k.as_str().cmp(name)).map(|i| p.proportions[i].1).unwrap_or(0.0)
}

fn set(p: &mut Params, name: &str, x: f32) {
    if name == HEIGHT {
        p.height = x;
        return;
    }
    match p.proportions.binary_search_by(|(k, _)| k.as_str().cmp(name)) {
        Ok(i) => p.proportions[i].1 = x,
        Err(i) => p.proportions.insert(i, (name.to_string(), x)),
    }
}

fn range(name: &str) -> (f64, f64) {
    if name == HEIGHT {
        (0.0, 1.0)
    } else {
        (-1.0, 1.0)
    }
}

/// solve `p` for the pins (measurement index, target in metres); returns the new parameters and a report
pub fn solve(pack: &Pack, m: &mut Measurer, p: &Params, pins: &[(usize, f32)]) -> (Params, Report) {
    let mut names: Vec<&str> = Vec::new();
    for &(i, _) in pins {
        for n in UNKNOWNS[i] {
            if (*n == HEIGHT || pack.control(n).is_some()) && !names.contains(n) {
                names.push(n);
            }
        }
    }
    let k = names.len();
    let x0: Vec<f64> = names.iter().map(|n| get(p, n) as f64).collect();
    let mut evals = 0u32;
    let mut eval = |x: &[f64], evals: &mut u32| -> ([f32; COUNT], Vec<f64>) {
        let mut q = p.clone();
        for (n, v) in names.iter().zip(x) {
            set(&mut q, n, *v as f32);
        }
        *evals += 1;
        let ms = m.from_weights(&morph::weights(pack, &q));
        let mut r: Vec<f64> = pins.iter().map(|&(i, t)| (ms[i] as f64 - t as f64) / t as f64).collect();
        r.extend(x.iter().zip(&x0).map(|(a, b)| PULL * (a - b)));
        (ms, r)
    };
    let cost = |r: &[f64]| r.iter().map(|v| v * v).sum::<f64>();
    let worst = |r: &[f64]| r[..pins.len()].iter().fold(0.0f64, |a, v| a.max(v.abs()));

    let mut x = x0.clone();
    let (before, mut r) = eval(&x, &mut evals);
    let mut after = before;
    let mut mu = 1e-3;
    let mut it = 0u32;
    while it < 40 && k > 0 && worst(&r) > TOL {
        it += 1;
        // the Jacobian by forward differences, stepping inward at an upper bound
        let mut jac = vec![0.0f64; r.len() * k];
        for j in 0..k {
            let (lo, hi) = range(names[j]);
            let h = if x[j] + STEP > hi { -STEP } else { STEP };
            let mut xs = x.clone();
            xs[j] = (xs[j] + h).clamp(lo, hi);
            let (_, rs) = eval(&xs, &mut evals);
            for i in 0..r.len() {
                jac[i * k + j] = (rs[i] - r[i]) / h;
            }
        }
        let mut a = vec![0.0f64; k * k];
        let mut g = vec![0.0f64; k];
        for i in 0..r.len() {
            for c in 0..k {
                g[c] += jac[i * k + c] * r[i];
                for d in 0..k {
                    a[c * k + d] += jac[i * k + c] * jac[i * k + d];
                }
            }
        }
        let mut improved = false;
        for _ in 0..8 {
            let mut aa = a.clone();
            for c in 0..k {
                aa[c * k + c] += mu * a[c * k + c].max(1e-9);
            }
            let Some(delta) = solve_linear(&mut aa, &g.iter().map(|v| -v).collect::<Vec<_>>(), k) else {
                mu *= 10.0;
                continue;
            };
            let xn: Vec<f64> = (0..k).map(|j| { let (lo, hi) = range(names[j]); (x[j] + delta[j]).clamp(lo, hi) }).collect();
            let (mn, rn) = eval(&xn, &mut evals);
            if cost(&rn) < cost(&r) {
                x = xn;
                r = rn;
                after = mn;
                mu = (mu / 3.0).max(1e-9);
                improved = true;
                break;
            }
            mu *= 4.0;
        }
        if !improved {
            break;
        }
    }
    let mut out = p.clone();
    let mut changed = Vec::new();
    for (j, n) in names.iter().enumerate() {
        set(&mut out, n, x[j] as f32);
        if x[j] != x0[j] {
            changed.push((n.to_string(), x0[j] as f32, x[j] as f32));
        }
    }
    let w = worst(&r);
    let report = Report { before, after, worst: w as f32, iterations: it, evaluations: evals, converged: w <= TOL, changed };
    (out, report)
}

/// Gaussian elimination with partial pivoting on a small dense system; None when singular
fn solve_linear(a: &mut [f64], b: &[f64], n: usize) -> Option<Vec<f64>> {
    let mut b = b.to_vec();
    for c in 0..n {
        let p = (c..n).max_by(|&i, &j| a[i * n + c].abs().total_cmp(&a[j * n + c].abs()))?;
        if a[p * n + c].abs() < 1e-14 {
            return None;
        }
        if p != c {
            for k in 0..n {
                a.swap(p * n + k, c * n + k);
            }
            b.swap(p, c);
        }
        for i in c + 1..n {
            let f = a[i * n + c] / a[c * n + c];
            for k in c..n {
                a[i * n + k] -= f * a[c * n + k];
            }
            b[i] -= f * b[c];
        }
    }
    let mut x = vec![0.0; n];
    for c in (0..n).rev() {
        let mut s = b[c];
        for k in c + 1..n {
            s -= a[c * n + k] * x[k];
        }
        x[c] = s / a[c * n + c];
    }
    Some(x)
}

pub fn measure_index(name: &str) -> Option<usize> {
    NAMES.iter().position(|n| *n == name)
}
