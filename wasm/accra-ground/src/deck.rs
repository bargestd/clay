//! Elevated roadway structures (src/gen/deck.ts until 20 Dec 2026; bit for bit with it: tools/terrain/portcheck.mjs and
//! editcheck.mjs), shared by the road chunks (compiled into accra-gen: its roads/decks.rs) and the placed interchanges
//! (kit.rs, in the small module the page's structures worker loads).
//!
//! Elevated parts from the pipeline's elevation solve, built as real structures: a span is a concrete deck with
//! cantilevered edges on a box girder (depth with width), F-shape barriers, hammerhead piers (portal frames under wide
//! decks) placed clear of the roads below, and abutments where it ends; an approach is the same deck between precast
//! panel (MSE) walls down to the ground. Decks meeting other decks (ramps merging, roundabout arcs, side-by-side
//! carriageways) are resolved first: a surface lying on a wider deck is left out (or sunk 3 cm where it only overlaps),
//! and a barrier standing on another deck's surface is dropped, so merges read as one roadway without z-fighting.
use crate::js::{hi, hyp, jround, lo, or1};
use crate::mesh::{Batch, Decal};

/// steepest a deck may climb: steps in the data (a roundabout flattened after the height solve) become ramps
const MAX_GRADE: f64 = 0.08;
const DZ: f64 = 0.9;

// roadKinds.ts: ROAD_Y, DECAL_Y, the layers and the decals' kinds
const ROAD_Y: f64 = 0.0;
const DECAL_Y: f64 = 0.012;
const CB: u8 = 8;
const PNL: u8 = 9;
const DASH: u8 = 1;
const SOLID: u8 = 2;
const LANE: u8 = 3;
const EDGE: u8 = 4;
const JOINT: u8 = 16;

const BAR_H: f64 = 1.07;
const BAR_W: f64 = 0.5;
const SLAB: f64 = 0.32;
const STEP: f64 = 3.0;
const PIER_EVERY: f64 = 28.0;
/// an approach lower than this above the ground under its middle takes the ground's height where the ground is higher (its
/// edges, on a cross slope): a ramp's last metres were sinking into sloping ground
const LOW: f64 = 1.5;
/// an approach carries no barrier where it is lower than this (the last metres of a ramp, the run-out beyond it)
const BAR_FROM: f64 = 0.6;
/// the parapet-and-railing edge (`Env::railed`): parapet height and width, post height above it, rail heights
const RAIL_H: f64 = 0.55;
const RAIL_W: f64 = 0.35;
const RAIL_POST: f64 = 0.65;
const RAILS: [f64; 3] = [0.18, 0.38, 0.58];
const WHITE: [u8; 3] = [255; 3];
const CONCRETE: [u8; 3] = [214, 212, 206];
const CONCRETE_DK: [u8; 3] = [196, 194, 188];
const PANEL: [u8; 3] = [206, 202, 194];
const STEEL: [u8; 3] = [128, 132, 136];
/// the paint at the foot of a railway's pier or abutment (Liberation Road), bottom up: green, gold, red up to (m over the
/// ground)
pub const FLAG_BANDS: [(f64, [u8; 3]); 3] = [(1.2, [70, 140, 92]), (2.0, [236, 196, 70]), (2.8, [196, 70, 58])];
/// a finger joint's steel across the deck: this far along it each side of the joint's line (m)
const JOINT_HALF: f64 = 0.34;

/// where a deck stands
pub trait Env {
    fn ground(&self, x: f64, y: f64) -> f64;
    /// the ground before any grading: heights given over the ground are above this, so a deck over a cutting stays at the
    /// level of the land it was built on (none: the ground)
    fn natural(&self, _x: f64, _y: f64) -> Option<f64> { None }
    /// whether a road is below (piers keep clear)
    fn in_road(&self, x: f64, y: f64) -> bool;
    /// whether the deck is cut there, not ended (no abutment)
    fn cut(&self, _x: f64, _y: f64) -> bool { false }
    /// whether another deck passes over (x, y) between two heights (lamp posts are left out under it)
    fn overhead(&self, _x: f64, _y: f64, _z0: f64, _z1: f64) -> bool { false }
    /// the deck's edge: a low concrete parapet carrying a steel railing of posts and three rails (Kwame Nkrumah
    /// Interchange and others, from Street View), or an F-shape concrete barrier
    fn railed(&self) -> bool { false }
}

