//! The surf: a repeatable swell in sets, and what the bed does to each wave on its way in (docs/research/sea-shore/01,
//! sections 2, 3 and 7). Everything is a function of the distance off the shore and of one number a wave, its height in
//! deep water, so one small table a bed holds all of it: how high the wave is at each distance, how broken, how far into
//! its fall and how it breaks. The sea's shaders, the wash, boats and people read the same table.
//!
//! Distances are metres off the still waterline at mean tide, seaward; depths are metres under mean tide.

pub const G: f64 = 9.81;
pub use crate::bed::{hash, smooth, Bed, SHORE_SLOPE};
/// the table: samples off the shore, at `FAR * (i / (NS - 1))^2 - IN`, and heights in deep water, `HMAX * j / (NH - 1)`
pub const NS: usize = 256;
/// (as many that two neighbours break within a couple of seconds of each other: with half of them they broke twenty metres apart, and
/// a wave between two was never whole nor broken but half of each all that way, 23 Dec 2026)
pub const NH: usize = 32;
pub const FAR: f64 = 1000.0;
pub const HMAX: f64 = 2.25;
/// it begins this far up the beach from the mean waterline, m: at high water the sea stands there. (It began on that line, and the last eight metres of
/// a high tide had one moment, one depth and one speed: they went white all at once, 24 Dec 2026)
pub const IN: f64 = 12.0;
/// a bed's rows: the heights, one of the way there (time, depth, speed, the sea's mean level), and that way the other way
/// round: how far off the shore a wave is that has so many seconds to go, `COMES` s over the row (surf.wgsl)
pub const ROWS: usize = NH + 2;
pub const COMES: f64 = 64.0;

/// how high the second swell is against the first (Swell::pace)
const SECOND: f64 = 0.78;

/// the swell: what the Surf object sets
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Swell {
    /// metres in deep water: between sets, and the most in one
    pub height: f64,
    pub sets: f64,
    /// seconds between waves; waves from one set to the next; waves in one
    pub period: f64,
    pub every: f64,
    pub long: f64,
    /// -1 pushed towards spilling, 0 as the bed has it, 1 pushed towards crashing
    pub breaks: f64,
    /// how far from square to the shore it comes in, in deep water (degrees; more than 0: from the left, looking out)
    pub angle: f64,
    /// how much foam its broken water leaves, how far the wash runs, against what the waves give (1)
    pub foam: f64,
    pub run: f64,
}
impl Default for Swell {
    fn default() -> Self { Swell { height: 0.8, sets: 1.2, period: 12.0, every: 18.0, long: 6.0, breaks: 0.0, angle: 0.0, foam: 1.0, run: 1.0 } }
}

