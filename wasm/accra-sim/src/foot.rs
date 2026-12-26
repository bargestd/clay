//! The ground right under those who go along a road. A road's heights are kept at its two edges and its middle every four metres
//! (graph.rs `prof`), an edge over 12 % off the middle taken for a wall's or a bank's (CROSS_MAX) and left out: on a street over a
//! hillside, whose surface is drawn as steep as the ground is, whoever walked it was up to their thighs in it on one side and over it on
//! the other (Ussher Town, 25 Dec 2026: 1.2 m in it, 1.4 m over it). A flat road has nobody off it by more than a centimetre or two.
//!
//! So the worker is asked for the ground as drawn where each of them stands and an arm's length east and north of it (`foot_begin`,
//! `foot_commit`: three heights, a plane), those near the eye every step, the rest every fourth, and between two answers they walk that
//! plane. The road's own heights serve until the first answer, on a deck, and at a wall: ground steeper than anyone walks (STEEP) and
//! more than a big step (STRIDE) from where they were, or a storey off the road (OFF), is not theirs, and they go on as far over the road
//! as they last were. Whoever stands at a stop or a stall,
//! up to a metre and a half from the point its height is of, is put on theirs once; who wanders over open ground from one point of it
//! to the next is kept on it as they go.
use crate::graph::F_DECK;
use crate::ped::{K_AREA, K_STAND, K_STRAY, K_WALK, S_STAND};
use crate::Sim;

/// from the eye (m): asked for every step within it, every fourth beyond
const NEAR: f32 = 60.0;
/// how far apart the heights are (m)
const ARM: f32 = 0.5;
/// a rise a metre that may be a wall's, not a slope's; how far up or down that is a bank all the same; and how far off the road's height is another storey's ground (m)
const STEEP: f32 = 1.2;
const STRIDE: f32 = 0.6;
const OFF: f32 = 2.5;
/// an answer serves for so many steps and so far from where it was measured (m)
const STEPS: u32 = 16;
const FAR: f32 = 1.2;

pub struct Feet {
    /// each one's last good answer: the step it came for, where, the height there and its rise a metre east and north
    at: Vec<u32>,
    ax: Vec<f32>,
    ay: Vec<f32>,
    gz: Vec<f32>,
    gx: Vec<f32>,
    gy: Vec<f32>,
    /// how far that was over the road's own height, the road's height at the last step, and the ground they walked on then
    lift: Vec<f32>,
    road: Vec<f32>,
    was: Vec<f32>,
    /// how far over them their dog's ground is, at the last snapshot
    dog: Vec<f32>,
    /// what is asked for: whose, and three points each
    who: Vec<u32>,
    pub(crate) x: Vec<f32>,
    pub(crate) y: Vec<f32>,
    pub(crate) z: Vec<f32>,
    pub(crate) high: Vec<u8>,
}

impl Feet {
    pub fn new(cap: usize) -> Feet {
        let v = |x: f32| vec![x; cap];
        Feet { at: vec![0; cap], ax: v(f32::MAX), ay: v(f32::MAX), gz: v(0.0), gx: v(0.0), gy: v(0.0), lift: v(0.0), road: v(f32::NAN), was: v(f32::NAN), dog: v(0.0),
            who: Vec::with_capacity(cap), x: vec![0.0; cap * 3], y: vec![0.0; cap * 3], z: vec![0.0; cap * 3], high: vec![0; cap * 3] }
    }

    /// somebody new in slot `i`
    pub fn anew(&mut self, i: usize) {
        self.ax[i] = f32::MAX;
        self.lift[i] = 0.0;
        self.road[i] = f32::NAN;
        self.was[i] = f32::NAN;
        self.dog[i] = 0.0;
    }

    /// whether the last answer still serves at (x, y)
    #[inline]
    fn serves(&self, i: usize, x: f32, y: f32, step: u32) -> bool {
        step.wrapping_sub(self.at[i]) <= STEPS && (x - self.ax[i]).abs().max((y - self.ay[i]).abs()) < FAR
    }

    /// The ground under (x, y), whose road has the height `road` there, and how much of that is new since the last step and simply
    /// walked (all of it that `moved` metres could climb or go down)
    #[inline]
    pub fn under(&mut self, i: usize, x: f32, y: f32, road: f32, moved: f32, step: u32) -> (f32, f32) {
        self.road[i] = road;
        let z = if self.serves(i, x, y, step) { self.gz[i] + self.gx[i] * (x - self.ax[i]) + self.gy[i] * (y - self.ay[i]) } else { road + self.lift[i] };
        let most = STEEP * moved;
        let went = if self.was[i].is_nan() { 0.0 } else { (z - self.was[i]).clamp(-most, most) };
        self.was[i] = z;
        (z, went)
    }

