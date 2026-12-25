// On a bicycle (Kobina, 31 Oct 2026: "Let's add bicycle riding"): the player rides one of the game's bicycles
// (tools/npc/bikes.py; vehicle.rs ROLE_BIKE) as themselves, drawn on it each step after the physics' (the step's
// ride_people): the drivers' seat pose (rage.rs set_seat_pose) bent forward over the bars by the bike's own lean (a
// city bike's rider sits up, a road bike's is low), its hips over the saddle, turned and leaning as the bike is; the
// feet on the pedals where the cranks have them (two-bone IK, the ankle a foot's length behind the pedal's spindle),
// going round as the bike is pedalled and still as it coasts; the hands on the grips, turning with the bars. Stopped,
// the left foot comes off its pedal onto the ground beside the bike. Getting on (F, lib.rs enter_vehicle), the player
// walks to its left side by the saddle (a direction held gives it up, as at a car's door) and eases from standing there
// into the seat over MOUNT s, turning from their own way to the bike's; getting off, they stand beside it, on its left.
// A bike (a bicycle or an okada) lying on its side is picked up as they get on (pick_up: Kobina, 1 Nov 2026, "when I
// fall, I'm unable to ride, again": it lay where it fell, and the crash check threw them off it again at once); and a
// bike moving is braked to a stop before they get off (lib.rs exit_vehicle: they used to stand where F was pressed while
// it went on without them, tens of metres).
//
// Each bike's numbers come from the page (lib.rs set_bikes, BIKE_REC a model: src/workers/game.worker.ts bikeTable,
// from vehicles.json `bike`), in the model's frame (x forward, y up, z right).
//
// A quad bike (vehicle.rs ROLE_QUAD, tools/npc/quad.py) is ridden the same way: walked to on its left, got on, sat
// astride with the hands on its grips; its feet stay on its boards (cranks of no length where they are) and none comes
// down as it stops, its four wheels hold it.
//
// Cost: the player alone, while they ride: a pose sampled, forward kinematics and four limbs' IK a step (about the
// seated driver's: rage.rs seat_people). Nothing allocated.
use crate::anim::*;
use crate::character::State;
use crate::vehicle::{astride, ROLE_BIKE, ROLE_QUAD};
use crate::Game;
use rapier3d::prelude::*;

/// a bike's numbers (set_bikes): the steering axis (a point, its way up), the bottom bracket (x, y), the cranks' length,
/// the left pedal's angle at rest, the pedals' half spacing, the hips over the saddle (x, y, z), the left grip (x, y,
/// z), the rear wheel's turns a crank turn, the rider's trunk forward (rad), 1 where the model is a bike
pub const BIKE_REC: usize = 20;
/// getting on: from standing to the seat (s); where one stands to (the bike's frame: by the saddle, on its left), within
/// THERE m of it, walking at WALK m/s for at most WALK_MAX s (an okada too, and the bike thrown from: lib.rs LAST_R)
const MOUNT: f32 = 0.45;
const SPOT: Vector = Vector::new(-0.05, 0.0, -0.62);
/// a quad's: clear of its wheels and boards
const SPOT_QUAD: Vector = Vector::new(-0.15, 0.0, -0.85);
const THERE: f32 = 0.3;
const WALK: f32 = 1.4;
const WALK_MAX: f32 = 5.0;
/// the ankle from the pedal's spindle (the bike's frame: back, up) with the ball of the foot on it; the wrist from the
/// grip's middle (back, up)
const ANKLE: (f32, f32) = (-0.085, 0.075);
const WRIST: (f32, f32) = (-0.075, 0.03);
/// the seat pose's trunk, reclined against a car's seat back (rad): taken out before the bike's lean is put in; the
/// lean shared by the hips, the spine and the chest, the neck and head taking back this much of it to look ahead
const RECLINE: f32 = 0.22;
const LEAN_SHARE: [(usize, f32); 3] = [(HIPS, 0.35), (SPINE, 0.4), (CHEST, 0.25)];
const LOOK_UP: f32 = 0.65;
/// stopped (slower than this, m/s, and not pedalled): the left foot to the ground, over FOOT_T s, the hips forward and
/// down off the saddle by FOOT_HIP (the bike's frame) as the bike tips onto that foot (vehicle.rs STAND_TILT)
const FOOT_SPEED: f32 = 0.5;
const FOOT_T: f32 = 0.3;
const FOOT_HIP: Vector = Vector::new(0.04, -0.07, -0.05);
/// the hands reach their grips with the arm this much of its length (the elbows a little bent), the trunk leaning as
/// far forward as it must (lean_for), at most LEAN_MOST (rad, the seat pose's turn)
const REACH: f32 = 0.88;
const LEAN_MOST: f32 = 2.0;

