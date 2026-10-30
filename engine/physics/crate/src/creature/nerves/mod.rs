// The nervous system: what drives every behaviour and reaction (Kobina: "we need a nervous system to drive behaviours
// and reactions"). Layered as the body's own is:
//   - senses (senses.rs) give the state of the body and what is around it;
//   - the body's state (state.rs: conscious, roused, in pain, tired) colours everything below;
//   - the spinal cord: reflexes (stretch in the muscles' springs; withdrawal and the startle flinch after the reflex
//     delay) and the rhythm generators (cpg.rs) that flail, pedal and writhe;
//   - the brainstem: posture and balance (balance.rs), automatic, after the postural delay;
//   - the brain: which behaviour fits now (stand, move on a clip, fall, airborne, on the ground, out cold), each with
//     its pre-conditions and hysteresis (Faloutsos's composable controllers), and the chosen reactions laid over it
//     (brace, look, reach for a wound) after the reaction delay;
//   - motor commands (muscle.rs MotorPlan) to the muscles.
// Nothing reacts in zero time: a reflex after ~35 ms, a step after ~90 ms, a chosen reaction after ~170 ms.
pub mod balance;
pub mod behave;
pub mod cpg;
pub mod getup;
pub mod limb;
pub mod moving;
pub mod params;
pub mod state;

use super::clip::Clip;
use super::muscle::{MotorPlan, Muscles};
use super::plan::{BodyPlan, Kind, Role};
use super::pose::{xz, Pose};
use super::senses::Senses;
use crate::world::World;
use balance::{Balance, Outcome};
use cpg::Cpg;
use params::{Params, P};
use rapier3d::prelude::*;
use state::State;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Mode {
    /// standing: balance (ankle, hip, stepping)
    Stand = 0,
    /// balance lost: catching the fall, or protecting the head
    Fall = 1,
    /// off the ground for a while: flailing, readying a landing
    Air = 2,
    /// down: hurt and writhing, or still
    Ground = 3,
    /// out cold: limp, only the resting tone
    Limp = 4,
    /// getting up
    GetUp = 5,
    /// moving by motion capture (a walk, a run: moving.rs), pinned to its path until knocked off it
    Move = 6,
}

/// what a creature is asked to do (a host's command): move on clip `clip` (an index into the simulation's clips) the
/// way `heading` (rad about y; 0 faces +z), or back and forth between the two points of `route` (world x z), making
/// for `route[leg]`
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Want {
    pub clip: usize,
    pub heading: f32,
    pub route: Option<[Vec2; 2]>,
    pub leg: u8,
}

impl Want {
    pub fn new(clip: usize, heading: f32) -> Want {
        Want { clip, heading, route: None, leg: 0 }
    }

    /// On a route, the heading for its next point from `at`, turning for the other one within `near` of it.
    pub fn steer(&mut self, at: Vec2, near: f32) {
        let Some(r) = self.route else { return };
        let mut to = r[(self.leg & 1) as usize];
        if (to - at).length() < near {
            self.leg ^= 1;
            to = r[(self.leg & 1) as usize];
        }
        let d = to - at;
        if d.length_squared() > 1e-6 {
            self.heading = d.x.atan2(d.y);
        }
    }
}

pub struct Nerves {
    pub id: u32,
    pub params: Params,
    pub state: State,
    pub mode: Mode,
    pub mode_t: f32,
    pub time: f32,
    pub balance: Balance,
    pub cpg: Cpg,
    /// the posture the behaviours bend (the stance, or an animation's pose)
    pub base: Pose,
    pub stand_com: f32,
    pub fall_dir: Vec2,
    /// how long the hands have been on the ground in this fall; how long the body has lain quiet
    pub hands_down: f32,
    pub still_for: f32,
    /// how long the current threat has been in sight
    pub threat_t: f32,
    /// the helping torque the high fall used last step (N m), for the read-outs
    pub orient: f32,
    /// the mode changed this step (sim.rs tells the page and the game)
    pub changed: bool,
    pub from_mode: Mode,
    /// the behaviour layers active this step, as bits (for the read-outs): 1 brace, 2 look, 4 flinch, 8 reach for the
    /// wound, 16 loose, 32 protect the head, 64 catch the fall, 128 writhe, 256 stepping, 512 prepare to land, 1024
    /// staggering (arms flailing, looking where it goes)
    pub layers: u32,
    /// how long the body has stood steady (s; 0 while it steps, falls, is hit or anything but stands): the extra solver
    /// passes it gets (its simulation level) come off once it has been steady a while
    pub steady_for: f32,
    /// getting up: the clip it plays and where the helper holds it
    pub getup: getup::GetUp,
    /// (four-legged) how long it has stood sunk or tipped
    pub low_for: f32,
    /// moving by motion capture: what it is asked to do (None: stand), and the clip it plays
    pub want: Option<Want>,
    pub mover: moving::Mover,
}

