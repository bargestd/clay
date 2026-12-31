//! A chunk's plants, as the generation workers make them (Kobina, 12 Dec 2026: "if there's anything you're doing that
//! can be moved to rust/wasm, do it"; "i need this rust migration for the entire eden tree"): the pipeline's
//! placements of one chunk (6 bytes a plant: src/gen/vegetation.ts decodeVeg) become the records the vegetation's own
//! worker keeps (16 bytes of position and scale, 4 of parameters), each tree dealt its kind, size and colour.
//!
//! It is src/gen/vegetation.ts buildVegChunk and src/veg/dealt.ts vegDeal / vegDealCity to the bit: the same hashes,
//! the same sums in the same order in f64, the tables the TypeScript reads handed over as they are (src/veg/dealTables.ts),
//! so a chunk's records are byte for byte what they were (tools/veg/dealcheck.ts checks every chunk of the city). The
//! ground under each plant is the terrain's own sampler's (TypeScript, the terrain's): `build` leaves each kept plant's
//! place (local x, y, f64) for the caller to look up, and the height goes into the record's second float.

use wasm_bindgen::prelude::*;

pub(crate) const VEG_Q: f64 = 4096.0;
pub(crate) const CELLS: usize = 16;
pub(crate) const MODEL_STEP: f64 = 32.0;
pub(crate) const SHRUB_SP: u32 = 5;
const SHRUB_BANANA: u32 = 30;
const BANANA_IN_1024: u32 = 10;
const REACH: f64 = 1.45;

/// lowbias32 (src/core/hash.ts hash32)
#[inline]
pub fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846ca68b);
    x ^= x >> 16;
    x
}

/// Math.imul(a, b) of two numbers already integers
#[inline]
pub(crate) fn imul(a: i32, b: i32) -> u32 {
    a.wrapping_mul(b) as u32
}

/// Math.floor(v) as an int32, as Math.imul takes it (the city's coordinates over 30 or 70 m are far inside i32)
#[inline]
pub(crate) fn floor_i(v: f64) -> i32 {
    v.floor() as i32
}

#[derive(Clone, Copy, Default)]
struct PoolRef {
    at: u32,
    n: u32,
    total: f64,
}

/// The tables, the plants' worker-side code: one a generation worker, filled once from TypeScript
#[wasm_bindgen]
pub struct Plants {
    // models: height at scale 1 (m), kind (-1 a palm or bush of its own), whether it flowers
    model_h: Vec<f64>,
    model_kind: Vec<i32>,
    model_flower: Vec<u8>,
    // kinds: the heights they fit (their sizes' range over REACH), their look rows of model ids (-1 none)
    kind_lo: Vec<f64>,
    kind_hi: Vec<f64>,
    kind_at: Vec<u32>,
    kind_looks: Vec<u32>,
    kind_len: Vec<u32>,
    rows: Vec<i32>,
    // the pools: by species * 8 + tone (-1 none), and the city's three colour pools; each entry its kind, look, running
    // weight (f32, as the TypeScript keeps it) and, for the colour pools, the tone it deals
    pool_of: Vec<i32>,
    pools: Vec<PoolRef>,
    p_kind: Vec<i32>,
    p_look: Vec<u8>,
    p_acc: Vec<f32>,
    p_tone: Vec<u8>,
    city: [i32; 3],
    shares: [f64; 3],
    flowering: f64,
    colour_kind: i32,
    flamboyant: i32,
    palms: [i32; 8],
    pub(crate) species_h: [f64; 8],
    pub(crate) ht: [f64; 4],
    pub(crate) scale: [f64; 32],
    // the shrubs' kind lists: any, the new wild ones, the new garden ones (kind, weight)
    shrub_any: Vec<(u32, f64)>,
    shrub_wild: Vec<(u32, f64)>,
    shrub_garden: Vec<(u32, f64)>,
    /// what a shrub placed by hand is dealt from (edits.rs)
    pub(crate) garden: Vec<(u32, f64)>,
    // the last deal's tone
    tone: u32,
    // the city's colours dealt (Kobina's shares, 12 Dec 2026); off: every tree as the pipeline's tone says (?vegcity=0)
    city_on: bool,
    // a chunk's records, out: position and scale, parameters, plants a cell, and each kept plant's place (x, y)
    pub(crate) inst: Vec<f32>,
    pub(crate) prm: Vec<u8>,
    pub(crate) cells: [u16; CELLS],
    lxy: Vec<f64>,
}

