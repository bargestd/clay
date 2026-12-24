//! Body hide masks (Phase F; PROMPT §7.8, W7; ADR-0021): which of the body's skin a garment hides, made once at import
//! on its band's reference body (the body it was authored on), per base vertex, so the body's correspondence makes it
//! hold on every body and every level of it.
//!
//! A base vertex is **covered** when, in order:
//!
//! 1. **Its region is one the category hides** (registry `hide.regions`: a pair of shorts hides the torso and the
//!    thighs, never the hand hanging by them).
//! 2. **§7.8's rays meet the cloth.** `hide.rays` rays (straight out along the skin's normal, the others `hide.coneDeg`
//!    off it, evenly round it) each meet the garment within the template's `hideDistance`, at a point farther than
//!    `hide.openingMargin` from every opening loop. Or **the skin stands through the cloth** (uncover.py's poke: the
//!    garment within `POKE` behind it, or half the body's thickness there if thinner): seen and drawn it would show
//!    through, so it stays covered, whatever steps 3 and 4 say.
//! 3. **It can't be seen** (F1, uncover.py's test): of `SEE_RAYS` directions within `SEE_CAP_DEG` of the normal, fewer
//!    than `SEEN_BY` get `REACH` away past the garment and the body. Only within `WINDOW` over the skin of what step 2
//!    leaves open: deeper in, the garment is closed round the skin.
//!    **Nor through the slit** at an opening: skin under a gap `g` to the cloth is seen, by a view within
//!    `SLIT_DEG` of its normal, up to `g · tan SLIT_DEG` in from what is open, so nearer than that it is uncovered. The rays find a wide opening; a slit a centimetre wide between the cloth and the skin lets through
//!    too few of them to be found (Phase F's check: a tee's sleeve, a vest's armhole, seen at a slant).
//! 4. **It is farther than the margin over the skin from what is left open** (F2: the category's `hide.margin`, else
//!    `hide.openingMargin`): a band of skin kept inside every opening, so as the cloth slides in a pose the opening's
//!    edge shows skin, not the hole behind it. Over the skin, not through the air: a hand hanging 2 cm from the hip is
//!    no reason to uncover the hip.
//!
//! A triangle is hidden when its region is hidden and its three corners are covered; on a level (close, near, middle,
//! far: each level vertex is a base vertex, levels.rs) the same by its corners' base vertices. The face's parts (eyes,
//! teeth) are never hidden. Masks are bitsets, a bit a triangle (or vertex), 32 a word, the lowest bit first; an
//! outfit's is the OR of its garments' (F3).

use super::geom::bvh::Bvh;
use super::geom::vec::*;
use std::cmp::Reverse;
use std::collections::BinaryHeap;

/// uncover.py's visibility test (Clay's tools/npc/hero/uncover.py, the reference §7.8 names): the directions tried, how
/// far from the normal they go (degrees), and how many must get out for the skin to be seen
pub const SEE_RAYS: usize = 40;
pub const SEE_CAP_DEG: f32 = 65.0;
pub const SEEN_BY: usize = 3;
/// a ray that gets this far (m) is in the open
pub const REACH: f32 = 0.3;
/// a ray starts this far off the skin; the body's own skin stops it only from this far along (nearer, the skin round
/// the vertex would stop a ray at a grazing angle)
pub const LIFT: f32 = 0.0015;
pub const OWN_FROM: f32 = 0.006;
/// skin with the garment within this far behind it stands through the cloth, and stays covered
pub const POKE: f32 = 0.04;
/// how far inside what §7.8 leaves open (over the skin) the visibility test is run
pub const WINDOW: f32 = 0.15;
/// the slit: skin under a gap `g` is seen from views up to this far off its normal, so up to `g · tan SLIT_DEG` in
/// from what is open; seen any more edge-on, what shows of it is a hairline along the gap
pub const SLIT_DEG: f32 = 80.0;

/// what a garment's mask is made with (registry `hide`, the category's and the template's)
#[derive(Clone, Copy, Debug)]
pub struct HideParams {
    pub rays: u32,
    pub cone_deg: f32,
    /// the template's hideDistance
    pub d_max: f32,
    /// a ray's hit must be farther than this from every opening loop (registry hide.openingMargin)
    pub loop_margin: f32,
    /// F2's band over the skin (the category's hide.margin, else hide.openingMargin)
    pub margin: f32,
    /// the regions the category hides, a bit a region (body::REGIONS)
    pub regions: u32,
    /// the slit's views (degrees off the normal): SLIT_DEG for the editor; the street's are nearer the normal (J6)
    pub slit_deg: f32,
}

