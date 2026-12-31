// The kit's climbs on walls of every height (src/character/traverse.rs), set up as the game worker does it: where each wrist is against the wall's top
// edge while it holds it, whether they get up or over, and how long it takes. `cargo run --release --example scale [heights…]`; TRACE=1 prints the way up
use accra_phys::layout::*;
use accra_phys::statics::MESH_BUILDING;
use accra_phys::Game;
mod pack;

const KIT: [&str; 35] = ["crouchIdle", "crouchWalk", "crouchBack", "squatIn", "squatIdle", "squatIdleF", "squatOut", "oldWalk", "oldShuffle", "oldIdle", "caneWalk", "caneIdle", "jumpFwd", "jumpRun",
    "jumpDown", "diveRoll", "vaultLowWalk", "vaultLowStand", "vaultLowRun", "vaultMidWalk", "vaultMidStand", "vaultMidRun", "vaultHighWalk", "vaultHighStand", "vaultHighRun", "vaultKong", "vaultDive",
    "vaultWideWalk", "vaultWideRun", "climbOn", "wallUp", "ladderClimb", "flipBack", "flipFront", "flipSide"];

/// the kit's records and root tracks as src/game/moves.ts kitTable makes them
fn kit() -> (Vec<f32>, Vec<f32>) {
    let p = pack::pack();
    let (mut recs, mut roots) = (vec![-1.0f32; 35 * 22], Vec::new());
    for (k, n) in KIT.iter().enumerate() {
        let Some(at) = p.find(n) else { continue };
        let c = &p.clips[at];
        let num = |v: &serde_json::Value, d: f32| v.as_f64().map_or(d, |x| x as f32);
        let list = |v: &serde_json::Value, n: usize, d: f32| (0..n).map(|i| num(&v[i], d)).collect::<Vec<_>>();
        let kind = match c["kind"].as_str() { Some("leap") => 2.0, Some("act") => 1.0, _ => 0.0 };
        let mut r = vec![at as f32, num(&c["len"], 0.0), kind, num(&c["ob"]["h"], 0.0), num(&c["ob"]["z0"], 0.0), num(&c["ob"]["z1"], 0.0)];
        r.extend(list(&c["lv"], 4, 0.0));
        r.extend(list(&c["hands"]["L"], 2, -1.0));
        r.extend(list(&c["hands"]["R"], 2, -1.0));
        r.extend(list(&c["air"], 2, 0.0));
        r.extend([num(&c["drop"], 0.0), if num(&c["end"], 0.0) > 0.0 { 1.0 } else { 0.0 }]);
        r.extend(list(&c["foot"], 2, 0.0));
        r.push(num(&c["stride"], 0.0));
        r.push(if c["root"].is_array() { roots.len() as f32 } else { -1.0 });
        if let Some(a) = c["root"].as_array() { roots.extend(a.iter().map(|v| num(v, 0.0))); }
        recs[k * 22..k * 22 + 22].copy_from_slice(&r);
    }
    (recs, roots)
}

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }

