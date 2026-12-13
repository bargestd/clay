//! The push-out and relaxation (C4; PROMPT §7.4).
//!
//! φ, the signed distance to the body's skin, is measured only at
//! the vertices that can come within ε of it (Bound::probe: the binding's height over the cage against fit::BULGE),
//! each against the skin of its own regions, by a walk from its closest triangle (surface::Surface::track) checked by
//! a BVH query no wider than the walk's distance (measure_one). After a
//! round only the vertices that moved are measured again: the body hasn't. At most `resolveRounds` rounds, while some
//! vertex has φ < ε:
//!
//! 1. **The need.** A vertex short of ε needs ε − φ. The need is laid on the cage: every corner of each of its
//!    anchors takes the largest need laid on it, so the need read back at the vertex is at least its own.
//! 2. **The relaxation.** `relax` passes (the template's 2–3) of a Laplacian step over the cage's vertices, each corner
//!    keeping at least its own need: f ← max(need, mean of the neighbours' f). The push spreads smoothly a ring of the
//!    cage further each pass.
//! 3. **The push.** Every garment vertex moves out by f read at its anchors: a vertex short of ε along the skin's
//!    normal where it was measured (it moves away from the skin it is too near; along the cage's normal instead, an
//!    infant's sleeve was pushed into the arm next to the torso it was measured against), any other along its
//!    anchors' blended cage normal (along the skin's, a heavy man's shorts, clear at the crotch, were carried 2 cm
//!    along the inner thigh's normal into the other leg). The cloth's two sides and its folds ride on the same smooth field, so the push
//!    keeps the cloth's thickness and detail. The push is then smoothed over the garment (`relax` Jacobi passes,
//!    opening loops and rigid groups held), and a rigid group moves as a whole, by its most-pushed vertex's push. This
//!    is how §7.4's "Laplacian relaxation, openings and rigid groups pinned" is read: what is relaxed is the
//!    correction, not the cloth (ADR-0019).
//! 4. **The guard.** The moved vertices are measured again, and a push that left one deeper inside (a pinch, skin on
//!    both sides: an armpit, between touching thighs) is halved for it, or undone if half is still deeper, so the
//!    push-out never makes penetration worse. Rigid groups aren't guarded vertex by vertex: they move whole.
//!
//! Over Phase E's stack (`over`, layers::worn_under) a vertex is held only out of the skin (φ ≥ 0), not ε off it: the
//! push-out off the layers under it (layers) holds it ε off them, as §7.4 has the layer below stand for the skin.
//!
//! What is still short of its clearance after the last round is reported (FitStats), not hidden.

use super::super::geom::bvh::Near;
use super::super::geom::vec::*;
use super::surface::Surface;
use super::{Bound, CageAt, CageTopo, FitStats, Garment, Scratch};

/// φ at the probes (`moved`: only those the last round moved, by sc.disp), each walk from where the last one ended,
/// and the skin's normal there (the push's direction)
fn measure(b: &Bound, skin: &Surface, pos: &[f32], sc: &mut Scratch, moved: bool) {
    for (i, pr) in b.probe.iter().enumerate() {
        let v = pr.v as usize;
        let d = get(&sc.disp, v);
        if moved && d == [0.0; 3] {
            continue;
        }
        if moved && len2(d) < SMALL * SMALL {
            // a push this small changes φ by its component on the skin's normal there, and nothing else to see
            sc.phi[i] += dot(d, sc.dir[i]);
            continue;
        }
        sc.measured += 1;
        sc.since[i] += len(d);
        let check = sc.since[i] > CHECK_EVERY;
        if check {
            sc.since[i] = 0.0;
            sc.checked += 1;
        }
        let (dist, q) = measure_one(b, skin, get(pos, v), sc.cur[i], v, check);
        sc.phi[i] = dist;
        sc.cur[i] = q.tri;
        sc.dir[i] = normalize(skin.sdf.pseudo_normal(&q));
    }
}

/// a vertex's walk is checked once it has moved this far since its last check (measure_one)
pub const CHECK_EVERY: f32 = 0.0025;

/// one vertex's φ by the walk, and when `check`, checked by a BVH query over its regions within the walk's own
/// distance (the closest point is never farther, so the query is small). The check finds what the walk misses: a heavy
/// man's crotch, carried a few millimetres a round along the inner thigh, ended 2 cm inside the torso's skin on the far
/// side while the walk, still on the near thigh, called it clear. A check after every push cost 10 ms a garment (a
/// BVH query is ~1 µs, a walk ~0.2 µs); one every CHECK_EVERY of travel lets a vertex go at most that far inside
/// unseen before the guard sees it.
fn measure_one(b: &Bound, skin: &Surface, p: V3, start: u32, v: usize, check: bool) -> (f32, Near) {
    let (d, q) = skin.track(p, start, b.mask(v));
    if !check {
        return (d, q);
    }
    match skin.signed(p, d.abs() * (1.0 - 1e-6), b.mask(v)) {
        Some(r) if r.1.d2 < q.d2 => r,
        _ => (d, q),
    }
}

