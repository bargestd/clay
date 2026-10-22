//! Street life for Accra Flight: vehicles, pedestrians, dogs and birds near the camera, simulated on the lane graph
//! at a fixed step in a worker (src/workers/sim.worker.ts) and written out as instance records the GPU reads as they
//! are (src/npc). Vehicles keep lanes, follow the car ahead, stop at red lights (the same clock the signal heads are
//! drawn from), give way where roads meet, brake for whoever is in the road and, rarely, sound the horn. People walk
//! the sidewalks and road edges, wait for the lights or a gap, some cross where and when they like; a few walk a dog.
//!
//! Costs are bounded by the caps given at construction, never by the city: entities live in fixed arrays, the car
//! ahead is the next entry of its lane's list, everything near a point is found through a grid, and one call a step
//! crosses the wasm boundary.

mod birds;
mod flow;
pub mod graph;
mod out;
mod park;
mod ped;
mod placed;
pub mod util;
mod veh;

use graph::Graph;
use util::{Rng, NONE};
use wasm_bindgen::prelude::*;

/// the simulation step (s)
pub const STEP: f32 = 0.05;
/// vehicle models, by role (src/npc/assets.ts keeps the same order)
pub const N_MODEL: usize = 8;
pub const M_SEDAN: u8 = 0;
pub const M_HATCH: u8 = 1;
pub const M_SUV: u8 = 2;
pub const M_PICKUP: u8 = 3;
pub const M_TROTRO: u8 = 4;
pub const M_TRUCK: u8 = 5;
pub const M_BUS: u8 = 6;
pub const M_MOTO: u8 = 7;
/// people variants a preset can show, and animation clips (src/npc/assets.ts CLIPS, same order)
pub const MAX_VARIANT: usize = 16;
pub const N_CLIP: usize = 20;

#[derive(Default, Clone, Copy)]
pub struct Cam {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub vx: f32,
    pub vy: f32,
    /// unit view direction (east, north, up) and the cosine of the half angle of the cone that holds the view
    pub fx: f32,
    pub fy: f32,
    pub fz: f32,
    pub cos_half: f32,
    pub agl: f32,
    pub night: f32,
}

impl Cam {
    /// could a thing of radius r at this point be in view
    #[inline]
    pub fn sees(&self, x: f32, y: f32, z: f32, r: f32) -> bool {
        let (dx, dy, dz) = (x - self.x, y - self.y, z - self.z);
        let d2 = dx * dx + dy * dy + dz * dz;
        if d2 < 900.0 {
            return true;
        }
        let d = d2.sqrt();
        dx * self.fx + dy * self.fy + dz * self.fz > (self.cos_half - r / d - 0.04) * d
    }
}

#[derive(Default, Clone, Copy)]
pub struct Cfg {
    pub veh_cap: usize,
    pub veh_radius: f32,
    pub ped_cap: usize,
    pub ped_radius: f32,
    pub bird_cap: usize,
    /// 0 = far models only, 1 = with the middle ones, 2 = with the near ones, 3 = those further out
    pub detail: usize,
    pub tex_w: usize,
    pub tex_rows: usize,
    pub n_variant: usize,
    pub dog_cap: usize,
    /// vehicles drawn up to this height above the ground, people up to that one
    pub veh_agl: f32,
    pub ped_agl: f32,
    /// parked cars drawn at most
    pub park_cap: usize,
    /// within this many metres a Sketchfab person is drawn at the close level (Quality.lifeClose; 0 = never)
    pub ped_close: f32,
}

