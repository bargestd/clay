// The compound round a house, for what stands in its yard (src/gen/porchRoom.ts is the glue, src/gen/porches.ts and
// src/gen/carports.ts ask): the compound walls (the pack's walls, pipeline plots.py), their vehicle gates, the
// buildings' outlines and the plants over 2 m, of a chunk and a margin round it, in grids; what the job has placed
// already (a carport's outline) on top.
//
// Gathered once a building-detail job (`begin`, the walls, gates, outlines and plants of the chunk and its
// neighbours, then `build`); asked a few times a house: `room` (how far out from a line the ground is free, for a
// porch), `tree_in`, and `carport` (where a house's carport stands).
//
// Where a carport stands (Kobina, 12 Dec 2026, on the first ones, put just inside the gate: "nobody puts a carport
// right after their entrance ... how will they enter their house if a car is parked there", then "carport are usually
// by the right or left wall of a house. orthogonal to the entrance"; and the Accra carport firms' photos,
// docs/screens/looks/carports/refs): along one of the house's side walls, its open end to the front, clear of the
// door, the walls, other houses, the yard tanks and the trees' crowns, with a car's run of free ground before it.
use wasm_bindgen::prelude::*;

const CELL: f32 = 4.0;
const MARGIN: f32 = 24.0;
/** the narrowest gate a car goes through (m) */
const CAR_GATE: f32 = 2.4;
/** a gate's building: of the outlines within OWNER_R m on its compound's side, the nearest */
const OWNER_R: f32 = 30.0;
const TCELL: f32 = 8.0;
const TN: usize = 66;
#[wasm_bindgen]
pub struct Yard {
    /** x0, y0, x1, y1, owner (a building, or -1 for a wall) */
    segs: Vec<f32>,
    start: Vec<u32>,
    items: Vec<u32>,
    gx0: f32,
    gy0: f32,
    gw: usize,
    gh: usize,
    ox: f32,
    oy: f32,
    size: f32,
    /** x, y, along the wall (x, y: its compound on the right), width, owner */
    gates: Vec<f32>,
    /** what the job placed: x0, y0, x1, y1 */
    extra: Vec<f32>,
    /** the edges of the market and roadside stands (x0, y0, x1, y1): in the way on the ground, not of a balcony over them */
    stalls: Vec<f32>,
    /** x, y, crown reach */
    trees: Vec<f32>,
    tstart: Vec<u32>,
    titems: Vec<f32>,
    tx0: f32,
    ty0: f32,
    /** a plant's height by its a byte (before its height class), and the height classes' factors */
    th: Vec<f32>,
    tht: [f32; 4],
    ready: bool,
    /** the last carport: x, y (the middle of its front), depth, width, heading */
    fit: [f32; 5],
}

#[inline]
fn clip_v(x0: f32, y0: f32, x1: f32, y1: f32, ax: f32, ay: f32, ux: f32, uy: f32, u0: f32, u1: f32, mut best: f32) -> f32 {
    let (nx, ny) = (uy, -ux);
    let pu = (x0 - ax) * ux + (y0 - ay) * uy;
    let pv = (x0 - ax) * nx + (y0 - ay) * ny;
    let qu = (x1 - ax) * ux + (y1 - ay) * uy;
    let qv = (x1 - ax) * nx + (y1 - ay) * ny;
    let lo = u0.max(pu.min(qu));
    let hi = u1.min(pu.max(qu));
    if lo > hi {
        return best;
    }
    let du = qu - pu;
    let (va, vb) = if du.abs() < 1e-6 {
        (pv.min(qv), pv.min(qv))
    } else {
        (pv + (qv - pv) * ((lo - pu) / du), pv + (qv - pv) * ((hi - pu) / du))
    };
    // (behind the line, or a wall the house stands on: not in the way)
    for v in [va, vb] {
        if v > 0.05 && v < best {
            best = v;
        }
    }
    // (it crosses out from the line: right at it)
    if (va < 0.05 && vb > 0.05) || (vb < 0.05 && va > 0.05) {
        best = best.min(0.05);
    }
    best
}

/** whether segments a..b and c..d cross */
fn crosses(ax: f32, ay: f32, bx: f32, by: f32, cx: f32, cy: f32, dx: f32, dy: f32) -> bool {
    let o = |px: f32, py: f32, qx: f32, qy: f32, rx: f32, ry: f32| (qx - px) * (ry - py) - (qy - py) * (rx - px);
    let (d1, d2) = (o(ax, ay, bx, by, cx, cy), o(ax, ay, bx, by, dx, dy));
    let (d3, d4) = (o(cx, cy, dx, dy, ax, ay), o(cx, cy, dx, dy, bx, by));
    d1 * d2 < 0.0 && d3 * d4 < 0.0
}

impl Yard {
    /** whether a compound wall stands between (ax, ay) and (bx, by) */
    fn walled(&self, ax: f32, ay: f32, bx: f32, by: f32) -> bool {
        let (i0, i1, j0, j1, ok) = self.cells(ax.min(bx), ax.max(bx), ay.min(by), ay.max(by));
        if !ok {
            return false;
        }
        for j in j0..=j1 {
            for i in i0..=i1 {
                let c = j * self.gw + i;
                for t in self.start[c]..self.start[c + 1] {
                    let s = &self.segs[self.items[t as usize] as usize * 5..][..5];
                    if s[4] < 0.0 && crosses(ax, ay, bx, by, s[0], s[1], s[2], s[3]) {
                        return true;
                    }
                }
            }
        }
        false
    }

