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
/// way it faces (unit east, north), half its length and width, its velocity (east, north, m/s), its kind, two unused,
/// then the room beyond its faces ahead, behind, left and right of the way it faces (m, measured by the physics
/// against the houses, walls, poles and trees round it: wasm/accra-phys traffic.rs room_round; -1 not yet)
pub const OB_CAP: usize = 48;
pub const OB_REC: usize = 16;
pub const OB_LEN: usize = 4 + OB_CAP * OB_REC;
/// a person (the player on foot, someone knocked down): room is kept round them as for someone in the road
pub const OK_PERSON: f32 = 2.0;
/// a thing knocked down or loose in the street (a pole, a street light, a signal, a sign, a palm, a kiosk): gone round by
/// vehicles, onto the verge if they must, and by walkers (Kobina, 7 Nov 2026: "a car passed over a fallen electric pole")
pub const OK_THING: f32 = 3.0;
/// going round something in the road: how far past the carriageway's edge a vehicle's side may go at most (m), how
/// near the roofs and walls beside the road (graph.rs room) and what stands round the obstacle it comes (m), and the
/// room it leaves the obstacle (m)
const VERGE_MAX: f32 = 3.6;
const WALL_ROOM: f32 = 0.35;
const PASS_ROOM: f32 = 0.5;
/// how far ahead of its front an obstacle is gone round (m)
const ROUND_AHEAD: f32 = 30.0;

/// What vehicle `i` can do about what of the game's stands in its way (game_round)
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Round {
    /// nothing of the game's in its way within ROUND_AHEAD
    Clear,
    /// going round it: the move across its lane it wants (m right; left below 0), and how far ahead the nearest is
    Pass(f32, f32),
    /// something in its way it cannot go round from where it is (across its lane and the verge, or round it only over
    /// the middle with someone coming): how far ahead
    Blocked(f32),
}

