//! A hang's hold off the legs (Kobina, 14 Dec 2026: "for LOD1 people there're seems o be a tear through their garments
//! for some garments"; of a woman in a maxi dress whose level flips between L0 and L1, "the legs tear through her
//! dress when live cloth is off"). A hang's cloth below the hip line is weighted to the pelvis and the thighs alone
//! (hang.rs: "no weight below the knee, so a shin never pulls the hem"), so where it hangs round the calves it stays
//! with the thighs, and a knee's bend swings the calf back through the cloth behind it: in a stride at the close level
//! the shins came 1-3 cm through the back of a maxi dress, in every walk. The garment's own correctives (the drapes
//! fitted to the keys at tool time, ADR-0034) move that cloth back, but summed over the keys a walk drives they move
//! neighbours by different amounts: a back hem triangle of 6-83 mm, all its corners on the left thigh alone, was
//! stretched to 240-470 mm round the calf, a corner each side of it. Live cloth (the editor level's, runtime/live.ts)
//! meets the posed body; the skinned close level met nothing.
//!
//! The hold: at each repose, each vertex the hang's rule weights takes the closest skin point on each leg (thigh and
//! shin, either side) within REACH of it, a body triangle and its barycentrics; and how far off that triangle's plane it
//! stands in the street rest. At each pose (after the skinning and the correctives) it is kept off the plane of that
//! point as the body is posed (the body's own skin, the same pose's), by GAP, or by what it stood off at rest when
//! that is less (the rest is left as it was), while it is within SIDE of the point along the plane. A one-sided
//! plane per leg: the cloth is never pulled to a leg (the hang's look stands), only kept on its own side of it, so a
//! calf that passed a corner moves it back behind the calf with the rest of its triangle. A few multiplies a hold.
//!
//! The own correctives first (ADR-0030, the pack's): fitted vertex by vertex at tool time, a hang's have steps in them
//! no cloth makes: the maxi dress's bent left knee moved one hem vertex 510 mm and its neighbour, 59 mm off, 108 mm (17
//! times their edge apart), and the triangle between them was drawn across the calf whatever the hold did with its
//! corners. So once, as the garment's own correctives are set, each shape is limited to STEEP: no edge's two moves part
//! by more than STEEP of its length (`limit`: each edge over it brought to it, its two ends met halfway, the edges
//! round the two ends looked at again, until none is over). A shape already within it is left as it is, bit for bit.
//!
//! Its cost and where: the clothes worker's pose of a garment at the editor and close levels (L0 with live cloth off,
//! L1: the ones the workers skin on the CPU); the street's levels (near, middle, far) are skinned on the GPU and keep
//! their rule as it is. Switched by `wardrobe_set_leg_hold` (the street's `?leghold=0`), and none made or applied off.

use crate::wardrobe::fit::surface::Surface;
use crate::wardrobe::geom::laplacian::Adjacency;
use crate::wardrobe::geom::vec::*;
use crate::wardrobe::skin::correctives::GarmentShape;

/// a hang's vertex is held off a leg whose skin is within this of it at rest (m): a maxi dress's hem stands 10-20 cm
/// behind the ankles, where a stride's bent knee swings the shin through it (8 cm held a tenth of the hem and left
/// the faults as they were; 15 cm about halved them, 25 cm took them to a third, and more took no more)
pub const REACH: f32 = 0.25;
/// kept this far off the skin's plane (m), or as far as it stood at rest when less
pub const GAP: f32 = 0.002;
/// held only while within this of its skin point along the plane (m): a plane is the skin there and not past it. A knee
/// bent 40 degrees moves cloth that follows the thigh some 6 cm along the shin past its rest point and 16 cm through it
pub const SIDE: f32 = 0.2;
/// a shape's steepest: no edge's two moves part by more than this of its length (limit)
pub const STEEP: f32 = 0.5;
/// an edge over STEEP by no more than this share of its limit is left (the limit's end)
const STEEP_TOL: f32 = 0.01;
/// the most vertices a limit looks at, a multiple of the cloth's (a bound on the work; never met on the packs)
const STEEP_WORK: usize = 400;
/// a push deeper than this (m) is no collision: the plane is that leg's skin only near its point, and a vertex this far
/// through it has gone past the leg, not into it (a tube round both legs, a fold): left as skinned
pub const DEEP: f32 = 0.12;
/// a push spreads over this many rings of the cloth round it, each ring FALL of the one inside it, so a hem pushed
/// out of a calf takes its neighbours with it and no triangle is turned over
pub const RINGS: usize = 3;
pub const FALL: f32 = 0.6;
/// a vertex both legs push is left when their pushes' directions are further apart than this (the cosine)
pub const OPPOSED: f32 = -0.25;
/// the legs, each a mask of body::REGIONS: thigh.L and shin.L, thigh.R and shin.R
pub const LEGS: [u32; 2] = [1 << 10 | 1 << 12, 1 << 11 | 1 << 13];

