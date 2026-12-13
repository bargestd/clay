//! Adam's Wardrobe garment view on the page, its loops in wasm (Kobina, 13 Dec 2026: "if anthing can be come rust/wasm
//! it must become rust/wasm"): src/human/wardrobe/look's view.ts (a garment's lowest point, its tucked index, its
//! bounding sphere when it is placed without the clothes' worker's), detail.ts (the folds' rings and their blends a
//! pose), wrinkleField.ts (the wrinkles' squeeze when the worker did not send it), recolour.ts (the colour blocks'
//! places) and gpuSkin.ts's skin8Of (a garment's and the body's eight bones and weights on the full palette), each the
//! TypeScript's numbers to the bit (tools/human/scale/lookcheck.mjs compares them on the playground's own garments).
//! The TypeScript stays for ?look=ts (lookWasm.ts).
//!
//! The page keeps one `LookGarment` a drawn garment (its fold rings, its rest's bends, sphere and lowest point, its
//! wrinkles' rest once wanted) and one scratch for the whole page: a pose's positions are written into it through a
//! view (`pos_ptr`), worked on, and the answers read through views (`num_ptr`: the sphere, the blends; `out_ptr`: the
//! squeeze), so a pose crosses into wasm once a garment and allocates nothing.
use wasm_bindgen::prelude::*;

mod blocks;
mod fast;
mod folds;
mod jsmath;
mod mesh;
mod skin;
#[allow(dead_code)] // (the scalar reference, three's; fast.rs's off wasm)
mod sphere;
mod wrinkle;

/// the numbers a place gives back (`num_ptr`): the sphere's centre and radius, the blends, the largest squeeze
const NUM: usize = 16;
const NUM_SPHERE: usize = 0;
const NUM_BLEND: usize = 4;
const NUM_MOST: usize = 13;

/// place's asks: the pose is the rest itself (its sphere and bends are kept), the sphere, the folds' blends, the squeeze
const PLACE_REST: u32 = 1;
const PLACE_SPHERE: u32 = 2;
const PLACE_FOLDS: u32 = 4;
const PLACE_WRINKLE: u32 = 8;

struct Scratch {
    pos: Vec<f32>,
    out: Vec<f32>,
    wsum: Vec<f32>,
    num: [f64; NUM],
    u32s: Vec<u32>,
    ix: Vec<u8>,
    w: Vec<f32>,
    args: Vec<f64>,
}
static mut SCRATCH: Scratch =
    Scratch { pos: Vec::new(), out: Vec::new(), wsum: Vec::new(), num: [0.0; NUM], u32s: Vec::new(), ix: Vec::new(), w: Vec::new(), args: Vec::new() };
/// the page's scratch (wasm without threads: one caller at a time, and no call holds it across another)
#[inline(always)]
fn scratch() -> &'static mut Scratch {
    // SAFETY: single-threaded wasm; each export takes it once and lets it go before returning
    unsafe { &mut *std::ptr::addr_of_mut!(SCRATCH) }
}

/// the scratch for a pose's positions, `n` floats (grown when a garment needs more: the page makes its view again
/// when the memory or the place moved)
#[wasm_bindgen]
pub fn pos_ptr(n: usize) -> *mut f32 {
    let s = scratch();
    if s.pos.len() < n {
        s.pos.resize(n, 0.0);
    }
    s.pos.as_mut_ptr()
}
/// the squeeze's place (3 a render vertex, the last place's)
#[wasm_bindgen]
pub fn out_ptr() -> *const f32 {
    scratch().out.as_ptr()
}
/// the numbers' place (NUM doubles)
#[wasm_bindgen]
pub fn num_ptr() -> *const f64 {
    scratch().num.as_ptr()
}

/// A drawn garment's own numbers (view.ts Drawn's, kept here): its folds' rings and its rest's bends, its rest's
/// sphere and lowest point, its wrinkles' rest once wanted
#[wasm_bindgen]
pub struct LookGarment {
    folds: folds::Folds,
    rest_sphere: [f64; 4],
    lowest: f64,
    wr: Option<(wrinkle::Rest, Vec<u32>)>,
}

