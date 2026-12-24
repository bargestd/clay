//! A beach's bed under the surf: its foreshore, step, terrace, trough and bar, and the shelf past it
//! (docs/research/sea-shore/01, "The bed for calmer waves"), and what the shore is like from place to place. One set of
//! sums for the waves (surf.rs), the ground everybody stands on (wasm/accra-ground terrain.rs, which takes this crate
//! without its page side) and the picture (src/render/water/beachGlsl.ts, the same sums in GLSL).
//!
//! Distances are metres off the still waterline at mean tide, seaward; depths are metres under mean tide.

/// the way up the dry beach and down the foreshore (the terrain's, COAST.up; the wash runs on it)
pub const SHORE_SLOPE: f64 = 0.06;
use crate::surf::Swell;

/// a number in 0..1 of an integer and a seed, the same everywhere (lowbias32: src/core/hash.ts)
pub fn hash(n: i64, seed: u32) -> f64 {
    let mut x = (n as u32).wrapping_mul(0x9e37_79b9) ^ seed.wrapping_mul(0x85eb_ca6b);
    x ^= x >> 16; x = x.wrapping_mul(0x21f0_aaad); x ^= x >> 15; x = x.wrapping_mul(0x735a_2d97); x ^= x >> 15;
    x as f64 / 4294967296.0
}

/// a beach's bed. The foreshore runs on the terrain's own slope to `step` m deep, falls down a steep face to a terrace,
/// into a trough, over a bar and away
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bed {
    /// depth at the foot of the foreshore (below the lowest tide), and the slope of the face under it
    pub step: f64,
    pub face: f64,
    /// the terrace: its depth and how wide
    pub terrace: f64,
    pub wide: f64,
    /// the trough's depth; the bar's place, the depth over its top and its width
    pub trough: f64,
    pub bar_at: f64,
    pub bar_top: f64,
    pub bar_wide: f64,
    /// the depth past it, and at 115 m
    pub past: f64,
    pub shelf: f64,
}

impl Default for Bed {
    fn default() -> Self {
        // (the bar and what lies past it deep enough that only the high waves of a set break out there: over 1.45 m and 1.9 m they all
        // did, sixty metres out, and came to the shore spent. Kobina, 23 Dec 2026: "just make the shore crash". And at the foot of the face a
        // terrace a metre deep, that they go over at the outer edge of, 15 to 20 m off: over a face that fell away to 1.6 m they stood up and
        // broke in the last five metres before the sand, with no room to curl, come down and roll in)
        Bed { step: 0.5, face: 0.2, terrace: 0.95, wide: 9.0, trough: 2.8, bar_at: 46.0, bar_top: 2.2, bar_wide: 13.0, past: 2.9, shelf: 3.5 }
    }
}

#[inline(always)]
pub fn smooth(a: f64, b: f64, x: f64) -> f64 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// the shelf past the surf, from 115 m out (the depth there taken off): what the bed's look and the swell need of it
const SHELF: [(f64, f64); 6] = [(115.0, 0.0), (200.0, 1.7), (320.0, 5.0), (480.0, 10.5), (700.0, 20.0), (1000.0, 34.0)];

impl Bed {
    /// its ten numbers in the order they are written in (the page's: src/render/gpuocean/sea.ts BED)
    pub fn of(v: &[f64]) -> Bed {
        Bed { step: v[0], face: v[1], terrace: v[2], wide: v[3], trough: v[4], bar_at: v[5], bar_top: v[6], bar_wide: v[7], past: v[8], shelf: v[9] }
    }
    /// where the face ends, where the terrace does, and the trough's middle
    pub fn knees(&self) -> (f64, f64, f64) {
        let a = self.step / SHORE_SLOPE;
        let b = a + (self.terrace - self.step).max(0.0) / self.face.max(0.02);
        (a, b, (b + self.wide.max(1.0)).max(self.bar() - self.bar_wide))
    }
    /// where the bar is: its foot past the trough and short of the shelf, whatever numbers it was given
    fn bar(&self) -> f64 {
        let near = self.step / SHORE_SLOPE + (self.terrace - self.step).max(0.0) / self.face.max(0.02) + self.wide.max(1.0) + 1.0;
        self.bar_at.max(near - self.bar_wide).min(114.0 - self.bar_wide)
    }
    /// depth under mean tide, `s` m off the shore (negative: up the beach), with `bar` of the bar there (0: a rip's gap,
    /// scoured a little deeper than the trough)
    pub fn depth(&self, s: f64, bar: f64) -> f64 {
        let ((a, b, tr), at) = (self.knees(), self.bar());
        if s <= a { return s * SHORE_SLOPE; }
        if s < b { return self.step + (s - a) * (self.terrace - self.step) / (b - a); }
        let base = if s < 115.0 {
            let out = self.past + (self.shelf - self.past) * smooth(at + self.bar_wide, 115.0, s);
            self.terrace + (self.trough - self.terrace) * smooth(b + self.wide * 0.4, tr, s) + (out - self.trough) * smooth(tr, at + self.bar_wide, s)
        } else {
            let k = SHELF.iter().rposition(|p| s >= p.0).unwrap_or(0).min(SHELF.len() - 2);
            let (p, q) = (SHELF[k], SHELF[k + 1]);
            self.shelf + p.1 + (q.1 - p.1) * (s - p.0) / (q.0 - p.0)
        };
        let x = (s - at) / self.bar_wide;
        if x.abs() >= 1.0 { return base; }
        let hump = (1.0 - x * x) * (1.0 - x * x);
        // (what is under the bar's place without it, and the bar's top)
        let mid = self.trough + (self.past - self.trough) * 0.5;
        base + hump * ((self.bar_top - mid) * bar + 0.3 * (1.0 - bar))
    }
    /// the still waterline at tide `l`, m off the mean one (negative: up the beach)
    pub fn edge(&self, l: f64) -> f64 { (-l / SHORE_SLOPE).min(self.step / SHORE_SLOPE) }
}

