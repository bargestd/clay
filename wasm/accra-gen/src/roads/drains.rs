//! The open drains drawn in the editor, asked by the decks and bridges over them (src/gen/lines.ts, where the lines and
//! the reasons are; the same answers).
use super::poly::{hi, lo, NO_BOX};
use super::surf::Grid;
use crate::walls::hyp;

struct Seg { ax: f64, ay: f64, bx: f64, by: f64, l2: f64, at: f64, drain: u32 }
struct Drain { w: f64, w1: f64, d: f64, storm: bool, len: f64 }
#[derive(Default)]
pub struct Drains { s: Vec<Seg>, d: Vec<Drain>, grid: Grid, w: f64 }

impl Drains {
    /// each: points, width, width at its end (NaN: the same), depth, 1 a storm drain; then x, y, metres along a point
    pub fn new(a: &[f64]) -> Drains {
        let mut s = Drains::default();
        let mut k = 0;
        while k < a.len() {
            let n = a[k] as usize;
            let p = &a[k + 5..k + 5 + 3 * n];
            let len = p[3 * n - 1];
            s.d.push(Drain { w: a[k + 1], w1: a[k + 2], d: a[k + 3], storm: a[k + 4] != 0.0, len: if len == 0.0 { 1.0 } else { len } });
            s.w = hi(s.w, a[k + 1]);
            if !a[k + 2].is_nan() { s.w = hi(s.w, a[k + 2]); }
            for i in 0..n - 1 {
                let (ax, ay) = (p[3 * i], p[3 * i + 1]);
                let (bx, by) = (p[3 * i + 3] - ax, p[3 * i + 4] - ay);
                let l2 = bx * bx + by * by;
                s.s.push(Seg { ax, ay, bx, by, l2: if l2 == 0.0 { 1.0 } else { l2 }, at: p[3 * i + 2], drain: s.d.len() as u32 - 1 });
            }
            k += 5 + 3 * n;
        }
        if s.s.is_empty() { return s; }
        let boxes: Vec<[f64; 4]> = s.s.iter().map(|g| [lo(g.ax, g.ax + g.bx), lo(g.ay, g.ay + g.by), hi(g.ax, g.ax + g.bx), hi(g.ay, g.ay + g.by)]).collect();
        let b = boxes.iter().fold(NO_BOX, |b, q| [lo(b[0], q[0]), lo(b[1], q[1]), hi(b[2], q[2]), hi(b[3], q[3])]);
        let size = hi(hi(b[2] - b[0], b[3] - b[1]), 1.0);
        s.grid = Grid::new(b[0], b[1], size, ((size / 64.0).ceil() as usize).clamp(1, 512), &boxes);
        s
    }
    /// the segments that may be within `r` m of (x, y) (one may come more than once)
    fn near(&self, x: f64, y: f64, r: f64) -> impl Iterator<Item = u32> + '_ {
        let r = r + 1e-3;
        let (i0, i1, j0, j1) = if self.s.is_empty() { (1, 0, 1, 0) } else { self.grid.span(&[x - r, y - r, x + r, y + r]) };
        (j0..=j1).flat_map(move |j| (i0..=i1).flat_map(move |i| self.grid.cell(i, j).iter().copied()))
    }
    /// whether (x, y) is within `r` m of an open drain's opening
    pub fn over(&self, x: f64, y: f64, r: f64) -> bool {
        self.near(x, y, r + self.w / 2.0 + 0.6).any(|k| {
            let g = &self.s[k as usize];
            let t = lo(1.0, hi(0.0, ((x - g.ax) * g.bx + (y - g.ay) * g.by) / g.l2));
            hyp(x - g.ax - t * g.bx, y - g.ay - t * g.by) < r + self.d[g.drain as usize].w / 2.0 + 0.6
        })
    }
    /// the floor of an open drain under (x, y)
    pub fn floor(&self, x: f64, y: f64, ground: impl Fn(f64, f64) -> f64) -> Option<f64> {
        let mut best: Option<f64> = None;
        for k in self.near(x, y, hi(0.15, self.w / 2.0) + 0.35) {
            let g = &self.s[k as usize];
            let l = &self.d[g.drain as usize];
            let u = lo(1.0, hi(0.0, ((x - g.ax) * g.bx + (y - g.ay) * g.by) / g.l2));
            let (px, py) = (g.ax + u * g.bx, g.ay + u * g.by);
            let sl = g.l2.sqrt();
            let f = (g.at + u * sl) / l.len;
            let w = if l.w1.is_nan() || l.w1 == 0.0 { l.w } else { l.w + (l.w1 - l.w) * f };
            let a = hi(0.15, w / 2.0);
            if hyp(x - px, y - py) > a + 0.35 { continue; }
            let (nx, ny) = (-g.by / sl, g.bx / sl);
            let (gl, gr) = (ground(px + nx * a, py + ny * a), ground(px - nx * a, py - ny * a));
            let (low, d) = (lo(gl, gr), hi(0.1, l.d));
            let mut floor = low - d;
            if l.storm {
                let (mut high, mut hollow) = (hi(gl, gr), false);
                for s in [-16.0, -8.0, 0.0, 8.0, 16.0] {
                    let (qx, qy) = (px + (g.bx / sl) * s, py + (g.by / sl) * s);
                    if ground(qx, qy) < low - 1.0 { hollow = true; }
                    if s != 0.0 { high = hi(high, hi(ground(qx + nx * a, qy + ny * a), ground(qx - nx * a, qy - ny * a))); }
                }
                if hollow { floor = lo(high - d, low - 0.3); }
            }
            if best.is_none_or(|b| floor < b) { best = Some(floor); }
        }
        best
    }
}
