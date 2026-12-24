//! The AC units' middle level (src/render/acUnits.ts), 12 Dec 2026: Kobina's remesher run on each of his two AC
//! models (tools/houses/acunits.py writes the body without its fans as `<model>_src.bin`), the way its editor tab
//! runs it in triangles (src/editor/model/remesh.ts: decimate with creases kept, new UVs, the look baked), here
//! without a browser. His core is used as it is (wasm/remesh-core); only the reading and writing are here.
//!
//!   cargo run --release --manifest-path tools/houses/acremesh/Cargo.toml -- <dir> <model> <triangles> <size>
//!
//! `<dir>` holds `<model>_src.bin` and the texture layers as raw RGBA (tools/houses/acmid.py writes them:
//! albedo<k>.rgba 1024 px, normal<k>.rgba and orm<k>.rgba 512 px, k the layer a triangle names). Writes to `<dir>`:
//! `<model>_mid.bin` ("ACM1", u32 vertices, u32 indices, float32 positions xyz, normals xyz, uvs, u32 indices) and
//! `<model>_mid_{color,normal,orm}.rgba` (size x size), then prints the counts as JSON.

use remesh_core::Remesher;
use std::fs;

fn u32s(b: &[u8], at: usize, n: usize) -> Vec<u32> { (0..n).map(|i| u32::from_le_bytes(b[at + i * 4..at + i * 4 + 4].try_into().unwrap())).collect() }
fn f32s(b: &[u8], at: usize, n: usize) -> Vec<f32> { (0..n).map(|i| f32::from_le_bytes(b[at + i * 4..at + i * 4 + 4].try_into().unwrap())).collect() }

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (dir, model) = (&a[1], &a[2]);
    let target: u32 = a[3].parse().unwrap();
    let size: u32 = a[4].parse().unwrap();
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
    // a material a layer, in the order the layers come: his colour (with its cut-out alpha), normals, roughness and
    // metal from the layer's maps (green and blue, as the core reads them)
    let mut mat_of = std::collections::HashMap::new();
    for &k in &layers {
        let base = { let d = fs::read(format!("{dir}/albedo{k}.rgba")).unwrap(); r.add_texture(1024, 1024, &d, false, 0, 0, 0.0, 0.0, 1.0, 1.0) as f32 };
        let nrm = { let d = fs::read(format!("{dir}/normal{k}.rgba")).unwrap(); r.add_texture(512, 512, &d, false, 0, 0, 0.0, 0.0, 1.0, 1.0) as f32 };
        let orm = { let d = fs::read(format!("{dir}/orm{k}.rgba")).unwrap(); r.add_texture(512, 512, &d, false, 0, 0, 0.0, 0.0, 1.0, 1.0) as f32 };
        let m = r.add_material(&[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0, base, orm, nrm, -1.0, -1.0, 0.0, 0.5, orm]);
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
    fs::write(format!("{dir}/{model}_mid.bin"), out).unwrap();
    fs::write(format!("{dir}/{model}_mid_color.rgba"), r.take_color()).unwrap();
    fs::write(format!("{dir}/{model}_mid_normal.rgba"), r.take_normal()).unwrap();
    fs::write(format!("{dir}/{model}_mid_orm.rgba"), r.take_orm()).unwrap();
    println!("{{\"model\":\"{model}\",\"source\":{src},\"decimate\":{dec},\"unwrap\":{unwrap},\"bake\":{bake}}}");
}

