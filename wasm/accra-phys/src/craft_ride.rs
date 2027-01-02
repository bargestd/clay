//! The craft and whoever rides them (docs/research/water-play/PLAN.md, 2; docs/worklog/water-ride-session.md): the player finds one with F as
//! they find a car, walks to her side, climbs in over it, sits or stands where her table (accra_sea::craft_table) has the one who steers, and
//! is drawn there each step after the physics' with the poses there are, the feet and hands put on their places by two-bone IK, as ride.rs
//! does it for a bike. What she does on the water is boat.rs's.
//!
//! - **Getting in** (`craft_enter`, `craft_board`): from the sand or wading (walked to the nearest place at her side), from the water (whoever
//!   swims calls `craft_board` with `from_water`), from a craft alongside (F again within reach of another).
//! - **At the helm**: a jet ski astride with the hands on the bars, up off the seat over waves; a tiller; a paddle, hand over hand, on the side
//!   the stroke is on; the wheel, standing.
//! - **On deck** (a craft with room to walk: the fishing boat): F at the wheel leaves it, she goes on as she was going; the player walks about her
//!   in her own frame, so nothing slides under them, and F at the wheel takes it again, F by her rail gets off.
//! - **Thrown**: turned over, or brought down on the water too hard.
//! - **Pushed off by hand**: on foot at her side, walking against her moves her, the slower the heavier she is, as over rollers.
//! - **The placed ones**: the page tells where the drawn craft near the player lie (`set_crafts`); one taken becomes a body here and EV_CRAFT says
//!   which, so the page draws her as the game has her.
//!
//! Cost: the player alone: a pose sampled, forward kinematics, four limbs' IK a step. Nothing allocated a step.
use crate::anim::*;
use crate::boat::{ABOARD, OVER, PERSON, PULL};
use crate::character::State;
use crate::layout::*;
use crate::vehicle::{Vehicle, ROLE_BOAT};
use crate::world::{groups, DT, G_CHAR, G_GROUND};
use crate::{push_ev, Game, EV_ENTER, EV_LEAVE, MODEL_REC};
use accra_sea::craft_table::{self as table, By, Does, Kind, Seat};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// a placed craft taken by the player: which of the page's (`set_crafts` id), its slot, its kind; and one put back where it was left: which, x, y,
/// z (three.js), heading, the water in her (m3), her kind
pub const EV_CRAFT: f32 = 20.0;
pub const EV_CRAFT_LEFT: f32 = 21.0;
/// numbers a placed craft (set_crafts): id, kind, design, x, y, z, heading (clockwise from north, rad), water in her (m3)
pub const CRAFT_REC: usize = 8;

/// how many the game has at once: as many as are drawn (wasm/accra-sea driven.rs SLOTS)
const AFLOAT: usize = 6;
/// the page's id of the one it put there (craft_put), and of any other made here
const PUT: f64 = -2.0;
/// how long getting in takes (s), into a jet ski and into the others, and out
const IN: [f32; 2] = [0.75, 1.25];
/// how fast the hips go to a seat within a step or two (m/s, at most), how far that is; further along a long canoe they walk, on her thwarts, this fast
const SHIFT: f32 = 2.2;
const STEPS: f32 = 1.3;
const CLIMB: f32 = 2.9;
const PLANKS: f32 = 1.6;
/// and how long a stride takes there at the least (s)
const CADENCE: f32 = 0.9;
/// and sit down from there (s)
const SITS: f32 = 1.3;
/// how long until they are in the pose of their seat, their hands on what they steer with (s)
const SETTLES: f32 = 0.5;
const OUT: f32 = 0.7;
/// walking to her side: how near counts as there (m), how fast (m/s), given up after (s)
const THERE: f32 = 0.35;
const WALK: f32 = 1.5;
const WALK_MAX: f32 = 7.0;
/// the hips' joint over what is sat on (m); the ankle over the sole and behind its middle; how far short of a grip the arm ends (grip.rs)
const HIP_UP: f32 = 0.1;
const ANKLE: (f32, f32) = (0.08, -0.05);
const WRIST: f32 = 0.075;
/// walking about her deck (m/s at most), and how near the wheel takes it (m)
const DECK: f32 = 1.8;
const AT_WHEEL: f32 = 1.3;
/// a placed craft further than this from the player goes back to the page (m)
const BACK: f32 = 170.0;
/// what can be walked about in
fn walked(kind: u32) -> bool { kind == table::FISHING_BOAT }
/// where who comes over an open craft's side at `x` along her comes down, and whether they stay on their feet: on her deck, on a thwart to walk on along her
/// thwarts, or in the bottom of one that is paddled, clear of what is stowed there (character/over_side.rs)
pub(crate) fn comes_down(kind: u32, k: &Kind, x: f32, side: f32) -> (Vector, bool) {
    let stands = walked(kind) || k.drive.is_some_and(|d| d.by == By::Tiller);
    if walked(kind) { return (rail_place(k, x, side), true); }
    let on = if stands { plank(k, x, 0.0).y } else { k.floor };
    (crate::character::over_side::lands(kind, k, x, side, on), stands)
}
/// what stands on the fishing boat's deck, that one walks round (x from, to; z from, to), from her model's own walls and grown by a shoulder: the
/// wheelhouse's sides, its aft wall right and left of the door, the desk with the wheel, the door that stands open, the nets on her right, the
/// box behind them, the low wall before her stern with its gap, her raised fore deck
const HOUSE: [[f32; 4]; 15] = [
    [-0.1, 2.6, 0.65, 1.1], [-0.1, 2.6, -1.06, -0.64], [-0.1, 0.4, 0.44, 1.1], [-0.1, 0.4, -1.06, -0.44], [1.0, 2.6, -1.06, 1.1],
    [-0.06, 0.26, -0.66, -0.34], [-0.24, 0.06, -0.46, -0.14], [-0.44, -0.12, -0.26, 0.06], [-0.62, -0.3, -0.06, 0.22], [-0.8, -0.48, 0.08, 0.36],
    [-2.15, -0.6, 0.56, 1.6], [-1.85, -1.05, 0.14, 0.56], [-2.75, -1.8, 0.5, 1.7], [-2.75, -2.35, -0.42, 1.7], [-2.75, -2.35, -1.7, -0.92],
];
/// how far forward she can be walked: before it her fore deck is a step of 35 cm up
const FORE: f32 = 2.3;

/// what the player is doing with a craft
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Doing { Walk, In, At, Deck, Out, /// from where they came over her side to a seat further along her, on her thwarts
    Along, /// and down onto it from there
    Sit }

/// the player with a craft: places in her own axes, so that nothing is left behind as she goes
#[derive(Clone, Copy, Debug)]
pub struct Sailor {
    pub slot: usize,
    pub seat: usize,
    pub doing: Doing,
    pub t: f32,
    long: f32,
    /// the hips where it began, the top of the way over her side, and out: where the feet come down
    from: Vector,
    over: Vector,
    to: Vector,
    /// which way they faced then (rad about up in the world)
    yaw: f32,
    /// where they stand to get in, and on her deck: the feet; the way they face about her up, how fast, the walk's place in its clip
    pub feet: Vector,
    faces: f32,
    speed: f32,
    phase: f32,
    /// which way round they last went about something on her deck (-1, 1)
    round: f32,
    /// the hands (left, right) and the paddle (its top, its blade) as last put
    hands: [Vector; 2],
    top: Vector,
    blade: Vector,
    /// the paddle as the hands have it: its top, the way down it
    held: (Vector, Vector),
    /// up off the seat, taking the waves with the knees (0 .. 1)
    up: f32,
    /// who paddles: how far the trunk is turned and bent, how far up the shaft the left hand is (1: at its top, the right one below; 0: the other way round)
    trunk: [f32; 2],
    swap: f32,
    /// how far the elbow at the tiller is swung round her motor's beams (rad)
    elbow: f32,
    pub want: [Vector; 4],
    /// getting onto a jet ski from her swim board (character/astride.rs)
    astride: bool,
    /// getting in over her side from the water (character/over_side.rs)
    came: Option<crate::character::over_side::Came>,
    /// and up her high side from the sand before that
    haul: Option<crate::character::haul::Haul>,
    /// (deep in her: the last foot let down with care)
    deep: bool,
}

/// a craft pushed by hand: whom, where the hands are on her, where the feet stand, which way (her axes)
#[derive(Clone, Copy, Debug)]
pub struct Push { pub slot: usize, pub grip: Vector, stand: Vector, to: Vector, /// how far apart the hands have room there (from the middle)
    wide: f32 }

/// a craft of the page's near the player
#[derive(Clone, Copy, Debug)]
pub struct Placed { pub id: f64, pub kind: u32, pub design: u32, pub at: [f64; 3], pub heading: f32, pub water: f32 }

/// what of the page's a slot is (nothing: made here), and her design
#[derive(Clone, Copy, Default, Debug)]
pub struct Whose { pub on: bool, pub placed: bool, pub id: f64, pub design: u32 }

fn v3(p: table::P) -> Vector { Vector::new(p[0], p[1], p[2]) }
fn smooth(x: f32) -> f32 { let x = x.clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) }
/// a person facing `faces` (from ahead to the right) in her: their model's axes in hers
fn facing(faces: f32) -> Rotation { Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2 - faces) }
fn yaw_of(q: Rotation) -> f32 { let f = q * Vector::Z; f.x.atan2(f.z) }

/// the seat of the one who steers or paddles her
fn helm(k: &Kind) -> usize { k.seats.iter().position(|s| s.does == Does::Steer).unwrap_or(0) }

impl Game {
    /// one called up by a key or a button (lib.rs vehicle_spawn) with the ground at y: on the water over it, or on the sand; each the next of her designs
    pub(crate) fn craft_call(&mut self, kind: u32, x: f64, y: f64, z: f64, heading: f32) -> i32 {
        let Some(k) = table::kind(kind) else { return -1 };
        let (x, z) = self.craft_clear(k, x, z, heading);
        // (on the water there; else on the ground under the place asked for)
        let y = match self.water.at(&self.ph, x, z) {
            Some(a) if a.depth() > 0.1 => (a.level - k.water) as f64,
            _ => {
                let o = self.ph.to_phys(x, -z, y + 1.5);
                let only = QueryFilter::default().groups(groups(G_CHAR, G_GROUND));
                self.ph.w.cast_ray(&Ray::new(o, -Vector::Y), 3000.0, true, only).map_or(y, |(_, t)| y + 1.5 - t as f64)
            }
        };
        self.craft_nth = self.craft_nth.wrapping_add(1);
        self.craft_spawn(kind, self.craft_nth % 4, x, y, z, heading, 0.0)
    }
    /// where at (x, z), or as near beside or ahead of it as there is room, she lies in no other craft (called one after another at one place they
    /// lay one through the other: 25 Dec 2026)
    fn craft_clear(&self, k: &Kind, x: f64, z: f64, heading: f32) -> (f64, f64) {
        let (s, c) = heading.sin_cos();
        let (ahead, right) = ((s, -c), (c, s));
        // (half her length and beam, and a hand's room; each other's, and which way it lies)
        let own = (k.long * 0.5 + 0.2, k.beam * 0.5 + 0.2);
        // (and each of the page's own that lie near the player, which are no bodies here yet)
        let clear = |x: f64, z: f64, o: &Kind, at: (f64, f64), a: (f32, f32)| {
            let r = (-a.1, a.0);
            let d = ((at.0 - x) as f32, (at.1 - z) as f32);
            let dot = |p: (f32, f32), q: (f32, f32)| p.0 * q.0 + p.1 * q.1;
            // (two boxes are clear of each other if along one of their four sides they are)
            [ahead, right, a, r].iter().any(|&u| dot(d, u).abs()
                > own.0 * dot(ahead, u).abs() + own.1 * dot(right, u).abs() + o.long * 0.5 * dot(a, u).abs() + o.beam * 0.5 * dot(r, u).abs())
        };
        let free = |x: f64, z: f64| (0..self.vehicles.len()).all(|i| {
            let Some((o, _, pose)) = self.hull(i) else { return true };
            let f = pose.rotation * Vector::X;
            let n = f.x.hypot(f.z).max(1e-3);
            clear(x, z, o, (pose.translation.x as f64 + self.ph.ox, pose.translation.z as f64 - self.ph.oy), (f.x / n, f.z / n))
        }) && self.crafts.iter().all(|p| {
            let (s, c) = p.heading.sin_cos();
            table::kind(p.kind).is_none_or(|o| clear(x, z, o, (p.at[0], p.at[2]), (s, -c)))
        });
        for ring in 0..12 {
            for (r, a) in [(1.0, 0.0), (-1.0, 0.0), (0.0, 1.0), (1.0, 1.0), (-1.0, 1.0)] {
                let (r, a) = (r * ring as f32 * 1.5, a * ring as f32 * 1.5);
                let at = (x + (right.0 * r + ahead.0 * a) as f64, z + (right.1 * r + ahead.1 * a) as f64);
                if free(at.0, at.1) { return at; }
            }
        }
        (x, z)
    }
    /// the craft's rows after the page's own vehicles' (set_models): model `craft0 + kind`. Her length, beam and height serve the
    /// camera, the street's cars and her shadow as a car's do
    pub(crate) fn craft_models(&mut self) {
        self.craft0 = (self.models.len() / MODEL_REC) as u32;
        for k in 0..table::HOW_MANY {
            let mut r = [0.0f32; MODEL_REC];
            r[0] = ROLE_BOAT as f32;
            if let Some(c) = table::kind(k) { (r[1], r[2], r[3]) = (c.long, c.beam, c.section(0.0).side); }
            self.models.extend(r);
        }
    }
    pub(crate) fn craft_kind(&self, model: u32) -> Option<u32> {
        (model >= self.craft0 && model < self.craft0 + table::HOW_MANY).then(|| model - self.craft0)
    }
    pub(crate) fn afloat(&self, slot: i32) -> Option<&Vehicle> {
        self.vehicles.get(slot.max(0) as usize).and_then(|v| v.as_ref()).filter(|v| slot >= 0 && v.boat.is_some())
    }
    fn hull(&self, slot: usize) -> Option<(&'static Kind, u32, Pose)> {
        let v = self.vehicles.get(slot)?.as_ref()?;
        let b = v.boat.as_ref()?;
        Some((b.k, b.kind, *self.ph.w.bodies.get(v.body)?.position()))
    }
    fn standing(&self) -> Option<(Vector, f32, Vector)> {
        let c = self.chars.get(self.player.max(0) as usize)?.as_ref().filter(|c| self.player >= 0 && c.state == State::Animated)?;
        Some((c.pos, c.heading, c.hips()))
    }

