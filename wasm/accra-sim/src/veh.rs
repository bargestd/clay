//! Vehicles: lane following with the intelligent-driver model, signals, giving way where roads meet, braking for
//! people in the road, the horn, and keeping the roads round the camera stocked.

use crate::graph::{tier, At, F_PAVED, F_ROUNDABOUT, F_STUB, NO_SIG, NO_SQ, TIGHT};
use crate::util::{hash32, pack_hex, turn, unit, NONE};
use crate::{Sim, M_BUS, M_HATCH, M_MOTO, M_PICKUP, M_SEDAN, M_SUV, M_TROTRO, M_TRUCK, STEP};

/// vehicle flags (also the low bits of the state the shader gets)
pub const VF_BRAKE: u8 = 1;
pub const VF_TAXI: u8 = 2;

/// why a vehicle is holding back
const C_FREE: u8 = 0;
const C_CAR: u8 = 1;
const C_SIGNAL: u8 = 2;
const C_GIVE_WAY: u8 = 3;
const C_PERSON: u8 = 4;
/// a trotro at a stop: standing, and meant to be
const C_DWELL: u8 = 5;
/// cells of the grid vehicles are found through when one is in another's way off its own lane (m)
pub const VCELL: f32 = 12.0;
/// how far from a junction its turns reach along a road (the arcs' radius is 7 m at most), with a little to spare
const ARC: f32 = 9.0;
/// no lane (Vehicles::lc_from)
const NO_LANE: u8 = 255;
/// how far off a lane's middle one changing lanes still blocks that lane for those behind in it (m)
const STRADDLE: f32 = 0.8;

pub struct Vehicles {
    pub cap: usize,
    /// slots in use are below `hi`; `n` of them are alive
    pub hi: usize,
    pub n: usize,
    pub free: Vec<u32>,
    pub alive: Vec<bool>,
    pub de: Vec<u32>,
    pub from_de: Vec<u32>,
    pub next_de: Vec<u32>,
    pub s: Vec<f32>,
    pub v: Vec<f32>,
    pub lane: Vec<u8>,
    pub from_lane: Vec<u8>,
    pub next_lane: Vec<u8>,
    /// the turn onto the next edge (radians, left positive)
    pub bend: Vec<f32>,
    pub kind: Vec<u8>,
    pub flags: Vec<u8>,
    pub len: Vec<f32>,
    pub wid: Vec<f32>,
    /// this driver's pace, relative to the road's
    pub pace: Vec<f32>,
    pub col: Vec<f32>,
    pub seed: Vec<u32>,
    pub ahead: Vec<u32>,
    pub behind: Vec<u32>,
    pub x: Vec<f32>,
    pub y: Vec<f32>,
    pub z: Vec<f32>,
    pub h: Vec<f32>,
    pub ox: Vec<f32>,
    pub oy: Vec<f32>,
    pub oz: Vec<f32>,
    pub oh: Vec<f32>,
    pub slope: Vec<f32>,
    pub born: Vec<f32>,
    pub honk_t: Vec<f32>,
    pub still: Vec<f32>,
    /// what it last held back for (the checks read it)
    pub why: Vec<u8>,
    /// unit direction of travel (east, north)
    pub fe: Vec<f32>,
    pub fn_: Vec<f32>,
    /// metres right of its lane's middle: what is left of a lane change, and a trotro's pull towards the kerb
    pub shift: Vec<f32>,
    pub pull: Vec<f32>,
    /// a lane change by distance, not time (Kobina, 22 Oct 2026: they "just drift, never turning wheels or angle tilt on
    /// the direction of movement"): the shift it began with, how far through it is (0..1, 1 done), over how many metres,
    /// and the lane it left (NO_LANE: none; while still half in it, those behind in that lane keep behind it)
    pub lc0: Vec<f32>,
    pub lc_p: Vec<f32>,
    pub lc_len: Vec<f32>,
    pub lc_from: Vec<u8>,
    /// the pull's sideways slope (m right per m ahead), turned gradually so the pull is a curve
    pub pull_k: Vec<f32>,
    /// the sideways slope of its path from both (m right per m ahead): its heading turns off the lane's by it
    pub lat_k: Vec<f32>,
    /// a trotro's stop ahead: where its front is to halt along this edge (below 0 = none), which stop, the wait left
    pub halt: Vec<f32>,
    pub halt_k: Vec<u32>,
    pub dwell: Vec<f32>,
    /// turning left across them: the directed edge the oncoming traffic arrives on (NONE otherwise)
    pub opp: Vec<u32>,
    /// how far its wheels have turned (radians, kept under sixteen turns) and how far the front ones are steered
    /// (radians, to the side the heading is turning): for the shaders of the levels that show wheels
    pub spin: Vec<f32>,
    pub steer: Vec<f32>,
    /// the lane the way it has chosen is taken from, where the road forks or it turns off: 1 the middle of the road
    /// (lane 0), -1 the kerb, 0 any
    pub side: Vec<i8>,
    /// how long it has been getting nowhere (s): counted while it is held where it should not have to stand, kept
    /// while it creeps, forgotten once it is properly under way. (`still` goes back to nothing the moment it moves
    /// at all, so a rule that let a vehicle go after a wait gave it one step every wait)
    pub jam: Vec<f32>,
    /// it has waited everything out and goes regardless of what is in its way (the checks count these)
    pub pushed: Vec<bool>,
}

impl Vehicles {
    pub fn new(cap: usize) -> Vehicles {
        let f = || vec![0.0f32; cap];
        let u = || vec![NONE; cap];
        let b = || vec![0u8; cap];
        Vehicles {
            cap, hi: 0, n: 0, free: Vec::with_capacity(cap), alive: vec![false; cap], de: u(), from_de: u(), next_de: u(),
            s: f(), v: f(), lane: b(), from_lane: b(), next_lane: b(), bend: f(), kind: b(), flags: b(), len: f(), wid: f(),
            pace: f(), col: f(), seed: vec![0; cap], ahead: u(), behind: u(), x: f(), y: f(), z: f(), h: f(), ox: f(), oy: f(),
            oz: f(), oh: f(), slope: f(), born: f(), honk_t: f(), still: f(), why: b(), fe: f(), fn_: f(), shift: f(), pull: f(),
            lc0: f(), lc_p: vec![1.0; cap], lc_len: vec![20.0; cap], lc_from: vec![NO_LANE; cap], pull_k: f(), lat_k: f(),
            halt: vec![-1.0; cap], halt_k: u(), dwell: f(), opp: u(), spin: f(), steer: f(), side: vec![0; cap], jam: f(), pushed: vec![false; cap],
        }
    }
    fn alloc(&mut self) -> Option<usize> {
        if let Some(i) = self.free.pop() {
            return Some(i as usize);
        }
        if self.hi < self.cap {
            self.hi += 1;
            return Some(self.hi - 1);
        }
        None
    }
}

/// cruising speed by road class (m/s), and vehicles per kilometre of lane by day
#[inline]
pub(crate) fn road_speed(cls: u8, flags: u8) -> f32 {
    let v: f32 = match cls {
        0 => 25.0,
        1 => 19.5,
        2 => 14.0,
        3 => 12.5,
        4 => 11.0,
        5..=9 => 11.0,
        10 | 11 => 8.0,
        12 => 5.0,
        _ => 4.5,
    };
    if flags & F_ROUNDABOUT != 0 { v.min(7.5) } else if flags & F_PAVED == 0 { (v * 0.6).min(7.0) } else { v }
}

#[inline]
pub(crate) fn road_density(cls: u8, flags: u8) -> f32 {
    let d: f32 = match cls {
        0 | 1 => 14.0,
        2 => 17.0,
        3 => 14.0,
        4 => 9.5,
        5..=9 => 8.0,
        10 => 3.6,
        11 => 2.3,
        12 => 1.4,
        _ => 0.7,
    };
    // Scaled so that the preset's cap is reached only where the activity map says the roads are busiest (two to three
    // times the ordinary level): an ordinary district then carries about half the cap and a quiet one a third, and
    // the difference between districts shows. Unscaled, every district wanted more than the cap and all looked alike.
    (if flags & F_PAVED == 0 { d * 0.5 } else { d }) * 0.36
}

