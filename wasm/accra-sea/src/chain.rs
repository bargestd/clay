//! The wash on the beach: gpuocean's swash film (vendor/chain.js ChainSim, in JavaScript until 23 Dec 2026), column by
//! column along the coast: a chain of nodes from the sea's 0.25 m of water up to the water's edge, each segment a fixed
//! volume of water, driven at its foot by the sea's level. The maths is the JavaScript's own, in doubles over the same
//! 32-bit state, so what comes out is the same to the bit (tools/sea/washcheck.mjs).
use crate::coast::Coast;
use crate::js::{max, min, round};
use crate::read::{self, SLOPE as SLOPE32};
use crate::swell::Surf;
use crate::waves::{Noise, Waves};

pub const NODES: usize = 64;
/// the columns along the coast: MAIN_COLS in vendor/shaders/wave_common.wgsl (gpuocean's 96 more were its island's)
pub const COLS: usize = 160;
const SEG: usize = NODES - 1;
const SUBSTEPS: usize = 4;
/// the window's length along the coast, m
const WINDOW: f64 = 160.0;
const PITCH: f64 = WINDOW / (COLS as f64 - 1.0);
const SLOPE: f64 = 0.06;
const GRAVITY: f64 = 9.81;
const FRICTION: f64 = 0.3;
const VISC_Q: f64 = 0.25;
const A_CAP: f64 = 25.0;
const U_CAP: f64 = 6.0;
const Q_CAP: f64 = 0.5;
const MAX_DRIVE_SPEED: f64 = 5.0;
const REST_DEPTH: f64 = 0.25;
/// the smoothing between neighbouring columns, a step
const SMOOTH: f64 = 0.04;
/// and with the surf, m^2/s: water that stands higher here than beside it runs that way too. A wave goes over in stretches, and by so
/// little as gpuocean's each stretch ran up the sand as a slab with a corner like a cut sheet of paper (23 Dec 2026)
const SURF_ACROSS: f64 = 14.0;
/// how many times the waves' height at the columns' feet is taken with its neighbours' (12: some 2.5 m to a side)
const DRIVE_SOFT: usize = 12;
/// the edge comes up in lobes some metres wide, each round in front with a notch between it and the next, the deeper the farther it has run (m, m a
/// metre, the most), and they go over into others once round in LOBE_TIME s. The water's own sums smooth neighbours together, so the edge was one
/// line ruled along the beach, 24 Dec 2026: the lobes lie on what is drawn and told, not in those sums
const LOBE: [f64; 3] = [0.10, 0.16, 0.9];
const LOBE_TIME: f64 = 26.0;
/// the furthest up the beach the edge runs, m
const X_MAX: f64 = 13.0;
/// and with the surf (as far as the sea block goes)
const X_SURF: f64 = 21.5;
/// the seconds the foot takes to follow the surf's level, and how much of its height (over the beach's slope) it moves by
const SURF_TAU: f64 = 0.22;
const SURF_RUN: f64 = 0.45;
/// how far up the beach the longest runs go, m from the tide's own waterline; but no farther than this from the mean one, where the
/// beach's first tables stand, and never less than so much. It is the beach's own berm that stops them: past half of that the sand
/// they climb rises more and more, so they slow down and turn, none at a line. They ran twenty metres (Kobina, 23 Dec 2026: "the water
/// that comes ashore comes too far")
const RUNS: f64 = 8.0;
const DRY_FROM: f64 = 10.4;
const RUNS_LEAST: f64 = 3.4;
/// how much of its friction the water has on its way back down (1 without the surf: gpuocean's own). With all of it the thin edge
/// crept back at half a metre a second: the beach never drained between two waves, and the last of the foam hung on it in scraps
const SURF_BACK: f64 = 0.3;
/// the junction with the sea, and a segment's length at rest
const SJ: f64 = -REST_DEPTH / SLOPE;
const LR: f64 = REST_DEPTH / SLOPE / SEG as f64;