/// REACH, SIDE and GAP as set (m; the tools' wardrobe_set_leg_hold_shape, for the trials), the constants unless set
static SHAPE: std::sync::Mutex<[f32; 3]> = std::sync::Mutex::new([REACH, SIDE, GAP]);
pub fn set_shape(reach: f32, side: f32, gap: f32) {
    if let Ok(mut s) = SHAPE.lock() {
        *s = [reach, side, gap];
    }
}
fn shape() -> [f32; 3] {
    SHAPE.lock().map_or([REACH, SIDE, GAP], |s| *s)
}

/// the holds of a garment on its current body (structure of arrays, by cloth vertex, the left leg's before the right's)
#[derive(Clone, Debug, Default)]
pub struct Hold {
    /// the cloth vertex
    pub v: Vec<u32>,
    /// the body triangle (base vertices) and the skin point's barycentrics on it
    pub tri: Vec<[u32; 3]>,
    pub w: Vec<[f32; 3]>,
    /// how far off the plane it is kept (m)
    pub gap: Vec<f32>,
    /// each cloth vertex's first hold (an index into the above; u32::MAX none): the untangle's planes (planes)
    first: Vec<u32>,
    /// apply's scratch, kept between poses (each cloth vertex's move and whether it has one; the vertices moved)
    disp: Vec<f32>,
    set: Vec<u8>,
    list: Vec<u32>,
}

impl Hold {
    /// a hold made by hand (the tests): one entry a vertex, `n` cloth vertices
    #[cfg(test)]
    pub(crate) fn by_hand(v: Vec<u32>, tri: Vec<[u32; 3]>, w: Vec<[f32; 3]>, gap: Vec<f32>, n: usize) -> Hold {
        let mut first = vec![u32::MAX; n];
        for (i, &x) in v.iter().enumerate() {
            if first[x as usize] == u32::MAX {
                first[x as usize] = i as u32;
            }
        }
        Hold { v, tri, w, gap, first, ..Default::default() }
    }
    pub fn is_empty(&self) -> bool {
        self.v.is_empty()
    }
    pub fn len(&self) -> usize {
        self.v.len()
    }
}

/// the holds of the vertices `share` gives a share of the hang's rule (hang.rs shares): `fitted` the garment as fitted
/// (the body's rest as baked, where `skin` is), `street` the same in the street rest, `body` the body's street rest
/// (base vertices first)
pub fn build(fitted: &[f32], street: &[f32], share: &[f32], body: &[f32], skin: &Surface) -> Hold {
    let [reach, _, gap] = shape();
    let mut h = Hold::default();
    let tris = &skin.sdf.bvh.tris;
    let nb = body.len() / 3;
    for (v, &s) in share.iter().enumerate().take(fitted.len() / 3) {
        if s <= 0.0 || 3 * v + 2 >= street.len() {
            continue;
        }
        let (p, ps) = (get(fitted, v), get(street, v));
        for mask in LEGS {
            let Some(q) = skin.closest(p, reach, mask) else { continue };
            let t = tris[q.tri as usize];
            if t.iter().any(|&c| c as usize >= nb) {
                continue;
            }
            let (a, b, c) = (get(body, t[0] as usize), get(body, t[1] as usize), get(body, t[2] as usize));
            let n = cross(sub(b, a), sub(c, a));
            let l2 = len2(n);
            if l2 < 1e-16 {
                continue;
            }
            let n = scale(n, 1.0 / l2.sqrt());
            let d0 = dot(sub(ps, bary(a, b, c, q.bary)), n);
            if h.first.len() < fitted.len() / 3 {
                h.first = vec![u32::MAX; fitted.len() / 3];
            }
            if h.first[v] == u32::MAX {
                h.first[v] = h.v.len() as u32;
            }
            h.v.push(v as u32);
            h.tri.push(t);
            h.w.push(q.bary);
            h.gap.push(d0.min(gap));
        }
    }
    h
}

