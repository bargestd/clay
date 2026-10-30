//! Routes on the roads, for the minimap's route guide (src/workers/minimap.worker.ts). The roads are the lane graph's
//! (pipeline traffic.py -> traffic.bin): its nodes, the edges between them and their points, fed in as the file is
//! unpacked (`feed`) and kept compact; what follows them in the file is never read. A place finds its nearest road
//! through a 250 m grid; a route is A* from the player's road to the waypoint's, by time when driving (one-way streets
//! one way only) and by distance on foot (either way, motorways avoided). A node's search state is stamped with the
//! search it belongs to, so nothing is cleared between searches; the buffers are kept and reused.
use std::cmp::Reverse;
use std::collections::BinaryHeap;
use wasm_bindgen::prelude::*;

/// the grid over the roads (m)
const CELL: f32 = 250.0;
const F_ONEWAY: u8 = 1;
const NONE: u32 = u32::MAX;
/// a node reached straight from the start, along the start's road
const START: u32 = u32::MAX - 1;
/// reading the file: its stages, and done or failed
const S_DONE: u8 = 6;
const S_FAIL: u8 = 7;
/// driving: seconds a metre by road class (pipeline roads.CLS: motorway, trunk, primary, secondary, tertiary, their
/// links, unclassified, residential, living street, service), and the fastest, for the estimate
const INV_SPEED: [f32; 16] = [
    1.0 / 22.0, 1.0 / 18.0, 1.0 / 14.0, 1.0 / 12.0, 1.0 / 10.0, 1.0 / 14.0, 1.0 / 12.0, 1.0 / 10.0,
    1.0 / 9.0, 1.0 / 8.0, 1.0 / 7.0, 1.0 / 6.0, 1.0 / 4.0, 1.0 / 4.0, 1.0 / 4.0, 1.0 / 4.0,
];
const FASTEST: f32 = 1.0 / 22.0;
/// on foot: a metre of motorway or its slip roads counts this many (and is this many m further when finding the
/// nearest road)
const FOOT_MOTORWAY: f32 = 4.0;
const FOOT_SNAP: f32 = 20.0;
/// a place's roads: the nearest, and others up to this much further (m: the far side of a dual carriageway), at most
/// MAX_NEAR; driving, a metre walked between the place and its road counts as this many seconds
const SIDE: f32 = 20.0;
const MAX_NEAR: usize = 4;
const WALK: f32 = 1.0 / 1.4;

#[inline]
fn motorway(cls: u8) -> bool {
    cls == 0 || cls == 5
}

#[inline]
fn u32le(d: &[u8], o: usize) -> u32 {
    u32::from_le_bytes([d[o], d[o + 1], d[o + 2], d[o + 3]])
}

/// where a place meets a road near it: the edge, how far along it (m), the point, and how far the place is from it
#[derive(Clone, Copy)]
struct Snap {
    e: usize,
    along: f32,
    x: f32,
    y: f32,
    d: f32,
}

#[wasm_bindgen]
pub struct Roads {
    // the file as it is fed in: bytes not read yet, the stage and the records read in it
    buf: Vec<u8>,
    stage: u8,
    at: usize,
    counts: usize,
    nn: usize,
    ne: usize,
    np: usize,
    // (the steps: the edge they belong to, how many it has left, and the point reached, dm)
    de: usize,
    dleft: u32,
    cx: i32,
    cy: i32,
    // nodes (m)
    nx: Vec<f32>,
    ny: Vec<f32>,
    // edges: their nodes, points (first and count), class, one way, length (m)
    ea: Vec<u32>,
    eb: Vec<u32>,
    ep0: Vec<u32>,
    epn: Vec<u16>,
    ecls: Vec<u8>,
    eone: Vec<u8>,
    elen: Vec<f32>,
    // points: each edge's first (dm), and then every edge's steps (dm, x and y), edge e's from ep0[e] - e
    fx: Vec<i32>,
    fy: Vec<i32>,
    step: Vec<i16>,
    // the points' bounds (dm)
    bx0: i32,
    by0: i32,
    bx1: i32,
    by1: i32,
    // a node's edges (adj[adj0[n]..adj0[n + 1]]): e << 1, and | 1 where the edge leaves the node by its end b
    adj0: Vec<u32>,
    adj: Vec<u32>,
    // the grid: a cell's edges are cell[cell0[c]..cell0[c + 1]]
    gx0: f32,
    gy0: f32,
    gw: usize,
    gh: usize,
    cell0: Vec<u32>,
    cell: Vec<u32>,
    // the search: a node's stamp (search << 1, | 1 once settled), cost so far, how it was reached; the open nodes
    st: Vec<u32>,
    cur: u32,
    g: Vec<f32>,
    prev: Vec<u32>,
    heap: BinaryHeap<Reverse<u64>>,
    // one edge's points (m) and how far along it each is, decoded
    sx: Vec<f32>,
    sy: Vec<f32>,
    sa: Vec<f32>,
    // the edges of a route, end first (as adj's entries); the roads near its start and its end; the nodes seeded from
    // the start's roads and by which
    path: Vec<u32>,
    starts: Vec<Snap>,
    ends: Vec<Snap>,
    seeds: Vec<(u32, u8)>,
    // the answer: the route's points (m, x and y), its length (m), nodes settled
    out: Vec<f32>,
    length: f32,
    visited: u32,
}

