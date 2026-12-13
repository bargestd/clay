//! The fit stood (shoe.ts): the shoe's measures and hide maps, the fit eased across to the wearer's foot
//! (easeAcross), the shoe's placement (placement), the toes squeezed (squeezeMoves) and a boot's shaft (shaftWeight,
//! deepInShaft).

use crate::foot::{in_frame, Frame, BALL_AT};
use crate::js::{max, min, rd32, rd64, round};
use crate::m4::{apply, invert, mul, rot_x, rot_y, rot_z, M4, I4, MIRROR};

/// the hide maps' cells a side, and a map's cells (shoe.ts HIDE_N)
pub const HIDE_N: f64 = 64.0;
pub const NN: f64 = 4096.0;
/// the measures' stations along a shoe (shoe.ts STATIONS)
pub const STATIONS: f64 = 40.0;
/// the most the auto fit points a foot (degrees, shoe.ts MAX_PITCH)
pub const MAX_PITCH: f64 = 45.0;
/// shoe.ts EASE
const EASE_PITCH: f64 = 20.0;
const EASE_OVER: f64 = 0.006;
const EASE_ROOM: f64 = 0.003;
const EASE_LEFT: f64 = 0.0015;
const EASE_ACROSS: f64 = 0.012;
const EASE_WIDE: f64 = 0.12;
/// shoe.ts SHAFT
pub const SHAFT_LEAST: f64 = 0.06;
const SHAFT_FROM: f64 = -0.02;
const SHAFT_OVER: f64 = 0.09;
const RAD: f64 = std::f64::consts::PI / 180.0;

/// shoe.ts ShoeFit (the left foot's)
#[derive(Clone, Copy, Debug)]
pub struct Fit {
    pub size: f64,
    pub stretch: [f64; 3],
    pub at: [f64; 3],
    pub turn: [f64; 3],
    pub pitch: f64,
    /// (the hips' lift: the stance's, made on the page)
    #[allow(dead_code)]
    pub lift: f64,
    pub squeeze: f64,
    pub auto: bool,
}

/// shoe.ts ShoeMeasures, what is read of it here: `back` and `front` None where null
pub struct Measures {
    pub size: [f64; 3],
    pub inner_width: Vec<f64>,
    pub inner_mid: Vec<f64>,
    pub back: Option<f64>,
    pub front: Option<f64>,
}

/// a side's hide maps (HIDE_MAPS, HIDE_N² each) and their box (lo xyz, hi xyz)
pub struct Hide {
    pub maps: Vec<f32>,
    pub lo: [f64; 3],
    pub hi: [f64; 3],
}

/// shoe.ts cell: the cell of `u` in [lo, hi) (−1 out of it; NaN stays NaN, as Math.floor's does)
#[inline(always)]
pub fn cell(u: f64, lo: f64, hi: f64) -> f64 {
    let i = (((u - lo) / (hi - lo)) * HIDE_N).floor();
    if i < 0.0 || i >= HIDE_N {
        -1.0
    } else {
        i
    }
}
/// shoe.ts stationOf
#[inline(always)]
pub fn station_of(m: &Measures, z: f64) -> f64 {
    max(0.0, min(STATIONS - 1.0, round((z / m.size[2]) * STATIONS - 0.5)))
}
/// shoe.ts shoeScale
#[inline(always)]
pub fn shoe_scale(fit: &Fit, frame: &Frame, length: f64) -> f64 {
    (fit.size * frame.length) / length
}