    fn cells(&self, xa: f32, xb: f32, ya: f32, yb: f32) -> (usize, usize, usize, usize, bool) {
        let i0 = ((xa - self.gx0) / CELL).floor().max(0.0) as usize;
        let j0 = ((ya - self.gy0) / CELL).floor().max(0.0) as usize;
        let i1 = ((xb - self.gx0) / CELL).floor();
        let j1 = ((yb - self.gy0) / CELL).floor();
        if i1 < 0.0 || j1 < 0.0 || self.gw == 0 {
            return (0, 0, 0, 0, false);
        }
        let i1 = (i1 as usize).min(self.gw - 1);
        let j1 = (j1 as usize).min(self.gh - 1);
        (i0, i1, j0, j1, i0 <= i1 && j0 <= j1)
    }

    fn seg_cells(&self, k: usize) -> (usize, usize, usize, usize, bool) {
        let s = &self.segs[k * 5..k * 5 + 5];
        self.cells(s[0].min(s[2]), s[0].max(s[2]), s[1].min(s[3]), s[1].max(s[3]))
    }

    fn gate_owner(&self, i: usize) -> f32 {
        let g = &self.gates[i * 6..i * 6 + 6];
        let (x, y, nx, ny) = (g[0], g[1], g[3], -g[2]);
        let (i0, i1, j0, j1, ok) = self.cells(x - OWNER_R, x + OWNER_R, y - OWNER_R, y + OWNER_R);
        let (mut best, mut who) = (OWNER_R, -1.0);
        if !ok {
            return who;
        }
        for j in j0..=j1 {
            for ii in i0..=i1 {
                let c = j * self.gw + ii;
                for t in self.start[c]..self.start[c + 1] {
                    let s = &self.segs[self.items[t as usize] as usize * 5..][..5];
                    if s[4] < 0.0 {
                        continue;
                    }
                    let (ax, ay, dx, dy) = (s[0], s[1], s[2] - s[0], s[3] - s[1]);
                    let l2 = (dx * dx + dy * dy).max(1e-6);
                    let u = (((x - ax) * dx + (y - ay) * dy) / l2).clamp(0.0, 1.0);
                    let (px, py) = (ax + dx * u - x, ay + dy * u - y);
                    if px * nx + py * ny < 0.3 {
                        continue;
                    }
                    let d = px.hypot(py);
                    if d < best {
                        best = d;
                        who = s[4];
                    }
                }
            }
        }
        who
    }
}

#[wasm_bindgen]
impl Yard {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Yard {
        Yard {
            segs: Vec::with_capacity(4096 * 5),
            start: Vec::new(),
            items: Vec::new(),
            gx0: 0.0,
            gy0: 0.0,
            gw: 0,
            gh: 0,
            ox: 0.0,
            oy: 0.0,
            size: 0.0,
            gates: Vec::new(),
            extra: Vec::new(),
            stalls: Vec::new(),
            trees: Vec::new(),
            tstart: vec![0; TN * TN + 1],
            titems: Vec::new(),
            tx0: 0.0,
            ty0: 0.0,
            th: vec![0.0; 256],
            tht: [1.0; 4],
            ready: false,
            fit: [0.0; 5],
        }
    }

    /** a chunk's gathering starts: its centre (world m) and a chunk's size; what was gathered and placed goes */
    pub fn begin(&mut self, ox: f32, oy: f32, size: f32) {
        self.segs.clear();
        self.gates.clear();
        self.extra.clear();
        self.stalls.clear();
        self.trees.clear();
        self.tstart.iter_mut().for_each(|v| *v = 0);
        self.ox = ox;
        self.oy = oy;
        self.size = size;
        self.ready = false;
    }

    /** what the job placed goes (a new job on the same chunk) */
    pub fn clear_placed(&mut self) {
        self.extra.clear();
    }

    pub fn ready(&self) -> bool {
        self.ready
    }

    /** a walls chunk's lines: `verts` quantised (x, y) from (cx, cy), `lens` each line's count of them, in order */
    pub fn walls(&mut self, verts: &[i32], lens: &[u16], cx: f32, cy: f32, q: f32) {
        let mut v = 0usize;
        for &n in lens {
            let n = n as usize;
            for k in 0..n.saturating_sub(1) {
                let (a, b) = ((v + k) * 2, (v + k + 1) * 2);
                if b + 1 >= verts.len() {
                    break;
                }
                self.segs.extend_from_slice(&[
                    cx + verts[a] as f32 * q,
                    cy + verts[a + 1] as f32 * q,
                    cx + verts[b] as f32 * q,
                    cy + verts[b + 1] as f32 * q,
                    -1.0,
                ]);
            }
            v += n;
        }
    }

    /** a walls chunk's gates: their points (quantised from (cx, cy)), headings (256 a turn: the street on the left)
     *  and widths (dm); those a car goes through */
    pub fn gates(&mut self, gq: &[i16], head: &[u8], w: &[u8], cx: f32, cy: f32, q: f32) {
        for k in 0..w.len().min(head.len()).min(gq.len() / 2) {
            let wd = w[k] as f32 / 10.0;
            if wd < CAR_GATE {
                continue;
            }
            let a = head[k] as f32 / 256.0 * std::f32::consts::TAU;
            self.gates.extend_from_slice(&[cx + gq[2 * k] as f32 * q, cy + gq[2 * k + 1] as f32 * q, a.cos(), a.sin(), wd, -1.0]);
        }
    }