/// a held vertex's planes on the body as posed in `body`: each its leg's skin point, the skin's normal there and the
/// gap kept (as apply keeps them), into `out`; returns how many (0 for a vertex not held). The untangle keeps the cloth
/// it smooths off them (keep), so a fold spread out is not laid through a thigh
pub fn planes(h: &Hold, body: &[f32], v: usize, out: &mut [(V3, V3, f32); 2]) -> usize {
    let Some(&i) = h.first.get(v) else { return 0 };
    if i == u32::MAX {
        return 0;
    }
    let nb = body.len() / 3;
    let mut n = 0;
    let mut k = i as usize;
    while k < h.v.len() && h.v[k] as usize == v && n < 2 {
        let t = h.tri[k];
        if t.iter().all(|&c| (c as usize) < nb) {
            let (a, b, c) = (get(body, t[0] as usize), get(body, t[1] as usize), get(body, t[2] as usize));
            let nr = cross(sub(b, a), sub(c, a));
            let l2 = len2(nr);
            if l2 >= 1e-16 {
                out[n] = (bary(a, b, c, h.w[k]), scale(nr, 1.0 / l2.sqrt()), h.gap[k]);
                n += 1;
            }
        }
        k += 1;
    }
    n
}

/// `p` kept off its `planes` (planes' out, `n` of them) as apply would push it, without the spreading: a plane is kept
/// only within the hold's SIDE of its point along it and DEEP through it, and two pushes more than OPPOSED apart are
/// both left
#[inline]
pub fn keep(planes: &[(V3, V3, f32); 2], n: usize, p: V3) -> V3 {
    let side = shape()[1];
    let mut push = [[0f32; 3]; 2];
    let mut wants = 0;
    for j in 0..n {
        let (q, nr, g) = planes[j];
        let off = sub(p, q);
        let d = dot(off, nr);
        if d >= g || g - d > DEEP || len2(off) - d * d > side * side {
            continue;
        }
        push[j] = scale(nr, g - d);
        wants |= 1 << j;
    }
    if wants == 3 && dot(planes[0].1, planes[1].1) < OPPOSED {
        return p;
    }
    add(add(p, push[0]), push[1])
}

/// the holds applied to the posed cloth `pos` (3 a vertex), the body posed in `body` (base vertices first, the same
/// pose's), the cloth's edges `adj`. A vertex held by both legs and pushed by both, the two pushes more than OPPOSED
/// apart (between touching thighs, or in a tube round both legs: out of one leg is into the other), is left as
/// skinned, and so is one pushed deeper than DEEP. Each push is spread over RINGS rings round it (a ring's vertex the
/// mean of the moves of its neighbours inside, times FALL; a pushed vertex keeps its own). Returns how many were pushed
pub fn apply(h: &mut Hold, body: &[f32], adj: &Adjacency, pos: &mut [f32]) -> u32 {
    let side = shape()[1];
    let nb = body.len() / 3;
    let nc = pos.len() / 3;
    if h.set.len() != nc {
        h.disp = vec![0.0; 3 * nc];
        h.set = vec![0; nc];
    }
    h.list.clear();
    let mut i = 0;
    while i < h.v.len() {
        let v = h.v[i] as usize;
        // this vertex's holds (one a leg, in a row)
        let n = if i + 1 < h.v.len() && h.v[i + 1] as usize == v { 2 } else { 1 };
        let mut push = [[0f32; 3]; 2];
        let mut dir = [[0f32; 3]; 2];
        let mut wants = 0;
        if v < nc {
            let p = get(pos, v);
            for j in 0..n {
                let k = i + j;
                let t = h.tri[k];
                if t[0] as usize >= nb || t[1] as usize >= nb || t[2] as usize >= nb {
                    continue;
                }
                let (a, b, c) = (get(body, t[0] as usize), get(body, t[1] as usize), get(body, t[2] as usize));
                let nr = cross(sub(b, a), sub(c, a));
                let l2 = len2(nr);
                if l2 < 1e-16 {
                    continue;
                }
                let nr = scale(nr, 1.0 / l2.sqrt());
                let off = sub(p, bary(a, b, c, h.w[k]));
                let d = dot(off, nr);
                if d >= h.gap[k] || h.gap[k] - d > DEEP || len2(off) - d * d > side * side {
                    continue;
                }
                push[j] = scale(nr, h.gap[k] - d);
                dir[j] = nr;
                wants |= 1 << j;
            }
        }
        if wants == 3 && dot(dir[0], dir[1]) < OPPOSED {
            wants = 0;
        }
        if wants != 0 {
            for j in 0..n {
                if wants >> j & 1 == 1 {
                    for c in 0..3 {
                        h.disp[3 * v + c] += push[j][c];
                    }
                }
            }
            if h.set[v] == 0 {
                h.set[v] = 1;
                h.list.push(v as u32);
            }
        }
        i += n;
    }
    let pushed = h.list.len() as u32;
    // the rings: each a frontier of the vertices next to the ones set, their moves from the set neighbours'
    let mut from = 0;
    for ring in 0..RINGS {
        let to = h.list.len();
        for q in from..to {
            let v = h.list[q] as usize;
            if v >= adj.vertices() {
                continue;
            }
            for &u in adj.neighbours(v) {
                let u = u as usize;
                if u < nc && h.set[u] == 0 {
                    h.set[u] = 2 + ring as u8;
                    h.list.push(u as u32);
                }
            }
        }
        for q in to..h.list.len() {
            let u = h.list[q] as usize;
            let mut sum = [0f32; 3];
            let mut cnt = 0;
            for &w in adj.neighbours(u) {
                let w = w as usize;
                // (the vertices set before this ring: pushed, or an inner ring's)
                if w < nc && h.set[w] != 0 && h.set[w] < 2 + ring as u8 {
                    sum = add(sum, get(&h.disp, w));
                    cnt += 1;
                }
            }
            if cnt > 0 {
                let k = FALL / cnt as f32;
                for c in 0..3 {
                    h.disp[3 * u + c] = sum[c] * k;
                }
            }
        }
        from = to;
    }
    for &v in &h.list {
        let v = v as usize;
        for c in 0..3 {
            pos[3 * v + c] += h.disp[3 * v + c];
            h.disp[3 * v + c] = 0.0;
        }
        h.set[v] = 0;
    }
    pushed
}

