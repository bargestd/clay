//! What the player does with their hands on foot (Kobina, 25 Dec 2026): a phone, looked at, held, pressed or at the ear; fists, feet, blocking and dodging; a
//! length of wood or a baton; a handgun and a rifle. And what it does to people.
//!
//! - **The base** is a clip (tools/npc/hands_bake.mjs): the fighter's stance and the bat's by the whole body (character/ready.rs), a strike, a dodge and a
//!   blow taken as gestures of the whole body, the phone's and the guns' from the waist up over whatever the legs do.
//! - **What is held lies in the hand**: a bat, a baton and a phone go where the drawn right hand (or left) has them; a gun goes to the eye or the shoulder
//!   along the way the camera looks, and both hands go to it (grip.rs), so it points where it is aimed whatever the clip.
//! - **A strike lands** at the frame its clip does (`marks`), on whoever stands in front within its reach; a shot is a ray from the eye of the camera, then
//!   one from the muzzle to what that met. Children are never hit: they run.
//! - **Who is struck** staggers, guards, strikes back or runs away; enough and they fall (the ragdoll), and are up again after. A bullet can kill, as a car
//!   can (injury.rs). The player falls and gets up.
//!
//! Cost: nothing in the hands and nobody fighting, two compares a step. Else one or two poses sampled, twelve bones, two arms' IK, a ray while aiming; people
//! are looked for only when a blow lands or a shot is fired. Nothing allocated.
use crate::anim::*;
use crate::character::ready::round;
use crate::character::{Character, State};
use crate::gesture::Gesture;
use crate::grip::{close, fist, lay};
use crate::layout::*;
use crate::statics;
use crate::world::{groups, DT, G_ALL, G_CHAR, G_PEDS, G_RAGDOLL, G_STATIC, G_TRAFFIC, G_VEHICLE};
use crate::{hash32, push_ev, Game};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// what happens: what (below), where (three.js), three numbers of its own
pub const EV_HANDS: f32 = 23.0;
/// taken out, put away (which)
pub const OUT: f32 = 1.0;
/// fired: the muzzle, then where it went (three.js, off the muzzle)
pub const SHOT: f32 = 2.0;
/// a bullet, a fist or a bat into something: 0 a bullet into the world (it leaves a mark), 1 a vehicle, 2 a person, 3 something loose, 4 the world struck by hand,
/// or something of it that may be knocked away (no mark); the way out of it (two angles)
pub const INTO: f32 = 3.0;
/// a blow on a person: how hard (0 .. 1), 1 where it was blocked, with what (the item)
pub const BLOW: f32 = 4.0;
/// a strike through the air (how fast, with what)
pub const SWING: f32 = 5.0;
pub const EMPTY: f32 = 6.0;
pub const LOADS: f32 = 7.0;
/// the phone's glass pressed
pub const TAP: f32 = 8.0;

/// the buttons of the hands (IN_HANDS, IN_HANDS_PRESSED)
pub const H_HIT: u32 = 1;
pub const H_GUARD: u32 = 2;
pub const H_KICK: u32 = 4;
pub const H_NEXT: u32 = 8;
pub const H_BACK: u32 = 16;
pub const H_PHONE: u32 = 32;
pub const H_SIDE: u32 = 64;

pub const NONE: u8 = 0;
pub const PHONE: u8 = 1;
pub const WOOD: u8 = 2;
pub const BATON: u8 = 3;
pub const PISTOL: u8 = 4;
pub const RIFLE: u8 = 5;
const ITEMS: u8 = 6;

// the clips by place (src/workers/game.worker.ts HAND_CLIPS)
const FISTS: usize = 0;
const COVER: usize = 1;
const CLUB: usize = 2;
const CLUB_COVER: usize = 3;
const JAB: usize = 4;
const ELBOW: usize = 9;
const KICK: usize = 10;
const SWINGS: usize = 13;
const WHIP: usize = 16;
const BLOCK: usize = 17;
const DUCK: usize = 18;
const DODGE_R: usize = 19;
const DODGE_L: usize = 20;
const DODGE_BACK: usize = 21;
const HURT: usize = 22;
const AIM: usize = 25;
const CALL: usize = 27;
const TEXT_BOTH: usize = 28;
const TEXT: usize = 29;
const BATON_SWINGS: usize = 30;
pub const CLIPS: usize = 33;

/// a strike: how much it hurts (1: down), how far it reaches past the arm's or leg's own place (m), where it lands (0 the head, 1 the body, 2 the legs), how
/// fast its clip is played
struct Strike { hurts: f32, far: f32, lands: u8, rate: f32 }
const STRIKES: [Strike; 16] = [
    Strike { hurts: 0.13, far: 0.95, lands: 0, rate: 1.25 }, // jab
    Strike { hurts: 0.22, far: 1.0, lands: 0, rate: 1.25 },  // cross
    Strike { hurts: 0.24, far: 0.95, lands: 0, rate: 1.2 },  // hook, left
    Strike { hurts: 0.26, far: 0.95, lands: 0, rate: 1.2 },  // hook, right
    Strike { hurts: 0.34, far: 0.8, lands: 0, rate: 1.15 },  // uppercut
    Strike { hurts: 0.3, far: 0.6, lands: 0, rate: 1.2 },    // elbow
    Strike { hurts: 0.32, far: 1.3, lands: 1, rate: 1.15 },  // front kick
    Strike { hurts: 0.2, far: 1.2, lands: 2, rate: 1.2 },    // low kick
    Strike { hurts: 0.42, far: 1.3, lands: 0, rate: 1.15 },  // high kick
    Strike { hurts: 0.62, far: 1.25, lands: 0, rate: 1.1 },  // the bat down
    Strike { hurts: 0.5, far: 1.25, lands: 1, rate: 1.1 },   // across
    Strike { hurts: 0.45, far: 1.2, lands: 1, rate: 1.1 },   // back again
    Strike { hurts: 0.4, far: 0.85, lands: 0, rate: 1.2 },   // the pistol's butt
    Strike { hurts: 0.36, far: 1.2, lands: 1, rate: 1.05 },  // the baton up from below
    Strike { hurts: 0.4, far: 1.1, lands: 1, rate: 1.05 },   // back down
    Strike { hurts: 0.5, far: 1.25, lands: 0, rate: 1.05 },  // over and down
];
/// the strike clip `k` is
fn blow(k: usize) -> &'static Strike { &STRIKES[if k >= BATON_SWINGS { k - BATON_SWINGS + WHIP + 1 - JAB } else { k - JAB }] }

/// a gun: rounds, seconds between two shots, whether it goes on while held, how long it takes to load (s), how much a shot hurts, how far it throws up (rad),
/// the muzzle from the grip (m: ahead, up)
struct Gun { rounds: u8, every: f32, runs: bool, load: f32, hurts: f32, kick: f32, muzzle: [f32; 2] }
const GUNS: [Gun; 2] = [
    Gun { rounds: 15, every: 0.16, runs: false, load: 1.7, hurts: 0.62, kick: 0.075, muzzle: [0.16, 0.055] },
    Gun { rounds: 30, every: 0.1, runs: true, load: 2.4, hurts: 0.8, kick: 0.03, muzzle: [0.63, 0.086] },
];
/// how far a bullet is followed (m)
const RANGE: f32 = 220.0;
/// how long the hands stay up after the last blow or shot (s)
const STAYS: f32 = 3.0;
/// how fast what is in the hands goes away and comes out (a second)
const DRAWS: f32 = 3.6;
/// a street skeleton that is a child's or a teenager's (people.json skeletons): never struck, never shot
fn young(skel: usize) -> bool { matches!(skel, 3 | 4 | 8 | 9) }