/// a push shorter than this isn't measured again: φ moves by its normal component
pub const SMALL: f32 = 1e-4;

/// a vertex within this of ε is clear: the test garments sit exactly at ε, and without it every one of their vertices
/// was pushed a few micrometres on its own body
pub const TOL: f32 = 1e-4;

#[allow(clippy::too_many_arguments)]
pub fn resolve(g: &Garment, b: &Bound, topo: &CageTopo, at: &CageAt, skin: &Surface, pos: &mut [f32], sc: &mut Scratch, over: Option<&[bool]>) -> FitStats {
    let n = g.vertices();
    let eps = g.template.epsilon;
    // the clearance each probe is held to: ε, or over the layers under it (Phase E) only out of the skin, the layers'
    // push-out keeping it ε off them; held to ε there, a raised jacket's armpit (brought nearer the skin by the raise)
    // pushed 4000 of its vertices in 4 rounds, 5 ms a garment
    let target = |i: usize| if over.is_some_and(|o| o[b.probe[i].v as usize]) { 0.0 } else { eps };
    let bind = &b.binding;
    let k = bind.anchors;
    let cv = topo.adj.vertices();
    let np = b.probe.len();
    let mut st = FitStats { probed: np as u32, ..Default::default() };
    sc.measured = 0;
    sc.checked = 0;
    sc.since.clear();
    sc.since.resize(np, 0.0);
    sc.phi.clear();
    sc.phi.resize(np, f32::INFINITY);
    sc.dir.clear();
    sc.dir.resize(np, [0.0; 3]);
    sc.moved.clear();
    sc.moved.resize(n, false);
    sc.cur.clear();
    sc.cur.extend(b.probe.iter().map(|p| p.start));
    sc.disp.clear();
    sc.disp.resize(3 * n, 0.0);
    measure(b, skin, pos, sc, false);
    for _ in 0..g.params.resolve_rounds {
        // 1. the need, on the cage's corners
        sc.need.clear();
        sc.need.resize(cv, 0.0);
        let mut any = false;
        for (i, pr) in b.probe.iter().enumerate() {
            if sc.phi[i] >= target(i) - TOL {
                continue;
            }
            let v = pr.v as usize;
            // an anchored group's own probes ask for nothing: the body inside it is hidden, not the group pushed
            if g.anchored.get(g.group[v] as usize).copied().unwrap_or(false) {
                continue;
            }
            any = true;
            let need = target(i) - sc.phi[i];
            for j in v * k..v * k + k {
                if bind.anchor_weight[j] == 0.0 {
                    continue;
                }
                for &c in &topo.tris[bind.cage_tri[j] as usize] {
                    let f = &mut sc.need[c as usize];
                    *f = f.max(need);
                }
            }
        }
        if !any {
            break;
        }
        st.rounds += 1;
        // 2. the relaxation
        sc.field.clear();
        sc.field.extend_from_slice(&sc.need);
        for _ in 0..g.template.relax {
            sc.field_b.clear();
            for c in 0..cv {
                let nb = topo.adj.neighbours(c);
                let mean = if nb.is_empty() { 0.0 } else { nb.iter().map(|&u| sc.field[u as usize]).sum::<f32>() / nb.len() as f32 };
                sc.field_b.push(sc.need[c].max(mean));
            }
            std::mem::swap(&mut sc.field, &mut sc.field_b);
        }
        // 3. the push: the field read at the anchors, along the skin's normal where the vertex was measured if it is
        // short of ε itself (it moves away from the skin it is too near), else along the anchors' blended normal
        for v in 0..n {
            let (mut f, mut dir) = (0.0f32, [0.0f32; 3]);
            let (mut top, mut top_w) = (0usize, -1.0f32);
            for j in v * k..v * k + k {
                let w = bind.anchor_weight[j];
                if w == 0.0 {
                    continue;
                }
                let t = bind.cage_tri[j] as usize;
                let tr = topo.tris[t];
                let (a, bb) = (bind.bary[2 * j], bind.bary[2 * j + 1]);
                let fv = a * sc.field[tr[0] as usize] + bb * sc.field[tr[1] as usize] + (1.0 - a - bb) * sc.field[tr[2] as usize];
                f += w * fv;
                dir = mad(dir, at.frames[t].n, w);
                if w > top_w {
                    (top, top_w) = (t, w);
                }
            }
            if f <= 0.0 {
                set(&mut sc.disp, v, [0.0; 3]);
                continue;
            }
            let pi = b.probe_of[v] as usize;
            let d = if pi < np && sc.dir[pi] != [0.0; 3] {
                sc.dir[pi]
            } else if len(dir) < 0.5 {
                // anchors whose normals disagree (a fold of the cage) push along the strongest one's
                at.frames[top].n
            } else {
                normalize(dir)
            };
            set(&mut sc.disp, v, scale(d, f));
        }
        // the push smoothed over the garment (openings and rigid groups held), so it leaves no crease
        for _ in 0..g.template.relax {
            sc.disp_b.clear();
            sc.disp_b.extend_from_slice(&sc.disp);
            for v in 0..n {
                let nb = g.adj.neighbours(v);
                if nb.is_empty() || g.pinned[v] || g.group[v] != 0 {
                    continue;
                }
                let mut m = [0.0f32; 3];
                for &u in nb {
                    m = add(m, get(&sc.disp_b, u as usize));
                }
                let d = get(&sc.disp_b, v);
                set(&mut sc.disp, v, scale(add(d, scale(m, 1.0 / nb.len() as f32)), 0.5));
            }
        }
        // the cloth by an anchored group spared the push as it nears it (a shoe's welt stays on its sole)
        if !g.hold.is_empty() {
            for v in 0..n {
                let h = g.hold[v];
                if h > 0.0 {
                    let d = get(&sc.disp, v);
                    set(&mut sc.disp, v, scale(d, 1.0 - h));
                }
            }
        }
        for (id, mem) in g.members.iter().enumerate().skip(1) {
            if g.anchored.get(id).copied().unwrap_or(false) {
                for &v in mem {
                    set(&mut sc.disp, v as usize, [0.0; 3]);
                }
                continue;
            }
            let mut best = [0.0f32; 3];
            for &v in mem {
                let d = get(&sc.disp, v as usize);
                if len2(d) > len2(best) {
                    best = d;
                }
            }
            for &v in mem {
                set(&mut sc.disp, v as usize, best);
            }
        }
        for v in 0..n {
            let d = get(&sc.disp, v);
            if d != [0.0; 3] {
                set(pos, v, add(get(pos, v), d));
            }
        }
        // 4. measure the moved again; a push that left a vertex deeper inside is undone (a pinch: the skin on both
        // sides of it), so the push-out never makes penetration worse
        sc.prev_phi.clear();
        sc.prev_phi.extend_from_slice(&sc.phi);
        sc.prev_cur.clear();
        sc.prev_cur.extend_from_slice(&sc.cur);
        measure(b, skin, pos, sc, true);
        for (i, pr) in b.probe.iter().enumerate() {
            let v = pr.v as usize;
            if g.group[v] != 0 || sc.phi[i] >= target(i) - TOL || sc.phi[i] >= sc.prev_phi[i] - TOL {
                continue;
            }
            // half the push first (a whole undo next to neighbours pushed a centimetre is a notch: the first try left
            // 11y M's shorts a crotch seam at strain 11), then none
            let half = scale(get(&sc.disp, v), 0.5);
            let p = sub(get(pos, v), half);
            let (d, q) = measure_one(b, skin, p, sc.prev_cur[i], v, true);
            if d >= sc.prev_phi[i] - TOL {
                set(pos, v, p);
                set(&mut sc.disp, v, half);
                sc.phi[i] = d;
                sc.cur[i] = q.tri;
                sc.dir[i] = normalize(skin.sdf.pseudo_normal(&q));
            } else {
                set(pos, v, sub(p, half));
                set(&mut sc.disp, v, [0.0; 3]);
                sc.phi[i] = sc.prev_phi[i];
                sc.cur[i] = sc.prev_cur[i];
            }
            st.undone += 1;
        }
        for v in 0..n {
            if get(&sc.disp, v) != [0.0; 3] {
                sc.moved[v] = true;
            }
        }
    }
    st.pushed = sc.moved.iter().filter(|&&m| m).count() as u32;
    st.measured = sc.measured;
    st.checked = sc.checked;
    st.worst = f32::INFINITY;
    for (i, &p) in sc.phi.iter().enumerate() {
        st.worst = st.worst.min(p);
        if p < target(i) - TOL {
            st.below_eps += 1;
        }
        if p < 0.0 {
            st.inside += 1;
        }
    }
    st
}
