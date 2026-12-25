// A craft ridden by the player (src/craft_ride.rs), set up as the game worker does it, on a beach that falls 1 in 20 to six metres: each kind walked to
// from the sand and got into, driven off and round, the rider's hands and feet on their places all the while, off her again; a placed one taken and given
// back; the wheel left and the deck walked while she goes; one pushed off the sand by hand; one turned over throws who rides her.
// `cargo run --release --example craft [kinds…]`
use accra_phys::craft_ride::Doing;
use accra_phys::layout::*;
use accra_phys::Game;
use accra_sea::craft_table as table;
use rapier3d::prelude::Vector;

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }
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
fn pos(g: &mut Game, slot: i32) -> [f64; 3] { g.vehicle_pos(slot); [g.scratch(0), g.scratch(1), g.scratch(2)] }
fn gap(g: &mut Game) -> [f64; 4] { if g.pg_craft_gap() { std::array::from_fn(|k| g.scratch(k)) } else { [9.0; 4] } }

/// the way on her deck from one place to another round what stands there (squares of 8 cm): whether there is one, and its corners
fn way(k: &table::Kind, from: [f32; 2], to: [f32; 2]) -> Option<Vec<[f32; 2]>> {
    const C: f32 = 0.08;
    let cell = |p: [f32; 2]| [(p[0] / C).round() as i32, (p[1] / C).round() as i32];
    let (a, b) = (cell(from), cell(to));
    let mut came = std::collections::HashMap::from([(a, a)]);
    let mut list = std::collections::VecDeque::from([a]);
    while let Some(c) = list.pop_front() {
        if (c[0] - b[0]).abs() + (c[1] - b[1]).abs() <= 1 {
            let (mut out, mut c) = (vec![], c);
            while c != a { out.push([c[0] as f32 * C, c[1] as f32 * C]); c = came[&c]; }
            out.reverse();
            return Some(out);
        }
        for d in [[1, 0], [-1, 0], [0, 1], [0, -1]] {
            let n = [c[0] + d[0], c[1] + d[1]];
            if came.contains_key(&n) || !accra_phys::craft_ride::deck_free(k, n[0] as f32 * C, n[1] as f32 * C) { continue; }
            came.insert(n, c);
            list.push_back(n);
        }
    }
    None
}
/// flat out at the beach, the key held for as long again once she is on it: how far up she goes, how she lies, does anything throw or lift her
fn beach(kinds: &[u32]) -> i32 {
    let mut bad = 0;
    for kind in [table::JET, table::CANOE_SMALL, table::CANOE, table::CANOE_LARGE, table::CANOE_LARGEST, table::FISHING_BOAT].into_iter().filter(|k| kinds.is_empty() || kinds.contains(k)) {
        let k = table::kind(kind).unwrap();
        for skew in [0.0f32, 0.6, 1.2] {
            let mut g = game();
            let out = if kind == table::CANOE_SMALL { 30.0 } else { 130.0 };
            // (heading 270: ashore)
            let slot = g.craft_put(kind, 0, out, 0.0, 0.0, 1.5 * std::f32::consts::PI + skew, true);
            run(&mut g, 0.5);
            input(&g, IN_THROTTLE, 1.0);
            let (mut hit, mut fast, mut lift, mut tip, mut deep, mut off, mut far, mut last) = (None, 0.0f32, 0.0f32, [0.0f32; 2], 0.0f64, None, out, 0.0f32);
            let (mut was, mut still, mut jumps) = (pos(&mut g, slot), 0.0f32, 0.0f32);
            for n in 0..120 * 150 {
                g.step(false);
                let t = n as f32 / 120.0;
                let at = pos(&mut g, slot);
                let v = [0, 1, 2].map(|i| ((at[i] - was[i]) * 120.0) as f32);
                let speed = (v[0] * v[0] + v[2] * v[2]).sqrt();
                was = at;
                if n < 2 { continue; }
                let q = g.hull_turn(slot);
                let (bow, up) = (q * Vector::X, q * Vector::Y);
                let b = g.boat_of(slot).unwrap();
                if b.beds > 0.05 && hit.is_none() { hit = Some((t, last)); }
                jumps = jumps.max(if n > 60 { (speed - last).abs() } else { 0.0 });
                last = speed;
                fast = fast.max(speed);
                if hit.is_some() {
                    lift = lift.max((at[1] - ground(at[0])) as f32);
                    tip = [tip[0].max(bow.y.abs()), tip[1].max(1.0 - up.y)];
                    // (her keel's lowest against the sand, amidships)
                    deep = deep.min(at[1] - ground(at[0]));
                }
                far = far.min(at[0]);
                if off.is_none() && g.craft_doing() != 2 && g.craft_doing() != 3 { off = Some(t); }
                if speed < if k.drive.is_some() { 0.05 } else { 0.2 } { still += 1.0 / 120.0; } else { still = 0.0; }
                if still > 3.0 { break; }
            }
            let up = g.hull_turn(slot) * Vector::Y;
            let (vy, at) = (g.boat_of(slot).unwrap().engine, pos(&mut g, slot));
            println!("{} at {:.0} deg: {:.0} km/h, on the sand {}, {:.1} m up it past the water's edge, her middle {:.2} to {:.2} m over the sand, bow up or down {:.0} deg, over {:.0} deg; lies at {:.0} deg, still {still:.0} s, engine {vy:.1}; the most in one step {jumps:.2} m/s; {}",
                k.name, skew.to_degrees(), fast * 3.6, hit.map_or("never".into(), |h| format!("after {:.1} s at {:.0} km/h", h.0, h.1 * 3.6)), -far, deep, lift, tip[0].asin().to_degrees(), (1.0 - tip[1]).acos().to_degrees(), up.y.acos().to_degrees(), off.map_or("the rider stays".into(), |t| format!("the rider off her at {t:.1} s")));
            let _ = at;
            if still < 1.0 { bad += 1; println!("  WRONG: she does not come to rest"); }
            if up.y < 0.7 { bad += 1; println!("  WRONG: she lies on her side"); }
        }
    }
    println!("{}", if bad > 0 { format!("{bad} WRONG") } else { "all right".into() });
    bad
}

