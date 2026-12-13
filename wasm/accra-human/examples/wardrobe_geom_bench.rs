//! The Wardrobe's kernel bench (PROMPT B8; ADR-0016): the BVH (build, refit, closest, k nearest, radius, rays), the
//! signed distance, the conjugate gradient on garment-sized systems and Kabsch, on hm08 and the body cage at the
//! sizes the fit uses. Native, one thread; the worker's wasm is slower by a factor the Phase J bench measures.
//!   cargo run --release --locked --example wardrobe_geom_bench -- [out.json]
//! Each figure is the median of 5 runs.

use accra_human::wardrobe::body::Cage;
use accra_human::wardrobe::geom::{
    base_triangles, bvh::Bvh, cg::Dirichlet, laplacian, sdf::Sdf, svd3, vec::*,
};
use std::time::Instant;

const PACK: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/human/");

struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        z ^ (z >> 31)
    }
    fn unit(&mut self) -> f32 {
        (self.next() >> 40) as f32 / (1u64 << 24) as f32
    }
    fn signed(&mut self) -> f32 {
        2.0 * self.unit() - 1.0
    }
}

fn median(mut f: impl FnMut() -> f64) -> f64 {
    let mut t: Vec<f64> = (0..5).map(|_| f()).collect();
    t.sort_by(f64::total_cmp);
    t[2]
}

fn time(f: impl FnOnce()) -> f64 {
    let t = Instant::now();
    f();
    t.elapsed().as_secs_f64() * 1e3
}

/// points near a mesh: on its triangles, pushed off by up to `spread`
fn points(pos: &[f32], tris: &[[u32; 3]], n: usize, spread: f32, rng: &mut Rng) -> Vec<V3> {
    (0..n)
        .map(|_| {
            let t = tris[(rng.next() % tris.len() as u64) as usize];
            let (u, v) = (rng.unit(), rng.unit());
            let (u, v) = if u + v > 1.0 { (1.0 - u, 1.0 - v) } else { (u, v) };
            let q = bary(get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize), [1.0 - u - v, u, v]);
            add(q, [rng.signed() * spread, rng.signed() * spread, rng.signed() * spread])
        })
        .collect()
}

