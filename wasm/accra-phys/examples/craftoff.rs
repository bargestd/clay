// Off a craft on the sand (src/craft_ride.rs), and off the quad: with F, somebody lying on her left, on her right, on both sides; knocked off where she
// stands, every way; thrown as she runs up the beach into somebody, or into something solid. Whoever rode is on their own feet beside her soon after,
// no part of them in her on the way.
// `cargo run --release --example craftoff [off] [knock] [ram] [wall]`
use accra_phys::layout::*;
use accra_phys::statics::{PRIM_BOX, PRIM_REC};
use accra_phys::Game;
use accra_sea::craft_table as table;

mod pack;

const ROLES: [&str; 10] = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto", "bicycle", "quad"];
const KINDS: [u32; 6] = [table::JET, table::CANOE_SMALL, table::CANOE, table::CANOE_LARGE, table::CANOE_LARGEST, table::FISHING_BOAT];
/// the quad, among the kinds
const QUAD: u32 = 99;
/// how long after they are knocked off nothing of them may be in her any more (s; it is a longer way out of a wide one): they rode in her
fn by(kind: u32) -> f32 { match kind { table::JET | table::CANOE_SMALL | QUAD => 0.65, _ => 0.95 } }
fn json(p: &str) -> serde_json::Value { serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap() }
fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }
/// the ground: land west of x = 0, the sea's bed east of it
fn ground(x: f64) -> f64 { (-x / 20.0).clamp(-6.0, 6.0) }

