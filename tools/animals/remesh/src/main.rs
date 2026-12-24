//! The animals' levels (Kobina, 22 Dec 2026: "as usual remesh with tris to reduce tri count and still maintain shape",
//! "also good for LODs"): his remesher (wasm/remesh-core, used as it is) run on each model as its editor tab runs it in
//! triangles: decimate with creases kept, new UVs, the look baked. As tools/houses/binremesh, with every level made in one
//! run, each from the source itself, and one ORM picture for all.
//!
//!   cargo run --release --manifest-path tools/animals/remesh/Cargo.toml -- <dir> <model> <triangles>:<size> ...
//!
//! `<dir>` holds `<model>_src.bin` and `<model>_{albedo,normal,orm}<k>.rgba`. Writes `<model>_L<n>.bin` ("ACM1") and
//! `<model>_L<n>_{color,normal,orm}.rgba` a level.

use remesh_core::Remesher;
use std::fs;

fn u32s(b: &[u8], at: usize, n: usize) -> Vec<u32> { (0..n).map(|i| u32::from_le_bytes(b[at + i * 4..at + i * 4 + 4].try_into().unwrap())).collect() }
fn f32s(b: &[u8], at: usize, n: usize) -> Vec<f32> { (0..n).map(|i| f32::from_le_bytes(b[at + i * 4..at + i * 4 + 4].try_into().unwrap())).collect() }

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (dir, model) = (&a[1], &a[2]);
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

    std::thread::scope(|sc| for (lv, spec) in a[3..].iter().enumerate() { let (layers, pos, uv, idx, tri_layer) = (&layers, &pos, &uv, &idx, &tri_layer); sc.spawn(move || {
    let tag = &format!("L{lv}");
    let (t, s) = spec.split_once(':').unwrap();
    let (target, size): (u32, u32) = (t.parse().unwrap(), s.parse().unwrap());
    let mut r = Remesher::new();
    r.clear_materials();
    let mut mat_of = std::collections::HashMap::new();
    for &k in layers {
        let mut tex = |name: &str| {
            let d = fs::read(format!("{dir}/{model}_{name}{k}.rgba")).unwrap();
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
    r.set_geometry(pos, &[], uv, &[], idx, &tri_mat);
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
    }); });
}
