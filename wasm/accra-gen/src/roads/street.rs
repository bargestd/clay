//! The road chunks' kernel, continued: what src/gen/roads.ts still walked itself until the second port of 20 Dec 2026 (the
//! same day, bit for bit): the ground under the roads with the level crossings' planes, what reshaped kerbs leave beside
//! them, the carriageways' lines in their looks, the paint stopped at speed ramps and cut to the chunk, the kerbs and drains
//! broken at the railways, the furniture, the cables and the crossings' tables.
use super::detail::{slice, Detail};
use super::drops::Drops;
use super::line::{hash32, hash_at, length, rand01};
use super::poly::{hi, lo, Rings};
use super::ramps::{self, At};
use super::surf::{self, Axes};
use super::{bed, clip, deco, decals_at, fills, furn, solid_at, xing, RoadKernel};
use crate::roadlook::{RoadLooks, ALONG, AXIS, KERB, ON};
use crate::walls::{hyp, jround};
use accra_ground::crossings::Field;
use accra_ground::drape::{level_chunk, On};
use accra_ground::{GroundMesh, GroundTerrain};
use wasm_bindgen::prelude::*;

const KERB_W: f64 = 0.18;
/// a kerb inlet's width along the kerb (m)
const INLET_W: f64 = 0.75;
/// src/gen/markings.ts MDK
const EDGE: u8 = 4;
const HATCH: u8 = 20;
/// src/gen/roadKinds.ts DK
const RUT: u8 = 7;

/// a kerb's paint: bare, black and yellow, black and white
const PAINT: [Option<[u8; 3]>; 3] = [None, Some([236, 188, 36]), Some([236, 236, 230])];

/// a paint's seed byte at a line's first point (the shader's dash phase and wear pattern)
fn paint_seed(p: &[f64]) -> u8 { hash_at(p[0], p[1], 7.0) as u8 }

/// where a line's nodes are along it (m)
fn nodes_along(p: &[f64], nodes: &[u32]) -> Vec<f64> {
    let (mut acc, mut out) = (0.0, Vec::with_capacity(nodes.len()));
    if nodes.is_empty() { return out; }
    for i in 0..p.len() / 2 {
        if i > 0 { acc += hyp(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]); }
        if nodes.contains(&(i as u32)) { out.push(acc); }
    }
    out
}
/// the inlets of a part `from` .. `to` of their line, along the part
fn inlets_in(d: &[f64], from: f64, to: f64) -> Vec<f64> { d.iter().map(|d| d - from).filter(|d| *d > -INLET_W && *d < to - from + INLET_W).collect() }
fn part(p: &[f64], a: f64, b: f64) -> Vec<f64> { let mut q = Vec::new(); slice(p, a, b, &mut q); q }

/// a kerb's run in one paint and section
struct Run { paint: usize, along0: f64, caps: u32, style: u32 }
/// what a kerb or a drain is laid by
struct Street<'a> { on: On<'a>, drop: Option<&'a Drops>, rails: Option<&'a Field>, dt: &'a mut Detail }
impl Street<'_> {
    /// a kerb, broken either side of a railway crossing's track, its ends capped: the crossing's panel runs through, and the
    /// train (until 10 Dec the kerb ran on over the rails, 15 cm proud of them)
    fn kerb(&mut self, p: &[f64], r: &Run, inlets: &[f64]) {
        let Some(clear) = xing::clear(self.rails, p, KERB_W) else {
            self.dt.kerb(&self.on, self.drop, p, PAINT[r.paint], r.along0, r.caps, r.style, inlets);
            return;
        };
        let total = length(p);
        for [f, t] in clear {
            let caps = (if f > 1e-6 { 1 } else { r.caps & 1 }) | if t < total - 1e-6 { 2 } else { r.caps & 2 };
            self.dt.kerb(&self.on, self.drop, &part(p, f, t), PAINT[r.paint], r.along0 + f, caps, r.style, &inlets_in(inlets, f, t));
        }
    }
}

