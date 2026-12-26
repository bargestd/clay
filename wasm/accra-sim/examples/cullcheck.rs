//! The vehicles ordered by when the camera could come to see them (src/cull.rs, Quality.lifeCull), over the real lanes.
//!   gunzip -c public/data/v1/traffic.bin > traffic.raw
//!   cargo run --release --example cullcheck -- traffic.raw [seconds a place] [low|medium|high|ultra]
//! Two simulations of one seed run side by side, one with the ordering and one without, the camera walking, driving and
//! turning on the spot. Fails (exit 1) when: the two streets differ in anything (who is where, doing what); a vehicle on
//! the road has no record, or two; a record the plain list has is missing or not the same; a group's counts by bin fall or
//! pass its whole; a shadow's list leaves one out, has it twice or under another model; or, with the camera turned and
//! moved on as it is by the time a list is drawn from, something in the picture is not among what the page would draw: a
//! vehicle, its flattened shadow, its soft patch or its driver. Buildings and walls of its own stand round the camera, new
//! ones every two seconds: what is in the picture is what none of them is in front of. Half of the time it is night: the vehicles whose lamps
//! light the street (src/lamps.rs) must be the same with the ordering as without. Prints how much of the list is drawn.
//!   LAMPS=<file>: the plain snapshots of the nights written there (up to 150 a place) for tools/occlusion/lampcheck.mjs,
//!   which holds the lamps chosen against the TypeScript that chose them until 25 Dec 2026
use accra_sim::cull::*;
use accra_sim::Sim;

const DT: f32 = 0.05;
const TURNS: [f32; BINS] = [1.0, 4.0, 10.0, 22.0, 45.0];
const W: usize = 256;
const N_MODEL: usize = 48;
const FAR: usize = 3 * N_MODEL;
const DRV: usize = 213;
/// (src/npc/layout.ts snapshotRows, with the shadows' lists and the lamps, and without)
fn rows(vehicles: usize, people: usize, dogs: usize, birds: usize, drivers: usize, lamps: usize, cull: bool) -> usize {
    let texels = vehicles * 3 + (people + 2 * dogs) * 6 + dogs * 4 + (birds + 16) * 3 + drivers * 3 + RIDES * 3 + (lamps * accra_sim::lamps::SEL).div_ceil(4)
        + if cull { (vehicles + RIDES).div_ceil(2) + CASTS + 1 } else { 0 };
    1 + cull as usize + texels.div_ceil(W)
}
const RIDES: usize = 48;

