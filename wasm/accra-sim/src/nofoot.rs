//! Bridges with no footway where the lane data has one. The lane data gives a road its sidewalks from its class; a bridge (world.json
//! `bridges`, src/bridges) is built with the sides it was given, and 51 of the 709 have none where the data says there is one. Whoever
//! walked there walked on nothing, a metre outside the railing (Kobina, 26 Dec 2026: people "walking in the air beside bridges").
//!
//! So the worker hands the bridges' lines over once (`bridge_side`), and where the far line of a side's walking band runs past its own
//! bridge's edge with the ground below it (its height asked of the worker: `sides_begin`, `sides_commit`; at a bridge's ends and over a
//! culvert the ground is beside the deck, and is walked), nobody walks: the stretch is a gap. A side that is all gap is closed (ped.rs `walk_off_u`); short of one, a walker turns
//! back where it starts. A band set in the editor stays as it was set. Worked out at the start and after an edit of the street paths; a
//! step costs a bit's test, and a short search on the few sections that have a gap.
use crate::graph::F_DECK;
use crate::Sim;

/// the lane data's decks lie this much over the bridge as it was made, and a deck this near in height is the same one (m): the two
/// numbers of wasm/accra-ground street.rs
const DROP: f32 = 0.1;
const TOL: f32 = 1.2;
/// the band's far line this near the edge, or past it, is outside (m; of the bands that stay on a deck the nearest one keeps 0.18)
const EDGE: f32 = 0.1;
/// the ground this far under the deck is no longer beside it (m)
const DOWN: f32 = 0.25;
/// a side is looked at every so far (m); a walker stops this much before the first place outside
const STEP: f32 = 1.0;
const SHORT: f32 = 0.8;
/// what is left open between two gaps, or between one and the corner at the section's end, is closed too if it is no longer than this and
/// than the gap (m); a gap shorter than TOUCH is only the bridge's end touched, where its deck is down on the ground
const LEAST: f32 = 10.0;
const TOUCH: f32 = 3.0;
const CELL: f32 = 32.0;
/// the hand-built interchanges, which are models and no bridges of world.json (x from, to, y from, to: their models' own reach): the Circle
/// and Flowerpot. Every raised deck of theirs has its wall 0.3 m past the road's edge and nothing outside it (their models looked through
/// under each walking line, 26 Dec 2026). Alajo is not here: its bank has a crest to walk on
const BARE: [[f32; 4]; 2] = [[-218.0, 775.0, -4680.0, -4272.0], [7112.0, 7471.0, 1479.0, 2384.0]];
const BARE_WALL: f32 = 0.3;

struct Line { at: Vec<[f32; 6]>, el: f32, er: f32 }

#[derive(Default)]
pub struct NoFoot {
    /// the bridges: x, y, height as it was made, unit left normal, height now at each station; its road's reach left and right
    lines: Vec<Line>,
    /// (section * 2 + side, from, to) along the section, in order; and a bit a section: whether it has any
    gaps: Vec<(u32, f32, f32)>,
    has: Vec<u32>,
    /// a deck's own edge on a side of a section (section * 2 + side, m out from the section's middle, the least along it), in order: nobody
    /// steps aside for a car past it
    rims: Vec<(u32, f32)>,
    /// the places past an edge whose ground the worker is asked for: (section * 2 + side, along it, the deck's height); where; the ground
    ask: Vec<(u32, f32, f32)>,
    pub x: Vec<f32>,
    pub y: Vec<f32>,
    pub z: Vec<f32>,
}

#[inline]
fn key(e: usize, side: i8) -> u32 { e as u32 * 2 + (side < 0) as u32 }
fn cell(x: f32, y: f32) -> u32 { ((((x / CELL).floor() as i32 + 32768) as u32) << 16) | ((y / CELL).floor() as i32 + 32768) as u32 }

