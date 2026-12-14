//! jewel.ts placement (with euler and fittedScale): the piece's frame to the body's rest, from its place's frame, the
//! seat's and the wearer's move and turn, the fitted size times the wearer's and a chain's rest. The same products in the
//! same order as the TypeScript; sin and cos are the page's (js.rs), so the matrix is its own to the bit.
//!
//! The wrapper hands the frame and the piece as numbers (FRAME_LEN and PARAMS_LEN f64s, laid out below); what the
//! TypeScript reads as absent (`?? [0, 0, 0]`, `?? 1`, `?? 0`) is handed as that value, which is the same arithmetic.
use crate::frame::{HOLE_PLANES, HOLE_STEP, HOLE_WAYS};
use crate::js;
use crate::m4::{add, m4, mul, M4, V3};

/// a frame as handed: o, x, y, z (12), has radius, radius, has surface, surface
pub const FRAME_LEN: usize = 16;
/// a placement's piece as handed:
///   0..3 the seat's move, 3..6 the wearer's, 6..9 the extra's (a chain's rest), 9 a stud's back on the skin (sit
///   'surface': 1), 10 the seat has `skin` (1), 11 its skin, 12..15 the seat's turn, 15..18 the wearer's, 18 the seat's
///   tilt, 19 the extra's, 20 the seat's size, 21 the wearer's, 22 the extra's, 23 the fit (0 as made, 1 a ring, 2 a
///   bracelet), 24 has a hole (1), 25 the hole's inner radius, 26 its width along its axis
pub const PARAMS_LEN: usize = 27;
pub const P_EXTRA_AT: usize = 6;
pub const P_EXTRA_TILT: usize = 19;
pub const P_EXTRA_SIZE: usize = 22;

/// the gap left between a ring's hole and the finger's girth (m), and a bracelet's and the wrist (jewel.ts RING_ROOM,
/// BRACELET_ROOM)
const RING_ROOM: f64 = 0.0;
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

/// fittedScale: a bracelet's hole to the skin's radius, else as made (a ring's hole is grown to its finger: grow)
fn fitted_scale(p: &[f64], f: &F) -> f64 {
    let fit = p[23];
    // (`f.radius` read as JavaScript's truth: 0, NaN and none are false)
    let r = f.radius.unwrap_or(0.0);
    if fit == 2.0 && p[24] != 0.0 && r != 0.0 && !r.is_nan() {
        return (r + BRACELET_ROOM) / p[25];
    }
    1.0
}

/// jewel.ts ringGrow: how far a ring's hole is grown each of HOLE_WAYS ways round its own axis (the piece's own units,
/// before its size) for its hole, drawn, to be its finger's: the frame's `hole` (HOLE_PLANES × HOLE_WAYS) over the planes
/// the band covers, each way turned as the piece is into the frame, less the band's move aside; none, the girth all
/// round. Not a ring or no hole: all 0 (the TypeScript's null)
pub fn grow(f: &F, p: &[f64], hole: Option<&[f64]>) -> [f64; HOLE_WAYS] {
    let mut g = [0.0f64; HOLE_WAYS];
    if p[23] != 1.0 || p[24] == 0.0 {
        return g;
    }
    // (each way's distance to the finger, then its hull's; each way's direction round the ring's own axis)
    let mut rr = [f64::NEG_INFINITY; HOLE_WAYS];
    let (mut wc, mut ws) = ([0.0f64; HOLE_WAYS], [0.0f64; HOLE_WAYS]);
    let v = |i: usize| -> V3 { [p[i], p[i + 1], p[i + 2]] };
    let inner = p[25];
    let k = p[20] * p[21] * p[22];
    let at = add(&add(&v(0), &v(3)), &v(6));
    let rm = mul(&euler(&[p[18] - p[19], 0.0, 0.0]), &euler(&add(&v(12), &v(15))));
    let last = (HOLE_PLANES - 1) as f64;
    let lo = js::min(last, js::max(0.0, (at[1] / HOLE_STEP).floor()));
    let hi = js::min(last, js::max(lo, ((at[1] + p[26] * k) / HOLE_STEP).ceil()));
    let ways = HOLE_WAYS as f64;
    for i in 0..HOLE_WAYS {
        let a = -js::PI + (2.0 * js::PI * (i as f64 + 0.5)) / ways;
        let (c, s) = (js::cos(a), js::sin(a));
        wc[i] = c;
        ws[i] = s;
        // (the way's direction in the frame)
        let dx = rm[0] * c + rm[8] * s;
        let dz = rm[2] * c + rm[10] * s;
        let mut r = f64::NEG_INFINITY;
        if let Some(h) = hole {
            let u = ((js::atan2(dz, dx) + js::PI) / (2.0 * js::PI)) * ways - 0.5;
            let u0 = u.floor();
            let fu = u - u0;
            let k0 = ((u0 + ways) % ways) as usize;
            let k1 = if k0 == HOLE_WAYS - 1 { 0 } else { k0 + 1 };
            let mut pl = lo as usize;
            while pl <= hi as usize {
                let (h0, h1) = (h[pl * HOLE_WAYS + k0], h[pl * HOLE_WAYS + k1]);
                pl += 1;
                if h0 == f64::NEG_INFINITY {
                    continue;
                }
                let x = h0 * (1.0 - fu) + h1 * fu;
                if x > r {
                    r = x;
                }
            }
            let hy = js::hypot2(dx, dz);
            if r > f64::NEG_INFINITY && hy > 0.0 {
                r -= (at[0] * dx + at[2] * dz) / hy;
            }
        }
        if r == f64::NEG_INFINITY {
            // (`f.radius` read as JavaScript's truth)
            match f.radius {
                Some(x) if x != 0.0 && !x.is_nan() => r = x,
                _ => continue,
            }
        }
        rr[i] = r;
    }
    ring_round(&mut rr, &wc, &ws);
    for i in 0..HOLE_WAYS {
        if rr[i] > f64::NEG_INFINITY {
            g[i] = js::max((rr[i] + RING_ROOM) / k - inner, -0.5 * inner);
        }
    }
    g
}

