//! The editor's plant edits on a chunk's records (src/gen/worldEditsPlants.ts): the pipeline's plants taken out, those
//! placed by hand and the planted areas' put in the culling cell they stand in. To the bit what the TypeScript made until
//! 18 Dec 2026 (kept for the check in tools/veg/editPlantsTs.ts; tools/veg/editcheck.ts). And, for each plant given
//! fallen leaves (world.json `leaves`), its bed as wasm/accra-leaves game.rs takes it.
use crate::plants::{bend_of, hash32, imul, shrub_kind_of, third_byte, Plants, CELLS, MODEL_STEP, SHRUB_SP, VEG_Q};
use wasm_bindgen::prelude::*;

/// f64s a placed plant: x, y, species, size, width, height, tone, bend (-1 none), yaw (NaN none), kind (-1 none),
/// one of the pipeline's (1), its leaves (a row of `leaves`; -1 the trees' default, -2 none), a tree's own kind (-1: dealt
/// by its species)
const ADD: usize = 13;
/// f64s an area: plants a hectare, size classes from and to, seed, clears (1), its leaves (-1 none), weights, the weights (8)
const AREA: usize = 15;
/// floats a row of leaves: cover, a minute, spread, heap, green, dry, rot, how far plants differ (0..1), leaf (-1 the
/// plant's own)
const LV: usize = 9;
const BED: usize = 16;
const MASK_N: i32 = 100;
const MASK_B: usize = 1250;

#[derive(Clone, Copy)]
struct P { x: f64, y: f64, sp: u32, k: u32, w: u32, h: u32, tone: u32, bend: f64, yaw: f64, kind: i32, city: bool, lv: i32, tree: i32 }

/// what an edit leaves: the added plants to be stood on the ground, and the beds
#[wasm_bindgen]
#[derive(Default)]
pub struct Edits { add: Vec<f64>, beds: Vec<f32>, n_add: u32,
    // the crowns, for the beds: a tree model's and a shrub kind's radius, base and top at scale 1, and leaf
    crown: Vec<f32>, shrub: Vec<f32>,
    // the records whose leaves an edit switched off, and which records have a bed (default_beds)
    off: Vec<u32>, has: Vec<bool>,
    // the chunk's road surfaces at 2 m (road_mask), whether set for this chunk, and the scratch of its fill
    road: Vec<u8>, road_set: bool, edge: Vec<f32>, xs: Vec<f32>,
    // where the railway keeps the city's plants off (set_clear): plots (their middle, an axis, half their sides along it and across) and the tracks' pieces
    plots: Vec<[f64; 6]>, tracks: Vec<[f64; 4]> }
/// how far off a track's middle nothing stands (m): the trains are 2.9 m wide, and a trunk has its own girth
const TRACK_CLEAR: f64 = 2.8;
/// half a train and its sway, which no crown hangs into (m), and how high over the ground a crown is over its roof
const TRAIN: (f64, f64) = (1.75, 4.8);
/// the road mask's cells a side (2 m, over the 500 m chunk and 6 m round it)
const RN: usize = 256;
const RC: f32 = 2.0;

/// a bed of a row of leaves `l`: each plant its own amounts round those set, from its hash (one nearly bare beside one
/// well shed)
#[allow(clippy::too_many_arguments)]
fn push_bed(beds: &mut Vec<f32>, l: &[f32], h: u32, lx: f32, lz: f32, r: f32, b: f32, t: f32, own: f32, rec: u32) {
    let u = |s: u32| (hash32(h ^ s) >> 8) as f32 / 16777216.0 * 2.0 - 1.0; let f = |s: u32, by: f32| 1.0 + l[7] * by * u(s);
    beds.extend_from_slice(&[lx, lz, 0.0, r, b, t, if l[8] >= 0.0 { l[8] } else { own }, (l[0] * f(0x1f3d5b79, 1.0)).min(1.0), l[1] * f(0x6c8e9cf5, 1.0), l[2] * f(0x3243f6a9, 0.25), l[3] * f(0x2b7e1517, 0.6), l[4] * f(0x41c64e6d, 1.0), (l[5] * f(0x7f4a7c15, 0.5)).min(1.0), l[6] * f(0x5851f42d, 1.0), (h >> 8) as f32 / 16777216.0, rec as f32]); }
