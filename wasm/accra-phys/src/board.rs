// Getting into a vehicle and out of it, door and all (Kobina, 30 Oct 2026: "add car door open get in and close door
// animations (including it's sounds)"). It was a cut: the player was at the wheel the step F was pressed, while the
// page swung the driver's door on a timer of its own and played a slam over the starter.
//
// By Mixamo's motion capture (Kobina chose it): Entering Car and Exiting Car, on the driver's side, the left, as the
// game's cars have it (they drive on the right). Their travel is kept in them (tools/npc/moves_bake.mjs, kind fixed) and
// they are played in the vehicle's frame, carried with it, placed so the clip's seated frame sits where the drivers'
// seat pose does (lib.rs set_seat_pose), the hips over the same point and facing forward. In: the player walks to
// where the clip starts (about 1.8 m out from the seat) and turns to face the car, then the clip: a step up, the left
// hand pulls the door open (its latch), a hand on the door and one on the frame, the turn, ducking in and down into the
// seat, the left hand out to pull the door shut (the slam), the hands to the wheel, blended into the seat pose; and drives
// (EV_ENTER: the starter). Out: the vehicle braked to a stop first, then the clip: the door pushed open from inside,
// the swing out onto the feet, turned back to push the door shut, a step away, and on their feet. Between the ground and
// the seat (marks in clips.game.json) the body's height goes from the ground's to the seat's, so a high seat or a low one
// takes the same clip. Mixamo's car is not the game's: placed by the seat alone, the person stood 0.3 m ahead of the
// door's handle and the door swung through their legs, so on their feet the clip is slid along the car until the hand
// that takes the handle (in, as the door opens; out, as it shuts) comes to the game's handle, the slide going as the body
// goes into the seat (or coming as it gets up). The door goes by the marks, and the hand that works it is put on it by IK.
//
// Up a truck's steps (Kobina, 30 Oct 2026: "if a vehicle's seating area is higher than saloon cars you climb onto the
// steps available first before entering, sometime even before opening and entering when it's really high"): where the
// model's door has steps under it (tools/npc/carpack.py steps_under: the sill over 0.6 m, steps no more than 0.42 m
// apart, the model's own or plain ones added), the take is in stretches: the car clip to where the body would go in,
// then up the steps facing the cab by Mixamo's ladder climb (a rung a foot, right first; its rise scaled to the
// steps', each foot put on its step and the hands on the door's frame by IK), then the car clip on from there, standing
// on the top step (its slide to the handle and its place eased out as the body goes into the seat). Where the handle is
// out of reach from the ground (the Ural's, at 1.9 m), the first steps are climbed before the door is opened. Out of a
// truck is the way in played backwards: out of the seat onto the top step facing the cab, down the steps, the door
// pushed shut from the ground, as truckers are taught (three points of contact, facing the cab).
//
// Taking a car from its driver (Kobina, 31 Oct 2026: "when you enter a car, the player char goes to sit on the NPC in
// the car, who vanishes after. let's make it such that the NPC gets down sometimes and runs or is pulled out and runs
// away or is tossed down sometime after their car door is open"): a car taken from the traffic has its driver at the
// wheel (traffic.rs adopt_car; drawn by the page as the street drew them). Once the player has the door open the clip
// holds there while the driver comes out, a person of the game's, the same one (a driver variant, the street drivers'
// look: src/npc/driver.ts driverLook), by the clip the player gets out by from where the door is open: three times in
// ten they get out and run, four in ten they are pulled out (their clip quicker, the player's right hand on them, the
// player back from the opening) and run, and three in ten they are pulled out and thrown down (the ragdoll, out from
// the car), get up and run. The clip holds until they are clear of the door. Then the clip goes on and the player drives off in a car left running.
//
// Without the clips (not loaded, or veh.boardClips off) it is posed: walked to a spot behind the door's handle and clear
// of its swing, the right hand reaches the handle and pulls the door open, from standing to the seat pose as the hips go
// over the sill, ducking under the roof, the left hand pulls it shut; out the same backwards.
//
// The door turns about its model's own front-left hinge (vehicles.json `panels`: set_doors, its pivot, full angle and
// window belt), how far open it is in the vehicle's record for the page to draw (V.door: src/game/draw.ts), the hands
// put on its handle and its inside grip by two-bone IK (character.rs reach). A motorbike, a vehicle with no seat or the
// player not on their feet is still a cut (lib.rs enter_vehicle), as is any test's or dev key's (`now`).
//
// Cost: one vehicle, one person, a clip sampled, a few turns and an IK or two a step while it lasts; nothing otherwise.
use crate::anim::{blend, leg_ik, Anim, BonePose, Local, FOOT_L, FOOT_R, HAND_L, HAND_R, HIPS, SHIN_L, SHIN_R, THIGH_L, THIGH_R};
use crate::character::{Character, State};
use crate::traffic::{Street, FLEE_RUN};
use crate::tune::{get, on, T};
use crate::vehicle::{astride, Vehicle};
use crate::world::{DT, G_ALL, G_BUILDING, G_GROUND};
use crate::{push_ev, Game, EV_LEAVE, MODEL_REC};
use rapier3d::prelude::*;

/// a door opened or shut: vehicle, 1 opened (its latch) or 0 shut (its slam), then where (city x, y, z) (src/game/sound.ts)
pub const EV_DOOR: f32 = 11.0;
/// a model's driver's door for set_doors: its hinge's pivot (x, z: the vehicle's frame, x forward and z right), its
/// full angle (rad, its sign the way out), its window's belt (y), 1 where the model has it; the steps up to it (none: 0):
/// its sill (y), its back edge (x), where along the steps are (x from, to), how far out their outer edge is (|z|), how
/// many (up to 4) and their tops (y); its handles, the door shut (outside x y z, inside x y z, 1 where the model has them:
/// tools/npc/carpack.py grips, or the editor's); and the model's steering wheel (its rim's middle, the way its face looks,
/// its radius, 1 where it has one)
pub const DOOR_REC: usize = 30;
/// The steering wheel turns this many times the road wheels' angle, and no further than STEER_MAX either way (rad): the
/// hands stay where they hold it, at GRIP either side of its top (rad: ten to two), a little in from its rim (RIM_HOLD of
/// the radius). The vehicles' program turns the model's wheel the same (src/npc/materials.ts STEER_TURN).
pub const STEER_TURN: f32 = 2.6;
pub const STEER_MAX: f32 = 1.75;
const GRIP: f32 = 0.96;
const RIM_HOLD: f32 = 0.97;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Phase {
    /// to the door (in)
    Walk,
    /// the vehicle braking to a stop (out)
    Stop,
    Open,
    /// in or out of the seat
    Move,
    Close,
}

#[derive(Clone, Copy)]
pub struct Board {
    pub slot: usize,
    /// getting in (else out)
    pub inward: bool,
    pub phase: Phase,
    /// seconds into the phase
    pub t: f32,
    /// the hips and the body's turn where the move began (the vehicle's frame)
    hip0: Vector,
    turn0: Rotation,
    /// the phase's door sound played
    sounded: bool,
    /// by the clip (else posed), and where it starts (the vehicle's frame: in, the spot walked to and the turn about up
    /// faced there), and the clip as it plays
    clip: bool,
    spot: Vector,
    face: f32,
    take: Option<Take>,
    /// a direction held (lib.rs board_want): gives up the walk to the door, and the end of the clip out
    held: bool,
    /// the car's driver out of it as the player takes it (a jack), and how long the clip has been held for it (s)
    jack: Option<Jack>,
    hold: f32,
}

/// how a jacked car's driver comes out of it
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum How {
    /// gets out and runs
    Out,
    /// pulled out, pushed off staggering, runs
    Pulled,
    /// pulled out and thrown down, gets up, runs
    Thrown,
}

/// A jack as it goes (jack_begin): how, the driver's person, seconds since the door opened, their way out (the clip out,
/// from where the door is open), how long they have been out (on their feet or thrown: below 0 not yet), and how long
/// since the player let go of the door (s)
#[derive(Clone, Copy)]
pub struct Jack {
    pub how: How,
    who: usize,
    t: f32,
    take: Take,
    out: f32,
    gone: f32,
}

/// A stretch of a take: a span of the car clip, or a climb up the steps by the ladder clip
#[derive(Clone, Copy, Default)]
struct Seg {
    /// when it starts on the take's clock and how long it lasts (s)
    at: f32,
    len: f32,
    /// the car clip, from this many of its seconds (else a climb, from the ladder clip's start)
    car: bool,
    from: f32,
    /// the level stood on (a span's), or climbed from and to (0 the ground, k the k-th step up)
    s0: usize,
    s1: usize,
    /// a span after a climb: how far its hips are from where the climb left them (the vehicle's frame, flat), eased
    /// out as the body goes into the seat
    off: Vector,
}

