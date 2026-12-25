// The player's energy, tiredness and sweat (Kobina, 18 Nov 2026: "running and jogging for a while should cause sweat
// and tiredness ... getting tired should change running to jogging and jogging to walking after a while. hero regains
// some amount of energy after walking for a while but not 100%. more sweat should wet the top clothes").
//
// Four numbers, all 0 .. 1:
//   energy   what is left to run and jog on. Going faster than a walk spends it by the metre (a run more a metre than
//            a jog, uphill more than on the flat); walking and standing give it back, but only up to 1 - tired.
//   tired    deep tiredness: a share of everything spent. Walking does not take it away; standing still, lying or
//            sitting at the wheel does, slowly. It is why a walk gives back "some, but not 100%".
//   sweat    on the skin: it comes by the metre jogged or run (the same a metre for both, as a body's heat is; more
//            uphill), and dries while they do neither.
//   wet      the top's cloth: it soaks once the skin's sweat is over a level, and dries slower than the skin.
// From the energy comes the fastest pace they have it in them for (`level`: 2 a run, 1 a jog, 0 a walk), with a gap
// between where a pace is lost and where it comes back so it does not flicker; lib.rs asks no faster pace than that
// whatever key is held. And how hard they breathe (`pant`, eased; `breath` its phase), which character.rs puts into
// the chest.
//
// Every number is a tunable (tune.rs, groups "Tiring" and "Sweat"), `stam.rate` runs all of it faster for a test.
// Gameplay, so the same on every preset; the page only draws the sweat (Quality.heroSweat).
//
// Cost: the player only, a few dozen multiplies and a dozen tunable loads a step; nothing allocated.
use crate::tune::{get, on, T};
use crate::world::DT;

/// how fast the breathing follows what the energy asks (1/s), and its rate at rest and out of breath (breaths a second)
const PANT_EASE: f32 = 0.7;
/// no energy left
const EMPTY: f32 = 1e-4;
const BREATH_REST: f32 = 0.3;
const BREATH_HARD: f32 = 1.15;

#[derive(Clone, Copy)]
pub struct Stamina {
    pub energy: f32,
    pub tired: f32,
    pub sweat: f32,
    pub wet: f32,
    /// what the water left on the skin and in the top (soak): it dries by itself, whether they sweat or not
    dip: [f32; 2],
    /// the fastest pace there is energy for: 2 a run, 1 a jog, 0 a walk
    pub level: u8,
    /// how hard they breathe (0 .. 1, eased) and where in a breath they are (0 .. 1)
    pub pant: f32,
    pub breath: f32,
    /// metres jogged and run since they were last set (the test page's read-out)
    pub jogged: f32,
    pub ran: f32,
}

impl Default for Stamina {
    fn default() -> Self {
        Stamina { energy: 1.0, tired: 0.0, sweat: 0.0, wet: 0.0, dip: [0.0; 2], level: 2, pant: 0.0, breath: 0.0, jogged: 0.0, ran: 0.0 }
    }
}

/// what the body is doing this step, as far as its energy goes
#[derive(Clone, Copy, PartialEq)]
pub enum Doing {
    /// on their feet: how fast along the ground (m/s) and how steeply up (the grade: rise over run, 0 on the flat or down)
    Feet { speed: f32, grade: f32 },
    /// in the water (character/swim.rs Swim::effort): energy a second they spend, or (below 0) get back
    Swim { effort: f32 },
    /// sitting (at the wheel), or lying on the ground
    Rest,
}

impl Stamina {
    /// the most energy walking and standing give back
    pub fn cap(&self) -> f32 {
        1.0 - self.tired
    }