/// the sea block's columns' floats, and how the furthest reach and the edge's foam fall back (a second)
const STRIDE: usize = 8;
const HIGH_FALL: f64 = 0.1;
const FOAM_FALL: f64 = 0.45;
/// how long a sheet of the wash's foam lies before it is laid afresh, s (froth.wgsl fades it in and out over that)
const LAID: f64 = 1.5;
/// the block's longest run-up, m
const BLOCK_RUN: f32 = 22.0;
pub const BLOCK: usize = read::HEADER + COLS * STRIDE + COLS * NODES * 2;

type Row = [f32; NODES];

/// where the shader draws a node (ocean.wgsl washAt: never drawn back farther than WASH_BACK), m up the beach
#[inline]
fn drawn(i: usize, x: f32) -> f32 { x.max((SJ - 2.4 + 0.02 * 24.0 * i as f64 / SEG as f64) as f32) }
/// how far each node has carried its foam (m) since it lay at `laid`: with the edge of the sheet as far as that has come, and from
/// there down with the water, but never drawn out to more than some one and a half times its length or pressed to less than two
/// thirds of it: a sheet laid while the water was a hand's breadth wide and then run up twelve metres of beach was drawn out into
/// rulers' lines (23 Dec 2026)
fn rides(now: &Row, laid: &Row, mut out: impl FnMut(usize, f32)) {
    let (mut p, mut q) = (drawn(SEG, now[SEG]), drawn(SEG, laid[SEG]));
    out(SEG, p - q);
    for i in (0..SEG).rev() {
        let (pi, qi) = (drawn(i, now[i]), drawn(i, laid[i]));
        let (long, was) = ((p - pi).max(0.0), drawn(i + 1, laid[i + 1]) - qi);
        q -= was.clamp(0.65 * long, 1.5 * long);
        p = pi;
        out(i, p - q);
    }
}

pub struct Chain {
    /// each node's place (m up the beach from the still shoreline) and speed, a row a column
    x: Vec<Row>,
    u: Vec<Row>,
    /// a segment's water, m^2
    vol: [f32; SEG],
    /// the nodes at rest; the friction at each
    rest: [f64; NODES],
    fr: [f64; NODES],
    prev_xi: [f32; COLS],
    level_lp: [f32; COLS],
    /// each column's foot in the local frame, and the way up the beach there
    junc: [[f32; 2]; COLS],
    normal: [[f32; 2]; COLS],
    /// the window's middle by arclength; columns it moved by in the last step; the camera's place, snapped
    pub z_base: f64,
    pub shift: i32,
    pub t_cam_snap: f64,
    /// the depth the chain was set up for (None: from rest at the next step)
    pub key: Option<f64>,
    /// how far the surf's wash runs against what the waves give it (1)
    pub run: f64,
    pub ready: bool,
    /// what the shaders read: displacement, speed, the edge, 0 a node (simTex, NODES x COLS). With the surf the second and the
    /// fourth are `rode`
    pub texels: Vec<f32>,
    /// where the water at each node was when its foam was last laid down, two sheets of it by turns: the foam rides on the very
    /// water it lies on (froth.wgsl), and a sheet is laid afresh when nothing of it shows, before it is drawn out of shape
    rode: [Vec<Row>; 2],
    /// how many times the sheets were laid: the first at every whole number, the second half way between
    pub laid: f64,
    /// the furthest the edge reached lately, its foam, its place a step ago
    high: [f32; COLS],
    foam: [f32; COLS],
    /// two numbers a column its lobes are made of, fixed to the place on the shore, and how far its edge lies before the water's own now (m)
    lobes: [[f32; 2]; COLS],
    lobe: [f32; COLS],
    time: f64,
    /// the sea block (read.rs), made only where something asks for it
    pub block: Vec<f32>,
}

/// how much of its column's lobe a node has: none at the foot, all of it at the edge
#[inline(always)]
fn share(i: usize) -> f32 { let k = i as f32 / SEG as f32; k * k }