#[wasm_bindgen]
pub struct Sim {
    pub(crate) g: Graph,
    pub(crate) rng: Rng,
    pub(crate) cfg: Cfg,
    pub(crate) cam: Cam,
    /// simulation time, the signals' clock, steps taken, seconds of free filling left after a start or a jump
    pub(crate) t: f32,
    pub(crate) sig_t: f32,
    pub(crate) step_no: u32,
    pub(crate) warm: f32,
    pub(crate) last_cam: (f32, f32),
    pub(crate) scan: u32,
    pub(crate) e_stamp: Vec<u32>,
    pub(crate) model_len: [f32; N_MODEL],
    pub(crate) model_wid: [f32; N_MODEL],
    pub(crate) model_wr: [f32; N_MODEL],
    /// clip rows, lengths (frames) and strides (m a cycle; 0 = not a walk)
    pub(crate) clip: [[f32; 3]; N_CLIP],
    /// per people variant: 1 = a woman, and its walk clip
    pub(crate) var_f: [u8; MAX_VARIANT],
    pub(crate) var_walk: [u8; MAX_VARIANT],
    pub(crate) var_kind: [u16; MAX_VARIANT],
    pub(crate) var_shoe: [u8; MAX_VARIANT],
    /// how far its stride carries it against the rig's, and its skeleton's first clip row (the Sketchfab people's own)
    pub(crate) var_stride: [f32; MAX_VARIANT],
    pub(crate) var_row: [f32; MAX_VARIANT],
    /// how common each hairstyle is, a man's eight and a woman's (ped.rs HAIR_M, HAIR_F; the editor's hair library
    /// changes them: set_hair_weights)
    pub(crate) hair_w: [[u32; 8]; 2],
    /// the clothing palettes (ped.rs P_*), how common each outfit is and the share of its prints that stay, and the
    /// share of the people at a beach in the beach's own (the editor's clothing library: set_palette, set_outfits)
    pub(crate) pal: [Vec<u32>; ped::N_PAL],
    pub(crate) var_w: [f32; MAX_VARIANT],
    pub(crate) var_print: [f32; MAX_VARIANT],
    pub(crate) beach_share: f32,
    pub(crate) v: veh::Vehicles,
    pub(crate) k: park::Parked,
    /// where vehicles are, for the one that finds another in its way: a square of VCELL cells round the camera
    pub(crate) vg_n: usize,
    pub(crate) vg_x0: f32,
    pub(crate) vg_y0: f32,
    pub(crate) vg_start: Vec<u16>,
    pub(crate) vg_fill: Vec<u16>,
    pub(crate) vg_items: Vec<u16>,
    /// wander points with someone whose home they are
    pub(crate) w_live: Vec<u32>,
    pub(crate) de_head: Vec<u32>,
    pub(crate) de_tail: Vec<u32>,
    pub(crate) de_n: Vec<u16>,
    pub(crate) n_res_de: Vec<u32>,
    pub(crate) n_res_until: Vec<f32>,
    pub(crate) n_prio_eta: Vec<f32>,
    pub(crate) n_prio_step: Vec<u32>,
    pub(crate) p: ped::Peds,
    /// per edge: the first person crossing it (a list through Peds::cnext), and the edges that have one
    pub(crate) e_cross: Vec<u32>,
    pub(crate) cross_edges: Vec<u32>,
    /// people on each side of each edge, and the standing spots in use
    pub(crate) eside_n: Vec<u8>,
    pub(crate) spot_live: Vec<u32>,
    pub(crate) b: birds::Birds,
    pub(crate) out: Vec<f32>,
    pub(crate) n_events: usize,
    /// horns sounded since the last snapshot: place (east, north, height) and voice
    pub(crate) events: [[f32; 4]; 8],
    pub(crate) last_honk: f32,
    pub(crate) scratch: Vec<u16>,
    pub(crate) honks: u32,
    /// the far tier: dots on the major roads beyond the simulated radius (flow.rs)
    pub(crate) flow: flow::Flow,
}