/// Getting in or out by the clip (character.rs Moves car_in, car_out): what was worked out as it began
#[derive(Clone, Copy)]
struct Take {
    clip: usize,
    /// its length and its marks (s): the door opening from and to, the body from the ground into the seat (out: from
    /// the seat onto the ground) from and to, the door shutting from and to
    len: f32,
    marks: [f32; 6],
    /// its stretches in order (ns of them: one span of the car clip where there are no steps) and its length on its
    /// clock (s); played backwards (out of a truck: the way in backwards, down its steps facing it) down to `end`
    segs: [Seg; 5],
    ns: usize,
    total: f32,
    back: bool,
    end: f32,
    /// the climbs': the ladder clip, its hips' rise over a loop (the rig's), its hips' height and its hips' joint at its
    /// start
    ladder: usize,
    rise: f32,
    lhy: f32,
    lanchor: Vector,
    /// the clip's frame into the seat pose's: its seated frame faces the model's +Z
    turn: Rotation,
    /// its hips' joint (the rig's) at its seated frame, and this person's hips' height there
    anchor: Vector,
    seat_hy: f32,
    /// on their feet, the clip slid by this (the vehicle's frame) to bring its hand to the door's handle
    slide: Vector,
    /// the ground it stands on (physics y)
    ground: f32,
    /// the pose it takes over from (in: the one walked up in; out: the seat's), in the seat pose's frame, and how far
    /// the hips were from the clip's (the vehicle's frame): both eased away over TAKE_IN
    from: Local,
    off: Vector,
    /// the latch (1) and the slam (2) played
    heard: u8,
}

/// seconds: the walk to the door at most (then put there), the stop at most, opening from outside and from inside,
/// in or out of the seat, shutting
const WALK_MAX: f32 = 10.0;
const STOP_MAX: f32 = 4.0;
const OPEN_T: f32 = 0.9;
const OPEN_IN_T: f32 = 0.7;
const MOVE_T: f32 = 1.15;
const CLOSE_T: f32 = 0.75;
/// the walk to the door (m/s), and how near is there (m)
const WALK_V: f32 = 1.5;
/// walking round a vehicle to its door: the line kept this far out of its body (m), and the corners made for this far
const CLEAR: f32 = 0.3;
const ROUND: f32 = 0.75;
const THERE: f32 = 0.12;
/// where one stands to open the door: behind its back edge and out from its skin (m), clear of its swing
const STAND_BACK: f32 = 0.42;
const STAND_OUT: f32 = 0.45;
/// the handle: in from the door's back edge and below the window's belt (m); the grip inside: along the door from its
/// back edge (its share of the length), below the belt and in from the skin (m)
const HANDLE_IN: f32 = 0.08;
const HANDLE_DOWN: f32 = 0.12;
const GRIP_ALONG: f32 = 0.45;
const GRIP_DOWN: f32 = 0.22;
const GRIP_IN: f32 = 0.08;
/// how far the trunk bends to clear the door's frame (rad), and how far round from facing out one turns after
/// stepping out (rad, towards the vehicle's back)
const DUCK: f32 = 0.55;
const OUT_TURN: f32 = 0.5;
/// by the clip: the turn to face the car before it at most (s), and near enough (rad); the clip's seconds the pose it
/// takes over from is blended away in, and the seat pose blended in at the end of getting in; a hand on the door from so
/// long before its mark and off it after (s)
const FACE_MAX: f32 = 0.7;
const FACED: f32 = 0.06;
const TAKE_IN: f32 = 0.4;
const SEAT_IN: f32 = 0.9;
const HAND_ON: f32 = 0.3;
const HAND_OFF: f32 = 0.2;
/// the clips' frames a second
const FPS: f32 = 30.0;
/// up the steps: a rung of the ladder clip (the rig's metres: the right foot one up by its frame 12, the left two by
/// 36), the clip's ankles above its ground at its start, the ladder clip's seconds for one move up and for two (feet
/// down after), a person's standing ankle over the ground (the rig's), how long a stretch takes over from the one
/// before (s), how high a handle is reached from where one stands (m, else the steps first), and the car clip's
/// seconds where it is about to reach for the handle (its frame 26: the climb first goes in there)
const RUNG: f32 = 0.255;
const RUNG0: f32 = 0.17;
const CLIMB_ONE: f32 = 0.47;
const CLIMB_TWO: f32 = 1.2;
const ANKLE: f32 = 0.105;
const XF: f32 = 0.35;
const REACH_UP: f32 = 1.55;
const BEFORE_HANDLE: f32 = 26.0 / FPS;
/// A jack: how much quicker the driver comes out when pulled, how far through going from the seat to the ground they are
/// thrown, how long after they are on their feet (or down) the clip goes on (s: out, pulled, thrown), how far back along
/// the car and out from it the player stands from the opening meanwhile (m), the throw (m/s out and up, and N s at the
/// chest)
const JACK_PULL: f32 = 1.7;
const THROW_AT: f32 = 0.92;
const JACK_GO: [f32; 3] = [0.45, 0.35, 0.3];
/// and while they are within JACK_GAP of the player's hips, at most JACK_CLEAR after they are out (m, s)
const JACK_GAP: f32 = 1.0;
const JACK_CLEAR: f32 = 2.5;
const JACK_BACK: f32 = 0.38;
const JACK_OUT: f32 = 0.12;
const THROW_V: (f32, f32) = (3.2, 1.3);
const THROW_J: f32 = 45.0;
/// the hips over a step's middle and out from it (m) as the climb starts, its feet then landing on the tread; the hand
/// rails in from the door frame's front and back edges and from the side (m)
const CLIMB_OUT: f32 = 0.10;
const RAIL_FRONT: f32 = 0.10;
const RAIL_BACK: f32 = 0.06;
const RAIL_IN: f32 = 0.04;

/// a vehicle's driver's door in its frame (x forward, y up, z right)
#[derive(Clone, Copy)]
struct Door {
    pivot: Vector,
    angle: f32,
    belt: f32,
    back: f32,
    seat: Vector,
    /// which way is out: -1 the left
    out: f32,
    /// the steps up to it (n of them, their tops), where along (x from, to), their outer edge (|z|), the sill, the
    /// door's back edge as the model has it
    n: usize,
    steps: [f32; 4],
    sx: [f32; 2],
    sz: f32,
    sill: f32,
    dback: f32,
    /// the model's handles (outside, inside), the door shut, where it has them
    marks: Option<(Vector, Vector)>,
}

impl Door {
    /// a point of the door (as it is shut) with the door `f` open
    fn at(&self, p: Vector, f: f32) -> Vector {
        self.pivot + Rotation::from_rotation_y(self.angle * f) * (p - self.pivot)
    }
    fn handle(&self, f: f32) -> Vector {
        self.at(self.marks.map(|m| m.0).unwrap_or(Vector::new(self.back + HANDLE_IN, self.belt - HANDLE_DOWN, self.pivot.z)), f)
    }
    fn grip(&self, f: f32) -> Vector {
        self.at(self.marks.map(|m| m.1).unwrap_or(Vector::new(self.back + (self.pivot.x - self.back) * GRIP_ALONG, self.belt - GRIP_DOWN, self.pivot.z - self.out * GRIP_IN)), f)
    }
    fn stand(&self) -> Vector {
        Vector::new(self.back - STAND_BACK, 0.0, self.pivot.z + self.out * STAND_OUT)
    }
    /// the height of level `i` (0 the ground, k the k-th step up: the vehicle's frame)
    fn level(&self, i: usize) -> f32 {
        if i == 0 { 0.0 } else { self.steps[(i - 1).min(3)] }
    }
    /// where on level `i` one stands to climb (the vehicle's frame): over the steps' middle and out from it
    fn foot_of(&self, i: usize) -> Vector {
        Vector::new(0.5 * (self.sx[0] + self.sx[1]), self.level(i), self.out * (self.sz - 0.115 + CLIMB_OUT))
    }
}

