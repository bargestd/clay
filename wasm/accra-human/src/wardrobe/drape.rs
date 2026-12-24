//! Bespoke D6 (ADR-0034): the drape, at tool time. A hang's cloth (a skirt, a dress's skirt) skinned into a pose stands
//! where its weights put it: in a squat its front rotated up with the thighs into a flap over the knees, in a stride its
//! panels where the thighs' blend puts them. The drape lets it fall: an XPBD solver in small steps (Macklin et al.,
//! "Small steps in physics simulation", 2019: many substeps, one pass of the constraints each) from the skinned cloth
//! under gravity, against the posed body. Nothing is simulated in the game (W8, I7 stand): the drape's result less the
//! skinned cloth, recorded at each sampled pose and fitted to the keys the poses drive, is kept as the garment's own
//! correctives (WardrobeGarment::drape_step, drape_record and drape_fit; ADR-0030's push then clears what is left), so
//! the full rig's skinning draws it.
//!
//! The constraints, in the order each substep projects them:
//!
//! 1. **stretch**: every edge of the cloth at its length in the street rest, hard;
//! 2. **bending**: the two far corners of each pair of triangles on an edge at their distance at rest, soft
//!    (BEND_COMPLIANCE), so the cloth folds;
//! 3. **the two layers**: each vertex and the other layer's vertices within LAYER of it at rest (the cloth's inner
//!    surface under its outer one), at their distance, hard;
//! 4. **tethers**: each free vertex no further from its nearest pinned one than at rest (long-range attachments,
//!    Kim et al. 2012), so the cloth hangs from its support and never sags past its length;
//! 5. **the skinned place**: each free vertex within its `max` of where the skinning put it (from its height over the
//!    body at rest: the cloth's ease, never painted);
//! 6. **the body**: each free vertex CLEAR off the plane of its nearest skin point (found once a frame), last, so the
//!    cloth ends outside.
//!
//! The pinned vertices (the support: a skirt's waist, a dress's bodice) stay where the skinning put them.

use super::geom::laplacian::Adjacency;
use super::geom::vec::*;

/// the cloth kept off the skin (m)
pub const CLEAR: f32 = 0.004;
/// the bending's compliance (XPBD α, m/N with unit masses): soft, so the cloth folds
pub const BEND_COMPLIANCE: f32 = 2e-5;
/// the two layers tied within this of each other at rest (m: the cloth's thickness and a margin)
pub const LAYER: f32 = 0.004;
/// a free vertex's reach from its skinned place (P5.3: from the block's ease): this times its height over the body at
/// rest (what the ease and the flare stood it off by), and at least MAX_MIN (m)
pub const MAX_PER_HEIGHT: f32 = 3.0;
pub const MAX_MIN: f32 = 0.03;
/// the rest drape's strain limit lets a link stretch this share before it holds (at none, each substep's pull back
/// toward the pins ratcheted the cloth up the body, a tee 3 cm up its back)
pub const LIMIT_SLACK: f32 = 0.01;
/// the run: frames of 1/60 s, substeps a frame, gravity (m/s²) and the velocity kept each substep
pub const FRAMES: u32 = 48;
pub const SUBSTEPS: u32 = 8;
pub const GRAVITY: f32 = 9.81;
pub const DAMPING: f32 = 0.02;
/// the body's nearest point is sought this far from each vertex, once a frame (m)
pub const REACH: f32 = 0.06;
/// the fastest the cloth moves (m/s): a third of REACH a frame, so no point passes through a thigh between two looks
pub const SPEED: f32 = REACH * 60.0 / 3.0;
/// the velocity a point touching the body keeps along it each substep (friction: the cloth stays on a lap)
pub const FRICTION: f32 = 0.6;
/// cloth on skin: friction's coefficients, static and kinetic, held against the push out of the body each substep
pub const MU_STATIC: f32 = 0.8;
pub const MU_KINETIC: f32 = 0.5;
/// a free vertex rides its skinned place's move in full within RIDE of it, and not at all past twice that (m): cloth
/// that has fallen from its place (a hem hanging from a raised knee) isn't carried through the leg with it
pub const RIDE: f32 = 0.03;

