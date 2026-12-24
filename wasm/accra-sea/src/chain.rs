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
#[cfg(test)]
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
    /// the shore's own numbers at the columns' feet
    feet: crate::swell::Feet,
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

/// four columns' numbers at once, and what is done with them: the machine's own four-wide instructions, for left to the compiler it came out in
/// single steps and slower than one column after another
#[derive(Clone, Copy)]
struct Four(lanes::V);
#[cfg(target_arch = "wasm32")]
mod lanes {
    pub use core::arch::wasm32::{f32x4_add as add, f32x4_div as div, f32x4_mul as mul, f32x4_pmax as most, f32x4_pmin as least, f32x4_splat as of, f32x4_sub as sub, v128 as V};
    use core::arch::wasm32::*;
    #[inline(always)] pub fn new(a: [f32; 4]) -> V { f32x4(a[0], a[1], a[2], a[3]) }
    #[inline(always)] pub fn all(v: V) -> [f32; 4] { [f32x4_extract_lane::<0>(v), f32x4_extract_lane::<1>(v), f32x4_extract_lane::<2>(v), f32x4_extract_lane::<3>(v)] }
    /// `a` where `v` is under nothing, `b` where not
    #[inline(always)] pub fn under(v: V, a: V, b: V) -> V { v128_bitselect(a, b, f32x4_lt(v, f32x4_splat(0.0))) }
    /// rows for columns
    #[inline(always)] pub fn turned(a: V, b: V, c: V, d: V) -> [V; 4] {
        let (p, q) = (i32x4_shuffle::<0, 4, 1, 5>(a, b), i32x4_shuffle::<2, 6, 3, 7>(a, b));
        let (r, s) = (i32x4_shuffle::<0, 4, 1, 5>(c, d), i32x4_shuffle::<2, 6, 3, 7>(c, d));
        [i64x2_shuffle::<0, 2>(p, r), i64x2_shuffle::<1, 3>(p, r), i64x2_shuffle::<0, 2>(q, s), i64x2_shuffle::<1, 3>(q, s)]
    }
}
// (anywhere else, for the tests)
#[cfg(not(target_arch = "wasm32"))]
mod lanes {
    pub type V = [f32; 4];
    macro_rules! each { ($n:ident, $a:ident, $b:ident, $e:expr) => { #[inline(always)] pub fn $n(p: V, q: V) -> V { let f = |$a: f32, $b: f32| $e; [f(p[0], q[0]), f(p[1], q[1]), f(p[2], q[2]), f(p[3], q[3])] } } }
    each!(add, a, b, a + b);
    each!(sub, a, b, a - b);
    each!(mul, a, b, a * b);
    each!(div, a, b, a / b);
    each!(least, a, b, if b < a { b } else { a });
    each!(most, a, b, if a < b { b } else { a });
    #[inline(always)] pub fn of(v: f32) -> V { [v; 4] }
    #[inline(always)] pub fn new(a: [f32; 4]) -> V { a }
    #[inline(always)] pub fn all(v: V) -> [f32; 4] { v }
    #[inline(always)] pub fn under(v: V, a: V, b: V) -> V { std::array::from_fn(|l| if v[l] < 0.0 { a[l] } else { b[l] }) }
    #[inline(always)] pub fn turned(a: V, b: V, c: V, d: V) -> [V; 4] { std::array::from_fn(|l| [a[l], b[l], c[l], d[l]]) }
}
impl Four {
    #[inline(always)] fn of(v: f32) -> Four { Four(lanes::of(v)) }
    #[inline(always)] fn at_row(r: &[f32], i: usize) -> Four { Four(lanes::new([r[i], r[i + 1], r[i + 2], r[i + 3]])) }
    #[inline(always)] fn to_row(self, r: &mut [f32], i: usize) { r[i..i + 4].copy_from_slice(&lanes::all(self.0)); }
    #[inline(always)] fn least(self, o: Four) -> Four { Four(lanes::least(self.0, o.0)) }
    #[inline(always)] fn most(self, o: Four) -> Four { Four(lanes::most(self.0, o.0)) }
    #[inline(always)] fn at(self, a: f32, b: f32) -> Four { self.most(Four::of(a)).least(Four::of(b)) }
}
impl std::ops::Add for Four { type Output = Four; #[inline(always)] fn add(self, o: Four) -> Four { Four(lanes::add(self.0, o.0)) } }
impl std::ops::Sub for Four { type Output = Four; #[inline(always)] fn sub(self, o: Four) -> Four { Four(lanes::sub(self.0, o.0)) } }
impl std::ops::Mul for Four { type Output = Four; #[inline(always)] fn mul(self, o: Four) -> Four { Four(lanes::mul(self.0, o.0)) } }
impl std::ops::Div for Four { type Output = Four; #[inline(always)] fn div(self, o: Four) -> Four { Four(lanes::div(self.0, o.0)) } }

/// `n` substeps of four columns with the surf: what `step::<true>` does to each, in 32 bits and all four in one go. Not the same to the last bit
/// (tests::by_four), and nothing hangs on that bit: gpuocean's own look goes by the other
#[allow(clippy::too_many_arguments)]
fn step4(xs: &mut [Row], us: &mut [Row], vol: &[f32; SEG], fr: &[f64; NODES], drive: [f32; 4], ve: [f32; 4], n: usize, sub: f64, depth: f64, berm: [f64; 2]) {
    let of = Four::of;
    let (mut x, mut u) = ([of(0.0); NODES], [of(0.0); NODES]);
    for i in 0..NODES { x[i] = Four(lanes::new([xs[0][i], xs[1][i], xs[2][i], xs[3][i]])); u[i] = Four(lanes::new([us[0][i], us[1][i], us[2][i], us[3][i]])); }
    let (lr, dt, x_max, l_min) = (LR as f32, of(sub as f32), X_SURF as f32, LR as f32 * 0.2);
    let terr = |s: Four| {
        let up = (s - of(berm[0] as f32)).most(of(0.0));
        (s * of(SLOPE as f32)).at(-depth as f32, 3.0) + of(berm[1] as f32) * up * up
    };
    let push = |v: Four, slope: Four, dx: Four, fr: f32| {
        let a = (of(-GRAVITY as f32) * slope / dx).at(-(A_CAP as f32), A_CAP as f32);
        let fr = Four(lanes::under(v.0, lanes::of(fr * SURF_BACK as f32), lanes::of(fr)));
        (v + (a - fr * v) * dt).at(-(U_CAP as f32), U_CAP as f32)
    };
    for _ in 0..n {
        let mut eta = [of(0.0); SEG];
        for k in 0..SEG {
            let (a, b) = (x[k], x[k + 1]);
            let l = (b - a).most(of(0.4 * lr));
            let du = (u[k + 1] - u[k]).least(of(0.0));
            eta[k] = terr((a + b) * of(0.5)) + of(vol[k]) / l + (of(VISC_Q as f32) * du * du).least(of(Q_CAP as f32));
        }
        for i in 1..SEG { u[i] = push(u[i], eta[i] - eta[i - 1], ((x[i + 1] - x[i - 1]) * of(0.5)).most(of(lr)), fr[i] as f32); }
        u[SEG] = push(u[SEG], terr(x[SEG]) - eta[SEG - 1], ((x[SEG] - x[SEG - 1]) * of(0.5)).most(of(lr)), fr[SEG] as f32);
        x[0] = Four(lanes::new(drive));
        u[0] = Four(lanes::new(ve));
        for i in 1..NODES { x[i] = x[i] + u[i] * dt; }
        let mut gap = of(1.0);
        for i in 1..NODES { gap = gap.least(x[i] - x[i - 1]); }
        // (nodes too close push the next along, and none goes past the end: rare, so column by column)
        if lanes::all(gap.0).iter().any(|g| *g < l_min) || lanes::all(x[SEG].0).iter().any(|e| *e > x_max) {
            for l in 0..4 {
                let (mut p, mut q): (Row, Row) = (std::array::from_fn(|i| lanes::all(x[i].0)[l]), std::array::from_fn(|i| lanes::all(u[i].0)[l]));
                for i in 1..NODES { let at = p[i - 1] + l_min; if p[i] < at { p[i] = at; q[i] = q[i].max(q[i - 1]); } }
                if p[SEG] > x_max { p[SEG] = x_max; q[SEG] = q[SEG].min(0.0); }
                for i in 0..NODES {
                    let (mut a, mut b) = (lanes::all(x[i].0), lanes::all(u[i].0));
                    (a[l], b[l]) = (p[i], q[i]);
                    (x[i], u[i]) = (Four(lanes::new(a)), Four(lanes::new(b)));
                }
            }
        }
    }
    for i in 0..NODES { let (a, b) = (lanes::all(x[i].0), lanes::all(u[i].0)); for l in 0..4 { xs[l][i] = a[l]; us[l][i] = b[l]; } }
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

/// the same, four nodes at once (with the surf)
fn smooth4(a: &mut [Row], k: f32) {
    let k = Four::of(k);
    for j in 1..COLS - 1 {
        let (before, rest) = a.split_at_mut(j);
        let (now, after) = rest.split_at_mut(1);
        let (p, c, n) = (&before[j - 1], &mut now[0], &after[0]);
        for i in (0..NODES).step_by(4) { let v = Four::at_row(c, i); (v + k * (Four::at_row(p, i) + Four::at_row(n, i) - v - v)).to_row(c, i); }
    }
}
/// the wash as it is sent (wave_common.wgsl simAt): whole numbers of 1/1024 m from 32 m below nothing, half the bytes of `texels` and as near
/// everywhere (half floats are 8 mm apart from 8 m on, and the water's edge would go by such steps where it comes to rest). 24 Dec 2026
pub const SENT: (f32, f32) = (32.0, 1024.0);
pub fn sent(texels: &[f32], out: &mut Vec<u16>) {
    out.resize(texels.len(), 0);
    #[cfg(target_feature = "simd128")]
    {
        use std::arch::wasm32::*;
        let (add, by) = (f32x4_splat(SENT.0 + 0.5 / SENT.1), f32x4_splat(SENT.1));
        for (t, o) in texels.chunks_exact(8).zip(out.chunks_exact_mut(8)) {
            // SAFETY: eight numbers each, as the chunks are
            unsafe {
                let whole = |p: *const f32| i32x4_trunc_sat_f32x4(f32x4_mul(f32x4_add(v128_load(p as *const v128), add), by));
                v128_store(o.as_mut_ptr() as *mut v128, u16x8_narrow_i32x4(whole(t.as_ptr()), whole(t.as_ptr().add(4))));
            }
        }
    }
    #[cfg(not(target_feature = "simd128"))]
    for (t, o) in texels.iter().zip(out.iter_mut()) { *o = ((t + SENT.0 + 0.5 / SENT.1) * SENT.1) as u16; }
}
/// what the shaders read of four columns with the surf: each node's way from its rest with its share of the column's lobe, how far each sheet
/// of foam has ridden there (`rides`), the edge. `low`: how far back a node is ever drawn, `rest` where it rests, `part` its share
fn texels4(t: &mut [f32], x: &[Row], sheets: [&[Row]; 2], lobe: [f32; 4], low: &Row, rest: &Row, part: &Row) {
    let four = |r: &[Row], i: usize| Four(lanes::new([r[0][i], r[1][i], r[2][i], r[3][i]]));
    let (lobe, none) = (Four(lanes::new(lobe)), Four::of(0.0));
    let tip = four(x, SEG) + lobe;
    let mut p = four(x, SEG).most(Four::of(low[SEG]));
    let mut last = [four(sheets[0], SEG).most(Four::of(low[SEG])), four(sheets[1], SEG).most(Four::of(low[SEG]))];
    let mut q = last;
    for i in (0..NODES).rev() {
        let now = four(x, i);
        if i < SEG {
            let pi = now.most(Four::of(low[i]));
            let long = (p - pi).most(none);
            for s in 0..2 {
                let qi = four(sheets[s], i).most(Four::of(low[i]));
                q[s] = q[s] - (last[s] - qi).most(Four::of(0.65) * long).least(Four::of(1.5) * long);
                last[s] = qi;
            }
            p = pi;
        }
        let out = lanes::turned((now - Four::of(rest[i]) + lobe * Four::of(part[i])).0, (p - q[0]).0, tip.0, (p - q[1]).0);
        for l in 0..4 { Four(out[l]).to_row(t, (l * NODES + i) * 4); }
    }
}

impl Chain {
    pub fn new() -> Self {
        let mut c = Chain {
            x: vec![[0.0; NODES]; COLS], u: vec![[0.0; NODES]; COLS], vol: [0.0; SEG], rest: [0.0; NODES], fr: [0.0; NODES],
            prev_xi: [0.0; COLS], level_lp: [0.0; COLS], junc: [[0.0; 2]; COLS], normal: [[0.0; 2]; COLS],
            z_base: 0.0, shift: 0, t_cam_snap: 0.0, key: None, run: 1.0, ready: false, texels: vec![0.0; COLS * NODES * 4],
            high: [SJ as f32; COLS], foam: [0.0; COLS], lobes: [[0.0; 2]; COLS], lobe: [0.0; COLS], feet: Default::default(), time: 0.0, block: Vec::new(),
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

    /// the ribbon's own middle, by the camera's place along the coast
    pub fn follow(&mut self, t_cam: f64) { self.t_cam_snap = (t_cam / 0.4 + 0.5).floor() * 0.4; }

    /// one frame: `dt` 0 while the sea stands still; `lp` the share of the way the level goes to the sea's this frame;
    /// `t_cam` the camera's place along the coast
    pub fn update(&mut self, dt: f64, lp: f64, depth: f64, coast: &Coast, noise: &Noise, waves: &Waves, surf: Option<&Surf>, t_cam: f64) {
        if self.key != Some(depth) {
            self.key = Some(depth);
            self.reset(coast);
        }
        self.follow(t_cam);
        self.shift = 0;
        if dt > 0.0 {
            let steps = round((t_cam - self.z_base) / PITCH);
            if steps != 0.0 { self.slide(steps, coast); }
            // (with the surf as many as make the step 60 a second has, so half of them at 120)
            let substeps = if surf.is_some() { (min(dt, 0.04) / 0.0042).ceil().clamp(1.0, SUBSTEPS as f64) as usize } else { SUBSTEPS };
            let sub = min(dt, 0.04) / substeps as f64;
            // (with the surf, how high its waves come to each column's foot, those beside it taken in: a wave comes to one column a
            // moment before the next, and the wash went up between them in a wedge with a point to it, 23 Dec 2026)
            let mut comes = [0.0f64; COLS];
            if let Some(s) = surf {
                let off = -SJ - coast.shift;
                // (at every other foot, a metre apart, the mean of the two between: they are drawn together over more than that below)
                let junc = &self.junc;
                s.feet(&mut self.feet, |j| [junc[j][0] as f64 + coast.origin[0], -(junc[j][1] as f64 + coast.origin[1])], COLS, 2, off, &mut comes);
                for j in (1..COLS - 1).step_by(2) { comes[j] = 0.5 * (comes[j - 1] + comes[j + 1]); }
                for _ in 0..DRIVE_SOFT {
                    let mut before = comes[0];
                    for j in 1..COLS - 1 { let now = comes[j]; comes[j] = 0.25 * before + 0.5 * now + 0.25 * comes[j + 1]; before = now; }
                }
            }
            let near = (DRY_FROM - coast.shift).clamp(RUNS_LEAST, RUNS) / RUNS;
            let reach = near * RUNS * self.run.clamp(0.4, 1.6);
            let berm = [0.35 * reach, 0.6 / (0.65 * reach).powi(2)];
            let (chop, quick) = surf.map_or((1.0, 0.0), |s| (s.chop(-SJ - coast.shift), 1.0 - (-dt / SURF_TAU).exp()));
            let (mut feet, mut goes) = ([0.0f32; COLS], [0.0f32; COLS]);
            let mut own = [0.0f64; COLS + 1];
            for j in 0..COLS { if surf.is_none() || j % 2 == 0 || j == COLS - 1 { own[j] = waves.height(noise, self.junc[j][0] as f64, self.junc[j][1] as f64); } }
            // (with the surf at every other one, as above)
            if surf.is_some() { for j in (1..COLS - 1).step_by(2) { own[j] = 0.5 * (own[j - 1] + own[j + 1]); } }
            for j in 0..COLS {
                // (the foot is held to the sea's level, its short waves smoothed out)
                let level = own[j] / SLOPE;
                let was = self.level_lp[j] as f64;
                // (the surf's own broken waves come up to it: they move the foot at once, and as far as they are high)
                let (level, lp, x_max) = match surf {
                    None => (level, lp, X_MAX),
                    Some(_) => (level * chop * 0.5 + comes[j] * (SURF_RUN * near * self.run / SLOPE), quick, X_SURF),
                };
                self.level_lp[j] = (was + (level - was) * lp) as f32;
                let xi = self.level_lp[j] as f64;
                let ve = max(-MAX_DRIVE_SPEED, min((xi - self.prev_xi[j] as f64) / dt, MAX_DRIVE_SPEED)) as f32;
                self.prev_xi[j] = xi as f32;
                let (x, u) = (&mut self.x[j], &mut self.u[j]);
                let foot = (SJ + xi) as f32;
                if surf.is_some() { (feet[j], goes[j]) = (foot, ve); }
                else { for _ in 0..SUBSTEPS { step::<false>(x, u, &self.vol, &self.fr, 1.0, foot, ve, sub, depth, x_max, berm); } }
            }
            if surf.is_some() {
                for (j, (x, u)) in self.x.chunks_exact_mut(4).zip(self.u.chunks_exact_mut(4)).enumerate() {
                    let four = |a: &[f32; COLS]| [a[j * 4], a[j * 4 + 1], a[j * 4 + 2], a[j * 4 + 3]];
                    step4(x, u, &self.vol, &self.fr, four(&feet), four(&goes), substeps, sub, depth, berm);
                }
            }
            let k = if surf.is_some() { (SURF_ACROSS * dt / (PITCH * PITCH)).min(0.33) } else { SMOOTH };
            if surf.is_some() { smooth4(&mut self.x, k as f32); smooth4(&mut self.u, k as f32); }
            else { smooth(&mut self.x, k); smooth(&mut self.u, k); }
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
        if surf.is_some() {
            let (low, rest, part): (Row, Row, Row) = (std::array::from_fn(|i| drawn(i, f32::MIN)), std::array::from_fn(|i| self.rest[i] as f32), std::array::from_fn(share));
            for (j, t) in self.texels.chunks_exact_mut(NODES * 16).enumerate() {
                let j = j * 4;
                texels4(t, &self.x[j..j + 4], [&self.rode[0][j..j + 4], &self.rode[1][j..j + 4]], std::array::from_fn(|l| self.lobe[j + l]), &low, &rest, &part);
            }
            return;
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
    }

    /// from which part of the ribbon up (lod.rs CUTS) no wave stands on it, for the corners `every` columns apart of the piece whose columns stand at
    /// `along`: each lies where ocean.wgsl ribbonVertex puts it, and a corner over 0.6 m up from the waterline has no wave (there `offNow`). The
    /// places are the very ones the shader reads (texels). All corners above are clear, not only those asked: the field changes by no more than the way
    pub fn dry(&self, coast: &Coast, along: &[[f32; 2]], every: usize) -> usize {
        use crate::lod::{CUTS, WASH};
        /// the edge's own unevenness, and what the card's half floats may be off by, m
        const SPARE: f64 = 0.25;
        let last = CUTS.len() - 1;
        let mut from = 1;
        for a in along.iter().step_by(every) {
            let t = self.t_cam_snap + a[0] as f64;
            // (towards the traced coast's ends the wash runs up less: ocean.wgsl washVertex)
            if min(t - coast.range[0], coast.range[1] - t) < 61.0 { return last; }
            let col = min(max(((t - self.z_base) / WINDOW + 0.5) * (COLS as f64 - 1.0), 0.0), COLS as f64 - 1.0);
            let (j, f) = (min(col.floor(), COLS as f64 - 2.0) as usize, col - min(col.floor(), COLS as f64 - 2.0));
            let p = coast.sample(t).map(f64::from);
            // (a row's place up the beach, and what the field has there)
            let up = |r: usize| {
                let node = if r <= 71 { r as f64 - 12.0 } else { SEG as f64 - 0.5 * (WASH - r) as f64 };
                let (i, g) = (min(node.floor(), SEG as f64 - 1.0) as usize, node - min(node.floor(), SEG as f64 - 1.0));
                let x = |c: usize| { let o = c * NODES * 4; self.texels[o + i * 4] as f64 * (1.0 - g) + self.texels[o + i * 4 + 4] as f64 * g };
                let rest = SJ + node * LR;
                let s = max(rest + x(j) * (1.0 - f) + x(j + 1) * f, SJ - 2.4 + 0.02 * 24.0 * node / SEG as f64);
                (s, coast.up_at(p[0] + p[2] * s, p[1] + p[3] * s))
            };
            let mut r = WASH;
            let (mut s0, mut d0) = up(r);
            // (from the edge down, a few rows at a time, to where the last piece of it that is clear begins)
            while r > CUTS[from] {
                let q = if r > 66 { 66 } else { r - 6 };
                let (s, d) = up(q);
                if !(0.5 * (d + d0 - (s0 - s).abs()) > 0.6 + SPARE) { while CUTS[from] < r { from += 1; } break; }
                (r, s0, d0) = (q, s, d);
            }
            if from == last { break; }
        }
        from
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

    /// four columns at once against each by itself, half a minute of it: the same water, to a few millimetres
    #[test]
    fn sent_whole() {
        let t: Vec<f32> = (0..64).map(|k| k as f32 * 0.997 - 31.9).chain([-1e9, 1e9, 0.0, 12.0005, -12.0005, 3.0, 31.0, -31.0]).collect();
        let mut o = vec![];
        sent(&t, &mut o);
        for (a, b) in t.iter().zip(&o) { assert!((a.clamp(-32.0, 31.999) - (*b as f32 / SENT.1 - SENT.0)).abs() < 0.0006, "{a} {b}"); }
    }
    #[test]
    fn by_four() {
        let c = Chain::new();
        let row: Row = std::array::from_fn(|i| c.rest[i] as f32);
        let (mut x, mut u) = ([row; 4], [[0.0f32; NODES]; 4]);
        let (mut p, mut q) = (x, u);
        let (berm, sub) = ([0.35 * RUNS, 0.6 / (0.65 * RUNS).powi(2)], 1.0 / 240.0);
        let (mut was, mut worst, mut top) = ([0.0f32; 4], 0.0f32, 0.0f32);
        for k in 0..1800 {
            let t = k as f32 / 60.0;
            let foot: [f32; 4] = std::array::from_fn(|l| SJ as f32 + (2.4 + 0.5 * l as f32) * (t * (0.7 + 0.13 * l as f32)).sin().max(0.0).powi(3));
            let ve: [f32; 4] = std::array::from_fn(|l| if k == 0 { 0.0 } else { ((foot[l] - was[l]) * 60.0).clamp(-5.0, 5.0) });
            was = foot;
            step4(&mut p, &mut q, &c.vol, &c.fr, foot, ve, 4, sub, 40.0, berm);
            for l in 0..4 { for _ in 0..4 { step::<true>(&mut x[l], &mut u[l], &c.vol, &c.fr, SURF_BACK, foot[l], ve[l], sub, 40.0, X_SURF, berm); } }
            for l in 0..4 { top = top.max(x[l][SEG]); for i in 0..NODES { worst = worst.max((x[l][i] - p[l][i]).abs()); } }
        }
        println!("the edge ran to {top} m; the two apart by {worst} m at most");
        assert!(top > 2.0 && worst < 0.02, "{top} {worst}");
    }

    /// every corner the ribbon has in the part said to be free of waves lies out of their reach (ocean.wgsl ribbonVertex `offNow`), on a shore that
    /// bends, at three tides, half a minute of it; and but for high water some of it is found
    #[test]
    fn no_wave_on_the_dry_part() {
        use crate::lod::{Lod, CHUNK, CUTS, WASH};
        let (w, h, res) = (700usize, 100usize, 1.0);
        let rows = (0..h).map(|j| [0, w as i32, (j * w) as i32]).collect();
        let dw = (0..h * w).map(|k| { let (x, z) = ((k % w) as f32 + 0.5 - 350.0, (k / w) as f32 + 0.5 - 50.0); (5.0 * (x / 21.0).sin() + 2.0 * (x / 8.0).cos() - z) * 0.95 }).collect();
        let mut coast = Coast::new(Some(Field { x0: -350.0, y1: 50.0, res, w: w as f64, h: h as f64, rows, dw }));
        coast.soft = true;
        coast.follow(0.0, 0.0);
        let (noise, waves, l) = (Noise::new(4), Waves::new(), Lod::new(0.4, 172.0));
        for tide in [-0.5, 0.0, 0.5] {
            let mut coast = coast.at_rest();
            let mut s = Surf::new();
            s.on = 1.0;
            s.set_beach(Beach::default());
            s.tide = tide;
            coast.shift = s.up();
            coast.write();
            let mut c = Chain::new();
            let (mut found, mut all, mut asked, mut spent) = (0usize, 0usize, 0u32, 0u128);
            for k in 0..900 {
                s.step(1.0 / 30.0, 0.0, 0.0);
                c.update(1.0 / 30.0, 0.05, 6.0, &coast, &noise, &waves, Some(&s), 0.0);
                if k % 15 != 0 { continue; }
                for (j, wide) in (0..(l.along.len() - 1) / CHUNK).map(|j| (j, 1 << (j % 4))) {
                    let along = &l.along[j * CHUNK..=(j + 1) * CHUNK];
                    let t0 = std::time::Instant::now();
                    let from = c.dry(&coast, along, wide);
                    spent += t0.elapsed().as_nanos();
                    asked += 1;
                    found += WASH - CUTS[from];
                    all += WASH - CUTS[1];
                    for a in along.iter().step_by(wide) { for r in CUTS[from]..=WASH {
                        if from == CUTS.len() - 1 { continue; }
                        let t = c.t_cam_snap + a[0] as f64;
                        let fx = if r <= 71 { r as f64 - 12.0 } else { 63.0 - 0.5 * (79 - r) as f64 };
                        let col = (((t - c.z_base) / WINDOW + 0.5) * 159.0).clamp(0.0, 159.0);
                        let of = |j: usize, i: usize| c.texels[(j * NODES + i) * 4] as f64;
                        let (i, j) = ((fx as usize).min(62), (col as usize).min(158));
                        let (g, f) = (fx - i as f64, col - j as f64);
                        let x = (of(j, i) * (1.0 - g) + of(j, i + 1) * g) * (1.0 - f) + (of(j + 1, i) * (1.0 - g) + of(j + 1, i + 1) * g) * f;
                        let b = fx * 24.0 / 63.0;
                        let up = (SJ + b * (-SJ / 24.0) + x).max(0.02 * b + SJ - 2.4);
                        let p = coast.sample(t).map(f64::from);
                        for uneven in [-0.113, 0.0, 0.113] {
                            let at = coast.up_at(p[0] + p[2] * (up + uneven), p[1] + p[3] * (up + uneven));
                            assert!(at > 0.6, "tide {tide}, {t} m along, row {r} from {}: {at} m up", CUTS[from]);
                        }
                    } }
                }
            }
            println!("tide {tide:+.1}: {}% of the sheet free of waves, {:.2} us a piece", 100 * found / all, spent as f64 / asked as f64 / 1000.0);
            // (at high water the runs are short, and round these bends no whole piece is out of the waves' reach)
            assert!(tide > 0.25 || found * 8 > all);
        }
    }

    /// what the shaders get of four columns, against `rides` a column at a time
    #[test]
    fn texels_by_four() {
        let c = Chain::new();
        let at = |s: f32| -> Vec<Row> { (0..4).map(|l| std::array::from_fn(|i| c.rest[i] as f32 + (s + l as f32) * (i as f32 / 30.0) + 0.02 * ((i * (l + 3)) as f32 * s).sin())).collect() };
        let (x, a, b, lobe) = (at(2.3), at(0.4), at(-0.9), [0.1f32, -0.2, 0.0, 0.5]);
        let (low, rest, part): (Row, Row, Row) = (std::array::from_fn(|i| drawn(i, f32::MIN)), std::array::from_fn(|i| c.rest[i] as f32), std::array::from_fn(share));
        let mut t = vec![0.0; NODES * 16];
        texels4(&mut t, &x, [&a, &b], lobe, &low, &rest, &part);
        for l in 0..4 {
            let mut w = [[0.0f32; 4]; NODES];
            rides(&x[l], &a[l], |i, m| w[i][1] = m);
            rides(&x[l], &b[l], |i, m| w[i][3] = m);
            for i in 0..NODES { w[i][0] = x[l][i] - rest[i] + lobe[l] * part[i]; w[i][2] = x[l][SEG] + lobe[l]; for k in 0..4 { assert!((t[(l * NODES + i) * 4 + k] - w[i][k]).abs() < 1e-5, "{l} {i} {k}"); } }
        }
    }

    /// what a frame of it costs, by its parts (cargo test --release -- --ignored --nocapture costs)
    #[test]
    #[ignore]
    fn costs() {
        let (w, h, res) = (400usize, 18usize, 10.0);
        let rows = (0..h).map(|j| [0, w as i32, (j * w) as i32]).collect();
        let dw = (0..h).flat_map(|j| std::iter::repeat((80.0 - (j as f32 + 0.5) * 10.0) + 10.0).take(w)).collect();
        let mut coast = Coast::new(Some(Field { x0: -2000.0, y1: 80.0, res, w: w as f64, h: h as f64, rows, dw }));
        coast.soft = true;
        coast.follow(0.0, 0.0);
        let (noise, waves) = (Noise::new(4), Waves::new());
        let mut s = Surf::new();
        s.on = 1.0;
        s.set_beach(Beach::default());
        s.step(1.0 / 60.0, 0.0, 0.0);
        let mut c = Chain::new();
        let time = |what: &str, n: u32, f: &mut dyn FnMut()| { f(); let t = std::time::Instant::now(); for _ in 0..n { f(); } println!("{what}: {:.1} us", t.elapsed().as_secs_f64() * 1e6 / n as f64); };
        for _ in 0..600 { s.step(1.0 / 60.0, 0.0, 0.0); c.update(1.0 / 60.0, 0.02, 40.0, &coast, &noise, &waves, Some(&s), 0.0); }
        time("the surf's step", 2000, &mut || s.step(1.0 / 60.0, 0.0, 0.0));
        time("the wash, 60 a second", 600, &mut || c.update(1.0 / 60.0, 0.02, 40.0, &coast, &noise, &waves, Some(&s), 0.0));
        time("the wash, 120 a second", 600, &mut || c.update(1.0 / 120.0, 0.02, 40.0, &coast, &noise, &waves, Some(&s), 0.0));
        time("of that what stands still", 600, &mut || c.update(0.0, 0.02, 40.0, &coast, &noise, &waves, Some(&s), 0.0));
        let mut all = 0.0;
        time("the surf's height at the feet", 600, &mut || for &[x, z] in &c.junc { all += s.height(x as f64, -(z as f64), 4.0, 0.0).0; });
        time("the feet's places", 600, &mut || c.place_all(&coast));
        time("the block", 600, &mut || c.write_block(&coast, 0.0));
        time("all four tables", 10, &mut || { s.remake(); s.step(0.0, 0.0, 0.0); });
        let mut tide = 0.0;
        time("the surf's step with the tide on the move", 400, &mut || { tide += 0.001; s.tide = tide; s.step(1.0 / 60.0, 0.0, 0.0); });
        let mut x = 0.0;
        time("the surf's step at 70 m/s", 1500, &mut || { x += 70.0 / 60.0; s.step(1.0 / 60.0, x, 0.0); });
        println!("{all}");
    }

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