#[derive(Clone, Copy, PartialEq, Eq, Default)]
enum Mood { #[default] Calm, Fights, Runs }

/// one of the game's people, as far as fighting goes (by slot; the player's too)
#[derive(Clone, Copy, Default)]
struct Fighter {
    /// the strike under way: which clip, and when it lands (s into its gesture)
    blow: Option<(usize, f32)>,
    hurt: f32,
    mood: Mood,
    /// until they do the next thing, and how long they have been in the mood (s)
    next: f32,
    t: f32,
    /// covering up for so much longer (s)
    covers: f32,
}

#[derive(Default)]
pub struct Hands {
    clips: Vec<i32>,
    lands: Vec<f32>,
    on: bool,
    /// what is in them, what is to be, and how far it is out (0 put away .. 1)
    pub item: u8,
    want: u8,
    pub w: f32,
    /// the seconds the hands stay up yet; aiming, eased; how far the sights are thrown up; until the next shot; loading (s into it, below 0: not)
    hot: f32,
    pub aim: f32,
    kick: f32,
    wide: f32,
    wait: f32,
    asked: f32,
    load: f32,
    rounds: [u8; 2],
    /// the phone: 0 looked at, 1 only held, 2 at the ear; in the right hand, the left, both; a press of the glass (s into it, below 0: none)
    mode: u8,
    side: u8,
    press: f32,
    /// the phone's or the gun's pose as it is eased, how much of it the trunk, the head and either arm take
    l: Local,
    share: [f32; 4],
    t: f32,
    /// how far a club is up (0 hangs from the hand, 1 as the clip has it, both hands on the wood)
    ups: f32,
    /// the phone looked at, at the ear, in both hands (eased, 0 .. 1); which hand has it, and where it was from the player as it went from one to the other
    seen: [f32; 3],
    right: bool,
    gave: (f32, Vector, Rotation),
    /// which strike of a row is next, how long since the last (s), one asked for while another is under way
    row: u8,
    since: f32,
    next: Option<bool>,
    f: [Fighter; CHR_CAP],
    /// what it is aimed at (physics), and where what is held is drawn (its place, its turn: x along it, y up), the magazine in the left hand
    pub at: Vector,
    pub place: Vector,
    pub turn: Rotation,
    pub mag: Option<(Vector, Rotation)>,
    /// where the left hand should be closed, when it holds something too (physics)
    on_left: Option<Vector>,
    /// how far the fingers that have a phone close (0 .. 1)
    shut: f32,
}

fn flat(v: Vector) -> Vector { Vector::new(v.x, 0.0, v.z) }
fn ease(x: f32) -> f32 { let x = x.clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) }
/// a turn with its x along `x` and its y as near `y` as that lets it be
fn turned(x: Vector, y: Vector) -> Rotation {
    let x = x.normalize_or(Vector::X);
    let y = (y - x * x.dot(y)).normalize_or(Vector::Y);
    Rotation::from_mat3(&Mat3::from_cols(x, y, x.cross(y))).normalize()
}
fn mx(right: bool, v: Vector) -> Vector { if right { v } else { Vector::new(-v.x, v.y, v.z) } }
/// the right hand at rest: down its fingers, out of its palm, and the phone's middle from its joint (tools/npc/pack_models.py phone_in_palm); from the little
/// finger's side of a closed fist to the thumb's (grip.rs ACROSS)
const FINGERS: Vector = Vector::new(-0.0656, -0.9902, 0.123);
const PALM: Vector = Vector::new(0.9881, -0.0816, -0.1303);
const THUMB: Vector = Vector::new(0.72989, -0.14998, 0.66690);
const DOWN: Vector = Vector::new(-0.11072, -0.98869, -0.10117);
/// out of the main character's own palm (grip.rs PALM, the right hand): his model came with his hands turned some 48 degrees from the street people's
const OUT_OF: Vector = Vector::new(0.67453, 0.0, -0.73824);
/// How the main character has a phone, measured on his own mesh (src/npc/heroGrip.ts): its middle from his wrist's joint along his knuckles to the little
/// finger, down his fingers and out of his palm (m); how far its long way lies down his fingers, its top out from the palm, its far edge up into them (rad);
/// how far his fingers close. In one hand: across his fingers, his thumb on the glass; at the ear: along them, all of them behind it; in both: half each
const IN_ONE: [f32; 7] = [-0.0295, 0.0817, 0.0182, 0.436, 0.0, 0.349, 0.25];
const AT_EAR: [f32; 7] = [-0.0195, 0.1037, 0.0442, 1.187, 0.384, 0.087, 0.0];
const IN_BOTH: [f32; 7] = [-0.0415, 0.1037, 0.0302, 0.698, 0.087, 0.419, 0.0];
/// the tip of his first finger from his wrist's joint, the same three ways, and how far it is bent off the line of his hand (rad)
const TIP: ([f32; 3], f32) = ([-0.0395, 0.152, 0.05], 1.15);

/// where a phone held so (IN_ONE ..) is from the wrist's joint, and how it is turned (x across it, y up it, z out of its glass)
fn had(right: bool, g: &[f32; 7]) -> (Vector, Rotation) {
    let (a, d, o) = (mx(right, -THUMB), mx(right, DOWN), mx(right, OUT_OF));
    let ((s, c), (ls, lc), (rs, rc)) = (g[3].sin_cos(), g[4].sin_cos(), g[5].sin_cos());
    let up = d * s - a * c;
    let (y, z) = (up * lc + o * ls, (o * lc - up * ls) * rc - (a * s + d * c) * rs);
    (a * g[0] + d * g[1] + o * g[2], turned(y.cross(z), y))
}
/// his hand put round a phone that is at `at`, turned `turn` (physics); `by`: which way his elbow goes, by how much
fn has(c: &mut Character, right: bool, g: &[f32; 7], at: Vector, turn: Rotation, by: (Vector, f32)) {
    let (from, f) = had(right, g);
    let q = turn * f.inverse();
    let down = q * mx(right, DOWN);
    if by.1 > 0.0 {
        c.reach(right, at - q * from, 1.0);
        elbow(c, right, by.0, by.1);
    }
    lay(c, right, at - q * from, down, q * mx(right, OUT_OF));
}
/// his first finger's tip put on `tip`, coming along `along`, his hand on the way of his forearm as near as that lets it
fn taps(c: &mut Character, right: bool, tip: Vector, along: Vector) {
    let (farm, hand) = if right { (FARM_R, HAND_R) } else { (FARM_L, HAND_L) };
    let ([u, s, t], bent) = TIP;
    for _ in 0..3 {
        let arm = joint(c, hand) - joint(c, farm);
        let flat = (arm - along * arm.dot(along)).normalize_or(Vector::X);
        let (d, o) = (along * bent.cos() + flat * bent.sin(), along * bent.sin() - flat * bent.cos());
        // (the third way of his hand's three: a right hand's is the left's in the mirror)
        let a = if right { o.cross(d) } else { d.cross(o) };
        lay(c, right, tip - a * u - d * s - o * t, d, o);
    }
}
/// The elbow swung about the line from the shoulder to the wrist towards `to` (physics), by `s` of the way there
fn elbow(c: &mut Character, right: bool, to: Vector, s: f32) {
    let (u, f, h) = if right { (UARM_R, FARM_R, HAND_R) } else { (UARM_L, FARM_L, HAND_L) };
    let (at, was) = (c.pose.pos[u], c.pose.pos[f]);
    let line = (c.pose.pos[h] - at).normalize_or(-Vector::Y);
    let off = |v: Vector| v - line * v.dot(line);
    let (now, want) = (off(was - at), off(Rotation::from_rotation_y(-c.yaw) * to));
    if s <= 0.0 || now.length_squared() < 1e-6 || want.length_squared() < 1e-6 { return; }
    let q = Rotation::from_axis_angle(line, line.dot(now.cross(want)).atan2(now.dot(want)) * s);
    c.pose.rot[u] = (q * c.pose.rot[u]).normalize();
    c.pose.rot[f] = (q * c.pose.rot[f]).normalize();
    c.pose.pos[f] = at + q * (was - at);
}

/// a pose seen in the mirror
fn mirrored(l: &Local) -> Local {
    let m = |q: Rotation| Rotation::from_xyzw(q.x, -q.y, -q.z, q.w);
    let mut o = *l;
    for b in 0..NB {
        let from = match b { 5..=7 => b + 3, 8..=10 => b - 3, 11..=13 => b + 3, 14..=16 => b - 3, _ => b };
        o.rot[b] = m(l.rot[from]);
    }
    o.hips.x = -o.hips.x;
    o
}

/// A pose's trunk, head and arms over a person's as they are drawn now, by `s` each; the legs and the hips' place stay. The clip's trunk stands in the world
/// as it does in the clip, turned to its left by `twist` and bent forward by `lean` more (rad)
fn over(a: &Anim, c: &mut Character, l: &Local, s: [f32; 4], twist: f32, lean: f32) {
    let h = &a.heads[c.skel.min(a.heads.len() - 1)];
    let p = &mut c.pose;
    let own: [Rotation; NB] = std::array::from_fn(|b| if PARENT[b] < 0 { p.rot[b] } else { p.rot[PARENT[b] as usize].inverse() * p.rot[b] });
    p.rot[SPINE] = nlerp(p.rot[SPINE], Rotation::from_rotation_y(twist) * Rotation::from_rotation_x(lean) * l.rot[HIPS] * l.rot[SPINE], s[0]);
    for (b, k) in [(CHEST, 0), (NECK, 1), (HEAD, 1), (UARM_L, 2), (FARM_L, 2), (HAND_L, 2), (UARM_R, 3), (FARM_R, 3), (HAND_R, 3), (PROP, 3)] {
        let o = PARENT[b] as usize;
        p.rot[b] = (p.rot[o] * nlerp(own[b], l.rot[b], s[k])).normalize();
        p.pos[b] = p.pos[o] + p.rot[o] * (h[b] - h[o]);
    }
}

/// what `f` does to an arm, by `s` of the way there from where the pose has it
fn partly(a: &Anim, c: &mut Character, right: bool, s: f32, f: impl FnOnce(&mut Character)) {
    if s <= 0.0 { return; }
    let arm = if right { [UARM_R, FARM_R, HAND_R] } else { [UARM_L, FARM_L, HAND_L] };
    let was = arm.map(|b| c.pose.rot[b]);
    f(c);
    if s < 0.999 {
        let h = &a.heads[c.skel.min(a.heads.len() - 1)];
        for (b, w) in arm.into_iter().zip(was) {
            let o = PARENT[b] as usize;
            c.pose.rot[b] = w.slerp(c.pose.rot[b], s).normalize();
            c.pose.pos[b] = c.pose.pos[o] + c.pose.rot[o] * (h[b] - h[o]);
        }
    }
    if right { (c.pose.rot[PROP], c.pose.pos[PROP]) = (c.pose.rot[HAND_R], c.pose.pos[HAND_R]); }
}

/// The open hand's finger put on `tip` (physics), coming along `along` with its palm towards `onto`, but no wrist bent further than it goes (REACHES): the
/// hand falls in with its forearm instead, and the finger stays on the point
const REACHES: f32 = 1.1;
fn point(c: &mut Character, right: bool, tip: Vector, along: Vector, onto: Vector) {
    let (farm, hand) = if right { (FARM_R, HAND_R) } else { (FARM_L, HAND_L) };
    let mut d = along;
    for _ in 0..5 {
        lay(c, right, tip - d * 0.178, d, onto);
        let arm = (joint(c, hand) - joint(c, farm)).normalize_or(d);
        let bent = arm.dot(along).clamp(-1.0, 1.0).acos();
        if bent <= REACHES { d = along; continue; }
        d = (Rotation::from_axis_angle(arm.cross(along).normalize_or(Vector::Y), REACHES) * arm).normalize_or(along);
    }
}