/// what a deck is, but for its line
#[derive(Clone, Copy, Default)]
pub struct Make {
    pub k: f64,
    pub w: f64,
    pub span: bool,
    pub layer: u8,
    pub lanes: f64,
    pub oneway: bool,
    /// the road surface and its markings only: what carries it is a model (pack bridge kind 2, pipeline drawn.py)
    pub bare: bool,
    /// a railway's span (pack bridge kind 3, pipeline railbridges.py): no lamps or markings, a two-column pier, its ends
    /// closed by the abutments of the banks
    pub track: bool,
    /// its heights are absolute, not over the ground
    pub abs: bool,
}
/// a point of the line it is made from: x, y, height, and the pipeline's flags (bit 0, 1: no barrier on the left, right; 2 to
/// 6: how it overlaps other decks; 7: an expansion joint)
pub type Pt = (f64, f64, f64, u8);

/// resampled every <= 3 m
pub struct Deck {
    m: Make,
    hw: f64,
    x: Vec<f64>,
    y: Vec<f64>,
    z: Vec<f64>,
    /// the ground, and the unit left normal (mitred)
    g: Vec<f64>,
    nx: Vec<f64>,
    ny: Vec<f64>,
    /// how far the surface is sunk
    low: Vec<f32>,
    /// per segment: the surface covered by another deck; the barriers left and right
    hide: Vec<u8>,
    bar: [Vec<u8>; 2],
    /// per point, the edge lines left and right: 0 as painted, 1 a lane line, 2 none
    edge: [Vec<u8>; 2],
    /// whether its ends are closed
    cap: [bool; 2],
    /// the wedges to fill where its ends meet others': height and ring
    fills: Vec<(f64, Vec<f64>)>,
    /// the points an expansion joint crosses the deck at (roads.py deck_joints)
    joints: Vec<usize>,
    bb: [f64; 4],
}