#[wasm_bindgen]
impl LookGarment {
    #[wasm_bindgen(constructor)]
    pub fn new() -> LookGarment {
        LookGarment { folds: folds::Folds::default(), rest_sphere: [0.0; 4], lowest: f64::INFINITY, wr: None }
    }
    /// its fitted rest (a fit, a refit): its lowest point, its sphere, its folds' bends there
    pub fn set_rest(&mut self, rest: &[f32]) {
        self.lowest = fast::lowest(rest);
        self.rest_sphere = fast::bounding_sphere(rest);
        self.folds.set_rest(rest);
    }
    /// the rest's lowest y (view.ts lowest's, a garment's part)
    pub fn lowest(&self) -> f64 {
        self.lowest
    }
    /// detail.ts foldRings on its UVs (`layout`, `boxes`: folds.rs Folds::rings), and the bends on `rest`; the regions
    pub fn fold_rings(&mut self, uv: &[f32], rest: &[f32], layout: &[u32], boxes: &[f64]) -> usize {
        self.folds = folds::Folds::rings(uv, layout, boxes);
        self.folds.set_rest(rest);
        self.folds.hem.len()
    }
    /// no folds (a detail gone)
    pub fn no_folds(&mut self) {
        self.folds = folds::Folds::default();
    }
    /// the regions its blends are given for (DETAIL_REGIONS at most)
    pub fn blends(&self) -> usize {
        self.folds.count()
    }
    /// wrinkleField.ts wrinkleRest of its fitted rest, kept with its triangles; the UVs' metres a unit
    pub fn wrinkle_rest(&mut self, rest: &[f32], uv: &[f32], index: &[u32]) -> f64 {
        let r = wrinkle::wrinkle_rest(rest, uv, index);
        let s = r.uv_scale;
        self.wr = Some((r, index.to_vec()));
        s
    }
    pub fn has_wrinkle_rest(&self) -> bool {
        self.wr.is_some()
    }
    /// its wrinkles' rest let go (a refit)
    pub fn clear_wrinkle_rest(&mut self) {
        self.wr = None;
    }
    /// a pose placed (`n` floats of the scratch's positions; PLACE_REST: the rest itself, nothing read): what `ask`s,
    /// into the numbers (the sphere, the blends, the largest squeeze) and the squeeze's place
    pub fn place(&mut self, n: usize, ask: u32) {
        let s = scratch();
        let rest = ask & PLACE_REST != 0;
        let pos = &s.pos[..n.min(s.pos.len())];
        if ask & PLACE_SPHERE != 0 {
            let sp = if rest { self.rest_sphere } else { fast::bounding_sphere(pos) };
            s.num[NUM_SPHERE..NUM_SPHERE + 4].copy_from_slice(&sp);
        }
        if ask & PLACE_FOLDS != 0 {
            self.folds.blends(pos, rest, &mut s.num[NUM_BLEND..NUM_BLEND + folds::REGIONS]);
        }
        if ask & PLACE_WRINKLE != 0 {
            if let Some((r, index)) = &self.wr {
                let nv = n / 3;
                if s.out.len() < 3 * nv {
                    s.out.resize(3 * nv, 0.0);
                }
                if s.wsum.len() < nv {
                    s.wsum.resize(nv, 0.0);
                }
                s.num[NUM_MOST] = wrinkle::wrinkle_field(r, pos, index, &mut s.out[..3 * nv], &mut s.wsum[..nv]);
            }
        }
    }
}

impl Default for LookGarment {
    fn default() -> Self {
        Self::new()
    }
}

/// recolour.ts blockPlaces (its bodice test the caller's): 4 a render vertex, empty for none (its null); the third of
/// each is the caller's to finish, Math.atan2 of the two numbers a vertex at `block_args_ptr` over Math.PI
#[wasm_bindgen]
pub fn block_places(pos: &[f32], uv: &[f32], sleeves: &[f64]) -> Vec<f32> {
    let mut out = Vec::new();
    if blocks::block_places(pos, uv, sleeves, &mut out, &mut scratch().args) {
        out
    } else {
        Vec::new()
    }
}
/// the last block_places' round-the-body numbers (2 a vertex: Math.atan2's y and x)
#[wasm_bindgen]
pub fn block_args_ptr() -> *const f64 {
    scratch().args.as_ptr()
}

/// view.ts indexOf's fold of a tucked top's triangles into the u32 scratch (`u32_ptr`), `index.length` long
#[wasm_bindgen]
pub fn tuck(index: &[u32], mask: &[u32]) -> *const u32 {
    let s = scratch();
    mesh::tuck(index, mask, &mut s.u32s);
    s.u32s.as_ptr()
}
/// view.ts indexOf's `inside`
#[wasm_bindgen]
pub fn inside(distance: &[f32]) -> Vec<u32> {
    let mut out = Vec::new();
    mesh::inside(distance, &mut out);
    out
}

/// gpuSkin.ts skin8Of of a garment's skin (u16 bones) into the skin's scratch (`skin_ix_ptr`, `skin_w_ptr`: 8 a vertex,
/// the first half's 4 for every vertex, then the second's); false: its null
#[wasm_bindgen]
pub fn skin8_u16(k: usize, index: &[u16], weight: &[f32], slot: &[u8]) -> bool {
    let s = scratch();
    skin::skin8(k, index, weight, slot, &mut s.ix, &mut s.w)
}
/// the same of the body's (u8 bones)
#[wasm_bindgen]
pub fn skin8_u8(k: usize, index: &[u8], weight: &[f32], slot: &[u8]) -> bool {
    let s = scratch();
    skin::skin8(k, index, weight, slot, &mut s.ix, &mut s.w)
}
#[wasm_bindgen]
pub fn skin_ix_ptr() -> *const u8 {
    scratch().ix.as_ptr()
}
#[wasm_bindgen]
pub fn skin_w_ptr() -> *const f32 {
    scratch().w.as_ptr()
}