/// The left hand closed on what is through `bar`; where the arm cannot get its hand square to it without breaking its wrist, the hand gives
fn grab(c: &mut Character, bar: Vector, way: Vector) {
    let mut to = way;
    for _ in 0..6 {
        close(c, false, bar, to);
        let (farm, hand) = (c.pose.rot[FARM_L], c.pose.rot[HAND_L]);
        let arm = (c.pose.pos[HAND_L] - c.pose.pos[FARM_L]).normalize_or(-Vector::Y);
        let lies = hand * farm.inverse() * arm;
        let bent = lies.dot(arm).clamp(-1.0, 1.0).acos();
        if bent <= REACHES { break; }
        // (the bar taken a little across the fist, the way the wrist would straighten, and the arm brought after it)
        let eased = Rotation::from_axis_angle(lies.cross(arm).normalize_or(Vector::Y), bent - REACHES * 0.9) * hand;
        to = Rotation::from_rotation_y(c.yaw) * (eased * mx(false, -THUMB));
    }
}

/// a joint as it is drawn (physics)
fn joint(c: &Character, b: usize) -> Vector { c.root + Rotation::from_rotation_y(c.yaw) * c.pose.pos[b] }
fn hand_turn(c: &Character, right: bool) -> Rotation { Rotation::from_rotation_y(c.yaw) * c.pose.rot[if right { HAND_R } else { HAND_L }] }

impl Hands {
    fn gun(&self) -> Option<usize> { (self.item >= PISTOL).then(|| (self.item - PISTOL) as usize) }
    fn clip(&self, k: usize) -> Option<usize> { self.clips.get(k).filter(|c| **c >= 0).map(|c| *c as usize) }
    /// Space with the guard up is a dodge, not a jump
    pub fn guards(&self, held: u32) -> bool { self.on && held & H_GUARD != 0 && self.item != PHONE }
    /// they walk, not jog, unless they are asked to run: the phone looked at or at the ear, aiming, covering up
    pub fn strolls(&self, held: u32, sprints: bool) -> bool {
        self.on && match self.item { PHONE => self.mode != 1 && self.w > 0.0 && !sprints, _ => held & H_GUARD != 0 || self.aim > 0.0 }
    }
    /// the eye close in over the shoulder
    pub fn close_eye(&self) -> f32 { ease(self.aim) }
    /// anything to do at all
    fn idle(&self) -> bool { self.item == NONE && self.want == NONE && self.hot <= 0.0 && self.f.iter().all(|f| f.mood == Mood::Calm && f.blow.is_none() && f.hurt <= 0.0) }
}

impl Game {
    pub(crate) fn hands_say(&mut self, what: f32, at: Vector, n: [f32; 3]) {
        let (x, z) = ((at.x as f64 + self.ph.ox) as f32, (at.z as f64 - self.ph.oy) as f32);
        push_ev(&mut self.ev, [EV_HANDS, what, x, at.y, z, n[0], n[1], n[2]]);
    }

