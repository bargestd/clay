//! Dropped kerbs as a field over the map (src/gen/drops.ts, where the shape and its reasons are; the same maths, bit for
//! bit). The class there works out each drop's frame (DropField.rows) and stays for the painted roads and the editor.
use super::poly::{clip, hi, lo, NO_BOX};
use accra_ground::drape::Pieces;

const BACK: f64 = 0.18;
const SQUARE: f64 = 0.05;
const KERB_REACH: f64 = 0.6;
/// the numbers of a row (DropField.rows)
pub const ROW: usize = 18;

struct D {
    ox: f64,
    oy: f64,
    tx: f64,
    ty: f64,
    nx: f64,
    ny: f64,
    half: f64,
    behind: f64,
    ahead: f64,
    depth: f64,
    level: bool,
    tactile: Option<[u8; 3]>,
    tw: f64,
    bb: [f64; 4],
}

#[inline]
fn clamp01(v: f64) -> f64 { if v < 0.0 { 0.0 } else if v > 1.0 { 1.0 } else { v } }

impl D {
    /// along the kerb: 1 on the flush part, down to 0 at the ends of its tapers
    fn w(&self, u: f64) -> f64 {
        if u >= -self.half && u <= self.half { return 1.0; }
        if u > 0.0 { clamp01(1.0 - (u - self.half) / self.ahead) } else { clamp01(1.0 - (-self.half - u) / self.behind) }
    }
    #[inline]
    fn out(&self, x: f64, y: f64) -> bool { x < self.bb[0] || x > self.bb[2] || y < self.bb[1] || y > self.bb[3] }
    #[inline]
    fn uv(&self, x: f64, y: f64) -> (f64, f64) {
        let (px, py) = (x - self.ox, y - self.oy);
        (px * self.tx + py * self.ty, px * self.nx + py * self.ny)
    }
    /// the lines its surfaces break on, in its frame: four along (u), then those across (v)
    fn lines(&self) -> ([f64; 4], [f64; 5], usize) {
        let u = [-self.half - self.behind, -self.half, self.half, self.half + self.ahead];
        let mut v = [0.0; 5];
        let mut n = 2;
        if self.level { v[0] = self.depth; v[1] = self.depth + SQUARE; } else { v[0] = BACK; v[1] = BACK + self.depth; }
        if self.tactile.is_some() {
            v[n] = BACK + self.tw;
            n += 1;
            if self.level && self.depth >= 2.0 * (BACK + self.tw) { v[n] = self.depth - BACK - self.tw; v[n + 1] = self.depth - BACK; n += 2; }
        }
        (u, v, n)
    }
}

#[derive(Default)]
pub struct Drops {
    d: Vec<D>,
    cell: f64,
    x0: f64,
    y0: f64,
    w: i64,
    h: i64,
    start: Vec<u32>,
    list: Vec<u32>,
    cur: Pieces,
    next: Pieces,
}

impl Drops {
    pub fn new(rows: &[f64]) -> Drops {
        let mut s = Drops { cell: 8.0, ..Default::default() };
        let mut b = NO_BOX;
        for r in rows.chunks_exact(ROW) {
            let bb = [r[14], r[15], r[16], r[17]];
            s.d.push(D {
                ox: r[0], oy: r[1], tx: r[2], ty: r[3], nx: r[3], ny: -r[2], half: r[4], behind: r[5], ahead: r[6], depth: r[7], level: r[8] != 0.0,
                tactile: (r[9] != 0.0).then_some([r[10] as u8, r[11] as u8, r[12] as u8]), tw: r[13], bb,
            });
            b = [lo(b[0], bb[0]), lo(b[1], bb[1]), hi(b[2], bb[2]), hi(b[3], bb[3])];
        }
        if s.d.is_empty() { return s; }
        s.cell = hi(hi(8.0, (b[2] - b[0]) / 512.0), (b[3] - b[1]) / 512.0);
        s.x0 = b[0];
        s.y0 = b[1];
        s.w = s.cx(b[2]) + 1;
        s.h = s.cy(b[3]) + 1;
        let n = (s.w * s.h) as usize;
        let mut start = vec![0u32; n + 1];
        let cells = |s: &Drops, d: &D, f: &mut dyn FnMut(usize)| {
            for gx in s.cx(d.bb[0])..=s.cx(d.bb[2]) { for gy in s.cy(d.bb[1])..=s.cy(d.bb[3]) { f((gy * s.w + gx) as usize); } }
        };
        for d in &s.d { cells(&s, d, &mut |k| start[k + 1] += 1); }
        for k in 0..n { start[k + 1] += start[k]; }
        let mut at = start.clone();
        let mut list = vec![0u32; start[n] as usize];
        for (i, d) in s.d.iter().enumerate() { cells(&s, d, &mut |k| { list[at[k] as usize] = i as u32; at[k] += 1; }); }
        s.start = start;
        s.list = list;
        s
    }
    pub fn empty(&self) -> bool { self.d.is_empty() }
    fn cx(&self, x: f64) -> i64 { ((x - self.x0) / self.cell).floor() as i64 }
    fn cy(&self, y: f64) -> i64 { ((y - self.y0) / self.cell).floor() as i64 }
    fn at(&self, x: f64, y: f64) -> &[u32] {
        if self.d.is_empty() { return &[]; }
        let (gx, gy) = (self.cx(x), self.cy(y));
        if gx < 0 || gy < 0 || gx >= self.w || gy >= self.h { return &[]; }
        let k = (gy * self.w + gx) as usize;
        &self.list[self.start[k] as usize..self.start[k + 1] as usize]
    }

