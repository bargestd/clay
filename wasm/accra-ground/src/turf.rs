//! The grass patches' outlines on the page (20 Dec 2026; only in the small module, feature `turf`): the 10 m cells of the
//! ground classes under them (src/grass/settings.ts patchCells was this), their outlines as triangles for the slots'
//! draws (three's ShapeUtils was this), and each node's edge kind carried through a reshape. (The wear tyres leave in the
//! grass, src/render/grassWear.ts, stays TypeScript: 0.23 ms against 0.27 for 2,000 segments, 20 Dec 2026.)
use wasm_bindgen::prelude::*;

/// The cells (by their middles) inside each ring, in order: three numbers a run (cell of its west end, cells in it, the
/// ring). Rings one after another (local m), each from `start[k]` to `start[k + 1]`; the grid `w` x `h` of `cell` m from
/// its west and north edges. `inset`: per ring, how far inside its outline a cell's middle must lie (0: anywhere in it).
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn ring_cells(pts: &[f64], start: &[u32], inset: &[f64], w: i32, h: i32, x0: f64, y1: f64, cell: f64) -> Vec<u32> {
    let mut out = Vec::new();
    let mut xs: Vec<f64> = Vec::new();
    for k in 0..inset.len() {
        let r = &pts[start[k] as usize * 2..start[k + 1] as usize * 2];
        let n = r.len() / 2;
        if n < 3 { continue; }
        let (mut ya, mut yb) = (f64::INFINITY, f64::NEG_INFINITY);
        for p in r.chunks_exact(2) { ya = ya.min(p[1]); yb = yb.max(p[1]); }
        let (j0, j1) = ((((y1 - yb) / cell).floor() as i32).max(0), (((y1 - ya) / cell).ceil() as i32).min(h - 1));
        for j in j0..=j1 {
            let y = y1 - (j as f64 + 0.5) * cell;
            xs.clear();
            let mut b = n - 1;
            for a in 0..n {
                let (ax, ay, bx, by) = (r[a * 2], r[a * 2 + 1], r[b * 2], r[b * 2 + 1]);
                if (ay > y) != (by > y) { xs.push(ax + (y - ay) / (by - ay) * (bx - ax)); }
                b = a;
            }
            xs.sort_unstable_by(|p, q| p.total_cmp(q));
            for c in xs.chunks_exact(2) {
                let i0 = (((c[0] - x0) / cell - 0.5).ceil() as i32).max(0);
                let i1 = (((c[1] - x0) / cell - 0.5).floor() as i32).min(w - 1);
                if i1 < i0 { continue; }
                if inset[k] <= 0.0 { out.extend_from_slice(&[(j * w + i0) as u32, (i1 - i0 + 1) as u32, k as u32]); continue; }
                let mut from = -1;
                for i in i0..=i1 + 1 {
                    let deep = i <= i1 && ring_dist2(r, x0 + (i as f64 + 0.5) * cell, y) >= inset[k] * inset[k];
                    if deep && from < 0 { from = i; }
                    if !deep && from >= 0 { out.extend_from_slice(&[(j * w + from) as u32, (i - from) as u32, k as u32]); from = -1; }
                }
            }
        }
    }
    out
}
fn ring_dist2(r: &[f64], x: f64, y: f64) -> f64 {
    let n = r.len() / 2;
    let (mut best, mut b) = (f64::INFINITY, n - 1);
    for a in 0..n {
        best = best.min(seg_dist2([r[b * 2], r[b * 2 + 1]], [r[a * 2], r[a * 2 + 1]], x, y).0);
        b = a;
    }
    best
}
/// a point's distance (squared) from a segment, and how far along it is nearest (0..1)
fn seg_dist2(a: [f64; 2], b: [f64; 2], x: f64, y: f64) -> (f64, f64) {
    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
    let t = (((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy).max(1e-12)).clamp(0.0, 1.0);
    let (qx, qy) = (x - a[0] - dx * t, y - a[1] - dy * t);
    (qx * qx + qy * qy, t)
}

/// How sharp each node's edge is after a reshape (0 natural .. 1 sharp). A node kept keeps its own: by its index when as
/// many nodes are left (a drag, a move, a turn), else by its place. A new one (put on the line, a corner rounded, rings
/// merged) takes that of the old outline where it lies, which passes from each node's to the next's; off the old outline,
/// the nearer node's.
#[wasm_bindgen]
pub fn carry_edges(old: &[f64], levels: &[f64], new: &[f64]) -> Vec<f64> {
    let (n, m) = (old.len() / 2, new.len() / 2);
    let level = |i: usize| levels.get(i).copied().unwrap_or(0.0);
    if n == 0 { return vec![0.0; m]; }
    if n == m { return (0..n).map(level).collect(); }
    new.chunks_exact(2).map(|p| {
        let (mut best, mut out) = (f64::INFINITY, 0.0);
        for a in 0..n {
            let b = (a + 1) % n;
            let (d, t) = seg_dist2([old[a * 2], old[a * 2 + 1]], [old[b * 2], old[b * 2 + 1]], p[0], p[1]);
            if d >= best { continue; }
            best = d;
            // (within 2 cm of a node it is that node)
            let l = ((old[b * 2] - old[a * 2]).powi(2) + (old[b * 2 + 1] - old[a * 2 + 1]).powi(2)).sqrt();
            let (ka, kb) = (level(a), level(b));
            out = if t * l < 0.02 { ka } else if (1.0 - t) * l < 0.02 { kb } else if d > 0.05 * 0.05 { if t < 0.5 { ka } else { kb } } else { ka + (kb - ka) * t };
        }
        out
    }).collect()
}

/// Outlines as triangles (ear clipping): x, y and the ring's own value, nine numbers a triangle. Rings as in `ring_cells`.
#[wasm_bindgen]
pub fn ring_tris(pts: &[f64], start: &[u32], val: &[f32]) -> Vec<f32> {
    let mut out = Vec::new();
    for (k, &v) in val.iter().enumerate() {
        let r: Vec<[f64; 2]> = pts[start[k] as usize * 2..start[k + 1] as usize * 2].chunks_exact(2).map(|p| [p[0], p[1]]).collect();
        ears(&r, &mut |t| for p in t { out.extend_from_slice(&[p[0] as f32, p[1] as f32, v]); });
    }
    out
}
#[inline]
fn area(a: [f64; 2], b: [f64; 2], c: [f64; 2]) -> f64 { (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) }
/// The ears of a simple ring cut off one by one. Where none is left (an outline that crosses itself), the corner nearest
/// to being one goes, so the work always ends.
fn ears(r: &[[f64; 2]], put: &mut impl FnMut([[f64; 2]; 3])) {
    let mut q: Vec<[f64; 2]> = Vec::with_capacity(r.len());
    for &p in r { if q.last() != Some(&p) { q.push(p); } }
    while q.len() > 1 && q.first() == q.last() { q.pop(); }
    if q.len() < 3 { return; }
    let mut sum = 0.0;
    for i in 1..q.len() - 1 { sum += area(q[0], q[i], q[i + 1]); }
    if sum < 0.0 { q.reverse(); }
    let mut i = 0;
    let mut since = 0;
    while q.len() > 3 {
        let n = q.len();
        i %= n;
        let (a, b, c) = (q[(i + n - 1) % n], q[i], q[(i + 1) % n]);
        let s = area(a, b, c);
        let ear = s > 0.0 && !q.iter().any(|&p| p != a && p != b && p != c && area(a, b, p) >= 0.0 && area(b, c, p) >= 0.0 && area(c, a, p) >= 0.0);
        if ear || s == 0.0 || since > n {
            if s > 0.0 { put([a, b, c]); }
            q.remove(i);
            since = 0;
            // (the next corner on, not this one's neighbour again: rounder triangles)
        } else { since += 1; }
        i += 1;
    }
    if area(q[0], q[1], q[2]) > 0.0 { put([q[0], q[1], q[2]]); }
}

#[cfg(test)]
mod tests {
    use super::*;
    const SQ: [f64; 8] = [0., 0., 100., 0., 100., 100., 0., 100.];
    #[test]
    fn cells_by_their_middles_and_set_in() {
        let sum = |inset: f64| ring_cells(&SQ, &[0, 4], &[inset], 20, 20, -50.0, 150.0, 10.0).chunks_exact(3).map(|r| r[1]).sum::<u32>();
        assert_eq!(sum(0.0), 100);
        assert_eq!(sum(13.0), 64);
    }
    #[test]
    fn edge_levels_are_carried() {
        // a node put on a line takes the sharpness there; a node taken out leaves the others' as they were
        assert_eq!(carry_edges(&SQ, &[1., 1., 0.2, 0.], &[0., 0., 50., 0., 100., 0., 100., 50., 100., 100., 0., 100.]), [1., 1., 1., 0.6, 0.2, 0.]);
        assert_eq!(carry_edges(&SQ, &[1., 0., 1., 1.], &[0., 0., 100., 100., 0., 100.]), [1., 1., 1.]);
        assert_eq!(carry_edges(&SQ, &[1., 0., 1., 1.], &[5., 5., 105., 0., 100., 100., 0., 100.]), [1., 0., 1., 1.]);
    }
    #[test]
    fn triangles_cover_the_ring() {
        let l = [0., 0., 30., 0., 30., 10., 10., 10., 10., 30., 0., 30.];
        let t = ring_tris(&l, &[0, 6], &[3.0]);
        let a: f64 = t.chunks_exact(9).map(|t| area([t[0] as f64, t[1] as f64], [t[3] as f64, t[4] as f64], [t[6] as f64, t[7] as f64]) / 2.0).sum();
        assert_eq!(a, 500.0);
    }
}
