//! src/human/rig/ik.ts and limits.ts, as the step runs them: the limits (clampTurn, pastLimits, nearRange,
//! nearerAngles, clampBall, clampPose), a limb solved to its goal within them (solveLimb), the quaternions a blend
//! and the heel use (eulerQ, qMat, slerp, qEuler), and the shoes' stance (src/human/wardrobe/runtime/heel.ts withHeel).
use crate::jsmath::{acos, asin, atan2, cos, hypot, max, max3, min, sin, PI};
use crate::m3::*;
use crate::pose::*;

/// a bone's ranges about X, Y, Z (degrees), and each as limits.ts and ik.ts turn it to radians, `(d · π) / 180`, once
#[derive(Clone, Copy)]
pub struct Bl {
    pub x: [f64; 2],
    pub y: [f64; 2],
    pub z: [f64; 2],
    pub xr: [f64; 2],
    pub yr: [f64; 2],
    pub zr: [f64; 2],
}
impl Bl {
    pub fn new(x: [f64; 2], y: [f64; 2], z: [f64; 2]) -> Bl {
        let r = |g: [f64; 2]| [(g[0] * PI) / 180.0, (g[1] * PI) / 180.0];
        Bl { x, y, z, xr: r(x), yr: r(y), zr: r(z) }
    }
}
pub type Limits = [Option<Bl>; NB];

/// limits.ts LIMITED: every bone but the hips and the prop, in the rig's order
pub const LIMITED: [usize; 16] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
/// ik.ts BALL: the shoulders and the hips, and the bone each points to
#[inline]
fn ball(b: usize) -> Option<usize> {
    match b {
        5 => Some(6),
        8 => Some(9),
        11 => Some(12),
        14 => Some(15),
        _ => None,
    }
}

#[inline]
fn clamp_turn(t: &V3, l: &Bl) -> V3 {
    let c = |v: f64, r: &[f64; 2]| max(r[0], min(r[1], v));
    [c(t[0], &l.xr), c(t[1], &l.yr), c(t[2], &l.zr)]
}
#[inline]
fn past_limits(t: &V3, l: &Bl) -> f64 {
    let d = |v: f64, r: &[f64; 2]| {
        let x = (v * 180.0) / PI;
        max3(0.0, r[0] - x, x - r[1])
    };
    max3(d(t[0], &l.x), d(t[1], &l.y), d(t[2], &l.z))
}
#[inline]
fn wrap(a: f64) -> f64 {
    atan2(sin(a), cos(a))
}
#[inline]
fn turn_of_angles(t: &V3) -> M3 {
    mul(&rz(t[2]), &mul(&ry(t[1]), &rx(t[0])))
}
/// (`r` the range in radians, as ik.ts's `(lo * Math.PI) / 180`)
#[inline]
fn near_range(v: f64, r: &[f64; 2]) -> f64 {
    let past = |x: f64| max3(0.0, r[0] - x, x - r[1]);
    let mut best = v;
    for x in [v - 2.0 * PI, v + 2.0 * PI] {
        if past(x) < past(best) - 1e-9 {
            best = x;
        }
    }
    best
}
#[inline]
fn nearer_angles(t: &V3, l: &Bl) -> V3 {
    let read = |u: V3| -> V3 { [near_range(u[0], &l.xr), near_range(u[1], &l.yr), near_range(u[2], &l.zr)] };
    let a = read(*t);
    let alt = read([wrap(t[0] + PI), wrap(PI - t[1]), wrap(t[2] + PI)]);
    if past_limits(&alt, l) < past_limits(&a, l) { alt } else { a }
}

/// ik.ts arc: the shortest turn that takes unit `u` to unit `v`
#[inline]
pub fn arc(u: &V3, v: &V3) -> M3 {
    let c = cross(u, v);
    let s = len(&c);
    let d = dot(u, v);
    if s < 1e-9 {
        return if d > 0.0 { EYE } else { axis_turn(&unit(&if u[0].abs() < 0.9 { cross(u, &[1.0, 0.0, 0.0]) } else { cross(u, &[0.0, 1.0, 0.0]) }), PI) };
    }
    axis_turn(&sc(&c, 1.0 / s), atan2(s, d))
}

