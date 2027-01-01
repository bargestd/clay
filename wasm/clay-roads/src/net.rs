//! Where roads meet. Every crossing is a junction (a project's roads lie on its floor: none passes over another), a road that crosses
//! itself too; an end put on another road joins it, and an end put on an end goes on into it.

use crate::line::{along, at, dist, nearest, slice, smooth, P};

/// a road as it is drawn: its points, half its width (m), its lanes along its way and back (none: people walk it, and its line is as drawn), its class (10 a street .. 1 a motorway)
#[derive(Clone, Debug, Default)]
pub struct Road { pub pts: Vec<P>, pub hw: f64, pub lf: f64, pub lb: f64, pub cls: f64, /** its corners' radius (m) */ pub corner: f64, /** how wide its sides are, left and right (m) */ pub side: [f64; 2] }
/// a piece of a road between two junctions (or ends)
#[derive(Clone, Debug)]
pub struct Edge { pub road: usize, pub pts: Vec<P>, /** where it starts along its road */ pub s0: f64, pub a: usize, pub b: usize }
#[derive(Clone, Debug, Default)]
pub struct Net { pub nodes: Vec<P>, pub edges: Vec<Edge> }

/// an end this near another's middle line joins it (or as far as half that road's width), and a crossing this near an end is that end's
const JOIN: f64 = 2.5;
/// crossings nearer than this are one junction
const ONE: f64 = 1.5;

fn walked(r: &Road) -> bool { r.lf + r.lb < 0.5 }
struct Cut { s: f64, node: usize }

