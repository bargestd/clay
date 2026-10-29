// Limb control: what a behaviour wants of a limb (a foot here, a hand there, the head level) turned into joint targets,
// the way NaturalMotion's limb controllers do it (inverse kinematics on a chain of any body plan). A chain is root,
// middle, end (thigh, shin, foot; upper arm, forearm, hand; or a quadruped's leg); its middle joint bends about its x
// axis, positively for a knee (the shin swings back), negatively for an elbow (the forearm swings forward).
use crate::creature::plan::BodyPlan;
use crate::creature::pose::{hang_along, local, two_bone};
use crate::creature::senses::Senses;
use rapier3d::prelude::*;

/// a chain's two lengths from the rest pose (root joint to middle joint, middle to end)
pub fn lengths(plan: &BodyPlan, chain: &[usize]) -> (f32, f32) {
    let (a, b, c) = (plan.parts[chain[0]].joint, plan.parts[chain[1]].joint, plan.parts[chain[2]].joint);
    ((b - a).length(), (c - b).length())
}

/// The three joint targets that put the chain's end joint at `end` (world), bent towards `pole`, with its root at
/// `root` (world, where the root joint is or will be) relative to `parent_rot` (the parent's turn the root's target is
/// taken against), and the end part turned to `end_rot` (world). `bend` is +1 for a knee, -1 for an elbow.
#[allow(clippy::too_many_arguments)]
pub fn reach(plan: &BodyPlan, chain: &[usize], root: Vector, parent_rot: Rotation, end: Vector, pole: Vector, end_rot: Rotation, bend: f32) -> [Rotation; 3] {
    let (l1, l2) = lengths(plan, chain);
    let mid = two_bone(root, end, l1, l2, pole);
    let reach_end = {
        // where the end actually lands (the target pulled in to the reach)
        let d = end - root;
        root + d.normalize_or(Vector::NEG_Y) * d.length().min((l1 + l2) * 0.999)
    };
    let d1 = (mid - root).normalize_or(Vector::NEG_Y);
    let d2 = (reach_end - mid).normalize_or(d1);
    let c = d1.cross(d2);
    let hinge = if c.length_squared() > 4e-4 { c * bend } else { pole.cross(d1) * bend };
    let hinge = if hinge.length_squared() < 1e-8 { Vector::X } else { hinge.normalize() };
    let q1 = hang_along(d1, hinge);
    let q2 = hang_along(d2, hinge);
    [local(parent_rot, q1), local(q1, q2), local(q2, end_rot)]
}

/// The target that turns a part to `want` (world) against its parent as it is now.
#[inline]
pub fn orient(s: &Senses, parent: usize, want: Rotation) -> Rotation {
    local(s.parts[parent].rot, want)
}

/// The targets for a two-joint chain (neck and head) that turn its end to `want` (world), the turn shared out
/// `share` to the first joint.
pub fn orient_two(s: &Senses, parent: usize, want: Rotation, share: f32) -> (Rotation, Rotation) {
    let total = local(s.parts[parent].rot, want);
    let first = Rotation::IDENTITY.slerp(total, share);
    (first, local(first, total))
}