/// Accra's paint: whites, silvers and greys first, then black, blues, the odd red, green or gold
pub(crate) const PAINT: [u32; 16] = [0xe8e8e4, 0xdcdcd8, 0xf0efe8, 0xb9bcc0, 0xa3a7ab, 0x8b8f94, 0x5d6166, 0x2a2c30, 0x141517, 0x1b2a4a, 0x2c4a78,
    0x7a1a1c, 0x9b2420, 0x355a3c, 0xb49a5c, 0x6f7f8c];
/// trotros: white and cream vans, yellow, the blues and greens of the older Benz buses
const TROTRO: [u32; 8] = [0xeceae2, 0xe4e0d2, 0xf2f0e8, 0xe0b422, 0x2f62a8, 0x2e7a4e, 0xd8d4c4, 0xc8372c];
const TRUCK: [u32; 6] = [0xd8d6d0, 0x2a4f8a, 0x8a1c1c, 0xc98a1e, 0x3c6a4a, 0xbfbab0];
const MOTO: [u32; 6] = [0xb81c1c, 0x16171a, 0x1f4f9a, 0xd8d6d0, 0xc9a227, 0x2e7a4e];

impl Sim {
    #[inline]
    fn blend_r(&self, de1: u32, de2: u32) -> f32 {
        7.0f32.min(0.45 * self.g.elen[(de1 >> 1) as usize]).min(0.45 * self.g.elen[(de2 >> 1) as usize])
    }

    fn link(&mut self, i: usize) {
        let de = self.v.de[i] as usize;
        let t = self.de_tail[de];
        self.v.ahead[i] = t;
        self.v.behind[i] = NONE;
        if t != NONE {
            self.v.behind[t as usize] = i as u32;
        } else {
            self.de_head[de] = i as u32;
        }
        self.de_tail[de] = i as u32;
        self.de_n[de] += 1;
    }

    /// into the list at its place by distance (a spawn in the middle of an edge)
    fn link_sorted(&mut self, i: usize) {
        let de = self.v.de[i] as usize;
        let s = self.v.s[i];
        // from the tail (least far along) towards the head
        let mut after = NONE; // the vehicle just behind i
        let mut j = self.de_tail[de];
        while j != NONE && self.v.s[j as usize] < s {
            after = j;
            j = self.v.ahead[j as usize];
        }
        self.v.ahead[i] = j;
        self.v.behind[i] = after;
        if j != NONE { self.v.behind[j as usize] = i as u32 } else { self.de_head[de] = i as u32 }
        if after != NONE { self.v.ahead[after as usize] = i as u32 } else { self.de_tail[de] = i as u32 }
        self.de_n[de] += 1;
    }

    fn unlink(&mut self, i: usize) {
        let de = self.v.de[i] as usize;
        let (a, b) = (self.v.ahead[i], self.v.behind[i]);
        if a != NONE { self.v.behind[a as usize] = b } else { self.de_head[de] = b }
        if b != NONE { self.v.ahead[b as usize] = a } else { self.de_tail[de] = a }
        self.de_n[de] = self.de_n[de].saturating_sub(1);
        self.v.ahead[i] = NONE;
        self.v.behind[i] = NONE;
    }

    /// keep the edge's list in order of distance: a vehicle that has passed the one ahead (in another lane) moves up
    fn resort(&mut self, i: usize) {
        let de = self.v.de[i] as usize;
        loop {
            let a = self.v.ahead[i];
            if a == NONE || self.v.s[a as usize] >= self.v.s[i] {
                break;
            }
            let (b, c) = (self.v.behind[i], self.v.ahead[a as usize]);
            self.v.ahead[i] = c;
            self.v.behind[i] = a;
            self.v.ahead[a as usize] = i as u32;
            self.v.behind[a as usize] = b;
            if b != NONE { self.v.ahead[b as usize] = a } else { self.de_tail[de] = a }
            if c != NONE { self.v.behind[c as usize] = i as u32 } else { self.de_head[de] = i as u32 }
        }
    }

    /// the grid of where vehicles are (last step's places), rebuilt each step by counting sort
    fn build_vgrid(&mut self) {
        let r = self.cfg.veh_radius * 1.25;
        let n = self.vg_n;
        self.vg_x0 = self.cam.x + self.cam.vx * 1.5 - r;
        self.vg_y0 = self.cam.y + self.cam.vy * 1.5 - r;
        for c in self.vg_start.iter_mut() {
            *c = 0;
        }
        let cell = |x: f32, y: f32, x0: f32, y0: f32| -> usize {
            let i = (((x - x0) / VCELL) as isize).clamp(0, n as isize - 1) as usize;
            let j = (((y - y0) / VCELL) as isize).clamp(0, n as isize - 1) as usize;
            j * n + i
        };
        for i in 0..self.v.hi {
            if self.v.alive[i] {
                self.vg_start[cell(self.v.x[i], self.v.y[i], self.vg_x0, self.vg_y0) + 1] += 1;
            }
        }
        for c in 0..n * n {
            self.vg_start[c + 1] += self.vg_start[c];
            self.vg_fill[c] = self.vg_start[c];
        }
        for i in 0..self.v.hi {
            if self.v.alive[i] {
                let c = cell(self.v.x[i], self.v.y[i], self.vg_x0, self.vg_y0);
                self.vg_items[self.vg_fill[c] as usize] = i as u16;
                self.vg_fill[c] += 1;
            }
        }
    }

    /// a trotro in the kerb lane, as it comes onto an edge: will it pull in at a stop on its side of this road
    fn plan_stop(&mut self, i: usize) {
        self.v.halt[i] = -1.0;
        let de = self.v.de[i];
        let e = (de >> 1) as usize;
        if self.v.kind[i] != M_TROTRO || self.g.estopn[e] == 0 || self.v.lane[i] + 1 != self.g.lanes(de) {
            return;
        }
        let (len, s, half) = (self.g.elen[e], self.v.s[i], self.v.len[i] * 0.5);
        let mine: i8 = if de & 1 == 0 { -1 } else { 1 };
        let k0 = self.g.estop[e] as usize;
        let mut best = f32::MAX;
        for k in k0..k0 + self.g.estopn[e] as usize {
            if self.g.stop_side[k] != mine {
                continue;
            }
            let at = if de & 1 == 0 { self.g.stop_u[k] } else { len - self.g.stop_u[k] };
            if at > s + 28.0 && at < len - 14.0 && at < best && hash32(self.v.seed[i] ^ k as u32 ^ (self.t as u32 / 40)) % 10 < 6 {
                best = at;
                self.v.halt[i] = at + half * 0.5;
                self.v.halt_k[i] = k as u32;
            }
        }
    }

    fn remove_vehicle(&mut self, i: usize) {
        self.unlink(i);
        self.v.alive[i] = false;
        self.v.free.push(i as u32);
        self.v.n -= 1;
    }

    pub(crate) fn clear_vehicles(&mut self) {
        for i in 0..self.v.hi {
            if self.v.alive[i] {
                self.remove_vehicle(i);
            }
        }
    }

    /// the lane beyond a junction for one that goes more or less straight on: its own, as far as the next road has it
    #[inline]
    fn lane_beyond(lane: u8, here: u8, there: u8) -> u8 {
        ((lane as u32 * there.max(1) as u32 + here.max(1) as u32 / 2) / here.max(1) as u32).min(there.max(1) as u32 - 1) as u8
    }

