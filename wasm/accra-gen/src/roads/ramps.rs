//! The speed ramps (src/gen/roads.ts; the drawn roads' too, src/workers/drawnRoads.ts; Rust since 20 Dec 2026, bit for bit):
//! the paved table and the asphalt hump laid across their road, the looks the editor gave them, where their warning signs
//! stand, and the painted lines stopped at them.
use super::line::{hash32, rand01};
use super::mesh::{Batch, Decal};
use super::poly::{box_of, hi, lo};
use super::surf::{paver, PAVERS, ROAD_Y};
use crate::walls::{hyp, jround};
use accra_ground::drape::On;
use std::f64::consts::PI;

/// roads.py F
pub const TABLE: u8 = 17;
pub const HUMP: u8 = 33;
pub fn is_ramp(kind: u8) -> bool { kind == TABLE || kind == HUMP }

const CONCRETE_CLEAN: u8 = 8;
const DECAL_Y: f64 = 0.012;
/// the markings' kind of the triangles (src/gen/markings.ts MDK.giveWay)
const GIVE_WAY: u8 = 21;
const SINK: f64 = 0.012;

/// a speed ramp's own look, set in the editor (Kobina, 5 Dec 2026: "I should be able to set ramp height and width and slop
/// steepness"), each 0 where it is the style's: its height (m), its top's width along the road (m; a hump's length), its
/// slopes' steepness (rise over run: a paved ramp's), its width across the road (m; 0: kerb to kerb)
#[derive(Clone, Copy, Default)]
pub struct Look { pub high: f64, pub top: f64, pub slope: f64, pub across: f64 }

/// the looks of the ramps the editor set, west to east: x, y, high, top, slope, across each
#[derive(Default)]
pub struct Looks { at: Vec<[f64; 6]> }
/// how near a look's place a ramp is for it to be its own (m: the stage snaps a ramp onto its road)
const NEAR: f64 = 4.0;
impl Looks {
    pub fn new(f: &[f32]) -> Looks {
        let mut at: Vec<[f64; 6]> = f.chunks_exact(6).map(|r| [0, 1, 2, 3, 4, 5].map(|i| r[i] as f64)).collect();
        accra_ground::small::sort(&mut at, |a, b| a[0] < b[0]);
        Looks { at }
    }
    /// the look of the ramp placed at (x, y): the nearest set there, or its style's own
    pub fn find(&self, x: f64, y: f64) -> Look {
        let (mut best, mut out) = (NEAR * NEAR, Look::default());
        for q in self.at[self.at.partition_point(|q| q[0] < x - NEAR)..].iter().take_while(|q| q[0] <= x + NEAR) {
            let d = (q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y);
            if d < best { best = d; out = Look { high: q[2], top: q[3], slope: q[4], across: q[5] }; }
        }
        out
    }
}

/// a paved ramp's measures from its look (its style's where 0, held to what a road can carry): its height, its top's half
/// width, each ramp's length along the road (its height over its steepness), half its width across
#[derive(Clone, Copy)]
pub struct Shape { pub high: f64, pub half: f64, pub ramp: f64, pub across: f64 }
pub fn shape(l: &Look, road_half: f64) -> Shape {
    let held = |v: f64, a: f64, b: f64, own: f64| if v > 0.0 { lo(b, hi(a, v)) } else { own };
    let high = held(l.high, 0.02, 0.3, 0.09);
    let slope = held(l.slope, 0.02, 0.5, 0.09 / 1.5);
    Shape { high, half: held(l.top, 0.5, 20.0, 3.0) / 2.0, ramp: high / slope, across: if l.across > 0.0 { lo(road_half, hi(1.0, l.across / 2.0)) } else { road_half } }
}

/// where a ramp lies: its middle and the road's way there
#[derive(Clone, Copy)]
pub struct At { pub x: f64, pub y: f64, pub tx: f64, pub ty: f64 }
impl At {
    /// (`head` as the props turn by it: the ramp lies along the model's x, across the road)
    pub fn turned(x: f64, y: f64, head: f64) -> At { At { x, y, tx: -head.sin(), ty: -head.cos() } }
    /// the point `u` m across (right of the road as it runs) and `z` along
    fn p(&self, u: f64, z: f64) -> [f64; 2] { [self.x + -self.ty * u + self.tx * z, self.y + self.tx * u + self.ty * z] }
}

