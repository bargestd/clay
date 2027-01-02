// A person the game moves: the player on foot, and anyone the game takes from the street (a pedestrian a car has hit).
// Standing, it is a kinematic capsule moved by Rapier's character controller (steps up kerbs, slides along walls,
// keeps to the ground down slopes) and animated from the street-life clips: idle, walk, jog, run and the fast run
// blended by its speed, all on one phase so the feet keep their rhythm through the blend, played at the rate that
// matches the ground going by. Knocked over, it is an active ragdoll (ragdoll.rs) whose muscles aim at the pose the
// animation would have; once it has lain still it gets up, blending from the pose it lies in back into a clip.
//
// It can play a gesture over what it does (gesture.rs: road rage), and at the wheel it can be drawn there (sit).
//
// The pose it is drawn in is written as the people shader's rows (anim.rs), with a record placing it.
use crate::anim::*;
use crate::gesture::Gesture;
use crate::ragdoll::{Mode, Ragdoll};
use crate::tune::{get, on, T};
use crate::world::{groups, Phys, DT, G_ALL, G_BUILDING, G_CHAR, G_GROUND, G_PEDS, G_PROP, G_TRAFFIC, G_VEHICLE};
use rapier3d::control::{CharacterAutostep, CharacterLength, KinematicCharacterController};
use rapier3d::parry::query::ShapeCastOptions;
use rapier3d::prelude::*;

pub mod along;
pub mod astride;
pub mod over_side;
pub mod dive;
pub mod edge;
pub mod haul;
pub mod limbs;
pub mod ready;
pub mod swim;
pub mod traverse;
use swim::Swim;
use traverse::Traverse;

/// the clips it plays, by their index in people.json (src/workers/game.worker.ts finds them by name)
#[derive(Clone, Copy, Default)]
pub struct Gaits {
    pub idle: usize,
    /// walk, jog, run, fast run: in order of speed
    pub moving: [usize; 4],
    /// the body's own moves, where the game has their clips (the moves pack: tools/npc/moves_bake.mjs; lib.rs set_moves)
    pub moves: Moves,
}

/// the clips of the body's own moves (the game's clip list), each with what was worked out of it once
#[derive(Clone, Copy, Default)]
pub struct Moves {
    /// a light knock's stagger back (the road-rage pack's `shoved`)
    pub shoved: Option<usize>,
    /// up from lying on the back, and on the front
    pub up_back: Option<usize>,
    pub up_front: Option<usize>,
    /// a jump from standing and from a run, and where in each the feet leave the ground and come back to it (0 .. 1)
    pub jump: Option<(usize, f32, f32)>,
    pub run_jump: Option<(usize, f32, f32)>,
    /// in the air, going round; a hard landing
    pub falling: Option<usize>,
    pub landing: Option<usize>,
    /// on hands and knees (a loop, played backwards to back up), and on hands and feet up a steep slope
    pub crawl: Option<usize>,
    pub scramble: Option<usize>,
    /// into the driver's seat and out of it (board.rs), with where in each the door opens, the body goes between the
    /// ground and the seat and the door shuts (from and to, parts of it: moves_bake.mjs marks)
    pub car_in: Option<(usize, [f32; 6])>,
    pub car_out: Option<(usize, [f32; 6])>,
    /// up a ladder a rung at a time, facing it (a loop that rises: board.rs climbs a truck's steps by it)
    pub ladder: Option<usize>,
    /// in the water (character/swim.rs)
    pub water: swim::Clips,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum State {
    /// on its feet, animated
    Animated,
    /// a ragdoll
    Down,
    /// back from the ground into a clip
    GettingUp,
    /// at the wheel: not drawn, no capsule in the world
    Seated,
}

const RADIUS: f32 = 0.3;
const HALF: f32 = 0.6;
/// over or in a trench (trench()): the capsule's radius (m: a foot, and room for one in a 0.45 m drain), how much lower
/// its floor is than the ground either side (m), and how far out the sides are looked at (m: the widest drain a 0.6 m
/// capsule would rest across, and a hand)
const SLIM: f32 = 0.16;
const DIP: f32 = 0.15;
const TRENCH: f32 = 0.45;
/// in one, the highest side climbed out of with Space (m: an open drain is 0.6 deep; a storm drain is not climbed)
const CLAMBER: f32 = 0.75;
const GETUP: f32 = 1.1;
/// seconds a pose handed over (ease_from: out of a vehicle by its clip) takes to blend into the clips' own
const EASE: f32 = 0.4;
/// the capsule rides this far over the ground (the controller's skin)
const LIFT: f32 = 0.02;
/// The pose follows the body, but no blend turns over faster than this (s): between two gaits, or standing and the walk.
/// The speed eases at 7 to 9 a second, so a start or a stop took a blend from one clip to the next in three or four
/// steps, and the feet's planting let go or took hold as fast: a foot or a hand moved from one's place to the other's at
/// 10 to 19 m/s (examples/person.rs bones; 25 Oct 2026). From a sprint to standing the pose is at most 0.6 s behind the
/// body (four blends), as long as the body takes to stop
const FADE: f32 = 0.15;
/// the root it is drawn about follows the capsule's height over this (s) when its feet are not on the ground (a jump, a
/// fall): the controller lets the capsule ride 2 to 3 cm low while it walks and lifts it back in one step when it stops
const ROOT_T: f32 = 0.05;
/// Its feet on the ground (feet): each foot's ground is probed at its ankle and a toe's length ahead (TOE, m), a foot
/// in the air looking further ahead (SWING m, and LOOK s of how fast it swings, at most AHEAD m) so it is over a kerb's edge
/// before it gets there; that ground eases up over FOOT_UP s and down over FOOT_DOWN s; a probe reaches REACH m above
/// and below the capsule's feet. The weight is on the lower foot of the clip's, shared while the two are within
/// STANCE_DY m of each other. The stepping fades in and out over IK_FADE s (off the ground, on all fours, a whole-body
/// gesture: off).
const TOE: f32 = 0.12;
const SWING: f32 = 0.08;
const LOOK: f32 = 0.06;
const AHEAD: f32 = 0.4;
const FOOT_UP: f32 = 0.03;
const FOOT_DOWN: f32 = 0.06;
const REACH: f32 = 0.5;
const STANCE_DY: f32 = 0.06;
const IK_FADE: f32 = 0.1;
/// a foot in the air is taken to land within this (s); one put down keeps the ground it was put on while it slides less
/// than LATCH (m) from where it was put
const LAND_T: f32 = 0.15;
const LATCH: f32 = 0.06;
/// the hips go up or down a step no faster than VMAX + VMAX_K x the pace (m/s)
const VMAX: f32 = 0.8;
const VMAX_K: f32 = 0.35;
// The highest step walked up without a thought (0.4 m: a kerb, Accra's run 12 to 25 cm and more over a drain; the
// controller's own step-up let 20 cm stop a walk for 2 s and 25 cm for good, examples/climb.rs), the jump (3.7 m/s:
// 0.7 m up, 0.75 s in the air), a hard landing's speed, the slope past which the hands come down (27 degrees) and how
// fast up it, crawling's pace (the clip's own is 0.24 m/s, played faster), the vehicle speed below which someone is
// only staggered, the get-up clips' rate (Mixamo's 4 to 4.7 s read as slow beside a game's): tunables (tune.rs).
/// for how long after a jump the ground does not hold it (s)
const JUMP_LIFT: f32 = 0.12;
/// a get-up clip takes over from the pose it lies in over this (s), and gives way to standing over the last of it
/// Out of breath (breathe): how far the chest pitches with a breath, and how far the back sinks forward winded and
/// deeply tired (rad, at the most of each)
const BREATH_HEAVE: f32 = 0.045;
const BREATH_SINK: f32 = 0.10;
const TIRED_SINK: f32 = 0.07;
const RISE_IN: f32 = 0.35;
const RISE_OUT: f32 = 0.3;

pub struct Character {
    pub body: RigidBodyHandle,
    pub sensor: ColliderHandle,
    pub skel: usize,
    pub variant: u32,
    /// its feet (physics), its heading (rad: the model's +Z turned about up, as the people records take it), its
    /// velocity
    pub pos: Vector,
    pub heading: f32,
    pub vel: Vector,
    pub grounded: bool,
    pub state: State,
    phase: f32,
    idle_phase: f32,
    /// the speed the clips are blended for (m/s): the body's, at most a blend's width each FADE behind it
    pace: f32,
    pub local: Local,
    pub pose: BonePose,
    prev: BonePose,
    pub ragdoll: Option<Ragdoll>,
    /// getting up: the pose it lay in (local turns, about the root it gets up at), and how far through
    from: Local,
    t: f32,
    /// what it is drawn about: root (physics) and turn about up
    pub root: Vector,
    pub yaw: f32,
    /// a cut: the record jumps (ragdoll to clip), so the page does not blend across it
    pub cut: bool,
    /// where the ankles stand when standing still (model space), from the idle's first frame
    stance: Option<[Vector; 2]>,
    ctrl: KinematicCharacterController,
    /// the gesture it plays (gesture.rs), and the one after it
    pub gesture: Option<Gesture>,
    pub queued: Option<Gesture>,
    /// the game vehicle that last knocked it down (-1: none, or not one of the game's)
    pub hit_by: i32,
    /// the velocity it was last asked for (physics): which way it pushes against what stops it
    pub asked: Vector,
    /// at the wheel and drawn there this step (sit)
    pub shown: bool,
    /// someone not the player: the velocity they walk at on their own (physics; a test's walker), else they stand
    pub stroll: Vector,
    /// the ground's normal under the feet, last step
    ground_n: Vector,
    /// in the air: for how long (s), the ground not holding it for this long yet (a jump's start), the fastest it has
    /// fallen (m/s), the jump clip it plays (clip, take-off and landing as parts of it) and how far through it is (s)
    air: f32,
    lift: f32,
    fall_v: f32,
    leap: Option<(usize, f32, f32)>,
    leap_t: f32,
    /// off the ground by a jump (Space), not by walking off something: the air's clips from the start
    jumped: bool,
    /// a hard landing played (s into it; < 0 none)
    land: f32,
    /// crawling (Ctrl), and how much of the pose is on all fours (crawling, or a steep climb with the hands)
    pub crawl: bool,
    fours: f32,
    fours_phase: f32,
    /// how steeply the ground climbs the way it goes (rad, + up)
    climb: f32,
    /// its breathing, set each step by whoever knows it (the player's: lib.rs, stamina.rs): how hard (0 none .. 1 out
    /// of breath, and past it), where in a breath (0 .. 1), and how deeply tired (0 .. 1: the shoulders sink)
    pub breath: (f32, f32, f32),
    /// just stepped up: held at the step's height until it is over its top (s left), not snapped back down its face
    perch: f32,
    /// over or in a trench narrower than the capsule (an open drain: src/gen/collide.ts cuts the ground over it): the
    /// capsule as thin as a foot, so it goes in as a foot does instead of resting across it (trench())
    pub slim: bool,
    /// its feet on the ground (feet): each foot's ground and where it may land (physics y, eased), where each ankle was
    /// along the ground and how high the clip had it last step (how fast it swings and falls), and how much the stepping
    /// applies (0 .. 1)
    foot_g: [f32; 2],
    land_g: [f32; 2],
    foot_w: [Vector; 2],
    foot_up: [f32; 2],
    /// where each foot was put down (along the ground; None: in the air)
    foot_at: [Option<Vector>; 2],
    ik_w: f32,
    /// getting up by a clip: which, and how far through (s)
    rise: Option<Gesture>,
    /// on its feet from a pose it was handed (ease_from, in `from`): the seconds of blending left
    ease: f32,
    ease_len: f32,
    /// killed (lib.rs injure, run_over): down for good, limp, never getting up
    pub dead: bool,
    /// how badly it bleeds once it lies still (0 none .. 1), and whether that blood has been told (EV_BLOOD)
    pub bleed: f32,
    pub bled: bool,
    /// what it does past walking, where the page has the moves kit (character/traverse.rs): nothing without it
    pub trav: Traverse,
    /// in the water: wading, swimming, diving in, climbing out (character/swim.rs)
    pub swim: Swim,
    /// how their limbs are turned about their own length (character/limbs.rs)
    pub(crate) limbs: limbs::Limbs,
    /// fists up, a bat back, facing one way and going another (character/ready.rs)
    pub ready: ready::Ready,
}

impl Character {
    pub fn new(ph: &mut Phys, skel: usize, variant: u32, at: Vector, heading: f32) -> Character {
        let body = RigidBodyBuilder::kinematic_position_based().translation(at + Vector::new(0.0, HALF + RADIUS, 0.0)).build();
        let h = ph.w.bodies.insert(body);
        let sensor = ph.w.colliders.insert_with_parent(
            // a sensor: a car passes into it rather than stopping dead against it, and the touch knocks the person over
            ColliderBuilder::capsule_y(HALF, RADIUS).sensor(true).collision_groups(groups(G_CHAR, G_ALL)).active_events(ActiveEvents::COLLISION_EVENTS).build(),
            h,
            &mut ph.w.bodies,
        );
        let ctrl = KinematicCharacterController {
            up: Vector::Y,
            offset: CharacterLength::Absolute(0.02),
            slide: true,
            autostep: Some(CharacterAutostep { max_height: CharacterLength::Absolute(0.35), min_width: CharacterLength::Absolute(0.12), include_dynamic_bodies: false }),
            max_slope_climb_angle: 50f32.to_radians(),
            min_slope_slide_angle: 55f32.to_radians(),
            snap_to_ground: Some(CharacterLength::Absolute(0.4)),
            ..KinematicCharacterController::default()
        };
        Character {
            body: h,
            sensor,
            skel,
            variant,
            pos: at,
            heading,
            vel: Vector::ZERO,
            grounded: false,
            state: State::Animated,
            phase: 0.0,
            idle_phase: 0.0,
            pace: 0.0,
            local: Local::default(),
            pose: BonePose::default(),
            prev: BonePose::default(),
            ragdoll: None,
            from: Local::default(),
            t: 0.0,
            root: at,
            yaw: heading,
            cut: true,
            stance: None,
            ctrl,
            gesture: None,
            queued: None,
            hit_by: -1,
            asked: Vector::ZERO,
            shown: false,
            stroll: Vector::ZERO,
            ground_n: Vector::Y,
            air: 0.0,
            jumped: false,
            lift: 0.0,
            fall_v: 0.0,
            leap: None,
            leap_t: 0.0,
            land: -1.0,
            crawl: false,
            fours: 0.0,
            fours_phase: 0.0,
            climb: 0.0,
            breath: (0.0, 0.0, 0.0),
            perch: 0.0,
            slim: false,
            foot_g: [at.y; 2],
            land_g: [at.y; 2],
            foot_w: [at; 2],
            foot_up: [0.0; 2],
            foot_at: [None; 2],
            ik_w: 0.0,
            rise: None,
            ease: 0.0,
            ease_len: EASE,
            dead: false,
            bleed: 0.0,
            bled: false,
            trav: Traverse::new(),
            swim: Swim::new(),
            limbs: limbs::Limbs::new(),
            ready: ready::Ready::default(),
        }
    }

