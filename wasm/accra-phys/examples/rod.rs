// Fishing with the rod (src/rod.rs), set up as the game worker does it, on a beach that falls 1 in 20 to six metres: the rod taken out, a short cast and a long
// one, one onto the sand, the bite that nobody strikes, the one struck, small and large fish played well and badly, landed, the line broken; from a canoe, flat and in the sea's own waves; and what
// is out of it on the way. `cargo run --release --example rod [parts…]`
use accra_phys::layout::*;
use accra_phys::rod;
use accra_phys::Game;
use accra_sea::craft_table as table;
#[allow(dead_code)]
#[path = "seacheck.rs"]
mod seacheck;

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }
fn json(p: &str) -> serde_json::Value { serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap() }
fn ground(x: f64) -> f64 { (-x / 20.0).clamp(-6.0, 6.0) }

fn game() -> Game {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let mut g = Game::new();
    let all: Vec<serde_json::Value> = ["clips.json", "clips.game.json"].iter().flat_map(|f| json(&format!("{root}{f}"))["clips"].as_array().unwrap().clone()).collect();
    g.set_anim(&std::fs::read(format!("{root}clips.bin")).unwrap(), &std::fs::read(format!("{root}clips.game.bin")).unwrap(), &[]);
    let at = |n: &str| all.iter().position(|x| x["name"] == n).map_or(-1, |i| i as i32);
    g.set_gaits(at("idle") as u32, at("walk") as u32, at("jog") as u32, at("run") as u32, at("runFast") as u32);
    g.set_rod_clips(&["rodIdle", "rodCast"].map(at));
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

struct Hand { sea: bool, yaw: f32, pitch: f32, held: u32, press: u32, ahead: f32, said: Vec<[f32; 8]>, low: f32, bent: f32, jump: f32, last: [f32; 3], wrist: [[f32; 2]; 2] }
impl Hand {
    fn new(yaw: f32) -> Hand { Hand { sea: false, yaw, pitch: -0.15, held: 0, press: 0, ahead: 0.0, said: Vec::new(), low: 9.0, bent: 0.0, jump: 0.0, last: [f32::NAN; 3], wrist: [[0.0; 2]; 2] } }
    fn step(&mut self, g: &mut Game) {
        let f = g.camera_aim();
        let turn = |a: f32| (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
        input(g, IN_LOOK_X, turn(self.yaw - f[2].atan2(f[0])));
        input(g, IN_LOOK_Y, self.pitch - f[1].clamp(-1.0, 1.0).asin());
        input(g, IN_MOVE_Y, self.ahead);
        input(g, IN_HELD, (self.held | self.press) as f32);
        input(g, IN_PRESSED, self.press as f32);
        if self.sea { let t = g.waters_here(&[])[0] as f64; seacheck::tell(g.water_sea(), t, t, accra_phys::water::sea::WAVES, 0.0); }
        g.step(true);
        self.press = 0;
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.to_vec();
        for e in ev.chunks_exact(EV_REC) { if e[0] == rod::EV_ROD { self.said.push(e.try_into().unwrap()); } }
        g.ev_clear();
        // ---- what must hold in every step with it in the hands
        let s = g.rod_state();
        if s[0] > 0.0 {
            let p = g.rod_pose();
            self.low = self.low.min(s[8] - ground(s[7] as f64).max(-0.1) as f32);
            self.bent = self.bent.max(p[7].hypot(p[8]));
            if self.last[0].is_finite() { self.jump = self.jump.max(((p[0] - self.last[0]).powi(2) + (p[1] - self.last[1]).powi(2) + (p[2] - self.last[2]).powi(2)).sqrt()); }
            self.last = [p[0], p[1], p[2]];
            let w = g.wrists();
            for j in 0..2 { for k in 0..2 { self.wrist[j][k] = self.wrist[j][k].max(w[j][k].abs()); } }
        }
    }
    fn run(&mut self, g: &mut Game, s: f32) { for _ in 0..(s * 120.0).round() as usize { self.step(g); } }
    /// until something is said, or so long
    fn until(&mut self, g: &mut Game, what: f32, s: f32) -> Option<[f32; 8]> {
        for _ in 0..(s * 120.0) as usize { let n = self.said.len(); self.step(g); if let Some(e) = self.said[n..].iter().find(|e| e[1] == what) { return Some(*e); } }
        None
    }
    fn cast(&mut self, g: &mut Game, s: f32) { self.press = B_CAST; self.held = B_CAST; self.run(g, s); self.held = 0; }
}

fn main() {
    let only: Vec<String> = std::env::args().skip(1).collect();
    let on = |n: &str| only.is_empty() || only.iter().any(|o| o == n);
    let mut bad = 0;
    macro_rules! must { ($ok:expr, $($a:tt)*) => { if !$ok { bad += 1; print!("  WRONG: "); println!($($a)*); } } }
    let shore = |x: f64| { let mut g = game(); g.player_spawn(x, ground(x).max(0.0), 0.0, std::f32::consts::FRAC_PI_2); let mut h = Hand::new(0.0); h.run(&mut g, 0.5); h.press = B_ROD; h.run(&mut g, 1.0); (g, h) };
    let told = |h: &Hand| println!("  the grip's fastest step {:.1} cm, the tip lowest {:.2} m over the ground, bent to {:.2} m; wrists bent / turned at most: left {:.0} {:.0}, right {:.0} {:.0}", h.jump * 100.0, h.low, h.bent,
        h.wrist[0][0], h.wrist[0][1], h.wrist[1][0], h.wrist[1][1]);
    if on("cast") {
        for s in [0.05, 0.6, 1.4] {
            let (mut g, mut h) = shore(-3.0);
            h.cast(&mut g, s);
            let e = h.until(&mut g, rod::ASKS, 9.0);
            println!("wound for {s} s: {}", e.map_or("no float on the water".into(), |e| format!("the float at {:.1} m, {:.2} m deep, {:.1} s later", e[2] + 3.0, e[5], 0.0)));
            must!(e.is_some_and(|e| e[2] > 1.0), "it is in the water");
            h.run(&mut g, 2.0);
            let st = g.rod_state();
            println!("  afloat at {:.2} {:.3} {:.2}, line out {:.1}", st[4], st[5], st[6], st[1]);
            must!(st[5].abs() < 0.02, "the float is at the water's face: {}", st[5]);
            // (reeled in with nothing on it)
            h.held = B_CAST; h.run(&mut g, 1.0); let a = g.rod_state(); h.run(&mut g, 1.0); let b = g.rod_state(); h.held = 0;
            let w = g.wrists();
            println!("  reeled: {:.2} m a second; the wrists then: left bent {:.0} turned {:.0}, right {:.0} {:.0}", a[1] - b[1], w[0][0], w[0][1], w[1][0], w[1][1]);
            told(&h);
            must!(h.low > 0.05, "the tip is in the ground");
        }
        let (mut g, mut h) = shore(-60.0);
        h.cast(&mut g, 0.4);
        must!(h.until(&mut g, rod::DRY, 6.0).is_some(), "on the sand it says so");
        h.run(&mut g, 9.0);
        println!("on the sand: line out {:.2} again", g.rod_state()[1]);
    }
    if on("fish") {
        // (kind, length, weight, the button's way: 0 held on, 1 let go when it pulls hard, 2 never)
        for (name, long, kg, way) in [("sardinella", 0.2, 0.08, 0), ("mullet", 0.43, 0.9, 0), ("mullet, with care", 0.43, 0.9, 1), ("jack", 0.7, 5.0, 1), ("jack, wound in hard", 0.7, 5.0, 0), ("barracuda", 1.1, 9.0, 1), ("jack, left alone", 0.7, 5.0, 2)] {
            let (mut g, mut h) = shore(-2.0);
            h.cast(&mut g, 1.0);
            if h.until(&mut g, rod::ASKS, 8.0).is_none() { must!(false, "{name}: it never asked"); continue; }
            g.rod_fish(3.0, long, kg, 1.5);
            let a = h.until(&mut g, rod::NIBBLES, 4.0).is_some();
            let b = h.until(&mut g, rod::TAKES, 4.0).is_some();
            h.run(&mut g, 0.4);
            h.press = B_CAST; h.held = if way == 0 { B_CAST } else { 0 };
            let c = h.until(&mut g, rod::HOOKED, 0.2).is_some();
            must!(a && b && c, "{name}: nibbles {a}, takes {b}, hooked {c}");
            let (mut most, mut t, mut end) = (0.0f32, 0.0f32, "still on");
            let mut far = 0.0f32;
            let n = h.said.len();
            while t < 100.0 {
                let s = g.rod_state();
                if way == 1 { h.held = if s[2] < 24.0 { B_CAST } else { 0 }; }
                h.step(&mut g);
                t += 1.0 / 120.0;
                let s = g.rod_state();
                most = most.max(s[2]); far = far.max(s[1]);
                if s[3] >= 0.0 { must!(s[4] > -1.0 || s[0] >= 9.0, "{name}: the fish is on the sand at {}", s[4]); if s[4] <= -1.0 && s[0] < 9.0 { break; } }
                if let Some(e) = h.said[n..].iter().find(|e| [rod::LANDED, rod::BROKE, rod::LOST].contains(&e[1])) { end = if e[1] == rod::LANDED { "landed" } else if e[1] == rod::BROKE { "the line broke" } else { "it got off" }; break; }
            }
            println!("{name} ({kg} kg): {end} after {t:.1} s, the pull at most {most:.0} N, the line at most {far:.1} m");
            told(&h);
            if end == "landed" { h.held = 0; h.run(&mut g, 1.5); let p = g.rod_state(); println!("  held up: its mouth {:.2} m over the ground, {:.2} m from the tip", p[5] - ground(p[4] as f64).max(0.0) as f32, ((p[4] - p[7]).powi(2) + (p[5] - p[8]).powi(2) + (p[6] - p[9]).powi(2)).sqrt());
                h.press = B_CAST; h.run(&mut g, 0.3); must!(h.said.iter().any(|e| e[1] == rod::KEPT), "it is kept"); }
        }
        let (mut g, mut h) = shore(-2.0);
        h.cast(&mut g, 1.0);
        h.until(&mut g, rod::ASKS, 8.0);
        g.rod_fish(3.0, 0.4, 1.0, 1.0);
        let gone = h.until(&mut g, rod::LOST, 8.0);
        println!("nobody struck: {:?}", gone.map(|e| e[5]));
        must!(gone.is_some_and(|e| e[5] == 2.0), "it is gone, too late");
        must!(h.until(&mut g, rod::ASKS, 6.0).is_some(), "and the next is asked for");
    }
    if on("walk") {
        let (mut g, mut h) = shore(-30.0);
        h.yaw = std::f32::consts::PI;
        h.ahead = 1.0; h.run(&mut g, 4.0);
        println!("walked with it: {:?}", &g.rod_pose()[..7]);
        told(&h);
        h.ahead = 0.0; h.press = B_ROD; h.run(&mut g, 1.0);
        must!(g.rod_state()[0] == 0.0, "it is put away");
        h.press = B_ROD; h.yaw = 0.0; h.run(&mut g, 0.5); h.ahead = 1.0; h.run(&mut g, 60.0); println!("  (at {:.1})", g.person(g.player()).unwrap().pos.x); h.run(&mut g, 25.0);
        println!("walked into the sea with it: {}", if g.rod_state()[0] == 0.0 { "put away" } else { "still out" });
        must!(g.rod_state()[0] == 0.0, "nobody swims with it");
    }
    if on("canoe") {
        for kind in [table::CANOE_SMALL, table::CANOE_LARGE, table::FISHING_BOAT, table::JET] {
            let mut g = game();
            g.player_spawn(80.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
            must!(g.craft_put(kind, 0, 80.0, 0.0, 0.0, 0.0, true) >= 0, "she is there");
            let mut h = Hand::new(0.0);
            h.run(&mut g, 2.0);
            h.press = B_ROD; h.run(&mut g, 1.2);
            // (from her wheel they walk out to her after deck first)
            if kind == table::FISHING_BOAT {
                must!(g.rod_state()[0] == 0.0, "not in her wheelhouse");
                let mut t = 1.2;
                while g.rod_state()[0] == 0.0 && t < 12.0 { h.step(&mut g); t += 1.0 / 120.0; }
                let s = g.sailor_now().unwrap();
                println!("out on her deck after {t:.1} s, at {:.2} ahead, {:.2} right", s.feet.x, s.feet.z);
                must!(s.feet.x < -1.2 && g.craft_doing() == 4, "they are not on her after deck");
                h.run(&mut g, 1.0);
            }
            let out = g.rod_state()[0] > 0.0;
            print!("in craft {kind}: {}", if out { "out" } else { "not to be had" });
            must!(out == (kind != table::JET), "it is not as it should be");
            if out {
                h.cast(&mut g, 0.8);
                let e = h.until(&mut g, rod::ASKS, 9.0);
                println!("; the float {}", e.map_or("nowhere".into(), |e| format!("{:.1} m off", (e[2] - 80.0).hypot(e[4]))));
                must!(e.is_some(), "it floats");
                told(&h);
                // (put ashore with the line out: it does not hang on to where they were)
                g.player_spawn(-3.0, ground(-3.0).max(0.0), 40.0, std::f32::consts::FRAC_PI_2);
                h.last = [f32::NAN; 3]; h.run(&mut g, 0.1);
                let s = g.rod_state();
                must!(s[0] == 0.0, "put away, not {} with {:.1} m out", s[0], s[1]);
                h.press = B_ROD; h.run(&mut g, 1.0);
                must!(g.rod_state()[0] == 1.0 && g.rod_state()[1] < 2.0, "and out again, its line in");
            } else { println!(); }
        }
        // (her wheel's own keys take them off that way, and the rod's again)
        for keys in [true, false] {
            let mut g = game();
            g.player_spawn(80.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
            g.craft_put(table::FISHING_BOAT, 0, 80.0, 0.0, 0.0, 0.0, true);
            let mut h = Hand::new(0.0);
            h.run(&mut g, 2.0);
            h.press = B_ROD; h.run(&mut g, 0.6);
            if keys { h.ahead = 1.0; } else { h.press = B_ROD; }
            h.run(&mut g, 0.3); h.ahead = 0.0; h.run(&mut g, 6.0);
            must!(g.rod_state()[0] == 0.0, "it came out all the same");
        }
    }
    // ---- five minutes with it in each craft in waves of about a metre, from four ways she may lie: does it stay in the hands, and she where she was?
    // (not at anchor they drifted 60 m in two minutes, and the small canoe was filled and over in 79 s)
    if on("waves") {
        let mut over = 0;
        for (kind, start) in [table::CANOE_SMALL, table::CANOE_LARGE, table::CANOE_LARGEST, table::FISHING_BOAT].into_iter().flat_map(|k| (0..4).map(move |s| (k, s))) {
            let mut g = game();
            let s = g.water_sea();
            seacheck::noises(s);
            s.shore.floats(-1000.0, -1000.0, 8.0, 250, &(0..250 * 250).map(|q| 1000.0 - ((q % 250) as f32 + 0.5) * 8.0).collect::<Vec<_>>());
            s.calm.floats(-1000.0, -1000.0, 8.0, 250, &vec![0.0; 250 * 250]);
            let mut h = Hand::new(0.0);
            h.sea = true;
            g.player_spawn(60.0, 0.5, 0.0, std::f32::consts::FRAC_PI_2);
            h.run(&mut g, 0.1);
            let slot = g.craft_put(kind, 0, 60.0, 0.0, 0.0, start as f32 * std::f32::consts::FRAC_PI_2 + 0.35, true);
            h.run(&mut g, 2.0);
            h.press = B_ROD; h.run(&mut g, 1.2);
            // (out of the fishing boat's wheelhouse first)
            for _ in 0..1200 { if g.rod_state()[0] > 0.0 { break; } h.step(&mut g); }
            let mut t = 0.0;
            while t < 300.0 && g.rod_state()[0] > 0.0 { h.step(&mut g); t += 1.0 / 120.0; }
            let at = g.person(g.player()).unwrap().pos;
            g.vehicle_pos(slot);
            println!("craft {kind}, lying {:.0}: {} after {t:.0} s; the craft at {:.1} {:.1} {:.1}, theirs {:?}, they {:.1} {:.1} {:.1}", start as f32 * 90.0 + 20.0, if g.rod_state()[0] > 0.0 { "still fishing" } else { "PUT AWAY" },
                g.scratch(0), g.scratch(1), g.scratch(2), g.craft_doing(), at.x, at.y, at.z);
            must!(t > 150.0, "it is out of their hands");
            over += (g.rod_state()[0] == 0.0) as u32;
            must!((g.scratch(0) - 60.0).hypot(g.scratch(2)) < 20.0, "she drifts");
        }
        // (breakers are breakers: the small canoe may be had over once)
        must!(over < 2, "{over} of 16 were had over");
    }
    println!("{}", if bad == 0 { "all right".to_string() } else { format!("{bad} wrong") });
    std::process::exit((bad > 0) as i32);
}
