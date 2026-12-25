// A person in the water (src/character/{swim,dive,edge}.rs), set up as the game worker does it, with the game's own clips, on a beach that falls 1 in 20 to
// six metres and a jetty over the deep: waded in, swum, dived under, stood on the bed, out of breath; dived in from the jetty, from a bridge, from high up;
// out onto the jetty and into every craft; knocked out in deep water. `cargo run --release --example swim [parts…]`
use accra_phys::anim::*;
use accra_phys::character::State;
use accra_phys::layout::*;
use accra_phys::Game;
use accra_sea::craft_table as table;

const NAMES: [&str; 12] = ["swimCrawl", "swimBreast", "swimUnder", "tread", "standUnder", "floatIdle", "holdSide", "climbOut", "wade", "diveIn", "diveRun", "jumpIn"];
const DT: f32 = 1.0 / 120.0;

/// the head's joint this high over the water has the mouth at its face, the body upright (the rig: the joint 1.51 m up, the mouth 1.57)
const MOUTH: f32 = -0.06;

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }
#[allow(dead_code)]
#[path = "seacheck.rs"]
mod seacheck;
fn json(p: &str) -> serde_json::Value { serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap() }
fn ground(x: f64) -> f64 { (-x / 20.0).clamp(-6.0, 6.0) }

