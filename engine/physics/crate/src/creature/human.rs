// The human body plan: seventeen parts built from a height, a mass and a sex. Segment masses are de Leva's (1996)
// adjustment of Zatsiorsky-Seluyanov (engine/physics/docs/research.md, section 5); joint heights are the usual
// fractions of stature (ankle 0.039, knee 0.285, hip 0.530, shoulder 0.818 ...); joint ranges are the clinical ones;
// strengths are isometric torques for a 75 kg man (knee extension 200 N m and flexion 90 measured; the rest
// textbook-scale estimates, research.md says which), scaled by mass^(2/3) and by sex.
//
// Axes: x the person's left, y up, z forward. Signs, for a part hanging down: +x swings it backwards (knee flexion,
// hip and shoulder extension), -x forwards; +z swings it to the person's left (the left arm's abduction), -z to the
// right. For an upright part (spine, neck): +x bends forwards, +z leans left. +y twists to the left.
use super::plan::*;
use crate::material;
use rapier3d::prelude::*;

pub const PELVIS: usize = 0;
pub const ABDOMEN: usize = 1;
pub const CHEST: usize = 2;
pub const NECK: usize = 3;
pub const HEAD: usize = 4;
pub const UPPER_ARM_L: usize = 5;
pub const FOREARM_L: usize = 6;
pub const HAND_L: usize = 7;
pub const UPPER_ARM_R: usize = 8;
pub const FOREARM_R: usize = 9;
pub const HAND_R: usize = 10;
pub const THIGH_L: usize = 11;
pub const SHIN_L: usize = 12;
pub const FOOT_L: usize = 13;
pub const THIGH_R: usize = 14;
pub const SHIN_R: usize = 15;
pub const FOOT_R: usize = 16;
pub const PARTS: usize = 17;

/// the reference adult the behaviours are written for
pub const REF_HEIGHT: f32 = 1.75;
pub const REF_MASS: f32 = 75.0;

#[derive(Clone, Copy, Debug)]
pub struct HumanSpec {
    pub height: f32,
    pub mass: f32,
    /// 0 male, 1 female (de Leva's two tables), anything between blends them
    pub female: f32,
    /// muscle strength against an average adult of that size: 1 average, 0.6 frail, 1.4 athletic
    pub strength: f32,
}

impl Default for HumanSpec {
    fn default() -> Self {
        HumanSpec { height: REF_HEIGHT, mass: REF_MASS, female: 0.0, strength: 1.0 }
    }
}

/// de Leva's mass fractions: pelvis (lower trunk), abdomen (middle trunk), chest (upper trunk), head and neck, upper arm,
/// forearm, hand, thigh, shank, foot (one side), male then female
const MASS_M: [f32; 10] = [0.1117, 0.1633, 0.1596, 0.0694, 0.0271, 0.0162, 0.0061, 0.1416, 0.0433, 0.0137];
const MASS_F: [f32; 10] = [0.1247, 0.1465, 0.1545, 0.0668, 0.0255, 0.0138, 0.0056, 0.1478, 0.0481, 0.0129];