#[inline(always)]
fn terr(s: f64, depth: f64) -> f64 { min(max(SLOPE * s, -depth), 3.0) }

/// one column, one substep. `berm` (SURF): where the beach begins to rise faster than its slope, and how much
#[inline]
#[allow(clippy::too_many_arguments)]
fn step<const SURF: bool>(x: &mut Row, u: &mut Row, vol: &[f32; SEG], fr: &[f64; NODES], back: f64, drive: f32, ve: f32, sub: f64, depth: f64, x_max: f64, berm: [f64; 2]) {
    let terr = |s: f64, depth: f64| { let h = terr(s, depth); if SURF { let up = max(s - berm[0], 0.0); h + berm[1] * up * up } else { h } };
    let mut eta = [0.0f32; SEG];
    for k in 0..SEG {
        let (a, b) = (x[k] as f64, x[k + 1] as f64);
        let l = max(b - a, 0.4 * LR);
        let du = u[k + 1] as f64 - u[k] as f64;
        let q = if du < 0.0 { min(VISC_Q * du * du, Q_CAP) } else { 0.0 };
        eta[k] = (terr((a + b) / 2.0, depth) + vol[k] as f64 / l + q) as f32;
    }
    let push = |v: f32, slope: f64, dx: f64, fr: f64| {
        let a = max(-A_CAP, min(-GRAVITY * slope / dx, A_CAP));
        let v = v as f64;
        let fr = if v < 0.0 { fr * back } else { fr };
        let n = (v + (a - fr * v) * sub) as f32;
        max(-U_CAP, min(n as f64, U_CAP)) as f32
    };
    for i in 1..NODES - 1 {
        // (eta sits at the segments' middles; the edge's own ground is at the edge itself, half a segment away)
        let dx = max((x[i + 1] as f64 - x[i - 1] as f64) / 2.0, LR);
        u[i] = push(u[i], eta[i] as f64 - eta[i - 1] as f64, dx, fr[i]);
    }
    let i = NODES - 1;
    let dx = max((x[i] as f64 - x[i - 1] as f64) / 2.0, LR);
    u[i] = push(u[i], terr(x[i] as f64, depth) - eta[i - 1] as f64, dx, fr[i]);

    x[0] = drive;
    u[0] = ve;
    for i in 1..NODES { x[i] = (x[i] as f64 + u[i] as f64 * sub) as f32; }
    // (nodes too close push the next along: rare, so first whether any are)
    let l_min = LR * 0.2;
    let mut tight = 0u32;
    for i in 1..NODES { tight |= ((x[i] as f64) < x[i - 1] as f64 + l_min) as u32; }
    if tight != 0 {
        for i in 1..NODES {
            let at = x[i - 1] as f64 + l_min;
            if (x[i] as f64) < at {
                x[i] = at as f32;
                if u[i] < u[i - 1] { u[i] = u[i - 1]; }
            }
        }
    }
    if x[NODES - 1] as f64 > x_max {
        x[NODES - 1] = x_max as f32;
        if u[NODES - 1] > 0.0 { u[NODES - 1] = 0.0; }
    }
}

/// each node's place drawn to its neighbours' along the shore, from one end to the other (the ends stay)
fn smooth(a: &mut [Row], k: f64) {
    for j in 1..COLS - 1 {
        let (before, rest) = a.split_at_mut(j);
        let (now, after) = rest.split_at_mut(1);
        let (p, c, n) = (&before[j - 1], &mut now[0], &after[0]);
        for i in 0..NODES {
            let v = c[i] as f64;
            c[i] = (v + k * (p[i] as f64 + n[i] as f64 - 2.0 * v)) as f32;
        }
    }
}

