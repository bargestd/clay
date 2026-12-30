//! Accra's traders on foot (Kobina, 19 Dec 2026: hawkers selling bofrot, nkate cake, water and drinks; docs/worklog/
//! markets-hawkers.md): the groups who sell along the queue at a red light, who carries what on their head, and the
//! sellers and customers of the stands the page places (set_stands).
//!
//! Everything has a cap and a fixed place: the groups' slots are MAX_GROUP, the hawkers' Cfg::hawkers (the preset's),
//! the stands' MAX_STAND. Groups are looked for every two seconds on the edges round the camera; between, a hawker at
//! their base looks at their light four times a second, and one on the road walks the list of vehicles on that one road.
//! Nothing is allocated in a step.
use wasm_bindgen::prelude::*;

use crate::graph::{F_KERB_L, F_KERB_R, F_ROUNDABOUT, NO_SIG, SIDEWALK_UP};
use crate::ped::*;
use crate::sit::Seat;
use crate::util::{hash32, turn, unit};
use crate::{Sim, M_MOTO, NONE, STEP};

/// two clothes' colours (packed: util.rs pack_rgb, a root a channel) of the same strong hue; whites, greys and darks never
fn alike(a: f32, b: f32) -> bool {
    let of = |c: f32| {
        let c = c.max(0.0) as u32;
        let v = [c >> 16 & 255, c >> 8 & 255, c & 255].map(|q| (q * q) as f32);
        let (hi, lo) = (v[0].max(v[1]).max(v[2]), v[0].min(v[1]).min(v[2]));
        (hi > 1600.0 && lo < 0.62 * hi).then(|| v.map(|q| q / hi))
    };
    match (of(a), of(b)) {
        (Some(p), Some(q)) => (0..3).map(|k| (p[k] - q[k]).powi(2)).sum::<f32>() < 0.09,
        _ => false,
    }
}

/// what is carried (the pieces `load-*` of the family `hawkers`, in this order; 0 nothing)
pub const L_WATER: u8 = 1;
pub const L_SACHETS: u8 = 2;
pub const L_DRINKS: u8 = 3;
pub const L_CHIPS: u8 = 4;
pub const L_BREAD: u8 = 5;
pub const L_BOFROT: u8 = 6;
pub const L_NKATE: u8 = 7;
pub const L_YAMS: u8 = 8;
pub const L_SACK: u8 = 9;
/// the kinds and, at 0, everyone with a load on the head (their head ring)
pub const LOAD_KINDS: usize = 10;

pub const MAX_GROUP: usize = 8;
const GROUP_MOST: usize = 4;
pub const MAX_STAND: usize = 1024;
/// a stand's people come while it is in view only from this far off (m)
const SEEN: f32 = 70.0;
/// Tables and benches have people within this of the player (m), with 260 people for the stands (fewer: nearer by, share_out);
/// they come into view only past SEATS_SEEN of it (they sit, in the shade), and stay as far as SEATS_KEEP of it. Where there
/// are such places the stands with a seller past SELLERS go short first
const SEATS: f32 = 64.0;
const SEATS_SEEN: f32 = 0.75;
const SEATS_KEEP: f32 = 1.19;
const SELLERS: f32 = 100.0;
/// how likely a place to sit is taken at the busiest hour; at a table somebody has come to, each of its places; somebody
/// who stands by it
const SEATED: f32 = 0.7;
const TAKEN: f32 = 0.75;
/// how far apart (m) two in the very same clothes stand or sit (twin)
const APART: f32 = 9.0;
/// how far apart (m) two at one table sit at most
const TABLE: f32 = 2.4;
const LOOKING: f32 = 0.3;
/// numbers a stand in set_stands: its key, east, north, height, yaw (three's: 0 its front to the north), how busy (0 to
/// 1), the seller's place (right of it, behind it: the recipe's x and z) and pose (below 0 no seller; 0 standing, 1
/// seated), how many customers' places, then four of them; and how far over the stand's height the seller's feet are (m: a
/// kiosk's floor, the slope) and each customer's; then what each customer does there: 0 stands and looks at it, else a
/// thousand times A_SIT and on, and the way they face (degrees, as the stand's yaw goes, from its front); then what the seller
/// and each customer sits on, four numbers each (sit.rs Seat)
pub const STAND_F: usize = 47;
const A_SIT: u32 = 1;
const A_LOUNGE: u32 = 2;
const A_DRINK: u32 = 3;
pub(crate) const A_DANCE: u32 = 4;
/// within this (m) nobody sits as another does
pub(crate) const K_NEAR: f32 = 3.2;
/// circles where porters go (stations, lorry parks, wholesale streets)
const MAX_PORT: usize = 64;

/// a person's half width with a load, beside a car (m)
const BODY: f32 = 0.27;
/// seconds of red that must be left to go out at all, to go to the line between two lanes, and to stay on it; and at
/// the road's own edge, one step from the verge
const RED_OUT: f32 = 11.0;
const RED_INNER: f32 = 24.0;
const RED_LEAVE_INNER: f32 = 11.0;
const RED_LEAVE: f32 = 3.0;
/// walking between the cars under a load, and off the road when the light turns (m/s)
const PACE: f32 = 0.95;
const PACE_OFF: f32 = 1.7;

const P_BASE: u8 = 0;
const P_OUT: u8 = 1;
const P_ALONG: u8 = 2;
const P_SELL: u8 = 3;
const P_ACROSS: u8 = 4;
const P_OFF: u8 = 5;
const P_HOME: u8 = 6;

// what one walking along a line is on their way to
const I_WINDOW: u8 = 0;
const I_GAP: u8 = 1;

#[derive(Clone, Copy)]
pub struct Group {
    /// the approach's directed edge (NONE: the slot is free)
    pub de: u32,
    pub n: u8,
    /// 1 waiting right of the way of travel, -1 left of it (the median of a one-way carriageway)
    pub side: f32,
    /// where they wait: metres along the approach, right of its centre line, over the road
    pub s: f32,
    pub r: f32,
    pub raise: f32,
    /// the stretch of the approach they work along (m): where no other road's carriageway comes over their two lines
    pub lo: f32,
    pub hi: f32,
}

#[derive(Clone, Copy)]
pub struct Man {
    /// their slot among the people (NONE: free)
    pub ped: u32,
    pub grp: u8,
    pub j: u8,
    pub phase: u8,
    /// which line they are on: 0 the road's edge beside the nearest lane, 1 between that lane and the next
    pub line: u8,
    pub intent: u8,
    pub s: f32,
    pub r: f32,
    pub to_s: f32,
    pub timer: f32,
}

#[derive(Clone, Copy, Default)]
pub struct Stand {
    pub key: u32,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub yaw: f32,
    pub busy: f32,
    pub seller: [f32; 2],
    pub pose: i8,
    pub nc: u8,
    pub cust: [[f32; 2]; 4],
    /// the seller's feet over the stand's height (m), and each customer's
    pub floor: f32,
    pub feet: [f32; 4],
    pub act: [f32; 4],
    /// what each sits on: the seller, then the customers
    pub sits: [Seat; 5],
    /// who is at each place, the seller first (NONE: nobody): those who share a table look at one another (gaze.rs)
    pub who: [u32; 5],
    /// people there now; `done`: looked at since it came into range (with or without anyone)
    pub n: u8,
    pub done: bool,
    /// it was not in the list before this one: its goods have only just come (the ground under it, a jump, the editor),
    /// so its people come with it, seen or not
    pub fresh: bool,
    /// its place in the page's list: 0 the nearest to the player
    pub rank: u16,
}

/// places held for the sellers of the stands the player walks up to
fn spare_of(most: usize) -> usize {
    most / 10 + 2
}

impl Stand {
    /// a table, benches: places to sit and nobody who sells there (a dance floor is not one: it fills while there is music)
    fn seats(&self) -> bool {
        self.pose < 0 && (self.act[..self.nc as usize].iter().all(|a| (*a / 1000.0) as u32 != A_DANCE))
    }
}

pub struct Hawk {
    pub grp: [Group; MAX_GROUP],
    pub man: Vec<Man>,
    pub n: usize,
    pub stands: Vec<Stand>,
    /// the stands are the page's (set_stands was called): traffic.bin's stall and kiosk spots give way to them
    pub on: bool,
    /// the stands by rank (`stands` is by key)
    order: Vec<u16>,
    /// how many of the nearest stands have their people, how full the tables and benches near are, how near that is, and
    /// how far off a seller may come in view (share_out)
    keep: usize,
    seats: f32,
    seats_r: f32,
    seen: f32,
    /// until when the stands new in the list may get their people in view (Stand::fresh)
    fresh_to: f64,
    cursor: usize,
    /// people standing at the page's stands, and people on foot with a load (hawkers at lights left out)
    pub at_stands: usize,
    pub walking: usize,
    ports: Vec<[f32; 3]>,
    /// approaches found to have no place to wait, the last of them (not asked again while the roads stay as they are)
    refused: [u32; 64],
    refused_n: usize,
}

