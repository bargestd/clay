// What the hands do on foot (src/hands.rs), set up as the game worker does it, on flat ground: the phone, the fists, the bat, the guns, and somebody to try
// them on. Says what is wrong; with HANDS_OUT=<file> writes the joints of both for a sheet of figures. `cargo run --release --example hands [parts…]`
use accra_phys::layout::*;
use accra_phys::{hands as h, Game};
mod pack;

/// the main character's own joints (public/data/v1/npc/hero.json heads), which the game gives the physics as skeleton 2
const OWN: [f32; 54] = [0.0, 0.96195, 0.0, 0.0, 1.12505, -0.01119, 0.0, 1.23453, -0.03, 0.0, 1.50395, -0.01243, 0.0, 1.58594, 0.01856, 0.17745, 1.44233, -0.01895, 0.1997, 1.21579, -0.03955,
    0.21877, 0.92775, -0.00378, -0.17745, 1.44233, -0.01895, -0.1997, 1.21579, -0.03955, -0.21877, 0.92775, -0.00378, 0.07945, 0.95616, 0.00321, 0.08363, 0.51754, 0.01574, 0.08666, 0.10294,
    -0.02667, -0.07945, 0.95616, 0.00321, -0.08363, 0.51754, 0.01574, -0.08666, 0.10294, -0.02667, -0.21877, 0.92775, -0.00378];

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }

