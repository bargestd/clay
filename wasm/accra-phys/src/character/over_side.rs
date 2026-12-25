//! Into an open craft from the water, once the climb (edge.rs) has one leg over her side: that foot goes down on what she is trodden on, a hand still on her
//! rail; the hips follow it in, low; the other leg comes over behind them. In a canoe with thwarts from end to end and in the fishing boat they are on their
//! feet then, and craft_ride.rs walks them on. In a dugout they stay down, a hand on each of her sides, go along her to the seat a step at a time, and sit
//! (docs/worklog/swim-session.md). Seen on 25 Dec 2026 without it: they stood upright on the water beside her and went in through her side.
//! All in her own axes (x ahead, y up, z to her right).
//!
//! Cost: a few sums a step for the one who gets in, for two to four seconds.
use super::astride::through;
use super::swim::smooth;
use super::*;
use accra_sea::craft_table::{tread, Kind, Seat, Section};

/// until both feet are in her (s); then: until they stand, a step along her, sitting down
const OVER: f32 = 1.3;
const RISES: f32 = 0.35;
const STEP: f32 = 0.34;
const SITS: f32 = 0.45;
/// how far a step takes them along her (m)
const GOES: f32 = 0.31;
/// an ankle over its sole and behind the middle of it; the wrist over a rail the hand lies on
const ANKLE: [f32; 2] = [0.08, 0.05];
const WRIST: f32 = 0.08;
/// a leg's half thickness; how little of it in her side is not worth a turn of the knee
const LEG: f32 = 0.05;
const CLEAR: f32 = 0.012;
/// how fast a knee turns (rad/s) and a foot is lifted out of its way (m/s)
const ROUND: f32 = 13.0;
const LIFTS: f32 = 2.2;
/// the hips over what they stand on: down low, on their feet, sat (over the seat's top)
const LOW: f32 = 0.60;
const TALL: f32 = 0.93;
const SAT: f32 = 0.1;
/// how far in from her rail they come down, where she is broad enough (m)
const IN: f32 = 0.45;
/// from when to when (s) the foot that is over already goes down; the other comes up and over; the trailing hand lets go of the rail; they turn to their seat
const FIRST: [f32; 2] = [0.0, 0.42];
const OTHER: [f32; 2] = [0.28, 1.08];
const LETS_GO: [f32; 2] = [0.86, 1.10];
const TURNS: [f32; 2] = [0.95, 1.55];

fn part(t: f32, by: [f32; 2]) -> f32 {
    smooth((t - by[0]) / (by[1] - by[0]))
}

/// how they came (her axes): the hips, the ankles and wrists (left, right, left, right), which way they faced, where they come down
#[derive(Clone, Copy, Debug)]
pub struct Came {
    /// what she is (craft_table.rs)
    pub kind: u32,
    pub hips: Vector,
    pub limbs: [Vector; 4],
    pub faces: f32,
    pub land: Vector,
    /// they stay on their feet; else they go on to the seat
    pub stands: bool,
    pub legs: [Leg; 2],
}
/// a leg on its way over her rail: how far its knee is turned from where it would be (rad), how much higher its foot goes than its way (m), and which way
/// from the line between hip and foot it would be (her axes)
#[derive(Clone, Copy, Default, Debug)]
pub struct Leg {
    turn: f32,
    lift: f32,
    knee: Vector,
}

/// how high one stands at (x, z) in her, a shoe's half width clear of her side: a thwart, the net's heap, her boards
fn floor(kind: u32, x: f32, z: f32) -> f32 {
    tread(kind, x, z.abs() + 0.05)
}

/// how far along her a thwart is looked for to come down on (m); how much of that way a foot of height is worth: they walk on from there on her thwarts
const LOOKS: f32 = 1.08;
const EVEN: f32 = 5.0;
/// half a foot's way between their ankles, along her: both on one thwart, 18 cm broad in the 14 m canoe (the shoes lie across it)
const FEET: f32 = 0.06;

