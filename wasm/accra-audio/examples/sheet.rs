//! The sound sheet: renders what the game will play into WAV files, to listen to and look at without the game.
//!
//!   cargo run --release --example sheet -- <out dir>
//!
//! passbys.wav: each kind going past at 50 km/h, 4 m away (sedan, hatch, SUV petrol, SUV diesel, pickup, trotro,
//!   truck, bus, okada); pulloffs.wav: idle, away through the gears, cruise, brake, idle, heard from 6 m (sedan, okada,
//!   trotro, truck); player.wav: the game's car started, revved, driven through the gears with lifts, stopped;
//!   junction.wav: twelve of the street's at a junction; impacts.wav, fight.wav: the one-shots in turn.
//! Prints each file's peak and loudness and the render's cost. Plays the sound bank as built (tools/sound/bank.py:
//! public/data/v1/sound/bank.json and tools/sound/build/bank.f32), with its tables laid out as src/sound/mixer.ts lays
//! them out.

use accra_audio::bank::{CLIP_CAP, CLIP_REC, KIT_CAP, KIT_REC, SET_CAP, SK_CAP, SK_REC, TABLE_LEN};
use accra_audio::layout::*;
use accra_audio::Mixer;
use std::time::Instant;

const RATE: f32 = 48_000.0;

struct Take {
    l: Vec<f32>,
    r: Vec<f32>,
    ns: f64,
}

