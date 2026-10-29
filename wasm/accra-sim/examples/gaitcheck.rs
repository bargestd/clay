//! How people walk (Kobina, 22 Oct 2026: "human walking is a bit slow and feels unnatural ... slow walks should only be
//! for old men. children should have children walks, and playful runs"). A run of the real lane graph (as simcheck.rs),
//! every walker on a street measured step to step: by group (men, women, older men, older women, children, carrying),
//! how fast they go (m/s, mean and spread), how many steps a minute their walk clip makes at the rate it is played,
//! and how often the clip plays in slow motion (under 0.8 of its own pace) or hurried (over 1.25); and how much of their
//! time children spend running.
//!   cargo run --release --example gaitcheck -- /tmp/traffic.raw [x y] [seconds]
//! DBG=1 prints men whose clip plays in slow motion. PEOPLE=<people.json> measures that pack's clips (a staged one) in
//! place of the live pack's.
use accra_sim::Sim;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(1452.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-6845.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(240.0);
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    // the clips as people.json has them (PEOPLE=<path>, else the live pack's): first frame, frames, stride (m a cycle)
    let pj = std::env::var("PEOPLE").unwrap_or_else(|_| "../../public/data/v1/npc/people.json".into());
    let text = std::fs::read_to_string(&pj).expect("people.json");
    let list = &text[text.find("\"clips\":[").expect("clips")..];
    let list = &list[..list.find(']').unwrap()];
    let num = |rec: &str, key: &str| -> f32 {
        let at = rec.find(key).map(|k| k + key.len()).unwrap_or(rec.len());
        rec[at..].chars().take_while(|c| c.is_ascii_digit() || *c == '.' || *c == '-').collect::<String>().parse().unwrap_or(0.0)
    };
    let mut clips = [0.0f32; 120];
    for (k, rec) in list.split('}').filter(|r| r.contains("\"len\"")).take(40).enumerate() {
        clips[k * 3] = num(rec, "\"row\":");
        clips[k * 3 + 1] = num(rec, "\"len\":");
        clips[k * 3 + 2] = num(rec, "\"stride\":");
    }
    println!("clips from {}: walk {} frames, {} m a cycle", pj, clips[1], clips[2]);
    // the eight people as people.json has them: woman, walk clip, what they wear, shoe, stride against the rig's, row
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 12345);
    assert!(sim.ok(), "not a lane graph");
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    let dt = 0.05f32;
    const G: [&str; 6] = ["men", "women", "older men", "older women", "children", "carrying"];
    // per group: speeds, steps a minute, clips in slow motion, hurried; and children's samples running
    let mut speeds: Vec<Vec<f32>> = vec![Vec::new(); 6];
    let mut cadence: Vec<Vec<f32>> = vec![Vec::new(); 6];
    let (mut slow, mut hurried, mut n) = ([0u32; 6], [0u32; 6], [0u32; 6]);
    let (mut kid_run, mut kid_all) = (0u32, 0u32);
    let (mut once_n, mut last_clip) = ([0u32; 7], Vec::<u8>::new());
    let (mut traced, mut trace_who) = (0, None::<usize>);
    let mut prev: Vec<Option<(f32, f32)>> = Vec::new();
    let mut dbg = 0;
    for k in 0..(secs / dt) as usize {
        let t = k as f32 * dt;
        sim.step(dt, t, cx + t * 4.0, cy, 80.0, 4.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
        let n_ = sim.profile_begin(4000);
        if n_ > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n_) } { if v.is_nan() { *v = 0.0 } }
            sim.profile_commit();
        }
        let hi = sim.ped_hi();
        prev.resize(hi.max(prev.len()), None);
        for i in 0..hi {
            let Some(g) = sim.ped_gait(i) else { prev[i] = None; continue };
            let pose = sim.ped_pose(i).unwrap();
            let here = (pose[0], pose[1]);
            let (clip, rate, tr, female, _, state, kind, _, len) = g;
            // Mixamo's starts, stops and turns as they begin (the clip changing to one of them)
            if last_clip.len() <= i { last_clip.resize(i + 1, 255) }
            if clip != last_clip[i] && (20..=26).contains(&clip) && t > 20.0 { once_n[(clip - 20) as usize] += 1 }
            // (ONCE=1: the first few starts and stops step by step: how far they are drawn moving against the clip's speed)
            if std::env::var("ONCE").is_ok() && (if std::env::var("ONCE").unwrap() == "start" { clip == 20 || clip == 22 } else { (20..=23).contains(&clip) }) && t > 20.0 && traced < 6 {
                let (once, u, v, x, y) = sim.ped_once(i);
                if trace_who.is_none() && u >= 0.0 && u < 0.05 { trace_who = Some(i); }
                if trace_who == Some(i) {
                    let moved = prev[i].map(|(px, py)| (x - px).hypot(y - py) / dt).unwrap_or(0.0);
                    println!("  #{} clip {} once {} state {} u {:.2} clip speed {:.2} moved {:.2} m/s", i, clip, once, state, u, v, moved);
                    if u < 0.0 || u > 0.97 { trace_who = None; traced += 1; }
                }
            }
            last_clip[i] = clip;
            // walkers on the streets (kind 0), walking (state 0), sampled once a second
            if let Some((px, py)) = prev[i] {
                if kind == 0 && state == 0 && k % 20 == 0 && t > 20.0 {
                    let v = (here.0 - px).hypot(here.1 - py) / dt;
                    if std::env::var("DBG").is_ok() && dbg < 12 && t > 30.0 && tr == 0 && !female && rate < 0.8 {
                        dbg += 1;
                        let (pe, ps, pq, hw) = sim.ped_place(i).unwrap();
                        println!("  #{} speed {:.2} measured {:.2} clip {} rate {:.2} edge {} s {:.2} q {:.2} hw {:.2}", i, g.7, v, clip, rate, pe, ps, pq, hw);
                    }
                    if v > 0.3 && v < 6.0 {
                        let grp = if tr & 1 != 0 { 5 } else if tr & 4 != 0 { 4 } else if tr & 2 != 0 { if female { 3 } else { 2 } } else if female { 1 } else { 0 };
                        if grp == 4 {
                            kid_all += 1;
                            if clip == 7 || clip == 18 || clip == 33 { kid_run += 1 }
                        }
                        // (runs, and Mixamo's starts, stops and turns, which are not a walk's cycle)
                        if clip != 7 && clip != 18 && !(20..=26).contains(&clip) && !(30..=33).contains(&clip) {
                            speeds[grp].push(v);
                            cadence[grp].push(rate * 2.0 * 60.0 * 30.0 / len);
                            n[grp] += 1;
                            if rate < 0.8 { slow[grp] += 1 }
                            if rate > 1.25 { hurried[grp] += 1 }
                        }
                    }
                }
            }
            prev[i] = Some(here);
        }
    }
    let ms = |v: &Vec<f32>| { let m = v.iter().sum::<f32>() / v.len().max(1) as f32; (m, (v.iter().map(|x| (x - m) * (x - m)).sum::<f32>() / v.len().max(1) as f32).sqrt()) };
    for g in 0..6 {
        let (sm, ssd) = ms(&speeds[g]);
        let (cm, csd) = ms(&cadence[g]);
        println!("{:12} {:5} samples: speed {:.2} +- {:.2} m/s; {:.0} +- {:.0} steps a minute; clip in slow motion {:.0}%, hurried {:.0}%", G[g], n[g], sm, ssd, cm, csd,
            100.0 * slow[g] as f32 / n[g].max(1) as f32, 100.0 * hurried[g] as f32 / n[g].max(1) as f32);
    }
    println!("children running: {:.1}% of their samples", 100.0 * kid_run as f32 / kid_all.max(1) as f32);
    let mins = (secs - 20.0) / 60.0;
    println!("begun a minute: starts {:.1} (women {:.1}), stops {:.1} (women {:.1}), turns round {:.1}, left {:.1}, right {:.1}", once_n[0] as f32 / mins, once_n[2] as f32 / mins,
        once_n[1] as f32 / mins, once_n[3] as f32 / mins, once_n[4] as f32 / mins, once_n[5] as f32 / mins, once_n[6] as f32 / mins);
}
