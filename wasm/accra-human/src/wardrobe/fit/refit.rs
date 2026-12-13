//! The refit to a new body (C3; PROMPT §7.1–7.3): the body's cage gathered (CageAt), each anchor's point and frame
//! rebuilt, S′ = Σ_k w_k (α_k A′ + β_k B′ + γ_k C′ + o_1 e1′ + o_2 e2′ + o_3 ñ′), then P′ = S′ + D in S′'s vertex frames.
//! ñ′ is the cage's vertex normals blended at the anchor's point (CageAt::normal_at), o_3 the height along it at
//! binding (bind.rs), o_1 and o_2 the rest of the offset in the triangle's plane; over a sharp fold of the cage
//! (CageAt::smooth_at, decided on the authoring body's cage) the whole offset is in the triangle's frame, (e1, e2, n).
//!
//! Until Phase H the height was along each triangle's own normal: a cage of flat faces offset by a height is torn at
//! every edge by the height times the fold there, and a vertex's K anchors lie on faces either side of a fold. On the
//! authoring body their offsets agree by construction; on another the folds change, the anchors disagree by the
//! height times that change, and as the weights pass from one anchor to the next the disagreement is a shear between
//! neighbouring vertices. A tank top 2–5 cm off a fitted template's cage had 4.6 % of its area past strainFail on a
//! thin woman that way (1 % on a cage inflated 2 cm, 0.7 % along the blended normals; ADR-0024).
//!
//! The normal offset keeps its length (the cloth's distance from the skin doesn't grow with the body), except under
//! the `loose` template, where it is scaled by the anchor's local cage scale, √(area′ / area at binding): the height
//! over the body's cage scales, so on loose's inflated proxy o.z′ = (o.z + inflate)·s − inflate.
//!
//! A hang (Bespoke D2, ADR-0033: a skirt, a dress's skirt) stands off the cage by up to its flare, 10–30 cm at a hem.
//! There the anchors' frames turn a little on another body and the height turns with them, and neighbours bound to
//! different triangles (or, between the legs, to different thighs) part: an A-line skirt had 2.6–6.2 % of its area past
//! strainFail on four of the five women. So a hang's S′ is taken as its S on the authoring body's cage plus the
//! displacement S′ − S, smoothed over the cloth where the cloth stands off the cage: each vertex's displacement held by
//! (1 − a) to its own and drawn by a to its neighbours' mean, `hang_passes` Jacobi passes, a by its height over the cage
//! (HANG_NEAR none, HANG_FAR all). The cloth on the body keeps its own and steers the rest.

use super::super::format::Binding;
use super::super::geom::frame::Frame;
use super::super::geom::svd3::{self, kabsch};
use super::super::geom::vec::*;
use super::{detail, CageAt, CageTopo, Garment};

/// a hang's cloth this high over the cage (m) keeps its own displacement; from HANG_FAR it takes its neighbours'
pub const HANG_NEAR: f32 = 0.01;
pub const HANG_FAR: f32 = 0.04;
/// the distance (m) over the cloth a hang's displacement is smoothed over: the passes are (HANG_RADIUS / its mean edge)²,
/// so each level smooths as far
pub const HANG_RADIUS: f32 = 0.12;
pub const HANG_MAX_PASSES: u32 = 128;

/// a hang's passes for its cloth's mean edge
pub fn hang_passes(g: &Garment) -> u32 {
    passes_for(g, HANG_RADIUS)
}

/// Jacobi passes (each vertex half its own, half its neighbours' mean) that smooth over about `radius` of the cloth:
/// (radius / its mean edge)², at least 1 and at most HANG_MAX_PASSES
pub fn passes_for(g: &Garment, radius: f32) -> u32 {
    let (mut sum, mut count) = (0.0f64, 0u32);
    for t in &g.tris {
        for k in 0..3 {
            sum += len(sub(get(&g.rest, t[k] as usize), get(&g.rest, t[(k + 1) % 3] as usize))) as f64;
            count += 1;
        }
    }
    let edge = if count > 0 { (sum / count as f64) as f32 } else { radius };
    ((radius / edge.max(1e-4)).powi(2).round() as u32).clamp(1, HANG_MAX_PASSES)
}

/// S′ into `s`, P′ into `out`; `hang` the binding's hanging vertices (Bound::hang, layers::hanging)
#[allow(clippy::too_many_arguments)]
pub fn refit(g: &Garment, b: &Binding, rc: &CageAt, topo: &CageTopo, at: &CageAt, hang: &[f32], s: &mut Vec<f32>, frames: &mut Vec<Frame>, out: &mut Vec<f32>) {
    surface(g, b, rc, topo, at, s);
    if g.hang_passes > 0 {
        hang_smooth(g, b, rc, topo, s);
    }
    if !hang.is_empty() {
        carry_hanging(b, rc, topo, at, hang, s);
    }
    detail::apply(s, &b.detail, &g.tris, frames, out);
}

