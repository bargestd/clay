//! The surfaces of a road chunk laid on the ground (src/gen/roads.ts drapePolygon and what it used, Rust since 20 Dec
//! 2026, bit for bit): cut where the editor drew over them, split over the terrain (accra-ground drape.rs), broken at
//! dropped kerbs and where a look ends, given the road coordinates of the centre line each piece belongs to, and paved
//! along their edges. The reasons for each shape are in roads.ts, beside the calls.
use super::drops::Drops;
use super::line::{hash32, rand01, square};
use super::mesh::Batch;
use super::poly::{area, box_of, clip, split, Side, cross_t, grow, hi, in_rings, lo, Area, Areas, Convex, Rings, NO_BOX};
use crate::roadlook::RoadLooks;
use crate::walls::{hyp, jround};
use accra_ground::drape::{On, Pieces, Scratch, LEVELS};
use std::f64::consts::PI;

pub const ROAD_Y: f64 = 0.0;
/// roadKinds.ts L: the layers named here
const TACTILE: u8 = 14;
pub const PAVERS: u8 = 5;
pub const WHITE: [u8; 3] = [255; 3];

// ------------------------------------------------------------------------------------------------ the editor's cuts
/// the surfaces drawn in the editor that cut the city's away, as convex parts (with a grid to find them by) and as areas
#[derive(Default)]
pub struct Cutter {
    part: Pieces,
    bb: Vec<[f64; 4]>,
    /// each part's edges as lines (normal to the left, where it lies), and where each part's end
    line: Vec<[f64; 3]>,
    ends: Vec<u32>,
    pub areas: Areas,
    grid: Grid,
    hit: Vec<u32>,
    seen: Vec<u32>,
    tick: u32,
    cur: Pieces,
    next: Pieces,
    rest: Vec<f64>,
    half: Vec<f64>,
    at: Vec<f64>,
    ts: Vec<f64>,
    near: Vec<u32>,
}

/// boxes by the cells they meet: what lies past the grid's edge is in its outermost cells, for what is put in and what
/// is asked alike
#[derive(Default)]
pub struct Grid { x0: f64, y0: f64, inv: f64, n: usize, start: Vec<u32>, list: Vec<u32> }
impl Grid {
    /// `n` x `n` cells over a square from (x0, y0) of `size` m
    pub fn new(x0: f64, y0: f64, size: f64, n: usize, boxes: &[[f64; 4]]) -> Grid {
        let mut g = Grid { x0, y0, inv: n as f64 / size, n, start: vec![0; n * n + 1], list: Vec::new() };
        for b in boxes { let (i0, i1, j0, j1) = g.span(b); for j in j0..=j1 { for i in i0..=i1 { g.start[j * n + i + 1] += 1; } } }
        for k in 0..n * n { g.start[k + 1] += g.start[k]; }
        let mut at = g.start.clone();
        g.list = vec![0; g.start[n * n] as usize];
        for (k, b) in boxes.iter().enumerate() {
            let (i0, i1, j0, j1) = g.span(b);
            for j in j0..=j1 { for i in i0..=i1 { let c = j * n + i; g.list[at[c] as usize] = k as u32; at[c] += 1; } }
        }
        g
    }
    #[inline]
    fn c(&self, v: f64) -> usize { ((v * self.inv) as usize).min(self.n - 1) }
    pub fn span(&self, b: &[f64; 4]) -> (usize, usize, usize, usize) { (self.c(b[0] - self.x0), self.c(b[2] - self.x0), self.c(b[1] - self.y0), self.c(b[3] - self.y0)) }
    #[inline]
    pub fn cell(&self, i: usize, j: usize) -> &[u32] { let k = j * self.n + i; &self.list[self.start[k] as usize..self.start[k + 1] as usize] }
    #[inline]
    pub fn at(&self, x: f64, y: f64) -> &[u32] { self.cell(self.c(x - self.x0), self.c(y - self.y0)) }
}

impl Cutter {
    /// `n` areas as they are staged (rings each), those near the box b
    pub fn new(a: &[f64], n: usize, b: [f64; 4], cv: &mut Convex) -> Cutter {
        let mut s = Cutter::default();
        let mut k = 0;
        for _ in 0..n {
            let r = Rings::read(a, &mut k);
            if r.len.is_empty() { continue; }
            let bb = box_of(r.v);
            if bb[0] > b[2] || bb[2] < b[0] || bb[1] > b[3] || bb[3] < b[1] { continue; }
            s.areas.a.push(Area::new(0.0, r, bb));
            cv.cut(r, &mut s.part);
        }
        for k in 0..s.part.end.len() {
            let q = s.part.get(k);
            s.bb.push(box_of(q));
            let n = q.len() / 2;
            for e in 0..n {
                let f = (e + 1) % n;
                let (ax, ay, bx, by) = (q[2 * e], q[2 * e + 1], q[2 * f], q[2 * f + 1]);
                let (lx, ly) = (-(by - ay), bx - ax);
                if lx * lx + ly * ly >= 1e-12 { s.line.push([lx, ly, lx * ax + ly * ay]); }
            }
            s.ends.push(s.line.len() as u32);
        }
        s.grid = Grid::new(b[0], b[1], hi(b[2] - b[0], b[3] - b[1]), 64, &s.bb);
        s.seen = vec![0; s.bb.len()];
        s
    }
    pub fn empty(&self) -> bool { self.bb.is_empty() }

