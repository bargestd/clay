//! What a crash does to a compound wall or a median barrier, as shapes for the walls mesh (walls.rs). Kobina, 15 Nov 2026:
//! "when you hit a jersey barrier is should not get missing but rather crack most of the time, or have parts broken off,
//! sometime, depending on impact. same should happen for regular house walls as, with the right impact result based on
//! natural physics". The physics decides what happened (wasm/accra-phys lib.rs wall_hit, jersey_hit: EV_DAMAGE) and the
//! page keeps it (src/game/barriers.ts); here each record becomes:
//!   - drawn by its fracture where its span of the line has room (src/destruct, asked of the page: walls.rs Site): what
//!     stays of it after the crack pattern's pieces came away, its broken faces rough, its cracks drawn as strips the
//!     facade shader shades, and the pieces themselves, once, in the chunk the blow was in, for the page to throw;
//!   - else the old way: a crack, thin dark lines branching from where it was struck; a hole knocked in a wall, or the
//!     wall broken through, blocks gone course by course (stretcher bond: each course its own span, ragged at the ends; a
//!     breach runs from the ground to the top and widens upwards, the blocks over the gap having fallen), with rubble on
//!     the ground; a jersey unit's top on the struck side knocked down over a short length, the break rough.
//! Everything is decided by the record and its own dice, so a wall made again (a chunk streamed back, another blow beside
//! it) breaks the same way. TypeScript in src/gen/walls.ts and wallDamage.ts until 19 Dec 2026, value for value.
use crate::fence::{Rgb, P2, P3};
use crate::walls::{hyp, jround, Walls, BROKEN, FENCE, F_ROUGH, M_H};
use std::f64::consts::PI;

const TIP: f64 = 0.33;
/// a crack's line
const CRACK: Rgb = [46, 43, 40];
/// at most this many quads of crack strips a record, on each face
const CRACK_QUADS: usize = 6000;

/// a small, fast generator from a seed (mulberry32: wallDamage.ts dice)
pub(crate) struct Dice(u32);
impl Dice {
    pub fn roll(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        (t ^ (t >> 14)) as f64 / 4294967296.0
    }
}
/// a record's own seed (from where it was struck: each 10 cm its own)
fn seed_of(x: f64, y: f64) -> u32 {
    let i = |v: f64, k: i32| (jround(v * 10.0) as i32).wrapping_mul(k);
    (i(x, 73856093) ^ i(y, 19349663) ^ 83492791) as u32
}
/// a breach's half width at the ground (m) by the blow (kJ): a car's width and more, the harder the wider (the physics cuts
/// its collision the same: wasm/accra-phys lib.rs wall_hit)
pub(crate) fn breach_half(kj: f64) -> f64 { 1.4 + (kj / 150.0).min(0.8) }

/// a damage record on a line: its distance along it, the point and the direction there, its height over the ground, its
/// level (1 cracked, 2 a hole or pieces broken off, 3 broken through), its energy, which side was struck (1: the left)
#[derive(Clone)]
pub(crate) struct Dm { pub s: f64, pub p: P2, pub t: P2, h: f64, pub level: f64, pub kj: f64, side: f64, seed: u32, serial: f64 }

/// a course of a damaged wall: from v0 to v1 (m above the ground at the wall), the span gone (along the wall from where it
/// was struck)
pub(crate) struct Course { v0: f64, v1: f64, pub a: f64, pub b: f64 }
/// the courses a blow took out, and where along its line it struck
pub(crate) struct Gone { pub s: f64, pub cs: Vec<Course> }
impl Gone {
    /// The blocks gone, course by course (`block` its course height and block length), from where it was struck for a hole,
    /// from the ground to its top for a breach. A hole: an uneven oval of blocks about the blow, wider the harder. A breach:
    /// the gap at the ground widening by up to a block a course upwards on each side (the blocks over it fell)
    pub fn of(d: &Dm, top: f64, block: [f64; 2]) -> Gone {
        let (mut r, [ch, bl], mut cs) = (Dice(d.seed ^ 0x5bd1e995), block, vec![]);
        if d.level >= 3.0 {
            // (each side's edge course by course: most courses lose a block or part of one more than the course under them,
            // some none, now and then one hangs on a little further in; to whole and half blocks of the bond)
            let half = breach_half(d.kj);
            let (mut a, mut b, mut v) = (-half, half, -0.25);
            let mut step = || { let q = r.roll(); if q < 0.18 { -bl / 2.0 } else if q < 0.4 { 0.0 } else if q < 0.85 { bl / 2.0 } else { bl } };
            while v < top {
                cs.push(Course { v0: v, v1: top.min(v + ch), a, b });
                a = (-half * 0.85).min(a - step());
                b = (half * 0.85).max(b + step());
                v += ch;
            }
            return Gone { s: d.s, cs };
        }
        let (rx, ry) = ((0.35 + d.kj / 60.0).min(1.1), (0.22 + d.kj / 120.0).min(0.75));
        let (c0, c1) = ((d.h - ry).max(0.0), (top - ch).min(d.h + ry));
        let mut v = (c0 / ch).floor() * ch;
        while v < c1 {
            let dv = (v + ch / 2.0 - d.h) / ry;
            let w = rx * (1.0 - dv * dv).max(0.0).sqrt();
            if w >= bl * 0.3 {
                // (to whole blocks of this course: stretcher bond, every other course offset by half a block)
                let off = (jround(v / ch) as i64 & 1) as f64 * bl / 2.0;
                let a = ((-w * (0.8 + 0.4 * r.roll()) - off) / bl).floor() * bl + off;
                let b = ((w * (0.8 + 0.4 * r.roll()) - off) / bl).ceil() * bl + off;
                cs.push(Course { v0: v, v1: v + ch, a, b });
            }
            v += ch;
        }
        Gone { s: d.s, cs }
    }
}

