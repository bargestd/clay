//! The street paths' lines as the editor draws them, made here in the simulation's worker from the answer it last gave
//! (pathgeom.rs, kept by `paths_keep` once the worker has given its heights), so that the page only hands the bytes to
//! the GPU (Kobina, 9 Dec 2026: "move it to the worker"; before, the page wrote them: 2.8 to 6 ms of its thread an
//! answer, measured in docs/worklog/street-paths-session.md).
//!
//! Out, one list: the colours' count (NB) and the mode, each colour's segments' count, then each colour's segments in
//! the GPU's layout (east, height, -north at each end, six numbers a segment, src/editor/fatLine.ts), then what can be
//! picked (with mode PICKS: its count, then a record each: kind, its place in its list in the answer, which edge, its
//! reach (m), its points' count, its points east and north), then the places of the heights that are the ground's (the
//! worker gives them: sim.worker.ts) and their count.
//!
//! What is picked (`sel`, the editor's picked rows, by their sections' keys: they are the same across edits, where a
//! section's number is not) is drawn in the selection's colour in place of its own line (a turn, a junction, a
//! crossing), or not at all (a lane or a walking band's edge: the editor draws it by its nodes).
//!
//! Editor only: made when the editor asks (a new answer, a pick, the lights once a second). Nothing a step.

use crate::pathgeom::ON_GROUND;
use crate::Sim;

/// the colours, as the page has them (src/editor/modules/streetPaths.tsx COL, then the selection's)
const LANE: usize = 0;
const TURN: usize = 1;
const WALK: usize = 2;
const CROSS: usize = 3;
const ANY: usize = 4;
const EDITED: usize = 5;
const OFF: usize = 6;
const RED: usize = 7;
const AMBER: usize = 8;
const GREEN: usize = 9;
const SPOT: usize = 10;
const SEL: usize = 11;
pub const NB: usize = 12;
/// each colour's buffer on the page holds this many segments (streetPaths.tsx CAP)
const CAP: [usize; NB] = [80000, 40000, 60000, 6000, 6000, 12000, 12000, 1500, 1500, 1500, 12000, 4000];

/// the layers switched on (streetPaths.tsx layerBits)
pub const L_LANES: u32 = 1;
pub const L_TURNS: u32 = 2;
pub const L_STOPS: u32 = 32;
pub const L_SPOTS: u32 = 64;

/// what is asked: every line and what can be picked, every line (a pick changed), or the stop lines alone (their lights)
pub const PICKS: u32 = 0;
#[allow(dead_code)]
pub const LINES: u32 = 1;
pub const STOPS: u32 = 2;

/// the lines' lift over the road (m): on it (streetPaths.tsx LIFT)
const LIFT: f32 = 0.05;

/// a picked row (16 numbers each): kind, then its own
const S_LANE: u32 = 1; // key (6), way, lane
const S_WALK: u32 = 2; // key, side, edge
const S_TURN: u32 = 3; // key, way, key beyond, way beyond
const S_NODE: u32 = 4; // the junction's key: east, north
const S_CROSS: u32 = 5; // key, kind, which
pub const SEL_LEN: usize = 16;

/// what is picked, as the page reads it (streetPaths.tsx pathHit)
const P_SECTION: f32 = 1.0;
const P_LANE: f32 = 2.0;
const P_TURN: f32 = 3.0;
const P_NODE: f32 = 4.0;
const P_WALK: f32 = 5.0;
const P_CROSS: f32 = 6.0;
const P_SPOT: f32 = 7.0;

struct Sec {
    e: u32,
    lf: f32,
    lb: f32,
    nowalk: u32,
    sig: [f32; 2],
    stop: [f32; 2],
    key: [f32; 6],
    origin: f32,
    /// its points: where they start in the answer, how many
    pts: (usize, usize),
}

/// a line in the answer: where its points (x y z) start, how many
type Line = (usize, usize);

