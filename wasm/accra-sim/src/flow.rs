//! The far tier of traffic: the flow. Beyond the radius vehicles are simulated in, the major roads carry dots that
//! nothing simulates. Each road section in range is cut into straight pieces, and every piece, direction and lane
//! becomes one instance record whose vertex shader places a dot on the piece from the clock (src/npc/flow.ts).
//!
//! A dot rides a conveyor: places every `spacing` metres along a lane, all moving at the lane's speed. A piece knows
//! where its start lies on its conveyor, an absolute distance that carries on from one road section to the next along
//! a road, so the place that leaves one piece enters the next at the same instant: nothing jumps at a joint or at a
//! side street. Which places hold a vehicle, and what it looks like, is a hash of the place's number, so both stay
//! the vehicle's own all the way.
//!
//! Cost: a comparison a step. When the camera has moved MOVE metres (or night has come, or it has jumped) the pieces
//! round it are laid out again: the cells of the edge grid are walked outwards from the camera until the preset's cap
//! of records is reached, so the work is bounded by the cap and the nearest are kept. The host writes the ground's
//! height at the pieces' ends (decks carry their own) and takes the records as they are. Nothing is allocated after
//! construction, and nothing at all with the radius at 0.

use crate::graph::{Graph, F_HIGH, F_STUB};
use crate::util::{hash32, turn, unit, NONE};
use crate::Sim;
use wasm_bindgen::prelude::*;

/// floats a record (src/npc/flow.ts FLOW_REC, the instance buffer's stride): the piece's start (x, height, z from the
/// origin, three.js axes) and its distance along its conveyor; the piece's end and the lane's speed (m/s); the
/// conveyor's spacing (m) and `seed * 256 + share`, the share (0 .. 255) of the conveyor's places that hold a vehicle
/// where the near tier has all the vehicles it wants (the host thins them further by `fill`, see `flow_info_ptr`)
pub const REC: usize = 10;
/// a piece is at most this long (m): its two ends take the ground's height and the dot runs straight between them
const PIECE: f32 = 60.0;
/// corner points are passed over while the road stays this close to the piece (m, in plan and in a deck's height)
const TOL: f32 = 0.75;
const ZTOL: f32 = 0.4;
/// laid out again when the camera has moved this far (m), and that far beyond what is shown (src/npc/flow.ts MARGIN):
/// the move, and what the camera covers while the host spreads the heights over a few steps
const MOVE: f32 = 250.0;
const MARGIN: f32 = 350.0;
/// dots ride this far above the road (m): the ground between a piece's ends can stand above the chord
const LIFT: f32 = 1.0;
/// road classes that carry dots: motorways to tertiary roads and their links
const MAX_CLS: u8 = 9;
const MAX_LANES: u8 = 6;
/// the simulated disc leads the camera by this many seconds of its velocity (veh.rs spawn_vehicles): so does this
const LEAD: f32 = 1.5;
/// a conveyor has a place every GAPS of the mean gap between vehicles, and that share of the places is taken: the
/// gaps between dots then vary. Never closer than a piece is long, so a piece holds one place at most
const GAPS: f32 = 0.6;
/// the inner lane's speed relative to the road's cruising speed (traffic is not free-flowing)
const PACE: f32 = 0.85;

use crate::veh::{road_density, road_speed};

/// does this direction of this road section carry dots
#[inline]
fn carries(g: &Graph, de: u32) -> bool {
    let e = (de >> 1) as usize;
    g.ecls[e] <= MAX_CLS && g.eflags[e] & F_STUB == 0 && g.epn[e] >= 2 && g.lanes(de) > 0
}

#[derive(Default)]
pub struct Flow {
    radius: f32,
    /// records at most (0 = no flow)
    cap: usize,
    /// per directed edge: where it starts on its conveyor (m), and the conveyor's seed
    conv: Vec<f32>,
    seed: Vec<u16>,
    built: bool,
    night: bool,
    /// the heights of a layout are with the host
    pending: bool,
    /// where the last layout was centred
    at: (f32, f32),
    /// for the host: origin east and north, how far out the layout is complete (m), the share of the near tier's
    /// wanted vehicles its cap lets it have
    info: [f32; 4],
    n: usize,
    /// the pieces' ends, for the host to give heights: east, north, height (NaN = the ground's), 1 = the ground as it
    /// was beside a cutting
    qx: Vec<f32>,
    qy: Vec<f32>,
    qz: Vec<f32>,
    qh: Vec<u8>,
    out: Vec<f32>,
}