#[wasm_bindgen]
impl Sim {
    /// `data`: traffic.bin after gunzip. `cfg`: vehicle cap, vehicle radius, people cap, people radius, bird cap,
    /// detail, texture width, texture rows, people variants, dog cap, vehicle ceiling, people ceiling, parked-car cap,
    /// the far traffic's radius and its cap of records (flow.rs; absent or 0 = none).
    /// `models`: length and width per vehicle model. `clips`: row, frames, stride per clip. `variants`: woman (0 / 1),
    /// walk clip, what it wears (ped.rs VK_*), its closed shoe (0 trainer, 1 leather, 2 flat), its stride against the
    /// rig's and its skeleton's first clip row, per people variant (VT numbers each: src/npc/assets.ts VTAB).
    #[wasm_bindgen(constructor)]
    pub fn new(data: &[u8], cfg: &[f32], models: &[f32], clips: &[f32], variants: &[f32], seed: u32) -> Sim {
        let g = Graph::parse(data).unwrap_or_default();
        let c = |k: usize| cfg.get(k).copied().unwrap_or(0.0);
        let cfg = Cfg {
            veh_cap: c(0) as usize, veh_radius: c(1), ped_cap: c(2) as usize, ped_radius: c(3), bird_cap: c(4) as usize,
            detail: c(5) as usize, tex_w: (c(6) as usize).max(64), tex_rows: (c(7) as usize).max(2),
            n_variant: (c(8) as usize).clamp(1, MAX_VARIANT), dog_cap: c(9) as usize, veh_agl: c(10), ped_agl: c(11),
            park_cap: c(12) as usize, ped_close: c(15),
        };
        // a model's length, width and wheel radius
        let mut model_len = [4.6; N_MODEL];
        let mut model_wid = [1.8; N_MODEL];
        let mut model_wr = [0.32; N_MODEL];
        for m in 0..N_MODEL.min(models.len() / 3) {
            model_len[m] = models[m * 3];
            model_wid[m] = models[m * 3 + 1];
            model_wr[m] = models[m * 3 + 2].max(0.1);
        }
        let mut clip = [[0.0, 30.0, 0.0]; N_CLIP];
        for k in 0..N_CLIP.min(clips.len() / 3) {
            clip[k] = [clips[k * 3], clips[k * 3 + 1].max(1.0), clips[k * 3 + 2]];
        }
        const VT: usize = 6;
        let (mut var_f, mut var_walk, mut var_kind, mut var_shoe) = ([0u8; MAX_VARIANT], [0u8; MAX_VARIANT], [0u16; MAX_VARIANT], [0u8; MAX_VARIANT]);
        let (mut var_stride, mut var_row) = ([1.0f32; MAX_VARIANT], [0.0f32; MAX_VARIANT]);
        for k in 0..MAX_VARIANT.min(variants.len() / VT) {
            var_f[k] = variants[k * VT] as u8;
            var_walk[k] = (variants[k * VT + 1] as usize).min(N_CLIP - 1) as u8;
            var_kind[k] = variants[k * VT + 2] as u16;
            var_shoe[k] = variants[k * VT + 3] as u8;
            var_stride[k] = variants[k * VT + 4].max(0.5);
            var_row[k] = variants[k * VT + 5].max(0.0);
        }
        let (ne, nn) = (g.n_edges(), g.nx.len());
        let spots = g.sx.len();
        let vg_n = (cfg.veh_radius * 2.5 / veh::VCELL) as usize + 2;
        Sim {
            k: park::Parked::new(cfg.park_cap, g.kx.len()),
            vg_n, vg_x0: 0.0, vg_y0: 0.0, vg_start: vec![0; vg_n * vg_n + 1], vg_fill: vec![0; vg_n * vg_n], vg_items: vec![0; cfg.veh_cap + 1],
            w_live: vec![0; g.wx.len() / 32 + 1],
            rng: Rng(seed | 1), cfg, cam: Cam::default(), t: 0.0, sig_t: 0.0, step_no: 0, warm: 3.0, last_cam: (f32::MAX, f32::MAX),
            scan: 0, e_stamp: vec![0; ne], model_len, model_wid, model_wr, clip, var_f, var_walk, var_kind, var_shoe, var_stride, var_row, hair_w: [ped::HAIR_M, ped::HAIR_F], pal: ped::palettes(), var_w: [1.0; MAX_VARIANT], var_print: [1.0; MAX_VARIANT], beach_share: 0.3,
            v: veh::Vehicles::new(cfg.veh_cap),
            de_head: vec![NONE; ne * 2], de_tail: vec![NONE; ne * 2], de_n: vec![0; ne * 2],
            n_res_de: vec![NONE; nn], n_res_until: vec![0.0; nn], n_prio_eta: vec![0.0; nn], n_prio_step: vec![0; nn],
            p: ped::Peds::new(cfg.ped_cap + cfg.dog_cap),
            e_cross: vec![NONE; ne], cross_edges: Vec::with_capacity(64), eside_n: vec![0; ne * 2],
            spot_live: vec![0; spots / 32 + 1],
            b: birds::Birds::new(cfg.bird_cap),
            out: vec![0.0; cfg.tex_w * cfg.tex_rows * 4],
            n_events: 0, events: [[0.0; 4]; 8], last_honk: -100.0, scratch: vec![0; (cfg.veh_cap + cfg.park_cap).max(cfg.ped_cap + cfg.dog_cap) + 1],
            honks: 0, flow: flow::Flow::new(&g, c(13), c(14) as usize), g,
        }
    }

