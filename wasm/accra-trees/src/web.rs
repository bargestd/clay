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

/// the outline of a 256 px picture of the twig atlas (its rows from the bottom, 4 bytes a pixel), as the bake cuts a card
/// to it (bin/treebake.rs `hull`): eight corners, x and y each
#[wasm_bindgen]
pub fn cell_outline(px: &[u8]) -> Vec<f32> {
    use crate::paint::{octagon, CELL};
    let c: Vec<[f32; 4]> = px.chunks_exact(4).map(|p| [p[0] as f32 / 255.0, p[1] as f32 / 255.0, p[2] as f32 / 255.0, p[3] as f32 / 255.0]).collect();
    let (pad, out) = (1.5 / CELL as f32, |v: f32, p: f32| (v + (v - 0.5).signum() * p).clamp(0.0, 1.0));
    octagon(&c, CELL, 0, 0, CELL, CELL).iter().flat_map(|&(x, y)| [out(x, pad), out(y, pad)]).collect()
}

/** One tree of somebody's own, from Eden Tree's options (ez.rs OPT_*), as the bake makes the game's (eden.rs `bake`), `height`
 *  metres tall, with a ready kind's leaves: its block of the twig atlas, its stem's share of a twig's picture and its
 *  pictures' outlines (`hulls`: the two twigs' and the clump's, eight corners each; empty: whole squares), its donor
 *  species (its fruit). Out as the game's model container, each part's indices moved up by `at` (the vertices already in
 *  that part's buffer: canopy, crownMid, crownFar, trunkMid, trunkFar), so it goes in after what is there as it is. */
#[wasm_bindgen]
pub fn grow_eden(opts: &[f32], height: f32, share: f32, donor: u32, block: u32, hulls: &[f32], at: &[u32]) -> Vec<u8> {
    use crate::pack::{Container, Data};
    use crate::paint::{Cell, SpeciesCells, ATLAS_H, ATLAS_W, CELL};
    let (bx, by) = ((block as usize % 8) * 2, (block as usize / 8) * 2);
    let cell = |cx: usize, cy: usize, k: usize| Cell {
        u0: (cx * CELL) as f32 / ATLAS_W as f32, v0: (cy * CELL) as f32 / ATLAS_H as f32, du: CELL as f32 / ATLAS_W as f32, dv: CELL as f32 / ATLAS_H as f32,
        hull: std::array::from_fn(|i| match hulls.get(k * 16 + i * 2..k * 16 + i * 2 + 2) { Some(h) => (h[0], h[1]),
            None => [(0.0, 0.0), (0.5, 0.0), (1.0, 0.0), (1.0, 0.5), (1.0, 1.0), (0.5, 1.0), (0.0, 1.0), (0.0, 0.5)][i] }) };
    let cells = SpeciesCells { twigs: [cell(bx, by, 0), cell(bx + 1, by, 1)], clump: cell(bx, by + 1, 2) };
    let sp = crate::species::all()[donor as usize];
    let b = crate::eden::bake(opts, height, share, &sp, &cells);
    let (mut lo, mut hi) = (crate::math::v3(1e9, 1e9, 1e9), crate::math::v3(-1e9, -1e9, -1e9));
    for p in &b.near.pos { lo = lo.min(*p); hi = hi.max(*p); }
    if b.near.pos.is_empty() { (lo, hi) = (crate::math::v3(-0.5, 0.0, -0.5), crate::math::v3(0.5, b.height.max(0.5), 0.5)); }
    let top = hi.y.max(b.tn.pos.iter().map(|p| p.y).fold(0.0, f32::max));
    let mut c = Container::new();
    let mut tris = Vec::new();
    for (k, (name, m)) in [("canopy", &b.near), ("crownMid", &b.mid), ("crownFar", &b.far), ("trunkMid", &b.tm), ("trunkFar", &b.tf)].into_iter().enumerate() {
        if k < 3 { c.cards(name, m); } else { c.tube(name, m); }
        let from = at.get(k).copied().unwrap_or(0);
        if let Some(s) = c.sections.last_mut() { s.1 = Data::U32(m.idx.iter().map(|&i| i + from).collect()); }
        tris.push(format!("\"{name}\":{}", m.idx.len() / 3));
    }
    let v = |x: f32, y: f32, z: f32| format!("[{x:.3},{y:.3},{z:.3}]");
    c.bytes(&format!("\"kind\":\"vegtree\",\"height\":{top:.3},\"trunk\":{:.3},\"centre\":{},\"radii\":{},\"tris\":{{{}}}", b.trunk_h,
        v((lo.x + hi.x) / 2.0, (lo.y + hi.y) / 2.0, (lo.z + hi.z) / 2.0), v((hi.x - lo.x) / 2.0, (hi.y - lo.y) / 2.0, (hi.z - lo.z) / 2.0), tris.join(",")))
}
