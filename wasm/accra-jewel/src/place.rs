//! jewel.ts placement (with euler and fittedScale): the piece's frame to the body's rest, from its place's frame, the
//! seat's and the wearer's move and turn, the fitted size times the wearer's and a chain's rest. The same products in the
//! same order as the TypeScript; sin and cos are the page's (js.rs), so the matrix is its own to the bit.
//!
//! The wrapper hands the frame and the piece as numbers (FRAME_LEN and PARAMS_LEN f64s, laid out below); what the
//! TypeScript reads as absent (`?? [0, 0, 0]`, `?? 1`, `?? 0`) is handed as that value, which is the same arithmetic.
use crate::js;
use crate::m4::{add, m4, mul, M4, V3};

/// a frame as handed: o, x, y, z (12), has radius, radius, has surface, surface
pub const FRAME_LEN: usize = 16;
/// a placement's piece as handed:
///   0..3 the seat's move, 3..6 the wearer's, 6..9 the extra's (a chain's rest), 9 a stud's back on the skin (sit
///   'surface': 1), 10 the seat has `skin` (1), 11 its skin, 12..15 the seat's turn, 15..18 the wearer's, 18 the seat's
///   tilt, 19 the extra's, 20 the seat's size, 21 the wearer's, 22 the extra's, 23 the fit (0 as made, 1 a ring, 2 a
///   bracelet), 24 has a hole (1), 25 the hole's inner radius
pub const PARAMS_LEN: usize = 26;
pub const P_EXTRA_AT: usize = 6;
pub const P_EXTRA_TILT: usize = 19;
pub const P_EXTRA_SIZE: usize = 22;

/// the gap left between a ring's hole and the finger (m), and a bracelet's and the wrist (jewel.ts RING_ROOM,
/// BRACELET_ROOM)
const RING_ROOM: f64 = 0.0004;
const BRACELET_ROOM: f64 = 0.0025;
const RAD: f64 = js::PI / 180.0;

/// a frame read from its handed numbers
pub struct F {
    pub o: V3,
    pub x: V3,
    pub y: V3,
    pub z: V3,
    pub radius: Option<f64>,
    pub surface: Option<f64>,
}
impl F {
    pub fn read(f: &[f64]) -> F {
        let v = |i: usize| -> V3 { [f[i], f[i + 1], f[i + 2]] };
        F {
            o: v(0),
            x: v(3),
            y: v(6),
            z: v(9),
            radius: if f[12] != 0.0 { Some(f[13]) } else { None },
            surface: if f[14] != 0.0 { Some(f[15]) } else { None },
        }
    }
}

/// euler(t): x, then y, then z (R = Rz · Ry · Rx), degrees
fn euler(t: &V3) -> M4 {
    let (cx, sx) = (js::cos(t[0] * RAD), js::sin(t[0] * RAD));
    let (cy, sy) = (js::cos(t[1] * RAD), js::sin(t[1] * RAD));
    let (cz, sz) = (js::cos(t[2] * RAD), js::sin(t[2] * RAD));
    let mut m = m4();
    m[0] = cz * cy;
    m[4] = cz * sy * sx - sz * cx;
    m[8] = cz * sy * cx + sz * sx;
    m[1] = sz * cy;
    m[5] = sz * sy * sx + cz * cx;
    m[9] = sz * sy * cx - cz * sx;
    m[2] = -sy;
    m[6] = cy * sx;
    m[10] = cy * cx;
    m
}

/// fittedScale: a ring's and a bracelet's hole to the skin's radius, else as made
fn fitted_scale(p: &[f64], f: &F) -> f64 {
    let fit = p[23];
    // (`f.radius` read as JavaScript's truth: 0, NaN and none are false)
    let r = f.radius.unwrap_or(0.0);
    if (fit == 1.0 || fit == 2.0) && p[24] != 0.0 && r != 0.0 && !r.is_nan() {
        return (r + if fit == 1.0 { RING_ROOM } else { BRACELET_ROOM }) / p[25];
    }
    1.0
}

/// jewel.ts placement
pub fn placement(f: &F, p: &[f64]) -> M4 {
    let mut fm = m4();
    fm[..3].copy_from_slice(&f.x);
    fm[3] = 0.0;
    fm[4..7].copy_from_slice(&f.y);
    fm[7] = 0.0;
    fm[8..11].copy_from_slice(&f.z);
    fm[11] = 0.0;
    fm[12..15].copy_from_slice(&f.o);
    fm[15] = 1.0;
    let v = |i: usize| -> V3 { [p[i], p[i + 1], p[i + 2]] };
    let mut at = add(&add(&v(0), &v(3)), &v(6));
    // (a stud's back on the skin; a seat's own depth from it)
    if p[9] != 0.0 {
        at[2] += f.surface.unwrap_or(0.0);
    }
    if p[10] != 0.0 {
        at[2] += f.surface.unwrap_or(0.0) + p[11];
    }
    let mut t = m4();
    t[12] = at[0];
    t[13] = at[1];
    t[14] = at[2];
    let turn = add(&v(12), &v(15));
    let k = fitted_scale(p, f) * p[20] * p[21] * p[22];
    let mut s = m4();
    s[0] = k;
    s[5] = k;
    s[10] = k;
    mul(&mul(&mul(&mul(&fm, &t), &euler(&[p[18] - p[19], 0.0, 0.0])), &euler(&turn)), &s)
}