    /**
     * A pack slice's buildings' outlines (their first rings): `ring_first` the buildings' first rings, `ring_vert` and
     * `ring_len` the rings from ring `r_lo`, `verts` the vertices from vertex `v_lo`, quantised from (cx, cy); building
     * indices from `b0`. A neighbour's (`own` false) only within reach of the chunk.
     */
    #[allow(clippy::too_many_arguments)]
    pub fn outlines(&mut self, ring_first: &[u32], ring_vert: &[u32], ring_len: &[u16], verts: &[i32], r_lo: u32, v_lo: u32, b0: u32,
        cx: f32, cy: f32, q: f32, own: bool) {
        let reach = self.size / 2.0 + MARGIN + 30.0;
        for (i, &rf) in ring_first.iter().enumerate() {
            let r = (rf - r_lo) as usize;
            if r >= ring_vert.len() {
                continue;
            }
            let v0 = (ring_vert[r] - v_lo) as usize;
            let n = ring_len[r] as usize;
            if (v0 + n) * 2 > verts.len() || n < 2 {
                continue;
            }
            if !own {
                let (x, y) = (cx + verts[v0 * 2] as f32 * q, cy + verts[v0 * 2 + 1] as f32 * q);
                if (x - self.ox).abs() > reach || (y - self.oy).abs() > reach {
                    continue;
                }
            }
            let b = (b0 + i as u32) as f32;
            for k in 0..n {
                let (a, c) = ((v0 + k) * 2, (v0 + (k + 1) % n) * 2);
                self.segs.extend_from_slice(&[
                    cx + verts[a] as f32 * q,
                    cy + verts[a + 1] as f32 * q,
                    cx + verts[c] as f32 * q,
                    cy + verts[c + 1] as f32 * q,
                    b,
                ]);
            }
        }
    }

    /**
     * A pack slice's road surfaces (carriageways, raised sidewalks, shoulders: no carport stands on them; look check r4,
     * 12 Dec 2026, carports on the pavement in front of houses with no wall on their street side): `ring_first` and
     * `rings` the surfaces' first ring and count, `ring_vert` and `ring_len` the rings from ring `r_lo`, `verts` the
     * vertices from vertex `v_lo`, quantised from (cx, cy). Their edges go in as obstacles (owner -2).
     */
    #[allow(clippy::too_many_arguments)]
    pub fn roads(&mut self, ring_first: &[u32], rings: &[u16], ring_vert: &[u32], ring_len: &[u16], verts: &[i32], r_lo: u32, v_lo: u32,
        cx: f32, cy: f32, q: f32) {
        let reach = self.size / 2.0 + MARGIN;
        for (i, &rf) in ring_first.iter().enumerate() {
            for r in rf..rf + rings.get(i).copied().unwrap_or(0) as u32 {
                let r = (r - r_lo) as usize;
                if r >= ring_vert.len() {
                    continue;
                }
                let v0 = (ring_vert[r] - v_lo) as usize;
                let n = ring_len[r] as usize;
                if (v0 + n) * 2 > verts.len() || n < 2 {
                    continue;
                }
                for k in 0..n {
                    let (a, c) = ((v0 + k) * 2, (v0 + (k + 1) % n) * 2);
                    let (x0, y0) = (cx + verts[a] as f32 * q, cy + verts[a + 1] as f32 * q);
                    let (x1, y1) = (cx + verts[c] as f32 * q, cy + verts[c + 1] as f32 * q);
                    if (x0.min(x1) - self.ox).abs().min((x0.max(x1) - self.ox).abs()) > reach + 40.0
                        || (y0.min(y1) - self.oy).abs().min((y0.max(y1) - self.oy).abs()) > reach + 40.0 {
                        continue;
                    }
                    self.segs.extend_from_slice(&[x0, y0, x1, y1, -2.0]);
                }
            }
        }
    }

    /** the gathered lines into the grid (over the chunk and a margin), and each gate given its building */
    pub fn build(&mut self) {
        self.gx0 = self.ox - self.size / 2.0 - MARGIN;
        self.gy0 = self.oy - self.size / 2.0 - MARGIN;
        self.gw = ((self.size + 2.0 * MARGIN) / CELL).ceil() as usize;
        self.gh = self.gw;
        let nc = self.gw * self.gh;
        self.start.clear();
        self.start.resize(nc + 1, 0);
        let ns = self.segs.len() / 5;
        for k in 0..ns {
            let (i0, i1, j0, j1, ok) = self.seg_cells(k);
            if !ok {
                continue;
            }
            for j in j0..=j1 {
                for i in i0..=i1 {
                    self.start[j * self.gw + i + 1] += 1;
                }
            }
        }
        for c in 0..nc {
            self.start[c + 1] += self.start[c];
        }
        self.items.clear();
        self.items.resize(self.start[nc] as usize, 0);
        let mut fill: Vec<u32> = self.start[..nc].to_vec();
        for k in 0..ns {
            let (i0, i1, j0, j1, ok) = self.seg_cells(k);
            if !ok {
                continue;
            }
            for j in j0..=j1 {
                for i in i0..=i1 {
                    let c = j * self.gw + i;
                    self.items[fill[c] as usize] = k as u32;
                    fill[c] += 1;
                }
            }
        }
        for i in 0..self.gates.len() / 6 {
            self.gates[i * 6 + 5] = self.gate_owner(i);
        }
        self.ready = true;
    }

