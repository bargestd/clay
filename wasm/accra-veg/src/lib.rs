//! Vegetation for Accra Flight: which plants are drawn, and at which level of detail.
//!
//! The plants of the chunks near the camera live here for as long as their chunk is loaded (structure of arrays, one
//! copy in when the chunk arrives). `select` is called when the camera has moved or turned enough (a few times a
//! second, not every frame; src/render/vegetation.ts) and writes, for each model and each rung of the ladder, the
//! instance records the GPU draws as they are: 16 bytes of position and scale, 4 of parameters.
//!
//! A plant's rung is chosen by its height on screen in pixels, not by distance: leaf cards while it is tall, then two
//! solid crowns, then a two-triangle impostor.
//! Each rung has a cap. When more plants qualify than the cap, the rung's pixel threshold rises until they fit: the
//! largest on screen keep the rung and the rest step down, so the cost is the preset's and never the forest's. The
//! thresholds in force go back to the shaders, which fade each plant between rungs by the same numbers.
//!
//! Shrubs (species 5) have their own ladder in the same pass (28 Oct 2026: they had shared the trees' card rung, whose
//! cap the tallest plants on screen always took, so a shrub at a few metres was a solid crown): a near rung (the kind's
//! model, every leaf) and a far rung, each with its own threshold and cap, listed by kind (the 4 bits a shrub's record
//! keeps where a tree keeps its trunk's bend). Below the far rung a shrub is its impostor as every plant is.
//!
//! Culling, cheapest first: the chunk (distance, then the view frustum), the 125 m cell (the same two tests, against
//! the box of what stands in it), the plant (size on screen; the frustum only where its cell straddles it).
//!
//! The impostors are kept here too, so that the page's main thread never holds or walks a plant. Every loaded plant
//! is a record in a block (two textures of `far_block` plants on the page, filled a chunk at a time with the records
//! `add_chunk` leaves in `far_f` and `far_b`, 20 bytes a plant; each of its vertices reads it by its own number); a
//! chunk has one run of a block, handed out and taken back here.
//! `select` lists the runs of the chunks in view, joined where they touch, and the page draws a block's runs in one
//! call. Their vertex shader drops the plants under a couple of pixels or that a crown is standing in for.

use wasm_bindgen::prelude::*;

/// a chunk's plants dealt and packed (the generation workers): src/gen/vegetation.ts buildVegChunk to the bit
pub mod edits;
pub mod plants;
/// the plants' textures decoded, flipped, halved and their cut-outs' cover levels (a worker of their own)
pub mod tex;

/// the tree models at most (src/veg/eden.gen.ts VEG_TREE_MODELS: every kind at every size and in every look, the bushes
/// and the palms, 11 Dec 2026). A tree's model rides in its scale (`MODEL_STEP` a model, the scale under it: the chunk's
/// worker writes it, src/gen/vegetation.ts), so its record carries it to the shaders as it is
pub const N_MODEL: usize = 120;
pub const MODEL_STEP: f32 = 32.0;
/// a tree's model and its own scale, from the scale its record keeps
#[inline]
pub fn model_of(s: f32) -> (usize, f32) {
    let m = (s / MODEL_STEP).floor().max(0.0);
    ((m as usize).min(N_MODEL - 1), s - m * MODEL_STEP)
}
pub const CELLS: usize = 16;
pub const R_CARD: usize = 0;
pub const R_MID: usize = 1;
pub const R_FAR: usize = 2;
pub const R_SHADOW: usize = 3;
pub const N_RUNG: usize = 4;
/// shrub kinds (src/veg/shrubs.ts SHRUB_KINDS: thirty-two since 4 Nov 2026, every value of five bits of a record's
/// third byte from bit 3) and the species that has them
pub const N_KIND: usize = 32;
/// the shrubs' models: a kind's own, then the other shapes some kinds have (src/veg/shrubs.ts SHRUB_SHAPES, in its order: two more
/// ferns, plantains and bananas, and the two birds of paradise a heliconia of the last two colours is)
pub const N_SMODEL: usize = 40;
/// the model a shrub is drawn with, from its record's word: its kind in bits 19 to 23, its colour in 11 to 13, its seed in the top byte
#[inline]
pub fn shape(pr: u32) -> usize {
    let (kind, seed) = (((pr >> 19) & 31) as usize, (pr >> 24).wrapping_mul(89) >> 3);
    let more = match kind {
        3 => 32,
        11 => 34,
        30 => 36,
        20 if (pr >> 11) & 7 >= 6 => return 38 + (seed & 1) as usize,
        _ => return kind,
    };
    match seed % 3 {
        0 => kind,
        k => more + k as usize - 1,
    }
}
pub const SHRUB: u32 = 5;
/// the trees' lists (model * 4 + rung), then two a shrub kind (near, far). (One far list for every kind, drawn as one
/// mesh of all the far models, was tried on 28 Oct 2026: the GPU walked 2 M vertices for the draws it saved, which
/// cost about 4 us each, and the frame was 0.1 ms longer.) The trees' lists of a rung lie one after another in that
/// rung's own stretch of the output, model by model (11 Dec 2026: with 115 models a place each would be 115 caps a rung;
/// the page draws a rung's models in one call, src/render/vegetation.ts), the shrubs' each at its own place after them
pub const N_TREE_LIST: usize = N_MODEL * N_RUNG;
pub const N_LIST: usize = N_TREE_LIST + 2 * N_SMODEL;
/// buckets of the squared pixel height: four to the octave, from 1 px^2 to 2^24
const NB: usize = 96;
/// plants the first pass keeps for the second (beyond it the second pass walks the chunks again)
const CAND: usize = 24576;
/// crown height classes of a placement (pipeline vegetation.py HT)
const HT: [f32; 4] = [0.86, 1.0, 1.14, 1.3];
/// numbers of the last pass, for the page (`head_ptr`; src/veg/wire.ts VEG_H): the lists' counts from 0, then these,
/// right after them (the page writes its own at N_LIST + 6 to + 10; 11 Dec 2026, when 120 models made the counts 544)
pub const HEAD: usize = 608;
const H_THR: usize = N_LIST;
const H_SHRUB_THR: usize = N_LIST + 3;
const H_VISITED: usize = N_LIST + 5;
const H_RANGES: usize = N_LIST + 11;
const H_LOADED: usize = N_LIST + 12;
const H_BLOCKS: usize = N_LIST + 13;
/// the trees' shadow reach in force (m, horizontal; 0 none): the range asked for, or less where more trees stood in it
/// than the cap (the leaves past it shade themselves: src/render/vegetation.ts vSelf)
const H_SHADOW_R: usize = N_LIST + 14;
/// the hiding (`hide`): the view's columns and rows, how far a cell's neighbours are joined for the impostors,
/// and how many plants it hid
const H_HIDE: usize = N_LIST + 15;
const _: () = assert!(H_HIDE + 4 <= HEAD, "the head's numbers run past it");
/// the hiding's view (Quality.vegHide): its cells at most, a row always this many long (the page's texture is as wide)
pub const HIDE_W: usize = 192;
pub const HIDE_H: usize = 112;
/// a cell nothing hides
const HIDE_FAR: f32 = 1e9;
/// nothing nearer than this (m) is hidden: a step aside shows it
const HIDE_NEAR: f32 = 4.0;
/// blocks of impostors at most (a chunk that finds no room has none)
const MAX_BLOCKS: usize = 96;
const NONE: u32 = u32::MAX;
/// texels a side of a chunk's canopy tile (`canopy`: about 3.9 m each over a 500 m chunk)
pub const CAN_N: usize = 128;

/// A vertex buffer of impostors on the page: runs of it are lent to chunks. `free` is what is not lent, in order.
struct Block {
    ox: f32,
    oz: f32,
    chunks: u32,
    free: Vec<(u32, u32)>,
}

impl Block {
    fn take(&mut self, n: u32) -> Option<u32> {
        let i = self.free.iter().position(|r| r.1 >= n)?;
        let (start, len) = self.free[i];
        if len == n {
            self.free.remove(i);
        } else {
            self.free[i] = (start + n, len - n);
        }
        Some(start)
    }
    fn give(&mut self, start: u32, n: u32) {
        let i = self.free.iter().position(|r| r.0 > start).unwrap_or(self.free.len());
        self.free.insert(i, (start, n));
        if i + 1 < self.free.len() && self.free[i].0 + self.free[i].1 == self.free[i + 1].0 {
            self.free[i].1 += self.free[i + 1].1;
            self.free.remove(i + 1);
        }
        if i > 0 && self.free[i - 1].0 + self.free[i - 1].1 == self.free[i].0 {
            self.free[i - 1].1 += self.free[i].1;
            self.free.remove(i);
        }
    }
}

