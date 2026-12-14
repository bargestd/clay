//! The wardrobe's linear blend (`blend` in mod.rs) in wasm SIMD (Adam at scale, plan item 4, 14 Dec 2026): the same
//! bits, taken when `crate::simd::on()` (src/simd.rs says how a lane keeps the scalar's order). A child of the skin
//! module, kept in a file of its own so mod.rs only asks here first.

use super::Weights;
use crate::simd::v::*;
use core::arch::wasm32::v128;

thread_local! {
    /// the bones' matrices as columns, reused pose after pose (one set a worker)
    static COLS: std::cell::RefCell<Vec<[v128; 4]>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// the bones' 3 × 4 matrices as columns, a vertex's sum in lanes 0 to 2
pub(super) fn blend_simd(rest: &[f32], w: &Weights, mats: &[f32], out: &mut [f32]) {
    COLS.with(|c| {
        let mut cols = c.borrow_mut();
        cols.clear();
        cols.extend(mats.chunks_exact(12).map(cols34));
        for v in 0..rest.len() / 3 {
            let (x, y, z) = (f32x4_splat(rest[3 * v]), f32x4_splat(rest[3 * v + 1]), f32x4_splat(rest[3 * v + 2]));
            let mut o = f32x4_splat(0.0);
            for i in v * w.k..v * w.k + w.k {
                let wt = w.w[i];
                if wt == 0.0 {
                    continue;
                }
                o = f32x4_add(o, f32x4_mul(affine(&cols[w.bone[i] as usize], x, y, z), f32x4_splat(wt)));
            }
            st3(out, 3 * v, o);
        }
    })
}
