//! Phase G: the category solvers (PROMPT §7.10–7.12, §9; ADR-0023). What a category does beyond Phase C's wrap:
//!
//!   openings  G1–G2  each opening loop named by the landmarks (§9's "openings matched to landmarks"), and measured on
//!                    a fitted body: through its limb's line, how far off its landmark
//!   sides     G2     the left and right of a bottom (and a pair of shoes): by connected piece below the crotch, else
//!                    by the midline; the side masks and the waistband band the skin transfer takes
//!   footwear  G3     §7.10: the heel and the ball's sole measured on the shoe, the foot's pitch about the ball and the
//!                    root's lift, the sole scaled along the foot only
//!   eyewear   G4     §7.11: the frame placed by the landmarks, the temples hinged to the ears, 100 % the head bone
//!   hat       G5     §7.12: the brim scaled by the head (the rim's growth, clamped), and the crown's inside as a
//!                    `HatVolume` for the hair
//!
//! Everything is deterministic: fixed-order loops, ties broken by index.

pub mod eyewear;
pub mod footwear;
pub mod hat;
pub mod openings;
pub mod sides;

#[cfg(test)]
mod tests;

use super::geom::vec::*;

/// a body's landmarks, by name
pub type Landmarks = Vec<(String, V3)>;

/// a landmark by name
pub fn landmark(lm: &[(String, V3)], name: &str) -> Option<V3> {
    lm.iter().find(|(n, _)| n == name).map(|x| x.1)
}

/// a mix of landmarks: Σ w p / Σ w. A weight may be negative (a point past one landmark along the line from another)
pub fn mix(lm: &[(String, V3)], at: &[(String, f32)]) -> Option<V3> {
    let mut p = [0.0f32; 3];
    let mut w = 0.0f32;
    for (name, k) in at {
        p = mad(p, landmark(lm, name)?, *k);
        w += k;
    }
    (w.abs() > 1e-6).then(|| scale(p, 1.0 / w))
}

/// landmarks as JSON {name: [x, y, z], ...}
pub fn parse_landmarks(text: &str) -> Result<Landmarks, String> {
    let j = crate::json::parse(text).map_err(|e| format!("landmarks: {} at {}", e.what, e.at))?;
    Ok(j.obj()
        .unwrap_or(&[])
        .iter()
        .filter_map(|(k, v)| {
            let a = v.arr().filter(|a| a.len() == 3)?;
            Some((k.clone(), [a[0].num()? as f32, a[1].num()? as f32, a[2].num()? as f32]))
        })
        .collect())
}

/// a side's landmark: `name.L` (+1) or `name.R` (−1)
pub fn sided(lm: &[(String, V3)], name: &str, side: i8) -> Option<V3> {
    landmark(lm, &format!("{name}.{}", if side > 0 { 'L' } else { 'R' }))
}

/// the boundary loops of a triangle mesh, each in order along its edges (an edge used by one triangle only, walked
/// the way that triangle walks it), the loops by their lowest vertex. A vertex where two loops touch is in both
pub fn boundary_loops(n: usize, tris: &[[u32; 3]]) -> Vec<Vec<u32>> {
    let mut e: Vec<(u32, u32)> = Vec::with_capacity(tris.len() * 3);
    for t in tris {
        for k in 0..3 {
            e.push((t[k], t[(k + 1) % 3]));
        }
    }
    e.sort_unstable();
    let twin = |a: u32, b: u32| e.binary_search(&(b, a)).is_ok();
    let open: Vec<(u32, u32)> = e.iter().copied().filter(|&(a, b)| !twin(a, b)).collect();
    // each vertex's open edges out, in order
    let mut first = vec![u32::MAX; n + 1];
    for (i, &(a, _)) in open.iter().enumerate().rev() {
        first[a as usize] = i as u32;
    }
    let mut used = vec![false; open.len()];
    let mut loops = Vec::new();
    for s in 0..open.len() {
        if used[s] {
            continue;
        }
        let mut lp = Vec::new();
        let mut i = s;
        loop {
            used[i] = true;
            let (a, b) = open[i];
            lp.push(a);
            if b == open[s].0 {
                break;
            }
            // the next open edge out of b not yet walked
            let mut k = first[b as usize] as usize;
            let mut next = usize::MAX;
            while k < open.len() && open[k].0 == b {
                if !used[k] {
                    next = k;
                    break;
                }
                k += 1;
            }
            if next == usize::MAX {
                break;
            }
            i = next;
        }
        if lp.len() >= 3 {
            loops.push(lp);
        }
    }
    loops.sort_by_key(|l| *l.iter().min().unwrap_or(&0));
    loops
}
