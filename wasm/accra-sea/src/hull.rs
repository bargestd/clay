//! The boats the sea is kept out of (docs/research/sea-shore/CONTRACT.md, "The hull block"): each hull is a volume, a table of
//! how wide, how deep and how high it is at sixteen places along it, and the sea's pixels inside one are not drawn
//! (src/render/water/hullGlsl.ts, src/render/gpuocean/hull.wgsl). The page makes the block here each frame for the few nearest
//! boats, from where each one is and how it rides the water, by the same sums as the program that draws them
//! (src/render/kit/material.ts FLOAT_NORMAL). When the physics floats the boats it writes the block instead, with the water
//! that stands inside them.

use crate::js;
use crate::view;

pub const STATIONS: usize = 16;
/// a header: how many hulls, how many stations, how many numbers a hull
pub const HEADER: usize = 3;
/// a hull: its place and turn (7), its length, its circle, the water inside (its level, m over the hull's own floor line in the
/// world, and how it leans along and across), then half its width, its floor and its side at each station. With no water inside the first
/// lean is free and says how her section stands between floor and side (`wide`): 0 round (a quarter of an ellipse, a canoe's), else the
/// height of the rail she is widest at (m, a jet ski's)
pub const HULL: usize = 7 + 1 + 1 + 3 + STATIONS * 3;
pub const MOST: usize = 8;
/// no water inside
pub const DRY: f32 = -1000.0;
/// what the page hands over a boat: its matrix (16, three.js), its length and its stations, in its model's own frame, and its section's shape
pub const ROW: usize = 16 + 1 + STATIONS * 3 + 1;
/// a boat further than this (m) has no volume: the sea in it cannot be seen
const REACH: f64 = 260.0;
/// the nearest are looked for again once the camera has gone this far (m)
const AGAIN: f64 = 4.0;
/// how upright a boat is (1: wholly) under which she has her side under and is full: 50 degrees over
const OVER: f32 = 0.64;
/// how far outside the picture a boat still has one (m): the foam and the shade along her side, and she herself upside down in the water
const BESIDE: f64 = 18.0;

#[derive(Default)]
pub struct Hulls {
    rows: Vec<f32>,
    /// heave, pitch, roll and when (4 a boat), and their rates (3), as the place worker last had them
    at: Vec<f32>,
    rate: Vec<f32>,
    /// how much of the sea's moving each takes, and whether the sea stands in her (the boats that take on water:
    /// wasm/accra-shore boats.rs, src/render/shore/boats.ts)
    how: Vec<(f32, bool)>,
    /// the nearest boats, and where the camera was when they were found
    near: Vec<usize>,
    from: Option<[f64; 2]>,
    /// how far boats have gone since (m)
    gone: f32,
    pub block: Vec<f32>,
}

/// what of the picture boats can take from the sea or lay foam on: a rectangle round all of them, 0 to 1 across and down it (left, top, right,
/// bottom; none: nothing is in it). `round`: a boat's middle and a reach each, `m`: world to clip, three's
pub fn seen(round: &[f64], m: &[f64]) -> [f64; 4] {
    let mut o = [2.0f64, 2.0, -1.0, -1.0];
    for b in round.chunks_exact(4).filter(|b| b[3] > 0.0) {
        for c in 0..8 {
            let e = |k: usize| b[k] + if c >> k & 1 == 0 { -b[3] } else { b[3] };
            let (x, y, z) = (e(0), e(1), e(2));
            let at = |r: usize| m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r];
            let w = at(3);
            // (about the eye, or behind it)
            if w < 0.05 { if (0..8).any(|c| { let e = |k: usize| b[k] + if c >> k & 1 == 0 { -b[3] } else { b[3] }; m[3] * e(0) + m[7] * e(1) + m[11] * e(2) + m[15] >= 0.05 }) { return [0.0, 0.0, 1.0, 1.0]; } break; }
            let (u, v) = (0.5 + 0.5 * at(0) / w, 0.5 - 0.5 * at(1) / w);
            o = [o[0].min(u), o[1].min(v), o[2].max(u), o[3].max(v)];
        }
    }
    o
}

