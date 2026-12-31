//! cargo run --release -p clay-replay -- <the frame's folder> [--picture=<file>] [--frames=<n>] [--checked] [--turns]
#[cfg(target_arch = "wasm32")] fn main() {}
#[cfg(not(target_arch = "wasm32"))] fn main() { here::main() }
#[cfg(not(target_arch = "wasm32"))] mod here {
use clay_replay::{features, Replay};
use std::{collections::VecDeque, time::Instant};
use wgpu::*;
fn mid(l: &mut [f64], at: f64) -> f64 { l.sort_by(f64::total_cmp); l[((l.len() - 1) as f64 * at) as usize] }
pub fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect(); let has = |k: &str| args.iter().any(|a| a == &format!("--{k}")); let get = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("--{k}=")).map(String::from)); let dir = args[0].clone(); let frames: usize = get("frames").map_or(0, |f| f.parse().unwrap());
    let inst = Instance::default(); let ad = pollster::block_on(inst.request_adapter(&RequestAdapterOptions { power_preference: PowerPreference::HighPerformance, ..Default::default() })).expect("no graphics card"); println!("{:?}", ad.get_info().name);
    let (dev, q) = pollster::block_on(ad.request_device(&DeviceDescriptor { required_features: features() & ad.features(), required_limits: Limits { max_vertex_buffers: get("buffers").map_or(ad.limits().max_vertex_buffers, |b| b.parse().unwrap()), ..ad.limits() }, ..Default::default() })).unwrap();
    let t0 = Instant::now(); let mut r = Replay::new(&dev, &q, &|f| std::fs::read(format!("{dir}/{f}")).unwrap_or_default(), has("checked")); for s in &r.said { println!("{s}"); } println!("ready in {:.1} s", t0.elapsed().as_secs_f64());
    let wait = |i: Option<SubmissionIndex>| { dev.poll(PollType::Wait { submission_index: i, timeout: None }).unwrap(); }; let c = r.frame(&dev, &q, None); q.submit([c]); wait(None);
    let save = |t: &Texture, p: String| {
        let (w, h) = (t.width(), t.height()); let z = t.format().block_copy_size(Some(TextureAspect::DepthOnly)).or(t.format().block_copy_size(None)).unwrap(); let row = (w * z).next_multiple_of(256); let b = dev.create_buffer(&BufferDescriptor { label: None, size: row as u64 * h as u64, usage: BufferUsages::COPY_DST | BufferUsages::MAP_READ, mapped_at_creation: false }); let mut e = dev.create_command_encoder(&Default::default());
        e.copy_texture_to_buffer(t.as_image_copy(), TexelCopyBufferInfo { buffer: &b, layout: TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(row), rows_per_image: None } }, Extent3d { depth_or_array_layers: 1, ..t.size() }); q.submit([e.finish()]); b.slice(..).map_async(MapMode::Read, |r| r.unwrap()); wait(None);
        let d = b.slice(..).get_mapped_range().unwrap(); let mut o = vec![]; for y in 0..h { o.extend_from_slice(&d[(y * row) as usize..(y * row + w * z) as usize]); } std::fs::write(p, o).unwrap();
    };
    // (--texture=16:<file>: one of the frame's own, its first level, to hold against tex/16.l0.0)
    if let Some(p) = get("picture") { save(&r.screen, p); } if let Some((k, p)) = get("texture").as_deref().and_then(|t| t.split_once(':')) { save(r.textures[k.parse::<usize>().unwrap()].as_ref().unwrap(), p.into()); }
    let np = r.passes().len() as u32; let set = dev.features().contains(Features::TIMESTAMP_QUERY).then(|| dev.create_query_set(&QuerySetDescriptor { label: None, ty: QueryType::Timestamp, count: np * 2 })); let told = dev.create_buffer(&BufferDescriptor { label: None, size: np as u64 * 16, usage: BufferUsages::QUERY_RESOLVE | BufferUsages::COPY_SRC, mapped_at_creation: false });
    if let Some(k) = get("upto") { r.upto = k.parse().unwrap(); } if has("steps") { for (k, s) in r.steps().iter().enumerate() { println!("{:3} {s}", k + 1); } }
    // a turn of `n` frames: how far apart they come and what the processor puts into each, all told
    let mut turn = |n: usize| {
        let warm = 30; let way = get("way").map_or(2, |w| w.parse().unwrap()); let (mut go, mut cpu) = (vec![], vec![]); let mut out = VecDeque::new(); let mut last = Instant::now();
        // two frames on their way at most, as a game on a screen has it
        for k in 0..n + warm { while out.len() >= way { wait(out.pop_front()); } let t = Instant::now(); if k >= warm { go.push((t - last).as_secs_f64() * 1e3); } last = t; let c = r.frame(&dev, &q, None); out.extend(q.submit([c])); if k >= warm { cpu.push(t.elapsed().as_secs_f64() * 1e3); } } wait(None);
        // the card's own clock, first to last
        let size = np as u64 * 16; let mut card = vec![]; for _ in 0..if set.is_some() { 12 } else { 0 } { let set = set.as_ref().unwrap(); let b = dev.create_buffer(&BufferDescriptor { label: None, size, usage: BufferUsages::COPY_DST | BufferUsages::MAP_READ, mapped_at_creation: false }); let c = r.frame(&dev, &q, Some((set, 0))); let mut e = dev.create_command_encoder(&Default::default()); e.resolve_query_set(set, 0..np * 2, &told, 0); e.copy_buffer_to_buffer(&told, 0, &b, 0, size); q.submit([c, e.finish()]); b.slice(..).map_async(MapMode::Read, |r| r.unwrap()); wait(None);
            let d = b.slice(..).get_mapped_range().unwrap(); let t: Vec<u64> = d.chunks_exact(8).map(|c| u64::from_le_bytes(c.try_into().unwrap())).collect(); card.push((t.iter().max().unwrap() - t.iter().min().unwrap()) as f64 * q.get_timestamp_period() as f64 / 1e6); }
        format!("{{\"ms\":{:.3},\"p99\":{:.3},\"cpu\":{:.3},\"card\":{:.3}}}", mid(&mut go, 0.5), mid(&mut go, 0.99), mid(&mut cpu, 0.5), if card.is_empty() { 0.0 } else { mid(&mut card, 0.5) })
    };
    if frames > 0 { println!("{}", turn(frames)); }
    // (for tools/race.mjs: a number of frames a line, until there are no more lines)
    if has("turns") { println!("ready"); for l in std::io::stdin().lines() { println!("{}", turn(l.unwrap().trim().parse().unwrap())); } }
}
}
