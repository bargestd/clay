//! What is laid on the ground as drawn, split until it lies on it: `src/gen/roads.ts` drapePieces (a convex piece of a
//! surface) and splitLine (a line), and `src/gen/terrainSampler.ts` levelChunk (the ground laid flat under a chunk's
//! roads), in Rust, bit for bit (tools/terrain/portcheck.mjs, 19 Dec 2026). Each asks the ground's height at every place an
//! edge crosses the mesh: in TypeScript 30,000 lookups a road chunk. The reasons for the shapes are in those files.
use crate::terrain::{Bed, Terrain, BED_N, MESH_STEP};

/// the terrain's levels a surface is split on (roads.ts LEVELS)
pub const LEVELS: i32 = 4;
const EPS: f64 = 1e-7;
const SURF_UNDER: f64 = 0.002;
const SURF_OVER: f64 = 0.005;
const LINE_UNDER: f64 = 0.006;
const LINE_OVER: f64 = 0.012;

/// a terrain level's lines in its grid units (roads.ts Grid)
#[derive(Clone, Copy)]
struct Lines {
    x0: f64,
    y1: f64,
    step: f64,
    inv: f64,
}

impl Lines {
    fn new(t: &Terrain, level: i32) -> Lines {
        let step = MESH_STEP * (2f64).powi(level);
        Lines { x0: t.detail.x0, y1: t.detail.y1, step, inv: 1.0 / step }
    }
    #[inline(always)]
    fn f(&self, fam: u32, x: f64, y: f64) -> f64 {
        let u = (x - self.x0) * self.inv;
        let v = (self.y1 - y) * self.inv;
        match fam { 0 => u, 1 => v, _ => u + v }
    }
}

/// convex polygons end to end: x, y pairs, and where each ends
#[derive(Default)]
pub struct Pieces {
    pub v: Vec<f64>,
    pub end: Vec<u32>,
}

impl Pieces {
    pub fn clear(&mut self) { self.v.clear(); self.end.clear(); }
    pub fn close(&mut self) { self.end.push(self.v.len() as u32); }
    pub fn push(&mut self, p: &[f64]) { self.v.extend_from_slice(p); self.close(); }
    pub fn get(&self, k: usize) -> &[f64] { &self.v[if k > 0 { self.end[k - 1] as usize } else { 0 }..self.end[k] as usize] }
}

/// the room the splitting works in, kept between calls: a pair of lists a level, and a polygon's two halves
#[derive(Default)]
pub struct Scratch {
    cur: [Pieces; LEVELS as usize + 1],
    next: Pieces,
    rest: Vec<f64>,
    half: Vec<f64>,
    hz: Vec<f64>,
}

/// the ground a chunk's roads are laid on: its bed, whether its block is sculpted (`fine`: level -1 as well, and the
/// road's clearance over it), and whether over a cutting the ground beside it is meant (`high`)
#[derive(Clone, Copy)]
pub struct On<'a> {
    pub t: &'a Terrain,
    pub bed: Option<&'a Bed>,
    pub fine: bool,
    pub high: bool,
}

