// A native test of the player tiring (stamina.rs; Kobina, 18 Nov 2026: "moving should be jogging now, walking when
// ctrl/cmd is held and running when shift is held ... getting tired should change running to jogging and jogging to
// walking after a while. hero regains some amount of energy after walking for a while but not 100%"), through the
// whole game step with the keys as the page sends them, on 3.5 km of flat ground:
//   - the three paces: a direction alone, with Ctrl or Cmd (B_WALK), with Shift (B_SPRINT): the speed each settles at;
//   - Shift held from fresh: how far the run goes before it is a jog, how far the jog before it is a walk, and what
//     the energy, tiredness, sweat and the top's wetness are at each;
//   - then walking for three minutes: the energy it gives back (not all), and whether a run is back;
//   - then standing five minutes: rested.
// And what a step costs with it, and the energy and sweat's own step alone. `cargo run --release --example tire`
use accra_phys::layout::*;
use accra_phys::stamina::{Doing, Stamina};
use accra_phys::Game;
use std::time::Instant;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }
fn out(g: &Game, i: usize) -> f32 { unsafe { *g.out_ptr().add(i) } }

fn world() -> Game {
    let mut g = Game::new();
    let n = 65usize;
    for c in 0..7u32 {
        g.chunk_begin(c, c as f64 * 500.0, 0.0, true);
        g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
        g.chunk_end();
    }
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
    g
}

/// the player's place east (city m)
fn east(g: &Game) -> f32 { out(g, CHR_OFF) + out(g, S_OX) }

/// `secs` of the game with `held` and a direction (or none) held; the speed over its last second (m/s)
fn hold(g: &mut Game, held: u32, forward: bool, secs: f32) -> f32 {
    let n = (secs * 120.0) as usize;
    let mut x0 = east(g);
    for k in 0..n {
        set(g, IN_MOVE_Y, if forward { 1.0 } else { 0.0 });
        set(g, IN_HELD, held as f32);
        g.step(k == 0);
        g.write();
        if k + 120 == n { x0 = east(g); }
    }
    (east(g) - x0) / secs.min(1.0)
}

fn state(g: &mut Game) -> String {
    g.stamina();
    format!("energy {:.2}, tired {:.2}, sweat {:.2}, top {:.2}, can {}", g.scratch(0), g.scratch(1), g.scratch(2), g.scratch(3), ["walk", "jog", "run"][g.scratch(4) as usize])
}

fn main() {
    let mut g = world();
    g.player_spawn(-200.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
    hold(&mut g, 0, false, 1.0);
    println!("the paces, fresh:");
    for (what, held) in [("a direction alone", 0), ("with Ctrl or Cmd", B_WALK), ("with Shift", B_SPRINT), ("with both", B_WALK | B_SPRINT)] {
        g.stamina_set(1.0, 0.0, 0.0, 0.0);
        let v = hold(&mut g, held, true, 3.0);
        println!("  {what:<18} {v:.2} m/s");
    }
    hold(&mut g, 0, false, 1.0);
    g.stamina_set(1.0, 0.0, 0.0, 0.0);
    println!("Shift held from fresh:");
    let x0 = east(&g);
    let (mut t, mut was) = (0.0f32, 2);
    let t0 = Instant::now();
    let mut steps = 0usize;
    while was > 0 && t < 1200.0 {
        set(&mut g, IN_MOVE_Y, 1.0);
        set(&mut g, IN_HELD, B_SPRINT as f32);
        g.step(false);
        g.write();
        steps += 1;
        t += 1.0 / 120.0;
        let can = (out(&g, S_PACE) as u32 & 3) as usize;
        if can != was {
            println!("  {} after {:.0} m, {:.0} s: {}", ["a walk", "a jog"][can], east(&g) - x0, t, state(&mut g));
            was = can;
        }
    }
    let us = t0.elapsed().as_secs_f64() * 1e6 / steps as f64;
    let v = hold(&mut g, B_SPRINT, true, 3.0);
    println!("  Shift still held: {v:.2} m/s");
    println!("walking on (Ctrl):");
    for k in 1..=3 {
        hold(&mut g, B_WALK, true, 60.0);
        println!("  after {} min: {}", k, state(&mut g));
    }
    let v = hold(&mut g, B_SPRINT, true, 3.0);
    println!("  Shift then: {v:.2} m/s; {}", state(&mut g));
    println!("standing:");
    for k in 1..=5 {
        hold(&mut g, 0, false, 60.0);
        println!("  after {} min: {}", k, state(&mut g));
    }
    println!("a step on foot with it: {us:.1} us");
    // its own share: the energy and sweat's step alone, over the three paces and a rest
    let mut st = Stamina::default();
    let n = 20_000_000usize;
    let t0 = Instant::now();
    for i in 0..n {
        st.step(std::hint::black_box(if i & 3 == 3 { Doing::Rest } else { Doing::Feet { speed: [1.4, 2.9, 5.2][i & 3], grade: 0.05 } }));
    }
    println!("the energy and sweat alone: {:.1} ns a step (energy {:.2})", t0.elapsed().as_secs_f64() * 1e9 / n as f64, std::hint::black_box(st.energy));
}
