//! Those who sit. A seated motion is only the upper body, its hip joints held where they are when the body stands
//! (tools/npc/seat_bake.mjs); the legs are a pose of their own, the same for any motion over them, bent here for each body
//! and each height of seat: two bones to where the foot is, once, at load (rows.rs `write_legs`). The simulation says which
//! pose and how high (`row`), sets the body down so that the feet are on the floor (`joints`), and the shader reads the legs
//! from that one row (src/npc/materials.ts LEGS).
use crate::math::*;
use crate::store::*;

/// what is between the hip joints and what one sits on, in a body of the rig's size (m)
pub const UNDER: f32 = 0.088;
/// the heights of seat the legs are made for (m, over the person's own size): the lowest, the step, how many. A higher seat has
/// the last one's: the feet hang
pub const LOW: f32 = 0.34;
pub const STEP: f32 = 0.02;
pub const HEIGHTS: usize = 13;
/// the tops of the two tables over the hip joints (m; a stool or a chair at the tall one, 0.753 m, and at the low, 0.652): tools/
/// npc/seat_bake.mjs TABLE, where the rig's wrists are laid on them
pub const TABLE: [f32; 2] = [0.26, 0.12];
/// how far behind the hip joints the back of one who sits goes at the shoulders, their clothes counted (m, the rig's size): a
/// clip says which (store.rs LEANS, tools/npc/clips.py leans). Somebody who leans further than their seat has room for sits
/// that much further forward on it, and then leans on its back
pub const BEHIND: [f32; 4] = [0.14, 0.19, 0.23, 0.26];
/// numbers a pose in the file: on the ground, its knees together, the hip joints' height it was taken at, 0; each foot eleven
pub const POSE_F: usize = 4 + 22;

