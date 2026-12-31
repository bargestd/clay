//! What the mall needs once it stands in the city (src/mall/city.ts): from where the outside can be seen, so that the city is not drawn where it cannot; the
//! shutters down over the shops at night and what they bar; the tills.
use super::{cinema, finish::*, fit::Piece, Mall, Mesh, P};
use wasm_bindgen::prelude::*;

/// how far in from a front its shutter hangs; a shop open this wide of one's feet is not shut on them
const OUT: f32 = 0.16;
/// the physics' records (wasm/accra-phys statics.rs PRIM_REC): a box that stays where it is
const PRIM: usize = 14; const FIXED: f32 = 12.0;

/// the head of the walls round the open court over the mall's datum (m): 7.2 all round, measured in the game (30 Dec 2026)
const HEAD: f32 = 7.0;
/// how far round the open court the sun comes in under the walkways' ceilings at most (m)
const ROUND: f32 = 14.0;
/// do two lines cross
fn cross(a: [f32; 2], b: [f32; 2], c: [f32; 2], d: [f32; 2]) -> bool {
    let side = |p: [f32; 2], q: [f32; 2], r: [f32; 2]| (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    (side(a, b, c) > 0.0) != (side(a, b, d) > 0.0) && (side(c, d, a) > 0.0) != (side(c, d, b) > 0.0)
}
impl Mall {
    /// everything on the ground floor one cannot see through
    pub(crate) fn blinds(&self) -> impl Iterator<Item = [f32; 4]> + '_ {
        self.walls.chunks_exact(4).map(|w| [w[0], w[1], w[2], w[3]]).chain(self.units.iter().filter(|u| !u.up).flat_map(|u| (0..u.ring.len()).filter(|&i| u.kinds[i] != 2).map(|i| { let (a, b) = (u.ring[i], u.ring[(i + 1) % u.ring.len()]); [a[0], a[1], b[0], b[1]] })))
    }
    /// the ways the ground outside is seen by: the mall's gates, then the fronts of shops that open on the street and on no walkway
    pub(crate) fn outs(&self) -> Vec<[f32; 4]> {
        let street = self.units.iter().filter(|u| !u.up).flat_map(|u| (0..u.ring.len()).filter(|&i| u.kinds[i] == 2).filter_map(|i| { let (a, b, d, o, l) = u.edge(i);
            // (the most of it with nothing of the mall's a metre before it)
            let bare = (0..9).filter(|&k| { let t = l * (k as f32 + 0.5) / 9.0; let p = [a[0] + d[0] * t + o[0], a[1] + d[1] * t + o[1]]; !self.floored(p[0], p[1]) }).count(); (bare > 4).then_some([a[0], a[1], b[0], b[1]]) }).collect::<Vec<_>>());
        self.gates.chunks_exact(4).map(|g| [g[0], g[1], g[2], g[3]]).chain(street).take(30).collect()
    }
    /// is that place in the mall: a shop, the court, the hall or a walkway
    fn floored(&self, x: f32, y: f32) -> bool {
        self.units.iter().any(|u| super::off_ring(&u.ring, x, y) == 0.0) || super::off_ring(&self.court_ring, x, y) == 0.0 || super::off_ring(&self.hall_ring, x, y) == 0.0 || self.ways.chunks_exact(6).any(|t| super::off_ring(&[[t[0], t[1]], [t[2], t[3]], [t[4], t[5]]], x, y) == 0.0)
    }
    /// a shop whose front is shut at night: not the cinema, nor what is upstairs
    fn shuts(&self, i: usize) -> bool { let u = &self.units[i]; !u.up && u.kinds.contains(&2) }
}
#[wasm_bindgen]
impl Mall {
    /// can the open air be seen from an eye there: through one of the ways out, or over the court
    pub fn sees_out(&self, x: f32, y: f32, z: f32) -> bool { self.sees(x, y, z) != 0 }
    /// what of the open air can be seen from an eye there: 1 the sky, over the court, and a bit each from 2 on for the ways out the ground outside is seen through.
    /// (From the upper floor any of it is all of it)
    pub fn sees(&self, x: f32, y: f32, z: f32) -> u32 {
        let up = z > cinema::HALF; if up && self.part_at(x, y, z) >= 4 { return if self.shut_in(x, y, z) == 0 { u32::MAX } else { 0 }; }
        let e = [x, y];
        // (walls out of the way first: those near the eye hide the most)
        let mut near: Vec<(f32, [f32; 4])> = self.blinds().map(|w| (((w[0] + w[2]) * 0.5 - x).hypot((w[1] + w[3]) * 0.5 - y) - (w[2] - w[0]).hypot(w[3] - w[1]) * 0.5, w)).collect();
        near.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        let seen = |a: [f32; 2], b: [f32; 2], step: f32| {
            let l = (b[0] - a[0]).hypot(b[1] - a[1]); let n = (l / step).ceil().max(1.0) as usize;
            (0..n).any(|i| { let t = (i as f32 + 0.5) / n as f32; let q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
                // (stopped just short of the opening, so the wall beside it does not count)
                let k = 1.0 - 0.12 / (q[0] - x).hypot(q[1] - y).max(0.2); let q = [x + (q[0] - x) * k, y + (q[1] - y) * k];
                !near.iter().any(|(_, w)| cross(e, q, [w[0], w[1]], [w[2], w[3]])) })
        };
        let ways = self.outs.iter().enumerate().filter(|(_, g)| (g[0] - x).hypot(g[1] - y) < 9.0 || seen([g[0], g[1]], [g[2], g[3]], 0.4)).fold(0u32, |b, (i, _)| b | 2 << i);
        let sky = super::off_ring(&self.court_ring, x, y) < 1.0 || (0..self.court_ring.len()).any(|i| seen(self.court_ring[i], self.court_ring[(i + 1) % self.court_ring.len()], 0.8));
        if up && (ways != 0 || sky) { u32::MAX } else { ways | sky as u32 }
    }
    /// where in the picture those ways out are (`which`: of `sees`): left, foot, right, head, each from 0 to 1; the whole of it standing by one (`e`: the eye); empty
    /// where none is. `m`: from the mall's axes to the picture's, three's sixteen numbers
    pub fn ways_in_view(&self, m: &[f32], ex: f32, ey: f32, which: u32) -> Vec<f32> { self.openings(m, ex, ey, which & !1 | if which == u32::MAX { 1 } else { 0 }, false, 2.6) }
    /// the same with the open court's own sky in it: where in the picture anything of the open air is, empty where nothing is
    pub fn air_in_view(&self, m: &[f32], ex: f32, ey: f32, which: u32) -> Vec<f32> { self.openings(m, ex, ey, which, false, 2.6) }
    /// and where what lies past the building is, the sky with it: over the court only above its walls' heads, which hide all behind them from the floor within
    pub fn past_in_view(&self, m: &[f32], ex: f32, ey: f32, which: u32) -> Vec<f32> { self.openings(m, ex, ey, which, false, HEAD - 0.4) }
    /// 1 for each box (its two corners on the plan, then its top) of the city that stays under the roofs seen from an eye in the mall that sees the open air by the court alone: it looks out over the
    /// head of the court's far wall. The eye may be half a metre off
    pub fn under_roofs(&self, ex: f32, ey: f32, ez: f32, boxes: &[f32]) -> Vec<u8> {
        let ring = &self.court_ring; let n = ring.len(); let ez = ez + 0.4; let rise = HEAD - ez; let e = [ex, ey];
        // (how far the court's far side is that way; none: that way looks out by nothing)
        let far = |t: f32| { let d = [t.cos(), t.sin()]; (0..n).filter_map(|i| { let (a, b) = (ring[i], ring[(i + 1) % n]); let (a, q) = ([a[0] - e[0], a[1] - e[1]], [b[0] - a[0], b[1] - a[1]]); let c = d[0] * q[1] - d[1] * q[0]; if c.abs() < 1e-6 { return None; }
            let (s, u) = ((a[0] * q[1] - a[1] * q[0]) / c, (a[0] * d[1] - a[1] * d[0]) / c); (s > 0.0 && (0.0..=1.0).contains(&u)).then_some(s) }).fold(0.0, f32::max) };
        boxes.chunks_exact(5).map(|b| {
            let near = [ex.clamp(b[0], b[2]) - ex, ey.clamp(b[1], b[3]) - ey]; let d = near[0].hypot(near[1]) - 0.5; if d < 1.0 || rise < 0.1 { return 0; }
            // (its bearings, about its middle's; one that does not hold the eye covers less than half the round)
            let m = ((b[1] + b[3]) * 0.5 - ey).atan2((b[0] + b[2]) * 0.5 - ex); let turn = |x: f32, y: f32| { let a = (y - ey).atan2(x - ex) - m; a - (a / std::f32::consts::TAU).round() * std::f32::consts::TAU };
            let c = [turn(b[0], b[1]), turn(b[2], b[1]), turn(b[0], b[3]), turn(b[2], b[3])]; let (lo, hi) = (c.iter().copied().fold(f32::MAX, f32::min) - 0.02, c.iter().copied().fold(f32::MIN, f32::max) + 0.02);
            let r = ring.iter().filter(|p| (lo..=hi).contains(&turn(p[0], p[1]))).map(|p| (p[0] - ex).hypot(p[1] - ey)).fold(far(m + lo).max(far(m + hi)), f32::max);
            (r <= 0.0 || b[4] - ez < rise / (r + 0.5) * d) as u8
        }).collect()
    }
    /// where in the picture the sun can fall on anything (src/mall/place.ts mallOpen): under the open court and as far round it as it comes in, by the gates, and outside
    pub fn sun_in_view(&self, m: &[f32], ex: f32, ey: f32, which: u32) -> Vec<f32> { let by = which != u32::MAX && super::off_ring(&self.court_ring, ex, ey) < ROUND + 2.0; self.openings(m, ex, ey, which | by as u32, true, 2.6) }
    /// is the floor of the open court seen from a place over the roofs, no further than `far`: the pit is some 8 m deep under its parapet and 40 m across
    pub fn court_seen(&self, x: f32, y: f32, up: f32, far: f32) -> bool {
        let off = ((x + 12.12).hypot(y - 15.2) - 22.0).max(0.0); up > 10.0 && off < 5.0 * (up - 9.0) && off.hypot(up) < far
    }
    /// how far a place is from the inside: 0 in the mall, else metres to the nearest way in
    pub fn from_in(&self, x: f32, y: f32) -> f32 {
        if self.floored(x, y) { return 0.0; }
        self.gates.chunks_exact(4).map(|g| { let d = [g[2] - g[0], g[3] - g[1]]; let t = (((x - g[0]) * d[0] + (y - g[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1])).clamp(0.0, 1.0); (g[0] + d[0] * t - x).hypot(g[1] + d[1] * t - y) }).fold(f32::MAX, f32::min)
    }
    /// a shop's shutters, down: steel slats from the head of its front to the floor, a bar along the foot; empty where it has none
    pub fn shutter(&self, i: usize) -> Piece {
        let mut m = Mesh::default();
        if self.shuts(i) { let u = &self.units[i]; for e in (0..u.ring.len()).filter(|&e| u.kinds[e] == 2) {
            let (a, b, d, o, l) = u.edge(e); let (f0, f1) = (self.floor(a[0], a[1]), self.floor(b[0], b[1])); let top = u.z.max(f0).max(f1) + super::front::top(u.look) + 0.06;
            let at = |t: f32, out: f32, h: f32| -> P { [a[0] + d[0] * t + o[0] * out, a[1] + d[1] * t + o[1] * out, h] };
            let n = (l / 3.2).ceil().max(1.0) as usize;
            // (in lengths, a channel between two)
            for k in 0..n { let (s, e) = (l * k as f32 / n as f32, l * (k + 1) as f32 / n as f32); let z = |t: f32| f0 + (f1 - f0) * t / l - 0.02;
                m.quad([at(s, OUT, z(s)), at(e, OUT, z(e)), at(e, OUT, top), at(s, OUT, top)], [150, 152, 154], SLATS);
                m.quad([at(s, OUT + 0.02, z(s)), at(e, OUT + 0.02, z(e)), at(e, OUT + 0.02, z(e) + 0.14), at(s, OUT + 0.02, z(s) + 0.14)], [92, 94, 97], METAL); m.quad([at(s, OUT, z(s) + 0.14), at(s, OUT + 0.02, z(s) + 0.14), at(e, OUT + 0.02, z(e) + 0.14), at(e, OUT, z(e) + 0.14)], [92, 94, 97], METAL);
                for t in if k == 0 { vec![s, e] } else { vec![e] } { let p = at(t.clamp(0.05, l - 0.05), OUT + 0.01, z(t)); m.block(p, d, 0.09, 0.07, top - z(t), [120, 122, 125], METAL); } }
            // (its box under the sign, over the slats)
            m.block(at(l * 0.5, OUT + 0.1, top - 0.27), d, l, 0.24, 0.26, [132, 134, 137], METAL);
        } }
        Piece::of(m)
    }
    /// what the shutters bar, for the game's physics (its records, `at` the mall's anchor in the city and its datum); `down`: 1 for each shop whose shutter is down
    pub fn shutter_solids(&self, ax: f64, ay: f64, az: f64, down: &[u8]) -> Vec<f32> {
        let mut o = Vec::with_capacity(PRIM * 90);
        for i in (0..self.units.len()).filter(|&i| down.get(i) == Some(&1) && self.shuts(i)) { let u = &self.units[i]; for e in (0..u.ring.len()).filter(|&e| u.kinds[e] == 2) {
            let (a, b, d, n, l) = u.edge(e); let c = [(a[0] + b[0]) * 0.5 + n[0] * OUT, (a[1] + b[1]) * 0.5 + n[1] * OUT];
            o.extend([0.0, (ax + c[0] as f64) as f32, (ay + c[1] as f64) as f32, (az + (u.z + 1.5) as f64) as f32, l * 0.5, 0.06, 1.7, d[1].atan2(d[0]), FIXED, 0.0, 0.0, 0.0, 0.0, 0.0]);
        } }
        o
    }
    /// what a look from there along (`d`, a metre long) meets first: a shop and how far off it is; -1 for the mall itself (its floors, ceilings and walls); nothing: []
    pub fn look(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32, far: f32) -> Vec<f32> {
        let step = 0.2f32; let mut was = false; let (mut t, mut left) = (0.0f32, 0.0f32);
        while t < far {
            let (p, q, r) = (x + dx * t, y + dy * t, z + dz * t);
            if r < 14.0 && r > -3.0 {
                let up = r > cinema::HALF && matches!(self.part_at(p, q, r), a if a != 1); let i = if r > cinema::HALF && !up { self.unit_at(p, q) } else { self.shop_at(p, q, r) };
                let low = if up { cinema::HALF } else { self.floor(p, q) };
                if i >= 0 && r > low - 0.1 && (up || r < low + 4.2) { return vec![i as f32, t]; }
                // (a front stands in a gap between the walkway and its shop: only what is out for longer than that has left)
                let here = self.from_in(p, q) == 0.0; if was && r < low { return vec![-1.0, t]; } if here { was |= r >= low; left = t; } else if was && t - left > 0.9 { return vec![-1.0, left]; }
            } else if was { return vec![-1.0, t]; }
            t += step;
        }
        Vec::new()
    }
    /// a roof is over a place in the mall (the court has none)
    pub fn roofed(&self, x: f32, y: f32) -> bool { self.from_in(x, y) == 0.0 && super::off_ring(&self.court_ring, x, y) > 0.0 }
    /// how high the ceiling is over the mall's own ground (0.1 m a step, 0: open air) on a grid of cells `step` wide from (x0, y0): what the rain stops at (src/render/rain.ts)
    pub fn roof_map(&self, x0: f32, y0: f32, step: f32, w: usize, h: usize) -> Vec<u8> {
        let mut o = vec![0u8; w * h];
        for j in 0..h { for i in 0..w {
            let (x, y) = (x0 + (i as f32 + 0.5) * step, y0 + (j as f32 + 0.5) * step); if !self.roofed(x, y) { continue; }
            let top = if self.part_at(x, y, 5.5) != 1 { 13.0 } else if super::off_ring(&self.hall_ring, x, y) == 0.0 { 9.0 } else { 4.9 };
            o[j * w + i] = (top * 10.0) as u8;
        } }
        o
    }
    /// the till one could pay at from there: the shop's number (one past the last: the court's; then the kiosks), or -1
    pub fn till_near(&self, x: f32, y: f32, z: f32) -> i32 {
        self.pays.iter().filter(|p| (p.1[2] - z).abs() < 1.4).map(|p| ((p.1[0] - x).hypot(p.1[1] - y), p.0)).filter(|p| p.0 < 1.7).min_by(|a, b| a.0.total_cmp(&b.0)).map_or(-1, |p| p.1 as i32)
    }
    pub fn tills(&self) -> Vec<f32> { self.pays.iter().flat_map(|p| [p.0 as f32, p.1[0], p.1[1], p.1[2]]).collect() }
}

impl Mall {
    /// left, foot, right, head of what lies behind the ways out `which` has (from bit 1 on), and over the court (bit 0)
    fn openings(&self, m: &[f32], ex: f32, ey: f32, which: u32, sun: bool, foot: f32) -> Vec<f32> {
        // (from the upper floor it may be seen past the doors too: all of the picture)
        if which == u32::MAX { return vec![0.0, 0.0, 1.0, 1.0]; }
        let mut o = [1.0f32, 1.0, 0.0, 0.0]; let join = |o: &mut [f32; 4], b: [f32; 4]| { let b = [b[0].max(0.0), b[1].max(0.0), b[2].min(1.0), b[3].min(1.0)]; if b[0] < b[2] && b[1] < b[3] { *o = [o[0].min(b[0]), o[1].min(b[1]), o[2].max(b[2]), o[3].max(b[3])]; } };
        if which & 1 != 0 {
            // (over the court: from its walls' heads up, as high as the picture goes; in it, or by it, all of the picture)
            let round = if sun { ROUND } else { 0.0 }; if foot < HEAD - 1.0 && super::off_ring(&self.court_ring, ex, ey) < 1.5 + round { return vec![0.0, 0.0, 1.0, 1.0]; }
            let q: Vec<[f32; 4]> = self.court_ring.iter().flat_map(|c| [foot, 600.0].map(|z| std::array::from_fn(|r| m[r] * c[0] + m[4 + r] * z - m[8 + r] * c[1] + m[12 + r]))).collect();
            join(&mut o, bounds(&q));
            if sun {
                let n = self.court_ring.len() as f32; let c = self.court_ring.iter().fold([0.0, 0.0], |a, p| [a[0] + p[0] / n, a[1] + p[1] / n]);
                let q: Vec<[f32; 4]> = self.court_ring.iter().flat_map(|p| { let v = [p[0] - c[0], p[1] - c[1]]; let k = 1.0 + ROUND * 1.45 / v[0].hypot(v[1]).max(1.0); let p = [c[0] + v[0] * k, c[1] + v[1] * k]; [-0.4f32, 5.0].map(|z| std::array::from_fn(|r| m[r] * p[0] + m[4 + r] * z - m[8 + r] * p[1] + m[12 + r])) }).collect();
                join(&mut o, bounds(&q));
            }
        }
        for (_, g) in self.outs.iter().enumerate().filter(|(i, _)| which & 2 << i != 0) {
            // (along it and across it, a little wide)
            let l = (g[2] - g[0]).hypot(g[3] - g[1]).max(0.01); let d = [(g[2] - g[0]) / l, (g[3] - g[1]) / l]; let (c, h) = ([(g[0] + g[2]) * 0.5, (g[1] + g[3]) * 0.5], [l * 0.5 + if sun { 2.0 } else { 1.0 }, if sun { 9.5 } else { 0.8 }]);
            let r = [ex - c[0], ey - c[1]]; if (r[0] * d[0] + r[1] * d[1]).abs() < h[0] + 0.5 && (r[1] * d[0] - r[0] * d[1]).abs() < h[1] + 0.5 { return vec![0.0, 0.0, 1.0, 1.0]; }
            // (from the floor to over its head; what of it lies behind the eye cut off)
            let q: [[f32; 4]; 8] = std::array::from_fn(|k| { let (a, b, z) = (if k & 1 == 0 { -h[0] } else { h[0] }, if k & 2 == 0 { -h[1] } else { h[1] }, if k & 4 == 0 { -3.0f32 } else { 5.0 });
                let p = [c[0] + d[0] * a - d[1] * b, z, -(c[1] + d[1] * a + d[0] * b)]; std::array::from_fn(|r| m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]) });
            join(&mut o, bounds(&q));
        }
        if o[0] < o[2] { o.to_vec() } else { vec![] }
    }
}
/// the least box in the picture (0 to 1) round some corners (three's clip space), what lies behind the eye cut off
fn bounds(q: &[[f32; 4]]) -> [f32; 4] {
    let mut b = [1.0f32, 1.0, 0.0, 0.0]; let mut put = |x: f32, y: f32, w: f32| { let (u, v) = (x / w * 0.5 + 0.5, y / w * 0.5 + 0.5); b = [b[0].min(u), b[1].min(v), b[2].max(u), b[3].max(v)]; };
    for a in q { if a[3] > 0.05 { put(a[0], a[1], a[3]); for c in q.iter().filter(|c| c[3] <= 0.05) { let t = (a[3] - 0.05) / (a[3] - c[3]); put(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, 0.05); } } }
    b
}
#[cfg(test)]
mod tests {
    use super::super::tests::small;
    #[test]
    fn a_shut_shop_has_a_shutter_and_a_bar_across_its_front() {
        let m = small(&[1, 0, 0, 0, 0, 1]); assert!(!m.shutter(0).index().is_empty());
        let s = m.shutter_solids(5000.0, 100.0, 40.0, &[1]); assert_eq!(s.len(), 14); assert!((s[1] - 5005.0).abs() < 1e-3 && (s[2] - 100.16).abs() < 1e-3 && (s[4] - 5.0).abs() < 1e-4, "{s:?}");
        assert!(m.shutter_solids(0.0, 0.0, 0.0, &[0]).is_empty(), "not where it is up");
    }
    /// a way out ahead is where it is in the picture, one behind is not in it, one stood by is all of it
    #[test]
    fn a_way_out_has_its_place_in_the_picture() {
        let mut m = small(&[1, 0, 0, 0, 0, 1]); let eye = [1.0f32, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0, -1.0, 0.0, 0.0, 0.0, 0.0]; m.gates = vec![8.0, 20.0, 12.0, 20.0, 8.0, -20.0, 12.0, -20.0]; m.outs = m.outs();
        let r = m.ways_in_view(&eye, 0.0, 0.0, 2); assert!((r[0] - 0.668).abs() < 0.01 && (r[2] - 0.839).abs() < 0.01 && r[1] < 0.43 && r[3] > 0.61, "{r:?}");
        assert!(m.ways_in_view(&eye, 0.0, 0.0, 4).is_empty(), "behind"); assert!(m.ways_in_view(&eye, 0.0, 0.0, 1).is_empty(), "none seen"); assert_eq!(m.ways_in_view(&eye, 0.0, 0.0, u32::MAX), [0.0, 0.0, 1.0, 1.0], "from upstairs"); assert_eq!(m.ways_in_view(&eye, 10.0, 19.2, 2), [0.0, 0.0, 1.0, 1.0]);
    }
    #[test]
    fn the_open_air_has_its_place_in_the_picture() {
        let mut m = small(&[1, 0, 0, 0, 0, 1]); let eye = [1.0f32, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0, -1.0, 0.0, 0.0, 0.0, 0.0]; m.gates.clear(); m.outs = vec![];
        m.court_ring = vec![[8.0, 20.0], [12.0, 20.0], [12.0, 24.0], [8.0, 24.0]];
        let r = m.air_in_view(&eye, 0.0, 0.0, 1); assert!(r[0] > 0.6 && r[2] < 0.81 && r[1] > 0.5 && r[3] == 1.0, "over the court: {r:?}");
        assert!(m.air_in_view(&eye, 0.0, 0.0, 0).is_empty() && m.ways_in_view(&eye, 0.0, 0.0, 1).is_empty(), "not asked for"); assert_eq!(m.air_in_view(&eye, 9.0, 21.0, 1), [0.0, 0.0, 1.0, 1.0], "in it");
        // (past it: over its far walls' heads alone, from in it as from by it)
        let far = m.past_in_view(&eye, 0.0, 0.0, 1); assert!(far[1] > r[1] + 0.05 && far[3] == 1.0 && (far[0] - r[0]).abs() < 0.05, "{far:?}"); let within = m.past_in_view(&eye, 9.0, 21.0, 1); assert!(within[1] > 0.6, "{within:?}");
        m.court_ring = vec![[8.0, -20.0], [12.0, -20.0], [12.0, -24.0], [8.0, -24.0]]; assert!(m.air_in_view(&eye, 0.0, 0.0, 1).is_empty(), "behind"); assert!(m.sun_in_view(&eye, 0.0, 0.0, 0).is_empty(), "too far for the sun"); assert_eq!(m.sun_in_view(&eye, 9.0, -10.0, 0), [0.0, 0.0, 1.0, 1.0], "by it");
    }
    #[test]
    fn the_court_is_seen_over_its_parapet_only() {
        let m = crate::Mall::new(vec![], vec![], vec![], &[-300., 0., -299., 0., -299., 1.], &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![], vec![]);
        assert!(m.court_seen(-12.0, 15.0, 100.0, 220.0) && m.court_seen(30.0, -45.0, 60.0, 220.0));
        assert!(!m.court_seen(90.0, 15.0, 12.0, 220.0), "a low eye far off sees roofs"); assert!(!m.court_seen(-12.0, 15.0, 230.0, 220.0) && !m.court_seen(0.0, 0.0, 1.7, 220.0));
    }
    #[test]
    fn a_shop_on_the_street_has_a_way_out_of_its_own() {
        let mut m = small(&[1, 0, 0, 0, 0, 1]); assert!(m.outs().is_empty(), "a walkway lies before it"); m.ways.clear(); assert_eq!(m.outs(), [[10.0, 0.0, 0.0, 0.0]]);
    }
    #[test]
    fn what_stays_under_the_roofs_is_told_from_what_stands_over_them() {
        let m = crate::Mall::new(vec![], vec![], vec![], &[-20., -20., 20., -20., 20., 20., -20., 20.], &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![], vec![]);
        // from the court's middle, 1.2 m up: the far wall's head is 7 at 20 m, so at 100 m whatever is lower than about 27 is under it
        let of = |x: f32, top: f32| [x, -5.0, x + 10.0, 5.0, top]; let ask = |ex: f32, b: &[f32]| m.under_roofs(ex, 0.0, 1.2, b);
        assert_eq!(ask(0.0, &[of(100.0, 20.0), of(100.0, 35.0), of(30.0, 6.0), of(30.0, 12.0)].concat()), [1, 0, 1, 0]);
        assert_eq!(ask(0.0, &[-300.0, -300.0, 300.0, 300.0, 5.0]), [0], "it holds the eye");
        // from the walkway beside it, looking across: over the far head, and nothing the other way
        assert_eq!(ask(-30.0, &[of(100.0, 12.0), of(100.0, 40.0), of(-100.0, 90.0)].concat()), [1, 0, 1]);
    }
    #[test]
    fn the_air_is_seen_through_glass_and_not_through_a_wall() {
        let mut m = small(&[1, 0, 0, 0, 0, 1]); m.gates = vec![8.0, 14.0, 12.0, 14.0]; m.outs = m.outs();
        assert!(m.sees_out(5.0, -5.0, 0.0), "out by its own front");
        m.gates = vec![8.0, -34.0, 12.0, -34.0]; m.outs = m.outs();
        assert!(!m.sees_out(5.0, -5.0, 0.0), "its back wall is in the way");
        assert_eq!(m.from_in(5.0, -5.0), 0.0); assert!((m.from_in(10.0, -44.0) - 10.0).abs() < 1e-4);
    }
}
