//! Skin weights (Phase D; PROMPT §7.6, §9; ADR-0020). A garment shares the body's skeleton (W3): MakeHuman's full
//! rig (163 bones) at the editor and close levels, the street's 18 bones on the street. Its weights come from the body
//! under it, in §7.6's three stages (Abdrashitov et al., robust skin weights transfer via weight inpainting):
//!
//! 1. **The confident copy (D1).** Each garment vertex takes the closest point of the skin of its own region and the
//!    regions linked to it (fit::bind::LINKED, as the fit measures: a trouser leg never copies the other leg's
//!    weights). The copy is confident when the point is within `dMax` and the garment's normal is within `thetaMax`
//!    of the skin's, or of its reverse (a double-sided garment: a sleeve's inner wall faces the arm). It is the body's
//!    weights interpolated by the point's barycentrics.
//! 2. **Inpainting (D2).** The other vertices' weights, one bone at a time, minimise the Dirichlet energy wᵀ·L·w over
//!    the garment's cotangent Laplacian with the confident ones held (geom::cg::Dirichlet: one factorisation of the
//!    block, a right-hand side a bone), then clamp to [0, 1]. The unconfident copy is the first guess, so a part no
//!    confident vertex touches (a pocket flap clear of the body) keeps its own copy, made constant.
//! 3. **Constraints (D3).** §9's masks: each vertex's allowed street bones are its region's zone's, or the category's
//!    (a sleeve takes its own arm's bones, and the chest's and spine's within 6 cm of the shoulder tip; a trouser leg
//!    its own leg's and the pelvis's). A full bone is allowed when its street bone is. Weight on a disallowed bone is
//!    removed and the rest renormalised; a vertex left with none takes its neighbours'. Each rigid group takes one
//!    row of weights: a detail on the cloth (a button) the mean of its vertices', a shell (a shoe) its dominant bone
//!    whole. Then `smoothPasses` Jacobi passes (half its own, half its neighbours' mean; rigid groups
//!    held), masked again.
//!
//! What it gives: the full rig's weights cut to 8 and to 4 (each vertex's heaviest, renormalised: I5's editor and
//! close levels), and the **reduction to the street bones**: each full bone's weight summed onto its street bone
//! (rig.json), a finger's onto its hand, then the heaviest 4. That is the fold the body's own street skin is made by
//! (rig.rs), so a garment and the skin under it move alike on the street.

#![allow(clippy::needless_range_loop)]

pub mod contact;
pub mod correctives;
pub mod hang;
pub mod hold;
pub mod untangle;
pub mod shell;
#[cfg(test)]
mod tests;

use super::body::REGIONS;
use super::fit::bind::LINKED;
use super::fit::surface::Surface;
use super::fit::Garment;
use super::format::{CategorySpec, SkinParams};
use super::geom::cg::Dirichlet;
use super::geom::frame::vertex_frames;
use super::geom::laplacian::cotangent;
use super::geom::vec::*;
use crate::json::{self, Json};

// the blend in wasm SIMD (blend_simd.rs; Adam at scale, plan item 4)
#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
mod blend_simd;

/// the street rig's own bones (Clay's 18); the 30 finger bones after them fold onto their hands
pub const STREET: usize = 18;

/// the body's weights on the full rig and each full bone's street bone (rig.json, rig-weights.bin as HWGT v1)
#[derive(Clone, Debug)]
pub struct RigWeights {
    pub bones: Vec<String>,
    /// each full bone's street bone
    pub street_of: Vec<u8>,
    pub street_names: Vec<String>,
    pub street_parent: Vec<i32>,
    /// per base vertex (CSR): full bones, heaviest first, u16 summing to 65535
    pub offsets: Vec<u32>,
    pub bone: Vec<u8>,
    pub w: Vec<u16>,
}