impl Default for Roads {
    fn default() -> Self {
        Roads {
            buf: Vec::new(), stage: 0, at: 0, counts: 0, nn: 0, ne: 0, np: 0, de: 0, dleft: 0, cx: 0, cy: 0,
            nx: Vec::new(), ny: Vec::new(), ea: Vec::new(), eb: Vec::new(), ep0: Vec::new(), epn: Vec::new(), ecls: Vec::new(),
            eone: Vec::new(), elen: Vec::new(), fx: Vec::new(), fy: Vec::new(), step: Vec::new(),
            bx0: i32::MAX, by0: i32::MAX, bx1: i32::MIN, by1: i32::MIN, adj0: Vec::new(), adj: Vec::new(),
            gx0: 0.0, gy0: 0.0, gw: 0, gh: 0, cell0: Vec::new(), cell: Vec::new(),
            st: Vec::new(), cur: 0, g: Vec::new(), prev: Vec::new(), heap: BinaryHeap::new(),
            sx: Vec::new(), sy: Vec::new(), sa: Vec::new(), path: Vec::new(), starts: Vec::new(), ends: Vec::new(), seeds: Vec::new(), out: Vec::new(), length: 0.0, visited: 0,
        }
    }
}

#[wasm_bindgen]
impl Roads {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Roads {
        Roads::default()
    }

    /// the next piece of traffic.bin, unpacked: 0 while more is wanted, 1 once the roads are whole (the rest of the
    /// file is not needed), -1 if it is not a lane graph this reads
    pub fn feed(&mut self, b: &[u8]) -> i32 {
        if self.stage == S_DONE {
            return 1;
        }
        if self.stage == S_FAIL {
            return -1;
        }
        self.buf.extend_from_slice(b);
        let buf = std::mem::take(&mut self.buf);
        let mut o = 0;
        'stages: loop {
            let (size, count) = match self.stage {
                0 => (8, 1),
                1 => (4 * self.counts + 8, 1),
                2 => (8, self.nn),
                3 => (32, self.ne),
                4 => (8, self.ne),
                5 => (4, self.np - self.ne),
                _ => break,
            };
            while self.at < count && o + size <= buf.len() {
                if !self.take(&buf[o..o + size]) {
                    self.stage = S_FAIL;
                    break 'stages;
                }
                o += size;
                self.at += 1;
            }
            if self.at < count {
                break;
            }
            self.stage += 1;
            self.at = 0;
            if self.stage == 5 {
                // the steps: edge 0's first
                self.elen = vec![0.0; self.ne];
                self.de = 0;
                self.dleft = (self.epn[0] as u32).saturating_sub(1);
                self.cx = self.fx[0];
                self.cy = self.fy[0];
            }
            if self.stage == S_DONE {
                self.build();
                break;
            }
        }
        self.buf = buf;
        self.buf.drain(..o.min(self.buf.len()));
        match self.stage {
            S_DONE => {
                self.buf = Vec::new();
                1
            }
            S_FAIL => {
                self.buf = Vec::new();
                -1
            }
            _ => 0,
        }
    }

    /// a route from (fx, fy) to (tx, ty) (local m): on foot (mode 0), in a vehicle (1: from the road it is on, its way
    /// along a one-way road kept) or for a camera (2: as a vehicle, but from whichever road near it serves best), its
    /// estimate weighted by `weight` (1: the shortest; more: fewer junctions searched, a little longer). Each end may be
    /// on any road within SIDE m of the nearest (the far side of a dual carriageway), the walk to it counted. The number
    /// of points (pts_ptr), 0 when either place has no road within `reach` m or no road joins them
    pub fn route(&mut self, fx: f32, fy: f32, tx: f32, ty: f32, mode: u8, reach: f32, weight: f32) -> u32 {
        self.out.clear();
        self.length = 0.0;
        self.visited = 0;
        if self.stage != S_DONE {
            return 0;
        }
        let drive = mode > 0;
        let mut starts = std::mem::take(&mut self.starts);
        let mut ends = std::mem::take(&mut self.ends);
        self.near(fx, fy, reach, !drive, if mode == 1 { 1 } else { MAX_NEAR }, &mut starts);
        self.near(tx, ty, reach, !drive, MAX_NEAR, &mut ends);
        let n = if starts.is_empty() || ends.is_empty() { 0 } else { self.search(&starts, &ends, drive, mode == 1, weight) };
        self.starts = starts;
        self.ends = ends;
        n
    }
}