/// the turn of a matrix's columns (each a unit long) as x, y, z, w
fn quat(c: [[f64; 3]; 3]) -> [f64; 4] {
    let (m00, m11, m22) = (c[0][0], c[1][1], c[2][2]);
    let t = m00 + m11 + m22;
    if t > 0.0 {
        let s = 0.5 / (t + 1.0).sqrt();
        [(c[1][2] - c[2][1]) * s, (c[2][0] - c[0][2]) * s, (c[0][1] - c[1][0]) * s, 0.25 / s]
    } else if m00 > m11 && m00 > m22 {
        let s = 2.0 * (1.0 + m00 - m11 - m22).sqrt();
        [0.25 * s, (c[1][0] + c[0][1]) / s, (c[2][0] + c[0][2]) / s, (c[1][2] - c[2][1]) / s]
    } else if m11 > m22 {
        let s = 2.0 * (1.0 + m11 - m00 - m22).sqrt();
        [(c[1][0] + c[0][1]) / s, 0.25 * s, (c[2][1] + c[1][2]) / s, (c[2][0] - c[0][2]) / s]
    } else {
        let s = 2.0 * (1.0 + m22 - m00 - m11).sqrt();
        [(c[2][0] + c[0][2]) / s, (c[2][1] + c[1][2]) / s, 0.25 * s, (c[0][1] - c[1][0]) / s]
    }
}