impl Chain {
    pub fn new() -> Self {
        let mut c = Chain {
            x: vec![[0.0; NODES]; COLS], u: vec![[0.0; NODES]; COLS], vol: [0.0; SEG], rest: [0.0; NODES], fr: [0.0; NODES],
            prev_xi: [0.0; COLS], level_lp: [0.0; COLS], junc: [[0.0; 2]; COLS], normal: [[0.0; 2]; COLS],
            z_base: 0.0, shift: 0, t_cam_snap: 0.0, key: None, run: 1.0, ready: false, texels: vec![0.0; COLS * NODES * 4],
            high: [SJ as f32; COLS], foam: [0.0; COLS], lobes: [[0.0; 2]; COLS], lobe: [0.0; COLS], time: 0.0, block: Vec::new(),
            rode: [vec![[0.0; NODES]; COLS], vec![[0.0; NODES]; COLS]], laid: 0.0,
        };
        for k in 0..SEG { c.vol[k] = (LR * (REST_DEPTH - (k as f64 + 0.5) * LR * SLOPE)) as f32; }
        for i in 0..NODES {
            c.rest[i] = SJ + i as f64 * LR;
            c.fr[i] = FRICTION * (1.0 + 3.0 * i as f64 / SEG as f64);
        }
        c
    }

    /// a column's place on the coast
    fn place(&mut self, j: usize, coast: &Coast) {
        let c = coast.sample(self.z_base + (j as f64 / (COLS as f64 - 1.0) - 0.5) * WINDOW);
        self.normal[j] = [c[2], c[3]];
        self.junc[j] = [(c[0] as f64 + c[2] as f64 * SJ) as f32, (c[1] as f64 + c[3] as f64 * SJ) as f32];
        let (x, z) = (c[0] as f64 + coast.origin[0], c[1] as f64 + coast.origin[1]);
        self.lobes[j] = [crate::bed::noise(x, z, 4.2, 71) as f32, crate::bed::noise(x, z, 4.2, 72) as f32];
    }
    /// every column's, after the coast's table or the local frame moved
    pub fn place_all(&mut self, coast: &Coast) {
        for j in 0..COLS { self.place(j, coast); }
    }

    fn reset(&mut self, coast: &Coast) {
        self.place_all(coast);
        for r in &mut self.x { for (v, s) in r.iter_mut().zip(&self.rest) { *v = *s as f32; } }
        for r in &mut self.u { r.fill(0.0); }
        self.prev_xi.fill(0.0);
        self.level_lp.fill(0.0);
        self.high.fill(0.0);
        self.foam.fill(0.0);
        for k in 0..2 { self.rode[k].copy_from_slice(&self.x); }
        self.ready = true;
    }

    /// the window moved along the coast by whole columns: each keeps its water; those that come in from beyond start as
    /// the last one's
    fn slide(&mut self, steps: f64, coast: &Coast) {
        let s = steps.clamp(-(COLS as f64), COLS as f64) as i32;
        self.z_base += s as f64 * PITCH;
        fn rows<T: Copy>(a: &mut [T], s: i32) {
            let n = a.len();
            let k = (s.unsigned_abs() as usize).min(n);
            if s > 0 {
                let last = a[n - 1];
                a.copy_within(k.., 0);
                a[n - k..].fill(last);
            } else {
                let first = a[0];
                a.copy_within(..n - k, k);
                a[..k].fill(first);
            }
        }
        rows(&mut self.x, s);
        rows(&mut self.u, s);
        for r in &mut self.rode { rows(r, s); }
        rows(&mut self.prev_xi, s);
        rows(&mut self.level_lp, s);
        rows(&mut self.high, s);
        rows(&mut self.foam, s);
        self.place_all(coast);
        self.shift = s;
    }

