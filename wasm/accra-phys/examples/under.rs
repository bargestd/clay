// The buildings open at the ground, walked into in the game's own physics (Kobina's stands at Independence Square, 25 Dec
// 2026: "the player cannot walk under the stand, and a bullet stops in the open air"): the city's collision round each as the
// generation worker makes it (tools/solids/world.mjs), the player walked in a straight line from outside to the place
// deepest under it (tools/solids, prove: routes-*.json), stood there, then walked at the nearest thing drawn; and from
// there, chest high, how far off what is solid is each way round against what is drawn.
//   cargo run --release --example under -- <world> <routes.json> [more routes.json…] [--only=<text in its name or id>]
use accra_phys::layout::*;
use accra_phys::Game;
use serde_json::Value;
mod pack;

const PART: u64 = 1 << 24;

struct World { at: Vec<Value>, bin: Vec<u8> }
impl World {
    fn f(&self, v: &Value, k: usize) -> Vec<f32> { self.raw(v, k).as_chunks::<4>().0.iter().map(|b| f32::from_le_bytes(*b)).collect() }
    fn u(&self, v: &Value, k: usize) -> Vec<u32> { self.raw(v, k).as_chunks::<4>().0.iter().map(|b| u32::from_le_bytes(*b)).collect() }
    fn raw(&self, v: &Value, k: usize) -> &[u8] { let (a, n) = (v[k].as_u64().unwrap() as usize * 4, v[k + 1].as_u64().unwrap() as usize * 4); &self.bin[a..a + n] }
}

impl World {
    /// what of the city's collision a place is on: a mesh's kind, or else one of the boxes
    fn what(&self, p: [f64; 3]) -> &'static str {
        let mut best = (0.05, "a box (a pole, a tree, a car park's bar)");
        for c in &self.at {
            let o = [c["cx"].as_f64().unwrap(), c["cy"].as_f64().unwrap()];
            if (o[0] - p[0]).abs() > 300.0 || (o[1] - p[1]).abs() > 300.0 { continue; }
            for m in c["meshes"].as_array().unwrap() {
                let (v, i) = (self.f(m, 1), self.u(m, 3));
                for t in i.as_chunks::<3>().0 {
                    let q = t.map(|k| { let k = k as usize * 3; [v[k] as f64 + o[0] - p[0], v[k + 1] as f64 + o[1] - p[1], v[k + 2] as f64 - p[2]] });
                    if (0..3).any(|a| q.iter().all(|c| c[a] > 0.05) || q.iter().all(|c| c[a] < -0.05)) { continue; }
                    let (e, g) = ([0, 1, 2].map(|a| q[1][a] - q[0][a]), [0, 1, 2].map(|a| q[2][a] - q[0][a]));
                    let n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
                    let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
                    if l < 1e-9 { continue; }
                    let far = ((n[0] * q[0][0] + n[1] * q[0][1] + n[2] * q[0][2]) / l).abs();
                    if far < best.0 { best = (far, match m[0].as_u64().unwrap() { 0 => "ground", 1 => "a building", _ => "a yard wall or fence" }); }
                }
            }
        }
        best.1
    }
}

fn input(g: &Game, k: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(k) = v }; }

