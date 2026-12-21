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
    /// per leaf vertex, its twig (ez::SkLeaf twig)
    pub fn leaf_twig(&self) -> Vec<u32> { self.leaves.twig.clone() }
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

/** A palm grown in the page (the plant playground's palms, tools/veg/palms.ts; palms session, 12 Dec 2026): its options
 *  (palm.rs `O_*`), its kit (tools/veg/kits/<name>/kit.txt) and the twig atlas block it is in (the game's atlas, so its
 *  uv are the game's and the game's materials draw it), out as the game's model container (pack.rs, the parts
 *  vegetation.ts reads: canopy, crownMid, crownFar, trunkNear, trunkMid, trunkFar), exactly as the bake makes it */
#[wasm_bindgen]
pub fn grow_palm(opts: &[f32], kit: &str, block: u32) -> Vec<u8> {
    use crate::pack::{concat, Container};
    use crate::paint::{ATLAS_H, ATLAS_W, CELL};
    use crate::palm;
    let key = if opts.get(palm::O_KIND).copied().unwrap_or(0.0) >= 0.5 { "royal" } else { "palm" };
    let sp = crate::species::all().into_iter().find(|s| s.key == key).unwrap();
    let b = block as usize;
    let kit = palm::Kit::parse(kit, (b % 8) * 2 * CELL, (b / 8) * 2 * CELL, ATLAS_W, ATLAS_H);
    let po = palm::PalmOpts::new(opts, &sp);
    let pl = palm::grow_with(&po, &kit);
    let (near, mid, far, shade) = palm::crowns(&pl, &kit);
    let (tn, tm, tf) = palm::trunks(&pl, &kit, &shade);
    let mut c = Container::new();
    let mut tris = Vec::new();
    for (name, m, card) in [("canopy", &near, true), ("crownMid", &mid, true), ("crownFar", &far, true), ("trunkNear", &tn, false), ("trunkMid", &tm, false), ("trunkFar", &tf, false)] {
        let (m, _) = concat(std::slice::from_ref(m));
        if card { c.cards(name, &m); } else { c.tube(name, &m); }
        tris.push(format!("\"{name}\":{}", m.idx.len() / 3));
    }
    let top = near.pos.iter().chain(tn.pos.iter()).map(|p| p.y).fold(0.0, f32::max);
    c.bytes(&format!("\"kind\":\"palm\",\"height\":{top},\"trunk\":{},\"tris\":{{{}}}", po.sp.trunk_h, tris.join(",")))
}

/** a palm's options as it was grown before it had options (palm.rs `PalmOpts::of`): royal 0 (the coconut) or 1 */
#[wasm_bindgen]
pub fn palm_defaults(royal: u32) -> Vec<f32> {
    let key = if royal > 0 { "royal" } else { "palm" };
    let sp = crate::species::all().into_iter().find(|s| s.key == key).unwrap();
    crate::palm::PalmOpts::of(&sp).flat()
}
