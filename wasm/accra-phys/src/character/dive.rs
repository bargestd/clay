//! Into the water off something (Kobina, 25 Dec 2026: "don't forget about diving into water"): Space at the edge of a jetty, a rock, a bridge or a
//! boat with water enough below dives, head first; from high up, feet first. The way through the air is worked out before the feet leave (`leap_in`):
//! where the body meets the water, whether anything stands in the way, whether it is deep enough for the drop. No water, or not enough: the jump that
//! Space always was.
//!
//! In the air it is a thrown body: gravity alone moves it, and its turn runs so that it goes in along the way it falls, the hands first. Under the
//! water swim.rs has it, stretched out until the water has taken its speed, its nose coming up; then it swims to the surface by itself.
use super::swim::{once, smooth, turn_to, way, Doing, DIVE_IN, DIVE_RUN, JUMP_IN};
use super::*;
use crate::water::Water;

/// seconds the body gathers before it goes; standing and running, how fast it goes, ahead and up (m/s)
const GATHER: f32 = 0.34;
const GATHER_RUN: f32 = 0.1;
const OFF: [[f32; 2]; 2] = [[2.2, 2.9], [3.4, 2.5]];
/// the hands over the hips, stretched out (m)
const REACH: f32 = 1.05;
/// from this high over the water it is feet first (m), and nobody jumps from higher than this on purpose
const HIGH: f32 = 13.0;
const TOO_HIGH: f32 = 45.0;
/// the water there must be (m): this much and so much more a metre fallen, at most
const DEEP: [f32; 3] = [1.35, 0.13, 3.2];

#[derive(Clone, Copy, Debug)]
pub struct Run {
    /// gathering, then in the air: seconds of it
    pub air: bool,
    t: f32,
    gather: f32,
    /// how long the flight is (s), how fast it begins
    long: f32,
    v: Vector,
    /// the body's turn as it meets the water (rad from upright)
    end: f32,
    feet: Vector,
    pub feet_first: bool,
    hands_in: bool,
    dir: f32,
    clip: usize,
}

impl Run {
    pub fn shift(&mut self, d: Vector) {
        self.feet += d;
    }
}

impl Character {
    /// Space, on their feet: true when the water had it: a swimmer's own (swim.rs), off the feet to swim from waist deep, or a dive in. False: jump
    pub fn leap_in(&mut self, ph: &Phys, water: &Water, anim: &Anim, want: Vector) -> bool {
        if self.swim.on() {
            return true;
        }
        if self.state != State::Animated || self.gesture.as_ref().is_some_and(|g| g.mv.whole) || self.trav.whole() {
            return false;
        }
        if self.wet_to() > swim::WAIST {
            self.begin(anim, Doing::Swim);
            self.swim.v += way(self.heading) * 0.9;
            return true;
        }
        if !self.grounded || self.crawl {
            return false;
        }
        let flat = Vector::new(want.x, 0.0, want.z);
        let dir = if flat.length() > 0.2 { flat.normalize() } else { way(self.heading) };
        let speed = Vector::new(self.vel.x, 0.0, self.vel.z).dot(dir);
        let running = speed > 2.0;
        // the edge: near enough to go off it, the ground beyond it lower
        let down = |x: f32| self.floor(ph, self.pos + dir * x + Vector::Y * 0.6, 1.3).map_or(9.0, |y| self.pos.y - y);
        let reach = if running { 0.8 + speed * 0.22 } else { 0.8 };
        let mut x = 0.2;
        while down(x) < 0.4 {
            x += 0.15;
            if x > reach {
                return false;
            }
        }
        let k = self.tall(anim);
        let [ahead, up] = OFF[running as usize];
        let v = dir * ahead.max(speed * 0.95) + Vector::Y * up;
        let from = self.pos + Vector::Y * (0.98 * k) + dir * 0.12;
        let g = get(T::Gravity);
        let level = |p: Vector| water.level(ph, p.x as f64 + ph.ox, p.z as f64 - ph.oy);
        // through the air: until the hands meet the water, nothing in the way
        let clear = QueryFilter::default().exclude_rigid_body(self.body).exclude_sensors().groups(groups(G_ALL, swim::WORLD));
        let (mut t, mut p) = (0.0f32, from);
        let (long, end, at) = loop {
            let vy = v.y - g * t;
            let turn = std::f32::consts::FRAC_PI_2 + (-vy).atan2(ahead.max(speed * 0.95));
            if vy < 0.0 {
                if let Some(l) = level(p) {
                    if p.y + turn.cos() * REACH * k <= l {
                        break (t, turn, p.with_y(l));
                    }
                }
            }
            t += 0.05;
            let q = from + v * t - Vector::Y * (0.5 * g * t * t);
            let step = q - p;
            // (past the edge itself: the first tenth of a second is over what they stand on)
            if ph.w.cast_ray(&Ray::new(p, step.normalize()), step.length() + 0.2, true, clear).is_some() || from.y - q.y > TOO_HIGH || t > 5.0 {
                return false;
            }
            p = q;
        };
        let drop = self.pos.y - at.y;
        let deep = water.at(ph, at.x as f64 + ph.ox, at.z as f64 - ph.oy).map_or(0.0, |a| a.depth());
        if drop < 0.15 || deep < (DEEP[0] + DEEP[1] * drop).min(DEEP[2]) {
            return false;
        }
        let feet_first = drop > HIGH;
        self.begin(anim, Doing::No);
        self.swim.mix = 0.18;
        self.swim.mix_len = 0.18;
        self.swim.go = 1.0;
        let clip = if feet_first { JUMP_IN } else if running { DIVE_RUN } else { DIVE_IN };
        self.swim.doing = Doing::Dive(Run { air: false, t: 0.0, gather: if running { GATHER_RUN } else { GATHER }, long, v, end: if feet_first { 0.0 } else { end }, feet: self.pos,
            feet_first, hands_in: false, dir: dir.x.atan2(dir.z), clip });
        true
    }