impl Nerves {
    pub fn new(plan: &BodyPlan, id: u32) -> Nerves {
        // the standing centre of mass's height, from the plan's rest pose
        let (mut c, mut m) = (0.0, 0.0);
        for d in &plan.parts {
            let at = d.prims.first().map_or(Vector::ZERO, |p| p.local.translation);
            c += (d.joint.y + at.y) * d.mass;
            m += d.mass;
        }
        Nerves {
            id,
            params: Params::default(),
            state: State::default(),
            mode: Mode::Stand,
            mode_t: 0.0,
            time: 0.0,
            balance: Balance::default(),
            cpg: Cpg::new(id.wrapping_mul(2654435761).wrapping_add(17)),
            base: if plan.kind == Kind::Quadruped { super::animal::stance(plan) } else { behave::stance_pose(plan) },
            stand_com: c / m.max(1e-3),
            fall_dir: Vec2::Y,
            hands_down: 0.0,
            still_for: 0.0,
            threat_t: 0.0,
            orient: 0.0,
            changed: false,
            from_mode: Mode::Stand,
            layers: 0,
            steady_for: 0.0,
            getup: getup::GetUp::default(),
            low_for: 0.0,
            want: None,
            mover: moving::Mover::default(),
        }
    }

    pub fn go(&mut self, m: Mode) {
        if m != Mode::Stand {
            self.steady_for = 0.0;
        }
        if m != self.mode {
            self.from_mode = self.mode;
            self.mode = m;
            self.mode_t = 0.0;
            self.changed = true;
            self.hands_down = 0.0;
            self.still_for = 0.0;
            self.low_for = 0.0;
            if m == Mode::Stand {
                self.balance.reset();
            }
        }
    }

    /// whether the senses should look for threats this step
    pub fn wants_sight(&self) -> bool {
        self.state.conscious >= 0.3 && matches!(self.mode, Mode::Stand | Mode::Fall | Mode::Move) && self.params.get(P::BraceTime) > 0.0
    }

