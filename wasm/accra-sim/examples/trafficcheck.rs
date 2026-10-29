//! The traffic's manners (Kobina, 22 Oct 2026: "some cars crossing the red light (the overhead type)", "traffic
//! deadlocks at intersections without traffic lights", "cars don't stop for humans to pass sometimes ... they don't
//! wait for people to completely cross the road before the cars move, hence you see the people moving through the
//! car"). A run of the real lane graph (as simcheck.rs), counting:
//!   vehicles whose front crosses a stop line while its light is red (and amber), with what they last held back for;
//!   junctions where vehicles stand still for over 20 s within reach of the junction (gridlock), sampled each second,
//!   and the vehicles that gave up waiting and went regardless;
//!   people inside a vehicle's body, sampled twice a second, by what the person and the vehicle were doing.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example trafficcheck -- /tmp/traffic.raw [x y] [seconds] [drift m/s]
//! Also the step's time (median, p99), and rings of waiting (vehicles each held back by the next, the last by the first)
//! and what those going regardless were doing; on roundabouts' rings, how many stand and how many leave and join; each
//! kind of contact also as incidents (each pair once, however long it lasts). SEED=<n> another run (the sim takes
//! seed | 1: use odd seeds). SHOW=1 prints examples of each; SHOWB=1 people inside a vehicle beside its road; SHOWD=<kind>
//! the first vehicles driven into another of that kind ("same road", "another road"); RING=1 each vehicle standing on a
//! ring once a minute and what holds it; TRACE_NODE=<node> everyone near that junction the first time it is stuck past a
//! minute; TRACE_DE=<directed edge> TRACE_T=<s> everyone on it and bound for it then; DBG=1 the lights' count;
//! PEOPLE=<people.json> that pack's clips (with Mixamo's, people start, stop and turn as they do in the game).
use accra_sim::Sim;
use std::collections::BTreeMap;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(2080.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-5850.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(300.0);
    let drift: f32 = args.get(5).and_then(|v| v.parse().ok()).unwrap_or(8.0);
    let show = std::env::var("SHOW").is_ok();
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    // length, width, wheel radius, role, weight (lib.rs MODEL_STRIDE): the eight roles' own models
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 120];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else if k == 18 { 2.13 } else if k == 19 { 1.15 } else { 0.0 };
    }
    // (PEOPLE=<people.json>: that pack's clips instead, Mixamo's starts, stops and turns with them)
    if let Ok(pj) = std::env::var("PEOPLE") {
        let text = std::fs::read_to_string(&pj).expect("people.json");
        let list = &text[text.find("\"clips\":[").expect("clips")..];
        let list = &list[..list.find(']').unwrap()];
        let num = |rec: &str, key: &str| -> f32 {
            let at = rec.find(key).map(|k| k + key.len()).unwrap_or(rec.len());
            rec[at..].chars().take_while(|c| c.is_ascii_digit() || *c == '.' || *c == '-').collect::<String>().parse().unwrap_or(0.0)
        };
        for (k, rec) in list.split('}').filter(|r| r.contains("\"len\"")).take(40).enumerate() {
            clips[k * 3] = num(rec, "\"row\":");
            clips[k * 3 + 1] = num(rec, "\"len\":");
            clips[k * 3 + 2] = num(rec, "\"stride\":");
        }
    }
    // the eight people as public/data/v1/npc/people.json has them (simcheck.rs)
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let seed: u32 = std::env::var("SEED").ok().and_then(|v| v.parse().ok()).unwrap_or(12345);
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, seed);
    assert!(sim.ok(), "not a lane graph");
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    println!("lights: {:?} (edge directions ending at one, signal approaches)", sim.lights());
    let dt = 0.05f32;
    let steps = (secs / dt) as usize;
    // by slot: its edge and where its front was the step before
    let mut prev: Vec<Option<(u32, f32)>> = Vec::new();
    let (mut red, mut amber, mut green) = (0u32, 0u32, 0u32);
    let mut red_why: BTreeMap<String, u32> = BTreeMap::new();
    let mut shown_red = 0;
    let mut dbg = if std::env::var("DBG").is_ok() { 0 } else { 99 };
    let mut lit = 0u64;
    let mut step_ms: Vec<f64> = Vec::new();
    let trace_node: Option<u32> = std::env::var("TRACE_NODE").ok().and_then(|v| v.parse().ok());
    let mut traced = false;
    let (mut rings, mut ring_samples, mut shown_ring) = (std::collections::BTreeSet::<Vec<u32>>::new(), 0u64, 0);
    let mut push_why: BTreeMap<String, u32> = BTreeMap::new();
    let mut drove_in: BTreeMap<String, u32> = BTreeMap::new();
    let (mut stuck_samples, mut stuck_nodes_sum, mut pushed_sum, mut samples) = (0u64, 0u64, 0u64, 0u64);
    let mut stuck_at: BTreeMap<u32, u32> = BTreeMap::new();
    let (mut inside, mut inside_moving, mut checks) = (0u64, 0u64, 0u64);
    // the same as incidents: each pair (vehicle and person, or the two vehicles) once however long it lasts
    let (mut inside_pairs, mut drove_pairs) = (std::collections::BTreeSet::<(usize, usize)>::new(), std::collections::BTreeSet::<(usize, usize)>::new());
    let mut inside_why: BTreeMap<String, u32> = BTreeMap::new();
    let mut shown_in = 0;
    // on roundabouts' rings: vehicles on them and standing, sampled each second; and how many left a ring for a road
    // out of it and joined one from a road in, after the first 30 s
    let (mut ring_on, mut ring_standing, mut ring_out, mut ring_in) = (0u64, 0u64, 0u32, 0u32);
    let ring_dbg = std::env::var("RING").is_ok();
    const WHY: [&str; 8] = ["free", "car", "signal", "give way", "person", "stop", "?", "?"];
    for k in 0..steps {
        let t = k as f32 * dt;
        let s0 = std::time::Instant::now();
        sim.step(dt, t, cx + t * drift, cy, 80.0, 8.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
        if t > 20.0 { step_ms.push(s0.elapsed().as_secs_f64() * 1e3) }
        let n = sim.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
            sim.profile_commit();
        }
        let hi = sim.veh_hi();
        prev.resize(hi.max(prev.len()), None);
        for i in 0..hi {
            let Some((de, s, len, _, v, why, jam, pushed)) = sim.veh_road(i) else { prev[i] = None; continue };
            let front = s + len * 0.5;
            if dbg < 99 && t > 20.0 {
                if let Some((line, _)) = sim.edge_light(de) {
                    lit += 1;
                    let elen = sim.edge_end(de).2;
                    if dbg < 6 && k % 40 == 0 { dbg += 1; println!("  dbg: edge {} len {:.1} line {:.1} front {:.1} v {:.1} prev {:?}", de, elen, line, front, v, prev[i]); }
                }
            }
            if let Some((pde, _)) = prev[i] {
                if pde != de && t > 30.0 {
                    match (sim.edge_ring(pde), sim.edge_ring(de)) {
                        (true, false) => ring_out += 1,
                        (false, true) => ring_in += 1,
                        _ => {}
                    }
                }
            }
            if let (Some((pde, pf)), Some((line, asp))) = (prev[i], sim.edge_light(de)) {
                if pde == de && pf < line && front >= line && t > 20.0 {
                    match asp {
                        0 => {
                            red += 1;
                            let key = format!("held for {}{}{}", WHY[why as usize & 7], if pushed { ", going regardless" } else { "" }, if v < 3.0 { ", at a crawl" } else { "" });
                            *red_why.entry(key).or_insert(0) += 1;
                            if show && shown_red < 8 {
                                shown_red += 1;
                                println!("  red run t {:.1}: edge {} front {:.2} line {:.2} v {:.1} held for {} jam {:.0}", t, de, front, line, v, WHY[why as usize & 7], jam);
                            }
                        }
                        1 => amber += 1,
                        _ => green += 1,
                    }
                }
            }
            prev[i] = Some((de, front));
        }
        // (TRACE_DE=<directed edge> TRACE_T=<s>: everyone on it then, and on the edge before it)
        if let (Ok(tde), Ok(tt)) = (std::env::var("TRACE_DE"), std::env::var("TRACE_T")) {
            let (tde, tt): (u32, f32) = (tde.parse().unwrap(), tt.parse().unwrap());
            if (t - tt).abs() < dt * 0.5 {
                for i in 0..hi {
                    let Some((de, s, len, _, v, why, jam, pushed)) = sim.veh_road(i) else { continue };
                    if de != tde && sim.veh_next(i).0 != tde { continue }
                    let p = sim.veh_pose(i).unwrap();
                    let (nd, nl) = sim.veh_next(i);
                    println!("  trace t {:.1}: #{} de {} s {:.1} len {:.1} lane {} -> {} lane {} v {:.1} held for {} by {} jam {:.0}{} more {:?}", t, i, de, s, len, p[6], nd as i64, nl, v, WHY[why as usize & 7], sim.veh_by(i) as i64, jam, if pushed { " PUSHING" } else { "" }, sim.veh_more(i));
                }
            }
        }
        // each second: who has stood for over 20 s within reach of a junction, and at which
        if k % 20 == 19 && t > 30.0 {
            samples += 1;
            let mut nodes: BTreeMap<u32, u32> = BTreeMap::new();
            for i in 0..hi {
                let Some((de, s, len, _, v, why, jam, pushed)) = sim.veh_road(i) else { continue };
                if pushed {
                    pushed_sum += 1;
                    let (_, rad, elen, ctl) = sim.edge_end(de);
                    let by = sim.veh_by(i);
                    let byk = if by == u32::MAX { "nobody".to_string() } else {
                        let b = sim.veh_road(by as usize);
                        match b { Some(b) => format!("one {}{}", if b.4 > 0.3 { "moving" } else { "standing" }, if b.7 { " (going regardless too)" } else { "" }), None => "?".into() } };
                    let key = format!("held for {} by {}, {} its junction{}", WHY[why as usize & 7], byk, if elen - (s + len * 0.5) < rad + 8.0 { "at" } else { "away from" }, if ctl & 2 != 0 { " (giving way)" } else { "" });
                    *push_why.entry(key).or_insert(0) += 1;
                }
                if sim.edge_ring(de) {
                    ring_on += 1;
                    if v < 0.3 {
                        ring_standing += 1;
                        // (RING=1: each standing on a ring once a minute, and what holds it)
                        if ring_dbg && k % 1200 == 1199 {
                            let (nd, _) = sim.veh_next(i);
                            let by = sim.veh_by(i);
                            let byk = if by == u32::MAX { "nobody".to_string() } else { match sim.veh_road(by as usize) {
                                Some(b) => format!("#{} on {}{} s {:.1}/{:.1} v {:.1} held for {}{}", by, b.0, if sim.edge_ring(b.0) { " (ring)" } else { "" }, b.1, sim.edge_end(b.0).2, b.4, WHY[b.5 as usize & 7], if b.7 { " PUSHING" } else { "" }),
                                None => "?".into() } };
                            let (_, _, elen, _) = sim.edge_end(de);
                            println!("  ring t {:.0}: #{} de {} s {:.1}/{:.1} -> {}{} held for {} jam {:.0}{}; by {}", t, i, de, s, elen, nd as i64, if nd != u32::MAX && sim.edge_ring(nd) { " (ring)" } else { "" },
                                WHY[why as usize & 7], jam, if pushed { " PUSHING" } else { "" }, byk);
                        }
                    }
                }
                let (node, rad, elen, ctl) = sim.edge_end(de);
                if v < 0.2 && jam > 20.0 && elen - (s + len * 0.5) < rad + 8.0 && ctl & 1 != 0 && sim.edge_light(de).is_none() {
                    stuck_samples += 1;
                    *nodes.entry(node).or_insert(0) += 1;
                }
            }
            for (&node, &c) in &nodes {
                if c >= 2 {
                    stuck_nodes_sum += 1;
                    *stuck_at.entry(node).or_insert(0) += 1;
                    // (TRACE_NODE=<node>: everyone within 40 m of it, the first time it is stuck past a minute)
                    if trace_node == Some(node) && t > 60.0 && !traced {
                        traced = true;
                        let (nx, ny) = sim.node_at(node);
                        let (hold, until, now, deg) = sim.node_hold(node);
                        println!("  node {} at ({:.1}, {:.1}), {} roads: held by {} for {:.1} s more (t {:.1})", node, nx, ny, deg, hold as i64, until - now, t);
                        for i in 0..hi {
                            let (Some(p), Some((de, s, _, _, v, why, jam, pushed))) = (sim.veh_pose(i), sim.veh_road(i)) else { continue };
                            if (p[0] - nx).hypot(p[1] - ny) > 40.0 { continue }
                            let (en, rad, elen, ctl) = sim.edge_end(de);
                            let (nd, nl) = sim.veh_next(i);
                            println!("    #{} de {} (to node {}, ctl {}, rad {:.1}) s {:.1}/{:.1} lane {} -> {} lane {} v {:.1} held for {} jam {:.0}{} at ({:.1}, {:.1}) heading {:.0}",
                                i, de, en, ctl, rad, s, elen, p[6], nd as i64, nl, v, WHY[why as usize & 7], jam, if pushed { " PUSHING" } else { "" }, p[0], p[1], p[2].to_degrees());
                        }
                    }
                }
            }
        }
        // each second: vehicles standing in a ring of waiting (each held back by the next, the last by the first): a
        // deadlock, which only giving up (going regardless) ends
        if k % 20 == 19 && t > 30.0 {
            let mut seen_now: std::collections::BTreeSet<Vec<u32>> = std::collections::BTreeSet::new();
            for i in 0..hi {
                let Some((_, _, _, _, v, _, _, _)) = sim.veh_road(i) else { continue };
                if v > 0.2 { continue }
                let mut ring = vec![i as u32];
                let mut j = sim.veh_by(i);
                while j != u32::MAX && ring.len() < 24 && !ring.contains(&j) {
                    match sim.veh_road(j as usize) { Some(r) if r.4 < 0.2 => {} _ => break }
                    ring.push(j);
                    j = sim.veh_by(j as usize);
                }
                if j == i as u32 {
                    let mut key = ring.clone();
                    key.sort();
                    if seen_now.insert(key.clone()) {
                        ring_samples += 1;
                        if rings.insert(key) {
                            if show && shown_ring < 6 {
                                shown_ring += 1;
                                println!("  a ring of {} at t {:.0}:", ring.len(), t);
                                for &q in &ring {
                                    let (de, s, _, _, _, why, jam, pushed) = sim.veh_road(q as usize).unwrap();
                                    let p = sim.veh_pose(q as usize).unwrap();
                                    let (en, _, elen, ctl) = sim.edge_end(de);
                                    let (nd, _) = sim.veh_next(q as usize);
                                    println!("    #{} de {} s {:.1}/{:.1} (to node {}, ctl {}) -> {} held for {} by #{} jam {:.0}{} at ({:.1}, {:.1}) heading {:.0}", q, de, s, elen, en, ctl, nd as i64,
                                        WHY[why as usize & 7], sim.veh_by(q as usize), jam, if pushed { " PUSHING" } else { "" }, p[0], p[1], p[2].to_degrees());
                                }
                            }
                        }
                    }
                }
            }
        }
        // twice a second: moving vehicles in each other (bodies less 15 cm all round, on one level), and why the one moving
        // did not stop: the other not in its path (not seen), or in it (it went on through)
        if k % 10 == 9 && t > 20.0 {
            for i in 0..hi {
                let (Some(a), Some(ra)) = (sim.veh_pose(i), sim.veh_road(i)) else { continue };
                if ra.4 < 0.3 { continue }
                for j in 0..hi {
                    if j == i { continue }
                    let (Some(b), Some(rb)) = (sim.veh_pose(j), sim.veh_road(j)) else { continue };
                    if (b[0] - a[0]).abs() > 12.0 || (b[1] - a[1]).abs() > 12.0 || (sim.veh_z(i) - sim.veh_z(j)).abs() > 2.5 { continue }
                    let (af, ag, bf, bg) = (a[2].sin(), -a[2].cos(), b[2].sin(), -b[2].cos());
                    let (al, aw, bl, bw) = (ra.2 * 0.5 - 0.15, ra.3 * 0.5 - 0.15, rb.2 * 0.5 - 0.15, rb.3 * 0.5 - 0.15);
                    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
                    let mut apart = false;
                    for (ux, uy) in [(af, ag), (-ag, af), (bf, bg), (-bg, bf)] {
                        let r1 = (af * ux + ag * uy).abs() * al + (af * uy - ag * ux).abs() * aw;
                        let r2 = (bf * ux + bg * uy).abs() * bl + (bf * uy - bg * ux).abs() * bw;
                        if (dx * ux + dy * uy).abs() > r1 + r2 { apart = true }
                    }
                    if apart { continue }
                    // (the one in front of the other: it drove in)
                    if dx * af + dy * ag <= 0.0 { continue }
                    let rel = if rb.0 == ra.0 { "same road" } else if rb.0 == ra.0 ^ 1 { "other way" } else if sim.veh_next(i).0 == rb.0 { "the road beyond" } else { "another road" };
                    let seen = match sim.veh_in_path(i, j) { Some(_) => "in its path", None => "not in its path" };
                    let key = format!("{}, {}, it held for {}{}", rel, seen, WHY[ra.5 as usize & 7], if ra.7 { ", going regardless" } else { "" });
                    *drove_in.entry(key).or_insert(0) += 1;
                    // (SHOWD=<kind>: the first examples of that kind, e.g. "same road")
                    if let Ok(kind) = std::env::var("SHOWD") {
                        if rel == kind && drove_pairs.insert((i.min(j), i.max(j))) {
                            let pi = sim.veh_more(i);
                            println!("  drove in t {:.1}: #{} de {}{} s {:.1}/{:.1} lane {} -> {} v {:.1} len {:.1} | #{} s {:.1} lane {} v {:.1} len {:.1} | at ({:.1}, {:.1}) more {:?}", t, i, ra.0, if sim.edge_ring(ra.0) { " (ring)" } else { "" },
                                ra.1, sim.edge_end(ra.0).2, a[6], sim.veh_next(i).0 as i64, ra.4, ra.2, j, rb.1, b[6], rb.4, rb.2, a[0], a[1], pi);
                        }
                    }
                    drove_pairs.insert((i.min(j), i.max(j)));
                }
            }
        }
        // twice a second: people inside a vehicle's body (less 10 cm along, 5 cm across)
        if k % 10 == 9 && t > 20.0 {
            let boxes: Vec<(usize, [f32; 8], f32, f32, f32, u8)> = (0..hi).filter_map(|i| {
                let p = sim.veh_pose(i)?;
                let (_, _, len, wid, v, why, _, _) = sim.veh_road(i)?;
                Some((i, p, len, wid, v, why))
            }).collect();
            for j in 0..sim.ped_hi() {
                let Some((px, py, st)) = sim.ped_state(j) else { continue };
                for &(i, p, len, wid, v, why) in &boxes {
                    let (dx, dy) = (px - p[0], py - p[1]);
                    if dx.abs() > 8.0 || dy.abs() > 8.0 || (sim.ped_z(j) - sim.veh_z(i)).abs() > 2.5 { continue }
                    checks += 1;
                    let (fe, fnn) = (p[2].sin(), -p[2].cos());
                    let (along, lat) = (dx * fe + dy * fnn, dx * fnn - dy * fe);
                    if along.abs() < len * 0.5 - 0.1 && lat.abs() < wid * 0.5 - 0.05 {
                        inside += 1;
                        inside_pairs.insert((i, j));
                        if v > 0.3 { inside_moving += 1 }
                        // where: on the road's carriageway or beside it, and near a junction (15 m of either end) or not
                        let (pe, ps, pq, hw) = sim.ped_place(j).unwrap();
                        let plen = sim.edge_end(pe * 2).2;
                        let on = if pq.abs() < hw { "on the carriageway" } else { "beside it" };
                        let near = if ps < 15.0 || plen - ps < 15.0 { "near a junction" } else { "mid-block" };
                        let key = format!("person {} {} {}, vehicle {} (held for {})", ["walking", "waiting", "crossing", "standing", "pausing"][st.min(4) as usize], on, near,
                            if v > 0.3 { "moving" } else { "standing" }, WHY[why as usize & 7]);
                        *inside_why.entry(key).or_insert(0) += 1;
                        if std::env::var("SHOWB").is_ok() && shown_in < 12 && pq.abs() >= hw {
                            shown_in += 1;
                            let (de, vs, _, _, _, _, _, _) = sim.veh_road(i).unwrap();
                            let (_, rad, elen, _) = sim.edge_end(de);
                            println!("  beside: person on edge {} s {:.1}/{:.1} q {:.2} (hw {:.2}); vehicle {} on de {} s {:.1}/{:.1} (rad {:.1}) v {:.1} off-lane {:.2} kind? len {:.1}", pe, ps, plen, pq, hw, i, de, vs, elen, rad, v, p[4], len);
                        }
                        if show && shown_in < 8 && v > 0.3 {
                            shown_in += 1;
                            println!("  person in a vehicle t {:.1}: vehicle {} v {:.1} at ({:.1}, {:.1}), the person {:.2} ahead {:.2} right", t, i, v, p[0], p[1], along, -lat);
                        }
                    }
                }
            }
        }
    }
    if dbg < 99 { println!("  dbg: {} vehicle-steps on edges with a light", lit) }
    step_ms.sort_by(|a, b| a.partial_cmp(b).unwrap());
    if !step_ms.is_empty() { println!("step: median {:.3} ms, p99 {:.3} ms", step_ms[step_ms.len() / 2], step_ms[step_ms.len() * 99 / 100]) }
    println!("stop lines crossed after the first 20 s: {} on red, {} on amber, {} on green", red, amber, green);
    for (k, n) in &red_why { println!("  on red, {}: {}", k, n) }
    println!("junctions without lights, sampled each second over {} s: vehicles standing over 20 s near one {:.2} a sample; junctions with two or more such {:.2} a sample; going regardless {:.2} a sample",
        samples, stuck_samples as f32 / samples.max(1) as f32, stuck_nodes_sum as f32 / samples.max(1) as f32, pushed_sum as f32 / samples.max(1) as f32);
    println!("rings of waiting (deadlocks): {} different, {} ring-seconds", rings.len(), ring_samples);
    println!("on roundabouts: {:.1} vehicles a sample, {:.0}% of them standing; {} left a ring and {} joined one ({:.1} and {:.1} a minute)",
        ring_on as f64 / samples.max(1) as f64, 100.0 * ring_standing as f64 / ring_on.max(1) as f64, ring_out, ring_in,
        ring_out as f64 * 60.0 / (secs as f64 - 30.0), ring_in as f64 * 60.0 / (secs as f64 - 30.0));
    let mut pw: Vec<(String, u32)> = push_why.into_iter().collect();
    pw.sort_by(|a, b| b.1.cmp(&a.1));
    for (k, n) in pw.iter().take(6) { println!("  going regardless, {}: {}", k, n) }
    let mut worst: Vec<(u32, u32)> = stuck_at.into_iter().collect();
    worst.sort_by(|a, b| b.1.cmp(&a.1));
    for &(node, c) in worst.iter().take(6) {
        let (x, y) = sim.node_at(node);
        println!("  node {} at ({:.0}, {:.0}): stuck in {} samples", node, x, y, c);
    }
    let mut dv: Vec<(String, u32)> = drove_in.into_iter().collect();
    dv.sort_by(|a, b| b.1.cmp(&a.1));
    println!("moving vehicles driven into another, sampled twice a second: {} ({} pairs)", dv.iter().map(|x| x.1).sum::<u32>(), drove_pairs.len());
    for (k, n) in dv.iter().take(8) { println!("  {}: {}", k, n) }
    println!("people inside a vehicle, sampled twice a second: {} ({} with the vehicle moving) of {} person-vehicle checks; {} pairs", inside, inside_moving, checks, inside_pairs.len());
    let mut iw: Vec<(String, u32)> = inside_why.into_iter().collect();
    iw.sort_by(|a, b| b.1.cmp(&a.1));
    for (k, n) in iw.iter().take(8) { println!("  {}: {}", k, n) }
}