impl Roads {
    /// A* from the start's roads to the waypoint's; the route's points into out, their number
    fn search(&mut self, starts: &[Snap], ends: &[Snap], drive: bool, on_road: bool, weight: f32) -> u32 {
        self.cur += 1;
        let cur = self.cur;
        self.heap.clear();
        self.seeds.clear();
        let one = |r: &Roads, e: usize| drive && r.eone[e] != 0;
        // the walk between a place and a road beyond the walk to its nearest (which every way has): seconds when
        // driving (none from the vehicle's own road), m on foot
        let (s0, t0) = (starts[0].d, ends[0].d);
        let walk = |d: f32| if drive { (d - t0) * WALK } else { d - t0 };
        let acc_s = |s: &Snap| if on_road { 0.0 } else if drive { (s.d - s0) * WALK } else { s.d - s0 };
        let mut best = f32::INFINITY;
        // the start and the waypoint's road it was best from and to; the node the waypoint's road was come onto at
        // (NONE: straight along one road), and whether at its end b
        let (mut best_s, mut best_t, mut best_end, mut by_tb) = (0usize, 0usize, NONE, false);
        for (i, s) in starts.iter().enumerate() {
            for (j, t) in ends.iter().enumerate() {
                // on one road: straight along it, where the way allows
                if s.e != t.e {
                    continue;
                }
                let c = if t.along >= s.along {
                    self.cost(s.e, t.along - s.along, drive)
                } else if !one(self, s.e) {
                    self.cost(s.e, s.along - t.along, drive)
                } else {
                    continue;
                } + acc_s(s) + walk(t.d);
                if c < best {
                    best = c;
                    best_s = i;
                    best_t = j;
                }
            }
        }
        // each start's road to either end (back only where the way allows)
        let hw = weight * if drive { FASTEST } else { 1.0 };
        let (gx, gy) = (ends[0].x, ends[0].y);
        for (i, s) in starts.iter().enumerate() {
            let (sa, sb) = (self.ea[s.e] as usize, self.eb[s.e] as usize);
            let c = acc_s(s) + self.cost(s.e, self.elen[s.e] - s.along, drive);
            self.seed(sb, c, i, gx, gy, hw, cur);
            if !one(self, s.e) {
                let c = acc_s(s) + self.cost(s.e, s.along, drive);
                self.seed(sa, c, i, gx, gy, hw, cur);
            }
        }
        while let Some(Reverse(k)) = self.heap.pop() {
            let n = (k & 0xffff_ffff) as usize;
            let f = f32::from_bits((k >> 32) as u32);
            if f >= best {
                break;
            }
            if self.st[n] == (cur << 1) | 1 {
                continue;
            }
            self.st[n] = (cur << 1) | 1;
            self.visited += 1;
            let gn = self.g[n];
            // a waypoint's road: in from its end a, or from b where the way allows
            for (j, t) in ends.iter().enumerate() {
                let te = t.e;
                if n == self.ea[te] as usize {
                    let c = gn + self.cost(te, t.along, drive) + walk(t.d);
                    if c < best {
                        best = c;
                        best_t = j;
                        best_end = n as u32;
                        by_tb = false;
                    }
                }
                if n == self.eb[te] as usize && !one(self, te) {
                    let c = gn + self.cost(te, self.elen[te] - t.along, drive) + walk(t.d);
                    if c < best {
                        best = c;
                        best_t = j;
                        best_end = n as u32;
                        by_tb = true;
                    }
                }
            }
            let (a0, a1) = (self.adj0[n] as usize, self.adj0[n + 1] as usize);
            for k in a0..a1 {
                let ent = self.adj[k];
                let e = (ent >> 1) as usize;
                let by_b = ent & 1 != 0;
                if by_b && one(self, e) {
                    continue;
                }
                let m = if by_b { self.ea[e] } else { self.eb[e] } as usize;
                if self.st[m] == (cur << 1) | 1 {
                    continue;
                }
                let gm = gn + self.cost(e, self.elen[e], drive);
                if self.st[m] >> 1 == cur && gm >= self.g[m] {
                    continue;
                }
                self.g[m] = gm;
                self.prev[m] = ent;
                self.st[m] = cur << 1;
                let h = (self.nx[m] - gx).hypot(self.ny[m] - gy) * hw;
                self.heap.push(Reverse(((gm + h).to_bits() as u64) << 32 | m as u64));
            }
        }
        if !best.is_finite() {
            return 0;
        }
        // the points: along the start's road, the roads between, along the waypoint's road
        let t = ends[best_t];
        if best_end == NONE {
            let s = starts[best_s];
            self.part(s.e, s.along, t.along);
        } else {
            // the edges back from the end to a node reached from a start, then in the order driven
            let mut n = best_end as usize;
            self.path.clear();
            while self.prev[n] != START && self.path.len() < self.ne {
                let ent = self.prev[n];
                self.path.push(ent);
                let e = (ent >> 1) as usize;
                n = if ent & 1 != 0 { self.eb[e] } else { self.ea[e] } as usize;
            }
            // (the start that reached it: the last seeded there, the cheapest)
            let i = self.seeds.iter().rev().find(|&&(m, _)| m as usize == n).map_or(0, |&(_, i)| i as usize);
            let s = starts[i];
            self.part(s.e, s.along, if n == self.eb[s.e] as usize { self.elen[s.e] } else { 0.0 });
            for k in (0..self.path.len()).rev() {
                let ent = self.path[k];
                let e = (ent >> 1) as usize;
                if ent & 1 != 0 {
                    self.part(e, self.elen[e], 0.0);
                } else {
                    self.part(e, 0.0, self.elen[e]);
                }
            }
            self.part(t.e, if by_tb { self.elen[t.e] } else { 0.0 }, t.along);
        }
        let o = &self.out;
        let mut len = 0.0;
        for k in 1..o.len() / 2 {
            len += (o[k * 2] - o[k * 2 - 2]).hypot(o[k * 2 + 1] - o[k * 2 - 1]);
        }
        self.length = len;
        (self.out.len() / 2) as u32
    }
}