    fn hands_may(&self) -> bool {
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0) else { return false };
        self.possessed < 0 && self.board.is_none() && self.sailor.is_none() && self.rod.w <= 0.0 && c.state == State::Animated && !c.swim.on() && !c.crawl && !c.trav.whole()
    }

    /// a step of it, after everybody is where they are drawn. `held`, `pressed`: the hands' buttons; `go`: the way the player is asked to go (physics; 0: stands)
    pub(crate) fn hands_step(&mut self, held: u32, pressed: u32, jumps: bool, go: Vector) {
        if !self.hands.on || (pressed | held == 0 && self.hands.idle()) { return; }
        let me = self.player.max(0) as usize;
        for k in 0..CHR_CAP { if self.chars[k].is_none() { self.hands.f[k] = Fighter::default(); } }
        self.hands_people();
        let may = self.hands_may();
        self.hands_item(if may { pressed } else { 0 }, may);
        if !may {
            let h = &mut self.hands;
            (h.hot, h.aim, h.next, h.load) = (0.0, 0.0, None, -1.0);
            if let Some(Some(c)) = self.chars.get_mut(me) { c.ready.up = false; c.ready.faces = None; c.ready.guard = false; }
            self.hands_land(me);
            return;
        }
        // ---- up or not
        let h = &mut self.hands;
        let guard = held & H_GUARD != 0;
        let struck = pressed & (H_HIT | H_KICK) != 0;
        let gun = h.gun();
        if h.item != PHONE && (guard || struck || (held & H_HIT != 0 && gun.is_some())) { h.hot = STAYS; }
        h.hot = (h.hot - DT).max(0.0);
        h.since += DT;
        h.wait = (h.wait - DT).max(0.0);
        h.asked = (h.asked - DT).max(0.0);
        h.kick *= 1.0 - (9.0 * DT);
        h.wide *= 1.0 - (5.0 * DT);
        let out = if h.item == NONE { 1.0 } else { h.w };
        let up = h.hot > 0.0 && out > 0.5;
        let aims = gun.is_some() && h.w > 0.9 && h.load < 0.0 && (guard || held & H_HIT != 0 || h.asked > 0.0 || h.wait > 0.0);
        h.aim = (h.aim + if aims { 6.0 } else { -4.0 } * DT).clamp(0.0, 1.0);
        self.cam.hold = guard || h.aim > 0.0;
        let look = flat(self.cam.view());
        let look = look.x.atan2(look.z);
        // ---- the stance, and the way they face
        let (club, fights) = (matches!(h.item, WOOD | BATON), gun.is_none() && h.item != PHONE);
        let (base, cover) = if club { (h.clip(CLUB), h.clip(CLUB_COVER)) } else { (h.clip(FISTS), h.clip(COVER)) };
        let foe = if fights && up { self.foe_near(me, 3.2, look) } else { None };
        let h = &mut self.hands;
        let Some(Some(c)) = self.chars.get_mut(me) else { return };
        let runs = c.asked.length() > 4.5 && !guard;
        c.ready.up = up && fights && !runs;
        c.ready.guard = guard && fights;
        if c.ready.up { (c.ready.base, c.ready.cover) = (base, cover); }
        let faces = if h.aim > 0.0 || (guard && up) { Some(look) } else if up && fights && !runs { foe.map(|(_, p, _)| { let d = p - c.pos; d.x.atan2(d.z) }) } else { None };
        let striking = c.gesture.is_some() && h.f[me].blow.is_some();
        c.ready.faces = faces.or(if striking { c.ready.faces } else { None });
        // ---- a strike, a kick, a dodge
        if fights && out > 0.9 {
            if struck { h.next = Some(pressed & H_KICK != 0); }
            let free = c.gesture.as_ref().is_none_or(|g| h.f[me].blow.is_none() && (!g.mv.whole || g.t > g.secs * 0.6));
            if let Some(kick) = h.next.filter(|_| free && c.grounded) {
                h.next = None;
                if h.since > 1.5 { h.row = 0; }
                let near = foe.is_some_and(|f| f.2 < 0.75);
                let k = if kick { KICK + (h.row % 3) as usize } else if club { (if h.item == WOOD { SWINGS } else { BATON_SWINGS }) + (h.row % 3) as usize } else if near && h.row & 1 == 1 { ELBOW } else { JAB + (h.row % 5) as usize };
                h.row = h.row.wrapping_add(1);
                h.since = 0.0;
                self.strike(me, k, foe.map(|f| f.1), look);
            } else if jumps && guard && c.grounded && c.gesture.as_ref().is_none_or(|g| !g.mv.whole || g.t > 0.35) {
                let off = if go.length() > 0.2 { round(look, go.x.atan2(go.z)) } else { std::f32::consts::PI };
                let k = if off.abs() < 0.8 { DUCK } else if off.abs() > 2.3 { DODGE_BACK } else if off > 0.0 { DODGE_L } else { DODGE_R };
                self.dodge(me, k);
            }
        } else if let Some(g) = gun {
            // (the butt of it on whoever is too close to shoot)
            if pressed & H_KICK != 0 && h.load < 0.0 && h.rounds[g] < GUNS[g].rounds {
                h.load = 0.0;
                self.hands_say(LOADS, self.hands.place, [g as f32, 0.0, 0.0]);
            } else if pressed & H_HIT != 0 || (GUNS[g].runs && held & H_HIT != 0 && h.wait <= 0.0) { h.asked = 0.45; }
            let h = &mut self.hands;
            if h.load >= 0.0 {
                h.load += DT;
                if h.load >= GUNS[g].load { (h.load, h.rounds[g]) = (-1.0, GUNS[g].rounds); }
            } else if h.asked > 0.0 && h.wait <= 0.0 && h.aim > 0.85 {
                h.asked = 0.0;
                if h.rounds[g] == 0 {
                    h.load = 0.0;
                    let at = h.place;
                    self.hands_say(EMPTY, at, [g as f32, 0.0, 0.0]);
                    self.hands_say(LOADS, at, [g as f32, 0.0, 0.0]);
                } else { self.fire(g, go.length() > 0.2); }
            }
        }
        self.hands_land(me);
        self.hands_pose(me, go.length() > 0.2);
    }

    /// what is in the hands, changed: the old put away, then the new taken out
    fn hands_item(&mut self, pressed: u32, may: bool) {
        let h = &mut self.hands;
        let was = h.item;
        if pressed & H_NEXT != 0 { h.want = (h.want + 1) % ITEMS; }
        if pressed & H_BACK != 0 { h.want = (h.want + ITEMS - 1) % ITEMS; }
        if pressed & H_PHONE != 0 {
            // (the phone: out and looked at, then only held, then away)
            if h.want != PHONE { (h.want, h.mode) = (PHONE, 0); } else if h.mode == 0 { h.mode = 1; } else { h.want = NONE; }
        }
        if h.item == PHONE && h.want == PHONE {
            if pressed & H_SIDE != 0 { h.side = (h.side + 1) % 3; }
            if pressed & H_GUARD != 0 { h.mode = if h.mode == 2 { 0 } else { 2 }; }
            if pressed & H_HIT != 0 && h.w > 0.9 {
                // (at the ear, it comes down first)
                if h.mode == 2 { h.mode = 0; } else if h.press < 0.0 || h.press > 0.22 { h.press = if h.press > 0.0 && h.press < 1.1 { 0.16 } else { 0.0 }; }
            }
        }
        if h.item != h.want || !may {
            h.w = (h.w - DRAWS * 1.3 * DT).max(0.0);
            if h.w <= 0.0 && h.item != h.want {
                (h.item, h.load, h.aim, h.share, h.press) = (h.want, -1.0, 0.0, [0.0; 4], -1.0);
                let (item, at) = (h.item, h.place);
                if item != NONE { self.hands_say(OUT, at, [item as f32, 0.0, 0.0]); } else { self.hands_say(OUT, at, [0.0, was as f32, 0.0]); }
            }
        } else if h.item != NONE { h.w = (h.w + DRAWS * DT).min(1.0); }
    }

    /// Person `me` strikes with clip `k` at whoever stands at `at` (or the way `look`), going to them as far as an arm is short
    fn strike(&mut self, me: usize, k: usize, at: Option<Vector>, look: f32) {
        let (Some(a), Some(clip)) = (self.anim.as_ref(), self.hands.clip(k)) else { return };
        let Some(Some(c)) = self.chars.get_mut(me) else { return };
        let s = blow(k);
        let mut g = Gesture::new(a, clip, 0.0, None).faster(s.rate);
        let lands = self.hands.lands[k].max(1.0) / 30.0 / s.rate;
        let mut short = 0.0;
        if let Some(p) = at {
            let d = p - c.pos;
            c.ready.faces = Some(d.x.atan2(d.z));
            short = (flat(d).length() - s.far * 0.88).clamp(-0.25, 0.9);
        } else { c.ready.faces = Some(look); }
        // (the step a clip has of its own is part of it)
        let own = |t: f32| { let q = (t / g.secs * 8.0).clamp(0.0, 7.999); let i = q as usize; g.mv.path[i * 2 + 1] + (g.mv.path[i * 2 + 3] - g.mv.path[i * 2 + 1]) * (q - i as f32) };
        if at.is_some() { short -= own(lands); }
        for i in 0..9 { g.mv.path[i * 2 + 1] += short * ease(i as f32 / 8.0 * g.secs / lands); }
        // (from hands that hang it takes longer to come up than from a guard; a club goes further up, and further back, than a fist)
        let club = (SWINGS..WHIP).contains(&k) || k >= BATON_SWINGS;
        g.fade = [0.02, if club { 0.32 } else { 0.18 }];
        c.blend_from((if club { 0.2 } else { 0.1 } + 0.14 * (1.0 - c.ready.w)).min(lands * 0.8));
        c.play(g, false);
        self.hands.f[me].blow = Some((k, lands));
    }

    fn dodge(&mut self, me: usize, k: usize) {
        let (Some(a), Some(clip)) = (self.anim.as_ref(), self.hands.clip(k)) else { return };
        let Some(Some(c)) = self.chars.get_mut(me) else { return };
        let mut g = Gesture::new(a, clip, 0.0, None).faster(1.25);
        // (a step aside with it, but for the one that goes back by itself)
        let side = if k == DODGE_L { 0.45 } else if k == DODGE_R { -0.45 } else { 0.0 };
        if side != 0.0 { for i in 0..9 { g.mv.path[i * 2] = side * ease(i as f32 / 5.0); } }
        g.fade = [0.02, 0.2];
        c.blend_from(0.08);
        c.play(g, false);
        self.hands.f[me].blow = None;
    }

    /// whoever is nearest `me` within `far` of them the way `look` (all round when they are close): a slot of the game's (-1 - k: walker k of the street's),
    /// where they stand and how far off
    fn foe_near(&self, me: usize, far: f32, look: f32) -> Option<(i32, Vector, f32)> {
        let at = self.chars.get(me)?.as_ref()?.pos;
        let fwd = Vector::new(look.sin(), 0.0, look.cos());
        let mut best: Option<(i32, Vector, f32)> = None;
        let mut try_ = |who: i32, p: Vector| {
            let d = flat(p - at);
            let l = d.length();
            if l < far && (p.y - at.y).abs() < 1.2 && (l < 0.4 || d.dot(fwd) > 0.35 * l) && best.is_none_or(|b| l < b.2) { best = Some((who, p, l)); }
        };
        for (k, c) in self.chars.iter().enumerate() {
            let Some(c) = c else { continue };
            if k != me && !young(c.skel) && !c.dead && matches!(c.state, State::Animated | State::GettingUp) { try_(k as i32, c.pos); }
        }
        if me as i32 == self.player {
            for w in 0..self.street_walkers() {
                if let Some((p, _, _)) = self.street_walker(w).filter(|_| !young(self.walker_skel(w))) { try_(-1 - w as i32, p); }
            }
        }
        best
    }

    /// the strikes under way that land now
    fn hands_land(&mut self, me: usize) {
        for k in 0..CHR_CAP {
            let Some((s, at)) = self.hands.f[k].blow else { continue };
            let Some(c) = self.chars[k].as_ref() else { continue };
            let Some(g) = c.gesture.as_ref().filter(|g| self.hands.clip(s) == Some(g.clip)) else { self.hands.f[k].blow = None; continue };
            if g.t < at { continue; }
            self.hands.f[k].blow = None;
            let st = blow(s);
            let item = if k == me { self.hands.item as f32 } else { 0.0 };
            // (where the hand, the foot or the club's end is drawn)
            let club = (SWINGS..WHIP).contains(&s) || s >= BATON_SWINGS;
            let tip = if club { fist(c, true) + hand_turn(c, true) * THUMB * 0.5 } else if (KICK..SWINGS).contains(&s) { joint(c, FOOT_R) } else if matches!(s, 4 | 6 | 8) { fist(c, false) } else { fist(c, true) };
            let (yaw, from, chest) = (c.heading, c.pos, joint(c, CHEST));
            let hit = if k == me { self.foe_near(k, st.far + 0.32, yaw) } else {
                let p = self.player;
                self.chars.get(p.max(0) as usize).and_then(|c| c.as_ref()).filter(|c| p >= 0 && c.state == State::Animated && self.possessed < 0)
                    .map(|c| (p, c.pos, flat(c.pos - from).length())).filter(|h| h.2 < st.far + 0.3)
            };
            self.hands_say(SWING, tip, [st.rate, item, 0.0]);
            if let Some((who, p, _)) = hit {
                let who = if who >= 0 { who as usize } else { match self.take_person_standing((-1 - who) as usize) { Some(s) => s, None => continue } };
                let y = p.y + [1.55, 1.15, 0.5][st.lands as usize];
                let way = flat(p - from).normalize_or(Vector::new(yaw.sin(), 0.0, yaw.cos()));
                self.struck_by(who, k, st.hurts, st.lands, way, Vector::new(p.x - way.x * 0.16, y, p.z - way.z * 0.16), item);
            } else {
                // (or something that stands there, or lies there loose)
                let d = tip - chest;
                let long = d.length() + 0.12;
                let not = QueryFilter::default().exclude_sensors().groups(groups(G_ALL, G_ALL & !(G_CHAR | G_PEDS)));
                let not = if let Some(Some(c)) = self.chars.get(k) { not.exclude_rigid_body(c.body) } else { not };
                if let Some((h, r)) = self.ph.w.cast_ray_and_get_normal(&Ray::new(chest, d.normalize_or(Vector::Z)), long, true, not) {
                    self.hands_into(h, chest + d.normalize_or(Vector::Z) * r.time_of_impact, r.normal, d.normalize_or(Vector::Z) * st.hurts * 55.0, false);
                }
            }
        }
    }

    /// something struck or shot that is no person: pushed when it is loose, and told
    fn hands_into(&mut self, h: ColliderHandle, at: Vector, normal: Vector, push: Vector, shot: bool) {
        let hit = self.ph.w.colliders.get(h);
        let body = hit.and_then(|c| c.parent());
        // (a parked car or bicycle does not move by itself, yet it is not the world: a mark on it would stay in the air when it is ridden off)
        let part = hit.map_or(0, |c| c.collision_groups().memberships.bits());
        let stays = hit.is_some_and(|c| statics::untag(c.user_data).is_none());
        let mut kind = if part & (G_VEHICLE | G_TRAFFIC) != 0 { 1.0 } else if part & G_STATIC == 0 { 3.0 } else if shot && stays { 0.0 } else { 4.0 };
        if let Some(b) = body.and_then(|b| self.ph.w.bodies.get_mut(b)) {
            if b.is_dynamic() {
                kind = if b.mass() > 300.0 { 1.0 } else { 3.0 };
                b.apply_impulse_at_point(push.clamp_length_max(b.mass() * 6.0), at, true);
            }
        }
        if let Some(b) = body {
            if self.traffic.car_of(b).is_some() { kind = 1.0; }
            // (a knock at a parked car: its alarm)
            if kind == 1.0 { self.health_knocked(b, at); }
        }
        self.hands_say(INTO, at, [kind, normal.x.atan2(normal.z), normal.y.clamp(-1.0, 1.0).asin()]);
    }

    /// Person `k` struck by `by`: how hard, where (0 the head .. 2 the legs), which way it goes, the place, with what
    #[allow(clippy::too_many_arguments)]
    fn struck_by(&mut self, k: usize, by: usize, hurts: f32, lands: u8, way: Vector, at: Vector, item: f32) {
        let Some(a) = self.anim.as_ref() else { return };
        let me = k as i32 == self.player;
        let h = &mut self.hands;
        let Some(Some(c)) = self.chars.get_mut(k) else { return };
        if c.dead || !matches!(c.state, State::Animated | State::GettingUp) { return; }
        // (out of its way)
        if c.gesture.as_ref().is_some_and(|g| g.t < g.secs * 0.75 && (DUCK..=DODGE_BACK).any(|d| h.clip(d) == Some(g.clip))) { return; }
        let faces = Vector::new(c.heading.sin(), 0.0, c.heading.cos()).dot(way) < -0.3;
        let covered = faces && (c.ready.g > 0.6 || h.f[k].covers > 0.0) && lands < 2;
        let hurts = if covered { hurts * 0.18 } else { hurts };
        let f = &mut h.f[k];
        f.hurt += hurts;
        f.blow = None;
        let hurt = f.hurt;
        if hurt >= 1.0 {
            // (down: thrown the way of the blow, higher or lower as it landed)
            f.hurt = 0.35;
            let up = [0.25, 0.1, 0.35][lands as usize];
            c.ready.up = false;
            c.ready.faces = None;
            c.knock(&mut self.ph, a, (way + Vector::Y * up) * (95.0 + 110.0 * hurts), way * 0.7);
            if let Some(r) = c.ragdoll.as_mut() { r.fall_now(); }
            c.hit_by = -1;
            if item >= WOOD as f32 { c.bleed = c.bleed.max(0.35); }
            push_ev(&mut self.ev, [crate::EV_DOWN, k as f32, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        } else {
            let clip = if covered { BLOCK } else if lands == 0 { HURT + (hash32(at.x.to_bits() ^ k as u32) & 1) as usize } else { HURT + 2 };
            if let Some(clip) = h.clip(clip) {
                // (turned to who struck: the clips stagger back from there)
                if !covered { c.heading = (-way.x).atan2(-way.z); }
                let mut g = Gesture::new(a, clip, 0.0, None).faster(1.15);
                for i in 0..9 { g.mv.path[i * 2 + 1] = -(0.12 + hurts * 0.9) * ease(i as f32 / 4.0); }
                g.fade = [0.02, 0.25];
                c.blend_from(0.07);
                c.play(g, false);
            }
        }
        self.hands_say(BLOW, at, [hurts.min(1.0), covered as u32 as f32, item]);
        if !me { self.riled(k, by, hurt, item); }
    }

    /// Someone struck: they fight, or run
    fn riled(&mut self, k: usize, by: usize, hurt: f32, item: f32) {
        if by as i32 != self.player { return; }
        let Some(Some(c)) = self.chars.get(k) else { return };
        let roll = (hash32(c.variant.wrapping_mul(31) ^ (k as u32) << 20 ^ 0x5bd1) >> 8) as f32 / (1 << 24) as f32;
        // (who stands up for themselves: most men, fewer women, hardly the old; nobody against a gun, fewer against a bat)
        let pluck = match c.skel { 6 | 7 | 12 => 0.12, 5 => 0.35, _ => 0.72 } * if item >= PISTOL as f32 { 0.0 } else if item >= WOOD as f32 { 0.5 } else { 1.0 };
        let f = &mut self.hands.f[k];
        let to = if hurt > 0.78 || roll > pluck { Mood::Runs } else { Mood::Fights };
        if f.mood != to && f.mood != Mood::Runs { (f.mood, f.t, f.next) = (to, 0.0, 0.7); }
    }

    /// everybody within `far` of `at` who is not in it: they run
    pub(crate) fn alarm(&mut self, at: Vector, far: f32) {
        for k in 0..CHR_CAP {
            let Some(c) = self.chars[k].as_ref() else { continue };
            if k as i32 != self.player && !c.dead && c.state == State::Animated && flat(c.pos - at).length() < far {
                let f = &mut self.hands.f[k];
                if f.mood != Mood::Runs { (f.mood, f.t, f.next) = (Mood::Runs, 0.0, 0.2); }
            }
        }
        self.alarm_street(at, far);
    }

    /// The people in a fight, a step of each: up to the player and at them, covering up, or away
    fn hands_people(&mut self) {
        let foe = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0).map(|c| (c.pos, c.state == State::Animated && self.possessed < 0));
        let hits = self.hands.f[self.player.max(0) as usize].blow.is_some();
        for k in 0..CHR_CAP {
            let f = &mut self.hands.f[k];
            f.hurt = (f.hurt - DT * 0.045).max(0.0);
            f.covers = (f.covers - DT).max(0.0);
            if k as i32 == self.player || f.mood == Mood::Calm { continue; }
            let Some((foe, stands)) = foe else { f.mood = Mood::Calm; continue };
            let Some(c) = self.chars[k].as_mut() else { continue };
            (f.t, f.next) = (f.t + DT, f.next - DT);
            if c.state != State::Animated { c.stroll = Vector::ZERO; (c.ready.up, c.ready.faces) = (false, None); continue; }
            let d = flat(foe - c.pos);
            let (l, to) = (d.length(), d.normalize_or(Vector::Z));
            let over = c.dead || match f.mood { Mood::Fights => l > 9.0 || f.t > 60.0, _ => f.t > 9.0 || l > 35.0 };
            if over {
                f.mood = Mood::Calm;
                (c.stroll, c.ready.up, c.ready.guard, c.ready.faces) = (Vector::ZERO, false, false, None);
                continue;
            }
            let mut strikes = None;
            if f.mood == Mood::Runs {
                (c.ready.up, c.ready.guard, c.ready.faces) = (false, false, None);
                // (not all along one line)
                let aside = Rotation::from_rotation_y(((hash32(k as u32 ^ c.variant) & 255) as f32 / 255.0 - 0.5) * 1.2);
                c.stroll = if f.next > 0.0 { Vector::ZERO } else { aside * -to * 3.9 };
            } else {
                let h = hash32((self.ph.time * 120.0) as u32 ^ (k as u32) << 9);
                (c.ready.base, c.ready.cover, c.ready.up) = (self.hands.clips.get(FISTS).copied().filter(|v| *v >= 0).map(|v| v as usize), (self.hands.clips[COVER] >= 0).then_some(self.hands.clips[COVER] as usize), true);
                c.ready.faces = Some(to.x.atan2(to.z));
                // (a blow on its way: some cover up)
                if hits && l < 1.8 && f.covers <= 0.0 && h & 1023 < 14 { f.covers = 0.75; }
                c.ready.guard = f.covers > 0.0;
                let busy = c.gesturing();
                c.stroll = if busy || !stands { Vector::ZERO } else if l > 1.15 { to * if l > 3.0 { 2.8 } else { 1.3 } } else if l < 0.7 { -to * 0.8 } else { Vector::ZERO };
                if f.next <= 0.0 && l < 1.3 && !busy && stands && f.covers <= 0.0 {
                    f.next = 0.95 + (h >> 10 & 1023) as f32 / 1023.0 * 1.3;
                    strikes = Some(if h >> 28 < 3 { KICK } else { JAB + (h >> 20) as usize % 4 });
                }
            }
            self.street_busy(k);
            if let Some(s) = strikes { self.strike(k, s, Some(foe), 0.0); }
        }
    }

    /// The gun fired: a ray from the camera's eye through the middle of the screen, then from the muzzle to what it met
    fn fire(&mut self, g: usize, moves: bool) {
        let gun = &GUNS[g];
        let h = &mut self.hands;
        h.rounds[g] -= 1;
        h.wait = gun.every;
        let muzzle = h.place + h.turn * Vector::new(gun.muzzle[0], gun.muzzle[1], 0.0);
        let n = hash32((self.ph.time * 120.0) as u32 ^ 0xA5A5);
        let wide = 0.003 + h.wide + if moves { 0.018 } else { 0.0 };
        let (r, t) = (wide * ((n & 0xFFFF) as f32 / 65535.0).sqrt(), (n >> 16) as f32 / 65535.0 * std::f32::consts::TAU);
        let to = (h.at - muzzle).normalize_or(h.turn * Vector::X);
        let side = to.cross(Vector::Y).normalize_or(Vector::X);
        let dir = (to + side * (r * t.cos()) + side.cross(to) * (r * t.sin())).normalize();
        h.kick += gun.kick;
        h.wide = (h.wide + gun.kick * 0.25).min(0.05);
        self.cam.nudge((n >> 8 & 255) as f32 / 255.0 * 0.006 - 0.003, gun.kick * 0.16);
        let world = self.bullet(muzzle, dir, RANGE);
        let far = world.map_or(RANGE, |w| w.1);
        let hit = self.person_on(muzzle, dir, far);
        let end = muzzle + dir * hit.map_or(far, |h| h.1);
        self.hands_say(SHOT, muzzle, [end.x - muzzle.x, end.y - muzzle.y, end.z - muzzle.z]);
        if let Some((who, _, part)) = hit {
            let k = if who >= 0 { Some(who as usize) } else { self.take_person_standing((-1 - who) as usize) };
            if let Some(k) = k { self.shot(k, dir, end, gun.hurts * [2.4, 1.0, 0.45][part as usize], part); }
        } else if let Some((h, _, normal)) = world {
            self.hands_into(h, end, normal, dir * 12.0, true);
        }
        // (a vehicle: a tyre, the engine, the tank)
        if hit.is_none() { self.health_shot(muzzle, dir, far, world.map(|w| w.0), gun.hurts); }
        self.alarm(muzzle, 45.0);
    }

    /// what stands in a bullet's way that is not a person
    fn bullet(&self, from: Vector, dir: Vector, far: f32) -> Option<(ColliderHandle, f32, Vector)> {
        let filter = QueryFilter::default().exclude_sensors().groups(groups(G_ALL, G_ALL & !(G_CHAR | G_PEDS | G_RAGDOLL)));
        self.ph.w.cast_ray_and_get_normal(&Ray::new(from, dir), far, true, filter).map(|(h, r)| (h, r.time_of_impact, r.normal))
    }

    /// The first person along a ray (a slot, or -1 - k: walker k of the street's), how far off, and where in them: 0 the head, 1 the trunk, 2 a limb
    fn person_on(&self, from: Vector, dir: Vector, far: f32) -> Option<(i32, f32, u8)> {
        // (how near the ray passes the line a .. b, and how far along it that is)
        let near = |a: Vector, b: Vector, r: f32| -> Option<f32> {
            let (u, w) = (b - a, a - from);
            let (uu, ud, uw, dw) = (u.length_squared().max(1e-6), u.dot(dir), u.dot(w), dir.dot(w));
            let s = ((ud * dw - uw) / (uu - ud * ud).max(1e-6)).clamp(0.0, 1.0);
            let p = a + u * s;
            let t = (p - from).dot(dir);
            let off = (from + dir * t - p).length();
            (t > 0.0 && t < far + r && off < r).then(|| (t - (r * r - off * off).max(0.0).sqrt()).max(0.0))
        };
        let mut best: Option<(i32, f32, u8)> = None;
        let mut take = |who: i32, t: Option<f32>, part: u8| if let Some(t) = t { if t < far && best.is_none_or(|b| t < b.1) { best = Some((who, t, part)); } };
        for (k, c) in self.chars.iter().enumerate() {
            let Some(c) = c else { continue };
            if k as i32 == self.player || young(c.skel) || c.state == State::Seated { continue; }
            // (off the line altogether: one test)
            let mid = joint(c, HIPS) - from;
            if (mid - dir * mid.dot(dir)).length_squared() > 1.7 { continue; }
            let j = |b: usize| joint(c, b);
            take(k as i32, near(j(HEAD), j(HEAD) + Rotation::from_rotation_y(c.yaw) * c.pose.rot[HEAD] * Vector::new(0.0, 0.12, 0.03), 0.115), 0);
            take(k as i32, near(j(HIPS), j(NECK), 0.17), 1);
            for (a, b) in [(THIGH_L, FOOT_L), (THIGH_R, FOOT_R), (UARM_L, HAND_L), (UARM_R, HAND_R)] { take(k as i32, near(j(a), j(b), 0.085), 2); }
        }
        for w in 0..self.street_walkers() {
            let Some((p, _, _)) = self.street_walker(w) else { continue };
            if young(self.walker_skel(w)) { continue; }
            let d = p + Vector::Y - from;
            if (d - dir * d.dot(dir)).length_squared() > 1.6 { continue; }
            take(-1 - w as i32, near(p + Vector::Y * 1.56, p + Vector::Y * 1.66, 0.12), 0);
            take(-1 - w as i32, near(p + Vector::Y * 0.92, p + Vector::Y * 1.4, 0.18), 1);
            take(-1 - w as i32, near(p + Vector::Y * 0.1, p + Vector::Y * 0.9, 0.14), 2);
        }
        best
    }

    /// person `k` shot, a bullet going `dir`, at `at`
    fn shot(&mut self, k: usize, dir: Vector, at: Vector, hurts: f32, part: u8) {
        let Some(a) = self.anim.as_ref() else { return };
        let Some(Some(c)) = self.chars.get_mut(k) else { return };
        let f = &mut self.hands.f[k];
        f.hurt += hurts;
        let hurt = f.hurt;
        c.bleed = c.bleed.max((0.35 + hurts * 0.4).min(1.0));
        if c.state == State::Down {
            if let Some(r) = &c.ragdoll { r.push(&mut self.ph, dir * 25.0); }
        } else {
            (c.ready.up, c.ready.faces) = (false, None);
            c.stroll = Vector::ZERO;
            c.knock(&mut self.ph, a, (flat(dir) + Vector::Y * 0.1) * if part == 2 { 45.0 } else { 80.0 }, Vector::ZERO);
            if let Some(r) = c.ragdoll.as_mut() { r.fall_now(); }
            push_ev(&mut self.ev, [crate::EV_DOWN, k as f32, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        }
        if hurt >= 1.0 { self.kill(k, -1); }
        self.hands_say(INTO, at, [2.0, 0.0, 0.0]);
        let f = &mut self.hands.f[k];
        (f.mood, f.t, f.next) = (Mood::Runs, 0.0, 0.3);
    }

    /// The player's arms, and what is in them where they have it
    fn hands_pose(&mut self, me: usize, moves: bool) {
        let Some(a) = self.anim.as_ref() else { return };
        let his = self.touch.his;
        let Some(Some(c)) = self.chars.get_mut(me) else { return };
        let his = his == Some(c.skel);
        let h = &mut self.hands;
        (h.mag, h.on_left) = (None, None);
        if h.item == NONE {
            // (fists)
            if c.ready.w > 0.3 { self.grips.now = [true; 2]; }
            return;
        }
        h.t += DT;
        let s = ease((h.w - 0.35) / 0.65);
        let whole = c.gesture.as_ref().filter(|g| g.mv.whole).map_or(0.0, |g| g.weight());
        let about = Rotation::from_rotation_y(c.yaw + c.twist());
        let (fwd, left) = (about * Vector::Z, about * Vector::X);
        let drawing = h.w < 1.0;
        let mut tapped = None;
        match h.item {
            PHONE => {
                // ---- the pose: which clip, mirrored for the left hand, and what of it each part of them takes
                let (both, lefty) = (h.side == 2, h.side == 1);
                let clip = if h.mode == 2 { CALL } else if both { TEXT_BOTH } else { TEXT };
                let Some(k) = h.clip(clip) else { return };
                let mut l = Local::default();
                a.sample(k, h.t / (a.clips[k].len.max(1) as f32 / 30.0), &mut l);
                if lefty { l = mirrored(&l); }
                let arm = match (h.mode, both) { (1, false) => 0.42, (1, true) => 0.75, _ => 1.0 };
                let want = [if h.mode == 1 { 0.0 } else { 0.6 }, if h.mode == 1 { 0.0 } else { 1.0 }, if both || lefty { arm } else { 0.0 }, if both || !lefty { arm } else { 0.0 }];
                let ease_in = if h.share == [0.0; 4] { 1.0 } else { (8.0 * DT).min(1.0) };
                for b in 0..NB { h.l.rot[b] = nlerp(h.l.rot[b], l.rot[b], ease_in); }
                for (v, w) in h.share.iter_mut().zip(want) { *v += (w - *v) * (7.0 * DT).min(1.0) + 1e-5; }
                over(a, c, &h.l, h.share.map(|v| v.min(1.0) * s), c.twist() * 0.6, 0.0);
                // ---- it lies in the palm, as the clips have it (a street person's hand)
                let right = !lefty;
                let turn = hand_turn(c, right);
                let (y, z) = (turn * mx(right, FINGERS), turn * mx(right, PALM));
                (h.turn, h.place) = (turned(y.cross(z), y), joint(c, if right { HAND_R } else { HAND_L }) + turn * mx(right, FINGERS * 0.105 + PALM * 0.028));
                if his {
                    // ---- the main character's own hand: the phone where it is to be, his hand round it (IN_ONE ..), the other one too where both have it
                    let want = [h.mode == 0, h.mode == 2, both && h.mode != 2].map(|w| w as u32 as f32);
                    let by = if h.w < 0.5 { 1.0 } else { (7.0 * DT).min(1.0) };
                    for (v, w) in h.seen.iter_mut().zip(want) { *v += (w - *v) * by; }
                    let [seen, ear, two] = h.seen;
                    let one = 1.0 - ear - two * (1.0 - ear);
                    let g: [f32; 7] = std::array::from_fn(|k| IN_ONE[k] * one + AT_EAR[k] * ear + IN_BOTH[k] * two * (1.0 - ear));
                    let (head, side) = (Rotation::from_rotation_y(c.yaw) * c.pose.rot[HEAD], if right { -1.0 } else { 1.0 });
                    let eyes = joint(c, HEAD) + head * Vector::new(0.0, 0.085, 0.07);
                    let hips = joint(c, HIPS);
                    let middle = (hips + fwd * 0.27 + Vector::Y * 0.17).lerp(joint(c, CHEST) + fwd * 0.33 + Vector::Y * 0.07, seen);
                    let at = h.place.lerp(middle, two);
                    // (its glass to the eyes, its top a little the way the hand leans)
                    let glass = (eyes - at).normalize_or(-fwd);
                    let up = Rotation::from_axis_angle(glass, -0.2 * side * (1.0 - two)) * (Vector::Y - glass * glass.y).normalize_or(fwd);
                    let to_eyes = turned(up.cross(glass), up);
                    // (at the ear: under a hat's brim, its glass on the ear and the jaw, its foot by the corner of the mouth)
                    let long = Vector::new(0.15 * side, 0.79, -0.6).normalize();
                    let glass = (Vector::X * -side - long * long.dot(Vector::X * -side)).normalize();
                    let (by_ear, ear_turn) = (joint(c, HEAD) + head * Vector::new(0.081 * side, 0.012, 0.028), head * turned(long.cross(glass), long));
                    let (at, lies) = (at.lerp(by_ear, ease(ear)), to_eyes.slerp(ear_turn, ease(ear)));
                    partly(a, c, right, s * seen.max(ear).max(two), |c| has(c, right, &g, at, lies, (fwd * 0.65 - Vector::Y * 0.75 + left * 0.25 * side, ear)));
                    let (from, f) = had(right, &g);
                    let turn = hand_turn(c, right);
                    (h.place, h.turn) = (joint(c, if right { HAND_R } else { HAND_L }) + turn * from, (turn * f).normalize());
                    let (at, lies) = (h.place, h.turn);
                    partly(a, c, !right, s * two * (1.0 - ear), |c| has(c, !right, &g, at, lies, (Vector::Y, 0.0)));
                    if two > 0.99 { h.on_left = Some(at); }
                    h.shut = g[6];
                    // (from one hand to the other it goes over, it does not jump)
                    let back = Rotation::from_rotation_y(-c.yaw);
                    if h.right != right && h.w > 0.9 { h.gave.0 = 1.0; }
                    h.right = right;
                    if h.gave.0 > 0.0 {
                        h.gave.0 = (h.gave.0 - DT * 4.0).max(0.0);
                        let k = ease(h.gave.0);
                        h.place = h.place.lerp(c.root + Rotation::from_rotation_y(c.yaw) * h.gave.1, k);
                        h.turn = h.turn.slerp(Rotation::from_rotation_y(c.yaw) * h.gave.2, k).normalize();
                    } else { h.gave = (0.0, back * (h.place - c.root), (back * h.turn).normalize()); }
                } else { h.shut = 0.5; }
                let (y, z) = (h.turn * Vector::Y, h.turn * Vector::Z);
                if h.press >= 0.0 {
                    h.press += DT;
                    // (the other hand's finger comes to the glass and taps; with both on it, the thumbs do)
                    if !both {
                        let taps_ = ((h.press - 0.16) * 14.0).clamp(0.0, std::f32::consts::PI).sin();
                        let w = ease(h.press / 0.16) * ease((1.3 - h.press) / 0.3) * s;
                        let o = joint(c, if right { UARM_L } else { UARM_R });
                        let tip = h.place - y * 0.01 + z * (0.012 + 0.03 * (1.0 - taps_));
                        let along = ((tip - o).normalize_or(fwd) * 0.6 - z * 0.75).normalize_or(-z);
                        if his { partly(a, c, !right, w, |c| taps(c, !right, tip, -z)); } else { partly(a, c, !right, w, |c| point(c, !right, tip, along, -y)); }
                    }
                    if h.press - DT < 0.27 && h.press >= 0.27 { tapped = Some(h.place); }
                    if h.press > 1.3 { h.press = -1.0; }
                }
                self.grips.now = [both || lefty, both || !lefty];
            }
            WOOD | BATON => {
                // ---- a club lies in the right hand as the clip has it; not fighting, let hang ahead and down
                h.ups = (h.ups + if c.ready.up || whole > 0.0 { DT } else { -DT } / 0.22).clamp(0.0, 1.0);
                let calm = 1.0 - ease(h.ups);
                let bar = fist(c, true);
                let hangs = (fwd * 0.62 - Vector::Y * 0.78 + left * 0.1).normalize();
                partly(a, c, true, calm * s, |c| { close(c, true, bar, -hangs); });
                let two = if h.item == WOOD { ease(h.ups) * s } else { 0.0 };
                let mut way = hand_turn(c, true) * THUMB;
                let mut handle = fist(c, true) - way * 0.105;
                partly(a, c, false, two, |c| grab(c, handle, -way));
                // (further over than the left arm goes: the right brings it nearer, as far as it is short)
                for _ in 0..3 {
                    let short = (fist(c, false) - handle) * two;
                    if two <= 0.0 || short.length_squared() < 9e-6 { break; }
                    let bar = fist(c, true) + short;
                    close(c, true, bar, -way);
                    way = hand_turn(c, true) * THUMB;
                    handle = fist(c, true) - way * 0.105;
                    partly(a, c, false, two, |c| grab(c, handle, -way));
                }
                let turn = hand_turn(c, true);
                h.turn = turned(way, turn * DOWN);
                h.place = fist(c, true);
                h.on_left = (two > 0.99).then_some(handle);
                self.grips.now = [two > 0.5 || c.ready.w > 0.5, h.w > 0.4];
            }
            _ => {
                let g = (h.item - PISTOL) as usize;
                let rifle = g == 1;
                // ---- what it is aimed at: the camera's middle, from beyond the player on
                let (eye, view) = (self.cam.pos, self.cam.view());
                let past = (joint(c, HEAD) - eye).dot(view).max(0.0) + 0.4;
                let filter = QueryFilter::default().exclude_sensors().exclude_rigid_body(c.body).groups(groups(G_ALL, G_ALL & !(G_CHAR | G_PEDS | G_RAGDOLL)));
                let far = if h.aim > 0.0 { self.ph.w.cast_ray(&Ray::new(eye + view * past, view), RANGE, true, filter).map_or(RANGE, |r| r.1) } else { 20.0 };
                h.at = eye + view * (past + far);
                let up = ease(h.aim);
                // (carried: the handgun hangs from the hand, the rifle lies across the body, both hands on it)
                let carry = if rifle { 1.0 } else { ease(h.hot * 1.5) };
                let k = h.clip(AIM + g);
                if let Some(k) = k {
                    let mut l = Local::default();
                    a.sample(k, h.t / (a.clips[k].len.max(1) as f32 / 30.0), &mut l);
                    let pitch = (h.at - joint(c, CHEST)).normalize_or(fwd).y.asin();
                    let t = s * up.max(carry * 0.35) * (1.0 - whole);
                    over(a, c, &l, [t, t, s * carry.max(up), s * carry.max(up)], c.twist(), -pitch * 0.4 * up);
                }
                let shoulder = joint(c, UARM_R);
                let look = joint(c, HEAD) + about * Vector::new(0.0, 0.085, 0.07);
                let to = (h.at - look).normalize_or(fwd);
                let dir = (to + Vector::Y * h.kick).normalize();
                let u = (Vector::Y - dir * dir.y).normalize_or(Vector::Y);
                let (aimed, low, low_dir) = if rifle {
                    // (its stock against the shoulder, his cheek down on it, the sights before his right eye)
                    let tip = Rotation::from_axis_angle(Rotation::from_rotation_y(-c.yaw) * dir, 0.19 * up * s * (1.0 - whole));
                    c.pose.rot[HEAD] = (tip * c.pose.rot[HEAD]).normalize();
                    let eye = joint(c, HEAD) + about * c.pose.rot[HEAD] * Vector::new(-0.032, 0.087, 0.085) - left * 0.012 - u * 0.17;
                    (eye + dir * (0.27 - h.kick * 0.35 - (eye - shoulder).dot(dir)), shoulder + fwd * 0.2 - Vector::Y * 0.2 + left * 0.14, fwd * 0.4 - Vector::Y * 0.45 + left * 0.8)
                } else {
                    (look + dir * (0.5 - h.kick * 0.3) - u * 0.085 - left * 0.015, shoulder + fwd * 0.27 - Vector::Y * 0.27 + left * 0.13, fwd * 0.66 - Vector::Y * 0.75)
                };
                // (loading: tipped up and in, down at the chest)
                let part = if h.load >= 0.0 { h.load / GUNS[g].load } else { 0.0 };
                let tips = if h.load >= 0.0 { ease(part * 6.0) * ease((1.0 - part) * 6.0) } else { 0.0 };
                let mut at = low.lerp(aimed, up);
                let mut d = low_dir.normalize().lerp(dir, up).normalize_or(dir);
                at = at.lerp(shoulder + fwd * if rifle { 0.18 } else { 0.27 } - Vector::Y * 0.17 + left * 0.1, tips);
                d = d.lerp((fwd + Vector::Y * 0.35 + left * 0.25).normalize(), tips).normalize_or(dir);
                let roll = Rotation::from_axis_angle(d, -0.45 * tips);
                let u = roll * (Vector::Y - d * d.y).normalize_or(fwd);
                let grip = (-u * 0.96 - d * 0.28).normalize();
                let on = s * carry.max(up) * (1.0 - whole);
                let bob = if moves { ((h.t * 11.0).sin() * 0.006) * (1.0 - up * 0.6) } else { 0.0 };
                at += Vector::Y * bob;
                // (as far out as the arm goes and no further, back along its own line; only carried, the elbow by the side and not out)
                let down = (1.0 - up) * on;
                partly(a, c, true, on, |c| for _ in 0..4 {
                    close(c, true, at, grip);
                    elbow(c, true, -Vector::Y - fwd * 0.45 - left * 0.3, down);
                    let short = (at - fist(c, true)).dot(d);
                    if short > 0.002 { at -= d * short * 1.15; }
                });
                partly(a, c, true, on, |c| { close(c, true, at, grip); });
                // ---- where it lies: by the hand while it hangs, by the aim while both have it
                let turn = hand_turn(c, true);
                let by_hand = turned(turn * DOWN, turn * THUMB);
                h.turn = by_hand.slerp(turned(d, u), on).normalize();
                h.place = fist(c, true).lerp(at, on * on);
                // ---- the left hand: under the barrel or round the other, and off to the belt and back with a magazine
                let (hold, way) = if rifle { (h.place + h.turn * Vector::new(0.3, 0.075, 0.0), h.turn * -Vector::X) } else { (h.place + h.turn * Vector::new(0.012, -0.018, -0.028), grip) };
                let well = h.place + h.turn * if rifle { Vector::new(0.167, -0.08, 0.0) } else { Vector::new(0.0, -0.1, 0.0) };
                let belt = joint(c, HIPS) + about * Vector::new(0.17, 0.05, 0.11);
                let slide = h.place + h.turn * if rifle { Vector::new(0.142, 0.07, -0.03) } else { Vector::new(-0.02, 0.06, 0.0) };
                let mut hand = hold;
                if h.load >= 0.0 {
                    let keys = [(0.0, hold), (0.16, well), (0.24, well), (0.42, belt), (0.5, belt), (0.68, well - h.turn * Vector::Y * 0.05), (0.74, well), (0.84, slide), (0.9, slide - h.turn * Vector::X * 0.05), (1.0, hold)];
                    for w in keys.windows(2) { if part >= w[0].0 { hand = w[0].1.lerp(w[1].1, ease((part - w[0].0) / (w[1].0 - w[0].0))); } }
                }
                let way = if h.load >= 0.0 { way.lerp(-fwd, tips).normalize_or(way) } else { way };
                let on = on * if rifle || h.load >= 0.0 { 1.0 } else { ease(h.aim.max(carry * 0.9)) };
                partly(a, c, false, on, |c| { c.reach(false, hand, 1.0); elbow(c, false, -Vector::Y + left * 0.5, (1.0 - up).max(tips)); grab(c, hand, way); });
                h.on_left = (on > 0.99).then_some(hand);
                if h.load >= 0.0 && ((0.2..0.42).contains(&part) || (0.5..0.74).contains(&part)) { h.mag = Some((fist(c, false), h.turn)); }
                self.grips.now = [on > 0.5, h.w > 0.4];
            }
        }
        // ---- out of a pocket or from the back, and in again: the right hand goes there
        if drawing {
            let h = &mut self.hands;
            let from = if matches!(h.item, PHONE | PISTOL) { joint(c, HIPS) + about * Vector::new(-0.19, 0.02, -0.02) } else { joint(c, CHEST) + about * Vector::new(-0.2, 0.22, -0.12) };
            let right = h.item != PHONE || h.side != 1;
            let from = if right { from } else { joint(c, HIPS) + about * Vector::new(0.19, 0.02, -0.02) };
            let w = ease((0.75 - (h.w - 0.35).abs()) / 0.75 * 1.6 - 0.6);
            c.reach(right, from, w);
            let turn = hand_turn(c, right);
            let was = h.place;
            let (held, lies) = if his { had(right, &IN_ONE) } else { (mx(right, FINGERS * 0.105 + PALM * 0.028), Rotation::IDENTITY) };
            if h.item == PHONE && his { h.turn = (turn * lies).normalize(); }
            h.place = if h.item == PHONE { joint(c, if right { HAND_R } else { HAND_L }) + turn * held } else { was.lerp(fist(c, true), ease(w * 1.5)) };
        }
        if self.hands.item == PHONE { self.hands.share[0] = self.hands.share[0].max(1e-4); }
        if let Some(at) = tapped { let side = self.hands.side as f32; self.hands_say(TAP, at, [side, 0.0, 0.0]); }
    }

    /// a phone is held loosely: the fingers half closed (after grip.rs has eased them)
    pub(crate) fn hands_loose(&mut self) {
        if self.hands.item == PHONE && self.hands.w > 0.0 { for s in self.grips.shut.iter_mut() { *s = s.min(self.hands.shut); } }
    }

    /// how closed his hands are drawn (layout.rs S_GRIPS): round what they hold up to 1, a fist with nothing in it up to 2
    pub(crate) fn closed(&self) -> [f32; 2] {
        let w = match self.chars.get(self.player.max(0) as usize) { Some(Some(c)) if self.hands.item == NONE => c.ready.w, _ => 0.0 };
        self.grips.shut.map(|s| s * (1.0 + w.clamp(0.0, 1.0)))
    }

    /// (for the examples) the player as he is drawn: each joint's place in his own frame and its turn (7 numbers a bone), then how closed his hands are,
    /// what he holds (its place and turn, 7) and the magazine in his left hand (7, zeros: none)
    #[cfg(not(target_arch = "wasm32"))]
    pub fn hands_drawn(&self) -> Vec<f32> {
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize) else { return Vec::new() };
        let back = Rotation::from_rotation_y(-c.yaw);
        let mut o = Vec::new();
        let mut one = |p: Vector, q: Rotation| o.extend([p.x, p.y, p.z, q.x, q.y, q.z, q.w]);
        for b in 0..NB { one(c.pose.pos[b], c.pose.rot[b]); }
        one(Vector::new(self.grips.shut[0], self.grips.shut[1], self.hands.item as f32), Rotation::IDENTITY);
        one(back * (self.hands.place - c.root), back * self.hands.turn);
        if let Some((p, q)) = self.hands.mag { one(back * (p - c.root), back * q); }
        o
    }

    /// (for the examples) how far each hand of the player's is from where it should hold what it has (left, right: m), how high each elbow is over its
    /// shoulder (m) and how far out to its own side of it
    #[cfg(not(target_arch = "wasm32"))]
    pub fn hands_off(&self) -> [[f32; 3]; 2] {
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize) else { return [[0.0; 3]; 2] };
        let left = Rotation::from_rotation_y(c.yaw + c.twist()) * Vector::X;
        let elbow = |u: usize, f: usize, out: f32| { let d = joint(c, f) - joint(c, u); [d.y, d.dot(left) * out] };
        let ([ly, lo], [ry, ro]) = (elbow(UARM_L, FARM_L, 1.0), elbow(UARM_R, FARM_R, -1.0));
        let on = self.hands.on_left.map_or(0.0, |p| (fist(c, false) - p).length());
        [[on, ly, lo], [(fist(c, true) - self.hands.place).length(), ry, ro]]
    }

    pub(crate) fn hands_write(&mut self) {
        let o = &mut self.out[HELD_OFF..HELD_OFF + HELD_REC];
        o.fill(0.0);
        let h = &self.hands;
        if !h.on { return; }
        let me = self.player.max(0) as usize;
        o[H_HURT] = h.f.get(me).map_or(0.0, |f| f.hurt);
        o[H_COVERS] = self.chars.get(me).and_then(|c| c.as_ref()).map_or(0.0, |c| c.ready.g);
        o[H_ITEM] = h.item as f32;
        o[H_WANT] = h.want as f32;
        if h.item == NONE { return; }
        o[H_OUT] = h.w;
        o[H_AT..H_AT + 7].copy_from_slice(&[h.place.x, h.place.y, h.place.z, h.turn.x, h.turn.y, h.turn.z, h.turn.w]);
        o[H_AIM] = h.aim;
        if let Some(g) = h.gun() {
            o[H_ROUNDS] = h.rounds[g] as f32;
            o[H_HOLDS] = GUNS[g].rounds as f32;
            o[H_WIDE] = h.wide + h.kick * 0.2 + 0.003;
            o[H_LOADS] = if h.load >= 0.0 { h.load / GUNS[g].load } else { 0.0 };
            o[H_SLIDE] = (h.wait / GUNS[g].every * 1.6 - 0.6).clamp(0.0, 1.0);
        }
        o[H_MODE] = h.mode as f32;
        o[H_WHICH] = h.side as f32;
        o[H_PRESS] = if h.press >= 0.2 && h.press < 0.45 { 1.0 } else { 0.0 };
        if let Some((p, q)) = h.mag { o[H_MAG..H_MAG + 8].copy_from_slice(&[1.0, p.x, p.y, p.z, q.x, q.y, q.z, q.w]); }
    }
}