/// the game on that beach, and the quad's model
fn game() -> (Game, u32) {
    let vj = json(concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/vehicles.json"));
    let mut g = Game::new();
    pack::pack().set_gaits(&mut g);
    g.set_seat_pose(&vj["driver"]["poses"]["rig"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>());
    let (mut models, mut bikes, mut quad) = (Vec::new(), Vec::new(), 0);
    for (i, x) in vj["models"].as_array().unwrap().iter().enumerate() {
        let f = |v: &serde_json::Value, d: f32| v.as_f64().map(|x| x as f32).unwrap_or(d);
        let role = ROLES.iter().position(|r| x["role"].as_str().or(x["name"].as_str()) == Some(r)).unwrap_or(0) as f32;
        let (wh, s) = (&x["wheels"][0], &x["cabin"]["seat"]);
        models.extend([role, f(&x["len"], 4.4), f(&x["wid"], 1.9), f(&x["hgt"], 1.45), f(&wh["axles"][0], 1.3), f(&wh["axles"][1], -1.3), f(&wh["r"], 0.31),
            f(&wh["track"], 0.75), f(&s[0], 0.0), f(&s[1], 0.0), f(&s[2], 0.0), if s.is_array() { 1.0 } else { 0.0 }]);
        let b = x["cabin"]["box"].as_array();
        models.extend((0..7).map(|k| b.filter(|b| b.len() == 7).map(|b| b[k].as_f64().unwrap() as f32).unwrap_or(0.0)));
        let mut rec = [0.0f32; 20];
        if let Some(q) = x.get("quad") {
            quad = i as u32;
            let v = |k: &str| q[k].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>();
            let f = v("foot");
            rec[..6].copy_from_slice(&v("head"));
            rec[6..11].copy_from_slice(&[f[0] + 0.085, f[1] - 0.075, 0.0, 0.0, -f[2]]);
            rec[11..14].copy_from_slice(&v("saddle"));
            rec[14..17].copy_from_slice(&v("grip"));
            rec[17..20].copy_from_slice(&[1.0, q["lean"].as_f64().unwrap() as f32, 1.0]);
        }
        bikes.extend(rec);
    }
    g.set_models(&models);
    g.set_bikes(&bikes);
    g.sea_flat(0.0);
    for k in 0..25u32 {
        let (cx, cz) = ((k % 5) as f64 * 500.0 - 1000.0, (k / 5) as f64 * 500.0 - 1000.0);
        let n = 65usize;
        g.chunk_begin(k + 1, cx, cz, true);
        let h: Vec<f32> = (0..n * n).map(|i| ground(cx - 250.0 + (i % n) as f64 * 7.8125) as f32).collect();
        g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &h);
        g.chunk_end();
    }
    (g, quad)
}
fn run(g: &mut Game, s: f32) { for _ in 0..(s * 120.0) as usize { g.step(false); } }
/// astride or at the helm of a craft (or the quad) at rest on the sand, `x` east; her slot, her half width and half length
fn on(g: &mut Game, quad: u32, kind: u32, x: f64) -> (i32, f64, f64) {
    g.player_spawn(x, ground(x), 6.0, 0.0);
    run(g, 0.5);
    let slot = if kind == QUAD { let s = g.vehicle_spawn(quad, x, ground(x) + 0.3, 0.0, 0.0); g.enter_vehicle(s, true); s } else { g.craft_put(kind, 0, x, ground(x), 0.0, 0.0, true) };
    run(g, 3.0);
    let (half, long) = if kind == QUAD { (0.6, 1.0) } else { let k = table::kind(kind).unwrap(); (k.beam as f64 * 0.5, k.long as f64 * 0.5) };
    (slot, half, long)
}
fn name(kind: u32) -> &'static str { if kind == QUAD { "quad" } else { table::kind(kind).unwrap().name } }
fn afoot(g: &Game) -> bool { let p = g.player(); g.possessed() < 0 && g.craft_doing() == 0 && !g.char_down(p) && g.how(p).0 == 0 }

struct Seen { up: Option<f32>, deep: f32, worst: f32, planks: f32, end: (f32, [f32; 3]) }
/// until they are on their own feet (20 s at most): when, how deep in her any part of them was from `from` s on, where they are then
fn watch(g: &mut Game, slot: i32, from: f32, say: bool) -> Seen {
    let mut s = Seen { up: None, deep: -9.0, worst: 0.0, planks: 0.0, end: (0.0, [0.0; 3]) };
    let mut off = None::<f32>;
    for n in 0..120 * 20 {
        g.step(false);
        let t = n as f32 / 120.0;
        if g.possessed() < 0 && g.craft_doing() == 0 && off.is_none() { off = Some(t); }
        if let (Some(o), Some((d, _))) = (off, g.caught(slot)) { if t - o >= from && g.char_down(g.player()) && d > s.deep { (s.deep, s.worst) = (d, t - o); } }
        if off.is_some() { s.planks = s.planks.max(g.through(slot)); }
        if say && n % 60 == 0 { println!("      {t:.1} s {:?} in her {:.2?}", g.how(g.player()), g.caught(slot)); }
        if afoot(g) { s.up = Some(t - off.unwrap_or(0.0)); break; }
    }
    run(g, 0.3);
    if let Some((d, h)) = g.caught(slot) { s.end = (d, [h.x, h.y, h.z]); }
    s
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let does = |w: &str| args.iter().all(|a| a.parse::<u32>().is_ok()) || args.iter().any(|a| a == w);
    let only: Vec<u32> = args.iter().filter_map(|a| a.parse().ok()).collect();
    let say = std::env::var("SAY").is_ok();
    let kinds: Vec<u32> = KINDS.into_iter().chain([QUAD]).filter(|k| only.is_empty() || only.contains(k)).collect();
    let mut bad = 0;
    let mut fail = |ok: bool, what: &str| if !ok { bad += 1; println!("  WRONG: {what}"); };
    if does("off") { for &kind in &kinds { for lie in 0..4 {
        let (mut g, quad) = game();
        let (slot, half, _) = on(&mut g, quad, kind, -40.0);
        // (heading 0, north: her right is the east. Beside where the rider sits)
        let hips = g.caught(slot).map_or(0.0, |c| c.1.x) as f64;
        let mut dead = vec![];
        for (bit, side) in [(1, -1.0), (2, 1.0)] { if lie & bit != 0 { for (along, off) in [(-0.6, 0.35), (0.4, 0.35), (1.4, 0.35), (-0.1, 0.9), (0.9, 0.9)] {
            let x = -40.0 + side * (half + off);
            dead.push(g.char_spawn(0, 0, x, ground(x), -hips - 0.4 + along * 0.8, 0.0));
        } } }
        // (on their feet first: struck before their first step they landed metres off)
        run(&mut g, 0.5);
        for &w in &dead { g.lies_dead(w); }
        run(&mut g, 3.0);
        let ok = g.exit_vehicle(false);
        let mut s = watch(&mut g, slot, 0.0, say);
        // (off the fishing boat: from her wheel onto her deck, to her rail, F again)
        if g.craft_doing() == 4 {
            for (x, z, n) in [(-1.0, 0.0, 240), (0.0, 1.0, 360)] { for _ in 0..n { g.deck_go(x, z); } }
            if say { println!("      on her deck at {:.2?}", g.sailor_now().map(|s| s.feet)); }
            fail(g.enter_vehicle(slot, false) || g.exit_vehicle(false), "F at her rail did nothing");
            s = watch(&mut g, slot, 0.0, say);
        }
        println!("{} F, {}: on their feet {}, in her {:.2} m at most, then {:.2} from her, hips {:.2?}", name(kind), ["nobody by", "one on the left", "one on the right", "on both sides"][lie],
            s.up.map_or("NEVER".into(), |t| format!("{t:.1} s after")), s.deep, -s.end.0, s.end.1);
        fail(ok, "F did nothing");
        fail(s.up.is_some() && s.end.0 < 0.01, "not on their feet clear of her");
        let on = g.treads();
        if lie > 0 { println!("    {:.2} m from the nearest who lies there", -on); }
        fail(on < 0.05, "on top of who lies there");
    } } }
    if does("knock") { for &kind in &kinds { for (what, v) in [("dropped", [0.0f32, 0.0, 0.0]), ("left", [-1.5, 0.5, 0.0]), ("right", [1.5, 0.5, 0.0]), ("ahead", [0.0, 0.5, -2.5]), ("back", [0.0, 0.5, 2.5])] {
        let (mut g, quad) = game();
        let (slot, ..) = on(&mut g, quad, kind, -40.0);
        // (physics' z is the city's with its sign turned)
        g.char_knock(g.player(), 0.0, 0.0, 0.0, v[0], v[1], -v[2]);
        let s = watch(&mut g, slot, by(kind), say);
        println!("{} knocked, {what}: on their feet {}, in her {:.2} m at most (at {:.1} s), through her planks {:.2} m down, then {:.2} from her, hips {:.2?}", name(kind), s.up.map_or("NEVER".into(), |t| format!("{t:.1} s after")), s.deep, s.worst, s.planks, -s.end.0, s.end.1);
        fail(s.deep < 0.04, "a part of them in her");
        fail(s.up.is_some() && s.end.0 < 0.01, "not on their feet clear of her");
    } } }
    for (what, wall) in [("ram", false), ("wall", true)] { if does(what) { for &kind in kinds.iter().filter(|&&k| k != QUAD) { for (far, skew) in [(25.0f64, 0.0f32), (60.0, 0.0), (120.0, 0.0), (120.0, 0.25)] {
        let (mut g, _) = game();
        let k = table::kind(kind).unwrap();
        let out = far.min(if kind == table::CANOE_SMALL { 30.0 } else { 130.0 }) + k.long as f64 * 0.5;
        let z = out * -(skew.tan() as f64);
        let slot = g.craft_put(kind, 0, out, 0.0, z, 1.5 * std::f32::consts::PI + skew, true);
        run(&mut g, 0.5);
        if wall {
            // (a low wall across the sand)
            g.chunk_begin(90, 0.0, 0.0, true);
            let mut r = [0.0f32; PRIM_REC];
            r[..7].copy_from_slice(&[PRIM_BOX as f32, -7.0, 0.0, ground(-7.0) as f32 + 0.3, 0.2, 9.0, 0.5]);
            r[8] = 99.0;
            g.chunk_prims(&r);
            g.chunk_end();
        } else { for (x, z) in [(-4.0, 0.0), (-6.0, 0.5), (-6.5, -0.5)] { g.char_spawn(0, 0, x, ground(x), z, 1.57); } }
        input(&g, IN_THROTTLE, 1.0);
        let (mut fast, mut jerk, mut was, mut t, mut still) = (0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
        while t < 60.0 && g.possessed() == slot && still < 1.5 {
            g.step(false);
            t += 1.0 / 120.0;
            g.vehicle_velocity(slot);
            let v = g.scratch(0).hypot(g.scratch(2)) as f32;
            if t > 0.1 && was - v > jerk { jerk = was - v; if say && jerk > 1.0 { println!("      {t:.2} s {was:.1} to {v:.1} m/s, jolt {:.1}", g.boat_of(slot).unwrap().jolt); } }
            if v < 0.1 && t > 3.0 { still += 1.0 / 120.0 } else { still = 0.0 }
            fast = fast.max(v);
            was = v;
        }
        input(&g, IN_THROTTLE, 0.0);
        g.vehicle_pos(slot);
        let at = g.scratch(0);
        if g.possessed() == slot { println!("{} {what} from {far} m: {:.0} km/h, at most {jerk:.1} m/s in a step, still on her at {at:.1}", name(kind), fast * 3.6); continue; }
        let s = watch(&mut g, slot, by(kind), say);
        println!("{} {what} from {far} m: {:.0} km/h, {jerk:.1} m/s in a step, thrown at {at:.1}: on their feet {}, in her {:.2} m at most (at {:.1} s), through her planks {:.2} m down, then {:.2} from her, hips {:.2?}", name(kind), fast * 3.6,
            s.up.map_or("NEVER".into(), |t| format!("{t:.1} s after")), s.deep, s.worst, s.planks, -s.end.0, s.end.1);
        fail(s.deep < 0.04, "a part of them in her");
        fail(s.up.is_some() && s.end.0 < 0.01, "not on their feet clear of her");
    } } } }
    println!("{}", if bad > 0 { format!("{bad} WRONG") } else { "all right".into() });
    std::process::exit((bad > 0) as i32);
}
