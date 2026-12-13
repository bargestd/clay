//! The live cloth's wrinkle field: wasm/accra-human/src/clothrender.rs's `Rest`, `wrinkle_rest` and `wrinkle_field`
//! (wrinkleField.ts wrinkleRest and wrinkleField, ported bit for bit there), with the helpers they call, copied here
//! byte for byte by line ranges (sed), not retyped: clothrender.rs lines 10-31 and 73-206, and finish.rs lines 95-142
//! (`truthy`, V8's Math.hypot). Only this header is this crate's own (checked with diff); the crates are separate
//! modules, so the code is copied, not shared (Adam at scale, 13 Dec 2026: the live frame carries each garment's
//! squeeze, worked out in the cloth's worker, not on the page).
#![allow(dead_code)]

/// a typed array's read: past its end, undefined (NaN to the maths)
#[inline(always)]
fn at(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}
/// a Float32Array's `+=`: the sum rounded to f32; past its end, nothing
#[inline(always)]
fn add(a: &mut [f32], i: usize, x: f64) {
    if let Some(v) = a.get_mut(i) {
        *v = (*v as f64 + x) as f32;
    }
}
/// a Float32Array's `/=`
#[inline(always)]
fn div(a: &mut [f32], i: usize, x: f64) {
    if let Some(v) = a.get_mut(i) {
        *v = (*v as f64 / x) as f32;
    }
}

/// wrinkleField.ts WrinkleRest: each triangle's frame in its own plane, the map from that plane to its UVs, its area;
/// the UVs' metres a unit
pub struct Rest {
    pub im: Vec<f32>,
    pub uv_of: Vec<f32>,
    pub area: Vec<f32>,
    pub uv_scale: f64,
}

/// wrinkleField.ts wrinkleRest
pub fn wrinkle_rest(pos: &[f32], uv: &[f32], index: &[u32]) -> Rest {
    let nt = index.len() / 3;
    let mut im = vec![0f32; 4 * nt];
    let mut uv_of = vec![0f32; 4 * nt];
    let mut area = vec![0f32; nt];
    let mut ratios: Vec<f64> = Vec::new();
    for t in 0..nt {
        let (a, b, c) = (index[3 * t] as usize, index[3 * t + 1] as usize, index[3 * t + 2] as usize);
        let (e1x, e1y, e1z) = (at(pos, 3 * b) - at(pos, 3 * a), at(pos, 3 * b + 1) - at(pos, 3 * a + 1), at(pos, 3 * b + 2) - at(pos, 3 * a + 2));
        let (e2x, e2y, e2z) = (at(pos, 3 * c) - at(pos, 3 * a), at(pos, 3 * c + 1) - at(pos, 3 * a + 1), at(pos, 3 * c + 2) - at(pos, 3 * a + 2));
        let l1 = hypot3(e1x, e1y, e1z);
        let nx = e1y * e2z - e1z * e2y;
        let ny = e1z * e2x - e1x * e2z;
        let nz = e1x * e2y - e1y * e2x;
        let nl = hypot3(nx, ny, nz);
        if l1 < 1e-7 || nl < 1e-12 {
            continue;
        }
        let (ax, ay, az) = (e1x / l1, e1y / l1, e1z / l1);
        let (bx, by, bz) = ((ny * az - nz * ay) / nl, (nz * ax - nx * az) / nl, (nx * ay - ny * ax) / nl);
        let r2x = e2x * ax + e2y * ay + e2z * az;
        let r2y = e2x * bx + e2y * by + e2z * bz;
        let det = l1 * r2y;
        if det.abs() < 1e-12 {
            continue;
        }
        let (i00, i01, i10, i11) = (r2y / det, -r2x / det, 0.0f64, l1 / det);
        im[4 * t] = i00 as f32;
        im[4 * t + 1] = i01 as f32;
        im[4 * t + 2] = i10 as f32;
        im[4 * t + 3] = i11 as f32;
        let (u1, v1) = (at(uv, 2 * b) - at(uv, 2 * a), at(uv, 2 * b + 1) - at(uv, 2 * a + 1));
        let (u2, v2) = (at(uv, 2 * c) - at(uv, 2 * a), at(uv, 2 * c + 1) - at(uv, 2 * a + 1));
        uv_of[4 * t] = (u1 * i00 + u2 * i10) as f32;
        uv_of[4 * t + 1] = (u1 * i01 + u2 * i11) as f32;
        uv_of[4 * t + 2] = (v1 * i00 + v2 * i10) as f32;
        uv_of[4 * t + 3] = (v1 * i01 + v2 * i11) as f32;
        area[t] = (nl / 2.0) as f32;
        let auv = (u1 * v2 - u2 * v1).abs() / 2.0;
        if auv > 1e-14 {
            ratios.push((area[t] as f64 / auv).sqrt());
        }
    }
    // (JavaScript's sort by `x - y`: ascending; the median read, so equal values' order is nothing to it)
    ratios.sort_by(|x, y| x.partial_cmp(y).unwrap_or(std::cmp::Ordering::Equal));
    let uv_scale = if ratios.is_empty() { 1.0 } else { ratios[ratios.len() >> 1] };
    Rest { im, uv_of, area, uv_scale }
}

/// Math.max(0, x): NaN stays NaN
#[inline(always)]
fn max0(x: f64) -> f64 {
    if x.is_nan() {
        f64::NAN
    } else if x > 0.0 {
        x
    } else {
        0.0
    }
}