/// a cloth to drape: its constraints at rest
#[derive(Clone, Debug, Default)]
pub struct Drape {
    pub n: usize,
    /// stretch and the layers' ties: (a, b, length)
    pub links: Vec<(u32, u32, f32)>,
    /// bending: (a, b, length)
    pub bends: Vec<(u32, u32, f32)>,
    /// each vertex's tether: its nearest pinned vertex and the length (u32::MAX: none)
    pub tether: Vec<(u32, f32)>,
    pub pinned: Vec<bool>,
    pub max: Vec<f32>,
    /// the stretch's passes a substep (1 the hang's drape; the rest drape's more, ADR-0036: its cloth hangs from its
    /// pins alone, and a chain of links a pass each let a shirt's front sag into a shelf under the chest)
    pub stretch_passes: u32,
    /// the rest drape's strain limit (ADR-0036): each link (the end nearer the pins along the cloth, the far end, its
    /// length) in order of the far end's distance, the far end alone brought back to the length when it is longer, one
    /// sweep a substep out from the pins (as hair's follow-the-leader): no link stretches, a link may shorten (a fold).
    /// Four passes alone let a tee sag 13 mm off its shoulders. Empty: none (the hang's drape)
    pub limit: Vec<(u32, u32, f32)>,
    /// the bending's compliance (BEND_COMPLIANCE, but where a one-time drape asks for a softer or a stiffer cloth)
    pub bend: f32,
}

impl Drape {
    /// the constraints from the cloth at rest (`rest`, its triangles and adjacency), its pinned vertices, and each
    /// vertex's height over the body at rest (m)
    pub fn new(rest: &[f32], tris: &[[u32; 3]], adj: &Adjacency, pinned: Vec<bool>, height: &[f32]) -> Drape {
        Drape::with_flat(rest, tris, adj, pinned, height, 0.0)
    }

    /// as `new`, each bend across a level edge `flat` of the way from the cloth's as made to its length laid flat (the
    /// two triangles unfolded about their edge; less as the edge is less level, none across an upright one): 0 the
    /// made shape's bending, 1 a cloth whose columns hang straight (Bespoke's rest drape, ADR-0036: the cloth bridges
    /// the body's hollows going down and falls from what holds it up)
    pub fn with_flat(rest: &[f32], tris: &[[u32; 3]], adj: &Adjacency, pinned: Vec<bool>, height: &[f32], flat: f32) -> Drape {
        let n = rest.len() / 3;
        let mut links = Vec::new();
        let mut seen = std::collections::BTreeMap::new();
        for (ti, t) in tris.iter().enumerate() {
            for k in 0..3 {
                let (a, b) = (t[k].min(t[(k + 1) % 3]), t[k].max(t[(k + 1) % 3]));
                seen.entry((a, b)).or_insert_with(Vec::new).push((ti, t[(k + 2) % 3]));
            }
        }
        let mut bends = Vec::new();
        for (&(a, b), opp) in &seen {
            let l = len(sub(get(rest, a as usize), get(rest, b as usize)));
            if l > 1e-6 {
                links.push((a, b, l));
            }
            if opp.len() == 2 {
                let (c, d) = (opp[0].1, opp[1].1);
                let mut l = len(sub(get(rest, c as usize), get(rest, d as usize)));
                if flat > 0.0 && c != d {
                    // c and d unfolded about the edge ab: each its distance along ab and its height off it
                    let (pa, pb) = (get(rest, a as usize), get(rest, b as usize));
                    let e = sub(pb, pa);
                    let el = len(e);
                    if el > 1e-9 {
                        let u = scale(e, 1.0 / el);
                        let along = |q: V3| { let w = sub(q, pa); let t = dot(w, u); (t, len(sub(w, scale(u, t)))) };
                        let ((tc, hc), (td, hd)) = (along(get(rest, c as usize)), along(get(rest, d as usize)));
                        let lf = ((tc - td) * (tc - td) + (hc + hd) * (hc + hd)).sqrt();
                        // (laid flat across a level edge alone, by how level it is: the columns down the cloth hang
                        // straight and the rings round it keep their shape. Flat every way, a tee's rings flattened, its
                        // back's middle pulled 3 cm into the small of the back)
                        l += flat * (1.0 - u[1] * u[1]) * (lf - l);
                    }
                }
                if c != d && l > 1e-6 {
                    bends.push((c, d, l));
                }
            }
        }
        // the layers: vertices within LAYER of each other that share no edge (a grid of LAYER cells)
        let cell = |p: V3| [(p[0] / LAYER).floor() as i32, (p[1] / LAYER).floor() as i32, (p[2] / LAYER).floor() as i32];
        let mut grid: std::collections::BTreeMap<[i32; 3], Vec<u32>> = std::collections::BTreeMap::new();
        for v in 0..n {
            grid.entry(cell(get(rest, v))).or_default().push(v as u32);
        }
        for v in 0..n {
            let p = get(rest, v);
            let c = cell(p);
            for dx in -1..=1 {
                for dy in -1..=1 {
                    for dz in -1..=1 {
                        let Some(us) = grid.get(&[c[0] + dx, c[1] + dy, c[2] + dz]) else { continue };
                        for &u in us {
                            if u as usize <= v || adj.neighbours(v).contains(&u) {
                                continue;
                            }
                            let l = len(sub(get(rest, u as usize), p));
                            if l < LAYER && l > 1e-6 {
                                links.push((v as u32, u, l));
                            }
                        }
                    }
                }
            }
        }
        // the tethers: each free vertex's nearest pinned one at rest
        let pins: Vec<usize> = (0..n).filter(|&v| pinned[v]).collect();
        let tether = (0..n)
            .map(|v| {
                if pinned[v] || pins.is_empty() {
                    return (u32::MAX, 0.0);
                }
                let p = get(rest, v);
                let mut best = (u32::MAX, f32::INFINITY);
                for &u in &pins {
                    let d = len(sub(get(rest, u), p));
                    if d < best.1 {
                        best = (u as u32, d);
                    }
                }
                best
            })
            .collect();
        let max = (0..n).map(|v| (MAX_PER_HEIGHT * height.get(v).copied().unwrap_or(0.0)).max(MAX_MIN)).collect();
        Drape { n, links, bends, tether, pinned, max, stretch_passes: 1, limit: Vec::new(), bend: BEND_COMPLIANCE }
    }