impl Hawk {
    pub fn new(cap: usize) -> Hawk {
        let g = Group { de: NONE, n: 0, side: 1.0, s: 0.0, r: 0.0, raise: 0.0, lo: 0.0, hi: 0.0 };
        let m = Man { ped: NONE, grp: 0, j: 0, phase: P_BASE, line: 0, intent: 0, s: 0.0, r: 0.0, to_s: 0.0, timer: 0.0 };
        Hawk { grp: [g; MAX_GROUP], man: vec![m; cap], n: 0, stands: Vec::with_capacity(if cap > 0 { MAX_STAND } else { 0 }), on: false, order: Vec::with_capacity(if cap > 0 { MAX_STAND } else { 0 }), keep: 0, seats: 1.0, seats_r: SEATS, seen: SEEN, fresh_to: 0.0, cursor: 0, at_stands: 0, walking: 0,
            ports: Vec::new(), refused: [NONE; 64], refused_n: 0 }
    }
}

/// what the seller at a light, the one walking the pavements, and a porter carry, by how common
fn at_lights(h: u32) -> u8 {
    match h % 100 { 0..=27 => L_WATER, 28..=44 => L_SACHETS, 45..=59 => L_DRINKS, 60..=83 => L_CHIPS, 84..=89 => L_BREAD, 90..=94 => L_NKATE, _ => L_BOFROT }
}
fn on_foot(h: u32) -> u8 {
    match h % 100 { 0..=19 => L_BOFROT, 20..=37 => L_NKATE, 38..=57 => L_SACHETS, 58..=69 => L_WATER, 70..=81 => L_BREAD, 82..=91 => L_CHIPS, _ => L_DRINKS }
}
fn porter(h: u32) -> u8 {
    if h % 100 < 55 { L_SACK } else { L_YAMS }
}

#[wasm_bindgen]
impl Sim {
    /// How many people have the full model, the near one and the full hair from now on (Cfg::full_n, near_n, hair_full),
    /// for a comparison in one page (tools/trade/stands/busytest.mjs) and for a preset turned while playing.
    pub fn set_near_limits(&mut self, full: usize, near: usize, hair: usize) {
        (self.cfg.full_n, self.cfg.near_n, self.cfg.hair_full) = (full, near, hair);
    }

    /// The stands near the player, the nearest first, STAND_F numbers each (at most MAX_STAND, the rest left out): their sellers and
    /// customers stand where each says from now on, and traffic.bin's stall and kiosk spots are left empty. Call it
    /// when the set round the player changes and when the editor moves or deletes one: the people of a stand that is
    /// still where it was stay as they are, those of one moved or gone go with it. Returns how many stands it keeps.
    pub fn set_stands(&mut self, d: &[f32]) -> usize {
        let mut next: Vec<Stand> = Vec::with_capacity(MAX_STAND);
        for q in d.chunks_exact(STAND_F).take(MAX_STAND) {
            if !(q[1].is_finite() && q[2].is_finite() && q[3].is_finite() && q[4].is_finite()) {
                continue;
            }
            next.push(Stand { key: q[0] as u32, x: q[1], y: q[2], z: q[3], yaw: q[4], busy: q[5].clamp(0.0, 1.0), seller: [q[6], q[7]], pose: q[8] as i8, nc: (q[9].max(0.0) as u8).min(4),
                cust: core::array::from_fn(|k| [q[10 + k * 2], q[11 + k * 2]]), floor: if q[18].is_finite() { q[18] } else { 0.0 }, feet: core::array::from_fn(|k| if q[19 + k].is_finite() { q[19 + k] } else { 0.0 }), act: core::array::from_fn(|k| q[23 + k].max(0.0)),
                sits: core::array::from_fn(|k| core::array::from_fn(|j| { let v = q[27 + k * 4 + j]; if v.is_finite() { v } else { 0.0 } })), who: [NONE; 5], n: 0, done: false, fresh: true, rank: next.len() as u16 });
        }
        // (by key, to find each person's stand again)
        next.sort_unstable_by_key(|s| s.key);
        self.hk.order.clear();
        self.hk.order.resize(next.len(), 0);
        for (k, s) in next.iter().enumerate() {
            self.hk.order[s.rank as usize] = k as u16;
        }
        let first = !self.hk.on;
        if first {
            // (they are told once the stands' file is in, after the place was filled: these are filled at once too)
            self.warm = self.warm.max(1.0);
        }
        self.hk.on = true;
        let old = std::mem::replace(&mut self.hk.stands, next);
        for o in &old {
            if let Ok(k) = self.hk.stands.binary_search_by_key(&o.key, |s| s.key) {
                self.hk.stands[k].fresh = false;
            }
        }
        for i in 0..self.p.hi {
            if !self.p.alive[i] {
                continue;
            }
            if first && self.p.kind[i] == K_STAND && self.p.spot[i] != NONE && self.g.skind[self.p.spot[i] as usize] < 2 {
                self.remove_ped(i);
            } else if self.p.kind[i] == K_STALL {
                let o = old[self.p.spot[i] as usize];
                let at = self.hk.stands.binary_search_by_key(&o.key, |s| s.key).ok().filter(|&k| {
                    let s = &self.hk.stands[k];
                    (s.x - o.x).abs() + (s.y - o.y).abs() + (s.z - o.z).abs() < 0.05 && (s.yaw - o.yaw).abs() < 0.01 && s.seller == o.seller && s.cust == o.cust && s.act == o.act && s.sits == o.sits && (s.floor - o.floor).abs() < 0.01 && (0..4).all(|k| (s.feet[k] - o.feet[k]).abs() < 0.01)
                });
                match at {
                    Some(k) => {
                        self.p.spot[i] = k as u32;
                        self.hk.stands[k].n += 1;
                        self.hk.stands[k].who = o.who;
                        self.hk.stands[k].done = true;
                    }
                    None => {
                        self.p.spot[i] = NONE;
                        self.remove_ped(i);
                    }
                }
            }
        }
        self.hk.cursor = 0;
        self.hk.fresh_to = self.t as f64 + 2.0;
        self.share_out();
        self.hk.stands.len()
    }

    /// Where porters with sacks and yams go besides the markets: circles of east, north, radius (the stations and lorry
    /// parks; at most 64)
    pub fn set_porters(&mut self, d: &[f32]) {
        self.hk.ports.clear();
        self.hk.ports.extend(d.chunks_exact(3).take(MAX_PORT).map(|q| [q[0], q[1], q[2]]));
    }
}

impl Sim {
    /// A seed near `seed` whose person is a woman (or a man), as dress_human draws them
    fn seed_of(&self, seed: u32, woman: bool) -> u32 {
        let mut s = seed;
        for k in 0..8 {
            if ((hash32(s ^ 60u32.wrapping_mul(0x9E37_79B9)) % 1000) as f32 >= self.men_share * 1000.0) == woman {
                break;
            }
            s = hash32(seed ^ (k + 1) * 0x3D4D_51CB);
        }
        s
    }

    /// Someone dressed for trade with `load` on their head: most are women
    pub(crate) fn dress_trader(&mut self, i: usize, seed: u32, load: u8) {
        let woman = hash32(seed ^ 0x7AD3) % 100 < if load >= L_YAMS { 70 } else { 82 };
        let s = self.seed_of(seed, woman);
        self.dress(i, s, false, D_TRADE);
        let p = &mut self.p;
        p.load[i] = load;
        if load != 0 {
            p.traits[i] = p.traits[i] & !T_OLD | T_LOAD;
        }
    }

    /// What someone on foot at (x, y) carries (0 for nearly everyone): a hawker on a busy pavement or in a market, a
    /// porter only in a market or a station. `market`: they are in one, off the roads
    pub(crate) fn load_for(&self, x: f32, y: f32, seed: u32, busy_road: bool, market: bool) -> u8 {
        if self.hk.walking >= self.cfg.hawkers * 2 || self.cfg.hawkers == 0 {
            return 0;
        }
        let h = hash32(seed ^ 0x10AD);
        let roll = (h % 1000) as f32;
        let dark = if self.cam.night > 0.5 { 0.25 } else { 1.0 };
        let port = market || self.hk.ports.iter().any(|c| (x - c[0]).powi(2) + (y - c[1]).powi(2) < c[2] * c[2]);
        let (porters, sellers) = (if port { 70.0 * dark } else { 0.0 }, if market { 70.0 * dark } else if busy_road {
            let a = self.g.activity(x, y).0;
            if a >= 0.6 { 45.0 * a.min(1.6) * dark } else { 0.0 }
        } else { 0.0 });
        if roll < porters { porter(h >> 10) } else if roll < porters + sellers { on_foot(h >> 10) } else { 0 }
    }

