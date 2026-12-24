// What grows in a house's yard (Kobina, 14 Dec 2026: "ornamental plants, fruit plants and backyard gardens"): from the
// spots the pipeline found in each yard (pipeline/accra_pipeline/yardplants.py, g_i_j.bin), the house's own hash, the
// preset (Quality.yardPlants) and the editor's settings (BuildingEdit.yardPlants, yardDensity, yardKinds, yardGarden),
// one call a chunk deals:
//
//   - the vegetation's records (src/gen/vegetation.ts's layout: x, foot above the drawn ground, -y, scale; four bytes)
//     for the fruit trees (Eden mango and orange, the coconut palm, banana and plantain stools), the shrubs along the
//     compound walls and by the gates (hibiscus, bougainvillea, croton, ixora, ti...), the plants in the pots and the
//     garden's crops (cassava, cocoyam, plantain), merged into a chunk's own records cell by cell (`merge`);
//   - the props' records (src/render/yardPlants.ts): the pots (cement, plastic, cut jerrycan, old tyre) and the
//     garden's ridges;
//   - the gardens themselves as rectangles, for what else stands in a yard (the waste bins keep off them).
//
// The same inputs give the same plants in every job (the vegetation's, the collision's, the building detail's): every
// choice is a hash of the spot's own place. Rates are estimates from street pictures of Nima, Madina, Legon, East Legon
// and Tabora until Kobina's say otherwise (docs/worklog/yard-plants-session.md).
use wasm_bindgen::prelude::*;

#[inline]
fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846ca68b);
    x ^= x >> 16;
    x
}
#[inline]
fn u01(h: u32, salt: u32) -> f32 {
    (hash32(h ^ salt.wrapping_mul(0x9e3779b9)) >> 8) as f32 / 16777216.0
}

/** spot kinds (yardplants.py) */
const K_TREE: u8 = 0;
const K_BED: u8 = 1;
const K_RUN: u8 = 2;
const K_GATE: u8 = 3;
const K_GARDEN: u8 = 4;
/** the pack's 5 cm */
const Q: f32 = 0.05;
/** the vegetation's species (src/veg/species.ts) */
const SP_SMALL: u8 = 3;
const SP_SHRUB: u8 = 5;
const SP_PALM: u8 = 6;
/** a tree's model rides in its scale, this much a model (src/veg/dealt.ts VEG_MODEL_STEP) */
const MODEL_STEP: f32 = 32.0;
/** a shrub is drawn at this times its scale (src/veg/shrubs.ts SHRUB_SCALE) */
const SHRUB_SCALE: f32 = 3.8;
/** the shrub kinds used here (src/veg/shrubs.ts SHRUB_KINDS) */
const S_TI_RED: u8 = 0;
const S_TI_PINK: u8 = 1;
const S_DRACAENA: u8 = 2;
const S_FERN: u8 = 3;
const S_HIBISCUS: u8 = 4;
const S_BOUG: u8 = 5;
const S_CROTON: u8 = 6;
const S_IXORA: u8 = 7;
const S_DURANTA: u8 = 9;
const S_COPPER: u8 = 10;
const S_PLANTAIN: u8 = 11;
const S_CASSAVA: u8 = 12;
const S_COCOYAM: u8 = 13;
const S_SNAKE: u8 = 14;
const S_ALLAMANDA: u8 = 16;
const S_ARECA: u8 = 22;
const S_SAGO: u8 = 23;
const S_AGAVE: u8 = 24;
const S_CALADIUM: u8 = 25;
const S_BANANA: u8 = 30;
/** the shrub models' heights at scale 1 (m, src/veg/shrubs.gen.ts), by kind */
const SHRUB_H: [f32; 32] = [1.885, 1.556, 1.56, 0.65, 2.106, 2.325, 1.548, 1.373, 2.226, 1.471, 2.085, 4.054, 2.256, 1.046, 0.874, 2.246,
    1.874, 2.609, 2.514, 1.495, 2.233, 1.677, 3.004, 0.89, 0.846, 0.461, 2.355, 3.009, 1.886, 2.289, 6.038, 1.307];

/** the groups the editor turns on and off (BuildingEdit.yardKinds bits, src/gen/yardPlants.ts YARD_KINDS) */
pub const G_MANGO: u32 = 1;
pub const G_ORANGE: u32 = 1 << 1;
pub const G_COCONUT: u32 = 1 << 2;
pub const G_BANANA: u32 = 1 << 3;
pub const G_PLANTAIN: u32 = 1 << 4;
pub const G_HIBISCUS: u32 = 1 << 8;
pub const G_BOUG: u32 = 1 << 9;
pub const G_CROTON: u32 = 1 << 10;
pub const G_IXORA: u32 = 1 << 11;
pub const G_TI: u32 = 1 << 12;
pub const G_PALMS: u32 = 1 << 13;
pub const G_SUCC: u32 = 1 << 14;
pub const G_POTS: u32 = 1 << 15;

/** the prop models (src/render/yardPlants.ts MODELS) */
pub const P_CEMENT: u8 = 0;
pub const P_PLASTIC: u8 = 1;
pub const P_JERRYCAN: u8 = 2;
pub const P_TYRE: u8 = 3;
pub const P_RIDGE: u8 = 4;
/** a pot's rim above its foot, and its soil below the rim (m at scale 1), by model */
const POT_RIM: [f32; 4] = [0.42, 0.34, 0.30, 0.22];
/** a pot's radius at its rim (m at scale 1) */
const POT_R: [f32; 4] = [0.27, 0.2, 0.17, 0.32];
const SOIL_DOWN: f32 = 0.04;
/** a garden's ridges: across the bed this far apart (m), this wide at the foot, this high */
const RIDGE_STEP: f32 = 0.95;
/** a ridge's pieces (m) */
const RIDGE_PIECE: f32 = 1.2;
/** a pot's model and scale: cement 35%, plastic 30%, cut jerrycan 15%, an old tyre 20% */
fn pot_pick(h: u32) -> (u8, f32) {
    let r = u01(h, 40);
    let model = if r < 0.35 { P_CEMENT } else if r < 0.65 { P_PLASTIC } else if r < 0.8 { P_JERRYCAN } else { P_TYRE };
    (model, 0.8 + 0.45 * u01(h, 41))
}