    /**
     * How far out (m) from the line at (ax, ay) along (ux, uy), between u0 and u1 along it, the ground is free, up to
     * `reach`; outward is to the right of (ux, uy). `own` a building whose outline is not in the way (-9: none).
     */
    #[allow(clippy::too_many_arguments)]
    pub fn room(&self, ax: f32, ay: f32, ux: f32, uy: f32, u0: f32, u1: f32, reach: f32, own: f32) -> f32 {
        if !self.ready {
            return reach;
        }
        let (nx, ny) = (uy, -ux);
        let (mut xa, mut xb, mut ya, mut yb) = (f32::MAX, f32::MIN, f32::MAX, f32::MIN);
        for (u, v) in [(u0, 0.0), (u1, 0.0), (u0, reach), (u1, reach)] {
            let (x, y) = (ax + ux * u + nx * v, ay + uy * u + ny * v);
            xa = xa.min(x);
            xb = xb.max(x);
            ya = ya.min(y);
            yb = yb.max(y);
        }
        let mut best = reach;
        let (i0, i1, j0, j1, ok) = self.cells(xa, xb, ya, yb);
        if ok {
            for j in j0..=j1 {
                for i in i0..=i1 {
                    let c = j * self.gw + i;
                    for t in self.start[c]..self.start[c + 1] {
                        let s = &self.segs[self.items[t as usize] as usize * 5..][..5];
                        if s[4] == own {
                            continue;
                        }
                        best = clip_v(s[0], s[1], s[2], s[3], ax, ay, ux, uy, u0, u1, best);
                    }
                }
            }
        }
        for e in self.extra.chunks_exact(4).chain(self.stalls.chunks_exact(4)) {
            if e[0].max(e[2]) < xa || e[0].min(e[2]) > xb || e[1].max(e[3]) < ya || e[1].min(e[3]) > yb {
                continue;
            }
            best = clip_v(e[0], e[1], e[2], e[3], ax, ay, ux, uy, u0, u1, best);
        }
        best
    }

    /** the selling points standing in the chunk, eight floats each (four corners, x and y): no porch, carport, bin or shop's
     *  goods where one stands (19 Dec 2026, Nima: a porch's slab through a kiosk) */
    pub fn stands(&mut self, rings: &[f32]) {
        for r in rings.chunks_exact(8) {
            for k in 0..4 {
                let (a, b) = (2 * k, 2 * ((k + 1) % 4));
                self.stalls.extend_from_slice(&[r[a], r[a + 1], r[b], r[b + 1]]);
            }
        }
    }

    /** a placed thing's outline (x, y corners of a closed ring) in the way of what is placed after it */
    pub fn block(&mut self, ring: &[f32]) {
        let n = ring.len() / 2;
        for k in 0..n {
            let (a, b) = (2 * k, 2 * ((k + 1) % n));
            self.extra.extend_from_slice(&[ring[a], ring[a + 1], ring[b], ring[b + 1]]);
        }
    }

    /**
     * Whether a closed ring (x, y corners) overlaps anything placed (a carport's outline): an edge of one crossing an
     * edge of the other, or a corner of one inside the other. For what stands over the ground beside a house (a first
     * floor's balcony comes down to a carport's roof).
     */
    pub fn placed_hits(&self, ring: &[f32]) -> bool {
        let n = ring.len() / 2;
        if n < 3 || self.extra.is_empty() {
            return false;
        }
        let inside = |px: f32, py: f32, r: &[f32], m: usize| {
            let mut c = false;
            for k in 0..m {
                let (ax, ay, bx, by) = (r[2 * k], r[2 * k + 1], r[2 * ((k + 1) % m)], r[2 * ((k + 1) % m) + 1]);
                if (ay > py) != (by > py) && px < ax + (py - ay) / (by - ay) * (bx - ax) {
                    c = !c;
                }
            }
            c
        };
        // (placed outlines go in four edges a ring, in order)
        for q in self.extra.chunks_exact(16) {
            let pr = [q[0], q[1], q[4], q[5], q[8], q[9], q[12], q[13]];
            if inside(ring[0], ring[1], &pr, 4) || inside(pr[0], pr[1], ring, n) {
                return true;
            }
            for k in 0..n {
                let (ax, ay, bx, by) = (ring[2 * k], ring[2 * k + 1], ring[2 * ((k + 1) % n)], ring[2 * ((k + 1) % n) + 1]);
                for e in q.chunks_exact(4) {
                    if crosses(ax, ay, bx, by, e[0], e[1], e[2], e[3]) {
                        return true;
                    }
                }
            }
        }
        false
    }

    /** the plants' heights: by the a byte (the species' height times its size step), and the 4 height classes' factors */
    pub fn tree_table(&mut self, h: &[f32], ht: &[f32]) {
        self.th.copy_from_slice(&h[..256]);
        for k in 0..4 {
            self.tht[k] = ht[k];
        }
    }

    /** a plants chunk's plants (quantised in `vq` steps over a chunk of `size`, centred on (cx, cy)): those over 2 m */
    #[allow(clippy::too_many_arguments)]
    pub fn plants(&mut self, x: &[u16], y: &[u16], a: &[u8], b: &[u8], cx: f32, cy: f32, size: f32, vq: f32) {
        self.tx0 = self.ox - (TN as f32 * TCELL) / 2.0;
        self.ty0 = self.oy - (TN as f32 * TCELL) / 2.0;
        let (step, half) = (size / vq, size / 2.0);
        for i in 0..x.len().min(y.len()).min(a.len()).min(b.len()) {
            let h = self.th[a[i] as usize] * self.tht[((b[i] >> 3) & 3) as usize];
            if h < 2.0 {
                continue;
            }
            let px = cx + (x[i] as f32 + 0.5) * step - half;
            let py = cy + (y[i] as f32 + 0.5) * step - half;
            let gi = ((px - self.tx0) / TCELL).floor();
            let gj = ((py - self.ty0) / TCELL).floor();
            if gi < 0.0 || gj < 0.0 || gi >= TN as f32 || gj >= TN as f32 {
                continue;
            }
            // (its crown's reach: a quarter of its height, 1 to 3.5 m)
            self.trees.extend_from_slice(&[px, py, (h * 0.25).clamp(1.0, 3.5)]);
        }
    }