impl Swell {
    /// its nine numbers in the order they are written in (src/render/water/beach.ts)
    pub fn of(v: &[f64]) -> Swell {
        Swell { height: v[0].clamp(0.0, HMAX), sets: v[1].clamp(0.0, HMAX), period: v[2].clamp(5.0, 20.0), every: v[3], long: v[4], breaks: v[5], angle: v[6].clamp(-40.0, 40.0), foam: v[7], run: v[8] }
    }
    /// seconds later a metre along the shore: a wave that bends to a straight shore keeps this all the way in
    pub fn slow(&self) -> f64 { self.angle.to_radians().sin() * 2.0 * std::f64::consts::PI / (G * self.period) }
    /// seconds between two waves as they come. A sea is never one swell: there are two here, each with its `period` from wave to wave, the
    /// second half way between the first's and from the other side (swell.rs piece), so the crests lie at several angles and several rows
    /// stand off the beach at once (Kobina, 23 Dec 2026: "it should be multiple at varying angles")
    pub fn pace(&self) -> f64 { 0.5 * self.period }
    /// when wave `n` sets out, s. The even ones are the first swell's, the odd ones the second's
    pub fn birth(&self, n: i64) -> f64 { self.pace() * (n as f64 + 0.14 * hash(n, 1)) }
    /// its own number: under a half the first swell's, over it the second's
    pub fn id(n: i64) -> f32 { (0.4999 * hash(n, 9) + 0.5 * n.rem_euclid(2) as f64) as f32 }
    /// its height in deep water
    pub fn wave(&self, n: i64) -> f64 {
        let second = n.rem_euclid(2) as u32;
        let (m, salt) = (n.div_euclid(2), 20 * second);
        let e = self.every.max(4.0);
        let k = (m as f64 / e).floor() as i64;
        let mut set: f64 = 0.0;
        for j in k - 1..=k + 1 {
            let mid = (j as f64 + 0.5 + 0.35 * (hash(j, 2 + salt) - 0.5)) * e;
            let wide = self.long * (0.4 + 0.35 * hash(j, 3 + salt));
            let x = (m as f64 - mid).abs() / wide.max(0.5);
            set = set.max((1.0 - x * x).max(0.0) * (0.75 + 0.25 * hash(j, 4 + salt)));
        }
        let low = self.height * 0.92;
        ((low + (self.sets - low) * set) * (0.92 + 0.16 * hash(n, 5)) * if second > 0 { SECOND } else { 1.0 }).clamp(0.0, HMAX)
    }
}

/// the wave number at depth `h` for angular speed `w` (`w^2 = g k tanh kh`), Newton from the shallow end
pub fn number(w: f64, h: f64) -> f64 {
    let mut k = w / (G * h).sqrt();
    if k * h > 1.5 { k = w * w / G; }
    for _ in 0..8 {
        let th = (k * h).tanh();
        let d = (G * k * th - w * w) / (G * th + G * k * h * (1.0 - th * th));
        k = (k - d).max(1e-5);
        if d.abs() < 1e-9 { break; }
    }
    k
}

/// where one height of wave breaks: metres off the still waterline of the tide, height and depth there, how steep the break
/// is (Iribarren), 0 spills to 1 crashes
#[derive(Clone, Copy, Debug)]
pub struct Break { pub out: f64, pub h: f64, pub d: f64, pub xi: f64, pub kind: f64 }

/// how far off the shore sample `i` is, and the sample at `s`
#[inline(always)]
pub fn at(i: usize) -> f64 { let u = i as f64 / (NS - 1) as f64; FAR * u * u - IN }

/// the steps the way in is walked in (m): fine by the shore
fn step_at(s: f64) -> f64 { (0.05 + s * 0.006).min(2.0) }

/// one bed at one tide under one swell's period
#[derive(Clone)]
pub struct Table {
    /// ROWS x NS x 4: a wave's height (m), how broken (0 to 1), seconds since it broke (before: less than 0), how it falls
    /// (0 to 1, only while it does); the last row: seconds from FAR, depth (m), speed (m/s), mean level (m)
    pub t: Vec<f32>,
    pub breaks: Vec<Vec<Break>>,
    /// where the water ends, m off the mean waterline: up the beach from there nothing changes any more, not the time either
    edge: f64,
}

/// the seconds before a break its lip begins to show, and those after it that are told apart
pub const BEFORE: f64 = 6.0;
pub const AFTER: f64 = 6.0;
/// what a wave's clock says between two of them that say `a` and `b` (surf.wgsl surfStage): one that is long broken and one that rears up for
/// the next bank are the same heap of water, and halfway from the one to the other is not a wave that breaks now
pub fn stage(a: f64, b: f64, f: f64) -> f64 {
    if (a > 4.5 && b < -1.0) || (a < -1.0 && b > 4.5) { if f > 0.5 { b } else { a } } else { a + (b - a) * f }
}

/// the next break past step `k` of a wave's way: when, and of what kind
fn breaks_after(way: &[(f64, f64, f64, f64, f64)], k: usize) -> Option<(f64, f64)> {
    let now = way[k].2;
    let until = way[k].4 + BEFORE;
    way[k + 1..].iter().take_while(|p| p.4 <= until).find(|p| p.2 != now).map(|p| (p.2, p.3))
}

