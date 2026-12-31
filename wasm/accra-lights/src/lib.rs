//! Local lights for Accra Flight (the light system, 9-10 Dec 2026): which of the city's lights light this frame, and
//! where on the screen each can reach, so every lit material evaluates only the few that touch its pixel.
//!
//! Lights are records of `REC` floats in world space (three's axes). Static ones (street lamps, signals, lobby spill,
//! placed lights) live here for as long as their owner (a chunk, a junction, the editor's set) is loaded, in a hash grid
//! of `CELL` m cells; moving ones (vehicles' lamps) are written every frame into the dynamic buffer (lamps.rs).
//!
//! Once a frame (`frame`, on the main thread: the frame needs the answer now, and it is a few hundred records at most):
//!   1. the grid cells within the preset's radius of the camera are walked (each bucket once a frame, by a stamp), and
//!      every light whose sphere is in front of the camera and on screen is scored by how much of the view it can
//!      light (its brightness times the share of the view its sphere takes);
//!   2. the `cap` best are kept (an O(n) selection, nothing allocated), sorted by depth, turned into view space;
//!   3. depth bins (`NZ`, logarithmic) take the first and last light whose depth range reaches them, and screen tiles
//!      (`TX` x `TY`) a bit for every light whose projected sphere covers them;
//!   4. all of it is written as the shader's uniform block (std140) in `out`, which the page uploads whole.
//! The shader (src/render/lights/glsl.ts) finds its tile and its depth bin, ANDs the tile's bits with the bin's range,
//! and walks the set bits. So a pixel's cost is the lights that can reach it, and the frame's is bounded by `cap`
//! whatever the size of the city.

use std::collections::HashMap;
use wasm_bindgen::prelude::*;

pub mod fittings;
pub mod lamps;
pub mod placed;
mod shadows;
pub mod street;

use placed::EXT;

/// floats a light record (src/render/lights/records.ts keeps the same layout):
///   0-2 position, 3 range (m: the light is nothing beyond it)
///   4-6 the way it shines (unit; zero: all round), 7 cosine of the cone's outer edge (a head lamp: tan of its aim)
///   8-10 colour times intensity (linear, candela), 11 cosine of the cone's inner edge (a head lamp: 1 / tan(spread))
///   12 the source's radius (m), 13 a head lamp: 1 / tan(vertical spread), else 0
///   14 flags (F_*), 15 how far from the camera it is used at most (m; 0: the preset's radius)
///   16-19 a signal's lens (F_SIGNAL): its approach's cycle, when its green begins, the green's length (s, on the
///   signals' clock), and which lens (1 red, 2 amber, 3 green): lit only while the signal shows it; a head lamp (F_HEADLAMP)
///   that is a vehicle's two lamps as one light: 16 their half spacing (m), where the coronas draw each; any other lamp:
///   16 how far above it a floor stops its light (m), else 0
pub const REC: usize = 20;
pub const F_NIGHT: u32 = 1;
pub const F_HEADLAMP: u32 = 2;
pub const F_SIGNAL: u32 = 4;
/// its lens glows seen from the side too (a street lamp's: the coronas, src/render/lights/coronas.ts)
pub const F_SIDE_GLOW: u32 = 8;
/// no glow at the lamp (a placed light's glow turned off; read by the coronas only)
pub const F_NO_GLOW: u32 = 16;
/// a vehicle's tail lamps (a moving light: both lamps as one, its source as wide as the vehicle's back): what a head
/// lamp behind it stops at (`stop_beams`)
pub const F_TAIL: u32 = 32;
/// how far past the back of the vehicle ahead a head lamp still reaches (m): the light on its boot and bumper, fading
const STOP_PAST: f32 = 4.0;
/// lights in the block at most (four 32-bit words of bits a tile)
pub const MAX_OUT: usize = 128;
pub const TX: usize = 16;
pub const TY: usize = 9;
pub const TILES: usize = TX * TY;
pub const NZ: usize = 64;
/// the depth bins cover this range of view depth (m), logarithmically
const Z0: f32 = 0.25;
const Z1: f32 = 2048.0;
/// the block's layout in 32-bit words (std140): head (4 vec4), depth bins (NZ words in NZ/4 uvec4), tiles (uvec4
/// each), lights (4 vec4 each)
pub const O_Z: usize = 16;
pub const O_TILE: usize = O_Z + NZ;
pub const O_LIGHT: usize = O_TILE + TILES * 4;
/// then the head lamps nearest the eye, for what sends light back where it came from (`retro_lamps`: road signs' sheeting,
/// the glass beads in lane paint; 26 Dec 2026): RETRO of them, 3 vec4 each, how many in the head's word 10
pub const O_RETRO: usize = O_LIGHT + MAX_OUT * 16;
pub const RETRO: usize = 4;
pub const WORDS: usize = O_RETRO + RETRO * 12;
/// then, for a page that has the shapes on (`set_shapes`), two vec4 a light: its long axis (view space) and half its length;
/// its stop plane (view space, lit where n.p >= w). The game's shaders do not declare them
pub const O_EXT: usize = WORDS;
/// (and after them the rooms near the eye with their bounced light, written on the page: src/render/lights/bounce.ts)
pub const WORDS_ALL: usize = O_EXT + MAX_OUT * 8 + 4 + 8 * 20;
/// in the block's flags (never in a record's): this light has the two vec4, its shape in two bits, its shadow's first
/// tile in five (0: none)
pub const F_EXT: u32 = 64;
pub const SHAPE_SHIFT: u32 = 7;
pub const TILE_SHIFT: u32 = 9;
/// its lit face is drawn
pub const F_BODY: u32 = 1 << 14;
/// a road lamp's beam (placed.rs `road`)
pub const F_ROAD: u32 = 1 << 15;
/// it has a stop plane (the shader reads the plane only then)
pub const F_PLANE: u32 = 1 << 16;
/// the camera block the page writes before `frame`: view matrix (0-15, column-major), camera position (16-18), tan of
/// half the vertical field of view (19), aspect (20), near (21), far (22), lights at most (23), radius (24), night (25),
/// light units to the scene's (26), the drawing buffer's width and height (27, 28), the signals' clock and amber (29,
/// 30), whether head lamps stop at the vehicle ahead (31: 1, the default; 0 for measuring); world up in view space is
/// derived
pub const CAM: usize = 32;
/// grid cell size (m) and buckets (a power of two)
const CELL: f32 = 32.0;
const BUCKETS: usize = 8192;
/// moving lights a frame at most
pub const DYN_CAP: usize = 256;
/// candidates a frame at most (the rest are not looked at)
const CAND_CAP: usize = 4096;