    /// how far a physics point is from her outline along the water (0: over her)
    pub(crate) fn craft_gap(&self, slot: usize, p: Vector) -> Option<f32> {
        let (k, _, pose) = self.hull(slot)?;
        let q = pose.inverse_transform_point(p);
        let x = q.x.clamp(-k.long * 0.5, k.long * 0.5);
        let half = k.section(x).half;
        Some((q.x - x).hypot((q.z.abs() - half).max(0.0)))
    }

    /// The nearest of the page's placed craft within `within` m, made one of the game's: its slot
    pub(crate) fn craft_take(&mut self, me: Vector, within: f32) -> Option<i32> { self.craft_take_of(me, within, None) }
    /// (of one kind alone, or any)
    pub(crate) fn craft_take_of(&mut self, me: Vector, within: f32, kind: Option<u32>) -> Option<i32> {
        let (x, z) = (me.x as f64 + self.ph.ox, me.z as f64 - self.ph.oy);
        let mut best: Option<(usize, f32)> = None;
        for (i, c) in self.crafts.iter().enumerate() {
            let Some(k) = table::kind(c.kind).filter(|_| kind.is_none_or(|o| o == c.kind)) else { continue };
            // (in her own axes: x ahead, z right)
            let (s, co) = c.heading.sin_cos();
            let (dx, dz) = ((x - c.at[0]) as f32, (z - c.at[2]) as f32);
            let (a, r) = (dx * s - dz * co, dx * co + dz * s);
            let ax = a.clamp(-k.long * 0.5, k.long * 0.5);
            let gap = (a - ax).hypot((r.abs() - k.section(ax).half).max(0.0));
            if gap < within && best.is_none_or(|b| gap < b.1) { best = Some((i, gap)); }
        }
        let c = self.crafts[best?.0];
        let slot = self.craft_spawn(c.kind, c.design, c.at[0], c.at[1], c.at[2], c.heading, c.water);
        if slot < 0 { return None; }
        self.whose[slot as usize] = Whose { on: true, placed: true, id: c.id, design: c.design };
        // (one with an engine lies where she was made fast; a canoe is taken up and carried)
        if let Some(b) = self.vehicles[slot as usize].as_mut().and_then(|v| v.boat.as_mut()).filter(|b| b.k.drive.is_some()) { b.berth = Some(([c.at[0], c.at[2]], Vector::new(c.heading.sin(), 0.0, -c.heading.cos()))); }
        self.crafts.swap_remove(best?.0);
        push_ev(&mut self.ev, [EV_CRAFT, c.id as f32, slot as f32, c.kind as f32, 0.0, 0.0, 0.0, 0.0]);
        Some(slot)
    }

    /// F on foot at `slot` (lib.rs enter_vehicle), or on her deck: true when something began
    pub(crate) fn craft_enter(&mut self, slot: usize, now: bool) -> bool {
        let Some((k, _, pose)) = self.hull(slot) else { return false };
        if let Some(s) = self.sailor.filter(|s| s.doing == Doing::Deck) {
            if s.slot != slot { return self.craft_board(self.player, slot as i32, -1, false); }
            let w = v3(k.seats[helm(k)].at);
            if (w - s.feet).length() < AT_WHEEL { return self.craft_helm(slot, helm(k)); }
            return self.craft_off(false);
        }
        if self.sailor.is_some_and(|s| s.doing != Doing::Walk) { return false; }
        let Some((me, _, _)) = self.standing() else {
            // (nobody to walk: straight to the helm, a free camera's test)
            if self.player >= 0 { return false; }
            self.possessed = slot as i32;
            self.craft_took(slot);
            return true;
        };
        if now { return self.craft_board(self.player, slot as i32, -1, false) && self.craft_now(); }
        let spot = self.craft_side(slot, me);
        self.sailor = Some(Sailor { slot, seat: helm(k), doing: Doing::Walk, t: 0.0, long: 0.0, from: Vector::ZERO, over: Vector::ZERO, to: Vector::ZERO, yaw: 0.0, feet: spot, faces: 0.0, speed: 0.0, phase: 0.0, round: 1.0,
            hands: [Vector::ZERO; 2], top: Vector::ZERO, blade: Vector::ZERO, held: (Vector::ZERO, -Vector::Y), up: 0.0, trunk: [0.0; 2], swap: 0.5, elbow: 0.0, want: [Vector::ZERO; 4], astride: false, came: None, haul: None, deep: false });
        // (within reach of her already)
        let q = pose.inverse_transform_point(me);
        if Vector::new(q.x - spot.x, 0.0, q.z - spot.z).length() < THERE * 2.0 { return self.craft_board(self.player, slot as i32, -1, false); }
        true
    }

    /// where at her side one standing at `me` gets in: by the nearer of her sides, as near her helm as they are to it (her axes; the height is hers)
    fn craft_side(&self, slot: usize, me: Vector) -> Vector {
        let Some((k, kind, pose)) = self.hull(slot) else { return Vector::ZERO };
        let q = pose.inverse_transform_point(me);
        let side = if q.z < 0.0 { -1.0 } else { 1.0 };
        let s = k.seats[helm(k)].at[0];
        // (anywhere along the middle of her; a ski and a dugout by the seat itself)
        let x = if kind == table::JET || kind == table::CANOE_SMALL { s } else { q.x.clamp(s.min(k.long * 0.25), k.long * 0.25) };
        let x = if walked(kind) { rail_place(k, x, side).x } else { x };
        Vector::new(x, 0.0, side * (k.section(x).half + 0.38))
    }

    /// the way she is pushed by hand, along the ground
    fn pushes(&self) -> Option<Vector> { let p = self.pushing?; Some((self.hull(p.slot)?.2.rotation * p.to).with_y(0.0).normalize_or(Vector::X)) }

    /// Before the people's step: the player's way to her side while walking there (lib.rs `want`); a direction held gives it up
    pub(crate) fn craft_want(&mut self, moving: bool) -> Option<Vector> {
        if let Some((p, (_, _, pose))) = self.pushing.and_then(|p| Some((p, self.hull(p.slot)?))) {
            // (at her end or her side with her as she goes)
            let me = self.standing()?.0;
            let to = pose.transform_point(p.stand) - me;
            let v = self.ph.w.bodies[self.vehicles[p.slot].as_ref()?.body].linvel();
            return Some((Vector::new(v.x, 0.0, v.z) + Vector::new(to.x, 0.0, to.z) * 4.0 + (pose.rotation * p.to).with_y(0.0) * 0.12).clamp_length_max(1.8));
        }
        let s = self.sailor.filter(|s| s.doing == Doing::Walk)?;
        let (Some((_, _, pose)), Some((me, _, _)), false) = (self.hull(s.slot), self.standing(), moving) else { self.sailor = None; return None };
        let spot = self.craft_side(s.slot, me);
        let to = pose.transform_point(spot);
        let gap = Vector::new(to.x - me.x, 0.0, to.z - me.z);
        let near = self.craft_gap(s.slot, me).unwrap_or(9.0);
        if gap.length() < THERE || (s.t > 1.0 && near < 0.75) || s.t > WALK_MAX {
            if near < 1.3 { self.craft_board(self.player, s.slot as i32, -1, false); } else { self.sailor = None; }
            return Some(Vector::ZERO);
        }
        if let Some(s) = self.sailor.as_mut() { s.t += DT; }
        // (round her ends, not through her, when the place is on her other side)
        Some(gap.normalize() * WALK.min(gap.length() * 4.0).max(0.4))
    }

