//! Waste bins in Accra's compounds and streets (Kobina, 14 Dec 2026): the page's half. Where each stands is decided in
//! the generation worker (wasm/accra-gen bins.rs) and comes in a chunk's building detail as Props records (type 41 a
//! bin, 42 a skip, 43 a heap of bags; x, y, z, heading clockwise from north, variant). Here:
//!
//!   set         a chunk's records: each one's instance made once, as it arrives (its matrix in three's axes, its
//!               paint colour and age), kept by chunk
//!   set_placed  the ones placed from the editor's asset library (src/render/gameProps.ts): the same records with
//!               their own colour and size
//!   set_edits   the city's own as the editor changed them (Kobina, 18 Dec 2026: "i want to be able to edit ones not
//!               placed by me. i also want to be able delete anyone"): world.json `bins`, each known by what it is and
//!               where the city stands it; taken out, moved, turned, painted, sized or switched as a chunk's come in
//!   pick        the one of the city's own a ray meets first (a click in the editor)
//!   select      which are drawn at which level, into the fifteen lists (five models, three levels), on a refresh (8 m
//!               of travel or a new view: src/render/wasteBins.ts), never a frame; the page copies each list once
//!               into its instance buffer through a view of this memory
//!
//! One plastic bin (Kobina, 15 Dec 2026: "I want us to use one, that we can instance only one mesh but then add a
//! different color for each one we place"): the 240 L wheelie, in a paint of its own each. Models: 0 the wheelie, 1
//! the skip, 2 the drum, 3 the heap, 4 the wheelie overfull, its lid riding on its rubbish. The variant (bins.rs): bits 0-2 the model of a bin (0 the wheelie, 2 the drum),
//! 3-5 its paint (a heap: its size), 6-9 its age (0..15); and what is in and about it (Kobina, 18 Dec 2026: the trash in
//! a dumpster, the trash round it, its flies and its roaches each switched on their own): 10-11 where a skip's litter
//! (and a home bin's) lies (0 before its front, 1 behind it, 2 none), 12 nothing in it (a wheelie: its lid shut), 13 no
//! flies, 14 no roaches.
//!
//! After those, nine more for the near rubbish and what lives on it (src/render/refuse.ts; the X_ lists):
//! the skips' fill, the drums', the flies over skips and heaps, the skips' litter, the roaches, and the home bins' fill,
//! flies and litter. The litter and the roaches lie on the drawn ground: `select` gives four points a skip or bin (`points_ptr`), the page writes the ground's heights there
//! (`heights_ptr`: the drawn ground is src/gen/terrainSampler.ts's), and `lay` shears each to them. An empty skip or drum
//! is drawn by its near mesh at every distance (770 and 620 triangles: the middle and far ones have the rubbish in them).
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

pub const MODELS: usize = 5;
const M_WHEELIE: usize = 0;
const M_SKIP: usize = 1;
const M_DRUM: usize = 2;
const M_HEAP: usize = 3;
const M_FULL: usize = 4;
pub const LEVELS: usize = 3;
/** Props ids (src/render/props.ts PROP.bin, skip, litter) */
const T_BIN: f32 = 41.0;
const T_SKIP: f32 = 42.0;
const T_HEAP: f32 = 43.0;
/** floats a kept record: x, y, z (three's axes, the model's middle for the view test), model, matrix (16), inst (4),
 *  its size, what is in and about it (the variant's bits 10-14, from bit 0) */
const KEPT: usize = 26;
/** the near rubbish's lists, after the LEVELS * MODELS (src/render/refuse.ts LISTS) */
const X: usize = MODELS * LEVELS;
const X_FILL: usize = X;
const X_DRUM: usize = X + 1;
const X_FLIES: usize = X + 2;
const X_FLIES_HEAP: usize = X + 3;
const X_LITTER: usize = X + 4;
const X_ROACHES: usize = X + 5;
const X_BIN: usize = X + 6;
const X_FLIES_BIN: usize = X + 7;
const X_LITTER_BIN: usize = X + 8;
const LISTS: usize = X + 9;
/** skips whose litter, and whose roaches, are drawn at once; and home bins as many */
const LAID: usize = 12;
/** a kept record's last number: the litter's side in bits 0-1 */
const NO_LITTER: u32 = 2;
const EMPTY: u32 = 1 << 2;
const NO_FLIES: u32 = 1 << 3;
const NO_ROACHES: u32 = 1 << 4;
/** floats a placed record: type, x, y, z, heading, variant, its colour (0xRRGGBB + 1; 0 its paint by the variant), its
 *  size */
pub const PLACED: usize = 8;
/** a model's reach for the view test: radius, and its height (its shadow's) */
const REACH: [f32; MODELS] = [0.6, 2.2, 0.45, 1.5, 0.85];
const HIGH: [f32; MODELS] = [1.07, 1.6, 0.9, 0.3, 1.5];
/** a model's box for a click (its middle across, up and ahead, its size; the front is -z): src/render/gameProps.ts's */
const BOX: [[f32; 6]; MODELS] = [[0.0, 0.53, 0.0, 0.65, 1.07, 0.76], [0.0, 0.8, 0.0, 3.4, 1.6, 1.96], [0.0, 0.45, 0.0, 0.62, 0.9, 0.62], [0.0, 0.3, 0.0, 2.2, 0.6, 2.2], [0.0, 0.7, 0.0, 0.65, 1.4, 0.8]];
/** floats an edit of one of the city's: what it is and where the city has it (type, x, y), what is changed (E_ bits), then
 *  x, y, foot, heading, lift, colour (0xRRGGBB + 1; 0 as it was), size, the variant bits it sets and what to */
