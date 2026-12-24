//! The one-time drape (Kobina, 20 Dec 2026: "we can make clothes look draped by fitting them well on a character ...
//! ahead of time drape. one only. doable both manually in modal and programmatically"). A garment as fitted is cut to
//! the body it was made on and carried to this one; here it is given its ease and let hang once, on the body at rest,
//! and that shape is what the skinning moves from then on. Nothing is simulated as the person moves.
//!
//! 1. **What carries it** stays as fitted: the band of its support opening (a neckline, else a waistband) where it sits
//!    on the body, cloth resting on skin that faces up (the shoulders), and what is tucked out of sight.
//! 2. **Room**: every other vertex moved off the skin by `room`, none at what carries it and all of it RAMP along the
//!    cloth from there, the moves smoothed over the cloth so its two faces and its folds go together. The cloth's own
//!    lengths are then these: it is a larger (or a closer) cut, not a stretched one.
//! 3. **The fall**: drape.rs's solver (stretch hard, its strain limit out from what carries it, bending by `soft`) from
//!    there under gravity, each vertex within `fall` of its way, kept off the skin and off the cloth under it.
//! 4. **The rest of it**: rigid pieces (buttons, buckles) and pieces sewn to nothing that hangs (a pocket of its own)
//!    go as the nearest cloth goes, a rigid group whole.

use super::drape::{Drape, BEND_COMPLIANCE, CLEAR, REACH};
use super::fit::surface::Surface;
use super::fit::Garment;
use super::geom::laplacian::Adjacency;
use super::geom::vec::*;
use super::layers::Below;

/// the support opening's band carried (m along the cloth), and how near the skin it must sit to be (m)
const BAND: f32 = 0.025;
/// what stands over a neckline within this of it along the cloth is carried whole (m)
const STAND: f32 = 0.3;
const BAND_HEIGHT: f32 = 0.03;
/// cloth this near skin that faces up this much rests on it (m; the normal's y)
const REST_HEIGHT: f32 = 0.014;
const REST_UP: f32 = 0.6;
/// the way along the cloth from what carries it to its full room (m)
const RAMP: f32 = 0.12;
/// the room's moves smoothed over the cloth this many times
const SMOOTH: u32 = 12;
/// the farthest the fall takes a vertex at `fall` 1: this times its height over the skin, at least FALL_MIN (m)
const FALL_PER_HEIGHT: f32 = 1.5;
const FALL_MIN: f32 = 0.02;
/// the cloth's bending: the compliance at `soft` 0 and at 1 (BEND_COMPLIANCE at a half, a shirting)
const SOFT_SPAN: f32 = 12.0;
/// the passes that press the fall's sharpest creases out: every cloth's, and a canvas's more
const PRESS_MIN: u32 = 3;
const PRESS_STIFF: u32 = 8;
/// an inner face lies within this of the outer one it is bound to (m)
const SHELL: f32 = 0.012;
/// a piece laid on the cloth lies within this of it (m)
const OVER: f32 = 0.008;
/// the cloth round a piece eases from the piece's move into its own hang over this (m)
const EASE: f32 = 0.035;
/// a piece that stands off the cloth takes its moves evened over this (m)
const EVEN: f32 = 0.04;
/// the gap kept over the cloth underneath (m)
const GAP: f32 = 0.003;

/// what is asked of it
#[derive(Clone, Copy, Debug)]
pub struct Settle {
    /// 0 as fitted, 1 let fall all the way
    pub fall: f32,
    /// the room off the skin (m; under 0 closer)
    pub room: f32,
    /// 0 a canvas .. 1 a fine jersey
    pub soft: f32,
    pub frames: u32,
}

/// the loops that carry a garment: its neckline, or with none its waist; and whether it is the neckline
pub fn carried(openings: &[(String, Vec<u32>)]) -> (Vec<u32>, bool) {
    for name in ["neck", "waist"] {
        let l: Vec<u32> = openings.iter().filter(|o| o.0 == name || o.0.starts_with(&format!("{name}."))).flat_map(|o| o.1.iter().copied()).collect();
        if !l.is_empty() {
            return (l, name == "neck");
        }
    }
    (Vec::new(), false)
}

