//! A Bespoke garment's colour blocks' place a render vertex (recolour.ts `blockPlaces`, ported bit for bit): across the
//! body, up its cloth, round it and its kind, from the fitted rest, its sleeves let down beside the body first. The
//! TypeScript's three.js Vector3 and Quaternion steps are written out here in the same order (r186's `distanceTo`,
//! `divideScalar` as a multiply by the inverse, `normalize`'s `|| 1`, `setFromUnitVectors` and its `normalize`,
//! `applyQuaternion`), in f64 as JavaScript's numbers are; Math.round, Math.min and Math.max as JavaScript has them, the
//! page's own Math.atan2 (its two numbers a vertex left in `args` for the caller to finish the third place with).
use crate::jsmath::{max, min, round, to_int32};

const ISLAND_U: f64 = 3.0;
const PART_ISLAND: i32 = 6;
const BIN: f64 = 0.02;

/// a typed array's read: past its end, undefined (NaN to the maths)
#[inline(always)]
fn at(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}

type V3 = [f64; 3];
#[inline(always)]
fn dist(a: V3, b: V3) -> f64 {
    let (dx, dy, dz) = (a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    (dx * dx + dy * dy + dz * dz).sqrt()
}

/// a sleeve let down: turned by `q` (x, y, z, w) about `cap`
struct Down {
    cap: V3,
    q: [f64; 4],
}
impl Down {
    /// `p.sub(cap).applyQuaternion(turn).add(cap)`
    #[inline(always)]
    fn apply(&self, p: &mut V3) {
        let (vx, vy, vz) = (p[0] - self.cap[0], p[1] - self.cap[1], p[2] - self.cap[2]);
        let [qx, qy, qz, qw] = self.q;
        let tx = 2.0 * (qy * vz - qz * vy);
        let ty = 2.0 * (qz * vx - qx * vz);
        let tz = 2.0 * (qx * vy - qy * vx);
        let x = vx + qw * tx + qy * tz - qz * ty;
        let y = vy + qw * ty + qz * tx - qx * tz;
        let z = vz + qw * tz + qx * ty - qy * tx;
        *p = [x + self.cap[0], y + self.cap[1], z + self.cap[2]];
    }
}

/// recolour.ts blockPlaces on a garment whose recipe's block is a bodice (the caller's test): `sleeves` its sleeves'
/// ends as the ring places give them, 4 a side (left then right: 1 if it has one, its centre's x, y, z); 4 a render
/// vertex into `out` (its length 4 a vertex). False: no bodice cloth (the TypeScript's null)
pub fn block_places(pos: &[f32], uv: &[f32], sleeves: &[f64], out: &mut Vec<f32>, args: &mut Vec<f64>) -> bool {
    let n = pos.len() / 3;
    let mut isl = vec![0i32; n];
    for (v, i) in isl.iter_mut().enumerate() {
        *i = to_int32(round(at(uv, 2 * v) / ISLAND_U));
    }
    let (mut x0, mut x1, mut y0, mut y1, mut body) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY, 0u32);
    for v in 0..n {
        if isl[v] > 1 {
            continue;
        }
        let (x, y) = (pos[3 * v] as f64, pos[3 * v + 1] as f64);
        x0 = min(x0, x);
        x1 = max(x1, x);
        y0 = min(y0, y);
        y1 = max(y1, y);
        body += 1;
    }
    if body == 0 {
        return false;
    }
    let xc = (x0 + x1) / 2.0;
    let half = max(1e-3, (x1 - x0) / 2.0);
    let tall = max(1e-3, y1 - y0);
    // the body's middle front to back at each height (`new Float64Array(NaN)` is empty: its reads undefined)
    let bins_f = max(1.0, (tall / BIN).ceil());
    let bins = if bins_f.is_nan() { 0usize } else { bins_f as usize };
    let bin_of = |y: f64| -> Option<usize> {
        let b = min(bins_f - 1.0, max(0.0, ((y - y0) / BIN).floor()));
        if b.is_nan() || b < 0.0 || b as usize >= bins { None } else { Some(b as usize) }
    };
    let mut lo = vec![f64::INFINITY; bins];
    let mut hi = vec![f64::NEG_INFINITY; bins];
    for v in 0..n {
        if isl[v] > 1 {
            continue;
        }
        if let Some(b) = bin_of(pos[3 * v + 1] as f64) {
            let z = pos[3 * v + 2] as f64;
            lo[b] = min(lo[b], z);
            hi[b] = max(hi[b], z);
        }
    }
    let mut zc = vec![0.0f64; bins];
    let mut last = f64::NAN;
    for b in 0..bins {
        if lo[b] <= hi[b] {
            last = (lo[b] + hi[b]) / 2.0;
        }
        zc[b] = last;
    }
    for b in (0..bins).rev() {
        if lo[b] <= hi[b] {
            last = (lo[b] + hi[b]) / 2.0;
        }
        if zc[b].is_nan() {
            zc[b] = last;
        }
    }
    // each sleeve let down: turned about its cap's middle until its end hangs straight below it
    let mut down: [Option<Down>; 2] = [None, None];
    for side in 0..2 {
        let island = 2 + side as i32;
        let ids: Vec<usize> = (0..n).filter(|&v| isl[v] == island).collect();
        if ids.len() < 8 {
            continue;
        }
        let p_at = |v: usize| -> V3 { [pos[3 * v] as f64, pos[3 * v + 1] as f64, pos[3 * v + 2] as f64] };
        let s = &sleeves[4 * side..4 * side + 4];
        // (its end: the opening's middle, else its cloth furthest out from the body's middle: reduce's first of the most)
        let end: V3 = if s[0] == 1.0 {
            [s[1], s[2], s[3]]
        } else {
            let mut m = p_at(ids[0]);
            for &v in &ids[1..] {
                let q = p_at(v);
                if (q[0] - xc).abs() > (m[0] - xc).abs() {
                    m = q;
                }
            }
            m
        };
        let mut far = 0.0f64;
        for &v in &ids {
            far = max(far, dist(p_at(v), end));
        }
        let mut cap = [0.0f64; 3];
        let mut k = 0u32;
        for &v in &ids {
            let q = p_at(v);
            if dist(q, end) >= 0.9 * far {
                cap = [cap[0] + q[0], cap[1] + q[1], cap[2] + q[2]];
                k += 1;
            }
        }
        let inv = 1.0 / max(1.0, k as f64);
        cap = [cap[0] * inv, cap[1] * inv, cap[2] * inv];
        let mut axis = [end[0] - cap[0], end[1] - cap[1], end[2] - cap[2]];
        if axis[0] * axis[0] + axis[1] * axis[1] + axis[2] * axis[2] < 1e-8 {
            continue;
        }
        // (normalize: divideScalar(length() || 1))
        let l = (axis[0] * axis[0] + axis[1] * axis[1] + axis[2] * axis[2]).sqrt();
        let li = 1.0 / if l == 0.0 || l.is_nan() { 1.0 } else { l };
        axis = [axis[0] * li, axis[1] * li, axis[2] * li];
        // (setFromUnitVectors(axis, (0, -1, 0)), then its normalize)
        let to = [0.0f64, -1.0, 0.0];
        let mut r = axis[0] * to[0] + axis[1] * to[1] + axis[2] * to[2] + 1.0;
        let mut q = if r < 1e-8 {
            r = 0.0;
            if axis[0].abs() > axis[2].abs() {
                [-axis[1], axis[0], 0.0, r]
            } else {
                [0.0, -axis[2], axis[1], r]
            }
        } else {
            [axis[1] * to[2] - axis[2] * to[1], axis[2] * to[0] - axis[0] * to[2], axis[0] * to[1] - axis[1] * to[0], r]
        };
        let ql = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).sqrt();
        if ql == 0.0 {
            q = [0.0, 0.0, 0.0, 1.0];
        } else {
            let il = 1.0 / ql;
            q = [q[0] * il, q[1] * il, q[2] * il, q[3] * il];
        }
        down[side] = Some(Down { cap, q });
    }
    out.clear();
    out.resize(4 * n, 0.0);
    args.clear();
    args.resize(2 * n, 0.0);
    for v in 0..n {
        let i = isl[v];
        let kind = if i <= 1 { 0 } else if i <= 3 { 1 } else { 2 };
        let mut p = [pos[3 * v] as f64, pos[3 * v + 1] as f64, pos[3 * v + 2] as f64];
        if kind == 1 {
            if let Some(d) = &down[(i - 2) as usize] {
                d.apply(&mut p);
            }
        }
        let z = match bin_of(p[1]) {
            Some(b) => zc[b],
            None => f64::NAN,
        };
        let dz = p[2] - z;
        out[4 * v] = ((p[0] - xc) / half) as f32;
        out[4 * v + 1] = ((p[1] - y0) / tall) as f32;
        // (round the body: Math.atan2 of these two over Math.PI, the page's own, done by the caller for every vertex at
        // once: a call out of wasm a vertex cost more than the rest of the walk, 13 Dec 2026)
        args[2 * v] = (p[0] - xc).abs();
        args[2 * v + 1] = dz;
        out[4 * v + 3] = if i >= PART_ISLAND || kind == 2 { 2.0 } else { kind as f32 };
    }
    true
}
