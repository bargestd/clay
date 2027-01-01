//! A station's parts as boxes, for the editor: what a click is on, and the outline round what is being moved (src/editor/modules/fuel.tsx).
use crate::shop::{CEILING, FLOOR};
use crate::station::*;

/// which part a box is; the editor's `PARTS` has them in this order
#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Part { /** the canopy (`k` 0) and its islands with their pumps (1 on) */ Station = 0, Totem = 1, /** the small signs, `k` which */ Sign = 2, Shop = 3, /** the outline of its ground, by `ground` */ Ground = 4 }
/// its middle, the bearing of its width, its width and depth, its foot and head over the ground there
#[derive(Clone, Copy, Debug)]
pub struct Bx { pub part: Part, pub k: u32, pub x: f64, pub y: f64, pub h: f64, pub w: f64, pub d: f64, pub lo: f64, pub hi: f64 }

/// how high a station's road sign is: as its row says, else by its number
pub fn totem_high(s: &Station, high: f64) -> f64 { if high > 0.0 { high } else { 6.4 + 0.5 * (rand01(s.seed, 3) * 3.0).floor() } }

pub fn boxes(s: &Station) -> Vec<Bx> {
    let mut out = Vec::with_capacity(8);
    if s.l > 0.0 { out.push(Bx { part: Part::Station, k: 0, x: s.x, y: s.y, h: s.h, w: s.l, d: s.d, lo: s.up, hi: s.up + if s.form == Form::Arch { 2.2 } else { 1.2 } }); }
    for (k, i) in s.islands().iter().enumerate() { out.push(Bx { part: Part::Station, k: k as u32 + 1, x: i.f.o[0], y: i.f.o[1], h: i.f.bearing(), w: i.len, d: ISLAND_W, lo: 0.0, hi: PUMP[2] + ISLAND_H }); }
    if let Some(t) = s.totem { out.push(Bx { part: Part::Totem, k: 0, x: t[0], y: t[1], h: t[2] - 90.0, w: 2.2, d: 0.64, lo: 0.0, hi: totem_high(s, t[3]) + 0.14 }); }
    for (k, g) in s.signs.iter().enumerate() { out.push(Bx { part: Part::Sign, k: k as u32, x: g[0], y: g[1], h: g[2] - 90.0, w: 1.24, d: 0.4, lo: 0.0, hi: 1.55 }); }
    if let Some(k) = s.shop { out.push(Bx { part: Part::Shop, k: 0, x: k.x, y: k.y, h: k.h - 90.0, w: k.w, d: k.d, lo: 0.0, hi: if k.kind == Kind::Kiosk { 2.7 } else { FLOOR + CEILING + 0.75 } }); }
    out
}

impl Bx {
    /// how far along a ray (from `o`, its way `dir`; x east, y north, z up) it goes into the box standing on ground `g`; none past it
    pub fn hit(&self, o: [f64; 3], dir: [f64; 3], g: f64) -> Option<f64> {
        let (sn, cs) = self.h.to_radians().sin_cos();
        let turn = |x: f64, y: f64| [x * sn + y * cs, x * cs - y * sn];
        let (a, b) = (turn(o[0] - self.x, o[1] - self.y), turn(dir[0], dir[1]));
        let (p, q) = ([a[0], a[1], o[2] - g], [b[0], b[1], dir[2]]);
        let (lo, hi) = ([-self.w / 2.0, -self.d / 2.0, self.lo - 0.3], [self.w / 2.0, self.d / 2.0, self.hi]);
        let (mut t0, mut t1) = (0.0f64, f64::INFINITY);
        for i in 0..3 {
            if q[i].abs() < 1e-9 { if p[i] < lo[i] || p[i] > hi[i] { return None; } continue; }
            let (m, n) = ((lo[i] - p[i]) / q[i], (hi[i] - p[i]) / q[i]);
            t0 = t0.max(m.min(n)); t1 = t1.min(m.max(n));
            if t0 > t1 { return None; }
        }
        Some(t0)
    }
    /// how far its middle is from a ray seen from above, less what it reaches; none when it lies behind
    pub fn beside(&self, o: [f64; 2], dir: [f64; 2]) -> Option<f64> {
        let (x, y, n) = (self.x - o[0], self.y - o[1], dir[0].hypot(dir[1]).max(1e-6)); let r = self.w.hypot(self.d) / 2.0;
        if x * dir[0] / n + y * dir[1] / n < -r { return None; }
        Some((x * dir[1] - y * dir[0]).abs() / n - r)
    }
}
/// whether a place is within an outline (x, y one after another)
pub fn within(ring: &[f64], x: f64, y: f64) -> bool {
    let (p, _) = ring.as_chunks::<2>(); let mut on = false; let mut j = p.len().wrapping_sub(1);
    for i in 0..p.len() { let (a, b) = (p[i], p[j]); if (a[1] > y) != (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] { on = !on; } j = i; }
    on
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_ray_finds_what_it_points_at() {
        let s = &read(&crate::tests::row(0.0, 0.0))[0];
        let all = boxes(s);
        assert!(all.iter().any(|b| b.part == Part::Shop) && all.iter().any(|b| b.part == Part::Totem) && all.iter().any(|b| b.part == Part::Sign));
        for b in &all {
            // straight down on to its middle, and level at it from 50 m off on all four sides
            assert!((b.hit([b.x, b.y, 53.0], [0.0, 0.0, -1.0], 3.0).unwrap() - (50.0 - b.hi)).abs() < 1e-9);
            for (dx, dy) in [(1.0, 0.0), (0.0, 1.0), (-1.0, 0.0), (0.0, -1.0)] {
                let t = b.hit([b.x - 50.0 * dx, b.y - 50.0 * dy, 3.0 + (b.lo + b.hi) / 2.0], [dx, dy, 0.0], 3.0).unwrap(); assert!(t < 50.0 && t > 50.0 - b.w.hypot(b.d));
                assert!(b.beside([b.x - 50.0 * dx, b.y - 50.0 * dy], [dx, dy]).unwrap() < 0.0 && b.beside([b.x + 50.0 * dx, b.y + 50.0 * dy], [dx, dy]).is_none());
            }
            assert!(b.hit([b.x, b.y, 53.0], [0.0, 0.0, 1.0], 3.0).is_none());
        }
        let ring = [0.0, 0.0, 10.0, 0.0, 10.0, 10.0, 5.0, 5.0, 0.0, 10.0]; assert!(within(&ring, 5.0, 3.0) && !within(&ring, 5.0, 8.0) && !within(&ring, -1.0, 3.0));
    }
}