    /// how steeply the ground climbs the way it goes (rad, + up; 0 standing or in the air)
    pub fn climb(&self) -> f32 {
        self.climb
    }

    /// Out of breath: the chest heaves with each breath (back and up breathing in, the head held level against it) and,
    /// tired or winded, the back and the head sink forward, less of it the faster the legs go (a run's own lean is the
    /// clip's). Onto the pose the clips made, before its bones are placed.
    fn breathe(&mut self) {
        let (hard, phase, tired) = self.breath;
        if hard <= 0.001 && tired <= 0.001 {
            return;
        }
        // (in sharp, out slower: a breath's shape)
        let s = (phase * std::f32::consts::TAU).sin();
        let wave = if s > 0.0 { s } else { s * 0.7 };
        let still = 1.0 - (self.pace / 3.0).min(1.0) * 0.6;
        let heave = BREATH_HEAVE * hard * wave;
        let sink = (BREATH_SINK * hard + TIRED_SINK * tired) * still * (1.0 - self.fours);
        self.local.rot[SPINE] = (self.local.rot[SPINE] * Rotation::from_rotation_x(sink * 0.6 - heave * 0.4)).normalize();
        self.local.rot[CHEST] = (self.local.rot[CHEST] * Rotation::from_rotation_x(sink * 0.4 - heave)).normalize();
        self.local.rot[NECK] = (self.local.rot[NECK] * Rotation::from_rotation_x(heave * 0.7 + sink * 0.25)).normalize();
        self.local.rot[HEAD] = (self.local.rot[HEAD] * Rotation::from_rotation_x(heave * 0.5 + sink * 0.35)).normalize();
        // (the arms hang from the chest: let them fall back to hanging as it leans, and lift a little with the breath)
        for arm in [UARM_L, UARM_R] {
            self.local.rot[arm] = (Rotation::from_rotation_x(-sink * 0.8 + heave * 0.3) * self.local.rot[arm]).normalize();
        }
    }

    /// A jump (Space on foot): from standing or from a run, when it is on its feet on the ground and not in the middle of
    /// something of the whole body. False when it cannot.
    pub fn jump(&mut self, g: &Gaits) -> bool {
        if self.state != State::Animated || !self.grounded || self.lift > 0.0 || self.gesture.as_ref().is_some_and(|g| g.mv.whole) {
            return false;
        }
        if self.crawl {
            // (from all fours, Space stands them up)
            self.crawl = false;
            return true;
        }
        self.vel.y = get(T::JumpV);
        self.lift = JUMP_LIFT;
        self.jumped = true;
        self.grounded = false;
        self.air = 0.0;
        self.fall_v = 0.0;
        self.land = -1.0;
        let speed = Vector::new(self.vel.x, 0.0, self.vel.z).length();
        self.leap = if speed > 2.4 { g.moves.run_jump.or(g.moves.jump) } else { g.moves.jump.or(g.moves.run_jump) };
        self.leap_t = 0.0;
        true
    }

    /// plays `g` now, or (`queue`) after the one it plays
    pub fn play(&mut self, g: Gesture, queue: bool) {
        if queue && self.gesture.is_some() {
            self.queued = Some(g);
        } else {
            self.gesture = Some(g);
            self.queued = None;
        }
    }

    pub fn gesturing(&self) -> bool {
        self.gesture.is_some()
    }

