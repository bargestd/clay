// The body's state, which every layer of the nervous system reads: how conscious it is, how roused, where it hurts, how
// tired its muscles are. Hits feed it (sim.rs hands each step's impacts on the parts to the senses); time heals it.
use super::params::{Params, P};
use crate::creature::plan::{BodyPlan, Role};
use crate::creature::pose::MAX_PARTS;
use crate::creature::senses::Senses;

#[derive(Clone)]
pub struct State {
    /// 1 awake, 0 out cold; below 0.3 the brain chooses nothing and the body is limp
    pub conscious: f32,
    /// roused by a fright or a blow: stiffer, quicker; settles over seconds
    pub arousal: f32,
    pub pain: [f32; MAX_PARTS],
    /// muscle fatigue 0..1
    pub fatigue: f32,
    /// the worst hit this episode (m/s of speed change), which sets how long it stays down
    pub worst: f32,
    /// the last hit: part, when (s ago), from which way
    pub hit_part: i32,
    pub hit_ago: f32,
    pub hit_dir: rapier3d::prelude::Vector,
    pub hit_point: rapier3d::prelude::Vector,
    /// a startle is felt this long ago (s); f32::MAX: none
    pub startle_ago: f32,
    /// the last blow too hard for any muscle to answer (nerve.overwhelm) was this long ago (s); f32::MAX: none
    pub overwhelmed_ago: f32,
}

impl Default for State {
    fn default() -> Self {
        State {
            conscious: 1.0,
            arousal: 0.0,
            pain: [0.0; MAX_PARTS],
            fatigue: 0.0,
            worst: 0.0,
            hit_part: -1,
            hit_ago: f32::MAX,
            hit_dir: rapier3d::prelude::Vector::ZERO,
            hit_point: rapier3d::prelude::Vector::ZERO,
            startle_ago: f32::MAX,
            overwhelmed_ago: f32::MAX,
        }
    }
}

/// a blow that overwhelms the muscles also changes the whole body's speed by this much (m/s): a car's bumper at 20 km/h
/// does (40 to 100 N s on a 75 kg body in a step), a half-kilo ball at a hand or the head does not
const OVERWHELM_BODY: f32 = 0.4;

impl State {
    /// The step's hits, then healing and settling.
    pub fn update(&mut self, plan: &BodyPlan, s: &Senses, p: &Params, load: f32, dt: f32) {
        self.hit_ago = (self.hit_ago + dt).min(f32::MAX / 2.0);
        self.startle_ago = (self.startle_ago + dt).min(f32::MAX / 2.0);
        self.overwhelmed_ago = (self.overwhelmed_ago + dt).min(f32::MAX / 2.0);
        for h in &s.hits[..s.nhits] {
            let dv = h.dv;
            // (only from something moving: a runner's toe striking the ground, or the hands catching a fall, is no blow;
            // and only one that moves the whole body: a light ball's at a hand or the head is a flinch, not a fall)
            if dv >= p.get(P::Overwhelm) && !h.fixed && h.impulse >= OVERWHELM_BODY * s.mass {
                self.overwhelmed_ago = 0.0;
            }
            if dv >= p.get(P::Startle) {
                self.startle_ago = 0.0;
                self.arousal = (self.arousal + 0.15 * dv).min(1.0);
            }
            // pain grows with the blow, beyond a light touch
            let hurt = ((dv - 0.8) * 0.12 * p.get(P::PainScale)).max(0.0);
            if hurt > 0.0 && h.part < MAX_PARTS {
                self.pain[h.part] = (self.pain[h.part] + hurt).min(1.0);
                if hurt > 0.05 {
                    self.hit_part = h.part as i32;
                    self.hit_ago = 0.0;
                    self.hit_dir = h.dir;
                    self.hit_point = h.point;
                }
            }
            self.worst = self.worst.max(dv);
            // a hard blow to the head knocks the body out, harder for longer
            if plan.parts.get(h.part).map(|d| matches!(d.role, Role::Head | Role::Neck)).unwrap_or(false) {
                let k = p.get(P::Knockout);
                if dv > k {
                    self.conscious = self.conscious.min((1.0 - (dv - k) / k).clamp(0.0, 0.25));
                }
            }
        }
        // recovering: consciousness over a few seconds (slower the deeper out), arousal and pain over many
        let back = if self.conscious < 0.3 { 0.04 } else { 0.25 };
        self.conscious = (self.conscious + back * dt * p.get(P::Health).max(0.05)).min(1.0);
        self.arousal = (self.arousal - 0.15 * dt).max(0.0);
        for v in self.pain.iter_mut() {
            *v = (*v - 0.03 * dt).max(0.0);
        }
        // fatigue: hard work tires, rest restores
        let f = p.get(P::Fatigue);
        self.fatigue = (self.fatigue + (load - 0.35).max(0.0) * 0.02 * f * dt - 0.01 * dt).clamp(0.0, 0.8);
    }

    /// what the muscles can give now: strength x health x fatigue x the part's pain
    pub fn strength(&self, p: &Params, part: usize) -> f32 {
        let pain = self.pain.get(part).copied().unwrap_or(0.0);
        p.get(P::Strength) * (0.3 + 0.7 * p.get(P::Health)) * (1.0 - 0.6 * self.fatigue) * (1.0 - 0.6 * pain)
    }
}