/// the distance along the cloth from the vertices `from` (Dijkstra; infinite where no edge leads)
fn along(adj: &Adjacency, pos: &[f32], from: impl Iterator<Item = usize>, stop: f32) -> Vec<f32> {
    use std::cmp::Reverse;
    let mut d = vec![f32::INFINITY; pos.len() / 3];
    // (the keys in tenths of a micrometre: whole numbers order)
    let mut heap = std::collections::BinaryHeap::new();
    for v in from {
        if d[v] != 0.0 {
            d[v] = 0.0;
            heap.push(Reverse((0u32, v as u32)));
        }
    }
    while let Some(Reverse((k, v))) = heap.pop() {
        let v = v as usize;
        if k > (d[v] * 1e7) as u32 || d[v] > stop {
            continue;
        }
        for &u in adj.neighbours(v) {
            let nd = d[v] + len(sub(get(pos, u as usize), get(pos, v)));
            if nd < d[u as usize] {
                d[u as usize] = nd;
                heap.push(Reverse(((nd * 1e7) as u32, u)));
            }
        }
    }
    d
}

/// the garment `g` at `pos` on `skin` over `below`, draped once. `support`: the loops that carry it (`neck`: a neckline); `hidden`: the
/// vertices tucked out of sight
pub fn settle(g: &Garment, skin: &Surface, below: &Below, pos: &[f32], support: &[u32], neck: bool, hidden: &[bool], s: &Settle) -> Vec<f32> {
    let n = pos.len() / 3;
    let (fall, room) = (s.fall.clamp(0.0, 1.0), s.room.clamp(-0.03, 0.08));
    if n == 0 || (fall == 0.0 && room == 0.0) {
        return pos.to_vec();
    }
    let rigid = |v: usize| g.group[v] != 0;
    // each vertex's height over the skin, the way off it, and the least height it may come down to (over the cloth
    // worn under it: as much nearer the skin as it stands over that cloth)
    let (mut h, mut out, mut floor) = (vec![0.25f32; n], vec![[0.0f32; 3]; n], vec![CLEAR; n]);
    let mut up = vec![false; n];
    for v in 0..n {
        let p = get(pos, v);
        let Some((d, q)) = skin.signed(p, 0.25, u32::MAX) else { continue };
        let nn = normalize(skin.sdf.pseudo_normal(&q));
        h[v] = d;
        out[v] = if d > 0.003 { normalize(sub(p, q.point)) } else { nn };
        up[v] = d < REST_HEIGHT && nn[1] > REST_UP;
        let mut gap = f32::INFINITY;
        for part in &below.parts {
            if let Some(c) = part.bvh.get_or_init(|| super::geom::bvh::Bvh::new(&part.pos, &part.tris)).closest(p, 0.06 * 0.06) {
                gap = gap.min(c.d2.sqrt());
            }
        }
        if gap.is_finite() {
            floor[v] = (d - (gap - GAP).max(0.0)).max(CLEAR);
        }
    }
    let tuck = |v: usize| hidden.get(v) == Some(&true);
    // what carries it
    let band = along(&g.adj, pos, support.iter().map(|&v| v as usize), STAND);
    // (a collar, a hood: what stands over a neckline goes with it whole)
    let low = if neck { support.iter().map(|&v| pos[3 * v as usize + 1]).fold(f32::INFINITY, f32::min) } else { f32::INFINITY };
    let pinned: Vec<bool> = (0..n).map(|v| !rigid(v) && (tuck(v) || up[v] || (band[v] <= BAND && h[v] < BAND_HEIGHT) || (band[v] <= STAND && pos[3 * v + 1] > low))).collect();
    if !pinned.iter().any(|&p| p) {
        return pos.to_vec();
    }
    // a piece of its own, joined to none of the cloth its support carries (a collar, a patch pocket, a tie): not
    // simulated, it goes with the cloth round it (below)
    let comp = components(&g.adj, n);
    let mut main = vec![false; n];
    let mut size = vec![0usize; n];
    comp.iter().for_each(|&c| size[c as usize] += 1);
    support.iter().for_each(|&v| main[comp[v as usize] as usize] = true);
    (0..n).filter(|&v| pinned[v] && 5 * size[comp[v] as usize] > 2 * n).for_each(|v| main[comp[v] as usize] = true);
    let piece = |v: usize| !main[comp[v] as usize];
    // the inner face (a made garment is a thin shell: its lining side under its outer one, joined at the hems) is not
    // simulated: each of its vertices is bound to the outer triangle over it and put back there after. Draped as two
    // sheets the faces crossed, and the lining showed through in shards
    let vn = normals(pos, &g.tris);
    let outward = |t: &[u32; 3]| {
        let (a, b, c) = (get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize));
        dot(normalize(cross(sub(b, a), sub(c, a))), normalize(add(add(out[t[0] as usize], out[t[1] as usize]), out[t[2] as usize]))) > 0.2
    };
    let ot: Vec<[u32; 3]> = g.tris.iter().copied().filter(|t| outward(t) && t.iter().all(|&v| !rigid(v as usize))).collect();
    let mut outer = vec![false; n];
    ot.iter().flatten().for_each(|&v| outer[v as usize] = true);
    let obv = super::geom::bvh::Bvh::new(pos, &ot);
    let facing = |t: u32| {
        let o = ot[t as usize];
        normalize(add(add(vn[o[0] as usize], vn[o[1] as usize]), vn[o[2] as usize]))
    };
    // a vertex's place on an outer triangle: its barycentrics there and its offset in the triangle's frame
    let place = |p: V3, tri: u32| -> Option<(u32, V3, V3)> {
        let t = ot[tri as usize];
        let (a, b, c) = (get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize));
        let w = closest_bary(p, a, b, c);
        let (fn_, fe, fc) = frame(a, b, c)?;
        let d = sub(p, add(add(scale(a, w[0]), scale(b, w[1])), scale(c, w[2])));
        Some((tri, w, [dot(d, fn_), dot(d, fe), dot(d, fc)]))
    };
    // a piece laid on the cloth (a pocket, a band, a placket) rides the cloth under it, as sewn: simulated beside it,
    // the two went through each other
    let under = |v: usize, free: Option<&[bool]>| {
        let (p, nv) = (get(pos, v), normalize(vn[v]));
        obv.closest_where(p, OVER * OVER, |t| {
            let o = ot[t as usize];
            let near = |u: u32| u as usize == v || g.adj.neighbours(v).contains(&u);
            !o.iter().any(|&u| near(u) || free.is_some_and(|f| f[u as usize]))
                && dot(facing(t), nv) > 0.5
                && dot(sub(p, get(pos, o[0] as usize)), facing(t)) > 0.0004
        })
    };
    let laid: Vec<bool> = (0..n).map(|v| outer[v] && !pinned[v] && !piece(v) && under(v, None).is_some()).collect();
    let over: Vec<Option<(u32, V3, V3)>> = (0..n).map(|v| if laid[v] { under(v, Some(&laid)).and_then(|q| place(get(pos, v), q.tri)) } else { None }).collect();
    let bound: Vec<Option<(u32, V3, V3)>> = (0..n)
        .map(|v| {
            if rigid(v) || piece(v) || outer[v] || dot(vn[v], out[v]) > 0.0 {
                return None;
            }
            let p = get(pos, v);
            // (its own outer side, over it: not the cloth under a collar's leaf, which faces it too)
            let q = obv.closest_where(p, SHELL * SHELL, |t| dot(facing(t), normalize(vn[v])) < -0.3 && dot(sub(get(pos, ot[t as usize][0] as usize), p), facing(t)) > 0.0)?;
            place(p, q.tri)
        })
        .collect();
    // the cloth that hangs, as a mesh of its own: what is left, where a pin carries it
    let mut to = vec![u32::MAX; n];
    let mut of: Vec<u32> = Vec::new();
    let mut sub_tris: Vec<[u32; 3]> = Vec::new();
    for t in &g.tris {
        if t.iter().any(|&v| rigid(v as usize) || piece(v as usize) || bound[v as usize].is_some() || over[v as usize].is_some()) {
            continue;
        }
        sub_tris.push(t.map(|v| {
            if to[v as usize] == u32::MAX {
                to[v as usize] = of.len() as u32;
                of.push(v);
            }
            to[v as usize]
        }));
    }
    let m = of.len();
    let adj = Adjacency::of(m, &sub_tris);
    let at: Vec<f32> = of.iter().flat_map(|&v| get(pos, v as usize)).collect();
    let mut pin: Vec<bool> = of.iter().map(|&v| pinned[v as usize]).collect();
    if !pin.iter().any(|&p| p) {
        return pos.to_vec();
    }
    let from = along(&adj, &at, (0..m).filter(|&v| pin[v]), f32::INFINITY);
    let hangs: Vec<bool> = from.iter().map(|d| d.is_finite()).collect();
    // the room
    let mut mv = vec![[0.0f32; 3]; m];
    if room != 0.0 {
        for v in 0..m {
            if hangs[v] && !pin[v] {
                let o = of[v] as usize;
                let t = (from[v] / RAMP).min(1.0);
                mv[v] = scale(out[o], (room * t * t * (3.0 - 2.0 * t)).max(floor[o].min(h[o]) - h[o]));
            }
        }
        for _ in 0..SMOOTH {
            let was = mv.clone();
            for v in 0..m {
                let nb = adj.neighbours(v);
                if pin[v] || !hangs[v] || nb.is_empty() {
                    continue;
                }
                let s = nb.iter().fold([0.0; 3], |a, &u| add(a, was[u as usize]));
                mv[v] = add(scale(was[v], 0.5), scale(s, 0.5 / nb.len() as f32));
            }
        }
    }
    let start: Vec<f32> = (0..m).flat_map(|v| add(get(&at, v), mv[v])).collect();
    let mut y = start.clone();
    // the fall
    if fall > 0.0 {
        for v in 0..m {
            // (not simulated: held where it is, carrying nothing)
            pin[v] |= !hangs[v];
        }
        let height: Vec<f32> = (0..m).map(|v| (h[of[v] as usize] + len(mv[v])).max(0.0)).collect();
        let mut d = Drape::with_flat(&start, &sub_tris, &adj, pin.clone(), &height, 0.5 * fall);
        d.bend = BEND_COMPLIANCE * SOFT_SPAN.powf(2.0 * s.soft.clamp(0.0, 1.0) - 1.0);
        d.stretch_passes = super::bespoke::REST_STRETCH_PASSES;
        d.tether_along(&start, &adj);
        if room != 0.0 {
            // the room is cut in round the body, not down it: a length keeps what it had of the upright. Longer down
            // too, a tee's front slid off the chest into a pouch
            let cut = |l: &mut (u32, u32, f32)| {
                let (a, b) = (l.0 as usize, l.1 as usize);
                let (e0, e1) = (sub(get(&at, b), get(&at, a)), sub(get(&start, b), get(&start, a)));
                let y0 = e0[1].abs().min(e1[1].abs());
                let l1 = len(e1).max(1e-9);
                l.2 *= ((e1[0] * e1[0] + e1[2] * e1[2] + y0 * y0).sqrt() / l1).min(1.0);
            };
            d.links.iter_mut().for_each(cut);
            d.bends.iter_mut().for_each(cut);
            d.limit.iter_mut().for_each(cut);
        }
        for v in 0..m {
            d.max[v] = fall * (FALL_PER_HEIGHT * height[v]).clamp(FALL_MIN, 0.12);
        }
        let near = |v: usize, q: V3| {
            let (_, nr) = skin.signed(q, REACH, u32::MAX)?;
            let nn = normalize(skin.sdf.pseudo_normal(&nr));
            // (drape.rs keeps CLEAR off the plane: raised by what more this vertex needs)
            Some((add(nr.point, scale(nn, floor[of[v] as usize] - CLEAR)), nn))
        };
        d.solve_frames(&start, &near, s.frames.clamp(1, 240), &mut y);
        // (its sharpest creases pressed out: the moves smoothed over the cloth, a stiffer cloth's more; then off the
        // skin again)
        for _ in 0..PRESS_MIN + (PRESS_STIFF as f32 * (1.0 - s.soft.clamp(0.0, 1.0))).round() as u32 {
            let was = y.clone();
            for v in (0..m).filter(|&v| !pin[v]) {
                let nb = adj.neighbours(v);
                let mv = |u: usize| sub(get(&was, u), get(&start, u));
                let a = scale(nb.iter().fold([0.0; 3], |a, &u| add(a, mv(u as usize))), 1.0 / nb.len().max(1) as f32);
                set(&mut y, v, add(get(&start, v), add(scale(mv(v), 0.5), scale(a, 0.5))));
            }
        }
        for v in (0..m).filter(|&v| !pin[v]) {
            let p = get(&y, v);
            if let Some((q, nn)) = near(v, p) {
                let e = dot(sub(p, q), nn);
                if e < CLEAR {
                    set(&mut y, v, add(p, scale(nn, CLEAR - e)));
                }
            }
        }
    }
    let mut x = pos.to_vec();
    let mut placed = vec![false; n];
    for v in 0..m {
        if hangs[v] {
            set(&mut x, of[v] as usize, get(&y, v));
            placed[of[v] as usize] = true;
        }
    }
    // the pieces back on the cloth they are laid on, then the inner face back under the outer, then what is joined to
    // nothing that hangs on the cloth nearest it
    let put = |x: &mut Vec<f32>, placed: &mut [bool], v: usize, at: (u32, V3, V3)| {
        let (t, w, o) = (ot[at.0 as usize], at.1, at.2);
        if placed[v] || !t.iter().all(|&u| placed[u as usize]) {
            return;
        }
        let (a, b, c) = (get(x, t[0] as usize), get(x, t[1] as usize), get(x, t[2] as usize));
        let Some((fn_, fe, fc)) = frame(a, b, c) else { return };
        let q = add(add(scale(a, w[0]), scale(b, w[1])), scale(c, w[2]));
        set(x, v, add(q, add(scale(fn_, o[0]), add(scale(fe, o[1]), scale(fc, o[2])))));
        placed[v] = true;
    };
    for which in [&over, &bound] {
        for v in 0..n {
            if let Some(b) = which[v] {
                put(&mut x, &mut placed, v, b);
            }
        }
    }
    let hung = placed.clone();
    // a piece goes by the moves of the cloth about it, evened out, so it keeps its own shape; and the cloth it is sewn
    // over (a cuff's sleeve, a pocket's front, a collar's neckline) goes by the same, or it comes through the piece
    let pieces: Vec<usize> = (0..n).filter(|&v| !hung[v] && !rigid(v)).collect();
    if !pieces.is_empty() {
        let pt: Vec<[u32; 3]> = g.tris.iter().copied().filter(|t| t.iter().all(|&v| !hung[v as usize] && !rigid(v as usize))).collect();
        let pbv = super::geom::bvh::Bvh::new(pos, &pt);
        let mut near: Vec<(usize, f32)> = pieces.iter().map(|&v| (v, 1.0)).collect();
        for v in (0..n).filter(|&v| hung[v]) {
            if let Some(q) = pbv.closest_where(get(pos, v), EASE * EASE, |_| true) {
                // (whole under it, easing into the cloth's own hang past its edge)
                let t = ((q.d2.sqrt() - SHELL) / (EASE - SHELL)).clamp(0.0, 1.0);
                near.push((v, 1.0 - t * t * (3.0 - 2.0 * t)));
            }
        }
        let round: Vec<(V3, V3)> = (0..n).filter(|&v| hung[v] && outer[v]).map(|v| (get(pos, v), sub(get(&x, v), get(pos, v)))).collect();
        let was = x.clone();
        for (v, share) in near {
            let p = get(pos, v);
            let (mut sum, mut w) = ([0.0f32; 3], 0.0f32);
            for &(q, m) in &round {
                let d2 = len2(sub(q, p));
                if d2 < 9.0 * EVEN * EVEN {
                    let k = (-d2 / (EVEN * EVEN)).exp();
                    sum = add(sum, scale(m, k));
                    w += k;
                }
            }
            if w > 1e-6 {
                let to = add(p, scale(sum, 1.0 / w));
                set(&mut x, v, if hung[v] { add(scale(get(&was, v), 1.0 - share), scale(to, share)) } else { to });
                placed[v] = true;
            }
        }
    }
    // the rest of it: a piece goes as the cloth nearest it, a rigid group by its vertices' mean
    let cloth: Vec<usize> = (0..n).filter(|&v| placed[v] && outer[v]).collect();
    if !cloth.is_empty() {
        let carry = |v: usize| -> V3 {
            let p = get(pos, v);
            let u = *cloth.iter().min_by(|&&a, &&b| len2(sub(get(pos, a), p)).total_cmp(&len2(sub(get(pos, b), p)))).expect("cloth");
            sub(get(&x, u), get(pos, u))
        };
        let moves: Vec<(usize, V3)> = (0..n).filter(|&v| !placed[v]).map(|v| (v, carry(v))).collect();
        let mut mean = vec![([0.0f32; 3], 0u32); 256];
        for &(v, m) in &moves {
            let e = &mut mean[g.group[v] as usize];
            *e = (add(e.0, m), e.1 + 1);
        }
        for (v, m) in moves {
            let e = mean[g.group[v] as usize];
            set(&mut x, v, add(get(pos, v), if rigid(v) { scale(e.0, 1.0 / e.1 as f32) } else { m }));
        }
    }
    x
}