/// `f` of what is laid along the streets and the staged numbers
macro_rules! street {
    ($k:expr, $g:expr, |$s:ident, $inp:ident, $b:ident| $f:expr) => {{
        let RoadKernel { inp: $inp, ch, dt, fine, rails, .. } = $k;
        let $b = ch.b;
        $g.with(|t, bed| {
            #[allow(unused_mut)]
            let mut $s = Street { on: On { t, bed, fine: *fine, high: false }, drop: ch.drop.as_ref(), rails: rails.as_deref(), dt };
            $f
        })
    }};
}

#[wasm_bindgen]
impl RoadKernel {
    /// The ground laid flat under `n` staged rings (each a surface's) in the chunk of the bounds given, whose corner is the
    /// terrain's mesh corner (i0, j0), and level with the rails at the sunk crossings; where its tile lies (none: it is as it
    /// is)
    #[allow(clippy::too_many_arguments)]
    pub fn bed(&mut self, g: &GroundTerrain, n: usize, i0: i32, j0: i32, x0: f64, y0: f64, x1: f64, y1: f64) -> *const f32 {
        self.mask.clear();
        self.mask.resize(bed::CORNERS, 0);
        let (mut k, mut uv, mut xs) = (0, Vec::new(), Vec::new());
        for _ in 0..n { bed::mark(&mut self.mask, Rings::read(&self.inp, &mut k).v, x0, y1, &mut uv, &mut xs); }
        g.with(|t| {
            self.tile = level_chunk(t, i0, j0, &self.mask).unwrap_or_default();
            if let Some(x) = &self.rails { xing::level(t, x, &[x0, y0, x1, y1], &mut self.tile); }
        });
        if self.tile.is_empty() { std::ptr::null() } else { self.tile.as_ptr() }
    }
    /// what the staged kerbs reshaped in the editor lay beside them (fills.rs), into the answer: how many numbers
    pub fn fills(&mut self, x0: f64, y0: f64, x1: f64, y1: f64) -> usize {
        self.out.clear();
        fills::fills(&self.inp, &[x0, y0, x1, y1], &mut self.out);
        self.out.len()
    }
    /// the staged rings cut to the chunk, in their place; whether anything is left of them
    pub fn clip(&mut self) -> bool {
        self.out.clear();
        let some = clip::rings(Rings::read(&self.inp, &mut 0), &self.ch.b, &mut self.out) > 0;
        if self.inp.len() < self.out.len() { self.inp.resize(self.out.len(), 0.0); }
        self.inp[..self.out.len()].copy_from_slice(&self.out);
        some
    }

