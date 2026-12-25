//! A hand closed round what it holds: handlebars, a paddle's shaft, a tiller, a wheel's rim (Kobina, 25 Dec 2026: "hands closed on the grips").
//! The arm goes to it by the bones there are (character.rs `reach`); here the hand turns onto it, its wrist as straight as that lets it be, and the
//! wrist goes where a closed hand has the bar through its fist. The fingers themselves close in the main character's program
//! (src/npc/heroGrip.ts), as much as `Game::grips` says (layout.rs S_GRIPS): the same numbers of the same hand.

use crate::anim::*;
use crate::character::Character;
use crate::world::DT;
use rapier3d::prelude::*;

/// where the bar goes through the closed hand, from the wrist's joint (the left hand at rest, hanging: m; the right hand's is its mirror), and the way
/// of it, from the first finger to the little one
const FIST: Vector = Vector::new(-0.0174, -0.0787, -0.0074);
const ACROSS: Vector = Vector::new(0.72989, 0.14998, -0.66690);
/// down the hand to its fingers' ends, and out of its palm (the same)
const DOWN: Vector = Vector::new(0.11072, -0.98869, -0.10117);
const PALM: Vector = Vector::new(-0.67453, 0.0, -0.73824);
/// the most a wrist bends (rad): past it the bar lies a little across the fist, not square through it
const BENDS: f32 = 1.05;
/// the most a forearm (and the upper arm above it) rolls from where it hangs, either way, and a wrist bends on a tiller (rad): past that the tiller lies across
/// the palm
const ROLLS: f32 = 2.2;
const EASY: f32 = 0.7;
/// how much of the hand's turn about the forearm the forearm takes with it
const FOREARM: f32 = 0.5;
/// how fast a hand closes and opens (a second)
const CLOSES: f32 = 7.0;

fn of(right: bool, v: Vector) -> Vector { if right { Vector::new(-v.x, v.y, v.z) } else { v } }

/// The middle of a closed hand as it is drawn now (physics)
pub fn fist(c: &Character, right: bool) -> Vector {
    let h = if right { HAND_R } else { HAND_L };
    c.root + Rotation::from_rotation_y(c.yaw) * (c.pose.pos[h] + c.pose.rot[h] * of(right, FIST))
}

/// The hand closed on a bar through `bar` that runs along `way` (physics; from the first finger to the little one). Returns where that puts the wrist.
pub fn close(c: &mut Character, right: bool, bar: Vector, way: Vector) -> Vector {
    let farm = if right { FARM_R } else { FARM_L };
    let about = Rotation::from_rotation_y(c.yaw);
    let way = (about.inverse() * way).normalize_or(Vector::X);
    let mut to = bar;
    let mut turn = c.pose.rot[farm];
    // (the hand follows the forearm, which follows the wrist: three rounds settle it to a millimetre)
    for _ in 0..3 {
        let straight = c.pose.rot[farm];
        let (axis, by) = Rotation::from_rotation_arc((straight * of(right, ACROSS)).normalize(), way).to_axis_angle();
        turn = (Rotation::from_axis_angle(axis, by.min(BENDS)) * straight).normalize();
        to = bar - about * (turn * of(right, FIST));
        c.reach(right, to, 1.0);
    }
    turned(c, right, turn);
    to
}