/// how many turns round its axis a ring's smooth form keeps (jewel.ts RING_TURNS)
const RING_TURNS: usize = 4;

/// jewel.ts ringRound: a ring is rigid, its outline round its axis made its convex hull, then the hull's smooth form
/// (its mean and its first RING_TURNS turns round the axis) moved out until no way of the hull is outside it; left as
/// it is where a way has no distance or the axis is not inside
fn ring_round(r: &mut [f64; HOLE_WAYS], wc: &[f64; HOLE_WAYS], ws: &[f64; HOLE_WAYS]) {
    if !ring_hull(r, wc, ws) {
        return;
    }
    let n = HOLE_WAYS;
    let nf = n as f64;
    // (cos and sin of k times each way's angle, each from the one before: jewel.ts WAY_C, WAY_S)
    let (mut c, mut s) = ([[0.0f64; HOLE_WAYS]; RING_TURNS], [[0.0f64; HOLE_WAYS]; RING_TURNS]);
    c[0] = *wc;
    s[0] = *ws;
    for k in 1..RING_TURNS {
        for i in 0..n {
            let (pc, ps) = (c[k - 1][i], s[k - 1][i]);
            c[k][i] = pc * wc[i] - ps * ws[i];
            s[k][i] = ps * wc[i] + pc * ws[i];
        }
    }
    let mut m0 = 0.0f64;
    for i in 0..n {
        m0 += r[i];
    }
    let a0 = m0 / nf;
    let (mut a, mut b) = ([0.0f64; RING_TURNS], [0.0f64; RING_TURNS]);
    for k in 0..RING_TURNS {
        let (mut mc, mut ms) = (0.0f64, 0.0f64);
        for i in 0..n {
            mc += r[i] * c[k][i];
            ms += r[i] * s[k][i];
        }
        a[k] = (2.0 * mc) / nf;
        b[k] = (2.0 * ms) / nf;
    }
    let form = |i: usize| -> f64 {
        let mut v = a0;
        for k in 0..RING_TURNS {
            v += a[k] * c[k][i] + b[k] * s[k][i];
        }
        v
    };
    let mut up = f64::NEG_INFINITY;
    for i in 0..n {
        let d = r[i] - form(i);
        if d > up {
            up = d;
        }
    }
    for i in 0..n {
        r[i] = form(i) + up;
    }
}

/// jewel.ts ringHull: the outline round a ring's axis made the convex hull of its points and read again along each
/// way (only ever further out); false, r as it was, where a way has no distance or the axis is not inside
fn ring_hull(r: &mut [f64; HOLE_WAYS], wc: &[f64; HOLE_WAYS], ws: &[f64; HOLE_WAYS]) -> bool {
    let n = HOLE_WAYS;
    let mut s0 = 0usize;
    for i in 0..n {
        if !(r[i] > 0.0) || r[i] == f64::INFINITY {
            return false;
        }
        if r[i] > r[s0] {
            s0 = i;
        }
    }
    let (mut x, mut z) = ([0.0f64; HOLE_WAYS + 1], [0.0f64; HOLE_WAYS + 1]);
    let mut m = 0usize;
    for j in 0..=n {
        let i = (s0 + j) % n;
        let (px, pz) = (r[i] * wc[i], r[i] * ws[i]);
        while m >= 2 && (x[m - 1] - x[m - 2]) * (pz - z[m - 1]) - (z[m - 1] - z[m - 2]) * (px - x[m - 1]) <= 0.0 {
            m -= 1;
        }
        x[m] = px;
        z[m] = pz;
        m += 1;
    }
    // (the last is the first again)
    m -= 1;
    if m < 3 {
        return false;
    }
    for i in 0..n {
        let (c, s) = (wc[i], ws[i]);
        let mut t = f64::INFINITY;
        for e in 0..m {
            let e1 = if e + 1 == m { 0 } else { e + 1 };
            let (nx, nz) = (z[e1] - z[e], x[e] - x[e1]);
            let den = nx * c + nz * s;
            if den <= 0.0 {
                continue;
            }
            let te = (nx * x[e] + nz * z[e]) / den;
            if te < t {
                t = te;
            }
        }
        if t < f64::INFINITY && t > r[i] {
            r[i] = t;
        }
    }
    true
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
    let k = fitted_scale(p, f) * p[20] * p[21] * p[22];
    let mut at = add(&add(&v(0), &v(3)), &v(6));
    // (a stud's back on the skin; a seat's own depth from it)
    if p[9] != 0.0 {
        at[2] += f.surface.unwrap_or(0.0);
    }
    if p[10] != 0.0 {
        at[2] += f.surface.unwrap_or(0.0) + p[11];
    }
    // (a ring's near edge at its finger's base: the frame's origin)
    if p[23] == 1.0 && p[24] != 0.0 {
        at[1] += (p[26] / 2.0) * k;
    }
    let mut t = m4();
    t[12] = at[0];
    t[13] = at[1];
    t[14] = at[2];
    let turn = add(&v(12), &v(15));
    let mut s = m4();
    s[0] = k;
    s[5] = k;
    s[10] = k;
    mul(&mul(&mul(&mul(&fm, &t), &euler(&[p[18] - p[19], 0.0, 0.0])), &euler(&turn)), &s)
}
