// A body plan: what a creature is made of, as data. Each part is a rigid body whose frame, in the rest pose, has the
// creature's own axes (x its left, y up, z forward) and its origin at the joint that carries it; a joint's angles are
// the child's turn relative to its parent about those axes (x bends, y twists along an upright or hanging bone, z leans
// sideways), so one limit table and one strength table serve every part. The plan also says which parts are which
// limbs, which is all a behaviour needs to know to drive any body (NaturalMotion's limb abstraction).
use crate::world::Prim;
use rapier3d::prelude::*;

/// what a part is, for the behaviours and the senses
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Role {
    Pelvis,
    Spine,
    Chest,
    Neck,
    Head,
    UpperArm,
    Forearm,
    Hand,
    Thigh,
    Shin,
    Foot,
    Tail,
}

#[derive(Clone, Debug)]
pub struct PartDef {
    pub name: &'static str,
    pub role: Role,
    /// -1: the root
    pub parent: i32,
    /// the joint (and the part's frame origin) in the rest pose, in the creature's frame, feet on y = 0
    pub joint: Vector,
    pub prims: Vec<Prim>,
    pub mass: f32,
    pub material: u8,
    /// self-collision class: two parts of one body touch only when their classes differ
    pub class: u8,
    /// the joint's range about x, y, z (radians), relative to the rest pose
    pub limits: [[f32; 2]; 3],
    /// axes held still (a knee turns about x only)
    pub locked: [bool; 3],
    /// the muscles' isometric strength about x, y, z, for a turn the negative way and the positive way (N m)
    pub strength: [[f32; 2]; 3],
    /// the joint's fastest turn with the muscles shortening (rad/s): force falls to nothing at it
    pub speed: f32,
    /// left -1, middle 0, right 1
    pub side: i8,
}

/// The limbs: the parts of each chain, root first (indices into `parts`; -1: none).
#[derive(Clone, Debug, Default)]
pub struct Limbs {
    /// pelvis, then the spine up to the chest
    pub spine: Vec<usize>,
    /// neck, head
    pub head: Vec<usize>,
    /// upper arm, forearm, hand (or a quadruped's fore leg: upper, lower, paw), left then right
    pub arms: [Vec<usize>; 2],
    /// thigh, shin, foot (or a quadruped's hind leg), left then right
    pub legs: [Vec<usize>; 2],
    pub tail: Vec<usize>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Biped,
    Quadruped,
}

#[derive(Clone, Debug)]
pub struct BodyPlan {
    pub kind: Kind,
    pub parts: Vec<PartDef>,
    pub limbs: Limbs,
    /// standing height (m) and mass (kg)
    pub height: f32,
    pub mass: f32,
    /// the reference-space scales (NaturalMotion's): lengths over the reference adult's, masses, and times (from the
    /// time it takes to fall its own height), so a behaviour written once serves every size
    pub scale_len: f32,
    pub scale_mass: f32,
    pub scale_time: f32,
    /// the standing pelvis height and the feet's length, width and the ankle's height above the sole
    pub hip_height: f32,
    pub foot_len: f32,
    pub foot_width: f32,
    pub ankle_height: f32,
    /// the ankle's place along the foot from the heel (0..1)
    pub ankle_along: f32,
}

/// limbs that can stand: a biped's two legs; a quadruped's hind legs, then its fore legs
pub const SUPPORT_LIMBS: usize = 4;

impl BodyPlan {
    /// standing limb `k` (0, 1 the legs; 2, 3 a quadruped's fore legs), root first
    pub fn support_limb(&self, k: usize) -> Option<&[usize]> {
        let l = match k {
            0 | 1 => self.limbs.legs.get(k),
            2 | 3 if self.kind == Kind::Quadruped => self.limbs.arms.get(k - 2),
            _ => None,
        }?;
        if l.is_empty() { None } else { Some(l) }
    }

    /// which standing limb part `i` is in
    pub fn support_limb_of(&self, i: usize) -> Option<usize> {
        (0..SUPPORT_LIMBS).find(|&k| self.support_limb(k).is_some_and(|l| l.contains(&i)))
    }

    pub fn index(&self, name: &str) -> Option<usize> {
        self.parts.iter().position(|p| p.name == name)
    }

    /// each part's children's bitmask, then each part's subtree (itself and everything below it)
    pub fn subtrees(&self) -> Vec<u32> {
        let n = self.parts.len();
        let mut sub: Vec<u32> = (0..n).map(|i| 1u32 << i).collect();
        // parents come before children, so walking backwards folds each subtree into its parent's
        for i in (0..n).rev() {
            let p = self.parts[i].parent;
            if p >= 0 {
                sub[p as usize] |= sub[i];
            }
        }
        sub
    }
}

/// a capsule from a joint along -y (a hanging limb) of `len` and `r`
pub fn limb_capsule(len: f32, r: f32) -> Prim {
    let half = (len * 0.5 - r).max(0.01);
    Prim { shape: crate::world::P_CAPSULE, dims: [half, r, 0.0, 0.0], local: Pose::from_translation(Vector::new(0.0, -len * 0.5, 0.0)), tint: 0 }
}

/// a capsule from a joint along +y (the neck)
pub fn up_capsule(len: f32, r: f32) -> Prim {
    let half = (len * 0.5 - r).max(0.01);
    Prim { shape: crate::world::P_CAPSULE, dims: [half, r, 0.0, 0.0], local: Pose::from_translation(Vector::new(0.0, len * 0.5, 0.0)), tint: 0 }
}

/// a rounded box centred at `at` in the part's frame
pub fn rbox(at: Vector, half: Vector, round: f32) -> Prim {
    Prim { shape: crate::world::P_ROUNDBOX, dims: [half.x, half.y, half.z, round.min(half.min_element() * 0.9)], local: Pose::from_translation(at), tint: 0 }
}

pub fn ball_at(at: Vector, r: f32) -> Prim {
    Prim { shape: crate::world::P_SPHERE, dims: [r, 0.0, 0.0, 0.0], local: Pose::from_translation(at), tint: 0 }
}

/// a capsule between two points of the part's frame
pub fn capsule_between(a: Vector, b: Vector, r: f32) -> Prim {
    let d = b - a;
    let len = d.length();
    let half = (len * 0.5).max(0.005);
    let rot = Rotation::from_rotation_arc(Vector::Y, d / len.max(1e-6));
    Prim { shape: crate::world::P_CAPSULE, dims: [half, r, 0.0, 0.0], local: Pose::from_parts((a + b) * 0.5, rot), tint: 0 }
}
