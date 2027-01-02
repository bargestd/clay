// Taken to do something at a place (src/errand.rs), on a jetty laid out as the one at the hero's house: a deck 2.6 m up, a platform each side with a stair down to a landing, a boat by
// one and a jet ski by the other, a low head with rails. Every choice from every place one may be asked at: on the deck, at the head, on a landing. And given up on the way, the body as it
// sits down and gets up, the rod cast from there and a fish brought up. `cargo run --release --example errand [parts…]`
use accra_phys::anim::*;
use accra_phys::errand as er;
use accra_phys::layout::*;
use accra_phys::{rod, Game};
use accra_sea::craft_table as table;
use rapier3d::math::{Rotation, Vector};
use std::f32::consts::{FRAC_PI_2, PI};

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }
fn json(p: &str) -> serde_json::Value { serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap() }
fn ground(x: f64) -> f64 { (-x / 20.0).clamp(-6.0, 6.0) }
const WET: [&str; 12] = ["swimCrawl", "swimBreast", "swimUnder", "tread", "standUnder", "floatIdle", "holdSide", "climbOut", "wade", "diveIn", "diveRun", "jumpIn"];
const TOP: f64 = 2.6;
const LOW: f64 = 0.75;

fn game() -> Game {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let mut g = Game::new();
    let all: Vec<serde_json::Value> = ["clips.json", "clips.game.json"].iter().flat_map(|f| json(&format!("{root}{f}"))["clips"].as_array().unwrap().clone()).collect();
    g.set_anim(&std::fs::read(format!("{root}clips.bin")).unwrap(), &std::fs::read(format!("{root}clips.game.bin")).unwrap(), &[]);
    let at = |n: &str| all.iter().position(|x| x["name"] == n).map_or(-1, |i| i as i32);
    let line = |n: &str| all.iter().find(|x| x["name"] == n).and_then(|x| x["line"].as_f64()).unwrap_or(-1.0) as f32;
    g.set_gaits(at("idle") as u32, at("walk") as u32, at("jog") as u32, at("run") as u32, at("runFast") as u32);
    g.set_water_clips(&WET.map(at), &WET.map(line));
    g.set_rod_clips(&["rodIdle", "rodCast"].map(at));
    g.set_sit_clip(at(&std::env::var("SIT").unwrap_or("sitArmsBack".into())));
    let vj = json(&format!("{root}vehicles.json"));
    g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
    let h: Vec<f32> = json(&format!("{root}hero.json"))["heads"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect();
    let s = json(&format!("{root}people.json"))["skeletons"].as_u64().unwrap() as u32;
    g.set_skeleton(s, &h);
    g.set_player_look(0, s);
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
    // ---- the jetty, out along +x: from, to (x), from, to (z), its top, how thick
    let mut b = |x0: f64, x1: f64, z0: f64, z1: f64, top: f64, thick: f64| g.pg_wall((x0 + x1) / 2.0, top - thick / 2.0, (z0 + z1) / 2.0, ((x1 - x0) / 2.0) as f32, (thick / 2.0) as f32, ((z1 - z0) / 2.0) as f32, FRAC_PI_2);
    b(-5.0, 58.0, -1.1, 1.1, TOP, 0.25);
    b(58.0, 65.0, -3.0, 3.0, TOP, 0.25);
    for (s, end) in [(1.0, 57.97), (-1.0, 52.47)] {
        let mut c = |x0: f64, x1: f64, z0: f64, z1: f64, top: f64, thick: f64| b(x0, x1, (z0 * s).min(z1 * s), (z0 * s).max(z1 * s), top, thick);
        c(39.5, 43.2, 1.1, 3.3, TOP, 0.25);
        for k in 1..10 { let x = 43.2 + (k - 1) as f64 * 0.3077; c(x, x + 0.31, 1.57, 2.95, TOP - k as f64 * 0.185, 0.1); }
        c(45.97, end, 1.52, 3.3, LOW, 0.2);
        // (the rails: shut but for the platform, and from 54.1 to the head)
        c(-5.0, 39.39, 1.24, 1.3, TOP + 1.0, 1.0);
        c(43.07, 54.1, 1.24, 1.3, TOP + 1.0, 1.0);
        c(58.0, 65.0, 3.14, 3.2, TOP + 1.0, 1.0);
        c(58.0, 58.06, 1.3, 3.2, TOP + 1.0, 1.0);
    }
    b(65.1, 65.2, -3.2, 3.2, TOP + 1.0, 1.0);
    g.set_crafts(&[1.0, table::FISHING_BOAT as f64, 0.0, 51.97, 0.0, 5.33, FRAC_PI_2 as f64, 1.0, 2.0, table::JET as f64, 0.0, 49.35, 0.0, -4.26, FRAC_PI_2 as f64, 1.0]);
    g
}
/// the points to walk by: the shore's end, the turning, each platform, each stair's foot, each craft's place; where one sits; where one dives
const WAY: [f64; 40] = [
    -4.0, TOP, 0.0, -1.0, /* 1 */ 41.3, TOP, 0.0, 0.0, /* 2 */ 41.3, TOP, 2.26, 1.0, /* 3 */ 46.5, LOW, 2.26, 2.0, /* 4 */ 51.97, LOW, 2.7, 3.0,
    /* 5 */ 41.3, TOP, -2.26, 1.0, /* 6 */ 46.5, LOW, -2.26, 5.0, /* 7 */ 49.35, LOW, -2.7, 6.0, /* 8 */ 56.1, TOP, 0.0, 1.0, /* 9 */ 56.1, TOP, -0.76, 8.0];
const LEFT: f32 = PI;

struct Keys { ahead: f32, held: u32, press: u32, said: Vec<[f32; 8]>, t: f32 }
impl Keys {
    fn step(&mut self, g: &mut Game) {
        input(g, IN_LOOK_X, 0.0); input(g, IN_LOOK_Y, 0.0); input(g, IN_MOVE_Y, self.ahead);
        input(g, IN_HELD, (self.held | self.press) as f32); input(g, IN_PRESSED, self.press as f32);
        g.step(true);
        self.press = 0; self.t += accra_phys::world::DT;
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.to_vec();
        for e in ev.chunks_exact(EV_REC) { if e[0] == er::EV_ERRAND || e[0] == rod::EV_ROD { self.said.push(e.try_into().unwrap()); } }
        g.ev_clear();
    }
    fn run(&mut self, g: &mut Game, s: f32) { for _ in 0..(s * 120.0) as usize { self.step(g); } }
    fn until(&mut self, g: &mut Game, s: f32, f: impl Fn(&Game, &Keys) -> bool) -> bool { for _ in 0..(s * 120.0) as usize { self.step(g); if f(g, self) { return true; } } false }
    fn told(&self, what: f32) -> bool { self.said.iter().any(|e| e[0] == er::EV_ERRAND && e[1] == what) }
}
fn joint(g: &Game, b: usize) -> Vector { let c = g.person(g.player()).unwrap(); c.root + Rotation::from_rotation_y(c.yaw) * c.pose.pos[b] }
fn there(at: [f64; 3], heading: f32) -> (Game, Keys) {
    let mut g = game();
    g.player_spawn(at[0], at[1], at[2], heading);
    let mut k = Keys { ahead: 0.0, held: 0, press: 0, said: vec![], t: 0.0 };
    k.run(&mut g, 0.6);
    (g, k)
}

fn main() {
    let only: Vec<String> = std::env::args().skip(1).collect();
    let on = |n: &str| only.is_empty() || only.iter().any(|o| o == n);
    let mut bad = 0;
    macro_rules! must { ($ok:expr, $($a:tt)*) => { if !$ok { bad += 1; print!("  WRONG: "); println!($($a)*); } } }
    let from = [("the shore's end", [-3.0, TOP, 0.3]), ("halfway", [25.0, TOP, -0.4]), ("the head", [62.0, TOP, 1.5]), ("the boat's landing", [55.0, LOW, 2.3]), ("the ski's landing", [51.5, LOW, -2.4])];
    if on("ways") {
        for (name, at) in from {
            for (what, to, act, h, kind) in [("dive", 9, er::DIVE, LEFT, -1), ("boat", 4, er::CRAFT, 0.0, table::FISHING_BOAT as i32), ("jet ski", 7, er::CRAFT, LEFT, table::JET as i32), ("sit", 9, er::SIT, LEFT, -1), ("fish", 9, er::FISH, LEFT, -1)] {
                let (mut g, mut k) = there(at, FRAC_PI_2);
                must!(g.errand_go(&WAY, to, act, h, kind), "{what} from {name}: not taken");
                let t0 = k.t;
                let done = k.until(&mut g, 60.0, |_, k| k.told(er::DONE) || k.told(er::GIVEN_UP));
                let t1 = k.t - t0;
                let c = g.person(g.player()).unwrap().pos;
                must!(done && !k.told(er::GIVEN_UP), "{what} from {name}: given up after {t1:.1} s at {:.2} {:.2} {:.2}", c.x, c.y, c.z);
                // and what comes of it: in the water, aboard, seated
                let ok = match act {
                    er::DIVE => k.until(&mut g, 6.0, |g, _| g.swim_state().first().is_some_and(|d| matches!(*d as i32, 1 | 2))),
                    er::CRAFT => k.until(&mut g, 14.0, |g, _| matches!(g.craft_doing(), 3 | 4)),
                    er::SIT => g.errand_doing() == 3,
                    _ => k.until(&mut g, 4.0, |g, _| g.rod_state()[0] > 0.0) && g.errand_doing() == 3,
                };
                println!("  {what} from {name}: there in {t1:.1} s, done {:.1} s after{}", k.t - t0 - t1, if ok { "" } else { "  NOT" });
                must!(ok, "{what} from {name}: nothing came of it: swims {:?} craft {} errand {} rod {:?}", g.swim_state(), g.craft_doing(), g.errand_doing(), g.rod_state()[0]);
            }
        }
    }
    if on("leave") {
        // a direction held as it was chosen says nothing; let go and pressed again it ends it
        let (mut g, mut k) = there([25.0, TOP, 0.0], FRAC_PI_2);
        k.ahead = 1.0; k.run(&mut g, 0.3);
        must!(g.errand_go(&WAY, 4, er::CRAFT, 0.0, 8), "not taken");
        k.run(&mut g, 1.5); must!(g.errand_doing() == 1, "ended by the key that was down already");
        k.ahead = 0.0; k.run(&mut g, 1.0); must!(g.errand_doing() == 1, "ended by letting go");
        k.ahead = 1.0; k.run(&mut g, 0.1); must!(g.errand_doing() == 0 && k.told(er::GIVEN_UP), "goes on over a direction pressed");
        // no boat there: it says so
        let (mut g, mut k) = there([45.0, TOP, 0.0], FRAC_PI_2);
        g.set_crafts(&[]);
        g.errand_go(&WAY, 4, er::CRAFT, 0.0, 8);
        must!(k.until(&mut g, 40.0, |_, k| k.told(er::GIVEN_UP)) , "a boat that is not there is boarded");
        // put somewhere else on the way there, and as they sit: both are said to be over
        for sits in [false, true] {
            let (mut g, mut k) = there([52.0, TOP, 0.2], FRAC_PI_2);
            g.errand_go(&WAY, 9, er::FISH, LEFT, -1);
            if sits { k.until(&mut g, 30.0, |g, _| g.errand_doing() == 3); k.run(&mut g, 0.6); } else { k.run(&mut g, 1.0); }
            k.said.clear(); g.player_spawn(10.0, TOP, 0.0, 0.0); k.run(&mut g, 1.0);
            must!(k.told(if sits { er::UP } else { er::GIVEN_UP }) && g.errand_doing() == 0 && g.rod_state()[0] == 0.0, "put elsewhere (sitting: {sits}) and not told: {:?}", k.said);
        }
        println!("  given up by a direction pressed anew, and where the boat is gone");
    }
    if on("aboard") {
        // her rod, asked for so long after the boat is reached (as they climb over her rail too, and once they stand on her)
        // (the landing on her left as here, and on her right as at the hero's dock)
        for turned in [1.0f64, -1.0] { for after in [0.1f32, 1.0, 2.0, 3.5, 8.0] {
            let (mut g, mut k) = there([52.0, TOP, 0.2], FRAC_PI_2);
            g.set_crafts(&[1.0, table::FISHING_BOAT as f64, 0.0, 51.97, 0.0, 5.33, turned * FRAC_PI_2 as f64, 1.0]);
            g.errand_go(&WAY, 4, er::CRAFT, 0.0, table::FISHING_BOAT as i32);
            k.until(&mut g, 40.0, |_, k| k.told(er::DONE)); k.run(&mut g, after);
            let s0 = g.sailor_now().map(|s| (s.doing, s.feet)); k.press = B_ROD;
            let out = k.until(&mut g, 14.0, |g, _| g.rod_state()[0] > 0.0);
            println!("  {after} s after: {s0:?}, rod {out}, now {:?}", g.sailor_now().map(|s| (s.doing, s.feet)));
            must!(out, "{after} s after the boat is reached her rod does not come out");
            must!(g.sailor_now().is_some_and(|s| s.feet.x < -1.0), "the rod is out beside her wheelhouse, and goes through it");
            // made fast, she stays by the landing with the rod out; her engine asked for something, she goes
            let boat = |g: &Game| { let s = g.sailor_now().unwrap(); let p = g.hull_at(s.slot as i32); ((p.x - 51.97).hypot(p.z - 5.33), g.hull_turn(s.slot as i32) * Vector::X) };
            k.run(&mut g, 15.0); let (off, bow) = boat(&g);
            must!(off < 0.4 && (bow.x.abs() - 1.0).abs() < 0.01, "she lies {off:.2} m from her berth, her bow {bow:?}");
        } }
    }
    if on("sit") {
        let (mut g, mut k) = there([52.0, TOP, 0.2], FRAC_PI_2);
        g.errand_go(&WAY, 9, er::SIT, LEFT, -1);
        k.until(&mut g, 20.0, |g, _| g.errand_doing() == 2);
        // every step down and up again: no joint jumps, no foot or shin through the deck, the hips not under it
        let names = ["hips", "head", "left foot", "right foot", "left knee", "right knee", "left hand", "right hand"];
        let bones = [HIPS, HEAD, FOOT_L, FOOT_R, SHIN_L, SHIN_R, HAND_L, HAND_R];
        let look = |g: &mut Game, k: &mut Keys, what: &str, s: f32, end: u32| {
            let mut was: Option<Vec<Vector>> = None;
            let (mut jump, mut into) = ((0.0f32, 0, 0.0), (0.0f32, 0, 0.0));
            let mut t = 0.0;
            while t < s && g.errand_doing() != end {
                let p: Vec<_> = bones.iter().map(|b| joint(g, *b)).collect();
                if let Some(w) = &was { for i in 0..p.len() { let d = (p[i] - w[i]).length(); if d > jump.0 { jump = (d, i, t); } } }
                // (over the deck is z > -1.1: an ankle 7 cm over it, a knee or a hand 4)
                for i in 2..8 { let need = if i < 4 { 0.07 } else { 0.04 }; let d = (TOP as f32 + need - p[i].y).min(p[i].z + 1.1); if d > into.0 { into = (d, i, t); } }
                if std::env::var("DBG").is_ok() && t < 0.35 { println!("   {t:.3} hips {:.3?} knee {:.3?} foot {:.3?}", p[0].to_array(), p[4].to_array(), p[2].to_array()); }
                was = Some(p); k.step(g); t += accra_phys::world::DT;
            }
            println!("  {what}: {t:.2} s; a joint goes at most {:.0} mm a step ({} at {:.2} s); into the deck by {:.0} mm ({} at {:.2} s)", jump.0 * 1000.0, names[jump.1], jump.2, into.0 * 1000.0, names[into.1], into.2);
            (jump.0, into.0)
        };
        let (j, i) = look(&mut g, &mut k, "down", 5.0, 3);
        must!(j < 0.05 && i < 0.03, "sitting down");
        k.run(&mut g, 2.0);
        for (n, b) in names.iter().zip(bones) { let p = joint(&g, b); print!(" {n} out {:+.2} up {:+.2};", -1.1 - p.z, p.y - TOP as f32); }
        println!();
        let h = joint(&g, HIPS);
        must!((h.y - TOP as f32 - 0.1).abs() < 0.06 && joint(&g, FOOT_L).y < TOP as f32 - 0.2 && joint(&g, FOOT_L).z < -1.15, "they do not sit with their legs over it");
        k.ahead = 1.0; k.step(&mut g); k.ahead = 0.0;
        let (j, i) = look(&mut g, &mut k, "up", 5.0, 0);
        must!(j < 0.05 && i < 0.03 && g.errand_doing() == 0, "getting up");
        k.run(&mut g, 0.5);
        let c = g.person(g.player()).unwrap().pos;
        must!((c.y - TOP as f32).abs() < 0.05 && c.z > -1.1, "not on the jetty after it: {c:?}");
        k.ahead = 1.0; k.run(&mut g, 1.0);
        must!((g.person(g.player()).unwrap().pos - c).length() > 1.0, "does not walk off after it");
    }
    if on("seats") {
        // from wherever, at whatever pace and step of the walk: the hips at the same height over the boards and as far in from their edge, the feet hanging clear of them
        let mut list = vec![];
        for i in 0..64 {
            let (x, z, y) = match i % 4 { 0 => (-3.0 + i as f64 * 0.9, 0.4, TOP), 1 => (56.1 + (i as f64 * 0.37).sin() * 1.4, (i as f64 * 0.7).cos() * 0.9, TOP), 2 => (48.0 + i as f64 * 0.1, 2.3, LOW), _ => (60.0 + i as f64 * 0.05, 2.0, TOP) };
            let (mut g, mut k) = there([x, y, z], i as f32 * 0.7);
            k.run(&mut g, i as f32 * 0.013);
            g.errand_go(&WAY, 9, if i % 3 == 0 { er::SIT } else { er::FISH }, LEFT, -1);
            let sat = k.until(&mut g, 60.0, |g, _| g.errand_doing() == 3); k.run(&mut g, 2.0);
            let (h, f) = (joint(&g, HIPS), [joint(&g, FOOT_L), joint(&g, FOOT_R)]);
            must!(sat, "start {i}: does not sit");
            list.push((h.y - TOP as f32, h.z + 1.1, f[0].y.max(f[1].y) - TOP as f32, i));
        }
        let (lo, hi) = (list.iter().map(|l| l.0).fold(9.0f32, f32::min), list.iter().map(|l| l.0).fold(-9.0f32, f32::max));
        let (a, b) = (list.iter().map(|l| l.1).fold(9.0f32, f32::min), list.iter().map(|l| l.1).fold(-9.0f32, f32::max));
        println!("  {} seats: hips {lo:.3} to {hi:.3} m over the boards, {a:.3} to {b:.3} m in from the edge", list.len());
        must!(hi - lo < 0.03 && lo > 0.07 && b - a < 0.05, "not the same seat: {:?}", list.iter().filter(|l| (l.0 - hi).abs() > 0.03 || (l.1 - b).abs() > 0.05).take(8).collect::<Vec<_>>());
    }
    if on("fish") {
        let mut up = 0;
        for (wait, long, kg) in [(0.0f32, 0.22f32, 0.15f32), (0.0, 0.6, 2.6), (0.4, 0.6, 2.6), (1.1, 0.6, 2.6), (1.7, 0.6, 2.6)] {
            let (mut g, mut k) = there([52.0, TOP, 0.2], FRAC_PI_2);
            g.errand_go(&WAY, 9, er::FISH, LEFT, -1);
            must!(k.until(&mut g, 25.0, |g, _| g.errand_doing() == 3 && g.rod_state()[0] > 0.0), "no rod");
            k.run(&mut g, 1.2 + wait);
            k.press = B_CAST; k.held = B_CAST; k.run(&mut g, 0.7); k.held = 0;
            let asked = k.until(&mut g, 9.0, |_, k| k.said.iter().any(|e| e[0] == rod::EV_ROD && e[1] == rod::ASKS));
            let s = g.rod_state();
            must!(asked, "cast from the jetty it does not lie on the water: {s:?}");
            if !asked { continue; }
            println!("  the float {:.1} m out, the tip {:.1} m over the water", -(s[6] + 1.1), s[8]);
            g.rod_fish(3.0, long, kg, 1.0);
            must!(k.until(&mut g, 8.0, |_, k| k.said.iter().any(|e| e[0] == rod::EV_ROD && e[1] == rod::TAKES)), "nothing takes");
            k.press = B_CAST; k.run(&mut g, 0.3);
            // (played: reeled while the line bears it)
            let t0 = k.t;
            let mut lost = false;
            let got = (0..120 * 90).any(|_| { let s = g.rod_state(); if std::env::var("DBG").is_ok() && (k.t * 120.0) as i32 % 30 == 0 { println!("    {:.2} doing {} out {:.1} pull {:.1} left {:.2} at {:.1} {:.1} {:.1} tip {:.1} {:.1} {:.1}", k.t - t0, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9]); } k.held = if s[2] < 24.0 { B_CAST } else { 0 }; k.step(&mut g); k.said.iter().any(|e| e[0] == rod::EV_ROD && e[1] == rod::LANDED) || { lost |= k.said.iter().any(|e| e[0] == rod::EV_ROD && [rod::BROKE, rod::LOST].contains(&e[1])); lost } }) && !lost;
            k.held = 0;
            let end = k.said.iter().rev().find(|e| e[0] == rod::EV_ROD && [rod::LANDED, rod::BROKE, rod::LOST].contains(&e[1])).map_or("still on", |e| if e[1] == rod::LANDED { "up" } else if e[1] == rod::BROKE { "the line broke" } else { "it got off" });
            println!("  {kg} kg: {end} after {:.1} s", k.t - t0);
            up += got as u32;
            if !got { continue; }
            k.run(&mut g, 1.0); k.press = B_CAST; k.run(&mut g, 0.5);
            // F: the rod away, and up
            k.press = B_USE; k.step(&mut g);
            must!(k.until(&mut g, 8.0, |g, _| g.errand_doing() == 0 && g.rod_state()[0] == 0.0), "does not get up from it: {} {:?}", g.errand_doing(), g.rod_state()[0]);
        }
        must!(up >= 3, "only {up} of 5 fish brought up from there");
    }
    println!("{}", if bad == 0 { "all right".to_string() } else { format!("{bad} WRONG") });
    std::process::exit((bad > 0) as i32);
}