/// a jersey unit's piece broken off by a blow, on its side: from s0 to s1 its top on that side is knocked down by `drop` and
/// in to `inset` of its top's half width; `ea`, `eb` how far each end's break slopes (m): a broken edge is not a sawn one
pub(crate) struct Chip { pub s0: f64, pub s1: f64, pub side: f64, pub drop: f64, pub inset: f64, pub ea: f64, pub eb: f64 }
impl Chip {
    pub fn of(d: &Dm) -> Chip {
        let (mut r, big) = (Dice(d.seed ^ 0x165667b1), d.level >= 3.0);
        let half = if big { 0.5 + 0.5 * r.roll() + (d.kj / 600.0).min(0.5) } else { 0.15 + 0.25 * r.roll() };
        let s0 = d.s - half * (0.7 + 0.6 * r.roll());
        let s1 = d.s + half * (0.7 + 0.6 * r.roll());
        let room = (s1 - s0) * 0.4;
        let drop = if big { 0.3 + 0.15 * r.roll() } else { 0.07 + 0.1 * r.roll() };
        let mut end = || room.min(if big { 0.12 + 0.23 * r.roll() } else { 0.04 + 0.08 * r.roll() });
        let ea = end();
        Chip { s0, s1, side: d.side, drop, inset: if big { 0.1 } else { 0.45 }, ea, eb: end() }
    }
}

/// A crack's lines on a face, in the face's own metres from where it was struck: polylines of (along, up, half width).
/// `size` the reach of its longest branch (m). Four to seven branches from the blow, each wandering a little at every step,
/// thinning to a hair, some forking once
fn crack_lines(seed: u32, size: f64) -> Vec<Vec<P3>> {
    struct B { u: f64, v: f64, a: f64, len: f64, w: f64, fork: bool }
    fn branch(r: &mut Dice, out: &mut Vec<Vec<P3>>, b: B) {
        let (mut u, mut v, mut a, steps) = (b.u, b.v, b.a, jround(b.len / 0.07).max(3.0));
        let (mut line, step) = (vec![[u, v, b.w]], b.len / steps);
        for k in 1..=steps as usize {
            let k = k as f64;
            a += (r.roll() - 0.5) * 0.9;
            u += a.cos() * step;
            v += a.sin() * step;
            let w = b.w * (1.0 - k / steps) + 0.0015;
            line.push([u, v, w]);
            if b.fork && k > steps * 0.3 && k < steps * 0.7 && r.roll() < 0.18 {
                let way = if r.roll() < 0.5 { -1.0 } else { 1.0 };
                let a = a + way * (0.5 + r.roll() * 0.6);
                let len = b.len * (0.3 + 0.3 * r.roll());
                branch(r, out, B { u, v, a, len, w: w * 0.8, fork: false });
            }
        }
        out.push(line);
    }
    let (mut r, mut out) = (Dice(seed), vec![]);
    let n = 4 + (r.roll() * 4.0).floor() as usize;
    for b in 0..n {
        let a = (b as f64 / n as f64) * PI * 2.0 + (r.roll() - 0.5) * 0.8;
        let len = size * (0.45 + 0.55 * r.roll());
        let w = 0.006 + 0.004 * r.roll();
        branch(&mut r, &mut out, B { u: 0.0, v: 0.0, a, len, w, fork: true });
    }
    out
}