/// The way round a vehicle's footprint (its frame, flat: x along it, z across; half its length `hl` and width `hw`)
/// from `from` to `to`: None when the straight line is clear, else the corner to make for first, the shortest way by
/// one corner or two. Corners stand ROUND out from the body, the line kept CLEAR out of it (a person's half width and a
/// little), so a way along a side never touches it.
fn round_box(from: (f32, f32), to: (f32, f32), hl: f32, hw: f32) -> Option<(f32, f32)> {
    let (a, b) = (hl + CLEAR, hw + CLEAR);
    if !cuts_box(from, to, a, b) {
        return None;
    }
    let (ca, cb) = (hl + ROUND, hw + ROUND);
    let corners = [(ca, cb), (-ca, cb), (-ca, -cb), (ca, -cb)];
    let d = |p: (f32, f32), q: (f32, f32)| ((p.0 - q.0).powi(2) + (p.1 - q.1).powi(2)).sqrt();
    let mut best: Option<(f32, (f32, f32))> = None;
    for (i, &c1) in corners.iter().enumerate() {
        if cuts_box(from, c1, a, b) {
            continue;
        }
        // (by this corner alone, or on to the next one either way round)
        let mut try_way = |len: f32| {
            if best.is_none_or(|x| len < x.0) {
                best = Some((len, c1));
            }
        };
        if !cuts_box(c1, to, a, b) {
            try_way(d(from, c1) + d(c1, to));
        }
        for c2 in [corners[(i + 1) % 4], corners[(i + 3) % 4]] {
            if !cuts_box(c2, to, a, b) {
                try_way(d(from, c1) + d(c1, c2) + d(c2, to));
            }
        }
    }
    // (standing in the clearance itself, every way cuts it: out to the nearest corner first)
    Some(best.map(|b| b.1).unwrap_or_else(|| *corners.iter().min_by(|p, q| d(from, **p).total_cmp(&d(from, **q))).unwrap()))
}

/// whether the segment p..q passes through the inside of the box |x| < a, |z| < b (Liang and Barsky's clipping)
fn cuts_box(p: (f32, f32), q: (f32, f32), a: f32, b: f32) -> bool {
    let (dx, dz) = (q.0 - p.0, q.1 - p.1);
    let (mut t0, mut t1) = (0.0f32, 1.0f32);
    for (pp, qq) in [(-dx, p.0 + a), (dx, a - p.0), (-dz, p.1 + b), (dz, b - p.1)] {
        if pp.abs() < 1e-6 {
            if qq <= 0.0 {
                return false;
            }
        } else {
            let r = qq / pp;
            if pp < 0.0 { t0 = t0.max(r); } else { t1 = t1.min(r); }
        }
    }
    t1 - t0 > 1e-4
}

fn smooth(x: f32) -> f32 {
    let x = x.clamp(0.0, 1.0);
    x * x * (3.0 - 2.0 * x)
}

impl Game {
    /// vehicle `v`'s driver's door: its model's (set_doors), or one guessed from its seat and width
    fn door_of(&self, v: &Vehicle) -> Door {
        let m = &self.models[v.model as usize * MODEL_REC..(v.model as usize + 1) * MODEL_REC];
        let seat = Vector::new(m[8], m[9], m[10]);
        let d = self.doors.get(v.model as usize).copied().unwrap_or([0.0; DOOR_REC]);
        let (pivot, angle, belt) = if d[4] > 0.5 {
            (Vector::new(d[0], 0.0, d[1]), d[2], if d[3] > 0.0 { d[3] } else { seat.y + 0.5 })
        } else {
            (Vector::new(seat.x + 0.85, 0.0, -m[2] * 0.5), -1.1, seat.y + 0.5)
        };
        // (its back edge: a little behind the seat's hips, as a front door's is)
        let back = (seat.x - 0.2).clamp(pivot.x - 1.4, pivot.x - 0.8);
        let n = if d[4] > 0.5 { (d[10] as usize).min(4) } else { 0 };
        let marks = (d[4] > 0.5 && d[21] > 0.5).then(|| (Vector::new(d[15], d[16], d[17]), Vector::new(d[18], d[19], d[20])));
        Door { pivot, angle, belt, back, seat, out: if pivot.z < 0.0 { -1.0 } else { 1.0 }, n, steps: [d[11], d[12], d[13], d[14]], sx: [d[7], d[8]], sz: d[9],
            sill: d[5], dback: d[6], marks }
    }

    /// model `m`'s steering wheel (the vehicle's frame): its rim's middle, the way its face looks (back at the driver)
    /// and its radius, where it has one
    pub(crate) fn steering(&self, m: u32) -> Option<(Vector, Vector, f32)> {
        let d = self.doors.get(m as usize).filter(|d| d[29] > 0.5)?;
        Some((Vector::new(d[22], d[23], d[24]), Vector::new(d[25], d[26], d[27]).normalize_or(-Vector::X), d[28]))
    }

    /// the vehicle in `slot`'s place and turn, and its driver's door
    fn board_frame(&self, slot: usize) -> Option<(Vector, Rotation, Door)> {
        let v = self.vehicles.get(slot)?.as_ref()?;
        let b = self.ph.w.bodies.get(v.body)?;
        Some((b.translation(), *b.rotation(), self.door_of(v)))
    }

    /// the ground under a physics point, the vehicle `slot` aside
    fn board_ground(&self, p: Vector, slot: usize) -> f32 {
        let mut f = QueryFilter::default().groups(crate::world::groups(G_ALL, G_GROUND | G_BUILDING)).exclude_sensors();
        if let Some(Some(v)) = self.vehicles.get(slot) {
            f = f.exclude_rigid_body(v.body);
        }
        self.ph.w.cast_ray(&Ray::new(p + Vector::new(0.0, 2.0, 0.0), -Vector::Y), 6.0, true, f).map(|(_, t)| p.y + 2.0 - t).unwrap_or(p.y)
    }

    /// Starts getting in at the wheel of `slot` (lib.rs enter_vehicle): false when it cannot be walked through (a
    /// motorbike, no seat, the seat's pose not loaded, the player not standing, already at it): seated at once then.
    pub(crate) fn board_in(&mut self, slot: usize) -> bool {
        if self.board.is_some() || self.seat.is_none() || self.player < 0 {
            return false;
        }
        let Some(Some(v)) = self.vehicles.get(slot) else { return false };
        let m = &self.models[v.model as usize * MODEL_REC..];
        if astride(v.role) || m[11] < 0.5 || (self.ph.w.bodies[v.body].rotation() * Vector::Y).y < 0.7 {
            return false;
        }
        if !self.chars.get(self.player as usize).and_then(|c| c.as_ref()).is_some_and(|c| c.state == State::Animated) {
            return false;
        }
        let d = self.door_of(v);
        // (by the clip: where it starts and the way it faces there, worked out from its first and seated frames)
        let clip = self.gaits.moves.car_in.filter(|_| on(T::BoardClips)).zip(self.anim.as_ref());
        let (spot, face) = match clip {
            Some((m, a)) => clip_start(a, m, &d),
            None => (d.stand(), 0.0),
        };
        self.board = Some(Board { slot, inward: true, phase: Phase::Walk, t: 0.0, hip0: Vector::ZERO, turn0: Rotation::IDENTITY, sounded: false,
            clip: clip.is_some(), spot, face, take: None, held: false, jack: None, hold: 0.0 });
        true
    }