/// `shape` (a garment's own corrective: cloth vertices and their moves) limited to STEEP over the cloth's edges (`adj`,
/// lengths from `rest`), with `d` (3 a cloth vertex) and `queued` (one a cloth vertex) as scratch. None when no edge is
/// over it (the shape stands as it is); else the limited shape, and the vertices it moved. A worklist: each vertex of the
/// shape looked at once, and each end of an edge brought in looked at again, so the work is where the shape is steep
pub fn limit(shape: &GarmentShape, rest: &[f32], adj: &Adjacency, d: &mut Vec<f32>, queued: &mut Vec<bool>) -> Option<(GarmentShape, u32)> {
    let n = adj.vertices().min(rest.len() / 3);
    if shape.idx.iter().any(|&v| v as usize >= n) {
        return None;
    }
    d.clear();
    d.resize(3 * n, 0.0);
    queued.clear();
    queued.resize(n, false);
    let mut work: std::collections::VecDeque<u32> = std::collections::VecDeque::with_capacity(shape.idx.len());
    for (i, &v) in shape.idx.iter().enumerate() {
        d[3 * v as usize..3 * v as usize + 3].copy_from_slice(&shape.d[i]);
        if !queued[v as usize] {
            queued[v as usize] = true;
            work.push_back(v);
        }
    }
    let (mut moved, mut looked) = (false, 0usize);
    while let Some(v) = work.pop_front() {
        let v = v as usize;
        queued[v] = false;
        looked += 1;
        if looked > STEEP_WORK * n {
            break;
        }
        for &u in adj.neighbours(v) {
            let u = u as usize;
            let (a, b) = (get(d, v), get(d, u));
            let gap = sub(a, b);
            let l2 = len2(gap);
            let lim = STEEP * len2(sub(get(rest, v), get(rest, u))).sqrt();
            let over = lim * (1.0 + STEEP_TOL);
            if l2 <= over * over {
                continue;
            }
            let l = l2.sqrt();
            let k = 0.5 * (l - lim) / l;
            for c in 0..3 {
                d[3 * v + c] -= k * gap[c];
                d[3 * u + c] += k * gap[c];
            }
            moved = true;
            for w in [v, u] {
                if !queued[w] {
                    queued[w] = true;
                    work.push_back(w as u32);
                }
            }
        }
    }
    if !moved {
        return None;
    }
    let mut out = GarmentShape::default();
    for v in 0..n {
        let o = [d[3 * v], d[3 * v + 1], d[3 * v + 2]];
        if o != [0.0; 3] {
            out.idx.push(v as u32);
            out.d.push(o);
        }
    }
    let changed = out.idx.len() as u32;
    Some((out, changed))
}

