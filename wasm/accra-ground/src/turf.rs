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
/// Each ring's box (local m: west, south, east, north), four numbers a ring; a ring of fewer than three points an empty
/// one (west past east), near nothing. Rings as in `ring_cells`.
#[wasm_bindgen]
pub fn ring_boxes(pts: &[f64], start: &[u32]) -> Vec<f32> {
    let mut out = Vec::with_capacity((start.len().max(1) - 1) * 4);
    for k in 0..start.len().saturating_sub(1) {
        let (a, b) = (start[k] as usize, start[k + 1] as usize);
        let mut bx = [f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY];
        if b >= a + 3 {
            for p in pts[a * 2..b * 2].chunks_exact(2) {
                let (x, y) = (p[0] as f32, p[1] as f32);
                bx = [bx[0].min(x), bx[1].min(y), bx[2].max(x), bx[3].max(y)];
            }
        }
        out.extend_from_slice(&bx);
    }
    out
}

/// Mown blades a m² (grass.ts's and the shader's mownDensity, the same): n at 30 mm, cov layers, h their height, r across
/// the ground from an eye agl (m) over it, px metres a pixel covers at a metre (at least `px_least`, 1080p's)
fn mown_density(n: f64, cov: f64, h: f64, r: f64, agl: f64, px: f64, px_least: f64) -> f64 {
    let d = r.hypot(agl).max(0.05);
    let (sn, c, p) = (agl / d, r / d, px.max(px_least));
    let near = ((d - 0.8) / 2.2).max(0.0).min(1.0);
    let w = (1.5 * d * p).max(0.0038);
    let t = (((h * (c + 0.35 * sn)) / (d * p) - 3.0) / 3.0).max(0.0).min(1.0);
    (n * (0.03 / h).min(1.25)).min((cov * (2.2 - 1.2 * near * near * (3.0 - 2.0 * near))) / (w * h * (c / sn.max(0.03) + 0.5))) * t * t * (3.0 - 2.0 * t)
}

/// The more of `mown_density` at heights lo and hi, from one eye and distance: what depends on the eye and the distance
/// (the distance itself by a root, not `hypot`, the layers near the eye, a blade's width) taken once for both, and no
/// division but two (21 Dec 2026). Equal to the two calls to 1 in 10^12 (test below).
#[inline]
fn mown_pair(n: f64, cov: f64, lo: f64, hi: f64, r: f64, agl: f64, px: f64, px_least: f64) -> f64 {
    let d = (r * r + agl * agl).sqrt().max(0.05);
    let id = 1.0 / d;
    let (sn, c, p) = (agl * id, r * id, px.max(px_least));
    let near = ((d - 0.8) * (1.0 / 2.2)).clamp(0.0, 1.0);
    let w = (1.5 * d * p).max(0.0038);
    let idp = id / p;
    // (the cover over a blade's width and lean, for a blade 1 m tall: over h below)
    let base = (cov * (2.2 - 1.2 * near * near * (3.0 - 2.0 * near))) / (w * (c / sn.max(0.03) + 0.5));
    let lean = c + 0.35 * sn;
    let one = |h: f64| {
        let ih = 1.0 / h;
        let t = ((h * lean * idp - 3.0) * (1.0 / 3.0)).clamp(0.0, 1.0);
        (n * (0.03 * ih).min(1.25)).min(base * ih) * t * t * (3.0 - 2.0 * t)
    };
    one(lo).max(one(hi))
}

/// The mown rings' blades a m² for the plan (src/render/grass.ts plan), into `out`, one a ring: the rings from 0 to D0,
/// then doubling, out to `reach`; each the most any height of the eye (0.1 m to 60 m, x1.25) needs at its near edge
/// for blades lo to hi tall, at 1080p's metres a pixel. The number of rings. One call a plan, not one a ring.
#[wasm_bindgen]
pub fn mown_rings(n: f64, cov: f64, lo: f64, hi: f64, reach: f64, d0: f64, px: f64, out: &mut [f64]) -> u32 {
    let (mut a, mut z, mut k) = (0.0f64, d0, 0usize);
    while a < reach && k < out.len() {
        let mut most = 0.0f64;
        let mut e = 0.1f64;
        while e < 60.0 { most = most.max(mown_pair(n, cov, lo, hi, a, e, px, px)); e *= 1.25; }
        out[k] = most;
        k += 1;
        a = z;
        z *= 2.0;
    }
    k as u32
}