fn main() {
    let only: Vec<f32> = std::env::args().skip(1).filter_map(|a| a.parse().ok()).collect();
    let trace = std::env::var("TRACE").is_ok();
    let (recs, roots) = kit();
    let face = 2.3f32;
    for (h, thick) in [(0.45f32, 0.2f32), (0.62, 0.2), (0.75, 0.2), (0.81, 0.2), (1.0, 0.2), (1.15, 3.0), (1.5, 0.2), (2.06, 0.2), (2.45, 0.2), (2.9, 3.0), (3.4, 3.0)] {
        if !only.is_empty() && only.iter().all(|o| (o - h).abs() > 0.01) { continue; }
        let mut g = Game::new();
        pack::pack().set_all(&mut g);
        g.set_kit(&recs, &roots);
        g.set_models(&vec![0.0; 19]);
        for k in 0..9u32 {
            g.chunk_begin(k + 1, (k % 3) as f64 * 500.0 - 500.0, (k / 3) as f64 * 500.0 - 500.0, true);
            g.chunk_heightfield(65, 65, 7.8125, -250.0, 250.0, &[0.0; 65 * 65]);
            // (RAIL=<its half depth, 0.31 both faces>: a guard rail there in its place, as accra-gen walls.rs barrier_prims makes one)
            if k == 4 && std::env::var("RAIL").is_ok() {
                let r = std::env::var("RAIL").ok().and_then(|v| v.parse().ok()).unwrap_or(0.31f32);
                // (SIDE: how far along it from a joint between two spans he comes to it)
                let side: f32 = std::env::var("SIDE").ok().and_then(|v| v.parse().ok()).unwrap_or(0.0);
                let p: Vec<f32> = (0..6).flat_map(|k| [7.0, k as f32 * 2.0 - 5.0 + side, -face - r, h - r, 1.0 - r, r, 0.0, 0.0, 203.0, 0.0, std::f32::consts::FRAC_PI_2, 0.0, 0.0, 0.0]).collect();
                g.chunk_prims(&p);
                g.chunk_end();
                continue;
            }
            // the wall across +z (east, north, up: north is -z), its face 2.3 m on
            if k == 4 {
                let (n0, n1) = (-face, -face - thick);
                let v: Vec<f32> = (0..8).flat_map(|c| [if c & 1 == 0 { -6.0 } else { 6.0 }, if c & 2 == 0 { n0 } else { n1 }, if c & 4 == 0 { -0.5 } else { h }]).collect();
                g.chunk_mesh(MESH_BUILDING, &v, &[0, 1, 5, 0, 5, 4, 3, 2, 6, 3, 6, 7, 4, 5, 7, 4, 7, 6, 1, 3, 7, 1, 7, 5, 2, 0, 4, 2, 4, 6]);
            }
            g.chunk_end();
        }
        g.player_spawn(0.0, 0.0, 0.0, std::f32::consts::PI);
        let (mut near, mut held, mut top, mut done) = ([9.0f32; 2], [[0.0f32; 4]; 2], 0.0f32, 0.0f32);
        for i in 0..(9.0 * 120.0) as usize {
            let t = i as f32 / 120.0;
            let f = g.camera_aim();
            let turn = |a: f32| (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
            input(&g, IN_LOOK_X, turn(std::f32::consts::FRAC_PI_2 - f[2].atan2(f[0])));
            input(&g, IN_LOOK_Y, -0.1 - f[1].clamp(-1.0, 1.0).asin());
            input(&g, IN_MOVE_Y, if t > 0.8 { 0.5 } else { 0.0 });
            let jump = (t - 1.2).abs() < 0.005;
            input(&g, IN_PRESSED, if jump { B_JUMP as f32 } else { 0.0 });
            input(&g, IN_HELD, if jump { B_JUMP as f32 } else { 0.0 });
            g.step(true);
            let j = g.hands_joints(g.player_char());
            let feet = j[13 * 3 + 1].min(j[16 * 3 + 1]);
            top = top.max(feet);
            if done == 0.0 && j[2] > face + 0.1 { done = t - 1.2; }
            if trace && t > 1.2 && i % 12 == 0 {
                println!("  {t:.1} s: hips {:.2} up {:.2} on; feet {feet:.2}; left wrist {:+.2} up {:+.2} in, right {:+.2} up {:+.2} in", j[1], j[2] - face, j[22] - h, j[23] - face, j[31] - h, j[32] - face);
            }
            for (s, b) in [7usize, 10].into_iter().enumerate() {
                let (y, z) = (j[b * 3 + 1] - h, j[b * 3 + 2] - face);
                let d = (y.powi(2) + (z - 0.04).powi(2)).sqrt();
                if d < near[s] { near[s] = d; held[s] = [t - 1.2, j[b * 3], y, z]; }
            }
        }
        println!("{h:.2} m, {thick:.1} deep: over after {done:.1} s, feet as high as {top:.2}; nearest the edge left {:.0} cm (at {:.1} s: {:+.2} aside {:+.2} up {:+.2} in), right {:.0} cm ({:.1} s: {:+.2} {:+.2} {:+.2})",
            near[0] * 100.0, held[0][0], held[0][1], held[0][2], held[0][3], near[1] * 100.0, held[1][0], held[1][1], held[1][2], held[1][3]);
    }
}
