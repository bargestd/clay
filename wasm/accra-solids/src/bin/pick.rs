//! What of each building open at the ground is met by somebody on foot, a bullet or the camera: its drawn triangles from
//! the ground up to where the building closes over it, on flat ground:
//!   cargo run --release --bin pick -- <pipeline/cache/solids> <spec|landmark>
//! Writes pick-<kind>.bin (nine floats a triangle: east, north, up from the item's origin) and pick-<kind>.json: each
//! open footprint, `cut`: the height its own outline is pulled up from to its top as before (0: never, it is drawn open
//! all the way up: a stand, a canopy, a bare frame), and its triangles by the ground they stand on.
//! `met` then looks at them on the ground they really stand on, and what it finds missing (met-<kind>.json) is taken here too.
use accra_solids::items::{area, from_edge, inside, Foot, Items, Tri, DRAPED};
use accra_solids::reach::{Grid, Over, CELL};
use serde_json::json;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

/// a footprint is open when this much of it is walked in under something drawn over it (m2), this far in (m)
const ROOFED: f32 = 10.0;
const DEEP: f32 = 1.2;
/// how far round its footprint a building's own triangles are taken (m): the columns of an arcade, its steps
const ROUND: f32 = 2.5;
/// and how far out a wall is looked for that keeps somebody out
const STRAY: f32 = 12.0;
/// how far out the raised paving is followed that a floor or its steps come down to, on a landmark's own ground (m): the
/// forecourt of Parliament House stands half a metre over the grass, and who walked on it sank to the thighs
const APRON: f32 = 45.0;
/// closed at a height: this much of the outline is shut off from the air round it
const SHUT: f32 = 0.7;
/// a ceiling higher than this is an eave (m)
const EAVE: f32 = 12.0;
/// how far in from its outline a roof's eaves are looked for
const EAVES: f32 = 1.6;

/// a model's footprint with this share of it walked over is no building as drawn: the ground of a square, a yard, a car
/// park the map has a house on. Solid is what is drawn there, which may be nothing
const TROD: f32 = 0.45;
/// and one that much of which is walked over (m2), less than that share of it, stands out past what is drawn: its ground
/// floor is as drawn, its outline pulled up from `LID` where nothing drawn over the ground says how high (m)
const PAST: f32 = 15.0;
const LID: f32 = 4.0;

/// how far a closed building's outline may stand over its roof as drawn (m)
const OVER: f32 = 0.5;
/// or how far under it
const UNDER: f32 = 2.0;
/// paving and lawns laid on the terrain are taken whole where they lie higher than this over it (m), or this share of them is taken
const LAID: f32 = 0.15;
const MOST: f32 = 0.4;
/// or this share of them lies on one that is: a thin one, and one that high (two of the roundabouts at Jubilee House's corners lie
/// mostly outside its court)
const ON: [f32; 2] = [0.5, 0.1];
/// a wall in stripes or a floor of two pavings keeps them: two faces beside each other in one plane, each this large (m2), their colours this far apart
/// (the bake folded the cladding of the University's stadium into faces half as wide again as its red and grey stripes, and the
/// conference centre's dark terrace into its light one)
const STRIPE: f32 = 2.0;
const APART: i32 = 90;
const ALIKE: i32 = 40;
/// and lines painted on a floor, no wider than this (m): half of the lanes of the University's tracks were folded away
const LINE: f32 = 0.2;
const PANE: [u8; 3] = [60, 69, 77];

/// tools/solids/choices.json, and what `plans` found
struct Choices { leave: Vec<String>, whole: Vec<String>, also: Vec<String>, bare: Vec<String>, block: Vec<String>, short: Vec<String>, tall: Vec<String>, porch: std::collections::HashMap<String, ([f64; 4], f32)> }