    /// a convex piece less every part it meets (the piece itself when none), added to `out`
    pub fn subtract(&mut self, p: &[f64], out: &mut Pieces) {
        let b = box_of(p);
        // (the parts whose box meets the piece's, in their order)
        self.tick += 1;
        self.hit.clear();
        let (i0, i1, j0, j1) = self.grid.span(&b);
        for j in j0..=j1 { for i in i0..=i1 { for &k in self.grid.cell(i, j) {
            let q = &self.bb[k as usize];
            if self.seen[k as usize] == self.tick || q[0] >= b[2] || q[2] <= b[0] || q[1] >= b[3] || q[3] <= b[1] { continue; }
            self.seen[k as usize] = self.tick;
            self.hit.push(k);
        } } }
        if self.hit.is_empty() { out.push(p); return; }
        accra_ground::small::sort(&mut self.hit, |a, b| a < b);
        let Cutter { line, ends, hit, cur, next, rest, half, at, .. } = self;
        cur.clear();
        cur.push(p);
        for &k in hit.iter() {
            let lines = &line[if k > 0 { ends[k as usize - 1] as usize } else { 0 }..ends[k as usize] as usize];
            next.clear();
            for c in 0..cur.end.len() {
                // (Q counter-clockwise: inside each edge is its left; what is right of an edge is outside Q)
                rest.clear();
                rest.extend_from_slice(cur.get(c));
                for &[lx, ly, c] in lines {
                    if rest.len() < 6 { break; }
                    let s = next.v.len();
                    half.clear();
                    match split(rest, lx, ly, c, at, &mut next.v, half) {
                        Side::Over => continue,
                        Side::Under => next.v.extend_from_slice(rest),
                        Side::Both => {}
                    }
                    if next.v.len() - s >= 6 && area(&next.v[s..]).abs() > 1e-4 { next.close(); } else { next.v.truncate(s); }
                    std::mem::swap(rest, half);
                }
            }
            std::mem::swap(cur, next);
            if cur.end.is_empty() { break; }
        }
        for c in 0..cur.end.len() { out.push(cur.get(c)); }
    }

    /// parts (t0, t1) of the segment p0-p1 outside every area, into `out`
    pub fn outside(&mut self, x0: f64, y0: f64, x1: f64, y1: f64, out: &mut Vec<f64>) {
        out.clear();
        let (bx0, bx1, by0, by1) = (lo(x0, x1), hi(x0, x1), lo(y0, y1), hi(y0, y1));
        let (areas, near, ts) = (&self.areas.a, &mut self.near, &mut self.ts);
        near.clear();
        for (k, a) in areas.iter().enumerate() { if !(a.bb[0] > bx1 || a.bb[2] < bx0 || a.bb[1] > by1 || a.bb[3] < by0) { near.push(k as u32); } }
        if near.is_empty() { out.extend_from_slice(&[0.0, 1.0]); return; }
        ts.clear();
        ts.extend_from_slice(&[0.0, 1.0]);
        for &k in near.iter() { cross_t(x0, y0, x1, y1, &areas[k as usize], ts); }
        accra_ground::small::sort_f64(ts);
        for i in 0..ts.len() - 1 {
            let (ta, tb) = (ts[i], ts[i + 1]);
            if tb - ta < 1e-6 { continue; }
            let tm = (ta + tb) / 2.0;
            let (mx, my) = (x0 + (x1 - x0) * tm, y0 + (y1 - y0) * tm);
            if near.iter().any(|&k| { let a = &areas[k as usize]; !a.out_of_box(mx, my) && a.holds(mx, my) }) { continue; }
            if out.last() == Some(&ta) { *out.last_mut().unwrap() = tb; } else { out.extend_from_slice(&[ta, tb]); }
        }
    }
}

impl Areas {
    /// the parts of an edge (x0, y0, x1, y1) that neither lie in one of the areas nor have one beside them (`by`: that much to the side); nothing when no area is near, all of it is free then
    pub fn free_beside(&self, e: [f64; 4], by: [f64; 2]) -> Option<Vec<[f64; 2]>> {
        let m = by[0].abs() + by[1].abs();
        let bb = [lo(e[0], e[2]) - m, lo(e[1], e[3]) - m, hi(e[0], e[2]) + m, hi(e[1], e[3]) + m];
        let near: Vec<&Area> = self.a.iter().filter(|a| a.bb[0] <= bb[2] && a.bb[2] >= bb[0] && a.bb[1] <= bb[3] && a.bb[3] >= bb[1]).collect();
        if near.is_empty() { return None; }
        let (mut ts, mut out) = (vec![0.0, 1.0], Vec::<[f64; 2]>::new());
        for a in &near { for k in [0.0, 1.0] { cross_t(e[0] + by[0] * k, e[1] + by[1] * k, e[2] + by[0] * k, e[3] + by[1] * k, a, &mut ts); } }
        accra_ground::small::sort_f64(&mut ts);
        for w in ts.windows(2) {
            if w[1] - w[0] < 1e-6 { continue; }
            let f = (w[0] + w[1]) / 2.0;
            let (x, y) = (e[0] + (e[2] - e[0]) * f, e[1] + (e[3] - e[1]) * f);
            let on = |x: f64, y: f64| near.iter().any(|a| !a.out_of_box(x, y) && a.holds(x, y));
            if on(x, y) || on(x + by[0], y + by[1]) { continue; }
            match out.last_mut() { Some(l) if l[1] == w[0] => l[1] = w[1], _ => out.push([w[0], w[1]]) }
        }
        Some(out)
    }
    /// the parts of a line in none of the areas, each with the metres to its start
    pub fn free_line(&self, p: &[f64]) -> Vec<(Vec<f64>, f64)> {
        let (mut out, mut cur, mut along) = (Vec::new(), None::<(Vec<f64>, f64)>, 0.0);
        for s in p.windows(4).step_by(2) {
            let (dx, dy) = (s[2] - s[0], s[3] - s[1]);
            let l = hyp(dx, dy);
            let free = self.free_beside([s[0], s[1], s[2], s[3]], [0.0; 2]);
            let free = free.as_deref().unwrap_or(&[[0.0, 1.0]]);
            if free.is_empty() { out.extend(cur.take()); }
            for &[a, b] in free {
                if a > 1e-9 { out.extend(cur.take()); }
                cur.get_or_insert_with(|| (vec![s[0] + dx * a, s[1] + dy * a], along + l * a)).0.extend_from_slice(&[s[0] + dx * b, s[1] + dy * b]);
                if b < 1.0 - 1e-9 { out.extend(cur.take()); }
            }
            along += l;
        }
        out.extend(cur);
        out
    }
}

