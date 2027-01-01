//! How a junction is laid. Each road stops short of it (its trim); what is between is one surface, its corners rounded by arcs the kerbs
//! and footways follow. Who keeps the right of way is worked out as the traffic does it (wasm/accra-sim graph.rs node_build), so a line to
//! stop at is painted where the traffic stops.

use crate::line::{dist, frame_at, frames, len, sub, Frame, P};
use crate::net::{net, Net, Road};
use std::f64::consts::{PI, TAU};

/// a piece of road: its line, and how much of each end the junctions take: of its surface and kerbs, and of its painted lines
pub struct Run { pub road: usize, pub s0: f64, pub f: Vec<Frame>, pub trim: [f64; 2], pub paint: [f64; 2], /** nothing meets it there */ pub dead: [bool; 2] }
/// a kerb round a corner, the block on the right of its way: from one road's side to another's (0 its left, 1 its right)
pub struct Corner { pub from: (usize, usize), pub to: (usize, usize), pub f: Vec<Frame> }
pub struct Pad { pub road: usize, pub v: Vec<P>, pub i: Vec<u32> }
/// a line to stop at, across `from` to `to` m right of the way `f` goes
pub struct Stop { pub road: usize, pub f: Frame, pub from: f64, pub to: f64 }
pub struct Plan { pub runs: Vec<Run>, pub corners: Vec<Corner>, pub pads: Vec<Pad>, pub stops: Vec<Stop> }

/// right of a way, in the map's axes (x east, y north)
fn right(t: P) -> P { [t[1], -t[0]] }
fn go(p: P, d: P, k: f64) -> P { [p[0] + d[0] * k, p[1] + d[1] * k] }

/// (as graph.rs `tier`)
fn tier(cls: f64) -> u8 {
    match cls as i32 { 0 | 1 => 1, 2 => 2, 3 | 5 | 6 | 7 | 8 => 3, 4 | 9 => 4, 10..=12 => 5, _ => 6 }
}

struct Arm { e: usize, end: usize, h: f64, /** its way out of the junction, as an angle clockwise from east */ a: f64, road: usize }

/// the longest straight a corner's arc may take of a road (m): a sharp corner's arc is a tighter one
const REACH: f64 = 22.0;