struct Me { g: Game, held: u32 }
impl Me {
    fn at(&mut self) -> [f64; 3] { let c = self.g.player_char(); self.g.char_pos(c); [self.g.scratch(0), -self.g.scratch(2), self.g.scratch(1)] }
    /// a step of the game walking along a bearing on the plan (none: standing)
    fn step(&mut self, go: Option<[f64; 2]>) {
        let g = &self.g;
        if let Some(d) = go {
            let f = g.camera_aim();
            let turn = (((-d[1]).atan2(d[0]) as f32) - f[2].atan2(f[0]) + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
            input(g, IN_LOOK_X, turn);
        } else { input(g, IN_LOOK_X, 0.0); }
        input(g, IN_MOVE_Y, if go.is_some() { 1.0 } else { 0.0 });
        input(g, IN_HELD, self.held as f32);
        self.g.step(true);
        self.g.ev_clear();
    }
    /// how far the collision is from a place along a direction (east, north, up): what a bullet or the camera meets
    fn ray(&mut self, p: [f64; 3], d: [f64; 3]) -> Option<f64> {
        for (k, v) in [(IN_CAM_X, p[0]), (IN_CAM_Y, p[2]), (IN_CAM_Z, -p[1]), (IN_CAM_DX, d[0]), (IN_CAM_DY, d[2]), (IN_CAM_DZ, -d[1])] { input(&self.g, k, v as f32); }
        self.step(None);
        self.g.camera_hit().then(|| { let q = [self.g.scratch(0), -self.g.scratch(2), self.g.scratch(1)]; (0..3).map(|k| (q[k] - p[k]).powi(2)).sum::<f64>().sqrt() })
    }
}

fn main() {
    let (opts, a): (Vec<String>, Vec<String>) = std::env::args().skip(1).partition(|s| s.starts_with("--"));
    let only = opts.iter().find_map(|o| o.strip_prefix("--only=")).map(str::to_lowercase);
    let w = World { at: serde_json::from_slice(&std::fs::read(format!("{}.json", a[0])).unwrap()).unwrap(), bin: std::fs::read(format!("{}.bin", a[0])).unwrap() };
    let routes: Vec<Value> = a[1..].iter().flat_map(|f| serde_json::from_slice::<Vec<Value>>(&std::fs::read(f).unwrap()).unwrap()).filter(|r| only.as_ref().is_none_or(|o| [&r["id"], &r["name"], &r["foot"]].iter().any(|v| v.as_str().is_some_and(|s| s.to_lowercase().contains(o.as_str()))))).collect();
    let (next, out) = (std::sync::atomic::AtomicUsize::new(0), std::sync::Mutex::new(Vec::new()));
    pack::pack();
    std::thread::scope(|s| for _ in 0..5 { s.spawn(|| loop {
        let k = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let Some(r) = routes.get(k) else { break };
        let l = one(&w, r);
        out.lock().unwrap().push((k, l));
    }); });
    let mut l = out.into_inner().unwrap();
    l.sort_by_key(|x| x.0);
    let n = |f: &dyn Fn(&Said) -> bool| l.iter().filter(|x| f(&x.1)).count();
    for (_, x) in &l { println!("{}", x.line); }
    let (all, off): (usize, usize) = l.iter().fold((0, 0), |a, x| (a.0 + x.1.rays, a.1 + x.1.off));
    println!("{} buildings: {} walked into, {} stood on their floor, {} of {} walked at something drawn were stopped by it; {} rays at what is drawn, {} of them met more than 15 cm from it", l.len(), n(&|x| x.inside), n(&|x| x.stood), n(&|x| x.bumped == Some(true)), n(&|x| x.bumped.is_some()), all, off);
}

struct Said { line: String, inside: bool, stood: bool, bumped: Option<bool>, rays: usize, off: usize }

fn one(w: &World, r: &Value) -> Said {
    let p2 = |k: &str| [r[k][0].as_f64().unwrap(), r[k][1].as_f64().unwrap()];
    let (inn, out) = (p2("in"), p2("out"));
    let mut g = Game::new();
    pack::pack().set_all(&mut g);
    g.set_models(&[0.0; 19]);
    let mut cuts = Vec::new();
    for c in &w.at {
        let (cx, cy, key) = (c["cx"].as_f64().unwrap(), c["cy"].as_f64().unwrap(), c["key"].as_u64().unwrap());
        if (cx - inn[0]).abs() > 290.0 || (cy - inn[1]).abs() > 290.0 { continue; }
        let k = (key % PART + key / PART * PART) as u32;
        g.chunk_begin(k, cx, cy, true);
        for t in c["tiles"].as_array().unwrap() { let n = |i: usize| t[i].as_f64().unwrap() as f32; g.chunk_heightfield(n(0) as u32, n(1) as u32, n(2), n(3), n(4), &w.f(t, 5)); }
        for m in c["meshes"].as_array().unwrap() { g.chunk_mesh(m[0].as_u64().unwrap() as u32, &w.f(m, 1), &w.u(m, 3)); }
        let p = w.f(&c["prims"], 0);
        if !p.is_empty() { g.chunk_prims(&p); }
        g.chunk_end();
        let cut = w.u(&c["cut"], 0);
        if !cut.is_empty() { cuts.push((k, cx, cy, cut)); }
    }
    for (k, cx, cy, c) in cuts { g.chunk_begin(k, cx, cy, false); g.chunk_cut(&c); g.chunk_end(); }
    let trace = std::env::var("TRACE").is_ok();
    let mut m = Me { g, held: 0 };
    let mut worst = String::new();
    let d = [inn[0] - out[0], inn[1] - out[1]];
    let far = d[0].hypot(d[1]);
    let d = [d[0] / far, d[1] / far];
    // (the ground outside: the lowest place there with headroom over it, for the start may lie under an eave)
    let (mut z, mut from) = (0.0, 400.0);
    for _ in 0..12 {
        let Some(t) = m.ray([out[0], out[1], from], [0.0, 0.0, -1.0]) else { break };
        if t > 1.95 { z = from - t; }
        from -= t + 0.02;
    }
    m.g.player_spawn(out[0], z + 0.1, -out[1], (d[0] as f32).atan2(d[1] as f32));
    for _ in 0..60 { m.step(None); }
    // (first round by the places on the way, if it has any: `via`; `slow`: at a walk, as with Ctrl held)
    if r["slow"] == true { m.held = B_WALK; }
    for v in r["via"].as_array().into_iter().flatten() {
        let to = [v[0].as_f64().unwrap(), v[1].as_f64().unwrap()];
        for t in 0..6000 {
            let p = m.at(); let e = [to[0] - p[0], to[1] - p[1]]; let l = e[0].hypot(e[1]);
            if l < 0.35 { break; }
            m.step(Some([e[0] / l, e[1] / l]));
            if trace && t % 60 == 0 { eprintln!("  {:.2} {:.2} {:.2}", p[0], p[1], p[2]); }
        }
    }
    let p = m.at(); let e = [inn[0] - p[0], inn[1] - p[1]]; let l = e[0].hypot(e[1]);
    let d = if r["via"].is_array() { [e[0] / l, e[1] / l] } else { d };
    // in, for as long as it would take at a slow walk
    let (mut t, mut still, mut last) = (0, 0, m.at());
    let most = (far / 1.0 * 120.0) as usize + 480;
    let left = |p: [f64; 3]| (p[0] - inn[0]) * d[0] + (p[1] - inn[1]) * d[1];
    while t < most && left(m.at()) < -0.1 && still < 240 {
        m.step(Some(d));
        let p = m.at();
        if (p[0] - last[0]).hypot(p[1] - last[1]) > 0.002 { still = 0; } else { still += 1; }
        (last, t) = (p, t + 1);
        if trace && t % 30 == 0 { eprintln!("{:.2} {:.2} {:.2}", p[0], p[1], p[2]); }
    }
    let p = m.at();
    let short = (p[0] - inn[0]).hypot(p[1] - inn[1]);
    let inside = short < 0.8;
    if !inside {
        // (what stands in the way: shin, waist and head high)
        for h in [0.3, 1.0, 1.6] { if let Some(q) = m.ray([p[0], p[1], p[2] + h], [d[0], d[1], 0.0]).filter(|q| *q < 1.0) { worst += &format!(" {} {h} m up;", w.what([p[0] + d[0] * q, p[1] + d[1] * q, p[2] + h])); } }
    }
    for _ in 0..60 { m.step(None); }
    let p = m.at();
    // the floor under the place, and what is round it
    let mut from = [inn[0], inn[1], p[2] + 1.2];
    let down = m.ray(from, [0.0, 0.0, -1.0]);
    let stood = inside && down.is_some_and(|t| (t - 1.2).abs() < 0.12);
    let (mut rays, mut off, mut nearest) = (0, 0, None::<(f64, [f64; 2])>);
    if inside {
        let up = r["up"].as_f64();
        // (the model stands level on ground that slopes: chest high over its own floor, by the ceiling)
        let sunk = up.and_then(|u| m.ray(from, [0.0, 0.0, 1.0]).map(|q| u - q)).filter(|s| s.abs() < 1.6).unwrap_or(0.0);
        from[2] -= sunk;
        let buried = sunk > 0.5;
        if sunk.abs() > 0.05 { worst += &format!(" (the ground {:.2} m over the model's floor)", sunk); }
        let mut look = |m: &mut Me, v: [f64; 3], want: Option<f64>, name: String| {
            let got = m.ray(from, v);
            let Some(want) = want.filter(|_| !buried) else { return };
            rays += 1;
            // (nearer than drawn may be something else of the street's: a car, a tree, a yard wall)
            let other = got.filter(|q| q + 0.15 < want).map(|q| w.what([from[0] + v[0] * q, from[1] + v[1] * q, from[2] + v[2] * q])).is_some_and(|s| s != "a building");
            if !other && got.is_none_or(|q| (q - want).abs() > 0.15) { off += 1; worst += &format!(" {name}: {want:.2} drawn, {} solid;", got.map_or("nothing".into(), |q| format!("{q:.2}"))); }
        };
        look(&mut m, [0.0, 0.0, 1.0], up, "up".into());
        for (k, q) in r["rays"].as_array().unwrap().iter().enumerate() {
            let (s, c) = ((k as f64 + 0.37) * std::f64::consts::TAU / 16.0).sin_cos();
            look(&mut m, [c, s, 0.0], q.as_f64(), format!("{:.0}", (k as f64 + 0.37) * 22.5));
            if let Some(q) = q.as_f64().filter(|q| *q > 0.8 && *q < 25.0) { if nearest.is_none_or(|n| q < n.0) { nearest = Some((q, [c, s])); } }
        }
    }
    let bumped = nearest.map(|(q, v)| {
        // (never with it inside them: a body is 30 cm to its side)
        let hit = [inn[0] + v[0] * q, inn[1] + v[1] * q];
        !(0..(q * 120.0) as usize + 360).any(|_| {
            m.step(Some(v));
            let b = m.at();
            (b[0] - hit[0]).hypot(b[1] - hit[1]) < 0.18
        })
    });
    let name = r["name"].as_str().filter(|s| !s.is_empty()).unwrap_or(r["id"].as_str().unwrap());
    Said { line: format!("{} {} {}: {}{}; {}{}", if inside && stood && bumped != Some(false) && off == 0 { "ok " } else { "-- " }, name, r["foot"].as_str().unwrap(),
        if inside { format!("in, {far:.1} m") } else { format!("STOPPED {short:.1} m short of {far:.1} at {:.1},{:.1},{:.1}", p[0], p[1], p[2]) }, if inside && !stood { format!(", not on the floor ({:.2} m under the chest)", down.unwrap_or(-1.0)) } else { String::new() },
        match bumped { Some(true) => "stopped by what is drawn", Some(false) => "WALKED THROUGH what is drawn", None => "nothing near to walk at" }, if worst.is_empty() { String::new() } else { format!(";{worst}") }), inside, stood, bumped, rays, off }
}
