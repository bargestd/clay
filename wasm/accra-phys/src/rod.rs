//! Fishing with a rod (docs/research/water-play/PLAN.md; docs/worklog/fish-session.md): the player takes it out (B_ROD), holds B_CAST to wind up and lets go to
//! cast, waits, strikes when the float goes under, plays the fish with the reel (B_CAST held) and lands it. On foot by the water, in a canoe, on a deck.
//!
//! - **The rod in the hand**: the arms and the trunk from the anglers' clips (rodIdle, rodCast) over whatever the person does otherwise, from the waist up, so it
//!   works walking, seated and on a deck; the rod lies in the right hand as its grip does, the left goes round with the crank (two-bone IK).
//! - **What pulls at its tip** bends it (accra_sea::craft_table rod_bend, as drawn): the line, and its own weight when it is swung.
//! - **The line's end** is a point on a line of a length: thrown, falling, afloat on the drawn water and going with it, on the sand, or a fish's mouth.
//! - **The bite**: the page is asked what swims where the float lies (EV_ROD ASKS; the sea life's own shoals: src/render/seaLife) and says which comes and when.
//!   Nothing there, no bite.
//! - **Playing it**: the fish pulls as its weight has it, turns, tires, comes up on its side; the reel's drag gives line over so hard a pull, and reeling against a run
//!   breaks it. **Its own motion** (the fish kit's hooked, tired and out-of-the-water ones: fish-kit.js FishActor) as four numbers its shader reads.
//!
//! Cost: put away, one compare a step. Out: a pose sampled, twelve bones, one arm's IK, one ask of the water. Nothing allocated.
use crate::anim::*;
use crate::character::{Character, State};
use crate::craft_ride::Doing as Aboard;
use crate::layout::*;
use crate::world::{groups, DT, G_ALL, G_BUILDING, G_GROUND, G_PROP};
use crate::{push_ev, Game};
use accra_sea::craft_table::{self as table, rod_at, rod_bend, ROD_CRANK, ROD_TIP};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// what happens to it: what (below), where (three.js), then three numbers of its own
pub const EV_ROD: f32 = 22.0;
pub const OUT: f32 = 1.0;
pub const AWAY: f32 = 2.0;
pub const THROWN: f32 = 3.0;
/// the float lies on the water and nothing is on its way: what swims there? (`rod_fish` is the answer)
pub const ASKS: f32 = 4.0;
pub const NIBBLES: f32 = 5.0;
pub const TAKES: f32 = 6.0;
/// (its kind, length, weight)
pub const HOOKED: f32 = 7.0;
/// (why: 1 struck too early, 2 too late, 3 shaken off)
pub const LOST: f32 = 8.0;
pub const BROKE: f32 = 9.0;
/// (its kind, length, weight)
pub const LANDED: f32 = 10.0;
pub const KEPT: f32 = 11.0;
/// it came down on dry ground
pub const DRY: f32 = 12.0;

/// the clips by place: standing with it, the cast
pub const CLIPS: usize = 2;
/// of the cast's frames: wound up, the line let go, the follow-through done
const WOUND: f32 = 44.0;
const LETS_GO: f32 = 60.0;
const FOLLOWED: f32 = 112.0;
/// how long the button is held for the longest cast (s), and how fast the float leaves (m/s: at the least, and more by the power)
const WINDS: f32 = 1.25;
const THROW: [f32; 2] = [6.5, 13.5];
/// the grip's middle from the wrist's joint, in the hand as it rests (fingers down, the thumb ahead); how far the rod leans from the thumb's way to the fingers' (rad)
const GRIP: [f32; 3] = [0.022, -0.085, 0.012];
const LEANS: f32 = 0.5;
/// where the left hand has the butt in a cast (m along it from the right one)
const BUTT: f32 = -0.2;
/// the crank's knob from its axle, as the model has it (m)
const KNOB: [f32; 3] = [0.0, 0.052, -0.055];
/// the line (N): it breaks, the drag gives, the drag while it is reeled; how much it stretches with the rod's give (N/m)
const BREAKS: f32 = 46.0;
const DRAG: f32 = 27.0;
const DRAG_REELED: f32 = 50.0;
const STRETCH: f32 = 42.0;
/// line out when the float hangs from the tip (m), the most there is on the spool; the reel (m/s, turns a metre)
const HANGS: f32 = 0.55;
/// how much of the anchor's rope lies slack (m)
const MOOR: f32 = 1.0;
/// how far out from her bow it is dropped (m)
const CARRIED: f32 = 7.0;
/// what is baled out of her while one fishes (litres a second)
const BALED: f32 = 1.5;
const SPOOL: f32 = 60.0;
const REELS: f32 = 1.35;
/// and by so much faster where the line is slack
const SLACKER: f32 = 1.2;
const TURNS: f32 = 1.25;
/// line out when a tired fish is lifted (m)
const LIFTS: f32 = 3.6;
const G: f32 = 9.81;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Doing { Away, Idle, Wind, Cast, Fly, Wait, Nibble, Take, Play, Land, Show }

/// a fish on the hook
#[derive(Clone, Copy, Debug)]
pub struct Fish {
    pub kind: f32,
    pub long: f32,
    pub kg: f32,
    /// its mouth (physics), how it goes, the way it faces and its back's, both eased
    pub at: Vector,
    pub v: Vector,
    pub fwd: Vector,
    pub up: Vector,
    /// which way it swims, for how long still, how hard
    way: Vector,
    till: f32,
    surge: f32,
    /// what it has left (0 .. 1)
    pub left: f32,
    pub roll: f32,
    /// its tail: where in a beat, how wide (of its length), how it bends, how hard it goes
    pub beat: [f32; 4],
    /// since it left the water (s)
    air: f32,
    splash: f32,
}