impl RigWeights {
    pub fn read(rig_json: &str, hwgt: &[u8]) -> Result<RigWeights, String> {
        let r = json::parse(rig_json).map_err(|e| format!("rig.json: {} at {}", e.what, e.at))?;
        let st = r.get("street").ok_or("rig.json: no street rig")?;
        let names = |j: Option<&Json>| -> Vec<String> { j.and_then(Json::arr).unwrap_or(&[]).iter().filter_map(|x| x.str().map(str::to_string)).collect() };
        let street_names = names(st.get("bones"));
        let street_parent: Vec<i32> = st.get("parent").and_then(Json::arr).unwrap_or(&[]).iter().map(|x| x.num().unwrap_or(-1.0) as i32).collect();
        if street_names.len() < STREET || street_names.len() > 64 || street_parent.len() != street_names.len() {
            return Err("rig.json: the street rig is short".into());
        }
        let (mut bones, mut street_of) = (Vec::new(), Vec::new());
        for b in r.get("bones").and_then(Json::arr).ok_or("rig.json: no bones")? {
            bones.push(b.get("name").and_then(Json::str).ok_or("rig.json: a bone without a name")?.to_string());
            let s = b.get("street").and_then(Json::str).ok_or("rig.json: a bone without a street bone")?;
            street_of.push(street_names.iter().position(|x| x == s).ok_or_else(|| format!("rig.json: no street bone {s:?}"))? as u8);
        }
        let u32_at = |p: usize| u32::from_le_bytes([hwgt[p], hwgt[p + 1], hwgt[p + 2], hwgt[p + 3]]);
        if hwgt.len() < 16 || &hwgt[0..4] != b"HWGT" || u16::from_le_bytes([hwgt[4], hwgt[5]]) != 1 {
            return Err("rig-weights.bin: not HWGT v1".into());
        }
        if u16::from_le_bytes([hwgt[6], hwgt[7]]) as usize != bones.len() {
            return Err("rig-weights.bin: made for another rig".into());
        }
        let n = u32_at(8) as usize;
        let off_end = 16 + 4 * (n + 1);
        if hwgt.len() < off_end {
            return Err("rig-weights.bin: short".into());
        }
        let offsets: Vec<u32> = (0..=n).map(|v| u32_at(16 + 4 * v)).collect();
        let m = offsets[n] as usize;
        let wq = off_end + m + m % 2;
        if offsets[0] != 0 || offsets.windows(2).any(|p| p[0] > p[1]) || hwgt.len() != wq + 2 * m {
            return Err("rig-weights.bin: offsets out of order or the wrong length".into());
        }
        let bone = hwgt[off_end..off_end + m].to_vec();
        if bone.iter().any(|&b| b as usize >= bones.len()) {
            return Err("rig-weights.bin: a bone out of range".into());
        }
        let w = (0..m).map(|k| u16::from_le_bytes([hwgt[wq + 2 * k], hwgt[wq + 2 * k + 1]])).collect();
        Ok(RigWeights { bones, street_of, street_names, street_parent, offsets, bone, w })
    }

    /// the street bones `names` names, a bit each
    pub fn bits(&self, names: &[String]) -> u64 {
        names.iter().filter_map(|s| self.street_names.iter().position(|x| x == s)).filter(|&i| i < 64).fold(0u64, |m, i| m | 1 << i)
    }

    pub fn vertices(&self) -> usize {
        self.offsets.len() - 1
    }

    /// a full bone's street bone among the 18 (a finger's: its hand)
    pub fn street18(&self, full: usize) -> usize {
        let mut s = self.street_of[full] as usize;
        while s >= STREET {
            s = self.street_parent[s] as usize;
        }
        s
    }

    /// the body's weights at a point of triangle `t` (base vertices) with barycentrics `bary`, added into `acc` (a
    /// dense row over the full bones)
    fn add_at(&self, t: [u32; 3], bary: [f32; 3], acc: &mut [f32]) {
        for (k, &v) in t.iter().enumerate() {
            let v = v as usize;
            for i in self.offsets[v] as usize..self.offsets[v + 1] as usize {
                acc[self.bone[i] as usize] += bary[k] * self.w[i] as f32 / 65535.0;
            }
        }
    }
}

