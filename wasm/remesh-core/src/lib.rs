//! Remesh core (wasm, in its own worker: src/worker.ts).
//!
//! A model goes in as the triangles, materials and textures the page read from a file; what comes out is a new mesh
//! of far fewer faces (quads, by Instant Meshes; or triangles, by edge collapse), new UVs, and the original's look
//! baked into textures for them. The stages, each a call so the page can show where it is and redo one alone:
//!
//!   set_geometry, add_texture, add_material, prepare    the original, welded, with its query tree (source.rs)
//!   remesh_quads | decimate                             the new faces, cleaned and pulled onto the original
//!                                                       (quad.rs, decimate.rs, poly.rs)
//!   unwrap                                              new UVs; the mesh as it is drawn and exported (atlas.rs)
//!   bake_begin, bake_step ..., bake_finish              the textures (bake.rs)
//!
//! Each stage answers with a line of JSON (its counts), and the arrays are read through the getters after it.

pub mod atlas;
pub mod bake;
pub mod bvh;
pub mod decimate;
pub mod math;
pub mod poly;
pub mod quad;
pub mod source;

use atlas::Unwrapped;
use bake::BakeJob;
use poly::{CleanReport, PolyMesh, NONE};
use source::{Material, Source, Texture};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Remesher {
    src: Source,
    poly: Option<PolyMesh>,
    out: Option<Unwrapped>,
    job: Option<BakeJob>,
}

impl Default for Remesher {
    fn default() -> Self {
        Self::new()
    }
}

fn clean_json(r: &CleanReport) -> String {
    format!(
        "\"dropped\":{},\"nonmanifold\":{},\"flipped\":{},\"stray\":{},\"holesFilled\":{}",
        r.dropped, r.nonmanifold, r.flipped, r.stray, r.holes_filled
    )
}

#[wasm_bindgen]
impl Remesher {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Remesher {
        Remesher { src: Source::default(), poly: None, out: None, job: None }
    }

    /// the original's triangles: positions (3 a vertex), and where the file has them normals (3), UVs (2) and
    /// colours (4, linear), else empty; three indices a triangle; a material number a triangle
    pub fn set_geometry(&mut self, pos: &[f32], nrm: &[f32], uv: &[f32], col: &[f32], idx: &[u32], tri_mat: &[u32]) {
        self.src.set_geometry(pos, nrm, uv, col, idx, tri_mat);
        self.poly = None;
        self.out = None;
        self.job = None;
    }

    pub fn clear_materials(&mut self) {
        self.src.materials.clear();
        self.src.textures.clear();
    }

    /// RGBA bytes, row 0 first; returns the texture's number for add_material
    #[allow(clippy::too_many_arguments)]
    pub fn add_texture(&mut self, w: u32, h: u32, data: &[u8], flip_v: bool, wrap_s: u8, wrap_t: u8, ox: f32, oy: f32, rx: f32, ry: f32) -> u32 {
        let (w, h) = (w as usize, h as usize);
        let ok = data.len() == w * h * 4;
        self.src.textures.push(Texture {
            w: if ok { w } else { 0 },
            h: if ok { h } else { 0 },
            data: if ok { data.to_vec() } else { Vec::new() },
            flip_v,
            wrap_s,
            wrap_t,
            offset: [ox, oy],
            repeat: [rx, ry],
        });
        self.src.textures.len() as u32 - 1
    }

    /// see source.rs Material::from_params for the order
    pub fn add_material(&mut self, params: &[f32]) -> u32 {
        self.src.materials.push(Material::from_params(params));
        self.src.materials.len() as u32 - 1
    }

    pub fn prepare(&mut self) -> String {
        self.src.prepare();
        let s = &self.src;
        format!(
            "{{\"vertices\":{},\"triangles\":{},\"welded\":{},\"area\":{},\"diag\":{},\"openEdges\":{},\"materials\":{},\"textures\":{}}}",
            s.pos.len(),
            s.tris.len(),
            s.wpos.len(),
            s.area,
            s.diag,
            s.boundary_edges,
            s.materials.len(),
            s.textures.len()
        )
    }

    fn remeshed(&mut self, mesh: PolyMesh, rep: &CleanReport) -> String {
        let (dev_mean, dev_max) = poly::deviation(&mesh, &self.src);
        let (open, nonmanifold) = mesh.open_and_nonmanifold();
        let json = format!(
            "{{\"faces\":{},\"quads\":{},\"tris\":{},\"vertices\":{},\"openEdges\":{},\"nonManifoldEdges\":{},\"meanEdge\":{},\"deviation\":{},\"deviationMax\":{},\"areaRatio\":{},{}}}",
            mesh.faces.len(),
            mesh.quads(),
            mesh.tris(),
            mesh.pos.len(),
            open,
            nonmanifold,
            mesh.mean_edge(),
            dev_mean,
            dev_max,
            mesh.area() / self.src.area.max(1e-30),
            clean_json(rep)
        );
        self.poly = Some(mesh);
        self.out = None;
        self.job = None;
        json
    }

    /// about `target` quads, following the surface's directions; `smooth` rounds of relaxing
    pub fn remesh_quads(&mut self, target: u32, smooth: u32, seed: u32) -> Result<String, String> {
        if self.src.bvh.is_none() {
            self.src.prepare();
        }
        let (mesh, rep) = quad::quad_remesh(&self.src, target as usize, smooth, seed as u64 + 1)?;
        Ok(self.remeshed(mesh, &rep))
    }