    /// how far down a pavement is here: 0 as laid .. 1 at the road's level
    pub fn pave(&self, x: f64, y: f64) -> f64 {
        let mut f = 0.0;
        for &i in self.at(x, y) {
            let d = &self.d[i as usize];
            if d.out(x, y) { continue; }
            let (u, v) = d.uv(x, y);
            if v < -KERB_REACH { continue; }
            let r = if d.level {
                if v <= d.depth { 1.0 } else { clamp01(1.0 - (v - d.depth) / SQUARE) }
            } else if v <= BACK { 1.0 } else { clamp01(1.0 - (v - BACK) / d.depth) };
            if r > 0.0 { f = hi(f, r * d.w(u)); }
        }
        f
    }
    /// how far down a kerb is at a point on its road face: 0 as laid .. 1 flush
    pub fn kerb(&self, x: f64, y: f64) -> f64 {
        let mut f = 0.0;
        for &i in self.at(x, y) {
            let d = &self.d[i as usize];
            if d.out(x, y) { continue; }
            let (u, v) = d.uv(x, y);
            if v.abs() <= KERB_REACH || (d.level && (v - d.depth).abs() <= KERB_REACH) { f = hi(f, d.w(u)); }
        }
        f
    }
    /// the blister paving's colour here
    pub fn tactile(&self, x: f64, y: f64) -> Option<[u8; 3]> {
        for &i in self.at(x, y) {
            let d = &self.d[i as usize];
            if d.tactile.is_none() || d.out(x, y) { continue; }
            let (u, v) = d.uv(x, y);
            if u < -d.half || u > d.half { continue; }
            if v >= BACK - 0.02 && v <= BACK + d.tw { return d.tactile; }
            if d.level && d.depth >= 2.0 * (BACK + d.tw) && v >= d.depth - BACK - d.tw && v <= d.depth - BACK + 0.02 { return d.tactile; }
        }
        None
    }
    /// a convex piece cut on every break line of the drops it meets, added to `out`
    pub fn split(&mut self, p: &[f64], out: &mut Pieces) {
        let b = super::poly::box_of(p);
        let (cur, next) = (&mut self.cur, &mut self.next);
        cur.clear();
        cur.push(p);
        for d in &self.d {
            if d.bb[0] > b[2] || d.bb[2] < b[0] || d.bb[1] > b[3] || d.bb[3] < b[1] { continue; }
            let (u, v, n) = d.lines();
            let cuts = u.iter().map(|c| (d.tx, d.ty, c + d.tx * d.ox + d.ty * d.oy)).chain(v[..n].iter().map(|c| (d.nx, d.ny, c + d.nx * d.ox + d.ny * d.oy)));
            for (nx, ny, c) in cuts {
                next.clear();
                for k in 0..cur.end.len() {
                    let q = cur.get(k);
                    let (mut l, mut h) = (f64::INFINITY, f64::NEG_INFINITY);
                    for a in q.chunks_exact(2) { let f = nx * a[0] + ny * a[1] - c; l = lo(l, f); h = hi(h, f); }
                    if l >= -1e-6 || h <= 1e-6 { next.push(q); continue; }
                    for (nx, ny, c) in [(nx, ny, c), (-nx, -ny, -c)] {
                        let s = next.v.len();
                        clip(q, nx, ny, c, &mut next.v);
                        if next.v.len() - s >= 6 { next.close(); } else { next.v.truncate(s); }
                    }
                }
                std::mem::swap(cur, next);
            }
        }
        for k in 0..cur.end.len() { out.push(cur.get(k)); }
    }
    /// parameters in (0, 1) where the segment p0-p1 crosses a break line, added to `out` (unsorted)
    pub fn breaks(&self, x0: f64, y0: f64, x1: f64, y1: f64, out: &mut Vec<f64>) {
        let (bx0, bx1, by0, by1) = (lo(x0, x1), hi(x0, x1), lo(y0, y1), hi(y0, y1));
        for d in &self.d {
            if d.bb[0] > bx1 || d.bb[2] < bx0 || d.bb[1] > by1 || d.bb[3] < by0 { continue; }
            let (u, v, n) = d.lines();
            let (ua, ub) = ((x0 - d.ox) * d.tx + (y0 - d.oy) * d.ty, (x1 - d.ox) * d.tx + (y1 - d.oy) * d.ty);
            let (va, vb) = ((x0 - d.ox) * d.nx + (y0 - d.oy) * d.ny, (x1 - d.ox) * d.nx + (y1 - d.oy) * d.ny);
            for c in u { if (ua - c) * (ub - c) < 0.0 { out.push((c - ua) / (ub - ua)); } }
            for c in &v[..n] { if (va - c) * (vb - c) < 0.0 { out.push((c - va) / (vb - va)); } }
        }
    }
}
