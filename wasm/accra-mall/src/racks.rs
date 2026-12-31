//! Whole racks (Kobina, 28 Dec 2026: "for whole racks of products we can make octahedral imposters for the whole racks/shelves ... a room full of say 10 racks
//! with 1000 items each will not render 10000 items but 10 items"). A supermarket's shelves, freezers, fridges and a bottle shop's walls are copies of a few
//! designs, each one length of 1.24 m with its goods on it, made once here. What the goods stand in is drawn as it is
//! made at every distance, one mesh a kind; the goods near the eye too, and past that all of a rack's are one box of eight triangles that looks into pictures of
//! them (src/mall/racks.ts; tools/mall/racks.mjs takes them). Which is which is worked out when the eye has moved
//! 0.4 m or turned, never each frame, and what is written then has a bound taken at load.
use super::{finish::*, fit::{Fit, Rng, Spot, OWN}, market, stock::{self, Stock}, Mall, Mesh};
use wasm_bindgen::prelude::*;

pub const WIDE: f32 = 1.24;
/// the kinds of rack: a side of an aisle's shelves, a side of a chest freezer, an open fridge, a bottle shop's wall
pub const AISLE: u32 = 0; pub const FREEZER: u32 = 1; pub const FRIDGE: u32 = 2; pub const WALL: u32 = 3;
/// how many designs of each: of an aisle for each of its eight departments, of the freezers, of the fridges (four with drinks, two and two with a shelf of other things), of the walls
pub const VARIANTS: [u32; 4] = [4, 4, 8, 6];
const WHITE: [u8; 3] = [236, 236, 232]; const DARK: [u8; 3] = [34, 34, 38];
pub const OAK: [u8; 3] = [92, 62, 42];

/// a design by its key: the kind, the department, the variant
pub fn key(kind: u32, dept: u32, variant: u32) -> u32 { kind << 16 | dept << 8 | variant }
pub struct Design { pub key: u32, pub frame: Mesh, pub goods: Vec<(usize, [f32; 16], [u8; 4])>, /** how wide, deep and high */ pub size: [f32; 3] }
/// one standing in a shop: its place (three's axes), the shop's own colour on it, and what it is drawn as (0 not, 1 its picture, 2 itself)
pub struct Rack { pub design: usize, pub m: [f32; 16], pub shop: usize, pub accent: [u8; 3], pub level: u8 }
/// How much farther out than the rest each kind keeps its own goods. Bottles stand apart, clear and thin-necked, with dark wood behind: a picture of them
/// breaks up at 3 m, and a bottle shop is one room (High: 0.1 to 0.5 ms more than with pictures from 4 m)
const HOLD: [f32; 4] = [1.0, 1.0, 1.0, 2.5];
#[derive(Default)]
pub struct Racks { pub designs: Vec<Design>, pub list: Vec<Rack>, near: Vec<u32>, far: Vec<u32>, order: Vec<(f32, u32)>, places: Vec<Vec<f32>>, looks: Vec<Vec<u8>> }

