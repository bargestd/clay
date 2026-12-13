//! Strain from the deformation gradient (B7; PROMPT §7.9). Per triangle, F (2×2) maps the rest triangle's edges,
//! in its own plane's frame, to the fitted triangle's, in its own: F = Ds·Dm⁻¹. Its singular values σ₁ ≥ σ₂ are the
//! principal stretches (frames don't change them), and strain = max(|σ₁ − 1|, |σ₂ − 1|): §7.9 warns above 0.25 and
//! fails above 0.5.

use super::frame::Frame;
use super::vec::*;

/// the edges b − a and c − a in the triangle's own frame: the 2×2 matrix [[x_b, x_c], [y_b, y_c]]
fn edges_2d(a: V3, b: V3, c: V3) -> [[f64; 2]; 2] {
    let f = Frame::of_triangle(a, b, c);
    let (u, v) = (sub(b, a), sub(c, a));
    [[dot(u, f.e1) as f64, dot(v, f.e1) as f64], [dot(u, f.e2) as f64, dot(v, f.e2) as f64]]
}

/// the principal stretches (σ₁ ≥ σ₂) of the rest triangle's change to the fitted one; (1, 1) for a degenerate rest
/// triangle, which has no strain to measure
pub fn stretches(rest: [V3; 3], now: [V3; 3]) -> (f32, f32) {
    let dm = edges_2d(rest[0], rest[1], rest[2]);
    let ds = edges_2d(now[0], now[1], now[2]);
    let det = dm[0][0] * dm[1][1] - dm[0][1] * dm[1][0];
    if det.abs() < 1e-18 {
        return (1.0, 1.0);
    }
    let inv = [[dm[1][1] / det, -dm[0][1] / det], [-dm[1][0] / det, dm[0][0] / det]];
    let f = [
        [ds[0][0] * inv[0][0] + ds[0][1] * inv[1][0], ds[0][0] * inv[0][1] + ds[0][1] * inv[1][1]],
        [ds[1][0] * inv[0][0] + ds[1][1] * inv[1][0], ds[1][0] * inv[0][1] + ds[1][1] * inv[1][1]],
    ];
    // FᵀF's eigenvalues
    let a = f[0][0] * f[0][0] + f[1][0] * f[1][0];
    let b = f[0][0] * f[0][1] + f[1][0] * f[1][1];
    let d = f[0][1] * f[0][1] + f[1][1] * f[1][1];
    let tr = a + d;
    let disc = ((a - d) * (a - d) + 4.0 * b * b).sqrt();
    let (l1, l2) = (0.5 * (tr + disc), (0.5 * (tr - disc)).max(0.0));
    (l1.sqrt() as f32, l2.sqrt() as f32)
}

pub fn strain(rest: [V3; 3], now: [V3; 3]) -> f32 {
    let (s1, s2) = stretches(rest, now);
    (s1 - 1.0).abs().max((s2 - 1.0).abs())
}

/// every triangle's strain, rest positions to fitted ones
pub fn strains(rest: &[f32], now: &[f32], tris: &[[u32; 3]], out: &mut Vec<f32>) {
    out.clear();
    out.extend(tris.iter().map(|t| {
        let g = |p: &[f32]| [get(p, t[0] as usize), get(p, t[1] as usize), get(p, t[2] as usize)];
        strain(g(rest), g(now))
    }));
}

#[cfg(test)]
mod tests {
    use super::*;

    const T: [V3; 3] = [[0.0, 0.0, 0.0], [0.03, 0.0, 0.01], [0.005, 0.02, -0.004]];

    fn map(t: [V3; 3], f: impl Fn(V3) -> V3) -> [V3; 3] {
        [f(t[0]), f(t[1]), f(t[2])]
    }

    #[test]
    fn a_rigid_motion_has_no_strain() {
        let (s, c) = (0.7f32.sin(), 0.7f32.cos());
        let moved = map(T, |p| [c * p[0] - s * p[2] + 0.3, p[1] - 1.0, s * p[0] + c * p[2] + 0.2]);
        assert!(strain(T, moved) < 1e-5, "{}", strain(T, moved));
        assert!(strain(T, T) < 1e-6);
    }

    #[test]
    fn stretches_are_measured() {
        // uniform scale: both stretches are the scale
        let (a, b) = stretches(T, map(T, |p| scale(p, 1.2)));
        assert!((a - 1.2).abs() < 1e-5 && (b - 1.2).abs() < 1e-5);
        // stretched 1.5 along x in a flat triangle: (1.5, 1)
        let flat = [[0.0, 0.0, 0.0], [0.02, 0.0, 0.0], [0.004, 0.03, 0.0]];
        let (a, b) = stretches(flat, map(flat, |p| [1.5 * p[0], p[1], p[2]]));
        assert!((a - 1.5).abs() < 1e-5 && (b - 1.0).abs() < 1e-5, "{a} {b}");
        assert!((strain(flat, map(flat, |p| [1.5 * p[0], p[1], p[2]])) - 0.5).abs() < 1e-5);
        // a shear by k: σ₁σ₂ = 1 and σ₁² + σ₂² = 2 + k²
        let k = 0.4;
        let (a, b) = stretches(flat, map(flat, |p| [p[0] + k * p[1], p[1], p[2]]));
        assert!((a * b - 1.0).abs() < 1e-5 && (a * a + b * b - 2.0 - k * k).abs() < 1e-4, "{a} {b}");
        // squashed flat: σ₂ = 0, strain 1
        assert!((strain(flat, map(flat, |p| [p[0], 0.0, 0.0])) - 1.0).abs() < 1e-5);
    }
}