/// wrinkleField.ts wrinkleField: each render vertex's squeeze on `pos` against the rest, into `out` (3 a vertex),
/// `wsum` its weights (one a vertex, its length the vertices'); the largest squeeze back
pub fn wrinkle_field(r: &Rest, pos: &[f32], index: &[u32], out: &mut [f32], wsum: &mut [f32]) -> f64 {
    out.fill(0.0);
    wsum.fill(0.0);
    let nt = index.len() / 3;
    let mut most = 0.0f64;
    for t in 0..nt {
        let area = r.area[t] as f64;
        if !truthy(area) {
            continue;
        }
        let (a, b, c) = (index[3 * t] as usize, index[3 * t + 1] as usize, index[3 * t + 2] as usize);
        let (q1x, q1y, q1z) = (at(pos, 3 * b) - at(pos, 3 * a), at(pos, 3 * b + 1) - at(pos, 3 * a + 1), at(pos, 3 * b + 2) - at(pos, 3 * a + 2));
        let (q2x, q2y, q2z) = (at(pos, 3 * c) - at(pos, 3 * a), at(pos, 3 * c + 1) - at(pos, 3 * a + 1), at(pos, 3 * c + 2) - at(pos, 3 * a + 2));
        let (i00, i01, i10, i11) = (r.im[4 * t] as f64, r.im[4 * t + 1] as f64, r.im[4 * t + 2] as f64, r.im[4 * t + 3] as f64);
        let (f1x, f1y, f1z) = (q1x * i00 + q2x * i10, q1y * i00 + q2y * i10, q1z * i00 + q2z * i10);
        let (f2x, f2y, f2z) = (q1x * i01 + q2x * i11, q1y * i01 + q2y * i11, q1z * i01 + q2z * i11);
        let c11 = f1x * f1x + f1y * f1y + f1z * f1z;
        let c12 = f1x * f2x + f1y * f2y + f1z * f2z;
        let c22 = f2x * f2x + f2y * f2y + f2z * f2z;
        let h = (c11 - c22) / 2.0;
        let disc = (h * h + c12 * c12).sqrt();
        let lo = (c11 + c22) / 2.0 - disc;
        let sq = 1.0 - max0(lo).sqrt();
        let (mut dx, mut dy, mut s) = (0.0f64, 0.0f64, 0.0f64);
        if sq > 0.002 {
            let (vx, vy) = if c12.abs() > 1e-9 {
                (c12, lo - c11)
            } else if c11 <= c22 {
                (1.0, 0.0)
            } else {
                (0.0, 1.0)
            };
            let ux = r.uv_of[4 * t] as f64 * vx + r.uv_of[4 * t + 1] as f64 * vy;
            let uy = r.uv_of[4 * t + 2] as f64 * vx + r.uv_of[4 * t + 3] as f64 * vy;
            let ul = ux * ux + uy * uy;
            s = if sq < 1.0 { sq } else { 1.0 };
            if ul > 1e-20 {
                dx = ((ux * ux - uy * uy) / ul) * s;
                dy = ((2.0 * ux * uy) / ul) * s;
            }
            if s > most {
                most = s;
            }
        }
        for v in [a, b, c] {
            add(out, 3 * v, dx * area);
            add(out, 3 * v + 1, dy * area);
            add(out, 3 * v + 2, s * area);
            add(wsum, v, area);
        }
    }
    for v in 0..wsum.len() {
        let w = wsum[v] as f64;
        if w > 0.0 {
            div(out, 3 * v, w);
            div(out, 3 * v + 1, w);
            div(out, 3 * v + 2, w);
        }
    }
    most
}

/// a number's truth (`!x` false): not 0, −0 or NaN
#[inline(always)]
pub(crate) fn truthy(x: f64) -> bool {
    x != 0.0 && !x.is_nan()
}
/// V8's Math.hypot (src/builtins/math.tq MathHypot), its arguments' absolute values given (`nan`: one of them NaN)
#[inline(always)]
fn hypot_of(abs: &[f64], nan: bool) -> f64 {
    let mut max = 0.0;
    for &a in abs {
        if a > max {
            max = a;
        }
    }
    if max == f64::INFINITY {
        return f64::INFINITY;
    }
    if nan {
        return f64::NAN;
    }
    if max == 0.0 {
        return 0.0;
    }
    // (Kahan summation, each normalised to the largest)
    let mut sum = 0.0;
    let mut compensation = 0.0;
    for &a in abs {
        let n = a / max;
        let summand = n * n - compensation;
        let preliminary = sum + summand;
        compensation = (preliminary - sum) - summand;
        sum = preliminary;
    }
    sum.sqrt() * max
}
#[inline(always)]
fn hypot2(a: f64, b: f64) -> f64 {
    let nan = a.is_nan() || b.is_nan();
    // (a NaN's place holds 0 there, the array zeroed)
    let z = |x: f64| if x.is_nan() { 0.0 } else { x.abs() };
    hypot_of(&[z(a), z(b)], nan)
}
#[inline(always)]
pub(crate) fn hypot3(a: f64, b: f64, c: f64) -> f64 {
    let nan = a.is_nan() || b.is_nan() || c.is_nan();
    let z = |x: f64| if x.is_nan() { 0.0 } else { x.abs() };
    hypot_of(&[z(a), z(b), z(c)], nan)
}
