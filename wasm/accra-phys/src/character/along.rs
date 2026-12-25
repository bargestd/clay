//! Along an open canoe from where one came over her side to a seat further on (craft_ride.rs `Doing::Along`), as it is done in them: the inner
//! foot goes from thwart to thwart, the outer one on the board along her side's top half way between. A stride is as long as her thwarts lie
//! apart (1.35 to 2.1 m). Where the feet are follows from where the hips are along her alone, so that a foot that is down stays where it is.
use accra_sea::craft_table as table;
use rapier3d::prelude::*;

use super::Character;
use crate::anim::*;

/// what of a stride a foot is down before the hips are over it, and after
const BEFORE: f32 = 0.22;
const AFTER: f32 = 0.31;
/// how far apart the feet go, side to side; the ankle over the sole, and behind its middle; the board on her side's top over her planks' end (m)
const APART: f32 = 0.26;
const ANKLE: (f32, f32) = (0.08, 0.05);
const BOARD: f32 = 0.055;
/// how high a foot is carried over the way between; how the heel comes up behind (up, ahead); how much the hips go up and down (m)
const LIFT: f32 = 0.1;
const HEEL: (f32, f32) = (0.15, 0.09);
const BOB: f32 = 0.08;
/// out of the way they stood where they came down (s)
const EASE: f32 = 0.45;

fn smooth(x: f32) -> f32 { let x = x.clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) }
fn v(x: f32, y: f32, z: f32) -> Vector { Vector::new(x, y, z) }

/// the thwarts either side of `x` for one who goes `ahead` (1: to her bow): the one behind, the one before it, the next, the one after. Beyond
/// her last ones as far apart as those are
fn thwarts(kind: u32, x: f32, ahead: f32) -> [f32; 4] {
    let at = table::stowed(kind).map_or(&[][..], |s| s.thwarts);
    let n = at.len() as i32;
    if n < 2 { let a = (x * ahead).floor() * ahead; return [a - ahead, a, a + ahead, a + 2.0 * ahead]; }
    // (the table has them by the model's x, her bow at -x: rising is astern)
    let get = |i: i32| -> f32 {
        let i = if ahead < 0.0 { i } else { n - 1 - i };
        let (first, last) = (at[0], at[n as usize - 1]);
        -(if i < 0 { first + (at[1] - first) * i as f64 } else if i >= n { last + (last - at[n as usize - 2]) * (i - n + 1) as f64 } else { at[i as usize] }) as f32
    };
    let mut i = 0;
    while i < n - 2 && (get(i + 1) - x) * ahead <= 0.0 { i += 1; }
    if (get(i) - x) * ahead > 0.0 { i -= 1; }
    [get(i - 1), get(i), get(i + 1), get(i + 2)]
}

/// Where they stop to sit down on the thwart at `seat`: as the inner foot comes down on it
pub fn end(kind: u32, seat: f32, ahead: f32) -> f32 {
    let [_, a, b, _] = thwarts(kind, seat - ahead * 0.2, ahead);
    seat - ahead * BEFORE * (b - a).abs()
}