/// shoe.ts placement: the shoe's frame to the world in the stance, on the left foot's frame or (`right`) the right's,
/// the fit mirrored
pub fn placement(frame: &Frame, fit: &Fit, length: f64, right: bool) -> M4 {
    let s = shoe_scale(fit, frame, length);
    let l = frame.length;
    let (fwd, lat) = (frame.fwd, frame.lat);
    let mut f = I4;
    f[0] = lat[0];
    f[1] = lat[1];
    f[2] = lat[2];
    f[4] = 0.0;
    f[5] = 1.0;
    f[6] = 0.0;
    f[8] = fwd[0];
    f[9] = fwd[1];
    f[10] = fwd[2];
    f[12] = frame.origin[0] + l * (fit.at[0] * lat[0] + fit.at[2] * fwd[0]);
    f[13] = frame.origin[1] + l * fit.at[1];
    f[14] = frame.origin[2] + l * (fit.at[0] * lat[2] + fit.at[2] * fwd[2]);
    let t = mul(&rot_y(fit.turn[1] * RAD), &mul(&rot_x(-fit.turn[0] * RAD), &rot_z(fit.turn[2] * RAD)));
    let mut sm = I4;
    sm[0] = s * fit.stretch[0];
    sm[5] = s * fit.stretch[1];
    sm[10] = s * fit.stretch[2];
    let m = mul(&f, &mul(&t, &sm));
    if right {
        mul(&MIRROR, &mul(&m, &MIRROR))
    } else {
        m
    }
}

/// what easeAcross made of a fit: 0 the fit as it was, 1 moved across (`at0`), 2 moved and widened (`stretch0` too)
pub struct Eased {
    pub kind: u32,
    pub at0: f64,
    pub stretch0: f64,
}

/// shoe.ts easeAcross: `foot` the left foot's points stood in the stance behind the toes' line (3 a point), `shell`
/// the left shoe's hide maps. Its sorts meet a NaN (`nan_sort`): V8's comparator sort may order it otherwise
pub fn ease_across(fit: &Fit, m: &Measures, frame: &Frame, foot: &[f64], shell: &Hide, out: &mut Vec<f64>, inn: &mut Vec<f64>, nan_sort: &mut bool) -> Eased {
    let none = Eased { kind: 0, at0: fit.at[0], stretch0: fit.stretch[0] };
    if !fit.auto || m.back.is_none() || m.front.is_none() || fit.pitch < EASE_PITCH || fit.pitch > MAX_PITCH - 0.5 {
        return none;
    }
    let mm = placement(frame, fit, m.size[2], false);
    let inv = invert(&mm);
    let sx = shoe_scale(fit, frame, m.size[2]) * fit.stretch[0];
    let (lo, hi, hide) = (shell.lo, shell.hi, &shell.maps[..]);
    out.clear();
    inn.clear();
    let mut half = 0.0;
    for v in 0..foot.len() / 3 {
        let q = apply(&inv, [foot[3 * v], foot[3 * v + 1], foot[3 * v + 2]]);
        let iy = cell(q[1], lo[1], hi[1]);
        let iz = cell(q[2], lo[2], hi[2]);
        if iy < 0.0 || iz < 0.0 {
            continue;
        }
        let px = rd32(hide, 2.0 * NN + iy * HIDE_N + iz);
        let nx = rd32(hide, 3.0 * NN + iy * HIDE_N + iz);
        let at = station_of(m, q[2]);
        let wide = rd64(&m.inner_width, at);
        let c = rd64(&m.inner_mid, at);
        if !(wide > 0.0) || !(px > nx) {
            continue;
        }
        half = max(half, (wide / 2.0) * sx);
        if px - c > 0.3 * wide && q[0] > c {
            out.push((q[0] - px) * sx);
        }
        if c - nx > 0.3 * wide && q[0] < c {
            inn.push((nx - q[0]) * sx);
        }
    }
    if out.is_empty() || inn.is_empty() || half <= 0.0 {
        return none;
    }
    // (the ninety-seventh of a hundred: a lone vertex past a seam is the press's)
    let mut most = |a: &mut Vec<f64>| -> f64 {
        if a.iter().any(|x| x.is_nan()) {
            *nan_sort = true;
        }
        // (stable, as V8's TimSort: equal numbers, −0 and +0 among them, keep their order)
        a.sort_by(|x, y| x.partial_cmp(y).unwrap_or(std::cmp::Ordering::Equal));
        a[(0.97 * (a.len() - 1) as f64).floor() as usize]
    };
    let eo = most(out);
    let ei = most(inn);
    // (out of the one side with room at the other: across alone, the shoe no wider)
    if max(eo, ei) <= EASE_OVER {
        return if max(eo, ei) > EASE_ROOM && min(eo, ei) < 0.0 { Eased { kind: 1, at0: fit.at[0] + (eo - ei) / 2.0 / frame.length, stretch0: fit.stretch[0] } } else { none };
    }
    let by = max(-EASE_ACROSS, min(EASE_ACROSS, (eo - ei) / 2.0));
    let left = max(eo - by, ei + by) - EASE_LEFT;
    let wider = 1.0 + max(0.0, min(EASE_WIDE, left / half));
    Eased { kind: 2, at0: fit.at[0] + by / frame.length, stretch0: fit.stretch[0] * wider }
}