struct Chunk {
    key: u32,
    n: usize,
    /// the chunk's origin in the world (three.js axes); x and z below are relative to it, y is the ground height
    ox: f32,
    oz: f32,
    x: Vec<f32>,
    y: Vec<f32>,
    z: Vec<f32>,
    /// the scale as the record keeps it (a tree's model in it, `model_of`), and the plant's height in metres (what the
    /// rung is chosen by)
    s: Vec<f32>,
    /// a tree's model (a shrub's: 0, unused)
    m: Vec<u8>,
    size: Vec<f32>,
    /// the four parameter bytes of the instance record, as the worker wrote them
    prm: Vec<u32>,
    cell_start: [u32; CELLS + 1],
    /// per cell: the box of what stands in it (world), and its tallest plant
    cell_box: [[f32; 6]; CELLS],
    cell_max: [f32; CELLS],
    bbox: [f32; 6],
    max_size: f32,
    /// its impostors: the block and the first plant of its run there (NONE: it has none)
    far_block: u32,
    far_start: u32,
}

#[wasm_bindgen]
pub struct Selector {
    chunks: Vec<Chunk>,
    /// a tree model's height at scale 1
    height: [f32; N_MODEL],
    /// a shrub kind's height at scale 1
    kind_h: [f32; N_KIND],
    hist: [u32; NB],
    hist_s: [u32; NB],
    // what the first pass found, kept for the second while it fits
    cand_c: Vec<u16>,
    cand_i: Vec<u32>,
    cand_t: Vec<f32>,
    // accepted this pass, in traversal order
    tmp_list: Vec<u16>,
    tmp_chunk: Vec<u16>,
    tmp_idx: Vec<u32>,
    tmp_t: Vec<f32>,
    // the instance records: each list has its own place (`list_at`, `list_cap` records long), so the page's vertex
    // buffers can point at them once and for all
    out_f: Vec<f32>,
    out_b: Vec<u32>,
    list_at: [u32; N_LIST],
    list_cap: [u32; N_LIST],
    list_off: [u32; N_LIST + 1],
    /// where each list's records start after the last pass (a tree's list: in its rung's stretch, after the models
    /// before it)
    list_start: [u32; N_LIST],
    /// the pixel thresholds in force: cards above [0], the mid crown above [1], the far crown above [2]; a shrub's
    /// near model above thr_s[0], its far one above thr_s[1]
    thr: [f32; 3],
    thr_s: [f32; 2],
    /// the shadow reach in force (H_SHADOW_R)
    shadow_r: f32,
    order: Vec<u32>,
    visited: u32,
    loaded: u32,
    head: [f32; HEAD],
    // ---- the impostors
    /// vertices a plant (0: none are kept), plants a block, and how far from a block's origin a chunk may be (m)
    far_v: u32,
    far_plants: u32,
    far_span: f32,
    /// index bytes and indices a plant (16-bit indices, two triangles to four vertices)
    far_ipp: u32,
    blocks: Vec<Block>,
    /// the records of the chunk last added (one a plant), for the page to put in its block
    far_f: Vec<f32>,
    far_b: Vec<u32>,
    /// of the chunk last added: block, first plant, plants; and the block the last add or remove left empty
    far_last: [u32; 3],
    far_emptied: u32,
    /// the runs in view after the last pass: block, first index byte, indices
    ranges: Vec<f32>,
    range_keys: Vec<u64>,
    /// the last canopy tile made (`canopy`)
    can: Vec<u8>,
    // ---- the hiding (`hide`)
    /// per candidate: 1 when it is hidden
    hid: Vec<u8>,
    /// per cell of the view: the depth past which everything is hidden there (empty: no view)
    hide_d: Vec<f32>,
    /// the impostors' cells, rows HIDE_W long: the depth past which a plant's middle is hidden there (`hide_ptr`)
    hide_out: Vec<f32>,
    hide_tmp: Vec<f32>,
    /// the view's size and the join of the last pass (0: none), and the plants it hid
    hide_wh: [u32; 3],
    hidden: u32,
}

#[inline]
fn bucket(t: f32) -> usize {
    if t < 1.0 {
        return 0;
    }
    let bits = t.to_bits();
    let b = (((bits >> 23) as i32 - 127) << 2) | ((bits >> 21) & 3) as i32;
    if b >= NB as i32 { NB - 1 } else { b as usize }
}

/// lower edge of a bucket (px^2)
#[inline]
fn bucket_floor(b: usize) -> f32 {
    f32::from_bits((((b >> 2) as u32 + 127) << 23) | (((b & 3) as u32) << 21))
}

/// squared distance from a point to a box
#[inline]
fn box_d2(b: &[f32; 6], x: f32, y: f32, z: f32) -> f32 {
    let dx = (b[0] - x).max(0.0).max(x - b[3]);
    let dy = (b[1] - y).max(0.0).max(y - b[4]);
    let dz = (b[2] - z).max(0.0).max(z - b[5]);
    dx * dx + dy * dy + dz * dz
}

/// a box against six inward planes: 0 outside, 1 straddling, 2 inside
#[inline]
fn box_planes(b: &[f32; 6], pl: &[f32]) -> u8 {
    let mut inside = true;
    for k in 0..6 {
        let (nx, ny, nz, d) = (pl[k * 4], pl[k * 4 + 1], pl[k * 4 + 2], pl[k * 4 + 3]);
        // the corner farthest along the normal, and the one nearest
        let px = if nx >= 0.0 { b[3] } else { b[0] };
        let py = if ny >= 0.0 { b[4] } else { b[1] };
        let pz = if nz >= 0.0 { b[5] } else { b[2] };
        if nx * px + ny * py + nz * pz + d < 0.0 {
            return 0;
        }
        let qx = if nx >= 0.0 { b[0] } else { b[3] };
        let qy = if ny >= 0.0 { b[1] } else { b[4] };
        let qz = if nz >= 0.0 { b[2] } else { b[5] };
        if nx * qx + ny * qy + nz * qz + d < 0.0 {
            inside = false;
        }
    }
    if inside { 2 } else { 1 }
}

#[wasm_bindgen]
impl Selector {
    /// `caps`: the records the trees of each rung may take in all (cards, mid crown, far crown, shadow), then each
    /// shrub kind's on its near and far rungs, fade bands included. A rung's stretch comes first (its models' lists in
    /// it one after another: `list_at` and `list_cap` of a tree's list are its rung's), then each shrub list's own place
    #[wasm_bindgen(constructor)]
    pub fn new(caps: &[u32]) -> Selector {
        let mut list_at = [0u32; N_LIST];
        let mut list_cap = [0u32; N_LIST];
        let mut total = 0usize;
        let cap = |c: usize| if c < caps.len() { caps[c] } else { 0 };
        for r in 0..N_RUNG {
            for a in 0..N_MODEL {
                list_at[a * N_RUNG + r] = total as u32;
                list_cap[a * N_RUNG + r] = cap(r);
            }
            total += cap(r) as usize;
        }
        for l in N_TREE_LIST..N_LIST {
            list_at[l] = total as u32;
            list_cap[l] = cap(N_RUNG + (l - N_TREE_LIST) % 2);
            total += list_cap[l] as usize;
        }
        Selector {
            chunks: Vec::with_capacity(256),
            height: [10.0; N_MODEL],
            kind_h: [1.5; N_KIND],
            hist: [0; NB],
            hist_s: [0; NB],
            cand_c: Vec::with_capacity(CAND),
            cand_i: Vec::with_capacity(CAND),
            cand_t: Vec::with_capacity(CAND),
            tmp_list: Vec::with_capacity(total),
            tmp_chunk: Vec::with_capacity(total),
            tmp_idx: Vec::with_capacity(total),
            tmp_t: Vec::with_capacity(total),
            out_f: vec![0.0; total * 4],
            out_b: vec![0; total],
            list_at,
            list_cap,
            list_off: [0; N_LIST + 1],
            list_start: list_at,
            thr: [0.0; 3],
            thr_s: [0.0; 2],
            shadow_r: 0.0,
            order: Vec::with_capacity(4096),
            visited: 0,
            loaded: 0,
            head: [0.0; HEAD],
            far_v: 0,
            far_plants: 0,
            far_span: 4000.0,
            far_ipp: 0,
            blocks: Vec::new(),
            far_f: Vec::new(),
            far_b: Vec::new(),
            far_last: [NONE, 0, 0],
            far_emptied: NONE,
            ranges: Vec::with_capacity(768),
            range_keys: Vec::with_capacity(256),
            can: Vec::new(),
            hid: Vec::with_capacity(CAND),
            hide_d: Vec::with_capacity(HIDE_W * HIDE_H),
            hide_out: vec![HIDE_FAR; HIDE_W * HIDE_H],
            hide_tmp: vec![HIDE_FAR; HIDE_W * HIDE_H],
            hide_wh: [0; 3],
            hidden: 0,
        }
    }

    /// Keep the impostors: `verts` vertices a plant (4, or 8 with a trunk strip), `plants` to a block, a chunk within
    /// `span` metres of its block's origin.
    pub fn set_far(&mut self, verts: u32, plants: u32, span: f32) {
        self.far_v = verts;
        self.far_plants = plants;
        self.far_span = span;
        self.far_ipp = verts / 4 * 6;
    }