    // ---------------------------------------------------------------- the stands' people
    /// Once a list of stands: how many of the nearest have their people, and how full the tables and benches round the
    /// player are. Three quarters of the people may be sellers, the nearest first, each with the customers of their stand.
    /// The places at tables and benches, where nobody sells, share evenly what the stands round them leave: a beach has a
    /// thousand such places round the player, and filled from the nearest on they were full as far as 25 m and empty past
    /// it. What they do not take goes to the sellers further off.
    fn share_out(&mut self) {
        let most = self.cfg.stand_people;
        let (cx, cy) = (self.cam.x, self.cam.y);
        // (the same crowd to look at with fewer people: a smaller circle of them)
        let k = (most as f32 / 260.0).sqrt().clamp(0.55, 1.1);
        let (seats_r, sell_r) = (SEATS * k, SELLERS * k);
        let keep_r = seats_r * SEATS_KEEP;
        let (mut all, mut near, mut sellers, mut sure, mut want) = (0, 0, 0, 0.0f32, 0.0f32);
        for &k in &self.hk.order {
            if sellers * 4 >= most * 3 {
                break;
            }
            all += 1;
            let s = &self.hk.stands[k as usize];
            let d2 = (s.x - cx).powi(2) + (s.y - cy).powi(2);
            let places = if d2 < keep_r * keep_r { (0..s.nc as usize).map(|c| if s.act[c] >= 1000.0 { 1.0 } else { LOOKING / TAKEN }).sum() } else { 0.0f32 };
            if s.seats() {
                want += places * SEATED * s.busy;
            } else {
                sellers += (s.pose >= 0) as usize;
                if d2 < sell_r * sell_r {
                    sure += (s.pose >= 0) as u32 as f32 + places * if s.pose >= 0 { SEATED * s.busy } else { 1.0 };
                }
            }
            if d2 < sell_r * sell_r {
                near = all;
            }
        }
        (self.hk.keep, self.hk.seats, self.hk.seats_r, self.hk.seen) = (all, 1.0, seats_r, SEEN);
        if want > 0.0 {
            let left = ((most - spare_of(most)) as f32 - sure).max(most as f32 * 0.25);
            self.hk.seats = (left / want).min(1.0);
            // (the list is 20 m old at most: one who is to be there at SELLERS has to come before he is this near)
            self.hk.seen = SEEN.min(sell_r - 24.0);
            let mut far = left - want * self.hk.seats;
            self.hk.keep = near;
            for &k in &self.hk.order[near..all] {
                if far < 1.0 {
                    break;
                }
                far -= (self.hk.stands[k as usize].pose >= 0) as u32 as f32;
                self.hk.keep += 1;
            }
        }
    }

    /// The stands' sellers and customers, a few stands a call (all of them after a jump of the camera), out of sight
    /// or too far to be seen arriving, or with a stand that has only just come itself
    pub(crate) fn spawn_stands(&mut self, cx: f32, cy: f32, r: f32, warm: bool, night: bool) {
        let n = self.hk.stands.len();
        let (most, cap) = (self.cfg.stand_people, self.cfg.ped_cap);
        let keep = self.hk.keep.min(n);
        if keep == 0 {
            return;
        }
        let (seats_r, seen) = (self.hk.seats_r, self.hk.seen);
        let seats_keep = (seats_r * SEATS_KEEP).powi(2);
        // Somebody at a stand further than those kept, or at a table the player has left behind, goes when nobody sees it,
        // so the near ones are never short of them.
        if warm || self.step_no % 40 < 8 {
            // (the people of a quarter more stay while there is room for everybody)
            let last = if self.hk.at_stands * 10 > most * 9 || self.p.n >= cap { keep } else { keep + keep / 4 };
            for i in 0..self.p.hi {
                if self.p.alive[i] && self.p.kind[i] == K_STALL && self.p.spot[i] != NONE {
                    let k = self.p.spot[i] as usize;
                    let s = self.hk.stands[k];
                    let d2 = (s.x - cx).powi(2) + (s.y - cy).powi(2);
                    if (s.rank as usize >= last || s.seats() && d2 > seats_keep) && (d2 > 130.0 * 130.0 || !self.cam.sees(s.x, s.y, s.z + 1.0, 2.0)) {
                        self.remove_ped(i);
                        self.hk.stands[k].done = false;
                    }
                }
            }
        }
        // (the sellers still to come: a place is held for each, and a few for those of the stands the player walks up to)
        let mut to_come = self.hk.order[..keep].iter().filter(|&&k| { let s = &self.hk.stands[k as usize]; s.pose >= 0 && !s.done }).count();
        let spare = spare_of(most);
        for _ in 0..keep.min(if warm { MAX_STAND } else { 96 }) {
            let at = self.hk.cursor % keep;
            self.hk.cursor = (at + 1) % keep;
            let k = self.hk.order[at] as usize;
            let s = self.hk.stands[k];
            let d2 = (s.x - cx).powi(2) + (s.y - cy).powi(2);
            if d2 > r * r {
                // (chosen again when it comes back, once the last of its people have gone)
                if s.n == 0 && d2 > r * r * 1.3 {
                    self.hk.stands[k].done = false;
                }
                continue;
            }
            let seats = s.seats();
            if seats && d2 > seats_r * seats_r {
                if s.n == 0 && d2 > seats_keep {
                    self.hk.stands[k].done = false;
                }
                continue;
            }
            let seen_r = if seats { seats_r * SEATS_SEEN } else { seen };
            if s.done || (!warm && !(s.fresh && (self.t as f64) < self.hk.fresh_to) && d2 < seen_r * seen_r && self.cam.sees(s.x, s.y, s.z + 1.0, 2.0)) {
                continue;
            }
            if self.p.n >= cap || self.hk.at_stands >= most {
                // (the nearest again next time)
                self.hk.cursor = 0;
                return;
            }
            self.hk.stands[k].done = true;
            let h = hash32(s.key ^ 0x57A2_D001);
            // (every open stand has its seller: one in twenty without was the same stand for good, and read as a fault)
            let share = SEATED * s.busy;
            let a = if seats { 1.0 } else { self.g.activity(s.x, s.y).0.clamp(0.5, 1.4) * if night { 0.5 } else { 1.0 } };
            // (a table is taken or free as a whole: a few with company, the rest empty, not one person at each)
            let taken = !seats || unit(hash32(h ^ 0x7AB1E)) < share * self.hk.seats / TAKEN;
            let comes: [bool; 4] = core::array::from_fn(|c| {
                if !taken || c >= s.nc as usize {
                    return false;
                }
                let looks = s.act[c] < 1000.0;
                let p = match (seats, looks) { (true, true) => LOOKING, (true, false) => TAKEN.max(share), _ => self.stand_share(&s, c, a) };
                unit(hash32(h ^ c as u32 + 1)) < p
            });
            let company = comes.iter().filter(|c| **c).count() + (s.pose >= 0) as usize > 1;
            if s.pose >= 0 {
                self.spawn_at_stand(k, 0, company);
                to_come -= 1;
            }
            for c in (0..4).filter(|&c| comes[c]) {
                if self.p.n < cap && self.hk.at_stands + to_come + spare < most {
                    self.spawn_at_stand(k, c as u32 + 1, company);
                }
            }
        }
    }

    /// how likely a customer's place is taken: by how busy the stand and the street are; at a bar as busy as the stand
    /// says, by night too, and nearly every place on a dance floor while there is music
    fn stand_share(&self, s: &Stand, c: usize, street: f32) -> f32 {
        match (s.act[c] / 1000.0) as u32 {
            A_DANCE => 0.9,
            0 => 0.55 * s.busy * street,
            _ => SEATED * s.busy,
        }
    }

