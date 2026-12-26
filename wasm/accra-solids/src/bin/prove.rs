//! The packed solids against what is drawn: the same walk over both, on flat ground, building by building:
//!   cargo run --release --bin prove -- <pipeline/cache/solids> <spec|landmark> <data>/solids
//! A line a building: how much of it is walked in under something drawn, how much of that the solids shut (a wall nobody
//! sees), how much the solids open that is drawn shut (walked through what is drawn), and how far the floors are apart.
//! And tops-<kind>.tsv: from above, outline by outline, how much of it is solid over what is drawn there (stood on in the air: the
//! terrace of Jubilee House lay half a metre under the block the rest of its outline ends at) and how much is drawn over what is solid.
use accra_solids::items::{from_edge, inside, Foot, Items, Tri};
use accra_solids::reach::{Grid, Over, CELL};
use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

struct Solid { cut: f32, top: f32, tris: Vec<Tri>, /** each one's part's origin */ from: Vec<(f64, f64)> }

/// every building of the files, by its middle to the millimetre
fn read(dir: &std::path::Path) -> HashMap<(i64, i64), Solid> {
    let mut out = HashMap::new();
    // (`paint`'s colours lie beside them)
    for f in std::fs::read_dir(dir).unwrap().map(|f| f.unwrap().path()).filter(|f| f.extension().is_some_and(|e| e == "bin")) {
        let b = std::fs::read(f).unwrap();
        let mut o = 4;
        let u = |o: &mut usize| { let v = u32::from_le_bytes(b[*o..*o + 4].try_into().unwrap()); *o += 4; v };
        let f3 = |o: &mut usize| { let v = f32::from_le_bytes(b[*o..*o + 4].try_into().unwrap()); *o += 4; v };
        let f6 = |o: &mut usize| { let v = f64::from_le_bytes(b[*o..*o + 8].try_into().unwrap()); *o += 8; v };
        let u16s = |o: &mut usize, n: usize| { let v: Vec<u16> = (0..n).map(|k| u16::from_le_bytes([b[*o + k * 2], b[*o + k * 2 + 1]])).collect(); *o += (n * 2 + 3) & !3; v };
        for _ in 0..u(&mut o) {
            let at = (f6(&mut o), f6(&mut o));
            let mut s = Solid { cut: f3(&mut o), top: f3(&mut o), tris: Vec::new(), from: Vec::new() };
            let n = u(&mut o);
            u(&mut o);
            for _ in 0..n {
                let c = (f6(&mut o), f6(&mut o));
                o += 20;
                let (nv, w, q) = (u(&mut o) as usize, u(&mut o) as usize, u(&mut o) as usize);
                let (v, i) = (u16s(&mut o, nv * 3), u16s(&mut o, w + q));
                for t in i.chunks_exact(3) {
                    let mut r = [0.0; 9];
                    for k in 0..3 { for a in 0..3 { r[k * 3 + a] = v[t[k] as usize * 3 + a] as i16 as f32 / 100.0; } }
                    s.tris.push(r);
                    s.from.push(c);
                }
            }
            out.insert(((at.0 * 1000.0).round() as i64, (at.1 * 1000.0).round() as i64), s);
        }
    }
    out
}

