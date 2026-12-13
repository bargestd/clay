//! The shared far body (Adam at scale, 13 Dec 2026; Kobina: "at some LODS I believe body can be shared/referenced or
//! instances to save memory"). At the far level a person is drawn by its variant's street rest (ADR-0014's ten),
//! scaled about the feet, in place of its own: measured over the 19 people of the street-life playground's seed 7, the
//! farthest vertex 21.5 mm from the person's own, 0.44 px at the level's tallest (35 px for 1.7 m), and Clay's build
//! (archetypes.py fit) took nothing off that. The body worker answers which variant fits a person and by how much
//! (worker.ts 'farFit'); the page draws the variant's one copy (farBody.ts).

use wasm_bindgen::prelude::*;

/// How near a variant's street rest, scaled about the origin (the feet), comes to a person's, over the same vertices
/// (x, y, z each): the scale that fits best (least squares) and the distances left at the vertices, as
/// `[scale, median, 95th percentile, farthest]` (m). The sums in f64, in index order.
#[wasm_bindgen]
pub fn far_fit(person: &[f32], variant: &[f32]) -> Vec<f32> {
    let n = person.len().min(variant.len()) / 3;
    if n == 0 {
        return vec![1.0, 0.0, 0.0, 0.0];
    }
    let (mut am, mut aa) = (0f64, 0f64);
    for i in 0..3 * n {
        let (a, m) = (variant[i] as f64, person[i] as f64);
        am += a * m;
        aa += a * a;
    }
    let s = if aa > 0.0 { am / aa } else { 1.0 };
    let mut d: Vec<f64> = (0..n)
        .map(|v| {
            let e = |c: usize| person[3 * v + c] as f64 - s * variant[3 * v + c] as f64;
            (e(0) * e(0) + e(1) * e(1) + e(2) * e(2)).sqrt()
        })
        .collect();
    d.sort_by(|a, b| a.total_cmp(b));
    let at = |p: f64| d[((p * n as f64) as usize).min(n - 1)] as f32;
    vec![s as f32, at(0.5), at(0.95), d[n - 1] as f32]
}

/// A level's own normals over these positions (levels.rs own_normals: area-weighted over its triangles), for a
/// variant's far rest drawn by everyone of that variant
#[wasm_bindgen]
pub fn far_normals(position: &[f32], index: &[u32]) -> Vec<f32> {
    let mut out = vec![0f32; position.len()];
    crate::levels::own_normals(position, index, &mut out);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_scaled_copy_fits_exactly() {
        let a = [0.0, 1.0, 0.0, 0.2, 0.5, 0.1, -0.2, 0.0, 0.05];
        let m: Vec<f32> = a.iter().map(|x| x * 1.04).collect();
        let f = far_fit(&m, &a);
        assert!((f[0] - 1.04).abs() < 1e-6, "scale {}", f[0]);
        assert!(f[3] < 1e-6, "farthest {}", f[3]);
    }
}