    /// per tree model (src/veg/eden.gen.ts VEG_TREE_MODELS): its height at scale 1 (m)
    pub fn set_models(&mut self, height: &[f32]) {
        for i in 0..N_MODEL.min(height.len()) {
            self.height[i] = height[i];
        }
    }

    /// per shrub kind: its height at scale 1 (m)
    pub fn set_shrubs(&mut self, height: &[f32]) {
        for i in 0..N_KIND.min(height.len()) {
            self.kind_h[i] = height[i];
        }
    }

    /// A chunk's plants: `inst` is x, y, z, scale a plant (x and z from the chunk origin, y the ground height), `prm`
    /// its four parameter bytes, `cells` the 16 cell counts in order.
    pub fn add_chunk(&mut self, key: u32, ox: f32, oz: f32, inst: &[f32], prm: &[u8], cells: &[u16]) {
        self.remove_chunk(key);
        let emptied = self.far_emptied;
        let n = (inst.len() / 4).min(prm.len() / 4);
        let mut c = Chunk {
            key, n, ox, oz,
            x: Vec::with_capacity(n), y: Vec::with_capacity(n), z: Vec::with_capacity(n), s: Vec::with_capacity(n),
            m: Vec::with_capacity(n), size: Vec::with_capacity(n), prm: Vec::with_capacity(n),
            cell_start: [0; CELLS + 1], cell_box: [[0.0; 6]; CELLS], cell_max: [0.0; CELLS],
            bbox: [f32::MAX, f32::MAX, f32::MAX, f32::MIN, f32::MIN, f32::MIN], max_size: 0.0,
            far_block: NONE, far_start: 0,
        };
        // each cell's plants tallest first: a far cell is then read only as far down as a plant can still matter
        let shrub = |i: usize| (prm[i * 4 + 1] & 7) as u32 == SHRUB;
        let size_of = |i: usize| -> f32 {
            let p1 = prm[i * 4 + 1];
            let (h, s) = if shrub(i) { (self.kind_h[(((prm[i * 4 + 2] >> 3) & 31) as usize).min(N_KIND - 1)], inst[i * 4 + 3]) } else {
                let (m, s) = model_of(inst[i * 4 + 3]);
                (self.height[m], s)
            };
            s * h * HT[(p1 >> 6) as usize]
        };
        let mut order: Vec<u32> = Vec::with_capacity(n);
        let mut at = 0usize;
        for k in 0..CELLS {
            c.cell_start[k] = at as u32;
            let cnt = if k < cells.len() { cells[k] as usize } else { 0 };
            let end = (at + cnt).min(n);
            order.clear();
            order.extend(at as u32..end as u32);
            order.sort_unstable_by(|&a, &b| size_of(b as usize).total_cmp(&size_of(a as usize)));
            let mut b = [f32::MAX, f32::MAX, f32::MAX, f32::MIN, f32::MIN, f32::MIN];
            let mut mx = 0.0f32;
            for &i in &order {
                let i = i as usize;
                let p = &prm[i * 4..i * 4 + 4];
                let (lx, y, lz, h) = (inst[i * 4], inst[i * 4 + 1], inst[i * 4 + 2], size_of(i));
                c.x.push(lx);
                c.y.push(y);
                c.z.push(lz);
                c.s.push(inst[i * 4 + 3]);
                c.m.push(if shrub(i) { 0 } else { model_of(inst[i * 4 + 3]).0 as u8 });
                c.size.push(h);
                c.prm.push(u32::from_le_bytes([p[0], p[1], p[2], p[3]]));
                let (x, z) = (ox + lx, oz + lz);
                // a crown is about as wide as the plant is tall
                b[0] = b[0].min(x - h * 0.6); b[3] = b[3].max(x + h * 0.6);
                b[1] = b[1].min(y); b[4] = b[4].max(y + h);
                b[2] = b[2].min(z - h * 0.6); b[5] = b[5].max(z + h * 0.6);
                mx = mx.max(h);
            }
            c.cell_box[k] = b;
            c.cell_max[k] = mx;
            if end > at {
                for a in 0..3 {
                    c.bbox[a] = c.bbox[a].min(b[a]);
                    c.bbox[a + 3] = c.bbox[a + 3].max(b[a + 3]);
                }
                c.max_size = c.max_size.max(mx);
            }
            at = end;
        }
        c.cell_start[CELLS] = at as u32;
        self.loaded += n as u32;
        // ---- its impostors: a run of a block, and the records that go there (one a plant, 20 bytes: the page puts
        // them in the block's two textures, and each vertex reads its plant's by its number (12 Dec 2026; until then
        // every vertex carried a copy, four or eight times the memory)
        self.far_last = [NONE, 0, 0];
        self.far_f.clear();
        self.far_b.clear();
        if self.far_v > 0 && n > 0 && n as u32 <= self.far_plants {
            if let Some((bi, start)) = self.far_alloc(n as u32, ox, oz) {
                c.far_block = bi as u32;
                c.far_start = start;
                self.far_last = [bi as u32, start, n as u32];
                let b = &self.blocks[bi];
                // (the two origins are whole metres: their difference is exact, and the sum is under a millimetre out)
                let (dx, dz) = (ox - b.ox, oz - b.oz);
                for i in 0..n {
                    self.far_f.extend_from_slice(&[dx + c.x[i], c.y[i], dz + c.z[i], c.s[i]]);
                }
                self.far_b.extend_from_slice(&c.prm[..n]);
            }
        }
        // (a block the replaced chunk left empty and this one did not take)
        self.far_emptied = if emptied != NONE && self.blocks[emptied as usize].chunks == 0 { emptied } else { NONE };
        self.chunks.push(c);
    }

    /// a run of `n` plants for a chunk at (`ox`, `oz`): in a block near enough with room, else in an empty or a new one
    fn far_alloc(&mut self, n: u32, ox: f32, oz: f32) -> Option<(usize, u32)> {
        let span = self.far_span;
        for (bi, b) in self.blocks.iter_mut().enumerate() {
            if b.chunks == 0 || (b.ox - ox).abs() > span || (b.oz - oz).abs() > span {
                continue;
            }
            if let Some(start) = b.take(n) {
                b.chunks += 1;
                return Some((bi, start));
            }
        }
        let bi = match self.blocks.iter().position(|b| b.chunks == 0) {
            Some(i) => i,
            None => {
                if self.blocks.len() >= MAX_BLOCKS {
                    return None;
                }
                self.blocks.push(Block { ox: 0.0, oz: 0.0, chunks: 0, free: Vec::with_capacity(32) });
                self.blocks.len() - 1
            }
        };
        let plants = self.far_plants;
        let b = &mut self.blocks[bi];
        b.ox = ox;
        b.oz = oz;
        b.free.clear();
        b.free.push((0, plants));
        let start = b.take(n)?;
        b.chunks = 1;
        Some((bi, start))
    }

    pub fn remove_chunk(&mut self, key: u32) {
        self.far_emptied = NONE;
        if let Some(i) = self.chunks.iter().position(|c| c.key == key) {
            let c = &self.chunks[i];
            self.loaded -= c.n as u32;
            if c.far_block != NONE {
                let b = &mut self.blocks[c.far_block as usize];
                b.give(c.far_start, c.n as u32);
                b.chunks -= 1;
                if b.chunks == 0 {
                    self.far_emptied = c.far_block;
                }
            }
            self.chunks.swap_remove(i);
        }
    }

