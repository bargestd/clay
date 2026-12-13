//! The fit (Phase C; PROMPT §7.1–7.5, §7.9; ADR-0019): a garment authored on its band's reference body, made to fit
//! any body of that band. The import binds it once; every fit after that is a refit, the push-out and the rigid
//! restore, all from the binding (format::Binding, what HGLD v1 holds).
//!
//!   bind      C1  §7.1–7.2: each vertex of the smoothed garment bound to the K nearest cage triangles of its region
//!   detail    C2  §7.3: the garment split into a smooth surface S (bound) and the detail D (in S's vertex frames)
//!   refit     C3  S′ from the new body's cage, then P′ = S′ + D in S′'s frames
//!   resolve   C4  §7.4: the push-out to ε, relaxed over the cage, at most `resolveRounds` rounds
//!   rigid     C5  §7.5: rigid groups back to their rest shape by Kabsch, blended over a falloff
//!   report    C6  §7.9: strain, penetration, rigidity and the detail's energy
//!   surface       the body's skin as the push-out and the report measure it: by region, with a tracked closest point
//!
//! A fit is refit → rigid → resolve, the order of `fit`. Everything is deterministic: fixed-order loops, no hash maps,
//! ties broken by index.

pub mod bind;
pub mod detail;
pub mod refit;
pub mod report;
pub mod resolve;
pub mod rigid;
pub mod surface;

use super::body::{Cage, REGIONS};
use super::format::{self, Binding, FitParams, RigidMode, Template};
use super::geom::frame::{area, Frame};
use super::geom::laplacian::Adjacency;
use super::geom::vec::*;

/// The skin's greatest height over the body cage, on every body measured (Phase A: 15.1 mm at most over the 34
/// bodies), with a margin. A garment vertex higher than this plus ε over the cage can't come within ε of the skin, so
/// the push-out never asks the body about it (the Phase B worklog's note on the budget).
pub const BULGE: f32 = 0.02;

/// A triangle whose smallest angle at rest is under this (degrees) is a sliver: a needle's strain is noise (one at
/// 0.01° on the test trousers' crotch seam "stretched" 3000-fold while the cloth round it did not).
pub const SLIVER_DEG: f32 = 5.0;

/// the distance over the cloth from an anchored group over which the push-out fades in (m)
pub const HOLD: f32 = 0.02;

/// a garment level, as the fit reads it
#[derive(Clone, Debug)]
pub struct Garment {
    /// the rest positions P, on the authoring body
    pub rest: Vec<f32>,
    pub tris: Vec<[u32; 3]>,
    pub adj: Adjacency,
    /// each vertex's rigid group (0: none)
    pub group: Vec<u8>,
    /// each rigid group's vertices, by group id (index 0 is empty)
    pub members: Vec<Vec<u32>>,
    /// each rigid group's mode, by group id
    pub mode: Vec<RigidMode>,
    /// each rigid group's shape on the body being fitted, by group id (Phase G: a brim scaled by the head, a sole along
    /// the foot); `Shape::Rest` the authored one
    pub shape: Vec<rigid::Shape>,
    /// each rigid group whether the push-out leaves it where the binding puts it (G3: a sole), by group id
    pub anchored: Vec<bool>,
    /// per vertex, how much of the push-out it is spared (1 on an anchored group, fading to 0 `HOLD` from it over the
    /// cloth: a shoe's welt stays on its sole); empty when nothing is anchored
    pub hold: Vec<f32>,
    /// the body regions (a bit a region) whose vertices the push-out does not hold off the skin (the category's
    /// pushIgnore: a vertex bound to one isn't probed)
    pub push_ignore: u32,
    /// the falloff (§7.5) around each rigid group: (vertex, group, blend), in vertex order
    pub falloff: Vec<(u32, u8, f32)>,
    /// opening-loop vertices
    pub pinned: Vec<bool>,
    /// triangles too thin for strain to mean anything (smallest angle under SLIVER_DEG at rest): the report leaves
    /// them out and counts them
    pub sliver: Vec<bool>,
    pub template: Template,
    /// the cage regions it binds to, a bit a region (body::REGIONS)
    pub regions: u32,
    pub params: FitParams,
    /// Bespoke D2 (ADR-0033): a hang's (its category's `hang`): the refit's passes of smoothing over its displacement
    /// where it stands off the cage; 0 for any other garment
    pub hang_passes: u32,
}