    pub(super) fn diving(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits, r: Run) {
        let mut r = r;
        r.t += DT;
        let k = self.tall(anim);
        self.heading += turn_to(self.heading, r.dir) * (14.0 * DT).min(1.0);
        let own = g.moves.water.get(r.clip).filter(|&c| c < anim.clips.len());
        let mut l = Local::default();
        if !r.air {
            // ---- gathering: down at the knees with the arms back, then up onto the toes, the arms swung over the head
            let u = (r.t / r.gather).min(1.0);
            let (down, up) = (smooth((u / 0.55).min(1.0)) * (1.0 - smooth((u - 0.5) / 0.5)), smooth((u - 0.45) / 0.55));
            match own {
                Some(c) => once(anim, c, u * 0.3, &mut l),
                None => gather(&mut l, down, up),
            }
            let lean = 0.38 * up * (1.0 - r.feet_first as u32 as f32);
            let turn = Rotation::from_rotation_y(self.heading) * Rotation::from_rotation_x(lean);
            // (about the feet, which stay where they stand)
            let high = (0.95 - 0.26 * down + 0.04 * up) * k;
            let hips = r.feet + Rotation::from_rotation_y(self.heading) * Vector::new(0.0, high * lean.cos(), high * lean.sin() - 0.12 * down * k);
            self.swim.v = Vector::ZERO;
            self.swim.carried = Vector::ZERO;
            if r.t >= r.gather {
                r.air = true;
                r.t = 0.0;
                self.swim.v = r.v;
                self.swim.p = hips;
                self.swim.off = 0.0;
            }
            self.swim.doing = Doing::Dive(r);
            self.hang(ph, anim, &l, turn, hips);
            self.grounded = !r.air;
            return;
        }
        // ---- in the air
        let from = self.swim.p;
        self.swim.v.y -= get(T::Gravity) * DT;
        let by = self.swim.v * DT;
        let went = self.slide(ph, from, by);
        let hips = from + went;
        self.swim.p = hips;
        let u = (r.t / r.long.max(0.1)).min(1.0);
        let turned = if r.feet_first { 0.08 } else { 0.38 + (r.end - 0.38) * u * u * (2.2 - 1.2 * u) };
        match own {
            Some(c) => once(anim, c, 0.3 + 0.65 * u, &mut l),
            None if r.feet_first => pencil(&mut l, r.t),
            // (bent a little at the hips on the way up, straight as a rod going in)
            None => arrow(&mut l, (std::f32::consts::PI * (u * 1.25).min(1.0)).sin()),
        }
        l.rot[HIPS] = if own.is_some() { l.rot[HIPS] } else { Rotation::IDENTITY };
        let turn = Rotation::from_rotation_y(self.heading) * Rotation::from_rotation_x(turned);
        self.swim.doing = Doing::Dive(r);
        self.hang(ph, anim, &l, turn, hips);
        // struck something on the way: a fall
        if went.length() < by.length() * 0.55 && by.length() > 0.01 {
            let v = self.swim.v;
            self.vel = v;
            self.knock(ph, anim, Vector::ZERO, Vector::Y * v.y);
            return;
        }
        let Some(a) = self.swim.wet else {
            if r.t > r.long + 1.5 {
                self.dry();
                self.vel = self.swim.v;
                self.pos = hips - Vector::Y * 0.95 * k;
                self.jumped = true;
                self.air = 0.2;
            }
            return;
        };
        let speed = self.swim.v.length();
        let axis = turn * Vector::Y;
        if !r.hands_in && !r.feet_first && hips.y + axis.y * REACH * k < a.level {
            r.hands_in = true;
            self.swim.doing = Doing::Dive(r);
            let p = hips + axis * REACH * k;
            self.swim.mark(Vector::new(p.x, a.level, p.z), speed, 12.0, 0.14);
        }
        if hips.y < a.level + if r.feet_first { 0.0 } else { 0.05 } {
            // in: the water has them from here
            self.swim.mark(Vector::new(hips.x, a.level, hips.z), speed, if r.feet_first { 70.0 } else { 42.0 }, if r.feet_first { 0.26 } else { 0.2 });
            self.swim.doing = Doing::Under;
            self.swim.t = 0.0;
            self.swim.auto = true;
            self.swim.top = 0.0;
            self.swim.off = 0.0;
            self.swim.was = f32::NAN;
            self.swim.duck = 0.0;
            self.swim.go = if r.feet_first { 0.0 } else { 1.0 };
            self.swim.arrow = if r.feet_first { 0.0 } else { 1.0 };
            self.swim.pitch = if r.feet_first { 0.0 } else { std::f32::consts::FRAC_PI_2 - turned };
        }
    }
}