impl NoFoot {
    #[inline]
    fn of(&self, e: usize, side: i8) -> &[(u32, f32, f32)] {
        if self.has.get(e >> 5).is_none_or(|w| w >> (e & 31) & 1 == 0) { return &[]; }
        let k = key(e, side);
        let (a, b) = (self.gaps.partition_point(|g| g.0 < k), self.gaps.partition_point(|g| g.0 <= k));
        &self.gaps[a..b]
    }
    /// nobody walks this side of section `e` at all
    #[inline]
    pub fn closed(&self, e: usize, side: i8) -> bool { self.of(e, side).first().is_some_and(|g| g.1 == f32::NEG_INFINITY && g.2 == f32::INFINITY) }
    /// nobody walks this side `s` metres along section `e`
    #[inline]
    pub fn at(&self, e: usize, side: i8, s: f32) -> bool { self.of(e, side).iter().any(|g| s > g.1 && s < g.2) }
    /// where a walker stepping from `s0` to `s1` comes to a gap: its edge (one already in a gap walks out of it)
    #[inline]
    pub fn stop(&self, e: usize, side: i8, s0: f32, s1: f32) -> Option<f32> {
        self.of(e, side).iter().find_map(|g| if s0 <= g.1 && s1 > g.1 { Some(g.1) } else if s0 >= g.2 && s1 < g.2 { Some(g.2) } else { None })
    }
    /// how much of this side of a section `len` long is walked (0 to 1)
    pub fn open(&self, e: usize, side: i8, len: f32) -> f32 {
        1.0 - self.of(e, side).iter().map(|g| g.2.min(len) - g.1.max(0.0)).sum::<f32>() / len.max(0.1)
    }

    /// how far out from the middle of section `e` its deck reaches on side `k` (0 left, 1 right); without end where no bridge carries it
    #[inline]
    pub fn rim(&self, e: usize, k: usize) -> f32 {
        let key = e as u32 * 2 + k as u32;
        self.rims.get(self.rims.partition_point(|r| r.0 < key)).filter(|r| r.0 == key).map_or(f32::INFINITY, |r| r.1)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn bridge(&mut self, x: &[f64], y: &[f64], z: &[f64], z0: &[f64], nx: &[f64], ny: &[f64], el: f32, er: f32) {
        self.lines.push(Line { at: (0..x.len()).map(|i| [x[i], y[i], z0[i], nx[i], ny[i], z[i]].map(|v| v as f32)).collect(), el, er });
    }
    /// none (the sections are about to change)
    pub fn forget(&mut self) { self.gaps.clear(); self.has.clear(); self.rims.clear(); self.ask.clear(); }
}

/// the outside places of a side (metres along its section, in order) made its gaps: `(from, to)`, both infinite where all of it is one.
/// It is walked between `c0` and `c1`, the corners at its ends
fn gaps_of(outside: &[f32], c0: f32, c1: f32) -> Vec<(f32, f32)> {
    let mut v: Vec<(f32, f32)> = Vec::new();
    for &u in outside {
        match v.last_mut() {
            Some(g) if u - SHORT - g.1 <= LEAST.min(g.1 - g.0) => g.1 = u + SHORT,
            _ => v.push((u - SHORT, u + SHORT)),
        }
    }
    v.retain(|g| g.1 - g.0 >= TOUCH || (g.0 <= c0 && g.1 >= c1));
    if let Some(g) = v.first_mut() { if g.0 - c0 <= LEAST.min(g.1 - g.0) { g.0 = f32::NEG_INFINITY; } }
    if let Some(g) = v.last_mut() { if c1 - g.1 <= LEAST.min(g.1 - g.0) { g.1 = f32::INFINITY; } }
    v
}

impl Sim {
    /// the places where the lane data has a footway and the bridge there none, from the bridges given and the sections as they are now:
    /// how many, their ground to be given (`x`, `y`, `z`) and `no_foot_commit` called
    pub(crate) fn no_foot_begin(&mut self) -> usize {
        let mut nf = std::mem::take(&mut self.g.nofoot);
        nf.forget();
        for v in [&mut nf.x, &mut nf.y, &mut nf.z] { v.clear(); }
        if !nf.lines.is_empty() {
            // which pieces of a bridge lie over each cell
            let mut over: Vec<(u32, u32, u32)> = Vec::new();
            for (b, l) in nf.lines.iter().enumerate() {
                let r = l.el.max(l.er) + 1.0;
                for (j, w) in l.at.windows(2).enumerate() {
                    let (x0, x1, y0, y1) = (w[0][0].min(w[1][0]) - r, w[0][0].max(w[1][0]) + r, w[0][1].min(w[1][1]) - r, w[0][1].max(w[1][1]) + r);
                    let (mut x, x1) = ((x0 / CELL).floor() * CELL + CELL * 0.5, x1 + CELL * 0.5);
                    while x < x1 {
                        let mut y = (y0 / CELL).floor() * CELL + CELL * 0.5;
                        while y < y1 + CELL * 0.5 { over.push((cell(x, y), b as u32, j as u32)); y += CELL; }
                        x += CELL;
                    }
                }
            }
            over.sort_unstable();
            for e in 0..self.g.n_edges() {
                if self.g.eflags[e] & F_DECK == 0 { continue; }
                // (the far line of each side's band; none where nobody walks anyway, or where the band was set in the editor)
                let far = [1i8, -1].map(|sd| if self.g.band_edited(e, (sd < 0) as usize).is_some() { None } else { self.walk_band(e, sd).map(|b| b.0[1]) });
                if far == [None, None] { continue; }
                // (only where it is walked: from the corner at one end to the corner at the other)
                let (c0, c1) = self.corners(e);
                let n = ((c1 - c0) / STEP).ceil().max(1.0) as usize;
                let mut rim = [f32::INFINITY; 2];
                for i in 0..=n {
                    let u = c0 + (c1 - c0) * i as f32 / n as f32;
                    let a = self.g.at(e, u);
                    let zd = self.g.deck_z(e, u) - DROP;
                    let Some((b, off, nx, ny, z)) = nf.carries(&over, a.x, a.y, zd) else {
                        if zd.is_finite() && BARE.iter().any(|b| a.x > b[0] && a.x < b[1] && a.y > b[2] && a.y < b[3]) {
                            for k in 0..2 {
                                rim[k] = rim[k].min(self.g.ehw[e] + BARE_WALL);
                                let Some(q) = far[k].filter(|q| *q > self.g.ehw[e]) else { continue };
                                nf.outside(e, k, u, zd, &a, q);
                            }
                        }
                        continue;
                    };
                    let (el, er) = (nf.lines[b].el, nf.lines[b].er);
                    // (the road's left is the bridge's, or its right)
                    let way = if -a.ty * nx + a.tx * ny < 0.0 { -1.0 } else { 1.0 };
                    for k in 0..2 {
                        rim[k] = rim[k].min(if (k == 0) == (way > 0.0) { el - off } else { er + off });
                        let Some(q) = far[k] else { continue };
                        let at = off + if k == 0 { q } else { -q } * way;
                        if at > el - EDGE || -at > er - EDGE {
                            nf.outside(e, k, u, z, &a, q);
                        }
                    }
                }
                for k in 0..2 { if rim[k].is_finite() { nf.rims.push((e as u32 * 2 + k as u32, rim[k])); } }
            }
        }
        let n = nf.x.len();
        nf.z.resize(n, 0.0);
        self.g.nofoot = nf;
        n
    }

