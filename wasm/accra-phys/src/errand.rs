//! Something the player is taken to do at a place, once they have said so (Kobina, 2 Jan 2027, on the dock at the hero's house: "I wan to be asked what to do ... choosing what to do
//! takes that path partly like dive into water, climbs jet ski, enters boat, or sit on bridge and fish from there"). The page asks (src/game/kit/ask.ts) and says where: a tree of
//! points to walk by, which of them, and what is done there. They are walked to it over the ground as if by the keys, so stairs, people and walls are what they always are, and a
//! direction pressed on the way gives it up. What is done there is what the keys do (Space at an edge, F by a craft); new here is only sitting on an edge.
//!
//! **On an edge** (a jetty, a wall, a low roof): the hips go down and back with the feet still on it, then one leg after the other goes over and hangs. The rod comes out by itself where that
//! was asked (rod.rs works from the waist up, so it is the rod that it is on foot). A direction, F or Space: the rod is put away and they get up again, the same way back.
//!
//! Cost: without one, two compares a step. On the way a distance; sitting, one clip's pose, two legs' IK. Nothing allocated.
use crate::anim::*;
use crate::character::State;
use crate::layout::*;
use crate::world::DT;
use crate::{push_ev, Game};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

/// what became of it: what (below), which act, where (three.js)
pub const EV_ERRAND: f32 = 33.0;
pub const GIVEN_UP: f32 = 1.0;
pub const BEGUN: f32 = 2.0;
/// (in the water's or the craft's hands from now on; or sitting there)
pub const DONE: f32 = 3.0;
/// (up again from an edge)
pub const UP: f32 = 4.0;

/// what is done there, as the page has it (src/game/shared.ts ERRAND)
pub const STAND: u32 = 0;
pub const DIVE: u32 = 1;
pub const CRAFT: u32 = 2;
pub const SIT: u32 = 3;
pub const FISH: u32 = 4;

/// corners of a way, at most
const MOST: usize = 16;
/// how near a corner is there, and the last of them (m); with more than this to go it is a jog (m); no nearer for so long and it is given up (s)
const NEAR: f32 = 0.4;
const THERE: f32 = 0.1;
const FAR: f32 = 5.0;
const STUCK: f32 = 2.5;
/// a craft counts as there within this of the last corner (m)
const REACH: f32 = 4.0;
/// sitting down takes so long, getting up so much of it (s)
const DOWN: f32 = 1.9;
const QUICKER: f32 = 1.35;
/// the hips' joint over the edge's top once they sit and how far in from the edge; where they stand before it (m)
const HIP: [f32; 2] = [0.115, 0.27];
const STANDS: f32 = 0.34;
/// the ankles on the edge while they go down: over it, in from it, apart (m)
const ANKLES: [f32; 3] = [0.085, 0.07, 0.11];

