//! What is heard in the mall, and how: which of its going sounds reach the ear, how loud, from which side and how dull (the browser plays them:
//! src/mall/sound.ts), and what happens once: a step on what the floor is made of, a door that slides, swings and latches.
//! Sound goes the way one would walk: from a shop out of its door, along the walkways and in at another's; a shut glass door keeps most of it in and dulls it.
//! Asked once a frame: the steps and the doors each time, what goes on ten times a second over a list of some hundred places.
use super::{cinema, finish::*, front, off_ring, racks, Mall, P};
use wasm_bindgen::prelude::*;

/// what goes on: the walkways' people, the food court's, the air conditioning, fridges and freezers, a supermarket's tills, a kitchen's fryers, the popcorn machine
pub const HALL: usize = 0; pub const COURT: usize = 1; pub const AIR: usize = 2; pub const COLD: usize = 3; pub const TILLS: usize = 4; pub const FRY: usize = 5; pub const POP: usize = 6; pub const LOOPS: usize = 7;
/// what happens once: a step (on tile, wood, carpet), a pair sliding open and shut, a leaf pushed and falling to
pub const STEP: f32 = 0.0; pub const OPENS: f32 = 1.0; pub const SHUTS: f32 = 2.0; pub const PUSHED: f32 = 3.0; pub const LATCHES: f32 = 4.0;
/// and the lift come, a till's scanner and its drawer, a cash machine paying, the bank's next number, a shutter up and down, and a thing knocked (sort: `KNOCKS` in loose.rs)
pub const LIFT: f32 = 5.0; pub const SCANS: f32 = 6.0; pub const PAID: f32 = 7.0; pub const CASH: f32 = 8.0; pub const BELL: f32 = 9.0; pub const ROLLS_UP: f32 = 10.0; pub const ROLLS_DOWN: f32 = 11.0; pub const KNOCK: f32 = 12.0;
/// what comes now and then with nobody of ours doing it: what, the seconds between two at the fullest hour (least and most), how far it is heard
const NOW_AND_THEN: [(f32, [f32; 2], f32); 4] = [(SCANS, [2.5, 8.0], 12.0), (PAID, [9.0, 26.0], 13.0), (CASH, [20.0, 55.0], 12.0), (BELL, [16.0, 42.0], 24.0)];
/// numbers a going sound (level, side, how whole its highs are) and a thing that happened (what, of which sort, level, side, highs)
const LOOP: usize = 3; pub const EVENT: usize = 5;
/// heard whole within the first (m), gone at the second
const NEAR: [f32; LOOPS] = [6.0, 9.0, 1.0, 1.2, 2.5, 1.6, 1.4]; const FAR: [f32; LOOPS] = [40.0, 55.0, 1.0, 13.0, 34.0, 15.0, 17.0];
/// how far one goes from a foot to the other at `v` m/s: 0.93 m walking (two steps a second), 1.8 m running (three)
fn stride(v: f32) -> f32 { (0.47 + 0.24 * v).clamp(0.5, 2.0) }

#[derive(Default)]
pub struct Hear { places: Vec<(usize, i32, P)>, /** where what comes now and then may come from: which of NOW_AND_THEN, the shop, where */ spots: Vec<(usize, i32, P)>, wait: [f32; NOW_AND_THEN.len()], seed: u32, /** told from outside: what, sort, how loud, where */ told: Vec<(f32, f32, f32, P)>, out: Vec<f32>, due: f32, last: Option<P>, gone: f32, left: bool, was: Vec<u8> }

/// from whole to nothing, falling as sound does near by and running out at `far`
fn fall(d: f32, near: f32, far: f32) -> f32 { if d <= near { return 1.0; } let t = ((far - d) / (far - near)).clamp(0.0, 1.0); near / d * t.sqrt().min(1.0) }