/// As `close`, the forearm rolled first as far as it goes, and the wrist bent for what is left: down onto a tiller that slopes up at whoever holds it, where
/// the shortest turn of the whole hand bent the wrist by 59 degrees and took it from below (25 Dec 2026)
pub fn hold(c: &mut Character, right: bool, bar: Vector, way: Vector, swung: f32) -> Vector {
    let (to, turn) = held(c, right, bar, way, swung);
    turned(c, right, turn);
    to
}
/// the arm put so, its hand not yet turned (its forearm is as it hangs: how far it has rolled is counted from there): the wrist, and the hand's turn. `swung`: how
/// far the elbow is (`swing`), which the forearm rolls back by: near half a turn round it went one way at one helm and the other at the next
pub fn held(c: &mut Character, right: bool, bar: Vector, way: Vector, swung: f32) -> (Vector, Rotation) {
    let (farm, hand) = if right { (FARM_R, HAND_R) } else { (FARM_L, HAND_L) };
    let about = Rotation::from_rotation_y(c.yaw);
    let way = (about.inverse() * way).normalize_or(Vector::X);
    let mut to = bar;
    let mut turn = c.pose.rot[farm];
    for _ in 0..4 {
        let straight = c.pose.rot[farm];
        let f = (c.pose.pos[hand] - c.pose.pos[farm]).normalize_or(-Vector::Y);
        let rolled = Rotation::from_axis_angle(f, rolls(f, straight * of(right, ACROSS), way, swung).clamp(-ROLLS, ROLLS)) * straight;
        let (axis, by) = Rotation::from_rotation_arc((rolled * of(right, ACROSS)).normalize(), way).to_axis_angle();
        turn = (Rotation::from_axis_angle(axis, by.min(EASY)) * rolled).normalize();
        to = bar - about * (turn * of(right, FIST));
        c.reach(right, to, 1.0);
    }
    (to, turn)
}
/// how far a forearm along `f` rolls for what lies across its hand (`is`) to come the nearest to `way`, on the side its elbow's swing leaves it
fn rolls(f: Vector, is: Vector, way: Vector, swung: f32) -> f32 {
    let flat = |v: Vector| (v - f * v.dot(f)).normalize_or(Vector::X);
    let (is, want) = (flat(is), flat(way));
    let by = f.dot(is.cross(want)).atan2(is.dot(want));
    by - ((by + swung) / std::f32::consts::TAU).round() * std::f32::consts::TAU
}

/// The elbow swung about the line from the shoulder to the wrist, by so much from where it hangs (rad); the hand stays where it is
pub fn swing(c: &mut Character, right: bool, by: f32) {
    let (a, b, h) = if right { (UARM_R, FARM_R, HAND_R) } else { (UARM_L, FARM_L, HAND_L) };
    let p = &mut c.pose;
    let q = Rotation::from_axis_angle((p.pos[h] - p.pos[a]).normalize_or(Vector::Y), by);
    p.pos[b] = p.pos[a] + q * (p.pos[b] - p.pos[a]);
    for k in [a, b] { p.rot[k] = (q * p.rot[k]).normalize(); }
}
/// half as thick as a bare upper arm and a forearm are (m)
const THICK: [f32; 2] = [0.045, 0.04];
/// how far the elbow is best swung for the arm to go round square bars that lie across the way (`pose`'s x and y of their middles, `half` of them): the
/// least with room all along the arm, or with the most there is, and the wrist the least bent on what runs along `way` (`pose`'s); asked over again of
/// `now`, which it does not leave for a little (nor for the other side of the arm: that way lies through the beams)
pub fn round(c: &Character, right: bool, pose: &Pose, bars: &[[f32; 2]; 2], half: f32, way: Vector, now: f32) -> f32 {
    let (a, b, h) = if right { (UARM_R, FARM_R, HAND_R) } else { (UARM_L, FARM_L, HAND_L) };
    let about = Rotation::from_rotation_y(c.yaw);
    let [s, e, w] = [a, b, h].map(|k| pose.inverse_transform_point(c.root + about * c.pose.pos[k]));
    let axis = (w - s).normalize_or(Vector::Y);
    let across = pose.rotation.inverse() * (about * (c.pose.rot[b] * of(right, ACROSS)));
    let room = |p: Vector, r: f32| bars.iter().map(|m| ((p.x - m[0]).abs() - half).max(0.0).hypot(((p.y - m[1]).abs() - half).max(0.0)) - r).fold(9.0, f32::min);
    let mut best = (f32::MIN, now);
    for k in -17..=17 {
        let by = k as f32 * 0.17;
        let elbow = s + Rotation::from_axis_angle(axis, by) * (e - s);
        let least = (0..=8).map(|i| { let t = i as f32 / 8.0; room(s.lerp(elbow, t), THICK[0]).min(room(elbow.lerp(w, t), THICK[1])) }).fold(9.0, f32::min);
        // (a centimetre of room is worth twenty degrees of the wrist; what goes into a beam, much more. What the forearm does not roll the wrist bends)
        let q = Rotation::from_axis_angle(axis, by);
        let f = (w - elbow).normalize_or(Vector::Y);
        let bent = f.dot(way).clamp(-1.0, 1.0).abs().asin() + (rolls(f, q * across, way, by).abs() - ROLLS).max(0.0);
        let worth = least.min(0.03) + 3.0 * least.min(0.0) - 0.03 * bent - 0.002 * by.abs() - 0.01 * (by - now).abs();
        if worth > best.0 { best = (worth, by); }
    }
    best.1
}