impl Garment {
    /// the anchored groups set (by group id), and the hold around them
    pub fn set_anchored(&mut self, groups: &[u8]) {
        for (id, a) in self.anchored.iter_mut().enumerate() {
            *a = groups.contains(&(id as u8));
        }
        let from: Vec<u32> = (0..self.vertices() as u32).filter(|&v| self.anchored.get(self.group[v as usize] as usize).copied().unwrap_or(false)).collect();
        self.hold = if from.is_empty() {
            Vec::new()
        } else {
            super::categories::sides::distances(&self.rest, &self.adj, &from, HOLD)
                .into_iter()
                .map(|d| {
                    let t = (1.0 - d / HOLD).clamp(0.0, 1.0);
                    t * t * (3.0 - 2.0 * t)
                })
                .collect()
        };
    }

    /// `group`: each vertex's rigid group (0 none); `scaled`: the ids of the rigidScaled groups; `pinned`: the
    /// opening loops' vertices; `binds`: the cage regions (the category's binds)
    #[allow(clippy::too_many_arguments)]
    pub fn new(rest: &[f32], tris: Vec<[u32; 3]>, group: Vec<u8>, scaled: &[u8], pinned: &[u32], template: Template, binds: &[String], params: FitParams) -> Result<Garment, String> {
        let n = rest.len() / 3;
        if rest.len() != 3 * n || group.len() != n {
            return Err(format!("garment: {} positions, {} rigid-group entries", rest.len(), group.len()));
        }
        if tris.iter().any(|t| t.iter().any(|&x| x as usize >= n)) {
            return Err("garment: a triangle's index is out of range".into());
        }
        let mut regions = 0u32;
        for r in binds {
            let i = REGIONS.iter().position(|x| x == r).ok_or_else(|| format!("garment: no cage region {r:?}"))?;
            regions |= 1 << i;
        }
        if regions == 0 {
            return Err("garment: it binds to no cage region".into());
        }
        let groups = group.iter().copied().max().unwrap_or(0) as usize;
        let mut members = vec![Vec::new(); groups + 1];
        for (v, &g) in group.iter().enumerate() {
            if g != 0 {
                members[g as usize].push(v as u32);
            }
        }
        let mode = (0..=groups).map(|g| if scaled.contains(&(g as u8)) { RigidMode::RigidScaled } else { RigidMode::Rigid }).collect();
        let mut pin = vec![false; n];
        for &v in pinned {
            *pin.get_mut(v as usize).ok_or("garment: an opening's vertex is out of range")? = true;
        }
        let adj = Adjacency::of(n, &tris);
        let falloff = rigid::falloff(&adj, &group, params.rigid_falloff_rings);
        let sliver = tris.iter().map(|t| smallest_angle(get(rest, t[0] as usize), get(rest, t[1] as usize), get(rest, t[2] as usize)) < SLIVER_DEG).collect();
        let shape = vec![rigid::Shape::Rest; groups + 1];
        let anchored = vec![false; groups + 1];
        Ok(Garment { rest: rest.to_vec(), tris, adj, group, members, mode, shape, anchored, hold: Vec::new(), push_ignore: 0, falloff, pinned: pin, sliver, template, regions, params, hang_passes: 0 })
    }

    pub fn vertices(&self) -> usize {
        self.rest.len() / 3
    }

    /// whether the template keeps the cloth's distance from the skin in proportion to the cage (`loose`, §7.1)
    pub fn scales_normal(&self) -> bool {
        self.template.scale_normal
    }
}

/// a triangle's smallest angle in degrees (0 for a degenerate one)
pub fn smallest_angle(a: V3, b: V3, c: V3) -> f32 {
    let p = [a, b, c];
    let mut m = 180.0f32;
    for i in 0..3 {
        let (u, w) = (sub(p[(i + 1) % 3], p[i]), sub(p[(i + 2) % 3], p[i]));
        let (lu, lw) = (len(u), len(w));
        if lu == 0.0 || lw == 0.0 {
            return 0.0;
        }
        m = m.min((dot(u, w) / (lu * lw)).clamp(-1.0, 1.0).acos().to_degrees());
    }
    m
}