    /// one frame: `dt` 0 while the sea stands still; `lp` the share of the way the level goes to the sea's this frame;
    /// `t_cam` the camera's place along the coast
    pub fn update(&mut self, dt: f64, lp: f64, depth: f64, coast: &Coast, noise: &Noise, waves: &Waves, surf: Option<&Surf>, t_cam: f64) {
        if self.key != Some(depth) {
            self.key = Some(depth);
            self.reset(coast);
        }
        self.t_cam_snap = (t_cam / 0.4 + 0.5).floor() * 0.4;
        self.shift = 0;
        if dt > 0.0 {
            let steps = round((t_cam - self.z_base) / PITCH);
            if steps != 0.0 { self.slide(steps, coast); }
            let sub = min(dt, 0.04) / SUBSTEPS as f64;
            // (with the surf, how high its waves come to each column's foot, those beside it taken in: a wave comes to one column a
            // moment before the next, and the wash went up between them in a wedge with a point to it, 23 Dec 2026)
            let mut comes = [0.0f64; COLS];
            if let Some(s) = surf {
                let off = -SJ - coast.shift;
                for (h, &[jx, jz]) in comes.iter_mut().zip(&self.junc) { *h = s.height(jx as f64 + coast.origin[0], -(jz as f64 + coast.origin[1]), off, 0.0).0; }
                for _ in 0..DRIVE_SOFT {
                    let mut before = comes[0];
                    for j in 1..COLS - 1 { let now = comes[j]; comes[j] = 0.25 * before + 0.5 * now + 0.25 * comes[j + 1]; before = now; }
                }
            }
            let near = (DRY_FROM - coast.shift).clamp(RUNS_LEAST, RUNS) / RUNS;
            let reach = near * RUNS * self.run.clamp(0.4, 1.6);
            let berm = [0.35 * reach, 0.6 / (0.65 * reach).powi(2)];
            for j in 0..COLS {
                // (the foot is held to the sea's level, its short waves smoothed out)
                let [jx, jz] = self.junc[j];
                let level = waves.height(noise, jx as f64, jz as f64) / SLOPE;
                let was = self.level_lp[j] as f64;
                // (the surf's own broken waves come up to it: they move the foot at once, and as far as they are high)
                let (level, lp, x_max) = match surf {
                    None => (level, lp, X_MAX),
                    Some(s) => {
                        let off = -SJ - coast.shift;
                        (level * s.chop(off) * 0.5 + comes[j] * (SURF_RUN * near * self.run / SLOPE), 1.0 - (-dt / SURF_TAU).exp(), X_SURF)
                    }
                };
                self.level_lp[j] = (was + (level - was) * lp) as f32;
                let xi = self.level_lp[j] as f64;
                let ve = max(-MAX_DRIVE_SPEED, min((xi - self.prev_xi[j] as f64) / dt, MAX_DRIVE_SPEED)) as f32;
                self.prev_xi[j] = xi as f32;
                let (x, u) = (&mut self.x[j], &mut self.u[j]);
                let foot = (SJ + xi) as f32;
                if surf.is_some() { for _ in 0..SUBSTEPS { step::<true>(x, u, &self.vol, &self.fr, SURF_BACK, foot, ve, sub, depth, x_max, berm); } }
                else { for _ in 0..SUBSTEPS { step::<false>(x, u, &self.vol, &self.fr, 1.0, foot, ve, sub, depth, x_max, berm); } }
            }
            let k = if surf.is_some() { (SURF_ACROSS * dt / (PITCH * PITCH)).min(0.33) } else { SMOOTH };
            smooth(&mut self.x, k);
            smooth(&mut self.u, k);
            self.time += dt;
            if surf.is_some() {
                let was = self.laid;
                self.laid = (was + dt / LAID) % 4096.0;
                for (k, at) in [0.0, 0.5].into_iter().enumerate() {
                    if (was + at).floor() != (self.laid + at).floor() { self.rode[k].copy_from_slice(&self.x); }
                }
            }
            let (sn, cs) = (std::f64::consts::TAU * self.time / LOBE_TIME).sin_cos();
            for j in 0..COLS {
                let (tip, v) = (self.x[j][NODES - 1], self.u[j][NODES - 1]);
                self.lobe[j] = if surf.is_some() {
                    let [a, b] = self.lobes[j];
                    let l = 1.0 - (1.0 - (2.2 * (a as f64 * cs + b as f64 * sn).abs()).min(1.0)).powi(2);
                    ((LOBE[0] + LOBE[1] * (tip as f64).max(0.0)).min(LOBE[2]) * (l - 0.7)) as f32
                } else { 0.0 };
                let tip = tip + self.lobe[j];
                self.high[j] = tip.max(self.high[j] - (HIGH_FALL * dt) as f32);
                let made = ((v.abs() - 0.25) / 1.5).clamp(0.0, 1.0);
                self.foam[j] = made.max(self.foam[j] - (FOAM_FALL * dt) as f32);
            }
        }
        for (t, (x, u)) in self.texels.chunks_exact_mut(NODES * 4).zip(self.x.iter().zip(&self.u)) {
            let tip = x[NODES - 1];
            for i in 0..NODES {
                let o = i * 4;
                t[o] = (x[i] as f64 - self.rest[i]) as f32;
                t[o + 1] = u[i];
                t[o + 2] = tip;
            }
        }
        if surf.is_some() {
            for (j, t) in self.texels.chunks_exact_mut(NODES * 4).enumerate() {
                let (a, b) = (&self.rode[0][j], &self.rode[1][j]);
                let now = &self.x[j];
                rides(now, a, |i, m| t[i * 4 + 1] = m);
                rides(now, b, |i, m| t[i * 4 + 3] = m);
                let lobe = self.lobe[j];
                for i in 0..NODES { t[i * 4] += lobe * share(i); t[i * 4 + 2] += lobe; }
            }
        }
    }

