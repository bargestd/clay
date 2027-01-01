//! The snapshot: one float texture of instance records, grouped by what draws them (a model at a level of detail),
//! with a header in its first row saying where each group starts and how many it holds. Each record carries the
//! entity's place at the last snapshot and at this one, so the vertex shader moves it between the two and the main
//! thread touches nothing per entity. What cannot be in view is left out here (the vehicles, Quality.lifeCull: put last
//! in their groups instead, cull.rs). src/npc/layout.ts mirrors the layout.

/// the pose code's steps (src/npc/materials.ts POSE_YAW: keep in step): the head's yaw a step (rad)
const POSE_YAW: f32 = 0.0203;
use accra_clips::store::{F_SEATED, F_SIPS};
use crate::birds::{B_GROUND, B_TRANSIT, SP_EGRET};
use crate::cull::{self, CELLS, COUNTS, C_DRV, C_HAIR, C_PED, C_RIDER, C_SHADE, NC, PEDS, QUADS};
use crate::ped::{K_STAND, K_STRAY, PF_DOG, PF_GAME};
use crate::util::{hash32, turn, unit};
use crate::{Sim, M_MOTO, M_PICKUP, N_MODEL};
use crate::veh::VF_TAXI;

pub const H_TIME: usize = 1;
pub const H_OX: usize = 2;
pub const H_OY: usize = 3;
/// where the vehicles' own header row begins, in floats (cull.rs; 0: there is none, the groups are drawn whole)
pub const H_CULL: usize = 4;
pub const H_EVENTS: usize = 5;
pub const H_VEH: usize = 6;
pub const H_PED: usize = 7;
pub const H_BIRD: usize = 8;
/// the vehicles' records as one run (their shadows), and the people's and dogs'
pub const H_VEH_RUN: usize = 10;
pub const H_PED_RUN: usize = 12;
/// the vehicles whose lamps light the street (lamps.rs): their first texel, and how many
pub const H_LAMPS: usize = 14;
pub const H_BATCH: usize = 16;
/// (after the groups' starts and counts, two floats a group: with sixteen people variants and 48 vehicle models those
/// run to float 450)
pub const H_EVENT: usize = 452;

pub const B_VEH_NEAR: usize = 0;
/// the converted cars' outer level, beyond Cfg::veh_outer to the near level's end (Quality.lifeCarOuter; the built
/// models draw their near level in these groups too); between the near and the middle groups, so "below B_VEH_MID" is
/// still every vehicle drawn near (the drivers, the headlights)
pub const B_VEH_OUT: usize = N_MODEL;
pub const B_VEH_MID: usize = 2 * N_MODEL;
pub const B_VEH_FAR: usize = 3 * N_MODEL;
pub const B_PED: usize = B_VEH_FAR + 1;
/// a people variant's groups: near, middle, far, close (the close level is the Sketchfab people's: ped.rs VK_CLOSE)
pub const PED_LEVELS: usize = 4;
pub const B_DOG: usize = B_PED + PED_LEVELS * crate::MAX_VARIANT;
pub const B_LEASH: usize = B_DOG + 2;
pub const B_BIRD: usize = B_LEASH + 1;
/// the drivers (src/npc/driver.ts): copies of the records of the moving vehicles within Cfg::driver_r and in view, the
/// men's and the women's at the people's near level, then the same at their middle level (beyond the people's near
/// range), so each of their draws sees only its own
pub const B_DRV_M: usize = B_BIRD + 1;
pub const B_DRV_F: usize = B_BIRD + 2;
pub const B_DRV_M1: usize = B_BIRD + 3;
pub const B_DRV_F1: usize = B_BIRD + 4;
pub const N_BATCH: usize = B_DRV_F1 + 1;
/// drivers at most (src/npc/layout.ts DRV_CAP)
pub const DRV_CAP: usize = 48;
/// (and looked at where the list holds the vehicles all round: the first DRV_CAP of these by class)
pub const DRV_ROUND: usize = 4 * DRV_CAP;
/// The hairstyles drawn as cards (src/hair/street.ts): a group a style, a man's eight then a woman's, each a list of
/// the people within Cfg::hair_r who wear it, by their record's first texel (four to a texel), after the drivers. Their
/// starts and counts after the horns: a group's start texel and count at H_HAIR + 2 x style (src/npc/layout.ts B.hair)
pub const H_HAIR: usize = 488;
pub const HAIR_SLOTS: usize = 16;
/// The same for those who wear it light (src/hair/street.ts, his level 2): everybody within Cfg::hair_r but the nearest
/// Cfg::hair_full; after the hawkers' groups (src/npc/layout.ts B.hairLight)
pub const H_HAIR_L: usize = 640;
/// Adam's slots (Sim::hum): how many people wear each (alive, drawn or not, the game's held ones too), from
/// H_WEAR, and the slot table's version they were counted under at H_SLOT_VER (src/npc/outfits.ts swaps a slot's
/// outfit only when none wear it under a table that stopped dressing anyone new in it)
pub const H_WEAR: usize = 520;
pub const H_SLOT_VER: usize = H_WEAR + crate::MAX_VARIANT;
/// What people carry on their heads (hawk.rs, src/render/trade.ts): three levels, near (within Cfg::load_near), middle
/// (to Cfg::load_far) and close (within Cfg::load_close), of LOAD_KINDS lists each, a list's start texel and count at H_LOAD + 2 x (level x LOAD_KINDS +
/// kind). Kind 0 is everyone with a load (their head ring), 1 to 9 the loads (L_*). A list is the people's record
/// starts, four to a texel, as the hairstyles' are; after them
pub const H_LOAD: usize = 540;
/// The hawkers' groups at the lights: how many, then four numbers each from H_BASE: where their things stand (x, height,
/// z from the snapshot's origin, and yaw)
pub const H_BASES: usize = 600;
pub const H_BASE: usize = 604;
/// The beach quads' riders (rides.rs; src/npc/rider.ts): copies of the ridden quads' records, a group a sex a level of
/// the people's (the man's near, middle and far, then the woman's), each one's start texel and count from here
/// (src/npc/layout.ts B.rider)
pub const H_RIDER: usize = 680;
/// Those who drink at the bars (ped.rs C_DRINK; src/render/heldDrinks.ts draws what they hold): the lists of their records,
/// nearest level first (within Cfg::held's three reaches), a list's start texel and count each
pub const H_HELD: usize = 700;
pub const HELD_LISTS: usize = 3;
pub const HELD_CAP: usize = 64;
const _: () = assert!(H_RIDER + 12 <= H_HELD && H_HELD + 2 * HELD_LISTS <= 1024);
/// (a vehicle's group in a byte or two: its cell times NC, and its class; the cells are the groups up to the far one, then
/// the far one's by role: cull.rs)
const _: () = assert!(CELLS == B_VEH_FAR + crate::N_ROLE);
const _: () = assert!(H_HAIR_L + 4 * HAIR_SLOTS <= 1024 && H_RIDER >= H_HAIR_L + 2 * HAIR_SLOTS && H_RIDER + 12 <= 1024 && (H_RIDER - H_BATCH) % 2 == 0);
const LOAD_LISTS: usize = 3 * crate::hawk::LOAD_KINDS;
const _: () = assert!(H_SLOT_VER < H_LOAD && H_LOAD + 2 * LOAD_LISTS <= H_BASES && H_BASE + 4 * crate::hawk::MAX_GROUP <= H_HAIR_L && H_HAIR_L + 2 * HAIR_SLOTS <= 1024);
const _: () = assert!(H_BATCH + 2 * N_BATCH <= H_EVENT && H_EVENT + 4 * 8 <= H_HAIR && H_HAIR + 2 * HAIR_SLOTS <= H_WEAR && H_SLOT_VER < 1024 && (H_HAIR - H_BATCH) % 2 == 0);
/// (a person's hairstyle drawn as cards, in their group's word: above the dog they walk, bits 8 and 9)
const HAIR_BIT: u16 = 0x1000;
/// (and theirs is the full one, not the light)
const FULL_BIT: u16 = 0x2000;

