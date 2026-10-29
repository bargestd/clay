// A native test of the people's animation and active ragdoll with the real clips (public/data/v1/npc): a person walks,
// jogs and runs; is shoved (stands it out or falls, then gets up); is hit by a car. Then the bones: how fast each moves
// as drawn, against the body (its root), through starts, stops and a turn, against the clips' own fastest (25 Oct 2026:
// single bones jumped 10 to 19 m/s in a step at a start or a stop; a knock then hands that to the limb).
// `cargo run --release --example person`
use accra_phys::anim::{Anim, BonePose, Local, HIPS, NB};
use accra_phys::character::{Character, Gaits, State};
use accra_phys::ragdoll::Mode;
use accra_phys::vehicle::{Drive, Vehicle};
use accra_phys::world::{groups, Phys, DT, G_ALL, G_GROUND};
use rapier3d::prelude::*;
use std::time::Instant;

fn main() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let meta: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}people.json")).unwrap()).unwrap();
    let bin = std::fs::read(format!("{root}people.bin")).unwrap();
    let frames = meta["frames"].as_u64().unwrap() as usize;
    let skeletons = meta["skeletons"].as_u64().unwrap() as usize;
    let nb = meta["nb"].as_u64().unwrap() as usize;
    assert_eq!(nb, NB);
    let w = nb * 3 + nb * (skeletons - 1);
    let off = meta["anim"].as_u64().unwrap() as usize;
    let halves: Vec<u16> = bin[off..off + frames * w * 8].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let heads: Vec<f32> = meta["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let clips_json = meta["clips"].as_array().unwrap();
    let clips: Vec<f32> = clips_json.iter().flat_map(|c| [c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]).collect();
    let name = |n: &str| clips_json.iter().position(|c| c["name"] == n).unwrap();
    let t0 = Instant::now();
    let anim = Anim::new(&halves, frames, skeletons, &heads, &clips);
    println!("clips read in {:.1} ms; skeletons {}; skeleton 2's hips at {:.3}, the rig's at {:.3}", t0.elapsed().as_secs_f64() * 1e3, anim.heads.len(), anim.heads[2][HIPS].y, anim.heads[0][HIPS].y);
    for n in ["idle", "walk", "jog", "run", "runFast"] {
        let c = anim.clips[name(n)];
        println!("  {n:8} {:3} frames, stride {:.2} m, natural speed {:.2} m/s", c.len, c.stride, c.speed());
    }
    let gaits = Gaits { idle: name("idle"), moving: [name("walk"), name("jog"), name("run"), name("runFast")], ..Gaits::default() };

    let mut ph = Phys::new();
    ph.w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
    let mut c = Character::new(&mut ph, 2, 0, Vector::new(0.0, 0.0, 0.0), 0.0);
    {
        // standing: how far the feet slide while the clip sways (planted by leg IK, character.rs plant)
        let (mut lo, mut hi, mut ymin, mut ymax) = (f32::MAX, f32::MIN, f32::MAX, f32::MIN);
        for k in 0..(4.0 / DT) as usize {
            c.step(&mut ph, &anim, &gaits, Vector::ZERO);
            ph.step();
            if k > 30 {
                let f = c.pose.pos[13];
                lo = lo.min(f.x); hi = hi.max(f.x); ymin = ymin.min(f.y); ymax = ymax.max(f.y);
            }
        }
        println!("standing 4 s: left ankle slides {:.3} m sideways, its height {:.3} .. {:.3} m (the clip alone: 0.140)", hi - lo, ymin, ymax);
    }
    for (label, speed, secs) in [("stand", 0.0f32, 1.0f32), ("walk", 1.4, 3.0), ("jog", 2.9, 3.0), ("run", 5.2, 3.0), ("stop", 0.0, 1.5)] {
        let p0 = c.pos;
        let t = Instant::now();
        let n = (secs / DT) as usize;
        for _ in 0..n {
            c.step(&mut ph, &anim, &gaits, Vector::new(0.0, 0.0, speed));
            ph.step();
        }
        let us = t.elapsed().as_secs_f64() * 1e6 / n as f64;
        let hips = c.pose.pos[HIPS].y;
        let foot = c.pose.pos[13].y.min(c.pose.pos[16].y);
        println!("{label:6}: went {:.2} m in {secs} s ({:.2} m/s), grounded {}, feet at y {:.3}, hips at {:.2}, lowest foot joint {:.3}; {:.1} us a step",
            (c.pos - p0).length(), (c.pos - p0).length() / secs, c.grounded, c.pos.y, hips, foot, us);
    }
    // a shove, then a hard one
    for (label, push) in [("shove 30 N s", 30.0f32), ("shove 60 N s", 60.0), ("shove 100 N s", 100.0), ("shove 160 N s", 160.0)] {
        c.knock(&mut ph, &anim, Vector::new(push, 0.0, 0.0), Vector::ZERO);
        let mut seen = Vec::new();
        let t = Instant::now();
        let mut steps = 0;
        for k in 0..(8.0 / DT) as usize {
            c.step(&mut ph, &anim, &gaits, Vector::ZERO);
            ph.step();
            steps += 1;
            let m = match (&c.ragdoll, c.state) { (Some(r), _) => format!("{:?}", r.mode), (None, s) => format!("{s:?}") };
            if seen.last().map(|(s, _): &(String, f32)| s != &m).unwrap_or(true) { seen.push((m, k as f32 * DT)); }
            if c.state == State::Animated && k as f32 * DT > 0.5 { break; }
        }
        let us = t.elapsed().as_secs_f64() * 1e6 / steps as f64;
        println!("{label}: {} ; up again at x {:.2}, {:.0} us a step while down", seen.iter().map(|(m, t)| format!("{m} at {t:.2} s")).collect::<Vec<_>>().join(" -> "), c.pos.x, us);
    }
    // a car at 20, 30 and 50 km/h into someone standing (the car's cabin as a sedan's: they fold over the bonnet), braked
    // a quarter of a second after: what the behaviour went through, how high the hips went, and when they were up
    for kmh in [20.0f32, 30.0, 50.0] {
        let mut ph = Phys::new();
        ph.w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
        let mut c = Character::new(&mut ph, 2, 0, Vector::new(40.0, 0.0, 0.0), 0.0);
        let mut v = Vehicle::new(&mut ph, 0, 0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, Vector::new(0.0, 0.3, 0.0), 0.0,
            Some(&[0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]));
        while v.speed * 3.6 < kmh { v.drive = Drive { throttle: 1.0, ..Drive::default() }; v.step(&mut ph); c.step(&mut ph, &anim, &gaits, Vector::ZERO); ph.step(); }
        let (mut hit_at, mut hips_hi, mut seen) = (-1.0f32, 0.0f32, Vec::<(String, f32)>::new());
        for k in 0..(9.0 / DT) as usize {
            let braking = hit_at >= 0.0 && k as f32 * DT > hit_at + 0.25;
            v.drive = if braking { Drive { brake: if v.speed > 0.3 { 1.0 } else { 0.0 }, ..Drive::default() } } else { Drive { throttle: 0.3, ..Drive::default() } };
            v.step(&mut ph);
            c.step(&mut ph, &anim, &gaits, Vector::ZERO);
            ph.step();
            // (what lib.rs does with the step's touches)
            let touches = ph.ev.touches.lock().unwrap().clone();
            for t in touches {
                if t.started && (t.a == c.sensor || t.b == c.sensor) && c.state == State::Animated {
                    let b = &ph.w.bodies[v.body];
                    let (vel, at) = (b.linvel(), b.translation());
                    c.struck(&mut ph, &anim, &gaits, vel, at);
                    hit_at = k as f32 * DT;
                }
            }
            let m = format!("{:?}", c.ragdoll.as_ref().map(|r| format!("{:?}", r.mode)).unwrap_or(format!("{:?}", c.state)));
            if seen.last().is_none_or(|x| x.0 != m) { seen.push((m, k as f32 * DT)); }
            if let Some(r) = c.ragdoll.as_ref() { hips_hi = hips_hi.max(ph.w.bodies[r.bodies[0]].translation().y); }
            if std::env::var("PDBG").is_ok() && hit_at >= 0.0 && k % 12 == 0 && (k as f32 * DT) < hit_at + 2.0 {
                let b = &ph.w.bodies[v.body];
                let h = c.ragdoll.as_ref().map(|r| (ph.w.bodies[r.bodies[0]].translation(), ph.w.bodies[r.bodies[0]].linvel(), ph.w.bodies[r.bodies[3]].translation())).unwrap_or((c.pos, c.vel, c.pos));
                println!("    {:.2}: car front {:.2} v {:.1} | hips {:.2},{:.2} v {:.1},{:.1} head y {:.2}", k as f32 * DT, b.translation().x + 2.26, b.linvel().x, h.0.x, h.0.y, h.1.x, h.1.y, h.2.y);
            }
        }
        println!("car at {kmh:.0} km/h: hit at {hit_at:.2} s; {}; hips up to {hips_hi:.2} m; at x {:.1}, the car stopped at {:.1}",
            seen.iter().map(|(m, t)| format!("{} {:.2}", m.trim_matches('"'), t)).collect::<Vec<_>>().join(" -> "), c.pos.x, ph.w.bodies[v.body].translation().x + 2.26);
    }
    let _ = Mode::Balance;
    bones(&anim, &gaits, &name);
}

