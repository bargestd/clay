//! Lines and outlines cut to a block (src/gen/clip.ts says why; Rust since 20 Dec 2026, bit for bit): what the editor drew
//! is one record however many blocks it crosses, and every block builds its own part of it.
use super::poly::Rings;
use crate::walls::hyp;

/// a piece of a line inside a box: its points, how far along the whole line it starts, and whether its first and last
/// points are the line's own ends (not a cut at the box's edge: a kerb or a drain is capped only there)
pub struct Piece { pub pts: Vec<f64>, pub along0: f64, pub start: bool, pub end: bool }
impl Piece {
    /// which of its ends are the line's own: 1 the first, 2 the last
    pub fn caps(&self) -> u32 { self.start as u32 | (self.end as u32) << 1 }
}

fn within(p: &[f64], r: &[f64; 4]) -> bool { !p.chunks_exact(2).any(|q| q[0] < r[0] || q[0] > r[2] || q[1] < r[1] || q[1] > r[3]) }

/// a line's parts: the first and last node of each run between its gaps (clip.ts runsOf)
pub fn runs(n: usize, gaps: &[u32]) -> Vec<(usize, usize)> {
    let (mut out, mut from) = (Vec::new(), 0);
    if n == 0 { return out; }
    for &k in gaps {
        let k = k as usize;
        if k < from || k + 1 >= n { continue; }
        out.push((from, k));
        from = k + 1;
    }
    out.push((from, n - 1));
    out
}

/// the parts of a line inside a box (Liang-Barsky on each segment, joined while they run on); with `gaps`, each part of the
/// line on its own (its ends are the line's own; how far along it is counts the gaps)
pub fn line(p: &[f64], r: &[f64; 4], gaps: &[u32]) -> Vec<Piece> {
    let mut out = Vec::new();
    if p.len() < 4 { return out; }
    if gaps.is_empty() { one(p, r, 0.0, &mut out); return out; }
    let (mut along, mut at) = (0.0, 0);
    for (a, b) in runs(p.len() / 2, gaps) {
        while at < a { along += hyp(p[2 * at + 2] - p[2 * at], p[2 * at + 3] - p[2 * at + 1]); at += 1; }
        if b > a { one(&p[2 * a..2 * b + 2], r, along, &mut out); }
    }
    out
}
fn one(p: &[f64], r: &[f64; 4], along0: f64, out: &mut Vec<Piece>) {
    if within(p, r) { out.push(Piece { pts: p.to_vec(), along0, start: true, end: true }); return; }
    let last = p.len() / 2 - 2;
    let (mut cur, mut along): (Option<Piece>, f64) = (None, 0.0);
    for s in 0..=last {
        let (ax, ay, bx, by) = (p[2 * s], p[2 * s + 1], p[2 * s + 2], p[2 * s + 3]);
        let (dx, dy) = (bx - ax, by - ay);
        let len = hyp(dx, dy);
        let (mut t0, mut t1) = (0.0, 1.0);
        let keep = [(-dx, ax - r[0]), (dx, r[2] - ax), (-dy, ay - r[1]), (dy, r[3] - ay)].iter().all(|&(p, q)| {
            if p.abs() < 1e-12 { return q >= 0.0; }
            let t = q / p;
            if p < 0.0 { if t > t1 { return false; } if t > t0 { t0 = t; } } else { if t < t0 { return false; } if t < t1 { t1 = t; } }
            true
        }) && t1 - t0 > 1e-9;
        if !keep { out.extend(cur.take()); along += len; continue; }
        if cur.is_none() || t0 > 1e-9 {
            out.extend(cur.take());
            cur = Some(Piece { pts: vec![ax + dx * t0, ay + dy * t0], along0: along + len * t0 + along0, start: s == 0 && t0 <= 1e-9, end: false });
        }
        let c = cur.as_mut().unwrap();
        c.pts.extend_from_slice(&[ax + dx * t1, ay + dy * t1]);
        if t1 < 1.0 - 1e-9 { out.extend(cur.take()); } else if s == last { c.end = true; out.extend(cur.take()); }
        along += len;
    }
}

/// a ring cut to a box (Sutherland-Hodgman: the box is convex, so one pass an edge); empty when nothing of it is inside
fn ring(p: &[f64], r: &[f64; 4]) -> Vec<f64> {
    let mut q = p.to_vec();
    let inside = |k: usize, x: f64, y: f64| match k { 0 => x - r[0], 1 => r[2] - x, 2 => y - r[1], _ => r[3] - y };
    for (k, at) in [r[0], r[2], r[1], r[3]].into_iter().enumerate() {
        let n = q.len() / 2;
        let mut out = Vec::with_capacity(q.len() + 8);
        for i in 0..n {
            let j = (i + 1) % n;
            let (ax, ay, bx, by) = (q[2 * i], q[2 * i + 1], q[2 * j], q[2 * j + 1]);
            let (da, db) = (inside(k, ax, ay), inside(k, bx, by));
            if da >= 0.0 { out.extend_from_slice(&[ax, ay]); }
            if (da >= 0.0) != (db >= 0.0) {
                let t = da / (da - db);
                out.extend_from_slice(&if k < 2 { [at, ay + (by - ay) * t] } else { [ax + (bx - ax) * t, at] });
            }
        }
        q = out;
    }
    if q.len() < 6 { q.clear(); }
    q
}
/// an outline (the outer ring, then its holes) cut to a box, as rings are staged (none when its outer ring has nothing
/// inside); how many
pub fn rings(a: Rings, r: &[f64; 4], out: &mut Vec<f64>) -> usize {
    let whole = a.len.is_empty() || within(a.first(), r);
    let mut v: Vec<Vec<f64>> = Vec::with_capacity(a.len.len());
    for (i, g) in a.each().enumerate() {
        let q = if whole { g.to_vec() } else { ring(g, r) };
        if q.len() >= 6 { v.push(q); } else if i == 0 && !whole { break; }
    }
    out.push(v.len() as f64);
    out.extend(v.iter().map(|q| q.len() as f64));
    for q in &v { out.extend_from_slice(q); }
    v.len()
}
