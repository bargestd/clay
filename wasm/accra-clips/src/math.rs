//! Turns and places, as plain arrays: quaternions x, y, z, w; matrices by rows. Model space: X the person's left, Y up,
//! Z forward, feet on y = 0.
pub type Q = [f32; 4];
pub type V = [f32; 3];
pub type M = [[f32; 3]; 3];

#[inline]
pub fn qmul(a: Q, b: Q) -> Q {
    [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ]
}
#[inline]
pub fn qinv(a: Q) -> Q {
    [-a[0], -a[1], -a[2], a[3]]
}
#[inline]
pub fn qdot(a: Q, b: Q) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
}
#[inline]
pub fn qnorm(a: Q) -> Q {
    let l = qdot(a, a).sqrt().max(1e-12);
    [a[0] / l, a[1] / l, a[2] / l, a[3] / l]
}
#[inline]
pub fn nlerp(a: Q, b: Q, t: f32) -> Q {
    let s = if qdot(a, b) < 0.0 { -t } else { t };
    let u = 1.0 - t;
    qnorm([a[0] * u + b[0] * s, a[1] * u + b[1] * s, a[2] * u + b[2] * s, a[3] * u + b[3] * s])
}
#[inline]
pub fn lerp(a: V, b: V, t: f32) -> V {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
/// a turn's matrix, by rows
#[inline]
pub fn mat(q: Q) -> M {
    let [x, y, z, w] = q;
    let (x2, y2, z2) = (x + x, y + y, z + z);
    let (xx, yy, zz) = (x * x2, y * y2, z * z2);
    let (xy, xz, yz) = (x * y2, x * z2, y * z2);
    let (wx, wy, wz) = (w * x2, w * y2, w * z2);
    [[1.0 - yy - zz, xy - wz, xz + wy], [xy + wz, 1.0 - xx - zz, yz - wx], [xz - wy, yz + wx, 1.0 - xx - yy]]
}
#[inline]
pub fn mv(m: &M, v: V) -> V {
    [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]]
}
#[inline]
pub fn mm(a: &M, b: &M) -> M {
    core::array::from_fn(|i| core::array::from_fn(|j| a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]))
}
#[inline]
pub fn qv(q: Q, v: V) -> V {
    mv(&mat(q), v)
}
/// the turn of a pure turn's matrix (by rows)
pub fn quat(m: &M) -> Q {
    let t = m[0][0] + m[1][1] + m[2][2];
    let q = if t > 0.0 {
        let s = (t + 1.0).sqrt() * 2.0;
        [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, 0.25 * s]
    } else if m[0][0] > m[1][1] && m[0][0] > m[2][2] {
        let s = (1.0 + m[0][0] - m[1][1] - m[2][2]).sqrt() * 2.0;
        [0.25 * s, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s, (m[2][1] - m[1][2]) / s]
    } else if m[1][1] > m[2][2] {
        let s = (1.0 + m[1][1] - m[0][0] - m[2][2]).sqrt() * 2.0;
        [(m[0][1] + m[1][0]) / s, 0.25 * s, (m[1][2] + m[2][1]) / s, (m[0][2] - m[2][0]) / s]
    } else {
        let s = (1.0 + m[2][2] - m[0][0] - m[1][1]).sqrt() * 2.0;
        [(m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, 0.25 * s, (m[1][0] - m[0][1]) / s]
    };
    qnorm(q)
}
/// what a turn is in the mirror (left for right)
#[inline]
pub fn mirror(q: Q) -> Q {
    [q[0], -q[1], -q[2], q[3]]
}
#[inline]
pub fn add(a: V, b: V) -> V {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
#[inline]
pub fn sub(a: V, b: V) -> V {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
#[inline]
pub fn mul(a: V, k: f32) -> V {
    [a[0] * k, a[1] * k, a[2] * k]
}
#[inline]
pub fn dot(a: V, b: V) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
#[inline]
pub fn cross(a: V, b: V) -> V {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
#[inline]
pub fn len(a: V) -> f32 {
    dot(a, a).sqrt()
}
/// `a` a metre long, or `or` where it has no length
#[inline]
pub fn unit(a: V, or: V) -> V {
    let l = len(a);
    if l > 1e-6 {
        mul(a, 1.0 / l)
    } else {
        or
    }
}
/// the turn whose axes (as columns) are these three
pub fn from_axes(x: V, y: V, z: V) -> Q {
    quat(&[[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]])
}

/// IEEE half of a float, rounded to the nearest (even on a tie)
#[inline]
pub fn half(v: f32) -> u16 {
    let x = v.to_bits();
    let s = ((x >> 16) & 0x8000) as u16;
    let a = x & 0x7fff_ffff;
    if a >= 0x4780_0000 {
        return s | 0x7c00; // (past a half's reach)
    }
    if a < 0x3880_0000 {
        // a subnormal half: 2^-24 the unit
        let r = (f32::from_bits(a) * 16_777_216.0).round_ties_even();
        return s | r as u16;
    }
    let r = a - 0x3800_0000;
    let mut h = r >> 13;
    let rest = r & 0x1fff;
    if rest > 0x1000 || (rest == 0x1000 && h & 1 == 1) {
        h += 1;
    }
    s | h as u16
}
/// a half as a float
#[inline]
pub fn unhalf(h: u16) -> f32 {
    let s = ((h & 0x8000) as u32) << 16;
    let e = (h >> 10) & 0x1f;
    let m = (h & 0x3ff) as u32;
    if e == 0 {
        let v = m as f32 / 16_777_216.0;
        return if s != 0 { -v } else { v };
    }
    f32::from_bits(s | ((e as u32 + 112) << 23) | (m << 13))
}
