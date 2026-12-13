//! The foot (shoe.ts): its points carried by a map (mapPoints), its frame from its footprint (footFrame,
//! heelBallAxis), a point in it (inFrame), and a rest point stood in a stance with its toes kept flat (stancer).

use crate::js::{self, at32, max, min};
use crate::m4::{apply, dot, invert, mul, M4};

/// the ball's line across the foot, as a share of the foot's length from the heel (shoe.ts BALL_AT)
pub const BALL_AT: f64 = 0.74;

/// shoe.ts FootFrame
#[derive(Clone, Copy, Debug)]
pub struct Frame {
    pub origin: [f64; 3],
    pub fwd: [f64; 3],
    pub lat: [f64; 3],
    pub length: f64,
    pub floor: f64,
    pub ball: Option<[f64; 3]>,
}
impl Frame {
    pub const ZERO: Frame = Frame { origin: [0.0; 3], fwd: [0.0; 3], lat: [0.0; 3], length: 0.0, floor: 0.0, ball: None };
}

/// shoe.ts mapPoints: `verts` of `pos` carried by `k`, packed (stored as a Float32Array stores) into `out`
pub fn map_points(pos: &[f32], verts: &[u32], k: &M4, out: &mut Vec<f32>) {
    out.clear();
    out.reserve(3 * verts.len());
    for &v in verts {
        let o = 3 * v as usize;
        let q = apply(k, [at32(pos, o), at32(pos, o + 1), at32(pos, o + 2)]);
        out.push(q[0] as f32);
        out.push(q[1] as f32);
        out.push(q[2] as f32);
    }
}

/// shoe.ts inFrame: a point's across, up and along in a (left) frame
#[inline(always)]
pub fn in_frame(f: &Frame, p: [f64; 3]) -> [f64; 3] {
    let d = [p[0] - f.origin[0], p[1] - f.origin[1], p[2] - f.origin[2]];
    [dot(d, f.lat), d[1], dot(d, f.fwd)]
}

/// shoe.ts footFrame: the foot's frame from its points (`pts`, packed: mapPoints), `mirror` the right foot's
pub fn foot_frame(pts: &[f32], mirror: bool, ball: Option<[f64; 3]>) -> Frame {
    let sx = if mirror { -1.0 } else { 1.0 };
    let n0 = pts.len() / 3;
    let y = |v: usize| pts[3 * v + 1] as f64;
    let mut floor = f64::INFINITY;
    for v in 0..n0 {
        floor = min(floor, y(v));
    }
    let (mut n, mut cx, mut cz) = (0.0f64, 0.0f64, 0.0f64);
    for v in 0..n0 {
        if y(v) > floor + 0.02 {
            continue;
        }
        n += 1.0;
        cx += sx * pts[3 * v] as f64;
        cz += pts[3 * v + 2] as f64;
    }
    cx /= n;
    cz /= n;
    let (mut xx, mut xz, mut zz) = (0.0f64, 0.0f64, 0.0f64);
    for v in 0..n0 {
        if y(v) > floor + 0.02 {
            continue;
        }
        let dx = sx * pts[3 * v] as f64 - cx;
        let dz = pts[3 * v + 2] as f64 - cz;
        xx += dx * dx;
        xz += dx * dz;
        zz += dz * dz;
    }
    let th = 0.5 * js::atan2(2.0 * xz, xx - zz);
    let mut fwd = [js::cos(th), 0.0, js::sin(th)];
    // (the long axis of a footprint: the larger of the two; toward the toes, +z)
    if fwd[2].abs() < fwd[0].abs() {
        fwd = [-fwd[2], 0.0, fwd[0]];
    }
    if fwd[2] < 0.0 {
        fwd = [-fwd[0], 0.0, -fwd[2]];
    }
    // (then the heel's middle to the ball's middle)
    let mut fp: Vec<f64> = Vec::with_capacity(2 * n0);
    for v in 0..n0 {
        if y(v) <= floor + 0.02 {
            fp.push(sx * pts[3 * v] as f64);
            fp.push(pts[3 * v + 2] as f64);
        }
    }
    let hb = heel_ball_axis(&fp, [fwd[0], fwd[2]]);
    let fwd = [hb[0], 0.0, hb[1]];
    let lat = [fwd[2], 0.0, -fwd[0]];
    let (mut a0, mut a1, mut c0, mut c1) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY);
    for v in 0..n0 {
        let dx = sx * pts[3 * v] as f64 - cx;
        let dz = pts[3 * v + 2] as f64 - cz;
        let a = dx * fwd[0] + dz * fwd[2];
        a0 = min(a0, a);
        a1 = max(a1, a);
        if y(v) > floor + 0.02 {
            continue;
        }
        let c = dx * lat[0] + dz * lat[2];
        c0 = min(c0, c);
        c1 = max(c1, c);
    }
    let cm = (c0 + c1) / 2.0;
    let origin = [cx + fwd[0] * a0 + lat[0] * cm, 0.0, cz + fwd[2] * a0 + lat[2] * cm];
    Frame { origin, fwd, lat, length: a1 - a0, floor, ball }
}