/** how far past its chunk's edge a house's yard keeps its plants (m: a yard spot is at most YARD_REACH, 30 m, from
 *  its house in the pipeline, and a house is its chunk's by its middle) */
const YARD_SPILL: f32 = 40.0;

/** a ridge's length (m, at least a piece) and its pieces */
fn ridge_pieces(len: f32) -> (f32, u32) {
    let len = len.max(RIDGE_PIECE);
    (len, (len / RIDGE_PIECE).round().max(1.0) as u32)
}

/** a ridge's foot under the ground (m): its edges sunk, so it rises out of the soil with no seam */
const RIDGE_SINK: f32 = 0.03;
/** a wall bed's plants this much further off the wall than the pipeline's run (m: the run is 0.7 m off the wall's face) */
const BED_PUSH: f32 = 0.5;
/** a gate's shrub this much further in from the gate than its spot (m) */
const GATE_IN: f32 = 0.7;
/** a house run's line off the house's outline (pipeline yardplants.py POT_OFF), and a pot's rim off the outline (m) */
const RUN_OFF: f32 = 0.35;
const POT_CLEAR: f32 = 0.22;
/** floats a prop record: x, y (from the chunk centre, m), foot above the drawn ground, heading (radians, clockwise from
 *  north), model, variant (colour, wear: 0..255), scale, length (a ridge's, m; 0 otherwise) */
pub const PROP_REC: usize = 8;
/** floats a garden: x, y (world m), half long, half short, heading (256 steps a turn clockwise from north), kind (0
 *  ridged beds, 1 a flat plot), the building's index */
pub const GARDEN_REC: usize = 7;

/// One g_i_j.bin, held in the module's memory for as long as its pack tile is near (the worker frees it).
#[wasm_bindgen]
pub struct YardFile {
    b: Vec<u16>,
    /** each house's first spot */
    first: Vec<u32>,
    k: Vec<u8>,
    q: Vec<i16>,
    a: Vec<u8>,
    s: Vec<u8>,
}

#[wasm_bindgen]
impl YardFile {
    #[wasm_bindgen(constructor)]
    pub fn new(b: &[u16], n: &[u8], k: &[u8], q: &[i16], a: &[u8], s: &[u8]) -> YardFile {
        let mut first = Vec::with_capacity(b.len() + 1);
        let mut at = 0u32;
        for &c in n {
            first.push(at);
            at += c as u32;
        }
        first.push(at);
        YardFile { b: b.to_vec(), first, k: k.to_vec(), q: q.to_vec(), a: a.to_vec(), s: s.to_vec() }
    }
    /** the houses' records whose building index is in [lo, hi): the first and past the last (they are sorted) */
    fn range(&self, lo: u32, hi: u32) -> (usize, usize) {
        let i0 = self.b.partition_point(|&v| (v as u32) < lo);
        let i1 = self.b.partition_point(|&v| (v as u32) < hi);
        (i0, i1)
    }
}

/** a house's settings as the job hands them (4 bytes a building of the chunk's slice; none: every default):
 *  [flags: 1 plants set, 2 plants on, 4 garden set, 8 garden on, 16 taken out (hidden, moved, reshaped)],
 *  [density 0..254 as 0..2 times the preset's, 255 the preset's], [kinds lo], [kinds hi] */
struct House {
    on: bool,
    density: f32,
    kinds: u32,
    garden: i8,
}

#[wasm_bindgen]
pub struct YardPlants {
    /** a tree slot's models: mango 5 sizes, orange 5, then the coconut: model id, height (m at scale 1), crown radius */
    trees: Vec<f32>,
    // the dealt plants of the last `deal`
    inst: Vec<f32>,
    prm: Vec<u8>,
    cell: Vec<u8>,
    props: Vec<f32>,
    gardens: Vec<f32>,
    // the last `merge`
    m_inst: Vec<f32>,
    m_prm: Vec<u8>,
    m_cells: Vec<u16>,
    /** the props packed to draw (pack_props) */
    packed: Vec<f32>,
    /** the ground the last deal's plants and pots stand on: (x, y from the chunk's centre, radius) each, for what else
     *  stands in a yard (the waste bins: wasm/accra-gen bins.rs) */
    taken: Vec<f32>,
    /** the ground points of the last `foot_points` */
    foot: Vec<f32>,
    /** dealing the gardens' rectangles only (deal_gardens) */
    gardens_only: bool,
    /** the merged records that are the yard's (their indices) */
    added: Vec<u32>,
    /** the vegetation's cells a chunk side (src/veg/species.ts VEG_CELLS) */
    cells: usize,
}

impl Default for YardPlants {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl YardPlants {
    #[wasm_bindgen(constructor)]
    pub fn new() -> YardPlants {
        YardPlants { trees: Vec::new(), inst: Vec::new(), prm: Vec::new(), cell: Vec::new(), props: Vec::new(), gardens: Vec::new(),
            m_inst: Vec::new(), m_prm: Vec::new(), m_cells: Vec::new(), added: Vec::new(), packed: Vec::new(), taken: Vec::new(), foot: Vec::new(), gardens_only: false, cells: 4 }
    }
    /** the tree models, once: 11 x [model, height, crown radius] (src/gen/yardPlants.ts treeTable) */
    pub fn set_trees(&mut self, t: &[f32]) {
        self.trees = t.to_vec();
    }