    #[allow(clippy::too_many_arguments)]
    pub fn step(&mut self, plan: &BodyPlan, _sub: &[u32], s: &Senses, clips: &[Clip], mp: &mut MotorPlan, muscles: &mut Muscles, dt: f32) {
        self.time += dt;
        self.mode_t += dt;
        self.changed = false;
        self.layers = 0;
        let n = s.n;
        let load = muscles.load[..n].iter().sum::<f32>() / n.max(1) as f32;
        self.state.update(plan, s, &self.params, load, dt);
        for i in 0..n {
            muscles.scale[i] = self.state.strength(&self.params, i);
        }
        // the base posture, at the trunk's stiffness, before any behaviour
        for i in 1..n {
            mp.target[i] = self.base[i];
            mp.stiffness[i] = self.params.get(P::TrunkStiffness);
            mp.damping[i] = 1.0;
            mp.effort[i] = 1.0;
            mp.gravity[i] = 1.0;
        }
        mp.stance = [0.0; 4];
        mp.follow = false;

        // ---- the brain: which behaviour
        let conscious = self.state.conscious >= 0.3;
        if !conscious && self.mode != Mode::Limp {
            self.go(Mode::Limp);
        }
        if plan.kind == Kind::Quadruped {
            self.quadruped(plan, s, mp, dt);
            self.reactions(plan, s, mp, dt);
            self.cpg.step(dt);
            return;
        }
        let params = self.params.clone();
        let p = &params;
        if let Some(w) = self.want.as_mut() {
            w.steer(xz(s.com), 0.8 * plan.scale_len);
        }
        if p.get(P::Statue) > 0.0 {
            // every joint at the standing pose, as stiff as standing legs, both feet carrying the body
            for i in 1..n {
                mp.stiffness[i] = p.get(P::LegStiffness);
                mp.gravity[i] = p.get(P::OpposeGravity);
            }
            mp.stance = [0.5, 0.5, 0.0, 0.0];
            self.cpg.step(dt);
            return;
        }
        match self.mode {
            Mode::Stand => {
                let out = self.balance.run(plan, s, p, &self.base, mp, self.stand_com, 9.81, dt);
                self.steady_for = if out == balance::Outcome::Steady && s.nhits == 0 { self.steady_for + dt } else { 0.0 };
                if self.balance.swing >= 0 {
                    self.layers |= 256;
                }
                if self.balance.steps >= 2 {
                    self.balance.stagger = true;
                }
                // (staggering hard: the arms flail and the head looks where it goes; eased off, the oscillators wind down)
                if self.balance.urgency > 0.02 {
                    behave::stagger(plan, s, p, &mut self.cpg, mp, self.balance.urgency);
                    self.layers |= 1024;
                } else {
                    self.cpg.quiet();
                }
                if out == Outcome::Lost {
                    self.fall_dir = behave::fall_dir(plan, s);
                    self.go(Mode::Fall);
                } else if s.airborne > p.get(P::AirAfter) {
                    self.go(Mode::Air);
                } else if let Some(w) = self.want {
                    // asked to move, and standing steady long enough (after a knock, move.resume): off it goes, from
                    // where it stands
                    let ready = self.steady_for >= p.get(P::MoveResume).max(0.1) * plan.scale_time && self.balance.swing < 0;
                    if ready && clips.get(w.clip).is_some_and(|c| c.looped && c.parts == plan.parts.len()) {
                        self.mover.begin(plan, s, clips, w.clip);
                        self.go(Mode::Move);
                    }
                }
            }
            Mode::Move => {
                let base = self.base;
                match self.want {
                    Some(w) if w.clip != self.mover.clip && clips.get(w.clip).is_some_and(|c| c.looped) => self.mover.switch(plan, s, clips, w.clip),
                    None => self.mover.stopping = true,
                    _ => {}
                }
                let heading = self.want.map_or(self.mover.yaw, |w| w.heading);
                let going = self.mover.step(plan, s, p, clips, heading, &base, mp, dt);
                // (stumbling on in its walk: the arms flail and the head looks where it goes, as in a stagger)
                if self.mover.stumble > 0.02 {
                    behave::stagger(plan, s, p, &mut self.cpg, mp, self.mover.stumble);
                    self.layers |= 1024;
                } else {
                    self.cpg.quiet();
                }
                match going {
                    Some(true) => {}
                    // stopped where it was asked to: it stands
                    Some(false) => self.go(Mode::Stand),
                    // knocked off its path: its balance has it as it is, moving (a stagger from the first step)
                    None => {
                        self.go(Mode::Stand);
                        self.balance.stagger = true;
                    }
                }
            }
            Mode::Fall => {
                // the body holds what it has as it goes (a little tense), the legs give way
                behave::hold_current(plan, s, mp);
                for i in 1..n {
                    mp.stiffness[i] = p.get(P::FallTrunk);
                    mp.effort[i] = 0.8;
                    mp.gravity[i] = 0.3;
                }
                let dir = behave::fall_dir(plan, s);
                self.fall_dir = self.fall_dir.lerp(dir, (dt * 4.0).min(1.0)).normalize_or(dir);
                let hands = plan.parts.iter().enumerate().any(|(i, d)| d.role == Role::Hand && s.contact & (1 << i) != 0);
                if hands {
                    self.hands_down += dt;
                }
                // after the reaction delay: catch the fall, or protect the head when it is going too fast or tumbling
                let react = p.get(P::ReactDelay);
                let k = ((self.mode_t - react) / 0.12).clamp(0.0, 1.0);
                let fast = s.vel.length() > p.get(P::ProtectHead) || s.spin.length() > 7.0;
                if fast {
                    behave::protect_head(plan, s, p, mp, k);
                    self.layers |= 32;
                } else {
                    behave::catch_fall(plan, s, p, mp, self.fall_dir, self.mode_t, self.hands_down, k);
                    self.layers |= 64;
                }
                let trunk_down = behave::on_ground(plan, s, &[Role::Pelvis, Role::Spine, Role::Chest, Role::Head]);
                let slow = s.vel.length() < 0.8;
                if (trunk_down && slow) || (self.hands_down > 0.8 && slow) || (self.mode_t > 4.0 && slow) {
                    self.go(Mode::Ground);
                } else if s.airborne > p.get(P::AirAfter) && s.height > self.stand_com * 1.2 {
                    self.go(Mode::Air);
                } else if self.mode_t > 0.5 && s.tilt < 0.25 && s.vel.length() < 0.3 && behave::on_ground(plan, s, &[Role::Foot]) && !trunk_down {
                    // caught itself on its feet after all
                    self.go(Mode::Stand);
                }
            }
            Mode::Air => {
                behave::hold_current(plan, s, mp);
                behave::high_fall(plan, s, p, &mut self.cpg, mp, 1.0);
                if s.landing > 0.0 && s.landing < p.get(P::LandTime) {
                    self.layers |= 512;
                }
                if s.contact != 0 {
                    self.cpg.quiet();
                    let feet = behave::on_ground(plan, s, &[Role::Foot]);
                    // feet first and upright enough: the legs take the landing in a crouch (a 2 m drop is 6.3 m/s);
                    // harder or tipped, it falls
                    let v_down = (-s.vel.y).max(0.0);
                    let across = xz(s.vel).length();
                    if feet && s.tilt < 0.7 && v_down < LAND_MAX && across < 3.0 {
                        self.go(Mode::Stand);
                        self.balance.land(v_down, plan.scale_len);
                    } else {
                        self.fall_dir = behave::fall_dir(plan, s);
                        self.go(Mode::Fall);
                    }
                }
            }
            Mode::Ground => {
                behave::limp(plan, s, mp, p.get(P::Tone) + 0.12, 4.0);
                let hurt = (self.state.pain.iter().cloned().fold(0.0, f32::max) * 1.5 + self.state.worst * 0.05).min(1.5);
                // (down for the stay, longer the harder the fall: a stay and a half for a 2 m/s knock, three for 8 m/s, at
                // most four; writhing fades over it. Six seconds and two more a metre a second kept a body knocked down at
                // 8 m/s on the ground for 22 s)
                let down_for = p.get(P::StayDown) * (1.0 + self.state.worst / 4.0).min(4.0);
                let fade = (1.0 - self.mode_t / down_for.max(1e-3)).max(0.0);
                if conscious && hurt * fade > 0.05 {
                    behave::writhe(plan, p, &mut self.cpg, mp, hurt * fade, (self.mode_t / 0.4).min(1.0));
                    self.layers |= 128;
                } else {
                    self.cpg.quiet();
                }
                self.still_for = if s.vel.length() < 0.4 { self.still_for + dt } else { 0.0 };
                if s.airborne > p.get(P::AirAfter) && s.height > self.stand_com {
                    self.go(Mode::Air);
                } else if conscious && self.mode_t >= down_for && self.still_for > STILL_BEFORE_UP && p.get(P::GetUp) > 0.0 {
                    // down long enough and lying still: up, the way it lies (and the fall is over: the next is its own)
                    if let Some(c) = getup::choose(plan, s, clips) {
                        self.getup.begin(plan, s, clips, c);
                        self.state.worst = 0.0;
                        self.go(Mode::GetUp);
                    }
                }
            }
            Mode::Limp => {
                behave::limp(plan, s, mp, p.get(P::Tone), 2.0);
                self.cpg.quiet();
                self.still_for = if s.vel.length() < 0.4 { self.still_for + dt } else { 0.0 };
                if conscious {
                    self.go(Mode::Ground);
                }
            }
            Mode::GetUp => {
                let base = self.base;
                match self.getup.step(plan, s, p, clips, &base, mp, dt) {
                    Some(true) => {}
                    // the clip played to its end and the body came to stand: balance takes it
                    Some(false) if self.getup.done(clips, plan) => self.go(Mode::Stand),
                    // it could not follow the clip (held down, shoved): down again, or falling
                    _ => {
                        if s.height > 0.6 * self.stand_com {
                            self.fall_dir = behave::fall_dir(plan, s);
                            self.go(Mode::Fall);
                        } else {
                            self.go(Mode::Ground);
                        }
                    }
                }
            }
        }
        if conscious {
            self.reactions(plan, s, mp, dt);
        }
        // roused: quicker and stiffer
        let k = 1.0 + 0.25 * self.state.arousal;
        for i in 1..n {
            mp.stiffness[i] *= k;
        }
        self.cpg.step(dt);
    }

