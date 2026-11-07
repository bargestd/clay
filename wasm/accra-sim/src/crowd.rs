//! People keeping out of each other's way (Kobina, 25 Oct 2026: "humans walking through humans and cars"). Each step
//! everyone is put in a hashed grid of 4 m cells; then whoever is on the move looks a couple of metres ahead and moves
//! over, across the way they go, from anyone in it (two meeting head-on both keep right, as they drive here), within the
//! sidewalk they are on; and anyone closer than an arm's length to another is eased apart. The game's player on foot
//! (game.rs, an obstacle of the person kind) is one of the crowd. Vehicles also hold back for anyone of the crowd who
//! stands in their path (veh.rs, crowd_in_path), whatever they are doing: waiting at a corner a turn cuts, walking along
//! the carriageway, wandering out of a market.
//!
//! The offset each one keeps is eased, so nobody jumps: it is added to where their own rules put them.
//!
//! What stands in the way ahead is gone round as a box, not felt as a point (Kobina, 7 Nov 2026: NPCs "can't tell if
//! something is an obstacle ... attempt to walk through cars or motor bikes, or bikes parked on their path ... through
//! knocked down obstacles poles, street an traffic lights, trees"): the game's vehicles left standing, its people down
//! and the things it knocked down (game.rs obstacles), the parked cars, and the street's vehicles standing still. Each
//! one ahead within BOX_AHEAD is a span across their way that their body must keep out of; they move over to the
//! nearest place clear of every span (nearest to where they are now, so they do not swap sides), within the room they
//! have: their sidewalk, and BOX_ROAD further into the road to get round something on it. With no such place they are
//! stuck (`stuck`, counted in steps), and the caller sends them across the road or back the way they came.
//!
//! Cost: a counting sort of the people a step (two passes over them, one table of BUCKETS + 1 counts) and of the parked
//! cars (one of PK_BUCKETS + 1), then per person nine buckets looked into (a few people each), the vehicles' grid round
//! them and, for one on the move, the game's obstacles (OB_CAP at most, a distance test each) and nine buckets of parked
//! cars; per moving vehicle the buckets along its short path. Nothing allocated.

use crate::game::{OB_REC, OK_PERSON};
use crate::ped::{K_STRAY, PF_GAME};
use crate::util::{hash32, NONE};
use crate::veh::{boxes_meet, VCELL};
use crate::{Sim, STEP};

/// the grid's cells (m) and buckets (a power of two)
const CELL: f32 = 4.0;
const BUCKETS: usize = 4096;
/// how far ahead someone walking looks (m), how far across from their line another must be to be passed (m), and the
/// most they move over (m)
const AHEAD: f32 = 2.4;
const ROOM: f32 = 0.62;
const MOST: f32 = 0.75;
/// and out of a vehicle's body (m)
const MOST_OUT: f32 = 1.8;
/// closer than this between middles, two are eased apart (m)
const SPACE: f32 = 0.6;
/// what is kept, a step, with nobody near (about a second to come back to where the rules put them)
const BACK: f32 = 0.94;
/// boxes in the way: how far ahead they are seen (m), how much room a body keeps from one (m, from its middle), how
/// far into the road beyond their sidewalk someone steps to get round one (m), how far over someone with no sidewalk
/// (crossing, wandering) moves at most (m), how many are kept at once, and how fast they move over for one (m/s)
const BOX_AHEAD: f32 = 3.6;
const BOX_ROOM: f32 = 0.42;
const BOX_ROAD: f32 = 1.8;
const BOX_FREE: f32 = 2.6;
const BOX_N: usize = 10;
const BOX_RATE: f32 = 1.7;
/// the parked cars' grid: its cells (m) and buckets (a power of two)
const PK_CELL: f32 = 8.0;
const PK_BUCKETS: usize = 1024;

pub struct Crowd {
    /// a bucket's people: its first entry in `items` (BUCKETS + 1 of them), and each person's bucket
    start: Vec<u32>,
    fill: Vec<u32>,
    items: Vec<u32>,
    bucket: Vec<u32>,
    /// the offset each keeps (east, north), and whose it is (their seed: a slot taken by someone new starts at none)
    pub ox: Vec<f32>,
    pub oy: Vec<f32>,
    who: Vec<u32>,
    /// steps in a row each person has found no way round what is in their way (crowd_offset)
    pub stuck: Vec<u8>,
    /// the parked cars this step, by bucket of PK_CELL m: a bucket's first entry in `pk_items`
    pk_start: Vec<u32>,
    pk_fill: Vec<u32>,
    pk_items: Vec<u32>,
}