    /**
     * Deal the yards of the houses `lo..hi` of `f` (a chunk's slice of its building pack), the chunk `key` (ci * 4096 +
     * cj) of side `size` m. `share` the preset's (Quality.yardPlants: 0 none, 1 Accra's rates), `level` what it draws
     * (1 trees only, 2 also shrubs and the garden's crops, 3 also the pots and their plants and the ridges), `edits` 4
     * bytes a house of the slice (or empty). Returns the plants dealt; the props and gardens are read after.
     */
    pub fn deal(&mut self, f: &YardFile, lo: u32, hi: u32, key: u32, size: f32, share: f32, level: u32, edits: &[u8]) -> u32 {
        self.inst.clear();
        self.taken.clear();
        self.prm.clear();
        self.cell.clear();
        self.props.clear();
        self.gardens.clear();
        if share <= 0.0 || level == 0 {
            return 0;
        }
        let (i0, i1) = f.range(lo, hi);
        for hi_ in i0..i1 {
            let b = f.b[hi_] as u32;
            let hs = self.house(edits, b - lo, share);
            if !hs.on {
                continue;
            }
            let (s0, s1) = (f.first[hi_] as usize, f.first[hi_ + 1] as usize);
            // the house's own hash: its first spot's place and the chunk
            let hh = hash32((f.q[2 * s0] as i32 as u32).wrapping_mul(73856093) ^ (f.q[2 * s0 + 1] as i32 as u32).wrapping_mul(19349663)
                ^ key.wrapping_mul(83492791) ^ b);
            self.house_yard(f, s0, s1, hh, &hs, key, size, level);
        }
        (self.inst.len() / 4) as u32
    }

    /**
     * `deal`'s gardens alone (for a job that reads only their rectangles):
     * the same rectangles as a full deal's, as each garden is decided by its own spot's hash and its house's, and
     * nothing else dealt. Returns the gardens' count (`gardens_ptr`); the plants, props and taken ground are left empty
     */
    #[allow(clippy::too_many_arguments)]
    pub fn deal_gardens(&mut self, f: &YardFile, lo: u32, hi: u32, key: u32, size: f32, share: f32, edits: &[u8]) -> u32 {
        self.gardens_only = true;
        self.deal(f, lo, hi, key, size, share, 1, edits);
        self.gardens_only = false;
        self.gardens_len()
    }

    fn house(&self, edits: &[u8], i: u32, share: f32) -> House {
        let mut h = House { on: true, density: share, kinds: 0xffff_ffff, garden: -1 };
        let o = 4 * i as usize;
        if o + 3 < edits.len() {
            let fl = edits[o];
            if fl & 16 != 0 || (fl & 1 != 0 && fl & 2 == 0) {
                h.on = false;
            }
            if edits[o + 1] != 255 {
                h.density = share.max(0.25) * edits[o + 1] as f32 / 127.0;
            }
            let k = edits[o + 2] as u32 | (edits[o + 3] as u32) << 8;
            if fl & 1 != 0 {
                h.kinds = k | 0xffff_0000;
            }
            if fl & 4 != 0 {
                h.garden = if fl & 8 != 0 { 1 } else { 0 };
            }
        }
        h
    }

    #[allow(clippy::too_many_arguments)]
    fn house_yard(&mut self, f: &YardFile, s0: usize, s1: usize, hh: u32, hs: &House, key: u32, size: f32, level: u32) {
        let d = hs.density;
        // (how a household gardens: one hash for the whole yard, so a yard is lush or bare as a whole)
        let lush = u01(hh, 1);
        let mut trees = 0;
        let mut runs_used = 0;
        let mut beds_used = 0;
        // (one ornamental kind for the house's beds, a second sometimes)
        let bed_kind = pick_bed(u01(hh, 2), hs.kinds);
        let bed_kind2 = pick_bed(u01(hh, 3), hs.kinds);
        let pots_on = level >= 3 && hs.kinds & G_POTS != 0 && u01(hh, 4) < (0.45 * d).min(0.95);
        for s in s0..s1 {
            let kd = f.k[s] & 7;
            if self.gardens_only && kd != K_GARDEN {
                continue;
            }
            let head = (f.k[s] >> 3) as f32 * (std::f32::consts::TAU / 32.0);
            let (tx, ty) = (head.sin(), head.cos());
            let (x, y) = (f.q[2 * s] as f32 * Q, f.q[2 * s + 1] as f32 * Q);
            let sh = hash32(hh ^ (s as u32 - s0 as u32).wrapping_mul(0x27d4eb2f));
            match kd {
                K_TREE => {
                    // the first tree spot on 55% of houses, the second on 25%, the third on 8% (times the density)
                    let rate = [0.55, 0.25, 0.08][trees.min(2)] * d * (0.6 + 0.8 * lush);
                    trees += 1;
                    if u01(sh, 5) >= rate {
                        continue;
                    }
                    let room = f.a[s] as f32 * 0.1;
                    self.tree(x, y, room, sh, hs.kinds, key, size, level);
                }
                K_BED => {
                    if level < 2 || beds_used >= 2 || u01(sh, 6) >= (0.6 * d * (0.5 + lush)).min(0.95) {
                        continue;
                    }
                    beds_used += 1;
                    let len = f.a[s] as f32 * 0.25;
                    let kind = if u01(sh, 7) < 0.7 { bed_kind } else { bed_kind2 };
                    if kind == 255 {
                        continue;
                    }
                    // along the run, 1.1 to 1.9 m apart, the odd gap; BED_PUSH further off the wall (the run's side: the
                    // wall on its left (0) or right (1)), so a shrub's leaves do not come through it
                    let (ax, ay) = if f.s[s] == 0 { (ty, -tx) } else { (-ty, tx) };
                    let (x, y) = (x + ax * BED_PUSH, y + ay * BED_PUSH);
                    let step = 1.1 + 0.8 * u01(sh, 8);
                    let mut u = 0.4 + 0.5 * u01(sh, 9);
                    let mut i = 0u32;
                    while u < len - 0.3 {
                        let ph = hash32(sh ^ i.wrapping_mul(0x85ebca6b));
                        if u01(ph, 10) < 0.85 {
                            let k = if u01(ph, 11) < 0.12 { bed_kind2.min(bed_kind) } else { kind };
                            let jit = (u01(ph, 12) - 0.5) * 0.3;
                            self.shrub_w(x + tx * u, y + ty * u, jit * -ty, jit * tx, k, 0.8 + 0.5 * u01(ph, 13), ph, key, size, 0.0, 0);
                        }
                        u += step * (0.8 + 0.4 * u01(ph, 14));
                        i += 1;
                    }
                }
                K_GATE => {
                    // the bougainvillea by the gate (40%), else a hibiscus or a pot pair
                    if level < 2 {
                        continue;
                    }
                    // (a shrub GATE_IN further in from the gate than the spot (the spot is 1 m in, by the compound wall),
                    // and narrow, so its leaves do not come through the wall)
                    let r = u01(sh, 15);
                    let (gx, gy) = (x + tx * GATE_IN, y + ty * GATE_IN);
                    if r < 0.4 * d && hs.kinds & G_BOUG != 0 {
                        self.shrub_w(gx, gy, 0.0, 0.0, S_BOUG, 1.1 + 0.4 * u01(sh, 16), sh, key, size, 0.0, 1);
                    } else if r < 0.6 * d && hs.kinds & G_HIBISCUS != 0 {
                        self.shrub_w(gx, gy, 0.0, 0.0, S_HIBISCUS, 0.9 + 0.3 * u01(sh, 16), sh, key, size, 0.0, 1);
                    } else if pots_on && r < 0.85 {
                        self.pot(x, y, head, sh, hs.kinds, key, size);
                    }
                }
                K_RUN => {
                    if !pots_on || runs_used >= 2 || u01(sh, 17) >= 0.6 {
                        continue;
                    }
                    runs_used += 1;
                    let len = f.a[s] as f32 * 0.25;
                    // a cluster of 2 to 6 pots from a point along the run, side by side
                    let n = 2 + (u01(sh, 18) * 5.0 * (0.5 + lush)) as u32;
                    let mut u = (len - 0.3).max(0.0) * u01(sh, 19) * 0.6 + 0.2;
                    for i in 0..n {
                        if u > len - 0.2 {
                            break;
                        }
                        let ph = hash32(sh ^ (i + 1).wrapping_mul(0xc2b2ae35));
                        // (the pot's centre a little off the run's line, outward: the run is RUN_OFF off the house's
                        // outline, and the pot's rim POT_CLEAR clear of it, the wall's plinth and render standing proud)
                        let (pm, psc) = pot_pick(ph);
                        let out = (0.05 + 0.1 * u01(ph, 20)).max(POT_R[pm as usize] * psc + POT_CLEAR - RUN_OFF);
                        let w = self.pot(x + tx * u + ty * out, y + ty * u - tx * out, head, ph, hs.kinds, key, size);
                        u += 2.0 * w + 0.08 + 0.25 * u01(ph, 21);
                    }
                }
                K_GARDEN => {
                    let on = match hs.garden {
                        1 => true,
                        0 => false,
                        _ => garden_on(sh, d, lush),
                    };
                    if !on {
                        continue;
                    }
                    let (hl, hw) = (f.a[s] as f32 * 0.1, f.s[s] as f32 * 0.1);
                    let gkind = if u01(sh, 22) < 0.75 { 0.0 } else { 1.0 };
                    self.gardens.extend_from_slice(&[x, y, hl, hw, (f.k[s] >> 3) as f32 * 8.0, gkind, 0.0]);
                    if level >= 2 && !self.gardens_only {
                        self.garden(x, y, tx, ty, hl, hw, gkind > 0.5, sh, level, key, size);
                    }
                }
                _ => {}
            }
        }
    }