/// what is struck: a wall (its height, thickness, whether precast panels, its type) or a jersey unit
#[derive(Clone, Copy)]
pub(crate) enum Crack { Wall { hgt: f64, t: f64, panel: bool, mat: f64 }, Jersey }
impl Crack {
    fn hit(&self, d: &Dm) -> Vec<f64> {
        let (what, hgt, t, panel) = match *self { Crack::Wall { hgt, t, panel, .. } => (0.0, hgt, t, panel as u8 as f64), Crack::Jersey => (1.0, M_H, 0.0, 0.0) };
        vec![what, d.level, d.kj, d.h, d.seed as f64, hgt, t, panel]
    }
}
/// a record drawn by its fracture: the page's number of it, where the blow is along it, its length and its foot's depth;
/// whether it leaves a rest and throws pieces; where its span runs along the line (s0 to s1, on segment `seg`) from `a`
/// along `t`, its struck side (+z of the solid: 1 the line's left)
pub(crate) struct Span { n: u32, pub len: f64, foot: f64, pub rest: bool, pieces: bool, pub seg: usize, pub s0: f64, pub s1: f64, pub a: P2, pub t: P2, side: f64, serial: f64 }

/// a fracture's pieces (src/gen/buildings.ts FracturePieces), laid out as the physics takes them, so the page only fills in
/// each one's slot, velocity and spin (src/destruct/pieces.ts); its meshes' colours here too
#[derive(Default)]
pub(crate) struct Pieces { pub serial: f64, pub what: f64, pub bodies: Vec<f32>, pub pos: Vec<f32>, pub nrm: Vec<f32>, pub col: Vec<u8>, pub idx: Vec<u32>, pub at: Vec<u32>, pub rubble: Vec<f32> }

/// the cracks as strips over their face (the shading: src/destruct/crackStrips.ts): a corner's place on the face, its side,
/// the crack's half width there; a strip runs a little wider than its crack so the lips and the shadow have room
fn strips(from: &[f32]) -> (Vec<([f32; 2], bool, f32)>, Vec<u32>) {
    let (mut v, mut i, mut quads) = (vec![], vec![], 0);
    let n = from.first().map_or(0, |n| *n as usize);
    let mut at = 1 + n;
    for k in 0..n {
        let m = from[1 + k] as usize;
        let l: Vec<[f64; 3]> = from[at..at + 3 * m].chunks_exact(3).map(|p| [p[0] as f64, p[1] as f64, p[2] as f64]).collect();
        at += 3 * m;
        if m < 2 || quads + m - 1 > CRACK_QUADS { continue; }
        for k in 0..m {
            // the mitre at a point: its two segments' normals averaged (a sharp turn not lengthened past twice)
            let (a, b) = (l[k.saturating_sub(1)], l[(k + 1).min(m - 1)]);
            let one = |l: f64| if l == 0.0 { 1.0 } else { l };
            let (tx, ty) = (b[0] - a[0], b[1] - a[1]);
            let tl = one(hyp(tx, ty));
            let (tx, ty) = (tx / tl, ty / tl);
            let mut e = 1.0;
            if k > 0 && k < m - 1 {
                let (ax, ay) = (l[k][0] - a[0], l[k][1] - a[1]);
                e = (1.0 / ((ax * tx + ay * ty) / one(hyp(ax, ay))).max(0.5)).min(2.0);
            }
            let w = l[k][2];
            let e = (2.6 * w + 0.002) * e;
            let n = v.len() as u32;
            v.push(([(l[k][0] - ty * e) as f32, (l[k][1] + tx * e) as f32], false, w as f32));
            v.push(([(l[k][0] + ty * e) as f32, (l[k][1] - tx * e) as f32], true, w as f32));
            if k > 0 { i.extend([n - 2, n - 1, n + 1, n - 2, n + 1, n]); }
        }
        quads += m - 1;
    }
    (v, i)
}

/// a jersey unit's face, how far out of its middle at a height (crackFracture.ts jerseyFaceZ)
fn jersey_face(y: f64) -> f64 {
    let xt = 0.125 - 0.05 * ((M_H - 0.33) / (0.81 - 0.33)).clamp(0.0, 1.0);
    if y < 0.075 { 0.3 } else if y < 0.33 { 0.3 - (y - 0.075) / 0.255 * 0.175 } else { 0.125 - (y - 0.33) / (M_H - 0.33) * (0.125 - xt) }
}

/// the point and the direction at `s` along a line
fn point_at(px: &[P2], s: f64) -> (P2, P2) {
    let mut run = 0.0;
    for k in 0..px.len() - 1 {
        let e = [px[k + 1][0] - px[k][0], px[k + 1][1] - px[k][1]];
        let el = hyp(e[0], e[1]);
        if run + el >= s || k + 2 == px.len() {
            let f = if el > 1e-6 { ((s - run) / el).max(0.0).min(1.0) } else { 0.0 };
            let l = if el == 0.0 { 1.0 } else { el };
            return ([px[k][0] + e[0] * f, px[k][1] + e[1] * f], [e[0] / l, e[1] / l]);
        }
        run += el;
    }
    (px[0], [1.0, 0.0])
}