impl Hulls {
    pub fn new() -> Self { Hulls { block: vec![0.0; HEADER + MOST * HULL], ..Default::default() } }
    /// all the boats there are, ROW numbers each
    pub fn set(&mut self, rows: &[f32]) {
        let n = rows.len() / ROW;
        // (the same boats as before, and others after them: those ride on as they did)
        let same = rows.chunks_exact(ROW).zip(self.rows.chunks_exact(ROW)).take_while(|(a, b)| a == b).count();
        self.rows = rows.to_vec();
        self.at.truncate(same * 4);
        self.at.resize(n * 4, 0.0);
        self.rate.truncate(same * 3);
        self.rate.resize(n * 3, 0.0);
        self.how = vec![(1.0, false); n];
        self.near.clear();
        self.from = None;
    }
    /// one of them stands otherwise than she was handed over: her matrix now, how much of the sea's moving she takes, and `open`:
    /// flooded to the sea's own level, which is then drawn in her
    pub fn place(&mut self, boat: usize, m: &[f32], share: f32, open: bool) {
        if boat >= self.how.len() || m.len() < 16 { return; }
        self.gone += (self.rows[boat * ROW + 12] - m[12]).abs().max((self.rows[boat * ROW + 14] - m[14]).abs());
        self.rows[boat * ROW..boat * ROW + 16].copy_from_slice(&m[..16]);
        if self.how[boat].1 != open { self.from = None; }
        self.how[boat] = (share, open);
    }
    /// another hull in one's place, long and stations and shape (ROW less its matrix); empty: none
    pub fn shape(&mut self, boat: usize, hull: &[f32]) {
        let Some(r) = self.rows.get_mut(boat * ROW + 16..(boat + 1) * ROW) else { return };
        if hull.len() == ROW - 16 { r.copy_from_slice(hull); } else { r.fill(0.0); }
        self.from = None;
    }
    /// the last `n` of them stand as their matrices have them, whatever the sea does: the player's (driven.rs)
    pub fn stand(&mut self, n: usize) { let m = self.how.len(); for h in &mut self.how[m - n.min(m)..] { h.0 = 0.0; } }
    /// those that go about by themselves (run.rs), from boat `first` on: where they are now
    pub fn follow(&mut self, first: usize, place: &[f32]) {
        if (first + place.len() / 16) * ROW > self.rows.len() { return; }
        let mut far = 0.0f32;
        for (m, r) in place.chunks_exact(16).zip(self.rows[first * ROW..].chunks_exact_mut(ROW)) {
            far = far.max((r[12] - m[12]).abs()).max((r[14] - m[14]).abs());
            r[..16].copy_from_slice(m);
        }
        self.gone += far;
    }
    /// how some of them ride the water, from boat `first` on
    pub fn ride(&mut self, first: usize, at: &[f32], rate: &[f32]) {
        let n = (at.len() / 4).min(rate.len() / 3);
        if (first + n) * ROW > self.rows.len() { return; }
        self.at[first * 4..(first + n) * 4].copy_from_slice(&at[..n * 4]);
        self.rate[first * 3..(first + n) * 3].copy_from_slice(&rate[..n * 3]);
    }
    /// the block for an eye at (x, z) at time `t` (s, the page's clock); `riding`: by the place worker's answers, else by the
    /// clock's slow swell about `lift`, the flat sheet's own height. Gives how many hulls are in it: of the nearest `most` those the
    /// picture has any of (view.rs), still the nearest first
    pub fn frame(&mut self, x: f64, z: f64, t: f64, riding: bool, lift: f64, most: usize) -> usize {
        let n = self.rows.len() / ROW;
        if self.gone as f64 > AGAIN || self.from.is_none_or(|f| js::root(f[0] - x, f[1] - z) > AGAIN) {
            self.from = Some([x, z]);
            self.gone = 0.0;
            let far = |k: usize| { let m = &self.rows[k * ROW..]; js::root(m[12] as f64 - x, m[14] as f64 - z) };
            let mut near: Vec<(f64, usize)> = (0..n).map(|k| (far(k), k)).filter(|v| v.0 < REACH && !self.how[v.1].1 && self.rows[v.1 * ROW + 16] > 0.0).collect();
            near.sort_by(|a, b| a.0.total_cmp(&b.0));
            self.near.clear();
            self.near.extend(near.iter().take(MOST).map(|v| v.1));
        }
        let view = view::now();
        let mut j = 0;
        for &k in self.near.iter().take(most.min(MOST)) {
            let r = &self.rows[k * ROW..(k + 1) * ROW];
            // (the player's, over on her side: full, and the sea is drawn in her. Kept out of her still, the bare sand lay in her opening, 25 Dec 2026)
            if self.how[k].0 == 0.0 && r[5] < OVER * (r[4] * r[4] + r[5] * r[5] + r[6] * r[6]).sqrt() { continue; }
            let long = (r[16] * (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]).sqrt()) as f64;
            if !view::sees(&view, [r[12] as f64, 0.0, r[14] as f64], 0.5 * long + BESIDE) { continue; }
            let (a, v) = (&self.at[k * 4..k * 4 + 4], &self.rate[k * 3..k * 3 + 3]);
            let (heave, pitch, roll) = if riding {
                let dt = (t - a[3] as f64).clamp(0.0, 0.12);
                (a[0] as f64 + v[0] as f64 * dt, a[1] as f64 + v[1] as f64 * dt, a[2] as f64 + v[2] as f64 * dt)
            } else {
                let ph = r[12] as f64 * 0.131 + r[14] as f64 * 0.0719;
                (lift + (t * 0.83 + ph).sin() * 0.09, (t * 0.47 + ph * 0.6).sin() * 0.008, -(t * 0.61 + ph * 1.7).sin() * 0.035)
            };
            let share = self.how[k].0 as f64;
            let (heave, pitch, roll) = (heave * share, pitch * share, roll * share);
            // (the model's own: roll about its length, x, after pitch about z; then the placement's)
            let ((sp, cp), (sr, cr)) = (pitch.sin_cos(), roll.sin_cos());
            let own = [[cp, sp * cr, sp * sr], [-sp, cp * cr, cp * sr], [0.0, -sr, cr]];
            let col = |c: usize| [r[c * 4] as f64, r[c * 4 + 1] as f64, r[c * 4 + 2] as f64];
            let long = |c: [f64; 3]| (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]).sqrt().max(1e-6);
            let m = [col(0), col(1), col(2)];
            let size = m.map(long);
            let unit: [[f64; 3]; 3] = std::array::from_fn(|c| m[c].map(|e| e / size[c]));
            let turned: [[f64; 3]; 3] = std::array::from_fn(|c| std::array::from_fn(|e| (0..3).map(|i| unit[i][e] * own[c][i]).sum()));
            let q = quat(turned);
            let len = r[16] as f64 * size[0];
            let out = &mut self.block[HEADER + j * HULL..HEADER + (j + 1) * HULL];
            for e in 0..3 { out[e] = (r[12 + e] as f64 + m[1][e] * heave) as f32; }
            for e in 0..4 { out[3 + e] = q[e] as f32; }
            out[7] = len as f32;
            out[8] = (len * 0.5 + 0.2) as f32;
            out[9..12].copy_from_slice(&[DRY, (r[ROW - 1] as f64 * size[1]) as f32, 0.0]);
            for s in 0..STATIONS {
                let from = 17 + s * 3;
                out[12 + s * 3] = (r[from] as f64 * size[2]) as f32;
                out[13 + s * 3] = (r[from + 1] as f64 * size[1]) as f32;
                out[14 + s * 3] = (r[from + 2] as f64 * size[1]) as f32;
            }
            j += 1;
        }
        self.block[..HEADER].copy_from_slice(&[j as f32, STATIONS as f32, HULL as f32]);
        j
    }
}