/// the bones as drawn (root, turned, plus the pose) step by step: the fastest against the root in each part of a walk
fn bones(anim: &Anim, gaits: &Gaits, name: &dyn Fn(&str) -> usize) {
    print!("the clips' own fastest bone against the body (at 30 frames a second, across each loop's seam too):");
    for n in ["walk", "jog", "run", "runFast"] {
        let ci = name(n);
        let len = anim.clips[ci].len as usize;
        let mut poses = vec![BonePose::default(); len];
        for (f, p) in poses.iter_mut().enumerate() {
            let mut l = Local::default();
            anim.sample(ci, f as f32 / len as f32, &mut l);
            anim.fk(&l, 0, p);
        }
        let mut most = 0.0f32;
        for f in 0..len {
            for b in 0..NB {
                most = most.max((poses[(f + 1) % len].pos[b] - poses[f].pos[b]).length() * 30.0);
            }
        }
        print!(" {n} {most:.1}");
    }
    println!(" m/s");
    const BONE: [&str; NB] = ["hips", "spine", "chest", "neck", "head", "upper arm L", "forearm L", "hand L", "upper arm R", "forearm R",
        "hand R", "thigh L", "shin L", "foot L", "thigh R", "shin R", "foot R", "prop"];
    for skel in [0usize, 2] {
        let mut ph = Phys::new();
        ph.w.colliders.insert(ColliderBuilder::cuboid(500.0, 1.0, 500.0).translation(Vector::new(0.0, -1.0, 0.0)).friction(1.0).collision_groups(groups(G_GROUND, G_ALL)).build());
        let mut c = Character::new(&mut ph, skel, 0, Vector::ZERO, 0.0);
        // (what it is asked: speed, turn rate, seconds)
        let plan: [(&str, f32, f32, f32); 12] = [("stand", 0.0, 0.0, 1.0), ("walk", 1.3, 0.0, 3.0), ("stop", 0.0, 0.0, 1.5), ("walk", 1.3, 0.0, 2.0),
            ("turn", 1.3, 1.5, 2.0), ("stop", 0.0, 0.0, 1.5), ("jog", 2.9, 0.0, 2.0), ("stop", 0.0, 0.0, 1.5), ("slow", 0.4, 0.0, 2.0),
            ("stop", 0.0, 0.0, 1.0), ("sprint", 5.2, 0.0, 2.0), ("stop", 0.0, 0.0, 1.5)];
        let (mut last, mut last_root, mut have, mut heading) = ([Vector::ZERO; NB], Vector::ZERO, false, 0.0f32);
        print!("skeleton {skel}, fastest bone against the body:");
        for (label, speed, turn, secs) in plan {
            let mut most = (0.0f32, 0usize);
            for _ in 0..(secs / DT) as usize {
                heading += turn * DT;
                c.step(&mut ph, anim, gaits, Vector::new(heading.sin(), 0.0, heading.cos()) * speed);
                ph.step();
                // (the snapshot clears the cut, lib.rs write)
                c.cut = false;
                let turn = Rotation::from_rotation_y(c.yaw);
                let mut now = [Vector::ZERO; NB];
                for (b, p) in now.iter_mut().enumerate() {
                    *p = c.root + turn * c.pose.pos[b];
                }
                if have {
                    for b in 0..NB {
                        let v = ((now[b] - c.root) - (last[b] - last_root)).length() / DT;
                        if v > most.0 {
                            most = (v, b);
                        }
                    }
                }
                (last, last_root, have) = (now, c.root, true);
            }
            print!(" {label} {:.1} ({})", most.0, BONE[most.1]);
        }
        println!();
    }
}