/// a vertex's weights in `k` slots, heaviest first (ties: the lower bone), unused slots bone 0 at weight 0, the used
/// ones summing to 1
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Weights {
    pub k: usize,
    pub bone: Vec<u16>,
    pub w: Vec<f32>,
}

impl Weights {
    pub fn vertices(&self) -> usize {
        self.w.len().checked_div(self.k).unwrap_or(0)
    }
}

/// the transfer's weights: a row a vertex over the bones that appear (`bones`: full-rig ids, ascending)
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Dense {
    pub bones: Vec<u16>,
    pub n: usize,
    pub m: Vec<f32>,
}

impl Dense {
    #[inline]
    pub fn row(&self, v: usize) -> &[f32] {
        let b = self.bones.len();
        &self.m[v * b..v * b + b]
    }

    /// the heaviest `k` a vertex (ties: the lower bone), renormalised; and the largest share any vertex lost
    pub fn cut(&self, k: usize) -> (Weights, f32) {
        let ids: Vec<usize> = self.bones.iter().map(|&b| b as usize).collect();
        top(self.n, k, |v| self.row(v).iter().enumerate().filter(|(_, &w)| w > 0.0).map(|(j, &w)| (ids[j], w)).collect())
    }

    /// the reduction to the street rig: each full bone's weight summed onto its street bone, a finger's onto its hand
    /// (or, with `fingers`, onto its own of the street's 48: the repose into the street rest, as the body's), then the
    /// heaviest `k`; and the largest share the cut lost
    pub fn fold(&self, rig: &RigWeights, k: usize, fingers: bool) -> (Weights, f32) {
        let street: Vec<usize> = self.bones.iter().map(|&b| if fingers { rig.street_of[b as usize] as usize } else { rig.street18(b as usize) }).collect();
        top(self.n, k, |v| {
            let mut acc = [0.0f32; 64];
            for (j, &w) in self.row(v).iter().enumerate() {
                acc[street[j]] += w;
            }
            acc.iter().enumerate().filter(|(_, &w)| w > 0.0).map(|(b, &w)| (b, w)).collect()
        })
    }
}

/// G3's toe lock (§7.10, W10): a shoe's weight on each toe bone moved onto its foot by `stiffness` (0 free, 1 locked),
/// so a stiff sole turns with the foot when the toes bend. The vertices that had toe weight
pub fn toe_lock(d: &mut Dense, rig: &RigWeights, stiffness: f32) -> u32 {
    let k = stiffness.clamp(0.0, 1.0);
    let nb = d.bones.len();
    // a toe bone (its name has "toe": hm08's toe1-1.L, a VRM rig's leftToes) and the foot bone of its street bone
    let named = |b: u16, what: &str| rig.bones[b as usize].to_lowercase().contains(what);
    let pairs: Vec<(usize, usize)> = (0..nb)
        .filter_map(|j| {
            let b = d.bones[j];
            if !named(b, "toe") {
                return None;
            }
            let s = rig.street_of.get(b as usize)?;
            let f = d.bones.iter().position(|&x| named(x, "foot") && rig.street_of.get(x as usize) == Some(s))?;
            Some((j, f))
        })
        .collect();
    let mut moved = 0;
    for v in 0..d.n {
        let row = &mut d.m[v * nb..(v + 1) * nb];
        let mut any = false;
        for &(t, f) in &pairs {
            if row[t] > 0.0 {
                any = true;
                let x = row[t] * k;
                row[t] -= x;
                row[f] += x;
            }
        }
        moved += any as u32;
    }
    moved
}