/// A speed ramp as Ghana lays them (Kobina, 5 Dec 2026, from Street View on Nii Asere Ayite Road by Cocoa Clinic: "the speed
/// ramp looks different from Ghana speed ramps"): a table across the road from `u0` to `u1` (m across it), its top grey
/// concrete pavers in a herringbone (the road shader's block paving), a weathered concrete ramp up to it from each side,
/// 9 cm high, its ends closed at the kerbs; on `ground`, the road's top under it. No draw, material or texture of its own.
/// `apart`: for the drawn roads, whose mesh cuts a face looking left across its other corners (src/roads/cityMesh.ts)
#[allow(clippy::too_many_arguments)]
pub fn table(ground: &dyn Fn(f64, f64) -> f64, at: At, u0: f64, u1: f64, sh: &Shape, seed: u32, apart: bool, m: &mut Batch) {
    let (t, r) = (sh.half, sh.ramp);
    let nu = hi(2.0, ((u1 - u0) / 2.0).ceil());
    // its height over the road z along it: the top flat, each ramp straight down to a little under the road
    let high = |z: f64| { let a = z.abs(); if a <= t { sh.high } else { sh.high - ((sh.high + SINK) * (a - t)) / r } };
    let h = hash32(seed);
    // (the pavers laid along the road, grey, a tone of their own, about as light as the concrete beside them; the ramps the
    // kerbs' clean concrete, grey, a little warm with laterite dust: the old concrete's scan read brown as earth beside the
    // reference, and the road's concrete lays patches of that old pour into itself, so half the ramps came out tan: the
    // Street View pictures, laid beside the look check's shots, 5 Dec 2026)
    let pave = paver(at.ty.atan2(at.tx), 0.0, 0.0, 0.85 + 0.15 * rand01(h, 3));
    let dust = 0.82 + 0.18 * rand01(h, 5);
    let conc = [156.0, 148.0, 135.0].map(|v| jround(v * dust) as u8);
    let zs = [-t - r, -t, -t / 3.0, t / 3.0, t, t + r];
    for (zs, layer, col) in [(&zs[..2], CONCRETE_CLEAN, conc), (&zs[1..5], PAVERS, pave), (&zs[4..], CONCRETE_CLEAN, conc)] {
        let n = zs.len() as u32;
        for k in 0..=nu as usize {
            let u = u0 + ((u1 - u0) * k as f64) / nu;
            let row = m.base + m.nv;
            for &z in zs { let [x, y] = at.p(u, z); m.v(x, y, ground(x, y) + high(z), layer, col); }
            // (along then across: it looks up)
            if k > 0 { for q in 0..n - 1 { m.quad(row - n + q, row - n + q + 1, row + q + 1, row + q); } }
        }
    }
    // its two ends, at the kerbs: concrete faces down to the road, looking out across it
    for (u, out) in [(u0, false), (u1, true)] {
        for (k, &z) in zs.iter().enumerate() {
            let [x, y] = at.p(u, z);
            let g = ground(x, y);
            let b = m.v(x, y, g - SINK, CONCRETE_CLEAN, conc);
            let t = m.v(x, y, g + high(z), CONCRETE_CLEAN, conc);
            if k == 0 { continue; }
            if out { m.quad(b - 2, t - 2, t, b) } else if apart { m.tri(b - 2, t, t - 2); m.tri(b - 2, b, t) } else { m.quad(b - 2, b, t, t - 2) }
        }
    }
}

/// the hump's height, length and half its width across, with its look, on `width` m of road
fn hump_of(l: &Look, width: f64) -> [f64; 3] {
    [if l.high > 0.0 { lo(0.2, hi(0.02, l.high)) } else { 0.095 }, hump_len(l), hi(1.0, if l.across > 0.0 { lo(width / 2.0 - 0.25, l.across / 2.0) } else { width / 2.0 - 0.25 })]
}
fn hump_len(l: &Look) -> f64 { if l.top > 0.0 { lo(6.0, hi(0.6, l.top)) } else { 1.7 } }