/// a design made at the plan's middle, facing north: its back on the line y = 0
pub fn make(k: u32, st: &Stock) -> Design {
    let (kind, dept) = (k >> 16, (k >> 8 & 255) as usize); let mut r = Rng::new(k.wrapping_mul(2_654_435_761) ^ 0x51ab); let v = k & 255;
    let p = Spot { o: [0.0; 3], d: [1.0, 0.0] }; let mut f = Fit::empty(); let mut m = Mesh::default();
    // (what a kind stands in is the same in all of its designs: one mesh. Each one's prices are its own, by where it stands: material.ts)
    let mut own = Rng::new(kind + 7);
    let size = match kind {
        AISLE => {
            p.boxed(&mut m, 0.0, 0.24, 0.0, WIDE, 0.48, 0.1, DARK, PAINT); p.boxed(&mut m, 0.0, 0.01, 0.1, WIDE, 0.02, 1.85, WHITE, PAINT);
            for l in 0..5 {
                let z = 0.1 + l as f32 * 0.375; let dep = if l == 0 { 0.44 } else { 0.38 };
                if l > 0 { p.boxed(&mut m, 0.0, 0.02 + dep * 0.5, z - 0.025, WIDE, dep, 0.025, WHITE, METAL); market::prices(&mut m, &p, 0.021 + dep, z - 0.032, &mut own); }
                st.shelf(&mut f, &p, dep, z, [0.33, dep - 0.02], dept, WIDE, &mut r);
            }
            [WIDE, 0.485, 1.96]
        }
        FREEZER => { market::freezer(&mut m, &p, OWN, &mut own); for y in [0.42f32, 0.215] { st.shelf(&mut f, &p, y, 0.5, [0.33, 0.2], stock::FROZEN, WIDE, &mut r); } [WIDE, 0.555, 0.98] }
        FRIDGE => {
            market::fridge(&mut m, &p, OWN, &mut own);
            for (l, (dep, z)) in market::FRIDGE.iter().enumerate() { let other = match v { 0..=3 => false, 4 | 5 => l > 1, _ => l < 2 }; st.shelf(&mut f, &p, *dep, *z, [0.36, 0.36], if other { 4 } else { stock::CHILL }, 1.22, &mut r); }
            [WIDE, 0.895, 2.30]
        }
        _ => {
            p.boxed(&mut m, 0.0, 0.02, 0.0, WIDE, 0.04, 2.5, OAK, WOOD); p.boxed(&mut m, -0.605, 0.17, 0.0, 0.03, 0.32, 2.5, OAK, WOOD); p.boxed(&mut m, 0.0, 0.19, 2.5, WIDE, 0.38, 0.06, OAK, WOOD); p.boxed(&mut m, 0.0, 0.33, 2.488, 1.1, 0.03, 0.012, [255, 226, 180], LAMP);
            for l in 0..6 { let z = 0.1 + l as f32 * 0.4; p.boxed(&mut m, 0.0, 0.17, z - 0.03, 1.2, 0.32, 0.03, OAK, WOOD); st.shelf(&mut f, &p, 0.31, z, [0.36, 0.28], stock::SPIRITS, 1.18, &mut r); }
            [WIDE, 0.385, 2.565]
        }
    };
    Design { key: k, frame: seen(m, kind != FREEZER), goods: f.goods, size }
}
/// a mesh without what nobody can see of a rack: undersides that stand on the floor and, where it has a back (`back`), what faces that
fn seen(m: Mesh, back: bool) -> Mesh {
    let mut o = Mesh::default(); let mut to = vec![u32::MAX; m.pos.len() / 3];
    for t in m.idx.chunks_exact(3) {
        let all = |f: &dyn Fn(usize) -> bool| t.iter().all(|&v| f(v as usize));
        if back && all(&|v| m.nrm[v * 4 + 2] > 120) || all(&|v| m.nrm[v * 4 + 1] < -120 && m.pos[v * 3 + 1] < 0.002) { continue; }
        for &v in t { let v = v as usize; if to[v] == u32::MAX { to[v] = (o.pos.len() / 3) as u32; o.pos.extend(&m.pos[v * 3..v * 3 + 3]); o.nrm.extend(&m.nrm[v * 4..v * 4 + 4]); o.col.extend(&m.col[v * 4..v * 4 + 4]); } o.idx.push(to[v]); }
    }
    o
}
/// a variant that is not the last one along its run: a run of racks never shows the same one twice together
pub(crate) fn other(kind: u32, last: &mut u32, r: &mut Rng) -> u32 { let n = VARIANTS[kind as usize]; let v = if *last >= n { (r.f() * n as f32) as u32 % n } else { (*last + 1 + (r.f() * (n - 1) as f32) as u32 % (n - 1)) % n }; *last = v; v }
/// a design's place times a rack's
fn set(a: &[f32; 16], b: &[f32; 16]) -> [f32; 16] {
    // (both only turn about the upright, a thing's own size in its first and third)
    let mut o = [0.0f32; 16];
    for c in 0..4 { for r in 0..4 { o[c * 4 + r] = (0..4).map(|k| a[k * 4 + r] * b[c * 4 + k]).sum(); } }
    o
}