fn top(n: usize, k: usize, row: impl Fn(usize) -> Vec<(usize, f32)>) -> (Weights, f32) {
    let mut out = Weights { k, bone: vec![0; n * k], w: vec![0.0; n * k] };
    let mut worst = 0.0f32;
    for v in 0..n {
        let mut r = row(v);
        let total: f32 = r.iter().map(|x| x.1).sum();
        r.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
        r.truncate(k);
        let kept: f32 = r.iter().map(|x| x.1).sum();
        if total > 0.0 {
            worst = worst.max(1.0 - kept / total);
        }
        for (i, &(b, w)) in r.iter().enumerate() {
            out.bone[v * k + i] = b as u16;
            out.w[v * k + i] = if kept > 0.0 { w / kept } else { 0.0 };
        }
    }
    (out, worst)
}

/// what the transfer did (the importer's report, D5)
#[derive(Clone, Debug, Default, PartialEq)]
pub struct SkinStats {
    /// stage 1's confident copies
    pub copied: u32,
    /// stage 2's unknowns
    pub inpainted: u32,
    /// the full bones that appear
    pub bones: u32,
    pub cg_iterations: u32,
    pub cg_residual: f64,
    pub converged: bool,
    /// connected parts with no confident vertex (kept their own copy, made constant)
    pub isolated: u32,
    /// the largest share of a vertex's weight its mask removed
    pub masked: f32,
    /// vertices the mask left with no weight, filled from their neighbours
    pub refilled: u32,
    /// rigid groups given their dominant bone
    pub rigid: u32,
}

/// a zone as bits: its regions, its street bones, and the landmark, radius and extra bones of its `near` rule
type ZoneBits = (u32, u64, Option<(V3, f32, u64)>);

/// a vertex's allowed street bones (a bit a street bone), from §9's rules
fn allowed(spec: &CategorySpec, rig: &RigWeights, landmarks: &[(String, V3)]) -> impl Fn(u8, V3) -> u64 {
    let bits = |names: &[String]| -> u64 { names.iter().filter_map(|s| rig.street_names.iter().position(|x| x == s)).filter(|&i| i < 64).fold(0u64, |m, i| m | 1 << i) };
    let base = bits(&spec.skin_allow);
    let zones: Vec<ZoneBits> = spec
        .zones
        .iter()
        .map(|z| {
            let regions = z.regions.iter().filter_map(|r| REGIONS.iter().position(|x| x == r)).fold(0u32, |m, i| m | 1 << i);
            let near = z.near.as_ref().and_then(|(at, radius, allow)| landmarks.iter().find(|(n, _)| n == at).map(|(_, p)| (*p, *radius, bits(allow))));
            (regions, bits(&z.allow), near)
        })
        .collect();
    move |region: u8, p: V3| {
        match zones.iter().find(|z| z.0 >> region & 1 == 1) {
            None => base,
            Some((_, allow, near)) => match near {
                Some((at, radius, extra)) if len(sub(p, *at)) < *radius => allow | extra,
                _ => *allow,
            },
        }
    }
}

/// §7.6's transfer on the authoring body. `region`: each garment vertex's region (the binding's); `skin`: the body's
/// skin (its triangles are base vertices, as `rig`'s weights are); `landmarks`: the authoring body's, by name
pub fn transfer(g: &Garment, region: &[u8], skin: &Surface, rig: &RigWeights, spec: &CategorySpec, landmarks: &[(String, V3)], p: &SkinParams) -> (Dense, SkinStats) {
    let (c, known, _) = copy(g, region, skin, rig, p);
    finish(g, region, rig, spec, landmarks, p, c, &known, &[])
}

/// a garment vertex's closest skin point on the authoring body: the base triangle (the skin's, in base-triangle order,
/// the same on every body), the barycentrics, and the vertex's height over it
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Near {
    pub tri: u32,
    pub bary: [f32; 3],
    pub height: f32,
}