    /// The reactions laid over any behaviour: brace, look, flinch, reach for a wound, loosen after a hit.
    fn reactions(&mut self, plan: &BodyPlan, s: &Senses, mp: &mut MotorPlan, dt: f32) {
        let params = self.params.clone();
        let p = &params;
        let st = self.state.clone();
        let st = &st;
        let react = p.get(P::ReactDelay);
        // (a quadruped's fore legs are its "arms" in the limbs table, but it stands on them: the arms' reactions, bracing,
        // the flinch and reaching for a wound, would lift a paw it stands on, and a dog shoved at the ribs sat down)
        let arms_free = plan.kind != Kind::Quadruped;
        // brace: something will hit soon, and it has been seen for the reaction time
        match s.threat {
            Some(t) => {
                self.threat_t += dt;
                if arms_free && self.threat_t >= react * 0.7 && t.ttc < p.get(P::BraceTime) && matches!(self.mode, Mode::Stand | Mode::Fall | Mode::Move) {
                    let k = ((self.threat_t - react * 0.7) / 0.1).clamp(0.0, 1.0);
                    let from = t.at - t.vel.normalize_or(Vector::Z) * 0.5;
                    behave::brace(plan, s, p, mp, t.at, from, k);
                    self.layers |= 1;
                }
                if p.get(P::LookAt) > 0.0 && self.threat_t >= react * 0.5 {
                    behave::look_at(plan, s, p, mp, t.at, 0.8 * p.get(P::LookAt));
                    self.layers |= 2;
                }
            }
            None => self.threat_t = 0.0,
        }
        // look at where it was hit, for a moment
        if s.threat.is_none() && st.hit_ago > react && st.hit_ago < react + 1.5 && p.get(P::LookAt) > 0.0 && matches!(self.mode, Mode::Stand | Mode::Ground | Mode::Move) {
            behave::look_at(plan, s, p, mp, st.hit_point, 0.6 * p.get(P::LookAt));
            self.layers |= 2;
        }
        // the startle flinch: a reflex
        let rd = p.get(P::ReflexDelay);
        if arms_free && st.startle_ago > rd && st.startle_ago < rd + 0.4 && matches!(self.mode, Mode::Stand | Mode::Move) {
            let t = st.startle_ago - rd;
            let k = (t / 0.06).min(1.0) * (1.0 - ((t - 0.15).max(0.0) / 0.25)).clamp(0.0, 1.0);
            behave::flinch(plan, mp, k * 0.8);
            self.layers |= 4;
        }
        // reach for the wound
        if arms_free && st.hit_part >= 0 && st.hit_ago > react && st.hit_ago < react + 2.5 && matches!(self.mode, Mode::Stand | Mode::Ground | Mode::Move) {
            let part = st.hit_part as usize;
            if st.pain.get(part).copied().unwrap_or(0.0) > 0.12 && p.get(P::ReachWound) > 0.0 {
                let k = ((st.hit_ago - react) / 0.2).min(1.0) * (1.0 - ((st.hit_ago - react - 1.8) / 0.7).clamp(0.0, 1.0));
                behave::reach_wound(plan, s, p, mp, part, k * p.get(P::ReachWound));
                self.layers |= 8;
            }
        }
        // looseness after a hit
        let lt = p.get(P::Looseness);
        if st.hit_part >= 0 && st.hit_ago < lt {
            behave::loosen(plan, mp, st.hit_part as usize, 1.0 - st.hit_ago / lt.max(1e-3));
            self.layers |= 16;
        }
    }