    /// The chunk's carriageways' centre lines, which the road shader draws its wear by: metres along the way (running on
    /// across chunk borders), offset from the centre line (left of travel positive) and the half width, with the lanes,
    /// traffic level, wear and seed as the colour. `n` staged: points, half width, the colour (3), metres along at the first
    /// point, then the points. A look set on the road, or on a stretch of it, takes the line in parts, each in its look; the
    /// rank stays, so the road still runs through its junctions as it did. `rows`, four a look: its traffic, wear, seed (no
    /// number: the road's own) and dust as the fourth road coordinate carries it (0: the city's)
    pub fn axes(&mut self, n: usize, looks: &RoadLooks, rows: &[f64]) {
        let (mut k, mut count, mut out) = (0, 0, Vec::new());
        let mut add = |p: &[f64], cum0: f64, hw: f64, col: [f64; 3], rank: f64, dust: f64, ends: [bool; 2]| {
            let m = p.len() / 2;
            let cuts = ends[0] as usize + ends[1] as usize;
            out.extend_from_slice(&[m as f64, hw, col[0], col[1], col[2], rank, dust, cuts as f64]);
            let mut cum = cum0;
            for i in 0..m {
                if i > 0 { cum += hyp(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]); }
                out.extend_from_slice(&[p[2 * i], p[2 * i + 1], cum]);
            }
            // (the planes it is cut on where its look ends: the place, the way along)
            for (on, i, j, at) in [(ends[0], 0, 1, 0), (ends[1], m.wrapping_sub(2), m.wrapping_sub(1), m.wrapping_sub(1))] {
                if !on { continue; }
                let (dx, dy) = (p[2 * j] - p[2 * i], p[2 * j + 1] - p[2 * i + 1]);
                let l = accra_ground::js::or1(hyp(dx, dy));
                out.extend_from_slice(&[p[2 * at], p[2 * at + 1], dx / l, dy / l]);
            }
            count += 1;
        };
        for _ in 0..n {
            let h = &self.inp[k..k + 6];
            let (m, hw, col, cum0) = (h[0] as usize, h[1], [h[2], h[3], h[4]], h[5]);
            let p = &self.inp[k + 6..k + 6 + 2 * m];
            k += 6 + 2 * m;
            let rank = (col[0] as u32 >> 5) as f64 + lo(hw, 20.0) / 40.0;
            let runs = looks.runs(p, AXIS);
            if runs.is_empty() { add(p, cum0, hw, col, rank, 0.0, [false; 2]); continue; }
            let last = runs.len() / 3 - 1;
            for (i, r) in runs.chunks_exact(3).enumerate() {
                let q = part(p, r[0], r[1]);
                if q.len() < 4 { continue; }
                let (mut c, mut dust) = (col, 0.0);
                if r[2] >= 0.0 {
                    let o = &rows[4 * (r[2] as usize >> 1)..][..4];
                    let attr = col[0] as u32;
                    c = [((attr & 31) | (if o[0].is_nan() { attr >> 5 } else { o[0] as u32 }) << 5) as f64, if o[1].is_nan() { col[1] } else { o[1] }, if o[2].is_nan() { col[2] } else { o[2] }];
                    dust = o[3];
                }
                add(&q, cum0 + r[0], hw, c, rank, dust, [i > 0, i < last]);
            }
        }
        self.ch.axes = Axes::new(&out, count, self.ch.b[0], self.ch.b[1]);
    }

    /// The speed ramps near the chunk, which the lines along the road stop at (laid at the road's level, they showed through
    /// the table; a stop line or a zebra on one is painted on it): `n` staged, each its kind, east, north, heading, and its
    /// road's width
    pub fn ramps_near(&mut self, n: usize) {
        self.boxes = self.inp[..5 * n].chunks_exact(5).map(|r| ramps::box_of_ramp(&self.looks, r[0] as u8, At::turned(r[1], r[2], r[3]), r[4])).collect();
    }
    /// A line of the city's paint along `n` staged points: off the speed ramps, and in the looks set on its road. `seed`: the
    /// line's, for how worn it is, from freshly repainted to almost gone; `across`: a stop line or a zebra, whole in its
    /// road's look. `rows`, three a look: its paint's fade (no number: the line's own), whether it has ruts, whether its
    /// centre lines are its class's (yellow: `centre`)
    #[allow(clippy::too_many_arguments)]
    pub fn paint(&mut self, g: &GroundMesh, n: usize, hw: f64, kind: u8, seed: u32, across: bool, centre: bool, looks: &RoadLooks, rows: &[f64], base: u32, keep: bool) -> *const u32 {
        let own = if kind == RUT { 255 } else { jround(255.0 * (0.3 + 0.7 * rand01(hash32(seed), 7))) as u8 };
        let look = |c: f64| if c >= 0.0 { &rows[3 * (c as usize >> 1)..][..3] } else { &[f64::NAN, 1.0, 0.0][..] };
        let fade = |o: &[f64]| if kind == RUT || o[0].is_nan() { own } else { o[0] as u8 };
        self.decals(g, false, base, keep, |on, l, d| {
            let p = &l.inp[..2 * n];
            let sd = paint_seed(p);
            let mut lay = |q: &[f64], from: f64| {
                if across {
                    let e = q.len();
                    let o = look(looks.at((q[0] + q[e - 2]) / 2.0, (q[1] + q[e - 1]) / 2.0, ON) as f64);
                    deco::ribbon(on, q, hw, kind, fade(o), 0, sd, from, l.ts, d);
                    return;
                }
                let runs = looks.runs(q, ALONG);
                if runs.is_empty() { deco::ribbon(on, q, hw, kind, own, 0, sd, from, l.ts, d); }
                for r in runs.chunks_exact(3) {
                    let o = look(r[2]);
                    if kind == RUT && o[1] == 0.0 { continue; }
                    deco::ribbon(on, &part(q, r[0], r[1]), hw, kind, fade(o), (centre && o[2] != 0.0) as u8, sd, from + r[0], l.ts, d);
                }
            };
            // (an earth road's ruts end where a surface is drawn over it)
            let under = if kind == RUT { l.ch.cut.as_ref() } else { None };
            let mut lay = |q: &[f64], from: f64| match under { None => lay(q, from), Some(c) => for (r, at) in c.areas.free_line(q) { lay(&r, from + at); } };
            match if across { None } else { ramps::off(p, l.boxes) } {
                None => lay(p, 0.0),
                Some(parts) => for (q, from) in &parts { lay(q, *from); },
            }
        })
    }
    /// a line of paint drawn in the editor along `n` staged points (in parts where it has `gaps`): its part in the chunk
    #[allow(clippy::too_many_arguments)]
    pub fn drawn_paint(&mut self, g: &GroundMesh, n: usize, gaps: &[u32], hw: f64, kind: u8, fade: u8, size: u8, seed: u8, base: u32, keep: bool) -> *const u32 {
        self.decals(g, false, base, keep, |on, l, d| for p in clip::line(&l.inp[..2 * n], &l.ch.b, gaps) { deco::ribbon(on, &p.pts, hw, kind, fade, size, seed, p.along0, l.ts, d) })
    }
    /// A hatched area, its outline `n` staged points: its part in the chunk draped on the ground, u along the whole area's
    /// main axis and w across it, metres about its middle (so each chunk's part carries on the stripes of the next), and an
    /// edge line round it, 0.15 m wide. `seed` below 0: the edge's by its place
    #[allow(clippy::too_many_arguments)]
    pub fn hatch(&mut self, g: &GroundMesh, n: usize, fade: u8, seed: i32, size: u8, edge: u8, base: u32, keep: bool) -> *const u32 {
        self.decals(g, false, base, keep, |on, l, d| {
            let mut ring = l.inp[..2 * n].to_vec();
            let a = surf::main_axis(&ring);
            let mut cut = Vec::new();
            let len = [ring.len() as f64];
            // (in pieces small enough to lie on the ground as drawn, as a surface is)
            if clip::rings(Rings { len: &len, v: &ring }, &l.ch.b, &mut cut) > 0 {
                deco::hatch(on, l.lay.pieces(on, Rings::read(&cut, &mut 0)), surf::centre(&ring), [a.cos(), a.sin()], [HATCH, fade, seed as u8, size], d);
            }
            ring.extend_from_within(..2);
            for p in clip::line(&ring, &l.ch.b, &[]) {
                deco::ribbon(on, &p.pts, 0.075, EDGE, fade, edge, if seed >= 0 { seed as u8 } else { paint_seed(&p.pts) }, p.along0, l.ts, d);
            }
        })
    }

    // ---- along the streets (after `detail`, before `made`)
    /// the paint a city kerb has of its own (its line as the pack has it: `n` staged points): bare 0, yellow 1, white 2.
    /// About one kerb line in five is painted in 1 m blocks (roundabouts, medians and junctions in the reference pass), and
    /// those the pack says (`always`), from 12 m long
    pub fn kerb_paint(&self, n: usize, always: bool) -> u8 {
        let p = &self.inp[..2 * n];
        let h = hash_at(p[0], p[1], 1.0);
        if (always || rand01(h, 17) < 0.2) && length(p) >= 12.0 { if rand01(h, 19) < 0.55 { 1 } else { 2 } } else { 0 }
    }
    /// A city kerb along `n` staged points in `paint` (`set`: the editor's, over any look's), drain holes at `nodes`. Along a
    /// road whose look was set, or a stretch of it: in parts, each in its side's paint and section, capped where the section
    /// changes. `rows`, two a side of a look: its section, its paint (no number: the kerb's own)
    #[allow(clippy::too_many_arguments)]
    pub fn kerb(&mut self, g: &GroundMesh, n: usize, paint: u8, set: bool, nodes: &[u32], looks: &RoadLooks, rows: &[f64]) {
        street!(self, g, |s, inp, _b| {
            let p = &inp[..2 * n];
            let (inlets, runs) = (nodes_along(p, nodes), looks.runs(p, KERB));
            if runs.is_empty() { s.kerb(p, &Run { paint: paint as usize, along0: 0.0, caps: 3, style: 0 }, &inlets); return; }
            let row = |i: usize| { let c = runs[3 * i + 2]; if c >= 0.0 { &rows[2 * c as usize..][..2] } else { &[0.0, f64::NAN][..] } };
            let last = runs.len() / 3 - 1;
            for (i, r) in runs.chunks_exact(3).enumerate() {
                let o = row(i);
                let caps = (i == 0 || row(i - 1)[0] != o[0]) as u32 | ((i == last || row(i + 1)[0] != o[0]) as u32) << 1;
                let paint = if set || o[1].is_nan() { paint as usize } else { o[1] as usize };
                s.kerb(&part(p, r[0], r[1]), &Run { paint, along0: r[0], caps, style: o[0] as u32 }, &inlets_in(&inlets, r[0], r[1]));
            }
        });
    }
    /// a kerb drawn or made in the editor along `n` staged points, in parts where it has `gaps`: its part in the chunk
    pub fn drawn_kerb(&mut self, g: &GroundMesh, n: usize, gaps: &[u32], paint: u8, nodes: &[u32]) {
        street!(self, g, |s, inp, b| {
            let p = &inp[..2 * n];
            let inlets = nodes_along(p, nodes);
            for q in clip::line(p, &b, gaps) {
                let here: Vec<f64> = inlets.iter().map(|d| d - q.along0).filter(|d| *d > -INLET_W && *d < length(&q.pts) + INLET_W).collect();
                s.kerb(&q.pts, &Run { paint: paint as usize, along0: q.along0, caps: q.caps(), style: 0 }, &here);
            }
        });
    }
    /// A city drain along `n` staged points: open (kind 0), covered (1, `cover` the editor's kind a stretch) or a ditch (2),
    /// stopped either side of a railway crossing (a culvert carries it under the track)
    #[allow(clippy::too_many_arguments)]
    pub fn drain(&mut self, g: &GroundMesh, n: usize, hw: f64, k: u32, kind: u8, cover: &[u8]) {
        street!(self, g, |s, inp, _b| {
            let p = &inp[..2 * n];
            let Some(clear) = xing::clear(s.rails, p, hw) else {
                if kind == 1 { s.dt.covered(&s.on, p, hw, k, 0.0, f64::INFINITY, true, cover, 0) } else { s.dt.channel(&s.on, p, hw, kind == 2, 3, false) }
                return;
            };
            let total = length(p);
            for [f, t] in clear {
                let last = t >= total - 1e-6;
                if kind == 1 { s.dt.covered(&s.on, p, hw, k, f, t, last, cover, (f > 1e-6) as u32 | (!last as u32) << 1) } else { s.dt.channel(&s.on, &part(p, f, t), hw, kind == 2, 3, false) }
            }
        });
    }
    /// A road drain made in the editor of the city's, merged or broken apart (`gaps`): its part in the chunk, built as the
    /// city's are, capped only at its own ends; slabs each by the chunk its start is in
    #[allow(clippy::too_many_arguments)]
    pub fn drawn_drain(&mut self, g: &GroundMesh, n: usize, gaps: &[u32], hw: f64, k: u32, kind: u8, cover: &[u8]) {
        street!(self, g, |s, inp, b| {
            let p = &inp[..2 * n];
            if kind == 1 {
                // (slabs laid along each part of it on its own, from its start: a part's last slab ends where the part does)
                for (r0, r1) in clip::runs(n, gaps) {
                    let whole = &p[2 * r0..2 * r1 + 2];
                    let (cover, k) = (&cover[r0.min(cover.len())..r1.min(cover.len())], k.wrapping_add(r0 as u32));
                    let clear = xing::clear(s.rails, whole, hw);
                    for q in clip::line(whole, &b, &[]) {
                        let (from, to) = (q.along0, q.along0 + length(&q.pts));
                        let Some(clear) = &clear else { s.dt.covered(&s.on, whole, hw, k, from, to, q.end, cover, 0); continue; };
                        for c in clear {
                            let (f, t) = (hi(from, c[0]), lo(to, c[1]));
                            if t - f < 0.3 { continue; }
                            s.dt.covered(&s.on, whole, hw, k, f, t, q.end && t >= to - 1e-6, cover, (f > from + 1e-6) as u32 | ((t < to - 1e-6) as u32) << 1);
                        }
                    }
                }
                return;
            }
            for q in clip::line(p, &b, gaps) {
                let Some(clear) = xing::clear(s.rails, &q.pts, hw) else { s.dt.channel(&s.on, &q.pts, hw, kind == 2, q.caps(), false); continue; };
                let len = length(&q.pts);
                for [f, t] in clear {
                    let caps = (if f > 1e-6 { 1 } else { q.caps() & 1 }) | if t < len - 1e-6 { 2 } else { q.caps() & 2 };
                    s.dt.channel(&s.on, &part(&q.pts, f, t), hw, kind == 2, caps, false);
                }
            }
        });
    }
    /// along `n` staged points: a guardrail (0) or a median barrier (1), broken either side of a railway crossing's track, as
    /// the drains are (the train runs through), or a slab over a drain `hw` either side (2)
    pub fn along(&mut self, g: &GroundMesh, n: usize, what: u8, hw: f64) {
        street!(self, g, |s, inp, _b| {
            let p = &inp[..2 * n];
            if what == 2 { s.dt.slab(&s.on, p, hw); return; }
            let mut one = |q: &[f64]| if what == 0 { s.dt.guardrail(&s.on, q) } else { s.dt.barrier(&s.on, q) };
            match xing::clear(s.rails, p, 0.4) { None => one(p), Some(c) => for [f, t] in c { one(&part(p, f, t)); } }
        });
    }

    /// the wires of the city's pole looks (furn.rs): for each of the three how many, then across, over the foot, sag each
    pub fn wires(&mut self, a: &[f64]) {
        let mut k = 0;
        for w in &mut self.furn.wires {
            let n = a[k] as usize;
            *w = a[k + 1..k + 1 + 3 * n].chunks_exact(3).map(|q| [q[0], q[1], q[2]]).collect();
            k += 1 + 3 * n;
        }
    }
    /// the speed ramps' looks from now on (src/workers/protocol.ts GenRamps: x, y, high, top, slope, across each)
    pub fn ramp_looks(&mut self, f: &[f32]) { self.looks = ramps::Looks::new(f); }
    /// The street furniture and the cables as staged (furn.rs `lay`), in the chunk about (ox, oy): where two batches lie, the
    /// speed ramps and their paint, then the records, the cables and their cells, each a place and a length
    #[allow(clippy::too_many_arguments)]
    pub fn furnish(&mut self, g: &GroundMesh, ox: f64, oy: f64, q: f64, seed: u32, solid: u32, paint: u32, keep: bool) -> *const u32 {
        let RoadKernel { inp, ch, m, d, areas, fine, rails, looks, furn, .. } = self;
        m.begin(solid);
        d.begin(paint, keep);
        g.with(|t, bed| {
            let on = On { t, bed, fine: *fine, high: false };
            furn.lay(&on, &furn::Site { o: [ox, oy], q, seed, drop: ch.drop.as_ref(), ways: &areas[3], looks }, inp, m, d);
            if let (true, Some(x)) = (keep, rails) { d.on_tables(x, |x, y| on.h(x, y)); }
        });
        self.spans[..14].copy_from_slice(&solid_at(m));
        self.spans[14..28].copy_from_slice(&decals_at(d));
        for (i, v) in [&furn.props, &furn.cables, &furn.cells].into_iter().enumerate() { self.spans[28 + 2 * i..30 + 2 * i].copy_from_slice(&[v.as_ptr() as u32, v.len() as u32]); }
        self.spans.as_ptr()
    }

    /// which of the chunk's neighbours the crossings' tables laid in it reach into (xing.rs `reach`), and 16 where it lays
    /// any
    pub fn crossings_here(&self) -> u32 {
        let (Some(f), b) = (&self.rails, &self.ch.b) else { return 0 };
        xing::reach(f, b) | (f.x.iter().any(|c| c.within(b)) as u32) << 4
    }
    /// the tables of the level crossings whose middle is in the chunk, each laid whole (it may reach a few metres into the
    /// next)
    pub fn lay_crossings(&mut self, g: &GroundMesh, base: u32) -> *const u32 {
        let RoadKernel { ch, m, fine, rails, .. } = self;
        m.begin(base);
        g.with(|t, bed| {
            let on = On { t, bed, fine: *fine, high: false };
            for c in rails.iter().flat_map(|f| &f.x).filter(|c| c.within(&ch.b)) { xing::lay(&on, c, m); }
        });
        self.batch()
    }

    /// A speed ramp on a road drawn in the editor (src/workers/drawnRoads.ts), across it at (x, y), where it runs (tx, ty):
    /// the paved table in the look given, on the road's top (`lift` over the ground), from edge to edge (`half` m either
    /// side), or in two where a raised median parts it (`median` m either side: 0 none); where its batch lies. The answer:
    /// how far it reaches along and across, then its signs, `edge` m from its middle to the road's edge (x, y, the ground,
    /// head each; `ramps`: where the road's are)
    #[allow(clippy::too_many_arguments)]
    pub fn drawn_ramp(&mut self, g: &GroundTerrain, lift: f64, x: f64, y: f64, tx: f64, ty: f64, look: &[f64], half: f64, median: f64, edge: f64, seed: u32, near: &[f64]) -> *const u32 {
        let RoadKernel { m, out, .. } = self;
        m.begin(0);
        let (at, t) = (At { x, y, tx, ty }, ramps::shape(&ramps::Look { high: look[0], top: look[1], slope: look[2], across: look[3] }, half));
        out.clear();
        out.extend_from_slice(&[t.half + t.ramp, t.across]);
        g.with(|g| {
            let top = |x: f64, y: f64| g.height_at(x, y) + lift;
            if median > 0.0 && t.across > median + 0.5 {
                ramps::table(&top, at, -t.across, -median, &t, seed, true, m);
                ramps::table(&top, at, median, t.across, &t, seed.wrapping_add(1), true, m);
            } else { ramps::table(&top, at, -t.across, t.across, &t, seed, true, m); }
            ramps::signs(at, edge, near, |x, y, h| out.extend_from_slice(&[x, y, g.height_at(x, y), h]));
        });
        self.batch()
    }
    /// how many numbers the last answer has
    pub fn out_len(&self) -> usize { self.out.len() }
}

