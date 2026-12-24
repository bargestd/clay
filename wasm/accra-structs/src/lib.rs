//! Accra Flight: the placed structures' geometry and the authored buildings' concrete walls (src/gen/structs.ts).
mod conc;
mod footbridge;
mod parts;
mod walls;

use conc::Conc;
use wasm_bindgen::prelude::*;

/// A concrete mesh on its way out: each array is taken once (moved, not cloned).
#[wasm_bindgen]
pub struct ConcOut(Conc);

#[wasm_bindgen]
impl ConcOut {
    pub fn positions(&mut self) -> Vec<f32> { std::mem::take(&mut self.0.pos) }
    pub fn colors(&mut self) -> Vec<u8> { std::mem::take(&mut self.0.col) }
    pub fn look_a(&mut self) -> Vec<u8> { std::mem::take(&mut self.0.la) }
    pub fn look_b(&mut self) -> Vec<u8> { std::mem::take(&mut self.0.lb) }
    pub fn look_c(&mut self) -> Vec<u8> { std::mem::take(&mut self.0.lc) }
    pub fn heights(&mut self) -> Vec<u16> { std::mem::take(&mut self.0.hgt) }
    pub fn along(&mut self) -> Vec<f32> { std::mem::take(&mut self.0.along) }
    pub fn indices(&mut self) -> Vec<u32> { std::mem::take(&mut self.0.idx) }
    pub fn bounds(&self) -> Vec<f32> { [self.0.lo, self.0.hi].concat() }
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn wall_faces(a: &[f32], b: &[f32], c: &[f32], d: &[f32], flags: &[u8], who: &[u16], site: &[f32], looks: &[u8], ox: f32, oz: f32) -> ConcOut {
    ConcOut(walls::build(a, b, c, d, flags, who, site, looks, ox, oz))
}

/// a footbridge's meshes on their way out
#[wasm_bindgen]
pub struct FootbridgeOut {
    b: footbridge::Built,
    plain: (Vec<f32>, Vec<u8>, Vec<u8>, Vec<u32>),
    pub z0: f32,
}

#[wasm_bindgen]
impl FootbridgeOut {
    /// the concrete in the concrete program's vertices, with the bridge's look (High, Ultra)
    pub fn conc(&self, look: &[u8]) -> ConcOut { ConcOut(self.b.conc.conc(look)) }
    /// the concrete in the road material's vertices (Low, Medium): laid once, then each array taken
    pub fn lay_plain(&mut self, layer: u8) { self.plain = self.b.conc.plain(layer); }
    pub fn plain_positions(&mut self) -> Vec<f32> { std::mem::take(&mut self.plain.0) }
    pub fn plain_colors(&mut self) -> Vec<u8> { std::mem::take(&mut self.plain.1) }
    pub fn plain_layers(&mut self) -> Vec<u8> { std::mem::take(&mut self.plain.2) }
    pub fn plain_indices(&mut self) -> Vec<u32> { std::mem::take(&mut self.plain.3) }
    pub fn steel_positions(&mut self) -> Vec<f32> { std::mem::take(&mut self.b.steel.pos) }
    pub fn steel_normals(&mut self) -> Vec<i8> { std::mem::take(&mut self.b.steel.nor) }
    pub fn steel_colors(&mut self) -> Vec<u8> { std::mem::take(&mut self.b.steel.col) }
    pub fn steel_indices(&mut self) -> Vec<u32> { std::mem::take(&mut self.b.steel.idx) }
    pub fn rail_positions(&mut self) -> Vec<f32> { std::mem::take(&mut self.b.rails.pos) }
    pub fn rail_normals(&mut self) -> Vec<i8> { std::mem::take(&mut self.b.rails.nor) }
    pub fn rail_places(&mut self) -> Vec<f32> { std::mem::take(&mut self.b.rails.uvk) }
    pub fn rail_colors(&mut self) -> Vec<u8> { std::mem::take(&mut self.b.rails.col) }
    pub fn rail_indices(&mut self) -> Vec<u32> { std::mem::take(&mut self.b.rails.idx) }
    pub fn tris(&self) -> u32 { self.b.conc.tris() + (self.b.steel.idx.len() + self.b.rails.idx.len()) as u32 / 3 }
}

/// `opt`: style, deck height, rail, pier, slope, legs, stairs at each end, ramp at each end, widths of the deck, the stairs
/// and the ramps, the paint's r, g, b (src/gen/structs.ts footbridge); `path`, `roads`: pairs; `ways`: for each way up on
/// the map its end, 1 for a ramp, its number of points and then those; `heights`: the terrain on a lattice of `nu`
/// across, `cell` apart from (gu, gv), over the sea
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn footbridge(opt: &[f32], path: &[f32], main0: f32, main1: f32, roads: &[f32], ways: &[f32], heights: &[f32], gu: f32, gv: f32, nu: usize, cell: f32) -> FootbridgeOut {
    let o = footbridge::Opt { style: opt[0] as u8, deck_h: opt[1], rail: opt[2] as u8, pier: opt[3] as u8, slope: opt[4], legs: opt[5] as usize,
        stairs: [opt[6] as u8, opt[7] as u8], ramp: [opt[8] as u8, opt[9] as u8], width: opt[10], stair_w: opt[11], ramp_w: opt[12],
        paint: [opt[13] as u8, opt[14] as u8, opt[15] as u8] };
    let two = |a: &[f32]| a.chunks_exact(2).map(|p| [p[0], p[1]]).collect::<Vec<_>>();
    let mut list = Vec::new();
    let mut k = 0;
    while k + 3 <= ways.len() {
        let n = ways[k + 2] as usize * 2;
        list.push(footbridge::Way { end: ways[k] as usize & 1, ramp: ways[k + 1] > 0.5, line: two(&ways[k + 3..k + 3 + n]) });
        k += 3 + n;
    }
    let mut g = footbridge::Ground { h: heights, u0: gu, v0: gv, nu, cell, z0: 0.0 };
    // the walking surface: so far over the highest of the road under the main span
    let top = (0..=24).map(|k| g.at(main0 + (main1 - main0) * k as f32 / 24.0, 0.0)).fold(f32::NEG_INFINITY, f32::max);
    g.z0 = top + 0.05 + o.deck_h;
    FootbridgeOut { b: footbridge::build(&o, &two(path), [main0, main1], &two(roads), &list, &g), plain: Default::default(), z0: g.z0 }
}
