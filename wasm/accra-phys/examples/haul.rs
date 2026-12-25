// The climb up a craft's high side from the sand (src/character/haul.rs), joint by joint, for tools/shore/haul.py to sketch: `cargo run --release
// --example haul [kind] [the way they stand, rad]`
use accra_phys::Game;
use accra_sea::craft_table as table;

fn json(p: &str) -> serde_json::Value { serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap() }

/// the ground: land west of x = 0, the sea's bed east of it
fn ground(x: f64) -> f64 { (-x / 20.0).clamp(-6.0, 6.0) }

fn game() -> Game {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let mut g = Game::new();
    let names: Vec<String> = ["clips.json", "clips.game.json"].iter().flat_map(|f| json(&format!("{root}{f}"))["clips"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap().to_string()).collect::<Vec<_>>()).collect();
    g.set_anim(&std::fs::read(format!("{root}clips.bin")).unwrap(), &std::fs::read(format!("{root}clips.game.bin")).unwrap(), &[]);
    let at = |n: &str| names.iter().position(|x| x == n).unwrap() as u32;
    g.set_gaits(at("idle"), at("walk"), at("jog"), at("run"), at("runFast"));
    let vj = json(&format!("{root}vehicles.json"));
    g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
    g.set_models(&vec![0.0; 19]);
    g.sea_flat(0.0);
    for k in 0..25u32 {
        let (cx, cz) = ((k % 5) as f64 * 500.0 - 1000.0, (k / 5) as f64 * 500.0 - 1000.0);
        let n = 65usize;
        g.chunk_begin(k + 1, cx, cz, true);
        let h: Vec<f32> = (0..n * n).map(|i| ground(cx - 250.0 + (i % n) as f64 * 7.8125) as f32).collect();
        g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &h);
        g.chunk_end();
    }
    g
}
fn run(g: &mut Game, s: f32) { for _ in 0..(s * 120.0) as usize { g.step(false); } }
fn main() {
    let kind: u32 = std::env::args().nth(1).and_then(|a| a.parse().ok()).unwrap_or(0);
    let yaw: f32 = std::env::args().nth(2).and_then(|a| a.parse().ok()).unwrap_or(1.0);
    let k = table::kind(kind).unwrap();
    let mut g = game();
    // (the ground is there first: she fell through it else)
    g.player_spawn(-30.0, ground(-30.0), 8.0, yaw);
    run(&mut g, 1.0);
    let slot = g.vehicle_spawn(1 + kind, -30.0, ground(-30.0), 0.0, std::f32::consts::FRAC_PI_2);
    let (x, z) = (-30.0 + k.long as f64 * 0.3, k.beam as f64 * 0.5 + 0.6);
    g.player_spawn(x, ground(x), z, yaw);
    run(&mut g, 2.0);
    let me = g.standing_at();
    eprintln!("the player at {:.2} {:.2} {:.2} over sand at {:.2}; she at {:.2?}", me[0], me[1], me[2], ground(me[0]), { g.vehicle_pos(slot); [g.scratch(0), g.scratch(1), g.scratch(2)] });
    g.enter_vehicle(slot, false);
    let mut t = 0.0f32;
    let mut n = 0;
    while g.possessed() != slot && t < 12.0 {
        if let Some((j, e)) = g.craft_joints() {
            if n % 6 == 0 { println!("{t:.2} {} {} {}", e[0], e[1], j.iter().map(|p| format!("{:.3},{:.3},{:.3}", p.x, p.y, p.z)).collect::<Vec<_>>().join(" ")); }
            n += 1;
        }
        g.step(false);
        t += 1.0 / 120.0;
    }
}
