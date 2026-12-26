//! What the editor draws of the street paths near the camera, made by the simulation's own functions so that what is
//! drawn is what vehicles and people follow (Kobina, 9 Dec 2026: "the actual path a vehicle follow is not drawn or
//! editable but only shown with arrows ... no way exists to see how one road segment connects the next ... where
//! pedestrians cross roads is not even shown"):
//!
//! - each lane's middle line, as `Graph::lane_at` gives it (squeezes and edited lines in it), and the nodes it is edited
//!   by (the section's points, or its edited line's own);
//! - each turn through a junction a vehicle may take, from the lane it takes it from into the lane beyond (veh.rs
//!   `turn_side`, `lane_into`), along the curve `Sim::pose` puts it on; the turns not allowed, marked;
//! - each side's walking band (ped.rs `walk_band`: the nearest and farthest a walker there keeps), over the stretch
//!   walked (from one junction's corner to the next, as `corner` turns them);
//! - where people cross: across each arm of a junction at its corner (`corner`), at the marked crossings, and the
//!   stretches where a few cross anywhere (the jaywalkers'); the ones not allowed, marked.
//!
//! Editor only: made when the editor asks (about once a second while its eye is open), for the layers it shows
//! (`mask`). Nothing a step.

use crate::graph::{F_DECK, F_STUB};
use crate::util::{turn, NONE};
use crate::Sim;

/// the layers asked for (the editor's Debug switches)
pub const G_LANES: u32 = 1;
pub const G_TURNS: u32 = 2;
pub const G_WALKS: u32 = 4;
pub const G_CROSS: u32 = 8;
pub const G_ANY: u32 = 16;
/// a height sent as this plus a little (0 to 1 m): that much over the ground as the page draws it (src/editor/modules/streetPaths.tsx zFill)
pub(crate) const ON_GROUND: f32 = -1000.0;

/// a dense line's step along its section (m), and at most this many points to one line
const STEP: f32 = 2.0;
const MAX_PTS: usize = 400;
/// points on each half of a turn's curve
const TURN_PTS: usize = 8;
/// the anywhere-crossings drawn this far apart (m), none within END_ANY of a section's ends (ped.rs: 6 m)
const ANY_STEP: f32 = 10.0;
const END_ANY: f32 = 6.0;

impl Sim {
    /// a point `q` metres left of section `e`'s first-to-last way, `u` metres along it from its first end, at the height
    /// its profile has there (a deck's own where the profile is not made yet; NaN: not known, the editor takes the ground)
    fn geo_pt(&self, e: usize, u: f32, q: f32, up: f32, out: &mut Vec<f32>) {
        let g = &self.g;
        let a = g.at(e, u);
        let (z, _) = g.z_at(e, u, q);
        let z = if z.is_finite() { z } else if g.eflags[e] & F_DECK != 0 { g.deck_z(e, u) } else { f32::NAN };
        // (no profile made there yet: the ground as the page draws it, `up` over it (a walker on a raised sidewalk))
        out.extend_from_slice(&[a.x - a.ty * q, a.y + a.tx * q, if z.is_finite() { z + up } else { ON_GROUND + up }]);
    }

    /// the stations a line along section `e` is drawn at between `u0` and `u1`: its own points, and every STEP
    fn geo_stations(&self, e: usize, u0: f32, u1: f32, out: &mut Vec<f32>) {
        let g = &self.g;
        out.clear();
        if u1 <= u0 {
            return;
        }
        let step = STEP.max((u1 - u0) / MAX_PTS as f32);
        let mut u = u0;
        while u < u1 {
            out.push(u);
            u += step;
        }
        out.push(u1);
        let (p0, pn) = (g.ep0[e] as usize, g.epn[e] as usize);
        for k in p0..p0 + pn {
            let c = g.pcum[k];
            if c > u0 && c < u1 {
                out.push(c);
            }
        }
        out.sort_by(|a, b| a.partial_cmp(b).unwrap_or(core::cmp::Ordering::Equal));
        out.dedup_by(|a, b| (*a - *b).abs() < 0.05);
    }

    /// the section's own points' stations between `u0` and `u1`, with both (the nodes a line is edited by)
    fn geo_nodes(&self, e: usize, u0: f32, u1: f32, out: &mut Vec<f32>) {
        let g = &self.g;
        out.clear();
        out.push(u0);
        let (p0, pn) = (g.ep0[e] as usize, g.epn[e] as usize);
        for k in p0..p0 + pn {
            let c = g.pcum[k];
            if c > u0 + 0.5 && c < u1 - 0.5 {
                out.push(c);
            }
        }
        out.push(u1);
    }

