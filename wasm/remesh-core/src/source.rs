//! The model that was loaded: its triangles as the file had them (split at UV seams, with normals, UVs, colours),
//! its materials and textures, and what is worked out once for every later stage: positions welded into one surface
//! (what the remesher is given), the tree for nearest-point and ray queries, tangents for its normal maps.

use crate::bvh::{Bvh, Near};
use crate::math::{srgb_to_linear, v3, V3};
use std::collections::{HashMap, HashSet};

pub struct Texture {
    pub w: usize,
    pub h: usize,
    /// RGBA, 8 bits, row 0 first
    pub data: Vec<u8>,
    /// three's flipY: v 0 is the image's last row
    pub flip_v: bool,
    /// 0 repeat, 1 clamp, 2 mirror
    pub wrap_s: u8,
    pub wrap_t: u8,
    pub offset: [f32; 2],
    pub repeat: [f32; 2],
}

fn wrap(t: f32, mode: u8) -> f32 {
    match mode {
        1 => t.clamp(0.0, 1.0),
        2 => {
            let m = t.rem_euclid(2.0);
            if m > 1.0 {
                2.0 - m
            } else {
                m
            }
        }
        _ => t - t.floor(),
    }
}

impl Texture {
    #[inline]
    fn texel(&self, x: i32, y: i32) -> [f32; 4] {
        let xi = if self.wrap_s == 0 { x.rem_euclid(self.w as i32) } else { x.clamp(0, self.w as i32 - 1) } as usize;
        let yi = if self.wrap_t == 0 { y.rem_euclid(self.h as i32) } else { y.clamp(0, self.h as i32 - 1) } as usize;
        let k = (yi * self.w + xi) * 4;
        let d = &self.data[k..k + 4];
        [d[0] as f32, d[1] as f32, d[2] as f32, d[3] as f32]
    }

    /// bilinear, each channel 0..1, no colour conversion
    pub fn sample(&self, uv: [f32; 2]) -> [f32; 4] {
        if self.w == 0 || self.h == 0 {
            return [1.0; 4];
        }
        let u = uv[0] * self.repeat[0] + self.offset[0];
        let v = uv[1] * self.repeat[1] + self.offset[1];
        let v = if self.flip_v { 1.0 - v } else { v };
        let x = wrap(u, self.wrap_s) * self.w as f32 - 0.5;
        let y = wrap(v, self.wrap_t) * self.h as f32 - 0.5;
        let (x0, y0) = (x.floor(), y.floor());
        let (fx, fy) = (x - x0, y - y0);
        let (xi, yi) = (x0 as i32, y0 as i32);
        let (a, b, c, d) = (self.texel(xi, yi), self.texel(xi + 1, yi), self.texel(xi, yi + 1), self.texel(xi + 1, yi + 1));
        let mut out = [0.0f32; 4];
        for k in 0..4 {
            let top = a[k] + (b[k] - a[k]) * fx;
            let bot = c[k] + (d[k] - c[k]) * fx;
            out[k] = (top + (bot - top) * fy) * (1.0 / 255.0);
        }
        out
    }
}

#[derive(Clone)]
pub struct Material {
    pub base: [f32; 4],
    pub metallic: f32,
    pub roughness: f32,
    pub emissive: [f32; 3],
    pub normal_scale: f32,
    pub base_tex: i32,
    pub rough_tex: i32,
    pub metal_tex: i32,
    pub normal_tex: i32,
    pub emissive_tex: i32,
    pub occ_tex: i32,
    /// 0 opaque, 1 cut out at `alpha_cutoff`, 2 blended
    pub alpha_mode: u8,
    pub alpha_cutoff: f32,
}

impl Default for Material {
    fn default() -> Self {
        Material {
            base: [0.8, 0.8, 0.8, 1.0],
            metallic: 0.0,
            roughness: 0.8,
            emissive: [0.0; 3],
            normal_scale: 1.0,
            base_tex: -1,
            rough_tex: -1,
            metal_tex: -1,
            normal_tex: -1,
            emissive_tex: -1,
            occ_tex: -1,
            alpha_mode: 0,
            alpha_cutoff: 0.5,
        }
    }
}