pub fn plan(roads: &[Road]) -> Plan {
    let Net { nodes, edges } = net(roads);
    let mut runs: Vec<Run> = edges.iter().map(|e| Run { road: e.road, s0: e.s0, f: frames(&e.pts), trim: [0.0; 2], paint: [0.0; 2], dead: [false; 2] }).collect();
    let (mut corners, mut pads, mut stops) = (Vec::new(), Vec::new(), Vec::new());
    let mut at: Vec<Vec<(usize, usize)>> = vec![Vec::new(); nodes.len()];
    for (k, e) in edges.iter().enumerate() { at[e.a].push((k, 0)); at[e.b].push((k, 1)); }

    // ---- each road's ends: how much the junction takes
    let mut met: Vec<(usize, Vec<Arm>, Vec<f64>)> = Vec::new();
    for (n, list) in at.iter().enumerate() {
        if list.len() == 1 { runs[list[0].0].dead[list[0].1] = true; }
        if list.len() < 2 { continue; }
        // (which way each goes, over the length the junction takes of it: a bend there turns the corner with it)
        let widest = list.iter().map(|&(e, _)| roads[runs[e].road].hw).fold(0.0, f64::max);
        let mut arms: Vec<Arm> = list.iter().map(|&(e, end)| {
            let r = &runs[e];
            let l = r.f[r.f.len() - 1].s;
            let s = (2.0 * widest).min(l);
            let q = frame_at(&r.f, if end == 0 { s } else { l - s }).p;
            let d = sub(q, nodes[n]);
            Arm { e, end, h: roads[r.road].hw, a: (-d[1]).atan2(d[0]), road: r.road }
        }).collect();
        arms.sort_by(|a, b| a.a.total_cmp(&b.a));
        let m = arms.len();
        if m == 2 && (arms[0].h - arms[1].h).abs() < 0.05 {
            // (one road going on: by the way each leaves, not where it goes. Both end square to the same way, so nothing opens between)
            let (x, y) = (out(&runs[arms[0].e], arms[0].end, 0.0).t, out(&runs[arms[1].e], arms[1].end, 0.0).t);
            let d = sub(x, y);
            let k = len(d);
            if k > 1.98 {
                for (a, s) in [(&arms[0], 1.0), (&arms[1], -1.0)] {
                    let r = &mut runs[a.e];
                    let (i, s) = if a.end == 0 { (0, s) } else { (r.f.len() - 1, -s) };
                    r.f[i].t = [s * d[0] / k, s * d[1] / k];
                }
                continue;
            }
        }
        // `mouth`: how far out of the middle each road's two edges come clear of the next road's
        let mut mouth = vec![0.0f64; m];
        for i in 0..m {
            let j = (i + 1) % m;
            let g = (arms[j].a - arms[i].a).rem_euclid(TAU);
            let (hi, hj) = (arms[i].h, arms[j].h);
            let (mut ti, mut tj) = (0.5, 0.5);
            if g > 0.05 && g < PI - 0.1 {
                let (s, c) = (g.sin().max(0.2), g.cos());
                let (di, dj) = (((hj + hi * c) / s).max(0.0), ((hi + hj * c) / s).max(0.0));
                let l = (radius(roads, &runs, &arms[i], &arms[j]) / (0.5 * g).tan()).min(REACH);
                mouth[i] = mouth[i].max(di); mouth[j] = mouth[j].max(dj);
                (ti, tj) = (di + l, dj + l);
            } else if (hi - hj).abs() > 0.05 {
                // (the wider one comes in to the other's width over a few metres)
                let t = 1.5 * (hi - hj).abs() + 0.5;
                (ti, tj) = (t, t);
            }
            for (a, t) in [(&arms[i], ti), (&arms[j], tj)] { let r = &mut runs[a.e].trim[a.end]; *r = r.max(t); }
        }
        met.push((n, arms, mouth));
    }
    // (a short road between two junctions: each has its share, and something is left)
    for r in &mut runs {
        let (l, t) = (r.f[r.f.len() - 1].s, r.trim[0] + r.trim[1]);
        if t > 0.94 * l { let k = 0.94 * l / t; r.trim[0] *= k; r.trim[1] *= k; }
        r.paint = r.trim;
    }

    // ---- what is between them
    for (n, arms, mouth) in met {
        let m = arms.len();
        // each road's end, seen going out
        let f: Vec<Frame> = arms.iter().map(|a| out(&runs[a.e], a.end, runs[a.e].trim[a.end])).collect();
        let mut ring: Vec<P> = Vec::new();
        for i in 0..m {
            let j = (i + 1) % m;
            let (a, b) = (&arms[i], &arms[j]);
            // (the angles go clockwise on the map: the next road is on this one's right)
            let (p, q) = (go(f[i].p, right(f[i].t), a.h), go(f[j].p, right(f[j].t), -b.h));
            let g = (b.a - a.a).rem_euclid(TAU);
            let r = if g < PI - 0.1 { radius(roads, &runs, a, b) } else { f64::INFINITY };
            let line = corner(p, f[i].t, q, f[j].t, r);
            ring.push(go(f[i].p, right(f[i].t), -a.h));
            ring.extend_from_slice(&line);
            // (a side going out of the junction: its right where the road does, its left where it comes)
            let mut way = line;
            way.reverse();
            // (from the next road's side to this one's the block is on the right)
            corners.push(Corner { from: (b.road, if b.end == 0 { 0 } else { 1 }), to: (a.road, if a.end == 0 { 1 } else { 0 }), f: frames(&way) });
        }
        let top = arms.iter().min_by(|a, b| tier(roads[a.road].cls).cmp(&tier(roads[b.road].cls)).then(b.h.total_cmp(&a.h))).unwrap().road;
        pads.push(fill(top, nodes[n], ring));

        // ---- who goes first
        let line = through(roads, &arms);
        let straight = |k: usize| line.is_some_and(|(i, j)| k == i || k == j);
        for (k, a) in arms.iter().enumerate() {
            let road = &roads[a.road];
            let trim = runs[a.e].trim[a.end];
            // (the road that goes straight on keeps its lines where nothing crosses it)
            if m == 2 || (m == 3 && straight(k)) { runs[a.e].paint[a.end] = 0.0; continue; }
            let here = (mouth[k] + 1.0).min(runs[a.e].f[runs[a.e].f.len() - 1].s * 0.47);
            runs[a.e].paint[a.end] = (here + 0.6).min(trim.max(here + 0.6));
            if straight(k) { continue; }
            // (its lanes that come in: on the left of the way out)
            let (comes, goes) = if a.end == 0 { (road.lb, road.lf) } else { (road.lf, road.lb) };
            if comes < 1.0 { continue; }
            stops.push(Stop { road: a.road, f: out(&runs[a.e], a.end, here + 0.2), from: -a.h + 0.15, to: if goes < 1.0 { a.h - 0.15 } else { -0.1 } });
        }
    }
    Plan { runs, corners, pads, stops }
}

/// the place `s` m out along a road's end, facing out
fn out(r: &Run, end: usize, s: f64) -> Frame {
    if end == 0 { return frame_at(&r.f, s); }
    let f = frame_at(&r.f, r.f[r.f.len() - 1].s - s);
    Frame { p: f.p, t: [-f.t[0], -f.t[1]], s }
}

/// the arc between two roads: the larger of theirs, and never tighter than what goes round inside it
fn radius(roads: &[Road], runs: &[Run], a: &Arm, b: &Arm) -> f64 {
    let (ra, rb) = (&roads[runs[a.e].road], &roads[runs[b.e].road]);
    let (wa, wb) = (ra.side[if a.end == 0 { 1 } else { 0 }], rb.side[if b.end == 0 { 0 } else { 1 }]);
    ra.corner.max(rb.corner).max(wa.max(wb) + 0.4).max(0.5)
}