fn write_wav(path: &str, t: &Take) {
    let n = t.l.len();
    let mut b = Vec::with_capacity(44 + n * 4);
    let data = (n * 4) as u32;
    b.extend_from_slice(b"RIFF");
    b.extend_from_slice(&(36 + data).to_le_bytes());
    b.extend_from_slice(b"WAVEfmt ");
    b.extend_from_slice(&16u32.to_le_bytes());
    b.extend_from_slice(&1u16.to_le_bytes());
    b.extend_from_slice(&2u16.to_le_bytes());
    b.extend_from_slice(&(RATE as u32).to_le_bytes());
    b.extend_from_slice(&(RATE as u32 * 4).to_le_bytes());
    b.extend_from_slice(&4u16.to_le_bytes());
    b.extend_from_slice(&16u16.to_le_bytes());
    b.extend_from_slice(b"data");
    b.extend_from_slice(&data.to_le_bytes());
    for i in 0..n {
        for v in [t.l[i], t.r[i]] {
            b.extend_from_slice(&((v.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
        }
    }
    std::fs::write(path, b).unwrap();
    let peak = t.l.iter().chain(t.r.iter()).fold(0.0f32, |m, v| m.max(v.abs()));
    let rms = (t.l.iter().map(|v| (v * v) as f64).sum::<f64>() / n as f64).sqrt();
    let secs = n as f64 / RATE as f64;
    println!("{path}: {secs:.1} s, peak {peak:.2}, rms {:.1} dBFS, render {:.2} µs a 128-sample quantum ({:.2}% of real time)",
        20.0 * rms.log10(), t.ns / 1000.0 / (n as f64 / 128.0), t.ns / 1e9 / secs * 100.0);
}

/// Runs `secs` of sound: `each(m, t)` sets the engine table and queues shots (returning how many) every 2.67 ms, as
/// the worklet does every other quantum
/// the bank's tables from bank.json, `delta` samples on (the page's decoder may add some; the raw file has none)
pub fn tables(meta: &serde_json::Value, delta: f32, t: &mut [f32]) {
    t.fill(0.0);
    for (k, c) in meta["clips"].as_array().unwrap().iter().enumerate().take(CLIP_CAP) {
        let r = &mut t[k * CLIP_REC..(k + 1) * CLIP_REC];
        r[0] = c["start"].as_f64().unwrap() as f32 + delta;
        r[1] = c["len"].as_f64().unwrap() as f32;
        r[2] = if c["loop"].as_bool().unwrap() { 1.0 } else { 0.0 };
        r[3] = c["rpm"].as_f64().unwrap() as f32;
    }
    let o = CLIP_CAP * CLIP_REC;
    for (k, e) in meta["engines"].as_array().unwrap().iter().enumerate().take(KIT_CAP) {
        let r = &mut t[o + k * KIT_REC..o + (k + 1) * KIT_REC];
        let idle = e["idle"].as_array().unwrap();
        r[0] = idle[0].as_f64().unwrap() as f32;
        r[1] = idle.get(1).and_then(|v| v.as_f64()).unwrap_or(-1.0) as f32;
        r[2] = e["drive"].as_f64().unwrap() as f32;
        r[3] = e["high"].as_f64().unwrap() as f32;
        r[4] = e["pitch"].as_f64().unwrap() as f32;
        r[5] = e["gain"].as_f64().unwrap() as f32;
    }
    let o = o + KIT_CAP * KIT_REC;
    for (k, sets) in meta["shots"].as_object().unwrap() {
        let k: usize = k.parse().unwrap();
        if k >= SK_CAP {
            continue;
        }
        let r = &mut t[o + k * SK_REC..o + (k + 1) * SK_REC];
        for (j, set) in sets.as_array().unwrap().iter().enumerate().take(2) {
            let ids = set.as_array().unwrap();
            r[j] = ids.len().min(SET_CAP) as f32;
            for (i, id) in ids.iter().enumerate().take(SET_CAP) {
                r[2 + j * SET_CAP + i] = id.as_f64().unwrap() as f32;
            }
        }
    }
    let names: Vec<&str> = meta["clips"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap()).collect();
    t[TABLE_LEN - 1] = names.iter().position(|n| *n == "airbrake").map_or(-1.0, |i| i as f32);
}

fn load_bank(m: &mut Mixer) {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");
    let meta: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}/public/data/v1/sound/bank.json")).expect("bank.json: run tools/sound/bank.py")).unwrap();
    let raw = std::fs::read(format!("{root}/tools/sound/build/bank.f32")).expect("bank.f32: run tools/sound/bank.py");
    let data: Vec<f32> = raw.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    m.bank.alloc(data.len(), meta["rate"].as_f64().unwrap() as f32, RATE);
    m.bank.fill(0, &data);
    tables(&meta, 0.0, &mut m.bank.table);
    m.bank.tables();
}

fn run(secs: f32, shots: usize, mut each: impl FnMut(&mut Mixer, f32) -> usize) -> Take {
    let mut m = Mixer::new(RATE, shots);
    load_bank(&mut m);
    let n = (secs * RATE) as usize;
    let mut l = Vec::with_capacity(n);
    let mut r = Vec::with_capacity(n);
    let mut ns = 0.0;
    let mut at = 0;
    let mut q = 0;
    while at < n {
        if q % 2 == 0 {
            let k = each(&mut m, at as f32 / RATE);
            m.update();
            if k > 0 {
                m.shots(k);
            }
        }
        q += 1;
        let t0 = Instant::now();
        m.render(128);
        ns += t0.elapsed().as_nanos() as f64;
        l.extend_from_slice(&m.out[..128]);
        r.extend_from_slice(&m.out[128..256]);
        at += 128;
    }
    Take { l, r, ns }
}

/// a vehicle at (x, y) metres from a listener facing north (+y), going (vx, vy) m/s
#[allow(clippy::too_many_arguments)]
fn put(m: &mut Mixer, slot: usize, id: f32, kind: u8, seed: u32, x: f32, y: f32, vx: f32, vy: f32, acc: f32, flags: u32) {
    let r = &mut m.table[slot * ENG_REC..(slot + 1) * ENG_REC];
    let d = (x * x + y * y).sqrt().max(0.1);
    r[E_ID] = id;
    r[E_KIND] = kind as f32;
    r[E_SEED] = (seed & 0xff_ffff) as f32;
    r[E_SPEED] = (vx * vx + vy * vy).sqrt();
    r[E_ACC] = acc;
    r[E_DIST] = d;
    r[E_PAN] = x / d;
    r[E_RADIAL] = (x * vx + y * vy) / d;
    r[E_FLAGS] = flags as f32;
    r[E_FADE] = 1.0;
}

fn clear(m: &mut Mixer, slot: usize) {
    m.table[slot * ENG_REC + E_ID] = 0.0;
}

fn shot(m: &mut Mixer, k: usize, kind: u8, s: f32, dist: f32, pan: f32, seed: u32, delay: f32, param: f32, secs: f32) {
    let r = &mut m.queue[k * SHOT_REC..(k + 1) * SHOT_REC];
    r[S_KIND] = kind as f32;
    r[S_STRENGTH] = s;
    r[S_DIST] = dist;
    r[S_PAN] = pan;
    r[S_SEED] = seed as f32;
    r[S_DELAY] = delay;
    r[S_PARAM] = param;
    r[S_SECS] = secs;
}

/// a speed profile: idle `a` s, up to `top` m/s at `acc`, cruise `c` s, down at 4 m/s², idle; (speed, accel) at `t`
fn profile(t: f32, a: f32, top: f32, acc: f32, c: f32) -> (f32, f32) {
    let up = top / acc;
    if t < a {
        (0.0, 0.0)
    } else if t < a + up {
        ((t - a) * acc, acc)
    } else if t < a + up + c {
        (top, 0.0)
    } else {
        let v = top - (t - a - up - c) * 4.0;
        if v > 0.0 { (v, -4.0) } else { (0.0, 0.0) }
    }
}

fn main() {
    let dir = std::env::args().nth(1).unwrap_or_else(|| ".".into());
    std::fs::create_dir_all(&dir).unwrap();
    let path = |n: &str| format!("{dir}/{n}");

    // ---- each kind going past
    let kinds: [(u8, u32); 9] = [(K_SEDAN, 11), (K_HATCH, 12), (K_SUV, 0x000), (K_SUV, 0x100), (K_PICKUP, 14), (K_TROTRO, 15), (K_TRUCK, 16), (K_BUS, 17), (K_MOTO, 18)];
    let each = 8.0;
    let t = run(each * kinds.len() as f32, 8, |m, t| {
        let k = (t / each) as usize;
        let u = t - k as f32 * each;
        let (kind, seed) = kinds[k.min(kinds.len() - 1)];
        let v = 14.0;
        put(m, 0, 1.0 + k as f32, kind, seed, -56.0 + u * v, 4.0, v, 0.0, 0.0, 0);
        if u > each - 0.5 {
            clear(m, 0);
        }
        0
    });
    write_wav(&path("passbys.wav"), &t);

    // ---- away through the gears, from a chase camera's distance
    let pull: [(u8, u32, f32); 4] = [(K_SEDAN, 21, 22.0), (K_MOTO, 22, 19.0), (K_TROTRO, 23, 17.0), (K_TRUCK, 24, 16.0)];
    let each = 22.0;
    let t = run(each * pull.len() as f32, 8, |m, t| {
        let k = ((t / each) as usize).min(pull.len() - 1);
        let u = t - k as f32 * each;
        let (kind, seed, top) = pull[k];
        let amax = match kind { K_MOTO => 2.6, K_TRUCK | K_BUS => 1.0, K_TROTRO => 1.5, _ => 1.9 };
        let (v, a) = profile(u, 2.0, top, amax * 0.9, 2.0);
        put(m, 0, 1.0 + k as f32, kind, seed, -2.0, 5.6, 0.0, 0.0, a, if a < -1.0 { EF_BRAKE } else { 0 });
        m.table[E_SPEED] = v;
        if u > each - 0.4 {
            clear(m, 0);
        }
        0
    });
    write_wav(&path("pulloffs.wav"), &t);

    // ---- the player's car: started, revved twice, through the gears (the physics' revs), lifts, stopped, off
    let mut rpm = 0.0f32;
    let mut gear = 1.0f32;
    let mut speed = 0.0f32;
    let mut started = false;
    let t = run(26.0, 8, |m, t| {
        let mut k = 0;
        let dt = 256.0 / RATE;
        let off = !(1.0..24.0).contains(&t);
        if t >= 0.2 && !started {
            started = true;
            shot(m, 0, SH_STARTER, 1.0, 6.0, 0.1, 5, 0.0, K_SEDAN as f32, 0.0);
            k = 1;
        }
        // throttle: two blips standing, then full through the gears, a lift at 13 s, again, brake at 18 s
        let thr = if (3.0..3.4).contains(&t) || (4.2..4.5).contains(&t) { 1.0 } else if (6.0..13.0).contains(&t) || (14.0..17.5).contains(&t) { 1.0 } else { 0.0 };
        let ratios: [f32; 6] = [0.0, 2.0, 3.6, 5.3, 7.0, 8.8];
        if t > 6.0 {
            let force = if t > 18.0 && t < 23.0 { -7.0 } else { thr * 4.5 * (2.0 / ratios[gear as usize]).min(1.0) - 0.3 - speed * speed * 0.0015 };
            speed = (speed + force * dt).max(0.0);
            let want = speed / ratios[gear as usize] * 1000.0;
            if want > 6200.0 && gear < 5.0 {
                gear += 1.0;
            } else if want < 1300.0 && gear > 1.0 {
                gear -= 1.0;
            }
            rpm = (speed / ratios[gear as usize] * 1000.0).max(800.0 + if speed < 3.0 { thr * 1500.0 } else { 0.0 });
        } else {
            let to = 800.0 + thr * 5200.0;
            rpm += (to - rpm) * (dt / if thr > 0.0 { 0.12 } else { 0.35 }).min(1.0);
        }
        put(m, 12, 1.0, K_SEDAN, 31, 0.0, 6.0, 0.0, 0.0, thr, EF_RPM | EF_OWN | if off { EF_OFF } else { 0 });
        m.table[12 * ENG_REC + E_RPM] = rpm;
        m.table[12 * ENG_REC + E_GEAR] = gear;
        m.table[12 * ENG_REC + E_SPEED] = speed;
        if t > 24.0 {
            if t < 24.02 {
                shot(m, k, SH_DOOR, 1.0, 6.0, 0.3, 9, 0.3, 0.0, 0.0);
                k += 1;
            }
        }
        k
    });
    write_wav(&path("player.wav"), &t);

    // ---- a junction: twelve of the street's, some held at a light, then away; others crossing
    let mut rng = accra_audio::dsp::Rng::new(99);
    struct Car { kind: u8, seed: u32, x: f32, y: f32, dx: f32, dy: f32, wait: f32, top: f32, v: f32 }
    let mix = [K_SEDAN, K_TROTRO, K_MOTO, K_HATCH, K_TAXI_LIKE, K_PICKUP, K_TRUCK, K_MOTO, K_TROTRO, K_SEDAN, K_SUV, K_BUS];
    const K_TAXI_LIKE: u8 = K_SEDAN;
    let mut cars: Vec<Car> = mix.iter().enumerate().map(|(i, &kind)| {
        let held = i % 2 == 0;
        let lane = (i / 2) as f32;
        if held {
            // queued northbound south of the listener, the light goes green at 6 s
            Car { kind, seed: rng.next(), x: 3.0 + (i % 4) as f32 * 0.2, y: -8.0 - lane * 7.0, dx: 0.0, dy: 1.0, wait: 6.0 + lane * 1.2, top: 13.0, v: 0.0 }
        } else {
            // crossing east to west, 9 m north
            Car { kind, seed: rng.next(), x: 60.0 + lane * 25.0, y: 9.0, dx: -1.0, dy: 0.0, wait: 0.0, top: 12.0 + rng.f() * 4.0, v: 12.0 }
        }
    }).collect();
    let mut last = 0.0;
    let t = run(20.0, 8, |m, t| {
        let dt = t - last;
        last = t;
        for (i, c) in cars.iter_mut().enumerate() {
            let a = if t < c.wait { 0.0 } else if c.v < c.top { if c.kind == K_MOTO { 2.4 } else { 1.6 } } else { 0.0 };
            c.v = (c.v + a * dt).min(c.top);
            c.x += c.dx * c.v * dt;
            c.y += c.dy * c.v * dt;
            let d = (c.x * c.x + c.y * c.y).sqrt();
            if d < 150.0 {
                put(m, i, 1.0 + i as f32, c.kind, c.seed, c.x, c.y, c.dx * c.v, c.dy * c.v, a, 0);
                m.table[i * ENG_REC + E_FADE] = ((150.0 - d) / 30.0).min(1.0);
            } else {
                clear(m, i);
            }
        }
        0
    });
    write_wav(&path("junction.wav"), &t);

    // ---- one-shots in turn
    let list: [(u8, f32, f32, f32); 17] = [
        (SH_CRASH, 0.15, 1.0, 0.0), (SH_CRASH, 0.6, 1.0, 0.0), (SH_CRASH, 1.0, 1.0, 0.0), (SH_GLASS, 0.9, 0.0, 0.0),
        (SH_CRASH, 1.0, 0.0, 0.0), (SH_BODY, 0.8, 120.0, 0.0), (SH_FALL, 0.8, 0.0, 0.0), (SH_CLANG, 0.8, 0.0, 0.0),
        (SH_CLANG, 1.0, 1.0, 0.0), (SH_WOOD, 0.9, 0.0, 0.0), (SH_LEAVES, 0.8, 0.0, 0.0), (SH_DOOR, 1.0, 0.0, 0.0),
        (SH_STARTER, 1.0, K_SEDAN as f32, 0.0), (SH_STARTER, 1.0, K_MOTO as f32, 0.0), (SH_HORN, 1.0, 0.0, 0.0),
        (SH_HORN, 1.0, 2.0, 0.0), (SH_HORN, 1.0, 3.0, 0.0),
    ];
    let mut next = 0;
    let t = run(list.len() as f32 * 2.2, 8, |m, t| {
        if next < list.len() && t >= next as f32 * 2.2 {
            let (kind, s, p, secs) = list[next];
            shot(m, 0, kind, s, 8.0, 0.0, 40 + next as u32, 0.0, p, secs);
            next += 1;
            return 1;
        }
        0
    });
    write_wav(&path("impacts.wav"), &t);

    // ---- a fight: a shove and its answer, shouts, an argument, a gasp, a bump, a man then a woman
    let list: [(u8, f32, f32, f32, f32); 16] = [
        (SH_SHOVE, 0.9, 115.0, 0.0, 0.0), (SH_GRUNT, 0.8, 130.0, 0.15, 0.0), (SH_SCUFFLE, 0.8, 0.0, 0.2, 0.0),
        (SH_SHOUT, 1.0, 120.0, 0.0, 0.0), (SH_SHOUT, 1.0, 110.0, 0.0, 0.0), (SH_SHOUT, 1.0, 125.0, 0.0, 0.0),
        (SH_SHOUT, 1.0, 215.0, 0.0, 0.0), (SH_SHOUT, 1.0, 205.0, 0.0, 0.0), (SH_ARGUE, 1.0, 118.0, 0.0, 3.0),
        (SH_ARGUE, 1.0, 210.0, 0.0, 3.0), (SH_GASP, 1.0, 120.0, 0.0, 0.0), (SH_GASP, 1.0, 210.0, 0.0, 0.0),
        (SH_BUMP, 0.7, 120.0, 0.0, 0.0), (SH_GRUNT, 0.6, 205.0, 0.0, 0.0), (SH_SHOUT, 1.0, -120.0, 0.0, 0.0),
        (SH_FALL, 0.7, 0.0, 0.0, 0.0),
    ];
    let mut at = Vec::new();
    let mut when = 0.0;
    for (k, &(kind, ..)) in list.iter().enumerate() {
        at.push(when);
        // (the shove's answer follows it at once)
        when += if k <= 1 { 0.0 } else if kind == SH_ARGUE { 3.6 } else { 1.6 };
    }
    let mut next = 0;
    let t = run(when + 2.0, 8, |m, t| {
        let mut k = 0;
        while next < list.len() && t >= at[next] {
            let (kind, s, p, delay, secs) = list[next];
            shot(m, k, kind, s, 5.0, if k % 2 == 0 { -0.2 } else { 0.25 }, 70 + next as u32 * 3, delay, p, secs);
            k += 1;
            next += 1;
        }
        k
    });
    write_wav(&path("fight.wav"), &t);
}