/// how long (s) a wave is the one that broke, where the next bank throws it `gap` s later: up to when it begins to rear for that
fn apart(gap: f64) -> f64 { (gap - 2.65).max(0.6 * gap) }

impl Table {
    pub fn new() -> Self { Table { t: vec![0.0; ROWS * NS * 4], breaks: vec![Vec::new(); NH], edge: 0.0 } }

    /// all of it at once
    pub fn make(&mut self, bed: &Bed, bar: f64, tide: f64, sw: &Swell) {
        let mut m = Making::new(bed, bar, tide, sw);
        while !m.go(usize::MAX) {}
        *self = m.done();
    }
}

struct W { e: f64, on: bool, br: f64, t0: f64, kind: f64, since: Vec<(f64, f64, f64, f64, f64)> }
/// a table being made, some of it a frame: all at once it took a frame 0.7 ms and more, at every 2 cm of tide (24 Dec 2026)
pub struct Making { bed: Bed, bar: f64, tide: f64, sw: Swell, table: Table, s: f64, tau: f64, ws: Vec<W>, way: Vec<(f64, f64, f64, f64)>, left: usize, k: usize }
/// how many steps `go` takes for one table, about
pub const STEPS: usize = 1200;

impl Making {
    pub fn new(bed: &Bed, bar: f64, tide: f64, sw: &Swell) -> Self {
        let ws = (0..NH).map(|_| W { e: 1.0, on: false, br: 0.0, t0: f64::NEG_INFINITY, kind: 0.0, since: Vec::new() }).collect();
        Making { bed: *bed, bar, tide, sw: *sw, table: Table::new(), s: FAR, tau: 0.0, ws, way: Vec::new(), left: 0, k: 0 }
    }
    /// what it is made for
    pub fn tide(&self) -> f64 { self.tide }
    /// so many steps of it; whether it is whole
    pub fn go(&mut self, steps: usize) -> bool {
        let mut steps = steps;
        if self.left == 0 { steps = self.walk(steps); }
        if steps > 0 && self.left > 0 { self.fill(steps); if self.left == 0 { self.table.turn_round(); return true; } }
        false
    }
    pub fn done(self) -> Table { self.table }

