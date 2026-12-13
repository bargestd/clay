//! The rigid restore (C5; PROMPT §7.5): each rigid group (a button, a buckle, a brim) put back to its rest shape by
//! Kabsch's best rigid motion onto where the refit took it (rigidScaled: with a uniform scale clamped to
//! `rigidScale`), then blended into the cloth around it over `rigidFalloffRings` rings: ring r of R takes the group's
//! motion at 1 − r/(R + 1) (one ring: half).
//!
//! Phase G gives a group a shape for the body it is fitted to (`Shape`, set by the category's solver: ADR-0023): a hat's
//! brim scaled by the head (§7.12), a shoe's sole scaled along the foot only (§7.10). The rest is shaped so about the
//! group's centroid, and the motion onto the fit is then rigid (no scale of Kabsch's own), so the shape is exactly the
//! one asked for and the rigidity is measured against it.

use super::super::geom::laplacian::Adjacency;
use super::super::geom::svd3::{kabsch, rms, Rigid};
use super::super::geom::vec::*;
use super::super::format::RigidMode;
use super::Garment;

/// the cloth vertices around each group, out to `rings` rings: (vertex, group, blend), in vertex order. A vertex near
/// two groups takes the nearer one (the lower id on a tie).
pub fn falloff(adj: &Adjacency, group: &[u8], rings: u32) -> Vec<(u32, u8, f32)> {
    let n = group.len();
    let mut ring = vec![u32::MAX; n];
    let mut owner = vec![0u8; n];
    let mut front: Vec<u32> = (0..n as u32).filter(|&v| group[v as usize] != 0).collect();
    for &v in &front {
        ring[v as usize] = 0;
        owner[v as usize] = group[v as usize];
    }
    for r in 1..=rings {
        let mut next = Vec::new();
        for &v in &front {
            for &u in adj.neighbours(v as usize) {
                let u = u as usize;
                if ring[u] == u32::MAX {
                    ring[u] = r;
                    owner[u] = owner[v as usize];
                    next.push(u as u32);
                } else if ring[u] == r && owner[v as usize] < owner[u] {
                    owner[u] = owner[v as usize];
                }
            }
        }
        next.sort_unstable();
        front = next;
    }
    (0..n).filter(|&v| ring[v] != u32::MAX && ring[v] > 0).map(|v| (v as u32, owner[v], 1.0 - ring[v] as f32 / (rings + 1) as f32)).collect()
}

/// a rigid group's shape on the body it is fitted to
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Shape {
    /// as authored (a rigidScaled group's Kabsch then finds its own scale)
    Rest,
    /// scaled by s about the group's centroid
    Uniform(f32),
    /// scaled by `scale` along the unit `axis` only, about the centroid
    Axis { axis: V3, scale: f32 },
    /// a shoe worn as one shell, by the foot's length, width and height: scaled by `along` along the unit `axis` and by
    /// `across` level across it, both about the centroid, and by `up` upright (`axis`'s normal towards +y), from the
    /// group's sole (`base`: its lowest point under the centroid on that normal), so it grows over the foot and not
    /// into the floor
    Frame { axis: V3, along: f32, across: f32, up: f32, base: f32 },
}

/// each group's rest centroid (index = group id)
pub fn centroids(g: &Garment) -> Vec<V3> {
    g.members
        .iter()
        .map(|m| {
            let mut c = [0.0f64; 3];
            for &v in m {
                let p = get(&g.rest, v as usize);
                for k in 0..3 {
                    c[k] += p[k] as f64;
                }
            }
            let k = m.len().max(1) as f64;
            [(c[0] / k) as f32, (c[1] / k) as f32, (c[2] / k) as f32]
        })
        .collect()
}