    /// the ground given: the stretches with it below them made gaps. Returns how many
    pub(crate) fn no_foot_commit(&mut self) -> usize {
        let mut nf = std::mem::take(&mut self.g.nofoot);
        let mut out: Vec<(u32, f32)> = nf.ask.iter().zip(&nf.z).filter(|(a, z)| a.2 - **z > DOWN).map(|(a, _)| (a.0, a.1)).collect();
        out.sort_by(|a, b| (a.0, a.1).partial_cmp(&(b.0, b.1)).unwrap_or(core::cmp::Ordering::Equal));
        let mut us: Vec<f32> = Vec::new();
        for side in out.chunk_by(|a, b| a.0 == b.0) {
            us.clear();
            us.extend(side.iter().map(|o| o.1));
            let (k, e) = (side[0].0, side[0].0 as usize >> 1);
            let (c0, c1) = self.corners(e);
            for g in gaps_of(&us, c0, c1) {
                nf.gaps.push((k, g.0, g.1));
                if nf.has.is_empty() { nf.has.resize((self.g.n_edges() >> 5) + 1, 0); }
                nf.has[e >> 5] |= 1 << (e & 31);
            }
        }
        // (asked once: their room given back)
        (nf.ask, nf.x, nf.y, nf.z) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
        let n = nf.gaps.len();
        self.g.nofoot = nf;
        n
    }

    /// the room beside side `k` of section `e` for a walker who steps aside: to the nearest wall (Graph::room), and on a bridge no further
    /// than its edge
    #[inline]
    pub(crate) fn step_room(&self, e: usize, k: usize) -> f32 {
        let r = self.g.room(e, k);
        if self.g.eflags[e] & F_DECK == 0 { r } else { r.min(self.g.nofoot.rim(e, k) - self.g.ehw[e]) }
    }