    /// the physics' origin moved: what it keeps in physics coordinates moves by `d` with the bodies
    pub fn shift(&mut self, d: Vector) {
        self.pos += d;
        self.root += d;
        for k in 0..2 {
            self.foot_g[k] += d.y;
            self.land_g[k] += d.y;
            self.foot_w[k] += Vector::new(d.x, 0.0, d.z);
            if let Some(a) = self.foot_at[k].as_mut() {
                *a += Vector::new(d.x, 0.0, d.z);
            }
        }
        for g in [&mut self.gesture, &mut self.queued].into_iter().flatten() {
            if let Some(at) = g.at.as_mut() {
                *at += d;
            }
        }
        self.trav.shift(d);
        self.swim.shift(d);
    }

    /// One step. `want`: the velocity asked for along the ground (m/s, physics axes).
    pub fn step(&mut self, ph: &mut Phys, anim: &Anim, gaits: &Gaits, want: Vector) {
        self.prev = self.pose;
        // (a cut stays until the snapshot has it: lib.rs write clears it)
        self.asked = want;
        // (the water has them, whole: character/swim.rs)
        let swims = self.state == State::Animated && self.swims(anim);
        match self.state {
            State::Seated => {
                self.shown = false;
                // (a gesture at the wheel goes on whether it is drawn there or not: sit draws it)
                if let Some(g) = self.gesture.as_mut() {
                    g.step(DT);
                    if g.done() {
                        self.gesture = self.queued.take();
                    }
                }
            }
            State::Animated if swims => self.swim_step(ph, anim, gaits, want),
            // (an act, a climb: the whole body, moved by it)
            State::Animated if self.trav.whole() && anim.kit.is_some() => {
                self.travel(ph, anim, gaits, want);
            }
            State::Animated | State::GettingUp => {
                // a gesture of the whole body has the legs too (and carries the body where its clip goes); one from the
                // waist up lets it walk on. Getting up, it waits.
                let playing = self.state == State::Animated && self.gesture.is_some();
                let whole = playing && self.gesture.as_ref().is_some_and(|g| g.mv.whole);
                let want = if self.state == State::GettingUp || whole { Vector::ZERO } else { want };
                let carry = if whole { self.gesture.as_ref().map(|g| g.carry(DT, self.heading)).unwrap_or(Vector::ZERO) }
                    else if let Some(r) = self.rise.as_ref().filter(|_| self.state == State::GettingUp) { r.carry(DT * get(T::RiseRate), self.heading) }
                    else { Vector::ZERO };
                // (the moves kit's: an old person's gaits, a crouch, a jump under way)
                let (want, carry) = self.wade(ph, anim, want, carry);
                if self.state == State::Down {
                    return;
                }
                let asked = want;
                let kit = self.state == State::Animated && anim.kit.is_some();
                let (own, want, carry) = if kit { let (g, w, c) = self.trav_want(ph, anim, gaits, want); (Some(g), w, carry + c) } else { (None, want, carry) };
                let gaits = own.as_ref().unwrap_or(gaits);
                // (an act may have started just now: from the next step)
                if self.trav.whole() && kit {
                    self.travel(ph, anim, gaits, want);
                    return;
                }
                self.walk(ph, anim, gaits, want, carry);
                if kit {
                    let ground = Vector::new(self.vel.x, 0.0, self.vel.z).length();
                    self.trav_pose(ph, anim, asked, ground);
                }
                self.readies(anim);
                if playing {
                    self.perform(anim, want);
                }
                if self.state == State::GettingUp {
                    self.t += DT * if self.rise.is_some() { get(T::RiseRate) } else { 1.0 };
                    if let Some(r) = self.rise.as_mut() {
                        // a get-up clip: in from the lying pose, out into standing at its end; its path carries the body
                        let mut l = Local::default();
                        let len = r.secs;
                        anim.sample(r.clip, (self.t / len).min(0.999), &mut l);
                        let w = (self.t / RISE_IN).min(1.0);
                        let mut from = self.from;
                        blend(&mut from, &l, w * w * (3.0 - 2.0 * w));
                        let out = ((len - self.t) / RISE_OUT).clamp(0.0, 1.0);
                        let mut stand = self.local;
                        blend(&mut stand, &from, out * out * (3.0 - 2.0 * out));
                        self.local = stand;
                        r.t = self.t;
                        if self.t >= len {
                            self.rise = None;
                            self.state = State::Animated;
                        }
                    } else {
                        let w = (self.t / GETUP).min(1.0);
                        let s = w * w * (3.0 - 2.0 * w);
                        let mut l = self.from;
                        blend(&mut l, &self.local, s);
                        self.local = l;
                        if w >= 1.0 {
                            self.state = State::Animated;
                        }
                    }
                }
                // (a pose handed over, blended into the clips' own)
                if self.state == State::Animated && self.ease > 0.0 {
                    self.ease -= DT;
                    let w = 1.0 - (self.ease / self.ease_len).max(0.0);
                    let mut l = self.from;
                    blend(&mut l, &self.local, w * w * (3.0 - 2.0 * w));
                    self.local = l;
                }
                if self.state == State::Animated {
                    self.breathe();
                }
                anim.fk(&self.local, self.skel, &mut self.pose);
                self.yaw = self.heading;
                self.feet(ph, anim, gaits);
                self.plant(ph, anim, gaits);
                self.stand_up();
                self.wade_hands();
                if kit {
                    self.frame_hands();
                }
            }
            State::Down => self.down(ph, anim, gaits),
        }
    }

    /// the gesture over the pose the walk made, the person turned to what it is aimed at (standing, or whole)
    fn perform(&mut self, anim: &Anim, want: Vector) {
        let Some(g) = self.gesture.as_mut() else { return };
        if g.mv.whole || want.length() < 0.2 {
            self.heading = g.face(self.pos, self.heading, DT);
        }
        let mut scratch = Local::default();
        g.apply(anim, &mut self.local, &mut scratch, false);
        g.step(DT);
        if g.done() {
            self.gesture = self.queued.take();
        }
    }

    /// At the wheel and drawn there: the seat's pose (`seat`: the drivers', lib.rs set_seat_pose), a gesture's upper
    /// body over it, its hips at `hip` (physics) and the whole turned as the vehicle is (`turn`: the model's axes in
    /// the world): the record takes the turn about up, the hips the rest (the vehicle's pitch and roll).
    pub fn sit(&mut self, anim: &Anim, seat: &Local, hip: Vector, turn: Rotation) {
        self.local = *seat;
        if let Some(g) = self.gesture.as_ref() {
            let mut scratch = Local::default();
            g.apply(anim, &mut self.local, &mut scratch, true);
        }
        let f = turn * Vector::Z;
        let yaw = f.x.atan2(f.z);
        let about = Rotation::from_rotation_y(yaw);
        self.local.rot[HIPS] = (about.inverse() * turn * self.local.rot[HIPS]).normalize();
        anim.fk(&self.local, self.skel, &mut self.pose);
        // (the roof is a hand's breadth over the head: a hand raised higher, as the seated rage's chair let it be, is
        // swung down about its shoulder to the head's height)
        let top = self.pose.pos[HEAD].y;
        for (arm, bones) in [(UARM_L, &[UARM_L, FARM_L, HAND_L][..]), (UARM_R, &[UARM_R, FARM_R, HAND_R, PROP][..])] {
            let hand = bones[2];
            let (s, w) = (self.pose.pos[arm], self.pose.pos[hand]);
            if w.y <= top {
                continue;
            }
            let d = w - s;
            let r = d.length();
            let y = (top - s.y).clamp(-r, r);
            let flat = Vector::new(d.x, 0.0, d.z).normalize_or(Vector::Z) * (r * r - y * y).max(0.0).sqrt();
            let q = Rotation::from_rotation_arc(d / r, (flat + Vector::new(0.0, y, 0.0)) / r);
            for &b in bones {
                self.pose.rot[b] = (q * self.pose.rot[b]).normalize();
                self.pose.pos[b] = s + q * (self.pose.pos[b] - s);
            }
        }
        self.yaw = yaw;
        self.root = hip - about * self.pose.pos[HIPS];
        self.shown = true;
    }

    /// Getting into a vehicle or out of it (board.rs), drawn between standing and the seat's pose (`s`: 0 standing, 1
    /// seated), the trunk and neck bent forward by `duck` (rad) to clear the door's frame, its hips at `hip` (physics)
    /// and the whole turned as `turn` (the model's axes in the world), as sit draws it.
    #[allow(clippy::too_many_arguments)]
    pub fn board_pose(&mut self, anim: &Anim, g: &Gaits, seat: &Local, s: f32, duck: f32, hip: Vector, turn: Rotation) {
        let mut l = Local::default();
        anim.sample(g.idle, 0.0, &mut l);
        blend(&mut l, seat, s);
        for (b, k) in [(SPINE, 0.45), (CHEST, 0.35), (NECK, 0.2)] {
            l.rot[b] = (Rotation::from_rotation_x(duck * k) * l.rot[b]).normalize();
        }
        let f = turn * Vector::Z;
        let yaw = f.x.atan2(f.z);
        let about = Rotation::from_rotation_y(yaw);
        l.rot[HIPS] = (about.inverse() * turn * l.rot[HIPS]).normalize();
        self.local = l;
        anim.fk(&self.local, self.skel, &mut self.pose);
        self.yaw = yaw;
        self.root = hip - about * self.pose.pos[HIPS];
        self.shown = true;
    }