/// an outline pulled up from `lo` to `hi`: filled, by the column
fn fill(g: &mut Grid, f: &Foot, lo: f32, hi: f32) {
    let r = &f.rings;
    for ring in r { for (k, p) in ring.iter().enumerate() {
        let q = ring[(k + 1) % ring.len()];
        g.add(&[p[0], p[1], lo, q[0], q[1], lo, q[0], q[1], hi]);
        g.add(&[p[0], p[1], lo, q[0], q[1], hi, p[0], p[1], hi]);
    } }
    for i in 0..g.nx * g.ny {
        let c = g.centre(i);
        if inside(f, c[0], c[1]) { for z in [lo, hi] { let h = CELL * 0.49; g.add(&[c[0] - h, c[1] - h, z, c[0] + h, c[1] - h, z, c[0], c[1] + h, z]); } }
    }
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let its = Items::read(std::path::Path::new(&a[0]), &a[1]);
    let solids = read(std::path::Path::new(&a[2]));
    // (one with a hand-built model and a spec is its model: bake.mjs)
    let theirs: std::collections::HashSet<String> = if a[1] == "spec" { serde_json::from_slice::<Vec<serde_json::Value>>(&std::fs::read(std::path::Path::new(&a[0]).join("pick-landmark.json")).unwrap()).unwrap().iter().map(|p| p["foot"].as_str().unwrap().to_string()).collect() } else { Default::default() };
    let jobs: Vec<(usize, usize)> = its.list.iter().enumerate().flat_map(|(i, it)| (0..it.feet.len()).map(move |f| (i, f))).filter(|&(i, f)| !theirs.contains(&its.list[i].feet[f].id) && key(&its, i, f).is_some_and(|k| solids.contains_key(&k))).collect();
    let (next, out) = (AtomicUsize::new(0), Mutex::new(Vec::new()));
    std::thread::scope(|s| for _ in 0..4 { s.spawn(|| loop {
        let Some(&(i, f)) = jobs.get(next.fetch_add(1, Ordering::Relaxed)) else { break };
        let l = one(&its, &solids, i, f);
        out.lock().unwrap().push(l);
    }); });
    let mut l = out.into_inner().unwrap();
    l.sort_by(|a, b| b.0.total_cmp(&a.0));
    println!("id\tname\tfootprint\tunder\tshut\tthrough\tceiling off\tfloors apart (cm, 95th)\ttriangles");
    for r in &l { println!("{}", r.1); }
    let ways: Vec<_> = l.iter().filter_map(|r| r.3.clone()).collect();
    std::fs::write(std::path::Path::new(&a[0]).join(format!("routes-{}.json", a[1])), serde_json::to_vec(&ways).unwrap()).unwrap();
    let mut t: Vec<_> = (0..its.list.len()).flat_map(|i| tops(&its, &solids, &theirs, i)).collect();
    t.sort_by(|a, b| b.0.total_cmp(&a.0));
    let head = "id\tfootprint\tsolid\tm2\tm2 solid over what is drawn\tby (m, the middle one)\tat\tm2 drawn over what is solid\tby (m)\n";
    std::fs::write(std::path::Path::new(&a[0]).join(format!("tops-{}.tsv", a[1])), head.to_string() + &t.iter().map(|l| l.1.as_str()).collect::<Vec<_>>().join("\n") + "\n").unwrap();
    let sum = |k: usize| l.iter().map(|r| r.2[k]).sum::<f32>();
    eprintln!("{} buildings: {:.0} m2 walked under what is drawn, {:.0} of it shut by the solids; {:.0} m2 open in the solids and drawn shut; {:.0} m2 with another ceiling; from above {:.0} m2 solid over what is drawn", l.len(), sum(0), sum(1), sum(2), sum(3), t.iter().map(|l| l.0).sum::<f32>());
}

/// how far apart the highest solid and the highest thing drawn may be at a place (m), and how much of an outline further apart is told (m2)
const OFF: f32 = 0.25;
const TOLD: f32 = 4.0;

