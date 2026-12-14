//! The render bake: the morphed positions on the render topology, with normals and tangents (§11.1: the worker bake,
//! deterministic, ≤ 50 ms).
//!
//! - **Render vertices** are the base's (vertex, uv) pairs, numbered by first use as the faces are walked in order, so
//!   a UV seam splits a vertex. Quads become two triangles on the 0-2 diagonal (tools/human/hbas.py), counter-clockwise
//!   from the front. This topology is computed once per pack.
//! - **The render order** (base.bin's, flag 1: tools/human/render_order.mjs) then renumbers them, the body's among
//!   themselves and the face's parts' among themselves, the far level's vertices first, then the middle's, the near's,
//!   the close's and the editor's own: each street level is then one run of the body's vertices and one of the parts',
//!   and a pose sends only those (figure.ts). The triangles keep their order; a pack without the order keeps the
//!   numbering by first use.
//! - **Normals** are area-weighted (a triangle's unnormalised cross product), summed per base vertex, so both sides of
//!   a UV seam get the same normal and the seam can't show in the lighting.
//! - **Tangents** (Lengyel's method) are summed per render vertex, since they follow the UVs, then made orthogonal to
//!   the normal; w is the bitangent's handedness (+1 or −1), glTF's convention, which three reads.
//! - Every sum runs triangles in order and vertices in index order; no fused multiply-add. The same DNA and the same
//!   pack give the same bits on every machine, here and in wasm (the determinism hash).
//!
//! - **The face's parts** (face.rs, ADR-0009), once loaded, are vertices after the body's in the morphed array and
//!   triangles after the body's, one group per part (`Topology::groups`), so the hash, the normals, the live slopes
//!   and the pose include them.
//!
//! The buffers are allocated once and reused: a bake allocates nothing.

use std::rc::Rc;
use crate::hash32;
use crate::morph::{self, Weights};
use crate::pack::{Pack, NO_CORNER};

// the finish in wasm SIMD (bake_simd.rs; Adam at scale, plan item 4)
#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
#[path = "bake_simd.rs"]
mod bake_simd;

#[derive(Clone)]
pub struct Topology {
    /// per render vertex: its base vertex
    pub src: Vec<u32>,
    /// per render vertex: u, v
    pub uv: Vec<f32>,
    /// per render vertex: its UV's index in its source (the base's UVs for the body's, the part's for a part's)
    pub uv_of: Vec<u32>,
    /// three render vertices per triangle
    pub tris: Vec<u32>,
    /// the triangles' groups, in order: (first index, index count); the body first, then each of the face's parts
    pub groups: Vec<[u32; 2]>,
}

impl Topology {
    pub fn new(pack: &Pack) -> Topology {
        let b = &pack.base;
        // (vertex, uv) → render vertex, by first use; a map in a sorted Vec per base vertex keeps it deterministic
        let mut first: Vec<Vec<(u16, u32)>> = vec![Vec::new(); b.n];
        let (mut src, mut uv, mut uv_of, mut tris) = (Vec::new(), Vec::new(), Vec::new(), Vec::with_capacity(b.faces.len() * 6));
        let mut corner = |v: u16, t: u16, src: &mut Vec<u32>, uv: &mut Vec<f32>, uv_of: &mut Vec<u32>| -> u32 {
            let list = &mut first[v as usize];
            if let Some(&(_, r)) = list.iter().find(|(tt, _)| *tt == t) {
                return r;
            }
            let r = src.len() as u32;
            list.push((t, r));
            src.push(v as u32);
            uv_of.push(t as u32);
            uv.push(b.uv[2 * t as usize]);
            uv.push(b.uv[2 * t as usize + 1]);
            r
        };
        for (f, ft) in b.faces.iter().zip(&b.face_uv) {
            let k = if f[3] == NO_CORNER { 3 } else { 4 };
            let r: Vec<u32> = (0..k).map(|i| corner(f[i], ft[i], &mut src, &mut uv, &mut uv_of)).collect();
            tris.extend_from_slice(&[r[0], r[1], r[2]]);
            if k == 4 {
                tris.extend_from_slice(&[r[0], r[2], r[3]]);
            }
        }
        let n_body = src.len();
        let mut groups = vec![[0, tris.len() as u32]];
        if let Some(face) = &pack.face {
            let mut base = b.n as u32;
            for part in &face.parts {
                let start = tris.len() as u32;
                // (vertex, uv) → render vertex, by first use, as the body's
                let mut first: Vec<Vec<(u32, u32)>> = vec![Vec::new(); part.n];
                for &[v, t] in &part.corners {
                    let list = &mut first[v as usize];
                    let r = match list.iter().find(|(tt, _)| *tt == t) {
                        Some(&(_, r)) => r,
                        None => {
                            let r = src.len() as u32;
                            list.push((t, r));
                            src.push(base + v);
                            uv_of.push(t);
                            uv.push(part.uv[2 * t as usize]);
                            uv.push(part.uv[2 * t as usize + 1]);
                            r
                        }
                    };
                    tris.push(r);
                }
                groups.push([start, tris.len() as u32 - start]);
                base += part.n as u32;
            }
        }
        let mut t = Topology { src, uv, uv_of, tris, groups };
        t.put_in_order(&b.order, b.order_body, n_body);
        t
    }