pub const EDIT: usize = 13;
const E_HIDDEN: u32 = 1;
const E_MOVED: u32 = 2;
const E_TURNED: u32 = 4;
/** an edit's own is the nearest of its type within this of where the city had it (m): no two stand closer than 0.8 m, and
 *  a small change to a wall or a road beside it may shift one a little */
const SAME: f32 = 0.35;

/// linear RGB from sRGB bytes
const fn c(r: u8, g: u8, b: u8) -> [u8; 3] {
    [r, g, b]
}

/** the paints a model takes, sRGB (estimates from street pictures of Accra: the assemblies' and Zoomlion's green
 *  wheelies the most, black and grey ones bought by households, the odd blue or maroon; drums painted whatever was to
 *  hand, often blue, red, green or yellow, some with a sign; skips green, yellow, blue, rust red, grey) */
const WHEELIE: [[u8; 3]; 8] = [c(34, 104, 52), c(30, 30, 31), c(72, 74, 74), c(22, 78, 42), c(26, 68, 128), c(104, 32, 30), c(186, 150, 34), c(146, 146, 140)];
const DRUM: [[u8; 3]; 8] = [c(30, 80, 156), c(168, 36, 30), c(40, 116, 58), c(212, 166, 34), c(28, 28, 30), c(200, 200, 190), c(206, 98, 30), c(98, 100, 98)];
const SKIP: [[u8; 3]; 8] = [c(42, 82, 46), c(188, 148, 32), c(32, 70, 126), c(160, 58, 30), c(90, 90, 86), c(42, 82, 46), c(188, 148, 32), c(32, 70, 126)];

fn lin(v: u8) -> f32 {
    let s = v as f32 / 255.0;
    if s <= 0.04045 { s / 12.92 } else { ((s + 0.055) / 1.055).powf(2.4) }
}

/// a record's kept form, appended to `out` (a placed record's colour and size when it has them)
fn kept(r: &[f32], out: &mut Vec<f32>) {
    let v = r[5] as u32;
    let model = match r[0] {
        t if t == T_SKIP => M_SKIP,
        t if t == T_HEAP => M_HEAP,
        _ if v & 7 == M_DRUM as u32 => M_DRUM,
        _ if (v >> 10) & EMPTY == 0 => M_FULL,
        _ => M_WHEELIE,
    };
    let own = if r.len() > 6 { r[6] as u32 } else { 0 };
    let k = if r.len() > 7 && r[7] > 0.0 { r[7] } else { 1.0 };
    let (x, y, z, h) = (r[1], r[2], r[3], r[4]);
    let paint = ((v >> 3) & 7) as usize;
    let age = ((v >> 6) & 15) as f32 / 15.0;
    // (a heap: its size from its paint bits, 0.75 to 1.24 of the model, a little flatter as it spreads)
    let (sxz, sy) = if model == M_HEAP { let s = 0.75 + paint as f32 * 0.07; (s * k, (0.85 + 0.15 * s) * k) } else { (k, k) };
    let (sh, ch) = (h.sin(), h.cos());
    // (turned by -h about three's y: the model's front (-Z) to the heading)
    let (c0, s0) = (ch, -sh);
    let col = if own > 0 {
        let c = own - 1;
        [(c >> 16) as u8, (c >> 8) as u8, c as u8]
    } else {
        match model {
            M_WHEELIE | M_FULL => WHEELIE[paint],
            M_SKIP => SKIP[paint],
            M_DRUM => DRUM[paint],
            _ => [128, 128, 128],
        }
    };
    out.extend_from_slice(&[x, z + HIGH[model] * 0.5 * k, -y, model as f32]);
    out.extend_from_slice(&[c0 * sxz, 0.0, -s0 * sxz, 0.0, 0.0, sy, 0.0, 0.0, s0 * sxz, 0.0, c0 * sxz, 0.0, x, z, -y, 1.0]);
    out.extend_from_slice(&[lin(col[0]), lin(col[1]), lin(col[2]), age, k, ((v >> 10) & 31) as f32]);
}

/// a skip or home bin whose litter or roaches are to lie on the ground: its matrix and instance, its side, which of the
/// two, and whether it is a home bin (its own litter, its roaches' own paths)
#[derive(Clone, Copy)]
struct Skip {
    bin: bool,
    m: [f32; 16],
    i: [f32; 4],
    behind: bool,
    litter: bool,
    roaches: bool,
}
const NO_SKIP: Skip = Skip { bin: false, m: [0.0; 16], i: [0.0; 4], behind: false, litter: false, roaches: false };

/** where the ground is asked for round a skip, in its own frame (x along, z towards its front is -) */
const CORNERS: [(f64, f64); 4] = [(-1.4, -1.6), (1.4, -1.6), (-1.4, 1.3), (1.4, 1.3)];
/** and round a home bin */
const CORNERS_BIN: [(f64, f64); 4] = [(-0.9, -1.2), (0.9, -1.2), (-0.9, 0.5), (0.9, 0.5)];
impl Skip {
    /// its matrix's level parts (x's x and z, z's x and z), half round when its litter lies behind it
    fn turned(&self) -> [f64; 4] {
        let c = if self.behind { -1.0 } else { 1.0 };
        [c * self.m[0] as f64, c * self.m[2] as f64, c * self.m[8] as f64, c * self.m[10] as f64]
    }
}