impl Material {
    /// from the numbers the page sends (src/worker.ts materialParams): base rgba, metallic, roughness, emissive rgb,
    /// normal scale, then texture numbers (-1 for none): base, roughness, normal, emissive, occlusion; alpha mode,
    /// alpha cut-off, metalness texture
    pub fn from_params(p: &[f32]) -> Material {
        let g = |i: usize, d: f32| p.get(i).copied().unwrap_or(d);
        Material {
            base: [g(0, 0.8), g(1, 0.8), g(2, 0.8), g(3, 1.0)],
            metallic: g(4, 0.0),
            roughness: g(5, 0.8),
            emissive: [g(6, 0.0), g(7, 0.0), g(8, 0.0)],
            normal_scale: g(9, 1.0),
            base_tex: g(10, -1.0) as i32,
            rough_tex: g(11, -1.0) as i32,
            normal_tex: g(12, -1.0) as i32,
            emissive_tex: g(13, -1.0) as i32,
            occ_tex: g(14, -1.0) as i32,
            alpha_mode: g(15, 0.0) as u8,
            alpha_cutoff: g(16, 0.5),
            metal_tex: g(17, -1.0) as i32,
        }
    }
}

#[derive(Default)]
pub struct Source {
    pub pos: Vec<V3>,
    pub nrm: Vec<V3>,
    pub uv: Vec<[f32; 2]>,
    pub col: Vec<[f32; 4]>,
    /// xyz and the bitangent's sign, where a normal map needs them (else empty)
    pub tan: Vec<[f32; 4]>,
    pub tris: Vec<[u32; 3]>,
    pub tri_mat: Vec<u32>,
    pub materials: Vec<Material>,
    pub textures: Vec<Texture>,

    pub bvh: Option<Bvh>,
    pub lo: V3,
    pub hi: V3,
    pub diag: f32,
    pub area: f32,
    /// the surface with coincident vertices made one: what is remeshed
    pub wpos: Vec<V3>,
    pub wtris: Vec<[u32; 3]>,
    pub boundary_edges: usize,
    /// the welded surface's open edges, for telling an opening the model has from a hole the remesher left
    /// (each edge as a triangle with two corners the same)
    pub boundary: Option<Bvh>,
    pub srgb: Vec<f32>,
}

