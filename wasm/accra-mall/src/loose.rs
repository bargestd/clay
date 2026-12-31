//! The mall's loose things: chairs, stools, trolleys, baskets, shoes, hats, pans, plates. Which pieces are, what each is made of and weighs; which of them are
//! near enough to be handed to the physics (wasm/accra-phys matter/own.rs), and where each lies now. A thing is drawn by its own copy in its shop's lot, near
//! and plain: when the physics moves it, only that copy's matrix is written again (src/mall/loose.ts), so nothing new is drawn and it keeps its light.
//! Asked some five times a second; between two, only what moved is touched.
use super::{food, home, racks, solid, stock::{self, FIRST_MESH as OF}, wares, Mall};
use wasm_bindgen::prelude::*;

/// what they are made of: rows of the physics' own table (matter/table.rs), by name
const MADE_OF: [&str; 13] = ["wood", "steel", "plastic", "clay", "aluminium", "cloth", "foam", "rubber", "card", "produce", "bottle", "jerrycan", "odum"];
const WOOD: u8 = 0; const STEEL: u8 = 1; const PLASTIC: u8 = 2; const CLAY: u8 = 3; const ALU: u8 = 4; const CLOTH: u8 = 5; const FOAM: u8 = 6; const RUBBER: u8 = 7; const CARD: u8 = 8; const FOOD: u8 = 9; const GLASS: u8 = 10; const CAN: u8 = 11; const ODUM: u8 = 12;
/// a form: boxes round its model, or turned (own.rs `model`)
const BOX: u8 = 0; const ROUND: u8 = 1; const BALL: u8 = 2;
/// a piece: what it is made of, its form, whether it holds whatever hits it, its weight (kg), its pieces' colour (0: what it is made of)
struct Row(usize, u8, u8, bool, f32, u32);
const ROWS: &[Row] = &[
    Row(food::CHAIR, ODUM, BOX, true, 5.0, 0), Row(OF + stock::DINER, WOOD, BOX, true, 6.0, 0), Row(OF + stock::STOOL, WOOD, BOX, true, 6.5, 0), Row(OF + home::CHAIR_TASK, STEEL, BOX, true, 13.0, 0),
    Row(OF + stock::CART, STEEL, BOX, true, 19.0, 0), Row(OF + stock::BASKET, PLASTIC, BOX, true, 1.1, 0), Row(OF + stock::WOVEN, CLOTH, ROUND, true, 1.0, 0), Row(wares::BASKET_W, CLOTH, ROUND, true, 0.7, 0),
    Row(food::CUP, CARD, ROUND, true, 0.35, 0), Row(food::BURGER, FOOD, BOX, true, 0.25, 0), Row(food::BUCKET, CARD, ROUND, true, 0.7, 0), Row(food::PLATE, CLAY, ROUND, false, 0.6, 0xf2efe6),
    Row(OF + stock::BOWL, CLAY, ROUND, false, 0.5, 0xf2efe6), Row(OF + stock::PLATES, CLAY, ROUND, false, 1.8, 0xf2efe6), Row(OF + stock::CADDY, WOOD, BOX, true, 0.7, 0), Row(OF + stock::SQUEEZE, PLASTIC, ROUND, true, 0.35, 0), Row(OF + stock::POPCORN, CARD, BOX, true, 0.3, 0),
    Row(wares::VASE, CLAY, ROUND, false, 1.1, 0xe4dfd4), Row(wares::LAMP_T, CLAY, ROUND, false, 1.6, 0xe4dfd4), Row(wares::SCENT, GLASS, BOX, false, 0.25, 0xd9d2c0), Row(wares::POT, ALU, ROUND, true, 1.3, 0), Row(wares::BALL, RUBBER, BALL, true, 0.55, 0),
    Row(wares::BAG, CLOTH, BOX, true, 0.9, 0), Row(wares::HAT, CLOTH, BOX, true, 0.15, 0), Row(wares::CUSHION, FOAM, BOX, true, 0.5, 0), Row(wares::BEAR, CLOTH, BOX, true, 0.5, 0), Row(wares::CAR, PLASTIC, BOX, true, 0.4, 0),
    Row(wares::TRAINER, RUBBER, BOX, true, 0.4, 0), Row(wares::BROGUE, RUBBER, BOX, true, 0.45, 0), Row(wares::PUMP, RUBBER, BOX, true, 0.3, 0), Row(wares::SLIDE, RUBBER, BOX, true, 0.25, 0),
    Row(OF + stock::LAPTOP, ALU, BOX, true, 1.6, 0), Row(OF + stock::MONITOR, PLASTIC, BOX, true, 4.0, 0), Row(OF + stock::MONITOR_OFFICE, PLASTIC, BOX, true, 4.0, 0), Row(OF + stock::MONITOR_SALE, PLASTIC, BOX, true, 4.0, 0), Row(OF + stock::WAX_FOLD, CLOTH, BOX, true, 0.6, 0),
    Row(OF + home::CASSEROLE, ALU, ROUND, true, 1.8, 0), Row(OF + home::SAUCEPAN, STEEL, BOX, true, 1.1, 0), Row(OF + home::KEYBOARD, PLASTIC, BOX, true, 0.7, 0), Row(OF + home::HAT_BUCKET, CLOTH, BOX, true, 0.12, 0), Row(OF + home::HAT_BEANIE, CLOTH, BOX, true, 0.12, 0), Row(OF + home::FOLDED, CLOTH, BOX, true, 0.35, 0),
    Row(OF + home::CAMERA_SLR, PLASTIC, BOX, true, 1.0, 0), Row(OF + home::CAMERA_OLD, STEEL, BOX, true, 0.7, 0), Row(OF + home::LENS_ZOOM, STEEL, ROUND, true, 0.6, 0), Row(OF + home::BOTTLE, CAN, ROUND, false, 19.0, 0xbfdcec), Row(OF + home::TOY_BEAR, CLOTH, BOX, true, 0.5, 0), Row(OF + home::FOOTBALL, RUBBER, BALL, true, 0.43, 0), Row(OF + home::BAG_TOTE, CLOTH, BOX, true, 0.9, 0), Row(OF + home::BAG_FLAP, CLOTH, BOX, true, 0.7, 0),
    Row(OF + home::LAMP_TABLE, CLAY, ROUND, false, 1.9, 0xe4dfd4), Row(OF + home::SCENT_SQUARE, GLASS, BOX, false, 0.25, 0xd9d2c0), Row(OF + home::SCENT_ROUND, GLASS, BOX, false, 0.22, 0xd9d2c0),
    Row(OF + home::POT_JUG, CLAY, ROUND, false, 1.3, 0xc4622f), Row(OF + home::POT_BEAKER, CLAY, ROUND, false, 0.9, 0x6a4a34), Row(OF + home::POT_VIOLET, CLAY, ROUND, false, 1.2, 0xe4dfd4), Row(OF + home::POT_GREEN, CLAY, ROUND, false, 0.9, 0x2f7f78),
    Row(OF + home::MICROWAVE, STEEL, BOX, true, 11.0, 0), Row(OF + home::SPEAKER, WOOD, BOX, true, 9.0, 0x2a2a2c),
];
/// the shoes of both packs, a pair to a mesh
const PAIRS: [std::ops::Range<usize>; 2] = [stock::SHOES..stock::WEAR, home::SHOE_HEELS..home::SHOE_BOOTS + 1];
fn row(k: usize) -> Option<(u8, u8, bool, f32, u32)> {
    if let Some(r) = ROWS.iter().find(|r| r.0 == k) { return Some((r.1, r.2, r.3, r.4, r.5)); }
    PAIRS.iter().any(|p| k >= OF && p.contains(&(k - OF))).then_some((RUBBER, BOX, true, 0.6, 0))
}

