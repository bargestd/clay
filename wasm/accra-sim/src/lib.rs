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
pub mod board;
mod crowd;
pub mod cull;
pub mod walls;
pub mod lamps;
mod edits;
mod flow;
pub mod game;
mod gaze;
pub mod graph;
mod hawk;
mod mind;
mod out;
mod park;
mod pathgeom;
mod pathlines;
mod ped;
mod placed;
mod rides;
mod sit;
mod sound;
mod stand;
mod tilt;
mod foot;
mod nofoot;
mod own;
pub mod touch;
pub mod util;
mod veh;

use graph::Graph;
use util::{Rng, NONE};
use wasm_bindgen::prelude::*;

/// the simulation step (s)
pub const STEP: f32 = 0.05;
/// vehicle roles (how a vehicle behaves: its lanes, stops, pace and horn), each with its own built model in the first
/// N_ROLE model slots, in this order (src/npc/assets.ts keeps the same); the converted cars come after them, each
/// playing one of the roles (src/npc/layout.ts MODELS)
pub const N_ROLE: usize = 8;
/// model slots (40 since 28 Oct 2026: the eight built ones, the G-wagon and the Cybertruck, and Kobina's low-poly picks;
/// 48 since 7 Nov 2026, with the police vehicles and the ARCADE motorbikes)
pub const N_MODEL: usize = 48;
/// a model's numbers from the page: length, width, wheel radius, role, how common among its role's (0 = never)
pub const MODEL_STRIDE: usize = 5;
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
pub const N_CLIP: usize = 128;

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
    /// within this many metres the moving vehicles' drivers are drawn (Quality.lifeDriver; 0 = none): out.rs copies
    /// those vehicles' records into the drivers' groups
    pub driver_r: f32,
    /// beyond this many metres the converted cars are drawn at their outer level, to the near level's end
    /// (Quality.lifeCarOuter; 0 = none): out.rs B_VEH_OUT
    pub veh_outer: f32,
    /// within this many metres a person's hairstyle is drawn as its cards (Quality.hairCards; 0 = never): out.rs lists
    /// the people within it by the style they wear (H_HAIR)
    pub hair_r: f32,
    /// hawkers at red lights at most, and twice as many people on foot with a load (Quality.hawkers; 0 = none: hawk.rs);
    /// within these many metres a load is drawn as its near and its middle piece (out.rs H_LOAD; 0 = not at all)
    pub hawkers: usize,
    /// people at the page's stands at most (Quality.tradePeople)
    pub stand_people: usize,
    pub load_near: f32,
    pub load_far: f32,
    /// and as its closest (Quality.tradeClose; 0: there is none)
    pub load_close: f32,
    /// what a drinker holds is drawn to these many metres, a mesh each (out.rs H_HELD; Quality.drinks; 0 = not at all)
    pub held: [f32; out::HELD_LISTS],
    /// people at most drawn as the full model (Quality.lifeFull, an Adam person's LOD 0), then as the near one
    /// (Quality.lifeNear), and with the full hair (Quality.hairFull), the nearest ahead of the camera first (out.rs
    /// rank_people)
    pub full_n: usize,
    pub near_n: usize,
    pub hair_full: usize,
}