#[wasm_bindgen]
impl Plants {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Plants {
        Plants {
            model_h: Vec::new(), model_kind: Vec::new(), model_flower: Vec::new(),
            kind_lo: Vec::new(), kind_hi: Vec::new(), kind_at: Vec::new(), kind_looks: Vec::new(), kind_len: Vec::new(), rows: Vec::new(),
            pool_of: vec![-1; 64], pools: Vec::new(), p_kind: Vec::new(), p_look: Vec::new(), p_acc: Vec::new(), p_tone: Vec::new(),
            city: [-1; 3], shares: [0.0; 3], flowering: 0.0, colour_kind: -1, flamboyant: -1,
            palms: [-1; 8], species_h: [1.0; 8], ht: [1.0; 4], scale: [1.0; 32],
            shrub_any: Vec::new(), shrub_wild: Vec::new(), shrub_garden: Vec::new(), garden: Vec::new(),
            tone: 0, city_on: true, inst: Vec::new(), prm: Vec::new(), cells: [0; CELLS], lxy: Vec::new(),
        }
    }

    /// every model's height at scale 1, kind and whether it flowers (src/veg/eden.gen.ts VEG_TREE_MODELS)
    pub fn set_models(&mut self, height: &[f64], kind: &[i32], flower: &[u8]) {
        self.model_h = height.to_vec();
        self.model_kind = kind.to_vec();
        self.model_flower = flower.to_vec();
    }

    /// every kind's height range (its sizes' lowest and highest over 0) and its look rows: `looks` rows of `len` models
    /// from `at` in `rows`
    pub fn set_kinds(&mut self, lo: &[f64], hi: &[f64], at: &[u32], looks: &[u32], len: &[u32], rows: &[i32]) {
        self.kind_lo = lo.to_vec();
        self.kind_hi = hi.to_vec();
        self.kind_at = at.to_vec();
        self.kind_looks = looks.to_vec();
        self.kind_len = len.to_vec();
        self.rows = rows.to_vec();
    }

    /// the pools: `of` (64: species * 8 + tone, the pool it deals from or -1), each pool `n` entries from `at` and its
    /// `total`; the entries' kind, look, running weight and tone
    #[allow(clippy::too_many_arguments)]
    pub fn set_pools(&mut self, of: &[i32], at: &[u32], n: &[u32], total: &[f64], kind: &[i32], look: &[u8], acc: &[f32], tone: &[u8]) {
        self.pool_of = of.to_vec();
        self.pools = (0..at.len()).map(|i| PoolRef { at: at[i], n: n[i], total: total[i] }).collect();
        self.p_kind = kind.to_vec();
        self.p_look = look.to_vec();
        self.p_acc = acc.to_vec();
        self.p_tone = tone.to_vec();
    }

    /// the city's colours (src/veg/dealt.ts): the three colour pools (coloured, green and yellow, green and white), their
    /// shares, the green's share in flower, the colour kind and the flamboyant
    pub fn set_city(&mut self, pools: &[i32], shares: &[f64], flowering: f64, colour_kind: i32, flamboyant: i32) {
        self.city = [pools[0], pools[1], pools[2]];
        self.shares = [shares[0], shares[1], shares[2]];
        self.flowering = flowering;
        self.colour_kind = colour_kind;
        self.flamboyant = flamboyant;
    }

    /// the palms' models by species (-1 none), the species' heights, the height classes' factors, the size classes' scales
    pub fn set_misc(&mut self, palms: &[i32], species_h: &[f64], ht: &[f64], scale: &[f64]) {
        self.palms.copy_from_slice(&palms[..8]);
        self.species_h.copy_from_slice(&species_h[..8]);
        self.ht.copy_from_slice(&ht[..4]);
        self.scale.copy_from_slice(&scale[..32]);
    }

    /// the shrubs' kind lists (src/veg/shrubs.ts SHRUB_ANY, NEW_WILD, NEW_GARDEN): kinds and weights
    pub fn set_shrubs(&mut self, any_k: &[u32], any_w: &[f64], wild_k: &[u32], wild_w: &[f64], garden_k: &[u32], garden_w: &[f64]) {
        let z = |k: &[u32], w: &[f64]| k.iter().zip(w.iter()).map(|(a, b)| (*a, *b)).collect::<Vec<_>>();
        self.shrub_any = z(any_k, any_w);
        self.shrub_wild = z(wild_k, wild_w);
        self.shrub_garden = z(garden_k, garden_w);
    }