impl Mall {
    /// the shops' fittings are in: where each going sound comes from. `kinds`: each shop's (fitout.ts KINDS)
    fn sounds(&self, kinds: &[u8]) -> Vec<(usize, i32, P)> {
        let mut v = Vec::new();
        for (shop, p) in &self.pays { let what = match kinds.get(*shop) { Some(3) => TILLS, Some(4) => FRY, Some(43) => POP, _ => continue }; v.push((what, *shop as i32, *p)); }
        for r in &self.racks.list { let k = self.racks.designs[r.design].key >> 16; if k == racks::FREEZER || k == racks::FRIDGE { v.push((COLD, r.shop as i32, [r.m[12], -r.m[14], r.m[13] + 0.5])); } }
        v
    }
    fn moments(&self, kinds: &[u8]) -> Vec<(usize, i32, P)> {
        let mut v = Vec::new();
        for (shop, p) in &self.pays { let k = kinds.get(*shop).copied(); match k {
            // (a supermarket's tills go on by themselves: TILLS; the cinema's and the fryers' only take money)
            Some(3) => {} Some(26) => { if !v.iter().any(|q: &(usize, i32, P)| q.0 == 3 && q.1 == *shop as i32) { v.push((3, *shop as i32, *p)); } }
            Some(4) | Some(43) | None => v.push((1, *shop as i32, *p)), _ => { v.push((0, *shop as i32, *p)); v.push((1, *shop as i32, *p)); } } }
        for (i, u) in self.units.iter().enumerate() { if kinds.get(i) != Some(&26) || !super::shops::is_hall(u, 26) { continue; } for l in super::shops::bank::lamps(u).chunks_exact(4).filter(|l| l[3] == 2.0) { v.push((2, i as i32, [l[0], l[1], self.unit_level(i) + 1.1])); } }
        v
    }
    /// how much of a sound a shop's door lets by: 1 where there is none or it stands open
    fn lets(&self, shop: i32) -> f32 {
        let Some(u) = usize::try_from(shop).ok().and_then(|i| self.units.get(i)) else { return 1.0 };
        if u.look.kind == front::HOARD { return 0.1; }
        let mut most: Option<f32> = None;
        for l in self.leaves.iter().filter(|l| l.shop == shop) { let o = if l.slides { l.open / l.w } else { l.open.abs() / 1.2 }.clamp(0.0, 1.0); most = Some(most.map_or(o, |m: f32| m.max(o))); }
        most.map_or(1.0, |o| 0.22 + 0.78 * o)
    }
    fn way_out(&self, shop: i32) -> Option<[f32; 2]> { usize::try_from(shop).ok().filter(|&i| i < self.units.len()).map(|i| { let d = self.door_of(i); [d[0], d[1]] }) }
    /// from a place in a shop (-1: the walkways) to the ear in another: how far the way is, where it comes in from, how much of it gets by
    fn way(&self, ear: P, here: i32, from: P, there: i32) -> (f32, [f32; 2], f32) {
        let gap = |a: [f32; 2], b: [f32; 2]| (a[0] - b[0]).hypot(a[1] - b[1]); let e = [ear[0], ear[1]]; let f = [from[0], from[1]];
        // (another storey is far: up the well and round)
        let up = (ear[2] - from[2]).abs(); let up = if up > 2.5 { 9.0 + up } else { 0.0 };
        if here == there { return (gap(e, f) + up, f, 1.0); }
        match (self.way_out(here), self.way_out(there)) {
            (None, Some(d)) => (gap(e, d) + gap(d, f) + up, d, self.lets(there)),
            (Some(d), None) => (gap(e, d) + gap(d, f) + up, d, self.lets(here)),
            (Some(a), Some(b)) => (gap(e, a) + gap(a, b) + gap(b, f) + up, a, self.lets(here) * self.lets(there)),
            _ => (gap(e, f) + up, f, 1.0),
        }
    }
    /// 0 tile and stone, 1 wood, 2 carpet
    fn underfoot(&self, x: f32, y: f32, z: f32, shop: i32) -> f32 {
        if z > cinema::HALF { return if self.part_at(x, y, z) >= 4 { 2.0 } else { 0.0 }; }
        usize::try_from(shop).ok().map_or(0.0, |i| match self.units[i].floor_f { WOOD => 1.0, CARPET => 2.0, _ => 0.0 })
    }
}
#[wasm_bindgen]
impl Mall {
    /// What the ear at (x, y), standing on `z` and turned `yaw` degrees from north, hears: every tenth of a second LOOPS going sounds first (their count is in
    /// `heard_loops`), then what happened. `people` 0 to 1: how busy the mall is. How many numbers there are at `heard_ptr`
    pub fn hear(&mut self, dt: f32, x: f32, y: f32, z: f32, yaw: f32, people: f32) -> usize {
        let mut h = std::mem::take(&mut self.ears); h.was.resize(self.leaves.len(), 0);
        h.out.clear(); h.due -= dt;
        let (ear, here) = ([x, y, z], self.shop_at(x, y, z)); let a = yaw.to_radians(); let right = [a.cos(), -a.sin()];
        // (a source beside one is on both sides: the side comes in over the first two metres)
        let side = |p: [f32; 2]| { let d = [p[0] - x, p[1] - y]; let l = d[0].hypot(d[1]); (d[0] * right[0] + d[1] * right[1]) / l.max(2.0) };
        if h.due <= 0.0 {
            h.due = 0.1; let mut loops = [[0.0f32; LOOP]; LOOPS];
            for l in loops.iter_mut() { l[2] = 1.0; }
            // the walkways' people: all round one there, from the door in a shop; the cinema's halls hear nothing
            let deep = z > cinema::HALF && self.part_at(x, y, z) >= 4;
            let (d, p, by) = match self.way_out(here) { Some(d) => ((d[0] - x).hypot(d[1] - y), Some(d), self.lets(here)), None => (0.0, None, 1.0) };
            if !deep { loops[HALL] = [people * 0.9 * by * fall(d, NEAR[HALL], FAR[HALL]) * if here < 0 { 1.0 } else { 0.7 }, p.map_or(0.0, side) * 0.7, 0.25 + 0.75 * by * fall(d, 14.0, 60.0)]; }
            // the court's: from its edge, by the same door
            let c = self.court_ring.iter().fold([0.0; 2], |s, q| [s[0] + q[0], s[1] + q[1]]).map(|v| v / self.court_ring.len().max(1) as f32);
            let off = off_ring(&self.court_ring, p.map_or(x, |p| p[0]), p.map_or(y, |p| p[1])) + d;
            if !deep { loops[COURT] = [people * by * fall(off, NEAR[COURT], FAR[COURT]), if off < 0.5 { 0.0 } else { side(p.unwrap_or(c)) * 0.8 }, 0.2 + 0.8 * by * (1.0 - off / FAR[COURT]).max(0.0)]; }
            loops[AIR] = [if deep { 0.5 } else if here >= 0 { 0.8 } else if off_ring(&self.court_ring, x, y) == 0.0 { 0.15 } else { 0.55 }, 0.0, 1.0];
            // what stands somewhere: the nearest is heard from its place, the others add to how loud it is
            let mut sum = [0.0f32; LOOPS];
            for &(k, shop, p) in &h.places {
                if (p[0] - x).abs() > FAR[k] || (p[1] - y).abs() > FAR[k] { continue; }
                let (d, from, by) = self.way(ear, here, p, if (shop as usize) < self.units.len() { shop } else { -1 }); let v = fall(d, NEAR[k], FAR[k]) * by; if v <= 0.0 { continue; }
                sum[k] += v * v; if v > loops[k][0] { loops[k] = [v, side(from), if by < 1.0 { 0.15 + 0.6 * by } else { 1.0 }]; }
            }
            for k in COLD..LOOPS { let busy = if k == COLD { 1.0 } else { people }; loops[k][0] = sum[k].sqrt().min(1.25) * busy; }
            h.out.extend(loops.iter().flatten());
        }
        // a step: each foot as it lands, and none for being set down somewhere else
        if let Some(l) = h.last { let d = (x - l[0]).hypot(y - l[1]); if d > 1.5 { h.gone = 0.0; } else if d > 0.0 { h.gone += d; let v = d / dt.max(1e-4); let uneven = 0.95 + 0.1 * ((h.seed >> 8) & 255) as f32 / 255.0; if h.gone > stride(v) * uneven { h.seed = h.seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223); h.gone = 0.0; h.left = !h.left; h.out.extend([STEP, self.underfoot(x, y, z, here), if v > 3.6 { 1.0 } else { 0.62 }, if h.left { -0.12 } else { 0.12 }, 1.0]); } } else { h.gone = h.gone.min(0.5); } }
        h.last = Some(ear);
        // the doors: a pair is one
        let mut told: [Option<(f32, [f32; 2])>; 4] = [None; 4];
        for (i, l) in self.leaves.iter().enumerate() {
            if l.shop < super::lift::LANDING { continue; }
            let now = if l.open == 0.0 { 0u8 } else if l.ask == 0.0 && l.speed != 0.0 && l.stay <= 0.0 { 2 } else { 1 }; let was = std::mem::replace(&mut h.was[i], now); if was == now { continue; }
            let what = match (l.slides, was, now) { (true, _, 1) => OPENS, (true, _, 2) => SHUTS, (false, 0, 1) => PUSHED, (false, _, 0) => LATCHES, _ => continue };
            let at = [l.o[0], l.o[1]]; if (l.o[2] - z).abs() > 3.0 || told.iter().flatten().any(|t| t.0 == what && (t.1[0] - at[0]).hypot(t.1[1] - at[1]) < 3.0) { continue; }
            let d = (at[0] - x).hypot(at[1] - y); let v = fall(d, 1.6, 26.0); if v < 0.02 { continue; } if let Some(t) = told.iter_mut().find(|t| t.is_none()) { *t = Some((what, at)); }
            // (its own shop hears it, and the walkways; another shop through its own door)
            let by = if here < 0 || here == l.shop { 1.0 } else { self.lets(here) * 0.7 };
            h.out.extend([what, 0.0, v * by, side(at), if by < 1.0 { 0.35 } else { (1.0 - d / 40.0).max(0.3) }]);
        }
        // now and then: a scanner, a drawer, a cash machine, the next number; the fewer people the longer between two, and none with nobody there
        for (k, (what, gap, far)) in NOW_AND_THEN.iter().enumerate() {
            h.wait[k] -= dt * people; if h.wait[k] > 0.0 { continue; }
            let mut r = || { h.seed = h.seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223); (h.seed >> 8) as f32 / 16_777_216.0 }; let (a, b) = (r(), r()); h.wait[k] = gap[0] + (gap[1] - gap[0]) * a; if people <= 0.0 { continue; }
            let close = |p: &P| (p[0] - x).abs() < *far && (p[1] - y).abs() < *far; let n = h.spots.iter().filter(|s| s.0 == k && close(&s.2)).count(); if n == 0 { continue; }
            let &(_, shop, p) = h.spots.iter().filter(|s| s.0 == k && close(&s.2)).nth((b * n as f32) as usize % n).unwrap();
            let (d, from, by) = self.way(ear, here, p, if (shop as usize) < self.units.len() { shop } else { -1 }); let v = fall(d, 1.4, *far) * by; if v > 0.02 { h.out.extend([*what, 0.0, v, side(from), if by < 1.0 { 0.15 + 0.6 * by } else { 1.0 }]); }
        }
        for (what, sort, loud, p) in h.told.drain(..) {
            let there = self.shop_at(p[0], p[1], p[2]); let (d, from, by) = self.way(ear, here, p, if (there as usize) < self.units.len() { there } else { -1 }); let v = loud * fall(d, if what == KNOCK { 1.6 } else { 3.0 }, 34.0) * by;
            if v > 0.01 { h.out.extend([what, sort, v, side(from), if by < 1.0 { 0.15 + 0.6 * by } else { (1.0 - d / 60.0).max(0.4) }]); }
        }
        let n = h.out.len(); self.ears = h; n
    }
    /// once the shops are fitted: where each going sound comes from. `kinds`: each shop's (fitout.ts KINDS), 0 where it has none. How many places
    pub fn sound_places(&mut self, kinds: &[u8]) -> usize { self.ears.places = self.sounds(kinds); self.ears.spots = self.moments(kinds); self.ears.wait = NOW_AND_THEN.map(|n| n.1[0]); self.ears.places.len() }
    /// something happened that the mall does not see by itself (the lift taken, a shutter going, a thing knocked over): heard at the next `hear`. `sort` and `loud` 0 to 1 as `KNOCK` has them
    pub fn heard_happen(&mut self, what: f32, sort: f32, loud: f32, x: f32, y: f32, z: f32) { if self.ears.told.len() < 12 { self.ears.told.push((what, sort, loud, [x, y, z])); } }
    pub fn heard_ptr(&self) -> *const f32 { self.ears.out.as_ptr() }
    /// how many numbers the going sounds take, and one thing that happened
    pub fn heard_sizes(&self) -> Vec<u32> { vec![(LOOPS * LOOP) as u32, EVENT as u32] }
    /// whether the going sounds are in what was heard last
    pub fn heard_loops(&self) -> bool { self.ears.due == 0.1 }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn go(m: &mut Mall, x: f32, y: f32, people: f32) -> Vec<[f32; 3]> { m.ears.due = 0.0; m.hear(0.1, x, y, m.floor(x, y), 0.0, people); assert!(m.heard_loops()); m.ears.out[..LOOPS * LOOP].chunks(3).map(|c| [c[0], c[1], c[2]]).collect() }
    #[test]
    fn a_shut_door_keeps_a_shop_in_and_an_open_one_lets_it_out() {
        let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); let z = m.unit_level(0); m.pays = vec![(0, [5.0, -6.0, z])]; assert_eq!(m.sound_places(&[3]), 1);
        let inside = go(&mut m, 5.0, -4.0, 1.0); let shut = go(&mut m, 5.0, 3.0, 1.0); assert!(!m.leaves.is_empty());
        for l in m.leaves.iter_mut() { l.open = if l.slides { l.w } else { 1.5 }; } let open = go(&mut m, 5.0, 3.0, 1.0);
        assert!(inside[TILLS][0] > open[TILLS][0] && open[TILLS][0] > shut[TILLS][0] * 2.5, "{inside:?} {open:?} {shut:?}"); assert!(shut[TILLS][2] < open[TILLS][2]);
        // (and the walkways' people the other way about)
        let still = go(&mut m, 5.0, -6.0, 0.0); assert_eq!(still[HALL][0], 0.0); assert!(still[AIR][0] > 0.0);
    }
    #[test]
    fn a_sound_is_on_the_side_its_door_is() {
        let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); let z = m.unit_level(0); m.pays = vec![(0, [5.0, -6.0, z])]; assert_eq!(m.sound_places(&[3]), 1);
        // (facing north west of the door: it is behind and to the right)
        let l = go(&mut m, 0.5, 4.0, 1.0); assert!(l[TILLS][1] > 0.2, "{l:?}"); let r = go(&mut m, 12.0, 4.0, 1.0); assert!(r[TILLS][1] < -0.2, "{r:?}");
    }
    #[test]
    fn one_steps_as_one_walks_and_not_when_put_down_elsewhere() {
        // (four seconds each: a walker puts down two feet a second, a runner three, left and right in turn)
        for (v, few, most) in [(1.9f32, 7, 8), (5.5, 11, 13)] {
            let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); let (mut steps, mut feet) = (0, vec![]);
            for i in 0..240 { let x = 1.0 + i as f32 * v / 60.0; m.ears.due = 9.0; let n = m.hear(1.0 / 60.0, x, 4.0, 1.0, 90.0, 1.0); for e in m.ears.out[..n].chunks(EVENT).filter(|e| e[0] == STEP) { steps += 1; feet.push(e[3] > 0.0); } }
            assert!((few..=most).contains(&steps), "{steps} at {v}"); assert!(feet.windows(2).all(|w| w[0] != w[1]));
        }
        let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); m.ears.due = 9.0; m.hear(0.016, 9.0, 4.0, 1.0, 90.0, 1.0);
        m.ears.due = 9.0; assert_eq!(m.hear(0.016, 2.0, 5.0, 1.0, 90.0, 1.0), 0);
    }
    #[test]
    fn a_shop_takes_money_now_and_then_and_never_with_nobody_there() {
        let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); let z = m.unit_level(0); m.pays = vec![(0, [5.0, -6.0, z])]; m.sound_places(&[1]);
        let mut count = |people: f32| { let mut v = [0; 2]; for _ in 0..60 * 60 { m.ears.due = 9.0; let n = m.hear(1.0 / 60.0, 5.0, -5.0, z, 0.0, people); for e in m.ears.out[..n].chunks(EVENT) { v[if e[0] == SCANS { 0 } else { assert_eq!(e[0], PAID); 1 }] += 1; } } v };
        let full = count(1.0); let few = count(0.3); assert!((8..=24).contains(&full[0]) && (2..=7).contains(&full[1]), "{full:?}"); assert!(few[0] < full[0]); assert_eq!(count(0.0), [0, 0]);
    }
    #[test]
    fn a_knock_is_louder_near_by() {
        let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); m.sound_places(&[1]); let z = m.floor(5.0, 4.0); let mut at = |d: f32| { m.ears.due = 9.0; m.heard_happen(KNOCK, 3.0, 1.0, 5.0 + d, 4.0, z); let n = m.hear(0.016, 5.0, 4.0, z, 0.0, 0.0); assert_eq!(n, EVENT); [m.ears.out[1], m.ears.out[2]] };
        let near = at(1.0); let far = at(6.0); assert_eq!(near[0], 3.0); assert!(near[1] > far[1] * 2.0, "{near:?} {far:?}");
    }
    #[test]
    fn a_door_is_heard_once_as_it_goes_and_once_as_it_latches() {
        let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); let z = m.unit_level(0); let at = m.door_of(0); let mut all = vec![];
        if m.leaves.iter().any(|l| l.slides) { return; }
        m.ears.due = 1e9; m.hear(0.016, at[0], at[1] + 2.0, z, 180.0, 1.0); m.use_door(0, at[0], at[1] + 2.0);
        for _ in 0..60 * 20 { m.doors(1.0 / 60.0, &[at[0], at[1] + 3.0, z]); let n = m.hear(1.0 / 60.0, at[0], at[1] + 3.0, z, 180.0, 1.0); all.extend(m.ears.out[..n].chunks(EVENT).map(|e| e[0])); }
        assert_eq!(all, vec![PUSHED, LATCHES]);
    }
}
