//! G3: footwear (§7.10). A shoe is fitted in the flat frame: worn over the body's own foot as it stands in the rest,
//! flat, the heel block (if any) hanging below it to the shoe's ground. A shoe made on a pitched foot is brought to it
//! as a foot would be, by the ball's break (Phase H's alignment): the part behind the ball turned down about the ball
//! until the heel's seat is level with it, the forefoot left as it was, flat under the toes, the turn blended over
//! `BREAK` either side of the ball. Worn, the foot pitches until the shoe stands level, the shoe's forefoot bent back
//! up at the ball by the same angle (`break_ball`: in the street rest, before skinning; the street has no toe joint, so
//! the body's toes, folded onto the foot, go down through the forefoot under the floor, hidden; the editor's full rig
//! turns its toe bones back, Phase I), and the body is lifted onto it.
//!
//! Measured per side, on the shoe (and the body's foot, for the report):
//! - h_heel, the foot's bottom under the heel above the shoe's ground, and s_b, the foot's bottom under the ball above
//!   the sole's bottom straight under it: §7.10's heel height and ball-of-foot sole thickness;
//! - the pitch θ (about +x, the street's, as the pose turns the foot; toes up, negative, for a flat that stands on its
//!   front) at which the shoe's back (behind `HEEL_SHARE` of the heel-to-ball length), turned with the foot, and its
//!   front (in front of `FRONT_SHARE`: the forefoot), carried by the ball without turning, stand level: the lowest of each, turned, at the same height. §7.10's
//!   θ = asin(Δ / L) is this for two points, Δ = h_heel − s_b apart in height and L apart along the pitched foot; a
//!   real shoe stands on the edge of its heel block, on a stiletto's tip, on its toe spring, so the two contacts are
//!   found at the pitch rather than fixed (bisection, `ROCK` steps). The contacts at that pitch are reported.
//!
//! The pose (`lift`): each foot turned by its θ about the lateral axis (plantar flexion) at the ankle, and the hips
//! lifted so the ball's contact stands on the floor: s_b and the ball's drop under the turn. The legs keep their shape,
//! so the knees are as they were. The toes: the street folds the toe bones onto the foot, so they turn with it
//! (inside the shoe, hidden); `toeStiffness` limits the full rig's toe joint in the editor's animation (Phase I).
//!
//! The sole is a rigid group scaled along the foot's length only (`sole_shape`): by (L_t + e) / (L_r + e), L the heel
//! to toe-tip length of the reference foot and the target's, e the sole's own ease over the reference foot, so a shoe
//! keeps its ease on any foot and neither stretches sideways nor shortens into the toes.

use super::super::fit::rigid::Shape;
use super::super::geom::bvh::{Bvh, Hit};
use super::super::geom::vec::*;
use super::sided;

/// the shoe behind this share of the heel-to-ball length is its back (the heel block ends before the arch's middle),
/// and in front of `FRONT_SHARE` its front (the forefoot, from just behind the ball: a stiletto's shank, which hangs
/// under the arch in front of its heel, is neither, so the shoe does not stand on it)
pub const HEEL_SHARE: f32 = 0.55;
pub const FRONT_SHARE: f32 = 0.85;
/// the foot's bottom under the heel is measured this far in front of the heel landmark (the back of the heel), as a
/// share of the heel-to-ball length
pub const HEEL_IN: f32 = 0.15;
/// the rays start this far above the landmark (m)
const ABOVE: f32 = 0.4;
/// the steepest pitch tried (radians: a 15 cm heel on a child's foot), the most the foot turns toes-up (a flat that
/// stands on its front, fitted on a foot whose heel sits higher than the reference's), and the bisection's steps
pub const MAX_PITCH: f32 = 0.9;
pub const MAX_DORSI: f32 = 0.35;
const ROCK: u32 = 32;
/// the ball's break: the half-width (m) over which a shoe's turn goes from the foot's (behind the ball) to none (in
/// front)
pub const BREAK: f32 = 0.015;

