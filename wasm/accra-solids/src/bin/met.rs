//! What of the open buildings is drawn and not solid, on the ground they really stand on. `pick` walks each model on flat
//! ground at its own level; where the land rises beside it somebody on foot, a bullet or the camera meets walls it took
//! for out of reach (Sandbox Beach Club's hall has the road 9 m over its beach). Here the city round each open building
//! (tools/solids/world.mjs) is walked with the building as drawn, and from every other metre walked on rays go out all
//! round: a drawn face one ends on that the solids have not is missing. So is what is seen from straight above: somebody comes
//! down on a roof from the air, and climbs to it.
//!   cargo run --release --bin met -- <pipeline/cache/solids> <spec|landmark> <world> <world --bare>
//! Adds the missing triangles to met-<kind>.json, which `pick` takes with its own: then pick, bake, and this again until it
//! finds nothing. Also says where a ray is stopped by a solid with nothing drawn there.
use accra_solids::city::{placed, City, Round};
use accra_solids::items::{from_edge, inside, Items, Tri};
use accra_solids::reach::{Grid, Over, CELL};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::sync::{atomic::{AtomicUsize, Ordering}, Mutex};

/// how far round a building it is looked at from, and how far a look goes (m)
const ROUND: f32 = 40.0;
const FAR: f32 = 70.0;
/// a column of the walk in so many is stood in each way, and the eye's heights over the floor there
const EVERY: usize = 10;
const EYES: [f32; 2] = [1.5, 0.5];
const AZ: usize = 40;
const UP: [f32; 6] = [-0.7, -0.25, -0.05, 0.12, 0.4, 0.9];
/// how high over the ground somebody climbs to (m): over a wall into a roofless ruin nobody walks into
const CLIMB: f32 = 4.0;
/// an outline stands for the roof drawn over it unless its top is this far under it (m)
const SHORT: f32 = 1.0;
/// what is drawn within this of a closed outline is that building's, which stands as its outline (m)
const THEIRS: f32 = 2.5;

struct Found { foot: String, name: String, rays: usize, miss: usize, early: usize, top: f32, short: [f32; 2], high: f32, tris: BTreeSet<usize>, had: usize, at: String }

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let (dir, kind) = (std::path::PathBuf::from(&a[0]), a[1].as_str());
    let its = Items::read(&dir, kind);
    let of = |kind: &str| -> Vec<Value> { serde_json::from_slice(&std::fs::read(dir.join(format!("pick-{kind}.json"))).unwrap()).unwrap() };
    let picks = of(kind);
    // (the other kind's open buildings, drawn beside them; one with a hand-built model and a spec is drawn by its model)
    let other = if kind == "spec" { "landmark" } else { "spec" };
    let (its2, picks2) = (Items::read(&dir, other), of(other));
    let models: std::collections::HashSet<String> = (if kind == "spec" { &picks2 } else { &picks }).iter().map(|p| p["foot"].as_str().unwrap().into()).collect();
    let raw = std::fs::read(dir.join(format!("pick-{kind}.bin"))).unwrap();
    let on: Value = serde_json::from_slice(&std::fs::read(format!("{}.on.json", a[3])).unwrap()).unwrap();
    let drape: Vec<f32> = std::fs::read(format!("{}.drape.bin", a[3])).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
    let (solid, bare) = (City::read(&a[2]), City::read(&a[3]));
    let had: std::collections::HashSet<&[u8]> = raw.chunks_exact(36).collect();
    let only = std::env::var("ONLY").ok();
    let all = Drawn { sets: [(&its, &picks), (&its2, &picks2)], models: &models, on: &on, drape: &drape };

    let jobs: Vec<usize> = (0..picks.len()).filter(|k| (kind == "landmark" || !models.contains(picks[*k]["foot"].as_str().unwrap())) && only.as_ref().is_none_or(|o| o.split(';').any(|v| picks[*k]["foot"] == v || picks[*k]["id"] == v))).collect();
    let (next, out) = (AtomicUsize::new(0), Mutex::new(Vec::new()));
    std::thread::scope(|s| for _ in 0..4 { s.spawn(|| loop {
        let Some(&k) = jobs.get(next.fetch_add(1, Ordering::Relaxed)) else { break };
        let f = one(&all, k, &solid, &bare, &had);
        out.lock().unwrap().push((k, f));
    }); });
    let mut l = out.into_inner().unwrap();
    l.sort_by_key(|x| x.0);
    let path = dir.join(format!("met-{kind}.json"));
    let mut all: BTreeMap<String, BTreeSet<usize>> = std::fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let (mut n, mut top) = ([0usize; 5], 0.0);
    for (k, f) in &l {
        for (a, b) in n.iter_mut().zip([f.rays, f.miss, f.early, f.tris.len(), f.had]) { *a += b; }
        top += f.top;
        if f.miss > 20 || f.top > 1.0 || f.short[0] > 1.0 || f.high > 1.0 || f.early > 40 || !f.tris.is_empty() { println!("{} {}\trays {}\tnot solid {}\tfrom above {:.1} m2 (over a low outline: closed {:.0}, open {:.0}; under a high one {:.0})\tstopped by nothing drawn {}\ttriangles more {} (had {}){}", f.name, f.foot, f.rays, f.miss, f.top, f.short[0], f.short[1], f.high, f.early, f.tris.len(), f.had, f.at); }
        all.entry(picks[*k]["id"].as_str().unwrap().into()).or_default().extend(&f.tris);
    }
    println!("{} buildings: {} rays, {} end on something drawn and not solid, {} on a solid with nothing drawn; from above {top:.0} m2 not solid; {} triangles more ({} had and left out by the bake)", l.len(), n[0], n[1], n[2], n[3], n[4]);
    if std::env::var("DRY").is_err() { all.retain(|_, v| !v.is_empty()); std::fs::write(path, serde_json::to_vec(&json!(all)).unwrap()).unwrap(); }
}