    /// Give up the turn ahead for the way most nearly straight on, if there is one. True if it now goes straight.
    fn go_straight(&mut self, i: usize) -> bool {
        let de = self.v.de[i];
        let n = self.g.end_node(de) as usize;
        let back = de ^ 1;
        let (a, b) = (self.g.noff[n] as usize, self.g.noff[n + 1] as usize);
        let mut into = 0.0f32;
        for k in a..b {
            if self.g.nadj[k] == back {
                into = self.g.nang[k] + core::f32::consts::PI;
            }
        }
        let (mut pick, mut best) = (NONE, (self.v.bend[i].abs() - 0.1).min(0.7));
        let mut bend_now = self.v.bend[i];
        for k in a..b {
            let o = self.g.nadj[k];
            let oe = (o >> 1) as usize;
            if o == back || self.g.lanes(o) == 0 || self.g.ecls[oe] > 13 || self.g.eflags[oe] & F_STUB != 0 {
                continue;
            }
            let bend = turn(into, self.g.nang[k]);
            if o != self.v.next_de[i] && bend.abs() < best {
                best = bend.abs();
                pick = o;
                bend_now = bend;
            }
        }
        if pick == NONE {
            return false;
        }
        self.v.next_de[i] = pick;
        self.v.bend[i] = bend_now;
        self.v.side[i] = 0;
        self.v.opp[i] = NONE;
        self.v.next_lane[i] = Self::lane_beyond(self.v.lane[i], self.g.lanes(de), self.g.lanes(pick));
        self.g.want((pick >> 1) as usize);
        self.g.squeeze_make((pick >> 1) as usize);
        true
    }

    /// where the vehicle goes after the edge it is on: a way out of the node ahead, weighted towards straight on and
    /// towards roads of its own standing
    fn choose_next(&mut self, i: usize) {
        let de = self.v.de[i];
        let e = (de >> 1) as usize;
        let n = self.g.end_node(de) as usize;
        let back = de ^ 1;
        let (a, b) = (self.g.noff[n] as usize, self.g.noff[n + 1] as usize);
        let mut into = 0.0f32; // the direction of arrival
        for k in a..b {
            if self.g.nadj[k] == back {
                into = self.g.nang[k] + core::f32::consts::PI;
            }
        }
        let my_tier = tier(self.g.ecls[e], self.g.eflags[e]);
        let big = self.v.kind[i] == M_TRUCK || self.v.kind[i] == M_BUS;
        let mut total = 0.0f32;
        let mut pick = NONE;
        let mut pick_bend = 0.0f32;
        let r = unit(hash32(self.v.seed[i] ^ self.step_no.wrapping_mul(0x9E37_79B9) ^ de));
        // two passes: weigh, then take the r-th
        for pass in 0..2 {
            let mut acc = 0.0f32;
            for k in a..b {
                let o = self.g.nadj[k];
                if o == back || self.g.lanes(o) == 0 {
                    continue;
                }
                let oe = (o >> 1) as usize;
                let (ocls, ofl) = (self.g.ecls[oe], self.g.eflags[oe]);
                if ocls > 13 || ofl & F_STUB != 0 {
                    continue;
                }
                let bend = turn(into, self.g.nang[k]);
                let ab = bend.abs();
                let mut w = if ab < 0.5 { 3.0 } else if ab < 1.9 { 1.0 } else { 0.15 };
                let ot = tier(ocls, ofl);
                if ot > my_tier { w *= if ocls == 13 { 0.12 } else { 0.45 } } else if ot < my_tier { w *= 1.6 }
                if ofl & F_ROUNDABOUT != 0 && self.g.eflags[e] & F_ROUNDABOUT != 0 { w *= 0.9 }
                if big && (ocls >= 11 || ab > 1.9) { w *= 0.1 }
                if pass == 0 {
                    total += w;
                } else {
                    acc += w;
                    if acc >= r * total {
                        pick = o;
                        pick_bend = bend;
                        break;
                    }
                }
            }
            if total <= 0.0 {
                break;
            }
        }
        self.v.next_de[i] = pick;
        self.v.bend[i] = pick_bend;
        // Which lane this way is taken from: a turn from the lane on its side, and so is the arm of a fork that
        // leaves the straighter one (taken from the other lane it runs across whoever goes straight on beside it)
        let mut side = 0i8;
        if pick != NONE && pick_bend.abs() > 0.2 {
            let mut straighter = pick_bend.abs() > 0.7;
            for k in a..b {
                let o = self.g.nadj[k];
                let oe = (o >> 1) as usize;
                if o != back && o != pick && self.g.lanes(o) > 0 && self.g.ecls[oe] <= 13 && self.g.eflags[oe] & F_STUB == 0
                    && turn(into, self.g.nang[k]).abs() + 0.1 < pick_bend.abs()
                {
                    straighter = true;
                }
            }
            if straighter {
                side = if pick_bend > 0.0 { 1 } else { -1 };
            }
        }
        self.v.side[i] = side;
        // turning left: the traffic to wait for arrives along the arm straight ahead
        let mut opp = NONE;
        if pick != NONE && pick_bend > 0.6 {
            let mut best = 0.7f32;
            for k in a..b {
                let o = self.g.nadj[k];
                let off = turn(into, self.g.nang[k]).abs();
                if o != back && o != pick && off < best && self.g.lanes(o ^ 1) > 0 {
                    best = off;
                    opp = o ^ 1;
                }
            }
        }
        self.v.opp[i] = opp;
        self.plan_stop(i);
        if pick != NONE {
            self.g.want((pick >> 1) as usize); // its heights, before the vehicle gets there
            self.g.squeeze_make((pick >> 1) as usize);
            let ln = self.g.lanes(pick).max(1);
            let lc = self.g.lanes(de).max(1);
            self.v.next_lane[i] = if side > 0 { 0 } else if side < 0 { ln - 1 } else { Self::lane_beyond(self.v.lane[i], lc, ln) };
        }
    }

    /// the vehicle's place and heading from its edge, distance and lane; an arc where it turns from one edge to the next
    fn place(&mut self, i: usize) {
        let g = &self.g;
        let (de, s, lane) = (self.v.de[i], self.v.s[i], self.v.lane[i]);
        let len_e = g.elen[(de >> 1) as usize];
        let off = self.v.shift[i] + self.v.pull[i];
        let (nd, fd) = (self.v.next_de[i], self.v.from_de[i]);
        // a point on a lane, `off` right of its middle, facing along the lane as it runs: where the lanes are pressed
        // across the road (a squeeze) a lane runs across it a little, and faces so
        let lane_pt = |de: u32, lane: u8, s: f32, off: f32| -> At {
            let e = (de >> 1) as usize;
            let mut a = g.at_lane(de, s, g.lane_at(de, lane, s) + off);
            if g.esq[e] < NO_SQ {
                let (s0, s1) = ((s - 1.0).max(0.0), (s + 1.0).min(g.elen[e]));
                if s1 > s0 {
                    let k = (g.lane_at(de, lane, s1) - g.lane_at(de, lane, s0)) / (s1 - s0);
                    let l = 1.0 / (1.0 + k * k).sqrt();
                    (a.tx, a.ty) = ((a.tx + k * a.ty) * l, (a.ty - k * a.tx) * l);
                }
            }
            a
        };
        // the turn from one road's lane into the next's: a cubic from p0 to p2 that leaves p0 along its lane and comes
        // into p2 along the next (its handles a third of the chord, longer as the turn tightens: about a circle's), so
        // the heading turns smoothly from where the turn begins to where it ends (Kobina, 22 Oct 2026: turning looked
        // "steppy/jagged"; the quadratic about the lanes' ends it replaces met neither lane at its own heading)
        let arc = |p0: At, p2: At, t: f32| -> At {
            let (cx, cy) = (p2.x - p0.x, p2.y - p0.y);
            let k = (cx * cx + cy * cy).sqrt() * (0.3333 + 0.0573 * (1.0 - (p0.tx * p2.tx + p0.ty * p2.ty)));
            let (ax, ay, bx, by) = (p0.x + p0.tx * k, p0.y + p0.ty * k, p2.x - p2.tx * k, p2.y - p2.ty * k);
            let u = 1.0 - t;
            let (w0, w1, w2, w3) = (u * u * u, 3.0 * u * u * t, 3.0 * u * t * t, t * t * t);
            let x = w0 * p0.x + w1 * ax + w2 * bx + w3 * p2.x;
            let y = w0 * p0.y + w1 * ay + w2 * by + w3 * p2.y;
            let (d0, d1, d2) = (u * u, 2.0 * u * t, t * t);
            let dx = d0 * (ax - p0.x) + d1 * (bx - ax) + d2 * (p2.x - bx);
            let dy = d0 * (ay - p0.y) + d1 * (by - ay) + d2 * (p2.y - by);
            let l = (dx * dx + dy * dy).sqrt();
            let (tx, ty) = if l > 1e-4 { (dx / l, dy / l) } else { (p0.tx, p0.ty) };
            At { x, y, z: p0.z + (p2.z - p0.z) * t, tx, ty, slope: p0.slope + (p2.slope - p0.slope) * t }
        };
        // (each end of a turn on its own lane there, so the turn does not move under the vehicle where lanes are squeezed)
        let at = if nd != NONE && s > len_e - self.blend_r(de, nd) {
            let r = self.blend_r(de, nd);
            arc(lane_pt(de, lane, len_e - r, off), lane_pt(nd, self.v.next_lane[i], r, 0.0), ((s - (len_e - r)) / (2.0 * r)).clamp(0.0, 0.5))
        } else if fd != NONE && s < self.blend_r(fd, de) {
            let r = self.blend_r(fd, de);
            let lf = g.elen[(fd >> 1) as usize];
            arc(lane_pt(fd, self.v.from_lane[i], lf - r, 0.0), lane_pt(de, lane, r, off), ((r + s) / (2.0 * r)).clamp(0.5, 1.0))
        } else {
            lane_pt(de, lane, s, off)
        };
        // the sideways slope of its path off its lane (m right per m ahead): a lane change's and a pull's
        let k = self.v.lat_k[i];
        // (moving across the lane, changing lane or pulling in: the heading turns by its path's sideways slope, the
        // tangent plus that much of its right (ty, -tx), so it faces the way it goes and its front wheels steer by it)
        let (tx, ty) = if k == 0.0 { (at.tx, at.ty) } else {
            let l = 1.0 / (1.0 + k * k).sqrt();
            ((at.tx + k * at.ty) * l, (at.ty - k * at.tx) * l)
        };
        self.v.x[i] = at.x;
        self.v.y[i] = at.y;
        self.v.fe[i] = tx;
        self.v.fn_[i] = ty;
        // (the height it had, while the road's profile is on its way)
        if !at.z.is_nan() {
            self.v.z[i] = at.z;
            self.v.slope[i] = at.slope;
        }
        // yaw about three's Y so that the model's +Z points along travel (X = east, Z = -north)
        self.v.h[i] = tx.atan2(-ty);
    }

