//! The core without a browser, for checking it and timing it:
//!
//!   npm run test:core -- <in.obj | blob> <out-prefix> <faces> [size] [quads|tris] [smooth]
//!
//! `blob` is a made-up model: a lumpy ball with UVs and a painted texture, so the bake has something to carry over.
//! Writes <out-prefix>.obj (the new faces, quads kept, with UVs and normals) and the baked textures as
//! <out-prefix>_color.png, _normal.png, _orm.png; prints each stage's counts and time.

use remesh_core::Remesher;
use std::fs::File;
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::time::Instant;

fn load_obj(path: &str) -> (Vec<f32>, Vec<u32>) {
    let mut pos = Vec::new();
    let mut idx = Vec::new();
    for line in BufReader::new(File::open(path).expect("open obj")).lines() {
        let line = line.unwrap();
        let mut it = line.split_whitespace();
        match it.next() {
            Some("v") => pos.extend(it.take(3).map(|s| s.parse::<f32>().unwrap())),
            Some("f") => {
                let n = (pos.len() / 3) as i64;
                let v: Vec<u32> = it
                    .map(|s| {
                        let i: i64 = s.split('/').next().unwrap().parse().unwrap();
                        (if i < 0 { n + i } else { i - 1 }) as u32
                    })
                    .collect();
                for k in 1..v.len().saturating_sub(1) {
                    idx.extend([v[0], v[k], v[k + 1]]);
                }
            }
            _ => {}
        }
    }
    (pos, idx)
}

/// a lumpy ball: positions, normals (left for the core to work out), UVs, indices, and a texture
fn blob(r: &mut Remesher) {
    // (BLOB_RES=n for n x n/2 squares: 384 by default, 147,000 triangles; 1100 is 1.2 million)
    let nu = std::env::var("BLOB_RES").ok().and_then(|s| s.parse::<usize>().ok()).unwrap_or(384);
    let nv = nu / 2;
    let mut pos = Vec::new();
    let mut uv = Vec::new();
    let mut idx = Vec::new();
    for j in 0..=nv {
        for i in 0..=nu {
            let (u, v) = (i as f32 / nu as f32, j as f32 / nv as f32);
            let (th, ph) = (u * std::f32::consts::TAU, v * std::f32::consts::PI);
            let d = [ph.sin() * th.cos(), ph.cos(), ph.sin() * th.sin()];
            let bump = 0.12 * (d[0] * 5.0).sin() * (d[1] * 4.0).cos() + 0.07 * (d[2] * 9.0 + d[0] * 3.0).sin() + 0.02 * (d[1] * 40.0).sin() * (th * 12.0).sin() * ph.sin();
            let rad = 1.0 + bump;
            pos.extend([d[0] * rad, d[1] * rad * 1.25, d[2] * rad]);
            uv.extend([u, v]);
        }
    }
    let w = (nu + 1) as u32;
    for j in 0..nv as u32 {
        for i in 0..nu as u32 {
            let (a, b, c, d) = (j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i);
            idx.extend([a, b, c, a, c, d]);
        }
    }
    let tri_mat = vec![0u32; idx.len() / 3];
    r.set_geometry(&pos, &[], &uv, &[], &idx, &tri_mat);
    // the paint: a grid of cells, each its own colour, with dark lines between and a stripe across
    let s = 1024usize;
    let mut tex = vec![0u8; s * s * 4];
    for y in 0..s {
        for x in 0..s {
            let (cx, cy) = (x * 16 / s, y * 8 / s);
            let h = (cx * 37 + cy * 91) % 255;
            let mut c = [(h * 3 % 200 + 40) as u8, ((h * 7) % 180 + 50) as u8, ((h * 13) % 160 + 60) as u8];
            let (fx, fy) = ((x * 16) % s, (y * 8) % s);
            if fx < s / 16 || fy < s / 16 {
                c = [20, 20, 24];
            }
            if (x + y) % 128 < 6 {
                c = [250, 240, 200];
            }
            let o = (y * s + x) * 4;
            tex[o..o + 4].copy_from_slice(&[c[0], c[1], c[2], 255]);
        }
    }
    let t = r.add_texture(s as u32, s as u32, &tex, false, 0, 1, 0.0, 0.0, 1.0, 1.0);
    r.add_material(&[1.0, 1.0, 1.0, 1.0, 0.0, 0.6, 0.0, 0.0, 0.0, 1.0, t as f32, -1.0, -1.0, -1.0, -1.0, 0.0, 0.5, -1.0]);
}

fn crc32(data: &[u8], mut c: u32) -> u32 {
    for &b in data {
        c ^= b as u32;
        for _ in 0..8 {
            c = if c & 1 != 0 { 0xedb8_8320 ^ (c >> 1) } else { c >> 1 };
        }
    }
    c
}