    /// Getting in or out by a clip (board.rs): drawn in `l` (its hips' turn about the seat pose's frame, its hips' joint
    /// at the rig's x and z), the whole turned as `turn` (the model's axes in the world, as sit has it), its hips over
    /// `hip` (physics x and z) and its root at height `root_y`.
    pub fn pose_at(&mut self, anim: &Anim, l: &Local, turn: Rotation, hip: Vector, root_y: f32) {
        let f = turn * Vector::Z;
        let yaw = f.x.atan2(f.z);
        let about = Rotation::from_rotation_y(yaw);
        self.local = *l;
        self.local.rot[HIPS] = (about.inverse() * turn * l.rot[HIPS]).normalize();
        anim.fk(&self.local, self.skel, &mut self.pose);
        self.yaw = yaw;
        let h = about * self.pose.pos[HIPS];
        self.root = Vector::new(hip.x - h.x, root_y, hip.z - h.z);
        self.shown = true;
    }

    /// On its feet (after seat), starting from the pose it is drawn in now, blended into the clips' own over EASE: the
    /// end of a clip played by board.rs.
    pub fn ease_from(&mut self) {
        let mut l = self.local;
        l.rot[HIPS] = (Rotation::from_rotation_y(self.heading).inverse() * Rotation::from_rotation_y(self.yaw) * l.rot[HIPS]).normalize();
        self.from = l;
        self.ease = EASE;
        self.ease_len = EASE;
    }

