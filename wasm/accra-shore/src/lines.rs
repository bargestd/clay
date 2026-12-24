//! What is laid on the beach along a line drawn by hand in the editor (docs/research/sea-shore/06-editable.md): a wrack
//! line, which goes into the patches' map as an outline either side of it and whose rubbish is strewn along it here; and
//! a track, which is walked or rolled here step by step into the prints that stay (prints.rs `still`).
//!
//! Cost: an edit's work, or one move of the camera by a few metres, never a frame's. `near` looks at the stretches of
//! line within reach alone.
use crate::outline::TurfMap;
use crate::prints::{Mark, Prints};
use crate::touches::Touches;
use accra_touch::{kind, Touch, CLAW, CLOVEN, FOOT, HOOF, LEFT, PAW, WHEEL};
use wasm_bindgen::prelude::*;

// ------------------------------------------------------------------ a line's own outline
/// About `half` metres either side of a line, as a ring: each side wavering by a third as a tide's edge does, narrowing to
/// its ends, its corners mitred to one and a half of that at most
fn ribbon(line: &[[f32; 2]], half: f32, out: &mut Vec<f32>) {
    let long: f32 = line.windows(2).map(|w| (w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1])).sum();
    if long < 0.05 { return; }
    let step = (half * 1.2).clamp(0.4, 2.0).max(long / 400.0).min(long / 4.0);
    let mut p: Vec<[f32; 2]> = Vec::with_capacity((long / step) as usize + 2);
    let mut at = vec![0.0f32];
    p.push(line[0]);
    let mut left = step;
    for w in line.windows(2) {
        let (d, l) = ([w[1][0] - w[0][0], w[1][1] - w[0][1]], (w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1]));
        let mut t = left;
        while t < l { p.push([w[0][0] + d[0] * t / l, w[0][1] + d[1] * t / l]); at.push(at[at.len() - 1] + step); t += step; }
        left = t - l;
    }
    let end = line[line.len() - 1];
    if long - at[at.len() - 1] < step * 0.4 { *p.last_mut().unwrap() = end; *at.last_mut().unwrap() = long; } else { p.push(end); at.push(long); }
    let n = p.len();
    if n < 2 { return; }
    let wide = |k: usize, side: f32| {
        let from_end = at[k].min(long - at[k]) / (half * 4.0).min(long * 0.4);
        half * (0.2 + 0.8 * smooth(0.0, 1.0, from_end)) * (0.7 + 0.6 * noise(p[k][0] * 0.55 + side * 19.3, p[k][1] * 0.55 + side * 7.7))
    };
    let way = |a: [f32; 2], b: [f32; 2]| { let (x, y) = (b[0] - a[0], b[1] - a[1]); let l = x.hypot(y).max(1e-6); [x / l, y / l] };
    let off = |k: usize, side: f32| {
        let a = way(p[k.max(1) - 1], p[k.max(1)]);
        let b = if k + 1 < n { way(p[k], p[k + 1]) } else { a };
        let (mx, my) = (-(a[1] + b[1]), a[0] + b[0]);
        let l = mx.hypot(my).max(1e-3);
        let (mx, my) = (mx / l, my / l);
        let h = wide(k, side);
        let s = (h / (mx * -b[1] + my * b[0]).max(0.2)).min(h * 1.5);
        [mx * s, my * s]
    };
    for k in 0..n { let o = off(k, 0.0); out.extend([p[k][0] + o[0], p[k][1] + o[1]]); }
    for k in (0..n).rev() { let o = off(k, 1.0); out.extend([p[k][0] - o[0], p[k][1] - o[1]]); }
}

