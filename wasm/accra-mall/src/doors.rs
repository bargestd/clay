//! The doors as they move: glass leaves on springs in the floor, pushed by whoever walks into them or opened by hand (they swing away from who opens them, and the
//! spring brings them back), and pairs that slide apart for whoever comes near. All of it here, once a frame, only the leaves that are moving.
use super::{Mall, Mesh, P};
use wasm_bindgen::prelude::*;

pub struct Leaf { pub shop: i32, pub slides: bool, pub o: P, pub d: [f32; 2], pub out: [f32; 2], pub w: f32, pub metal: Mesh, pub glass: Mesh, pub kept: bool,
    /// how far it is open: radians (past 0: outwards), or metres slid; how fast; how far it is asked; how long it stays so
    pub open: f32, pub speed: f32, pub ask: f32, pub stay: f32 }
/// a leaf wide open, how close one must come for a sliding pair to see them, how long it waits after
const WIDE: f32 = 1.62; const SEES: f32 = 2.3; const WAITS: f32 = 1.4;
impl Leaf {
    pub fn swing(shop: i32, o: P, d: [f32; 2], out: [f32; 2], w: f32, m: (Mesh, Mesh), kept: bool) -> Leaf { let a = if kept { -WIDE } else { 0.0 }; Leaf { shop, slides: false, o, d, out, w, metal: m.0, glass: m.1, kept, open: a, speed: 0.0, ask: a, stay: 0.0 } }
    pub fn slide(shop: i32, o: P, d: [f32; 2], out: [f32; 2], w: f32, m: (Mesh, Mesh)) -> Leaf { Leaf { slides: true, ..Leaf::swing(shop, o, d, out, w, m, false) } }
    /// the way it lies now
    fn way(&self) -> [f32; 2] { if self.slides { return self.d; } let (s, c) = self.open.sin_cos(); [self.d[0] * c + self.out[0] * s, self.d[1] * c + self.out[1] * s] }
    fn from(&self) -> [f32; 2] { let k = if self.slides { self.open } else { 0.0 }; [self.o[0] + self.d[0] * k, self.o[1] + self.d[1] * k] }
    /// the line it bars
    pub fn line(&self) -> [f32; 4] { let (a, d) = (self.from(), self.way()); [a[0], a[1], a[0] + d[0] * self.w, a[1] + d[1] * self.w] }
    /// its place for three (its own x along it, z up): the leaf is made with its outside at y times `o` where d x o is that side
    pub fn place(&self) -> [f32; 16] {
        let (a, d) = (self.from(), self.way());
        // (map x along d, y a quarter turn left of it; three's x, z, -y)
        [d[0], 0.0, -d[1], 0.0, 0.0, 1.0, 0.0, 0.0, d[1], 0.0, d[0], 0.0, a[0], self.o[2], -a[1], 1.0]
    }
}

