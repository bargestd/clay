//! The two walks over a whole garment the page makes (its bounding sphere, its lowest point), four vertices a step in
//! wasm's SIMD, to the bit of the scalar ones (sphere.rs, three's; mesh.rs lowest, view.ts's):
//! - wasm's f32x4.min and max, and f64x2.max, are IEEE 754-2019's minimum and maximum: NaN if either is, −0 below +0,
//!   which is JavaScript's Math.min and Math.max, so the box and the farthest are three's in any order of the vertices;
//!   an f32's widening to f64 keeps its order and sign, so the box's f32 corners widened are three's f64 ones;
//! - each distance is three's own sum, `(dx * dx + dy * dy) + dz * dz` in f64 with dx = centre − vertex, two at a time;
//! - the lowest is view.ts's `if (p[i] < y) y = p[i]` (f32x4.pmin is that test), but two zeros of other signs met in
//!   another order could give the other zero: a lowest of zero is walked again the scalar way.
//!
//! Four vertices are three loads of 12 floats, (x0 y0 z0 x1) (y1 z1 x2 y2) (z2 x3 y3 z3), shuffled into xs, ys and zs.
#[cfg(target_arch = "wasm32")]
use core::arch::wasm32::*;

#[cfg(target_arch = "wasm32")]
#[inline(always)]
fn xyz(c: &[f32]) -> (v128, v128, v128) {
    debug_assert!(c.len() >= 12);
    // SAFETY: `c` holds 12 floats (a chunks_exact(12) chunk); wasm loads need no alignment
    let (a, b, d) = unsafe { (v128_load(c.as_ptr() as *const v128), v128_load(c.as_ptr().add(4) as *const v128), v128_load(c.as_ptr().add(8) as *const v128)) };
    // (x0 x1 x2 _) then x3; (y0 y1 y2 _) then y3; (z0 z1 _ _) then z2 z3
    let x = i32x4_shuffle::<0, 3, 6, 0>(a, b);
    let x = i32x4_shuffle::<0, 1, 2, 5>(x, d);
    let y = i32x4_shuffle::<1, 4, 7, 0>(a, b);
    let y = i32x4_shuffle::<0, 1, 2, 6>(y, d);
    let z = i32x4_shuffle::<2, 5, 0, 0>(a, b);
    let z = i32x4_shuffle::<0, 1, 4, 7>(z, d);
    (x, y, z)
}

#[cfg(target_arch = "wasm32")]
#[inline(always)]
fn min4(v: v128) -> f32 {
    let h = f32x4_min(v, i32x4_shuffle::<2, 3, 0, 1>(v, v));
    f32x4_extract_lane::<0>(f32x4_min(h, i32x4_shuffle::<1, 0, 3, 2>(h, h)))
}
#[cfg(target_arch = "wasm32")]
#[inline(always)]
fn max4(v: v128) -> f32 {
    let h = f32x4_max(v, i32x4_shuffle::<2, 3, 0, 1>(v, v));
    f32x4_extract_lane::<0>(f32x4_max(h, i32x4_shuffle::<1, 0, 3, 2>(h, h)))
}
#[cfg(target_arch = "wasm32")]
#[inline(always)]
fn jmin(a: f32, b: f32) -> f32 {
    f32x4_extract_lane::<0>(f32x4_min(f32x4_splat(a), f32x4_splat(b)))
}
#[cfg(target_arch = "wasm32")]
#[inline(always)]
fn jmax(a: f32, b: f32) -> f32 {
    f32x4_extract_lane::<0>(f32x4_max(f32x4_splat(a), f32x4_splat(b)))
}
#[cfg(target_arch = "wasm32")]
#[inline(always)]
fn jmax64(a: f64, b: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_max(f64x2_splat(a), f64x2_splat(b)))
}