struct Out<'a> {
    d: &'a [f32],
    b: [Vec<f32>; NB],
    /// (colour, place in its segments) of each height that is the ground's
    fill: Vec<(u8, u32)>,
}

impl Out<'_> {
    fn seg(&mut self, k: usize, a: [f32; 3], b: [f32; 3]) {
        let v = &mut self.b[k];
        if v.len() >= CAP[k] * 6 {
            return;
        }
        let o = v.len() as u32;
        v.extend_from_slice(&[a[0], a[2], -a[1], b[0], b[2], -b[1]]);
        if a[2] < ON_GROUND + 10.0 {
            self.fill.push((k as u8, o + 1));
        }
        if b[2] < ON_GROUND + 10.0 {
            self.fill.push((k as u8, o + 4));
        }
    }
    /// a point of a line in the answer, lifted onto the road
    fn pt(&self, l: Line, i: usize) -> [f32; 3] {
        let o = l.0 + 3 * i;
        [self.d[o], self.d[o + 1], self.d[o + 2] + LIFT]
    }
    /// a polyline as segments, dashed when `dash` (m on, m off) (streetPaths.tsx poly)
    fn poly(&mut self, k: usize, l: Line, dash: Option<[f32; 2]>) {
        let Some(dash) = dash else {
            for i in 1..l.1 {
                let (a, b) = (self.pt(l, i - 1), self.pt(l, i));
                self.seg(k, a, b);
            }
            return;
        };
        // (the distance walked counted along each segment from its start, never from points made on the way: at the
        // city's 7 km a step under half a millimetre is lost to f32 and a walk that measures what it moved stops moving)
        let (mut on, mut left) = (true, dash[0]);
        let at = |a: [f32; 3], b: [f32; 3], t: f32| [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        for i in 1..l.1 {
            let (a, b) = (self.pt(l, i - 1), self.pt(l, i));
            let len = (b[0] - a[0]).hypot(b[1] - a[1]);
            if len < 1e-4 {
                continue;
            }
            let mut s = 0.0f32;
            while s < len {
                let rest = len - s;
                let e = if left >= rest { len } else { s + left };
                if on {
                    self.seg(k, at(a, b, s / len), at(a, b, e / len));
                }
                left -= e - s;
                s = e;
                if left <= 1e-4 {
                    on = !on;
                    left = if on { dash[0] } else { dash[1] };
                }
            }
        }
    }
    /// chevrons along a line in its way, every `every` m (streetPaths.tsx chevrons)
    fn chevrons(&mut self, k: usize, l: Line, every: f32) {
        let size = 0.9;
        let mut acc = every * 0.5;
        for i in 1..l.1 {
            let (a, b) = (self.pt(l, i - 1), self.pt(l, i));
            let len = (b[0] - a[0]).hypot(b[1] - a[1]);
            if len < 1e-4 {
                continue;
            }
            let (fx, fy) = ((b[0] - a[0]) / len, (b[1] - a[1]) / len);
            let mut at = acc;
            while at <= len {
                let t = at / len;
                let p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
                self.seg(k, [p[0] - fx * size + fy * size * 0.6, p[1] - fy * size - fx * size * 0.6, p[2]], p);
                self.seg(k, [p[0] - fx * size - fy * size * 0.6, p[1] - fy * size + fx * size * 0.6, p[2]], p);
                at += every;
            }
            acc = at - len;
        }
    }
    /// a point `s` m along a line and its way there (streetPaths.tsx alongLine)
    fn along(&self, l: Line, s: f32) -> ([f32; 3], f32, f32) {
        let mut acc = 0.0;
        for i in 1..l.1 {
            let (a, b) = (self.pt(l, i - 1), self.pt(l, i));
            let len = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-6);
            if acc + len >= s || i + 1 >= l.1 {
                let t = ((s - acc) / len).clamp(0.0, 1.0);
                return ([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], (b[0] - a[0]) / len, (b[1] - a[1]) / len);
            }
            acc += len;
        }
        if l.1 == 0 {
            return ([0.0; 3], 1.0, 0.0);
        }
        (self.pt(l, 0), 1.0, 0.0)
    }
}

