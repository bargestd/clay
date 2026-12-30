//! Passengers at a stop, played whole (board.rs): a train comes in, some get off and some on, it leaves, another comes. Does anybody jump, walk through a wall or a shut gate, board a train with its doors
//! shut, sit where another sits, or stay behind in the doorway? Prints who is where as it goes, and fails on a fault.
//!   gunzip -c public/data/v1/traffic.bin > traffic.raw
//!   cargo run --release --example boardcheck -- traffic.raw ../../public/data/v1/npc [most] [quiet]
use accra_clips::{look, rows, seat, store::*};
use accra_sim::Sim;
use accra_train::{boarding::rider_places, station::station, stationwork::StationWork};

const AT: [&str; 17] = ["come", "lane in", "cross", "wait", "door", "board", "aisle", "seat", "sitting", "sat", "rising", "to aisle", "to door", "out", "back", "lane out", "away"];

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&a[1]).unwrap();
    let st = Store::read(&std::fs::read(format!("{}/clips.bin", a[2])).unwrap()).unwrap();
    let hum: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{}/humans/index.json", a[2])).unwrap()).unwrap();
    let lay = rows::layout(&st, 7, false);
    let all = (lay.rows + lay.legs) as f32;
    let table: Vec<f32> = lay.table.iter().zip(&st.clips).flat_map(|(k, c)| [k[0], k[1], k[2], k[3], c.flags as f32, c.legs as f32]).collect();
    let mut seats = vec![st.poses.len() as f32];
    seats.extend(st.poses.iter().flat_map(|p| [p.ground as u32 as f32, p.narrow as u32 as f32, p.from, (!p.ground && p.feet[0].down != p.feet[1].down) as u32 as f32]));
    seats.extend(st.heads.iter().map(|h| seat::middle(h)[1]));
    // (sixteen slots, as the page's outfit window has them: a body each, some in skirts)
    let bodies: Vec<&serde_json::Value> = hum["bodies"].as_object().unwrap().values().collect();
    let mut slots = Vec::new();
    for k in 0..16 {
        let b = bodies[k % bodies.len()];
        let n = |q: &str| b[q].as_f64().unwrap_or(0.0) as f32;
        let woman = b["female"].as_bool().unwrap_or(false);
        slots.extend([1.0, n("age"), woman as u32 as f32, n("walk"), n("stride"), n("skel") * all, 0.0, if woman && k % 2 == 0 { 64.0 } else { 0.0 } + 2.0 * (k % 3 == 0) as u32 as f32, 1.0]);
        slots.extend([0.0, 1.0, 2.0, 3.0, -1.0, -1.0, -1.0, -1.0, 0.01]);
    }
    let looks = look::all(&st, 7);
    let clips: Vec<f32> = lay.table.iter().flat_map(|k| [k[0], k[1], k[2]]).collect();
    let cfg = [0.0, 900.0, 580.0, 280.0, 0.0, 3.0, 256.0, 48.0, 8.0, 0.0, 2500.0, 400.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 14.0, 45.0, 280.0, 260.0, 14.0];
    let models: Vec<f32> = (0..8).flat_map(|_| [4.45, 1.7, 0.31, 0.0, 1.0f32]).collect();
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &[0.0; 96], 777);
    assert!(sim.ok(), "not a lane graph");
    sim.set_clips(&table, &seats, all);
    sim.set_looks(&looks);
    sim.set_slots(1.0, &slots);
    unsafe { std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(5.0); std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(5.0); }
    let most: usize = a.get(3).map_or(48, |v| v.parse().unwrap());
    let quiet = a.len() > 4;
    let s = station();
    let mut w = StationWork::new(&s.stops.concat(), &s.doors.iter().flat_map(|d| [d.kind as f32, d.o[0], d.o[1], d.d[0], d.d[1], d.w, d.own as f32]).collect::<Vec<_>>(), &s.spots.iter().flat_map(|s| [s.what as f32, s.at[0], s.at[1], s.at[2], s.face, s.n as f32]).collect::<Vec<_>>(), 125.0, 6.5);
    let (e, n, u, turn) = (24870.0f32, -18600.0f32, 30.0f32, 0.6f32);
    let (sn, cs) = turn.sin_cos();
    let places = rider_places();
    sim.board_places(most, &places);
    sim.set_stands(&w.crowd(e, n, u, turn, 0x70_0000, 8.0, 0.5, false));
    let plan = w.plan(e, n, u, turn, 77, 8.0, 1.0);
    sim.board_stations(&plan);
    // the train: in at 40 s, out at 80, a second one in at 200
    // (END=1: the end of its line, where it shuts its doors, opens them again and leaves at 150)
    let end = std::env::var("END").is_ok();
    let go = if end { 150.0 } else { 80.0 };
    // (EARLY=1: it leaves 8 s after its doors open, whoever is still on the way out)
    let early = std::env::var("EARLY").is_ok();
    let go = if early { 52.0 } else { go };
    let mut boarded = std::collections::HashSet::new();
    let along = |t: f32| -> (f32, f32) { let t = t % 160.0; let v = 0.9; if t < 40.0 { let r = 40.0 - t; (-0.5 * v * r * r, v * r) } else if t < go { (0.0, 0.0) } else { let r = t - go; (0.5 * v * r * r, v * r) } };
    let doors = |t: f32| { let t = t % 160.0; { let d = |a: f32, b: f32| ((t - a).min(b - t) * 0.5).clamp(0.0, 1.0); if end { d(42.0, 77.0).max(d(86.0, 146.0)) } else if early { d(42.0, 51.0) } else { d(42.0, 77.0) } } };
    let (mut faults, mut most_step, mut ms, mut last): (Vec<String>, f32, f64, std::collections::HashMap<i32, Vec<f32>>) = (vec![], 0.0, 0.0, Default::default());
    let (mut on, mut off, mut worst) = (0, 0, 0.0f64);
    for k in 0..(20 * 330) {
        let t = k as f32 * 0.05;
        let (x, v) = along(t);
        let o = doors(t);
        let mut rec = vec![0.0f32; 78];
        rec[39] = -1.0;
        rec[0] = 1.0 + (t / 160.0).floor();
        // (the platform is to the left of the way it goes: the first car's left, the red's right)
        (rec[1], rec[4], rec[5], rec[6]) = (o, o, (doors(t + 6.0) > 0.9 && o > 0.0) as u32 as f32 + if end || t > 160.0 { 2.0 } else { 0.0 }, v);
        let (tx, ty) = (e + x * cs + 1.49 * sn, n + x * sn - 1.49 * cs);
        for c in 0..2 { let g = if c == 0 { 1.0 } else { -1.0 }; let (dx, dy) = (cs * g, sn * g); rec[7 + c * 16..23 + c * 16].copy_from_slice(&[dx, 0.0, -dy, 0.0, 0.0, 1.0, 0.0, 0.0, dy, 0.0, dx, 0.0, tx, u - 0.55, -ty, 1.0]); }
        sim.board_trains(&rec);
        let t0 = std::time::Instant::now();
        sim.step(0.05, t, e + 30.0 * sn, n - 30.0 * cs, u + 3.0, 0.0, 0.0, -sn, cs, -0.05, 0.55, 3.0, 0.0);
        let d = t0.elapsed().as_secs_f64() * 1e3;
        ms += d; if k > 100 { worst = worst.max(d); }
        for q in sim.board_told().chunks(3) { if q[1] < 0.0 { w.gate_for((-1.0 - q[1]) as usize, q[2]); } else { w.slide_for(q[1] as usize); } }
        w.step(0.05);
        let shut = w.shut();
        let all = sim.board_probe();
        let own = |q: &[f32]| { let (dx, dy) = (q[3] - e, q[4] - n); [dx * cs + dy * sn, -dx * sn + dy * cs] };
        let mut now = std::collections::HashMap::new();
        let mut seats = std::collections::HashMap::new();
        for q in all.chunks(12) {
            let id = q[0] as i32;
            let st = q[1] as usize;
            if let Some(p) = last.get(&id) {
                let (was, is) = (p[2] < 0.0, q[2] < 0.0);
                let gone = if was && is { (q[7] - p[7]).hypot(q[8] - p[8]).max((q[9] - p[9]).abs() * 0.6) } else { (q[3] - p[3]).hypot(q[4] - p[4]) };
                if gone > 0.14 && !(st == 9 && p[1] != 8.0) && !(st <= 3 && p[1] >= 14.0) { faults.push(format!("{t:.2} s: {id} went {gone:.2} m in a step, {} to {}", AT[p[1] as usize], AT[st])); }
                most_step = most_step.max(if gone < 1.0 { gone } else { 0.0 });
                if !was && is { on += 1; boarded.insert((id, rec[0] as i32)); if o < 0.85 { faults.push(format!("{t:.2} s: {id} in through a shut door")); } }
                if was && !is { off += 1; if boarded.contains(&(id, rec[0] as i32)) { faults.push(format!("{t:.2} s: {id} off again where they got on")); } if o < 0.55 { faults.push(format!("{t:.2} s: {id} out through a shut door")); } }
                if !was && !is {
                    let (a, b) = (own(p), own(q));
                    if (a[1] - 14.0) * (b[1] - 14.0) < 0.0 { let lanes = &plan[7..12]; let l = (0..5).min_by(|i, j| (lanes[*i] - b[0]).abs().total_cmp(&(lanes[*j] - b[0]).abs())).unwrap(); if shut >> l & 1 == 1 { faults.push(format!("{t:.2} s: {id} through the shut gate {l}")); } }
                    if b[1] > 0.7 && w.blocked(b[0], b[1], 0.12) { faults.push(format!("{t:.2} s: {id} in a wall at {b:?}, {}", AT[st])); }
                    let z = w.floor(b[0], b[1]) + u; if (q[5] - z).abs() > 0.25 { faults.push(format!("{t:.2} s: {id} at {:.2}, the floor {z:.2}, {b:?} {}", q[5], AT[st])); }
                }
            }
            if st == 9 { if let Some(j) = seats.insert(((q[7] * 20.0) as i32, (q[8] * 20.0) as i32, q[2] as i32), id) { faults.push(format!("{t:.2} s: {id} and {j} on one seat")); } }
            if std::env::var("WHO").is_ok_and(|v| v == id.to_string()) && (k % 10 == 0 || q[3] != 0.0 && t > 309.0 && t < 311.5) { println!("   {t:.1} {id} {} {:?}", AT[st], own(q)); }
            now.insert(id, q.to_vec());
        }
        last = now;
        if !quiet && k % 60 == 0 { let mut c = [0; 17]; for q in all.chunks(12) { c[q[1] as usize] += 1; } println!("{t:>5.0} s  door {o:.1}  in all {:>2}  {}", all.len() / 12, (0..17).filter(|i| c[*i] > 0).map(|i| format!("{} {}", AT[i], c[i])).collect::<Vec<_>>().join(", ")); }
    }
    let stuck: Vec<_> = last.values().filter(|q| matches!(q[1] as usize, 4..=8 | 10..=13)).collect();
    println!("on {on}, off {off}; the longest step {most_step:.3} m; a step {:.4} ms, the worst {worst:.2}; between the train and its seat still: {}", ms / 6600.0, stuck.len());
    println!("{} faults", faults.len());
    for f in faults.iter().take(25) { println!("  {f}"); }
    assert!(faults.is_empty() && (early || on > 3 && off > 3));
}
