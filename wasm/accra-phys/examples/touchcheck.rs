// What the game's people and vehicles write down as they touch the ground (src/touch.rs), against what is drawn: someone
// walks, jogs, runs, turns, stands and jumps, a car and a quad drive a bend, brake and spin; every mark of a foot must lie
// under the foot as the snapshot draws it, every time a foot stands still on the ground must have one mark, and a tyre's
// stretches must join end to end under the wheel. `cargo run --release --example touchcheck`
use accra_phys::layout::*;
use accra_phys::Game;
use accra_touch::*;

const ROLES: [&str; 10] = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto", "bicycle", "quad"];
const FEET: [usize; 2] = [13, 16];

fn json(p: &str) -> serde_json::Value {
    serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap()
}
fn input(g: &Game, k: usize, v: f32) {
    unsafe { *(g.input_ptr() as *mut f32).add(k) = v };
}
/// an ankle and where its toes point, as the snapshot's rows draw the first person: world x, height, z, angle
fn drawn(g: &mut Game, heads: &[f32], k: usize) -> (f64, f32, f64, f32) {
    g.write();
    let o = unsafe { std::slice::from_raw_parts(g.out_ptr(), g.out_len()) };
    let r = &o[CHR_OFF..];
    let m = &r[CHR_HEAD + FEET[k] * 12..][..12];
    let h = &heads[FEET[k] * 3..][..3];
    let p: Vec<f32> = (0..3).map(|i| m[i * 4] * h[0] + m[i * 4 + 1] * h[1] + m[i * 4 + 2] * h[2] + m[i * 4 + 3]).collect();
    let (s, c) = r[3].sin_cos();
    let (tx, tz) = (m[2], m[10]);
    (o[S_OX] as f64 + (r[0] + p[0] * c + p[2] * s) as f64, r[1] + p[1], -(o[S_OY] as f64) + (r[2] - p[0] * s + p[2] * c) as f64, (tx * c + tz * s).atan2(tz * c - tx * s))
}

