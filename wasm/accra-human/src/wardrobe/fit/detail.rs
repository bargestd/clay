//! Two-scale detail (C2; PROMPT §7.3). At import the garment P is split into a smooth surface S and the detail
//! D = P − S, stored in S's vertex frames (geom::frame::vertex_frames); S is bound, and at fit time P′ = S′ + D turned
//! into S′'s frames, so folds, seams and pockets ride on the fitted surface instead of being pressed onto the body.
//!
//! S is P Laplacian-smoothed `smoothIterations` times at `smoothLambda` (uniform weights, Jacobi) **along the normal
//! only**: each step moves a vertex by its Laplacian's component on its normal. Plain uniform smoothing also slides
//! vertices sideways on an irregular mesh, toward its denser side, and that slide became tangential detail; turned
//! through vertex frames that shear differently on another body it jittered the vertices against each other (the
//! first Phase C check: strain p99 0.63 on a tee on an average man against 0.27 without the detail). Folds are
//! normal offsets, so the normal-only S keeps what §7.3 is for. Then the template's detail strength k blends:
//! S = P − k·(P − smooth(P)). k = 1 carries all the smoothing's detail; skinTight's
//! 0.5 binds half of it to the cage directly, so a skin-tight garment follows the body more closely; k = 0 would bind
//! P itself. Whatever k is, S + D = P, so a fit on the authoring body gives the garment back (ADR-0019).

// the vertices index parallel arrays (positions, frames, groups) by the same v
#![allow(clippy::needless_range_loop)]

use super::super::geom::frame::{vertex_frames, Frame};
use super::super::geom::laplacian::{smooth, Adjacency};
use super::super::geom::vec::*;

/// S, and D in S's vertex frames. The rigid groups (`group` ≠ 0) are pinned: smoothing would shrink a button to a
/// point, whose vertex frames are noise (the rigid-motion test caught a 0.07 mm error that way), and the rigid restore
/// (C5) puts them back whole anyway, so their detail is 0 and they are bound as they are.
pub fn split(rest: &[f32], tris: &[[u32; 3]], adj: &Adjacency, group: &[u8], iterations: u32, lambda: f32, strength: f32) -> (Vec<f32>, Vec<f32>) {
    let n = rest.len() / 3;
    let mut s = rest.to_vec();
    let mut scratch = Vec::new();
    let mut frames: Vec<Frame> = Vec::new();
    for _ in 0..iterations {
        vertex_frames(&s, tris, &mut frames);
        scratch.clear();
        scratch.extend_from_slice(&s);
        for v in 0..n {
            let nb = adj.neighbours(v);
            if nb.is_empty() || group[v] != 0 {
                continue;
            }
            let mut m = [0.0f32; 3];
            for &u in nb {
                m = add(m, get(&scratch, u as usize));
            }
            let p = get(&scratch, v);
            let lap = sub(scale(m, 1.0 / nb.len() as f32), p);
            let nv = frames[v].n;
            set(&mut s, v, mad(p, nv, lambda * dot(lap, nv)));
        }
    }
    let k = strength.clamp(0.0, 1.0);
    for i in 0..3 * n {
        s[i] = rest[i] - k * (rest[i] - s[i]);
    }
    vertex_frames(&s, tris, &mut frames);
    let mut d = vec![0.0f32; 3 * n];
    for v in 0..n {
        set(&mut d, v, frames[v].to_local(sub(get(rest, v), get(&s, v))));
    }
    (s, d)
}

/// P′ = S′ + D in S′'s vertex frames, into `out`
pub fn apply(s: &[f32], d: &[f32], tris: &[[u32; 3]], frames: &mut Vec<Frame>, out: &mut Vec<f32>) {
    let n = s.len() / 3;
    vertex_frames(s, tris, frames);
    out.clear();
    out.resize(3 * n, 0.0);
    for v in 0..n {
        set(out, v, add(get(s, v), frames[v].to_world(get(d, v))));
    }
}

/// The detail's energy (§7.9's fold check, C7): the sum over the cloth (rigid groups left out) of |X − smooth(X)|²,
/// the part of the surface the smoothing takes away. Its ratio, fitted over rest, says how much of the folds survive.
pub fn energy(pos: &[f32], adj: &Adjacency, iterations: u32, lambda: f32, group: &[u8], scratch: &mut Vec<f32>, smoothed: &mut Vec<f32>) -> f64 {
    let n = pos.len() / 3;
    smoothed.clear();
    smoothed.extend_from_slice(pos);
    smooth(smoothed, adj, iterations, lambda, None, scratch);
    let mut e = 0.0f64;
    for v in 0..n {
        if group[v] == 0 {
            e += len2(sub(get(pos, v), get(smoothed, v))) as f64;
        }
    }
    e
}
