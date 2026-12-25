// How the arms and legs of the player are turned about their own length once hands and feet have been put on something: up over
// a canoe's side, astride a jet ski, onto a jetty or a rock. The two-bone IK (anim.rs leg_ik) puts the joints where they belong
// and leaves each bone's turn about its own length to the shortest way there, which is nobody's: a knee sent round to the far
// side came with its shin back to front against its thigh, and half round from one step to the next, and a shin that far round
// between two of the page's snapshots is drawn as thin as a string (draw.ts goes straight from one's matrices to the next's).
//
// So, last of all in a step, for each limb that something was done to (`touched`): its two bones turned to its joint's own
// hinge (a knee and an elbow bend one way only), what the foot or the hand is turned against that shared as an arm shares it
// (most in the forearm) and held to how far an ankle and a wrist go; and none of it faster than a limb rolls. The joints stay
// where they are. For the player only; nothing at all while nobody has touched a limb for EASE seconds but twelve turns kept.
//
// Cost: nothing allocated; four limbs of some thirty quaternion products: 1.05 µs a step while a limb is looked after, 0.04 µs otherwise
// (native, timed over 176,000 steps of examples/swim.rs "waves", 25 Dec 2026).
use super::*;
use rapier3d::math::Mat3;

pub(crate) const LIMBS: [[usize; 3]; 4] = [[THIGH_L, SHIN_L, FOOT_L], [THIGH_R, SHIN_R, FOOT_R], [UARM_L, FARM_L, HAND_L], [UARM_R, FARM_R, HAND_R]];
/// once nothing has been done to a limb it goes on turning no faster than ROLL for this long (s), back to its clip's own
const EASE: f32 = 0.5;
/// how fast a limb rolls about its own length, and a hand or a foot turns (rad/s): the page draws every other step and goes straight from
/// one to the next, so that a bone that has turned 50 degrees meanwhile is drawn 9 % thinner halfway
const ROLL: f32 = 28.0;
const TURN: f32 = 14.0;
/// and its lower bone, which has to catch up with the upper one
const LOWER: f32 = 32.0;
/// and how fast its bones swing (rad/s): a hand on its way to a rail that a sea has put behind their shoulder goes round it, not through
const SWING: f32 = 18.0;
/// a leg's: looser, for a foot is to be where it was put; only one that crosses close under the hip in a step is held to it
const STRIDE: f32 = 27.0;
/// a bone within this of where it was to be has caught up (the cosine of 0.8 degrees)
const CAUGHT: f32 = 0.9999;
/// how much of the joint's plane before a limb that is all but straight keeps: there is no plane to read off it
const STRAIGHT: f32 = 0.12;
/// how far a foot turns against its shin, about the shin; a forearm against its upper arm, and a hand against its forearm (rad)
const ANKLE: f32 = 0.6;
const FOREARM: f32 = 1.35;
const WRIST: f32 = 0.7;
/// a hand turned further than this against its elbow's hinge is taken to be turned the other way
const ROUND: f32 = 3.5;
/// and how far they bend against it
const FLEX: f32 = 1.05;

#[derive(Clone, Copy)]
pub struct Limbs {
    /// the limbs something was done to this step (bits, as LIMBS)
    pub(crate) touched: u8,
    /// how long each still eases (s)
    left: [f32; 4],
    /// its three bones as they were last against the trunk (chest, hips), and how far the hand or foot was turned against the hinge then
    was: [[Rotation; 3]; 4],
    twist: [f32; 4],
    /// the limbs that had not caught up with where they were to be (bits)
    late: u8,
    kept: bool,
}

impl Limbs {
    pub fn new() -> Self {
        Limbs { touched: 0, left: [0.0; 4], was: [[Rotation::IDENTITY; 3]; 4], twist: [0.0; 4], late: 0, kept: false }
    }
}