/// a tree's crown for its bed: radius, base, top and leaf from its model value and width class
fn crown_of(crown: &[f32], v: f64, w: u32) -> (f32, f32, f32, f32) { let wd = 0.8 + 0.5 / 7.0 * (w & 7) as f32; let m = (v / MODEL_STEP).floor(); let sc = (v - m * MODEL_STEP) as f32; let q = &crown[(m as usize * 4).min(crown.len() - 4)..]; (q[0] * sc * wd, q[1] * sc, q[2] * sc, q[3]) }

fn mask_at(x: f64, y: f64, size: f64) -> i32 { let c = size / MASK_N as f64; let (i, j) = ((x / c).floor(), (y / c).floor()); if i < 0.0 || j < 0.0 || i >= MASK_N as f64 || j >= MASK_N as f64 { -1 } else { j as i32 * MASK_N + i as i32 } }
fn bit(m: &[u8], o: i32) -> bool { let o = o as usize; (m[o >> 3] >> (o & 7)) & 1 == 1 }

#[allow(clippy::too_many_arguments)]
fn scatter(a: &[f64], mask: &[u8], c0: f64, c1: f64, size: f64, density: f64, out: &mut Vec<P>) {
    let s = (10000.0 / a[0].max(1.0)).sqrt().max(1.5); let half = size / 2.0; let (x0, y0) = (c0 - half, c1 - half); let n = a[6] as usize; let mix = &a[7..7 + n];
    let mut tot = 0.0; for w in mix { tot += w.max(0.0); } if tot == 0.0 { tot = 1.0; } let (k0, k1) = (a[1].min(a[2]) as u32, a[1].max(a[2]) as u32); let seed = a[3] as i64 as i32;
    for gj in (y0 / s).floor() as i32..=((y0 + size) / s).floor() as i32 { for gi in (x0 / s).floor() as i32..=((x0 + size) / s).floor() as i32 {
        let h = hash32(imul(gi + 0x9e37, 73856093) ^ imul(gj + 0x79b9, 19349663) ^ imul(seed.wrapping_add(1), 83492791)); let h2 = hash32(h ^ 0x5bd1e995);
        if density < 1.0 && (h2 & 1023) as f64 / 1024.0 > density { continue; }
        let x = (gi as f64 + 0.15 + 0.7 * ((h & 1023) as f64 / 1023.0)) * s; let y = (gj as f64 + 0.15 + 0.7 * (((h >> 10) & 1023) as f64 / 1023.0)) * s; let o = mask_at(x - x0, y - y0, size); if o < 0 || !bit(mask, o) { continue; }
        let mut r = ((h2 >> 10) & 1023) as f64 / 1024.0 * tot; let mut sp = 0; while sp + 1 < n { r -= mix[sp].max(0.0); if r < 0.0 { break; } sp += 1; }
        let t = h >> 27; out.push(P { x, y, sp: sp as u32, k: k0 + (h2 >> 20) % (k1 - k0 + 1), w: 2 + (h >> 20) % 5, h: (h >> 25) & 3, tone: if t < 27 { t % 3 } else { 3 + t % 5 }, bend: -1.0, yaw: f64::NAN, kind: -1, city: false, lv: a[5] as i32, tree: -1 }); } } }