    /// Quadrupeds: stand on four legs (each leg's joints holding the stance, the body level), fall, lie, scramble.
    fn quadruped(&mut self, plan: &BodyPlan, s: &Senses, mp: &mut MotorPlan, dt: f32) {
        let params = self.params.clone();
        let p = &params;
        let conscious = self.state.conscious >= 0.3;
        let feet = plan.limbs.arms.iter().chain(plan.limbs.legs.iter()).filter_map(|l| l.last()).filter(|&&f| s.support & (1 << f) != 0).count();
        match self.mode {
            // (four legs do not move on clips yet: it stands)
            Mode::Move => self.go(Mode::Stand),
            Mode::GetUp => {
                let base = self.base;
                match self.getup.step_four(plan, s, p, &base, mp, dt) {
                    Some(true) => {}
                    Some(false) => self.go(Mode::Stand),
                    None => self.go(Mode::Ground),
                }
            }
            Mode::Stand => {
                for i in 1..s.n {
                    mp.target[i] = self.base[i];
                    mp.stiffness[i] = p.get(P::LegStiffness);
                    mp.effort[i] = 1.0;
                    mp.gravity[i] = p.get(P::OpposeGravity);
                }
                // the paws on the ground carry the body: the hind pair and the fore pair their shares by where the centre of
                // mass lies between their shoulders and hips (a dog's fore legs carry about 60 %), shared within a pair
                mp.stance = super::animal::stance_shares(plan, s);
                // (sunk or tipped and staying so, it is down, not standing: a shove that folds a wrist leaves it kneeling on
                // its front, which holding the standing pose never undoes; down, it scrambles up again)
                let sunk = s.height < p.get(P::GiveUpHeight) * self.stand_com || s.tilt > SUNK_TILT;
                self.low_for = if sunk { self.low_for + dt } else { 0.0 };
                // (steady: every paw down, up, barely moving and not hit; its extra solver passes come off as a person's do)
                self.steady_for = if feet >= 4 && !sunk && s.vel.length() < 0.15 && s.nhits == 0 { self.steady_for + dt } else { 0.0 };
                if s.tilt > 1.0 || (feet < 2 && s.unsupported > 0.4) || self.low_for > SUNK_FOR {
                    self.go(Mode::Fall);
                }
                if s.airborne > p.get(P::AirAfter) {
                    self.go(Mode::Air);
                }
            }
            Mode::Fall | Mode::Air => {
                behave::hold_current(plan, s, mp);
                for i in 1..s.n {
                    mp.stiffness[i] = 6.0;
                    mp.effort[i] = 0.6;
                    mp.gravity[i] = 0.2;
                }
                // legs reach out towards the ground (the paws spread)
                for leg in plan.limbs.arms.iter().chain(plan.limbs.legs.iter()) {
                    for &j in leg.iter() {
                        mp.target[j] = self.base[j];
                        mp.stiffness[j] = 9.0;
                    }
                }
                let trunk_down = behave::on_ground(plan, s, &[Role::Pelvis, Role::Spine, Role::Chest, Role::Head]);
                if trunk_down && s.vel.length() < 0.6 {
                    self.go(Mode::Ground);
                } else if feet >= 3 && s.tilt < 0.5 && s.vel.length() < 1.0 {
                    self.go(Mode::Stand);
                }
            }
            Mode::Ground => {
                behave::limp(plan, s, mp, p.get(P::Tone) + 0.1, 4.0);
                self.still_for = if s.vel.length() < 0.4 { self.still_for + dt } else { 0.0 };
                // scramble up once it has lain long enough: legs gather under the body, then push
                if conscious && self.still_for > p.get(P::StayDown) && p.get(P::GetUp) > 0.0 {
                    self.getup.begin_four(plan, s);
                    self.state.worst = 0.0;
                    self.go(Mode::GetUp);
                }
            }
            Mode::Limp => {
                behave::limp(plan, s, mp, p.get(P::Tone), 2.0);
                self.still_for = if s.vel.length() < 0.4 { self.still_for + dt } else { 0.0 };
                if conscious {
                    self.go(Mode::Ground);
                }
            }
        }
    }