    /// at the helm (or a paddle) of `slot` now
    fn craft_helm(&mut self, slot: usize, seat: usize) -> bool {
        let Some((k, kind, _)) = self.hull(slot) else { return false };
        let at = k.seats[seat];
        let (hands, top, blade) = rest(k, kind, &at);
        if let Some(s) = self.sailor.as_mut() {
            (s.slot, s.seat, s.doing, s.t) = (slot, seat, Doing::At, 0.0);
            (s.hands, s.top, s.blade, s.up) = (hands, top, blade, 0.0);
        }
        self.possessed = slot as i32;
        self.last_ridden = slot as i32;
        self.craft_took(slot);
        true
    }
    fn craft_took(&mut self, slot: usize) {
        let mut was = 0.0;
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            was = v.running as u32 as f32;
            if let Some(b) = v.boat.as_mut() { b.lash = 0.0; b.new_to = 1.5; v.running = b.k.drive.is_some(); }
        }
        push_ev(&mut self.ev, [EV_ENTER, slot as f32, was, 0.0, 0.0, 0.0, 0.0, 0.0]);
    }
    /// all the way in at once (a test's, a dev key's)
    fn craft_now(&mut self) -> bool {
        let Some(s) = self.sailor else { return false };
        // (to the wheel itself, not to the deck by her rail, where one who climbs in stands first)
        self.craft_arrive(Sailor { to: Vector::ZERO, ..s })
    }
    /// in her: at the helm, or on her deck where one walks to it
    fn craft_arrive(&mut self, s: Sailor) -> bool {
        let Some((k, kind, pose)) = self.hull(s.slot) else { return false };
        // (facing as they came over her side, and turning from there)
        let came = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).map_or(0.0, |c| yaw_of(pose.rotation) + std::f32::consts::FRAC_PI_2 - c.yaw);
        if walked(kind) && s.to != Vector::ZERO {
            if let Some(m) = self.sailor.as_mut() { (m.doing, m.t, m.feet, m.speed, m.faces, m.came) = (Doing::Deck, 0.0, deck_place(k, s.to), 0.0, came, None); }
            return true;
        }
        if s.doing == Doing::In && s.to != Vector::ZERO {
            if let Some(m) = self.sailor.as_mut() { (m.doing, m.t, m.feet, m.speed, m.faces, m.came) = (Doing::Along, 0.0, s.to, 0.0, came, None); }
            return true;
        }
        if matches!(k.seats[s.seat].does, Does::Steer | Does::PaddleLeft | Does::PaddleRight) { return self.craft_helm(s.slot, s.seat); }
        if let Some(m) = self.sailor.as_mut() { (m.doing, m.t) = (Doing::At, 0.0); }
        true
    }

    /// F at the helm (lib.rs exit_vehicle): away from the wheel onto her deck, or off her
    pub(crate) fn craft_leave(&mut self, now: bool) -> bool {
        let Some(s) = self.sailor else {
            if self.possessed >= 0 { let slot = self.possessed; self.possessed = -1; push_ev(&mut self.ev, [EV_LEAVE, slot as f32, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]); return true; }
            return false;
        };
        if s.doing != Doing::At { return false; }
        let Some((k, kind, _)) = self.hull(s.slot) else { return false };
        if walked(kind) && !now {
            // (she goes on as she was going, a little slower)
            if let Some(b) = self.vehicles[s.slot].as_mut().and_then(|v| v.boat.as_mut()) { b.lash = if b.engine > 0.25 { b.engine * 0.7 } else { 0.0 }; }
            self.possessed = -1;
            let at = v3(k.seats[s.seat].at);
            if let Some(m) = self.sailor.as_mut() { (m.doing, m.t, m.feet, m.speed, m.faces) = (Doing::Deck, 0.0, at, 0.0, k.seats[s.seat].faces); }
            return true;
        }
        self.craft_off(now)
    }

    /// off her: onto a craft alongside, else down beside her on the side that is nearer the ground
    fn craft_off(&mut self, now: bool) -> bool {
        let Some(s) = self.sailor else { return false };
        let Some((k, kind, pose)) = self.hull(s.slot) else { return false };
        let slot = s.slot;
        let (hip, me) = match s.doing {
            Doing::Deck => (s.feet + Vector::Y * 0.93, s.feet),
            _ => { let a = &k.seats[s.seat]; let p = v3(a.at); (p + Vector::Y * if a.does == Does::Stand || k.drive.is_some_and(|d| d.by == By::Wheel) { 0.93 } else { HIP_UP }, p) }
        };
        // another alongside, within a step of where they are: into that one
        let here = pose.transform_point(me);
        let beside = (0..self.vehicles.len()).filter(|&o| o != slot).filter_map(|o| Some((o, self.craft_gap(o, here)?))).min_by(|a, b| a.1.total_cmp(&b.1)).filter(|b| b.1 < k.beam * 0.5 + 0.9);
        if let Some((o, _)) = beside.filter(|_| !now) {
            self.craft_gone(slot);
            return self.craft_board(self.player, o as i32, -1, false);
        }
        // by her side: the one with the ground nearer under it; a jet ski's by her seat. Where somebody lies or something stands there: the other side,
        // a step or two along her, or by her stern (25 Dec 2026)
        let mut best: Option<(f32, Vector)> = None;
        let sides: &[f32] = if s.doing == Doing::Deck { if me.z < 0.0 { &[-1.0] } else { &[1.0] } } else { &[-1.0, 1.0] };
        let end = k.long * 0.5;
        let stern = (s.doing != Doing::Deck && me.x + end < 3.6).then_some((Vector::new(-end - 0.5, 0.0, 0.0), 0.0, 1.0));
        let places = [0.0f32, -0.9, 0.9, -1.8, 1.8].into_iter().filter(|d| (me.x + d).abs() < end).flat_map(|d| sides.iter().map(move |&side| (d, side)))
            .map(|(d, side)| (Vector::new(me.x + d, 0.0, side * (k.section(me.x + d).half + 0.45)), side, d.abs() * 0.5)).chain(stern);
        for (p, side, more) in places {
            let w = pose.transform_point(p);
            let (x, z) = (w.x as f64 + self.ph.ox, w.z as f64 - self.ph.oy);
            let water = self.water.at(&self.ph, x, z);
            let low = water.map(|a| a.level - a.depth().min(1.35));
            let ground = self.craft_ground(w, slot);
            let y = match (low, ground) { (Some(l), Some(g)) => l.max(g), (Some(l), None) => l, (None, Some(g)) => g, _ => pose.translation.y };
            let depth = water.map_or(0.0, |a| a.depth());
            let seat = k.seats[s.seat].off[1];
            let to = Vector::new(w.x, y, w.z);
            let score = depth + if side == seat.signum() { 0.0 } else { 0.05 } + more + if self.room_at(to, slot) { 0.0 } else { 100.0 };
            if best.is_none_or(|b| score < b.0) { best = Some((score, to)); }
        }
        let Some((_, to)) = best else { return false };
        let to = pose.inverse_transform_point(to);
        let was = self.possessed == slot as i32;
        self.craft_gone(slot);
        if was { push_ev(&mut self.ev, [EV_LEAVE, slot as f32, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]); }
        let astern = to.x < -end;
        let x = if astern { -end + 0.2 } else { (me.x + to.x) * 0.5 };
        let e = k.section(x);
        let over = Vector::new(x, e.side.max(hip.y - 0.35) + if kind == table::JET { 0.45 } else { 0.62 }, if astern { 0.0 } else { to.z.signum() * (e.half * 0.9) });
        let yaw = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).map_or(0.0, |c| c.yaw);
        self.sailor = Some(Sailor { doing: Doing::Out, t: 0.0, long: if now { 0.0 } else { OUT }, from: hip, over, to, yaw, ..s });
        true
    }
    pub(crate) fn craft_gone(&mut self, slot: usize) {
        if self.possessed == slot as i32 { self.possessed = -1; }
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            v.running = false;
            if let Some(b) = v.boat.as_mut() { (b.lash, b.balanced, b.aboard[0].1) = (0.0, false, 0.0); }
        }
    }
    /// the ground under a physics point, her own body aside
    pub(crate) fn craft_ground(&self, p: Vector, slot: usize) -> Option<f32> {
        let mut f = QueryFilter::default().groups(crate::world::groups(crate::world::G_ALL, crate::world::G_GROUND | crate::world::G_BUILDING)).exclude_sensors();
        if let Some(Some(v)) = self.vehicles.get(slot) { f = f.exclude_rigid_body(v.body); }
        self.ph.w.cast_ray(&Ray::new(p + Vector::new(0.0, 2.5, 0.0), -Vector::Y), 14.0, true, f).map(|(_, t)| p.y + 2.5 - t)
    }

    /// Before the vehicles' step: who weighs on what, and a push by hand. `want`: where the player walks to (m/s, physics)
    pub(crate) fn craft_before(&mut self, want: Vector) {
        let s = self.sailor;
        for (i, v) in self.vehicles.iter_mut().enumerate() {
            let Some(v) = v.as_mut().filter(|v| v.boat.is_some()) else { continue };
            let Some(b) = v.boat.as_mut() else { continue };
            // (the page tells of the water where she was put some frames later: 6 m under it by then, she shot up and over. 25 Dec 2026)
            if b.waits > 0.0 {
                b.waits -= DT;
                let body = &mut self.ph.w.bodies[v.body];
                let mut at = *body.position();
                if let Some(l) = self.water.level(&self.ph, at.translation.x as f64 + self.ph.ox, at.translation.z as f64 - self.ph.oy) {
                    b.waits = 0.0;
                    b.new_to = 1.5;
                    at.translation.y = l - b.k.water;
                } else {
                    at.translation.y += 9.81 * DT * DT;
                }
                let body = &mut self.ph.w.bodies[v.body];
                body.set_position(at, true);
                body.set_linvel(Vector::ZERO, true);
                body.set_angvel(Vector::ZERO, true);
            }
            b.shove = Vector::ZERO;
            b.aboard[0].1 = 0.0;
            b.balanced = false;
            let Some(s) = s.filter(|s| s.slot == i) else { continue };
            let at = b.k.seats[s.seat];
            match s.doing {
                Doing::At => {
                    // (a rider leans with her: their weight goes to the side they turn to)
                    b.aboard[0] = (v3(at.at) + Vector::new(0.0, 0.3, 0.0), PERSON);
                    b.balanced = at.astride || b.k.drive.is_none();
                }
                Doing::Deck | Doing::Along => b.aboard[0] = (s.feet + Vector::Y * 0.95, PERSON),
                Doing::Sit => b.aboard[0] = ((s.feet + Vector::Y * 0.95).lerp(v3(at.at) + Vector::Y * 0.3, smooth(s.t / s.long)), PERSON),
                Doing::In if s.t > s.long * 0.5 && s.to != Vector::ZERO => b.aboard[0] = (s.to + Vector::Y * 0.95, PERSON),
                Doing::In if s.t > s.long * 0.5 => b.aboard[0] = (v3(at.at) * 0.6 + Vector::Y * 0.3, PERSON),
                _ => {}
            }
        }
        // pushed off by hand: on foot at her side, walking against her; once the hands are on her they stay where they are, and the feet after them
        let was = self.pushing.take();
        if want.length_squared() < 0.04 || s.is_some() { return; }
        let Some((me, _, _)) = self.standing() else { return };
        // (no use in water to the chest: they stand on nothing to push from)
        if self.water.at(&self.ph, me.x as f64 + self.ph.ox, me.z as f64 - self.ph.oy).is_some_and(|w| w.level - me.y > 1.25) { return; }
        for i in 0..self.vehicles.len() {
            let Some((k, _, pose)) = self.hull(i) else { continue };
            if self.craft_gap(i, me).is_none_or(|g| g > if was.is_some_and(|w| w.slot == i) { 0.95 } else { 0.6 }) { continue; }
            let q = pose.inverse_transform_point(me);
            if q.y < -2.2 || q.y > k.section(0.0).side { continue; }
            let push = was.filter(|w| w.slot == i && (w.stand - q).with_y(0.0).length() < 1.0).unwrap_or_else(|| {
                // (against her end, along her; against her side, across)
                let x = q.x.clamp(-k.long * 0.49, k.long * 0.49);
                let end = q.x.abs() > k.long * 0.44 || (q.x.abs() > k.long * 0.4 && q.z.abs() < k.section(x).half + 0.1);
                let to = if end { Vector::new(-q.x.signum(), 0.0, 0.0) } else { Vector::new(0.0, 0.0, -q.z.signum()) };
                // (a high end leans out over them: where her stem is at the chest)
                let chest = q.y + PALMS;
                let stem = if end { (0..12).map(|i| q.x.signum() * k.long * (0.497 - i as f32 * 0.008)).find(|&x| { let s = k.section(x); s.side < chest + 0.05 || s.keel < chest }).unwrap_or(q.x.signum() * k.long * 0.48) } else { x };
                let grip = if end { Vector::new(if k.section(stem).side < chest { q.x.signum() * k.long * 0.48 } else { stem }, k.section(x).side - 0.1, q.z.clamp(-0.3, 0.3)) } else { Vector::new(x, k.section(x).side - 0.1, q.z.signum() * k.section(x).half) };
                let wide = if end { (k.section(q.x.signum() * k.long * 0.48).half * 0.8).clamp(0.05, 0.2) } else { 0.2 };
                Push { slot: i, grip, stand: grip - to * if end && k.section(stem).side >= chest { STAND + 0.08 } else { STAND }, to, wide }
            });
            let to = pose.rotation * push.to;
            let way = Vector::new(to.x, 0.0, to.z).normalize_or(Vector::X);
            // (begun, it goes on until they plainly want another way)
            if want.normalize().dot(way) < if was.is_some_and(|w| w.slot == i) { 0.2 } else { 0.5 } { continue; }
            let Some(Some(v)) = self.vehicles.get_mut(i) else { continue };
            let Some(b) = v.boat.as_mut() else { continue };
            let going = self.ph.w.bodies[v.body].linvel().dot(way);
            let pace = (0.9 * (150.0 / k.mass).powf(0.38)).min(0.9);
            // (as over rollers: what the sand would hold her with is not asked of them)
            b.shove = way * (k.mass * (pace - going) * 40.0).clamp(0.0, k.mass * 9.81 * 1.1);
            self.pushing = Some(push);
            break;
        }
    }

    /// Where the player is on the way in, at the helm, on deck or on the way out, drawn there: after the physics' step
    pub(crate) fn craft_people(&mut self) {
        self.craft_throws();
        self.toss_on();
        self.craft_back();
        // both hands on her while she is pushed, the trunk bent as far as that takes: an arm's length from where they stand
        let on = self.pushing.and_then(|p| { let pose = self.hull(p.slot)?.2; Some((pose.transform_point(p.grip), (pose.rotation * p.to).with_y(0.0).normalize_or(Vector::X) * p.wide)) });
        if let Some((p, to)) = on { (self.bent.1, self.bent.2) = (p, to); }
        // (their face to her, whichever way the feet shift)
        if let (Some(way), Some(Some(c))) = (self.pushes(), self.chars.get_mut(self.player.max(0) as usize)) {
            if c.state == State::Animated { c.heading += crate::character::ready::round(c.heading, way.x.atan2(way.z)) * (DT * 14.0).min(1.0); }
        }
        if on.is_some() || self.bent.0 > 0.0 {
            let (mut w, p, to) = self.bent;
            let (wide, to) = (to.length(), to.normalize_or(Vector::X));
            if let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|c| c.as_ref().is_some_and(|c| c.state == State::Animated)) {
                let near = on.is_some() && (p - c.pos).with_y(0.0).length() < STAND + 0.3;
                w = (w + if near { DT * 3.0 } else { -DT * 4.0 }).clamp(0.0, 1.0);
                let e = smooth(w);
                // (a low edge: the heels of the hands behind it, the fingers over it. One at the chest or over it: both palms flat on her, fingers up)
                let high = p.y > c.pos.y + PALMS;
                let at = if high { Vector::new(p.x, c.pos.y + PALMS, p.z) - to * 0.06 } else { p.with_y(p.y.max(c.pos.y + 0.36)) - to * 0.1 + Vector::Y * 0.06 };
                let (along, onto) = if high { (Vector::Y + to * 0.25, to) } else { (to * 0.9 - Vector::Y * 0.2, to * 0.4 - Vector::Y) };
                let across = Vector::Y.cross(to) * wide;
                if e > 0.0 {
                    // (one shoulder's bend takes the other off its place a little: twice round)
                    for (right, at) in [(false, at + across), (true, at - across), (false, at + across), (true, at - across)] { lean_to(c, right, at, 1.3 * e); }
                    let about = Rotation::from_rotation_y(c.yaw);
                    for (right, at) in [(false, at + across), (true, at - across)] {
                        let hand = c.root + about * c.pose.pos[if right { HAND_R } else { HAND_L }];
                        crate::grip::lay(c, right, hand.lerp(at, e), along, onto);
                    }
                }
            } else { w = 0.0; }
            self.bent.0 = w;
        }
        let Some(mut s) = self.sailor else { return };
        if s.doing == Doing::Walk { return; }
        let (Some(a), Some(sit)) = (self.anim.as_ref(), self.seat.as_ref()) else { return };
        let Some(Some(v)) = self.vehicles.get(s.slot) else { self.sailor = None; return };
        let Some(b) = v.boat.as_ref() else { return };
        let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|_| self.player >= 0) else { self.sailor = None; return };
        if c.state != State::Seated { self.sailor = None; return; }
        let k = b.k;
        let pose = *self.ph.w.bodies[v.body].position();
        let q = pose.rotation;
        let at = |p: Vector| pose.transform_point(p);
        let seat = &k.seats[s.seat];
        let stands = seat.does == Does::Stand || (seat.does == Does::Steer && k.drive.is_some_and(|d| d.by == By::Wheel));
        s.t += DT;
        match s.doing {
            Doing::In | Doing::Out => {
                // the hips along a curve over her side; the pose from standing to the seat's, or back
                let inward = s.doing == Doing::In;
                let t = if s.long > 0.0 { (s.t / s.long).min(1.0) } else { 1.0 };
                let e = smooth(t);
                let deck = walked(b.kind) || (inward && s.to != Vector::ZERO);
                // (they stand upright in the world, however she lies)
                let end = if inward { if deck { s.to + q.inverse() * Vector::Y * 0.93 } else { v3(seat.at) + Vector::Y * HIP_UP } } else { s.to + Vector::Y * 0.93 };
                let hip = s.from * (1.0 - e) * (1.0 - e) + s.over * 2.0 * e * (1.0 - e) + end * e * e;
                // (bent at the hips and knees as they go over)
                let bend = (std::f32::consts::PI * t).sin();
                let into = if deck || stands { bend * 0.45 } else if inward { smooth(t * 1.2 - 0.1) } else { 1.0 - smooth(t * 1.3) };
                let turn = q * facing(seat.faces);
                if s.astride {
                    // (a foot into each footwell, the seat between their legs, hands on it: character/astride.rs)
                    let feet = seat.feet.map(|f| v3(f) + Vector::new(ANKLE.1, ANKLE.0, 0.0));
                    let bar = seat.hands.map(|h| h.map_or(end + Vector::new(0.4, 0.2, 0.0), v3) + Vector::new(-WRIST, 0.03, 0.0));
                    let (hip, feet, hands) = crate::character::astride::at(t, s.from, s.want, end, feet, bar);
                    let down = smooth((t - 0.55) / 0.42);
                    c.ride(a, &self.gaits, sit, 0.55 + RECLINE, SHARES, 0.75, at(hip), turn, down.clamp(0.001, 0.999), s.yaw);
                    c.ease_kept(a, at(hip), t);
                    // (they bend to what is ahead of them, not back to what they have passed)
                    for j in [0, 1] { lean_to(c, j == 1, at(hands[j]), (1.0 - 0.25 * down) * smooth((hands[j].x - hip.x) / 0.2)); }
                    for j in [0, 1] {
                        c.foot_to(j == 1, at(feet[j]), 1.0);
                        c.knee_to(j == 1, q * crate::character::astride::knee(j == 1), smooth(t / 0.15));
                        c.reach(j == 1, at(hands[j]), 1.0);
                        c.elbow_to(j == 1, q * crate::character::astride::elbow(j == 1), 1.0 - smooth((t - 0.6) / 0.35));
                    }
                    self.sailor = Some(s);
                    if t >= 1.0 { self.craft_arrive(s); }
                    return;
                }
                if let Some(h) = s.haul.filter(|_| inward) {
                    c.haul(a, &self.gaits, sit, k, &pose, &h, s.t, seat.at[0]);
                    // (one leg over: in from there as from the water)
                    if s.t >= h.long {
                        c.carry_pose();
                        (s.haul, s.t) = (None, 0.0);
                        if let Some(came) = s.came.as_mut() { (came.hips, came.limbs, came.faces) = (pose.inverse_transform_point(c.hips()), c.limbs(&pose), yaw_of(q) + std::f32::consts::FRAC_PI_2 - c.yaw); }
                    }
                    self.sailor = Some(s);
                    return;
                }
                if let Some(came) = s.came.as_mut().filter(|_| inward) {
                    let secs = s.t.min(s.long);
                    let secs = if s.deep { crate::character::haul::lowered(secs) } else { secs };
                    c.over_side(a, &self.gaits, sit, k, seat, &pose, came, secs, rest(k, b.kind, seat).0);
                    self.sailor = Some(s);
                    if t >= 1.0 { self.craft_arrive(s); }
                    return;
                }
                if inward {
                    // (their face to her first, whichever way they stood)
                    let to = if s.over.z == 0.0 { q * Vector::X } else { q * Vector::new(0.0, 0.0, -s.over.z.signum()) };
                    let round = crate::character::ready::round(s.yaw, to.x.atan2(to.z));
                    let yaw = s.yaw + round * smooth(s.t / (round.abs() / 8.0).max(0.15));
                    let turn = if deck { q * facing(-s.over.z.signum() * std::f32::consts::FRAC_PI_2) } else { turn };
                    c.ride(a, &self.gaits, sit, 0.5 * bend, SHARES, 0.6, at(hip), turn, into.max(0.001), yaw);
                } else {
                    // (`ride` turns from a way to the seat's: out, the other way about)
                    c.ride(a, &self.gaits, sit, 0.4 * bend, SHARES, 0.6, at(hip), turn, into.clamp(0.001, 0.999), s.yaw);
                }
                // (out of the pose they came with, not all at once)
                if inward { c.ease_kept(a, at(hip), t); }
                // a hand on her rail over the middle of it
                let hold = at(Vector::new(s.over.x, k.section(s.over.x).side, s.over.z.signum() * k.section(s.over.x).half));
                let w = if s.over.z == 0.0 { 0.0 } else { (bend * 1.6 - 0.5).clamp(0.0, 1.0) };
                c.reach(s.over.z < 0.0, hold, w);
                self.sailor = Some(s);
                if t >= 1.0 {
                    if inward { self.craft_arrive(s); }
                    else {
                        let to = at(s.to);
                        let f = q * Vector::X;
                        let c = self.chars[self.player as usize].as_mut().unwrap();
                        c.seat(&mut self.ph, false, to, f.x.atan2(f.z));
                        self.sailor = None;
                    }
                }
            }
            Doing::Deck => {
                // which way the keys send them, in her own frame, kept inside her rails and off what stands on her
                let want = q.inverse() * self.deck_want;
                let want = Vector::new(want.x, 0.0, want.z).clamp_length_max(DECK);
                let go = want.length();
                s.speed += (go - s.speed) * (DT * 8.0).min(1.0);
                if go > 0.05 {
                    let to = want.x.atan2(want.z);
                    s.turn_to(to);
                    // (straight on; else along what is in the way, the side they went round last before the other: a door ajar, a crate, her rail
                    // are walked round by one key held. Square on to it they go along only where it ends within 60 cm)
                    (s.feet, s.round) = deck_step(k, s.feet, want, s.round);
                }
                strides(c, a, &self.gaits, &mut s, &pose, self.ph.w.bodies[v.body].linvel());
                self.sailor = Some(s);
            }
            Doing::Along => {
                // up to their seat, a foot on her thwarts and one on her side (character/along.rs), then down onto it
                use crate::character::along;
                let ahead = if seat.at[0] < s.feet.x { -1.0 } else { 1.0 };
                let side = if s.feet.z < 0.0 { -1.0 } else { 1.0 };
                let clip = self.gaits.moving[0];
                if s.t < DT * 1.5 {
                    (s.want, s.from) = (c.limbs(&pose), pose.inverse_transform_point(c.hips()));
                    c.carry_drawn();
                    s.phase = along::under(c, a, clip);
                }
                let rest = ((along::end(b.kind, seat.at[0], ahead) - s.feet.x) * ahead).max(0.0);
                let stride = along::step(b.kind, s.feet.x, side, ahead).stride;
                s.speed = (s.speed + 4.0 * DT).min(PLANKS).min(stride / CADENCE).min((6.0 * rest).sqrt()).max(0.25);
                s.feet.x += ahead * (s.speed * DT).min(rest);
                let step = along::step(b.kind, s.feet.x, side, ahead);
                s.feet = Vector::new(s.feet.x, step.y, s.feet.z + (step.z - s.feet.z).clamp(-0.6 * DT, 0.6 * DT));
                // (and turning about as they come to it, to sit down facing the other way: over her side, as the foot on it is the one behind. Turned in over
                // her they stood with their legs crossed)
                let about = ahead * seat.faces.cos() < 0.0;
                s.turn_to(f32::atan2(ahead, if about { side * smooth(1.0 - rest / 0.6) } else { 0.0 }));
                let yaw = yaw_of(q * facing(s.faces));
                let from = along::Began { ankles: [s.want[0], s.want[1]], hips: s.from, t: s.t, under: s.phase };
                along::walk(c, a, &mut Local::default(), clip, &step, (s.feet.x, s.feet.z), ahead, side, yaw, &pose, &from);
                (c.pos, c.heading, c.vel) = (pose.transform_point(s.feet), yaw, self.ph.w.bodies[v.body].linvel());
                if rest < 0.03 {
                    s.want = c.limbs(&pose);
                    // (as they are drawn: the legs are laid far from the clip's here)
                    c.carry_drawn();
                    let from = pose.inverse_transform_point(c.hips());
                    let sat = v3(seat.at) + Vector::Y * HIP_UP;
                    (s.doing, s.t, s.long, s.from, s.over, s.yaw) = (Doing::Sit, 0.0, SITS, from, ((from + sat) * 0.5).with_y(from.y), c.yaw);
                }
                self.sailor = Some(s);
            }
            Doing::Sit => {
                // down onto the seat: about over her side the rest of the way, the foot that was on it in and down, then the one on the thwart
                use crate::character::along;
                let t = (s.t / s.long).min(1.0);
                let e = smooth(t);
                let end = v3(seat.at) + Vector::Y * HIP_UP;
                let hip = s.from * (1.0 - e) * (1.0 - e) + s.over * 2.0 * e * (1.0 - e) + end * e * e;
                let side = if s.feet.z < 0.0 { -1.0 } else { 1.0 };
                let turn = q * facing(seat.faces);
                let (way, over) = (yaw_of(turn), yaw_of(q * facing(side * std::f32::consts::FRAC_PI_2)));
                let round = crate::character::ready::round;
                let by = if round(s.yaw, over).abs() < 1.7 && round(s.yaw, way).abs() > 1.6 { round(s.yaw, over) + round(over, way) } else { round(s.yaw, way) };
                let yaw = s.yaw + by * smooth(t / 0.75);
                c.ride(a, &self.gaits, sit, RECLINE + 0.5 * (std::f32::consts::PI * t).sin(), SHARES, 0.6, at(hip), turn, smooth(t * 1.1 - 0.1).clamp(0.001, 0.999), s.yaw);
                (c.yaw, c.root) = (yaw, at(hip) - Rotation::from_rotation_y(yaw) * c.pose.pos[HIPS]);
                c.ease_kept(a, at(hip), t);
                // (where their feet are as they sit there: Doing::At)
                let fore = Vector::new(seat.faces.cos(), 0.0, seat.faces.sin());
                let ends = [[THIGH_L, SHIN_L, FOOT_L], [THIGH_R, SHIN_R, FOOT_R]].map(|b| b.map(|b| c.pose.pos[b]));
                let sat = [0usize, 1].map(|j| {
                    let [a, b, c0] = ends[j];
                    let joint = end + facing(seat.faces) * (a - c.pose.pos[HIPS]);
                    tread(k, v3(seat.feet[j]), joint, ((b - a).length() + (c0 - b).length()) * 0.985, fore) + fore * ANKLE.1 + Vector::Y * ANKLE.0
                });
                // (the one further out is the one on her side)
                let outer = (s.want[1].z.abs() > s.want[0].z.abs()) as usize;
                for j in [0, 1] {
                    let mut to = along::down(t, s.want[j], sat[j], j == outer);
                    // (inside her as soon as it is lower than her side)
                    let sole = to.y - ANKLE.0;
                    let top = k.section(to.x).side;
                    if sole < top + 0.03 { let most = (inside(k, to.x, sole.min(top - 0.02)) - SHOE.0).max(0.0); to.z = to.z.clamp(-most, most); }
                    c.foot_to(j == 1, at(to), 1.0);
                }
                c.touch(3);
                self.sailor = Some(s);
                if t >= 1.0 { self.craft_arrive(s); }
            }
            Doing::At => {
                // (out of the pose they came with: character/astride.rs settle)
                if s.t < DT * 1.5 { (s.from, s.yaw) = (pose.inverse_transform_point(c.hips()), c.yaw); c.carry_drawn(); }
                let faces = seat.faces;
                let f = facing(faces);
                let mut turn = q * f;
                let ease = DT * 16.0;
                // ---- the hands' places (her axes)
                let ahead = Vector::new(faces.cos(), 0.0, faces.sin());
                let hip0 = v3(seat.at) + Vector::Y * HIP_UP;
                let knee = |z: f32| hip0 + ahead * 0.36 + Vector::new(-ahead.z, 0.0, ahead.x) * z + Vector::Y * 0.1;
                let mut hands = [knee(-0.16), knee(0.16)];
                // (and the way along what each holds, from its first finger to its little one)
                let mut ways = [-Vector::Z, Vector::Z];
                let mut paddling = false;
                let mut slide = Vector::ZERO;
                let mut lean = 0.0;
                let mut twist = 0.0;
                let mut hip = hip0;
                match k.drive.as_ref() {
                    Some(d) if seat.does == Does::Steer => {
                        let pivot = v3(d.pivot);
                        match d.by {
                            By::Bars => {
                                let r = Rotation::from_rotation_y(-b.helm * d.turns);
                                for (h, g) in hands.iter_mut().zip(seat.hands) { if let Some(g) = g { *h = pivot + r * (v3(g) - pivot); } }
                                ways = ways.map(|w| r * w);
                                // (over waves and at speed they stand on their feet a little, and take her with their knees)
                                let to = ((b.slam * 0.5).min(1.0) + (b.in_air > 0.05) as u32 as f32 * 0.9 + (b.plane - 0.25).max(0.0) * 0.5).min(1.0);
                                s.up += (to - s.up) * (DT * if to > s.up { 12.0 } else { 3.0 }).min(1.0);
                                hip += Vector::new(-0.05, 0.13, 0.0) * s.up;
                                lean = 0.55 + 0.2 * s.up + 0.18 * b.helm.abs();
                                // (the shoulders go round with the bars)
                                twist = -b.helm * d.turns * 0.7;
                                // (into the turn)
                                turn = q * Rotation::from_rotation_x(b.helm * 0.16 * (b.through / 8.0).clamp(0.0, 1.0)) * f;
                                hip.z += b.helm * 0.05;
                            }
                            By::Tiller => {
                                let r = Rotation::from_rotation_y(b.turned());
                                for ((h, w), g) in hands.iter_mut().zip(&mut ways).zip(seat.hands) {
                                    // (the thumb to the tiller's end)
                                    if let Some(g) = g { (*h, *w) = (pivot + r * (v3(g) - pivot), r * (pivot - v3(g))); }
                                }
                                lean = 0.12;
                                // (half turned to it on the plank, and along the plank to where it is in reach)
                                let hand = seat.hands[1].or(seat.hands[0]).map_or(hip0, v3);
                                let side = (hand.z - hip0.z).signum();
                                slide.z = side * ((hand.z - hip0.z).abs() - 0.36).clamp(0.0, 0.6);
                                slide.x = (hand.x - hip0.x).signum() * ((hand.x - hip0.x).abs() - 0.3).clamp(0.0, 0.3);
                                // (no nearer her side than their thighs have room)
                                let room = inside(k, hip0.x + slide.x + 0.35, hip0.y - 0.25) - 0.27;
                                slide.z = side * (slide.z.abs().min((room - hip0.z * side).max(0.0)));
                                // (nor so far aft that their back is in the beam behind them, 25 Dec 2026)
                                if let Some([fore, _]) = beams(b.kind) { slide.x = slide.x.max(fore[0] + BEAM + 0.19 - hip0.x); }
                                hip += slide;
                                twist = -side * 0.8;
                            }
                            By::Wheel => {
                                // (the wheel's own circle from the table's two hands: its middle, how wide)
                                if let [Some(l), Some(r)] = seat.hands {
                                    let (l, r) = (v3(l), v3(r));
                                    let mid = (l + r) * 0.5;
                                    let n = Vector::new(-1.0, 0.0, 0.0);
                                    // (hand over hand past a quarter turn: the wheel goes round further than they do)
                                    hands = crate::board::rim_hands(mid, n, (r - l).length() * 0.5, b.helm * 0.35);
                                    // (the thumbs up the rim)
                                    let up = n.cross(Vector::Y);
                                    ways = hands.map(|h| { let w = n.cross(h - mid); if (h - mid).dot(up) > 0.0 { w } else { -w } });
                                }
                            }
                        }
                    }
                    // (laid down while the rod is out: under the rod's own pose once that has them whole, so nothing jumps: rod.rs)
                    _ if self.rod.w < 0.99 && matches!(seat.does, Does::PaddleLeft | Does::PaddleRight) => {
                        let (left, top, blade, trunk, apart) = paddle(b, hip0);
                        // (no faster than arms go: put on her other side it is taken over her, not thrown)
                        for (now, to, most) in [(&mut s.top, top, 3.5), (&mut s.blade, blade, 7.0)] { *now += ((to - *now) * ease.min(1.0)).clamp_length_max(most * DT); }
                        for (now, to) in s.trunk.iter_mut().zip(trunk) { *now += (to - *now) * (ease * 0.5).min(1.0); }
                        // (changing over the hands go by each other along the shaft)
                        s.swap += (left as u32 as f32 - s.swap).clamp(-DT * 4.5, DT * 4.5);
                        let up = [smooth(s.swap), smooth(1.0 - s.swap)];
                        let down = (s.blade - s.top).normalize_or(-Vector::Y);
                        hands = up.map(|u| s.top + down * apart * (1.0 - u));
                        // (the lower hand's thumb up the shaft; the upper one's palm over its end, as over a handlebar)
                        for (w, u) in ways.iter_mut().zip(up) { *w = down.lerp(*w, u).normalize_or(down); }
                        (twist, lean, paddling) = (s.trunk[0], s.trunk[1], true);
                    }
                    _ => {}
                }
                for (h, to) in s.hands.iter_mut().zip(hands) { *h += (to - *h) * (ease * 1.5).min(1.0); }
                // ---- the pose
                if stands {
                    let mut l = Local::default();
                    a.sample(self.gaits.idle, ((s.t / (a.clips[self.gaits.idle].len as f32 / 30.0)) as f32).fract(), &mut l);
                    // (upright in the world, half with her: knees and ankles take the rest)
                    let yaw = yaw_of(turn);
                    let up = Rotation::from_rotation_y(yaw);
                    let feet = at(v3(seat.at));
                    c.pose_at(a, &l, nlerp(up, turn, 0.35), feet, feet.y);
                } else {
                    let mut l = *sit;
                    if twist != 0.0 {
                        for (bone, share) in [(SPINE, 0.5), (CHEST, 0.5)] { l.rot[bone] = (Rotation::from_rotation_y(twist * share) * l.rot[bone]).normalize(); }
                    }
                    c.ride(a, &self.gaits, &l, lean + RECLINE, SHARES, 0.75, at(hip), turn, 1.0, 0.0);
                }
                let mut want = [Vector::ZERO; 4];
                // (what the arms alone do not reach the trunk bends to)
                let holds = |j: usize| paddling || seat.hands[j].is_some();
                for j in [0, 1] {
                    if !holds(j) { continue; }
                    let bar = at(s.hands[j]);
                    let short = (c.root + Rotation::from_rotation_y(c.yaw) * c.pose.pos[[UARM_L, UARM_R][j]] - bar).normalize_or(Vector::Y) * WRIST;
                    lean_to(c, j == 1, bar + short, 0.75);
                }
                let round = k.open && !stands;
                for j in [0, 1] {
                    let mut sole = v3(seat.feet[j]) + slide;
                    if round {
                        let b = [[THIGH_L, SHIN_L, FOOT_L], [THIGH_R, SHIN_R, FOOT_R]][j].map(|b| c.pose.pos[b]);
                        let leg = (b[1] - b[0]).length() + (b[2] - b[1]).length();
                        let hip = pose.inverse_transform_point(c.root + Rotation::from_rotation_y(c.yaw) * b[0]);
                        sole = tread(k, sole, hip, leg * 0.985, ahead);
                    }
                    want[j] = at(sole + ahead * ANKLE.1 + Vector::Y * ANKLE.0);
                    c.foot_to(j == 1, want[j], 1.0);
                    // (astride of a seat the knees are either side of it, not in it)
                    if seat.astride { c.knee_to(j == 1, q * crate::character::astride::knee(j == 1), 1.0); }
                }
                let about = Rotation::from_rotation_y(c.yaw);
                let joint = |c: &crate::character::Character, k: usize| c.root + about * c.pose.pos[k];
                for j in [0, 1] {
                    // (a free hand rests on its thigh, by the knee)
                    if holds(j) {
                        // (over the beam before the motor and down behind it, not through it)
                        if let (Some(two), Does::Steer) = (beams(b.kind), seat.does) {
                            crate::grip::held(c, j == 1, at(s.hands[j]), q * ways[j], 0.0);
                            let to = crate::grip::round(c, j == 1, &pose, &two, BEAM, ways[j].normalize_or(Vector::X), s.elbow);
                            s.elbow += (to - s.elbow).clamp(-DT * 3.0, DT * 3.0);
                            crate::grip::swing(c, j == 1, s.elbow);
                            want[2 + j] = crate::grip::hold(c, j == 1, at(s.hands[j]), q * ways[j], s.elbow);
                        } else {
                            want[2 + j] = crate::grip::close(c, j == 1, at(s.hands[j]), q * ways[j]);
                        }
                        self.grips.now[j] = true;
                        continue;
                    }
                    if !stands {
                        let (hip, knee) = (joint(c, [THIGH_L, THIGH_R][j]), joint(c, [SHIN_L, SHIN_R][j]));
                        // (out of the thigh's top or front, whichever way it slopes, and past the shirt's hem)
                        let along = (knee - hip).normalize_or(Vector::X);
                        let up = q * Vector::Y;
                        let out = (up - along * up.dot(along)).normalize_or(up);
                        let arm = [[UARM_L, FARM_L, HAND_L], [UARM_R, FARM_R, HAND_R]][j].map(|b| joint(c, b));
                        let long = (arm[1] - arm[0]).length() + (arm[2] - arm[1]).length();
                        let on = |t: f32| hip.lerp(knee, t) + out * 0.105;
                        // (nearer the hip where the arm is too short for the knee: leaning out to a tiller far below her rail)
                        let (mut near, mut t) = (0.2f32, 0.62f32);
                        if (on(t) - arm[0]).length() > long * 0.985 {
                            for _ in 0..7 { let mid = (near + t) * 0.5; if (on(mid) - arm[0]).length() > long * 0.985 { t = mid; } else { near = mid; } }
                            t = near;
                        }
                        let mut rest = [on(t), along, -out];
                        if matches!(b.kind, table::CANOE_LARGE | table::CANOE_LARGEST) {
                            // (on a high thwart it is braced on the plank they sit on, as far as the arm reaches it: leaning out to a tiller far below her rail
                            // it does not, and lies on the thigh)
                            let to = if j == 1 { 1.0 } else { -1.0 };
                            let plank = [at(v3(seat.at) + Vector::new(0.03, 0.03, to * 0.34)), q * Vector::new(0.45, 0.0, to * 0.9), -up];
                            let over = (plank[0] - arm[0]).length() / long - 1.0;
                            let short = (over / 0.1).clamp(0.0, 1.0);
                            for (r, p) in rest.iter_mut().zip(plank) { *r = p + (*r - p) * short; }
                        }
                        crate::grip::lay(c, j == 1, rest[0], rest[1], rest[2]);
                    }
                    want[2 + j] = joint(c, [HAND_L, HAND_R][j]);
                }
                if s.t < SETTLES { c.settle(a, at(s.from), s.yaw, s.t, SETTLES); }
                if paddling {
                    // the paddle is where the hands are: through both of them, so it never leaves them whatever they could not reach
                    let on_top = b.paddle.side > 0.0;
                    let palm = |j: usize| pose.inverse_transform_point(crate::grip::fist(c, j == 1));
                    let (t, l) = if on_top { (palm(0), palm(1)) } else { (palm(1), palm(0)) };
                    s.held = (t, (l - t).normalize_or(-Vector::Y));
                    for j in [0, 1] { want[2 + j] = joint(c, [HAND_L, HAND_R][j]); }
                }
                s.want = want;
                self.sailor = Some(s);
            }
            Doing::Walk => {}
        }
    }

    /// thrown off her: turned over, or down on the water too hard, or at an angle
    fn craft_throws(&mut self) {
        let Some(s) = self.sailor.filter(|s| matches!(s.doing, Doing::At | Doing::Deck | Doing::Along | Doing::Sit)) else { return };
        let Some(Some(v)) = self.vehicles.get(s.slot) else { return };
        let Some(b) = v.boat.as_ref() else { return };
        let body = &self.ph.w.bodies[v.body];
        let q = *body.rotation();
        let up = (q * Vector::Y).y;
        let jet = b.kind == table::JET;
        let over = b.throws(up, (q * Vector::X).y);
        // (struck something solid: thrown on over her bow)
        let dv = body.linvel() - v.vel_before;
        let struck = Vector::new(dv.x, 0.0, dv.z).length() > if jet { 5.0 } else { 7.0 };
        if !(over || struck) { return; }
        let vel = v.vel_before;
        let k = b.k;
        let off = k.seats[s.seat].off;
        let away = q * Vector::new(off[0], 0.0, off[1]);
        let fling = vel * 0.85 + Vector::Y * if struck { 2.2 } else { 2.8 } + Vector::new(away.x, 0.0, away.z) * if over { 1.6 } else { 0.8 };
        push_ev(&mut self.ev, [EV_LEAVE, s.slot as f32, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        // (from where they are drawn, and past her before she stops them: tossed.rs)
        self.char_knock(self.player, 0.0, 0.0, 0.0, fling.x, fling.y, fling.z);
    }

    /// a placed craft the player has left far behind goes back to the page, where she lies now
    fn craft_back(&mut self) {
        for i in 0..self.vehicles.len() {
            if !self.whose[i].placed || self.possessed == i as i32 || self.sailor.is_some_and(|s| s.slot == i) { continue; }
            let Some((_, _, pose)) = self.hull(i) else { self.whose[i] = Whose::default(); continue };
            let (x, z) = (pose.translation.x as f64 + self.ph.ox, pose.translation.z as f64 - self.ph.oy);
            if (x - self.focus[0]).hypot(z - self.focus[1]) < BACK as f64 { continue; }
            self.vehicle_remove(i as u32);
        }
    }
    /// she is the game's no more, whoever takes her away (lib.rs vehicle_remove): a placed one is the page's again, where she lies
    pub(crate) fn craft_lost(&mut self, i: usize) {
        // (who is in her, or on their way: on their own feet where they are drawn, else they sat on nothing for good)
        if self.sailor.is_some_and(|s| s.slot == i) {
            let s = self.sailor.take().unwrap();
            if let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|c| s.doing != Doing::Walk && c.as_ref().is_some_and(|c| c.state == State::Seated)) {
                let (at, h) = (c.root, c.heading);
                c.seat(&mut self.ph, false, at, h);
            }
        }
        if self.pushing.is_some_and(|p| p.slot == i) { self.pushing = None; }
        if self.whose.get(i).is_some_and(|w| w.placed) {
            if let Some((_, kind, pose)) = self.hull(i) {
                let (x, z) = (pose.translation.x as f64 + self.ph.ox, pose.translation.z as f64 - self.ph.oy);
                let f = pose.rotation * Vector::X;
                let water = self.vehicles[i].as_ref().and_then(|v| v.boat.as_ref()).map_or(0.0, |b| b.water);
                push_ev(&mut self.ev, [EV_CRAFT_LEFT, self.whose[i].id as f32, x as f32, pose.translation.y, z as f32, f.x.atan2(-f.z), water, kind as f32]);
            }
        }
        if let Some(w) = self.whose.get_mut(i) { *w = Whose::default(); }
    }
    /// room for one more at (x, z): with as many there as are drawn, the farthest nobody is in makes it. False: they are all in use
    fn craft_room(&mut self, x: f64, z: f64) -> bool {
        let (mut many, mut far) = (0, None::<(f64, usize)>);
        for i in 0..self.vehicles.len() {
            let Some((_, _, pose)) = self.hull(i) else { continue };
            many += 1;
            if self.possessed == i as i32 || self.sailor.is_some_and(|s| s.slot == i) { continue; }
            let d = (pose.translation.x as f64 + self.ph.ox - x).hypot(pose.translation.z as f64 - self.ph.oy - z);
            if far.is_none_or(|f| d > f.0) { far = Some((d, i)); }
        }
        if many < AFLOAT { return true; }
        let Some((_, i)) = far else { return false };
        self.vehicle_remove(i as u32);
        true
    }

    /// what the camera follows on her: whoever steers more than her middle, from as far as she needs
    pub(crate) fn craft_follow(&self, slot: i32, still: f32) -> Option<(Vector, f32, f32, f32)> {
        let v = self.afloat(slot)?;
        let b = v.boat.as_ref()?;
        let pose = self.ph.w.bodies[v.body].position();
        let (share, size, height) = match b.kind {
            table::JET => (0.4, 3.0, 1.3), table::CANOE_SMALL => (0.6, 3.6, 1.0), table::CANOE_LARGE => (0.6, 6.4, 2.1), table::CANOE_LARGEST => (0.6, 7.4, 2.4), table::FISHING_BOAT => (0.0, 7.6, 3.4),
            _ => (0.6, 5.6, 1.8),
        };
        let at = pose.transform_point(v3(b.k.seats[helm(b.k)].at) * share * Vector::new(1.0, 0.0, 1.0));
        // (she goes up and down with every wave, the eye with the slow of it)
        Some((Vector::new(at.x, if still == 0.0 { at.y } else { still + (at.y - still) * DT * 3.5 }, at.z), size, height, v.speed))
    }

    /// Pushing her, and on her deck. There the camera goes round with her and swings behind the walker by their own pace, not hers; walking at it, it stays where it is, or
    /// one key held would send them in a ring
    pub(crate) fn deck_follow(&mut self, f: &mut crate::camera::Follow) {
        // (pushing her off it settles behind the way she is pushed: behind the way of the feet, which feel for their place at her stem, it swung round, and
        // ahead with it, until they walked off past her: 25 Dec 2026)
        if let Some(way) = self.pushes() { f.heading = way; f.swing = 1.0; return; }
        let Some(s) = self.sailor.filter(|s| s.doing == Doing::Deck) else { return };
        let Some(Some(v)) = self.vehicles.get(s.slot) else { return };
        self.cam.turn(self.ph.w.bodies[v.body].angvel().y * DT);
        f.speed = s.speed;
        f.swing *= ((1.0 + self.cam.behind(f.heading)) * 0.5).powi(2) * (s.speed / DECK).min(1.0);
    }

    /// her numbers in her record (layout.rs BT_*)
    pub(crate) fn craft_write(v: &Vehicle, pose: &Pose, s: Option<&Sailor>, design: u32, lent: bool, r: &mut [f32]) {
        let Some(b) = v.boat.as_ref() else { return };
        (r[BT_ENGINE], r[BT_PLANE], r[BT_SKIN], r[BT_SLAM], r[BT_WATER]) = (b.engine, b.plane, b.skins, b.slam, b.water);
        r[BT_DESIGN] = design as f32;
        // (which engine she has, to the ear, 0 none, 1 an outboard, 2 a diesel, 3 a jet ski's, and its revs: a screw or a jet out of the water
        // runs away: src/game/sound.ts)
        let (gear, idle, top) = match b.kind { table::JET => (3.0, 1500.0, 6200.0), table::CANOE_SMALL => (0.0, 0.0, 0.0), table::FISHING_BOAT => (2.0, 650.0, 2100.0), _ => (1.0, 950.0, 4600.0) };
        let run = b.engine.abs().min(1.0) * if b.screw_wet { 1.0 } else { 1.22 };
        (r[17], r[18]) = (idle + (top - idle) * run, gear);
        let line = b.line(pose);
        (r[BT_LEVEL], r[BT_ALONG], r[BT_ACROSS], r[BT_BENDS]) = (line[0], line[1], line[2], line[3]);
        let held = s.filter(|s| s.doing == Doing::At && b.k.drive.is_none());
        r[8] = (r[8] as u32 | if b.screw_wet { BT_SCREW } else { 0 } | if held.is_some() { BT_HELD } else { 0 } | if lent { BT_LENT } else { 0 }) as f32;
        if let Some(s) = held {
            let (top, d) = s.held;
            r[BT_PADDLE..BT_PADDLE + 4].copy_from_slice(&[top.x, top.y, top.z, d.x]);
            r[BT_PADDLE_Z] = d.z;
        }
    }
}