/// the two that keep their way: of the highest standing, those that run most nearly straight into each other
fn through(roads: &[Road], arms: &[Arm]) -> Option<(usize, usize)> {
    let best = arms.iter().map(|a| tier(roads[a.road].cls)).min()?;
    let mut line = None;
    let mut score = f64::MAX;
    for i in 0..arms.len() {
        for j in i + 1..arms.len() {
            let (a, b) = (&arms[i], &arms[j]);
            if a.e == b.e || tier(roads[a.road].cls) != best || tier(roads[b.road].cls) != best { continue; }
            let mut d = (b.a - a.a).abs();
            if d > PI { d = TAU - d; }
            let off = PI - d;
            let lanes = |x: &Arm| { let r = &roads[x.road]; if x.end == 0 { (r.lb, r.lf) } else { (r.lf, r.lb) } };   // (coming in, going out)
            let ((ai, ao), (bi, bo)) = (lanes(a), lanes(b));
            let runs = (ai > 0.0 && bo > 0.0) || (bi > 0.0 && ao > 0.0);
            let sc = off - 0.04 * (a.h + b.h);
            if off < 0.7 && runs && sc < score { score = sc; line = Some((i, j)); }
        }
    }
    line
}

/// from `p` on a road that goes out along `t` to `q` on one that goes out along `u`: in along the one, round an arc of `r` at most, out
/// along the other
fn corner(p: P, t: P, q: P, u: P, r: f64) -> Vec<P> {
    let mut out = vec![p];
    let w = t[0] * u[1] - t[1] * u[0];
    let d = sub(q, p);
    if w.abs() > 0.04 {
        // where the two edges meet: p - a t = q - b u
        let (a, b) = (-(d[0] * u[1] - d[1] * u[0]) / w, -(d[0] * t[1] - d[1] * t[0]) / w);
        if a > 0.01 && b > 0.01 {
            let c = go(p, t, -a);
            let half = 0.5 * (t[0] * u[0] + t[1] * u[1]).clamp(-1.0, 1.0).acos();
            let l = (r / half.tan().max(1e-6)).min(a).min(b);
            let (p1, q1) = (go(c, t, l), go(c, u, l));
            let rad = l * half.tan();
            let way = [t[0] + u[0], t[1] + u[1]];
            let k = len(way).max(1e-9);
            let o = go(c, [way[0] / k, way[1] / k], l / half.cos());
            let turn = PI - 2.0 * half;
            let n = ((turn / 0.13).ceil() as usize).clamp(1, 24);
            let (x, y) = (sub(p1, o), sub(q1, o));
            let sign = if x[0] * y[1] - x[1] * y[0] >= 0.0 { 1.0 } else { -1.0 };
            let from = x[1].atan2(x[0]);
            for i in 0..=n {
                let v = from + sign * turn * i as f64 / n as f64;
                push(&mut out, [o[0] + rad * v.cos(), o[1] + rad * v.sin()]);
            }
            end(&mut out, q);
            return out;
        }
    }
    // (side by side, or straight on: over from the one to the other)
    let l = len(d);
    let off = (d[0] * t[1] - d[1] * t[0]).abs();
    if off > 0.02 {
        for i in 1..10 {
            let s = i as f64 / 10.0;
            let (s2, s3) = (s * s, s * s * s);
            let (h1, h2, h3, h4) = (2.0 * s3 - 3.0 * s2 + 1.0, s3 - 2.0 * s2 + s, -2.0 * s3 + 3.0 * s2, s3 - s2);
            push(&mut out, [h1 * p[0] - h2 * l * t[0] + h3 * q[0] + h4 * l * u[0], h1 * p[1] - h2 * l * t[1] + h3 * q[1] + h4 * l * u[1]]);
        }
    }
    end(&mut out, q);
    out
}
fn push(out: &mut Vec<P>, p: P) { if dist(out[out.len() - 1], p) > 0.05 { out.push(p); } }
fn end(out: &mut Vec<P>, q: P) {
    while out.len() > 1 && dist(out[out.len() - 1], q) <= 0.05 { out.pop(); }
    out.push(q);
}

/// the surface inside a ring: a fan from the middle where the middle sees all of it
fn fill(road: usize, mid: P, mut ring: Vec<P>) -> Pad {
    ring.dedup_by(|a, b| dist(*a, *b) < 1e-3);
    while ring.len() > 1 && dist(ring[0], ring[ring.len() - 1]) < 1e-3 { ring.pop(); }
    let n = ring.len();
    let area = |a: P, b: P| (a[0] - mid[0]) * (b[1] - mid[1]) - (a[1] - mid[1]) * (b[0] - mid[0]);
    let s: Vec<f64> = (0..n).map(|k| area(ring[k], ring[(k + 1) % n])).collect();
    let sign: f64 = s.iter().sum();
    let mut i: Vec<u32> = Vec::new();
    if s.iter().all(|v| v * sign.signum() > -1e-6) {
        for k in 0..n { if s[k].abs() > 1e-6 { i.extend([n as u32, k as u32, ((k + 1) % n) as u32]); } }
        ring.push(mid);
    } else {
        earcut::Earcut::new().earcut(ring.iter().copied(), &[], &mut i);
    }
    Pad { road, v: ring, i }
}