    /// Helping torques, used sparingly and capped (Euphoria's own "cheat" forces): in a high fall, the body is turned
    /// feet first for a landing it can make.
    pub fn apply_cheats(&mut self, world: &mut World, plan: &BodyPlan, bodies: &[RigidBodyHandle], s: &Senses, dt: f32) {
        self.orient = 0.0;
        if self.mode == Mode::GetUp && self.state.conscious >= 0.3 {
            for (part, f, t) in self.getup.helper(plan, s, &self.params, world.gravity) {
                if let Some(b) = world.w.bodies.get_mut(bodies[part]) {
                    b.apply_impulse(f * dt, true);
                    b.apply_torque_impulse(t * dt, true);
                }
            }
            return;
        }
        self.getup.help = 0.0;
        if self.mode == Mode::Move && self.state.conscious >= 0.3 {
            for (part, f, t) in self.mover.pins(plan, s, &self.params, world.gravity) {
                if let Some(b) = world.w.bodies.get_mut(bodies[part]) {
                    b.apply_impulse(f * dt, true);
                    b.apply_torque_impulse(t * dt, true);
                }
            }
            return;
        }
        self.mover.help = 0.0;
        if self.mode == Mode::Stand && self.state.conscious >= 0.3 && self.params.get(P::Statue) <= 0.0 {
            self.stay_upright(world, plan, bodies, s, dt);
            // (a landing taken in a crouch: its sway along the ground damped while the legs take it, at most a quarter
            // of the weight; a 2 m landing otherwise sat back off its heels and ran away backwards)
            if self.balance.crouch > 0.03 * plan.scale_len {
                let v = Vector::new(s.vel.x, 0.0, s.vel.z);
                let f = (-v * (s.mass * LAND_DAMP)).clamp_length_max(0.25 * s.mass * 9.81 * self.params.get(P::AssistUpright) / 120.0);
                if let Some(b) = world.w.bodies.get_mut(bodies[plan.limbs.spine[0]]) {
                    b.apply_impulse(f * dt, true);
                }
            }
        }
        if self.mode != Mode::Air || self.state.conscious < 0.3 {
            return;
        }
        let cap = self.params.get(P::Orient) * plan.scale_mass * plan.scale_len;
        if cap <= 0.0 || s.landing < 0.12 || s.vel.length() > 16.0 {
            return;
        }
        let axis = s.up.cross(Vector::Y);
        let spin = s.spin - Vector::Y * s.spin.y;
        let mut t = (axis * (cap * 2.0) - spin * (cap * 0.25)).clamp_length_max(cap);
        if s.up.y < -0.2 {
            // upside down: too far to right in time; only damp the tumble
            t = (-spin * (cap * 0.25)).clamp_length_max(cap);
        }
        self.orient = t.length();
        for &part in [plan.limbs.spine[0], *plan.limbs.spine.last().unwrap()].iter() {
            if let Some(b) = world.w.bodies.get_mut(bodies[part]) {
                b.apply_torque_impulse(t * 0.5 * dt, true);
            }
        }
    }