    /** the plants gathered into their grid */
    pub fn plants_done(&mut self) {
        self.tstart.iter_mut().for_each(|v| *v = 0);
        let n = self.trees.len() / 3;
        let cell = |x: f32, y: f32, x0: f32, y0: f32| ((y - y0) / TCELL).floor() as usize * TN + ((x - x0) / TCELL).floor() as usize;
        for k in 0..n {
            let c = cell(self.trees[3 * k], self.trees[3 * k + 1], self.tx0, self.ty0);
            self.tstart[c + 1] += 1;
        }
        for c in 0..TN * TN {
            self.tstart[c + 1] += self.tstart[c];
        }
        self.titems.clear();
        self.titems.resize(n * 3, 0.0);
        let mut fill: Vec<u32> = self.tstart[..TN * TN].to_vec();
        for k in 0..n {
            let c = cell(self.trees[3 * k], self.trees[3 * k + 1], self.tx0, self.ty0);
            let o = fill[c] as usize;
            fill[c] += 1;
            self.titems[3 * o..3 * o + 3].copy_from_slice(&self.trees[3 * k..3 * k + 3]);
        }
    }

    /** whether a plant over 2 m reaches into the box from (ax, ay) along (ux, uy) u0..u1 and out (to its right) v0..v1 */
    #[allow(clippy::too_many_arguments)]
    pub fn tree_in(&self, ax: f32, ay: f32, ux: f32, uy: f32, u0: f32, u1: f32, v0: f32, v1: f32) -> bool {
        if self.titems.is_empty() {
            return false;
        }
        let (nx, ny) = (uy, -ux);
        let (mut xa, mut xb, mut ya, mut yb) = (f32::MAX, f32::MIN, f32::MAX, f32::MIN);
        for (u, v) in [(u0, v0), (u1, v0), (u0, v1), (u1, v1)] {
            let (x, y) = (ax + ux * u + nx * v, ay + uy * u + ny * v);
            xa = xa.min(x);
            xb = xb.max(x);
            ya = ya.min(y);
            yb = yb.max(y);
        }
        const R: f32 = 3.5;
        let i0 = ((xa - R - self.tx0) / TCELL).floor().max(0.0) as usize;
        let j0 = ((ya - R - self.ty0) / TCELL).floor().max(0.0) as usize;
        let i1 = (((xb + R - self.tx0) / TCELL).floor().max(-1.0)).min(TN as f32 - 1.0);
        let j1 = (((yb + R - self.ty0) / TCELL).floor().max(-1.0)).min(TN as f32 - 1.0);
        if i1 < 0.0 || j1 < 0.0 {
            return false;
        }
        for j in j0..=j1 as usize {
            for i in i0..=i1 as usize {
                let c = j * TN + i;
                for t in self.tstart[c]..self.tstart[c + 1] {
                    let p = &self.titems[t as usize * 3..t as usize * 3 + 3];
                    let (px, py, r) = (p[0] - ax, p[1] - ay, p[2]);
                    let (u, v) = (px * ux + py * uy, px * nx + py * ny);
                    if u > u0 - r && u < u1 + r && v > v0 - r && v < v1 + r {
                        return true;
                    }
                }
            }
        }
        false
    }

