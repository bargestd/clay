//! Quad remeshing: Instant Meshes (Jakob, Tarini, Panozzo, Sorkine-Hornung 2015) through the `quadrs` crate, then
//! this crate's own cleaning, hole closing and relaxing (poly.rs).
//!
//! Instant Meshes solves a direction field and a position field over the surface and reads a quad-dominant mesh off
//! them; a pure quad mesh is that one with every face split once (a quad into four, a triangle into three). So the
//! field is solved at twice the edge length the count asks for.

use crate::math::v3;
use crate::poly::{clean, relax_project, CleanReport, PolyMesh, NONE};
use crate::source::Source;

pub fn quad_remesh(src: &Source, target: usize, smooth: u32, seed: u64) -> Result<(PolyMesh, CleanReport), String> {
    if src.wtris.is_empty() || !(src.area > 0.0) {
        return Err("the model has no surface to remesh".into());
    }
    let target = target.max(12);
    // N quads of edge e cover the area: e = sqrt(area / N); the field's edge is 2 e
    let scale = 2.0 * (src.area as f64 / target as f64).sqrt();
    // a very dense original (a scan) is first reduced to a few dozen triangles a quad: the fields are solved over
    // the input's vertices, so their cost is the input's size, and that many more add nothing a quad can show.
    // What comes out is still cleaned against, pulled onto and baked from the original itself.
    let dense = (target * 40).max(120_000);
    let reduced = if src.wtris.len() > dense * 3 / 2 { crate::decimate::decimate(src, dense, 180.0).ok() } else { None };
    let input = match &reduced {
        Some(m) => quadrs::Mesh {
            vertices: m.pos.iter().map(|p| quadrs::Vec3::new(p.x as f64, p.y as f64, p.z as f64)).collect(),
            faces: m.faces.iter().map(|t| vec![t[0] as usize, t[1] as usize, t[2] as usize]).collect(),
        },
        None => quadrs::Mesh {
            vertices: src.wpos.iter().map(|p| quadrs::Vec3::new(p.x as f64, p.y as f64, p.z as f64)).collect(),
            faces: src.wtris.iter().map(|t| vec![t[0] as usize, t[1] as usize, t[2] as usize]).collect(),
        },
    };
    let mut opt = quadrs::RemeshOptions::new(quadrs::RemeshTarget::EdgeLength(scale));
    opt.seed = Some(seed);
    let r = quadrs::remesh(&input, &opt).map_err(|e| e.to_string())?;
    let mut mesh = PolyMesh {
        pos: r.mesh.vertices.iter().map(|p| v3(p.x as f32, p.y as f32, p.z as f32)).collect(),
        faces: r
            .mesh
            .faces
            .iter()
            .filter(|f| f.len() == 3 || f.len() == 4)
            .map(|f| [f[0] as u32, f[1] as u32, f[2] as u32, if f.len() == 4 { f[3] as u32 } else { NONE }])
            .collect(),
    };
    if mesh.faces.is_empty() {
        return Err("the quad engine returned no faces: try a higher face count".into());
    }
    let rep = clean(&mut mesh, src, 400, true);
    relax_project(&mut mesh, src, smooth);
    Ok((mesh, rep))
}
