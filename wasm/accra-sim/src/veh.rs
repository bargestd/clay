//! Vehicles: lane following with the intelligent-driver model, signals, giving way where roads meet, braking for
//! people in the road, the horn, and keeping the roads round the camera stocked.

use crate::game::Round;
use crate::graph::{tier, At, F_PAVED, F_ROUNDABOUT, F_STUB, NO_SIG, NO_SQ, SIDEWALK_UP, TIGHT};
use crate::util::{hash32, pack_hex, turn, unit, NONE};
use crate::ped::S_CROSS;
use crate::{Sim, M_BUS, M_HATCH, M_MOTO, M_PICKUP, M_SEDAN, M_SUV, M_TROTRO, M_TRUCK, STEP};

/// vehicle flags (also the low bits of the state the shader gets)
pub const VF_BRAKE: u8 = 1;
pub const VF_TAXI: u8 = 2;

/// why a vehicle is holding back
pub(crate) const C_FREE: u8 = 0;
pub(crate) const C_CAR: u8 = 1;
pub(crate) const C_SIGNAL: u8 = 2;
pub(crate) const C_GIVE_WAY: u8 = 3;
pub(crate) const C_PERSON: u8 = 4;
/// a trotro at a stop: standing, and meant to be
pub(crate) const C_DWELL: u8 = 5;
/// waiting for room beyond the junction (a vehicle standing there): a rule more than a body in the way, the link of a
/// deadlock the breaker gives the go to first (mind.rs)
pub(crate) const C_BOX: u8 = 6;
/// cells of the grid vehicles are found through when one is in another's way off its own lane (m)
pub const VCELL: f32 = 12.0;
/// how far from a junction its turns reach along a road (the arcs' radius is 7 m at most), with a little to spare
const ARC: f32 = 9.0;
/// no lane (Vehicles::lc_from)
const NO_LANE: u8 = 255;
/// how far off a lane's middle one changing lanes still blocks that lane for those behind in it (m)
const STRADDLE: f32 = 0.8;
/// places along a vehicle's path ahead in the "in its way" test
const PATH_K: usize = 7;
/// where along the path ahead they are, as shares of its reach
const PATH_AT: [f32; PATH_K] = [0.06, 0.15, 0.28, 0.42, 0.6, 0.8, 1.0];

/// whether two boxes overlap (their sides separate them on no axis): centres, unit directions along each (east,
/// north), half lengths and half widths
#[allow(clippy::too_many_arguments)]
#[inline]
pub(crate) fn boxes_meet(ax: f32, ay: f32, af: f32, ag: f32, al: f32, aw: f32, bx: f32, by: f32, bf: f32, bg: f32, bl: f32, bw: f32) -> bool {
    let (dx, dy) = (bx - ax, by - ay);
    for (ux, uy) in [(af, ag), (-ag, af), (bf, bg), (-bg, bf)] {
        let ra = (af * ux + ag * uy).abs() * al + (af * uy - ag * ux).abs() * aw;
        let rb = (bf * ux + bg * uy).abs() * bl + (bf * uy - bg * ux).abs() * bw;
        if (dx * ux + dy * uy).abs() > ra + rb {
            return false;
        }
    }
    true
}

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
    /// the model drawn for it (its kind is its role: src/npc/layout.ts MODELS)
    pub model: Vec<u8>,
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
    /// what it last held back for (the checks read it), and the vehicle that held it back if one did (NONE)
    pub why: Vec<u8>,
    pub by: Vec<u32>,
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
    /// how far it has moved over in its lane (m right; left below 0) to pass someone walking on the road, and that
    /// move's slope, turned as the pull's is
    pub dodge: Vec<f32>,
    pub dodge_k: Vec<f32>,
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
    /// when a vehicle of the main road last stopped for this one, waiting to come out of a side road with its nose in
    /// the way, and so waved it out
    pub waved: Vec<f32>,
    /// its path ahead this step, worked out when first wanted (path_of): PATH_K places (x, y, unit east, north, metres
    /// ahead of where it is), and the step it was worked out in (plus one: 0 never)
    pub path: Vec<[f32; PATH_K * 5]>,
    pub path_at: Vec<u32>,
    /// the street mind (mind.rs): its driver's nature (boldness, patience, kindness, curiosity: a byte each); the horn
    /// it has sounded so far while held up (mind::H_*); until when it has chosen to go round what holds it, how much of
    /// the lane over the middle it will take for that and the gap into another lane it will take (as a share of the
    /// usual); until when the deadlock breaker has given it the go; when it last flashed its lights to let another
    /// through; and whether something of the game's is what holds it back
    pub nat: Vec<u32>,
    pub horn_s: Vec<u8>,
    pub round_t: Vec<f32>,
    pub round_k: Vec<f32>,
    pub gap_k: Vec<f32>,
    pub go_t: Vec<f32>,
    pub flash_t: Vec<f32>,
    pub gheld: Vec<bool>,
    /// letting a queue through (mind.rs yield_hold): the ask it stops for (its slot plus one; 0 none), since when, and
    /// the last ask it decided on (each once)
    pub yield_k: Vec<u8>,
    pub yield_t: Vec<f32>,
    pub ask_seen: Vec<u32>,
    /// turning round where its road is blocked across (turn_round): how far through the turn it is (0..1; 1 not
    /// turning), where it began (east, north, and the way it faced), and the turn's length (m). Through the turn it is
    /// already on the road the other way, standing at its end of the turn, and drawn along the turn (place)
    pub ut: Vec<f32>,
    pub ut_p0: Vec<[f32; 4]>,
    pub ut_len: Vec<f32>,
}

