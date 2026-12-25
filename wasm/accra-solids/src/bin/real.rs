//! Which closed buildings somebody gets into on the ground they really stand on. `plans` and `pick` walk each model on flat
//! ground at its own level: a stair whose foot hangs over that level, on land that rises to it (the grand stair of the
//! Conference Centre), is out of reach there and its building was taken for closed. Here every footprint `pick` left
//! closed is walked again as drawn, on the terrain and the roads round it (tools/solids/world.mjs --ground).
//!   cargo run --release --bin real -- <pipeline/cache/solids> <spec|landmark> <world --ground>
//! Prints each walked in under a ceiling (`pick`'s own measure) or, of a landmark, walked over; tools/solids/choices.json
//! takes the ones that are open to the eye.
use accra_solids::city::{placed, City};
use accra_solids::items::{from_edge, inside, Items};
use accra_solids::reach::{Grid, Over, CELL};
use serde_json::Value;
use std::collections::HashSet;
use std::sync::{atomic::{AtomicUsize, Ordering}, Mutex};

const ROUND: f32 = 12.0;

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let (dir, kind) = (std::path::PathBuf::from(&a[0]), a[1].as_str());
    let its = Items::read(&dir, kind);
    let json = |p: std::path::PathBuf| -> Value { serde_json::from_slice(&std::fs::read(p).unwrap()).unwrap() };
    let picked: HashSet<String> = ["landmark", "spec"].iter().flat_map(|k| json(dir.join(format!("pick-{k}.json"))).as_array().unwrap().iter().map(|p| p["foot"].as_str().unwrap().to_string()).collect::<Vec<_>>()).collect();
    // (what stands under a fuel station's canopy, and what a hand-built model stands for, are not the street's)
    let taken: HashSet<String> = if kind == "spec" { ["fuel", "landmark"].iter().flat_map(|k| Items::read(&dir, k).list.into_iter().flat_map(|i| i.feet.into_iter().map(|f| f.id))).collect() } else { HashSet::new() };
    let on = json(format!("{}.on.json", a[2]).into());
    let drape: Vec<f32> = std::fs::read(format!("{}.drape.bin", a[2])).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
    let land = City::read(&a[2]);
    let only = std::env::var("ONLY").ok();
    let low = |v: &Value| v["low"].as_bool().unwrap_or(v["low"].is_string());
    let jobs: Vec<usize> = (0..its.list.len()).filter(|&i| { let it = &its.list[i]; !(kind == "landmark" && low(&it.meta)) && (std::env::var("WAY").is_ok() || it.feet.iter().any(|f| !picked.contains(&f.id) && !taken.contains(&f.id))) && only.as_ref().is_none_or(|o| o.split(';').any(|v| v == it.id)) }).collect();
    let (next, out) = (AtomicUsize::new(0), Mutex::new(Vec::<(f32, String)>::new()));
    std::thread::scope(|s| for _ in 0..4 { s.spawn(|| loop {
        let Some(&k) = jobs.get(next.fetch_add(1, Ordering::Relaxed)) else { break };
        let it = &its.list[k];
        let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
        for p in it.feet.iter().flat_map(|f| &f.rings[0]) { b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])]; }
        let b = [b[0] - ROUND, b[1] - ROUND, b[2] + ROUND, b[3] + ROUND];
        let r = land.round(it.at, b);
        let level = on[if kind == "spec" { &it.feet[0].id } else { &it.id }][0].as_f64().unwrap_or(0.0) as f32;
        let (mut g, mut l) = (Grid::new(b), Grid::new(b));
        for t in &r.ground { g.add(t); l.add(t); }
        for (_, _, q) in placed(&its, it, &it.feet[0].id, &on, &drape, it.at, b) { if q[2].min(q[5]).min(q[8]) < level + 30.0 { g.add(&q); } }
        g.settle();
        l.settle();
        let seeds = (0..g.nx * g.ny).filter(|&i| g.border(i)).filter_map(|i| l.spans_at(i).last().map(|p| (i, p.1))).filter(|p| g.over(p.0, p.1) == Over::Sky).collect();
        let mut back: std::collections::HashMap<(usize, u32), (usize, f32)> = Default::default();
        let way = std::env::var("WAY").ok().map(|w| { let v: Vec<f64> = w.split(',').map(|v| v.parse().unwrap()).collect(); [(v[0] - it.at[0]) as f32, (v[1] - it.at[1]) as f32] });
        let at = g.flood(seeds, |a, b| if way.is_some() { back.insert((b.0, b.1.to_bits()), a); });
        // (WAY=<east,north>, with ONLY: how somebody got to the lowest standing there, with TOP=1 to the highest: each metre and a half of the way, and each step up or down)
        if let Some(w) = way {
            let i = ((w[1] - g.y0) / CELL) as usize * g.nx + ((w[0] - g.x0) / CELL) as usize;
            let (mut p, mut l, mut n) = (at[i].iter().copied().reduce(if std::env::var("TOP").is_ok() { f32::max } else { f32::min }).map(|h| (i, h)), Vec::new(), 0);
            while let Some(q) = p { let c = g.centre(q.0); let up = back.get(&(q.0, q.1.to_bits())).copied(); if n % 8 == 0 || up.is_some_and(|u| (u.1 - q.1).abs() > 0.12) { l.push(format!("{:.1},{:.1} {:.2}{}", c[0] as f64 + it.at[0], c[1] as f64 + it.at[1], q.1, match g.over(q.0, q.1) { Over::Sky => "", Over::Ceiling => " c", Over::Shell => " SHELL" })); } n += 1; p = up; }
            l.reverse();
            println!("{} stood at {:?}\n  {}", it.id, at[i], l.join("  "));
        }
        // (PLAN=<folder>: seen from above, 0.2 m a pixel, north up. White: open ground, green: a closed outline walked over under
        // the sky, blue: under a ceiling, red: in a shell; pale: a closed outline, sand: an open one; grey: what is higher, by height)
        if let (Ok(p), Some(_)) = (std::env::var("PLAN"), &only) {
            use std::io::Write;
            let mut px = Vec::with_capacity(g.nx * g.ny * 3);
            for y in (0..g.ny).rev() { for x in 0..g.nx {
                let i = y * g.nx + x;
                let c = g.centre(i);
                let f = it.feet.iter().find(|f| inside(f, c[0], c[1]));
                let shut = f.is_some_and(|f| !picked.contains(&f.id));
                let top = g.spans_at(i).last().map_or(level, |s| s.1) - level;
                px.extend_from_slice(&match at[i].iter().copied().reduce(f32::min) {
                    Some(h) => { let k = (((h - level) * 12.0).rem_euclid(48.0)) as u8; match (g.over(i, h), shut) { (Over::Sky, true) => [120 - k, 220 - k, 120 - k], (Over::Sky, _) => [255 - k; 3], (Over::Ceiling, true) => [40, 90 + k, 230], (Over::Ceiling, _) => [150, 190, 240], (Over::Shell, _) => [230, 70, 70] } }
                    None => { let k = (top * 8.0).clamp(0.0, 120.0) as u8; if shut { [230 - k, 215 - k, 190 - k] } else if f.is_some() { [235 - k, 200 - k, 120] } else { [180 - k; 3] } }
                });
            } }
            let mut w = std::fs::File::create(std::path::Path::new(&p).join(format!("{}.ppm", it.id.replace(['@', ',', '/'], "_")))).unwrap();
            write!(w, "P6\n{} {}\n255\n", g.nx, g.ny).unwrap();
            w.write_all(&px).unwrap();
            println!("{}: {:.1},{:.1} is the picture's south-west corner", it.id, b[0] as f64 + it.at[0], b[1] as f64 + it.at[1]);
        }
        for f in it.feet.iter().filter(|f| !picked.contains(&f.id) && !taken.contains(&f.id) && f.base < 0.5) {
            let (mut roofed, mut deep, mut shell, mut sky, mut all, mut lid, mut where_) = (0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, [0.0f32; 3]);
            let m = CELL * CELL;
            for i in 0..at.len() {
                let c = g.centre(i);
                if !inside(f, c[0], c[1]) { continue; }
                all += m;
                // (the highest they stand there, a hollow under a floor left out; over the outline's top they walk on it as it is)
                let Some(h) = at[i].iter().copied().filter(|h| *h < level + f.top - 0.3).reduce(f32::max) else { continue };
                match g.over(i, h) {
                    Over::Ceiling if g.lid_at(i, h) - h < 12.0 => { roofed += m; lid = lid.max(g.lid_at(i, h) - level); let d = from_edge(f, c[0], c[1]); if d > deep { deep = d; where_ = [c[0], c[1], h]; } }
                    Over::Shell => shell += m,
                    _ => { sky += m; if roofed == 0.0 { where_ = [c[0], c[1], h]; } }
                }
            }
            let open = roofed >= 10.0 && deep >= 1.2;
            if open || kind == "landmark" && (roofed + sky >= 15.0 || (roofed + sky + shell) / all > 0.2) {
                out.lock().unwrap().push((roofed + sky, format!("{}\t{}\t{}\tof {all:.0} m2: under a ceiling {roofed:.0} (deep {deep:.1}, up to {lid:.1} over the model's ground), sky {sky:.0}, shell {shell:.0}\tat {:.1},{:.1} on {:.1}\ttriangles {}", it.id, it.name, f.id, where_[0] as f64 + it.at[0], where_[1] as f64 + it.at[1], where_[2], it.parts.iter().map(|p| p.2).sum::<usize>())));
            }
        }
    }); });
    let mut l = out.into_inner().unwrap();
    l.sort_by(|a, b| b.0.total_cmp(&a.0));
    for (_, s) in &l { println!("{s}"); }
    println!("{} models with closed footprints walked on the real ground, {} footprints got into", jobs.len(), l.len());
}
