//! Adam's wasm crate. Phase 0 is only the crate and its build (Clay's toolchain, Clay's wasm-bindgen, Clay's
//! release profile and simd128, tools/build-wasm.mjs). The HumanDNA schema, the morph bake, joint regression, the
//! measurement solve and the population generator arrive from Phase 2, following the perf-rust-wasm skill:
//! structure of arrays, one call per batch, results read through views, nothing allocated in a hot loop, and
//! deterministic across runs and machines (no HashMap iteration order, fixed-order float sums).

use wasm_bindgen::prelude::*;

pub use api::Human;

pub mod api;
pub mod bake;
/// the clothes worker's work after each pose (cloth.ts vertexNormals, toRender; wrinkleField.ts), bit for bit
pub mod clothfit;
pub mod clothrender;
pub mod dna;
pub mod expr;
pub mod face;
/// the shared far body: which variant's far rest stands in for a person's, and its normals (13 Dec 2026)
pub mod farbody;
/// finish.ts's PoseFinisher (the placed shoes' press, the base layer's shape, the bounds) bit for bit (13 Dec 2026)
pub mod finish;
pub mod htgt;
pub mod identity;
pub mod json;
pub mod cut;
/// a mesh thinned by cells, for what stands a few pixels tall (the placed shoes' far levels)
pub mod cells;
pub mod levels;
pub mod measure;
pub mod morph;
pub mod names;
pub mod pack;
pub mod pose;
pub mod rig;
pub mod schema;
pub mod simd;
pub mod solve;
pub mod space;
pub mod wardrobe;

/// the bytes the allocator holds live, counted (feature memcount: a diagnostic build only, Adam's memory breakdown)
#[cfg(feature = "memcount")]
mod memcount {
    use std::alloc::{GlobalAlloc, Layout, System};
    use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
    static LIVE: AtomicUsize = AtomicUsize::new(0);
    struct Counting;
    unsafe impl GlobalAlloc for Counting {
        unsafe fn alloc(&self, l: Layout) -> *mut u8 {
            LIVE.fetch_add(l.size(), Relaxed);
            System.alloc(l)
        }
        unsafe fn dealloc(&self, p: *mut u8, l: Layout) {
            LIVE.fetch_sub(l.size(), Relaxed);
            System.dealloc(p, l)
        }
        unsafe fn realloc(&self, p: *mut u8, l: Layout, n: usize) -> *mut u8 {
            LIVE.fetch_add(n, Relaxed);
            LIVE.fetch_sub(l.size(), Relaxed);
            System.realloc(p, l, n)
        }
    }
    #[global_allocator]
    static A: Counting = Counting;
    #[wasm_bindgen::prelude::wasm_bindgen]
    pub fn allocated_bytes() -> f64 {
        LIVE.load(Relaxed) as f64
    }
}

/// The asset bundle version the crate was built for; the DNA's `assetBundleVersion` is checked against it (Phase 2).
pub const BUNDLE_VERSION: u32 = 0;

#[wasm_bindgen]
pub fn bundle_version() -> u32 {
    BUNDLE_VERSION
}

/// lowbias32 (C. Wellons): the same function as `hash32` in Clay's src/core/hash.ts and the perf-rust-wasm skill's
/// bit tricks, so a seed picks the same thing in TypeScript, Python and here.
#[wasm_bindgen]
pub fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    x
}

#[cfg(test)]
mod tests {
    use super::*;

    /// values from Clay's own src/core/hash.ts (node, 20 Nov 2026)
    #[test]
    fn hash32_matches_clay() {
        let want = [(1u32, 1753845952u32), (2, 3507691905), (12345, 2435775735), (0xdead_beef, 3861431939), (u32::MAX, 1734902346)];
        for (x, h) in want {
            assert_eq!(hash32(x), h, "hash32({x})");
        }
    }
}