// ------------------------------------------------------------------------------------------------ wear axes
struct Seg { ax: f64, ay: f64, dx: f64, dy: f64, l2: f64, l: f64, cum: f64 }
/// a paved carriageway's centre line (roads.ts Axis)
struct Axis { seg: Vec<Seg>, runs: Vec<[f64; 4]>, hw: f64, col: [u8; 3], rank: f64, dust: f64, cuts: Vec<f64> }
/// the nearest point of an axis: metres along the way, signed offset, distance, segment
struct Near { s: f64, t: f64, d: f64, i: usize }
/// a run of an axis's stretches has one box
const RUN: usize = 8;
impl Axis {
    /// the box round every RUN stretches (the ends as they run on, `at`)
    fn index(&mut self) {
        let n = self.seg.len();
        self.runs = self.seg.chunks(RUN).enumerate().map(|(r, c)| {
            let mut b = super::poly::NO_BOX;
            let mut add = |x: f64, y: f64| b = [lo(b[0], x), lo(b[1], y), hi(b[2], x), hi(b[3], y)];
            for (k, g) in c.iter().enumerate() {
                let i = r * RUN + k;
                let (u0, u1) = if g.l2 < 1e-9 { (0.0, 1.0) } else { (if i == 0 { -30.0 / g.l } else { 0.0 }, if i + 1 == n { 1.0 + 30.0 / g.l } else { 1.0 }) };
                for u in [u0, u1] { add(g.ax + g.dx * u, g.ay + g.dy * u); }
            }
            b
        }).collect();
    }
    /// the place on stretch `i` nearest to a point: how far along it (0 to 1), and the square of the distance
    #[inline]
    fn on(&self, i: usize, px: f64, py: f64, open: bool) -> (f64, f64) {
        let g = &self.seg[i];
        let u = ((px - g.ax) * g.dx + (py - g.ay) * g.dy) / g.l2;
        let top = if open && i + 1 == self.seg.len() { 1.0 + 30.0 / g.l } else { 1.0 };
        let least = if open && i == 0 { -30.0 / g.l } else { 0.0 };
        let u = hi(least, lo(top, u));
        let (qx, qy) = (g.ax + g.dx * u, g.ay + g.dy * u);
        (u, (px - qx) * (px - qx) + (py - qy) * (py - qy))
    }
    /// with `open` the end segments run on up to 30 m past the line's ends. `hint`: a stretch likely near (the one found
    /// for the point before): what lies farther than it is passed over by the runs' boxes; the answer is the same
    /// whatever it is, the first of the nearest
    fn at(&self, px: f64, py: f64, open: bool, hint: usize) -> Near {
        let n = self.seg.len();
        let (mut best, mut won) = (f64::INFINITY, None);
        let cap = if hint < n && self.seg[hint].l2 >= 1e-9 { self.on(hint, px, py, open).1 * (1.0 + 1e-9) + 1e-6 } else { f64::INFINITY };
        for (r, b) in self.runs.iter().enumerate() {
            let (dx, dy) = (hi(0.0, hi(b[0] - px, px - b[2])), hi(0.0, hi(b[1] - py, py - b[3])));
            if dx * dx + dy * dy > lo(cap, best * (1.0 + 1e-9) + 1e-6) { continue; }
            for i in r * RUN..n.min(r * RUN + RUN) {
                if self.seg[i].l2 < 1e-9 { continue; }
                let (u, d2) = self.on(i, px, py, open);
                if d2 < best { best = d2; won = Some((i, u)); }
            }
        }
        let Some((i, u)) = won else { return Near { s: 0.0, t: 0.0, d: best.sqrt(), i: 0 } };
        let g = &self.seg[i];
        Near { s: g.cum + u * g.l, t: best.sqrt() * if g.dx * (py - g.ay) - g.dy * (px - g.ax) >= 0.0 { 1.0 } else { -1.0 }, d: best.sqrt(), i }
    }
}
const CELL: f64 = 24.0;
/// a piece up to this far outside a road's nominal width still takes its coordinates (junction fillets, bell mouths)
const OVER: f64 = 4.0;
const NONE: u32 = u32::MAX;
/// no stretch known to be near
const NO: usize = usize::MAX;