/// what a mask's making did
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct HideStats {
    /// base vertices in the hidden regions
    pub hideable: u32,
    /// §7.8's rays all met the cloth away from the openings
    pub hit: u32,
    /// stood through the cloth (kept covered)
    pub poke: u32,
    /// given the visibility test (within WINDOW), and found seen
    pub tested: u32,
    pub seen: u32,
    /// seen through the slit between the cloth and the skin at an opening
    pub slit: u32,
    /// taken out by the margin
    pub margin: u32,
    pub covered: u32,
    /// base triangles hidden
    pub triangles: u32,
}

/// the body as the mask is made on: its reference in the bind pose
pub struct Body<'a> {
    pub pos: &'a [f32],
    pub tris: &'a [[u32; 3]],
    /// each triangle's region
    pub region: &'a [u8],
    pub bvh: &'a Bvh,
}

/// the garment on it: its rest positions, its triangles' BVH, its opening loops (vertex ids, in order round each)
pub struct Cloth<'a> {
    pub pos: &'a [f32],
    pub bvh: &'a Bvh,
    pub loops: &'a [Vec<u32>],
}

/// each vertex's normal: its triangles' cross products summed (area-weighted), made unit
pub fn normals(pos: &[f32], tris: &[[u32; 3]]) -> Vec<V3> {
    let mut n = vec![[0.0f32; 3]; pos.len() / 3];
    for t in tris {
        let (a, b, c) = (get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize));
        let f = cross(sub(b, a), sub(c, a));
        for &v in t {
            n[v as usize] = add(n[v as usize], f);
        }
    }
    n.iter().map(|&x| normalize(x)).collect()
}

/// two unit directions across `n`
fn frame(n: V3) -> (V3, V3) {
    let r = if n[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] };
    let t1 = normalize(cross(n, r));
    (t1, cross(n, t1))
}

/// `k` directions spread evenly over those within `cap` degrees of +z (uncover.py's cap_dirs: a Fibonacci spiral),
/// in the frame's (t1, t2, n) components
pub fn cap_dirs(k: usize, cap_deg: f32) -> Vec<V3> {
    let c = cap_deg.to_radians().cos();
    let golden = std::f32::consts::PI * (3.0 - 5f32.sqrt());
    (0..k)
        .map(|i| {
            let z = 1.0 - (i as f32 + 0.5) / k as f32 * (1.0 - c);
            let r = (1.0 - z * z).max(0.0).sqrt();
            let t = (i as f32 + 0.5) * golden;
            [r * t.cos(), r * t.sin(), z]
        })
        .collect()
}

/// §7.8's directions: straight out, then `rays − 1` at `cone` degrees evenly round it
fn cone_dirs(rays: u32, cone_deg: f32) -> Vec<V3> {
    let (s, c) = cone_deg.to_radians().sin_cos();
    let mut d = vec![[0.0, 0.0, 1.0]];
    let k = rays.saturating_sub(1).max(1) as f32;
    for i in 1..rays.max(1) {
        let a = std::f32::consts::TAU * (i - 1) as f32 / k;
        d.push([s * a.cos(), s * a.sin(), c]);
    }
    d
}

/// the distance from `p` to the segment ab
fn seg_d2(p: V3, a: V3, b: V3) -> f32 {
    let ab = sub(b, a);
    let l = len2(ab);
    let t = if l > 0.0 { (dot(sub(p, a), ab) / l).clamp(0.0, 1.0) } else { 0.0 };
    len2(sub(p, mad(a, ab, t)))
}

/// each vertex's distance over the mesh's edges from the nearest vertex not in `inside` (0 for those), up to `limit`
/// (infinity past it): Dijkstra from many sources
pub fn distance_from_outside(pos: &[f32], tris: &[[u32; 3]], inside: &[bool], limit: f32) -> Vec<f32> {
    let n = inside.len();
    let mut adj: Vec<Vec<u32>> = vec![Vec::new(); n];
    for t in tris {
        for (a, b) in [(t[0], t[1]), (t[1], t[2]), (t[2], t[0])] {
            adj[a as usize].push(b);
            adj[b as usize].push(a);
        }
    }
    let mut d = vec![f32::INFINITY; n];
    // a non-negative f32's bits order as the number does
    let mut heap = BinaryHeap::new();
    for v in 0..n {
        if !inside[v] {
            d[v] = 0.0;
            heap.push(Reverse((0u32, v as u32)));
        }
    }
    while let Some(Reverse((k, v))) = heap.pop() {
        let dv = f32::from_bits(k);
        if dv > d[v as usize] {
            continue;
        }
        let pv = get(pos, v as usize);
        for &u in &adj[v as usize] {
            let du = dv + len(sub(get(pos, u as usize), pv));
            if du < d[u as usize] && du <= limit {
                d[u as usize] = du;
                heap.push(Reverse((du.to_bits(), u)));
            }
        }
    }
    d
}