struct Pick { item: usize, foot: usize, cut: f32, porch: bool, stats: [f32; 6], tris: Vec<(u8, Tri)> }

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let (dir, kind) = (std::path::PathBuf::from(&a[0]), a[1].as_str());
    let its = Items::read(&dir, kind);
    let j: serde_json::Value = serde_json::from_slice(&std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../../tools/solids/choices.json")).unwrap()).unwrap();
    let ids = |k: &str| j[k].as_object().unwrap().keys().cloned().collect::<Vec<String>>();
    // (the landmarks' footprints walked over as drawn, no roof or not: `plans`)
    let trod: Vec<(String, f32, f32)> = if kind != "landmark" { Vec::new() } else {
        std::fs::read_to_string(dir.join("trod-landmark.tsv")).expect("run plans first").lines().map(|l| { let c: Vec<&str> = l.split('\t').collect(); (c[1].into(), c[2].parse().unwrap(), c[3].parse().unwrap()) }).collect()
    };
    let bare = trod.iter().filter(|t| t.1 > TROD).map(|t| t.0.clone()).chain(ids("bare")).collect();
    let porch: std::collections::HashMap<String, ([f64; 4], f32)> = j["porch"].as_object().unwrap().iter().map(|(k, v)| (k.clone(), (std::array::from_fn(|i| v["box"][i].as_f64().unwrap()), v["from"].as_f64().unwrap() as f32))).collect();
    // (not a hollow model with a slip of open ground beside it: opened, all its inside would be)
    let hollow: std::collections::HashMap<String, f32> = std::fs::read_to_string(dir.join(format!("open-{kind}.tsv"))).unwrap_or_default().lines()
        .filter_map(|l| { let c: Vec<&str> = l.split('\t').collect(); Some((c.get(2)?.to_string(), c.iter().find_map(|v| v.strip_prefix("shell "))?.parse().ok()?)) }).collect();
    let past = trod.iter().filter(|t| t.1 <= TROD && t.1 * t.2 >= PAST && hollow.get(&t.0).copied().unwrap_or(0.0) < 5.0 * t.1 * t.2).map(|t| t.0.clone());
    let ch = Choices { leave: ids("leave"), whole: ids("whole"), also: ids("also").into_iter().chain(past).chain(porch.keys().cloned()).collect(), bare, block: ids("block"), short: Vec::new(), tall: Vec::new(), porch };
    // (the landmarks' open footprints: `plans`, walked over whole models, so none is entered through a neighbour's shell)
    let known: Option<std::collections::HashSet<(String, String)>> = (kind == "landmark").then(|| {
        std::fs::read_to_string(dir.join("open-landmark.tsv")).expect("run plans first").lines().map(|l| { let c: Vec<&str> = l.split('\t').collect(); (c[0].into(), c[2].into()) }).collect()
    });
    // (a closed building beside an open one of its model whose outline, as high as the map has it, stands over the roof that is drawn:
    // as drawn too. STEM Academy's long wing was 36 m tall and is 17.7, and UG's gate had its two wings' blocks through their roofs.
    // One that stands far under it is closed up to its eaves where it is drawn shut up to them, else as high as on record, and solid as
    // drawn over that (`met`): Kotoka Terminal 3's hall was solid to 10 m of its 23, and near the camera on Low and Medium had no roof)
    let mut ch = ch;
    if let Some(open) = &known {
        // (open by its walk or by a choice: Holy Spirit Cathedral, of which only the forecourt is, kept a block 16 m over its roof)
        let any = |it: &accra_solids::items::Item| it.feet.iter().any(|f| open.contains(&(it.id.clone(), f.id.clone())) || [&ch.also, &ch.bare, &ch.whole].iter().any(|l| l.contains(&f.id)));
        // (not one solid as drawn whole, `all`: the map's old houses under the National Cathedral's floor stay as they are)
        let with: Vec<&accra_solids::items::Item> = its.list.iter().filter(|it| j["all"].get(&it.id).is_none() && any(it)).collect();
        for it in with {
            for f in &it.feet {
                if [&ch.also, &ch.bare, &ch.block, &ch.whole].iter().any(|l| l.contains(&f.id)) { continue; }
                let (Some((mid, eaves)), left) = (roofs(&its, it, f), ch.leave.contains(&f.id)) else { continue };
                let h = mid.min(eaves);
                // (one the map holds up over the ground, a canopy: never closed down to it)
                if !left && f.base > 0.0 { ch.tall.push(f.id.clone()); continue; }
                if !left && f.top > h + OVER { ch.tall.push(f.id.clone()); continue; }
                if f.top < mid - UNDER && (left || !open.contains(&(it.id.clone(), f.id.clone()))) {
                    let shut = h < f.top + UNDER || drawn_shut(&its, it, f, f.top, h);
                    eprintln!("{} {}: closed, {:.1} m on record, {mid:.1} as drawn, {h:.1} at its eaves: {}", it.id, f.id, f.top, if shut { "closed up to those" } else { "as drawn over its record" });
                    if !shut { ch.short.push(f.id.clone()); }
                    ch.block.push(f.id.clone());
                    ch.leave.retain(|l| *l != f.id);
                }
            }
        }
    }
    // (what stands under a fuel station's canopy is the station's: src/gen/fuel/kit.ts, its solids wasm/accra-gen solids.rs)
    let fuel: std::collections::HashSet<String> = if kind == "spec" { Items::read(&dir, "fuel").list.iter().flat_map(|i| i.feet.iter().map(|f| f.id.clone())).collect() } else { Default::default() };
    let jobs: Vec<(usize, usize)> = its.list.iter().enumerate().flat_map(|(i, it)| (0..it.feet.len()).map(move |f| (i, f)))
        .filter(|&(i, f)| !ch.leave.contains(&its.list[i].feet[f].id) && (kind != "landmark" || !its.list[i].meta["low"].as_bool().unwrap_or(its.list[i].meta["low"].is_string())) && !fuel.contains(&its.list[i].feet[f].id) && (ch.also.contains(&its.list[i].feet[f].id) || ch.tall.contains(&its.list[i].feet[f].id) || ch.block.contains(&its.list[i].feet[f].id) || ch.bare.contains(&its.list[i].feet[f].id) || known.as_ref().is_none_or(|k| k.contains(&(its.list[i].id.clone(), its.list[i].feet[f].id.clone()))))).collect();
    // (ONLY=<ids,>: a look at some of them, nothing written; PAST=1: where a landmark's walk still differs)
    let only = std::env::var("ONLY").ok();
    let jobs: Vec<(usize, usize)> = jobs.into_iter().filter(|j| only.as_ref().is_none_or(|o| o.split(',').any(|v| v == its.list[j.0].id))).collect();
    let (next, out) = (AtomicUsize::new(0), Mutex::new(Vec::new()));
    std::thread::scope(|s| {
        for _ in 0..4 {
            s.spawn(|| loop {
                let Some(&(i, f)) = jobs.get(next.fetch_add(1, Ordering::Relaxed)) else { break };
                if let Some(p) = pick(&its, &ch, i, f) { out.lock().unwrap().push(p); }
            });
        }
    });
    let mut picks = out.into_inner().unwrap();
    for p in &picks { let f = &its.list[p.item].feet[p.foot]; if ch.tall.contains(&f.id) && p.stats[0] < ROOFED { eprintln!("{} {}: closed, {:.1} m on record, {:.1} as drawn: as drawn", its.list[p.item].id, f.id, f.top, p.stats[4]); } }
    picks.sort_by_key(|p| (p.item, p.foot));
    if kind == "landmark" { strays(&its, &mut picks); }
    met(&dir, kind, &its, &mut picks);
    if kind == "landmark" { sheets(&its, &mut picks); }
    if kind == "landmark" { laid(&dir, &its, &mut picks); }
    // (`all`: a model whose building stands over none of its footprints. In one piece, so the bake leaves no seams in it)
    for (id, v) in j["all"].as_object().unwrap() {
        let Some(to) = picks.iter().position(|p| its.list[p.item].id == *id && its.list[p.item].feet[p.foot].id == v["with"].as_str().unwrap()) else { continue };
        let it = &its.list[picks[to].item];
        let item = picks[to].item;
        // (and what lies at its floor's level or under it where the land falls away: `met` and `laid` found that)
        let mut had: std::collections::HashSet<[u32; 9]> = Default::default();
        for p in picks.iter_mut().filter(|p| p.item == item) { had.extend(p.tris.drain(..).map(|t| t.1.map(f32::to_bits))); }
        let grounds = its.grounds(it);
        picks[to].tris = its.tris(it).enumerate().filter(|(_, t)| t[2].max(t[5]).max(t[8]) >= 0.03 || had.contains(&t.map(f32::to_bits))).map(|(k, t)| (grounds.get(k).copied().unwrap_or(0), *t)).collect();
        eprintln!("{id}: all of it, {} triangles, with {}", picks[to].tris.len(), v["with"]);
    }
    if only.is_some() { return; }
    // (paving two of a model's buildings come down to is the first one's)
    let mut had: std::collections::HashSet<(usize, [u32; 9])> = Default::default();
    for p in &mut picks { let i = p.item; p.tris.retain(|t| had.insert((i, t.1.map(f32::to_bits)))); }
    let (mut bin, mut keep, mut list, mut at) = (Vec::<u8>::new(), Vec::<u8>::new(), Vec::new(), 0usize);
    let rgb = std::fs::read(dir.join(format!("{kind}.rgb"))).expect("run tools/solids/dump.mjs first");
    for p in &mut picks {
        let (it, f) = (&its.list[p.item], &its.list[p.item].feet[p.foot]);
        p.tris.sort_by_key(|t| t.0);
        let mut parts = Vec::new();
        let of: std::collections::HashMap<[u32; 9], [u8; 3]> = it.parts.iter().flat_map(|(_, a, n)| *a..*a + *n).map(|k| (its.tri(k).map(f32::to_bits), std::array::from_fn(|q| rgb[k * 3 + q]))).collect();
        for g in p.tris.chunk_by(|a, b| a.0 == b.0) {
            keep.extend(striped(g, &of).iter().zip(coloured(g, &of)).map(|(s, c)| s | c << 1));
            for t in g { for v in t.1 { bin.extend_from_slice(&v.to_le_bytes()); } }
            parts.push(json!({ "ground": g[0].0, "first": at, "count": g.len() }));
            at += g.len();
        }
        let s = p.stats;
        println!("{}\t{}\t{}\t{}cut {:.1}\ttop {:.1}\troofed {:.0}\tdeep {:.1}\tshut {:.2}\tfrom {:.1}\troof {:.1}\tplug {}\tkept {}", it.id, it.name, f.id, if ch.bare.contains(&f.id) { "bare " } else { "" }, p.cut, f.top, s[0], s[1], s[2], s[3], s[4], s[5], p.tris.len());
        list.push(json!({ "id": it.id, "name": it.name, "foot": f.id, "at": it.meta["feet"][p.foot]["at"], "ground": it.meta["ground"], "groups": it.meta["groups"], "cut": p.cut, "porch": ch.porch.get(&f.id).map(|p| p.0), "top": s[4], "x": it.at[0], "y": it.at[1], "parts": parts }));
    }
    std::fs::write(dir.join(format!("pick-{kind}.bin")), bin).unwrap();
    eprintln!("{kind}: {} triangles of stripes kept as they are", keep.iter().filter(|k| **k > 0).count());
    std::fs::write(dir.join(format!("pick-{kind}.keep")), keep).unwrap();
    std::fs::write(dir.join(format!("pick-{kind}.json")), serde_json::to_vec(&list).unwrap()).unwrap();
    eprintln!("{kind}: {} open footprints, {at} triangles", picks.len());
}