#[wasm_bindgen]
pub struct Bins {
    chunks: HashMap<u64, Vec<f32>>,
    /** the city's own as they came (six floats each), by chunk: what edits are made to, and clicks answered with */
    raw: HashMap<u64, Vec<f32>>,
    /** the editor's changes, EDIT floats each, and which are near a place: by metre cell of where the city has them */
    edits: Vec<f32>,
    cells: HashMap<(i32, i32), Vec<u32>>,
    total: usize,
    mats: Vec<Vec<f32>>,
    insts: Vec<Vec<f32>>,
    counts: Vec<u32>,
    /** the skips and home bins to lay (the litter's and the roaches', LAID each at most of either), and the middle level's,
     *  laid after the near */
    skips: [Skip; 4 * LAID],
    laid: usize,
    mid: [[Skip; LAID]; 2],
    /** four points each to lay: local x, y; and the drawn ground's height at each, from the page */
    points: [f64; 32 * LAID],
    heights: [f64; 16 * LAID],
    /** `nearest`'s: how far the nearest of each of NEAR is, and where the three swarms are */
    near: [f32; 15],
}

#[wasm_bindgen]
impl Bins {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Bins {
        Bins { chunks: HashMap::new(), raw: HashMap::new(), edits: Vec::new(), cells: HashMap::new(), total: 0, mats: vec![Vec::new(); LISTS],
            insts: vec![Vec::new(); LISTS], counts: vec![0; LISTS], skips: [NO_SKIP; 4 * LAID], laid: 0, mid: [[NO_SKIP; LAID]; 2], points: [0.0; 32 * LAID],
            heights: [0.0; 16 * LAID], near: [f32::INFINITY; 15] }
    }

    /// a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), its bins kept; an empty one takes
    /// the chunk out. True when it had or has any (a refresh is due)
    pub fn set(&mut self, key: f64, props: &[f32]) -> bool {
        let raw: Vec<f32> = props.chunks_exact(6).filter(|r| ours(r[0])).flatten().copied().collect();
        if raw.is_empty() {
            return self.raw.remove(&key.to_bits()).is_some() | self.keep(key.to_bits(), Vec::new());
        }
        let v = self.edited(&raw);
        self.raw.insert(key.to_bits(), raw);
        // (a refresh is due even when every one is taken out: they may have been drawn)
        self.keep(key.to_bits(), v);
        true
    }

    /// the ones placed from the editor's asset library, under their own key: PLACED floats each (type, x, y, z, heading,
    /// variant, colour, size)
    pub fn set_placed(&mut self, key: f64, recs: &[f32]) -> bool {
        let mut v = Vec::new();
        for r in recs.chunks_exact(PLACED).filter(|r| ours(r[0])) {
            kept(r, &mut v);
        }
        self.keep(key.to_bits(), v)
    }

    /// the editor's changes to the city's own (EDIT floats each), all of them each time: every chunk's made again from what
    /// came. (As the world loads, and on a step in the editor: never in flight)
    pub fn set_edits(&mut self, edits: &[f32]) {
        self.edits.clear();
        self.edits.extend_from_slice(edits);
        self.cells.clear();
        for (k, e) in edits.chunks_exact(EDIT).enumerate() {
            self.cells.entry((e[1].floor() as i32, e[2].floor() as i32)).or_default().push(k as u32);
        }
        let keys: Vec<u64> = self.raw.keys().copied().collect();
        for key in keys {
            let v = self.edited(&self.raw[&key]);
            self.keep(key, v);
        }
    }

    /// the city's own a ray meets first (three's axes, `d` of length 1) and within `far` m (`far_big` the skips and heaps:
    /// as far as they are drawn): how far along, its type, x, y, foot, heading and variant as the city has it, and which
    /// edit is its (-1 none). Empty: none
    #[allow(clippy::too_many_arguments)]
    pub fn pick(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32, far: f32, far_big: f32) -> Vec<f32> {
        let (mut best, mut out) = (f32::INFINITY, Vec::new());
        let mut one = Vec::with_capacity(KEPT);
        for r in self.raw.values().flat_map(|v| v.chunks_exact(6)) {
            // (by the middle first: most are nowhere near the ray)
            let e = self.edit_of(r);
            one.clear();
            self.as_edited(r, e, &mut one);
            if one.is_empty() {
                continue;
            }
            let model = one[3] as usize;
            let (px, py, pz) = (one[0] - ox, one[1] - oy, one[2] - oz);
            let t = px * dx + py * dy + pz * dz;
            let reach = REACH[model].max(HIGH[model]) * one[24] + 0.2;
            let lim = if model == M_SKIP || model == M_HEAP { far_big } else { far };
            if t < -reach || t > lim.min(best + reach) || px * px + py * py + pz * pz - t * t > reach * reach {
                continue;
            }
            if let Some(d) = hit(&one[4..20], &BOX[model], [ox, oy, oz], [dx, dy, dz]) {
                if d < best {
                    best = d;
                    out = vec![d, r[0], r[1], r[2], r[3], r[4], r[5], e.map_or(-1.0, |k| k as f32)];
                }
            }
        }
        out
    }

    /// the city's own that stand in a box of the ground (x0, y0 to x1, y1), as the city has them: for each what `pick`
    /// gives but the distance (the editor's list of a block's)
    pub fn within(&self, x0: f32, y0: f32, x1: f32, y1: f32) -> Vec<f32> {
        let mut out = Vec::new();
        for r in self.raw.values().flat_map(|v| v.chunks_exact(6)) {
            if r[1] >= x0 && r[1] < x1 && r[2] >= y0 && r[2] < y1 {
                out.extend_from_slice(r);
                out.push(self.edit_of(r).map_or(-1.0, |k| k as f32));
            }
        }
        out
    }