    /// The layers in `mask` for the sections `es` (and the junctions at their ends), appended to `out`: a block each, in
    /// this order, its count first (0 when not asked for):
    /// lanes: section, way (0 along its first-to-last way, 1 back), lane, edited, nodes (count, x y z), line (count, x y z);
    /// turns: junction, arriving section, way, lane, leaving section, way, lane, not allowed, line (count, x y z);
    /// walks: section, side (0 left, 1 right), nearest, farthest (m from the centre line), edited, nodes (count, then x y z
    /// of the nearest edge's, then the farthest's), lines (count, the same two);
    /// crossings: kind (0 at a junction's corner, 1 marked, 2 anywhere), section, which (the end, 0 first 1 last; the
    /// marked one's index; metres along), not allowed, from x y z, to x y z.
    pub(crate) fn paths_geom(&self, es: &[u32], mask: u32, out: &mut Vec<f32>) {
        let g = &self.g;
        let mut st: Vec<f32> = Vec::new();
        let mut nd: Vec<f32> = Vec::new();
        // ---- lanes
        let mark = out.len();
        out.push(0.0);
        let mut n = 0;
        if mask & G_LANES != 0 {
            for &e in es {
                let e = e as usize;
                if g.ecls[e] > 13 || g.eflags[e] & F_STUB != 0 {
                    continue;
                }
                let len = g.elen[e];
                for dd in 0..2u32 {
                    let de = e as u32 * 2 + dd;
                    for lane in 0..g.lanes(de) {
                        let edited = g.lane_edited(de, lane, 0.0).is_some();
                        out.extend_from_slice(&[e as f32, dd as f32, lane as f32, edited as u8 as f32]);
                        // (u along the section, q left of its way: the lane's middle at its station)
                        let q_at = |u: f32| {
                            let s = if dd == 0 { u } else { len - u };
                            let r = g.lane_at(de, lane, s);
                            if dd == 0 { -r } else { r }
                        };
                        // its nodes, in its own way: the edited line's, or the section's points
                        if edited {
                            let k = g.lane_ed[e] as usize;
                            let l = g.lane_lines[k..].iter().find(|l| l.e as usize == e && l.dd as u32 == dd && l.lane == lane).unwrap();
                            nd.clear();
                            nd.extend(l.pts.iter().map(|p| p.0));
                        } else {
                            self.geo_nodes(e, 0.0, len, &mut nd);
                        }
                        if dd == 1 {
                            nd.reverse();
                        }
                        out.push(nd.len() as f32);
                        for &u in &nd {
                            self.geo_pt(e, u, q_at(u), 0.0, out);
                        }
                        self.geo_stations(e, 0.0, len, &mut st);
                        if dd == 1 {
                            st.reverse();
                        }
                        out.push(st.len() as f32);
                        for &u in &st {
                            self.geo_pt(e, u, q_at(u), 0.0, out);
                        }
                        n += 1;
                    }
                }
            }
        }
        out[mark] = n as f32;
        // the junctions at the sections' ends
        let mut nodes: Vec<u32> = es.iter().flat_map(|&e| [g.ea[e as usize], g.eb[e as usize]]).collect();
        nodes.sort_unstable();
        nodes.dedup();
        // ---- turns
        let mark = out.len();
        out.push(0.0);
        let mut n = 0;
        if mask & G_TURNS != 0 {
            for &nn in &nodes {
                let nn = nn as usize;
                let (a, b) = (g.noff[nn] as usize, g.noff[nn + 1] as usize);
                if b - a < 2 {
                    continue;
                }
                for ki in a..b {
                    let de = g.nadj[ki] ^ 1;
                    let e = (de >> 1) as usize;
                    if g.lanes(de) == 0 || g.ecls[e] > 13 || g.eflags[e] & F_STUB != 0 {
                        continue;
                    }
                    let into = g.nang[ki] + core::f32::consts::PI;
                    for ko in a..b {
                        let o = g.nadj[ko];
                        let oe = (o >> 1) as usize;
                        if o == de ^ 1 || g.lanes(o) == 0 || g.ecls[oe] > 13 || g.eflags[oe] & F_STUB != 0 {
                            continue;
                        }
                        let bend = turn(into, g.nang[ko]);
                        let side = self.turn_side(de, o, bend, into);
                        let lc = g.lanes(de);
                        let froms: core::ops::Range<u8> = if side > 0 { 0..1 } else if side < 0 { lc - 1..lc } else { 0..lc };
                        let mut last = NONE;
                        for lane in froms {
                            let nl = self.lane_into(de, o, side, lane);
                            // (two lanes into one beyond: both drawn, they are both driven)
                            if last == ((lane as u32) << 8 | nl as u32) {
                                continue;
                            }
                            last = (lane as u32) << 8 | nl as u32;
                            out.extend_from_slice(&[nn as f32, e as f32, (de & 1) as f32, lane as f32, oe as f32, (o & 1) as f32, nl as f32,
                                g.banned(de, o) as u8 as f32, (2 * TURN_PTS) as f32]);
                            let len_e = g.elen[e];
                            let r = self.blend_r(de, o);
                            for k in 0..TURN_PTS {
                                let s = len_e - r + r * k as f32 / TURN_PTS as f32;
                                let p = self.pose(de, s, lane, 0.0, o, nl, NONE, 0, false);
                                out.extend_from_slice(&[p.x, p.y, p.z]);
                            }
                            for k in 0..TURN_PTS {
                                let s = r * (k + 1) as f32 / TURN_PTS as f32;
                                let p = self.pose(o, s, nl, 0.0, NONE, 0, de, lane, false);
                                out.extend_from_slice(&[p.x, p.y, p.z]);
                            }
                            n += 1;
                        }
                    }
                }
            }
        }
        out[mark] = n as f32;
        // ---- walking bands
        // (the stretch walked on a section: from where walkers come round one junction's corner to the next's)
        let stretch = |e: usize| -> (f32, f32) {
            let len = g.elen[e];
            (g.nrad[g.ea[e] as usize].min(0.45 * len), len - g.nrad[g.eb[e] as usize].min(0.45 * len))
        };
        let mark = out.len();
        out.push(0.0);
        let mut n = 0;
        if mask & G_WALKS != 0 {
            for &e in es {
                let e = e as usize;
                let (c0, c1) = stretch(e);
                if c1 <= c0 {
                    continue;
                }
                for k in 0..2usize {
                    let side: i8 = if k == 0 { 1 } else { -1 };
                    let Some((band, up)) = self.walk_band(e, side) else { continue };
                    let sg = side as f32;
                    out.extend_from_slice(&[e as f32, k as f32, band[0], band[1], g.band_edited(e, k).is_some() as u8 as f32]);
                    self.geo_nodes(e, c0, c1, &mut nd);
                    out.push(nd.len() as f32);
                    for w in 0..2 {
                        for &u in &nd {
                            self.geo_pt(e, u, sg * band[w], up[w], out);
                        }
                    }
                    self.geo_stations(e, c0, c1, &mut st);
                    out.push(st.len() as f32);
                    for w in 0..2 {
                        for &u in &st {
                            self.geo_pt(e, u, sg * band[w], up[w], out);
                        }
                    }
                    n += 1;
                }
            }
        }
        out[mark] = n as f32;
        // ---- where people cross
        let mark = out.len();
        out.push(0.0);
        let mut n = 0;
        // (across section `e` at `u`: from the middle of its left band to the middle of its right one)
        let across = |e: usize, u: f32, out: &mut Vec<f32>| -> bool {
            let (Some((l, lu)), Some((r, ru))) = (self.walk_band(e, 1), self.walk_band(e, -1)) else { return false };
            if g.nofoot.at(e, 1, u) || g.nofoot.at(e, -1, u) { return false; }
            self.geo_pt(e, u, (l[0] + l[1]) * 0.5, (lu[0] + lu[1]) * 0.5, out);
            self.geo_pt(e, u, -(r[0] + r[1]) * 0.5, (ru[0] + ru[1]) * 0.5, out);
            true
        };
        if mask & G_CROSS != 0 {
            // at the junctions' corners: across each arm (ped.rs corner: where a junction has three roads or more)
            for &nn in &nodes {
                let nn = nn as usize;
                let (a, b) = (g.noff[nn] as usize, g.noff[nn + 1] as usize);
                if b - a < 3 {
                    continue;
                }
                for k in a..b {
                    let o = g.nadj[k];
                    let e = (o >> 1) as usize;
                    if g.ecls[e] > 12 {
                        continue;
                    }
                    let end = (o & 1) as usize;
                    let len = g.elen[e];
                    let cr = g.nrad[nn].min(0.45 * len);
                    let u = if end == 0 { cr } else { len - cr };
                    let at = out.len();
                    out.extend_from_slice(&[0.0, e as f32, end as f32, (g.nocross_of(e) & (1 << end) != 0) as u8 as f32]);
                    if across(e, u, out) { n += 1 } else { out.truncate(at) }
                }
            }
            // the marked crossings
            for &e in es {
                let e = e as usize;
                if g.ecross[e] == NONE {
                    continue;
                }
                let c0 = g.ecross[e] as usize;
                for c in 0..g.ecrossn[e] as usize {
                    let at = out.len();
                    out.extend_from_slice(&[1.0, e as f32, c as f32, 0.0]);
                    if across(e, g.cross_s[c0 + c], out) { n += 1 } else { out.truncate(at) }
                }
            }
        }
        if mask & G_ANY != 0 {
            // where a few cross anywhere along it (ped.rs: the jaywalkers, on roads of standing 2 to 12)
            for &e in es {
                let e = e as usize;
                if !(2..=12).contains(&g.ecls[e]) {
                    continue;
                }
                let len = g.elen[e];
                let off = (g.nocross_of(e) & 4 != 0) as u8 as f32;
                let mut u = END_ANY + ((len - 2.0 * END_ANY) % ANY_STEP) * 0.5;
                while u <= len - END_ANY {
                    let at = out.len();
                    out.extend_from_slice(&[2.0, e as f32, u, off]);
                    if across(e, u, out) { n += 1 } else { out.truncate(at) }
                    u += ANY_STEP;
                }
            }
        }
        out[mark] = n as f32;
    }
}