/// the drawn triangles `met` found somebody comes to on the real ground, each with the nearest open footprint of its model
fn met(dir: &std::path::Path, kind: &str, its: &Items, picks: &mut [Pick]) {
    let Ok(b) = std::fs::read(dir.join(format!("met-{kind}.json"))) else { return };
    let j: serde_json::Value = serde_json::from_slice(&b).unwrap();
    let mut n = 0;
    for run in picks.chunk_by_mut(|a, b| a.item == b.item) {
        let it = &its.list[run[0].item];
        let Some(l) = j[&it.id].as_array() else { continue };
        let want: std::collections::HashSet<usize> = l.iter().map(|k| k.as_u64().unwrap() as usize).collect();
        let had: std::collections::HashSet<[u32; 9]> = run.iter().flat_map(|p| p.tris.iter().map(|t| t.1.map(f32::to_bits))).collect();
        let grounds = its.grounds(it);
        for (k, t) in its.tris(it).enumerate().filter(|(k, t)| want.contains(k) && !had.contains(&t.map(f32::to_bits))) {
            let (x, y) = ((t[0] + t[3] + t[6]) / 3.0, (t[1] + t[4] + t[7]) / 3.0);
            let far = |p: &Pick| { let f = &it.feet[p.foot]; if inside(f, x, y) { 0.0 } else { from_edge(f, x, y) } };
            let to = (0..run.len()).min_by(|a, b| far(&run[*a]).total_cmp(&far(&run[*b]))).unwrap();
            run[to].tris.push((grounds.get(k).copied().unwrap_or(0), *t));
            n += 1;
        }
    }
    eprintln!("{kind}: {n} triangles more that are met on the real ground");
    // what stands over the roof an outline is pulled up to is solid as drawn, all of it: of the National Mosque's minarets
    // the rays had met the balcony and the tip and not the shaft between them, which hung in the air
    for p in picks.iter_mut().filter(|p| p.cut > 0.0) {
        let it = &its.list[p.item];
        let f = &it.feet[p.foot];
        let over = p.stats[4] + 0.3;
        let high = |t: &Tri| t[2].max(t[5]).max(t[8]) > over;
        let had: std::collections::HashSet<[u32; 9]> = p.tris.iter().map(|t| t.1.map(f32::to_bits)).collect();
        let grounds = its.grounds(it);
        let n = p.tris.len();
        for (k, t) in its.tris(it).enumerate().filter(|(_, t)| high(t) && !had.contains(&t.map(f32::to_bits))) {
            let (x, y) = ((t[0] + t[3] + t[6]) / 3.0, (t[1] + t[4] + t[7]) / 3.0);
            let far = |f: &Foot| if inside(f, x, y) { 0.0 } else { from_edge(f, x, y) };
            let mine = far(f);
            if mine < STRAY && it.feet.iter().all(|o| far(o) >= mine) { p.tris.push((grounds.get(k).copied().unwrap_or(0), *t)); }
        }
        if p.tris.len() > n { eprintln!("{} {}: {} triangles more over its roof at {over:.1}", it.id, f.id, p.tris.len() - n); }
    }
}