impl Cfg {
    /// people on the street at most, the stands' own on top of them (`ped_cap` is all of them)
    pub fn street_cap(&self) -> usize {
        self.ped_cap - self.stand_people
    }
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
    /// seconds between the last snapshot and this one (out.rs sip)
    pub(crate) span: f32,
    pub(crate) warm: f32,
    /// a project's own street in place of the city's (own.rs); None: the city
    pub(crate) own: Option<own::Own>,
    pub(crate) last_cam: (f32, f32),
    pub(crate) scan: u32,
    pub(crate) e_stamp: Vec<u32>,
    pub(crate) model_len: [f32; N_MODEL],
    pub(crate) model_wid: [f32; N_MODEL],
    pub(crate) model_wr: [f32; N_MODEL],
    pub(crate) model_role: [u8; N_MODEL],
    pub(crate) model_w: [f32; N_MODEL],
    /// how often each model is the one a taxi is (the editor's vehicles' viewer: set_model_taxi), and their sum (0: a
    /// taxi is a sedan or a hatchback by the models' weights, as built)
    pub(crate) taxi_w: [f32; N_MODEL],
    pub(crate) taxi_sum: f32,
    pub(crate) role_w: [f32; N_ROLE],
    /// clip rows, lengths (frames) and strides (m a cycle; 0 = not a walk)
    pub(crate) clip: [[f32; 3]; N_CLIP],
    /// what the picture has of each: its rows, how many a frame (`set_clips`; before it a row is a frame), and its flags and
    /// legs (accra-clips store.rs F_*, a bit a pose of seat.rs)
    pub(crate) clip_rows: [[f32; 2]; N_CLIP],
    pub(crate) clip_is: [(u16, u32); N_CLIP],
    /// shots heard: where (east, north), how far off, until when (Sim::t)
    pub(crate) alarm: [f32; 4],
    /// the poses of legs, each body's hip joints' height at rest, and the rows a body has
    pub(crate) sits: Vec<accra_clips::seat::Pose>,
    pub(crate) mids: Vec<f32>,
    /// which way the head goes in each motion of those who sit (gaze.rs)
    pub(crate) looks: gaze::Looks,
    pub(crate) rows: f32,
    /// per people variant: 1 = a woman, and its walk clip
    pub(crate) var_f: [u8; MAX_VARIANT],
    pub(crate) var_walk: [u8; MAX_VARIANT],
    pub(crate) var_kind: [u16; MAX_VARIANT],
    pub(crate) var_shoe: [u8; MAX_VARIANT],
    /// how far its stride carries it against the rig's, and its skeleton's first clip row (the Sketchfab people's own)
    pub(crate) var_stride: [f32; MAX_VARIANT],
    pub(crate) var_row: [f32; MAX_VARIANT],
    /// Adam's people (src/npc/outfits.ts; Kobina, 6 Dec 2026): the variants are slots, each one outfit of a body,
    /// streamed in and out by the page; set_slots says what each holds. `hum`: they are in use (dress_human dresses
    /// everyone in a live slot's outfit, ped.rs); `slot`: each slot's numbers (ped.rs Slot); `slot_ver`: the table's
    /// version, given back in the snapshot with how many people wear each slot (out.rs H_WEAR), so the page swaps a
    /// slot's outfit only once no one wears it
    pub(crate) hum: bool,
    pub(crate) slot: [ped::Slot; MAX_VARIANT],
    pub(crate) slot_ver: f32,
    /// how common each hairstyle is, a man's eight and a woman's (ped.rs HAIR_M, HAIR_F; the editor's hair library
    /// changes them: set_hair_weights)
    pub(crate) hair_w: [[u32; 8]; 2],
    /// the clothing palettes (ped.rs P_*: set_palette), how common each outfit is (ped.rs OUTFITS), the share of the
    /// grown people who are men, and the share of the people at a beach in the beach's own (the editor's clothing
    /// library: set_wardrobe)
    pub(crate) pal: [Vec<u32>; ped::N_PAL],
    pub(crate) beach_share: f32,
    /// how high the sea stands now (m, set_sea): nobody goes to a place on a beach deeper under it than ped.rs WADE
    pub(crate) sea: f32,
    pub(crate) out_w: [f32; ped::N_OUTFIT],
    pub(crate) men_share: f32,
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
    /// the lane of the road beyond that the vehicle holding the node is bound for (at a merge only that lane stands)
    pub(crate) n_res_lane: Vec<u8>,
    pub(crate) n_prio_eta: Vec<f32>,
    pub(crate) n_prio_step: Vec<u32>,
    /// whether the soonest said there came from a light's green (a car let into a junction by its light: one already
    /// inside the junction's box goes on before it, veh.rs)
    pub(crate) n_prio_sig: Vec<bool>,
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
    /// roads found blocked across by a driver who turned round there (veh.rs turn_round): directed edge and until when;
    /// those choosing their way at a junction avoid them
    pub(crate) closed: [(u32, f32); veh::CLOSED_CAP],
    /// the checks' A/B on one build (examples/streetcheck.rs, street_off; 0 in the game): 1 the boxes walkers go round
    /// (crowd.rs), 2 the room beside the roads (walkroom.bin), 4 crossing walkers' reactions to a vehicle coming
    pub(crate) street_off: u32,
    pub(crate) scratch: Vec<u16>,
    /// each person's class at this snapshot (cull.rs; Quality.lifeCull)
    pub(crate) pcls: Vec<u8>,
    /// the drivers drawn this snapshot: where their vehicle's record is (texel x 4) and their sex in the low bit (out.rs)
    pub(crate) drv: Vec<u32>,
    /// the people whose hairstyle is drawn as cards this snapshot: their record's first texel << 4 | their style
    /// (out.rs, cleared each snapshot)
    pub(crate) hair: Vec<u32>,
    /// the people near and ahead by how near (out.rs rank_people), and what each was given (by their slot)
    pub(crate) rank: Vec<u64>,
    pub(crate) lod: Vec<u8>,
    /// the people whose head load is drawn this snapshot: their record's first texel << 8 | near, middle or close (0, 1, 2) << 4 |
    /// what it is (out.rs, cleared each snapshot)
    pub(crate) loads: Vec<u32>,
    pub(crate) held: Vec<u32>,
    pub(crate) honks: u32,
    /// the far tier: dots on the major roads beyond the simulated radius (flow.rs)
    pub(crate) flow: flow::Flow,
    /// the game's player and what it has in the street, and the near list it is given (game.rs)
    pub(crate) gm: game::GameLink,
    /// what the crowd's feet and the quads' tyres mark the ground with (touch.rs; nothing until a window is set)
    pub(crate) touch: touch::Touching,
    /// everyone's place in a grid, and the offsets they keep from each other (crowd.rs)
    /// the trains' passengers (board.rs)
    pub(crate) bd: board::Board,
    pub(crate) cw: crowd::Crowd,
    /// the hawkers at the lights and the page's stands (hawk.rs)
    pub(crate) hk: hawk::Hawk,
    /// the vehicles heard from the camera (sound.rs)
    pub(crate) snd: sound::Sound,
    /// the street mind: the decisions' slots, the horns lately, the deadlock search (mind.rs)
    pub(crate) mind: mind::Brain,
    /// the beaches' quad bikes, ridden and for hire (rides.rs)
    pub(crate) rd: rides::Rides,
    /// the street paths' last answer to the editor, its heights given by the worker (pathlines.rs draws from it)
    pub(crate) paths_kept: Vec<f32>,
    /// the ground's heights the worker gave the street paths' points, for the answers after (pathgeom.rs GroundMemo);
    /// the last answer's points it had none for, and how far over the ground each is; how many it had
    pub(crate) paths_ground: pathgeom::GroundMemo,
    pub(crate) paths_fill: Vec<u32>,
    pub(crate) paths_up: Vec<f32>,
    pub(crate) paths_hits: u32,
    /// how the ground lies under those on foot, for their shadows (tilt.rs)
    pub(crate) tl: tilt::Tilts,
    /// the ground right under those who go along a road (foot.rs)
    pub(crate) ft: foot::Feet,
    /// the points things stand at that want the ground's height (stand.rs)
    pub(crate) st: stand::Stands,
    /// which vehicles the picture needs (cull.rs; Quality.lifeCull)
    pub(crate) cull: cull::Cull,
    /// whose lamps light the street (lamps.rs; Quality.lifeHeadlights)
    pub(crate) lamps: lamps::Lamps,
}

impl Sim {
    /// a model for a vehicle of this role, by the models' weights (the role's own built one where no model has any)
    pub(crate) fn pick_model(&self, role: u8, h: u32) -> u8 {
        let total = self.role_w[role as usize];
        if total <= 0.0 {
            return role;
        }
        let u = (h >> 8) as f32 * (1.0 / 16_777_216.0) * total;
        let mut acc = 0.0;
        for m in 0..N_MODEL {
            if self.model_role[m] == role && self.model_w[m] > 0.0 {
                acc += self.model_w[m];
                if u < acc {
                    return m as u8;
                }
            }
        }
        role
    }