    /// the way in: walked once from the deep end for every height together. Gives the steps it did not need
    fn walk(&mut self, steps: usize) -> usize {
        let (bed, bar, tide, sw) = (&self.bed, self.bar, self.tide, &self.sw);
        let w = 2.0 * std::f64::consts::PI / sw.period;
        let l0 = G * sw.period * sw.period / (2.0 * std::f64::consts::PI);
        let cg0 = G * sw.period / (4.0 * std::f64::consts::PI);
        let edge = bed.edge(tide);
        let (mut s, mut tau) = (self.s, self.tau);
        let (ws, way) = (&mut self.ws, &mut self.way);
        for step in 0..steps {
            let d = (bed.depth(s, bar) + tide).max(0.04);
            let k = number(w, d);
            let kh = k * d;
            let c = w / k;
            let cg = 0.5 * c * (1.0 + 2.0 * kh / (2.0 * kh).sinh().max(1e-9));
            let ks = (cg0 / cg).sqrt();
            way.push((s, tau, d, c));
            let ds = step_at(s - edge).max(0.05);
            // (the slope ahead, over a metre and a half or so)
            let slope = ((d - (bed.depth(s - 1.5, bar) + tide)) / 1.5).max(0.004);
            for (j, q) in ws.iter_mut().enumerate() {
                let h0 = HMAX * j as f64 / (NH - 1) as f64;
                let free = (h0 * ks).max(1e-6);
                let mut h = free * q.e.sqrt();
                let xi = slope / (h.max(0.03) / l0).sqrt();
                let gam = (1.06 + 0.14 * xi.ln()).clamp(0.6, 1.1);
                if !q.on && h > gam * d && d > 0.06 && h > 0.05 {
                    q.on = true;
                    q.t0 = tau;
                    // (over so gentle a floor as the bar's the numbers say it only ever spills, and the wave seen best from the beach never
                    // went over. A bar throws them all the same: the wave comes on it out of deeper water, faster than it can slow down.
                    // The more so the higher it is; 23 Dec 2026)
                    let bar = 0.72 * smooth(0.45, 1.0, h) * smooth(0.0, 0.25, bed.depth(s + 14.0, bar) - bed.depth(s, bar));
                    q.kind = (smooth(0.25, 0.85, xi).max(bar) + sw.breaks * 0.8).clamp(0.0, 1.0);
                    self.table.breaks[j].push(Break { out: s - edge, h, d, xi, kind: q.kind });
                }
                if q.on {
                    let stable = 0.4 * d / free;
                    if q.e > stable * stable { q.e -= (0.15 / d * (q.e - stable * stable) * ds).min(q.e * 0.4); }
                    h = free * q.e.sqrt();
                    if h < 0.43 * d && d > 0.3 { q.on = false; }
                }
                let to = if q.on { 1.0 } else { 0.0 };
                // (whole within a metre of the break; it goes as the wave forms again, over some eight)
                q.br += (to - q.br) * (1.0 - (-ds / if q.on { 0.6 } else { 6.0 }).exp());
                q.since.push((h.min(1.1 * d), q.br, q.t0, q.kind, tau));
            }
            if d <= 0.045 || s < edge - 0.5 {
                self.table.edge = s;
                self.left = NS;
                return steps - step - 1;
            }
            // (a broken wave runs on as a bore, faster than the long wave it was: taken for the middle height)
            tau += ds / c;
            s -= ds;
        }
        (self.s, self.tau) = (s, tau);
        0
    }

    /// into the table, from its far end in
    fn fill(&mut self, steps: usize) {
        let (ws, way, t) = (&self.ws, &self.way, &mut self.table.t);
        let (n, mut k) = (way.len(), self.k);
        let to = self.left.saturating_sub(steps);
        for i in (to..self.left).rev() {
            let x = at(i);
            while k + 1 < n && way[k + 1].0 > x { k += 1; }
            let (a, b) = (way[k], way[(k + 1).min(n - 1)]);
            let f = if a.0 > b.0 { ((a.0 - x) / (a.0 - b.0)).clamp(0.0, 1.0) } else { 0.0 };
            let mix = |p: f64, q: f64| p + (q - p) * f;
            let tau_x = mix(a.1, b.1);
            // (the sea lies a little lower between crests, the surf's own water a little higher at the shore)
            let d = mix(a.2, b.2);
            let o = (NH * NS + i) * 4;
            t[o] = tau_x as f32;
            t[o + 1] = d as f32;
            t[o + 2] = mix(a.3, b.3) as f32;
            t[o + 3] = 0.0;
            for (j, q) in ws.iter().enumerate() {
                let (p, r) = (q.since[k], q.since[(k + 1).min(n - 1)]);
                let o = (j * NS + i) * 4;
                t[o] = mix(p.0, r.0) as f32;
                t[o + 1] = mix(p.1, r.1) as f32;
                // the break this place is after, or the next one it is before
                let next = breaks_after(q.since.as_slice(), k);
                let since = tau_x - p.2;
                let (stage, kind) = match next {
                    // (first what it has broken on has its time, then the next: it was the next one's from the moment it broke, so that on the
                    // bar no lip ever came down, its white was there at once and no water flew, 24 Dec 2026. Over the last of that time its
                    // clock runs on to where it is a spent one: there it is the same wave by either)
                    Some((t0, _)) if since.is_finite() && since < apart(t0 - p.2) => {
                        let (to, from) = (apart(t0 - p.2), (0.6 * apart(t0 - p.2)).min(1.0));
                        ((since + (AFTER - to).max(0.0) * smooth(from, (to - 0.35).max(from + 0.05), since)).min(AFTER), p.3)
                    }
                    Some((t0, kind)) if t0 - tau_x < BEFORE => (tau_x - t0, kind),
                    _ if since.is_finite() => (since.min(AFTER), p.3),
                    _ => (-BEFORE, 0.0),
                };
                let show = smooth(-1.6, -0.2, stage) * (1.0 - smooth(2.0, 3.2, stage));
                t[o + 2] = stage as f32;
                t[o + 3] = (kind * show) as f32;
            }
            // (a wave a hand higher than its neighbour goes over a bank farther out than that does. There the lip of the one shortens to nothing over
            // three rows: from a whole one to none in half a metre of crest it ended like a sheet of tin cut square, 24 Dec 2026)
            let lip: [f32; NH] = std::array::from_fn(|j| t[(j * NS + i) * 4 + 3]);
            for j in 0..NH {
                let mut most = lip[j];
                for n in 1..=3 {
                    if let Some(l) = j.checked_sub(n).map(|m| lip[m]) { most = most.min(l + 0.5 * (n - 1) as f32); }
                    if j + n < NH { most = most.min(lip[j + n] + 0.5 * (n - 1) as f32); }
                }
                t[(j * NS + i) * 4 + 3] = most;
            }
        }
        (self.left, self.k) = (to, k);
    }
}