    /// The instance lists for a camera. `p`:
    ///   0..3  camera position (world, three.js axes)
    ///   3     pixels a metre of plant covers at a metre's distance (viewport height / (2 tan(fov / 2)))
    ///   4..7  pixel heights where cards, the mid crown and the far crown end (0 for cards: none on this preset)
    ///   7     fade band (share of a threshold on each side of it)
    ///   8     extra share kept on each side for the camera's travel until the next call
    ///   9..12 caps: plants as cards, as mid crowns, as far crowns
    ///   12    shadow range (m, horizontal; 0 = none)   13 its cap
    ///   14,15 the origin the records are written from (x, z)
    ///   16..40 six planes of the (widened) view frustum, normals inward: nx, ny, nz, d
    ///   40    the radius impostors are drawn within (m, horizontal)   41 the height on screen under which they are not (px)
    ///   42,43 the shrubs' near and far models above these heights on screen (px)   44,45 their caps
    ///   46..55 the hiding (`hide`, Quality.vegHide): the view's turn (world to view, rows), 55, 56 the wide frustum's
    ///   scales, 57 its rows (0: off), 58 how far the camera may go before the next call (m); 60 is the worker's
    /// The records are in `out_f` and `out_b` at each list's place; the counts and the rest are in `head`. Returns the
    /// number of records written.
    pub fn select(&mut self, p: &[f32]) -> u32 {
        if p.len() < 46 {
            return 0;
        }
        let (cx, cy, cz, f) = (p[0], p[1], p[2], p[3]);
        let (p0, p1, p2) = (p[4], p[5], p[6]);
        let band = p[7];
        let keep = band + p[8];
        let caps = [p[9] as u32, p[10] as u32, p[11] as u32];
        let (shadow_r, shadow_cap) = (p[12], p[13] as usize);
        let (orx, orz) = (p[14], p[15]);
        let planes = &p[16..40];
        let (far_r, far_px) = (p[40], p[41]);
        // shrubs: the near model above this many pixels, the far one above that, each rung's cap (0: no shrub lists)
        let (s0, s1) = (p[42], p[43]);
        let caps_s = [p[44] as u32, p[45] as u32];
        let total = self.out_b.len();
        self.far_ranges(cx, cy, cz, f * f, far_r, far_px, planes);
        // (no crowns on this preset: every plant is its impostor, and no list is made)
        if p2 <= 0.0 || total == 0 {
            self.hide_wh = [0; 3];
            self.hidden = 0;
            self.list_off = [0; N_LIST + 1];
            self.thr = [f32::MAX; 3];
            self.thr_s = [f32::MAX; 2];
            self.visited = 0;
            self.write_head(&[0; N_LIST]);
            return 0;
        }
        let f2 = f * f;
        // nothing under this is on any list (the far crown's lower fade edge, or the shrubs' far rung's)
        let shrubs = s1 > 0.0 && caps_s[1] > 0;
        let low = if shrubs { p2.min(s1) } else { p2 } * (1.0 - keep);
        let low2 = low * low;

        // ---- pass 1: how many plants at each size on screen (trees and shrubs apart: their ladders are their own)
        self.hist = [0; NB];
        self.hist_s = [0; NB];
        let mut visited = 0u32;
        self.cand_c.clear();
        self.cand_i.clear();
        self.cand_t.clear();
        let mut overflow = false;
        {
            let (hist, hist_s, chunks) = (&mut self.hist, &mut self.hist_s, &self.chunks);
            let (kc, ki, kt) = (&mut self.cand_c, &mut self.cand_i, &mut self.cand_t);
            walk(&self.chunks, cx, cy, cz, f2, low2, planes, &mut visited, |c, i, t| {
                if (chunks[c].prm[i] >> 8) & 7 == SHRUB { hist_s[bucket(t)] += 1; } else { hist[bucket(t)] += 1; }
                if kc.len() < CAND {
                    kc.push(c as u16);
                    ki.push(i as u32);
                    kt.push(t);
                } else {
                    overflow = true;
                }
            });
        }
        self.visited = visited;

        // ---- thresholds: each rung takes the largest plants up to its cap
        let base = [p0, p1, p2];
        let mut thr = [f32::MAX, p1, p2];
        let mut b = NB as i32 - 1;
        for r in 0..3 {
            if base[r] <= 0.0 {
                continue;                         // (cards off: everything starts at the mid crown)
            }
            let floor_b = bucket(base[r] * base[r]) as i32;
            let mut cum = 0u32;
            let mut capped = false;
            while b >= floor_b {
                let h = self.hist[b as usize];
                if cum + h > caps[r] {
                    capped = true;
                    break;
                }
                cum += h;
                b -= 1;
            }
            // capped: the rung ends at the lower edge of the last bucket that fitted
            thr[r] = if capped { bucket_floor((b + 1) as usize).sqrt().max(base[r]) } else { base[r] };
            if !capped {
                b = floor_b - 1;
            }
        }
        if p0 <= 0.0 {
            thr[0] = f32::MAX;
        }
        self.thr = thr;
        // the shrubs' two rungs the same way, over their own counts
        let base_s = [s0, s1];
        let mut thr_s = [f32::MAX; 2];
        if shrubs {
            let mut b = NB as i32 - 1;
            for r in 0..2 {
                if base_s[r] <= 0.0 || caps_s[r] == 0 {
                    continue;
                }
                let floor_b = bucket(base_s[r] * base_s[r]) as i32;
                let (mut cum, mut capped) = (0u32, false);
                while b >= floor_b {
                    let h = self.hist_s[b as usize];
                    if cum + h > caps_s[r] {
                        capped = true;
                        break;
                    }
                    cum += h;
                    b -= 1;
                }
                thr_s[r] = if capped { bucket_floor((b + 1) as usize).sqrt().max(base_s[r]) } else { base_s[r] };
                if !capped {
                    b = floor_b - 1;
                }
            }
        }
        self.thr_s = thr_s;

        // ---- the hiding: plants behind what stands in front of them are on no list (Quality.vegHide)
        self.hidden = 0;
        self.hid.clear();
        self.hide_wh = [0; 3];
        if p.len() >= 60 && p[57] >= 8.0 && !overflow {
            self.hide(p, cx, cy, cz, f, band);
        }

        // ---- pass 2: the plants of each list
        self.tmp_list.clear();
        self.tmp_chunk.clear();
        self.tmp_idx.clear();
        self.tmp_t.clear();
        let lo = |v: f32| { let e = v * (1.0 - keep); e * e };
        let hi = |v: f32| { if v == f32::MAX { f32::MAX } else { let e = v * (1.0 + keep); e * e } };
        let (c_lo, m_lo, m_hi, f_lo, f_hi) = (lo(thr[0]), lo(thr[1]), hi(thr[0]), lo(thr[2]), hi(thr[1]));
        let cards = p0 > 0.0;
        let (sn_lo, sf_lo, sf_hi) = (lo(thr_s[0]), lo(thr_s[1]), hi(thr_s[0]));
        let near_s = shrubs && s0 > 0.0 && caps_s[0] > 0;
        // room left for the shadow list
        let room = total.saturating_sub(shadow_cap);
        {
            let (tl, tc, ti, tt) = (&mut self.tmp_list, &mut self.tmp_chunk, &mut self.tmp_idx, &mut self.tmp_t);
            let chunks = &self.chunks;
            let mut sort = |c: usize, i: usize, t: f32| {
                let pr = chunks[c].prm[i];
                let sp = (pr >> 8) & 7;
                let a = if sp == SHRUB { N_TREE_LIST + shape(pr) * 2 } else { chunks[c].m[i] as usize * N_RUNG };
                let mut put = |r: usize| {
                    if tl.len() < room {
                        tl.push((a + r) as u16);
                        tc.push(c as u16);
                        ti.push(i as u32);
                        tt.push(t);
                    }
                };
                if sp == SHRUB {
                    // (a shrub: its kind's near list, its far list, or neither, under the far rung: its impostor)
                    if !shrubs {
                        return;
                    }
                    let mut put_s = |l: usize| {
                        if tl.len() < room {
                            tl.push(l as u16);
                            tc.push(c as u16);
                            ti.push(i as u32);
                            tt.push(t);
                        }
                    };
                    if near_s && t >= sn_lo {
                        put_s(a);
                    }
                    if t < sf_hi && t >= sf_lo {
                        put_s(a + 1);
                    }
                    return;
                }
                if cards && t >= c_lo {
                    put(R_CARD);
                }
                if t < m_hi && t >= m_lo {
                    put(R_MID);
                }
                if t < f_hi && t >= f_lo {
                    put(R_FAR);
                }
            };
            if overflow {
                let mut again = 0u32;
                walk(chunks, cx, cy, cz, f2, low2, planes, &mut again, sort);
            } else {
                // (the hiding: a plant behind what stands in front of it is on no list)
                let hid = &self.hid;
                for k in 0..self.cand_c.len() {
                    if k < hid.len() && hid[k] != 0 {
                        continue;
                    }
                    sort(self.cand_c[k] as usize, self.cand_i[k] as usize, self.cand_t[k]);
                }
            }
        }
        // ---- shadow casters: every plant of some size within the range, whichever way the camera looks. Over the cap,
        // the range shrinks until they fit (in sixteenths of its area), so it is always the nearest that cast
        self.shadow_r = 0.0;
        if shadow_r > 0.0 && shadow_cap > 0 {
            let r2 = shadow_r * shadow_r;
            let mut rings = [0u32; 16];
            let mut cut = 16usize;
            for pass in 0..2 {
                let limit = (self.tmp_list.len() + shadow_cap).min(total);
                for (ci, c) in self.chunks.iter().enumerate() {
                    if box_d2(&[c.bbox[0], -1e9, c.bbox[2], c.bbox[3], 1e9, c.bbox[5]], cx, 0.0, cz) > r2 {
                        continue;
                    }
                    for k in 0..CELLS {
                        let (i0, i1) = (c.cell_start[k] as usize, c.cell_start[k + 1] as usize);
                        if i0 == i1 {
                            continue;
                        }
                        let bx = &c.cell_box[k];
                        if box_d2(&[bx[0], -1e9, bx[2], bx[3], 1e9, bx[5]], cx, 0.0, cz) > r2 {
                            continue;
                        }
                        let (xs, zs, sz) = (&c.x[i0..i1], &c.z[i0..i1], &c.size[i0..i1]);
                        for j in 0..xs.len() {
                            if sz[j] <= 2.5 {
                                break;                      // (tallest first)
                            }
                            if (c.prm[i0 + j] >> 8) & 7 == SHRUB {
                                continue;                   // (shrubs cast none)
                            }
                            let (dx, dz) = (c.ox + xs[j] - cx, c.oz + zs[j] - cz);
                            let d2 = dx * dx + dz * dz;
                            if d2 >= r2 {
                                continue;
                            }
                            let ring = ((d2 / r2 * 16.0) as usize).min(15);
                            if pass == 0 {
                                rings[ring] += 1;
                            } else if ring < cut && self.tmp_list.len() < limit {
                                let i = i0 + j;
                                let a = c.m[i] as usize * N_RUNG;
                                self.tmp_list.push((a + R_SHADOW) as u16);
                                self.tmp_chunk.push(ci as u16);
                                self.tmp_idx.push(i as u32);
                                self.tmp_t.push(0.0);
                            }
                        }
                    }
                }
                if pass == 0 {
                    let mut cum = 0u32;
                    for (k, &n) in rings.iter().enumerate() {
                        if cum + n > shadow_cap as u32 {
                            cut = k.max(1);
                            break;
                        }
                        cum += n;
                    }
                    // (the rings are sixteenths of the area: the reach is the outer edge of the last one kept)
                    self.shadow_r = shadow_r * (cut as f32 / 16.0).sqrt();
                }
            }
        }

        // ---- counting sort by list, the card lists nearest (largest) first
        let n = self.tmp_list.len();
        let mut count = [0u32; N_LIST + 1];
        for &l in &self.tmp_list {
            count[l as usize + 1] += 1;
        }
        for l in 0..N_LIST {
            count[l + 1] += count[l];
        }
        self.list_off = count;
        self.order.clear();
        self.order.resize(n, 0);
        let mut cur = count;
        for k in 0..n {
            let l = self.tmp_list[k] as usize;
            self.order[cur[l] as usize] = k as u32;
            cur[l] += 1;
        }
        // (the crown lists stay as found: sorting them too, and drawing the rungs nearest first, measured as nothing on
        // the M3 Pro, 0.0 +- 0.2 ms at eye level in the forest, 12 Oct 2026)
        for a in 0..N_MODEL + N_SMODEL {
            let l = if a < N_MODEL { a * N_RUNG + R_CARD } else { N_TREE_LIST + (a - N_MODEL) * 2 };
            let (s0, s1) = (self.list_off[l] as usize, self.list_off[l + 1] as usize);
            let tt = &self.tmp_t;
            self.order[s0..s1].sort_unstable_by(|&i, &j| tt[j as usize].total_cmp(&tt[i as usize]));
        }
        // each list at its place, cut at its cap (the card lists lose their farthest): a tree's after the lists of the
        // models before it in its rung's stretch, which they share (cut where the stretch is full: its cap is the rung's
        // with the fade band's room, so it seldom is)
        let mut counts = [0u32; N_LIST];
        let mut written = 0u32;
        let mut used = [0u32; N_RUNG];
        for l in 0..N_LIST {
            let s0 = self.list_off[l] as usize;
            let mut m = (self.list_off[l + 1] - self.list_off[l]).min(self.list_cap[l]) as usize;
            let mut at = self.list_at[l] as usize;
            if l < N_TREE_LIST {
                let r = l % N_RUNG;
                m = m.min((self.list_cap[l] - used[r]) as usize);
                at += used[r] as usize;
                used[r] += m as u32;
            }
            self.list_start[l] = at as u32;
            // (a shrub's: 0 near, 1 far; the page reads them against the shrubs' own thresholds)
            let rung = if l < N_TREE_LIST { (l % N_RUNG) as f32 * 4.0 } else { ((l - N_TREE_LIST) % 2) as f32 * 4.0 };
            for j in 0..m {
                let k = self.order[s0 + j] as usize;
                let c = &self.chunks[self.tmp_chunk[k] as usize];
                let i = self.tmp_idx[k] as usize;
                let o = at + j;
                let w = &mut self.out_f[o * 4..o * 4 + 4];
                // (the origins' difference first: both are whole metres, so nothing is lost to their size)
                w[0] = (c.ox - orx) + c.x[i];
                w[1] = c.y[i];
                w[2] = (c.oz - orz) + c.z[i];
                // (the rung rides on the scale, which is under 4: the shader takes it off again, and one material draws
                // a model's part on every rung)
                w[3] = c.s[i] + rung;
                self.out_b[o] = c.prm[i];
            }
            counts[l] = m as u32;
            written += m as u32;
        }
        self.write_head(&counts);
        written
    }

