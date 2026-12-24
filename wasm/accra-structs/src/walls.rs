//! The authored buildings' concrete walls: the faces src/gen/hero/out.ts recorded for the buildings whose walls the
//! editor made concrete (one call a chunk job), as the concrete program's vertices.
use crate::conc::{Conc, TINT};

/// `a`..`d`: the faces' corners about the chunk's centre (`ox`, `oz`; a triangle's d is its c, its `flags` byte over
/// 127); `who`: each face's building; `site`: a building's ground height; `looks`: twelve bytes a building.
#[allow(clippy::too_many_arguments)]
pub fn build(a: &[f32], b: &[f32], c: &[f32], d: &[f32], flags: &[u8], who: &[u16], site: &[f32], looks: &[u8], ox: f32, oz: f32) -> Conc {
    let n = who.len();
    let at = |p: &[f32], i: usize| [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    // (a building's walls' top: the rain's runs start there)
    let mut top = vec![f32::NEG_INFINITY; site.len()];
    for i in 0..n {
        let w = who[i] as usize;
        top[w] = top[w].max(a[i * 3 + 1]).max(b[i * 3 + 1]).max(c[i * 3 + 1]).max(d[i * 3 + 1]);
    }
    let mut out = Conc::new();
    out.reserve(n * 4, n * 6);
    for i in 0..n {
        let w = who[i] as usize;
        let p = [at(a, i), at(b, i), at(c, i), at(d, i)];
        let k = if flags[i] >= 128 { 3 } else { 4 };
        out.face(&p[..k], [ox, 0.0, oz], &looks[w * 12..w * 12 + 12], TINT, site[w], top[w]);
    }
    out
}