/// the turn that lays `u` along `d`, and `r` (square to `u`) as near `n` as goes with that
fn laid(u: Vector, r: Vector, d: Vector, n: Vector) -> Option<Rotation> {
    let n = (n - d * n.dot(d)).try_normalize()?;
    Some(Rotation::from_mat3(&(Mat3::from_cols(d, n, d.cross(n)) * Mat3::from_cols(u, r, u.cross(r)).transpose())).normalize())
}
/// how far `q` turns about `d` (-PI .. PI)
fn about(q: Rotation, d: Vector) -> f32 {
    let a = 2.0 * Vector::new(q.x, q.y, q.z).dot(d).atan2(q.w);
    near(a, 0.0)
}
/// `a` and any number of whole turns: the one nearest `to`
fn near(a: f32, to: f32) -> f32 {
    to + (a - to + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}

/// `q`, held to FLEX
fn bent(q: Rotation) -> Rotation {
    let q = if q.w < 0.0 { -q } else { q };
    let far = 2.0 * q.w.min(1.0).acos();
    if far > FLEX { Rotation::IDENTITY.slerp(q, FLEX / far).normalize() } else { q }
}

impl Character {
    /// something was done to these limbs this step (bits, as LIMBS)
    pub(crate) fn touch(&mut self, limbs: u8) {
        self.limbs.touched |= limbs;
    }

    /// The last thing done to the pose in a step
    pub(crate) fn turn_limbs(&mut self, anim: &Anim) {
        let mut l = self.limbs;
        let h = &anim.heads[self.skel.min(anim.heads.len() - 1)];
        for (i, [a, b, c]) in LIMBS.into_iter().enumerate() {
            let touched = l.touched & (1 << i) != 0;
            // (let go of only once it has caught up: a leg let go of behind its foot was with it in one step, 12 m/s)
            l.left[i] = if touched { EASE } else { (l.left[i] - DT).max(if l.late & (1 << i) != 0 { DT } else { 0.0 }) };
            l.late &= !(1 << i);
            // (as the trunk has it, which carries its limbs with it however it turns: one who turned to a boat had arms that lagged behind)
            let turn = self.pose.rot[if i >= 2 { CHEST } else { HIPS }].inverse();
            let mut now = [a, b, c].map(|k| turn * self.pose.rot[k]);
            if l.left[i] > 0.0 && l.kept && matches!(self.state, State::Animated | State::Seated) {
                let arm = i >= 2;
                let (u1, u2) = ((h[b] - h[a]).normalize(), (h[c] - h[b]).normalize());
                // (a knee folds back and an elbow forward: about opposite ways of the body's own side to side)
                let hinge = if arm { Vector::NEG_X } else { Vector::X };
                let (r1, r2) = ((hinge - u1 * hinge.dot(u1)).normalize(), (hinge - u2 * hinge.dot(u2)).normalize());
                let p = &mut self.pose.pos;
                // (its joint round the line from its root to its end first, no faster than SWING: a knee that was to be on the other side at once
                // swings there, and the foot stays where it stands)
                let line = (p[c] - p[a]).normalize_or(Vector::NEG_Y);
                let off = |v: Vector| v - line * v.dot(line);
                let (from, to) = (off(turn.inverse() * (l.was[i][0] * u1)), off(p[b] - p[a]));
                if from.length() > 0.1 && to.length() > 0.01 {
                    let by = line.dot(from.cross(to)).atan2(from.dot(to));
                    let most = SWING * DT * (p[b] - p[a]).length() / to.length();
                    if by.abs() > most {
                        p[b] = p[a] + (p[b] - p[a] - to) + Rotation::from_axis_angle(line, most * by.signum()) * from.normalize() * to.length();
                    }
                }
                let (o1, o2) = (p[b] - p[a], p[c] - p[b]);
                let swing = if arm { SWING } else { STRIDE };
                let swung = |q: Rotation, u: Vector, d: Vector| {
                    let was = (q * u).normalize();
                    let far = was.dot(d).clamp(-1.0, 1.0).acos();
                    if far > swing * DT { (Rotation::IDENTITY.slerp(Rotation::from_rotation_arc(was, d), swing * DT / far) * was).normalize() } else { d }
                };
                let (d1, d2) = (swung(l.was[i][0], u1, turn * o1.normalize_or(u1)), swung(l.was[i][1], u2, turn * o2.normalize_or(u2)));
                if d1.dot(turn * o1.normalize_or(u1)) < CAUGHT || d2.dot(turn * o2.normalize_or(u2)) < CAUGHT {
                    l.late |= 1 << i;
                }
                p[b] = p[a] + turn.inverse() * d1 * o1.length();
                p[c] = p[b] + turn.inverse() * d2 * o2.length();
                if c == HAND_R {
                    // (the phone's bone rides the right hand)
                    p[PROP] = p[c];
                }
                // the bones before, brought to where they lie now the shortest way
                let brought = [(l.was[i][0], u1, d1), (l.was[i][1], u2, d2)].map(|(q, u, d)| (Rotation::from_rotation_arc((q * u).normalize(), d) * q).normalize());
                if touched {
                    let n = d1.cross(d2) + (brought[0] * r1) * STRAIGHT;
                    if let (Some(q1), Some(q2)) = (laid(u1, r1, d1, n), laid(u2, r2, d2, n)) {
                        let rel = q2.inverse() * now[2];
                        // (past half round it is the other way about, a little late so that it does not go to and fro there)
                        let by = near(about(rel, u2), l.twist[i]);
                        let by = if by.abs() > ROUND { near(by, 0.0) } else { by };
                        l.twist[i] = by;
                        let fore = if arm { (by * 0.65).clamp(-FOREARM, FOREARM) } else { 0.0 };
                        let most = if arm { WRIST } else { ANKLE };
                        let end = fore + (by - fore).clamp(-most, most);
                        now = [q1, (q2 * Rotation::from_axis_angle(u2, fore)).normalize(), (q2 * Rotation::from_axis_angle(u2, end) * bent(Rotation::from_axis_angle(u2, -about(rel, u2)) * rel)).normalize()];
                    }
                } else {
                    l.twist[i] = 0.0;
                }
                // (no faster than a limb rolls: the upper bone, the lower with it and on its own to where it belongs, and the hand or foot carried by that:
                // half round to go, each for itself, one went one way and the next the other)
                let by = about(now[0] * brought[0].inverse(), d1).clamp(-ROLL * DT, ROLL * DT);
                // (the hand or foot against the lower bone as that is, not as it will be: held to the wrist's reach it stays in it while an arm comes round)
                let end = (now[1].inverse() * now[2]).normalize();
                now[0] = (Rotation::from_axis_angle(d1, by) * brought[0]).normalize();
                // (folded right up the two point opposite ways, and one roll is the other's the other way about; square to each other neither is)
                let with = by * d1.dot(d2);
                let own = about(now[1] * brought[1].inverse() * Rotation::from_axis_angle(d2, -with), d2);
                now[1] = (Rotation::from_axis_angle(d2, (with + own).clamp(-LOWER * DT, LOWER * DT)) * brought[1]).normalize();
                now[2] = (now[1] * end).normalize();
                let from = (now[1] * l.was[i][1].inverse() * l.was[i][2]).normalize();
                let far = from.angle_between(now[2]);
                if far > TURN * DT {
                    now[2] = from.slerp(now[2], TURN * DT / far).normalize();
                }
                let back = turn.inverse();
                if c == HAND_R {
                    // (what the hand holds turns with it)
                    self.pose.rot[PROP] = (back * now[2] * (turn * self.pose.rot[c]).inverse() * turn * self.pose.rot[PROP]).normalize();
                }
                for (k, bone) in [a, b, c].into_iter().enumerate() {
                    self.pose.rot[bone] = (back * now[k]).normalize();
                }
            } else {
                l.twist[i] = 0.0;
            }
            l.was[i] = now;
        }
        l.touched = 0;
        l.kept = true;
        self.limbs = l;
    }
}

impl crate::Game {
    /// the player's limbs, once everything has been done to their pose
    pub(crate) fn turn_limbs(&mut self) {
        let Some(a) = self.anim.as_ref() else { return };
        if let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|_| self.player >= 0) {
            c.turn_limbs(a);
        }
    }
}