/// A canopy, a flat roof or a ramp held up over the ground clear of every footprint is taken whole where a piece of it is: of the covered way behind
/// the Law Courts a corner between two footprints was in the reach of neither, a hole in it for a bullet on every preset and to be seen from the air on Low
fn sheets(its: &Items, picks: &mut [Pick]) {
    let mut n = 0;
    for run in picks.chunk_by_mut(|a, b| a.item == b.item) {
        let it = &its.list[run[0].item];
        let had: std::collections::HashSet<[u32; 9]> = run.iter().flat_map(|p| p.tris.iter().map(|t| t.1.map(f32::to_bits))).collect();
        let tris: Vec<Tri> = its.tris(it).copied().collect();
        let way = |t: &Tri| {
            let (a, b) = (std::array::from_fn::<f32, 3, _>(|k| t[3 + k] - t[k]), std::array::from_fn::<f32, 3, _>(|k| t[6 + k] - t[k]));
            let c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
            let l = (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]).sqrt();
            (c.map(|v| v / l.max(1e-9)), l / 2.0)
        };
        // (lying, or the edge strip of one that does; the rest are walls)
        let of: Vec<Option<([f32; 3], bool)>> = tris.iter().map(|t| {
            let (w, size) = way(t);
            let (lo, hi) = (t[2].min(t[5]).min(t[8]), t[2].max(t[5]).max(t[8]));
            if size < 0.05 || lo < 1.5 || !(w[2].abs() > 0.5 || w[2].abs() < 0.2 && hi - lo < 0.6) { return None; }
            let (x, y) = ((t[0] + t[3] + t[6]) / 3.0, (t[1] + t[4] + t[7]) / 3.0);
            Some((w, size > 0.3 && !it.feet.iter().any(|f| inside(f, x, y))))
        }).collect();
        let edges = |t: &Tri| {
            let c = |k: usize| std::array::from_fn::<i32, 3, _>(|a| (t[k * 3 + a] * 20.0).round() as i32);
            [[0, 1], [1, 2], [2, 0]].map(|[a, b]| { let (a, b) = (c(a), c(b)); [a.min(b), a.max(b)] })
        };
        let mut by: std::collections::HashMap<[[i32; 3]; 2], Vec<usize>> = Default::default();
        for (k, t) in tris.iter().enumerate().filter(|(k, _)| of[*k].is_some()) { for e in edges(t) { by.entry(e).or_default().push(k); } }
        let mut taken: Vec<bool> = tris.iter().map(|t| had.contains(&t.map(f32::to_bits))).collect();
        let mut go: Vec<usize> = (0..tris.len()).filter(|&k| taken[k] && of[k].is_some()).collect();
        let (grounds, first) = (its.grounds(it), n);
        while let Some(k) = go.pop() {
            for j in edges(&tris[k]).iter().flat_map(|e| by[e].clone()) {
                let (Some((a, _)), Some((b, free))) = (of[k], of[j]) else { continue };
                if taken[j] || !free || (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).abs() < 0.99 { continue; }
                taken[j] = true;
                let t = &tris[j];
                let (x, y) = ((t[0] + t[3] + t[6]) / 3.0, (t[1] + t[4] + t[7]) / 3.0);
                let to = (0..run.len()).min_by(|a, b| from_edge(&it.feet[run[*a].foot], x, y).total_cmp(&from_edge(&it.feet[run[*b].foot], x, y))).unwrap();
                run[to].tris.push((grounds.get(j).copied().unwrap_or(0), *t));
                n += 1;
                go.push(j);
            }
        }
        if n > first { eprintln!("{}: {} triangles more of canopies, flat roofs and ramps partly taken", it.id, n - first); }
    }
}

/// Paving and lawns laid on the terrain, of which only what lies in reach was taken: the rest of each that lies high enough to be
/// stepped up on, or that is mostly taken, with the building that has most of it, and then whatever lies on one of those (Jubilee
/// House's lawns are laid on the paving of its whole court). (Of the others `paint` draws nothing: Low and Medium had torn-off
/// corners of them)
fn laid(dir: &std::path::Path, its: &Items, picks: &mut [Pick]) {
    let rgb = std::fs::read(dir.join("landmark.rgb")).unwrap();
    let (mut n, mut whole, mut level) = (0, 0, 0);
    for run in picks.chunk_by_mut(|a, b| a.item == b.item) {
        let it = &its.list[run[0].item];
        let had: std::collections::HashMap<[u32; 9], usize> = run.iter().enumerate().flat_map(|(k, p)| p.tris.iter().map(move |t| (t.1.map(f32::to_bits), k))).collect();
        // (one on the model's own level, not the terrain's: whole where it is mostly taken. Half of a light stripe was left out at the end of
        // the University's pitch)
        for s in its.laid(it, &rgb, 0) {
            let mut by = vec![0.0f32; run.len()];
            for &k in &s.tris { if let Some(&p) = had.get(&its.tri(k).map(f32::to_bits)) { by[p] += area(&its.tri(k)); } }
            if by.iter().sum::<f32>() < MOST * s.area { continue; }
            let to = (0..by.len()).max_by(|a, b| by[*a].total_cmp(&by[*b])).unwrap();
            let more: Vec<(u8, Tri)> = s.tris.iter().map(|&k| its.tri(k)).filter(|t| !had.contains_key(&t.map(f32::to_bits))).map(|t| (0, t)).collect();
            level += more.len();
            run[to].tris.extend(more);
        }
        let l = its.laid(it, &rgb, DRAPED);
        let mut to: Vec<Option<usize>> = l.iter().map(|l| {
            let mut by = vec![0.0f32; run.len()];
            for &k in &l.tris { if let Some(&p) = had.get(&its.tri(k).map(f32::to_bits)) { by[p] += area(&its.tri(k)); } }
            let got = by.iter().sum::<f32>();
            if got == 0.0 || (l.up <= LAID && got < MOST * l.area) { return None; }
            (0..by.len()).max_by(|a, b| by[*a].total_cmp(&by[*b]))
        }).collect();
        // (how much of one lies over another, by the middles of its triangles)
        let middle = |t: &Tri| [(t[0] + t[3] + t[6]) / 3.0, (t[1] + t[4] + t[7]) / 3.0];
        let over = |t: &Tri, p: [f32; 2]| {
            let side = |a: usize, b: usize| (t[b] - t[a]) * (p[1] - t[a + 1]) - (t[b + 1] - t[a + 1]) * (p[0] - t[a]);
            let (a, b, c) = (side(0, 3), side(3, 6), side(6, 0));
            (a >= 0.0 && b >= 0.0 && c >= 0.0) || (a <= 0.0 && b <= 0.0 && c <= 0.0)
        };
        let mut next: Vec<usize> = (0..l.len()).filter(|&k| to[k].is_some()).collect();
        while let Some(u) = next.pop() {
            for k in (0..l.len()).filter(|&k| k != u) {
                if to[k].is_some() { continue; }
                let on: f32 = l[k].tris.iter().map(|&t| its.tri(t)).filter(|t| { let m = middle(t); l[u].tris.iter().any(|&b| over(&its.tri(b), m)) }).map(|t| area(&t)).sum();
                if on > ON[(l[k].up > LAID) as usize] * l[k].area { to[k] = to[u]; next.push(k); }
            }
        }
        for (l, to) in l.iter().zip(to).filter_map(|(l, t)| t.map(|t| (l, t))) {
            let more: Vec<(u8, Tri)> = l.tris.iter().map(|&k| its.tri(k)).filter(|t| !had.contains_key(&t.map(f32::to_bits))).map(|t| (DRAPED, t)).collect();
            whole += !more.is_empty() as usize;
            n += more.len();
            run[to].tris.extend(more);
        }
    }
    eprintln!("landmark: {n} triangles more of {whole} pavings and lawns taken whole, {level} of those on their model's own level");
}