#[derive(Clone, Copy, Default)]
struct Cand {
    score: f32,
    /// index into the static records, or DYN_BIT | index into the dynamic ones
    idx: u32,
    /// view depth of the sphere's near and far ends
    z0: f32,
    z1: f32,
    weight: f32,
    /// tile rectangle
    tx0: u8,
    tx1: u8,
    ty0: u8,
    ty1: u8,
}
const DYN_BIT: u32 = 1 << 31;

#[wasm_bindgen]
pub struct Lights {
    recs: Vec<f32>,
    slot_bucket: Vec<u32>,
    alive: Vec<bool>,
    free: Vec<u32>,
    owners: HashMap<u32, Vec<u32>>,
    buckets: Vec<Vec<u32>>,
    stamp: Vec<u32>,
    frame_no: u32,
    /// beside each static record, EXT floats (placed.rs); all zero for a plain light
    ext: Vec<f32>,
    shapes: bool,
    /// s and hours of the day, for how lights burn and when they are lit
    time: f32,
    hour: f32,
    shadows: shadows::Pool,
    /// the lamps themselves, on a page that draws them (`set_lamps`)
    fit: fittings::Fittings,
    /// `lux_at`: key and lux of the lights that give the most
    lux: Vec<f32>,
    dyn_buf: Vec<f32>,
    cam: Vec<f32>,
    out: Vec<u32>,
    cand: Vec<Cand>,
    /// last frame: candidates looked at, lights kept, static lights known
    pub looked: u32,
    pub kept: u32,
}

#[inline]
fn bucket_of(x: f32, z: f32) -> usize {
    let ix = (x / CELL).floor() as i32;
    let iz = (z / CELL).floor() as i32;
    (((ix.wrapping_mul(73856093)) ^ (iz.wrapping_mul(19349663))) as u32 as usize) & (BUCKETS - 1)
}

/// the slopes (lateral / depth) of the two lines from the eye that touch a circle of radius r at (c, z), z the depth in
/// front; None where the circle reaches the eye's plane (it may cover any part of the screen)
#[inline]
fn slopes(c: f32, z: f32, r: f32) -> Option<(f32, f32)> {
    if z <= r * 1.001 + 0.05 {
        return None;
    }
    let q = z * z - r * r;
    let s = r * (c * c + q).sqrt();
    Some(((c * z - s) / q, (c * z + s) / q))
}