#[wasm_bindgen]
impl Roads {
    pub fn pts_ptr(&self) -> *const f32 {
        self.out.as_ptr()
    }
    /// the last route's length (m), and the nodes it settled
    pub fn length(&self) -> f32 {
        self.length
    }
    pub fn visited(&self) -> u32 {
        self.visited
    }
    /// whether the roads are whole
    pub fn ready(&self) -> bool {
        self.stage == S_DONE
    }
    pub fn nodes(&self) -> u32 {
        self.nn as u32
    }
    pub fn edges(&self) -> u32 {
        self.ne as u32
    }
    /// what it holds (bytes)
    pub fn held_bytes(&self) -> f64 {
        let v4 = self.nx.capacity() + self.ny.capacity() + self.ea.capacity() + self.eb.capacity() + self.ep0.capacity()
            + self.elen.capacity() + self.fx.capacity() + self.fy.capacity() + self.adj0.capacity() + self.adj.capacity()
            + self.cell0.capacity() + self.cell.capacity() + self.st.capacity() + self.g.capacity() + self.prev.capacity();
        (v4 * 4 + self.epn.capacity() * 2 + self.step.capacity() * 2 + self.ecls.capacity() + self.eone.capacity()
            + self.heap.capacity() * 8 + self.out.capacity() * 4 + self.path.capacity() * 4) as f64
    }
}