impl Deck {
    /// a centreline resampled (heights interpolated, flags from the nearer end)
    pub fn new(m: Make, line: &[Pt], env: &dyn Env) -> Option<Deck> {
        let mut o: Vec<Pt> = Vec::with_capacity(line.len());
        for p in line { if o.last().is_some_and(|q| hyp(p.0 - q.0, p.1 - q.1) < 0.05) { continue; } o.push(*p); }
        if o.len() < 2 { return None; }
        let (mut x, mut y, mut e, mut f, mut joints) = (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
        for w in o.windows(2) {
            let (a, b) = (w[0], w[1]);
            let l = hyp(b.0 - a.0, b.1 - a.1);
            let c = hi(1.0, (l / STEP).ceil()) as usize;
            // (an expansion joint at a given vertex only: bit 7 is not spread to the vertices put in between)
            if a.3 & 128 != 0 { joints.push(x.len()); }
            for j in 0..c {
                let t = j as f64 / c as f64;
                x.push(a.0 + (b.0 - a.0) * t);
                y.push(a.1 + (b.1 - a.1) * t);
                e.push(a.2 + (b.2 - a.2) * t);
                f.push((if t < 0.5 { a.3 } else { b.3 }) & 127);
            }
        }
        let l = o[o.len() - 1];
        if l.3 & 128 != 0 { joints.push(x.len()); }
        x.push(l.0);
        y.push(l.1);
        e.push(l.2);
        f.push(l.3 & 127);
        let n = x.len();
        if m.track { joints.clear(); }
        let mut d = Deck { m, hw: m.w / 2.0, z: vec![0.0; n], g: vec![0.0; n], nx: vec![0.0; n], ny: vec![0.0; n], low: vec![0.0; n], hide: vec![0; n], bar: [vec![1; n], vec![1; n]],
            edge: [vec![0; n], vec![0; n]], cap: [!m.track; 2], fills: Vec::new(), joints, bb: [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], x, y };
        let r = d.hw + 1.0;
        for i in 0..n {
            let (x, y) = (d.x[i], d.y[i]);
            let g = env.ground(x, y);
            d.g[i] = g;
            d.z[i] = if m.abs { hi(e[i], g + ROAD_Y + 0.02) } else if let Some(q) = env.natural(x, y) { hi(q + e[i], g + ROAD_Y + 0.02) } else { g + e[i] };
            let (p, q) = (i.saturating_sub(1), (n - 1).min(i + 1));
            let (mut tx, mut ty) = (d.x[q] - d.x[p], d.y[q] - d.y[p]);
            let tl = or1(hyp(tx, ty));
            tx /= tl;
            ty /= tl;
            d.nx[i] = -ty;
            d.ny[i] = tx;
            d.bb = [lo(d.bb[0], x - r), lo(d.bb[1], y - r), hi(d.bb[2], x + r), hi(d.bb[3], y + r)];
        }
        for i in 0..n - 1 {
            let f = f[i] | f[i + 1];
            if f & 1 != 0 { d.bar[0][i] = 0; }
            if f & 2 != 0 { d.bar[1][i] = 0; }
        }
        // where it overlaps another deck at about its height, as the pipeline found it over the whole city (decks in other
        // chunks: `resolve` sees only this chunk's): the surface sunk under the wider deck's, the edge lines on the other's
        // surface left out (the narrower) or painted as lane lines (the wider). Not on a railway's bank or span (its bits
        // mean other things)
        if !m.track {
            for (i, f) in f.iter().enumerate() {
                if f & 64 != 0 { d.low[i] = 0.03; }
                d.edge[0][i] = if f & 4 != 0 { 2 } else if f & 8 != 0 { 1 } else { 0 };
                d.edge[1][i] = if f & 16 != 0 { 2 } else if f & 32 != 0 { 1 } else { 0 };
            }
        }
        d.relax();
        Some(d)
    }
    /// its points and half width
    pub fn line(&self) -> (&[f64], &[f64], f64) { (&self.x, &self.y, self.hw) }
    /// whether it passes over (x, y) between two heights
    pub fn over(&self, x: f64, y: f64, z0: f64, z1: f64) -> bool {
        let r = self.hw + 0.6;
        x >= self.bb[0] && x <= self.bb[2] && y >= self.bb[1] && y <= self.bb[3]
            && (0..self.x.len()).any(|i| self.z[i] > z0 && self.z[i] < z1 && hyp(self.x[i] - x, self.y[i] - y) < r)
    }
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

/// Decks that meet, resolved:
///  - ends that meet (pieces of one way, a ramp running onto a roundabout, a road forking at the foot of a ramp) take the
///    higher height, then the decks are evened out again (`relax`); they need no abutment face, and the wedges their
///    square-cut ends leave where they meet at an angle are filled with road surface;
///  - of two decks over each other at about one height the wider's surface shows (of two as wide, the first's): the other's
///    is hidden only where all of it lies on the wider's (where its centre was in it but its outer half beyond its edge, a
///    hole showed what was under it, a ramp merging at the Kwame Nkrumah Interchange, 10 Nov 2026), and sunk elsewhere;
///  - an end that runs into another deck at about its height needs no abutment face, and barriers standing on another
///    deck's surface go, whichever deck wins;
///  - edge lines lying on another deck's surface: a ramp's where it tapers out of a deck or runs beside it go (they were
///    painted across the deck's lanes); the deck's own edge line where the ramp's lane runs beside it becomes a lane line,
///    dashed (Kobina, 10 Nov 2026, at the Flowerpot: "the over-extended lane demarcation"); as the pipeline's
///    parapet_flags: the narrower's edge line goes in the wider's lanes and on the side facing it within half a metre of
///    its edge, its outer one stays. Not where the two meet end to end: pieces of one road.
/// A point past a deck's square-cut end is not on it (skipping the end segment alone let the segment before it answer from
/// 3 m back: a ramp's first metres beyond a wider span were "on" the span and left out).
pub fn resolve(ds: &mut [Deck]) {
    let count = ds.len();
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
    for j in &joints {
        let (mut pts, mut z) = (Vec::new(), f64::NEG_INFINITY);
        for &(d, i) in &j.ends {
            let d = &ds[d];
            pts.extend_from_slice(&[d.x[i] + d.nx[i] * d.hw, d.y[i] + d.ny[i] * d.hw, d.x[i] - d.nx[i] * d.hw, d.y[i] - d.ny[i] * d.hw]);
            if d.z[i] > z { z = d.z[i]; }
        }
        let mut ring = Vec::new();
        hull(&pts, &mut ring);
        if ring.len() >= 6 { ds[j.ends[0].0].fills.push((z, ring)); }
    }
    for i in 0..count { for j in 0..count {
        if i == j { continue; }
        let (p, q) = ds.split_at_mut(i.max(j));
        let (a, b) = if i < j { (&p[i], &mut q[0]) } else { (&q[0], &mut p[j]) };
        if !(a.bb[0] > b.bb[2] || b.bb[0] > a.bb[2] || a.bb[1] > b.bb[3] || b.bb[1] > a.bb[3]) { meet(a, b); }
    } }
}

/// what deck `a` does to `b` where they lie over each other
fn meet(a: &Deck, b: &mut Deck) {
    let wins = a.m.w > b.m.w + 0.25 || ((a.m.w - b.m.w).abs() <= 0.25 && a.m.k < b.m.k);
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
        for j in 0..n - 1 { if inside[j] && inside[j + 1] { b.hide[j] = 1; } }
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
            if b.bar[s][j] == 0 { continue; }
            let (d, za) = a.near(mx + nx * o * side, my + ny * o * side);
            if d < a.hw - 0.05 && (za - mz).abs() < DZ { b.bar[s][j] = 0; }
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
            if wins { if da < a.hw - 0.6 || (da < dc && da < a.hw + 0.5) { *f = 2; } } else if da < a.hw + 0.5 && 1 > *f { *f = 1; }
        }
    }
}