#[inline]
fn smoothstep(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[wasm_bindgen]
impl Lights {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Lights {
        let mut buckets = Vec::with_capacity(BUCKETS);
        for _ in 0..BUCKETS {
            buckets.push(Vec::new());
        }
        Lights {
            recs: Vec::with_capacity(4096 * REC),
            slot_bucket: Vec::with_capacity(4096),
            alive: Vec::with_capacity(4096),
            free: Vec::new(),
            owners: HashMap::new(),
            buckets,
            stamp: vec![0; BUCKETS],
            frame_no: 0,
            ext: Vec::with_capacity(4096 * EXT),
            fit: fittings::Fittings::default(),
            shapes: false,
            time: 0.0,
            hour: 20.0,
            shadows: shadows::Pool::default(),
            lux: Vec::with_capacity(17),
            dyn_buf: vec![0.0; DYN_CAP * REC],
            cam: vec![0.0; CAM],
            out: vec![0; WORDS_ALL],
            cand: Vec::with_capacity(CAND_CAP),
            looked: 0,
            kept: 0,
        }
    }

    /// the lights of one owner (a chunk, a junction, the editor's set), replacing what it had; empty: none
    pub fn set_owner(&mut self, owner: u32, recs: &[f32]) {
        self.remove_owner(owner);
        let n = recs.len() / REC;
        if n == 0 {
            return;
        }
        let mut slots = Vec::with_capacity(n);
        for k in 0..n {
            let r = &recs[k * REC..k * REC + REC];
            let slot = match self.free.pop() {
                Some(s) => s as usize,
                None => {
                    self.recs.extend_from_slice(&[0.0; REC]);
                    self.ext.extend_from_slice(&[0.0; EXT]);
                    self.slot_bucket.push(0);
                    self.alive.push(false);
                    self.alive.len() - 1
                }
            };
            self.recs[slot * REC..slot * REC + REC].copy_from_slice(r);
            self.ext[slot * EXT..slot * EXT + EXT].fill(0.0);
            let b = bucket_of(r[0], r[2]);
            self.slot_bucket[slot] = b as u32;
            self.alive[slot] = true;
            self.buckets[b].push(slot as u32);
            slots.push(slot as u32);
        }
        self.owners.insert(owner, slots);
    }

    /// an owner's lights from what the editor set (placed.rs DEF floats a light), replacing what it had
    pub fn set_placed(&mut self, owner: u32, defs: &[f32]) {
        let n = defs.len() / placed::DEF;
        let (mut recs, mut ext) = (vec![0.0; n * REC], vec![0.0; n * EXT]);
        for i in 0..n {
            placed::records(&defs[i * placed::DEF..(i + 1) * placed::DEF], &mut recs[i * REC..(i + 1) * REC], &mut ext[i * EXT..(i + 1) * EXT]);
        }
        self.set_owner(owner, &recs);
        if let Some(slots) = self.owners.get(&owner) {
            for (i, &s) in slots.iter().enumerate() {
                self.ext[s as usize * EXT..(s as usize + 1) * EXT].copy_from_slice(&ext[i * EXT..(i + 1) * EXT]);
                if self.fit.on {
                    let d = &defs[i * placed::DEF..(i + 1) * placed::DEF];
                    self.fit.set(owner, d, &ext[i * EXT..(i + 1) * EXT], &recs[i * REC..(i + 1) * REC], s);
                    // (a lamp has its own lit glass)
                    if d[33] > 0.5 { self.ext[s as usize * EXT + 18] = 0.25; }   // (its lamp has its own glass: no plain lit body, but the glow knows it)
                }
            }
        }
    }
    /// the shapes, stop planes, behaviours and shadows on: `tiles` in the shadow atlas (0: no shadows), `lights` with a
    /// shadow at most, `redraws` of them drawn again a frame at most
    pub fn set_shapes(&mut self, on: bool, tiles: usize, lights: usize, redraws: usize) {
        self.shapes = on;
        self.shadows.set(tiles, lights, redraws);
    }
    /// the lamps are drawn (before any light is set)
    pub fn set_lamps(&mut self, on: bool) { self.fit.on = on; }
    /// after the camera and the clock: this frame's lamps (fittings.rs `Fittings::frame`)
    pub fn lamps(&mut self, cap: usize, reach: f32) -> u32 { self.fit.frame(&self.cam, cap, reach, &self.recs, &self.ext, self.time, self.hour) }
    pub fn lamps_known(&self) -> u32 { self.fit.known }
    pub fn lamps_torch(&self) -> bool { self.fit.torch }
    pub fn lamp_rows(&self) -> *const f32 { self.fit.rows.as_ptr() }
    pub fn lamp_glow(&self) -> *const f32 { self.fit.glow.as_ptr() }
    pub fn lamp_count(&self) -> u32 { (self.fit.glow.len() / 4) as u32 }
    pub fn lamp_list(&self) -> *const f32 { self.fit.list.as_ptr() }
    pub fn lamp_runs(&self) -> *const u32 { self.fit.runs.as_ptr() }
    pub fn lamp_origin(&self) -> *const f32 { self.fit.origin.as_ptr() }
    pub fn clock(&mut self, time: f32, hour: f32) {
        self.time = time;
        self.hour = hour;
    }
    /// something that throws a shadow moved within r of here
    pub fn shadow_touch(&mut self, x: f32, y: f32, z: f32, r: f32) { self.shadows.touch([x, y, z], r); }
    /// the views to draw into the atlas before this frame's scene: shadows::JOB floats each
    pub fn jobs_ptr(&self) -> *const f32 { self.shadows.jobs.as_ptr() }
    pub fn jobs(&self) -> u32 { (self.shadows.jobs.len() / shadows::JOB) as u32 }
    /// candela straight ahead of a light of this type (placed.rs DEF) with so many lumens
    pub fn candela(&self, kind: u32, lumens: f32, full: f32, gone: f32) -> f32 { lumens * placed::cd_per_lm(kind, full, gone) }
    pub fn words_all(&self) -> u32 { WORDS_ALL as u32 }

    /// The light at a place on a surface facing n, nothing in the way: the total (lux), then the eight lights that give the
    /// most, key and lux each. For the editor and the agents, on a click, never a frame
    pub fn lux_at(&mut self, x: f32, y: f32, z: f32, nx: f32, ny: f32, nz: f32, night: bool) -> Vec<f32> {
        let mut top: Vec<(f32, f32)> = Vec::new();
        let mut sum = 0.0;
        for s in (0..self.alive.len()).filter(|&s| self.alive[s]) {
            let (r, e) = (&self.recs[s * REC..(s + 1) * REC], &self.ext[s * EXT..(s + 1) * EXT]);
            if !placed::lit(e, r[14] as u32, night, self.hour) { continue; }
            let l = placed::lux(r, e, [x, y, z], [nx, ny, nz]);
            if l > 0.0 { sum += l; top.push((e[16], l)); }
        }
        top.sort_unstable_by(|a, b| b.1.total_cmp(&a.1));
        self.lux.clear();
        self.lux.push(sum);
        for (k, l) in top.iter().take(8) { self.lux.extend_from_slice(&[*k, *l]); }
        self.lux.clone()
    }

    pub fn remove_owner(&mut self, owner: u32) {
        self.fit.remove(owner);
        if let Some(slots) = self.owners.remove(&owner) {
            for s in slots {
                let b = self.slot_bucket[s as usize] as usize;
                let list = &mut self.buckets[b];
                if let Some(p) = list.iter().position(|&x| x == s) {
                    list.swap_remove(p);
                }
                self.alive[s as usize] = false;
                self.free.push(s);
            }
        }
    }

    /// (look-dev: lamps held where they were put, tools/signs/signshots.mjs) records among this frame's moving lights, from
    /// place `at` on; how many went in
    pub fn put_dyn(&mut self, at: usize, recs: &[f32]) -> usize {
        let n = (recs.len() / REC).min(DYN_CAP.saturating_sub(at));
        self.dyn_buf[at * REC..(at + n) * REC].copy_from_slice(&recs[..n * REC]);
        n
    }
    /// an owner's records as they were sent (measuring only: the page leaves a kind of light out and gives it back)
    pub fn owner_recs(&self, owner: u32) -> Vec<f32> {
        let mut out = Vec::new();
        if let Some(slots) = self.owners.get(&owner) {
            for &s in slots {
                out.extend_from_slice(&self.recs[s as usize * REC..s as usize * REC + REC]);
            }
        }
        out
    }

    /// static lights known
    pub fn count(&self) -> u32 {
        (self.alive.len() - self.free.len()) as u32
    }

    pub fn cam_ptr(&mut self) -> *mut f32 {
        self.cam.as_mut_ptr()
    }
    pub fn out_ptr(&self) -> *const u32 {
        self.out.as_ptr()
    }
    pub fn words(&self) -> u32 {
        WORDS as u32
    }

    /// This frame's block from the camera (`cam_ptr`) and `n_dyn` moving lights (lamps.rs `light`); returns the lights kept.
    pub fn frame(&mut self, n_dyn: u32) -> u32 {
        self.frame_no = self.frame_no.wrapping_add(1);
        let stamp_now = self.frame_no;
        let c = &self.cam;
        let v: [f32; 16] = core::array::from_fn(|i| c[i]);
        let (cx, cy, cz) = (c[16], c[17], c[18]);
        let tan_y = c[19].max(1e-4);
        let aspect = c[20].max(1e-4);
        let near = c[21];
        let far = c[22];
        let cap = (c[23] as usize).min(MAX_OUT);
        let radius = c[24];
        let night = c[25] > 0.5;
        let units = c[26];
        let (w, h) = (c[27].max(1.0), c[28].max(1.0));
        let sig = (c[29], c[30]);
        let px = 1.0 / (tan_y * aspect);
        let py = 1.0 / tan_y;
        // view space of a world point: V * p (column-major)
        let to_view = |x: f32, y: f32, z: f32| -> (f32, f32, f32) {
            (
                v[0] * x + v[4] * y + v[8] * z + v[12],
                v[1] * x + v[5] * y + v[9] * z + v[13],
                v[2] * x + v[6] * y + v[10] * z + v[14],
            )
        };
        let dir_view = |x: f32, y: f32, z: f32| -> (f32, f32, f32) {
            (v[0] * x + v[4] * y + v[8] * z, v[1] * x + v[5] * y + v[9] * z, v[2] * x + v[6] * y + v[10] * z)
        };

        self.cand.clear();
        let mut looked = 0u32;
        // one light's test and score; pushes a candidate
        #[inline]
        fn consider(
            r: &[f32], ext: Option<(&[f32], f32)>, idx: u32, cam: (f32, f32, f32), radius: f32, night: bool, sig: (f32, f32), near: f32, far: f32, px: f32, py: f32,
            to_view: &dyn Fn(f32, f32, f32) -> (f32, f32, f32), cand: &mut Vec<Cand>,
        ) {
            let flags = r[14] as u32;
            match ext {
                Some((e, hour)) => if !placed::lit(e, flags, night, hour) { return; },
                None => if !night && flags & F_NIGHT != 0 { return; },
            }
            if flags & F_SIGNAL != 0 {
                // (as the street program lights the lens: src/render/kit/streetMaterial.ts)
                let cyc = r[16].max(1.0);
                let p = (sig.0 - r[17]).rem_euclid(cyc);
                let (g, a) = (r[18], sig.1);
                let lit = match r[19] as u32 { 1 => p >= g + a, 2 => p >= g && p <= g + a, _ => p <= g };
                if !lit {
                    return;
                }
            }
            let range = r[3];
            if !(range > 0.0) || r[8] + r[9] + r[10] <= 0.0 {
                return;
            }
            let far_use = if r[15] > 0.0 { r[15].min(radius) } else { radius };
            let (dx, dy, dz) = (r[0] - cam.0, r[1] - cam.1, r[2] - cam.2);
            let d2 = dx * dx + dy * dy + dz * dz;
            if d2 >= far_use * far_use {
                return;
            }
            let d = d2.sqrt();
            let weight = 1.0 - smoothstep(far_use * 0.8, far_use, d);
            if weight <= 0.0 {
                return;
            }
            // the sphere the light can reach: a spot's cone is bounded tighter by the sphere round its cone
            let (mut sx, mut sy, mut sz, mut sr) = (r[0], r[1], r[2], range);
            let (fx, fy, fz) = (r[4], r[5], r[6]);
            let has_dir = fx * fx + fy * fy + fz * fz > 0.5;
            if has_dir && flags & F_HEADLAMP == 0 && r[7] > 0.0 {
                let co = r[7];
                let si = (1.0 - co * co).max(0.0).sqrt();
                if co >= std::f32::consts::FRAC_1_SQRT_2 {
                    let rr = range / (2.0 * co * co);
                    sx += fx * rr; sy += fy * rr; sz += fz * rr; sr = rr;
                } else {
                    sx += fx * co * range; sy += fy * co * range; sz += fz * co * range; sr = si * range;
                }
            } else if flags & F_HEADLAMP != 0 {
                // a head lamp's light lies ahead of it: the sphere half its reach ahead, a little over half its reach
                let rr = range * 0.55;
                sx += fx * range * 0.5; sy += fy * range * 0.5; sz += fz * range * 0.5; sr = rr + r[12];
            }
            let (vx, vy, vz) = to_view(sx, sy, sz);
            let zc = -vz;
            if zc + sr < near || zc - sr > far {
                return;
            }
            let (mut x0, mut x1, mut y0, mut y1) = (-1.0f32, 1.0f32, -1.0f32, 1.0f32);
            let mut share = 1.0f32;
            if let (Some((a, b)), Some((e, f))) = (slopes(vx, zc, sr), slopes(vy, zc, sr)) {
                x0 = a * px; x1 = b * px; y0 = e * py; y1 = f * py;
                if x1 < -1.0 || x0 > 1.0 || y1 < -1.0 || y0 > 1.0 {
                    return;
                }
                share = ((x1.min(1.0) - x0.max(-1.0)) * (y1.min(1.0) - y0.max(-1.0)) * 0.25).max(1e-6);
                x0 = x0.max(-1.0); x1 = x1.min(1.0); y0 = y0.max(-1.0); y1 = y1.min(1.0);
            }
            let lum = 0.2126 * r[8] + 0.7152 * r[9] + 0.0722 * r[10];
            // how much it can show: its brightness on what it lights (a candela at its range), times the share of the view
            let score = (lum / (range * range)).sqrt() * share.sqrt() * weight;
            let tile = |n: f32, k: usize| -> u8 { (((n * 0.5 + 0.5) * k as f32).floor().clamp(0.0, (k - 1) as f32)) as u8 };
            if cand.len() < CAND_CAP {
                cand.push(Cand {
                    score, idx, z0: (zc - sr).max(0.0), z1: zc + sr, weight,
                    tx0: tile(x0, TX), tx1: tile(x1, TX), ty0: tile(y0, TY), ty1: tile(y1, TY),
                });
            }
        }

        let cam = (cx, cy, cz);
        let reach = radius;
        let i0 = ((cx - reach) / CELL).floor() as i32;
        let i1 = ((cx + reach) / CELL).floor() as i32;
        let k0 = ((cz - reach) / CELL).floor() as i32;
        let k1 = ((cz + reach) / CELL).floor() as i32;
        for k in k0..=k1 {
            for i in i0..=i1 {
                let b = (((i.wrapping_mul(73856093)) ^ (k.wrapping_mul(19349663))) as u32 as usize) & (BUCKETS - 1);
                if self.stamp[b] == stamp_now {
                    continue;
                }
                self.stamp[b] = stamp_now;
                for &s in &self.buckets[b] {
                    looked += 1;
                    let r = &self.recs[s as usize * REC..s as usize * REC + REC];
                    let e = if self.shapes { Some((&self.ext[s as usize * EXT..s as usize * EXT + EXT], self.hour)) } else { None };
                    consider(r, e, s, cam, radius, night, sig, near, far, px, py, &to_view, &mut self.cand);
                }
            }
        }
        let n_dyn = (n_dyn as usize).min(DYN_CAP);
        if self.cam[31] > 0.5 {
            stop_beams(&mut self.dyn_buf, n_dyn);
        }
        for j in 0..n_dyn {
            looked += 1;
            let r = &self.dyn_buf[j * REC..j * REC + REC];
            consider(r, None, DYN_BIT | j as u32, cam, radius, night, sig, near, far, px, py, &to_view, &mut self.cand);
        }
        self.looked = looked;

        // the best `cap`, then by depth
        if self.cand.len() > cap {
            self.cand.select_nth_unstable_by(cap, |a, b| b.score.partial_cmp(&a.score).unwrap_or(core::cmp::Ordering::Equal));
            self.cand.truncate(cap);
        }
        self.cand.sort_unstable_by(|a, b| a.z0.partial_cmp(&b.z0).unwrap_or(core::cmp::Ordering::Equal));
        let n = self.cand.len();
        self.kept = n as u32;
        if self.shapes {
            self.shadows.pick(self.cand.iter().filter(|c| c.idx & DYN_BIT == 0).map(|c| (c.score, c.idx as usize)), &self.recs, &self.ext);
        }

        // the block
        let out = &mut self.out;
        out.iter_mut().for_each(|x| *x = 0);
        let zs = NZ as f32 / (Z1 / Z0).log2();
        let zo = -Z0.log2() * zs;
        let up = dir_view(0.0, 1.0, 0.0);
        let f = |x: f32| x.to_bits();
        out[0] = f(TX as f32 / w);
        out[1] = f(TY as f32 / h);
        out[2] = f(zs);
        out[3] = f(zo);
        out[4] = f(up.0);
        out[5] = f(up.1);
        out[6] = f(up.2);
        out[7] = f(n as f32);
        // depth bins: empty is first > last
        for b in 0..NZ {
            out[O_Z + b] = 0x0000_FFFF;
        }
        let bin = |z: f32| -> usize { ((z.max(1e-3).log2() * zs + zo).floor().clamp(0.0, (NZ - 1) as f32)) as usize };
        for (i, cd) in self.cand.iter().enumerate() {
            let (b0, b1) = (bin(cd.z0), bin(cd.z1));
            for b in b0..=b1 {
                let e = out[O_Z + b];
                let (lo, hi) = (e & 0xFFFF, e >> 16);
                let lo = lo.min(i as u32);
                let hi = if lo == 0xFFFF { i as u32 } else { hi.max(i as u32) };
                out[O_Z + b] = lo | (hi << 16);
            }
            let (word, bit) = (i >> 5, 1u32 << (i & 31));
            for ty in cd.ty0 as usize..=cd.ty1 as usize {
                for tx in cd.tx0 as usize..=cd.tx1 as usize {
                    out[O_TILE + (ty * TX + tx) * 4 + word] |= bit;
                }
            }
            // the light, in view space
            let r: &[f32] = if cd.idx & DYN_BIT != 0 {
                let j = (cd.idx & !DYN_BIT) as usize;
                &self.dyn_buf[j * REC..j * REC + REC]
            } else {
                let s = cd.idx as usize;
                &self.recs[s * REC..s * REC + REC]
            };
            let o = O_LIGHT + i * 16;
            let (lx, ly, lz) = to_view(r[0], r[1], r[2]);
            let (dx, dy, dz) = dir_view(r[4], r[5], r[6]);
            let flags = r[14] as u32;
            let mut k = units * cd.weight;
            let e = if self.shapes && cd.idx & DYN_BIT == 0 { Some(&self.ext[cd.idx as usize * EXT..(cd.idx as usize + 1) * EXT]) } else { None };
            if let Some(e) = e { k *= placed::burn(e, self.time, self.hour); }
            out[o] = f(lx); out[o + 1] = f(ly); out[o + 2] = f(lz); out[o + 3] = f(r[3]);
            out[o + 4] = f(dx); out[o + 5] = f(dy); out[o + 6] = f(dz);
            out[o + 8] = f(r[8] * k); out[o + 9] = f(r[9] * k); out[o + 10] = f(r[10] * k);
            out[o + 12] = f(r[12] * r[12]);
            // (every word written: the slot held another light last frame) the flags, for the coronas
            out[o + 13] = f(0.0);
            out[o + 14] = f(flags as f32);
            // (a vehicle's tail lamps, one light, or its two head lamps as one: the half spacing of the two lamps, where
            // the coronas draw them; under nought, how far above any other lamp a floor stops its light: a lamp throws no
            // shadow, and those over a bar's counter lit the people on the floor above from under their chins)
            out[o + 15] = f(if flags & F_TAIL != 0 { r[13] } else if flags & F_HEADLAMP != 0 { r[16] } else if flags & F_SIGNAL != 0 { 0.0 } else { -r[16].max(0.0) });
            if flags & F_HEADLAMP != 0 {
                out[o + 7] = f(r[11]);      // 1 / tan(spread)
                out[o + 11] = f(r[7]);      // tan(aim)
                out[o + 13] = f(r[13]);     // 1 / tan(vertical spread)
            } else if dx * dx + dy * dy + dz * dz > 0.5 && r[7] > -1.0 {
                // a spot: (cos - outer) / (inner - outer), clamped and squared by the shader
                let ks = 1.0 / (r[11] - r[7]).max(1e-3);
                out[o + 7] = f(ks);
                out[o + 11] = f(-r[7] * ks);
            } else {
                out[o + 7] = f(0.0);
                out[o + 11] = f(1.0);
            }
            if let Some(e) = e {
                let (shape, tile) = (e[0] as u32, self.shadows.tile_of(e[16]));
                let plane = e[6] * e[6] + e[7] * e[7] + e[8] * e[8] > 0.5;
                let body = if e[18] > 0.5 { F_BODY } else { 0 } | if e[19] > 0.5 { F_ROAD } else { 0 } | if plane { F_PLANE } else { 0 };
                if shape > 0 || plane || tile > 0 || e[18] > 0.1 || body > 0 {
                    let (a, p, q) = (dir_view(e[1], e[2], e[3]), dir_view(e[6], e[7], e[8]), O_EXT + i * 8);
                    // (n.(V p) = n.p + n.t in view space: the plane's place moves with the camera)
                    let w = if plane { e[9] + p.0 * v[12] + p.1 * v[13] + p.2 * v[14] } else { -1.0 };
                    for (k, x) in [a.0, a.1, a.2, e[4], p.0, p.1, p.2, w].iter().enumerate() { out[q + k] = f(*x); }
                    out[o + 14] = f((flags | F_EXT | shape << SHAPE_SHIFT | tile << TILE_SHIFT | body) as f32);
                    // (a panel's softening word holds half its height)
                    if shape > 1 { out[o + 12] = f(e[5]); }
                    // (a shape has no cone: the square of how far off it counts as a point, eight times its size)
                    if shape > 0 { let s = 8.0 * if shape > 1 { e[4].max(e[5]) } else { e[4] }; out[o + 11] = f(s * s); }
                }
            }
        }
        if self.shapes {
            // (world east in view space: with up, the frame an all-round light's six shadow views are laid in)
            let x = dir_view(1.0, 0.0, 0.0);
            out[12] = f(x.0); out[13] = f(x.1); out[14] = f(x.2);
        }
        // ---- the lamps nearest the eye, in view space (nearest first): position, 1 / tan(vertical spread); the way it
        // points, 1 / tan(spread); its colour, tan(aim). Its own range is left out: a sign 100 m off still shows
        if night && cap > 0 {
            let (best, m) = retro_lamps(&self.dyn_buf, n_dyn, cam, (-v[2], -v[6], -v[10]));
            for (i, &j) in best[..m].iter().enumerate() {
                let r = &self.dyn_buf[j * REC..j * REC + REC];
                let (p, d, o) = (to_view(r[0], r[1], r[2]), dir_view(r[4], r[5], r[6]), O_RETRO + i * 12);
                for (k, x) in [p.0, p.1, p.2, r[13], d.0, d.1, d.2, r[11], r[8] * units, r[9] * units, r[10] * units, r[7]].iter().enumerate() {
                    out[o + k] = f(*x);
                }
            }
            out[10] = f(m as f32);
        }
        n as u32
    }
}

/// The head lamps whose light a retroreflective thing ahead sends back to the eye: it goes back to its lamp in a lobe about
/// a degree wide, so only a lamp close to the eye's own line, pointing as it looks, counts. Of the moving lights (DYN_CAP
/// at most) the RETRO best, by candela over how far off that line they are (1.5 m halves it) and how far ahead
/// or behind. In place, nothing allocated.
fn retro_lamps(d: &[f32], n: usize, cam: (f32, f32, f32), fwd: (f32, f32, f32)) -> ([usize; RETRO], usize) {
    let (mut best, mut score, mut m) = ([0usize; RETRO], [0.0f32; RETRO], 0usize);
    for j in 0..n {
        let r = &d[j * REC..j * REC + REC];
        if (r[14] as u32) & F_HEADLAMP == 0 {
            continue;
        }
        let ahead = r[4] * fwd.0 + r[5] * fwd.1 + r[6] * fwd.2;
        if ahead <= 0.1 {
            continue;
        }
        let (x, y, z) = (r[0] - cam.0, r[1] - cam.1, r[2] - cam.2);
        let along = x * fwd.0 + y * fwd.1 + z * fwd.2;
        let off2 = (x * x + y * y + z * z - along * along).max(0.0);
        let k = along / if along > 0.0 { 25.0 } else { 40.0 };
        let sc = r[9] * ahead / ((1.0 + off2 / 2.25) * (1.0 + k * k));
        if sc < 1.0 || (m == RETRO && sc <= score[RETRO - 1]) {
            continue;
        }
        let mut i = if m < RETRO { m += 1; m - 1 } else { RETRO - 1 };
        while i > 0 && score[i - 1] < sc {
            (score[i], best[i]) = (score[i - 1], best[i - 1]);
            i -= 1;
        }
        (score[i], best[i]) = (sc, j);
    }
    (best, m)
}

/// A head lamp's light stops at the vehicle ahead in its beam: its reach is cut to that vehicle's back (its tail lamps'
/// record: where they are, the source as wide as the vehicle) and `STOP_PAST` beyond. The lights have no shadows; so a
/// queue's lamps lit the road through the cars ahead of them, each pixel of the road ahead of a queue walked by every
/// lamp behind (the most of the lights' cost at a junction at night, 10 Dec 2026), and shone through those cars. The
/// moving lights of this frame only (DYN_CAP at most), each head lamp against each tail lamp: in place, nothing
/// allocated.
fn stop_beams(d: &mut [f32], n: usize) {
    for j in 0..n {
        let hj = j * REC;
        if (d[hj + 14] as u32) & F_HEADLAMP == 0 {
            continue;
        }
        let (hx, hy, hz, fx, fy, fz) = (d[hj], d[hj + 1], d[hj + 2], d[hj + 4], d[hj + 5], d[hj + 6]);
        let mut reach = d[hj + 3];
        for k in 0..n {
            let t = k * REC;
            if (d[t + 14] as u32) & F_TAIL == 0 {
                continue;
            }
            let (vx, vy, vz) = (d[t] - hx, d[t + 1] - hy, d[t + 2] - hz);
            let along = vx * fx + vy * fy + vz * fz;
            // (its own tail lamps are behind it; one too close is the same vehicle's or one alongside it)
            if along < 1.0 || along + STOP_PAST >= reach {
                continue;
            }
            let (sx, sy, sz) = (vx - fx * along, vy - fy * along, vz - fz * along);
            let half = d[t + 12] + 0.3;
            if sx * sx + sy * sy + sz * sz < half * half {
                reach = along + STOP_PAST;
            }
        }
        d[hj + 3] = reach;
    }
}

impl Default for Lights {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cam_at(l: &mut Lights, x: f32, y: f32, z: f32) {
        // looking down -z from (x, y, z): the view matrix is a translation
        let c = &mut l.cam;
        for i in 0..16 { c[i] = 0.0; }
        c[0] = 1.0; c[5] = 1.0; c[10] = 1.0; c[15] = 1.0;
        c[12] = -x; c[13] = -y; c[14] = -z;
        c[16] = x; c[17] = y; c[18] = z;
        c[19] = (30.0f32).to_radians().tan(); c[20] = 16.0 / 9.0; c[21] = 0.1; c[22] = 5000.0;
        c[23] = 128.0; c[24] = 150.0; c[25] = 1.0; c[26] = 1.0; c[27] = 1920.0; c[28] = 1080.0; c[29] = 0.0; c[30] = 3.0;
    }

    fn lamp(x: f32, z: f32) -> [f32; REC] {
        [x, 8.0, z, 25.0, 0.0, -1.0, 0.0, 0.2, 1000.0, 500.0, 160.0, 0.6, 0.2, 0.0, F_NIGHT as f32, 0.0, 0.0, 0.0, 0.0, 0.0]
    }

    #[test]
    fn keeps_what_is_in_view_and_bins_it() {
        let mut l = Lights::new();
        let mut recs = Vec::new();
        for k in 0..40 { recs.extend_from_slice(&lamp(0.0, -10.0 - 30.0 * k as f32)); }
        recs.extend_from_slice(&lamp(0.0, 60.0));   // behind the camera
        l.set_owner(7, &recs);
        assert_eq!(l.count(), 41);
        cam_at(&mut l, 0.0, 1.7, 0.0);
        let n = l.frame(0);
        // within 150 m ahead: 10 m .. 130 m (5 lamps); the one behind is out of view
        assert_eq!(n, 5, "kept {n}");
        let zb = &l.out[O_Z..O_Z + NZ];
        assert!(zb.iter().any(|&e| (e & 0xFFFF) <= (e >> 16)));
        // the middle tile has some light
        let t = (4 * TX + 8) * 4;
        assert!(l.out[O_TILE + t] != 0);
        l.remove_owner(7);
        assert_eq!(l.count(), 0);
        assert_eq!(l.frame(0), 0);
    }

    #[test]
    fn caps_and_keeps_the_best() {
        let mut l = Lights::new();
        let mut recs = Vec::new();
        for k in 0..400 { recs.extend_from_slice(&lamp(((k % 20) as f32 - 10.0) * 5.0, -5.0 - (k / 20) as f32 * 6.0)); }
        l.set_owner(1, &recs);
        cam_at(&mut l, 0.0, 1.7, 0.0);
        l.cam[23] = 32.0;
        assert_eq!(l.frame(0), 32);
        // day: night-only lights are left out
        l.cam[25] = 0.0;
        assert_eq!(l.frame(0), 0);
    }

    #[test]
    fn the_lamps_by_the_eye_are_the_ones_sent_back() {
        let mut l = Lights::new();
        // six vehicles' lamps: one by the eye, one facing it, the rest farther and farther to the side
        for (j, (x, z, dz)) in [(9.0, -5.0, -1.0), (0.6, -2.0, -1.0), (0.0, -3.0, 1.0), (3.0, -5.0, -1.0), (30.0, 0.0, -1.0), (6.0, 8.0, -1.0)].iter().enumerate() {
            let o = j * REC;
            l.dyn_buf[o..o + REC].copy_from_slice(&[*x, 0.7, *z, 30.0, 0.0, 0.0, *dz, 0.0175, 2e4, 2e4, 2e4, 2.2, 0.1, 4.7, F_HEADLAMP as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
        }
        cam_at(&mut l, 0.0, 1.7, 0.0);
        l.frame(6);
        let g = |w: usize| f32::from_bits(l.out[w]);
        assert_eq!(g(10), 4.0);
        assert!((g(O_RETRO) - 0.6).abs() < 1e-4 && (g(O_RETRO + 12) - 3.0).abs() < 1e-4, "nearest first: {} {}", g(O_RETRO), g(O_RETRO + 12));
        assert!((g(O_RETRO + 1) + 1.0).abs() < 1e-4 && (g(O_RETRO + 6) + 1.0).abs() < 1e-4 && g(O_RETRO + 3) == 4.7);
        l.cam[25] = 0.0;
        l.frame(6);
        assert_eq!(f32::from_bits(l.out[10]), 0.0);
    }

    #[test]
    fn a_beam_stops_at_the_car_ahead() {
        let mut l = Lights::new();
        // a head lamp at the origin looking down -z, 30 m; a car's tail 6 m ahead in its beam, another's 3 m to the side
        let head = [0.0, 0.7, 0.0, 30.0, 0.0, 0.0, -1.0, 0.02, 7000.0, 7000.0, 7000.0, 2.2, 0.1, 4.7, F_HEADLAMP as f32, 0.0, 0.0, 0.0, 0.0, 0.0];
        let mut tail = [0.0, 0.9, -6.0, 5.0, 0.0, 0.0, 1.0, 0.0872, 3.0, 0.0, 0.0, 0.766, 0.6, 0.0, F_TAIL as f32, 0.0, 0.0, 0.0, 0.0, 0.0];
        l.dyn_buf[..REC].copy_from_slice(&head);
        l.dyn_buf[REC..2 * REC].copy_from_slice(&tail);
        tail[0] = 3.0; tail[2] = -4.0;
        l.dyn_buf[2 * REC..3 * REC].copy_from_slice(&tail);
        stop_beams(&mut l.dyn_buf, 3);
        assert!((l.dyn_buf[3] - (6.0 + STOP_PAST)).abs() < 1e-4);
        // nothing ahead: the reach stays
        l.dyn_buf[..REC].copy_from_slice(&head);
        stop_beams(&mut l.dyn_buf[..REC], 1);
        assert_eq!(l.dyn_buf[3], 30.0);
    }

    #[test]
    fn a_signal_lights_the_lens_it_shows() {
        let mut l = Lights::new();
        let mut recs = Vec::new();
        for lens in 1..=3 {
            let mut r = lamp(0.0, -20.0);
            r[14] = (F_SIGNAL) as f32;
            r[16] = 60.0; r[17] = 0.0; r[18] = 25.0; r[19] = lens as f32;
            recs.extend_from_slice(&r);
        }
        l.set_owner(3, &recs);
        cam_at(&mut l, 0.0, 1.7, 0.0);
        for (t, want) in [(10.0, 3.0), (26.0, 2.0), (40.0, 1.0)] {
            l.cam[29] = t;
            assert_eq!(l.frame(0), 1);
            // the one kept is the lens shown: green, amber, red by its colour slot (all the same here: count only)
            let _ = want;
        }
    }
}

/// The face of a mesh nearest a place, within so far of it: its nearest point and its normal turned to the place's side (six
/// numbers; none: nothing that near). What a lamp of a model is fixed to, in the model editor (src/editor/model/lights.tsx)
#[wasm_bindgen]
pub fn nearest_face(pos: &[f32], idx: &[u32], x: f64, y: f64, z: f64, within: f64) -> Vec<f64> {
    let p = [x, y, z];
    let v = |i: u32| { let k = i as usize * 3; [pos[k] as f64 - p[0], pos[k + 1] as f64 - p[1], pos[k + 2] as f64 - p[2]] };
    let (mut best, mut out) = (within * within, Vec::new());
    for t in idx.chunks_exact(3) {
        let (a, b, c) = (v(t[0]), v(t[1]), v(t[2]));
        // (its box out of reach: most of them)
        if (0..3).any(|k| a[k].min(b[k]).min(c[k]) > within || a[k].max(b[k]).max(c[k]) < -within) { continue; }
        let q = nearest_on(a, b, c);
        let d = dot(q, q);
        if d >= best { continue; }
        let n = cross(sub(b, a), sub(c, a));
        let l = dot(n, n).sqrt();
        if l < 1e-12 { continue; }
        let s = if dot(n, q) > 0.0 { -l } else { l };
        best = d;
        out = vec![q[0] + p[0], q[1] + p[1], q[2] + p[2], n[0] / s, n[1] / s, n[2] / s];
    }
    out
}
type P3 = [f64; 3];
fn dot(a: P3, b: P3) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn sub(a: P3, b: P3) -> P3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn cross(a: P3, b: P3) -> P3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn along(a: P3, d: P3, t: f64) -> P3 { [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t] }
/// the point of a triangle nearest the origin (Ericson, Real-Time Collision Detection 5.1.5)
fn nearest_on(a: P3, b: P3, c: P3) -> P3 {
    let (ab, ac) = (sub(b, a), sub(c, a));
    let (d1, d2) = (-dot(ab, a), -dot(ac, a));
    if d1 <= 0.0 && d2 <= 0.0 { return a; }
    let (d3, d4) = (-dot(ab, b), -dot(ac, b));
    if d3 >= 0.0 && d4 <= d3 { return b; }
    let vc = d1 * d4 - d3 * d2;
    if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 { return along(a, ab, d1 / (d1 - d3)); }
    let (d5, d6) = (-dot(ab, c), -dot(ac, c));
    if d6 >= 0.0 && d5 <= d6 { return c; }
    let vb = d5 * d2 - d1 * d6;
    if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 { return along(a, ac, d2 / (d2 - d6)); }
    let va = d3 * d6 - d5 * d4;
    if va <= 0.0 && d4 - d3 >= 0.0 && d5 - d6 >= 0.0 { return along(b, sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))); }
    let k = 1.0 / (va + vb + vc);
    along(along(a, ab, vb * k), ac, vc * k)
}
#[cfg(test)]
mod face_tests {
    use super::nearest_face;
    #[test]
    fn a_lamp_finds_what_it_is_on() {
        // (a floor at 0 and a ceiling at 3, both wound the same way: each faces the lamp)
        let pos: Vec<f32> = [0.0f32, 3.0].iter().flat_map(|&h| [-5.0, h, -5.0, 5.0, h, -5.0, 0.0, h, 5.0]).collect();
        let idx = [0u32, 1, 2, 3, 4, 5];
        let up = nearest_face(&pos, &idx, 0.0, 0.2, 0.0, 0.35);
        assert!((up[1]).abs() < 1e-9 && up[4] > 0.99, "{up:?}");
        let down = nearest_face(&pos, &idx, 0.0, 2.9, 0.0, 0.35);
        assert!((down[1] - 3.0).abs() < 1e-9 && down[4] < -0.99, "{down:?}");
        assert!(nearest_face(&pos, &idx, 0.0, 1.5, 0.0, 0.35).is_empty());
    }
}