/// the chunk's axes on a coarse grid, to find the road a piece of carriageway belongs to
#[derive(Default)]
pub struct Axes { a: Vec<Axis>, x0: f64, y0: f64, i0: i64, j0: i64, w: i64, h: i64, cells: Vec<Vec<u32>> }
impl Axes {
    /// staged, each: points, half width, colour (3), rank, dust, how many cuts; x, y, metres along a point; x, y, way a cut
    pub fn new(a: &[f64], count: usize, x0: f64, y0: f64) -> Axes {
        let mut s = Axes { x0, y0, ..Default::default() };
        let mut k = 0;
        for _ in 0..count {
            let h = &a[k..k + 8];
            let (n, cuts) = (h[0] as usize, h[7] as usize);
            let p = &a[k + 8..k + 8 + 3 * n];
            k += 8 + 3 * n + 4 * cuts;
            let seg = (0..n.saturating_sub(1)).map(|i| {
                let (ax, ay) = (p[3 * i], p[3 * i + 1]);
                let (dx, dy) = (p[3 * i + 3] - ax, p[3 * i + 4] - ay);
                let l2 = dx * dx + dy * dy;
                Seg { ax, ay, dx, dy, l2, l: l2.sqrt(), cum: p[3 * i + 2] }
            }).collect();
            s.a.push(Axis { seg, runs: Vec::new(), hw: h[1], col: [h[2] as i64 as u8, h[3] as i64 as u8, h[4] as i64 as u8], rank: h[5], dust: h[6], cuts: a[k - 4 * cuts..k].to_vec() });
            s.a.last_mut().unwrap().index();
        }
        // (the cells each stretch meets, a hand's width past its road)
        let span = |a: &Axis, g: &Seg| {
            let pad = a.hw + OVER + 1.0;
            // (the segment's far end is the next point itself, not the sum: the same number, p + (q - p) need not be)
            let (bx, by) = (g.ax + g.dx, g.ay + g.dy);
            let c = |v: f64, o: f64| ((v - o) / CELL).floor() as i64;
            (c(lo(g.ax, bx) - pad - 1e-6, x0), c(hi(g.ax, bx) + pad + 1e-6, x0), c(lo(g.ay, by) - pad - 1e-6, y0), c(hi(g.ay, by) + pad + 1e-6, y0))
        };
        let (mut i0, mut i1, mut j0, mut j1) = (i64::MAX, i64::MIN, i64::MAX, i64::MIN);
        for a in &s.a { for g in &a.seg { let c = span(a, g); i0 = i0.min(c.0); i1 = i1.max(c.1); j0 = j0.min(c.2); j1 = j1.max(c.3); } }
        if i0 > i1 { return s; }
        (s.i0, s.j0, s.w, s.h) = (i0, j0, i1 - i0 + 1, j1 - j0 + 1);
        s.cells = vec![Vec::new(); (s.w * s.h) as usize];
        for (ai, a) in s.a.iter().enumerate() { for g in &a.seg {
            let c = span(a, g);
            for i in c.0..=c.1 { for j in c.2..=c.3 {
                let l = &mut s.cells[((j - j0) * s.w + i - i0) as usize];
                if l.last() != Some(&(ai as u32)) { l.push(ai as u32); }
            } }
        } }
        s
    }
    /// the axis of a piece with this centroid (roads.ts AxisIndex.pick)
    fn pick(&self, cx: f64, cy: f64, skip: u32) -> u32 {
        let (i, j) = (((cx - self.x0) / CELL).floor() as i64 - self.i0, ((cy - self.y0) / CELL).floor() as i64 - self.j0);
        if i < 0 || j < 0 || i >= self.w || j >= self.h { return NONE; }
        let (mut best, mut key0) = (NONE, f64::NEG_INFINITY);
        for &ai in &self.cells[(j * self.w + i) as usize] {
            if ai == skip { continue; }
            let a = &self.a[ai as usize];
            let d = a.at(cx, cy, false, NO).d;
            let over = d - a.hw;
            if over > OVER { continue; }
            let key = if over <= 0.3 { 1000.0 + a.rank * 10.0 - d / a.hw } else { -over };
            if key > key0 { key0 = key; best = ai; }
        }
        best
    }
    /// a piece as pieces that each belong to one road (roads.ts AxisIndex.split)
    fn split(&self, p: &[f64], out: &mut Pieces, of: &mut Vec<u32>, depth: u32, skip: u32) {
        let n = (p.len() / 2) as f64;
        let (mut cx, mut cy) = (0.0, 0.0);
        for q in p.chunks_exact(2) { cx += q[0]; cy += q[1]; }
        cx /= n;
        cy /= n;
        let mut ai = self.pick(cx, cy, skip);
        if ai == NONE && skip != NONE { let s = &self.a[skip as usize]; if s.at(cx, cy, false, NO).d - s.hw <= OVER { ai = skip; } }
        if ai == NONE || depth >= 4 { out.push(p); of.push(ai); return; }
        let a = &self.a[ai as usize];
        let g = &a.seg[a.at(cx, cy, false, NO).i];
        let l = hyp(g.dx, g.dy);
        let l = if l == 0.0 { 1.0 } else { l };
        let (nx, ny) = (-g.dy / l, g.dx / l);
        let c0 = nx * g.ax + ny * g.ay;
        for k in a.cuts.chunks_exact(4) {
            let (x, y, tx, ty) = (k[0], k[1], k[2], k[3]);
            let at0 = tx * x + ty * y;
            if hyp(cx - x, cy - y) > a.hw + 24.0 { continue; }
            let (mut l, mut h) = (f64::INFINITY, f64::NEG_INFINITY);
            for q in p.chunks_exact(2) { let d = tx * q[0] + ty * q[1] - at0; l = lo(l, d); h = hi(h, d); }
            if l > -0.02 || h < 0.02 { continue; }
            for (tx, ty, at0) in [(tx, ty, at0), (-tx, -ty, -at0)] {
                let mut q = Vec::with_capacity(p.len() + 4);
                clip(p, tx, ty, at0, &mut q);
                if q.len() >= 6 { self.split(&q, out, of, depth + 1, skip); }
            }
            return;
        }
        let (mut l, mut h) = (f64::INFINITY, f64::NEG_INFINITY);
        for q in p.chunks_exact(2) { let t = nx * q[0] + ny * q[1] - c0; if t < l { l = t; } if t > h { h = t; } }
        const EDGE: f64 = 0.4;
        if (l >= -a.hw - EDGE && h <= a.hw + EDGE) || l >= a.hw - EDGE || h <= -a.hw + EDGE { out.push(p); of.push(ai); return; }
        let mut inside = p.to_vec();
        for sgn in [1.0, -1.0] {
            if (if sgn > 0.0 { h } else { -l }) <= a.hw + EDGE { continue; }
            let (mut far, mut near) = (Vec::with_capacity(inside.len() + 4), Vec::with_capacity(inside.len() + 4));
            match split(&inside, nx * sgn, ny * sgn, c0 * sgn + a.hw, &mut Vec::with_capacity(inside.len() / 2), &mut near, &mut far) {
                Side::Under => continue,
                Side::Over => std::mem::swap(&mut far, &mut inside),
                Side::Both => inside = near,
            }
            if far.len() >= 6 { self.split(&far, out, of, depth + 1, ai); }
        }
        if inside.len() >= 6 { out.push(&inside); of.push(ai); }
    }
}

