//! The binding (C1; PROMPT §7.1–7.2), on the smooth surface S of C2.
//!
//! Each vertex of S is bound to K = `anchors` cage triangles, each with its closest point's barycentrics and the
//! vertex's offset in the triangle's frame (§7.1), blended by §7.2's Gaussian weights (σ and the radius r from the fit
//! template). The candidates are region-consistent and geodesically consistent:
//!
//! 1. **The vertex's region.** Its closest cage triangle among the category's regions gives a region label, and two
//!    passes of a majority vote over the garment's one-ring smooth the labels, so a lone vertex whose closest
//!    triangle is across a gap (a sleeve's inside against the torso) takes its neighbours' region.
//! 2. **The candidates.** From t0, the closest triangle of that region, a walk across the cage's edges (Dijkstra on
//!    the centroids, out to 2r) reaches only the triangles of that region and of the regions linked to it along the
//!    body's chains (torso to upper arm to forearm to hand, torso to thigh to shin to foot to toes, torso to neck to
//!    face and scalp), never the other side's: a left leg's vertex near the crotch can't anchor on the right thigh.
//! 3. **The anchors.** The K nearest, ties by triangle id, among those whose excess over the nearest,
//!    e = d² − d0², is within r² (e is about the square of the sideways distance from the vertex's foot on the cage, so
//!    a loose garment far off the body still gets K anchors). A vertex with fewer than K pads with its nearest at
//!    weight 0, so every vertex has K anchors, as HGLD stores them.
//! 4. **The weights.** §7.2's w_k ∝ exp(−d_k²/σ²) is exp(−e_k/σ²) up to a factor; each is lowered by the value at
//!    the cut, e_cut = the (K+1)-th candidate's excess or r², whichever is less: w_k ∝ exp(−e_k/σ²) − exp(−e_cut/σ²).
//!    An anchor's weight is then 0 just as it leaves the K nearest or the radius, so two neighbouring vertices whose
//!    anchor sets differ still agree. Without it the first run of the Phase C check showed a noise of 1–2 mm between
//!    neighbours (strain over 0.25 on a fifth of a shirt's triangles on an average body); ADR-0019.
//! 5. **The midline band** (Bespoke Phase 4; a template's `midline`, the skin-tight one's alone). Within the band's
//!    half-width of the body's midline, cloth that stands off the cage behind it or in front (a brief's bridge over the
//!    cleft, booty shorts' front between the thighs) is bound to both sides at once: the anchors of the band's two
//!    edges at its height and depth, blended by where it is across, so the stretch when the two sides part (a heavy
//!    body's buttocks, a thin body's thighs) is spread over the band and not left in the triangles on the line, where
//!    the cage, not a mirror there, had bound the cloth to one side or the other a point at a time. The band narrows to
//!    nothing as the cloth comes to lie on the cage, or stands off below (the crotch), its strength smoothed over the
//!    cloth; a vertex outside it is bound exactly as before.

use std::cmp::Reverse;
use std::collections::BinaryHeap;

use super::super::body::{Cage, REGIONS};
use super::super::format::Binding;
use super::super::geom::bvh::Bvh;
use super::super::geom::vec::*;
use super::surface::Surface;
use super::{detail, Bound, CageAt, CageTopo, Garment, Probe, BULGE};

/// the body's chains: regions a vertex's anchors may span (body::REGIONS indices)
const LINKS: [(usize, usize); 18] = [
    (0, 1), (0, 2), (1, 2), (2, 3), // scalp, face, neck, torso
    (3, 4), (4, 6), (6, 8), // torso, upper arm, forearm, hand (left)
    (3, 5), (5, 7), (7, 9), // the right
    (3, 10), (10, 12), (12, 14), (14, 16), // torso, thigh, shin, foot, toes (left)
    (3, 11), (11, 13), (13, 15), (15, 17), // the right
];

/// for each region, the regions linked to it (itself included), a bit a region
pub const LINKED: [u32; REGIONS.len()] = linked();