/// Where they come down who go over her side at `x` (z: which side), to be about as high as `on`: on the nearest thwart where they walk on along her
/// thwarts, on her boards clear of a thwart and the net where they sit down in her: whatever bears both feet alike
pub fn lands(kind: u32, k: &Kind, x: f32, side: f32, on: f32) -> Vector {
    let x = x.clamp(-k.long * 0.38, k.long * 0.38);
    let to = |x: f32| {
        let z = side * (k.section(x).half - IN).max(0.0);
        Vector::new(x, floor(kind, x, z), z)
    };
    let mut best = (f32::MAX, to(x));
    for i in 0..=36 {
        for s in [1.0f32, -1.0] {
            let d = i as f32 * (LOOKS / 36.0);
            let p = to(x + s * d);
            let (a, b) = (floor(kind, p.x - FEET, p.z), floor(kind, p.x + FEET, p.z));
            let cost = d + EVEN * (p.y - on).abs() + 8.0 * (a - b).abs();
            if cost < best.0 {
                best = (cost, p);
            }
        }
    }
    best.1
}
fn steps(from: f32, to: f32) -> usize {
    (((to - from).abs() / GOES).ceil() as usize).max(2)
}
/// how long the whole of it takes (s)
pub fn long(land: Vector, stands: bool, seat: &Seat) -> f32 {
    OVER + if stands { RISES } else { steps(land.x, seat.at[0]) as f32 * STEP + SITS }
}

/// A limb that goes a step at a time: `u` how many steps are gone, of `n`; it takes those of its own `turn` (0: the first, 1: the second), each to `place`
/// (how far along the whole way it is, 0 .. 1)
fn stepped(from: Vector, u: f32, n: usize, turn: usize, lift: f32, place: impl Fn(f32) -> Vector) -> Vector {
    let mut p = from;
    for i in (turn..n).step_by(2) {
        let w = u - i as f32;
        if w <= 0.0 {
            break;
        }
        let to = place(if i + 2 >= n { 1.0 } else { (i as f32 + 1.5) / n as f32 });
        p += (to - p) * smooth(w);
        p.y += (w.min(1.0) * std::f32::consts::PI).sin() * lift;
    }
    p
}