    /// One step of it.
    pub fn step(&mut self, doing: Doing) {
        let k = get(T::StamRate) * DT;
        let (walk, jog, run) = (get(T::Walk), get(T::Jog).max(get(T::Walk) + 0.1), get(T::Sprint).max(get(T::Jog) + 0.2));
        // the effort: energy a second at this speed. By the metre: nothing at a walk, a jog's at a jog, a run's at a run
        // (a run from fresh falls to a jog once the energy is down to what a run needs: that far is stam.runFor)
        let per_jog = 1.0 / get(T::StamJogFor).max(1.0);
        let per_run = (1.0 - get(T::StamRunNeeds)).max(0.05) / get(T::StamRunFor).max(1.0);
        let (speed, grade, resting) = match doing {
            Doing::Feet { speed, grade } => (speed, grade.max(0.0), false),
            Doing::Rest => (0.0, 0.0, true),
            Doing::Swim { .. } => (0.0, 0.0, false),
        };
        let per_m = if speed <= walk { 0.0 }
            else if speed <= jog { per_jog * (speed - walk) / (jog - walk) }
            else { per_jog + (per_run - per_jog) * ((speed - jog) / (run - jog)).min(1.5) };
        let uphill = 1.0 + get(T::StamSlope) * grade;
        let effort = match doing { Doing::Swim { effort } => effort.max(0.0), _ => per_m * speed * uphill };
        if on(T::StamOn) {
            if let Doing::Swim { effort } = doing {
                // (treading water gives a little back, not the deep tiredness)
                let spent = (effort * k).min(self.energy);
                self.energy = (self.energy - spent).min(self.cap());
                if spent > 0.0 { self.tired = (self.tired + spent * get(T::StamTire)).min(get(T::StamTiredMax)); }
            } else if effort > 0.0 {
                let spent = (effort * k).min(self.energy);
                self.energy -= spent;
                self.tired = (self.tired + spent * get(T::StamTire)).min(get(T::StamTiredMax));
                if speed > (jog + run) * 0.5 { self.ran += speed * DT } else { self.jogged += speed * DT }
            } else {
                // back, up to what the tiredness leaves: standing faster than walking
                let stand = 1.0 / get(T::StamStandBack).max(1.0);
                let walking = 1.0 / get(T::StamWalkBack).max(1.0);
                let back = if resting { stand } else { stand + (walking - stand) * (speed / walk.max(0.1)).min(1.0) };
                self.energy = (self.energy + back * k).min(self.cap());
                // (the deep tiredness goes only at rest: standing still, sitting, lying)
                if resting || speed < 0.3 {
                    self.tired = (self.tired - get(T::StamTiredMax) / get(T::StamRestFor).max(1.0) * k).max(0.0);
                }
            }
            self.energy = self.energy.min(self.cap());
            // the fastest pace there is energy for, lost at one level and back at a higher
            let (needs, back) = (get(T::StamRunNeeds), get(T::StamBack));
            if self.level == 2 && self.energy < needs {
                self.level = 1;
            }
            if self.level >= 1 && self.energy <= EMPTY {
                self.level = 0;
            }
            if self.level == 0 && self.energy >= back {
                self.level = 1;
            }
            if self.level == 1 && self.energy >= (needs + back).min(self.cap() - 0.01).max(needs) {
                self.level = 2;
            }
        } else {
            *self = Stamina { sweat: self.sweat, wet: self.wet, dip: self.dip, pant: self.pant, breath: self.breath, ..Stamina::default() };
        }
        // sweat: by the metre faster than a walk (all of it from a jog up), drying while they go no faster than one; the
        // top soaks towards what the sweat over its level asks, and dries slower
        if on(T::SweatOn) {
            let hot = ((speed - walk) / (jog - walk)).clamp(0.0, 1.0);
            self.sweat = if hot > 0.0 { self.sweat + hot * speed * uphill / get(T::SweatFor).max(1.0) * k }
                else { self.sweat - k / get(T::SweatDry).max(1.0) }.clamp(0.0, 1.0);
            let from = get(T::SweatWetFrom).min(0.99);
            let asks = ((self.sweat - from) / (1.0 - from)).clamp(0.0, 1.0);
            self.wet = if asks > self.wet { (self.wet + k / get(T::SweatSoak).max(0.5)).min(asks) }
                else { (self.wet - k / get(T::SweatClothDry).max(1.0)).max(asks) };
        } else {
            self.sweat = 0.0;
            self.wet = 0.0;
        }
        self.dip[0] = (self.dip[0] - k / get(T::SweatDry).max(1.0)).max(0.0);
        self.dip[1] = (self.dip[1] - k / get(T::SweatClothDry).max(1.0)).max(0.0);
        // the breathing: harder the further the energy is under what they could have, a breath faster with it
        let asks = (1.0 - self.energy / self.cap().max(0.05)).clamp(0.0, 1.0);
        self.pant += (asks - self.pant) * (PANT_EASE * DT).min(1.0);
        self.breath = (self.breath + (BREATH_REST + (BREATH_HARD - BREATH_REST) * self.pant) * DT).fract();
    }

    /// In water this deep (m, over the feet): what is under it is wet, skin and cloth. Up without a breath: winded
    pub fn soak(&mut self, deep: f32, gasp: f32) {
        if deep > 0.95 {
            self.dip = [1.0; 2];
        }
        self.pant = self.pant.max(gasp);
    }
    /// how wet the skin and the top are, of sweat or of the water: what the page draws
    pub fn wetness(&self) -> [f32; 2] {
        [self.sweat.max(self.dip[0]), self.wet.max(self.dip[1])]
    }