/// the player riding: how long since they got on (s), where their hips were then (physics), how far the left foot is
/// down (0 .. 1)
#[derive(Clone, Copy, Default)]
pub struct Ride {
    pub t: f32,
    pub from: Vector,
    /// the way the player faced when they got on (rad, as Character's yaw)
    pub from_yaw: f32,
    pub foot: f32,
    /// how far the trunk is bent forward from the seat pose (rad, shared as LEAN_SHARE: lean_for)
    pub lean: f32,
    /// where the feet and hands were put last step (left foot, right, left hand, right; physics): checks only
    pub want: [Vector; 4],
}

/// How far forward of the seat pose the trunk must bend (rad, shared as LEAN_SHARE) for the hands to reach bike `k`'s
/// grips (the arm REACH of its length from the shoulder), and at least as far as the bike's own rider leans (its
/// `lean`, from upright); bisected over the seat pose bent so, in the rider's frame (+z forward, +x left), once on
/// getting on
fn lean_for(a: &Anim, seat: &Local, skel: usize, k: &[f32; BIKE_REC]) -> f32 {
    let hip = Vector::new(k[11], k[12], k[13]);
    let wrist = Vector::new(k[14] + WRIST.0, k[15] + WRIST.1, k[16]);
    // (the bike's frame to the rider's: x forward is the rider's +z, z right is their -x)
    let d = wrist - hip;
    let want = Vector::new(-d.z, d.y, d.x);
    let mut pose = BonePose::default();
    let residual = |lean: f32, pose: &mut BonePose| {
        let mut l = *seat;
        for (b, s) in LEAN_SHARE {
            l.rot[b] = (Rotation::from_rotation_x(lean * s) * l.rot[b]).normalize();
        }
        a.fk(&l, skel, pose);
        let arm = (pose.pos[FARM_L] - pose.pos[UARM_L]).length() + (pose.pos[HAND_L] - pose.pos[FARM_L]).length();
        (pose.pos[HIPS] + want - pose.pos[UARM_L]).length() - REACH * arm
    };
    let (mut lo, mut hi) = (0.0f32, LEAN_MOST);
    if residual(hi, &mut pose) > 0.0 {
        return hi;
    }
    for _ in 0..12 {
        let mid = 0.5 * (lo + hi);
        if residual(mid, &mut pose) > 0.0 { lo = mid } else { hi = mid }
    }
    hi.max(k[18] + RECLINE)
}

fn smooth(x: f32) -> f32 {
    let x = x.clamp(0.0, 1.0);
    x * x * (3.0 - 2.0 * x)
}

/// `p` (the bike's frame) turned about the steering axis by `a` (rad, about its way up)
fn steered(p: Vector, c: Vector, axis: Vector, a: f32) -> Vector {
    c + Rotation::from_axis_angle(axis, a) * (p - c)
}

impl Game {
    /// model `m`'s bike numbers, where it is one
    pub(crate) fn bike_of(&self, m: u32) -> Option<&[f32; BIKE_REC]> {
        self.bikes.get(m as usize).filter(|b| b[BIKE_REC - 1] > 0.5)
    }