/// how wide a hull is at the height `y`, against the most she is there: a boat (`rail` 0) round from her floor to her side; a jet ski
/// flared from her floor to her rail, stepping in over it and rounded to the top of her hood
pub fn wide(rail: f64, y: f64, floor: f64, side: f64) -> f64 {
    if rail > 0.0 {
        if y > rail { let u = y / rail - 1.0; return (0.86 - 0.17 * u * u).max(0.0); }
        return ((y - floor) / (rail - floor).max(0.01)).clamp(0.0, 1.0).sqrt();
    }
    let t = (y - floor) / (side - floor).max(0.01);
    (t * (2.0 - t)).max(0.0).sqrt()
}
/// whether a place in the world is inside a hull of the block (hull.wgsl and hullGlsl.ts do the same sums)
pub fn inside(block: &[f32], p: [f64; 3]) -> bool {
    for h in block[HEADER..].chunks_exact(HULL).take(block[0] as usize) {
        let d = [p[0] - h[0] as f64, p[1] - h[1] as f64, p[2] - h[2] as f64];
        if d[0] * d[0] + d[2] * d[2] > (h[8] * h[8]) as f64 { continue; }
        // (into the hull's own frame: turned back)
        let (q, w) = ([-h[3] as f64, -h[4] as f64, -h[5] as f64], h[6] as f64);
        let cross = |a: [f64; 3], b: [f64; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let t = cross(q, d).map(|v| 2.0 * v);
        let c = cross(q, t);
        let l: [f64; 3] = std::array::from_fn(|k| d[k] + w * t[k] + c[k]);
        let u = (l[0] / h[7] as f64 + 0.5) * (STATIONS - 1) as f64;
        if !(0.0..=(STATIONS - 1) as f64).contains(&u) { continue; }
        let i = (u as usize).min(STATIONS - 2);
        let f = u - i as f64;
        let at = |k: usize| { let (a, b) = (h[12 + i * 3 + k] as f64, h[15 + i * 3 + k] as f64); a + (b - a) * f };
        let (half, floor, side) = (at(0), at(1), at(2));
        if l[1] < floor || l[1] > side { continue; }
        if l[2].abs() < half * wide(h[10] as f64, l[1], floor, side) { return true; }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a canoe 14 m long, a metre deep and two wide, turned a quarter and moved
    fn boat(x: f32, z: f32, turn: f32) -> Vec<f32> {
        let (s, c) = turn.sin_cos();
        let mut r = vec![c, 0.0, -s, 0.0, 0.0, 1.0, 0.0, 0.0, s, 0.0, c, 0.0, x, -0.28, z, 1.0, 14.0];
        for i in 0..STATIONS { let t = i as f32 / 15.0; r.extend([(std::f32::consts::PI * t).sin().max(0.07), 0.05, 1.0]); }
        r.push(0.0);
        r
    }
    #[test]
    fn surf_hulls() {
        let mut h = Hulls::new();
        let mut rows = boat(100.0, 50.0, 0.0);
        rows.extend(boat(130.0, 50.0, std::f32::consts::FRAC_PI_2));
        rows.extend(boat(9000.0, 50.0, 0.3));
        h.set(&rows);
        assert_eq!(h.frame(101.0, 48.0, 0.0, true, 0.0, 8), 2);
        // in the first, over its side, off its bow; along z in the second, which is turned
        assert!(inside(&h.block, [100.0, 0.0, 50.0]) && inside(&h.block, [104.0, 0.0, 50.3]));
        assert!(!inside(&h.block, [100.0, 0.0, 51.4]) && !inside(&h.block, [108.0, 0.0, 50.0]) && !inside(&h.block, [100.0, 1.5, 50.0]));
        assert!(inside(&h.block, [130.0, 0.0, 54.0]) && !inside(&h.block, [134.0, 0.0, 50.0]));
        // rolled over by a third of a radian and lifted: the high side's water line is out, the low side's in
        h.ride(0, &[0.3, 0.0, 0.35, 0.0], &[0.0; 3]);
        h.frame(101.0, 48.0, 0.0, true, 0.0, 8);
        let y = |z: f64| inside(&h.block, [100.0, 0.25, 50.0 + z]);
        assert!(y(0.0) && y(0.5) != y(-0.5) || (0..20).any(|k| y(k as f64 * 0.05) != y(-(k as f64) * 0.05)));
        // flooded: the sea is drawn in her
        h.place(0, &boat(100.0, 50.0, 0.0), 0.3, true);
        assert_eq!(h.frame(101.0, 48.0, 0.0, true, 0.0, 8), 1);
        h.place(0, &boat(100.0, 50.0, 0.0), 0.3, false);
        assert_eq!(h.frame(101.0, 48.0, 0.0, true, 0.0, 8), 2);
        // (under way: she is followed, and found again when she has gone out of reach)
        let mut m = boat(100.0, 50.0, 0.0);
        m.truncate(16);
        m[12] = 103.0;
        h.follow(0, &m);
        assert!(h.frame(101.0, 48.0, 0.0, true, 0.0, 8) == 2 && inside(&h.block, [109.0, 0.0, 50.0]));
        m[12] = 900.0;
        h.follow(0, &m);
        assert_eq!(h.frame(101.0, 48.0, 0.0, true, 0.0, 8), 1);
        // over on her side, the player's own is full: the sea is drawn in her. Heeled in a turn she is not
        for (roll, n) in [(0.6f32, 1), (1.3, 0), (3.1, 0)] {
            let (s, c) = roll.sin_cos();
            m[12] = 100.0;
            m[4..7].copy_from_slice(&[0.0, c, s]);
            m[8..11].copy_from_slice(&[0.0, -s, c]);
            let mut her = boat(100.0, 50.0, 0.0);
            her[..16].copy_from_slice(&m);
            let mut one = Hulls::new();
            one.set(&her);
            one.stand(1);
            assert_eq!(one.frame(101.0, 48.0, 0.0, true, 0.0, 8), n, "{roll}");
        }
        // (the turn it is handed out with is one: its length)
        let q = &h.block[HEADER + 3..HEADER + 7];
        assert!((q.iter().map(|v| v * v).sum::<f32>() - 1.0).abs() < 1e-5);
    }
    /// a boat the picture has any of has the same numbers whether or not the others are left out, and those behind the eye have none
    #[test]
    fn hulls_in_view() {
        let mut h = Hulls::new();
        let rows: Vec<f32> = (0..24).flat_map(|k| { let a = k as f32 * 0.9; boat((20.0 + 6.0 * k as f32) * a.sin(), (20.0 + 6.0 * k as f32) * a.cos(), a) }).collect();
        h.set(&rows);
        let (mut drawn, mut left) = (0, 0);
        for i in 0..700 {
            let (eye, way) = ([30.0 * (i as f64 * 0.02).sin(), 1.8, 30.0 * (i as f64 * 0.031).cos()], i as f64 * 0.05);
            view::tell(None);
            let n = h.frame(eye[0], eye[2], i as f64 * 0.05, false, 0.0, 8);
            let all = h.block.clone();
            let v = view::tests::level(eye, way, None);
            view::tell(Some(v));
            let m = h.frame(eye[0], eye[2], i as f64 * 0.05, false, 0.0, 8);
            assert!(n == 8 && h.block[0] == m as f32);
            let mut j = 0;
            for b in all[HEADER..].chunks_exact(HULL) {
                if j < m && h.block[HEADER + j * HULL..HEADER + (j + 1) * HULL] == *b { j += 1; continue; }
                assert!(!v.sees([b[0] as f64, 0.0, b[2] as f64], b[8] as f64 + 10.0));
                left += 1;
            }
            assert_eq!(j, m);
            drawn += m;
        }
        view::tell(None);
        assert!(drawn > 1000 && left > 2000, "{drawn} {left}");
    }
    #[test]
    fn rectangle() {
        // (an eye at the middle looking down -z, 90 degrees up and across)
        let m = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0, -1.0, 0.0, 0.0, -0.1, 0.0];
        let near = |a: [f64; 4], b: [f64; 4]| a.iter().zip(&b).all(|(a, b)| (a - b).abs() < 1e-9);
        assert!(near(super::seen(&[0.0, 0.0, -11.0, 1.0], &m), [0.45, 0.45, 0.55, 0.55]));
        assert!(near(super::seen(&[0.0, 0.0, -0.5, 1.0], &m), [0.0, 0.0, 1.0, 1.0]));
        assert!(near(super::seen(&[0.0, 0.0, 9.0, 1.0, 0.0, 0.0, 0.0, 0.0], &m), [2.0, 2.0, -1.0, -1.0]));
        assert!(near(super::seen(&[0.0, 0.0, 9.0, 1.0, 5.0, 5.0, -11.0, 1.0], &m), [0.5 + 0.5 * 4.0 / 12.0, 0.5 - 0.3, 0.8, 0.5 - 0.5 * 4.0 / 12.0]));
    }
}