    /// the ground's rise a metre east and north under somebody, where it is known
    #[inline]
    pub fn rise(&self, i: usize, x: f32, y: f32, step: u32) -> Option<(f32, f32)> {
        self.serves(i, x, y, step).then(|| (self.gx[i], self.gy[i]))
    }

    /// how far over somebody at (x, y) the ground is (dx, dy) from them, where their dog walks: at the last snapshot, and now
    pub fn beside(&mut self, i: usize, x: f32, y: f32, dx: f32, dy: f32, step: u32) -> (f32, f32) {
        let was = self.dog[i];
        let is = self.rise(i, x, y, step).map_or(0.0, |(gx, gy)| gx * dx + gy * dy);
        self.dog[i] = was + ((is - was) * 0.35).clamp(-0.06, 0.06);
        (was, self.dog[i])
    }

    /// somebody new in slot `i` who stands by a point of height `z`
    pub fn stands(&mut self, i: usize, z: f32) {
        self.anew(i);
        self.road[i] = z;
    }

    /// the ground is `z` high at (x, y) and an arm's length east and north of it: whether it is theirs to stand on
    fn answer(&mut self, i: usize, x: f32, y: f32, z: [f32; 3], stands: bool, step: u32) -> bool {
        let (gx, gy, lift) = ((z[1] - z[0]) / ARM, (z[2] - z[0]) / ARM, z[0] - self.road[i]);
        let steep = (gx * gx + gy * gy).sqrt() / STEEP;
        // (one who stands there goes over no edge; what is not a number does not pass either)
        if !((stands || steep <= 1.0 || (z[0] - self.was[i]).abs() <= STRIDE) && lift.abs() <= OFF) {
            return false;
        }
        let less = 1.0 / steep.max(1.0);
        self.at[i] = step;
        (self.ax[i], self.ay[i]) = (x, y);
        (self.gz[i], self.gx[i], self.gy[i], self.lift[i]) = (z[0], gx * less, gy * less, lift);
        true
    }

    /// the ground has changed: nobody's answer serves
    pub fn again(&mut self) { self.ax.fill(f32::MAX) }
}

impl Sim {
    /// whose ground is wanted: how many points (`foot_x`, `foot_y`: east, north; `foot_high`: as it was beside a cutting)
    pub(crate) fn feet_wanted(&mut self) -> usize {
        let (cam, step, f) = (self.cam, self.step_no, &mut self.ft);
        f.who.clear();
        for i in 0..self.p.hi {
            let p = &self.p;
            // (who has no height yet: neither has their road)
            if !p.alive[i] || (f.road[i].is_nan() && p.kind[i] != K_AREA) {
                continue;
            }
            let (x, y) = (p.x[i], p.y[i]);
            let flags = match p.kind[i] {
                K_WALK | K_STRAY if p.state[i] != S_STAND => self.g.eflags[p.e[i] as usize],
                // (once, and again when the ground has changed)
                K_STAND if f.ax[i] == f32::MAX => 0,
                K_AREA if (x - f.ax[i]).abs().max((y - f.ay[i]).abs()) > 0.03 => 0,
                _ => continue,
            };
            if flags & F_DECK != 0 || (step.wrapping_add(i as u32) & 3 != 0 && (x - cam.x).powi(2) + (y - cam.y).powi(2) > NEAR * NEAR) {
                continue;
            }
            let n = f.who.len() * 3;
            for (c, (ox, oy)) in [(0.0, 0.0), (ARM, 0.0), (0.0, ARM)].into_iter().enumerate() {
                f.x[n + c] = x + ox;
                f.y[n + c] = y + oy;
                f.high[n + c] = (flags & crate::graph::F_HIGH != 0) as u8;
            }
            f.who.push(i as u32);
        }
        f.who.len() * 3
    }