impl Walls {
    /// the damage records of `what` (0 walls, 1 jersey units) on a line
    pub(crate) fn damage_on(&self, px: &[P2], what: f64) -> Vec<Dm> {
        let mut out = vec![];
        for r in self.damage.chunks_exact(9) {
            let r: [f64; 9] = std::array::from_fn(|k| r[k] as f64);
            if r[6] != what { continue; }
            let (x, y) = (r[0], r[1]);
            let (mut best, mut hit, mut run) = (if what != 0.0 { 0.75 } else { 0.6 }, None, 0.0);
            for w in px.windows(2) {
                let e = [w[1][0] - w[0][0], w[1][1] - w[0][1]];
                let el = hyp(e[0], e[1]);
                if el < 1e-3 { continue; }
                let f = (((x - w[0][0]) * e[0] + (y - w[0][1]) * e[1]) / (el * el)).max(0.0).min(1.0);
                let q = [w[0][0] + e[0] * f, w[0][1] + e[1] * f];
                let d = hyp(x - q[0], y - q[1]);
                if d < best {
                    best = d;
                    let t = [e[0] / el, e[1] / el];
                    // (pushed towards the left of the line: struck on its right)
                    let side = if r[3] * -t[1] + r[4] * t[0] > 0.0 { -1.0 } else { 1.0 };
                    hit = Some(Dm { s: run + el * f, p: q, t, h: (r[2] - self.m.g.at(q[0], q[1])).max(0.15), level: r[5], kj: r[7], side, seed: seed_of(x, y), serial: r[8] });
                }
                run += el;
            }
            out.extend(hit);
        }
        out
    }

    /// the records drawn by their fracture, and those left to the old way: each blow's span on its segment of the line (as
    /// much as the segment has either side), unless the segment is too short to hold one, or (`clear`) it runs out of these
    /// ends; every record the old way in the plain form. Two neighbours' spans that would overlap go each only to halfway
    /// between them (spans never overlap: each draws the solid whole but for its own break, so two over each other filled
    /// each other's holes; a record with no neighbour that close keeps its span as it was)
    pub(crate) fn spans_of(&mut self, px: &[P2], at: &[f64], dm: Vec<Dm>, kind: Crack, clear: Option<[f64; 2]>) -> (Vec<Span>, Vec<Dm>) {
        if dm.is_empty() || self.m.s.plain || self.m.g.site.is_none() { return (vec![], dm); }
        let mut room = vec![[f64::INFINITY; 2]; dm.len()];
        if dm.len() > 1 {
            let mut by: Vec<usize> = (0..dm.len()).collect();
            accra_ground::small::sort(&mut by, |p, q| dm[*p].s.total_cmp(&dm[*q].s).is_lt());
            let want: Vec<P2> = by.iter().map(|k| { let p = self.m.g.site.as_ref().unwrap().placed(&kind.hit(&dm[*k])); [p[0], p[1] - p[0]] }).collect();
            for i in 0..by.len() - 1 {
                let (a, b) = (by[i], by[i + 1]);
                if dm[a].s + want[i][1] <= dm[b].s - want[i + 1][0] { continue; }
                let mid = (dm[b].s - dm[a].s) / 2.0;
                room[a][1] = room[a][1].min(mid);
                room[b][0] = room[b][0].min(mid);
            }
        }
        let (mut fx, mut rest) = (vec![], vec![]);
        for (k, d) in dm.into_iter().enumerate() {
            match self.span_of(px, at, &d, room[k], kind) {
                Some(f) if clear.is_none_or(|c| f.s0 >= c[0] && f.s1 <= c[1]) => fx.push(f),
                _ => rest.push(d),
            }
        }
        (fx, rest)
    }
    fn span_of(&mut self, px: &[P2], at: &[f64], d: &Dm, room: P2, kind: Crack) -> Option<Span> {
        for s in 0..px.len() - 1 {
            let el = at[s + 1] - at[s];
            if d.s < at[s] - 1e-6 || d.s > at[s + 1] + 1e-6 || el < 0.6 { continue; }
            let t = [(px[s + 1][0] - px[s][0]) / el, (px[s + 1][1] - px[s][1]) / el];
            // (its pieces only in the chunk the blow was in)
            let (o, size) = self.centre();
            let here = (d.p[0] - o[0]).abs() <= size / 2.0 && (d.p[1] - o[1]).abs() <= size / 2.0;
            let mut hit = kind.hit(d);
            hit.extend([((d.s - at[s]).min(room[0]) - 0.02).max(0.0), ((at[s + 1] - d.s).min(room[1]) - 0.02).max(0.0), d.serial, if let Crack::Wall { mat, .. } = kind { mat } else { -1.0 }, here as u8 as f64]);
            let f = self.m.g.site.as_ref().unwrap().span(&hit);
            if f.is_empty() { return None; }
            let n = self.next_span();
            let s0 = d.s - f[0];
            return Some(Span { n, len: f[1], foot: f[2], rest: f[3] > 0.0, pieces: f[4] > 0.0, seg: s, s0, s1: s0 + f[1], a: [px[s][0] + t[0] * (s0 - at[s]), px[s][1] + t[1] * (s0 - at[s])], t, side: d.side, serial: d.serial });
        }
        None
    }

