//! Which open buildings somebody gets in under from the street, by any way and not only a straight line: the city's whole
//! collision round each (tools/solids/world.mjs), walked from the edge of the ground round it; and where nobody gets in,
//! what keeps them out: the yard walls (then it is in with those left out, or climbed over), or a building.
//!   cargo run --release --bin ways -- <world> <routes.json> [more routes.json...]
use accra_solids::city::{City, Round};
use accra_solids::reach::{Grid, Over};
use serde_json::Value;
use std::sync::{atomic::{AtomicUsize, Ordering}, Mutex};

/// how far round each is looked at (m; FAR=<m>: further)
fn far() -> f64 { std::env::var("FAR").ok().and_then(|v| v.parse().ok()).unwrap_or(70.0) }

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let city = City::read(&a[0]);
    let routes: Vec<Value> = a[1..].iter().flat_map(|f| serde_json::from_slice::<Vec<Value>>(&std::fs::read(f).unwrap()).unwrap()).collect();
    let said = std::env::var("UNDER").ok().map(|f| std::fs::read_to_string(f).unwrap()).unwrap_or_default();
    let others: Vec<Value> = routes.iter().filter(|r| said.lines().any(|l| l.contains(&format!(" {}: in,", r["foot"].as_str().unwrap())))).cloned().collect();
    let (next, out) = (AtomicUsize::new(0), Mutex::new(Vec::new()));
    std::thread::scope(|s| for _ in 0..3 { s.spawn(|| loop {
        let k = next.fetch_add(1, Ordering::Relaxed);
        let Some(r) = routes.get(k) else { break };
        let l = one(&city, r, &others);
        out.lock().unwrap().push((k, l));
    }); });
    let mut l = out.into_inner().unwrap();
    l.sort_by_key(|x| x.0);
    for (_, x) in &l { println!("{}", x.1); }
    let n = |k: usize| l.iter().filter(|x| x.1 .0 == k).count();
    println!("{} buildings: {} walked into from the street; {} only over or through a yard wall or its gate; {} not", l.len(), n(0), n(1), n(2));
}

fn one(city: &City, r: &Value, others: &[Value]) -> (usize, String) {
    let c = [r["in"][0].as_f64().unwrap(), r["in"][1].as_f64().unwrap()];
    let (far, half) = (far(), far() as f32);
    let Round { ground, solid, yard } = city.round(c, [-half, -half, half, half]);
    let name = r["name"].as_str().filter(|s| !s.is_empty()).unwrap_or(r["id"].as_str().unwrap());
    let id = r["foot"].as_str().unwrap();
    let bound = [-half, -half, half, half];
    // (the ground alone: how high it is, and where the walk starts)
    let mut g = Grid::new(bound);
    for t in &ground { g.add(t); }
    g.settle();
    let mid = (g.ny / 2) * g.nx + g.nx / 2;
    let floor = g.spans_at(mid).first().map_or(0.0, |s| s.1);
    let seeds: Vec<(usize, f32)> = (0..g.nx * g.ny).filter(|&i| g.border(i)).filter_map(|i| g.spans_at(i).last().map(|s| (i, s.1))).collect();
    // (and where the game's own player was walked in, a step higher than this walk takes: UNDER=<examples/under.rs's lines>)
    let more: Vec<[f64; 2]> = others.iter().filter(|q| q["foot"] != r["foot"] || q["id"] != r["id"]).map(|q| [q["in"][0].as_f64().unwrap() - c[0], q["in"][1].as_f64().unwrap() - c[1]]).filter(|q| q.iter().all(|v| v.abs() < far - 1.0)).collect();
    let mut got = 2;
    let mut m2 = [0.0f32; 2];
    for (k, walls) in [(0, true), (1, false)] {
        let mut w = Grid::new(bound);
        for t in ground.iter().chain(&solid) { w.add(t); }
        if walls { for t in &yard { w.add(t); } }
        w.settle();
        let mut from = seeds.clone();
        for q in &more { let i = (((q[1] as f32 - w.y0) / accra_solids::reach::CELL) as usize) * w.nx + ((q[0] as f32 - w.x0) / accra_solids::reach::CELL) as usize; from.extend(w.spans_at(i).first().map(|s| (i, s.1))); }
        let on = w.walk_from(from);
        // (stood at the place itself, or a pace from it, under something)
        let here = (-5i32..=5).flat_map(|y| (-5i32..=5).map(move |x| (x, y))).map(|(x, y)| (mid as i32 + y * w.nx as i32 + x) as usize);
        let n = here.filter(|&i| on[i].iter().any(|h| (h - floor).abs() < 2.5 && w.over(i, *h) != Over::Sky)).count();
        if std::env::var("SAY").is_ok() {
            eprintln!("{id} walls {walls}: ground {floor:.1}, there {:?}, filled {:?}, {} m2 walked in all", on[mid], w.spans_at(mid), on.iter().filter(|h| !h.is_empty()).count() / 25);
            // (a picture: walked white, filled over the ground black, the place red)
            let mut b = format!("P6\n{} {}\n255\n", w.nx, w.ny).into_bytes();
            for y in (0..w.ny).rev() { for x in 0..w.nx { let i = y * w.nx + x; b.extend(if i % w.nx > mid % w.nx - 5 && i % w.nx < mid % w.nx + 5 && y > w.ny / 2 - 5 && y < w.ny / 2 + 5 { [255, 0, 0] } else if !on[i].is_empty() { [235, 255, 235] } else { [70, 70, 90] }); } }
            std::fs::write(format!("{}/way-{id}-{k}.ppm", std::env::var("SAY").unwrap()), b).unwrap();
        }
        m2[k] = n as f32 * 0.04;
        if n > 0 { got = got.min(k); break; }
    }
    (got, format!("{} {name} {id} at {:.1},{:.1}", ["in  ", "yard", "NOT "][got], c[0], c[1]))
}