    /// Stay upright (Euphoria's stayUpright, its "cheat" torques): while it stands and steps, a world-frame spring and
    /// damper on the pelvis and the chest towards upright about the body's heading, capped at the assist's strength
    /// (scaled to the body: mass x length), weakened by the stagger. The muscles carry the posture; this holds the trunk
    /// up through what they cannot answer in time (a shove at the chest folds a trunk faster than the solver's few passes
    /// let its muscles brake it). Gone the moment it falls.
    fn stay_upright(&mut self, world: &mut World, plan: &BodyPlan, bodies: &[RigidBodyHandle], s: &Senses, dt: f32) {
        let cap = self.params.get(P::AssistUpright) * plan.scale_mass * plan.scale_len * self.balance.weak;
        if cap <= 0.0 {
            return;
        }
        let w = self.params.get(P::AssistRate) / plan.scale_time;
        let pelvis = plan.limbs.spine[0];
        let chest = *plan.limbs.spine.last().unwrap();
        // (the spring is sized by the inertia of everything above the legs about the pelvis, shared out to the two
        // parts it acts on; explicit on each, it stays stable: on the chest alone its rate is about 25 rad/s)
        let mut legs = 0u32;
        for l in plan.limbs.legs.iter() {
            for &k in l.iter() {
                legs |= 1 << k;
            }
        }
        let at = s.parts[pelvis].com;
        let (mut i_up, mut i_yaw) = (0.0f32, 0.0f32);
        for k in 0..s.n {
            if legs & (1 << k) == 0 {
                let ps = &s.parts[k];
                i_up += ps.inertia + ps.mass * (ps.com - at).length_squared();
                let d = ps.com - at;
                i_yaw += ps.inertia + ps.mass * (d.x * d.x + d.z * d.z);
            }
        }
        let turning = self.balance.stagger && self.params.get(P::StaggerTurn) > 0.0 && self.balance.urgency > 0.02;
        for (part, share) in [(pelvis, 0.4f32), (chest, 0.6)] {
            let ps = &s.parts[part];
            let up = ps.rot * Vector::Y;
            // (the turn that brings this part's up to the world's, and its turning; its own inertia sizes the spring, so
            // the explicit torque stays stable on it)
            let axis = up.cross(Vector::Y);
            let ang = axis.length().asin();
            let dir = if axis.length_squared() > 1e-10 { axis.normalize() } else { Vector::ZERO };
            let spin = ps.angvel - Vector::Y * ps.angvel.y;
            let i = i_up * share;
            let mut t = dir * (ang * i * w * w) - spin * (2.0 * i * w);
            // (staggering: turned towards where it goes, the way its balance faces, about the vertical: a planted foot's
            // hip twists only so far, and without it the body kept facing the way it was shoved from)
            if turning {
                let yaw_err = wrap(self.balance.heading - super::pose::heading_of(ps.rot));
                t.y += yaw_err * i_yaw * share * w * w - ps.angvel.y * 2.0 * i_yaw * share * w;
            }
            let t = t.clamp_length_max(cap * share);
            if let Some(b) = world.w.bodies.get_mut(bodies[part]) {
                b.apply_torque_impulse(t * dt, true);
            }
        }
    }