    /// which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the levels' reach
    /// (m): near and middle (the skip and its heaps `big` times that), far for the bins and for the skips and heaps.
    /// Each list `level * MODELS + model`
    #[allow(clippy::too_many_arguments)]
    pub fn select(&mut self, view: &[f32], cx: f32, cy: f32, cz: f32, near: f32, mid: f32, big: f32, far: f32, far_big: f32) {
        let vw = View::of(view);
        let (n2, m2, f2) = (near * near, mid * mid, far * far);
        let (nb2, mb2, fb2) = (n2 * big * big, m2 * big * big, far_big * far_big);
        self.counts.iter_mut().for_each(|c| *c = 0);
        self.laid = 0;
        // (of the skips, of the home bins)
        let (mut litter, mut roaches, mut mids) = ([0usize; 2], [0usize; 2], [0usize; 2]);
        // (a home bin's litter is gone by here: src/render/refuse.ts fades it out)
        let l2 = nb2 * 2.25;
        for recs in self.chunks.values() {
            for r in recs.chunks_exact(KEPT) {
                let (dx, dy, dz) = (r[0] - cx, r[1] - cy, r[2] - cz);
                let d2 = dx * dx + dy * dy + dz * dz;
                let model = r[3] as usize;
                let large = model == M_SKIP || model == M_HEAP;
                let (a2, b2, c2) = if large { (nb2, mb2, fb2) } else { (n2, m2, f2) };
                if d2 > c2 || !vw.keeps(r[0], r[1], r[2], REACH[model] * r[24], HIGH[model] * r[24]) {
                    continue;
                }
                let level = if d2 < a2 { 0 } else if d2 < b2 { 1 } else { 2 };
                let about = r[25] as u32;
                let empty = about & EMPTY != 0 && (model == M_SKIP || model == M_DRUM);
                let home = model == M_WHEELIE || model == M_FULL;
                let mut add = |k: usize, a: f32| {
                    let i = self.counts[k] as usize;
                    self.mats[k][i * 16..i * 16 + 16].copy_from_slice(&r[4..20]);
                    self.insts[k][i * 4..i * 4 + 3].copy_from_slice(&r[20..23]);
                    self.insts[k][i * 4 + 3] = a;
                    self.counts[k] += 1;
                };
                add(if empty { model } else { level * MODELS + model }, r[23]);
                if level == 0 {
                    if !empty && model == M_SKIP {
                        add(X_FILL, r[23]);
                    } else if !empty && model == M_DRUM {
                        add(X_DRUM, r[23]);
                    }
                    if model == M_FULL {
                        add(X_BIN, r[23]);
                    }
                    // (over an empty one they never come down: nothing there to sit on, src/render/refuse.ts)
                    if model != M_DRUM && about & NO_FLIES == 0 {
                        add(if model == M_SKIP { X_FLIES } else if home { X_FLIES_BIN } else { X_FLIES_HEAP }, if empty || model == M_WHEELIE { -1.0 } else { r[23] });
                    }
                }
                if (model == M_SKIP || home) && level < 2 {
                    let mut s = Skip { bin: home, behind: about & 3 == 1, litter: about & 3 != NO_LITTER, roaches: level == 0 && about & NO_ROACHES == 0, ..NO_SKIP };
                    if !s.litter && !s.roaches {
                        continue;
                    }
                    let h = home as usize;
                    s.m.copy_from_slice(&r[4..20]);
                    s.i.copy_from_slice(&r[20..24]);
                    if level == 1 {
                        if s.litter && mids[h] < LAID && (!home || d2 < l2) {
                            self.mid[h][mids[h]] = s;
                            mids[h] += 1;
                        }
                        continue;
                    }
                    s.litter &= litter[h] < LAID;
                    s.roaches &= roaches[h] < LAID;
                    if s.litter || s.roaches {
                        litter[h] += s.litter as usize;
                        roaches[h] += s.roaches as usize;
                        self.skips[self.laid] = s;
                        self.laid += 1;
                    }
                }
            }
        }
        for h in 0..2 {
            for s in &self.mid[h][..mids[h].min(LAID - litter[h])] {
                self.skips[self.laid] = *s;
                self.laid += 1;
            }
        }
        for (s, p) in self.skips[..self.laid].iter().zip(self.points.chunks_exact_mut(8)) {
            let (x, z, [xx, xz, zx, zz]) = (s.m[12] as f64, s.m[14] as f64, s.turned());
            for (q, (a, b)) in p.chunks_exact_mut(2).zip(if s.bin { CORNERS_BIN } else { CORNERS }) {
                q[0] = x + xx * a + zx * b;
                q[1] = -(z + xz * a + zz * b);
            }
        }
    }

    /// skips and home bins to lay after a `select`: four points each at `points_ptr` (x, y), their heights wanted at `heights_ptr`
    pub fn laid(&self) -> u32 {
        self.laid as u32
    }
    pub fn points_ptr(&self) -> *const f64 {
        self.points.as_ptr()
    }
    pub fn heights_ptr(&self) -> *const f64 {
        self.heights.as_ptr()
    }