/// the share of the foot's turn a point takes, by its distance in front of the ball along the foot (m): 1 behind the
/// break, 0 in front, smooth between
pub fn with_foot(u: f32) -> f32 {
    let t = ((BREAK - u) / (2.0 * BREAK)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// a point turned by `th` about +x through `about`
fn turn_x(p: V3, about: V3, th: f32) -> V3 {
    let (c, s) = (th.cos(), th.sin());
    let (y, z) = (p[1] - about[1], p[2] - about[2]);
    [p[0], about[1] + y * c - z * s, about[2] + y * s + z * c]
}

/// one side's heel
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Heel {
    pub side: i8,
    /// the two contacts at the pitch: the back's (the heel's) and the front's (the forefoot's), as `break_ball` leaves
    /// them in the street rest
    pub heel: V3,
    pub ball: V3,
    /// the shoe's ground (its lowest y on this side)
    pub ground: f32,
    /// §7.10's h_heel and s_b (m), when the body's foot was given; NaN when not
    pub heel_height: f32,
    pub ball_sole: f32,
    /// the front contact above the back's (m), and the distance between them along the foot (m)
    pub rise: f32,
    pub length: f32,
    /// θ (radians about +x: plantar flexion, toes down; negative toes up, for a shoe that stands on its front)
    pub pitch: f32,
}

/// the foot's horizontal axis, heel to toe tip, on a side (unit; and the length)
pub fn axis(lm: &[(String, V3)], side: i8) -> Option<(V3, f32)> {
    let (h, t) = (sided(lm, "heel", side)?, sided(lm, "toeTip", side)?);
    let d = [t[0] - h[0], 0.0, t[2] - h[2]];
    let l = len(d);
    (l > 1e-4).then(|| (scale(d, 1.0 / l), l))
}

/// the lowest crossing of the vertical line through (x, z) with a mesh, from `top` down
fn lowest(bvh: &Bvh, x: f32, z: f32, top: f32, accept: impl Fn(u32) -> bool, hits: &mut Vec<Hit>) -> Option<f32> {
    hits.clear();
    bvh.ray_all([x, top, z], [0.0, -1.0, 0.0], 4.0 * ABOVE, hits);
    hits.iter().filter(|h| accept(h.tri)).map(|h| top - h.t).reduce(f32::min)
}

/// both sides' heels (index 0 the left). `side`: each shoe vertex's (categories::sides); `foot`: the body's skin, to
/// report h_heel and s_b
pub fn measure(shoe: &[f32], tris: &[[u32; 3]], side: &[i8], lm: &[(String, V3)], foot: Option<&Bvh>) -> Result<[Heel; 2], String> {
    let bvh = Bvh::new(shoe, tris);
    let mut hits = Vec::new();
    let mut out = [Heel::default(); 2];
    for (k, s) in [1i8, -1].into_iter().enumerate() {
        let name = if s > 0 { "left" } else { "right" };
        let (ax, _) = axis(lm, s).ok_or("footwear: no heel or toe-tip landmark")?;
        let (hl, bl) = (sided(lm, "heel", s).ok_or("footwear: no heel landmark")?, sided(lm, "ball", s).ok_or("footwear: no ball landmark")?);
        let hb = dot(sub(bl, hl), ax);
        let on = |t: u32| tris[t as usize].iter().all(|&v| side[v as usize] == s);
        let mut ground = f32::INFINITY;
        let mut heel: Option<V3> = None;
        for (v, _) in side.iter().enumerate().take(shoe.len() / 3).filter(|x| *x.1 == s) {
            let p = get(shoe, v);
            ground = ground.min(p[1]);
            if dot(sub(p, hl), ax) < HEEL_SHARE * hb && heel.is_none_or(|h| p[1] < h[1]) {
                heel = Some(p);
            }
        }
        heel.ok_or_else(|| format!("footwear: no {name} shoe behind the arch"))?;
        let by = lowest(&bvh, bl[0], bl[2], bl[1] + ABOVE, on, &mut hits).ok_or_else(|| format!("footwear: nothing of the {name} shoe under the ball"))?;
        // the rocker: the back's lowest and the front's, turned by θ about +x, level
        let back: Vec<V3> = (0..shoe.len() / 3).filter(|&v| side[v] == s).map(|v| get(shoe, v)).filter(|&p| dot(sub(p, hl), ax) < HEEL_SHARE * hb).collect();
        let front: Vec<V3> = (0..shoe.len() / 3).filter(|&v| side[v] == s).map(|v| get(shoe, v)).filter(|&p| dot(sub(p, hl), ax) >= FRONT_SHARE * hb).collect();
        if front.is_empty() {
            return Err(format!("footwear: no {name} shoe in front of the arch"));
        }
        // a point's height with the foot turned by θ: behind the ball turned with it, in front carried by the ball (the
        // shoe bent back at the ball), the break between
        let turned = |p: V3, th: f32| {
            let w = with_foot(dot(sub(p, bl), ax));
            let drop = p[1] - bl[1] + turn_x(bl, [0.0; 3], th)[1];
            w * turn_x(p, [0.0; 3], th)[1] + (1.0 - w) * drop
        };
        let low = |ps: &[V3], th: f32| ps.iter().copied().fold((f32::INFINITY, [0.0f32; 3]), |a, p| { let y = turned(p, th); if y < a.0 { (y, p) } else { a } });
        let gap = |th: f32| low(&back, th).0 - low(&front, th).0;
        // the gap grows with θ (the front comes down): toes down when the back is the lower, toes up when the front is
        let (mut a, mut b) = if gap(0.0) >= 0.0 { (-MAX_DORSI, 0.0f32) } else { (0.0f32, MAX_PITCH) };
        for _ in 0..ROCK {
            let m = 0.5 * (a + b);
            if gap(m) < 0.0 { a = m } else { b = m }
        }
        let pitch = 0.5 * (a + b);
        let bent = |p: V3| turn_x(p, bl, -(1.0 - with_foot(dot(sub(p, bl), ax))) * pitch);
        let (heel, ball) = (bent(low(&back, pitch).1), bent(low(&front, pitch).1));
        let d = sub(ball, heel);
        let rise = d[1];
        let length = dot(d, ax);
        let (mut heel_height, mut ball_sole) = (f32::NAN, f32::NAN);
        if let Some(f) = foot {
            let hp = mad(hl, ax, HEEL_IN * hb);
            if let (Some(fh), Some(fb)) = (lowest(f, hp[0], hp[2], hp[1] + ABOVE, |_| true, &mut hits), lowest(f, bl[0], bl[2], bl[1] + ABOVE, |_| true, &mut hits)) {
                heel_height = fh - ground;
                ball_sole = fb - by;
            }
        }
        out[k] = Heel { side: s, heel, ball, ground, heel_height, ball_sole, rise, length, pitch };
    }
    Ok(out)
}

/// the shoe bent at the balls for the pitches (`pitch`: left, right), in the street rest (`pos` in place; `side` each
/// vertex's; `lm` the street rest's landmarks): each side's forefoot turned back about its ball by its pitch, so that
/// when the foot turns by it the forefoot stands as it was made
pub fn break_ball(pos: &mut [f32], side: &[i8], lm: &[(String, V3)], pitch: [f32; 2]) -> Result<(), String> {
    for (k, s) in [1i8, -1].into_iter().enumerate() {
        let (ax, _) = axis(lm, s).ok_or("footwear: no heel or toe-tip landmark")?;
        let bl = sided(lm, "ball", s).ok_or("footwear: no ball landmark")?;
        for (v, _) in side.iter().enumerate().take(pos.len() / 3).filter(|x| *x.1 == s) {
            let p = get(pos, v);
            set(pos, v, turn_x(p, bl, -(1.0 - with_foot(dot(sub(p, bl), ax))) * pitch[k]));
        }
    }
    Ok(())
}

/// a turn about +x by θ: the foot's plantar flexion (toes down) in the street rest, either side
pub fn pitch_quat(theta: f32) -> crate::pose::Quat {
    crate::pose::qaxis([1.0, 0.0, 0.0], theta)
}

/// a point through a 3 × 4 matrix (by rows)
pub fn apply34(m: &[f32], p: V3) -> V3 {
    [
        m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
        m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
        m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
    ]
}

/// the hips' lift that stands the ball's contacts (in the street rest, `ball` index 0 the left) on `floor`, with the
/// feet posed by `feet` (each foot's 3 × 4 matrix, unlifted): the higher of the two sides' needs, so neither sinks
pub fn lift(feet: [&[f32]; 2], ball: [V3; 2], floor: f32) -> f32 {
    (0..2).map(|k| floor - apply34(feet[k], ball[k])[1]).fold(f32::NEG_INFINITY, f32::max)
}

/// the sole's shape on a target foot: scaled along the reference foot's axis by (L_t + e) / (L_r + e). `members` the
/// sole group's vertices at rest (on the reference foot); returns the shape, the ease e, and both lengths
pub fn sole_shape(rest: &[f32], members: &[u32], ref_lm: &[(String, V3)], target: &[(String, V3)], side: i8) -> Option<(Shape, f32, f32, f32)> {
    let (ax, lr) = axis(ref_lm, side)?;
    let (_, lt) = axis(target, side)?;
    let (mut lo, mut hi) = (f32::INFINITY, f32::NEG_INFINITY);
    for &v in members {
        let u = dot(get(rest, v as usize), ax);
        lo = lo.min(u);
        hi = hi.max(u);
    }
    if members.is_empty() {
        return None;
    }
    let ease = (hi - lo) - lr;
    let s = (lt + ease) / (lr + ease).max(1e-3);
    Some((Shape::Axis { axis: ax, scale: s }, ease, lr, lt))
}

/// a group's extent along an axis (the sole's length)
pub fn extent(pos: &[f32], members: &[u32], ax: V3) -> f32 {
    let (mut lo, mut hi) = (f32::INFINITY, f32::NEG_INFINITY);
    for &v in members {
        let u = dot(get(pos, v as usize), ax);
        lo = lo.min(u);
        hi = hi.max(u);
    }
    hi - lo
}