    /** a fruit tree at (x, y) with `room` m round its trunk */
    #[allow(clippy::too_many_arguments)]
    fn tree(&mut self, x: f32, y: f32, room: f32, h: u32, kinds: u32, key: u32, size: f32, level: u32) {
        // (the crown may reach over a wall or a roof by about half its room again)
        let reach = room * 1.5 + 0.6;
        let r = u01(h, 30);
        // mango 34, banana 18, plantain 10, coconut 16, orange 22 (pawpaw, avocado, guava come later)
        let w = [(G_MANGO, 34.0), (G_BANANA, 18.0), (G_PLANTAIN, 10.0), (G_COCONUT, 16.0), (G_ORANGE, 22.0)];
        let mut tot = 0.0;
        for (g, wt) in w {
            if kinds & g != 0 {
                tot += wt;
            }
        }
        if tot <= 0.0 {
            return;
        }
        let mut t = r * tot;
        let mut pick = 0;
        for (g, wt) in w {
            if kinds & g == 0 {
                continue;
            }
            if t < wt {
                pick = g;
                break;
            }
            t -= wt;
        }
        if pick == 0 {
            pick = w.iter().rev().find(|(g, _)| kinds & g != 0).map(|p| p.0).unwrap_or(0);
        }
        match pick {
            G_BANANA | G_PLANTAIN => {
                // a stool: the mother plant and one to three suckers round it
                let kind = if pick == G_BANANA { S_BANANA } else { S_PLANTAIN };
                let n = 1 + (u01(h, 31) * 3.5) as u32;
                for i in 0..n {
                    let ph = hash32(h ^ (i + 7).wrapping_mul(0x165667b1));
                    let (ox, oy) = if i == 0 { (0.0, 0.0) } else {
                        let a = u01(ph, 32) * std::f32::consts::TAU;
                        (a.cos() * (0.5 + 0.4 * u01(ph, 33)), a.sin() * (0.5 + 0.4 * u01(ph, 33)))
                    };
                    // banana 3.5 to 6 m (suckers 1.5 to 3), plantain 3 to 4.5
                    let ht = if i == 0 { if kind == S_BANANA { 3.5 + 2.5 * u01(ph, 34) } else { 3.0 + 1.5 * u01(ph, 34) } }
                             else { 1.5 + 1.5 * u01(ph, 34) };
                    if level >= 2 || i == 0 {
                        let s = ht / (SHRUB_H[kind as usize] * SHRUB_SCALE);
                        self.push_shrub(x + ox, y + oy, kind, s, ph, key, size, 0.0, 3);
                    }
                }
            }
            G_COCONUT => {
                // 7 to 15 m, leaning (its own species' lean)
                let (m, hm, _) = self.slot(10);
                if m < 0.0 {
                    return;
                }
                let ht = 7.0 + 8.0 * u01(h, 35);
                let s = (ht / hm).min(3.0);
                let lean = 1 + (u01(h, 36) * u01(h, 36) * 9.0) as u32;
                let third = 3 | ((lean & 15) << 3) as u8 | (((h >> 16) & 1) << 7) as u8;
                self.push(x, y, 0.0, s + m * MODEL_STEP, [(h & 255) as u8, SP_PALM | (1 << 6), third, (h >> 24) as u8], key, size);
            }
            _ => {
                // mango or orange: the largest size whose crown fits the room, then a little smaller by hash
                let base = if pick == G_MANGO { 0 } else { 5 };
                let mut best = -1i32;
                for k in 0..5 {
                    let (m, _, cr) = self.slot(base + k);
                    if m >= 0.0 && cr <= reach {
                        best = k as i32;
                    }
                }
                if best < 0 {
                    return;
                }
                let k = (best - (u01(h, 37) < 0.35) as i32).max(0) as usize;
                let (m, hm, _) = self.slot(base + k);
                let s = (0.85 + 0.3 * u01(h, 38)).min(3.0);
                let _ = hm;
                let third = (2 + (u01(h, 39) * 4.0) as u8) | ((((h >> 16) & 1) << 7) as u8);
                self.push(x, y, 0.0, s + m * MODEL_STEP, [(h & 255) as u8, SP_SMALL | (1 << 6), third, (h >> 24) as u8], key, size);
            }
        }
    }