    /// `role`: 0 the seller, 1 and on the customer at that place; `company`: somebody else is there or comes with them
    fn spawn_at_stand(&mut self, k: usize, role: u32, company: bool) {
        let s = self.hk.stands[k];
        let does = if role == 0 { 0.0 } else { s.act[role as usize - 1] };
        let (act, turned) = ((does / 1000.0) as u32, (does % 1000.0).to_radians());
        // (a pack without the bars' motions, a place whose chair is not there: nobody stands in a chair. A seller stands then)
        let seat = s.sits[role as usize];
        let sits = seat[0] != 0.0 && self.seated() && if role == 0 { s.pose == 1 } else { act == A_SIT || act == A_LOUNGE };
        if (act == A_SIT || act == A_LOUNGE) && !sits || act == A_DANCE && !self.has_clip(C_DANCE) {
            return;
        }
        let Some(i) = self.p.alloc() else { return };
        let seed = hash32(s.key.wrapping_mul(0x9E37_79B1) ^ role * 0x1F35 ^ 0x5E11);
        let q = if role == 0 { s.seller } else { s.cust[role as usize - 1] };
        let (c, sn) = (s.yaw.cos(), s.yaw.sin());
        if role == 0 {
            self.dress_trader(i, seed, 0);
        } else {
            self.dress(i, seed, false, D_ADULT);
            let (x, y) = (s.x + q[0] * c + q[1] * sn, s.y + q[0] * sn - q[1] * c);
            for t in 0..6 {
                if !self.twin(i, x, y) {
                    break;
                }
                self.dress(i, hash32(seed ^ 0x7717_0000 + t), false, D_ADULT);
            }
        }
        self.hk.stands[k].n += 1;
        self.hk.stands[k].who[role as usize] = i as u32;
        self.hk.at_stands += 1;
        let u = unit(hash32(seed ^ 9)) - 0.5;
        let p = &mut self.p;
        p.alive[i] = true;
        p.n += 1;
        p.kind[i] = K_STALL;
        p.state[i] = S_STAND;
        p.spot[i] = k as u32;
        p.flags[i] = if role == 0 { PF_VENDOR } else { 0 };
        p.cnext[i] = NONE;
        // (three's turn: right of it and behind it to east and north)
        p.x[i] = s.x + q[0] * c + q[1] * sn;
        p.y[i] = s.y + q[0] * sn - q[1] * c;
        p.z[i] = s.z + if role == 0 { s.floor } else { s.feet[role as usize - 1] };
        let (dx, dy) = if role == 0 { (-sn, c) } else { (s.x - p.x[i], s.y - p.y[i]) };
        let (dx, dy) = if act > 0 { (-(s.yaw + turned).sin(), (s.yaw + turned).cos()) } else { (dx, dy) };
        p.h[i] = dx.atan2(-dy) + u * if sits { if seat[1] != 0.0 { 0.0 } else { 0.16 } } else { 0.5 };
        let floor = self.p.z[i];
        let sat = if sits { self.sit_down(i, &seat, floor, seed, role > 0 && s.seats() && seat[2] > 0.0, company) } else { None };
        self.placed(i);
        let pick = (hash32(seed ^ 2) % 4) as usize;
        let clip = if role == 0 { [C_IDLE + 4, C_IDLE + 2, C_IDLE + 1, C_TALK + 1][pick] } else { [C_TALK, C_TALK + 2, C_IDLE + 1, C_IDLE][pick] };
        let woman = self.var_f[self.p.variant[i] as usize] != 0;
        let clip = match act {
            A_DRINK if self.has_clip(C_DRINK) => if woman { C_DRINK_F } else { C_DRINK },
            A_DANCE => if woman { C_DANCE_F } else { C_DANCE },
            _ => sat.unwrap_or(clip),
        };
        let p = &mut self.p;
        p.speed[i] = 0.0;
        p.clip[i] = clip;
        p.clip_t0[i] = -unit(hash32(seed ^ 3)) * 8.0;
        p.clip_rate[i] = 0.9 + 0.2 * unit(hash32(seed ^ 4));
    }

    /// Someone near (x, y) already wears what this one does: an outfit in a colour of its own, which the palettes do not
    /// vary (a few of them are live at a time: on Medium a whole bar sat in one tan shirt), or at the same table a top
    /// of the same strong colour (whites and greys may meet)
    fn twin(&self, i: usize, x: f32, y: f32) -> bool {
        let p = &self.p;
        let v = p.variant[i];
        let own = self.hum && self.slot[v as usize].fixed[0] >= 0;
        (0..p.alive.len()).any(|j| {
            if j == i || !p.alive[j] {
                return false;
            }
            let d2 = (p.x[j] - x).powi(2) + (p.y[j] - y).powi(2);
            d2 < APART * APART && own && p.variant[j] == v || d2 < TABLE * TABLE && alike(p.c_top[i], p.c_top[j])
        })
    }

    /// just put where they are: nothing to move from, no clip to leave
    pub(crate) fn placed(&mut self, i: usize) {
        let p = &mut self.p;
        p.ox[i] = p.x[i];
        p.oy[i] = p.y[i];
        p.oz[i] = p.z[i];
        p.oh[i] = p.h[i];
        p.clipb_t[i] = -10.0;
        p.once[i] = 0;
        p.aside[i] = 0.0;
        p.aside_to[i] = 0.0;
        p.react[i] = 0;
    }

    /// the roads are others now (lib.rs paths_edit): every approach may have a place again
    pub(crate) fn hawk_roads(&mut self) {
        self.hk.refused = [NONE; 64];
    }

    /// someone of this module's leaves the street (ped.rs remove_ped)
    pub(crate) fn hawk_gone(&mut self, i: usize) {
        let (kind, spot, home) = (self.p.kind[i], self.p.spot[i], self.p.home[i] as usize);
        if kind == K_STALL {
            self.hk.at_stands -= 1;
            if spot != NONE {
                let s = &mut self.hk.stands[spot as usize];
                s.n = s.n.saturating_sub(1);
                s.who.iter_mut().filter(|w| **w == i as u32).for_each(|w| *w = NONE);
            }
        } else if kind == K_HAWK {
            let g = self.hk.man[home].grp as usize;
            self.hk.man[home].ped = NONE;
            self.hk.n -= 1;
            let g = &mut self.hk.grp[g];
            g.n -= 1;
            if g.n == 0 {
                g.de = NONE;
            }
        }
    }

    // ---------------------------------------------------------------- the groups at the lights
    /// the light of an approach now: red and for how long (an approach with no light any more: never red)
    #[inline]
    fn red(&self, de: u32) -> Option<f32> {
        let a = self.g.esig[(de >> 1) as usize][(de & 1) as usize];
        if a == NO_SIG {
            return None;
        }
        let (c, left) = self.g.aspect(a, self.sig_t);
        if c == 0 { Some(left) } else { None }
    }

    /// Groups at the signalled approaches round the camera, the nearest first, while there are hawkers left to give
    pub(crate) fn spawn_hawkers(&mut self, cx: f32, cy: f32, r: f32, warm: bool, night: bool) {
        let room = self.hk.man.len() - self.hk.n;
        if room < 2 {
            return;
        }
        let Some(slot) = self.hk.grp.iter().position(|g| g.de == NONE) else { return };
        let mut best = (f32::MAX, NONE);
        let (i0, i1, j0, j1) = (self.g.grid.col(cx - r), self.g.grid.col(cx + r), self.g.grid.row(cy - r), self.g.grid.row(cy + r));
        for j in j0..=j1 {
            for i in i0..=i1 {
                let (c0, c1) = (self.g.grid.start[j * self.g.grid.w + i] as usize, self.g.grid.start[j * self.g.grid.w + i + 1] as usize);
                for q in c0..c1 {
                    let e = self.g.grid.items[q] as usize;
                    if self.g.ecls[e] > 12 || self.g.eflags[e] & F_ROUNDABOUT != 0 {
                        continue;
                    }
                    for d in 0..2usize {
                        if self.g.esig[e][d] == NO_SIG || self.g.esigs[e][d] < 16.0 {
                            continue;
                        }
                        let de = (e * 2 + d) as u32;
                        // (the same approaches every time: three in four by day, one in four after dark)
                        if hash32(de ^ 0x4A3C_11F0) % 100 >= if night { 25 } else { 75 } || self.hk.refused.contains(&de) || self.hk.grp.iter().any(|g| g.de == de) {
                            continue;
                        }
                        let a = self.g.at_de(de, self.g.esigs[e][d] - 10.0);
                        let d2 = (a.x - cx).powi(2) + (a.y - cy).powi(2);
                        if d2 > r * r || d2 >= best.0 || (!warm && d2 < 70.0 * 70.0 && self.cam.sees(a.x, a.y, a.z + 1.0, 4.0)) {
                            continue;
                        }
                        best = (d2, de);
                    }
                }
            }
        }
        let de = best.1;
        if de == NONE {
            return;
        }
        let Some(g) = self.group_at(de) else {
            self.hk.refused[self.hk.refused_n % 64] = de;
            self.hk.refused_n += 1;
            return;
        };
        let e = (de >> 1) as usize;
        if !self.g.has_profile(e) {
            self.g.want(e);
            return;
        }
        self.hk.grp[slot] = g;
        let h = hash32(de ^ 0x6E0B);
        let n = (2 + h as usize % (GROUP_MOST - 1)).min(room);
        for j in 0..n {
            self.spawn_hawker(slot, j as u8, hash32(h ^ (j as u32 + 1) * 0x51ED));
        }
        if self.hk.grp[slot].n == 0 {
            self.hk.grp[slot].de = NONE;
        }
    }