    /// each free vertex's tether measured along the cloth (its nearest pinned vertex by the edges' lengths at rest,
    /// Dijkstra's from every pin at once), not straight: the rest drape's (ADR-0036). Tied straight to a top's neckline,
    /// the cloth over the small of the back swung under it as a pendulum, 3 cm into the hollow
    pub fn tether_along(&mut self, rest: &[f32], adj: &Adjacency) {
        use std::cmp::Ordering;
        #[derive(PartialEq)]
        struct Q(f32, usize);
        impl Eq for Q {}
        impl PartialOrd for Q {
            fn partial_cmp(&self, o: &Self) -> Option<Ordering> { Some(self.cmp(o)) }
        }
        impl Ord for Q {
            fn cmp(&self, o: &Self) -> Ordering { o.0.partial_cmp(&self.0).unwrap_or(Ordering::Equal).then(o.1.cmp(&self.1)) }
        }
        let n = self.n;
        let mut dist = vec![f32::INFINITY; n];
        let mut from = vec![u32::MAX; n];
        let mut heap = std::collections::BinaryHeap::new();
        for v in 0..n {
            if self.pinned[v] {
                dist[v] = 0.0;
                from[v] = v as u32;
                heap.push(Q(0.0, v));
            }
        }
        while let Some(Q(d, v)) = heap.pop() {
            if d > dist[v] {
                continue;
            }
            for &u in adj.neighbours(v) {
                let u = u as usize;
                let nd = d + len(sub(get(rest, u), get(rest, v)));
                if nd < dist[u] {
                    dist[u] = nd;
                    from[u] = from[v];
                    heap.push(Q(nd, u));
                }
            }
        }
        for v in 0..n {
            self.tether[v] = if self.pinned[v] || from[v] == u32::MAX { (u32::MAX, 0.0) } else { (from[v], dist[v]) };
        }
        // the strain limit's links, the stretch's own (not the layers'), nearer end first, by the far end's distance
        let mut lim: Vec<(f32, u32, u32, f32)> = Vec::new();
        for v in 0..n {
            for &u in adj.neighbours(v) {
                let u = u as usize;
                if dist[u] < dist[v] && dist[v].is_finite() && !self.pinned[v] {
                    lim.push((dist[v], u as u32, v as u32, len(sub(get(rest, u), get(rest, v)))));
                }
            }
        }
        lim.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(Ordering::Equal).then(a.2.cmp(&b.2)).then(a.1.cmp(&b.1)));
        self.limit = lim.into_iter().map(|(_, a, b, l)| (a, b, l)).collect();
    }

    /// a run begun at the skinned cloth `guide` (at rest, or the pose's own)
    pub fn begin(&self, guide: &[f32]) -> Run {
        Run { x: guide.to_vec(), vel: vec![0.0; guide.len()], guide: guide.to_vec(), touch: vec![false; guide.len() / 3] }
    }

    /// the cloth draped from `start` (the skinned cloth in the pose) into `x`, in one go (FRAMES frames)
    pub fn solve(&self, start: &[f32], near: impl Fn(usize, V3) -> Option<(V3, V3)>, x: &mut Vec<f32>) {
        self.solve_frames(start, near, FRAMES, x);
    }

    /// as `solve`, for `frames` frames
    pub fn solve_frames(&self, start: &[f32], near: impl Fn(usize, V3) -> Option<(V3, V3)>, frames: u32, x: &mut Vec<f32>) {
        let mut r = self.begin(start);
        self.step(&mut r, start, near, frames);
        *x = r.x;
    }

    /// the run carried to the next skinned cloth `guide`, then `frames` frames of the solve against the body: `near(v, p)`
    /// the body's nearest skin point and its outward normal within REACH, or None. Each free vertex near its skinned
    /// place is first moved as that place moved since the last step (the cloth rides the body as the skinning carries
    /// it, and falls only from there), less as it lies further from it (RIDE); the pinned ones are put at theirs
    pub fn step(&self, run: &mut Run, guide: &[f32], near: impl Fn(usize, V3) -> Option<(V3, V3)>, frames: u32) {
        let n = self.n;
        let x = &mut run.x;
        if run.touch.len() != n {
            run.touch = vec![false; n];
        }
        for v in 0..n {
            let off = len(sub(get(x, v), get(&run.guide, v)));
            let ride = if run.touch[v] { 1.0 } else { ((2.0 * RIDE - off) / RIDE).clamp(0.0, 1.0) };
            for i in 0..3 {
                let j = 3 * v + i;
                x[j] = if self.pinned[v] { guide[j] } else { x[j] + ride * (guide[j] - run.guide[j]) };
            }
        }
        run.guide.copy_from_slice(guide);
        let vel = &mut run.vel;
        let touched = &mut run.touch;
        let mut prev = x.clone();
        let mut lam_b = vec![0.0f32; self.bends.len()];
        let mut plane: Vec<Option<(V3, V3)>> = vec![None; n];
        let mut touch = vec![false; n];
        let h = 1.0 / (60.0 * SUBSTEPS as f32);
        let inv = |v: u32| if self.pinned[v as usize] { 0.0 } else { 1.0 };
        for _ in 0..frames {
            for v in 0..n {
                plane[v] = if self.pinned[v] { None } else { near(v, get(x, v)) };
            }
            for _ in 0..SUBSTEPS {
                for v in 0..n {
                    if self.pinned[v] {
                        continue;
                    }
                    vel[3 * v + 1] -= GRAVITY * h;
                    for i in 0..3 {
                        prev[3 * v + i] = x[3 * v + i];
                        x[3 * v + i] += vel[3 * v + i] * h;
                    }
                }
                lam_b.iter_mut().for_each(|l| *l = 0.0);
                // 1, 3: stretch and the layers, hard
                for &(a, b, l) in self.links.iter().cycle().take(self.links.len() * self.stretch_passes.max(1) as usize) {
                    let (wa, wb) = (inv(a), inv(b));
                    if wa + wb == 0.0 {
                        continue;
                    }
                    let d = sub(get(x, a as usize), get(x, b as usize));
                    let dl = len(d);
                    if dl < 1e-9 {
                        continue;
                    }
                    let c = dl - l;
                    let g = scale(d, 1.0 / dl);
                    let k = c / (wa + wb);
                    let t = sub(get(x, a as usize), scale(g, wa * k));
                    set(x, a as usize, t);
                    let t = add(get(x, b as usize), scale(g, wb * k));
                    set(x, b as usize, t);
                }
                // 1b: the strain limit, out from the pins (the rest drape's)
                for &(a, b, l) in &self.limit {
                    let d = sub(get(x, b as usize), get(x, a as usize));
                    let dl = len(d);
                    let lm = l * (1.0 + LIMIT_SLACK);
                    if dl > lm {
                        let t = add(get(x, a as usize), scale(d, lm / dl));
                        set(x, b as usize, t);
                    }
                }
                // 2: bending, soft
                let at = self.bend / (h * h);
                for (i, &(a, b, l)) in self.bends.iter().enumerate() {
                    let (wa, wb) = (inv(a), inv(b));
                    if wa + wb == 0.0 {
                        continue;
                    }
                    let d = sub(get(x, a as usize), get(x, b as usize));
                    let dl = len(d);
                    if dl < 1e-9 {
                        continue;
                    }
                    let c = dl - l;
                    let dlam = (-c - at * lam_b[i]) / (wa + wb + at);
                    lam_b[i] += dlam;
                    let g = scale(d, 1.0 / dl);
                    let t = add(get(x, a as usize), scale(g, wa * dlam));
                    set(x, a as usize, t);
                    let t = sub(get(x, b as usize), scale(g, wb * dlam));
                    set(x, b as usize, t);
                }
                for v in 0..n {
                    if self.pinned[v] {
                        continue;
                    }
                    // 4: the tether
                    let (u, l) = self.tether[v];
                    if u != u32::MAX {
                        let d = sub(get(x, v), get(x, u as usize));
                        let dl = len(d);
                        if dl > l {
                            let t = add(get(x, u as usize), scale(d, l / dl));
                            set(x, v, t);
                        }
                    }
                    // 5: the skinned place
                    let s = get(guide, v);
                    let d = sub(get(x, v), s);
                    let dl = len(d);
                    if dl > self.max[v] {
                        set(x, v, add(s, scale(d, self.max[v] / dl)));
                    }
                    // 6: the body
                    touch[v] = false;
                    if let Some((q, nn)) = plane[v] {
                        let e = dot(sub(get(x, v), q), nn);
                        if e < CLEAR {
                            // pushed out, and its move along the skin this substep held back by friction: all of it
                            // within MU_STATIC of the push, else MU_KINETIC of the push (Macklin et al. 2014)
                            let depth = CLEAR - e;
                            let mut t = add(get(x, v), scale(nn, depth));
                            let mv = sub(t, get(&prev, v));
                            let tan = sub(mv, scale(nn, dot(mv, nn)));
                            let tl = len(tan);
                            if tl > 0.0 {
                                let f = if tl < MU_STATIC * depth { 1.0 } else { (MU_KINETIC * depth / tl).min(1.0) };
                                t = sub(t, scale(tan, f));
                            }
                            set(x, v, t);
                            touch[v] = true;
                        }
                    }
                }
                for v in 0..n {
                    if self.pinned[v] {
                        continue;
                    }
                    let keep = (1.0 - DAMPING) * if touch[v] { FRICTION } else { 1.0 };
                    let mut u = [0.0f32; 3];
                    for i in 0..3 {
                        u[i] = (x[3 * v + i] - prev[3 * v + i]) / h * keep;
                    }
                    let sp = len(u);
                    if sp > SPEED {
                        u = scale(u, SPEED / sp);
                    }
                    vel[3 * v..3 * v + 3].copy_from_slice(&u);
                    touched[v] = touch[v];
                }
            }
        }
    }
}