/// the patches' outlines set in their map as `TurfMap.set` takes them, but where `half` is over 0 the points given are a line,
/// and its outline is `half` metres either side of it
#[wasm_bindgen]
pub fn outlines(map: &mut TurfMap, pts: &[f32], start: &[u32], sharp: &[f32], slots: &[u8], half: &[f32]) {
    if half.iter().all(|h| *h <= 0.0) { map.set(pts, start, sharp, slots); return; }
    let (mut p, mut s, mut at) = (Vec::new(), Vec::new(), vec![0u32]);
    for k in 0..slots.len() {
        let (a, b) = (start[k] as usize, start[k + 1] as usize);
        if half[k] > 0.0 {
            let line: Vec<[f32; 2]> = pts[a * 2..b * 2].chunks_exact(2).map(|q| [q[0], q[1]]).collect();
            ribbon(&line, half[k], &mut p);
            s.resize(p.len() / 2, 0.0);
        } else {
            p.extend_from_slice(&pts[a * 2..b * 2]);
            s.extend_from_slice(&sharp[a..b]);
        }
        at.push((p.len() / 2) as u32);
    }
    map.set(&p, &at, &s, slots);
}

// ------------------------------------------------------------------ dice
/// lowbias32 (src/core/hash.ts hash32)
#[inline]
fn hash(mut x: u32) -> u32 {
    x ^= x >> 16; x = x.wrapping_mul(0x21f0aaad); x ^= x >> 15; x = x.wrapping_mul(0x735a2d97); x ^ (x >> 15)
}
#[inline]
fn dice(seed: u32, k: u32) -> f32 { hash(seed ^ k.wrapping_mul(0x9e3779b9)) as f32 / 4294967296.0 }
/// the ground shader's own noise (sandGlsl.ts sandNoise): the rubbish lies where the weed does
fn noise(x: f32, y: f32) -> f32 {
    let h = |i: i32, j: i32| {
        let mut h = (i as u32).wrapping_mul(0x8da6b343) ^ (j as u32).wrapping_mul(0xd8163841);
        h ^= h >> 13; h = h.wrapping_mul(0x5bd1e995); h ^= h >> 15;
        (h & 0xffffff) as f32 / 16777216.0
    };
    let (i, j) = (x.floor(), y.floor());
    let (u, v) = (x - i, y - j);
    let (u, v) = (u * u * (3.0 - 2.0 * u), v * v * (3.0 - 2.0 * v));
    let (i, j) = (i as i32, j as i32);
    let (a, b, c, d) = (h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1));
    a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// how much of a wrack line lies at a place (world x, z), by how broken up it is: sandGlsl.ts sandWrack's
pub fn unbroken(x: f32, z: f32, broken: f32) -> f32 { let lo = broken * 0.8 - 0.15; smooth(lo, lo + 0.2, noise(x * 0.31 + 5.3, -z * 0.31 + 5.3)) }