/// can this piece be moved
pub(crate) fn loose(k: usize) -> bool { row(k).is_some() }
/// the outside models that show their backs when they lie on their side or are looked into (tools/mall/under.mjs): drawn from both
const OPEN: [usize; 33] = [15, 17, 18, 21, 35, 36, 39, 41, 53, 57, 77, 78, 98, 100, 102, 118, 119, 120, 121, 122, 123, 124, 125, 126, 142, 143, 144, 145, 149, 150, 151, 154, 157];
/// and those made here that are open by their nature (pots, cups, shades, bags), the shoes too
const OPEN_MADE: [usize; 13] = [8, 9, 11, 13, 16, 17, 18, 27, 29, 40, 41, 42, 43];
/// where it is drawn (its lot, its place among the copies there, near and plain: -1 none), where it was made and where it is
pub struct One { part: u32, k: u16, near: i32, far: i32, /** its own paint, for the pieces it breaks into (0: what it is made of) */ hue: u32, home: [f32; 16], now: [f32; 16], given: bool, moving: bool, broke: bool, moved: bool }
#[derive(Default)]
pub struct Loose { list: Vec<One>, /** the water bottles among them (stock.rs `keg` draws them) */ kegs: Vec<u32>, /** where each lot's begin */ from: Vec<u32>, kinds: Vec<bool>, give: Vec<u32>, take: Vec<u32>, edits: Vec<f32>, near: Vec<(f32, u32)>, /** those that lie elsewhere or are broken; how many are the physics' */ away: Vec<u32>, given: usize, /** those the physics had when last asked */ has: Vec<u32> }
/// numbers a change: the lot, the piece, its place near and plain, its matrix
/// the mall's own recordings of a thing knocked, by what the thing is and not by what it is made of alone: a shoe does not bounce like a ball nor a pan rattle like a trolley
/// (public/data/v1/sound/mall.json `knock_*`)
const KNOCKS: [&str; 9] = ["clay", "trolley", "chair", "drag", "pot", "plastic", "ball", "cloth", "card"];
fn knock(k: usize, hard: bool) -> Option<usize> {
    const POTS: [usize; 3] = [wares::POT, OF + home::CASSEROLE, OF + home::SAUCEPAN]; const CHAIRS: [usize; 4] = [food::CHAIR, OF + stock::DINER, OF + stock::STOOL, OF + home::CHAIR_TASK]; const CASED: [usize; 4] = [OF + stock::LAPTOP, OF + home::CAMERA_OLD, OF + home::LENS_ZOOM, OF + home::CAMERA_SLR];
    Some(match (k, row(k)?.0) {
        (k, _) if k == OF + stock::CART => 1, (k, _) if CHAIRS.contains(&k) => if hard { 2 } else { 3 }, (k, _) if POTS.contains(&k) => 4, (k, _) if CASED.contains(&k) => 5, (k, _) if k == wares::BALL || k == OF + home::FOOTBALL => 6,
        (_, PLASTIC | CAN) => 5, (_, CARD | RUBBER) => 8, (k, _) if k == OF + stock::WOVEN || k == wares::BASKET_W => 8, (_, CLOTH | FOAM) => 7, _ => return None,
    })
}
const EDIT: usize = 20; const TOLD: usize = 18;