// ------------------------------------------------------------------------------------------------ the surfaces' real edges
/// how far (m) the shader looks for a surface's edge: beyond it a vertex is "in the open"
pub const EDGE_CAP: f64 = 6.0;
/// the real edges of the carriageways (roads.ts EdgeIndex): how far the nearest is, at most EDGE_CAP
#[derive(Default)]
pub struct Edges { seg: Vec<[f64; 4]>, grid: Option<Grid> }
impl Edges {
    pub fn add(&mut self, x0: f64, y0: f64, x1: f64, y1: f64) { self.seg.push([x0, y0, x1, y1]); self.grid = None; }
    pub fn index(&mut self, b: [f64; 4]) {
        let boxes: Vec<[f64; 4]> = self.seg.iter().map(|s| [lo(s[0], s[2]) - EDGE_CAP - 1e-6, lo(s[1], s[3]) - EDGE_CAP - 1e-6, hi(s[0], s[2]) + EDGE_CAP + 1e-6, hi(s[1], s[3]) + EDGE_CAP + 1e-6]).collect();
        let size = hi(b[2] - b[0], b[3] - b[1]);
        self.grid = Some(Grid::new(b[0], b[1], size, ((size / 4.0).ceil() as usize).clamp(1, 128), &boxes));
    }
    pub fn dist(&self, x: f64, y: f64) -> f64 {
        let Some(g) = &self.grid else { return EDGE_CAP };
        let mut best = EDGE_CAP * EDGE_CAP;
        for &id in g.at(x, y) {
            let [ax, ay, bx, by] = self.seg[id as usize];
            let (dx, dy) = (bx - ax, by - ay);
            let l2 = dx * dx + dy * dy;
            let l2 = if l2 == 0.0 { 1e-9 } else { l2 };
            let t = hi(0.0, lo(1.0, ((x - ax) * dx + (y - ay) * dy) / l2));
            let (qx, qy) = (ax + dx * t - x, ay + dy * t - y);
            let d2 = qx * qx + qy * qy;
            if d2 < best { best = d2; }
        }
        best.sqrt()
    }
}

// ------------------------------------------------------------------------------------------------ block paving
/// roads.ts paverParams: how the pavers layer's vertex colour carries the pattern
pub fn paver(angle: f64, pattern: f64, scheme: f64, tone: f64) -> [u8; 3] {
    let mut a = angle % PI;
    if a < 0.0 { a += PI; }
    let (p, s) = (pattern as i32, scheme as i32);
    [(jround((a / PI) * 255.0) as i64 % 256) as u8, ((p & 3) * 64 + (s & 15) * 4 + ((p >> 2) & 3)) as u8, hi(0.0, lo(255.0, jround(tone * 255.0))) as u8]
}
/// pattern, scheme and tone of a stretch of paving: chosen per polygon from its place, so a street keeps one look. Accra's
/// sidewalks: 200 x 100 mm pavers in a 90-degree herringbone (0), faded terracotta or grey, interlocking zig-zag uni pavers
/// (1), plain stretcher bond (2), a herringbone at 45 degrees (3), often in two colours: 0 grey, 1 faded terracotta, 2 grey
/// with red bands, 3 grey with charcoal, 4 red and grey squares, 5 grey with ochre
pub fn paver_style(c: [f64; 2]) -> [f64; 3] {
    let h = hash32(square(c[0], c[1], 380.0));
    let (r, s) = (rand01(h, 3), rand01(h, 5));
    [if r < 0.36 { 0.0 } else if r < 0.6 { 3.0 } else if r < 0.86 { 1.0 } else { 2.0 },
        if s < 0.3 { 0.0 } else if s < 0.52 { 1.0 } else if s < 0.66 { 2.0 } else if s < 0.8 { 3.0 } else if s < 0.9 { 4.0 } else { 5.0 },
        0.4 + 0.35 * rand01(h, 7)]
}
/// the middle of a ring's points
pub fn centre(r: &[f64]) -> [f64; 2] {
    let (mut x, mut y) = (0.0, 0.0);
    for q in r.chunks_exact(2) { x += q[0]; y += q[1]; }
    let n = (r.len() / 2) as f64;
    [x / n, y / n]
}
/// a ring's main axis (second moments of its points), for squares and pedestrian areas
pub fn main_axis(r: &[f64]) -> f64 {
    let [mx, my] = centre(r);
    let (mut sxx, mut syy, mut sxy) = (0.0, 0.0, 0.0);
    for q in r.chunks_exact(2) { let (dx, dy) = (q[0] - mx, q[1] - my); sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    0.5 * (2.0 * sxy).atan2(sxx - syy)
}
/// laying direction at a point: the direction of the nearest long boundary edge
pub fn boundary_angle(rings: Rings, x: f64, y: f64) -> f64 {
    let (mut best, mut any) = (f64::INFINITY, f64::INFINITY);
    let (mut at, mut at_any) = ((0.0, 1.0), (0.0, 1.0));
    for r in rings.each() {
        let n = r.len() / 2;
        for e in 0..n {
            let f = if e + 1 == n { 0 } else { e + 1 };
            let (x0, y0) = (r[2 * e], r[2 * e + 1]);
            let (dx, dy) = (r[2 * f] - x0, r[2 * f + 1] - y0);
            let l2 = dx * dx + dy * dy;
            if l2 < 1e-6 { continue; }
            let t = hi(0.0, lo(1.0, ((x - x0) * dx + (y - y0) * dy) / l2));
            let d = hyp(x0 + dx * t - x, y0 + dy * t - y);
            if d < any { any = d; at_any = (dy, dx); }
            if l2 >= 2.25 && d < best { best = d; at = (dy, dx); }
        }
    }
    let (y, x) = if best < f64::INFINITY { at } else { at_any };
    y.atan2(x)
}

/// how a surface's pieces are coloured: all alike, paved along the surface's edges, or in the looks set on the roads
pub enum Paint<'a> {
    Plain,
    Paved { pattern: f64, scheme: f64, tone: f64 },
    /// the looks, what is asked of them, a row (layer or -1, pattern, scheme, tone or NaN) for each answer, and the
    /// surface's own: its design, and its one direction (NaN: along its edges)
    Looks { looks: &'a RoadLooks, mode: u8, rows: &'a [f64], own: [f64; 3], whole: f64 },
}

