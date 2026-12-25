//! Boats under way (src/sea/objects.ts `boatrun`: a line drawn on the water, out along it and back, or round where it ends by its
//! start). Each run is a table of where a boat is every tenth of a second, made once when it is drawn: she keeps to her speed, slows for
//! a bend and gathers way after it. All else follows from the clock: where every boat is now, which way she lies, how she leans, and the
//! way she came by, which her wake is made of (src/render/gpuocean/wake.wgsl). Nothing is kept from frame to frame. The page asks for
//! the boats and the wakes, the place worker for the boats alone (buoy.rs), by one clock.
//! Lengths in m, x and z three.js' (z south); times in s.

use crate::driven::Kept;
use crate::js;
use crate::view;
use std::sync::OnceLock;

/// a boat's row for the wake: x, z of her middle, the way she heads (x, z), her speed, half her length, how strong a wake, how long it is
/// followed back (s)
pub const HEAD: usize = 8;
/// the way she came by: this many places, each x, z and the velocity she had there (x, z)
pub const NODES: usize = 80;
pub const TRAIL: usize = HEAD + NODES * 4;
/// how far back it goes (s, and m at most: what a tile of the wakes' picture holds)
pub const LASTS: f64 = 34.0;
/// the most waves of passing boats a hull is asked about at once (`passing`)
pub const PASSING: usize = 12;
pub(crate) const LONGEST: f64 = 200.0;
/// the places lie closer together near her: the k'th is this old (0 to 1 of all of it)
pub fn aged(k: usize) -> f64 { AGED.get_or_init(|| std::array::from_fn(|k| (k as f64 / (NODES - 1) as f64).powf(1.5)))[k] }
static AGED: OnceLock<[f64; NODES]> = OnceLock::new();
/// a kind of boat that goes: half her length and her beam (m), the most she does (m/s), how hard she is turned (m/s2 to the side), how
/// she gathers way and loses it (m/s2), and which paintings are hers
pub struct Craft { pub half: f64, pub beam: f64, pub top: f64, sideways: f64, gathers: f64, slows: f64, pub first: usize, pub paintings: usize }
/// the big canoes with an outboard, and the jet skis (craft.rs CANOE, JET)
pub const CRAFTS: [Craft; 2] = [
    Craft { half: 7.0, beam: 1.9, top: 12.0, sideways: 1.5, gathers: 0.35, slows: 0.6, first: 0, paintings: 4 },
    Craft { half: 1.68, beam: 1.24, top: 16.0, sideways: 6.0, gathers: 2.6, slows: 3.0, first: 4, paintings: 3 },
];
/// how many paintings there are of all of them, the most boats all the runs may have, and how far off one is still drawn (m)
pub const DESIGNS: usize = 7;
const BOATS: usize = 48;
/// of how many of the nearest it is asked whether their wakes are in the picture
const NEAR: usize = 12;
const SEEN: f64 = 1200.0;
/// or where she is no more than this many pixels long
const LEAST: f64 = 1.5;
/// how far outside the picture a boat under way is still drawn (m): her shadow may fall into it, long under a low sun
pub const SHADE: f64 = 45.0;
/// and a wake is: the sea under it goes up and down with the swell, and its foam is seen on the bed
const ROUND: f64 = 8.0;
/// seconds from row to row of a run's table
const ROW: f64 = 0.1;

#[derive(Clone, Copy, Default, Debug)]
pub struct At { pub x: f64, pub z: f64, pub ex: f64, pub ez: f64, pub speed: f64, pub bend: f64 }
impl At {
    /// between two of them
    pub fn mix(a: &At, b: &At, f: f64) -> At {
        let m = |a: f64, b: f64| a + (b - a) * f;
        let (ex, ez) = (m(a.ex, b.ex), m(a.ez, b.ez));
        let l = ex.hypot(ez).max(1e-6);
        At { x: m(a.x, b.x), z: m(a.z, b.z), ex: ex / l, ez: ez / l, speed: m(a.speed, b.speed), bend: m(a.bend, b.bend) }
    }
}

pub struct Run {
    /// where the table's places are counted from
    from: [f64; 2],
    /// seconds from row to row (ROW, but for a whole number of them round)
    step: f64,
    /// x, z, heading (x, z), speed, bend
    rows: Vec<[f32; 6]>,
    /// what goes on it (CRAFTS), and how many
    pub craft: usize,
    pub boats: usize,
    pub wake: f64,
    /// how far round it is (m), and how long a wake on it is followed back (s)
    pub length: f64,
    pub lasts: f64,
    /// half her length (m)
    pub half: f64,
    /// she goes by no table: the player's, whose way is kept as she makes it (driven.rs)
    pub kept: Option<Box<Kept>>,
}