/// The heights in the layers from `from` on (as paths_geom lays them out) that are the ground's, not the simulation's
/// (NaN, or ON_GROUND and a little): those the worker gave before taken from `memo`, the rest's places in `out` listed
/// in `fill` with how far over the ground each is in `ups`, for the worker to give the ground's height (sim.worker.ts,
/// with the ground the vehicles and walkers stand on) before the page has them. Returns how many `memo` gave.
pub(crate) fn ground_heights(out: &mut [f32], from: usize, memo: &GroundMemo, fill: &mut Vec<u32>, ups: &mut Vec<f32>) -> u32 {
    let mut hits = 0u32;
    let mut pts = |out: &mut [f32], o: &mut usize, n: usize| {
        for k in 0..n {
            let i = *o + 3 * k + 2;
            let z = out[i];
            if !(z > ON_GROUND + 10.0) {
                let up = if z.is_nan() { 0.0 } else { z - ON_GROUND };
                match memo.get(out[i - 2], out[i - 1]) {
                    Some(g) => {
                        out[i] = g + up;
                        hits += 1;
                    }
                    None => {
                        fill.push(i as u32);
                        ups.push(up);
                    }
                }
            }
        }
        *o += 3 * n;
    };
    let mut o = from;
    // (lanes: e, dd, lane, edited, nn, nodes, np, line)
    let n = out[o] as usize;
    o += 1;
    for _ in 0..n {
        o += 4;
        let nn = out[o] as usize;
        o += 1;
        pts(out, &mut o, nn);
        let np = out[o] as usize;
        o += 1;
        pts(out, &mut o, np);
    }
    // (turns: node, e, dd, lane, e2, dd2, lane2, banned, np, line)
    let n = out[o] as usize;
    o += 1;
    for _ in 0..n {
        o += 8;
        let np = out[o] as usize;
        o += 1;
        pts(out, &mut o, np);
    }
    // (walks: e, side, lo, hi, edited, nn, nodes near, nodes far, np, line near, line far)
    let n = out[o] as usize;
    o += 1;
    for _ in 0..n {
        o += 5;
        let nn = out[o] as usize;
        o += 1;
        pts(out, &mut o, 2 * nn);
        let np = out[o] as usize;
        o += 1;
        pts(out, &mut o, 2 * np);
    }
    // (crossings: kind, e, which, off, from, to)
    let n = out[o] as usize;
    o += 1;
    for _ in 0..n {
        o += 4;
        pts(out, &mut o, 2);
    }
    hits
}