/// A speed hump across a road (Kobina, 3 Dec 2026, of the flat beige prop: "Is this a speed ramp?"): asphalt laid over the
/// road in a round-backed hump 1.7 m long and 9.5 cm high, in the road's own material (the asphalt scan and its wear),
/// stopping short of the gutters with its ends run down to the road; on each of its slopes a row of painted triangles
/// pointing up it, worn as the road's paint is. `width` m of road, `seed` its own and `chunk` its chunk's
#[allow(clippy::too_many_arguments)]
pub fn hump(on: &On, at: At, width: f64, l: &Look, seed: u32, chunk: u32, layer: u8, m: &mut Batch, dec: &mut Decal) {
    const NZ: u32 = 10;
    const TAPER: f64 = 0.4;
    let [rise, len, hw] = hump_of(l, width);
    let inner = 2.0 * (hw - TAPER);
    let n_in = hi(1.0, (inner / 2.0).ceil());
    let mut us = vec![-hw, -hw + TAPER];
    for k in 1..=n_in as usize { us.push(-hw + TAPER + (inner * k as f64) / n_in); }
    us.push(hw);
    // its height over the road at z along it (its ends and its feet a little under the road, so they meet it in a line)
    let high = |z: f64| { let cz = ((PI * z) / len).cos(); rise * cz * cz - SINK };
    let ends = us.len() - 1;
    for (iu, &u) in us.iter().enumerate() {
        let row = m.base + m.nv;
        for k in 0..=NZ {
            let z = (k as f64 / NZ as f64 - 0.5) * len;
            let [x, y] = at.p(u, z);
            m.v(x, y, on.h(x, y) + ROAD_Y + if iu == 0 || iu == ends { -SINK } else { high(z) }, layer, [255; 3]);
        }
        // (across then along turns clockwise on the map: along first for a face that looks up)
        if iu > 0 { let p = row - NZ - 1; for k in 0..NZ { m.quad(p + k, p + k + 1, row + k + 1, row + k); } }
    }
    // the paint: give-way triangles (metres along the ribbon, their bases at across +1, their tips at -1), a row up each
    // slope from near its foot to near the crest, yellow (a whole number of them across the hump, about 0.8 m apart: along
    // the ribbon one unit a triangle, each centred on a whole number)
    let fade = 150 + jround(105.0 * rand01(hash32(seed.wrapping_add(chunk)), 7)) as u32;
    const NP: u32 = 3;
    let (z0, z1) = (len / 2.0 - 0.16, 0.14);
    let tris = hi(2.0, jround(inner / 0.8));
    for sgn in [-1.0, 1.0] {
        for (iu, &u) in us.iter().enumerate().take(ends).skip(1) {
            let row = dec.base + dec.nv;
            for k in 0..=NP {
                let f = k as f64 / NP as f64;
                let z = sgn * (z0 + (z1 - z0) * f);
                let [x, y] = at.p(u, z);
                dec.v(x, y, on.h(x, y) + ROAD_Y + high(z) + DECAL_Y, 0.5 + ((u + hw - TAPER) / inner) * tris, 1.0 - 2.0 * f, [GIVE_WAY, fade as u8, seed as u8, 1]);
            }
            if iu > 1 { let p = row - NP - 1; for k in 0..NP { dec.quad_up(p + k, p + k + 1, row + k + 1, row + k); } }
        }
    }
}

/// a speed ramp's warning signs: how far before it (m, along its road), past its road's edge, and how near the ramp before
/// it may be for its own to be left out
const BEFORE: f64 = 15.0;
const OUT: f64 = 0.7;
const SERIES: f64 = 45.0;

/// A speed ramp's two warning signs (Ghana drives on the right), x, y and head each, `hw` m from its middle to its road's
/// edge: BEFORE m before it on the traffic's right, its face to the traffic. A sign is left out where another of `ramps`
/// (x, y each) is within SERIES m before it on the same road: a row of ramps is signed once, before the first
pub fn signs(at: At, hw: f64, ramps: &[f64], mut f: impl FnMut(f64, f64, f64)) {
    let At { x, y, tx, ty } = at;
    for d in [-1.0, 1.0] {
        if ramps.chunks_exact(2).any(|r| {
            let (ex, ey) = (r[0] - x, r[1] - y);
            let (ahead, off) = ((ex * tx + ey * ty) * d, (ex * ty - ey * tx).abs());
            ahead > 1.0 && ahead <= SERIES && off < hw + 2.0
        }) { continue; }
        // (the traffic comes from d along, going the other way; its right is the way turned clockwise)
        let (ux, uy) = (-d * tx, -d * ty);
        let (rx, ry) = (uy, -ux);
        // (its face looks at the traffic: back the way it comes from)
        f(x + d * tx * BEFORE + rx * (hw + OUT), y + d * ty * BEFORE + ry * (hw + OUT), (d * tx).atan2(d * ty));
    }
}