/// ik.ts clampBall: a ball joint's turn within its limits as a swing and a twist; None: `l` as it was
fn clamp_ball(l: &M3, a: &V3, lim: &Bl) -> Option<M3> {
    let down: V3 = [0.0, -1.0, 0.0];
    let s0 = arc(&down, &unit(a));
    let r1 = mul(l, &s0);
    let d = app(&r1, &down);
    let cl = |x: f64, g: &[f64; 2]| max(g[0], min(g[1], x));
    let x1 = asin(max(-1.0, min(1.0, -d[2])));
    let mut best: Option<(f64, f64, f64, f64)> = None;
    for x0 in [x1, wrap(PI - x1)] {
        let c = cos(x0);
        let z0 = if c.abs() < 1e-6 { 0.0 } else { atan2(d[0] / c, -d[1] / c) };
        let t = mul(&tr(&mul(&rz(z0), &rx(x0))), &r1);
        let y0 = atan2(t[2], t[0]);
        let (x, y, z) = (near_range(x0, &lim.xr), near_range(y0, &lim.yr), near_range(z0, &lim.zr));
        let past = past_limits(&[x, y, z], lim);
        if best.map_or(true, |b| past < b.3 - 1e-9) {
            best = Some((x, y, z, past));
        }
    }
    let b = best.unwrap();
    if b.3 == 0.0 {
        return None;
    }
    Some(mul(&mul(&rz(cl(b.2, &lim.zr)), &mul(&rx(cl(b.0, &lim.xr)), &ry(cl(b.1, &lim.yr)))), &tr(&s0)))
}

/// ik.ts clampPose: each listed bone's whole turn within its limits (its own turn takes the change); `rest` the
/// skeleton's rest joints (the shoulders and hips by swing and twist)
pub fn clamp_pose(ctl: &Controls, p: &mut Pose, limits: &Limits, bones: &[usize], rest: &[V3]) {
    for &b in bones {
        let Some(l) = limits[b] else { continue };
        let whole = ctl.bone_turn(p, b);
        let k: V3;
        if let Some(child) = ball(b) {
            let lm = turn_of_angles(&whole);
            let read = |u: &V3| -> V3 { [near_range(wrap(u[0]), &l.xr), near_range(wrap(u[1]), &l.yr), near_range(wrap(u[2]), &l.zr)] };
            match clamp_ball(&lm, &sub(&rest[child], &rest[b]), &l) {
                None => {
                    k = read(&whole);
                    if (k[0] - whole[0]).abs() < 1e-9 && (k[1] - whole[1]).abs() < 1e-9 && (k[2] - whole[2]).abs() < 1e-9 {
                        continue;
                    }
                }
                Some(kk) => k = read(&euler_of(&kk)),
            }
        } else {
            let near = nearer_angles(&whole, &l);
            k = clamp_turn(&near, &l);
            if k[0] == whole[0] && k[1] == whole[1] && k[2] == whole[2] {
                continue;
            }
        }
        let c = ctl.control_turn(p, b);
        p.t_set(b, [deg(k[0] - c[0]), deg(k[1] - c[1]), deg(k[2] - c[2])]);
    }
}

/// a limb: its end bone and its two bones; an arm's hinge is −X, a leg's +X
#[derive(Clone, Copy)]
pub struct Limb {
    pub a: usize,
    pub b: usize,
    pub e: usize,
    pub arm: bool,
}
/// ik.ts LIMB_BONES by limb id (0 handL, 1 handR, 2 footL, 3 footR: ik.ts LIMBS' order)
pub const LIMBS: [Limb; 4] = [
    Limb { a: 5, b: 6, e: HAND_L, arm: true },
    Limb { a: 8, b: 9, e: HAND_R, arm: true },
    Limb { a: 11, b: 12, e: FOOT_L, arm: false },
    Limb { a: 14, b: 15, e: FOOT_R, arm: false },
];