    /// A vehicle at `s` along `de` in `lane`, if the cap has room. None when it would sit on another.
    fn spawn_at(&mut self, de: u32, s: f32, lane: u8, speed: f32, seed: u32) -> Option<usize> {
        let e = (de >> 1) as usize;
        let (cls, fl) = (self.g.ecls[e], self.g.eflags[e]);
        // the mix by road: trotros, taxis and trucks on the through roads, cars and motorbikes everywhere
        let r = unit(hash32(seed ^ 0x51ED));
        let major = cls <= 9;
        let (kind, taxi) = if r < 0.20 { (if hash32(seed) & 1 == 0 { M_SEDAN } else { M_HATCH }, true) }
            else if r < (if major { 0.37 } else { 0.27 }) { (M_TROTRO, false) }
            else if r < 0.47 { (M_MOTO, false) }
            else if r < 0.62 { (M_SEDAN, false) }
            else if r < 0.73 { (M_HATCH, false) }
            else if r < 0.87 { (M_SUV, false) }
            else if r < 0.95 { (M_PICKUP, false) }
            else if major && r < 0.985 { (M_TRUCK, false) }
            else if major && cls <= 4 { (M_BUS, false) }
            else { (M_SUV, false) };
        let len = self.model_len[kind as usize];
        // room: nobody within a length and a half either way in this lane
        let mut j = self.de_tail[de as usize];
        let mut guard = 0;
        while j != NONE && guard < 64 {
            let ju = j as usize;
            if self.v.lane[ju] == lane && (self.v.s[ju] - s).abs() < (len + self.v.len[ju]) * 0.5 + 6.0 {
                return None;
            }
            j = self.v.ahead[ju];
            guard += 1;
        }
        // nor where anybody of another lane or road is (a queue across a junction, a turn in progress): by the grid of
        // where vehicles were at the last step
        self.g.squeeze_make(e);
        let p = self.g.at_lane(de, s, self.g.lane_at(de, lane, s));
        let n = self.vg_n as isize;
        let (pi, pj) = (((p.x - self.vg_x0) / VCELL).floor() as isize, ((p.y - self.vg_y0) / VCELL).floor() as isize);
        if pi >= 0 && pj >= 0 && pi < n && pj < n {
            let (half, hw) = (len * 0.5, self.model_wid[kind as usize] * 0.5);
            for cj in (pj - 1).max(0)..=(pj + 1).min(n - 1) {
                for ci in (pi - 1).max(0)..=(pi + 1).min(n - 1) {
                    let c = (cj * n + ci) as usize;
                    for q in self.vg_start[c] as usize..self.vg_start[c + 1] as usize {
                        let j = self.vg_items[q] as usize;
                        if !self.v.alive[j] {
                            continue;
                        }
                        let (dx, dy) = (self.v.x[j] - p.x, self.v.y[j] - p.y);
                        let (fj, gj) = (self.v.fe[j], self.v.fn_[j]);
                        let (cs, sn) = ((p.tx * fj + p.ty * gj).abs(), (p.tx * gj - p.ty * fj).abs());
                        let (hl, hwj) = (self.v.len[j] * 0.5, self.v.wid[j] * 0.5);
                        if (dx * p.tx + dy * p.ty).abs() < half + cs * hl + sn * hwj + 2.5 && (dx * p.ty - dy * p.tx).abs() < hw + sn * hl + cs * hwj + 0.4 {
                            return None;
                        }
                    }
                }
            }
        }
        let i = self.v.alloc()?;
        let h2 = hash32(seed ^ 0xA5A5_1234);
        let v = &mut self.v;
        v.alive[i] = true;
        v.n += 1;
        v.de[i] = de;
        v.from_de[i] = NONE;
        v.s[i] = s;
        v.v[i] = speed;
        v.lane[i] = lane;
        v.from_lane[i] = lane;
        v.kind[i] = kind;
        v.flags[i] = if taxi { VF_TAXI } else { 0 };
        v.len[i] = len;
        v.wid[i] = self.model_wid[kind as usize];
        v.pace[i] = 0.82 + 0.3 * unit(h2) + if kind == M_MOTO { 0.08 } else if kind == M_TRUCK || kind == M_BUS { -0.12 } else { 0.0 };
        v.col[i] = pack_hex(match kind {
            M_TROTRO => TROTRO[(h2 >> 8) as usize % TROTRO.len()],
            M_TRUCK | M_BUS => TRUCK[(h2 >> 8) as usize % TRUCK.len()],
            M_MOTO => MOTO[(h2 >> 8) as usize % MOTO.len()],
            _ => PAINT[(h2 >> 8) as usize % PAINT.len()],
        });
        v.seed[i] = seed;
        v.born[i] = self.t;
        v.honk_t[i] = self.t + 4.0;
        v.still[i] = 0.0;
        v.shift[i] = 0.0;
        v.pull[i] = 0.0;
        v.lc0[i] = 0.0;
        v.lc_p[i] = 1.0;
        v.lc_from[i] = NO_LANE;
        v.pull_k[i] = 0.0;
        v.lat_k[i] = 0.0;
        v.dwell[i] = 0.0;
        v.spin[i] = unit(h2 >> 4) * core::f32::consts::TAU;
        v.steer[i] = 0.0;
        v.jam[i] = 0.0;
        v.side[i] = 0;
        v.pushed[i] = false;
        let _ = fl;
        self.link_sorted(i);
        self.choose_next(i);
        self.place(i);
        let v = &mut self.v;
        v.ox[i] = v.x[i];
        v.oy[i] = v.y[i];
        v.oz[i] = v.z[i];
        v.oh[i] = v.h[i];
        Some(i)
    }