const fn linked() -> [u32; REGIONS.len()] {
    let mut m = [0u32; REGIONS.len()];
    let mut i = 0;
    while i < REGIONS.len() {
        m[i] = 1 << i;
        i += 1;
    }
    let mut j = 0;
    while j < LINKS.len() {
        let (a, b) = LINKS[j];
        m[a] |= 1 << b;
        m[b] |= 1 << a;
        j += 1;
    }
    m
}

/// what the binding found (the import's report)
#[derive(Clone, Debug, Default, PartialEq)]
pub struct BindStats {
    /// vertices by how many real anchors they have (index 1..=K; 0 unused)
    pub anchors: Vec<u32>,
    /// the largest distance from a vertex of S to its nearest anchor
    pub nearest_max: f32,
    /// vertices whose region the vote changed
    pub relabelled: u32,
    /// vertices the push-out will ask the body about
    pub probed: u32,
}

/// C1 and C2: S and D, then S bound to the cage on the authoring body (`skin` refitted to the same body)
pub fn bind(g: &Garment, cage: &Cage, topo: &CageTopo, body: &[f32], skin: &Surface) -> (Bound, BindStats) {
    let (p, t) = (&g.params, &g.template);
    let k = p.anchors.clamp(1, 16);
    let n = g.vertices();
    let (s, d) = detail::split(&g.rest, &g.tris, &g.adj, &g.group, p.smooth_iterations, p.smooth_lambda, t.detail);
    let mut at = CageAt::default();
    at.compute(cage, topo, body, t.inflate);
    let bvh = Bvh::new(&at.pos, &topo.tris);
    let ct = topo.tris.len();
    let mut stats = BindStats { anchors: vec![0; k + 1], ..Default::default() };

    // 1. regions: the closest allowed triangle's, then the vote
    let mut region = vec![0u8; n];
    for (v, r) in region.iter_mut().enumerate() {
        let q = bvh.closest_where(get(&s, v), f32::INFINITY, |tr| g.regions >> topo.region[tr as usize] & 1 == 1).expect("the category's regions have triangles");
        *r = topo.region[q.tri as usize];
    }
    let first = region.clone();
    let mut prev = region.clone();
    for _ in 0..2 {
        prev.copy_from_slice(&region);
        for v in 0..n {
            let mut count = [0u16; REGIONS.len()];
            count[prev[v] as usize] += 1;
            for &u in g.adj.neighbours(v) {
                count[prev[u as usize] as usize] += 1;
            }
            let most = *count.iter().max().unwrap();
            if count[prev[v] as usize] < most {
                region[v] = count.iter().position(|&c| c == most).unwrap() as u8;
            }
        }
    }
    stats.relabelled = region.iter().zip(&first).filter(|(a, b)| a != b).count() as u32;

    // 2–3. per vertex, the walk and the anchors
    let links = LINKED;
    let centroid: Vec<V3> = topo.tris.iter().map(|tr| scale(add(add(get(&at.pos, tr[0] as usize), get(&at.pos, tr[1] as usize)), get(&at.pos, tr[2] as usize)), 1.0 / 3.0)).collect();
    let mut walk = Walk { r: t.radius, sigma2: t.sigma * t.sigma, k, stamp: vec![u32::MAX; ct], dist: vec![f32::INFINITY; ct], epoch: 0, heap: BinaryHeap::new(), cands: Vec::new() };
    let mut b = Binding { anchors: k, cage_tri: Vec::with_capacity(k * n), bary: Vec::with_capacity(2 * k * n), local_offset: Vec::with_capacity(3 * k * n), anchor_weight: Vec::with_capacity(k * n), detail: d };
    let mut height = vec![0.0f32; n];
    let mut picks: Vec<(u32, [f32; 3], f32)> = Vec::with_capacity(2 * k);
    let wm = t.midline;
    // (the midline band's strength, a vertex at a time, then smoothed over the cloth: where the cage under the crotch
    // parts at the midline the cloth's distance from it jumps between neighbours, and a band of a jumping width carried
    // a vertex on the line by both thighs and the one beside it by one. Strong where the cloth stands off the cage
    // behind it or in front, as a brief's bridge over the cleft and booty shorts' front between the thighs do; none
    // where it lies on it, or stands off below: under the crotch the thighs either side part on a thin body and the
    // cloth on the crotch between them doesn't)
    let mut band = vec![0.0f32; if wm > 0.0 { n } else { 0 }];
    if wm > 0.0 {
        let st = |x: f32, r: [f32; 2]| {
            let u = ((x - r[0]) / (r[1] - r[0])).clamp(0.0, 1.0);
            u * u * (3.0 - 2.0 * u)
        };
        for v in 0..n {
            if g.rest[3 * v].abs() >= wm {
                continue;
            }
            let pv = get(&s, v);
            let rv = region[v] as usize;
            picks.clear();
            let d0 = walk.anchors(&bvh, topo, &centroid, pv, rv, g.regions & links[rv], &mut picks).1.sqrt();
            // (which way it stands off: from its foot on the cage, the nearest anchor's point, to it. The cloth's own
            // normal won't do: a shell's inner layer faces the body)
            let q = at.point(topo, picks[0].0, picks[0].1[0], picks[0].1[1]);
            let dz = sub(pv, q)[2] / d0.max(1e-6);
            band[v] = st(d0, MIDLINE_OFF) * st(dz.abs(), MIDLINE_FACING);
        }
        let mut next = band.clone();
        for _ in 0..MIDLINE_SMOOTH {
            for v in 0..n {
                let nb = g.adj.neighbours(v);
                let sum: f32 = nb.iter().map(|&u| band[u as usize]).sum();
                next[v] = 0.5 * band[v] + 0.5 * sum / nb.len().max(1) as f32;
            }
            std::mem::swap(&mut band, &mut next);
        }
    }
    for v in 0..n {
        let pv = get(&s, v);
        let rv = region[v] as usize;
        let ok = g.regions & links[rv];
        picks.clear();
        let mut near;
        let xr = g.rest[3 * v];
        near = walk.anchors(&bvh, topo, &centroid, pv, rv, ok, &mut picks).1;
        // (the band's half-width: the template's times its strength)
        let wb = if wm > 0.0 { wm * band[v] } else { 0.0 };
        if wb > 0.0 && xr.abs() < wb {
            // 3b. the midline band: the anchors of the band's two edges at the vertex's height and depth (each edge's
            // region its closest allowed triangle's, as step 1 has it before the vote), blended by where it is across
            // (smoothstep), the (K+1)-th largest weight taken off all so the binding is continuous as one anchor gives
            // way to another and at the band's edges, where it is the vertex's own. Cloth that spans the midline off the
            // body, as a brief's bridge spans the buttocks, was bound to the nearer buttock alone, and its vertices
            // either side of the cleft were carried apart by the two, a centimetre each on a heavy body: the stretch
            // was all in the triangles on the line; booty shorts' front, standing off the mons between the thighs,
            // likewise on a thin body, whose thighs part
            // (across by the cloth's own x: the smooth surface's is drawn in where an opening curves, two centimetres
            // at a bikini's leg beside the crotch)
            picks.clear();
            let u = (xr + wb) / (2.0 * wb);
            let lam = u * u * (3.0 - 2.0 * u);
            let edge = |x: f32| {
                let q = [x, pv[1], pv[2]];
                let rq = topo.region[bvh.closest_where(q, f32::INFINITY, |tr| g.regions >> topo.region[tr as usize] & 1 == 1).expect("the category's regions have triangles").tri as usize] as usize;
                (q, rq, g.regions & links[rq])
            };
            let (q, rq, okq) = edge(-wb);
            let (n0, _) = walk.anchors(&bvh, topo, &centroid, q, rq, okq, &mut picks);
            for p in &mut picks[..n0] {
                p.2 *= 1.0 - lam;
            }
            let (q, rq, okq) = edge(wb);
            walk.anchors(&bvh, topo, &centroid, q, rq, okq, &mut picks);
            for p in &mut picks[n0..] {
                p.2 *= lam;
            }
            picks.sort_by(|x, y| y.2.total_cmp(&x.2).then(x.0.cmp(&y.0)));
            let cut = if picks.len() > k { picks[k].2 } else { 0.0 };
            picks.truncate(k);
            for p in picks.iter_mut() {
                p.2 = (p.2 - cut).max(0.0);
            }
            let sum: f32 = picks.iter().map(|p| p.2).sum();
            if sum > 0.0 {
                for p in picks.iter_mut() {
                    p.2 /= sum;
                }
            } else {
                picks.truncate(1);
                picks[0].2 = 1.0;
            }
            picks.retain(|p| p.2 > 0.0);
            near = picks.iter().map(|p| len2(sub(pv, at.point(topo, p.0, p.1[0], p.1[1])))).fold(f32::INFINITY, f32::min);
        }
        let real = picks.len();
        stats.anchors[picks.iter().filter(|p| p.2 > 0.0).count()] += 1;
        stats.nearest_max = stats.nearest_max.max(near.sqrt());
        let mut h = 0.0f32;
        for j in 0..k {
            let (tr, w, weight) = if j < real { picks[j] } else { (picks[0].0, picks[0].1, 0.0) };
            let q = at.point(topo, tr, w[0], w[1]);
            // the offset: its height along the cage's blended normal there, the rest in the triangle's plane (refit.rs)
            let f = &at.frames[tr as usize];
            let o = match at.smooth_at(topo, tr, w[0], w[1]) {
                Some(ns) => {
                    let dv = sub(pv, q);
                    let h = dot(dv, f.n) / dot(ns, f.n);
                    let tv = sub(dv, scale(ns, h));
                    [dot(tv, f.e1), dot(tv, f.e2), h]
                }
                None => f.encode(q, pv),
            };
            b.cage_tri.push(tr);
            b.bary.extend_from_slice(&[w[0], w[1]]);
            b.local_offset.extend_from_slice(&o);
            b.anchor_weight.push(weight);
            h += weight * o[2];
        }
        height[v] = h + b.detail[3 * v + 2] + t.inflate;
    }
    let mut probe = Vec::new();
    for (v, &h) in height.iter().enumerate() {
        // (a vertex bound to a region the push-out ignores isn't probed: the skin it is measured against stays whole, so
        // inside is still inside)
        if h < t.epsilon + BULGE && g.push_ignore >> region[v] & 1 == 0 {
            // its closest skin triangle of its regions (no reach: the authoring body's skin is always there)
            let q = skin.closest(get(&g.rest, v), f32::INFINITY, links[region[v] as usize]).expect("the skin has triangles in every region");
            probe.push(Probe { v: v as u32, start: q.tri });
        }
    }
    stats.probed = probe.len() as u32;
    let mut probe_of = vec![u32::MAX; n];
    for (i, pr) in probe.iter().enumerate() {
        probe_of[pr.v as usize] = i as u32;
    }
    let energy = detail::energy(&g.rest, &g.adj, p.smooth_iterations, p.smooth_lambda, &g.group, &mut Vec::new(), &mut Vec::new());
    let hang = super::super::layers::hanging(&b, topo, &at, &g.rest, skin, g.regions);
    (Bound { binding: b, region, ref_cage: super::interned(at), probe, probe_of, smooth: s, energy, hang }, stats)
}

