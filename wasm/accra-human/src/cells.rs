//! A mesh thinned by cells, for what stands a few pixels tall: the points of each cell of a grid become one, and the
//! triangles whose corners end in three cells stay. It reaches any count on any mesh, however many loose pieces,
//! layers and seams it is made of, where a remesh that keeps every piece stops (the clogs at 4,754 triangles, the
//! combat boots at 1,248: the placed shoes' far levels, tools/human/wardrobe/shoes/lighten.mjs, 20 Dec 2026). A
//! triangle keeps the texture places it was made with, so nothing smears over a seam of the textures: it shows the
//! colour of its own spot. Two walls in the same cells are one, the one that faces out kept.

use std::collections::HashMap;
use wasm_bindgen::prelude::*;

/// `thin`, for the tools: the corners' source vertices, the new places, each triangle's source
#[wasm_bindgen]
pub struct ThinnedMesh(Thinned);
#[wasm_bindgen]
impl ThinnedMesh {
    pub fn corner(&self) -> Vec<u32> { self.0.corner.clone() }
    pub fn pos(&self) -> Vec<f32> { self.0.pos.clone() }
    pub fn of(&self) -> Vec<u32> { self.0.of.clone() }
}
/// thinned to `most` triangles or a little under: the finest cells that hold it
#[wasm_bindgen]
pub fn thin_mesh(pos: &[f32], tri: &[u32], most: u32) -> ThinnedMesh {
    let (mut lo, mut hi) = (0.002f32, 0.12f32);
    let mut best = thin(pos, tri, hi);
    for _ in 0..14 {
        let c = (lo * hi).sqrt();
        let r = thin(pos, tri, c);
        if r.of.len() <= most as usize { if r.of.len() > best.of.len() { best = r; } hi = c; } else { lo = c; }
    }
    ThinnedMesh(best)
}

/// the triangles that stay: each corner's source vertex (3 a triangle), their new places (9 a triangle), and which
/// triangle of the source each is
pub struct Thinned { pub corner: Vec<u32>, pub pos: Vec<f32>, pub of: Vec<u32> }