/// the steepest edge of a shape over the cloth (its two moves apart over its length): the check's
pub fn steepest(shape: &GarmentShape, rest: &[f32], adj: &Adjacency, d: &mut Vec<f32>) -> f32 {
    let n = adj.vertices().min(rest.len() / 3);
    d.clear();
    d.resize(3 * n, 0.0);
    for (i, &v) in shape.idx.iter().enumerate() {
        if (v as usize) < n {
            d[3 * v as usize..3 * v as usize + 3].copy_from_slice(&shape.d[i]);
        }
    }
    let mut most = 0f32;
    for v in 0..n {
        for &u in adj.neighbours(v) {
            let u = u as usize;
            let l = len2(sub(get(rest, v), get(rest, u))).sqrt();
            if l > 1e-6 {
                most = most.max(len2(sub(get(d, v), get(d, u))).sqrt() / l);
            }
        }
    }
    most
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a cloth point behind a plane of skin is moved out to the gap; one in front, or past SIDE along it, is left
    #[test]
    fn a_hold_keeps_a_point_on_its_side_of_the_skin() {
        // one skin triangle in the plane z = 0, facing +z
        let body = vec![0.0, 0.0, 0.0, 0.1, 0.0, 0.0, 0.0, 0.1, 0.0];
        let mut h = Hold { v: vec![0, 1, 2], tri: vec![[0, 1, 2]; 3], w: vec![[1.0 / 3.0; 3]; 3], gap: vec![GAP, GAP, 0.0], ..Default::default() };
        let adj = Adjacency::of(3, &[]);
        // 0: 1 cm through the skin, under the point; 1: 1 cm out (kept); 2: through, but past SIDE along the plane
        let far = 0.04 + SIDE;
        let mut pos = vec![0.03, 0.03, -0.01, 0.03, 0.03, 0.01, far, 0.03, -0.01];
        let moved = apply(&mut h, &body, &adj, &mut pos);
        assert_eq!(moved, 1);
        assert!((pos[2] - GAP).abs() < 1e-6, "{pos:?}");
        assert_eq!(&pos[3..], &[0.03, 0.03, 0.01, far, 0.03, -0.01]);
    }

    /// a spike in a shape is spread till no edge is over STEEP; a shape within it is left alone
    #[test]
    fn a_limit_spreads_a_spike_and_leaves_a_gentle_shape() {
        // a strip of 10 vertices 5 cm apart (triangles between two rows of 5)
        let mut rest = Vec::new();
        for i in 0..5 {
            rest.extend_from_slice(&[0.05 * i as f32, 0.0, 0.0]);
            rest.extend_from_slice(&[0.05 * i as f32, 0.05, 0.0]);
        }
        let mut tris = Vec::new();
        for i in 0..4u32 {
            tris.push([2 * i, 2 * i + 2, 2 * i + 1]);
            tris.push([2 * i + 1, 2 * i + 2, 2 * i + 3]);
        }
        let adj = Adjacency::of(10, &tris);
        let (mut d, mut q) = (Vec::new(), Vec::new());
        let spike = GarmentShape { idx: vec![4], d: vec![[0.0, 0.0, 0.3]] };
        assert!(steepest(&spike, &rest, &adj, &mut d) > 5.0);
        let (out, _) = limit(&spike, &rest, &adj, &mut d, &mut q).expect("a spike is limited");
        assert!(steepest(&out, &rest, &adj, &mut d) <= STEEP * (1.0 + 2.0 * STEEP_TOL), "{}", steepest(&out, &rest, &adj, &mut d));
        // the moves' sum is kept (each edge's two ends met halfway)
        let sum: f32 = out.d.iter().map(|x| x[2]).sum();
        assert!((sum - 0.3).abs() < 1e-4, "{sum}");
        let gentle = GarmentShape { idx: (0..10).collect(), d: (0..10).map(|i| [0.0, 0.0, 0.01 * (i / 2) as f32]).collect() };
        assert!(limit(&gentle, &rest, &adj, &mut d, &mut q).is_none());
    }

    /// a push spreads to the ring round it at FALL, to the next at FALL², and no further than RINGS
    #[test]
    fn a_push_spreads_over_the_rings_round_it() {
        let body = vec![0.0, 0.0, 0.0, 0.1, 0.0, 0.0, 0.0, 0.1, 0.0];
        // a strip of cloth vertices 0..6 in a row (each next to the one before), vertex 0 over the skin point, 1 cm through
        let tris: Vec<[u32; 3]> = (0..5u32).map(|i| [i, i + 1, i + 1]).collect();
        let adj = Adjacency::of(6, &tris);
        let mut pos = vec![0.0f32; 18];
        pos[0] = 0.03;
        pos[1] = 0.03;
        pos[2] = -0.01;
        let mut h = Hold { v: vec![0], tri: vec![[0, 1, 2]], w: vec![[1.0 / 3.0; 3]], gap: vec![GAP], ..Default::default() };
        assert_eq!(apply(&mut h, &body, &adj, &mut pos), 1);
        let k = GAP + 0.01;
        assert!((pos[2] - GAP).abs() < 1e-6);
        assert!((pos[5] - k * FALL).abs() < 1e-6, "{pos:?}");
        assert!((pos[8] - k * FALL * FALL).abs() < 1e-6, "{pos:?}");
        assert_eq!(pos[3 * (RINGS + 1) + 2], 0.0, "{pos:?}");
        // and the scratch is clean for the next pose
        assert!(h.disp.iter().all(|&x| x == 0.0) && h.set.iter().all(|&x| x == 0));
    }

    /// a vertex pushed out of both legs the opposite ways (between them) is left; pushed out of both alike, moved
    #[test]
    fn a_vertex_between_two_legs_is_left() {
        // two skin triangles 2 cm apart, their outsides facing away from each other (the left one at x = -0.01 facing
        // -x, the right at x = 0.01 facing +x); a vertex at x = 0 is 1 cm behind each plane, pushed -x by one and +x
        // by the other
        let body = vec![-0.01, 0.0, 0.0, -0.01, 0.0, 0.1, -0.01, 0.1, 0.0, 0.01, 0.0, 0.0, 0.01, 0.1, 0.0, 0.01, 0.0, 0.1];
        let mut h = Hold { v: vec![0, 0], tri: vec![[0, 1, 2], [3, 4, 5]], w: vec![[1.0 / 3.0; 3]; 2], gap: vec![0.02, 0.02], ..Default::default() };
        let mut pos = vec![0.0, 0.03, 0.03];
        assert_eq!(apply(&mut h, &body, &Adjacency::of(1, &[]), &mut pos), 0);
        assert_eq!(pos, vec![0.0, 0.03, 0.03]);
    }

    /// a rest gap under GAP (the cloth stood nearer at rest) is kept, not pushed to GAP
    #[test]
    fn a_hold_keeps_the_rest_where_it_stood() {
        let body = vec![0.0, 0.0, 0.0, 0.1, 0.0, 0.0, 0.0, 0.1, 0.0];
        let mut h = Hold { v: vec![0], tri: vec![[0, 1, 2]], w: vec![[1.0 / 3.0; 3]], gap: vec![0.0005], ..Default::default() };
        let mut pos = vec![0.03, 0.03, 0.0005];
        assert_eq!(apply(&mut h, &body, &Adjacency::of(1, &[]), &mut pos), 0);
        assert_eq!(pos[2], 0.0005);
    }

    /// keep pushes a vertex through its plane out to the gap, leaves one outside, and leaves one both legs push apart
    #[test]
    fn keep_pushes_out_to_the_gap_once() {
        let up = ([0.0, 0.0, 0.0], [0.0, 0.0, 1.0], 0.002);
        let down = ([0.0, 0.0, 0.0], [0.0, 0.0, -1.0], 0.002);
        let p = keep(&[up, up], 1, [0.01, 0.0, -0.01]);
        assert!((p[2] - 0.002).abs() < 1e-6 && p[0] == 0.01, "{p:?}");
        assert_eq!(keep(&[up, up], 1, [0.0, 0.0, 0.01]), [0.0, 0.0, 0.01]);
        assert_eq!(keep(&[up, down], 2, [0.0, 0.0, 0.001]), [0.0, 0.0, 0.001]);
        // (deeper than DEEP: past the leg, left)
        assert_eq!(keep(&[up, up], 1, [0.0, 0.0, -0.2]), [0.0, 0.0, -0.2]);
    }

}