/// from above: a line for each outline of a model with an open building whose solids end elsewhere than what is drawn
fn tops(its: &Items, solids: &HashMap<(i64, i64), Solid>, theirs: &std::collections::HashSet<String>, i: usize) -> Vec<(f32, String)> {
    let it = &its.list[i];
    if !(0..it.feet.len()).any(|j| !theirs.contains(&it.feet[j].id) && key(its, i, j).is_some_and(|q| solids.contains_key(&q))) { return Vec::new(); }
    let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
    for p in it.feet.iter().flat_map(|f| &f.rings[0]) { b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])]; }
    let (mut d, mut s) = (Grid::new(b), Grid::new(b));
    for t in its.tris(it) { d.cap(t); }
    let mut block = vec![0.0f32; s.nx * s.ny];
    let cells = |g: &Grid, f: &Foot| -> Vec<usize> { (0..g.nx * g.ny).filter(|&c| { let p = g.centre(c); inside(f, p[0], p[1]) }).collect() };
    let of: Vec<Vec<usize>> = it.feet.iter().map(|f| cells(&s, f)).collect();
    for (j, c) in of.iter().enumerate() {
        let top = match key(its, i, j).and_then(|q| solids.get(&q)) {
            Some(q) => {
                for (t, c) in q.tris.iter().zip(&q.from) {
                    let (x, y) = ((c.0 - it.at[0]) as f32, (c.1 - it.at[1]) as f32);
                    s.cap(&[t[0] + x, t[1] + y, t[2], t[3] + x, t[4] + y, t[5], t[6] + x, t[7] + y, t[8]]);
                }
                if q.cut <= 0.0 { continue; }
                q.top.max(q.cut + 0.5)
            }
            None => it.feet[j].top,
        };
        for &c in c { block[c] = block[c].max(top); }
    }
    let m = CELL * CELL;
    it.feet.iter().zip(&of).enumerate().filter_map(|(j, (f, c))| {
        let off: Vec<(f32, usize)> = c.iter().map(|&c| (s.top_lid(c).max(block[c]) - d.top_lid(c), c)).collect();
        let mut over: Vec<(f32, usize)> = off.iter().copied().filter(|h| h.0 > OFF).collect();
        let under: Vec<f32> = off.iter().map(|h| -h.0).filter(|h| *h > OFF).collect();
        let (o, u) = (over.len() as f32 * m, under.len() as f32 * m);
        if o.max(u) < TOLD { return None; }
        over.sort_by(|a, b| a.0.total_cmp(&b.0));
        let (h, at) = over.get(over.len() / 2).map_or((0.0, [0.0; 2]), |h| (h.0, d.centre(h.1)));
        let open = key(its, i, j).and_then(|q| solids.get(&q)).map_or("closed".into(), |q| format!("open, cut {:.1}, top {:.1}", q.cut, q.top));
        Some((o, format!("{}\t{}\t{open}\t{:.0}\t{o:.0}\t{h:.2}\t{:.1},{:.1}\t{u:.0}\t{:.2}", it.id, f.id, c.len() as f32 * m, at[0] as f64 + it.at[0], at[1] as f64 + it.at[1], under.iter().sum::<f32>() / under.len().max(1) as f32)))
    }).collect()
}

fn key(its: &Items, i: usize, f: usize) -> Option<(i64, i64)> {
    let at = &its.list[i].meta["feet"][f]["at"];
    Some(((at[0].as_f64()? * 1000.0).round() as i64, (at[1].as_f64()? * 1000.0).round() as i64))
}

/// A way in for the physics to try (wasm/accra-phys/examples/under.rs): the place deepest under the building with a clear
/// straight line out of it as drawn, and from there, chest high, how far what is drawn is each way round and overhead
fn route(its: &Items, i: usize, k: usize, d: &Grid, w: &[Vec<f32>]) -> Option<serde_json::Value> {
    let (it, f) = (&its.list[i], &its.list[i].feet[k]);
    let low = |x: f32, y: f32| { let (p, q) = (((x - d.x0) / CELL) as isize, ((y - d.y0) / CELL) as isize); if p < 0 || q < 0 || p as usize >= d.nx || q as usize >= d.ny { return None; } let c = q as usize * d.nx + p as usize; w[c].iter().copied().filter(|h| *h < 3.0).reduce(f32::min) };
    let mut c: Vec<(f32, usize)> = (0..d.nx * d.ny).filter(|c| (c % d.nx) % 2 == 0 && (c / d.nx) % 2 == 0).filter_map(|c| {
        let p = d.centre(c);
        let h = low(p[0], p[1])?;
        (inside(f, p[0], p[1]) && d.over(c, h) == Over::Ceiling).then(|| (from_edge(f, p[0], p[1]), c))
    }).collect();
    c.sort_by(|a, b| b.0.total_cmp(&a.0));
    for (_, c) in c {
        let p = d.centre(c);
        let h = low(p[0], p[1])?;
        for a in 0..24 {
            let (sn, cs) = (a as f32 * std::f32::consts::TAU / 24.0).sin_cos();
            let (mut last, mut s) = (h, 0.0);
            let end = loop {
                s += 0.1;
                let q = [p[0] + cs * s, p[1] + sn * s];
                // (a body's width clear on both sides)
                let Some(z) = low(q[0], q[1]).filter(|_| low(q[0] - sn * 0.4, q[1] + cs * 0.4).is_some() && low(q[0] + sn * 0.4, q[1] - cs * 0.4).is_some()) else { break None };
                if (z - last).abs() > 0.3 { break None; }
                last = z;
                if !inside(f, q[0], q[1]) && from_edge(f, q[0], q[1]) > 2.0 { break Some(q); }
                if s > 60.0 { break None; }
            };
            let Some(o) = end else { continue };
            let from = [p[0], p[1], h + 1.2];
            let ray = |v: [f32; 3]| {
                let t = its.tris(it).filter_map(|t| hit(t, from, v)).fold(f32::MAX, f32::min);
                let e = [from[0] + v[0] * t, from[1] + v[1] * t];
                // (only what is this building's own)
                (t < 60.0 && (inside(f, e[0], e[1]) || from_edge(f, e[0], e[1]) < 0.5)).then_some(t)
            };
            let rays: Vec<_> = (0..16).map(|a| { let (s, c) = ((a as f32 + 0.37) * std::f32::consts::TAU / 16.0).sin_cos(); ray([c, s, 0.0]) }).collect();
            let at = |q: [f32; 2]| [it.at[0] + q[0] as f64, it.at[1] + q[1] as f64];
            return Some(serde_json::json!({ "id": it.id, "name": it.name, "foot": f.id, "in": at([p[0], p[1]]), "out": at(o), "up": ray([0.0, 0.0, 1.0]), "rays": rays }));
        }
    }
    None
}