/// points a metre apart along a smooth line through `p` (centripetal Catmull-Rom); round: from the last on to the first
fn through(p: &[[f64; 2]], round: bool) -> Vec<[f64; 2]> {
    let n = p.len();
    let at = |i: isize| -> [f64; 2] {
        if round { return p[i.rem_euclid(n as isize) as usize]; }
        let k = i.clamp(0, n as isize - 1) as usize;
        if i == k as isize { p[k] } else if i < 0 { [2.0 * p[0][0] - p[1][0], 2.0 * p[0][1] - p[1][1]] } else { [2.0 * p[n - 1][0] - p[n - 2][0], 2.0 * p[n - 1][1] - p[n - 2][1]] }
    };
    let mut out = Vec::new();
    for i in 0..(if round { n } else { n - 1 }) as isize {
        let q = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        let gap = |a: [f64; 2], b: [f64; 2]| (a[0] - b[0]).hypot(a[1] - b[1]).max(1e-3).sqrt();
        let (t1, t2) = (gap(q[0], q[1]), gap(q[0], q[1]) + gap(q[1], q[2]));
        let t3 = t2 + gap(q[2], q[3]);
        let steps = ((q[1][0] - q[2][0]).hypot(q[1][1] - q[2][1])).ceil().max(1.0) as usize;
        for s in 0..steps {
            let t = t1 + (t2 - t1) * s as f64 / steps as f64;
            let mix = |a: [f64; 2], b: [f64; 2], ta: f64, tb: f64| { let k = (t - ta) / (tb - ta); [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] };
            let (a, b, c) = (mix(q[0], q[1], 0.0, t1), mix(q[1], q[2], t1, t2), mix(q[2], q[3], t2, t3));
            out.push(mix(mix(a, b, 0.0, t2), mix(b, c, t1, t3), t1, t2));
        }
    }
    if !round { out.push(p[n - 1]); }
    out
}