    /**
     * Where building `b`'s carport stands, if anywhere: `widths` to try in turn (m: a double's then a single's, or
     * one), its depth `d_min` to `d_max`, its yard tanks' spot (`tank_x` NaN: none), its front door's (`door_x` NaN: not
     * known; the wall nearest its gate is taken for its front). `posts_out`: the model's posts stand on its +x side
     * (a single cantilever's, a single fabric shade's), to be turned away from the house. Its depth (0: none); its
     * front's middle, width and heading in `fit_*`; its outline placed (what comes after keeps clear of it).
     *
     * Kobina, 12 Dec 2026: "carport are usually by the right or left wall of a house. orthogonal to the entrance". So:
     * along one of the house's side walls (those at right angles to the wall its door is in), half a metre out from
     * it (its eaves), its open end to the front, from about the front corner backwards; a car's run of free ground in
     * front of it; only for a house with a vehicle gate; the side nearer the gate first.
     */
    #[allow(clippy::too_many_arguments)]
    pub fn carport(&mut self, b: f32, widths: &[f32], d_min: f32, d_max: f32, tank_x: f32, tank_y: f32, door_x: f32, door_y: f32,
        posts_out: bool) -> f32 {
        if !self.ready {
            return 0.0;
        }
        // (its gate: the widest of the house's)
        let mut g: Option<usize> = None;
        for i in 0..self.gates.len() / 6 {
            if self.gates[i * 6 + 5] == b && g.map_or(true, |k| self.gates[i * 6 + 4] > self.gates[k * 6 + 4]) {
                g = Some(i);
            }
        }
        let Some(g) = g else { return 0.0 };
        let (gx, gy) = (self.gates[g * 6], self.gates[g * 6 + 1]);
        // (a step inside the gate: a carport is in the same compound, no wall between it and here)
        let (gix, giy) = (gx + self.gates[g * 6 + 3] * 0.6, gy - self.gates[g * 6 + 2] * 0.6);
        // (the house's walls, near the gate)
        let mut walls: Vec<[f32; 4]> = Vec::with_capacity(32);
        let (i0, i1, j0, j1, ok) = self.cells(gx - 60.0, gx + 60.0, gy - 60.0, gy + 60.0);
        if !ok {
            return 0.0;
        }
        for j in j0..=j1 {
            for i in i0..=i1 {
                let c = j * self.gw + i;
                for t in self.start[c]..self.start[c + 1] {
                    let s = &self.segs[self.items[t as usize] as usize * 5..][..5];
                    if s[4] == b {
                        let w = [s[0], s[1], s[2], s[3]];
                        if !walls.contains(&w) {
                            walls.push(w);
                        }
                    }
                }
            }
        }
        if walls.len() < 3 {
            return 0.0;
        }
        let (mut cx, mut cy) = (0.0f32, 0.0f32);
        for w in &walls {
            cx += (w[0] + w[2]) * 0.5;
            cy += (w[1] + w[3]) * 0.5;
        }
        cx /= walls.len() as f32;
        cy /= walls.len() as f32;
        // (a wall's outward normal: away from the house's middle)
        let out_of = |w: &[f32; 4]| -> (f32, f32, f32) {
            let (dx, dy) = (w[2] - w[0], w[3] - w[1]);
            let l = dx.hypot(dy).max(1e-6);
            let (mut nx, mut ny) = (dy / l, -dx / l);
            if (w[0] + w[2]) * 0.5 * nx + (w[1] + w[3]) * 0.5 * ny - (cx * nx + cy * ny) < 0.0 {
                nx = -nx;
                ny = -ny;
            }
            (nx, ny, l)
        };
        // (its front: the wall its door is in, else the one nearest the gate)
        let (px, py) = if door_x.is_nan() { (gx, gy) } else { (door_x, door_y) };
        let mut front = 0usize;
        let mut best = f32::MAX;
        for (k, w) in walls.iter().enumerate() {
            let (dx, dy) = (w[2] - w[0], w[3] - w[1]);
            let l2 = (dx * dx + dy * dy).max(1e-6);
            let u = (((px - w[0]) * dx + (py - w[1]) * dy) / l2).clamp(0.0, 1.0);
            let d = (w[0] + dx * u - px).hypot(w[1] + dy * u - py);
            if d < best {
                best = d;
                front = k;
            }
        }
        let (fx, fy, _) = out_of(&walls[front]);
        // (its side walls: at right angles to the front, 2 m long or more; the one nearer the gate first)
        let mut sides: Vec<(f32, usize)> = Vec::with_capacity(8);
        for (k, w) in walls.iter().enumerate() {
            let (sx, sy, l) = out_of(w);
            if l < 2.0 || (sx * fx + sy * fy).abs() > 0.3 {
                continue;
            }
            let (mx, my) = ((w[0] + w[2]) * 0.5 + sx * 2.0, (w[1] + w[3]) * 0.5 + sy * 2.0);
            sides.push(((mx - gx).hypot(my - gy), k));
        }
        accra_ground::small::sort(&mut sides, |a, b| a.0.total_cmp(&b.0).is_lt());
        let tank = if tank_x.is_nan() { None } else { Some((tank_x, tank_y)) };
        let door = if door_x.is_nan() { None } else { Some((door_x, door_y)) };
        // (depth runs back from the front, the carport's outer side away from the wall)
        let (bx, by) = (-fx, -fy);
        for &w in widths {
            for &(_, k) in &sides {
                let wall = walls[k];
                let (wx, wy, _) = out_of(&wall);
                // (a square frame at the wall's front end: f the front's outward normal, s at right angles to it on the
                // wall's outer side; local, as world coordinates times a wall a degree off square would be metres off)
                let (sx, sy) = if -fy * wx + fx * wy >= 0.0 { (-fy, fx) } else { (fy, -fx) };
                let (ex, ey) = if wall[0] * fx + wall[1] * fy >= wall[2] * fx + wall[3] * fy { (wall[0], wall[1]) } else { (wall[2], wall[3]) };
                // (clear of the whole wall: its farthest end out along s)
                let ps = ((wall[0] - ex) * sx + (wall[1] - ey) * sy).max((wall[2] - ex) * sx + (wall[3] - ey) * sy).max(0.0);
                let pf = 0.0f32;
                for f in [0.8f32, 0.0, 1.6, -0.8, 2.4, -1.6] {
                    let mut d = d_max;
                    while d >= d_min - 1e-3 {
                        // (its rectangle: across s from ps + 0.5 to ps + 0.5 + w, along the depth from the front pf + f back d)
                        let (s0, s1, f0, f1) = (ps + 0.5, ps + 0.5 + w, pf + f - d, pf + f);
                        let at = |s: f32, ff: f32| (ex + sx * s + fx * ff, ey + sy * s + fy * ff);
                        // (free across its width along its whole depth: no wall, house or what is placed; a part of its
                        // own house jutting out is in the way too)
                        let (ox, oy) = at(s0, f1);
                        // (u along the depth, out to its right must be +s)
                        // (room's outward is the right of its u: u = (-s.y, s.x) has +s there; the back end lies at
                        // -d f along it)
                        let (ux, uy) = (-sy, sx);
                        let kb = -d * (fx * ux + fy * uy);
                        let room = self.room(ox, oy, ux, uy, kb.min(0.0), kb.max(0.0), w + 0.6, -9.0);
                        if room < w + 0.3 {
                            d -= 0.5;
                            continue;
                        }
                        // (a car's run in front of it: 3 m of free ground)
                        let (qx, qy) = at(s0 - 0.2, f1);
                        let (vx, vy) = (-fy, fx);
                        let kw = (w + 0.4) * (sx * vx + sy * vy);
                        if self.room(qx, qy, vx, vy, kw.min(0.0), kw.max(0.0), 3.0, -9.0) < 2.9 {
                            break;
                        }
                        // (inside the house's compound: no compound wall between any corner of it and the gate)
                        if [(s0, f0), (s1, f0), (s1, f1), (s0, f1)].iter().any(|&(a, c)| { let (x, y) = at(a, c); self.walled(x, y, gix, giy) }) {
                            break;
                        }
                        // (not in front of the door, nor on its tanks' spot, nor under a tree)
                        let in_box = |x: f32, y: f32, m: f32| {
                            let (ps2, pf2) = ((x - ex) * sx + (y - ey) * sy, (x - ex) * fx + (y - ey) * fy);
                            ps2 > s0 - m && ps2 < s1 + m && pf2 > f0 - m && pf2 < f1 + m
                        };
                        if door.is_some_and(|(x, y)| in_box(x, y, 1.8)) || tank.is_some_and(|(x, y)| in_box(x, y, 2.2)) {
                            d -= 0.5;
                            continue;
                        }
                        let (ax, ay) = at(s0, f1);
                        // (tree_in's box: from (ax, ay) along +s 0..w, out to its right (-f, if that is +s's right) 0..d)
                        let kt = -d * (fx * sy - fy * sx);
                        if self.tree_in(ax, ay, sx, sy, 0.0, w, kt.min(0.0), kt.max(0.0)) {
                            d -= 0.5;
                            continue;
                        }
                        // (the record: its front's middle and the heading with its depth to the right; a model with
                        // its posts on +x turned about so they stand away from the house)
                        let (mut px2, mut py2) = at((s0 + s1) * 0.5, f1);
                        let (mut nx, mut ny) = (bx, by);
                        // (its +x: t = (-n.y, n.x); +x is towards the house when t . s < 0)
                        if posts_out && (-ny * sx + nx * sy) < 0.0 {
                            let (bx2, by2) = at((s0 + s1) * 0.5, f0);
                            px2 = bx2;
                            py2 = by2;
                            nx = -nx;
                            ny = -ny;
                        }
                        let (tx, ty) = (-ny, nx);
                        let mut ring = [0.0f32; 8];
                        for (q, (a, c)) in [(s0, f0), (s1, f0), (s1, f1), (s0, f1)].iter().enumerate() {
                            let (x, y) = at(*a, *c);
                            ring[2 * q] = x;
                            ring[2 * q + 1] = y;
                        }
                        self.block(&ring);
                        self.fit = [px2, py2, d, w, ty.atan2(tx)];
                        return d;
                    }
                }
            }
        }
        0.0
    }