fn game(clips: bool) -> Game {
    TURNS.with_borrow_mut(|t| t.was = None);
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let mut g = Game::new();
    let all: Vec<serde_json::Value> = ["clips.json", "clips.game.json"].iter().flat_map(|f| json(&format!("{root}{f}"))["clips"].as_array().unwrap().clone()).collect();
    g.set_anim(&std::fs::read(format!("{root}clips.bin")).unwrap(), &std::fs::read(format!("{root}clips.game.bin")).unwrap(), &[]);
    let at = |n: &str| all.iter().position(|x| x["name"] == n).map_or(-1, |i| i as i32);
    g.set_gaits(at("idle") as u32, at("walk") as u32, at("jog") as u32, at("run") as u32, at("runFast") as u32);
    if clips {
        let line = |n: &str| all.iter().find(|x| x["name"] == n).and_then(|x| x["line"].as_f64()).unwrap_or(-1.0) as f32;
        g.set_water_clips(&NAMES.map(at), &NAMES.map(line));
    }
    let vj = json(&format!("{root}vehicles.json"));
    g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
    // (the main character on his own joints, as the game has him; RIG=1: the rig's)
    if std::env::var("RIG").is_err() {
        let h: Vec<f32> = json(&format!("{root}hero.json"))["heads"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect();
        let s = json(&format!("{root}people.json"))["skeletons"].as_u64().unwrap() as u32;
        g.set_skeleton(s, &h);
        g.set_player_look(0, s);
    }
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

/// one step with the camera kept looking along `aim` (yaw from +x towards +z, pitch), `held` and `pressed` buttons, the keys ahead and across
/// getting into a craft over her side, joint by joint in her own axes: no leg or trunk through her side, always held by something, never upright outside her
#[derive(Default)]
struct Over { up: bool, was: Option<Vec<rapier3d::math::Vector>>, jump: (f32, usize, f32), through: (f32, &'static str, f32), loose: (f32, f32), now: f32, tall: (f32, f32), sunk: (f32, f32) }
impl Over {
    fn look(&mut self, g: &Game, slot: i32, kind: u32, k: &table::Kind, t: f32) {
        // (over her side is till they are up on her: along her is craft_ride.rs's)
        self.up |= g.craft_doing() == 6;
        if self.up { return; }
        let c = g.person(g.player()).unwrap();
        let Some(pose) = g.pose_of(slot) else { return };
        let turn = rapier3d::math::Rotation::from_rotation_y(c.yaw);
        let j: Vec<_> = (0..c.pose.pos.len()).map(|b| pose.inverse_transform_point(c.root + turn * c.pose.pos[b])).collect();
        if let Some(w) = &self.was { for b in [HIPS, HEAD, HAND_L, HAND_R, FOOT_L, FOOT_R, SHIN_L, SHIN_R, FARM_L, FARM_R] { let v = (j[b] - w[b]).length(); if v > self.jump.0 { self.jump = (v, b, t); } } }
        // (which of her sides: the one the hips came over)
        let side = if j[HIPS].z < 0.0 { -1.0 } else { 1.0 };
        let rail = |x: f32| { let s = k.section(x); (s.half, s.side) };
        // (how far out of her a place is: from her side at its own height, she is round under it)
        let out = |p: rapier3d::math::Vector| { let s = k.section(p.x); p.z * side - if p.y >= s.side || (k.open && k.rail > 0.0 && p.y >= k.rail) { s.half } else if p.y <= s.keel { 0.0 } else { k.half_at(&s, p.y) } };
        let mut worst = (0.03f32, "");
        // (where a limb goes from outside her to inside: how far under her side's top, its own thickness off)
        for (name, chain, r) in [("left leg", [HIPS, THIGH_L, SHIN_L, FOOT_L], 0.05), ("right leg", [HIPS, THIGH_R, SHIN_R, FOOT_R], 0.05), ("trunk", [HIPS, SPINE, CHEST, HEAD], 0.09)] {
            // (how far it would have to move to be clear of her: up over her side, or its lower part in, or its upper part out)
            let p: Vec<_> = chain.windows(2).flat_map(|w| { let (a, b) = (j[w[0]], j[w[1]]); (0..16).map(move |i| a + (b - a) * (i as f32 / 16.0)) }).chain([j[chain[3]]]).map(|q| (out(q), rail(q.x).1 + r - q.y)).collect();
            for i in 1..p.len() {
                if p[i - 1].0 * p[i].0 >= 0.0 { continue; }
                let f = p[i - 1].0 / (p[i - 1].0 - p[i].0);
                let deep = p[i - 1].1 + (p[i].1 - p[i - 1].1) * f;
                let far = |o: &mut dyn Iterator<Item = &(f32, f32)>, s: f32| o.take_while(|q| q.0 * s > 0.0 && q.1 > 0.0).fold(0.0f32, |m, q| m.max(q.0.abs()));
                let into = deep.min(far(&mut p[i..].iter(), p[i].0)).min(far(&mut p[..i].iter().rev(), p[i - 1].0));
                if into > self.through.0 { self.through = (into, name, t); }
                if into > worst.0 { worst = (into, name); }
            }
        }
        if std::env::var("THRU").is_ok() && (t * 120.0).round() as i32 % 12 == 0 && worst.0 > 0.03 { print!(" {t:.1}:{}{:.0}", worst.1.chars().next().unwrap(), worst.0 * 1000.0); }
        // (a foot on her: on her side, or inside her on her planks or a thwart; a hand on either of her sides or a thwart; or sat down)
        let on = |b: usize, h: f32| {
            let p = j[b];
            let (half, top) = rail(p.x);
            let o = p.z.abs() - half;
            (o.abs() < 0.09 && (p.y - h - top).abs() < 0.09) || (o < 0.0 && p.y - h - table::tread(kind, p.x, p.z) < 0.07)
        };
        let knee = |b: usize| out(j[b]).abs() < 0.13 && (j[b].y - 0.05 - rail(j[b].x).1).abs() < 0.12;
        let held = on(FOOT_L, 0.08) || on(FOOT_R, 0.08) || knee(SHIN_L) || knee(SHIN_R) || (on(HAND_L, 0.03) && on(HAND_R, 0.03)) || ((j[HIPS].z * side - rail(j[HIPS].x).0).abs() < 0.22 && (0.05..0.30).contains(&(j[HIPS].y - rail(j[HIPS].x).1))) || k.seats.iter().any(|s| (j[HIPS] - rapier3d::math::Vector::new(s.at[0], s.at[1] + 0.1, s.at[2])).length() < 0.12);
        // (once they are in and walk along her it is no longer this that is looked at)
        let held = held || out(j[HIPS]) < -0.42;
        self.now = if held { 0.0 } else { self.now + DT };
        if self.now > self.loose.0 { self.loose = (self.now, t); }
        // (as they climb: along her afterwards it is the ride's own walk, which has its own checks)
        for (b, name) in [(FOOT_L, 0), (FOOT_R, 1)] { let p = j[b]; let _ = name; if p.z.abs() < rail(p.x).0 * 0.9 && out(p) < -0.03 { { let into = table::tread(kind, p.x, p.z) - (p.y - 0.08); if t < 2.85 && into < 0.25 && into > self.sunk.0 { self.sunk = (into, t); } } } }
        let (half, top) = rail(j[HIPS].x);
        // (hips this far over her side's top, and the trunk upright, while they are still outside her)
        let up = (j[HEAD] - j[HIPS]).normalize().y;
        if j[HIPS].z * side > half - 0.02 && up > 0.85 && j[HIPS].y - top > self.tall.0 { self.tall = (j[HIPS].y - top, t); }
        if std::env::var("DBG").is_ok() && (t * 120.0).round() as i32 % 12 == 0 {
            let s = |b: usize| { let (h, y) = rail(j[b].x); format!("[{:.2} {:+.2} {:+.2}]", j[b].x, j[b].z * side - h, j[b].y - y) };
            println!("    {t:.2} s {}/{} hips {} head {} feet {} {} knees {} {} hands {} {}{}", doing(g), g.craft_doing(), s(HIPS), s(HEAD), s(FOOT_L), s(FOOT_R), s(SHIN_L), s(SHIN_R), s(HAND_L), s(HAND_R), if held { "" } else { "  held by nothing" });
        }
        self.was = Some(j);
    }
    fn told(&self, name: &str, clips: bool) {
        println!("  {name}: a joint goes at most {:.0} mm a step (joint {} at {:.2} s); through her side by {:.0} mm (the {} at {:.2} s); held by nothing for {:.2} s (till {:.2} s); upright outside her with the hips {:.2} m over her side ({:.2} s); a foot {:.0} mm in her bottom ({:.2} s)",
            self.jump.0 * 1000.0, self.jump.1, self.jump.2, self.through.0 * 1000.0, self.through.1, self.through.2, self.loose.0, self.loose.1, self.tall.0, self.tall.1, self.sunk.0 * 1000.0, self.sunk.1);
        let _ = clips;
    }
}

/// how far each bone turns in a step while they are up and doing something, in the world: the page draws what lies between two steps by the matrices' own
/// halfway, and a bone turned half round in one is as thin as a string there (the climb into a canoe, 25 Dec 2026)
/// `twist`: how far a limb's lower part is turned about its own length against the upper, and its end against that: the skin between them goes thin with it
struct Turns { along: bool, twist: std::collections::BTreeMap<(String, &'static str), (f32, i32, f32, u32)>, was: Option<Vec<rapier3d::math::Rotation>>, worst: std::collections::BTreeMap<(String, usize), (f32, i32, f32, u32)>, part: String, n: u32 }
thread_local! { static TURNS: std::cell::RefCell<Turns> = std::cell::RefCell::new(Turns { along: false, twist: Default::default(), was: None, worst: Default::default(), part: String::new(), n: 0 }); }
/// (as a fast stroke of an arm goes: 40 degrees leave it 94 % of its thickness halfway)
const MOST_TURN: f32 = 40.0;
fn part(name: &str) { TURNS.with_borrow_mut(|t| { t.part = name.to_string(); t.was = None; t.n = 0; }); }
fn turned(g: &Game, cut: bool) {
    TURNS.with_borrow_mut(|t| {
        t.n += 2;
        // (from where they go along her on her thwarts and sit down it is craft_ride.rs's own: told apart)
        t.along = g.craft_doing() == 6 || t.along && g.craft_doing() == 2;
        let part = if t.along { format!("{} (along her)", t.part) } else { t.part.clone() };
        let Some(c) = g.person(g.player()).filter(|c| matches!(c.state, accra_phys::character::State::Animated | accra_phys::character::State::Seated)) else { t.was = None; return };
        // (nor across a cut)
        if cut { t.was = None; }
        let about = rapier3d::math::Rotation::from_rotation_y(c.yaw);
        let now: Vec<_> = c.pose.rot.iter().map(|q| about * *q).collect();
        if std::env::var("BONES").is_ok() {
            if let Some(w) = &t.was {
                for (i, l) in [[UARM_L, FARM_L, HAND_L], [UARM_R, FARM_R, HAND_R], [THIGH_L, SHIN_L, FOOT_L], [THIGH_R, SHIN_R, FOOT_R]].into_iter().enumerate() {
                    let by = l.map(|b| w[b].angle_between(now[b]).to_degrees());
                    if by[0].max(by[1]).max(by[2]) > 25.0 {
                        let p = &c.pose.pos;
                        let v = p[l[2]] - p[l[0]];
                        println!("   BONES {} {:.3} doing {} craft {} limb {i}: {by:.0?}, end from root {:.2} {v:.2?}, middle {:.2?}", part.replace(' ', "_"), t.n as f32 * DT, doing(g), g.craft_doing(), v.length(), p[l[1]] - p[l[0]]);
                    }
                }
            }
        }
        if let Some(w) = &t.was {
            for (b, (p, q)) in w.iter().zip(&now).enumerate() {
                let by = (2.0 * p.dot(*q).abs().min(1.0).acos()).to_degrees();
                let at = t.n as f32 * DT;
                let e = t.worst.entry((part.clone(), b)).or_insert((0.0, 0, 0.0, 0));
                if by > MOST_TURN { e.3 += 1; }
                if by > e.0 { (e.0, e.1, e.2) = (by, doing(g), at); }
            }
        }
        let at = t.n as f32 * DT;
        for (name, a, b, end, most) in [("knee, left", THIGH_L, SHIN_L, FOOT_L, KNEE), ("knee, right", THIGH_R, SHIN_R, FOOT_R, KNEE), ("ankle, left", SHIN_L, FOOT_L, FOOT_L, ANKLE), ("ankle, right", SHIN_R, FOOT_R, FOOT_R, ANKLE),
            ("elbow, left", UARM_L, FARM_L, HAND_L, ELBOW), ("elbow, right", UARM_R, FARM_R, HAND_R, ELBOW), ("wrist, left", FARM_L, HAND_L, HAND_L, WRIST), ("wrist, right", FARM_R, HAND_R, HAND_R, WRIST)] {
            let (q, p) = (&c.pose.rot, &c.pose.pos);
            // (about the length of the lower part: of the shin for the knee and the ankle, of the forearm for the elbow and the wrist)
            let (from, to) = if b == end { (a, b) } else { (b, end) };
            let l = q[from].inverse() * (p[to] - p[from]).normalize();
            let rel = q[a].inverse() * q[b];
            let by = 2.0 * (rel.x * l.x + rel.y * l.y + rel.z * l.z).atan2(rel.w);
            // (folded right up there is no such turn to speak of)
            if (rel * l).dot(l) < -0.8 { continue; }
            let by = ((by + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI).to_degrees().abs();
            let e = t.twist.entry((part.clone(), name)).or_insert((0.0, 0, 0.0, 0));
            if by > most { e.3 += 1; }
            if by > most && std::env::var("BONES").is_ok() {
                let (u, v) = (p[b] - p[a], p[end] - p[b]);
                println!("   TWIST {} {at:.3} doing {} craft {} {name}: {by:.0}, upper {u:.2?}, lower {v:.2?}, between {:.0}", part.replace(' ', "_"), doing(g), g.craft_doing(), u.angle_between(v).to_degrees());
            }
            if by > e.0 { (e.0, e.1, e.2) = (by, doing(g), at); }
        }
        // (and a knee folds back only: by how much it is bent the other way)
        for (name, a, b) in [("fold, left", THIGH_L, SHIN_L), ("fold, right", THIGH_R, SHIN_R)] {
            let rel = c.pose.rot[a].inverse() * c.pose.rot[b];
            let by = 2.0 * rel.x.atan2(rel.w);
            let by = -((by + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI).to_degrees();
            // (all but on its back is a knee folded as far as it goes, not one that bends the other way)
            let by = if by > 165.0 { 0.0 } else { by };
            let e = t.twist.entry((part.clone(), name)).or_insert((0.0, 0, 0.0, 0));
            if by > FOLD { e.3 += 1; }
            if by > e.0 { (e.0, e.1, e.2) = (by, doing(g), at); }
        }
        t.was = Some(now);
    });
}
const FOLD: f32 = 20.0;
/// how far those turn at most (degrees): half of it is lost of a limb's thickness at 90
const KNEE: f32 = 60.0;
const ANKLE: f32 = 75.0;
const ELBOW: f32 = 100.0;
const WRIST: f32 = 110.0;

struct Keys { shot: bool, sea: bool, yaw: f32, pitch: f32, held: u32, press: u32, ahead: f32, across: f32 }
impl Keys {
    fn new(yaw: f32) -> Keys { TURNS.with_borrow_mut(|t| { t.was = None; t.n = 0; }); Keys { shot: false, sea: false, yaw, pitch: -0.15, held: 0, press: 0, ahead: 0.0, across: 0.0 } }
    fn step(&mut self, g: &mut Game) {
        let f = g.camera_aim();
        let turn = |a: f32| (a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
        input(g, IN_LOOK_X, turn(self.yaw - f[2].atan2(f[0])));
        input(g, IN_LOOK_Y, self.pitch - f[1].clamp(-1.0, 1.0).asin());
        input(g, IN_MOVE_X, self.across);
        input(g, IN_MOVE_Y, self.ahead);
        input(g, IN_HELD, (self.held | self.press) as f32);
        input(g, IN_PRESSED, self.press as f32);
        if self.sea { let t = g.waters_here(&[])[0] as f64; seacheck::tell(g.water_sea(), t, t, accra_phys::water::sea::WAVES, 0.0); }
        g.step(true);
        // (a snapshot every other step, as the page takes them: a cut lasts till the next one)
        // (and what is drawn goes from one of those to the next: so are its bones looked at)
        if self.shot { let cut = g.person(g.player()).is_some_and(|c| c.cut); g.write(); turned(g, cut); }
        self.shot = !self.shot;
        self.press = 0;
    }
    fn run(&mut self, g: &mut Game, s: f32) { for _ in 0..(s * 120.0).round() as usize { self.step(g); } }
}
/// the player's joint `b` in the world
fn joint(g: &Game, b: usize) -> [f32; 3] {
    let c = g.person(g.player()).unwrap();
    let p = c.root + rapier3d::math::Rotation::from_rotation_y(c.yaw) * c.pose.pos[b];
    [p.x, p.y, p.z]
}
fn doing(g: &Game) -> i32 { let v = g.swim_state(); if v.is_empty() { -9 } else { v[0] as i32 } }

fn main() {
    let only: Vec<String> = std::env::args().skip(1).collect();
    let on = |n: &str| only.is_empty() || only.iter().any(|o| o == n);
    let mut bad = 0;
    macro_rules! must { ($ok:expr, $($a:tt)*) => { if !$ok { bad += 1; print!("  WRONG: "); println!($($a)*); } } }
    for clips in [true, false] {
        if !clips && !only.is_empty() && !on("plain") { continue; }
        println!("======== {}", if clips { "with the clips" } else { "without the clips" });
        // ---- waded in
        if on("wade") {
            part("wade");
            println!("wading, from the sand to swimming");
            let mut g = game(clips);
            g.player_spawn(-4.0, ground(-4.0), 0.0, std::f32::consts::FRAC_PI_2);
            let mut k = Keys::new(0.0);
            k.run(&mut g, 0.5);
            k.ahead = 1.0;
            let (mut last, mut t, mut jump, mut prev) = (-1i32, 0.0f32, 0.0f32, joint(&g, HEAD));
            while t < 60.0 && doing(&g) != 2 {
                k.step(&mut g);
                t += DT;
                let h = joint(&g, HEAD);
                jump = jump.max((h[1] - prev[1]).abs());
                prev = h;
                let c = g.person(g.player()).unwrap();
                let d = (c.wet_to() * 5.0) as i32;
                if d != last { last = d; println!("  {:.1} m of water: {:.2} m/s, a hand at {:+.2} over it", c.wet_to(), c.vel.x, joint(&g, HAND_L)[1]); }
            }
            println!("  swims after {t:.1} s at x {:.1}, the head moved at most {:.0} mm a step", joint(&g, HIPS)[0], jump * 1000.0);
            must!(doing(&g) == 2, "never swam");
            must!(jump < 0.03, "the head jumps");
            // straight on: the change over
            let mut most = 0.0f32;
            let mut prev = joint(&g, HEAD);
            for _ in 0..360 { k.step(&mut g); let h = joint(&g, HEAD); most = most.max((0..3).map(|i| (h[i] - prev[i]).powi(2)).sum::<f32>().sqrt()); prev = h; }
            println!("  over into the stroke: the head at most {:.0} mm a step", most * 1000.0);
            must!(most < 0.05, "the head jumps as the stroke begins");
            // back to the beach: on their feet again
            k.yaw = std::f32::consts::PI;
            let mut t = 0.0;
            while t < 40.0 && doing(&g) == 2 { k.step(&mut g); t += DT; }
            let c = g.person(g.player()).unwrap();
            println!("  back on their feet after {t:.1} s in {:.2} m of water, state {}", c.wet_to(), doing(&g));
            must!(doing(&g) <= 1, "never stood up");
            k.run(&mut g, 12.0);
            println!("  then at x {:.1}, wet {:.2}", joint(&g, HIPS)[0], g.spent()[3]);
            must!(joint(&g, HIPS)[0] < 4.0, "did not walk out");
        }
        // ---- swum
        if on("swim") {
            part("swim");
            println!("swimming at the surface, 5 m of water");
            let mut g = game(clips);
            g.player_spawn(100.0, 0.5, 0.0, std::f32::consts::FRAC_PI_2);
            let mut k = Keys::new(0.0);
            k.run(&mut g, 4.0);
            let see = |g: &Game, what: &str| println!("  {what}: {} hips {:+.2}, chest {:+.2}, head {:+.2}, feet {:+.2} over the water, {:.2} m/s", doing(g), joint(g, HIPS)[1], joint(g, CHEST)[1], joint(g, HEAD)[1], joint(g, FOOT_L)[1], g.person(g.player()).unwrap().vel.length());
            see(&g, "treading");
            // (left alone, over onto their back; a key, and up again)
            {
                let mut b = game(clips);
                b.player_spawn(100.0, 0.5, 0.0, std::f32::consts::FRAC_PI_2);
                let mut k = Keys::new(0.0);
                let (mut was, mut most) = ([f32::NAN; 3], 0.0f32);
                for i in 0..24 * 120 {
                    if i > 20 * 120 { k.ahead = 1.0; }
                    k.step(&mut b);
                    let h = joint(&b, HEAD);
                    if i > 240 && was[0].is_finite() {
                        let d = (0..3).map(|a| (h[a] - was[a]).powi(2)).sum::<f32>().sqrt();
                        if d > 0.025 && std::env::var("DBG").is_ok() { println!("    {:.2} s: {:.0} mm, head {:.2?}", i as f32 / 120.0, d * 1000.0, h); }
                        most = most.max(d);
                    }
                    was = h;
                    if i == 20 * 120 - 1 { see(&b, "left alone 20 s"); }
                }
                println!("  over onto their back and up again: the head at most {:.0} mm a step", most * 1000.0);
                must!(most < 0.03, "a jump");
                // (another person now)
                part("swim");
            }
            must!(doing(&g) == 2 && joint(&g, HEAD)[1] > MOUTH && joint(&g, CHEST)[1] < 0.0, "does not tread water");
            {
                // (a whole turn of the legs: the water to the neck, the hands under it)
                let mut r = [[9.0f32, -9.0]; 4];
                for _ in 0..360 {
                    k.step(&mut g);
                    for (r, b) in r.iter_mut().zip([[HEAD, HEAD], [UARM_L, UARM_R], [HAND_L, HAND_R], [CHEST, CHEST]]) {
                        for b in b { let y = joint(&g, b)[1]; *r = [r[0].min(y), r[1].max(y)]; }
                    }
                }
                println!("  treading: the head {:+.2} to {:+.2}, the shoulders {:+.2} to {:+.2}, the hands {:+.2} to {:+.2}, the chest {:+.2} to {:+.2} over the water",
                    r[0][0], r[0][1], r[1][0], r[1][1], r[2][0], r[2][1], r[3][0], r[3][1]);
                // (before their motions are there they stand in it as the skeleton does: the mouth out is all that is asked)
                must!(r[0][0] > MOUTH && (!clips || (r[1][1] < 0.02 && r[2][1] < 0.0)), "not in to the neck, or the hands are out of it");
            }
            for (held, what, lo, hi) in [(0u32, "breaststroke", 0.8, 1.25), (B_WALK, "slow", 0.45, 0.8), (B_SPRINT, "crawl", 1.6, 2.1)] {
                k.held = held;
                k.ahead = 1.0;
                k.run(&mut g, 3.0);
                let a = joint(&g, HIPS);
                let (mut head, mut low, mut n) = (-9.0f32, 9.0f32, 0.0);
                for i in 0..600 { k.step(&mut g); if i % 30 == 0 && std::env::var("DBG").is_ok() { let c = g.person(g.player()).unwrap(); println!("    v {:.2?} heading {:.2} go {:.2} stroke, off {:.2}", c.swim.v, c.heading, c.swim.go, c.swim.off); } let h = joint(&g, HEAD)[1]; head = head.max(h); low = low.min(h); n += h; }
                let b = joint(&g, HIPS);
                let v = (b[0] - a[0]).hypot(b[2] - a[2]) / 5.0;
                println!("  {what}: {v:.2} m/s, the head {low:+.2} to {head:+.2} (mean {:+.2}) over the water, energy {:.2}", n / 600.0, g.spent()[0]);
                must!(v > lo && v < hi, "{what} at {v:.2} m/s");
                must!(head > MOUTH && head < 0.4, "the head never up, or too high");
            }
            k.held = 0;
            // about turn
            k.yaw = std::f32::consts::PI;
            let mut t = 0.0;
            while t < 6.0 && g.person(g.player()).unwrap().heading.sin() > -0.98 { k.step(&mut g); t += DT; }
            println!("  about in {t:.1} s");
            must!(t < 4.0, "turns too slowly");
            k.ahead = 0.0;
            let a = joint(&g, HIPS);
            k.run(&mut g, 4.0);
            let b = joint(&g, HIPS);
            println!("  let go: glides {:.1} m", (b[0] - a[0]).hypot(b[2] - a[2]));
            see(&g, "then");
            // how long the crawl lasts
            let mut g = game(clips);
            g.player_spawn(100.0, 0.5, 0.0, 0.0);
            let mut k = Keys::new(1.57);
            k.run(&mut g, 2.0);
            k.ahead = 1.0;
            k.held = B_SPRINT;
            let mut t = 0.0;
            while t < 200.0 && g.spent()[0] > 0.3 { k.step(&mut g); t += DT; }
            println!("  the crawl flat out: energy {:.2} after {t:.0} s", g.spent()[0]);
        }
        // ---- under it
        if on("under") {
            part("under");
            println!("under the water");
            let mut g = game(clips);
            g.player_spawn(80.0, 0.5, 0.0, std::f32::consts::FRAC_PI_2);
            let mut k = Keys::new(0.0);
            k.run(&mut g, 3.0);
            k.ahead = 1.0;
            k.run(&mut g, 2.0);
            k.press = B_CROUCH;
            let mut line = String::new();
            for i in 0..12 { k.run(&mut g, 0.25); line += &format!(" {:.2}", joint(&g, HIPS)[1]); if i == 3 { k.pitch = -0.6; } }
            println!("  gone under: the hips at{line}");
            must!(doing(&g) == 3 && joint(&g, HIPS)[1] < -1.2, "did not go under");
            println!("  the camera at {:+.2}", g.camera_at()[1]);
            must!(g.camera_at()[1] < 0.0, "the camera stayed over the water");
            // along the bed, as low as they get: knees, feet and hands over the sand
            for (pitch, what) in [(-0.6f32, "swum pressed down on it"), (0.0, "swum along it"), (-0.6, "down on it again"), (9.0, "nothing asked: up onto their feet")] {
                if pitch < 1.0 {
                    k.pitch = pitch;
                    k.run(&mut g, 3.0);
                } else {
                    k.ahead = 0.0;
                }
                let (mut low, mut who, mut hips) = (f32::INFINITY, 0, [f32::INFINITY, f32::NEG_INFINITY]);
                for _ in 0..(5.0 / DT) as usize {
                    k.step(&mut g);
                    for b in [SHIN_L, SHIN_R, FOOT_L, FOOT_R, HAND_L, HAND_R, HIPS] {
                        let p = joint(&g, b);
                        let over = p[1] - ground(p[0] as f64) as f32;
                        if over < low { low = over; who = b; }
                        if b == HIPS { hips = [hips[0].min(over), hips[1].max(over)]; }
                    }
                }
                println!("  {what}: the lowest joint {low:+.2} m over the bed ({who}), the hips {:.2} to {:.2}", hips[0], hips[1]);
                must!(low > 0.03, "a limb in the bed");
            }
            // (and up from sixteen moments of the stroke, each from the start: the legs straighten from wherever it has them)
            let mut lows = [f32::INFINITY; 16];
            for (n, l) in lows.iter_mut().enumerate() {
                let mut g = game(clips);
                g.player_spawn(80.0, 0.5, 0.0, std::f32::consts::FRAC_PI_2);
                let mut k = Keys::new(0.0);
                k.run(&mut g, 2.0);
                (k.ahead, k.press, k.pitch) = (1.0, B_CROUCH, -0.6);
                k.run(&mut g, 7.0 + n as f32 * 0.11);
                (k.ahead, k.pitch) = (0.0, 0.0);
                for _ in 0..(2.0 / DT) as usize {
                    k.step(&mut g);
                    for b in [SHIN_L, SHIN_R, FOOT_L, FOOT_R, HAND_L, HAND_R] {
                        let p = joint(&g, b);
                        *l = l.min(p[1] - ground(p[0] as f64) as f32);
                    }
                }
                must!(doing(&g) == 4, "does not stand on the bed");
            }
            println!("  up onto their feet from sixteen moments of the stroke: the lowest joint over the bed {lows:.2?}");
            must!(lows.iter().all(|&l| l > 0.03), "a limb in the bed as they got up");
            k.ahead = 0.0;
            k.held = B_CROUCH;
            k.run(&mut g, 5.0);
            k.held = 0;
            k.run(&mut g, 2.0);
            let bed = ground(joint(&g, HIPS)[0] as f64) as f32;
            println!("  Z held: doing {}, the feet {:.2} and {:.2} over the bed, breath {:.2}", doing(&g), joint(&g, FOOT_L)[1] - bed, joint(&g, FOOT_R)[1] - bed, g.swim_state()[1]);
            must!(doing(&g) == 4, "does not stand on the bed");
            must!((0.02..0.2).contains(&(joint(&g, FOOT_L)[1] - bed)), "the feet are not on it");
            k.held = B_JUMP;
            let mut t = 0.0;
            while t < 12.0 && doing(&g) != 2 { k.step(&mut g); t += DT; }
            k.held = 0;
            println!("  Space: up after {t:.1} s");
            must!(doing(&g) == 2, "does not come up");
            // out of breath
            k.run(&mut g, 5.0);
            k.press = B_CROUCH;
            k.pitch = -0.5;
            k.ahead = 1.0;
            k.run(&mut g, 2.0);
            let mut t = 2.0;
            k.pitch = 0.0;
            while t < 90.0 && doing(&g) != 2 { k.step(&mut g); t += DT; }
            println!("  swum under until the breath was gone: up by themselves after {t:.0} s");
            must!((30.0..60.0).contains(&t), "the breath");
        }
        // ---- in, head first
        if on("dive") {
            part("dive");
            for (high, run, what) in [(0.9f32, false, "off a jetty"), (1.2, true, "off it running"), (3.0, false, "off a rock"), (8.0, false, "off a bridge"), (17.0, false, "from high up")] {
                let mut g = game(clips);
                g.pg_wall(100.0, high as f64 - 0.5, 0.0, 6.0, 0.5, 2.0, std::f32::consts::FRAC_PI_2);
                g.player_spawn(if run { 95.0 } else { 105.7 }, high as f64, 0.0, std::f32::consts::FRAC_PI_2);
                let mut k = Keys::new(0.0);
                k.run(&mut g, 0.6);
                if run {
                    k.ahead = 1.0;
                    k.held = B_SPRINT;
                    while joint(&g, HIPS)[0] < 105.1 { k.step(&mut g); }
                }
                k.press = B_JUMP;
                k.step(&mut g);
                k.ahead = 0.0;
                k.held = 0;
                must!(doing(&g) == 5, "{what}: no dive");
                if doing(&g) != 5 { continue; }
                let (mut top, mut t) = (-9.0f32, 0.0);
                let mut at = None;
                while t < 5.0 && doing(&g) == 5 {
                    k.step(&mut g);
                    t += DT;
                    let (h, hd, f) = (joint(&g, HIPS), joint(&g, HAND_L), joint(&g, FOOT_L));
                    top = top.max(h[1]);
                    if at.is_none() && (hd[1] < 0.0 || f[1] < 0.0) { at = Some((h, hd, f, joint(&g, HEAD), g.person(g.player()).unwrap().vel)); }
                }
                let (h, hd, f, he, v) = at.unwrap();
                let (dx, dy) = (hd[0] - h[0], hd[1] - h[1]);
                println!("  {what} ({high} m): {t:.2} s to the water, {:.1} m out; the hands {:+.2}, the head {:+.2}, the hips {:+.2}, the feet {:+.2} at the first touch; the body {:.0} degrees down, it falls at {:.0}, {:.1} m/s", h[0] - 106.0, hd[1], he[1], h[1], f[1],
                    (-dy).atan2(dx).to_degrees(), (-v.y).atan2(v.x).to_degrees(), v.length());
                if high < 13.0 { must!(hd[1] < he[1] && he[1] < h[1] && h[1] < f[1], "not head first"); } else { must!(f[1] < h[1], "not feet first"); }
                let (mut low, mut t, mut far, mut turned) = (0.0f32, 0.0, 9.0f32, 0.0f32);
                let mut last = g.swim_state()[4];
                while t < 12.0 && doing(&g) != 2 {
                    k.step(&mut g);
                    t += DT;
                    let h = joint(&g, HIPS);
                    low = low.min(h[1]);
                    for b in [HEAD, HAND_L, HAND_R, HIPS] { let p = joint(&g, b); far = far.min(p[1] - ground(p[0] as f64) as f32); }
                    let p = g.swim_state()[4];
                    turned = turned.max((p - last).abs() / DT);
                    last = p;
                }
                println!("      down to {low:.1} m ({far:.1} m over the bed at the nearest), up after {t:.1} s, {:.1} m out; turned at most {:.0} degrees/s", joint(&g, HIPS)[0] - 106.0, turned.to_degrees());
                must!(doing(&g) == 2, "does not come up");
                must!(far > 0.12, "struck the bed");
                // how they come up: not thrown out of the water to the waist, nor with both hands in the air
                let (mut chest, mut hands, mut long) = (-9.0f32, -9.0f32, 0.0f32);
                for n in 0..360 {
                    k.step(&mut g);
                    let w = 0.0f32;
                    let (c, h) = (joint(&g, CHEST)[1] - w, joint(&g, HAND_L)[1].min(joint(&g, HAND_R)[1]) - w);
                    (chest, hands) = (chest.max(c), hands.max(h));
                    long += (h > 0.05) as u32 as f32 * DT;
                    if std::env::var("UP").is_ok() && n % 12 == 0 { println!("        {:.1} s: hips {:+.2}, chest {c:+.2}, head {:+.2}, the lower hand {h:+.2}", n as f32 * DT, joint(&g, HIPS)[1] - w, joint(&g, HEAD)[1] - w); }
                }
                println!("      at the top: chest at most {chest:+.2} m over the water, both hands over it for {long:.1} s (at most {hands:+.2})");
                must!(chest < 0.12 && long < 0.2, "thrown out of the water as they come up");
            }
            // not where it is too shallow
            let mut g = game(clips);
            g.pg_wall(14.0, 0.7, 0.0, 6.0, 0.5, 2.0, std::f32::consts::FRAC_PI_2);
            g.player_spawn(19.7, 1.2, 0.0, std::f32::consts::FRAC_PI_2);
            let mut k = Keys::new(0.0);
            k.run(&mut g, 0.6);
            k.press = B_JUMP;
            k.step(&mut g);
            println!("  over a metre of water: doing {} at {:.2?}", doing(&g), joint(&g, HIPS));
            must!(doing(&g) != 5, "dived into the shallows");
        }
        // ---- how deep she lies in the waves, with somebody aboard and nothing done, against the calm
        if on("lies") {
            part("lies");
            for kind in [4u32, 5, 0, 6, 7, 8] {
                let k0 = table::kind(kind).unwrap();
                let mut said = String::new();
                let mut calm = 0.0;
                for waves in [false, true] {
                    let mut g = game(clips);
                    let mut k = Keys::new(-std::f32::consts::FRAC_PI_2);
                    if waves {
                        let s = g.water_sea();
                        seacheck::noises(s);
                        s.shore.floats(-1000.0, -1000.0, 8.0, 250, &(0..250 * 250).map(|q| 1000.0 - ((q % 250) as f32 + 0.5) * 8.0).collect::<Vec<_>>());
                        s.calm.floats(-1000.0, -1000.0, 8.0, 250, &vec![0.0; 250 * 250]);
                        k.sea = true;
                        k.run(&mut g, 0.1);
                    }
                    g.player_spawn(110.0, 0.2, k0.beam as f64 * 0.25 + 2.0 + k0.long as f64 * 0.35, std::f32::consts::PI);
                    k.run(&mut g, 1.5);
                    let slot = g.vehicle_spawn(1 + kind, 110.0, 0.0, 0.0, if kind == 4 { 0.0 } else { std::f32::consts::FRAC_PI_2 });
                    g.enter_vehicle(slot, false);
                    let mut t = 0.0;
                    while t < 24.0 { k.step(&mut g); t += DT; }
                    let (mut sum, mut n, mut most) = (0.0f32, 0, [9.0f32, -9.0]);
                    for _ in 0..3600 {
                        k.step(&mut g);
                        g.vehicle_pos(slot);
                        let (x, y, z) = (g.scratch(0), g.scratch(1) as f32, g.scratch(2));
                        // (over her whole length, as a picture has it)
                        let q = g.pose_of(slot).unwrap().rotation * rapier3d::math::Vector::X;
                        let mut l = 0.0;
                        for i in 0..9 { let u = (i as f64 / 8.0 - 0.5) * 0.9 * k0.long as f64; l += g.water_at(x + u * q.x as f64, z + u * q.z as f64).map_or(0.0, |a| a.level - u as f32 * q.y) / 9.0; }
                        let d = l - y;
                        (sum, n, most) = (sum + d, n + 1, [most[0].min(d), most[1].max(d)]);
                    }
                    let mean = sum / n as f32;
                    said += &format!("; {}: {mean:.3} m ({:.2} to {:.2})", if waves { "waves" } else { "calm" }, most[0], most[1]);
                    if waves { must!((mean - calm).abs() < 0.04, "{}: lies {:.2} m deeper in waves than in the calm", k0.name, mean - calm); } else { calm = mean; }
                }
                println!("  {}, her mark {:.3} m over her floor line{said}", k0.name, k0.water);
            }
        }
        // ---- out onto a jetty
        if on("edge") {
            part("edge");
            for high in [0.25f32, 0.6, 1.0] {
                let mut g = game(clips);
                g.pg_wall(110.0, high as f64 - 0.5, 0.0, 3.0, 0.5, 6.0, std::f32::consts::FRAC_PI_2);
                g.player_spawn(103.0, 0.3, 0.0, std::f32::consts::FRAC_PI_2);
                let mut k = Keys::new(0.0);
                k.run(&mut g, 2.0);
                k.ahead = 1.0;
                let mut t = 0.0;
                while t < 12.0 && doing(&g) != 6 { k.step(&mut g); t += DT; }
                must!(doing(&g) == 6, "does not take hold of an edge {high} m over the water");
                if doing(&g) != 6 { println!("  at {:?} doing {}", joint(&g, HIPS), doing(&g)); continue; }
                k.ahead = 0.0;
                // (every step of it: nothing of them goes into the face of it as they take hold)
                let (mut worst, mut when) = ((0.0f32, 0), 0.0);
                for i in 0..180 {
                    k.step(&mut g);
                    for b in [HAND_L, HAND_R, FARM_L, FARM_R, HEAD] {
                        let p = joint(&g, b);
                        let into = (p[0] - 107.0).min(high - p[1]);
                        if into > worst.0 { (worst, when) = ((into, b), i as f32 * DT); }
                    }
                    if std::env::var("DBG").is_ok() && i % 6 == 0 { println!("    {:.2} s: hand {:.2?} elbow {:.2?} head {:.2?} hips {:.2?}", i as f32 * DT, joint(&g, HAND_L), joint(&g, FARM_L), joint(&g, HEAD), joint(&g, HIPS)); }
                }
                println!("  taking hold at {high} m: joint {} {:.0} mm into its face at {when:.2} s", worst.1, worst.0 * 1000.0);
                // (the plain pose, for a pack with no clips, is let off an elbow for a tenth of a second)
                must!(worst.0 < if clips { 0.03 } else { 0.07 }, "arms through the edge");
                let (a, b) = (joint(&g, HAND_L), joint(&g, HAND_R));
                println!("  an edge {high} m up: held after {t:.1} s; the hands {:.0} and {:.0} mm from it, the hips {:+.2}, the head {:+.2}", (a[0] - 107.0).hypot(a[1] - high) * 1000.0, (b[0] - 107.0).hypot(b[1] - high) * 1000.0, joint(&g, HIPS)[1], joint(&g, HEAD)[1]);
                must!(doing(&g) == 6, "let go");
                k.press = B_JUMP;
                k.step(&mut g);
                let (mut t, mut most, mut off, mut under) = (0.0, 0.0f32, 0.0f32, 0.0f32);
                let mut prev = joint(&g, HIPS);
                let mut worst = (0.0f32, 0, 0.0);
                while t < 5.0 && doing(&g) >= 6 {
                    k.step(&mut g);
                    t += DT;
                    for b in [HAND_L, HAND_R, FARM_L, FARM_R, HEAD, HIPS] { let p = joint(&g, b); let into = (p[0] - 107.0).min(high - p[1]); if into > worst.0 { worst = (into, b, t); } }
                    let h = joint(&g, HIPS);
                    most = most.max((0..3).map(|i| (h[i] - prev[i]).powi(2)).sum::<f32>().sqrt() / DT);
                    prev = h;
                    if t < 0.85 && t > 0.3 { let a = joint(&g, HAND_L); off = off.max((a[0] - 107.0).hypot(a[1] - high)); }
                    for b in [FOOT_L, FOOT_R, SHIN_L, SHIN_R] { let p = joint(&g, b); let into = (p[0] - 107.0).min(high - p[1]); if into > under { under = into; if std::env::var("DBG").is_ok() { println!("    {t:.2} s: joint {b} {into:.2} m in"); } } }
                }
                k.run(&mut g, 1.0);
                let c = g.person(g.player()).unwrap();
                println!("      up in {t:.1} s: the hands at most {:.0} mm off it, the hips at most {most:.1} m/s, a foot or a knee {:.0} mm in it; then on {} at {:.2} {:.2}", off * 1000.0, under * 1000.0, if c.grounded { "their feet" } else { "nothing" }, c.pos.x, c.pos.y);
                println!("      joint {} {:.0} mm into its face at {:.2} s of the climb", worst.1, worst.0 * 1000.0, worst.2);
                must!(worst.0 < 0.05, "the body through the edge as it climbs");
                must!(c.grounded && (c.pos.y - high).abs() < 0.05, "not up on it");
                must!(off < 0.12, "the hands leave the edge");
            }
        }
        // ---- into every craft
        if on("craft") {
            part("craft");
            for kind in [5u32, 0, 6, 7, 4, 8] {
                let k0 = table::kind(kind).unwrap();
                let mut g = game(clips);
                let slot = g.vehicle_spawn(1 + kind, 110.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
                let side = k0.beam as f64 * 0.5 + 2.0;
                g.player_spawn(110.0, 0.2, side, std::f32::consts::PI);
                let mut k = Keys::new(-std::f32::consts::FRAC_PI_2);
                k.run(&mut g, 2.5);
                k.ahead = 1.0;
                let mut t = 0.0;
                while t < 8.0 && doing(&g) != 6 { k.step(&mut g); t += DT; }
                must!(doing(&g) == 6, "{}: not taken hold of (at {:.2?}, doing {})", k0.name, joint(&g, HIPS), doing(&g));
                if doing(&g) != 6 { continue; }
                k.ahead = 0.0;
                k.press = B_JUMP;
                let mut t2 = 0.0;
                let (mut most, mut prev) = (0.0f32, joint(&g, HIPS));
                let mut over = Over::default();
                let mut cost = (0.0f64, 0.0f64, 0.0f64);
                while t2 < 12.0 && (doing(&g) >= 6 || g.craft_doing() != 0 && g.possessed() != slot && g.craft_doing() != 4) {
                    let t0 = std::time::Instant::now();
                    k.step(&mut g);
                    let us = t0.elapsed().as_secs_f64() * 1e6;
                    if g.craft_doing() == 2 { cost.0 += us; cost.1 += 1.0; cost.2 = us.max(cost.2); }
                    t2 += DT;
                    let h = joint(&g, HIPS);
                    let v = (0..3).map(|i| (h[i] - prev[i]).powi(2)).sum::<f32>().sqrt() / DT;
                    if v > 4.0 && std::env::var("DBG").is_ok() { println!("    {t2:.2} s: {v:.1} m/s doing {} craft {} {h:.2?}", doing(&g), g.craft_doing()); }
                    if doing(&g) >= 6 { most = most.max(v); }
                    prev = h;
                    over.look(&g, slot, kind, k0, t2);
                }
                for _ in 0..60 { k.step(&mut g); t2 += DT; over.look(&g, slot, kind, k0, t2); }
                if k0.open {
                    over.told(k0.name, clips);
                    must!(!clips || (over.jump.0 < 0.15 && over.through.0 < 0.14 && over.loose.0 < 0.85 && over.sunk.0 < 0.1), "{}: not over her side as one climbs", k0.name);
                }
                println!("  {}: held after {t:.1} s, aboard after {t2:.1} s: craft doing {}, at the helm {}, the hips at most {most:.1} m/s climbing", k0.name, g.craft_doing(), g.possessed() == slot);
                println!("  {}: a step of the game as they come over her side {:.0} µs, at most {:.0}", k0.name, cost.0 / cost.1.max(1.0), cost.2);
                must!(g.craft_doing() != 0 || g.possessed() == slot, "{}: not aboard", k0.name);
                must!(most < 6.0, "{}: thrown aboard", k0.name);
            }
        }
        // ---- onto the jet ski, joint by joint in her own axes: no foot on air or in her, no leg through her seat, nothing that jumps
        if on("ski") {
            part("ski");
            // (the drawn model's top, by x from -1.6 every 0.2 m: along her middle, and in the footwells at 0.4 from it)
            const SEAT: [f32; 11] = [0.41, 0.43, 0.45, 0.94, 0.91, 0.88, 0.88, 0.86, 0.77, 0.77, 0.84];
            const WELL: [f32; 11] = [0.40, 0.46, 0.48, 0.42, 0.38, 0.37, 0.36, 0.35, 0.34, 0.35, 0.36];
            let top = |t: &[f32; 11], x: f32| { let u = ((x + 1.6) / 0.2).clamp(0.0, 9.999); let i = u as usize; t[i] + (t[i + 1] - t[i]) * (u - i as f32) };
            let mut g = game(clips);
            let slot = g.vehicle_spawn(1 + 4, 110.0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
            g.player_spawn(107.2, 0.2, 0.0, std::f32::consts::FRAC_PI_2);
            let mut k = Keys::new(0.0);
            k.run(&mut g, 2.5);
            g.enter_vehicle(slot, false);
            let (mut t, mut was, mut was_doing) = (0.0f32, None::<Vec<rapier3d::math::Vector>>, (0, 0));
            let mut head_in = (0.0f32, 0.0f32);
            let (mut jump, mut in_seat, mut on_air, mut in_her) = ((0.0f32, 0, 0.0, 0), (0.0f32, 0, 0.0), (0.0f32, 0.0), (0.0f32, 0.0));
            while t < 16.0 && !(g.possessed() == slot && g.craft_doing() == 3 && t > 0.0 && was_doing == (0, 3)) {
                k.step(&mut g);
                t += DT;
                let (d, cd) = (doing(&g), g.craft_doing());
                if cd == 2 || cd == 3 || d == 7 {
                    let c = g.person(g.player()).unwrap();
                    let pose = g.pose_of(slot).unwrap();
                    let j: Vec<_> = (0..c.pose.pos.len()).map(|b| pose.inverse_transform_point(c.root + rapier3d::math::Rotation::from_rotation_y(c.yaw) * c.pose.pos[b])).collect();
                    if let Some(w) = &was { for b in [HIPS, HEAD, HAND_L, HAND_R, FOOT_L, FOOT_R, SHIN_L, SHIN_R, FARM_L, FARM_R] { let v = (j[b] - w[b]).length(); if v > jump.0 { jump = (v, b, t, cd); } } }
                    // (the head, a ball of 11 cm about 8 over its joint and 2 ahead, against her seat and its back)
                    {
                        let q = pose.rotation.inverse() * rapier3d::math::Rotation::from_rotation_y(c.yaw) * c.pose.rot[HEAD];
                        let m = j[HEAD] + q * rapier3d::math::Vector::new(0.0, 0.08, 0.02);
                        if m.x > -1.15 && m.x < 0.25 && m.z.abs() < 0.25 { let into = top(&SEAT, m.x) + 0.11 - m.y; if into > head_in.0 { head_in = (into, t); } }
                    }
                    if cd == 2 {
                        // (points along each leg, 7 cm thick)
                        for (a, m, f) in [(THIGH_L, SHIN_L, FOOT_L), (THIGH_R, SHIN_R, FOOT_R)] { for i in 0..12 {
                            let u = i as f32 / 6.0;
                            let p = if u < 1.0 { j[a].lerp(j[m], u) } else { j[m].lerp(j[f], u - 1.0) };
                            let half = 0.17 - 0.05;
                            if p.x > -1.1 && p.x < 0.25 && p.z.abs() < half { let into = top(&SEAT, p.x) - p.y; if into > in_seat.0 { in_seat = (into, i, t); } }
                        } }
                        for f in [FOOT_L, FOOT_R] {
                            let p = j[f];
                            let at = if p.z.abs() > 0.22 || p.x < -1.1 { top(&WELL, p.x) } else { top(&SEAT, p.x) };
                            let gap = p.y - 0.08 - at;
                            if -gap > in_her.0 { in_her = (-gap, t); }
                        }
                        // (both feet off her at once)
                        // (behind her stern and out past her sides there is nothing to stand on)
                        let up = [FOOT_L, FOOT_R].into_iter().map(|f| if j[f].x < -1.68 || j[f].z.abs() > 0.6 { 1.0 } else { j[f].y - 0.08 - top(&WELL, j[f].x) }).fold(9.0, f32::min);
                        if up > on_air.0 { on_air = (up, t); }
                    }
                    if std::env::var("DBG").is_ok() && (t * 120.0).round() as i32 % 12 == 0 {
                        let s = |b: usize| format!("[{:.2} {:.2} {:.2}]", j[b].x, j[b].y, j[b].z);
                        println!("    {t:.2} s doing {d}/{cd}: hips {} feet {} {} knees {} {} hands {} {} head {}", s(HIPS), s(FOOT_L), s(FOOT_R), s(SHIN_L), s(SHIN_R), s(HAND_L), s(HAND_R), s(HEAD));
                    }
                    was = Some(j);
                }
                was_doing = (if was_doing.1 == 3 { 0 } else { d }, cd as i32);
            }
            println!("  the jet ski by F: at her bar after {t:.1} s; a joint goes at most {:.0} mm a step (joint {} at {:.2} s, craft doing {}); a leg {:.0} mm into her seat (at {:.2} s), a foot {:.0} mm into her ({:.2} s), both feet {:.0} mm off her ({:.2} s), the head {:.0} mm in her seat ({:.2} s)",
                jump.0 * 1000.0, jump.1, jump.2, jump.3, in_seat.0 * 1000.0, in_seat.2, in_her.0 * 1000.0, in_her.1, on_air.0 * 1000.0, on_air.1, head_in.0 * 1000.0, head_in.1);
            must!(g.possessed() == slot, "not at her bar");
            must!((jump.0 < 0.06 || !clips) && in_seat.0 < 0.05 && in_her.0 < 0.05 && on_air.0 < 0.08 && head_in.0 < 0.03, "onto the jet ski");
        }
        // ---- onto a boulder: round, lumpy, higher and lower, swum at from four sides
        if on("rock") {
            part("rock");
            for (wide, tall, lump) in [(1.7f32, 1.05f32, 0.1f32), (1.6, 1.0, 0.0), (2.2, 0.7, 0.12), (1.3, 1.5, 0.15), (3.0, 1.2, 0.2)] {
                let (mut up, mut far, mut into) = (0, 0.0f32, 0.0f32);
                let (mut loose, mut slide) = ((0.0f32, 0.0f32), (0.0f32, 0.0f32));
                for from in 0..4 {
                    let mut g = game(clips);
                    let (h, w) = (tall + 0.6, wide);
                    g.pg_boulder(110.0, 0.0, 0.0, wide, tall - 0.4, lump);
                    let a = from as f64 * 1.5708;
                    g.player_spawn(110.0 + a.cos() * (wide as f64 + 2.0), 0.2, a.sin() * (wide as f64 + 2.0), 0.0);
                    let mut k = Keys::new((a + std::f64::consts::PI) as f32);
                    k.run(&mut g, 2.0);
                    k.ahead = 1.0;
                    let (mut t, mut held) = (0.0, false);
                    // (how far from its middle its face is that way, less how far `p` is: more than 0 is inside)
                    let inside = |p: [f32; 3]| {
                        let q = [(p[0] - 110.0) / w, (p[1] + 1.0) / h, -p[2] / w];
                        let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2]).sqrt();
                        let (a, b) = (q[2].atan2(q[0]).rem_euclid(6.2832), (q[1] / l).asin());
                        let r = accra_phys::water::boulder::lumps(lump, a, b);
                        (r / l - 1.0) * ((p[0] - 110.0).powi(2) + (p[1] + 1.0).powi(2) + p[2].powi(2)).sqrt()
                    };
                    let (mut deep, mut hands, mut since) = ((0.0f32, 0usize, 0.0, 0), 0.0f32, 0.0);
                    let (mut climbed, mut was) = (0.0f32, None::<[[f32; 3]; 2]>);
                    while t < 14.0 && !(held && doing(&g) < 2) {
                        k.step(&mut g);
                        t += DT;
                        held |= doing(&g) == 6;
                        if doing(&g) >= 6 {
                            since += DT;
                            if since > 0.4 {
                                for b in 0..g.person(g.player()).unwrap().pose.pos.len() { let d = inside(joint(&g, b)); if d > deep.0 { deep = (d, b, since, doing(&g)); } }
                            }
                            // (climbing, the lowest thing of them on it: how far off it that is; and how fast a foot that is on it slides)
                            if doing(&g) == 7 {
                                let q = |b: usize| joint(&g, b);
                                let now = [q(FOOT_L), q(FOOT_R)];
                                let gap: Vec<f32> = [q(FOOT_L), q(FOOT_R), q(SHIN_L), q(SHIN_R), q(HAND_L), q(HAND_R)].iter().map(|p| -inside(*p)).collect();
                                climbed += DT;
                                let least = (gap[0] - 0.085).min(gap[1] - 0.085).min(gap[2] - 0.07).min(gap[3] - 0.07);
                                if climbed > 1.4 && least > loose.0 { loose = (least, climbed); }
                                if let Some(w) = was { for i in 0..2 { let v = (now[i][0] - w[i][0]).hypot(now[i][2] - w[i][2]) / DT; if gap[i] < 0.115 && climbed > 1.4 && v > slide.0 { slide = (v, climbed); } } }
                                was = Some(now);
                                if std::env::var("DBG").is_ok() && (climbed * 120.0).round() as i32 % 12 == 0 {
                                    let h = q(HIPS);
                                    println!("        {climbed:.2} s: hips {:.2} out {:.2} up; off it: feet {:.2} {:.2} knees {:.2} {:.2} hands {:.2} {:.2}", (h[0] - 110.0).hypot(h[2]), h[1], gap[0], gap[1], gap[2], gap[3], gap[4], gap[5]);
                                }
                            } else { was = None; }
                            if since > 0.4 && doing(&g) == 6 { for b in [HAND_L, HAND_R] { hands = hands.max(-inside(joint(&g, b))); } }
                        }
                    }
                    far = far.max(hands);
                    into = into.max(deep.0);
                    if std::env::var("DBG").is_ok() { println!("      deepest joint {} {:.0} mm at {:.2} s (doing {}), hands off it by {:.0} mm at most", deep.1, deep.0 * 1000.0, deep.2, deep.3, hands * 1000.0); }
                    k.ahead = 0.0;
                    if std::env::var("AFTER").is_ok() { for _ in 0..12 { let c = g.person(g.player()).unwrap(); println!("T at {:.2?} vel {:.2?} grounded {} doing {}", (c.pos.x, c.pos.y, c.pos.z), (c.vel.x, c.vel.z), c.grounded, doing(&g)); k.run(&mut g, 0.05); } }
                    k.run(&mut g, 1.5);
                    let foot = joint(&g, FOOT_L);
                    let ok = doing(&g) < 2 && foot[1] > -0.2;
                    up += ok as u32;
                    if !ok || std::env::var("DBG").is_ok() { println!("    side {from}: held {held}, after {t:.1} s doing {}, the hips at {:.2?}, a foot at {:.2?}", doing(&g), joint(&g, HIPS), foot); }
                }
                println!("  a boulder {:.1} m wide, {:.1} m out of the water, lumps {lump}: up on it from {up} of 4 sides; hands {:.0} mm off it at most, {:.0} mm into it; getting up, on nothing by {:.0} mm at most ({:.2} s), a foot on it slides at {:.2} m/s at most ({:.2} s)", wide * 2.0, tall - 0.4, far * 1000.0, into * 1000.0, loose.0 * 1000.0, loose.1, slide.0, slide.1);
                must!(up >= 3, "not climbed");
            }
        }
        // ---- how far the waves take an empty craft in 30 s: along her, across her (m), by eight headings
        if on("drift") {
            part("drift");
            for kind in [5u32, 0, 7, 4, 8] {
                print!("  {}:", table::kind(kind).unwrap().name);
                for start in 0..8 {
                    let mut g = game(clips);
                    let s = g.water_sea();
                    seacheck::noises(s);
                    s.shore.floats(-1000.0, -1000.0, 8.0, 250, &(0..250 * 250).map(|q| 1000.0 - ((q % 250) as f32 + 0.5) * 8.0).collect::<Vec<_>>());
                    s.calm.floats(-1000.0, -1000.0, 8.0, 250, &vec![0.0; 250 * 250]);
                    let mut k = Keys::new(0.0);
                    k.sea = true;
                    g.player_spawn(-30.0, 2.0, 0.0, 0.0);
                    k.run(&mut g, 0.1);
                    let yaw = start as f32 * std::f32::consts::FRAC_PI_4;
                    let slot = g.vehicle_spawn(1 + kind, 180.0, 0.0, 0.0, yaw);
                    k.run(&mut g, 2.0);
                    g.vehicle_pos(slot);
                    let a = [g.scratch(0) as f32, g.scratch(2) as f32];
                    k.run(&mut g, 30.0);
                    g.vehicle_pos(slot);
                    let d = [g.scratch(0) as f32 - a[0], g.scratch(2) as f32 - a[1]];
                    print!(" [{:.0} out, {:.0} along the shore]", d[0], d[1]);
                }
                println!();
            }
        }
        // ---- how deep each part of them lies in waves, against the water right at it: at rest, swimming along the shore and against the waves, both ways
        if on("sea") {
            part("sea");
            println!("in the sea's own waves, over the water at each joint (lowest, usual, highest):");
            for (what, held, ahead, yaw) in [("treading", 0, 0.0f32, 0.0f32), ("calm, along the shore", 0, 1.0, 1.57), ("calm, out", 0, 1.0, 0.0), ("left alone, on their back", 0, 0.0, 9.0), ("fast, along the shore", B_SPRINT, 1.0, 1.57), ("fast, out", B_SPRINT, 1.0, 0.0)] {
                let mut g = game(clips);
                let s = g.water_sea();
                seacheck::noises(s);
                s.shore.floats(-1000.0, -1000.0, 8.0, 250, &(0..250 * 250).map(|q| 1000.0 - ((q % 250) as f32 + 0.5) * 8.0).collect::<Vec<_>>());
                s.calm.floats(-1000.0, -1000.0, 8.0, 250, &vec![0.0; 250 * 250]);
                let mut k = Keys::new(yaw);
                k.sea = true;
                // (OUT=46: that far off the shore, in the surf, instead of far out)
                g.player_spawn(std::env::var("OUT").ok().and_then(|v| v.parse::<f64>().ok()).unwrap_or(120.0), 0.5, 0.0, 0.0);
                k.run(&mut g, 4.0);
                k.ahead = ahead;
                k.held = held;
                // (long enough at rest to lie back)
                k.run(&mut g, if yaw > 8.0 { 15.0 } else { 2.0 });
                let (mut mouth, mut face) = (vec![], vec![]);
                let parts = [("head", HEAD), ("shoulder", UARM_L), ("hand", HAND_L), ("chest", CHEST), ("hips", HIPS), ("knee", SHIN_L), ("foot", FOOT_L)];
                let mut l = vec![Vec::new(); parts.len()];
                let mut lev = [9.0f32, -9.0];
                let told = g.person(g.player()).unwrap().swim.marked;
                for i in 0..9 * 120 {
                    k.step(&mut g);
                    if i % 6 > 0 { continue; }
                    // (the mouth, 9 cm before the head's joint and 4 over it; which way the face looks, degrees over level)
                    {
                        let c = g.person(g.player()).unwrap();
                        let q = rapier3d::math::Rotation::from_rotation_y(c.yaw) * c.pose.rot[HEAD];
                        let m = c.root + rapier3d::math::Rotation::from_rotation_y(c.yaw) * c.pose.pos[HEAD] + q * rapier3d::math::Vector::new(0.0, 0.04, 0.09);
                        if let Some(a) = g.water_at(m.x as f64, m.z as f64) {
                            mouth.push(m.y - a.level);
                            if std::env::var("DBG").is_ok() && m.y < a.level { println!("    {:.2} s: the mouth {:.2} under, the water broken {:.1}, surf {:.2}", i as f32 / 120.0, a.level - m.y, a.broken, a.surf); }
                        }
                        face.push((q * rapier3d::math::Vector::Z).y.asin().to_degrees());
                    }
                    for (l, (_, b)) in l.iter_mut().zip(parts) {
                        let p = joint(&g, b);
                        if let Some(a) = g.water_at(p[0] as f64, p[2] as f64) { l.push(p[1] - a.level); lev = [lev[0].min(a.level), lev[1].max(a.level)]; }
                    }
                }
                print!("  {what} ({:.2} m of waves, {:.1} splashes told of a second):", lev[1] - lev[0], (g.person(g.player()).unwrap().swim.marked - told) as f32 / 9.0);
                for (l, (n, _)) in l.iter_mut().zip(parts) { l.sort_by(f32::total_cmp); let q = |f: f32| l[((l.len() - 1) as f32 * f) as usize]; print!(" {n} {:+.2} {:+.2} {:+.2};", q(0.02), q(0.5), q(0.98)); }
                mouth.sort_by(f32::total_cmp);
                face.sort_by(f32::total_cmp);
                let out = mouth.iter().filter(|m| **m > 0.0).count() * 100 / mouth.len().max(1);
                let q = |l: &[f32], f: f32| l[((l.len() - 1) as f32 * f) as usize];
                println!(" the mouth {:+.2} {:+.2} {:+.2}, at most {:+.2}, out of it {out}% of the time; the face {:+.0} to {:+.0} degrees", q(&mouth, 0.02), q(&mouth, 0.5), q(&mouth, 0.98), q(&mouth, 1.0), q(&face, 0.05), q(&face, 0.95));
            }
        }
        // ---- the same in waves of about a metre, whoever swims steering for her, taken at several moments of them
        if on("waves") {
            part("waves");
            for (by_key, kind) in [5u32, 0, 6, 7, 4, 8].into_iter().flat_map(|k| [(false, k), (true, k)]) {
                let k0 = table::kind(kind).unwrap();
                let (mut held, mut up, mut slow, mut lost, mut tops) = (0, 0, 0.0f32, 0, [9.0f32, -9.0]);
                for start in 0..8 {
                    let mut g = game(clips);
                    let s = g.water_sea();
                    seacheck::noises(s);
                    s.shore.floats(-1000.0, -1000.0, 8.0, 250, &(0..250 * 250).map(|q| 1000.0 - ((q % 250) as f32 + 0.5) * 8.0).collect::<Vec<_>>());
                    s.calm.floats(-1000.0, -1000.0, 8.0, 250, &vec![0.0; 250 * 250]);
                    let mut k = Keys::new(-std::f32::consts::FRAC_PI_2);
                    k.sea = true;
                    k.run(&mut g, 0.1 + start as f32 * 0.9);
                    let side = k0.long as f64 * 0.35 + k0.beam as f64 * 0.25 + 2.0;
                    g.player_spawn(110.0, 0.2, side, std::f32::consts::PI);
                    k.run(&mut g, 1.5);
                    let slot = g.vehicle_spawn(1 + kind, 110.0, 0.0, 0.0, start as f32 * 0.7 + if kind == 4 { 0.0 } else { std::f32::consts::FRAC_PI_2 });
                    // (swum at with W, or F pressed once and nothing else)
                    if by_key { g.enter_vehicle(slot, false); } else { k.ahead = 1.0; }
                    let (mut t, mut was) = (0.0, 0);
                    while t < 20.0 && g.craft_doing() < 2 && g.possessed() != slot {
                        g.vehicle_pos(slot);
                        let (c, she, h) = ([g.scratch(0) as f32, g.scratch(2) as f32], g.scratch(1), joint(&g, HIPS));
                        k.yaw = (c[1] - h[2]).atan2(c[0] - h[0]);
                        k.step(&mut g);
                        t += DT;
                        let d = doing(&g);
                        if d == 6 && was < 6 { held += 1; }
                        if was >= 6 && d > 0 && d < 6 { lost += 1; }
                        if was >= 6 && d < 6 && std::env::var("DBG").is_ok() { println!("    {start}: ENDED {t:.2} s, was {was} now {d}, state {:?}, craft doing {}, hips {h:.2?}", g.person(g.player()).unwrap().state, g.craft_doing()); }
                        if std::env::var("CAM").is_ok() && d >= 6 { let f = g.camera_aim(); let c = g.camera_at(); println!("    CAM {start} {t:.2} doing {d} steer {:.2} aim {:.2} pitch {:.2} cam {c:.2?} hips {h:.2?}", k.yaw, f[2].atan2(f[0]), f[1].asin()); }
                        let a = g.water_at(110.0, 0.0).unwrap().level;
                        tops = [tops[0].min(a), tops[1].max(a)];
                        if std::env::var("DBG").is_ok() && (t * 120.0).round() as i32 % 60 == 0 { println!("    {start}: {t:.1} s doing {d} at {h:.2?}, she at {c:.2?} {she:.2}, the water at them {:.2}, at her {:.2}", g.water_at(h[0] as f64, h[2] as f64).unwrap().level, g.water_at(c[0] as f64, c[1] as f64).unwrap().level); }
                        was = d;
                    }
                    if t < 20.0 { up += 1; slow = slow.max(t); }
                    // (and on in, till they sit)
                    for _ in 0..600 { k.step(&mut g); }
                }
                println!("  {}, {}: aboard {up} of 8, the slowest after {slow:.1} s; held {held} times, lost again {lost}; the sea from {:.2} to {:.2} m", k0.name, if by_key { "F" } else { "W" }, tops[0], tops[1]);
                // (whoever gets to her gets in: how far the waves take her from them is boat.rs's)
                must!(lost == 0 && up + 1 >= held && (up >= 5 || !by_key), "{}: held and not got into", k0.name);
            }
        }
        // ---- in over either side of her, all along her, in a swell of 1.6 m: how the limbs are turned (`turned`), till they sit
        if on("all round") {
            for kind in [5u32, 0, 6, 7, 8] {
                let k0 = table::kind(kind).unwrap();
                part(k0.name);
                let mut aboard = 0;
                for start in 0..24 {
                    let mut g = game(clips);
                    let s = g.water_sea();
                    seacheck::noises(s);
                    s.beach(&[0.5, 0.2, 0.95, 9.0, 2.8, 46.0, 2.2, 13.0, 2.9, 3.5, 1.6, 2.4, 12.0, 18.0, 6.0, 0.0, 0.0, 1.0, 1.0, 0.0]);
                    s.shore.floats(-1000.0, -1000.0, 8.0, 250, &(0..250 * 250).map(|q| 1000.0 - ((q % 250) as f32 + 0.5) * 8.0).collect::<Vec<_>>());
                    s.calm.floats(-1000.0, -1000.0, 8.0, 250, &vec![0.0; 250 * 250]);
                    let mut k = Keys::new(-std::f32::consts::FRAC_PI_2);
                    k.sea = true;
                    k.run(&mut g, 0.1 + start as f32 * 0.55);
                    let head = start as f32 * 1.1;
                    let (al, off) = (((start * 7) % 9) as f32 / 8.0 - 0.5, if start % 2 == 0 { 1.0 } else { -1.0 } * (k0.beam * 0.5 + 1.6));
                    let r = rapier3d::math::Rotation::from_rotation_y(head) * rapier3d::math::Vector::new(al * k0.long * 0.8, 0.0, off);
                    g.player_spawn(110.0 + r.x as f64, 0.2, r.z as f64, std::f32::consts::PI);
                    k.run(&mut g, 1.0);
                    let slot = g.vehicle_spawn(1 + kind, 110.0, 0.0, 0.0, head);
                    g.enter_vehicle(slot, false);
                    let mut t = 0.0;
                    // (on the fishing boat's deck they stand, and walk to her wheel themselves)
                    while t < 16.0 && g.possessed() != slot && g.craft_doing() != 4 { k.step(&mut g); t += DT; }
                    if t < 16.0 { aboard += 1; }
                    k.run(&mut g, 1.0);
                }
                println!("  {}: aboard {aboard} of 24", k0.name);
            }
        }
        // ---- out onto a jetty in the sea's own waves, from its sea side and its land side, in the surf and further out: held, waited on, climbed
        if on("pier") {
            part("pier");
            // (`swell`: how high the waves come in from the deep; from 1.6 m they break over the jetty at 48 and 60 m)
            for (out, high, swell) in [(60.0f64, 0.6f32, 0.8), (60.0, 1.0, 0.8), (110.0, 0.6, 0.8), (110.0, 1.0, 0.8), (48.0, 0.6, 1.6), (60.0, 0.6, 1.6), (60.0, 1.0, 1.6), (60.0, 0.6, 2.2)] {
                for sea_side in [true, false] {
                    let (mut held, mut lost, mut up, mut slow, mut back, mut broke) = (0, 0, 0, 0.0f32, 0, 0.0f32);
                    for start in 0..8 {
                        let mut g = game(clips);
                        let s = g.water_sea();
                        seacheck::noises(s);
                        s.shore.floats(-1000.0, -1000.0, 8.0, 250, &(0..250 * 250).map(|q| 1000.0 - ((q % 250) as f32 + 0.5) * 8.0).collect::<Vec<_>>());
                        s.calm.floats(-1000.0, -1000.0, 8.0, 250, &vec![0.0; 250 * 250]);
                        s.beach(&[0.5, 0.2, 0.95, 9.0, 2.8, 46.0, 2.2, 13.0, 2.9, 3.5, swell, swell * 1.5, 12.0, 18.0, 6.0, 0.0, 0.0, 1.0, 1.0, 0.0]);
                        g.pg_wall(out, high as f64 - 0.5, 0.0, 3.0, 0.5, 6.0, std::f32::consts::FRAC_PI_2);
                        let way = if sea_side { std::f32::consts::PI } else { 0.0 };
                        let mut k = Keys::new(way);
                        k.sea = true;
                        k.run(&mut g, 0.1 + start as f32 * 1.7);
                        g.player_spawn(out + if sea_side { 7.5 } else { -7.5 }, 0.2, 0.0, way);
                        k.run(&mut g, 1.0);
                        // (as a player does it: at it with W, a moment on it, then Space with W; thrown off, at it again)
                        let (mut t, mut on_it, mut was, mut got) = (0.0f32, 0.0f32, 0, false);
                        while t < 30.0 {
                            let d = doing(&g);
                            if d == 6 { on_it += DT; if was < 6 { held += 1; } } else if d < 6 { if was == 6 { lost += 1; } on_it = 0.0; }
                            // (carried over it by a broken wave, as one is where that stands higher than it: round, and back to it)
                            if d < 6 { let x = joint(&g, HIPS)[0] as f64 - out; if x.abs() > 3.3 { k.yaw = if x > 0.0 { std::f32::consts::PI } else { 0.0 }; } }
                            k.ahead = if d == 6 && on_it < 1.0 { 0.0 } else { 1.0 };
                            if d == 6 && on_it >= 1.0 { k.press = B_JUMP; }
                            if d == 7 { k.ahead = 0.0; }
                            if std::env::var("DBG").is_ok() && (d != was || (t * 120.0) as i32 % 60 == 0) {
                                let h = joint(&g, HIPS);
                                let a = g.water_at(h[0] as f64, h[2] as f64);
                                println!("    {out} {high} {sea_side} {start}: {t:.2} s doing {d} hips {h:.2?} the water {:.2?}", a.map(|a| (a.level, a.broken, a.surf)));
                            }
                            was = d;
                            k.step(&mut g);
                            t += DT;
                            let h = joint(&g, HIPS);
                            broke = broke.max(g.water_at(h[0] as f64, h[2] as f64).map_or(0.0, |a| a.broken));
                            if d != 7 && h[1] > high + 0.6 && (h[0] as f64 - out).abs() < 3.0 { got = true; break; }
                        }
                        if got {
                            up += 1;
                            slow = slow.max(t);
                            // (and stays on it)
                            k.ahead = 0.0;
                            k.run(&mut g, 4.0);
                            if (joint(&g, HIPS)[1]) < high + 0.3 { back += 1; }
                        }
                    }
                    println!("  a jetty {high} m up, {out:.0} m out, the swell {swell} m (broken {broke:.1} on them), from its {} side: up {up} of 8, the slowest after {slow:.1} s; held {held} times, thrown off {lost}, off it again by a wave {back}", if sea_side { "sea" } else { "land" });
                    must!(up >= 7, "a jetty {high} m up, {out:.0} m out, the swell {swell} m: not climbed in waves");
                }
            }
        }
        // ---- knocked out in deep water, and into it off a jetty
        if on("cost") {
            part("cost");
            // (a whole step with one person in it: on the sand, and in each thing they do in the water; the middle of 41 rounds of 200)
            for (what, x, keys) in [("on the sand", -40.0, 0), ("treading water", 100.0, 0), ("the crawl", 100.0, 1), ("under water", 100.0, 2)] {
                let mut g = game(clips);
                g.player_spawn(x, if x < 0.0 { 2.2 } else { 0.5 }, 0.0, std::f32::consts::FRAC_PI_2);
                let mut k = Keys::new(0.0);
                if keys == 1 { k.ahead = 1.0; k.held = B_SPRINT; }
                if keys == 2 { k.held = B_CROUCH; }
                k.run(&mut g, 3.0);
                let mut all: Vec<f64> = (0..41).map(|_| { let t = std::time::Instant::now(); for _ in 0..50 { k.step(&mut g); } t.elapsed().as_secs_f64() * 1e6 / 50.0 }).collect();
                all.sort_by(f64::total_cmp);
                println!("  {what}: {:.1} us a step", all[20]);
            }
        }
        if on("down") {
            part("down");
            let mut g = game(clips);
            g.pg_wall(100.0, 0.7, 0.0, 6.0, 0.5, 2.0, std::f32::consts::FRAC_PI_2);
            g.player_spawn(105.4, 1.2, 0.0, 0.0);
            let mut k = Keys::new(0.0);
            k.run(&mut g, 0.5);
            let who = g.player();
            g.char_knock(who, 0.0, 0.0, 0.0, 5.0, 1.5, 0.0);
            let (mut t, mut low) = (0.0, 9.0f32);
            while t < 14.0 && doing(&g) != 2 { k.step(&mut g); t += DT; low = low.min(joint(&g, HIPS)[1]); }
            println!("  knocked off a jetty: down to {low:.1} m, swimming after {t:.1} s");
            must!(doing(&g) == 2, "never swam (state {})", doing(&g));
            // another person, left lying
            let two = g.char_spawn(0, 0, 112.0, 0.2, 4.0, 0.0);
            k.run(&mut g, 3.0);
            let s = g.person(two).unwrap();
            println!("  another: swim state {}, the hips at {:+.2}", s.swim.state(), s.hips().y);
            must!(s.swim.state() == 2 && s.state == State::Animated, "another does not swim");
            let mut g = game(clips);
            g.player_spawn(110.0, 0.2, 0.0, 0.0);
            k.run(&mut g, 1.0);
            let who = g.player();
            g.char_fall(who);
            for i in 0..5 { k.run(&mut g, 0.5); if doing(&g) == -1 { println!("  {:.1} s down: the hips at {:+.2}, the head {:+.2}", i as f32 * 0.5 + 0.5, joint(&g, HIPS)[1], joint(&g, HEAD)[1]); } }
        }
    }
    TURNS.with_borrow(|t| {
        let mut l: Vec<_> = t.worst.iter().filter(|(_, v)| v.0 > MOST_TURN).collect();
        l.sort_by(|a, b| b.1.0.total_cmp(&a.1.0));
        println!("bones that turn more than {MOST_TURN} degrees in a step: {}", l.len());
        for ((part, b), v) in l.iter().take(40) { println!("  {part}: bone {b} by {:.0} degrees, at {:.2} s, doing {}; {} steps", v.0, v.2, v.1, v.3); }
        bad += l.len();
        println!("the most a limb is turned about its own length:");
        for ((part, name), v) in &t.twist {
            let most = match name.as_bytes()[0] { b'k' => KNEE, b'a' => ANKLE, b'e' => ELBOW, b'f' => FOLD, _ => WRIST };
            if v.0 > most { bad += 1; println!("  WRONG: {part}, {name}: {:.0} degrees, at {:.2} s, doing {}; {} steps over {most}", v.0, v.2, v.1, v.3); }
        }
    });
    println!("{}", if bad == 0 { "ALL WELL".into() } else { format!("{bad} WRONG") });
}
