// A native test of the floating origin (world.rs recentre), which moves by a kilometre as the player travels: seven
// 500 m chunks of flat ground in a row east, each with 2,000 small boxes beside the road as a city's furniture would
// stand. Every step it reads the snapshot as the page does (the camera and the player in city coordinates: physics
// plus the snapshot's origin) and tells, at each move of the origin, how far the camera moved in that step against how
// far the player did (they should agree: no jump) and how long the step took.
//   - driving: the player's car east at 100 km/h for 3 km, held on the road's line; and which wheels stood on the
//     ground (all four: the casts saw the moved world);
//   - on foot: the player running east across a move of the origin; and how far they moved in a step (a run's
//     5 cm, not a jump).
// `cargo run --release --example origin` (TRACE=1 for the car every 10 s)
use accra_phys::layout::*;
use accra_phys::Game;
use std::time::Instant;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }

fn world(people: bool) -> Game {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    let n = 65usize;
    let mut seed = 0x1234_5678u32;
    let mut rnd = || { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; (seed >> 8) as f32 / 16_777_216.0 };
    for c in 0..7u32 {
        let cx = c as f64 * 500.0;
        g.chunk_begin(c, cx, 0.0, true);
        g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
        g.chunk_end();
        // furniture: boxes 25 to 240 m either side of the road (north = 0), none in the player's way
        let mut prims = Vec::with_capacity(2000 * 14);
        for _ in 0..2000 {
            let e = rnd() * 500.0 - 250.0;
            let side = if rnd() < 0.5 { -1.0 } else { 1.0 };
            let nn = side * (25.0 + rnd() * 215.0);
            prims.extend_from_slice(&[0.0, e, nn, 0.5, 0.3, 0.3, 0.5, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        }
        g.chunk_begin(c + (1 << 24), cx, 0.0, false);
        g.chunk_prims(&prims);
        g.chunk_end();
    }
    if people {
        // the people's clips (public/data/v1/npc), as the person test reads them
        let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
        let meta: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}people.json")).unwrap()).unwrap();
        let bin = std::fs::read(format!("{root}people.bin")).unwrap();
        let frames = meta["frames"].as_u64().unwrap() as usize;
        let skeletons = meta["skeletons"].as_u64().unwrap() as usize;
        let nb = meta["nb"].as_u64().unwrap() as usize;
        let w = nb * 3 + nb * (skeletons - 1);
        let off = meta["anim"].as_u64().unwrap() as usize;
        let halves: Vec<u16> = bin[off..off + frames * w * 8].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
        let heads: Vec<f32> = meta["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
        let clips_json = meta["clips"].as_array().unwrap();
        let clips: Vec<f32> = clips_json.iter().flat_map(|c| [c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]).collect();
        let name = |n: &str| clips_json.iter().position(|c| c["name"] == n).unwrap() as u32;
        g.set_anim(&halves, frames as u32, skeletons as u32, &heads, &clips);
        g.set_gaits(name("idle"), name("walk"), name("jog"), name("run"), name("runFast"));
        g.set_skeletons(&[0; 16]);
    }
    g
}

/// what a run saw: moves of the origin, the camera's worst jump beyond the player's move in a step (at a move of the
/// origin and elsewhere), the player's longest move in a step, the steps with a wheel off the ground, step times
#[derive(Default)]
struct Seen { moves: u32, jump_at_move: f32, jump: f32, stride: f32, lost: usize, ms: f64, steps: usize, ms_move: f64 }

/// steps `g` until `done`, `drive` setting the input before each step; `me` reads the player's place (city east, north)
fn run(g: &mut Game, secs: f32, mut drive: impl FnMut(&mut Game), me: impl Fn(&Game) -> (f32, f32), done: impl Fn(&Game) -> bool, wheels: bool) -> Seen {
    let cam = |g: &Game| (out(g, S_CAM) + out(g, S_OX), out(g, S_CAM + 2) - out(g, S_OY));
    g.step(true);
    g.write();
    let (mut ox, mut oy) = (out(g, S_OX), out(g, S_OY));
    let (mut pc, mut pv) = (cam(g), me(g));
    let mut s = Seen::default();
    let mut settle = 0usize;
    for k in 0..(secs * 120.0) as usize {
        drive(g);
        let t0 = Instant::now();
        g.step(k % 2 == 0);
        g.write();
        let ms = t0.elapsed().as_secs_f64() * 1000.0;
        let (c, v) = (cam(g), me(g));
        // the camera's move in this step beyond the player's
        let jump = ((c.0 - pc.0 - (v.0 - pv.0)).powi(2) + (c.1 - pc.1 - (v.1 - pv.1)).powi(2)).sqrt();
        let stride = ((v.0 - pv.0).powi(2) + (v.1 - pv.1).powi(2)).sqrt();
        let w = ((out(g, VEH_OFF + 29) as u32) >> 4) & 15;
        let warm = k > 240;
        if warm && wheels && w != 15 {
            s.lost += 1;
        }
        if out(g, S_OX) != ox || out(g, S_OY) != oy {
            s.moves += 1;
            println!("  t {:6.2} s, at {:7.1} m east: origin ({ox}, {oy}) -> ({}, {}): step {:.2} ms, camera moved {:.3} m more than the player, the player {:.3} m{}",
                k as f32 / 120.0, v.0, out(g, S_OX), out(g, S_OY), ms, jump, stride, if wheels { format!(", wheels down {w:04b}") } else { String::new() });
            ox = out(g, S_OX);
            oy = out(g, S_OY);
            s.ms_move = s.ms_move.max(ms);
            s.jump_at_move = s.jump_at_move.max(jump);
            settle = 2;
        } else if warm {
            s.jump = s.jump.max(jump);
            if settle == 0 {
                s.ms += ms;
                s.steps += 1;
            }
        }
        if warm {
            s.stride = s.stride.max(stride);
        }
        settle = settle.saturating_sub(1);
        if jump > 1.0 && s.moves > 0 && k % 6 == 0 {
            println!("    t {:6.2} s: the camera still {:.2} m off its step", k as f32 / 120.0, jump);
        }
        if std::env::var("TRACE").is_ok() && k % 1200 == 0 {
            println!("    t {:5.1} at ({:.1}, {:.1}) wheels {:04b} origin ({}, {})", k as f32 / 120.0, v.0, v.1, w, out(g, S_OX), out(g, S_OY));
        }
        pc = c;
        pv = v;
        if done(g) {
            break;
        }
    }
    s
}

fn main() {
    println!("driving east at 100 km/h for 3 km:");
    let mut g = world(false);
    let car = |g: &Game| (out(g, VEH_OFF) + out(g, S_OX), -(out(g, VEH_OFF + 2) - out(g, S_OY)));
    let me = g.vehicle_spawn(0, -150.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(me);
    let s = run(&mut g, 150.0, |g| {
        let sp = g.vehicle_speed(me) * 3.6;
        set(g, IN_THROTTLE, if sp < 100.0 { 1.0 } else { 0.0 });
        // (held on the road's line, north = 0: steering right +, so a car south of it, or heading south, steers left)
        g.vehicle_velocity(me);
        let vn = -g.scratch(2) as f32;
        set(g, IN_STEER, (0.04 * car(g).1 + 0.12 * vn).clamp(-0.3, 0.3));
    }, car, |g| car(g).0 > 3100.0, true);
    println!("  ({} colliders)", out(&g, S_COLLIDERS));
    println!("  origin moved {} times; the camera's worst jump beyond the car's move {:.3} m at a move, {:.3} m elsewhere; steps with a wheel off the ground {}; a step {:.4} ms on average, at a move {:.2} ms at most",
        s.moves, s.jump_at_move, s.jump, s.lost, s.ms / s.steps.max(1) as f64, s.ms_move);

    println!("running east on foot across 1,024 m:");
    let mut g = world(true);
    let who = |g: &Game| (out(g, CHR_OFF) + out(g, S_OX), -(out(g, CHR_OFF + 2) - out(g, S_OY)));
    g.player_spawn(960.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    let s = run(&mut g, 40.0, |g| {
        set(g, IN_MOVE_Y, 1.0);
        set(g, IN_HELD, B_SPRINT as f32);
    }, who, |g| who(g).0 > 1100.0, false);
    println!("  origin moved {} times; the camera's worst jump beyond the runner's move {:.3} m at a move, {:.3} m elsewhere; the runner's longest move in a step {:.3} m",
        s.moves, s.jump_at_move, s.jump, s.stride);
}