/// smooth noise in -1..1 on a lattice of `l` m, its corners an integer hash's
pub fn noise(x: f64, y: f64, l: f64, seed: u32) -> f64 {
    let (fx, fy) = (x / l, y / l);
    let (ix, iy) = (fx.floor(), fy.floor());
    let (tx, ty) = (fx - ix, fy - iy);
    let (tx, ty) = (tx * tx * (3.0 - 2.0 * tx), ty * ty * (3.0 - 2.0 * ty));
    let v = |i: f64, j: f64| 2.0 * hash(i as i64 * 73_856 + j as i64 * 19_349_663, seed) - 1.0;
    let a = v(ix, iy) * (1.0 - tx) + v(ix + 1.0, iy) * tx;
    let b = v(ix, iy + 1.0) * (1.0 - tx) + v(ix + 1.0, iy + 1.0) * tx;
    a * (1.0 - ty) + b * ty
}

/// the most a place's waves come early or late, s
pub const SHIFT: f64 = 3.0;

/// a line drawn on the shore, in runs (it may be broken), with a number at each of its nodes. Boxes over stretches of it keep
/// a look at it short: the whole coast's lines have some thousand nodes
#[derive(Clone, Debug, Default)]
pub struct Line {
    segs: Vec<Seg>,
    boxes: Vec<([f64; 4], usize, usize)>,
}
/// from a, along d (`len` m long), the numbers at its ends, and whether the run ends there: 0 no, 1 at a gap, 2 at the line's end
#[derive(Clone, Copy, Debug)]
struct Seg { a: [f64; 2], d: [f64; 2], len: f64, by: [f64; 2], end: [u8; 2] }
/// the nearest of a line to a place: how far off it lies, how far past a run's end the place is (0: alongside it), what
/// kind of end that is, and the line's number there
#[derive(Clone, Copy, Debug)]
pub struct Near { pub dist: f64, pub past: f64, pub end: u8, pub by: f64 }