/// her room between her planks at (x, y), from her middle to one side (their outside is the table's; accra-sea craft.rs IN_Z, IN_Y)
fn inside(k: &Kind, x: f32, y: f32) -> f32 { k.half_at(&k.section(x), y - PLANK.1) * PLANK.0 }
/// half as thick as a beam her motor hangs from (m), and where the two lie across her (her axes, x and y): only the canoes with an outboard have any
const BEAM: f32 = 0.045;
fn beams(kind: u32) -> Option<[[f32; 2]; 2]> { accra_sea::craft::motor_beams(kind).map(|b| b.map(|(x, y, _)| [-x as f32, y as f32])) }
/// how far from her the feet are of who pushes her (m)
const STAND: f32 = 0.74;
/// where the palms go on a side higher than they are (m over the feet): lower, and the lean of her stem is in their face
const PALMS: f32 = 1.36;
const PLANK: (f32, f32) = (0.94, 0.04);
/// half a shoe's width with a little room, and how far it goes behind the ankle and ahead of it
const SHOE: (f32, f32, f32) = (0.055, 0.08, 0.19);

/// Where a shoe's sole goes in an open hull, sought at `to`: down on her planks, which rise to her sides, both its edges and both its ends clear of
/// them; a leg from the hip joint `hip` that does not reach them there hangs over them, its foot nearer under the knee (her axes)
fn tread(k: &Kind, to: Vector, hip: Vector, leg: f32, ahead: Vector) -> Vector {
    let ends = |x: f32| [x + (ANKLE.1 - SHOE.1) * ahead.x, x + (ANKLE.1 + SHOE.2) * ahead.x];
    let most = ends(to.x).map(|x| inside(k, x, to.y + 0.06)).into_iter().fold(9.0, f32::min) - SHOE.0;
    let z = to.z.clamp(-most.max(0.0), most.max(0.0));
    let low = |x: f32| ends(x).map(|x| k.bottom(x, (z.abs() + SHOE.0) / PLANK.0).map_or(to.y, |y| y + PLANK.1)).into_iter().fold(to.y, f32::max);
    let (dy, dz) = (hip.y - low(to.x) - ANKLE.0, z - hip.z);
    let step = (leg * leg - dy.max(0.0).powi(2) - dz * dz).max(0.015).sqrt().min((to.x - ANKLE.1.abs() * ahead.x - hip.x).abs());
    let x = hip.x + step * (to.x - hip.x).signum() + ANKLE.1.abs() * ahead.x;
    let hangs = hip.y - (leg * leg - step * step - dz * dz).max(0.0).sqrt() - ANKLE.0;
    Vector::new(x, low(x).max(hangs), z)
}