/// which of a mesh's points (three.js axes) are on one of the ramps (x, y, the road's way, how far it reaches along and
/// across it each): the paint of a drawn road stops there
#[wasm_bindgen]
pub fn on_ramps(p: &[f32], ramps: &[f64]) -> Vec<u8> {
    let b: Vec<_> = ramps.chunks_exact(6).map(|r| ramps::box_at(At { x: r[0], y: r[1], tx: r[2], ty: r[3] }, r[4], r[5])).collect();
    p.chunks_exact(3).map(|q| b.iter().any(|r| {
        let (dx, dy) = (q[0] as f64 - r[0], -q[2] as f64 - r[1]);
        (dx * r[2] + dy * r[3]).abs() <= r[4] && (dy * r[2] - dx * r[3]).abs() <= r[5]
    }) as u8).collect()
}

/// A chunk's carriageway centre lines for the game (wasm/accra-phys statics.rs ROAD_REC: a spawn goes on the nearest): per
/// segment east and north at each end (m from the chunk's centre), half the width (m), then lanes | one-way << 4. From the
/// pack's lines of the chunk: each one's axis (none: below 0), how many points, its width (dm), their points one after
/// another, and the axes' attributes (the low five bits)
#[wasm_bindgen]
pub fn carriageways(ax: &[i32], len: &[u16], w: &[u8], v: &[i32], attr: &[u8], q: f64) -> Vec<f32> {
    let (mut out, mut k) = (Vec::new(), 0);
    for (i, &a) in ax.iter().enumerate() {
        let p = &v[k..k + 2 * len[i] as usize];
        k += p.len();
        if a < 0 { continue; }
        let hw = hi(1.0, w[i] as f64 / 20.0) as f32;
        for j in 1..p.len() / 2 {
            out.extend([2 * j - 2, 2 * j - 1, 2 * j, 2 * j + 1].map(|m| (p[m] as f64 * q) as f32));
            out.extend_from_slice(&[hw, (attr[a as usize] & 31) as f32]);
        }
    }
    out
}
