//! The corn cobs (tools/trade/stands/source.py), 19 Dec 2026: a cob of Kobina's corn model is about 630 kernels lying
//! against each other, 370,000 triangles with no skin over them, so no edge collapse makes one low cob of it. The low
//! cob is made from the kernels' measured outline with UVs of its own, and the kernels' look is baked onto it by his
//! remesher's own bake (wasm/remesh-core, used as it is): along the low surface's normal to the kernel there, its
//! colour, roughness, occlusion and normal in the low mesh's tangents.
//!
//!   standbake <low.bin> <source ACS1> <layers' dir> <size> <reach m> <out>
//!
//! low.bin: u32 vertices, u32 triangles, f32 positions xyz, normals xyz, uvs, u32 indices. Writes <out>_color.rgba,
//! <out>_normal.rgba, <out>_orm.rgba (size x size; the orm's alpha 255 where a triangle covers the texel).
use remesh_core::atlas::Unwrapped;
use remesh_core::bake::BakeJob;
use remesh_core::math::v3;
use remesh_core::source::{tangents, Material, Source, Texture};
use std::fs;

struct R(Vec<u8>, usize);
impl R {
    fn u(&mut self, n: usize) -> Vec<u32> { let v = (0..n).map(|i| u32::from_le_bytes(self.0[self.1 + i * 4..self.1 + i * 4 + 4].try_into().unwrap())).collect(); self.1 += n * 4; v }
    fn f(&mut self, n: usize) -> Vec<f32> { self.u(n).into_iter().map(f32::from_bits).collect() }
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let mut b = R(fs::read(&a[1]).unwrap(), 0);
    let (nv, nt) = (b.u(1)[0] as usize, b.u(1)[0] as usize);
    let v = |f: Vec<f32>| f.chunks_exact(3).map(|c| v3(c[0], c[1], c[2])).collect::<Vec<_>>();
    let mut out = Unwrapped::default();
    out.pos = v(b.f(nv * 3));
    out.nrm = v(b.f(nv * 3));
    out.uv = b.f(nv * 2).chunks_exact(2).map(|c| [c[0], c[1]]).collect();
    out.tris = b.u(nt * 3).chunks_exact(3).map(|c| [c[0], c[1], c[2]]).collect();
    out.tan = tangents(&out.pos, &out.nrm, &out.uv, &out.tris);

    let mut s = R(fs::read(&a[2]).unwrap(), 4);
    let (nv, nt) = (s.u(1)[0] as usize, s.u(1)[0] as usize);
    let (pos, uv, idx, layer) = (s.f(nv * 3), s.f(nv * 2), s.u(nt * 3), s.u(nt));
    let mut src = Source::default();
    let top = *layer.iter().max().unwrap();
    for k in 0..=top {
        for m in ["albedo", "normal", "orm"] {
            let d = fs::read(format!("{}/{m}{k}.rgba", a[3])).unwrap();
            let w = ((d.len() / 4) as f64).sqrt() as usize;
            src.textures.push(Texture { w, h: w, data: d, flip_v: false, wrap_s: 0, wrap_t: 0, offset: [0.0; 2], repeat: [1.0; 2] });
        }
        let t = k as f32 * 3.0;
        src.materials.push(Material::from_params(&[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0, t, t + 2.0, t + 1.0, -1.0, t + 2.0, 2.0, 0.5, t + 2.0]));
    }
    src.set_geometry(&pos, &[], &uv, &[], &idx, &layer);
    src.prepare();
    let size: usize = a[4].parse().unwrap();
    let mut job = BakeJob::begin(&out, size, 4, a[5].parse().unwrap());
    while job.step(&src, &out, 64) < 1.0 {}
    for (n, d) in [("color", &job.color), ("normal", &job.normal), ("orm", &job.orm)] { fs::write(format!("{}_{n}.rgba", a[6]), d).unwrap(); }
    println!("{} triangles onto {}; {} texels, {} by the nearest point", nt, out.tris.len(), job.covered, job.fallback);
}