impl Loose {
    /// the water bottles that are whole, where each lies now, whether it was made to stand on its neck
    pub(crate) fn kegs(&self, shown: impl Fn(usize) -> bool) -> impl Iterator<Item = (usize, &[f32; 16], bool)> { self.kegs.iter().map(|&i| (i as usize, &self.list[i as usize])).filter(move |(_, o)| !o.broke && shown(o.part as usize)).map(|(i, o)| (i, &o.now, o.home[5] < 0.0)) }
    /// a lot being put together (fit.rs `keep`): one more of its goods, and where it comes among its kind's copies
    pub(crate) fn add(&mut self, part: usize, k: usize, near: u32, far: Option<u32>, m: [f32; 16], c: [u8; 4]) {
        while self.from.len() <= part { self.from.push(self.list.len() as u32); }
        if self.kinds.is_empty() { self.kinds = (0..stock::PIECES).map(|k| row(k).is_some()).collect(); }
        if !self.kinds[k] { return; }
        if k == OF + home::BOTTLE { self.kegs.push(self.list.len() as u32); }
        self.list.push(One { part: part as u32, k: k as u16, near: near as i32, far: far.map_or(-1, |f| f as i32), hue: if k < stock::ROW && row(k).is_some_and(|r| !r.2) { (c[0] as u32) << 16 | (c[1] as u32) << 8 | c[2] as u32 } else { 0 }, home: m, now: m, given: false, moving: false, broke: false, moved: false });
    }
    fn edit(e: &mut Vec<f32>, o: &One) { e.extend([o.part as f32, o.k as f32, o.near as f32, o.far as f32]); if o.broke { e.extend([0.0; 16]); } else { e.extend(o.now); } }
}
#[wasm_bindgen]
impl Mall {
    pub fn loose_open() -> Vec<u32> { OPEN_MADE.iter().map(|&k| k as u32).chain(OPEN.iter().map(|k| (k + OF) as u32)).collect() }
    pub fn loose_made_of() -> String { MADE_OF.join(" ") }
    /// each loose piece: its number, what it is made of (`loose_made_of`), its form, 1 when it never breaks, its weight, its pieces' colour
    pub fn loose_table() -> Vec<f32> { (0..stock::PIECES).filter_map(|k| row(k).map(|r| [k as f32, r.0 as f32, r.1 as f32, r.2 as u32 as f32, r.3, r.4 as f32])).flatten().collect() }
    /// the pieces that stand where they are and bear what is on them: tables, sofas, beds
    pub fn firm_pieces(&self) -> Vec<u32> {
        let mut v = vec![food::TABLE as u32];
        for (i, s) in self.stock.mesh.iter().enumerate() {
            let k = i + OF; let not = row(k).is_some() || (stock::WEAR..stock::LAPTOP).contains(&i) || (stock::ADS..stock::PARASOL + 3).contains(&i) || (home::WEAR_SHIRT_WHITE..=home::WEAR_JEANS_DARK).contains(&i) || (home::LIFT..=home::DOOR_EYE).contains(&i) || i == stock::PANEL || i == home::CINEMA;
            if !not && s[0] > 0.35 && s[1] > 0.12 && s[2] > 0.3 { v.push(k as u32); }
        }
        v
    }
    /// the mall's walls as they stand empty, for what is thrown (`collide_walls` has the fittings too, as high as one's chest)
    pub fn shell_walls(&self) -> Vec<f32> { solid::walls(self, true) }
    /// every rack as a box: its middle, half its size, how it is turned (three's axes)
    pub fn rack_blocks(&self) -> Vec<f32> {
        self.racks.list.iter().flat_map(|r| { let [w, d, h] = self.racks.designs[r.design].size; let h = if self.racks.designs[r.design].key >> 16 == racks::FREEZER { h * 0.6 } else { h }; let m = &r.m; [m[12] - m[8] * d * 0.5, m[13] + h * 0.5, m[14] - m[10] * d * 0.5, w * 0.5, h * 0.5, d * 0.5, (-m[2]).atan2(m[0])] }).collect()
    }
    /// One stands at (x, y) on `z`: which loose things the physics is to have, the nearest `most` within `reach` m, and which it is to let go of. True when
    /// either list has something in it (`loose_give`, `loose_take`)
    pub fn loose_near(&mut self, x: f32, y: f32, z: f32, reach: f32, most: usize) -> bool {
        let l = &mut self.loose; l.give.clear(); l.take.clear(); l.near.clear();
        let off = |o: &One| { let d = [o.now[12] - x, -o.now[14] - y, (o.now[13] - z - 0.6) * 0.8]; (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt() };
        let here = |p: usize| { let q = &self.parts[p]; (q.c[0] - x).hypot(q.c[1] - y) < q.r + reach + 1.5 };
        let mut ask = |i: usize| { let o = &l.list[i]; if o.broke { return; } let d = off(o); if o.moving { l.near.push((0.0, i as u32)); } else if d < reach || (o.given && d < reach + 1.2) { l.near.push((d - if o.given { 0.4 } else { 0.0 }, i as u32)); } else if o.given { l.take.push(i as u32); } };
        for p in (0..self.parts.len()).filter(|&p| here(p)) { let n = l.list.len(); let at = |p: usize| l.from.get(p).map_or(n, |&f| f as usize); for i in at(p)..at(p + 1) { ask(i); } }
        // (what was carried off, or is still given, wherever it is: those are few)
        for &i in l.has.iter().filter(|&&i| l.list[i as usize].given).chain(l.away.iter().filter(|&&i| !l.list[i as usize].given)) { if !here(l.list[i as usize].part as usize) { ask(i as usize); } }
        l.near.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        for (n, &(_, i)) in l.near.iter().enumerate() { let g = l.list[i as usize].given; if n < most { if !g { l.give.push(i); } } else if g && !l.list[i as usize].moving { l.take.push(i); } }
        // (before the flags: one put back and given again is in it once)
        { let Loose { has, list, give, take, .. } = &mut *l; has.retain(|&i| list[i as usize].given && !take.contains(&i)); has.extend(give.iter()); }
        for &i in &l.give { l.list[i as usize].given = true; } for &i in &l.take { let o = &mut l.list[i as usize]; o.given = false; o.moving = false; }
        l.given = l.given + l.give.len() - l.take.len();
        !l.give.is_empty() || !l.take.is_empty()
    }
    pub fn loose_take(&self) -> Vec<u32> { self.loose.take.clone() }
    pub fn loose_give(&self) -> Vec<u32> { self.loose.give.clone() }
    /// of those to give, the pieces they are, the shops they are in and their matrices
    pub fn loose_pieces(&self) -> Vec<u32> { self.loose.give.iter().map(|&i| self.loose.list[i as usize].k as u32).collect() }
    pub fn loose_hues(&self) -> Vec<u32> { self.loose.give.iter().map(|&i| self.loose.list[i as usize].hue).collect() }
    pub fn loose_shops(&self) -> Vec<u32> { let mut v: Vec<u32> = self.loose.give.iter().map(|&i| self.parts[self.loose.list[i as usize].part as usize].shop as u32).collect(); v.sort_unstable(); v.dedup(); v }
    pub fn loose_places(&self) -> Vec<f32> { self.loose.give.iter().flat_map(|&i| self.loose.list[i as usize].now).collect() }
    /// what the physics said of them after a step (own.rs, 18 numbers each); how many copies are to be written again, at `loose_edits`
    pub fn loose_told(&mut self, told: &[f32]) -> usize {
        let l = &mut self.loose; l.edits.clear();
        for t in told.chunks_exact(TOLD) {
            let Some(o) = l.list.get_mut(t[0] as usize).filter(|o| o.given) else { continue };
            if t[1] == 2.0 { o.broke = true; o.given = false; o.moving = false; } else { o.moving = t[1] == 1.0; o.now.copy_from_slice(&t[2..]); }
            if t[1] == 2.0 { l.given -= 1; }
            if !o.moved { l.away.push(t[0] as u32); } o.moved = true; self.near.stale |= o.k as usize == OF + home::BOTTLE; Loose::edit(&mut l.edits, o);
        }
        l.edits.len() / EDIT
    }
    /// What lies elsewhere or is broken, put back as it was made once nobody is within `far` m of its place nor of it (0: all of it); how many copies to write
    pub fn loose_home(&mut self, x: f32, y: f32, far: f32) -> usize {
        let l = &mut self.loose; l.edits.clear(); l.take.clear();
        for i in std::mem::take(&mut l.away) {
            let o = &mut l.list[i as usize];
            let near = |m: &[f32; 16]| (m[12] - x).hypot(-m[14] - y) < far; if near(&o.home) || (!o.broke && near(&o.now)) { l.away.push(i); continue; }
            self.near.stale |= o.k as usize == OF + home::BOTTLE;
            if o.given { l.take.push(i); l.given -= 1; } o.now = o.home; o.given = false; o.moving = false; o.moved = false; o.broke = false; Loose::edit(&mut l.edits, o);
        }
        l.edits.len() / EDIT
    }
    pub fn knock_names() -> String { KNOCKS.join(" ") }
    /// Something was heard at (x, y, z), `hard` or only slid: which of `knock_names` it is, by the loose thing nearest there; -1 when the mall has no recording of it.
    /// `broke`: a plate, a cup, a vase in pieces
    pub fn knock_as(&self, broke: bool, hard: bool, x: f32, y: f32, z: f32) -> i32 {
        if broke { return 0; }
        let l = &self.loose; let mut best = (1.0f32, -1i32);
        for &i in &l.has { let o = &l.list[i as usize]; if !o.given || o.broke { continue; } let d = ((o.now[12] - x).powi(2) + (-o.now[14] - y).powi(2) + (o.now[13] - z).powi(2)).sqrt() + if o.moving { 0.0 } else { 0.3 }; if d < best.0 { best = (d, knock(o.k as usize, hard).map_or(-1, |n| n as i32)); } }
        best.1
    }
    pub fn loose_edits(&self) -> *const f32 { self.loose.edits.as_ptr() }
    /// how many there are, given now, moved or broken
    pub fn loose_count(&self) -> Vec<u32> { let l = &self.loose.list; vec![l.len() as u32, self.loose.given as u32, self.loose.away.len() as u32] }
}

#[cfg(test)]
mod tests {
    use super::*; use super::super::fit;
    #[test]
    fn a_knock_is_heard_as_the_thing_it_is() {
        let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); let mut f = fit::Fit::empty(); let s = fit::Spot { o: [0.0, 0.0, 0.0], d: [1.0, 0.0] };
        for (i, k) in [food::CHAIR, wares::BALL, wares::TRAINER, wares::POT].into_iter().enumerate() { f.put(k, &s, i as f32 * 2.0, 0.0, 0.0, 0.0, 1.0, [9; 3]); }
        m.keep(f, 0); m.loose_near(3.0, 0.0, 0.0, 9.0, 9); let at = |x: f32, broke, hard| { let n = m.knock_as(broke, hard, x, 0.0, 0.2); if n < 0 { "" } else { KNOCKS[n as usize] } };
        assert_eq!([at(0.1, false, true), at(0.1, false, false), at(2.0, false, true), at(4.0, false, true), at(6.0, false, true), at(12.0, false, true), at(12.0, true, true)], ["chair", "drag", "ball", "card", "pot", "", "clay"]);
    }
    #[test]
    fn the_nearest_are_given_moved_and_put_back() {
        let mut m = super::super::tests::small(&[1, 0, 0, 0, 0, 1]); let mut f = fit::Fit::empty(); let s = fit::Spot { o: [0.0, 0.0, 0.0], d: [1.0, 0.0] };
        for i in 0..20 { f.put(food::CHAIR, &s, i as f32, 0.0, 0.0, 0.3, 1.0, [9, 9, 9]); f.put(food::TABLE, &s, i as f32, 1.0, 0.0, 0.0, 1.0, [9; 3]); }
        m.keep(f, 0); assert_eq!(m.loose_count()[0], 20);
        assert!(m.loose_near(0.0, 0.0, 0.0, 3.5, 3)); let g = m.loose_give(); assert_eq!(g.len(), 3); assert!(!m.loose_near(0.0, 0.0, 0.0, 3.5, 3));
        let mut t = vec![g[0] as f32, 1.0]; t.extend(m.loose_places().iter().take(0)); t.extend([1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 2.0, 0.3, 5.0, 1.0]); assert_eq!(m.loose_told(&t), 1);
        let i = g[0] as usize; assert!(m.loose.list[i].moving && m.loose.list[i].now[14] == 5.0); t[1] = 0.0; m.loose_told(&t);
        assert!(m.loose_near(40.0, 0.0, 0.0, 3.5, 3)); assert_eq!(m.loose_take().len(), 3); assert_eq!(m.loose_home(40.0, 0.0, 30.0), 1); assert_eq!(m.loose.list[i].now, m.loose.list[i].home); assert_eq!(m.loose_count()[2], 0);
        // (put back under one's nose and given again: once)
        assert!(m.loose_near(0.0, 0.0, 0.0, 3.5, 3)); assert_eq!(m.loose_count()[1], 3); m.loose_told(&t); assert_eq!(m.loose_home(0.0, 0.0, 0.0), 1); assert!(m.loose_near(0.0, 0.0, 0.0, 3.5, 3)); assert_eq!((m.loose_give().len(), m.loose.has.len(), m.loose_count()[1]), (1, 3, 3));
    }
}