/// stage 1 alone: every vertex's copy of the body's weights at its closest skin point (its own region's and those
/// linked to it), confident or not; which are confident (within dMax, the normals within thetaMax either way); and the
/// points
pub fn copy(g: &Garment, region: &[u8], skin: &Surface, rig: &RigWeights, p: &SkinParams) -> (Dense, Vec<bool>, Vec<Near>) {
    let n = g.vertices();
    let nb_full = rig.bones.len();
    let mut frames = Vec::new();
    vertex_frames(&g.rest, &g.tris, &mut frames);
    let cos_max = p.theta_max_deg.to_radians().cos();
    let mut full = vec![0.0f32; n * nb_full];
    let mut known = vec![false; n];
    let mut near = vec![Near { tri: u32::MAX, bary: [0.0; 3], height: 0.0 }; n];
    for v in 0..n {
        let pv = get(&g.rest, v);
        let q = skin.closest(pv, f32::INFINITY, LINKED[region[v] as usize]).or_else(|| skin.closest(pv, f32::INFINITY, u32::MAX));
        let Some(q) = q else { continue };
        near[v] = Near { tri: q.tri, bary: q.bary, height: q.d2.sqrt() };
        rig.add_at(skin.sdf.bvh.tris[q.tri as usize], q.bary, &mut full[v * nb_full..(v + 1) * nb_full]);
        let nb = normalize(skin.sdf.pseudo_normal(&q));
        known[v] = q.d2.sqrt() < p.d_max && dot(frames[v].n, nb).abs() >= cos_max;
    }
    let bones: Vec<u16> = (0..nb_full).filter(|&b| (0..n).any(|v| full[v * nb_full + b] > 0.0)).map(|b| b as u16).collect();
    let nb = bones.len();
    let mut m = vec![0.0f32; n * nb];
    for v in 0..n {
        for (j, &b) in bones.iter().enumerate() {
            m[v * nb + j] = full[v * nb_full + b as usize];
        }
    }
    (Dense { bones, n, m }, known, near)
}