impl On<'_> {
    #[inline]
    pub fn h(&self, x: f64, y: f64) -> f64 {
        if self.fine { self.t.road(self.bed, x, y, self.high) } else { self.t.drawn(self.bed, x, y, self.high) }
    }
    /// the finest lines there are here
    #[inline]
    fn finest(&self) -> Lines { Lines::new(self.t, if self.fine { -1 } else { 0 }) }
    #[inline]
    fn lines(&self, level: i32) -> Option<Lines> {
        if level >= 0 || (level == -1 && self.fine) { Some(Lines::new(self.t, level)) } else { None }
    }

    #[allow(clippy::too_many_arguments)]
    fn chord_fits(&self, g: &Lines, ax: f64, ay: f64, za: f64, bx: f64, by: f64, zb: f64, under: f64, over: f64) -> bool {
        for fam in 0..3 {
            let (fa, fb) = (g.f(fam, ax, ay), g.f(fam, bx, by));
            if (fb - fa).abs() < 1e-9 { continue; }
            let (lo, hi) = if fa < fb { (fa, fb) } else { (fb, fa) };
            let mut k = lo.floor() + 1.0;
            while k < hi {
                let t = (k - fa) / (fb - fa);
                let d = za + (zb - za) * t - self.h(ax + (bx - ax) * t, ay + (by - ay) * t);
                if d < -under || d > over { return false; }
                k += 1.0;
            }
        }
        true
    }

    fn flat_piece(&self, p: &[f64], hz: &mut Vec<f64>, under: f64, over: f64) -> bool {
        let n = p.len() / 2;
        let g = self.finest();
        hz.clear();
        for i in 0..n { hz.push(self.h(p[2 * i], p[2 * i + 1])); }
        for i in 0..n {
            let j = (i + 1) % n;
            if !self.chord_fits(&g, p[2 * i], p[2 * i + 1], hz[i], p[2 * j], p[2 * j + 1], hz[j], under, over) { return false; }
        }
        for b in 2..n.saturating_sub(1) {
            if !self.chord_fits(&g, p[0], p[1], hz[0], p[2 * b], p[2 * b + 1], hz[b], under, over) { return false; }
        }
        // the mesh's corners inside
        let (mut u0, mut u1, mut v0, mut v1) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY);
        for i in 0..n {
            let (u, v) = (g.f(0, p[2 * i], p[2 * i + 1]), g.f(1, p[2 * i], p[2 * i + 1]));
            if u < u0 { u0 = u; }
            if u > u1 { u1 = u; }
            if v < v0 { v0 = v; }
            if v > v1 { v1 = v; }
        }
        let (ax, ay) = (p[0], p[1]);
        let mut i = u0.ceil();
        while i <= u1 {
            let mut j = v0.ceil();
            while j <= v1 {
                let (x, y) = (g.x0 + i * g.step, g.y1 - j * g.step);
                for b in 1..n.saturating_sub(1) {
                    let (bx, by, dx, dy) = (p[2 * b], p[2 * b + 1], p[2 * b + 2], p[2 * b + 3]);
                    let det = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay);
                    if det.abs() < 1e-12 { continue; }
                    let wb = ((x - ax) * (dy - ay) - (dx - ax) * (y - ay)) / det;
                    let wd = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det;
                    if wb < -1e-9 || wd < -1e-9 || wb + wd > 1.0 + 1e-9 { continue; }
                    let d = hz[0] * (1.0 - wb - wd) + hz[b] * wb + hz[b + 1] * wd - self.h(x, y);
                    if d < -under || d > over { return false; }
                    break;
                }
                j += 1.0;
            }
            i += 1.0;
        }
        true
    }

    /// roads.ts drapePieces: `poly` split level by level until each piece lies on the ground, into `out`
    pub fn drape(&self, poly: &[f64], level: i32, force: i32, out: &mut Pieces, s: &mut Scratch) {
        let Some(g) = self.lines(level) else { out.push(poly); return };
        if level < force && self.flat_piece(poly, &mut s.hz, SURF_UNDER, SURF_OVER) { out.push(poly); return; }
        // (this level's pieces in its own list while the finer levels work in theirs)
        let mut cur = std::mem::take(&mut s.cur[(level + 1) as usize]);
        grid_pieces(&g, poly, &mut cur, s);
        for k in 0..cur.end.len() { self.drape(cur.get(k), level - 1, force, out, s); }
        s.cur[(level + 1) as usize] = cur;
    }

    /// roads.ts splitLine: where the line needs points to stay on the ground, its parameters in (f0, f1) in order
    #[allow(clippy::too_many_arguments)]
    fn split_line(&self, x0: f64, y0: f64, x1: f64, y1: f64, f0: f64, f1: f64, level: i32, out: &mut Vec<f64>) {
        let Some(g) = self.lines(level) else { return };
        let (ax, ay) = (x0 + (x1 - x0) * f0, y0 + (y1 - y0) * f0);
        let (bx, by) = (x0 + (x1 - x0) * f1, y0 + (y1 - y0) * f1);
        if self.chord_fits(&self.finest(), ax, ay, self.h(ax, ay), bx, by, self.h(bx, by), LINE_UNDER, LINE_OVER) { return; }
        let mut ts: Vec<f64> = Vec::new();
        for fam in 0..3 {
            let (a, b) = (g.f(fam, ax, ay), g.f(fam, bx, by));
            if (b - a).abs() < 1e-9 { continue; }
            let (lo, hi) = if a < b { (a, b) } else { (b, a) };
            let (mut k, end) = ((lo + EPS).floor() + 1.0, (hi - EPS).ceil() - 1.0);
            while k <= end {
                let t = (k - a) / (b - a);
                if t > 1e-6 && t < 1.0 - 1e-6 { ts.push(t); }
                k += 1.0;
            }
        }
        crate::small::sort_total(&mut ts);
        let mut fa = f0;
        for k in 0..=ts.len() {
            let fb = if k < ts.len() { f0 + (f1 - f0) * ts[k] } else { f1 };
            self.split_line(x0, y0, x1, y1, fa, fb, level - 1, out);
            if fb < f1 { out.push(fb); }
            fa = fb;
        }
    }

    /// roads.ts lineSteps
    pub fn line(&self, x0: f64, y0: f64, x1: f64, y1: f64, out: &mut Vec<f64>) { self.split_line(x0, y0, x1, y1, 0.0, 1.0, LEVELS - 1, out); }
}