type P3 = [f64; 3];
const CNR: [[f64; 2]; 4] = [[1.0, 1.0], [-1.0, 1.0], [-1.0, -1.0], [1.0, -1.0]];

/// a point along a deck: where, and its left normal
struct At { x: f64, y: f64, z: f64, nx: f64, ny: f64 }

impl Deck {
    #[inline]
    fn p(&self, i: usize, off: f64, dz: f64, low: f64) -> P3 { [self.x[i] + self.nx[i] * off, self.y[i] + self.ny[i] * off, self.z[i] + dz - low] }
    /// an approach near the ground under its middle (LOW)
    fn is_low(&self, i: usize) -> bool { !self.m.span && !self.m.bare && self.z[i] - self.g[i] < LOW }
    /// a point of the road surface: on a low approach never under the ground there
    fn top(&self, env: &dyn Env, i: usize, off: f64) -> P3 {
        let mut p = self.p(i, off, 0.0, self.low[i] as f64);
        if self.is_low(i) { p[2] = hi(p[2], env.ground(p[0], p[1]) + ROAD_Y + 0.02); }
        p
    }

    /// the deck, what carries it, its lamps and its paint
    pub fn build(&self, env: &dyn Env, s: &mut Batch, dec: &mut Decal) {
        let d = self;
        let (n, hw, w, span, railed) = (d.x.len(), d.hw, d.m.w, d.m.span, env.railed());
        let depth = lo(2.2, hi(1.3, 1.15 + 0.035 * w));                  // of the girder
        let (web_top, web_bot) = (lo(hw - 0.6, 0.34 * w), hi(0.9, 0.24 * w));
        let bw = if railed { RAIL_W } else { BAR_W };
        // the left half's outline (out, up, colour) from the road edge outwards and down
        let profile = |bar: bool, o: &mut Vec<(f64, f64, [u8; 3])>| {
            o.clear();
            let e = if bar { hw + bw } else { hw };
            o.push((hw, 0.0, CONCRETE));
            if bar && railed { o.extend_from_slice(&[(hw + 0.03, RAIL_H, CONCRETE), (e, RAIL_H, CONCRETE)]); }
            else if bar { o.extend_from_slice(&[(hw + 0.06, 0.07, CONCRETE), (hw + 0.24, 0.3, CONCRETE), (hw + 0.32, BAR_H, CONCRETE), (e, BAR_H, CONCRETE)]); }
            o.push((e, -SLAB, CONCRETE_DK));
            if span { o.extend_from_slice(&[(web_top, -0.5, CONCRETE_DK), (web_bot, -depth, CONCRETE_DK), (0.0, -depth, CONCRETE_DK)]); }
        };
        let (mut prof, mut ra, mut rb) = (Vec::new(), Vec::new(), Vec::new());
        for i in 1..n {
            let a = i - 1;
            if d.hide[a] != 0 { continue; }                              // covered by another deck: nothing of this one shows here
            // the road surface (a low approach in two halves, each edge and the middle on or above the ground)
            let c = [d.top(env, a, hw), d.top(env, a, -hw), d.top(env, i, -hw), d.top(env, i, hw)];
            let v = |s: &mut Batch, p: P3| s.v(p[0], p[1], p[2], d.m.layer, WHITE);
            if d.is_low(a) || d.is_low(i) {
                let (am, bm) = (d.top(env, a, 0.0), d.top(env, i, 0.0));
                let (va, vb) = (v(s, am), v(s, bm));
                let (p, q) = (v(s, c[0]), v(s, c[3]));
                s.quad(p, va, vb, q);
                let (p, q) = (v(s, c[1]), v(s, c[2]));
                s.quad(va, p, q, vb);
            } else {
                let q = c.map(|p| v(s, p));
                s.quad(q[0], q[1], q[2], q[3]);
            }
            // both halves: barrier, slab edge, girder (spans) or panel wall down to the ground (approaches)
            if d.m.bare { continue; }
            let tall = span || lo(d.z[a] - d.g[a], d.z[i] - d.g[i]) >= BAR_FROM;
            for (e, side) in [1.0, -1.0].into_iter().enumerate() {
                let bar = tall && d.bar[e][a] != 0;
                profile(bar, &mut prof);
                for (k, r) in [(a, &mut ra), (i, &mut rb)] {
                    r.clear();
                    for &(o, dz, col) in &prof {
                        let p = d.p(k, o * side, dz, if dz >= 0.0 && o <= hw + 0.01 { d.low[k] as f64 } else { 0.0 });
                        r.push(s.v(p[0], p[1], p[2], CB, col));
                    }
                }
                for j in 0..prof.len() - 1 { if side == 1.0 { s.quad(ra[j], rb[j], rb[j + 1], ra[j + 1]); } else { s.quad(ra[j], ra[j + 1], rb[j + 1], rb[j]); } }
                if bar && railed { d.railing(s, a, i, side, hw + bw / 2.0); }
                if !span {
                    // precast panel wall from the slab edge down to the ground on its own side
                    let o = (if bar { hw + bw } else { hw }) * side;
                    let (pa, pb) = (d.p(a, o, -SLAB, 0.0), d.p(i, o, -SLAB, 0.0));
                    let (ga, gb) = (env.ground(pa[0], pa[1]) - 0.35, env.ground(pb[0], pb[1]) - 0.35);
                    if pa[2] - ga > 0.05 || pb[2] - gb > 0.05 {
                        let q = [pa, pb, [pb[0], pb[1], lo(gb, pb[2])], [pa[0], pa[1], lo(ga, pa[2])]].map(|p| s.v(p[0], p[1], p[2], PNL, PANEL));
                        if side == 1.0 { s.quad(q[0], q[1], q[2], q[3]); } else { s.quad(q[0], q[3], q[2], q[1]); }
                    }
                }
            }
        }
        // ends: girder sections closed (spans) or an abutment face down to the ground, unless the end is a chunk cut
        for (i, e, h) in [(0, 0, 0), (n - 1, 1, n - 2)] {
            if d.m.bare || !d.cap[e] || d.hide[h] != 0 || env.cut(d.x[i], d.y[i]) || d.z[i] - d.g[i] < 0.4 { continue; }
            let (ob, bot) = (hw + bw, if span { -depth } else { d.g[i] - d.z[i] - 0.35 });
            let (lay, col) = if span { (CB, CONCRETE_DK) } else { (PNL, PANEL) };
            let c = [(ob, 0.0), (-ob, 0.0), (-ob, bot), (ob, bot)].map(|(o, h)| { let p = d.p(i, o, h, 0.0); s.v(p[0], p[1], p[2], lay, col) });
            // faces outward along the deck: +t at the end, -t at the start
            if e == 1 { s.quad(c[0], c[1], c[2], c[3]); } else { s.quad(c[0], c[3], c[2], c[1]); }
        }
        // the wedges at its joints with other decks, a centimetre under the surfaces that overlap them
        for (z, ring) in &d.fills {
            let first = s.base + s.nv;
            for p in ring.chunks_exact(2) { s.v(p[0], p[1], hi(z - 0.012, env.ground(p[0], p[1]) + ROAD_Y + 0.008), d.m.layer, WHITE); }
            for k in 1..ring.len() as u32 / 2 - 1 { s.tri(first, first + k, first + k + 1); }
        }
        if span && !d.m.bare { d.piers(env, s, depth); }
        if d.m.track { return; }
        if !d.m.bare { d.lights(env, s, bw, if railed { RAIL_H } else { BAR_H }); }
        d.markings(env, dec);
    }

