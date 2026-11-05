//! The game's player in the street (`?game=1`: src/workers/game.worker.ts, wasm/accra-phys traffic.rs). The game
//! worker says, before each step, where the player is and what else of the game's stands in the street (obstacles: a
//! box each, with its velocity: the player's vehicle or the player on foot, the cars it has taken, the people it has
//! knocked down), and the street's vehicles hold back for them as for a car in their way while its walkers on the
//! carriageway step out of their way. After each step this writes the vehicles and people near the player (the near
//! list), where the game stands colliders of its own so the player can hit them: its vehicles on the road and its
//! parked cars alike. What the game takes leaves the street: a car hit hard for good (the game keeps it, dented), a
//! person knocked down held here, neither moved nor drawn, until the game hands them back where they got up.
//! src/game/link.ts mirrors the layouts.
//!
//! Cost: nothing while the game is off (no obstacles). With it on, a step: per vehicle a distance test to each obstacle
//! (OB_CAP at most), and only for one with an obstacle ahead within its reach a test along its way (GAME_STEPS places);
//! per walker on a carriageway, every third step, the same for the obstacles as for the vehicles near them; the near
//! list one pass over the vehicles and people in use and a sort of those in reach. Nothing allocated.

use crate::ped::{K_STRAY, O_LOAD, PF_GAME, T_LOAD};
use crate::util::NONE;
use crate::veh::boxes_meet;
use crate::Sim;
use wasm_bindgen::prelude::*;

/// obstacles: a header (count, then the game's clock), then OB_REC floats each: east, north, height (its ground), the
/// way it faces (unit east, north), half its length and width, its velocity (east, north, m/s), its kind
pub const OB_CAP: usize = 16;
pub const OB_REC: usize = 12;
pub const OB_LEN: usize = 4 + OB_CAP * OB_REC;
/// a person (the player on foot, someone knocked down): room is kept round them as for someone in the road
pub const OK_PERSON: f32 = 2.0;
/// the near list: a header (vehicles, people, the simulation's time), then the vehicles' records, then the people's.
/// A vehicle: slot, key (its seed's low 24 bits), place now (east, north, height), yaw (three's, unwrapped from the
/// last), place and yaw at the last snapshot, speed, model, paint, flags (1 brake lights, 2 taxi), climb; a parked car's
/// slot is PARKED plus its spot (its key the spot's low 24 bits). A person:
/// slot, key, place now and yaw, place and yaw at the last snapshot, pace, variant, height, then their look as the
/// snapshot's record has it (look, cloth colours, skin, face, footwear, build), and their kind (ped.rs K_*)
pub const NV_CAP: usize = 32;
pub const NV_REC: usize = 16;
pub const NP_CAP: usize = 24;
pub const NP_REC: usize = 24;
pub const NV_OFF: usize = 4;
pub const NP_OFF: usize = NV_OFF + NV_CAP * NV_REC;
pub const NEAR_LEN: usize = NP_OFF + NP_CAP * NP_REC;
/// how far from the player the near list reaches: vehicles (the game's colliders stand within 60 m), people (m)
const NEAR_V: f32 = 60.0;
const NEAR_P: f32 = 40.0;
/// places tested along a vehicle's way for the obstacles
const GAME_STEPS: usize = 24;
/// a parked car's slot in the near list: this plus its spot
pub const PARKED: u32 = 1 << 23;

pub struct GameLink {
    pub obs: Vec<f32>,
    /// obstacles in `obs` this step (0: the game is off, or has nothing in the street)
    pub n: usize,
    pub near: Vec<f32>,
    /// the near list's candidates: squared distance, slot
    cand: Vec<(f32, u32)>,
}

impl GameLink {
    pub fn new() -> GameLink {
        GameLink { obs: vec![0.0; OB_LEN], n: 0, near: vec![0.0; NEAR_LEN], cand: Vec::with_capacity(256) }
    }
}