/// the surface being laid
pub struct Surface<'a> { pub layer: u8, pub lift: f64, pub col: [u8; 3], pub paint: Paint<'a>, pub cut: bool, pub drop: bool, pub axes: bool }

#[derive(Default)]
pub struct Layer {
    pub cv: Convex,
    poly: Pieces,
    cutp: Pieces,
    pieces: Pieces,
    other: Pieces,
    of: Vec<u32>,
    scratch: Scratch,
    ids: Vec<u32>,
    weld: Weld,
}

/// the surface's welded vertices, by their place in centimetres
#[derive(Default)]
struct Weld { slot: Vec<(i32, i32, u32)>, n: usize }
impl Weld {
    fn clear(&mut self) { self.slot.clear(); self.slot.resize(256, (0, 0, NONE)); self.n = 0; }
    fn slot_of(s: &[(i32, i32, u32)], k: (i32, i32)) -> usize {
        let m = s.len() - 1;
        let h = (k.0 as u32 as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15) ^ (k.1 as u32 as u64).wrapping_mul(0xc2b2_ae3d_27d4_eb4f);
        let mut i = (h >> 32) as usize & m;
        while s[i].2 != NONE && (s[i].0, s[i].1) != k { i = (i + 1) & m; }
        i
    }
    fn get(&mut self, x: f64, y: f64, make: impl FnOnce() -> u32) -> u32 {
        let k = (jround(x * 100.0) as i32, jround(y * 100.0) as i32);
        let i = Weld::slot_of(&self.slot, k);
        if self.slot[i].2 != NONE { return self.slot[i].2; }
        let v = make();
        self.slot[i] = (k.0, k.1, v);
        self.n += 1;
        if self.n * 2 > self.slot.len() {
            let mut b = vec![(0, 0, NONE); self.slot.len() * 2];
            for e in &self.slot { if e.2 != NONE { let j = Weld::slot_of(&b, (e.0, e.1)); b[j] = *e; } }
            self.slot = b;
        }
        v
    }
}

/// what the surfaces of a chunk are laid by
#[derive(Default)]
pub struct Chunk { pub b: [f64; 4], pub cut: Option<Cutter>, pub drop: Option<Drops>, pub ends: Vec<f64>, pub axes: Axes, pub edges: Edges }

/// the height a vertex of a surface `lift` m over the ground takes: lowered at a dropped kerb when raised
#[inline]
pub fn lift_at(on: &On, drop: Option<&Drops>, x: f64, y: f64, lift: f64) -> f64 {
    let h = on.h(x, y) + lift;
    match drop { Some(d) => h - d.pave(x, y) * (lift - ROAD_Y - 0.01), None => h }
}