    /// the sea block for everyone else (read.rs), in world metres
    pub fn write_block(&mut self, coast: &Coast, tide: f64) {
        if self.block.is_empty() { self.block = vec![0.0; BLOCK]; }
        let b = &mut self.block[..BLOCK];
        let (at, nodes) = (read::HEADER, read::HEADER + COLS * STRIDE);
        b[read::VERSION] = if self.ready { 1.0 } else { 0.0 };
        b[read::TIME] = self.time as f32;
        b[read::COLUMNS] = COLS as f32;
        b[read::STRIDE] = STRIDE as f32;
        b[read::NODES] = NODES as f32;
        b[read::AT_COLUMNS] = at as f32;
        b[read::AT_NODES] = nodes as f32;
        b[read::TIDE] = tide as f32;
        b[read::RUN_UP] = BLOCK_RUN;
        let pitch = (BLOCK_RUN - read::FOOT) / (NODES - 1) as f32;
        let [ox, oz] = coast.origin;
        for j in 0..COLS {
            let (n, q, mut x, u) = (self.normal[j], self.junc[j], self.x[j], &self.u[j]);
            for (i, x) in x.iter_mut().enumerate() { *x += self.lobe[j] * share(i); }
            let c = &mut b[at + j * STRIDE..at + (j + 1) * STRIDE];
            c[0] = (q[0] as f64 - n[0] as f64 * SJ + ox) as f32;
            c[1] = (q[1] as f64 - n[1] as f64 * SJ + oz) as f32;
            c[2] = n[0];
            c[3] = n[1];
            c[4] = x[NODES - 1];
            c[5] = u[NODES - 1];
            c[6] = self.high[j];
            c[7] = self.foam[j];
            // (the depth at a node: its segments' water over their length, none at the edge; walked up the beach once)
            let seg = |k: usize| self.vol[k] / (x[k + 1] - x[k]).max(0.4 * LR as f32);
            let deep = |i: usize| if i == NODES - 1 { 0.0 } else if i == 0 { seg(0) } else { 0.5 * (seg(i - 1) + seg(i)) };
            let out = &mut b[nodes + j * NODES * 2..nodes + (j + 1) * NODES * 2];
            let mut k = 0usize;
            let (mut d0, mut d1) = (deep(0), deep(1));
            for i in 0..NODES {
                let s = read::FOOT + i as f32 * pitch;
                while k < SEG - 1 && x[k + 1] < s { k += 1; d0 = d1; d1 = deep(k + 1); }
                let (depth, speed) = if s >= x[NODES - 1] { (0.0, 0.0) }
                    else if s <= x[0] { (-s * SLOPE32, u[0]) }
                    else {
                        let f = ((s - x[k]) / (x[k + 1] - x[k]).max(1e-6)).clamp(0.0, 1.0);
                        (d0 + (d1 - d0) * f, u[k] + (u[k + 1] - u[k]) * f)
                    };
                out[i * 2] = depth.max(0.0);
                out[i * 2 + 1] = speed;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::coast::{Coast, Field};
    use crate::bed::Beach;

    /// how far up the beach the wash runs, by the tide: a straight shore, the coast's own bed and swell, a quarter of an hour of it
    #[test]
    fn runs_up() {
        let (w, h, res) = (400usize, 18usize, 10.0);
        // (the sea to the south: metres in from the waterline, along z = 0)
        let rows = (0..h).map(|j| [0, w as i32, (j * w) as i32]).collect();
        let dw = (0..h).flat_map(|j| std::iter::repeat((80.0 - (j as f32 + 0.5) * 10.0) + 10.0).take(w)).collect();
        let field = Field { x0: -2000.0, y1: 80.0, res, w: w as f64, h: h as f64, rows, dw };
        let mut coast = Coast::new(Some(field));
        coast.soft = true;
        coast.follow(0.0, 0.0);
        let (noise, waves) = (Noise::new(4), Waves::new());
        // (a tide to a thread, seven minutes each)
        let (coast, noise, waves) = (&coast, &noise, &waves);
        std::thread::scope(|t| for tide in [-0.5, 0.0, 0.25, 0.5] { t.spawn(move || {
            let mut coast = coast.at_rest();
            let mut s = Surf::new();
            s.on = 1.0;
            s.set_beach(Beach::default());
            s.tide = tide;
            coast.shift = s.up();
            coast.write();
            let mut c = Chain::new();
            let (mut tops, mut top, mut was, mut all) = (Vec::new(), vec![0.0f32; COLS], vec![0.0f32; COLS], Vec::new());
            for k in 0..(420 * 30) {
                s.step(1.0 / 30.0, 0.0, 0.0);
                c.update(1.0 / 30.0, 0.05, 6.0, &coast, noise, waves, Some(&s), 0.0);
                if k < 900 { continue; }
                for j in (0..COLS).step_by(4) {
                    let tip = c.x[j][NODES - 1];
                    all.push(tip);
                    // (a run: from where the edge turned back to where it turns again)
                    if tip < was[j] && top[j] > 0.0 { tops.push(top[j]); top[j] = 0.0; }
                    if tip > was[j] + 0.01 { top[j] = tip; }
                    was[j] = tip;
                }
            }
            tops.sort_by(f32::total_cmp);
            all.sort_by(f32::total_cmp);
            let q = |v: &Vec<f32>, f: f64| v[((v.len() - 1) as f64 * f) as usize];
            println!("tide {tide:+.2}: the waterline {:+.1} m; {} runs: half to {:.1} m, nine in ten {:.1}, the most {:.1}; from the mean line {:.1}; the edge lies at {:.1} ({:.1} to {:.1})",
                s.up(), tops.len(), q(&tops, 0.5), q(&tops, 0.9), q(&tops, 1.0), s.up() + q(&tops, 1.0) as f64, q(&all, 0.5), q(&all, 0.05), q(&all, 0.95));
            // (half of them are the second swell's, and low where a wave stands between two of its stretches)
            assert!(s.up() + (q(&tops, 1.0) as f64) < 13.0 && q(&tops, 0.5) > 0.6, "tide {tide}");
        }); });
    }
}