/// what the person's solves share: its controls, its body, its turns kept
pub struct Solver<'a> {
    pub ctl: &'a Controls,
    pub body: &'a Body,
    pub cache: &'a mut TurnCache,
}
impl Solver<'_> {
    #[inline]
    pub fn matrices(&mut self, p: &Pose) -> [f32; NB * 12] {
        let mut m = [0.0f32; NB * 12];
        pose_matrices(self.ctl, self.body, p, self.cache, &mut m);
        m
    }
    #[inline]
    fn joint(&self, m: &[f32], b: usize) -> V3 {
        moved(m, b, &self.body.h0[b])
    }

    /// ik.ts solveLimb, its goal's turn none (the rig's goals have none: the end keeps its turn in the world)
    pub fn solve_limb(&mut self, p: &mut Pose, limb: &Limb, goal_at: &V3, pole: Option<&V3>, w: f64, limits: Option<&Limits>) {
        let (a, b, e, arm) = (limb.a, limb.b, limb.e, limb.arm);
        let rest = &self.body.h0;
        let m = self.matrices(p);
        let s = self.joint(&m, a);
        let m0 = self.joint(&m, b);
        let e0 = self.joint(&m, e);
        let target = lerp3(&e0, goal_at, w);
        let la = len(&sub(&rest[b], &rest[a]));
        let lb = len(&sub(&rest[e], &rest[b]));
        let mut to = sub(&target, &s);
        if len(&to) < 1e-5 {
            to = sub(&e0, &s);
        }
        let d = max((la - lb).abs() + 1e-4, min(len(&to), la + lb - 1e-4));
        let u = unit(&to);
        let u0 = unit(&sub(&e0, &s));
        let off0 = sub(&sub(&m0, &s), &sc(&u0, dot(&sub(&m0, &s), &u0)));
        let bent_now = len(&off0) > 0.005 && dot(&cross(&sub(&m0, &s), &sub(&e0, &m0)), &hinge_of(&m, limb)) > 0.0;
        let mut side = if let Some(pole) = pole {
            let q = lerp3(&add(&m0, &if bent_now { unit(&off0) } else { bend_side(&m, limb, &u) }), pole, w);
            sub(&sub(&q, &s), &sc(&u, dot(&sub(&q, &s), &u)))
        } else if bent_now {
            sub(&off0, &sc(&u, dot(&off0, &u)))
        } else {
            bend_side(&m, limb, &u)
        };
        if len(&side) < 1e-4 {
            side = bend_side(&m, limb, &u);
        }
        if len(&side) < 1e-6 {
            side = cross(&u, &[1.0, 0.0, 0.0]);
        }
        let n = unit(&side);
        let ca = (la * la + d * d - lb * lb) / (2.0 * la * d);
        let sa = max(0.0, 1.0 - ca * ca).sqrt();
        let mj = add(&s, &sc(&add(&sc(&u, ca), &sc(&n, sa)), la));
        let t = add(&s, &sc(&u, d));
        let tu = unit(&sub(&mj, &s));
        let tf = unit(&sub(&t, &mj));
        let mut hinge = cross(&tu, &tf);
        hinge = if len(&hinge) > 1e-6 { unit(&hinge) } else { unit(&sc(&cross(&u, &n), -1.0)) };
        let x: V3 = if arm { [-1.0, 0.0, 0.0] } else { [1.0, 0.0, 0.0] };
        let ru = unit(&sub(&rest[b], &rest[a]));
        let rf = unit(&sub(&rest[e], &rest[b]));
        let wa = mul(&frame(&tu, &hinge), &tr(&frame(&ru, &x)));
        let wb = mul(&frame(&tf, &hinge), &tr(&frame(&rf, &x)));
        let wend = rot_of(&m, e);
        set_bone_world(self.ctl, p, &m, a, &wa);
        let m1 = self.matrices(p);
        set_bone_world(self.ctl, p, &m1, b, &wb);
        let m2 = self.matrices(p);
        set_bone_world(self.ctl, p, &m2, e, &wend);
        let Some(limits) = limits else { return };
        let rest = &self.body.h0;
        clamp_pose(self.ctl, p, limits, &[a, b, e], rest);
        // (the limits may hold the limb short of its goal: a few sweeps of coordinate descent)
        let mut was = f64::INFINITY;
        for _ in 0..8 {
            let mm = self.matrices(p);
            let err = len(&sub(&self.joint(&mm, e), &target));
            if err < 0.002 || was - err < 0.0005 {
                break;
            }
            was = err;
            for bb in [b, a] {
                let mm = self.matrices(p);
                let j = self.joint(&mm, bb);
                let en = self.joint(&mm, e);
                if len(&sub(&en, &j)) < 1e-5 || len(&sub(&target, &j)) < 1e-5 {
                    continue;
                }
                let r = mul(&arc(&unit(&sub(&en, &j)), &unit(&sub(&target, &j))), &rot_of(&mm, bb));
                set_bone_world(self.ctl, p, &mm, bb, &r);
                clamp_pose(self.ctl, p, limits, &[bb], &self.body.h0);
            }
            let mm = self.matrices(p);
            set_bone_world(self.ctl, p, &mm, e, &wend);
            clamp_pose(self.ctl, p, limits, &[e], &self.body.h0);
        }
    }
}