    /// where section `e` is walked between: the corners at its ends (m along it)
    fn corners(&self, e: usize) -> (f32, f32) {
        let len = self.g.elen[e];
        (self.g.nrad[self.g.ea[e] as usize].min(0.45 * len), len - self.g.nrad[self.g.eb[e] as usize].min(0.45 * len))
    }
}

impl NoFoot {
    /// a place outside: side `k` (0 left, 1 right) of section `e`, `u` metres along it at `a`, `q` out from its middle, the deck `z` high
    fn outside(&mut self, e: usize, k: usize, u: f32, z: f32, a: &crate::graph::At, q: f32) {
        let q = if k == 0 { q } else { -q };
        self.ask.push((e as u32 * 2 + k as u32, u, z));
        self.x.push(a.x - a.ty * q);
        self.y.push(a.y + a.tx * q);
    }
    /// the bridge whose deck a road's middle at (x, y), `z` high, lies on: which, how far left of its line, its left normal and its height there
    fn carries(&self, over: &[(u32, u32, u32)], x: f32, y: f32, z: f32) -> Option<(usize, f32, f32, f32, f32)> {
        let c = cell(x, y);
        let mut best: Option<(usize, f32, f32, f32, f32)> = None;
        for &(_, b, j) in over[over.partition_point(|o| o.0 < c)..].iter().take_while(|o| o.0 == c) {
            let (l, j) = (&self.lines[b as usize], j as usize);
            let (p, q) = (l.at[j], l.at[j + 1]);
            let (dx, dy) = (q[0] - p[0], q[1] - p[1]);
            let u = ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy).max(1e-9);
            // (past the bridge's own ends: not on it)
            if (j == 0 && u < -0.01) || (j + 2 == l.at.len() && u > 1.01) { continue; }
            let u = u.clamp(0.0, 1.0);
            let (rx, ry) = (x - p[0] - dx * u, y - p[1] - dy * u);
            let (nx, ny) = (p[3] + (q[3] - p[3]) * u, p[4] + (q[4] - p[4]) * u);
            let off = rx * nx + ry * ny;
            if (rx * ny - ry * nx).abs() > 0.5 || off > l.el || -off > l.er || (p[2] + (q[2] - p[2]) * u - z).abs() > TOL { continue; }
            if best.is_none_or(|w| off.abs() < w.1.abs()) { best = Some((b as usize, off, nx, ny, p[5] + (q[5] - p[5]) * u)); }
        }
        best
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gaps() {
        let at = |a: i32, b: i32| (a..=b).map(|u| u as f32).collect::<Vec<_>>();
        // (a bridge in the middle of a road: one gap, a little longer than it)
        assert_eq!(gaps_of(&at(40, 60), 5.0, 95.0), [(39.2, 60.8)]);
        // (too little road left before it: closed to that end; and at both ends: all of it)
        assert_eq!(gaps_of(&at(12, 60), 5.0, 95.0), [(f32::NEG_INFINITY, 60.8)]);
        assert_eq!(gaps_of(&at(12, 90), 5.0, 95.0), [(f32::NEG_INFINITY, f32::INFINITY)]);
        // (two bridges: apart, and with a few metres between them)
        assert_eq!(gaps_of(&[at(20, 30), at(60, 70)].concat(), 0.0, 100.0).len(), 2);
        assert_eq!(gaps_of(&[at(20, 30), at(38, 70)].concat(), 0.0, 100.0), [(19.2, 70.8)]);
        // (a bridge's end touched: open, unless that is all there is; more left than the gap is long: left open)
        assert_eq!(gaps_of(&at(10, 11), 2.0, 11.0), []);
        assert_eq!(gaps_of(&at(5, 6), 5.0, 6.0), [(f32::NEG_INFINITY, f32::INFINITY)]);
        assert_eq!(gaps_of(&at(10, 14), 1.0, 14.0), [(9.2, f32::INFINITY)]);
        assert_eq!(gaps_of(&[], 0.0, 9.0), []);
    }

    #[test]
    fn walked() {
        let nf = NoFoot { gaps: vec![(6, f32::NEG_INFINITY, f32::INFINITY), (7, 39.2, 60.8)], has: vec![1 << 3], ..NoFoot::default() };
        assert!(nf.closed(3, 1) && !nf.closed(3, -1) && !nf.closed(2, 1) && !nf.closed(400, 1));
        assert!(nf.at(3, -1, 50.0) && !nf.at(3, -1, 39.2) && !nf.at(3, -1, 60.8) && nf.at(3, 1, 0.0));
        // (to its edge from either end; from its edge, away and back; out of it)
        assert_eq!(nf.stop(3, -1, 39.0, 39.5), Some(39.2));
        assert_eq!(nf.stop(3, -1, 39.2, 39.3), Some(39.2));
        assert_eq!(nf.stop(3, -1, 39.2, 39.1), None);
        assert_eq!(nf.stop(3, -1, 61.0, 60.5), Some(60.8));
        assert_eq!(nf.stop(3, -1, 60.8, 60.9), None);
        assert_eq!(nf.stop(3, -1, 50.0, 50.5), None);
        assert!((nf.open(3, -1, 100.0) - 0.784).abs() < 1e-4 && nf.open(3, 1, 100.0) == 0.0 && nf.open(2, 1, 9.0) == 1.0);
    }
}