/// What a landmark with open buildings draws round them past every outline (a wing the map has not, a forecourt, gates,
/// planters, walls): the whole model walked as drawn, and walked with what was picked and the closed buildings' outlines
/// solid. Where somebody gets in the second and not in the first something drawn is missing, and where a floor drawn is not
/// under them: those triangles, within `APRON` of an open building, go with the nearest one.
fn strays(its: &Items, picks: &mut [Pick]) {
    let mut runs: Vec<&mut [Pick]> = picks.chunk_by_mut(|a, b| a.item == b.item).collect();
    let next = Mutex::new(&mut runs);
    std::thread::scope(|s| {
        for _ in 0..3 {
            s.spawn(|| loop {
                let run = { let mut n = next.lock().unwrap(); let l = std::mem::take(&mut **n); let Some((a, b)) = split(l) else { break }; **n = b; a };
                stray(its, run);
            });
        }
    });
}
fn split<'a, 'b>(mut l: Vec<&'a mut [Pick]>) -> Option<(&'a mut [Pick], Vec<&'a mut [Pick]>)> { l.pop().map(|a| (a, l)) }

fn stray(its: &Items, run: &mut [Pick]) {
    let it = &its.list[run[0].item];
    // (a building open at one porch counts as closed here: nothing round it is looked for)
    if run.iter().all(|p| p.porch) { return; }
    let g = Grid::whole(its, it);
    let at = g.walk(|i| g.border(i));
    let bits = |t: &Tri| t.map(f32::to_bits);
    let mut had: std::collections::HashSet<[u32; 9]> = run.iter().flat_map(|p| p.tris.iter().map(|t| bits(&t.1))).collect();
    let grounds = its.grounds(it);
    let near = |x: f32, y: f32| (0..run.len()).filter(|k| !run[*k].porch).map(|k| { let f = &it.feet[run[k].foot]; (if inside(f, x, y) { 0.0 } else { from_edge(f, x, y) }, k) }).min_by(|a, b| a.0.total_cmp(&b.0)).unwrap();
    // (the columns near an open building, and what the closed outlines fill)
    let far: Vec<f32> = (0..g.nx * g.ny).map(|i| { let c = g.centre(i); near(c[0], c[1]).0 }).collect();
    let mut walls: Vec<(usize, f32, f32)> = Vec::new();
    for f in &it.feet {
        let p = run.iter().find(|p| it.feet[p.foot].id == f.id);
        // (a block stands as high as its roof is drawn)
        let hi = p.filter(|p| p.porch && p.cut > 0.0 && p.tris.is_empty()).map_or(f.top, |p| p.stats[4]);
        let lo = match p { Some(p) if p.porch => f.base, Some(p) if p.cut > 0.0 => p.cut, Some(_) => continue, None => f.base };
        let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
        for p in &f.rings[0] { b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])]; }
        let col = |v: f32, o: f32, n: usize| (((v - o) / CELL).max(0.0) as usize).min(n - 1);
        for y in col(b[1], g.y0, g.ny)..=col(b[3], g.y0, g.ny) {
            for x in col(b[0], g.x0, g.nx)..=col(b[2], g.x0, g.nx) { let i = y * g.nx + x; let c = g.centre(i); if inside(f, c[0], c[1]) { walls.push((i, lo, hi)); } }
        }
    }
    let stood = |w: &Vec<f32>| w.iter().any(|h| *h < 3.0);
    let (mut more, mut left) = (Vec::<(usize, (u8, Tri))>::new(), 0.0);
    let (mut all, mut last, mut was, mut past_m2) = (false, false, String::new(), 0.0);
    for turn in 0..6 {
        let mut q = g.like();
        for t in run.iter().flat_map(|p| p.tris.iter()).map(|t| &t.1).chain(more.iter().map(|m| &m.1 .1)) { if t[2].min(t[5]).min(t[8]) < 30.0 { q.add(t); } }
        for w in &walls { q.fill(w.0, w.1, w.2); }
        q.ground(0.0);
        q.settle();
        let on = q.walk(|i| q.border(i));
        // (a wall round it all, or the steps up to it, may stand further out)
        let close: Vec<bool> = far.iter().map(|d| *d < if all { APRON * 2.0 } else { APRON }).collect();
        let leak: Vec<bool> = (0..on.len()).map(|i| close[i] && stood(&on[i]) && !stood(&at[i])).collect();
        let lost: Vec<bool> = (0..on.len()).map(|i| close[i] && at[i].iter().any(|h| *h > 0.12 && *h < 4.0 && !on[i].iter().any(|q| (q - h).abs() < 0.12))).collect();
        let area = |s: &[bool]| s.iter().filter(|l| **l).count() as f32 * CELL * CELL;
        left = area(&leak) + area(&lost);
        // (for the eye: closed outlines that stand out past what is drawn, over ground walked on)
        if turn == 0 { let past: Vec<bool> = (0..on.len()).map(|i| close[i] && stood(&at[i]) && !stood(&on[i])).collect(); past_m2 = area(&past);
            if std::env::var("PAST").is_ok() {
                let mut by = std::collections::BTreeMap::<String, f32>::new();
                for i in (0..past.len()).filter(|&i| past[i]) { let c = g.centre(i); let k = it.feet.iter().find(|f| inside(f, c[0], c[1])).map_or("open ground".to_string(), |f| format!("{}{}", f.id, run.iter().find(|p| it.feet[p.foot].id == f.id).map_or(String::new(), |p| format!(" (picked, cut {:.1})", p.cut)))); *by.entry(k).or_default() += CELL * CELL; }
                for (k, m) in by { if m > 8.0 { eprintln!("   past {} {k} {m:.0} m2", it.id); } }
            } }
        if turn == 0 { was = format!("{}: {:.0} m2 walked and drawn shut, {:.0} m2 of floor not solid", it.id, area(&leak), area(&lost)); }
        if left < 2.0 || turn == 5 || last {
            if left > 10.0 && std::env::var("PAST").is_ok() {
                let bad: Vec<usize> = (0..leak.len()).filter(|&i| leak[i] || lost[i]).collect();
                for &i in bad.iter().step_by(bad.len() / 12 + 1) { let c = g.centre(i); eprintln!("   left {} {} at {:.1},{:.1}: drawn {:?} stood {:?}; solid {:?} stood {:?}", it.id, if leak[i] { "leak" } else { "lost" }, c[0] as f64 + it.at[0], c[1] as f64 + it.at[1], g.spans_at(i), at[i], q.spans_at(i), on[i]); }
            }
            break;
        }
        // (the walls they came in by, not all that stands inside: the leak's columns beside those stood in as drawn)
        let mut edge: Vec<bool> = at.iter().map(|h| stood(h)).collect();
        for _ in 0..3 { edge = g.grow(&edge); }
        let mut low: Vec<bool> = (0..leak.len()).map(|i| lost[i] || leak[i] && (all || edge[i])).collect();
        low = g.grow(&low);
        let n = more.len();
        for (k, t) in its.tris(it).enumerate() {
            let (lo, hi) = (t[2].min(t[5]).min(t[8]), t[2].max(t[5]).max(t[8]));
            if hi < 0.03 || lo > 30.0 || had.contains(&bits(t)) || !(if lo < 4.5 { g.touches(t, &low) } else { turn == 0 && g.touches(t, &leak) }) { continue; }
            had.insert(bits(t));
            let to = near((t[0] + t[3] + t[6]) / 3.0, (t[1] + t[4] + t[7]) / 3.0).1;
            more.push((to, (grounds.get(k).copied().unwrap_or(0), *t)));
        }
        // (what keeps them out stands further in: all of it, once)
        if more.len() == n { last = all; all = true; }
    }
    eprintln!("{was}; {} triangles more, {left:.0} m2 left; {past_m2:.0} m2 walked as drawn stand under a closed outline", more.len());
    for (k, t) in more { run[k].tris.push(t); }
}

