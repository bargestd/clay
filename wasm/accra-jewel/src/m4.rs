//! The small maths the jewellery's TypeScript uses, in the same steps: shoes/shoe.ts's 4 × 4 matrices (columns, as
//! three's elements: m4, mul, apply, fromRows, boneMap), jewel.ts's vectors (sub, add, sc, dot, cross, len, unit, flat,
//! turnBy) and contract.ts's quaternions and socket frames (quatOf, quatMul, frameOf). Ported on our side (CLAUDE.md:
//! the files they come from are not edited), each the same operations in the same order as its TypeScript, in f64.
use crate::js;

pub type V3 = [f64; 3];
pub type Quat = [f64; 4];
/// a 4 × 4 matrix by columns (THREE's elements)
pub type M4 = [f64; 16];

// ---- shoe.ts
/// m4(): the identity
#[inline]
pub fn m4() -> M4 {
    let mut m = [0.0; 16];
    m[0] = 1.0;
    m[5] = 1.0;
    m[10] = 1.0;
    m[15] = 1.0;
    m
}
/// mul(a, b): a · b (each sum from 0, k in order)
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
/// apply(m, p): m's map of the point p
#[inline]
pub fn apply(m: &M4, x: f64, y: f64, z: f64) -> V3 {
    [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    ]
}
/// fromRows(r, o): a 3 × 4 matrix by rows at `o` (the street's, the rest maps')
#[inline]
pub fn from_rows(r: &[f32], o: usize) -> M4 {
    let mut m = m4();
    for i in 0..3 {
        for j in 0..4 {
            m[j * 4 + i] = js::at32(r, o + i * 4 + j);
        }
    }
    m
}
/// boneMap(street, fromRest, b): the street bone b's map from the rest to the pose
#[inline]
pub fn bone_map(street: &[f32], from_rest: &[f32], b: usize) -> M4 {
    mul(&from_rows(street, 12 * b), &from_rows(from_rest, 12 * b))
}

// ---- jewel.ts
#[inline(always)]
pub fn sub(a: &V3, b: &V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
#[inline(always)]
pub fn add(a: &V3, b: &V3) -> V3 {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
#[inline(always)]
pub fn sc(a: &V3, k: f64) -> V3 {
    [a[0] * k, a[1] * k, a[2] * k]
}
#[inline(always)]
pub fn dot(a: &V3, b: &V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
#[inline(always)]
pub fn cross(a: &V3, b: &V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
/// Math.hypot(a[0], a[1], a[2])
#[inline(always)]
pub fn len(a: &V3) -> f64 {
    js::hypot3(a[0], a[1], a[2])
}
/// a / (len(a) || 1)
#[inline]
pub fn unit(a: &V3) -> V3 {
    let l = js::or1(len(a));
    [a[0] / l, a[1] / l, a[2] / l]
}
/// `a` made square to the unit `n`
#[inline]
pub fn flat(a: &V3, n: &V3) -> V3 {
    unit(&sub(a, &sc(n, dot(a, n))))
}
/// a quaternion's turn of a vector (jewel.ts turnBy)
#[inline]
pub fn turn_by(q: &Quat, v: &V3) -> V3 {
    let u: V3 = [q[0], q[1], q[2]];
    let w = q[3];
    let t = sc(&cross(&u, v), 2.0);
    add(&add(v, &sc(&t, w)), &cross(&u, &t))
}
/// the conjugate (jewel.ts conj)
#[inline]
pub fn conj(q: &Quat) -> Quat {
    [-q[0], -q[1], -q[2], q[3]]
}

// ---- contract.ts
/// quatMul(a, b)
#[inline]
pub fn quat_mul(a: &Quat, b: &Quat) -> Quat {
    [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ]
}
/// quatOf(R): a rotation matrix (rows) as a quaternion (x, y, z, w)
pub fn quat_of(r: &[f64; 9]) -> Quat {
    let tr = r[0] + r[4] + r[8];
    let (x, y, z, w);
    if tr > 0.0 {
        let s = (tr + 1.0).sqrt() * 2.0;
        w = 0.25 * s;
        x = (r[7] - r[5]) / s;
        y = (r[2] - r[6]) / s;
        z = (r[3] - r[1]) / s;
    } else if r[0] > r[4] && r[0] > r[8] {
        let s = (1.0 + r[0] - r[4] - r[8]).sqrt() * 2.0;
        w = (r[7] - r[5]) / s;
        x = 0.25 * s;
        y = (r[1] + r[3]) / s;
        z = (r[2] + r[6]) / s;
    } else if r[4] > r[8] {
        let s = (1.0 + r[4] - r[0] - r[8]).sqrt() * 2.0;
        w = (r[2] - r[6]) / s;
        x = (r[1] + r[3]) / s;
        y = 0.25 * s;
        z = (r[5] + r[7]) / s;
    } else {
        let s = (1.0 + r[8] - r[0] - r[4]).sqrt() * 2.0;
        w = (r[3] - r[1]) / s;
        x = (r[2] + r[6]) / s;
        y = (r[5] + r[7]) / s;
        z = 0.25 * s;
    }
    let l = js::or1(js::hypot4(x, y, z, w));
    [x / l, y / l, z / l, w / l]
}
/// contract.ts frameOf: the triangle i j k's frame (rows: its first edge, n × that, n)
pub fn frame_of(p: &[f32], i: usize, j: usize, k: usize) -> [f64; 9] {
    let g = |v: usize, a: usize| js::at32(p, v * 3 + a);
    let mut ex = g(j, 0) - g(i, 0);
    let mut ey = g(j, 1) - g(i, 1);
    let mut ez = g(j, 2) - g(i, 2);
    let l = js::or1(js::hypot3(ex, ey, ez));
    ex /= l;
    ey /= l;
    ez /= l;
    let (ux, uy, uz) = (g(j, 0) - g(i, 0), g(j, 1) - g(i, 1), g(j, 2) - g(i, 2));
    let (vx, vy, vz) = (g(k, 0) - g(i, 0), g(k, 1) - g(i, 1), g(k, 2) - g(i, 2));
    let mut nx = uy * vz - uz * vy;
    let mut ny = uz * vx - ux * vz;
    let mut nz = ux * vy - uy * vx;
    let nl = js::or1(js::hypot3(nx, ny, nz));
    nx /= nl;
    ny /= nl;
    nz /= nl;
    [ex, ey, ez, ny * ez - nz * ey, nz * ex - nx * ez, nx * ey - ny * ex, nx, ny, nz]
}