    /// the litter and the roaches on the drawn ground: each skip's own matrix, its up-and-down sheared to the ground's
    /// slope (a plane through the four heights round the skip), turned half round when they lie behind it
    pub fn lay(&mut self) {
        for (s, h) in self.skips[..self.laid].iter().zip(self.heights.chunks_exact(4)) {
            let (p, q, r, t) = (h[0], h[1], h[2], h[3]);
            // (over twice the points' spread across and ahead; how far their middle is before its own)
            let (wx, wz, dz) = if s.bin { (3.6, 3.4, 0.35) } else { (5.6, 5.8, 0.15) };
            let (sx, sz) = ((q - p + t - r) / wx, (r - p + t - q) / wz);
            let [xx, xz, zx, zz] = s.turned();
            let mut m = s.m;
            m[0] = xx as f32;
            m[1] = sx as f32;
            m[2] = xz as f32;
            m[8] = zx as f32;
            m[9] = sz as f32;
            m[10] = zz as f32;
            m[13] = ((p + q + r + t) / 4.0 + dz * sz + 0.004) as f32;
            for (k, on) in [(if s.bin { X_LITTER_BIN } else { X_LITTER }, s.litter), (X_ROACHES, s.roaches)] {
                if on {
                    let i = self.counts[k] as usize;
                    self.mats[k][i * 16..i * 16 + 16].copy_from_slice(&m);
                    self.insts[k][i * 4..i * 4 + 4].copy_from_slice(&s.i);
                    // (a home bin's roaches run on its own litter's ground: src/render/refuse.ts)
                    if k == X_ROACHES && s.bin {
                        self.insts[k][i * 4 + 3] = -1.0;
                    }
                    self.counts[k] += 1;
                }
            }
        }
    }

    /// once a frame: the nearest of each list that is drawn only close by, from (x, y, z) in three's axes, at `near_ptr`:
    /// the distances to a skip's flies, a heap's, a home bin's, the skips' litter, the home bins' and the roaches
    /// (infinite: none), then where the nearest of the three swarms are (x, y, z each)
    pub fn nearest(&mut self, x: f32, y: f32, z: f32) {
        self.near = [f32::INFINITY; 15];
        for (o, k) in [X_FLIES, X_FLIES_HEAP, X_FLIES_BIN, X_LITTER, X_LITTER_BIN, X_ROACHES].into_iter().enumerate() {
            let (mut best, mut at) = (f32::INFINITY, [0.0f32; 3]);
            for m in self.mats[k][..self.counts[k] as usize * 16].chunks_exact(16) {
                let (dx, dy, dz) = (m[12] - x, m[13] - y, m[14] - z);
                let d = dx * dx + dy * dy + dz * dz;
                if d < best {
                    best = d;
                    at = [m[12], m[13], m[14]];
                }
            }
            self.near[o] = best.sqrt();
            if o < 3 {
                self.near[3 * o + 6..3 * o + 9].copy_from_slice(&at);
            }
        }
    }
    pub fn near_ptr(&self) -> *const f32 {
        self.near.as_ptr()
    }

    pub fn count(&self, k: usize) -> u32 {
        self.counts[k]
    }
    pub fn mats_ptr(&self, k: usize) -> *const f32 {
        self.mats[k].as_ptr()
    }
    pub fn insts_ptr(&self, k: usize) -> *const f32 {
        self.insts[k].as_ptr()
    }
    /// records held
    pub fn total(&self) -> u32 {
        self.total as u32
    }
}

/// whether a Props type is one of these
fn ours(t: f32) -> bool {
    t == T_BIN || t == T_SKIP || t == T_HEAP
}

/// how far along a ray meets a box in the frame of a matrix (turned about y, sized, moved)
fn hit(m: &[f32], b: &[f32; 6], o: [f32; 3], d: [f32; 3]) -> Option<f32> {
    let p = [o[0] - m[12], o[1] - m[13], o[2] - m[14]];
    let (mut t0, mut t1) = (0.0f32, f32::INFINITY);
    for a in 0..3 {
        // (the matrix's columns stand square to each other: into its frame by each column over its length squared)
        let c = &m[a * 4..a * 4 + 3];
        let l2 = c[0] * c[0] + c[1] * c[1] + c[2] * c[2];
        let q = (p[0] * c[0] + p[1] * c[1] + p[2] * c[2]) / l2 - b[a];
        let v = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / l2;
        let h = b[a + 3] / 2.0;
        if v.abs() < 1e-9 {
            if q.abs() > h {
                return None;
            }
            continue;
        }
        let (u, w) = ((-h - q) / v, (h - q) / v);
        t0 = t0.max(u.min(w));
        t1 = t1.min(u.max(w));
    }
    (t0 <= t1).then_some(t0)
}

impl Bins {
    /// a chunk's kept records in place of what it had (none: the chunk out), with room for every record in every list, so
    /// select never allocates. True when it had or has any
    fn keep(&mut self, key: u64, v: Vec<f32>) -> bool {
        let had = match self.chunks.remove(&key) {
            Some(o) => {
                self.total -= o.len() / KEPT;
                true
            }
            None => false,
        };
        if v.is_empty() {
            return had;
        }
        self.total += v.len() / KEPT;
        self.chunks.insert(key, v);
        for k in 0..LISTS {
            if self.mats[k].len() < self.total * 16 {
                let n = self.total.max(2 * LAID);
                self.mats[k].resize(n * 16, 0.0);
                self.insts[k].resize(n * 4, 0.0);
            }
        }
        true
    }

    /// which edit is a city record's
    fn edit_of(&self, r: &[f32]) -> Option<usize> {
        if self.edits.is_empty() {
            return None;
        }
        let (mut best, mut at) = (SAME * SAME, None);
        for i in (r[1] - SAME).floor() as i32..=(r[1] + SAME).floor() as i32 {
            for j in (r[2] - SAME).floor() as i32..=(r[2] + SAME).floor() as i32 {
                for &k in self.cells.get(&(i, j)).into_iter().flatten() {
                    let e = &self.edits[k as usize * EDIT..];
                    let d2 = (e[1] - r[1]) * (e[1] - r[1]) + (e[2] - r[2]) * (e[2] - r[2]);
                    if e[0] == r[0] && d2 <= best {
                        best = d2;
                        at = Some(k as usize);
                    }
                }
            }
        }
        at
    }