    /// about `target` triangles, by collapsing the edges that change the shape least; edges sharper than
    /// `crease_deg` are kept sharp
    pub fn decimate(&mut self, target: u32, crease_deg: f32) -> Result<String, String> {
        if self.src.bvh.is_none() {
            self.src.prepare();
        }
        let mut mesh = decimate::decimate(&self.src, target as usize, crease_deg)?;
        let rep = poly::clean(&mut mesh, &self.src, 0, false);
        Ok(self.remeshed(mesh, &rep))
    }

    /// new UVs: `angle` is how far a face may lean from its chart's direction (degrees), `crease` the angle above
    /// which an edge is shaded sharp (180: none), `pad` the gap between charts as a share of the atlas's side
    pub fn unwrap(&mut self, angle: f32, crease: f32, pad: f32) -> String {
        let Some(mesh) = &self.poly else { return "{}".into() };
        let out = atlas::unwrap(mesh, angle, crease, pad);
        let json = format!(
            "{{\"vertices\":{},\"triangles\":{},\"charts\":{},\"fill\":{},\"scale\":{}}}",
            out.pos.len(),
            out.tris.len(),
            out.charts,
            out.fill,
            out.scale
        );
        self.out = Some(out);
        self.job = None;
        json
    }

    /// `size`: the textures' side; `samples`: 1 or 4 a texel; `reach`: how far along the normal the original is
    /// looked for, in the new mesh's mean edge lengths
    pub fn bake_begin(&mut self, size: u32, samples: u32, reach: f32) {
        let (Some(out), Some(mesh)) = (&self.out, &self.poly) else { return };
        let max_dist = (mesh.mean_edge() * reach.max(0.1)).max(self.src.diag * 0.004);
        self.job = Some(BakeJob::begin(out, size as usize, samples as usize, max_dist));
    }

    /// the next `rows` rows; the share done (1 when there is nothing to bake)
    pub fn bake_step(&mut self, rows: u32) -> f32 {
        match (&mut self.job, &self.out) {
            (Some(job), Some(out)) => job.step(&self.src, out, rows as usize),
            _ => 1.0,
        }
    }

    pub fn bake_finish(&mut self, dilate: u32) -> String {
        let Some(job) = &mut self.job else { return "{}".into() };
        job.finish(dilate as usize);
        format!(
            "{{\"size\":{},\"covered\":{},\"coverage\":{},\"fallback\":{},\"alpha\":{},\"emissive\":{}}}",
            job.size,
            job.covered,
            job.covered as f64 / (job.size * job.size) as f64,
            job.fallback,
            job.any_alpha,
            job.any_emissive
        )
    }

    // the new mesh, as it is drawn (after unwrap)
    pub fn positions(&self) -> Vec<f32> {
        self.out.as_ref().map_or(Vec::new(), |o| o.pos.iter().flat_map(|p| [p.x, p.y, p.z]).collect())
    }
    pub fn normals(&self) -> Vec<f32> {
        self.out.as_ref().map_or(Vec::new(), |o| o.nrm.iter().flat_map(|p| [p.x, p.y, p.z]).collect())
    }
    pub fn uvs(&self) -> Vec<f32> {
        self.out.as_ref().map_or(Vec::new(), |o| o.uv.iter().flat_map(|p| [p[0], p[1]]).collect())
    }
    pub fn tangents(&self) -> Vec<f32> {
        self.out.as_ref().map_or(Vec::new(), |o| o.tan.iter().flat_map(|p| *p).collect())
    }
    pub fn indices(&self) -> Vec<u32> {
        self.out.as_ref().map_or(Vec::new(), |o| o.tris.iter().flat_map(|t| *t).collect())
    }
    /// the faces' edges, two vertices each
    pub fn wire(&self) -> Vec<u32> {
        self.out.as_ref().map_or(Vec::new(), |o| o.wire.clone())
    }
    /// four vertices a face; a triangle's fourth is 0xffffffff
    pub fn faces(&self) -> Vec<u32> {
        self.out.as_ref().map_or(Vec::new(), |o| o.faces.iter().flat_map(|f| *f).collect())
    }

    // the baked textures (RGBA, row 0 first): each is handed over, not copied, so it can be asked for once
    pub fn take_color(&mut self) -> Vec<u8> {
        self.job.as_mut().map_or(Vec::new(), |j| std::mem::take(&mut j.color))
    }
    pub fn take_normal(&mut self) -> Vec<u8> {
        self.job.as_mut().map_or(Vec::new(), |j| std::mem::take(&mut j.normal))
    }
    pub fn take_orm(&mut self) -> Vec<u8> {
        self.job.as_mut().map_or(Vec::new(), |j| std::mem::take(&mut j.orm))
    }
    pub fn take_emissive(&mut self) -> Vec<u8> {
        self.job.as_mut().map_or(Vec::new(), |j| std::mem::take(&mut j.emissive))
    }
}

impl Remesher {
    /// (for the native test tool: examples/cli.rs)
    pub fn source_mut(&mut self) -> &mut Source {
        &mut self.src
    }
    pub fn unwrapped(&self) -> Option<&Unwrapped> {
        self.out.as_ref()
    }
    pub fn poly(&self) -> Option<&PolyMesh> {
        self.poly.as_ref()
    }
    pub fn none() -> u32 {
        NONE
    }
}