struct Rand(u32);
impl Rand {
    fn u(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        (self.0 >> 8) as f32 / 16_777_216.0
    }
    fn s(&mut self) -> f32 { self.u() * 2.0 - 1.0 }
    fn way(&mut self) -> [f32; 3] {
        loop {
            let v = [self.s(), self.s(), self.s()];
            let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
            if l > 0.1 && l < 1.0 { return v.map(|c| c / l); }
        }
    }
}
type Q = [f32; 4];
fn mul(a: Q, b: Q) -> Q {
    [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
}
fn about(w: [f32; 3], a: f32) -> Q { let (s, c) = (0.5 * a).sin_cos(); [w[0] * s, w[1] * s, w[2] * s, c] }
fn turned(q: Q, v: [f32; 3]) -> [f32; 3] {
    let cr = |a: [f32; 3], b: [f32; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let t = cr([q[0], q[1], q[2]], v).map(|c| 2.0 * c);
    let u = cr([q[0], q[1], q[2]], t);
    core::array::from_fn(|i| v[i] + q[3] * t[i] + u[i])
}
/// The camera as it is drawn from: how it is turned, the tangents of its half angles, its near plane, its place (three's axes)
struct Eye { q: Q, tan: [f32; 2], near: f32, at: [f32; 3] }
/// A wall as it is drawn (east, north from the snapshot's origin), seen from its right side from a to b
#[derive(Clone, Copy)]
struct Side { a: [f32; 2], b: [f32; 2], z: [f32; 2], two: bool }
impl Eye {
    /// how far into the picture a point is, if it is in it (three's axes)
    fn sees(&self, p: [f32; 3]) -> Option<f32> {
        let (q, a) = (self.q, self.at);
        let c = turned([-q[0], -q[1], -q[2], q[3]], [p[0] - a[0], p[1] - a[1], p[2] - a[2]]);
        (c[2] < -self.near.min(0.05) && c[0].abs() <= -c[2] * self.tan[0] && c[1].abs() <= -c[2] * self.tan[1]).then_some(-c[2])
    }
    /// and nothing stands in front of it
    fn shows(&self, walls: &[Side], p: [f32; 3]) -> bool {
        let Some(far) = self.sees(p) else { return false };
        let (from, to) = ([self.at[0], -self.at[2]], [p[0], -p[2]]);
        let d = [to[0] - from[0], to[1] - from[1]];
        !walls.iter().any(|w| {
            let s = [w.b[0] - w.a[0], w.b[1] - w.a[1]];
            let o = [w.a[0] - from[0], w.a[1] - from[1]];
            // (from its seen side: the camera on the right of a -> b)
            let k = d[0] * s[1] - d[1] * s[0];
            if !w.two && o[0] * s[1] - o[1] * s[0] >= 0.0 { return false; }
            let (t, u) = ((o[0] * s[1] - o[1] * s[0]) / k, (o[0] * d[1] - o[1] * d[0]) / k);
            let z = self.at[1] + (p[1] - self.at[1]) * t;
            (0.0..1.0).contains(&t) && (0.0..1.0).contains(&u) && z > w.z[0] && z < w.z[1] && t * far > self.near
        })
    }
}

/// Buildings and walls round the camera, given to the simulation (rounded, as they come) and as they are drawn
fn build(r: &mut Rand, s: &mut Sim, at: [f32; 3], origin: [f32; 2]) -> Vec<Side> {
    let mut out = Vec::new();
    let (mut rings, mid) = (Vec::<i16>::new(), [(at[0] / 500.0).floor() * 500.0 + 250.0, (at[1] / 500.0).floor() * 500.0 + 250.0]);
    let rel = |p: [f32; 2]| [p[0] - origin[0], p[1] - origin[1]];
    for _ in 0..(40.0 * r.u() * r.u()) as usize {
        let (d, a, turn) = (4.0 + 90.0 * r.u(), 6.2832 * r.u(), 6.2832 * r.u());
        let (l, w, h) = (2.0 + 14.0 * r.u(), 2.0 + 8.0 * r.u(), 2.5 + 9.0 * r.u() * r.u());
        let m = [at[0] + a.cos() * d, at[1] + a.sin() * d];
        // (not over the camera: a building's shell shows nothing from inside, and hides nothing)
        let (sn, cs) = turn.sin_cos();
        let ring = [[l, w], [-l, w], [-l, -w], [l, -w]].map(|p: [f32; 2]| [m[0] + cs * p[0] - sn * p[1], m[1] + sn * p[0] + cs * p[1]]);
        rings.extend([4, 0, (h * 10.0) as i16]);
        for k in 0..4 {
            rings.extend([0, 1].map(|i| ((ring[k][i] - mid[i]) * 10.0).round() as i16));
            // (anticlockwise, seen from outside: on the right from each corner to the next)
            out.push(Side { a: rel(ring[k]), b: rel(ring[(k + 1) % 4]), z: [0.0, h + 0.8], two: false });
        }
    }
    s.add_buildings(7, mid[0], mid[1], rings);
    let mut panels = Vec::<f32>::new();
    for _ in 0..(9.0 * r.u() * r.u()) as usize {
        let (d, a, turn, l) = (1.0 + 25.0 * r.u(), 6.2832 * r.u(), 6.2832 * r.u(), 1.0 + 8.0 * r.u());
        let m = [at[0] + a.cos() * d, at[1] + a.sin() * d];
        let (p, q) = ([m[0] - turn.cos() * l, m[1] - turn.sin() * l], [m[0] + turn.cos() * l, m[1] + turn.sin() * l]);
        let (z, two) = ([1.2 * r.s() * r.u(), 2.0 + 2.5 * r.u()], r.u() < 0.7);
        panels.extend([p[0], p[1], q[0], q[1], z[0], z[1], two as u32 as f32, -1.0, -1.0, -1.0, -1.0]);
        out.push(Side { a: rel(p), b: rel(q), z, two });
    }
    s.add_uprights(-9, panels);
    out
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let secs: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(12.0);
    let only = args.get(3).cloned();
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/");
    let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}npc/vehicles.json")).unwrap()).unwrap();
    let roles = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto"];
    // (as src/npc/assets.ts has them)
    let (mut models, mut heights, mut real) = (vec![0.0f32; N_MODEL * 5], vec![1.4f32; N_MODEL], vec![[0.0f32; 3]; N_MODEL]);
    let mut quad = 0;
    for (m, r) in j["models"].as_array().unwrap().iter().enumerate() {
        let f = |k: &str| r[k].as_f64().map(|v| v as f32);
        // (the bicycles and the quad play the motorbike's: src/npc/assets.ts roleOf)
        let role = roles.iter().position(|k| *k == r["role"]).unwrap_or(7);
        let (l, w, h) = (f("len").unwrap(), f("wid").unwrap(), f("hgt").unwrap());
        models[m * 5..m * 5 + 5].copy_from_slice(&[l, if role == 7 { w } else { w * 0.84 }, 0.32, role as f32, f("weight").unwrap_or(1.0)]);
        heights[m] = h;
        real[m] = [l, w, h];
        // (with whoever rides it: tools/occlusion/carbounds.mjs)
        if r["name"].as_str().unwrap().contains("quad") { quad = m; real[m][2] = 1.93; }
    }
    let rides = std::fs::read_to_string(format!("{root}beach-rides.json")).unwrap();
    let rides: serde_json::Value = serde_json::from_str(&rides).unwrap();
    let n = |v: &serde_json::Value| v.as_f64().unwrap_or(0.0) as f32;
    let list = rides["rides"].as_array().unwrap();
    let mut rd = vec![list.len() as f32];
    for r in list {
        let p = r["path"].as_array().unwrap();
        rd.extend([n(&r["count"]), n(&r["speed"][0]) / 3.6, n(&r["speed"][1]) / 3.6, 0.0, n(&r["width"]), p.len() as f32]);
        for q in p { rd.extend([n(&q[0]), n(&q[1])]); }
    }
    let parked = rides["parked"].as_array().unwrap();
    rd.push(parked.len() as f32);
    for p in parked { rd.extend([n(&p["x"]), n(&p["y"]), n(&p["heading"]), -1.0]); }
    let on_beach = (n(&list[0]["path"][0][0]), n(&list[0]["path"][0][1]));

    let mut clips = [0.0f32; 384];
    for k in 0..128 { clips[k * 3] = k as f32 * 40.0; clips[k * 3 + 1] = 32.0; clips[k * 3 + 2] = if k < 8 { 1.15 } else { 0.0 }; }
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let mut bad = 0u32;
    let show = std::env::var("SHOW").is_ok();
    // the presets: traffic, its radius, people, theirs, birds, detail, drivers, shadows; the lamps: at most, beams, how far
    let presets: [(&str, [f32; 8], [f32; 3]); 4] = [("low", [120.0, 450.0, 60.0, 140.0, 40.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0]),
        ("medium", [220.0, 600.0, 150.0, 200.0, 60.0, 1.0, 0.0, 1.0], [4.0, 0.0, 50.0]),
        ("high", [380.0, 800.0, 320.0, 280.0, 100.0, 2.0, 30.0, 1.0], [8.0, 2.0, 80.0]), ("ultra", [600.0, 1100.0, 500.0, 340.0, 160.0, 3.0, 45.0, 1.0], [14.0, 4.0, 120.0])];
    let mut nights = std::env::var("LAMPS").ok().map(|f| std::io::BufWriter::new(std::fs::File::create(f).unwrap()));
    let places = [("ring road", 1089.5f32, -4326.9f32), ("oxford street", 4215.6, -5435.7), ("the beach", on_beach.0, on_beach.1)];
    for (name, p, lamp) in presets {
        if only.as_deref().is_some_and(|o| o != name) { continue; }
        for (pk, (place, px, py)) in places.iter().enumerate() {
            let vehicles = (p[0] + (p[0] * 0.6).round()) as usize;
            let rows = rows(vehicles, p[2] as usize, 8, p[4] as usize, if p[6] > 0.0 { 48 } else { 0 }, lamp[0] as usize, true);
            let mut cfg = vec![p[0], p[1], p[2], p[3], p[4], p[5], W as f32, rows as f32, 8.0, 24.0, 2500.0, 400.0, (p[0] * 0.6).round(), 0.0, 0.0, 0.0, p[6]];
            cfg.resize(30, 0.0);
            let make = || {
                let mut s = Sim::new(&data, &cfg, &models, &clips, &variants, 77 + pk as u32);
                assert!(s.ok(), "not a lane graph");
                unsafe {
                    std::slice::from_raw_parts_mut(s.kz_ptr(), s.n_parking()).fill(0.0);
                    std::slice::from_raw_parts_mut(s.wz_ptr(), s.n_wander()).fill(0.0);
                    std::slice::from_raw_parts_mut(s.sz_ptr(), s.n_spots()).fill(0.0);
                    std::slice::from_raw_parts_mut(s.bz_ptr(), s.n_bird_spots()).fill(0.0);
                }
                s.set_lamps(lamp[0] as usize, lamp[1] as usize, lamp[2]);
                s.set_rides(&rd, quad as u32, 8);
                s.rides_ready();
                s
            };
            let (mut on, mut off) = (make(), make());
            on.set_cull(&heights, p[7] > 0.0);
            let mut r = Rand(99 + pk as u32);
            let mut fault = |ok: bool, what: &dyn Fn() -> String| if !ok { bad += 1; if bad < 12 || show { println!("  FAULT {name}, {place}: {}", what()); } };
            let (mut yaw, mut at, mut speed, mut spin) = (0.0f32, [*px, *py, 1.7f32], 0.0f32, 0.0f32);
            let mut nigh = [0u64; 2];
            let (mut all, mut drawn, mut cone, mut casts, mut cast_all, mut seen, mut seen_dark, mut by, mut most_drivers) = (0u64, 0u64, 0u64, 0u64, 0u64, 0u64, 0u64, [0u32; NC], 0usize);
            let mut drawn_by = [0u64; NC];
            let steps = (secs / DT) as usize;
            let (mut lit, mut kept) = (0u32, 0);
            let mut walls: Vec<Side> = Vec::new();
            let mut origin = [f32::NAN; 2];
            let (mut in_view, mut behind, mut behind_all) = (0u64, 0u64, 0u64);
            for k in 0..steps {
                let t = k as f32 * DT;
                // every two seconds something else: standing and looking about, walking, driving, a very quick turn
                if k % 40 == 0 {
                    speed = [0.0, 1.5, 6.0, 25.0][(r.u() * 4.0) as usize % 4];
                    spin = [0.0f32, 0.6, -2.0, 6.0][(r.u() * 4.0) as usize % 4];
                    origin = [f32::NAN; 2];
                }
                yaw += spin * DT;
                let pitch = 0.25 * (t * 0.9).sin() - 0.1;
                let tan_y = (0.5 * (50.0 + 12.0 * (t * 0.3).sin()).to_radians()).tan();
                let tan = [tan_y * 1.6, tan_y];
                let q = mul(about([0.0, 1.0, 0.0], -yaw), about([1.0, 0.0, 0.0], pitch));
                let f = turned(q, [0.0, 0.0, -1.0]);
                let v = [f[0] * speed, -f[2] * speed];
                at[0] += v[0] * DT;
                at[1] += v[1] * DT;
                let el = 0.15 + 1.3 * r.u();
                let az = 6.2832 * (k / 100) as f32 * 0.37;
                let sun = if k % 100 < 50 { [az.sin() * 0.8, 0.6, az.cos() * 0.8] } else { [az.sin() * el.cos(), el.sin(), az.cos() * el.cos()] };
                let half = 1.0 / (1.0 + tan[0] * tan[0] + tan[1] * tan[1]).sqrt();
                let night = (k / 20 % 2) as f32;
                let near = 0.15 + 0.4 * r.u() * r.u();
                on.set_view(2, q[0], q[1], q[2], q[3], tan[0], tan[1], near, speed, sun[0], sun[1], sun[2]);
                // (walls again where the camera now is, or in the numbers of the snapshots' new origin)
                if k % 20 == 0 && origin[0].is_nan() {
                    let o = unsafe { std::slice::from_raw_parts(on.out_ptr(), 4) };
                    origin = [o[2], o[3]];
                    if k > 0 {
                        on.remove_walls(if r.u() < 0.5 { 7 } else { -9 });
                        walls = build(&mut r, &mut on, at, origin);
                    }
                }
                for s in [&mut on, &mut off] {
                    s.step(DT, t, at[0], at[1], at[2], v[0], v[1], f[0], -f[2], f[1], half, 1.7, night);
                    let n = s.profile_begin(4000);
                    if n > 0 {
                        for z in unsafe { std::slice::from_raw_parts_mut(s.qz_ptr(), n) } { if z.is_nan() { *z = 0.0; } }
                        s.profile_commit();
                    }
                }
                // ---- the same street
                fault(on.vehicles() == off.vehicles() && on.people() == off.people() && on.veh_hi() == off.veh_hi() && on.rides_now() == off.rides_now(), &|| format!("{t:.2} s: other counts"));
                for i in 0..on.veh_hi() { fault(on.veh_pose(i).map(|a| a.map(f32::to_bits)) == off.veh_pose(i).map(|a| a.map(f32::to_bits)), &|| format!("{t:.2} s: vehicle {i} is elsewhere")); }
                for i in 0..on.ped_hi() { fault(on.ped_pose(i).map(|a| a.map(f32::to_bits)) == off.ped_pose(i).map(|a| a.map(f32::to_bits)), &|| format!("{t:.2} s: person {i} is elsewhere")); }
                if k < 60 { continue; }
                // ---- the records
                let (a, b) = unsafe { (std::slice::from_raw_parts(on.out_ptr(), on.out_len()), std::slice::from_raw_parts(off.out_ptr(), off.out_len())) };
                let c = &a[W * 4..W * 8];
                fault(c[C_MODE] == 2.0 && a[4] == 1024.0 && b[4] == 0.0, &|| "no mode".into());
                // ---- the lamps: the same with the ordering as without
                let (ln, lm) = (a[15] as usize, b[15] as usize);
                let chosen = |o: &[f32], n: usize| -> Vec<u32> { (0..n * accra_sim::lamps::SEL).map(|i| o[o[14] as usize * 4 + i].to_bits()).collect() };
                fault(ln == lm && chosen(a, ln) == chosen(b, lm), &|| format!("{t:.2} s: other lamps ({ln} and {lm})"));
                fault(night > 0.0 || ln == 0, &|| format!("{t:.2} s: lamps by day"));
                lit += ln as u32;
                if let (Some(f), true) = (nights.as_mut(), night > 0.0 && lamp[0] > 0.0 && kept < 150) {
                    use std::io::Write;
                    kept += 1;
                    // (its size, the lamps asked for, the camera: then the floats)
                    for v in [b.len() as f32, lamp[0], lamp[1], lamp[2], at[0], at[1], at[2], 0.0] { f.write_all(&v.to_le_bytes()).unwrap(); }
                    f.write_all(unsafe { std::slice::from_raw_parts(b.as_ptr() as *const u8, b.len() * 4) }).unwrap();
                }
                let rec = |o: &[f32], s: usize| -> [u32; 12] { core::array::from_fn(|i| o[s * 4 + i].to_bits()) };
                let key = |o: &[f32], s: usize| -> [u32; 12] { rec(o, s) };
                let mut have = std::collections::HashMap::new();
                let (run, n) = (a[10] as usize, a[11] as usize);
                for i in 0..n { *have.entry(key(a, run + i * 3)).or_insert(0u32) += 1; }
                let moving = (0..n).filter(|i| a[(run + i * 3) * 4 + 11] >= 0.0 && (a[(run + i * 3) * 4 + 9] / 8.0) as usize != quad).count();
                fault(moving == on.vehicles(), &|| format!("{t:.2} s: {} records of {} moving vehicles", moving, on.vehicles()));
                let (run_b, nb) = (b[10] as usize, b[11] as usize);
                cone += nb as u64;
                all += n as u64;
                for i in 0..nb {
                    let e = have.get_mut(&key(b, run_b + i * 3));
                    let ok = matches!(&e, Some(n) if **n > 0);
                    if let Some(n) = e { *n = n.saturating_sub(1); }
                    fault(ok, &|| format!("{t:.2} s: a record of the plain list is missing"));
                }
                // the far models' records come last, and none of them is nearer than the row says (src/npc/life.ts nearVehicles)
                for i in n - a[17 + FAR * 2] as usize..n {
                    let o = &a[(run + i * 3) * 4..][..12];
                    let d = (0..3).map(|k| (o[4 + k] - c[C_AT + k]).powi(2)).sum::<f32>().sqrt();
                    fault(d > c[C_MID] - 0.3, &|| format!("{t:.2} s: a far model's record only {d:.1} m off, said to begin at {:.0}", c[C_MID]));
                    nigh[1] += 1;
                }
                nigh[0] += (n - a[17 + FAR * 2] as usize) as u64;
                // ---- as the page draws it a little later
                for _ in 0..3 {
                    let far = r.u() < 0.1;
                    let (ang, dist) = (if far { 60.0 * r.u() } else { spin.abs().to_degrees() * 0.1 * r.u() + 0.5 * r.u() }, (0.1 * speed + 0.1) * r.u() + if far { 4.0 * r.u() } else { 0.0 });
                    let eps: Vec<f32> = (0..BINS).map(|b| c[C_EPS + b]).collect();
                    // (as src/npc/life.ts cut has it: a bin, or all of them and what is behind walls too, or everything)
                    let near2 = near * (0.7 + 0.6 * r.u());
                    let bin = (0..BINS).find(|&b| ang <= TURNS[b] && dist <= eps[b]).map(|b| if dist > c[C_WALL] || near2 > c[C_NEAR] { BINS } else { b });
                    by[bin.unwrap_or(BINS + 1)] += 1;
                    let (w1, w2, alpha) = (r.way(), r.way(), r.u());
                    let q2 = mul(about(w1, ang.to_radians()), q);
                    let (gx, gy) = (a[2], a[3]);
                    let at2 = [at[0] - gx + w2[0] * dist, at[2] + w2[1] * dist, -(at[1] - gy) + w2[2] * dist];
                    let eye = Eye { q: q2, tan, near: near2, at: at2 };
                    // (the walls' numbers go from the origin they were made at)
                    let walls: Vec<Side> = walls.iter().map(|w| { let m = |p: [f32; 2]| [p[0] + origin[0] - gx, p[1] + origin[1] - gy]; Side { a: m(w.a), b: m(w.b), ..*w } }).collect();
                    // the groups' records drawn: near, outer and middle by model, far by role
                    let mut is_drawn = vec![false; n];
                    let mut put = |start: usize, count: usize| for i in 0..count { is_drawn[(start - run) / 3 + i] = true; };
                    let mut was = 0.0;
                    let mut hid = 0;
                    for cell in 0..CELLS {
                        let (s, whole) = if cell < FAR { (a[16 + cell * 2] as usize, a[17 + cell * 2]) } else { (c[C_FAR + (cell - FAR) * 2] as usize, c[C_FAR + (cell - FAR) * 2 + 1]) };
                        was = 0.0f32.max(0.0 * was);
                        for b in 0..=BINS { let v = count(c, C_CELL + cell * COUNTS, b) as f32; fault(v >= was && v <= whole, &|| format!("cell {cell}: counts fall")); was = v; }
                        put(s, bin.map_or(whole as usize, |b| count(c, C_CELL + cell * COUNTS, b)));
                        hid += count(c, C_CELL + cell * COUNTS, BINS) - count(c, C_CELL + cell * COUNTS, BINS - 1);
                    }
                    let some = is_drawn.iter().filter(|d| **d).count() as u64;
                    drawn += some;
                    drawn_by[bin.unwrap_or(BINS + 1)] += some;
                    behind += hid as u64;
                    // the shadows' lists
                    let list = |l: usize, whole: bool| -> Vec<usize> {
                        let h = if l < CASTS { C_CAST + LIST * l } else { C_PATCH };
                        let count = if whole { c[h + 1] as usize } else { bin.map_or(c[h + 1] as usize, |b| count(c, h + 2, b)) };
                        (0..count).map(|i| (a[c[h] as usize * 4 + i] as usize - run) / 3).collect()
                    };
                    let mut dark = vec![0u32; n];
                    if p[7] > 0.0 {
                        let mut whole = vec![0u32; n];
                        for l in 0..CASTS {
                            for i in list(l, true) {
                                whole[i] += 1;
                                let m = (a[(run + i * 3) * 4 + 9] / 8.0) as usize % 64;
                                fault(l == if m == quad { QUADS as usize } else { models[m * 5 + 3] as usize }, &|| format!("a model {m} in the shadows of role {l}"));
                            }
                            for i in list(l, false) { dark[i] += 1; }
                        }
                        for (i, w) in whole.iter().enumerate() {
                            fault(*w == 1, &|| format!("shadow of record {i} listed {w} times"));
                        }
                        casts += dark.iter().map(|&v| v as u64).sum::<u64>();
                        cast_all += n as u64;
                    }
                    let mut patch = vec![0u32; n];
                    for i in list(CASTS, true) { patch[i] += 1; }
                    fault(patch.iter().all(|&v| v == 1), &|| "the soft patches' list".into());
                    patch.fill(0);
                    for i in list(CASTS, false) { patch[i] += 1; }
                    // (the drivers' groups, by their records)
                    let mut drivers = std::collections::HashSet::new();
                    let mut all_drivers = std::collections::HashSet::new();
                    for g in 0..4 {
                        let (s, whole) = (a[16 + (DRV + g) * 2] as usize, a[17 + (DRV + g) * 2] as usize);
                        let count = bin.map_or(whole, |b| count(c, C_DRV + g * COUNTS, b));
                        for i in 0..whole { all_drivers.insert(rec(a, s + i * 3)); if i < count { drivers.insert(rec(a, s + i * 3)); } }
                    }
                    most_drivers = most_drivers.max(all_drivers.len());
                    // ---- what shows is drawn
                    let ray = [sun[0] / sun[1].max(0.24), sun[2] / sun[1].max(0.24)];
                    for i in 0..n {
                        let o = &a[(run + i * 3) * 4..(run + i * 3) * 4 + 12];
                        let m = (o[9] / 8.0) as usize % 64;
                        let [l, wd, h] = real[m];
                        let h = h + if models[m * 5 + 3] == 7.0 && m != quad { 0.5 } else { 0.0 };
                        let g: [f32; 3] = core::array::from_fn(|q| o[q] + (o[q + 4] - o[q]) * alpha);
                        // (nothing of it can show: most of them)
                        let yaw = o[3] + (o[7] - o[3]) * alpha - core::f32::consts::FRAC_PI_2;
                        let (cs, sn) = (yaw.cos(), yaw.sin());
                        let rise = o[10].floor() / 4000.0 - 0.5;
                        let (mut vis, mut vis_dark, mut vis_patch, mut in_it) = (false, false, false, false);
                        for s in 0..48 {
                            let (px, py, pz) = if s < 8 { ((s & 1) as f32 - 0.5, (s >> 1 & 1) as f32, (s >> 2 & 1) as f32 - 0.5) } else { (r.u() - 0.5, r.u(), r.u() - 0.5) };
                            let (px, py, pz) = (px * l, py * h, pz * wd);
                            let p3 = [g[0] + cs * px + sn * pz, g[1] + py + px * rise, g[2] - sn * px + cs * pz];
                            in_it |= eye.sees(p3).is_some();
                            vis = vis || eye.shows(&walls, p3);
                            let down = (py) / (1.0 - rise * (ray[0] * cs - ray[1] * sn)).max(0.5);
                            let (sx, sz) = (p3[0] - ray[0] * down, p3[2] - ray[1] * down);
                            vis_dark = vis_dark || eye.shows(&walls, [sx, g[1] + rise * ((sx - g[0]) * cs - (sz - g[2]) * sn) + 0.04, sz]);
                            // the soft patch: a quarter of a metre more all round, half as far off (materials.ts shadowMaterial)
                            let uy = sun[1].max(0.25);
                            let off = (h * (1.0 - sun[1] * sun[1]).max(0.0).sqrt() / uy).min(2.2 * h) * 0.5;
                            let hl = (sun[0] * sun[0] + sun[2] * sun[2]).sqrt().max(1e-4);
                            let (lx, lz) = (px / l * (l + 0.5), pz / wd * (wd * 0.84 + 0.5));
                            let (sx, sz) = (g[0] + cs * lx + sn * lz - sun[0] / hl * off, g[2] - sn * lx + cs * lz - sun[2] / hl * off);
                            vis_patch = vis_patch || eye.shows(&walls, [sx, g[1] + rise * ((sx - g[0]) * cs - (sz - g[2]) * sn) + 0.03, sz]);
                        }
                        if in_it { in_view += 1; if !vis { behind_all += 1; } }
                        if vis {
                            seen += 1;
                            fault(is_drawn[i], &|| format!("{t:.2} s: a vehicle in the picture is not drawn (model {m}, bin {bin:?}, turned {ang:.1} degrees, moved {dist:.2} m)"));
                            let r = rec(a, run + i * 3);
                            if all_drivers.contains(&r) { fault(drivers.contains(&r), &|| format!("{t:.2} s: a driver in the picture is not drawn (bin {bin:?})")); }
                        }
                        if vis_dark && p[7] > 0.0 {
                            seen_dark += 1;
                            fault(dark[i] == 1, &|| format!("{t:.2} s: a shadow in the picture is not drawn (model {m}, bin {bin:?}, turned {ang:.1} degrees, moved {dist:.2} m)"));
                        }
                        if vis_patch { fault(patch[i] == 1, &|| format!("{t:.2} s: a soft patch in the picture is not drawn (model {m}, bin {bin:?})")); }
                    }
                }
            }
            println!("{name:6} {place:14} {rows} rows; {:.1} lamps a night's snapshot; records {:5.0} (the plain list {:4.0}); drawn {:4.0}, shadows {:4.0} of {:4.0}; {} seen, {} shadows seen; drivers {}; {} in the picture, {} of them behind walls ({:.0} a list called so); lists used by bin {:?}, drawn from them {:?}; near {:.0}, far {:.0}",
                lit as f64 / (0.5 * (steps - 60) as f64), all as f64 / (steps - 60) as f64, cone as f64 / (steps - 60) as f64, drawn as f64 / (3 * (steps - 60)) as f64, casts as f64 / (3 * (steps - 60)) as f64, cast_all as f64 / (3 * (steps - 60)) as f64, seen, seen_dark, most_drivers, in_view, behind_all, behind as f64 / (3 * (steps - 60)) as f64, by,
                core::array::from_fn::<u64, NC, _>(|b| drawn_by[b] / by[b].max(1) as u64), nigh[0] as f64 / (steps - 60) as f64, nigh[1] as f64 / (steps - 60) as f64);
        }
    }
    if bad > 0 { println!("{bad} faults"); std::process::exit(1); }
    println!("no faults");
}