/// how much room is between a limb from `a` to `b` (its half width `r`) and the beams across her (9 cm square, over all her width): m, below 0 into one
fn off_beams(beams: &[(f64, f64, f64); 2], a: Vector, b: Vector, r: f32) -> [f32; 2] {
    beams.map(|(x, y, _)| (0..=24).map(|i| { let p = a.lerp(b, i as f32 / 24.0); ((p.x + x as f32).abs() - 0.045).max(0.0).hypot(((p.y - y as f32).abs() - 0.045).max(0.0)) - r }).fold(9.0, f32::min))
}
/// at the tiller of the canoes with an outboard: the arm, the trunk and the thighs against the two beams the motor hangs from, straight ahead and hard over
fn arm() -> i32 {
    use accra_phys::anim::*;
    let mut bad = 0;
    for kind in [table::CANOE, table::CANOE_LARGE, table::CANOE_LARGEST] {
        let (k, beams) = (table::kind(kind).unwrap(), accra_sea::craft::motor_beams(kind).unwrap());
        println!("{}: beams {:.2?}, seat {:.2?}, hand {:.2?}", k.name, beams, k.seats[0].at, k.seats[0].hands[1].unwrap());
        let mut rolls = [0.0f32; 3];
        for (n, helm) in [0.0f32, 1.0, -1.0].into_iter().enumerate() {
            let mut g = game();
            let slot = g.craft_put(kind, 0, 300.0, 0.0, 0.0, 1.0, true);
            run(&mut g, 1.0);
            input(&g, IN_THROTTLE, 0.6);
            input(&g, IN_STEER, helm);
            run(&mut g, 4.0);
            let mut least = [9.0f32; 5];
            let mut far = 0.0f64;
            for _ in 0..240 {
                g.step(false);
                let p = g.craft_joints().unwrap().0;
                let e = [(UARM_R, FARM_R, 0.045), (FARM_R, HAND_R, 0.04), (SPINE, CHEST, 0.1), (CHEST, NECK, 0.11), (HIPS, SPINE, 0.1)];
                for (l, (a, b, r)) in least.iter_mut().zip(e) { *l = l.min(off_beams(&beams, p[a], p[b], r).into_iter().fold(9.0, f32::min)); }
                far = far.max(gap(&mut g)[3].max(gap(&mut g)[2]));
            }
            let p = g.craft_joints().unwrap().0;
            println!("  helm {helm:+.0}: room (cm) upper arm {:.0} forearm {:.0} trunk {:.0} chest {:.0} loins {:.0}; shoulder {:.2} elbow {:.2} wrist {:.2} hips {:.2} chest {:.2} neck {:.2}; hands off by {:.0} cm, wrist {:.0?}, palm {:.2}", least[0] * 100.0, least[1] * 100.0, least[2] * 100.0, least[3] * 100.0, least[4] * 100.0,
                p[UARM_R], p[FARM_R], p[HAND_R], p[HIPS], p[CHEST], p[NECK], far * 100.0, g.wrists()[1], g.palms()[1]);
            // (what is asked about is thicker than most people are there: two centimetres of it are air, or give)
            if least.iter().any(|l| *l < -0.025) { bad += 1; println!("  WRONG: through a beam"); }
            // (from above, the wrist no further bent than one holds it for an hour)
            let (bent, palm) = (g.wrists()[1], g.palms()[1]);
            rolls[n] = bent[1];
            if bent[0] > 45.0 || palm.y > 0.0 { bad += 1; println!("  WRONG: the hand on the tiller from below, or its wrist bent hard"); }
            let _ = slot;
        }
        if rolls.iter().any(|r| r * rolls[0] < 0.0) { bad += 1; println!("  WRONG: the hand turns over as the helm goes over: {rolls:.0?}"); }
    }
    println!("{}", if bad > 0 { format!("{bad} WRONG") } else { "all right".into() });
    bad
}

