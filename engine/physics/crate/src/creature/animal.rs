// Four-legged body plans: a dog from the German Shepherd study's segment masses (Jones et al. 2018: head 7.70 %, neck
// 6.61, thorax 38.06, abdomen 24.15, brachium 2.40, antebrachium 1.38, manus 0.72, thigh 4.51, crus 1.50, pes 0.82,
// tail 0.80), proportioned for a 30 kg dog and scaled by mass^(1/3); a goat and a cow are the same plan, longer in
// the leg and heavier. Seventeen parts: hindquarters (the root), thorax, neck, head, four legs of three, a tail.
//
// Axes as every plan: x the animal's left, y up, z forward (towards the head). The fore legs' "arms" in the limbs
// table, the hind legs' "legs", so the behaviours find them.
use super::plan::*;
use crate::material;
use rapier3d::prelude::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Animal {
    Dog,
    Goat,
    Cow,
}

pub const HIND: usize = 0;
pub const THORAX: usize = 1;
pub const NECK: usize = 2;
pub const HEAD: usize = 3;

pub fn quadruped(kind: Animal, mass: f32) -> BodyPlan {
    // (reference build: a 30 kg dog; a goat is leggier, a cow much heavier and leggier)
    let (base_mass, leg_k, body_k) = match kind {
        Animal::Dog => (30.0, 1.0, 1.0),
        Animal::Goat => (45.0, 1.15, 1.0),
        Animal::Cow => (550.0, 1.0, 1.05),
    };
    let m = mass.clamp(2.0, 1200.0);
    let s = (m / base_mass).powf(1.0 / 3.0) * match kind {
        Animal::Cow => 2.4,
        Animal::Goat => 1.12,
        Animal::Dog => 1.0,
    };
    let v = |x: f32, y: f32, z: f32| Vector::new(x * s, y * s, z * s);
    // (joint strength as the dog's for its build: a joint's torque goes with the load it carries times its lever, mass
    // times length; scaled by muscle cross-section alone, mass^(2/3), a cow had 40 % of the dog's strength for its size
    // and could not push itself up from lying; the lever is the leg, so a leggier build's legs are as much stronger,
    // or the goat, 15 % leggier than the dog, could not straighten its front legs under itself after a roll)
    let st = (m / 30.0) * s * leg_k;
    let ts = |t: [[f32; 2]; 3]| [[t[0][0] * st, t[0][1] * st], [t[1][0] * st, t[1][1] * st], [t[2][0] * st, t[2][1] * st]];
    let frac = [0.2415, 0.3806, 0.0661, 0.0770, 0.0240, 0.0138, 0.0072, 0.0451, 0.0150, 0.0082, 0.0080];
    let leg = |l: f32| l * leg_k;
    let (h_th, h_cr, h_pes) = (leg(0.22), leg(0.25), leg(0.17));
    let (f_br, f_an, f_ma) = (leg(0.19), leg(0.25), leg(0.15));
    let hip_y = h_th + h_cr + h_pes;
    let sh_y = f_br + f_an + f_ma;
    let body = 0.5 * body_k;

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
    let mut parts = Vec::with_capacity(17);
    let mut hind = part("hindquarters", Role::Pelvis, -1, v(0.0, hip_y, 0.0), frac[0] * m);
    hind.prims = vec![rbox(v(0.0, 0.05, 0.12 * body_k), v(0.085, 0.09, 0.16 * body_k), 0.05 * s)];
    let mut thorax = part("thorax", Role::Chest, HIND as i32, v(0.0, hip_y + 0.04, body * 0.55), frac[1] * m);
    thorax.prims = vec![rbox(v(0.0, -0.01, 0.15 * body_k), v(0.105, 0.13, 0.17 * body_k), 0.06 * s)];
    thorax.limits = [[-0.5, 0.5], [-0.4, 0.4], [-0.35, 0.35]];
    thorax.strength = ts([[90.0, 90.0], [60.0, 60.0], [80.0, 80.0]]);
    thorax.speed = 8.0;
    let neck_at = v(0.0, hip_y + 0.08, body * 0.55 + 0.30 * body_k);
    let mut neck = part("neck", Role::Neck, THORAX as i32, neck_at, frac[2] * m);
    neck.prims = vec![capsule_between(Vector::ZERO, v(0.0, 0.14, 0.12), 0.05 * s)];
    neck.limits = [[-0.9, 0.9], [-0.7, 0.7], [-0.6, 0.6]];
    neck.strength = ts([[35.0, 35.0], [20.0, 20.0], [30.0, 30.0]]);
    neck.class = 1;
    let mut head = part("head", Role::Head, NECK as i32, neck_at + v(0.0, 0.14, 0.12), frac[3] * m);
    head.prims = vec![rbox(v(0.0, 0.02, 0.08), v(0.065, 0.07, 0.12), 0.03 * s)];
    head.limits = [[-0.7, 0.7], [-0.6, 0.6], [-0.3, 0.3]];
    head.strength = ts([[18.0, 18.0], [12.0, 12.0], [15.0, 15.0]]);
    head.class = 1;
    parts.extend([hind, thorax, neck, head]);

    // fore legs (as "arms"): brachium, antebrachium, manus
    let sh_z = body * 0.55 + 0.24 * body_k;
    for (k, side) in [(0usize, 1.0f32), (1, -1.0)] {
        let x = side * 0.075;
        let sd = if side > 0.0 { -1i8 } else { 1 };
        let mut br = part(if k == 0 { "fore_upper_l" } else { "fore_upper_r" }, Role::UpperArm, THORAX as i32, v(x, sh_y, sh_z), frac[4] * m);
        br.prims = vec![limb_capsule(f_br * s, 0.035 * s)];
        br.limits = [[-1.4, 1.4], [-0.3, 0.3], [-0.4, 0.4]];
        br.strength = ts([[40.0, 40.0], [15.0, 15.0], [25.0, 25.0]]);
        br.class = 2 + k as u8;
        br.side = sd;
        let mut an = part(if k == 0 { "fore_lower_l" } else { "fore_lower_r" }, Role::Forearm, (4 + 3 * k) as i32, v(x, sh_y - f_br, sh_z), frac[5] * m);
        an.prims = vec![limb_capsule(f_an * s, 0.025 * s)];
        an.limits = [[-2.2, 0.15], [-0.1, 0.1], [-0.1, 0.1]];
        an.locked = [false, true, true];
        an.strength = ts([[30.0, 30.0], [5.0, 5.0], [5.0, 5.0]]);
        an.class = 2 + k as u8;
        an.side = sd;
        let mut ma = part(if k == 0 { "fore_paw_l" } else { "fore_paw_r" }, Role::Hand, (5 + 3 * k) as i32, v(x, sh_y - f_br - f_an, sh_z), frac[6] * m);
        let mut paw = rbox(v(0.0, -f_ma * 0.5, 0.015), v(0.025, f_ma * 0.5, 0.035), 0.012 * s);
        paw.tint = 9;
        ma.prims = vec![paw];
        ma.material = material::SOLE;
        // (the wrist folds forward at most 57 degrees: a paw folded further under the body's weight held it up on its
        // knuckles, and its own strength could not unfold it)
        ma.limits = [[-0.3, 1.0], [-0.1, 0.1], [-0.2, 0.2]];
        ma.strength = ts([[20.0, 20.0], [5.0, 5.0], [8.0, 8.0]]);
        ma.class = 2 + k as u8;
        ma.side = sd;
        parts.extend([br, an, ma]);
    }
    // hind legs: thigh, crus, pes
    for (k, side) in [(0usize, 1.0f32), (1, -1.0)] {
        let x = side * 0.07;
        let sd = if side > 0.0 { -1i8 } else { 1 };
        let mut th = part(if k == 0 { "thigh_l" } else { "thigh_r" }, Role::Thigh, HIND as i32, v(x, hip_y, 0.0), frac[7] * m);
        th.prims = vec![limb_capsule(h_th * s, 0.045 * s)];
        th.limits = [[-1.6, 0.9], [-0.3, 0.3], [-0.4, 0.4]];
        th.strength = ts([[55.0, 60.0], [15.0, 15.0], [30.0, 30.0]]);
        th.class = 4 + k as u8;
        th.side = sd;
        let mut cr = part(if k == 0 { "crus_l" } else { "crus_r" }, Role::Shin, (10 + 3 * k) as i32, v(x, hip_y - h_th, 0.0), frac[8] * m);
        cr.prims = vec![limb_capsule(h_cr * s, 0.03 * s)];
        cr.limits = [[-0.1, 2.3], [-0.1, 0.1], [-0.1, 0.1]];
        cr.locked = [false, true, true];
        cr.strength = ts([[50.0, 40.0], [5.0, 5.0], [5.0, 5.0]]);
        cr.class = 4 + k as u8;
        cr.side = sd;
        let mut pes = part(if k == 0 { "hind_paw_l" } else { "hind_paw_r" }, Role::Foot, (11 + 3 * k) as i32, v(x, hip_y - h_th - h_cr, 0.0), frac[9] * m);
        let mut paw = rbox(v(0.0, -h_pes * 0.5, 0.01), v(0.025, h_pes * 0.5, 0.04), 0.012 * s);
        paw.tint = 9;
        pes.prims = vec![paw];
        pes.material = material::SOLE;
        pes.limits = [[-1.6, 0.6], [-0.1, 0.1], [-0.2, 0.2]];
        pes.strength = ts([[40.0, 40.0], [5.0, 5.0], [8.0, 8.0]]);
        pes.class = 4 + k as u8;
        pes.side = sd;
        parts.extend([th, cr, pes]);
    }
    let mut tail = part("tail", Role::Tail, HIND as i32, v(0.0, hip_y + 0.05, -0.05), frac[10] * m);
    tail.prims = vec![capsule_between(Vector::ZERO, v(0.0, -0.06, -0.3), 0.022 * s)];
    tail.limits = [[-0.8, 0.8], [-0.2, 0.2], [-0.8, 0.8]];
    tail.strength = ts([[3.0, 3.0], [1.0, 1.0], [3.0, 3.0]]);
    tail.class = 6;
    parts.push(tail);

    let limbs = Limbs {
        spine: vec![HIND, THORAX],
        head: vec![NECK, HEAD],
        arms: [vec![4, 5, 6], vec![7, 8, 9]],
        legs: [vec![10, 11, 12], vec![13, 14, 15]],
        tail: vec![16],
    };
    let ref_len = hip_y * s;
    BodyPlan {
        kind: Kind::Quadruped,
        parts,
        limbs,
        height: (hip_y + 0.3) * s,
        mass: m,
        scale_len: ref_len / 0.64,
        scale_mass: m / 30.0,
        scale_time: (ref_len / 0.64).sqrt(),
        hip_height: hip_y * s,
        foot_len: 0.07 * s,
        foot_width: 0.05 * s,
        ankle_height: h_pes * s,
        ankle_along: 0.4,
    }
}