impl Roads {
    /// one record of the stage being read; false if the file is not one this reads
    fn take(&mut self, r: &[u8]) -> bool {
        match self.stage {
            0 => {
                if &r[0..4] != b"ATRF" {
                    return false;
                }
                // version 1: eight counts; 2 and 3: eleven (parking, wander points and links after the roads)
                self.counts = match u32le(r, 4) {
                    1 => 8,
                    2 | 3 => 11,
                    _ => return false,
                };
            }
            1 => {
                self.nn = u32le(r, 0) as usize;
                self.ne = u32le(r, 4) as usize;
                self.np = u32le(r, 8) as usize;
                if self.np < self.ne || self.nn == 0 || self.ne == 0 || self.nn >= START as usize || self.ne >= (1 << 30) {
                    return false;
                }
                self.nx.reserve_exact(self.nn);
                self.ny.reserve_exact(self.nn);
                for v in [&mut self.ea, &mut self.eb, &mut self.ep0] {
                    v.reserve_exact(self.ne);
                }
                self.epn.reserve_exact(self.ne);
                self.ecls.reserve_exact(self.ne);
                self.eone.reserve_exact(self.ne);
                self.fx.reserve_exact(self.ne);
                self.fy.reserve_exact(self.ne);
                self.step.reserve_exact((self.np - self.ne) * 2);
            }
            2 => {
                self.nx.push(f32::from_bits(u32le(r, 0)));
                self.ny.push(f32::from_bits(u32le(r, 4)));
            }
            3 => {
                let (a, b) = (u32le(r, 0), u32le(r, 4));
                if a as usize >= self.nn || b as usize >= self.nn {
                    return false;
                }
                self.ea.push(a);
                self.eb.push(b);
                self.ep0.push(u32le(r, 8));
                self.epn.push(u16::from_le_bytes([r[12], r[13]]));
                self.ecls.push(r[14].min(15));
                self.eone.push((r[15] & F_ONEWAY != 0) as u8);
            }
            4 => {
                let (x, y) = (u32le(r, 0) as i32, u32le(r, 4) as i32);
                self.fx.push(x);
                self.fy.push(y);
                self.bound(x, y);
            }
            _ => {
                // a step of edge de: on to the next edge with steps when it has none left
                while self.dleft == 0 {
                    self.de += 1;
                    if self.de >= self.ne {
                        return false;
                    }
                    self.dleft = (self.epn[self.de] as u32).saturating_sub(1);
                    self.cx = self.fx[self.de];
                    self.cy = self.fy[self.de];
                }
                let (dx, dy) = (i16::from_le_bytes([r[0], r[1]]), i16::from_le_bytes([r[2], r[3]]));
                self.step.push(dx);
                self.step.push(dy);
                self.cx += dx as i32;
                self.cy += dy as i32;
                self.bound(self.cx, self.cy);
                self.elen[self.de] += (dx as f32).hypot(dy as f32) * 0.1;
                self.dleft -= 1;
            }
        }
        true
    }

    #[inline]
    fn bound(&mut self, x: i32, y: i32) {
        self.bx0 = self.bx0.min(x);
        self.by0 = self.by0.min(y);
        self.bx1 = self.bx1.max(x);
        self.by1 = self.by1.max(y);
    }