/// The room beyond obstacle `o`'s face that looks most along (dx, dy) (a unit vector, east and north), as the physics
/// measured it; None where it has not yet
#[inline]
pub(crate) fn ob_room(o: &[f32], dx: f32, dy: f32) -> Option<f32> {
    let (a, b) = (dx * o[3] + dy * o[4], -dx * o[4] + dy * o[3]);
    let k = if a.abs() >= b.abs() { if a > 0.0 { 12 } else { 13 } } else if b > 0.0 { 14 } else { 15 };
    (o[k] >= 0.0).then_some(o[k])
}
/// the near list: a header (vehicles, people, the simulation's time), then the vehicles' records, then the people's.
/// A vehicle: slot, key (its seed's low 24 bits), place now (east, north, height), yaw (three's, unwrapped from the
/// last), place and yaw at the last snapshot, speed, model, paint, flags (1 brake lights, 2 taxi), climb; a parked car's
/// slot is PARKED plus its spot (its key the spot's low 24 bits). A person:
/// slot, key, place now and yaw, place and yaw at the last snapshot, pace, variant, height, then their look as the
/// snapshot's record has it (look, cloth colours, skin, face, footwear, build), their kind (ped.rs K_*), and 1 where
/// they have just let their head load go (ped.rs drop_load: the game drops it from their head, wasm/accra-phys traffic.rs)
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
        if (crate::rides::RIDE..PARKED).contains(&slot) {
            return self.ride_take(slot);
        }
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
    /// shots at a city point, heard `far` off: for a while whoever walks within that runs away from them
    /// (`far` below nothing: no shot but the anti-theft alarm of the parked car there, for so many seconds: accra-phys health.rs)
    pub fn alarm(&mut self, x: f32, y: f32, far: f32) {
        if far < 0.0 {
            let k = self.k.rings.iter().position(|r| r[2] <= self.t).unwrap_or(0);
            self.k.rings[k] = [x, y, self.t - far];
            return;
        }
        self.alarm = [x, y, far, self.t + 9.0];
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
            if p.load[i] != 0 && p.kind[i] < crate::ped::K_HAWK {
                self.hk.walking -= 1;
            }
            p.load[i] = 0;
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
        let off = self.v.pull[i] + self.v.dodge[i];
        self.game_ahead_at(i, reach, off)
    }

    /// game_ahead along its path moved `off` m right of its lane (its pull and its move across included): the check
    /// that a way round found across the road (game_round) clears what it goes round along the path it will take, on a
    /// bend and through a junction as well as on the straight
    pub(crate) fn game_ahead_at(&mut self, i: usize, reach: f32, off: f32) -> Option<(f32, f32)> {
        let n = self.gm.n;
        let v = &self.v;
        let (x, y, z, fe, fnn, hl, hw) = (v.x[i], v.y[i], v.z[i], v.fe[i], v.fn_[i], v.len[i] * 0.5, v.wid[i] * 0.5);
        // (first which are near enough ahead at all: most of the time none. A bit each: OB_CAP is under 64)
        let mut near = 0u64;
        for k in 0..n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            if (o[2] - z).abs() > 2.5 {
                continue;
            }
            let (dx, dy) = (o[0] + o[7] * 0.5 - x, o[1] + o[8] * 0.5 - y);
            let size = hl + o[5] + o[6] + (o[7] * o[7] + o[8] * o[8]).sqrt() * 0.5;
            if dx * fe + dy * fnn > -size && dx * dx + dy * dy < (reach + size) * (reach + size) {
                near |= 1u64 << k;
            }
        }
        if near == 0 {
            return None;
        }
        // its way ahead, a place every few metres from where it is now (where it stands too: one grazing a pole's end on a
        // bend had it between two places ahead), along its lane or its turn into the next road
        // (its lane change carried on ahead: veh.rs shift_at)
        let (de, s, lane, side_off, nd, nl, fd, fl) = (v.de[i], v.s[i], v.lane[i], off, v.next_de[i], v.next_lane[i], v.from_de[i], v.from_lane[i]);
        let pull = v.pull[i];
        let len_e = self.g.elen[(de >> 1) as usize];
        let step = (reach / (GAME_STEPS - 1) as f32).max(1.0);
        let mut way = [[0.0f32; 5]; GAME_STEPS];
        let mut m = 0;
        while m < GAME_STEPS && step * m as f32 <= reach + 1e-3 {
            let d = step * m as f32;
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
            if near & (1u64 << k) == 0 {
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
            // (room round someone down; round a thing knocked down a little too, for the bend of a road its body turns
            // through that its path, a place every metre and a half, does not)
            let widen = if o[9] == OK_PERSON { 0.55 } else if o[9] == OK_THING { 0.35 } else { 0.1 };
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

    /// Going round what of the game's stands in its way (a car left in the road, someone down, a pole, a light or a palm
    /// knocked down), on any road. Over to its right where its lane is the kerb's: onto the shoulder and, once its mind
    /// has chosen to go round (`decided`: mind.rs think_held), past the carriageway's edge onto the verge, the dirt or
    /// the pavement, as far as the roofs and walls beside the road leave room (graph.rs room, walkroom.bin) and the
    /// room the physics measured round the obstacle allows (a pole, a tree, a wall beside it); then back into its lane
    /// (Kobina, 7 Nov 2026: "they should circumvent those, even if it mean driving on dirt or pavements to circumvent
    /// those and join the road back"). Over to its left within its lane, or from the lane next to the middle of a road
    /// with traffic the other way over the middle, `share` of a lane, when nobody comes within its reach (beside the
    /// obstacle it goes on past whatever comes). The least move that clears everything in its way with PASS_ROOM to
    /// spare is taken. Another lane its own way is a lane change's to take (veh.rs).
    /// `traffic`: whether anyone coming the other way counts (false: whether the way round is there at all, for the
    /// choice to turn round, which someone coming does not make)
    pub(crate) fn game_round(&self, i: usize, share: f32, decided: bool, traffic: bool) -> Round {
        let v = &self.v;
        let (de, s, lane, wid, hl, vel) = (v.de[i], v.s[i], v.lane[i], v.wid[i], v.len[i] * 0.5, v.v[i]);
        let e = (de >> 1) as usize;
        let (lf, lb) = (self.g.lanes(de), self.g.lanes(de ^ 1));
        if lf == 0 {
            return Round::Clear;
        }
        // (its place on the centre line by the way it goes: at(e, s) measured from the edge's start whichever way, and
        // one going the other way saw the obstacle where the mirrored place put it, metres off on a curve: 4 Nov 2026)
        let a = self.g.at_de(de, s);
        // (right of the way it goes, and its way)
        let (tx, ty) = (a.tx, a.ty);
        let half = wid * 0.5;
        let mid = self.g.lane_at(de, lane, s);
        let base = mid + v.shift[i] + v.pull[i];
        let lw = self.g.lane_gap(de, s);
        let hw = self.g.ehw[e];
        // how far right its right side may go: from the kerb's lane the carriageway's edge and, chosen, past it as far
        // as the roofs and walls beside the road leave room (none over an open drain or a ditch); else its lane's edge
        let kerb_lane = lane + 1 == lf;
        let kr = if de & 1 == 0 { 1 } else { 0 };
        let drain = self.g.enowalk[e] & (4 << kr) != 0;
        let verge = if drain || !decided { 0.0 } else { (self.g.room(e, kr) - WALL_ROOM).clamp(0.0, VERGE_MAX) };
        let right_edge = if kerb_lane { hw - 0.1 + verge } else { mid + lw * 0.5 - 0.05 };
        // how far left its left side may go: from the lane next to the middle of a road with traffic the other way, over
        // the middle by `share` of a lane (more lanes the other way: all but the far one's share); else its lane's edge
        // (with another lane its way, a lane change round it comes first: over the middle only once its mind has chosen)
        let over = lane == 0 && lb >= 1 && self.g.elb[e] > 0 && (lf == 1 || decided);
        let left_edge = if over { -(lw * (lb as f32 - 1.0) + lw * share) } else { mid - lw * 0.5 + 0.05 };
        // ---- what is in its way within ROUND_AHEAD: across the road from the centre line (to the right), its span, how
        // far ahead, and the room the physics measured beyond its faces to the right and the left of this road
        const MAX: usize = 12;
        let mut ob = [(0.0f32, 0.0f32, 0.0f32, -1.0f32, -1.0f32); MAX];
        let mut m = 0;
        let mut nearest = f32::MAX;
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            if o[7].abs() + o[8].abs() > 0.7 || (o[2] - v.z[i]).abs() > 2.5 {
                continue;
            }
            let (dx, dy) = (o[0] - v.x[i], o[1] - v.y[i]);
            let ahead = dx * tx + dy * ty;
            // (across the road as the road runs where it lies, not where the vehicle is: on a bend, measured square to
            // the vehicle's way, one lying along its lane 6 m on looked a lane over, and was driven into)
            let b = if ahead > 1.0 && s + ahead < self.g.elen[e] { self.g.at_de(de, s + ahead) } else { a };
            let (c, sn) = (o[3] * b.tx + o[4] * b.ty, o[3] * b.ty - o[4] * b.tx);
            let (along, across) = (c.abs() * o[5] + sn.abs() * o[6], sn.abs() * o[5] + c.abs() * o[6]);
            let gap = ahead - along - hl;
            if gap < -(along + hl) * 2.0 || gap > ROUND_AHEAD {
                continue;
            }
            let lat = (o[0] - b.x) * b.ty + (o[1] - b.y) * -b.tx;
            // (nowhere near the band it may use)
            if lat - across > right_edge + PASS_ROOM || lat + across < left_edge - PASS_ROOM {
                continue;
            }
            if m < MAX {
                ob[m] = (lat - across, lat + across, gap, ob_room(o, b.ty, -b.tx).unwrap_or(-1.0), ob_room(o, -b.ty, b.tx).unwrap_or(-1.0));
                m += 1;
            }
            nearest = nearest.min(gap);
        }
        if m == 0 {
            return Round::Clear;
        }
        // ---- the least move across that clears them all: none, or just past one of them on either side
        let fits = |d: f32| -> bool {
            let (lo, hi) = (base + d - half, base + d + half);
            if hi > right_edge + 1e-3 || lo < left_edge - 1e-3 {
                return false;
            }
            for &(olo, ohi, _, room_r, room_l) in ob.iter().take(m) {
                if hi > olo - PASS_ROOM && lo < ohi + PASS_ROOM {
                    return false;
                }
                // (right of it: no further out than what stands beyond it leaves room; left of it likewise. Unmeasured, it
                // keeps to the carriageway)
                if lo >= ohi && hi > hw - 0.1 && hi > ohi + if room_r < 0.0 { 0.0 } else { room_r - WALL_ROOM } {
                    return false;
                }
                if hi <= olo && room_l >= 0.0 && lo < olo - (room_l - WALL_ROOM) {
                    return false;
                }
            }
            true
        };
        if fits(0.0) {
            return Round::Clear;
        }
        let mut best: Option<f32> = None;
        for &(olo, ohi, ..) in ob.iter().take(m) {
            for d in [ohi + PASS_ROOM + half - base + 0.01, olo - PASS_ROOM - half - base - 0.01] {
                if best.is_some_and(|b| d.abs() >= b.abs()) || !fits(d) {
                    continue;
                }
                // (over the middle: before the obstacle, only with nobody coming; beside it, it goes on past)
                if traffic && base + d - half < 0.0 && self.g.elb[e] > 0 && nearest > 0.0 && !self.oncoming_clear(de, s, nearest + hl * 4.0 + 12.0, vel) {
                    continue;
                }
                best = Some(d);
            }
        }
        match best {
            Some(d) => Round::Pass(d, nearest),
            None => Round::Blocked(nearest),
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
        // (one whose alarm goes has its lamps flash: park.rs)
        self.k.flash(self.t);
        // (and the parked cars, after the moving ones in the candidates' slots: PARKED and on)
        let pk = &self.k;
        for q in 0..pk.n {
            let d2 = (pk.x[q] - px).powi(2) + (pk.y[q] - py).powi(2);
            if d2 < NEAR_V * NEAR_V && gm.cand.len() < gm.cand.capacity() {
                gm.cand.push((d2, PARKED + q as u32));
            }
        }
        // (and the beaches' quads: rides.rs)
        Sim::rides_near(&self.rd, px, py, NEAR_V * NEAR_V, &mut gm.cand);
        gm.cand.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        let nv = gm.cand.len().min(NV_CAP);
        for (k, &(_, i)) in gm.cand.iter().take(nv).enumerate() {
            let o = &mut gm.near[NV_OFF + k * NV_REC..NV_OFF + (k + 1) * NV_REC];
            if (crate::rides::RIDE..PARKED).contains(&i) {
                Sim::ride_near_rec(&self.rd, i, o);
                continue;
            }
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
            if !p.alive[i] || p.kind[i] == K_STRAY || p.flags[i] & PF_GAME != 0 || self.bd.moving(i) {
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
                p.kind[i] as f32, if self.t - p.drop_t[i] < 0.5 { 1.0 } else { 0.0 }]);
        }
        gm.near[0] = nv as f32;
        gm.near[1] = np as f32;
        gm.near[2] = self.t;
    }
}