#[wasm_bindgen]
impl Game {
    /// the hands' clips by their numbers (-1: none) in this file's order, and each strike's frame of contact; without them there is nothing of it
    pub fn set_hand_clips(&mut self, at: &[i32], lands: &[f32]) {
        let h = &mut self.hands;
        h.clips = (0..CLIPS).map(|k| at.get(k).copied().unwrap_or(-1)).collect();
        h.lands = (0..CLIPS).map(|k| lands.get(k).copied().unwrap_or(0.0)).collect();
        h.on = h.clips[FISTS] >= 0;
        (h.rounds, h.load, h.press) = (GUNS.map(|g| g.rounds), -1.0, -1.0);
    }
    /// what is to be in the player's hands (0 nothing, 1 the phone, 2 wood, 3 a baton, 4 a handgun, 5 a rifle), and for the phone how: 0 looked at, 1 held, 2 at
    /// the ear, and in which hand (0 the right, 1 the left, 2 both)
    pub fn hands_take(&mut self, item: u32, mode: u32, side: u32) {
        let h = &mut self.hands;
        (h.want, h.mode, h.side) = ((item as u8).min(ITEMS - 1), (mode as u8).min(2), (side as u8).min(2));
    }
    /// person `slot` takes against the player (a test's sparring partner)
    pub fn hands_rile(&mut self, slot: i32) {
        if let Some(f) = self.hands.f.get_mut(slot.max(0) as usize).filter(|_| slot >= 0 && slot != self.player) { (f.mood, f.t, f.next) = (Mood::Fights, 0.0, 0.8); }
    }
    /// (checks) where a person's 18 joints are drawn (physics, x y z each), then where what is held is (its place, and its x and its y), and the fists
    pub fn hands_joints(&self, slot: i32) -> Vec<f32> {
        let Some(Some(c)) = self.chars.get(slot.max(0) as usize) else { return Vec::new() };
        let h = &self.hands;
        let mut o: Vec<f32> = (0..NB).flat_map(|b| joint(c, b).to_array()).collect();
        for v in [h.place, h.turn * Vector::X, h.turn * Vector::Y, fist(c, false), fist(c, true)] { o.extend(v.to_array()); }
        o
    }
    /// (checks) what is held, how far out, aiming, rounds; then each person's hurt and mood (0 calm, 1 fights, 2 runs)
    pub fn hands_state(&self) -> Vec<f32> {
        let h = &self.hands;
        let mut o = vec![h.item as f32, h.w, h.aim, h.gun().map_or(-1.0, |g| h.rounds[g] as f32)];
        for f in &h.f { o.extend([f.hurt, f.mood as u32 as f32]); }
        o
    }
}
