//! §7.7's corrective transfer (D4). The body's correctives (pose.rs: at each key, dual quaternions' shape less linear
//! blending's, carried back to the street rest, made per body by `prepare_pose`) reach the garment through its binding:
//!
//! ```text
//! Δg(v) = Σ_k w_k (α_k Δ(A_k) + β_k Δ(B_k) + γ_k Δ(C_k))
//! ```
//!
//! over the vertex's anchors, A, B, C the anchor's cage corners. A cage vertex is a base vertex (body::Cage), so Δ at a
//! corner is the body's own delta there. The garment's shape is stored sparsely: a delta under `drop` (registry
//! `correctives.dropBelow`, 0.1 mm) is left out. At run time each garment shape is driven by the same weight as the
//! body's (Poser::active), so a raised arm's shoulder fix moves the sleeve with the skin (§7.7: editor and close levels).

use super::super::body::Cage;
use super::super::fit::CageTopo;
use super::super::format::Binding;
use crate::pose::Shape;

/// a garment's corrective for one of the body's keys: its vertices (ascending) and their street-rest deltas
#[derive(Clone, Debug, Default, PartialEq)]
pub struct GarmentShape {
    pub idx: Vec<u32>,
    pub d: Vec<[f32; 3]>,
}

impl GarmentShape {
    pub fn len(&self) -> usize {
        self.idx.len()
    }
    pub fn is_empty(&self) -> bool {
        self.idx.is_empty()
    }
}

/// the body's shapes (one per key, base vertices ascending) through the binding; one garment shape per key
pub fn transfer(b: &Binding, cage: &Cage, topo: &CageTopo, shapes: &[Shape], drop: f32) -> Vec<GarmentShape> {
    let k = b.anchors;
    let n = b.cage_tri.len().checked_div(k).unwrap_or(0);
    let nc = cage.vertices();
    let drop2 = drop * drop;
    let mut at = vec![[0.0f32; 3]; nc];
    let mut touched = vec![false; nc];
    shapes
        .iter()
        .map(|s| {
            // the shape at the cage's vertices (a cage vertex is a base vertex; the shape's ids ascend)
            at.fill([0.0; 3]);
            touched.fill(false);
            let mut any = false;
            for (c, &v) in cage.vertex.iter().enumerate() {
                if let Ok(i) = s.idx.binary_search(&(v as u32)) {
                    at[c] = s.d[i];
                    touched[c] = true;
                    any = true;
                }
            }
            let mut out = GarmentShape::default();
            if !any {
                return out;
            }
            for v in 0..n {
                let mut d = [0.0f32; 3];
                for j in v * k..v * k + k {
                    let w = b.anchor_weight[j];
                    if w == 0.0 {
                        continue;
                    }
                    let tr = topo.tris[b.cage_tri[j] as usize];
                    if !tr.iter().any(|&c| touched[c as usize]) {
                        continue;
                    }
                    let (alpha, beta) = (b.bary[2 * j], b.bary[2 * j + 1]);
                    let bc = [alpha, beta, 1.0 - alpha - beta];
                    for (corner, &c) in tr.iter().enumerate() {
                        let x = at[c as usize];
                        let f = w * bc[corner];
                        d[0] += f * x[0];
                        d[1] += f * x[1];
                        d[2] += f * x[2];
                    }
                }
                if d[0] * d[0] + d[1] * d[1] + d[2] * d[2] >= drop2 {
                    out.idx.push(v as u32);
                    out.d.push(d);
                }
            }
            out
        })
        .collect()
}

/// the body's shapes through each garment vertex's closest skin point on the authoring body (`near`, stage 1's): Δg(v)
/// = Σ_k b_k Δ(corner_k), at the skin's own resolution rather than the cage's (ADR-0020)
pub fn transfer_near(near: &[super::Near], tris: &[[u32; 3]], shapes: &[Shape], drop: f32) -> Vec<GarmentShape> {
    let drop2 = drop * drop;
    shapes
        .iter()
        .map(|s| {
            let mut out = GarmentShape::default();
            if s.idx.is_empty() {
                return out;
            }
            let at = |v: u32| s.idx.binary_search(&v).ok().map(|i| s.d[i]);
            for (v, q) in near.iter().enumerate() {
                let (Some(tri), b) = (tris.get(q.tri as usize), q.bary) else { continue };
                let mut d = [0.0f32; 3];
                for k in 0..3 {
                    if let Some(x) = at(tri[k]) {
                        d[0] += b[k] * x[0];
                        d[1] += b[k] * x[1];
                        d[2] += b[k] * x[2];
                    }
                }
                if d[0] * d[0] + d[1] * d[1] + d[2] * d[2] >= drop2 {
                    out.idx.push(v as u32);
                    out.d.push(d);
                }
            }
            out
        })
        .collect()
}