pub struct Rod {
    pub doing: Doing,
    /// how long at it (s)
    t: f32,
    /// how much the arms are the rod's, how much of that the cast's
    pub w: f32,
    cast_w: f32,
    /// how far the trunk is turned towards the line from where the hips face (rad)
    twist: f32,
    clips: [i32; CLIPS],
    idle_t: f32,
    /// frames into the cast
    frame: f32,
    pub power: f32,
    /// the rod (its x along it to the tip, y away from the reel), its tip as it is bent and as it would be straight
    pub at: Pose,
    pub tip: Vector,
    straight: Vector,
    whips: Vector,
    pub bend: [f32; 2],
    bends: [f32; 2],
    pub crank: f32,
    /// the line's end, how it goes, how much line there is to it
    pub end: Vector,
    vel: Vector,
    pub out: f32,
    wet: bool,
    lies: bool,
    /// the float pulled under by so much (m)
    pub under: f32,
    /// what is on its way, and in how long (s)
    comes: Option<[f32; 3]>,
    pub next: f32,
    asked: f32,
    asked_at: Vector,
    pub fish: Option<Fish>,
    /// the pull on the line (N), how near it is to breaking (0 .. 1), how long it has been slack (s)
    pub pull: f32,
    strain: f32,
    slack: f32,
    /// the craft one fishes from lies to an anchor: which she is, where her bow is held (physics; its height is not kept), the way out to the deeper water
    moor: Option<(usize, Vector, Vector)>,
    /// on the way from her wheel out to where one fishes from her: which corner of AFT is next, and for how long already (s); and there
    walk: Option<(usize, f32)>,
    pub(crate) there: bool,
    /// asked for before they stood in her
    soon: bool,
    /// where whoever holds it was a step ago (physics)
    seen: Vector,
    rnd: u32,
}
impl Default for Rod {
    fn default() -> Self {
        Rod { doing: Doing::Away, t: 0.0, w: 0.0, cast_w: 0.0, twist: 0.0, clips: [-1; CLIPS], idle_t: 0.0, frame: 0.0, power: 0.0, at: Pose::IDENTITY, tip: Vector::ZERO, straight: Vector::ZERO,
            whips: Vector::ZERO, bend: [0.0; 2], bends: [0.0; 2], crank: 0.0, end: Vector::ZERO, vel: Vector::ZERO, out: HANGS, wet: false, lies: false, under: 0.0, comes: None, next: 0.0,
            asked: 0.0, asked_at: Vector::ZERO, fish: None, pull: 0.0, strain: 0.0, slack: 0.0, moor: None, walk: None, there: false, soon: false, seen: Vector::ZERO, rnd: 0x2545_f491 }
    }
}

fn smooth(x: f32) -> f32 { let x = x.clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) }
fn flat(v: Vector) -> Vector { Vector::new(v.x, 0.0, v.z) }
/// the turn with these for its x and (as near as it goes) its y
fn turned(x: Vector, y: Vector) -> Rotation {
    let x = x.normalize_or(Vector::X);
    let y = (y - x * y.dot(x)).normalize_or(if x.y.abs() < 0.9 { (Vector::Y - x * x.y).normalize() } else { (Vector::Z - x * x.z).normalize() });
    Rotation::from_mat3(&Mat3::from_cols(x, y, x.cross(y))).normalize()
}

impl Rod {
    fn next(&mut self) -> f32 {
        let mut x = self.rnd;
        x ^= x << 13; x ^= x >> 17; x ^= x << 5;
        self.rnd = x;
        (x >> 8) as f32 / 16_777_216.0
    }
    fn go(&mut self, d: Doing) { self.doing = d; self.t = 0.0; }
    /// it is out, or on its way back
    pub fn out(&self) -> bool { self.doing != Doing::Away }
    /// it is drawn in their hands
    pub fn shown(&self) -> bool { !(self.w < 0.35 && !self.out() || self.w < 0.12) }
    /// whoever holds it stands where they are for it
    pub fn stands(&self) -> bool { matches!(self.doing, Doing::Wind | Doing::Cast) }
    pub fn shift(&mut self, d: Vector) {
        self.at.translation += d;
        for p in [&mut self.tip, &mut self.straight, &mut self.end, &mut self.asked_at, &mut self.seen] { *p += d; }
        if let Some(f) = self.fish.as_mut() { f.at += d; }
        if let Some(m) = self.moor.as_mut() { m.1 += d; }
    }
    /// everything off the hook, the float at the tip again
    fn bare(&mut self) {
        (self.fish, self.comes, self.pull, self.strain, self.slack, self.under) = (None, None, 0.0, 0.0, 0.0, 0.0);
        (self.wet, self.lies) = (false, false);
    }
    fn put(&mut self) { self.bare(); self.out = HANGS; self.go(Doing::Away); }

    /// what the tip feels, and how far that bends it. `line`: the way the line pulls (N, physics)
    fn bent(&mut self, line: Vector) {
        let tip = self.at.transform_point(Vector::from(rod_at(ROD_TIP, [0.0; 2])));
        // (its own weight, swung: what its tip speeds up by, over a thirtieth of a second)
        let v = (tip - self.straight) / DT;
        self.straight = tip;
        let a = (v - self.whips) * 30.0;
        self.whips += a * DT;
        let own = (-a * 0.05).clamp_length_max(13.0);
        let p = self.at.rotation.inverse() * (line + own);
        let to = rod_bend([p.x, p.y, p.z]);
        for k in 0..2 {
            self.bends[k] += ((to[k] - self.bend[k]) * 300.0 - self.bends[k] * 17.0) * DT;
            self.bend[k] = (self.bend[k] + self.bends[k] * DT).clamp(-table::ROD_MOST, table::ROD_MOST);
        }
        self.tip = self.at.transform_point(Vector::from(rod_at(ROD_TIP, self.bend)));
    }
    /// turned by the reel this step (m of line): what of it came in
    fn reel(&mut self, by: f32, least: f32) {
        let to = (self.out - by * DT).max(least);
        self.crank = (self.crank + (self.out - to).max(by * DT * 0.25) * TURNS * std::f32::consts::TAU) % (std::f32::consts::TAU * 64.0);
        self.out = to;
    }
}

/// from the fishing boat's wheel out through her door, round it where it stands open, to her after deck by the rail (her own axes, m: ahead, right): in her
/// wheelhouse, and between it and her rail, the rod went through its wall and its roof (craft_ride.rs HOUSE). The first: from her right side round the wall's end
/// before the nets
const AFT: [[f32; 2]; 6] = [[-0.35, 1.2], [0.15, 0.15], [-0.3, 0.4], [-0.92, 0.45], [-0.95, -0.1], [-1.45, -0.75]];
fn housed(p: Vector) -> bool { p.x > -0.5 }
/// which of AFT they begin with from `p`: on her left, beside the wall and behind it, clear of the door, it is straight there
fn aft_from(p: Vector) -> usize {
    if p.z < if p.x > -0.1 { -0.85 } else { -0.26 } { 5 } else if p.x > -0.1 && p.z > 0.85 { 0 } else if p.x > 0.15 { 1 } else if p.x > -0.3 { 2 } else { 3 }
}
fn aft_next(k: usize) -> usize { if k == 0 { 2 } else { k + 1 } }

/// what the water is where the line's end is: its level, its bed, how it runs
#[derive(Clone, Copy, Default)]
struct Here { level: f32, bed: f32, flow: Vector }