#[inline]
fn lerp3(a: &V3, b: &V3, t: f64) -> V3 {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
/// ik.ts frame: columns d, h made square to it, their cross
#[inline]
fn frame(d: &V3, h: &V3) -> M3 {
    let x = unit(d);
    let mut y = sub(h, &sc(&x, dot(h, &x)));
    y = if len(&y) > 1e-9 { unit(&y) } else { unit(&if x[0].abs() < 0.9 { cross(&x, &[1.0, 0.0, 0.0]) } else { cross(&x, &[0.0, 1.0, 0.0]) }) };
    let z = cross(&x, &y);
    [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]
}
#[inline]
fn hinge_of(m: &[f32], limb: &Limb) -> V3 {
    app(&rot_of(m, limb.a), &if limb.arm { [-1.0, 0.0, 0.0] } else { [1.0, 0.0, 0.0] })
}
#[inline]
fn bend_side(m: &[f32], limb: &Limb, u: &V3) -> V3 {
    let s = cross(u, &hinge_of(m, limb));
    if len(&s) > 1e-6 {
        unit(&s)
    } else if limb.arm {
        unit(&[0.0, -0.6, -1.0])
    } else {
        [0.0, 0.0, 1.0]
    }
}

// ---- quaternions (x y z w)
pub type Q = [f64; 4];
#[inline]
pub fn qmat(q: &Q) -> M3 {
    let (x, y, z, w) = (q[0], q[1], q[2], q[3]);
    [
        1.0 - 2.0 * (y * y + z * z),
        2.0 * (x * y - z * w),
        2.0 * (x * z + y * w),
        2.0 * (x * y + z * w),
        1.0 - 2.0 * (x * x + z * z),
        2.0 * (y * z - x * w),
        2.0 * (x * z - y * w),
        2.0 * (y * z + x * w),
        1.0 - 2.0 * (x * x + y * y),
    ]
}
#[inline]
pub fn slerp(a: &Q, b: &Q, t: f64) -> Q {
    let mut d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    let s = if d < 0.0 { -1.0 } else { 1.0 };
    d *= s;
    if d > 0.9995 {
        let q = [a[0] + (s * b[0] - a[0]) * t, a[1] + (s * b[1] - a[1]) * t, a[2] + (s * b[2] - a[2]) * t, a[3] + (s * b[3] - a[3]) * t];
        let l = hypot(&q);
        return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
    }
    let th = acos(d);
    let k0 = sin((1.0 - t) * th) / sin(th);
    let k1 = (s * sin(t * th)) / sin(th);
    [a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1, a[3] * k0 + b[3] * k1]
}
#[inline]
pub fn euler_q(t: &V3) -> Q {
    let (cx, sx, cy, sy, cz, sz) = (cos(t[0] / 2.0), sin(t[0] / 2.0), cos(t[1] / 2.0), sin(t[1] / 2.0), cos(t[2] / 2.0), sin(t[2] / 2.0));
    [sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz]
}
#[inline]
pub fn q_euler(q: &Q) -> V3 {
    euler_of(&qmat(q))
}

/// the shoes' stance (heel.ts HeelStance): each foot's pitch, the hips' lift
#[derive(Clone, Copy)]
pub struct Heel {
    pub pitch: [f64; 2],
    pub lift: f64,
}
/// heel.ts withHeel: each foot pitched after its own turn, the hips lifted
pub fn with_heel(p: &mut Pose, s: &Heel) {
    const RAD: f64 = PI / 180.0;
    let qmul = |a: &Q, b: &Q| -> Q {
        [
            a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
            a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
            a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
            a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
        ]
    };
    for (k, b) in [FOOT_L, FOOT_R].into_iter().enumerate() {
        let was = p.t[b];
        let q = qmul(&euler_q(&[was[0] * RAD, was[1] * RAD, was[2] * RAD]), &[sin(s.pitch[k] / 2.0), 0.0, 0.0, cos(s.pitch[k] / 2.0)]);
        let e = q_euler(&q);
        p.t_set(b, [e[0] / RAD, e[1] / RAD, e[2] / RAD]);
    }
    p.at = [p.at[0], p.at[1] + s.lift, p.at[2]];
}