/// what a layout is made round
struct Ring {
    lx: f32,
    ly: f32,
    r0sq: f32,
    r1sq: f32,
    ox: f32,
    oy: f32,
    time_f: f32,
}

impl Flow {
    /// the same flow laid over a graph the street paths' edits changed (its conveyors made again)
    pub fn renew(&self, g: &Graph) -> Flow {
        Flow::new(g, self.radius, self.cap)
    }

    /// `radius`: dots out to this far (m; 0 = none); `cap`: records at most
    pub fn new(g: &Graph, radius: f32, cap: usize) -> Flow {
        let mut f = Flow { radius, cap: if radius > 0.0 { cap } else { 0 }, ..Default::default() };
        if f.cap == 0 {
            return f;
        }
        f.qx = Vec::with_capacity(2 * cap + 2);
        f.qy = Vec::with_capacity(2 * cap + 2);
        f.qz = Vec::with_capacity(2 * cap + 2);
        f.qh = Vec::with_capacity(2 * cap + 2);
        f.out = vec![0.0; cap * REC];
        // Conveyors run on from one road section into the next: each direction of each section is followed by the
        // section that carries straight on from its end (the same kind of road, the least turn, under 50 degrees),
        // and where two sections would run into the same one the straighter keeps it. Once, at load.
        let nd = g.n_edges() * 2;
        f.conv = vec![0.0; nd];
        f.seed = vec![0; nd];
        let kind = |de: u32| {
            let e = (de >> 1) as usize;
            (road_speed(g.ecls[e], g.eflags[e]).to_bits(), road_density(g.ecls[e], g.eflags[e]).to_bits())
        };
        let mut succ = vec![NONE; nd];
        let mut pred = vec![NONE; nd];
        let mut pred_turn = vec![f32::MAX; nd];
        for de in 0..nd as u32 {
            if !carries(g, de) {
                continue;
            }
            let a = g.at_de(de, g.elen[(de >> 1) as usize]);
            let heading = a.ty.atan2(a.tx);
            let node = g.end_node(de) as usize;
            let (mut best, mut least) = (NONE, 0.9f32);
            for k in g.noff[node] as usize..g.noff[node + 1] as usize {
                let o = g.nadj[k];
                if o == de ^ 1 || !carries(g, o) || kind(o) != kind(de) || g.banned(de, o) {
                    continue;
                }
                let t = turn(heading, g.nang[k]).abs();
                if t < least {
                    best = o;
                    least = t;
                }
            }
            if best != NONE && least < pred_turn[best as usize] {
                let old = pred[best as usize];
                if old != NONE {
                    succ[old as usize] = NONE;
                }
                pred[best as usize] = de;
                pred_turn[best as usize] = least;
                succ[de as usize] = best;
            }
        }
        // from each section nothing runs into, along its followers; what is left after that are rings (roundabouts)
        let mut seen = vec![false; nd];
        for pass in 0..2 {
            for de in 0..nd as u32 {
                if seen[de as usize] || !carries(g, de) || (pass == 0 && pred[de as usize] != NONE) {
                    continue;
                }
                let mut c = unit(hash32(de ^ 0x51ED_270B)) * 4096.0;
                let s = (hash32(de.wrapping_mul(0x9E37_79B9)) >> 16) as u16;
                let mut cur = de;
                while cur != NONE && !seen[cur as usize] {
                    seen[cur as usize] = true;
                    f.conv[cur as usize] = c;
                    f.seed[cur as usize] = s;
                    c += g.elen[(cur >> 1) as usize];
                    cur = succ[cur as usize];
                }
            }
        }
        f
    }

    #[inline]
    fn point(&mut self, x: f32, y: f32, z: f32, high: u8) -> u32 {
        self.qx.push(x);
        self.qy.push(y);
        self.qz.push(z);
        self.qh.push(high);
        self.qx.len() as u32 - 1
    }

