//! A garment's bounding sphere as three.js makes it (BufferGeometry.computeBoundingSphere, r186, no morphs), for the
//! poses the view places without the clothes' worker's sphere (its rest, the live cloth's frames): accra-human's
//! clothrender.rs lines 252 to 307 (`js_min`, `js_max`, `bounding_sphere`), copied with sed, not retyped. Only this
//! header is this crate's own.
/// Math.min as JavaScript has it: NaN if either is, −0 below +0
#[inline(always)]
fn js_min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a < b {
        a
    } else if b < a {
        b
    } else if a.is_sign_negative() {
        a
    } else {
        b
    }
}
/// Math.max as JavaScript has it: NaN if either is, +0 above −0
#[inline(always)]
fn js_max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a > b {
        a
    } else if b > a {
        b
    } else if a.is_sign_positive() {
        a
    } else {
        b
    }
}

/// three.js BufferGeometry.computeBoundingSphere (r186) of `pos` (3 a vertex, no morphs): its centre and radius, the
/// numbers three makes. The clothes worker sends each pose's with it, so the page sets them and does not walk the
/// garment's vertices twice more (Adam at scale, 13 Dec 2026)
pub fn bounding_sphere(pos: &[f32]) -> [f64; 4] {
    let n = pos.len() / 3;
    let (mut lo, mut hi) = ([f64::INFINITY; 3], [f64::NEG_INFINITY; 3]);
    for i in 0..n {
        for k in 0..3 {
            let v = pos[3 * i + k] as f64;
            lo[k] = js_min(lo[k], v);
            hi[k] = js_max(hi[k], v);
        }
    }
    // (Box3.getCenter: the origin for an empty box)
    let empty = hi[0] < lo[0] || hi[1] < lo[1] || hi[2] < lo[2];
    let c = if empty { [0.0; 3] } else { [(lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5, (lo[2] + hi[2]) * 0.5] };
    let mut most = 0.0f64;
    for i in 0..n {
        let dx = c[0] - pos[3 * i] as f64;
        let dy = c[1] - pos[3 * i + 1] as f64;
        let dz = c[2] - pos[3 * i + 2] as f64;
        most = js_max(most, dx * dx + dy * dy + dz * dz);
    }
    [c[0], c[1], c[2], most.sqrt()]
}
