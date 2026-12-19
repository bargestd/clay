//! The editor's walls and fences (src/editor/modules/walls.tsx, src/editor/mastFence.ts): which wall is nearest a click,
//! where the pointer's ray meets a mesh fence, and the fence round a telecom mast. Moved from TypeScript on 19 Dec 2026
//! (Kobina: "if anything in our fences set up can be in rust ... let's migrate"), value for value
//! (tools/fence/pickcheck.mjs): every line of a click in one call.
use wasm_bindgen::prelude::*;

/// JavaScript's Math.hypot (V8's: over the larger of the two)
fn hyp(a: f64, b: f64) -> f64 {
    let (a, b) = (a.abs(), b.abs());
    let m = a.max(b);
    if m == 0.0 { return 0.0; }
    let (p, q) = (a / m, b / m);
    (p * p + q * q).sqrt() * m
}

/// a number as JavaScript's toFixed leaves it read back, to `k` parts of a metre
fn fixed(v: f64, k: f64) -> f64 {
    let r = (v.abs() * k + 0.5).floor() / k;
    if v < 0.0 { -r } else { r }
}

/// how far (m) a point is from each of some lines (infinity: a line of no length): `pts` their points, x and y in turn,
/// `at` where each begins in them (and where the last ends), `broken` the points whose stretch on is a gap
#[wasm_bindgen]
pub fn line_dists(x: f64, y: f64, pts: &[f64], at: &[u32], broken: &[u32]) -> Vec<f64> {
    at.windows(2).map(|w| {
        let mut d = f64::INFINITY;
        for i in (w[0] as usize..(w[1] as usize).saturating_sub(3)).step_by(2) {
            if broken.contains(&(i as u32 / 2)) { continue; }
            let (ax, ay) = (pts[i], pts[i + 1]);
            let (ex, ey) = (pts[i + 2] - ax, pts[i + 3] - ay);
            let l2 = match ex * ex + ey * ey { 0.0 => 1e-9, l => l };
            let t = (((x - ax) * ex + (y - ay) * ey) / l2).min(1.0).max(0.0);
            d = d.min(hyp(ax + ex * t - x, ay + ey * t - y));
        }
        d
    }).collect()
}

/// where a ray (its start and direction: east, north, up) crosses the same lines over the ground, nearest first: four
/// numbers each, how far along it (m), which line, and where (x, y)
#[wasm_bindgen]
pub fn line_rays(o: &[f64], d: &[f64], pts: &[f64], at: &[u32], broken: &[u32], far: f64) -> Vec<f64> {
    let mut hits: Vec<[f64; 4]> = vec![];
    for (n, w) in at.windows(2).enumerate() {
        for i in (w[0] as usize..(w[1] as usize).saturating_sub(3)).step_by(2) {
            if broken.contains(&(i as u32 / 2)) { continue; }
            let (ax, ay) = (pts[i], pts[i + 1]);
            let (ex, ey) = (pts[i + 2] - ax, pts[i + 3] - ay);
            let det = ex * d[1] - ey * d[0];
            if det.abs() < 1e-9 { continue; }
            let (rx, ry) = (o[0] - ax, o[1] - ay);
            let (a, u) = ((ey * rx - ex * ry) / det, (d[1] * rx - d[0] * ry) / det);
            if a < 0.0 || a >= far || !(0.0..=1.0).contains(&u) { continue; }
            hits.push([a, n as f64, ax + ex * u, ay + ey * u]);
        }
    }
    hits.sort_by(|p, q| p[0].total_cmp(&q[0]));
    hits.concat()
}

/// a fence's corners round a compound reaching `h` m from its mast, the mast not turned: clockwise, so a line's left is the
/// outside; the last side is the mast's front
#[wasm_bindgen]
pub fn mast_ring(h: f64) -> Vec<f64> { vec![-h, -h, -h, h, h, h, h, -h, -h, -h] }

/// the corners (in its own frame: about x, y, turned by `turn`) of a fence that stands as it was put round a compound
/// reaching `h0`, put round one reaching `h1`; empty where it does not stand so any more
#[wasm_bindgen]
pub fn mast_refit(own: &[f64], x: f64, y: f64, turn: f64, h0: f64, h1: f64) -> Vec<f64> {
    let (was, c, s) = (mast_ring(h0), turn.cos(), turn.sin());
    let stands = own.len() == was.len() && own.chunks_exact(2).zip(was.chunks_exact(2)).all(|(q, w)| {
        let (u, v) = (q[0], q[1]);
        hyp(x + u * c - v * s - w[0], y + u * s + v * c - w[1]) <= 0.04
    });
    if !stands { return vec![]; }
    mast_ring(h1).chunks_exact(2).flat_map(|q| {
        let (dx, dy) = (q[0] - x, q[1] - y);
        [fixed(dx * c + dy * s, 1000.0), fixed(-dx * s + dy * c, 1000.0)]
    }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// two lines, the second broken in its middle: the distances, and a ray's crossings nearest first, none in the gap
    #[test]
    fn lines() {
        let (pts, at) = ([0.0, 0.0, 10.0, 0.0, 0.0, 5.0, 4.0, 5.0, 6.0, 5.0, 10.0, 5.0], [0, 4, 12]);
        assert_eq!(line_dists(5.0, 2.0, &pts, &at, &[3]), [2.0, hyp(1.0, 3.0)]);
        let r = line_rays(&[2.0, 10.0, 0.0], &[0.0, -1.0, 0.0], &pts, &at, &[3], 100.0);
        assert_eq!(r, [5.0, 1.0, 2.0, 5.0, 10.0, 0.0, 2.0, 0.0]);
        assert_eq!(line_rays(&[5.0, 10.0, 0.0], &[0.0, -1.0, 0.0], &pts, &at, &[3], 100.0).len(), 4);
    }

    /// a mast's fence follows its size while it stands as it was put, and not once a corner was moved
    #[test]
    fn refit() {
        let mut own = mast_ring(3.0);
        assert_eq!(mast_refit(&own, 0.0, 0.0, 0.0, 3.0, 4.0), mast_ring(4.0));
        own[2] += 0.5;
        assert!(mast_refit(&own, 0.0, 0.0, 0.0, 3.0, 4.0).is_empty());
    }
}