    /// A span's fracture drawn: what stays of it (its own faces in the wall's colour and finish, its broken ones the
    /// inside's, rough), the cracks on its faces (a wall `thick`: both; a jersey unit: the struck one), and its pieces
    /// (once, where asked)
    pub(crate) fn span_mesh(&mut self, sp: &Span, thick: Option<f64>, what: f64) {
        let (a, t, n, l, foot) = (sp.a, sp.t, [-sp.t[1] * sp.side, sp.t[0] * sp.side], sp.len, sp.foot);
        let (g0, g1) = (self.m.g.at(a[0], a[1]), self.m.g.at(a[0] + t[0] * l, a[1] + t[1] * l));
        // (the solid's frame to the world's: x along the line, z to the struck side, y up from its foot)
        let on = |x: f64, z: f64| [a[0] + t[0] * x + n[0] * z, a[1] + t[1] * x + n[1] * z];
        let up = |x: f64, y: f64| g0 + (g1 - g0) * (x / l) + y - foot;
        // (the frame turns the solid inside out on the line's left: then each triangle is wound the other way)
        let turn = |q: &[u32]| if sp.side > 0.0 { [q[0], q[2], q[1]] } else { [q[0], q[1], q[2]] };
        // (the inside is the block or the concrete, mid grey whatever the face was painted; the walls' bytes are linear, so
        // sandcrete's grey is about 70 and fresh concrete's lighter grey about 100: 130 and then 90 read as white in the sun)
        let inner: Rgb = if what == 0.0 { [100, 97, 90] } else { [72, 70, 65] };
        let (f0, c) = (self.m.fin, self.m.s.c);
        let (p, i, cracks) = { let s = self.m.g.site.as_ref().unwrap(); (if sp.rest { s.rest_at(sp.n) } else { vec![] }, if sp.rest { s.rest_idx(sp.n) } else { vec![0] }, s.cracks_of(sp.n)) };
        let (outer, i) = (i[0] as usize, &i[1..]);
        let base = (self.m.pos.len() / 3) as u32;
        let mut broke = vec![false; p.len() / 3];
        for k in &i[outer.min(i.len())..] { broke[*k as usize] = true; }
        for (k, q) in p.chunks_exact(3).enumerate() {
            let [x, y, z] = [q[0] as f64, q[1] as f64, q[2] as f64];
            self.m.fin = if broke[k] { F_ROUGH } else { f0 };
            // (a broken face's u runs across the wall too, so the rough finish's grain is not drawn out along it)
            let w = on(x, z);
            self.m.vert(w[0], up(x, y), -w[1], sp.s0 + x + if broke[k] { z * 0.7 } else { 0.0 }, y - foot, if broke[k] { inner } else { c });
        }
        for q in i.chunks_exact(3) { self.m.idx.extend(turn(q).map(|k| base + k)); }
        self.m.fin = f0;
        // the cracks on what stays
        let (st, ix) = strips(&cracks);
        if !st.is_empty() {
            let both = [thick.map_or(f64::NAN, |t| t / 2.0), thick.map_or(f64::NAN, |t| -t / 2.0)];
            for z in if thick.is_some() { &both[..] } else { &both[..1] } {
                let z_at = |v: f64| if thick.is_some() { *z } else { jersey_face(v) };
                let base = (self.m.pos.len() / 3) as u32;
                for (q, side, half) in &st {
                    let (u, v) = (q[0] as f64, q[1] as f64);
                    let w = on(u, z_at(v));
                    // (the wall's own colour and finish, but aWall carries the crack's half width (0.02 mm steps), which side of
                    // the strip it is and the crack flag (the finish + 8: src/render/materials.ts))
                    let m = &mut self.m;
                    m.pos.extend([w[0], up(u, v), -w[1]].map(|x| x as f32));
                    m.uv.extend([sp.s0 + u, v - foot].map(|x| x as f32));
                    m.col.extend(c);
                    m.sty.extend([m.s.cls, m.s.typ, 1, m.s.seed]);
                    m.wal.extend([jround(*half as f64 / 0.00002).max(1.0).min(255.0) as u8, if *side { 255 } else { 0 }, m.s.hash, m.fin + 8]);
                }
                let sg = if z_at(1.0) > 0.0 { 1.0 } else { -1.0 };
                for q in ix.chunks_exact(3) { self.tri(base + q[0], base + q[1], base + q[2], [n[0] * sg, 0.0, -n[1] * sg]); }
            }
        }
        if sp.pieces { self.span_pieces(sp, what, inner, on, up, turn); }
    }
    /// its pieces: each body's middle and convex parts for the physics, its mesh about its middle
    fn span_pieces(&mut self, sp: &Span, what: f64, inner: Rgb, on: impl Fn(f64, f64) -> P2, up: impl Fn(f64, f64) -> f64, turn: impl Fn(&[u32]) -> [u32; 3]) {
        let (t, n, c) = (sp.t, [-sp.t[1] * sp.side, sp.t[0] * sp.side], self.m.s.c);
        let s = self.m.g.site.as_ref().unwrap();
        let (head, at, ix, rub) = (s.bodies_of(sp.n), s.bodies_at(sp.n), s.bodies_idx(sp.n), s.rubble_of(sp.n));
        if head[0] == 0.0 && rub.is_empty() { return; }
        let mut out = Pieces { serial: sp.serial, what, ..Default::default() };
        // (a vector of the solid's frame in three.js axes)
        let way = |q: &[f32]| { let (x, z) = (q[0] as f64, q[2] as f64); [(t[0] * x + n[0] * z) as f32, q[1], (-(t[1] * x + n[1] * z)) as f32] };
        let (mut h, mut a, mut i) = (1, 0, 0);
        for _ in 0..head[0] as usize {
            let [mass, cx, cy, cz, nv, ni, outer, parts]: [f64; 8] = head[h..h + 8].try_into().unwrap();
            let (nv, ni, parts) = (nv as usize * 3, ni as usize, parts as usize);
            let (corners, m) = (&head[h + 8..h + 8 + parts], on(cx, cz));
            h += 8 + parts;
            let (pos, nrm) = (&at[a..a + nv], &at[a + nv..a + 2 * nv]);
            a += 2 * nv;
            out.bodies.extend([0.0, mass, m[0], m[1], up(cx, cy), 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, parts as f64].map(|x| x as f32));
            for k in corners {
                let k = *k as usize;
                out.bodies.push(k as f32);
                for q in at[a..a + 3 * k].chunks_exact(3) { out.bodies.extend(way(q)); }
                a += 3 * k;
            }
            let tris = &ix[i..i + ni];
            i += ni;
            out.at.extend([out.pos.len() as u32 / 3, out.idx.len() as u32, ni as u32, outer as u32]);
            let mut broke = vec![false; nv / 3];
            for k in &tris[outer as usize..] { broke[*k as usize] = true; }
            for (k, (p, q)) in pos.chunks_exact(3).zip(nrm.chunks_exact(3)).enumerate() {
                out.pos.extend(way(p));
                out.nrm.extend(way(q));
                out.col.extend(if broke[k] { inner } else { c });
            }
            for q in tris.chunks_exact(3) { out.idx.extend(turn(q)); }
        }
        let (yaw, density) = (t[1].atan2(t[0]), if what == 1.0 { 1500.0 } else { 2300.0 });
        for q in rub.chunks_exact(6) {
            let q: [f64; 6] = std::array::from_fn(|k| q[k] as f64);
            let p = on(q[0], q[2]);
            out.rubble.extend([what, (8.0 * q[3] * q[4] * q[5] * density).max(0.3), p[0], p[1], up(q[0], q[1]), 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, q[3], q[4], q[5], yaw].map(|x| x as f32));
        }
        self.broken.push(out);
    }