#[wasm_bindgen]
impl Mall {
    /// the racks of what was fitted last, kept: `Fit::racks`
    pub(crate) fn keep_racks(&mut self, f: &super::fit::Fit, shop: usize) {
        for (k, s, accent) in &f.racks {
            let design = self.racks.designs.iter().position(|d| d.key == *k).unwrap_or_else(|| { self.racks.designs.push(make(*k, &self.stock)); self.racks.designs.len() - 1 });
            let (c, n) = (s.d[0], s.d[1]); let m = [c, 0.0, -n, 0.0, 0.0, 1.0, 0.0, 0.0, n, 0.0, c, 0.0, s.o[0], s.o[2], -s.o[1], 1.0];
            for g in &self.racks.designs[design].goods { if stock::is_drink(&self.stock, g.0, g.2) { self.rows.push(stock::DrinkRow { part: stock::RACK + self.racks.list.len(), kind: g.0 - stock::ROW, m: set(&m, &g.1), c: g.2 }); } }
            self.racks.list.push(Rack { design, m, shop, accent: *accent, level: 0 });
        }
    }
    /// every design there can be, whether a shop has it or not, in one order: what tools/mall/racks.mjs takes pictures of
    pub fn rack_keys() -> Vec<u32> {
        let mut v = Vec::new();
        for d in 0..8 { for i in 0..VARIANTS[0] { v.push(key(AISLE, d, i)); } }
        for (k, n) in [(FREEZER, VARIANTS[1]), (FRIDGE, VARIANTS[2]), (WALL, VARIANTS[3])] { for i in 0..n { v.push(key(k, 0, i)); } }
        v
    }
    /// each design's key, and how wide, deep and high it is
    pub fn rack_designs(&self) -> Vec<f32> { self.racks.designs.iter().flat_map(|d| [d.key as f32, d.size[0], d.size[1], d.size[2]]).collect() }
    pub fn rack_design(&mut self, key: u32) -> usize { self.racks.designs.iter().position(|d| d.key == key).unwrap_or_else(|| { self.racks.designs.push(make(key, &self.stock)); self.racks.designs.len() - 1 }) }
    /// what a design stands in; `of` the goods on it: the piece, then where the next piece's begin
    pub fn rack_frame(&self, design: usize) -> super::fit::Piece { super::fit::Piece::of(self.racks.designs[design].frame.clone()) }
    pub fn rack_goods(&self, design: usize, kind: usize) -> Vec<f32> { self.racks.designs[design].goods.iter().filter(|g| g.0 == kind).flat_map(|g| g.1).collect() }
    pub fn rack_goods_looks(&self, design: usize, kind: usize) -> Vec<u8> { self.racks.designs[design].goods.iter().filter(|g| g.0 == kind).flat_map(|g| g.2).collect() }
    /// how many near the eye now
    pub fn rack_near(&self) -> usize { self.racks.near.len() }
    /// how many racks stand in the mall; for the light's bake each one's design, place and shop's colour
    pub fn rack_count(&self) -> usize { self.racks.list.len() }
    pub fn rack_place(&self, i: usize) -> Vec<f32> { let r = &self.racks.list[i]; let mut v = vec![r.design as f32]; v.extend(r.m); v.extend(r.accent.map(f32::from)); v }
    /// the most that can be near at once within `reach` m of an eye anywhere: racks, then rows of goods of each kind
    pub fn rack_most(&self, reach: f32) -> Vec<u32> {
        let l = &self.racks.list; let mut most = [0u32; 6];
        // (what a rack of each design holds, counted once; and how far off it is still drawn itself)
        let of: Vec<([u32; 6], f32)> = self.racks.designs.iter().map(|d| { let mut n = [1u32, 0, 0, 0, 0, 0]; for g in &d.goods { if !stock::is_drink(&self.stock, g.0, g.2) { n[1 + g.0 - stock::ROW] += 1; } } (n, (reach * HOLD[(d.key >> 16) as usize] + 1.6).powi(2)) }).collect();
        for a in l {
            // (an eye in front of each: what is within reach of it and a little over)
            let eye = [a.m[12] - a.m[8] * 1.3, a.m[14] - a.m[10] * 1.3]; let mut n = [0u32; 6];
            for b in l { let (x, y) = (b.m[12] - eye[0], b.m[14] - eye[1]); let (c, r) = &of[b.design]; if x * x + y * y < *r { for k in 0..6 { n[k] += c[k]; } } }
            for k in 0..6 { most[k] = most[k].max(n[k]); }
        }
        most.to_vec()
    }
    /// What each rack is drawn as for an eye there (map axes, `z` its feet) looking along (`dx`, `dy`), `cos` of half as wide as it sees and some more (-1: all
    /// round): itself within `near` m (0.5 m more once it is), else its picture, nothing where its shop is a picture itself; `near` below nothing: every one its picture. True when anything changed
    #[allow(clippy::too_many_arguments)]
    pub fn racks_pick(&mut self, x: f32, y: f32, z: f32, dx: f32, dy: f32, cos: f32, near: f32) -> bool {
        let mut on = vec![false; self.units.len()]; for p in &self.parts { if p.level > 0 && p.shop < on.len() { on[p.shop] = true; } }
        let turn = cos.clamp(-1.0, 1.0).acos(); let q = &mut self.racks; q.order.clear(); let mut changed = false;
        for (i, r) in q.list.iter_mut().enumerate() {
            let v = [r.m[12] - x, -r.m[14] - y]; let d = v[0].hypot(v[1]);
            let far = (r.m[13] - z).abs() > 3.0; let near = near * HOLD[(q.designs[r.design].key >> 16) as usize];
            // (out of view: farther round than half the view and its own half-width seen from there)
            let seen = near < 0.0 || on[r.shop] && (d < 2.2 || cos <= -1.0 || { let a = ((v[0] * dx + v[1] * dy) / d).clamp(-1.0, 1.0).acos(); a < turn + (1.0 / d).min(1.0).asin() });
            let level = if !seen { 0 } else if !far && d < near + if r.level == 2 { 0.5 } else { 0.0 } { 2 } else { 1 };
            if level != r.level { r.level = level; changed = true; }
            if level > 0 { q.order.push((d, i as u32)); }
        }
        if !changed { return false; }
        // (the nearest first, so that what is behind is not worked out)
        q.order.sort_unstable_by(|a, b| a.0.total_cmp(&b.0)); q.near.clear(); q.far.clear();
        for &(_, i) in &q.order { if q.list[i as usize].level == 2 { q.near.push(i); } else { q.far.push(i); } }
        q.places.resize_with(5, Vec::new); q.looks.resize_with(5, Vec::new); for k in 0..5 { q.places[k].clear(); q.looks[k].clear(); }
        for &i in &q.near { let r = &q.list[i as usize]; for g in &q.designs[r.design].goods { if stock::is_drink(&self.stock, g.0, g.2) { continue; } let k = g.0 - stock::ROW; q.places[k].extend(set(&r.m, &g.1)); q.looks[k].extend(g.2); } }
        true
    }
    /// after `racks_pick`: the near racks' rows of a kind (0 to 4: stock.rs ROW on)
    pub fn rack_rows(&self, kind: usize) -> Vec<f32> { self.racks.places.get(kind).cloned().unwrap_or_default() }
    pub fn rack_rows_looks(&self, kind: usize) -> Vec<u8> { self.racks.looks.get(kind).cloned().unwrap_or_default() }
    /// the racks of a kind in view, near or far, or (kind -1) all whose goods are pictures: places, and each one's colour with its design after it
    pub fn rack_places(&self, kind: i32) -> Vec<f32> { self.shown(kind).iter().flat_map(|&i| self.racks.list[i as usize].m).collect() }
    pub fn rack_colours(&self, kind: i32) -> Vec<u8> { self.shown(kind).iter().flat_map(|&i| { let r = &self.racks.list[i as usize]; [r.accent[0], r.accent[1], r.accent[2], r.design as u8] }).collect() }
    fn shown(&self, kind: i32) -> Vec<u32> { if kind < 0 { self.racks.far.clone() } else { self.racks.near.iter().chain(&self.racks.far).copied().filter(|&i| self.racks.designs[self.racks.list[i as usize].design].key >> 16 == kind as u32).collect() } }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_design_is_the_same_each_time_and_stays_in_its_box() {
        let st = stock::tests::few();
        for k in Mall::rack_keys() {
            let (a, b) = (make(k, &st), make(k, &st)); assert_eq!(a.goods.len(), b.goods.len()); assert_eq!(a.frame.pos, b.frame.pos); assert_eq!(a.frame.pos, make(k & 0xffff_0000, &st).frame.pos); assert_eq!(a.frame.col, make(k & 0xffff_0000, &st).frame.col); assert!(a.goods.iter().all(|g| stock::is_row(g.0)) && a.goods.len() >= 4);
            for p in a.frame.pos.chunks_exact(3) { assert!(p[0].abs() <= 0.6251 && p[1] >= -0.001 && p[1] <= a.size[2] + 0.002 && p[2] <= 0.001 && p[2] >= -a.size[1] - 0.002, "{k:x}: {p:?} in {:?}", a.size); }
            for g in &a.goods { let q = st.items[g.2[0] as usize]; assert!(g.1[13] + q.h <= a.size[2] && -g.1[14] <= a.size[1], "{k:x}"); }
        }
    }
    #[test]
    fn no_two_alike_side_by_side() { let mut r = Rng::new(4); let mut last = 99; let mut was = 99; for _ in 0..500 { let v = other(AISLE, &mut last, &mut r); assert!(v < 4 && v != was); was = v; } }
}