/// the paddler's strokes ahead, astern and round: the fists against their own face (a head's middle to a fist's: 19 cm is touching)
fn stroke() -> i32 {
    use accra_phys::anim::*;
    let mut bad = 0;
    for (what, on, steer) in [("ahead", 1.0f32, 0.0f32), ("ahead, to the right", 1.0, 0.9), ("ahead, to the left", 1.0, -0.9), ("astern", -1.0, 0.0)] {
        let mut g = game();
        let slot = g.craft_put(table::CANOE_SMALL, 0, 300.0, 0.0, 0.0, 1.0, true);
        run(&mut g, 1.0);
        input(&g, if on > 0.0 { IN_THROTTLE } else { IN_BRAKE }, 1.0);
        input(&g, IN_STEER, steer);
        run(&mut g, 2.0);
        let (mut near, mut arm, mut off, mut most, mut was) = ([9.0f32; 2], [9.0f32; 2], 0.0f64, 0.0f32, None::<Vec<Vector>>);
        for _ in 0..1200 {
            g.step(false);
            let p = g.craft_joints().unwrap().0;
            let head = p[HEAD] + (p[HEAD] - p[NECK]).normalize() * 0.08 + Vector::X * 0.02;
            for (j, (f, h)) in [(FARM_L, HAND_L), (FARM_R, HAND_R)].into_iter().enumerate() {
                let way = (p[h] - p[f]).normalize();
                near[j] = near[j].min((p[h] + way * 0.08 - head).length());
                arm[j] = arm[j].min((0..=8).map(|i| (p[f].lerp(p[h], i as f32 / 8.0) - head).length()).fold(9.0, f32::min));
            }
            off = off.max(gap(&mut g)[2]).max(gap(&mut g)[3]);
            if let Some(w) = &was { most = most.max([HAND_L, HAND_R, FARM_L, FARM_R, HEAD].iter().map(|&k| (p[k] - w[k]).length() * 120.0).fold(0.0, f32::max)); }
            was = Some(p);
        }
        println!("{what}: a fist {:.0} / {:.0} cm from the head's middle at the nearest, a forearm {:.0} / {:.0}; hands off by {:.0} cm; the fastest joint {most:.1} m/s; {:.1} m/s", near[0] * 100.0, near[1] * 100.0, arm[0] * 100.0, arm[1] * 100.0, off * 100.0, g.vehicle_speed(slot));
        if near.iter().chain(&arm).any(|d| *d < 0.19) { bad += 1; println!("  WRONG: a hand in the face"); }
        if most > 8.0 { bad += 1; println!("  WRONG: a joint jumps"); }
    }
    println!("{}", if bad > 0 { format!("{bad} WRONG") } else { "all right".into() });
    bad
}

