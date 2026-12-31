//! What the glass, the metal and the polished floor show: the mall seen from a few dozen places along its walkways, one before each front (tools/mall/shine.mjs
//! takes the pictures, src/mall/shine.ts reads them). Here: where they stand, and for each metre of the plan the two that serve it.
use super::{off_ring, Mall};
use wasm_bindgen::prelude::*;

pub const ACROSS: usize = 216; pub const DOWN: usize = 234; pub const X0: f32 = -120.0; pub const Y0: f32 = -107.0;
#[wasm_bindgen]
impl Mall {
    /// the kind each unit is fitted as (255: none), before the places are asked for: a shop with a mirror gets one of its own
    pub fn mirrors(&mut self, kinds: &[u8]) { self.mirrored = (0..self.units.len().min(kinds.len())).filter(|&i| !self.units[i].up && super::shops::mirrors(kinds[i])).collect(); }
    /// east, north, up of each place: the walkways', the shops with mirrors', then the upper floor's
    pub fn shine_places(&self) -> Vec<f32> {
        let mut v: Vec<f32> = Vec::new();
        let mut add = |x: f32, y: f32| { if self.unit_at(x, y) < 0 && v.chunks_exact(3).all(|p| (p[0] - x).hypot(p[1] - y) > 5.0) { v.extend([x, y, self.floor(x, y) + 1.7]); } };
        for u in self.units.iter().filter(|u| !u.up) { for i in (0..u.ring.len()).filter(|&i| u.kinds[i] == 2) { let (a, _, d, o, l) = u.edge(i); let n = (l / 13.0).ceil().max(1.0) as usize; if l < 1.9 { continue; } for k in 0..n { let t = l * (k as f32 + 0.5) / n as f32; add(a[0] + d[0] * t + o[0] * 2.3, a[1] + d[1] * t + o[1] * 2.3); } } }
        v.truncate(3 * 108);
        // (inside the door, where the way in is kept clear)
        for &i in &self.mirrored { let u = &self.units[i]; let (a, _, d, o, _) = u.edge(u.door.max(0) as usize); let (s, e) = u.doorway(); let t = (s + e) * 0.5; let q = [2.6f32, 2.0, 1.4, 0.8].iter().map(|n| [a[0] + d[0] * t - o[0] * n, a[1] + d[1] * t - o[1] * n]).find(|q| [[0.5f32, 0.0], [-0.5, 0.0], [0.0, 0.5], [0.0, -0.5]].iter().all(|w| off_ring(&u.ring, q[0] + w[0], q[1] + w[1]) == 0.0)).unwrap_or([a[0] + d[0] * t - o[0] * 0.6, a[1] + d[1] * t - o[1] * 0.6]); v.extend([q[0], q[1], u.z + 1.6]); }
        if self.units.iter().any(|u| u.up) { v.extend(super::cinema::shine().iter().flatten()); } v
    }
    /// four bytes a metre: the ground floor's two places (255: none), and the upper floor's two
    pub fn shine_map(&self) -> Vec<u8> {
        let p = self.shine_places(); let ups = if self.units.iter().any(|u| u.up) { super::cinema::shine().len() } else { 0 }; let rooms = p.len() / 3 - ups; let down = rooms - self.mirrored.len(); let mut m = vec![255u8; ACROSS * DOWN * 4];
        // (a box round each shop first: every metre asked every shop's walls, 180 ms)
        let boxes: Vec<[f32; 4]> = self.units.iter().map(|u| u.ring.iter().fold([f32::MAX, f32::MAX, f32::MIN, f32::MIN], |b, p| [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])])).collect();
        let by = |i: usize, x: f32, y: f32| { let b = &boxes[i]; x > b[0] - 0.01 && y > b[1] - 0.01 && x < b[2] + 0.01 && y < b[3] + 0.01 };
        for j in 0..DOWN { for i in 0..ACROSS {
            let (x, y) = (X0 + i as f32 + 0.5, Y0 + j as f32 + 0.5);
            // (upstairs' own two are the next pair)
            if ups > 0 { let (t, v) = super::cinema::tv(x, y); if matches!(super::cinema::upstairs(t, v), Some((_, 1 | 2))) { let mut best = [(f32::MAX, 255u8); 2]; for (k, q) in p.chunks_exact(3).enumerate().skip(rooms) { let r = (q[0] - x).hypot(q[1] - y); if r < best[0].0 { best = [(r, k as u8), best[0]]; } else if r < best[1].0 { best[1] = (r, k as u8); } } if best[0].0 < 13.0 { let o = (j * ACROSS + i) * 4; m[o + 2] = best[0].1; m[o + 3] = if best[1].0 < 16.0 { best[1].1 } else { best[0].1 }; } } }
            // (a shop with a mirror: its own, and 254 to say that only what is as clear as a mirror looks in it)
            if let Some(k) = self.mirrored.iter().position(|&i| { let u = &self.units[i]; by(i, x, y) && off_ring(&u.ring, x, y) == 0.0 && (0..u.ring.len()).filter(|&e| u.kinds[e] == 2).all(|e| { let (a, _, d, o, l) = u.edge(e); let (p, q) = ((x - a[0]) * d[0] + (y - a[1]) * d[1], (x - a[0]) * o[0] + (y - a[1]) * o[1]); p < -0.5 || p > l + 0.5 || q < -0.75 }) }) { let o = (j * ACROSS + i) * 4; m[o] = (down + k) as u8; m[o + 1] = 254; continue; }
            // (a shop's inside takes none of them, but for the metre at its edge)
            if self.units.iter().enumerate().any(|(n, u)| !u.up && by(n, x, y) && off_ring(&u.ring, x, y) == 0.0 && (0..4).all(|k| off_ring(&u.ring, x + [-0.5, 0.5, 0.5, -0.5][k], y + [-0.5, -0.5, 0.5, 0.5][k]) == 0.0)) { continue; }
            let mut best = [(f32::MAX, 255u8); 2];
            for (k, q) in p.chunks_exact(3).enumerate().take(down) { let r = (q[0] - x).hypot(q[1] - y); if r < best[0].0 { best = [(r, k as u8), best[0]]; } else if r < best[1].0 { best[1] = (r, k as u8); } }
            if best[0].0 < 14.0 { let o = (j * ACROSS + i) * 4; m[o] = best[0].1; m[o + 1] = if best[1].0 < 18.0 { best[1].1 } else { best[0].1 }; }
        } }
        m
    }
}