    fn slot(&self, i: usize) -> (f32, f32, f32) {
        if 3 * i + 2 < self.trees.len() {
            (self.trees[3 * i], self.trees[3 * i + 1], self.trees[3 * i + 2])
        } else {
            (-1.0, 1.0, 1.0)
        }
    }

    /** a shrub of `kind` at (x + ox, y + oy) about `ht` m tall (times the kind's own height), of crown width class `wcls` (0 narrowest, 7 widest: src/veg/species.ts VEG_WD0) */
    #[allow(clippy::too_many_arguments)]
    fn shrub_w(&mut self, x: f32, y: f32, ox: f32, oy: f32, kind: u8, ht: f32, h: u32, key: u32, size: f32, foot: f32, wcls: u8) {
        // (the yard's shrubs kept 0.9 to 1.9 m tall, about their kind's own)
        let want = (SHRUB_H[kind as usize] * 0.75 * ht).clamp(0.5, 2.4);
        let s = want / (SHRUB_H[kind as usize] * SHRUB_SCALE);
        self.push_shrub(x + ox, y + oy, kind, s, h, key, size, foot, wcls);
    }

    #[allow(clippy::too_many_arguments)]
    fn push_shrub(&mut self, x: f32, y: f32, kind: u8, s: f32, h: u32, key: u32, size: f32, foot: f32, wcls: u8) {
        let tone = ((h >> 12) & 3) as u8;
        let w = wcls.min(7);
        self.push(x, y, foot, s, [(h & 255) as u8, SP_SHRUB | (tone << 3) | (1 << 6), w | (kind << 3), (h >> 24) as u8], key, size);
    }

    /** a pot at (x, y) and the plant in it; returns the pot's radius */
    #[allow(clippy::too_many_arguments)]
    fn pot(&mut self, x: f32, y: f32, head: f32, h: u32, kinds: u32, key: u32, size: f32) -> f32 {
        let (model, sc) = pot_pick(h);
        let variant = (hash32(h ^ 0x51ed27) & 255) as f32;
        self.props.extend_from_slice(&[x, y, 0.0, head + (u01(h, 42) - 0.5) * 0.6, model as f32, variant, sc, 0.0]);
        self.taken.extend_from_slice(&[x, y, POT_R[model as usize] * sc + 0.05]);
        // the plant: snake plant, croton, ti, an areca or sago, aloe (the agave for now), fern, caladium, dracaena
        let list: [(u8, f32, u32); 9] = [(S_SNAKE, 18.0, G_SUCC), (S_CROTON, 16.0, G_CROTON), (S_TI_RED, 8.0, G_TI), (S_TI_PINK, 4.0, G_TI),
            (S_ARECA, 9.0, G_PALMS), (S_SAGO, 6.0, G_PALMS), (S_AGAVE, 8.0, G_SUCC), (S_FERN, 8.0, 0), (S_CALADIUM, 6.0, 0)];
        let mut tot = 0.0;
        for (_, w, g) in list {
            if g == 0 || kinds & g != 0 {
                tot += w;
            }
        }
        let mut t = u01(h, 43) * tot;
        let mut kind = S_DRACAENA;
        for (k, w, g) in list {
            if g != 0 && kinds & g == 0 {
                continue;
            }
            if t < w {
                kind = k;
                break;
            }
            t -= w;
        }
        // (a pot's plant: 0.4 to 1.3 m above its soil, kept to the pot's size)
        let want = (SHRUB_H[kind as usize] * (0.35 + 0.3 * u01(h, 44))).clamp(0.35, 1.3) * sc.sqrt();
        let s = want / (SHRUB_H[kind as usize] * SHRUB_SCALE);
        let foot = POT_RIM[model as usize] * sc - SOIL_DOWN;
        self.push_shrub(x, y, kind, s, hash32(h ^ 0x9e37), key, size, foot, 2);
        POT_R[model as usize] * sc
    }