impl Table {
    /// the last row, from the way there
    fn turn_round(&mut self) {
        let last = self.ends();
        for i in 0..NS {
            let s = self.place(last - COMES * i as f64 / (NS - 1) as f64);
            self.t[((NH + 1) * NS + i) * 4] = s as f32;
        }
    }

    #[inline]
    fn cell(s: f64) -> (usize, f64) {
        let u = ((s + IN).clamp(0.0, FAR) / FAR).sqrt() * (NS - 1) as f64;
        let i = (u as usize).min(NS - 2);
        (i, u - i as f64)
    }
    /// a wave of deep height `h0` when it is `s` off the shore: its four numbers
    pub fn wave(&self, h0: f64, s: f64) -> [f64; 4] {
        let (i, f) = Self::cell(s);
        let v = (h0.clamp(0.0, HMAX) / HMAX) * (NH - 1) as f64;
        let j = (v as usize).min(NH - 2);
        let g = v - j as f64;
        std::array::from_fn(|c| {
            let q = |j: usize, i: usize| self.t[(j * NS + i) * 4 + c] as f64;
            if c == 2 { return stage(stage(q(j, i), q(j, i + 1), f), stage(q(j + 1, i), q(j + 1, i + 1), f), g); }
            (q(j, i) * (1.0 - f) + q(j, i + 1) * f) * (1.0 - g) + (q(j + 1, i) * (1.0 - f) + q(j + 1, i + 1) * f) * g
        })
    }
    /// how broken a wave is of those four numbers: between two heights of the table, one broken there and one not yet, by its own
    /// clock (surf.wgsl surfBroken)
    pub fn broken(w: &[f64; 4]) -> f64 {
        let now = w[1].max(smooth(0.02, 0.15, w[1]) * smooth(0.0, 0.35, w[2]) * (1.0 - smooth(3.0, 5.0, w[2])));
        now * (1.0 - smooth(-2.5, -1.5, w[2]) * (1.0 - smooth(-0.15, 0.1, w[2])))
    }
    /// the way there: seconds from FAR, depth, speed, mean level
    pub fn way(&self, s: f64) -> [f64; 4] {
        let (i, f) = Self::cell(s);
        std::array::from_fn(|c| { let q = |i: usize| self.t[(NH * NS + i) * 4 + c] as f64; q(i) * (1.0 - f) + q(i + 1) * f })
    }
    /// the seconds from FAR to the water's edge
    pub fn ends(&self) -> f64 { self.t[NH * NS * 4] as f64 }
    /// where a wave is that has `to` seconds to go to that edge, no more than COMES: m off the mean waterline, and past the edge a metre a second up the
    /// beach. By the table's last row, as the shaders have it (surf.wgsl surfComes)
    pub fn comes(&self, to: f64) -> f64 {
        let u = (to / COMES).clamp(0.0, 1.0) * (NS - 1) as f64;
        let i = (u as usize).min(NS - 2);
        let q = |i: usize| self.t[((NH + 1) * NS + i) * 4] as f64;
        q(i) + (q(i + 1) - q(i)) * (u - i as f64) + to.min(0.0)
    }
    /// where a wave that set out `t` seconds ago is, m off the mean waterline (FAR: not come in yet)
    pub fn place(&self, t: f64) -> f64 {
        // (seconds fall as i grows)
        let q = |i: usize| self.t[(NH * NS + i) * 4] as f64;
        if t <= 0.0 { return FAR; }
        if t >= q(0) { return self.edge - (t - q(0)); }
        let (mut lo, mut hi) = (0usize, NS - 1);
        while hi - lo > 1 { let m = (lo + hi) / 2; if q(m) > t { lo = m; } else { hi = m; } }
        let f = (q(lo) - t) / (q(lo) - q(hi)).max(1e-9);
        let u = (lo as f64 + f) / (NS - 1) as f64;
        FAR * u * u - IN
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// the check of docs/research/sea-shore/01 "The bed for calmer waves", with this code: five tides, four waves
    fn crashes(bed: &Bed, bar: f64, show: bool) -> usize {
        let mut good = 0;
        let sw = Swell::default();
        let mut t = Table::new();
        for tide in [-0.6, -0.3, 0.0, 0.3, 0.6] {
            t.make(bed, bar, tide, &sw);
            let mut line = format!("tide {tide:+.1}:");
            for h in [0.6, 0.8, 1.05, 1.35] {
                let j = (h / HMAX * (NH - 1) as f64).round() as usize;
                let b = &t.breaks[j];
                // (a crash at the beach: the last break over the edge of the terrace, within 27 m of the waterline (it was 20, over a face that fell
                // away there: no room was left for the wave to curl, land and roll in), 0.4 m high or more, more falling than sliding; the
                // highest of a set may go over farther out and come in white)
                let last = b.iter().rev().find(|b| b.h > 0.25);
                let ok = last.is_some_and(|b| b.out < 27.0 && b.h >= 0.4 && b.kind > 0.35);
                good += ok as usize;
                line += &format!("  {:.2}m [", HMAX * j as f64 / (NH - 1) as f64);
                for b in b.iter().filter(|b| b.h > 0.2) { line += &format!("{:.0}m/{:.2}/{:.2} ", b.out, b.h, b.kind); }
                line += if ok { "] ok" } else { "] --" };
            }
            if show { println!("{line}"); }
        }
        good
    }

    /// a table made a few steps a frame is the one made at once
    #[test]
    fn by_slices() {
        let (sw, mut whole) = (Swell::default(), Table::new());
        whole.make(&Bed::default(), 1.0, 0.3, &sw);
        for a_frame in [1, 7, 220] {
            let (mut m, mut frames) = (Making::new(&Bed::default(), 1.0, 0.3, &sw), 1);
            while !m.go(a_frame) { frames += 1; }
            let t = m.done();
            if a_frame == 1 { println!("{frames} steps"); assert!(frames <= STEPS && frames * 2 > STEPS, "{frames}"); }
            assert!(t.t == whole.t && t.edge == whole.edge);
            for (a, b) in t.breaks.iter().zip(&whole.breaks) { assert!(a.len() == b.len() && a.iter().zip(b).all(|(p, q)| p.out == q.out && p.h == q.h)); }
        }
    }

    #[test]
    fn beach_break() {
        let bed = Bed::default();
        println!("the bar:");
        let a = crashes(&bed, 1.0, true);
        println!("{a} of 20\nthe gap:");
        let gap = crashes(&bed, 0.0, true);
        println!("{gap} of 20");
        for s in [0.0, 5.0, 9.0, 12.0, 14.0, 18.0, 24.0, 30.0, 35.0, 42.0, 50.0, 80.0, 115.0, 200.0, 400.0] { print!("{s}:{:.2} ", bed.depth(s, 1.0)); }
        println!();
        assert!(a >= 15 && gap >= 15, "{a} and {gap} of 20 crash at the beach");
        // (and no numbers the editor lets through give a bed that is not one)
        for face in [0.04, 0.6] { for wide in [0.0, 30.0] { for bar_at in [2.0, 60.0, 300.0] { for bar_wide in [3.0, 30.0] { for step in [0.1, 1.5] {
            let b = Bed { step, face, wide, bar_at, bar_wide, terrace: 3.0, ..bed };
            for k in 0..400 { let d = b.depth(k as f64 * 0.5, 1.0); assert!(d.is_finite() && d < 20.0, "{b:?} {k}: {d}"); }
        } } } } }
    }

    #[test]
    fn swell_in_sets() {
        let sw = Swell::default();
        let h: Vec<f64> = (0..400).map(|n| sw.wave(2 * n)).collect();
        let second = (0..400).map(|n| sw.wave(2 * n + 1)).sum::<f64>() / 400.0;
        let (mean, most) = (h.iter().sum::<f64>() / 400.0, h.iter().cloned().fold(0.0, f64::max));
        println!("mean {mean:.2} most {most:.2}: {:?}", h[..40].iter().map(|v| (v * 100.0).round() / 100.0).collect::<Vec<_>>());
        assert!((0.7..0.95).contains(&mean) && (1.1..1.4).contains(&most) && second < 0.85 * mean);
        for n in 0..400 { assert!(sw.birth(n + 1) > sw.birth(n) + 0.8 * sw.pace() && (Swell::id(n) >= 0.5) == (n % 2 == 1)); }
    }

    #[test]
    fn finds_its_place() {
        let (sw, mut t) = (Swell::default(), Table::new());
        t.make(&Bed::default(), 1.0, 0.0, &sw);
        for s in [900.0, 400.0, 120.0, 40.0, 12.0, 3.0] { let got = t.place(t.way(s)[0]); assert!((got - s).abs() < 0.02 * s + 0.05, "{s} -> {got}"); }
        println!("in from {FAR} m: {:.0} s; from 150 m: {:.0} s", t.ends(), t.ends() - t.way(150.0)[0]);
        // (at high water too, up the beach from the mean waterline: every place its own moment and depth)
        for tide in [-0.5, 0.0, 0.5] {
            t.make(&Bed::default(), 1.0, tide, &sw);
            let edge = -tide / SHORE_SLOPE;
            for off in [30.0, 12.0, 6.0, 3.0, 1.5] {
                let s = edge + off;
                let [when, d, c, _] = t.way(s);
                let (a, b) = (t.place(when), t.comes(t.ends() - when));
                assert!((a - s).abs() < 0.1 && (b - s).abs() < 0.1, "tide {tide}, {off} m from the edge at {edge:.1}: {s:.2} -> {a:.2} and {b:.2}");
                assert!((d - (Bed::default().depth(s, 1.0) + tide)).abs() < 0.02 && (c * c / (G * d) - 1.0).abs() < 0.1, "{tide} {s}: {d} {c}");
            }
            println!("tide {tide:+.1}: the edge at {:.1}; the last 8, 4, 2 m take {:.1}, {:.1}, {:.1} s", t.edge, t.ends() - t.way(edge + 8.0)[0], t.ends() - t.way(edge + 4.0)[0], t.ends() - t.way(edge + 2.0)[0]);
        }
    }
}