// ------------------------------------------------------------------ a wrack line's rubbish
struct Strewn { a: [f32; 2], b: [f32; 2], from: f32, rate: f32, half: f32, broken: f32, seed: u32 }
/// floats a piece: x, z (world m), way (rad), size, which piece, how deep it lies in the sand (0..1)
const PIECE: usize = 6;
const KINDS: usize = 16;
#[wasm_bindgen]
#[derive(Default)]
pub struct Wrack { runs: Vec<Strewn>, weights: Vec<f32>, all: Vec<(f32, [f32; PIECE])>, out: Vec<f32> }
#[wasm_bindgen]
impl Wrack {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Wrack { Wrack::default() }
    /// the lines (x, z world m, one after another), where each begins and the end, and four floats a line: half its width,
    /// pieces a metre of it, how broken up, its dice; `weights`: how many of each piece there are, against the others
    pub fn set(&mut self, pts: &[f32], start: &[u32], lines: &[f32], weights: &[f32]) {
        self.runs.clear();
        let all: f32 = weights.iter().sum();
        let mut sum = 0.0;
        self.weights = weights.iter().map(|w| { sum += w / all; sum }).collect();
        for (k, l) in lines.chunks_exact(4).enumerate() {
            let mut from = 0.0;
            let p = &pts[start[k] as usize * 2..start[k + 1] as usize * 2];
            for e in 1..p.len() / 2 {
                let (a, b) = ([p[e * 2 - 2], p[e * 2 - 1]], [p[e * 2], p[e * 2 + 1]]);
                if l[1] > 0.0 { self.runs.push(Strewn { a, b, from, rate: l[1], half: l[0], broken: l[2], seed: hash(l[3].to_bits()) }); }
                from += (b[0] - a[0]).hypot(b[1] - a[1]);
            }
        }
    }
    /// the pieces within `reach` of (x, z), the nearest `most` of them: how many floats, written at `sheet`: how many of
    /// each piece there are (`KINDS` of them), then the pieces, one kind after another
    pub fn near(&mut self, x: f32, z: f32, reach: f32, most: usize) -> usize {
        self.all.clear();
        self.out.clear();
        for r in &self.runs {
            let (dx, dz) = (r.b[0] - r.a[0], r.b[1] - r.a[1]);
            let len = dx.hypot(dz);
            if len < 1e-3 { continue; }
            let (ux, uz) = (dx / len, dz / len);
            // (the part of the run within reach, along it)
            let (mid, off) = ((x - r.a[0]) * ux + (z - r.a[1]) * uz, (z - r.a[1]) * ux - (x - r.a[0]) * uz);
            let far = reach + r.half;
            if off.abs() > far { continue; }
            let w = (far * far - off * off).sqrt();
            let (s0, s1) = ((mid - w).max(0.0), (mid + w).min(len));
            if s1 <= s0 { continue; }
            // (each piece by its number along the whole line, so an edit of one end moves none at the other)
            for k in ((r.from + s0) * r.rate).ceil() as u32..=((r.from + s1) * r.rate).floor() as u32 {
                let d = |n: u32| dice(r.seed, k.wrapping_mul(8).wrapping_add(n));
                let s = (k as f32 + d(0) - 0.5) / r.rate - r.from;
                if s < 0.0 || s > len { continue; }
                let across = (d(1) + d(2) - 1.0) * r.half * 1.25;
                let (px, pz) = (r.a[0] + ux * s - uz * across, r.a[1] + uz * s + ux * across);
                let far = (px - x) * (px - x) + (pz - z) * (pz - z);
                if far > reach * reach || d(3) > unbroken(px, pz, r.broken) * 0.94 + 0.06 { continue; }
                let what = d(4);
                let piece = self.weights.iter().position(|w| what <= *w).unwrap_or(0);
                self.all.push((far, [px, pz, d(5) * std::f32::consts::TAU, 0.85 + 0.3 * d(6), piece as f32, d(7) * d(7)]));
            }
        }
        if self.all.len() > most { self.all.select_nth_unstable_by(most, |a, b| a.0.total_cmp(&b.0)); self.all.truncate(most); }
        self.all.sort_unstable_by(|a, b| a.1[4].total_cmp(&b.1[4]).then(a.0.total_cmp(&b.0)));
        self.out.resize(KINDS, 0.0);
        for (_, p) in &self.all { self.out[p[4] as usize] += 1.0; self.out.extend(p); }
        self.out.len()
    }
    pub fn sheet(&self) -> *const f32 { self.out.as_ptr() }
}

// ------------------------------------------------------------------ tracks
/// who made a track: what its marks are, their size (m), how many legs (0: it rolls or is dragged), a step or a stride (m),
/// how far to either side its feet or wheels go (m), its press (kPa), how far its feet turn out (rad)
struct Maker { what: u32, shape: u32, size: f32, legs: u8, step: f32, gauge: f32, press: f32, out: f32 }
const fn m(what: u32, shape: u32, size: f32, legs: u8, step: f32, gauge: f32, press: f32, out: f32) -> Maker { Maker { what, shape, size, legs, step, gauge, press, out } }
/// src/shore/lines.ts TRACK_MAKERS' order; the last is a canoe's keel
const MAKERS: [Maker; 12] = [
    m(FOOT, 0, 0.285, 2, 0.72, 0.055, 55.0, 0.12), m(FOOT, 1, 0.285, 2, 0.70, 0.055, 55.0, 0.12), m(FOOT, 2, 0.275, 2, 0.66, 0.06, 55.0, 0.16), m(FOOT, 3, 0.25, 2, 0.64, 0.06, 60.0, 0.14),
    m(HOOF, 0, 0.13, 4, 1.72, 0.11, 150.0, 0.03), m(CLOVEN, 0, 0.105, 4, 1.35, 0.12, 130.0, 0.05), m(PAW, 0, 0.07, 4, 0.84, 0.055, 50.0, 0.04), m(CLAW, 0, 0.06, 2, 0.17, 0.028, 14.0, 0.1),
    m(WHEEL, 0, 0.205, 0, 0.5, 0.76, 90.0, 0.0), m(WHEEL, 1, 0.22, 0, 0.5, 0.42, 60.0, 0.0), m(WHEEL, 2, 0.1, 0, 0.4, 0.0, 85.0, 0.0), m(WHEEL, 0, 0.55, 0, 0.5, 0.0, 70.0, 0.0),
];
const CANOE: usize = 11;
const PLAIN: usize = 14;
/// (marks a track, and all of them together)
const EACH: usize = 6000;
const MOST: usize = 24000;

