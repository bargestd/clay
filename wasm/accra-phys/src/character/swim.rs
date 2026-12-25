//! A person in the water (Kobina, 24 Dec 2026: "swiming, resting pose standind under water on the bed or suspending in water with head above (treading
//! water), climbing a boat/canoe/jetski from water"; 25 Dec: "don't forget about diving into water"): docs/research/water-play/PLAN.md,
//! docs/worklog/swim-session.md.
//!
//! - **Wading** (`wade`): the walk goes on, slower the deeper, pushed by the water that runs past the legs, and knocked over by a breaker.
//! - **At the surface**: treading water, the breaststroke, the crawl with Shift. The body hangs from a point that floats (`p`): the clip says how high the
//!   water stands in its own metres (`line`), so the drawn body is in the drawn water, wave by wave.
//! - **Under it**: Z goes under, the way is the camera's, up and down too; Space comes up; nothing asked near the bed is standing on it. The breath lasts
//!   `swim.breath` s; without it they come up by themselves, and faint at last if they cannot.
//! - **Into it** (dive.rs) and **out of it** (edge.rs).
//!
//! What the water is comes from water.rs, once a person a step (`wet`), at the physics' own time.
//!
//! Cost: a person in the water: the water at their place, two or three rays, up to five clip samples, one pose. On land: one compare. Nothing allocated.
use super::*;
use crate::water::At;

// the water's clips, as src/game/water.ts CLIPS has them (kept in step)
pub const CRAWL: usize = 0;
pub const BREAST: usize = 1;
pub const UNDER: usize = 2;
pub const TREAD: usize = 3;
pub const STAND: usize = 4;
pub const FLOAT: usize = 5;
pub const HOLD: usize = 6;
pub const CLIMB: usize = 7;
pub const WADE: usize = 8;
pub const DIVE_IN: usize = 9;
pub const DIVE_RUN: usize = 10;
pub const JUMP_IN: usize = 11;
pub const CLIPS: usize = 12;

/// The water's clips by place (-1: none), and how high the water stands in each (m, the clip's own: its model stands on 0)
#[derive(Clone, Copy, Debug)]
pub struct Clips {
    pub at: [i32; CLIPS],
    pub line: [f32; CLIPS],
}
impl Default for Clips {
    fn default() -> Self {
        Clips { at: [-1; CLIPS], line: [0.86, 0.80, 9.0, 1.35, 9.0, 0.84, 1.6, 0.0, 0.0, 0.0, 0.0, 0.0] }
    }
}
impl Clips {
    pub fn get(&self, k: usize) -> Option<usize> {
        (self.at[k] >= 0).then_some(self.at[k] as usize)
    }
}

/// what is asked of who swims, this step
#[derive(Clone, Copy, Debug, Default)]
pub struct Ask {
    /// the camera's way (unit), and the keys along it and across it (-1 .. 1)
    pub view: Vector,
    pub ahead: f32,
    pub across: f32,
    pub fast: bool,
    pub slow: bool,
    /// Space, Z: held, and pressed this step
    pub up: bool,
    pub up_now: bool,
    pub down: bool,
    pub down_now: bool,
    /// there is somebody to ask (the player)
    pub on: bool,
}

#[derive(Clone, Copy, Debug)]
pub enum Doing {
    /// on land, or wading
    No,
    /// at the surface
    Swim,
    /// under it
    Under,
    /// on their feet on the bed, under it
    Stand,
    /// head first through the air (dive.rs)
    Dive(dive::Run),
    /// hands on an edge (edge.rs), and up over it: how far through (0 .. 1)
    Hold(edge::Edge),
    Climb(edge::Edge, f32),
}

/// something of a person that went into the water, for the splash of it (touch.rs): where (physics), how fast (m/s), how heavy (kg), how wide (m)
#[derive(Clone, Copy, Debug, Default)]
pub struct Mark {
    pub at: Vector,
    pub v: f32,
    pub mass: f32,
    pub wide: f32,
}

/// on the way to a craft: her slot, how long so far (s), where along her they make for (her axes, m) and whether that was looked at from near by
#[derive(Clone, Copy, Debug)]
pub struct Bound {
    pub slot: usize,
    pub t: f32,
    pub at: f32,
    pub near: bool,
}

#[derive(Clone, Copy, Debug)]
pub struct Swim {
    /// the water where they are (None: none), told before each step (Game::people_wet)
    pub wet: Option<At>,
    pub ask: Ask,
    pub doing: Doing,
    /// seconds of doing it
    pub t: f32,
    /// what floats (physics): at the surface its height is the water's; under it the hips themselves
    pub p: Vector,
    /// how they move of their own (m/s), and the water's own way they have taken up
    pub v: Vector,
    pub carried: Vector,
    /// the hips over `p`
    pub off: f32,
    /// how much of the pose is moving (1) or resting (0), fast, at the surface, stretched out as a diver's
    pub go: f32,
    pub fast: f32,
    pub top: f32,
    pub arrow: f32,
    /// the body's nose up (rad) and its roll
    pub pitch: f32,
    pub roll: f32,
    stroke: f32,
    laps: u32,
    rest: f32,
    /// the breath left (0 .. 1), how long it has been out (s), and how winded they came up (0 .. 1: taken by the stamina)
    pub breath: f32,
    out: f32,
    pub gasp: f32,
    /// the pose they came in with (`Character::from`) still showing: s left, of
    pub(super) mix: f32,
    pub(super) mix_len: f32,
    /// going under by itself yet (s), and coming up by itself when nothing is asked
    pub(super) duck: f32,
    pub auto: bool,
    /// the surface last step, how long it has been shallow, how long the breaker pressed (s), rolled over by one (0 .. 1)
    pub(super) was: f32,
    pub(super) shallow: f32,
    press: f32,
    pub tumble: f32,
    /// how long nothing has been asked of them at the face, s, and how far over onto their back they are (0 to 1)
    idle: f32,
    back: f32,
    /// how far back they lean as they hold on, rad: what they hold is higher than the clip's own edge
    pub(super) lean: f32,
    /// and how far off it their knees and elbows hold them, m
    pub(super) clear: f32,
    /// how far up a rock pushes them as they climb over it, so that no knee goes into it (m)
    pub(super) rise: f32,
    /// standing up out of the water: s left of it (stand_up)
    stood: f32,
    /// under it: how far the lowest of their knees, feet and hands hangs below the hips, as far as the stroke takes it
    hangs: f32,
    /// how high each foot was over the water a step ago (the crawl's kicks), and when the arm in the air last let a drop go
    kick: [f32; 2],
    drip: f32,
    /// a ragdoll's seconds in deep water
    pub soaked: f32,
    /// into a craft now: her slot (-1 none), taken by Game::people_board
    pub board: i32,
    /// the craft F was pressed at from the water
    pub bound: Option<Bound>,
    /// a jet ski near by: her body, where she is held at the stern and the way out from there (her axes), her slot
    pub stern: Option<(RigidBodyHandle, Vector, Vector, i32)>,
    /// how near the next ring from them is (0 to 1)
    ring: f32,
    pub marks: [Mark; 4],
    pub n_marks: usize,
    /// how many so far (for the checks)
    pub marked: u32,
}