impl Line {
    /// nodes as x, y, number, 1 where it is broken after them
    pub fn of(v: &[f64]) -> Line {
        let p: Vec<&[f64]> = v.chunks_exact(4).collect();
        let mut l = Line::default();
        for k in 1..p.len() {
            let (a, b) = (p[k - 1], p[k]);
            let len = (b[0] - a[0]).hypot(b[1] - a[1]);
            if a[3] > 0.5 || len < 1e-6 { continue; }
            let from = if k == 1 { 2 } else { (p[k - 2][3] > 0.5) as u8 };
            let to = if k + 1 == p.len() { 2 } else { (b[3] > 0.5) as u8 };
            l.segs.push(Seg { a: [a[0], a[1]], d: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len, by: [a[2], b[2]], end: [from, to] });
        }
        for (n, c) in l.segs.chunks(16).enumerate() {
            let mut q = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
            for s in c { for t in [0.0, s.len] { for k in 0..2 { let v = s.a[k] + s.d[k] * t; q[k] = q[k].min(v); q[k + 2] = q[k + 2].max(v); } } }
            l.boxes.push((q, n * 16, n * 16 + c.len()));
        }
        l
    }
    /// what of it is nearest to (x, y), within `reach` m
    pub fn near(&self, x: f64, y: f64, reach: f64) -> Option<Near> {
        let mut best = reach * reach;
        let mut at = None;
        for (q, i, j) in &self.boxes {
            let (dx, dy) = ((q[0] - x).max(x - q[2]).max(0.0), (q[1] - y).max(y - q[3]).max(0.0));
            if dx * dx + dy * dy >= best { continue; }
            for s in &self.segs[*i..*j] {
                let (px, py) = (x - s.a[0], y - s.a[1]);
                let t = px * s.d[0] + py * s.d[1];
                let c = t.clamp(0.0, s.len);
                let (ex, ey) = (px - s.d[0] * c, py - s.d[1] * c);
                let e = ex * ex + ey * ey;
                if e < best { best = e; at = Some((s, t, c)); }
            }
        }
        let (s, t, c) = at?;
        let (past, end) = if t < 0.0 && s.end[0] > 0 { (-t, s.end[0]) } else if t > s.len && s.end[1] > 0 { (t - s.len, s.end[1]) } else { (0.0, 0) };
        Some(Near { dist: best.sqrt(), past, end, by: s.by[0] + (s.by[1] - s.by[0]) * c / s.len })
    }
    /// the way it runs where it is nearest to (x, y)
    pub fn along(&self, x: f64, y: f64) -> Option<[f64; 2]> {
        let d = |s: &Seg| seg(x, y, s.a, [s.a[0] + s.d[0] * s.len, s.a[1] + s.d[1] * s.len]);
        self.segs.iter().min_by(|a, b| d(a).total_cmp(&d(b))).map(|s| s.d)
    }
    /// its middle, by length
    pub fn mid(&self) -> Option<[f64; 2]> {
        let mut left = self.segs.iter().map(|s| s.len).sum::<f64>() * 0.5;
        for s in &self.segs { if left <= s.len { return Some([s.a[0] + s.d[0] * left, s.a[1] + s.d[1] * left]); } left -= s.len; }
        None
    }
    /// the furthest of it from `mid`
    pub fn reach(&self, mid: [f64; 2]) -> f64 {
        self.segs.iter().flat_map(|s| [s.a, [s.a[0] + s.d[0] * s.len, s.a[1] + s.d[1] * s.len]]).map(|p| (p[0] - mid[0]).hypot(p[1] - mid[1])).fold(0.0, f64::max)
    }
    pub fn dist(&self, x: f64, y: f64) -> f64 { self.near(x, y, 1e6).map_or(f64::INFINITY, |n| n.dist) }
}

/// surf drawn along a shore (world.json `surf`): the waves that come in there. Its line's numbers: the share of its height
#[derive(Clone, Debug)]
pub struct SurfLine {
    pub line: Line,
    pub swell: Swell,
}
/// a bar: how far off the shore it stands, the depth over its top, how high it stands, how wide it is (m)
#[derive(Clone, Debug)]
pub struct Bar { pub line: Line, pub at: f64, pub top: f64, pub high: f64, pub wide: f64 }
/// a rip current: half its width, how strong (0 to 1)
#[derive(Clone, Debug)]
pub struct Rip { pub line: Line, pub half: f64, pub strong: f64 }

/// what a line drawn on the shore reaches out to sea (the surf begins that far off)
pub const OUT: f64 = 720.0;

/// what the shore is like at a place: the coast's own waves and bars, and those drawn on it in their stead
#[derive(Clone, Debug)]
pub struct Shore {
    /// the coast's own swell, wherever no surf is drawn (no height: it only laps there), and whether it has bars of its own
    pub coast: Swell,
    pub own_bars: bool,
    pub surf: Vec<SurfLine>,
    pub bars: Vec<Bar>,
    pub rips: Vec<Rip>,
}
impl Default for Shore {
    fn default() -> Self { Shore { coast: Swell::default(), own_bars: true, surf: Vec::new(), bars: Vec::new(), rips: Vec::new() } }
}

pub fn seg(x: f64, y: f64, a: [f64; 2], b: [f64; 2]) -> f64 {
    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
    let l = dx * dx + dy * dy;
    let t = if l > 0.0 { (((x - a[0]) * dx + (y - a[1]) * dy) / l).clamp(0.0, 1.0) } else { 0.0 };
    (x - a[0] - t * dx).hypot(y - a[1] - t * dy)
}