/// where a line is `s` metres along, its height, its way: the line's corners rounded over a stride
struct Walk<'a> { p: &'a [f32], at: Vec<f32> }
impl Walk<'_> {
    fn new(p: &[f32]) -> Walk<'_> {
        let mut at = vec![0.0];
        for k in 1..p.len() / 3 { at.push(at[k - 1] + (p[k * 3] - p[k * 3 - 3]).hypot(p[k * 3 + 1] - p[k * 3 - 2])); }
        Walk { p, at }
    }
    fn len(&self) -> f32 { *self.at.last().unwrap() }
    fn on(&self, s: f32) -> [f32; 3] {
        let s = s.clamp(0.0, self.len());
        let k = self.at.partition_point(|a| *a <= s).clamp(1, self.at.len() - 1);
        let t = (s - self.at[k - 1]) / (self.at[k] - self.at[k - 1]).max(1e-6);
        let (a, b) = (&self.p[k * 3 - 3..], &self.p[k * 3..]);
        [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    }
    fn go(&self, s: f32) -> ([f32; 3], f32) {
        let (a, b, c) = (self.on(s - 0.5), self.on(s), self.on(s + 0.5));
        ([(a[0] + b[0] * 2.0 + c[0]) * 0.25, (a[1] + b[1] * 2.0 + c[1]) * 0.25, b[2]], (c[0] - a[0]).atan2(c[2 - 1] - a[1]))
    }
}