#[wasm_bindgen]
impl Mall {
    /// the outside models that are no shop's goods (lift cabins, the doors' eyes, seats in the walkways): the places of one kind
    pub fn fixed_at(&self, k: usize) -> Vec<f32> { self.fixed.iter().filter(|f| f.0 == k).flat_map(|f| f.1).collect() }
    /// how wide a leaf is
    pub fn leaf_wide(&self, i: usize) -> f32 { self.leaves[i].w }
    pub fn leaves(&self) -> usize { self.leaves.len() }
    pub fn leaf_shop(&self, i: usize) -> i32 { self.leaves[i].shop }
    pub fn leaf_place(&self, i: usize) -> Vec<f32> { self.leaves[i].place().to_vec() }
    /// a leaf's metal or its glass, made where it hinges
    pub fn leaf_piece(&mut self, i: usize, glass: bool) -> super::fit::Piece { let l = &mut self.leaves[i]; super::fit::Piece::of(std::mem::take(if glass { &mut l.glass } else { &mut l.metal })) }
    /// a front (a shop's, then the mall's ways out): 0 near by, 1 far off, 2 what its letters throw on the wall
    pub fn front_piece(&mut self, i: usize, what: u8) -> super::fit::Piece { let f = &mut self.fronts[i]; super::fit::Piece::of(std::mem::take(match what { 0 => &mut f.near, 1 => &mut f.far, _ => &mut f.glow })) }
    /// which fronts are within `r` of a place
    pub fn fronts_near(&self, x: f32, y: f32, r: f32) -> Vec<u8> {
        let near = |a: [f32; 2], b: [f32; 2]| { let d = [b[0] - a[0], b[1] - a[1]]; let t = (((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1])).clamp(0.0, 1.0); ((a[0] + d[0] * t - x).hypot(a[1] + d[1] * t - y) < r) as u8 };
        self.units.iter().map(|u| (0..u.ring.len()).filter(|&i| u.kinds[i] == 2).map(|i| near(u.ring[i], u.ring[(i + 1) % u.ring.len()])).max().unwrap_or(0)).chain(self.gates.chunks_exact(4).map(|g| near([g[0], g[1]], [g[2], g[3]]))).collect()
    }
    /// how far each leaf's hinge is within `r` of a place: 1 near, 0 not
    pub fn leaves_near(&self, x: f32, y: f32, r: f32) -> Vec<u8> { self.leaves.iter().map(|l| ((l.o[0] - x).hypot(l.o[1] - y) < r) as u8).collect() }
    /// the doors a step on, given who is about (east, north, their level, ...): each leaf that moved, its number then its place (17 numbers)
    pub fn doors(&mut self, dt: f32, who: &[f32]) -> Vec<f32> {
        let mut moved = Vec::new(); let dt = dt.min(0.05); let lift: Vec<f32> = self.leaves.iter().map(|l| if l.shop < super::lift::LANDING { l.o[2] } else { 0.0 }).collect(); self.lift_step(dt, who);
        for i in 0..self.leaves.len() {
            // (a sliding pair opens as one: the first of it looks for both)
            let l = &self.leaves[i]; let was = l.open; let rides = l.shop < super::lift::LANDING && l.o[2] != lift[i]; if l.shop == super::lift::CAR { if rides { moved.push(i as f32); moved.extend(l.place()); } continue; } let mut near = false; let mut push: Option<f32> = None;
            for p in who.chunks_exact(3) {
                let r = [p[0] - l.o[0], p[1] - l.o[1]]; if (p[2] - l.o[2]).abs() > 1.5 || r[0].abs() > 4.0 || r[1].abs() > 4.0 { continue; }
                let (x, y) = (r[0] * l.d[0] + r[1] * l.d[1], r[0] * l.out[0] + r[1] * l.out[1]);
                if l.shop <= super::lift::LANDING { break; }
                if l.slides { if x.abs() < l.w + 0.5 && y.abs() < SEES { near = true; } continue; }
                // someone against a leaf turns it before them, to the side they are not on
                let far = x.hypot(y); let half = 0.34f32;
                if far < l.w + half && far > 0.12 { let at = y.atan2(x); let clear = (half / far.max(half)).min(1.0).asin(); let gap = l.open - at; if gap.abs() < clear { let side = if gap.abs() < 1e-3 { if y > 0.0 { -1.0 } else { 1.0 } } else { gap.signum() }; push = Some(at + side * clear); } }
            }
            let l = &mut self.leaves[i];
            if l.slides {
                if l.shop <= super::lift::LANDING { /* (the lift says) */ } else if near { l.ask = l.w - 0.05; l.stay = WAITS; } else { l.stay -= dt; if l.stay <= 0.0 && !l.kept { l.ask = 0.0; } }
                // (a motor: up to its speed, and easing into the stop)
                let gap = l.ask - l.open; let top: f32 = if gap > 0.0 { 0.85 } else { 0.42 }; let want = gap.signum() * top.min((gap.abs() * 2.6).max(0.03)); l.speed += (want - l.speed).clamp(-2.6 * dt, 2.6 * dt);
                if gap.abs() < 0.002 { l.open = l.ask; l.speed = 0.0; } else { let next = l.open + l.speed * dt; l.open = if (l.ask - next) * gap < 0.0 { l.ask } else { next }; }
            } else {
                if let Some(a) = push { let a = a.clamp(-WIDE, WIDE); l.speed = ((a - l.open) / dt.max(1e-3)).clamp(-2.2, 2.2); l.open = a; if l.stay < 0.6 { l.stay = 0.6; if !l.kept { l.ask = a; } } }
                else {
                    if l.stay > 0.0 { l.stay -= dt; } else if !l.kept { l.ask = 0.0; }
                    // (a hand's push is quick, the spring's return slow, slower still over the last of it, as a floor spring's latch is)
                    let gap = l.ask - l.open; if gap != 0.0 { let back = l.ask == 0.0; let top: f32 = if !back { 2.4 } else if l.open.abs() < 0.26 { 0.32 } else { 0.95 }; let want = gap.signum() * top.min((gap.abs() * 5.0).max(0.05)); l.speed += (want - l.speed).clamp(-9.0 * dt, 9.0 * dt); let next = l.open + l.speed * dt; l.open = if gap.abs() < 0.003 || (l.ask - next) * gap < 0.0 { l.speed = 0.0; l.ask } else { next }; }
                }
            }
            if l.open != was || rides { moved.push(i as f32); moved.extend(l.place()); }
        }
        moved
    }
    /// the door a hand could reach from a place facing a way (east, north): the shop's number (-1 none, -2 the mall's own), and whether it is open
    pub fn door_near(&self, x: f32, y: f32, z: f32, fx: f32, fy: f32) -> Vec<i32> {
        let mut best = (1.9f32, None);
        for (i, l) in self.leaves.iter().enumerate() { if l.slides || l.shop == super::lift::CAR || (l.o[2] - z).abs() > 1.5 { continue; } let s = l.line(); let c = [(s[0] + s[2]) * 0.5 - x, (s[1] + s[3]) * 0.5 - y]; let r = c[0].hypot(c[1]); if r < best.0 && c[0] * fx + c[1] * fy > r * 0.35 { best = (r, Some(i)); } }
        best.1.map_or(vec![-1, 0], |i| vec![i as i32, (self.leaves[i].open.abs() > 0.3) as i32])
    }
    /// a door opened or shut by hand: both its leaves, away from who does it, and left as they are put a good while
    pub fn use_door(&mut self, i: usize, x: f32, y: f32) {
        let (shop, o) = (self.leaves[i].shop, self.leaves[i].o); let open = self.leaves[i].open.abs() > 0.3; let l = &self.leaves[i]; let side = if (x - l.o[0]) * l.out[0] + (y - l.o[1]) * l.out[1] > 0.0 { -1.0 } else { 1.0 };
        for l in self.leaves.iter_mut().filter(|l| l.shop == shop && !l.slides && (l.o[0] - o[0]).hypot(l.o[1] - o[1]) < 2.6) { l.kept = false; if open { l.ask = 0.0; l.stay = 0.0; } else { l.ask = side * WIDE; l.stay = 8.0; } }
    }
}

