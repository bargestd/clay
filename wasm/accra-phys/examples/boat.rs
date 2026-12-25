// The craft on the water (boat.rs), one at a time on a sea made here: how deep they lie at rest and whether they stay up, how fast they
// go and how soon, how they turn with the power on and off, how they stop, what a swell and a breaking wave do to them, what a step costs.
// `cargo run --release --example boat [kind]`
use accra_phys::boat::*;
use accra_phys::water::At;
use accra_phys::world::{Phys, DT};
use accra_sea::craft_table as table;
use rapier3d::prelude::*;
use std::time::Instant;

#[derive(Clone, Copy)]
struct Sea { high: f32, long: f32, way: f32, chop: f32 }
impl Sea {
    fn at(&self, x: f64, z: f64, t: f64) -> f32 {
        let k = std::f64::consts::TAU / self.long.max(0.1) as f64;
        let w = (9.81 * k).sqrt();
        let (s, c) = (self.way as f64).sin_cos();
        let a = k * (x * c + z * s) - w * t;
        if self.chop < 0.0 {
            // (a wind's waves, each of a length and a way of its own, over the swell)
            let mut y = self.high as f64 * 0.5 * a.sin();
            for (h, l, d) in [(0.16, 14.0, 0.5), (0.13, 9.0, -0.4), (0.09, 6.0, 0.9), (0.06, 4.0, -0.8), (0.035, 2.6, 0.2)] {
                let (k, d) = (std::f64::consts::TAU / l, self.way as f64 + d);
                y += h * (k * (x * d.cos() + z * d.sin()) - (9.81 * k).sqrt() * t + l).sin();
            }
            return y as f32;
        }
        let small = self.chop as f64 * ((x * 1.1 + z * 0.4 - 3.0 * t).sin() + (x * 0.5 - z * 1.3 + 2.2 * t).sin() * 0.7);
        (self.high as f64 * 0.5 * a.sin() + small) as f32
    }
}
const FLAT: Sea = Sea { high: 0.0, long: 30.0, way: 0.0, chop: 0.0 };

struct Rig { ph: Phys, b: Boat, h: RigidBodyHandle, sea: Sea, t: f64, hip: Vector }
impl Rig {
    fn new(kind: u32, crew: bool, sea: Sea) -> Rig {
        let mut ph = Phys::new();
        let mut b = Boat::new(kind).unwrap();
        let s = b.k.seats[0].at;
        let hip = Vector::new(s[0], s[1], s[2]);
        b.aboard[0] = (hip + Vector::new(0.0, 0.25, 0.0), PERSON);
        b.balanced = true;
        // the rest of her crew as one weight over her middle
        if crew { b.aboard[1] = (Vector::new(b.k.heavy[0], b.k.floor + 0.6, 0.0), (b.k.crew as f32 - 1.0) * PERSON); }
        let y = sea.at(0.0, 0.0, 0.0) - b.k.water;
        let h = b.body(&mut ph, Vector::new(0.0, y, 0.0), 0.0);
        Rig { ph, b, h, sea, t: 0.0, hip }
    }
    fn step(&mut self) {
        let pose = *self.ph.w.bodies[self.h].position();
        let (sea, t) = (self.sea, self.t);
        let l = move |x: f64, z: f64| Some(sea.at(x, z, t));
        let a = move |x: f64, z: f64| { let level = sea.at(x, z, t); Some(At { level, bed: level - 10.0, ..At::default() }) };
        self.b.look(&pose, &self.ph, &l, &a);
        self.b.step(&mut self.ph, self.h, 9.81, self.hip);
        self.ph.step();
        self.t += DT as f64;
    }
    fn run(&mut self, s: f32, throttle: f32, brake: f32, steer: f32) {
        for _ in 0..(s / DT) as usize { self.b.driven(throttle, brake, steer, 0.0, true); self.step(); }
    }
    /// height, lean to the right (deg), bow up (deg), heading to the right (deg)
    fn how(&self) -> [f32; 4] {
        let p = self.ph.w.bodies[self.h].position();
        let q = p.rotation;
        let (x, z) = (q * Vector::X, q * Vector::Z);
        [p.translation.y, (-z.y).asin().to_degrees(), x.y.asin().to_degrees(), x.z.atan2(x.x).to_degrees()]
    }
    fn yaw(&self) -> f32 { let b = &self.ph.w.bodies[self.h]; -b.angvel().dot(b.position().rotation * Vector::Y) }
}