#[derive(Clone, Copy, Debug, Default)]
pub struct Foot {
    /// it stands on the floor (its ankle's height is from there, else from the hip joints)
    pub down: bool,
    /// out to the person's left, up, ahead of the middle of the hip joints
    pub at: V,
    /// the way the knee points
    pub knee: V,
    pub turn: Q,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Pose {
    pub ground: bool,
    /// the knees together: a skirt sits so
    pub narrow: bool,
    /// how high the hip joints were where the pose was taken (m, the rig's size)
    pub from: f32,
    pub feet: [Foot; 2],
}

impl Pose {
    pub fn read(q: &[f32]) -> Pose {
        let foot = |o: usize| Foot { down: q[o] > 0.5, at: [q[o + 1], q[o + 2], q[o + 3]], knee: [q[o + 4], q[o + 5], q[o + 6]], turn: [q[o + 7], q[o + 8], q[o + 9], q[o + 10]] };
        Pose { ground: q[0] > 0.5, narrow: q[1] > 0.5, from: q[2], feet: [foot(4), foot(15)] }
    }
    /// how many rows it has: one a height of seat, or the one on the ground
    pub fn rows(&self) -> usize {
        if self.ground { 1 } else { HEIGHTS }
    }
}

/// which height of seat `high` (m, over the person's size) is drawn as
#[inline]
pub fn step_of(high: f32) -> usize {
    (((high - LOW) / STEP).round().max(0.0) as usize).min(HEIGHTS - 1)
}
/// the hip joints' height over the floor in pose `p` at a seat's `step` (m, over the person's size)
#[inline]
pub fn joints(p: &Pose, step: usize) -> f32 {
    if p.ground { p.from } else { LOW + STEP * step as f32 + UNDER }
}
/// the row of legs of pose `k` at a seat's `step`, from 1 on (0: the clip's own legs)
pub fn row(poses: &[Pose], k: usize, step: usize) -> usize {
    1 + poses[..k].iter().map(|p| p.rows()).sum::<usize>() + if poses[k].ground { 0 } else { step }
}
pub fn rows(poses: &[Pose]) -> usize {
    poses.iter().map(|p| p.rows()).sum()
}

/// the middle of a body's hip joints at rest
#[inline]
pub fn middle(h: &[V; NB]) -> V {
    mul(add(h[11], h[14]), 0.5)
}

/// the turn that takes a bone lying `a` with its front `f` to one lying `b` with its front `g`
fn turned(a: V, f: V, b: V, g: V) -> Q {
    let axes = |d: V, f: V| {
        let y = unit(d, [0.0, -1.0, 0.0]);
        let z = unit(sub(f, mul(y, dot(f, y))), [0.0, 0.0, 1.0]);
        from_axes(cross(y, z), y, z)
    };
    qmul(axes(b, g), qinv(axes(a, f)))
}

/// thigh, shin and foot: where each joint is and how it is turned, the hip at `hip` and the ankle to come to `to`
fn leg(h: &[V; NB], thigh: usize, hip: V, to: V, f: &Foot, sits: bool) -> [(V, Q); 3] {
    let (r1, r2) = (sub(h[thigh + 1], h[thigh]), sub(h[thigh + 2], h[thigh + 1]));
    let (a, b) = (len(r1), len(r2));
    let d = sub(to, hip);
    let l = len(d).clamp((a - b).abs() + 0.02, (a + b) * 0.995);
    let u = unit(d, [0.0, -1.0, 0.0]);
    let pole = unit(sub(f.knee, mul(u, dot(f.knee, u))), [0.0, 0.0, 1.0]);
    let x = (a * a - b * b + l * l) / (2.0 * l);
    let mut knee = add(hip, add(mul(u, x), mul(pole, (a * a - x * x).max(0.0).sqrt())));
    let mut ankle = add(hip, mul(u, l));
    let mut turn = f.turn;
    // (the thigh lies on the seat: where the seat is too high for the feet, the shins hang from its edge and the toes reach down)
    const LIES: f32 = 0.012;
    if sits && f.down && knee[1] < hip[1] - LIES {
        let flat = unit([knee[0] - hip[0], 0.0, knee[2] - hip[2]], [0.0, 0.0, 1.0]);
        let r = (a * a - LIES * LIES).sqrt();
        knee = [hip[0] + flat[0] * r, hip[1] - LIES, hip[2] + flat[2] * r];
        ankle = add(knee, mul(unit(sub(to, knee), [0.0, -1.0, 0.0]), b));
        let gap = (ankle[1] - to[1]).max(0.0);
        let by = (gap / 0.17).min(0.64).asin() * 0.5;
        turn = qmul(turn, [by.sin(), 0.0, 0.0, by.cos()]);
    }
    let front = [0.0, 0.0, 1.0];
    [(hip, turned(r1, front, sub(knee, hip), pole)), (knee, turned(r2, front, sub(ankle, knee), pole)), (ankle, turn)]
}

/// Pose `p` at a seat's `step` in the body whose joints are `h` (`rig`: the rig's, whose size the pose is told in): the left
/// thigh, shin and foot and the right, each its joint's place in the body's standing frame and its turn
pub fn legs(p: &Pose, step: usize, rig: &[V; NB], h: &[V; NB]) -> [(V, Q); 6] {
    let long = |h: &[V; NB]| len(sub(h[12], h[11])) + len(sub(h[13], h[12]));
    let k = long(h) / long(rig);
    // (one leg of a body `k` times as long as the rig's, its hip joints `high` over the floor)
    let one = |h: &[V; NB], k: f32, high: f32, s: usize, lift: f32| {
        let (m, f) = (middle(h), &p.feet[s]);
        let y = if f.down { m[1] - high + f.at[1] + h[FOOT_L][1] - rig[FOOT_L][1] } else { m[1] + f.at[1] * k + lift };
        leg(h, 11 + 3 * s, h[11 + 3 * s], [m[0] + f.at[0] * k, y, m[2] + f.at[2] * k], f, !p.ground)
    };
    let high = joints(p, step);
    let (l, r) = (one(h, k, high, 0, 0.0), one(h, k, high, 1, 0.0));
    // (a leg over the other goes up and down with the knee under it)
    let (down, up) = match (p.feet[0].down, p.feet[1].down) {
        (true, false) => (0, 1),
        (false, true) => (1, 0),
        _ => return [l[0], l[1], l[2], r[0], r[1], r[2]],
    };
    let under = one(rig, 1.0, p.from, down, 0.0)[1].0[1] - middle(rig)[1];
    let here = [&l, &r][down][1].0[1] - middle(h)[1];
    let moved = one(h, k, high, up, here - under * k);
    let (l, r) = if up == 0 { (moved, r) } else { (l, moved) };
    [l[0], l[1], l[2], r[0], r[1], r[2]]
}