impl Default for GameLink {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl Sim {
    /// where the game worker writes its obstacles (OB_LEN floats), before each step
    pub fn game_obs_ptr(&mut self) -> *mut f32 {
        self.gm.obs.as_mut_ptr()
    }
    /// how many of them hold this step (0: none, the game is off)
    pub fn game_set(&mut self, n: u32) {
        self.gm.n = (n as usize).min(OB_CAP);
    }
    /// the near list (NEAR_LEN floats), written by each step while there are obstacles
    pub fn game_near_ptr(&self) -> *const f32 {
        self.gm.near.as_ptr()
    }
    pub fn game_near_len(&self) -> usize {
        self.gm.near.len()
    }
    /// a vehicle the game has taken (hit hard): it leaves the street for good. False if the slot holds another now
    pub fn game_take_vehicle(&mut self, slot: u32, key: u32) -> bool {
        if slot >= PARKED {
            // (a parked car: out of the list, its spot free again; filled once out of sight, as any spot is)
            let spot = slot - PARKED;
            let Some(k) = (0..self.k.n).find(|&k| self.k.spot[k] == spot) else { return false };
            let p = &mut self.k;
            p.live[spot as usize >> 5] &= !(1 << (spot & 31));
            let last = p.n - 1;
            p.x[k] = p.x[last];
            p.y[k] = p.y[last];
            p.z[k] = p.z[last];
            p.h[k] = p.h[last];
            p.kind[k] = p.kind[last];
            p.model[k] = p.model[last];
            p.flags[k] = p.flags[last];
            p.col[k] = p.col[last];
            p.spot[k] = p.spot[last];
            p.born[k] = p.born[last];
            p.n = last;
            return true;
        }
        let i = slot as usize;
        if i >= self.v.hi || !self.v.alive[i] || self.v.seed[i] & 0xFF_FFFF != key {
            return false;
        }
        self.remove_vehicle(i);
        true
    }
    /// a person the game has knocked down: held, neither moved nor drawn, until it hands them back
    pub fn game_take_person(&mut self, slot: u32, key: u32) -> bool {
        let i = slot as usize;
        if i >= self.p.hi || !self.p.alive[i] || self.p.seed[i] & 0xFF_FFFF != key || self.p.kind[i] == K_STRAY {
            return false;
        }
        self.p.flags[i] |= PF_GAME;
        true
    }
    /// a person back from the game, on their feet at a city point (east, north, height) facing `h` (three's yaw): from
    /// there they walk back to where they were going (or stand there). `flags` 1: the load they carried on their head
    /// fell off it in the game (wasm/accra-phys traffic.rs drop_loads): they go on without it. `flags` 2: killed in the
    /// game (wasm/accra-phys injury.rs): gone from the street for good.
    pub fn game_give_person(&mut self, slot: u32, key: u32, x: f32, y: f32, z: f32, h: f32, flags: u32) {
        let i = slot as usize;
        if i >= self.p.hi || !self.p.alive[i] || self.p.seed[i] & 0xFF_FFFF != key {
            return;
        }
        if flags & 2 != 0 {
            self.remove_ped(i);
            return;
        }
        let p = &mut self.p;
        p.flags[i] &= !PF_GAME;
        if flags & 1 != 0 {
            p.look[i] = (p.look[i] as u32 & !(O_LOAD << 9)) as f32;
            p.traits[i] &= !T_LOAD;
        }
        p.x[i] = x;
        p.y[i] = y;
        p.z[i] = z;
        p.h[i] = h;
        p.ox[i] = x;
        p.oy[i] = y;
        p.oz[i] = z;
        p.oh[i] = h;
    }
}

impl Sim {
    /// Vehicle `i`'s nearest obstacle in its way within `reach` metres along its path: how far it can go before it
    /// would touch it, and the obstacle's speed along its way. Each obstacle is swept a second along its velocity, so
    /// one coming across is seen where it will be.
    pub(crate) fn game_ahead(&mut self, i: usize, reach: f32) -> Option<(f32, f32)> {
        let n = self.gm.n;
        let v = &self.v;
        let (x, y, z, fe, fnn, hl, hw) = (v.x[i], v.y[i], v.z[i], v.fe[i], v.fn_[i], v.len[i] * 0.5, v.wid[i] * 0.5);
        // (first which are near enough ahead at all: most of the time none)
        let mut near = 0u32;
        for k in 0..n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            if (o[2] - z).abs() > 2.5 {
                continue;
            }
            let (dx, dy) = (o[0] + o[7] * 0.5 - x, o[1] + o[8] * 0.5 - y);
            let size = hl + o[5] + o[6] + (o[7] * o[7] + o[8] * o[8]).sqrt() * 0.5;
            if dx * fe + dy * fnn > -size && dx * dx + dy * dy < (reach + size) * (reach + size) {
                near |= 1 << k;
            }
        }
        if near == 0 {
            return None;
        }
        // its way ahead, a place every few metres, along its lane or its turn into the next road
        // (its lane change carried on ahead: veh.rs shift_at)
        let (de, s, lane, side_off, nd, nl, fd, fl) = (v.de[i], v.s[i], v.lane[i], v.pull[i] + v.dodge[i], v.next_de[i], v.next_lane[i], v.from_de[i], v.from_lane[i]);
        let pull = v.pull[i];
        let len_e = self.g.elen[(de >> 1) as usize];
        let step = (reach / GAME_STEPS as f32).max(1.5);
        let mut way = [[0.0f32; 5]; GAME_STEPS];
        let mut m = 0;
        while m < GAME_STEPS && step * (m + 1) as f32 <= reach + 1e-3 {
            let d = step * (m + 1) as f32;
            let a = if s + d <= len_e || nd == NONE {
                self.pose(de, (s + d).min(len_e), lane, self.shift_at(i, d) + side_off, nd, nl, fd, fl, true)
            } else {
                self.pose(nd, s + d - len_e, nl, pull, NONE, 0, de, lane, true)
            };
            way[m] = [a.x, a.y, a.tx, a.ty, d];
            m += 1;
        }
        let mut best: Option<(f32, f32)> = None;
        for k in 0..n {
            if near & (1 << k) == 0 {
                continue;
            }
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            let (of, og, ohl, ohw, ve, vn) = (o[3], o[4], o[5], o[6], o[7], o[8]);
            let sp = (ve * ve + vn * vn).sqrt();
            // the box it sweeps in the next second: along its velocity when it moves, else as it stands
            let (cx, cy, bf, bg, bl, bw) = if sp > 0.5 {
                let (ux, uy) = (ve / sp, vn / sp);
                let along = (of * ux + og * uy).abs() * ohl + (of * uy - og * ux).abs() * ohw;
                let across = (of * uy - og * ux).abs() * ohl + (of * ux + og * uy).abs() * ohw;
                (o[0] + ve * 0.5, o[1] + vn * 0.5, ux, uy, along + sp * 0.5, across)
            } else {
                (o[0], o[1], of, og, ohl, ohw)
            };
            let widen = if o[9] == OK_PERSON { 0.55 } else { 0.1 };
            let mut last = 0.0;
            for p in way.iter().take(m) {
                if boxes_meet(p[0], p[1], p[2], p[3], hl, hw + widen, cx, cy, bf, bg, bl, bw) {
                    if best.is_none_or(|b| last < b.0) {
                        best = Some((last, ve * fe + vn * fnn));
                    }
                    break;
                }
                last = p[4];
            }
        }
        best
    }

