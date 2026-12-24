//! Advert stands, posters and signs (Kobina, 16 Dec 2026): the page's half. A stand is a record (placed in the editor,
//! a rule billboard of a road chunk's furniture, a street light's sign); here each is made once into its pieces'
//! instances, as it arrives: which pieces, where (a matrix in three's axes), how each is resized (its face's width and
//! height: "customisable so I can edit it's size to fit an image and vice versa"), which pictures its faces carry and
//! how each picture is cropped to its face. Then, on a refresh (src/render/ads/stands.ts: the camera moved, the view
//! changed, the records changed), which are drawn at which level, into a list per piece and level that the page copies
//! into its instance buffers through a view of this memory.
//!
//! Pieces (tools/ads/pack.py PIECES, ads.bin): 0 the monopole's head (face, frame, catwalk, lamps), 1 its pole, 2 the
//! beam on the pole's top that carries a head, 3 the two-faced board on its lattice mast, 4 the median lightbox, 5 the
//! chalk A-frame, 6 a street light's sign.
//!
//! Stands (STAND floats a record: kind, x, y, foot height, heading clockwise from north (the way the face looks), face
//! width and height (m, 0 its kind's own), clearance (the face's foot over the ground, m, 0 its kind's own), the
//! pictures of its faces (layers, -1 none: front, back, third), fit (0 the picture cropped to the face, 1 stretched),
//! the pole's thickness (0 its kind's own), and two spare):
//!   0 single     a head on a pole                  5 median    the lightbox on its post, a picture each side
//!   1 portrait   the same, its face upright        6 aframe    the chalk A-frame, a picture each board
//!   2 twin       two heads back to back            7 lampsign  a street light's sign, a picture each side
//!   3 three      three heads round a pole          8 legs      a head on two legs (the rule's medium billboard)
//!   4 double     the two-faced lattice board
//!
//! An instance: its matrix (16) and three vec4s: size (across scale beyond the core, up scale above the face's foot,
//! the core, the face's foot), crop (front's across and up scale of the picture's uv, the back's), picture (front
//! layer, back layer, night glow: 0 none, 1 lit by its lamps above the face, 2 lit from behind, 3 lit by its lamps below the
//! face (the lattice board's, on its walkway); and the scale below the face's foot).
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

pub const PIECES: usize = 8;
pub const LEVELS: usize = 2;
const P_HEAD: usize = 0;
const P_POLE: usize = 1;
const P_BEAM: usize = 2;
const P_DOUBLE: usize = 3;
const P_LIGHTBOX: usize = 4;
const P_AFRAME: usize = 5;
const P_LAMPSIGN: usize = 6;
/// a board's floodlight (tools/ads/pack.py floodlamp): its mount on the face's edge at its origin
const P_LAMP: usize = 7;
/// a face's lamps: one every LAMP_EVERY m of its width, two at least, six at most (src/render/ads/stands.ts
/// FACE_LIGHT_GLSL lights the face from the same places)
const LAMP_EVERY: f32 = 2.6;
/** floats a piece's constants (from ads.bin's json, the page): w, h, base, core, one-sided, face w, face h, face z
 *  (its front face's plane), radius about its middle, its middle's height, its top, small (1: the small pieces' ranges) */
pub const ARCH: usize = 12;
pub const STAND: usize = 16;
/** floats a kept instance: middle (three's axes), radius, its shadow's height, small, foot (east, north), piece, 3 spare
 *  (12); matrix (16); size, crop, picture (12) */
const KEPT: usize = 40;
const INST: usize = 12;
/** Props ids (src/render/props.ts): the rule billboards, a street light's sign (src/gen/roads.ts furnEdited) */
const T_LARGE: f32 = 12.0;
const T_MEDIUM: f32 = 13.0;
pub const T_LAMPSIGN: f32 = 44.0;
/** the light system's record (src/render/lights/records.ts REC, writeLight's layout) and its flags: lit only at night,
 *  no glow drawn at it (it is the light a board sends out, not a lamp seen) */
pub const LIGHT_REC: usize = 20;
const F_NIGHT_NO_GLOW: f32 = 17.0;
/** 4,000 K (the floods' LEDs) and 5,000 K (a lightbox's tubes) as linear rgb of luminance 1 (records.ts kelvin) */
const K4000: [f32; 3] = [1.4691, 0.9049, 0.5608];
const K5000: [f32; 3] = [1.2314, 0.9555, 0.7595];
/** the light a lit face sends into the street (its floods' light off the face, and their spill), for a 45 m2 face:
 *  candela, reach (m) beyond the face's height over the ground, how far down from level it is thrown (degrees), its
 *  cone's inner and outer half angles. Tuned by eye in the game at night, 16 Dec 2026 */