pub fn net(roads: &[Road]) -> Net {
    let lines: Vec<Vec<P>> = roads.iter().map(|r| if walked(r) { let mut p = r.pts.clone(); p.dedup_by(|a, b| dist(*a, *b) < 0.05); p } else { smooth(&r.pts) }).collect();
    // (how near an end must be to road `r`'s middle to join it: a car road's end anywhere on it does)
    let near_by = |end: usize, r: usize| if walked(&roads[end]) || walked(&roads[r]) { JOIN } else { JOIN.max(roads[r].hw) };
    let alongs: Vec<Vec<f64>> = lines.iter().map(|l| along(l)).collect();
    let total = |r: usize| alongs[r].last().copied().unwrap_or(0.0);
    let real: Vec<bool> = (0..roads.len()).map(|r| lines[r].len() > 1 && total(r) > 1.0).collect();
    let mut nodes: Vec<P> = Vec::new();
    let mut cuts: Vec<Vec<Cut>> = roads.iter().map(|_| Vec::new()).collect();

    // ---- where they cross: pieces in order of their west ends, each against those that begin before it is over
    struct Seg { r: usize, k: usize, b: [f64; 4] }
    let mut segs: Vec<Seg> = Vec::new();
    for r in 0..roads.len() {
        if !real[r] { continue; }
        for k in 1..lines[r].len() {
            let (a, b) = (lines[r][k - 1], lines[r][k]);
            segs.push(Seg { r, k, b: [a[0].min(b[0]), a[1].min(b[1]), a[0].max(b[0]), a[1].max(b[1])] });
        }
    }
    segs.sort_by(|a, b| a.b[0].total_cmp(&b.b[0]).then(a.r.cmp(&b.r)).then(a.k.cmp(&b.k)));
    let mut hits: Vec<(usize, f64, usize, f64, P)> = Vec::new();
    for (i, a) in segs.iter().enumerate() {
        for b in &segs[i + 1..] {
            if b.b[0] > a.b[2] { break; }
            if b.b[1] > a.b[3] || b.b[3] < a.b[1] || (a.r == b.r && a.k.abs_diff(b.k) < 2) { continue; }
            let (p, q, c, d) = (lines[a.r][a.k - 1], lines[a.r][a.k], lines[b.r][b.k - 1], lines[b.r][b.k]);
            let (ux, uy, vx, vy) = (q[0] - p[0], q[1] - p[1], d[0] - c[0], d[1] - c[1]);
            let w = ux * vy - uy * vx;
            if w.abs() < 1e-9 { continue; }
            let t = ((c[0] - p[0]) * vy - (c[1] - p[1]) * vx) / w;
            let u = ((c[0] - p[0]) * uy - (c[1] - p[1]) * ux) / w;
            if !(0.0..=1.0).contains(&t) || !(0.0..=1.0).contains(&u) { continue; }
            let (sa, sb) = (alongs[a.r][a.k - 1] + t * ux.hypot(uy), alongs[b.r][b.k - 1] + u * vx.hypot(vy));
            if a.r == b.r && (sa - sb).abs() < 2.0 * roads[a.r].hw + 2.0 { continue; }
            let (ja, jb) = (near_by(a.r, b.r), near_by(b.r, a.r));
            if sa < ja || sa > total(a.r) - ja || sb < jb || sb > total(b.r) - jb { continue; }
            hits.push((a.r, sa, b.r, sb, [p[0] + t * ux, p[1] + t * uy]));
        }
    }
    hits.sort_by(|a, b| (a.0, a.2).cmp(&(b.0, b.2)).then(a.1.total_cmp(&b.1)));
    let cut = |cuts: &mut Vec<Vec<Cut>>, r: usize, s: f64, node: usize| {
        if !cuts[r].iter().any(|c| (c.s - s).abs() < ONE) { cuts[r].push(Cut { s, node }); }
    };
    for (ra, sa, rb, sb, p) in hits {
        let n = nodes.iter().position(|&q| dist(p, q) < ONE).unwrap_or_else(|| { nodes.push(p); nodes.len() - 1 });
        cut(&mut cuts, ra, sa, n);
        cut(&mut cuts, rb, sb, n);
    }

    // ---- the ends
    let mut ends: Vec<[Option<usize>; 2]> = vec![[None; 2]; roads.len()];
    for r in 0..roads.len() {
        if !real[r] { continue; }
        for j in 0..2 {
            let tot = total(r);
            let p = if j == 0 { lines[r][0] } else { lines[r][lines[r].len() - 1] };
            // (the nearest of: an end already placed, its own start, a junction, another's line)
            let mut best: Option<(f64, usize)> = None;
            for (q, e) in ends.iter().enumerate() {
                for (i, n) in e.iter().enumerate() {
                    if (q, i) == (r, j) || (q == r && tot < 3.0 * JOIN) { continue; }
                    if let Some(n) = *n { let d = dist(nodes[n], p); if d < JOIN && best.is_none_or(|b| d < b.0) { best = Some((d, n)); } }
                }
            }
            if let Some(n) = best.map(|b| b.1) { ends[r][j] = Some(n); continue; }
            let mut on: Option<(f64, usize, f64, P)> = None;
            for o in 0..roads.len() {
                if !real[o] { continue; }
                // (of itself, only what is well along from this end)
                let gap = 4.0 * roads[r].hw + 4.0;
                let (from, to) = if o != r { (0.0, total(o)) } else if j == 0 { (gap, tot) } else { (0.0, tot - gap) };
                if from >= to { continue; }
                if let Some((d, s, m)) = nearest(&lines[o], &alongs[o], p, from, to) {
                    if d <= near_by(r, o) && on.is_none_or(|b| d < b.0) { on = Some((d, o, s, m)); }
                }
            }
            ends[r][j] = Some(match on {
                Some((_, o, s, m)) => {
                    if s < ONE || s > total(o) - ONE {
                        // (on its end: one place for both, that end's)
                        let i = (s >= ONE) as usize;
                        let n = ends[o][i].unwrap_or_else(|| { nodes.push(if i == 0 { lines[o][0] } else { lines[o][lines[o].len() - 1] }); nodes.len() - 1 });
                        ends[o][i] = Some(n);
                        n
                    } else if let Some(c) = cuts[o].iter().find(|c| (c.s - s).abs() < ONE) { c.node }
                    else { nodes.push(m); let n = nodes.len() - 1; cut(&mut cuts, o, s, n); n }
                }
                None => { nodes.push(p); nodes.len() - 1 }
            });
        }
    }

    // ---- the pieces
    let mut out = Net { nodes, edges: Vec::new() };
    for r in 0..roads.len() {
        let [Some(a), Some(b)] = ends[r] else { continue };
        let tot = total(r);
        cuts[r].retain(|c| c.s > ONE && c.s < tot - ONE);
        cuts[r].sort_by(|a, b| a.s.total_cmp(&b.s));
        let mut from = (0.0, a);
        for (s, n) in cuts[r].iter().map(|c| (c.s, c.node)).chain([(tot, b)]) {
            let put = |s0: f64, n0: usize, s1: f64, n1: usize, out: &mut Net| {
                let mut pts = slice(&lines[r], &alongs[r], s0, s1);
                let k = pts.len() - 1;
                (pts[0], pts[k]) = (out.nodes[n0], out.nodes[n1]);
                out.edges.push(Edge { road: r, pts, s0, a: n0, b: n1 });
            };
            if from.1 == n {
                // (round and back to where it was: two halves, for a piece runs between two places)
                if s - from.0 > 6.0 {
                    let m = 0.5 * (from.0 + s);
                    out.nodes.push(at(&lines[r], &alongs[r], m));
                    let k = out.nodes.len() - 1;
                    put(from.0, from.1, m, k, &mut out);
                    put(m, k, s, n, &mut out);
                }
            } else { put(from.0, from.1, s, n, &mut out); }
            from = (s, n);
        }
    }
    out
}
