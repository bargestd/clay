//! shoe.ts's matrices: 4 × 4 by columns (THREE's elements), f64 as JavaScript's numbers, each sum in the
//! TypeScript's order (wasm has no fused multiply-add, so a product and a sum are rounded as V8 rounds them).

use crate::js::{self, at32};

pub type M4 = [f64; 16];
pub const I4: M4 = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
/// x → −x (shoe.ts MIRROR)
pub const MIRROR: M4 = [-1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];

/// shoe.ts mul
#[inline]
pub fn mul(a: &M4, b: &M4) -> M4 {
    let mut o = [0.0; 16];
    for c in 0..4 {
        for r in 0..4 {
            let mut s = 0.0;
            for k in 0..4 {
                s += a[k * 4 + r] * b[c * 4 + k];
            }
            o[c * 4 + r] = s;
        }
    }
    o
}
/// shoe.ts apply
#[inline(always)]
pub fn apply(m: &M4, p: [f64; 3]) -> [f64; 3] {
    let (x, y, z) = (p[0], p[1], p[2]);
    [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    ]
}
/// shoe.ts invert (a rigid map with a scale: its 3 × 3 inverted, the move taken back)
pub fn invert(m: &M4) -> M4 {
    let (a, b, c, d, e, f, g, h, i) = (m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]);
    let aa = e * i - f * h;
    let bc = -(d * i - f * g);
    let cc = d * h - e * g;
    let det = a * aa + b * bc + c * cc;
    let k = 1.0 / det;
    let mut o = [0.0; 16];
    o[0] = aa * k;
    o[4] = -(b * i - c * h) * k;
    o[8] = (b * f - c * e) * k;
    o[1] = bc * k;
    o[5] = (a * i - c * g) * k;
    o[9] = -(a * f - c * d) * k;
    o[2] = cc * k;
    o[6] = -(a * h - b * g) * k;
    o[10] = (a * e - b * d) * k;
    let t = [m[12], m[13], m[14]];
    o[12] = -(o[0] * t[0] + o[4] * t[1] + o[8] * t[2]);
    o[13] = -(o[1] * t[0] + o[5] * t[1] + o[9] * t[2]);
    o[14] = -(o[2] * t[0] + o[6] * t[1] + o[10] * t[2]);
    o[15] = 1.0;
    o
}
/// shoe.ts fromRows: a 3 × 4 matrix by rows at `o` (a read past the end: undefined, NaN)
#[inline]
pub fn from_rows(r: &[f32], o: usize) -> M4 {
    let mut m = I4;
    for i in 0..3 {
        for j in 0..4 {
            m[j * 4 + i] = at32(r, o + i * 4 + j);
        }
    }
    m
}
/// shoe.ts rotX, rotY, rotZ (the page's cos and sin)
pub fn rot_x(a: f64) -> M4 {
    let (c, s) = (js::cos(a), js::sin(a));
    let mut m = I4;
    m[5] = c;
    m[6] = s;
    m[9] = -s;
    m[10] = c;
    m
}
pub fn rot_y(a: f64) -> M4 {
    let (c, s) = (js::cos(a), js::sin(a));
    let mut m = I4;
    m[0] = c;
    m[2] = -s;
    m[8] = s;
    m[10] = c;
    m
}
pub fn rot_z(a: f64) -> M4 {
    let (c, s) = (js::cos(a), js::sin(a));
    let mut m = I4;
    m[0] = c;
    m[1] = s;
    m[4] = -s;
    m[5] = c;
    m
}
/// shoe.ts dot
#[inline(always)]
pub fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