/// a rest point as group `id`'s shape takes it (`c` the group's centroid)
pub fn shaped(g: &Garment, id: usize, c: V3, x: V3) -> V3 {
    match g.shape.get(id).copied().unwrap_or(Shape::Rest) {
        Shape::Rest => x,
        Shape::Uniform(s) => add(c, scale(sub(x, c), s)),
        Shape::Axis { axis, scale: s } => mad(x, axis, (s - 1.0) * dot(sub(x, c), axis)),
        Shape::Frame { axis, along, across, up, base } => {
            let (n, l) = frame_of(axis);
            let d = sub(x, c);
            let (u, h, v) = (dot(d, axis), dot(d, l), dot(d, n));
            add(c, add(add(scale(axis, along * u), scale(l, across * h)), scale(n, base + up * (v - base))))
        }
    }
}

/// a Frame's upright and level directions: `axis`'s normal towards +y, and the level one across both
pub fn frame_of(axis: V3) -> (V3, V3) {
    let n = normalize(mad([0.0, 1.0, 0.0], axis, -axis[1]));
    (n, cross(n, axis))
}

/// each group's motion from its shaped rest onto `pos` (index = group id; group 0 the identity)
pub fn motions(g: &Garment, pos: &[f32]) -> Vec<Rigid> {
    let lim = g.params.rigid_scale;
    let cs = centroids(g);
    let mut x = Vec::new();
    let mut y = Vec::new();
    let mut out = vec![Rigid::IDENTITY; g.members.len()];
    for (id, m) in g.members.iter().enumerate().skip(1) {
        if m.is_empty() {
            continue;
        }
        x.clear();
        y.clear();
        // (a shell's motion is its rest's, so its shape grows from its sole where the motion puts it: a best fit of the
        // grown shell would sink it by half its growth)
        let frame = matches!(g.shape.get(id), Some(Shape::Frame { .. }));
        for &v in m {
            let r = get(&g.rest, v as usize);
            x.push(if frame { r } else { shaped(g, id, cs[id], r) });
            y.push(get(pos, v as usize));
        }
        let own = g.mode[id] == RigidMode::RigidScaled && g.shape.get(id).copied().unwrap_or(Shape::Rest) == Shape::Rest;
        out[id] = kabsch(&x, &y, own.then_some((lim[0] as f64, lim[1] as f64)));
    }
    out
}

/// C5 on the fitted positions
pub fn restore(g: &Garment, pos: &mut [f32]) {
    if g.members.len() <= 1 {
        return;
    }
    let m = motions(g, pos);
    let cs = centroids(g);
    for (id, mem) in g.members.iter().enumerate().skip(1) {
        for &v in mem {
            set(pos, v as usize, m[id].apply(shaped(g, id, cs[id], get(&g.rest, v as usize))));
        }
    }
    for &(v, id, a) in &g.falloff {
        let v = v as usize;
        let p = get(pos, v);
        let id = id as usize;
        set(pos, v, add(scale(p, 1.0 - a), scale(m[id].apply(shaped(g, id, cs[id], get(&g.rest, v))), a)));
    }
}

/// §7.9's rigidity: each group's RMS deviation from its own Kabsch fit (the largest over the groups), in metres
pub fn rigidity(g: &Garment, pos: &[f32]) -> f32 {
    // (each group's shaped rest fitted onto `pos` on its own: the placing motion, a shell's its rest's, isn't the
    // best fit of the shape)
    let lim = g.params.rigid_scale;
    let cs = centroids(g);
    let mut worst = 0.0f64;
    let (mut x, mut y) = (Vec::new(), Vec::new());
    for (id, mem) in g.members.iter().enumerate().skip(1) {
        if mem.is_empty() {
            continue;
        }
        x.clear();
        y.clear();
        for &v in mem {
            x.push(shaped(g, id, cs[id], get(&g.rest, v as usize)));
            y.push(get(pos, v as usize));
        }
        let own = g.mode[id] == RigidMode::RigidScaled && g.shape.get(id).copied().unwrap_or(Shape::Rest) == Shape::Rest;
        let m = kabsch(&x, &y, own.then_some((lim[0] as f64, lim[1] as f64)));
        worst = worst.max(rms(&x, &y, &m));
    }
    worst as f32
}