/// shoe.ts heelBallAxis: the long axis through the heel's middle and the ball's middle of a footprint (`xz`, pairs),
/// near `ax`
pub fn heel_ball_axis(xz: &[f64], ax: [f64; 2]) -> [f64; 2] {
    let n = xz.len() / 2;
    let lat = [ax[1], -ax[0]];
    let (mut a0, mut a1) = (f64::INFINITY, f64::NEG_INFINITY);
    for i in 0..n {
        let a = xz[2 * i] * ax[0] + xz[2 * i + 1] * ax[1];
        if a < a0 {
            a0 = a;
        }
        if a > a1 {
            a1 = a;
        }
    }
    let len = a1 - a0;
    if !(len > 0.0) {
        return ax;
    }
    // (f, mid, w)
    let slice = |f: f64| -> Option<(f64, f64, f64)> {
        let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
        for i in 0..n {
            let (x, z) = (xz[2 * i], xz[2 * i + 1]);
            if ((x * ax[0] + z * ax[1] - a0) / len - f).abs() >= 0.04 {
                continue;
            }
            let c = x * lat[0] + z * lat[1];
            if c < lo {
                lo = c;
            }
            if c > hi {
                hi = c;
            }
        }
        if hi > lo {
            Some((f, (lo + hi) / 2.0, hi - lo))
        } else {
            None
        }
    };
    let heel = slice(0.1);
    let mut ball: Option<(f64, f64, f64)> = None;
    for k in 0..=25 {
        let s = slice(0.55 + k as f64 / 100.0);
        if let Some(s) = s {
            if ball.is_none_or(|b| s.2 > b.2) {
                ball = Some(s);
            }
        }
    }
    let (Some(heel), Some(ball)) = (heel, ball) else { return ax };
    let along = (ball.0 - heel.0) * len;
    let across = ball.1 - heel.1;
    let d = js::hypot(along, across);
    [(ax[0] * along + lat[0] * across) / d, (ax[1] * along + lat[1] * across) / d]
}

/// shoe.ts stancer: a rest point of a foot stood in a stance (`k` its foot's map there, `k0` at the rest pose, where
/// `frame` was taken), the toes in front of their joints turned back by the foot's pitch about them
pub struct Stancer {
    r: M4,
    k0: M4,
    sx: f64,
    l: f64,
    ball: [f64; 3],
    origin: [f64; 3],
    fwd: [f64; 3],
    at: f64,
}
impl Stancer {
    pub fn new(frame: &Frame, right: bool, k0: &M4, k: &M4) -> Stancer {
        let r = mul(k, &invert(k0));
        let sx = if right { -1.0 } else { 1.0 };
        let l = frame.length;
        let ball = frame.ball.unwrap_or([
            sx * (frame.origin[0] + frame.fwd[0] * BALL_AT * l),
            frame.floor + 0.018,
            frame.origin[2] + frame.fwd[2] * BALL_AT * l,
        ]);
        let mut s = Stancer { r, k0: *k0, sx, l, ball, origin: frame.origin, fwd: frame.fwd, at: 0.0 };
        s.at = s.along(ball) / l;
        s
    }
    #[inline(always)]
    fn along(&self, q: [f64; 3]) -> f64 {
        (self.sx * q[0] - self.origin[0]) * self.fwd[0] + (q[2] - self.origin[2]) * self.fwd[2]
    }
    #[inline]
    pub fn stand(&self, p: [f64; 3]) -> [f64; 3] {
        let mut q = apply(&self.k0, p);
        let t = min(1.0, max(0.0, (self.along(q) / self.l - (self.at - 0.03)) / 0.06));
        let w = t * t * (3.0 - 2.0 * t);
        if w > 0.0 {
            let (b, r) = (self.ball, &self.r);
            let d = [q[0] - b[0], q[1] - b[1], q[2] - b[2]];
            // (Rᵀ d: the turn undone)
            let bb = [
                b[0] + r[0] * d[0] + r[1] * d[1] + r[2] * d[2],
                b[1] + r[4] * d[0] + r[5] * d[1] + r[6] * d[2],
                b[2] + r[8] * d[0] + r[9] * d[1] + r[10] * d[2],
            ];
            q[0] += w * (bb[0] - q[0]);
            q[1] += w * (bb[1] - q[1]);
            q[2] += w * (bb[2] - q[2]);
        }
        apply(&self.r, q)
    }
}