impl Crowd {
    pub fn new(cap: usize, park_cap: usize) -> Crowd {
        Crowd { start: vec![0; BUCKETS + 1], fill: vec![0; BUCKETS], items: vec![0; cap.max(1)], bucket: vec![NONE; cap.max(1)], ox: vec![0.0; cap.max(1)],
            oy: vec![0.0; cap.max(1)], who: vec![0; cap.max(1)], stuck: vec![0; cap.max(1)], pk_start: vec![0; PK_BUCKETS + 1], pk_fill: vec![0; PK_BUCKETS],
            pk_items: vec![0; park_cap.max(1)] }
    }
}

#[inline]
fn pk_bucket(i: i32, j: i32) -> usize {
    (hash32((i as u32).wrapping_mul(0x9E37_79B1) ^ (j as u32)) as usize) & (PK_BUCKETS - 1)
}

#[inline]
fn bucket_of(x: f32, y: f32) -> usize {
    let (i, j) = ((x / CELL).floor() as i32, (y / CELL).floor() as i32);
    (hash32((i as u32).wrapping_mul(0x9E37_79B1) ^ (j as u32)) as usize) & (BUCKETS - 1)
}

impl Sim {
    /// the grid of everyone in the street this step (not those the game holds)
    pub(crate) fn crowd_build(&mut self) {
        let (p, c) = (&self.p, &mut self.cw);
        c.start.iter_mut().for_each(|v| *v = 0);
        for i in 0..p.hi {
            if !p.alive[i] || p.flags[i] & PF_GAME != 0 {
                c.bucket[i] = NONE;
                continue;
            }
            let b = bucket_of(p.x[i], p.y[i]);
            c.bucket[i] = b as u32;
            c.start[b + 1] += 1;
        }
        for b in 0..BUCKETS {
            c.start[b + 1] += c.start[b];
            c.fill[b] = c.start[b];
        }
        for i in 0..p.hi {
            let b = c.bucket[i];
            if b != NONE {
                c.items[c.fill[b as usize] as usize] = i as u32;
                c.fill[b as usize] += 1;
            }
        }
        // (the parked cars, for those walking past them)
        let k = &self.k;
        c.pk_start.iter_mut().for_each(|v| *v = 0);
        let n = k.n.min(c.pk_items.len());
        for q in 0..n {
            c.pk_start[pk_bucket((k.x[q] / PK_CELL).floor() as i32, (k.y[q] / PK_CELL).floor() as i32) + 1] += 1;
        }
        for b in 0..PK_BUCKETS {
            c.pk_start[b + 1] += c.pk_start[b];
            c.pk_fill[b] = c.pk_start[b];
        }
        for q in 0..n {
            let b = pk_bucket((k.x[q] / PK_CELL).floor() as i32, (k.y[q] / PK_CELL).floor() as i32);
            c.pk_items[c.pk_fill[b] as usize] = q as u32;
            c.pk_fill[b] += 1;
        }
    }