    /// The expansion joints across it (Kobina, 15 Nov 2026: "the circle interchange has expansion gaps you left as holes. fill
    /// them to match the design", with a picture of a steel finger joint): at each vertex the pipeline flagged, a decal from
    /// one edge of the road to the other, JOINT_HALF along each side, on the deck's grade there. Called once every deck of
    /// the chunk is built, so all their paint stops at it, a ramp's lines running onto a wider deck's joint too. The decal
    /// shader draws the plates, their fingers and bolts (DK.joint).
    pub fn joints(&self, env: &dyn Env, dec: &mut Decal) {
        let (d, n) = (self, self.x.len());
        for &i in &d.joints {
            if (i > 0 && d.hide[i - 1] != 0) || (i < n - 1 && d.hide[i] != 0) { continue; }
            let (a, b) = (i.saturating_sub(1), (n - 1).min(i + 1));
            let run = or1(hyp(d.x[b] - d.x[a], d.y[b] - d.y[a]));
            let (tx, ty, grade) = ((d.x[b] - d.x[a]) / run, (d.y[b] - d.y[a]) / run, (d.z[b] - d.z[a]) / run);
            let z = d.top(env, i, 0.0)[2] + DECAL_Y;
            let q = [[-1.0, -1.0], [1.0, -1.0], [1.0, 1.0], [-1.0, 1.0]].map(|[u, w]: [f64; 2]| {
                let (al, ac) = (u * JOINT_HALF, w * d.hw);
                dec.v(d.x[i] + tx * al + d.nx[i] * ac, d.y[i] + ty * al + d.ny[i] * ac, z + grade * al, al, ac, [JOINT, 255, 0, 0])
            });
            dec.quad_up(q[0], q[1], q[2], q[3]);
        }
    }