    /// the pack's render order (Base::order) laid on the numbering by first use: the body's if it is for this body's
    /// render vertices, the parts' too if it is for these parts' (a pack whose face was made again after the order
    /// keeps its parts by first use)
    fn put_in_order(&mut self, order: &[u32], order_body: usize, n_body: usize) {
        let n = self.src.len();
        if order.is_empty() || order_body != n_body {
            return;
        }
        // (per new render vertex, the one it was)
        let mut was: Vec<u32> = (0..n as u32).collect();
        was[..n_body].copy_from_slice(&order[..n_body]);
        if n > n_body && order.len() == n {
            was[n_body..].copy_from_slice(&order[n_body..]);
        }
        let mut now = vec![0u32; n];
        for (r, &w) in was.iter().enumerate() {
            now[w as usize] = r as u32;
        }
        let (src, uv, uv_of) = (&self.src, &self.uv, &self.uv_of);
        let new_src: Vec<u32> = was.iter().map(|&w| src[w as usize]).collect();
        let new_uv: Vec<f32> = was.iter().flat_map(|&w| [uv[2 * w as usize], uv[2 * w as usize + 1]]).collect();
        let new_uv_of: Vec<u32> = was.iter().map(|&w| uv_of[w as usize]).collect();
        self.src = new_src;
        self.uv = new_uv;
        self.uv_of = new_uv_of;
        for t in self.tris.iter_mut() {
            *t = now[*t as usize];
        }
    }

    pub fn vertices(&self) -> usize {
        self.src.len()
    }
}

thread_local! {
    /// the bake's sums (each base vertex's normal; each render vertex's UV directions), cleared at every bake: one set
    /// a worker, not a person's (a crowd's worker holds many people and bakes one at a time; Adam 13 Dec 2026)
    static ACC: std::cell::RefCell<[Vec<f32>; 3]> = const { std::cell::RefCell::new([Vec::new(), Vec::new(), Vec::new()]) };
}

/// a bake's buffers, reused bake after bake
#[derive(Clone)]
pub struct Baker {
    /// the pack's render topology: one copy a worker, shared by the rest bake, the posed one and every person forked
    /// there (Rc, Adam 13 Dec 2026)
    pub topo: Rc<Topology>,
    /// base-vertex positions after the morph (3 per base vertex), then the face's parts' vertices
    pub morphed: Vec<f32>,
    /// the face's slots (face.rs), reused
    slots: Vec<f32>,
    /// per render vertex: position (3), normal (3), tangent (4)
    pub position: Vec<f32>,
    pub normal: Vec<f32>,
    pub tangent: Vec<f32>,
}

impl Baker {
    pub fn new(pack: &Pack) -> Baker {
        Baker::with_topo(pack, Rc::new(Topology::new(pack)))
    }

    /// a bake on a topology made already (the pack's: the posed bake's, a fork's)
    pub fn with_topo(pack: &Pack, topo: Rc<Topology>) -> Baker {
        let (n, r) = (pack.base.n + pack.face.as_ref().map_or(0, |f| f.n_parts), topo.vertices());
        Baker {
            topo,
            morphed: vec![0.0; 3 * n],
            slots: Vec::new(),
            position: vec![0.0; 3 * r],
            normal: vec![0.0; 3 * r],
            tangent: vec![0.0; 4 * r],
        }
    }

    /// morph, then positions, normals and tangents on the render topology; returns the determinism hash
    pub fn bake(&mut self, pack: &Pack, w: &Weights) -> u32 {
        self.morph(pack, w);
        self.finish()
    }

    /// the body, then the face's parts on it; returns the floor
    fn morph(&mut self, pack: &Pack, w: &Weights) -> f32 {
        let n = 3 * pack.base.n;
        let floor = morph::morph(pack, w, &mut self.morphed[..n]);
        if let Some(face) = &pack.face {
            let (body, parts) = self.morphed.split_at_mut(n);
            face.fit(&w.w, floor, w.scale, body, &mut self.slots, parts);
            face.grow_eyes(crate::face::eye_growth(w.age, w.sex), body, parts);
            face.shape_eyes(&w.eye_warp, body, parts);
        }
        floor
    }

    /// the bake in the street rig's rest (rig.rs): morph, the body's joints, the turn into the rest, the pose, then
    /// normals and tangents from the posed positions. `joints` gets the full-rig joints as baked (before the pose)
    pub fn bake_street(&mut self, pack: &Pack, w: &Weights, rig: &crate::rig::Rig, joints: &mut Vec<f32>) -> (u32, crate::rig::StreetRest) {
        let floor = self.morph(pack, w);
        rig.joints(pack, w, floor, joints);
        let mut rest = rig.street_rest(joints);
        rig.repose(&mut rest, &mut self.morphed);
        (self.finish(), rest)
    }