/// sphere.rs bounding_sphere (three's computeBoundingSphere), the same numbers
#[cfg(target_arch = "wasm32")]
pub fn bounding_sphere(pos: &[f32]) -> [f64; 4] {
    let n = pos.len() / 3;
    let p = &pos[..3 * n];
    let chunks = p.chunks_exact(12);
    let tail = chunks.remainder();
    let (mut lx, mut ly, mut lz) = (f32x4_splat(f32::INFINITY), f32x4_splat(f32::INFINITY), f32x4_splat(f32::INFINITY));
    let (mut hx, mut hy, mut hz) = (f32x4_splat(f32::NEG_INFINITY), f32x4_splat(f32::NEG_INFINITY), f32x4_splat(f32::NEG_INFINITY));
    for c in chunks.clone() {
        let (x, y, z) = xyz(c);
        lx = f32x4_min(lx, x);
        ly = f32x4_min(ly, y);
        lz = f32x4_min(lz, z);
        hx = f32x4_max(hx, x);
        hy = f32x4_max(hy, y);
        hz = f32x4_max(hz, z);
    }
    let (mut lo, mut hi) = ([min4(lx), min4(ly), min4(lz)], [max4(hx), max4(hy), max4(hz)]);
    for v in tail.chunks_exact(3) {
        for k in 0..3 {
            lo[k] = jmin(lo[k], v[k]);
            hi[k] = jmax(hi[k], v[k]);
        }
    }
    let (lo, hi) = ([lo[0] as f64, lo[1] as f64, lo[2] as f64], [hi[0] as f64, hi[1] as f64, hi[2] as f64]);
    // (Box3.getCenter: the origin for an empty box)
    let empty = hi[0] < lo[0] || hi[1] < lo[1] || hi[2] < lo[2];
    let c = if empty { [0.0; 3] } else { [(lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5, (lo[2] + hi[2]) * 0.5] };
    let (cx, cy, cz) = (f64x2_splat(c[0]), f64x2_splat(c[1]), f64x2_splat(c[2]));
    let mut most = f64x2_splat(0.0);
    for ch in chunks {
        let (x, y, z) = xyz(ch);
        for (x, y, z) in [
            (f64x2_promote_low_f32x4(x), f64x2_promote_low_f32x4(y), f64x2_promote_low_f32x4(z)),
            (
                f64x2_promote_low_f32x4(i32x4_shuffle::<2, 3, 2, 3>(x, x)),
                f64x2_promote_low_f32x4(i32x4_shuffle::<2, 3, 2, 3>(y, y)),
                f64x2_promote_low_f32x4(i32x4_shuffle::<2, 3, 2, 3>(z, z)),
            ),
        ] {
            let (dx, dy, dz) = (f64x2_sub(cx, x), f64x2_sub(cy, y), f64x2_sub(cz, z));
            let d2 = f64x2_add(f64x2_add(f64x2_mul(dx, dx), f64x2_mul(dy, dy)), f64x2_mul(dz, dz));
            most = f64x2_max(most, d2);
        }
    }
    let mut m = jmax64(f64x2_extract_lane::<0>(most), f64x2_extract_lane::<1>(most));
    for v in tail.chunks_exact(3) {
        let dx = c[0] - v[0] as f64;
        let dy = c[1] - v[1] as f64;
        let dz = c[2] - v[2] as f64;
        m = jmax64(m, dx * dx + dy * dy + dz * dz);
    }
    [c[0], c[1], c[2], m.sqrt()]
}
#[cfg(not(target_arch = "wasm32"))]
pub use crate::sphere::bounding_sphere;

/// mesh.rs lowest (view.ts's lowest y of a rest), the same number
#[cfg(target_arch = "wasm32")]
pub fn lowest(pos: &[f32]) -> f64 {
    // (a last part-vertex's y is read by the TypeScript's walk too)
    if pos.len() % 3 != 0 {
        return crate::mesh::lowest(pos);
    }
    let n = pos.len() / 3;
    let p = &pos[..3 * n];
    let chunks = p.chunks_exact(12);
    let tail = chunks.remainder();
    let mut ly = f32x4_splat(f32::INFINITY);
    for c in chunks {
        let (_, y, _) = xyz(c);
        // (pmin(a, b) = b < a ? b : a: the TypeScript's test, lane by lane)
        ly = f32x4_pmin(ly, y);
    }
    let h = f32x4_pmin(ly, i32x4_shuffle::<2, 3, 0, 1>(ly, ly));
    let mut y = f32x4_extract_lane::<0>(f32x4_pmin(h, i32x4_shuffle::<1, 0, 3, 2>(h, h)));
    for v in tail.chunks_exact(3) {
        if v[1] < y {
            y = v[1];
        }
    }
    // (two zeros of other signs: which the TypeScript keeps is the order's, so walked again in it)
    if y == 0.0 {
        return crate::mesh::lowest(pos);
    }
    y as f64
}
#[cfg(not(target_arch = "wasm32"))]
pub use crate::mesh::lowest;