    /// the heights are written (`foot_z`)
    pub(crate) fn feet_given(&mut self) {
        let (step, f) = (self.step_no, &mut self.ft);
        for n in 0..f.who.len() {
            let (i, z) = (f.who[n] as usize, [f.z[n * 3], f.z[n * 3 + 1], f.z[n * 3 + 2]]);
            if self.p.kind[i] == K_AREA {
                // (over the ground as their points are; the first time at once, then no faster than a step's rise)
                let off = z[0] + 0.02 - self.p.z[i];
                if off.abs() <= OFF {
                    self.p.z[i] += if f.ax[i] == f32::MAX { off } else { off.clamp(-0.08, 0.08) };
                    (f.ax[i], f.ay[i]) = (f.x[n * 3], f.y[n * 3]);
                }
                continue;
            }
            let (stands, was) = (self.p.kind[i] == K_STAND, f.lift[i]);
            if f.answer(i, f.x[n * 3], f.y[n * 3], z, stands, step) && stands {
                self.p.z[i] += f.lift[i] - was;
            }
        }
        f.who.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a hillside street of one height along its middle, as the road has it: 20 % across, 5 % along
    fn hill(x: f32, y: f32) -> f32 { 10.0 + 0.2 * x + 0.05 * y }
    fn asked(f: &mut Feet, x: f32, y: f32, step: u32, g: fn(f32, f32) -> f32) -> bool {
        f.answer(0, x, y, [g(x, y), g(x + ARM, y), g(x, y + ARM)], false, step)
    }

    #[test]
    fn across_a_hillside_on_the_ground_all_the_way() {
        let mut f = Feet::new(1);
        // (before the first answer: the road's height)
        assert_eq!(f.under(0, -4.0, 0.0, 10.0, 0.0, 0), (10.0, 0.0));
        let mut z = 10.0;
        for step in 1..200u32 {
            let (x, y) = (-4.0 + step as f32 * 0.045, step as f32 * 0.01);
            if step % 4 == 1 {
                assert!(asked(&mut f, x - 0.045, y - 0.01, step, hill));
            }
            let (g, went) = f.under(0, x, y, 10.0, 0.0461, step);
            z += went;
            z += (g - z) * 0.35;
            assert!((g - hill(x, y)).abs() < 1e-3, "{step}: {g} for {}", hill(x, y));
            assert!(step < 25 || (z - g).abs() < 2e-3, "{step}: feet {z}, the ground {g}");
        }
        assert!(f.rise(0, f.ax[0], f.ay[0], 200).is_some_and(|(a, b)| (a - 0.2).abs() < 1e-3 && (b - 0.05).abs() < 1e-3));
    }

    #[test]
    fn a_wall_another_storey_and_no_ground_are_not_theirs() {
        let mut f = Feet::new(1);
        f.under(0, 0.0, 0.0, 10.0, 0.0, 0);
        assert!(asked(&mut f, 0.0, 0.0, 1, |_, _| 10.3));
        for g in [|x: f32, _: f32| 12.0 + 4.0 * x, |_: f32, _: f32| 16.0, |_: f32, _: f32| f32::NAN] as [fn(f32, f32) -> f32; 3] {
            assert!(!asked(&mut f, 0.0, 0.0, 2, g));
        }
        // (they keep the height over the road they had: by the last answer near it, by the lift away from it)
        assert!((f.under(0, 0.5, 0.0, 10.0, 0.05, 2).0 - 10.3).abs() < 1e-4);
        assert!((f.under(0, 30.0, 0.0, 11.0, 0.05, 3).0 - 11.3).abs() < 1e-4);
        assert!((f.under(0, 0.5, 0.0, 10.0, 0.05, 1 + STEPS + 1).0 - 10.3).abs() < 1e-4);
        // (a bank as steep, begun from where they are, is walked, and no faster than anyone climbs)
        f.under(0, 0.0, 0.0, 10.0, 0.05, 2);
        assert!(asked(&mut f, 0.0, 0.0, 3, |x, _| 10.4 + 4.0 * x));
        assert!((f.under(0, 0.1, 0.0, 10.0, 0.1, 3).0 - 10.4 - 0.1 * STEEP).abs() < 1e-4);
        // (who stands at the edge of one is on it)
        assert!(f.answer(0, 0.0, 0.0, [10.1, 13.0, 10.1], true, 3));
    }

    #[test]
    fn nobody_leaps_and_nothing_of_the_last_one_is_left() {
        let mut f = Feet::new(1);
        f.under(0, 0.0, 0.0, 10.0, 0.0, 0);
        asked(&mut f, 0.0, 0.0, 1, |_, _| 11.0);
        // (the first answer is a metre up: walked no faster than their pace allows)
        assert!(f.under(0, 0.05, 0.0, 10.0, 0.05, 1).1 <= STEEP * 0.05 + 1e-6);
        f.anew(0);
        assert_eq!(f.under(0, 0.0, 0.0, 3.0, 0.05, 2), (3.0, 0.0));
        assert!(f.rise(0, 0.0, 0.0, 2).is_none());
    }
}