/// The trunk of a person as drawn now bent about the small of the back until the hand's shoulder is an arm's length from `target` (physics), by
/// `most` rad at the most; the head stays turned as it was, most of the way
pub(crate) fn lean_to(c: &mut crate::character::Character, right: bool, target: Vector, most: f32) {
    let (a, b, h) = if right { (UARM_R, FARM_R, HAND_R) } else { (UARM_L, FARM_L, HAND_L) };
    let p = &mut c.pose;
    let to = Rotation::from_rotation_y(c.yaw).inverse() * (target - c.root);
    let arm = ((p.pos[b] - p.pos[a]).length() + (p.pos[h] - p.pos[b]).length()) * 0.985;
    let hub = p.pos[SPINE];
    let (s, t) = (p.pos[a] - hub, to - hub);
    let (r, d) = (s.length(), t.length());
    if (to - p.pos[a]).length() <= arm || r < 0.05 || d < 0.05 { return; }
    let now = (s.dot(t) / (r * d)).clamp(-1.0, 1.0).acos();
    let need = ((r * r + d * d - arm * arm) / (2.0 * r * d)).clamp(-1.0, 1.0).acos();
    let by = (now - need).clamp(0.0, most);
    let axis = s.cross(t).normalize_or(Vector::X);
    let q = Rotation::from_axis_angle(axis, by);
    for k in [SPINE, CHEST, NECK, HEAD, UARM_L, FARM_L, HAND_L, UARM_R, FARM_R, HAND_R, PROP] {
        p.rot[k] = (q * p.rot[k]).normalize();
        p.pos[k] = hub + q * (p.pos[k] - hub);
    }
    p.rot[HEAD] = (Rotation::from_axis_angle(axis, -by * 0.8) * p.rot[HEAD]).normalize();
}