#[wasm_bindgen]
impl Edits {
    #[wasm_bindgen(constructor)] pub fn new() -> Edits { Edits::default() }
    /// Where the city's own plants of the next chunk do not stand: on a station's plot or a platform (`plots`: nine numbers each, src/rail/laid.ts `clear`, of which the
    /// first six are read) and on a track (`tracks`: x0, y0, x1, y1). What is planted by hand stands where it was put. Taken by one `edit`, then forgotten
    pub fn set_clear(&mut self, plots: &[f64], tracks: &[f64]) {
        self.plots.clear(); self.plots.extend(plots.chunks_exact(9).map(|p| [p[0], p[1], p[2], p[3], p[4], p[5]]));
        self.tracks.clear(); self.tracks.extend(tracks.chunks_exact(4).map(|p| [p[0], p[1], p[2], p[3]])); }
    /// `reach`: how far the crown goes from the trunk where a train passes (0: a shrub, or a crown over its roof)
    fn cleared(&self, x: f64, y: f64, reach: f64) -> bool {
        let off = TRACK_CLEAR.max(TRAIN.0 + reach);
        self.plots.iter().any(|p| { let (dx, dy) = (x - p[0], y - p[1]); (dx * p[2] + dy * p[3]).abs() <= p[4] && (dx * p[3] - dy * p[2]).abs() <= p[5] })
            || self.tracks.iter().any(|t| { let (ax, ay, dx, dy) = (x - t[0], y - t[1], t[2] - t[0], t[3] - t[1]); let k = ((ax * dx + ay * dy) / (dx * dx + dy * dy).max(1e-9)).clamp(0.0, 1.0);
                let (ex, ey) = (ax - dx * k, ay - dy * k); ex * ex + ey * ey <= off * off }) }
    /// four floats a tree's model and a shrub's kind: radius, base and top at scale 1, leaf
    pub fn set_crowns(&mut self, models: &[f32], shrubs: &[f32]) { self.crown = models.to_vec(); self.shrub = shrubs.to_vec(); }
    /// floats (x, y, record) a plant to be stood on the ground: the city's own x, y
    pub fn add_ptr(&self) -> *const f64 { self.add.as_ptr() }
    pub fn add_n(&self) -> u32 { self.n_add }
    /// the beds: x, z from the chunk's middle, (the ground's height, the caller's), crown radius, base, top, leaf, then a
    /// row of leaves, a seed, and which record it is under
    pub fn beds_ptr(&self) -> *const f32 { self.beds.as_ptr() }
    pub fn beds_n(&self) -> u32 { (self.beds.len() / BED) as u32 }
    /// nothing from an edit: a chunk with none
    pub fn clear(&mut self) { self.add.clear(); self.beds.clear(); self.off.clear(); self.n_add = 0; }
    /// The chunk's road surfaces (the road pack's: `verts` x, y pairs times `q` from the chunk's centre, `rings` each
    /// ring's vertex count, `surfs` each surface's ring count, its holes after its outline) filled at 2 m, for
    /// default_beds' road-side trees. Empty: a chunk with no roads.
    pub fn road_mask(&mut self, verts: &[i32], q: f32, rings: &[u16], surfs: &[u16]) {
        self.road.clear(); self.road.resize(RN * RN, 0); self.road_set = true;
        let h = RN as f32 * RC * 0.5; let (mut v, mut ri) = (0usize, 0usize);
        for &ns in surfs {
            self.edge.clear(); let (mut y0, mut y1) = (f32::MAX, f32::MIN);
            for _ in 0..ns as usize { let Some(&nl) = rings.get(ri) else { return; }; ri += 1; let nl = nl as usize;
                if (v + nl) * 2 > verts.len() { return; }
                for i in 0..nl { let (a, b) = (v + i, v + (i + 1) % nl);
                    let (ax, ay, bx, by) = (verts[a * 2] as f32 * q, verts[a * 2 + 1] as f32 * q, verts[b * 2] as f32 * q, verts[b * 2 + 1] as f32 * q);
                    self.edge.extend_from_slice(&[ax, ay, bx, by]); y0 = y0.min(ay); y1 = y1.max(ay);
                    // (a vertex's own cell: a strip narrower than a cell is still a road)
                    let (cx, cy) = (((ax + h) / RC) as i32, ((ay + h) / RC) as i32); if cx >= 0 && cy >= 0 && (cx as usize) < RN && (cy as usize) < RN { self.road[cy as usize * RN + cx as usize] = 1; } }
                v += nl; }
            // even-odd over all its rings, row by row through the cells' centres
            let r0 = (((y0 + h) / RC - 0.5).ceil()).max(0.0) as usize; let r1 = (((y1 + h) / RC - 0.5).floor()).min(RN as f32 - 1.0);
            if r1 < 0.0 { continue; }
            for r in r0..=r1 as usize { let yc = (r as f32 + 0.5) * RC - h; self.xs.clear();
                for e in self.edge.chunks_exact(4) { if (e[1] <= yc) != (e[3] <= yc) { self.xs.push(e[0] + (yc - e[1]) * (e[2] - e[0]) / (e[3] - e[1])); } }
                self.xs.sort_unstable_by(|a, b| a.total_cmp(b));
                for p in self.xs.chunks_exact(2) { let c0 = ((p[0] + h) / RC - 0.5).ceil().max(0.0) as usize; let c1 = ((p[1] + h) / RC - 0.5).floor().min(RN as f32 - 1.0);
                    if c1 < 0.0 { continue; } for c in c0..=c1 as usize { self.road[r * RN + c] = 1; } } }
        }
    }
    /// whether a road lies within `reach` m of (x, y) (from the chunk's centre; road_mask)
    fn by_road(&self, x: f32, y: f32, reach: f32) -> bool {
        let h = RN as f32 * RC * 0.5; let (fx, fy) = ((x + h) / RC - 0.5, (y + h) / RC - 0.5); let rr = reach / RC + 0.71;
        let (c0, c1) = ((fx - rr).ceil().max(0.0) as usize, (fx + rr).floor().min(RN as f32 - 1.0)); let (r0, r1) = ((fy - rr).ceil().max(0.0) as usize, (fy + rr).floor().min(RN as f32 - 1.0));
        if c1 < 0.0 || r1 < 0.0 { return false; }
        for r in r0..=r1 as usize { let dy = r as f32 - fy; let row = &self.road[r * RN..][..RN];
            for c in c0..=c1 as usize { let dx = c as f32 - fx; if row[c] != 0 && dx * dx + dy * dy <= rr * rr { return true; } } }
        false
    }
    /// Every road-side tree of a chunk's records (inst, prm, as the edits left them: one whose crown, or the metre
    /// past it, is over a road surface of road_mask's, where the painted leaves lay before) not given its own leaves by
    /// an edit nor switched off by one: a bed of `row` (the default leaves, LV floats; Kobina, 21 Dec 2026: "add fallen
    /// leaves to only the plant that had the previous flat texture (only road side trees)"). Not the shrubs or the
    /// palms. Without road_mask for this chunk, none. Returns the beds there are now.
    pub fn default_beds(&mut self, inst: &[f32], prm: &[u8], row: &[f32], key: u32) -> u32 {
        let n = inst.len() / 4; let roads = std::mem::replace(&mut self.road_set, false);
        if !roads || row.len() < LV || self.crown.is_empty() { return self.beds_n(); }
        self.has.clear(); self.has.resize(n, false);
        for b in self.beds.chunks_exact(BED) { let r = b[15] as usize; if r < n { self.has[r] = true; } }
        for &r in &self.off { if (r as usize) < n { self.has[r as usize] = true; } }
        for i in 0..n { if self.has[i] { continue; } let (o, sp) = (i * 4, (prm[i * 4 + 1] & 7) as u32); if sp == SHRUB_SP || sp >= 6 { continue; }
            let h = hash32((prm[o] as u32 | (prm[o + 3] as u32) << 8 | (i as u32) << 16) ^ key.wrapping_mul(0x9e3779b1));
            let (r, b, t, own) = crown_of(&self.crown, inst[o + 3] as f64, (prm[o + 2] & 7) as u32);
            if !self.by_road(inst[o], -inst[o + 2], r + 1.0) { continue; }
            push_bed(&mut self.beds, row, h, inst[o], inst[o + 2], r, b, t, own, i as u32); }
        self.beds_n() }
}