    /// The offset person `i` keeps from the crowd this step (east, north), eased from the last. `moving`: they walk
    /// the way they face (and pass those ahead); `side`: for someone walking along a road, their outward way across it
    /// (unit east, north) and how far they may move over inwards and outwards from where their rules put them
    pub(crate) fn crowd_offset(&mut self, i: usize, moving: bool, side: Option<(f32, f32, f32, f32)>) -> (f32, f32) {
        let p = &self.p;
        if self.cw.who[i] != p.seed[i] {
            self.cw.who[i] = p.seed[i];
            self.cw.ox[i] = 0.0;
            self.cw.oy[i] = 0.0;
        }
        let (x, y) = (p.x[i], p.y[i]);
        let (fx, fy) = (p.h[i].sin(), -p.h[i].cos());
        // (left of the way they face)
        let (lx, ly) = (-fy, fx);
        let (cur_x, cur_y) = (self.cw.ox[i], self.cw.oy[i]);
        // what they keep drifts back to nothing (their own rules' place) unless someone keeps them off it
        let (mut wx, mut wy) = (cur_x * BACK, cur_y * BACK);
        let feel = |dx: f32, dy: f32, wx: &mut f32, wy: &mut f32| {
            let d2 = dx * dx + dy * dy;
            if d2 > (AHEAD + 0.3) * (AHEAD + 0.3) || d2 < 1e-6 {
                return;
            }
            if moving {
                // ahead and in the way: over to the side away from them, more the nearer; dead ahead, to the right
                let ahead = dx * fx + dy * fy;
                let lat = dx * lx + dy * ly;
                if ahead > -0.2 && ahead < AHEAD && lat.abs() < ROOM {
                    let s = if lat.abs() < 0.1 { -1.0 } else { -lat.signum() };
                    let k = (ROOM - lat.abs()) * (1.0 - ahead.max(0.0) / AHEAD).min(1.0) * 0.35;
                    *wx += lx * s * k;
                    *wy += ly * s * k;
                }
            }
            if d2 < SPACE * SPACE {
                let d = d2.sqrt();
                *wx -= dx / d * (SPACE - d) * 0.5;
                *wy -= dy / d * (SPACE - d) * 0.5;
            }
        };
        let (ci, cj) = ((x / CELL).floor() as i32, (y / CELL).floor() as i32);
        for j in cj - 1..=cj + 1 {
            for ii in ci - 1..=ci + 1 {
                let b = (hash32((ii as u32).wrapping_mul(0x9E37_79B1) ^ (j as u32)) as usize) & (BUCKETS - 1);
                for q in self.cw.start[b] as usize..self.cw.start[b + 1] as usize {
                    let k = self.cw.items[q] as usize;
                    // (not a dog, for a person; nor anyone on another level: a bridge over them)
                    if k == i || p.kind[k] == K_STRAY && p.kind[i] != K_STRAY || (p.z[k] - p.z[i]).abs() > 2.5 {
                        continue;
                    }
                    feel(p.x[k] - x, p.y[k] - y, &mut wx, &mut wy);
                }
            }
        }
        // (the game's player on foot, and its people down: game.rs)
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * crate::game::OB_REC..];
            if o[9] == crate::game::OK_PERSON {
                feel(o[0] - x, o[1] - y, &mut wx, &mut wy);
            }
        }
        // out of a vehicle's body they find themselves in (one that stopped for them a moment late, at a corner its turn
        // cuts), by its nearest side: the grid of vehicles the last step made (veh.rs build_vgrid)
        let mut in_car = false;
        let (v, n_vg) = (&self.v, self.vg_n as i32);
        let (gi, gj) = (((x - self.vg_x0) / VCELL).floor() as i32, ((y - self.vg_y0) / VCELL).floor() as i32);
        for cj in (gj - 1).max(0)..=(gj + 1).min(n_vg - 1) {
            for ci in (gi - 1).max(0)..=(gi + 1).min(n_vg - 1) {
                let c = (cj * n_vg + ci) as usize;
                for q in self.vg_start[c] as usize..self.vg_start[c + 1] as usize {
                    let j = self.vg_items[q] as usize;
                    if !v.alive[j] || (v.z[j] - p.z[i]).abs() > 2.5 {
                        continue;
                    }
                    let (dx, dy, f, g) = (x - v.x[j], y - v.y[j], v.fe[j], v.fn_[j]);
                    let (along, lat) = (dx * f + dy * g, -dx * g + dy * f);
                    let (ha, hb) = (v.len[j] * 0.5 + 0.3, v.wid[j] * 0.5 + 0.3);
                    if along.abs() < ha && lat.abs() < hb {
                        let (pa, pb) = (ha - along.abs(), hb - lat.abs());
                        if pb <= pa {
                            wx += -g * lat.signum() * pb;
                            wy += f * lat.signum() * pb;
                        } else {
                            wx += f * along.signum() * pa;
                            wy += g * along.signum() * pa;
                        }
                        in_car = true;
                    }
                }
            }
        }
        // ---- what stands in their way ahead, as boxes (see the top): the move across their way, from their rules' line,
        // that clears them all, or none
        let mut shift: Option<f32> = None;
        let mut stuck = false;
        if moving && self.street_off & 1 == 0 {
            let (ax, ay, lo, hi) = match side { Some((nx, ny, lo, hi)) => (nx, ny, lo - BOX_ROAD, hi), None => (lx, ly, -BOX_FREE, BOX_FREE) };
            // (their rules' line where they are: their place less the offset they keep)
            let (rx0, ry0) = (x - cur_x, y - cur_y);
            let mut iv = [(0.0f32, 0.0f32); BOX_N];
            let mut n = 0usize;
            let mut add = |cx: f32, cy: f32, f0: f32, f1: f32, hl: f32, hw: f32| {
                let (dx, dy) = (cx - x, cy - y);
                if n >= BOX_N || dx * dx + dy * dy > (BOX_AHEAD + hl + hw + 0.5).powi(2) {
                    return;
                }
                let (g0, g1) = (-f1, f0);
                let ahead = dx * fx + dy * fy;
                let ext_a = (f0 * fx + f1 * fy).abs() * hl + (g0 * fx + g1 * fy).abs() * hw;
                if ahead + ext_a < -0.1 || ahead - ext_a > BOX_AHEAD {
                    return;
                }
                let c = (cx - rx0) * ax + (cy - ry0) * ay;
                let ext = (f0 * ax + f1 * ay).abs() * hl + (g0 * ax + g1 * ay).abs() * hw;
                iv[n] = (c - ext - BOX_ROOM, c + ext + BOX_ROOM);
                n += 1;
            };
            // (the game's: its vehicles standing, its people down, what it knocked down; the player on foot is felt above)
            for k in 0..self.gm.n {
                let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
                if (o[2] - p.z[i]).abs() > 2.5 || o[7].abs() + o[8].abs() > 0.7 || (o[9] == OK_PERSON && o[5] < 0.5) {
                    continue;
                }
                add(o[0], o[1], o[3], o[4], o[5], o[6]);
            }
            // (the parked cars round them)
            let (pi, pj) = ((x / PK_CELL).floor() as i32, (y / PK_CELL).floor() as i32);
            let pk = &self.k;
            for jj in pj - 1..=pj + 1 {
                for ii in pi - 1..=pi + 1 {
                    let b = pk_bucket(ii, jj);
                    for q in self.cw.pk_start[b] as usize..self.cw.pk_start[b + 1] as usize {
                        let q = self.cw.pk_items[q] as usize;
                        if q >= pk.n || (pk.z[q] - p.z[i]).abs() > 2.5 {
                            continue;
                        }
                        let m = pk.model[q] as usize;
                        add(pk.x[q], pk.y[q], pk.h[q].sin(), -pk.h[q].cos(), self.model_len[m] * 0.5, self.model_wid[m] * 0.5);
                    }
                }
            }
            // (the street's vehicles standing still: in a queue, at a stop, turned out round something)
            for cj in (gj - 1).max(0)..=(gj + 1).min(n_vg - 1) {
                for ci in (gi - 1).max(0)..=(gi + 1).min(n_vg - 1) {
                    let c = (cj * n_vg + ci) as usize;
                    for q in self.vg_start[c] as usize..self.vg_start[c + 1] as usize {
                        let j = self.vg_items[q] as usize;
                        if !v.alive[j] || v.v[j] > 0.3 || (v.z[j] - p.z[i]).abs() > 2.5 {
                            continue;
                        }
                        add(v.x[j], v.y[j], v.fe[j], v.fn_[j], v.len[j] * 0.5, v.wid[j] * 0.5);
                    }
                }
            }
            if n > 0 {
                let free = |sv: f32| sv >= lo && sv <= hi && iv[..n].iter().all(|&(a, b)| sv <= a || sv >= b);
                if !free(0.0) {
                    // (the clear place nearest where they are now across their way)
                    let now = cur_x * ax + cur_y * ay;
                    let mut best: Option<f32> = None;
                    for &(a, b) in iv[..n].iter() {
                        for c in [a - 0.01, b + 0.01] {
                            if free(c) && best.is_none_or(|bb| (c - now).abs() < (bb - now).abs()) {
                                best = Some(c);
                            }
                        }
                    }
                    match best {
                        Some(c) => shift = Some(c),
                        None => stuck = true,
                    }
                }
            }
        }
        // (inside a vehicle's body they step out of it first, below: not stuck)
        let stuck = stuck && !in_car;
        self.cw.stuck[i] = if stuck { self.cw.stuck[i].saturating_add(1) } else { 0 };
        let most = if in_car { MOST_OUT } else { MOST };
        let l = (wx * wx + wy * wy).sqrt();
        if l > most {
            wx *= most / l;
            wy *= most / l;
        }
        // (walking along a road: across it no further than the sidewalk lets them, and little along it; round a box as
        // far as it takes)
        if let Some((nx, ny, lo, hi)) = side {
            // (inside a vehicle's body: out of it by its nearest side, into the road or along it if that is the way out,
            // never into the wall behind them. Held to their sidewalk and a third along, a car that stopped over someone
            // waiting at a corner with a wall at their back kept them inside it)
            let across = shift.unwrap_or_else(|| (wx * nx + wy * ny).clamp(if in_car { lo - BOX_ROAD } else { lo }, hi));
            let along = (wx * -ny + wy * nx) * if in_car { 1.0 } else { 0.3 };
            wx = nx * across - ny * along;
            wy = ny * across + nx * along;
        } else if let Some(sv) = shift {
            let along = wx * fx + wy * fy;
            wx = lx * sv + fx * along;
            wy = ly * sv + fy * along;
        }
        // eased: at most a little over a metre a second of moving over (out of a vehicle's way, a quick step; round
        // something in the way, a little quicker)
        let r = if in_car { 2.5 } else if shift.is_some() { BOX_RATE } else { 1.2 } * STEP;
        let (dx, dy) = (wx - cur_x, wy - cur_y);
        let d = (dx * dx + dy * dy).sqrt();
        let k = if d > r { r / d } else { 1.0 };
        self.cw.ox[i] = cur_x + dx * k;
        self.cw.oy[i] = cur_y + dy * k;
        (self.cw.ox[i], self.cw.oy[i])
    }

    /// Someone of the crowd in vehicle `i`'s path within `reach` metres (its body exactly, no room added): how far it can
    /// go before it would touch them, and how fast they go along its way (one walking ahead of it in its lane is followed
    /// at their pace, which keeps it rolling and so moving over to pass them: held as if they stood, it stopped behind
    /// them and could not move across). Only for one on the move; the buckets along its path.
    pub(crate) fn crowd_in_path(&mut self, i: usize, reach: f32, path: &[f32]) -> Option<(f32, f32)> {
        let v = &self.v;
        let (hl, hw) = (v.len[i] * 0.5, v.wid[i] * 0.5);
        let p = &self.p;
        // the places on its path within reach, and the box round them all
        let mut n = 0;
        let (mut x0, mut y0, mut x1, mut y1) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
        while n < path.len() / 5 && path[n * 5 + 4] <= reach + 1e-3 {
            let (x, y) = (path[n * 5], path[n * 5 + 1]);
            x0 = x0.min(x);
            x1 = x1.max(x);
            y0 = y0.min(y);
            y1 = y1.max(y);
            n += 1;
        }
        if n == 0 {
            return None;
        }
        let r = hl + 0.4;
        let (x0, y0, x1, y1) = (x0 - r, y0 - r, x1 + r, y1 + r);
        let mut best: Option<(f32, f32)> = None;
        let (fe, fnn) = (self.v.fe[i], self.v.fn_[i]);
        for j in (y0 / CELL).floor() as i32..=(y1 / CELL).floor() as i32 {
            for ii in (x0 / CELL).floor() as i32..=(x1 / CELL).floor() as i32 {
                let b = (hash32((ii as u32).wrapping_mul(0x9E37_79B1) ^ (j as u32)) as usize) & (BUCKETS - 1);
                for q in self.cw.start[b] as usize..self.cw.start[b + 1] as usize {
                    let m = self.cw.items[q] as usize;
                    let (px, py) = (p.x[m], p.y[m]);
                    if px < x0 || px > x1 || py < y0 || py > y1 || (p.z[m] - v.z[i]).abs() > 2.5 {
                        continue;
                    }
                    let mut last = 0.0;
                    for k in 0..n {
                        let s = &path[k * 5..k * 5 + 5];
                        if best.is_some_and(|b| last >= b.0) {
                            break;
                        }
                        if boxes_meet(s[0], s[1], s[2], s[3], hl, hw, px, py, 1.0, 0.0, 0.25, 0.25) {
                            // (their pace along its way: walking ahead of it, or not at all for one crossing or standing)
                            let along = if p.state[m] == 0 { (p.h[m].sin() * fe - p.h[m].cos() * fnn) * p.speed[m] } else { 0.0 };
                            if best.is_none_or(|b| last < b.0) {
                                best = Some((last, along.max(0.0)));
                            }
                            break;
                        }
                        last = s[4];
                    }
                }
            }
        }
        best
    }
}