/// a garment and its category's names, from the registry
pub fn garment_for(rest: &[f32], tris: Vec<[u32; 3]>, group: Vec<u8>, scaled: &[u8], pinned: &[u32], category: &str, template: &str) -> Result<Garment, String> {
    let reg = format::registry();
    let spec = reg.category(category).ok_or_else(|| format!("no category {category:?}"))?;
    let t = *reg.template(template).ok_or_else(|| format!("no fit template {template:?}"))?;
    let mut g = Garment::new(rest, tris, group, scaled, pinned, t, &spec.binds, reg.fit.clone())?;
    for r in &spec.push_ignore {
        g.push_ignore |= 1 << REGIONS.iter().position(|x| x == r).ok_or_else(|| format!("{category}: no body region {r:?} to ignore"))?;
    }
    if spec.hang {
        g.hang_passes = refit::hang_passes(&g);
    }
    Ok(g)
}

/// the body cage's topology, the same on every body: each triangle's neighbours across its edges, each vertex's
/// neighbours
#[derive(Clone, Debug)]
pub struct CageTopo {
    pub tris: Vec<[u32; 3]>,
    pub region: Vec<u8>,
    /// per triangle, the triangle across its edge k (corner k to k + 1), or u32::MAX
    pub across: Vec<[u32; 3]>,
    pub adj: Adjacency,
}

impl CageTopo {
    pub fn of(cage: &Cage) -> CageTopo {
        let tris = cage.tris.clone();
        let mut e: Vec<(u32, u32, u32, u8)> = Vec::with_capacity(tris.len() * 3);
        for (t, tr) in tris.iter().enumerate() {
            for k in 0..3 {
                let (a, b) = (tr[k], tr[(k + 1) % 3]);
                e.push((a.min(b), a.max(b), t as u32, k as u8));
            }
        }
        e.sort_unstable();
        let mut across = vec![[u32::MAX; 3]; tris.len()];
        let mut i = 0;
        while i < e.len() {
            let mut j = i + 1;
            while j < e.len() && (e[j].0, e[j].1) == (e[i].0, e[i].1) {
                j += 1;
            }
            if j - i == 2 {
                across[e[i].2 as usize][e[i].3 as usize] = e[i + 1].2;
                across[e[i + 1].2 as usize][e[i + 1].3 as usize] = e[i].2;
            }
            i = j;
        }
        let adj = Adjacency::of(cage.vertices(), &tris);
        CageTopo { tris, region: cage.region.clone(), across, adj }
    }
}

/// the body cage on one body: its positions (pushed out by the template's `inflate` along the vertex normals, the
/// `loose` template's proxy, §9), each triangle's frame (§7.1), area and normal, and each vertex's normal (the face
/// normals' area-weighted sum): an anchor's height is along their blend at its point (CageAt::normal_at)
#[derive(Clone, Debug, Default)]
pub struct CageAt {
    pub pos: Vec<f32>,
    pub frames: Vec<Frame>,
    pub area: Vec<f32>,
    pub vn: Vec<V3>,
}

/// below this cosine between an anchor's blended normal and its triangle's, the anchor's height is along the
/// triangle's own normal (the blend leans too far over a sharp fold of the cage to measure a height along)
pub const SMOOTH_NORMAL_MIN_COS: f32 = 0.3;