/// for the native checks (examples/gamecheck.rs, streetcheck.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Sim {
    /// parts of the street's manners off, for an A/B on one build (Sim::street_off: 1 boxes, 2 room, 4 crossing)
    pub fn street_off(&mut self, bits: u32) {
        self.street_off = bits;
        if bits & 2 != 0 {
            self.g.eroom.clear();
        }
    }
    /// someone walking along a road (not crossing, not wandering): their road section, the side they are on (0 left of
    /// its first-to-last direction, 1 right), how far their middle is from its centre line where they actually are
    /// (m: the crowd's offset and any step aside included), and the carriageway's half width there
    pub fn ped_lateral(&self, i: usize) -> Option<(usize, usize, f32, f32)> {
        let p = &self.p;
        if i >= p.hi || !p.alive[i] || p.kind[i] != crate::ped::K_WALK || p.state[i] == crate::ped::S_CROSS || p.flags[i] & PF_GAME != 0 {
            return None;
        }
        let e = p.e[i] as usize;
        let a = self.g.at(e, p.s[i]);
        let lat = (p.x[i] - a.x) * -a.ty + (p.y[i] - a.y) * a.tx;
        Some((e, if lat > 0.0 { 0 } else { 1 }, lat.abs(), self.g.ehw[e]))
    }
    /// a person's manners now: state, crossing reaction (ped.rs R_*), bracing (s left), head yaw (rad), lean (steps),
    /// seconds since they let a load go
    pub fn ped_manners(&self, i: usize) -> Option<(u8, u8, f32, f32, u8, f32)> {
        let p = &self.p;
        if i >= p.hi || !p.alive[i] {
            return None;
        }
        Some((p.state[i], p.react[i], p.brace[i], p.hyaw[i], p.lean[i], self.t - p.drop_t[i]))
    }
    /// the room beside side `k` of edge `e` (graph.rs room)
    pub fn room_of(&self, e: usize, k: usize) -> f32 { self.g.room(e, k) }
    /// parked cars: how many, and one's middle, heading (three's yaw), length and width
    pub fn parked_n(&self) -> usize { self.k.n }
    pub fn parked_box(&self, q: usize) -> [f32; 5] {
        let m = self.k.model[q] as usize;
        [self.k.x[q], self.k.y[q], self.k.h[q], self.model_len[m], self.model_wid[m]]
    }
    /// the lanes of a vehicle's road its way and the other
    pub fn veh_lanes(&self, i: usize) -> (u8, u8) {
        (self.g.lanes(self.v.de[i]), self.g.lanes(self.v.de[i] ^ 1))
    }
}