/// the base vertices `cloth` covers on `body` (steps 1–4), and what was done
pub fn coverage(body: &Body, cloth: &Cloth, p: &HideParams) -> (Vec<bool>, HideStats) {
    let n = body.pos.len() / 3;
    let nrm = normals(body.pos, body.tris);
    let mut st = HideStats::default();
    // 1. the hidden regions
    let mut hideable = vec![false; n];
    for (t, tr) in body.tris.iter().enumerate() {
        if p.regions >> body.region[t] & 1 == 1 {
            for &v in tr {
                hideable[v as usize] = true;
            }
        }
    }
    st.hideable = hideable.iter().filter(|&&h| h).count() as u32;
    // 2. §7.8's rays, or the skin through the cloth
    let segs: Vec<(V3, V3)> = cloth
        .loops
        .iter()
        .flat_map(|l| (0..l.len()).map(move |i| (l[i], l[(i + 1) % l.len()])))
        .map(|(a, b)| (get(cloth.pos, a as usize), get(cloth.pos, b as usize)))
        .collect();
    let lm2 = p.loop_margin * p.loop_margin;
    let dirs = cone_dirs(p.rays, p.cone_deg);
    let mut covered = vec![false; n];
    let mut poked = vec![false; n];
    // the gap to the cloth straight out from each covered vertex
    let mut gap = vec![0.0f32; n];
    for v in 0..n {
        if !hideable[v] {
            continue;
        }
        let (x, nv) = (get(body.pos, v), nrm[v]);
        let (t1, t2) = frame(nv);
        let o = mad(x, nv, LIFT);
        let hit = dirs.iter().all(|d| {
            let dw = add(add(scale(t1, d[0]), scale(t2, d[1])), scale(nv, d[2]));
            cloth.bvh.ray(o, dw, p.d_max, |_, _| true).is_some_and(|h| {
                let q = mad(o, dw, h.t);
                segs.iter().all(|&(a, b)| seg_d2(q, a, b) > lm2)
            })
        });
        if hit {
            covered[v] = true;
            gap[v] = cloth.bvh.ray(o, nv, p.d_max, |_, _| true).map_or(p.d_max, |h| h.t + LIFT);
            st.hit += 1;
            continue;
        }
        // the skin through the cloth: the cloth within POKE behind it, or half the body's thickness there
        let back = scale(nv, -1.0);
        let thick = body.bvh.ray(mad(x, back, OWN_FROM), back, 2.0 * POKE, |_, _| true).map_or(f32::INFINITY, |h| h.t + OWN_FROM);
        if cloth.bvh.ray(x, back, POKE.min(0.5 * thick), |_, _| true).is_some() {
            covered[v] = true;
            poked[v] = true;
            st.poke += 1;
        }
    }
    // 3. the visibility test, within WINDOW of what step 2 leaves open
    let see = cap_dirs(SEE_RAYS, SEE_CAP_DEG);
    // a quarter of the directions first, spread over them all: what is seen is mostly found by them
    let order: Vec<usize> = (0..SEE_RAYS).step_by(4).chain((0..SEE_RAYS).filter(|i| i % 4 != 0)).collect();
    let near = distance_from_outside(body.pos, body.tris, &covered, WINDOW);
    let mut seen = vec![false; n];
    for v in 0..n {
        if !covered[v] || poked[v] || !near[v].is_finite() {
            continue;
        }
        st.tested += 1;
        let (x, nv) = (get(body.pos, v), nrm[v]);
        let (t1, t2) = frame(nv);
        let o = mad(x, nv, LIFT);
        let (mut out, mut stopped) = (0usize, 0usize);
        for &i in &order {
            let d = see[i];
            let dw = add(add(scale(t1, d[0]), scale(t2, d[1])), scale(nv, d[2]));
            let blocked = cloth.bvh.ray(o, dw, REACH, |_, _| true).is_some() || body.bvh.ray(o, dw, REACH, |_, t| t >= OWN_FROM).is_some();
            if blocked {
                stopped += 1;
                if stopped > SEE_RAYS - SEEN_BY {
                    break;
                }
            } else {
                out += 1;
                if out >= SEEN_BY {
                    seen[v] = true;
                    break;
                }
            }
        }
    }
    for v in 0..n {
        if seen[v] {
            covered[v] = false;
            st.seen += 1;
        }
    }
    // the slit: nearer what is open than the gap over it lets a view within the cap see
    let reach = p.slit_deg.to_radians().tan();
    let open = distance_from_outside(body.pos, body.tris, &covered, WINDOW);
    for v in 0..n {
        if covered[v] && !poked[v] && open[v] < reach * gap[v] {
            covered[v] = false;
            st.slit += 1;
        }
    }
    // 4. the margin over the skin from what is left open (poked skin stays)
    let from = distance_from_outside(body.pos, body.tris, &covered, p.margin);
    for v in 0..n {
        if covered[v] && !poked[v] && from[v] <= p.margin {
            covered[v] = false;
            st.margin += 1;
        }
    }
    islands(body, &mut covered, &hideable, &seen, &segs);
    st.covered = covered.iter().filter(|&&c| c).count() as u32;
    st.triangles = body.tris.iter().enumerate().filter(|(t, tr)| p.regions >> body.region[*t] & 1 == 1 && tr.iter().all(|&v| covered[v as usize])).count() as u32;
    (covered, st)
}