    /// Getting on a bike (lib.rs enter_vehicle): from where the player's hips are now
    pub(crate) fn ride_begin(&mut self) {
        let me = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0);
        let (from, skel, from_yaw) = (me.map(|c| c.hips()).unwrap_or(Vector::ZERO), me.map(|c| c.skel).unwrap_or(0), me.map(|c| c.heading).unwrap_or(0.0));
        let model = self.vehicles.get(self.possessed.max(0) as usize).and_then(|v| v.as_ref()).map(|v| v.model);
        let lean = match (self.anim.as_ref(), self.seat.as_ref(), model.and_then(|m| self.bike_of(m))) {
            (Some(a), Some(seat), Some(k)) => lean_for(a, seat, skel, k),
            _ => 0.0,
        };
        self.ride = Ride { t: 0.0, from, from_yaw, foot: 1.0, lean, want: [Vector::ZERO; 4] };
    }

    /// Walking to bike `slot` to get on it (lib.rs enter_vehicle): false when there is nobody standing to walk
    pub(crate) fn bike_walk(&mut self, slot: usize) -> bool {
        if !self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).is_some_and(|c| self.player >= 0 && c.state == State::Animated) {
            return false;
        }
        self.mounting = Some((slot, 0.0));
        true
    }

    /// Before the people's step, while walking to a bike: the player's way to its side (lib.rs's `want`), and at it, on
    /// it; a direction held gives it up (`moving`)
    pub(crate) fn bike_want(&mut self, moving: bool) -> Option<Vector> {
        let (slot, t) = self.mounting?;
        let v = self.vehicles.get(slot).and_then(|v| v.as_ref());
        if moving || v.is_none() || self.possessed >= 0 {
            self.mounting = None;
            return None;
        }
        let spot = if v?.role == ROLE_QUAD { SPOT_QUAD } else { SPOT };
        let b = &self.ph.w.bodies[v?.body];
        // (by its heading only: a bike lying on its side has its left side down)
        let f = b.rotation() * Vector::X;
        let to = b.translation() + Rotation::from_rotation_y((-f.z).atan2(f.x)) * spot;
        let me = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref())?;
        if me.state != State::Animated {
            self.mounting = None;
            return None;
        }
        let gap = Vector::new(to.x - me.pos.x, 0.0, to.z - me.pos.z);
        if gap.length() < THERE || t > WALK_MAX {
            self.mounting = None;
            self.enter_vehicle(slot as i32, true);
            return Some(Vector::ZERO);
        }
        self.mounting = Some((slot, t + crate::world::DT));
        Some(gap.normalize() * WALK.min(gap.length() * 4.0).max(0.4))
    }

    /// After the step: the player on their bike drawn on it (the top of this file)
    pub(crate) fn ride_people(&mut self) {
        let (Some(a), Some(seat)) = (self.anim.as_ref(), self.seat.as_ref()) else { return };
        if self.possessed < 0 || self.player < 0 {
            return;
        }
        let Some(Some(v)) = self.vehicles.get(self.possessed as usize) else { return };
        if v.role != ROLE_BIKE && v.role != ROLE_QUAD {
            return;
        }
        let Some(k) = self.bike_of(v.model).copied() else { return };
        let b = &self.ph.w.bodies[v.body];
        let (t, q) = (b.translation(), *b.rotation());
        let at = |p: Vector| t + q * p;
        let (head_c, axis) = (Vector::new(k[0], k[1], k[2]), Vector::new(k[3], k[4], k[5]).normalize_or(Vector::Y));
        let (bb, len, a0, half) = (Vector::new(k[6], k[7], 0.0), k[8], k[9], k[10]);
        let hip = Vector::new(k[11], k[12], k[13]);
        let grip = Vector::new(k[14], k[15], k[16]);
        // the left foot's place on the ground beside the bike, for when it is stopped
        let down = at(Vector::new(bb.x + 0.05, 0.0, -half - 0.22));
        let down = Vector::new(down.x, self.ground_under(down, v.body) + 0.08, down.z);
        let still = v.role == ROLE_BIKE && v.speed.abs() < FOOT_SPEED && v.drive.throttle < 0.05;
        let r = &mut self.ride;
        r.t += crate::world::DT;
        let s = smooth(r.t / MOUNT);
        if v.role == ROLE_QUAD {
            r.foot = 0.0;
        }
        r.foot = (r.foot + crate::world::DT / FOOT_T * if still { 1.0 } else { -1.0 }).clamp(0.0, 1.0);
        let foot = smooth(r.foot);
        let from = r.from;
        // the pedals where the cranks have them (the vehicle program turns them so: src/npc/materials.ts), the ankles a
        // foot's length behind; the left one on the ground beside the bike when it is stopped
        let pedal = |side: f32| {
            let ang = a0 - v.crank + if side < 0.0 { 0.0 } else { std::f32::consts::PI };
            at(Vector::new(bb.x + len * ang.cos() + ANKLE.0, bb.y + len * ang.sin() + ANKLE.1, side * half))
        };
        let feet = [pedal(-1.0).lerp(down, foot), pedal(1.0)];
        // the grips turned with the bars (the steering's to the right: the program turns them by its negative), and the way along each, outwards
        let turned = |p: Vector| at(steered(p, head_c, axis, -v.steer));
        let bars = [grip, Vector::new(grip.x, grip.y, -grip.z)].map(|g| (turned(g), turned(g + Vector::Z * g.z.signum()) - turned(g)));
        let wrist = |g: Vector| turned(g + Vector::new(WRIST.0, WRIST.1, 0.0));
        let mut hands = [wrist(grip), wrist(Vector::new(grip.x, grip.y, -grip.z))];
        let turn = q * Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2);
        let hip_w = from.lerp(at(hip + FOOT_HIP * foot), s);
        let lean = self.ride.lean;
        if let Some(Some(c)) = self.chars.get_mut(self.player as usize) {
            if c.state == State::Seated {
                c.ride(a, &self.gaits, seat, lean, LEAN_SHARE, LOOK_UP, hip_w, turn, s, self.ride.from_yaw);
                c.foot_to(false, feet[0], s);
                c.foot_to(true, feet[1], s);
                for (j, (bar, way)) in bars.into_iter().enumerate() {
                    // (getting on, a hand goes there; on it, it closes)
                    c.reach(j == 1, hands[j], s);
                    if s >= 1.0 { hands[j] = crate::grip::close(c, j == 1, bar, way); }
                    self.grips.now[j] = s > 0.8;
                }
            }
        }
        self.ride.want = [feet[0], feet[1], hands[0], hands[1]];
    }

    /// Bike `slot` back on its wheels if it has gone over (lying on its side, or tipped past what it rides at): upright on
    /// its heading where it lies, its wheels on the ground there, still. True when it was picked up.
    pub(crate) fn pick_up(&mut self, slot: usize) -> bool {
        let Some(Some(v)) = self.vehicles.get(slot) else { return false };
        let b = &self.ph.w.bodies[v.body];
        if !astride(v.role) || !(v.fallen || (b.rotation() * Vector::Y).y < 0.8) {
            return false;
        }
        let (body, at) = (v.body, b.translation());
        let ground = self.ground_under(at, body);
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            v.stand(&mut self.ph, ground);
        }
        true
    }

    /// the ground's height under a physics point (y), the vehicle `body` aside; the point's own where nothing is under it
    fn ground_under(&self, p: Vector, body: RigidBodyHandle) -> f32 {
        let f = QueryFilter::default().groups(crate::world::groups(crate::world::G_ALL, crate::world::G_GROUND | crate::world::G_BUILDING))
            .exclude_sensors().exclude_rigid_body(body);
        self.ph.w.cast_ray(&Ray::new(p + Vector::new(0.0, 1.5, 0.0), -Vector::Y), 3.0, true, f).map(|(_, d)| p.y + 1.5 - d).unwrap_or(p.y)
    }
}