fn same_key(a: &[f32], b: &[f32]) -> bool {
    a.iter().zip(b).all(|(x, y)| (x - y).abs() < 0.06)
}

/// a picked record's sections, by key, as numbers in this answer (u32::MAX: not in it)
fn sec_of(secs: &[Sec], key: &[f32]) -> u32 {
    secs.iter().find(|s| same_key(&s.key, key)).map_or(u32::MAX, |s| s.e)
}

impl Sim {
    /// The lines of the answer kept, for the layers in `layers`, with the rows in `sel` picked; `mode` PICKS, LINES or
    /// STOPS (the module's head). The stop lines in their lights as they are now.
    pub(crate) fn paths_lines_of(&self, d: &[f32], sel: &[f32], layers: u32, mode: u32) -> Vec<f32> {
        let mut o = Out { d, b: Default::default(), fill: Vec::new() };
        let mut picks: Vec<f32> = Vec::new();
        let mut n_picks = 0u32;
        let mut pick = |kind: f32, idx: usize, sub: f32, reach: f32, pts: &mut dyn Iterator<Item = (f32, f32)>| {
            let at = picks.len();
            picks.extend_from_slice(&[kind, idx as f32, sub, reach, 0.0]);
            let mut n = 0;
            for (x, y) in pts {
                picks.push(x);
                picks.push(y);
                n += 1;
            }
            picks[at + 4] = n as f32;
            n_picks += 1;
        };
        let want_picks = mode == PICKS;
        if d.is_empty() {
            return finish(o, picks, 0, mode);
        }
        // ---- the answer read (decodeNear in src/traffic/pathEdits.ts)
        let mut p = 0usize;
        let n = d[p] as usize;
        p += 1;
        let mut secs: Vec<Sec> = Vec::with_capacity(n);
        for _ in 0..n {
            let r = &d[p..];
            let nc = r[24] as usize;
            let np = r[25 + nc] as usize;
            secs.push(Sec {
                e: r[0] as u32, lf: r[5], lb: r[6], nowalk: r[11] as u32, sig: [r[12], r[14]], stop: [r[13], r[15]],
                key: [r[16], r[17], r[18], r[19], r[20], r[21]], origin: r[22], pts: (p + 26 + nc, np),
            });
            p += 26 + nc + 3 * np;
        }
        // (the section with each number, by a sorted list: a few hundred to 1,800)
        let mut by_e: Vec<(u32, u32)> = secs.iter().enumerate().map(|(i, s)| (s.e, i as u32)).collect();
        by_e.sort_unstable();
        let sec = |e: f32| by_e.binary_search_by_key(&(e as u32), |q| q.0).ok().map(|i| &secs[by_e[i].1 as usize]);
        let ns = d[p] as usize;
        p += 1;
        let spots_at = p;
        for _ in 0..ns {
            p += 5 + d[p + 4] as usize;
        }
        let nn = d[p] as usize;
        p += 1;
        let nodes_at = p;
        p += 7 * nn;
        let nl = d[p] as usize;
        p += 1 + nl;
        // ---- the picked rows, as this answer numbers them
        let recs: Vec<(u32, [u32; 4])> = sel
            .chunks_exact(SEL_LEN)
            .map(|r| {
                let k = r[0] as u32;
                let v = match k {
                    S_LANE | S_WALK => [sec_of(&secs, &r[1..7]), r[7] as u32, r[8] as u32, 0],
                    S_TURN => [sec_of(&secs, &r[1..7]), r[7] as u32, sec_of(&secs, &r[8..14]), r[14] as u32],
                    S_NODE => {
                        let mut f = u32::MAX;
                        for i in 0..nn {
                            let q = nodes_at + 7 * i;
                            if (d[q + 3] - r[1]).abs() < 0.06 && (d[q + 4] - r[2]).abs() < 0.06 {
                                f = d[q] as u32;
                            }
                        }
                        [f, 0, 0, 0]
                    }
                    S_CROSS => [sec_of(&secs, &r[1..7]), r[7] as u32, r[8] as u32, 0],
                    _ => [u32::MAX; 4],
                };
                (k, v)
            })
            .collect();
        let picked = |k: u32, v: [u32; 4]| recs.iter().any(|r| r.0 == k && r.1 == v);
        // ---- the sections taken out (red, dashed along their middle)
        if mode != STOPS && layers & L_LANES != 0 {
            for (i, s) in secs.iter().enumerate() {
                if s.nowalk & 3 == 3 && s.lf + s.lb == 0.0 && s.origin < 0.0 {
                    // (on the ground: its height the ground's; on a deck, its own)
                    let l = s.pts;
                    let mut q = Vec::with_capacity(l.1 * 3);
                    for k in 0..l.1 {
                        let z = d[l.0 + 3 * k + 2];
                        q.extend_from_slice(&[d[l.0 + 3 * k], d[l.0 + 3 * k + 1], if z.is_finite() { z } else { ON_GROUND }]);
                    }
                    let mut tmp = Out { d: &q, b: Default::default(), fill: Vec::new() };
                    tmp.poly(OFF, (0, l.1), Some([2.0, 1.5]));
                    merge(&mut o, tmp, OFF);
                    if want_picks {
                        pick(P_SECTION, i, 0.0, 1.5, &mut (0..l.1).map(|k| (d[l.0 + 3 * k], d[l.0 + 3 * k + 1])));
                    }
                }
            }
        }
        // (an answer without the layers' blocks: nothing more to draw)
        if p + 4 > d.len() {
            return finish(o, picks, n_picks, mode);
        }
        // ---- lanes (each where its vehicles drive, its way's chevrons on it) and the stop lines across them
        let mut p2 = p;
        let n_lanes = d[p2] as usize;
        p2 += 1;
        for i in 0..n_lanes {
            let (e, dd, lane, edited) = (d[p2], d[p2 + 1] as usize, d[p2 + 2], d[p2 + 3] > 0.5);
            p2 += 4;
            let nn = d[p2] as usize;
            p2 += 1 + 3 * nn;
            let np = d[p2] as usize;
            let line: Line = (p2 + 1, np);
            p2 += 1 + 3 * np;
            let Some(s) = sec(e) else { continue };
            // (a light the answer named may be gone since, edits applied before the next answer)
            if layers & L_STOPS != 0 && s.sig[dd] >= 0.0 && (s.sig[dd] as usize) * 3 + 2 < self.g.appr.len() {
                let lit = self.g.aspect(s.sig[dd] as u16, self.sig_t).0;
                let k = match lit { 2 => GREEN, 1 => AMBER, _ => RED };
                let (c, fx, fy) = o.along(line, s.stop[dd]);
                o.seg(k, [c[0] - fy * 1.5, c[1] + fx * 1.5, c[2]], [c[0] + fy * 1.5, c[1] - fx * 1.5, c[2]]);
            }
            if mode == STOPS || layers & L_LANES == 0 {
                continue;
            }
            if !picked(S_LANE, [s.e, dd as u32, lane as u32, 0]) {
                let k = if edited { EDITED } else { LANE };
                o.poly(k, line, None);
                o.chevrons(k, line, 15.0);
            }
            if want_picks {
                pick(P_LANE, i, 0.0, 1.0, &mut (0..np).map(|k| (d[line.0 + 3 * k], d[line.0 + 3 * k + 1])));
            }
        }
        if mode == STOPS {
            return finish(o, picks, 0, mode);
        }
        // ---- turns through the junctions (a movement's lanes are one turn), and the junctions of three roads or more
        let n_turns = d[p2] as usize;
        p2 += 1;
        for i in 0..n_turns {
            let t = &d[p2..p2 + 8];
            let (e, dd, e2, dd2, off) = (t[1], t[2] as u32, t[4], t[5] as u32, t[7] > 0.5);
            p2 += 8;
            let np = d[p2] as usize;
            let line: Line = (p2 + 1, np);
            p2 += 1 + 3 * np;
            let (Some(a), Some(b)) = (sec(e), sec(e2)) else {
                o.poly(if off { OFF } else { TURN }, line, if off { Some([1.0, 1.0]) } else { None });
                continue;
            };
            let k = if picked(S_TURN, [a.e, dd, b.e, dd2]) { SEL } else if off { OFF } else { TURN };
            o.poly(k, line, if off { Some([1.0, 1.0]) } else { None });
            if want_picks {
                pick(P_TURN, i, 0.0, 0.8, &mut (0..np).map(|k| (d[line.0 + 3 * k], d[line.0 + 3 * k + 1])));
            }
        }
        if layers & L_TURNS != 0 {
            for i in 0..nn {
                let q = nodes_at + 7 * i;
                if d[q + 5] < 3.0 {
                    continue;
                }
                let (x, y) = (d[q + 1], d[q + 2]);
                let k = if picked(S_NODE, [d[q] as u32, 0, 0, 0]) { SEL } else { TURN };
                let r = 1.2;
                for j in 0..12 {
                    let (a0, a1) = (j as f32 / 12.0 * core::f32::consts::TAU, (j + 1) as f32 / 12.0 * core::f32::consts::TAU);
                    o.seg(k, [x + a0.cos() * r, y + a0.sin() * r, ON_GROUND + LIFT], [x + a1.cos() * r, y + a1.sin() * r, ON_GROUND + LIFT]);
                }
                if want_picks {
                    pick(P_NODE, i, 0.0, 1.6, &mut core::iter::once((x, y)));
                }
            }
        }
        // ---- where people walk: each side's band, its two edges and ticks across it every 4 m
        let n_walks = d[p2] as usize;
        p2 += 1;
        for i in 0..n_walks {
            let (e, side, edited) = (d[p2], d[p2 + 1] as u32, d[p2 + 4] > 0.5);
            p2 += 5;
            let nn = d[p2] as usize;
            p2 += 1 + 6 * nn;
            let np = d[p2] as usize;
            let lines: [Line; 2] = [(p2 + 1, np), (p2 + 1 + 3 * np, np)];
            p2 += 1 + 6 * np;
            let Some(s) = sec(e) else { continue };
            let k = if edited { EDITED } else { WALK };
            for edge in 0..2 {
                if !picked(S_WALK, [s.e, side, edge as u32, 0]) {
                    o.poly(k, lines[edge], None);
                }
                if want_picks {
                    let l = lines[edge];
                    pick(P_WALK, i, edge as f32, 0.7, &mut (0..np).map(|k| (d[l.0 + 3 * k], d[l.0 + 3 * k + 1])));
                }
            }
            let mut acc = 2.0;
            for j in 1..np {
                let (a, b) = (o.pt(lines[0], j - 1), o.pt(lines[0], j));
                acc += (b[0] - a[0]).hypot(b[1] - a[1]);
                if acc >= 4.0 {
                    acc = 0.0;
                    let c = o.pt(lines[1], j);
                    o.seg(k, b, c);
                }
            }
        }
        // ---- where people cross: at a junction's corners (dashed), the marked crossings (two lines), anywhere (dotted)
        let n_cross = d[p2] as usize;
        p2 += 1;
        for i in 0..n_cross {
            let c = &d[p2..p2 + 10];
            p2 += 10;
            let (kind, e, which, off) = (c[0] as u32, c[1], c[2], c[3] > 0.5);
            let Some(s) = sec(e) else { continue };
            let a = [c[4], c[5], c[6] + LIFT];
            let b = [c[7], c[8], c[9] + LIFT];
            let k = if picked(S_CROSS, [s.e, kind, which as u32, 0]) { SEL } else if off { OFF } else if kind == 2 { ANY } else { CROSS };
            if kind == 1 {
                // (a zebra's two edges, 1.5 m apart along the road)
                let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
                let l = dx.hypot(dy).max(1e-6);
                let (ax, ay) = (-dy / l * 0.75, dx / l * 0.75);
                o.seg(k, [a[0] + ax, a[1] + ay, a[2]], [b[0] + ax, b[1] + ay, b[2]]);
                o.seg(k, [a[0] - ax, a[1] - ay, a[2]], [b[0] - ax, b[1] - ay, b[2]]);
            } else {
                let q = [a[0], a[1], a[2] - LIFT, b[0], b[1], b[2] - LIFT];
                let mut tmp = Out { d: &q, b: Default::default(), fill: Vec::new() };
                tmp.poly(k, (0, 2), Some(if kind == 0 { [0.7, 0.5] } else { [0.3, 0.6] }));
                merge(&mut o, tmp, k);
            }
            if want_picks {
                pick(P_CROSS, i, 0.0, 0.8, &mut [(a[0], a[1]), (b[0], b[1])].into_iter());
            }
        }
        // ---- the walking spots (a square each) and the links between them
        if layers & L_SPOTS != 0 {
            let mut at = Vec::with_capacity(ns);
            let mut q = spots_at;
            for _ in 0..ns {
                at.push((d[q] as u32, d[q + 1], d[q + 2], q));
                q += 5 + d[q + 4] as usize;
            }
            let mut sorted: Vec<(u32, usize)> = at.iter().enumerate().map(|(i, a)| (a.0, i)).collect();
            sorted.sort_unstable();
            let z = ON_GROUND + LIFT;
            for (i, &(k, x, y, q)) in at.iter().enumerate() {
                let r = 0.6;
                o.seg(SPOT, [x - r, y - r, z], [x + r, y - r, z]);
                o.seg(SPOT, [x + r, y - r, z], [x + r, y + r, z]);
                o.seg(SPOT, [x + r, y + r, z], [x - r, y + r, z]);
                o.seg(SPOT, [x - r, y + r, z], [x - r, y - r, z]);
                for j in 0..d[q + 4] as usize {
                    let other = d[q + 5 + j] as u32;
                    if other <= k {
                        continue;
                    }
                    if let Ok(w) = sorted.binary_search_by_key(&other, |s| s.0) {
                        let b = at[sorted[w].1];
                        o.seg(SPOT, [x, y, z], [b.1, b.2, z]);
                    }
                }
                if want_picks {
                    pick(P_SPOT, i, 0.0, 1.2, &mut core::iter::once((x, y)));
                }
            }
        }
        finish(o, picks, n_picks, mode)
    }
}