    /// false when the data was not a lane graph this build reads
    pub fn ok(&self) -> bool {
        !self.g.ea.is_empty()
    }

    // ---- the host writes ground heights straight into these: the standing, bird, parking and wander points once at
    // load, the roads' profiles as they come into use
    pub fn n_points(&self) -> usize { self.g.px.len() }
    pub fn n_spots(&self) -> usize { self.g.sx.len() }
    pub fn sx_ptr(&self) -> *const f32 { self.g.sx.as_ptr() }
    pub fn sy_ptr(&self) -> *const f32 { self.g.sy.as_ptr() }
    pub fn sz_ptr(&mut self) -> *mut f32 { self.g.sz.as_mut_ptr() }
    /// Height profiles of the roads coming into use: lay out up to `max` sample points (east in `qx`, north in `qy`;
    /// `qz` NaN where the host is to write its terrain's height, a deck's own height elsewhere; `qh` = 1 where the
    /// ground as it was beside a cutting is meant), and, once they are written, keep them
    pub fn profile_begin(&mut self, max: usize) -> usize { self.g.profile_begin(max) }
    pub fn profile_commit(&mut self) { self.g.profile_commit() }
    pub fn qx_ptr(&self) -> *const f32 { self.g.qx.as_ptr() }
    pub fn qy_ptr(&self) -> *const f32 { self.g.qy.as_ptr() }
    pub fn qz_ptr(&mut self) -> *mut f32 { self.g.qz.as_mut_ptr() }
    pub fn qh_ptr(&self) -> *const u8 { self.g.qh.as_ptr() }
    pub fn n_parking(&self) -> usize { self.g.kx.len() }
    pub fn kx_ptr(&self) -> *const f32 { self.g.kx.as_ptr() }
    pub fn ky_ptr(&self) -> *const f32 { self.g.ky.as_ptr() }
    pub fn kz_ptr(&mut self) -> *mut f32 { self.g.kz.as_mut_ptr() }
    pub fn n_wander(&self) -> usize { self.g.wx.len() }
    pub fn wx_ptr(&self) -> *const f32 { self.g.wx.as_ptr() }
    pub fn wy_ptr(&self) -> *const f32 { self.g.wy.as_ptr() }
    pub fn wz_ptr(&mut self) -> *mut f32 { self.g.wz.as_mut_ptr() }
    pub fn n_bird_spots(&self) -> usize { self.g.bx.len() }
    pub fn bx_ptr(&self) -> *const f32 { self.g.bx.as_ptr() }
    pub fn by_ptr(&self) -> *const f32 { self.g.by.as_ptr() }
    pub fn bz_ptr(&mut self) -> *mut f32 { self.g.bz.as_mut_ptr() }

    /// the snapshot: a float texture's worth of instance records, its first row the header (src/npc/layout.ts)
    pub fn out_ptr(&self) -> *const f32 { self.out.as_ptr() }
    pub fn out_len(&self) -> usize { self.out.len() }

    pub fn vehicles(&self) -> usize { self.v.n }
    pub fn people(&self) -> usize { self.p.n }
    pub fn birds(&self) -> usize { self.b.count() }
    pub fn honks(&self) -> u32 { self.honks }

    /// Signals set while the game runs (placed.rs): what a traffic light at (x, y) would control, then its stop lines
    /// and timing, or taken away
    pub fn signal_probe(&self, x: f32, y: f32, reach: f32) -> Vec<f32> { self.g.signal_probe(x, y, reach) }
    pub fn signal_set(&mut self, des: &[u32], stops: &[f32], timing: &[f32]) { self.g.signal_set(des, stops, timing) }
    pub fn signal_clear(&mut self, des: &[u32]) { self.g.signal_clear(des) }

    /// Advance by `dt` seconds of game time (whole steps, at most three) and write the snapshot. `sig_t` is the
    /// signals' clock. The camera: position (east, north, height), velocity, view direction (east, north, up), the
    /// cosine of the view cone's half angle, height above ground, night (0 / 1).
    #[allow(clippy::too_many_arguments)]
    /// How common each hairstyle is from now on (people dressed after this): a man's eight then a woman's, as relative
    /// weights (the editor's hair library). Fewer than sixteen, or none above zero for a sex: that sex's as built.
    pub fn set_hair_weights(&mut self, w: &[f32]) {
        for sex in 0..2 {
            if w.len() < 16 {
                break;
            }
            let ws: Vec<u32> = (0..8).map(|k| (w[sex * 8 + k].max(0.0) * 10.0).round() as u32).collect();
            self.hair_w[sex] = if ws.iter().sum::<u32>() > 0 { [ws[0], ws[1], ws[2], ws[3], ws[4], ws[5], ws[6], ws[7]] }
                else if sex == 0 { ped::HAIR_M } else { ped::HAIR_F };
        }
    }