#[wasm_bindgen]
impl Plants {
    /// A chunk's records (inst, prm, cells) with its edits, into inst / prm / cells; returns how many.
    /// `removed`: the plants taken out (qx * 4096 + qy); `masks`: the areas' bits, one after the other
    #[allow(clippy::too_many_arguments)]
    pub fn edit(&mut self, e: &mut Edits, inst: &[f32], prm: &[u8], cells: &[u16], removed: &[i32], added: &[f64], areas: &[f64], masks: &[u8], leaves: &[f32], key: u32, c0: f64, c1: f64, size: f64, density: f64) -> u32 {
        let step = size / VEG_Q; let half = size / 2.0; let cs = size / 4.0; let mut gone = removed.to_vec(); gone.sort_unstable(); e.add.clear(); e.beds.clear(); e.off.clear(); e.n_add = 0;
        let clearing: Vec<&[u8]> = areas.chunks_exact(AREA).zip(masks.chunks_exact(MASK_B)).filter(|(a, _)| a[4] != 0.0).map(|(_, m)| m).collect();
        let mut list: Vec<P> = added.chunks_exact(ADD).map(|a| P { x: a[0], y: a[1], sp: a[2] as u32, k: a[3] as u32, w: a[4] as u32, h: a[5] as u32, tone: a[6] as u32, bend: a[7], yaw: a[8], kind: a[9] as i32, city: a[10] != 0.0, lv: a[11] as i32, tree: a[12] as i32 }).collect();
        for (a, m) in areas.chunks_exact(AREA).zip(masks.chunks_exact(MASK_B)) { scatter(a, m, c0, c1, size, density, &mut list); }
        let mut by: Vec<Vec<u32>> = vec![vec![]; CELLS]; let cl = |v: f64| ((v + half) / cs).floor().clamp(0.0, 3.0) as usize;
        for (i, a) in list.iter().enumerate() { let (lx, ly) = (a.x - c0, a.y - c1); if lx.abs() > half || ly.abs() > half { continue; } by[cl(ly) * 4 + cl(lx)].push(i as u32); }
        let mut oi: Vec<f32> = Vec::with_capacity(inst.len() + list.len() * 4); let mut op: Vec<u8> = Vec::with_capacity(prm.len() + list.len() * 4); self.cells = [0; CELLS]; let mut k = 0usize;
        for c in 0..CELLS {
            for _ in 0..if cells.is_empty() { 0 } else { cells[c] } { let o = k * 4; k += 1; let (lx, ly) = (inst[o] as f64, -(inst[o + 2] as f64));
                let q = |v: f64| ((v + half) / step - 0.5 + 0.5).floor() as i32; if gone.binary_search(&(q(lx) * 4096 + q(ly))).is_ok() { continue; }
                if !clearing.is_empty() { let o = mask_at(lx + half, ly + half, size); if o >= 0 && clearing.iter().any(|m| bit(m, o)) { continue; } }
                let reach = if e.tracks.is_empty() || e.crown.is_empty() || (prm[o + 1] & 7) as u32 >= SHRUB_SP.min(6) { 0.0 } else { let (r, b, ..) = crown_of(&e.crown, inst[o + 3] as f64, (prm[o + 2] & 7) as u32); if (b as f64) < TRAIN.1 { r as f64 } else { 0.0 } };
                if e.cleared(lx + c0, ly + c1, reach) { continue; }
                oi.extend_from_slice(&inst[o..o + 4]); op.extend_from_slice(&prm[o..o + 4]); self.cells[c] += 1; }
            for &i in &by[c] { let a = list[i as usize]; let (lx, ly) = (a.x - c0, a.y - c1); let q = |v: f64| ((v + half) / step).floor().clamp(0.0, VEG_Q - 1.0) as i32; let (qx, qy) = (q(lx), q(ly));
                let h = hash32(imul(qx + 1, 73856093) ^ imul(qy + 1, 19349663) ^ imul(key as i32 + 1, 83492791)); let sp = a.sp & 7; let s = self.scale[(a.k & 31) as usize]; let tree = sp != SHRUB_SP; let hp = self.species_h[sp as usize] * s * self.ht[(a.h & 3) as usize]; let mut tone = a.tone & 7;
                let v = if !tree { s } else if a.tree >= 0 { self.sized(a.tree as usize, 0, hp, s) } else if a.city { let v = self.deal_city(sp, tone, a.x, a.y, h, hp, s); tone = self.tone(); v } else { self.deal(sp, tone, a.x, a.y, h, hp, s) };
                let rec = (oi.len() / 4) as u32; oi.extend_from_slice(&[lx as f32, 0.0, (-ly) as f32, v as f32]); e.add.extend_from_slice(&[a.x, a.y, rec as f64]); e.n_add += 1;
                let yaw = if a.yaw.is_nan() { h & 255 } else { ((a.yaw / 360.0) * 256.0 + 0.5).floor() as i32 as u32 & 255 };
                let bits = if a.bend >= 0.0 && tree { (a.bend + 0.5).floor().min(15.0) as u32 } else if !tree { if a.kind >= 0 { a.kind as u32 & 31 } else { shrub_kind_of((hash32(h ^ 0x5bd1e995) >> 8) as f64 / 16777216.0, &self.garden) } } else { bend_of(sp, hash32(h ^ 0x27d4eb2f)) };
                op.extend_from_slice(&[yaw as u8, ((sp | (tone << 3) | ((if tree { 1 } else { a.h & 3 }) << 6)) & 255) as u8, (third_byte(sp, a.w, bits, h) & 255) as u8, (h >> 24) as u8]); self.cells[c] += 1;
                if a.lv >= 0 { let l = &leaves[a.lv as usize * LV..][..LV]; let (r, b, t, own) = if tree { crown_of(&e.crown, v, a.w) } else { let wd = 0.8 + 0.5 / 7.0 * (a.w & 7) as f32; let q = &e.shrub[(bits as usize * 4).min(e.shrub.len() - 4)..]; (q[0] * s as f32 * wd, q[1] * s as f32, q[2] * s as f32, q[3]) };
                    push_bed(&mut e.beds, l, h, lx as f32, (-ly) as f32, r, b, t, own, rec); } else if a.lv == -2 { e.off.push(rec); } } }
        e.plots.clear(); e.tracks.clear(); self.inst = oi; self.prm = op; (self.inst.len() / 4) as u32 }
    /// the shrubs' kinds a plant placed by hand is dealt from (src/veg/shrubs.ts SHRUB_GARDEN)
    pub fn set_garden(&mut self, k: &[u32], w: &[f64]) { self.garden = k.iter().copied().zip(w.iter().copied()).collect(); }
}

#[cfg(test)]
mod clear_tests {
    use super::*;
    #[test]
    fn plots_and_tracks() {
        let mut e = Edits::default(); let r = std::f64::consts::FRAC_1_SQRT_2;
        e.set_clear(&[100.0, 50.0, r, r, 20.0, 5.0, 0.0, 0.0, 0.0], &[0.0, 0.0, 30.0, 0.0]);
        assert!(e.cleared(113.0, 63.0, 0.0) && !e.cleared(115.0, 65.0, 0.0) && e.cleared(103.0, 47.0, 0.0) && !e.cleared(104.0, 46.0, 0.0));
        assert!(e.cleared(15.0, 2.7, 0.0) && !e.cleared(15.0, 2.9, 0.0) && e.cleared(-2.0, -1.0, 0.0) && !e.cleared(33.0, 0.0, 0.0));
        // (a crown of 4 m hangs into a train from 5.7 m off, not from 5.8)
        assert!(e.cleared(15.0, 5.7, 4.0) && !e.cleared(15.0, 5.8, 4.0));
    }
}
