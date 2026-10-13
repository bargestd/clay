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
pub const MAX_VARIANT: usize = 8;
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
    /// clip rows, lengths (frames) and strides (m a cycle; 0 = not a walk)
    pub(crate) clip: [[f32; 3]; N_CLIP],
    /// per people variant: 1 = a woman, and its walk clip
    pub(crate) var_f: [u8; MAX_VARIANT],
    pub(crate) var_walk: [u8; MAX_VARIANT],
    pub(crate) var_kind: [u8; MAX_VARIANT],
    pub(crate) var_shoe: [u8; MAX_VARIANT],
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
    pub(crate) scratch: Vec<u8>,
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
    /// walk clip, what it wears (ped.rs VK_*), its closed shoe (0 trainer, 1 leather, 2 flat), per people variant.
    #[wasm_bindgen(constructor)]
    pub fn new(data: &[u8], cfg: &[f32], models: &[f32], clips: &[f32], variants: &[f32], seed: u32) -> Sim {
        let g = Graph::parse(data).unwrap_or_default();
        let c = |k: usize| cfg.get(k).copied().unwrap_or(0.0);
        let cfg = Cfg {
            veh_cap: c(0) as usize, veh_radius: c(1), ped_cap: c(2) as usize, ped_radius: c(3), bird_cap: c(4) as usize,
            detail: c(5) as usize, tex_w: (c(6) as usize).max(64), tex_rows: (c(7) as usize).max(2),
            n_variant: (c(8) as usize).clamp(1, MAX_VARIANT), dog_cap: c(9) as usize, veh_agl: c(10), ped_agl: c(11),
            park_cap: c(12) as usize,
        };
        let mut model_len = [4.6; N_MODEL];
        let mut model_wid = [1.8; N_MODEL];
        for m in 0..N_MODEL.min(models.len() / 2) {
            model_len[m] = models[m * 2];
            model_wid[m] = models[m * 2 + 1];
        }
        let mut clip = [[0.0, 30.0, 0.0]; N_CLIP];
        for k in 0..N_CLIP.min(clips.len() / 3) {
            clip[k] = [clips[k * 3], clips[k * 3 + 1].max(1.0), clips[k * 3 + 2]];
        }
        let (mut var_f, mut var_walk, mut var_kind, mut var_shoe) = ([0u8; MAX_VARIANT], [0u8; MAX_VARIANT], [0u8; MAX_VARIANT], [0u8; MAX_VARIANT]);
        for k in 0..MAX_VARIANT.min(variants.len() / 4) {
            var_f[k] = variants[k * 4] as u8;
            var_walk[k] = (variants[k * 4 + 1] as usize).min(N_CLIP - 1) as u8;
            var_kind[k] = variants[k * 4 + 2] as u8;
            var_shoe[k] = variants[k * 4 + 3] as u8;
        }
        let (ne, nn) = (g.n_edges(), g.nx.len());
        let spots = g.sx.len();
        let vg_n = (cfg.veh_radius * 2.5 / veh::VCELL) as usize + 2;
        Sim {
            k: park::Parked::new(cfg.park_cap, g.kx.len()),
            vg_n, vg_x0: 0.0, vg_y0: 0.0, vg_start: vec![0; vg_n * vg_n + 1], vg_fill: vec![0; vg_n * vg_n], vg_items: vec![0; cfg.veh_cap + 1],
            w_live: vec![0; g.wx.len() / 32 + 1],
            rng: Rng(seed | 1), cfg, cam: Cam::default(), t: 0.0, sig_t: 0.0, step_no: 0, warm: 3.0, last_cam: (f32::MAX, f32::MAX),
            scan: 0, e_stamp: vec![0; ne], model_len, model_wid, clip, var_f, var_walk, var_kind, var_shoe,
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

    /// Advance by `dt` seconds of game time (whole steps, at most three) and write the snapshot. `sig_t` is the
    /// signals' clock. The camera: position (east, north, height), velocity, view direction (east, north, up), the
    /// cosine of the view cone's half angle, height above ground, night (0 / 1).
    #[allow(clippy::too_many_arguments)]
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