    /** a garden: ridges across the bed (its long side along `t`), the crops on them; or a flat plot */
    #[allow(clippy::too_many_arguments)]
    fn garden(&mut self, x: f32, y: f32, tx: f32, ty: f32, hl: f32, hw: f32, flat: bool, h: u32, level: u32, key: u32, size: f32) {
        // the crop: cassava 50%, cocoyam 20%, mixed cassava and plantain 30%; plantain stools at the ends sometimes
        let r = u01(h, 50);
        let main = if r < 0.5 { S_CASSAVA } else if r < 0.7 { S_COCOYAM } else { 255 };
        // ridges run along the bed's long side, RIDGE_STEP apart across it
        let n = ((2.0 * hw) / RIDGE_STEP).floor().max(1.0) as i32;
        let (nx, ny) = (-ty, tx);
        let len = 2.0 * hl - 0.4;
        let head = tx.atan2(ty);
        for i in 0..n {
            let v = (i as f32 - (n - 1) as f32 * 0.5) * RIDGE_STEP;
            let (cx, cy) = (x + nx * v, y + ny * v);
            if !flat && level >= 3 {
                let variant = (hash32(h ^ i as u32) & 255) as f32;
                self.props.extend_from_slice(&[cx, cy, 0.0, head, P_RIDGE as f32, variant, 1.0, len]);
            }
            // the crops along it, 0.8 to 1 m apart (cassava), 0.6 (cocoyam)
            let mut u = -hl + 0.5;
            let mut j = 0u32;
            while u < hl - 0.4 {
                let ph = hash32(h ^ (i as u32 * 131 + j).wrapping_mul(0x2545f491));
                let kind = if main == 255 { if u01(ph, 51) < 0.75 { S_CASSAVA } else { S_PLANTAIN } } else { main };
                if u01(ph, 52) < 0.88 {
                    let foot = if flat || level < 3 { 0.0 } else { 0.2 };
                    let jx = (u01(ph, 53) - 0.5) * 0.15;
                    let ht = match kind {
                        S_CASSAVA => 1.2 + 0.9 * u01(ph, 54),
                        S_COCOYAM => 0.6 + 0.4 * u01(ph, 54),
                        _ => 2.5 + 1.5 * u01(ph, 54),
                    };
                    let s = ht / (SHRUB_H[kind as usize] * SHRUB_SCALE);
                    self.push_shrub(cx + tx * u + nx * jx, cy + ty * u + ny * jx, kind, s, ph, key, size, foot, 2);
                }
                u += if kind == S_COCOYAM || main == S_COCOYAM { 0.65 } else { 0.9 } * (0.9 + 0.2 * u01(ph, 55));
                j += 1;
            }
        }
    }

    /** a record in the chunk's frame: (x, y) from its centre; the cell it falls in */
    #[allow(clippy::too_many_arguments)]
    fn push(&mut self, x: f32, y: f32, foot: f32, scale: f32, prm: [u8; 4], _key: u32, size: f32) {
        // (a house's yard stays with its house's chunk, up to YARD_SPILL past the chunk's edge: the plants of a yard by
        // the edge are not lost, and are drawn once; the vegetation's cells take their boxes from what stands in them,
        // accra-veg add_chunk, so one past the edge is culled right. Its cell is the nearest)
        let half = size * 0.5;
        if x.abs() >= half + YARD_SPILL || y.abs() >= half + YARD_SPILL {
            return;
        }
        let cs = size / self.cells as f32;
        let a = (((x + half) / cs).max(0.0) as usize).min(self.cells - 1);
        let b = (((y + half) / cs).max(0.0) as usize).min(self.cells - 1);
        self.inst.extend_from_slice(&[x, foot, -y, scale]);
        self.prm.extend_from_slice(&prm);
        self.cell.push((b * self.cells + a) as u8);
        // (the ground it takes: a shrub its spread, a tree or palm its trunk and some; a plant in a pot is the pot's)
        if foot <= 0.0 {
            let sp = prm[1] & 7;
            let r = if sp == SP_SHRUB {
                let kind = (prm[2] >> 3) as usize;
                (SHRUB_H[kind] * SHRUB_SCALE * scale * 0.3).clamp(0.3, 1.2)
            } else {
                0.7
            };
            self.taken.extend_from_slice(&[x, y, r]);
        }
    }

    /** the ground taken by the last deal's plants and pots: (x, y from the chunk's centre, radius m) each, the count */
    /** the last deal's plants */
    pub fn plants_len(&self) -> u32 {
        (self.inst.len() / 4) as u32
    }

    pub fn taken_len(&self) -> u32 {
        (self.taken.len() / 3) as u32
    }
    pub fn taken_ptr(&self) -> *const f32 {
        self.taken.as_ptr()
    }

    pub fn inst_ptr(&self) -> *const f32 {
        self.inst.as_ptr()
    }
    pub fn prm_ptr(&self) -> *const u8 {
        self.prm.as_ptr()
    }
    pub fn props_len(&self) -> u32 {
        (self.props.len() / PROP_REC) as u32
    }
    pub fn props_ptr(&self) -> *const f32 {
        self.props.as_ptr()
    }
    /**
     * The last deal's props, ready to draw (src/render/yardPlants.ts): sorted by model, each 20 floats [model, red,
     * green, blue (linear), then its matrix (three.js's column order, x east, y up, z south, in the world: the chunk's centre `cx`, `cy` added)],
     * standing at `feet` (each record's ground height, m: the job's drawn ground) plus its own foot. A ridge's length in
     * pieces of RIDGE_PIECE m (each its own record, a variant of four). Returns the count.
     */
    pub fn pack_props(&mut self, feet: &[f32], cx: f32, cy: f32) -> u32 {
        self.packed.clear();
        let n = self.props.len() / PROP_REC;
        // (each record's first height in `feet`: foot_points' order)
        let mut at = Vec::with_capacity(n);
        let mut o = 0usize;
        for i in 0..n {
            at.push(o);
            o += 1 + if self.props[i * PROP_REC + 4] as u8 == P_RIDGE { ridge_pieces(self.props[i * PROP_REC + 7]).1 as usize + 1 } else { 0 };
        }
        let fh = |k: usize| if k < feet.len() { feet[k] } else { 0.0 };
        for model in 0..(P_RIDGE as usize + 1) {
            for i in 0..n {
                let mut r = [0f32; PROP_REC];
                r.copy_from_slice(&self.props[i * PROP_REC..(i + 1) * PROP_REC]);
                if r[4] as usize != model {
                    continue;
                }
                let foot = r[2] + fh(at[i]);
                let v = r[5] as u32;
                let (sn, cs) = r[3].sin_cos();
                if model == P_RIDGE as usize {
                    // pieces of one profile along the ridge (its heading's direction), overlapping a little, one width
                    // a ridge, each on the ground at its two ends (sheared to the slope between them: the model's +z
                    // points backwards along the ridge, so its rise is the slope's negative); a rounded end at each
                    // end (variant 1: its dome towards the model's +z, which a turn of the heading points backwards)
                    let (len, k) = ridge_pieces(r[7]);
                    let step = len / k as f32;
                    let h = hash32(v.wrapping_mul(0x9e3779b1) ^ (r[0].to_bits() >> 3));
                    let sx = 0.92 + 0.16 * u01(h, 2);
                    let sz = step / RIDGE_PIECE * 1.04;
                    let g = |j: u32| r[2] + fh(at[i] + 1 + j as usize) - RIDGE_SINK;
                    for j in 0..k {
                        let u = -len * 0.5 + step * (j as f32 + 0.5);
                        let (x, y) = (cx + r[0] + sn * u, cy + r[1] + cs * u);
                        let (h0, h1) = (g(j), g(j + 1));
                        self.mat_rise(P_RIDGE as f32, [1.0; 3], x, (h0 + h1) * 0.5, y, r[3], sx, 1.0, sz, -(h1 - h0) / step);
                    }
                    let e = len * 0.5;
                    let (s0, s1) = ((g(1) - g(0)) / step, (g(k) - g(k - 1)) / step);
                    self.mat_rise(P_RIDGE as f32 + 0.125, [1.0; 3], cx + r[0] - sn * e, g(0), cy + r[1] - cs * e, r[3], sx, 1.0, sx, -s0);
                    self.mat_rise(P_RIDGE as f32 + 0.125, [1.0; 3], cx + r[0] + sn * e, g(k), cy + r[1] + cs * e, r[3] + std::f32::consts::PI, sx, 1.0, sx, s1);
                    continue;
                }
                let sc = r[6];
                let col = pot_colour(model as u8, v);
                self.mat(model as f32, col, cx + r[0], foot, cy + r[1], r[3], sc, sc, sc);
            }
        }
        (self.packed.len() / 20) as u32
    }
    pub fn packed_ptr(&self) -> *const f32 {
        self.packed.as_ptr()
    }