fn main() {
    if std::env::args().nth(1).as_deref() == Some("stroke") { std::process::exit(stroke().min(1)); }
    if std::env::args().nth(1).as_deref() == Some("arm") { std::process::exit(arm().min(1)); }
    if std::env::args().nth(1).as_deref() == Some("beach") { std::process::exit(beach(&std::env::args().skip(2).filter_map(|a| a.parse().ok()).collect::<Vec<_>>()).min(1)); }
    let only: Vec<u32> = std::env::args().skip(1).filter_map(|a| a.parse().ok()).collect();
    let mut bad = 0;
    let mut fail = |ok: bool, what: &str| if !ok { bad += 1; println!("  WRONG: {what}"); };
    let model = 1; // (after the one row of set_models)
    // ---- called one after another at one place: none lies in another
    {
        let mut g = game();
        let mut at = vec![];
        for kind in [4u32, 5, 0, 8, 7] {
            let slot = g.vehicle_spawn(model + kind, 60.0, 0.0, 0.0, 0.4);
            at.push((slot, table::kind(kind).unwrap(), pos(&mut g, slot)));
        }
        let mut near = f32::MAX;
        for i in 0..at.len() { for j in 0..i {
            // (all lie one way: along it and across it)
            let (dx, dz) = ((at[i].2[0] - at[j].2[0]) as f32, (at[i].2[2] - at[j].2[2]) as f32);
            let (s, c) = 0.4f32.sin_cos();
            let (a, r) = ((dx * s - dz * c).abs() - (at[i].1.long + at[j].1.long) * 0.5, (dx * c + dz * s).abs() - (at[i].1.beam + at[j].1.beam) * 0.5);
            near = near.min(a.max(r));
        } }
        println!("five called at one place: {near:.2} m between the nearest two; {:?}", at.iter().map(|a| (a.2[0] as i32, a.2[2] as i32)).collect::<Vec<_>>());
        fail(near > 0.1, "one was called into another");
    }
    // ---- into the long canoes from the sand by their bows: over her side there, along her thwarts, down at the motor
    for kind in [0u32, 6, 7] {
        let k = table::kind(kind).unwrap();
        let mut g = game();
        // (the sand is there first: called with it, she fell through it and they stepped down into her)
        g.player_spawn(-30.0, ground(-30.0), 8.0, 1.0);
        run(&mut g, 1.0);
        let slot = g.vehicle_spawn(model + kind, -30.0, ground(-30.0), 0.0, std::f32::consts::FRAC_PI_2);
        let (x, z) = (-30.0 + k.long as f64 * 0.3, k.beam as f64 * 0.5 + 0.6);
        g.player_spawn(x, ground(x), z, 1.0);
        run(&mut g, 2.0);
        fail(g.enter_vehicle(slot, false), "F did nothing");
        let (mut foot, mut still, mut stood, mut heel) = ([0.0f32, 9.0, 0.0], [0i32; 2], 0, [0.0f32; 2]);
        // (sitting down: how far a foot is through her planks, how fast it goes; from the end of the walk on)
        let (mut sits, mut out, mut quick) = (false, -9.0f32, 0.0f32);
        println!("{}: she heels {:.1} before", k.name, (g.hull_turn(slot) * rapier3d::prelude::Vector::Z).y.asin().to_degrees());
        let (mut t, mut was, mut most, mut low, mut seen) = (0.0f32, None::<([rapier3d::prelude::Vector; 3], f32)>, [0.0f32; 2], 9.0f32, [f32::MAX, f32::MIN]);
        while g.possessed() != slot && t < 20.0 && g.craft_doing() != 0 {
            g.step(false);
            t += 1.0 / 120.0;
            let lies = (g.hull_turn(slot) * rapier3d::prelude::Vector::Z).y.asin().to_degrees();
            heel = [heel[0].min(lies), heel[1].max(lies)];
            if std::env::var("HEEL").is_ok() && (t * 120.0) as i32 % 12 == 0 { let up = pos(&mut g, slot)[1]; println!("      {t:.2} {:?} heels {lies:.1} beds {:.2} at {:.2?} up {:.2}", g.sailor_now().map(|s| s.doing), g.boat_of(slot).unwrap().beds, g.boat_of(slot).unwrap().aboard[0].0, up); }
            if let Some(n) = g.craft_drawn() {
                if let Some(w) = was {
                    most[0] = most[0].max((n.0[0] - w.0[0]).length() * 120.0);
                    if (n.0[0] - w.0[0]).length() * 120.0 > 3.6 { println!("    {t:.2} s: {:?}, hips {:.3?} to {:.3?}", g.sailor_now().map(|s| (s.doing, s.t)), w.0[0], n.0[0]); }
                    most[1] = most[1].max(((n.1 - w.1 + 9.4248).rem_euclid(6.2832) - 3.1416).abs() * 120.0);
                    if ((n.1 - w.1 + 9.4248).rem_euclid(6.2832) - 3.1416).abs() * 120.0 > 14.0 { println!("    {t:.2} s: {:?}, turned {:.2} to {:.2}", g.sailor_now().map(|s| (s.doing, s.t)), w.1, n.1); }
                }
                sits |= g.sailor_now().is_some_and(|s| s.doing == Doing::Along);
                if let Some(w) = was.filter(|_| sits && g.sailor_now().is_some_and(|s| s.doing != Doing::Along)) { for j in [1, 2] {
                    let (p, sole) = (n.0[j], n.0[j].y - 0.08);
                    quick = quick.max((n.0[j] - w.0[j]).length() * 120.0);
                    let c = k.section(p.x);
                    let through = p.z.abs() + 0.04 - k.half_at(&c, (sole - 0.04).min(c.side - 0.02)) * 0.94;
                    if sole < c.side + 0.03 { out = out.max(through); }
                    if std::env::var("TRACE").is_ok() && (t * 120.0) as i32 % 6 == 0 { println!("      {t:.2} {:?} foot {j} {p:.2?} her side's top {:.2}, through her {through:.2}, hips {:.2?} turned {:.2}", g.sailor_now().map(|s| s.doing), c.side, n.0[0], n.1); }
                } }
                if g.sailor_now().is_some_and(|s| s.doing == Doing::Along) {
                    low = low.min(n.0[1].y.min(n.0[2].y));
                    if let Some(w) = was.filter(|_| g.sailor_now().unwrap().t > 0.5) { for j in [1, 2] {
                        // (a foot that is still stands on a thwart or on her side; one that goes is over what lies under it)
                        let (p, fast) = (n.0[j], (n.0[j] - w.0[j]).length() * 120.0);
                        let ankle = p.y - 0.08;
                        let hull = table::canoe_hull(kind).unwrap();
                        let [half, top] = hull.section(0.5 - p.x as f64 / hull.long, 0.0).map(|v| v as f32);
                        let under = if p.z.abs() > half * 0.94 - 0.03 { top + 0.055 } else { [-0.05, 0.0, 0.1].map(|d| table::tread(kind, p.x - d, p.z)).into_iter().fold(0.0, f32::max) };
                        foot[2] = foot[2].max(fast);
                        still[j - 1] = if fast < 0.06 { still[j - 1] + 1 } else { if still[j - 1] > 12 { stood += 1; } 0 };
                        if still[j - 1] > 6 { foot[0] = foot[0].max((ankle - under).abs()); }
                        foot[1] = foot[1].min(ankle - under);
                        if std::env::var("TRACE").is_ok() && (t * 120.0) as i32 % 6 == 0 { println!("      {t:.2} foot {j} {p:.2?} over it {:.2}, {fast:.1} m/s, hips {:.2?} still {}, she heels {:.1}", ankle - under, n.0[0], still[j - 1], (g.hull_turn(slot) * rapier3d::prelude::Vector::Z).y.asin().to_degrees()); }
                    } }
                }
                seen = [seen[0].min(n.0[0].x), seen[1].max(n.0[0].x)];
                was = Some(n);
            }
        }
        println!("{} from the sand by her bow: at the motor after {t:.1} s, along her from {:.1} to {:.1}, the hips at most {:.1} m/s, turned {:.0} rad/s, an ankle no lower than {low:.2} m on her thwarts", k.name, seen[1], seen[0], most[0], most[1]);
        println!("    {stood} footfalls, each within {:.0} mm of a thwart or her side's top; a foot goes no nearer than {:.0} mm to what it passes over, at most {:.1} m/s; she heels {:.1} to {:.1} degrees under them", foot[0] * 1000.0, foot[1] * 1000.0, foot[2], heel[0], heel[1]);
        println!("    sitting down a foot comes no nearer than {:.0} mm to her planks, at most {quick:.1} m/s", -out * 1000.0);
        fail(out < 0.01 && quick < 6.0, "a foot through her side as they sit down");
        fail(heel[1] - heel[0] < 2.0, "she rocks on the sand");
        fail(stood >= 4 && foot[0] < 0.015 && foot[1] > -0.015 && foot[2] < 7.0, "a foot on the air or through a thwart");
        fail(g.possessed() == slot && most[0] < 3.6 && most[1] < 16.0 && low > k.floor + 0.2, "not there, or they jump");
    }
    for kind in [4u32, 5, 0, 6, 7, 8] {
        if !only.is_empty() && !only.contains(&kind) { continue; }
        let k = table::kind(kind).unwrap();
        println!("{}", k.name);
        // ---- from the sand: her stern in the shallows, the player on the beach
        let mut g = game();
        let x0 = 20.0 * (k.water as f64 + 0.35) + k.long as f64 * 0.5;
        let slot = g.vehicle_spawn(model + kind, x0, 0.0, 0.0, std::f32::consts::FRAC_PI_2);
        fail(slot >= 0, "no slot");
        let z = k.beam as f64 * 0.5 + 1.8;
        g.player_spawn(-1.0, ground(-1.0), z, 1.0);
        run(&mut g, 3.0);
        let p = pos(&mut g, slot);
        // (F from where it finds her: walked up to first)
        let mut t = 0.0;
        while g.nearest_vehicle(2.5) != slot && t < 40.0 {
            g.player_spawn(-1.0 + t as f64, ground(-1.0 + t as f64), z, 1.0);
            run(&mut g, 0.1);
            t += 0.5;
        }
        println!("  lies at {:.2} {:.2} {:.2}; F finds her from x {:.1}", p[0], p[1], p[2], -1.0 + t);
        fail(g.enter_vehicle(slot, false), "F did nothing");
        let mut t = 0.0;
        // (and nothing of them jumps on the way in: the hips no faster than somebody shifts, nobody whirled round)
        let (mut was, mut most, mut whirl, mut went) = (None::<([rapier3d::prelude::Vector; 3], f32)>, [0.0f32; 2], 0.0f32, 0.0f32);
        while g.possessed() != slot && t < 16.0 {
            g.step(false);
            t += 1.0 / 120.0;
            if let Some(n) = g.craft_drawn() {
                if let Some(w) = was {
                    most[0] = most[0].max((n.0[0] - w.0[0]).length() * 120.0);
                    most[1] = most[1].max((n.0[1] - w.0[1]).length().max((n.0[2] - w.0[2]).length()) * 120.0);
                    if (n.0[1] - w.0[1]).length().max((n.0[2] - w.0[2]).length()) * 120.0 > 9.0 { println!("    {t:.2} s: {:?}, feet {:.2?} {:.2?} to {:.2?} {:.2?}", g.sailor_now().map(|s| (s.doing, s.t)), w.0[1], w.0[2], n.0[1], n.0[2]); }
                    whirl = whirl.max(((n.1 - w.1 + 9.4248).rem_euclid(6.2832) - 3.1416).abs() * 120.0);
                    went += (n.0[0] - w.0[0]).length();
                }
                was = Some(n);
            }
            if g.craft_doing() == 4 { break; }
            fail(g.craft_doing() != 0 || g.possessed() == slot, "gave up");
            if g.craft_doing() == 0 { break; }
        }
        println!("  {} after {t:.1} s", if g.craft_doing() == 4 { "on her deck" } else { "at the helm" });
        println!("  the hips went {went:.1} m, at most {:.1} m/s, a foot {:.1} m/s, turned at most {whirl:.0} rad/s", most[0], most[1]);
        fail(most[0] < 3.6 && most[1] < 9.0 && whirl < 16.0, "they jump on the way in");
        if g.possessed() != slot { fail(kind == table::FISHING_BOAT, "not at the helm"); }
        if kind == table::FISHING_BOAT {
            fail(g.craft_doing() == 4, "not on her deck");
            println!("  doing {}", g.craft_doing());
            // forward to the wheel by the keys: which way that is on the screen we do not know here, so by the four, whichever nears it
            let wheel = k.seats[0].at;
            let mut t = 0.0;
            // (round what stands on her, step by step; and her stern can be reached too)
            let from = g.sailor_now().map_or([0.0; 2], |s| [s.feet.x, s.feet.z]);
            let path = way(k, from, [wheel[0], wheel[2]]);
            fail(path.is_some() && way(k, from, [-3.2, 0.0]).is_some() && way(k, from, [1.5, 1.2]).is_some(), "no way about her deck");
            println!("  on her deck at {from:.2?}");
            for p in path.unwrap_or_default() {
                for _ in 0..60 {
                    let Some(s) = g.sailor_now() else { break };
                    let d = [p[0] - s.feet.x, p[1] - s.feet.z];
                    if s.doing != Doing::Deck || d[0].hypot(d[1]) < 0.05 { break; }
                    let n = d[0].hypot(d[1]);
                    g.deck_go(d[0] / n * 1.4, d[1] / n * 1.4);
                    t += 1.0 / 120.0;
                }
            }
            fail(g.enter_vehicle(slot, false), "F at the wheel did nothing");
            run(&mut g, 0.2);
            println!("  at the wheel after {t:.1} s of walking: {}", g.possessed() == slot);
            fail(g.possessed() == slot, "not at the wheel");
        }
        run(&mut g, 1.0);
        let still = gap(&mut g);
        // ---- her legs in her: no shoe, knee or hip through her planks, at rest or under way
        let mut through = g.craft_legs();
        if let Some((o, h)) = through { println!("  at rest past her planks (shoes, knees, hips; below 0: room): {:.0?} cm; the soles {:.0?} cm over them", o.map(|x| x * 100.0), h.map(|x| x * 100.0)); }
        println!("  wrists at rest (bent, turned, deg): {:.0?}", g.wrists());
        let mut most = [[0.0f32; 2]; 2];
        // ---- off the sand, out, and round
        input(&g, IN_THROTTLE, 1.0);
        let (mut worst, mut top, mut t) = ([0.0f64; 4], 0.0f32, 0.0);
        let watch = |g: &mut Game, worst: &mut [f64; 4]| { let w = gap(g); if w[0] < 8.0 { for k in 0..4 { worst[k] = worst[k].max(w[k]); } } };
        while t < 22.0 { run(&mut g, 0.05); watch(&mut g, &mut worst);
            if let (Some(a), Some(b)) = (through.as_mut(), g.craft_legs()) { for k in 0..3 { a.0[k] = a.0[k].max(b.0[k]); } }
            for (m, w) in most.iter_mut().zip(g.wrists()) { for k in 0..2 { m[k] = m[k].max(w[k].abs()); } } top = top.max(g.vehicle_speed(slot)); t += 0.05; }
        let out = pos(&mut g, slot);
        input(&g, IN_STEER, 0.8);
        t = 0.0;
        while t < 12.0 { run(&mut g, 0.05); watch(&mut g, &mut worst); t += 0.05; }
        input(&g, IN_STEER, 0.0);
        println!("  wrists under way at most (bent, turned, deg): {most:.0?}");
        println!("  out to x {:.0} at {top:.1} m/s; hands and feet off their places by at most {:.0?} cm (still: {:.0?})", out[0], worst.map(|w| w * 100.0), still.map(|w| w * 100.0));
        if let Some((o, _)) = through { println!("  under way past her planks at most: {:.0?} cm", o.map(|x| x * 100.0)); fail(o.iter().all(|x| *x < 0.01), "a leg through her planks"); }
        fail(out[0] > x0 + 8.0, "did not get away from the shore");
        fail(g.possessed() == slot, "fell off");
        fail(worst.iter().all(|w| *w < 0.09), "a hand or a foot off its place");
        // ---- off her
        if kind == table::FISHING_BOAT {
            fail(g.exit_vehicle(false), "could not leave the wheel");
            run(&mut g, 4.0);
            println!("  the wheel left: doing {}, she goes on at {:.1} m/s", g.craft_doing(), g.vehicle_speed(slot));
            fail(g.craft_doing() == 4 && g.vehicle_speed(slot) > 1.0, "not on her deck, or she stopped");
            // one way held: out of the wheelhouse past its door ajar, aft as far as she goes; then forward again
            for (x, z) in [(-1.4, 0.0), (1.4, 0.0), (0.0, 1.4), (0.0, -1.4), (-1.4, 0.0)] {
                for _ in 0..(8.0 * 120.0) as usize { g.deck_go(x, z); }
                let at = g.sailor_now().map_or([9.0; 2], |s| [s.feet.x, s.feet.z]);
                println!("  one key held ({x}, {z}): to {at:.2?}");
                if x < 0.0 { fail(at[0] < -2.2, "stuck on the way aft"); }
            }
            while g.sailor_now().is_some_and(|s| s.feet.x < 0.4) && g.craft_doing() == 4 {
                let from = g.sailor_now().map_or([0.0; 2], |s| [s.feet.x, s.feet.z]);
                let Some(path) = way(k, from, [k.seats[0].at[0], k.seats[0].at[2]]) else { fail(false, "no way back to the wheel"); break };
                for p in path { for _ in 0..60 { let Some(s) = g.sailor_now() else { break }; let d = [p[0] - s.feet.x, p[1] - s.feet.z]; let n = d[0].hypot(d[1]); if n < 0.05 { break; } g.deck_go(d[0] / n * 1.4, d[1] / n * 1.4); } }
            }
            fail(g.enter_vehicle(slot, false), "F again did nothing");
            run(&mut g, 0.5);
            fail(g.possessed() == slot, "not back at the wheel");
            g.exit_vehicle(true);
        } else {
            fail(g.exit_vehicle(false), "could not get off");
        }
        run(&mut g, 1.2);
        fail(g.craft_doing() == 0 && g.possessed() < 0, "still on her");
        g.char_pos(g.player());
        println!("  off her: the player at {:.1} {:.1} {:.1}, she at {:.1?}", g.scratch(0), g.scratch(1), g.scratch(2), { let who = [g.scratch(0), g.scratch(1), g.scratch(2)]; let _ = who; pos(&mut g, slot) });
    }
    // ---- a placed one taken
    let mut g = game();
    g.set_crafts(&[77.0, 5.0, 2.0, 40.0, -0.1, 0.0, 0.4, 0.05]);
    g.player_spawn(40.0, 0.0, 2.0, 0.0);
    g.step(true);
    let s = g.nearest_vehicle(2.5);
    println!("a placed canoe taken: slot {s}");
    fail(s >= 0, "a placed craft was not found");
    fail(g.nearest_vehicle(2.5) == s, "found twice");
    // ---- one called where a placed one lies: beside it, not through it
    let mut g = game();
    g.set_crafts(&[77.0, 7.0, 0.0, 60.0, -0.6, 0.0, 0.4, 0.0]);
    g.player_spawn(60.0, 0.0, 2.0, 0.0);
    g.step(true);
    let s = g.vehicle_spawn(model + 8, 60.0, 0.0, 0.0, 0.4);
    let at = pos(&mut g, s);
    // (aside of her, by the heading they both have)
    let aside = ((at[0] as f64 - 60.0) * 0.4f64.cos() + at[2] as f64 * 0.4f64.sin()).abs() as f32;
    let need = (table::kind(7).unwrap().beam + table::kind(8).unwrap().beam) * 0.5;
    println!("the fishing boat called where the purse-seiner lies placed: {aside:.1} m aside of her, {need:.1} needed");
    fail(aside > need, "one through the other");
    // ---- pushed off by hand
    for kind in [5u32, 4, 0, 6, 7] {
        if !only.is_empty() && !only.contains(&kind) { continue; }
        let k = table::kind(kind).unwrap();
        // (straight behind her; and off to one side of her stern, the eye half askew: he walked off round her stem so)
        for (aside, askew) in [(0.0, 0.0), (0.25, 0.45), (-0.15, -0.35)] {
        let mut g = game();
        let slot = g.vehicle_spawn(model + kind, k.long as f64 * 0.5 + 0.6, -k.long as f64 / 40.0 + 0.3, 0.0, std::f32::consts::FRAC_PI_2);
        g.player_spawn(-0.2, 0.1, aside, std::f32::consts::FRAC_PI_2 + askew);
        run(&mut g, 2.0);
        let a = pos(&mut g, slot);
        input(&g, IN_MOVE_Y, 1.0);
        for _ in 0..7 { run(&mut g, 2.0); if std::env::var("PUSH").is_ok() { println!("    {}", g.pushed()); } }
        let b = pos(&mut g, slot);
        println!("{} pushed by hand from {aside} m aside, {askew} rad askew: {:.1} m in 14 s, now {}", k.name, b[0] - a[0], if g.craft_doing() == 0 { "on foot" } else { "aboard" });
        fail(b[0] - a[0] > 1.0, "she did not move");
        }
    }
    // ---- turned over
    let mut g = game();
    let slot = g.vehicle_spawn(model + 4, 80.0, 0.0, 0.0, 0.0);
    g.player_spawn(80.0, 0.0, 1.0, 0.0);
    g.step(true);
    g.enter_vehicle(slot, true);
    run(&mut g, 1.0);
    fail(g.possessed() == slot, "not on the ski");
    g.pg_roll(slot, 3.0);
    let mut t = 0.0;
    while g.possessed() == slot && t < 5.0 { run(&mut g, 0.05); t += 0.05; }
    println!("turned over: off her after {t:.2} s, down {}", g.char_down(g.player()));
    // ---- the fishing boat called for: at her wheel, not on her deck
    {
        let mut g = game();
        g.player_spawn(280.0, 0.0, 40.0, 1.0);
        let slot = g.craft_put(8, 0, 300.0, 0.0, 40.0, 1.0, true);
        run(&mut g, 0.5);
        println!("the fishing boat called for: doing {}, at her wheel {}", g.craft_doing(), g.possessed() == slot);
        fail(slot >= 0 && g.possessed() == slot && g.craft_doing() == 3, "not at her wheel");
        // (and as the keys do it: put there, then got into at once)
        let mut g = game();
        g.player_spawn(280.0, 0.0, 40.0, 1.0);
        let slot = g.vehicle_spawn(model + 8, 300.0, 0.0, 40.0, 1.0);
        g.step(true);
        g.enter_vehicle(slot, true);
        run(&mut g, 0.5);
        fail(g.possessed() == slot && g.craft_doing() == 3, "by the key: not at her wheel");
    }
    // ---- a placed one taken, and everything of the game's cleared away: the page has her again
    {
        let mut g = game();
        g.set_crafts(&[7.0, 5.0, 2.0, 40.0, -0.1, 0.0, 0.4, 0.05]);
        g.player_spawn(40.0, 0.0, 2.0, 0.0);
        g.step(true);
        let s = g.nearest_vehicle(2.5);
        g.enter_vehicle(s, true);
        let mut back = None;
        run(&mut g, 2.0);
        g.ev_clear();
        g.pg_clear(false);
        let e: Vec<f32> = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.to_vec();
        for c in e.chunks_exact(EV_REC) { if c[0] == 21.0 { back = Some([c[1], c[2], c[4]]); } }
        println!("a placed one taken, then all cleared away: back with the page as {back:?}");
        fail(back.is_some_and(|b| b[0] == 7.0 && (b[1] - 40.0).abs() < 6.0), "a taken craft was lost");
    }
    // ---- taken away under who rides her, at the helm and on the way in: on their feet, and they can walk
    for (kind, secs) in [(4u32, 2.0f32), (8, 2.0), (0, 0.3), (8, 0.3)] {
        let mut g = game();
        g.player_spawn(280.0, 0.0, 42.0, 1.0);
        let slot = g.vehicle_spawn(model + kind, 280.0, 0.0, 40.0, 1.0);
        g.step(true);
        g.enter_vehicle(slot, secs > 1.0);
        run(&mut g, secs);
        let was = g.craft_doing();
        g.vehicle_remove(slot as u32);
        run(&mut g, 0.5);
        g.char_pos(g.player());
        let a = [g.scratch(0), g.scratch(2)];
        input(&g, IN_MOVE_Y, 1.0);
        run(&mut g, 3.0);
        input(&g, IN_MOVE_Y, 0.0);
        g.char_pos(g.player());
        let went = (g.scratch(0) - a[0]).hypot(g.scratch(2) - a[1]);
        println!("craft {kind} gone under them (doing {was}): now {}, {went:.1} m in 3 s on their own", g.craft_doing());
        fail(g.craft_doing() == 0 && went > 0.5, "left on nothing");
    }
    // ---- a placed one taken, ridden and left behind: off her and 270 m away
    for away in [150.0, 270.0] {
        let mut g = game();
        g.set_crafts(&[7.0, 5.0, 2.0, 40.0, -0.1, 0.0, 0.4, 0.05]);
        g.player_spawn(40.0, 0.0, 2.0, 0.0);
        g.step(true);
        let s = g.nearest_vehicle(2.5);
        g.enter_vehicle(s, true);
        run(&mut g, 2.0);
        g.ev_clear();
        g.player_spawn(40.0 + away, 0.5, 2.0, 0.0);
        let mut back = None;
        for _ in 0..240 {
            g.step(false);
            let e: Vec<f32> = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.to_vec();
            for c in e.chunks_exact(EV_REC) { if c[0] == 21.0 { back = Some([c[1], c[2], c[4]]); } }
            g.ev_clear();
        }
        println!("a placed one taken, then left {away} m behind: back with the page as {back:?}");
        fail(back.is_some() == (away > 170.0), "left behind: not given back, or too soon");
    }
    // ---- called to a craft right after, down in the water, and once more while on her
    for (wait, what) in [(0.1, "still falling"), (1.5, "down in the water"), (6.0, "swimming"), (0.5, "on her already")] {
        run(&mut g, wait);
        let slot = g.craft_put(4, 1, 300.0, 0.0, 40.0, 1.0, true);
        run(&mut g, 0.5);
        println!("  put on another, {what}: slot {slot}, at her helm {}, down {}", g.possessed() == slot, g.char_down(g.player()));
        fail(slot >= 0 && g.possessed() == slot && g.craft_doing() != 0, "not put at her helm");
        if what != "swimming" { let me = g.player(); g.char_knock(me, 0.0, 0.0, 0.0, 4.0, 2.0, 0.0); }
    }
    fail(g.possessed() < 0, "still on her, upside down");
    // ---- what it costs
    let mut g = game();
    let slot = g.vehicle_spawn(model + 4, 80.0, 0.0, 0.0, 0.0);
    g.player_spawn(80.0, 0.0, 1.0, 0.0);
    let time = |g: &mut Game| { let t = std::time::Instant::now(); for _ in 0..4000 { g.step(false); } t.elapsed().as_secs_f64() * 1e6 / 4000.0 };
    let foot = time(&mut g);
    g.enter_vehicle(slot, true);
    input(&g, IN_THROTTLE, 0.3);
    input(&g, IN_STEER, 0.4);
    println!("a step: {foot:.1} us on foot beside her, {:.1} us riding her", time(&mut g));
    println!("{}", if bad == 0 { "all right".to_string() } else { format!("{bad} WRONG") });
}