/// shoe.ts squeezeMoves into `out` (3 a point of `pts`, zeroed first)
pub fn squeeze_moves(pts: &[f32], frame: &Frame, fit: &Fit, mm: &M4, right: bool, k0: &M4, out: &mut Vec<f32>) {
    let n = pts.len() / 3;
    out.clear();
    out.resize(3 * n, 0.0);
    let k = fit.squeeze;
    if k <= 0.0 {
        return;
    }
    let sx = if right { -1.0 } else { 1.0 };
    let l = frame.length;
    let mirror_if = |p: [f64; 3]| if right { [-p[0], p[1], p[2]] } else { p };
    // (the shoe's middle line in the foot's frame: two of its points along it)
    let a = in_frame(frame, mirror_if(apply(mm, [0.0, 0.0, 0.0])));
    let b = in_frame(frame, mirror_if(apply(mm, [0.0, 0.0, 1.0])));
    let dz = b[2] - a[2];
    let slope = (b[0] - a[0]) / (if dz != 0.0 && !dz.is_nan() { dz } else { 1e-9 });
    let start = BALL_AT - 0.1;
    for i in 0..n {
        let f = in_frame(frame, [sx * pts[3 * i] as f64, pts[3 * i + 1] as f64, pts[3 * i + 2] as f64]);
        let t = min(1.0, max(0.0, (f[2] / l - start) / (1.0 - start)));
        if t <= 0.0 {
            continue;
        }
        let w = t * t * (3.0 - 2.0 * t);
        let mid = a[0] + (f[2] - a[2]) * slope;
        let d = -(f[0] - mid) * k * w;
        // (across in the world, then back by the rest pose's turn: K0's rotation's transpose)
        let x = sx * d * frame.lat[0];
        let z = d * frame.lat[2];
        out[3 * i] = (k0[0] * x + k0[2] * z) as f32;
        out[3 * i + 1] = (k0[4] * x + k0[6] * z) as f32;
        out[3 * i + 2] = (k0[8] * x + k0[10] * z) as f32;
    }
}

/// shoe.ts shaftWeight: how much of a point `y` high in the stance the shin carries, its ankle `ankle` high
#[inline(always)]
pub fn shaft_weight(y: f64, ankle: f64) -> f64 {
    let t = min(1.0, max(0.0, (y - ankle - SHAFT_FROM) / SHAFT_OVER));
    t * t * (3.0 - 2.0 * t)
}

/// shoe.ts deepInShaft
pub fn deep_in_shaft(s: &Hide, q: [f64; 3], tol: f64, under: f64) -> bool {
    let (lo, hi, hide) = (s.lo, s.hi, &s.maps[..]);
    let ix = cell(q[0], lo[0], hi[0]);
    let iz = cell(q[2], lo[2], hi[2]);
    if ix < 0.0 || iz < 0.0 {
        return false;
    }
    for y in [q[1], q[1] + under] {
        let iy = cell(y, lo[1], hi[1]);
        if iy < 0.0 {
            return false;
        }
        if !(rd32(hide, 2.0 * NN + iy * HIDE_N + iz) > q[0] - tol) || !(rd32(hide, 3.0 * NN + iy * HIDE_N + iz) < q[0] + tol) {
            return false;
        }
        if !(rd32(hide, 4.0 * NN + ix * HIDE_N + iy) > q[2] - tol) || !(rd32(hide, 5.0 * NN + ix * HIDE_N + iy) < q[2] + tol) {
            return false;
        }
    }
    true
}