pub fn thin(pos: &[f32], tri: &[u32], cell: f32) -> Thinned {
    let n = pos.len() / 3;
    let (mut lo, mut hi) = ([f32::INFINITY; 3], [f32::NEG_INFINITY; 3]);
    for &v in tri { for k in 0..3 { let x = pos[3 * v as usize + k]; lo[k] = lo[k].min(x); hi[k] = hi[k].max(x); } }
    let mid = [0, 1, 2].map(|k| (lo[k] + hi[k]) / 2.0);
    // (the grid centred on the mesh, so its two sides are cut alike)
    let half = [0, 1, 2].map(|k| ((hi[k] - lo[k]) / cell / 2.0).ceil());
    let at = |v: usize| [0, 1, 2].map(|k| ((pos[3 * v + k] - mid[k]) / cell + half[k]).floor() as i32);
    let mut ids: HashMap<[i32; 3], u32> = HashMap::new();
    let mut cell_of = vec![u32::MAX; n];
    let mut sum: Vec<[f64; 4]> = Vec::new();
    let p = |v: u32| { let i = 3 * v as usize; [pos[i] as f64, pos[i + 1] as f64, pos[i + 2] as f64] };
    let cross = |a: [f64; 3], b: [f64; 3], c: [f64; 3]| {
        let (e, f) = ([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
        [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    };
    for t in tri.chunks_exact(3) {
        let c = cross(p(t[0]), p(t[1]), p(t[2]));
        let w = (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]).sqrt() + 1e-14;
        for &v in t {
            let next = sum.len() as u32;
            let id = *ids.entry(at(v as usize)).or_insert(next);
            if id == next { sum.push([0.0; 4]); }
            cell_of[v as usize] = id;
            let (q, s) = (p(v), &mut sum[id as usize]);
            for k in 0..3 { s[k] += q[k] * w; }
            s[3] += w;
        }
    }
    let mut at: Vec<[f64; 3]> = sum.iter().map(|s| [s[0] / s[3], s[1] / s[3], s[2] / s[3]]).collect();
    // (a cell's mean lies inside the shape: stretched back to the size it was)
    for k in 0..3 {
        let (a, b) = at.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), x| (a.min(x[k]), b.max(x[k])));
        if b - a > 1e-9 { let s = (hi[k] - lo[k]) as f64 / (b - a); at.iter_mut().for_each(|x| x[k] = lo[k] as f64 + (x[k] - a) * s); }
    }
    // each three cells once: the triangle that looks out most, by the middle of the mesh
    let mut best: HashMap<[u32; 3], (f64, u32, [u32; 3])> = HashMap::new();
    for (i, t) in tri.chunks_exact(3).enumerate() {
        let c = [0, 1, 2].map(|k| cell_of[t[k] as usize]);
        if c[0] == c[1] || c[1] == c[2] || c[0] == c[2] { continue; }
        let q = c.map(|x| at[x as usize]);
        let nn = cross(q[0], q[1], q[2]);
        let l = (nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2]).sqrt();
        if l < 1e-12 { continue; }
        let out = (0..3).map(|k| nn[k] / l * ((q[0][k] + q[1][k] + q[2][k]) / 3.0 - mid[k] as f64)).sum::<f64>();
        let mut key = c;
        key.sort_unstable();
        let e = best.entry(key).or_insert((f64::NEG_INFINITY, 0, c));
        if out > e.0 { *e = (out, i as u32, c); }
    }
    let mut keep: Vec<_> = best.into_values().collect();
    keep.sort_unstable_by_key(|x| x.1);
    let mut r = Thinned { corner: Vec::new(), pos: Vec::new(), of: Vec::new() };
    for (_, i, c) in keep {
        r.of.push(i);
        for k in 0..3 {
            r.corner.push(tri[3 * i as usize + k]);
            r.pos.extend(at[c[k] as usize].map(|x| x as f32));
        }
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a ball of 40 × 40, two skins 1 mm apart, the inner facing in
    fn balls() -> (Vec<f32>, Vec<u32>) {
        let (mut pos, mut tri) = (Vec::new(), Vec::new());
        for (r, flip) in [(0.1f32, false), (0.099, true)] {
            let base = (pos.len() / 3) as u32;
            for i in 0..=40 { for j in 0..40 {
                let (a, b) = (i as f32 / 40.0 * std::f32::consts::PI, j as f32 / 20.0 * std::f32::consts::PI);
                pos.extend([r * a.sin() * b.cos(), r * a.cos(), r * a.sin() * b.sin()]);
            } }
            for i in 0..40 { for j in 0..40 {
                let v = |i: u32, j: u32| base + i * 40 + j % 40;
                for t in [[v(i, j), v(i, j + 1), v(i + 1, j)], [v(i, j + 1), v(i + 1, j + 1), v(i + 1, j)]] {
                    tri.extend(if flip { [t[0], t[2], t[1]] } else { t });
                }
            } }
        }
        (pos, tri)
    }

    #[test]
    fn thinned_to_a_closed_skin_of_the_same_size() {
        let (pos, tri) = balls();
        let r = thin(&pos, &tri, 0.04);
        assert!(r.of.len() > 60 && r.of.len() < 400, "{}", r.of.len());
        let most = r.pos.iter().fold(0f32, |a, x| a.max(x.abs()));
        assert!((most - 0.1).abs() < 0.002, "{most}");
        // the skin that looks out is whole: what it holds, and no open edge left unmatched (the inner skin's own
        // triangles look in and are culled)
        let mut held = 0.0;
        for t in r.pos.chunks_exact(9) {
            let (e, f) = ([t[3] - t[0], t[4] - t[1], t[5] - t[2]], [t[6] - t[0], t[7] - t[1], t[8] - t[2]]);
            let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
            let v = (n[0] * t[0] + n[1] * t[1] + n[2] * t[2]) / 6.0;
            if v > 0.0 { held += v; }
        }
        let ball = 4.0 / 3.0 * std::f32::consts::PI * 0.001;
        assert!(held > 0.8 * ball && held < 1.1 * ball, "{held} of {ball}");
    }
}