    /// A clothing palette (ped.rs P_*) from now on: its colours as 0xRRGGBB numbers (exact in a float). None: as built.
    pub fn set_palette(&mut self, k: usize, colours: &[f32]) {
        if k >= ped::N_PAL {
            return;
        }
        self.pal[k] = if colours.is_empty() { ped::palettes()[k].clone() } else { colours.iter().map(|&c| (c.max(0.0) as u32) & 0xFF_FFFF).collect() };
    }

    /// How common each people variant is (relative weights, in the order the variants were given), the share of its
    /// prints that stay (0 .. 1), and the share of the people at a beach who wear the beach's own clothes.
    pub fn set_outfits(&mut self, weights: &[f32], prints: &[f32], beach: f32) {
        for v in 0..MAX_VARIANT {
            self.var_w[v] = weights.get(v).copied().unwrap_or(1.0).max(0.0);
            self.var_print[v] = prints.get(v).copied().unwrap_or(1.0).clamp(0.0, 1.0);
        }
        self.beach_share = beach.clamp(0.0, 1.0);
    }

    pub fn step(&mut self, dt: f32, sig_t: f32, cx: f32, cy: f32, cz: f32, vx: f32, vy: f32, fx: f32, fy: f32, fz: f32,
        cos_half: f32, agl: f32, night: f32) -> u32 {
        self.cam = Cam { x: cx, y: cy, z: cz, vx, vy, fx, fy, fz, cos_half, agl, night };
        // a jump of the camera: fill the new place at once, wherever it looks
        let (lx, ly) = self.last_cam;
        if (cx - lx).abs() + (cy - ly).abs() > 400.0 {
            self.warm = 2.5;
        }
        self.last_cam = (cx, cy);
        let steps = ((dt / STEP + 0.5) as u32).clamp(1, 3);
        self.sig_t = sig_t;
        for _ in 0..steps {
            self.t += STEP;
            self.step_no = self.step_no.wrapping_add(1);
            self.warm = (self.warm - STEP).max(0.0);
            let veh_on = self.cfg.veh_cap > 0 && agl < self.cfg.veh_agl;
            let ped_on = self.cfg.ped_cap > 0 && agl < self.cfg.ped_agl;
            if ped_on {
                if self.step_no % 8 == 3 || self.warm > 0.0 {
                    self.spawn_peds();
                }
                self.step_peds();
            } else if self.p.n > 0 {
                self.clear_peds();
            }
            if veh_on {
                if self.step_no % 4 == 1 || self.warm > 0.0 {
                    self.spawn_vehicles();
                }
                self.step_vehicles();
                if self.cfg.park_cap > 0 && (self.step_no % 20 == 11 || self.warm > 0.0) {
                    self.step_parked();
                }
            } else if self.v.n > 0 {
                self.clear_vehicles();
                self.k.n = 0;
                for b in self.k.live.iter_mut() {
                    *b = 0;
                }
            }
            if self.cfg.bird_cap > 0 {
                self.step_birds();
            }
        }
        self.write_out();
        steps
    }
}

#[wasm_bindgen]
impl Sim {
    /// a line about the traffic's state, for the checks: mean speed, how many stand still and why
    pub fn report(&self) -> String {
        let v = &self.v;
        let (mut n, mut speed, mut still, mut long_still) = (0u32, 0.0f32, 0u32, 0u32);
        let mut why = [0u32; 5];
        for i in 0..v.hi {
            if v.alive[i] {
                n += 1;
                speed += v.v[i];
                if v.v[i] < 0.3 { still += 1 }
                if v.still[i] > 20.0 { long_still += 1; why[v.why[i] as usize % 5] += 1 }
            }
        }
        let p = &self.p;
        let (mut walk, mut wait, mut cross, mut stand, mut dogs) = (0, 0, 0, 0, 0);
        for i in 0..p.hi {
            if p.alive[i] {
                match p.state[i] { 0 | 4 => walk += 1, 1 => wait += 1, 2 => cross += 1, _ => stand += 1 }
                if p.flags[i] & ped::PF_DOG != 0 && p.kind[i] == ped::K_WALK { dogs += 1 }
            }
        }
        format!("mean {:.1} m/s, {} still ({} over 20 s: free/car/signal/give-way/person {:?}) | walking {} waiting {} crossing {} standing {} with dogs {} strays {}",
            if n > 0 { speed / n as f32 } else { 0.0 }, still, long_still, why, walk, wait, cross, stand, dogs, p.n_stray)
    }
}