thread_local! {
    /// the authoring bodies' cages that garments are bound on, each kept once while a garment holds it
    static CAGES: std::cell::RefCell<Vec<std::rc::Weak<CageAt>>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// `at`, or the cage a garment already bound holds that is the same to the bit (Adam, 13 Dec 2026: every garment
/// bound on a reference body kept its own copy of the body's cage, some 380 KB each, the same for all of them on that
/// body and inflation). The frames, areas and normals are made from `pos` (refresh), so the same positions are the
/// same cage
pub fn interned(at: CageAt) -> std::rc::Rc<CageAt> {
    CAGES.with(|c| {
        let mut c = c.borrow_mut();
        c.retain(|w| w.strong_count() > 0);
        let same = |r: &CageAt| r.pos.len() == at.pos.len() && r.pos.iter().zip(&at.pos).all(|(x, y)| x.to_bits() == y.to_bits());
        if let Some(r) = c.iter().filter_map(std::rc::Weak::upgrade).find(|r| same(r)) {
            return r;
        }
        let r = std::rc::Rc::new(at);
        c.push(std::rc::Rc::downgrade(&r));
        r
    })
}

impl CageAt {
    pub fn compute(&mut self, cage: &Cage, topo: &CageTopo, body: &[f32], inflate: f32) {
        cage.gather(body, &mut self.pos);
        if inflate != 0.0 {
            let n = cage.vertices();
            let mut nrm = vec![[0.0f32; 3]; n];
            for t in &topo.tris {
                let (a, b, c) = (get(&self.pos, t[0] as usize), get(&self.pos, t[1] as usize), get(&self.pos, t[2] as usize));
                let f = cross(sub(b, a), sub(c, a));
                for &x in t {
                    nrm[x as usize] = add(nrm[x as usize], f);
                }
            }
            for (v, nv) in nrm.iter().enumerate() {
                let p = get(&self.pos, v);
                set(&mut self.pos, v, mad(p, normalize(*nv), inflate));
            }
        }
        self.refresh(topo);
    }

    /// the frames, areas and vertex normals made again from `pos`
    pub fn refresh(&mut self, topo: &CageTopo) {
        self.frames.clear();
        self.area.clear();
        self.vn.clear();
        self.vn.resize(self.pos.len() / 3, [0.0; 3]);
        for t in &topo.tris {
            let (a, b, c) = (get(&self.pos, t[0] as usize), get(&self.pos, t[1] as usize), get(&self.pos, t[2] as usize));
            self.frames.push(Frame::of_triangle(a, b, c));
            self.area.push(area(a, b, c));
            let f = cross(sub(b, a), sub(c, a));
            for &x in t {
                self.vn[x as usize] = add(self.vn[x as usize], f);
            }
        }
        for n in self.vn.iter_mut() {
            *n = normalize(*n);
        }
    }

    /// the vertex normals' blend at triangle t's barycentrics, or its own normal where the blend vanishes
    #[inline]
    pub fn normal_at(&self, topo: &CageTopo, t: u32, alpha: f32, beta: f32) -> V3 {
        let tr = topo.tris[t as usize];
        let m = bary(self.vn[tr[0] as usize], self.vn[tr[1] as usize], self.vn[tr[2] as usize], [alpha, beta, 1.0 - alpha - beta]);
        if len2(m) < 1e-12 {
            self.frames[t as usize].n
        } else {
            normalize(m)
        }
    }

    /// whether an anchor at triangle t's barycentrics measures its height along the blended normal (`normal_at`) or,
    /// over a sharp fold, along the triangle's own (decided on the authoring body's cage, so bind and refit agree)
    #[inline]
    pub fn smooth_at(&self, topo: &CageTopo, t: u32, alpha: f32, beta: f32) -> Option<V3> {
        let ns = self.normal_at(topo, t, alpha, beta);
        (dot(ns, self.frames[t as usize].n) >= SMOOTH_NORMAL_MIN_COS).then_some(ns)
    }

    /// the point of triangle t at barycentrics (α, β, 1 − α − β)
    #[inline]
    pub fn point(&self, topo: &CageTopo, t: u32, alpha: f32, beta: f32) -> V3 {
        let tr = topo.tris[t as usize];
        bary(get(&self.pos, tr[0] as usize), get(&self.pos, tr[1] as usize), get(&self.pos, tr[2] as usize), [alpha, beta, 1.0 - alpha - beta])
    }
}

/// a vertex the push-out asks the body about (one that can come within ε of the skin, fit::BULGE), and its closest
/// skin triangle on the authoring body, where the walk starts (surface::Surface::track)
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Probe {
    pub v: u32,
    pub start: u32,
}

/// a garment bound (C1, C2): the binding (format::Binding: K anchors a vertex, and the detail in S's frames), each
/// vertex's region (the vote's), the authoring body's cage, and the vertices the push-out probes
#[derive(Clone, Debug)]
pub struct Bound {
    pub binding: Binding,
    pub region: Vec<u8>,
    /// the cage on the authoring body (inflated as the template says): the `loose` template's normal scale is
    /// relative to its areas, and the report's fit strain to its shape. One copy for every garment bound on the same
    /// body with the same inflation (`interned`)
    pub ref_cage: std::rc::Rc<CageAt>,
    pub probe: Vec<Probe>,
    /// each vertex's index in `probe`, or u32::MAX
    pub probe_of: Vec<u32>,
    /// the smooth surface S at rest (the import's pictures show it; the fit doesn't need it)
    pub smooth: Vec<f32>,
    /// the rest garment's detail energy (detail::energy), the report's denominator
    pub energy: f64,
    /// each vertex's hang on the authoring body (layers::hanging; empty when none hangs): the refit carries a hanging
    /// vertex with the cage under its anchors, its offset as bound (refit.rs)
    pub hang: Vec<f32>,
}

impl Bound {
    /// the skin regions vertex v is measured against: its own and those linked to it (bind::linked)
    #[inline]
    pub fn mask(&self, v: usize) -> u32 {
        bind::LINKED[self.region[v] as usize]
    }
}

/// the buffers a fit reuses
#[derive(Clone, Debug, Default)]
pub struct Scratch {
    pub cage: CageAt,
    pub s: Vec<f32>,
    pub frames: Vec<Frame>,
    pub need: Vec<f32>,
    pub field: Vec<f32>,
    pub field_b: Vec<f32>,
    pub phi: Vec<f32>,
    pub disp: Vec<f32>,
    pub disp_b: Vec<f32>,
    pub dir: Vec<V3>,
    pub prev_phi: Vec<f32>,
    pub prev_cur: Vec<u32>,
    pub moved: Vec<bool>,
    pub cur: Vec<u32>,
    pub since: Vec<f32>,
    pub measured: u32,
    pub checked: u32,
    pub smooth: Vec<f32>,
    pub smooth_b: Vec<f32>,
    pub strain: Vec<f32>,
}

/// what one fit did (the push-out's part of C6's report)
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct FitStats {
    pub rounds: u32,
    pub probed: u32,
    pub pushed: u32,
    /// vertices still within ε of the skin after the last round, and inside it
    pub below_eps: u32,
    pub inside: u32,
    pub worst: f32,
    /// pushes halved or undone because they left a vertex deeper inside
    pub undone: u32,
    /// φ measurements over the rounds, and how many of them were checked by a BVH query
    pub measured: u32,
    pub checked: u32,
}

/// C3–C5 in order: refit to the body, restore the rigid groups, push out of the body (when `skin` is given, refitted to
/// the same body). The
/// fitted positions are left in `out`.
#[allow(clippy::too_many_arguments)]
pub fn fit(g: &Garment, b: &Bound, cage: &Cage, topo: &CageTopo, body: &[f32], skin: Option<&surface::Surface>, out: &mut Vec<f32>, sc: &mut Scratch) -> FitStats {
    sc.cage.compute(cage, topo, body, g.template.inflate);
    refit::refit(g, &b.binding, &b.ref_cage, topo, &sc.cage, &b.hang, &mut sc.s, &mut sc.frames, out);
    rigid::restore(g, out);
    let Some(skin) = skin else { return FitStats::default() };
    let at = std::mem::take(&mut sc.cage);
    let st = resolve::resolve(g, b, topo, &at, skin, out, sc, None);
    sc.cage = at;
    st
}

/// `fit` on the cage raised by `lift` (per cage vertex, along its normals; layers::lift): a garment over the layers
/// under it (Phase E)
#[allow(clippy::too_many_arguments)]
pub fn fit_raised(g: &Garment, b: &Bound, cage: &Cage, topo: &CageTopo, body: &[f32], lift: &[f32], skin: Option<&surface::Surface>, over: Option<&[bool]>, out: &mut Vec<f32>, sc: &mut Scratch) -> FitStats {
    sc.cage.compute(cage, topo, body, g.template.inflate);
    super::layers::raise(&mut sc.cage, topo, lift);
    refit::refit(g, &b.binding, &b.ref_cage, topo, &sc.cage, &b.hang, &mut sc.s, &mut sc.frames, out);
    rigid::restore(g, out);
    let Some(skin) = skin else { return FitStats::default() };
    let at = std::mem::take(&mut sc.cage);
    let st = resolve::resolve(g, b, topo, &at, skin, out, sc, over);
    sc.cage = at;
    st
}

/// the push-out fit_raised ends with, on the raised cage a fit_raised without `skin` left in `sc`: the stack's
/// hanging hem is held between the two (layers::hold_hanging)
pub fn resolve_raised(g: &Garment, b: &Bound, topo: &CageTopo, skin: &surface::Surface, over: Option<&[bool]>, out: &mut [f32], sc: &mut Scratch) -> FitStats {
    let at = std::mem::take(&mut sc.cage);
    let st = resolve::resolve(g, b, topo, &at, skin, out, sc, over);
    sc.cage = at;
    st
}

/// the binding as HGLD v1 holds it: quantised (format::quantise_binding) and decoded (Lod::binding), so a fit from
/// it is the fit the game gets
pub fn quantised(b: &Binding) -> Binding {
    let (os, ds) = format::binding_scales(b);
    let (cage_tri, bary, local_offset, anchor_weight, detail) = format::quantise_binding(b, os, ds);
    format::Lod { anchors: b.anchors as u8, offset_scale: os, detail_scale: ds, cage_tri, bary, local_offset, anchor_weight, detail, ..Default::default() }.binding()
}

#[cfg(test)]
mod tests;