impl Shore {
    /// how much of its bar the bed has at world (x, y), 0 to 1, and how much of a rip runs out there. A gap between two runs of
    /// a bar has one by itself
    pub fn bar(&self, x: f64, y: f64) -> (f64, f64) {
        let (mut b, mut r) = (0.0f64, 0.0f64);
        if self.own_bars {
            // (gaps every two or three hundred metres, forty to sixty wide)
            let n = noise(x, y, 95.0, 21) + 0.35 * noise(x, y, 47.0, 22);
            b = smooth(-0.62, -0.38, n);
            r = 0.7 * (1.0 - smooth(-0.72, -0.55, n));
        }
        for q in &self.bars {
            let Some(n) = q.line.near(x, y, OUT) else { continue };
            // (a drawn bar has its stretch of the shore to itself, its gaps with it)
            let over = if n.end == 2 { 1.0 - smooth(20.0, 80.0, n.past) } else { 1.0 };
            if over <= 0.0 { continue; }
            b += (1.0 - smooth(0.0, 14.0, n.past) - b) * over;
            r += (if n.end == 1 { 0.7 * smooth(8.0, 18.0, n.past) } else { 0.0 } - r) * over;
        }
        for q in &self.rips {
            let Some(n) = q.line.near(x, y, q.half * 1.6 + 1.0) else { continue };
            let over = 1.0 - smooth(q.half * 0.6, q.half * 1.5, n.dist);
            b = b.min(1.0 - over);
            r = r.max(q.strong * over);
        }
        if b > 0.0 { r *= (1.0 - 2.0 * b).max(0.0); }
        (b, r)
    }
    /// the share of the swell's height that comes in there; `sw`: the swell it is a share of
    pub fn share(&self, x: f64, y: f64, sw: &Swell) -> f64 {
        let s = 1.0 + 0.16 * noise(x, y, 210.0, 23) + 0.08 * noise(x, y, 80.0, 24);
        // (each drawn surf in the coast's own stead alongside it, going over into it past its ends)
        let (mut h, mut w) = (0.0, 0.0f64);
        for q in &self.surf {
            let Some(n) = q.line.near(x, y, OUT) else { continue };
            let k = 1.0 - smooth(0.0, 90.0, n.past);
            // (in a gap there is none, and the coast's own does not come in there either)
            let there = if n.end == 1 { 1.0 } else { k };
            if there > w { w = there; h = k * n.by * q.swell.height; }
        }
        (s * (h + self.coast.height * (1.0 - w)) / sw.height.max(0.05)).clamp(0.0, 2.0)
    }
    /// how early (-1) or late (1) its waves are, of SHIFT: their crests are not one straight line
    pub fn late(&self, x: f64, y: f64) -> f64 { (0.75 * noise(x, y, 330.0, 25) + 0.25 * noise(x, y, 120.0, 26)).clamp(-1.0, 1.0) }
    /// the surf nearest to (x, y): which, how far
    pub fn nearest(&self, x: f64, y: f64) -> Option<(usize, f64)> {
        self.surf.iter().enumerate().map(|(k, q)| (k, q.line.dist(x, y))).min_by(|a, b| a.1.total_cmp(&b.1))
    }
}

/// an outline drawn on the sea, going over into what is round it over `join` m
#[derive(Clone, Debug, Default)]
pub struct Area { pub ring: Vec<[f64; 2]>, pub join: f64, pub mid: [f64; 2], pub reach: f64 }
impl Area {
    pub fn of(v: &[f64], join: f64) -> Area {
        let ring: Vec<[f64; 2]> = v.chunks_exact(4).map(|p| [p[0], p[1]]).collect();
        let n = ring.len().max(1) as f64;
        let mid = ring.iter().fold([0.0, 0.0], |a, p| [a[0] + p[0] / n, a[1] + p[1] / n]);
        let reach = ring.iter().map(|p| (p[0] - mid[0]).hypot(p[1] - mid[1])).fold(0.0, f64::max) + join + 1.0;
        Area { ring, join: join.max(0.5), mid, reach }
    }
    fn far(&self, x: f64, y: f64) -> bool { (x - self.mid[0]).powi(2) + (y - self.mid[1]).powi(2) > self.reach * self.reach }
    /// m from its edge
    pub fn edge(&self, x: f64, y: f64) -> f64 {
        let p = &self.ring;
        p.windows(2).map(|q| seg(x, y, q[0], q[1])).fold(seg(x, y, p[p.len() - 1], p[0]), f64::min)
    }
    pub fn holds(&self, x: f64, y: f64) -> bool { !self.far(x, y) && inside(x, y, &self.ring) }
    /// how much of it is at (x, y): 1 on it, going to 0 over its join
    pub fn share(&self, x: f64, y: f64) -> f64 {
        if self.far(x, y) { return 0.0; }
        if inside(x, y, &self.ring) { return 1.0; }
        1.0 - smooth(0.0, self.join, self.edge(x, y))
    }
}

/// beach cusps: scallops in the step under the water's edge, `every` m along (dx, dy), `size` m in and out
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Cusps { pub size: f64, pub every: f64, pub dir: [f64; 2] }
impl Cusps {
    /// how much further out the bed of a place at (x, y), `s` m off the shore, is taken from
    pub fn shift(&self, s: f64, x: f64, y: f64) -> f64 {
        if self.size <= 0.0 { return 0.0; }
        let u = (x * self.dir[0] + y * self.dir[1]) / self.every.max(4.0);
        self.size * (0.5 + 0.5 * (std::f64::consts::TAU * u).cos()) * smooth(1.0, 6.0, s) * (1.0 - smooth(12.0, 22.0, s))
    }
}