/// for the native checks (examples/simcheck.rs): not part of the module the game loads
#[cfg(not(target_arch = "wasm32"))]
impl Sim {
    /// vehicles on these directed edges, and of them those standing for a signal (examples/sigcheck.rs)
    pub fn signal_held(&self, des: &[u32]) -> (u32, u32) {
        let v = &self.v;
        let (mut on, mut held) = (0, 0);
        for i in 0..v.hi {
            if v.alive[i] && des.contains(&v.de[i]) {
                on += 1;
                if v.why[i] == 2 && v.v[i] < 0.5 { held += 1 }
            }
        }
        (on, held)
    }
    /// the signal approach at the end of a directed edge (0xFFFF none)
    pub fn edge_signal(&self, de: u32) -> u16 { self.g.esig[(de >> 1) as usize][(de & 1) as usize] }

    /// every corner of the roads' centre lines: its turn (degrees) and the lengths of the pieces either side (m)
    /// (examples/lanecheck.rs)
    pub fn bends(&self) -> Vec<[f32; 3]> {
        let g = &self.g;
        let mut out = Vec::new();
        for e in 0..g.elen.len() {
            let (p0, pn) = (g.ep0[e] as usize, g.epn[e] as usize);
            for k in 1..pn.saturating_sub(1) {
                let (i, j, l) = (p0 + k - 1, p0 + k, p0 + k + 1);
                let (ax, ay, bx, by) = (g.px[j] - g.px[i], g.py[j] - g.py[i], g.px[l] - g.px[j], g.py[l] - g.py[j]);
                let (la, lb) = ((ax * ax + ay * ay).sqrt(), (bx * bx + by * by).sqrt());
                if la < 1e-3 || lb < 1e-3 { continue }
                let c = ((ax * bx + ay * by) / (la * lb)).clamp(-1.0, 1.0);
                out.push([c.acos().to_degrees(), la, lb]);
            }
        }
        out
    }

    /// a person's place and facing, if the slot is in use: x, y (m), heading (three's yaw) (examples/lanecheck.rs)
    pub fn ped_pose(&self, i: usize) -> Option<[f32; 3]> {
        let p = &self.p;
        if i >= p.hi || !p.alive[i] { return None }
        Some([p.x[i], p.y[i], p.h[i]])
    }
    /// the people's slots in use (examples/lanecheck.rs)
    pub fn ped_hi(&self) -> usize { self.p.hi }

    /// the vehicles' slots in use (examples/lanecheck.rs)
    pub fn veh_hi(&self) -> usize { self.v.hi }
    /// a vehicle's place and state, if its slot is in use: x, y (m), heading (three's yaw), speed (m/s), how far right
    /// of its lane's middle it is (m), its front wheels' steer (radians), its lane, its edge (examples/lanecheck.rs)
    pub fn veh_pose(&self, i: usize) -> Option<[f32; 8]> {
        let v = &self.v;
        if i >= v.hi || !v.alive[i] { return None }
        Some([v.x[i], v.y[i], v.h[i], v.v[i], v.shift[i] + v.pull[i], v.steer[i], v.lane[i] as f32, v.de[i] as f32])
    }
    /// more of it: how far along its edge and the edge's length (m), how far through a lane change (1 none), its pull
    /// (m), whether its road is squeezed there, the lane change's length (m) (examples/lanecheck.rs)
    pub fn veh_more(&self, i: usize) -> [f32; 6] {
        let v = &self.v;
        [v.s[i], self.g.elen[(v.de[i] >> 1) as usize], v.lc_p[i], v.pull[i], self.g.squeeze(v.de[i], v.s[i]), v.lc_len[i]]
    }