    /// the roads whole: each node's edges, the grid, the search's state
    fn build(&mut self) {
        let (nn, ne) = (self.nn, self.ne);
        if self.elen.len() != ne {
            self.elen.resize(ne, 0.0);
        }
        // a node's edges, by counting (an edge from a node to itself leads nowhere)
        let mut adj0 = vec![0u32; nn + 1];
        for e in 0..ne {
            if self.ea[e] != self.eb[e] {
                adj0[self.ea[e] as usize + 1] += 1;
                adj0[self.eb[e] as usize + 1] += 1;
            }
        }
        for n in 0..nn {
            adj0[n + 1] += adj0[n];
        }
        let mut fill: Vec<u32> = adj0[..nn].to_vec();
        let mut adj = vec![0u32; adj0[nn] as usize];
        for e in 0..ne {
            let (a, b) = (self.ea[e] as usize, self.eb[e] as usize);
            if a == b {
                continue;
            }
            adj[fill[a] as usize] = (e as u32) << 1;
            fill[a] += 1;
            adj[fill[b] as usize] = ((e as u32) << 1) | 1;
            fill[b] += 1;
        }
        drop(fill);
        self.adj0 = adj0;
        self.adj = adj;
        // the grid: each edge in the cells its points' box covers, by counting
        self.gx0 = self.bx0 as f32 * 0.1 - 1.0;
        self.gy0 = self.by0 as f32 * 0.1 - 1.0;
        self.gw = (((self.bx1 - self.bx0) as f32 * 0.1 + 2.0) / CELL).ceil() as usize + 1;
        self.gh = (((self.by1 - self.by0) as f32 * 0.1 + 2.0) / CELL).ceil() as usize + 1;
        let mut cell0 = vec![0u32; self.gw * self.gh + 1];
        for pass in 0..2 {
            let mut fill: Vec<u32> = if pass == 1 { cell0[..self.gw * self.gh].to_vec() } else { Vec::new() };
            for e in 0..ne {
                let (i0, j0, i1, j1) = self.cells_of(e);
                for j in j0..=j1 {
                    for i in i0..=i1 {
                        let c = j * self.gw + i;
                        if pass == 0 {
                            cell0[c + 1] += 1;
                        } else {
                            self.cell[fill[c] as usize] = e as u32;
                            fill[c] += 1;
                        }
                    }
                }
            }
            if pass == 0 {
                for c in 0..self.gw * self.gh {
                    cell0[c + 1] += cell0[c];
                }
                self.cell = vec![0u32; cell0[self.gw * self.gh] as usize];
            }
        }
        self.cell0 = cell0;
        self.st = vec![0; nn];
        self.g = vec![0.0; nn];
        self.prev = vec![NONE; nn];
        self.heap = BinaryHeap::with_capacity(4096);
    }

    /// the cells (i0, j0, i1, j1) an edge's points' box covers
    fn cells_of(&mut self, e: usize) -> (usize, usize, usize, usize) {
        self.decode(e);
        let (mut x0, mut y0, mut x1, mut y1) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
        for k in 0..self.sx.len() {
            x0 = x0.min(self.sx[k]);
            x1 = x1.max(self.sx[k]);
            y0 = y0.min(self.sy[k]);
            y1 = y1.max(self.sy[k]);
        }
        let ci = |x: f32, r: &Roads| (((x - r.gx0) / CELL) as usize).min(r.gw - 1);
        let cj = |y: f32, r: &Roads| (((y - r.gy0) / CELL) as usize).min(r.gh - 1);
        (ci(x0, self), cj(y0, self), ci(x1, self), cj(y1, self))
    }

    /// an edge's points (m) into sx, sy, and how far along it each is into sa
    fn decode(&mut self, e: usize) {
        self.sx.clear();
        self.sy.clear();
        self.sa.clear();
        let n = self.epn[e] as usize;
        let (mut x, mut y) = (self.fx[e], self.fy[e]);
        let s0 = (self.ep0[e] as usize).saturating_sub(e);
        let mut along = 0.0;
        self.sx.push(x as f32 * 0.1);
        self.sy.push(y as f32 * 0.1);
        self.sa.push(0.0);
        for k in 0..n.saturating_sub(1) {
            let o = (s0 + k) * 2;
            if o + 1 >= self.step.len() {
                break;
            }
            x += self.step[o] as i32;
            y += self.step[o + 1] as i32;
            along += (self.step[o] as f32).hypot(self.step[o + 1] as f32) * 0.1;
            self.sx.push(x as f32 * 0.1);
            self.sy.push(y as f32 * 0.1);
            self.sa.push(along);
        }
    }