/// A ramp's box for the paint that stops at it: its middle, the road's way, how far it reaches along the road either side
/// and across it, a hand's width more each way
pub type Box6 = [f64; 6];
pub fn box_at(a: At, along: f64, across: f64) -> Box6 { [a.x, a.y, a.tx, a.ty, along + 0.1, across + 0.3] }
/// the ramp of the pack's furniture `kind`, on `width` m of road, as a box, with the look the editor gave it
pub fn box_of_ramp(looks: &Looks, kind: u8, at: At, width: f64) -> Box6 {
    let (l, half) = (looks.find(at.x, at.y), hi(1.0, width / 2.0 - 0.05));
    if kind == TABLE { let t = shape(&l, half); return box_at(at, t.half + t.ramp, t.across); }
    box_at(at, hump_len(&l) / 2.0, if l.across > 0.0 { lo(half, l.across / 2.0) } else { half })
}

/// The parts of a painted line that are off the ramps, each with how far along the line it starts, so its dashes keep their
/// rhythm; none where no ramp comes near it (the whole line). The paint stops at a ramp (the look check, 5 Dec 2026: the
/// road's lines, laid at the road's level, showed through the table's 9 cm)
pub fn off(p: &[f64], boxes: &[Box6]) -> Option<Vec<(Vec<f64>, f64)>> {
    if boxes.is_empty() || p.len() < 4 { return None; }
    let b = box_of(p);
    if !boxes.iter().any(|q| { let r = q[4] + q[5]; q[0] + r >= b[0] && q[0] - r <= b[2] && q[1] + r >= b[1] && q[1] - r <= b[3] }) { return None; }
    let (mut out, mut cur, mut start, mut along) = (Vec::new(), Vec::<f64>::new(), 0.0, 0.0);
    let mut cuts: Vec<[f64; 2]> = Vec::new();
    for i in 0..p.len() / 2 - 1 {
        let (ax, ay, bx, by) = (p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3]);
        let len = hyp(bx - ax, by - ay);
        let pt = |t: f64| [ax + (bx - ax) * t, ay + (by - ay) * t];
        // (each box's stretch of the segment, as t from a to b: the segment clipped to the box's four sides)
        cuts.clear();
        for q in boxes {
            let [x, y, tx, ty, along, across] = *q;
            let (u0, w0) = ((ax - x) * tx + (ay - y) * ty, (ay - y) * tx - (ax - x) * ty);
            let (du, dw) = ((bx - ax) * tx + (by - ay) * ty, (by - ay) * tx - (bx - ax) * ty);
            let (mut t0, mut t1) = (0.0, 1.0);
            for (v, d, h) in [(u0, du, along), (w0, dw, across)] {
                if d.abs() < 1e-12 { if v.abs() > h { t1 = -1.0; } continue; }
                let (a, b) = ((-h - v) / d, (h - v) / d);
                t0 = hi(t0, lo(a, b));
                t1 = lo(t1, hi(a, b));
            }
            if t0 < t1 { cuts.push([t0, t1]); }
        }
        // (two ramps on one segment, in order)
        accra_ground::small::sort(&mut cuts, |a, b| a[0] < b[0]);
        let mut t = 0.0;
        for &[s0, s1] in &cuts {
            if s0 > t {
                if cur.is_empty() { cur.extend_from_slice(&pt(t)); start = along + len * t; }
                cur.extend_from_slice(&pt(s0));
            }
            if cur.len() >= 4 { out.push((std::mem::take(&mut cur), start)); }
            cur.clear();
            t = hi(t, s1);
        }
        if t < 1.0 {
            if cur.is_empty() { cur.extend_from_slice(&pt(t)); start = along + len * t; }
            cur.extend_from_slice(&[bx, by]);
        }
        along += len;
    }
    if cur.len() >= 4 { out.push((cur, start)); }
    Some(out)
}
