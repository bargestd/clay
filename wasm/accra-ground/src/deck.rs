//! Road decks that meet, resolved against each other (src/gen/deck.ts resolveDecks, Rust since 20 Dec 2026, bit for bit:
//! tools/terrain/portcheck.mjs; the reasons for each rule are there). Here because both who build decks have this
//! module: the road chunks (compiled into accra-gen) and the interchange planner (src/roads/interchange.ts).
use wasm_bindgen::prelude::*;

/// steepest a deck may climb
const MAX_GRADE: f64 = 0.08;
const DZ: f64 = 0.9;

/// JavaScript's Math.hypot (V8's: over the larger of the two)
#[inline]
fn hyp(a: f64, b: f64) -> f64 {
    let (a, b) = (a.abs(), b.abs());
    let m = if b > a { b } else { a };
    if m == 0.0 { return 0.0; }
    let (p, q) = (a / m, b / m);
    (p * p + q * q).sqrt() * m
}

struct Deck {
    k: f64,
    w: f64,
    hw: f64,
    x: Vec<f64>,
    y: Vec<f64>,
    z: Vec<f64>,
    nx: Vec<f64>,
    ny: Vec<f64>,
    low: Vec<f32>,
    hide: Vec<f64>,
    bar: [Vec<f64>; 2],
    edge: [Vec<f64>; 2],
    cap: [bool; 2],
    bb: [f64; 4],
}

impl Deck {
    /// raise low points next to high ones so the deck never climbs faster than MAX_GRADE (forward and backward, twice)
    fn relax(&mut self) {
        let n = self.x.len();
        let up = |z: &mut [f64], i: usize, j: usize, ds: f64| { let m = z[j] - MAX_GRADE * ds; if m > z[i] { z[i] = m; } };
        for _ in 0..2 {
            for i in 1..n { let ds = hyp(self.x[i] - self.x[i - 1], self.y[i] - self.y[i - 1]); up(&mut self.z, i, i - 1, ds); }
            for i in (0..n - 1).rev() { let ds = hyp(self.x[i + 1] - self.x[i], self.y[i + 1] - self.y[i]); up(&mut self.z, i, i + 1, ds); }
        }
    }
    /// nearest point of the centreline: distance and height there (infinitely far past the square-cut ends)
    fn near(&self, px: f64, py: f64) -> (f64, f64) {
        let (mut best, mut rough, mut bz, mut past) = (f64::INFINITY, f64::INFINITY, 0.0, false);
        let last = self.x.len() - 2;
        for i in 0..=last {
            let (ax, ay) = (self.x[i], self.y[i]);
            let (dx, dy) = (self.x[i + 1] - ax, self.y[i + 1] - ay);
            let l2 = dx * dx + dy * dy;
            let l2 = if l2 == 0.0 { 1e-9 } else { l2 };
            let t0 = ((px - ax) * dx + (py - ay) * dy) / l2;
            let t = t0.min(1.0).max(0.0);
            let (qx, qy) = (ax + dx * t - px, ay + dy * t - py);
            // (farther by more than rounding can hide: not worked out)
            let d2 = qx * qx + qy * qy;
            if d2 > rough { continue; }
            let d = hyp(qx, qy);
            if d < best {
                best = d;
                rough = d2 * (1.0 + 1e-9);
                bz = self.z[i] + (self.z[i + 1] - self.z[i]) * t;
                past = (i == 0 && t0 < -0.02) || (i == last && t0 > 1.02);
            }
        }
        (if past { f64::INFINITY } else { best }, bz)
    }
}

/// counter-clockwise convex hull (Andrew's monotone chain)
fn hull(p: &[f64], out: &mut Vec<f64>) {
    let n = p.len() / 2;
    let mut idx: Vec<usize> = (0..n).collect();
    crate::small::sort(&mut idx, |&a, &b| p[2 * a] < p[2 * b] || (p[2 * a] == p[2 * b] && p[2 * a + 1] < p[2 * b + 1]));
    let cross = |o: usize, a: usize, b: usize| (p[2 * a] - p[2 * o]) * (p[2 * b + 1] - p[2 * o + 1]) - (p[2 * a + 1] - p[2 * o + 1]) * (p[2 * b] - p[2 * o]);
    let half = |it: &mut dyn Iterator<Item = usize>| {
        let mut h: Vec<usize> = Vec::new();
        for k in it {
            while h.len() >= 2 && cross(h[h.len() - 2], h[h.len() - 1], k) <= 1e-9 { h.pop(); }
            h.push(k);
        }
        h.pop();
        h
    };
    for k in half(&mut idx.iter().copied()) { out.extend_from_slice(&[p[2 * k], p[2 * k + 1]]); }
    for k in half(&mut idx.iter().rev().copied()) { out.extend_from_slice(&[p[2 * k], p[2 * k + 1]]); }
}