/// slots in the ground's memo (2^17: 2 MB, made with the first answer, so nothing while the editor's paths are off),
/// and how many a point may look along before it takes another's place
const GM_BITS: u32 = 17;
const GM_N: usize = 1 << GM_BITS;
const GM_PROBES: usize = 8;
/// a road chunk's ground bends the mesh one step (src/gen/terrainSampler.ts MESH_STEP, 7.8125 m) past its own edge
const GM_REACH: f32 = 8.0;

/// The ground's heights the worker gave the street paths' points (sim.worker.ts pathsNear), kept for the answers after:
/// the points stand at the same places along each section however the camera moves (geo_stations), so an answer near
/// the last asks the worker for few or none. Keyed by the point's place to 1/256 m (the height under 1 mm off for
/// a point within 4 mm of one kept), open addressing, a stamp a slot so forgetting all of it is one step: when three
/// quarters full, and when a road chunk's ground under what it holds changes (Sim::refresh_box). O(1) a point.
pub(crate) struct GroundMemo {
    kx: Vec<i32>,
    ky: Vec<i32>,
    z: Vec<f32>,
    stamp: Vec<u32>,
    now: u32,
    used: usize,
    /// what it holds lies in (x0, y0, x1, y1)
    bx: [f32; 4],
}

impl GroundMemo {
    pub(crate) fn new() -> Self {
        GroundMemo { kx: Vec::new(), ky: Vec::new(), z: Vec::new(), stamp: Vec::new(), now: 1, used: 0, bx: [f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY] }
    }