/// the midline band's strength by how far the cloth stands off the cage (m), none at the first, all at the second;
/// and by how far it stands off behind or in front rather than below (|z| of the way from its foot on the cage)
const MIDLINE_OFF: [f32; 2] = [0.003, 0.008];
const MIDLINE_FACING: [f32; 2] = [0.3, 0.7];
/// the passes that smooth the band's strength over the cloth
const MIDLINE_SMOOTH: usize = 6;

/// steps 2–4 for one point: the walk's state, kept between points
struct Walk {
    r: f32,
    sigma2: f32,
    k: usize,
    stamp: Vec<u32>,
    dist: Vec<f32>,
    epoch: u32,
    heap: BinaryHeap<(Reverse<u32>, Reverse<u32>)>,
    cands: Vec<(f32, u32, [f32; 3])>,
}

impl Walk {
    /// the K anchors of point `pv` of region `rv` (`ok` its linked regions), pushed onto `out` as (triangle, its closest
    /// point's barycentrics, weight), the weights summing to 1; how many, and the nearest's squared distance
    #[allow(clippy::too_many_arguments)]
    fn anchors(&mut self, bvh: &Bvh, topo: &CageTopo, centroid: &[V3], pv: V3, rv: usize, ok: u32, out: &mut Vec<(u32, [f32; 3], f32)>) -> (usize, f32) {
        let (r, sigma2, k) = (self.r, self.sigma2, self.k);
        let reach = 2.0 * r;
        let t0 = bvh.closest_where(pv, f32::INFINITY, |tr| topo.region[tr as usize] as usize == rv).expect("a vertex's region is one of its own or its neighbours' closest").tri;
        self.epoch = self.epoch.wrapping_add(1);
        let e = self.epoch;
        self.cands.clear();
        self.heap.clear();
        self.stamp[t0 as usize] = e;
        self.dist[t0 as usize] = 0.0;
        self.heap.push((Reverse(0f32.to_bits()), Reverse(t0)));
        while let Some((Reverse(db), Reverse(tr))) = self.heap.pop() {
            let dt = f32::from_bits(db);
            if dt > self.dist[tr as usize] {
                continue;
            }
            let (a, bb, c) = bvh.corners(tr);
            let w = closest_bary(pv, a, bb, c);
            self.cands.push((len2(sub(pv, bary(a, bb, c, w))), tr, w));
            for &nb in &topo.across[tr as usize] {
                if nb == u32::MAX || ok >> topo.region[nb as usize] & 1 == 0 {
                    continue;
                }
                let dn = dt + len(sub(centroid[nb as usize], centroid[tr as usize]));
                if dn > reach {
                    continue;
                }
                if self.stamp[nb as usize] != e || dn < self.dist[nb as usize] {
                    self.stamp[nb as usize] = e;
                    self.dist[nb as usize] = dn;
                    self.heap.push((Reverse(dn.to_bits()), Reverse(nb)));
                }
            }
        }
        // (a triangle is settled once a point: a stale heap entry is skipped.) Each candidate's excess over the nearest,
        // e = d² − d0² (about the square of its sideways distance from the point's foot on the cage), within r²
        let cands = &mut self.cands;
        cands.sort_by(|x, y| x.0.total_cmp(&y.0).then(x.1.cmp(&y.1)));
        let d0 = cands[0].0;
        for c in cands.iter_mut() {
            c.0 -= d0;
        }
        let within = cands.iter().take_while(|c| c.0 <= r * r).count();
        let real = within.clamp(1, k);
        // the weights fall to 0 where an anchor leaves the K nearest or the radius: w = g(e) − g(e_cut), g(e) = exp(−e/σ²),
        // e_cut the next candidate's excess (or r²), so neighbouring vertices whose anchors differ still agree
        let e_cut = if within > k { cands[k].0.min(r * r) } else { r * r };
        let g_cut = (-e_cut / sigma2).exp();
        let mut wts = [0.0f32; 16];
        for j in 0..real {
            wts[j] = ((-cands[j].0 / sigma2).exp() - g_cut).max(0.0);
        }
        let mut wsum: f32 = wts[..real].iter().sum();
        if wsum <= 0.0 {
            // the nearest candidates tie at the cut: share equally among those at the nearest
            for j in 0..real {
                wts[j] = if cands[j].0 == 0.0 { 1.0 } else { 0.0 };
            }
            wsum = wts[..real].iter().sum();
        }
        // (all `real` of them, a weight of 0 kept in its slot as it was: the level's offset scale is the largest offset's)
        for j in 0..real {
            out.push((cands[j].1, cands[j].2, wts[j] / wsum));
        }
        (real, d0)
    }
}