/// roads.ts splitConvex: `p` on the line f(fam) = k, what is under it added to `a`, what is over it left in `b`
fn split_convex(g: &Lines, p: &[f64], fam: u32, k: f64, a: &mut Vec<f64>, b: &mut Vec<f64>) {
    let n = p.len() / 2;
    b.clear();
    if n == 0 { return; }
    let at = |i: usize| { let f = g.f(fam, p[2 * i], p[2 * i + 1]) - k; if f.abs() < EPS { 0.0 } else { f } };
    let f0 = at(0);
    let mut fj = f0;
    for i in 0..n {
        let j = if i + 1 == n { 0 } else { i + 1 };
        let (xi, yi, xj, yj) = (p[2 * i], p[2 * i + 1], p[2 * j], p[2 * j + 1]);
        let fi = fj;
        fj = if j == 0 { f0 } else { at(j) };
        if fi <= 0.0 { a.extend_from_slice(&[xi, yi]); }
        if fi >= 0.0 { b.extend_from_slice(&[xi, yi]); }
        if (fi < 0.0 && fj > 0.0) || (fi > 0.0 && fj < 0.0) {
            // the same numbers whichever neighbour computes this edge, so shared vertices weld
            let swap = xi > xj || (xi == xj && yi > yj);
            let (x0, y0, f0, x1, y1, f1) = if swap { (xj, yj, fj, xi, yi, fi) } else { (xi, yi, fi, xj, yj, fj) };
            let t = f0 / (f0 - f1);
            let (x, y) = (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
            a.extend_from_slice(&[x, y]);
            b.extend_from_slice(&[x, y]);
        }
    }
}

/// roads.ts gridPieces: the pieces of `poly` that each lie inside one of the level's triangles, into `cur`
fn grid_pieces(g: &Lines, poly: &[f64], cur: &mut Pieces, s: &mut Scratch) {
    cur.clear();
    cur.push(poly);
    let Scratch { next, rest, half, .. } = s;
    for fam in 0..3 {
        next.clear();
        for q in 0..cur.end.len() {
            let p = cur.get(q);
            let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
            for c in p.chunks_exact(2) {
                let f = g.f(fam, c[0], c[1]);
                if f < lo { lo = f; }
                if f > hi { hi = f; }
            }
            let (mut k, end) = ((lo + EPS).floor() + 1.0, (hi - EPS).ceil() - 1.0);
            if !(k <= end) {
                if p.len() >= 6 { next.push(p); }
                continue;
            }
            rest.clear();
            rest.extend_from_slice(p);
            while k <= end {
                let at = next.v.len();
                split_convex(g, rest, fam, k, &mut next.v, half);
                if next.v.len() - at >= 6 { next.close(); } else { next.v.truncate(at); }
                std::mem::swap(rest, half);
                k += 1.0;
            }
            if rest.len() >= 6 { next.push(rest); }
        }
        std::mem::swap(cur, next);
    }
}

// ------------------------------------------------------------------------------------------------ the ground laid flat
const FLAT_TOL: f64 = 0.10;
const FLAT_TOP: usize = 3;
const W: usize = BED_N + 1;

struct Level<'a> {
    t: &'a Terrain,
    i0: i32,
    j0: i32,
    mask: &'a [u8],
    /// a block's answer by level: -1 not asked yet
    flags: [Vec<i8>; FLAT_TOP + 1],
    lv: Vec<f64>,
}