/// her sections along a leg's reach, worked out once a step: between them she runs straight (within 5 mm on a canoe, 25 on the
/// fishing boat, whose hull is measured cuts)
struct Side<'a> {
    k: &'a Kind,
    side: f32,
    from: f32,
    cut: [Section; CUTS],
}
const CUTS: usize = 7;
/// how far a foot or a knee gets along her from the hip, either way (m)
const REACH: f32 = 0.96;
impl<'a> Side<'a> {
    fn new(k: &'a Kind, side: f32, x: f32) -> Side<'a> {
        let from = x - REACH;
        Side { k, side, from, cut: std::array::from_fn(|i| k.section(from + i as f32 * (2.0 * REACH / (CUTS - 1) as f32))) }
    }
    fn at(&self, x: f32) -> Section {
        let u = ((x - self.from) * ((CUTS - 1) as f32 / (2.0 * REACH))).clamp(0.0, (CUTS - 1) as f32 - 1.0e-3);
        let (i, f) = (u as usize, u.fract());
        let (a, b) = (&self.cut[i], &self.cut[i + 1]);
        let mix = |a: f32, b: f32| a + (b - a) * f;
        Section { x, half: mix(a.half, b.half), keel: mix(a.keel, b.keel), side: mix(a.side, b.side) }
    }
    /// how far a place is out of her, from her side at its own height (she is round under it), and how far under her rail
    fn off(&self, p: Vector) -> [f32; 2] {
        let (k, s) = (self.k, self.at(p.x));
        // (a boat goes straight up from where she is widest; `half_at` draws her in over it, as a jet ski is)
        [p.z * self.side - if p.y >= s.side || (k.open && k.rail > 0.0 && p.y >= k.rail) { s.half } else if p.y <= s.keel { 0.0 } else { k.half_at(&s, p.y) }, s.side + LEG - p.y]
    }
}
/// how far a leg (hip, knee, ankle) goes through her side: how far it would have to move to be clear of it, up over her rail, or its lower part in, or its
/// upper part out
fn through_her(her: &Side, leg: [Vector; 3]) -> f32 {
    const N: usize = 9;
    let q: [[f32; 2]; 2 * N + 1] = std::array::from_fn(|i| {
        let (a, b, f) = if i < N { (leg[0], leg[1], i as f32 / N as f32) } else { (leg[1], leg[2], (i - N) as f32 / N as f32) };
        her.off(a + (b - a) * f)
    });
    let mut most = 0.0f32;
    for i in 1..q.len() {
        let ([a, u], [b, v]) = (q[i - 1], q[i]);
        if a * b >= 0.0 {
            continue;
        }
        let deep = u + (v - u) * (a / (a - b));
        let far = |o: &mut dyn Iterator<Item = &[f32; 2]>, s: f32| o.take_while(|q| q[0] * s > 0.0 && q[1] > 0.0).fold(0.0f32, |m, q| m.max(q[0].abs()));
        most = most.max(deep.min(far(&mut q[i..].iter(), b)).min(far(&mut q[..i].iter().rev(), a)));
    }
    most
}

impl Character {
    /// One foot to `foot` (her axes), the knee as near to `pole` as leaves the leg clear of her side, and the foot higher where no knee does; `w`: how much
    /// of the knee's way is theirs yet; `out`: away from the other leg
    #[allow(clippy::too_many_arguments)]
    fn leg_over(&mut self, right: bool, k: &Kind, side: f32, pose: &Pose3, foot: Vector, pole: Vector, out: Vector, bend: f32, w: f32, held: &mut Leg) {
        let chain = if right { [THIGH_R, SHIN_R, FOOT_R] } else { [THIGH_L, SHIN_L, FOOT_L] };
        let about = Rotation::from_rotation_y(self.yaw);
        let [a, b, c] = chain.map(|b| self.pose.pos[b]);
        let (th, sh) = ((b - a).length(), (c - b).length());
        let hip = pose.inverse_transform_point(self.root + about * a);
        let her = Side::new(k, side, hip.x);
        let Leg { turn: was, lift, knee } = *held;
        let (mut turn, mut up) = (0.0f32, 0.0f32);
        let place = |up: f32| foot + Vector::new(0.0, up, side * 0.4 * up);
        // (where the knee would be, no faster than a leg goes: where the leg points along `pole`, that is on the other side at once)
        let off = |v: Vector, u: Vector| v - u * v.dot(u);
        let u = (place(lift) - hip).normalize_or(Vector::NEG_Y);
        let (to, from) = (off(pole, u).normalize_or(u.any_orthonormal_vector()), off(knee, u));
        let pole = if from.length() < 0.2 { to } else {
            let from = from.normalize();
            let round = |to: Vector| u.dot(from.cross(to)).atan2(from.dot(to));
            let mut far = round(to);
            // (near half a turn: by the outside, never back and forth between both ways)
            if far.abs() > 2.0 { far = far.abs().copysign(round(out)); }
            let far = far.clamp(-ROUND * DT, ROUND * DT);
            from * far.cos() + u.cross(from) * far.sin()
        };
        // (the knee's circle about the line from the hip to the foot, from there)
        let circle = |foot: Vector| {
            let line = foot - hip;
            let d = line.length().clamp((th - sh).abs() + 0.01, th + sh - 0.004);
            let u = line.normalize_or(Vector::NEG_Y);
            let along = (th * th - sh * sh + d * d) / (2.0 * d);
            let high = (th * th - along * along).max(0.0).sqrt();
            let x = (pole - u * pole.dot(u)).normalize_or(u.any_orthonormal_vector());
            let y = u.cross(x);
            (hip + u * along, x, y, high, hip + u * d)
        };
        for _ in 0..6 {
            let (mid, x, y, high, end) = circle(place(up));
            let bad = |f: f32| through_her(&her, [hip, mid + (x * f.cos() + y * f.sin()) * high, end]);
            const TURN: f32 = 0.2;
            let mut best = (bad(0.0), 0.0f32);
            if best.0 > CLEAR {
                // (round the way it is turned already first)
                let s = if was < 0.0 { -TURN } else { TURN };
                'all: for i in 1..=10 {
                    for f in [i as f32 * s, -(i as f32) * s] {
                        let v = bad(f);
                        if v < best.0 - 0.004 { best = (v, f); }
                        if v <= CLEAR {
                            // (no further round than it has to go)
                            let (mut lo, mut hi) = (f - f.signum() * TURN, f);
                            for _ in 0..4 { let m = (lo + hi) * 0.5; if bad(m) <= CLEAR { hi = m } else { lo = m } }
                            best = (0.0, hi);
                            break 'all;
                        }
                    }
                }
            }
            turn = best.1;
            if best.0 <= CLEAR || up > 0.7 { break; }
            up += best.0 + 0.015;
        }
        // (no faster than a leg goes)
        let up = lift + (up - lift).clamp(-LIFTS * DT, LIFTS * DT);
        let foot = place(up);
        let (_, x, y, ..) = circle(foot);
        let turn = was + (turn - was).clamp(-ROUND * DT, ROUND * DT);
        *held = Leg { turn, lift: up, knee: pole };
        self.foot_to(right, pose.transform_point(foot), bend);
        if bend > 0.0 { self.touch(1 << right as u8); }
        self.knee_to(right, pose.rotation * (x * turn.cos() + y * turn.sin()), w);
    }
    /// `t` s into it, in the craft `k` that lies at `pose`. `hands`: where they are at rest once they sit there
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn over_side(&mut self, anim: &Anim, g: &Gaits, sit: &Local, k: &Kind, seat: &Seat, pose: &Pose3, came: &mut Came, t: f32, hands: [Vector; 2]) {
        let v = |p: [f32; 3]| Vector::new(p[0], p[1], p[2]);
        let (land, side) = (came.land, if came.hips.z < 0.0 { -1.0f32 } else { 1.0 });
        let rail = k.section(land.x);
        // (over her rail, out from it)
        let by = |x: f32, up: f32, out: f32| Vector::new(x, rail.side + up, side * (rail.half + out));
        // ---- the hips: in over the rail as low as the leg that goes down needs, onto it, then between both feet
        let stand = land.y - rail.side;
        let inner = land.z * side - rail.half;
        let at = came.hips;
        let mid = Vector::new(land.x, land.y + LOW, land.z);
        let x = |w: f32| at.x + (land.x - at.x) * w;
        let first = (stand + LOW).min(at.y - rail.side + 0.04).max(0.20);
        let second = (stand + LOW + 0.02).max((stand + 0.86).min(-0.15));
        let mut hips = through(&[(0.0, at), (0.30, by(x(0.3), first, (at.z * side - rail.half).min(-0.04))), (0.66, by(x(0.7), second, inner * 0.72)), (OVER, mid)], t);
        // ---- the feet, down where they end: a little apart along her, the first a little further in
        let lead = (came.limbs[1].z * side < came.limbs[0].z * side) as usize;
        // (both on one narrow thwart: one further in than the other instead)
        let narrow = came.stands && (tread(came.kind, land.x + 0.11, land.z) - tread(came.kind, land.x - 0.11, land.z)).abs().max((tread(came.kind, land.x + 0.11, land.z) - land.y).abs()) > 0.05;
        let (stance, spread) = if narrow { (FEET, 0.1) } else { (0.11, 0.05) };
        let apart = |j: usize| (came.limbs[j].x - came.limbs[1 - j].x).signum() * stance;
        // (each foot as high as she is under it, a net's slope and all; on the edge of a thwart they stay on, as high as the thwart)
        let sole = |p: Vector| {
            let y = floor(came.kind, p.x, p.z);
            Vector::new(p.x, if came.stands && (y - land.y).abs() > 0.22 { land.y } else { y } + ANKLE[0], p.z)
        };
        let downs = [0usize, 1].map(|j| sole(land + Vector::new(apart(j), 0.0, side * if j == lead { -spread } else { spread })));
        let mut feet = came.limbs;
        {
            let (f, to) = (came.limbs[lead], downs[lead]);
            // (inside her first, then down)
            let w = (t - FIRST[0]) / (FIRST[1] - FIRST[0]);
            feet[lead] = Vector::new(f.x + (to.x - f.x) * smooth(w), f.y + (to.y - f.y) * smooth((w - 0.15) / 0.85), f.z + (to.z - f.z) * smooth(w / 0.7));
            let (j, f) = (1 - lead, came.limbs[1 - lead]);
            let (a, b) = (OTHER[0], OTHER[1] - OTHER[0]);
            let up = 0.15;
            feet[j] = through(&[(a, f), (a + 0.36 * b, by(f.x, up - 0.04, 0.13)), (a + 0.56 * b, by((f.x + downs[j].x) * 0.5, up, -0.02)), (a + 0.76 * b, by(downs[j].x, up - 0.05, (inner * 0.6).max(-0.2))), (a + b, downs[j])], t);
        }
        // ---- on from there
        let u = (t - OVER) / STEP;
        let n = steps(land.x, seat.at[0]);
        let sat = part(t, [OVER + n as f32 * STEP - 0.12, OVER + n as f32 * STEP + SITS]);
        let (mut bend, mut into, mut faces, mut lean);
        let turned = if came.stands { 0.0 } else { part(t, TURNS) };
        let d = (seat.faces - came.faces + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
        faces = came.faces + d * turned;
        lean = 0.95 - 0.25 * part(t, [0.2, 0.7]);
        into = 0.45 * part(t, [0.0, 0.5]);
        bend = 1.0;
        if came.stands {
            let up = part(t, [OVER - 0.45, OVER + RISES]);
            hips = hips.lerp(land + pose.rotation.inverse() * Vector::Y * TALL, up);
            lean *= 1.0 - up;
            into *= 1.0 - up;
            // (the last of it is the stance they stand in on her deck)
            bend = 1.0 - part(t, [OVER + 0.02, OVER + RISES]);
        } else if u > 0.0 {
            let end = v(seat.at) + Vector::Y * SAT;
            let f = (u / n as f32).min(1.0);
            let f = (f + smooth(f)) * 0.5;
            hips = Vector::new(land.x + (end.x - land.x) * f, mid.y + (land.y.max(end.y - 0.35) + LOW - mid.y) * f, land.z + (end.z - land.z) * f);
            hips = hips.lerp(end, sat);
            lean += (0.12 - lean) * sat;
            into += (1.0 - into) * sat;
            for j in [0, 1] {
                let to = v(seat.feet[j]) + Vector::new(-ANKLE[1] * seat.faces.cos(), ANKLE[0], -ANKLE[1] * seat.faces.sin());
                let place = |f: f32| {
                    let (x, w) = (land.x + (seat.at[0] - land.x) * f, smooth((f - 0.55) / 0.45));
                    let x = x + 0.05;
                    // (as high as she is under that foot; at the seat, where the seat has it)
                    let p = sole(Vector::new(x + (to.x - x) * w, 0.0, to.z));
                    if w > 0.99 { to } else { p }
                };
                // (over a thwart that is in the way)
                let over = k.seats.iter().any(|s| s.at[0] > land.x.min(seat.at[0]) + 0.1 && s.at[0] < land.x.max(seat.at[0]) - 0.1 || (s.at[0] - land.x) * (to.x - s.at[0]) > 0.0 && s.at[0] == seat.at[0]);
                feet[j] = stepped(downs[j], u, n, (j == lead) as usize, if over { 0.36 } else { 0.07 }, place);
            }
        }
        faces = (faces + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
        // ---- the hands: the trailing one on the rail till the hips are past it; the other ahead, in a dugout on her far side
        let (ahead, right) = (Vector::new(faces.cos(), 0.0, faces.sin()), Vector::new(-faces.sin(), 0.0, faces.cos()));
        let dugout = rail.half < 0.6;
        let mut hold = [Vector::ZERO; 2];
        let mut held = [0.0f32; 2];
        for j in [0, 1] {
            let was = came.limbs[2 + j];
            if came.stands || !dugout {
                hold[j] = was;
                held[j] = if j == lead { 1.0 - part(t, [0.0, 0.3]) } else { 1.0 - part(t, LETS_GO) };
                continue;
            }
            // (which of her sides is this hand's once they have turned; until then the leading hand is on the far one, the other where it held on)
            let own = if j == 0 { -1.0 } else { 1.0 } * seat.faces.cos().signum();
            let on = |x: f32, s: f32| { let q = k.section(x); Vector::new(x, q.side + WRIST, s * (q.half - 0.03)) };
            let far = on(land.x + (was.x - land.x) * 0.6, -side);
            let mut p = if j == lead { was.lerp(far, part(t, [0.02, 0.36])) } else { was };
            p.y += if j == lead { (part(t, [0.02, 0.36]) * std::f32::consts::PI).sin() * 0.08 } else { 0.0 };
            let w = part(t, if j == lead { [1.05, 1.35] } else { [0.92, 1.22] });
            let ready = on(land.x + 0.2, own);
            p = p.lerp(ready, w) + Vector::Y * ((w * std::f32::consts::PI).sin() * 0.1);
            if u > 0.0 {
                p = stepped(ready, u, n, (j != lead) as usize, 0.05, |f| on(land.x + (seat.at[0] - land.x) * f + 0.22, own));
                p = p.lerp(hands[j], sat);
            }
            (hold[j], held[j]) = (p, 1.0);
        }
        // ---- drawn: upright in the world while they are on their feet, with her once they sit
        let q = pose.rotation;
        // (their knees from where they were drawn last, whoever brought them here: taken from the clip, one was on its other side at once)
        for (j, [a, b]) in [[THIGH_L, SHIN_L], [THIGH_R, SHIN_R]].into_iter().enumerate() {
            if came.legs[j].knee == Vector::ZERO {
                came.legs[j].knee = q.inverse() * (Rotation::from_rotation_y(self.yaw) * (self.pose.pos[b] - self.pose.pos[a]));
            }
        }
        let at = |p: Vector| pose.transform_point(p);
        let f = q * ahead;
        let upright = Rotation::from_rotation_y(f.x.atan2(f.z));
        let hers = q * Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2 - faces);
        let turn = upright.slerp(hers, sat);
        self.ride(anim, g, sit, lean, [(HIPS, 0.35), (SPINE, 0.4), (CHEST, 0.25)], 0.7, at(hips), turn, into.clamp(0.001, 0.999), f.x.atan2(f.z));
        self.ease_kept(anim, at(hips), t / 1.4);
        for j in [0, 1] {
            // (they bend to what is ahead of them, not back to what they have passed)
            let by = held[j] * smooth(((hold[j] - hips).dot(ahead) + 0.1) / 0.25) * (1.0 - sat);
            if by > 0.0 {
                crate::craft_ride::lean_to(self, j == 1, at(hold[j]), 0.8 * by);
            }
        }
        for j in [0, 1] {
            let out = if j == 1 { right } else { -right };
            // (the leg that comes over behind them: its knee out to the side)
            let aside = if j != lead { part(t, OTHER) * (1.0 - part(t, [OTHER[1] - 0.1, OTHER[1] + 0.3])) } else { 0.0 };
            self.leg_over(j == 1, k, side, pose, feet[j], ahead * (1.0 - 0.6 * aside) + out * (0.35 + 0.6 * aside) + Vector::Y * 0.3, out, bend, bend * (1.0 - sat), &mut came.legs[j]);
            self.reach(j == 1, at(hold[j]), held[j]);
            if held[j] > 0.0 { self.touch(4 << j); }
            self.elbow_to(j == 1, q * (ahead * -0.3 - Vector::Y * 0.6 + out * 0.8), held[j] * (1.0 - sat));
            // (its fingers on the way the arm reaches out; straight under them, the way they face)
            let from = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[if j == 1 { UARM_R } else { UARM_L }];
            if held[j] > 0.0 { self.palm(j == 1, at(hold[j]), (at(hold[j]) - from).with_y(0.0) + f.with_y(0.0) * 0.2, held[j] * (1.0 - sat)); }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a hull taken straight between the places she is worked out at is hers, where anyone climbs in
    #[test]
    fn straight_between() {
        for kind in [0u32, 5, 6, 7, 8] {
            let k = accra_sea::craft_table::kind(kind).unwrap();
            let mut most = 0.0f32;
            for i in -30..=30 {
                let hip = (k.long * 0.44 - 0.7) * i as f32 / 30.0;
                let her = Side::new(k, 1.0, hip);
                for j in -10..=10 {
                    let x = hip + 0.7 * j as f32 / 10.0;
                    let (a, b) = (her.at(x), k.section(x));
                    most = most.max((a.half - b.half).abs()).max((a.side - b.side).abs()).max((a.keel - b.keel).abs());
                }
            }
            println!("{}: {:.1} mm", k.name, most * 1000.0);
            assert!(most < if kind == 8 { 0.026 } else { 0.005 }, "{} {most}", k.name);
        }
    }
}