/// ADR-0030's fade: below this parting a vertex takes the body's corrective carried across whole (m), over the next
/// FADE_TO the garment's own by the body's rule instead. A body corrective is what linear blending lost of the
/// skin's dual quaternions with the skin's weights; a vertex whose weights carry it with the skin takes it, but one
/// whose weights the category masked (a vest's armhole has no arm in it) is turned by other bones, and the same offset
/// turned by them went out sideways: at the arms up 150° a vest's armhole stood out 3 cm in a flap at its foot
pub const FADE_FROM: f32 = 0.005;
pub const FADE_TO: f32 = 0.02;

/// key by key, `carried` (the body's) where the garment's weights and the body's under it part by under FADE_FROM at the
/// key's pose (`part`, Poser::parting), `rule` (the garment's own by the body's rule, Poser::shapes_of) past FADE_TO,
/// and between them blended (smoothstep); a vertex under `drop` left out, the ids ascending
pub fn faded(carried: &[GarmentShape], rule: &[GarmentShape], part: &[Vec<f32>], drop: f32) -> Vec<GarmentShape> {
    let drop2 = drop * drop;
    let n = carried.len().max(rule.len());
    (0..n)
        .map(|k| {
            let empty = GarmentShape::default();
            let (a, b) = (carried.get(k).unwrap_or(&empty), rule.get(k).unwrap_or(&empty));
            let pk = part.get(k);
            let (mut i, mut j) = (0, 0);
            let mut out = GarmentShape::default();
            while i < a.len() || j < b.len() {
                let v = match (a.idx.get(i), b.idx.get(j)) {
                    (Some(&x), Some(&y)) => x.min(y),
                    (Some(&x), None) => x,
                    (None, Some(&y)) => y,
                    (None, None) => break,
                };
                let ca = if a.idx.get(i) == Some(&v) { i += 1; a.d[i - 1] } else { [0.0; 3] };
                let cb = if b.idx.get(j) == Some(&v) { j += 1; b.d[j - 1] } else { [0.0; 3] };
                let p = pk.and_then(|p| p.get(v as usize)).copied().unwrap_or(0.0);
                let s = ((p - FADE_FROM) / (FADE_TO - FADE_FROM)).clamp(0.0, 1.0);
                let s = s * s * (3.0 - 2.0 * s);
                let d = [ca[0] + s * (cb[0] - ca[0]), ca[1] + s * (cb[1] - ca[1]), ca[2] + s * (cb[2] - ca[2])];
                if d[0] * d[0] + d[1] * d[1] + d[2] * d[2] >= drop2 {
                    out.idx.push(v);
                    out.d.push(d);
                }
            }
            out
        })
        .collect()
}

/// `rest` plus each shape at its weight (`active`, one a shape; missing ones 0), into `out`
pub fn apply(rest: &[f32], shapes: &[GarmentShape], active: &[f32], out: &mut Vec<f32>) {
    out.clear();
    out.extend_from_slice(rest);
    for (s, &a) in shapes.iter().zip(active) {
        if a == 0.0 {
            continue;
        }
        for (i, &v) in s.idx.iter().enumerate() {
            let v = 3 * v as usize;
            out[v] += a * s.d[i][0];
            out[v + 1] += a * s.d[i][1];
            out[v + 2] += a * s.d[i][2];
        }
    }
}

/// the garment's own correctives (Bespoke P2, ADR-0030) on top of the body's carried across: `carried` with each of
/// `own`'s shapes added key by key (a vertex in both: the two deltas summed), the ids ascending
pub fn merged(carried: &[GarmentShape], own: &[GarmentShape]) -> Vec<GarmentShape> {
    let n = carried.len().max(own.len());
    (0..n)
        .map(|k| {
            let (a, b) = (carried.get(k), own.get(k));
            match (a, b) {
                (Some(a), None) => a.clone(),
                (None, Some(b)) => b.clone(),
                (Some(a), Some(b)) if b.is_empty() => a.clone(),
                (Some(a), Some(b)) if a.is_empty() => b.clone(),
                (Some(a), Some(b)) => add(a, b),
                (None, None) => GarmentShape::default(),
            }
        })
        .collect()
}

/// two sparse shapes summed (both with their ids ascending)
pub fn add(a: &GarmentShape, b: &GarmentShape) -> GarmentShape {
    let mut out = GarmentShape { idx: Vec::with_capacity(a.len() + b.len()), d: Vec::with_capacity(a.len() + b.len()) };
    let (mut i, mut j) = (0, 0);
    while i < a.len() || j < b.len() {
        let take_a = j >= b.len() || (i < a.len() && a.idx[i] < b.idx[j]);
        let take_b = i >= a.len() || (j < b.len() && b.idx[j] < a.idx[i]);
        if take_a {
            out.idx.push(a.idx[i]);
            out.d.push(a.d[i]);
            i += 1;
        } else if take_b {
            out.idx.push(b.idx[j]);
            out.d.push(b.d[j]);
            j += 1;
        } else {
            let (x, y) = (a.d[i], b.d[j]);
            out.idx.push(a.idx[i]);
            out.d.push([x[0] + y[0], x[1] + y[1], x[2] + y[2]]);
            i += 1;
            j += 1;
        }
    }
    out
}