/// how far cloth worn under another is let down into what is under it, whole this far from where it shows (m), and
/// how far off the cloth over it is looked for (m): what is farther over is not lying on it
const SINK: f32 = 0.006;
const SINK_RAMP: f32 = 0.035;
const OVER_REACH: f32 = 0.06;

/// The cloth of `g` at `pos` that other cloth (`over`, its triangles `tris`) covers, let down under it: never seen, and
/// left on the surface it came through the garment over it wherever the two were cut by different triangles (a tee at a
/// hoodie's shoulder) or were carried differently as the body moved. None of it at the edge of what shows
///
/// And its triangles that are covered all round to `keep` metres from what shows, a bit a triangle: not drawn at all. Let
/// down alone, a tucked shirt's tail came out through the trousers' hip at a walk and a tee through a bomber's back at a
/// run (20 Dec 2026): carried by other bones' shares than the cloth over it, it moves by centimetres, not by SINK
pub fn sink(g: &Garment, skin: &Surface, pos: &[f32], over: &[f32], tris: &[[u32; 3]], keep: f32) -> (Vec<f32>, Vec<u32>) {
    let n = pos.len() / 3;
    let bvh = super::geom::bvh::Bvh::new(over, tris);
    let mut deep = vec![0.0f32; n];
    let mut out = vec![[0.0f32; 3]; n];
    let mut shown = vec![false; n];
    for v in 0..n {
        let p = get(pos, v);
        let Some((_, nr)) = skin.signed(p, 0.3, u32::MAX) else {
            shown[v] = true;
            continue;
        };
        let o = normalize(skin.sdf.pseudo_normal(&nr));
        out[v] = o;
        // (over it, or just under it where it has come through already)
        if bvh.ray(p, o, OVER_REACH, |_, _| true).is_none() {
            match bvh.ray(p, scale(o, -1.0), 2.0 * SINK, |_, _| true) {
                Some(h) => deep[v] = h.t,
                None => shown[v] = true,
            }
        }
    }
    let edge = along(&g.adj, pos, (0..n).filter(|&v| shown[v]), SINK_RAMP.max(keep));
    let mut x = pos.to_vec();
    for v in 0..n {
        if shown[v] || g.group[v] != 0 {
            continue;
        }
        let t = (edge[v] / SINK_RAMP).min(1.0);
        set(&mut x, v, sub(get(pos, v), scale(out[v], (SINK + deep[v]) * t * t * (3.0 - 2.0 * t))));
    }
    let mut covered = vec![0u32; g.tris.len().div_ceil(32)];
    for (t, tr) in g.tris.iter().enumerate() {
        if tr.iter().all(|&v| !shown[v as usize] && edge[v as usize] >= keep) {
            covered[t / 32] |= 1 << (t % 32);
        }
    }
    (x, covered)
}