    /// Its simulation level this step, by what it is doing: extra solver passes and extra solver substeps for its parts.
    /// Catching itself (a shove taking its capture point near the edge of its feet, a foot swinging, a landing taken, a
    /// two-legged body only) the most; getting up its own; standing steady or lying still the least; anything else
    /// (settling, falling, in the air, writhing, an animal moving) between.
    pub fn level(&self, plan: &BodyPlan, s: &Senses) -> (u32, u32, u8) {
        let p = &self.params;
        let n = |k: P| p.get(k).max(0.0) as u32;
        let b = &self.balance;
        let catching = plan.kind == Kind::Biped
            && self.mode == Mode::Stand
            && (b.swing >= 0 || b.cp_in < (p.get(P::StepMargin) + 0.02) * plan.scale_len || xz(s.vel).length() > 0.3 || b.crouch > 0.01 * plan.scale_len);
        // (about to land: the legs take the landing at the catching level, from before they touch)
        let landing = self.mode == Mode::Air && s.landing > 0.0 && s.landing < p.get(P::LandTime);
        // (the whole-body solve's rounds: 0 is the solver's own, 3)
        match self.mode {
            Mode::GetUp => (n(P::GetUpPasses), n(P::GetUpSubsteps), 0),
            Mode::Move => (n(P::MovePasses), 0, p.get(P::MoveRounds).clamp(1.0, 3.0) as u8),
            _ if self.steady_for > 0.5 => (n(P::SteadyPasses), n(P::SteadySubsteps), 0),
            Mode::Ground | Mode::Limp if self.still_for > 0.2 => (n(P::SteadyPasses), n(P::SteadySubsteps), 0),
            _ if catching || landing => (n(P::ReactPasses), n(P::ReactSubsteps), 0),
            Mode::Stand => (n(P::MovingPasses), n(P::MovingSubsteps), 0),
            _ => (n(P::FallPasses), n(P::FallSubsteps), p.get(P::FallRounds).clamp(1.0, 3.0) as u8),
        }
    }

    /// what the page shows of this nervous system (REPORT floats)
    pub fn report(&self, s: &Senses) -> [f32; REPORT] {
        let pain = self.state.pain.iter().cloned().fold(0.0, f32::max);
        let threat = s.threat.map_or(-1.0, |t| t.ttc);
        let cp = self.balance.cp;
        [
            self.mode as u8 as f32,
            self.mode_t,
            cp.x,
            cp.y,
            self.balance.cp_in,
            self.balance.swing as f32,
            self.balance.steps as f32,
            self.state.conscious,
            self.state.arousal,
            pain,
            self.state.fatigue,
            threat,
            self.layers as f32,
            s.com.x,
            s.com.y,
            s.com.z,
            xz(s.vel).length(),
            s.tilt,
            self.orient,
            self.balance.weak,
        ]
    }
}

pub const REPORT: usize = 20;
/// the fastest landing (m/s down) the legs take in a crouch rather than giving way: about a 3.3 m drop
const LAND_MAX: f32 = 8.0;
#[inline]
fn wrap(a: f32) -> f32 {
    (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}

/// how hard a landing's sway is damped (1/s), scaled with the stay-upright assist
const LAND_DAMP: f32 = 6.0;
/// lying still this long (s) before getting up
const STILL_BEFORE_UP: f32 = 0.5;
/// a four-legged body tipped this far (rad), or sunk below bal.give_up_height, this long (s) is down
const SUNK_TILT: f32 = 0.6;
const SUNK_FOR: f32 = 0.8;