    /// how much of the squeezes' arena is in use (samples)
    pub fn sq_used(&self) -> usize { self.g.sq.len() }

    /// the pairs of moving vehicles whose bodies (less 15 cm all round) overlap now, lower slot first
    pub fn overlap_pairs(&self) -> Vec<(u32, u32)> {
        let v = &self.v;
        let mut out = Vec::new();
        for i in 0..v.hi {
            if !v.alive[i] { continue }
            for j in (i + 1)..v.hi {
                if !v.alive[j] || (v.x[j] - v.x[i]).abs() > 16.0 || (v.y[j] - v.y[i]).abs() > 16.0 { continue }
                let (a, b) = ((v.x[i], v.y[i], v.fe[i], v.fn_[i], v.len[i] * 0.5 - 0.15, v.wid[i] * 0.5 - 0.15), (v.x[j], v.y[j], v.fe[j], v.fn_[j], v.len[j] * 0.5 - 0.15, v.wid[j] * 0.5 - 0.15));
                let (dx, dy) = (b.0 - a.0, b.1 - a.1);
                let mut apart = false;
                for &(ux, uy) in &[(a.2, a.3), (-a.3, a.2), (b.2, b.3), (-b.3, b.2)] {
                    let ra = (a.2 * ux + a.3 * uy).abs() * a.4 + (-a.3 * ux + a.2 * uy).abs() * a.5;
                    let rb = (b.2 * ux + b.3 * uy).abs() * b.4 + (-b.3 * ux + b.2 * uy).abs() * b.5;
                    if (dx * ux + dy * uy).abs() > ra + rb { apart = true }
                }
                if !apart { out.push((i as u32, j as u32)) }
            }
        }
        out
    }

    /// one vehicle's state in a line, and how it sees another
    pub fn describe(&self, q: usize, other: usize) -> String {
        let v = &self.v;
        let e = (v.de[q] >> 1) as usize;
        let (dx, dy) = (v.x[other] - v.x[q], v.y[other] - v.y[q]);
        format!("#{} kind {} de {} (cls {} lanes {}/{} hw {:.1}) lane {} s {:.1}/{:.1} v {:.1} why {} jam {:.1} from {} next {} nl {} bend {:.2} age {:.0} | other {:.1} ahead {:.1} right", q, v.kind[q], v.de[q], self.g.ecls[e],
            self.g.lanes(v.de[q]), self.g.lanes(v.de[q] ^ 1), self.g.ehw[e], v.lane[q], v.s[q], self.g.elen[e], v.v[q], v.why[q], v.jam[q], v.from_de[q] as i64, v.next_de[q] as i64, v.next_lane[q], v.bend[q],
            self.t - v.born[q], dx * v.fe[q] + dy * v.fn_[q], dx * v.fn_[q] - dy * v.fe[q])
    }

    /// (slot's edge, the edge it is bound for, its speed, what it held for, how long it has been getting nowhere)
    pub fn brief(&self, q: usize) -> (u32, u32, f32, u8, f32, f32) {
        (self.v.de[q], self.v.next_de[q], self.v.v[q], self.v.why[q], self.v.jam[q], self.t - self.v.born[q])
    }