    /// Starts getting out of what the player drives (lib.rs exit_vehicle): the engine off and the brakes on at once.
    /// False when it cannot be walked through: out at once then.
    pub(crate) fn board_out(&mut self) -> bool {
        if self.board.is_some() || self.seat.is_none() || self.possessed < 0 || self.player < 0 {
            return false;
        }
        let slot = self.possessed as usize;
        let Some(Some(v)) = self.vehicles.get(slot) else { return false };
        let m = &self.models[v.model as usize * MODEL_REC..];
        if astride(v.role) || m[11] < 0.5 || (self.ph.w.bodies[v.body].rotation() * Vector::Y).y < 0.7 {
            return false;
        }
        if !self.chars.get(self.player as usize).and_then(|c| c.as_ref()).is_some_and(|c| c.state == State::Seated) {
            return false;
        }
        self.possessed = -1;
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            v.running = false;
        }
        push_ev(&mut self.ev, [EV_LEAVE, slot as f32, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        let clip = self.gaits.moves.car_out.is_some() && self.anim.is_some() && on(T::BoardClips);
        self.board = Some(Board { slot, inward: false, phase: Phase::Stop, t: 0.0, hip0: Vector::ZERO, turn0: Rotation::IDENTITY, sounded: false,
            clip, spot: Vector::ZERO, face: 0.0, take: None, held: false, jack: None, hold: 0.0 });
        true
    }

    /// whether the player is getting in or out
    pub(crate) fn boarding(&self) -> bool {
        self.board.is_some()
    }

    /// Given up part way (the vehicle gone, the player knocked over or moving off): on their feet where they are; the
    /// door left as it is.
    pub(crate) fn board_cancel(&mut self) {
        let Some(bd) = self.board.take() else { return };
        // (a driver being got out of it still in the seat: on their feet beside the door, to run as the others do)
        if let (Some(j), Some((vt, vr, d))) = (bd.jack, self.board_frame(bd.slot)) {
            let at = vt + vr * d.stand();
            let g = self.board_ground(at, bd.slot);
            if let Some(Some(c)) = self.chars.get_mut(j.who).filter(|c| c.as_ref().is_some_and(|c| c.state == State::Seated)) {
                let h = c.heading;
                c.seat(&mut self.ph, false, Vector::new(at.x, g, at.z), h);
            }
        }
        let mut stand = self.board_frame(bd.slot).map(|(t, r, d)| t + r * d.stand());
        // (part way through the clip and still more on their feet than in the seat: where they are drawn)
        if let (Some(k), Some(Some(c))) = (bd.take, self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0)) {
            let tc = (bd.t - bd.hold) * get(T::BoardRate);
            let across = seated_at(&k, car_clock(&k, if k.back { k.total - tc } else { tc }));
            if (if bd.inward || k.back { across } else { 1.0 - across }) < 0.5 {
                let at = Vector::new(c.root.x, k.ground, c.root.z);
                stand = Some(Vector::new(at.x, self.board_ground(at, bd.slot), at.z));
            }
        }
        if let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|_| self.player >= 0) {
            if c.state == State::Seated {
                let at = stand.unwrap_or(c.root);
                let h = c.heading;
                c.seat(&mut self.ph, false, at, h);
            }
        }
    }

    /// Before the people step: the player's way to the door while walking there (m/s, physics), else None. `moving`:
    /// a direction is held, which gives up the walk.
    pub(crate) fn board_want(&mut self, moving: bool) -> Option<Vector> {
        if let Some(b) = self.board.as_mut() {
            b.held = moving;
        }
        let bd = self.board.filter(|b| b.phase == Phase::Walk)?;
        if moving {
            self.board = None;
            return None;
        }
        let Some((t, r, _)) = self.board_frame(bd.slot) else {
            self.board_cancel();
            return None;
        };
        let to = t + r * bd.spot;
        let (me, heading) = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).map(|c| (c.pos, c.heading))?;
        let gap = Vector::new(to.x - me.x, 0.0, to.z - me.z);
        // (round the vehicle, not through it: Kobina, 5 Nov 2026, "if the hero is not at the driver side door, he weirdly
        // glides around the vehicle, instead of walking to the driver side door like will happen naturally": walked
        // straight at the door from the far side, they pressed into the body and slid along it facing it)
        let m = &self.models[self.vehicles[bd.slot].as_ref().map(|v| v.model).unwrap_or(0) as usize * MODEL_REC..];
        let (hl, hw) = (m[1] * 0.5, m[2] * 0.5);
        let inv = r.inverse();
        let local = |p: Vector| { let l = inv * (p - t); (l.x, l.z) };
        let (me_l, to_l) = (local(me), local(to));
        let aim = match round_box(me_l, to_l, hl, hw) {
            Some((x, z)) => t + r * Vector::new(x, 0.0, z),
            None => to,
        };
        let way = Vector::new(aim.x - me.x, 0.0, aim.z - me.z);
        if gap.length() < THERE || bd.t > WALK_MAX {
            if gap.length() >= THERE {
                // (held up on the way: put there)
                let g = self.board_ground(to, bd.slot);
                if let Some(Some(c)) = self.chars.get_mut(self.player as usize) {
                    let h = c.heading;
                    c.seat(&mut self.ph, false, Vector::new(to.x, g, to.z), h);
                }
            }
            self.board = Some(Board { phase: Phase::Open, t: 0.0, ..bd });
            return Some(Vector::ZERO);
        }
        // (slowing only at the door: round a corner at a walk)
        let pace = if way.length() + 0.01 < gap.length() { WALK_V } else { WALK_V.min(gap.length() * 4.0).max(0.4) };
        // (turned to face the way before going, as one does: a step taken while still turning, no stride sideways or
        // backwards; the turn itself needs a little pace: character.rs turns only towards a way asked faster than 0.2 m/s)
        let off = wrap(way.x.atan2(way.z) - heading);
        let pace = pace * ((off.cos() - 0.3) / 0.7).clamp(0.0, 1.0).max(0.25 / WALK_V);
        Some(way.normalize_or_zero() * pace)
    }

    /// After the step and seat_people: the door, the hands and the body through each phase, as they are this step.
    pub(crate) fn board_step(&mut self) {
        let Some(mut bd) = self.board else { return };
        let (Some((vt, vr, d)), Some(seat)) = (self.board_frame(bd.slot), self.seat) else {
            self.board_cancel();
            return;
        };
        let Some(a) = self.anim.as_ref() else { return };
        let gaits = self.gaits;
        let to_w = |p: Vector| vt + vr * p;
        // the body's turn at the seat (the model's +Z forward is the vehicle's +X)
        let seat_turn = seat_turn();
        let face = |c: &mut crate::character::Character, at: Vector| {
            let w = Vector::new(at.x - c.pos.x, 0.0, at.z - c.pos.z);
            if w.length() > 0.05 {
                let mut e = w.x.atan2(w.z) - c.heading;
                e = (e + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
                c.heading += e * (8.0 * DT).min(1.0);
            }
        };
        bd.t += DT;
        // (where one stands at the door, on the ground there: getting out ends there)
        let stand_w = to_w(d.stand());
        let stand_g = if !bd.inward && bd.phase == Phase::Move && !bd.clip { self.board_ground(stand_w, bd.slot) } else { stand_w.y };
        // (by the clip: the ground it starts on, in, or ends on, out, as it is about to begin)
        let slow = self.vehicles[bd.slot].as_ref().is_some_and(|v| v.speed.abs() < 0.8);
        let begin_out = !bd.inward && bd.phase == Phase::Stop && (slow || bd.t + DT > STOP_MAX);
        // (out of a truck: the way in backwards, down its steps, to where the way in starts)
        let down = !bd.inward && d.n > 0 && self.gaits.moves.ladder.is_some() && self.gaits.moves.car_in.is_some();
        let clip_ground = match (bd.clip, bd.inward, bd.phase) {
            (true, true, Phase::Open) => Some(self.board_ground(to_w(bd.spot), bd.slot)),
            (true, false, Phase::Stop) if begin_out && down => self.gaits.moves.car_in.map(|m| self.board_ground(to_w(clip_start(a, m, &d).0), bd.slot)),
            (true, false, Phase::Stop) if begin_out => self.gaits.moves.car_out.map(|(c, _)| {
                let (turn, anchor) = clip_frame(a, c, false);
                let mut l = Local::default();
                a.sample(c, 1.0 - 1.0 / a.clips[c].len.max(2) as f32, &mut l);
                self.board_ground(to_w(d.seat + seat_turn * (turn * flat(l.hips - anchor))), bd.slot)
            }),
            _ => None,
        };
        let mut door = self.vehicles[bd.slot].as_ref().map(|v| v.door).unwrap_or(0.0);
        let mut sound: Option<f32> = None;
        let mut next = None;
        let mut done = false;
        let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|_| self.player >= 0) else {
            self.board = None;
            return;
        };
        match (bd.inward, bd.phase) {
            (true, Phase::Walk) => {}
            // ---- by the clip
            (true, Phase::Open) if bd.clip => {
                // turned to face the car where the clip starts, then into it
                let f = vr * (Rotation::from_rotation_y(bd.face) * Vector::Z);
                let e = wrap(f.x.atan2(f.z) - c.heading);
                c.heading += e * (8.0 * DT).min(1.0);
                if let (true, Some(m), Some(g)) = (e.abs() < FACED || bd.t > FACE_MAX, gaits.moves.car_in, clip_ground) {
                    let k = take(a, c, m, true, false, gaits.moves.ladder, &seat, g, vt, vr, &d);
                    let hd = c.heading;
                    c.seat(&mut self.ph, true, c.pos, hd);
                    door = play(c, a, &k, 0.0, true, &seat, vt, vr, &d);
                    next = Some(Board { phase: Phase::Move, t: 0.0, take: Some(k), ..bd });
                }
            }
            (false, Phase::Stop) if bd.clip => {
                c.sit(a, &seat, to_w(d.seat), (vr * seat_turn).normalize());
                if let (true, Some(m), Some(g)) = (begin_out, if down { gaits.moves.car_in } else { gaits.moves.car_out }, clip_ground) {
                    let k = take(a, c, m, false, down, gaits.moves.ladder, &seat, g, vt, vr, &d);
                    door = play(c, a, &k, if down { k.total } else { 0.0 }, false, &seat, vt, vr, &d);
                    next = Some(Board { phase: Phase::Move, t: 0.0, take: Some(k), ..bd });
                }
            }
            (_, Phase::Move) if bd.take.is_some() => {
                let Some(mut k) = bd.take else { unreachable!() };
                let tc = (bd.t - bd.hold) * get(T::BoardRate);
                // (out of a truck, the take's clock runs backwards)
                let t = if k.back { (k.total - tc).max(k.end) } else { tc.min(k.total) };
                door = play(c, a, &k, t, bd.inward, &seat, vt, vr, &d);
                // the latch and the slam (backwards: the latch as the door leaves its shut, the slam as it comes back)
                let (ct, m) = (car_clock(&k, t), k.marks);
                let (latch, slam) = if k.back { (ct < m[5], ct <= m[0]) } else { (ct >= m[0], ct >= m[5]) };
                if latch && k.heard & 1 == 0 {
                    sound = Some(1.0);
                    k.heard |= 1;
                } else if slam && k.heard & 2 == 0 {
                    sound = Some(0.0);
                    k.heard |= 2;
                }
                bd.take = Some(k);
                // (off the steps, the door shut: where a direction held may end it)
                let off_steps = k.back && ct <= m[0] - HAND_OFF && t < k.segs[0].len;
                if bd.inward && tc >= k.total {
                    done = true;
                } else if !bd.inward && (if k.back { t <= k.end || (bd.held && off_steps) } else { tc >= k.len || (bd.held && tc > m[5] + HAND_OFF) }) {
                    // on their feet where the clip left them (a direction held: once the door is shut), facing as it
                    // faced, its pose blended into the walk's
                    let f = Rotation::from_rotation_y(c.yaw) * c.local.rot[HIPS] * Vector::Z;
                    let at = Vector::new(c.root.x, k.ground, c.root.z);
                    c.seat(&mut self.ph, false, at, f.x.atan2(f.z));
                    c.ease_from();
                    door = 0.0;
                    done = true;
                }
            }
            // ---- posed
            (true, Phase::Open) => {
                // facing the handle, the right hand to it, the door pulled open (its latch first), the hand off it
                let handle = to_w(d.handle(door));
                face(c, handle);
                if bd.t > 0.22 && !bd.sounded {
                    sound = Some(1.0);
                    bd.sounded = true;
                }
                door = smooth((bd.t - 0.25) / 0.45);
                let w = smooth(bd.t / 0.22) * (1.0 - smooth((bd.t - 0.72) / 0.18));
                c.reach(true, to_w(d.handle(door)), w);
                if bd.t >= OPEN_T {
                    let (h, hd) = (c.hips(), c.heading);
                    c.seat(&mut self.ph, true, c.pos, hd);
                    next = Some(Board { phase: Phase::Move, t: 0.0, hip0: vr.inverse() * (h - vt), turn0: vr.inverse() * Rotation::from_rotation_y(hd), sounded: false, ..bd });
                }
            }
            (true, Phase::Move) | (false, Phase::Move) => {
                // over the sill and down into the seat (or up and out): the hips go across first and down after (up
                // first and across after), the body from standing to seated as they go, ducking under the roof
                let u = (bd.t / MOVE_T).min(1.0);
                let (k, across, down) = if bd.inward { (u, smooth(u / 0.75), smooth((u - 0.2) / 0.8)) } else { (1.0 - u, 1.0 - smooth((u - 0.25) / 0.75), 1.0 - smooth(u / 0.8)) };
                let from = if bd.inward { bd.hip0 } else { d.stand() + Vector::new(0.0, a.heads[c.skel.min(a.heads.len() - 1)][HIPS].y, 0.0) };
                let end = d.seat;
                let hip = Vector::new(from.x + (end.x - from.x) * across, from.y + (end.y - from.y) * down, from.z + (end.z - from.z) * across);
                let turn0 = if bd.inward { bd.turn0 } else { Rotation::from_rotation_y(out_heading(&d)) };
                let turn = turn0.slerp(seat_turn, smooth(k * 1.2 - 0.1));
                c.board_pose(a, &gaits, &seat, smooth(k), DUCK * (std::f32::consts::PI * u).sin(), to_w(hip), (vr * turn).normalize());
                door = 1.0;
                if u >= 1.0 {
                    if bd.inward {
                        next = Some(Board { phase: Phase::Close, t: 0.0, sounded: false, ..bd });
                    } else {
                        // on their feet beside the door, facing out and back a little
                        let f = vr * (Rotation::from_rotation_y(out_heading(&d)) * Vector::Z);
                        c.seat(&mut self.ph, false, Vector::new(stand_w.x, stand_g, stand_w.z), f.x.atan2(f.z));
                        next = Some(Board { phase: Phase::Close, t: 0.0, sounded: false, ..bd });
                    }
                }
            }
            (true, Phase::Close) => {
                // seated, the left hand out to the door's grip, pulling it to: it swings faster as it goes, and slams
                c.sit(a, &seat, to_w(d.seat), (vr * seat_turn).normalize());
                let x = ((bd.t - 0.12) / 0.4).clamp(0.0, 1.0);
                door = 1.0 - x * x;
                let w = smooth(bd.t / 0.15) * (1.0 - smooth((bd.t - 0.55) / 0.2));
                c.reach(false, to_w(d.grip(door)), w);
                if door <= 0.0 && !bd.sounded {
                    sound = Some(0.0);
                    bd.sounded = true;
                }
                if bd.t >= CLOSE_T {
                    done = true;
                }
            }
            (false, Phase::Stop) => {
                c.sit(a, &seat, to_w(d.seat), (vr * seat_turn).normalize());
                if slow || bd.t > STOP_MAX {
                    next = Some(Board { phase: Phase::Open, t: 0.0, sounded: false, ..bd });
                }
            }
            (false, Phase::Open) => {
                // from inside: the left hand to the grip, the latch, the door pushed open
                c.sit(a, &seat, to_w(d.seat), (vr * seat_turn).normalize());
                if bd.t > 0.1 && !bd.sounded {
                    sound = Some(1.0);
                    bd.sounded = true;
                }
                door = smooth((bd.t - 0.12) / 0.4);
                let w = smooth(bd.t / 0.12) * (1.0 - smooth((bd.t - 0.5) / 0.18));
                c.reach(false, to_w(d.grip(door)), w);
                if bd.t >= OPEN_IN_T {
                    next = Some(Board { phase: Phase::Move, t: 0.0, sounded: false, ..bd });
                }
            }
            (false, Phase::Close) => {
                // turned back to the door, the right hand on it, pushed shut: the slam
                let handle = to_w(d.handle(door));
                face(c, handle);
                let x = ((bd.t - 0.25) / 0.35).clamp(0.0, 1.0);
                door = 1.0 - x * x;
                let w = smooth(bd.t / 0.25) * (1.0 - smooth((bd.t - 0.6) / 0.15));
                c.reach(true, to_w(d.handle(door)), w);
                if door <= 0.0 && !bd.sounded {
                    sound = Some(0.0);
                    bd.sounded = true;
                }
                if bd.t >= CLOSE_T {
                    done = true;
                }
            }
            (false, Phase::Walk) | (true, Phase::Stop) => done = true,
        }
        // the car's driver out of it, once the door is open: the clip held meanwhile
        if bd.inward && bd.phase == Phase::Move && !done {
            if let Some(k) = bd.take {
                let ct = car_clock(&k, ((bd.t - bd.hold) * get(T::BoardRate)).min(k.total));
                if bd.jack.is_none() && ct >= k.marks[1] && self.vehicles[bd.slot].as_ref().is_some_and(|v| v.driver) {
                    bd.jack = self.jack_begin(bd.slot, vt, vr, &d, &seat);
                }
            }
            if let Some(mut j) = bd.jack {
                if self.jack_step(&mut j, vt, vr, &d, &seat) {
                    bd.hold += DT;
                }
                bd.jack = Some(j);
            }
        }
        if let Some(Some(v)) = self.vehicles.get_mut(bd.slot) {
            v.door = door.clamp(0.0, 1.0);
        }
        if let Some(open) = sound {
            let p = to_w(d.handle(door));
            let (x, y, z) = ((p.x as f64 + self.ph.ox) as f32, p.y, (p.z as f64 - self.ph.oy) as f32);
            push_ev(&mut self.ev, [EV_DOOR, bd.slot as f32, open, x, y, z, 0.0, 0.0]);
        }
        if done {
            self.board = None;
            if bd.inward {
                self.possessed = bd.slot as i32;
                self.last_ridden = bd.slot as i32;
                self.take_wheel(bd.slot);
            }
        } else {
            self.board = Some(next.unwrap_or(bd));
        }
    }
}