impl Game {
    fn rod_water(&self, p: Vector) -> Option<Here> {
        let w = self.water.at(&self.ph, p.x as f64 + self.ph.ox, p.z as f64 - self.ph.oy)?;
        Some(Here { level: w.level, bed: w.bed, flow: Vector::new(w.flow_x, 0.0, w.flow_z) })
    }
    fn rod_says(&mut self, what: f32, at: Vector, more: [f32; 3]) {
        let (x, z) = ((at.x as f64 + self.ph.ox) as f32, (at.z as f64 - self.ph.oy) as f32);
        push_ev(&mut self.ev, [EV_ROD, what, x, at.y, z, more[0], more[1], more[2]]);
    }
    fn rod_splash(&mut self, at: Vector, level: f32, speed: f32, kg: f32, wide: f32) {
        let (x, z) = (at.x as f64 + self.ph.ox, at.z as f64 - self.ph.oy);
        // (the line's end has a number of its own: by the player's, whoever cast a float had wet feet)
        self.touch.splash(x, level, z, 0.0, speed, kg, wide, 90);
    }

    /// whoever may hold it now: the player on their feet (not in the water, nor in the middle of something), or aboard what one fishes from
    fn rod_may(&self) -> bool {
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0) else { return false };
        if let Some(s) = self.sailor {
            return matches!(s.doing, Aboard::At | Aboard::Deck) && c.shown && self.rod_housed().is_none() && self.vehicles.get(s.slot).and_then(|v| v.as_ref()).and_then(|v| v.boat.as_ref()).is_some_and(|b| b.kind != table::JET);
        }
        // (sitting on an edge, its legs over it: errand.rs)
        if let Some(p) = &self.perch { return p.sits() && c.shown; }
        self.possessed < 0 && self.board.is_none() && c.state == State::Animated && !c.swim.on() && !c.crawl && !c.trav.whole() && c.gesture.is_none()
    }

    /// whoever is in her wheelhouse, at the wheel or walking about it: in which craft, and where in her
    fn rod_housed(&self) -> Option<(usize, Vector)> {
        let s = self.sailor.filter(|s| matches!(s.doing, Aboard::At | Aboard::Deck))?;
        let b = self.vehicles.get(s.slot)?.as_ref()?.boat.as_ref().filter(|b| b.kind == table::FISHING_BOAT)?;
        let at = if s.doing == Aboard::At { Vector::from(b.k.seats[s.seat].at) } else { s.feet };
        housed(at).then_some((s.slot, at))
    }
    /// The rod asked for in there: she is let run down, and they walk out to where there is room for it. Their own keys, or the rod's again, take them off that way
    fn rod_goes_aft(&mut self) {
        let Some((slot, at)) = self.rod_housed() else { return };
        self.craft_leave(false);
        if let Some(b) = self.vehicles[slot].as_mut().and_then(|v| v.boat.as_mut()) { b.lash = 0.0; }
        self.rod.walk = Some((aft_from(at), 0.0));
    }
    /// which way the keys send whoever walks her deck (lib.rs deck_want), before she is stepped
    pub(crate) fn rod_walks(&mut self) {
        let Some((k, t)) = self.rod.walk else { return };
        let on = self.sailor.filter(|s| s.doing == Aboard::Deck).and_then(|s| Some((s.feet, *self.ph.w.bodies[self.vehicles.get(s.slot)?.as_ref()?.body].rotation())));
        self.rod.walk = None;
        let Some((feet, q)) = on.filter(|_| self.deck_want.length() < 0.1 && t < 9.0) else { return };
        let to = flat(Vector::new(AFT[k][0], 0.0, AFT[k][1]) - feet);
        let near = to.length() < 0.12;
        if near && k + 1 == AFT.len() { self.rod.there = true; return; }
        self.rod.walk = Some((if near { aft_next(k) } else { k }, t + DT));
        self.deck_want = q * to.normalize_or_zero() * 1.4;
    }

    /// whether whoever paddles has their hands full: the paddle is laid down, and what is asked of it with it
    pub(crate) fn rod_idles(&self) -> bool { self.rod.out() && self.rod.moor.is_some() }

    /// the way to the deeper water from a place on it (nothing: it is as deep all round)
    fn rod_out_from(&self, p: Vector) -> Vector {
        let mut sum = Vector::ZERO;
        for k in 0..8 {
            let (s, c) = (k as f32 * std::f32::consts::FRAC_PI_4).sin_cos();
            let way = Vector::new(c, 0.0, s);
            // (dry ground there: as if it rose a metre out of it)
            sum += way * self.rod_water(p + way * 20.0).map_or(-1.0, |w| w.level - w.bed);
        }
        if sum.length() < 0.4 { Vector::ZERO } else { sum.normalize() }
    }

    /// With the rod out she lies to an anchor by her bow, carried out towards the deeper water, so she neither drifts in among the breakers nor lies along the waves until they fill her
    /// (left alone the small canoe drifted 30 m in a minute, and a wave from the side had her over in 79 s). One with an engine drops it when she lies still, and has it up as she goes
    fn rod_moors(&mut self) {
        let held = self.sailor.filter(|_| self.rod.out()).and_then(|s| {
            let v = self.vehicles.get(s.slot)?.as_ref()?;
            let b = v.boat.as_ref()?;
            let body = &self.ph.w.bodies[v.body];
            let lies = b.k.drive.is_none() || b.engine < 0.1 && (self.rod.moor.is_some() || body.linvel().length() < 0.8);
            lies.then(|| {
                let mut bow = body.position().transform_point(Vector::new(b.k.long * 0.46, 0.0, 0.0));
                bow.y = body.center_of_mass().y;
                (s.slot, v.body, bow, b.k.long)
            })
        });
        let Some((slot, body, bow, long)) = held else { self.rod.moor = None; return };
        // (made fast where she lay: her own lines hold her, boat.rs)
        if let Some(b) = self.vehicles[slot].as_mut().and_then(|v| v.boat.as_mut()).filter(|b| b.berth.is_some()) { b.bale(BALED); self.rod.moor = None; return; }
        let (at, out) = match self.rod.moor {
            Some((i, at, out)) if i == slot => (at, out),
            _ => { let out = self.rod_out_from(bow); self.rod.moor = Some((slot, bow + out * CARRIED, out)); (bow + out * CARRIED, out) }
        };
        // (between bites the water that slops in is thrown out again)
        if let Some(b) = self.vehicles[slot].as_mut().and_then(|v| v.boat.as_mut()) { b.bale(BALED); }
        let to = (at - bow).with_y(0.0);
        let (far, way) = (to.length(), to.normalize_or_zero());
        // (her bow kept to the waves with a turn of the paddle or the rope: from the side a steep one has her over)
        if out != Vector::ZERO {
            let b = &mut self.ph.w.bodies[body];
            let ex = *b.rotation() * Vector::X;
            let off = ex.cross(out).y.atan2(ex.dot(out));
            let turn = ((off * 0.5).clamp(-0.25, 0.25) - b.angvel().y).clamp(-0.5, 0.5);
            b.apply_torque_impulse(Vector::Y * (turn * 2.0 * DT * b.mass() * long * long / 12.0), true);
        }
        // (slack for the first metre, then hauled in no faster than half a metre a second, and never a jerk)
        if far < MOOR { return; }
        let b = &mut self.ph.w.bodies[body];
        let goes = b.velocity_at_point(bow).dot(way);
        let f = (((far - MOOR) * 0.3).min(0.5) - goes).clamp(0.0, 1.6) * b.mass();
        b.apply_impulse_at_point(way * (f * DT), bow, true);
    }

    /// a step of it, after everybody is where they are drawn. `held`, `pressed`: the buttons
    pub(crate) fn rod_step(&mut self, held: u32, pressed: u32) {
        let there = std::mem::take(&mut self.rod.there);
        // (asked for while they climb aboard: taken once they stand in her)
        let boards = self.sailor.is_some_and(|s| matches!(s.doing, Aboard::Walk | Aboard::In | Aboard::Along | Aboard::Sit));
        let key = pressed & B_ROD != 0;
        let soon = if boards { self.rod.soon |= key && !self.rod.out(); false } else { std::mem::take(&mut self.rod.soon) && self.sailor.is_some() };
        let asks = key && !boards || there || soon;
        if self.rod.doing == Doing::Away && self.rod.w <= 0.0 && !asks { return; }
        if asks && !there && self.rod.walk.take().is_some() { return; }
        if asks && !self.rod.out() && self.rod_housed().is_some() { self.rod_goes_aft(); return; }
        // (put somewhere else with it out, the line would have hung on to where they were: it is put away)
        let me = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).map_or(self.rod.seen, |c| c.root);
        let moved = self.rod.out() && (me - self.rod.seen).length() > 4.0;
        self.rod.seen = me;
        let may = self.rod_may() && !moved;
        if asks && may && self.rod.doing == Doing::Away && self.rod.clips[0] >= 0 {
            self.rod.bare();
            (self.rod.out, self.rod.cast_w, self.rod.power) = (HANGS, 0.0, 0.0);
            self.rod.go(Doing::Idle);
            self.rod_says(OUT, self.rod.at.translation, [0.0; 3]);
        } else if (asks || !may) && self.rod.out() {
            self.rod.put();
            if !may { self.rod.w = 0.0; }
            self.rod_says(AWAY, self.rod.at.translation, [0.0; 3]);
        }
        let was = self.rod.w;
        self.rod.w = (was + DT * if self.rod.out() { 3.0 } else { -4.0 }).clamp(0.0, 1.0);
        if self.rod.w <= 0.0 { return; }
        self.rod.t += DT;
        self.rod_holds(was <= 0.0);
        self.rod_moors();
        if !self.rod.out() { return; }
        self.rod_does(held & B_CAST != 0, pressed & B_CAST != 0);
    }

    /// the arms, the rod in them and its crank under the left hand. `new`: just taken out
    fn rod_holds(&mut self, new: bool) {
        let (Some(a), who) = (self.anim.as_ref(), self.player.max(0) as usize) else { return };
        let Some(Some(c)) = self.chars.get_mut(who) else { return };
        let r = &mut self.rod;
        // turned to where it is thrown, or to where the line goes: standing on their own feet all of them, the trunk alone where the feet have their place
        let to = if r.stands() { Some(flat(self.cam.view())) } else if r.out > 3.0 { Some(flat(r.end - c.root)) } else { None };
        let mut twist = 0.0;
        if let Some(d) = to.filter(|d| d.length() > 0.3) {
            let round = |a: f32| (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
            let on_feet = self.sailor.is_none() && c.state == State::Animated && c.asked.length() < 0.2;
            if on_feet { c.heading += round(d.x.atan2(d.z) - c.heading) * ((if r.stands() { 7.0 } else { 2.5 }) * DT).min(1.0); }
            twist = round(d.x.atan2(d.z) - c.yaw).clamp(-1.25, 1.25);
            // (right behind them it is let go)
            if !on_feet && round(d.x.atan2(d.z) - c.yaw).abs() > 2.3 { twist *= 0.4; }
        }
        r.twist += (twist - r.twist) * (DT * 5.0).min(1.0);
        // ---- the clips' upper body over theirs
        let s = r.w * r.w * (3.0 - 2.0 * r.w);
        let mut l = Local::default();
        let long = a.clips[r.clips[0] as usize].len as f32 / 30.0;
        r.idle_t = (r.idle_t + DT / long).fract();
        a.sample(r.clips[0] as usize, r.idle_t, &mut l);
        let casts = matches!(r.doing, Doing::Wind | Doing::Cast) || (r.doing == Doing::Fly && r.frame < FOLLOWED);
        r.cast_w = (r.cast_w + DT * if casts { 7.0 } else { -2.6 }).clamp(0.0, 1.0);
        if r.cast_w > 0.0 && r.clips[1] >= 0 {
            let mut k = Local::default();
            let n = a.clips[r.clips[1] as usize].len.max(1) as f32;
            a.sample(r.clips[1] as usize, (r.frame / n).min(0.999), &mut k);
            blend(&mut l, &k, smooth(r.cast_w));
        }
        let strain = (r.pull / BREAKS).min(1.0);
        over(a, c, &l, s, r.twist, -0.2 * strain);
        // ---- the rod lies in the right hand
        let about = Rotation::from_rotation_y(c.yaw);
        let hand = about * c.pose.rot[HAND_R];
        let grip = c.root + about * c.pose.pos[HAND_R] + hand * Vector::from(GRIP);
        let (sn, cs) = LEANS.sin_cos();
        let mut x = hand * Vector::new(0.0, -sn, cs);
        // (wound back it is held out behind, not into the ground)
        if x.y < 0.15 { x.y = 0.15 - 0.27 * (1.0 - (-(0.15 - x.y) / 0.27).exp()); x = x.normalize(); }
        // (its reel on the palm's side as the clips hold it, and under it as far as it points up and ahead)
        let reel = hand * Vector::X + Vector::new(0.0, -1.4 * smooth((x.y + 0.1) / 0.5) * (1.0 - smooth(r.cast_w)), 0.0);
        let turn = turned(x, -reel);
        r.at = Pose::from_parts(grip, if new { turn } else { nlerp(r.at.rotation, turn, (DT * 28.0).min(1.0)) });
        if new {
            r.straight = r.at.transform_point(Vector::from(ROD_TIP));
            (r.tip, r.whips, r.bend, r.bends, r.end, r.vel) = (r.straight, Vector::ZERO, [0.0; 2], [0.0; 2], r.straight - Vector::Y * HANGS, Vector::ZERO);
        }
        // ---- both hands closed on it: the right round the grip, the left round the crank's knob as it turns, and round the butt while it is cast
        takes(a, c, true, grip, r.at.rotation * -Vector::X, s);
        let (sn, cs) = r.crank.sin_cos();
        let knob = Vector::from(ROD_CRANK) + Vector::new(cs * KNOB[0] - sn * KNOB[1], sn * KNOB[0] + cs * KNOB[1], KNOB[2]);
        let k = smooth(r.cast_w);
        takes(a, c, false, r.at.transform_point(knob.lerp(Vector::new(BUTT, 0.0, 0.0), k)), r.at.rotation * (Vector::Z * (k - 1.0) - Vector::X * k).normalize(), s);
        self.grips.now = [s > 0.7; 2];
    }

    /// what is done with it
    fn rod_does(&mut self, held: bool, pressed: bool) {
        let t = self.rod.t;
        let mut line = Vector::ZERO;
        match self.rod.doing {
            Doing::Away => return,
            Doing::Idle => {
                if self.rod.out > HANGS { self.rod.reel(REELS, HANGS); }
                if pressed && self.rod.w >= 1.0 && self.rod.clips[1] >= 0 && self.rod.out <= HANGS + 0.6 { (self.rod.power, self.rod.frame) = (0.0, 0.0); self.rod.go(Doing::Wind); }
            }
            Doing::Wind => {
                self.rod.power = (t / WINDS).min(1.0);
                self.rod.frame = WOUND * smooth(0.25 + 0.75 * (t / 0.7).min(1.0)) * (t / 0.35).min(1.0);
                if !held { self.rod.go(Doing::Cast); }
            }
            Doing::Cast => {
                self.rod.frame += DT * 30.0 * if self.rod.frame < WOUND { 2.6 } else { 1.35 };
                if self.rod.frame >= LETS_GO {
                    let view = self.cam.view();
                    let way = flat(view).normalize_or(Vector::X);
                    // (as high as one looks, about 35 degrees: the farthest)
                    let rise = (0.6 + view.y * 0.5).clamp(0.3, 0.95);
                    let speed = THROW[0] + THROW[1] * self.rod.power;
                    let own = self.sailor.and_then(|s| self.vehicles[s.slot].as_ref()).map_or(Vector::ZERO, |v| self.ph.w.bodies[v.body].linvel());
                    self.rod.end = self.rod.tip;
                    self.rod.vel = (way * rise.cos() + Vector::Y * rise.sin()) * speed + flat(own);
                    (self.rod.wet, self.rod.lies) = (false, false);
                    self.rod.go(Doing::Fly);
                    self.rod_says(THROWN, self.rod.tip, [self.rod.power, speed, 0.0]);
                }
            }
            Doing::Fly => {
                self.rod.frame = (self.rod.frame + DT * 48.0).min(FOLLOWED);
                if self.rod.wet { self.rod.asked = 1.2; self.rod.go(Doing::Wait); }
                else if self.rod.lies || t > 9.0 { self.rod_says(DRY, self.rod.end, [0.0; 3]); self.rod.go(Doing::Idle); }
            }
            Doing::Wait | Doing::Nibble | Doing::Take => self.rod_waits(held, pressed),
            Doing::Play => { line = self.rod_plays(held); }
            Doing::Land | Doing::Show => { line = self.rod_lands(pressed); }
        }
        if self.rod.fish.is_none() {
            line = self.rod_end(self.rod.doing == Doing::Fly);
        }
        self.rod.bent(line);
        if let Some(f) = self.rod.fish.as_ref() { self.rod.end = f.at; }
    }

    /// the float on the water, and whoever comes for it
    fn rod_waits(&mut self, held: bool, pressed: bool) {
        let end = self.rod.end;
        let t = self.rod.t;
        if held { self.rod.reel(REELS, HANGS); }
        // (in again, or drawn out onto the sand)
        if self.rod.out < 2.2 || (self.rod.lies && self.rod.t > 0.5) || !self.rod.wet && self.rod.end.y > self.rod.tip.y - 1.0 {
            self.rod.bare();
            self.rod.go(Doing::Idle);
            return;
        }
        match self.rod.doing {
            Doing::Wait => {
                self.rod.under *= 1.0 - (DT * 8.0).min(1.0);
                // (it lies elsewhere now: whoever was coming is not)
                if self.rod.comes.is_some() && flat(end - self.rod.asked_at).length() > 18.0 { (self.rod.comes, self.rod.asked) = (None, 0.5); }
                if self.rod.comes.is_none() {
                    self.rod.asked -= DT;
                    if self.rod.asked <= 0.0 {
                        (self.rod.asked, self.rod.asked_at) = (5.0, end);
                        let deep = self.rod_water(end).map_or(0.0, |w| w.level - w.bed);
                        self.rod_says(ASKS, end, [deep, 0.0, 0.0]);
                    }
                } else {
                    self.rod.next -= DT;
                    if self.rod.next <= 0.0 { self.rod.go(Doing::Nibble); self.rod_says(NIBBLES, end, [0.0; 3]); }
                }
            }
            Doing::Nibble => {
                let s = (t * std::f32::consts::TAU * 1.7).sin().max(0.0);
                self.rod.under = 0.07 * s * s;
                if pressed { self.rod_loses(1.0); }
                else if t > 1.45 { self.rod.go(Doing::Take); self.rod_says(TAKES, end, [0.0; 3]); }
            }
            _ => {
                self.rod.under += (0.5 - self.rod.under) * (DT * 7.0).min(1.0);
                // (struck, or reeled as it took)
                if (pressed || held) && t > 0.06 {
                    if let Some([kind, long, kg]) = self.rod.comes.take() {
                        let away = flat(end - self.rod.tip).normalize_or(Vector::X);
                        self.rod.fish = Some(Fish { kind, long, kg, at: end - Vector::Y * self.rod.under, v: away * 0.5, fwd: away, up: Vector::Y, way: away, till: 0.8, surge: 1.0, left: 1.0, roll: 0.0,
                            beat: [0.0, 0.18, 0.0, 1.0], air: 0.0, splash: 0.0 });
                        (self.rod.pull, self.rod.strain, self.rod.slack, self.rod.under) = (0.0, 0.0, 0.0, 0.0);
                        self.rod.out = (end - self.rod.tip).length();
                        self.rod.go(Doing::Play);
                        self.rod_says(HOOKED, end, [kind, long, kg]);
                    }
                } else if t > 1.7 { self.rod_loses(2.0); }
            }
        }
    }
    fn rod_loses(&mut self, why: f32) {
        let at = self.rod.end;
        self.rod.bare();
        (self.rod.asked, self.rod.wet) = (3.5, true);
        self.rod.go(Doing::Wait);
        self.rod_says(LOST, at, [why, 0.0, 0.0]);
    }

    /// the fish on the hook, a step: what pulls at the tip (N)
    fn rod_plays(&mut self, held: bool) -> Vector {
        let Some(mut f) = self.rod.fish else { self.rod.go(Doing::Idle); return Vector::ZERO };
        let tip = self.rod.tip;
        let d = f.at - tip;
        let far = d.length().max(1e-3);
        let along = d / far;
        // ---- the line: it stretches, the drag gives, the reel takes
        let pull = (STRETCH * (far - self.rod.out)).max(0.0);
        self.rod.pull = pull;
        let gives = if held { DRAG_REELED } else { DRAG };
        if pull > gives { self.rod.out += (pull - gives) / BREAKS * 7.0 * DT; }
        // (nothing on the line, the handle goes round twice as fast: a fish that swims at them is kept up with by who winds)
        if held { let by = REELS * (1.0 - pull / (BREAKS * 1.05)).clamp(0.0, 1.0) * (1.0 + SLACKER * (1.0 - pull).clamp(0.0, 1.0)); self.rod.reel(by, 1.4); }
        self.rod.strain = if pull > BREAKS { self.rod.strain + DT * (0.8 + 7.0 * (pull / BREAKS - 1.0)) } else { (self.rod.strain - DT * 0.8).max(0.0) };
        if self.rod.strain >= 1.0 || far > SPOOL {
            self.rod.bare();
            self.rod.out = HANGS;
            (self.rod.end, self.rod.vel) = (tip - Vector::Y * 0.3, Vector::ZERO);
            self.rod.go(Doing::Idle);
            self.rod_says(BROKE, f.at, [f.kind, f.long, f.kg]);
            return Vector::ZERO;
        }
        // (slack for long, it shakes the hook out)
        self.rod.slack = if pull < (0.05 * f.kg.sqrt() + 0.02).min(0.6) { self.rod.slack + DT } else { (self.rod.slack - DT * 2.0).max(0.0) };
        if self.rod.slack > 2.6 + 2.0 * (1.0 - f.left) && f.left > 0.15 { self.rod_loses(3.0); return Vector::ZERO; }
        // ---- the water about it, and the fish in it
        let here = self.rod_water(f.at);
        let w = here.unwrap_or(Here { level: f.at.y, bed: f.at.y - 0.1, flow: Vector::ZERO });
        let deep = w.level - w.bed;
        let tough = 0.5 + 1.1 * f.kg.powf(0.6);
        f.left = (f.left - DT * (0.03 + 0.12 * (pull / BREAKS).min(1.0)) / tough + if pull < 1.5 { DT * 0.015 } else { 0.0 }).clamp(0.0, 1.0);
        f.till -= DT;
        if f.till <= 0.0 {
            // (away from who has it, across, now and then back at them)
            let (a, b, c) = (self.rod.next(), self.rod.next(), self.rod.next());
            let turn = (a - 0.5) * if b > 0.86 { 5.6 } else { 2.6 };
            f.way = Rotation::from_rotation_y(turn) * flat(along).normalize_or(Vector::X);
            f.till = 0.7 + 1.9 * c;
            f.surge = 0.45 + 0.75 * b;
        }
        let tired = smooth((0.3 - f.left) / 0.2);
        let to = if f.left > 0.35 { w.level - deep * 0.5 } else { w.level - 0.12 - 0.1 * f.long };
        let mut way = f.way;
        way.y = ((to - f.at.y) * 0.8).clamp(-0.6, 0.6);
        // (what it can pull: a mullet of a kilo 11 N, a jack of five 30, more than the drag holds)
        let most = (11.0 * f.kg.max(0.03).powf(0.62)).min(56.0);
        let force = most * f.surge * (0.22 + 0.78 * f.left) * (1.0 - 0.93 * tired);
        let mass = f.kg.max(0.12) * 1.7;
        let top = 1.3 + 3.2 * f.long;
        let v = f.v - w.flow;
        let drag = v * (most / (top * top)) * (v.length() + 0.25) * (1.0 + 1.5 * tired);
        f.v += (way * force - along * pull - drag) / mass * DT;
        f.v = f.v.clamp_length_max(9.0);
        let was = f.at;
        f.at += f.v * DT;
        // (it stays in the water: turned back from the shallows until it is tired)
        let next = self.rod_water(f.at).filter(|n| n.level - n.bed > (0.12 + 0.2 * f.long) * (1.0 - 0.7 * tired));
        match next {
            None => { f.at = Vector::new(was.x, f.at.y, was.z); f.v = flat(f.v) * -0.3; f.way = -f.way; f.till = f.till.max(0.6); f.at.y = f.at.y.clamp(w.bed + 0.05, w.level.max(w.bed + 0.05)); }
            Some(n) => {
                let (low, high) = (n.bed + 0.06 + 0.1 * f.long, n.level - 0.05);
                if f.at.y > high { f.at.y = high; f.v.y = f.v.y.min(0.0); }
                if f.at.y < low.min(high) { f.at.y = low.min(high); f.v.y = f.v.y.max(0.0); }
            }
        }
        // ---- its own motion: beating hard on the hook, slow and over on its side once it is done
        let going = flat(f.v).length() > 0.25 && pull < 0.6 * force.max(1.0);
        let face = if tired > 0.5 { -along } else if going { f.v.normalize_or(f.fwd) } else { way.normalize_or(f.fwd) };
        let face = Vector::new(face.x, face.y.clamp(-0.5, 0.6), face.z).normalize_or(f.fwd);
        let was = f.fwd;
        f.fwd = nlerp_way(f.fwd, face, DT * (5.0 - 2.5 * tired));
        f.up = nlerp_way(f.up, Vector::Y, DT * 6.0);
        f.roll += (-1.3 * tired - f.roll) * (DT * 2.5).min(1.0);
        let swing = was.cross(f.fwd).y / DT;
        let quick = (0.4 / f.long.max(0.08)).powf(0.35).clamp(0.6, 1.7);
        let surge = f.surge;
        beats(&mut f, (4.5 - 2.7 * tired) * quick * (0.55 + 0.45 * surge), 0.18 * (0.6 + 0.4 * surge) * (1.0 - tired) + 0.05 * tired, (-swing * 0.22).clamp(-0.6, 0.6) * (1.0 - tired), 1.0 - tired);
        // (thrashing at the surface)
        f.splash -= DT;
        if f.splash <= 0.0 && w.level - f.at.y < 0.35 * f.long + 0.08 && pull > 2.0 && f.left > 0.05 {
            f.splash = 0.35 + 0.9 * self.rod.next();
            self.rod_splash(f.at, w.level, 1.2 + 1.6 * f.surge * (1.0 - 0.6 * tired), 0.6 * f.kg.min(6.0), (0.35 * f.long).clamp(0.05, 0.4));
        }
        // (from a deck high over the water there is never so little out while it is in it: as near as it comes)
        let lifts = LIFTS.max(tip.y - w.level + 1.3);
        let lift = (self.rod.out < lifts || (here.is_none_or(|_| deep < 0.4) && self.rod.out < 9.0)) && f.left < 0.3;
        self.rod.fish = Some(f);
        if lift { self.rod.out = self.rod.out.min(far); self.rod.go(Doing::Land); self.rod_splash(f.at, w.level, 2.0, 0.6 * f.kg.min(6.0), (0.35 * f.long).clamp(0.05, 0.4)); }
        along * pull
    }

    /// out of the water on the line, and held up to look at
    fn rod_lands(&mut self, pressed: bool) -> Vector {
        let Some(mut f) = self.rod.fish else { self.rod.go(Doing::Idle); return Vector::ZERO };
        let tip = self.rod.tip;
        let hangs = 0.75 + 0.1 * f.long;
        if self.rod.out > hangs { self.rod.reel(REELS * 1.5, hangs); }
        let w = self.rod_water(f.at).filter(|w| f.at.y < w.level);
        // (in the water it all but floats)
        f.v -= Vector::Y * G * if w.is_some() { 0.12 } else { 1.0 } * DT;
        f.v *= 1.0 - DT * if w.is_some() { 4.0 } else { 0.9 };
        f.at += f.v * DT;
        let d = f.at - tip;
        let far = d.length().max(1e-3);
        let along = d / far;
        if far > self.rod.out {
            f.at = tip + along * self.rod.out;
            let v = f.v.dot(along);
            if v > 0.0 { f.v -= along * v; }
        }
        // (over the ground, not in it)
        if let Some(y) = self.rod_ground(f.at + Vector::Y * 1.2, 1.4) { if f.at.y < y + 0.05 { f.at.y = y + 0.05; f.v *= 0.9; } }
        self.rod.pull = (f.kg * G * if w.is_some() { 0.3 } else { 1.0 }).min(BREAKS);
        if w.is_none() { f.air += DT; }
        // ---- its mouth up on the line, its side to whoever looks; it shakes, and then less
        let calm = smooth((f.air - 2.2) / 2.0);
        f.fwd = nlerp_way(f.fwd, -along, DT * 6.0);
        let to_eye = (self.eye - f.at).normalize_or(Vector::Z);
        f.up = nlerp_way(f.up, to_eye.cross(f.fwd), DT * 4.0);
        let shakes = 1.0 - 0.9 * calm;
        f.roll += (0.5 * (9.0 * f.air).sin() * shakes - f.roll) * (DT * 12.0).min(1.0);
        let bend = 0.25 * (3.1 * f.air).sin() * shakes;
        beats(&mut f, 7.0 - 5.0 * calm, 0.225 * shakes + 0.02, bend, shakes);
        if self.rod.doing == Doing::Land && self.rod.t > 0.9 && self.rod.out <= hangs + 0.01 && w.is_none() {
            self.rod.go(Doing::Show);
            self.rod_says(LANDED, f.at, [f.kind, f.long, f.kg]);
        }
        self.rod.fish = Some(f);
        if self.rod.doing == Doing::Show && ((pressed && self.rod.t > 0.7) || self.rod.t > 9.0) {
            self.rod_says(KEPT, f.at, [f.kind, f.long, f.kg]);
            self.rod.bare();
            (self.rod.out, self.rod.end, self.rod.vel) = (HANGS, tip - Vector::Y * HANGS, Vector::ZERO);
            self.rod.go(Doing::Idle);
        }
        along * self.rod.pull
    }
    /// the ground, a wall or a jetty under `p` within `far` m: its height
    fn rod_ground(&self, p: Vector, far: f32) -> Option<f32> {
        let only = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).exclude_sensors();
        self.ph.w.cast_ray(&Ray::new(p, -Vector::Y), far, true, only).map(|(_, t)| p.y - t)
    }

    /// the float a step, with nothing on it. `free`: the spool open. The pull at the tip (N)
    fn rod_end(&mut self, free: bool) -> Vector {
        let (tip, was) = (self.rod.tip, self.rod.end);
        let here = self.rod_water(was);
        let afloat = here.filter(|w| was.y <= w.level + 0.03 && w.level - w.bed > 0.1);
        let (mut p, mut v) = (was, self.rod.vel);
        if let Some(w) = afloat {
            if !self.rod.wet {
                self.rod.wet = true;
                self.rod_splash(was, w.level, (-v.y).clamp(1.0, 6.0), 0.12, 0.05);
                v = flat(v) * 0.15;
            }
            v += (w.flow - flat(v)) * Vector::new(1.0, 0.0, 1.0) * (DT * 3.0).min(1.0);
            v.y += ((w.level - self.rod.under - was.y) * 220.0 - v.y * 18.0) * DT;
            p += v * DT;
            self.rod.lies = false;
        } else {
            self.rod.wet = false;
            v.y -= G * DT;
            v -= v * (v.length() * 0.011 + if free { 0.0 } else { 1.1 }) * DT;
            p += v * DT;
        }
        let d = p - tip;
        let far = d.length().max(1e-4);
        let along = d / far;
        let mut pull = 0.12;
        if free && far < SPOOL { self.rod.out = far.max(HANGS); } else if far > self.rod.out {
            p = tip + along * self.rod.out;
            let o = v.dot(along);
            if o > 0.0 { v -= along * o; }
            pull = if self.rod.wet || self.rod.lies { 1.6 } else { 0.3 };
        }
        // (what it meets on the way: sand, a rock, a wall)
        if afloat.is_none() && (free || self.rod.lies || here.is_none()) {
            let step = p - was;
            let only = QueryFilter::default().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP)).exclude_sensors();
            let hit = if free && step.length() > 1e-4 { self.ph.w.cast_ray(&Ray::new(was, step), 1.0, true, only).map(|(_, t)| was.y + step.y * t) } else { None };
            if let Some(y) = hit { if self.rod.t > 0.15 { p = Vector::new(was.x, y + 0.02, was.z); v = Vector::ZERO; self.rod.lies = true; } }
            else if let Some(y) = self.rod_ground(Vector::new(p.x, p.y + 0.5, p.z), 0.6) { if p.y < y + 0.02 { p.y = y + 0.02; v = Vector::ZERO; self.rod.lies = true; } else { self.rod.lies = false; } }
            else { self.rod.lies = false; }
        }
        (self.rod.end, self.rod.vel, self.rod.pull) = (p, v, pull);
        along * pull
    }

    /// its record in the snapshot (layout.rs ROD_OFF)
    pub(crate) fn rod_write(&mut self) {
        let r = &self.rod;
        let o = &mut self.out[ROD_OFF..ROD_OFF + ROD_REC];
        o[0] = if r.shown() { r.doing as u32 as f32 } else { 0.0 };
        if o[0] == 0.0 { return; }
        let (p, q) = (r.at.translation, r.at.rotation);
        o[1..11].copy_from_slice(&[p.x, p.y, p.z, q.x, q.y, q.z, q.w, r.bend[0], r.bend[1], r.crank]);
        o[11..14].copy_from_slice(&[r.end.x, r.end.y, r.end.z]);
        o[14] = (r.out - (r.end - r.tip).length()).max(0.0);
        (o[15], o[16], o[17]) = (r.power, r.pull / BREAKS, r.out);
        o[18] = -1.0;
        if let Some(f) = &r.fish {
            let q = turned(f.fwd, f.up) * Rotation::from_rotation_x(f.roll);
            o[18..32].copy_from_slice(&[f.kind, f.long, f.at.x, f.at.y, f.at.z, q.x, q.y, q.z, q.w, f.beat[0], f.beat[1], f.beat[2], f.beat[3], f.left]);
        }
    }
}