    /// On a bicycle and drawn there (ride.rs): the seat's pose (`seat`, as sit has it) with the trunk bent forward by
    /// `lean` (rad, shared as `shares` says, the neck and head taking `look` of it back to look ahead), blended from the
    /// standing idle by `s` (0 .. 1: getting on, turning from `from_yaw`, the way they stood), its hips at `hip` (physics)
    /// and the whole turned as the bike is (`turn`: the model's axes in the world, its lean among them). The feet and
    /// hands go on after (foot_to, reach).
    #[allow(clippy::too_many_arguments)]
    pub fn ride(&mut self, anim: &Anim, g: &Gaits, seat: &Local, lean: f32, shares: [(usize, f32); 3], look: f32, hip: Vector, turn: Rotation, s: f32,
        from_yaw: f32) {
        let mut l = *seat;
        for (b, k) in shares {
            l.rot[b] = (Rotation::from_rotation_x(lean * k) * l.rot[b]).normalize();
        }
        for (b, k) in [(NECK, 0.5), (HEAD, 0.5)] {
            l.rot[b] = (Rotation::from_rotation_x(-lean * look * k) * l.rot[b]).normalize();
        }
        if s < 1.0 {
            let mut st = Local::default();
            anim.sample(g.idle, 0.0, &mut st);
            blend(&mut st, &l, s);
            l = st;
        }
        let f = turn * Vector::Z;
        let yaw = f.x.atan2(f.z);
        let about = Rotation::from_rotation_y(yaw);
        l.rot[HIPS] = (about.inverse() * turn * l.rot[HIPS]).normalize();
        self.local = l;
        anim.fk(&self.local, self.skel, &mut self.pose);
        // (getting on: from the way they stood to the bike's, the shorter way round)
        let d = (yaw - from_yaw + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
        self.yaw = if s < 1.0 { from_yaw + d * s } else { yaw };
        self.root = hip - Rotation::from_rotation_y(self.yaw) * self.pose.pos[HIPS];
        self.shown = true;
    }

    /// A foot (its ankle) put on `target` (physics) as much as `w` says (0 .. 1), as reach puts a hand: on a pedal
    pub fn foot_to(&mut self, right: bool, target: Vector, w: f32) {
        if w <= 0.0 {
            return;
        }
        let (a, b, c) = if right { (THIGH_R, SHIN_R, FOOT_R) } else { (THIGH_L, SHIN_L, FOOT_L) };
        let at = Rotation::from_rotation_y(self.yaw).inverse() * (target - self.root);
        let now = self.pose.pos[c];
        leg_ik(&mut self.pose, a, b, c, now.lerp(at, w.min(1.0)));
    }

    /// Bent forward at the hips by `a` rad, over the pose as it is drawn now (before `reach`): over an engine, into a boot
    pub fn lean(&mut self, a: f32) {
        if a <= 0.0 { return; }
        let (turn, hips) = (Rotation::from_rotation_x(a), self.pose.pos[HIPS]);
        for b in [SPINE, CHEST, NECK, HEAD, UARM_L, FARM_L, HAND_L, UARM_R, FARM_R, HAND_R, PROP] {
            self.pose.pos[b] = hips + turn * (self.pose.pos[b] - hips);
            self.pose.rot[b] = turn * self.pose.rot[b];
        }
    }

    /// A hand put on `target` (physics) as much as `w` says (0 .. 1): two-bone IK of the arm about the pose as it is
    /// drawn now (after step, sit or board_pose); the hand keeps its turn. `right`: the right hand.
    pub fn reach(&mut self, right: bool, target: Vector, w: f32) {
        if w <= 0.0 {
            return;
        }
        let (a, b, c) = if right { (UARM_R, FARM_R, HAND_R) } else { (UARM_L, FARM_L, HAND_L) };
        let at = Rotation::from_rotation_y(self.yaw).inverse() * (target - self.root);
        let now = self.pose.pos[c];
        leg_ik(&mut self.pose, a, b, c, now.lerp(at, w.min(1.0)));
        if right {
            // (the phone's bone rides the right hand: folded away, it goes where the hand goes)
            self.pose.pos[PROP] = self.pose.pos[HAND_R];
        }
    }

    /// where its hips are drawn now (physics)
    pub fn hips(&self) -> Vector {
        self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[HIPS]
    }

    /// where its head's joint is drawn now (physics)
    pub fn head(&self) -> Vector {
        self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[HEAD]
    }

    /// on its feet: the controller moves the capsule, the clips follow the speed; `carry` a gesture's own move this
    /// step (physics)
    fn walk(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits, want: Vector, carry: Vector) {
        // the ground under the feet, and how steeply it climbs the way it is asked to go: up a slope a person goes
        // slower the steeper it is (half pace at about 22 degrees), and past foot.scramble on hands and feet
        let n = self.ground_n;
        let mut want = want;
        let wl = want.length();
        self.climb = if self.grounded && wl > 0.05 && n.y > 0.3 { (-(n.x * want.x + n.z * want.z) / (n.y * wl)).atan() } else { 0.0 };
        if self.climb > 0.0 {
            want *= (1.0 - get(T::SlopeSlow) * self.climb.tan()).clamp(0.25, 1.0);
        }
        let scramble = on(T::ScrambleOn) && self.climb > get(T::Scramble).to_radians() && wl > 0.2;
        if self.crawl {
            want = want.clamp_length_max(get(T::CrawlV));
        } else if scramble {
            want = want.clamp_length_max(get(T::ScrambleV));
        }
        // speed eases towards what is asked (quick to start, a little slower to stop; in the air, hardly at all)
        let flat = Vector::new(self.vel.x, 0.0, self.vel.z);
        let rate = if !self.grounded { 1.0 } else if want.length() > flat.length() { 9.0 } else { 7.0 };
        let mut v = flat + (want - flat) * (rate * DT).min(1.0);
        // on the ground the step goes along it, up or down its slope (the controller's own climbing went up 35 degrees
        // at a tenth of the pace asked), and its snap keeps it there; in the air it falls
        let airborne = (!self.grounded || self.lift > 0.0) && self.perch <= 0.0;
        // (stepping up, a hair upwards, which the snap leaves alone)
        v.y = if self.perch > 0.0 { 0.02 } else if airborne { self.vel.y - get(T::Gravity) * DT } else if n.y > 0.3 { -(n.x * v.x + n.z * v.z) / n.y } else { 0.0 };
        // (over or in an open drain, thin: the same height, its foot as round as a foot)
        let r = if self.slim { SLIM } else { RADIUS };
        let half = self.half();
        let shape = Capsule::new_y(half + RADIUS - r, r);
        let at = Pose3::from_translation(self.pos + Vector::new(0.0, half + RADIUS + LIFT, 0.0));
        let filter = QueryFilter::default().exclude_rigid_body(self.body).groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP | G_VEHICLE | G_TRAFFIC | G_PEDS));
        let asked = v * DT + carry;
        self.ctrl.max_slope_climb_angle = get(T::ClimbMax).to_radians();
        // (the controller's own step-up no higher than step_up's: anything higher is a jump, Space's)
        if let Some(a) = self.ctrl.autostep.as_mut() {
            a.max_height = CharacterLength::Absolute(get(T::Step));
        }
        self.ctrl.min_slope_slide_angle = self.ctrl.max_slope_climb_angle + 5f32.to_radians();
        let mv = {
            let qp = ph.w.query_pipeline_with_filter(filter);
            self.ctrl.move_shape(DT, &qp, &shape, &at, asked, |_| {})
        };
        let was = self.grounded;
        self.grounded = (mv.grounded && self.lift <= 0.0) || self.perch > 0.0;
        if self.lift > 0.0 {
            self.lift -= DT;
        }
        if self.perch > 0.0 {
            self.perch -= DT;
        }
        self.pos += mv.translation;
        // stopped against a step it can walk up (a kerb): onto it, held there until it is over the top (a quarter of a
        // second at a walk; it was snapped back down the face the next step)
        let (ask_h, got_h) = (Vector::new(asked.x, 0.0, asked.z), Vector::new(mv.translation.x, 0.0, mv.translation.z));
        let mut stepped = 0.0;
        // (against the way it means to go: sliding along a kerb met at an angle, the eased velocity soon runs along it)
        let intent = Vector::new(want.x, 0.0, want.z);
        // (or, slim, in or across a drain: a stride over an opening is off the ground a moment, and its far edge is a
        // kerb; and with Space it climbs up the drain's side, as high as CLAMBER)
        if on(T::StepOn) && (((was || self.grounded) && !airborne) || self.slim) && self.perch <= 0.0 && ask_h.length() > 0.003 && intent.length() > 0.2 {
            let dir = intent.normalize();
            if got_h.dot(dir) < intent.length() * DT * 0.6 {
                if let Some(dy) = self.step_up(ph, dir, if self.slim && self.jumped { CLAMBER } else { get(T::Step) }) {
                    self.pos.y += dy;
                    stepped = dy;
                    self.grounded = true;
                    self.perch = ((RADIUS + 0.05) / (ask_h.length() / DT).max(0.5)).min(0.6);
                }
            }
        }
        // the ground's slope for the next step: a ray down from the capsule's middle
        let rf = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).exclude_sensors();
        let under = ph.w.cast_ray_and_get_normal(&Ray::new(self.pos + Vector::new(0.0, 0.5, 0.0), -Vector::Y), 1.2, true, rf);
        self.ground_n = under.map(|(_, h)| h.normal).filter(|n| n.y > 0.0).unwrap_or(Vector::Y);
        // over a gap (the ground under the middle well below the feet, or none), or in one already: is it a trench?
        let dip = under.map(|(_, h)| h.time_of_impact - 0.5).unwrap_or(0.7);
        self.slim = (dip > DIP || self.slim) && self.trench(ph, !self.slim);
        // (what a gesture carried is not walking: the gaits and the next step's easing leave it out; nor is a step up)
        let moved = mv.translation - Vector::new(0.0, 0.0, 0.0);
        let walked = if carry == Vector::ZERO { moved } else {
            let flat = Vector::new(v.x, 0.0, v.z) * DT;
            let all = (flat + Vector::new(carry.x, 0.0, carry.z)).length();
            if all > 1e-6 { Vector::new(moved.x, 0.0, moved.z) * (flat.length() / all) + Vector::new(0.0, moved.y, 0.0) } else { moved }
        };
        self.vel = walked / DT;
        if self.grounded {
            self.vel.y = 0.0;
        } else if stepped == 0.0 && airborne {
            // (in the air the velocity is the fall's own, not what the controller let through of it, unless it hit)
            self.vel.y = if mv.translation.y < v.y * DT * 0.5 && v.y > 0.0 { 0.0 } else { v.y };
        }
        // in the air, and back on the ground
        if !self.grounded {
            self.air += DT;
            self.fall_v = self.fall_v.max(-self.vel.y);
        } else if self.air > 0.0 {
            if self.fall_v > get(T::HardLand) && g.moves.landing.is_some() {
                self.land = 0.0;
            }
            self.air = 0.0;
            self.fall_v = 0.0;
            self.jumped = false;
        }
        if let Some(b) = ph.w.bodies.get_mut(self.body) {
            b.set_next_kinematic_translation(self.pos + Vector::new(0.0, HALF + RADIUS, 0.0));
        }
        // turn to face the way it goes (on all fours, slowly)
        let speed = Vector::new(self.vel.x, 0.0, self.vel.z).length();
        let legs = self.sidles(want);
        if want.length() > 0.2 && self.ready.faces.is_none() {
            let face = want.x.atan2(want.z);
            let mut d = face - self.heading;
            while d > std::f32::consts::PI { d -= std::f32::consts::TAU; }
            while d < -std::f32::consts::PI { d += std::f32::consts::TAU; }
            let k = if self.fours > 0.5 { 3.0 } else { 10.0 };
            self.heading += d * (k * DT).min(1.0);
        }
        // the gaits: the two either side of the pace, on one phase, at the rate the ground goes by. The pace follows the
        // speed, at most the width of the blend it is in each FADE (a cut starts it at the speed)
        let speeds = g.moving.map(|c| anim.clips.get(c).map(|c| c.speed()).unwrap_or(1.0));
        if self.cut {
            self.pace = speed;
        } else {
            let mut k = 0;
            while k + 1 < 4 && self.pace > speeds[k + 1] {
                k += 1;
            }
            let band = if self.pace < speeds[0] { speeds[0] } else if k < 3 { speeds[k + 1] - speeds[k] } else { speeds[3] };
            let r = band.max(0.2) / FADE * DT;
            self.pace += (speed - self.pace).clamp(-r, r);
        }
        let ground = speed;
        let speed = self.pace;
        let mut idle = Local::default();
        let idle_len = anim.clips.get(g.idle).map(|c| c.len).unwrap_or(120).max(1) as f32;
        self.idle_phase = (self.idle_phase + DT * 30.0 / idle_len).fract();
        anim.sample(g.idle, self.idle_phase, &mut idle);
        if speed < 0.05 {
            self.local = idle;
        } else {
            let mut k = 0;
            while k + 1 < 4 && speed > speeds[k + 1] {
                k += 1;
            }
            let (a, b) = (g.moving[k], g.moving[(k + 1).min(3)]);
            let (sa, sb) = (speeds[k], speeds[(k + 1).min(3)]);
            let w = if sb > sa { ((speed - sa) / (sb - sa)).clamp(0.0, 1.0) } else { 0.0 };
            let stride = anim.clips[a].stride * (1.0 - w) + anim.clips[b].stride * w;
            self.phase = (self.phase + legs * DT * ground / stride.max(0.3)).rem_euclid(1.0);
            let mut la = Local::default();
            let mut lb = Local::default();
            anim.sample(a, self.phase, &mut la);
            anim.sample(b, self.phase, &mut lb);
            blend(&mut la, &lb, w);
            // from standing: walking in from the idle below the walk's own speed
            let walk_w = (speed / sa.max(0.2)).min(1.0);
            blend(&mut idle, &la, if k == 0 { walk_w } else { 1.0 });
            self.local = idle;
        }
        self.body_moves(anim, g, ground);
    }

    /// What the body does over the gaits: on all fours (crawling, or a steep climb with the hands down, the body pitched
    /// up the slope), in the air (the jump's clip, then falling), a hard landing.
    fn body_moves(&mut self, anim: &Anim, g: &Gaits, ground: f32) {
        // on all fours
        let fours = self.crawl || (on(T::ScrambleOn) && self.grounded && self.climb > get(T::Scramble).to_radians());
        self.fours = (self.fours + if fours { 4.0 } else { -4.0 } * DT).clamp(0.0, 1.0);
        if self.fours > 0.0 {
            let back = self.crawl && Vector::new(self.vel.x, 0.0, self.vel.z).dot(Vector::new(self.heading.sin(), 0.0, self.heading.cos())) < -0.1;
            let clip = if self.crawl { g.moves.crawl } else { g.moves.scramble.or(g.moves.crawl) };
            let mut l = Local::default();
            match clip.and_then(|c| anim.clips.get(c).map(|k| (c, k.stride))) {
                Some((c, stride)) => {
                    self.fours_phase = (self.fours_phase + DT * ground / stride.max(0.2) * if back { -1.0 } else { 1.0 }).rem_euclid(1.0);
                    anim.sample(c, if ground < 0.05 { 0.0 } else { self.fours_phase }, &mut l);
                }
                None => {
                    // (no crawl clip: bent at the hips and knees, arms reaching down ahead)
                    l = self.local;
                    l.rot[SPINE] = Rotation::from_rotation_x(0.7) * l.rot[SPINE];
                    l.rot[CHEST] = Rotation::from_rotation_x(0.3) * l.rot[CHEST];
                    for b in [UARM_L, UARM_R] {
                        l.rot[b] = Rotation::from_rotation_x(-1.0) * l.rot[b];
                    }
                }
            }
            // up a slope, the body pitched along it (about its feet: what was on the level ground is on the slope)
            let pitch = if self.crawl { self.climb.max(-0.3) } else { self.climb };
            if pitch.abs() > 0.01 {
                let q = Rotation::from_rotation_x(-pitch);
                l.rot[HIPS] = (q * l.rot[HIPS]).normalize();
                l.hips = q * l.hips;
            }
            let w = self.fours * self.fours * (3.0 - 2.0 * self.fours);
            blend(&mut self.local, &l, w);
        }
        // in the air: the jump's clip from where the feet leave the ground (its crouch before is the press's own moment),
        // then falling; or bent knees where there is no clip
        if self.air > 0.0 || self.leap.is_some() {
            self.leap_t += DT;
            let mut l = Local::default();
            let mut shown = false;
            if let Some((c, off, down)) = self.leap {
                let len = anim.clips.get(c).map(|k| k.len.max(1) as f32 / 30.0).unwrap_or(1.0);
                let ph = off + self.leap_t / len;
                // (still up at the clip's landing: falling; down before it: on to its landing)
                if self.air > 0.0 && ph >= down {
                    self.leap = None;
                } else {
                    anim.sample(c, ph.min(0.999), &mut l);
                    // (the clip's own rise in the air is the physics' to give: the hips no higher than standing)
                    l.hips.y = l.hips.y.min(Local::default().hips.y);
                    shown = true;
                    if ph >= 0.999 {
                        self.leap = None;
                    } else if self.air <= 0.0 && ph < down {
                        // landed early: on from its landing
                        self.leap = Some((c, down - self.leap_t / len, down));
                    }
                }
            }
            // (walked off a kerb or a step: not a fall to look like one; the feet step down it)
            if !shown && self.air > 0.15 && (self.jumped || self.fall_v > get(T::FallPose)) {
                match g.moves.falling {
                    Some(c) => {
                        let len = anim.clips.get(c).map(|k| k.len.max(1) as f32 / 30.0).unwrap_or(1.0);
                        anim.sample(c, (self.air / len).fract(), &mut l);
                    }
                    None => {
                        l = self.local;
                        l.rot[THIGH_L] = Rotation::from_rotation_x(-0.6) * l.rot[THIGH_L];
                        l.rot[THIGH_R] = Rotation::from_rotation_x(-0.3) * l.rot[THIGH_R];
                        l.rot[SHIN_L] = Rotation::from_rotation_x(0.9) * l.rot[SHIN_L];
                        l.rot[SHIN_R] = Rotation::from_rotation_x(0.6) * l.rot[SHIN_R];
                    }
                }
                shown = true;
            }
            if shown {
                let w = if self.air > 0.0 { (self.air / 0.08).min(1.0) } else { 1.0 };
                blend(&mut self.local, &l, w);
            }
            if self.air <= 0.0 && self.leap.is_none() {
                self.leap_t = 0.0;
            }
        }
        // a hard landing: its clip over the legs and all, a moment
        if self.land >= 0.0 {
            if let Some(c) = g.moves.landing {
                let len = anim.clips.get(c).map(|k| k.len.max(1) as f32 / 30.0).unwrap_or(0.5);
                self.land += DT;
                let mut l = Local::default();
                anim.sample(c, (self.land / len).min(0.999), &mut l);
                let w = ((len - self.land) / 0.2).clamp(0.0, 1.0);
                blend(&mut self.local, &l, w);
                if self.land >= len {
                    self.land = -1.0;
                }
            } else {
                self.land = -1.0;
            }
        }
    }

    /// Whether it stands over or in a trench (an open drain, a ditch): the ground under its middle lower by DIP than the
    /// ground on both sides of it, looked at eight ways round, TRENCH out (Kobina, 4 Nov 2026: "I am supposed to fall in
    /// them"); a kerb or a step is lower one side only. Once in (`!enter`), it is still in while the ground any way round
    /// is that much higher: off the middle of a drain, against a wall, the far side may be floor too. Asked only over a
    /// gap or while in one: nine rays then, none else.
    fn trench(&self, ph: &Phys, enter: bool) -> bool {
        let f = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).exclude_sensors();
        let top = self.pos.y + 1.2;
        let g = |dx: f32, dz: f32| ph.w.cast_ray(&Ray::new(Vector::new(self.pos.x + dx, top, self.pos.z + dz), -Vector::Y), 3.0, true, f).map(|(_, t)| top - t);
        let Some(mid) = g(0.0, 0.0) else { return false };
        let d = TRENCH * std::f32::consts::FRAC_1_SQRT_2;
        let ring = [(TRENCH, 0.0), (d, d), (0.0, TRENCH), (-d, d)];
        let higher = |s: Option<f32>| s.is_some_and(|s| s > mid + DIP);
        if enter {
            ring.iter().any(|&(x, z)| higher(g(x, z)) && higher(g(-x, -z)))
        } else {
            ring.iter().any(|&(x, z)| higher(g(x, z)) || higher(g(-x, -z)))
        }
    }

    /// Stopped against something no higher than foot.step (a kerb, a step): how far up onto it, when there is room above
    /// and ahead and a walkable top. A capsule's round foot meets a kerb's edge as a slope steeper than it may climb.
    fn step_up(&self, ph: &Phys, dir: Vector, step: f32) -> Option<f32> {
        // (as thin as it is: slim in a drain)
        let r = if self.slim { SLIM } else { RADIUS };
        let half = self.half();
        let shape = Capsule::new_y(half + RADIUS - r, r);
        let filter = QueryFilter::default().exclude_rigid_body(self.body).exclude_sensors().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP | G_VEHICLE | G_TRAFFIC));
        let base = self.pos + Vector::new(0.0, half + RADIUS + LIFT, 0.0);
        let opts = |d: f32| ShapeCastOptions { max_time_of_impact: d, target_distance: 0.0, stop_at_penetration: true, compute_impact_geometry_on_penetration: false };
        // room overhead, then ahead at the step's height
        if ph.w.cast_shape(&Pose3::from_translation(base), Vector::Y, &shape, opts(step), filter).is_some() {
            return None;
        }
        let raised = base + Vector::new(0.0, step, 0.0);
        if ph.w.cast_shape(&Pose3::from_translation(raised), dir, &shape, opts(r), filter).is_some() {
            return None;
        }
        // the top it would stand on, a little past the edge, and that it is level enough to stand on
        let probe = self.pos + dir * (r + 0.12) + Vector::new(0.0, step + 0.05, 0.0);
        let (_, hit) = ph.w.cast_ray_and_get_normal(&Ray::new(probe, -Vector::Y), step + 0.1, true, filter)?;
        let rise = step + 0.05 - hit.time_of_impact;
        (rise > 0.02 && rise <= step && hit.normal.y > 0.7).then_some(rise + 0.02)
    }

    /// Where it is drawn, and its feet on the ground while it moves. The capsule goes up a kerb in a single step (the
    /// controller's step-up, or step_up's) and drops off one as fast; drawn about it, the whole body hopped up and down
    /// and the feet hung over the road or sank into the kerb (examples/kerbstep.rs). So each foot is put on the ground
    /// under it by two-bone IK, as high over it as the clip has it over the level, and the hips go with the ground under
    /// the foot that carries the weight: up a kerb the leading foot lands on top with its knee bent, and the body rises
    /// as the weight goes onto it, over a part of a stride (foot.stepRise); the trailing foot swings up after it. A step
    /// down is the same backwards. Standing still, plant does the feet.
    fn feet(&mut self, ph: &Phys, anim: &Anim, g: &Gaits) {
        let own = self.gesture.as_ref().filter(|g| g.mv.whole).map(|g| g.weight()).unwrap_or(0.0);
        let on_ground = self.state == State::Animated && self.grounded && self.air <= 0.0 && self.leap.is_none() && self.land < 0.0 && !self.trav.leaping() && !self.trav.nearing();
        let want = if on(T::FootIk) && on_ground { (1.0 - self.fours) * (1.0 - own) } else { 0.0 };
        self.ik_w = if self.cut { want } else { self.ik_w + (want - self.ik_w).clamp(-DT / IK_FADE, DT / IK_FADE) };
        let turn = Rotation::from_rotation_y(self.yaw);
        let speed = Vector::new(self.vel.x, 0.0, self.vel.z).length();
        let mut target = self.pos.y;
        // (no higher than a foot can reach down to its ground: as far as the clip has it lifted)
        let mut cap = f32::MAX;
        // (standing still, plant has the feet: this hands them over to it as the pace falls, and costs nothing standing)
        let ik = self.ik_w * (self.pace / 0.6).min(1.0);
        if ik > 0.0 {
            let rest = self.stance(anim, g).map(|s| s.y);
            let fwd = turn * Vector::Z;
            let filter = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).exclude_sensors();
            let top = self.pos.y + REACH;
            let probe = |p: Vector| {
                ph.w.cast_ray_and_get_normal(&Ray::new(Vector::new(p.x, top, p.z), -Vector::Y), 2.0 * REACH, true, filter)
                    .filter(|(_, h)| h.normal.y > 0.5)
                    .map(|(_, h)| top - h.time_of_impact)
            };
            let mut lift = [0.0f32; 2];
            for (k, f) in [FOOT_L, FOOT_R].into_iter().enumerate() {
                let a = self.pose.pos[f];
                let w = Vector::new(self.pos.x, 0.0, self.pos.z) + turn * Vector::new(a.x, 0.0, a.z);
                // (in the air: ahead of itself by how fast it swings forward, and coming down, where it will land: as far
                // on as it swings in the time its height takes to fall)
                let up = a.y - rest[k];
                lift[k] = up;
                let air = up > 0.02 && !self.cut;
                let (fv, fall) = if air { (((w - self.foot_w[k]).dot(fwd) / DT).max(0.0), (self.foot_up[k] - up) / DT) } else { (0.0, 0.0) };
                self.foot_w[k] = w;
                self.foot_up[k] = up;
                let (ga, gt) = (probe(w), probe(w + fwd * (TOE + if air { SWING + (fv * LOOK).min(AHEAD) } else { 0.0 })));
                let (ga, gt) = (ga.or(gt).unwrap_or(self.pos.y), gt.or(ga).unwrap_or(self.pos.y));
                // it stands on the higher of the two (no toe in a kerb's face); planted, it keeps its ground unless that
                // rises (the clip's foot slides a centimetre or two: off a kerb's edge it fell 15 cm); in the air it may
                // land lower
                let mut gnd = ga.max(gt);
                if air || self.cut {
                    self.foot_at[k] = None;
                } else if up < 0.01 {
                    let at = *self.foot_at[k].get_or_insert(w);
                    if (w - at).length_squared() < LATCH * LATCH {
                        gnd = gnd.max(self.foot_g[k]);
                    }
                }
                let land = if air {
                    let t = if fall > 0.05 { (up / fall).min(LAND_T) } else { LAND_T };
                    gnd.min(probe(w + fwd * (TOE + (fv * t).min(2.0 * AHEAD))).unwrap_or(gnd)).min(ga)
                } else { gnd };
                let ease = |x: f32, to: f32| if self.cut { to } else { x + (to - x) * (DT / if to > x { FOOT_UP } else { FOOT_DOWN }).min(1.0) };
                self.foot_g[k] = ease(self.foot_g[k], gnd);
                self.land_g[k] = ease(self.land_g[k], land);
                cap = cap.min(self.land_g[k] + up.max(0.0));
            }
            // the weight: on the lower foot of the clip's, shared while both are down
            let x = (0.5 + (lift[1] - lift[0]) / STANCE_DY).clamp(0.0, 1.0);
            let wl = x * x * (3.0 - 2.0 * x);
            let stance = self.foot_g[0] * wl + self.foot_g[1] * (1.0 - wl);
            target += (stance - self.pos.y) * ik;
        } else {
            self.foot_g = [self.pos.y; 2];
            self.land_g = self.foot_g;
            self.foot_at = [None; 2];
        }
        // the hips rise or drop over part of a stride's length along the ground (off the ground, quickly), and never stay
        // higher than a foot can reach down to its ground: stepping down, the leg that stays bends as the other reaches
        let tau = ROOT_T + ((get(T::StepRise) / speed.max(0.5)).clamp(ROOT_T, 0.25) - ROOT_T) * self.ik_w;
        let y = if self.cut { target } else { self.root.y + (target - self.root.y) * (DT / tau).min(1.0) };
        let y = if ik > 0.0 { y.min(self.pos.y + (cap - self.pos.y) * ik) } else { y };
        // (and no faster than a person's hips go up or down a step at that pace: 1.3 m/s at a walk, 2.6 at a sprint;
        // a foot that cannot reach as far meanwhile is left a little short)
        let vmax = (VMAX + VMAX_K * speed) * DT;
        let y = if self.cut || self.ik_w <= 0.0 { y } else { self.root.y + (y - self.root.y).clamp(-vmax, vmax) };
        self.root = Vector::new(self.pos.x, y, self.pos.z);
        if ik > 0.0 {
            // each ankle on its own ground, as high over it as the clip has it over the level
            for (k, (a, b, c)) in [(THIGH_L, SHIN_L, FOOT_L), (THIGH_R, SHIN_R, FOOT_R)].into_iter().enumerate() {
                let now = self.pose.pos[c];
                let dy = (self.foot_g[k] - self.root.y) * ik;
                if dy.abs() > 1e-3 {
                    leg_ik(&mut self.pose, a, b, c, now + Vector::new(0.0, dy, 0.0));
                }
            }
        }
    }

    /// where the ankles stand when standing still (model space), from the idle's first frame
    fn stance(&mut self, anim: &Anim, g: &Gaits) -> [Vector; 2] {
        if self.stance.is_none() {
            let mut l = Local::default();
            anim.sample(g.idle, 0.0, &mut l);
            let mut p = BonePose::default();
            anim.fk(&l, self.skel, &mut p);
            self.stance = Some([p.pos[FOOT_L], p.pos[FOOT_R]]);
        }
        self.stance.unwrap()
    }

    /// Where foot `k` (0 left) is as drawn, for the mark it leaves (touch.rs): the middle of its sole on the ground
    /// (physics), the way its toes point along the ground, and whether it stands on it. Down, seated, in the air, on
    /// all fours or in the moves kit's leaps, it does not. `lies`: where the person's
    /// soles are in their rest pose.
    pub fn sole(&self, k: usize, lies: &crate::touch::Lies) -> (Vector, f32, bool) {
        let f = [FOOT_L, FOOT_R][k];
        let turn = Rotation::from_rotation_y(self.yaw);
        let a = self.pose.pos[f];
        let side = 1.0 - 2.0 * k as f32;
        let toe = turn * (self.pose.rot[f] * Vector::new(side * lies.toe.sin(), 0.0, lies.toe.cos()));
        let mid = turn * (self.pose.rot[f] * Vector::new(side * lies.out, 0.0, lies.ahead));
        let dir = toe.x.atan2(toe.z);
        let rest = self.stance.map_or(a.y, |s| s[k].y);
        let on = crate::touch::afoot(self.state) && self.grounded && self.air <= 0.0 && self.fours < 0.5 && !self.trav.leaping() && !self.cut;
        let p = self.root + turn * Vector::new(a.x, a.y - rest, a.z);
        // (walking, a foot is down from where it was put (feet); else, standing, landing or in a gesture, while its sole is
        // on the ground's slope under the body)
        let down = on && if self.pace > 0.3 && self.ik_w > 0.5 {
            self.foot_at[k].is_some() && self.foot_up[k] < 0.012
        } else {
            let (n, d) = (self.ground_n, p - self.pos);
            d.y + (n.x * d.x + n.z * d.z) / n.y.max(0.3) < 0.025
        };
        // (as far from the ankle as it lies at rest, along the ground: a heel that lifts does not draw the mark in)
        let far = lies.out.hypot(lies.ahead) / mid.x.hypot(mid.z).max(1e-3);
        (p + Vector::new(mid.x, 0.0, mid.z) * far, dir, down)
    }

    /// Standing, the feet stay where they stand: the street-life clips sway the whole leg with the hips (their feet
    /// slide 7 to 28 cm), so each ankle is put back where the idle's first frame has it, on the ground under it (a kerb,
    /// a slope: the hips come down if a foot needs to reach lower), by two-bone IK, more the slower it goes.
    fn plant(&mut self, ph: &Phys, anim: &Anim, g: &Gaits) {
        let speed = self.pace;
        // (a gesture of the whole body moves the feet itself)
        let own = self.gesture.as_ref().filter(|g| g.mv.whole).map(|g| g.weight()).unwrap_or(0.0).max(self.trav.own).max(self.ready.legs);
        let w = (1.0 - speed / 0.6).clamp(0.0, 1.0) * (1.0 - own);
        if w <= 0.0 || self.state != State::Animated {
            return;
        }
        let stance = self.stance(anim, g);
        let turn = Rotation::from_rotation_y(self.yaw);
        let filter = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).exclude_sensors();
        let mut drop = 0.0f32;
        let mut targets = [Vector::ZERO; 2];
        for (k, s) in stance.iter().enumerate() {
            // the ground under where the foot stands, against the root's height (a step up or down of at most 30 cm)
            let at = self.root + turn * Vector::new(s.x, 0.0, s.z);
            let dy = ph.w.cast_ray(&Ray::new(at + Vector::new(0.0, 0.5, 0.0), -Vector::Y), 1.0, true, filter)
                .map(|(_, t)| 0.5 - t).unwrap_or(0.0).clamp(-0.3, 0.3);
            drop = drop.min(dy);
            targets[k] = Vector::new(s.x, s.y + dy, s.z);
        }
        // the hips down by what the lower foot needs, then each ankle to its place, as much as `w` says
        if drop < 0.0 {
            for b in 0..NB {
                if b != FOOT_L && b != FOOT_R {
                    self.pose.pos[b].y += drop * w;
                }
            }
        }
        for (k, (a, b, c)) in [(THIGH_L, SHIN_L, FOOT_L), (THIGH_R, SHIN_R, FOOT_R)].into_iter().enumerate() {
            let now = self.pose.pos[c];
            leg_ik(&mut self.pose, a, b, c, now.lerp(targets[k], w));
        }
    }

    /// What the body is doing, for a test's read-out: 0 on its feet, 1 standing a shove out, 2 struck, 3 falling, 4 down
    /// and stirring, 5 limp, 6 getting up, 7 at the wheel; and for how long (s)
    pub fn mode(&self) -> (i32, f32) {
        match (self.state, self.ragdoll.as_ref()) {
            (State::Down, Some(r)) => (match r.mode { Mode::Balance => 1, Mode::Struck => 2, Mode::Fall => 3, Mode::Ground => 4, Mode::Limp => 5 }, r.time),
            (State::GettingUp, _) => (6, self.t),
            (State::Seated, _) => (7, 0.0),
            _ => (0, 0.0),
        }
    }

    /// the skeleton changed: the stance is worked out again
    pub fn reset_stance(&mut self) {
        self.stance = None;
    }

    /// knocked over: the ragdoll, from the pose it had and the way it was going, with `impulse` at its chest
    /// how fast they have fallen since they left the ground (m/s; 0 on it)
    pub fn fall_speed(&self) -> f32 { self.fall_v }

    pub fn knock(&mut self, ph: &mut Phys, anim: &Anim, impulse: Vector, extra_vel: Vector) {
        self.gesture = None;
        self.queued = None;
        self.trav_stop();
        self.dry();
        if self.state == State::Down || self.state == State::Seated {
            if let Some(r) = &self.ragdoll {
                r.push(ph, impulse);
            }
            return;
        }
        let turn = Rotation::from_rotation_y(self.yaw);
        // (posed once only, as someone just taken from the street is (traffic.rs adopt_person: made, one step, knocked),
        // there is no pose before this one: `prev` is still every bone at the origin, and its change over a step was each
        // bone's height in 1/120 s, 110 to 190 m/s upwards (they flew 170 m up). Their limbs then move with the body)
        let prev = if self.prev.pos[HIPS] == Vector::ZERO { &self.pose } else { &self.prev };
        let r = Ragdoll::new(ph, anim, self.skel, &self.pose, prev, self.root, turn, Vector::new(self.vel.x, 0.0, self.vel.z) + extra_vel);
        r.push(ph, impulse);
        // the capsule leaves the world while the body is down
        if let Some(c) = ph.w.bodies.get(self.body).and_then(|b| b.colliders().first().copied()) {
            if let Some(col) = ph.w.colliders.get_mut(c) {
                col.set_enabled(false);
            }
        }
        self.ragdoll = Some(r);
        self.state = State::Down;
    }

    /// Struck by a vehicle going at `vel` (centred at `from`): a light touch (under rag.shove m/s) staggers them back a step
    /// or two, facing it, when the game has the clip; harder, the ragdoll, struck (ragdoll.rs strike). True when they
    /// went down.
    pub fn struck(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits, vel: Vector, from: Vector) -> bool {
        let speed = Vector::new(vel.x, 0.0, vel.z).length();
        if speed < get(T::Shove) && matches!(self.state, State::Animated | State::GettingUp) {
            let Some(c) = g.moves.shoved.filter(|_| self.state == State::Animated && on(T::StaggerOn)) else {
                // (no stagger to play: a push the balance behaviour stands out, as a shove is)
                let up = Vector::new(0.0, speed * 0.15, 0.0);
                self.knock(ph, anim, (vel + up) * 30.0, vel * 0.6);
                return true;
            };
            {
                if !self.gesture.as_ref().is_some_and(|x| x.clip == c) {
                    let mut x = Gesture::new(anim, c, 0.0, Some(from));
                    // (turned to the car at once: the clip staggers back from what pushed)
                    let d = from - self.pos;
                    if d.x * d.x + d.z * d.z > 0.01 {
                        self.heading = d.x.atan2(d.z);
                    }
                    x.who = -1;
                    self.play(x, false);
                }
                return false;
            }
        }
        if matches!(self.state, State::Down | State::Seated) {
            if let Some(r) = self.ragdoll.as_mut() {
                r.strike(ph, vel * 0.6);
            }
            return false;
        }
        self.knock(ph, anim, Vector::ZERO, Vector::ZERO);
        if let Some(r) = self.ragdoll.as_mut() {
            r.strike(ph, vel);
        }
        true
    }

    fn down(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits) {
        // (in the water they float, and come to swimming: character/swim.rs)
        if self.wash_down(ph, anim) {
            return;
        }
        let Some(r) = self.ragdoll.as_mut() else { self.state = State::Animated; return };
        // the muscles aim at the standing pose (the behaviour bends it into a fall when it falls)
        let mut aim = Local::default();
        anim.sample(g.idle, self.idle_phase, &mut aim);
        let hips = ph.w.bodies[r.bodies[0]].translation();
        let ground = ph
            .w
            .cast_ray(&Ray::new(hips + Vector::new(0.0, 0.5, 0.0), -Vector::Y), 5.0, true, QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)))
            .map(|(_, t)| hips.y + 0.5 - t)
            .unwrap_or(hips.y - 0.9);
        r.step(ph, &aim, ground);
        let root = Vector::new(hips.x, ground, hips.z);
        r.read(ph, anim, root, &mut self.pose);
        self.root = root;
        self.yaw = 0.0;
        self.pos = root;
        // up again once it has lain still a while (never, killed)
        if self.dead {
            r.dead = true;
        } else if r.mode == Mode::Limp && r.time > get(T::GetUpWait) {
            self.get_up(ph, anim, g);
        } else if r.mode == Mode::Balance && r.time > get(T::StandOut) {
            // it stood the shove out
            self.get_up(ph, anim, g);
        }
    }

    /// From the ragdoll back on its feet: lying down (and the game has the clips), by a get-up clip from the back or
    /// the front, turned and placed so its first frame lies as the body does (head the same way, hips over the hips),
    /// and taken over from the lying pose; else (it stood a shove out, or no clip) the root under its hips, facing the
    /// way its chest faces, the lying pose's local turns blended away over GETUP seconds.
    fn get_up(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits) {
        let Some(r) = self.ragdoll.take() else { return };
        let chest = *ph.w.bodies[r.bodies[2]].rotation();
        let f = chest * Vector::Z;
        let up = chest * Vector::Y;
        let lying = r.mode != Mode::Balance;
        let clip = if !lying || !on(T::RiseClips) { None } else if f.y > 0.0 { g.moves.up_back.or(g.moves.up_front) } else { g.moves.up_front.or(g.moves.up_back) };
        let mut rise = None;
        let mut at = self.pos;
        // lying on its back the chest's up points to the sky: it gets up facing its feet's way
        let face = if up.y.abs() > 0.5 { Vector::new(-up.x * up.y.signum(), 0.0, -up.z * up.y.signum()) } else { Vector::new(f.x, 0.0, f.z) };
        let mut heading = if face.length() > 0.1 { face.x.atan2(face.z) } else { self.heading };
        if let Some(c) = clip.filter(|&c| c < anim.clips.len()) {
            let mut l0 = Local::default();
            anim.sample(c, 0.0, &mut l0);
            let mut p0 = BonePose::default();
            anim.fk(&l0, self.skel, &mut p0);
            // (the pose read from the ragdoll is about the root with the world's axes)
            let (ch, rh) = (p0.pos[HEAD] - p0.pos[HIPS], self.pose.pos[HEAD] - self.pose.pos[HIPS]);
            if ch.x * ch.x + ch.z * ch.z > 0.01 && rh.x * rh.x + rh.z * rh.z > 0.01 {
                heading = rh.x.atan2(rh.z) - ch.x.atan2(ch.z);
                let hips = self.root + self.pose.pos[HIPS];
                let off = Rotation::from_rotation_y(heading) * Vector::new(p0.pos[HIPS].x, 0.0, p0.pos[HIPS].z);
                at = Vector::new(hips.x - off.x, self.root.y, hips.z - off.z);
                rise = Some(Gesture::new(anim, c, 0.0, None));
            }
        }
        // the lying pose as local turns about the new root
        let turn_inv = Rotation::from_rotation_y(heading).inverse();
        let mut world = [Rotation::IDENTITY; NB];
        for b in 0..NB {
            world[b] = turn_inv * self.pose.rot[b];
        }
        for b in 0..NB {
            let p = PARENT[b];
            self.from.rot[b] = if p < 0 { world[b] } else { (world[p as usize].inverse() * world[b]).normalize() };
        }
        // (the hips where they lie, about the root it gets up from)
        let hips_rel = turn_inv * (self.root + self.pose.pos[HIPS] - at);
        let k = anim.heads[0][HIPS].y / anim.heads[self.skel.min(anim.heads.len() - 1)][HIPS].y;
        self.from.hips = anim.heads[0][HIPS] + (hips_rel - anim.heads[self.skel.min(anim.heads.len() - 1)][HIPS]) * k;
        r.remove(ph);
        self.heading = heading;
        self.vel = Vector::ZERO;
        self.t = 0.0;
        self.state = State::GettingUp;
        self.cut = true;
        self.pos = at;
        self.rise = rise;
        self.ease = 0.0;
        self.air = 0.0;
        self.leap = None;
        self.land = -1.0;
        self.crawl = false;
        if let Some(b) = ph.w.bodies.get_mut(self.body) {
            b.set_translation(self.pos + Vector::new(0.0, HALF + RADIUS, 0.0), true);
            if let Some(c) = b.colliders().first().copied() {
                if let Some(col) = ph.w.colliders.get_mut(c) {
                    col.set_enabled(true);
                }
            }
        }
    }

    /// at the wheel: out of the world and not drawn; or back on its feet at `at`
    pub fn seat(&mut self, ph: &mut Phys, seated: bool, at: Vector, heading: f32) {
        if let Some(r) = self.ragdoll.take() {
            r.remove(ph);
        }
        self.gesture = None;
        self.queued = None;
        self.trav_stop();
        self.dry();
        self.shown = false;
        self.ease = 0.0;
        self.state = if seated { State::Seated } else { State::Animated };
        self.cut = true;
        if !seated {
            self.pos = at;
            // (where they are drawn too: in the water the stroke starts from there)
            self.root = at;
            self.heading = heading;
            self.vel = Vector::ZERO;
        }
        if let Some(b) = ph.w.bodies.get_mut(self.body) {
            b.set_translation(self.pos + Vector::new(0.0, HALF + RADIUS, 0.0), true);
            if let Some(c) = b.colliders().first().copied() {
                if let Some(col) = ph.w.colliders.get_mut(c) {
                    col.set_enabled(!seated);
                }
            }
        }
    }

    pub fn remove(&mut self, ph: &mut Phys) {
        if let Some(r) = self.ragdoll.take() {
            r.remove(ph);
        }
        ph.w.remove_body(self.body);
    }

    /// the record and rows the page draws it from: root (3), yaw, variant, skeleton, state, cut, then the rows
    pub fn write(&self, anim: &Anim, out: &mut [f32]) {
        out[0] = self.root.x;
        out[1] = self.root.y;
        out[2] = self.root.z;
        out[3] = self.yaw;
        out[4] = self.variant as f32;
        out[5] = self.skel as f32;
        out[6] = match self.state { State::Animated => 0.0, State::Down => 1.0, State::GettingUp => 2.0, State::Seated => 3.0 };
        out[7] = self.cut as u32 as f32;
        anim.write_rows(&self.pose, &self.pose, self.skel, &mut out[crate::layout::CHR_HEAD..crate::layout::CHR_HEAD + ROWS]);
    }
}