    /// Where a group of approach `de` waits: a few metres back from the stop line, on the verge right of the way of
    /// travel, or on the left of a one-way carriageway (its median) for half of them
    fn group_at(&self, de: u32) -> Option<Group> {
        let (e, d) = ((de >> 1) as usize, (de & 1) as usize);
        let h = hash32(de ^ 0xBA5E);
        let stop = self.g.esigs[e][d];
        let s = (stop - 7.0 - 8.0 * unit(h)).max(4.0);
        let hw = self.g.ehw[e];
        // (side of travel to side of the section: its left is plus)
        let of_edge = |right: f32| -> i8 { if (right > 0.0) == (d == 0) { -1 } else { 1 } };
        let there = |right: f32| -> Option<Group> {
            let sd = of_edge(right);
            if let Some((off, raise)) = self.walk_off_u(e, sd, 0.2).filter(|_| !self.g.nofoot.at(e, sd, s)) {
                // (a lane's width of the road itself is not a place to wait)
                if off > hw + 0.15 {
                    return Some(Group { de, n: 0, side: right, s, r: right * off.min(hw + 1.6), raise, lo: s, hi: s });
                }
            }
            if right < 0.0 && self.g.lanes(de ^ 1) == 0 {
                let kerb = self.g.eflags[e] & if sd > 0 { F_KERB_L } else { F_KERB_R } != 0;
                return Some(Group { de, n: 0, side: right, s, r: -(hw + 0.8), raise: if kerb { SIDEWALK_UP } else { 0.0 }, lo: s, hi: s });
            }
            None
        };
        let left_first = self.g.lanes(de ^ 1) == 0 && h & 64 != 0;
        let (a, b) = if left_first { (-1.0, 1.0) } else { (1.0, -1.0) };
        // (not where another road's carriageway lies over the place or the lines: two ways mapped closer than their widths)
        let clear = |g: Group| -> Option<Group> {
            let free = |s: f32, r: f32| {
                let p = self.g.at_lane_flat(de, s, r);
                !self.other_road(e, p.x, p.y)
            };
            if (0..GROUP_MOST as u8).any(|j| { let (s, r) = base_of(&g, j); !free(s, r) || !free(s, g.side * hw) }) || !free(g.s + 1.5, g.r) {
                return None;
            }
            let lines = |s: f32| free(s, self.line_r(&g, 0, s) + 0.3 * g.side) && free(s, self.line_r(&g, 1, s));
            let mut g = g;
            while g.hi < stop + 1.2 && lines((g.hi + 1.0).min(stop + 1.2)) { g.hi = (g.hi + 1.0).min(stop + 1.2) }
            while g.lo > 2.0 && g.lo > stop - 70.0 && lines((g.lo - 1.0).max(2.0)) { g.lo = (g.lo - 1.0).max(2.0) }
            if g.hi - g.lo > 8.0 { Some(g) } else { None }
        };
        there(a).and_then(clear).or_else(|| if b > 0.0 || self.g.lanes(de ^ 1) == 0 { there(b).and_then(clear) } else { None })
    }

    /// Is (x, y) over the carriageway of a road other than section `e` (or within a body's width of it)
    fn other_road(&self, e: usize, x: f32, y: f32) -> bool {
        let g = &self.g;
        let reach = 14.0;
        for j in g.grid.row(y - reach)..=g.grid.row(y + reach) {
            for i in g.grid.col(x - reach)..=g.grid.col(x + reach) {
                for &o in g.grid.cell_items(i, j) {
                    let o = o as usize;
                    if o == e || g.ecls[o] > 12 {
                        continue;
                    }
                    let (p0, pn) = (g.ep0[o] as usize, g.epn[o] as usize);
                    for k in 0..pn - 1 {
                        let (ax, ay) = (g.px[p0 + k], g.py[p0 + k]);
                        let (dx, dy) = (g.px[p0 + k + 1] - ax, g.py[p0 + k + 1] - ay);
                        let l2 = (dx * dx + dy * dy).max(1e-6);
                        let t = ((x - ax) * dx + (y - ay) * dy) / l2;
                        // (past an end of the whole section: the next section's, not this one's)
                        if (t < 0.0 && k == 0) || (t > 1.0 && k == pn - 2) {
                            continue;
                        }
                        let t = t.clamp(0.0, 1.0);
                        if (x - ax - dx * t).powi(2) + (y - ay - dy * t).powi(2) < (g.ehw[o] + 0.35).powi(2) {
                            return true;
                        }
                    }
                }
            }
        }
        false
    }

    fn spawn_hawker(&mut self, slot: usize, j: u8, seed: u32) {
        let Some(k) = self.hk.man.iter().position(|m| m.ped == NONE) else { return };
        let Some(i) = self.p.alloc() else { return };
        self.dress_trader(i, seed, at_lights(hash32(seed ^ 0x60D5)));
        let g = self.hk.grp[slot];
        self.hk.grp[slot].n += 1;
        self.hk.n += 1;
        let (s, r) = base_of(&g, j);
        self.hk.man[k] = Man { ped: i as u32, grp: slot as u8, j, phase: P_BASE, line: 0, intent: 0, s, r, to_s: s, timer: 4.0 * unit(hash32(seed ^ 5)) };
        let p = &mut self.p;
        p.alive[i] = true;
        p.n += 1;
        p.kind[i] = K_HAWK;
        p.state[i] = S_STAND;
        p.spot[i] = NONE;
        p.home[i] = k as u32;
        p.e[i] = g.de >> 1;
        p.side[i] = 1;
        p.flags[i] = 0;
        p.cnext[i] = NONE;
        p.speed[i] = PACE;
        let a = self.g.at_lane_flat(g.de, s, r);
        let p = &mut self.p;
        p.x[i] = a.x;
        p.y[i] = a.y;
        p.h[i] = (-a.tx).atan2(a.ty);
        let z = self.hawk_z(&g, s, r);
        self.p.z[i] = if z.is_nan() { 0.0 } else { z };
        self.placed(i);
        let p = &mut self.p;
        p.clip[i] = C_IDLE;
        p.clip_t0[i] = -unit(hash32(seed ^ 3)) * 8.0;
        p.clip_rate[i] = 1.0;
    }

    /// a point of an approach in its section's own terms: metres from its first point, metres left of its centre line
    #[inline]
    fn of_edge(&self, de: u32, s: f32, r: f32) -> (f32, f32) {
        if de & 1 == 0 { (s, -r) } else { (self.g.elen[(de >> 1) as usize] - s, r) }
    }

    fn hawk_z(&self, g: &Group, s: f32, r: f32) -> f32 {
        let e = (g.de >> 1) as usize;
        let (u, q) = self.of_edge(g.de, s, r);
        let up = if r * g.side > 0.0 { g.raise * kerb_up(q, self.g.ehw[e]) } else { 0.0 };
        self.g.z_at(e, u, q).0 + up
    }

    /// The line a hawker of group `g` walks: 0 the carriageway's edge on their side, 1 between the lane there and the
    /// next one (only where there are two lanes this way)
    #[inline]
    fn line_r(&self, g: &Group, line: u8, s: f32) -> f32 {
        let n = self.g.lanes(g.de).max(1);
        let near = if g.side > 0.0 { n - 1 } else { 0 };
        let half = self.g.lane_w((g.de >> 1) as usize) * 0.5;
        let mid = self.g.lane_at(g.de, near, s);
        if line == 0 { mid + g.side * half } else { mid - g.side * half }
    }

    /// the vehicles of the approach, from the last to the first: each one's slot, middle along it, right of its centre
    #[inline]
    fn queue(&self, de: u32, mut f: impl FnMut(usize, f32, f32) -> bool) {
        let (mut j, mut guard) = (self.de_tail[de as usize], 0);
        while j != NONE && guard < 40 {
            let ju = j as usize;
            let v = &self.v;
            let lat = self.g.lane_right_at(de, v.lane[ju], v.s[ju]) + v.shift[ju] + v.pull[ju] + v.dodge[ju];
            if f(ju, v.s[ju], lat) {
                return;
            }
            j = v.ahead[ju];
            guard += 1;
        }
    }