    /// the roads near (x, y) into `into`, nearest first: the nearest within `reach` m and up to `most` in all, each
    /// within SIDE m of it, one place on each (on foot, motorways count FOOT_SNAP m further)
    fn near(&mut self, x: f32, y: f32, reach: f32, foot: bool, most: usize, into: &mut Vec<Snap>) {
        into.clear();
        let ci = ((x - self.gx0) / CELL).floor() as i64;
        let cj = ((y - self.gy0) / CELL).floor() as i64;
        let rings = ((reach + SIDE) / CELL).ceil() as i64 + 1;
        // (the farthest a road may be and still be kept)
        let mut lim = reach;
        for r in 0..=rings {
            for j in cj - r..=cj + r {
                for i in ci - r..=ci + r {
                    if (j - cj).abs() != r && (i - ci).abs() != r {
                        continue;
                    }
                    if i < 0 || j < 0 || i >= self.gw as i64 || j >= self.gh as i64 {
                        continue;
                    }
                    let c = j as usize * self.gw + i as usize;
                    for k in self.cell0[c] as usize..self.cell0[c + 1] as usize {
                        let e = self.cell[k] as usize;
                        let extra = if foot && motorway(self.ecls[e]) { FOOT_SNAP } else { 0.0 };
                        if extra >= lim || into.iter().any(|s| s.e == e) {
                            continue;
                        }
                        // the nearest place on this road
                        self.decode(e);
                        let mut b: Option<Snap> = None;
                        for s in 1..self.sx.len() {
                            let (ax, ay, bx, by) = (self.sx[s - 1], self.sy[s - 1], self.sx[s], self.sy[s]);
                            let (dx, dy) = (bx - ax, by - ay);
                            let l2 = dx * dx + dy * dy;
                            let u = if l2 > 0.0 { (((x - ax) * dx + (y - ay) * dy) / l2).clamp(0.0, 1.0) } else { 0.0 };
                            let (px, py) = (ax + dx * u, ay + dy * u);
                            let d = (x - px).hypot(y - py) + extra;
                            if d < lim && b.map_or(true, |b| d < b.d) {
                                b = Some(Snap { e, along: self.sa[s - 1] + (self.sa[s] - self.sa[s - 1]) * u, x: px, y: py, d });
                            }
                        }
                        let Some(b) = b else { continue };
                        // in order, the furthest going past `most`; the limit the nearest's and SIDE
                        let at = into.iter().position(|s| s.d > b.d).unwrap_or(into.len());
                        into.insert(at, b);
                        into.truncate(most);
                        lim = lim.min(into[0].d + SIDE);
                        while into.last().is_some_and(|s| s.d > lim) {
                            into.pop();
                        }
                    }
                }
            }
            // nothing in a further ring is nearer than r cells
            if !into.is_empty() && lim <= r as f32 * CELL {
                break;
            }
        }
    }

    #[inline]
    fn cost(&self, e: usize, m: f32, drive: bool) -> f32 {
        let c = self.ecls[e];
        if drive {
            m * INV_SPEED[c as usize]
        } else if motorway(c) {
            m * FOOT_MOTORWAY
        } else {
            m
        }
    }

    /// a node reached from start i along its road, unless reached for less already
    fn seed(&mut self, n: usize, c: f32, i: usize, gx: f32, gy: f32, hw: f32, cur: u32) {
        if self.st[n] >> 1 == cur && c >= self.g[n] {
            return;
        }
        self.g[n] = c;
        self.prev[n] = START;
        self.st[n] = cur << 1;
        self.seeds.push((n as u32, i as u8));
        let h = (self.nx[n] - gx).hypot(self.ny[n] - gy) * hw;
        self.heap.push(Reverse(((c + h).to_bits() as u64) << 32 | n as u64));
    }

    /// the points of edge e from `from` m along it to `to` (back towards a when to < from), onto the route
    fn part(&mut self, e: usize, from: f32, to: f32) {
        self.decode(e);
        let n = self.sx.len();
        let at = |r: &Roads, a: f32| -> (f32, f32) {
            let mut s = 1;
            while s < n - 1 && r.sa[s] < a {
                s += 1;
            }
            let l = r.sa[s] - r.sa[s - 1];
            let u = if l > 0.0 { ((a - r.sa[s - 1]) / l).clamp(0.0, 1.0) } else { 0.0 };
            (r.sx[s - 1] + (r.sx[s] - r.sx[s - 1]) * u, r.sy[s - 1] + (r.sy[s] - r.sy[s - 1]) * u)
        };
        if n < 2 {
            return;
        }
        let p = at(self, from);
        self.put(p.0, p.1);
        if to >= from {
            for k in 0..n {
                if self.sa[k] > from && self.sa[k] < to {
                    let (x, y) = (self.sx[k], self.sy[k]);
                    self.put(x, y);
                }
            }
        } else {
            for k in (0..n).rev() {
                if self.sa[k] < from && self.sa[k] > to {
                    let (x, y) = (self.sx[k], self.sy[k]);
                    self.put(x, y);
                }
            }
        }
        let q = at(self, to);
        self.put(q.0, q.1);
    }

    /// a point onto the route, unless it is where the last one is
    #[inline]
    fn put(&mut self, x: f32, y: f32) {
        let n = self.out.len();
        if n >= 2 && (self.out[n - 2] - x).abs() < 0.01 && (self.out[n - 1] - y).abs() < 0.01 {
            return;
        }
        self.out.push(x);
        self.out.push(y);
    }
}