/// a step along her (her axes)
#[derive(Clone, Copy, Debug)]
pub struct Step {
    /// under the hips: how high the thwarts are there, how far from her middle
    pub y: f32,
    pub z: f32,
    /// how long a stride is here (m), and how far on in it they are: 0 as the hips pass over the inner foot
    pub stride: f32,
    pub at: f32,
    /// how much higher her side is than the thwarts
    pub over: f32,
    /// the ankles (inner, outer), and whether each is down
    pub ankles: [Vector; 2],
    pub down: [bool; 2],
}
/// the step of one whose hips are at `x`, on her side `side` (1: right), going `ahead`
pub fn step(kind: u32, x: f32, side: f32, ahead: f32) -> Step {
    let [z, a, b, c] = thwarts(kind, x, ahead);
    let (long, was, next) = ((b - a).abs(), (a - z).abs(), (c - b).abs());
    let u = ((x - a) * ahead / long).clamp(0.0, 1.0);
    let hull = table::canoe_hull(kind);
    let side_at = |x: f32| hull.map_or([0.5, 0.5], |h| h.section(0.5 - x as f64 / h.long, 0.0).map(|v| v as f32));
    // her side's board: half way over its width; a thwart, or the net where it is heaped over one's edge
    let outer = |x: f32| { let [half, top] = side_at(x); v(x, top + BOARD, side * (half * 0.97 + 0.01)) };
    let inner = |x: f32| { let z = side * (side_at(x)[0] * 0.97 + 0.01 - APART); v(x, [-0.1, 0.0, 0.05].map(|d| table::tread(kind, x + d * ahead, z)).into_iter().fold(0.0, f32::max), z) };
    let over = |p: Vector| p + Vector::Y * ANKLE.0 - Vector::X * (ahead * ANKLE.1);
    // a foot down at `p`, the hips `on` of a stride past it: its heel comes up as it is left behind
    let heel = |on: f32| { let r = smooth((on - 0.1) / (AFTER - 0.1)); v(ahead * HEEL.1 * r, HEEL.0 * r * r, 0.0) };
    let swing = |from: Vector, to: Vector, q: f32| {
        over(from.lerp(to, q + (smooth(q) - q) * 0.6)) + Vector::Y * (LIFT * (std::f32::consts::PI * q).sin()) + heel(AFTER) * (1.0 - smooth(q * 1.6))
    };
    let air = 1.0 - BEFORE - AFTER;
    let foot = |on: f32, last: Vector, here: Vector, next: Vector| {
        // `on`: how far the hips are past `here`, in strides
        if on < -BEFORE { (swing(last, here, (on + 1.0 - AFTER) / air), false) } else if on <= AFTER { (over(here) + heel(on), true) } else { (swing(here, next, (on - AFTER) / air), false) }
    };
    let (i, id) = if u <= 0.5 { foot(u, inner(z), inner(a), inner(b)) } else { foot(u - 1.0, inner(a), inner(b), inner(c)) };
    let (o, od) = foot(u - 0.5, outer((z + a) * 0.5), outer((a + b) * 0.5), outer((b + c) * 0.5));
    let stride = if u < 0.5 { (was + long) * 0.5 + (long - was) * u } else { long + (next - long) * (u - 0.5) };
    let (la, lb) = (inner(a), inner(b));
    let y = la.y + (lb.y - la.y) * u;
    Step { y, over: (outer(x).y - y).max(0.0), z: side * (side_at(x)[0] * 0.97 + 0.01 - APART * 0.5), stride, at: u, ankles: [i, o], down: [id, od] }
}

/// Down onto the seat at `t` (0 .. 1): an ankle on its way from `from` to where it is as they sit, `to`. First along and across, over her side or the
/// thwart, then down; the one on her side (`outer`) before the one they stand on
pub fn down(t: f32, from: Vector, to: Vector, outer: bool) -> Vector {
    let ((a, b), (c, d), lift) = if outer { ((0.0, 0.5), (0.36, 0.88), 0.1) } else { ((0.4, 0.82), (0.58, 1.0), 0.07) };
    let (over, low) = (smooth((t - a) / (b - a)), smooth((t - c) / (d - c)));
    from.lerp(to, over).with_y(from.y + (to.y - from.y) * low + LIFT.max(lift) * (std::f32::consts::PI * over).sin())
}

/// where in the clip the right foot is under the hips, down and going back (0 .. 1)
pub fn under(c: &mut Character, a: &Anim, clip: usize) -> f32 {
    let mut l = Local::default();
    let mut look = |p: f32| { a.sample(clip, p, &mut l); c.pose_at(a, &l, Rotation::IDENTITY, Vector::ZERO, 0.0); c.pose.pos[FOOT_R].z - c.pose.pos[HIPS].z };
    const N: usize = 24;
    let mut was = look(0.0);
    for i in 1..=N {
        let now = look((i as f32 / N as f32).fract());
        if was > 0.0 && now <= 0.0 { return ((i as f32 - now / (now - was)) / N as f32).fract(); }
        was = now;
    }
    0.0
}