    /// src/veg/dealt.ts vegDeal: a tree's model and record scale by its species and tone (a plant placed by hand)
    #[allow(clippy::too_many_arguments)]
    pub fn deal(&self, sp: u32, tone: u32, x: f64, y: f64, h: u32, hp: f64, s: f64) -> f64 {
        self.deal_tone(sp, tone, x, y, h, hp, s)
    }

    /// src/veg/dealt.ts vegDealCity: one of the pipeline's trees, its colour the city's; its tone after in `tone()`
    #[allow(clippy::too_many_arguments)]
    pub fn deal_city(&mut self, sp: u32, tone: u32, x: f64, y: f64, h: u32, hp: f64, s: f64) -> f64 {
        self.city_deal(sp, tone, x, y, h, hp, s)
    }

    /// the city's colours dealt (the default) or every tree as its pipeline tone says, as before 12 Dec 2026 (the look
    /// checks' ?vegcity=0, to measure what the colours cost)
    pub fn set_city_on(&mut self, on: bool) {
        self.city_on = on;
    }

    /// the tone the last deal_city dealt
    pub fn tone(&self) -> u32 {
        self.tone
    }

    /// One chunk's plants (src/gen/vegetation.ts buildVegChunk): its `count` placements (x, y in 1/4096ths of the chunk,
    /// a, b, and the shrubs' stored kinds where `kinds` is not empty), its 16 cells' counts, its key, centre and side;
    /// `density` the share kept (the large always), `only` the look checks' one model (-1 none). Returns the plants
    /// kept; their records in inst / prm (the ground's height left 0), the cells' counts, and their places in lxy.
    #[allow(clippy::too_many_arguments)]
    pub fn build(&mut self, x: &[u16], y: &[u16], a: &[u8], b: &[u8], kinds: &[u8], cells: &[u16], key: u32, c0: f64, c1: f64,
                 size: f64, density: f64, only: i32) -> u32 {
        let count = x.len();
        self.inst.clear();
        self.inst.resize(count * 4, 0.0);
        self.prm.clear();
        self.prm.resize(count * 4, 0);
        self.lxy.clear();
        self.lxy.resize(count * 2, 0.0);
        self.cells = [0; CELLS];
        let step = size / VEG_Q;
        let half = size / 2.0;
        let mut n = 0usize;
        let mut cell = 0usize;
        let mut left: i32 = cells[0] as i32;
        let o_model = (only & 127) as usize;
        let o_tone: i32 = if only >= 128 { (only >> 7) - 1 } else { -1 };
        let has_kinds = !kinds.is_empty();
        for k in 0..count {
            while left == 0 && cell < CELLS - 1 {
                cell += 1;
                left = cells[cell] as i32;
            }
            left -= 1;
            let av = a[k] as u32;
            let bv = b[k] as u32;
            let qx = x[k] as i32;
            let qy = y[k] as i32;
            let h = hash32(imul(qx + 1, 73856093) ^ imul(qy + 1, 19349663) ^ imul(key as i32 + 1, 83492791));
            let s = self.scale[(av & 31) as usize];
            if density < 1.0 && ((h >> 8) as f64) / 16777216.0 >= density && s < 1.35 {
                continue;
            }
            let lx = (qx as f64 + 0.5) * step - half;
            let ly = (qy as f64 + 0.5) * step - half;
            let o = n * 4;
            let sp0 = av >> 5;
            let hb = if sp0 == 0 || sp0 == 3 { hash32(h ^ 0x68e31da4) } else { 1023 };
            let banana = (hb & 1023) < BANANA_IN_1024;
            let sp = if banana { SHRUB_SP } else { sp0 };
            let mut tone: u32 = if o_tone >= 0 && sp != SHRUB_SP { o_tone as u32 } else { bv & 7 };
            let tree = !banana && sp != SHRUB_SP;
            let hp = self.species_h[sp as usize] * s * self.ht[((bv >> 3) & 3) as usize];
            self.inst[o] = lx as f32;
            self.inst[o + 2] = (-ly) as f32;
            let v: f64 = if banana {
                0.21 + 0.08 * (((hb >> 12) & 255) as f64 / 255.0)
            } else if !tree {
                s
            } else if only >= 0 {
                (hp / self.model_h[o_model]).min(3.0) + o_model as f64 * MODEL_STEP
            } else if !self.city_on {
                self.deal_tone(sp, tone, c0 + lx, c1 + ly, h, hp, s)
            } else {
                let v = self.city_deal(sp, tone, c0 + lx, c1 + ly, h, hp, s);
                tone = self.tone;
                v
            };
            self.inst[o + 3] = v as f32;
            self.prm[o] = (h & 255) as u8;
            self.prm[o + 1] = ((sp | (tone << 3) | ((if tree { 1 } else { (bv >> 3) & 3 }) << 6)) & 255) as u8;
            let bits = if banana {
                SHRUB_BANANA
            } else if sp == SHRUB_SP {
                if has_kinds {
                    let kv = kinds[k] as u32;
                    let ph = hash32(imul(floor_i((c0 + lx) / 30.0), 73856093) ^ imul(floor_i((c1 + ly) / 30.0), 19349663) ^ kv);
                    self.shrub_kind_dealt(kv, ph as f64 / 4294967296.0)
                } else {
                    shrub_kind_of(((hash32(h ^ 0x5bd1e995) >> 8) as f64) / 16777216.0, &self.shrub_any)
                }
            } else {
                bend_of(sp, hash32(h ^ 0x27d4eb2f))
            };
            self.prm[o + 2] = (third_byte(sp, bv >> 5, bits, h) & 255) as u8;
            self.prm[o + 3] = ((h >> 24) & 255) as u8;
            self.lxy[n * 2] = lx;
            self.lxy[n * 2 + 1] = ly;
            self.cells[cell] += 1;
            n += 1;
        }
        n as u32
    }