fn main() {
    let out = std::env::args().nth(1);
    let base = accra_human::pack::read_base(&std::fs::read(format!("{PACK}base.bin")).unwrap()).unwrap();
    let tris = base_triangles(&base.faces);
    let pos = base.pos;
    let cage = Cage::read(&std::fs::read(format!("{PACK}cage.bin")).unwrap()).unwrap();
    let mut cpos = Vec::new();
    cage.gather(&pos, &mut cpos);
    let mut rng = Rng(2026);
    let q = 20_000;
    let pts = points(&pos, &tris, q, 0.05, &mut rng);
    let mut rows: Vec<(String, f64, String)> = Vec::new();
    let mut row = |name: &str, ms: f64, note: String| {
        println!("{name:<44} {ms:>9.3} ms  {note}");
        rows.push((name.to_string(), ms, note));
    };

    // ---- B1 on the body
    let build = median(|| time(|| drop(Bvh::new(&pos, &tris))));
    let mut bvh = Bvh::new(&pos, &tris);
    row("bvh build, hm08 (26,756 triangles)", build, format!("depth {}", bvh.depth()));
    let moved: Vec<f32> = pos.iter().map(|x| x * 1.03).collect();
    let refit = median(|| time(|| bvh.refit(&moved)));
    bvh.refit(&pos);
    row("bvh refit, hm08", refit, String::new());
    let mut sink = 0.0f32;
    let ms = median(|| time(|| pts.iter().for_each(|&p| sink += bvh.closest(p, f32::INFINITY).unwrap().d2)));
    row("closest, 20,000 points within 5 cm of hm08", ms, format!("{:.3} µs a query", ms * 1e3 / q as f64));
    let ms = median(|| time(|| pts.iter().for_each(|&p| sink += bvh.closest(p, 0.02 * 0.02).map_or(0.0, |n| n.d2))));
    row("closest within 2 cm, 20,000 points", ms, format!("{:.3} µs a query", ms * 1e3 / q as f64));
    let mut near = Vec::new();
    let mut count = 0usize;
    let ms = median(|| {
        count = 0;
        time(|| {
            for &p in &pts {
                bvh.within(p, 0.03, |_| true, &mut near);
                count += near.len();
            }
        })
    });
    row("within 3 cm, 20,000 points", ms, format!("{:.3} µs a query, {:.1} triangles each", ms * 1e3 / q as f64, count as f64 / q as f64));
    let mut hits = 0;
    let ms = median(|| {
        hits = 0;
        time(|| {
            for &p in &pts {
                // outward from near the body, as §7.8's hide-mask rays are cast
                if bvh.ray(p, normalize([p[0], 0.0, p[2]]), 0.04, |_, _| true).is_some() {
                    hits += 1;
                }
            }
        })
    });
    row("ray, 4 cm, 20,000 rays", ms, format!("{:.3} µs a ray, {hits} hits", ms * 1e3 / q as f64));

    // ---- B1 on the cage: the anchors (§7.2)
    let ctris: Vec<[u32; 3]> = cage.tris.clone();
    let cbvh = Bvh::new(&cpos, &ctris);
    let ms = median(|| time(|| pts.iter().for_each(|&p| {
        cbvh.nearest_k(p, 4, 0.08 * 0.08, |_| true, &mut near);
        sink += near.len() as f32;
    })));
    row("nearest 4 within 8 cm on the cage, 20,000", ms, format!("{:.3} µs a query ({} triangles)", ms * 1e3 / q as f64, ctris.len()));

    // ---- B6
    let sdf_build = median(|| time(|| drop(Sdf::new(&pos, &tris))));
    let sdf = Sdf::new(&pos, &tris);
    row("sdf build, hm08", sdf_build, String::new());
    let mut inside = 0;
    let ms = median(|| {
        inside = 0;
        time(|| {
            for &p in &pts {
                if let Some((d, _)) = sdf.signed(p, 0.02) {
                    if d < 0.0 {
                        inside += 1;
                    }
                }
            }
        })
    });
    row("signed distance within 2 cm, 20,000 points", ms, format!("{:.3} µs a query, {inside} inside", ms * 1e3 / q as f64));

    // ---- B4: a 20,000-vertex garment-sized system (a 142 × 142 grid, cotangent L), weights pinned on 30 %
    let w = 142usize;
    let gpos: Vec<f32> = (0..w * w).flat_map(|i| [(i % w) as f32 * 0.004, (i / w) as f32 * 0.004, ((i % w) as f32 * 0.05).sin() * 0.01]).collect();
    let mut gtris = Vec::new();
    for y in 0..w - 1 {
        for x in 0..w - 1 {
            let v = (y * w + x) as u32;
            gtris.push([v, v + 1, v + w as u32 + 1]);
            gtris.push([v, v + w as u32 + 1, v + w as u32]);
        }
    }
    let l = laplacian::cotangent(&gpos, &gtris);
    let fixed: Vec<bool> = (0..w * w).map(|i| (rng.next() % 10) < 3 || i % w == 0).collect();
    let setup = median(|| time(|| drop(Dirichlet::new(&l, &fixed))));
    let mut dir = Dirichlet::new(&l, &fixed);
    row("inpainting set-up, 20,164 vertices, 30 % known", setup, format!("{} unknowns, {} non-zeros", dir.unknowns(), l.nnz()));
    let x0: Vec<f64> = (0..w * w).map(|i| if fixed[i] { (i % w) as f64 / w as f64 } else { 0.0 }).collect();
    let mut rep = None;
    let ms = median(|| {
        let mut x = x0.clone();
        time(|| rep = Some(dir.solve(&l, &mut x, None, 1e-8, 2000)))
    });
    let r = rep.unwrap();
    row("inpainting solve, one bone, tol 1e-8", ms, format!("{} iterations, residual {:.1e}", r.iterations, r.residual));
    let mut rep = None;
    let lb = laplacian::cotangent(&pos, &tris);
    let bfixed: Vec<bool> = (0..pos.len() / 3).map(|i| i % 4 == 0).collect();
    let mut bd = Dirichlet::new(&lb, &bfixed);
    let bx0: Vec<f64> = (0..pos.len() / 3).map(|i| if bfixed[i] { pos[3 * i + 1] as f64 } else { 0.0 }).collect();
    let ms = median(|| {
        let mut x = bx0.clone();
        time(|| rep = Some(bd.solve(&lb, &mut x, None, 1e-8, 2000)))
    });
    let r = rep.unwrap();
    row("Dirichlet solve on hm08, 25 % known", ms, format!("{} iterations, residual {:.1e}", r.iterations, r.residual));

    // ---- B5
    let groups: Vec<(Vec<V3>, Vec<V3>)> = (0..10_000)
        .map(|_| {
            let x: Vec<V3> = (0..12).map(|_| [rng.signed() * 0.01, rng.signed() * 0.01, rng.signed() * 0.002]).collect();
            let y = x.iter().map(|p| [p[1] + 0.1, -p[0], p[2] + 0.01]).collect();
            (x, y)
        })
        .collect();
    let ms = median(|| time(|| groups.iter().for_each(|(x, y)| sink += svd3::kabsch(x, y, Some((0.9, 1.1))).s as f32)));
    row("kabsch, 10,000 groups of 12 points", ms, format!("{:.3} µs a group", ms * 1e3 / 10_000.0));
    std::hint::black_box(sink);

    if let Some(out) = out {
        let body: Vec<String> = rows.iter().map(|(n, ms, note)| format!("  {{\"what\": {n:?}, \"ms\": {ms:.4}, \"note\": {note:?}}}")).collect();
        let json = format!("{{\n \"bench\": \"examples/wardrobe_geom_bench.rs\",\n \"native\": true,\n \"rows\": [\n{}\n ]\n}}\n", body.join(",\n"));
        if let Some(dir) = std::path::Path::new(&out).parent() {
            std::fs::create_dir_all(dir).unwrap();
        }
        std::fs::write(&out, json).unwrap();
        println!("→ {out}");
    }
}
