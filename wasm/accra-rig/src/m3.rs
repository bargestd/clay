//! src/npc/pose.ts's vectors and 3 × 3 turns (by rows), the same operations in the same order: a product's sum starts
//! from 0 as `mul`'s array of zeros does (so a −0 term comes out +0 as it does there), `unit` multiplies by the
//! reciprocal, `rad` is (d·π)/180.
use crate::jsmath::{cos, sin, PI};

pub type M3 = [f64; 9];
pub type V3 = [f64; 3];

pub const EYE: M3 = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];

#[inline]
pub fn mul(a: &M3, b: &M3) -> M3 {
    let mut o = [0.0f64; 9];
    for i in 0..3 {
        for j in 0..3 {
            let mut s = 0.0f64;
            for k in 0..3 {
                s += a[i * 3 + k] * b[k * 3 + j];
            }
            o[i * 3 + j] = s;
        }
    }
    o
}
#[inline]
pub fn app(a: &M3, v: &V3) -> V3 {
    [
        a[0] * v[0] + a[1] * v[1] + a[2] * v[2],
        a[3] * v[0] + a[4] * v[1] + a[5] * v[2],
        a[6] * v[0] + a[7] * v[1] + a[8] * v[2],
    ]
}
#[inline]
pub fn tr(a: &M3) -> M3 {
    [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]
}
#[inline]
pub fn rx(a: f64) -> M3 {
    let c = cos(a);
    let s = sin(a);
    [1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c]
}
#[inline]
pub fn ry(a: f64) -> M3 {
    let c = cos(a);
    let s = sin(a);
    [c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c]
}
#[inline]
pub fn rz(a: f64) -> M3 {
    let c = cos(a);
    let s = sin(a);
    [c, -s, 0.0, s, c, 0.0, 0.0, 0.0, 1.0]
}
#[inline]
pub fn add(a: &V3, b: &V3) -> V3 {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
#[inline]
pub fn sub(a: &V3, b: &V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
#[inline]
pub fn sc(a: &V3, k: f64) -> V3 {
    [a[0] * k, a[1] * k, a[2] * k]
}
#[inline]
pub fn dot(a: &V3, b: &V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
#[inline]
pub fn len(a: &V3) -> f64 {
    dot(a, a).sqrt()
}
#[inline]
pub fn cross(a: &V3, b: &V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
#[inline]
pub fn unit(a: &V3) -> V3 {
    sc(a, 1.0 / len(a))
}
#[inline]
pub fn rad(d: f64) -> f64 {
    (d * PI) / 180.0
}
/// (x·180)/π, the `deg` of skeleton.ts, controller.ts and ik.ts
#[inline]
pub fn deg(x: f64) -> f64 {
    (x * 180.0) / PI
}

/// a turn of `a` radians about the unit axis `u` (pose.ts axisTurn; ik.ts axisAngle is the same)
#[inline]
pub fn axis_turn(u: &V3, a: f64) -> M3 {
    let c = cos(a);
    let s = sin(a);
    let t = 1.0 - c;
    let (x, y, z) = (u[0], u[1], u[2]);
    [
        t * x * x + c,
        t * x * y - s * z,
        t * x * z + s * y,
        t * x * y + s * z,
        t * y * y + c,
        t * y * z - s * x,
        t * x * z - s * y,
        t * y * z + s * x,
        t * z * z + c,
    ]
}

/// THREE.Matrix4.multiplyMatrices(a, b) on elements (4 × 4 by columns): each sum in its order, a·b
#[inline]
pub fn mul4(ae: &[f64; 16], be: &[f64; 16], te: &mut [f64; 16]) {
    let (a11, a12, a13, a14) = (ae[0], ae[4], ae[8], ae[12]);
    let (a21, a22, a23, a24) = (ae[1], ae[5], ae[9], ae[13]);
    let (a31, a32, a33, a34) = (ae[2], ae[6], ae[10], ae[14]);
    let (a41, a42, a43, a44) = (ae[3], ae[7], ae[11], ae[15]);
    let (b11, b12, b13, b14) = (be[0], be[4], be[8], be[12]);
    let (b21, b22, b23, b24) = (be[1], be[5], be[9], be[13]);
    let (b31, b32, b33, b34) = (be[2], be[6], be[10], be[14]);
    let (b41, b42, b43, b44) = (be[3], be[7], be[11], be[15]);
    te[0] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41;
    te[4] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42;
    te[8] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43;
    te[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44;
    te[1] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41;
    te[5] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42;
    te[9] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43;
    te[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44;
    te[2] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41;
    te[6] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42;
    te[10] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43;
    te[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44;
    te[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41;
    te[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42;
    te[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43;
    te[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44;
}