/// Where someone drinking is in their motion at `t` seconds, in frames counted on without end. The clip (`len` frames)
/// lifts the drink to the lips and takes it down again the same way, its first frame the lowest: played over and over they
/// drank without a pause (Kobina's beach bars, 22 Dec 2026). A sip of theirs is the clip at its own pace; between two of
/// them the drink stays low for some seconds, SIP_LOW frames either side of the lowest gone through at a crawl, so it and
/// its holder sway instead of standing still. The pace changes over SIP_EASE seconds. Everybody has a round of their own.
pub(crate) fn sip(t: f32, seed: u32, len: f32, rate: f32) -> f64 {
    let (own, own2) = (unit(hash32(seed ^ 0x51b0)) as f64, unit(hash32(seed ^ 0x51b1)) as f64);
    let (len, fast, rest) = (len as f64, 30.0 * rate as f64, SIP_REST.0 + (SIP_REST.1 - SIP_REST.0) * own);
    let slow = 2.0 * SIP_LOW / rest;
    let ease = SIP_EASE * (fast + slow);
    let top = (len - 2.0 * SIP_LOW - ease).max(0.0) / fast;
    let round = rest + 2.0 * SIP_EASE + top;
    let at = t as f64 + own2 * round;
    let k = (at / round).floor();
    let u = at - k * round;
    // (frames from the pace going up, from its middle, from it coming down, then the rest)
    let half = 0.5 * (fast - slow) / SIP_EASE;
    let f = if u < SIP_EASE {
        slow * u + half * u * u
    } else if u < SIP_EASE + top {
        0.5 * ease + fast * (u - SIP_EASE)
    } else if u < 2.0 * SIP_EASE + top {
        let q = u - SIP_EASE - top;
        0.5 * ease + fast * top + fast * q - half * q * q
    } else {
        ease + fast * top + slow * (u - 2.0 * SIP_EASE - top)
    };
    k * len + SIP_LOW + f
}
const SIP_LOW: f64 = 8.0;
const SIP_EASE: f64 = 0.45;
/// the shortest and the longest somebody goes without a sip (s)
const SIP_REST: (f64, f64) = (6.0, 15.0);

const VEH_TEXELS: usize = 3;
const PED_TEXELS: usize = 6;
const LEASH_TEXELS: usize = 4;
const BIRD_TEXELS: usize = 3;
/// (a record's group, in the low byte, and for a person the dog they walk in bits 8 and 9: a group past 63 fits)
const SKIP: u16 = u16::MAX;

/// What rank_people says of a person (Sim::lod): in view or nearly; drawn as the full model (an Adam person's LOD 0);
/// as the near one; their hair the full one
const R_AHEAD: u8 = 1;
const R_FULL: u8 = 2;
const R_NEAR: u8 = 4;
const R_HAIR: u8 = 8;
/// How far past the view's edge someone still counts as ahead (rad): what a fast turn covers before the next snapshot
const TURN: f32 = 0.6;

impl Sim {
    /// The people ahead of the camera, the nearest first, given the full model, the near one and the full hair until the
    /// preset's numbers are out (Cfg::full_n, near_n, hair_full): a crowd's cost stops growing with the crowd. Whoever
    /// has one keeps it until somebody is clearly nearer, so two people at one distance do not swap back and forth.
    fn rank_people(&mut self, pnear: f32) {
        let cam = self.cam;
        let (sh, (st, ct)) = ((1.0 - cam.cos_half * cam.cos_half).max(0.0).sqrt(), TURN.sin_cos());
        let edge = cam.cos_half * ct - sh * st;
        let (near2, hair2) = (pnear * pnear, self.cfg.hair_r * self.cfg.hair_r);
        self.rank.clear();
        let p = &self.p;
        for i in 0..p.hi {
            let was = self.lod[i];
            self.lod[i] = 0;
            if !p.alive[i] || p.kind[i] == K_STRAY || p.flags[i] & PF_GAME != 0 {
                continue;
            }
            let (dx, dy, dz) = (p.x[i] - cam.x, p.y[i] - cam.y, p.z[i] - cam.z);
            let d2 = dx * dx + dy * dy + dz * dz;
            // (their middle a metre up, and a metre to spare about it; anyone within arm's reach is always ahead)
            if d2 > 6.25 && dx * cam.fx + dy * cam.fy + (dz + 1.0) * cam.fz < edge * d2.sqrt() - 1.0 {
                continue;
            }
            self.lod[i] = R_AHEAD;
            if d2 < near2.max(hair2) && self.rank.len() < self.rank.capacity() {
                let key = d2 * if was & R_FULL != 0 { 0.7 } else if was & (R_NEAR | R_HAIR) != 0 { 0.82 } else { 1.0 };
                self.rank.push((key.to_bits() as u64) << 32 | (d2 < near2) as u64 * 0x8000_0000 | i as u64);
            }
        }
        self.rank.sort_unstable();
        let (mut full, mut near, mut hair) = (if self.hum { self.cfg.full_n } else { 0 }, self.cfg.near_n, self.cfg.hair_full);
        for &e in &self.rank {
            let i = (e & 0x7fff_ffff) as usize;
            if e & 0x8000_0000 != 0 {
                if full > 0 {
                    full -= 1;
                    self.lod[i] |= R_FULL;
                } else if near > 0 {
                    near -= 1;
                    self.lod[i] |= R_NEAR;
                }
            }
            // (under a cap or a load the scalp alone is hair: nobody's turn is spent on it)
            if hair > 0 && (self.p.look[i] as u32 >> 9) & (crate::ped::O_CAP | crate::ped::O_LOAD) == 0 && self.p.load[i] == 0 {
                hair -= 1;
                self.lod[i] |= R_HAIR;
            }
            if full + near + hair == 0 {
                break;
            }
        }
    }

