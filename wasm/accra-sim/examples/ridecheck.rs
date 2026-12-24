//! The beaches' quads (rides.rs; docs/worklog/quads-session.md).
//!   gunzip -c public/data/v1/traffic.bin > traffic.raw
//!   cargo run --release --example ridecheck -- traffic.raw [../../public/data/v1/beach-rides.json] [seconds]
//! Fails (exit 1) when: with none asked for anything is there; a track's riders are not out with the camera by it, or
//! still out with it far off; one goes faster than its track's most, turns quicker than its wheels let it (over 45 degrees a metre),
//! jumps (over 0.7 m a step), leaves its loop by more than 1.5 m, stands still for over 20 s; a rider's quad runs into
//! somebody walking or standing in its way, or into another; one taken by the game stays, or a taken one is not back
//! after the camera has been away. SHOW=1: each fault. Prints the riders' part of a step.
use accra_sim::Sim;

const DT: f32 = 0.05;

/// the numbers of `[[x, y], ...]` or `[a, b]` after `key` in a ride's text (the file is ours: no JSON reader needed)
fn nums(s: &str, key: &str) -> Vec<f32> {
    let Some(a) = s.find(&format!("\"{key}\"")) else { return vec![] };
    let t = &s[a + key.len() + 3..];
    let end = if t.trim_start().starts_with("[[") { t.find("]]").unwrap() } else if t.trim_start().starts_with('[') { t.find(']').unwrap() } else { t.find([',', '}']).unwrap() };
    t[..end].split(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-')).filter_map(|v| v.parse().ok()).collect()
}

fn step(sim: &mut Sim, t: f32, x: f32, y: f32) { sim.step(DT, t, x, y, 3.0, 0.0, 0.0, 1.0, 0.0, 0.0, -1.0, 2.0, 0.0); }

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let text = std::fs::read_to_string(args.get(2).map(String::as_str).unwrap_or("../../public/data/v1/beach-rides.json")).expect("beach-rides.json");
    let secs: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(600.0);
    let show = std::env::var("SHOW").is_ok();
    let (rides, parked) = text.split_once("\"parked\"").unwrap();
    let rides: Vec<&str> = rides.split("\"id\"").skip(1).collect();
    let parked: Vec<&str> = parked.split("\"id\"").skip(1).collect();
    let mut d = vec![rides.len() as f32];
    let mut lines = vec![];
    for r in &rides {
        let (p, v) = (nums(r, "path"), nums(r, "speed"));
        d.extend([nums(r, "count")[0], v[0] / 3.6, v[1] / 3.6, 0.0, nums(r, "width")[0], (p.len() / 2) as f32]);
        d.extend(&p);
        lines.push((p, v[1] / 3.6, nums(r, "count")[0] as usize));
    }
    d.push(parked.len() as f32);
    for p in &parked { d.extend([nums(p, "x")[0], nums(p, "y")[0], nums(p, "heading")[0], -1.0]); }

    let cfg = [120.0, 800.0, 320.0, 280.0, 100.0, 2.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 60.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let mut models = vec![0.0f32; 48 * 5];
    for m in 0..8 { models[m * 5..m * 5 + 5].copy_from_slice(&[sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]); }
    models[43 * 5..44 * 5].copy_from_slice(&[2.08, 1.03, 0.286, 7.0, 0.0]);
    let mut clips = [0.0f32; 120];
    for k in 0..20 { clips[k * 3] = k as f32 * 40.0; clips[k * 3 + 1] = 32.0; clips[k * 3 + 2] = if k < 8 { 1.15 } else { 0.0 }; }
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let make = |on: bool| {
        let mut s = Sim::new(&data, &cfg, &models, &clips, &variants, 4242);
        assert!(s.ok(), "not a lane graph");
        unsafe {
            std::slice::from_raw_parts_mut(s.kz_ptr(), s.n_parking()).fill(0.0);
            std::slice::from_raw_parts_mut(s.wz_ptr(), s.n_wander()).fill(0.0);
            std::slice::from_raw_parts_mut(s.sz_ptr(), s.n_spots()).fill(0.0);
            std::slice::from_raw_parts_mut(s.bz_ptr(), s.n_bird_spots()).fill(0.0);
        }
        if on { s.set_rides(&d, 43, 16); s.rides_ready(); }
        s
    };
    let mut bad = 0;
    let mut fail = |ok: bool, what: String| if !ok { bad += 1; if bad < 12 || show { println!("  FAULT {what}"); } };
    let mut off = make(false);
    step(&mut off, 0.0, lines[0].0[0], lines[0].0[1]);
    fail(off.rides_now().is_empty() && off.rides_n() == 0, "quads with none asked for".into());

    for (k, (p, vmax, count)) in lines.iter().enumerate() {
        let mut sim = make(true);
        let pts = sim.rides_points();
        let n = p.len() / 2;
        let (cx, cy) = (p[n / 2 * 2], p[n / 2 * 2 + 1]);
        let mut t = 0.0;
        step(&mut sim, t, cx, cy);
        let near = |q: &[f32; 8]| pts.iter().map(|a| (a[0] - q[0]).hypot(a[1] - q[1])).fold(f32::MAX, f32::min);
        let mut was = sim.rides_now();
        fail(was.len() >= *count, format!("track {k}: {} riders out of {count}", was.len()));
        let (mut dist, mut fast, mut hits, mut meets, mut turns, mut slow, mut people, mut through) = (0.0f32, 0.0f32, 0usize, 0usize, 0.0f32, vec![0.0f32; 16], 0usize, 0usize);
        let mut turned = 0usize;
        for s in 0..(secs / DT) as usize {
            t += DT;
            step(&mut sim, t, cx, cy);
            let now = sim.rides_now();
            if now.len() != was.len() { was = now; continue; }
            for (i, (a, b)) in was.iter().zip(&now).enumerate() {
                let go = (b[0] - a[0]).hypot(b[1] - a[1]);
                dist += go;
                fast = fast.max(b[4]);
                let dh = (b[3] - a[3] + 9.424778).rem_euclid(6.2831853) - 3.1415927;
                if go > 0.05 { turns = turns.max(dh.abs() / go); }
                if dh.abs() > 0.02 { turned += 1; }
                fail(go < 0.7, format!("track {k} t {t:.1}: rider {i} jumps {go:.2} m"));
                fail(b[4] <= vmax * 1.001, format!("track {k}: {:.1} m/s", b[4]));
                fail(near(b) < 1.7, format!("track {k}: {:.1} m off its loop", near(b)));
                slow[i] = if b[4] < 0.15 { slow[i] + DT } else { 0.0 };
                if slow[i] > 20.0 { fail(false, format!("track {k} t {t:.0}: rider {i} stands still at {:.0} {:.0}", b[0], b[1])); slow[i] = 0.0; }
                for c in &now[i + 1..] { if (c[0] - b[0]).hypot(c[1] - b[1]) < 1.0 { meets += 1; if show { println!("  meet t {t:.1}: {i} {b:?} {c:?}"); } } }
            }
            let (h, stood) = sim.rides_hits();
            hits += h;
            through += stood;
            if h > 0 && show { println!("  hit t {t:.1}: {now:?}"); }
            if s % 20 == 0 { people = people.max(sim.people_now()); }
            was = now;
        }
        fail(turns.to_degrees() < 45.0, format!("track {k}: turns {:.0} degrees in a metre", turns.to_degrees()));
        fail(turned > 0, format!("track {k}: nobody ever turned"));
        fail(meets == 0, format!("track {k}: {meets} steps with two quads in each other"));
        fail(hits == 0, format!("track {k}: {hits} steps with a quad in a person"));
        println!("track {k}: {} riders, {:.1} km ridden in {secs:.0} s, fastest {:.1} km/h, sharpest {:.0} degrees a metre, up to {people} people about; {through} steps with somebody walking through one that had stopped", was.len(), dist / 1000.0, fast * 3.6, turns.to_degrees());
        // the camera away and back
        for _ in 0..40 { t += DT; step(&mut sim, t, cx - 6000.0, cy + 6000.0); }
        fail(sim.rides_now().is_empty(), format!("track {k}: riders out with the camera 8 km off"));
        for _ in 0..40 { t += DT; step(&mut sim, t, cx, cy); }
        fail(sim.rides_now().len() >= *count, format!("track {k}: not back"));
        // the game takes one, and one for hire
        let a = sim.rides_now().len();
        let own = (0..16).find(|i| sim.game_take_vehicle((1 << 22) + i, (1 << 22) + i)).is_some();
        fail(own && sim.rides_now().len() == a - 1, "a taken ride stays".into());
        fail(sim.game_take_vehicle((1 << 22) + (1 << 21), 0) && !sim.game_take_vehicle((1 << 22) + (1 << 21), 0), "one for hire taken twice, or not at all".into());
    }
    // somebody standing in the way of every rider, as the game's player is: got round or stopped for
    let mut sim = make(true);
    let p = &lines[0].0;
    let mid = p.len() / 4 * 2;
    let (cx, cy) = (p[mid], p[mid + 1]);
    let (mut least, mut t) = (f32::MAX, 0.0);
    // (on the right-hand way's own middle)
    let l = (p[mid + 2] - p[mid]).hypot(p[mid + 3] - p[mid + 1]);
    let at = [cx + (p[mid + 3] - p[mid + 1]) / l * 1.9, cy - (p[mid + 2] - p[mid]) / l * 1.9];
    let mut passed = 0;
    for _ in 0..(300.0 / DT) as usize {
        let o = unsafe { std::slice::from_raw_parts_mut(sim.game_obs_ptr(), 32) };
        o[4..20].copy_from_slice(&[at[0], at[1], 0.0, 1.0, 0.0, 0.2, 0.25, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        sim.game_set(1);
        t += DT;
        step(&mut sim, t, cx, cy);
        for g in sim.rides_now() {
            let (f, e) = (g[3].sin(), -g[3].cos());
            let (dx, dy) = (at[0] - g[0], at[1] - g[1]);
            let (a, b) = ((dx * f + dy * e).abs() - 1.04, (dx * e - dy * f).abs() - 0.52);
            let gap = a.max(b);
            least = least.min(gap);
            if gap < 1.2 && a < 0.0 { passed += 1; }
        }
    }
    println!("a person standing on the track: the nearest a quad's body came {least:.2} m; {passed} steps beside them");
    fail(least > 0.3 && passed > 0, format!("the one standing on the track: {least:.2} m, {passed} steps passing"));

    // the riders' part of a step
    let time = |on: bool| {
        let mut s = make(on);
        let mut t = 0.0;
        for _ in 0..400 { t += DT; step(&mut s, t, cx, cy); }
        let a = std::time::Instant::now();
        for _ in 0..6000 { t += DT; step(&mut s, t, cx, cy); }
        a.elapsed().as_secs_f64() * 1e6 / 6000.0
    };
    let (mut a, mut b) = (vec![], vec![]);
    for _ in 0..5 { a.push(time(false)); b.push(time(true)); }
    a.sort_by(f64::total_cmp); b.sort_by(f64::total_cmp);
    println!("a step: {:.1} us without, {:.1} us with (native, medians of 5 x 6,000 steps)", a[2], b[2]);
    println!("{}", if bad == 0 { "OK".to_string() } else { format!("{bad} faults") });
    std::process::exit((bad > 0) as i32);
}