    /// a crack's lines as thin dark quads, each corner put on its face by `at` (along from the blow, over the ground)
    fn crack_quads(&mut self, line: &[[f64; 3]], keep: impl Fn(&[f64; 3], &[f64; 3]) -> bool, at: impl Fn(f64, f64) -> (P3, P2), out: P3) {
        for w in line.windows(2) {
            let (a, b) = (w[0], w[1]);
            if !keep(&a, &b) { continue; }
            let (su, sv) = (b[0] - a[0], b[1] - a[1]);
            let sl = match hyp(su, sv) { 0.0 => 1.0, l => l };
            let (pu, pv) = (-sv / sl, su / sl);
            let k = [(a, 1.0), (b, 1.0), (b, -1.0), (a, -1.0)].map(|(q, s): ([f64; 3], f64)| {
                let (p, uv) = at(q[0] + s * pu * q[2], q[1] + s * pv * q[2]);
                self.m.vert(p[0], p[1], p[2], uv[0], uv[1], CRACK)
            });
            self.m.quad(k, out);
        }
    }
    /// a crack's lines on one face (`side`: 1 the left) of a wall, `off` out from its line; none over blocks gone
    pub(crate) fn crack_on(&mut self, px: &[P2], d: &Dm, off: f64, side: f64, gone: &[Gone]) {
        let size = if d.level >= 2.0 { 0.8 } else { 0.4 } + (d.kj / 25.0).min(1.2);
        let (c, t) = point_at(px, d.s);
        let (n, g0) = ([-t[1] * side, t[0] * side], self.m.g.at(c[0], c[1]));
        let in_gap = |u: f64, v: f64| gone.iter().any(|q| q.cs.iter().any(|k| d.s + u > q.s + k.a && d.s + u < q.s + k.b && v > k.v0 && v < k.v1));
        let s = &mut self.m.s;
        let was = (self.m.fin, s.cls, s.seed, s.hash);
        (self.m.fin, s.cls, s.seed, s.hash) = (0, FENCE, 0, 0);
        for mut line in crack_lines(d.seed.wrapping_add(if side > 0.0 { 0 } else { 7 }), size) {
            for p in &mut line { p[1] += d.h; }
            self.crack_quads(&line, |a, b| !(a[1] < 0.02 || b[1] < 0.02 || in_gap((a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0)),
                |u, v| ([c[0] + t[0] * u + n[0] * off, g0 + v, -(c[1] + t[1] * u + n[1] * off)], [d.s + u, v]), [n[0], 0.0, -n[1]]);
        }
        let s = &mut self.m.s;
        (self.m.fin, s.cls, s.seed, s.hash) = was;
    }
    /// ... on a jersey barrier's struck side, its upper face (from its slope break to its top)
    pub(crate) fn jersey_cracks(&mut self, px: &[P2], d: &Dm, top: f64) {
        let (c, t) = point_at(px, d.s);
        let (n, g0, sd) = ([-t[1], t[0]], self.m.g.at(c[0], c[1]), d.side);
        // (on the face: out from the line by the section's half width at that height, a few millimetres proud of it)
        let off = |v: f64| sd * (0.125 - 0.05 * (v - TIP) / (M_H - TIP) + 0.004);
        let s = &mut self.m.s;
        let was = (s.seed, s.hash);
        (s.seed, s.hash) = (0, 0);
        for mut line in crack_lines(d.seed, 0.25 + (d.kj / 80.0).min(0.7) + if d.level >= 2.0 { 0.2 } else { 0.0 }) {
            for p in &mut line { p[1] = (d.h + p[1]).max(TIP + 0.02).min(top - 0.02); }
            self.crack_quads(&line, |a, b| (b[1] - a[1]).abs() + (b[0] - a[0]).abs() >= 0.005,
                |u, v| ([c[0] + t[0] * u + n[0] * off(v), g0 + v, -(c[1] + t[1] * u + n[1] * off(v))], [d.s + u, v]), [n[0] * sd, 0.1, -n[1] * sd]);
        }
        (self.m.s.seed, self.m.s.hash) = was;
    }
    /// the rubble of a breach: blocks on the ground in the gap and spilled the way the car went
    pub(crate) fn rubble_at(&mut self, d: &Dm, block: [f64; 2]) {
        let (push, half, c) = (if d.side > 0.0 { -1.0 } else { 1.0 }, breach_half(d.kj), self.m.s.c);
        let n = [-d.t[1] * push, d.t[0] * push];
        let col: Rgb = std::array::from_fn(|k| jround(c[k] as f64 * 0.5 + BROKEN[k] as f64 * 0.5) as u8);
        let f0 = std::mem::replace(&mut self.m.fin, F_ROUGH);
        let mut r = Dice(d.seed ^ 0x27d4eb2f);
        for _ in 0..(6.0 + jround(d.kj / 8.0)).min(18.0) as usize {
            let s = 0.6 + 0.6 * r.roll();
            let (u, w) = ((r.roll() - 0.5) * half * 2.2, (r.roll() - 0.25) * 2.5);
            let (l, deep, h, turn) = (block[1] * s, 0.15 * s, block[0] * s, r.roll() * PI);
            let p = [d.p[0] + d.t[0] * u + n[0] * w, d.p[1] + d.t[1] * u + n[1] * w];
            let (ct, st, g) = (turn.cos(), turn.sin(), self.m.g.at(p[0], p[1]));
            self.m.cuboid(p, [d.t[0] * ct - d.t[1] * st, d.t[1] * ct + d.t[0] * st], l, deep, g, -0.03, h * 0.7, if turn > 1.5 { BROKEN } else { col });
        }
        self.m.fin = f0;
    }
    /// a piece of plain wall (from a to b, u0 to u1 along its line, `t` thick) with the blocks of `gone` taken out: row by
    /// row between the courses' heights, each row's faces over what is left of it, the broken ends of what is left, and the
    /// broken tops and undersides where a course above or below goes further
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn damaged_piece(&mut self, a: P2, b: P2, g: [f64; 2], u: [f64; 2], dir: P2, t: f64, gone: &[Gone], spikes: bool) {
        let ([u0, u1], [ga, gb], hgt, c, n, h) = (u, g, self.m.s.h, self.m.s.c, [-dir[1], dir[0]], t / 2.0);
        let w = (u1 - u0).max(1e-6);
        let d = [(b[0] - a[0]) / w, (b[1] - a[1]) / w];
        let round = |v: f64| jround(v * 1000.0) / 1000.0;
        let mut rows = vec![round(-0.2), round(hgt)];
        for q in gone { for k in &q.cs { if q.s + k.b > u0 && q.s + k.a < u1 { rows.extend([k.v0, k.v1].map(|v| round(v.min(hgt).max(-0.2)))); } } }
        accra_ground::small::sort_total(&mut rows);
        rows.dedup();
        // what is left of the piece in a row: [u0, u1] less the spans gone over the row's middle
        let left = |vm: f64| {
            let mut cut: Vec<P2> = gone.iter().flat_map(|q| q.cs.iter().filter(|k| vm > k.v0 && vm < k.v1).map(|k| [q.s + k.a, q.s + k.b])).collect();
            accra_ground::small::sort(&mut cut, |p, q| p[0].total_cmp(&q[0]).is_lt());
            let (mut out, mut at): (Vec<P2>, f64) = (vec![], u0);
            for [a, b] in cut {
                if a > at { out.push([at, a.min(u1)]); }
                at = at.max(b);
                if at >= u1 { break; }
            }
            if at < u1 { out.push([at, u1]); }
            out.retain(|p| p[1] - p[0] > 0.01);
            out
        };
        let f0 = self.m.fin;
        // (a quad's corners: along, up, out, the colour and finish one)
        let quad = |w_: &mut Walls, q: [[f64; 3]; 4], col: Rgb, fin: u8, out: P3| {
            w_.m.fin = fin;
            let k = q.map(|[u, v, o]| {
                let (f, p) = ((u - u0) / w, [a[0] + d[0] * (u - u0) + n[0] * o, a[1] + d[1] * (u - u0) + n[1] * o]);
                w_.m.vert(p[0], ga + (gb - ga) * f + v, -p[1], u, v, col)
            });
            w_.m.quad(k, out);
        };
        for r in 0..rows.len() - 1 {
            let (v0, v1) = (rows[r], rows[r + 1]);
            if v1 - v0 < 0.005 { continue; }
            let keep = left((v0 + v1) / 2.0);
            for &[p, q] in &keep {
                quad(self, [[p, v0, h], [q, v0, h], [q, v1, h], [p, v1, h]], c, f0, [n[0], 0.0, -n[1]]);
                quad(self, [[q, v0, -h], [p, v0, -h], [p, v1, -h], [q, v1, -h]], c, f0, [-n[0], 0.0, n[1]]);
                if v1 >= hgt - 1e-3 {
                    quad(self, [[p, v1, h], [q, v1, h], [q, v1, -h], [p, v1, -h]], c, f0, [0.0, 1.0, 0.0]);
                    // (its spikes over what is left of its top, none across a gap)
                    if spikes {
                        let on = |u: f64| ([a[0] + d[0] * (u - u0), a[1] + d[1] * (u - u0)], ga + (gb - ga) * ((u - u0) / w) + hgt);
                        let ((x, zx), (y, zy)) = (on(p), on(q));
                        self.spikes(x, zx, y, zy);
                    }
                }
                // (its broken ends, where blocks went beside it)
                if p > u0 + 1e-3 { quad(self, [[p, v0, -h], [p, v0, h], [p, v1, h], [p, v1, -h]], BROKEN, F_ROUGH, [-d[0], 0.0, d[1]]); }
                if q < u1 - 1e-3 { quad(self, [[q, v0, h], [q, v0, -h], [q, v1, -h], [q, v1, h]], BROKEN, F_ROUGH, [d[0], 0.0, -d[1]]); }
            }
            // (between this row and the next: the broken top of what is left here under a gap, the underside of what is left
            // there over one)
            if r + 2 >= rows.len() { continue; }
            let over = left((rows[r + 1] + rows[r + 2]) / 2.0);
            for [p, q] in minus(&keep, &over) { quad(self, [[p, v1, h], [q, v1, h], [q, v1, -h], [p, v1, -h]], BROKEN, F_ROUGH, [0.0, 1.0, 0.0]); }
            for [p, q] in minus(&over, &keep) { quad(self, [[p, v1, -h], [q, v1, -h], [q, v1, h], [p, v1, h]], BROKEN, F_ROUGH, [0.0, -1.0, 0.0]); }
        }
        self.m.fin = f0;
    }
}
/// the parts of `a` that none of `b` covers (over a centimetre)
fn minus(a: &[P2], b: &[P2]) -> Vec<P2> {
    a.iter().flat_map(|p| {
        let mut parts = vec![*p];
        for [c0, c1] in b {
            parts = parts.into_iter().flat_map(|[x0, x1]| if *c1 <= x0 || *c0 >= x1 { vec![[x0, x1]] } else { vec![[x0, x0.max(*c0)], [x1.min(*c1), x1]] }).filter(|p| p[1] - p[0] > 0.01).collect();
        }
        parts
    }).collect()
}