impl Source {
    pub fn set_geometry(&mut self, pos: &[f32], nrm: &[f32], uv: &[f32], col: &[f32], idx: &[u32], tri_mat: &[u32]) {
        let n = pos.len() / 3;
        self.pos = (0..n).map(|i| v3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])).collect();
        self.nrm = if nrm.len() == n * 3 { (0..n).map(|i| v3(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]).norm()).collect() } else { Vec::new() };
        self.uv = if uv.len() == n * 2 { (0..n).map(|i| [uv[i * 2], uv[i * 2 + 1]]).collect() } else { Vec::new() };
        self.col = if col.len() == n * 4 { (0..n).map(|i| [col[i * 4], col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3]]).collect() } else { Vec::new() };
        self.tris.clear();
        self.tri_mat.clear();
        for (t, c) in idx.chunks_exact(3).enumerate() {
            if (c[0] as usize) < n && (c[1] as usize) < n && (c[2] as usize) < n {
                self.tris.push([c[0], c[1], c[2]]);
                self.tri_mat.push(tri_mat.get(t).copied().unwrap_or(0));
            }
        }
        self.bvh = None;
    }

    /// weld, normals where the file had none, tangents where a normal map needs them, the query tree
    pub fn prepare(&mut self) {
        let mut lo = v3(f32::INFINITY, f32::INFINITY, f32::INFINITY);
        let mut hi = v3(f32::NEG_INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY);
        for p in &self.pos {
            if p.finite() {
                lo = lo.min(*p);
                hi = hi.max(*p);
            }
        }
        if self.pos.is_empty() {
            lo = V3::ZERO;
            hi = V3::ZERO;
        }
        self.lo = lo;
        self.hi = hi;
        self.diag = (hi - lo).len().max(1e-12);

        // weld: positions that round to the same cell of a grid a hundred-thousandth of the model's size
        let cell = 1.0 / (self.diag * 1e-5);
        let mut map: HashMap<[i32; 3], u32> = HashMap::with_capacity(self.pos.len());
        let mut weld = Vec::with_capacity(self.pos.len());
        self.wpos.clear();
        for p in &self.pos {
            let q = (*p - lo) * cell;
            let key = [q.x.round() as i32, q.y.round() as i32, q.z.round() as i32];
            let id = *map.entry(key).or_insert_with(|| {
                self.wpos.push(*p);
                self.wpos.len() as u32 - 1
            });
            weld.push(id);
        }
        let mut seen: HashSet<[u32; 3]> = HashSet::with_capacity(self.tris.len());
        self.wtris.clear();
        self.area = 0.0;
        for t in &self.tris {
            let w = [weld[t[0] as usize], weld[t[1] as usize], weld[t[2] as usize]];
            if w[0] == w[1] || w[1] == w[2] || w[0] == w[2] {
                continue;
            }
            let a = (self.wpos[w[1] as usize] - self.wpos[w[0] as usize]).cross(self.wpos[w[2] as usize] - self.wpos[w[0] as usize]).len() * 0.5;
            if !(a > 0.0) {
                continue;
            }
            let mut key = w;
            key.sort_unstable();
            if !seen.insert(key) {
                continue;
            }
            self.wtris.push(w);
            self.area += a;
        }

        // open edges of the welded surface (an edge with one triangle)
        let mut edges: HashMap<(u32, u32), u32> = HashMap::with_capacity(self.wtris.len() * 2);
        for t in &self.wtris {
            for k in 0..3 {
                let (a, b) = (t[k], t[(k + 1) % 3]);
                *edges.entry((a.min(b), a.max(b))).or_insert(0) += 1;
            }
        }
        let open: Vec<(u32, [V3; 3])> = edges
            .iter()
            .filter(|(_, &c)| c == 1)
            .enumerate()
            .map(|(i, (&(a, b), _))| (i as u32, [self.wpos[a as usize], self.wpos[b as usize], self.wpos[b as usize]]))
            .collect();
        self.boundary_edges = open.len();
        self.boundary = Some(Bvh::build(&open));

        if self.nrm.len() != self.pos.len() {
            let mut acc = vec![V3::ZERO; self.wpos.len()];
            for t in &self.tris {
                let n = (self.pos[t[1] as usize] - self.pos[t[0] as usize]).cross(self.pos[t[2] as usize] - self.pos[t[0] as usize]);
                for &i in t {
                    acc[weld[i as usize] as usize] += n;
                }
            }
            self.nrm = weld.iter().map(|&w| acc[w as usize].norm()).collect();
        }

        self.tan.clear();
        if self.uv.len() == self.pos.len() && self.materials.iter().any(|m| m.normal_tex >= 0) {
            self.tan = tangents(&self.pos, &self.nrm, &self.uv, &self.tris);
        }

        let items: Vec<(u32, [V3; 3])> = self
            .tris
            .iter()
            .enumerate()
            .filter_map(|(i, t)| {
                let c = [self.pos[t[0] as usize], self.pos[t[1] as usize], self.pos[t[2] as usize]];
                let ok = c.iter().all(|p| p.finite()) && (c[1] - c[0]).cross(c[2] - c[0]).len2() > 0.0;
                ok.then_some((i as u32, c))
            })
            .collect();
        self.bvh = Some(Bvh::build(&items));
        if self.srgb.is_empty() {
            self.srgb = (0..256).map(|i| srgb_to_linear(i as f32 / 255.0)).collect();
        }
    }

    pub fn closest(&self, p: V3, max_d: f32) -> Option<Near> {
        self.bvh.as_ref()?.closest(p, max_d * max_d)
    }

    /// how far a point is from the nearest open edge of the original, if within `max_d`
    pub fn boundary_dist(&self, p: V3, max_d: f32) -> Option<f32> {
        self.boundary.as_ref()?.closest(p, max_d * max_d).map(|h| h.d.sqrt())
    }

    pub fn geo_normal(&self, tri: u32) -> V3 {
        let t = self.tris[tri as usize];
        (self.pos[t[1] as usize] - self.pos[t[0] as usize]).cross(self.pos[t[2] as usize] - self.pos[t[0] as usize]).norm()
    }

    /// the shading normal the file gives at a point of a triangle (the face's own where that has no direction)
    pub fn normal_at(&self, h: &Near) -> V3 {
        let t = self.tris[h.tri as usize];
        let n = (self.nrm[t[0] as usize] * h.b[0] + self.nrm[t[1] as usize] * h.b[1] + self.nrm[t[2] as usize] * h.b[2]).norm();
        if n == V3::ZERO {
            self.geo_normal(h.tri)
        } else {
            n
        }
    }

    pub fn uv_at(&self, h: &Near) -> [f32; 2] {
        if self.uv.is_empty() {
            return [0.0, 0.0];
        }
        let t = self.tris[h.tri as usize];
        let (a, b, c) = (self.uv[t[0] as usize], self.uv[t[1] as usize], self.uv[t[2] as usize]);
        [a[0] * h.b[0] + b[0] * h.b[1] + c[0] * h.b[2], a[1] * h.b[0] + b[1] * h.b[1] + c[1] * h.b[2]]
    }

    pub fn tex(&self, id: i32, uv: [f32; 2]) -> Option<[f32; 4]> {
        if id < 0 {
            return None;
        }
        self.textures.get(id as usize).map(|t| t.sample(uv))
    }

    /// a colour texture's sample as linear RGB and its alpha
    pub fn tex_srgb(&self, id: i32, uv: [f32; 2]) -> Option<[f32; 4]> {
        self.tex(id, uv).map(|c| [srgb_to_linear(c[0]), srgb_to_linear(c[1]), srgb_to_linear(c[2]), c[3]])
    }
}