pub fn human(s: HumanSpec) -> BodyPlan {
    let h = s.height.clamp(0.5, 2.6);
    let m = s.mass.clamp(8.0, 250.0);
    let f = s.female.clamp(0.0, 1.0);
    let frac = |k: usize| MASS_M[k] * (1.0 - f) + MASS_F[k] * f;
    // girth: how thick the body is for its height (1 at a body-mass index of 24.5)
    let girth = (m / (24.5 * h * h)).sqrt().clamp(0.7, 1.6);
    let g = |r: f32| r * h * girth;
    // strength: muscle cross-section goes with mass^(2/3); women's upper body about 0.6 of men's, lower about 0.72
    let base = (m / REF_MASS).powf(2.0 / 3.0) * s.strength.clamp(0.1, 3.0);
    let up = base * (1.0 - 0.4 * f);
    let low = base * (1.0 - 0.28 * f);
    let st = |t: [[f32; 2]; 3], k: f32| [[t[0][0] * k, t[0][1] * k], [t[1][0] * k, t[1][1] * k], [t[2][0] * k, t[2][1] * k]];

    // joint positions (creature frame, feet on y = 0)
    let ankle_y = 0.039 * h;
    let knee_y = 0.285 * h;
    let hip_y = 0.530 * h;
    let hip_x = 0.050 * h;
    let lumbar_y = 0.590 * h;
    let thorax_y = 0.665 * h;
    let neck_y = 0.828 * h;
    let head_y = 0.895 * h;
    let shoulder_y = 0.810 * h;
    let shoulder_x = 0.100 * h * (0.9 + 0.1 * girth);
    let elbow_y = 0.630 * h;
    let wrist_y = 0.485 * h;
    let hand_len = 0.108 * h;
    let foot_len = 0.152 * h;
    let heel_z = -0.038 * h;
    let foot_w = 0.052 * h;
    let back = -0.012 * h;

    let v = |x: f32, y: f32, z: f32| Vector::new(x, y, z);
    let mut parts: Vec<PartDef> = Vec::with_capacity(PARTS);
    let part = |name: &'static str, role: Role, parent: i32, joint: Vector, mass: f32| PartDef {
        name,
        role,
        parent,
        joint,
        prims: Vec::new(),
        mass,
        material: material::FLESH,
        class: 0,
        limits: [[0.0; 2]; 3],
        locked: [false; 3],
        strength: [[0.0; 2]; 3],
        speed: 12.0,
        side: 0,
    };

    // ---- the trunk
    let mut pelvis = part("pelvis", Role::Pelvis, -1, v(0.0, hip_y, 0.0), frac(0) * m);
    pelvis.prims = vec![rbox(v(0.0, (lumbar_y - hip_y) * 0.35, back), v(g(0.085), (lumbar_y - hip_y) * 0.5 + 0.02 * h, g(0.056)), 0.035 * h)];
    let mut abdomen = part("abdomen", Role::Spine, PELVIS as i32, v(0.0, lumbar_y, back), frac(1) * m);
    abdomen.prims = vec![rbox(v(0.0, (thorax_y - lumbar_y) * 0.5, 0.004 * h), v(g(0.075), (thorax_y - lumbar_y) * 0.5, g(0.052)), 0.03 * h)];
    abdomen.limits = [[-0.44, 0.87], [-0.26, 0.26], [-0.44, 0.44]];
    abdomen.strength = st([[220.0, 150.0], [80.0, 80.0], [150.0, 150.0]], up * 0.5 + low * 0.5);
    abdomen.speed = 8.0;
    let mut chest = part("chest", Role::Chest, ABDOMEN as i32, v(0.0, thorax_y, back), frac(2) * m);
    chest.prims = vec![rbox(v(0.0, (neck_y - thorax_y) * 0.46, 0.01 * h), v(g(0.088), (neck_y - thorax_y) * 0.5, g(0.058)), 0.035 * h)];
    chest.limits = [[-0.35, 0.52], [-0.6, 0.6], [-0.35, 0.35]];
    chest.strength = st([[180.0, 120.0], [70.0, 70.0], [120.0, 120.0]], up);
    chest.speed = 8.0;
    let neck_len = head_y - neck_y;
    let mut neck = part("neck", Role::Neck, CHEST as i32, v(0.0, neck_y, back * 0.5), frac(3) * m * 0.22);
    neck.prims = vec![up_capsule(neck_len, g(0.03))];
    neck.limits = [[-0.9, 0.8], [-0.5, 0.5], [-0.6, 0.6]];
    neck.strength = st([[40.0, 25.0], [20.0, 20.0], [30.0, 30.0]], up);
    neck.speed = 10.0;
    neck.class = 1;
    let mut head = part("head", Role::Head, NECK as i32, v(0.0, head_y, back * 0.5), frac(3) * m * 0.78);
    head.prims = vec![ball_at(v(0.0, 0.032 * h, 0.012 * h), 0.058 * h)];
    head.limits = [[-0.45, 0.35], [-0.7, 0.7], [-0.17, 0.17]];
    head.strength = st([[30.0, 20.0], [15.0, 15.0], [20.0, 20.0]], up);
    head.speed = 10.0;
    head.class = 1;
    parts.extend([pelvis, abdomen, chest, neck, head]);

    // ---- the arms: left (+x) then right
    for (k, side) in [(0usize, 1.0f32), (1, -1.0)] {
        let sx = side * shoulder_x;
        let s = if side > 0.0 { -1i8 } else { 1 };
        let mut ua = part(if k == 0 { "upper_arm_l" } else { "upper_arm_r" }, Role::UpperArm, CHEST as i32, v(sx, shoulder_y, back), frac(4) * m);
        ua.prims = vec![limb_capsule(shoulder_y - elbow_y, g(0.026))];
        // flexion (forward, -x) to 170 deg, extension 60; abduction 170 deg outwards (+z for the left arm), adduction 30
        let abd = if side > 0.0 { [-0.5, 3.0] } else { [-3.0, 0.5] };
        ua.limits = [[-3.0, 1.0], [-1.3, 1.3], abd];
        let abd_t = if side > 0.0 { [90.0, 70.0] } else { [70.0, 90.0] };
        ua.strength = st([[80.0, 90.0], [50.0, 50.0], abd_t], up);
        ua.speed = 20.0;
        ua.class = 2 + k as u8;
        ua.side = s;
        let mut fa = part(if k == 0 { "forearm_l" } else { "forearm_r" }, Role::Forearm, (UPPER_ARM_L + 3 * k) as i32, v(sx, elbow_y, back), frac(5) * m);
        fa.prims = vec![limb_capsule(elbow_y - wrist_y, g(0.021))];
        fa.limits = [[-2.5, 0.05], [-1.2, 1.2], [-0.05, 0.05]];
        fa.locked = [false, false, true];
        fa.strength = st([[70.0, 50.0], [10.0, 10.0], [20.0, 20.0]], up);
        fa.speed = 20.0;
        fa.class = 2 + k as u8;
        fa.side = s;
        let mut hand = part(if k == 0 { "hand_l" } else { "hand_r" }, Role::Hand, (FOREARM_L + 3 * k) as i32, v(sx, wrist_y, back), frac(6) * m);
        hand.prims = vec![rbox(v(0.0, -hand_len * 0.45, 0.0), v(g(0.011), hand_len * 0.45, 0.026 * h), 0.008 * h)];
        hand.limits = [[-0.35, 0.55], [-0.1, 0.1], [-1.2, 1.2]];
        hand.strength = st([[15.0, 15.0], [5.0, 5.0], [15.0, 15.0]], up);
        hand.speed = 20.0;
        hand.class = 2 + k as u8;
        hand.side = s;
        parts.extend([ua, fa, hand]);
    }

    // ---- the legs: left then right (one self-collision class: a crossover step swings one leg across the other,
    // and thighs that touched stopped it short)
    let foot_half = Vector::new(foot_w * 0.5, ankle_y * 0.5, foot_len * 0.5);
    for (k, side) in [(0usize, 1.0f32), (1, -1.0)] {
        let hx = side * hip_x;
        let s = if side > 0.0 { -1i8 } else { 1 };
        let mut th = part(if k == 0 { "thigh_l" } else { "thigh_r" }, Role::Thigh, PELVIS as i32, v(hx, hip_y, 0.0), frac(7) * m);
        th.prims = vec![limb_capsule(hip_y - knee_y, g(0.04))];
        let abd = if side > 0.0 { [-0.45, 0.8] } else { [-0.8, 0.45] };
        th.limits = [[-2.1, 0.5], [-0.6, 0.6], abd];
        th.strength = st([[150.0, 250.0], [60.0, 60.0], [150.0, 150.0]], low);
        th.speed = 12.0;
        th.class = 4;
        th.side = s;
        let mut sh = part(if k == 0 { "shin_l" } else { "shin_r" }, Role::Shin, (THIGH_L + 3 * k) as i32, v(hx, knee_y, 0.0), frac(8) * m);
        sh.prims = vec![limb_capsule(knee_y - ankle_y, g(0.029))];
        sh.limits = [[-0.05, 2.5], [-0.1, 0.1], [-0.05, 0.05]];
        sh.locked = [false, true, true];
        sh.strength = st([[220.0, 110.0], [20.0, 20.0], [20.0, 20.0]], low);
        sh.speed = 15.0;
        sh.class = 4;
        sh.side = s;
        let mut ft = part(if k == 0 { "foot_l" } else { "foot_r" }, Role::Foot, (SHIN_L + 3 * k) as i32, v(hx, ankle_y, 0.0), frac(9) * m);
        let mut fp = rbox(v(0.0, -ankle_y * 0.5, heel_z + foot_len * 0.5), foot_half, 0.008 * h);
        fp.tint = 2;
        ft.prims = vec![fp];
        ft.material = material::SOLE;
        ft.limits = [[-0.35, 0.85], [-0.15, 0.15], [-0.3, 0.3]];
        ft.strength = st([[50.0, 160.0], [20.0, 20.0], [40.0, 40.0]], low);
        ft.speed = 15.0;
        ft.class = 4;
        ft.side = s;
        parts.extend([th, sh, ft]);
    }

    // the hips' and shoulders' muscles can hold their limbs; the rest come from the table above
    for p in parts.iter_mut() {
        if p.role == Role::Thigh {
            p.material = material::FLESH;
        }
    }
    let limbs = Limbs {
        spine: vec![PELVIS, ABDOMEN, CHEST],
        head: vec![NECK, HEAD],
        arms: [vec![UPPER_ARM_L, FOREARM_L, HAND_L], vec![UPPER_ARM_R, FOREARM_R, HAND_R]],
        legs: [vec![THIGH_L, SHIN_L, FOOT_L], vec![THIGH_R, SHIN_R, FOOT_R]],
        tail: vec![],
    };
    let scale_len = h / REF_HEIGHT;
    BodyPlan {
        kind: Kind::Biped,
        parts,
        limbs,
        height: h,
        mass: m,
        scale_len,
        scale_mass: m / REF_MASS,
        scale_time: scale_len.sqrt(),
        hip_height: hip_y,
        foot_len,
        foot_width: foot_w,
        ankle_height: ankle_y,
        ankle_along: -heel_z / foot_len,
    }
}