/// a way turned towards another by so much of what is between them
fn nlerp_way(a: Vector, b: Vector, k: f32) -> Vector {
    let b = b.normalize_or(a);
    // (face about: by the side)
    let b = if a.dot(b) < -0.98 { (b + a.cross(Vector::Y).normalize_or(Vector::X) * 0.3).normalize() } else { b };
    (a + (b - a) * k.min(1.0)).normalize_or(a)
}
fn beats(f: &mut Fish, hz: f32, wide: f32, bend: f32, hard: f32) {
    f.beat[0] = (f.beat[0] + hz * DT).fract();
    for (b, to) in f.beat[1..].iter_mut().zip([wide, bend, hard]) { *b += (to - *b) * (DT * 7.0).min(1.0); }
}

/// A pose's trunk, head and arms over a person's as they are drawn now, by `s`; the legs, and where the hips are, stay. The clip's trunk stands in the world
/// as it does in the clip, whatever is under them; `twist`, `lean`: turned to its left and bent forward by so much more (rad)
fn over(a: &Anim, c: &mut Character, l: &Local, s: f32, twist: f32, lean: f32) {
    let h = &a.heads[c.skel.min(a.heads.len() - 1)];
    let p = &mut c.pose;
    let own: [Rotation; NB] = std::array::from_fn(|b| if PARENT[b] < 0 { p.rot[b] } else { p.rot[PARENT[b] as usize].inverse() * p.rot[b] });
    p.rot[SPINE] = nlerp(p.rot[SPINE], Rotation::from_rotation_y(twist) * Rotation::from_rotation_x(lean) * l.rot[HIPS] * l.rot[SPINE], s);
    for b in [CHEST, NECK, HEAD, UARM_L, FARM_L, HAND_L, UARM_R, FARM_R, HAND_R, PROP] {
        let o = PARENT[b] as usize;
        p.rot[b] = (p.rot[o] * nlerp(own[b], l.rot[b], s)).normalize();
        p.pos[b] = p.pos[o] + p.rot[o] * (h[b] - h[o]);
    }
}