impl Game {
    /// The jacked car's driver out of the seat (the top of this file): their person made where the page drew them, the
    /// same one, out by the clip out from where the door is open. None when there is nobody to make (no driver variants,
    /// no person's slot free, no clip out): they are gone from the seat as they were.
    fn jack_begin(&mut self, slot: usize, vt: Vector, vr: Rotation, d: &Door, seat: &Local) -> Option<Jack> {
        let v = self.vehicles.get_mut(slot)?.as_mut()?;
        v.driver = false;
        let (model, role) = (v.model, v.role);
        let w = self.traffic.wreck[slot];
        let out = self.gaits.moves.car_out?;
        let woman = driver_woman(w.paint, role, w.flags);
        let variant = *self.drivers.get(woman as usize).filter(|&&x| x != 255)?;
        let k = self.chars.iter().position(|c| c.is_none())?;
        let skel = self.skels.get(variant as usize).copied().unwrap_or(0) as usize;
        let at = vt + vr * d.seat;
        let f = vr * Vector::X;
        let mut c = Character::new(&mut self.ph, skel, variant as u32, at, f.x.atan2(f.z));
        c.seat(&mut self.ph, true, at, f.x.atan2(f.z));
        let a = self.anim.as_ref()?;
        // (the ground where the clip out leaves them)
        let (turn, anchor) = clip_frame(a, out.0, false);
        let mut l = Local::default();
        a.sample(out.0, 1.0 - 1.0 / a.clips[out.0].len.max(2) as f32, &mut l);
        let ground = self.board_ground(vt + vr * (d.seat + seat_turn() * (turn * flat(l.hips - anchor))), slot);
        let take = take(a, &c, out, false, false, None, seat, ground, vt, vr, d);
        play(&mut c, a, &take, take.marks[1], false, seat, vt, vr, d);
        let me = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0).map(|c| c.pos).unwrap_or(vt);
        self.chars[k] = Some(c);
        let mut look = [0.0; 10];
        look[..3].copy_from_slice(&[w.paint, model as f32, woman as u32 as f32]);
        // (who runs from: the player and the car between them)
        let from = (me + vt) * 0.5;
        self.traffic.street[k] = Street::own(look, from, FLEE_RUN, true);
        let how = match (get(T::JackHow) as u32, crate::hash32(((self.ph.time * 977.0) as u32) ^ (slot as u32).wrapping_mul(0x9e37_79b9)) % 10) {
            (1, _) | (0, 0..=2) => How::Out,
            (2, _) | (0, 3..=6) => How::Pulled,
            _ => How::Thrown,
        };
        Some(Jack { how, who: k, t: 0.0, take, out: -1.0, gone: 0.0 })
    }

    /// A step of a jack: the driver out of the seat and onto their feet (or thrown down), the player back from the
    /// opening meanwhile, a hand on them when pulling. True while the player's clip is held for it.
    fn jack_step(&mut self, j: &mut Jack, vt: Vector, vr: Rotation, d: &Door, seat: &Local) -> bool {
        j.t += DT;
        let Some(a) = self.anim.as_ref() else { return false };
        let m = j.take.marks;
        let pull = j.how != How::Out;
        let rate = get(T::BoardRate) * if pull { JACK_PULL } else { 1.0 };
        let me = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0).map(|c| c.hips()).unwrap_or(vt);
        let outward = vr * Vector::new(0.0, 0.0, d.out);
        let mut grab = None;
        match self.chars.get_mut(j.who) {
            Some(Some(c)) if j.out < 0.0 => {
                let tn = (m[1] + j.t * rate).min(j.take.len);
                play(c, a, &j.take, tn, false, seat, vt, vr, d);
                // (where the player's hand takes them: the near shoulder)
                let up = Rotation::from_rotation_y(c.yaw);
                grab = Some(c.root + up * (c.pose.pos[crate::anim::UARM_L] * 0.6 + c.pose.pos[crate::anim::CHEST] * 0.4));
                let ground = j.take.ground;
                if j.how == How::Thrown && tn >= m[2] + THROW_AT * (m[3] - m[2]) {
                    let h = c.heading;
                    c.seat(&mut self.ph, false, Vector::new(c.root.x, ground, c.root.z), h);
                    let back = vr * Vector::new(-0.35, 0.0, 0.0);
                    let v = (outward + back).normalize() * THROW_V.0 + Vector::new(0.0, THROW_V.1, 0.0);
                    c.knock(&mut self.ph, a, (outward + back).normalize() * THROW_J, v);
                    // (thrown: down, no balance to stand it out)
                    if let Some(r) = c.ragdoll.as_mut() {
                        r.fall_now();
                    }
                    j.out = 0.0;
                } else if tn >= m[3] + 0.2 || tn >= j.take.len {
                    // on their feet where the clip has them, facing as it faces
                    let f = Rotation::from_rotation_y(c.yaw) * c.local.rot[HIPS] * Vector::Z;
                    c.seat(&mut self.ph, false, Vector::new(c.root.x, ground, c.root.z), f.x.atan2(f.z));
                    c.ease_from();
                    j.out = 0.0;
                }
            }
            _ => j.out = j.out.max(0.0) + DT,
        }
        // (held a moment after they are out, and while they are still at the door, at most JACK_CLEAR)
        let at_door = self.chars.get(j.who).and_then(|c| c.as_ref()).is_some_and(|c| {
            let h = c.hips();
            Vector::new(h.x - me.x, 0.0, h.z - me.z).length() < JACK_GAP
        });
        let held = j.out < JACK_GO[j.how as usize] || (at_door && j.out < JACK_CLEAR);
        if !held {
            j.gone += DT;
        }
        // the player: back from the opening while they come out (not on a truck's steps), a hand on them pulling
        if let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|_| self.player >= 0) {
            let w = smooth(j.t / 0.3) * (1.0 - smooth(j.gone / 0.3));
            if d.n == 0 && w > 0.0 {
                c.root += vr * Vector::new(-JACK_BACK, 0.0, d.out * JACK_OUT) * w;
            }
            if let (true, Some(g)) = (pull, grab) {
                c.reach(true, g, smooth(j.t / 0.2));
            }
        }
        held
    }
}

