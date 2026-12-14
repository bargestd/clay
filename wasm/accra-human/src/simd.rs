//! Hand-written wasm SIMD (simd128) for Adam's hottest loops (Adam at scale, plan item 4, 14 Dec 2026). Each SIMD path
//! gives the same bits as its scalar twin, which stays beside it:
//! - the same operations in the same order on each lane: a 3-vector is lanes 0 to 2 of an f32x4, a 3 × 3 or 3 × 4
//!   matrix by rows is applied as its columns (lane i of `c0·x + c1·y + c2·z + c3` is row i's `((a·x + b·y) + c·z) + d`);
//! - no fused multiply-add and no relaxed SIMD; sums across lanes are taken lane by lane, in the scalar's order;
//! - a lane the scalar has not (the fourth) is never stored where a value lives, or carries -0.0 into a sum (x + -0.0
//!   is x for every x, -0.0 and +0.0 included).
//! `set_simd(false)` runs the scalar twins in the same module (the A/B, `?simd=0`); a build without simd128 (the one an
//! old browser loads) has only them.
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use wasm_bindgen::prelude::*;

static ON: AtomicBool = AtomicBool::new(true);

/// the SIMD paths on (the default) or off (their scalar twins, the same bits): the `?simd=` A/B
#[wasm_bindgen]
pub fn set_simd(on: bool) {
    ON.store(on, Relaxed);
}

/// this module was built with simd128 (its SIMD paths exist)
#[wasm_bindgen]
pub fn simd_built() -> bool {
    cfg!(all(target_arch = "wasm32", target_feature = "simd128"))
}

/// take the SIMD path
#[inline(always)]
pub fn on() -> bool {
    cfg!(all(target_arch = "wasm32", target_feature = "simd128")) && ON.load(Relaxed)
}

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
pub mod v {
    pub use core::arch::wasm32::*;