    /// the low parapet's steel railing on one side between vertices a and b (<= 3 m apart): a post at a, and three rails; `o`
    /// the parapet's middle from the centreline
    fn railing(&self, s: &mut Batch, a: usize, b: usize, side: f64, o: f64) {
        // the post: a short member across vertex a only
        let (pa, pb) = (self.p(a, o * side, RAIL_H, 0.0), self.p(b, o * side, RAIL_H, 0.0));
        let dl = or1(hyp(pb[0] - pa[0], pb[1] - pa[1]));
        let (ux, uy) = ((pb[0] - pa[0]) / dl * 0.05, (pb[1] - pa[1]) / dl * 0.05);
        let (nx, ny) = ((pb[1] - pa[1]) / dl * 0.05 * side, -(pb[0] - pa[0]) / dl * 0.05 * side);
        let c = CNR.map(|[u, v]| [pa[0] + ux * u + nx * v, pa[1] + uy * u + ny * v]);
        let l = c.map(|[x, y]| s.v(x, y, pa[2], CB, STEEL));
        let h = c.map(|[x, y]| s.v(x, y, pa[2] + RAIL_POST, CB, STEEL));
        // (u, n) with n the right normal times `side` runs clockwise seen from above when side is 1: wound to face out
        for k in 0..4 { let q = (k + 1) % 4; if side == 1.0 { s.quad(l[k], h[k], h[q], l[q]); } else { s.quad(l[k], l[q], h[q], h[k]); } }
        // the rails, 6 cm thick: inner and outer faces and the top, wound outwards whichever side the railing is on
        const T: f64 = 0.06;
        for r in RAILS {
            let mut row = |h: f64| [(a, o - T / 2.0), (b, o - T / 2.0), (b, o + T / 2.0), (a, o + T / 2.0)].map(|(i, off)| { let p = self.p(i, off * side, h, 0.0); s.v(p[0], p[1], p[2], CB, STEEL) });
            let (p, q) = (row(RAIL_H + r), row(RAIL_H + r + 0.06));
            for [w, x, y, z] in [[p[0], p[1], q[1], q[0]], [p[2], p[3], q[3], q[2]], [q[0], q[1], q[2], q[3]]] { if side == 1.0 { s.quad(w, x, y, z); } else { s.quad(w, z, y, x); } }
        }
    }