    /// set from outside (a test page's buttons): each 0 .. 1, a negative one left as it is
    pub fn set(&mut self, energy: f32, tired: f32, sweat: f32, wet: f32) {
        if tired >= 0.0 {
            self.tired = tired.min(get(T::StamTiredMax));
        }
        if energy >= 0.0 {
            self.energy = energy.min(1.0);
        }
        self.energy = self.energy.min(self.cap());
        if sweat >= 0.0 {
            self.sweat = sweat.min(1.0);
            self.dip[0] = 0.0;
        }
        if wet >= 0.0 {
            self.wet = wet.min(1.0);
            self.dip[1] = 0.0;
        }
        // (the pace that energy allows, at once: no waiting for the gap)
        let needs = get(T::StamRunNeeds);
        self.level = if self.energy <= EMPTY { 0 } else if self.energy < needs { 1 } else { 2 };
        self.jogged = 0.0;
        self.ran = 0.0;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn go(s: &mut Stamina, speed: f32, secs: f32) {
        for _ in 0..(secs / DT) as usize {
            s.step(Doing::Feet { speed, grade: 0.0 });
        }
    }

    #[test]
    fn a_run_falls_to_a_jog_and_a_jog_to_a_walk() {
        let mut s = Stamina::default();
        let run = get(T::Sprint);
        // a fresh run lasts stam.runFor metres, give or take a step
        let mut m = 0.0;
        while s.level == 2 && m < 5000.0 {
            s.step(Doing::Feet { speed: run, grade: 0.0 });
            m += run * DT;
        }
        assert!((m - get(T::StamRunFor)).abs() < 2.0, "a run lasted {m} m");
        // then a jog, to the end of the energy
        let jog = get(T::Jog);
        let mut j = 0.0;
        while s.level == 1 && j < 20000.0 {
            s.step(Doing::Feet { speed: jog, grade: 0.0 });
            j += jog * DT;
        }
        assert_eq!(s.level, 0);
        assert!(s.energy < 0.01);
        assert!(s.sweat > 0.2 && s.tired > 0.1, "sweat {} tired {}", s.sweat, s.tired);
    }

    #[test]
    fn a_fresh_jog_lasts_its_distance() {
        let mut s = Stamina::default();
        let jog = get(T::Jog);
        let mut m = 0.0;
        while s.level >= 1 && m < 20000.0 {
            s.step(Doing::Feet { speed: jog, grade: 0.0 });
            m += jog * DT;
        }
        assert!((m - get(T::StamJogFor)).abs() < 3.0, "a jog lasted {m} m");
    }

    #[test]
    fn walking_gives_some_back_but_not_all() {
        let mut s = Stamina::default();
        go(&mut s, get(T::Jog), 3600.0);
        assert_eq!(s.level, 0);
        let tired = s.tired;
        assert!(tired > 0.2);
        // a long walk: back up to what the tiredness leaves and no further, the tiredness as it was
        go(&mut s, get(T::Walk), 600.0);
        assert!((s.energy - (1.0 - tired)).abs() < 1e-3, "energy {} of {}", s.energy, 1.0 - tired);
        assert!(s.energy < 0.99);
        assert_eq!(s.tired, tired);
        assert!(s.level >= 1);
        // standing still takes the tiredness away, and the energy follows
        go(&mut s, 0.0, 600.0);
        assert!(s.tired < 1e-3 && s.energy > 0.99, "tired {} energy {}", s.tired, s.energy);
    }

    #[test]
    fn sweat_wets_the_top_and_both_dry() {
        let mut s = Stamina::default();
        go(&mut s, get(T::Jog), 120.0);
        assert!(s.sweat > 0.0 && s.wet == 0.0, "a short jog: sweat {} wet {}", s.sweat, s.wet);
        go(&mut s, get(T::Jog), 3600.0);
        go(&mut s, get(T::Walk), 60.0);
        go(&mut s, get(T::Jog), 3600.0);
        assert!(s.wet > 0.2, "wet {}", s.wet);
        let (sweat, wet) = (s.sweat, s.wet);
        go(&mut s, 0.0, 120.0);
        assert!(s.sweat < sweat && s.wet <= wet);
        go(&mut s, 0.0, 3600.0);
        assert!(s.sweat == 0.0 && s.wet == 0.0);
    }

    #[test]
    fn nothing_leaves_its_range() {
        let mut s = Stamina::default();
        for i in 0..200_000 {
            let speed = [0.0, 1.4, 2.9, 5.2, 9.0][i / 9000 % 5];
            s.step(if i % 70_000 > 60_000 { Doing::Rest } else { Doing::Feet { speed, grade: 0.3 } });
            for v in [s.energy, s.tired, s.sweat, s.wet, s.pant, s.breath] {
                assert!((0.0..=1.0).contains(&v) && v.is_finite());
            }
        }
    }
}