/// how high the roof of a footprint is drawn: the highest level face over each of its columns, half of them no higher. All
/// of the model, not only what is under 30 m: the outlines of KASS Towers, Number One Oxford Street and a tower by the airport
/// ended at 28 m, and a bullet or a helicopter met nothing over that. And as drawn, not as on record: the Law Courts stood 16 m over their roof
/// But no higher than its eaves (a fifth of the columns along the outline are no higher): pulled up to the middle of a pitched roof,
/// the walls of Achimota School's wings stood 1.5 m over their eaves. The roof over that is solid as drawn (below)
fn roof(its: &Items, it: &accra_solids::items::Item, f: &Foot) -> Option<f32> { roofs(its, it, f).map(|(mid, eaves)| mid.min(eaves)) }
/// (over the middle of it, at its eaves)
fn roofs(its: &Items, it: &accra_solids::items::Item, f: &Foot) -> Option<(f32, f32)> {
    let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
    for p in &f.rings[0] { b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])]; }
    let mut g = Grid::new(b);
    for t in its.tris(it) { g.cap(t); }
    let (mut tops, mut edge): (Vec<f32>, Vec<f32>) = Default::default();
    for i in 0..g.nx * g.ny {
        let (c, h) = (g.centre(i), g.top_lid(i));
        if h <= 0.5 || !inside(f, c[0], c[1]) { continue; }
        tops.push(h);
        if from_edge(f, c[0], c[1]) < EAVES { edge.push(h); }
    }
    tops.sort_by(f32::total_cmp);
    edge.sort_by(f32::total_cmp);
    let mid = tops.get(tops.len() / 2).copied()?;
    Some((mid, edge.get(edge.len() / 5).copied().unwrap_or(mid)))
}

/// a number for each of a part's triangles by its colour, two within `ALIKE` the same: `bake.mjs` gives them to the remesher as materials, whose
/// borders it keeps (it slid the edge of the grey foot of the stadium's walls a metre down, for the wall is flat over it)
fn coloured(part: &[(u8, Tri)], of: &std::collections::HashMap<[u32; 9], [u8; 3]>) -> Vec<u8> {
    let mut kinds: Vec<[u8; 3]> = Vec::new();
    part.iter().map(|(_, t)| {
        let c = of.get(&t.map(f32::to_bits)).copied().unwrap_or(PANE);
        kinds.iter().position(|k| (0..3).map(|a| (k[a] as i32 - c[a] as i32).abs()).sum::<i32>() <= ALIKE)
            .unwrap_or_else(|| { if kinds.len() < 127 { kinds.push(c); } kinds.len() - 1 }) as u8
    }).collect()
}

/// which of a part's triangles are stripes on a wall or meet another paving on a floor (`STRIPE`): 1, else 0
fn striped(part: &[(u8, Tri)], of: &std::collections::HashMap<[u32; 9], [u8; 3]>) -> Vec<u8> {
    let mut out = vec![0u8; part.len()];
    let mut edges: std::collections::HashMap<[[i32; 3]; 2], Vec<usize>> = Default::default();
    let face: Vec<([f32; 3], f32, [u8; 3])> = part.iter().map(|(_, t)| {
        let e = |a: usize| [t[a] - t[0], t[a + 1] - t[1], t[a + 2] - t[2]];
        let (a, b) = (e(3), e(6));
        let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
        (n.map(|v| v / l.max(1e-9)), l / 2.0, of.get(&t.map(f32::to_bits)).copied().unwrap_or(PANE))
    }).collect();
    for (k, (_, t)) in part.iter().enumerate().filter(|(k, _)| face[*k].1 > 0.2 && (face[*k].0[2].abs() < 0.3 || face[*k].0[2].abs() > 0.99) && face[*k].2 != PANE) {
        let c: [[i32; 3]; 3] = std::array::from_fn(|q| std::array::from_fn(|a| (t[q * 3 + a] * 100.0).round() as i32));
        for q in 0..3 { let (a, b) = (c[q], c[(q + 1) % 3]); edges.entry([a.min(b), a.max(b)]).or_default().push(k); }
    }
    for l in edges.values() {
        for (i, &a) in l.iter().enumerate() {
            for &b in &l[i + 1..] {
                let (p, q) = (&face[a], &face[b]);
                let apart = (0..3).map(|k| (p.2[k] as i32 - q.2[k] as i32).abs()).sum::<i32>() > APART;
                if apart && p.1 + q.1 > 2.0 * STRIPE && (0..3).map(|k| p.0[k] * q.0[k]).sum::<f32>() > 0.95 { out[a] = 1; out[b] = 1; }
            }
        }
    }
    // (the other half of a stripe)
    for l in edges.values() {
        for &a in l { for &b in l { if out[a] == 1 && out[b] == 0 && face[a].2 == face[b].2 && (0..3).map(|k| face[a].0[k] * face[b].0[k]).sum::<f32>() > 0.95 { out[b] = 2; } } }
    }
    out.iter().zip(part).zip(&face).map(|((k, (_, t)), f)| {
        let long = (0..3).map(|q| { let r = (q + 1) % 3; (0..3).map(|a| (t[q * 3 + a] - t[r * 3 + a]).powi(2)).sum::<f32>() }).fold(0.0, f32::max).sqrt();
        (*k > 0 || (f.0[2].abs() > 0.999 && t[2].max(t[5]).max(t[8]) < 1.0 && long > 2.0 * LINE && 2.0 * f.1 < LINE * long)) as u8
    }).collect()
}

/// is a footprint drawn shut between two heights: the air round it does not get into `SHUT` of it, half metre by half metre
fn drawn_shut(its: &Items, it: &accra_solids::items::Item, f: &Foot, lo: f32, hi: f32) -> bool {
    let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
    for p in &f.rings[0] { b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])]; }
    let mut g = Grid::new([b[0] - 2.0, b[1] - 2.0, b[2] + 2.0, b[3] + 2.0]);
    for t in its.tris(it) { g.add(t); }
    g.settle();
    let within: Vec<bool> = (0..g.nx * g.ny).map(|i| { let c = g.centre(i); inside(f, c[0], c[1]) }).collect();
    let (mut shut, mut all, mut z) = (0usize, 0usize, lo + 0.25);
    while z < hi - 0.4 {
        let air = g.air(z);
        for i in (0..within.len()).filter(|&i| within[i]) { all += 1; shut += !air[i] as usize; }
        z += 0.5;
    }
    shut as f32 >= SHUT * all as f32
}

