//! The waste bins' levels (src/render/wasteBins.ts), 14 Dec 2026: Kobina's remesher run on each of his bin models
//! (tools/houses/bins.py writes `<model>_src.bin`), the way its editor tab runs it in triangles (src/editor/model/
//! remesh.ts: decimate with creases kept, new UVs, the look baked), here without a browser. His core is used as it is
//! (wasm/remesh-core); only the reading and writing are here. A copy of tools/houses/acremesh with two changes:
//!
//!   - the colour's alpha is baked as it is (alpha mode 2): it carries the bins' paint mask (tools/houses/bintex.py),
//!     which acremesh's mode 0 would bake to 1;
//!   - the source textures may be any square size (read from the files' lengths), and the occlusion is baked from the
//!     ORM's red.
//!
//!   cargo run --release --manifest-path tools/houses/binremesh/Cargo.toml -- <dir> <model> <triangles> <size> <tag>
//!
//! `<dir>` holds `<model>_src.bin` and the layers as raw RGBA (albedo<k>.rgba, normal<k>.rgba, orm<k>.rgba, k the
//! layer a triangle names). Writes `<model>_<tag>.bin` ("ACM1", u32 vertices, u32 indices, float32 positions xyz,
//! normals xyz, uvs, u32 indices) and `<model>_<tag>_{color,normal,orm}.rgba` (size x size), then prints the counts as
//! JSON.

use remesh_core::Remesher;
use std::fs;

fn u32s(b: &[u8], at: usize, n: usize) -> Vec<u32> { (0..n).map(|i| u32::from_le_bytes(b[at + i * 4..at + i * 4 + 4].try_into().unwrap())).collect() }
fn f32s(b: &[u8], at: usize, n: usize) -> Vec<f32> { (0..n).map(|i| f32::from_le_bytes(b[at + i * 4..at + i * 4 + 4].try_into().unwrap())).collect() }

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (dir, model) = (&a[1], &a[2]);
    let target: u32 = a[3].parse().unwrap();
    let size: u32 = a[4].parse().unwrap();
    let tag = &a[5];
    let b = fs::read(format!("{dir}/{model}_src.bin")).expect("source");
    assert_eq!(&b[0..4], b"ACS1");
    let (nv, nt) = (u32s(&b, 4, 1)[0] as usize, u32s(&b, 8, 1)[0] as usize);
    let mut at = 12;
    let pos = f32s(&b, at, nv * 3); at += nv * 12;
    let uv = f32s(&b, at, nv * 2); at += nv * 8;
    let idx = u32s(&b, at, nt * 3); at += nt * 12;
    let tri_layer = u32s(&b, at, nt);
    let mut layers: Vec<u32> = tri_layer.clone();
    layers.sort();
    layers.dedup();

    let mut r = Remesher::new();
    r.clear_materials();
    let mut mat_of = std::collections::HashMap::new();
    for &k in &layers {
        let mut tex = |name: &str| {
            let d = fs::read(format!("{dir}/{name}{k}.rgba")).unwrap();
            let s = ((d.len() / 4) as f64).sqrt() as u32;
            // (wrap 0, repeat: the OBJ bin's UVs run past 1)
            r.add_texture(s, s, &d, false, 0, 0, 0.0, 0.0, 1.0, 1.0) as f32
        };
        let (base, nrm, orm) = (tex("albedo"), tex("normal"), tex("orm"));
        // base rgba, metal, rough, emissive, normal scale, base, rough tex, normal tex, emissive tex, occ tex, alpha mode 2
        // (as it is), cutoff, metal tex
        let m = r.add_material(&[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0, base, orm, nrm, -1.0, orm, 2.0, 0.5, orm]);
        mat_of.insert(k, m);
    }
    let tri_mat: Vec<u32> = tri_layer.iter().map(|k| mat_of[k]).collect();
    r.set_geometry(&pos, &[], &uv, &[], &idx, &tri_mat);
    let src = r.prepare();
    let dec = r.decimate(target, 40.0).expect("decimate");
    let unwrap = r.unwrap(50.0, 40.0, 4.0 / size as f32);
    r.bake_begin(size, 4, 1.5);
    while r.bake_step(64) < 1.0 {}
    let bake = r.bake_finish((size / 128).max(4));
    let (p, n, t, i) = (r.positions(), r.normals(), r.uvs(), r.indices());
    let mut out = Vec::new();
    out.extend_from_slice(b"ACM1");
    out.extend_from_slice(&((p.len() / 3) as u32).to_le_bytes());
    out.extend_from_slice(&(i.len() as u32).to_le_bytes());
    for v in p.iter().chain(n.iter()).chain(t.iter()) { out.extend_from_slice(&v.to_le_bytes()); }
    for v in &i { out.extend_from_slice(&v.to_le_bytes()); }
    fs::write(format!("{dir}/{model}_{tag}.bin"), out).unwrap();
    fs::write(format!("{dir}/{model}_{tag}_color.rgba"), r.take_color()).unwrap();
    fs::write(format!("{dir}/{model}_{tag}_normal.rgba"), r.take_normal()).unwrap();
    fs::write(format!("{dir}/{model}_{tag}_orm.rgba"), r.take_orm()).unwrap();
    println!("{{\"model\":\"{model}\",\"tag\":\"{tag}\",\"source\":{src},\"decimate\":{dec},\"unwrap\":{unwrap},\"bake\":{bake}}}");
}