/// the largest patch of skin `islands` takes (vertices)
const ISLAND: usize = 120;
/// a patch nearer an opening than this stays drawn (m)
const ISLAND_OFF: f32 = 0.04;

/// 5. skin left open though all round it is covered, no view found out of it and no opening near it: the crease of an
/// armpit, where the body's own arm stops §7.8's rays short of the cloth. It came through the sleeve's seam as the arm
/// went up (20 Dec 2026)
fn islands(body: &Body, covered: &mut [bool], hideable: &[bool], seen: &[bool], segs: &[(V3, V3)]) {
    let n = covered.len();
    let mut next = vec![Vec::new(); n];
    for t in body.tris {
        for k in 0..3 {
            let (a, b) = (t[k], t[(k + 1) % 3]);
            if !covered[a as usize] && !covered[b as usize] {
                next[a as usize].push(b);
                next[b as usize].push(a);
            }
        }
    }
    let mut done = vec![false; n];
    for s in 0..n {
        if covered[s] || done[s] || next[s].is_empty() && !hideable[s] {
            continue;
        }
        done[s] = true;
        let mut patch = vec![s];
        let mut i = 0;
        while i < patch.len() {
            for &u in &next[patch[i]] {
                if !std::mem::replace(&mut done[u as usize], true) {
                    patch.push(u as usize);
                }
            }
            i += 1;
        }
        let off = |v: usize| segs.iter().all(|&(a, b)| seg_d2(get(body.pos, v), a, b) > ISLAND_OFF * ISLAND_OFF);
        if patch.len() <= ISLAND && patch.iter().all(|&v| hideable[v] && !seen[v] && off(v)) {
            for v in patch {
                covered[v] = true;
            }
        }
    }
}

/// bits as words: 32 a word, the lowest bit first
pub fn pack(bits: &[bool]) -> Vec<u32> {
    let mut w = vec![0u32; bits.len().div_ceil(32)];
    for (i, &b) in bits.iter().enumerate() {
        if b {
            w[i / 32] |= 1 << (i % 32);
        }
    }
    w
}

/// bit `i` of a packed set
#[inline]
pub fn bit(w: &[u32], i: usize) -> bool {
    w.get(i / 32).is_some_and(|x| x >> (i % 32) & 1 == 1)
}

/// the triangles (corners as base vertices, `base_of` mapping a mesh vertex to its base vertex, none for a face
/// part's) hidden by `covered` (packed, a bit a base vertex): each one whose three corners are covered
pub fn triangle_mask(index: &[u32], base_of: impl Fn(u32) -> Option<u32>, covered: &[u32]) -> Vec<u32> {
    let nt = index.len() / 3;
    let mut w = vec![0u32; nt.div_ceil(32)];
    for t in 0..nt {
        let all = index[3 * t..3 * t + 3].iter().all(|&v| base_of(v).is_some_and(|b| bit(covered, b as usize)));
        if all {
            w[t / 32] |= 1 << (t % 32);
        }
    }
    w
}

/// an index list with the triangles `hidden` marks removed (the street's pack-time removal, F3)
pub fn strip(index: &[u32], hidden: &[u32]) -> Vec<u32> {
    index.chunks_exact(3).enumerate().filter(|(t, _)| !bit(hidden, *t)).flat_map(|(_, c)| c.iter().copied()).collect()
}

/// the vertex records (F3, the main character's and the close people's: hero.ts's): per base vertex, a bit a worn
/// garment that covers it (`masks`: each garment's packed coverage, at most 32), so an edit that takes a garment off
/// draws its skin again
pub fn records(masks: &[&[u32]], n: usize) -> Vec<u32> {
    (0..n).map(|v| masks.iter().enumerate().take(32).fold(0u32, |r, (g, m)| if bit(m, v) { r | 1 << g } else { r })).collect()
}

#[cfg(test)]
mod tests;