    /// One road section's pieces within the ring, a record for each piece, direction and lane. A record's two heights
    /// hold the numbers of its end points until the host has given those their heights. False when the buffers are
    /// full.
    fn lay(&mut self, g: &Graph, e: usize, c: &Ring) -> bool {
        let (cls, fl) = (g.ecls[e], g.eflags[e]);
        let (p0, pn) = (g.ep0[e] as usize, g.epn[e] as usize);
        let (xs, ys, zs, cum) = (&g.px[p0..p0 + pn], &g.py[p0..p0 + pn], &g.pz[p0..p0 + pn], &g.pcum[p0..p0 + pn]);
        let len_e = g.elen[e];
        let high = (fl & F_HIGH != 0) as u8;
        let speed = road_speed(cls, fl) * PACE;
        // metres between vehicles in a lane where the near tier has all it wants; the conveyor's places; their share taken
        let gap = 1000.0 / (road_density(cls, fl) * c.time_f);
        let spacing = (gap * GAPS).max(PIECE + 2.0);
        // (more of the places taken where the activity map says the roads are busy)
        let share = ((spacing / gap * g.activity(xs[0], ys[0]).1).min(1.0) * 255.0 + 0.5) as u32;
        let lanes = [g.elf[e].min(MAX_LANES) as usize, g.elb[e].min(MAX_LANES) as usize];
        // the end of the piece before: distance along the section, its point, its height's bits
        let mut last = (-1.0f32, 0u32, 0u32);
        let mut i = 0;
        while i + 1 < pn {
            // straight on over corner points that hardly bend the road, up to a piece's length
            let mut j = i + 1;
            while j + 1 < pn {
                let k = j + 1;
                let arc = cum[k] - cum[i];
                let (dx, dy) = (xs[k] - xs[i], ys[k] - ys[i]);
                let l = (dx * dx + dy * dy).sqrt();
                let ground = zs[i].is_nan();
                if arc > PIECE || l < 1.0 || zs[k].is_nan() != ground {
                    break;
                }
                let mut straight = true;
                for m in i + 1..k {
                    let off = ((xs[m] - xs[i]) * dy - (ys[m] - ys[i]) * dx).abs() / l;
                    let rise = if ground { 0.0 } else { (zs[m] - zs[i] - (zs[k] - zs[i]) * (cum[m] - cum[i]) / arc).abs() };
                    if off > TOL || zs[m].is_nan() != ground || rise > ZTOL {
                        straight = false;
                        break;
                    }
                }
                if !straight {
                    break;
                }
                j = k;
            }
            let arc = cum[j] - cum[i];
            let parts = ((arc / PIECE).ceil() as usize).max(1);
            for q in 0..parts {
                let (t0, t1) = (q as f32 / parts as f32, (q + 1) as f32 / parts as f32);
                let (xa, ya) = (xs[i] + (xs[j] - xs[i]) * t0, ys[i] + (ys[j] - ys[i]) * t0);
                let (xb, yb) = (xs[i] + (xs[j] - xs[i]) * t1, ys[i] + (ys[j] - ys[i]) * t1);
                let (mx, my) = ((xa + xb) * 0.5 - c.lx, (ya + yb) * 0.5 - c.ly);
                let d2 = mx * mx + my * my;
                let (dx, dy) = (xb - xa, yb - ya);
                let l = (dx * dx + dy * dy).sqrt();
                if d2 < c.r0sq || d2 > c.r1sq || l < 0.3 {
                    continue;
                }
                if self.n + lanes[0] + lanes[1] > self.cap || self.qx.len() + 2 > self.qx.capacity() {
                    return false;
                }
                let (tx, ty) = (dx / l, dy / l);
                let u0 = if q == 0 { cum[i] } else { cum[i] + arc * t0 };
                let u1 = if q + 1 == parts { cum[j] } else { cum[i] + arc * t1 };
                // a deck's own height (as graph.rs deck_z: the ground's where either corner point lies on it)
                let (za, zb) = (zs[i] + (zs[j] - zs[i]) * t0, zs[i] + (zs[j] - zs[i]) * t1);
                let same = last.0 == u0 && (last.2 == za.to_bits() || (za.is_nan() && f32::from_bits(last.2).is_nan()));
                let ia = if same { last.1 } else { self.point(xa, ya, za, high) };
                let ib = self.point(xb, yb, zb, high);
                last = (u1, ib, zb.to_bits());
                for d in 0..2u32 {
                    let de = e as u32 * 2 + d;
                    // travel enters at the start: its place, point and distance along the direction; the heading
                    let (sx, sy, ex, ey, ps, pe, s0, hx, hy) =
                        if d == 0 { (xa, ya, xb, yb, ia, ib, u0, tx, ty) } else { (xb, yb, xa, ya, ib, ia, len_e - u1, -tx, -ty) };
                    let on = self.conv[de as usize] + s0;
                    let seed = self.seed[de as usize] as u32;
                    for lane in 0..lanes[d as usize] {
                        // the lane's middle, to the right of travel (east, north)
                        let off = g.lane_right_at(de, lane as u8, s0);
                        let (rx, ry) = (hy * off, -hx * off);
                        let r = &mut self.out[self.n * REC..self.n * REC + REC];
                        r[0] = sx + rx - c.ox;
                        r[1] = ps as f32;
                        r[2] = c.oy - (sy + ry);
                        // each lane its own conveyor: out of step with its neighbour, the inner lanes faster
                        r[3] = on - lane as f32 * 0.381_966 * spacing;
                        r[4] = ex + rx - c.ox;
                        r[5] = pe as f32;
                        r[6] = c.oy - (ey + ry);
                        r[7] = speed * (1.06 - 0.09 * lane as f32);
                        r[8] = spacing;
                        r[9] = (((seed + lane as u32 * 0x9E5) & 0xFFFF) * 256 + share) as f32;
                        self.n += 1;
                    }
                }
            }
            i = j;
        }
        true
    }
}