    /// the model a taxi is, by the taxis' weights (None: none set; a sedan or a hatchback then)
    pub(crate) fn pick_taxi(&self, h: u32) -> Option<u8> {
        if self.taxi_sum <= 0.0 {
            return None;
        }
        let u = (h >> 8) as f32 * (1.0 / 16_777_216.0) * self.taxi_sum;
        let mut acc = 0.0;
        for m in 0..N_MODEL {
            if self.taxi_w[m] > 0.0 {
                acc += self.taxi_w[m];
                if u < acc {
                    return Some(m as u8);
                }
            }
        }
        None
    }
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
            park_cap: c(12) as usize, ped_close: c(15), driver_r: c(16), veh_outer: c(17), hair_r: c(18), hawkers: (c(19) as usize).min(c(2) as usize / 4), stand_people: (c(22) as usize).min(c(2) as usize), load_near: c(20), load_far: c(21), load_close: c(23), held: [c(27), c(28), c(29)], full_n: c(24) as usize, near_n: c(25) as usize, hair_full: c(26) as usize,
        };
        // a model's length, width and wheel radius, its role and weight (a role's own model alone where none is given)
        let mut model_len = [4.6; N_MODEL];
        let mut model_wid = [1.8; N_MODEL];
        let mut model_wr = [0.32; N_MODEL];
        let mut model_role = [0u8; N_MODEL];
        let mut model_w = [0.0f32; N_MODEL];
        let mut role_w = [0.0f32; N_ROLE];
        for m in 0..N_ROLE {
            model_role[m] = m as u8;
            model_w[m] = 1.0;
        }
        for m in 0..N_MODEL.min(models.len() / MODEL_STRIDE) {
            let o = m * MODEL_STRIDE;
            model_len[m] = models[o];
            model_wid[m] = models[o + 1];
            model_wr[m] = models[o + 2].max(0.1);
            model_role[m] = (models[o + 3].max(0.0) as usize).min(N_ROLE - 1) as u8;
            model_w[m] = models[o + 4].max(0.0);
        }
        for m in 0..N_MODEL {
            role_w[model_role[m] as usize] += model_w[m];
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
            rng: Rng(seed | 1), cfg, cam: Cam::default(), t: 0.0, sig_t: 0.0, step_no: 0, span: STEP, warm: 3.0, own: None, last_cam: (f32::MAX, f32::MAX),
            scan: 0, e_stamp: vec![0; ne], model_len, model_wid, model_wr, model_role, model_w, role_w, taxi_w: [0.0; N_MODEL], taxi_sum: 0.0, clip_rows: clip.map(|c| [c[1], 1.0]), clip_is: [(0, 0); N_CLIP], alarm: [0.0; 4], sits: Vec::new(), mids: Vec::new(), looks: gaze::Looks::default(), rows: 0.0, clip, var_f, var_walk, var_kind, var_shoe, var_stride, var_row, hum: false, slot: [ped::Slot::default(); MAX_VARIANT], slot_ver: 0.0, hair_w: [ped::HAIR_M, ped::HAIR_F], pal: ped::palettes(), beach_share: 0.3, sea: f32::NEG_INFINITY,
            out_w: core::array::from_fn(|o| ped::OUTFITS[o].w), men_share: ped::MEN_SHARE,
            v: veh::Vehicles::new(cfg.veh_cap),
            de_head: vec![NONE; ne * 2], de_tail: vec![NONE; ne * 2], de_n: vec![0; ne * 2],
            n_res_de: vec![NONE; nn], n_res_until: vec![0.0; nn], n_res_lane: vec![0; nn], n_prio_eta: vec![0.0; nn], n_prio_step: vec![0; nn], n_prio_sig: vec![false; nn],
            p: ped::Peds::new(cfg.ped_cap + cfg.dog_cap),
            e_cross: vec![NONE; ne], cross_edges: Vec::with_capacity(64), eside_n: vec![0; ne * 2],
            spot_live: vec![0; spots / 32 + 1],
            b: birds::Birds::new(cfg.bird_cap),
            out: vec![0.0; cfg.tex_w * cfg.tex_rows * 4],
            n_events: 0, events: [[0.0; 4]; 8], last_honk: -100.0, closed: [(NONE, -1.0); veh::CLOSED_CAP], street_off: 0, scratch: vec![0; (cfg.veh_cap + cfg.park_cap).max(cfg.ped_cap + cfg.dog_cap) + 1], pcls: vec![0; cfg.ped_cap + cfg.dog_cap + 1],
            drv: Vec::with_capacity(crate::out::DRV_ROUND), hair: Vec::with_capacity(cfg.ped_cap + 1), rank: Vec::with_capacity(cfg.ped_cap + 1), lod: vec![0; cfg.ped_cap + cfg.dog_cap + 1], loads: Vec::with_capacity(cfg.hawkers * 3 + 1), held: Vec::with_capacity(out::HELD_CAP), hk: hawk::Hawk::new(cfg.hawkers),
            bd: board::Board::new(cfg.ped_cap + cfg.dog_cap),
            honks: 0, flow: flow::Flow::new(&g, c(13), c(14) as usize), gm: game::GameLink::new(), touch: touch::Touching::new(), cw: crowd::Crowd::new(cfg.ped_cap + cfg.dog_cap, cfg.park_cap), snd: sound::Sound::new(), mind: mind::Brain::new(cfg.veh_cap), rd: rides::Rides::default(), paths_kept: Vec::new(), paths_ground: pathgeom::GroundMemo::new(), paths_fill: Vec::new(), paths_up: Vec::new(), paths_hits: 0, tl: tilt::Tilts::new(cfg.ped_cap + cfg.dog_cap), ft: foot::Feet::new(cfg.ped_cap + cfg.dog_cap), st: stand::Stands::default(), cull: cull::Cull::new(cfg.veh_cap + cfg.park_cap + rides::RIDE_CAP + rides::HIRE_CAP), lamps: lamps::Lamps::default(), g,
        }
    }

    /// false when the data was not a lane graph this build reads
    pub fn ok(&self) -> bool {
        !self.g.ea.is_empty()
    }

    /// the room beside the roads (pipeline walkroom.py -> walkroom.bin, after gunzip): walkers keep off the roofs and
    /// walls beside them, and a vehicle going round something in its lane keeps off them too. False when it was made
    /// from another lane graph (then everything beside the roads counts as open, as before)
    pub fn set_room(&mut self, d: &[u8]) -> bool {
        self.g.set_room(d)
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
    /// the level crossings' boxes (west, south, east, north each: src/rail/crossings.ts): the roads through them take
    /// their heights every metre (graph.rs PSTEP_FINE)
    pub fn set_fine(&mut self, b: &[f32]) { self.g.set_fine(b) }
    /// how high the sea stands (m over the mean sea; it moves with the tide, src/sea/live.ts): the people on the beaches keep out of the deep
    pub fn set_sea(&mut self, level: f32) { self.sea = if level.is_nan() { f32::NEG_INFINITY } else { level } }
    /// the level crossings shut for a train, a byte each in set_fine's order (src/rail/timetable.ts shutAt): the
    /// street's vehicles stop short of them and its walkers wait at their track
    pub fn rail_shut(&mut self, b: &[u8]) { self.g.rail_set(b) }
    /// the ground under the roads in a box changed: their profiles are asked for again (Graph::refresh_box), those
    /// beyond where a vehicle or a walker can be (step_vehicles' and step_peds' reach round the camera, its run ahead
    /// and 60 m) given up until next used
    pub fn refresh_box(&mut self, x0: f32, y0: f32, x1: f32, y1: f32) -> u32 {
        let c = self.cam;
        let live = (self.cfg.veh_radius * 1.18).max(self.cfg.ped_radius * 1.25) + 1.5 * c.vx.hypot(c.vy) + 60.0;
        self.paths_ground.forget_box(x0, y0, x1, y1);
        self.tilts_again();
        self.ft.again();
        self.g.refresh_box(x0, y0, x1, y1, c.x, c.y, live)
    }
    /// The ground round those off the roads, for their shadows (tilt.rs): how many heights are wanted, at `tilt_x`, `tilt_y`
    /// (east, north), to be written into `tilt_z`; then that they are
    pub fn tilt_begin(&mut self) -> usize { self.tilts_wanted() }
    pub fn tilt_commit(&mut self) { self.tilts_given() }
    pub fn tilt_x(&self) -> *const f32 { self.tl.x.as_ptr() }
    pub fn tilt_y(&self) -> *const f32 { self.tl.y.as_ptr() }
    pub fn tilt_z(&mut self) -> *mut f32 { self.tl.z.as_mut_ptr() }
    /// The ground right under those who go along a road (foot.rs): how many heights are wanted, at `foot_x`, `foot_y` (east,
    /// north; `foot_high` 1: as it was beside a cutting), to be written into `foot_z`; then that they are
    pub fn foot_begin(&mut self) -> usize { self.feet_wanted() }
    pub fn foot_commit(&mut self) { self.feet_given() }
    pub fn foot_x(&self) -> *const f32 { self.ft.x.as_ptr() }
    pub fn foot_y(&self) -> *const f32 { self.ft.y.as_ptr() }
    pub fn foot_z(&mut self) -> *mut f32 { self.ft.z.as_mut_ptr() }
    pub fn foot_high(&self) -> *const u8 { self.ft.high.as_ptr() }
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

    /// The engines heard (sound.rs, src/sound/bus.ts): how many at most and how far (m); 0 none
    pub fn sound_set(&mut self, k: usize, reach: f32) {
        self.snd.k = k.min(sound::SND_CAP);
        self.snd.reach = reach;
    }
    /// after a step: the engine records for where the camera is, read at `sound_ptr` (SND_CAP x SND_REC floats)
    pub fn sound(&mut self) { self.sound_pass(); self.horns() }
    /// the step's horns as the bus has them (sound.rs `horns`): SHOT numbers a sounding
    pub fn horns_ptr(&self) -> *const f32 { self.snd.shots.as_ptr() }
    pub fn horns_len(&self) -> usize { self.snd.shots.len() }
    pub fn sound_ptr(&self) -> *const f32 { self.snd.out.as_ptr() }
    pub fn sound_len(&self) -> usize { self.snd.out.len() }

    /// Signals set while the game runs (placed.rs): what a traffic light at (x, y) would control, then its stop lines
    /// and timing, or taken away
    pub fn signal_probe(&self, x: f32, y: f32, reach: f32) -> Vec<f32> { self.g.signal_probe(x, y, reach) }
    /// The level crossings as the street sees them, for checks (scratchpad tools; a page posts 'railProbe' to the sim
    /// worker): five numbers a crossing in set_fine's order: its shut flag (0 open, 1 shut, 2 the train near), then of
    /// the vehicles whose middle is over its track (the strip and a metre): how many, how many standing (under
    /// 0.5 m/s), how many okadas, and how many of them moving faster than 2 m/s. A walk over every vehicle: not per frame
    pub fn rail_probe(&self) -> Vec<f32> {
        let st = &self.g.strips;
        let mut out = vec![0.0f32; st.len() * 5];
        for k in 0..st.len() {
            out[k * 5] = self.g.rail_shut.get(k).copied().unwrap_or(0) as f32;
        }
        let v = &self.v;
        for i in 0..v.hi {
            if !v.alive[i] { continue }
            for (k, s) in st.iter().enumerate() {
                let (qx, qy) = (v.x[i] - s[0], v.y[i] - s[1]);
                if (qx * s[2] + qy * s[3]).abs() > s[4] || (-qx * s[3] + qy * s[2]).abs() > s[5] + 1.0 { continue }
                out[k * 5 + 1] += 1.0;
                if v.v[i] < 0.5 { out[k * 5 + 2] += 1.0 }
                if v.kind[i] == M_MOTO {
                    out[k * 5 + 3] += 1.0;
                    if v.v[i] > 2.0 { out[k * 5 + 4] += 1.0 }
                }
            }
        }
        out
    }
    /// How far over the ground someone standing at each point stands (graph.rs walk_raise: a raised sidewalk's top where
    /// the point lies on the sidewalk of the road nearest it, else 0): x, y pairs in, a height each out. For placing a
    /// stander from the page (the railway's flagman, src/rail/flagmen.ts: once a crossing, when he is made); a walk
    /// over the edges round each point, not per frame
    pub fn walk_raise_at(&self, xy: &[f32]) -> Vec<f32> { xy.chunks_exact(2).map(|p| self.g.walk_raise(p[0], p[1])).collect() }
    pub fn signal_set(&mut self, des: &[u32], stops: &[f32], timing: &[f32]) { self.g.signal_set(des, stops, timing) }
    pub fn signal_clear(&mut self, des: &[u32]) { self.g.signal_clear(des) }
    pub fn signal_off(&mut self, des: &[u32], off: bool) { self.g.signal_off(des, off) }
    /// the city's signals' timing as the game's lights show it (false: the lane graph's signals are not signals.json's)
    pub fn signal_city(&mut self, timing: &[f32], amber: f32, all_red: f32) -> bool { self.g.signal_city(timing, amber, all_red) }

    /// The street paths round (x, y) within `r` m for the editor to draw and pick (edits.rs `paths_near`), at most
    /// `max_edges` sections, nearest first; then, per stop line in that list's order, what its light shows now (0 red,
    /// 1 amber, 2 green) after a count; then the lanes, turns, walking bands and crossings of the layers in `mask`
    /// (pathgeom.rs). Editor only: nothing a step.
    pub fn paths_near(&mut self, x: f32, y: f32, r: f32, max_edges: usize, mask: u32) -> Vec<f32> {
        let mut out = self.g.paths_near(x, y, r, max_edges);
        // (the lights: for each section listed, along and back)
        let n = out[0] as usize;
        let mut o = 1usize;
        let mut lit = Vec::with_capacity(n * 2);
        let mut es = Vec::with_capacity(n);
        for _ in 0..n {
            es.push(out[o] as u32);
            for dd in 0..2 {
                let a = out[o + 12 + 2 * dd];
                lit.push(if a < 0.0 { -1.0 } else { self.g.aspect(a as u16, self.sig_t).0 as f32 });
            }
            let nc = out[o + 24] as usize;
            let np = out[o + 25 + nc] as usize;
            o += 26 + nc + 3 * np;
        }
        out.push(lit.len() as f32);
        out.extend_from_slice(&lit);
        let from = out.len();
        self.paths_geom(&es, mask, &mut out);
        // (then the places of the heights that are the ground's and not kept from before, and how many: sim.worker.ts
        // fills them, drops these and hands the answer back to paths_keep, which keeps what it gave)
        let mut fill = std::mem::take(&mut self.paths_fill);
        let mut ups = std::mem::take(&mut self.paths_up);
        fill.clear();
        ups.clear();
        self.paths_hits = pathgeom::ground_heights(&mut out, from, &self.paths_ground, &mut fill, &mut ups);
        out.extend(fill.iter().map(|&i| i as f32));
        out.push(fill.len() as f32);
        self.paths_fill = fill;
        self.paths_up = ups;
        out
    }

    /// how many of the last paths_near answer's ground heights were kept from before (the rest the worker gave)
    pub fn paths_hits(&self) -> u32 {
        self.paths_hits
    }

    /// Keep the answer paths_near gave, its heights given (sim.worker.ts), for paths_lines to draw from, and the ground's
    /// heights the worker gave for the answers after.
    pub fn paths_keep(&mut self, d: &[f32]) {
        for (k, &i) in self.paths_fill.iter().enumerate() {
            let i = i as usize;
            if i >= 2 && i < d.len() {
                self.paths_ground.put(d[i - 2], d[i - 1], d[i] - self.paths_up[k]);
            }
        }
        self.paths_fill.clear();
        self.paths_up.clear();
        self.paths_kept.clear();
        self.paths_kept.extend_from_slice(d);
    }

    /// The street paths' lines for the editor, made from the answer kept (pathlines.rs): the layers in `layers`, the rows
    /// in `sel` picked, `mode` 0 every line and what can be picked, 1 every line, 2 the stop lines alone (their lights as
    /// they are now). Editor only: nothing a step.
    pub fn paths_lines(&self, sel: &[f32], layers: u32, mode: u32) -> Vec<f32> {
        self.paths_lines_of(&self.paths_kept, sel, layers, mode)
    }

    /// A bridge as built (src/bridges/path.ts Stations: its height now, `z0` as it was made; its road's reach left and right): nobody walks
    /// past the edge of one that has no footway (nofoot.rs). Once all are given, and after an edit of the street paths: how many places
    /// that may be, whose ground the worker writes to `sides_z`, then `sides_commit`, which returns how many stretches it closed
    #[allow(clippy::too_many_arguments)]
    pub fn bridge_side(&mut self, x: &[f64], y: &[f64], z: &[f64], z0: &[f64], nx: &[f64], ny: &[f64], el: f32, er: f32) { self.g.nofoot.bridge(x, y, z, z0, nx, ny, el, er) }
    pub fn sides_begin(&mut self) -> usize { self.no_foot_begin() }
    pub fn sides_commit(&mut self) -> usize { self.no_foot_commit() }
    pub fn sides_x(&self) -> *const f32 { self.g.nofoot.x.as_ptr() }
    pub fn sides_y(&self) -> *const f32 { self.g.nofoot.y.as_ptr() }
    pub fn sides_z(&mut self) -> *mut f32 { self.g.nofoot.z.as_mut_ptr() }

    /// Lay the street paths' edits over the city's lane graph (edits.rs `edits_apply`; an empty list takes them all
    /// off). Every vehicle and person starts afresh: the sections they were on may be gone or elsewhere. Returns per
    /// record what it found or made (-1: nothing). An edit's work, not a step's.
    pub fn paths_edit(&mut self, d: &[f32]) -> Vec<f32> {
        if d.is_empty() && self.g.ed.city.is_none() {
            return Vec::new();
        }
        self.clear_vehicles();
        self.clear_peds();
        self.hawk_roads();
        let made = self.own.as_ref().map(|_| own::cut(d));
        let out = self.g.edits_apply(made.as_deref().unwrap_or(d));
        let tm = crate::edits::Tm::new();
        let (ne, nn, nw) = (self.g.n_edges(), self.g.nx.len(), self.g.wx.len());
        self.e_stamp = vec![0; ne];
        self.de_head = vec![NONE; ne * 2];
        self.de_tail = vec![NONE; ne * 2];
        self.de_n = vec![0; ne * 2];
        self.e_cross = vec![NONE; ne];
        self.cross_edges.clear();
        self.eside_n = vec![0; ne * 2];
        self.n_res_de = vec![NONE; nn];
        self.n_res_until = vec![0.0; nn];
        self.n_res_lane = vec![0; nn];
        self.n_prio_eta = vec![0.0; nn];
        self.n_prio_step = vec![0; nn];
        self.n_prio_sig = vec![false; nn];
        // (a spot taken out stays taken: nobody comes to stand there)
        self.w_live = vec![0; nw / 32 + 1];
        for &k in &self.g.ed.wgone {
            self.w_live[k as usize >> 5] |= 1 << (k & 31);
        }
        tm.at("sim tables");
        self.flow = self.flow.renew(&self.g);
        tm.at("flow");
        self.g.nofoot.forget();
        self.own_roads();
        if self.own.is_some() { self.own_parked(); }
        // (the street filled at once again, as after a camera jump)
        self.warm = 2.5;
        out
    }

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

    /// Adam's slots from now on (src/npc/outfits.ts): `ver` the table's version (given back with the slots' wearers:
    /// out.rs H_WEAR), then for each slot ped::SLOT_F numbers (ped.rs Slot::from). The variants become the slots: their
    /// sex, walk, stride, skeleton and shoe are the slot's body's and outfit's. A slot not live dresses no one new; the
    /// people in it keep it until they go.
    pub fn set_slots(&mut self, ver: f32, t: &[f32]) {
        self.hum = true;
        self.slot_ver = ver;
        for k in 0..MAX_VARIANT.min(t.len() / ped::SLOT_F) {
            let s = ped::Slot::from(&t[k * ped::SLOT_F..(k + 1) * ped::SLOT_F]);
            self.var_f[k] = s.female as u8;
            self.var_walk[k] = s.walk.min(N_CLIP as u8 - 1);
            self.var_stride[k] = s.stride.max(0.5);
            self.var_row[k] = s.row.max(0.0);
            self.var_shoe[k] = s.shoe;
            self.var_kind[k] = s.kind_bits();
            self.slot[k] = s;
        }
    }

    /// The clips as the picture has them (accra-clips module.rs): `table` six numbers a clip (its first row, its frames at 30
    /// a second, the metres a loop carries the body, its rows, its flags, the legs that go with it), `seats` the poses of legs
    /// and each body's hip joints' height at rest, `rows` those of one body, its legs' among them. The clocks here go on in
    /// frames; only what is written for the picture is in rows
    pub fn set_clips(&mut self, table: &[f32], seats: &[f32], rows: f32) {
        use accra_clips::{seat::Pose, store::F_LOOP};
        for (k, q) in table.chunks_exact(6).take(N_CLIP).enumerate() {
            let (len, n) = (q[1].max(1.0), q[3].max(1.0));
            self.clip[k] = [q[0], len, q[2]];
            // (a loop's rows are the starts of even stretches, a one-off's run from its first frame to its last: rows.rs)
            self.clip_rows[k] = [n, if q[4] as u16 & F_LOOP != 0 { n / len } else { (n - 1.0) / (len - 1.0).max(1.0) }];
            self.clip_is[k] = if q[3] > 0.0 { (q[4] as u16, q[5] as u32) } else { (0, 0) };
        }
        let n = seats.first().map_or(0, |n| *n as usize).min(seats.len() / 4);
        // (of the feet only whether both are down is wanted here: `legs` are made where the rows are)
        self.sits = seats.get(1..1 + n * 4).unwrap_or(&[]).chunks_exact(4).map(|q| { let mut p = Pose { ground: q[0] > 0.5, narrow: q[1] > 0.5, from: q[2], ..Pose::default() }; p.feet[1].down = q[3] < 0.5; p }).collect();
        self.mids = seats.get(1 + n * 4..).unwrap_or(&[]).to_vec();
        self.rows = rows.max(1.0);
    }

    /// Which way the head goes in each motion of those who sit (accra-clips look.rs `all`), after `set_clips`: without it
    /// nobody at a table looks up at anybody
    pub fn set_looks(&mut self, v: &[f32]) {
        self.looks.set(v);
    }

    /// How common each vehicle model is among its role's from now on (vehicles that appear after this): a weight per
    /// model slot (the editor's vehicles' viewer; src/npc/carEdits.ts). Fewer than N_MODEL: the rest as they are.
    pub fn set_model_weights(&mut self, w: &[f32]) {
        for m in 0..N_MODEL.min(w.len()) {
            self.model_w[m] = w[m].max(0.0);
        }
        self.role_w = [0.0; N_ROLE];
        for m in 0..N_MODEL {
            self.role_w[self.model_role[m] as usize] += self.model_w[m];
        }
    }

    /// How often each vehicle model is the one a taxi is, from now on: a weight per model slot (0: never a taxi; the
    /// editor's vehicles' viewer, src/npc/carEdits.ts). None above zero: a taxi a sedan or a hatchback, as built.
    pub fn set_model_taxi(&mut self, w: &[f32]) {
        self.taxi_w = [0.0; N_MODEL];
        for m in 0..N_MODEL.min(w.len()) {
            self.taxi_w[m] = w[m].max(0.0);
        }
        self.taxi_sum = self.taxi_w.iter().sum();
    }

    /// A clothing palette (ped.rs P_*) from now on: its colours as 0xRRGGBB numbers (exact in a float). None: as built.
    pub fn set_palette(&mut self, k: usize, colours: &[f32]) {
        if k >= ped::N_PAL {
            return;
        }
        self.pal[k] = if colours.is_empty() { ped::palettes()[k].clone() } else { colours.iter().map(|&c| (c.max(0.0) as u32) & 0xFF_FFFF).collect() };
    }

    /// What the people dressed from now on wear: how common each outfit is (relative weights in ped.rs OUTFITS' order;
    /// none or empty: as built), the share of the grown people who are men (below 0: as built), and the share of the
    /// people at a beach in the beach's own clothes.
    pub fn set_wardrobe(&mut self, weights: &[f32], men: f32, beach: f32) {
        self.beach_share = beach.clamp(0.0, 1.0);
        for o in 0..ped::N_OUTFIT {
            self.out_w[o] = weights.get(o).copied().filter(|w| w.is_finite()).unwrap_or(ped::OUTFITS[o].w).max(0.0);
        }
        self.men_share = if men >= 0.0 { men.clamp(0.0, 1.0) } else { ped::MEN_SHARE };
    }

    /// Before the first `set_view` (cull.rs): each vehicle model's height (m), for the ball round it, and whether the
    /// vehicles' flattened shadows are drawn at all (Quality.lifeShadows 1 and up): their lists are written then
    pub fn set_cull(&mut self, heights: &[f32], casts: bool) {
        self.cull.sizes(&self.model_len, &self.model_wid, &self.model_role, heights);
        self.cull.ridden(self.rd.model);
        self.cull.casts = casts;
    }

    /// The view the next steps' snapshots are for (cull.rs): `mode` 0 as before (`step`'s cone), 1 the vehicles ordered by
    /// when the camera could come to see them, 2 and those behind walls after them; the camera's quaternion (three's axes),
    /// the tangents of its half angles across and up, how far off its near plane is (m), its speed (m/s), and the sun as the
    /// shaders have it
    #[allow(clippy::too_many_arguments)]
    pub fn set_view(&mut self, mode: u8, qx: f32, qy: f32, qz: f32, qw: f32, tan_x: f32, tan_y: f32, near: f32, speed: f32, sx: f32, sy: f32, sz: f32) {
        self.cull.view(mode, [qx, qy, qz, qw], [tan_x, tan_y], near, speed, [sx, sy, sz]);
    }

    /// The solid walls that can hide a vehicle (walls.rs), as what draws them comes and goes: a chunk's buildings
    /// (src/gen/occluders.ts), about (`ox` east, `oy` north), or a model's uprights (wasm/accra-tops uprights.rs), by a key;
    /// whatever had the key before is gone
    pub fn add_buildings(&mut self, key: i32, ox: f32, oy: f32, rings: Vec<i16>) {
        self.cull.walls.add(key, ox, oy, rings);
    }
    pub fn add_uprights(&mut self, key: i32, panels: Vec<f32>) {
        self.cull.walls.add_panels(key, panels);
    }
    pub fn remove_walls(&mut self, key: i32) {
        self.cull.walls.remove(key);
    }

    /// How many vehicles' lamps light the street at night at most, how many show their beams in the air, and how far off (m;
    /// lamps.rs): they stand at the end of each snapshot (out.rs H_LAMPS). 0 at most: none looked for
    pub fn set_lamps(&mut self, most: usize, beams: usize, reach: f32) {
        self.lamps.set(most, beams, reach);
    }

    pub fn step(&mut self, dt: f32, sig_t: f32, cx: f32, cy: f32, cz: f32, vx: f32, vy: f32, fx: f32, fy: f32, fz: f32,
        cos_half: f32, agl: f32, night: f32) -> u32 {
        self.cam = Cam { x: cx, y: cy, z: cz, vx, vy, fx, fy, fz, cos_half, agl, night };
        // a jump of the camera: fill the new place at once, wherever it looks
        let (lx, ly) = self.last_cam;
        // (over 60 m between two calls: no flight does that, 100 m/s is 5 m a step; a short fly-to left its streets and stands empty)
        if (cx - lx).abs() + (cy - ly).abs() > 60.0 {
            self.warm = 2.5;
        }
        self.last_cam = (cx, cy);
        // (no time at all: the freeze frame; nothing moves, the snapshot is written again for where the camera looks)
        let steps = if dt > 0.0 { ((dt / STEP + 0.5) as u32).clamp(1, 3) } else { 0 };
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
                self.step_board();
                self.step_tilts();
            } else if self.p.n > 0 {
                self.clear_peds();
            }
            if veh_on {
                if self.step_no % 4 == 1 || self.warm > 0.0 {
                    self.spawn_vehicles();
                }
                self.step_vehicles();
                self.step_rides();
                if self.cfg.park_cap > 0 && (self.step_no % 20 == 11 || self.warm > 0.0) {
                    if self.own.is_some() { self.own_parked() } else { self.step_parked() }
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
        // (the vehicles and people near the game's player, while it has one in the street: game.rs)
        if self.gm.n > 0 && self.own.is_none() {
            self.game_near();
        } else {
            self.gm.near[0] = 0.0;
            self.gm.near[1] = 0.0;
        }
        self.span = steps.max(1) as f32 * STEP;
        if steps > 0 {
            self.touches();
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
    /// a person's people variant, look and look2, if the slot is in use (examples/outfitcheck.rs)
    pub fn ped_look(&self, i: usize) -> Option<(u8, f32, f32)> {
        let p = &self.p;
        if i >= p.hi || !p.alive[i] { return None }
        Some((p.variant[i], p.look[i], p.look2[i]))
    }

    /// a vehicle on the road: its directed edge, metres along it, its length, width and speed, what it last held back
    /// for, how long it has been getting nowhere (s), whether it goes regardless (examples/trafficcheck.rs)
    pub fn veh_road(&self, i: usize) -> Option<(u32, f32, f32, f32, f32, u8, f32, bool)> {
        let v = &self.v;
        if i >= v.hi || !v.alive[i] { return None }
        Some((v.de[i], v.s[i], v.len[i], v.wid[i], v.v[i], v.why[i], v.jam[i], v.pushed[i]))
    }
    /// the light at the end of a directed edge, if it has one: its stop line (m along the edge) and what it shows now
    /// (0 red, 1 amber, 2 green) (examples/trafficcheck.rs)
    pub fn edge_light(&self, de: u32) -> Option<(f32, u8)> {
        let (e, d) = ((de >> 1) as usize, (de & 1) as usize);
        let a = self.g.esig[e][d];
        if a == graph::NO_SIG { return None }
        Some((self.g.esigs[e][d], self.g.aspect(a, self.sig_t).0))
    }
    /// the node a directed edge ends at, how far back from it vehicles wait (m), the edge's length, and its control
    /// bits there (bit 0 roads meet, bit 1 it gives way) (examples/trafficcheck.rs)
    /// whether an edge is part of a roundabout's ring (examples/trafficcheck.rs)
    pub fn edge_ring(&self, de: u32) -> bool { self.g.eflags[(de >> 1) as usize] & graph::F_ROUNDABOUT != 0 }
    pub fn edge_end(&self, de: u32) -> (u32, f32, f32, u8) {
        let n = self.g.end_node(de);
        (n, self.g.nrad[n as usize], self.g.elen[(de >> 1) as usize], self.g.de_ctl[de as usize])
    }
    /// how many directions of edges end at a light, and how many signal approaches there are (examples/trafficcheck.rs)
    pub fn lights(&self) -> (usize, usize) {
        (self.g.esig.iter().map(|s| s.iter().filter(|&&a| a != graph::NO_SIG).count()).sum(), self.g.appr.len() / 3)
    }
    /// who holds a junction without lights (the directed edge, NONE none) and until when, against the time now; and how
    /// many roads meet there (examples/trafficcheck.rs)
    pub fn node_hold(&self, n: u32) -> (u32, f32, f32, u32) {
        let n = n as usize;
        (self.n_res_de[n], self.n_res_until[n], self.t, self.g.noff[n + 1] - self.g.noff[n])
    }
    /// the vehicle that held a vehicle back in its last step (NONE: none, or a light, a line, a person)
    /// (examples/trafficcheck.rs)
    pub fn veh_by(&self, i: usize) -> u32 { self.v.by[i] }
    /// a vehicle's next directed edge, and the lane it will take there (examples/trafficcheck.rs)
    pub fn veh_next(&self, i: usize) -> (u32, u8) { (self.v.next_de[i], self.v.next_lane[i]) }
    /// how far vehicle `i` could go along its path before touching vehicle `j` as it stands (None: not in its way within
    /// its reach) (examples/trafficcheck.rs)
    pub fn veh_in_path(&mut self, i: usize, j: usize) -> Option<f32> {
        let r = self.path_reach(i);
        self.path_meets(i, j, r, 0.0)
    }
    /// a vehicle's height (m) and a person's (examples/trafficcheck.rs)
    pub fn veh_z(&self, i: usize) -> f32 { self.v.z[i] }
    pub fn ped_z(&self, i: usize) -> f32 { self.p.z[i] }
    /// a node's place (examples/trafficcheck.rs)
    pub fn node_at(&self, n: u32) -> (f32, f32) { (self.g.nx[n as usize], self.g.ny[n as usize]) }
    /// a person's place and what they are doing (0 walking, 1 waiting to cross, 2 crossing, 3 standing, 4 pausing)
    /// (examples/trafficcheck.rs)
    pub fn ped_state(&self, i: usize) -> Option<(f32, f32, u8)> {
        let p = &self.p;
        if i >= p.hi || !p.alive[i] { return None }
        Some((p.x[i], p.y[i], p.state[i]))
    }

    /// where a person is on their road: its section, metres along it, metres right of its centre line (crossing: where
    /// on the crossing), the road's half width there (examples/trafficcheck.rs)
    pub fn ped_place(&self, i: usize) -> Option<(u32, f32, f32, f32)> {
        let p = &self.p;
        if i >= p.hi || !p.alive[i] { return None }
        let e = p.e[i] as usize;
        let q = if p.state[i] == 1 || p.state[i] == 2 { p.cq[i] } else { p.side[i] as f32 * p.off[i] };
        Some((p.e[i], p.s[i], q, self.g.ehw[e]))
    }

    /// a person's gait: clip, its rate, traits (1 load, 2 old, 4 child), woman, size, state, kind, speed, the clip's
    /// frames a cycle (examples/gaitcheck.rs)
    pub fn ped_gait(&self, i: usize) -> Option<(u8, f32, u8, bool, f32, u8, u8, f32, f32)> {
        let p = &self.p;
        if i >= p.hi || !p.alive[i] { return None }
        let c = p.clip[i] as usize;
        Some((p.clip[i], p.clip_rate[i], p.traits[i], self.var_f[p.variant[i] as usize] != 0, p.scale[i], p.state[i], p.kind[i], p.speed[i], self.clip[c][1]))
    }

    /// a person's clip playing once (ped.rs ONCE_*), how far through it, the speed it carries them at, and where they
    /// are drawn and should be (examples/gaitcheck.rs ONCE=1)
    pub fn ped_once(&self, i: usize) -> (u8, f32, f32, f32, f32) {
        let u = self.once_u(i).unwrap_or(-1.0);
        let v = if u >= 0.0 { self.once_speed(i, u) } else { 0.0 };
        (self.p.once[i], u, v, self.p.x[i], self.p.y[i])
    }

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
                let m = k.model[q] as usize;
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