    /// Vehicles standing in each other: pairs whose bodies (less 15 cm all round) overlap, for the checks. Counted
    /// apart: both on the move or one of them, both standing; and one of the pair parked. Then, of the moving
    /// vehicles in such a pair, what each last held back for (free/car/signal/give-way/person/stop) and how many had
    /// stood over nine seconds before they went.
    pub fn overlap_report(&self, detail: usize) -> String {
        let v = &self.v;
        let k = &self.k;
        let n_all = v.hi + k.n;
        let at = |i: usize| -> (f32, f32, f32, f32, f32, f32) {
            if i < v.hi { (v.x[i], v.y[i], v.fe[i], v.fn_[i], v.len[i] * 0.5 - 0.15, v.wid[i] * 0.5 - 0.15) }
            else {
                let q = i - v.hi;
                let m = k.kind[q] as usize;
                // (a parked car's yaw is the shader's: the way it faces is east sin, north -cos)
                (k.x[q], k.y[q], k.h[q].sin(), -k.h[q].cos(), self.model_len[m] * 0.5 - 0.15, self.model_wid[m] * 0.5 - 0.15)
            }
        };
        // boxes apart if a side of either separates them
        let apart = |a: (f32, f32, f32, f32, f32, f32), b: (f32, f32, f32, f32, f32, f32)| -> bool {
            let (dx, dy) = (b.0 - a.0, b.1 - a.1);
            for &(ux, uy) in &[(a.2, a.3), (-a.3, a.2), (b.2, b.3), (-b.3, b.2)] {
                let ra = (a.2 * ux + a.3 * uy).abs() * a.4 + (-a.3 * ux + a.2 * uy).abs() * a.5;
                let rb = (b.2 * ux + b.3 * uy).abs() * b.4 + (-b.3 * ux + b.2 * uy).abs() * b.5;
                if (dx * ux + dy * uy).abs() > ra + rb { return true }
            }
            false
        };
        let (mut moving, mut standing, mut parked, mut pushed) = (0u32, 0u32, 0u32, 0u32);
        let mut lines = String::new();
        let mut shown = 0usize;
        let mut why = [0u32; 6];
        // how the two of a pair stand to each other: same road and lane, same road another lane, one on the road the
        // other is about to join, both about to join the same road, opposite ways on one road, roads that share a
        // junction otherwise, roads that share none
        let mut rel = [0u32; 7];
        let node = |de: u32| -> (u32, u32) { (self.g.end_node(de ^ 1), self.g.end_node(de)) };
        for i in 0..v.hi {
            if !v.alive[i] { continue }
            let a = at(i);
            for j in (i + 1)..n_all {
                if j < v.hi && !v.alive[j] { continue }
                let b = at(j);
                if (b.0 - a.0).abs() > 16.0 || (b.1 - a.1).abs() > 16.0 || apart(a, b) { continue }
                if j >= v.hi { parked += 1 } else if v.v[i] > 0.3 || v.v[j] > 0.3 { moving += 1 } else { standing += 1 }
                if j < v.hi {
                    let (di, dj) = (v.de[i], v.de[j]);
                    let (ni, nj) = (node(di), node(dj));
                    let k = if di == dj { if v.lane[i] == v.lane[j] { 0 } else { 1 } }
                        else if v.next_de[i] == dj || v.next_de[j] == di { 2 }
                        else if v.next_de[i] != crate::util::NONE && v.next_de[i] == v.next_de[j] { 3 }
                        else if di == dj ^ 1 { 4 }
                        else if ni.0 == nj.0 || ni.0 == nj.1 || ni.1 == nj.0 || ni.1 == nj.1 { 5 } else { 6 };
                    rel[k] += 1;
                    if shown < detail && k == 5 {
                        shown += 1;
                        let (dx, dy) = (b.0 - a.0, b.1 - a.1);
                        lines += &format!("\n      apart {:.1} m; #{} sees the other {:.1} ahead {:.1} to its right, headings differ {:.0} deg", (dx * dx + dy * dy).sqrt(), i, dx * a.2 + dy * a.3, dx * a.3 - dy * a.2,
                            (a.2 * b.2 + a.3 * b.3).clamp(-1.0, 1.0).acos().to_degrees());
                        for &q in &[i, j] {
                            let e = (v.de[q] >> 1) as usize;
                            lines += &format!("\n      #{} kind {} de {} (class {}, lanes {}/{}, half-width {:.1}) lane {} s {:.1}/{:.1} v {:.1} why {} still {:.1} jam {:.1} from {} next {} bend {:.2}", q, v.kind[q], v.de[q], self.g.ecls[e],
                                self.g.lanes(v.de[q]), self.g.lanes(v.de[q] ^ 1), self.g.ehw[e], v.lane[q], v.s[q], self.g.elen[e], v.v[q], v.why[q], v.still[q], v.jam[q], v.from_de[q] as i64, v.next_de[q] as i64, v.bend[q]);
                        }
                        lines += "\n      --";
                    }
                }
                for &q in &[i, j] {
                    if q < v.hi && (v.v[q] > 0.3 || j >= v.hi) {
                        why[v.why[q] as usize % 6] += 1;
                        if v.pushed[q] { pushed += 1 }
                    }
                }
            }
        }
        format!("overlapping pairs: {} moving, {} standing, {} with a parked car; of those moving, held for {:?}, {} after waiting it out; pairs by relation {:?}{}", moving, standing, parked, why, pushed, rel, lines)
    }
}