impl Sim {
    /// Lay the flow out again if it is due. -1: nothing to do; otherwise the number of points awaiting heights.
    fn flow_layout(&mut self) -> i32 {
        let (cam, cfg) = (self.cam, self.cfg);
        if self.flow.cap == 0 || cfg.veh_cap == 0 || cam.agl >= cfg.veh_agl {
            return -1;
        }
        let (lx, ly) = (cam.x + cam.vx * LEAD, cam.y + cam.vy * LEAD);
        let night = cam.night > 0.5;
        if self.flow.built && self.flow.night == night && (lx - self.flow.at.0).powi(2) + (ly - self.flow.at.1).powi(2) < MOVE * MOVE {
            return -1;
        }
        let time_f = if night { 0.45 } else { 1.0 };
        let rt = cfg.veh_radius;
        let Sim { g, flow: f, e_stamp, scan, .. } = self;
        let grid = &g.grid;
        // What the near tier wants within its radius (veh.rs spawn_vehicles) against its cap: where the cap holds it
        // short, the host thins the far tier out by the same share, so the roads do not look busier beyond the seam
        *scan = scan.wrapping_add(1);
        let mut want = 0.0f32;
        for j in grid.row(ly - rt)..=grid.row(ly + rt) {
            for i in grid.col(lx - rt)..=grid.col(lx + rt) {
                for &e in grid.cell_items(i, j) {
                    let e = e as usize;
                    if e_stamp[e] == *scan {
                        continue;
                    }
                    e_stamp[e] = *scan;
                    let (cls, fl, len) = (g.ecls[e], g.eflags[e], g.elen[e]);
                    let (p0, pn) = (g.ep0[e] as usize, g.epn[e] as usize);
                    if cls > 13 || fl & F_STUB != 0 || len < 9.0 || pn < 2 {
                        continue;
                    }
                    let mut inside = 0.0f32;
                    for k in [p0, p0 + pn / 2, p0 + pn - 1] {
                        if (g.px[k] - lx).powi(2) + (g.py[k] - ly).powi(2) < rt * rt {
                            inside += 1.0;
                        }
                    }
                    want += road_density(cls, fl) * g.activity(g.px[p0], g.py[p0]).1 * (g.elf[e] as f32 + g.elb[e] as f32) * len * inside;
                }
            }
        }
        want *= time_f * 0.001 / 3.0;
        let fill = (cfg.veh_cap as f32 / want.max(1.0)).clamp(0.35, 1.0);

        // the ring: from inside where the dots fade in (less what the camera may move before the next layout) to
        // beyond where they fade out (plus the same)
        let (r0, r1) = ((0.9 * rt - MARGIN).max(0.0), f.radius + MARGIN);
        let c = Ring { lx, ly, r0sq: r0 * r0, r1sq: r1 * r1, ox: (lx / 64.0).round() * 64.0, oy: (ly / 64.0).round() * 64.0, time_f };
        f.qx.clear();
        f.qy.clear();
        f.qz.clear();
        f.qh.clear();
        f.n = 0;
        *scan = scan.wrapping_add(1);
        // cells in square rings outwards from the camera's, so that what does not fit under the cap is the farthest
        let cell = grid.cell;
        let (ci, cj) = (((lx - grid.x0) / cell).floor() as isize, ((ly - grid.y0) / cell).floor() as isize);
        let rings = (r1 / cell).ceil() as isize + 1;
        let mut reach = r1;
        'rings: for k in 0..=rings {
            for dj in -k..=k {
                let j = cj + dj;
                if j < 0 || j >= grid.h as isize {
                    continue;
                }
                let step = if dj.abs() == k { 1 } else { 2 * k };
                let mut di = -k;
                while di <= k {
                    let i = ci + di;
                    di += step.max(1);
                    if i < 0 || i >= grid.w as isize {
                        continue;
                    }
                    let (mx, my) = (grid.x0 + (i as f32 + 0.5) * cell - lx, grid.y0 + (j as f32 + 0.5) * cell - ly);
                    let d = (mx * mx + my * my).sqrt();
                    if d - cell * 0.7072 > r1 || d + cell * 0.7072 < r0 {
                        continue;
                    }
                    for &e in grid.cell_items(i as usize, j as usize) {
                        let e = e as usize;
                        if e_stamp[e] == *scan {
                            continue;
                        }
                        e_stamp[e] = *scan;
                        if g.ecls[e] > MAX_CLS || g.eflags[e] & F_STUB != 0 || g.epn[e] < 2 {
                            continue;
                        }
                        if !f.lay(g, e, &c) {
                            // full: every cell of the rings before this one has been laid out
                            reach = (k - 1).max(0) as f32 * cell;
                            break 'rings;
                        }
                    }
                }
            }
        }
        f.built = true;
        f.night = night;
        f.pending = true;
        f.at = (lx, ly);
        f.info = [c.ox, c.oy, reach, fill];
        f.qx.len() as i32
    }
}