impl Vehicles {
    pub fn new(cap: usize) -> Vehicles {
        let f = || vec![0.0f32; cap];
        let u = || vec![NONE; cap];
        let b = || vec![0u8; cap];
        Vehicles {
            cap, hi: 0, n: 0, free: Vec::with_capacity(cap), alive: vec![false; cap], de: u(), from_de: u(), next_de: u(),
            s: f(), v: f(), lane: b(), from_lane: b(), next_lane: b(), bend: f(), kind: b(), model: b(), flags: b(), len: f(), wid: f(),
            pace: f(), col: f(), seed: vec![0; cap], ahead: u(), behind: u(), x: f(), y: f(), z: f(), h: f(), ox: f(), oy: f(),
            oz: f(), oh: f(), slope: f(), born: f(), honk_t: f(), still: f(), why: b(), by: u(), fe: f(), fn_: f(), shift: f(), pull: f(),
            lc0: f(), lc_p: vec![1.0; cap], lc_len: vec![20.0; cap], lc_from: vec![NO_LANE; cap], pull_k: f(), dodge: f(), dodge_k: f(), lat_k: f(),
            halt: vec![-1.0; cap], halt_k: u(), dwell: f(), opp: u(), spin: f(), steer: f(), side: vec![0; cap], jam: f(), pushed: vec![false; cap], waved: vec![-10.0; cap],
            path: vec![[0.0; PATH_K * 5]; cap], path_at: vec![0; cap],
            nat: vec![0; cap], horn_s: b(), round_t: vec![-1.0; cap], round_k: f(), gap_k: vec![1.0; cap], go_t: vec![-1.0; cap],
            flash_t: vec![-10.0; cap], gheld: vec![false; cap], yield_k: b(), yield_t: f(), ask_seen: vec![0; cap],
            ut: vec![1.0; cap], ut_p0: vec![[0.0; 4]; cap], ut_len: vec![1.0; cap],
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

/// how long a road found blocked across stays avoided by those choosing their way (s)
const ROAD_CLOSED: f32 = 150.0;
/// roads marked closed at once, at most
pub(crate) const CLOSED_CAP: usize = 16;

/// Accra's paint: whites, silvers and greys first, then black, blues, the odd red, green or gold
pub(crate) const PAINT: [u32; 16] = [0xe8e8e4, 0xdcdcd8, 0xf0efe8, 0xb9bcc0, 0xa3a7ab, 0x8b8f94, 0x5d6166, 0x2a2c30, 0x141517, 0x1b2a4a, 0x2c4a78,
    0x7a1a1c, 0x9b2420, 0x355a3c, 0xb49a5c, 0x6f7f8c];
/// trotros: white and cream vans, yellow, the blues and greens of the older Benz buses
const TROTRO: [u32; 8] = [0xeceae2, 0xe4e0d2, 0xf2f0e8, 0xe0b422, 0x2f62a8, 0x2e7a4e, 0xd8d4c4, 0xc8372c];
const TRUCK: [u32; 6] = [0xd8d6d0, 0x2a4f8a, 0x8a1c1c, 0xc98a1e, 0x3c6a4a, 0xbfbab0];
const MOTO: [u32; 6] = [0xb81c1c, 0x16171a, 0x1f4f9a, 0xd8d6d0, 0xc9a227, 0x2e7a4e];

impl Sim {
    #[inline]
    pub(crate) fn blend_r(&self, de1: u32, de2: u32) -> f32 {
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

    pub(crate) fn remove_vehicle(&mut self, i: usize) {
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
            if o == back || self.g.lanes(o) == 0 || self.g.ecls[oe] > 13 || self.g.eflags[oe] & F_STUB != 0 || self.g.banned(de, o) {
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
        // (and only with room to stop behind whoever is last in its lane there: a few metres from the junction, it
        // went straight on at speed into a queue it had not been looking at)
        let nl = Self::lane_beyond(self.v.lane[i], self.g.lanes(de), self.g.lanes(pick));
        let vel = self.v.v[i];
        if self.room_into(i, pick, nl) < vel * vel / 8.0 + 2.0 {
            return false;
        }
        self.v.next_de[i] = pick;
        self.v.bend[i] = bend_now;
        self.v.side[i] = 0;
        self.v.opp[i] = NONE;
        self.v.next_lane[i] = nl;
        self.g.want((pick >> 1) as usize);
        self.g.squeeze_make((pick >> 1) as usize);
        true
    }

    /// The way out of the end of `de` most nearly straight on (within 40 degrees), NONE if there is none
    fn straight_on(&self, de: u32) -> u32 {
        let n = self.g.end_node(de) as usize;
        let back = de ^ 1;
        let (a, b) = (self.g.noff[n] as usize, self.g.noff[n + 1] as usize);
        let mut into = 0.0f32;
        for k in a..b {
            if self.g.nadj[k] == back {
                into = self.g.nang[k] + core::f32::consts::PI;
            }
        }
        let (mut pick, mut best) = (NONE, 0.7f32);
        for k in a..b {
            let o = self.g.nadj[k];
            let oe = (o >> 1) as usize;
            if o == back || self.g.lanes(o) == 0 || self.g.ecls[oe] > 13 || self.g.eflags[oe] & F_STUB != 0 || self.g.banned(de, o) {
                continue;
            }
            let bend = turn(into, self.g.nang[k]).abs();
            if bend < best {
                best = bend;
                pick = o;
            }
        }
        pick
    }

    /// How far vehicle `i` could go, past the end of its edge into `nd` in lane `nl` there, before it reached the last
    /// vehicle in that lane (f32::MAX: nobody there)
    fn room_into(&self, i: usize, nd: u32, nl: u8) -> f32 {
        let dist_end = self.g.elen[(self.v.de[i] >> 1) as usize] - self.v.s[i] - self.v.len[i] * 0.5;
        let (mut j, mut guard) = (self.de_tail[nd as usize], 0);
        while j != NONE && guard < 12 {
            let ju = j as usize;
            if self.v.lane[ju] == nl || self.v.lc_from[ju] == nl {
                return dist_end + self.v.s[ju] - self.v.len[ju] * 0.5;
            }
            j = self.v.ahead[ju];
            guard += 1;
        }
        f32::MAX
    }

    /// On a roundabout, with the exit it wanted full: on round the ring instead, and out at a later one. Waiting at
    /// the mouth of a full exit stopped the ring, and with it every entry. True if it now goes on round.
    fn go_round(&mut self, i: usize) -> bool {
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
        let (mut pick, mut bend_now) = (NONE, 0.0f32);
        for k in a..b {
            let o = self.g.nadj[k];
            let oe = (o >> 1) as usize;
            if o != back && o != self.v.next_de[i] && self.g.lanes(o) > 0 && self.g.eflags[oe] & F_ROUNDABOUT != 0 && !self.g.banned(de, o) {
                pick = o;
                bend_now = turn(into, self.g.nang[k]);
            }
        }
        if pick == NONE {
            return false;
        }
        let nl = Self::lane_beyond(self.v.lane[i], self.g.lanes(de), self.g.lanes(pick));
        let vel = self.v.v[i];
        if self.room_into(i, pick, nl) < vel * vel / 8.0 + 2.0 {
            return false;
        }
        self.v.next_de[i] = pick;
        self.v.bend[i] = bend_now;
        self.v.side[i] = 0;
        self.v.opp[i] = NONE;
        self.v.next_lane[i] = nl;
        self.g.want((pick >> 1) as usize);
        self.g.squeeze_make((pick >> 1) as usize);
        true
    }

    /// where the vehicle goes after the edge it is on: a way out of the node ahead, weighted towards straight on and
    /// towards roads of its own standing
    /// whether the road beyond directed edge `o` (a median link) offers one way on only (the other carriageway, back)
    fn only_back(&self, o: u32) -> bool {
        let n2 = self.g.end_node(o) as usize;
        let mut ways = 0;
        for k in self.g.noff[n2] as usize..self.g.noff[n2 + 1] as usize {
            let o2 = self.g.nadj[k];
            let oe2 = (o2 >> 1) as usize;
            if o2 != (o ^ 1) && self.g.lanes(o2) > 0 && self.g.ecls[oe2] <= 13 && self.g.eflags[oe2] & F_STUB == 0 && !self.g.banned(o, o2) {
                ways += 1;
            }
        }
        ways <= 1
    }

    /// Which lane a turn from `de` into `pick` (bending `bend`; `into` the way of arrival) is taken from: a turn from
    /// the lane on its side (1 left, -1 right), and so is the arm of a fork that leaves the straighter one (taken from the
    /// other lane it runs across whoever goes straight on beside it); 0 any lane. What vehicles do (choose_next) and what
    /// the editor draws (pathgeom.rs)
    pub(crate) fn turn_side(&self, de: u32, pick: u32, bend: f32, into: f32) -> i8 {
        if bend.abs() <= 0.2 {
            return 0;
        }
        let n = self.g.end_node(de) as usize;
        let back = de ^ 1;
        let mut straighter = bend.abs() > 0.7;
        for k in self.g.noff[n] as usize..self.g.noff[n + 1] as usize {
            let o = self.g.nadj[k];
            let oe = (o >> 1) as usize;
            if o != back && o != pick && self.g.lanes(o) > 0 && self.g.ecls[oe] <= 13 && self.g.eflags[oe] & F_STUB == 0
                && !self.g.banned(de, o) && turn(into, self.g.nang[k]).abs() + 0.1 < bend.abs()
            {
                straighter = true;
            }
        }
        if straighter { if bend > 0.0 { 1 } else { -1 } } else { 0 }
    }

    /// the lane beyond a turn from lane `lane` of `de` into `pick`, as choose_next sets it (`side`: turn_side)
    pub(crate) fn lane_into(&self, de: u32, pick: u32, side: i8, lane: u8) -> u8 {
        let ln = self.g.lanes(pick).max(1);
        let lc = self.g.lanes(de).max(1);
        if side > 0 { 0 } else if side < 0 { ln - 1 } else { Self::lane_beyond(lane, lc, ln) }
    }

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
                if o == back || self.g.lanes(o) == 0 || self.g.banned(de, o) {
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
                // (a road found blocked across by one who turned round there: taken only where there is no other way)
                if self.road_closed(o) { w *= 0.002 }
                // (a gap in a dual carriageway's median that leads only back the other way is a U-turn, taken now and
                // then, as a sharp turn is: weighed as a turn, a quarter of those passing every gap turned round there)
                if self.g.ekind[oe] == 2 && self.only_back(o) { w *= 0.15 }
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
        let side = if pick != NONE { self.turn_side(de, pick, pick_bend, into) } else { 0 };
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
            self.v.next_lane[i] = self.lane_into(de, pick, side, self.v.lane[i]);
        }
    }

    /// Where a vehicle is and the way it faces, `s` metres along `de` in `lane`, `off` right of the lane's middle: on
    /// the lane, or on the turn into the next road (`nd`, its lane there) or from the last (`fd`, its lane there).
    /// `flat`: no heights (the path ahead in the "in its way" test). Its own state does not come into it, so the same
    /// function places it now (place) and where it will be (path_of)
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn pose(&self, de: u32, s: f32, lane: u8, off: f32, nd: u32, next_lane: u8, fd: u32, from_lane: u8, flat: bool) -> At {
        let g = &self.g;
        let len_e = g.elen[(de >> 1) as usize];
        // a point on a lane, `off` right of its middle, facing along the lane as it runs: where the lanes are pressed
        // across the road (a squeeze) a lane runs across it a little, and faces so
        let lane_pt = |de: u32, lane: u8, s: f32, off: f32| -> At {
            let e = (de >> 1) as usize;
            let right = g.lane_at(de, lane, s) + off;
            let mut a = if flat { g.at_lane_flat(de, s, right) } else { g.at_lane(de, s, right) };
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
        if nd != NONE && s > len_e - self.blend_r(de, nd) {
            let r = self.blend_r(de, nd);
            arc(lane_pt(de, lane, len_e - r, off), lane_pt(nd, next_lane, r, 0.0), ((s - (len_e - r)) / (2.0 * r)).clamp(0.0, 0.5))
        } else if fd != NONE && s < self.blend_r(fd, de) {
            let r = self.blend_r(fd, de);
            let lf = g.elen[(fd >> 1) as usize];
            arc(lane_pt(fd, from_lane, lf - r, 0.0), lane_pt(de, lane, r, off), ((r + s) / (2.0 * r)).clamp(0.5, 1.0))
        } else {
            lane_pt(de, lane, s, off)
        }
    }

    /// The width of the nearest vehicle coming the other way on its road within `ahead` metres, if one is
    fn oncoming_near(&self, de: u32, s: f32, ahead: f32) -> Option<f32> {
        let od = de ^ 1;
        let len = self.g.elen[(de >> 1) as usize];
        let (mut j, mut guard, mut best) = (self.de_tail[od as usize], 0, (f32::MAX, 0.0f32));
        while j != NONE && guard < 16 {
            let ju = j as usize;
            let d = len - self.v.s[ju] - s;
            if d > -self.v.len[ju] && d < ahead && d < best.0 {
                best = (d, self.v.wid[ju]);
            }
            j = self.v.ahead[ju];
            guard += 1;
        }
        if best.0 < f32::MAX { Some(best.1) } else { None }
    }

    /// Whether nobody comes the other way on its road within `ahead` metres (and what closes on it in three seconds)
    /// (One standing to let it through, and all behind it, are not coming: mind.rs yield_hold)
    pub(crate) fn oncoming_clear(&self, de: u32, s: f32, ahead: f32, vel: f32) -> bool {
        let od = de ^ 1;
        let len = self.g.elen[(de >> 1) as usize];
        let mut wall = f32::MAX;
        if self.t <= self.mind.ask_live {
            let (mut j, mut guard) = (self.de_tail[od as usize], 0);
            while j != NONE && guard < 16 {
                let ju = j as usize;
                if self.v.yield_k[ju] != 0 && self.v.v[ju] < 0.6 {
                    wall = wall.min(len - self.v.s[ju] - s - self.v.len[ju] * 0.5);
                }
                j = self.v.ahead[ju];
                guard += 1;
            }
        }
        let (mut j, mut guard) = (self.de_tail[od as usize], 0);
        while j != NONE && guard < 16 {
            let ju = j as usize;
            let d = len - self.v.s[ju] - s;
            if d > -self.v.len[ju] && d < ahead + (vel + self.v.v[ju]) * 3.0 && d - self.v.len[ju] * 0.5 < wall - 0.5 {
                return false;
            }
            j = self.v.ahead[ju];
            guard += 1;
        }
        true
    }

    /// How far ahead of its middle it looks for others in its way: three metres and what it covers in 1.1 s (one metre
    /// when it has been getting nowhere and creeps), and at the mouth of a junction all the way through it (it does not
    /// go in to meet someone in the middle, where neither can then get by)
    pub(crate) fn path_reach(&self, i: usize) -> f32 {
        let v = &self.v;
        let (de, nd, half) = (v.de[i], v.next_de[i], v.len[i] * 0.5);
        let reach = if v.jam[i] >= 9.0 * crate::mind::jam_k(v.nat[i]) { 1.0 } else { 3.0 + v.v[i] * 1.1 };
        let dist_end = self.g.elen[(de >> 1) as usize] - v.s[i];
        let through = if nd != NONE && self.g.de_ctl[de as usize] & 1 != 0 && dist_end < half + 9.0 { dist_end + self.blend_r(de, nd) + 1.0 } else { 0.0 };
        reach.max(through)
    }

    /// What will be left of vehicle `i`'s lane change `d` metres further on (m right of its lane's middle): the
    /// minimum-jerk curve it is on, carried on ahead (its path held at the shift it has now, one that began a change
    /// close behind something in the lane it left saw that still in its way, stood half across both lanes, and held
    /// up both: 4 Nov 2026, the queue behind the player's car on roads of two lanes)
    #[inline]
    pub(crate) fn shift_at(&self, i: usize, d: f32) -> f32 {
        let v = &self.v;
        if v.lc_p[i] >= 1.0 {
            return v.shift[i];
        }
        let p = (v.lc_p[i] + d / v.lc_len[i]).min(1.0);
        v.lc0[i] * (1.0 - p * p * p * (10.0 + p * (6.0 * p - 15.0)))
    }

    /// Its path ahead this step (PATH_K places over its path_reach, metres ahead of its middle), along its lane or its
    /// turn into the next road, worked out once a step when first wanted
    fn path_of(&mut self, i: usize) -> [f32; PATH_K * 5] {
        let stamp = self.step_no.wrapping_add(1);
        if self.v.path_at[i] == stamp {
            return self.v.path[i];
        }
        let reach = self.path_reach(i);
        let v = &self.v;
        let (de, s, lane, side_off, nd, nl, fd, fl) = (v.de[i], v.s[i], v.lane[i], v.pull[i] + v.dodge[i], v.next_de[i], v.next_lane[i], v.from_de[i], v.from_lane[i]);
        let len_e = self.g.elen[(de >> 1) as usize];
        let mut out = [0.0f32; PATH_K * 5];
        for (k, f) in PATH_AT.iter().enumerate() {
            let d = reach * f;
            let a = if s + d <= len_e || nd == NONE {
                self.pose(de, (s + d).min(len_e), lane, self.shift_at(i, d) + side_off, nd, nl, fd, fl, true)
            } else {
                // (into the next road: from this one, its lane there, the next after it not chosen yet)
                self.pose(nd, s + d - len_e, nl, v.pull[i], NONE, 0, de, lane, true)
            };
            out[k * 5..k * 5 + 5].copy_from_slice(&[a.x, a.y, a.tx, a.ty, d]);
        }
        self.v.path[i] = out;
        self.v.path_at[i] = stamp;
        out
    }

    /// How far ahead along its path (m, from its middle) vehicle `i` would first touch vehicle `j` as it stands, its
    /// body `widen` metres wider each side; None: `j` is not in its way within `reach`
    pub(crate) fn path_meets(&mut self, i: usize, j: usize, reach: f32, widen: f32) -> Option<f32> {
        let path = self.path_of(i);
        let v = &self.v;
        let (hl, hw) = (v.len[i] * 0.5, v.wid[i] * 0.5 + widen);
        let (bx, by, bf, bg, bl, bw) = (v.x[j], v.y[j], v.fe[j], v.fn_[j], v.len[j] * 0.5, v.wid[j] * 0.5);
        let mut last = 0.0;
        for k in 0..PATH_K {
            let p = &path[k * 5..k * 5 + 5];
            if p[4] > reach + 1e-3 {
                break;
            }
            if boxes_meet(p[0], p[1], p[2], p[3], hl, hw, bx, by, bf, bg, bl, bw) {
                return Some(last);
            }
            last = p[4];
        }
        None
    }

    /// The vehicle's place and heading from its edge, distance and lane (pose), its heading turned by any move across
    /// its lane
    fn place(&mut self, i: usize) {
        let v = &self.v;
        let mut at = self.pose(v.de[i], v.s[i], v.lane[i], v.shift[i] + v.pull[i] + v.dodge[i], v.next_de[i], v.next_lane[i], v.from_de[i], v.from_lane[i], false);
        // (gone round something onto a pavement: up its kerb as its side goes over the carriageway's edge)
        if v.dodge[i] > 0.3 && !at.z.is_nan() {
            let (de, e) = (v.de[i], (v.de[i] >> 1) as usize);
            let kr = if de & 1 == 0 { 1 } else { 0 };
            if self.g.esw[e][kr] > 0.3 {
                let lat = self.g.lane_at(de, v.lane[i], v.s[i]) + v.shift[i] + v.pull[i] + v.dodge[i];
                at.z += SIDEWALK_UP * ((lat + v.wid[i] * 0.5 - self.g.ehw[e]) / v.wid[i].max(0.5)).clamp(0.0, 1.0);
            }
        }
        // (turning round: along the turn, from where it began to where it ends on its road the other way: a curve that
        // leaves the first along the way it faced and comes into the second along its new way, its handles short, so
        // that it swings round in little more than the road's width)
        if v.ut[i] < 1.0 {
            let [x0, y0, t0x, t0y] = v.ut_p0[i];
            let (x2, y2) = (at.x, at.y);
            let k = ((x2 - x0).hypot(y2 - y0) * 0.448).clamp(0.6, 1.8);
            let (ax, ay, bx, by) = (x0 + t0x * k, y0 + t0y * k, x2 - at.tx * k, y2 - at.ty * k);
            let t = v.ut[i];
            let u = 1.0 - t;
            let (w0, w1, w2, w3) = (u * u * u, 3.0 * u * u * t, 3.0 * u * t * t, t * t * t);
            let (d0, d1, d2) = (u * u, 2.0 * u * t, t * t);
            let dx = d0 * (ax - x0) + d1 * (bx - ax) + d2 * (x2 - bx);
            let dy = d0 * (ay - y0) + d1 * (by - ay) + d2 * (y2 - by);
            let l = (dx * dx + dy * dy).sqrt();
            at.x = w0 * x0 + w1 * ax + w2 * bx + w3 * x2;
            at.y = w0 * y0 + w1 * ay + w2 * by + w3 * y2;
            if l > 1e-4 {
                (at.tx, at.ty) = (dx / l, dy / l);
            }
            self.v.lat_k[i] = 0.0;
        }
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

    /// Turning round where its road is blocked across (mind.rs think_held: Kobina, 7 Nov 2026, "they sometimes drive
    /// away when something is blocking them but we need to make that decision making more robust"): onto the road the
    /// other way, in its kerb's lane, level with where it stands, drawn swinging round to it over the turn (place);
    /// the road it leaves marked closed for those choosing their way at the junctions behind (ROAD_CLOSED). False where
    /// there is no road the other way, or it stands too near a road's end to turn there.
    pub(crate) fn turn_round(&mut self, i: usize) -> bool {
        let (de, s) = (self.v.de[i], self.v.s[i]);
        let e = (de >> 1) as usize;
        let od = de ^ 1;
        let len = self.g.elen[e];
        if self.g.lanes(od) == 0 || self.g.elb[e] == 0 || s < 4.0 || len - s < 4.0 || self.v.ut[i] < 1.0 {
            return false;
        }
        let p0 = [self.v.x[i], self.v.y[i], self.v.fe[i], self.v.fn_[i]];
        self.close_road(de);
        self.unlink(i);
        let lane = self.g.lanes(od) - 1;
        let v = &mut self.v;
        v.de[i] = od;
        v.s[i] = len - s;
        v.lane[i] = lane;
        v.from_de[i] = NONE;
        v.from_lane[i] = lane;
        v.shift[i] = 0.0;
        v.lc0[i] = 0.0;
        v.lc_p[i] = 1.0;
        v.lc_from[i] = NO_LANE;
        v.pull[i] = 0.0;
        v.pull_k[i] = 0.0;
        v.dodge[i] = 0.0;
        v.dodge_k[i] = 0.0;
        v.halt[i] = -1.0;
        v.v[i] = v.v[i].min(1.0);
        v.jam[i] = 0.0;
        v.still[i] = 0.0;
        v.round_t[i] = -1.0;
        v.horn_s[i] = 0;
        v.gheld[i] = false;
        v.ut[i] = 0.0;
        v.ut_p0[i] = p0;
        self.link_sorted(i);
        self.choose_next(i);
        // (the turn's length: about its chord and its handles)
        let end = self.pose(od, len - s, lane, 0.0, NONE, 0, NONE, 0, true);
        let chord = (end.x - p0[0]).hypot(end.y - p0[1]);
        self.v.ut_len[i] = (chord + 2.0 * (chord * 0.448).clamp(0.6, 1.8)).max(3.0);
        true
    }

    /// directed edge `de` found blocked across: those choosing their way avoid it for ROAD_CLOSED seconds
    fn close_road(&mut self, de: u32) {
        let until = self.t + ROAD_CLOSED;
        let k = self.closed.iter().position(|c| c.0 == de).unwrap_or_else(|| {
            // (a free place, or the one that ends soonest)
            (0..self.closed.len()).min_by(|&a, &b| self.closed[a].1.total_cmp(&self.closed[b].1)).unwrap_or(0)
        });
        self.closed[k] = (de, until);
    }

    /// whether directed edge `de` is marked closed (close_road)
    #[inline]
    pub(crate) fn road_closed(&self, de: u32) -> bool {
        self.closed.iter().any(|c| c.0 == de && c.1 > self.t)
    }

    /// A vehicle at `s` along `de` in `lane`, if the cap has room. None when it would sit on another.
    fn spawn_at(&mut self, de: u32, s: f32, lane: u8, speed: f32, seed: u32) -> Option<usize> {
        let e = (de >> 1) as usize;
        let (cls, fl) = (self.g.ecls[e], self.g.eflags[e]);
        // the mix by road: trotros, taxis and trucks on the through roads, cars and motorbikes everywhere
        let r = unit(hash32(seed ^ 0x51ED));
        let major = cls <= 9;
        // (a taxi is the model the taxis' weights pick, where they are set: the editor's vehicles' viewer)
        let taxi_m = if r < 0.20 { self.pick_taxi(hash32(seed ^ 0x7A11_C0DE)) } else { None };
        let (kind, taxi) = if let Some(m) = taxi_m { (self.model_role[m as usize], true) }
            else if r < 0.20 { (if hash32(seed) & 1 == 0 { M_SEDAN } else { M_HATCH }, true) }
            else if r < (if major { 0.37 } else { 0.27 }) { (M_TROTRO, false) }
            else if r < 0.47 { (M_MOTO, false) }
            else if r < 0.62 { (M_SEDAN, false) }
            else if r < 0.73 { (M_HATCH, false) }
            else if r < 0.87 { (M_SUV, false) }
            else if r < 0.95 { (M_PICKUP, false) }
            else if major && r < 0.985 { (M_TRUCK, false) }
            else if major && cls <= 4 { (M_BUS, false) }
            else { (M_SUV, false) };
        // (a taxi where no model has a taxi's weight is the built saloon or hatchback, whose slot is its role's: the
        // page makes those two for it, src/npc/assets.ts)
        // (a project's street has its own shares, and no taxis: own.rs)
        let (kind, taxi, taxi_m) = match &self.own { Some(o) => (o.role(r)?, false, None), None => (kind, taxi, taxi_m) };
        let model = taxi_m.unwrap_or_else(|| if taxi { kind } else { self.pick_model(kind, hash32(seed ^ 0x6D0D_E1A5)) });
        let len = self.model_len[model as usize];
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
            let (half, hw) = (len * 0.5, self.model_wid[model as usize] * 0.5);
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
        v.model[i] = model;
        v.flags[i] = if taxi { VF_TAXI } else { 0 };
        v.len[i] = len;
        v.wid[i] = self.model_wid[model as usize];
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
        v.by[i] = NONE;
        v.lc0[i] = 0.0;
        v.lc_p[i] = 1.0;
        v.lc_from[i] = NO_LANE;
        v.pull_k[i] = 0.0;
        v.dodge[i] = 0.0;
        v.dodge_k[i] = 0.0;
        v.lat_k[i] = 0.0;
        v.dwell[i] = 0.0;
        v.spin[i] = unit(h2.rotate_right(4)) * core::f32::consts::TAU;
        v.steer[i] = 0.0;
        v.jam[i] = 0.0;
        v.side[i] = 0;
        v.pushed[i] = false;
        v.waved[i] = -10.0;
        v.nat[i] = crate::mind::nature(seed, kind == M_MOTO, kind == M_TROTRO);
        v.horn_s[i] = 0;
        v.round_t[i] = -1.0;
        v.round_k[i] = 0.0;
        v.gap_k[i] = 1.0;
        v.go_t[i] = -1.0;
        v.flash_t[i] = -10.0;
        v.gheld[i] = false;
        v.yield_k[i] = 0;
        v.ask_seen[i] = 0;
        v.ut[i] = 1.0;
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
        let most = self.own.as_ref().map_or(self.cfg.veh_cap, |o| o.most.min(self.cfg.veh_cap));
        if self.v.n >= most {
            return;
        }
        let r = self.cfg.veh_radius;
        let (cx, cy) = (self.cam.x + self.cam.vx * 1.5, self.cam.y + self.cam.vy * 1.5);
        self.scan = self.scan.wrapping_add(1);
        let scan = self.scan;
        let warm = self.warm > 0.0;
        let mut budget = if warm { 90 } else { 10 };
        let time_f = if self.cam.night > 0.5 { 0.45 } else { 1.0 };
        // (a project's street: a few hundred metres all told, so what is out of the picture counts as unseen from near by)
        let near2 = if self.own.is_some() { 40.0f32 } else { (r * 0.42).min(260.0) }.powi(2);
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
                        let per_km = match &self.own { Some(o) => o.per_km, None => road_density(cls, fl) * busy * time_f };
                        let want = per_km * lanes as f32 * len * 0.001 * inside as f32 * 0.25;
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
                            if budget == 0 || self.v.n >= most {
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
        // (once a second, deadlocks found and broken: mind.rs)
        if self.step_no % 20 == 7 {
            self.break_deadlocks();
        }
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
            // (turning round: at a crawl)
            if self.v.ut[i] < 1.0 {
                v0 = v0.min(2.2);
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
            // (and the vehicle that holds it back, if one does: `who`, NONE for a light, a line, a person)
            let mut by = NONE;
            let hold = |gap: f32, dv: f32, s0: f32, c: u8, who: u32, acc: &mut f32, cause: &mut u8, by: &mut u32| {
                let want = s0 + (vel * headway + vel * dv / (2.0 * (amax * bcomf).sqrt())).max(0.0);
                let q = want / gap.max(0.15);
                let a = free.min(amax) - amax * q * q;
                if a < *acc {
                    *acc = a;
                    *cause = c;
                    *by = who;
                }
            };
            // ---- the vehicle ahead in this lane, on this edge or the next
            let lane = self.v.lane[i];
            let mut j = self.v.ahead[i];
            let mut guard = 0;
            let mut led = false;
            // (the first one ahead in its lane, this edge or the next: the gap to its tail, its speed, which. For keeping
            // a level crossing clear)
            let mut ahead_gap = (f32::MAX, 0.0f32, NONE);
            // the vehicle it is held by, if any: a queue is only stuck when its head is
            let mut lead = NONE;
            let jam = self.v.jam[i];
            // (each driver's own patience, as a share of the rules' thresholds of getting nowhere: mind.rs jam_k; and
            // the go the deadlock breaker has given it: first where two are in each other's way, creeping through what
            // gap there is. Given more, through the junction's rules into a full box, it gridlocked the next junction)
            let jn = jam / crate::mind::jam_k(self.v.nat[i]);
            let breaking = now < self.v.go_t[i];
            // (where a squeeze presses this road's lanes into one file, whoever is ahead is in the way, whatever its lane)
            let sq_here = self.g.esq[e] < NO_SQ;
            // (one changing lane is in both while it is still half in the one it left: those behind in that lane keep
            // behind it, and it keeps behind the one ahead there)
            let from = if self.v.lc_p[i] < 1.0 && self.v.shift[i].abs() > STRADDLE { self.v.lc_from[i] } else { NO_LANE };
            while j != NONE && guard < 12 {
                let ju = j as usize;
                let straddles = self.v.lc_p[ju] < 1.0 && self.v.lc_from[ju] == lane && self.v.shift[ju].abs() > STRADDLE;
                // (the one ahead in the lane it is leaving: only if its change will not have taken it clear of that one by
                // the time it gets there; held behind it regardless, one a few metres behind a car standing there never
                // moved, so never got across)
                let in_from = from != NO_LANE && self.v.lane[ju] == from
                    && self.shift_at(i, (self.v.s[ju] - self.v.len[ju] * 0.5 - front).max(0.0)).abs() > STRADDLE;
                if self.v.lane[ju] == lane || in_from || straddles || (sq_here && self.g.lane_gap(de, self.v.s[ju]) < TIGHT) {
                    let before = acc;
                    ahead_gap = (self.v.s[ju] - self.v.len[ju] * 0.5 - front, self.v.v[ju], j);
                    hold(self.v.s[ju] - self.v.len[ju] * 0.5 - front, vel - self.v.v[ju], 1.8, C_CAR, j, &mut acc, &mut cause, &mut by);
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
                        hold(gap, vel - self.v.v[ju], 1.8, C_CAR, j, &mut acc, &mut cause, &mut by);
                    }
                    if acc < before { lead = j }
                }
                j = self.v.ahead[ju];
                guard += 1;
            }
            // (and whether there is room for it beyond the junction: it does not enter a box it cannot leave)
            let (mut box_full, mut box_tight) = (false, false);
            // (and whom it waits on there: the deadlock breaker follows who holds back whom)
            let mut box_who = NONE;
            if nd != NONE && dist_end < 90.0 {
                let nl = self.v.next_lane[i];
                let mut j = self.de_tail[nd as usize];
                let mut guard = 0;
                let mut seen = false;
                while j != NONE && guard < 12 {
                    let ju = j as usize;
                    if (self.v.lane[ju] == nl || (self.g.esq[(nd >> 1) as usize] < NO_SQ && self.g.lane_gap(nd, self.v.s[ju]) < TIGHT)) && ju != i {
                        let room = self.v.s[ju] - self.v.len[ju] * 0.5;
                        if ahead_gap.2 == NONE {
                            ahead_gap = (dist_end - half + room, self.v.v[ju], j);
                        }
                        box_full = room < half * 2.0 + 2.0 && self.v.v[ju] < 1.5;
                        box_who = j;
                        box_tight = room < half * 2.0 + 4.0 && self.v.v[ju] < 3.0;
                        if !led {
                            let before = acc;
                            hold(dist_end + room - half, vel - self.v.v[ju], 1.8, C_CAR, j, &mut acc, &mut cause, &mut by);
                            if acc < before { lead = j }
                        }
                        seen = true;
                        break;
                    }
                    j = self.v.ahead[ju];
                    guard += 1;
                }
                // (and past a short road beyond with nobody in its lane, the road after that, the way most nearly
                // straight on: a queue at a light a few metres into it was out of sight from two short pieces back, and
                // they came on at speed into it)
                let ln = self.g.elen[(nd >> 1) as usize];
                if !seen && !led && ln < 25.0 && dist_end < 60.0 {
                    let nn = self.straight_on(nd);
                    if nn != NONE {
                        let nl2 = Self::lane_beyond(nl, self.g.lanes(nd), self.g.lanes(nn));
                        let (mut j, mut guard) = (self.de_tail[nn as usize], 0);
                        while j != NONE && guard < 12 {
                            let ju = j as usize;
                            if (self.v.lane[ju] == nl2 || self.v.lc_from[ju] == nl2) && ju != i {
                                let room = self.v.s[ju] - self.v.len[ju] * 0.5;
                                let before = acc;
                                hold(dist_end + ln + room - half, vel - self.v.v[ju], 1.8, C_CAR, j, &mut acc, &mut cause, &mut by);
                                if acc < before { lead = j }
                                break;
                            }
                            j = self.v.ahead[ju];
                            guard += 1;
                        }
                    }
                }
            }
            // (on a roundabout it does not wait at the mouth of a full exit: it goes on round, before its turn begins)
            if box_full && fl & F_ROUNDABOUT != 0 && dist_end > 7.5 && dist_end < 40.0
                && self.g.eflags[(nd >> 1) as usize] & F_ROUNDABOUT == 0 && self.go_round(i)
            {
                box_full = false;
            }
            let nd = self.v.next_de[i];
            // (going on round a ring: no junction box to keep clear, only the car ahead to follow through the node.
            // Waiting for room at each node, a full ring waited on itself all the way round)
            if box_full && fl & F_ROUNDABOUT != 0 && self.g.eflags[(nd >> 1) as usize] & F_ROUNDABOUT != 0 {
                box_full = false;
            }
            // ---- across a dual carriageway's median where a road crosses it without signals (traffic.py
            // junction_section, kind 2): into the short link only if it can go on across the second carriageway now, or
            // wait wholly inside the link. Stopped halfway, its tail stood across the first carriageway, whose traffic
            // stood for it, and the other way round at the other end: a ring of four waiting on each other
            if nd != NONE && !box_full && self.g.ekind[(nd >> 1) as usize] == 2 && self.g.de_ctl[nd as usize] & 2 != 0 && dist_end < 40.0 {
                let ne = (nd >> 1) as usize;
                let n2 = self.g.end_node(nd) as usize;
                let l2 = self.g.elen[ne];
                if l2 - self.g.nrad[n2].min(l2 * 0.5) < half * 2.0 + 1.0 {
                    let fresh = self.step_no.wrapping_sub(self.n_prio_step[n2]) <= 1;
                    let across = dist_end.max(0.0) + l2 + self.g.nrad[n2] + half * 2.0;
                    let other = self.n_res_until[n2] > now && self.n_res_de[n2] != nd;
                    if (fresh && self.n_prio_eta[n2] < 2.8 + across / 6.0) || other {
                        box_full = true;
                    }
                }
            }
            // ---- the signal at the end of this edge
            let sig = self.g.esig[e][d];
            let mut signalled = false;
            let mut held_red = false;
            if sig != NO_SIG {
                let line = self.g.esigs[e][d];
                signalled = true;
                // (behind the line; or a little over it at a crawl, having crept up to it: no licence to go on red)
                if front < line - 0.3 || (front < line + 0.6 && vel < 2.0) {
                    let (asp, left) = self.g.aspect(sig, self.sig_t);
                    let dist = line - 0.8 - front;
                    // red: stop. Amber: stop where firm braking does it, and also where it would not be over the line
                    // before the red, if it can stop at all (Kobina, 22 Oct 2026: cars "crossing the red light"; going
                    // on with no time to clear the line was a red run)
                    let need = vel * vel / (2.0 * dist.max(0.05));
                    let amber_stop = asp == 1 && (need < 3.2 || ((dist + 0.8) / vel.max(0.1) > left && need < 7.0));
                    if asp == 0 || amber_stop {
                        held_red = true;
                        hold(dist.max(0.0), vel, 0.6, C_SIGNAL, NONE, &mut acc, &mut cause, &mut by);
                    } else if box_full {
                        // (a green light with no room beyond: waiting on the vehicle there, not on the light, so that
                        // standing there counts as getting nowhere)
                        hold(dist.max(0.0), vel, 0.6, C_BOX, box_who, &mut acc, &mut cause, &mut by);
                    }
                }
                // let in by the light, it says when it will be at the junction, as a main road does: a road with no light
                // of its own into the same node gives way to it (it heard of nobody and pulled out in front of the green)
                if !held_red && self.g.de_ctl[de as usize] & 1 != 0 {
                    let n = self.g.end_node(de) as usize;
                    let dstop = len_e - self.g.nrad[n].min(len_e * 0.5) - front;
                    if dstop < 16.0 + vel * 6.0 && dstop > -2.5 {
                        let eta = dstop.max(0.0) / vel.max(1.0);
                        if self.n_prio_step[n] != self.step_no || eta < self.n_prio_eta[n] {
                            self.n_prio_eta[n] = eta;
                            self.n_prio_step[n] = self.step_no;
                            self.n_prio_sig[n] = true;
                        }
                    }
                }
            }
            // ---- and the light at the end of the road beyond, where its stop line is near: a stop line a few metres
            // past a junction point was seen only from on that road, too late to stop for
            if nd != NONE {
                let (ne, ndr) = ((nd >> 1) as usize, (nd & 1) as usize);
                let sig2 = self.g.esig[ne][ndr];
                if sig2 != NO_SIG {
                    let dist = dist_end - half + self.g.esigs[ne][ndr] - 0.8;
                    if dist < 10.0 + vel * vel / (2.0 * 3.2) {
                        let (asp, left) = self.g.aspect(sig2, self.sig_t);
                        let need = vel * vel / (2.0 * dist.max(0.05));
                        if asp == 0 || (asp == 1 && (need < 3.2 || ((dist + 0.8) / vel.max(0.1) > left && need < 7.0))) {
                            hold(dist.max(0.0), vel, 0.6, C_SIGNAL, NONE, &mut acc, &mut cause, &mut by);
                        }
                    }
                }
            }
            // ---- a level crossing shut for a train (the flagman's red flag, a boom down: src/rail/timetable.ts, from the
            // trains' clock): stopped 5 to 10 m short of the nearest rail, on this edge or the next. One over its line
            // already goes on across
            if !self.g.rail_s.is_empty() {
                // (an okada bold enough slips past the flag while the train is still a way off, and stops for it only
                // once it is near: 02-level-crossings.md 3, Sakumono 2012, Avenor 2025. A third of them or so)
                let dash = kind == M_MOTO && crate::mind::bold(self.v.nat[i]) > 0.58;
                let mut dr = self.g.rail_ahead(de, front, vel, dash);
                if nd != NONE {
                    dr = dr.min(self.g.rail_ahead(nd, front - len_e, vel, dash));
                }
                if dr < f32::MAX {
                    hold((dr - 0.8).max(0.0), vel, 0.6, C_SIGNAL, NONE, &mut acc, &mut cause, &mut by);
                }
                // ---- and it does not go onto the rails, shut or open, without room beyond them for its whole length:
                // one that stopped on the track in a queue had the train pass through it (L.I. 2180: not into a
                // crossing it cannot clear). It waits at its stop line on whatever stands or crawls beyond
                if ahead_gap.2 != NONE && ahead_gap.1 < 3.0 {
                    let r = self.g.lane_at(de, lane, front.min(len_e));
                    let (mut dl, mut dc) = self.g.rail_next(de, front, vel, r);
                    if dl == f32::MAX && nd != NONE && dist_end - half < 60.0 {
                        let r2 = self.g.lane_at(nd, self.v.next_lane[i], 0.0);
                        (dl, dc) = self.g.rail_next(nd, front - len_e, vel, r2);
                    }
                    if dl < 60.0 && ahead_gap.0 > dl && ahead_gap.0 < dc + half * 2.0 + 1.0 {
                        hold((dl - 0.8).max(0.0), vel, 0.6, C_BOX, ahead_gap.2, &mut acc, &mut cause, &mut by);
                    }
                }
            }
            // ---- where roads meet without signals: the main road first, then whoever was there first
            let ctl = self.g.de_ctl[de as usize];
            if ctl & 1 != 0 && !signalled {
                let n = self.g.end_node(de) as usize;
                let mut stopd = self.g.nrad[n].min(len_e * 0.5);
                // (into a roundabout: far enough back that its nose is clear of the ring, which on a shallow merge the
                // junction's radius was not: the ring's cars stood for it while it gave way to them)
                if nd != NONE && fl & F_ROUNDABOUT == 0 && self.g.eflags[(nd >> 1) as usize] & F_ROUNDABOUT != 0 {
                    let (sn, cs) = self.v.bend[i].abs().min(1.5).sin_cos();
                    let need = (self.g.ehw[(nd >> 1) as usize] + 0.4 + self.v.wid[i] * 0.5 * cs) / sn.max(0.35);
                    stopd = stopd.max(need).min(len_e * 0.8);
                }
                let dstop = len_e - stopd - front;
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
                            self.n_prio_sig[n] = false;
                        }
                        // (at a merge only for one bound for the same lane of the road beyond: graph.rs nmerge)
                        if live && !mine && holder != NONE && self.g.de_ctl[holder as usize] & 2 != 0 && dstop > 1.0
                            && (!self.g.nmerge[n] || self.n_res_lane[n] == self.v.next_lane[i]) {
                            hold(dstop, vel, 0.8, C_GIVE_WAY, NONE, &mut acc, &mut cause, &mut by);
                        }
                        // and does not drive into a junction it cannot leave: a queue stops short of the side road's
                        // mouth and the gap in the median, so that what turns there is not driven through
                        if box_full && dstop > 0.5 {
                            hold(dstop, vel, 0.8, C_BOX, box_who, &mut acc, &mut cause, &mut by);
                        }
                    } else {
                        // (already inside a signalised junction's box, let in by its own light, it goes on through
                        // before what a light has just let in: it waited there on the green and its queue backed up
                        // across the junction, at Abeka; one coming into the junction from outside waits on it)
                        let inside = self.g.nbox[self.g.end_node(de ^ 1) as usize] != NONE || self.g.ekind[e] == 1;
                        let fresh = self.step_no.wrapping_sub(self.n_prio_step[n]) <= 1 && !(inside && self.n_prio_sig[n]);
                        let clear = !fresh || self.n_prio_eta[n] > 2.8 + through / 6.0;
                        // (into a roundabout it does not push in, and enters only with room on the ring beyond it: one that
                        // pushed in, or stopped on the ring, held up the ring behind it, and the ring was what it waited on)
                        let into_ring = nd != NONE && fl & F_ROUNDABOUT == 0 && self.g.eflags[(nd >> 1) as usize] & F_ROUNDABOUT != 0;
                        let clear = clear || now - self.v.waved[i] < 0.6;
                        let patient = jn < 14.0 || into_ring;
                        // (across the line with the junction its own, it goes through with it: the main road brakes for
                        // whoever is crossing)
                        let go = (!live || mine) && (clear || !patient || (mine && dstop < 0.5))
                            && !((box_full || (into_ring && box_tight)) && dstop > 0.5);
                        if go {
                            // (in a project, whose few roads are all in view and lose nobody: one that stands there held up does not
                            // keep the junction to itself; the one it waited on waited for the junction, and all stood for good)
                            if dstop < 7.0 + vel * 1.2 && !(jn > 4.0 && vel < 0.3 && self.own.is_some()) {
                                self.n_res_de[n] = de;
                                self.n_res_until[n] = now + through / vel.max(2.5) + 0.4;
                                self.n_res_lane[n] = self.v.next_lane[i];
                            }
                        } else {
                            hold(dstop.max(0.0), vel, 0.8, C_GIVE_WAY, NONE, &mut acc, &mut cause, &mut by);
                        }
                    }
                }
            }
            // (and at the junction after this one, where the road between is short: approaches are cut into pieces of
            // ten or twenty metres by side roads and the gaps in a median, and a side road there that heard of the main
            // road's traffic only once it was on the last piece pulled out in front of it)
            // (not while it stands at a red: it is not coming, and the side road there waited on it)
            if nd != NONE && dist_end < 60.0 && !held_red {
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
                            self.n_prio_sig[n2] = false;
                        }
                    }
                }
            }
            // ---- a left turn waits for the traffic coming the other way
            let opp = self.v.opp[i];
            if opp != NONE && jn < 10.0 {
                let n = self.g.end_node(de) as usize;
                let dstop = len_e - self.g.nrad[n].min(len_e * 0.5) - front;
                let h = self.de_head[opp as usize];
                if h != NONE && dstop < 12.0 + vel * 2.5 && dstop > -1.0 {
                    let hu = h as usize;
                    let away = self.g.elen[(opp >> 1) as usize] - self.v.s[hu];
                    if self.v.v[hu] > 1.5 && away < 70.0 && away / self.v.v[hu] < 3.8 {
                        hold(dstop.max(0.0), vel, 0.8, C_GIVE_WAY, h, &mut acc, &mut cause, &mut by);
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
            let pushing = jn >= 40.0;
            self.v.pushed[i] = pushing;
            if !pushing {
                let contact = jn >= 9.0 || breaking;
                let (fe, fnn) = (self.v.fe[i], self.v.fn_[i]);
                let (margin, s0) = if contact { (0.2, 0.3) } else { (0.4, 0.8) };
                let path_reach = self.path_reach(i);
                // (and side by side it passes with a hand's breadth to spare, as Accra's drivers do on narrow roads)
                let widen = if contact { 0.0 } else { 0.08 };
                // how far through its junction it is: further, it goes first where two are each in the other's way
                let committed = |s: f32, len: f32, half: f32, from: u32| if from != NONE && s < ARC + half { 100.0 + s } else { s - len };
                let n = self.vg_n as isize;
                let mid = (half + path_reach) * 0.5;
                let pi = ((self.v.x[i] + fe * mid - self.vg_x0) / VCELL) as isize;
                let pj = ((self.v.y[i] + fnn * mid - self.vg_y0) / VCELL) as isize;
                for cj in (pj - 1).max(0)..=(pj + 1).min(n - 1) {
                    for ci in (pi - 1).max(0)..=(pi + 1).min(n - 1) {
                        let c = (cj * n + ci) as usize;
                        for q in self.vg_start[c] as usize..self.vg_start[c + 1] as usize {
                            let j = self.vg_items[q] as usize;
                            let dej = self.v.de[j];
                            // (nor one on another level: a flyover over the road, a road under a bridge)
                            if j == i || !self.v.alive[j] || (self.v.z[j] - self.v.z[i]).abs() > 2.5 {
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
                            // (one that gives way to this road where they meet, and has not been given the junction: this
                            // one goes first. A roundabout's ring fell in behind those waiting to enter it, who waited on the
                            // ring)
                            let yields = dej != de && self.g.de_ctl[dej as usize] & 3 == 3 && self.g.de_ctl[de as usize] & 3 == 1
                                && self.g.end_node(dej) == self.g.end_node(de)
                                && !(self.n_res_de[self.g.end_node(de) as usize] == dej && self.n_res_until[self.g.end_node(de) as usize] > now);
                            // one of another road bound for the same lane of the same road beyond: whoever is nearer
                            // the junction goes first, and the other falls in behind it, by how much further it has to go
                            if dej != de && nd != NONE && self.v.next_de[j] == nd && self.v.next_lane[j] == self.v.next_lane[i] && dist_end < 40.0 && !yields {
                                let dj_end = self.g.elen[(dej >> 1) as usize] - sj;
                                if dj_end < 40.0 && (dj_end < dist_end || (dj_end == dist_end && j < i)) {
                                    hold((dist_end - dj_end - half - hlj).max(0.15), vel - self.v.v[j], 1.8, C_CAR, j as u32, &mut acc, &mut cause, &mut by);
                                }
                            }
                            let (dx, dy) = (self.v.x[j] - self.v.x[i], self.v.y[j] - self.v.y[i]);
                            if dx * fe + dy * fnn < -hlj || dx * dx + dy * dy > (half + path_reach + hlj + 2.0) * (half + path_reach + hlj + 2.0) {
                                continue;
                            }
                            // the other's body in its own path ahead, along its lane or its turn: how far it can go before
                            // it would touch it (Kobina, 22 Oct 2026: deadlocks where roads meet. Seen across its heading,
                            // as it was, two passing each other in their own lanes, or one whose turn took it clear, each
                            // took the other to be in its way, and both stood there for good)
                            let Some(gap) = self.path_meets(i, j, path_reach, widen) else { continue };
                            // (one waiting to come out of a side road with its nose in this one's way: it stops for it and
                            // waves it out, as drivers do; ignoring it, it drove into it, and waiting with it unsaid, the
                            // two stood there)
                            if yields {
                                self.v.waved[j] = now;
                            }
                            // both in each other's way: the one further through its junction goes (the lower slot where
                            // they are even), the other waits for it, so that one of two always gets by (each giving the
                            // other room, both stood for good: a pair merging into one road, two crossing roads that meet
                            // with no junction between them)
                            let rj = self.path_reach(j);
                            if self.path_meets(j, i, rj, widen).is_some() {
                                // (measured: the one plainly ahead of the other going first instead drove more of them
                                // into each other, 396 to 440 and 88 to 151 at two places in 300 s)
                                let ci = committed(s, len_e, half, self.v.from_de[i]);
                                let cj = committed(sj, self.g.elen[(dej >> 1) as usize], hlj, self.v.from_de[j]);
                                // (and one given the go to break a deadlock goes first)
                                if breaking || ci > cj || (ci == cj && i < j) {
                                    // (measured: letting it squeeze by only as far as a little closer than it would choose
                                    // left as many pairs stuck, and more vehicles in each other, as it going on)
                                    continue;
                                }
                            }
                            hold(gap - margin, vel, s0, C_GIVE_WAY, j as u32, &mut acc, &mut cause, &mut by);
                        }
                    }
                }
            }
            // ---- anyone of the crowd in its path, its body exactly (crowd.rs): who the lists of people on its roads miss (one
            // waiting at a corner its turn cuts, one stepping out of a market), held back for as for someone crossing
            if !pushing {
                let reach = self.path_reach(i);
                let path = self.path_of(i);
                if let Some((gap, along)) = self.crowd_in_path(i, reach, &path) {
                    let before = acc;
                    hold(gap - 0.4, vel - along, 0.5, C_PERSON, NONE, &mut acc, &mut cause, &mut by);
                    if acc < before {
                        person = NONE;
                    }
                }
            }
            // ---- the game's player, its vehicles and whoever it has knocked down (game.rs): in its way along its path,
            // held back for as for a car, at their speed along it (and gone round where the road has another lane)
            let mut game_held = false;
            // (and how far it is from what of the game's holds it: a lane change round it must be short enough to clear it)
            let mut game_gap = f32::MAX;
            // (standing in its lane on a road of one lane each way, gone round over the middle at a crawl when nobody
            // comes, as for someone walking in the road: game.rs game_round)
            // (how much of the lane over the middle it takes: a quarter less than all of it, or what its mind chose; and
            // whether its mind has chosen to go round, past the carriageway's edge if it must: game.rs game_round)
            let share = if now < self.v.round_t[i] { self.v.round_k[i] } else { 0.75 };
            let decided_round = now < self.v.round_t[i];
            let round = if self.gm.n > 0 && self.v.ut[i] >= 1.0 { self.game_round(i, share, decided_round, true) } else { Round::Clear };
            // (a way round, taken only where its path moved across by it clears what it goes round: on a bend or through
            // a junction the reckoning square to the road took a car into a pole's end)
            let game_pass = match round {
                Round::Pass(d, gap) if self.game_ahead_at(i, gap.max(0.0) + self.v.len[i] + 12.0, self.v.pull[i] + d).is_none() => Some((d, gap)),
                _ => None,
            };
            if let Some((need, gap)) = game_pass {
                // (at a crawl, slower while most of the move across is still to make: a car turns hard out of its lane
                // at walking pace, and not at all standing)
                // (and close to it with any of the move still to make, a creep: its corner clipped a pole's end turning out late)
                let left = (need - self.v.dodge[i]).abs();
                let mut cap = if left > 0.05 && gap < 4.0 { 0.5 + gap.max(0.0) * 0.3 } else { ((3.0 + gap.max(0.0) * 0.3) * if left > 0.4 { 0.45 } else { 1.0 }).max(0.9) };
                // (its path as it is now still touching it: no further on until it has moved across)
                if left > 0.05 && self.game_ahead(i, 6.0).is_some_and(|(g, _)| g < 1.0) {
                    cap = 0.0;
                }
                // (and gathering speed towards it no quicker than closes the gap to it)
                let a = ((cap - vel) * 0.8).max(-3.0);
                if a < acc {
                    acc = a;
                    cause = C_CAR;
                }
            } else if self.gm.n > 0 {
                let reach = (12.0 + vel * 2.6 + vel * vel / 6.0).min(70.0);
                if let Some((gap, va)) = self.game_ahead(i, reach) {
                    let before = acc;
                    // (further back from something standing still: room to turn out round it, or to turn round)
                    hold(gap, vel - va, if va.abs() < 0.3 { 5.0 } else { 2.0 }, C_CAR, NONE, &mut acc, &mut cause, &mut by);
                    game_held = acc < before && va < 1.5;
                    game_gap = gap;
                    if acc < -3.4 && vel > 3.5 && now > self.v.honk_t[i] && now - self.last_honk > 2.5 {
                        self.v.honk_t[i] = now + 5.0 + 9.0 * self.rng.f();
                        if self.rng.f() < 0.4 {
                            self.last_honk = now;
                            self.honk(i);
                        }
                    }
                }
            }
            self.v.gheld[i] = game_held;
            // ---- asking to be let through, and letting through (mind.rs): one waiting to go round, or going round,
            // something of the game's in its lane on a road of one lane each way asks those coming the other way; one
            // of those may stop short of it and flash them through
            if self.gm.n > 0 && now < self.v.round_t[i] && lane == 0 && self.g.lanes(de) == 1 && self.g.lanes(de ^ 1) >= 1 {
                if let Some(far) = self.game_far_end(i) {
                    self.ask_through(i, far);
                }
            }
            if let Some(gap) = self.yield_hold(i, front, vel) {
                hold(gap, vel, 0.5, C_GIVE_WAY, NONE, &mut acc, &mut cause, &mut by);
            }
            // ---- a trotro pulling in at a stop, waiting there, and off again
            let mut pulling = false;
            if self.v.halt[i] >= 0.0 {
                let gap = self.v.halt[i] - front;
                if self.v.dwell[i] > 0.0 {
                    self.v.dwell[i] -= dt;
                    pulling = true;
                    hold(0.1, vel, 0.3, C_DWELL, NONE, &mut acc, &mut cause, &mut by);
                    if self.v.dwell[i] <= 0.0 {
                        self.v.halt[i] = -1.0;
                    }
                } else if gap < -3.0 {
                    self.v.halt[i] = -1.0;
                } else {
                    pulling = gap < 34.0;
                    hold(gap.max(0.0), vel, 0.3, C_DWELL, NONE, &mut acc, &mut cause, &mut by);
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
            // (stuck half across behind what it is going round, the rest of the change is made short, as a driver at a
            // crawl turns the wheel hard: begun a few metres behind it over the 18 m a change takes at least, it could
            // not get clear of it, and stood across both lanes)
            if self.v.lc_p[i] < 1.0 && vel < 1.0 && self.v.lc_len[i] > 6.0 && self.v.shift[i].abs() > 0.5 && (game_held || self.v.jam[i] > 2.0) {
                self.v.lc0[i] = self.v.shift[i];
                self.v.lc_p[i] = 0.0;
                self.v.lc_len[i] = 5.5;
            }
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
            let decided = now < self.v.round_t[i];
            if lanes_here >= 2 && (self.step_no as usize + i) % 12 == 0 && self.v.shift[i].abs() < 0.3 && s > 12.0 && self.v.halt[i] < 0.0 && self.v.ut[i] >= 1.0
                && (dist_end > if decided { 20.0 } else { 45.0 } || (for_turn && dist_end > ARC + 2.0))
            {
                let slow = lead != NONE && cause == C_CAR && self.v.v[lead as usize] < v0 * 0.65 && vel < v0 * 0.85;
                // (held by something of the game's standing in its lane: out round it, into any gap worth having)
                // (or round whatever it is its mind chose to go round, the queue too: mind.rs think_held)
                let round = (game_held || decided) && vel < v0 * 0.85;
                let slow = slow || round;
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
                        // (not one standing behind it half across, still in this lane: changing out of it, that one has
                        // not yet got to the lane this one would go to, and taking it for in the way there, each waited
                        // on the other)
                        let still_here = self.v.lc_from[ju] == lane && self.v.lc_p[ju] < 1.0 && self.v.shift[ju].abs() > STRADDLE && self.v.v[ju] < 0.5;
                        if self.v.lane[ju] == tl && !still_here {
                            gb = s - half - self.v.s[ju] - self.v.len[ju] * 0.5;
                            vb = self.v.v[ju];
                            break;
                        }
                        j = self.v.behind[ju];
                        guard += 1;
                    }
                    // (for a turn any gap that takes it will do; to pass, only one worth having)
                    let better = if for_turn { true } else if round { ga > 12.0 } else if slow { va > self.v.v[lead as usize] + 1.0 || ga > 35.0 } else { ga > 45.0 };
                    // (the gap it takes to go round is its own: the timid want more, the bold take less)
                    let gk = if decided && !for_turn { self.v.gap_k[i] } else { 1.0 };
                    let (need_a, need_b) = if for_turn { (2.5 + vel * 0.5, 2.5 + vb * 0.6) } else { ((5.0 + vel * 0.9) * gk, (4.0 + vb * 0.9) * gk) };
                    // (round something standing close ahead in this lane: a change short enough to clear it, sharper the
                    // closer, and none at all where there is not the room to turn out)
                    // (the game's gap is found in steps of a metre and a half, so read as the most it could be)
                    let room = if !(slow || round) || for_turn { f32::MAX } else if game_held { game_gap + 1.4 } else if lead != NONE && self.v.lane[lead as usize] == lane {
                        self.v.s[lead as usize] - self.v.len[lead as usize] * 0.5 - front
                    } else { f32::MAX };
                    if better && ga > need_a && gb > need_b && room > 2.5 && !self.game_blocks_lane(i, tl, need_a + half + 6.0, half + 4.0) && !self.hawk_beside(de, s, half) {
                        let old = self.g.lane_at(de, lane, s);
                        self.v.lane[i] = tl;
                        self.v.shift[i] += old - self.g.lane_at(de, tl, s);
                        // over 18 m at a crawl to 55 m at speed (19 to 6 degrees off the lane at most, across a 3.3 m
                        // lane), done before the turn's arc
                        self.v.lc0[i] = self.v.shift[i];
                        self.v.lc_p[i] = 0.0;
                        self.v.lc_len[i] = (10.0 + 2.4 * vel).clamp(18.0, 55.0).min((dist_end - ARC - 2.0).max(10.0));
                        if room < 20.0 {
                            self.v.lc_len[i] = self.v.lc_len[i].min((room * 1.6).max(if room < 3.5 { 4.5 } else { 5.5 }));
                        }
                        self.v.lc_from[i] = lane;
                        // going straight on, it comes out beyond the junction in the lane it is in now (left as it
                        // was, its turn there ran across the lane it had just left)
                        if nd != NONE && side == 0 {
                            self.v.next_lane[i] = Self::lane_beyond(tl, lanes_here, self.g.lanes(nd));
                        }
                    }
                }
            }
            // ---- people (and dogs) crossing this edge, or the next, and walking along its carriageway
            let lane = self.v.lane[i];
            let base = self.g.lane_at(de, lane, s) + self.v.shift[i] + self.v.pull[i];
            let right = base + self.v.dodge[i];
            let clear = self.v.wid[i] * 0.5 + 0.75;
            let look = 10.0 + vel * 2.6 + vel * vel / (2.0 * 3.0);
            // (one walking along the road: passed with this much room to the side, more the faster; how far it may move
            // over for them, in its lane, and on a road of one lane each way across the middle where nobody comes the
            // other way; and the move it wants this step)
            let pass_clear = self.v.wid[i] * 0.5 + 0.55 + vel * 0.03;
            let lw = self.g.lane_w(e);
            let (lanes_f, lanes_b) = (self.g.lanes(de), self.g.lanes(de ^ 1));
            let mut left_room = (lw * 0.5 - self.v.wid[i] * 0.5 - 0.1).max(0.0);
            let right_room = (self.g.ehw[e] - (base + self.v.wid[i] * 0.5) - 0.15).max(0.0);
            let mut over_middle: Option<bool> = None;
            let mut dodge_want = 0.0f32;
            for hop in 0..2 {
                let (ce, cd, base_g, lr) = if hop == 0 { (e, d, -front, right) } else {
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
                    let gap = base_g + along;
                    let walking = self.p.state[ku] != S_CROSS;
                    // (a hawker between the lanes, in the way of the lane change under way: it goes no further)
                    if self.p.kind[ku] == crate::ped::K_HAWK && hop == 0 && self.v.lc_p[i] < 1.0 && gap > -half * 2.0 - 0.3 && gap < 3.0 {
                        let (to, hw) = (self.g.lane_at(de, lane, s), self.v.wid[i] * 0.5 + 0.3);
                        let at = to + self.v.shift[i];
                        if lat > at.min(to) - hw && lat < at.max(to) + hw {
                            hold(0.1, vel, 0.8, C_PERSON, NONE, &mut acc, &mut cause, &mut by);
                        }
                    }
                    if walking && hop == 0 && gap > -half * 2.0 && gap < look {
                        // walking along the road: round them, or behind them
                        let rel = lat - lr;
                        if rel.abs() < pass_clear {
                            // the move over that passes them (left of them if they are right of its middle)
                            let need = if rel > 0.0 { lat - pass_clear - base } else { lat + pass_clear - base };
                            let mut ok = need <= right_room && need >= -left_room;
                            if !ok && need < 0.0 && lanes_f == 1 && lanes_b >= 1 && lane == 0 {
                                // (across the middle, where the way ahead is free of anyone coming)
                                let free = *over_middle.get_or_insert_with(|| self.oncoming_clear(de, s, gap.max(0.0) + half * 2.0 + 12.0, vel));
                                if free {
                                    left_room += lw * 0.75;
                                    ok = need >= -left_room;
                                }
                            }
                            if ok {
                                if need.abs() > dodge_want.abs() {
                                    dodge_want = need;
                                }
                                // (and not past them fast: a walking pace and some, as close as they are)
                                let cap = 3.5 + gap.max(0.0) * 0.35;
                                if vel > cap && gap < 25.0 {
                                    let a = ((cap - vel) * 0.8).max(-3.0);
                                    if a < acc {
                                        acc = a;
                                        cause = C_PERSON;
                                        by = NONE;
                                        person = k;
                                    }
                                }
                            } else if gap > -0.5 {
                                let before = acc;
                                hold(gap - 2.0, vel, 0.8, C_PERSON, NONE, &mut acc, &mut cause, &mut by);
                                if acc < before {
                                    person = k;
                                }
                            }
                        }
                    } else if !walking && gap > -0.5 && gap < look {
                        // crossing: waits until they are clear of it by a stride, and goes behind them, not at them
                        let rel = lat - lr;
                        if rel.abs() < clear + 0.3 || (rel * lv < 0.0 && rel.abs() < clear + 0.3 + lv.abs() * 2.2) {
                            let before = acc;
                            hold(gap - 1.6, vel, 0.6, C_PERSON, NONE, &mut acc, &mut cause, &mut by);
                            if acc < before {
                                person = k;
                            }
                        }
                    }
                    k = self.p.cnext[ku];
                }
            }
            if let (Some((need, _)), true) = (game_pass, dodge_want == 0.0) {
                dodge_want = need;
            }
            // a road too narrow for two to pass in their lanes (a bus and a car on a lane each of 1.8 m): with someone
            // coming the other way near, over to its own edge and onto the verge as far as it must, as Accra's drivers
            // do (they used to pass through each other). Someone walking there comes first (the walkers on the verge
            // are on the drivers' list): it goes round them, or behind them
            if dodge_want == 0.0 && lanes_f == 1 && lanes_b >= 1 && lane == 0 {
                if let Some(wj) = self.oncoming_near(de, s, 30.0 + vel * 2.0) {
                    let need = (self.v.wid[i] + wj) * 0.5 + 0.25 - lw;
                    if need > 0.0 {
                        // (onto the verge no nearer a roof or a wall than its room: walkroom.bin; none over an open drain)
                        let kr = if de & 1 == 0 { 1 } else { 0 };
                        let verge = if self.g.enowalk[e] & (4 << kr) != 0 { 0.0 } else { (self.g.room(e, kr) - 0.35).clamp(0.0, 0.6) };
                        dodge_want = need.min(right_room + verge);
                    }
                }
            }
            // the move over for someone walking on the road, or round something standing in it, by distance as a pull is
            // (and back when they are passed): at speed a gentle slope, at a crawl as hard as the wheels turn
            // (round something of the game's, it keeps turning out at a crawl even held nearly still beside it: by distance
            // alone it stood with its move half made, its nose at the obstacle's corner)
            let ds = if game_pass.is_some() && (dodge_want - self.v.dodge[i]).abs() > 0.05 { vel.max(0.5) * dt } else { vel * dt };
            let crawl = 1.0 - ((vel - 2.0) / 6.0).clamp(0.0, 1.0);
            let (most, gain, ease) = (0.14 + 0.56 * crawl, 0.25 + 0.3 * crawl, 0.035 + 0.315 * crawl);
            let want = ((dodge_want - self.v.dodge[i]) * gain).clamp(-most, most);
            self.v.dodge_k[i] += (want - self.v.dodge_k[i]).clamp(-ease * ds, ease * ds);
            self.v.dodge[i] += self.v.dodge_k[i] * ds;
            self.v.lat_k[i] += self.v.dodge_k[i];
            // ---- move
            let acc = acc.clamp(-8.5, amax);
            self.v.why[i] = cause;
            self.v.by[i] = by;
            let nv = (vel + acc * dt).max(0.0);
            let mut ns = s + (vel + nv) * 0.5 * dt;
            self.v.v[i] = nv;
            // (turning round: along the turn, standing where it ends on its new road until it is through)
            if self.v.ut[i] < 1.0 {
                self.v.ut[i] = (self.v.ut[i] + (vel + nv) * 0.5 * dt / self.v.ut_len[i]).min(1.0);
                ns = s;
            }
            if acc < -1.2 || (nv < 0.3 && cause != C_FREE) {
                self.v.flags[i] |= VF_BRAKE
            } else if acc > -0.3 {
                self.v.flags[i] &= !VF_BRAKE
            }
            // standing where it should not have to: not at a red light, and not in a queue whose head is at one
            let held = nv < 0.25 && match cause {
                C_SIGNAL | C_FREE | C_DWELL => false,
                // (behind one itself held, or in its way; and behind something of the game's standing: that counted as
                // nothing, so the car behind the player's waited for good, and the queue behind it too)
                C_CAR | C_BOX => game_held || (lead != NONE && self.v.still[lead as usize] > 0.0) || (by != NONE && self.v.still[by as usize] > 0.0),
                _ => true,
            };
            self.v.still[i] = if held { self.v.still[i] + dt } else { 0.0 };
            self.v.jam[i] = if nv > 1.5 { 0.0 } else if held { jam + dt } else { jam };
            // ---- its mind (mind.rs): held up, it thinks every half second whether to sound the horn and how, and
            // whether to go round; under way again, the horn is put away
            if held && self.v.jam[i] > 1.0 && (self.step_no as usize + i) % 10 == 0 {
                self.think_held(i);
                // (it chose to turn round: it is on the road the other way now, at its place there; the rest of this
                // step, worked out for the road it was on, would put it back where it was along that one)
                if self.v.de[i] != de {
                    self.resort(i);
                    self.place(i);
                    continue;
                }
            } else if nv > 4.0 {
                self.v.horn_s[i] = 0;
            }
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
            let k = self.v.model[i] as usize;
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
        self.honk_as(i, crate::mind::H_TAP);
    }

    /// the horn in one of its patterns (mind.rs H_*), heard by the mind's ear (no other within earshot just after)
    pub(crate) fn honk_as(&mut self, i: usize, pattern: u8) {
        self.honks += 1;
        self.mind.heard(self.v.x[i], self.v.y[i], self.t);
        if self.n_events < 8 {
            let k = self.v.kind[i];
            let voice = if k == M_MOTO { 2.0 } else if k == M_TRUCK || k == M_BUS { 1.0 } else if k == M_TROTRO { 3.0 } else { 0.0 };
            self.events[self.n_events] = [self.v.x[i], self.v.y[i], self.v.z[i] + 1.0, crate::mind::horn_voice(voice, pattern)];
            self.n_events += 1;
        }
    }
}