    /// Is a hawker in the road beside a vehicle `half` long either way of `s`, or just ahead of it (no lane is changed then)
    pub(crate) fn hawk_beside(&self, de: u32, s: f32, half: f32) -> bool {
        if self.hk.n == 0 {
            return false;
        }
        let e = (de >> 1) as usize;
        let mut k = self.e_cross[e];
        while k != NONE {
            let ku = k as usize;
            let along = if de & 1 == 0 { self.p.cs[ku] } else { self.g.elen[e] - self.p.cs[ku] };
            if self.p.kind[ku] == K_HAWK && along > s - half - 1.0 && along < s + half + 8.0 {
                return true;
            }
            k = self.p.cnext[ku];
        }
        false
    }

    /// Where, at `s`, someone keeping to `r` can be between the vehicles there; None: no room between them
    fn between(&self, g: &Group, line: u8, s: f32, r: f32) -> Option<f32> {
        let (mut lo, mut hi) = (f32::MIN, f32::MAX);
        self.queue(g.de, |j, vs, lat| {
            let v = &self.v;
            // (and who comes up from behind within the next second or so: given way to before they are beside)
            if s > vs - v.len[j] * 0.5 - 0.3 && s < vs + v.len[j] * 0.5 + 0.3 + v.v[j] * 1.4 {
                let hw = v.wid[j] * 0.5;
                // (a long one swinging out or back stands across its line: where its side is here, or its front corner)
                let (hs, hc) = v.h[j].sin_cos();
                let a = self.g.at_de(g.de, vs);
                let swing = (hs * a.ty + hc * a.tx).clamp(-0.5, 0.5);
                let lat = lat + swing * (s - vs).min(v.len[j] * 0.5);
                if lat < r { lo = lo.max(lat + hw) } else { hi = hi.min(lat - hw) }
            }
            false
        });
        // (at the road's edge there is the verge to give way to)
        if line == 0 {
            return Some(if g.side > 0.0 { r.max(lo + BODY) } else { r.min(hi - BODY) });
        }
        if hi - lo < 2.0 * BODY { None } else { Some(r.clamp(lo + BODY, hi - BODY)) }
    }

    /// Can the lane between the two lines be crossed at `s` in the next `need` seconds: nobody's body there, and
    /// whoever is coming either stands at the red or is that far off
    fn lane_clear(&self, g: &Group, s: f32, need: f32) -> bool {
        let (a, b) = (self.line_r(g, 0, s), self.line_r(g, 1, s));
        let (lo, hi) = (a.min(b), a.max(b));
        let red = self.red(g.de).is_some_and(|left| left > need);
        let mut ok = true;
        self.queue(g.de, |j, vs, lat| {
            let v = &self.v;
            let (hl, hw) = (v.len[j] * 0.5, v.wid[j] * 0.5);
            if lat + hw < lo + 0.1 || lat - hw > hi - 0.1 {
                return false;
            }
            let gap = s - vs - hl;
            if gap > 0.0 {
                if !(red && v.v[j] < 0.3 && gap > BODY) && gap / v.v[j].max(3.0) < need + 1.0 {
                    ok = false;
                }
            } else if vs - hl - s < BODY {
                ok = false;
            }
            !ok
        });
        ok
    }

    /// the place nearest `s` where the lane beside them can be crossed: before the first of the queue, between two of it
    fn gap_near(&self, g: &Group, s: f32, need: f32) -> Option<f32> {
        let (a, b) = (self.line_r(g, 0, s), self.line_r(g, 1, s));
        let (lo, hi) = (a.min(b), a.max(b));
        let mut best: Option<f32> = None;
        let mut last: Option<f32> = None;
        let mut try_at = |c: f32| {
            if c >= g.lo && c <= g.hi && best.is_none_or(|w: f32| (c - s).abs() < (w - s).abs()) && self.lane_clear(g, c, need) {
                best = Some(c);
            }
        };
        self.queue(g.de, |j, vs, lat| {
            let v = &self.v;
            let (hl, hw) = (v.len[j] * 0.5, v.wid[j] * 0.5);
            if lat + hw < lo + 0.1 || lat - hw > hi - 0.1 {
                return false;
            }
            if let Some(f) = last {
                if vs - hl - f > 2.0 * BODY + 0.1 {
                    try_at((vs - hl + f) * 0.5);
                }
            }
            last = Some(vs + hl);
            false
        });
        if let Some(f) = last {
            try_at(f + 0.7);
        }
        best
    }

    /// In front of the first of the queue in the lane beside them, where it can always be crossed at the red: the way out
    /// the time between the lanes is counted to (a gap between two bumpers closes as the queue moves up)
    fn gap_front(&self, g: &Group, s: f32) -> f32 {
        let (a, b) = (self.line_r(g, 0, s), self.line_r(g, 1, s));
        let (lo, hi) = (a.min(b), a.max(b));
        let mut c = s;
        self.queue(g.de, |j, vs, lat| {
            let (hl, hw) = (self.v.len[j] * 0.5, self.v.wid[j] * 0.5);
            if lat + hw > lo + 0.1 && lat - hw < hi - 0.1 {
                c = c.max(vs + hl + 0.7);
            }
            false
        });
        c
    }

    /// The next window to sell at from line `line` at `s`, back along the queue: a standing car, van or bus beside the
    /// line with nobody of the group at it. `first`: any of them, the nearest
    fn window(&self, k: usize, g: &Group, first: bool) -> Option<f32> {
        let m = self.hk.man[k];
        let mut best: Option<f32> = None;
        self.queue(g.de, |j, vs, lat| {
            let v = &self.v;
            if v.v[j] > 0.2 || v.kind[j] == M_MOTO {
                return false;
            }
            // (the driver's window, or a bus's side)
            let w = vs + if v.len[j] < 5.6 { v.len[j] * 0.06 } else { v.len[j] * 0.2 };
            let r = self.line_r(g, m.line, w);
            let clear = (lat - r).abs() - v.wid[j] * 0.5;
            if w < g.lo || w > g.hi || !(0.1..=1.5).contains(&clear) || (!first && w > m.s - 2.5) {
                return false;
            }
            if self.hk.man.iter().enumerate().any(|(q, o)| q != k && o.ped != NONE && o.grp == m.grp && o.line == m.line && o.phase != P_BASE
                && ((o.s - w).abs() < 1.3 || (o.phase == P_ALONG && (o.to_s - w).abs() < 1.3)))
            {
                return false;
            }
            if best.is_none_or(|b| (w - m.s).abs() < (b - m.s).abs()) {
                best = Some(w);
            }
            false
        });
        best
    }

    /// On a line, with nothing in hand to do: the next thing
    fn hawk_next(&mut self, k: usize, g: &Group, first: bool) {
        let left = self.red(g.de).unwrap_or(0.0);
        let m = self.hk.man[k];
        if m.line == 1 {
            if left > RED_LEAVE_INNER {
                // (no further along than they can come back from: before the first car, and over the lane)
                let back = |w: f32| ((w - m.s).abs() + (self.gap_front(g, w) - w).abs()) / PACE + 5.0 + RED_LEAVE_INNER < left;
                if let Some(w) = self.window(k, g, false).filter(|&w| back(w)) {
                    let q = &mut self.hk.man[k];
                    (q.phase, q.intent, q.to_s) = (P_ALONG, I_WINDOW, w);
                    return;
                }
            }
            // (back over the lane they crossed, by the nearest gap; none: they stand between the lanes until there is)
            let to = self.gap_near(g, m.s, 4.0);
            let q = &mut self.hk.man[k];
            (q.phase, q.intent, q.to_s) = (P_ALONG, I_GAP, to.unwrap_or(m.s));
            return;
        }
        if left > RED_LEAVE + 2.0 {
            if first && m.j & 1 == 1 && left > RED_INNER && self.g.lanes(g.de) >= 2 {
                if let Some(c) = self.gap_near(g, m.s, 6.0) {
                    let q = &mut self.hk.man[k];
                    (q.phase, q.intent, q.to_s) = (P_ALONG, I_GAP, c);
                    return;
                }
            }
            if let Some(w) = self.window(k, g, first) {
                if (w - m.s).abs() / PACE < left - RED_LEAVE {
                    let q = &mut self.hk.man[k];
                    (q.phase, q.intent, q.to_s) = (P_ALONG, I_WINDOW, w);
                    return;
                }
            }
        }
        self.hk.man[k].phase = P_OFF;
    }

