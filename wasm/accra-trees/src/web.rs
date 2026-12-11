//! The plant playground's entry (tools/veg/plants.ts): EZ-Tree's options (ez.rs OPT_*) in, the tree's bark and leaf
//! meshes out, grown in the page by our own code
use crate::ez;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Grown { bark: ez::Out, leaves: ez::Out, bounds: [f32; 4] }

#[wasm_bindgen]
impl Grown {
    pub fn bark_pos(&self) -> Vec<f32> { self.bark.pos.clone() }
    pub fn bark_nrm(&self) -> Vec<f32> { self.bark.nrm.clone() }
    pub fn bark_uv(&self) -> Vec<f32> { self.bark.uv.clone() }
    pub fn bark_idx(&self) -> Vec<u32> { self.bark.idx.clone() }
    pub fn bark_axis(&self) -> Vec<f32> { self.bark.axis.clone() }
    pub fn bark_dir(&self) -> Vec<f32> { self.bark.dir.clone() }
    pub fn bark_across(&self) -> Vec<f32> { self.bark.across.clone() }
    pub fn bark_base(&self) -> Vec<f32> { self.bark.base.clone() }
    pub fn bark_foot(&self) -> Vec<f32> { self.bark.foot.clone() }
    pub fn leaf_pos(&self) -> Vec<f32> { self.leaves.pos.clone() }
    pub fn leaf_nrm(&self) -> Vec<f32> { self.leaves.nrm.clone() }
    pub fn leaf_uv(&self) -> Vec<f32> { self.leaves.uv.clone() }
    pub fn leaf_idx(&self) -> Vec<u32> { self.leaves.idx.clone() }
    pub fn leaf_base(&self) -> Vec<f32> { self.leaves.base.clone() }
    /// height, reach, branches, leaves
    pub fn bounds(&self) -> Vec<f32> { self.bounds.to_vec() }
}

/// the tree at a level of detail (-1: the options as given; 0 near, 1 mid, 2 far: ez::LODS)
#[wasm_bindgen]
pub fn grow_ez(opts: &[f32], lod: i32) -> Grown {
    let op = ez::Opts::new(opts);
    let op = if lod >= 0 { op.at_lod(lod as usize) } else { op };
    let sk = ez::skeleton(&op);
    Grown { bark: ez::bark(&sk, &op), leaves: ez::leaves(&sk, &op), bounds: ez::bounds(&sk) }
}

/// ez::LODS, a row of six a level
#[wasm_bindgen]
pub fn lod_table() -> Vec<f32> { ez::LODS.iter().flat_map(|r| r.iter().map(|&v| v as f32)).collect() }