impl Level<'_> {
    #[inline]
    fn b(&self, u: usize, v: usize) -> f64 { self.t.bare(self.i0 + u as i32, self.j0 + v as i32) }

    fn flat(&mut self, l: usize, a: i32, b: i32) -> bool {
        let side = (BED_N >> l) as i32;
        if a < 0 || b < 0 || a >= side || b >= side { return false; }
        let k = (b * side + a) as usize;
        let f = self.flags[l][k];
        if f >= 0 { return f == 1; }
        let n = 1usize << l;
        let (u0, v0) = (a as usize * n, b as usize * n);
        let (tl, tr, bl, br) = (self.b(u0, v0), self.b(u0 + n, v0), self.b(u0, v0 + n), self.b(u0 + n, v0 + n));
        let (mut any, mut ok) = (false, true);
        'block: for v in 0..=n {
            for u in 0..=n {
                if self.mask[(v0 + v) * W + u0 + u] == 0 { continue; }
                any = true;
                let (tx, ty) = (u as f64 / n as f64, v as f64 / n as f64);
                let lin = if tx + ty <= 1.0 { tl + (tr - tl) * tx + (bl - tl) * ty } else { br + (bl - br) * (1.0 - tx) + (tr - br) * (1.0 - ty) };
                if (self.b(u0 + u, v0 + v) - lin).abs() > FLAT_TOL { ok = false; break 'block; }
            }
        }
        self.flags[l][k] = (any && ok) as i8;
        any && ok
    }

    fn on_block(&mut self, l: usize, a: usize, b: usize, tx: f64, ty: f64) -> f64 {
        let n = 1usize << l;
        let (u0, v0) = (a * n, b * n);
        if tx + ty <= 1.0 {
            let tl = self.level(u0, v0);
            return tl + (self.level(u0 + n, v0) - tl) * tx + (self.level(u0, v0 + n) - tl) * ty;
        }
        let br = self.level(u0 + n, v0 + n);
        br + (self.level(u0, v0 + n) - br) * (1.0 - tx) + (self.level(u0 + n, v0) - br) * (1.0 - ty)
    }

    fn level(&mut self, u: usize, v: usize) -> f64 {
        let k = v * W + u;
        let mut h = self.lv[k];
        if !h.is_nan() { return h; }
        if self.mask[k] != 0 && u > 0 && v > 0 && u < BED_N && v < BED_N {
            for l in (1..=FLAT_TOP).rev() {
                let n = 1usize << l;
                let (ru, rv) = (u & (n - 1), v & (n - 1));
                if ru == 0 && rv == 0 { break; }
                let (a, b) = ((u - ru) / n, (v - rv) / n);
                let (tx, ty) = (ru as f64 / n as f64, rv as f64 / n as f64);
                if self.flat(l, a as i32, b as i32) { h = self.on_block(l, a, b, tx, ty); }
                else if ru == 0 && self.flat(l, a as i32 - 1, b as i32) { h = self.on_block(l, a - 1, b, 1.0, ty); }
                else if rv == 0 && self.flat(l, a as i32, b as i32 - 1) { h = self.on_block(l, a, b - 1, tx, 1.0); }
                if !h.is_nan() { break; }
            }
        }
        if h.is_nan() { h = self.b(u, v); }
        self.lv[k] = h;
        h
    }
}

/// terrainSampler.ts levelChunk: the metres added at a chunk's mesh corners (none: nothing moves)
pub fn level_chunk(t: &Terrain, i0: i32, j0: i32, mask: &[u8]) -> Option<Vec<f32>> {
    assert!(mask.len() == W * W);
    let mut c = Level { t, i0, j0, mask, flags: std::array::from_fn(|l| vec![-1; (BED_N >> l) * (BED_N >> l)]), lv: vec![f64::NAN; W * W] };
    let mut out = vec![0f32; BED_N * BED_N];
    let mut moved = false;
    for v in 1..BED_N {
        for u in 1..BED_N {
            if mask[v * W + u] == 0 { continue; }
            let d = c.level(u, v) - c.b(u, v);
            out[v * BED_N + u] = d as f32;
            if d != 0.0 { moved = true; }
        }
    }
    moved.then_some(out)
}