/// a closed building with one porch: what is drawn in the porch's box, and the outline's walls round the rest of it
fn porch(its: &Items, item: usize, foot: usize, b: [f32; 4], from: f32) -> Pick {
    let (it, f) = (&its.list[item], &its.list[item].feet[foot]);
    let grounds = its.grounds(it);
    let mut tris: Vec<(u8, Tri)> = its.tris(it).enumerate().filter(|(_, t)| {
        let (lo, hi) = (|k: usize| t[k].min(t[k + 3]).min(t[k + 6]), |k: usize| t[k].max(t[k + 3]).max(t[k + 6]));
        lo(2) < from && hi(2) > 0.03 && hi(0) > b[0] && lo(0) < b[2] && hi(1) > b[1] && lo(1) < b[3]
    }).map(|(k, t)| (grounds.get(k).copied().unwrap_or(0), *t)).collect();
    let within = |p: [f32; 2]| p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3];
    for r in &f.rings {
        for k in 0..r.len() {
            let (p, q) = (r[k], r[(k + 1) % r.len()]);
            // (in pieces of half a metre where it comes near the porch, the ones in its box left out)
            let n = if (0..=32).any(|i| { let t = i as f32 / 32.0; within([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]) }) { ((q[0] - p[0]).hypot(q[1] - p[1]) * 2.0).ceil().max(1.0) as usize } else { 1 };
            let at = |i: usize| { let t = i as f32 / n as f32; [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] };
            let mut i = 0;
            while i < n {
                let out = |i: usize| { let (a, c) = (at(i), at(i + 1)); !within([(a[0] + c[0]) * 0.5, (a[1] + c[1]) * 0.5]) };
                if !out(i) { i += 1; continue; }
                let a = at(i);
                while i < n && out(i) { i += 1; }
                let c = at(i);
                tris.push((0, [a[0], a[1], f.base, c[0], c[1], f.base, c[0], c[1], from]));
                tris.push((0, [a[0], a[1], f.base, c[0], c[1], from, a[0], a[1], from]));
            }
        }
    }
    Pick { item, foot, cut: from, porch: true, stats: [0.0, 0.0, 1.0, from, roof(its, it, f).unwrap_or(f.top).max(from), 0.0], tris }
}