impl Layer {
    /// roads.ts drapePolygon
    pub fn lay(&mut self, on: &On, rings: Rings, f: &Surface, c: &mut Chunk, m: &mut Batch) {
        let Layer { cv, poly, cutp, pieces, other, of, scratch, ids, weld } = self;
        poly.clear();
        cv.cut(rings, poly);
        if let (true, Some(cut)) = (f.cut, c.cut.as_mut()) {
            cutp.clear();
            for k in 0..poly.end.len() { cut.subtract(poly.get(k), cutp); }
            std::mem::swap(poly, cutp);
        }
        pieces.clear();
        for k in 0..poly.end.len() { on.drape(poly.get(k), LEVELS - 1, if f.axes { 2 } else { LEVELS }, pieces, scratch); }
        // a raised surface at a dropped kerb: broken on its ramps' lines, so each piece is planar where it slopes
        let mut drop = if f.drop && f.lift > ROAD_Y + 0.02 { c.drop.as_mut() } else { None };
        if let Some(d) = drop.as_deref_mut() {
            other.clear();
            for k in 0..pieces.end.len() { d.split(pieces.get(k), other); }
            std::mem::swap(pieces, other);
        }
        let drop = drop.as_deref();
        let per_piece = !matches!(f.paint, Paint::Plain);
        // (a look set in the editor stops square across its road at its ends)
        if per_piece {
            for e in c.ends.chunks_exact(5) {
                other.clear();
                cut_at_end(pieces, e, other);
                std::mem::swap(pieces, other);
            }
        }
        of.clear();
        if f.axes {
            other.clear();
            for k in 0..pieces.end.len() { c.axes.split(pieces.get(k), other, of, 0, NONE); }
            std::mem::swap(pieces, other);
        } else { of.resize(pieces.end.len(), NONE); }
        weld.clear();
        for k in 0..pieces.end.len() {
            let p = pieces.get(k);
            let n = p.len() / 2;
            ids.clear();
            let (mut cx, mut cy) = (0.0, 0.0);
            if per_piece || drop.is_some() {
                for q in p.chunks_exact(2) { cx += q[0]; cy += q[1]; }
                cx /= n as f64;
                cy /= n as f64;
            }
            // (blister paving on a dropped kerb's lowered part: its own vertices, in its layer and colour)
            if let Some(col) = drop.and_then(|d| d.tactile(cx, cy)) {
                for q in p.chunks_exact(2) { ids.push(m.v(q[0], q[1], lift_at(on, drop, q[0], q[1], f.lift), TACTILE, col)); }
            } else if per_piece || of[k] != NONE {
                let ax = (of[k] != NONE).then(|| &c.axes.a[of[k] as usize]);
                let (col, layer) = match (ax, &f.paint) {
                    (Some(a), _) => (a.col, f.layer),
                    (None, Paint::Plain) => (f.col, f.layer),
                    (None, Paint::Paved { pattern, scheme, tone }) => (paver(boundary_angle(rings, cx, cy), *pattern, *scheme, *tone), f.layer),
                    (None, Paint::Looks { looks, mode, rows, own, whole }) => {
                        let o = looks.code_at(cx, cy, *mode);
                        let r = if o >= 0 { &rows[4 * o as usize..4 * o as usize + 4] } else { &[-1.0, f64::NAN, f64::NAN, f64::NAN][..] };
                        let layer = if r[0] >= 0.0 { r[0] as u8 } else { f.layer };
                        let or = |v: f64, own: f64| if v.is_nan() { own } else { v };
                        (if layer != PAVERS { WHITE } else {
                            paver(if whole.is_nan() { boundary_angle(rings, cx, cy) } else { *whole }, or(r[1], own[0]), or(r[2], own[1]), or(r[3], own[2]))
                        }, layer)
                    }
                };
                let (mut lx, mut ly) = (f64::NAN, f64::NAN);
                let mut hint = NO;
                for i in 0..n {
                    let (x, y) = (p[2 * i], p[2 * i + 1]);
                    if (x - lx).abs() < 0.005 && (y - ly).abs() < 0.005 { continue; }
                    if i > 0 && (x - p[0]).abs() < 0.005 && (y - p[1]).abs() < 0.005 { continue; }
                    ids.push(if let Some(a) = ax {
                        // (the fourth: how far the surface's real edge lies inside the road's nominal one here: roads.ts)
                        let q = a.at(x, y, true, hint);
                        hint = q.i;
                        m.vr(x, y, on.h(x, y) + f.lift, f.layer, col, [q.s, q.t, a.hw, a.hw - q.t.abs() - c.edges.dist(x, y) + a.dust])
                    } else { m.v(x, y, lift_at(on, drop, x, y, f.lift), layer, col) });
                    lx = x;
                    ly = y;
                }
            } else {
                for q in p.chunks_exact(2) {
                    let id = weld.get(q[0], q[1], || m.v(q[0], q[1], lift_at(on, drop, q[0], q[1], f.lift), f.layer, f.col));
                    if ids.last() != Some(&id) && ids.first() != Some(&id) { ids.push(id); }
                }
            }
            for i in 1..ids.len().saturating_sub(1) { m.tri(ids[0], ids[i], ids[i + 1]); }
        }
    }
}

impl Layer {
    /// rings' convex pieces laid on the ground as drawn
    pub fn pieces(&mut self, on: &On, rings: Rings) -> &Pieces {
        self.poly.clear();
        self.cv.cut(rings, &mut self.poly);
        self.pieces.clear();
        for k in 0..self.poly.end.len() { on.drape(self.poly.get(k), LEVELS - 1, LEVELS, &mut self.pieces, &mut self.scratch); }
        &self.pieces
    }
}