    fn write_head(&mut self, counts: &[u32; N_LIST]) {
        for l in 0..N_LIST {
            self.head[l] = counts[l] as f32;
        }
        self.head[H_THR..H_THR + 3].copy_from_slice(&self.thr);
        self.head[H_SHRUB_THR..H_SHRUB_THR + 2].copy_from_slice(&self.thr_s);
        self.head[H_VISITED] = self.visited as f32;
        self.head[H_RANGES] = (self.ranges.len() / 3) as f32;
        self.head[H_LOADED] = self.loaded as f32;
        self.head[H_BLOCKS] = self.blocks.iter().filter(|b| b.chunks > 0).count() as f32;
        self.head[H_SHADOW_R] = self.shadow_r;
        for k in 0..3 {
            self.head[H_HIDE + k] = self.hide_wh[k] as f32;
        }
        self.head[H_HIDE + 3] = self.hidden as f32;
    }

    /// The plants of this pass hidden behind what stands in front of them (Quality.vegHide), marked in `hid`, and for
    /// the impostors (which the GPU draws from blocks, not lists) the depth past which a plant is hidden in each cell.
    ///
    /// The view (`hide_d`) is a grid of cells over the selector's wide frustum (`p[57]` rows, as many columns as its
    /// shape gives), each holding the depth past which everything is hidden there. Nothing fills it yet, so this finds
    /// nothing and returns at once: the crowns' own dense cores filled it until 12 Dec 2026 and hid nothing at ten
    /// poses, the crowns standing on open trunks (kept on the branch trees-stand-hiding; docs/worklog/trees-session.md);
    /// the buildings and the hills are to (Kobina's item 1). A plant is hidden when every cell its outline covers (an
    /// upright pill as tall as the plant and as wide as pass 1 takes it to be) is hidden nearer than its near side.
    ///
    /// The lists are drawn until the next pass, which comes when the camera has moved a little (the page asks again
    /// after a share of a metre near the ground): every outline is grown by `p[58]` metres, as far as the camera may go
    /// before then, so nothing hidden can come into sight in between.
    fn hide(&mut self, p: &[f32], cx: f32, cy: f32, cz: f32, f: f32, band: f32) {
        let rm = [p[46], p[47], p[48], p[49], p[50], p[51], p[52], p[53], p[54]];
        let (p00, p11) = (p[55].max(1e-3), p[56].max(1e-3));
        let hh = (p[57] as usize).min(HIDE_H);
        let ww = ((hh as f32 * p11 / p00).round() as usize).clamp(8, HIDE_W);
        // (no view of what is in front: nothing is hidden)
        if self.hide_d.len() != ww * hh {
            return;
        }
        let erode = p[58].max(0.0);
        let (wf, hf) = (ww as f32, hh as f32);
        // (half a cell, on the view's -1 .. 1)
        let hy = 1.0 / hf;
        // (how much of a level reach shows across the view and up it: up it only as far as the view looks up or down)
        let (ru, rv) = ((rm[0] * rm[0] + rm[2] * rm[2]).sqrt(), (rm[3] * rm[3] + rm[5] * rm[5]).sqrt());
        let n = self.cand_c.len();
        let Selector { chunks, cand_c, cand_i, hid, hide_d, .. } = self;
        hid.clear();
        hid.resize(n, 0);
        // (a point relative to the camera in the view: across / depth, up / depth, depth)
        let view = |x: f32, y: f32, z: f32| -> (f32, f32, f32) {
            let vz = -(rm[6] * x + rm[7] * y + rm[8] * z);
            let iz = 1.0 / vz.max(1e-3);
            ((rm[0] * x + rm[1] * y + rm[2] * z) * iz, (rm[3] * x + rm[4] * y + rm[5] * z) * iz, vz)
        };
        let mut hidden = 0u32;
        for k in 0..n {
            let c = &chunks[cand_c[k] as usize];
            let i = cand_i[k] as usize;
            let (x, gy, z) = (c.ox + c.x[i] - cx, c.y[i] - cy, c.oz + c.z[i] - cz);
            // its height, and how far it reaches from its trunk (a crown is about as wide as the plant is tall)
            let (h, across) = (c.size[i], c.size[i] * 0.6);
            // are all the cells its outline covers hidden nearer than its near side? (the outline grown as the view's
            // edge stretches it)
            let (u0, v0, z0) = view(x, gy, z);
            let (u1, v1, z1) = view(x, gy + h, z);
            let zn = z0.min(z1) - across - erode;
            if zn < HIDE_NEAR {
                continue;
            }
            let (tu, tv) = ((u0 + u1) * 0.5, (v0 + v1) * 0.5);
            let g = (1.0 + tu * tu + tv * tv) / zn;
            let (eu, ev) = ((across * ru + erode) * g, (across * rv + erode) * g);
            let (ua, ub) = ((u0.min(u1) - eu) * p00, (u0.max(u1) + eu) * p00);
            let (va, vb) = ((v0.min(v1) - ev) * p11, (v0.max(v1) + ev) * p11);
            let (i0, i1) = ((ua * 0.5 + 0.5) * wf, (ub * 0.5 + 0.5) * wf);
            let (j0, j1) = ((va * 0.5 + 0.5) * hf, (vb * 0.5 + 0.5) * hf);
            if i0 < 0.0 || j0 < 0.0 || i1 >= wf || j1 >= hf {
                continue;
            }
            let (i0, i1, j0, j1) = (i0 as usize, i1 as usize, j0 as usize, j1 as usize);
            let seen = (j0..=j1).any(|j| hide_d[j * ww + i0..=j * ww + i1].iter().any(|&d| d >= zn));
            if !seen {
                hid[k] = 1;
                hidden += 1;
            }
        }
        self.hidden = hidden;
        // the impostors' test reads one cell, the one their middle is in: each cell takes the farthest of its neighbours
        // as far off as an impostor reaches from its middle (it is shorter on screen than the far crown's threshold with
        // its fade band; a crown reaches out about as far as it is tall), and the camera's room to move
        let cell_px = f * 2.0 * hy / p11;
        let k = (((self.thr[2].min(256.0) * (1.0 + band) * 0.85) / cell_px.max(1.0)).ceil() as usize + 1).min(6);
        let (d, t, out) = (&self.hide_d, &mut self.hide_tmp, &mut self.hide_out);
        for j in 0..hh {
            for i in 0..ww {
                let (a, b) = (i.saturating_sub(k), (i + k).min(ww - 1));
                let mut m = 0.0f32;
                for &x in &d[j * ww + a..=j * ww + b] {
                    m = m.max(x);
                }
                t[j * HIDE_W + i] = m;
            }
        }
        for j in 0..hh {
            let (a, b) = (j.saturating_sub(k), (j + k).min(hh - 1));
            for i in 0..ww {
                let mut m = 0.0f32;
                for jj in a..=b {
                    m = m.max(t[jj * HIDE_W + i]);
                }
                out[j * HIDE_W + i] = if m >= HIDE_FAR { HIDE_FAR } else { m + erode };
            }
        }
        self.hide_wh = [ww as u32, hh as u32, k as u32];
    }