/// stages 2 and 3 on stage 1's copy.
/// `limit`: per vertex, the street bones it may take besides the category's rules (Phase G's side masks and
/// waistband: a bit a street bone), or empty for none
#[allow(clippy::too_many_arguments)]
pub fn finish(g: &Garment, region: &[u8], rig: &RigWeights, spec: &CategorySpec, landmarks: &[(String, V3)], p: &SkinParams, c: Dense, known: &[bool], limit: &[u64]) -> (Dense, SkinStats) {
    let n = g.vertices();
    let Dense { bones, mut m, .. } = c;
    let nb = bones.len();
    let mut st = SkinStats { converged: true, bones: nb as u32, copied: known.iter().filter(|&&k| k).count() as u32, ..Default::default() };

    // ---- stage 2: inpainting, a bone at a time
    st.inpainted = (n as u32) - st.copied;
    st.isolated = isolated(n, &g.tris, known);
    if st.inpainted > 0 && st.copied > 0 {
        let lap = cotangent(&g.rest, &g.tris);
        let mut dir = Dirichlet::new(&lap, known);
        let mut x = vec![0.0f64; n];
        for j in 0..nb {
            for v in 0..n {
                x[v] = m[v * nb + j] as f64;
            }
            let rep = dir.solve(&lap, &mut x, None, p.cg_tolerance, p.cg_max_iterations);
            st.cg_iterations = st.cg_iterations.max(rep.iterations);
            st.cg_residual = st.cg_residual.max(rep.residual);
            st.converged &= rep.converged;
            for v in 0..n {
                if !known[v] {
                    m[v * nb + j] = (x[v] as f32).clamp(0.0, 1.0);
                }
            }
        }
    }

    // ---- stage 3: the masks, the rigid groups, the smoothing
    let allow = allowed(spec, rig, landmarks);
    let ok: Vec<Vec<bool>> = (0..n)
        .map(|v| {
            let a = allow(region[v], get(&g.rest, v)) & limit.get(v).copied().unwrap_or(u64::MAX);
            bones.iter().map(|&b| a >> rig.street18(b as usize) & 1 == 1).collect()
        })
        .collect();
    let mut empty = vec![false; n];
    for v in 0..n {
        let row = &mut m[v * nb..(v + 1) * nb];
        let total: f32 = row.iter().sum();
        for j in 0..nb {
            if !ok[v][j] {
                row[j] = 0.0;
            }
        }
        let kept: f32 = row.iter().sum();
        if total > 0.0 {
            st.masked = st.masked.max(1.0 - kept / total);
        }
        if kept > 0.0 {
            row.iter_mut().for_each(|w| *w /= kept);
        } else {
            empty[v] = true;
        }
    }
    st.refilled = refill(g, &mut m, nb, &ok, &mut empty);
    st.rigid = rigid(g, &mut m, nb);
    let mut prev = vec![0.0f32; n * nb];
    for _ in 0..p.smooth_passes {
        prev.copy_from_slice(&m);
        for v in 0..n {
            let nbr = g.adj.neighbours(v);
            if nbr.is_empty() || g.group[v] != 0 {
                continue;
            }
            let k = 0.5 / nbr.len() as f32;
            for j in 0..nb {
                let mean: f32 = nbr.iter().map(|&u| prev[u as usize * nb + j]).sum();
                let w = 0.5 * prev[v * nb + j] + k * mean;
                m[v * nb + j] = if ok[v][j] { w } else { 0.0 };
            }
            let s: f32 = m[v * nb..(v + 1) * nb].iter().sum();
            if s > 0.0 {
                m[v * nb..(v + 1) * nb].iter_mut().for_each(|w| *w /= s);
            } else {
                m[v * nb..(v + 1) * nb].copy_from_slice(&prev[v * nb..(v + 1) * nb]);
            }
        }
    }
    (Dense { bones, n, m }, st)
}

/// a rigid group no more than this far from its centroid (m) is a detail on the cloth (a button, a rivet, a buckle, a
/// zip's pull): it takes the cloth's blend there, not one bone
pub const RIGID_DETAIL: f32 = 0.03;

/// each rigid group's weights, the same on all its vertices, so it moves as one: a detail on the cloth (within
/// RIGID_DETAIL of its centroid) the mean of its vertices' weights, the blend the cloth around it moves by; a larger
/// group (a shoe, a hat) its dominant bone (the largest summed weight over its vertices; ties: the lower), whole. On
/// its dominant bone whole a button at the top of a shoulder followed the upper arm and, with the arms down, slid 2 cm
/// along the epaulette it was sewn to (the police shirts, 29 Nov 2026). The count of groups
pub fn rigid(g: &Garment, m: &mut [f32], nb: usize) -> u32 {
    let mut count = 0;
    for mem in g.members.iter().skip(1) {
        if mem.is_empty() || nb == 0 {
            continue;
        }
        let mut sum = vec![0.0f32; nb];
        for &v in mem {
            for j in 0..nb {
                sum[j] += m[v as usize * nb + j];
            }
        }
        // (its size: the farthest of its vertices from their centroid)
        let mut c = [0.0f32; 3];
        for &v in mem {
            let p = get(&g.rest, v as usize);
            for k in 0..3 {
                c[k] += p[k] / mem.len() as f32;
            }
        }
        let size = mem.iter().map(|&v| len(sub(get(&g.rest, v as usize), c))).fold(0.0f32, f32::max);
        let total: f32 = sum.iter().sum();
        let row_of: Vec<f32> = if size <= RIGID_DETAIL && total > 0.0 {
            sum.iter().map(|w| w / total).collect()
        } else {
            let best = (0..nb).fold(0, |b, j| if sum[j] > sum[b] { j } else { b });
            (0..nb).map(|j| if j == best { 1.0 } else { 0.0 }).collect()
        };
        for &v in mem {
            m[v as usize * nb..(v as usize + 1) * nb].copy_from_slice(&row_of);
        }
        count += 1;
    }
    count
}