    /// Keep the roads within the radius stocked: each direction of each road section has a number of vehicles it
    /// should carry (class, lanes, length in range, time of day); those short of it get one, out of sight.
    pub(crate) fn spawn_vehicles(&mut self) {
        if self.v.n >= self.cfg.veh_cap {
            return;
        }
        let r = self.cfg.veh_radius;
        let (cx, cy) = (self.cam.x + self.cam.vx * 1.5, self.cam.y + self.cam.vy * 1.5);
        self.scan = self.scan.wrapping_add(1);
        let scan = self.scan;
        let warm = self.warm > 0.0;
        let mut budget = if warm { 90 } else { 10 };
        let time_f = if self.cam.night > 0.5 { 0.45 } else { 1.0 };
        let near2 = (r * 0.42).min(260.0).powi(2);
        let (i0, i1, j0, j1) = (self.g.grid.col(cx - r), self.g.grid.col(cx + r), self.g.grid.row(cy - r), self.g.grid.row(cy + r));
        // start at a different cell each scan, so the budget is not always spent in the same corner
        let (nw, nh) = (i1 - i0 + 1, j1 - j0 + 1);
        let off = hash32(scan) as usize;
        for cj in 0..nh {
            for ci in 0..nw {
                let (i, j) = (i0 + (ci + off) % nw, j0 + (cj + (off >> 8)) % nh);
                let (c0, c1) = (self.g.grid.start[j * self.g.grid.w + i] as usize, self.g.grid.start[j * self.g.grid.w + i + 1] as usize);
                for q in c0..c1 {
                    let e = self.g.grid.items[q] as usize;
                    if self.e_stamp[e] == scan {
                        continue;
                    }
                    self.e_stamp[e] = scan;
                    let (cls, fl) = (self.g.ecls[e], self.g.eflags[e]);
                    let len = self.g.elen[e];
                    if cls > 13 {
                        continue;
                    }
                    if !self.g.has_profile(e) {
                        self.g.want(e); // no vehicle before the road's heights are known (short and dead-end roads too: they are driven and walked onto)
                        continue;
                    }
                    if fl & F_STUB != 0 || len < 9.0 {
                        continue;
                    }
                    // how much of it is in range, by four samples; one of them is where a vehicle would go
                    let hs = hash32(e as u32 ^ scan.wrapping_mul(0x85EB_CA6B));
                    let mut inside = 0u32;
                    let mut at_u = -1.0f32;
                    for k in 0..4u32 {
                        let u = (k as f32 + unit(hash32(hs ^ k))) * 0.25 * len;
                        let a = self.g.at(e, u);
                        let d2 = (a.x - cx).powi(2) + (a.y - cy).powi(2);
                        if d2 < r * r {
                            inside += 1;
                            let seen = d2 < near2 || (d2 < (r * 0.8).powi(2) && self.cam.sees(a.x, a.y, a.z, 6.0));
                            if (warm && d2 > 2500.0 || !warm && !seen) && (at_u < 0.0 || hash32(hs ^ k) & 1 == 0) {
                                at_u = u;
                            }
                        }
                    }
                    if inside == 0 || at_u < 0.0 {
                        continue;
                    }
                    // how busy this part of the city's roads is (the activity map): a market street carries three
                    // times a suburb's traffic on the same class of road
                    let here = self.g.at(e, at_u);
                    let busy = self.g.activity(here.x, here.y).1;
                    for d in 0..2u32 {
                        let de = e as u32 * 2 + d;
                        let lanes = self.g.lanes(de);
                        if lanes == 0 {
                            continue;
                        }
                        let want = road_density(cls, fl) * busy * time_f * lanes as f32 * len * 0.001 * inside as f32 * 0.25;
                        let target = (want + unit(hash32(de ^ 0x9E37_79B9))) as u16;
                        if self.de_n[de as usize] >= target {
                            continue;
                        }
                        // (not in the last metres before a junction: it would arrive in the cross traffic before either had seen the other)
                        let s = (if d == 0 { at_u } else { len - at_u }).clamp(4.0, (len - 24.0).max(len * 0.45));
                        let lane = (hash32(hs ^ d ^ 0x77) % lanes as u32) as u8;
                        let speed = road_speed(cls, fl) * 0.7;
                        if self.spawn_at(de, s, lane, speed, hash32(hs ^ de)).is_some() {
                            budget -= 1;
                            if budget == 0 || self.v.n >= self.cfg.veh_cap {
                                return;
                            }
                        }
                    }
                }
            }
        }
    }