    pub fn fit_x(&self) -> f32 {
        self.fit[0]
    }
    pub fn fit_y(&self) -> f32 {
        self.fit[1]
    }
    /** the last carport's width (m) */
    pub fn fit_w(&self) -> f32 {
        self.fit[3]
    }
    /** the last carport's heading: its gate's line (radians from east; its depth to the right of it) */
    pub fn fit_head(&self) -> f32 {
        self.fit[4]
    }
}

impl Default for Yard {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /** a square compound 20 m, its gate in the south wall at x 4 (3.6 m), a 10 x 8 house in its north-west */
    fn yard() -> Yard {
        let mut y = Yard::new();
        y.begin(0.0, 0.0, 200.0);
        // (walls: a ring round 0..20; the gate's heading along the south wall eastward with the street on its left...
        // the street is south, so walking east the street is on the right: heading west)
        let wall: [i32; 10] = [0, 0, 200, 0, 200, 200, 0, 200, 0, 0];
        y.walls(&wall, &[5], 0.0, 0.0, 0.1);
        y.gates(&[140, 0], &[128], &[36], 0.0, 0.0, 0.1);
        // (house: x 2..12, y 10..18)
        let hv: [i32; 8] = [20, 100, 120, 100, 120, 180, 20, 180];
        y.outlines(&[0], &[0], &[4], &hv, 0, 0, 7, 0.0, 0.0, 0.1, true);
        y.build();
        y
    }

    #[test]
    fn carport_by_a_side_wall_with_the_door_in_front() {
        let mut y = yard();
        // (a door in the house's east wall at y 12: the carport keeps 1.8 m clear of it and off the way to it)
        // (a door in the south wall at x 10: the front is south; a carport by the east wall (x 12.5..15.7) is 2.5 m off)
        let d = y.carport(7.0, &[3.2], 4.6, 5.65, f32::NAN, f32::NAN, 10.0, 10.0, false);
        assert!(d > 0.0);
        let x = y.fit_x();
        assert!(x > 12.0 || x < 2.0, "by a side wall: {x}");
    }

    #[test]
    fn carport_inside_its_compound() {
        // (the house against the east wall: no room inside along its east side, and outside the wall is not its yard)
        let mut y = Yard::new();
        y.begin(0.0, 0.0, 200.0);
        let wall: [i32; 10] = [0, 0, 200, 0, 200, 200, 0, 200, 0, 0];
        y.walls(&wall, &[5], 0.0, 0.0, 0.1);
        y.gates(&[60, 0], &[128], &[36], 0.0, 0.0, 0.1);
        let hv: [i32; 8] = [100, 100, 196, 100, 196, 180, 100, 180];
        y.outlines(&[0], &[0], &[4], &hv, 0, 0, 7, 0.0, 0.0, 0.1, true);
        y.build();
        let d = y.carport(7.0, &[3.2], 4.6, 5.65, f32::NAN, f32::NAN, f32::NAN, f32::NAN, false);
        assert!(d > 0.0, "the west side fits");
        assert!(y.fit_x() < 10.0 && y.fit_x() > 0.0, "inside, west of the house: {}", y.fit_x());
    }