const SHARES: [(usize, f32); 3] = [(HIPS, 0.35), (SPINE, 0.4), (CHEST, 0.25)];
/// the seat pose's trunk lies back so far (ride.rs)
const RECLINE: f32 = 0.22;

impl Sailor {
    /// the way they face on deck as an angle from her +z towards her +x, as atan2(x, z)
    fn faces_z(&self) -> f32 { std::f32::consts::FRAC_PI_2 - self.faces }
    /// turning on their feet towards that angle, a step's worth
    fn turn_to(&mut self, to: f32) {
        let d = to - self.faces_z();
        let d = (d + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
        self.faces -= d * (DT * 9.0).min(1.0);
    }
}

/// (for examples/craft.rs)
pub fn deck_free(k: &Kind, x: f32, z: f32) -> bool { deck_room(k, Vector::new(x, 0.0, z)) }
/// one step over her deck the way asked (`want`, m/s in her own frame, not nothing), `side`: which way round they went last; where it takes them, and that again
pub(crate) fn deck_step(k: &Kind, feet: Vector, want: Vector, side: f32) -> (Vector, f32) {
    let on = want.normalize();
    for (turn, much) in [(0.0f32, 1.0f32), (0.45, 0.9), (0.9, 0.75), (1.3, 0.6), (-0.45, 0.9), (-0.9, 0.75), (-1.3, 0.6), (1.571, 0.6), (-1.571, 0.6)] {
        let to = Rotation::from_rotation_y(turn * side) * on;
        let free = |d: f32| deck_room(k, feet + to * d);
        let p = feet + want.length() * much * DT * to;
        if !deck_room(k, p) || (turn != 0.0 && !free(0.06)) { continue; }
        if turn.abs() > 1.5 && !(1..=6).map(|i| i as f32 * 0.1).take_while(|&d| free(d)).any(|d| deck_room(k, feet + to * d + on * 0.2)) { continue; }
        return (p, if turn < 0.0 { -side } else { side });
    }
    (feet, side)
}

/// room to stand on her deck at `p`
pub(crate) fn deck_room(k: &Kind, p: Vector) -> bool {
    if p.x < -k.long * 0.42 || p.x > FORE { return false; }
    let s = k.section(p.x);
    p.z.abs() < s.half - 0.32 && HOUSE.iter().all(|b| p.x < b[0] || p.x > b[1] || p.z < b[2] || p.z > b[3])
}

/// the place on her deck nearest to `p` with room to stand
fn deck_place(k: &Kind, p: Vector) -> Vector {
    let mut r = 0.0;
    while r < 3.0 {
        for a in 0..16 {
            let (s, c) = (a as f32 * std::f32::consts::FRAC_PI_8).sin_cos();
            let q = p + Vector::new(c * r, 0.0, s * r);
            if deck_room(k, q) { return q; }
        }
        r += 0.1;
    }
    p
}

/// the place just inside her rail on `side`, as near `x` as there is room to stand: not beside her wheelhouse, nor on her nets
fn rail_place(k: &Kind, x: f32, side: f32) -> Vector {
    for i in 0..60 {
        for to in [-1.0f32, 1.0] {
            let x = x + to * i as f32 * 0.1;
            for inside in [0.5f32, 0.34] {
                let p = Vector::new(x, k.floor, side * (k.section(x).half - inside).max(0.0));
                if deck_room(k, p) { return p; }
            }
        }
    }
    deck_place(k, Vector::new(x, k.floor, 0.0))
}

/// where the feet go at `x` along a canoe: on her thwarts, whose tops are at her seats' heights (her axes)
fn plank(k: &Kind, x: f32, z: f32) -> Vector {
    let (mut before, mut after) = (None::<table::P>, None::<table::P>);
    for s in k.seats {
        if s.at[0] <= x && before.is_none_or(|b| s.at[0] > b[0]) { before = Some(s.at); }
        if s.at[0] >= x && after.is_none_or(|a| s.at[0] < a[0]) { after = Some(s.at); }
    }
    let y = match (before, after) {
        (Some(b), Some(a)) => b[1] + (a[1] - b[1]) * ((x - b[0]) / (a[0] - b[0]).max(0.01)),
        (Some(p), None) | (None, Some(p)) => p[1],
        _ => k.floor,
    };
    Vector::new(x, y, z)
}

/// A person on their feet in her at `s.feet`, walking as fast as `s.speed`: upright in the world whatever she does, each foot on her
fn strides(c: &mut crate::Character, a: &Anim, gaits: &crate::Gaits, s: &mut Sailor, pose: &Pose3, vel: Vector) {
    let q = pose.rotation;
    let (idle, walk) = (gaits.idle, gaits.moving[0]);
    let clip = &a.clips[walk];
    s.phase = (s.phase + DT * s.speed / clip.stride.max(0.3)).fract();
    let mut l = Local::default();
    a.sample(idle, ((s.t / (a.clips[idle].len as f32 / 30.0)) as f32).fract(), &mut l);
    let mut w = Local::default();
    a.sample(walk, s.phase, &mut w);
    blend(&mut l, &w, (s.speed / 0.7).clamp(0.0, 1.0));
    // (they stand upright in the world whatever she does; each foot on her deck)
    let yaw = yaw_of(q * facing(s.faces));
    let feet = pose.transform_point(s.feet);
    c.pose_at(a, &l, Rotation::from_rotation_y(yaw), feet, feet.y);
    let n = q * Vector::Y;
    for right in [false, true] {
        let bone = if right { FOOT_R } else { FOOT_L };
        let f = c.root + Rotation::from_rotation_y(c.yaw) * c.pose.pos[bone];
        let d = f - feet;
        c.foot_to(right, f - Vector::Y * ((d.x * n.x + d.z * n.z) / n.y.max(0.5)), 1.0);
    }
    c.pos = feet;
    c.heading = yaw;
    c.vel = vel;
}

/// where the hands and the paddle are before a stroke
fn rest(k: &Kind, _kind: u32, seat: &Seat) -> ([Vector; 2], Vector, Vector) {
    let hip = v3(seat.at) + Vector::Y * HIP_UP;
    let (top, blade) = (hip + Vector::new(0.3, 0.45, -0.15), hip + Vector::new(0.55, 0.25, k.beam * 0.5 + 0.4));
    let hands = std::array::from_fn(|j| seat.hands[j].map_or(hip + Vector::new(0.36, 0.1, j as f32 * 0.32 - 0.16), v3));
    (hands, top, blade)
}

/// how far apart the hands are on the shaft (m)
const APART: f32 = 0.58;
/// The paddle in the hands now: is the left one at its top, its top and its blade (her axes), how far the trunk is turned and bent, how
/// far apart the hands are
fn paddle(b: &crate::boat::Boat, hip: Vector) -> (bool, Vector, Vector, [f32; 2], f32) {
    let p = &b.paddle;
    let side = p.side;
    let wet = b.blade(hip);
    let half = b.k.section(hip.x).half;
    if !p.going && p.wet <= 0.0 {
        // across the knees
        return (side > 0.0, hip + Vector::new(0.34, 0.24, -side * 0.38), hip + Vector::new(0.5, 0.2, side * (half + 0.45)), [0.0, 0.1], APART);
    }
    let out = side * (half * 0.5).min(0.3);
    if p.at < 0.0 {
        // over her to the other side, the shaft near level before the chest, the hands changing over the middle of it
        let o = smooth(1.0 + p.at / OVER);
        let arch = (std::f32::consts::PI * o).sin();
        let (top, blade) = (hip + Vector::new(0.4 - 0.14 * arch, 0.54 - 0.24 * arch, out * (2.0 * o - 1.0)), Vector::new(hip.x + 0.62 + 0.3 * arch, b.k.water + 0.1 + 0.6 * arch, side * (half + 0.3) * (2.0 * o - 1.0)));
        return ((side > 0.0) == (o > 0.5), top, blade, [side * 0.42 * (2.0 * o - 1.0), 0.12], APART * (1.0 - 0.45 * arch));
    }
    // in the water: the blade where boat.rs has it, the top hand over it; back over the water after
    let t = p.at / PULL;
    let (blade, u) = if t < 1.0 { (wet, t) } else {
        let back = ((p.at - PULL) / (1.0 - PULL)).clamp(0.0, 1.0);
        let (out, into) = (hip.x - 0.42, hip.x + 0.62);
        let (a, z) = if p.way < 0.0 { (into, out) } else { (out, into) };
        (Vector::new(a + (z - a) * smooth(back), b.k.water + 0.12 + 0.34 * (std::f32::consts::PI * back).sin(), side * (half + 0.3)), 1.0 - smooth(back))
    };
    let u = if p.way < 0.0 { 1.0 - u } else { u };
    // (the top hand before the face, never at it: out over her side and a forearm ahead, 25 Dec 2026)
    (side > 0.0, hip + Vector::new(0.4 + 0.03 * u, 0.54 - 0.06 * u, out), blade, [side * (0.42 - 0.6 * u), 0.14 - 0.08 * u], APART)
}

#[wasm_bindgen]
impl Game {
    /// A craft of `kind` (accra_sea craft_table) and `design` at a city point (three.js x, y, z), heading clockwise from north (rad), with `water`
    /// m3 in her. Her slot, or -1: a wreck, or no slot free (the farthest one nobody is in gives hers up first)
    pub fn craft_spawn(&mut self, kind: u32, design: u32, x: f64, y: f64, z: f64, heading: f32, water: f32) -> i32 {
        if table::kind(kind).is_none() { return -1; }
        if !self.craft_room(x, z) { return -1; }
        let at = self.ph.to_phys(x, -z, y);
        let Some(slot) = self.vehicles.iter().position(|v| v.is_none()) else { return -1 };
        let Some(mut v) = Vehicle::afloat(&mut self.ph, self.craft0 + kind, kind, at, std::f32::consts::FRAC_PI_2 - heading) else { return -1 };
        if let Some(b) = v.boat.as_mut() { b.water = water; }
        // (an engine's tank, by her kind: health.rs)
        v.health = crate::health::Health::afloat(kind, v.boat.as_ref().is_some_and(|b| b.k.drive.is_some()), crate::hash32((x as f32).to_bits() ^ (z as f32).to_bits().rotate_left(13) ^ kind));
        self.vehicles[slot] = Some(v);
        self.whose[slot] = Whose { on: true, placed: false, id: -1.0, design };
        slot as i32
    }