#[wasm_bindgen]
impl Sim {
    /// The far traffic (src/npc/flow.ts), asked after a step: -1 while the instance records stand; otherwise they
    /// have been laid out again round the camera and this many end points await a height (east in `flow_qx`, north in
    /// `flow_qy`; `flow_qz` NaN where the host is to write its terrain's height, a deck's own elsewhere; `flow_qh` = 1
    /// where the ground as it was beside a cutting is meant). Then `flow_commit`.
    pub fn flow_begin(&mut self) -> i32 { self.flow_layout() }
    /// the heights are written: finish the records (`flow_ptr`, REC floats each) and say how many there are
    pub fn flow_commit(&mut self) -> usize {
        let f = &mut self.flow;
        if !f.pending {
            return f.n;
        }
        f.pending = false;
        for k in 0..f.n {
            for o in [1, 5] {
                let z = f.qz.get(f.out[k * REC + o] as usize).copied().unwrap_or(0.0);
                // (never a NaN to the GPU: one in a position is a black frame once bloom has it)
                f.out[k * REC + o] = if z.is_finite() { z + LIFT } else { LIFT };
            }
        }
        f.n
    }
    pub fn flow_qx_ptr(&self) -> *const f32 { self.flow.qx.as_ptr() }
    pub fn flow_qy_ptr(&self) -> *const f32 { self.flow.qy.as_ptr() }
    pub fn flow_qz_ptr(&mut self) -> *mut f32 { self.flow.qz.as_mut_ptr() }
    pub fn flow_qh_ptr(&self) -> *const u8 { self.flow.qh.as_ptr() }
    pub fn flow_ptr(&self) -> *const f32 { self.flow.out.as_ptr() }
    /// floats the record buffer holds at most (the cap times REC)
    pub fn flow_len(&self) -> usize { self.flow.out.len() }
    /// four floats about the last layout: its origin east and north (the records are relative to it), how far from
    /// the camera it is complete (m; short of the radius only when the cap cut it), and the share of its wanted
    /// vehicles the near tier's cap leaves it (the far tier is thinned by the same)
    pub fn flow_info_ptr(&self) -> *const f32 { self.flow.info.as_ptr() }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    /// Layouts over the real lane graph at each preset's numbers: counts, time, and the records' sanity.
    ///   FLOW_GRAPH=/path/to/traffic.raw cargo test --release flow -- --ignored --nocapture
    #[test]
    #[ignore]
    fn layouts() {
        let data = std::fs::read(std::env::var("FLOW_GRAPH").expect("FLOW_GRAPH")).expect("traffic.raw");
        let places = [("cbd", 2145.0f32, -6097.0f32), ("circle", 510.0, -4468.0), ("tetteh quarshie", 4930.0, 1471.0), ("kaneshie", -2500.0, -5000.0)];
        for (name, veh, rt, rf, cap) in [("low", 120.0f32, 450.0f32, 1500.0f32, 5400.0f32), ("medium", 220.0, 600.0, 2500.0, 9000.0),
            ("high", 380.0, 800.0, 3500.0, 12600.0), ("ultra", 600.0, 1100.0, 5000.0, 18000.0)] {
            let cfg = [veh, rt, 0.0, 0.0, 0.0, 0.0, 256.0, 48.0, 2.0, 0.0, 2500.0, 0.0, 0.0, rf, cap];
            let t0 = Instant::now();
            let mut sim = Sim::new(&data, &cfg, &[], &[], &[], 7);
            assert!(sim.ok());
            let load = t0.elapsed().as_secs_f64() * 1e3;
            for night in [0.0f32, 1.0] {
                for &(place, x, y) in &places {
                    let (mut ms, mut n, mut points) = (f64::MAX, 0, 0);
                    // (a layout is due each time: the camera comes from far away)
                    for round in 0..5 {
                        sim.step(0.05, 0.0, x + 9000.0, y, 300.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.5, 300.0, night);
                        assert!(sim.flow_begin() >= 0 || round == 0);
                        sim.flow_commit();
                        sim.step(0.05, 0.0, x, y, 300.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.5, 300.0, night);
                        let t = Instant::now();
                        points = sim.flow_begin();
                        assert!(points >= 0);
                        for z in sim.flow.qz.iter_mut() {
                            if z.is_nan() {
                                *z = 20.0;
                            }
                        }
                        let was = n;
                        n = sim.flow_commit();
                        assert!(round == 0 || n == was, "a layout at the same place came out differently: {was} then {n} records");
                        ms = ms.min(t.elapsed().as_secs_f64() * 1e3);
                    }
                    let f = &sim.flow;
                    assert!(n <= f.cap && f.out[..n * REC].iter().all(|v| v.is_finite()));
                    let mut shown = 0.0f32;
                    for r in f.out[..n * REC].chunks_exact(REC) {
                        let len = ((r[4] - r[0]).powi(2) + (r[6] - r[2]).powi(2)).sqrt();
                        assert!(len <= PIECE + 1.0 && r[8] >= len && r[7] > 0.0, "piece {len} m, spacing {}, speed {}", r[8], r[7]);
                        shown += len / r[8] * (r[9] % 256.0) / 255.0 * f.info[3];
                    }
                    println!("{name:6} {place:16} night {night}: {n:5} records ({} kB), {points:5} points, about {shown:5.0} dots, reach {:4.0} m, fill {:.2}, {ms:.2} ms (load {load:.0} ms)",
                        n * REC * 4 / 1000, f.info[2], f.info[3]);
                }
            }
        }
    }
}