    /// a city record's kept form with its edit on it (nothing when that takes it out)
    fn as_edited(&self, r: &[f32], e: Option<usize>, out: &mut Vec<f32>) {
        let Some(k) = e else { return kept(r, out) };
        let e = &self.edits[k * EDIT..][..EDIT];
        let f = e[3] as u32;
        if f & E_HIDDEN != 0 {
            return;
        }
        let (x, y, z) = if f & E_MOVED != 0 { (e[4], e[5], e[6]) } else { (r[1], r[2], r[3]) };
        let v = (r[5] as u32 & !(e[11] as u32)) | e[12] as u32;
        kept(&[r[0], x, y, z + e[8], if f & E_TURNED != 0 { e[7] } else { r[4] }, v as f32, e[9], e[10]], out);
    }

    fn edited(&self, raw: &[f32]) -> Vec<f32> {
        let mut v = Vec::with_capacity(raw.len() / 6 * KEPT);
        for r in raw.chunks_exact(6) {
            self.as_edited(r, self.edit_of(r), &mut v);
        }
        v
    }
}

impl Default for Bins {
    fn default() -> Self {
        Self::new()
    }
}

/// viewCull.pack's 33 floats (src/render/viewCull.ts; the same as wasm/accra-gen balcony_select.rs View)
struct View {
    on: bool,
    c: [f32; 3],
    sx: f32,
    sz: f32,
    sun: bool,
    near_keep: f32,
    shadow_max: f32,
    pl: [f32; 24],
}

impl View {
    fn of(v: &[f32]) -> View {
        let mut pl = [0.0; 24];
        pl.copy_from_slice(&v[9..33]);
        View { on: v[0] > 0.0, c: [v[1], v[2], v[3]], sx: v[4], sz: v[5], sun: v[6] > 0.5, near_keep: v[7], shadow_max: v[8], pl }
    }

    fn sees(&self, x: f32, y: f32, z: f32, r: f32) -> bool {
        self.pl.chunks_exact(4).all(|p| p[0] * x + p[1] * y + p[2] * z + p[3] >= -r)
    }