const FACE_CD: f32 = 5000.0;
const FACE_REACH: f32 = 12.0;
const FACE_DOWN: f32 = 40.0;
const FACE_CONE: [f32; 2] = [25.0, 80.0];
/** a median lightbox's light round its foot: candela, reach (m) */
const BOX_CD: f32 = 150.0;
const BOX_REACH: f32 = 5.0;
/** a knocked-down stand is left out within this of where it stood (m) */
const GONE_R: f32 = 0.6;

/** each kind's own face width, height and clearance (m), when its record gives none */
const DEF: [[f32; 3]; 9] = [
    [9.0, 5.06, 7.6],  // single (16:9, as his pictures)
    [4.8, 6.4, 6.0],   // portrait (3:4)
    [9.0, 5.06, 7.6],  // twin
    [9.0, 5.06, 8.0],  // three
    [7.6, 4.28, 4.9],  // double
    [1.19, 1.86, 1.0], // median lightbox
    [0.0, 0.0, 0.0],   // aframe: its own
    [0.75, 1.33, 3.3], // lamp sign
    [6.0, 3.38, 3.2],  // legs
];

#[derive(Clone, Copy, Default)]
struct Arch {
    w: f32,
    h: f32,
    base: f32,
    core: f32,
    one: bool,
    fw: f32,
    fh: f32,
    fz: f32,
    r: f32,
    mid: f32,
    top: f32,
    small: bool,
}

fn hash(a: u32) -> u32 {
    let mut x = a.wrapping_mul(0x9E37_79B9) ^ 0x85EB_CA6B;
    x ^= x >> 16;
    x = x.wrapping_mul(0x7FEB_352D);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846C_A68B);
    x ^ (x >> 16)
}

#[wasm_bindgen]
pub struct Ads {
    arch: [Arch; PIECES],
    /** each picture's own width over height, by layer */
    aspect: Vec<f32>,
    /** the pictures the rule billboards take, and the street lights' signs when theirs is gone */
    boards: Vec<f32>,
    groups: HashMap<u64, Vec<f32>>,
    /** each group's stands as they came (STAND floats each), for `loose` */
    raw: HashMap<u64, Vec<f32>>,
    gone: Vec<f32>,
    total: usize,
    mats: Vec<Vec<f32>>,
    insts: Vec<Vec<f32>>,
    counts: Vec<u32>,
}

/// a piece's instance: where (the foot, heading, a lift and an offset in the stand's own frame, the pole's thickness)
#[derive(Clone, Copy)]
struct Put {
    x: f32,
    y: f32,
    z: f32,
    h: f32,
    off: [f32; 3],
    sxz: f32,
}

#[wasm_bindgen]
impl Ads {
    /// `arch`: ARCH floats a piece (PIECES of them); `aspect`: each picture's width over height; `boards`: the layers
    /// the rule billboards choose among
    #[wasm_bindgen(constructor)]
    pub fn new(arch: &[f32], aspect: &[f32], boards: &[f32]) -> Ads {
        let mut a = [Arch::default(); PIECES];
        for (k, c) in arch.chunks_exact(ARCH).take(PIECES).enumerate() {
            a[k] = Arch { w: c[0], h: c[1], base: c[2], core: c[3], one: c[4] > 0.5, fw: c[5], fh: c[6], fz: c[7], r: c[8], mid: c[9], top: c[10], small: c[11] > 0.5 };
        }
        Ads {
            arch: a,
            aspect: aspect.to_vec(),
            boards: boards.to_vec(),
            groups: HashMap::new(),
            raw: HashMap::new(),
            gone: Vec::new(),
            total: 0,
            mats: vec![Vec::new(); PIECES * LEVELS],
            insts: vec![Vec::new(); PIECES * LEVELS],
            counts: vec![0; PIECES * LEVELS],
        }
    }

