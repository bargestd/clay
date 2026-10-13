//! Vehicles: lane following with the intelligent-driver model, signals, giving way where roads meet, braking for
//! people in the road, the horn, and keeping the roads round the camera stocked.

use crate::graph::{tier, At, F_PAVED, F_ROUNDABOUT, F_STUB, NO_SIG};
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
    /// a trotro's stop ahead: where its front is to halt along this edge (below 0 = none), which stop, the wait left
    pub halt: Vec<f32>,
    pub halt_k: Vec<u32>,
    pub dwell: Vec<f32>,
    /// turning left across them: the directed edge the oncoming traffic arrives on (NONE otherwise)
    pub opp: Vec<u32>,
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
            halt: vec![-1.0; cap], halt_k: u(), dwell: f(), opp: u(),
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
            let ln = self.g.lanes(pick).max(1);
            let lc = self.g.lanes(de).max(1);
            self.v.next_lane[i] = if pick_bend > 0.7 { 0 } else if pick_bend < -0.7 { ln - 1 } else {
                ((self.v.lane[i] as u32 * ln as u32 + lc as u32 / 2) / lc as u32).min(ln as u32 - 1) as u8
            };
        }
    }

    /// the vehicle's place and heading from its edge, distance and lane; an arc where it turns from one edge to the next
    fn place(&mut self, i: usize) {
        let g = &self.g;
        let (de, s, lane) = (self.v.de[i], self.v.s[i], self.v.lane[i]);
        let len_e = g.elen[(de >> 1) as usize];
        let right = g.lane_right(de, lane) + self.v.shift[i] + self.v.pull[i];
        let (nd, fd) = (self.v.next_de[i], self.v.from_de[i]);
        let arc = |p0: At, c0: At, c2: At, p2: At, t: f32| -> At {
            let (mx, my) = ((c0.x + c2.x) * 0.5, (c0.y + c2.y) * 0.5);
            let u = 1.0 - t;
            let x = u * u * p0.x + 2.0 * u * t * mx + t * t * p2.x;
            let y = u * u * p0.y + 2.0 * u * t * my + t * t * p2.y;
            let (dx, dy) = (u * (mx - p0.x) + t * (p2.x - mx), u * (my - p0.y) + t * (p2.y - my));
            let l = (dx * dx + dy * dy).sqrt().max(1e-4);
            At { x, y, z: p0.z + (p2.z - p0.z) * t, tx: dx / l, ty: dy / l, slope: p0.slope + (p2.slope - p0.slope) * t }
        };
        let at = if nd != NONE && s > len_e - self.blend_r(de, nd) {
            let r = self.blend_r(de, nd);
            let r2 = g.lane_right(nd, self.v.next_lane[i]);
            arc(g.at_lane(de, len_e - r, right), g.at_lane(de, len_e, right), g.at_lane(nd, 0.0, r2), g.at_lane(nd, r, r2),
                ((s - (len_e - r)) / (2.0 * r)).clamp(0.0, 0.5))
        } else if fd != NONE && s < self.blend_r(fd, de) {
            let r = self.blend_r(fd, de);
            let lf = g.elen[(fd >> 1) as usize];
            let r0 = g.lane_right(fd, self.v.from_lane[i]);
            arc(g.at_lane(fd, lf - r, r0), g.at_lane(fd, lf, r0), g.at_lane(de, 0.0, right), g.at_lane(de, r, right),
                ((r + s) / (2.0 * r)).clamp(0.5, 1.0))
        } else {
            g.at_lane(de, s, right)
        };
        self.v.x[i] = at.x;
        self.v.y[i] = at.y;
        self.v.fe[i] = at.tx;
        self.v.fn_[i] = at.ty;
        // (the height it had, while the road's profile is on its way)
        if !at.z.is_nan() {
            self.v.z[i] = at.z;
            self.v.slope[i] = at.slope;
        }
        // yaw about three's Y so that the model's +Z points along travel (X = east, Z = -north)
        self.v.h[i] = at.tx.atan2(-at.ty);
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
        v.dwell[i] = 0.0;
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
                        let s = (if d == 0 { at_u } else { len - at_u }).clamp(4.0, len - 4.0);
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
            while j != NONE && guard < 12 {
                let ju = j as usize;
                if self.v.lane[ju] == lane {
                    let before = acc;
                    hold(self.v.s[ju] - self.v.len[ju] * 0.5 - front, vel - self.v.v[ju], 1.8, C_CAR, &mut acc, &mut cause);
                    if acc < before { lead = j }
                    led = true;
                    break;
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
                    if self.v.lane[ju] == nl && ju != i {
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
                let look = 14.0 + vel * 3.2;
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
                    } else {
                        let fresh = self.step_no.wrapping_sub(self.n_prio_step[n]) <= 1;
                        let clear = !fresh || self.n_prio_eta[n] > 2.8 + through / 6.0;
                        let patient = self.v.still[i] < 14.0;
                        let go = (!live || mine) && (clear || !patient) && !(box_full && dstop > 0.5);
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
            // ---- a left turn waits for the traffic coming the other way
            let opp = self.v.opp[i];
            if opp != NONE && self.v.still[i] < 10.0 {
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
            // junction, at a merge). Of two in each other's way the one in the lower slot goes
            if self.v.still[i] < 9.0 {
                let (fe, fnn) = (self.v.fe[i], self.v.fn_[i]);
                let reach = half + 3.0 + vel * 1.1;
                let n = self.vg_n as isize;
                let pi = ((self.v.x[i] + fe * reach * 0.6 - self.vg_x0) / VCELL) as isize;
                let pj = ((self.v.y[i] + fnn * reach * 0.6 - self.vg_y0) / VCELL) as isize;
                for cj in (pj - 1).max(0)..=(pj + 1).min(n - 1) {
                    for ci in (pi - 1).max(0)..=(pi + 1).min(n - 1) {
                        let c = (cj * n + ci) as usize;
                        for q in self.vg_start[c] as usize..self.vg_start[c + 1] as usize {
                            let j = self.vg_items[q] as usize;
                            let dej = self.v.de[j];
                            if j == i || !self.v.alive[j] || dej == de || dej == nd || dej == de ^ 1 {
                                continue;
                            }
                            let (dx, dy) = (self.v.x[j] - self.v.x[i], self.v.y[j] - self.v.y[i]);
                            let along = dx * fe + dy * fnn;
                            if along < 0.5 || along > reach + self.v.len[j] * 0.5 {
                                continue;
                            }
                            // the other's box, seen along and across this one's heading
                            let (fj, gj) = (self.v.fe[j], self.v.fn_[j]);
                            let (cs, sn) = ((fe * fj + fnn * gj).abs(), (fe * gj - fnn * fj).abs());
                            let (hl, hw) = (self.v.len[j] * 0.5, self.v.wid[j] * 0.5);
                            let lat = dx * fnn - dy * fe;
                            if lat.abs() > self.v.wid[i] * 0.5 + sn * hl + cs * hw + 0.25 {
                                continue;
                            }
                            if i < j {
                                let (aj, lj) = (-(dx * fj + dy * gj), -(dx * gj - dy * fj));
                                if aj > 0.5 && aj < hl + 3.0 + self.v.v[j] * 1.1 + half && lj.abs() < hw + sn * half + cs * self.v.wid[i] * 0.5 + 0.25 {
                                    continue;
                                }
                            }
                            hold(along - half - cs * hl - sn * hw - 0.4, vel, 0.8, C_GIVE_WAY, &mut acc, &mut cause);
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
            self.v.pull[i] += (kerb - self.v.pull[i]).clamp(-0.9 * dt, 0.9 * dt);
            self.v.shift[i] -= self.v.shift[i].clamp(-1.3 * dt, 1.3 * dt);
            // ---- changing lane: out to pass a slow one, back towards the kerb when the way is clear (every 0.6 s)
            let lanes_here = self.g.lanes(de);
            if lanes_here >= 2 && (self.step_no as usize + i) % 12 == 0 && self.v.shift[i].abs() < 0.3 && dist_end > 45.0 && s > 12.0
                && self.v.halt[i] < 0.0
            {
                let slow = lead != NONE && cause == C_CAR && self.v.v[lead as usize] < v0 * 0.65 && vel < v0 * 0.85;
                let dir: i32 = if slow { if lane > 0 { -1 } else { 1 } } else if lane + 1 < lanes_here && self.rng.f() < 0.2 { 1 } else { 0 };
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
                    let better = if slow { va > self.v.v[lead as usize] + 1.0 || ga > 35.0 } else { ga > 45.0 };
                    if better && ga > 5.0 + vel * 0.9 && gb > 4.0 + vb * 0.9 {
                        let old = self.g.lane_right(de, lane);
                        self.v.lane[i] = tl;
                        self.v.shift[i] += old - self.g.lane_right(de, tl);
                    }
                }
            }
            // ---- people (and dogs) crossing this edge, or the next
            let lane = self.v.lane[i];
            let right = self.g.lane_right(de, lane) + self.v.shift[i] + self.v.pull[i];
            let clear = self.v.wid[i] * 0.5 + 0.75;
            let look = 10.0 + vel * 2.6 + vel * vel / (2.0 * 3.0);
            for hop in 0..2 {
                let (ce, cd, base, lr) = if hop == 0 { (e, d, -front, right) } else {
                    if nd == NONE || dist_end > look { break }
                    ((nd >> 1) as usize, (nd & 1) as usize, dist_end - half, self.g.lane_right(nd, self.v.next_lane[i]))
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
                self.link(i);
                self.choose_next(i);
            } else {
                self.v.s[i] = ns;
            }
            self.resort(i);
            // a jam that will not clear, out of sight: take it away
            if self.v.still[i] > 40.0 && !self.cam.sees(self.v.x[i], self.v.y[i], self.v.z[i], 5.0) {
                self.remove_vehicle(i);
                continue;
            }
            self.place(i);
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