    /// Going round something of the game's standing in its lane, on a road of one lane each way, as vehicle `i` goes
    /// round someone walking in the road: over the middle when nobody comes the other way within its reach, and once
    /// beside it, on past it whatever comes. The move across its lane it wants (m right of where its lane puts it; left
    /// below 0) and how far ahead the obstacle is; None where it cannot (or need not) go round.
    /// `share`: how much of the lane over the middle it will take (0.75 as the rules had it; its mind can choose more)
    pub(crate) fn game_round(&self, i: usize, share: f32) -> Option<(f32, f32)> {
        let v = &self.v;
        let (de, s, lane, wid, hl, vel) = (v.de[i], v.s[i], v.lane[i], v.wid[i], v.len[i] * 0.5, v.v[i]);
        let e = (de >> 1) as usize;
        if self.g.lanes(de) != 1 || self.g.lanes(de ^ 1) < 1 || lane != 0 {
            return None;
        }
        // (its place on the centre line by the way it goes: at(e, s) measured from the edge's start whichever way, and
        // one going the other way saw the obstacle where the mirrored place put it, metres off on a curve: 4 Nov 2026)
        let a = self.g.at_de(de, s);
        // (right of the way it goes, and its way)
        let (tx, ty) = (a.tx, a.ty);
        let (rx, ry) = (ty, -tx);
        let base = self.g.lane_at(de, lane, s) + v.shift[i] + v.pull[i];
        let lw = self.g.lane_w(e);
        let left_room = (lw * 0.5 - wid * 0.5 - 0.1).max(0.0) + lw * share;
        let mut best: Option<(f32, f32)> = None;
        // (and past on the kerb side, onto the verge a little as on a narrow road: veh.rs oncoming_near)
        let right_room = (self.g.ehw[e] - (base + wid * 0.5) - 0.15).max(0.0) + 0.6;
        let mut best_r: Option<(f32, f32)> = None;
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            if o[7].abs() + o[8].abs() > 0.7 || (o[2] - v.z[i]).abs() > 2.5 {
                continue;
            }
            let (dx, dy) = (o[0] - v.x[i], o[1] - v.y[i]);
            let ahead = dx * tx + dy * ty;
            let (c, sn) = (o[3] * tx + o[4] * ty, o[3] * ty - o[4] * tx);
            let (along, across) = (c.abs() * o[5] + sn.abs() * o[6], sn.abs() * o[5] + c.abs() * o[6]);
            let gap = ahead - along - hl;
            if gap < -(along + hl) * 2.0 || gap > 30.0 {
                continue;
            }
            // across the road from the centre line, to the right; in its lane's way at all
            let lat = (o[0] - a.x) * rx + (o[1] - a.y) * ry;
            if (lat - base).abs() > across + wid * 0.5 + 0.5 {
                continue;
            }
            // (one standing mostly over the middle and into its lane: past it on the kerb side where there is the room,
            // with nobody coming to wait for. 4 Nov 2026: one a few centimetres into the lane held a queue for good,
            // all waiting to go round it over the middle, where it stood)
            if lat < base {
                let need_r = lat + across + wid * 0.5 + 0.5 - base;
                if need_r <= right_room {
                    if best_r.is_none_or(|b| need_r > b.0) {
                        best_r = Some((need_r, gap));
                    }
                    continue;
                }
            }
            // past it on its left with half a metre to spare, if the lane and the middle of the road give room for it
            let need = lat - across - wid * 0.5 - 0.5 - base;
            if need < -left_room {
                return None;
            }
            // (beside it, it goes on past; before it, only with nobody coming)
            if gap > 0.0 && !self.oncoming_clear(de, s, gap + hl * 4.0 + 12.0, vel) {
                return None;
            }
            if best.is_none_or(|b| need < b.0) {
                best = Some((need, gap));
            }
        }
        // (one to go left of and another right of: no way through)
        match (best, best_r) {
            (Some(_), Some(_)) => None,
            (Some(b), None) => Some(b),
            (None, r) => r,
        }
    }

    /// For someone walking on the carriageway at `s` along road section `e`, `q` right of its centre line (people's
    /// sense), as vehicle_reach for the street's vehicles: how far from the middle they must stand to be clear of the
    /// game's obstacles within `r` metres along the road, and of those not wholly behind them going in direction `dir`
    pub(crate) fn game_reach(&self, e: usize, s: f32, q: f32, r: f32, dir: i8, need: &mut f32, need_ahead: &mut f32) {
        let a = self.g.at(e, s);
        let sg = if q < 0.0 { -1.0 } else { 1.0 };
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            let (dx, dy) = (o[0] - a.x, o[1] - a.y);
            // along the road from them, and left of its centre line (as q is)
            let u = dx * a.tx + dy * a.ty;
            let qv = -dx * a.ty + dy * a.tx;
            let (c, sn) = (o[3] * a.tx + o[4] * a.ty, o[3] * a.ty - o[4] * a.tx);
            let along = c.abs() * o[5] + sn.abs() * o[6];
            let across = sn.abs() * o[5] + c.abs() * o[6];
            let vu = o[7] * a.tx + o[8] * a.ty;
            // (one coming towards them is seen a second and a half of its speed further off)
            if u.abs() < along + r + if u * vu < 0.0 { vu.abs() * 1.5 } else { 0.0 } && (qv - q).abs() < across + 0.7 {
                let clear = sg * qv + across + 0.4;
                *need = need.max(clear);
                if dir as f32 * u > -along {
                    *need_ahead = need_ahead.max(clear);
                }
            }
        }
    }

    /// The near list for the game: the vehicles within NEAR_V of the player (the first obstacle) and the people within
    /// NEAR_P, nearest first, at most NV_CAP and NP_CAP. Before the snapshot is written (it moves the last places on).
    pub(crate) fn game_near(&mut self) {
        let (px, py) = (self.gm.obs[4], self.gm.obs[5]);
        let gm = &mut self.gm;
        // ---- vehicles
        gm.cand.clear();
        let v = &self.v;
        for i in 0..v.hi {
            if !v.alive[i] {
                continue;
            }
            let d2 = (v.x[i] - px).powi(2) + (v.y[i] - py).powi(2);
            if d2 < NEAR_V * NEAR_V && gm.cand.len() < gm.cand.capacity() {
                gm.cand.push((d2, i as u32));
            }
        }
        // (and the parked cars, after the moving ones in the candidates' slots: PARKED and on)
        let pk = &self.k;
        for q in 0..pk.n {
            let d2 = (pk.x[q] - px).powi(2) + (pk.y[q] - py).powi(2);
            if d2 < NEAR_V * NEAR_V && gm.cand.len() < gm.cand.capacity() {
                gm.cand.push((d2, PARKED + q as u32));
            }
        }
        gm.cand.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        let nv = gm.cand.len().min(NV_CAP);
        for (k, &(_, i)) in gm.cand.iter().take(nv).enumerate() {
            let o = &mut gm.near[NV_OFF + k * NV_REC..NV_OFF + (k + 1) * NV_REC];
            if i >= PARKED {
                let q = (i - PARKED) as usize;
                let spot = pk.spot[q];
                o.copy_from_slice(&[(PARKED + spot) as f32, (spot & 0xFF_FFFF) as f32, pk.x[q], pk.y[q], pk.z[q], pk.h[q], pk.x[q], pk.y[q], pk.z[q], pk.h[q], 0.0,
                    pk.model[q] as f32, pk.col[q], (pk.flags[q] & 2) as f32, 0.0, 0.0]);
                continue;
            }
            let i = i as usize;
            let h = v.oh[i] + crate::util::turn(v.oh[i], v.h[i]);
            o.copy_from_slice(&[i as f32, (v.seed[i] & 0xFF_FFFF) as f32, v.x[i], v.y[i], v.z[i], h, v.ox[i], v.oy[i], v.oz[i], v.oh[i], v.v[i],
                v.model[i] as f32, v.col[i], (v.flags[i] & 3) as f32, v.slope[i], 0.0]);
        }
        // ---- people (not the dogs, nor those the game holds)
        gm.cand.clear();
        let p = &self.p;
        for i in 0..p.hi {
            if !p.alive[i] || p.kind[i] == K_STRAY || p.flags[i] & PF_GAME != 0 {
                continue;
            }
            let d2 = (p.x[i] - px).powi(2) + (p.y[i] - py).powi(2);
            if d2 < NEAR_P * NEAR_P && gm.cand.len() < gm.cand.capacity() {
                gm.cand.push((d2, i as u32));
            }
        }
        gm.cand.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        let np = gm.cand.len().min(NP_CAP);
        for (k, &(_, i)) in gm.cand.iter().take(np).enumerate() {
            let i = i as usize;
            let h = p.oh[i] + crate::util::turn(p.oh[i], p.h[i]);
            let o = &mut gm.near[NP_OFF + k * NP_REC..NP_OFF + (k + 1) * NP_REC];
            o.copy_from_slice(&[i as f32, (p.seed[i] & 0xFF_FFFF) as f32, p.x[i], p.y[i], p.z[i], h, p.ox[i], p.oy[i], p.oz[i], p.oh[i], p.speed[i],
                p.variant[i] as f32, p.scale[i], p.look[i], p.c_top[i], p.c_bot[i], p.c_out[i], p.c_acc[i], p.skin[i], p.look2[i], p.shoe[i], p.build[i],
                p.kind[i] as f32, 0.0]);
        }
        gm.near[0] = nv as f32;
        gm.near[1] = np as f32;
        gm.near[2] = self.t;
    }
}

/// for the native checks (examples/gamecheck.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Sim {
    /// the lanes of a vehicle's road its way and the other
    pub fn veh_lanes(&self, i: usize) -> (u8, u8) {
        (self.g.lanes(self.v.de[i]), self.g.lanes(self.v.de[i] ^ 1))
    }
}