/// the open buildings as drawn: the kind asked about, and the other
struct Drawn<'a> { sets: [(&'a Items, &'a [Value]); 2], models: &'a std::collections::HashSet<String>, on: &'a Value, drape: &'a [f32] }

fn one(all: &Drawn, k: usize, solid: &City, bare: &City, had: &std::collections::HashSet<&[u8]>) -> Found {
    let ((its, picks), on) = (all.sets[0], all.on);
    let (id, foot) = (picks[k]["id"].as_str().unwrap(), picks[k]["foot"].as_str().unwrap());
    let it = its.list.iter().find(|i| i.id == id && i.feet.iter().any(|f| f.id == foot)).unwrap();
    let mine = it.feet.iter().find(|f| f.id == foot).unwrap();
    let cuts: HashMap<&str, f32> = picks.iter().filter(|p| p["id"] == id).map(|p| (p["foot"].as_str().unwrap(), p["cut"].as_f64().unwrap() as f32)).collect();
    // (one open at a porch only stands as its outline everywhere else)
    let porch: HashMap<&str, [f32; 4]> = picks.iter().filter(|p| p["id"] == id && p["porch"].is_array()).map(|p| (p["foot"].as_str().unwrap(), std::array::from_fn(|k| (p["porch"][k].as_f64().unwrap() - it.at[k % 2]) as f32))).collect();
    let closed = |foot: &str, q: [f32; 2]| porch.get(foot).is_some_and(|b| q[0] < b[0] || q[1] < b[1] || q[0] > b[2] || q[1] > b[3]);
    let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
    for p in &mine.rings[0] { b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])]; }
    let b = [b[0] - ROUND, b[1] - ROUND, b[2] + ROUND, b[3] + ROUND];
    let (a, c) = (solid.round(it.at, b), bare.round(it.at, b));
    let grid = |r: &Round| { let mut g = Grid::new(b); for t in r.ground.iter().chain(&r.solid) { g.add(t); } g };
    // (the ground alone)
    let mut land = Grid::new(b);
    for t in &c.ground { land.add(t); }
    land.settle();
    // the building's own triangles where the game draws them
    let z = |k: usize| on[if it.kind == "spec" { foot } else { id }][k].as_f64().unwrap_or(0.0) as f32;
    let own = placed(its, it, foot, all.on, all.drape, it.at, b);
    let mut o = Grid::new(b);
    let (mut s, mut d) = (grid(&a), grid(&c));
    for (_, _, q) in &own { o.add(q); d.add(q); }
    // (and the open ones beside it)
    let mut done = vec![id];
    for (its, picks) in all.sets { for p in picks {
        let (i, f) = (p["id"].as_str().unwrap(), p["foot"].as_str().unwrap());
        let n = its.list.iter().find(|q| q.id == i && q.feet.iter().any(|q| q.id == f)).unwrap();
        if done.contains(&i) || n.kind == "spec" && all.models.contains(f) || (n.at[0] - it.at[0]).hypot(n.at[1] - it.at[1]) > 700.0 { continue; }
        done.push(i);
        for (_, _, q) in placed(its, n, f, all.on, all.drape, it.at, b) { d.add(&q); }
    } }
    for g in [&mut s, &mut d, &mut o] { g.settle(); }
    // walked as drawn, from the open ground at the edge
    let seeds: Vec<(usize, f32)> = (0..d.nx * d.ny).filter(|&i| d.border(i)).filter_map(|i| land.spans_at(i).last().map(|p| (i, p.1))).filter(|p| d.over(p.0, p.1) == Over::Sky).collect();
    let mut at = d.walk_from(seeds);
    // (and wherever else a climber comes down: under the sky, no more than so high over the ground)
    for i in 0..at.len() {
        if !at[i].is_empty() { continue; }
        let (Some(t), Some(g)) = (d.spans_at(i).last(), land.spans_at(i).last()) else { continue };
        if t.1 - g.1 < CLIMB && d.over(i, t.1) == Over::Sky { at[i].push(t.1); }
    }
    let level = z(0);
    // (solid at a height, there or a column to either side)
    let there = |j: usize, hz: f32| { let (jx, jy) = ((j % d.nx) as isize, (j / d.nx) as isize); (-1..=1).any(|a| (-1..=1).any(|b| { let (x, y) = (jx + a, jy + b); x >= 0 && y >= 0 && (x as usize) < s.nx && (y as usize) < s.ny && s.filled(y as usize * s.nx + x as usize, hz - 0.3, hz + 0.3) })) };
    // (a closed building's outline stands for what is drawn round it; so does an open one's over where it closes)
    let stands = |q: [f32; 2], hz: f32| it.feet.iter().any(|f| (inside(f, q[0], q[1]) || from_edge(f, q[0], q[1]) < THEIRS) && (closed(&f.id, q) || cuts.get(f.id.as_str()).is_none_or(|c| *c > 0.0 && hz - level > *c - 0.3)));
    // (but not where its height on record is far under what is drawn: how far the solids' top there is under a height)
    let ours = |q: [f32; 2]| it.feet.iter().any(|g| cuts.contains_key(g.id.as_str()) && !porch.contains_key(g.id.as_str()) && inside(g, q[0], q[1]));
    let short = |j: usize, hz: f32| { let (jx, jy) = ((j % d.nx) as isize, (j / d.nx) as isize); let mut top = level; for (a, b) in [(0, 0), (-1, 0), (1, 0), (0, -1), (0, 1)] { let (x, y) = (jx + a, jy + b); if x >= 0 && y >= 0 && (x as usize) < s.nx && (y as usize) < s.ny { if let Some(g) = s.spans_at(y as usize * s.nx + x as usize).last() { top = top.max(g.1); } } } hz - top };
    let mut f = Found { foot: foot.into(), name: it.name.clone(), rays: 0, miss: 0, early: 0, top: 0.0, short: [0.0; 2], high: 0.0, tris: BTreeSet::new(), had: 0, at: String::new() };
    let (mut marks, mut stops): (HashMap<usize, Vec<f32>>, Vec<(usize, f32)>) = Default::default();
    for y in (0..d.ny).step_by(EVERY) { for x in (0..d.nx).step_by(EVERY) {
        let i = y * d.nx + x;
        let p = d.centre(i);
        for h in &at[i] { for (e, eye) in EYES.iter().enumerate() {
            let turn = ((i * 2654435761 + e * 97) & 1023) as f32 / 1024.0;
            for n in 0..AZ * UP.len() {
                let (az, up) = (((n / UP.len()) as f32 + (turn + n as f32 * 0.618).fract()) / AZ as f32 * std::f32::consts::TAU, UP[n % UP.len()] + (turn * 7.0 + n as f32 * 0.37).fract() * 0.25 - 0.12);
                let v = [az.sin(), az.cos(), up];
                f.rays += 1;
                let Some((l, j, hz)) = d.ray([p[0], p[1], h + eye], v, 0.3, FAR) else { continue };
                let q = d.centre(j);
                let stop = s.ray([p[0], p[1], h + eye], v, 0.3, l + 1.0);
                if stop.is_some_and(|s| s.0 < l - 1.0) { f.early += 1; stops.push((stop.unwrap().1, stop.unwrap().2)); continue; }
                if hz > level + 30.0 || !o.filled(j, hz - 0.05, hz + 0.05) { continue; }
                if there(j, hz) || stands(q, hz) && !(ours(q) && short(j, hz) > SHORT) { continue; }
                f.miss += 1;
                marks.entry(j).or_default().push(hz);
            }
        } }
    } }
    // (from above: the top of each column)
    for i in 0..d.nx * d.ny {
        let Some(t) = d.spans_at(i).last() else { continue };
        if o.filled(i, t.1 - 0.05, t.1 + 0.05) && ours(d.centre(i)) && short(i, t.1) < -SHORT { f.high += CELL * CELL; }
        if !o.filled(i, t.1 - 0.05, t.1 + 0.05) || land.spans_at(i).last().is_some_and(|g| t.1 - g.1 < 0.3) || there(i, t.1) { continue; }
        let q = d.centre(i);
        if stands(q, t.1) {
            if short(i, t.1) <= SHORT { continue; }
            f.short[ours(q) as usize] += CELL * CELL;
            if !ours(q) { continue; }
        }
        f.top += CELL * CELL;
        marks.entry(i).or_default().push(t.1);
    }
    // (the drawn triangles there, and the rest of each flat face)
    let mut got: BTreeSet<usize> = (0..own.len()).filter(|&k| o.meets(&own[k].2, &marks, 0.1)).collect();
    let mut edges: HashMap<[[u32; 3]; 2], Vec<usize>> = HashMap::new();
    let corner = |t: &Tri, k: usize| [t[k * 3].to_bits(), t[k * 3 + 1].to_bits(), t[k * 3 + 2].to_bits()];
    let edge = |t: &Tri, k: usize| { let mut e = [corner(t, k), corner(t, (k + 1) % 3)]; e.sort(); e };
    for (k, t) in own.iter().enumerate() { for e in 0..3 { edges.entry(edge(t.1, e)).or_default().push(k); } }
    let flat = |t: &Tri| { let e = |k: usize| [t[k] - t[0], t[k + 1] - t[1], t[k + 2] - t[2]]; let (u, v) = (e(3), e(6)); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let l = n.iter().map(|v| v * v).sum::<f32>().sqrt().max(1e-9); n.map(|v| v / l) };
    let mut todo: Vec<usize> = got.iter().copied().collect();
    while let Some(k) = todo.pop() { let n = flat(own[k].1); for e in 0..3 { for &j in &edges[&edge(own[k].1, e)] { let m = flat(own[j].1); if !got.contains(&j) && (n[0] * m[0] + n[1] * m[1] + n[2] * m[2]).abs() > 0.999 { got.insert(j); todo.push(j); } } } }
    for k in got { let t = own[k].1; let bytes: Vec<u8> = t.iter().flat_map(|v| v.to_le_bytes()).collect(); if had.contains(bytes.as_slice()) { f.had += 1; } else { f.tris.insert(own[k].0); } }
    // (the thickest of each, for the eye)
    if std::env::var("SAY").is_ok() {
        let mut n: HashMap<usize, usize> = HashMap::new();
        for (i, _) in &stops { *n.entry(*i).or_default() += 1; }
        let mut l: Vec<(usize, usize)> = n.into_iter().collect();
        l.sort_by_key(|x| std::cmp::Reverse(x.1));
        for (i, n) in l.into_iter().take(5) { let c = d.centre(i); println!("   {foot} {:.1},{:.1} stops {n}: solid {:?} drawn {:?} own {:?} land {:?}", c[0] as f64 + it.at[0], c[1] as f64 + it.at[1], s.spans_at(i), d.spans_at(i), o.spans_at(i), land.spans_at(i)); }
    }
    let most = |l: Vec<(usize, f32)>| { let mut by: HashMap<(i32, i32), (usize, usize, f32)> = HashMap::new(); for (i, z) in l { let c = d.centre(i); let e = by.entry(((c[0] / 6.0).floor() as i32, (c[1] / 6.0).floor() as i32)).or_insert((0, i, z)); e.0 += 1; } by.into_values().max_by_key(|e| e.0).map(|e| { let c = d.centre(e.1); format!("{:.1},{:.1} at {:.1} ({})", c[0] as f64 + it.at[0], c[1] as f64 + it.at[1], e.2, e.0) }) };
    if let Some(m) = most(marks.iter().flat_map(|(i, z)| z.iter().map(move |z| (*i, *z))).collect()) { f.at += &format!("\tmost missing {m}"); }
    if let Some(m) = most(stops) { f.at += &format!("\tmost stopped {m}"); }
    f
}