/// a car taken from the street has a woman at its wheel one time in three where it is a private car (role up to 3, not a
/// taxi: flags 2), as the page draws its drivers (src/game/draw.ts driverWoman, by the paint's bits)
pub(crate) fn driver_woman(paint: f32, role: u32, flags: f32) -> bool {
    paint > 0.0 && role <= 3 && (flags as u32) & 2 == 0 && crate::hash32(paint.to_bits()) % 3 == 0
}

/// the turn about up (the vehicle's frame: its +Z the body's forward) one faces after stepping out: out from the door
/// (the left's -z is a half turn), round towards the vehicle's back by OUT_TURN
fn out_heading(d: &Door) -> f32 {
    (if d.out < 0.0 { std::f32::consts::PI } else { 0.0 }) - d.out * OUT_TURN
}

/// the drivers' seat pose's turn into the vehicle's frame: the model's +Z forward is the vehicle's +X
fn seat_turn() -> Rotation {
    Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2)
}

fn flat(v: Vector) -> Vector {
    Vector::new(v.x, 0.0, v.z)
}

/// Where the hands hold a steering wheel (its middle `c`, its face looking `n`, radius `r`: the vehicle's frame) turned
/// `steer` (the road wheels' angle, rad, right +): the left hand's and the right's, ten to two turned with it (clockwise
/// as the driver sees it for a turn to the right)
pub(crate) fn rim_hands(c: Vector, n: Vector, r: f32, steer: f32) -> [Vector; 2] {
    let top = (Vector::Y - n * n.dot(Vector::Y)).normalize_or(Vector::Y);
    let right = top.cross(n);
    let a = (steer * STEER_TURN).clamp(-STEER_MAX, STEER_MAX);
    let at = |phi: f32| c + (top * phi.cos() + right * phi.sin()) * r * RIM_HOLD;
    [at(a - GRIP), at(a + GRIP)]
}

/// Where the car clip `m` (the way in) starts (the vehicle's frame) and which way it faces there (its turn about up),
/// worked out from its first and seated frames
fn clip_start(a: &Anim, m: (usize, [f32; 6]), d: &Door) -> (Vector, f32) {
    let (c, marks) = m;
    let (turn, anchor) = clip_frame(a, c, true);
    let mut l = Local::default();
    a.sample(c, 0.0, &mut l);
    let f = seat_turn() * turn * l.rot[HIPS] * Vector::Z;
    (d.seat + seat_turn() * turn * flat(l.hips - anchor) + clip_slide(a, c, marks[0], turn, anchor, d), f.x.atan2(f.z))
}