/// a rock shelf (world.json `rockShelves`): a flat of rock the sea washes over, `top` m over mean tide, `rough` m of ups and
/// downs, how much of it is cracked and holds pools (0 to 1). Its mesh is rock.rs's
#[derive(Clone, Debug)]
pub struct Rock { pub area: Area, pub top: f64, pub rough: f64, pub cracks: f64, pub pools: f64, pub seed: u32 }
impl Rock {
    /// the rock's own top at (x, y): m over mean tide, and how deep a pool lies in it there (0: none)
    pub fn at(&self, x: f64, y: f64) -> (f64, f64) {
        let n = |l: f64, k: u32| noise(x, y, l, self.seed + k);
        let mut h = self.top + self.rough * (0.55 * n(9.0, 1) + 0.3 * n(2.3, 2) + 0.15 * n(0.8, 3));
        // (ledges: it breaks off in flat steps)
        let step = (0.25 * self.rough).max(0.02);
        let f = h / step;
        h = (f.floor() + smooth(0.6, 1.0, f - f.floor())) * step;
        // (cracks along two ways, where a noise goes through nothing)
        let c = |v: f64, w: f64| 1.0 - smooth(0.0, w, v.abs());
        let crack = c(n(13.0, 4) + 0.15 * n(1.7, 5), 0.045).max(c(n(7.0, 6) + 0.12 * n(1.1, 7), 0.05) * 0.7);
        h -= self.cracks * crack * 0.55;
        let pool = self.pools * smooth(0.28, 0.5, n(6.0, 8) + 0.25 * n(1.6, 9));
        let (floor, level) = (self.top - 0.12 - 0.35 * pool, self.top - 0.07);
        if pool > 0.05 && floor < h { h -= (h - floor) * smooth(0.05, 0.5, pool); }
        // (its water stands level, wherever the hollow is under it)
        (h, if pool > 0.05 { (level - h).max(0.0) } else { 0.0 })
    }
}
/// harbour water (world.json `harbourWater`): a dredged floor, `depth` m under mean tide, and no surf over it. `face`: the slope
/// of its sides (a quay's wall: 6)
#[derive(Clone, Debug)]
pub struct Harbour { pub area: Area, pub depth: f64, pub face: f64 }
impl Harbour {
    fn bed(&self) -> Bed {
        let d = self.depth;
        Bed { step: 0.1, face: self.face.max(0.05), terrace: d, wide: 1.0, trough: d, bar_at: 30.0, bar_top: d, bar_wide: 4.0, past: d, shelf: d }
    }
}
/// a stretch of water with a look of its own (world.json `waterLooks`): its colour, how cloudy, how much foam, how calm, how
/// much of the net of light (0 to 1)
#[derive(Clone, Debug)]
pub struct Look { pub area: Area, pub colour: [f64; 3], pub cloud: f64, pub foam: f64, pub calm: f64, pub light: f64 }

/// a stretch whose bed is not the coast's own: a drawn bed, a harbour's floor, or a bar of its own size
#[derive(Clone, Debug)]
pub struct Own { pub area: Option<Area>, pub bar: Option<usize>, pub bed: Bed, pub cusps: Cusps, pub mid: [f64; 2], pub reach: f64 }

/// the beaches' beds over the whole coast: the coast's own, and what was drawn on it (world.json `seabeds`, `seabars`, `rips`)
#[derive(Clone, Debug, Default)]
pub struct Beach {
    pub bed: Bed,
    pub shore: Shore,
    pub own: Vec<Own>,
    pub rocks: Vec<Rock>,
    pub harbours: Vec<Harbour>,
    pub looks: Vec<Look>,
}

/// the drawn part of the ground reaches this far off the shore (m), going over into the heightmap's from `NEAR`
pub const REACH: f64 = 58.0;
pub const NEAR: f64 = 47.0;

pub fn inside(x: f64, y: f64, p: &[[f64; 2]]) -> bool {
    let mut c = false;
    let n = p.len();
    for i in 0..n {
        let (a, b) = (p[i], p[(i + n - 1) % n]);
        if (a[1] > y) != (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] { c = !c; }
    }
    c
}

