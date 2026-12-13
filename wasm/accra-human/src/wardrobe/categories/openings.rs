//! G1–G2: the openings matched to the landmarks (§9). Each of the category's openings is a target: a centre (the
//! landmarks' mix `at`) and a line through it (`axis`: two mixes, a limb's line or the torso's). A garment's opening
//! loops (its boundary loops, or the importer's for a closed shell) are named by the assignment that costs least: a
//! loop's cost for a target is its centre's distance from the target's, plus `MISS` when the target's line doesn't pass
//! through it, and a target left without a loop costs `UNMATCHED`. Each target tries its `CANDIDATES` cheapest loops,
//! every combination with no loop twice.
//!
//! On a fitted body the same target, from that body's landmarks, measures the loop: through or not, the offset of its
//! centre, its radius and perimeter (the check's, and the waistband's stability).

use super::super::format::CategorySpec;
use super::super::geom::bvh::ray_triangle;
use super::super::geom::vec::*;
use super::mix;

/// the cost of a target's line missing a loop (m)
pub const MISS: f32 = 0.25;
/// the cost of a target with no loop (m)
pub const UNMATCHED: f32 = 1.0;
/// the loops each target tries
pub const CANDIDATES: usize = 4;
/// a side's opening (`.L`, `.R`) never takes a loop whose centre is more than this across the midline (m): the fixture
/// shoes' right collar took the left shoe's inner rim, 0.38 m off and missed, under UNMATCHED
pub const ACROSS: f32 = 0.02;

/// a loop as a ring: its centre (the edges' midpoints weighted by length), its normal (Newell's), its mean radius and
/// its perimeter
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Ring {
    pub centre: V3,
    pub normal: V3,
    pub radius: f32,
    pub perimeter: f32,
}

pub fn ring(pos: &[f32], lp: &[u32]) -> Ring {
    let k = lp.len();
    let mut c = [0.0f64; 3];
    let mut per = 0.0f64;
    let mut nn = [0.0f32; 3];
    for i in 0..k {
        let (a, b) = (get(pos, lp[i] as usize), get(pos, lp[(i + 1) % k] as usize));
        let l = len(sub(b, a)) as f64;
        per += l;
        for j in 0..3 {
            c[j] += l * 0.5 * (a[j] + b[j]) as f64;
        }
        nn = add(nn, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]);
    }
    let centre = if per > 0.0 { [(c[0] / per) as f32, (c[1] / per) as f32, (c[2] / per) as f32] } else { get(pos, lp[0] as usize) };
    let radius = lp.iter().map(|&v| len(sub(get(pos, v as usize), centre))).sum::<f32>() / k.max(1) as f32;
    Ring { centre, normal: normalize(nn), radius, perimeter: per as f32 }
}

/// where the segment a → b crosses the loop's fan from its centre (the disc it spans), if it does
pub fn crossing(pos: &[f32], lp: &[u32], r: &Ring, a: V3, b: V3) -> Option<V3> {
    let d = sub(b, a);
    let k = lp.len();
    let mut best: Option<f32> = None;
    for i in 0..k {
        let (p, q) = (get(pos, lp[i] as usize), get(pos, lp[(i + 1) % k] as usize));
        if let Some((t, _)) = ray_triangle(a, d, r.centre, p, q) {
            if (0.0..=1.0).contains(&t) && best.is_none_or(|x| t < x) {
                best = Some(t);
            }
        }
    }
    best.map(|t| mad(a, d, t))
}

/// one of the category's openings on one body: its name, centre and line
#[derive(Clone, Debug, PartialEq)]
pub struct Target {
    pub name: String,
    pub centre: V3,
    pub axis: [V3; 2],
}