    pub fn inst_ptr(&self) -> *const f32 {
        self.inst.as_ptr()
    }
    pub fn prm_ptr(&self) -> *const u8 {
        self.prm.as_ptr()
    }
    pub fn cells_ptr(&self) -> *const u16 {
        self.cells.as_ptr()
    }
    pub fn lxy_ptr(&self) -> *const f64 {
        self.lxy.as_ptr()
    }
}

impl Default for Plants {
    fn default() -> Self {
        Self::new()
    }
}

/// src/veg/species.ts vegBendOf
#[inline]
pub(crate) fn bend_of(sp: u32, h: u32) -> u32 {
    let u = ((h >> 9) & 1023) as f64 / 1023.0;
    match sp {
        6 => 1 + (u * u * 9.0).floor() as u32,
        7 => (u > 0.8) as u32,
        _ => 0,
    }
}

/// src/gen/vegetation.ts vegThirdByte
#[inline]
pub(crate) fn third_byte(sp: u32, width: u32, bits: u32, h: u32) -> u32 {
    (width & 7) | if sp == SHRUB_SP { (bits & 31) << 3 } else { ((bits & 15) << 3) | (((h >> 16) & 1) << 7) }
}

/// src/veg/shrubs.ts shrubKindOf
pub(crate) fn shrub_kind_of(u: f64, list: &[(u32, f64)]) -> u32 {
    let mut tot = 0.0;
    for &(_, w) in list {
        tot += w;
    }
    let mut x = u * tot;
    for &(k, w) in list {
        x -= w;
        if x < 0.0 {
            return k;
        }
    }
    list[list.len() - 1].0
}

impl Plants {
    /// src/veg/shrubs.ts shrubKindDealt
    fn shrub_kind_dealt(&self, stored: u32, u: f64) -> u32 {
        let wild = stored == 15 || stored == 8;
        let garden = stored <= 2 || stored == 4 || stored == 6 || stored == 7 || stored == 9 || stored == 14;
        if wild && u < 0.5 {
            return shrub_kind_of(u / 0.5, &self.shrub_wild);
        }
        if garden && u < 0.42 {
            return shrub_kind_of(u / 0.42, &self.shrub_garden);
        }
        stored
    }

    #[inline]
    fn fits(&self, k: i32, hp: f64) -> bool {
        if k < 0 {
            return true;
        }
        let k = k as usize;
        hp >= self.kind_lo[k] / REACH && hp <= self.kind_hi[k] * REACH
    }

    /// src/veg/dealt.ts pick: the entry at `u` of the pool's weight, among those that fit where any do
    fn pick(&self, p: PoolRef, u: f64, hp: f64) -> usize {
        let at = p.at as usize;
        let n = p.n as usize;
        let w = |i: usize| self.p_acc[at + i] as f64 - if i > 0 { self.p_acc[at + i - 1] as f64 } else { 0.0 };
        let mut total = 0.0;
        for i in 0..n {
            if self.fits(self.p_kind[at + i], hp) {
                total += w(i);
            }
        }
        let all = total <= 0.0;
        let t = u * if all { p.total } else { total };
        let mut run = 0.0;
        for i in 0..n {
            if !all && !self.fits(self.p_kind[at + i], hp) {
                continue;
            }
            run += w(i);
            if t < run {
                return i;
            }
        }
        n - 1
    }