/// a quadruped's standing posture: hind knees forward and hocks back, fore elbows back, the head up
pub fn stance(plan: &BodyPlan) -> super::pose::Pose {
    use super::pose::rx;
    let mut p = super::pose::REST;
    for leg in plan.limbs.legs.iter() {
        p[leg[0]] = rx(-0.38);
        p[leg[1]] = rx(0.78);
        p[leg[2]] = rx(-0.4);
    }
    for arm in plan.limbs.arms.iter() {
        p[arm[0]] = rx(0.3);
        p[arm[1]] = rx(-0.4);
        p[arm[2]] = rx(0.1);
    }
    p[NECK] = rx(-0.25);
    p[HEAD] = rx(0.35);
    p
}

/// How much of the body each paw on the ground carries (MotorPlan::stance, plan.rs support_limb): the hind pair and the
/// fore pair by where the centre of mass lies between the hips and the shoulders, shared within a pair by the paws down;
/// a pair with no paw down passes its share to the other.
pub fn stance_shares(plan: &BodyPlan, s: &super::senses::Senses) -> [f32; 4] {
    let down = |k: usize| plan.support_limb(k).and_then(|l| l.last()).is_some_and(|&f| s.support & (1 << f) != 0);
    let root = |k: usize| plan.support_limb(k).map_or(Vector::ZERO, |l| s.parts[l[0]].pos);
    let hips = (root(0) + root(1)) * 0.5;
    let shoulders = (root(2) + root(3)) * 0.5;
    let axis = shoulders - hips;
    let fore = ((s.com - hips).dot(axis) / axis.length_squared().max(1e-6)).clamp(0.1, 0.9);
    let mut out = [0.0f32; 4];
    for (pair, share) in [([0usize, 1], 1.0 - fore), ([2, 3], fore)] {
        let n = pair.iter().filter(|&&k| down(k)).count();
        for &k in &pair {
            if down(k) {
                out[k] = share / n as f32;
            }
        }
    }
    let sum: f32 = out.iter().sum();
    if sum > 0.0 {
        for v in out.iter_mut() {
            *v /= sum;
        }
    }
    out
}