    pub(crate) fn write_out(&mut self) {
        let w = self.cfg.tex_w;
        let cam = self.cam;
        let (ox, oy) = ((cam.x / 64.0).round() * 64.0, (cam.y / 64.0).round() * 64.0);
        // (Quality.lifeCull: every vehicle in range has its record, those the camera could come to see soonest first in
        // their group; the counts, the view they were made for and the shadows' lists have a header row of their own)
        let culled = self.cull.mode > 0;
        let head = if culled { 2 * w } else { w };
        if culled {
            self.cull.begin(&cam);
        }
        for v in &mut self.out[..head * 4] {
            *v = 0.0;
        }
        let mut cells = [0u32; CELLS * NC];
        let mut count = [0usize; N_BATCH];
        let mut start = [0usize; N_BATCH];
        let detail = self.cfg.detail;
        // ---- vehicles: which group each is in
        let (near, mid) = match detail { 0 => (0.0f32, 0.0f32), 1 => (0.0, 110.0), 2 => (42.0, 170.0), _ => (65.0, 260.0) };
        // (within `outer` the near level, beyond it to `near` the outer one: Quality.lifeCarOuter, 0 = none)
        let outer = if self.cfg.veh_outer > 0.0 { self.cfg.veh_outer.min(near) } else { near };
        // (where a driver is drawn at the people's near level: their near range, below)
        let dnear = match detail { 0 | 1 => 0.0f32, 2 => 13.0, _ => 20.0 };
        for i in 0..self.v.hi {
            let mut b = SKIP;
            if self.v.alive[i] {
                let (x, y, z) = (self.v.x[i], self.v.y[i], self.v.z[i]);
                let m = self.v.model[i] as usize;
                let (class, shade) = if culled {
                    self.cull.classes(m, [self.v.ox[i], self.v.oy[i], self.v.oz[i], self.v.oh[i]], [x, y, z, self.v.h[i]], self.v.slope[i])
                } else {
                    (0, 0)
                };
                if culled || cam.sees(x, y, z + 1.0, 9.0) {
                    let d2 = (x - cam.x).powi(2) + (y - cam.y).powi(2) + (z - cam.z).powi(2);
                    let far = B_VEH_FAR + if culled { self.model_role[m] as usize } else { 0 };
                    let k = if d2 < outer * outer { B_VEH_NEAR + m } else if d2 < near * near { B_VEH_OUT + m } else if d2 < mid * mid { B_VEH_MID + m } else { far };
                    b = (k * NC + class) as u16;
                    cells[b as usize] += 1;
                    if culled {
                        self.cull.shade[i] = shade as u8;
                    }
                }
            }
            self.scratch[i] = b;
        }
        // parked cars: the same groups, no near level beyond 30 m
        let n_veh = self.v.hi;
        for k in 0..self.k.n {
            let mut b = SKIP;
            let (x, y, z) = (self.k.x[k], self.k.y[k], self.k.z[k]);
            let m = self.k.model[k] as usize;
            let (class, shade) = if culled { let p = [x, y, z, self.k.h[k]]; self.cull.classes(m, p, p, 0.0) } else { (0, 0) };
            if culled || cam.sees(x, y, z + 1.0, 9.0) {
                let d2 = (x - cam.x).powi(2) + (y - cam.y).powi(2) + (z - cam.z).powi(2);
                let pn = (near * near).min(900.0);
                let far = B_VEH_FAR + if culled { self.model_role[m] as usize } else { 0 };
                let g = if d2 < (outer * outer).min(pn) { B_VEH_NEAR + m } else if d2 < pn { B_VEH_OUT + m } else if d2 < mid * mid { B_VEH_MID + m } else { far };
                b = (g * NC + class) as u16;
                cells[b as usize] += 1;
                if culled {
                    self.cull.shade[n_veh + k] = shade as u8;
                }
            }
            self.scratch[n_veh + k] = b;
        }
        // the beaches' quads (rides.rs): the near and the middle level as the rest, their own far one in the outer groups
        // (the shared far level is a car's of their role)
        // (the middle one on the lowest preset too, within 30 m: ridden past at arm's length, where the far one's racks come apart)
        let quad_mid = (mid * 0.5).max(30.0);
        let rd = &mut self.rd;
        let (n_ride, n_hire) = if rd.model > 0 { (rd.n, rd.n_hire) } else { (0, 0) };
        for k in 0..n_ride + n_hire {
            let (on, x, y, z) = if k < n_ride { let g = &rd.ride[k]; (g.alive && !g.taken, g.x, g.y, g.z) } else { let h = &rd.hire[k - n_ride]; (!h.taken, h.x, h.y, h.z) };
            rd.b[k] = SKIP;
            if on && (culled || cam.sees(x, y, z + 1.0, 2.0)) {
                let d2 = (x - cam.x).powi(2) + (y - cam.y).powi(2) + (z - cam.z).powi(2);
                // (past this a quad is a couple of pixels)
                if d2 < 600.0 * 600.0 {
                    let g = rd.model + if d2 < (near * near).min(900.0) { B_VEH_NEAR } else if d2 < quad_mid * quad_mid { B_VEH_MID } else { B_VEH_OUT };
                    let mut class = 0;
                    if culled {
                        let (o, h, slope) = if k < n_ride { let g = &rd.ride[k]; ([g.ox, g.oy, g.oz, g.oh], g.h, g.slope) } else { let h = &rd.hire[k - n_ride]; ([x, y, z, h.h], h.h, h.slope) };
                        let (body, shade) = self.cull.classes(rd.model, o, [x, y, z, h], slope);
                        class = body;
                        self.cull.shade[n_veh + self.k.n + k] = shade as u8;
                    }
                    rd.b[k] = (g * NC + class) as u16;
                    cells[rd.b[k] as usize] += 1;
                }
            }
        }
        // records begin after the header's row, or rows
        let mut at = head;
        let mut cur = [0usize; CELLS * NC];
        for (k, &n) in cells.iter().enumerate() {
            let g = (k / NC).min(B_VEH_FAR);
            if k % NC == 0 && k / NC == g {
                start[g] = at;
            }
            cur[k] = at;
            count[g] += n as usize;
            at += n as usize * VEH_TEXELS;
        }
        let veh_run = (head, (at - head) / VEH_TEXELS);
        // (and where a record's shadow is listed: cull.rs)
        let listed = |k: usize, role: u32, shade: u8| ((k / 4) as u32) << 7 | role << 3 | shade as u32;
        let night = if cam.night > 0.5 { 4.0 } else { 0.0 };
        // (the nearest with their lamps on: lamps.rs)
        self.lamps.begin();
        let lit = night > 0.0 && self.lamps.on();
        let eye = [cam.x as f64 - ox as f64, cam.z as f64, -(cam.y as f64) + oy as f64];
        for i in 0..self.v.hi {
            if !self.v.alive[i] {
                continue;
            }
            let v = &mut self.v;
            let h = v.oh[i] + turn(v.oh[i], v.h[i]);
            let b = self.scratch[i];
            if b != SKIP {
                let k = cur[b as usize] * 4;
                cur[b as usize] += VEH_TEXELS;
                if k + VEH_TEXELS * 4 <= self.out.len() {
                    let o = &mut self.out[k..k + VEH_TEXELS * 4];
                    o[0] = v.ox[i] - ox;
                    o[1] = v.oz[i];
                    o[2] = -(v.oy[i] - oy);
                    o[3] = v.oh[i];
                    o[4] = v.x[i] - ox;
                    o[5] = v.z[i];
                    o[6] = -(v.y[i] - oy);
                    o[7] = h;
                    o[8] = v.col[i];
                    // (and a quarter on it while its lights flash: every reader takes the word's whole bits, mod 8, by 8
                    // or by 512, and none of them the fraction: mind.rs flashing)
                    o[9] = (v.flags[i] & 3) as f32 + night + v.model[i] as f32 * 8.0
                        + if crate::mind::flashing(if crate::mind::FLASH_ALL { (self.t + i as f32 * 0.37) % 2.0 } else { self.t - v.flash_t[i] }) { 0.25 } else { 0.0 };
                    // the climb and the steering in one number (whole part: the slope in 4000ths about 2000; fraction: the
                    // steering about a half), then how far the wheels have turned
                    o[10] = ((v.slope[i] + 0.5) * 4000.0).round().clamp(0.0, 4000.0) + (v.steer[i] / 1.4 + 0.5).clamp(0.002, 0.998);
                    o[11] = v.spin[i];
                    if lit && (b as usize) < B_VEH_FAR * NC && (!culled || cam.sees(v.x[i], v.y[i], v.z[i] + 1.0, 9.0)) {
                        self.lamps.look(k, o, eye);
                    }
                    // a driver at its wheel: a near vehicle (not the okada, whose rider is its own) within the drivers'
                    // range and in the view's cone itself (not only within the 30 m everything is kept in); a private
                    // car's driver is a woman one time in three
                    let m = v.kind[i];
                    // (with the vehicles all round in the list, all of theirs, by their vehicles' classes)
                    let class = b as usize % NC;
                    if (b as usize) < B_VEH_MID * NC && m != M_MOTO && self.drv.len() < if culled { DRV_ROUND } else { DRV_CAP } {
                        let (dx, dy, dz) = (v.x[i] - cam.x, v.y[i] - cam.y, v.z[i] + 1.2 - cam.z);
                        let d2 = dx * dx + dy * dy + dz * dz;
                        let dr = self.cfg.driver_r;
                        if d2 < dr * dr {
                            let d = d2.sqrt().max(0.1);
                            if culled || dx * cam.fx + dy * cam.fy + dz * cam.fz > (cam.cos_half - 3.5 / d - 0.04) * d {
                                let woman = m <= M_PICKUP && v.flags[i] & VF_TAXI == 0 && hash32(v.col[i].to_bits()) % 3 == 0;
                                // (the people's levels: the near one within its range, the middle one beyond)
                                let far = d2 > dnear * dnear;
                                self.drv.push((k as u32) << 5 | (class as u32) << 2 | (far as u32) << 1 | woman as u32);
                            }
                        }
                    }
                    if culled {
                        self.cull.cast.push(listed(k, self.model_role[v.model[i] as usize] as u32, self.cull.shade[i]));
                    }
                }
            }
            v.ox[i] = v.x[i];
            v.oy[i] = v.y[i];
            v.oz[i] = v.z[i];
            v.oh[i] = v.h[i];
        }
        for k in 0..self.k.n {
            let b = self.scratch[n_veh + k];
            if b == SKIP {
                continue;
            }
            let q = cur[b as usize] * 4;
            cur[b as usize] += VEH_TEXELS;
            if q + VEH_TEXELS * 4 <= self.out.len() {
                let p = &self.k;
                let o = &mut self.out[q..q + VEH_TEXELS * 4];
                o[0] = p.x[k] - ox;
                o[1] = p.z[k];
                o[2] = -(p.y[k] - oy);
                o[3] = p.h[k];
                o[4] = o[0];
                o[5] = o[1];
                o[6] = o[2];
                o[7] = o[3];
                o[8] = p.col[k];
                o[9] = (p.flags[k] & 6) as f32 + p.model[k] as f32 * 8.0; // lamps out (4: lit, a placed car's: own.rs)
                o[10] = 2000.5; // level, wheels straight
                // its wheels as they happened to stop, below zero: a parked car (a moving one's turn is never below
                // zero), which has nobody at the wheel (src/npc/driver.ts)
                o[11] = -1.0 - p.col[k] * 0.37 % 6.2832;
                if culled {
                    self.cull.cast.push(listed(q, self.model_role[p.model[k] as usize] as u32, self.cull.shade[n_veh + k]));
                }
            }
        }
        // (the beaches' quads, and their riders: where the record is, the level, the sex, the quad's class)
        let mut riders = [(0u32, 0u8, 0u8); crate::rides::RIDE_CAP];
        let mut n_riders = 0;
        for k in 0..n_ride + n_hire {
            let rd = &mut self.rd;
            let b = rd.b[k];
            if b != SKIP {
                let q = cur[b as usize] * 4;
                cur[b as usize] += VEH_TEXELS;
                if q + VEH_TEXELS * 4 <= self.out.len() {
                    let o = &mut self.out[q..q + VEH_TEXELS * 4];
                    let model = rd.model as f32 * 8.0;
                    if k < n_ride {
                        let g = &rd.ride[k];
                        o.copy_from_slice(&[g.ox - ox, g.oz, -(g.oy - oy), g.oh, g.x - ox, g.z, -(g.y - oy), g.oh + turn(g.oh, g.h), g.col,
                            g.brake as u32 as f32 + night + model, ((g.slope + 0.5) * 4000.0).round().clamp(0.0, 4000.0) + (g.steer / 1.4 + 0.5).clamp(0.002, 0.998), g.spin]);
                        if lit && (!culled || cam.sees(g.x, g.y, g.z + 1.0, 2.0)) {
                            self.lamps.look(q, o, eye);
                        }
                        // (a rider at the people's levels by their distance: the near one is drawn where the preset has it)
                        let d2 = (g.x - cam.x).powi(2) + (g.y - cam.y).powi(2) + (g.z + 1.2 - cam.z).powi(2);
                        let (rn, rm) = match detail { 0 => (0.0f32, 12.0f32), 1 => (0.0, 30.0), 2 => (13.0, 46.0), _ => (20.0, 70.0) };
                        if d2 < 260.0 * 260.0 {
                            let l = if d2 < rn * rn { 0 } else if d2 < rm * rm { 1 } else { 2 };
                            riders[n_riders] = (q as u32, l + if g.woman { 3 } else { 0 }, (b as usize % NC) as u8);
                            n_riders += 1;
                        }
                    } else {
                        let h = &rd.hire[k - n_ride];
                        o.copy_from_slice(&[h.x - ox, h.z, -(h.y - oy), h.h, h.x - ox, h.z, -(h.y - oy), h.h, h.col, model,
                            ((h.slope + 0.5) * 4000.0).round().clamp(0.0, 4000.0) + 0.5, -1.0 - h.col * 0.37 % 6.2832]);
                    }
                    if culled {
                        self.cull.cast.push(listed(q, QUADS, self.cull.shade[n_veh + self.k.n + k]));
                    }
                }
            }
            if k < n_ride {
                let g = &mut rd.ride[k];
                (g.ox, g.oy, g.oz, g.oh) = (g.x, g.y, g.z, g.h);
            }
        }
        // ---- people, then dogs (strays, and the ones on a leash), in records of one size
        // (the lowest preset has no near level, and draws the middle one only for whoever is within a few metres)
        let (pnear, pmid) = match detail { 0 => (0.0f32, 12.0f32), 1 => (0.0, 30.0), 2 => (13.0, 46.0), _ => (20.0, 70.0) };
        let pclose = self.cfg.ped_close;
        let hair_r2 = self.cfg.hair_r * self.cfg.hair_r;
        self.hair.clear();
        self.rank_people(pnear);
        self.loads.clear();
        self.held.clear();
        let held2 = self.cfg.held.map(|r| r * r);
        let (load_n2, load_f2) = (self.cfg.load_near * self.cfg.load_near, self.cfg.load_far * self.cfg.load_far);
        let load_c2 = self.cfg.load_close.min(self.cfg.load_near).powi(2);
        let nv = self.cfg.n_variant;
        let mut dogs = 0usize;
        let dog_cap = self.cfg.dog_cap;
        // (Quality.lifeCull: in each group those the camera could come to see soonest first, those behind walls after them, as
        // the vehicles stand: cull.rs. A person's class is above the dog they walk in their group's word)
        let mut peds = [[0u32; NC]; PEDS];
        let mut darks = [[0u32; NC]; crate::MAX_VARIANT];
        let mut wear = [0u32; crate::MAX_VARIANT];
        for i in 0..self.p.hi {
            let mut b = SKIP;
            if self.p.alive[i] && self.p.kind[i] != K_STRAY {
                wear[(self.p.variant[i] as usize).min(crate::MAX_VARIANT - 1)] += 1;
            }
            // (not someone the game holds: it draws them itself, game.rs)
            if self.p.alive[i] && self.p.flags[i] & PF_GAME == 0 {
                let (x, y, z) = (self.p.x[i], self.p.y[i], self.p.z[i]);
                if cam.sees(x, y, z + 1.0, 2.5) {
                    let d2 = (x - cam.x).powi(2) + (y - cam.y).powi(2) + (z - cam.z).powi(2);
                    let dog_lod = if d2 < 28.0 * 28.0 && detail >= 2 { 0 } else { 1 };
                    if self.p.kind[i] == K_STRAY {
                        if dogs < dog_cap {
                            dogs += 1;
                            b = (B_DOG + dog_lod) as u16;
                            count[B_DOG + dog_lod] += 1;
                        }
                    } else {
                        let v = (self.p.variant[i] as usize).min(nv - 1);
                        // (who has the full model, the near one and the full hair: rank_people; nobody behind the camera
                        // is drawn past the far level, which is what casts their shadow)
                        let rk = self.lod[i];
                        let l = if rk & R_AHEAD == 0 { 2 } else if rk & R_FULL != 0 || (d2 < pclose * pclose && self.var_kind[v] & crate::ped::VK_CLOSE != 0) { 3 }
                            else if rk & R_NEAR != 0 { 0 } else if d2 < pmid * pmid { 1 } else { 2 };
                        let k = B_PED + v * PED_LEVELS + l;
                        count[k] += 1;
                        b = k as u16;
                        if culled {
                            // (one aboard a train is where their car is: drawn as the train is)
                            let aboard = self.p.kind[i] == crate::ped::K_BOARD && self.bd.ride[i] > 0;
                            let p = &self.p;
                            let (body, shade) = if aboard { (0, 0) } else { self.cull.person([p.ox[i], p.oy[i], p.oz[i], p.oh[i]], [x, y, z, p.h[i]]) };
                            peds[k - B_PED][body] += 1;
                            darks[v][shade] += 1;
                            self.pcls[i] = body as u8;
                        }
                        // their hairstyle as its cards within the hair's range, but under a cap or a head load (whose
                        // scalp alone shows as hair: src/hair/street.ts) and at the far level
                        let look = self.p.look[i] as u32;
                        if l != 2 && d2 < hair_r2 && (look >> 9) & (crate::ped::O_CAP | crate::ped::O_LOAD) == 0 && self.p.load[i] == 0 {
                            b |= HAIR_BIT | if rk & R_HAIR != 0 { FULL_BIT } else { 0 };
                        }
                        // the dog it walks, drawn out to 110 m, and the leash to 60
                        if self.p.flags[i] & PF_DOG != 0 && self.p.kind[i] != K_STAND && d2 < 110.0 * 110.0 && dogs < dog_cap {
                            dogs += 1;
                            count[B_DOG + dog_lod] += 1;
                            b |= 0x100 << dog_lod.min(1);
                            if d2 < 60.0 * 60.0 {
                                count[B_LEASH] += 1;
                            }
                        }
                    }
                }
            }
            self.scratch[i] = b;
        }
        let ped_first = at;
        for k in B_PED..B_LEASH {
            start[k] = at;
            at += count[k] * PED_TEXELS;
        }
        let ped_run = (ped_first, (at - ped_first) / PED_TEXELS);
        start[B_LEASH] = at;
        at += count[B_LEASH] * LEASH_TEXELS;
        let mut cur = start;
        let len = self.out.len();
        let mut pcur = [[0usize; NC]; PEDS];
        if culled {
            for (g, of) in peds.iter().enumerate() {
                let mut to = start[B_PED + g];
                for (c, n) in of.iter().enumerate() {
                    pcur[g][c] = to;
                    to += *n as usize * PED_TEXELS;
                }
                cull::counts(&mut self.out, w * 4 + C_PED + g * COUNTS, of);
            }
            for (v, of) in darks.iter().enumerate() {
                cull::counts(&mut self.out, w * 4 + C_SHADE + v * COUNTS, of);
            }
        }
        for i in 0..self.p.hi {
            if !self.p.alive[i] {
                continue;
            }
            let p = &mut self.p;
            let h = p.oh[i] + turn(p.oh[i], p.h[i]);
            // (as they are sent: the ground's slope with them, tilt.rs)
            let oh_ = crate::tilt::onto(p.oh[i], self.tl.sent[i]);
            let h_ = oh_ + (h - p.oh[i]);
            let raw = self.scratch[i];
            if raw != SKIP {
                let stray = p.kind[i] == K_STRAY;
                let (b, dog) = if stray { (raw as usize, 0) } else { ((raw & 0xFF) as usize, (raw >> 8) & 3) };
                let class = if culled && !stray { self.pcls[i] as usize } else { 0 };
                let at = if culled && !stray { &mut pcur[b - B_PED][class] } else { &mut cur[b] };
                let k = *at * 4;
                *at += PED_TEXELS;
                if !stray && raw & HAIR_BIT != 0 && k + PED_TEXELS * 4 <= len {
                    self.hair.push(((k / 4) as u32) << 8 | (class as u32) << 5 | if raw & FULL_BIT != 0 { 0 } else { 16 } | (p.look[i] as u32 >> 5) & 15);
                }
                if !stray && p.load[i] != 0 && k + PED_TEXELS * 4 <= len {
                    let d2 = (p.x[i] - cam.x).powi(2) + (p.y[i] - cam.y).powi(2) + (p.z[i] - cam.z).powi(2);
                    if d2 < load_f2 && self.loads.len() < self.loads.capacity() {
                        self.loads.push(((k / 4) as u32) << 8 | (if d2 < load_c2 { 2 } else { (d2 >= load_n2) as u32 }) << 4 | p.load[i] as u32);
                    }
                }
                if held2[2] > 0.0 && !stray && self.clip_is[p.clip[i] as usize].0 & F_SIPS != 0 && k + PED_TEXELS * 4 <= len && self.held.len() < HELD_CAP {
                    let d2 = (p.x[i] - cam.x).powi(2) + (p.y[i] - cam.y).powi(2) + (p.z[i] - cam.z).powi(2);
                    if let Some(l) = held2.iter().position(|&r| d2 < r) {
                        self.held.push(((k / 4) as u32) << 2 | l as u32);
                    }
                }
                if k + PED_TEXELS * 4 <= len {
                    // (an Adam outfit's shoes' lift, under its wearer: ped.rs Slot)
                    let lift = if self.hum && !stray { self.slot[(p.variant[i] as usize).min(crate::MAX_VARIANT - 1)].lift } else { 0.0 };
                    let o = &mut self.out[k..k + PED_TEXELS * 4];
                    o[0] = p.ox[i] - ox;
                    o[1] = p.oz[i] + lift;
                    o[2] = -(p.oy[i] - oy);
                    o[3] = oh_;
                    o[4] = p.x[i] - ox;
                    o[5] = p.z[i] + lift;
                    o[6] = -(p.y[i] - oy);
                    o[7] = h_;
                    // (aboard a train: their place in the car, three's axes, and which car by how high: board.rs, materials.ts rideOf)
                    let aboard = if p.kind[i] == crate::ped::K_BOARD { self.bd.ride[i] } else { 0 };
                    if aboard > 0 {
                        let (w, q, up) = (self.bd.was[i], self.bd.loc[i], crate::board::RIDES * aboard as f32 + lift);
                        o[..8].copy_from_slice(&[w[0], w[2] + up, -w[1], w[3], q[0], q[2] + up, -q[1], w[3] + turn(w[3], q[3])]);
                    }
                    if stray {
                        let moving = p.state[i] == 0;
                        o[8] = p.speed[i] * 6.6;
                        o[9] = if moving { 1.0 } else { 0.0 };
                        o[10] = unit(p.seed[i]);
                        o[11] = 1.0; // no collar
                        o[12] = 0.0;
                        o[13] = 0.0;
                        o[14] = -p.scale[i];
                        o[15] = 0.0;
                        o[16] = p.dog_col[i];
                        o[17..24].fill(0.0);
                    } else {
                        // (rows on from the rig's are a skeleton's of its own: the Sketchfab people's)
                        let c = self.clip[p.clip[i] as usize];
                        let base = self.var_row[p.variant[i] as usize];
                        // (the row the clip begins at, and over it the row of the legs of one who sits: materials.ts LEGS)
                        let ([rows, a_frame], (is, _)) = (self.clip_rows[p.clip[i] as usize], self.clip_is[p.clip[i] as usize]);
                        // (a passenger sitting down: still going from one motion to the other)
                        let sits = is & F_SEATED != 0 && !(p.kind[i] == crate::ped::K_BOARD && self.t - self.span - p.clipb_t[i] < 0.25);
                        o[8] = c[0] + base + if sits { 65_536.0 * p.legs[i] as f32 } else { 0.0 };
                        o[9] = rows;
                        o[10] = p.clip_rate[i] * a_frame;
                        o[11] = p.clip_t0[i];
                        if is & F_SIPS != 0 {
                            // (between this snapshot and the last their motion runs straight from one place to the other)
                            let (a, b) = (sip(self.t - self.span, p.seed[i], c[1], p.clip_rate[i]), sip(self.t, p.seed[i], c[1], p.clip_rate[i]));
                            let rate = (((b - a) as f32) / (self.span * 30.0)).max(1e-3);
                            o[11] = self.t - (b.rem_euclid(c[1] as f64) as f32) / (rate * 30.0);
                            o[10] = rate * a_frame;
                        }
                        o[12] = p.clipb[i] + base;
                        o[13] = p.look[i];
                        o[14] = p.scale[i];
                        o[15] = p.clipb_t[i];
                        if sits {
                            // (nobody who sits goes from one motion to another: where that would be is how the head is
                            // turned, now and at the last snapshot, a time long past: src/npc/materials.ts gazeOf)
                            o[12] = crate::gaze::word(p.gaze[i].turn);
                            o[15] = -10.0 - crate::gaze::word(p.gaze[i].was);
                        }
                        o[16] = p.c_top[i];
                        o[17] = p.c_bot[i];
                        o[18] = p.c_out[i];
                        o[19] = p.c_acc[i];
                        o[20] = p.skin[i];
                        o[21] = p.look2[i];
                        o[22] = p.shoe[i];
                        // the build (to the 0.01 the shader reads it at), and above it the pose laid under the clip
                        // (src/npc/materials.ts POSE_GLSL): the head's yaw 7 bits, its pitch 2, the lean 3, the brace 1
                        let yaw = ((p.hyaw[i] / POSE_YAW).round() as i32 + 64).clamp(1, 127) as u32;
                        // (the pose's brace only where no cower clip plays it: ped.rs C_COWER)
                        let braced = p.brace[i] > 0.0 && p.clip[i] != crate::ped::C_COWER;
                        let code = if p.hyaw[i].abs() > 0.012 || p.hpitch[i] > 0 || p.lean[i] > 0 || braced {
                            yaw | (p.hpitch[i] as u32 & 3) << 7 | (p.lean[i] as u32 & 7) << 9 | if braced { 4096 } else { 0 }
                        } else {
                            0
                        };
                        o[23] = (p.build[i] * 100.0).round() * 0.01 + 2.0 * code as f32;
                    }
                }
                if dog != 0 {
                    // half a metre to the owner's left and a leash length ahead; the leash from the hand to the collar
                    let ds = 0.75 + 0.35 * unit(hash32(p.seed[i] ^ 0xD06));
                    let sc = p.scale[i];
                    let place = |x: f32, y: f32, z: f32, hd: f32, up: f32| {
                        let (fx, fy) = (hd.sin(), -hd.cos());
                        let (lx, ly) = (-fy, fx);
                        let dog = (x + lx * 0.5 + fx * 0.95, y + ly * 0.5 + fy * 0.95, z + up);
                        let hand = (x + lx * 0.27 * sc + fx * 0.1, y + ly * 0.27 * sc + fy * 0.1, z + 0.84 * sc);
                        let collar = (dog.0 + fx * 0.3 * ds, dog.1 + fy * 0.3 * ds, z + up + 0.6 * ds);
                        (dog, hand, collar)
                    };
                    // (on its own ground across a slope, not at its owner's height: foot.rs)
                    let (up0, up1) = self.ft.beside(i, p.x[i], p.y[i], h.cos() * 0.5 + h.sin() * 0.95, h.sin() * 0.5 - h.cos() * 0.95, self.step_no);
                    let (d0, h0, c0) = place(p.ox[i], p.oy[i], p.oz[i], p.oh[i], up0);
                    let (d1, h1, c1) = place(p.x[i], p.y[i], p.z[i], h, up1);
                    let b = B_DOG + (dog as usize >> 1).min(1);
                    let k = cur[b] * 4;
                    cur[b] += PED_TEXELS;
                    if k + PED_TEXELS * 4 <= len {
                        let moving = p.state[i] == 0 || p.state[i] == 2;
                        let o = &mut self.out[k..k + PED_TEXELS * 4];
                        o[0] = d0.0 - ox;
                        o[1] = d0.2;
                        o[2] = -(d0.1 - oy);
                        o[3] = oh_;
                        o[4] = d1.0 - ox;
                        o[5] = d1.2;
                        o[6] = -(d1.1 - oy);
                        o[7] = h_;
                        o[8] = p.speed[i] * 6.6 / ds;
                        o[9] = if moving { 1.0 } else { 0.0 };
                        o[10] = unit(p.seed[i]);
                        o[11] = 0.0;
                        o[12] = 0.0;
                        o[13] = 0.0;
                        o[14] = -ds;
                        o[15] = 0.0;
                        o[16] = p.dog_col[i];
                        o[17..24].fill(0.0);
                    }
                    let dx = p.x[i] - cam.x;
                    let dy = p.y[i] - cam.y;
                    let dz = p.z[i] - cam.z;
                    if dx * dx + dy * dy + dz * dz < 60.0 * 60.0 {
                        let k = cur[B_LEASH] * 4;
                        cur[B_LEASH] += LEASH_TEXELS;
                        if k + LEASH_TEXELS * 4 <= len && cur[B_LEASH] <= start[B_LEASH] + count[B_LEASH] * LEASH_TEXELS {
                            let o = &mut self.out[k..k + LEASH_TEXELS * 4];
                            for (q, pt) in [h0, h1, c0, c1].iter().enumerate() {
                                o[q * 4] = pt.0 - ox;
                                o[q * 4 + 1] = pt.2;
                                o[q * 4 + 2] = -(pt.1 - oy);
                                o[q * 4 + 3] = 0.0;
                            }
                        }
                    }
                }
            }
            p.ox[i] = p.x[i];
            p.oy[i] = p.y[i];
            p.oz[i] = p.z[i];
            if p.kind[i] == crate::ped::K_BOARD {
                self.bd.was[i] = self.bd.loc[i];
            }
            p.oh[i] = p.h[i];
            p.gaze[i].was = p.gaze[i].turn;
        }
        // the leash count is what was written (a dog can fall outside its 60 m between the two passes' tests)
        count[B_LEASH] = (cur[B_LEASH] - start[B_LEASH]) / LEASH_TEXELS;
        // ---- birds: a record a bird, all of it the flock's numbers
        start[B_BIRD] = at;
        let now = self.t;
        let mut k = at * 4;
        let mut nb = 0;
        for f in self.b.flocks.iter().filter(|f| f.alive) {
            let (px, py, reach) = match f.mode {
                B_GROUND => (f.x, f.y, 34.0),
                B_TRANSIT => (f.x + f.a.sin() * f.b * (now - f.t0), f.y + f.a.cos() * f.b * (now - f.t0), 26.0),
                _ => (f.x, f.y, f.a + 14.0),
            };
            if !cam.sees(px, py, f.z, reach) {
                continue;
            }
            let tint = Sim::bird_tint(f.species, f.seed);
            for b in 0..f.n as u32 {
                if k + BIRD_TEXELS * 4 > len {
                    break;
                }
                let h = hash32(f.seed.wrapping_add(b.wrapping_mul(0x9E37_79B9)));
                let o = &mut self.out[k..k + BIRD_TEXELS * 4];
                o[0] = f.x - ox;
                o[1] = f.z;
                o[2] = -(f.y - oy);
                o[3] = unit(h);
                o[4] = f.mode as f32;
                match f.mode {
                    B_GROUND => {
                        o[5] = f.t0.max(-1e5);
                        o[6] = f.t1;
                        o[7] = f.a;
                    }
                    B_TRANSIT => {
                        // egrets fly in a V, the rest in a loose bunch
                        let rank = ((b + 1) / 2) as f32;
                        let (across, back) = if f.species == SP_EGRET {
                            (if b & 1 == 0 { rank } else { -rank } * 1.7, rank * 2.0)
                        } else {
                            ((unit(h.rotate_right(3)) - 0.5) * 11.0, unit(h.rotate_right(7)) * 12.0)
                        };
                        o[5] = f.t0;
                        o[6] = across;
                        o[7] = back;
                    }
                    _ => {
                        o[5] = f.t0 + b as f32 * 1.9;
                        o[6] = f.a * (0.75 + 0.5 * unit(h.rotate_right(5)));
                        o[7] = b as f32 * 11.0;
                    }
                }
                o[8] = f.a;
                o[9] = f.b;
                o[10] = tint;
                o[11] = f.species as f32 + (0.85 + 0.3 * unit(h.rotate_right(9))) * 0.25;
                k += BIRD_TEXELS * 4;
                nb += 1;
            }
        }
        count[B_BIRD] = nb;
        // ---- the drivers: their vehicles' records copied after the birds, a group a sex a level
        let mut at = k / 4;
        if culled {
            // (those in the picture soonest first: the cap leaves out the ones behind it, and behind walls)
            self.drv.sort_unstable_by_key(|&e| ((e >> 2 & 7) as u64) << 32 | e as u64);
            self.drv.truncate(DRV_CAP);
        }
        for (key, b) in [(0u32, B_DRV_M), (1u32, B_DRV_F), (2u32, B_DRV_M1), (3u32, B_DRV_F1)] {
            start[b] = at;
            let mut n = 0;
            let mut of = [0u32; NC];
            for q in 0..self.drv.len() {
                let e = self.drv[q];
                if e & 3 != key {
                    continue;
                }
                let (src, dst) = ((e >> 5) as usize, at * 4);
                if dst + VEH_TEXELS * 4 > len {
                    break;
                }
                self.out.copy_within(src..src + VEH_TEXELS * 4, dst);
                at += VEH_TEXELS;
                n += 1;
                of[(e >> 2 & 7) as usize] += 1;
            }
            count[b] = n;
            if culled {
                cull::counts(&mut self.out, w * 4 + C_DRV + key as usize * COUNTS, &of);
            }
        }
        self.drv.clear();
        // (the beach riders', a group a sex a level, the levels of one next to each other: their shadows are one run)
        let mut rider_run = [(0usize, 0usize); 6];
        // (by their quads' classes, else as they come; at most RIDE_CAP: a stable sort of so few allocates nothing)
        riders[..n_riders].sort_by_key(|r| r.2);
        for (b, run) in rider_run.iter_mut().enumerate() {
            run.0 = at;
            let mut of = [0u32; NC];
            for &(src, _, class) in riders[..n_riders].iter().filter(|r| r.1 as usize == b) {
                if at * 4 + VEH_TEXELS * 4 > len {
                    break;
                }
                self.out.copy_within(src as usize..src as usize + VEH_TEXELS * 4, at * 4);
                at += VEH_TEXELS;
                run.1 += 1;
                of[class as usize] += 1;
            }
            if culled {
                cull::counts(&mut self.out, w * 4 + C_RIDER + b * COUNTS, &of);
            }
        }
        // ---- the hairstyles' lists: a style's people, four record starts to a texel, each style from a texel of its own;
        // the full ones, then the light
        let mut hcount = [0usize; 2 * HAIR_SLOTS];
        let mut hstart = [0usize; 2 * HAIR_SLOTS];
        let mut hairs = [[0u32; NC]; 2 * HAIR_SLOTS];
        for &e in &self.hair {
            hcount[(e & 31) as usize] += 1;
            hairs[(e & 31) as usize][(e >> 5 & 7) as usize] += 1;
        }
        for s in 0..2 * HAIR_SLOTS {
            hstart[s] = at;
            at += hcount[s].div_ceil(4);
        }
        if at * 4 > len {
            // (no room: none drawn as cards this snapshot rather than some styles' lists cut short)
            hcount = [0; 2 * HAIR_SLOTS];
        } else {
            // (and in a style's list, as in the people's own groups, those seen soonest first)
            let mut hn = [[0usize; NC]; 2 * HAIR_SLOTS];
            for (s, of) in hairs.iter().enumerate() {
                let mut to = hstart[s] * 4;
                for (c, n) in of.iter().enumerate() {
                    hn[s][c] = to;
                    to += *n as usize;
                }
                if culled {
                    cull::counts(&mut self.out, w * 4 + C_HAIR + s * COUNTS, of);
                }
            }
            for &e in &self.hair {
                let to = &mut hn[(e & 31) as usize][(e >> 5 & 7) as usize];
                self.out[*to] = (e >> 8) as f32;
                *to += 1;
            }
        }
        // ---- the loads' lists: a level's people by what they carry, and all of them first (their head rings)
        let mut lcount = [0usize; LOAD_LISTS];
        let mut lstart = [0usize; LOAD_LISTS];
        let list_of = |e: u32| ((e >> 4 & 3) as usize * crate::hawk::LOAD_KINDS, (e & 15) as usize);
        for &e in &self.loads {
            let (l, k) = list_of(e);
            lcount[l] += 1;
            lcount[l + k] += 1;
        }
        for s in 0..LOAD_LISTS {
            lstart[s] = at;
            at += lcount[s].div_ceil(4);
        }
        if at * 4 > len {
            lcount = [0; LOAD_LISTS];
        } else {
            let mut ln = [0usize; LOAD_LISTS];
            for &e in &self.loads {
                let (l, k) = list_of(e);
                for s in [l, l + k] {
                    self.out[lstart[s] * 4 + ln[s]] = (e >> 8) as f32;
                    ln[s] += 1;
                }
            }
        }
        // ---- the drinkers' lists, four record starts to a texel
        let mut dcount = [0usize; HELD_LISTS];
        let mut dstart = [0usize; HELD_LISTS];
        for (l, (n, start)) in dcount.iter_mut().zip(&mut dstart).enumerate() {
            *start = at;
            for &e in self.held.iter().filter(|&&e| (e & 3) as usize == l) {
                if let Some(o) = self.out.get_mut(at * 4 + *n) {
                    *o = (e >> 2) as f32;
                    *n += 1;
                }
            }
            at += n.div_ceil(4);
        }
        // ---- the vehicles' shadows' lists, and the row that says how the vehicles are ordered (cull.rs)
        if culled {
            at = self.cull.write(&mut self.out, w, at, &cells, start[B_VEH_FAR], mid, (ox, oy));
        }
        let lamps = (at, if lit { self.lamps.write(&mut self.out, at).0 } else { 0 });
        // ---- header
        let bases = self.hawk_bases(ox, oy);
        let o = &mut self.out;
        for s in 0..LOAD_LISTS {
            o[H_LOAD + s * 2] = lstart[s] as f32;
            o[H_LOAD + s * 2 + 1] = lcount[s] as f32;
        }
        for l in 0..HELD_LISTS {
            o[H_HELD + l * 2] = dstart[l] as f32;
            o[H_HELD + l * 2 + 1] = dcount[l] as f32;
        }
        o[H_BASES] = bases.0 as f32;
        for (k, b) in bases.1.iter().enumerate() {
            o[H_BASE + k * 4..H_BASE + k * 4 + 4].copy_from_slice(b);
        }
        for (b, run) in rider_run.iter().enumerate() {
            o[H_RIDER + b * 2] = run.0 as f32;
            o[H_RIDER + b * 2 + 1] = run.1 as f32;
        }
        o[0] = 1.0;
        o[H_TIME] = self.t;
        o[H_OX] = ox;
        o[H_OY] = oy;
        o[H_EVENTS] = self.n_events as f32;
        o[H_VEH] = self.v.n as f32;
        o[H_PED] = self.p.n as f32;
        o[H_BIRD] = nb as f32;
        o[H_CULL] = if culled { (w * 4) as f32 } else { 0.0 };
        if lamps.1 > 0 {
            o[H_LAMPS] = lamps.0 as f32;
            o[H_LAMPS + 1] = lamps.1 as f32;
        }
        o[H_VEH_RUN] = veh_run.0 as f32;
        o[H_VEH_RUN + 1] = veh_run.1 as f32;
        o[H_PED_RUN] = ped_run.0 as f32;
        o[H_PED_RUN + 1] = ped_run.1 as f32;
        for b in 0..N_BATCH {
            o[H_BATCH + b * 2] = start[b] as f32;
            o[H_BATCH + b * 2 + 1] = count[b] as f32;
        }
        for s in 0..HAIR_SLOTS {
            o[H_HAIR + s * 2] = hstart[s] as f32;
            o[H_HAIR + s * 2 + 1] = hcount[s] as f32;
            o[H_HAIR_L + s * 2] = hstart[HAIR_SLOTS + s] as f32;
            o[H_HAIR_L + s * 2 + 1] = hcount[HAIR_SLOTS + s] as f32;
        }
        for e in 0..self.n_events {
            o[H_EVENT + e * 4..H_EVENT + e * 4 + 4].copy_from_slice(&self.events[e]);
        }
        for v in 0..crate::MAX_VARIANT {
            o[H_WEAR + v] = wear[v] as f32;
        }
        o[H_SLOT_VER] = self.slot_ver;
        self.n_events = 0;
    }
}

#[cfg(test)]
mod sips {
    use super::{sip, SIP_LOW, SIP_REST};

    /// A drinker's motion: never back, never faster than its clip, without a jump, and most of the time with the drink low
    #[test]
    fn drink_and_rest() {
        for (seed, len) in [(1u32, 172.0f32), (77, 136.0), (4_000_000_123, 172.0), (9, 136.0)] {
            let (mut last, mut low, mut n) = (sip(500.0, seed, len, 1.0), 0, 0);
            for s in 1..4000 {
                let f = sip(500.0 + s as f32 * 0.05, seed, len, 1.0);
                assert!(f >= last && f - last < 1.55, "{seed}: {last} to {f}");
                let q = f.rem_euclid(len as f64);
                low += (q <= SIP_LOW + 0.1 || q >= len as f64 - SIP_LOW - 0.1) as usize;
                n += 1;
                last = f;
            }
            let round = low as f64 / n as f64;
            assert!(round > SIP_REST.0 / (SIP_REST.0 + 7.5) && round < 0.85, "{seed}: low {round}");
        }
    }
}