/// how far apart a shell's two faces lie at most (m): the made garments' are 1.5 to 6 mm, a padded jacket's 10
const LINING_REACH: f32 = 0.012;

/// The triangles of `g` at `pos` on `skin` that are its lining, a bit a triangle: the face nearer the skin of two that lie
/// back to back within LINING_REACH, farther along the cloth than `band` metres from its openings (`loops`, their vertices:
/// a hem, a cuff, a neckline keeps its inside that far in). A made garment is a closed shell, so half its triangles
/// were a face nobody sees a few millimetres under the one they do, and came out through it wherever the two were
/// carried differently: dark patches on a tee's front at every stride (20 Dec 2026). What shows up a sleeve is the outer
/// face's back (every cloth is drawn from both sides)
pub fn lining(g: &Garment, skin: &Surface, pos: &[f32], band: f32, loops: &[u32]) -> Vec<u32> {
    let bvh = super::geom::bvh::Bvh::new(pos, &g.tris);
    let normal = |t: &[u32; 3]| normalize(cross(sub(get(pos, t[1] as usize), get(pos, t[0] as usize)), sub(get(pos, t[2] as usize), get(pos, t[0] as usize))));
    let middle = |t: &[u32; 3]| scale(add(add(get(pos, t[0] as usize), get(pos, t[1] as usize)), get(pos, t[2] as usize)), 1.0 / 3.0);
    let nrm: Vec<V3> = g.tris.iter().map(normal).collect();
    let off = |p: V3| skin.signed(p, 0.4, u32::MAX).map_or(0.4, |(d, _)| d);
    // (of one piece of cloth: a shirt's front under its button strip has the strip's back over it, and is no lining)
    let piece = components(&g.adj, pos.len() / 3);
    let mut inner = vec![false; g.tris.len()];
    for (t, tr) in g.tris.iter().enumerate() {
        if tr.iter().any(|&v| g.group[v as usize] != 0) {
            continue;
        }
        let (p, n) = (middle(tr), nrm[t]);
        let here = off(p);
        // (either way along the normal: eight skirts' shells are wound to face the skin)
        inner[t] = [n, scale(n, -1.0)].into_iter().any(|d| {
            bvh.ray(p, d, LINING_REACH, |k, _| {
                let o = &g.tris[k as usize];
                k as usize != t && dot(nrm[k as usize], n) < -0.5 && piece[o[0] as usize] == piece[tr[0] as usize] && g.group[o[0] as usize] == 0 && !o.iter().any(|v| tr.contains(v))
            })
            .is_some_and(|h| off(add(p, scale(d, h.t))) > here + 2e-4)
        });
    }
    // (the openings' own loops: an inner seam between two panels of a top needs no hem, nobody sees into it)
    let n = pos.len() / 3;
    let far = along(&g.adj, pos, loops.iter().map(|&v| v as usize).filter(|&v| v < n), band);
    let mut out = vec![0u32; g.tris.len().div_ceil(32)];
    for (t, tr) in g.tris.iter().enumerate() {
        if inner[t] && tr.iter().all(|&v| far[v as usize] >= band) {
            out[t / 32] |= 1 << (t % 32);
        }
    }
    out
}