    /// The impostors in view: the runs of the chunks within `r` metres whose box meets the frustum and whose tallest
    /// plant would be `px` pixels at its nearest, in block order and joined where two runs touch.
    fn far_ranges(&mut self, cx: f32, cy: f32, cz: f32, f2: f32, r: f32, px: f32, planes: &[f32]) {
        self.ranges.clear();
        self.range_keys.clear();
        if self.far_v == 0 || r <= 0.0 {
            return;
        }
        let (r2, px2) = (r * r, px * px);
        for c in &self.chunks {
            if c.n == 0 || c.far_block == NONE {
                continue;
            }
            if box_d2(&[c.bbox[0], -1e9, c.bbox[2], c.bbox[3], 1e9, c.bbox[5]], cx, 0.0, cz) > r2 {
                continue;
            }
            let d2 = box_d2(&c.bbox, cx, cy, cz).max(1.0);
            if c.max_size * c.max_size * f2 < px2 * d2 || box_planes(&c.bbox, planes) == 0 {
                continue;
            }
            self.range_keys.push(((c.far_block as u64) << 40) | ((c.far_start as u64) << 20) | c.n as u64);
        }
        self.range_keys.sort_unstable();
        let ipp = self.far_ipp;
        let (mut blk, mut start, mut len) = (NONE, 0u32, 0u32);
        for k in 0..=self.range_keys.len() {
            let (b, s, n) = if k < self.range_keys.len() {
                let key = self.range_keys[k];
                ((key >> 40) as u32, ((key >> 20) & 0xfffff) as u32, (key & 0xfffff) as u32)
            } else {
                (NONE, 0, 0)
            };
            if b == blk && s == start + len && blk != NONE {
                len += n;
                continue;
            }
            if blk != NONE {
                self.ranges.extend_from_slice(&[blk as f32, (start * ipp * 2) as f32, (len * ipp) as f32]);
            }
            blk = b;
            start = s;
            len = n;
        }
    }

    pub fn out_f_ptr(&self) -> *const f32 {
        self.out_f.as_ptr()
    }
    pub fn out_b_ptr(&self) -> *const u32 {
        self.out_b.as_ptr()
    }
    /// records `out_f` and `out_b` hold (every list's place, used or not)
    pub fn out_len(&self) -> usize {
        self.out_b.len()
    }
    /// where list `l` (model * 4 + rung) started in the output after the last pass, and how many records it put there
    pub fn list_at(&self, l: usize) -> u32 {
        self.list_start[l.min(N_LIST - 1)]
    }
    pub fn list_count(&self, l: usize) -> u32 {
        self.head[l.min(N_LIST - 1)] as u32
    }
    /// the last pass in numbers (HEAD floats): the lists' counts, the thresholds at 24, plants looked at at 27, runs
    /// at 33, plants held at 34, blocks in use at 35
    pub fn head_ptr(&self) -> *const f32 {
        self.head.as_ptr()
    }
    /// the runs of impostors in view: block, first index byte, indices, three floats a run
    pub fn ranges_ptr(&self) -> *const f32 {
        self.ranges.as_ptr()
    }
    pub fn ranges_len(&self) -> usize {
        self.ranges.len() / 3
    }
    /// The chunk last added: its block (u32::MAX: it has no impostors), the first plant of its run, its plants, its
    /// block's origin, and its records (`far_n()` of them in `far_f`, four floats each, and `far_b`, a word each).
    pub fn far_block(&self) -> u32 {
        self.far_last[0]
    }
    pub fn far_start(&self) -> u32 {
        self.far_last[1]
    }
    pub fn far_n(&self) -> u32 {
        self.far_last[2]
    }
    pub fn far_ox(&self) -> f32 {
        if self.far_last[0] == NONE { 0.0 } else { self.blocks[self.far_last[0] as usize].ox }
    }
    pub fn far_oz(&self) -> f32 {
        if self.far_last[0] == NONE { 0.0 } else { self.blocks[self.far_last[0] as usize].oz }
    }
    pub fn far_f_ptr(&self) -> *const f32 {
        self.far_f.as_ptr()
    }
    pub fn far_b_ptr(&self) -> *const u32 {
        self.far_b.as_ptr()
    }
    /// the block the last add or remove left without a chunk (u32::MAX: none): the page may free it
    pub fn far_emptied(&self) -> u32 {
        self.far_emptied
    }
    /// the pixel thresholds of the last pass (0 cards, 1 mid crown, 2 far crown); f32::MAX = that rung is off
    pub fn shrub_threshold(&self, k: usize) -> f32 {
        self.thr_s[k.min(1)]
    }
    pub fn threshold(&self, k: usize) -> f32 {
        self.thr[k.min(2)]
    }
    /// plants the last pass looked at one by one, and plants held
    pub fn visited(&self) -> u32 {
        self.visited
    }
    pub fn loaded(&self) -> u32 {
        self.loaded
    }
    pub fn chunk_count(&self) -> u32 {
        self.chunks.len() as u32
    }

    /// How much tree stands over each part of the square of side `2 half` centred on (`ox`, `oz`) (a chunk's), as
    /// CAN_N x CAN_N bytes (row j at z = oz - half + (j + 0.5) cell, x the same way): 255 under a crown, falling off
    /// to 0 a little past its edge, where its leaves still fall. From the trees of every loaded chunk that reach the
    /// square, so a crown over a chunk's edge is in both chunks' tiles; shrubs and plants under 3 m left out. The
    /// roads' fallen leaves lie only where this is (src/render/canopyAtlas.ts, roadMaterial.ts ROAD_LEAVES). Returns
    /// the trees laid; the tile is at `canopy_ptr` until the next call.
    pub fn canopy(&mut self, ox: f32, oz: f32, half: f32) -> u32 {
        self.can.clear();
        self.can.resize(CAN_N * CAN_N, 0);
        let cell = 2.0 * half / CAN_N as f32;
        let (x0, z0) = (ox - half, oz - half);
        let (x1, z1) = (ox + half, oz + half);
        let mut laid = 0u32;
        for c in &self.chunks {
            if c.n == 0 || c.bbox[3] < x0 || c.bbox[0] > x1 || c.bbox[5] < z0 || c.bbox[2] > z1 {
                continue;
            }
            for i in 0..c.n {
                if ((c.prm[i] >> 8) & 7) == SHRUB || c.size[i] < 3.0 {
                    continue;
                }
                // a crown is about as wide as the plant is tall; its leaves fall to a metre or so past it
                let r = c.size[i] * 0.55 + 1.0;
                let (px, pz) = (c.ox + c.x[i], c.oz + c.z[i]);
                if px + r < x0 || px - r > x1 || pz + r < z0 || pz - r > z1 {
                    continue;
                }
                laid += 1;
                let i0 = (((px - r - x0) / cell).floor().max(0.0)) as usize;
                let i1 = ((((px + r - x0) / cell).ceil()) as usize).min(CAN_N);
                let j0 = (((pz - r - z0) / cell).floor().max(0.0)) as usize;
                let j1 = ((((pz + r - z0) / cell).ceil()) as usize).min(CAN_N);
                let inner = r * 0.55;
                for j in j0..j1 {
                    let dz = z0 + (j as f32 + 0.5) * cell - pz;
                    for k in i0..i1 {
                        let dx = x0 + (k as f32 + 0.5) * cell - px;
                        let d = (dx * dx + dz * dz).sqrt();
                        if d >= r {
                            continue;
                        }
                        let t = ((r - d) / (r - inner)).min(1.0);
                        let v = (t * t * (3.0 - 2.0 * t) * 255.0 + 0.5) as u8;
                        let at = j * CAN_N + k;
                        if v > self.can[at] {
                            self.can[at] = v;
                        }
                    }
                }
            }
        }
        laid
    }
    pub fn canopy_ptr(&self) -> *const u8 {
        self.can.as_ptr()
    }