    /// src/veg/dealt.ts sized: kind `k`'s size in look row `look` nearest `hp`, as the record's scale
    pub(crate) fn sized(&self, k: usize, look: u32, hp: f64, s: f64) -> f64 {
        let looks = self.kind_looks[k];
        let len = self.kind_len[k] as usize;
        let r = (look.min(looks - 1)) as usize;
        let at = self.kind_at[k] as usize + r * len;
        let mut best: i32 = -1;
        let mut bd = f64::INFINITY;
        for z in 0..len {
            let m = self.rows[at + z];
            if m < 0 {
                continue;
            }
            let d = (hp / self.model_h[m as usize]).ln().abs();
            if d < bd {
                bd = d;
                best = m;
            }
        }
        if best < 0 {
            return s;
        }
        (hp / self.model_h[best as usize]).clamp(0.05, 3.0) + best as f64 * MODEL_STEP
    }

    /// src/veg/dealt.ts vegDeal
    #[allow(clippy::too_many_arguments)]
    fn deal_tone(&self, sp: u32, tone: u32, x: f64, y: f64, h: u32, hp: f64, s: f64) -> f64 {
        let palm = self.palms[(sp & 7) as usize];
        if palm >= 0 {
            return s + palm as f64 * MODEL_STEP;
        }
        let pi = self.pool_of[((sp & 7) * 8 + (tone & 7)) as usize];
        if pi < 0 {
            return s;
        }
        let p = self.pools[pi as usize];
        let ph = hash32(imul(floor_i(x / 70.0), 73856093) ^ imul(floor_i(y / 70.0), 19349663) ^ imul((sp * 8 + (tone & 7) + 7) as i32, 83492791));
        let own = ((h >> 5) & 7) == 0;
        let e = self.pick(p, (if own { hash32(h ^ 0x3c6ef372) } else { ph }) as f64 / 4294967296.0, hp);
        let k = self.p_kind[p.at as usize + e];
        if k < 0 {
            let m = self.palms[if k == -1 { 6 } else { 7 }];
            return (hp / self.model_h[m as usize]).clamp(0.05, 3.0) + m as f64 * MODEL_STEP;
        }
        self.sized(k as usize, self.p_look[p.at as usize + e] as u32, hp, s)
    }

    /// src/veg/dealt.ts vegDealCity
    #[allow(clippy::too_many_arguments)]
    fn city_deal(&mut self, sp: u32, tone: u32, x: f64, y: f64, h: u32, hp: f64, s: f64) -> f64 {
        let palm = self.palms[(sp & 7) as usize];
        self.tone = tone & 7;
        if palm >= 0 {
            return s + palm as f64 * MODEL_STEP;
        }
        let px = floor_i(x / 70.0);
        let py = floor_i(y / 70.0);
        let own = ((h >> 5) & 7) == 0;
        let pc = hash32(imul(px, 73856093) ^ imul(py, 19349663) ^ imul((sp * 8 + 5) as i32, 83492791) ^ 0x2545f491);
        let uc = (if own { hash32(h ^ 0x6a09e667) } else { pc }) as f64 / 4294967296.0;
        let [sc, sy, sw] = self.shares;
        let list = if uc < sc { 0 } else if uc < sc + sy { 1 } else if uc < sc + sy + sw { 2 } else { 3 };
        if list < 3 {
            let p = self.pools[self.city[list] as usize];
            let e = self.pick(p, (if own { hash32(h ^ 0x3c6ef372) } else { hash32(pc ^ 0x510e527f) }) as f64 / 4294967296.0, hp);
            self.tone = self.p_tone[p.at as usize + e] as u32;
            return self.sized(self.colour_kind as usize, self.p_look[p.at as usize + e] as u32, hp, s);
        }
        let t = tone & 3;
        self.tone = t;
        let v = self.deal_tone(sp, t, x, y, h, hp, s);
        let m = (v / MODEL_STEP).floor() as usize;
        // (in flower tree by tree, by its own hash: dealt.ts)
        if m < self.model_flower.len() && self.model_flower[m] != 0 && (hash32(h ^ 0x5be0cd19) as f64 / 4294967296.0) < self.flowering {
            self.tone = if self.model_kind[m] == self.flamboyant { 7 } else { 6 };
        }
        v
    }
}