/// a hand closed round a bar (grip.rs), by `s` of the way there from where the pose has it
fn takes(a: &Anim, c: &mut Character, right: bool, bar: Vector, way: Vector, s: f32) {
    let arm = if right { [UARM_R, FARM_R, HAND_R] } else { [UARM_L, FARM_L, HAND_L] };
    let was = arm.map(|b| c.pose.rot[b]);
    crate::grip::close(c, right, bar, way);
    if s >= 0.999 { return; }
    let h = &a.heads[c.skel.min(a.heads.len() - 1)];
    for (b, w) in arm.into_iter().zip(was) {
        let o = PARENT[b] as usize;
        c.pose.rot[b] = nlerp(w, c.pose.rot[b], s);
        c.pose.pos[b] = c.pose.pos[o] + c.pose.rot[o] * (h[b] - h[o]);
    }
    if right { (c.pose.rot[PROP], c.pose.pos[PROP]) = (c.pose.rot[HAND_R], c.pose.pos[HAND_R]); }
}

#[wasm_bindgen]
impl Game {
    /// the anglers' clips by their numbers (-1: none): standing with it, the cast
    pub fn set_rod_clips(&mut self, at: &[i32]) {
        for (k, v) in at.iter().take(CLIPS).enumerate() { self.rod.clips[k] = *v; }
    }
    /// the page's answer to ASKS: which kind comes (its number there), how long (m), how heavy (kg), in how many seconds; `kind` under 0: nothing swims there
    pub fn rod_fish(&mut self, kind: f32, long: f32, kg: f32, wait: f32) {
        if self.rod.doing != Doing::Wait || self.rod.comes.is_some() || kind < 0.0 { return; }
        (self.rod.comes, self.rod.next) = (Some([kind, long, kg]), wait.max(0.5));
    }
    /// (checks) what it does, how much line is out, the pull (N), what the fish has left (-1: none on it)
    pub fn rod_state(&self) -> Vec<f32> {
        let r = &self.rod;
        vec![r.doing as u32 as f32, r.out, r.pull, r.fish.map_or(-1.0, |f| f.left), r.end.x, r.end.y, r.end.z, r.tip.x, r.tip.y, r.tip.z, r.wet as u32 as f32, r.next]
    }
}