impl Swim {
    pub fn new() -> Swim {
        Swim { wet: None, ask: Ask::default(), doing: Doing::No, t: 0.0, p: Vector::ZERO, v: Vector::ZERO, carried: Vector::ZERO, off: 0.0, go: 0.0, fast: 0.0, top: 1.0, arrow: 0.0,
            pitch: 0.0, roll: 0.0, stroke: 0.0, laps: 0, rest: 0.0, breath: 1.0, out: 0.0, gasp: 0.0, mix: 0.0, mix_len: 1.0, duck: 0.0, auto: false, was: f32::NAN, shallow: 0.0, press: 0.0,
            tumble: 0.0, idle: 0.0, back: 0.0, lean: 0.0, clear: 0.0, rise: 0.0, stood: 0.0, hangs: 0.0, kick: [0.0; 2], drip: 0.0, soaked: 0.0, board: -1, bound: None, stern: None, ring: 0.0, marks: [Mark::default(); 4], n_marks: 0, marked: 0 }
    }
    /// hanging by a craft's side
    pub fn on_rail(&self) -> bool {
        matches!(self.doing, Doing::Hold(e) if e.body.is_some())
    }
    /// the water has the whole body
    pub fn on(&self) -> bool {
        !matches!(self.doing, Doing::No)
    }
    pub fn mark(&mut self, at: Vector, v: f32, mass: f32, wide: f32) {
        if self.n_marks < self.marks.len() {
            self.marks[self.n_marks] = Mark { at, v, mass, wide };
            self.n_marks += 1;
            self.marked = self.marked.wrapping_add(1);
        }
    }
    /// what it is doing, for the snapshot and the checks: 0 nothing, 1 wading, 2 at the surface, 3 under it, 4 standing on the bed, 5 diving in, 6 holding
    /// on, 7 climbing out
    pub fn state(&self) -> i32 {
        match self.doing {
            Doing::No => self.wet.is_some() as i32,
            Doing::Swim => 2,
            Doing::Under => 3,
            Doing::Stand => 4,
            Doing::Dive(_) => 5,
            Doing::Hold(_) => 6,
            Doing::Climb(..) => 7,
        }
    }
    /// how hard they work at it: energy a second (below 0: it gives some back). None: not in the water
    pub fn effort(&self) -> Option<f32> {
        match self.doing {
            Doing::No | Doing::Dive(_) => None,
            Doing::Swim | Doing::Under => Some(self.go * (get(T::SwimCalmFor).max(10.0).recip() * (1.0 - self.fast) + self.fast / get(T::SwimFastFor).max(5.0)) - (1.0 - self.go) * 0.012),
            Doing::Stand | Doing::Hold(_) => Some(-0.02),
            Doing::Climb(..) => Some(0.03),
        }
    }
    pub fn shift(&mut self, d: Vector) {
        self.p += d;
        self.was += d.y;
        match &mut self.doing {
            Doing::Dive(r) => r.shift(d),
            Doing::Hold(e) | Doing::Climb(e, _) => e.shift(d),
            _ => {}
        }
    }
}