    /// normals, tangents and render positions from `morphed`
    pub fn finish(&mut self) -> u32 {
        ACC.with(|acc| {
            let mut acc = acc.borrow_mut();
            let (nacc, rest) = acc.split_at_mut(1);
            let (sacc, tacc) = rest.split_at_mut(1);
            self.finish_with(&mut nacc[0], &mut sacc[0], &mut tacc[0])
        })
    }

    fn finish_with(&mut self, nacc: &mut Vec<f32>, sacc: &mut Vec<f32>, tacc: &mut Vec<f32>) -> u32 {
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        if crate::simd::on() {
            return self.finish_simd(nacc, sacc, tacc);
        }
        let p = &self.morphed;
        let t = &self.topo;
        let (n3, r3) = (p.len(), 3 * t.vertices());
        nacc.clear();
        nacc.resize(n3, 0.0);
        sacc.clear();
        sacc.resize(r3, 0.0);
        tacc.clear();
        tacc.resize(r3, 0.0);
        let at = |v: usize| [p[3 * v], p[3 * v + 1], p[3 * v + 2]];
        for tri in t.tris.chunks_exact(3) {
            let (r0, r1, r2) = (tri[0] as usize, tri[1] as usize, tri[2] as usize);
            let (v0, v1, v2) = (t.src[r0] as usize, t.src[r1] as usize, t.src[r2] as usize);
            let (a, b, c) = (at(v0), at(v1), at(v2));
            let e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            let e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
            let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            for v in [v0, v1, v2] {
                nacc[3 * v] += n[0];
                nacc[3 * v + 1] += n[1];
                nacc[3 * v + 2] += n[2];
            }
            // Lengyel: solve the edges in UV space for the directions of increasing u (s) and v (t)
            let (u0, w0) = (t.uv[2 * r0], t.uv[2 * r0 + 1]);
            let (du1, dv1) = (t.uv[2 * r1] - u0, t.uv[2 * r1 + 1] - w0);
            let (du2, dv2) = (t.uv[2 * r2] - u0, t.uv[2 * r2 + 1] - w0);
            let det = du1 * dv2 - du2 * dv1;
            if det == 0.0 || !det.is_finite() {
                continue;
            }
            let r = 1.0 / det;
            let s = [(e1[0] * dv2 - e2[0] * dv1) * r, (e1[1] * dv2 - e2[1] * dv1) * r, (e1[2] * dv2 - e2[2] * dv1) * r];
            let tt = [(e2[0] * du1 - e1[0] * du2) * r, (e2[1] * du1 - e1[1] * du2) * r, (e2[2] * du1 - e1[2] * du2) * r];
            for rv in [r0, r1, r2] {
                for k in 0..3 {
                    sacc[3 * rv + k] += s[k];
                    tacc[3 * rv + k] += tt[k];
                }
            }
        }
        let mut h: u32 = 0x9E37_79B9;
        for (rv, &v) in t.src.iter().enumerate() {
            let v = v as usize;
            let pos = at(v);
            let mut n = [nacc[3 * v], nacc[3 * v + 1], nacc[3 * v + 2]];
            let len = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
            if len > 0.0 {
                n = [n[0] / len, n[1] / len, n[2] / len];
            } else {
                n = [0.0, 1.0, 0.0];
            }
            let s = [sacc[3 * rv], sacc[3 * rv + 1], sacc[3 * rv + 2]];
            let d = n[0] * s[0] + n[1] * s[1] + n[2] * s[2];
            let mut tg = [s[0] - n[0] * d, s[1] - n[1] * d, s[2] - n[2] * d];
            let tl = (tg[0] * tg[0] + tg[1] * tg[1] + tg[2] * tg[2]).sqrt();
            if tl > 1e-12 {
                tg = [tg[0] / tl, tg[1] / tl, tg[2] / tl];
            } else {
                // no UV gradient here (a degenerate UV patch): any unit vector orthogonal to the normal
                tg = if n[0].abs() < 0.9 { [1.0 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]] } else { [-n[1] * n[0], 1.0 - n[1] * n[1], -n[1] * n[2]] };
                let l = (tg[0] * tg[0] + tg[1] * tg[1] + tg[2] * tg[2]).sqrt();
                tg = [tg[0] / l, tg[1] / l, tg[2] / l];
            }
            let b = [tacc[3 * rv], tacc[3 * rv + 1], tacc[3 * rv + 2]];
            let c = [n[1] * tg[2] - n[2] * tg[1], n[2] * tg[0] - n[0] * tg[2], n[0] * tg[1] - n[1] * tg[0]];
            let hand = if c[0] * b[0] + c[1] * b[1] + c[2] * b[2] < 0.0 { -1.0 } else { 1.0 };
            self.position[3 * rv..3 * rv + 3].copy_from_slice(&pos);
            self.normal[3 * rv..3 * rv + 3].copy_from_slice(&n);
            self.tangent[4 * rv..4 * rv + 4].copy_from_slice(&[tg[0], tg[1], tg[2], hand]);
            for x in pos.iter().chain(&n).chain(&tg) {
                h = hash32(h ^ x.to_bits());
            }
            h = hash32(h ^ (hand as f32).to_bits());
        }
        h
    }
}