    /// a road chunk's furniture (Props.set's array: type, x, y, z, heading, variant): its rule billboards and street
    /// lights' signs made into stands, kept under the chunk's key; an empty one takes the chunk out. True when it had or
    /// has any (a refresh is due)
    pub fn set(&mut self, key: f64, props: &[f32]) -> bool {
        let mut recs = Vec::new();
        for r in props.chunks_exact(6) {
            let (x, y, z, h, v) = (r[1], r[2], r[3], r[4], r[5]);
            let seed = hash((x * 10.0) as i32 as u32 ^ ((y * 10.0) as i32 as u32).wrapping_mul(73_856_093));
            let pick = |s: u32| -> f32 { if self.boards.is_empty() { -1.0 } else { self.boards[(s as usize) % self.boards.len()] } };
            if r[0] == T_LARGE {
                // the rule's large billboard: six in ten a head on its pole, the rest the two-faced lattice board
                let kind = if seed % 10 < 6 { 0.0 } else { 4.0 };
                recs.extend_from_slice(&[kind, x, y, z, h, 0.0, 0.0, 0.0, pick(seed >> 4), pick(seed >> 12), -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
            } else if r[0] == T_MEDIUM {
                // the medium one on its two legs 4 m apart (as the game's collision has it: src/gen/collide.ts)
                recs.extend_from_slice(&[8.0, x, y, z, h, 0.0, 0.0, 0.0, pick(seed >> 4), -1.0, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
            } else if r[0] == T_LAMPSIGN {
                // a street light's sign: its picture and size in the variant (picture | width dm << 8 | height dm << 16),
                // hung beside the pole across the way its arm reaches (its heading)
                let v = v as u32;
                let layer = (v & 255) as f32;
                let (w, hh) = (((v >> 8) & 255) as f32 / 10.0, ((v >> 16) & 255) as f32 / 10.0);
                recs.extend_from_slice(&[7.0, x, y, z, h, w, hh, 0.0, layer, layer, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
            }
        }
        self.put(key, &recs)
    }

    /// stands of their own (placed in the editor, and this game's own runs), STAND floats each, all of a group each time
    pub fn set_stands(&mut self, key: f64, recs: &[f32]) -> bool {
        self.put(key, recs)
    }

    /// the stand that stood within GONE_R of (east, north), made with its foot at the origin and facing north (heading
    /// 0), for the game's loose body of it to carry (src/render/ads/stands.ts debris): per piece its number, matrix (16)
    /// and instance (INST); empty when none stood there. Called once a knocked-down stand, never a frame.
    pub fn loose(&self, x: f32, y: f32) -> Vec<f32> {
        let mut best: Option<&[f32]> = None;
        let mut bd = GONE_R * GONE_R;
        for recs in self.raw.values() {
            for r in recs.chunks_exact(STAND) {
                let d = (r[1] - x).powi(2) + (r[2] - y).powi(2);
                if d < bd {
                    bd = d;
                    best = Some(r);
                }
            }
        }
        let Some(r) = best else { return Vec::new() };
        let mut at = [0.0f32; STAND];
        at.copy_from_slice(r);
        at[1] = 0.0;
        at[2] = 0.0;
        at[3] = 0.0;
        at[4] = 0.0;
        let mut v = Vec::new();
        self.stand(&at, &mut v);
        let mut out = Vec::with_capacity(v.len() / KEPT * (1 + 16 + INST));
        for p in v.chunks_exact(KEPT) {
            out.push(p[8]);
            out.extend_from_slice(&p[12..KEPT]);
        }
        out
    }

    /// the lights a group's lit stands send into the street at night (Kobina, 16 Dec 2026: "are they real lights? why is
    /// the light not affect the surroundings"), LIGHT_REC floats each for src/render/lights: a board's face, lit by its
    /// floods (drawn on the face itself in its shader, FACE_LIGHT_GLSL), throws its light forward and down from in
    /// front of it, onto the ground, the pole, cars, people and trees there, and not back onto its own face (its cone
    /// looks away from it); a lightbox lights the ground and the rail round its foot. Stands knocked down: none. Made
    /// when the group changes (or what was knocked down), never a frame.
    pub fn lights(&self, key: f64) -> Vec<f32> {
        let mut out = Vec::new();
        let Some(recs) = self.raw.get(&key.to_bits()) else { return out };
        for r in recs.chunks_exact(STAND) {
            let (x, y) = (r[1], r[2]);
            if self.gone.chunks_exact(2).any(|g| (g[0] - x).powi(2) + (g[1] - y).powi(2) < GONE_R * GONE_R) {
                continue;
            }
            let kind = r[0] as usize;
            if kind > 8 {
                continue;
            }
            let d = DEF[kind];
            let w = if r[5] > 0.0 { r[5] } else { d[0] };
            let hh = if r[6] > 0.0 { r[6] } else { d[1] };
            let clear = if r[7] > 0.0 { r[7] } else { d[2] };
            let h = r[4];
            let at = |off: [f32; 3], hd: f32| Put { x, y, z: r[3], h: hd, off, sxz: 1.0 };
            let face = |out: &mut Vec<f32>, p: &Put| {
                let area = (w * hh / 45.0).clamp(0.1, 3.0);
                let (o, _) = Self::world(p);
                let (sh, ch) = p.h.sin_cos();
                let (sd, cd) = FACE_DOWN.to_radians().sin_cos();
                let rad = 0.5 * (w * hh).sqrt();
                light(out, o, [sh * cd, -sd, -ch * cd], clear + hh + FACE_REACH, FACE_CONE, K4000, FACE_CD * area, rad);
            };
            match kind {
                0 | 1 | 2 | 3 | 8 => {
                    let hd = &self.arch[P_HEAD];
                    let lift = clear - hd.base;
                    let heads: &[f32] = match kind {
                        2 => &[0.0, std::f32::consts::PI],
                        3 => &[0.0, 2.0 * std::f32::consts::FRAC_PI_3, 4.0 * std::f32::consts::FRAC_PI_3],
                        _ => &[0.0],
                    };
                    let push = if kind == 3 { (w * 0.2887 + 0.2).max(0.0) } else { 0.0 };
                    for &turn in heads {
                        face(&mut out, &at([0.0, lift + hd.base + hh * 0.5, -push + hd.fz - 0.6], h + turn));
                    }
                }
                4 => {
                    let a = &self.arch[P_DOUBLE];
                    for turn in [0.0, std::f32::consts::PI] {
                        face(&mut out, &at([0.0, clear + hh * 0.5, a.fz - 0.6], h + turn));
                    }
                }
                5 => {
                    let (o, _) = Self::world(&at([0.0, clear + hh * 0.5, 0.0], h));
                    light(&mut out, o, [0.0, 0.0, 0.0], BOX_REACH, [0.0, 0.0], K5000, BOX_CD, 0.4);
                }
                _ => {}
            }
        }
        out
    }

    /// where furniture the game knocked down stood (east, north pairs): stands there are left out
    pub fn set_gone(&mut self, xy: &[f32]) {
        self.gone = xy.to_vec();
    }

    fn put(&mut self, key: f64, recs: &[f32]) -> bool {
        let mut v = Vec::new();
        for r in recs.chunks_exact(STAND) {
            self.stand(r, &mut v);
        }
        if recs.is_empty() {
            self.raw.remove(&key.to_bits());
        } else {
            self.raw.insert(key.to_bits(), recs.to_vec());
        }
        let had = match self.groups.remove(&key.to_bits()) {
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
        self.groups.insert(key.to_bits(), v);
        // (room for every instance in every list, so select never allocates)
        for k in 0..PIECES * LEVELS {
            if self.mats[k].len() < self.total * 16 {
                self.mats[k].resize(self.total * 16, 0.0);
                self.insts[k].resize(self.total * INST, 0.0);
            }
        }
        true
    }

    /// which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the big pieces' near
    /// and far reach, the small ones' (m). Each list `level * PIECES + piece`
    #[allow(clippy::too_many_arguments)]
    pub fn select(&mut self, view: &[f32], cx: f32, cy: f32, cz: f32, near: f32, far: f32, near_small: f32, far_small: f32) {
        let vw = View::of(view);
        let (n2, f2, ns2, fs2) = (near * near, far * far, near_small * near_small, far_small * far_small);
        self.counts.iter_mut().for_each(|c| *c = 0);
        let gone = &self.gone;
        for recs in self.groups.values() {
            for r in recs.chunks_exact(KEPT) {
                let (dx, dy, dz) = (r[0] - cx, r[1] - cy, r[2] - cz);
                let d2 = dx * dx + dy * dy + dz * dz;
                let small = r[5] > 0.5;
                let (a2, b2) = if small { (ns2, fs2) } else { (n2, f2) };
                if d2 > b2 || !vw.keeps(r[0], r[1], r[2], r[3], r[4]) {
                    continue;
                }
                if !gone.is_empty() && gone.chunks_exact(2).any(|g| (g[0] - r[6]).powi(2) + (g[1] - r[7]).powi(2) < GONE_R * GONE_R) {
                    continue;
                }
                let level = if d2 < a2 { 0 } else { 1 };
                let k = level * PIECES + r[8] as usize;
                let i = self.counts[k] as usize;
                self.mats[k][i * 16..i * 16 + 16].copy_from_slice(&r[12..28]);
                self.insts[k][i * INST..i * INST + INST].copy_from_slice(&r[28..40]);
                self.counts[k] += 1;
            }
        }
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
    /// pieces held
    pub fn total(&self) -> u32 {
        self.total as u32
    }
}

impl Ads {
    /// a picture's crop on a face of `fw` x `fh` m: the scale of its uv across and up about the middle (`fit` 1 or no
    /// picture: none)
    fn crop(&self, layer: f32, fw: f32, fh: f32, fit: bool) -> (f32, f32) {
        if fit || layer < 0.0 || fw <= 0.0 || fh <= 0.0 {
            return (1.0, 1.0);
        }
        let a = self.aspect.get(layer as usize).copied().unwrap_or(1.0);
        let f = fw / fh;
        if a > f { (f / a, 1.0) } else { (1.0, a / f) }
    }

    /// where a Put's offset is in the world (three's axes), and its turn's sine and cosine as piece() takes them
    fn world(at: &Put) -> ([f32; 3], (f32, f32)) {
        let (s, c) = at.h.sin_cos();
        let (c0, s0) = (c, -s);
        let [ox, oy, oz] = at.off;
        ([at.x + c0 * ox + s0 * oz, at.z + oy, -at.y + -s0 * ox + c0 * oz], (c0, s0))
    }

    /// a piece's instance appended to `out`: `kx` the scale across beyond its core, `ky` up above its face's foot, `kb`
    /// below it; its pictures (front, back) and the stand's fit
    #[allow(clippy::too_many_arguments)]
    fn piece(&self, p: usize, at: &Put, kx: f32, ky: f32, kb: f32, pics: [f32; 2], fit: bool, glow: f32, foot: [f32; 2], out: &mut Vec<f32>) {
        let a = &self.arch[p];
        let (s, c) = at.h.sin_cos();
        // (turned by -h about three's y: the model's front (-Z) to the heading; three's x east, z south)
        let (c0, s0) = (c, -s);
        // the piece's origin: the foot plus its offset in the stand's frame (x across, y up, z ahead is -z)
        let [ox, oy, oz] = at.off;
        let px = at.x + c0 * ox + s0 * oz;
        let pz = -at.y + -s0 * ox + c0 * oz;
        let py = at.z + oy;
        // its middle and reach for the view test, as resized
        let wide = (a.w * kx).max(a.r);
        let mid = a.mid * if p == P_POLE { ky } else { 1.0 } + oy;
        let r = (a.r.max(wide * 0.5)).max((a.top * ky.max(kb)) * 0.5);
        out.extend_from_slice(&[px, at.z + mid, pz, r, a.top * ky.max(kb) + oy, if a.small { 1.0 } else { 0.0 }, foot[0], foot[1], p as f32, 0.0, 0.0, 0.0]);
        let (sx, sz) = (at.sxz, at.sxz);
        out.extend_from_slice(&[c0 * sx, 0.0, -s0 * sx, 0.0, 0.0, 1.0, 0.0, 0.0, s0 * sz, 0.0, c0 * sz, 0.0, px, py, pz, 1.0]);
        let (fw, fh) = (a.fw * if a.one { kx } else { kx.max(1e-3) }, a.fh * ky);
        let (cx0, cy0) = self.crop(pics[0], fw, fh, fit);
        let (cx1, cy1) = self.crop(pics[1], fw, fh, fit);
        out.extend_from_slice(&[kx, ky, a.core, a.base, cx0, cy0, cx1, cy1, pics[0], pics[1], glow, kb]);
    }

    /// a face's floodlights: `w` its width, `edge` where the middle of its lit edge is put (the face's heading, its
    /// offset in the stand's frame), `up` 1 over the face's top, -1 under its foot
    fn lamps(&self, w: f32, edge: &Put, up: f32, foot: [f32; 2], out: &mut Vec<f32>) {
        let n = (w / LAMP_EVERY + 0.5).floor().clamp(2.0, 6.0);
        for i in 0..n as usize {
            let x = w * 0.5 - (i as f32 + 0.5) * w / n;
            let at = Put { off: [edge.off[0] + x, edge.off[1], edge.off[2]], ..*edge };
            self.piece(P_LAMP, &at, 1.0, up, 1.0, [-1.0, -1.0], false, 0.0, foot, out);
        }
    }

    /// a stand made into its pieces
    fn stand(&self, r: &[f32], out: &mut Vec<f32>) {
        let kind = r[0] as usize;
        if kind > 8 {
            return;
        }
        let d = DEF[kind];
        let (x, y, z, h) = (r[1], r[2], r[3], r[4]);
        let w = if r[5] > 0.0 { r[5] } else { d[0] };
        let hh = if r[6] > 0.0 { r[6] } else { d[1] };
        let clear = if r[7] > 0.0 { r[7] } else { d[2] };
        let pics = [r[8], r[9], r[10]];
        let fit = r[11] > 0.5;
        let thick = r[12];
        let foot = [x, y];
        let at = |off: [f32; 3], hd: f32, sxz: f32| Put { x, y, z, h: hd, off, sxz };
        // a head's across scale (its core 0: the face spans it), up scale; the beam's across scale beyond its core
        let hd = &self.arch[P_HEAD];
        let bm = &self.arch[P_BEAM];
        let pl = &self.arch[P_POLE];
        let head_k = |w: f32, hh: f32| (w / hd.w, hh / hd.h);
        let beam_k = |w: f32| ((w * 0.5 - bm.core) / (bm.w * 0.5 - bm.core)).max(0.05);
        // (the pole reaches as far over the face's foot as his did, 2.1 m: the beam on its top)
        let pole_ky = |clear: f32| (clear + (pl.h - hd.base)) / pl.h;
        let lift = clear - hd.base;
        match kind {
            0 | 1 | 2 | 3 | 8 => {
                let (kx, ky) = head_k(w, hh);
                let bk = beam_k(w);
                let heads: &[f32] = match kind {
                    2 => &[0.0, std::f32::consts::PI],
                    3 => &[0.0, 2.0 * std::f32::consts::FRAC_PI_3, 4.0 * std::f32::consts::FRAC_PI_3],
                    _ => &[0.0],
                };
                // three round a pole: each pushed out along its front so the faces meet at their edges (the triangle's
                // inradius, w / (2 sqrt 3), and 0.2 m for the head's own depth to its face: seen from above, 16 Dec 2026)
                let push = if kind == 3 { (w * 0.2887 + 0.2).max(0.0) } else { 0.0 };
                for (i, &turn) in heads.iter().enumerate() {
                    let pic = [pics[i.min(2)], -1.0];
                    self.piece(P_HEAD, &at([0.0, lift, -push], h + turn, 1.0), kx, ky, 1.0, pic, fit, 1.0, foot, out);
                    // (its lamps over the face's top edge)
                    self.lamps(w, &at([0.0, lift + hd.base + hh, -push + hd.fz], h + turn, 1.0), 1.0, foot, out);
                    self.piece(P_BEAM, &at([0.0, lift, -push], h + turn, 1.0), bk, 1.0, 1.0, [-1.0, -1.0], fit, 0.0, foot, out);
                }
                let pk = pole_ky(clear);
                if kind == 8 {
                    // two legs under the face's thirds, thinner than his mast
                    let t = if thick > 0.0 { thick } else { 0.45 };
                    for sx in [-1.0f32, 1.0] {
                        self.piece(P_POLE, &at([sx * w / 3.0, 0.0, 0.0], h, t), 1.0, pk, 1.0, [-1.0, -1.0], fit, 0.0, foot, out);
                    }
                } else {
                    let t = if thick > 0.0 { thick } else if kind == 3 { 1.5 } else if kind == 1 { 0.85 } else { 1.0 };
                    self.piece(P_POLE, &at([0.0, 0.0, 0.0], h, t), 1.0, pk, 1.0, [-1.0, -1.0], fit, 0.0, foot, out);
                }
            }
            4 => {
                let a = &self.arch[P_DOUBLE];
                let kx = ((w * 0.5 - a.core) / (a.w * 0.5 - a.core)).max(0.05);
                self.piece(P_DOUBLE, &at([0.0, 0.0, 0.0], h, 1.0), kx, hh / a.h, clear / a.base, [pics[0], pics[1]], fit, 3.0, foot, out);
                // (its lamps on the walkway under each face, upside down)
                for turn in [0.0, std::f32::consts::PI] {
                    self.lamps(w, &at([0.0, clear, a.fz], h + turn, 1.0), -1.0, foot, out);
                }
            }
            5 => {
                let a = &self.arch[P_LIGHTBOX];
                let kx = ((w * 0.5 - a.core) / (a.w * 0.5 - a.core)).max(0.05);
                let back = if pics[1] >= 0.0 { pics[1] } else { pics[0] };
                self.piece(P_LIGHTBOX, &at([0.0, 0.0, 0.0], h, 1.0), kx, hh / a.h, clear / a.base, [pics[0], back], fit, 2.0, foot, out);
            }
            6 => {
                let a = &self.arch[P_AFRAME];
                let (kx, ky) = (if r[5] > 0.0 { w / a.w } else { 1.0 }, if r[6] > 0.0 { hh / a.h } else { 1.0 });
                let back = if pics[1] >= 0.0 { pics[1] } else { pics[0] };
                self.piece(P_AFRAME, &at([0.0, 0.0, 0.0], h, 1.0), kx, ky, ky, [pics[0], back], fit, 0.0, foot, out);
            }
            7 => {
                let a = &self.arch[P_LAMPSIGN];
                // (the record's heading is its lamp's arm: the panel reaches that way, its faces across it)
                let back = if pics[1] >= 0.0 { pics[1] } else { pics[0] };
                self.piece(P_LAMPSIGN, &at([0.0, clear - a.base, 0.0], h - std::f32::consts::FRAC_PI_2, 1.0), w / a.w, hh / a.h, 1.0, [pics[0], back], fit, 0.0, foot, out);
            }
            _ => {}
        }
    }
}

/// a light's record (src/render/lights/records.ts writeLight): `dir` zero for one all round; `cone` its inner and outer
/// half angles (degrees)
#[allow(clippy::too_many_arguments)]
fn light(out: &mut Vec<f32>, p: [f32; 3], dir: [f32; 3], range: f32, cone: [f32; 2], rgb: [f32; 3], cd: f32, radius: f32) {
    let spot = dir != [0.0, 0.0, 0.0];
    let (outer, inner) = if spot { (cone[1].to_radians().cos(), cone[0].min(cone[1] - 0.5).to_radians().cos()) } else { (-2.0, 1.0) };
    out.extend_from_slice(&[
        p[0], p[1], p[2], range, dir[0], dir[1], dir[2], outer, rgb[0] * cd, rgb[1] * cd, rgb[2] * cd, inner, radius, 0.0,
        F_NIGHT_NO_GLOW, 0.0, 0.0, 0.0, 0.0, 0.0,
    ]);
}

/// viewCull.pack's 33 floats (src/render/viewCull.ts; the same as wasm/accra-bins View)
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

    fn ads() -> Ads {
        // (the pieces roughly as pack.py writes them)
        let mut a = Vec::new();
        a.extend_from_slice(&[10.77, 3.45, 8.63, 0.0, 0.0, 10.77, 3.45, -0.6, 6.0, 9.5, 12.1, 0.0]); // head
        a.extend_from_slice(&[1.0, 10.74, 0.0, 99.0, 0.0, 1.0, 10.74, 0.0, 1.0, 5.4, 10.74, 0.0]); // pole
        a.extend_from_slice(&[10.77, 3.45, 8.63, 0.8, 0.0, 10.77, 3.45, 0.0, 5.0, 10.6, 10.8, 0.0]); // beam
        a.extend_from_slice(&[7.12, 2.53, 4.9, 0.6, 0.0, 7.12, 2.53, -0.75, 4.5, 4.0, 7.4, 0.0]); // double
        a.extend_from_slice(&[1.19, 1.86, 0.89, 0.06, 0.0, 1.19, 1.86, -0.1, 1.5, 1.4, 2.9, 1.0]); // lightbox
        a.extend_from_slice(&[0.45, 1.05, 0.0, 0.0, 0.0, 0.45, 0.8, -0.2, 0.7, 0.5, 1.05, 1.0]); // aframe
        a.extend_from_slice(&[0.75, 1.33, 3.3, 0.16, 1.0, 0.75, 1.33, 0.0, 1.0, 4.0, 4.7, 1.0]); // lamp sign
        a.extend_from_slice(&[0.44, 0.55, 0.0, 0.0, 0.0, 0.44, 0.55, 0.0, 0.8, 0.3, 0.55, 0.0]); // floodlamp
        Ads::new(&a, &[16.0 / 9.0, 0.75, 9.0 / 16.0], &[0.0])
    }

    #[test]
    fn a_loose_stand_is_the_one_that_stood_there_at_the_origin() {
        let mut a = ads();
        // (a rule's medium billboard: its picture chosen by where it stands)
        let p = [13.0f32, 120.0, -40.0, 7.0, 1.2, 0.0];
        a.set(1.0, &p);
        assert!(a.loose(500.0, 500.0).is_empty());
        let l = a.loose(120.3, -40.2);
        let n = 1 + 16 + INST;
        assert_eq!(l.len(), 6 * n); // its head, beam, two legs and its two lamps (6 m: two)
        // (at the origin, unturned: the head's matrix is the identity's turn, its foot at x 0, z 0)
        assert!((l[1] - 1.0).abs() < 1e-6 && l[13].abs() < 1e-6 && l[15].abs() < 1e-6);
        // (its picture is the one the standing one shows)
        let kept = a.groups.values().next().unwrap();
        assert_eq!(l[1 + 16 + 8], kept[28 + 8]);
        a.set(1.0, &[]);
        assert!(a.loose(120.3, -40.2).is_empty());
    }

    #[test]
    fn a_lit_face_throws_its_light_forward_and_down_and_a_knocked_down_one_none() {
        let mut a = ads();
        let mut r = [0.0f32; STAND];
        r[1] = 100.0;
        r[2] = 50.0;
        r[3] = 2.0;
        r[8] = 0.0;
        r[9] = -1.0;
        r[10] = -1.0;
        a.set_stands(-1.0, &r);
        let l = a.lights(-1.0);
        assert_eq!(l.len(), LIGHT_REC);
        // (facing north: in front of the face is -z in three's axes; at the face's middle height, 7.6 + 5.06 / 2 up)
        assert!((l[0] - 100.0).abs() < 1e-3 && (l[1] - (2.0 + 7.6 + 2.53)).abs() < 1e-3 && l[2] < -50.0, "{l:?}");
        assert!(l[5] < -0.5 && l[6] < -0.5 && l[4].abs() < 1e-5, "{l:?}");
        a.set_gone(&[100.2, 50.1]);
        assert!(a.lights(-1.0).is_empty());
    }

    #[test]
    fn a_single_is_a_head_a_beam_and_a_pole() {
        let mut a = ads();
        let mut r = [0.0f32; STAND];
        r[1] = 100.0;
        r[8] = 0.0;
        r[9] = -1.0;
        r[10] = -1.0;
        assert!(a.set_stands(-1.0, &r));
        assert_eq!(a.total(), 6);
        a.select(&[0.0; 33], 100.0, 2.0, 0.0, 200.0, 1500.0, 40.0, 200.0);
        assert_eq!((a.count(P_HEAD), a.count(P_BEAM), a.count(P_POLE), a.count(P_LAMP)), (1, 1, 1, 3));
        // its three lamps (9 m: one every 3 m) on the face's top edge (7.6 m + 5.06 m up), on its plane, across it
        let m = &a.mats[P_LAMP];
        let xs: Vec<f32> = (0..3).map(|i| m[i * 16 + 12]).collect();
        for i in 0..3 {
            assert!((m[i * 16 + 13] - (7.6 + 5.06)).abs() < 1e-3 && (m[i * 16 + 14] + 0.6).abs() < 1e-3, "{m:?}");
        }
        let mut xs = xs;
        xs.sort_by(|a, b| a.partial_cmp(b).unwrap());
        assert!((xs[0] - 97.0).abs() < 1e-3 && (xs[1] - 100.0).abs() < 1e-3 && (xs[2] - 103.0).abs() < 1e-3, "{xs:?}");
        // the head's size: 9 m over his 10.77, 5.06 over 3.45; lifted to a 7.6 m clearance
        let s = &a.insts[P_HEAD][0..12];
        assert!((s[0] - 9.0 / 10.77).abs() < 1e-4 && (s[1] - 5.06 / 3.45).abs() < 1e-4, "{s:?}");
        assert!((a.mats[P_HEAD][13] - (7.6 - 8.63)).abs() < 1e-4);
        // a 16:9 picture on a 16:9 face: no crop
        assert!((s[4] - 1.0).abs() < 1e-2 && (s[5] - 1.0).abs() < 1e-2, "{s:?}");
    }

    #[test]
    fn a_picture_is_cropped_to_its_face() {
        let a = ads();
        // a 3:4 picture on a 16:9 face: its uv kept 0.42 of the way up, all of the way across
        let (u, v) = a.crop(1.0, 16.0, 9.0, false);
        assert!((u - 1.0).abs() < 1e-5 && (v - 0.75 / (16.0 / 9.0)).abs() < 1e-5);
        assert_eq!(a.crop(1.0, 16.0, 9.0, true), (1.0, 1.0));
    }

    #[test]
    fn three_heads_round_one_pole() {
        let mut a = ads();
        let mut r = [0.0f32; STAND];
        r[0] = 3.0;
        r[8] = 0.0;
        r[9] = 1.0;
        r[10] = 2.0;
        a.set_stands(-1.0, &r);
        a.select(&[0.0; 33], 0.0, 2.0, 0.0, 200.0, 1500.0, 40.0, 200.0);
        assert_eq!((a.count(P_HEAD), a.count(P_BEAM), a.count(P_POLE)), (3, 3, 1));
        // each its own picture
        assert_eq!((a.insts[P_HEAD][8], a.insts[P_HEAD][INST + 8], a.insts[P_HEAD][2 * INST + 8]), (0.0, 1.0, 2.0));
        // and pushed out from the pole: each head 9 x 0.2887 + 0.2 m from it
        let m = &a.mats[P_HEAD][0..16];
        let d = (m[12] * m[12] + m[14] * m[14]).sqrt();
        assert!((d - (9.0 * 0.2887 + 0.2)).abs() < 1e-3, "{d}");
    }

    #[test]
    fn the_rule_billboards_and_lamp_signs_from_a_chunk() {
        let mut a = ads();
        // a medium billboard (two legs), a lamp's sign (picture 2, 0.8 x 1.4 m), a stop sign (not ours)
        let v = (2 | (8 << 8) | (14 << 16)) as f32;
        let props = [13.0, 5.0, 5.0, 0.0, 0.0, 0.0, 44.0, 20.0, 0.0, 0.0, 1.0, v, 6.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        assert!(a.set(7.0, &props));
        a.select(&[0.0; 33], 0.0, 2.0, 0.0, 200.0, 1500.0, 40.0, 200.0);
        assert_eq!((a.count(P_HEAD), a.count(P_POLE), a.count(P_LAMPSIGN)), (1, 2, 1));
        let s = &a.insts[P_LAMPSIGN][0..12];
        assert!((s[0] - 0.8 / 0.75).abs() < 1e-4 && (s[1] - 1.4 / 1.33).abs() < 1e-4 && s[8] == 2.0 && s[9] == 2.0, "{s:?}");
        // knocked down: left out
        a.set_gone(&[5.0, 5.0]);
        a.select(&[0.0; 33], 0.0, 2.0, 0.0, 200.0, 1500.0, 40.0, 200.0);
        assert_eq!((a.count(P_HEAD), a.count(P_LAMPSIGN)), (0, 1));
        assert!(a.set(7.0, &[]));
        assert_eq!(a.total(), 0);
    }

    #[test]
    fn heading_turns_the_front() {
        let mut a = ads();
        let mut r = [0.0f32; STAND];
        r[0] = 5.0;
        r[4] = std::f32::consts::FRAC_PI_2;
        a.set_stands(-1.0, &r);
        a.select(&[0.0; 33], 0.0, 2.0, 0.0, 200.0, 1500.0, 40.0, 200.0);
        let m = &a.mats[P_LIGHTBOX][0..16];
        let f = [-m[8], -m[9], -m[10]];
        assert!((f[0] - 1.0).abs() < 1e-5 && f[2].abs() < 1e-5, "{f:?}");
    }
}