const DRIFTS: [(&str, Sea); 3] = [("a swell of 1 m", Sea { high: 1.0, long: 45.0, way: 0.0, chop: 0.0 }), ("a short one of 0.6 m", Sea { high: 0.6, long: 14.0, way: 0.0, chop: 0.0 }),
    ("a swell with a wind's waves", Sea { high: 0.8, long: 38.0, way: 0.0, chop: -1.0 })];
/// how far she goes in a minute with nobody in her, along the waves' way and across it, the waves going `way` to her bow
fn drift(kind: u32, sea: Sea, way: f32) -> [f32; 2] {
    let mut r = Rig::new(kind, false, Sea { way, ..sea });
    r.b.aboard = [(Vector::ZERO, 0.0); ABOARD];
    r.b.balanced = false;
    let from = r.ph.w.bodies[r.h].position().translation;
    for _ in 0..7200 { r.b.driven(0.0, 0.0, 0.0, 0.0, false); r.step(); }
    let d = r.ph.w.bodies[r.h].position().translation - from;
    let (s, c) = way.sin_cos();
    [d.x * c + d.z * s, d.z * c - d.x * s]
}

fn main() {
    // `trace kind throttle steer from high long way`: what she does, line by line
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.first().is_some_and(|x| x == "trace") {
        let f = |i: usize, d: f32| a.get(i).and_then(|x| x.parse::<f32>().ok()).unwrap_or(d);
        let mut r = Rig::new(f(1, 4.0) as u32, false, Sea { high: f(5, 0.0), long: f(6, 40.0), way: f(7, 0.0), chop: 0.0 });
        for i in 0..(f(8, 20.0) * 120.0) as usize {
            let t = i as f32 * DT;
            r.b.driven(f(2, 1.0), 0.0, if t > f(4, 10.0) { f(3, 1.0) } else { 0.0 }, 0.0, true);
            r.step();
            if i % f(9, 30.0) as usize == 0 { let h = r.how(); println!("{t:5.2} y {:+.2} lean {:+6.1} bow {:+6.1} way {:+7.1} | through {:5.1} slips {:+5.1} yaw {:+6.1} | plane {:.2} wet {:.2} slam {:.1} helm {:+.2} engine {:.2}", h[0], h[1], h[2], h[3], r.b.through, r.b.slips, r.yaw().to_degrees(), r.b.plane, r.b.wet, r.b.slam, r.b.helm, r.b.engine); }
        }
        return;
    }
    // `wild kind high throttle [steer]`: an ordinary sea off Labadi, a swell with a wind's waves over it and the chop over those; the throttle held and the
    // hands still, from eight sides, 60 s each: how often who rides is thrown, and by what
    if a.first().is_some_and(|x| x == "wild") {
        let f = |i: usize, d: f32| a.get(i).and_then(|x| x.parse::<f32>().ok()).unwrap_or(d);
        let mut all = 0;
        for from in 0..8 {
            let mut r = Rig::new(f(1, 4.0) as u32, false, Sea { high: f(2, 0.8), long: 38.0, way: from as f32 * std::f32::consts::FRAC_PI_4, chop: -1.0 });
            let mut last: Vec<String> = Vec::new();
            let (mut thrown, mut slams, mut why, mut off, mut fast, mut flew, mut quick) = (0, 0.0f32, String::new(), 0.0f32, 0.0f32, 0.0f32, 0.0f32);
            for i in 0..7200 {
                r.b.driven(if i > 120 { f(3, 1.0) } else { 0.0 }, 0.0, f(4, 0.0), 0.0, true);
                r.step();
                let up = (r.ph.w.bodies[r.h].rotation() * Vector::Y).y;
                slams = slams.max(r.b.jolt); fast += r.b.through / 7200.0; off = off.max(r.how()[3].abs()); flew = flew.max(r.b.in_air); quick = quick.max(r.yaw().abs().to_degrees());
                if i % 12 == 0 { let h = r.how(); let w = r.ph.w.bodies[r.h].angvel(); let q = *r.ph.w.bodies[r.h].rotation(); let v = r.ph.w.bodies[r.h].linvel();
                    last.push(format!("      {:.1}s y {:+.2} vy {:+.1} lean {:+.0} bow {:+.0} | roll {:+.1} pitch {:+.1} yaw {:+.1} | wet {:.2} through {:.0} slips {:+.1} helm {:+.2} slam {:.1}", r.t, h[0], v.y, h[1], h[2], w.dot(q * Vector::X), w.dot(q * Vector::Z), w.dot(q * Vector::Y), r.b.wet, r.b.through, r.b.slips, r.b.helm, r.b.slam)); }
                let over = r.b.over > 0.25;
                if r.b.throws(up, (r.ph.w.bodies[r.h].rotation() * Vector::X).y) {
                    thrown += 1;
                    if a.get(5).is_some() && over { println!("{}", last[last.len().saturating_sub(16)..].join("\n")); println!(); }
                    why += &format!(" [{:.0}s {} up {up:.2} jolt {:.1} through {:.0} slips {:+.0} yaw {:+.0}]", r.t, if over { "over" } else { "struck" }, r.b.jolt, r.b.through, r.b.slips, r.yaw().to_degrees());
                    let (sea, t) = (r.sea, r.t);
                    r = Rig::new(f(1, 4.0) as u32, false, sea);
                    r.t = t;
                }
            }
            all += thrown;
            println!("from {:3}: thrown {thrown}, {fast:.1} m/s, slams to {slams:.1} g, longest in the air {flew:.2} s, turned at most {off:.0} deg, {quick:.0} deg/s{why}", from * 45);
        }
        println!("thrown {all} times in 8 minutes");
        return;
    }
    // `drift [kind]`: left alone and empty in a swell, a minute from each of eight sides: how far she goes with the waves and across them (m)
    if a.first().is_some_and(|x| x == "drift") {
        for kind in [table::CANOE_SMALL, table::CANOE, table::CANOE_LARGEST, table::JET, table::FISHING_BOAT] {
            if a.get(1).is_some_and(|x| x.parse() != Ok(kind)) { continue; }
            for (name, sea) in DRIFTS {
                print!("{} in {name}:", table::kind(kind).unwrap().name);
                for from in 0..8 {
                    let [with, across, ..] = drift(kind, sea, from as f32 * std::f32::consts::FRAC_PI_4);
                    print!(" [{with:+.0} {across:+.0}]");
                }
                println!();
            }
        }
        return;
    }
    // `turns kind fin..`: how she turns with a fin of so much (m2), at three speeds
    if a.first().is_some_and(|x| x == "turns") {
        let kind = a[1].parse().unwrap();
        for fin in a[2..].iter().map(|x| x.parse::<f32>().unwrap()) {
            let mut line = format!("fin {fin:.3}:");
            for full in [0.35f32, 0.6, 1.0] {
                let mut r = Rig::new(kind, false, FLAT);
                r.b.way.fin = fin;
                r.run(14.0, full, 0.0, 0.0);
                let from = r.b.through;
                r.run(2.0, full, 0.0, 1.0);
                let (mut y, mut lean, mut tip) = (0.0, 0.0, 0.0f32);
                for _ in 0..480 { r.b.driven(full, 0.0, 1.0, 0.0, true); r.step(); y += r.yaw() / 480.0; lean += r.how()[1] / 480.0; tip = tip.max(r.how()[1].abs()); }
                line += &format!("  {full:.2}: {from:.1} -> {:.1} m/s {:.0} deg/s ({:.2} g) lean {lean:.0} (most {tip:.0}) slips {:.1};", r.b.through, y.to_degrees(), y * r.b.through / 9.81, r.b.slips);
                let mut r = Rig::new(kind, false, FLAT);
                r.b.way.fin = fin;
                r.run(14.0, full, 0.0, 0.0);
                r.run(2.0, 0.0, 0.0, 1.0);
                line += &format!(" off: {:.0} deg in 2 s", r.how()[3]);
            }
            println!("{line}");
        }
        return;
    }
    let only: Vec<u32> = std::env::args().skip(1).filter_map(|a| a.parse().ok()).collect();
    let mut bad = 0;
    for kind in [table::JET, table::CANOE_SMALL, table::CANOE, table::CANOE_LARGE, table::CANOE_LARGEST, table::FISHING_BOAT] {
        if !only.is_empty() && !only.contains(&kind) { continue; }
        let k = table::kind(kind).unwrap();
        let mut fail = |ok: bool, what: String| if !ok { bad += 1; println!("    WRONG: {what}"); };
        println!("{} ({:.1} m, {:.0} kg)", k.name, k.long, k.mass);
        if std::env::var("KEELS").is_ok() { println!("  keel {:.2?}", Boat::new(kind).unwrap().keels()); }
        // still, with her usual crew and with one alone
        for crew in [true, false] {
            let mut r = Rig::new(kind, crew, FLAT);
            r.run(12.0, 0.0, 0.0, 0.0);
            let h = r.how();
            println!("  at rest, {}: her water line {:+.3} m of her table's, leans {:.1}, bow up {:.1}, in her {:.0} l", if crew { "her crew" } else { "one alone" }, -h[0] - k.water, h[1], h[2], r.b.water * 1000.0);
            fail(h.iter().all(|v| v.is_finite()) && (!crew || (-h[0] - k.water).abs() < 0.08) && h[1].abs() < 12.0 && h[2].abs() < 6.0, "she does not lie as she should".into());
            // pushed over and let go
            r.ph.w.bodies[r.h].set_angvel(Vector::new(if kind == table::CANOE_SMALL { 0.4 } else { 0.9 }, 0.0, 0.0), true);
            let (mut most, mut cross, mut was) = (0.0f32, 0, r.how()[1]);
            let still = was;
            for _ in 0..1200 { r.step(); let l = r.how()[1]; most = most.max((l - still).abs()); if (l - still) * (was - still) < 0.0 { cross += 1; } was = l; }
            println!("    rolled: {most:.0} deg, {:.1} s a roll, {:.1} deg left after 10 s", if cross > 1 { 20.0 / cross as f32 } else { f32::NAN }, (was - still).abs());
        }
        // under power
        let mut r = Rig::new(kind, false, FLAT);
        r.run(3.0, 0.0, 0.0, 0.0);
        let (mut t, mut half, mut trim, mut top_trim) = (0.0, f32::NAN, 0.0f32, 0.0f32);
        let aim = k.drive.as_ref().map_or(1.6, |d| d.top);
        while t < 60.0 {
            r.b.driven(1.0, 0.0, 0.0, 0.0, true); r.step(); t += DT;
            if half.is_nan() && r.b.through > aim * 0.5 { half = t; }
            trim = trim.max(r.how()[2]);
            if t > 55.0 { top_trim += r.how()[2] * DT / 5.0; }
        }
        let top = r.b.through;
        println!("  top {top:.1} m/s ({:.0} km/h) of {aim:.1}, half of it in {half:.1} s, bow up {trim:.1} at most, {top_trim:.1} at the top, lifted {:.0} %, wet {:.0} % (skin {:.2}), veers {:.1} deg/s", top * 3.6, r.b.plane * 100.0, r.b.wet * 100.0, r.b.skins, r.yaw().to_degrees());
        fail((top / aim - 1.0).abs() < 0.2 && trim < 25.0, "her pace".into());
        // full helm at speed, power on: how tight, how far she leans; then power off with the helm over
        r.run(5.0, 1.0, 0.0, 1.0);
        let (mut y, mut lean, mut n) = (0.0, 0.0f32, 0.0);
        for _ in 0..600 { r.b.driven(1.0, 0.0, 1.0, 0.0, true); r.step(); y += r.yaw(); lean += r.how()[1]; n += 1.0; }
        let (y, lean) = (y / n, lean / n);
        println!("  helm hard right, power on: {:.0} deg/s, {:.1} m/s, radius {:.1} m, leans {lean:.0} deg to the right", y.to_degrees(), r.b.through, r.b.through / y.max(0.001));
        fail(y > 0.03, "she does not turn to the right".into());
        let mut r = Rig::new(kind, false, FLAT);
        r.run(40.0, 1.0, 0.0, 0.0);
        let (from, at) = (r.b.through, r.ph.w.bodies[r.h].translation());
        let (mut y, mut t, mut to) = (0.0f32, 0.0, f32::NAN);
        while t < 40.0 { r.b.driven(0.0, 0.0, 1.0, 0.0, true); r.step(); t += DT; if t < 2.0 { y += r.yaw() / 240.0; } if to.is_nan() && r.b.through < from * 0.25 { to = t; } }
        let went = (r.ph.w.bodies[r.h].translation() - at).length();
        println!("  power off, helm hard right: turns {:.0} deg/s in the first 2 s, a quarter of her speed after {to:.1} s, {went:.0} m on after 40 s", y.to_degrees());
        // turned where she lies
        let mut r = Rig::new(kind, false, FLAT);
        r.run(12.0, 0.0, 0.0, 1.0);
        println!("  helm alone, 12 s: {:.0} deg to the right, {:.1} m/s", r.how()[3], r.b.through);
        // astern
        let mut r = Rig::new(kind, false, FLAT);
        r.run(20.0, 0.0, 1.0, 0.0);
        println!("  astern: {:.1} m/s", r.b.through);
        fail(r.b.through < -0.3, "no way astern".into());
        // in a sea
        for (name, sea) in [("swell 1 m", Sea { high: 1.0, long: 45.0, way: 0.0, chop: 0.05 }), ("swell 2 m, short", Sea { high: 2.0, long: 32.0, way: 0.0, chop: 0.08 })] {
            for (way, from) in [("head on", std::f32::consts::PI), ("on her side", std::f32::consts::FRAC_PI_2), ("from behind", 0.0)] {
                let mut r = Rig::new(kind, false, Sea { way: from, ..sea });
                let (mut lean, mut trim, mut slam, mut air, mut flew, mut over) = (0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
                for i in 0..(30.0 / DT) as usize {
                    // (held on her way, as somebody at the helm does)
                    let off = r.how()[3];
                    r.b.driven(if i > 240 { if kind == table::JET { 0.4 } else { 0.7 } } else { 0.0 }, 0.0, (-off * 0.03 - r.yaw() * 0.4).clamp(-1.0, 1.0), 0.0, true);
                    r.step();
                    let h = r.how();
                    lean = lean.max(h[1].abs()); trim = trim.max(h[2].abs()); slam = slam.max(r.b.slam); air = air.max(r.b.in_air); flew += (r.b.wet == 0.0) as u32 as f32 * DT; over = over.max(r.b.over);
                }
                let h = r.how();
                println!("  {name}, {way}: {:.1} m/s, leans to {lean:.0}, pitches to {trim:.0} deg, slams {slam:.1} g, in the air {flew:.1} s (longest {air:.2}), off her way {:.0} deg, in her {:.0} l{}", r.b.through, h[3], r.b.water * 1000.0, if over > 0.0 { ", WENT OVER" } else { "" });
                fail(h.iter().all(|v| v.is_finite()), "she is nowhere".into());
            }
        }
        let mut r = Rig::new(kind, false, Sea { high: 1.0, long: 45.0, way: 1.0, chop: 0.05 });
        r.run(2.0, 1.0, 0.0, 0.0);
        let (pose, t0) = (*r.ph.w.bodies[r.h].position(), Instant::now());
        for i in 0..20000 { r.b.step(&mut r.ph, r.h, 9.81, r.hip); if i % 64 == 0 { r.ph.w.bodies[r.h].set_position(pose, true); r.ph.w.bodies[r.h].set_linvel(Vector::new(3.0, 0.0, 0.0), true); r.ph.w.bodies[r.h].set_angvel(Vector::ZERO, true); } }
        println!("  a step of hers: {:.2} us", t0.elapsed().as_secs_f64() * 1e6 / 20000.0);
    }
    if bad > 0 { println!("{bad} WRONG"); std::process::exit(1); }
}