    /// Where each group's things stand (bags of water, the ice chest, a stool): beside those waiting, a step further from
    /// the road, the side they are got at to it; from the snapshot's origin, in three's axes
    pub(crate) fn hawk_bases(&self, ox: f32, oy: f32) -> (usize, [[f32; 4]; MAX_GROUP]) {
        let mut out = [[0.0; 4]; MAX_GROUP];
        let mut n = 0;
        for g in self.hk.grp.iter().filter(|g| g.de != NONE) {
            let (s, r) = (g.s + 1.5, g.r + g.side * 0.45);
            let a = self.g.at_lane_flat(g.de, s, r);
            let z = self.hawk_z(g, s, r);
            if z.is_nan() {
                continue;
            }
            // (its front the way from it to the road: left of the way of travel for one on the right)
            let (fx, fy) = (-a.ty * g.side, a.tx * g.side);
            out[n] = [a.x - ox, z, -(a.y - oy), (-fx).atan2(fy)];
            n += 1;
        }
        (n, out)
    }

    /// A step of a hawker at a light
    pub(crate) fn step_hawk(&mut self, i: usize) {
        let dt = STEP;
        let k = self.p.home[i] as usize;
        let g = self.hk.grp[self.hk.man[k].grp as usize];
        let e = (g.de >> 1) as usize;
        let m0 = self.hk.man[k];
        let (bs, br) = base_of(&g, m0.j);
        // (still walking up to their place, after the game had them or a step aside: the place waits for them)
        let a = self.g.at_lane_flat(g.de, m0.s, m0.r);
        let behind = (a.x - self.p.x[i]).hypot(a.y - self.p.y[i]);
        let near = behind < 0.6;
        // where they face: the way they go, or (standing) what they look at: metres along and right of the approach
        let mut look: Option<(f32, f32)> = None;
        let mut pace = 0.0f32;
        let red = self.red(g.de);
        // ---- the light: off the road's edge the moment it is not red or is about to turn; out of the lanes in time
        let on_road = !matches!(m0.phase, P_BASE | P_OFF | P_HOME);
        if on_road && m0.line == 0 && m0.phase != P_ACROSS && red.is_none_or(|left| left < RED_LEAVE) {
            self.hk.man[k].phase = P_OFF;
        } else if m0.line == 1 && m0.phase != P_ACROSS && m0.intent != I_GAP {
            // (out of the lanes while there is time: looked at twice a second, by how far the way out is now)
            let due = red.is_none_or(|left| left < RED_LEAVE_INNER)
                || ((self.step_no.wrapping_add(i as u32)) % 10 == 0 && (self.gap_front(&g, m0.s) - m0.s).abs() / PACE + RED_LEAVE_INNER > red.unwrap_or(0.0));
            if due {
                let to = self.gap_near(&g, m0.s, 4.0);
                let q = &mut self.hk.man[k];
                (q.phase, q.intent, q.to_s) = (P_ALONG, I_GAP, to.unwrap_or(m0.s));
            }
        }
        let mut m = self.hk.man[k];
        if near {
            match m.phase {
                P_BASE => {
                    m.timer -= dt;
                    m.s = bs;
                    m.r = br;
                    look = Some((bs - 12.0, 0.0));
                    if m.timer <= 0.0 && (self.step_no.wrapping_add(i as u32)) & 4 == 0 {
                        m.timer = 0.25;
                        if red.is_some_and(|left| left > RED_OUT) {
                            m.line = 0;
                            self.hk.man[k] = m;
                            if self.window(k, &g, true).is_some() {
                                m.phase = P_OUT;
                            }
                        }
                    }
                }
                P_OUT => {
                    // (over the verge to the road's edge)
                    let to = self.line_r(&g, 0, m.s);
                    let to = self.between(&g, 0, m.s, to).unwrap_or(to);
                    pace = PACE;
                    if ease(&mut m.r, to, pace * dt) {
                        self.hk.man[k] = m;
                        self.hawk_next(k, &g, true);
                        m = self.hk.man[k];
                    }
                }
                P_ALONG => {
                    pace = PACE * if m.line == 1 && red.is_none_or(|left| left < 8.0) { 1.6 } else { 1.0 };
                    let to = m.to_s;
                    let next = m.s + (to - m.s).clamp(-pace * dt, pace * dt);
                    let want = self.line_r(&g, m.line, next);
                    match self.between(&g, m.line, next, want) {
                        Some(r) => {
                            ease(&mut m.r, r, 0.9 * dt);
                            m.s = next;
                            if (m.s - to).abs() < 0.02 {
                                if m.intent == I_WINDOW {
                                    m.phase = P_SELL;
                                    // (five to fifteen seconds at a window)
                                    m.timer = 5.0 + 10.0 * unit(hash32(self.p.seed[i] ^ self.step_no)).powi(2);
                                } else if self.lane_clear(&g, m.s, if m.line == 0 { 6.0 } else { 4.0 }) {
                                    m.phase = P_ACROSS;
                                } else {
                                    pace = 0.0;
                                    look = Some((m.s - 8.0, m.r));
                                    // (looked for again twice a second: on the line at the edge, given up)
                                    if m.line == 0 {
                                        m.phase = P_OFF;
                                    } else if (self.step_no.wrapping_add(i as u32)) % 10 == 0 {
                                        if let Some(c) = self.gap_near(&g, m.s, 4.0) { m.to_s = c }
                                    }
                                }
                            }
                        }
                        None => {
                            // (two cars too close to pass between: turned back from them, to the way out)
                            pace = 0.0;
                            if m.intent == I_WINDOW {
                                m.intent = I_GAP;
                                m.to_s = self.gap_near(&g, m.s, 4.0).unwrap_or(m.s);
                            } else {
                                m.to_s = m.s;
                            }
                        }
                    }
                }
                P_SELL => {
                    m.timer -= dt;
                    // (facing the window: the standing body nearest them)
                    let mut at = (f32::MAX, m.r - g.side);
                    self.queue(g.de, |j, vs, lat| {
                        let gap = (lat - m.r).abs() - self.v.wid[j] * 0.5;
                        if (vs - m.s).abs() < self.v.len[j] * 0.5 && gap < at.0 {
                            at = (gap, lat);
                        }
                        false
                    });
                    look = Some((m.s, at.1));
                    if let Some(r) = self.between(&g, m.line, m.s, self.line_r(&g, m.line, m.s)) {
                        ease(&mut m.r, r, 0.5 * dt);
                    }
                    if m.timer <= 0.0 || at.0 > 1.6 {
                        self.hk.man[k] = m;
                        self.hawk_next(k, &g, false);
                        m = self.hk.man[k];
                    }
                }
                P_ACROSS => {
                    pace = PACE * if red.is_none_or(|left| left < 6.0) { 1.9 } else { 1.25 };
                    let other = 1 - m.line;
                    let to = self.line_r(&g, other, m.s);
                    if ease(&mut m.r, to, pace * dt) {
                        m.line = other;
                        m.intent = I_WINDOW;
                        self.hk.man[k] = m;
                        if other == 0 {
                            m.phase = P_OFF;
                        } else {
                            self.hawk_next(k, &g, false);
                            m = self.hk.man[k];
                        }
                    }
                }
                P_OFF => {
                    pace = PACE_OFF;
                    // (off it where they are, over the verge's edge at once: the base's own distance from the road)
                    if ease(&mut m.r, br, pace * dt) {
                        m.phase = P_HOME;
                    }
                }
                _ => {
                    pace = PACE;
                    if ease(&mut m.s, bs, pace * dt) {
                        m.phase = P_BASE;
                        m.timer = 2.0 + 5.0 * unit(hash32(self.p.seed[i] ^ self.step_no));
                    }
                }
            }
            self.hk.man[k] = m;
        }
        // ---- where that is, and they there at no more than a hurried walk
        let a = self.g.at_lane_flat(g.de, m.s, m.r);
        let z = self.hawk_z(&g, m.s, m.r);
        let (u, q) = self.of_edge(g.de, m.s, m.r);
        let off_road = m.phase == P_BASE || m.phase == P_HOME;
        let (ox, oy) = if off_road { self.crowd_offset(i, m.phase == P_HOME, None) } else { (0.0, 0.0) };
        let p = &mut self.p;
        let (dx, dy) = (a.x + ox - p.x[i], a.y + oy - p.y[i]);
        let d = (dx * dx + dy * dy).sqrt();
        let reach = if near { (pace * 1.4).max(1.2) } else { 1.4 } * dt;
        let f = if d > reach { reach / d } else { 1.0 };
        p.x[i] += dx * f;
        p.y[i] += dy * f;
        if !z.is_nan() {
            let dz = z - p.z[i];
            p.z[i] += if dz.abs() > 1.0 { dz } else { (dz * 0.35).clamp(-0.5 * dt, 0.5 * dt) };
        }
        p.s[i] = u;
        p.cs[i] = u;
        let was = p.cq[i];
        p.cq[i] = q;
        p.off[i] = q.abs();
        p.side[i] = if q >= 0.0 { 1 } else { -1 };
        let moving = d * f / dt;
        let face = if let Some((ls, lr)) = look.filter(|_| moving < 0.5) {
            let t = self.g.at_lane_flat(g.de, ls, lr);
            let (tx, ty) = (t.x - self.p.x[i], t.y - self.p.y[i]);
            tx.atan2(-ty)
        } else if moving > 0.3 {
            dx.atan2(-dy)
        } else {
            self.p.h[i]
        };
        self.p.h[i] += turn(self.p.h[i], face) * 0.25;
        if moving > 0.3 {
            self.walk_clip(i, moving);
        } else if m.phase == P_SELL {
            self.set_clip(i, if self.p.seed[i] & 512 == 0 { C_TALK } else { C_TALK + 2 }, 1.0);
        } else {
            self.set_clip(i, if self.p.seed[i] & 1024 == 0 { C_IDLE } else { C_IDLE + 1 }, 1.0);
        }
        // ---- on the drivers' list while any of them is over the carriageway (veh.rs e_cross): one going over a lane as
        // someone crossing, one between the lanes or at its edge as someone walking along it
        let p = &mut self.p;
        p.state[i] = if m.phase == P_ACROSS { S_CROSS } else if off_road { S_STAND } else { S_WALK };
        p.speed[i] = if moving > 0.3 { moving } else { 0.0 };
        p.react[i] = 0;
        if !off_road && q.abs() < self.g.ehw[e] + 0.3 {
            p.cvq[i] = if m.phase == P_ACROSS { (q - was) / dt } else { 0.0 };
            if self.e_cross[e] == NONE {
                self.cross_edges.push(e as u32);
            }
            self.p.cnext[i] = self.e_cross[e];
            self.e_cross[e] = i as u32;
        }
    }
}