    /// One put there by the page with the ground at y (a test page's, a graph's), on the water over it or on the sand, the one put before gone; `board`: the
    /// player put with it, at its helm. Its slot, or -1
    #[allow(clippy::too_many_arguments)]
    pub fn craft_put(&mut self, kind: u32, design: u32, x: f64, y: f64, z: f64, heading: f32, board: bool) -> i32 {
        let Some(k) = table::kind(kind) else { return -1 };
        for i in 0..self.whose.len() {
            if self.whose[i].on && self.whose[i].id == PUT {
                if self.possessed == i as i32 || self.sailor.is_some_and(|s| s.slot == i) {
                    if !board { return -1; }
                    self.player_spawn(x, y, z, heading);
                }
                self.vehicle_remove(i as u32);
            }
        }
        let level = self.water.level(&self.ph, x, z);
        let y = level.map_or(y, |l| y.max((l - k.water) as f64));
        let slot = self.craft_spawn(kind, design, x, y, z, heading, 0.0);
        if slot < 0 { return -1; }
        if let Some(b) = self.vehicles[slot as usize].as_mut().and_then(|v| v.boat.as_mut()).filter(|_| level.is_none()) { b.waits = 2.0; }
        self.whose[slot as usize].id = PUT;
        if board && self.player_spawn(x, y + 1.0, z, heading) >= 0 && self.enter_vehicle(slot, true) && self.craft_doing() == 4 {
            // (one whose deck is walked: called for to be steered, so at her wheel)
            self.craft_helm(slot as usize, helm(k));
        }
        slot
    }

    /// The page's placed craft near the player, CRAFT_REC numbers each: what F can find besides the game's own
    pub fn set_crafts(&mut self, v: &[f64]) {
        self.crafts.clear();
        for r in v.chunks_exact(CRAFT_REC) {
            // (one of these is the game's already)
            if self.whose.iter().any(|w| w.placed && w.id == r[0]) { continue; }
            self.crafts.push(Placed { id: r[0], kind: r[1] as u32, design: r[2] as u32, at: [r[3], r[4], r[5]], heading: r[6] as f32, water: r[7] as f32 });
        }
    }

    /// a seat of `craft` (a slot) nobody has: the one who steers' first; -1 none
    pub fn craft_seat_free(&self, craft: i32) -> i32 {
        let Some((k, _, pose)) = self.hull(craft.max(0) as usize).filter(|_| craft >= 0) else { return -1 };
        // (turned over there is nothing to sit on: `craft_board` turns her back first)
        let _ = pose;
        let taken = |i: usize| self.sailor.is_some_and(|s| s.slot == craft as usize && s.seat == i && s.doing != Doing::Walk);
        let h = helm(k);
        if !taken(h) { return h as i32; }
        (0..k.seats.len()).find(|&i| !taken(i)).map_or(-1, |i| i as i32)
    }

    /// The nearest craft within `within` m of person `who` (their hips): its slot, or -1. For who swims: the placed ones are looked at too
    pub fn craft_near(&mut self, who: i32, within: f32) -> i32 {
        let Some(me) = self.chars.get(who.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| who >= 0).map(|c| c.hips()) else { return -1 };
        let best = (0..self.vehicles.len()).filter_map(|i| Some((i, self.craft_gap(i, me)?))).filter(|b| b.1 < within).min_by(|a, b| a.1.total_cmp(&b.1));
        best.map(|b| b.0 as i32).or_else(|| self.craft_take(me, within)).unwrap_or(-1)
    }