    #[allow(clippy::too_many_arguments)]
    fn mat(&mut self, model: f32, col: [f32; 3], x: f32, foot: f32, y: f32, head: f32, sx: f32, sy: f32, sz: f32) {
        self.mat_rise(model, col, x, foot, y, head, sx, sy, sz, 0.0);
    }

    /** `mat` with the model's +z rising `rise` m a metre (a shear: the model stays upright, as a ridge on a slope) */
    #[allow(clippy::too_many_arguments)]
    fn mat_rise(&mut self, model: f32, col: [f32; 3], x: f32, foot: f32, y: f32, head: f32, sx: f32, sy: f32, sz: f32, rise: f32) {
        // (three.js: x east, y up, z = -north; a heading clockwise from north turns the model's -z front to it: a turn of
        // -head about y)
        let (s, c) = (-head).sin_cos();
        self.packed.extend_from_slice(&[model, col[0], col[1], col[2],
            c * sx, 0.0, -s * sx, 0.0,
            0.0, sy, 0.0, 0.0,
            s * sz, rise * sz, c * sz, 0.0,
            x, foot, -y, 1.0]);
    }

    /**
     * The ground points the last deal's props stand on, for the job to read the drawn ground at (`foot_ptr`: x, y in
     * the world, two floats a point): each record's own point, then for a ridge the ends of its pieces. Returns the
     * count; `pack_props` takes the heights in this order.
     */
    pub fn foot_points(&mut self, cx: f32, cy: f32) -> u32 {
        self.foot.clear();
        let n = self.props.len() / PROP_REC;
        for i in 0..n {
            let r = &self.props[i * PROP_REC..(i + 1) * PROP_REC];
            let (x, y) = (cx + r[0], cy + r[1]);
            self.foot.extend_from_slice(&[x, y]);
            if r[4] as u8 == P_RIDGE {
                let (len, k) = ridge_pieces(r[7]);
                let (sn, cs) = r[3].sin_cos();
                for j in 0..=k {
                    let u = -len * 0.5 + len * j as f32 / k as f32;
                    self.foot.extend_from_slice(&[x + sn * u, y + cs * u]);
                }
            }
        }
        (self.foot.len() / 2) as u32
    }
    pub fn foot_ptr(&self) -> *const f32 {
        self.foot.as_ptr()
    }

    pub fn gardens_len(&self) -> u32 {
        (self.gardens.len() / GARDEN_REC) as u32
    }
    pub fn gardens_ptr(&self) -> *const f32 {
        self.gardens.as_ptr()
    }