    /// hammerhead piers (portal frames under decks over 11 m) every ~28 m where the deck is high enough, clear of the roads
    /// below
    fn piers(&self, env: &dyn Env, s: &mut Batch, depth: f64) {
        let (d, n) = (self, self.x.len());
        let mut cum = vec![0.0; n];
        for i in 1..n { cum[i] = cum[i - 1] + hyp(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]); }
        let total = cum[n - 1];
        if total < 8.0 { return; }
        let at = |along: f64| {
            let mut i = 1;
            while i < n - 1 && cum[i] < along { i += 1; }
            let f = hi(0.0, lo(1.0, (along - cum[i - 1]) / hi(1e-6, cum[i] - cum[i - 1])));
            let lerp = |a: &[f64]| a[i - 1] + (a[i] - a[i - 1]) * f;
            let (nx, ny) = (lerp(&d.nx), lerp(&d.ny));
            let nl = or1(hyp(nx, ny));
            At { x: lerp(&d.x), y: lerp(&d.y), z: lerp(&d.z), nx: nx / nl, ny: ny / nl }
        };
        let portal = d.m.w > 11.0 || d.m.track;                          // (a railway's: two round columns on a cap, Liberation Road)
        let legs: &[f64] = if portal { &[-0.3, 0.3] } else { &[0.0] };
        let clear = |p: &At| legs.iter().all(|o| {
            let (x, y, tx, ty) = (p.x + p.nx * (o * d.m.w), p.y + p.ny * (o * d.m.w), p.ny, -p.nx);
            [[0.0, 0.0], [0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]].iter().all(|[u, v]: &[f64; 2]| !env.in_road(x + tx * u * 0.7 + p.nx * v, y + ty * u * 0.7 + p.ny * v))
        });
        let shallow = |p: &At| p.z - env.ground(p.x, p.y) < depth + 2.2;
        let mut last = -1e9;
        let n0 = hi(1.0, jround(total / PIER_EVERY));
        for k in 1..n0 as usize + if total > 40.0 { 0 } else { 1 } {
            let s0 = if total > 40.0 { total * k as f64 / n0 } else { total / 2.0 };
            let mut chosen = None;
            for off in [0.0, 1.5, -1.5, 3.0, -3.0, 4.5, -4.5, 6.0, -6.0, 8.0, -8.0, 10.0, -10.0] {
                let sa = s0 + off;
                if sa < 4.0 || sa > total - 4.0 { continue; }
                let p = at(sa);
                if !shallow(&p) && clear(&p) { chosen = Some(p); break; }
            }
            let p = match chosen {
                Some(p) => p,
                None => {
                    if s0 - last < 45.0 { continue; }
                    let p = at(s0);
                    if shallow(&p) { continue; }
                    p
                }
            };
            last = s0;
            pier(env, s, &p, d.m.w, depth, portal, d.m.track);
        }
    }

    /// lamp posts on the barriers every ~36 m, alternating sides on wide decks
    fn lights(&self, env: &dyn Env, s: &mut Batch, bw: f64, bar_h: f64) {
        let d = self;
        let (mut acc, mut next, mut side) = (0.0, 14.0, 1.0);
        for i in 1..d.x.len() {
            acc += hyp(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]);
            if acc < next { continue; }
            next += 36.0;
            let sd = if d.m.w > 9.0 { side = -side; side } else { 1.0 };
            if d.hide[i - 1] != 0 || d.bar[if sd == 1.0 { 0 } else { 1 }][i - 1] == 0 || d.z[i] - d.g[i] < 1.5 { continue; }
            let o = (d.hw + bw * 0.6) * sd;
            let (nx, ny, z0, z1) = (d.nx[i], d.ny[i], d.z[i] + bar_h, d.z[i] + 10.5);
            let (x, y) = (d.x[i] + nx * o, d.y[i] + ny * o);
            let (hx, hy) = (x - nx * sd * 1.9, y - ny * sd * 1.9);
            if env.overhead(x, y, d.z[i] + 1.5, z1 + 0.5) || env.overhead(hx, hy, d.z[i] + 1.5, z1 + 0.5) { continue; }
            let (r, tx, ty) = (0.09, ny, -nx);
            let mut member = |cx: f64, cy: f64, a: [f64; 2], b: [f64; 2], h0: f64, h1: f64| {
                let c = CNR.map(|[u, v]| [cx + a[0] * u + b[0] * v, cy + a[1] * u + b[1] * v]);
                let l = c.map(|[x, y]| s.v(x, y, h0, CB, STEEL));
                let t = c.map(|[x, y]| s.v(x, y, h1, CB, STEEL));
                for k in 0..4 { let q = (k + 1) % 4; s.quad(l[k], l[q], t[q], t[k]); }
                s.quad(t[0], t[1], t[2], t[3]);
            };
            member(x, y, [tx * r, ty * r], [nx * r, ny * r], z0, z1);
            // arm over the carriageway and the lamp head
            member(x - nx * sd * 1.0, y - ny * sd * 1.0, [tx * 0.05, ty * 0.05], [nx * 1.0, ny * 1.0], z1 - 0.1, z1);
            member(hx, hy, [tx * 0.18, ty * 0.18], [nx * 0.32, ny * 0.32], z1 - 0.22, z1 - 0.02);
        }
    }

    /// centre line (two-way), lane lines, edge lines; none where the surface is covered
    fn markings(&self, env: &dyn Env, dec: &mut Decal) {
        let (d, n, w, hw) = (self, self.x.len(), self.m.w, self.hw);
        if w < 5.5 { return; }
        let mut lines: Vec<(f64, f64, u8)> = Vec::new();
        if !d.m.oneway { lines.push((0.0, 0.06, if w >= 12.0 { SOLID } else { DASH })); }
        let per = if d.m.oneway { hi(1.0, d.m.lanes) } else { hi(1.0, (d.m.lanes / 2.0).floor()) };
        let lw = (if d.m.oneway { w } else { hw }) / per;
        for li in 1..per as usize {
            let o = li as f64 * lw;
            if d.m.oneway { lines.push((-hw + o, 0.06, LANE)); } else { lines.extend_from_slice(&[(o, 0.06, LANE), (-o, 0.06, LANE)]); }
        }
        if w >= 6.0 { lines.extend_from_slice(&[(hw - 0.35, 0.075, EDGE), (-(hw - 0.35), 0.075, EDGE)]); }
        for (o, mw, kind) in lines {
            // (an edge line where it lies on another deck: a lane line, or none)
            let fl = (kind == EDGE).then(|| &d.edge[if o > 0.0 { 0 } else { 1 }]);
            let (mut prev, mut al) = (None, 0.0);
            for i in 0..n {
                if i > 0 { al += hyp(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]); }
                let kv = match fl.map_or(0, |f| f[i]) { 0 => kind, 1 => LANE, _ => 0 };
                if (i > 0 && d.hide[i - 1] != 0) || kv == 0 { prev = None; continue; }
                let (nx, ny) = (d.nx[i], d.ny[i]);
                let [cx, cy, z] = d.top(env, i, o);
                let z = z + DECAL_Y;
                let mut pair = |k: u8| (dec.v(cx + nx * mw, cy + ny * mw, z, al, -1.0, [k, 220, 7, 0]), dec.v(cx - nx * mw, cy - ny * mw, z, al, 1.0, [k, 220, 7, 0]));
                let (l, r) = pair(kv);
                if let Some((pl, pr, pk)) = prev {
                    // (the kind changes here: the segment arriving in the one it had, the line going on in this one)
                    let (l, r) = if pk == kv { (l, r) } else { pair(pk) };
                    dec.quad_up(pl, pr, r, l);
                }
                prev = Some((l, r, kv));
            }
        }
    }
}