fn wrap(a: f32) -> f32 {
    (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}

/// clip `c` at `t` seconds into it, its last frame held (sample wraps round)
fn sample_at(a: &Anim, c: usize, t: f32, out: &mut Local) {
    let n = a.clips.get(c).map(|c| c.len.max(1) as f32).unwrap_or(1.0);
    a.sample(c, (t * FPS / n).clamp(0.0, (n - 1.0) / n), out);
}

/// a car clip's frame turned into the seat pose's (its seated frame, the last getting in and the first getting out,
/// facing the model's +Z), and its hips' joint there
fn clip_frame(a: &Anim, c: usize, inward: bool) -> (Rotation, Vector) {
    let mut l = Local::default();
    sample_at(a, c, if inward { f32::MAX } else { 0.0 }, &mut l);
    let f = l.rot[HIPS] * Vector::Z;
    (Rotation::from_rotation_y(-f.x.atan2(f.z)), l.hips)
}

/// How far (the vehicle's frame, flat) the car clip `c` is slid so that its left hand at `at` (a part of it: the mark
/// where it takes the door's handle) is at the door's handle, the door shut: Mixamo's car has its handle elsewhere
fn clip_slide(a: &Anim, c: usize, at: f32, turn: Rotation, anchor: Vector, d: &Door) -> Vector {
    let mut l = Local::default();
    a.sample(c, at.min(0.999), &mut l);
    let mut p = BonePose::default();
    a.fk(&l, 0, &mut p);
    let hand = d.seat + seat_turn() * (turn * flat(p.pos[HAND_L] - anchor));
    flat(d.handle(0.0) - hand)
}

/// The clip `m` begun for the player `c` (in, from the pose walked up in; out, from the seat pose), on `ground`; up the
/// door's steps by the ladder clip where it has them, and where `back` the way in played backwards (out of a truck)
#[allow(clippy::too_many_arguments)]
fn take(a: &Anim, c: &crate::character::Character, m: (usize, [f32; 6]), inward: bool, back: bool, ladder: Option<usize>, seat: &Local, ground: f32,
        vt: Vector, vr: Rotation, d: &Door) -> Take {
    let (clip, marks) = m;
    let into = inward || back;
    let len = a.clips[clip].len.max(1) as f32 / FPS;
    let (turn, anchor) = clip_frame(a, clip, into);
    let (rig, own) = (a.heads[0][HIPS], a.heads[c.skel.min(a.heads.len() - 1)][HIPS]);
    let seat_hy = own.y + (anchor.y - rig.y) * own.y / rig.y;
    let slide = clip_slide(a, clip, if into { marks[0] } else { marks[5] }, turn, anchor, d);
    let (from, off) = if inward {
        let mut from = c.local;
        from.rot[HIPS] = ((vr * seat_turn()).inverse() * Rotation::from_rotation_y(c.yaw) * from.rot[HIPS]).normalize();
        from.hips = Vector::new(rig.x, from.hips.y, rig.z);
        let mut l = Local::default();
        a.sample(clip, 0.0, &mut l);
        let start = d.seat + seat_turn() * (turn * flat(l.hips - anchor)) + slide;
        (from, flat(vr.inverse() * (c.hips() - vt) - start))
    } else {
        (*seat, Vector::ZERO)
    };
    let one = Seg { at: 0.0, len, car: true, ..Default::default() };
    let mut k = Take { clip, len, marks: marks.map(|x| x * len), turn, anchor, seat_hy, slide, ground, from, off, heard: 0, segs: [one; 5], ns: 1, total: len,
        back, end: 0.0, ladder: 0, rise: 0.0, lhy: 0.0, lanchor: Vector::ZERO };
    let Some(lc) = ladder.filter(|_| into && d.n > 0) else { return k };
    // the ladder clip: its hips at its start, and how much higher a loop leaves them
    let mut l = Local::default();
    let n = a.clips[lc].len.max(2) as f32;
    a.sample(lc, 0.0, &mut l);
    (k.ladder, k.lhy, k.lanchor) = (lc, l.hips.y, l.hips);
    a.sample(lc, (n - 1.0) / n, &mut l);
    let h1 = l.hips.y;
    a.sample(lc, (n - 2.0) / n, &mut l);
    k.rise = 2.0 * h1 - l.hips.y - k.lhy;
    // the stretches: the steps climbed where the body would go in, or first those that bring the handle into reach
    let first = (0..=d.n).find(|&i| d.handle(0.0).y - d.level(i) <= REACH_UP).unwrap_or(d.n);
    let c1 = k.marks[2];
    let plan: &[(bool, f32, f32, usize, usize)] = if first == 0 {
        &[(true, 0.0, c1, 0, 0), (false, 0.0, 0.0, 0, d.n), (true, c1, len, d.n, d.n)]
    } else if first < d.n {
        &[(true, 0.0, BEFORE_HANDLE, 0, 0), (false, 0.0, 0.0, 0, first), (true, BEFORE_HANDLE, c1, first, first), (false, 0.0, 0.0, first, d.n), (true, c1, len, d.n, d.n)]
    } else {
        &[(true, 0.0, BEFORE_HANDLE, 0, 0), (false, 0.0, 0.0, 0, d.n), (true, BEFORE_HANDLE, len, d.n, d.n)]
    };
    let (mut at, mut climbed) = (0.0, Vector::ZERO);
    for (j, &(car, f0, f1, s0, s1)) in plan.iter().enumerate() {
        let mut g = Seg { at, len: if car { f1 - f0 } else { climb_len(s1 - s0, n / FPS) }, car, from: f0, s0, s1, off: Vector::ZERO };
        if car && j > 0 {
            // (from where the climb left the hips)
            g.off = climbed - car_hip(a, &k, f0, d);
        } else if !car {
            let mut l = Local::default();
            ladder_at(a, &k, g.len, &mut l);
            climbed = flat(d.foot_of(s0) + ladder_turn(d) * flat(l.hips - k.lanchor));
        }
        k.segs[j] = g;
        at += g.len;
    }
    (k.ns, k.total) = (plan.len(), at);
    // (backwards, it ends once the door is shut behind, or off the steps)
    k.end = (k.segs[0].len - 0.05).min(k.marks[0] - 0.1).max(0.0);
    k
}

/// the ladder clip's seconds for `moves` rungs up, its feet down after (its loop `p` s long: two moves)
fn climb_len(moves: usize, p: f32) -> f32 {
    let pairs = (moves / 2) as f32 * p;
    if moves % 2 == 1 { pairs + CLIMB_ONE } else if moves > 0 { pairs - (p - CLIMB_TWO) } else { 0.0 }
}

/// the ladder clip at `u` seconds into a climb (looping: its hips' height carried on by its rise a loop, put back in
/// the result's hips)
fn ladder_at(a: &Anim, k: &Take, u: f32, l: &mut Local) {
    let n = a.clips[k.ladder].len.max(2) as f32;
    let q = (u * FPS / n).floor();
    a.sample(k.ladder, ((u * FPS - q * n) / n).min((n - 1.0) / n), l);
    l.hips.y += q * k.rise;
}

/// the ladder clip's frame into the vehicle's: facing the door's side of the car (Mixamo's +Z into it)
fn ladder_turn(d: &Door) -> Rotation {
    if d.out < 0.0 { Rotation::IDENTITY } else { Rotation::from_rotation_y(std::f32::consts::PI) }
}

/// how far into the seat the car clip has the body at its `ct` seconds (0 on its feet .. 1 seated)
fn seated_at(k: &Take, ct: f32) -> f32 {
    smooth((ct - k.marks[2]) / (k.marks[3] - k.marks[2]).max(0.01))
}

/// where the car clip has its hips at its `ct` seconds (the vehicle's frame, flat): placed by the seat, slid to the
/// handle on its feet
fn car_hip(a: &Anim, k: &Take, ct: f32, d: &Door) -> Vector {
    let mut l = Local::default();
    sample_at(a, k.clip, ct, &mut l);
    flat(d.seat + seat_turn() * (k.turn * flat(l.hips - k.anchor)) + k.slide * (1.0 - seated_at(k, ct)))
}

/// the car clip's seconds at `t` on the take's clock (a climb: where it stands still meanwhile)
fn car_clock(k: &Take, t: f32) -> f32 {
    let i = (0..k.ns).rev().find(|&i| t >= k.segs[i].at).unwrap_or(0);
    let s = &k.segs[i];
    if s.car {
        s.from + (t - s.at).clamp(0.0, s.len)
    } else {
        k.segs[(i + 1).min(k.ns - 1)].from
    }
}

/// A stretch's pose at a moment: the clip's local pose (its hips' turn into the seat pose's frame, its hips' joint at
/// the rig's x and z), where its hips go (the vehicle's frame, flat), its root's height (physics); the car clip's
/// seconds; how much of it is a climb, where its feet go up the steps (physics y) and where its hands are (the
/// vehicle's frame, before they are put on the door's frame)
struct Frame {
    l: Local,
    hip: Vector,
    root: f32,
    ct: f32,
    climb: f32,
    feet: [f32; 2],
    hands: [Vector; 2],
}

impl Frame {
    /// this one taken over from `o` by `w` (0 all `o`)
    fn over(&mut self, o: &Frame, w: f32) {
        let mut l = o.l;
        blend(&mut l, &self.l, w);
        self.l = l;
        self.hip = o.hip.lerp(self.hip, w);
        self.root = o.root + (self.root - o.root) * w;
        self.feet = [o.feet[0] + (self.feet[0] - o.feet[0]) * w, o.feet[1] + (self.feet[1] - o.feet[1]) * w];
        self.hands = [o.hands[0].lerp(self.hands[0], w), o.hands[1].lerp(self.hands[1], w)];
        self.climb = o.climb + (self.climb - o.climb) * w;
    }
}

/// Stretch `i` of take `k` at `u` seconds into it, for the player `c`
#[allow(clippy::too_many_arguments)]
fn frame(a: &Anim, c: &crate::character::Character, k: &Take, i: usize, u: f32, into: bool, w_in: f32, seat: &Local, vt: Vector, vr: Rotation, d: &Door) -> Frame {
    let s = &k.segs[i];
    let mut l = Local::default();
    let rig = a.heads[0][HIPS];
    let own = a.heads[c.skel.min(a.heads.len() - 1)][HIPS];
    let f = own.y / rig.y;
    // the level stood on, or climbed from
    let level = |i: usize| (vt + vr * d.foot_of(i)).y;
    let (hip, root, ct, climb, mut feet_to) = if s.car {
        let ct = s.from + u;
        sample_at(a, k.clip, ct, &mut l);
        let trav = flat(l.hips - k.anchor);
        l.hips = Vector::new(rig.x, l.hips.y, rig.z);
        l.rot[HIPS] = (k.turn * l.rot[HIPS]).normalize();
        // getting in, into the seat pose at its end: `ws` the seat pose's share
        let ws = if into { smooth((ct - (k.len - SEAT_IN)) / (SEAT_IN * 0.8)) } else { 1.0 - w_in };
        if into && ws > 0.0 {
            blend(&mut l, seat, ws);
        }
        // the body's height: the level's while it stands, the seat's while it sits (its hips where the seat pose has
        // them, as the seat pose comes in), between the two marks
        let hy = own.y + (l.hips.y - rig.y) * f;
        let seated = seated_at(k, ct);
        let g = if s.s0 == 0 { k.ground } else { level(s.s0) };
        let seat_w = vt + vr * d.seat;
        let root = g + (seat_w.y + (hy - k.seat_hy) * (1.0 - ws) - hy - g) * seated;
        let hip = d.seat + seat_turn() * (k.turn * trav) + k.slide * (1.0 - seated) + s.off * (1.0 - seated);
        (hip, root, ct, 0.0, None)
    } else {
        // up the steps: the ladder clip, its rise scaled to the steps' (`e`: the steps' metres a metre of its)
        ladder_at(a, k, u, &mut l);
        let trav = flat(l.hips - k.lanchor);
        let hy = l.hips.y;
        l.hips = Vector::new(rig.x, k.lhy, rig.z);
        l.rot[HIPS] = (seat_turn().inverse() * ladder_turn(d) * l.rot[HIPS]).normalize();
        let e = (d.level(s.s1) - d.level(s.s0)) / ((s.s1 - s.s0).max(1) as f32 * RUNG);
        let root = level(s.s0) + (hy - k.lhy) * e;
        let hip = flat(d.foot_of(s.s0) + ladder_turn(d) * trav);
        // (the car clip stands where the next span takes it up)
        (hip, root, k.segs[(i + 1).min(k.ns - 1)].from, 1.0, Some((level(s.s0), hy, e)))
    };
    // the feet's heights and the hands where the pose has them (a climb's feet on its steps: each as high over its
    // level as the clip has it over its rung, scaled as the rise is)
    let mut p = BonePose::default();
    a.fk(&l, c.skel, &mut p);
    let turn = vr * seat_turn();
    let mut feet = [root + p.pos[FOOT_L].y, root + p.pos[FOOT_R].y];
    if let Some((g0, hy, e)) = feet_to.take() {
        for (j, b) in [FOOT_L, FOOT_R].into_iter().enumerate() {
            let rung = p.pos[b].y / f - k.lhy + hy;
            feet[j] = g0 + ANKLE * f + (rung - RUNG0).max(0.0) * e;
        }
    }
    // (the hands in the vehicle's frame: the pose turned as pose_at turns it, about its hips)
    let fw = turn * Vector::Z;
    let about = Rotation::from_rotation_y(fw.x.atan2(fw.z));
    let hips_m = p.pos[HIPS];
    let hand = |b: usize| {
        let w = about * (p.pos[b] - hips_m);
        let pw = vt + vr * hip;
        vr.inverse() * (Vector::new(pw.x + w.x, root + p.pos[b].y, pw.z + w.z) - vt)
    };
    let hands = [hand(HAND_L), hand(HAND_R)];
    Frame { l, hip, root, ct, climb, feet, hands }
}

/// The take's pose at `t` on its clock drawn in the vehicle (at `vt`, turned `vr`), and how far open the door is then;
/// the left hand on it while it works it (in: its handle opening, its grip shutting; out the other way round), and up
/// the steps each foot on its step and the hands on the door's frame.
#[allow(clippy::too_many_arguments)]
fn play(c: &mut crate::character::Character, a: &Anim, k: &Take, t: f32, inward: bool, seat: &Local, vt: Vector, vr: Rotation, d: &Door) -> f32 {
    let into = inward || k.back;
    let i = (0..k.ns).rev().find(|&i| t >= k.segs[i].at).unwrap_or(0);
    let s = k.segs[i];
    let u = (t - s.at).clamp(0.0, s.len);
    // taken over from the pose walked up in (in, its first seconds)
    let w_in = if inward { smooth(t / TAKE_IN) } else { 1.0 };
    let mut fr = frame(a, c, k, i, u, into, w_in, seat, vt, vr, d);
    // taken over from the stretch before
    if i > 0 && u < XF {
        let o = frame(a, c, k, i - 1, k.segs[i - 1].len, into, w_in, seat, vt, vr, d);
        fr.over(&o, smooth(u / XF));
    }
    if w_in < 1.0 {
        let mut b = k.from;
        blend(&mut b, &fr.l, w_in);
        fr.l = b;
        fr.hip += k.off * (1.0 - w_in);
    }
    c.pose_at(a, &fr.l, (vr * seat_turn()).normalize(), vt + vr * fr.hip, fr.root);
    // up the steps: each foot on its step, the hands on the door's frame (its front edge the left's, facing it)
    if fr.climb > 0.0 {
        for (j, (th, sh, ft)) in [(THIGH_L, SHIN_L, FOOT_L), (THIGH_R, SHIN_R, FOOT_R)].into_iter().enumerate() {
            let now = c.pose.pos[ft];
            let dy = fr.feet[j] - (c.root.y + now.y);
            if dy.abs() > 1e-3 {
                leg_ik(&mut c.pose, th, sh, ft, now + Vector::new(0.0, dy, 0.0));
            }
        }
        let z = d.out * (d.sz - 0.18 - RAIL_IN);
        let back = if d.dback != 0.0 { d.dback } else { d.back };
        let rail = |x: f32, h: Vector| vt + vr * Vector::new(x, h.y.clamp(d.sill + 0.1, d.belt + 0.3), z);
        c.reach(false, rail(d.pivot.x - RAIL_FRONT, fr.hands[0]), fr.climb);
        c.reach(true, rail(back + RAIL_BACK, fr.hands[1]), fr.climb);
    }
    // the door by the marks: swung open as the hand pulls or pushes it, shut faster as it goes
    let ct = fr.ct;
    let m = &k.marks;
    let door = if ct < m[4] {
        smooth((ct - m[0]) / (m[1] - m[0]).max(0.01))
    } else {
        let x = ((ct - m[4]) / (m[5] - m[4]).max(0.01)).clamp(0.0, 1.0);
        1.0 - x * x
    };
    let on_door = |a0: f32, b0: f32| smooth((ct - (a0 - HAND_ON)) / HAND_ON) * (1.0 - smooth((ct - b0) / HAND_OFF));
    let (opening, shutting) = if into { (d.handle(door), d.grip(door)) } else { (d.grip(door), d.handle(door)) };
    let w = on_door(m[0], m[1]) * (1.0 - fr.climb);
    if w > 0.0 {
        c.reach(false, vt + vr * opening, w);
    }
    let w = on_door(m[4], m[5]) * (1.0 - fr.climb);
    if w > 0.0 {
        c.reach(false, vt + vr * shutting, w);
    }
    door
}