/// per-vertex tangents for a normal map, glTF's way: along +u, the bitangent along the image's up (v falling), its
/// sign in w
pub fn tangents(pos: &[V3], nrm: &[V3], uv: &[[f32; 2]], tris: &[[u32; 3]]) -> Vec<[f32; 4]> {
    let mut t_acc = vec![V3::ZERO; pos.len()];
    let mut b_acc = vec![V3::ZERO; pos.len()];
    for t in tris {
        let (i0, i1, i2) = (t[0] as usize, t[1] as usize, t[2] as usize);
        let e1 = pos[i1] - pos[i0];
        let e2 = pos[i2] - pos[i0];
        let (du1, dv1) = (uv[i1][0] - uv[i0][0], -(uv[i1][1] - uv[i0][1]));
        let (du2, dv2) = (uv[i2][0] - uv[i0][0], -(uv[i2][1] - uv[i0][1]));
        let det = du1 * dv2 - du2 * dv1;
        if det.abs() < 1e-20 {
            continue;
        }
        let r = 1.0 / det;
        // (not normalised: a triangle counts by its size)
        let tg = (e1 * dv2 - e2 * dv1) * r;
        let bt = (e2 * du1 - e1 * du2) * r;
        let (tg, bt) = (tg.norm() * e1.cross(e2).len(), bt.norm() * e1.cross(e2).len());
        for &i in &[i0, i1, i2] {
            t_acc[i] += tg;
            b_acc[i] += bt;
        }
    }
    (0..pos.len())
        .map(|i| {
            let n = nrm[i];
            let mut t = (t_acc[i] - n * n.dot(t_acc[i])).norm();
            if t == V3::ZERO {
                t = n.basis().0;
            }
            let w = if n.cross(t).dot(b_acc[i]) < 0.0 { -1.0 } else { 1.0 };
            [t.x, t.y, t.z, w]
        })
        .collect()
}