#[derive(Clone, Copy, Debug)]
pub struct Errand {
    pub act: u32,
    kind: i32,
    way: [[f64; 2]; MOST],
    k: usize,
    n: usize,
    /// which way they face there (rad, as a person's heading)
    yaw: f32,
    /// the nearest they have been to this corner, how long ago (s)
    best: f32,
    t: f32,
    /// a direction was held as it was chosen: it says nothing until it is let go
    held: bool,
    /// turning to face it
    turns: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct Perch {
    /// the edge's top under the middle of them (physics), the way they look out over it (rad)
    pub at: Vector,
    yaw: f32,
    /// 0 on their feet before it .. 1 sitting
    u: f32,
    ups: bool,
    fish: bool,
    idle: f32,
    /// each leg's swing (0 .. 1 of a swing)
    swing: [f32; 2],
    /// where the hips and the ankles were as it began, from `at`
    came: [Vector; 3],
}
impl Perch {
    /// they sit there, and are not on their way up
    pub fn sits(&self) -> bool { self.u >= 1.0 && !self.ups }
    pub fn shift(&mut self, d: Vector) { self.at += d; }
}

fn smooth(x: f32) -> f32 { let x = x.clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) }
fn round(a: f32) -> f32 { (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI }

/// The way through a tree of points (three.js x, how high, z, then the one before it or under 0) from `me` to point `to`: first onto the nearest stretch of it. How many corners
pub fn way_through(nodes: &[f64], to: usize, me: [f64; 3], way: &mut [[f64; 2]; MOST]) -> usize {
    let n = nodes.len() / 4;
    if to >= n { return 0; }
    let p = |i: usize| [nodes[i * 4], nodes[i * 4 + 1], nodes[i * 4 + 2]];
    let up = |i: usize| { let b = nodes[i * 4 + 3]; if b >= 0.0 && (b as usize) < n && b as usize != i { Some(b as usize) } else { None } };
    // the nearest stretch (a height counts three times: the landing under the deck is not the deck)
    let mut best = (f64::MAX, to, [0.0; 3]);
    for i in 0..n {
        let a = p(i);
        let b = up(i).map_or(a, p);
        let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let l = d[0] * d[0] + d[2] * d[2];
        let t = if l > 1e-9 { (((me[0] - a[0]) * d[0] + (me[2] - a[2]) * d[2]) / l).clamp(0.0, 1.0) } else { 0.0 };
        let q = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
        let far = (me[0] - q[0]).powi(2) + (3.0 * (me[1] - q[1])).powi(2) + (me[2] - q[2]).powi(2);
        if far < best.0 { best = (far, i, q); }
    }
    let (_, from, on) = best;
    // from the end back to the tree's root; then from where they are up to the first of those
    let mut back = [0usize; 32];
    let mut nb = 0;
    let mut i = Some(to);
    while let Some(k) = i { if nb == back.len() { break; } back[nb] = k; nb += 1; i = up(k); }
    let back = &back[..nb];
    let mut m = 0;
    let mut put = |q: [f64; 3], m: &mut usize| { if *m < MOST { way[*m] = [q[0], q[2]]; *m += 1; } };
    put(on, &mut m);
    let meets = if let Some(k) = back.iter().position(|&b| b == from) { k + 1 } else {
        let mut i = up(from);
        loop {
            let Some(k) = i else { return 0 };
            if let Some(at) = back.iter().position(|&b| b == k) { break at + 1; }
            put(p(k), &mut m);
            i = up(k);
        }
    };
    for &k in back[..meets].iter().rev() { put(p(k), &mut m); }
    // (the last is always the place itself)
    way[m - 1] = [p(to)[0], p(to)[2]];
    m
}

impl Game {
    fn errand_says(&mut self, what: f32, act: u32) {
        let at = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).map_or(Vector::ZERO, |c| c.pos);
        let (x, z) = ((at.x as f64 + self.ph.ox) as f32, (at.z as f64 - self.ph.oy) as f32);
        push_ev(&mut self.ev, [EV_ERRAND, what, act as f32, x, at.y, z, 0.0, 0.0]);
    }
    /// whatever they were at is over, as something else has been done with them: said, so that nobody waits for it
    pub(crate) fn errand_over(&mut self) {
        if let Some(e) = self.errand.take() { self.errand_says(GIVEN_UP, e.act); }
        if let Some(p) = self.perch.take() { self.errand_says(UP, if p.fish { FISH } else { SIT }); }
    }
    fn on_their_feet(&self) -> bool {
        self.player >= 0 && self.possessed < 0 && self.board.is_none() && self.sailor.is_none() && self.perch.is_none()
            && self.chars.get(self.player as usize).and_then(|c| c.as_ref()).is_some_and(|c| c.state == State::Animated && !c.swim.on())
    }

    /// Before the people's step: the way they go by themselves (lib.rs `want`)
    pub(crate) fn errand_want(&mut self, moving: bool) -> Option<Vector> {
        let mut e = self.errand?;
        if e.held && !moving { e.held = false; }
        if !self.on_their_feet() || (moving && !e.held) { self.errand = None; self.errand_says(GIVEN_UP, e.act); return None; }
        let (me, heading) = self.chars[self.player as usize].as_ref().map(|c| (c.pos, c.heading))?;
        let here = [me.x as f64 + self.ph.ox, me.z as f64 - self.ph.oy];
        let to = |k: usize| Vector::new((e.way[k][0] - here[0]) as f32, 0.0, (e.way[k][1] - here[1]) as f32);
        let last = e.k + 1 == e.n;
        let gap = to(e.k).length();
        // there: face it, then do it
        if last && (gap < THERE || e.turns > 0.0) {
            let off = round(e.yaw - heading);
            e.turns += DT;
            self.errand = Some(e);
            if off.abs() > 0.12 && e.turns < 1.5 && e.act != STAND {
                if let Some(Some(c)) = self.chars.get_mut(self.player as usize) { c.heading += off.clamp(-6.0 * DT, 6.0 * DT); }
                return Some(Vector::ZERO);
            }
            self.errand = None;
            self.errand_does(e);
            return Some(Vector::ZERO);
        }
        if !last && gap < NEAR { e.k += 1; e.best = f32::MAX; e.t = 0.0; self.errand = Some(e); return self.errand_want(moving); }
        if gap < e.best - 0.05 { e.best = gap; e.t = 0.0; } else { e.t += DT; }
        if e.t > STUCK { self.errand = None; self.errand_says(GIVEN_UP, e.act); return None; }
        self.errand = Some(e);
        let mut rest = gap;
        for k in e.k + 1..e.n { rest += ((e.way[k][0] - e.way[k - 1][0]) as f32).hypot((e.way[k][1] - e.way[k - 1][1]) as f32); }
        let pace = crate::tune::get(if rest > FAR { crate::tune::T::Jog } else { crate::tune::T::Walk });
        Some(to(e.k).normalize_or_zero() * pace.min(if last { (gap * 3.0).max(0.35) } else { pace }))
    }

    fn errand_does(&mut self, e: Errand) {
        let who = self.player as usize;
        let ok = match e.act {
            STAND => true,
            DIVE => {
                let way = Vector::new(e.yaw.sin(), 0.0, e.yaw.cos());
                match (self.anim.as_ref(), self.chars.get_mut(who)) { (Some(a), Some(Some(c))) => c.leap_in(&self.ph, &self.water, a, way), _ => false }
            }
            CRAFT => {
                let Some(me) = self.chars[who].as_ref().map(|c| c.pos) else { return };
                let of = |g: &Game, i: usize| g.vehicles[i].as_ref().and_then(|v| v.boat.as_ref()).is_some_and(|b| e.kind < 0 || b.kind == e.kind as u32);
                let mine = (0..self.vehicles.len()).filter(|&i| of(self, i)).filter_map(|i| Some((i, self.craft_gap(i, me)?))).filter(|b| b.1 < REACH).min_by(|a, b| a.1.total_cmp(&b.1)).map(|b| b.0 as i32);
                mine.or_else(|| self.craft_take_of(me, REACH, (e.kind >= 0).then_some(e.kind as u32))).is_some_and(|slot| self.enter_vehicle(slot, false))
            }
            _ => self.sits_down(e.yaw, e.act == FISH),
        };
        // (sitting is done once they sit)
        if !ok { self.errand_says(GIVEN_UP, e.act); } else if e.act < SIT { self.errand_says(DONE, e.act); }
    }

    /// down onto the edge before them: found with a look down, so that they sit on what is there
    fn sits_down(&mut self, yaw: f32, fish: bool) -> bool {
        if self.sit_clip < 0 { return false; }
        let Some(Some(c)) = self.chars.get_mut(self.player as usize) else { return false };
        let way = Vector::new(yaw.sin(), 0.0, yaw.cos());
        // (the edge: where the ground ahead falls away by more than a leg, to the centimetre)
        let under = |x: f32| self.ph.w.cast_ray(&Ray::new(c.pos + way * x + Vector::Y * 0.5, -Vector::Y), 1.05, true,
            QueryFilter::default().exclude_rigid_body(c.body).exclude_sensors()).map(|h| h.1);
        let deep = |x: f32| under(x).is_none();
        // (how high it is: as it is itself, whatever height their feet are at just now)
        let Some(top) = under(0.0).map(|d| c.pos.y + 0.5 - d) else { return false };
        if !deep(0.95) { return false; }
        let (mut a, mut b) = (0.0f32, 0.95f32);
        while b - a > 0.01 { let m = (a + b) * 0.5; if deep(m) { b = m; } else { a = m; } }
        let at = c.pos + way * a;
        let me = c.pos;
        let turn = Rotation::from_rotation_y(c.yaw);
        let came = [HIPS, FOOT_L, FOOT_R].map(|b| c.root + turn * c.pose.pos[b] - at.with_y(top));
        c.seat(&mut self.ph, true, me, yaw);
        self.perch = Some(Perch { at: at.with_y(top), yaw, u: 0.0, ups: false, fish, idle: 0.0, swing: [0.0, 0.4], came });
        true
    }

    /// A step of whoever sits on an edge, after the physics' own. `moves`, `pressed`: the keys
    pub(crate) fn perch_step(&mut self, moves: bool, pressed: u32) {
        let Some(mut p) = self.perch else { return };
        let who = self.player.max(0) as usize;
        // (knocked off it, or put somewhere else)
        if self.possessed >= 0 || self.anim.is_none() || !self.chars.get(who).and_then(|c| c.as_ref()).is_some_and(|c| c.state == State::Seated) { self.errand_over(); return; }
        let (Some(a), Some(Some(c))) = (self.anim.as_ref(), self.chars.get_mut(who)) else { return };
        let was = p.u;
        if p.u >= 1.0 && !p.ups && (moves || pressed & (B_USE | B_JUMP) != 0) { p.ups = true; }
        // (the rod is away before they get up)
        if !p.ups { p.u = (p.u + DT / DOWN).min(1.0); } else if self.rod.w <= 0.0 { p.u -= DT * QUICKER / DOWN; }
        let clip = &a.clips[self.sit_clip as usize];
        p.idle = (p.idle + DT * 30.0 / clip.len.max(1) as f32).fract();
        let mut seat = Local::default();
        a.sample(self.sit_clip as usize, p.idle, &mut seat);
        let way = Vector::new(p.yaw.sin(), 0.0, p.yaw.cos());
        let side = Vector::new(way.z, 0.0, -way.x);
        // ---- the hips: down and back onto it, a little forward again as the legs go over; the trunk bent over them on the way
        let sits = smooth(p.u / 0.52);
        let over = smooth((p.u - 0.5) / 0.5);
        let back = -STANDS + (STANDS - HIP[1] - 0.12) * sits + 0.12 * over;
        let hip = p.at + way * back + Vector::Y * (0.93 + (HIP[0] - 0.93) * sits);
        // (from where they stood: a short step to it)
        let step = if p.ups { 1.0 } else { smooth(p.u / 0.2) };
        let hip = p.at + p.came[0] + (hip - p.at - p.came[0]) * step;
        let duck = 0.55 * (std::f32::consts::PI * (p.u / 0.7).min(1.0)).sin();
        c.board_pose(a, &self.gaits, &seat, sits, duck, hip, Rotation::from_rotation_y(p.yaw));
        // ---- the feet: on the edge until they sit, then over it and down, the left before the right; hanging they swing a little, each in its own time
        let turn = Rotation::from_rotation_y(c.yaw);
        for right in [false, true] {
            let [hip, knee, foot] = if right { [THIGH_R, SHIN_R, FOOT_R] } else { [THIGH_L, SHIN_L, FOOT_L] };
            let u = smooth((p.u - if right { 0.6 } else { 0.5 }) / 0.4);
            let out = side * if right { -1.0 } else { 1.0 };
            let (l1, l2) = ((c.pose.pos[knee] - c.pose.pos[hip]).length(), (c.pose.pos[foot] - c.pose.pos[knee]).length());
            p.swing[right as usize] = (p.swing[right as usize] + DT * if right { 0.31 } else { 0.37 }).fract();
            let swing = 0.07 * (std::f32::consts::TAU * p.swing[right as usize]).sin() * u;
            let hangs = c.root + turn * c.pose.pos[hip] + (way * 0.98 - Vector::Y * 0.1) * l1 + out * 0.03 - Vector::Y * (l2 * 0.985) - way * (0.05 + swing);
            let on = p.at - way * ANKLES[1] + Vector::Y * ANKLES[0] + out * ANKLES[2];
            let first = p.at + p.came[1 + right as usize];
            let on = first + (on - first) * step + Vector::Y * 0.05 * (std::f32::consts::PI * step).sin();
            let lift = (std::f32::consts::PI * u).sin();
            c.foot_to(right, on + (hangs - on) * u + (way * 0.16 + Vector::Y * 0.26) * lift, 1.0);
            c.knee_to(right, (way * 0.6 + Vector::Y + out * 0.12).normalize(), 1.0);
        }
        c.pos = c.root;
        c.heading = p.yaw;
        c.vel = Vector::ZERO;
        if p.u <= 0.0 && p.ups {
            let at = p.at - way * STANDS;
            c.seat(&mut self.ph, false, at, p.yaw);
            c.ease_from();
            self.perch = None;
            self.errand_says(UP, SIT);
            return;
        }
        self.perch = Some(p);
        if was < 1.0 && p.u >= 1.0 {
            if p.fish { self.rod.there = true; }
            self.errand_says(DONE, if p.fish { FISH } else { SIT });
        }
    }
}