impl Beach {
    /// how much of `own[k]` is at (x, y): 1 on it, going to 0 over its join
    pub fn share(&self, k: usize, x: f64, y: f64) -> f64 {
        let o = &self.own[k];
        if (x - o.mid[0]).powi(2) + (y - o.mid[1]).powi(2) > o.reach * o.reach { return 0.0; }
        if let Some(a) = &o.area { return a.share(x, y); }
        let Some(n) = o.bar.and_then(|b| self.shore.bars[b].line.near(x, y, 160.0)) else { return 0.0 };
        (1.0 - smooth(0.0, 40.0, if n.end == 1 { 0.0 } else { n.past })) * (1.0 - smooth(70.0, 150.0, n.dist))
    }
    /// the ground's height `s` m off the shore at (x, y north), m over mean tide
    pub fn height(&self, s: f64, x: f64, y: f64) -> f64 {
        let bar = if s > 8.0 { self.shore.bar(x, y).0 } else { 1.0 };
        let mut d = self.bed.depth(s, bar);
        for k in 0..self.own.len() {
            let t = self.share(k, x, y);
            if t > 0.0 { d += (self.own[k].bed.depth(s - self.own[k].cusps.shift(s, x, y), bar) - d) * t; }
        }
        let mut h = -d;
        for r in &self.rocks { let t = r.area.share(x, y); if t > 0.0 { h += (r.at(x, y).0 - h).max(0.0) * t; } }
        h
    }
    /// a harbour's floor there: how much of it, its depth
    pub fn floor(&self, x: f64, y: f64) -> Option<(f64, f64)> {
        self.harbours.iter().map(|q| (q.area.share(x, y), q.depth)).filter(|q| q.0 > 0.0).max_by(|a, b| a.0.total_cmp(&b.0))
    }
    /// the share of the swell that comes in at a place: none in a harbour, little over a rock shelf, less in water drawn calm
    pub fn swell(&self, x: f64, y: f64, sw: &Swell) -> f64 {
        let mut k = 1.0;
        for q in &self.harbours { k *= 1.0 - q.area.share(x, y); }
        for q in &self.rocks { k *= 1.0 - 0.85 * q.area.share(x, y); }
        for q in &self.looks { if q.calm > 0.0 { k *= 1.0 - q.calm * q.area.share(x, y); } }
        if k <= 0.002 { return 0.0; }
        k * self.shore.share(x, y, sw)
    }
    /// a cell of the map, as its four bytes: the bar (128 to 255) or a rip (127 to 0), share (of 2), lateness (128 none), how
    /// much of the bed `near` of its own
    pub fn cell(&self, x: f64, y: f64, sw: &Swell, near: usize) -> [u8; 4] {
        let q = |v: f64| (v * 255.0 + 0.5) as u8;
        let (b, r) = self.shore.bar(x, y);
        [q(0.5 + 0.5 * if b > 0.0 && r <= 0.0 { b } else { -r }), q(self.swell(x, y, sw) * 0.5), q(0.5 + 0.5 * self.shore.late(x, y)), if near < self.own.len() { q(self.share(near, x, y)) } else { 0 }]
    }
    /// the look an eye at (x, y) is in: how much of it, its colour, what it takes from the light a metre (surf.wgsl surfLook)
    pub fn look_in(&self, x: f64, y: f64) -> [f64; 5] {
        let l = self.look(x, y).map(|v| v as f64 / 255.0);
        [l[3], l[0] * l[0], l[1] * l[1], l[2] * l[2], 4.0 * l[4] * l[4] * l[3]]
    }
    /// a cell of the map of looks, twice four bytes: the water's colour and how much of it is drawn, then how cloudy, how much
    /// foam (of 2), how calm, how much of the net of light
    pub fn look(&self, x: f64, y: f64) -> [u8; 8] {
        let (mut v, mut t) = ([0.0, 0.0, 0.0, 0.0, 0.5, 0.0, 0.0], 0.0);
        for l in &self.looks {
            let k = l.area.share(x, y);
            if k <= 0.0 { continue; }
            let to = [l.colour[0], l.colour[1], l.colour[2], l.cloud, l.foam * 0.5, l.calm, l.light];
            // (the first one's whole: a join fades how much there is, not into black)
            let f = if t <= 0.0 { 1.0 } else { k };
            for (a, b) in v.iter_mut().zip(to) { *a += (b - *a) * f; }
            t = f64::max(t, k);
        }
        let q = |v: f64| (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
        // (the colour as its root: a dark one keeps its steps)
        [q(v[0].max(0.0).sqrt()), q(v[1].max(0.0).sqrt()), q(v[2].max(0.0).sqrt()), q(t), q(v[3]), q(v[4]), q(v[5]), q(v[6])]
    }
    /// read from one row of numbers (src/render/water/beach.ts beachRow): the coast's own bed (10), its swell (9), whether it has
    /// bars; then surf, bars, beds, rips, rock shelves, harbours and looks, each a count and for each its settings, how many
    /// points, and the points (x, y, number, broken after it)
    pub fn read(v: &[f64]) -> Beach {
        let mut b = Beach { bed: if v.len() >= 10 { Bed::of(v) } else { Bed::default() }, ..Default::default() };
        if v.len() < 20 { return b; }
        b.shore.coast = Swell::of(&v[10..19]);
        b.shore.own_bars = v[19] > 0.5;
        let mut o = 20;
        // (one list: `n` settings and its points a thing; one cut short ends it)
        let mut list = |n: usize, least: usize, f: &mut dyn FnMut(&[f64], &[f64])| {
            let count = v.get(o).copied().unwrap_or(0.0) as usize;
            o += 1;
            for _ in 0..count {
                let Some(m) = v.get(o + n) else { return };
                let m = *m as usize;
                let Some(p) = v.get(o + n + 1..o + n + 1 + m * 4) else { return };
                if m >= least { f(&v[o..o + n], p); }
                o += n + 1 + m * 4;
            }
        };
        let (mut beds, s) = (Vec::new(), &mut b.shore);
        list(9, 2, &mut |k, p| s.surf.push(SurfLine { line: Line::of(p), swell: Swell::of(k) }));
        list(4, 2, &mut |k, p| s.bars.push(Bar { line: Line::of(p), at: k[0], top: k[1], high: k[2], wide: k[3] }));
        let of = b.bed;
        list(9, 3, &mut |k, p| beds.push((Area::of(p, k[4]), Bed { step: k[0], face: k[1], terrace: k[2], wide: k[3], ..of }, Cusps { size: k[5], every: k[6], dir: [k[7], k[8]] })));
        list(2, 2, &mut |k, p| s.rips.push(Rip { line: Line::of(p), half: k[0], strong: k[1] }));
        list(5, 3, &mut |k, p| b.rocks.push(Rock { area: Area::of(p, 2.5), top: k[0], rough: k[1], cracks: k[2], pools: k[3], seed: k[4] as u32 }));
        list(3, 3, &mut |k, p| b.harbours.push(Harbour { area: Area::of(p, k[2]), depth: k[0], face: k[1] }));
        list(8, 3, &mut |k, p| b.looks.push(Look { area: Area::of(p, k[7]), colour: [k[0], k[1], k[2]], cloud: k[3], foam: k[4], calm: k[5], light: k[6] }));
        b.compose(beds);
        b
    }
    /// the stretches with a bed of their own, from the bars that are not as the coast's own is, the drawn beds over them and
    /// the harbours' floors over those
    fn compose(&mut self, beds: Vec<(Area, Bed, Cusps)>) {
        let (bars, own) = (&self.shore.bars, self.bed);
        let plain = |q: &Bar| (q.at - own.bar_at).abs() < 1.0 && (q.top - own.bar_top).abs() < 0.02 && (q.wide - own.bar_wide).abs() < 0.2 && (q.top + q.high - own.trough).abs() < 0.02;
        let with = |b: Bed, q: &Bar| Bed { trough: q.top + q.high, bar_at: q.at, bar_top: q.top, bar_wide: q.wide, past: b.past.max(q.top + 0.3), shelf: b.shelf.max(q.top + 0.6), ..b };
        for (i, q) in bars.iter().enumerate() {
            let (false, Some(mid)) = (plain(q), q.line.mid()) else { continue };
            self.own.push(Own { area: None, bar: Some(i), bed: with(own, q), cusps: Cusps::default(), mid, reach: q.line.reach(mid) + 170.0 });
        }
        for (a, bed, cusps) in beds {
            // (a bar running through it keeps its own size in it)
            let far = |q: &Bar| a.ring.iter().map(|p| q.line.dist(p[0], p[1])).fold(if q.line.mid().is_some_and(|m| a.holds(m[0], m[1])) { 0.0 } else { f64::INFINITY }, f64::min);
            let near = bars.iter().map(|q| (far(q), q)).filter(|q| q.0 < 60.0).min_by(|a, b| a.0.total_cmp(&b.0));
            self.own.push(Own { bar: None, bed: near.map_or(bed, |q| with(bed, q.1)), cusps, mid: a.mid, reach: a.reach, area: Some(a) });
        }
        for q in &self.harbours { self.own.push(Own { bar: None, bed: q.bed(), cusps: Cusps::default(), mid: q.area.mid, reach: q.area.reach, area: Some(q.area.clone()) }); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn beach_reads() {
        let mut v = vec![0.55, 0.17, 1.25, 3.0, 1.9, 35.0, 1.45, 11.0, 1.9, 2.4];
        // the coast's own waves half as high as the surf's; no bars of its own. Surf from (0, 0) to (400, 0), half as high at its
        // far end; a bar in two runs with a 40 m gap; a bed; a rip; a rock shelf; a harbour; a look
        v.extend([0.4, 0.6, 12.0, 18.0, 6.0, 0.0, 0.0, 1.0, 1.0, 0.0]);
        let ring = |x: f64, y: f64, w: f64, h: f64| [4.0, x, y, 1.0, 0.0, x + w, y, 1.0, 0.0, x + w, y + h, 1.0, 0.0, x, y + h, 1.0, 0.0];
        v.extend([1.0, 0.8, 1.2, 12.0, 18.0, 6.0, 0.0, 0.0, 1.0, 1.0, 2.0, 0.0, 0.0, 1.0, 0.0, 400.0, 0.0, 0.5, 0.0]);
        v.extend([1.0, 30.0, 1.2, 0.5, 9.0, 4.0, 0.0, -30.0, 1.0, 0.0, 180.0, -30.0, 1.0, 1.0, 220.0, -30.0, 1.0, 0.0, 400.0, -30.0, 1.0, 0.0]);
        v.extend([1.0, 0.55, 0.3, 1.6, 3.0, 20.0, 1.5, 25.0, 1.0, 0.0]);
        v.extend(ring(0.0, -60.0, 100.0, 70.0));
        v.extend([1.0, 8.0, 1.0, 2.0, 300.0, 0.0, 1.0, 0.0, 300.0, -90.0, 1.0, 0.0]);
        v.extend([1.0, 0.3, 0.3, 0.5, 0.5, 7.0]);
        v.extend(ring(1000.0, -40.0, 60.0, 40.0));
        v.extend([1.0, 9.0, 6.0, 4.0]);
        v.extend(ring(2000.0, -300.0, 200.0, 300.0));
        v.extend([1.0, 0.1, 0.08, 0.05, 0.9, 1.0, 0.5, 0.0, 40.0]);
        v.extend(ring(3000.0, -300.0, 200.0, 300.0));
        let b = Beach::read(&v);
        assert_eq!((b.shore.surf.len(), b.shore.bars.len(), b.shore.rips.len(), b.rocks.len(), b.harbours.len(), b.looks.len(), b.own.len()), (1, 1, 1, 1, 1, 1, 3));
        // alongside: all of the bar out to sea of it as well; in the gap none and a rip; past the end neither
        assert!(b.shore.bar(80.0, -400.0) == (1.0, 0.0) && b.shore.bar(200.0, -40.0).0 == 0.0 && b.shore.bar(200.0, -40.0).1 > 0.6);
        assert_eq!(b.shore.bar(490.0, -30.0), (0.0, 0.0));
        assert!(b.shore.bar(300.0, -30.0) == (0.0, 1.0));
        // the surf's height falls off along it, and goes over into the coast's own past its end
        let sw = b.shore.surf[0].swell;
        let n = |x: f64| b.shore.share(x, -100.0, &sw) / (1.0 + 0.16 * noise(x, -100.0, 210.0, 23) + 0.08 * noise(x, -100.0, 80.0, 24));
        assert!((n(0.0) - 1.0).abs() < 1e-9 && (n(200.0) - 0.75).abs() < 1e-9 && (n(500.0) - 0.5).abs() < 1e-9);
        // the bar, the drawn bed over it with the bar's size, the harbour's floor
        let o = &b.own[1];
        assert!(b.own[0].bar == Some(0) && o.area.is_some() && o.bed.bar_at == 30.0 && o.bed.face == 0.3);
        assert!(b.share(1, 50.0, -20.0) == 1.0 && b.share(1, 130.0, -20.0) == 0.0 && (b.share(1, 110.0, -20.0) - 0.5).abs() < 1e-9);
        assert!((b.height(12.0, 5000.0, 5000.0) + b.bed.depth(12.0, 0.0)).abs() < 1e-9);
        assert!((b.height(20.0, 2100.0, -20.0) + 9.0).abs() < 0.01 && b.swell(2100.0, -100.0, &sw) == 0.0 && b.floor(2100.0, -100.0) == Some((1.0, 9.0)));
        // the rock stands out of the water over the bed, and has cracks and pools in it
        let r: Vec<(f64, f64)> = (0..2400).map(|k| b.rocks[0].at(1000.0 + (k % 60) as f64, -40.0 + (k / 60) as f64)).collect();
        println!("rock: {:.2} to {:.2} m, {} of 2400 places in a pool", r.iter().map(|p| p.0).fold(9.0, f64::min), r.iter().map(|p| p.0).fold(-9.0, f64::max), r.iter().filter(|p| p.1 > 0.05).count());
        assert!(b.height(20.0, 1030.0, -20.0) > -0.6 && r.iter().any(|p| p.1 > 0.1));
        // (0.1, 0.08, 0.05 as their roots: look_in, surf.wgsl and plainSurf.ts square them back)
        assert!(b.look(3100.0, -100.0) == [81, 72, 57, 255, 230, 128, 128, 0] && b.look(3300.0, -100.0)[3] == 0);
        // no step anywhere on the way out
        for bar in [0.0, 0.5, 1.0] {
            let mut last = b.bed.depth(-5.0, bar);
            let mut s = -5.0;
            while s < 1000.0 { s += 0.1; let d = b.bed.depth(s, bar); assert!((d - last).abs() < 0.03, "{s}"); last = d; }
        }
    }
}
