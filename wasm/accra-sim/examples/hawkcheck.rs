//! The hawkers at red lights, the people with loads and the page's stands (hawk.rs; docs/worklog/markets-hawkers.md).
//!   cargo run --release --example hawkcheck -- traffic.raw [x y] [seconds]
//! Fails (exit 1) when: a vehicle moving over 0.5 m/s has a hawker of a light inside its body; a hawker is on the
//! carriageway more than 2 s after their light left red (one who was caught between two lanes is counted apart and
//! never walks there); a hawker stands at a place with no light; there are more of them than the cap; a stand moved or
//! taken away leaves its people behind; somebody is in two places at once (the loads' lists name a record twice).
//! SEED=<n>, SHOW=1 each fault, HAWK=0 the same run without them (for the step's time).
use accra_sim::Sim;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(3411.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-1626.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(600.0);
    let env = |k: &str, d: f32| std::env::var(k).ok().and_then(|v| v.parse().ok()).unwrap_or(d);
    let (show, cap) = (std::env::var("SHOW").is_ok(), env("HAWK", 20.0));
    let cfg = [700.0, 900.0, 600.0, 300.0, 100.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, cap, 45.0, 140.0, 270.0, 14.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 120];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else if k == 18 { 2.13 } else if k == 19 { 1.15 } else { 0.0 };
    }
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, env("SEED", 12345.0) as u32);
    assert!(sim.ok(), "not a lane graph");
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    let near = sim.approaches(cx, cy, 220.0);
    println!("{} signalled approaches within 220 m, {} with a stop line 16 m along, {} of them with a place to wait", near.len(), near.iter().filter(|a| a.1 >= 16.0).count(), near.iter().filter(|a| a.1 >= 16.0 && a.6).count());
    if std::env::var("LIST").is_ok() {
        // the places with the most of them, 400 m squares
        let mut at = std::collections::BTreeMap::<(i32, i32), (u32, f32, f32)>::new();
        for a in sim.approaches(0.0, 0.0, 1e6).iter().filter(|a| a.1 >= 16.0 && a.6) {
            let q = at.entry(((a.2 / 400.0).floor() as i32, (a.3 / 400.0).floor() as i32)).or_default();
            *q = (q.0 + 1, q.1 + a.2, q.2 + a.3);
        }
        let mut l: Vec<_> = at.values().map(|q| (q.0, q.1 / q.0 as f32, q.2 / q.0 as f32)).collect();
        l.sort_by(|a, b| b.0.cmp(&a.0));
        for q in l.iter().take(14) { println!("  {} approaches round {:.0} {:.0}", q.0, q.1, q.2) }
        return;
    }
    // forty stands round the camera, one seller and two customers each
    // (each with a floor of its own for the seller, none for the customers; a foot of its own too)
    let floor = |k: usize| (k % 4) as f32 * 0.08;
    let foot = |k: usize| 5.0 + k as f32 * 0.5;
    let stand = |k: usize, dx: f32| -> Vec<f32> {
        let a = k as f32 * 0.157;
        vec![k as f32 + 100.0, cx + (30.0 + k as f32 * 2.0) * a.cos() + dx, cy + (30.0 + k as f32 * 2.0) * a.sin(), foot(k), a, 1.0, 0.0, 0.7, 0.0, 2.0, -0.4, -0.9, 0.4, -0.9, 0.0, 0.0, 0.0, 0.0, floor(k), 0.13, 0.13, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    };
    if cap > 0.0 {
        let d: Vec<f32> = (0..40).flat_map(|k| stand(k, 0.0)).collect();
        assert_eq!(sim.set_stands(&d), 40);
    }
    let mut faults = 0u32;
    let mut off_since: std::collections::BTreeMap<usize, f32> = Default::default();
    let (mut hit, mut late, mut caught, mut most, mut out_n, mut inner_n, mut sell_n, mut twice) = (0u32, 0u32, 0u32, 0usize, 0u64, 0u64, 0u64, 0u32);
    let mut phases = [0u64; 7];
    let mut kinds = [0usize; 10];
    let mut ms = Vec::new();
    let mut approaches = std::collections::BTreeSet::new();
    let dt = 0.05f32;
    for k in 0..(secs / dt) as usize {
        let t = k as f32 * dt;
        let s0 = std::time::Instant::now();
        sim.step(dt, t, cx, cy, 30.0, 0.0, 0.0, 0.6, 0.78, -0.1, 0.55, 30.0, 0.0);
        if t > 20.0 { ms.push(s0.elapsed().as_secs_f64() * 1e3) }
        let n = sim.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
            sim.profile_commit();
        }
        if cap == 0.0 { continue }
        let men = sim.hawkers();
        most = most.max(men.len());
        if men.len() as f32 > cap { faults += 1 }
        for &(i, de, phase, line, r, hw, red) in &men {
            approaches.insert(de);
            phases[phase as usize] += 1;
            let on_road = r.abs() < hw - 0.05;
            if on_road { out_n += 1 }
            if line == 1 { inner_n += 1 }
            if phase == 3 { sell_n += 1 }
            let Some((x, y)) = sim.ped_at(i) else { faults += 1; continue };
            for v in 0..sim.veh_hi() {
                let Some(p) = sim.veh_pose(v) else { continue };
                if (p[0] - x).abs() + (p[1] - y).abs() > 12.0 || p[3].abs() < 0.5 { continue }
                let (dx, dy) = (x - p[0], y - p[1]);
                // (three's yaw: the way it faces is (sin h, -cos h) east and north)
                let (fe, fnn) = (p[2].sin(), -p[2].cos());
                let (al, ac) = (dx * fe + dy * fnn, (dx * fnn - dy * fe).abs());
                let Some((vde, vs, len, wid, ..)) = sim.veh_road(v) else { continue };
                if al.abs() < len * 0.5 && ac < wid * 0.5 {
                    hit += 1;
                    if show && hit < 20 { println!("  hit at {t:.1}: hawker {i} phase {phase} line {line} red {red:.1}, vehicle {v} at {:.1} m/s, {al:.2} along, {ac:.2} across, {len:.1} x {wid:.1}; its edge {vde} at {vs:.1} lane {} shift {:.2}, the hawker's {de} at r {r:.2} of {hw:.2}", p[3], p[6], p[4]) }
                }
            }
            if red < 0.0 && on_road {
                let since = *off_since.entry(i).or_insert(t);
                if t - since > 2.0 {
                    if line == 1 || phase == 4 { caught += 1 } else {
                        late += 1;
                        if show && late < 20 { println!("  late at {t:.1}: hawker {i} phase {phase} line {line} at {r:.2} of {hw:.2}, {:.1} s", t - since) }
                    }
                }
            } else { off_since.remove(&i); }
        }
        // the loads' lists: no record twice in the list of all
        let o = unsafe { std::slice::from_raw_parts(sim.out_ptr(), sim.out_len()) };
        let mut seen = std::collections::BTreeSet::new();
        for l in 0..3 {
            for kind in 0..10 {
                let (at, n) = (o[540 + 2 * (l * 10 + kind)] as usize, o[541 + 2 * (l * 10 + kind)] as usize);
                if k % 20 == 0 && kind > 0 { kinds[kind] = kinds[kind].max(n) }
                for q in 0..n {
                    let rec = o[at * 4 + q] as usize;
                    if kind == 0 && !seen.insert(rec) { twice += 1 }
                    if rec * 4 + 24 > o.len() { twice += 1 }
                }
            }
        }
        // half way: ten stands moved, ten taken away
        if k == (secs / dt * 0.5) as usize {
            let (p0, s0) = sim.at_stands();
            let d: Vec<f32> = (0..30).flat_map(|k| stand(k, if k < 10 { 3.0 } else { 0.0 })).collect();
            sim.set_stands(&d);
            let (p1, s1) = sim.at_stands();
            println!("stands: {p0} people at {s0}; ten moved and ten gone: {p1} at {s1}");
            if s1 > 20 || p1 >= p0 || s0 < 20 { faults += 1; println!("  wrong") }
        }
    }
    if cap > 0.0 {
        let l = sim.stall_people();
        let wrong = l.iter().filter(|&&(key, sells, z)| {
            let k = key as usize - 100;
            (z - foot(k) - if sells { floor(k) } else { 0.13 }).abs() > 1e-3
        }).count();
        let sellers = l.iter().filter(|p| p.1).count();
        println!("at the stands: {sellers} sellers on their floors and {} customers on the ground, {wrong} at a wrong height", l.len() - sellers);
        if wrong > 0 || sellers == 0 || sellers == l.len() { faults += 1; println!("  wrong") }
    }
    // a market: four hundred stands within 200 m, denser than any in the city and more than there are people for. The near ones have somebody after a jump, and still as the player walks on
    if cap > 0.0 {
        let market = |x: f32, y: f32| -> Vec<f32> {
            let mut l: Vec<(f32, usize)> = (0..400).map(|k| { let q = stand(k, 0.0); let r = 10.0 * (k as f32).sqrt(); (((cx + r * (k as f32 * 2.4).cos() - x).powi(2) + (cy + r * (k as f32 * 2.4).sin() - y).powi(2)), q[0] as usize - 100) }).collect();
            l.sort_by(|a, b| a.0.total_cmp(&b.0));
            l.iter().flat_map(|&(_, k)| { let mut q = stand(k, 0.0); let r = 10.0 * (k as f32).sqrt(); q[1] = cx + r * (k as f32 * 2.4).cos(); q[2] = cy + r * (k as f32 * 2.4).sin(); q }).collect()
        };
        let mut t = secs;
        let mut go = |sim: &mut Sim, x: f32, n: usize| for _ in 0..n { t += dt; sim.step(dt, t, x, cy, 30.0, 0.0, 0.0, 0.6, 0.78, -0.1, 0.55, 30.0, 0.0); };
        go(&mut sim, cx + 900.0, 20);
        sim.set_stands(&market(cx, cy));
        go(&mut sim, cx, 60);
        let (a, p0) = (sim.near_stands_kept(60), sim.at_stands());
        for m in 1..=6 { let x = cx + m as f32 * 20.0; sim.set_stands(&market(x, cy)); go(&mut sim, x, 120); }
        let (b, p1) = (sim.near_stands_kept(60), sim.at_stands());
        let x = cx - 30.0;
        sim.set_stands(&market(x, cy));
        go(&mut sim, x, 60);
        let c = sim.near_stands_kept(60);
        println!("after a jump of 150 m: {c}");
        if c < 50 { faults += 1; println!("  wrong") }
        println!("a market of 400 stands: of the 60 nearest {a} kept after a jump {p0:?}, {b} after 120 m on foot {p1:?}");
        if a < 50 || b < 45 { faults += 1; println!("  wrong") }
    }
    ms.sort_by(|a, b| a.partial_cmp(b).unwrap());
    println!("step: median {:.3}, p99 {:.3}, worst {:.3} ms; {} vehicles, {} people", ms[ms.len() / 2], ms[ms.len() * 99 / 100], ms[ms.len() - 1], sim.vehicles(), sim.people());
    if cap == 0.0 { return }
    println!("hawkers: {most} at most on {} approaches; hawker-steps waiting/out/along/selling/across/off/home {phases:?}; on the carriageway {out_n}, between lanes {inner_n}, at a window {sell_n}", approaches.len());
    println!("loads drawn at most, by kind: {:?}", &kinds[1..]);
    println!("inside a moving vehicle {hit}; on the road over 2 s after the light left red {late}; standing between lanes then {caught}; a record twice {twice}");
    if phases[3] == 0 { println!("  nobody sold anything"); faults += 1 }
    if faults + hit + late + twice > 0 { println!("FAULTS"); std::process::exit(1) }
    println!("ok");
}