#[cfg(test)]
mod tests {
    use super::super::tests::small;
    #[test]
    fn a_sliding_pair_opens_for_who_comes_and_shuts_behind_them() {
        let mut m = small(&[1, 0, 2, 0, 0, 1]); assert_eq!(m.leaves(), 2);
        assert!(m.step(5.0, 3.0, 0.0, 0.0, -6.0, 0.3)[1] > 0.1, "shut, it stops a walker");
        for _ in 0..90 { m.doors(1.0 / 60.0, &[5.0, 1.0, 0.0]); }
        assert!(m.step(5.0, 1.0, 0.0, 0.0, -4.0, 0.3)[1] < -2.0, "open, it does not");
        for _ in 0..400 { m.doors(1.0 / 60.0, &[5.0, 9.0, 0.0]); }
        assert_eq!(m.leaves[0].open, 0.0); assert!(m.doors(0.016, &[5.0, 9.0, 0.0]).is_empty(), "at rest nothing is sent");
    }
    #[test]
    fn a_leaf_swings_away_from_who_pushes_it_and_comes_back() {
        let mut m = small(&[1, 0, 0, 0, 0, 1]); let mut y = 1.0f32;
        for _ in 0..90 { y -= 0.03; m.doors(1.0 / 60.0, &[5.4, y, 0.0]); }
        assert!(m.leaves[1].open < -0.3 || m.leaves[0].open < -0.3, "{} {}", m.leaves[0].open, m.leaves[1].open);
        for _ in 0..600 { m.doors(1.0 / 60.0, &[5.0, -8.0, 0.0]); }
        assert!(m.leaves.iter().all(|l| l.open == 0.0));
        let d = m.door_near(5.0, 1.0, 0.0, 0.0, -1.0); assert!(d[0] >= 0); m.use_door(d[0] as usize, 5.0, 1.0);
        for _ in 0..120 { m.doors(1.0 / 60.0, &[5.0, 3.0, 0.0]); }
        assert!(m.leaves.iter().all(|l| l.open < -1.5), "both stand open, inwards");
    }
}