    /// Person `person` (a slot; the player's alone for now) gets into `craft` (a slot) at `seat` (-1: the first free), from where their hips are
    /// drawn now: from the sand, a craft alongside, or `from_water` hanging on her side (slower, over the place they hold). Turned over, she is turned
    /// back first. False when they cannot
    pub fn craft_board(&mut self, person: i32, craft: i32, seat: i32, from_water: bool) -> bool {
        if person < 0 || person != self.player || craft < 0 { return false; }
        let seat = if seat >= 0 { seat } else { self.craft_seat_free(craft) };
        let slot = craft as usize;
        let Some((k, kind, pose)) = self.hull(slot) else { return false };
        if seat < 0 || seat as usize >= k.seats.len() { return false; }
        // on her side or her back: righted where she floats, half her water out of her
        if (pose.rotation * Vector::Y).y < 0.4 {
            let level = self.vehicles[slot].as_ref().and_then(|v| v.boat.as_ref()).and_then(|b| b.level());
            let y = level.map_or(pose.translation.y, |l| l - k.water);
            if let Some(Some(v)) = self.vehicles.get_mut(slot) {
                v.stand(&mut self.ph, y - 0.05);
                if let Some(b) = v.boat.as_mut() { b.water *= 0.4; b.over = 0.0; }
            }
        }
        let Some((k, _, pose)) = self.hull(slot).map(|h| (h.0, h.1, h.2)) else { return false };
        let Some(Some(c)) = self.chars.get_mut(person as usize) else { return false };
        let hips = pose.inverse_transform_point(c.hips());
        let (me, yaw) = (c.pos, c.yaw);
        // (the pose and the limbs they come with: character/astride.rs)
        let limbs = c.limbs(&pose);
        c.carry_pose();
        c.seat(&mut self.ph, true, me, 0.0);
        let at = v3(k.seats[seat as usize].at);
        let side = if hips.z < 0.0 { -1.0 } else { 1.0 };
        let astern = kind == table::JET && hips.x < -k.long * 0.42;
        // (over her rail by where they are, a ski's stern over her swim board)
        let x = if astern { hips.x.max(-k.long * 0.5) } else { hips.x.clamp(-k.long * 0.3, k.long * 0.3) };
        let s = k.section(x);
        let over = Vector::new(if astern { x + 0.3 } else { x }, s.side.max(at.y - 0.2) + if astern { 0.6 } else { 0.7 }, if astern { 0.0 } else { side * s.half * 0.85 });
        // on her deck: just inside her rail
        // (far from their seat in one with thwarts from end to end: onto those, and along them)
        let far = (at.x - x).abs();
        let planks = k.drive.is_some_and(|d| d.by == By::Tiller) && far > STEPS;
        let to = if walked(kind) { Vector::new(x, k.floor, side * (s.half - 0.45).max(0.0)) } else if planks { plank(k, x + (at.x - x).signum() * 0.35, side * s.half * 0.3) } else { Vector::ZERO };
        // (from the water onto a ski: they are on her swim board by now, and walk on astride of her seat)
        let astride = from_water && kind == table::JET && hips.x < -k.long * 0.3 && hips.z.abs() < 0.4;
        let long = if astride { crate::character::astride::LONG } else if from_water { 1.7 } else { IN[(kind != table::JET) as usize] };
        // (no faster along her than a person shifts: the curve's quickest is twice its mean)
        // (and up over a high side no faster than one climbs)
        let end = if to == Vector::ZERO { at + Vector::Y * HIP_UP } else { to + Vector::Y * 0.93 };
        let way = ((over - hips).length() + (end - over).length() + (end - hips).length()) * 0.5;
        let long = if astride { long } else { long.max(way * 1.96 / CLIMB).max(if to == Vector::ZERO { far * 1.96 / SHIFT } else { 0.0 }) };
        // (from the water over an open craft's side: on her thwarts, on her deck, or down in a dugout and along her)
        let climbs = if from_water { None } else { crate::character::haul::high(k, hips) };
        let came = ((from_water || climbs.is_some()) && k.open).then(|| {
            use crate::character::over_side as o;
            let (land, stands) = comes_down(kind, k, hips.x, side);
            o::Came { kind, hips, limbs, faces: yaw_of(pose.rotation) + std::f32::consts::FRAC_PI_2 - yaw, land, stands, legs: Default::default() }
        });
        let (to, long) = came.map_or((to, long), |c| (if c.stands { c.land } else { Vector::ZERO }, crate::character::over_side::long(c.land, c.stands, &k.seats[seat as usize])));
        let deep = climbs.is_some() && came.is_some_and(|c| crate::character::haul::deep(k, c.land));
        let long = if deep { long + crate::character::haul::LATER } else { long };
        self.mounting = None;
        self.board = None;
        self.sailor = Some(Sailor { slot, seat: seat as usize, doing: Doing::In, t: 0.0, long, from: hips, over, to, yaw, feet: to, faces: 0.0, speed: 0.0, phase: 0.0, round: 1.0,
            hands: [Vector::ZERO; 2], top: Vector::ZERO, blade: Vector::ZERO, held: (Vector::ZERO, -Vector::Y), up: 0.0, trunk: [0.0; 2], swap: 0.5, elbow: 0.0, want: limbs, astride, came,
            haul: climbs.map(|long| crate::character::haul::Haul { hips, limbs, yaw, long }), deep });
        true
    }

    /// what the player does with a craft: 0 nothing, 1 walks to her, 2 gets in, 3 at the helm, 4 on her deck, 5 gets out, 6 walks along her to her helm
    pub fn craft_doing(&self) -> u32 {
        self.sailor.map_or(0, |s| match s.doing { Doing::Walk => 1, Doing::In | Doing::Sit => 2, Doing::At => 3, Doing::Deck => 4, Doing::Out => 5, Doing::Along => 6 })
    }

    /// (a check) how far each ankle and wrist is from where it is put (left foot, right, left hand, right; m) in scratch 0 .. 3
    pub fn pg_craft_gap(&mut self) -> bool {
        let Some(s) = self.sailor.filter(|s| s.doing == Doing::At) else { return false };
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize) else { return false };
        let turn = Rotation::from_rotation_y(c.yaw);
        for (k, bone) in [FOOT_L, FOOT_R, HAND_L, HAND_R].into_iter().enumerate() {
            self.scratch[k] = (c.root + turn * c.pose.pos[bone] - s.want[k]).length() as f64;
        }
        true
    }
}
const _: () = assert!(ABOARD >= 1);

// (the checks': examples/craft.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Game {
    pub fn pushed(&self) -> String { format!("{:?} gap {:?} vel {:?} player {:?}", self.pushing.map(|p| p.slot), self.standing().map(|m| (0..4).filter_map(|i| self.craft_gap(i, m.0)).next()), self.vehicles[0].as_ref().map(|v| self.ph.w.bodies[v.body].linvel()), self.standing().map(|m| m.0)) }
    pub fn sailor_now(&self) -> Option<Sailor> { self.sailor }
    pub fn hull_at(&self, slot: i32) -> Vector { self.hull(slot as usize).map_or(Vector::ZERO, |h| h.2.translation) }
    pub fn hull_turn(&self, slot: i32) -> Rotation { self.hull(slot as usize).map_or(Rotation::IDENTITY, |h| h.2.rotation) }
    pub fn boat_of(&self, slot: i32) -> Option<&crate::boat::Boat> { self.vehicles.get(slot as usize)?.as_ref()?.boat.as_deref() }
    /// the player's hips and feet as drawn, and the way they face, in her axes
    pub fn craft_drawn(&self) -> Option<([Vector; 3], f32)> {
        let (_, _, pose) = self.hull(self.sailor.filter(|s| s.doing != Doing::Walk)?.slot)?;
        let c = self.chars.get(self.player.max(0) as usize)?.as_ref()?;
        let l = c.limbs(&pose);
        Some(([pose.inverse_transform_point(c.hips()), l[0], l[1]], c.yaw - yaw_of(pose.rotation)))
    }
    /// how deep the worst part of the player's body (their capsule, on their feet) is in vehicle `slot`'s solid shape (m; below 0: that much room), and
    /// how far off its middle their hips are, in its axes (examples/craftoff.rs)
    pub fn caught(&self, slot: i32) -> Option<(f32, Vector)> {
        let c = self.chars.get(self.player.max(0) as usize)?.as_ref()?;
        let body = &self.ph.w.bodies[self.vehicles.get(slot.max(0) as usize)?.as_ref()?.body];
        let mine: Vec<_> = match c.ragdoll.as_ref() { Some(r) => r.bodies.iter().flat_map(|&b| self.ph.w.bodies[b].colliders().to_vec()).collect(), None => vec![c.sensor] };
        let mut deep = -9.0f32;
        for a in mine { for &b in body.colliders() {
            let (a, b) = (&self.ph.w.colliders[a], &self.ph.w.colliders[b]);
            if let Ok(Some(k)) = rapier3d::parry::query::contact(a.position(), a.shape(), b.position(), b.shape(), 3.0) { deep = deep.max(-k.dist); }
        } }
        Some((deep, body.position().inverse_transform_point(c.hips())))
    }
    /// how deep the player, on their feet, stands in whoever lies about (m; below 0: that much room)
    pub fn treads(&self) -> f32 {
        let me = self.player.max(0) as usize;
        let Some(Some(c)) = self.chars.get(me) else { return -9.0 };
        let a = &self.ph.w.colliders[c.sensor];
        let lying = self.chars.iter().enumerate().filter(|(i, _)| *i != me).filter_map(|(_, c)| c.as_ref()?.ragdoll.as_ref()).flat_map(|r| r.bodies.iter().flat_map(|&b| self.ph.w.bodies[b].colliders()));
        lying.filter_map(|&b| { let b = &self.ph.w.colliders[b]; rapier3d::parry::query::contact(a.position(), a.shape(), b.position(), b.shape(), 3.0).ok().flatten().map(|k| -k.dist) }).fold(-9.0, f32::max)
    }
    /// how far below the top of her side the lowest part of the player's body is that is in her planks just now (m; an open craft's), 0: none is
    pub fn through(&self, slot: i32) -> f32 {
        let (Some((k, _, pose)), Some(Some(c))) = (self.hull(slot.max(0) as usize), self.chars.get(self.player.max(0) as usize)) else { return 0.0 };
        let Some(r) = c.ragdoll.as_ref().filter(|_| k.open) else { return 0.0 };
        r.bodies.iter().map(|&b| {
            let p = pose.inverse_transform_point(self.ph.w.bodies[b].center_of_mass());
            let e = k.section(p.x);
            if p.x.abs() < k.long * 0.5 && p.y > e.keel && p.y < e.side && (p.z.abs() - k.half_at(&e, p.y)).abs() < 0.05 { e.side - p.y } else { 0.0 }
        }).fold(0.0, f32::max)
    }
    /// the same of character `who`, killed where they lie (a body that stays)
    pub fn lies_dead(&mut self, who: i32) { self.char_knock(who, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0); if let Some(Some(c)) = self.chars.get_mut(who as usize) { c.dead = true; } }
    /// how a character does: ragdoll.rs' mode by number (character.rs mode), and its seconds in it
    pub fn how(&self, who: i32) -> (i32, f32) { self.chars.get(who.max(0) as usize).and_then(|c| c.as_ref()).map_or((-1, 0.0), |c| c.mode()) }
    /// where the player stands (a city point), nowhere: zeros
    pub fn standing_at(&self) -> [f64; 3] { self.standing().map_or([0.0; 3], |m| [m.0.x as f64 + self.ph.ox, m.0.y as f64, m.0.z as f64 - self.ph.oy]) }
    /// the whole of them as drawn, joint by joint, in her axes, and her side and half width at the hips (examples/haul.rs)
    pub fn craft_joints(&self) -> Option<(Vec<Vector>, [f32; 2])> {
        let (k, _, pose) = self.hull(self.sailor.filter(|s| s.doing != Doing::Walk)?.slot)?;
        let c = self.chars.get(self.player.max(0) as usize)?.as_ref()?;
        let about = Rotation::from_rotation_y(c.yaw);
        let e = k.section(pose.inverse_transform_point(c.hips()).x);
        Some((c.pose.pos.iter().map(|&p| pose.inverse_transform_point(c.root + about * p)).collect(), [e.side, e.half]))
    }
    /// how far through her planks the worst of the rider's shoes, knees and hips are (m; below 0: that much room), and how far over them the soles hang
    pub fn craft_legs(&self) -> Option<([f32; 3], [f32; 2])> {
        let s = self.sailor.filter(|s| s.doing == Doing::At)?;
        let (k, _, pose) = self.hull(s.slot)?;
        if !k.open || walked(self.hull(s.slot)?.1) { return None; }
        let c = self.chars.get(self.player.max(0) as usize)?.as_ref()?;
        let at = |b: usize| pose.inverse_transform_point(c.root + Rotation::from_rotation_y(c.yaw) * c.pose.pos[b]);
        let past = |p: Vector, r: f32| { let e = k.section(p.x); if p.y >= e.side { -1.0 } else { p.z.abs() + r - inside(k, p.x, p.y) } };
        let mut out = [-9.0f32; 3];
        let mut hang = [9.0f32; 2];
        for (j, bones) in [[FOOT_L, SHIN_L, THIGH_L], [FOOT_R, SHIN_R, THIGH_R]].into_iter().enumerate() {
            let a = at(bones[0]) - Vector::Y * ANKLE.0;
            for dx in [-SHOE.1, SHOE.2] {
                let p = a + Vector::X * dx;
                // (height: how far under her planks the sole's edge is)
                let low = k.bottom(p.x, (p.z.abs() + SHOE.0 - 0.005) / PLANK.0).map_or(9.0, |y| y + PLANK.1);
                out[0] = out[0].max(low - p.y);
                hang[j] = hang[j].min(p.y - low);
            }
            out[1] = out[1].max(past(at(bones[1]), 0.07));
            out[2] = out[2].max(past(at(bones[2]), 0.1));
        }
        Some((out, hang))
    }
    /// one step with the player walking her deck towards (x ahead, z right)
    pub fn deck_go(&mut self, x: f32, z: f32) {
        self.step(false);
        let Some(Some(v)) = self.sailor.and_then(|s| self.vehicles.get(s.slot)) else { return };
        self.deck_want = *self.ph.w.bodies[v.body].rotation() * Vector::new(x, 0.0, z).normalize_or(Vector::ZERO) * 1.4;
        self.craft_people();
    }
    pub fn pg_roll(&mut self, slot: i32, by: f32) {
        let Some(Some(v)) = self.vehicles.get(slot.max(0) as usize) else { return };
        if let Some(b) = self.ph.w.bodies.get_mut(v.body) { let q = *b.rotation() * Rotation::from_rotation_x(by); b.set_rotation(q, true); }
    }
}