impl Run {
    /// `p`: the nodes; `room`: how wide she goes round at the ends of a line
    pub fn new(p: &[[f64; 2]], craft: usize, speed: f64, boats: usize, wake: f64, room: f64) -> Option<Run> {
        let kind = &CRAFTS[craft];
        let speed = speed.clamp(0.5, kind.top);
        let mut nodes: Vec<[f64; 2]> = Vec::with_capacity(p.len());
        for q in p { if nodes.last().is_none_or(|l: &[f64; 2]| (l[0] - q[0]).hypot(l[1] - q[1]) > 0.5) { nodes.push(*q); } }
        let long: f64 = nodes.windows(2).map(|w| (w[0][0] - w[1][0]).hypot(w[0][1] - w[1][1])).sum();
        if nodes.len() < 2 || long < 4.0 { return None; }
        let ends = (nodes[0][0] - nodes[nodes.len() - 1][0]).hypot(nodes[0][1] - nodes[nodes.len() - 1][1]);
        let round = nodes.len() > 3 && ends < (0.12 * long).clamp(3.0, 40.0);
        if round && ends < 3.0 { nodes.pop(); }
        let mut line = through(&nodes, round);
        if !round {
            // out along its right side, round at the end, back along the other
            let n = line.len();
            let way = |i: usize| { let (a, b) = (line[i.saturating_sub(1)], line[(i + 1).min(n - 1)]); let l = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-6); [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
            // (to the right of a way (x, z) with z south: (-z, x))
            let side = |i: usize, s: f64| { let e = way(i); [line[i][0] - e[1] * room * s, line[i][1] + e[0] * room * s] };
            let turn = |i: usize, s: f64| { let e = way(i); let c = line[i]; (1..12).map(move |k| { let a = std::f64::consts::PI * k as f64 / 12.0; let (r, f) = (a.cos() * room * s, a.sin() * room * s); [c[0] - e[1] * r + e[0] * f, c[1] + e[0] * r + e[1] * f] }).collect::<Vec<_>>() };
            let mut all: Vec<[f64; 2]> = (0..n).map(|i| side(i, 1.0)).collect();
            all.extend(turn(n - 1, 1.0));
            all.extend((0..n).rev().map(|i| side(i, -1.0)));
            all.extend(turn(0, -1.0));
            line = all;
        }
        // evenly a metre apart, then smoothed: no boat turns on the spot
        let around = |l: &[[f64; 2]]| -> Vec<f64> { let mut o = vec![0.0]; for i in 0..l.len() { let (a, b) = (l[i], l[(i + 1) % l.len()]); o.push(o[i] + (a[0] - b[0]).hypot(a[1] - b[1])); } o };
        let even = |l: &[[f64; 2]]| -> Vec<[f64; 2]> {
            let s = around(l);
            let all = s[l.len()];
            let n = all.ceil().max(8.0) as usize;
            let mut k = 0;
            (0..n).map(|i| {
                let d = all * i as f64 / n as f64;
                while s[k + 1] < d { k += 1; }
                let (a, b) = (l[k], l[(k + 1) % l.len()]);
                let t = (d - s[k]) / (s[k + 1] - s[k]).max(1e-9);
                [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
            }).collect()
        };
        line = even(&line);
        for _ in 0..3 {
            let n = line.len() as isize;
            let w = 4.min((n - 1) / 2);
            line = (0..n).map(|i| { let mut s = [0.0; 2]; for j in -w..=w { let q = line[(i + j).rem_euclid(n) as usize]; s[0] += q[0]; s[1] += q[1]; } [s[0] / (2 * w + 1) as f64, s[1] / (2 * w + 1) as f64] }).collect();
        }
        line = even(&line);
        let n = line.len();
        let s = around(&line);
        let length = s[n];
        let d = length / n as f64;
        let heading = |i: usize| { let (a, b) = (line[(i + n - 1) % n], line[(i + 1) % n]); let l = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-6); [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
        let bend: Vec<f64> = (0..n).map(|i| { let (a, b) = (heading((i + n - 2) % n), heading((i + 2) % n)); (a[0] * b[1] - a[1] * b[0]).atan2(a[0] * b[0] + a[1] * b[1]) / (4.0 * d) }).collect();
        let mut fast: Vec<f64> = bend.iter().map(|k| speed.min((kind.sideways / k.abs().max(1e-6)).sqrt())).collect();
        for _ in 0..2 {
            for i in 0..n { let was = fast[(i + n - 1) % n]; fast[i] = fast[i].min((was * was + 2.0 * kind.gathers * d).sqrt()); }
            for i in (0..n).rev() { let next = fast[(i + 1) % n]; fast[i] = fast[i].min((next * next + 2.0 * kind.slows * d).sqrt()); }
        }
        // the time she is at each, then a row every tenth of a second
        let mut when = vec![0.0; n + 1];
        for i in 0..n { when[i + 1] = when[i] + d / (0.5 * (fast[i] + fast[(i + 1) % n])).max(0.2); }
        let rows = (when[n] / ROW).ceil().max(2.0) as usize;
        let step = when[n] / rows as f64;
        let from = line[0];
        let mut k = 0;
        let rows = (0..rows).map(|j| {
            let t = j as f64 * step;
            while when[k + 1] < t { k += 1; }
            let f = ((t - when[k]) / (when[k + 1] - when[k]).max(1e-9)).clamp(0.0, 1.0);
            let (i, q) = (k, (k + 1) % n);
            let (a, b) = (heading(i), heading(q));
            let e = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
            let l = e[0].hypot(e[1]).max(1e-6);
            let m = |a: f64, b: f64| a + (b - a) * f;
            [(m(line[i][0], line[q][0]) - from[0]) as f32, (m(line[i][1], line[q][1]) - from[1]) as f32, (e[0] / l) as f32, (e[1] / l) as f32, m(fast[i], fast[q]) as f32, m(bend[i], bend[q]) as f32]
        }).collect();
        Some(Run { from, step, rows, craft, boats: boats.clamp(1, 12), wake, length, lasts: LASTS.min(LONGEST / speed.max(1.0)), half: kind.half, kept: None })
    }
    /// one that goes by no table yet (driven.rs)
    pub fn keeps() -> Run { Run { from: [0.0; 2], step: 1.0, rows: Vec::new(), craft: 0, boats: 1, wake: 0.0, length: 0.0, lasts: 3.0, half: 1.0, kept: None } }
    /// how long once round takes
    pub fn round(&self) -> f64 { self.step * self.rows.len() as f64 }
    /// where a boat of phase `p` (0 to 1) is at `t`
    pub fn at(&self, t: f64, p: f64) -> At {
        if let Some(k) = &self.kept { return k.at(t); }
        if self.rows.is_empty() { return At { x: 1e9, z: 1e9, ex: 1.0, ..At::default() }; }
        let n = self.rows.len();
        let u = (t / self.step + p * n as f64).rem_euclid(n as f64);
        let (i, f) = ((u as usize).min(n - 1), u.fract());
        let (a, b) = (&self.rows[i], &self.rows[(i + 1) % n]);
        let m = |k: usize| a[k] as f64 + (b[k] - a[k]) as f64 * f;
        let l = m(2).hypot(m(3)).max(1e-6);
        At { x: self.from[0] + m(0), z: self.from[1] + m(1), ex: m(2) / l, ez: m(3) / l, speed: m(4), bend: m(5) }
    }
}

/// all of them, as the page hands them over (src/sea/shape.ts boatRunRow): how many, then of each: how many nodes, what goes on it (0
/// canoes, 1 jet skis), speed, boats, wake, room to turn, and its nodes (x, y: y north)
#[derive(Default)]
pub struct Runs {
    pub list: Vec<Run>,
    /// each boat: her run, her phase in it; those of one painting together, and where each painting's begin
    pub boats: Vec<(usize, f64)>,
    pub of: [u32; DESIGNS + 1],
    /// how many of the runs, and of the boats, are the drawn ones: the player's come after them (driven.rs)
    pub own: [usize; 2],
    /// each boat's matrix (16, three.js, columns), without the water's own moving; all 0 too far off to be seen
    pub place: Vec<f32>,
    /// how deep each craft sits (m): their matrices' height is that much under the water's level, as those of the boats that lie are
    pub draft: [f32; 2],
    /// round those of each painting that are seen: x, y, z, how far (m; under 0: none)
    pub round: [f32; DESIGNS * 4],
    /// TRAIL a wake, its places from its tile's own corner
    pub trail: Vec<f32>,
    /// a tile's corner (x, z), 1 / its side, whose it is: 4 a wake
    pub tiles: Vec<f64>,
    /// what of the water each wake lies on, in the world: BOXES a wake, each its least x and z and its most
    pub boxes: Vec<f64>,
}
/// a wake's boxes: a stretch of the way she came by each
pub const BOXES: usize = 4;
/// round what is drawn of it its picture is read this far (m): its smallest copy's texels are 2.5 m, and a far pixel is long
const READ: f64 = 8.0;
/// a box round what the places `first..=last` of the way she came by have sent out (wake.wgsl): the waves of a moment lie on a circle that goes on at a quarter
/// of her speed then and widens at as much; the white water, on either side of her way
fn sent(way: &[At; NODES], first: usize, last: usize, lasts: f64, half: f64) -> [f64; 4] {
    let mut b = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    let mut add = |x: f64, z: f64, r: f64| b = [b[0].min(x - r), b[1].min(z - r), b[2].max(x + r), b[3].max(z + r)];
    for j in first..=last {
        let (w, gone) = (&way[j], 0.25 * way[j].speed.max(0.5) * lasts * aged(j));
        add(w.x + w.ex * gone, w.z + w.ez * gone, gone + half + READ);
        add(w.x, w.z, 1.6 * half + 13.0 + READ);
    }
    b
}

/// a tile of the wakes' picture: how wide (m), and how many texels
pub const TILE: f64 = 240.0;
pub const TEXELS: f64 = 768.0;

impl Runs {
    pub fn set(&mut self, row: &[f64]) {
        // (the player's stay as they are)
        let kept = self.list.split_off(self.own[0].min(self.list.len()));
        self.list.clear();
        self.boats.clear();
        let mut o = 1;
        for _ in 0..row.first().copied().unwrap_or(0.0) as usize {
            let Some(h) = row.get(o..o + 6) else { break };
            let n = h[0] as usize;
            let Some(p) = row.get(o + 6..o + 6 + n * 2) else { break };
            o += 6 + n * 2;
            let p: Vec<[f64; 2]> = p.chunks_exact(2).map(|q| [q[0], -q[1]]).collect();
            if let Some(r) = Run::new(&p, (h[1] as usize).min(CRAFTS.len() - 1), h[2], h[3] as usize, h[4].clamp(0.0, 3.0), h[5].clamp(3.0, 80.0)) {
                let k = self.list.len();
                self.boats.extend((0..r.boats).map(|b| (k, b as f64 / r.boats as f64)));
                self.list.push(r);
            }
        }
        self.boats.truncate(BOATS);
        let all = std::mem::take(&mut self.boats);
        for (c, kind) in CRAFTS.iter().enumerate() {
            for d in 0..kind.paintings {
                self.of[kind.first + d] = self.boats.len() as u32;
                self.boats.extend(all.iter().filter(|b| self.list[b.0].craft == c).skip(d).step_by(kind.paintings));
            }
        }
        self.of[DESIGNS] = self.boats.len() as u32;
        self.own = [self.list.len(), self.boats.len()];
        for k in kept { self.boats.push((self.list.len(), 0.0)); self.list.push(k); }
        self.place = vec![0.0; self.boats.len() * 16];
    }
    /// which craft a boat is, and where she is at `t`
    pub fn craft(&self, k: usize) -> usize { self.list[self.boats[k].0].craft }
    pub fn half(&self, k: usize) -> f64 { self.list[self.boats[k].0].half }
    pub fn kept(&self, k: usize) -> Option<&Kept> { self.list[self.boats[k].0].kept.as_deref() }
    pub fn wake(&self, k: usize) -> f64 { self.list[self.boats[k].0].wake }
    pub fn last(&self, t: f64) -> Option<At> { self.boats.iter().find(|b| b.0 + 1 == self.own[0]).map(|&(r, p)| self.list[r].at(t, p)) }
    pub fn boat(&self, k: usize, t: f64) -> At { let (r, p) = self.boats[k]; self.list[r].at(t, p) }
    /// the waves of passing boats that are at (x, z) now, as wake.wgsl draws them (vs_wave, fs_wave): each its height (m), its phase, and its
    /// slope of phase (x, z, rad/m). What is there now left a boat at the moment whose waves have come just that far; looked for back along her
    /// way, from her bow and from her stern. How many
    pub fn passing(&self, x: f64, z: f64, t: f64, out: &mut [[f64; 4]; PASSING]) -> usize {
        const G: f64 = 9.81;
        const LOOKS: usize = 36;
        let mut n = 0;
        for k in 0..self.boats.len() {
            let (now, hf, wake, lasts) = (self.boat(k, t), self.half(k), self.wake(k), self.list[self.boats[k].0].lasts);
            let far = (x - now.x).hypot(z - now.z);
            if wake <= 0.0 || far > 0.75 * now.speed.max(4.0) * lasts + 30.0 { continue; }
            let size = ((hf - 1.14) / 5.86).clamp(0.0, 1.0);
            for (off, part) in [(0.9 * hf, 1.0), (-0.92 * hf, -0.7)] {
                // (how much farther it is than her waves of that moment have come; and what is needed of it)
                let look = |s: f64| {
                    let a = self.boat(k, t - s);
                    let u = a.speed.max(0.5);
                    let (rx, rz) = (x - a.x - a.ex * off, z - a.z - a.ez * off);
                    (rx * rx + rz * rz - 0.5 * u * s * (rx * a.ex + rz * a.ez), a, u, rx, rz)
                };
                let (mut s0, mut g0) = (0.0, look(0.0).0);
                for q in 1..=LOOKS {
                    let s1 = lasts * (q as f64 / LOOKS as f64).powf(1.3);
                    let g1 = look(s1).0;
                    if (g0 > 0.0) != (g1 > 0.0) && n < PASSING {
                        let (mut lo, mut hi, mut glo, mut ghi) = (s0, s1, g0, g1);
                        for _ in 0..5 {
                            let m = (lo - glo * (hi - lo) / (ghi - glo)).clamp(lo, hi);
                            let g = look(m).0;
                            if (g > 0.0) == (glo > 0.0) { lo = m; glo = g; ghi *= 0.5; } else { hi = m; ghi = g; glo *= 0.5; }
                        }
                        let s = lo - glo * (hi - lo) / (ghi - glo);
                        let (_, a, u, rx, rz) = look(s);
                        let r = rx.hypot(rz).max(1e-3);
                        let (dx, dz) = (rx / r, rz / r);
                        let c = (dx * a.ex + dz * a.ez).clamp(0.05, 1.0);
                        let sn = (-a.ez * dx + a.ex * dz).clamp(-1.0, 1.0);
                        let kk = G / (u * u * c * c);
                        // how much of the water a moment of a degree lies over, and nothing where the sheet folds: her waves come and go there
                        let (lx, lz) = (-u * a.ex + 0.5 * u * c * dx, -u * a.ez + 0.5 * u * c * dz);
                        let (wx, wz) = ((-sn * dx - c * dz) * 0.5 * u * s, (-sn * dz + c * dx) * 0.5 * u * s);
                        let over = (lx * wz - lz * wx).abs();
                        let soft = 0.175 * u * u * s * (0.5 * G * s / u).max(1.0).powf(-0.3333) + 4.0;
                        let share = (-(0.05 + 0.20 * size) * kk * kk / (1.0 + 0.4 * kk * kk)).exp() / (c * c);
                        let lies = ((8.0 + size) * G / (6.2832 * u * u)).sqrt().clamp(0.05, 0.98).acos().max(0.6155);
                        let arm = (-((c.acos() - lies) / (0.245 * lies.cos())).powi(2)).exp();
                        let ease = |a: f64, b: f64, v: f64| { let v = ((v - a) / (b - a)).clamp(0.0, 1.0); v * v * (3.0 - 2.0 * v) };
                        let high = (1.0 + 1.6 * size) * wake * ease(0.5, 4.2, u) * (share / (over + soft)).sqrt() * (-0.006 * kk * s).exp()
                            * ease(0.1, 0.7, s) * (1.0 - ease(0.8 * lasts, lasts, s)) * (1.0 + (6.0 - 3.5 * size) * arm) / (1.0 + (9.0 * a.bend).powi(2));
                        let at = 0.5 * G * s / (u * c) - 0.7854 * (4.0 - 6.0 * c * c).clamp(-1.0, 1.0);
                        out[n] = [part * high.min(0.28 / kk) * ease(0.0, 0.9 * (0.3 + 0.7 * size) * soft, over), at, -kk * dx, -kk * dz];
                        n += 1;
                    }
                    (s0, g0) = (s1, g1);
                }
            }
        }
        n
    }
    /// places along the runs for the page to say what the water is like there (x, z), and which rows of them are whose: every `EVERY`
    /// seconds of each run, one run after another
    pub fn along(&self) -> Vec<f32> {
        self.list.iter().flat_map(|r| (0..marks(r)).flat_map(move |i| { let a = r.at(r.round() * i as f64 / marks(r) as f64, 0.0); [a.x as f32, a.z as f32] })).collect()
    }
    /// where every boat is at `t`, and the wakes of the `most` nearest the eye whose water can be seen from it; how many. Which boats those
    /// are and how strong each wake is goes by how near they are, whichever way the camera looks, so a turn changes neither; what of them
    /// the picture has nothing of (view.rs) is left out after that, and has no tile
    pub fn frame(&mut self, t: f64, ex: f64, ez: f64, reach: f64, most: usize) -> usize {
        let mut near: [(f64, usize); NEAR] = [(f64::INFINITY, 0); NEAR];
        let most = most.min(8);
        let view = view::now();
        let reach = view.map_or(reach, |v| reach.min(v.wake_reach()));
        for k in 0..self.boats.len() {
            let a = self.boat(k, t);
            // (her bow is at -x of her model: src/render/kit/models.ts canoe)
            let d = js::root(a.x - ex, a.z - ez);
            let seen = view.map_or(SEEN, |v| SEEN.min(v.px * 2.0 * self.half(k) / LEAST));
            let (one, sits) = (if d < seen { 1.0 } else { 0.0 }, self.draft[self.craft(k)]);
            if let Some(q) = self.kept(k) { let m = q.place; self.place[k * 16..k * 16 + 16].copy_from_slice(&m); } else {
                self.place[k * 16..k * 16 + 16].copy_from_slice(&[-a.ex as f32 * one, 0.0, -a.ez as f32 * one, 0.0, 0.0, one, 0.0, 0.0, a.ez as f32 * one, 0.0, -a.ex as f32 * one, 0.0, a.x as f32, -sits, a.z as f32, 1.0]);
            }
            if d > reach || self.list[self.boats[k].0].wake <= 0.0 { continue; }
            let mut v = (d, k);
            for n in near.iter_mut().take(if view.is_some() { NEAR } else { most + 1 }) { if v.0 < n.0 { std::mem::swap(n, &mut v); } }
        }
        for d in 0..DESIGNS {
            let half = CRAFTS[(d >= CRAFTS[1].first) as usize].half;
            let (mut lo, mut hi) = ([f32::INFINITY; 2], [f32::NEG_INFINITY; 2]);
            for m in self.place[self.of[d] as usize * 16..self.of[d + 1] as usize * 16].chunks_exact(16).filter(|m| m[5] > 0.0 && view::sees(&view, [m[12] as f64, 1.0, m[14] as f64], half + SHADE)) {
                lo = [lo[0].min(m[12]), lo[1].min(m[14])];
                hi = [hi[0].max(m[12]), hi[1].max(m[14])];
            }
            let far = if lo[0] > hi[0] { -1.0 } else { 0.5 * (hi[0] - lo[0]).hypot(hi[1] - lo[1]) + half as f32 + 3.0 };
            self.round[d * 4..d * 4 + 4].copy_from_slice(&if far < 0.0 { [0.0, 0.0, 0.0, -1.0] } else { [0.5 * (lo[0] + hi[0]), 1.0, 0.5 * (lo[1] + hi[1]), far] });
        }
        // (of the nearest those that are in the picture: one behind the eye took the place of the one that was looked at, whose whole wake went out
        // as a jet ski came by, 24 Dec 2026)
        if let Some(v) = view {
            let mut n = 0;
            for i in 0..NEAR {
                if n > most || !near[i].0.is_finite() { break; }
                let (r, p) = self.boats[near[i].1];
                let run = &self.list[r];
                let half = run.half;
                if v.sees_some((0..NODES).map(|j| { let w = run.at(t - run.lasts * aged(j), p); ([w.x, 0.0, w.z], 0.5 * w.speed.max(0.5) * run.lasts * aged(j) + 1.6 * half + 13.0 + ROUND) })) { near[n] = near[i]; n += 1; }
            }
            for e in near.iter_mut().skip(n) { *e = (f64::INFINITY, 0); }
        }
        let count = near.iter().take(most).filter(|n| n.0.is_finite()).count();
        // (the nearest that gets none: a wake is gone by the time another boat's takes its place, or it went out from one frame to the next)
        let next = near[most].0;
        self.trail.resize(count * TRAIL, 0.0);
        self.tiles.resize(count * 4, 0.0);
        self.boxes.resize(count * BOXES * 4, 0.0);
        let mut i = 0;
        for &(d, k) in near.iter().take(count) {
            let (r, p) = self.boats[k];
            let run = &self.list[r];
            let now = run.at(t, p);
            let lasts = run.lasts;
            let half = run.half;
            let (mut lo, mut hi) = ([f64::INFINITY; 2], [f64::NEG_INFINITY; 2]);
            let mut way = [At::default(); NODES];
            for (j, w) in way.iter_mut().enumerate() {
                *w = run.at(t - lasts * aged(j), p);
                lo = [lo[0].min(w.x), lo[1].min(w.z)];
                hi = [hi[0].max(w.x), hi[1].max(w.z)];
            }
            // (the tile over the middle of it, on whole texels of the sea: what it holds stays where it is while the tile goes along)
            let texel = TILE / TEXELS * 8.0;
            let corner = [((0.5 * (lo[0] + hi[0]) - 0.5 * TILE) / texel).round() * texel, ((0.5 * (lo[1] + hi[1]) - 0.5 * TILE) / texel).round() * texel];
            // (the player's may lie another way than she goes)
            let head = run.kept.as_ref().map_or([now.ex, now.ez], |k| k.lies);
            let out = &mut self.trail[i * TRAIL..(i + 1) * TRAIL];
            out[..HEAD].copy_from_slice(&[(now.x - corner[0]) as f32, (now.z - corner[1]) as f32, head[0] as f32, head[1] as f32, now.speed as f32, half as f32, (run.wake * ((reach - d) / (0.15 * reach)).min(1.0) * ((next - d) / (0.1 * d).max(4.0)).min(1.0)) as f32, lasts as f32]);
            for (w, o) in way.iter().zip(out[HEAD..].chunks_exact_mut(4)) {
                o.copy_from_slice(&[(w.x - corner[0]) as f32, (w.z - corner[1]) as f32, (w.ex * w.speed) as f32, (w.ez * w.speed) as f32]);
            }
            self.tiles[i * 4..i * 4 + 4].copy_from_slice(&[corner[0], corner[1], 1.0 / TILE, k as f64]);
            for (j, b) in self.boxes[i * BOXES * 4..(i + 1) * BOXES * 4].chunks_exact_mut(4).enumerate() {
                b.copy_from_slice(&sent(&way, j * (NODES - 1) / BOXES, (j + 1) * (NODES - 1) / BOXES, lasts, half));
            }
            i += 1;
        }
        i
    }
}

/// how many places of a run the page says the water of: one every two seconds or so
pub fn marks(r: &Run) -> usize { ((r.round() / 2.0).ceil() as usize).clamp(2, 512) }

/// how she lies by her own way through the water: her bow up at speed, heeling out of a turn (rad: pitch lifts the +x end, her stern;
/// roll lowers her +z side), and how far it lifts her (m). A jet ski climbs over her own bow wave, then lies flatter and higher on top of
/// the water, and she is laid over into her turns
pub fn leans(a: &At, craft: usize) -> (f64, f64, f64) {
    let v = a.speed;
    let up = |from: f64, to: f64| { let t = ((v - from) / (to - from)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) };
    // (she heads along -x of her model, so her left lies towards +z; in a turn to the right a canoe leans to the left)
    let heel = (v * v * a.bend / 9.81).atan();
    if craft == 1 { (-(0.13 * up(1.0, 4.0) - 0.07 * up(4.5, 9.0)), -0.80 * heel, 0.075 * up(3.0, 8.5) + 0.17 * heel.sin().abs()) } else { (-0.0014 * v * v, 0.55 * heel, 0.05 * up(3.0, 8.0)) }
}
/// how many times quicker than at rest she answers to the water at that speed (m/s): a light hull that runs on top of it is held to it
pub fn holds(v: f64, craft: usize) -> f64 { (1.0 + (v / if craft == 1 { 3.2 } else { 9.0 }).powi(2)).sqrt() }
/// how much of the wave she makes stands along her own side, against a canoe's
pub fn stands(craft: usize) -> f64 { if craft == 1 { 0.2 } else { 1.0 } }

#[cfg(test)]
mod tests {
    use super::*;
    fn row(p: &[[f64; 2]], craft: f64, speed: f64, boats: f64) -> Vec<f64> {
        let mut r = vec![1.0, p.len() as f64, craft, speed, boats, 1.0, 10.0];
        for q in p { r.extend(q); }
        r
    }
    /// a wake is as good as gone in the frame another boat's takes its place, and there in full where no other boat is near
    #[test]
    fn wakes_change_hands() {
        let mut s = Runs::default();
        s.set(&row(&[[0.0, 0.0], [120.0, 0.0], [150.0, 90.0], [20.0, 110.0], [2.0, 4.0]], 0.0, 5.0, 3.0));
        let (mut was, mut share, mut swaps, mut most) = (-1.0, 0.0f32, 0, 0.0f32);
        for i in 0..(300 * 60) {
            assert!(s.frame(i as f64 / 60.0, 60.0, -40.0, 1e4, 1) == 1);
            let (k, now) = (s.tiles[3], s.trail[6]);
            assert!(now.is_finite() && now >= 0.0);
            if was >= 0.0 && k != was { swaps += 1; assert!(share < 0.1 && now < 0.1, "{share} -> {now}"); }
            (was, share, most) = (k, now, most.max(now));
        }
        assert!(swaps > 2 && most > 0.9 * s.list[0].wake as f32, "{swaps} {most}");
        // (with enough for every boat none of them gives way)
        s.frame(0.0, 60.0, -40.0, 1e4, 4);
        assert!((0..3).all(|i| (s.trail[i * TRAIL + 6] - s.list[0].wake as f32).abs() < 1e-3));
    }
    /// a wake the picture has any of is the same to the bit whether or not the rest are left out; one behind the eye has no tile
    #[test]
    fn wakes_in_view() {
        let mut s = Runs::default();
        s.set(&row(&[[0.0, 0.0], [120.0, 0.0], [150.0, 90.0], [20.0, 110.0], [2.0, 4.0]], 0.0, 5.0, 4.0));
        let (mut left, mut drawn) = (0, 0);
        for i in 0..2000 {
            let (t, eye, way) = (i as f64 * 0.31, [160.0 * (i as f64 * 0.37).sin(), 2.5, 160.0 * (i as f64 * 0.23).cos()], i as f64 * 0.11);
            view::tell(None);
            let n = s.frame(t, eye[0], eye[2], 900.0, 4);
            assert_eq!(n, 4);
            let (all, whose) = (s.trail.clone(), s.tiles.clone());
            let v = view::tests::level(eye, way, None);
            view::tell(Some(v));
            let m = s.frame(t, eye[0], eye[2], 900.0, 4);
            let mut j = 0;
            for k in 0..n {
                let (row, tile) = (&all[k * TRAIL..(k + 1) * TRAIL], &whose[k * 4..k * 4 + 4]);
                if j < m && s.tiles[j * 4 + 3] == tile[3] {
                    // (its strength alone may be less: a wake reaches no farther than it can be seen)
                    assert!(s.trail[j * TRAIL..(j + 1) * TRAIL] == *row && s.tiles[j * 4..j * 4 + 4] == *tile);
                    j += 1;
                    continue;
                }
                left += 1;
                // (nothing of what was left out is in the picture: her waves' places as wake.wgsl has them)
                for q in 0..NODES {
                    let w = &row[HEAD + q * 4..HEAD + q * 4 + 4];
                    let (u, t) = ((w[2] as f64).hypot(w[3] as f64).max(0.5), row[7] as f64 * aged(q));
                    for a in -8..=8 {
                        let (sn, c) = (a as f64 * 0.19).sin_cos();
                        let d = [w[2] as f64 / u, w[3] as f64 / u];
                        for off in [-0.92, 0.9] {
                            let r = 0.5 * u * c * t;
                            let p = [tile[0] + w[0] as f64 + d[0] * off * 7.0 + (d[0] * c - d[1] * sn) * r, 0.0, tile[1] + w[1] as f64 + d[1] * off * 7.0 + (d[1] * c + d[0] * sn) * r];
                            assert!(!v.sees(p, 0.0), "{p:?}");
                        }
                    }
                }
            }
            assert_eq!(j, m);
            drawn += m;
        }
        view::tell(None);
        println!("{drawn} wakes drawn, {left} left out");
        assert!(left > 1000 && drawn > 2000);
    }
    /// she goes at her speed, never leaps, never turns on the spot, comes round to where she was
    #[test]
    fn runs_go_round() {
        for (p, craft, speed) in [(vec![[0.0, 0.0], [180.0, 40.0], [300.0, -20.0]], 0.0, 5.0), (vec![[0.0, 0.0], [120.0, 0.0], [150.0, 90.0], [20.0, 110.0], [2.0, 4.0]], 0.0, 5.0), (vec![[0.0, 0.0], [120.0, 0.0], [150.0, 90.0], [20.0, 110.0], [2.0, 4.0]], 1.0, 12.0)] {
            let mut s = Runs::default();
            s.set(&row(&p, craft, speed, 2.0));
            assert!(s.list.len() == 1 && s.boats.len() == 2);
            // (each under a painting of her own craft)
            let first = CRAFTS[craft as usize].first;
            assert!(s.of[first] == 0 && s.of[first + 1] == 1 && s.of[first + 2] == 2 && s.of[DESIGNS] == 2, "{:?}", s.of);
            let r = &s.list[0];
            let (mut leap, mut turn, mut top, mut least) = (0.0f64, 0.0f64, 0.0f64, 99.0f64);
            let dt = 1.0 / 60.0;
            let mut was = r.at(0.0, 0.0);
            let n = (r.round() / dt) as usize;
            for i in 1..n {
                let a = r.at(i as f64 * dt, 0.0);
                let v = (a.x - was.x).hypot(a.z - was.z) / dt;
                leap = leap.max((v - a.speed).abs());
                turn = turn.max((was.ex * a.ez - was.ez * a.ex).abs() / dt);
                top = top.max(a.speed); least = least.min(a.speed);
                was = a;
            }
            let end = r.at(r.round(), 0.0);
            let start = r.at(0.0, 0.0);
            println!("round {:.0} m in {:.0} s; speed {least:.1} to {top:.1} m/s, off by {leap:.2}; turns {:.0} deg/s at most", r.length, r.round(), turn.to_degrees());
            assert!(leap < 0.35 * speed / 5.0 && turn < [0.7, 1.6][craft as usize] && top <= speed + 0.01 && least > 1.5 && (end.x - start.x).hypot(end.z - start.z) < 1e-3);
            // and the wake's tile holds all of the way she came by
            for q in 0..40 {
                let c = s.frame(q as f64 * 3.1, 0.0, 0.0, 1e4, 4);
                assert!(c == 2);
                // and its boxes all that wake.wgsl draws of it, with room to read it
                for i in 0..c {
                    let (row, tile) = (&s.trail[i * TRAIL..(i + 1) * TRAIL], &s.tiles[i * 4..i * 4 + 4]);
                    let (half, lasts) = (row[5] as f64, row[7] as f64);
                    let held = |x: f64, z: f64| {
                        let (x, z) = (x + tile[0], z + tile[1]);
                        assert!(s.boxes[i * BOXES * 4..(i + 1) * BOXES * 4].chunks_exact(4).any(|b| x >= b[0] + 7.9 && z >= b[1] + 7.9 && x <= b[2] - 7.9 && z <= b[3] - 7.9));
                    };
                    for j in 0..NODES {
                        let w = &row[HEAD + j * 4..HEAD + j * 4 + 4];
                        let u = (w[2] as f64).hypot(w[3] as f64).max(0.5);
                        let (dx, dz) = (w[2] as f64 / u, w[3] as f64 / u);
                        for a in -14..=14 {
                            let (sn, cs) = (a as f64 * 0.1).sin_cos();
                            for off in [-0.92, 0.9] {
                                let go = 0.5 * u * cs * lasts * aged(j);
                                held(w[0] as f64 + dx * off * half + (dx * cs - dz * sn) * go, w[1] as f64 + dz * off * half + (dz * cs + dx * sn) * go);
                            }
                        }
                        for d in [-13.0, 13.0] { held(w[0] as f64 - dx * half - dz * d, w[1] as f64 - dz * half + dx * d); }
                    }
                }
                for i in 0..c { for w in s.trail[i * TRAIL + HEAD..(i + 1) * TRAIL].chunks_exact(4) { assert!(w[0] > 15.0 && w[1] > 15.0 && w[0] < TILE as f32 - 15.0 && w[1] < TILE as f32 - 15.0, "{w:?}"); } }
            }
        }
    }
}