    /// the impostors' hiding after the last pass (`hide`): rows of HIDE_W floats, as many as the view's rows
    pub fn hide_ptr(&self) -> *const f32 {
        self.hide_out.as_ptr()
    }
    pub fn hidden(&self) -> u32 {
        self.hidden
    }
}

/// Every plant that may be on a list: `visit(chunk, index, squared pixel height)`.
#[inline]
fn walk<F: FnMut(usize, usize, f32)>(chunks: &[Chunk], cx: f32, cy: f32, cz: f32, f2: f32, low2: f32, planes: &[f32], visited: &mut u32, mut visit: F) {
    for (ci, c) in chunks.iter().enumerate() {
        if c.n == 0 {
            continue;
        }
        // the tallest plant at the nearest point of the box: if that is too small, so is everything in it
        let d2 = box_d2(&c.bbox, cx, cy, cz).max(1.0);
        if c.max_size * c.max_size * f2 < low2 * d2 {
            continue;
        }
        let cv = box_planes(&c.bbox, planes);
        if cv == 0 {
            continue;
        }
        for k in 0..CELLS {
            let (i0, i1) = (c.cell_start[k] as usize, c.cell_start[k + 1] as usize);
            if i0 == i1 {
                continue;
            }
            let bx = &c.cell_box[k];
            let d2 = box_d2(bx, cx, cy, cz).max(1.0);
            let mx = c.cell_max[k];
            if mx * mx * f2 < low2 * d2 {
                continue;
            }
            let v = if cv == 2 { 2 } else { box_planes(bx, planes) };
            if v == 0 {
                continue;
            }
            let (xs, ys, zs, sz) = (&c.x[i0..i1], &c.y[i0..i1], &c.z[i0..i1], &c.size[i0..i1]);
            let n = xs.len();
            let (ys, zs, sz) = (&ys[..n], &zs[..n], &sz[..n]);
            // (tallest first: nothing after the first plant too small at the cell's nearest point can matter)
            let h_min2 = low2 * d2 / f2;
            for j in 0..n {
                let h = sz[j];
                if h * h < h_min2 {
                    break;
                }
                *visited += 1;
                let (x, y, z) = (c.ox + xs[j], ys[j] + h * 0.6, c.oz + zs[j]);
                let (dx, dy, dz) = (x - cx, y - cy, z - cz);
                let d2 = (dx * dx + dy * dy + dz * dz).max(1.0);
                let t = h * h * f2 / d2;
                if t < low2 {
                    continue;
                }
                if v == 1 && d2 > 1600.0 {
                    // the crown as a sphere against the planes (not within 40 m: a step sideways brings those into view)
                    let r = h * 0.75;
                    let mut out = false;
                    for q in 0..6 {
                        if planes[q * 4] * x + planes[q * 4 + 1] * y + planes[q * 4 + 2] * z + planes[q * 4 + 3] < -r {
                            out = true;
                            break;
                        }
                    }
                    if out {
                        continue;
                    }
                }
                visit(ci, i0 + j, t);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn planes_all() -> [f32; 24] {
        // six planes that hold everything
        let mut p = [0.0f32; 24];
        for k in 0..6 {
            p[k * 4 + 1] = 0.0;
            p[k * 4 + 3] = 1e9;
        }
        p
    }

    #[test]
    fn buckets_are_monotonic() {
        let mut last = 0;
        let mut t = 1.0f32;
        while t < 1e7 {
            let b = bucket(t);
            assert!(b >= last);
            assert!(bucket_floor(b) <= t * 1.0001);
            last = b;
            t *= 1.07;
        }
    }

    #[test]
    fn caps_hold_and_largest_keep_the_rung() {
        let mut s = Selector::new(&[20, 80, 1100, 0]);
        s.set_models(&[10.0; N_MODEL]);
        s.set_far(4, 16384, 4000.0);
        // 400 trees in a row, 5 m apart, all 10 m tall
        let n = 400;
        let mut inst = Vec::new();
        let mut prm = Vec::new();
        for i in 0..n {
            inst.extend_from_slice(&[i as f32 * 5.0, 0.0, 0.0, 1.0 + MODEL_STEP]);   // model 1, scale 1
            prm.extend_from_slice(&[0u8, 1 | (1 << 6), 0, 0]);       // species 1, height class 1
        }
        let mut cells = [0u16; 16];
        cells[0] = n as u16;
        s.add_chunk(7, 0.0, 0.0, &inst, &prm, &cells);
        let mut p = [0.0f32; 46];
        p[0] = -10.0; p[1] = 2.0; p[2] = 0.0; p[3] = 900.0;
        p[4] = 80.0; p[5] = 26.0; p[6] = 8.0; p[7] = 0.1; p[8] = 0.05;
        p[9] = 10.0; p[10] = 50.0; p[11] = 1000.0;
        p[16..40].copy_from_slice(&planes_all());
        p[40] = 3000.0; p[41] = 2.0;
        let total = s.select(&p);
        assert!(total > 0);
        let l = 1 * N_RUNG;                                           // model 1
        let (cards, mid) = (s.list_count(l), s.list_count(l + 1));
        // the caps with their fade bands
        assert!(cards > 0 && cards <= 14, "cards {cards}");
        assert!(mid > 0 && mid <= 70, "mid {mid}");
        assert!(s.threshold(0) >= 80.0);
        // the first card record is the nearest tree, at its list's own place
        let f = unsafe { std::slice::from_raw_parts(s.out_f_ptr(), s.out_len() * 4) };
        let o = s.list_at(l) as usize * 4;
        assert!(f[o] < 10.0, "nearest first, got x = {}", f[o]);
        // its impostors: one run of block 0, every plant four vertices, in view
        assert_eq!((s.far_block(), s.far_start(), s.far_n()), (0, 0, 400));
        assert_eq!(s.ranges_len(), 1);
        let r = unsafe { std::slice::from_raw_parts(s.ranges_ptr(), 3) };
        assert_eq!((r[0], r[1], r[2]), (0.0, 0.0, 2400.0));
        s.remove_chunk(7);
        assert_eq!(s.loaded(), 0);
        assert_eq!(s.far_emptied(), 0);
    }

    #[test]
    fn what_stands_in_front_hides_what_is_behind_it() {
        let mut s = Selector::new(&[2000, 4000, 8000, 0]);
        s.set_models(&[10.0; N_MODEL]);
        // the camera at the origin, 2 m up, looking down -z: a tree 100 m off straight ahead, one 100 m off and 40 m
        // to the side, one 30 m off straight ahead
        let (mut inst, mut prm) = (Vec::new(), Vec::new());
        for (x, z) in [(0.0f32, -100.0f32), (40.0, -100.0), (0.0, -30.0)] {
            inst.extend_from_slice(&[x, 0.0, z, 1.0 + MODEL_STEP]);
            prm.extend_from_slice(&[0u8, 1 | (1 << 6), 0, 0]);
        }
        let mut cells = [0u16; 16];
        cells[0] = 3;
        s.add_chunk(1, 0.0, 0.0, &inst, &prm, &cells);
        let mut p = [0.0f32; 64];
        p[0] = 0.0; p[1] = 2.0; p[2] = 0.0; p[3] = 900.0;
        p[4] = 80.0; p[5] = 26.0; p[6] = 8.0; p[7] = 0.1; p[8] = 0.05;
        p[9] = 2000.0; p[10] = 4000.0; p[11] = 8000.0;
        p[16..40].copy_from_slice(&planes_all());
        p[40] = 3000.0; p[41] = 2.0;
        // the view: no turn (view = world), a 90 degree frustum across, 96 rows, a metre to move
        p[46..55].copy_from_slice(&[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0]);
        p[55] = 1.0; p[56] = 1.6; p[57] = 96.0; p[58] = 1.0;
        let find = |s: &Selector, x: f32, z: f32| -> u8 {
            let c = &s.chunks[0];
            let k = (0..s.cand_c.len()).find(|&k| { let i = s.cand_i[k] as usize; (c.x[i] - x).abs() < 1e-3 && (c.z[i] - z).abs() < 1e-3 }).expect("a candidate");
            s.hid[k]
        };
        // with no view of what is in front, nothing is hidden and no view goes to the impostors
        s.select(&p);
        assert_eq!(s.hidden(), 0);
        assert_eq!(s.hide_wh, [0; 3]);
        // a wall 60 m off across the middle of the view, from top to bottom, 40 columns wide
        let (hh, ww) = (96usize, (96.0f32 * 1.6).round() as usize);
        s.hide_d = vec![HIDE_FAR; ww * hh];
        for j in 0..hh {
            for i in ww / 2 - 20..ww / 2 + 20 {
                s.hide_d[j * ww + i] = 60.0;
            }
        }
        s.select(&p);
        assert_eq!(find(&s, 0.0, -100.0), 1, "the tree behind the wall");
        assert_eq!(find(&s, 40.0, -100.0), 0, "the tree beside the wall");
        assert_eq!(find(&s, 0.0, -30.0), 0, "the tree in front of the wall");
        assert_eq!(s.hidden(), 1);
        assert_eq!(s.hide_wh[..2], [ww as u32, hh as u32]);
        // the impostors' view: the wall's middle hidden past it (with the metre to move), the open side not at all
        assert_eq!(s.hide_out[(hh / 2) * HIDE_W + ww / 2], 61.0);
        assert_eq!(s.hide_out[(hh / 2) * HIDE_W + 5], HIDE_FAR);
        // and with the hiding off, nothing is
        p[57] = 0.0;
        s.select(&p);
        assert_eq!(s.hidden(), 0);
    }

    #[test]
    fn a_rungs_models_lie_one_after_another() {
        let mut s = Selector::new(&[0, 0, 1100, 0]);
        s.set_models(&[10.0; N_MODEL]);
        s.set_far(4, 16384, 4000.0);
        // 30 trees of model 5 and 20 of model 2, far off: all on the far crown
        let mut inst = Vec::new();
        let mut prm = Vec::new();
        for i in 0..50 {
            let m = if i < 30 { 5.0 } else { 2.0 };
            inst.extend_from_slice(&[400.0 + i as f32 * 3.0, 0.0, 0.0, 1.0 + m * MODEL_STEP]);
            prm.extend_from_slice(&[0u8, 1 << 6, 0, 0]);
        }
        let mut cells = [0u16; 16];
        cells[0] = 50;
        s.add_chunk(1, 0.0, 0.0, &inst, &prm, &cells);
        let mut p = [0.0f32; 46];
        p[1] = 2.0; p[3] = 900.0;
        p[4] = 0.0; p[5] = 200.0; p[6] = 2.0; p[7] = 0.1; p[8] = 0.05;
        p[9] = 0.0; p[10] = 0.0; p[11] = 1000.0;
        p[16..40].copy_from_slice(&planes_all());
        p[40] = 3000.0; p[41] = 2.0;
        s.select(&p);
        let (l2, l5) = (2 * N_RUNG + R_FAR, 5 * N_RUNG + R_FAR);
        assert_eq!((s.list_count(l2), s.list_count(l5)), (20, 30));
        // model 2 first in the far rung's stretch, model 5 right after it
        assert_eq!(s.list_at(l2), s.list_at(0 * N_RUNG + R_FAR));
        assert_eq!(s.list_at(l5), s.list_at(l2) + 20);
        let f = unsafe { std::slice::from_raw_parts(s.out_f_ptr(), s.out_len() * 4) };
        let o = s.list_at(l5) as usize * 4;
        assert_eq!(model_of(f[o + 3] - R_FAR as f32 * 4.0).0, 5, "the record keeps its model");
    }

    #[test]
    fn shrubs_have_their_own_ladder() {
        // caps: trees' cards 20, mid 80, far 1100, no shadows; a shrub kind's near list 30, far list 200
        let mut s = Selector::new(&[20, 80, 1100, 0, 30, 200]);
        s.set_models(&[10.0; N_MODEL]);
        let mut kh = [1.5f32; N_KIND];
        kh[3] = 0.7;
        s.set_shrubs(&kh);
        s.set_far(4, 16384, 4000.0);
        // 100 tall trees and, among them, 300 shrubs of kind 3 (the fern), all in a row
        let mut inst = Vec::new();
        let mut prm = Vec::new();
        for i in 0..400 {
            let shrub = i % 4 != 0;
            inst.extend_from_slice(&[i as f32 * 1.5, 0.0, 0.0, 1.0]);
            prm.extend_from_slice(&[0u8, if shrub { 5 } else { 1 } | (1 << 6), if shrub { 3 << 3 } else { 0 }, 0]);
        }
        let mut cells = [0u16; 16];
        cells[0] = 400;
        s.add_chunk(9, 0.0, 0.0, &inst, &prm, &cells);
        let mut p = [0.0f32; 46];
        p[0] = -10.0; p[1] = 1.7; p[2] = 0.0; p[3] = 900.0;
        p[4] = 80.0; p[5] = 26.0; p[6] = 8.0; p[7] = 0.1; p[8] = 0.05;
        p[9] = 10.0; p[10] = 50.0; p[11] = 1000.0;
        p[16..40].copy_from_slice(&planes_all());
        p[40] = 3000.0; p[41] = 2.0;
        p[42] = 40.0; p[43] = 10.0; p[44] = 20.0; p[45] = 150.0;
        s.select(&p);
        let near = N_TREE_LIST + 3 * 2;
        let (sn, sf) = (s.list_count(near), s.list_count(near + 1));
        // the trees did not take the shrubs' places: the nearest shrubs are on their near rung, capped
        assert!(sn > 0 && sn <= 30, "near {sn}");
        assert!(sf > 0 && sf <= 200, "far {sf}");
        assert!(s.shrub_threshold(0) >= 40.0);
        // and no shrub is on a tree's list (the small tree's, model 3, which shrubs were drawn with)
        assert_eq!(s.list_count(3 * N_RUNG) + s.list_count(3 * N_RUNG + 1) + s.list_count(3 * N_RUNG + 2), 0);
        // the head: counts first, the thresholds after them
        let h = unsafe { std::slice::from_raw_parts(s.head_ptr(), HEAD) };
        assert_eq!(h[near] as u32, sn);
        assert_eq!(h[H_SHRUB_THR], s.shrub_threshold(0));
        let f = unsafe { std::slice::from_raw_parts(s.out_f_ptr(), s.out_len() * 4) };
        let o = s.list_at(near) as usize * 4;
        assert!(f[o + 3] < 4.0, "near rung 0, scale 1");
        let o = s.list_at(near + 1) as usize * 4;
        assert!(f[o + 3] >= 4.0 && f[o + 3] < 8.0, "far rung 1");
    }

    #[test]
    fn runs_are_lent_taken_back_and_joined() {
        let mut s = Selector::new(&[0, 0, 0, 0]);
        s.set_models(&[10.0; N_MODEL]);
        s.set_far(8, 8192, 4000.0);
        let chunk = |n: usize| {
            let mut inst = Vec::new();
            let mut prm = Vec::new();
            for i in 0..n {
                inst.extend_from_slice(&[i as f32, 0.0, 0.0, 1.0]);
                prm.extend_from_slice(&[0u8, 1 << 6, 0, 0]);
            }
            let mut cells = [0u16; 16];
            cells[0] = n as u16;
            (inst, prm, cells)
        };
        let (i1, p1, c1) = chunk(100);
        let (i2, p2, c2) = chunk(50);
        s.add_chunk(1, 0.0, 0.0, &i1, &p1, &c1);
        s.add_chunk(2, 500.0, 0.0, &i2, &p2, &c2);
        assert_eq!((s.far_block(), s.far_start(), s.far_n()), (0, 100, 50));
        // the second chunk's records are from the block's origin, one a plant
        let f = unsafe { std::slice::from_raw_parts(s.far_f_ptr(), 50 * 4) };
        assert_eq!((f[0], f[4]), (500.0, 501.0));
        // a chunk too far from that block's origin starts another
        s.add_chunk(3, 9000.0, 0.0, &i2, &p2, &c2);
        assert_eq!((s.far_block(), s.far_start()), (1, 0));
        let mut p = [0.0f32; 46];
        p[1] = 2.0; p[3] = 900.0;
        p[16..40].copy_from_slice(&planes_all());
        p[40] = 3000.0; p[41] = 2.0;
        // no lists on this preset; the two chunks near the camera are one run of block 0 (12 indices a plant)
        assert_eq!(s.select(&p), 0);
        assert_eq!(s.ranges_len(), 1);
        let r = unsafe { std::slice::from_raw_parts(s.ranges_ptr(), 3) };
        assert_eq!((r[0], r[1], r[2]), (0.0, 0.0, 150.0 * 12.0));
        // the first chunk's run goes back and is lent again
        s.remove_chunk(1);
        assert_eq!(s.far_emptied(), u32::MAX);
        s.add_chunk(4, 0.0, 500.0, &i2, &p2, &c2);
        assert_eq!((s.far_block(), s.far_start()), (0, 0));
        s.remove_chunk(3);
        assert_eq!(s.far_emptied(), 1);
    }
}