    pub(crate) fn step_vehicles(&mut self) {
        let dt = STEP;
        let now = self.t;
        let far2 = (self.cfg.veh_radius * 1.18).powi(2);
        let (cx, cy) = (self.cam.x + self.cam.vx * 1.5, self.cam.y + self.cam.vy * 1.5);
        self.build_vgrid();
        for i in 0..self.v.hi {
            if !self.v.alive[i] {
                continue;
            }
            if (self.v.x[i] - cx).powi(2) + (self.v.y[i] - cy).powi(2) > far2 {
                self.remove_vehicle(i);
                continue;
            }
            let de = self.v.de[i];
            let e = (de >> 1) as usize;
            let d = (de & 1) as usize;
            // (its roads' squeezes, should the arena have started again)
            self.g.squeeze_make(e);
            if self.v.next_de[i] != NONE {
                self.g.squeeze_make((self.v.next_de[i] >> 1) as usize);
            }
            let (cls, fl) = (self.g.ecls[e], self.g.eflags[e]);
            let len_e = self.g.elen[e];
            let (s, vel, half, kind) = (self.v.s[i], self.v.v[i], self.v.len[i] * 0.5, self.v.kind[i]);
            let front = s + half;
            let dist_end = len_e - s;
            let nd = self.v.next_de[i];
            let mut v0 = road_speed(cls, fl) * self.v.pace[i];
            if nd != NONE {
                let ab = self.v.bend[i].abs();
                if ab > 0.45 && dist_end < 40.0 {
                    let vt = 7.5 - 4.0 * ((ab - 0.45) / 1.3).min(1.0);
                    v0 = v0.min(vt + dist_end * 0.22);
                }
                // not faster than the road it is about to join
                let ne = (nd >> 1) as usize;
                if dist_end < 30.0 {
                    v0 = v0.min(road_speed(self.g.ecls[ne], self.g.eflags[ne]) * self.v.pace[i] + dist_end * 0.25);
                }
            }
            let amax = if kind == M_MOTO { 2.6 } else if kind == M_TRUCK || kind == M_BUS { 1.0 } else if kind == M_TROTRO { 1.5 } else { 1.9 };
            let bcomf = 2.6f32;
            let headway = if kind == M_MOTO { 0.8 } else { 1.15 };
            let ratio = vel / v0.max(0.5);
            let free = (amax * (1.0 - ratio * ratio * ratio * ratio)).max(-bcomf * 1.4);
            let mut acc = free;
            let mut cause = C_FREE;
            let mut person = NONE;
            // an obstacle `gap` metres ahead of the front bumper, closing at `dv`
            let hold = |gap: f32, dv: f32, s0: f32, c: u8, acc: &mut f32, cause: &mut u8| {
                let want = s0 + (vel * headway + vel * dv / (2.0 * (amax * bcomf).sqrt())).max(0.0);
                let q = want / gap.max(0.15);
                let a = free.min(amax) - amax * q * q;
                if a < *acc {
                    *acc = a;
                    *cause = c;
                }
            };
            // ---- the vehicle ahead in this lane, on this edge or the next
            let lane = self.v.lane[i];
            let mut j = self.v.ahead[i];
            let mut guard = 0;
            let mut led = false;
            // the vehicle it is held by, if any: a queue is only stuck when its head is
            let mut lead = NONE;
            let jam = self.v.jam[i];
            // (where a squeeze presses this road's lanes into one file, whoever is ahead is in the way, whatever its lane)
            let sq_here = self.g.esq[e] < NO_SQ;
            // (one changing lane is in both while it is still half in the one it left: those behind in that lane keep
            // behind it, and it keeps behind the one ahead there)
            let from = if self.v.lc_p[i] < 1.0 && self.v.shift[i].abs() > STRADDLE { self.v.lc_from[i] } else { NO_LANE };
            while j != NONE && guard < 12 {
                let ju = j as usize;
                let straddles = self.v.lc_p[ju] < 1.0 && self.v.lc_from[ju] == lane && self.v.shift[ju].abs() > STRADDLE;
                if self.v.lane[ju] == lane || self.v.lane[ju] == from || straddles || (sq_here && self.g.lane_gap(de, self.v.s[ju]) < TIGHT) {
                    let before = acc;
                    hold(self.v.s[ju] - self.v.len[ju] * 0.5 - front, vel - self.v.v[ju], 1.8, C_CAR, &mut acc, &mut cause);
                    if acc < before { lead = j }
                    led = true;
                    break;
                }
                // one of another lane that is ahead (or level) and will take the same lane of the same road beyond the
                // junction: two lanes into one. It goes first: behind it once there is room, and until then eased
                // back off its flank (not braked for as for a wall)
                if nd != NONE && dist_end < 40.0 && self.v.next_de[ju] == nd && self.v.next_lane[ju] == self.v.next_lane[i] {
                    let gap = self.v.s[ju] - self.v.len[ju] * 0.5 - front;
                    let before = acc;
                    if gap < 1.5 && dist_end > 14.0 {
                        let a = (((self.v.v[ju] - 2.0).max(0.0) - vel) * 1.2).max(-4.0);
                        if a < acc {
                            acc = a;
                            cause = C_CAR;
                        }
                    } else {
                        hold(gap, vel - self.v.v[ju], 1.8, C_CAR, &mut acc, &mut cause);
                    }
                    if acc < before { lead = j }
                }
                j = self.v.ahead[ju];
                guard += 1;
            }
            // (and whether there is room for it beyond the junction: it does not enter a box it cannot leave)
            let mut box_full = false;
            if nd != NONE && dist_end < 90.0 {
                let nl = self.v.next_lane[i];
                let mut j = self.de_tail[nd as usize];
                let mut guard = 0;
                while j != NONE && guard < 12 {
                    let ju = j as usize;
                    if (self.v.lane[ju] == nl || (self.g.esq[(nd >> 1) as usize] < NO_SQ && self.g.lane_gap(nd, self.v.s[ju]) < TIGHT)) && ju != i {
                        let room = self.v.s[ju] - self.v.len[ju] * 0.5;
                        box_full = room < half * 2.0 + 2.0 && self.v.v[ju] < 1.5;
                        if !led {
                            let before = acc;
                            hold(dist_end + room - half, vel - self.v.v[ju], 1.8, C_CAR, &mut acc, &mut cause);
                            if acc < before { lead = j }
                        }
                        break;
                    }
                    j = self.v.ahead[ju];
                    guard += 1;
                }
            }
            // ---- the signal at the end of this edge
            let sig = self.g.esig[e][d];
            let mut signalled = false;
            if sig != NO_SIG {
                let line = self.g.esigs[e][d];
                signalled = true;
                if front < line - 0.3 {
                    let (asp, _) = self.g.aspect(sig, self.sig_t);
                    let dist = line - 0.8 - front;
                    // red: stop. Amber: stop if that takes no more than firm braking
                    if asp == 0 || (asp == 1 && vel * vel / (2.0 * 3.2) < dist) || box_full {
                        hold(dist, vel, 0.6, C_SIGNAL, &mut acc, &mut cause);
                    }
                }
            }
            // ---- where roads meet without signals: the main road first, then whoever was there first
            let ctl = self.g.de_ctl[de as usize];
            if ctl & 1 != 0 && !signalled {
                let n = self.g.end_node(de) as usize;
                let dstop = len_e - self.g.nrad[n].min(len_e * 0.5) - front;
                // (the main road says when it will be there from six seconds off: a side road needs about that to get across)
                let look = if ctl & 2 == 0 { 16.0 + vel * 6.0 } else { 14.0 + vel * 3.2 };
                if dstop < look && dstop > -2.5 {
                    let live = self.n_res_until[n] > now;
                    let holder = self.n_res_de[n];
                    let mine = live && holder == de;
                    let through = dist_end.max(0.0) + self.g.nrad[n] + half * 2.0;
                    if ctl & 2 == 0 {
                        // the priority road: say when it will be there; brake only for someone already crossing
                        let eta = dstop.max(0.0) / vel.max(1.0);
                        if self.n_prio_step[n] != self.step_no || eta < self.n_prio_eta[n] {
                            self.n_prio_eta[n] = eta;
                            self.n_prio_step[n] = self.step_no;
                        }
                        if live && !mine && holder != NONE && self.g.de_ctl[holder as usize] & 2 != 0 && dstop > 1.0 {
                            hold(dstop, vel, 0.8, C_GIVE_WAY, &mut acc, &mut cause);
                        }
                        // and does not drive into a junction it cannot leave: a queue stops short of the side road's
                        // mouth and the gap in the median, so that what turns there is not driven through
                        if box_full && dstop > 0.5 {
                            hold(dstop, vel, 0.8, C_CAR, &mut acc, &mut cause);
                        }
                    } else {
                        let fresh = self.step_no.wrapping_sub(self.n_prio_step[n]) <= 1;
                        let clear = !fresh || self.n_prio_eta[n] > 2.8 + through / 6.0;
                        let patient = jam < 14.0;
                        // (across the line with the junction its own, it goes through with it: the main road brakes for
                        // whoever is crossing)
                        let go = (!live || mine) && (clear || !patient || (mine && dstop < 0.5)) && !(box_full && dstop > 0.5);
                        if go {
                            if dstop < 7.0 + vel * 1.2 {
                                self.n_res_de[n] = de;
                                self.n_res_until[n] = now + through / vel.max(2.5) + 0.4;
                            }
                        } else {
                            hold(dstop.max(0.0), vel, 0.8, C_GIVE_WAY, &mut acc, &mut cause);
                        }
                    }
                }
            }
            // (and at the junction after this one, where the road between is short: approaches are cut into pieces of
            // ten or twenty metres by side roads and the gaps in a median, and a side road there that heard of the main
            // road's traffic only once it was on the last piece pulled out in front of it)
            if nd != NONE && dist_end < 60.0 {
                let c2 = self.g.de_ctl[nd as usize];
                let ne = (nd >> 1) as usize;
                if c2 & 1 != 0 && c2 & 2 == 0 && self.g.esig[ne][(nd & 1) as usize] == NO_SIG {
                    let n2 = self.g.end_node(nd) as usize;
                    let l2 = self.g.elen[ne];
                    let d2 = dist_end + l2 - self.g.nrad[n2].min(l2 * 0.5) - half;
                    if d2 < 16.0 + vel * 6.0 {
                        let eta = d2.max(0.0) / vel.max(1.0);
                        if self.n_prio_step[n2] != self.step_no || eta < self.n_prio_eta[n2] {
                            self.n_prio_eta[n2] = eta;
                            self.n_prio_step[n2] = self.step_no;
                        }
                    }
                }
            }
            // ---- a left turn waits for the traffic coming the other way
            let opp = self.v.opp[i];
            if opp != NONE && jam < 10.0 {
                let n = self.g.end_node(de) as usize;
                let dstop = len_e - self.g.nrad[n].min(len_e * 0.5) - front;
                let h = self.de_head[opp as usize];
                if h != NONE && dstop < 12.0 + vel * 2.5 && dstop > -1.0 {
                    let hu = h as usize;
                    let away = self.g.elen[(opp >> 1) as usize] - self.v.s[hu];
                    if self.v.v[hu] > 1.5 && away < 70.0 && away / self.v.v[hu] < 3.8 {
                        hold(dstop.max(0.0), vel, 0.8, C_GIVE_WAY, &mut acc, &mut cause);
                    }
                }
            }
            // ---- anything else in its way: a vehicle of another road standing or crossing in front (inside a wide
            // junction, at a merge), and at a junction's turns one of this road or the next: there lanes cross (a
            // left turn from the kerb lane, a right from the middle), come together, and the one ahead may have come in
            // from another road and lie across the way, where distance along the lane says nothing. Of two in each
            // other's way the one in the lower slot goes.
            // Getting nowhere for 9 s it stops giving room and only keeps from touching (it creeps through what gap
            // there is); after 40 s in view, as the last resort, it goes regardless (out of view it has been taken away)
            let pushing = jam >= 40.0;
            self.v.pushed[i] = pushing;
            if !pushing {
                let contact = jam >= 9.0;
                let (fe, fnn) = (self.v.fe[i], self.v.fn_[i]);
                let reach = if contact { half + 1.0 } else { half + 3.0 + vel * 1.1 };
                let (margin, s0) = if contact { (0.2, 0.3) } else { (0.4, 0.8) };
                let n = self.vg_n as isize;
                let pi = ((self.v.x[i] + fe * reach * 0.6 - self.vg_x0) / VCELL) as isize;
                let pj = ((self.v.y[i] + fnn * reach * 0.6 - self.vg_y0) / VCELL) as isize;
                for cj in (pj - 1).max(0)..=(pj + 1).min(n - 1) {
                    for ci in (pi - 1).max(0)..=(pi + 1).min(n - 1) {
                        let c = (cj * n + ci) as usize;
                        for q in self.vg_start[c] as usize..self.vg_start[c + 1] as usize {
                            let j = self.vg_items[q] as usize;
                            let dej = self.v.de[j];
                            if j == i || !self.v.alive[j] {
                                continue;
                            }
                            let (sj, hlj) = (self.v.s[j], self.v.len[j] * 0.5);
                            if dej == de {
                                // this road: only where its lanes turn (the last metres before the junction)
                                if dist_end > ARC && len_e - sj > ARC {
                                    continue;
                                }
                            } else if dej == de ^ 1 {
                                // the other way on this road: only one turning out of the junction this one is turning
                                // into, or into the one it has just left
                                if !((dist_end < ARC && sj < ARC + hlj) || (s < ARC + half && len_e - sj < ARC)) {
                                    continue;
                                }
                            } else if dej == nd && sj > ARC + hlj {
                                continue; // the road beyond: only one still turning into it
                            }
                            // one of another road bound for the same lane of the same road beyond: whoever is nearer
                            // the junction goes first, and the other falls in behind it, by how much further it has to go
                            if dej != de && nd != NONE && self.v.next_de[j] == nd && self.v.next_lane[j] == self.v.next_lane[i] && dist_end < 40.0 {
                                let dj_end = self.g.elen[(dej >> 1) as usize] - sj;
                                if dj_end < 40.0 && (dj_end < dist_end || (dj_end == dist_end && j < i)) {
                                    hold((dist_end - dj_end - half - hlj).max(0.15), vel - self.v.v[j], 1.8, C_CAR, &mut acc, &mut cause);
                                }
                            }
                            let (dx, dy) = (self.v.x[j] - self.v.x[i], self.v.y[j] - self.v.y[i]);
                            let along = dx * fe + dy * fnn;
                            if along < 0.5 || along > reach + hlj {
                                continue;
                            }
                            // the other's box, seen along and across this one's heading
                            let (fj, gj) = (self.v.fe[j], self.v.fn_[j]);
                            let (cs, sn) = ((fe * fj + fnn * gj).abs(), (fe * gj - fnn * fj).abs());
                            let (hl, hw) = (hlj, self.v.wid[j] * 0.5);
                            let lat = dx * fnn - dy * fe;
                            if lat.abs() > self.v.wid[i] * 0.5 + sn * hl + cs * hw + margin * 0.6 {
                                continue;
                            }
                            let gap = along - half - cs * hl - sn * hw;
                            if i < j && !contact {
                                // both in each other's way: this one (the lower slot) goes. Not into the other, though:
                                // it gives no room, but it does not touch (it used to go regardless, and through it)
                                let (aj, lj) = (-(dx * fj + dy * gj), -(dx * gj - dy * fj));
                                if aj > 0.5 && aj < hl + 3.0 + self.v.v[j] * 1.1 + half && lj.abs() < hw + sn * half + cs * self.v.wid[i] * 0.5 + 0.25 {
                                    if gap < 1.2 + vel * 0.5 && lat.abs() < self.v.wid[i] * 0.5 + sn * hl + cs * hw + 0.1 {
                                        hold(gap - 0.2, vel, 0.3, C_GIVE_WAY, &mut acc, &mut cause);
                                    }
                                    continue;
                                }
                            }
                            hold(gap - margin, vel, s0, C_GIVE_WAY, &mut acc, &mut cause);
                        }
                    }
                }
            }
            // ---- a trotro pulling in at a stop, waiting there, and off again
            let mut pulling = false;
            if self.v.halt[i] >= 0.0 {
                let gap = self.v.halt[i] - front;
                if self.v.dwell[i] > 0.0 {
                    self.v.dwell[i] -= dt;
                    pulling = true;
                    hold(0.1, vel, 0.3, C_DWELL, &mut acc, &mut cause);
                    if self.v.dwell[i] <= 0.0 {
                        self.v.halt[i] = -1.0;
                    }
                } else if gap < -3.0 {
                    self.v.halt[i] = -1.0;
                } else {
                    pulling = gap < 34.0;
                    hold(gap.max(0.0), vel, 0.3, C_DWELL, &mut acc, &mut cause);
                    if gap < 1.5 && vel < 0.5 {
                        self.v.dwell[i] = 6.0 + 9.0 * self.rng.f();
                        self.stop_exchange(e, self.v.halt_k[i] as usize);
                    }
                }
            }
            let lw = self.g.lane_w(e);
            let kerb = if pulling { (lw * 0.5 - self.v.wid[i] * 0.5 - 0.25).max(0.0) + self.g.esh[e] * 0.6 } else { 0.0 };
            // ---- moving across the road goes by the distance driven, not the time (standing, it does not slide), on a
            // smooth curve whose slope turns its heading (place) and so its front wheels
            let ds = vel * dt;
            // the pull to the kerb and back: its slope turned towards what closes the gap in about 5 m, by at most
            // 0.03 a metre, never steeper than 0.12 (7 degrees)
            let want = ((kerb - self.v.pull[i]) * 0.2).clamp(-0.12, 0.12);
            self.v.pull_k[i] += (want - self.v.pull_k[i]).clamp(-0.03 * ds, 0.03 * ds);
            self.v.pull[i] += self.v.pull_k[i] * ds;
            // what is left of a lane change: the minimum-jerk curve, s(p) = 10p^3 - 15p^4 + 6p^5, over its length
            let mut lc_k = 0.0;
            if self.v.lc_p[i] < 1.0 {
                let p = (self.v.lc_p[i] + ds / self.v.lc_len[i]).min(1.0);
                self.v.lc_p[i] = p;
                self.v.shift[i] = self.v.lc0[i] * (1.0 - p * p * p * (10.0 + p * (6.0 * p - 15.0)));
                lc_k = -self.v.lc0[i] * 30.0 * p * p * (1.0 - p) * (1.0 - p) / self.v.lc_len[i];
                if p >= 1.0 {
                    self.v.shift[i] = 0.0;
                    self.v.lc_from[i] = NO_LANE;
                }
            }
            self.v.lat_k[i] = lc_k + self.v.pull_k[i];
            // ---- changing lane (every 0.6 s): into the lane for the turn ahead (the middle for a left, the kerb for a
            // right: from the wrong one it turns across whoever is beside it); else out to pass a slow one, and back
            // towards the kerb when the way is clear
            let lanes_here = self.g.lanes(de);
            let side = self.v.side[i];
            let turn_lane: i32 = if nd == NONE || dist_end > 160.0 || side == 0 { -1 } else if side > 0 { 0 } else { lanes_here as i32 - 1 };
            let mut for_turn = turn_lane >= 0 && turn_lane != lane as i32;
            // not in lane by the time the turn begins: it goes straight on, as drivers do (turning from the wrong lane
            // it cut across whoever was beside it). Where there is no way straight on it turns all the same
            if for_turn && dist_end <= ARC + 2.0 && dist_end > 2.0 && self.go_straight(i) {
                for_turn = false;
            }
            let nd = self.v.next_de[i];
            if lanes_here >= 2 && (self.step_no as usize + i) % 12 == 0 && self.v.shift[i].abs() < 0.3 && s > 12.0 && self.v.halt[i] < 0.0
                && (dist_end > 45.0 || (for_turn && dist_end > ARC + 2.0))
            {
                let slow = lead != NONE && cause == C_CAR && self.v.v[lead as usize] < v0 * 0.65 && vel < v0 * 0.85;
                let dir: i32 = if for_turn { if turn_lane < lane as i32 { -1 } else { 1 } }
                    else if turn_lane >= 0 { 0 }                    // in its lane for the turn: it stays there
                    else if slow { if lane > 0 { -1 } else { 1 } } else if lane + 1 < lanes_here && self.rng.f() < 0.2 { 1 } else { 0 };
                let tl = lane as i32 + dir;
                if dir != 0 && tl >= 0 && (tl as u8) < lanes_here {
                    let tl = tl as u8;
                    let (mut ga, mut va, mut gb, mut vb) = (1e9f32, 99.0f32, 1e9f32, 0.0f32);
                    let (mut j, mut guard) = (self.v.ahead[i], 0);
                    while j != NONE && guard < 10 {
                        let ju = j as usize;
                        if self.v.lane[ju] == tl {
                            ga = self.v.s[ju] - self.v.len[ju] * 0.5 - front;
                            va = self.v.v[ju];
                            break;
                        }
                        j = self.v.ahead[ju];
                        guard += 1;
                    }
                    let (mut j, mut guard) = (self.v.behind[i], 0);
                    while j != NONE && guard < 10 {
                        let ju = j as usize;
                        if self.v.lane[ju] == tl {
                            gb = s - half - self.v.s[ju] - self.v.len[ju] * 0.5;
                            vb = self.v.v[ju];
                            break;
                        }
                        j = self.v.behind[ju];
                        guard += 1;
                    }
                    // (for a turn any gap that takes it will do; to pass, only one worth having)
                    let better = if for_turn { true } else if slow { va > self.v.v[lead as usize] + 1.0 || ga > 35.0 } else { ga > 45.0 };
                    let (need_a, need_b) = if for_turn { (2.5 + vel * 0.5, 2.5 + vb * 0.6) } else { (5.0 + vel * 0.9, 4.0 + vb * 0.9) };
                    if better && ga > need_a && gb > need_b {
                        let old = self.g.lane_at(de, lane, s);
                        self.v.lane[i] = tl;
                        self.v.shift[i] += old - self.g.lane_at(de, tl, s);
                        // over 18 m at a crawl to 55 m at speed (19 to 6 degrees off the lane at most, across a 3.3 m
                        // lane), done before the turn's arc
                        self.v.lc0[i] = self.v.shift[i];
                        self.v.lc_p[i] = 0.0;
                        self.v.lc_len[i] = (10.0 + 2.4 * vel).clamp(18.0, 55.0).min((dist_end - ARC - 2.0).max(10.0));
                        self.v.lc_from[i] = lane;
                        // going straight on, it comes out beyond the junction in the lane it is in now (left as it
                        // was, its turn there ran across the lane it had just left)
                        if nd != NONE && side == 0 {
                            self.v.next_lane[i] = Self::lane_beyond(tl, lanes_here, self.g.lanes(nd));
                        }
                    }
                }
            }
            // ---- people (and dogs) crossing this edge, or the next
            let lane = self.v.lane[i];
            let right = self.g.lane_at(de, lane, s) + self.v.shift[i] + self.v.pull[i];
            let clear = self.v.wid[i] * 0.5 + 0.75;
            let look = 10.0 + vel * 2.6 + vel * vel / (2.0 * 3.0);
            for hop in 0..2 {
                let (ce, cd, base, lr) = if hop == 0 { (e, d, -front, right) } else {
                    if nd == NONE || dist_end > look { break }
                    ((nd >> 1) as usize, (nd & 1) as usize, dist_end - half, self.g.lane_at(nd, self.v.next_lane[i], 0.0))
                };
                let cl = self.g.elen[ce];
                let mut k = self.e_cross[ce];
                while k != NONE {
                    let ku = k as usize;
                    let (ps, pq, pv) = (self.p.cs[ku], self.p.cq[ku], self.p.cvq[ku]);
                    // along and to the right of this direction of travel
                    let (along, lat, lv) = if cd == 0 { (ps, -pq, -pv) } else { (cl - ps, pq, pv) };
                    let gap = base + along;
                    if gap > -0.5 && gap < look {
                        let rel = lat - lr;
                        if rel.abs() < clear || (rel * lv < 0.0 && rel.abs() < clear + lv.abs() * 2.2) {
                            let before = acc;
                            hold(gap - 1.6, vel, 0.6, C_PERSON, &mut acc, &mut cause);
                            if acc < before {
                                person = k;
                            }
                        }
                    }
                    k = self.p.cnext[ku];
                }
            }
            // ---- move
            let acc = acc.clamp(-8.5, amax);
            self.v.why[i] = cause;
            let nv = (vel + acc * dt).max(0.0);
            let ns = s + (vel + nv) * 0.5 * dt;
            self.v.v[i] = nv;
            if acc < -1.2 || (nv < 0.3 && cause != C_FREE) {
                self.v.flags[i] |= VF_BRAKE
            } else if acc > -0.3 {
                self.v.flags[i] &= !VF_BRAKE
            }
            // standing where it should not have to: not at a red light, and not in a queue whose head is at one
            let held = nv < 0.25 && match cause {
                C_SIGNAL | C_FREE | C_DWELL => false,
                C_CAR => lead != NONE && self.v.still[lead as usize] > 0.0,
                _ => true,
            };
            self.v.still[i] = if held { self.v.still[i] + dt } else { 0.0 };
            self.v.jam[i] = if nv > 1.5 { 0.0 } else if held { jam + dt } else { jam };
            // the horn, rarely: someone made it brake hard, or stands in its way
            if cause == C_PERSON && person != NONE && now > self.v.honk_t[i] && now - self.last_honk > 2.5 {
                let hard = acc < -3.4 && vel > 3.5;
                let stuck = nv < 0.3 && self.v.still[i] > 2.2;
                if hard || stuck {
                    let jay = self.p.flags[person as usize] & crate::ped::PF_JAY != 0;
                    let chance = if hard { if jay { 0.5 } else { 0.12 } } else if jay { 0.3 } else { 0.05 };
                    self.v.honk_t[i] = now + 5.0 + 9.0 * self.rng.f();
                    if self.rng.f() < chance {
                        self.last_honk = now;
                        self.honk(i);
                    }
                }
            }
            if ns >= len_e {
                if nd == NONE {
                    self.remove_vehicle(i);
                    continue;
                }
                self.unlink(i);
                self.v.from_de[i] = de;
                self.v.from_lane[i] = lane;
                self.v.de[i] = nd;
                self.v.lane[i] = self.v.next_lane[i];
                self.v.s[i] = ns - len_e;
                self.v.shift[i] = 0.0;
                self.v.lc_p[i] = 1.0;
                self.v.lc_from[i] = NO_LANE;
                self.link(i);
                self.choose_next(i);
            } else {
                self.v.s[i] = ns;
            }
            self.resort(i);
            // a jam that will not clear, out of sight: take it away
            if self.v.jam[i] > 25.0 && !self.cam.sees(self.v.x[i], self.v.y[i], self.v.z[i], 5.0) {
                self.remove_vehicle(i);
                continue;
            }
            let h0 = self.v.h[i];
            self.place(i);
            // its wheels: turned by the way it has come, and the front pair steered as the heading turns (the angle
            // a wheelbase makes of the path's bend), eased so a kink in the lane does not flick them
            let ds = self.v.v[i] * dt;
            let k = self.v.kind[i] as usize;
            let v = &mut self.v;
            v.spin[i] += ds / self.model_wr[k];
            if v.spin[i] > 16.0 * core::f32::consts::TAU {
                v.spin[i] -= 16.0 * core::f32::consts::TAU;
            }
            if ds > 0.01 {
                let want = (turn(h0, v.h[i]) / ds * self.model_len[k] * 0.58).clamp(-0.5, 0.5);
                v.steer[i] += (want - v.steer[i]) * 0.3;
            }
        }
    }

    fn honk(&mut self, i: usize) {
        self.honks += 1;
        if self.n_events < 8 {
            let k = self.v.kind[i];
            let voice = if k == M_MOTO { 2.0 } else if k == M_TRUCK || k == M_BUS { 1.0 } else if k == M_TROTRO { 3.0 } else { 0.0 };
            self.events[self.n_events] = [self.v.x[i], self.v.y[i], self.v.z[i] + 1.0, voice];
            self.n_events += 1;
        }
    }
}