#[wasm_bindgen]
impl Game {
    /// The player taken through a tree of points (four numbers each: three.js x, how high, z, the one before it or -1) to point `to`, there to do `act` (STAND .. FISH), facing `heading` (as a
    /// person's: about up from +z); `kind`: which kind of craft (craft_table.rs; -1: any). False: they are not on their feet, or there is no way
    pub fn errand_go(&mut self, nodes: &[f64], to: u32, act: u32, heading: f32, kind: i32) -> bool {
        if !self.on_their_feet() || act > FISH { return false; }
        let Some(me) = self.chars[self.player as usize].as_ref().map(|c| c.pos) else { return false };
        let me = [me.x as f64 + self.ph.ox, me.y as f64, me.z as f64 - self.ph.oy];
        let mut way = [[0.0; 2]; MOST];
        let n = way_through(nodes, to as usize, me, &mut way);
        if n == 0 { return false; }
        let held = self.input[IN_MOVE_X].abs() + self.input[IN_MOVE_Y].abs() > 0.1;
        self.errand = Some(Errand { act, kind, way, k: 0, n, yaw: heading, best: f32::MAX, t: 0.0, held, turns: 0.0 });
        self.errand_says(BEGUN, act);
        true
    }
    /// how they sit on an edge: a clip's number (-1: they do not)
    pub fn set_sit_clip(&mut self, at: i32) { self.sit_clip = at; }
    /// 0 nothing, 1 on the way, 2 going down onto an edge or up from it, 3 sitting on it
    pub fn errand_doing(&self) -> u32 { if self.errand.is_some() { 1 } else { self.perch.map_or(0, |p| 2 + p.sits() as u32) } }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a jetty: shore, a turning, the head; off the turning a stair down to a landing; off the head an edge
    const T: [f64; 24] = [0.0, 2.6, 0.0, -1.0, 0.0, 2.6, 20.0, 0.0, 0.0, 2.6, 36.0, 1.0, 2.2, 2.6, 20.0, 1.0, 2.2, 0.8, 26.0, 3.0, -0.8, 2.6, 36.0, 2.0];
    fn go(me: [f64; 3], to: usize) -> Vec<[f64; 2]> { let mut w = [[0.0; 2]; MOST]; let n = way_through(&T, to, me, &mut w); w[..n].to_vec() }
    #[test]
    fn by_the_tree() {
        // from the shore's end to the landing: along, round the turning, down
        assert_eq!(go([0.3, 2.6, 5.0], 4), vec![[0.0, 5.0], [0.0, 20.0], [2.2, 20.0], [2.2, 26.0]]);
        // from the head back to the landing: not by the shore
        assert_eq!(go([0.1, 2.6, 30.0], 4), vec![[0.0, 30.0], [0.0, 20.0], [2.2, 20.0], [2.2, 26.0]]);
        // from the landing to the edge; standing under the deck is being on the landing, not on it
        assert_eq!(go([2.0, 0.8, 25.0], 5), vec![[2.2, 25.0], [2.2, 20.0], [0.0, 20.0], [0.0, 36.0], [-0.8, 36.0]]);
        // there already
        assert_eq!(go([-0.8, 2.6, 36.0], 5).last(), Some(&[-0.8, 36.0]));
        assert_eq!(go([0.0; 3], 9).len(), 0);
    }
}