/// A vertex hanging past the triangles it is bound to (29 Nov 2026: a shirt's hem worn out over the thighs, bound to
/// the torso's lowest triangles one to six triangles past their edge and 36–55 mm under their plane) takes, by its
/// hang, S′ = Σ_k w_k (A′_k + R·(its offset as on the authoring body's cage)): the cage under its anchors moves it, and
/// its offset turns only as the whole cage the garment binds turns (R, the best rotation of its corners), not with
/// its own triangles' frames. On a heavy man those triangles turn under the belly, and a 20 cm offset turned with them
/// swung the hem into the crease of the thigh (25 mm in); the lower pockets and the cloth under them, bound to other
/// triangles, swung apart, and the hem was jagged. The cloth hangs from the edge as on the authoring body.
fn carry_hanging(b: &Binding, rc: &CageAt, topo: &CageTopo, at: &CageAt, hang: &[f32], s: &mut [f32]) {
    let k = b.anchors;
    let mut used = vec![false; rc.pos.len() / 3];
    for (j, &t) in b.cage_tri.iter().enumerate() {
        if b.anchor_weight[j] > 0.0 {
            for &c in &topo.tris[t as usize] {
                used[c as usize] = true;
            }
        }
    }
    let (x, y): (Vec<V3>, Vec<V3>) = used.iter().enumerate().filter(|(_, &u)| u).map(|(c, _)| (get(&rc.pos, c), get(&at.pos, c))).unzip();
    let r = kabsch(&x, &y, None).r;
    let turn = |d: V3| {
        let q = svd3::apply(&r, [d[0] as f64, d[1] as f64, d[2] as f64]);
        [q[0] as f32, q[1] as f32, q[2] as f32]
    };
    for (v, &h) in hang.iter().enumerate() {
        if h <= 0.0 {
            continue;
        }
        let mut p = [0.0f32; 3];
        for j in v * k..v * k + k {
            let w = b.anchor_weight[j];
            if w == 0.0 {
                continue;
            }
            let t = b.cage_tri[j];
            let (al, be) = (b.bary[2 * j], b.bary[2 * j + 1]);
            let o = [b.local_offset[3 * j], b.local_offset[3 * j + 1], b.local_offset[3 * j + 2]];
            // (the offset placed as on the authoring body's cage: `surface` there)
            let d = match rc.smooth_at(topo, t, al, be) {
                Some(ns) => mad(rc.frames[t as usize].to_world([o[0], o[1], 0.0]), ns, o[2]),
                None => rc.frames[t as usize].to_world(o),
            };
            p = mad(p, add(at.point(topo, t, al, be), turn(d)), w);
        }
        set(s, v, add(scale(get(s, v), 1.0 - h), scale(p, h)));
    }
}

/// a hang's S′ as its S on the authoring body's cage plus its displacement, smoothed where it stands off the cage
fn hang_smooth(g: &Garment, b: &Binding, rc: &CageAt, topo: &CageTopo, s: &mut [f32]) {
    let n = g.vertices();
    let k = b.anchors;
    let mut s0 = Vec::new();
    surface(g, b, rc, topo, rc, &mut s0);
    let a: Vec<f32> = (0..n)
        .map(|v| {
            let h: f32 = (v * k..v * k + k).map(|j| b.anchor_weight[j] * b.local_offset[3 * j + 2]).sum();
            let t = ((h - HANG_NEAR) / (HANG_FAR - HANG_NEAR)).clamp(0.0, 1.0);
            t * t * (3.0 - 2.0 * t)
        })
        .collect();
    let own: Vec<f32> = s.iter().zip(&s0).map(|(x, y)| x - y).collect();
    let mut d = own.clone();
    let mut next = own.clone();
    for _ in 0..g.hang_passes {
        for v in 0..n {
            let nb = g.adj.neighbours(v);
            if a[v] == 0.0 || nb.is_empty() {
                continue;
            }
            let mut m = [0.0f32; 3];
            for &u in nb {
                m = add(m, get(&d, u as usize));
            }
            let m = scale(m, 1.0 / nb.len() as f32);
            set(&mut next, v, add(scale(get(&own, v), 1.0 - a[v]), scale(m, a[v])));
        }
        std::mem::swap(&mut d, &mut next);
    }
    for v in 0..n {
        set(s, v, add(get(&s0, v), get(&d, v)));
    }
}

/// S′ = Σ_k w_k (anchor's point + offset) on the cage `at`, into `s`
fn surface(g: &Garment, b: &Binding, rc: &CageAt, topo: &CageTopo, at: &CageAt, s: &mut Vec<f32>) {
    let ref_area = &rc.area;
    let n = g.vertices();
    let k = b.anchors;
    let loose = g.scales_normal();
    let inflate = g.template.inflate;
    s.clear();
    s.resize(3 * n, 0.0);
    for v in 0..n {
        let mut p = [0.0f32; 3];
        for j in v * k..v * k + k {
            let w = b.anchor_weight[j];
            if w == 0.0 {
                continue;
            }
            let t = b.cage_tri[j];
            let q = at.point(topo, t, b.bary[2 * j], b.bary[2 * j + 1]);
            let mut o = [b.local_offset[3 * j], b.local_offset[3 * j + 1], b.local_offset[3 * j + 2]];
            if loose {
                let r = ref_area[t as usize];
                if r > 0.0 {
                    // the distance from the body cage scales, not the distance from its inflated proxy
                    o[2] = (o[2] + inflate) * (at.area[t as usize] / r).sqrt() - inflate;
                }
            }
            let (al, be) = (b.bary[2 * j], b.bary[2 * j + 1]);
            let d = if rc.smooth_at(topo, t, al, be).is_some() {
                mad(at.frames[t as usize].to_world([o[0], o[1], 0.0]), at.normal_at(topo, t, al, be), o[2])
            } else {
                at.frames[t as usize].to_world(o)
            };
            p = mad(p, add(q, d), w);
        }
        set(s, v, p);
    }
}