/// the connected parts with no confident vertex
fn isolated(n: usize, tris: &[[u32; 3]], known: &[bool]) -> u32 {
    let mut parent: Vec<u32> = (0..n as u32).collect();
    fn find(p: &mut [u32], mut x: u32) -> u32 {
        while p[x as usize] != x {
            p[x as usize] = p[p[x as usize] as usize];
            x = p[x as usize];
        }
        x
    }
    for t in tris {
        for k in 1..3 {
            let (a, b) = (find(&mut parent, t[0]), find(&mut parent, t[k]));
            if a != b {
                parent[a.max(b) as usize] = a.min(b);
            }
        }
    }
    let mut has = vec![false; n];
    let mut root = vec![false; n];
    for v in 0..n {
        let r = find(&mut parent, v as u32) as usize;
        root[r] = true;
        has[r] |= known[v];
    }
    (0..n).filter(|&r| root[r] && !has[r]).count() as u32
}

/// a vertex the mask emptied takes its non-empty neighbours' mean (masked by its own rules), a ring a pass; one still
/// empty at the end takes its first allowed bone whole. The count of those filled
fn refill(g: &Garment, m: &mut [f32], nb: usize, ok: &[Vec<bool>], empty: &mut [bool]) -> u32 {
    let n = empty.len();
    let mut count = 0;
    for _ in 0..n {
        let todo: Vec<usize> = (0..n).filter(|&v| empty[v]).collect();
        if todo.is_empty() {
            break;
        }
        let mut done = Vec::new();
        for &v in &todo {
            let mut row = vec![0.0f32; nb];
            for &u in g.adj.neighbours(v) {
                if !empty[u as usize] {
                    for j in 0..nb {
                        row[j] += m[u as usize * nb + j];
                    }
                }
            }
            for j in 0..nb {
                if !ok[v][j] {
                    row[j] = 0.0;
                }
            }
            let s: f32 = row.iter().sum();
            if s > 0.0 {
                row.iter_mut().for_each(|w| *w /= s);
                done.push((v, row));
            }
        }
        if done.is_empty() {
            break;
        }
        for (v, row) in done {
            m[v * nb..(v + 1) * nb].copy_from_slice(&row);
            empty[v] = false;
            count += 1;
        }
    }
    for v in 0..n {
        if empty[v] {
            let row = &mut m[v * nb..(v + 1) * nb];
            row.fill(0.0);
            if let Some(j) = ok[v].iter().position(|&a| a) {
                row[j] = 1.0;
            }
            count += 1;
        }
    }
    count
}

/// linear blending: each vertex of `rest` by its weights' bones' 3 × 4 matrices (`mats`, 12 floats a bone, by rows)
pub fn blend(rest: &[f32], w: &Weights, mats: &[f32], out: &mut Vec<f32>) {
    let n = rest.len() / 3;
    out.clear();
    out.resize(3 * n, 0.0);
    for v in 0..n {
    #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
    if crate::simd::on() {
        return blend_simd::blend_simd(rest, w, mats, out);
    }
        let x = get(rest, v);
        let mut o = [0.0f32; 3];
        for i in v * w.k..v * w.k + w.k {
            let wt = w.w[i];
            if wt == 0.0 {
                continue;
            }
            let r = &mats[12 * w.bone[i] as usize..12 * w.bone[i] as usize + 12];
            let y = [r[0] * x[0] + r[1] * x[1] + r[2] * x[2] + r[3], r[4] * x[0] + r[5] * x[1] + r[6] * x[2] + r[7], r[8] * x[0] + r[9] * x[1] + r[10] * x[2] + r[11]];
            o = mad(o, y, wt);
        }
        set(out, v, o);
    }
}