/// a drape under way: the cloth's place and velocity, and the skinned cloth it was last carried with
#[derive(Clone, Debug, Default)]
pub struct Run {
    pub x: Vec<f32>,
    pub vel: Vec<f32>,
    pub guide: Vec<f32>,
    /// each vertex touching the body at the last substep: it rides the next step's move in full (the skin carries what
    /// lies on it: a rising knee lifts the skirt's front, not slides out from under it)
    pub touch: Vec<bool>,
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a strip pinned at its top: (rest, triangles), w × h vertices `step` apart in the x–y plane, hanging from y = 0
    fn strip(w: usize, hgt: usize, step: f32) -> (Vec<f32>, Vec<[u32; 3]>) {
        let mut rest = Vec::new();
        for j in 0..hgt {
            for i in 0..w {
                rest.extend_from_slice(&[i as f32 * step, -(j as f32) * step, 0.0]);
            }
        }
        let mut tris = Vec::new();
        for j in 0..hgt - 1 {
            for i in 0..w - 1 {
                let a = (j * w + i) as u32;
                tris.push([a, a + 1, a + w as u32 + 1]);
                tris.push([a, a + w as u32 + 1, a + w as u32]);
            }
        }
        (rest, tris)
    }

    #[test]
    fn a_strip_turned_up_falls_back_and_keeps_its_length() {
        let (rest, tris) = strip(4, 12, 0.03);
        let n = rest.len() / 3;
        let adj = Adjacency::of(n, &tris);
        let pinned: Vec<bool> = (0..n).map(|v| v < 4).collect();
        let d = Drape::new(&rest, &tris, &adj, pinned, &vec![0.2; n]);
        // turned up to stand straight out in front (as a squat turns a skirt's front up)
        let start: Vec<f32> = (0..n).flat_map(|v| { let p = get(&rest, v); [p[0], 0.0, -p[1]] }).collect();
        let mut x = Vec::new();
        d.solve(&start, |_, _| None, &mut x);
        let bottom = get(&x, n - 1);
        assert!(bottom[1] < -0.2, "the strip's foot fell to {:?}", bottom);
        for &(a, b, l) in &d.links {
            let now = len(sub(get(&x, a as usize), get(&x, b as usize)));
            assert!((now - l).abs() < 0.1 * l, "an edge of {l} came to {now}");
        }
    }