fn pick(its: &Items, ch: &Choices, item: usize, foot: usize) -> Option<Pick> {
    let (it, f) = (&its.list[item], &its.list[item].feet[foot]);
    if let Some((b, from)) = ch.porch.get(&f.id) { return Some(porch(its, item, foot, [(b[0] - it.at[0]) as f32, (b[1] - it.at[1]) as f32, (b[2] - it.at[0]) as f32, (b[3] - it.at[1]) as f32], *from)); }
    // (`block`: closed from the ground up, but no higher than it is drawn. Like one open at a porch it counts as closed in `stray`)
    if ch.block.contains(&f.id) { return Some(Pick { item, foot, cut: 0.02, porch: true, stats: [0.0, 0.0, 1.0, 0.0, if ch.short.contains(&f.id) { f.top } else { roof(its, it, f)? }, 0.0], tris: Vec::new() }); }
    let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
    for p in &f.rings[0] { b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])]; }
    let r = ROUND + 1.0;
    let mut g = Grid::new([b[0] - r, b[1] - r, b[2] + r, b[3] + r]);
    // (a tower's floors over 30 m are of no use here)
    for t in its.tris(it).filter(|t| t[2].min(t[5]).min(t[8]) < 30.0) { g.add(t); }
    g.ground(0.0);
    g.settle();
    let at = g.walk(|i| g.border(i));
    let within: Vec<bool> = (0..g.nx * g.ny).map(|i| { let c = g.centre(i); inside(f, c[0], c[1]) }).collect();
    // each column of the footprint somebody gets into: how high they stand, what is over them, its height
    let mut under = Vec::new();
    for (i, hs) in at.iter().enumerate().filter(|(i, _)| within[*i]) {
        if let Some(h) = hs.iter().copied().filter(|h| *h < (f.top - 1.0).min(9.0)).reduce(f32::min) { under.push((i, g.over(i, h), g.lid_at(i, h))); }
    }
    let sum = |high: f32| {
        let l: Vec<_> = under.iter().filter(|u| u.1 == Over::Ceiling && u.2 <= high).collect();
        let deep = l.iter().map(|u| { let c = g.centre(u.0); from_edge(f, c[0], c[1]) }).fold(0.0, f32::max);
        (l.len() as f32 * CELL * CELL, deep, l.into_iter().map(|u| u.2).collect::<Vec<f32>>())
    };
    // (an eave 16 m up is a ceiling to nobody: only where there is no lower one, over a stand's front rows)
    let (mut roofed, mut deep, mut lids) = sum(EAVE);
    let low = roofed >= ROOFED && deep >= DEEP;
    if !low { (roofed, deep, lids) = sum(f32::MAX); }
    // (`also`: too little of it walked under to count as open, but a wall across what is open beside it if left closed)
    // (`tall`: the same for a closed one that would stand over its own roof)
    let tall = ch.tall.contains(&f.id) && (roofed < ROOFED || deep < DEEP);
    let also = ch.also.contains(&f.id) || tall;
    let bare = ch.bare.contains(&f.id) && (roofed < ROOFED || deep < DEEP);
    if !also && !bare && (roofed < ROOFED || deep < DEEP) { return None; }
    lids.sort_by(f32::total_cmp);
    let lid = lids.get((lids.len() * 97 / 100).min(lids.len().max(1) - 1)).copied().unwrap_or(if also && !ch.whole.contains(&f.id) { LID } else { 0.0 });
    // the roof as drawn: the highest face over most of the footprint
    let mut tops: Vec<f32> = (0..within.len()).filter(|i| within[*i]).map(|i| g.top_lid(i)).filter(|h| *h > 0.5).collect();
    tops.sort_by(f32::total_cmp);
    let under30 = tops.get(tops.len() / 2).copied().unwrap_or(f.top).max(lid);
    // closed over that? how much of the outline the air round it does not get into, half metre by half metre to the roof
    let whole = within.iter().filter(|w| **w).count() as f32;
    let (mut shut, mut n, mut z) = (0.0f32, 0, lid + 0.8);
    while z < (under30 - 0.4).min(28.0) {
        let air = g.air(z);
        shut += within.iter().zip(&air).filter(|(w, a)| **w && !**a).count() as f32 / whole;
        n += 1;
        z += 0.5;
    }
    let shut = if n > 0 { shut / n as f32 } else { 0.0 };
    let cut = if (low || also) && shut >= SHUT && !bare && !ch.whole.contains(&f.id) && !(tall && roof(its, it, f).is_some_and(|h| h < lid)) { lid + 0.02 } else { 0.0 };
    // (the hollow inside of a model drawn from outside only is walked into where it is drawn open: filled, it was a wall
    // nobody could see across the opening. Filled is only what is drawn shut and cannot be kept so, below)
    let mut plug = Vec::new();
    // where somebody gets to, with half a metre round it: what is behind a wall they never pass is left out
    let mut seen: Vec<bool> = at.iter().map(|h| !h.is_empty()).collect();
    for _ in 0..3 { seen = g.grow(&seen); }
    let high = if cut > 0.0 { cut } else { f32::MAX };
    let grounds = its.grounds(it);
    let near = |x: f32, y: f32| inside(f, x, y) || from_edge(f, x, y) < ROUND;
    let (mut tris, mut spare, mut far) = (Vec::new(), Vec::new(), Vec::new());
    let apron = if it.meta["kind"] == "landmark" || it.meta["groups"].is_array() { APRON } else { STRAY };
    for (k, t) in its.tris(it).enumerate() {
        let (lo, hi) = (t[2].min(t[5]).min(t[8]), t[2].max(t[5]).max(t[8]));
        // (what lies flat on the ground is the ground's, what is under it is met by nobody)
        if lo > high - 0.01 || hi < 0.03 { continue; }
        let c = [(t[0] + t[3] + t[6]) / 3.0, (t[1] + t[4] + t[7]) / 3.0];
        // (another footprint of the same model stands as its own outline does)
        let theirs = it.feet.len() > 1 && !inside(f, c[0], c[1]) && {
            let mine = from_edge(f, c[0], c[1]);
            it.feet.iter().any(|o| o.id != f.id && (inside(o, c[0], c[1]) || from_edge(o, c[0], c[1]) < mine))
        };
        // (255: draped, each corner on the terrain under it)
        let gr = grounds.get(k).copied().unwrap_or(0);
        if theirs || !near(c[0], c[1]) || (cut > 0.0 && !g.touches(t, &seen)) {
            // (a big slab's middle may lie further out than its edge)
            if from_edge(f, c[0], c[1]) < STRAY || inside(f, c[0], c[1]) { spare.push((gr, *t)); }
            else if hi < 4.5 && !theirs && (0..3).any(|k| from_edge(f, t[k * 3], t[k * 3 + 1]) < apron) { far.push((gr, *t)); }
            continue;
        }
        tris.push((gr, *t));
    }
    // a model that stands out past its outline: the walls left out through which somebody would now get in where they
    // cannot as drawn
    for _ in 0..4 {
        let mut q = Grid::new([b[0] - r, b[1] - r, b[2] + r, b[3] + r]);
        for t in tris.iter().filter(|t| t.1[2].min(t.1[5]).min(t.1[8]) < 30.0) { q.add(&t.1); }
        for t in &plug { q.add(t); }
        q.ground(0.0);
        q.settle();
        let on = q.walk(|i| q.border(i));
        let stood = |w: &Vec<f32>| w.iter().any(|h| *h < 3.0);
        let mut leak: Vec<bool> = on.iter().zip(&at).map(|(a, b)| stood(a) && !stood(b)).collect();
        if leak.iter().zip(&within).filter(|(l, w)| **l && **w).count() as f32 * CELL * CELL < 2.0 { break; }
        q.joined(&mut leak, &within);
        for _ in 0..2 { leak = q.grow(&leak); }
        let n = tris.len();
        spare.retain(|t| { let on = g.touches(&t.1, &leak); if on { tris.push(*t); } !on });
        if tris.len() == n {
            // (what keeps them out is not to be found: the inside filled as high as it is drawn)
            for t in 0..leak.len() { leak[t] &= !stood(&at[t]); }
            let set: std::collections::HashSet<usize> = (0..leak.len()).filter(|i| leak[*i]).collect();
            let mut lids: Vec<f32> = set.iter().map(|i| g.top_lid(*i)).collect();
            lids.sort_by(f32::total_cmp);
            let top = lids.get(lids.len() / 2).copied().unwrap_or(0.0).min(if cut > 0.0 { cut } else { under30.min(12.0) });
            if top > 0.5 { plug.extend(g.plug(&set, top)); }
            break;
        }
    }
    // a floor raised off the ground: the plinth it stands on, the steps down from it and the raised paving they come down to,
    // further out than what was taken round the outline
    if low {
        let r = apron + 1.0;
        let wide = |l: &mut dyn Iterator<Item = &Tri>| {
            let mut g = Grid::new([b[0] - r, b[1] - r, b[2] + r, b[3] + r]);
            for t in l.filter(|t| t[2].min(t[5]).min(t[8]) < 7.0) { g.add(t); }
            g.ground(0.0);
            g.settle();
            let w = g.walk(|i| g.border(i));
            (g, w)
        };
        let (d, drawn) = wide(&mut its.tris(it));
        let (_, solid) = wide(&mut tris.iter().map(|t| &t.1).chain(plug.iter()));
        let floor: Vec<(usize, f32)> = (0..drawn.len()).filter(|&i| { let c = d.centre(i); inside(f, c[0], c[1]) })
            .flat_map(|i| drawn[i].iter().filter(|h| **h > 0.08 && **h < 4.0).map(move |h| (i, *h))).collect();
        let on = d.raised(&drawn, floor);
        let mut lost: Vec<bool> = (0..drawn.len()).map(|i| on[i] && drawn[i].iter().any(|h| *h > 0.08 && *h < 4.0 && !solid[i].iter().any(|q| (q - h).abs() < 0.12))).collect();
        if lost.iter().filter(|l| **l).count() as f32 * CELL * CELL > 2.0 {
            lost = d.grow(&lost);
            let n = tris.len();
            for l in [&mut spare, &mut far] { l.retain(|t| { let up = t.1[2].min(t.1[5]).min(t.1[8]) < 4.5 && d.touches(&t.1, &lost); if up { tris.push(*t); } !up }); }
            if tris.len() > n { eprintln!("{} {}: {} triangles of the way up to it", it.id, f.id, tris.len() - n); }
        }
    }
    // (nothing of it left, or a great deal for a strip under an eave: its outline as before)
    if !bare && (tris.len() < if also { 1 } else { 4 } || (!also && !low && tris.len() > 5000)) { return None; }
    let plugs = plug.len() as f32;
    // (on the ground most of what is kept stands on)
    let mut by = [0usize; 256];
    for t in &tris { by[t.0 as usize] += 1; }
    let on = (0..256).max_by_key(|k| by[*k]).unwrap() as u8;
    tris.extend(plug.into_iter().map(|t| (on, t)));
    Some(Pick { item, foot, cut, porch: false, stats: [roofed, deep, shut, lid, if cut > 0.0 { roof(its, it, f).unwrap_or(f.top).max(lid) } else { under30 }, plugs], tris })
}