/// One line's track. `set`: who, the shape they leave (under 0: their own), size, how many, how wide apart (m), how worn
/// (0..1), how hard they trod, the dice
fn lay(prints: &mut Prints, line: &[f32], set: &[f32], out: &mut Vec<Mark>) {
    let (who, own, size, count, spread, worn, hard, seed) = (set[0] as usize, set[1], set[2], set[3].max(1.0) as u32, set[4], set[5], set[6], hash(set[7].to_bits()));
    let Some(m) = MAKERS.get(who) else { return };
    if line.len() < 6 { return; }
    let w = Walk::new(line);
    let len = w.len();
    let shape = if own >= 0.0 { Some(own as usize) } else if who == CANOE { Some(PLAIN) } else { None };
    let most = out.len() + EACH;
    // (what is left of each mark: sand runs back into some sooner than into others)
    let left = |k: u32| ((1.0 - worn) * (0.8 + 0.2 * dice(seed, k ^ 0x5bd1))).max(0.06);
    let mut put = |out: &mut Vec<Mark>, x: f32, z: f32, y: f32, dir: f32, len: f32, m: &Maker, size: f32, flags: u32, who: u32, id: Option<usize>, k: u32| {
        if out.len() >= most { return; }
        let t = Touch { x, z, y, t: 0.0, dir, kind: kind(m.what, size, flags, m.shape, who), press: m.press * hard, len };
        if let Some(mut q) = prints.mark(&t, id) { q.keep = left(k); out.push(q); }
    };
    for j in 0..count {
        let one = hash(seed ^ (j + 1).wrapping_mul(0x9e3779b9));
        let d = |k: u32| dice(one, k);
        // each a line of their own beside the others', wandering a little off it
        let side = if count > 1 { ((j as f32 + 0.5) / count as f32 - 0.5) * spread + (d(1) - 0.5) * spread / count as f32 } else { 0.0 };
        let (p1, p2, sway) = (d(2) * 6.28, d(3) * 6.28, if m.legs > 0 { 0.05 + 0.04 * spread.min(3.0) } else { 0.03 });
        let own = size * if m.legs == 2 && who != 7 { 0.92 + 0.16 * d(4) } else { 0.96 + 0.08 * d(4) };
        let back = d(5) < 0.3 && count > 2;      // (some came the other way)
        let sidestep = |s: f32| side + sway * ((s * 0.9 + p1).sin() + (s * 0.37 + p2).sin());
        let place = |s: f32, across: f32| {
            let (p, dir) = w.go(if back { len - s } else { s });
            let dir = if back { dir + std::f32::consts::PI } else { dir };
            let a = sidestep(s) + across;
            // (across: to the right of the way they go; three.js z runs south, so right of (sin, cos) is (-cos, sin))
            ([p[0] - dir.cos() * a, p[1] + dir.sin() * a, p[2]], dir + (sidestep(s + 0.2) - sidestep(s - 0.2)) / -0.4)
        };
        let step = m.step * own;
        match m.legs {
            2 => {
                let mut s = step * d(6);
                let mut k = 0u32;
                while s < len {
                    let left_foot = k & 1 == 0;
                    let (p, dir) = place(s, if left_foot { -m.gauge * own } else { m.gauge * own } + (d(k * 4 + 40) - 0.5) * 0.03 * own);
                    let turn = (if left_foot { m.out } else { -m.out }) + (d(k * 4 + 41) - 0.5) * 0.16;
                    put(out, p[0], p[1], p[2], dir + turn, 0.0, m, m.size * own, if left_foot { LEFT } else { 0 }, j, shape, k + j * 977);
                    s += step * (0.92 + 0.16 * d(k * 4 + 42));
                    k += 1;
                }
            }
            4 => {
                // (at a walk the hind foot comes down on or just before where the fore foot was)
                let mut s = step * d(6);
                let mut k = 0u32;
                while s < len {
                    for leg in 0..4u32 {
                        let (left_foot, hind) = (leg & 1 == 0, leg >= 2);
                        let at = s + if left_foot { 0.0 } else { step * 0.5 } + if hind { step * (0.05 + 0.05 * d(k * 16 + leg * 3 + 80)) } else { 0.0 };
                        if at > len { continue; }
                        let (p, dir) = place(at, if left_foot { -m.gauge * own } else { m.gauge * own } + (d(k * 16 + leg * 3 + 81) - 0.5) * 0.04 * own);
                        let turn = (if left_foot { m.out } else { -m.out }) + (d(k * 16 + leg * 3 + 82) - 0.5) * 0.14;
                        put(out, p[0], p[1], p[2], dir + turn, 0.0, m, m.size * own * if hind { 0.94 } else { 1.0 }, if left_foot { LEFT } else { 0 }, j, shape, k * 4 + leg + j * 977);
                    }
                    s += step * (0.95 + 0.1 * d(k * 16 + 95));
                    k += 1;
                }
            }
            _ => {
                let n = (len / (m.step * 0.8)).ceil().max(1.0) as u32;
                for rail in 0..if m.gauge > 0.0 { 2 } else { 1 } {
                    let a = if rail == 0 { -m.gauge * own } else { m.gauge * own };
                    let mut was = place(0.0, a).0;
                    for k in 1..=n {
                        let p = place(len * k as f32 / n as f32, a).0;
                        let (dx, dz) = (p[0] - was[0], p[1] - was[1]);
                        put(out, p[0], p[1], p[2], dx.atan2(dz), dx.hypot(dz), m, m.size * own, 0, 0x8000 + j * 2 + rail, shape, k / 6 + j * 977);
                        was = p;
                    }
                }
            }
        }
    }
    // the feet of those who pushed the canoe down, either side of its keel
    if who == CANOE {
        for (j, side) in [-0.95f32, -0.7, 0.72, 1.0].iter().enumerate() {
            let feet = &MAKERS[3];
            let (mut s, mut k) = (dice(seed, 60 + j as u32), 0u32);
            while s < len {
                let (p, dir) = w.go(s);
                let a = side * size + if k & 1 == 0 { -0.09 } else { 0.09 } + (dice(seed, k * 7 + 70 + j as u32) - 0.5) * 0.12;
                put(out, p[0] - dir.cos() * a, p[1] + dir.sin() * a, p[2], dir + (dice(seed, k * 7 + 71 + j as u32) - 0.5) * 0.5, 0.0, feet, 0.25, if k & 1 == 0 { LEFT } else { 0 }, 0, None, k + j as u32 * 977);
                s += 0.3 + 0.2 * dice(seed, k * 7 + 72 + j as u32);
                k += 1;
            }
        }
    }
}