/// where hawker `j` of a group waits: beside each other along the verge, every other one a step further from the road
#[inline]
fn base_of(g: &Group, j: u8) -> (f32, f32) {
    (g.s - 0.95 * j as f32, g.r + g.side * if j & 1 == 1 { 0.3 } else { 0.0 })
}

/// `x` towards `to` by at most `by`; whether it is there
#[inline]
fn ease(x: &mut f32, to: f32, by: f32) -> bool {
    let d = to - *x;
    *x += d.clamp(-by, by);
    d.abs() <= by
}

/// (the groups on the real roads, under the real traffic: examples/hawkcheck.rs)
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sacks_and_yams_are_a_porters_and_goods_a_sellers() {
        for k in 0..5000u32 {
            let h = hash32(k);
            assert!((L_WATER..=L_NKATE).contains(&at_lights(h)) && (L_WATER..=L_NKATE).contains(&on_foot(h)));
            assert!(porter(h) == L_SACK || porter(h) == L_YAMS);
        }
        // (all seven sold on foot, at the lights mostly water and chips)
        assert!((L_WATER..=L_NKATE).all(|l| (0..5000u32).any(|k| on_foot(hash32(k)) == l)));
    }

    #[test]
    fn a_group_waits_off_the_road_and_apart() {
        for side in [1.0f32, -1.0] {
            let g = Group { de: 0, n: 4, side, s: 40.0, r: side * 4.0, raise: 0.0, lo: 0.0, hi: 50.0 };
            for j in 0..GROUP_MOST as u8 {
                let (s, r) = base_of(&g, j);
                assert!(r * side >= 4.0, "hawker {j} nearer the road than their group's place");
                for q in 0..j {
                    let (s2, r2) = base_of(&g, q);
                    assert!((s - s2).hypot(r - r2) > 2.0 * BODY);
                }
            }
        }
    }

    #[test]
    fn time_enough_is_kept_to_leave_a_lane() {
        // off the road's edge, and over a lane of 3.6 m at the pace they cross with a light about to turn
        assert!(1.0 / PACE_OFF < RED_LEAVE);
        assert!(3.6 / PACE + RED_LEAVE < RED_LEAVE_INNER);
        assert!(RED_OUT > RED_LEAVE + 2.0 && RED_INNER > RED_LEAVE_INNER);
    }

    #[test]
    fn easing_stops_where_it_was_sent() {
        let mut x = 0.0;
        let mut n = 0;
        while !ease(&mut x, 1.0, 0.07) { n += 1; assert!(n < 20) }
        assert_eq!(x, 1.0);
    }
}

/// for the native checks (examples/hawkcheck.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Sim {
    /// the hawkers at lights: their slot among the people, their approach, what they do (P_*), the line they are on,
    /// where they are across the road from its centre line and the carriageway's half width, the light (seconds of red
    /// left, or below 0: not red)
    pub fn hawkers(&self) -> Vec<(usize, u32, u8, u8, f32, f32, f32)> {
        self.hk.man.iter().filter(|m| m.ped != NONE).map(|m| {
            let g = &self.hk.grp[m.grp as usize];
            (m.ped as usize, g.de, m.phase, m.line, m.r, self.g.ehw[(g.de >> 1) as usize], self.red(g.de).unwrap_or(-1.0))
        }).collect()
    }
    /// the signalled approaches within `r` of (x, y): directed edge, its stop line's distance along it, where that is,
    /// lanes that way, the road's class, whether a group has a place there
    pub fn approaches(&self, x: f32, y: f32, r: f32) -> Vec<(u32, f32, f32, f32, u8, u8, bool)> {
        let g = &self.g;
        (0..g.esig.len() as u32 * 2).filter(|&de| g.esig[(de >> 1) as usize][(de & 1) as usize] != NO_SIG).filter_map(|de| {
            let (e, s) = ((de >> 1) as usize, g.esigs[(de >> 1) as usize][(de & 1) as usize]);
            let a = g.at_de(de, s);
            ((a.x - x).hypot(a.y - y) < r).then(|| (de, s, a.x, a.y, g.lanes(de), g.ecls[e], self.group_at(de).is_some()))
        }).collect()
    }
    /// where a person is: east, north
    pub fn ped_at(&self, i: usize) -> Option<(f32, f32)> { if i < self.p.hi && self.p.alive[i] { Some((self.p.x[i], self.p.y[i])) } else { None } }
    /// what a person carries (L_*)
    pub fn ped_load(&self, i: usize) -> u8 { if i < self.p.hi && self.p.alive[i] { self.p.load[i] } else { 0 } }
    /// the people at the page's stands: the stand's key, whether they sell, their height
    pub fn stall_people(&self) -> Vec<(u32, bool, f32)> {
        (0..self.p.hi).filter(|&i| self.p.alive[i] && self.p.kind[i] == K_STALL && self.p.spot[i] != NONE)
            .map(|i| (self.hk.stands[self.p.spot[i] as usize].key, self.p.flags[i] & PF_VENDOR != 0, self.p.z[i])).collect()
    }
    /// people at the page's stands, and how many stands have someone
    /// of the `n` stands nearest the player, how many have somebody
    pub fn near_stands_kept(&self, n: usize) -> usize { self.hk.order.iter().take(n).filter(|&&k| self.hk.stands[k as usize].n > 0).count() }
    pub fn at_stands(&self) -> (usize, usize) { (self.hk.at_stands, self.hk.stands.iter().filter(|s| s.n > 0).count()) }
}

#[cfg(test)]
mod twins {
    use super::alike;
    use crate::util::pack_hex;

    #[test]
    fn same_strong_colours_only() {
        let c = pack_hex;
        assert!(alike(c(0x1f8a55), c(0x1b7c4b)));      // one green, washed
        assert!(alike(c(0xd9382e), c(0xc4302a)));      // two reds
        assert!(!alike(c(0x1f8a55), c(0xe8b820)));     // green, yellow
        assert!(!alike(c(0x2f6fc0), c(0x7a3fa0)));     // blue, purple
        assert!(!alike(c(0xf2f0ea), c(0xf6f4ee)));     // whites may meet
        assert!(!alike(c(0x15161a), c(0x3a3d44)));     // and darks
    }
}