/// the category's openings on a body (its landmarks)
pub fn targets(spec: &CategorySpec, lm: &[(String, V3)]) -> Result<Vec<Target>, String> {
    spec.openings
        .iter()
        .map(|o| {
            let miss = |what: &str| format!("{}: opening {}'s {what} needs a landmark this body hasn't", spec.name, o.name);
            Ok(Target {
                name: o.name.clone(),
                centre: mix(lm, &o.at).ok_or_else(|| miss("centre"))?,
                axis: [mix(lm, &o.axis[0]).ok_or_else(|| miss("axis"))?, mix(lm, &o.axis[1]).ok_or_else(|| miss("axis"))?],
            })
        })
        .collect()
}

/// a loop measured against a target
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Measure {
    pub through: bool,
    /// the loop's centre from the target's (m)
    pub offset: f32,
    pub radius: f32,
    pub perimeter: f32,
}

pub fn measure(pos: &[f32], lp: &[u32], t: &Target) -> Measure {
    let r = ring(pos, lp);
    Measure { through: crossing(pos, lp, &r, t.axis[0], t.axis[1]).is_some(), offset: len(sub(r.centre, t.centre)), radius: r.radius, perimeter: r.perimeter }
}

/// the assignment: for each target, its loop (an index into the loops) or none; its total cost
#[derive(Clone, Debug, PartialEq)]
pub struct Assignment {
    pub loops: Vec<Option<usize>>,
    pub cost: f32,
    /// each target's line through its loop
    pub through: Vec<bool>,
}

pub fn assign(pos: &[f32], loops: &[Vec<u32>], targets: &[Target]) -> Assignment {
    let rings: Vec<Ring> = loops.iter().map(|l| ring(pos, l)).collect();
    // cost[t][l], and whether t's line passes through l
    let mut cost = vec![vec![0.0f32; loops.len()]; targets.len()];
    let mut thru = vec![vec![false; loops.len()]; targets.len()];
    for (ti, t) in targets.iter().enumerate() {
        let side = if t.name.ends_with(".L") || t.name.ends_with(".R") { t.centre[0].signum() } else { 0.0 };
        for (li, l) in loops.iter().enumerate() {
            let th = crossing(pos, l, &rings[li], t.axis[0], t.axis[1]).is_some();
            thru[ti][li] = th;
            cost[ti][li] = if side * rings[li].centre[0] < -ACROSS {
                f32::INFINITY
            } else {
                len(sub(rings[li].centre, t.centre)) + if th { 0.0 } else { MISS }
            };
        }
    }
    let cand: Vec<Vec<usize>> = cost
        .iter()
        .map(|row| {
            let mut idx: Vec<usize> = (0..row.len()).collect();
            idx.sort_by(|&a, &b| row[a].total_cmp(&row[b]).then(a.cmp(&b)));
            idx.truncate(CANDIDATES);
            idx
        })
        .collect();
    let mut best = (f32::INFINITY, vec![None; targets.len()]);
    let mut cur = vec![None; targets.len()];
    let mut used = vec![false; loops.len()];
    #[allow(clippy::too_many_arguments)]
    fn go(t: usize, sum: f32, cand: &[Vec<usize>], cost: &[Vec<f32>], cur: &mut Vec<Option<usize>>, used: &mut Vec<bool>, best: &mut (f32, Vec<Option<usize>>)) {
        if sum >= best.0 {
            return;
        }
        if t == cand.len() {
            *best = (sum, cur.clone());
            return;
        }
        for &l in &cand[t] {
            if !used[l] && cost[t][l].is_finite() {
                used[l] = true;
                cur[t] = Some(l);
                go(t + 1, sum + cost[t][l], cand, cost, cur, used, best);
                used[l] = false;
            }
        }
        cur[t] = None;
        go(t + 1, sum + UNMATCHED, cand, cost, cur, used, best);
    }
    go(0, 0.0, &cand, &cost, &mut cur, &mut used, &mut best);
    let through = best.1.iter().enumerate().map(|(t, l)| l.is_some_and(|l| thru[t][l])).collect();
    Assignment { loops: best.1, cost: best.0, through }
}