/// the beach's height (m): a metre down in 40 going south
fn beach(z: f64) -> f64 { (9500.0 - z) * 0.025 }

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let base = concat!(env!("CARGO_MANIFEST_DIR"), "/../../");
    let npc = args.iter().find_map(|a| a.strip_prefix("--npc=")).map(|p| format!("{base}{p}/")).unwrap_or(format!("{base}public/data/v1/npc/"));
    let root = format!("{base}public/data/v1/npc/");
    let (pj, vj) = (json(&format!("{root}people.json")), json(&format!("{npc}vehicles.json")));
    let pb = std::fs::read(format!("{root}people.bin")).unwrap();
    let frames = pj["frames"].as_u64().unwrap() as usize;
    let sk = pj["skeletons"].as_u64().unwrap() as usize;
    let nb = pj["nb"].as_u64().unwrap() as usize;
    let w = nb * 3 + nb * (sk - 1);
    let off = pj["anim"].as_u64().unwrap() as usize;
    let halves: Vec<u16> = pb[off..off + frames * w * 8].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let heads: Vec<f32> = pj["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let (mut clips, mut names) = (Vec::new(), Vec::new());
    for c in pj["clips"].as_array().unwrap() {
        clips.extend_from_slice(&[c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]);
        names.push(c["name"].as_str().unwrap().to_string());
    }
    let _ = &npc;
    let mut bad = 0;
    let mut fail = |ok: bool, what: String| if !ok { bad += 1; println!("  WRONG: {what}"); };
    let make = || {
        let mut g = Game::new();
        g.set_anim(&halves, frames as u32, sk as u32, &heads, &clips);
        let at = |n: &str| names.iter().position(|x| x == n).map(|i| i as u32).unwrap();
        g.set_gaits(at("idle"), at("walk"), at("jog"), at("run"), at("runFast"));
        g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
        let (mut models, mut bikes) = (Vec::new(), Vec::new());
        for x in vj["models"].as_array().unwrap() {
            let f = |v: &serde_json::Value, d: f32| v.as_f64().map(|x| x as f32).unwrap_or(d);
            let role = ROLES.iter().position(|r| x["role"].as_str().or(x["name"].as_str()) == Some(r)).unwrap_or(0) as f32;
            let (wh, s) = (&x["wheels"][0], &x["cabin"]["seat"]);
            models.extend([role, f(&x["len"], 4.4), f(&x["wid"], 1.9), f(&x["hgt"], 1.45), f(&wh["axles"][0], 1.3), f(&wh["axles"][1], -1.3), f(&wh["r"], 0.31),
                f(&wh["track"], 0.75), f(&s[0], 0.0), f(&s[1], 0.0), f(&s[2], 0.0), if s.is_array() { 1.0 } else { 0.0 }]);
            let b = x["cabin"]["box"].as_array();
            models.extend((0..7).map(|k| b.filter(|b| b.len() == 7).map(|b| b[k].as_f64().unwrap() as f32).unwrap_or(0.0)));
            let mut rec = [0.0f32; 20];
            if let Some(b) = x.get("bike") {
                let v = |k: &str| b[k].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>();
                rec[..6].copy_from_slice(&v("head"));
                rec[6..10].copy_from_slice(&v("crank"));
                rec[10] = b["pedal"].as_f64().unwrap() as f32;
                rec[11..14].copy_from_slice(&v("saddle"));
                rec[14..17].copy_from_slice(&v("grip"));
                rec[17] = b["ratio"].as_f64().unwrap() as f32;
                rec[18] = b["lean"].as_f64().unwrap() as f32;
                rec[19] = 1.0;
            }
            if let Some(q) = x.get("quad") {
                let v = |k: &str| q[k].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>();
                let f = v("foot");
                rec[..6].copy_from_slice(&v("head"));
                rec[6..11].copy_from_slice(&[f[0] + 0.085, f[1] - 0.075, 0.0, 0.0, -f[2]]);
                rec[11..14].copy_from_slice(&v("saddle"));
                rec[14..17].copy_from_slice(&v("grip"));
                rec[17..20].copy_from_slice(&[1.0, q["lean"].as_f64().unwrap() as f32, 1.0]);
            }
            bikes.extend(rec);
        }
        g.set_models(&models);
        g.set_bikes(&bikes);
        for k in 0..9u32 {
            let n = 65usize;
            g.chunk_begin(k + 1, (k % 3) as f64 * 500.0 + 8000.0, (k / 3) as f64 * 500.0 - 9500.0, true);
            // (a beach: a metre down in 40 going south)
            let h: Vec<f32> = (0..n * n).map(|i| ((k / 3) as f32 * 500.0 + 250.0 - (i / n) as f32 * 7.8125) * 0.025).collect();
            g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &h);
            g.chunk_end();
        }
        // (the world's origin comes here and its tree is made in the first steps: a ground asked for before has none)
        input(&g, IN_CAM_X, 8500.0);
        input(&g, IN_CAM_Z, 9000.0);
        for _ in 0..4 { g.step(false); }
        g
    };
    // ---- on foot, 8.5 km from the origin
    let (px, pz) = (8500.0f64, 9000.0f64);
    let mut g = make();
    let y = g.ground(px, pz) as f64;
    g.player_spawn(px, y, pz, 0.0);
    fail(g.touch_n() == 0, "marks with no window".into());
    for _ in 0..240 { g.step(false); }
    fail(g.touch_n() == 0, "marks with no window".into());
    g.touch_window(px, pz, 200.0, 512);
    let acts: [(&str, f32, u32, f32, f32); 8] = [("stands", 1.0, 0, 0.0, 0.0), ("walks", 6.0, B_WALK, 1.0, 0.0), ("jogs", 6.0, 0, 1.0, 0.0), ("runs", 5.0, B_SPRINT, 1.0, 0.0),
        ("jogs round a bend", 6.0, 0, 1.0, 0.8), ("stops", 2.0, 0, 0.0, 0.0), ("jumps", 2.0, 0, 0.0, 0.0), ("stands", 3.0, 0, 0.0, 0.0)];
    let mut last: [(f64, f64); 2] = [(0.0, 0.0); 2];
    for (name, secs, held, fwd, side) in acts {
        input(&g, IN_MOVE_Y, fwd);
        input(&g, IN_HELD, held as f32);
        if name == "jumps" { input(&g, IN_PRESSED, B_JUMP as f32); g.step(true); input(&g, IN_PRESSED, 0.0); }
        // each foot: where it is each step; the marks as they come
        let mut path: [Vec<(f64, f32, f64)>; 2] = Default::default();
        let mut marks: Vec<(usize, usize, f64, f64, Touch)> = Vec::new();
        let (mut worst, mut turned) = (0.0f64, 0.0f32);
        for i in 0..(secs * 120.0) as usize {
            input(&g, IN_MOVE_X, if (i / 120) % 2 == 0 { side } else { -side });
            g.step(false);
            let d = [drawn(&mut g, &heads, 0), drawn(&mut g, &heads, 1)];
            for k in 0..2 { path[k].push((d[k].0, d[k].1, d[k].2)); }
            for (x, z, t) in g.touch_take() {
                let k = if t.flags() & LEFT != 0 { 0 } else { 1 };
                let (dx, dz) = (d[k].0 + d[k].3.sin() as f64 * 0.07 - x, d[k].2 + d[k].3.cos() as f64 * 0.07 - z);
                worst = worst.max((dx * dx + dz * dz).sqrt());
                if t.len == 0.0 { turned = turned.max(wrap(t.dir - d[k].3).abs()); }
                fail((t.y as f64 - beach(z)).abs() < 0.05, format!("{name}: a mark {:.3} m off the ground at step {i}", t.y as f64 - beach(z)));
                marks.push((i, k, x, z, t));
            }
        }
        // the times a drawn foot stands (slower than 0.35 m/s and low, for 70 ms and more; a break of 50 ms is none):
        // one mark each, but for one that stood already when this act began
        let (mut stands, mut missed) = (0, 0);
        for k in 0..2 {
            let p = &path[k];
            let slow: Vec<bool> = (0..p.len()).map(|i| {
                let (a, b) = (&p[i.saturating_sub(1)], &p[(i + 1).min(p.len() - 1)]);
                ((a.0 - b.0).powi(2) + (a.2 - b.2).powi(2)).sqrt() < 0.35 / 60.0 && (p[i].1 as f64 - beach(p[i].2)) < 0.125
            }).collect();
            let mut runs: Vec<(usize, usize)> = Vec::new();
            for i in 0..slow.len() {
                if !slow[i] { continue; }
                match runs.last_mut() { Some(r) if i - r.1 <= 6 => r.1 = i, _ => runs.push((i, i)) }
            }
            for (i, e) in runs {
                if e - i < 8 { continue; }
                stands += 1;
                // (or one standing on the mark it left before this act)
                let on_last = (p[i].0 - last[k].0).hypot(p[i].2 - last[k].1) < 0.12 && (!marks.iter().any(|m| m.1 == k) || marks.iter().find(|m| m.1 == k).unwrap().0 > e);
                if i > 0 && !on_last && !marks.iter().any(|m| m.1 == k && m.0 + 6 >= i && m.0 <= e + 2) { missed += 1; println!("    (foot {k} stood from step {i} to {e}: no mark)"); }
            }
        }
        for m in &marks { last[m.1] = (m.2, m.3); }
        let down = marks.iter().filter(|m| m.4.len == 0.0).count();
        let slid: f32 = marks.iter().map(|m| m.4.len).sum();
        let press = marks.iter().fold((f32::MAX, 0.0f32), |a, m| (a.0.min(m.4.press), a.1.max(m.4.press)));
        let gaps: Vec<f64> = marks.windows(2).filter(|w| w[0].4.len == 0.0 && w[1].4.len == 0.0).map(|w| ((w[0].2 - w[1].2).powi(2) + (w[0].3 - w[1].3).powi(2)).sqrt()).collect();
        let mean = gaps.iter().sum::<f64>() / gaps.len().max(1) as f64;
        println!("{name:>18}: {down} feet put down ({stands} times a drawn foot stood, {missed} without a mark), {:.2} m between them, slid {slid:.2} m in {} marks; {:.0} to {:.0} kPa; worst {:.1} mm and {:.1} deg from the drawn foot",
            mean, marks.len() - down, press.0, press.1, worst * 1000.0, turned.to_degrees());
        fail(worst < 0.012 && turned < 0.05, format!("{name}: a mark off its foot"));
        fail(missed == 0, format!("{name}: a standing foot without a mark"));
        input(&g, IN_MOVE_X, 0.0);
    }
    // ---- at the wheel
    for want in ["sedan", "moto", "quad"] {
        let Some(mi) = vj["models"].as_array().unwrap().iter().position(|m| m["name"].as_str() == Some(want) || m["role"].as_str() == Some(want) || want == "quad" && m.get("quad").is_some()) else { println!("no {want}"); continue };
        let mut g = make();
        let y = g.ground(px, pz) as f64;
        let slot = g.vehicle_spawn(mi as u32, px, y + 0.3, pz, 0.0);
        g.touch_window(px, pz, 400.0, 512);
        g.player_spawn(px + 1.0, y, pz - 2.5, 0.0);
        for _ in 0..120 { g.step(false); }
        g.touch_take();
        assert!(g.enter_vehicle(slot, true), "could not get on");
        for (name, secs, thr, brake, steer, hand) in [("pulls away", 3.0f32, 1.0f32, 0.0f32, 0.0f32, 0.0f32), ("bends", 4.0, 0.3, 0.0, 0.7, 0.0), ("slides", 2.0, 0.5, 0.0, 1.0, 1.0), ("stops", 4.0, 0.0, 0.6, 0.0, 0.0), ("stands", 2.0, 0.0, 0.0, 0.0, 1.0)] {
            for (k, v) in [(IN_THROTTLE, thr), (IN_BRAKE, if g.vehicle_speed(slot) > 1.0 { brake } else { 0.0 }), (IN_STEER, steer), (IN_HANDBRAKE, hand)] { input(&g, k, v); }
            let mut last: [Option<(f64, f64)>; 4] = [None; 4];
            let (mut n, mut gap, mut len, mut most, mut drag, mut press, mut wide) = (0, 0.0f64, 0.0f32, 0, 0, (f32::MAX, 0.0f32), 0.0f32);
            let mut way = 0.0f32;
            for _ in 0..(secs * 120.0) as usize {
                g.step(false);
                if g.vehicle_speed(slot) < 0.6 { input(&g, IN_BRAKE, 0.0); }
                way += g.vehicle_speed(slot).abs() / 120.0;
                let l = g.touch_take();
                most = most.max(l.len());
                for (x, z, t) in l {
                    if t.what() != WHEEL { continue; }
                    // (which wheel: the one whose last mark this stretch comes from)
                    let from = (x - (t.len * t.dir.sin()) as f64, z - (t.len * t.dir.cos()) as f64);
                    if t.len > 0.0 {
                        let near = last.iter().flatten().map(|p| ((p.0 - from.0).powi(2) + (p.1 - from.1).powi(2)).sqrt()).fold(f64::MAX, f64::min);
                        let k = last.iter().position(|p| p.is_some_and(|p| ((p.0 - from.0).powi(2) + (p.1 - from.1).powi(2)).sqrt() == near));
                        if near < 0.05 { gap = gap.max(near); last[k.unwrap()] = Some((x, z)); } else if let Some(e) = last.iter_mut().find(|p| p.is_none()) { *e = Some((x, z)); } else { fail(false, format!("{want} {name}: a stretch that joins none ({near:.2} m)")); }
                    }
                    n += 1; len += t.len; wide = t.size();
                    if t.flags() & SLID != 0 { drag += 1; }
                    press = (press.0.min(t.press), press.1.max(t.press));
                    fail((t.y as f64 - beach(z)).abs() < 0.12, format!("{want}: a tyre's mark {:.3} m off the ground", t.y as f64 - beach(z)));
                }
            }
            println!("{want:>8} {name:>10}: {n} stretches of a {:.0} cm tyre over {way:.1} m, {len:.1} m in all, {drag} dragged, at most {most} a step, joined to {:.2} mm, {:.0} to {:.0} kPa", wide * 100.0, gap * 1000.0, press.0, press.1);
        }
    }
    // ---- a car let fall from 4 m over the sea's level, the ground 5 m under it: once through it, at the speed of that fall
    {
        let mut g = make();
        let (dx, dz) = (8510.0f64, 9010.0f64);
        let sea = g.ground(dx, dz) + 5.0;
        g.touch_window(dx, dz, 60.0, 64);
        g.touch_sea(sea);
        let slot = g.vehicle_spawn(0, dx, sea as f64 + 4.0, dz, 0.0);
        let mut l = Vec::new();
        for _ in 0..360 { g.step(false); l.extend(g.touch_take().into_iter().filter(|(_, _, t)| t.what() == accra_touch::BODY)); }
        for (x, z, t) in &l { println!("  fell in: {:.0} kg at {:.1} m/s, {:.1} m wide, {:.1} m off, at {:+.2} of the level", t.len, t.press, t.size() * 2.0, ((x - dx).powi(2) + (z - dz).powi(2)).sqrt(), t.y - sea); }
        fail(l.len() == 1, format!("a car through the sea's level told {} times", l.len()));
        fail(l.iter().all(|(_, _, t)| t.len > 400.0 && (5.0..12.0).contains(&t.press)), "its mass or speed".into());
        g.vehicle_remove(slot as u32);
    }
    println!("{}", if bad == 0 { "all right".to_string() } else { format!("{bad} wrong") });
    std::process::exit((bad > 0) as i32);
}