    /// a[i], a[i + 1], a[i + 2] into lanes 0 to 2 (lane 3 zero); bounds checked as the scalar's reads are
    #[inline(always)]
    pub fn ld3(a: &[f32], i: usize) -> v128 {
        let s = &a[i..i + 3];
        // SAFETY: s holds three f32s: lanes 0-1 read as 8 bytes at s[0], lane 2 as 4 bytes at s[2]
        unsafe { v128_load32_lane::<2>(v128_load64_zero(s.as_ptr() as *const u64), s.as_ptr().add(2) as *const u32) }
    }
    /// a[i..i + 4] as one vector
    #[inline(always)]
    pub fn ld4(a: &[f32], i: usize) -> v128 {
        let s = &a[i..i + 4];
        // SAFETY: s holds four f32s
        unsafe { v128_load(s.as_ptr() as *const v128) }
    }
    /// lanes 0 to 2 into a[i..i + 3]; a[i + 3] untouched
    #[inline(always)]
    pub fn st3(a: &mut [f32], i: usize, x: v128) {
        let s = &mut a[i..i + 3];
        // SAFETY: s holds three f32s: lanes 0-1 as 8 bytes at s[0], lane 2 as 4 bytes at s[2]
        unsafe {
            v128_store64_lane::<0>(x, s.as_mut_ptr() as *mut u64);
            v128_store32_lane::<2>(x, s.as_mut_ptr().add(2) as *mut u32);
        }
    }
    /// the four lanes into a[i..i + 4]
    #[inline(always)]
    pub fn st4(a: &mut [f32], i: usize, x: v128) {
        let s = &mut a[i..i + 4];
        // SAFETY: s holds four f32s
        unsafe { v128_store(s.as_mut_ptr() as *mut v128, x) }
    }
    /// a[i..i + 4] += x, lane by lane: with x's lane 3 -0.0 (`no3`), a[i + 3] keeps its bits
    #[inline(always)]
    pub fn acc4(a: &mut [f32], i: usize, x: v128) {
        let s = &mut a[i..i + 4];
        // SAFETY: s holds four f32s
        unsafe { v128_store(s.as_mut_ptr() as *mut v128, f32x4_add(v128_load(s.as_ptr() as *const v128), x)) }
    }
    /// lane 3 set to -0.0: the identity of a sum, whatever the lane it is added to holds
    #[inline(always)]
    pub fn no3(x: v128) -> v128 {
        f32x4_replace_lane::<3>(x, -0.0)
    }
    /// (y, z, x, w)
    #[inline(always)]
    pub fn yzx(x: v128) -> v128 {
        i32x4_shuffle::<1, 2, 0, 3>(x, x)
    }
    /// (z, x, y, w)
    #[inline(always)]
    pub fn zxy(x: v128) -> v128 {
        i32x4_shuffle::<2, 0, 1, 3>(x, x)
    }
    /// a × b in lanes 0 to 2, each lane as the scalar's `a[1] * b[2] - a[2] * b[1]` (and round)
    #[inline(always)]
    pub fn cross(a: v128, b: v128) -> v128 {
        f32x4_sub(f32x4_mul(yzx(a), zxy(b)), f32x4_mul(zxy(a), yzx(b)))
    }
    /// a · b over lanes 0 to 2 as the scalar's `a[0] * b[0] + a[1] * b[1] + a[2] * b[2]`: the products in the lanes,
    /// summed left to right
    #[inline(always)]
    pub fn dot3(a: v128, b: v128) -> f32 {
        let p = f32x4_mul(a, b);
        #[cfg(feature = "simdbreak")]
        return f32x4_extract_lane::<0>(p) + (f32x4_extract_lane::<1>(p) + f32x4_extract_lane::<2>(p));
        #[cfg(not(feature = "simdbreak"))]
        return f32x4_extract_lane::<0>(p) + f32x4_extract_lane::<1>(p) + f32x4_extract_lane::<2>(p);
    }
    /// a · b over the four lanes, left to right
    #[inline(always)]
    pub fn dot4(a: v128, b: v128) -> f32 {
        let p = f32x4_mul(a, b);
        f32x4_extract_lane::<0>(p) + f32x4_extract_lane::<1>(p) + f32x4_extract_lane::<2>(p) + f32x4_extract_lane::<3>(p)
    }
    /// a 3 × 4 matrix by rows (r0..r11: row i is r[4i..4i + 4], its last the shift) as four columns; lane 3 zero
    #[inline(always)]
    pub fn cols34(r: &[f32]) -> [v128; 4] {
        let r = &r[..12];
        [f32x4(r[0], r[4], r[8], 0.0), f32x4(r[1], r[5], r[9], 0.0), f32x4(r[2], r[6], r[10], 0.0), f32x4(r[3], r[7], r[11], 0.0)]
    }
    /// a 3 × 3 matrix by rows and a shift as four columns; lane 3 zero
    #[inline(always)]
    pub fn cols33(g: &[f32; 9], t: &[f32; 3]) -> [v128; 4] {
        [f32x4(g[0], g[3], g[6], 0.0), f32x4(g[1], g[4], g[7], 0.0), f32x4(g[2], g[5], g[8], 0.0), f32x4(t[0], t[1], t[2], 0.0)]
    }
    /// row i of the matrix applied to (x, y, z), plus its shift, in lane i: `((a·x + b·y) + c·z) + d`
    #[inline(always)]
    #[cfg(not(feature = "simdbreak"))]
    pub fn affine(c: &[v128; 4], x: v128, y: v128, z: v128) -> v128 {
        f32x4_add(f32x4_add(f32x4_add(f32x4_mul(c[0], x), f32x4_mul(c[1], y)), f32x4_mul(c[2], z)), c[3])
    }
    /// (feature simdbreak, the proof's broken build only: the sum taken in another order, `(a·x + (b·y + c·z)) + d`,
    /// which rounds differently now and then; the proof must see it)
    #[inline(always)]
    #[cfg(feature = "simdbreak")]
    pub fn affine(c: &[v128; 4], x: v128, y: v128, z: v128) -> v128 {
        f32x4_add(f32x4_add(f32x4_mul(c[0], x), f32x4_add(f32x4_mul(c[1], y), f32x4_mul(c[2], z))), c[3])
    }
}