/// an uncompressed PNG (RGBA)
fn write_png(path: &str, w: usize, h: usize, rgba: &[u8]) {
    let mut raw = Vec::with_capacity((w * 4 + 1) * h);
    for y in 0..h {
        raw.push(0);
        raw.extend_from_slice(&rgba[y * w * 4..(y + 1) * w * 4]);
    }
    let mut z = vec![0x78, 0x01];
    let (mut a, mut b) = (1u32, 0u32);
    for chunk in raw.chunks(65535) {
        for &v in chunk {
            a = (a + v as u32) % 65521;
            b = (b + a) % 65521;
        }
    }
    let n = raw.chunks(65535).count();
    for (i, chunk) in raw.chunks(65535).enumerate() {
        z.push((i + 1 == n) as u8);
        z.extend_from_slice(&(chunk.len() as u16).to_le_bytes());
        z.extend_from_slice(&(!(chunk.len() as u16)).to_le_bytes());
        z.extend_from_slice(chunk);
    }
    z.extend_from_slice(&((b << 16) | a).to_be_bytes());
    let mut head = Vec::new();
    head.extend_from_slice(&(w as u32).to_be_bytes());
    head.extend_from_slice(&(h as u32).to_be_bytes());
    head.extend_from_slice(&[8, 6, 0, 0, 0]);
    let mut f = BufWriter::new(File::create(path).expect("create png"));
    f.write_all(&[0x89u8, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]).unwrap();
    let mut put = |kind: &[u8; 4], data: &[u8]| {
        f.write_all(&(data.len() as u32).to_be_bytes()).unwrap();
        f.write_all(kind).unwrap();
        f.write_all(data).unwrap();
        let c = crc32(data, crc32(kind, 0xffff_ffff)) ^ 0xffff_ffff;
        f.write_all(&c.to_be_bytes()).unwrap();
    };
    put(b"IHDR", &head);
    put(b"IDAT", &z);
    put(b"IEND", &[]);
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    if a.len() < 4 {
        eprintln!("usage: cli <in.obj | blob> <out-prefix> <faces> [size=1024] [quads|tris] [smooth=2]");
        std::process::exit(2);
    }
    let (inp, out, target) = (&a[1], &a[2], a[3].parse::<u32>().expect("faces"));
    let size: u32 = a.get(4).map_or(1024, |s| s.parse().expect("size"));
    let quads = a.get(5).map_or(true, |s| s != "tris");
    let smooth: u32 = a.get(6).map_or(2, |s| s.parse().expect("smooth"));

    let mut r = Remesher::new();
    if inp == "blob" {
        blob(&mut r);
    } else {
        let (pos, idx) = load_obj(inp);
        let tri_mat = vec![0u32; idx.len() / 3];
        r.set_geometry(&pos, &[], &[], &[], &idx, &tri_mat);
        r.add_material(&[0.72, 0.6, 0.5, 1.0, 0.0, 0.7]);
    }
    let t = Instant::now();
    println!("prepare  {:>6} ms  {}", 0, r.prepare().replace("{\"", "{ \""));
    let prep = t.elapsed().as_millis();
    let t = Instant::now();
    let res = if quads { r.remesh_quads(target, smooth, 1336) } else { r.decimate(target, 40.0) };
    let json = match res {
        Ok(j) => j,
        Err(e) => {
            eprintln!("failed: {e}");
            std::process::exit(1);
        }
    };
    println!("remesh   {:>6} ms  {}", t.elapsed().as_millis(), json);
    let t = Instant::now();
    let pad = 4.0 / size as f32;
    println!("unwrap   {:>6} ms  {}", t.elapsed().as_millis(), r.unwrap(50.0, if quads { 180.0 } else { 40.0 }, pad));
    let t = Instant::now();
    r.bake_begin(size, 1, 1.5);
    while r.bake_step(64) < 1.0 {}
    let bake = r.bake_finish((size / 128).max(4));
    println!("bake     {:>6} ms  {}", t.elapsed().as_millis(), bake);
    println!("(prepare took {prep} ms)");

    if let Some(dir) = std::path::Path::new(out).parent() {
        std::fs::create_dir_all(dir).expect("create the output folder");
    }
    let (pos, nrm, uv, faces) = (r.positions(), r.normals(), r.uvs(), r.faces());
    let mut f = BufWriter::new(File::create(format!("{out}.obj")).expect("create obj"));
    for p in pos.chunks(3) {
        writeln!(f, "v {} {} {}", p[0], p[1], p[2]).unwrap();
    }
    for p in uv.chunks(2) {
        writeln!(f, "vt {} {}", p[0], 1.0 - p[1]).unwrap();
    }
    for p in nrm.chunks(3) {
        writeln!(f, "vn {} {} {}", p[0], p[1], p[2]).unwrap();
    }
    for q in faces.chunks(4) {
        write!(f, "f").unwrap();
        for &i in q {
            if i != u32::MAX {
                write!(f, " {0}/{0}/{0}", i + 1).unwrap();
            }
        }
        writeln!(f).unwrap();
    }
    let s = size as usize;
    write_png(&format!("{out}_color.png"), s, s, &r.take_color());
    write_png(&format!("{out}_normal.png"), s, s, &r.take_normal());
    write_png(&format!("{out}_orm.png"), s, s, &r.take_orm());
    println!("wrote {out}.obj and {out}_color.png, _normal.png, _orm.png");
}