/// a line made over points of its own (a section's, a crossing's) put in with the rest
fn merge(o: &mut Out, tmp: Out, k: usize) {
    let base = o.b[k].len() as u32;
    let room = CAP[k] * 6 - base as usize;
    let take = tmp.b[k].len().min(room);
    o.b[k].extend_from_slice(&tmp.b[k][..take]);
    for (kk, i) in tmp.fill {
        if (i as usize) < take {
            o.fill.push((kk, base + i));
        }
    }
}

fn finish(o: Out, picks: Vec<f32>, n_picks: u32, mode: u32) -> Vec<f32> {
    let total: usize = o.b.iter().map(|v| v.len()).sum();
    let mut out = Vec::with_capacity(2 + NB + total + 1 + picks.len() + o.fill.len() + 1);
    out.push(NB as f32);
    out.push(mode as f32);
    for v in &o.b {
        out.push((v.len() / 6) as f32);
    }
    let mut at = [0usize; NB];
    for (k, v) in o.b.iter().enumerate() {
        at[k] = out.len();
        out.extend_from_slice(v);
    }
    out.push(n_picks as f32);
    out.extend_from_slice(&picks);
    for &(k, i) in &o.fill {
        out.push((at[k as usize] + i as usize) as f32);
    }
    out.push(o.fill.len() as f32);
    out
}