/// (for the examples) where the rod is, and how it is bent
#[cfg(not(target_arch = "wasm32"))]
impl Game {
    pub fn rod_pose(&self) -> [f32; 9] { let (p, q, b) = (self.rod.at.translation, self.rod.at.rotation, self.rod.bend); [p.x, p.y, p.z, q.x, q.y, q.z, q.w, b[0], b[1]] }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// from wherever one can stand in her wheelhouse or beside it, the way aft is open (walked as the deck is: a step that has no room slides along what is in its way)
    #[test]
    fn the_rod_comes_out_of_her_wheelhouse_from_anywhere() {
        let k = table::kind(table::FISHING_BOAT).unwrap();
        let (mut n, mut stuck) = (0, vec![]);
        for i in 0..95 { for j in -40..=40 {
            let from = Vector::new(-0.5 + i as f32 * 0.03, 0.0, j as f32 * 0.04);
            if !crate::craft_ride::deck_room(k, from) || !housed(from) { continue; }
            n += 1;
            let (mut p, mut a, mut side) = (from, aft_from(from), 1.0);
            for _ in 0..(6.0 / DT) as usize {
                let to = flat(Vector::new(AFT[a][0], 0.0, AFT[a][1]) - p);
                if to.length() < 0.12 { if a + 1 == AFT.len() { a = 99; break; } a = aft_next(a); continue; }
                (p, side) = crate::craft_ride::deck_step(k, p, to.normalize() * 1.4, side);
            }
            if a != 99 { stuck.push((from.x, from.z)); }
        } }
        assert!(n > 60, "{n} places");
        assert!(stuck.is_empty(), "stuck from {} of {n}: {:?}", stuck.len(), &stuck[..stuck.len().min(12)]);
        // (and where they end up the rod may be out)
        assert!(!housed(Vector::new(AFT[5][0], 0.0, AFT[5][1])) && crate::craft_ride::deck_room(k, Vector::new(AFT[5][0], 0.0, AFT[5][1])));
    }
}