    /// viewCull.keeps: in the view or near, or its shadow can fall in the view
    fn keeps(&self, x: f32, y: f32, z: f32, r: f32, h: f32) -> bool {
        if !self.on {
            return true;
        }
        let (dx, dy, dz, n) = (x - self.c[0], y - self.c[1], z - self.c[2], self.near_keep + r);
        if dx * dx + dy * dy + dz * dz < n * n || self.sees(x, y, z, r) {
            return true;
        }
        if h <= 0.0 || !self.sun {
            return false;
        }
        let (mut ox, mut oz) = (self.sx * h, self.sz * h);
        let len = ox.hypot(oz);
        if len > self.shadow_max {
            ox *= self.shadow_max / len;
            oz *= self.shadow_max / len;
        }
        self.sees(x + ox / 2.0, y - h / 2.0, z + oz / 2.0, r + len.min(self.shadow_max) / 2.0 + h / 2.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn select_by_distance_and_size() {
        let mut b = Bins::new();
        let mut props = Vec::new();
        // a wheelie at 10, 50 and 120 m east; a skip at 25 m; an AC unit (not ours)
        for x in [10.0f32, 50.0, 120.0] {
            props.extend_from_slice(&[41.0, x, 0.0, 0.0, 0.0, 0.0]);
        }
        props.extend_from_slice(&[42.0, 25.0, 0.0, 0.0, 0.0, 3.0]);
        props.extend_from_slice(&[22.0, 5.0, 5.0, 0.0, 0.0, 0.0]);
        assert!(b.set(1.0, &props));
        assert_eq!(b.total(), 4);
        let view = [0.0f32; 33];
        b.select(&view, 0.0, 1.0, 0.0, 18.0, 72.0, 1.5, 150.0, 250.0);
        // (the skip at 25 m is near: 18 x 1.5 = 27)
        // (full ones: their lids up; two shut ones beside them below)
        assert_eq!((b.count(M_FULL), b.count(MODELS + M_FULL), b.count(2 * MODELS + M_FULL), b.count(1)), (1, 1, 1, 1));
        // the matrix's place is three's (x, z, -y)
        assert_eq!(b.mats[M_FULL][12], 10.0);
        assert!(b.set(1.0, &[]));
        assert_eq!(b.total(), 0);
    }

    #[test]
    fn heading_turns_the_front() {
        // heading east (pi/2): the model's front (-Z) to three's +x
        let mut v = Vec::new();
        kept(&[41.0, 0.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2, 0.0], &mut v);
        let m = &v[4..20];
        // (column 2 is the model's z axis: -column 2 its front)
        let f = [-m[8], -m[9], -m[10]];
        assert!((f[0] - 1.0).abs() < 1e-5 && f[2].abs() < 1e-5, "{f:?}");
    }

    #[test]
    fn a_placed_bin_has_its_own_colour_and_size() {
        let mut b = Bins::new();
        // pure red (0xff0000 + 1), twice the size; a drum of the city's (variant model bits 2) beside it
        assert!(b.set_placed(-9.0, &[41.0, 3.0, 4.0, 1.0, 0.0, (EMPTY << 10) as f32, (0xff0000 + 1) as f32, 2.0, 41.0, 5.0, 4.0, 1.0, 0.0, 2.0, 0.0, 0.0]));
        assert_eq!(b.total(), 2);
        let r = &b.chunks[&(-9.0f64).to_bits()];
        assert_eq!((r[20], r[21], r[22]), (1.0, 0.0, 0.0));
        assert_eq!((r[4], r[9], r[24]), (2.0, 2.0, 2.0));
        // (its middle for the view test at its doubled height)
        assert!((r[1] - (1.0 + 1.07)).abs() < 1e-5);
        assert_eq!(r[KEPT + 3], M_DRUM as f32);
    }

    const VIEW: [f32; 33] = [0.0; 33];
    fn pick(b: &mut Bins, cx: f32) {
        b.select(&VIEW, cx, 1.0, 0.0, 18.0, 72.0, 1.5, 150.0, 250.0);
    }
    fn near_lists<const N: usize>(b: &Bins) -> [u32; N] {
        std::array::from_fn(|k| b.count(X + k))
    }

    /// one skip, drum and heap with the given bits 10-14, 5 to 8 m off; what is drawn of their rubbish and pests
    fn with(bits: u32) -> (Bins, [u32; 6]) {
        let mut b = Bins::new();
        let rec = |t: f32, x: f32, v: u32| [t, x, 0.0, 0.0, 0.0, (v | bits << 10) as f32, 0.0, 1.0];
        b.set_placed(-9.0, &[rec(T_SKIP, 5.0, 0), rec(T_BIN, 7.0, 2), rec(T_HEAP, 8.0, 0)].concat());
        pick(&mut b, 0.0);
        b.lay();
        let n = near_lists(&b);
        (b, n)
    }

    #[test]
    fn each_is_switched_alone() {
        // (fill, drum fill, skip's flies, heap's flies, litter, roaches)
        assert_eq!(with(0).1, [1, 1, 1, 1, 1, 1]);
        assert_eq!(with(1).1, [1, 1, 1, 1, 1, 1]);
        assert_eq!(with(NO_LITTER).1, [1, 1, 1, 1, 0, 1]);
        assert_eq!(with(EMPTY).1, [0, 0, 1, 1, 1, 1]);
        assert_eq!(with(NO_FLIES).1, [1, 1, 0, 0, 1, 1]);
        assert_eq!(with(NO_ROACHES).1, [1, 1, 1, 1, 1, 0]);
        assert_eq!(with(NO_LITTER | EMPTY | NO_FLIES | NO_ROACHES).1, [0; 6]);
        // (the flies over an empty one stay up; the skips and drums themselves are drawn whatever is off)
        assert_eq!(with(EMPTY).0.insts[X_FLIES][3], -1.0);
        let b = with(31).0;
        assert_eq!((b.count(M_SKIP), b.count(M_DRUM), b.count(M_HEAP)), (1, 1, 1));
    }

    #[test]
    fn an_empty_one_is_its_near_mesh_at_every_distance() {
        for x in [5.0f32, 60.0, 200.0] {
            let mut b = Bins::new();
            b.set_placed(-9.0, &[T_SKIP, x, 0.0, 0.0, 0.0, (EMPTY << 10) as f32, 0.0, 1.0]);
            pick(&mut b, 0.0);
            assert_eq!((b.count(M_SKIP), b.count(MODELS + M_SKIP), b.count(2 * MODELS + M_SKIP), b.count(X_FILL)), (1, 0, 0, 0));
        }
    }

    #[test]
    fn litter_and_roaches_are_capped() {
        let mut b = Bins::new();
        let recs: Vec<f32> = (0..40).flat_map(|k| [T_SKIP, k as f32, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0]).collect();
        b.set_placed(-9.0, &recs);
        pick(&mut b, 0.0);
        assert!(b.laid() as usize <= 2 * LAID);
        b.lay();
        assert_eq!((b.count(X_LITTER), b.count(X_ROACHES)), (LAID as u32, LAID as u32));
    }

    #[test]
    fn litter_lies_on_the_slope() {
        let mut b = Bins::new();
        // a skip facing north with its litter behind; the ground 0.1 a metre up to the north
        b.set_placed(-9.0, &[T_SKIP, 3.0, 4.0, 0.0, 0.0, (1 << 10) as f32, 0.0, 1.0]);
        pick(&mut b, 0.0);
        assert_eq!(b.laid(), 1);
        for k in 0..4 {
            b.heights[k] = 0.1 * b.points[2 * k + 1];
        }
        b.lay();
        let m = &b.mats[X_LITTER][..16];
        // (its z column's foot runs south, so the ground falls 0.1 a metre along it)
        assert!(m[10] < 0.0, "turned half round: {m:?}");
        let at = |x: f32, z: f32| (m[0] * x + m[8] * z + m[12], m[1] * x + m[9] * z + m[13], m[2] * x + m[10] * z + m[14]);
        for (x, z) in [(0.0, -1.6), (1.4, 1.3), (-1.0, -0.5)] {
            let (_, y, wz) = at(x, z);
            assert!((y - 0.1 * -wz).abs() < 0.01, "on the ground: {y} at north {}", -wz);
        }
        b.nearest(3.0, 0.4, -4.0);
        assert!(b.near[3] < 0.1 && b.near[0] < 0.5 && b.near[1].is_infinite() && b.near[2].is_infinite());
        assert_eq!((b.near[6], b.near[8]), (3.0, -4.0));
    }

    /// a home bin with the given bits 10-14, 5 m off: near meshes shut and full; its fill, flies, litter; the roaches
    #[test]
    fn a_home_bin_is_switched_as_a_dumpster_is() {
        let of = |bits: u32| {
            let mut b = Bins::new();
            b.set_placed(-9.0, &[T_BIN, 5.0, 0.0, 0.0, 0.0, (bits << 10) as f32, 0.0, 1.0]);
            pick(&mut b, 0.0);
            b.lay();
            let n: [u32; 9] = near_lists(&b);
            assert_eq!(n[..5], [0; 5], "none of the skip's, the drum's or the heap's");
            ([b.count(M_WHEELIE), b.count(M_FULL), n[6], n[7], n[8], n[5]], b)
        };
        assert_eq!(of(0).0, [0, 1, 1, 1, 1, 1]);
        assert_eq!(of(EMPTY).0, [1, 0, 0, 1, 1, 1]);
        assert_eq!(of(NO_LITTER).0, [0, 1, 1, 1, 0, 1]);
        assert_eq!(of(NO_FLIES).0, [0, 1, 1, 0, 1, 1]);
        assert_eq!(of(NO_ROACHES).0, [0, 1, 1, 1, 1, 0]);
        assert_eq!(of(NO_LITTER | EMPTY | NO_FLIES | NO_ROACHES).0, [1, 0, 0, 0, 0, 0]);
        // (its roaches on its own paths; the flies over a shut one never land)
        assert_eq!(of(0).1.insts[X_ROACHES][3], -1.0);
        assert_eq!(of(EMPTY).1.insts[X_FLIES_BIN][3], -1.0);
    }

    /// an edit with nothing changed, of a record at (x, y)
    fn edit(t: f32, x: f32, y: f32) -> [f32; EDIT] {
        let mut e = [0.0; EDIT];
        (e[0], e[1], e[2], e[10]) = (t, x, y, 1.0);
        e
    }

    #[test]
    fn the_citys_own_are_edited() {
        let mut b = Bins::new();
        let shut = ((NO_LITTER | EMPTY | NO_FLIES | NO_ROACHES) << 10) as f32;
        let props = [41.0, 10.0, 4.0, 1.0, 0.5, shut, 42.0, 10.1, 5.0, 1.0, 0.0, 3.0, 41.0, 12.0, 4.0, 1.0, 0.0, shut];
        assert!(b.set(7.0, &props));
        assert_eq!(b.total(), 3);
        // the first taken out: the skip 1 m off and the other bin stay
        let mut e = edit(41.0, 10.02, 4.0);
        e[3] = E_HIDDEN as f32;
        b.set_edits(&e);
        assert_eq!(b.total(), 2);
        // (and stays out when its chunk comes again)
        b.set(7.0, &props);
        assert_eq!(b.total(), 2);
        // moved, turned, painted, twice the size, lifted, its trash and flies on
        let mut e = edit(41.0, 10.0, 4.0);
        e[3] = (E_MOVED | E_TURNED) as f32;
        e[4..10].copy_from_slice(&[20.0, 8.0, 3.0, 0.0, 0.5, (0xff0000 + 1) as f32]);
        (e[10], e[11], e[12]) = (2.0, (31 << 10) as f32, ((NO_LITTER | NO_ROACHES) << 10) as f32);
        b.set_edits(&e);
        assert_eq!(b.total(), 3);
        let r = b.chunks[&7.0f64.to_bits()][..KEPT].to_vec();
        assert_eq!((r[3], r[16], r[17], r[18]), (M_FULL as f32, 20.0, 3.5, -8.0));
        assert_eq!((r[4], r[20], r[24], r[25] as u32), (2.0, 1.0, 2.0, NO_LITTER | NO_ROACHES));
        // none: as it was; the chunk gone: nothing left of it
        b.set_edits(&[]);
        assert_eq!(b.chunks[&7.0f64.to_bits()][16], 10.0);
        assert!(b.set(7.0, &[]));
        assert_eq!((b.total(), b.raw.len()), (0, 0));
    }

    #[test]
    fn a_ray_picks_the_first() {
        let mut b = Bins::new();
        let shut = (EMPTY << 10) as f32;
        b.set(7.0, &[41.0, 10.0, 0.0, 0.0, 0.3, shut, 42.0, 14.0, 0.0, 0.0, 0.0, 3.0]);
        let along = |b: &Bins, y: f32| b.pick(0.0, y, 0.0, 1.0, 0.0, 0.0, 150.0, 250.0);
        let p = along(&b, 0.5);
        assert!((p[0] - 9.6).abs() < 0.12, "{p:?}");
        assert_eq!((p[1], p[2], p[6], p[7]), (41.0, 10.0, shut, -1.0));
        // over the bin, at the skip behind it; over both, nothing
        assert_eq!(along(&b, 1.3)[1], 42.0);
        assert!(along(&b, 2.0).is_empty());
        // the bin taken out: the skip; the bin moved: not where it was, and where it is
        let mut e = edit(41.0, 10.0, 0.0);
        e[3] = E_HIDDEN as f32;
        b.set_edits(&e);
        assert_eq!(along(&b, 0.5)[1], 42.0);
        e[3] = E_MOVED as f32;
        e[4] = 5.0;
        b.set_edits(&e);
        let p = along(&b, 0.5);
        assert!(p[0] < 5.0);
        assert_eq!((p[2], p[7]), (10.0, 0.0), "as the city has it, with its edit");
        // too far to be drawn
        assert!(b.pick(0.0, 0.5, 0.0, 1.0, 0.0, 0.0, 3.0, 3.0).is_empty());
        assert_eq!(b.within(0.0, -5.0, 12.0, 5.0).len(), 7);
    }
}