/// stretched out from the fingers to the toes, upright: the arms by the ears, the head between them; `bent` at the hips (0 .. 1)
pub fn arrow(l: &mut Local, bent: f32) {
    let (x, z) = (Rotation::from_rotation_x as fn(f32) -> Rotation, Rotation::from_rotation_z as fn(f32) -> Rotation);
    (l.rot[UARM_L], l.rot[UARM_R]) = (x(-2.98) * z(-0.16), x(-2.98) * z(0.16));
    (l.rot[FARM_L], l.rot[FARM_R]) = (x(-0.1) * z(-0.1), x(-0.1) * z(0.1));
    l.rot[SPINE] = x(0.22 * bent - 0.03);
    l.rot[CHEST] = x(0.12 * bent);
    l.rot[NECK] = x(0.12);
    l.rot[HEAD] = x(0.16);
    for (t, s, f, o) in [(THIGH_L, SHIN_L, FOOT_L, -0.03f32), (THIGH_R, SHIN_R, FOOT_R, 0.03)] {
        l.rot[t] = x(-0.62 * bent + 0.02) * z(o);
        l.rot[s] = x(0.04);
        l.rot[f] = x(1.0);
    }
}
/// straight down, feet first: the arms in, crossed over the chest at first, then along the sides
fn pencil(l: &mut Local, t: f32) {
    let (x, z) = (Rotation::from_rotation_x as fn(f32) -> Rotation, Rotation::from_rotation_z as fn(f32) -> Rotation);
    let w = (t * 3.0).min(1.0);
    (l.rot[UARM_L], l.rot[UARM_R]) = (x(-0.5 * (1.0 - w)) * z(0.9 - 0.82 * w), x(-0.5 * (1.0 - w)) * z(-0.9 + 0.82 * w));
    (l.rot[FARM_L], l.rot[FARM_R]) = (x(-0.4 * (1.0 - w) - 0.06), x(-0.4 * (1.0 - w) - 0.06));
    for f in [FOOT_L, FOOT_R] {
        l.rot[f] = x(0.7);
    }
}
/// down at the knees, the arms back (`down`), then up, the arms over the head (`up`)
fn gather(l: &mut Local, down: f32, up: f32) {
    let (x, z) = (Rotation::from_rotation_x as fn(f32) -> Rotation, Rotation::from_rotation_z as fn(f32) -> Rotation);
    let mut to = Local::default();
    arrow(&mut to, 0.15);
    (to.rot[FOOT_L], to.rot[FOOT_R]) = (x(0.55), x(0.55));
    for (s, a) in [(1.0f32, UARM_L), (-1.0, UARM_R)] {
        l.rot[a] = x(0.75 * down) * z(0.14 * s);
        l.rot[a + 1] = x(-0.15);
    }
    l.rot[SPINE] = x(0.45 * down);
    l.rot[CHEST] = x(0.2 * down);
    l.rot[NECK] = x(-0.3 * down);
    for (t, s, f) in [(THIGH_L, SHIN_L, FOOT_L), (THIGH_R, SHIN_R, FOOT_R)] {
        l.rot[t] = x(-0.95 * down);
        l.rot[s] = x(1.45 * down);
        l.rot[f] = x(-0.5 * down);
    }
    blend(l, &to, up);
}