/// Decks in (each: points, number, width, half width, its box, then x, y, z, normal x and y, how sunk, barrier left and
/// right, edge line left and right a point); out, each: whether its start and end keep their caps, then z, how sunk,
/// hidden, the barriers and the edge lines a point; then the wedges to fill where ends meet: deck, height, how many
/// numbers, the ring
#[wasm_bindgen]
pub fn decks_resolve(a: &[f64], count: usize) -> Vec<f64> {
    let mut ds: Vec<Deck> = Vec::with_capacity(count);
    let mut k = 0;
    for _ in 0..count {
        let h = &a[k..k + 8];
        let n = h[0] as usize;
        let col = |c: usize| a[k + 8 + c * n..k + 8 + (c + 1) * n].to_vec();
        ds.push(Deck {
            k: h[1], w: h[2], hw: h[3], bb: [h[4], h[5], h[6], h[7]], x: col(0), y: col(1), z: col(2), nx: col(3), ny: col(4),
            low: a[k + 8 + 5 * n..k + 8 + 6 * n].iter().map(|v| *v as f32).collect(), hide: vec![0.0; n], bar: [col(6), col(7)], edge: [col(8), col(9)], cap: [true; 2],
        });
        k += 8 + 10 * n;
    }
    // ends that meet take the higher height, then the decks are evened out again; the wedges between them are filled
    let mut touched: Vec<bool> = vec![false; count];
    struct Joint { x: f64, y: f64, ends: Vec<(usize, usize)> }
    let mut joints: Vec<Joint> = Vec::new();
    for i in 0..count { for j in 0..count {
        if i == j { continue; }
        for ia in [0, ds[i].x.len() - 1] { for ib in [0, ds[j].x.len() - 1] {
            let (ax, ay, az, bx, by, bz) = (ds[i].x[ia], ds[i].y[ia], ds[i].z[ia], ds[j].x[ib], ds[j].y[ib], ds[j].z[ib]);
            if hyp(ax - bx, ay - by) > 0.6 || (az - bz).abs() > 4.0 { continue; }
            let m = if bz > az { bz } else { az };
            if az < m { ds[i].z[ia] = m; touched[i] = true; }
            if bz < m { ds[j].z[ib] = m; touched[j] = true; }
            ds[i].cap[if ia == 0 { 0 } else { 1 }] = false;
            let q = joints.iter().position(|q| hyp(q.x - ax, q.y - ay) < 0.9).unwrap_or_else(|| { joints.push(Joint { x: ax, y: ay, ends: Vec::new() }); joints.len() - 1 });
            for e in [(i, ia), (j, ib)] { if !joints[q].ends.contains(&e) { joints[q].ends.push(e); } }
        } }
    } }
    for (d, t) in ds.iter_mut().zip(&touched) { if *t { d.relax(); } }
    let mut fills: Vec<f64> = Vec::new();
    for j in &joints {
        let (mut pts, mut z) = (Vec::new(), f64::NEG_INFINITY);
        for &(d, i) in &j.ends {
            let d = &ds[d];
            pts.extend_from_slice(&[d.x[i] + d.nx[i] * d.hw, d.y[i] + d.ny[i] * d.hw, d.x[i] - d.nx[i] * d.hw, d.y[i] - d.ny[i] * d.hw]);
            if d.z[i] > z { z = d.z[i]; }
        }
        let mut ring = Vec::new();
        hull(&pts, &mut ring);
        if ring.len() >= 6 { fills.extend_from_slice(&[j.ends[0].0 as f64, z, ring.len() as f64]); fills.extend_from_slice(&ring); }
    }
    for i in 0..count { for j in 0..count {
        if i == j { continue; }
        let mut b = std::mem::replace(&mut ds[j], Deck { k: 0.0, w: 0.0, hw: 0.0, x: vec![], y: vec![], z: vec![], nx: vec![], ny: vec![], low: vec![], hide: vec![], bar: [vec![], vec![]], edge: [vec![], vec![]], cap: [true; 2], bb: [0.0; 4] });
        let a = &ds[i];
        if !(a.bb[0] > b.bb[2] || b.bb[0] > a.bb[2] || a.bb[1] > b.bb[3] || b.bb[1] > a.bb[3]) { meet(a, &mut b); }
        ds[j] = b;
    } }
    let mut out = Vec::new();
    for d in &ds {
        out.extend(d.cap.iter().map(|c| if *c { 1.0 } else { 0.0 }));
        out.extend_from_slice(&d.z);
        out.extend(d.low.iter().map(|v| *v as f64));
        for v in [&d.hide, &d.bar[0], &d.bar[1], &d.edge[0], &d.edge[1]] { out.extend_from_slice(v); }
    }
    out.extend_from_slice(&fills);
    out
}