/// a raised surface's side faces (RoadKernel.faces)
pub fn faces(on: &On, rings: Rings, lift: f64, cut: bool, c: &mut Chunk, out: &mut Vec<f64>) {
    let (mut ts, mut keep) = (Vec::new(), Vec::new());
    let drop = c.drop.as_ref();
    let lifted = if lift > ROAD_Y + 0.02 { drop } else { None };
    let mut face = |x0: f64, y0: f64, x1: f64, y1: f64, left: bool, out: &mut Vec<f64>| {
        ts.clear();
        on.line(x0, y0, x1, y1, &mut ts);
        if let Some(d) = drop { d.breaks(x0, y0, x1, y1, &mut ts); accra_ground::small::sort_f64(&mut ts); }
        out.extend_from_slice(&[ts.len() as f64 + 2.0, if left { 1.0 } else { 0.0 }]);
        for f in std::iter::once(0.0).chain(ts.iter().copied()).chain(std::iter::once(1.0)) {
            let (x, y) = (x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
            out.extend_from_slice(&[x, y, on.h(x, y), lift_at(on, lifted, x, y, lift)]);
        }
    };
    for (ri, r) in rings.each().enumerate() {
        let left = (ri == 0) == (area(r) > 0.0);
        let n = r.len() / 2;
        for e in 0..n {
            let f = (e + 1) % n;
            let (x0, y0, x1, y1) = (r[2 * e], r[2 * e + 1], r[2 * f], r[2 * f + 1]);
            if hyp(x1 - x0, y1 - y0) < 0.05 || super::on_border(&c.b, x0, y0, x1, y1) { continue; }
            match (cut, c.cut.as_mut()) {
                (true, Some(q)) => {
                    q.outside(x0, y0, x1, y1, &mut keep);
                    for k in keep.chunks_exact(2) { face(x0 + (x1 - x0) * k[0], y0 + (y1 - y0) * k[0], x0 + (x1 - x0) * k[1], y0 + (y1 - y0) * k[1], left, out); }
                }
                _ => face(x0, y0, x1, y1, left, out),
            }
        }
    }
    // (a drawn surface cutting through it: its edges inside the surface, faced away from it)
    let (true, Some(q)) = (cut, c.cut.as_ref()) else { return };
    let bb = box_of(rings.v);
    let me = Area::new(0.0, rings, bb);
    for a in &q.areas.a {
        if a.bb[0] > bb[2] || a.bb[2] < bb[0] || a.bb[1] > bb[3] || a.bb[3] < bb[1] { continue; }
        for (ri, r) in a.rings().each().enumerate() {
            // the cut's inside is on its edge's left for its outer ring (counter-clockwise), right for its holes: the raised
            // surface is on the other side
            let left = (ri == 0) == (area(r) > 0.0);
            let n = r.len() / 2;
            for e in 0..n {
                let f = (e + 1) % n;
                let (x0, y0, x1, y1) = (r[2 * e], r[2 * e + 1], r[2 * f], r[2 * f + 1]);
                keep.clear();
                keep.extend_from_slice(&[0.0, 1.0]);
                cross_t(x0, y0, x1, y1, &me, &mut keep);
                accra_ground::small::sort_f64(&mut keep);
                for i in 0..keep.len() - 1 {
                    let (ta, tb) = (keep[i], keep[i + 1]);
                    let tm = (ta + tb) / 2.0;
                    let (mx, my) = (x0 + (x1 - x0) * tm, y0 + (y1 - y0) * tm);
                    if tb - ta < 1e-4 || me.out_of_box(mx, my) || !me.holds(mx, my) { continue; }
                    face(x0 + (x1 - x0) * ta, y0 + (y1 - y0) * ta, x0 + (x1 - x0) * tb, y0 + (y1 - y0) * tb, !left, out);
                }
            }
        }
    }
}

/// convex pieces cut on the plane square across a road where a look set on it ends, within its reach
fn cut_at_end(pieces: &Pieces, e: &[f64], out: &mut Pieces) {
    let (x, y, tx, ty, r) = (e[0], e[1], e[2], e[3], e[4]);
    let at = tx * x + ty * y;
    for k in 0..pieces.end.len() {
        let p = pieces.get(k);
        let b = grow(NO_BOX, p);
        let (mut l, mut h) = (f64::INFINITY, f64::NEG_INFINITY);
        for q in p.chunks_exact(2) { let d = tx * q[0] + ty * q[1] - at; l = lo(l, d); h = hi(h, d); }
        if l > -0.02 || h < 0.02 || b[0] > x + r || b[2] < x - r || b[1] > y + r || b[3] < y - r { out.push(p); continue; }
        for (tx, ty, at) in [(tx, ty, at), (-tx, -ty, -at)] {
            let s = out.v.len();
            clip(p, tx, ty, at, &mut out.v);
            if out.v.len() - s >= 6 { out.close(); } else { out.v.truncate(s); }
        }
    }
}

/// whether a point is in any of a list of areas staged as rings
pub fn in_any(x: f64, y: f64, a: &[f64], n: usize) -> bool {
    let mut k = 0;
    (0..n).any(|_| in_rings(x, y, Rings::read(a, &mut k)))
}

#[cfg(test)]
mod drawn_over {
    use super::*;
    /// one surface, 10 m by 10 m, drawn over the middle of a road
    fn one() -> Areas { let v = [0.0, 0.0, 10.0, 0.0, 10.0, 10.0, 0.0, 10.0]; Areas { a: vec![Area::new(0.0, Rings { len: &[8.0], v: &v }, [0.0, 0.0, 10.0, 10.0])] } }
    #[test]
    fn soil_and_ruts_stop_at_it() {
        let a = one();
        assert!(a.free_beside([20.0, 0.0, 30.0, 0.0], [0.0, 0.4]).is_none());
        let f = a.free_beside([-10.0, 5.0, 20.0, 5.0], [0.0, 0.4]).unwrap();
        assert!(f.len() == 2 && (f[0][1] - 1.0 / 3.0).abs() < 1e-9 && (f[1][0] - 2.0 / 3.0).abs() < 1e-9);
        // (beside it: 0.2 m off its edge, spilling towards it, and away from it)
        assert_eq!(a.free_beside([1.0, -0.2, 9.0, -0.2], [0.0, 0.4]), Some(vec![]));
        assert_eq!(a.free_beside([1.0, -0.2, 9.0, -0.2], [0.0, -0.4]), Some(vec![[0.0, 1.0]]));
        let l = a.free_line(&[-10.0, 5.0, -5.0, 5.0, 5.0, 5.0, 20.0, 5.0]);
        assert_eq!(l.len(), 2);
        assert!((l[0].0[4]).abs() < 1e-9 && l[0].1 == 0.0 && (l[1].0[0] - 10.0).abs() < 1e-9 && (l[1].1 - 20.0).abs() < 1e-9);
    }
}