    /**
     * The chunk's own plants (`cells` counts, records grouped by cell in that order) with the last deal's put in the
     * cells they stand in; the yard's records keep their foot (inst[1]) for the job to add the ground's height to (those
     * are the last `added` of each cell: their indices are read with `added_ptr`). Returns the count.
     */
    pub fn merge(&mut self, inst: &[f32], prm: &[u8], cells: &[u16]) -> u32 {
        let nc = self.cells * self.cells;
        let n0 = inst.len() / 4;
        let na = self.cell.len();
        self.m_inst.clear();
        self.m_prm.clear();
        self.m_cells.clear();
        self.m_cells.resize(nc, 0);
        self.m_inst.reserve((n0 + na) * 4);
        self.m_prm.reserve((n0 + na) * 4);
        // (the dealt ones by cell: a counting sort)
        let mut cnt = [0u32; 64];
        for &c in &self.cell {
            cnt[c as usize] += 1;
        }
        let mut at = [0u32; 65];
        for c in 0..nc {
            at[c + 1] = at[c] + cnt[c];
        }
        let mut order = vec![0u32; na];
        let mut fill = at;
        for (i, &c) in self.cell.iter().enumerate() {
            order[fill[c as usize] as usize] = i as u32;
            fill[c as usize] += 1;
        }
        let mut k = 0usize;
        self.added.clear();
        for c in 0..nc {
            let own = if c < cells.len() { cells[c] as usize } else { 0 };
            let own = own.min(n0 - k.min(n0));
            self.m_inst.extend_from_slice(&inst[4 * k..4 * (k + own)]);
            self.m_prm.extend_from_slice(&prm[4 * k..4 * (k + own)]);
            k += own;
            for j in at[c]..at[c + 1] {
                let i = order[j as usize] as usize;
                self.added.push((self.m_inst.len() / 4) as u32);
                self.m_inst.extend_from_slice(&self.inst[4 * i..4 * i + 4]);
                self.m_prm.extend_from_slice(&self.prm[4 * i..4 * i + 4]);
            }
            self.m_cells[c] = (own as u32 + cnt[c]) as u16;
        }
        (self.m_inst.len() / 4) as u32
    }
    pub fn m_inst_ptr(&self) -> *const f32 {
        self.m_inst.as_ptr()
    }
    pub fn m_prm_ptr(&self) -> *const u8 {
        self.m_prm.as_ptr()
    }
    pub fn m_cells_ptr(&self) -> *const u16 {
        self.m_cells.as_ptr()
    }
    pub fn added_len(&self) -> u32 {
        self.added.len() as u32
    }
    pub fn added_ptr(&self) -> *const u32 {
        self.added.as_ptr()
    }
}

/** whether a garden candidate is planted: about 20% of the houses with room, more in a keen household */
#[inline]
fn garden_on(h: u32, d: f32, lush: f32) -> bool {
    u01(h, 60) < (0.2 * d * (0.4 + 1.2 * lush)).min(0.9)
}

/** an ornamental kind for a house's wall beds (255: none allowed), by the groups it may have */
fn pick_bed(u: f32, kinds: u32) -> u8 {
    let list: [(u8, f32, u32); 11] = [(S_HIBISCUS, 18.0, G_HIBISCUS), (S_CROTON, 16.0, G_CROTON), (S_BOUG, 8.0, G_BOUG), (S_IXORA, 10.0, G_IXORA),
        (S_TI_RED, 7.0, G_TI), (S_TI_PINK, 4.0, G_TI), (S_DURANTA, 7.0, G_IXORA), (S_COPPER, 4.0, G_CROTON), (S_ALLAMANDA, 4.0, G_HIBISCUS),
        (S_ARECA, 6.0, G_PALMS), (S_DRACAENA, 5.0, G_TI)];
    let mut tot = 0.0;
    for (_, w, g) in list {
        if kinds & g != 0 {
            tot += w;
        }
    }
    if tot <= 0.0 {
        return 255;
    }
    let mut t = u * tot;
    for (k, w, g) in list {
        if kinds & g == 0 {
            continue;
        }
        if t < w {
            return k;
        }
        t -= w;
    }
    255
}

/** linear colour from sRGB bytes */
fn lin(c: u32) -> [f32; 3] {
    let f = |v: u32| {
        let x = v as f32 / 255.0;
        if x <= 0.04045 { x / 12.92 } else { ((x + 0.055) / 1.055).powf(2.4) }
    };
    [f((c >> 16) & 255), f((c >> 8) & 255), f(c & 255)]
}

/** a pot's paint or plastic by its variant: cement left bare (60%) or painted white, terracotta red, green or blue;
 *  plastic black, terracotta, green or white; a jerrycan yellow (the cooking oil's), blue or white; a tyre bare black
 *  (55%) or painted white, yellow, red or striped green */
fn pot_colour(model: u8, v: u32) -> [f32; 3] {
    let u = (v & 255) as f32 / 255.0;
    let c = match model {
        P_CEMENT => if u < 0.6 { [0x9d988c, 0x8f8a7f, 0xa9a396, 0x847f75][(v as usize >> 2) & 3] } else { [0xd8d4ca, 0x9a4c34, 0x4a6e45, 0x3a6694][(v as usize >> 2) & 3] },
        P_PLASTIC => [0x2a2a2a, 0xa34a2c, 0x2f5a33, 0xd8d6cf, 0x2a2a2a, 0x8c3a22][(v as usize) % 6],
        P_JERRYCAN => if u < 0.6 { 0xd9a81e } else if u < 0.85 { 0x2c5fa8 } else { 0xdcdad2 },
        _ => if u < 0.55 { 0x2a2a2a } else { [0xe6e3dc, 0xe0b81c, 0xb3261e, 0x3c8a44][(v as usize >> 2) & 3] },
    };
    lin(c)
}

#[cfg(test)]
mod tests {
    use super::*;

    /** made-up houses with every kind of spot: the gardens-only deal gives the full deal's gardens, bit for bit */
    #[test]
    fn gardens_only_matches_full_deal() {
        let houses = 400u32;
        let (mut b, mut n, mut k, mut q, mut a, mut s) = (vec![], vec![], vec![], vec![], vec![], vec![]);
        for h in 0..houses {
            b.push(h as u16);
            let spots = 3 + hash32(h) % 6;
            n.push(spots as u8);
            for i in 0..spots {
                let r = hash32(h * 31 + i);
                k.push(((r % 5) as u8) | (((r >> 8) % 32) as u8) << 3);
                q.push(((r >> 3) % 4000) as i16 - 2000);
                q.push(((r >> 13) % 4000) as i16 - 2000);
                a.push(20 + ((r >> 20) % 60) as u8);
                s.push(((r >> 26) % 40) as u8 + 10);
            }
        }
        let f = YardFile::new(&b, &n, &k, &q, &a, &s);
        let mut p = YardPlants::new();
        let mut total = 0;
        for share in [0.6f32, 1.0, 1.7] {
            for level in [1u32, 2, 3] {
                p.deal(&f, 0, houses, 77, 500.0, share, level, &[]);
                let full = p.gardens.clone();
                let ng = p.deal_gardens(&f, 0, houses, 77, 500.0, share, &[]);
                assert_eq!(full.len(), p.gardens.len(), "share {share} level {level}");
                assert!(full.iter().zip(&p.gardens).all(|(x, y)| x.to_bits() == y.to_bits()));
                assert_eq!(ng as usize * GARDEN_REC, full.len());
                assert!(p.inst.is_empty() && p.props.is_empty());
                total += ng;
            }
        }
        assert!(total > 0, "no gardens dealt: the test proves nothing");
    }
}