/// what deck `a` does to `b` where they lie over each other
fn meet(a: &Deck, b: &mut Deck) {
    let wins = a.w > b.w + 0.25 || ((a.w - b.w).abs() <= 0.25 && a.k < b.k);
    let n = b.x.len();
    // (nothing below reaches a point of b farther than this outside a's box, which is a metre past its edge)
    let m = b.hw + 1.0;
    let far = |x: f64, y: f64| x < a.bb[0] - m || x > a.bb[2] + m || y < a.bb[1] - m || y > a.bb[3] + m;
    let on: Vec<(f64, f64)> = (0..n).map(|j| if far(b.x[j], b.y[j]) { (f64::INFINITY, f64::INFINITY) } else { a.near(b.x[j], b.y[j]) }).collect();
    if wins {
        let mut inside = vec![false; n];
        for j in 0..n {
            let (d, za) = on[j];
            if (za - b.z[j]).abs() > DZ { continue; }
            if d + b.hw < a.hw + 0.3 { inside[j] = true; }
            if d - b.hw < a.hw + 0.3 && 0.03 > b.low[j] as f64 { b.low[j] = 0.03; }
        }
        for j in 0..n - 1 { if inside[j] && inside[j + 1] { b.hide[j] = 1.0; } }
    }
    for (c, j) in [0, n - 1].into_iter().enumerate() {
        let (d, za) = on[j];
        if d < a.hw + 0.5 && (za - b.z[j]).abs() < 2.5 { b.cap[c] = false; }
    }
    // b's barriers standing on a's surface go (whichever deck wins)
    for j in 0..n - 1 {
        let (mx, my, mz) = ((b.x[j] + b.x[j + 1]) / 2.0, (b.y[j] + b.y[j + 1]) / 2.0, (b.z[j] + b.z[j + 1]) / 2.0);
        if far(mx, my) { continue; }
        let (nx, ny, o) = ((b.nx[j] + b.nx[j + 1]) / 2.0, (b.ny[j] + b.ny[j + 1]) / 2.0, b.hw + 0.25);
        for (s, side) in [1.0, -1.0].into_iter().enumerate() {
            if b.bar[s][j] == 0.0 { continue; }
            let (d, za) = a.near(mx + nx * o * side, my + ny * o * side);
            if d < a.hw - 0.05 && (za - mz).abs() < DZ { b.bar[s][j] = 0.0; }
        }
    }
    // b's edge lines lying on a's surface (not where the two meet end to end)
    let la = a.x.len() - 1;
    for j in 0..n {
        let (dc, zc) = on[j];
        if (zc - b.z[j]).abs() > DZ { continue; }
        let (d0, d1) = (hyp(b.x[j] - a.x[0], b.y[j] - a.y[0]), hyp(b.x[j] - a.x[la], b.y[j] - a.y[la]));
        if (if d1 < d0 { d1 } else { d0 }) < a.hw + 1.0 { continue; }
        for (s, side) in [1.0, -1.0].into_iter().enumerate() {
            let o = (b.hw - 0.35) * side;
            let da = a.near(b.x[j] + b.nx[j] * o, b.y[j] + b.ny[j] * o).0;
            let f = &mut b.edge[s][j];
            if wins { if da < a.hw - 0.6 || (da < dc && da < a.hw + 0.5) { *f = 2.0; } } else if da < a.hw + 0.5 && 1.0 > *f { *f = 1.0; }
        }
    }
}