/// The hand laid open on something: its wrist at `at`, its fingers along `along`, its palm on what lies towards `onto` (physics)
pub fn lay(c: &mut Character, right: bool, at: Vector, along: Vector, onto: Vector) {
    c.reach(right, at, 1.0);
    let about = Rotation::from_rotation_y(c.yaw).inverse();
    let (d, o) = (of(right, DOWN), of(right, PALM));
    let first = Rotation::from_rotation_arc(d.normalize(), (about * along).normalize_or(Vector::Z));
    let (d, o) = (first * d.normalize(), first * o);
    let to = about * onto;
    let (o, to) = ((o - d * o.dot(d)).normalize_or(-Vector::Y), (to - d * to.dot(d)).normalize_or(-Vector::Y));
    let turn = d.dot(o.cross(to)).atan2(o.dot(to));
    turned(c, right, (Rotation::from_axis_angle(d, turn) * first).normalize());
}

/// the hand turned so (the model's axes), the forearm with it as far as a forearm turns
fn turned(c: &mut Character, right: bool, turn: Rotation) {
    let (farm, hand) = if right { (FARM_R, HAND_R) } else { (FARM_L, HAND_L) };
    let along = (c.pose.pos[hand] - c.pose.pos[farm]).normalize_or(-Vector::Y);
    let by = turn * c.pose.rot[farm].inverse();
    let twist = 2.0 * (by.x * along.x + by.y * along.y + by.z * along.z).atan2(by.w);
    let twist = (twist + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
    c.pose.rot[farm] = (Rotation::from_axis_angle(along, twist * FOREARM) * c.pose.rot[farm]).normalize();
    c.pose.rot[hand] = turn;
    if right { c.pose.rot[PROP] = turn; }
}

/// How closed the player's hands are (left, right: 0 open .. 1), eased every step to whether each holds something (`now`, which whoever closed them has
/// said this step and nobody has to take back)
#[derive(Clone, Copy, Default)]
pub struct Grips { pub shut: [f32; 2], pub now: [bool; 2] }
impl Grips {
    pub fn step(&mut self) {
        for (s, n) in self.shut.iter_mut().zip(self.now) { let by = if n { CLOSES } else { -CLOSES };
            *s = (*s + by * DT).clamp(0.0, 1.0); }
        self.now = [false; 2];
    }
}

/// (for the examples) how the player's wrists are (left, right): bent off the forearm's line and turned about it (degrees)
#[cfg(not(target_arch = "wasm32"))]
impl crate::Game {
    pub fn wrists(&self) -> [[f32; 2]; 2] {
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize) else { return [[0.0; 2]; 2] };
        [(FARM_L, HAND_L), (FARM_R, HAND_R)].map(|(farm, hand)| {
            let along = (c.pose.pos[hand] - c.pose.pos[farm]).normalize_or(-Vector::Y);
            let by = c.pose.rot[hand] * c.pose.rot[farm].inverse();
            let twist = 2.0 * (by.x * along.x + by.y * along.y + by.z * along.z).atan2(by.w);
            let twist = (twist + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
            [(by * along).dot(along).clamp(-1.0, 1.0).acos().to_degrees(), twist.to_degrees()]
        })
    }
    /// and which way their palms look (physics)
    pub fn palms(&self) -> [Vector; 2] {
        let Some(Some(c)) = self.chars.get(self.player.max(0) as usize) else { return [Vector::ZERO; 2] };
        [false, true].map(|r| Rotation::from_rotation_y(c.yaw) * (c.pose.rot[if r { HAND_R } else { HAND_L }] * of(r, PALM)))
    }
}