/// how far along a ray a triangle is
fn hit(t: &Tri, o: [f32; 3], v: [f32; 3]) -> Option<f32> {
    let (a, e, g) = ([t[0], t[1], t[2]], [t[3] - t[0], t[4] - t[1], t[5] - t[2]], [t[6] - t[0], t[7] - t[1], t[8] - t[2]]);
    let x = |p: [f32; 3], q: [f32; 3]| [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let dot = |p: [f32; 3], q: [f32; 3]| p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    let p = x(v, g);
    let det = dot(e, p);
    if det.abs() < 1e-9 { return None; }
    let s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
    let u = dot(s, p) / det;
    let q = x(s, e);
    let w = dot(v, q) / det;
    if u < 0.0 || w < 0.0 || u + w > 1.0 { return None; }
    Some(dot(g, q) / det).filter(|t| *t > 0.05)
}

fn one(its: &Items, solids: &HashMap<(i64, i64), Solid>, i: usize, k: usize) -> (f32, String, [f32; 4], Option<serde_json::Value>) {
    let (it, f) = (&its.list[i], &its.list[i].feet[k]);
    let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
    for p in &f.rings[0] { b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])]; }
    let b = [b[0] - 3.5, b[1] - 3.5, b[2] + 3.5, b[3] + 3.5];
    let mut d = Grid::new(b);
    let by = |t: &Tri, h: f32| t[2].min(t[5]).min(t[8]) < h && t[0].min(t[3]).min(t[6]) < b[2] && t[0].max(t[3]).max(t[6]) > b[0] && t[1].min(t[4]).min(t[7]) < b[3] && t[1].max(t[4]).max(t[7]) > b[1];
    for t in its.tris(it).filter(|t| by(t, 30.0)) { d.add(t); }
    let mut s = Grid::new(b);
    let mut n = 0;
    for (j, o) in it.feet.iter().enumerate() {
        match key(its, i, j).and_then(|q| solids.get(&q)) {
            Some(q) => {
                for (t, c) in q.tris.iter().zip(&q.from) {
                    let (x, y) = ((c.0 - it.at[0]) as f32, (c.1 - it.at[1]) as f32);
                    let t = [t[0] + x, t[1] + y, t[2], t[3] + x, t[4] + y, t[5], t[6] + x, t[7] + y, t[8]];
                    if by(&t, 1e9) { s.add(&t); }
                }
                if q.cut > 0.0 { fill(&mut s, o, q.cut, q.top.max(q.cut + 0.5)); }
                if j == k { n = q.tris.len(); }
            }
            None => fill(&mut s, o, if o.base > 0.0 { o.base } else { -0.6 }, o.top),
        }
    }
    let walk = |g: &mut Grid| { g.ground(0.0); g.settle(); let w = g.walk(|i| g.border(i)); w };
    let (wd, ws) = (walk(&mut d), walk(&mut s));
    let (mut under, mut shut, mut through, mut apart, mut bare) = (0, 0, 0, Vec::new(), 0);
    for c in 0..d.nx * d.ny {
        let p = d.centre(c);
        if !inside(f, p[0], p[1]) { continue; }
        let low = |w: &Vec<Vec<f32>>| w[c].iter().copied().filter(|h| *h < 3.0).reduce(f32::min);
        match (low(&wd), low(&ws)) {
            (Some(h), q) if d.over(c, h) == Over::Ceiling => {
                under += 1;
                // (a column's edge, a quarter of a metre either way, is no wall)
                match q { Some(q) => { apart.push((q - h).abs()); if (s.lid_at(c, q) - d.lid_at(c, h)).abs() > 0.3 { bare += 1; } } None if near(&ws, d.nx, c) => {}, None => shut += 1 }
            }
            (None, Some(_)) if !near(&wd, d.nx, c) && from_edge(f, p[0], p[1]) > 0.3 => through += 1,
            _ => {}
        }
    }
    if let Some(dir) = std::env::args().nth(4) {
        if (shut + through) as f32 * CELL * CELL > 2.0 {
            // green: walked in both, red: shut by the solids, blue: open in them only, grey: a drawn wall, black: a solid one
            let mut px = format!("P6\n{} {}\n255\n", d.nx, d.ny).into_bytes();
            for j in (0..d.ny).rev() { for i in 0..d.nx {
                let c = j * d.nx + i;
                let q = d.centre(c);
                let some = |w: &Vec<Vec<f32>>| w[c].iter().any(|h| *h < 3.0);
                let v: [u8; 3] = match (some(&wd), some(&ws)) { (true, true) => [150, 220, 150], (true, false) => [230, 60, 50], (false, true) => [60, 90, 230], _ => if s.filled(c, 1.0, 1.6) { [0, 0, 0] } else if d.filled(c, 1.0, 1.6) { [120, 120, 120] } else { [235, 225, 200] } };
                px.extend(if inside(f, q[0], q[1]) { v } else { v.map(|x| 128 + x / 2) });
            } }
            std::fs::write(format!("{dir}/{}-{}.ppm", it.id.replace('/', "_"), f.id.replace('/', "_")), px).unwrap();
        }
    }
    if std::env::var("PROBE").is_ok_and(|p| p == f.id) {
        // (PROBE=<footprint>: five places drawn open and shut in the solids, and what fills each)
        let low = |w: &Vec<Vec<f32>>, c: usize| w[c].iter().any(|h| *h < 3.0);
        let l: Vec<usize> = (0..d.nx * d.ny).filter(|&c| { let p = d.centre(c); inside(f, p[0], p[1]) && low(&wd, c) && !low(&ws, c) && !near(&ws, d.nx, c) }).collect();
        for c in (0..5).filter(|_| !l.is_empty()).map(|k| l[(l.len() - 1) * k / 4]) {
            let p = d.centre(c);
            println!("at {:.1},{:.1}: {:?} stood at as drawn; drawn {:?}, solid {:?}", p[0], p[1], wd[c], d.spans_at(c), s.spans_at(c));
        }
    }
    apart.sort_by(f32::total_cmp);
    let m = CELL * CELL;
    let r = [under as f32 * m, shut as f32 * m, through as f32 * m, bare as f32 * m];
    let way = route(its, i, k, &d, &wd);
    (r[1] + r[2] + r[3], format!("{}\t{}\t{}\t{:.0}\t{:.1}\t{:.1}\t{:.1}\t{:.0}\t{n}", it.id, it.name, f.id, r[0], r[1], r[2], r[3], apart.get(apart.len() * 95 / 100).copied().unwrap_or(0.0) * 100.0), r, way)
}

fn near(w: &[Vec<f32>], nx: usize, c: usize) -> bool {
    [1, nx, nx + 1, nx - 1].iter().any(|k| w.get(c + k).is_some_and(|h| h.iter().any(|z| *z < 3.0)) || c.checked_sub(*k).is_some_and(|q| w[q].iter().any(|z| *z < 3.0)))
}