/// Each ring band's share of its blades this frame (src/render/grass.ts update), into `out`. `bands`: four numbers a
/// band (its near edge (m), its kind (0 grass, 1 mown, 2 new growth), its ring's blades a m², its ring's half size (m));
/// `g`: the eye's height over the ground, metres a pixel at a metre, the bound near (blades a m², cover over a blade's
/// size, height), the mown blades' lowest and highest, Quality.grassMown, MIN_PX, FAR_GROW, 1080p's metres a pixel
#[wasm_bindgen]
pub fn grass_shares(bands: &[f64], g: &[f64], out: &mut [f64]) {
    let (agl, px, bd, bc, bh, lo, hi, mn, min_px, far_grow, px_least) = (g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7], g[8], g[9], g[10]);
    let cov = mn / 13000.0;
    for (b, o) in bands.chunks_exact(4).zip(out.iter_mut()) {
        let (from, kind, dens, half) = (b[0], b[1], b[2], b[3]);
        let need = if kind == 1.0 {
            let (far, e) = (half * std::f64::consts::SQRT_2, agl.max(0.05));
            let mut most: f64 = 0.0;
            for k in 0..=8 {
                let d = from + (far - from) * (k as f64 / 8.0).powi(2);
                most = most.max(mown_pair(mn, cov, lo, hi, d, e, px, px_least));
            }
            if most < 2.0 { 0.0 } else { most * 1.05 }
        } else if kind == 2.0 {
            dens
        } else {
            let d = from.hypot(agl).max(0.5);
            let grow = far_grow.min(((min_px * d * px) / (0.25 * bh)).max(1.0));
            bd.min((bc * (agl / d).max(0.03).min(1.0)) / (d * px * grow))
        };
        *o = (need / dens).min(1.0);
    }
}

/// Outlines as triangles on the ground for the slots' draws (src/render/grass.ts trisOf): `ring_tris`'s, laid out as
/// drawn: each corner's place (x, 0, -y; three.js), then each corner's value, then the box over them (west, -north as
/// three's z, east, -south). Rings as in `ring_cells`.
#[wasm_bindgen]
pub fn ring_tris_ground(pts: &[f64], start: &[u32], val: &[f32]) -> Vec<f32> {
    let t = ring_tris(pts, start, val);
    let n = t.len() / 3;
    let mut out = vec![0f32; n * 4 + 4];
    let (mut x0, mut z0, mut x1, mut z1) = (f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY);
    for (k, c) in t.chunks_exact(3).enumerate() {
        let (x, z) = (c[0], -c[1]);
        out[k * 3] = x;
        out[k * 3 + 2] = z;
        out[n * 3 + k] = c[2];
        x0 = x0.min(x); x1 = x1.max(x); z0 = z0.min(z); z1 = z1.max(z);
    }
    out[n * 4..].copy_from_slice(&[x0, z0, x1, z1]);
    out
}

/// The least of the number in column `at` over the rows `rows` of `table` (`row_w` floats a row): the share before
/// Mission grass any patch has (src/render/grass.ts fillTable). 1 with no rows.
#[wasm_bindgen]
pub fn rows_least(table: &[f32], row_w: u32, rows: &[u32], at: u32) -> f32 {
    rows.iter().map(|&s| table[s as usize * row_w as usize + at as usize]).fold(1.0, f32::min)
}

/// The most of each of `n` numbers from column `at` on, over the rows `rows` of `table` (`row_w` floats a row): the
/// plants a m² any patch asks of each kind (src/render/grass.ts fillTable).
#[wasm_bindgen]
pub fn rows_most(table: &[f32], row_w: u32, rows: &[u32], at: u32, n: u32) -> Vec<f32> {
    let (w, at, n) = (row_w as usize, at as usize, n as usize);
    let mut most = vec![0f32; n];
    for &s in rows {
        let row = &table[s as usize * w + at..s as usize * w + at + n];
        for (m, &v) in most.iter_mut().zip(row) { if v > *m { *m = v; } }
    }
    most
}