    fn key(x: f32, y: f32) -> (i32, i32, usize) {
        let (kx, ky) = ((x * 256.0).round() as i32, (y * 256.0).round() as i32);
        let h = ((kx ^ ky.wrapping_mul(0x85eb_ca6b_u32 as i32)) as u32).wrapping_mul(0x9e37_79b1) >> (32 - GM_BITS);
        (kx, ky, h as usize)
    }

    /// the ground (with ROAD_Y) at (x, y) as the worker gave it, if kept
    pub(crate) fn get(&self, x: f32, y: f32) -> Option<f32> {
        if self.stamp.is_empty() {
            return None;
        }
        let (kx, ky, h) = Self::key(x, y);
        for p in 0..GM_PROBES {
            let s = (h + p) & (GM_N - 1);
            if self.stamp[s] != self.now {
                return None;
            }
            if self.kx[s] == kx && self.ky[s] == ky {
                return Some(self.z[s]);
            }
        }
        None
    }

    pub(crate) fn put(&mut self, x: f32, y: f32, z: f32) {
        if !z.is_finite() {
            return;
        }
        if self.stamp.is_empty() {
            self.kx = vec![0; GM_N];
            self.ky = vec![0; GM_N];
            self.z = vec![0.0; GM_N];
            self.stamp = vec![0; GM_N];
        }
        if self.used >= GM_N / 4 * 3 {
            self.forget();
        }
        let (kx, ky, h) = Self::key(x, y);
        // (eight taken by others: this one in the first's place)
        let mut at = h;
        for p in 0..GM_PROBES {
            let s = (h + p) & (GM_N - 1);
            if self.stamp[s] != self.now {
                self.used += 1;
                at = s;
                break;
            }
            if self.kx[s] == kx && self.ky[s] == ky {
                at = s;
                break;
            }
        }
        self.stamp[at] = self.now;
        self.kx[at] = kx;
        self.ky[at] = ky;
        self.z[at] = z;
        let b = &mut self.bx;
        b[0] = b[0].min(x);
        b[1] = b[1].min(y);
        b[2] = b[2].max(x);
        b[3] = b[3].max(y);
    }

    pub(crate) fn forget(&mut self) {
        self.now = self.now.wrapping_add(1);
        self.used = 0;
        self.bx = [f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY];
    }

    /// the ground in (x0, y0, x1, y1) changed: all of it forgotten if any it holds is there
    pub(crate) fn forget_box(&mut self, x0: f32, y0: f32, x1: f32, y1: f32) {
        let b = self.bx;
        if x0 - GM_REACH <= b[2] && x1 + GM_REACH >= b[0] && y0 - GM_REACH <= b[3] && y1 + GM_REACH >= b[1] {
            self.forget();
        }
    }
}