pub(super) fn smooth(x: f32) -> f32 {
    let x = x.clamp(0.0, 1.0);
    x * x * (3.0 - 2.0 * x)
}
pub(super) fn way(h: f32) -> Vector {
    Vector::new(h.sin(), 0.0, h.cos())
}
/// the shorter way round from `a` to `b`
pub(super) fn turn_to(a: f32, b: f32) -> f32 {
    (b - a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}
fn towards(x: f32, to: f32, by: f32) -> f32 {
    x + (to - x).clamp(-by, by)
}

/// how fast an arm or a leg turns about its joint at most (rad/s)
const LIMB: f32 = 24.0;
/// afloat from this much water over the feet; on their feet again in this little (m): swimming on, and resting
const AFLOAT: f32 = 1.45;
const AGROUND: f32 = 0.72;
const STAND_UP: f32 = 1.22;
/// one who asks to swims from this deep (Space, Z)
pub(super) const WAIST: f32 = 0.85;
/// the ball that keeps the hips out of things, how far the head and the hands are ahead lying down, and how thick they are (m)
const BALL: f32 = 0.26;
const AHEAD_LIES: f32 = 0.78;
/// treading water, in the crawl and swimming calmly they lie this much lower than the clips' own water line, m: seen in the sea, the shoulders and the whole back were
/// out of it (25 Dec 2026); and the crawl's feet hang this much, rad
const LOWER: [f32; 3] = [0.02, 0.07, 0.04];
const FEET_LOW: f32 = 0.07;
/// swimming calmly the chest is up and the face out of the water, looking ahead: the body slants this much, and the neck and the head are bent back as much
/// again, rad (the capture's swimmer puts the face in at every stroke, and here it never came out: seen on 25 Dec 2026)
const CALM_UP: f32 = 0.12;
const LOOKS_UP: f32 = 0.34;
/// and treading water, to look over it, each of neck and head
const REST_UP: f32 = 0.17;
/// in the crawl the face comes round to the side for air at every second stroke, under the arm in the air: from when to when of it, how far (rad)
const AIR: [f32; 2] = [0.14, 0.62];
const ROUND: f32 = 1.9;
/// a foot this near the water's face (its ankle, m) breaks it
const KICKS: f32 = -0.15;
/// how long they tread water before they lie back on it, s
const ON_BACK: f32 = 14.0;
const THICK: f32 = 0.15;
/// how far over the bed a knee's, foot's or hand's middle stays as they swim along it, m
const OFF_BED: f32 = 0.11;
/// and an ankle's as they stand on it
const ON_BED: f32 = 0.09;
/// ... and how fast it lifts them at most (m/s): as fast as legs straighten under one who gets up, or their feet were in the bed till the hips had followed
const PUSH: f32 = 3.0;
/// the hips this far under the surface are at it
const NEAR_TOP: f32 = 0.46;
/// and this deep they lie upright, treading (m over it)
const UPRIGHT: f32 = -0.42;
/// without a breath for this long they faint (s)
const FAINT: f32 = 9.0;

pub(super) const WORLD: u32 = G_GROUND | G_BUILDING | G_PROP | G_VEHICLE | G_TRAFFIC;

impl Character {
    /// how much taller than the rig their own legs are
    pub(super) fn tall(&self, anim: &Anim) -> f32 {
        anim.heads[self.skel.min(anim.heads.len() - 1)][HIPS].y / anim.heads[0][HIPS].y
    }
    /// the water over the feet (m), wading or falling into it
    pub fn wet_to(&self) -> f32 {
        self.swim.wet.map_or(0.0, |a| (a.level - self.pos.y).min(a.depth()).max(0.0))
    }

    /// Whether the water has them now, on their feet until this step: called each step on land, wading, falling
    pub(super) fn swims(&mut self, anim: &Anim) -> bool {
        if self.swim.on() {
            return true;
        }
        let Some(a) = self.swim.wet else { self.swim.press = 0.0; return false };
        let over = a.level - self.pos.y;
        if over < 0.6 {
            return false;
        }
        let deep = a.depth();
        // (fallen in: on under the surface as they came)
        if !self.grounded && self.vel.y < -1.2 && deep > 1.3 && over > 0.7 {
            let v = self.vel;
            self.swim.mark(Vector::new(self.pos.x, a.level, self.pos.z), v.length(), 70.0, 0.27);
            self.begin(anim, Doing::Under);
            self.swim.v = v;
            self.swim.auto = true;
            return true;
        }
        if over > AFLOAT.min(deep) && deep > AFLOAT {
            // (deep under it already, out of a car that sank: up by themselves)
            let sunk = over > 2.1;
            self.begin(anim, if sunk { Doing::Under } else { Doing::Swim });
            self.swim.auto = sunk;
            return true;
        }
        false
    }

    /// into the water from what they were doing: the pose they were drawn in gives way to the water's
    pub(super) fn begin(&mut self, anim: &Anim, doing: Doing) {
        let hips = self.hips();
        // (as they were drawn: arms laid on something, or held up out of the water, are in no clip)
        self.local = self.drawn();
        self.from = self.local;
        self.from.rot[HIPS] = (Rotation::from_rotation_y(turn_to(self.heading, self.yaw)) * self.from.rot[HIPS]).normalize();
        self.gesture = None;
        self.queued = None;
        self.trav_stop();
        self.leap = None;
        self.air = 0.0;
        self.fall_v = 0.0;
        self.land = -1.0;
        self.jumped = false;
        self.crawl = false;
        self.fours = 0.0;
        self.ease = 0.0;
        let k = self.tall(anim);
        let top = matches!(doing, Doing::Swim);
        let s = &mut self.swim;
        let was_on = s.on();
        s.doing = doing;
        s.t = 0.0;
        s.mix = 0.5;
        s.mix_len = 0.5;
        s.stood = 0.0;
        if !was_on {
            s.v = Vector::new(self.vel.x, 0.0, self.vel.z) * 0.7;
            s.carried = Vector::ZERO;
            (s.go, s.fast, s.arrow, s.pitch, s.roll) = (0.0, 0.0, 0.0, 0.0, 0.0);
            s.top = top as u32 as f32;
            s.off = if top { UPRIGHT * k } else { 0.0 };
            s.was = f32::NAN;
        } else if let (true, Some(a)) = (top, s.wet) {
            // (let go of an edge or a rail, under water to the chin or hanging out of it)
            s.off = (hips.y - a.level).clamp(-0.9, 0.3);
        }
        s.p = hips - Vector::Y * s.off;
        s.auto = false;
        s.duck = 0.0;
        s.shallow = 0.0;
    }

    /// Out of it, onto their feet on `floor` (physics y), from the pose they are drawn in
    pub(super) fn on_feet(&mut self, ph: &mut Phys, anim: &Anim, at: Vector, long: f32) {
        let hips = self.hips();
        let skel = self.skel.min(anim.heads.len() - 1);
        let k = self.tall(anim);
        let turn = Rotation::from_rotation_y(self.heading).inverse();
        let mut l = self.local;
        l.rot[HIPS] = (turn * Rotation::from_rotation_y(self.yaw) * l.rot[HIPS]).normalize();
        l.hips = anim.heads[0][HIPS] + (turn * (hips - at) - anim.heads[skel][HIPS]) / k;
        self.from = l;
        self.ease = long;
        self.ease_len = long;
        let v = self.swim.v + self.swim.carried;
        self.vel = Vector::new(v.x, 0.0, v.z).clamp_length_max(1.5);
        self.pos = at;
        self.root = at;
        self.pace = 0.0;
        self.grounded = true;
        self.lift = 0.0;
        self.foot_at = [None; 2];
        self.foot_g = [at.y; 2];
        self.land_g = [at.y; 2];
        self.ik_w = 0.0;
        self.swim.doing = Doing::No;
        self.swim.stood = long + 0.15;
        // (drawn as they were, about their feet now)
        self.local = l;
        self.yaw = self.heading;
        anim.fk(&self.local, self.skel, &mut self.pose);
        self.place_body(ph);
    }

    /// the water lets go of them (seated, knocked down)
    pub fn dry(&mut self) {
        self.swim.doing = Doing::No;
        self.swim.t = 0.0;
        self.swim.soaked = 0.0;
        self.swim.tumble = 0.0;
        self.swim.press = 0.0;
    }

    pub(super) fn place_body(&mut self, ph: &mut Phys) {
        if let Some(b) = ph.w.bodies.get_mut(self.body) {
            b.set_next_kinematic_translation(self.pos + Vector::new(0.0, HALF + RADIUS, 0.0));
        }
    }

    /// Drawn in `l`, the whole turned as `turn` (the model's axes in the world), its hips at `hips`
    pub(super) fn hang(&mut self, ph: &mut Phys, anim: &Anim, l: &Local, turn: Rotation, hips: Vector) {
        let about = Rotation::from_rotation_y(self.heading);
        let was = self.local;
        self.local = *l;
        self.local.rot[HIPS] = (about.inverse() * turn * l.rot[HIPS]).normalize();
        if self.swim.mix > 0.0 {
            self.swim.mix -= DT;
            let w = smooth(1.0 - self.swim.mix / self.swim.mix_len);
            let mut f = self.from;
            blend(&mut f, &self.local, w);
            self.local = f;
        }
        // (no limb faster than one goes: half way between two poses whose arms lie opposite ways the blend goes over from one way round to
        // the other in a step, and with it an arm half round)
        if !self.cut {
            for b in UARM_L..NB {
                let (q, to) = (was.rot[b], self.local.rot[b]);
                let far = q.angle_between(to);
                if far > LIMB * DT {
                    self.local.rot[b] = q.slerp(to, LIMB * DT / far).normalize();
                }
            }
        }
        self.breathe();
        anim.fk(&self.local, self.skel, &mut self.pose);
        self.yaw = self.heading;
        self.root = hips - about * self.pose.pos[HIPS];
        // (their feet, for whoever asks where they are: as if they stood)
        self.pos = hips - Vector::Y * 0.95 * self.tall(anim);
        self.vel = self.swim.v + self.swim.carried;
        self.grounded = false;
        self.air = 0.0;
        self.fall_v = 0.0;
        self.pace = 0.0;
        self.place_body(ph);
    }

    /// the hips' ball from `at` by `by`, sliding along what is in the way: how far it went
    pub(super) fn slide(&self, ph: &Phys, at: Vector, by: Vector) -> Vector {
        let ctrl = KinematicCharacterController { up: Vector::Y, offset: CharacterLength::Absolute(0.02), slide: true, autostep: None, snap_to_ground: None,
            max_slope_climb_angle: 80f32.to_radians(), min_slope_slide_angle: 85f32.to_radians(), ..KinematicCharacterController::default() };
        let f = QueryFilter::default().exclude_rigid_body(self.body).exclude_sensors().groups(groups(G_ALL, WORLD));
        let qp = ph.w.query_pipeline_with_filter(f);
        ctrl.move_shape(DT, &qp, &Ball::new(BALL), &Pose3::from_translation(at), by, |_| {}).translation
    }
    /// out of a hull or a car that came onto them: which way, and how far (m)
    fn shoved_by(&self, ph: &Phys, at: Vector) -> Vector {
        let f = QueryFilter::default().exclude_sensors().groups(groups(G_ALL, G_VEHICLE | G_TRAFFIC));
        let (ball, pose) = (Ball::new(BALL), Pose3::from_translation(at));
        let mut out = Vector::ZERO;
        for (_, c) in ph.w.query_pipeline_with_filter(f).intersect_shape(pose, &ball) {
            if let Ok(Some(k)) = rapier3d::parry::query::contact(c.position(), c.shape(), &pose, &ball, 0.02) {
                if k.dist < 0.0 {
                    out += k.normal1 * -k.dist;
                }
            }
        }
        out.clamp_length_max(0.1)
    }
    /// what is under `at` within `far` (physics y), whatever it is
    pub(super) fn floor(&self, ph: &Phys, at: Vector, far: f32) -> Option<f32> {
        let f = QueryFilter::default().exclude_rigid_body(self.body).exclude_sensors().groups(groups(G_ALL, WORLD));
        ph.w.cast_ray(&Ray::new(at, -Vector::Y), far, true, f).map(|(_, t)| at.y - t)
    }

    /// One step in the water: of the whole body
    pub(super) fn swim_step(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits, want: Vector) {
        self.swim.t += DT;
        match self.swim.doing {
            Doing::Dive(r) => return self.diving(ph, anim, g, r),
            Doing::Hold(e) => return self.holding(ph, anim, g, e, want),
            Doing::Climb(e, u) => return self.climbing(ph, anim, g, e, u),
            _ => {}
        }
        let k = self.tall(anim);
        let s = self.swim;
        let ask = s.ask;
        let Some(a) = s.wet else {
            // (no water here any more: down onto what is there)
            let hips = self.hips();
            let y = self.floor(ph, hips, 1.6).unwrap_or(hips.y - 0.95 * k);
            return self.on_feet(ph, anim, Vector::new(hips.x, y, hips.z), 0.35);
        };
        let hips = s.p + Vector::Y * s.off;
        let floor = self.floor(ph, hips, 4.0).unwrap_or(a.bed).max(a.bed - 0.3);
        let deep = a.level - floor;
        // ---- what is asked
        let flat = Vector::new(want.x, 0.0, want.z);
        let asks = flat.length() > 0.15;
        let flat = flat.normalize_or_zero();
        let mut doing = s.doing;
        let empty = s.breath <= 0.0;
        // (at the surface: under by Z, out by Space where there is an edge)
        if matches!(doing, Doing::Swim) {
            if ask.down_now && deep > 1.0 {
                doing = Doing::Under;
                self.swim.duck = 0.85;
                self.swim.t = 0.0;
                self.swim.auto = false;
                let ahead = way(self.heading) * s.v.dot(way(self.heading)).max(0.9);
                self.swim.v = ahead + Vector::Y * -0.9;
                self.swim.mark(Vector::new(s.p.x, a.level, s.p.z), 1.6, 22.0, 0.3);
            } else if (ask.up_now || (asks && s.t > 0.4)) && !(s.tumble > 0.3) {
                let dir = if asks { flat } else { way(self.heading) };
                if let Some(e) = self.find_edge(ph, hips, dir, a.level).or_else(|| self.her_stern(ph, hips, dir)) {
                    // (Space takes hold and climbs at once; swum up against, they hold on)
                    let near = e.gap < 1.05;
                    if ask.up_now || (near && e.face > 0.6) {
                        self.hold_on(anim, e, ask.up_now);
                        return self.holding(ph, anim, g, e, want);
                    }
                }
            }
        }
        // under it the way is the camera's, up and down too
        let side = ask.view.cross(Vector::Y).normalize_or_zero();
        let mut way3 = if ask.on { ask.view * ask.ahead + side * ask.across } else { flat * asks as u32 as f32 };
        way3 += Vector::Y * (ask.up as u32 as f32 - ask.down as u32 as f32) * 0.9;
        let mut asks3 = way3.length() > 0.15;
        way3 = way3.normalize_or_zero();
        // (coming up by themselves they go on coming up, whichever way they swim, until they go down again on purpose or are up)
        if s.auto && ask.down {
            self.swim.auto = false;
        } else if s.auto && asks3 {
            way3 = (way3.with_y(0.0) * 0.7 + Vector::Y).normalize();
        }
        if s.duck > 0.0 {
            self.swim.duck -= DT;
            way3 = (way(self.heading) * 0.55 - Vector::Y).normalize();
            asks3 = true;
        } else if empty {
            way3 = (way3.with_y(0.0) * 0.3 + Vector::Y).normalize();
            asks3 = true;
        }
        let under = matches!(doing, Doing::Under);
        if matches!(doing, Doing::Stand) && (asks3 && !(ask.down && way3.y < -0.5) || s.breath < 0.12) {
            doing = Doing::Under;
            self.swim.t = 0.0;
            self.swim.v += Vector::Y * 1.0 + way3 * 0.4;
            self.swim.auto = s.breath < 0.12;
        }
        // ---- how fast, and which way they face
        let fast = ask.fast && !empty;
        let pace = if fast { get(T::SwimFast) } else if ask.slow { get(T::SwimSlow) } else { get(T::SwimCalm) };
        let pace = if under { pace * get(T::SwimUnder) } else { pace };
        let go = if under { asks3 } else { asks };
        let face = if under { way3.with_y(0.0) } else { flat };
        let mut turned = 0.0;
        if go && face.length() > 0.25 && s.duck <= 0.0 {
            let d = turn_to(self.heading, face.x.atan2(face.z));
            let most = if s.go < 0.4 { 3.4 } else if fast { 1.9 } else { 2.4 };
            turned = (d * 4.0).clamp(-most, most);
            self.heading += turned * DT;
        }
        let ahead = way(self.heading);
        // ---- how they move
        let mut v = s.v;
        let rate = |to: Vector, v: Vector| if to.length() > v.length() { 2.0 } else { 1.1 };
        let lev_v = if s.was.is_finite() { ((a.level - s.was) / DT).clamp(-4.0, 4.0) } else { 0.0 };
        self.swim.was = a.level;
        match doing {
            Doing::Swim => {
                // (a breaststroke is a push and a glide; the crawl pulls all the time)
                let beat = 1.0 + (1.0 - s.fast) * 0.22 * (std::f32::consts::TAU * s.stroke).sin();
                let to = if asks { ahead * pace * beat * flat.dot(ahead).max(0.0).powi(2) } else { Vector::ZERO };
                let h = Vector::new(v.x, 0.0, v.z);
                let h = h + (to - h) * (rate(to, h) * DT);
                // (the water lifts them: a stiff float, a little late on a steep face, pressed down by a breaker)
                let to_y = a.level - 0.32 * s.tumble;
                let vy = v.y + (60.0 * (to_y - s.p.y) - 14.0 * (v.y - lev_v)) * DT;
                v = Vector::new(h.x, vy.clamp(-6.0, 6.0), h.z);
            }
            Doing::Stand => {
                let to = Vector::Y * (floor + 0.905 * k - hips.y) * 4.0;
                v += (to - v) * (4.0 * DT).min(1.0);
            }
            _ => {
                let to = if asks3 { way3 * pace } else if s.auto { Vector::Y * 1.05 } else { Vector::Y * 0.10 };
                let speed = v.length();
                // (faster than they swim, the water takes it: a body stretched out goes far, one that fell in feet first stops)
                if speed > pace.max(1.0) {
                    let long = 0.95 + 1.7 * s.arrow.max(s.go * 0.6);
                    v -= v * (speed / long * DT).min(0.5);
                    // (a diver's nose comes up by itself, the sooner the nearer the bed)
                    if s.arrow > 0.2 && v.y < 0.0 {
                        let near = ((hips.y - floor) / 1.6).clamp(0.12, 1.0);
                        let lift = -v.y * (1.5 / near * DT).min(0.5);
                        v += Vector::Y * lift + ahead * lift * 0.55;
                    }
                }
                v += (to - v) * (if asks3 { 2.2 } else { 1.5 } * (1.0 - 0.8 * s.arrow) * DT).min(1.0);
            }
        }
        // the water's own way, less of it the deeper under the surface
        let sunk = (a.level - hips.y - 0.5).max(0.0);
        let hold = match doing { Doing::Stand => 0.12, _ => 1.0 };
        let flow = a.flow() * (-(sunk / 1.2)).exp() * hold;
        self.swim.carried += (flow - s.carried) * (3.0 * DT);
        // ---- moved, along what is in the way
        let mut hips = hips;
        // (under the bed itself, which came in over them: up through it)
        if hips.y < floor - 0.02 && floor - hips.y < 4.0 {
            hips.y = (hips.y + 3.0 * DT).min(floor + 0.1);
            v.y = v.y.max(0.0);
        }
        // (nor so low that a kick's shins go into it, or the legs of one who gets up onto their feet: the hips alone were kept off it, 25 Dec 2026)
        let stands = matches!(doing, Doing::Stand);
        let low = floor + s.hangs + if stands { ON_BED } else { OFF_BED } - hips.y;
        if (under || stands) && low > 0.0 {
            hips += self.slide(ph, hips, Vector::Y * low.min(PUSH * DT));
            v.y = v.y.max(0.0);
        }
        hips += self.shoved_by(ph, hips);
        hips += self.slide(ph, hips, (v + self.swim.carried) * DT);
        // (the head and the hands ahead of them do not go into a wall)
        let lies = s.go.max(s.arrow);
        let nose = Rotation::from_rotation_y(self.heading) * Rotation::from_rotation_x(-self.swim.pitch) * Vector::Z;
        let reach = AHEAD_LIES * lies * k;
        if reach > 0.2 {
            let f = QueryFilter::default().exclude_rigid_body(self.body).exclude_sensors().groups(groups(G_ALL, WORLD));
            let o = ShapeCastOptions { max_time_of_impact: reach, target_distance: 0.0, stop_at_penetration: true, compute_impact_geometry_on_penetration: false };
            if let Some((_, hit)) = ph.w.cast_shape(&Pose3::from_translation(hips), nose, &Ball::new(THICK), o, f) {
                let back = (reach - hit.time_of_impact) * (10.0 * DT);
                hips += self.slide(ph, hips, nose * -back);
                let into = v.dot(nose).max(0.0);
                v -= nose * into * (8.0 * DT).min(1.0);
            }
        }
        // ---- in what state that leaves them
        let head_under = a.level - hips.y;
        let mut up = false;
        if matches!(doing, Doing::Under) && self.swim.duck <= 0.0 {
            if head_under < NEAR_TOP && v.y > -0.15 && !ask.down {
                doing = Doing::Swim;
                self.swim.t = 0.0;
                // (from here on `p` is the water's face and `off` how far under it the hips lie. Left as they were, the float drew the hips up to the
                // face first and the body sank to its own depth after: thrown out of the water to the ribs, hands and all, 25 Dec 2026)
                up = true;
                if v.y > 0.7 {
                    self.swim.mark(Vector::new(hips.x, a.level, hips.z), v.y.min(2.5), 18.0, 0.25);
                }
            } else if !asks3 && !s.auto && s.arrow < 0.3 && deep > 1.5 && hips.y - floor < 1.15 * k && s.breath > 0.2 {
                doing = Doing::Stand;
                self.swim.t = 0.0;
            } else if ask.down && way3.y < -0.8 && deep > 1.5 && hips.y - floor < 0.98 * k {
                doing = Doing::Stand;
                self.swim.t = 0.0;
            }
        }
        let shallow = deep < AGROUND || (deep < STAND_UP && !(asks || under && asks3));
        self.swim.shallow = if shallow { s.shallow + DT } else { 0.0 };
        if self.swim.shallow > 0.3 && !matches!(doing, Doing::Dive(_)) {
            self.swim.v = v;
            return self.on_feet(ph, anim, Vector::new(hips.x, floor, hips.z), 0.75);
        }
        // a breaker on them: rolled over, and carried
        let hit = a.broken > 0.5 && a.surf > 0.45 && !under;
        self.swim.tumble = towards(s.tumble, hit as u32 as f32, DT * if hit { 3.0 } else { 0.9 });
        // long at rest: onto their back, over every swell; anything asked, or a wave breaking, and they are up again
        let rests = matches!(doing, Doing::Swim) && !asks && !ask.up && !ask.down && !hit && self.swim.tumble < 0.05 && a.broken < 0.3 && s.breath > 0.95;
        self.swim.idle = if rests { s.idle + DT } else { 0.0 };
        self.swim.back = towards(s.back, (self.swim.idle > ON_BACK && g.moves.water.at[FLOAT] >= 0) as u32 as f32, DT / if rests { 2.4 } else { 0.8 });
        // ---- the breath
        let breathes = matches!(doing, Doing::Swim);
        if breathes {
            if s.breath < 0.5 && s.out >= 0.0 && s.t < DT * 1.5 {
                self.swim.gasp = 1.0 - s.breath;
            }
            self.swim.breath = (s.breath + DT / 3.5).min(1.0);
            self.swim.out = 0.0;
        } else {
            let work = if matches!(doing, Doing::Stand) { 0.7 } else if fast && asks3 { 1.8 } else { 1.0 };
            self.swim.breath = (s.breath - DT * work / get(T::SwimBreath).max(3.0)).max(0.0);
            self.swim.out = if self.swim.breath <= 0.0 { s.out + DT } else { 0.0 };
            if self.swim.out > FAINT {
                // (nowhere to come up: they faint, and what floats comes up)
                self.swim.breath = 0.4;
                self.swim.v = v;
                self.vel = v;
                self.knock(ph, anim, Vector::ZERO, Vector::Y * 0.4);
                return;
            }
        }
        // ---- drawn
        self.swim.doing = doing;
        self.swim.v = v;
        let top = matches!(doing, Doing::Swim);
        // (coming up by themselves they swim up; stood still they rose like a post)
        // (and the last metre and a half of it they glide, treading already: at a stroke's start both hands came out of the water before the head)
        let nears = !top && !matches!(doing, Doing::Stand) && s.arrow < 0.1 && v.y > 0.4 && v.y > 1.5 * v.with_y(0.0).length() && a.level - hips.y < NEAR_TOP + 1.5 * v.y;
        let moving = if top { asks } else { !nears && ((asks3 || self.swim.auto) && !matches!(doing, Doing::Stand) || (v.length() > 1.1 && s.arrow > 0.1)) };
        self.swim.top = towards(s.top, (top || nears) as u32 as f32, DT / 0.45);
        // (off their back first, upright, and then into the stroke)
        self.swim.go = towards(s.go, (moving && s.back < 0.25) as u32 as f32, DT / if moving { 0.6 } else { 0.85 });
        self.swim.fast = towards(s.fast, (fast && moving) as u32 as f32, DT / 0.6);
        self.swim.arrow = if under || matches!(doing, Doing::Under) { s.arrow.min(((v.length() - 1.0) / 1.6).clamp(0.0, 1.0)) } else { towards(s.arrow, 0.0, DT / 0.3) };
        // the nose along the way they go under water, along the water's own slope at its face
        let want_pitch = if top { -((a.slope_x * ahead.x + a.slope_z * ahead.z).atan() * -0.8) * self.swim.go + (FEET_LOW * s.fast + CALM_UP * (1.0 - s.fast)) * s.go } else { v.y.atan2(v.with_y(0.0).length().max(0.12)).clamp(-1.35, 1.35) * self.swim.go.max(self.swim.arrow) };
        self.swim.pitch = towards(s.pitch, want_pitch, 2.8 * DT);
        let rolled = if hit { (s.t * 5.0).sin() * 0.5 * self.swim.tumble } else { 0.0 };
        self.swim.roll += (-turned * 0.16 * self.swim.go + rolled - s.roll) * (4.0 * DT);
        let (l, over) = self.water_pose(anim, g, v.with_y(if top { 0.0 } else { v.y }).length());
        // (and going under, or up, the hips are where they were: what changes is what they are told from)
        let was = if up { hips.y - a.level } else if top { s.off } else { 0.0 };
        // (a stroke's own depth is a lying body's: upright still, as they come up out of the deep, they hang as deep as one who treads)
        let to = if top { (over + (UPRIGHT - over).min(0.0) * self.swim.pitch.sin().max(0.0)) * k } else { 0.0 };
        self.swim.off = was + (to - was) * (7.0 * DT).min(1.0);
        self.swim.p = hips - Vector::Y * was;
        let hips = self.swim.p + Vector::Y * self.swim.off;
        let turn = Rotation::from_rotation_y(self.heading) * Rotation::from_rotation_x(-self.swim.pitch) * Rotation::from_rotation_z(self.swim.roll);
        self.hang(ph, anim, &l, turn, hips);
        let deep = [SHIN_L, SHIN_R, FOOT_L, FOOT_R, HAND_L, HAND_R].into_iter().fold(f32::INFINITY, |d, b| d.min(self.pose.pos[b].y));
        // (as far as the last strokes took it: from step to step they would bob over the bed with each kick)
        let deep = self.pose.pos[HIPS].y - deep;
        self.swim.hangs = match doing { Doing::Under => deep.max(s.hangs - 0.15 * DT), Doing::Stand => deep, _ => 0.0 };
        // a hand of the crawl into the water, each side in turn
        if top && self.swim.fast > 0.5 && self.swim.go > 0.7 {
            for (h, at) in [(HAND_L, 0.02f32), (HAND_R, 0.52)] {
                if s.stroke < at && self.swim.stroke >= at {
                    let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[h];
                    self.swim.mark(Vector::new(p.x, a.level, p.z), 2.2, 0.8, 0.07);
                }
                // (the other arm, in the air, lets its water go)
                let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[h];
                if p.y > a.level + 0.05 {
                    self.swim.drip += DT * 11.0;
                    if self.swim.drip >= 1.0 {
                        self.swim.drip = 0.0;
                        self.swim.mark(Vector::new(p.x, a.level, p.z), 1.4, 0.04, 0.03);
                    }
                }
            }
            // each kick that comes up to the water's face throws white off it
            for (i, b) in [FOOT_L, FOOT_R].into_iter().enumerate() {
                let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[b];
                let up = p.y - a.level;
                if self.swim.kick[i] < KICKS && up >= KICKS {
                    self.swim.mark(Vector::new(p.x, a.level, p.z), 2.4, 1.9, 0.1);
                }
                self.swim.kick[i] = up;
            }
        }
    }

    /// The pose of what they do in the water, and how far its hips are over the water's face (the rig's metres)
    fn water_pose(&mut self, anim: &Anim, g: &Gaits, speed: f32) -> (Local, f32) {
        let w = g.moves.water;
        let s = &mut self.swim;
        let len = |c: Option<usize>, d: f32| c.and_then(|c| anim.clips.get(c)).map_or(d, |c| c.len.max(1) as f32 / 30.0);
        let long = |c: Option<usize>, d: f32| c.and_then(|c| anim.clips.get(c)).map(|c| c.stride).filter(|s| *s > 0.2).unwrap_or(d);
        // (the strokes as fast as the water goes by, never slower than a lazy one)
        let (b, c) = (long(w.get(BREAST), 1.0), long(w.get(CRAWL), 1.75));
        let (rb, rc) = ((speed / b).clamp(0.35, 1.15), (speed / c).clamp(0.5, 1.25));
        let on = s.stroke + DT * (rb + (rc - rb) * s.fast);
        s.laps = s.laps.wrapping_add((on >= 1.0) as u32);
        s.stroke = on.fract();
        s.rest = (s.rest + DT / len(w.get(TREAD), 3.0)).fract();
        let go = smooth(s.go);
        let (fast, top, arrow) = (smooth(s.fast), smooth(s.top), smooth(s.arrow));
        let mut out = Local::default();
        let mut over = 0.0;
        // resting: treading water at its face, standing or hanging under it
        if go < 1.0 {
            let mut one = Local::default();
            let mut two = Local::default();
            if top > 0.0 {
                sample(anim, w.get(TREAD), s.rest, &mut one, tread);
                // (its clip looks down at the water before them: with a swell under the chin the mouth was in it)
                for b in [NECK, HEAD] {
                    one.rot[b] = (X(-REST_UP) * one.rot[b]).normalize();
                }
                over = one.hips.y - w.line[TREAD] - LOWER[0];
                // (long at rest in calm water, over onto their back)
                if s.back > 0.0 {
                    let u = (s.t / len(w.get(FLOAT), 5.0)).fract();
                    sample(anim, w.get(FLOAT), u, &mut two, tread);
                    let b = smooth(s.back);
                    over += (two.hips.y - w.line[FLOAT] - over) * b;
                    blend(&mut one, &two, b);
                }
            }
            if top < 1.0 {
                let u = (s.t / len(w.get(STAND), 5.0)).fract();
                sample(anim, w.get(STAND), u, &mut two, stand);
                blend(&mut two, &one, top);
                one = two;
            }
            out = one;
        }
        if go > 0.0 {
            let mut one = Local::default();
            let mut two = Local::default();
            let mut line = 0.0;
            if top > 0.0 {
                if fast < 1.0 {
                    sample(anim, w.get(BREAST), s.stroke, &mut one, breast);
                    for b in [NECK, HEAD] {
                        one.rot[b] = (X(-LOOKS_UP) * one.rot[b]).normalize();
                    }
                    line = one.hips.y - w.line[BREAST] - LOWER[2];
                }
                if fast > 0.0 {
                    sample(anim, w.get(CRAWL), s.stroke, &mut two, crawl);
                    let u = (s.stroke - AIR[0]) / (AIR[1] - AIR[0]);
                    if s.laps % 2 == 0 && u > 0.0 && u < 1.0 {
                        let by = (smooth(u * 3.0) * smooth((1.0 - u) * 3.0)) * ROUND;
                        // (the trunk rolls with it, and the head comes back a little)
                        for (b, share, back) in [(SPINE, 0.16, 0.0), (CHEST, 0.2, 0.0), (NECK, 0.3, 0.14), (HEAD, 0.34, 0.14)] {
                            two.rot[b] = (Rotation::from_rotation_y(-by * share) * X(-by * back) * two.rot[b]).normalize();
                        }
                    }
                    let l2 = two.hips.y - w.line[CRAWL] - LOWER[1];
                    if fast < 1.0 { blend(&mut one, &two, fast) } else { one = two }
                    line += (l2 - line) * fast;
                }
            }
            if top < 1.0 {
                sample(anim, w.get(UNDER), s.stroke, &mut two, breast);
                if top > 0.0 { blend(&mut two, &one, top) }
                one = two;
            }
            if go < 1.0 { blend(&mut out, &one, go) } else { out = one }
            over += (line - over) * go;
        }
        if arrow > 0.0 {
            let mut one = Local::default();
            dive::arrow(&mut one, 0.0);
            // (stretched out along the way it goes, not upright)
            one.rot[HIPS] = Rotation::from_rotation_x(std::f32::consts::FRAC_PI_2);
            blend(&mut out, &one, arrow);
        }
        (out, over)
    }

    /// The rings that leave them as they lie, swim and wade in it, by how fast it goes past them; what runs off them as they climb out; every step
    pub fn ripples(&mut self) {
        let Some(a) = self.swim.wet else { return };
        let (way, every) = (self.vel - a.flow(), |v: f32| DT * (0.7 + v.min(3.0) * 1.6));
        let past = way.with_y(0.0).length();
        let (at, v, mass, wide, more) = match self.swim.doing {
            Doing::Swim | Doing::Hold(_) => (self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[CHEST], 0.5 + 0.3 * past, 3.0, 0.34, every(past)),
            // (by the trunk, once it is in: the shins are the feet's own marks)
            Doing::No if self.state == State::Animated && self.wet_to() > 0.75 => (self.pos, 0.3 + 0.3 * past, 3.0, 0.32, every(past) - DT * 0.5),
            Doing::Climb(..) => (self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[HIPS], 1.6, 0.05, 0.03, DT * 9.0),
            _ => return,
        };
        self.swim.ring += more;
        if self.swim.ring >= 1.0 {
            self.swim.ring -= 1.0;
            // (a little to one side and the other, or they ring one place)
            let off = (self.swim.t * 37.0).sin() * 0.12;
            self.swim.mark(Vector::new(at.x + off, a.level, at.z - off), v, mass, wide);
        }
    }

    /// Wading: what is asked of the walk in this much water, and what the water does to them. `carry`: a step's own way besides (m)
    pub(super) fn wade(&mut self, ph: &mut Phys, anim: &Anim, want: Vector, carry: Vector) -> (Vector, Vector) {
        let Some(a) = self.swim.wet else { return (want, carry) };
        let deep = self.wet_to();
        if deep < 0.04 || self.state != State::Animated {
            return (want, carry);
        }
        // (a walk through it: the ankles nothing, the knees a brisk walk, the waist a slow one, the chest hardly)
        let most = {
            const AT: [[f32; 2]; 6] = [[0.0, 9.0], [0.15, 4.6], [0.45, 2.3], [0.9, 1.15], [1.3, 0.7], [2.0, 0.6]];
            let i = AT.iter().rposition(|p| p[0] <= deep).unwrap_or(0).min(AT.len() - 2);
            let u = ((deep - AT[i][0]) / (AT[i + 1][0] - AT[i][0])).clamp(0.0, 1.0);
            AT[i][1] + (AT[i + 1][1] - AT[i][1]) * u
        } * get(T::WadePace);
        let want = want.clamp_length_max(most);
        // the water past the legs: what it presses with, less what the feet hold
        let flow = a.flow();
        let past = flow - Vector::new(self.vel.x, 0.0, self.vel.z);
        let push = past.length() * (deep / 1.1).min(1.0) - 0.35;
        let push = if push > 0.0 { past.normalize_or_zero() * push.min(3.0) * 0.75 } else { Vector::ZERO };
        // over with them: a breaker's white water, fast enough and deep enough; who faces it stands longer
        let braced = way(self.heading).dot(-flow.normalize_or_zero()) > 0.55;
        let blow = a.broken * past.length_squared() * deep.min(1.1) * if braced { 0.62 } else { 1.0 };
        self.swim.press = if blow > get(T::WadeKnock) && self.gesture.as_ref().is_none_or(|g| !g.mv.whole) { self.swim.press + DT } else { (self.swim.press - DT).max(0.0) };
        if self.swim.press > 0.07 {
            self.swim.press = 0.0;
            self.swim.mark(Vector::new(self.pos.x, a.level, self.pos.z), 2.4, 40.0, 0.4);
            self.knock(ph, anim, Vector::ZERO, flow * 0.7 + Vector::Y * 0.6);
            if let Some(r) = self.ragdoll.as_mut() {
                r.fall_now();
            }
        }
        (want, carry + push * DT)
    }

    /// Standing up out of the stroke their hips start 0.2 m over their feet. The knees go out in front, as of one who gets up from a crouch: the walk's
    /// IK leaves a knee on the side it was, and folded that tight it was out to the side and round to the front in a step. After the legs are placed
    pub(super) fn stand_up(&mut self) {
        if self.swim.stood <= 0.0 {
            return;
        }
        self.swim.stood -= DT;
        let q = Rotation::from_rotation_y(self.yaw);
        for (right, side) in [(false, 1.0f32), (true, -1.0)] {
            self.knee_to(right, q * Vector::new(0.4 * side, 0.2, 1.0), smooth(self.swim.stood / 0.2));
        }
        self.touch(3);
    }

    /// Waist deep and deeper, the arms are up and out on the water's face, swinging a little with the walk: after the legs are placed
    pub(super) fn wade_hands(&mut self) {
        let Some(a) = self.swim.wet else { return };
        let deep = self.wet_to();
        let w = smooth((deep - 0.72) / 0.3) * (1.0 - self.fours);
        if w <= 0.0 || self.gesture.is_some() || self.trav.whole() {
            return;
        }
        let t = (self.phase * std::f32::consts::TAU).sin() * (self.pace / 0.8).min(1.0);
        let slow = (self.idle_phase * std::f32::consts::TAU * 2.0).sin() * 0.03;
        for (right, side) in [(false, 1.0f32), (true, -1.0)] {
            let o = Rotation::from_rotation_y(self.yaw) * Vector::new(side * (0.43 + slow), 0.0, 0.24 + 0.12 * t * side);
            let y = a.level + a.slope_x * o.x + a.slope_z * o.z + 0.02 + slow * side;
            self.reach(right, Vector::new(self.root.x + o.x, y, self.root.z + o.z), w);
        }
    }

    /// Down in the water: what floats them, and the water's own way; in deep water they come to and swim. True when they do, now
    pub(super) fn wash_down(&mut self, ph: &mut Phys, anim: &Anim) -> bool {
        let Some(a) = self.swim.wet else { self.swim.soaked = 0.0; return false };
        let Some(r) = self.ragdoll.as_ref() else { return false };
        r.float(ph, &a, self.dead);
        let hips = ph.w.bodies[r.bodies[0]].translation();
        if a.depth() < 1.15 || a.level < hips.y - 0.35 {
            self.swim.soaked = 0.0;
            return false;
        }
        self.swim.soaked += DT;
        let (_, v) = r.com(ph);
        let wait = 1.3 + (r.hard * 0.25).min(3.0);
        if self.dead || self.swim.soaked < wait || (v - a.flow()).length() > 2.2 && self.swim.soaked < wait + 3.0 {
            return false;
        }
        // to: from the way they lie, into treading water, faced as their chest is
        let Some(r) = self.ragdoll.take() else { return false };
        let f = *ph.w.bodies[r.bodies[2]].rotation() * Vector::Z;
        self.heading = if f.x.hypot(f.z) > 0.2 { f.x.atan2(f.z) } else { self.heading };
        let turn = Rotation::from_rotation_y(self.heading).inverse();
        let mut world = [Rotation::IDENTITY; NB];
        for b in 0..NB {
            world[b] = turn * self.pose.rot[b];
        }
        for b in 0..NB {
            let p = PARENT[b];
            self.local.rot[b] = if p < 0 { world[b] } else { (world[p as usize].inverse() * world[b]).normalize() };
        }
        r.remove(ph);
        self.state = State::Animated;
        self.vel = v;
        // (drawn where they lay: `begin` hands that pose over)
        self.root = hips - Rotation::from_rotation_y(self.heading) * self.pose.pos[HIPS].with_x(0.0).with_z(0.0);
        self.yaw = self.heading;
        self.pose.pos[HIPS] = self.pose.pos[HIPS].with_x(0.0).with_z(0.0);
        let under = a.level - hips.y > NEAR_TOP;
        self.swim.soaked = 0.0;
        self.begin(anim, if under { Doing::Under } else { Doing::Swim });
        self.swim.auto = under;
        self.swim.v = v * 0.5;
        self.swim.mix = 0.9;
        self.swim.mix_len = 0.9;
        if let Some(c) = ph.w.bodies.get(self.body).and_then(|b| b.colliders().first().copied()) {
            if let Some(col) = ph.w.colliders.get_mut(c) {
                col.set_enabled(true);
            }
        }
        true
    }
}

/// clip `c` at `u`, or the pose there is without it
pub(super) fn sample(anim: &Anim, c: Option<usize>, u: f32, l: &mut Local, or: fn(&mut Local, f32)) {
    match c.filter(|&c| c < anim.clips.len()) {
        Some(c) => anim.sample(c, u, l),
        None => or(l, u),
    }
}

/// clip `c`, one that ends, at `u` of it: its last key is its end, not on its way round to the first
pub(super) fn once(anim: &Anim, c: usize, u: f32, l: &mut Local) {
    let n = anim.clips.get(c).map_or(1.0, |c| c.keys.max(1) as f32);
    anim.sample(c, u.clamp(0.0, 1.0) * (n - 1.0) / n, l);
}

// ---- without the clips: plain poses, so that a page without them still swims
const X: fn(f32) -> Rotation = Rotation::from_rotation_x;
const Z: fn(f32) -> Rotation = Rotation::from_rotation_z;
fn tread(l: &mut Local, u: f32) {
    let (a, b) = ((u * std::f32::consts::TAU * 2.0).sin(), (u * std::f32::consts::TAU * 2.0).cos());
    l.rot[HIPS] = X(0.15);
    (l.rot[UARM_L], l.rot[UARM_R]) = (X(-0.7 + 0.15 * a) * Z(0.7), X(-0.7 - 0.15 * a) * Z(-0.7));
    (l.rot[FARM_L], l.rot[FARM_R]) = (X(-0.7), X(-0.7));
    (l.rot[THIGH_L], l.rot[THIGH_R]) = (X(-0.5 + 0.35 * b), X(-0.5 - 0.35 * b));
    (l.rot[SHIN_L], l.rot[SHIN_R]) = (X(0.9 - 0.3 * a), X(0.9 + 0.3 * a));
}
fn stand(l: &mut Local, u: f32) {
    let a = (u * std::f32::consts::TAU).sin();
    (l.rot[UARM_L], l.rot[UARM_R]) = (X(-0.3 + 0.05 * a) * Z(0.8), X(-0.3 - 0.05 * a) * Z(-0.8));
    (l.rot[FARM_L], l.rot[FARM_R]) = (X(-0.4), X(-0.4));
    l.hips.y = 0.92;
}
fn breast(l: &mut Local, u: f32) {
    let k = 0.5 - 0.5 * (u * std::f32::consts::TAU).cos();
    l.rot[HIPS] = X(1.4);
    l.hips.y = 0.76;
    l.rot[HEAD] = X(-0.7);
    (l.rot[UARM_L], l.rot[UARM_R]) = (X(-2.8 + 0.9 * k) * Z(0.1 + 0.9 * k), X(-2.8 + 0.9 * k) * Z(-0.1 - 0.9 * k));
    (l.rot[THIGH_L], l.rot[THIGH_R]) = (X(-0.7 * k) * Z(0.4 * k), X(-0.7 * k) * Z(-0.4 * k));
    (l.rot[SHIN_L], l.rot[SHIN_R]) = (X(1.4 * k), X(1.4 * k));
}
fn crawl(l: &mut Local, u: f32) {
    let t = u * std::f32::consts::TAU;
    l.rot[HIPS] = X(1.45);
    l.hips.y = 0.87;
    (l.rot[UARM_L], l.rot[UARM_R]) = (X(t - 3.0), X(t - 3.0 + std::f32::consts::PI));
    let k = (t * 3.0).sin() * 0.25;
    (l.rot[THIGH_L], l.rot[THIGH_R]) = (X(k), X(-k));
}