    #[test]
    fn a_flat_cloths_bends_are_its_length_laid_flat() {
        // a strip folded 90° along a row: laid flat, each bend across the fold is the straight strip's length; as made,
        // the folded one's
        let (rest, tris) = strip(4, 12, 0.03);
        let n = rest.len() / 3;
        // (along the sixth row, so every triangle keeps its shape: the fold an isometry)
        let fold = -(5 as f32) * 0.03;
        let bent: Vec<f32> = (0..n).flat_map(|v| { let p = get(&rest, v); if p[1] > fold - 1e-4 { [p[0], p[1], 0.0] } else { [p[0], fold, fold - p[1]] } }).collect();
        let adj = Adjacency::of(n, &tris);
        let pinned: Vec<bool> = (0..n).map(|v| v < 4).collect();
        let straight = Drape::with_flat(&rest, &tris, &adj, pinned.clone(), &vec![0.2; n], 0.0);
        let made = Drape::with_flat(&bent, &tris, &adj, pinned.clone(), &vec![0.2; n], 0.0);
        let flat = Drape::with_flat(&bent, &tris, &adj, pinned, &vec![0.2; n], 1.0);
        assert_eq!(straight.bends.len(), flat.bends.len());
        let (mut across, mut same) = (0, 0);
        for ((s, m), f) in straight.bends.iter().zip(&made.bends).zip(&flat.bends) {
            assert!((s.2 - f.2).abs() < 1e-5, "a flat bend of {} against the straight strip's {}", f.2, s.2);
            if (s.2 - m.2).abs() > 1e-3 { across += 1 } else { same += 1 }
        }
        assert!(across > 0 && same > 0, "{across} bends across the fold, {same} not");
    }

    #[test]
    fn the_cloth_ends_outside_the_body() {
        let (rest, tris) = strip(6, 10, 0.03);
        let n = rest.len() / 3;
        let adj = Adjacency::of(n, &tris);
        let pinned: Vec<bool> = (0..n).map(|v| v < 6).collect();
        let d = Drape::new(&rest, &tris, &adj, pinned, &vec![0.2; n]);
        // a ball under the strip's middle, the strip hanging through it
        let (c, r) = ([0.075f32, -0.2, 0.02], 0.06f32);
        let near = |_: usize, p: V3| {
            let d = sub(p, c);
            let l = len(d);
            if l - r > REACH || l < 1e-6 { return None; }
            let nn = scale(d, 1.0 / l);
            Some((add(c, scale(nn, r)), nn))
        };
        let mut x = Vec::new();
        d.solve(&rest, near, &mut x);
        for v in 6..n {
            assert!(len(sub(get(&x, v), c)) > r + 0.5 * CLEAR, "vertex {v} inside the ball");
        }
    }
}