/// one pier: a round column under a hammerhead, or two under a cross beam (a railway's slimmer, nearly round, on a shallower
/// cap, painted at the foot in the flag's bands)
fn pier(env: &dyn Env, s: &mut Batch, p: &At, w: f64, depth: f64, portal: bool, track: bool) {
    let (tx, ty, zb) = (p.ny, -p.nx, p.z - depth);                       // along the deck; the girder's soffit
    // an octagonal prism round (cx, cy), half-sizes along and across at its foot and its top, between two heights
    let mut prism = |c: [f64; 2], r0: [f64; 2], r1: [f64; 2], h0: f64, h1: f64, top: bool, col: [u8; 3]| {
        let mut ring = |[a, b]: [f64; 2], h: f64| {
            let ch = lo(a, b) * 0.35;
            [[a, b - ch], [a - ch, b], [-a + ch, b], [-a, b - ch], [-a, -b + ch], [-a + ch, -b], [a - ch, -b], [a, -b + ch]]
                .map(|[u, v]| s.v(c[0] + tx * u + p.nx * v, c[1] + ty * u + p.ny * v, h, CB, col))
        };
        let (a, b) = (ring(r0, h0), ring(r1, h1));
        // the outline runs counter-clockwise seen from above ((t, n, up) is right-handed like the map axes)
        for k in 0..8 { let q = (k + 1) % 8; s.quad(a[k], a[q], b[q], b[k]); }
        if top { for k in 1..7 { s.tri(b[0], b[k], b[k + 1]); } }
    };
    let c = [p.x, p.y];
    if !portal {
        let (col_top, g) = (zb - 1.5, env.ground(p.x, p.y));
        prism(c, [0.6, 0.85], [0.6, 0.85], g - 0.6, col_top, false, CONCRETE);
        let reach = hi(1.2, lo(w / 2.0 - 0.4, 0.36 * w));
        prism(c, [0.6, 0.85], [0.75, reach], col_top, zb, true, CONCRETE);          // the hammerhead
        prism(c, [1.4, 1.6], [1.4, 1.6], g - 0.5, g + 0.08, true, CONCRETE);        // footing pad
        return;
    }
    let (beam, ob, r) = (if track { 1.0 } else { 1.6 }, 0.3 * w, if track { 0.55 } else { 0.65 });
    for o in [-ob, ob] {
        let q = [p.x + p.nx * o, p.y + p.ny * o];
        let g = env.ground(q[0], q[1]);
        let mut h0 = g - 0.6;
        if track { for (up, col) in FLAG_BANDS { prism(q, [r, r], [r, r], h0, g + up, false, col); h0 = g + up; } }
        prism(q, [r, r], [r, r], h0, zb - beam, false, CONCRETE);
        prism(q, [1.4, 1.4], [1.4, 1.4], g - 0.5, g + 0.08, true, CONCRETE);
    }
    let half = [if track { 0.7 } else { 0.8 }, ob + if track { 0.8 } else { 0.9 }];
    prism(c, half, half, zb - beam, zb, true, CONCRETE);                            // cross beam
}