struct Me { g: Game, yaw: f32, pitch: f32, held: u32, press: u32, jump: bool, go: [f32; 2], said: Vec<[f32; 8]>, wrist: [[f32; 2]; 2], fast: [f32; 2], last: Vec<f32>, foe: i32, rows: Vec<(String, f32, Vec<f32>, Vec<f32>)> }
impl Me {
    /// the player at the origin looking along +z, somebody `far` off in front of them (0: nobody) facing them
    fn new(far: f64) -> Me { Me::with(far, 11) }
    fn with(far: f64, skel: u32) -> Me {
        let mut g = Game::new();
        pack::pack().set_all(&mut g);
        g.set_models(&vec![0.0; 19]);
        for k in 0..9u32 {
            let (cx, cz) = ((k % 3) as f64 * 500.0 - 500.0, (k / 3) as f64 * 500.0 - 500.0);
            g.chunk_begin(k + 1, cx, cz, true);
            g.chunk_heightfield(65, 65, 7.8125, -250.0, 250.0, &[0.0; 65 * 65]);
            g.chunk_end();
        }
        g.player_spawn(0.0, 0.0, 0.0, std::f32::consts::PI);
        let foe = if far > 0.0 { g.char_spawn(5, skel, 0.0, 0.0, far, 0.0) } else { -1 };
        let mut m = Me { g, yaw: std::f32::consts::FRAC_PI_2, pitch: -0.1, held: 0, press: 0, jump: false, go: [0.0; 2], said: Vec::new(), wrist: [[0.0; 2]; 2], fast: [0.0; 2], last: Vec::new(), foe, rows: Vec::new() };
        m.run(0.6);
        m.clear();
        m
    }
    fn clear(&mut self) { (self.wrist, self.fast, self.last) = ([[0.0; 2]; 2], [0.0; 2], Vec::new()); self.said.clear(); }
    fn step(&mut self) {
        let f = self.g.camera_aim();
        let turn = |a: f32| (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
        let g = &self.g;
        input(g, IN_LOOK_X, turn(self.yaw - f[2].atan2(f[0])));
        input(g, IN_LOOK_Y, self.pitch - f[1].clamp(-1.0, 1.0).asin());
        input(g, IN_MOVE_X, self.go[0]);
        input(g, IN_MOVE_Y, self.go[1]);
        input(g, IN_HELD, if self.jump { B_JUMP as f32 } else { 0.0 });
        input(g, IN_PRESSED, if self.jump { B_JUMP as f32 } else { 0.0 });
        input(g, IN_HANDS, (self.held | self.press) as f32);
        input(g, IN_HANDS_PRESSED, self.press as f32);
        self.g.step(true);
        (self.press, self.jump) = (0, false);
        let ev = unsafe { std::slice::from_raw_parts(self.g.ev_ptr(), self.g.ev_len()) }.to_vec();
        for e in ev.chunks_exact(EV_REC) { if e[0] == h::EV_HANDS { self.said.push(e.try_into().unwrap()); } }
        self.g.ev_clear();
        let j = self.g.hands_joints(self.g.player_char());
        if !self.last.is_empty() {
            for (k, b) in [7usize, 10].into_iter().enumerate() {
                let d = |i: usize| j[b * 3 + i] - self.last[b * 3 + i] - (j[i] - self.last[i]);
                self.fast[k] = self.fast[k].max((d(0).powi(2) + d(1).powi(2) + d(2).powi(2)).sqrt());
            }
        }
        self.last = j;
        let w = self.g.wrists();
        for j in 0..2 { for k in 0..2 { self.wrist[j][k] = self.wrist[j][k].max(w[j][k].abs()); } }
    }
    fn run(&mut self, s: f32) { for _ in 0..(s * 120.0).round() as usize { self.step(); } }
    /// a figure of the two of them kept for the sheet
    fn keep(&mut self, row: &str, t: f32) {
        let (a, b) = (self.g.hands_joints(self.g.player_char()), if self.foe >= 0 { self.g.hands_joints(self.foe) } else { Vec::new() });
        self.rows.push((row.into(), t, a, b));
    }
    /// run `s`, a figure every so often
    fn film(&mut self, row: &str, s: f32, n: usize) { for k in 0..n { self.keep(row, s * k as f32 / n as f32); self.run(s / n as f32); } }
    fn told(&self) -> String { format!("wrists bent/turned at most: left {:.0} {:.0}, right {:.0} {:.0}; a hand's fastest step {:.1} / {:.1} cm", self.wrist[0][0], self.wrist[0][1], self.wrist[1][0], self.wrist[1][1], self.fast[0] * 100.0, self.fast[1] * 100.0) }
    fn count(&self, what: f32) -> usize { self.said.iter().filter(|e| e[1] == what).count() }
}

fn main() {
    let only: Vec<String> = std::env::args().skip(1).collect();
    let on = |n: &str| only.is_empty() || only.iter().any(|o| o == n);
    let mut bad = 0;
    let mut rows = Vec::new();
    macro_rules! must { ($ok:expr, $($a:tt)*) => { if !$ok { bad += 1; print!("  WRONG: "); println!($($a)*); } } }
    if on("phone") {
        for (name, mode, side) in [("look R", 0, 0), ("look L", 0, 1), ("look both", 0, 2), ("held R", 1, 0), ("held L", 1, 1), ("held both", 1, 2), ("call R", 2, 0), ("call L", 2, 1)] {
            let mut m = Me::new(0.0);
            m.g.hands_take(1, mode, side);
            m.film(name, 0.8, 4);
            m.clear();
            m.film(name, 1.6, 2);
            if mode == 2 { m.press = h::H_HIT; m.run(1.0); }
            if side < 2 { m.press = h::H_HIT; m.film(name, 0.9, 5); } else { m.press = h::H_HIT; m.film(name, 0.6, 2); }
            println!("phone, {name}: tapped {}, {}", m.count(h::TAP), m.told());
            must!(m.count(h::TAP) == 1, "one press, one tap");
            // (its glass faces the eyes: where the head is against its middle)
            m.run(2.0);
            let j = m.g.hands_joints(m.g.player_char());
            let v = |k: usize| [j[k * 3], j[k * 3 + 1], j[k * 3 + 2]];
            let (p, x, y, head) = (v(18), v(19), v(20), v(4));
            let z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
            let d = [head[0] - p[0], head[1] + 0.1 - p[1], head[2] - p[2]];
            let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
            println!("  {:.2} m from the eyes, its glass {:.0} degrees off them, its top up by {:.2}", l, ((z[0] * d[0] + z[1] * d[1] + z[2] * d[2]) / l).clamp(-1.0, 1.0).acos().to_degrees(), y[1]);
            // walking with it
            m.go = [0.0, 1.0];
            m.clear();
            m.film(name, 1.0, 2);
            println!("  walking: {}", m.told());
            rows.append(&mut m.rows);
        }
    }
    if on("fists") {
        let mut m = Me::new(1.4);
        for k in 0..5 {
            m.clear();
            m.press = h::H_HIT;
            m.film(&format!("strike {k}"), 0.8, 8);
            println!("strike {k}: {} swings, {} blows; {}; their hurt {:?}", m.count(h::SWING), m.count(h::BLOW), m.told(), &m.g.hands_state()[4..8]);
            must!(m.count(h::BLOW) >= 1, "it lands");
        }
        rows.append(&mut m.rows);
        for k in 0..3 {
            let mut m = Me::new(1.4);
            for _ in 0..k { m.press = h::H_KICK; m.run(1.3); }
            m.clear();
            m.press = h::H_KICK;
            m.film(&format!("kick {k}"), 0.9, 9);
            println!("kick {k}: {} blows; {}", m.count(h::BLOW), m.told());
            rows.append(&mut m.rows);
        }
        let mut m = Me::new(0.0);
        m.held = h::H_GUARD;
        m.film("guard", 0.6, 3);
        for (n, go) in [("dodge back", [0.0, -1.0]), ("dodge left", [-1.0, 0.0]), ("dodge right", [1.0, 0.0]), ("duck", [0.0, 1.0])] {
            m.clear();
            m.go = go;
            m.jump = true;
            m.step();
            m.go = [0.0; 2];
            m.film(n, 0.9, 9);
            println!("{n}: {}", m.told());
        }
        for (n, go) in [("guard fwd", [0.0, 1.0]), ("guard back", [0.0, -1.0]), ("guard left", [-1.0, 0.0])] {
            m.clear();
            m.go = go;
            m.film(n, 1.2, 9);
            println!("{n}: {}", m.told());
        }
        rows.append(&mut m.rows);
    }
    if on("fight") {
        // somebody who fights back, the player standing: struck, then covering up
        for guard in [false, true] {
            let mut m = Me::new(1.6);
            m.g.hands_rile(m.foe);
            m.held = if guard { h::H_GUARD } else { 0 };
            let name = if guard { "struck, guard" } else { "struck" };
            m.film(name, 2.7, 9);
            m.run(9.0);
            let blocked = m.said.iter().filter(|e| e[1] == h::BLOW && e[6] > 0.5).count();
            println!("{name}: {} blows on the player, {blocked} blocked, hurt {:.2}", m.count(h::BLOW), m.g.hands_state()[4]);
            must!(m.count(h::BLOW) > 1, "they strike");
            rows.append(&mut m.rows);
        }
        // a child in front: nothing lands
        let mut m = Me::with(1.2, 8);
        for _ in 0..4 { m.press = h::H_HIT; m.run(0.8); }
        must!(m.count(h::BLOW) == 0, "a child was struck");
        // the bat till they fall
        for item in [2, 3] {
            let mut m = Me::new(1.5);
            m.g.hands_take(item, 0, 0);
            m.film(if item == 2 { "wood out" } else { "baton out" }, 0.9, 9);
            for k in 0..3 {
                m.clear();
                m.press = h::H_HIT;
                m.film(&format!("swing {item} {k}"), 0.9, 9);
                println!("swing {item} {k}: {} blows; {}; down {}", m.count(h::BLOW), m.told(), m.g.char_down(m.foe));
            }
            m.held = h::H_GUARD;
            m.film("club guard", 0.6, 3);
            m.held = 0;
            m.go = [0.0, 1.0];
            m.run(3.5);
            m.film("club walk", 0.8, 5);
            rows.append(&mut m.rows);
        }
    }
    if on("guns") {
        for item in [4u32, 5] {
            for part in ["miss", "hit", "young"] {
                let mut m = if part == "miss" { Me::new(0.0) } else { Me::with(7.0, if part == "young" { 8 } else { 11 }) };
                m.pitch = if part == "miss" { 0.05 } else { -0.06 };
                m.g.hands_take(item, 0, 0);
                if part == "miss" { m.film(&format!("gun {item} out"), 1.0, 9); } else { m.run(1.0); }
                m.clear();
                m.held = h::H_GUARD;
                if part == "miss" { m.film(&format!("gun {item} aim"), 0.9, 9); } else { m.run(0.9); }
                println!("gun {item}: aiming, {}", m.told());
                if part == "miss" {
                    for (n, pitch) in [("up", 0.45), ("down", -0.7)] { m.pitch = pitch; m.run(0.6); m.clear(); m.film(&format!("gun {item} {n}"), 0.3, 2); println!("  {n}: {}", m.told()); }
                    m.pitch = 0.0; m.run(0.5);
                    for (n, go) in [("fwd", [0.0, 1.0]), ("back", [0.0, -1.0]), ("left", [-1.0, 0.0])] { m.go = go; m.film(&format!("gun {item} {n}"), 0.9, 5); println!("  {n}: {}", m.told()); }
                    m.go = [0.0; 2];
                    m.run(0.4);
                }
                // (where the barrel points against where it is aimed)
                m.clear();
                m.press = h::H_HIT;
                m.film(&format!("gun {item} {part}"), 0.5, 5);
                let shot = m.said.iter().find(|e| e[1] == h::SHOT).copied();
                must!(shot.is_some(), "it fires");
                if let Some(s) = shot {
                    let l = (s[5] * s[5] + s[6] * s[6] + s[7] * s[7]).sqrt();
                    println!("  {part}: from {:.2} {:.2} {:.2}, {:.1} m along {:.3} {:.3} {:.3}; into {:?}", s[2], s[3], s[4], l, s[5] / l, s[6] / l, s[7] / l, m.said.iter().filter(|e| e[1] == h::INTO).map(|e| e[5]).collect::<Vec<_>>());
                }
                if part == "hit" { m.run(1.0); println!("  down: {}", m.g.char_down(m.foe)); must!(m.g.char_down(m.foe), "who is shot falls"); }
                if part == "young" { must!(!m.said.iter().any(|e| e[1] == h::INTO && e[5] == 2.0), "a child was shot"); }
                if part == "miss" {
                    m.clear();
                    m.held = h::H_HIT;
                    m.run(1.0);
                    println!("  held a second: {} shots", m.count(h::SHOT));
                    m.held = 0;
                    m.clear();
                    m.press = h::H_KICK;
                    m.film(&format!("gun {item} load"), if item == 4 { 1.8 } else { 2.5 }, 18);
                    println!("  loading: {}, rounds {}", m.told(), m.g.hands_state()[3]);
                    m.run(4.0);
                    m.film(&format!("gun {item} calm"), 0.3, 2);
                    m.go = [0.0, 1.0];
                    m.film(&format!("gun {item} calm"), 0.9, 4);
                }
                rows.append(&mut m.rows);
            }
        }
    }
    // into a wall: a bullet leaves its mark (0), a fist, a bat and a baton only their dust (4)
    if on("wall") {
        for (name, item) in [("fist", 0), ("wood", 2), ("baton", 3), ("handgun", 4), ("rifle", 5)] {
            let mut m = Me::new(0.0);
            m.g.pg_wall(0.0, 1.2, if item > 3 { 4.0 } else { 0.95 }, 3.0, 1.5, 0.1, std::f32::consts::FRAC_PI_2);
            if item > 0 { m.g.hands_take(item, 0, 0); m.run(1.5); }
            m.clear();
            for _ in 0..3 { m.press = h::H_HIT; m.run(0.9); }
            let into: Vec<f32> = m.said.iter().filter(|e| e[1] == h::INTO).map(|e| e[5]).collect();
            println!("a wall, {name}: into {into:?}");
            must!(!into.is_empty() && into.iter().all(|k| *k == if item > 3 { 0.0 } else { 4.0 }), "the wall says it was hit by something else");
        }
    }
    if on("holds") {
        // each hand on what it holds, on the main character's body and four others (how far off it is, the elbow over its shoulder and out from it: cm)
        // (loading: how high the left elbow rides over its shoulder, all the way through and till the hands part)
        for skel in [2u32, 10, 11, 5, 7] {
            for (name, item, takes) in [("handgun", 4, 1.7), ("rifle", 5, 2.4)] {
                let mut m = Me::new(0.0);
                if skel == 2 { m.g.set_skeleton(2, &OWN); }
                m.g.set_player_look(0, skel);
                m.g.hands_take(item, 0, 0);
                m.run(2.5);
                m.press = h::H_HIT;
                m.run(3.0);
                m.press = h::H_KICK;
                let mut up = Vec::new();
                for _ in 0..27 { m.run(takes / 17.0); up.push((m.g.hands_off()[0][1] * 100.0).round() as i32); }
                println!("body {skel}, {name} loaded, the left elbow over its shoulder: {up:?}");
                must!(up.iter().all(|u| *u < -5), "the left elbow is up while loading");
            }
        }
        for skel in [2u32, 10, 11, 5, 7] {
            for (name, item, held) in [("wood carried", 2, 0), ("wood guard", 2, h::H_GUARD), ("handgun aimed", 4, h::H_GUARD), ("rifle carried", 5, 0), ("rifle aimed", 5, h::H_GUARD)] {
                let mut m = Me::new(0.0);
                if skel == 2 { m.g.set_skeleton(2, &OWN); }
                m.g.set_player_look(0, skel);
                m.g.hands_take(item, 0, 0);
                m.run(2.5);
                m.held = held;
                m.run(1.5);
                m.clear();
                m.film(&format!("{name} {skel}"), 0.4, 2);
                let [l, r] = m.g.hands_off().map(|h| h.map(|x| (x * 100.0).round() as i32));
                println!("body {skel}, {name}: left {l:?}, right {r:?}; {}", m.told());
                must!(l[0] <= 2 && r[0] <= 2, "a hand is off what it holds");
                must!(item != 5 || held != 0 || l[1].max(r[1]) < -8, "the elbows are up while the rifle is only carried");
                rows.append(&mut m.rows);
            }
        }
    }
    // what holding something takes of a step of the physics, over holding nothing (asked for by name: `hands bench`)
    if std::env::args().any(|a| a == "bench") {
        let mut none = 0.0;
        for (name, item, mode, side, held) in [("nothing", 0, 0, 0, 0), ("nothing again", 0, 0, 0, 0), ("phone, looked at", 1, 0, 0, 0), ("phone, both hands", 1, 0, 2, 0), ("phone, at the ear", 1, 2, 0, 0), ("bat, guard", 2, 0, 0, h::H_GUARD),
            ("handgun, aimed", 4, 0, 0, h::H_GUARD), ("rifle, carried", 5, 0, 0, 0), ("rifle, aimed", 5, 0, 0, h::H_GUARD)] {
            let mut m = Me::new(0.0);
            m.g.set_skeleton(2, &OWN);
            m.g.set_player_look(0, 2);
            if item > 0 { m.g.hands_take(item, mode, side); }
            m.run(2.0);
            m.held = held;
            m.run(1.0);
            let best = (0..40).map(|_| { let t = std::time::Instant::now(); m.run(0.5); t.elapsed().as_secs_f64() * 1e6 / 60.0 }).fold(f64::MAX, f64::min);
            if name == "nothing" { none = best; }
            println!("step, {name}: {best:.1} us ({:+.1})", best - none);
        }
    }
    // the main character himself, as he is drawn, holding each thing: HANDS_DRAWN=<file> writes his joints for a picture of his own mesh
    if on("his") {
        let mut drawn = Vec::new();
        let phone = [("look R", 0, 0), ("look L", 0, 1), ("look both", 0, 2), ("held R", 1, 0), ("held both", 1, 2), ("ear R", 2, 0), ("ear L", 2, 1)].map(|(n, m, s)| (n, 1, m, s, 0, 0.0));
        let rest = [("tap", 1, 0, 0, h::H_HIT, 0.27), ("bat guard", 2, 0, 0, h::H_GUARD, 0.0), ("baton", 3, 0, 0, 0, 0.0), ("handgun aimed", 4, 0, 0, h::H_GUARD, 0.0), ("handgun load", 4, 0, 0, h::H_KICK, 0.5),
            ("rifle carried", 5, 0, 0, 0, 0.0), ("rifle aimed", 5, 0, 0, h::H_GUARD, 0.0), ("rifle load", 5, 0, 0, h::H_KICK, 0.72)];
        for (name, item, mode, side, held, at) in phone.into_iter().chain(rest) {
            let mut m = Me::new(0.0);
            m.g.set_skeleton(2, &OWN);
            m.g.set_player_look(0, 2);
            m.g.hands_take(item, mode, side);
            m.run(3.0);
            if at > 0.0 { if item > 3 { m.press = h::H_HIT; m.run(0.4); } m.press = held; } else { m.held = held; }
            m.run(if at > 0.0 { at } else { 1.2 });
            m.clear();
            m.run(0.05);
            println!("his {name}: off {:?}; {}", m.g.hands_off().map(|h| (h[0] * 100.0).round()), m.told());
            must!(m.wrist[0][0].max(m.wrist[1][0]) < if name.starts_with("ear") { 90.0 } else { 75.0 } && m.wrist[0][1].max(m.wrist[1][1]) < 100.0, "a wrist bent or turned further than it goes");
            drawn.push(serde_json::json!([name, m.g.hands_drawn()]));
        }
        if let Ok(p) = std::env::var("HANDS_DRAWN") { std::fs::write(&p, serde_json::to_string(&drawn).unwrap()).unwrap(); }
    }
    if let Ok(p) = std::env::var("HANDS_OUT") {
        std::fs::write(&p, serde_json::to_string(&rows.iter().map(|(n, t, a, b)| serde_json::json!([n, t, a, b])).collect::<Vec<_>>()).unwrap()).unwrap();
    }
    println!("{}", if bad == 0 { "all as it should be".into() } else { format!("{bad} WRONG") });
    std::process::exit((bad > 0) as i32);
}