    #[test]
    fn carport_by_a_skew_house_far_from_the_origin() {
        // (house 1713 at Legon, 12 Dec 2026: its walls a degree or so off square, 8 km from the origin)
        let (ox, oy) = (7975.0f32, 2760.0f32);
        let mut y = Yard::new();
        y.begin(ox, oy, 200.0);
        let q = 0.05;
        let wall: Vec<i32> = [(-25.0, -25.0), (25.0, -25.0), (25.0, 25.0), (-25.0, 25.0), (-25.0, -25.0)].iter()
            .flat_map(|&(a, b): &(f32, f32)| [(a / q) as i32, (b / q) as i32]).collect();
        y.walls(&wall, &[5], ox, oy, q);
        y.gates(&[((7978.0 - ox) / q) as i16, ((2735.0 - oy) / q) as i16], &[128], &[36], ox, oy, q);
        let ring = [(7967.0, 2768.8), (7969.4, 2756.5), (7985.1, 2759.7), (7982.6, 2771.8)];
        let hv: Vec<i32> = ring.iter().flat_map(|&(a, b): &(f32, f32)| [((a - ox) / q) as i32, ((b - oy) / q) as i32]).collect();
        y.outlines(&[0], &[0], &[4], &hv, 0, 0, 7, ox, oy, q, true);
        y.build();
        let d = y.carport(7.0, &[3.2], 4.6, 5.65, f32::NAN, f32::NAN, 7980.1, 2758.6, false);
        assert!(d > 0.0);
        // (its front middle by the house's south-west or south-east corner, a car's width and a half out at most)
        let (x, yy) = (y.fit_x(), y.fit_y());
        let near = [(7969.4f32, 2756.5f32), (7985.1, 2759.7)].iter().map(|&(a, b)| (x - a).hypot(yy - b)).fold(f32::MAX, f32::min);
        assert!(near < 3.5, "by a front corner: {x} {yy} ({near} m)");
    }

    #[test]
    fn a_stand_is_in_a_porchs_way() {
        let mut y = yard();
        let free = y.room(0.0, 300.0, 1.0, 0.0, 0.0, 2.0, 4.0, -9.0);
        // (out from this wall is to the south: a stand from 1.5 to 3.5 m before it)
        y.stands(&[-1.0, 296.5, 3.0, 296.5, 3.0, 298.5, -1.0, 298.5]);
        let held = y.room(0.0, 300.0, 1.0, 0.0, 0.0, 2.0, 4.0, -9.0);
        assert_eq!(free, 4.0);
        assert!((held - 1.5).abs() < 1e-3, "{held}");
        assert!(!y.placed_hits(&[-1.0, 296.5, 3.0, 296.5, 3.0, 298.5, -1.0, 298.5]));
    }

    #[test]
    fn placed_hits_a_carport() {
        let mut y = yard();
        y.carport(7.0, &[3.2], 4.6, 5.65, f32::NAN, f32::NAN, f32::NAN, f32::NAN, false);
        let (x, yy) = (y.fit_x(), y.fit_y());
        // (a balcony's footprint against the house's east wall over it, and one well away)
        assert!(y.placed_hits(&[x - 2.0, yy + 1.0, x, yy + 1.0, x, yy + 2.5, x - 2.0, yy + 2.5]));
        assert!(!y.placed_hits(&[x - 30.0, yy, x - 28.0, yy, x - 28.0, yy + 1.5, x - 30.0, yy + 1.5]));
    }

    #[test]
    fn gate_goes_to_the_house() {
        let y = yard();
        assert_eq!(y.gates[5], 7.0);
    }

    #[test]
    fn carport_along_a_side_wall() {
        let mut y = yard();
        let d = y.carport(7.0, &[3.2], 4.6, 5.65, f32::NAN, f32::NAN, f32::NAN, f32::NAN, false);
        assert!(d >= 4.6, "a carport fits: {d}");
        let (x, yy, h) = (y.fit_x(), y.fit_y(), y.fit_head());
        // (along the house's east wall (x 12), half a metre out, its front by the front corner (y 10), depth north)
        assert!((x - (12.5 + 1.6)).abs() < 0.01, "beside the east wall: {x}");
        assert!(yy < 10.0 && yy > 8.0, "front by the corner: {yy}");
        // (depth north: n = (ty, -tx) = (0, 1), so t = (-1, 0): heading pi)
        assert!((h.abs() - std::f32::consts::PI).abs() < 1e-3, "heading {h}");
        // (posts out: turned about, its front the far end, depth south, posts (+x) east, away from the house)
        let mut y2 = yard();
        y2.carport(7.0, &[3.2], 4.6, 5.65, f32::NAN, f32::NAN, f32::NAN, f32::NAN, true);
        assert!(y2.fit_y() > 13.0 && y2.fit_head().abs() < 1e-3, "turned: {} {}", y2.fit_y(), y2.fit_head());
    }
}

// the waste bins (src/gen/wasteBins.ts): a child module, so it reads the gathered grids as they are
#[path = "bins.rs"]
mod bins;