#[wasm_bindgen]
impl Touches {
    /// the prints made in play inside an outline (x, z world m) forgotten
    pub fn forget_in(&mut self, ring: &[f32]) {
        let (ox, oz) = (self.ox as f32, self.oz as f32);
        let p: Vec<[f32; 2]> = ring.chunks_exact(2).map(|q| [q[0] - ox, q[1] - oz]).collect();
        self.marks.drop_in(&p);
    }
    /// the tracks laid by hand: their lines (x, z, the ground's height; one after another), where each begins and the
    /// end, and eight floats each (`lay`). They stay as they are until the wash takes them
    pub fn tracks(&mut self, pts: &[f32], start: &[u32], sets: &[f32]) -> usize {
        let p = &mut self.marks;
        let mut all = Vec::new();
        let live = p.lift_wheels();
        if p.on() {
            for (k, s) in sets.chunks_exact(8).enumerate() {
                if all.len() < MOST { lay(p, &pts[start[k] as usize * 3..start[k + 1] as usize * 3], s, &mut all); }
            }
        }
        p.put_wheels(live);
        let (ox, oz) = (self.ox as f32, self.oz as f32);
        for m in &mut all { m.x -= ox; m.z -= oz; }
        self.marks.keep_still(all);
        self.marks.stills()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_ribbon_is_as_wide_as_asked() {
        let mut o = Vec::new();
        ribbon(&[[0.0, 0.0], [10.0, 0.0], [20.0, 5.0]], 0.8, &mut o);
        // (a pair of points across it at every step, the first ones at its two ends)
        let n = o.len() / 4;
        let across = |k: usize| (o[k * 2] - o[(2 * n - 1 - k) * 2]).hypot(o[k * 2 + 1] - o[(2 * n - 1 - k) * 2 + 1]);
        assert!((0..n).all(|k| across(k) < 1.6 * 1.4), "never much wider than asked");
        assert!(across(0) < 0.5 && across(n - 1) < 0.5, "it narrows to its ends");
        let mid: f32 = (n / 3..2 * n / 3).map(across).sum::<f32>() / (n / 3) as f32;
        assert!((1.2..2.0).contains(&mid), "{mid}");
    }

    #[test]
    fn rubbish_stays_where_it_is() {
        let mut w = Wrack::new();
        w.set(&[0.0, 0.0, 60.0, 0.0], &[0, 2], &[0.7, 4.0, 0.0, 3.0], &[1.0, 2.0, 1.0]);
        let n = w.near(30.0, 1.0, 12.0, 400);
        let a = w.out.clone();
        let a = a[KINDS..].to_vec();
        let n = (n - KINDS) / PIECE;
        assert!((70..=110).contains(&n), "{n}");
        assert!(a.chunks_exact(PIECE).all(|p| p[1].abs() < 0.9 && p[4] < 3.0));
        // (a step on, the same pieces where both reach; and no more than asked, the nearest)
        w.near(31.0, 1.0, 12.0, 400);
        let b = w.out[KINDS..].to_vec();
        let same = a.chunks_exact(PIECE).filter(|p| b.chunks_exact(PIECE).any(|q| p == &q)).count();
        assert!(same * 10 > n * 8);
        assert_eq!(w.near(30.0, 1.0, 12.0, 20), KINDS + 20 * PIECE);
        assert!(w.out[KINDS..].chunks_exact(PIECE).all(|p| (p[0] - 30.0).abs() < 5.0));
    }
}