/// each vertex's piece of the cloth, named by its first vertex
fn components(adj: &Adjacency, n: usize) -> Vec<u32> {
    let mut c = vec![u32::MAX; n];
    let mut queue = Vec::new();
    for s in 0..n {
        if c[s] != u32::MAX {
            continue;
        }
        c[s] = s as u32;
        queue.push(s);
        while let Some(v) = queue.pop() {
            for &u in adj.neighbours(v) {
                if c[u as usize] == u32::MAX {
                    c[u as usize] = s as u32;
                    queue.push(u as usize);
                }
            }
        }
    }
    c
}

/// each vertex's normal, its triangles' area-weighted sum (not unit)
fn normals(pos: &[f32], tris: &[[u32; 3]]) -> Vec<V3> {
    let mut vn = vec![[0.0f32; 3]; pos.len() / 3];
    for t in tris {
        let (a, b, c) = (get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize));
        let nr = cross(sub(b, a), sub(c, a));
        for &v in t {
            vn[v as usize] = add(vn[v as usize], nr);
        }
    }
    vn
}

/// a triangle's frame: its unit normal, its unit first edge, their cross (None: degenerate)
fn frame(a: V3, b: V3, c: V3) -> Option<(V3, V3, V3)> {
    let e = sub(b, a);
    let n = cross(e, sub(c, a));
    let (ln, le) = (len(n), len(e));
    if ln < 1e-12 || le < 1e-9 {
        return None;
    }
    let (n, e) = (scale(n, 1.0 / ln), scale(e, 1.0 / le));
    Some((n, e, cross(n, e)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pieces_are_named_by_their_first_vertex() {
        let a = Adjacency::of(7, &[[0, 1, 2], [4, 5, 6]]);
        assert_eq!(components(&a, 7), vec![0, 0, 0, 3, 4, 4, 4]);
    }

    #[test]
    fn a_frame_puts_a_point_back() {
        let (a, b, c) = ([0.0, 0.0, 0.0], [0.1, 0.0, 0.0], [0.0, 0.1, 0.02]);
        let (n, e, f) = frame(a, b, c).expect("a triangle");
        let p = [0.03, 0.02, 0.05];
        let o = [dot(p, n), dot(p, e), dot(p, f)];
        let q = add(scale(n, o[0]), add(scale(e, o[1]), scale(f, o[2])));
        assert!(len(sub(p, q)) < 1e-6);
        assert!(frame(a, a, c).is_none());
    }

    #[test]
    fn a_neckline_carries_before_a_waist() {
        let w = ("waist".to_string(), vec![1, 2]);
        let n = ("neck".to_string(), vec![3]);
        assert_eq!(carried(&[w.clone(), n]), (vec![3], true));
        assert_eq!(carried(&[w]), (vec![1, 2], false));
    }
}
