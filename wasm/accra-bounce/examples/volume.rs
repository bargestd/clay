//! cargo run --release --example volume -- <scene.bin> <out.bin> <spacing m, or 1x0.5: along and up> <paths>      (tools/mall/bake.mjs calls it)
//! scene.bin: u32 triangles, u32 numbers of lamps, six f32 the box; the triangles' corners (9 f32 each), their colours (3 f32 each), the lamps (DEF f32 each)
//! out.bin: 'BLV1', three u32 the points each way, six f32 the box of the points, then four blocks (red, green, blue, the sky) of four half floats a point
use accra_bounce::{bvh::Scene, half, volume::volume};
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let b = std::fs::read(&a[1]).unwrap();
    let f: Vec<f32> = b[8..].chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect();
    let u = |i: usize| u32::from_le_bytes(b[i * 4..i * 4 + 4].try_into().unwrap()) as usize;
    let (t, d, gap, paths) = (u(0), u(1), a[3].split('x').map(|v| v.parse::<f32>().unwrap()).collect::<Vec<_>>(), a[4].parse::<u32>().unwrap());
    let bx: [f32; 6] = f[..6].try_into().unwrap();
    let n = [0, 1, 2].map(|k| ((bx[k + 3] - bx[k]) / gap[if k == 1 { gap.len() - 1 } else { 0 }]).round() as usize + 1);
    let s = Scene::new(&f[6..6 + t * 9], &f[6 + t * 9..6 + t * 12], &vec![0; t]);
    let threads = std::thread::available_parallelism().map_or(4, |n| n.get().saturating_sub(3).max(1));
    let t0 = std::time::Instant::now();
    // ('all': the lamps' own light is baked too, not only what bounces)
    let whole = if a.get(5).is_some_and(|w| w == "all") { d } else { 0 };
    let mut v = volume(&s, &f[6 + t * 12..6 + t * 12 + d], whole, bx, n, paths, 6, threads);
    let m = n[0] * n[1] * n[2];
    // ('bleed=2': for places narrower than the points are apart, a bridge: a point far darker than what is beside it takes that, so many steps out)
    let steps = a.iter().find_map(|w| w.strip_prefix("bleed=")).map_or(0, |w| w.parse::<usize>().unwrap());
    accra_bounce::volume::bleed(&mut v, n, steps);
    let mut o = b"BLV1".to_vec();
    for k in n { o.extend((k as u32).to_le_bytes()); }
    for k in bx { o.extend(k.to_le_bytes()); }
    for c in 0..4 { for p in 0..m { for j in 0..4 { o.extend(half(v[p * 16 + c * 4 + j]).to_le_bytes()); } } }
    std::fs::write(&a[2], &o).unwrap();
    println!("{} triangles, {n:?} points, {paths} paths, {threads} threads: {:.1} s, {} bytes", t, t0.elapsed().as_secs_f32(), o.len());
}