/// how they began: the ankles as they stood (left, right) and the hips (her axes), how long since (s), and the clip's place (`under`)
pub struct Began { pub ankles: [Vector; 2], pub hips: Vector, pub t: f32, pub under: f32 }

/// The person drawn at that step: the walk's own trunk and arms, upright in the world and turned to `yaw`, the hips at `x`, `z` along her, and no
/// higher than the legs reach the feet from
pub fn walk(c: &mut Character, a: &Anim, l: &mut Local, clip: usize, s: &Step, at: (f32, f32), ahead: f32, side: f32, yaw: f32, pose: &Pose3, from: &Began) {
    let inner = (side * ahead > 0.0) as usize; // (which foot: 0 left, 1 right. The outer one is the right one with her right side on their right)
    let which = [1 - inner, inner];
    let on = if which[0] == 1 { s.at } else { s.at + 0.5 };
    a.sample(clip, (from.under + on).fract(), l);
    let feet = pose.transform_point(v(at.0, s.y, at.1));
    c.pose_at(a, l, Rotation::from_rotation_y(yaw), feet, feet.y);
    let w = smooth(from.t / EASE);
    // (the trunk and the arms out of how they came over her side: `carry_drawn` as they began)
    if w < 1.0 {
        let hips = c.hips();
        let mut kept = c.from;
        blend(&mut kept, &c.local, w);
        c.local = kept;
        a.fk(&c.local, c.skel, &mut c.pose);
        c.root = hips - Rotation::from_rotation_y(c.yaw) * c.pose.pos[HIPS];
    }
    let p = c.pose.pos;
    let leg = ((p[THIGH_L] - p[SHIN_L]).length() + (p[SHIN_L] - p[FOOT_L]).length()) * 0.965;
    // the hips' joints over the thwarts, as the legs reach: lowest as one foot comes down and the other leaves. Her side is higher than they are, so
    // that is less low as the outer foot comes down on it (0.04 after a quarter of a stride) than as it leaves it (after three)
    let reach = |d: f32| (leg * leg - d * d).max(0.04).sqrt();
    let (fore, aft) = (ANKLE.0 + reach(s.stride * BEFORE), ANKLE.0 + HEEL.0 + reach(s.stride * AFTER - HEEL.1));
    let (onto, off) = ((fore + s.over).min(aft), fore.min(aft + s.over));
    let turn = 2.0 * std::f32::consts::PI * (s.at - 0.29);
    let bob = 0.5 - 0.5 * (2.0 * turn).cos();
    let mut up = ((onto + off) * 0.5 + (onto - off) * 0.5 * turn.cos() + BOB * bob).min(leg + ANKLE.0 + s.over * (0.5 - 0.5 * (2.0 * std::f32::consts::PI * s.at).cos())) - (p[THIGH_L].y + p[THIGH_R].y) * 0.5;
    if w < 1.0 {
        let hips = pose.inverse_transform_point(c.hips());
        up = (from.hips.y - hips.y) * (1.0 - w) + up * w;
    }
    c.root.y += up;
    for k in [0, 1] {
        let j = which[k];
        // (out of the way they stood: the foot that goes first is lifted from there)
        let mut to = from.ankles[j].lerp(s.ankles[k], w);
        if w < 1.0 && !s.down[k] { to.y += LIFT * (std::f32::consts::PI * w).sin() * 0.5; }
        let to = pose.transform_point(to);
        c.foot_to(j == 1, to, 1.0);
    }
    c.touch(3); // (both legs: limbs.rs turns their bones to the knee's own hinge)
}