/// The most the grass's rows ask (GrassBlades.fillTable): blades a m², new growth a m², the shortest and the tallest
/// height of those that grow any, over the rows `rows` of the patches' table (`row_w` floats a row: density, height, -,
/// new growth first) whose box (four numbers each, in `rows`' order) comes within `r` m of (x, y) (local m). A row whose
/// box is infinite counts anywhere (All grass, the roads' grass). Four numbers; no heights: 0 and 0.
#[wasm_bindgen]
pub fn turf_bound(table: &[f32], row_w: u32, rows: &[u32], boxes: &[f32], x: f32, y: f32, r: f32) -> Vec<f32> {
    let (mut dens, mut young, mut lo, mut hi) = (0.0f32, 0.0f32, f32::INFINITY, 0.0f32);
    for (k, b) in rows.iter().zip(boxes.chunks_exact(4)) {
        // (the distance to the box, by each axis; an infinite box is at 0, an empty one never near)
        let dx = (b[0] - x).max(x - b[2]).max(0.0);
        let dy = (b[1] - y).max(y - b[3]).max(0.0);
        if !(b[0] <= b[2]) || dx * dx + dy * dy > r * r { continue; }
        let o = *k as usize * row_w as usize;
        let d = table[o];
        dens = dens.max(d);
        young = young.max(table[o + 3]);
        if d > 0.0 { lo = lo.min(table[o + 1]); hi = hi.max(table[o + 1]); }
    }
    if !(hi > 0.0) { lo = 0.0; hi = 0.0; }
    vec![dens, young, lo, hi]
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
    fn mown_pair_is_the_two() {
        let mut worst = 0.0f64;
        for &(lo, hi) in &[(0.02, 0.03), (0.03, 0.06), (0.05, 0.05)] {
            for ri in 0..200 { for ei in 0..60 {
                let (r, agl) = (ri as f64 * 0.37, 0.05 * 1.13f64.powi(ei));
                let (a, b) = (mown_density(1.2, 1.2 / 13000.0, lo, r, agl, 0.00111, 0.00111).max(mown_density(1.2, 1.2 / 13000.0, hi, r, agl, 0.00111, 0.00111)),
                    mown_pair(1.2, 1.2 / 13000.0, lo, hi, r, agl, 0.00111, 0.00111));
                if a > 0.0 { worst = worst.max((a - b).abs() / a); } else { assert!(b.abs() < 1e-12); }
            } }
        }
        assert!(worst < 1e-11, "{worst}");
    }
    #[test]
    fn shares_by_kind() {
        // a grass band 2 m out, a new-growth band, a mown band; the eye 1.7 m up
        let bands = [2.0, 0.0, 1000.0, 4.0, 0.0, 2.0, 160.0, 5.0, 4.0, 1.0, 9000.0, 8.0];
        let g = [1.7, 0.00111, 1200.0, 5.3, 1.0, 0.02, 0.06, 1.2, 4.0, 5.0, 0.00111];
        let mut out = [0.0; 3];
        grass_shares(&bands, &g, &mut out);
        assert!(out[0] > 0.0 && out[0] <= 1.0);
        assert_eq!(out[1], 1.0);
        assert!((0.0..=1.0).contains(&out[2]));
        let t = ring_tris_ground(&[0., 0., 2., 0., 2., 3.], &[0, 3], &[7.0]);
        assert_eq!(t.len(), 3 * 4 + 4);
        assert_eq!(&t[9..12], &[7.0, 7.0, 7.0]);
        assert_eq!(&t[12..], &[0.0, -3.0, 2.0, 0.0]);
    }
    #[test]
    fn most_over_rows() {
        let t = [1., 5., 2., 0., 9., 1., 0., 4., 3., 7., 8., 6.];
        assert_eq!(rows_most(&t, 4, &[0, 2], 1, 3), vec![7., 8., 6.]);
        assert_eq!(rows_most(&t, 4, &[1], 0, 2), vec![9., 1.]);
        assert_eq!(rows_least(&t, 4, &[0, 1, 2], 2), 0.0);
        assert_eq!(rows_least(&t, 4, &[], 2), 1.0);
    }
    #[test]
    fn bound_over_the_rows_near() {
        // rows: 0 everywhere (1000 a m², 1.2 m), 1 a short patch far off (1200, 0.2 m), 2 hidden near (0 a m²)
        let mut t = vec![0f32; 12];
        t[..4].copy_from_slice(&[1000., 1.2, 0., 160.]);
        t[4..8].copy_from_slice(&[1200., 0.2, 0., 900.]);
        t[8..].copy_from_slice(&[0., 0.05, 0., 0.]);
        let inf = f32::INFINITY;
        let boxes = [-inf, -inf, inf, inf, 2000., 0., 2100., 100., -10., -10., 10., 10.];
        assert_eq!(turf_bound(&t, 4, &[0, 1, 2], &boxes, 0., 0., 500.), [1000., 160., 1.2, 1.2]);
        assert_eq!(turf_bound(&t, 4, &[0, 1, 2], &boxes, 1700., 50., 500.), [1200., 900., 0.2, 1.2]);
        assert_eq!(turf_bound(&t, 4, &[0, 1, 2], &boxes, 0., 0., inf), [1200., 900., 0.2, 1.2]);
        assert_eq!(ring_boxes(&[0., 0., 3., 1., 1., 4., 9., 9.], &[0, 3, 4]), [0., 0., 3., 4., inf, inf, -inf, -inf]);
    }
    #[test]
    fn triangles_cover_the_ring() {
        let l = [0., 0., 30., 0., 30., 10., 10., 10., 10., 30., 0., 30.];
        let t = ring_tris(&l, &[0, 6], &[3.0]);
        let a: f64 = t.chunks_exact(9).map(|t| area([t[0] as f64, t[1] as f64], [t[3] as f64, t[4] as f64], [t[6] as f64, t[7] as f64]) / 2.0).sum();
        assert_eq!(a, 500.0);
    }
}
