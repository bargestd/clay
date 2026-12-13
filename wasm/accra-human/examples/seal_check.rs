//! Phase 6's eyelid seal check (PROMPT §9; ADR-0010, "The seal"; the measures in tests/common/seal.rs): every face
//! below at every expression below, each eye from five views.
//! - Faces: the ten golden faces (tools/human/expr_shots.mjs draws the same), then `count` made ones: any age, sex
//!   and build, 1 to 3 presets blended, the eyes' region blended, the eyes' landmarks sculpted (±3 mm each) and
//!   asymmetry.
//! - Expressions: rest; each shape at 1 (a corrective with its pair); the looks' diagonals; blinks over looks, over
//!   squints and half shut; the widest; the eleven presets at 1. Correctives at the product of their pair's weights,
//!   as the editor makes them (src/human/expressions.ts shapeWeights), and no age cap (the worst case).
//!
//! Writes docs/adam/phase-6/seal-check.json and, for the worst of each measure, a picture of what each view's
//! pixels show (.cache/seal/*.ppm; tools/human/seal_check.mjs makes the sheet). Exits non-zero on a failure.
//!   cargo run --release --locked --example seal_check -- [count]

#[path = "../tests/common/mod.rs"]
mod common;

use accra_human::json::{self, Json};
use common::gen::Rng;
use common::seal::{self, Face, Px, Seal, VIEWS};
use std::fmt::Write as _;

/// the limits (m): a gap wider than this shows as a dark line at arm's length
pub const SOCKET_MAX: f64 = 0.0004;
pub const CARUNCLE_MAX: f64 = 0.0012;
pub const CLOSED_MAX: f64 = 0.0002;
pub const POKE_MAX: f64 = 0.0003;
pub const BACK_MAX: f64 = 0.0002;

/// the golden faces (tools/human/expr_shots.mjs's FACES, the same DNAs)
pub const GOLDEN: [(&str, &str); 10] = [
    ("man-30", r#"{"age":30,"sex":1}"#),
    ("woman-30", r#"{"age":30,"sex":0}"#),
    ("child-6", r#"{"age":6,"sex":0.5}"#),
    ("baby-1", r#"{"age":1,"sex":0.5}"#),
    ("girl-14", r#"{"age":14,"sex":0.1,"height":0.6}"#),
    ("woman-80", r#"{"age":80,"sex":0,"weight":0.65}"#),
    ("man-55-heavy", r#"{"age":55,"sex":1,"weight":0.85,"bodyFat":0.8,"muscle":0.4}"#),
    ("woman-45-slim", r#"{"age":45,"sex":0,"weight":0.25,"bodyFat":0.3}"#),
    ("man-22-muscular", r#"{"age":22,"sex":1,"muscle":0.9,"weight":0.6}"#),
    ("woman-65", r#"{"age":65,"sex":0.15}"#),
];
/// their faces: presets blended, a sculpt, asymmetry
pub const GOLDEN_FACE: [&str; 10] = [
    "",
    "",
    "",
    "",
    "",
    "",
    r#""presetBlend":[{"presetId":"placeholder-03","weight":0.8}]"#,
    r#""presetBlend":[{"presetId":"placeholder-07","weight":1}]"#,
    r#""presetBlend":[{"presetId":"placeholder-11","weight":0.7},{"presetId":"placeholder-05","weight":0.3}]"#,
    r#""presetBlend":[{"presetId":"placeholder-14","weight":0.6}],"sculpt":{"lid-upper-l":[0,0.0012,0.0005],"eye-outer-r":[0.001,-0.001,0]},"asymmetry":0.5"#,
];

fn dna(body: &str, face: &str) -> String {
    format!(r#"{{"schemaVersion":1,"body":{body},"face":{{{face}}}}}"#)
}

fn val(r: &mut Rng, lo: f64, hi: f64) -> f64 {
    ((lo + (hi - lo) * r.unit()) * 1e4).round() / 1e4
}

fn made(seed: u32, presets: &[&str]) -> String {
    let mut r = Rng(accra_human::hash32(seed ^ 0x5ea1));
    let body = format!(
        r#"{{"age":{},"sex":{},"weight":{},"muscle":{},"bodyFat":{}}}"#,
        val(&mut r, 0.0, 90.0),
        val(&mut r, 0.0, 1.0),
        val(&mut r, 0.0, 1.0),
        val(&mut r, 0.0, 1.0),
        val(&mut r, 0.0, 1.0)
    );
    let blend = |r: &mut Rng| {
        (0..r.below(3) + 1)
            .map(|_| format!(r#"{{"presetId":"{}","weight":{}}}"#, presets[r.below(presets.len())], val(r, 0.2, 1.0)))
            .collect::<Vec<_>>()
            .join(",")
    };
    let pb = blend(&mut r);
    let eyes = blend(&mut r);
    let lms = ["eye-inner-l", "eye-outer-l", "lid-upper-l", "lid-lower-l", "eye-inner-r", "eye-outer-r", "lid-upper-r", "lid-lower-r"];
    let mut sculpt: Vec<String> = Vec::new();
    for l in lms {
        if r.chance(0.4) {
            sculpt.push(format!("\"{l}\":[{},{},{}]", val(&mut r, -0.003, 0.003), val(&mut r, -0.003, 0.003), val(&mut r, -0.002, 0.002)));
        }
    }
    let face = format!(
        r#""presetBlend":[{pb}],"regionBlends":{{"eyes":[{eyes}]}},"sculpt":{{{}}},"asymmetry":{}"#,
        sculpt.join(","),
        val(&mut r, 0.0, 1.0)
    );
    dna(&body, &face)
}

struct Shapes {
    names: Vec<String>,
    /// per shape: its pair, for a corrective
    of: Vec<Option<(usize, usize)>>,
    presets: Vec<(String, Vec<(usize, f32)>)>,
    /// the manifest's limits: the shapes no age caps, and the cap by age (years, cap)
    exempt: Vec<bool>,
    by_age: Vec<(f32, f32)>,
    /// per shape: always at 1 (the lips' seal)
    always: Vec<bool>,
}

impl Shapes {
    /// the cap on an expressive weight at `age` (src/human/expressions.ts ageCap)
    fn cap(&self, age: f32) -> f32 {
        let t = &self.by_age;
        if t.is_empty() {
            return 1.0;
        }
        if age <= t[0].0 {
            return t[0].1;
        }
        for i in 1..t.len() {
            if age <= t[i].0 {
                let ((a0, c0), (a1, c1)) = (t[i - 1], t[i]);
                return c0 + (c1 - c0) * (age - a0) / (a1 - a0);
            }
        }
        t[t.len() - 1].1
    }
    fn id(&self, s: &str) -> usize {
        self.names.iter().position(|n| n == s).unwrap_or_else(|| panic!("no shape {s}"))
    }
    /// the weights at `age` as the stage asks them (src/human/expressions.ts shapeWeights): asked, capped for the age
    /// but the exempt, then the correctives at their pair's product; an always shape at 1
    fn weights(&self, asked: &[(usize, f32)], age: f32) -> Vec<f32> {
        let mut w = vec![0.0f32; self.names.len()];
        for &(k, x) in asked {
            w[k] = w[k] + x;
        }
        let cap = self.cap(age);
        for k in 0..w.len() {
            w[k] = w[k].clamp(0.0, if self.exempt[k] { 1.0 } else { cap });
        }
        for (k, of) in self.of.iter().enumerate() {
            if let Some((a, b)) = of {
                w[k] = w[*a] * w[*b];
            }
            if self.always[k] {
                w[k] = 1.0;
            }
        }
        w
    }
}

fn shapes(text: &str) -> Shapes {
    let m = json::parse(text).unwrap();
    let list = m.get("shapes").unwrap().arr().unwrap();
    let names: Vec<String> = list.iter().map(|s| s.get("name").unwrap().str().unwrap().to_string()).collect();
    let id = |s: &str| names.iter().position(|n| n == s).unwrap();
    let of = list
        .iter()
        .map(|s| {
            s.get("of").and_then(Json::arr).map(|p| (id(p[0].str().unwrap()), id(p[1].str().unwrap())))
        })
        .collect();
    let presets = match m.get("presets") {
        Some(Json::Obj(kv)) => kv
            .iter()
            .map(|(k, v)| {
                let ws = match v.get("arkit") {
                    Some(Json::Obj(a)) => a.iter().map(|(s, x)| (id(s), x.num().unwrap() as f32)).collect(),
                    _ => Vec::new(),
                };
                (k.clone(), ws)
            })
            .collect(),
        _ => Vec::new(),
    };
    let lim = m.get("limits");
    let exempt_names: Vec<&str> = lim.and_then(|l| l.get("exempt")).and_then(Json::arr).map(|a| a.iter().filter_map(Json::str).collect()).unwrap_or_default();
    let exempt = names.iter().map(|n| exempt_names.contains(&n.as_str())).collect();
    let by_age = lim
        .and_then(|l| l.get("byAge"))
        .and_then(Json::arr)
        .map(|a| a.iter().map(|r| (r.arr().unwrap()[0].num().unwrap() as f32, r.arr().unwrap()[1].num().unwrap() as f32)).collect())
        .unwrap_or_default();
    let always = list.iter().map(|s| s.get("always") == Some(&Json::Bool(true))).collect();
    Shapes { names, of, presets, exempt, by_age, always }
}

/// the expressions checked: (name, the shapes asked)
fn cases(s: &Shapes) -> Vec<(String, Vec<(usize, f32)>)> {
    let mut out: Vec<(String, Vec<(usize, f32)>)> = vec![("rest".into(), vec![])];
    for (k, n) in s.names.iter().enumerate() {
        match s.of[k] {
            Some((a, b)) => out.push((format!("{}+{}", s.names[a], s.names[b]), vec![(a, 1.0), (b, 1.0)])),
            None => out.push((n.clone(), vec![(k, 1.0)])),
        }
    }
    let both = |base: &str, x: f32| vec![(s.id(&format!("{base}Left")), x), (s.id(&format!("{base}Right")), x)];
    let mix = |parts: &[(&str, f32)]| parts.iter().flat_map(|&(b, x)| both(b, x)).collect::<Vec<_>>();
    for (name, parts) in [
        ("look up+in", vec![("eyeLookUp", 1.0), ("eyeLookIn", 1.0)]),
        ("look up+out", vec![("eyeLookUp", 1.0), ("eyeLookOut", 1.0)]),
        ("look down+in", vec![("eyeLookDown", 1.0), ("eyeLookIn", 1.0)]),
        ("look down+out", vec![("eyeLookDown", 1.0), ("eyeLookOut", 1.0)]),
        ("blink", vec![("eyeBlink", 1.0)]),
        ("blink half", vec![("eyeBlink", 0.5)]),
        ("blink+look down", vec![("eyeBlink", 1.0), ("eyeLookDown", 1.0)]),
        ("blink+look up", vec![("eyeBlink", 1.0), ("eyeLookUp", 1.0)]),
        ("blink+look in", vec![("eyeBlink", 1.0), ("eyeLookIn", 1.0)]),
        ("blink+look out", vec![("eyeBlink", 1.0), ("eyeLookOut", 1.0)]),
        ("blink+squint", vec![("eyeBlink", 1.0), ("eyeSquint", 1.0)]),
        ("blink+cheek squint", vec![("eyeBlink", 1.0), ("cheekSquint", 1.0)]),
        ("blink+smile", vec![("eyeBlink", 1.0), ("mouthSmile", 1.0), ("cheekSquint", 1.0)]),
        ("wide+look up", vec![("eyeWide", 1.0), ("eyeLookUp", 1.0), ("browOuterUp", 1.0)]),
        ("wide+look down", vec![("eyeWide", 1.0), ("eyeLookDown", 1.0)]),
        ("wide+look out", vec![("eyeWide", 1.0), ("eyeLookOut", 1.0)]),
        ("squint+look down", vec![("eyeSquint", 1.0), ("eyeLookDown", 1.0)]),
        ("squint+look up", vec![("eyeSquint", 1.0), ("eyeLookUp", 1.0)]),
    ] {
        let mut ws = mix(&parts);
        if name == "wide+look up" {
            ws.push((s.id("browInnerUp"), 1.0));
        }
        out.push((name.into(), ws));
    }
    for (name, ws) in &s.presets {
        out.push((format!("preset {name}"), ws.clone()));
    }
    out
}

struct Worst {
    what: &'static str,
    limit: f64,
    value: f64,
    at: String,
    pic: Option<(usize, Vec<f32>, usize)>,
}

fn ppm(path: &str, img: &seal::Image) {
    let mut out = format!("P6\n{} {}\n255\n", img.w, img.w).into_bytes();
    let r = common::seal::CARUNCLE_M / img.px;
    for (i, &x) in img.what.iter().enumerate() {
        let (px, py) = ((i % img.w) as f64 + 0.5, (i / img.w) as f64 + 0.5);
        let ring = ((px - img.corner[0]).hypot(py - img.corner[1]) - r).abs() < 0.7;
        let c = match x {
            _ if ring => [255, 200, 0],
            Px::Nothing => [20, 20, 24],
            Px::Skin => [196, 158, 138],
            Px::Lining => [220, 30, 40],
            Px::Eyeball => [236, 238, 248],
            Px::Back => [40, 70, 230],
        };
        out.extend_from_slice(&c);
    }
    std::fs::write(path, out).unwrap();
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let count: usize = args.iter().find(|a| !a.starts_with("--")).and_then(|a| a.parse().ok()).unwrap_or(40);
    // --only=<expression>[,...] and --face=<id>: a look at a few, every view pictured (.cache/seal/look-*.ppm)
    let flag = |k: &str| args.iter().find_map(|a| a.strip_prefix(&format!("--{k}=")).map(str::to_string));
    let only: Option<Vec<String>> = flag("only").map(|x| x.split(',').map(str::to_string).collect());
    let only_face = flag("face");
    let t0 = std::time::Instant::now();
    let mut h = common::human_face();
    let text = String::from_utf8(common::read("expressions.json")).unwrap();
    let ans = h.load_expressions(&text, &common::read("expressions.htgt")).unwrap();
    let _ = ans;
    let sh = shapes(&text);
    let mut cs = cases(&sh);
    if let Some(o) = &only {
        cs.retain(|(n, _)| o.contains(n));
    }
    let ids = common::landmark_ids();
    let corners = [ids.iter().position(|x| x == "eye-inner-l").unwrap(), ids.iter().position(|x| x == "eye-inner-r").unwrap()];
    let pk = common::pack();
    let presets: Vec<&str> = pk.presets.iter().map(|p| p.id.as_str()).collect();
    let mut faces: Vec<(String, String)> = GOLDEN.iter().zip(GOLDEN_FACE).map(|(&(id, b), f)| (id.to_string(), dna(b, f))).collect();
    for k in 0..count as u32 {
        faces.push((format!("made-{k:03}"), made(k, &presets)));
    }
    let blink = [sh.id("eyeBlinkLeft"), sh.id("eyeBlinkRight")];
    // the labels: hm08's lining and lids, on the default character
    h.set_dna(r#"{"schemaVersion":1}"#);
    let labels = Face::new(&mut h, corners, None).labels;

    let mut worst = [
        Worst { what: "socket", limit: SOCKET_MAX, value: 0.0, at: String::new(), pic: None },
        Worst { what: "caruncle", limit: CARUNCLE_MAX, value: 0.0, at: String::new(), pic: None },
        Worst { what: "closed", limit: CLOSED_MAX, value: 0.0, at: String::new(), pic: None },
        Worst { what: "poke", limit: POKE_MAX, value: 0.0, at: String::new(), pic: None },
        Worst { what: "back", limit: BACK_MAX, value: 0.0, at: String::new(), pic: None },
    ];
    let mut fails: Vec<String> = Vec::new();
    // per case: the worst of each measure over the faces and sides
    let mut by_case: Vec<[f64; 5]> = vec![[0.0; 5]; cs.len()];
    let mut by_face: Vec<(String, [f64; 5], f64)> = Vec::new();
    if let Some(f) = &only_face {
        faces.retain(|(id, _)| id == f);
    }
    for (fid, d) in &faces {
        let ok = json::parse(&h.set_dna(d)).unwrap();
        assert!(ok.get("ok") == Some(&Json::Bool(true)), "{fid}: {ok:?}");
        let face = Face::new(&mut h, corners, Some(&labels));
        let age = json::parse(d).unwrap().get("body").and_then(|b| b.get("age")).and_then(Json::num).unwrap_or(30.0) as f32;
        let mut fw = [0.0f64; 5];
        let mut aperture = 0.0;
        for (ci, (cname, asked)) in cs.iter().enumerate() {
            let w = sh.weights(asked, age);
            let p = face.pose(&mut h, &w);
            for side in 0..2 {
                let closed = w[blink[side]] >= 1.0;
                let s: Seal = seal::seal(&face, &p, side, closed);
                if only.is_some() || only_face.is_some() {
                    println!("  {fid} {cname} {}: socket {:.2} ({}), caruncle {:.2} ({}), closed {:.2} ({}), poke {:.2}, back {:.2} ({}), aperture {:.0}",
                        ["L", "R"][side], s.socket * 1e3, VIEWS[s.socket_view], s.caruncle * 1e3, VIEWS[s.caruncle_view], s.closed * 1e3, VIEWS[s.closed_view], s.poke * 1e3, s.back * 1e3, VIEWS[s.back_view], s.aperture);
                    if only.is_some() && only_face.is_some() {
                        for k in 0..VIEWS.len() {
                            let img = face.draw(&p, side, k);
                            ppm(&format!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../.cache/seal/look-{}-{}-{}.ppm"), cname.replace(' ', "_"), side, k), &img);
                        }
                    }
                }
                if ci == 0 {
                    aperture += s.aperture / 2.0;
                }
                let vals = [(s.socket, s.socket_view), (s.caruncle, s.caruncle_view), (s.closed, s.closed_view), (s.poke, 0), (s.back, s.back_view)];
                for (m, &(v, view)) in vals.iter().enumerate() {
                    by_case[ci][m] = by_case[ci][m].max(v);
                    fw[m] = fw[m].max(v);
                    let at = format!("{fid}, {cname}, {} eye, {}", ["left", "right"][side], VIEWS[view]);
                    if v > worst[m].limit {
                        fails.push(format!("{}: {:.2} mm at {at}", worst[m].what, v * 1e3));
                    }
                    if v > worst[m].value {
                        worst[m].value = v;
                        worst[m].at = at;
                        worst[m].pic = Some((side, p.clone(), view));
                    }
                }
            }
        }
        // the worst pictures need the face: draw them now, while it is here
        for wst in worst.iter_mut() {
            if let Some((side, p, view)) = wst.pic.take() {
                let img = face.draw(&p, side, view);
                std::fs::create_dir_all(concat!(env!("CARGO_MANIFEST_DIR"), "/../../.cache/seal")).unwrap();
                ppm(&format!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../.cache/seal/{}.ppm"), wst.what), &img);
            }
        }
        println!(
            "{fid}: socket {:.2} mm, caruncle {:.2} mm, closed {:.2} mm, poke {:.2} mm, back {:.2} mm; aperture {aperture:.0} mm² ({:.0} s)",
            fw[0] * 1e3, fw[1] * 1e3, fw[2] * 1e3, fw[3] * 1e3, fw[4] * 1e3, t0.elapsed().as_secs_f64()
        );
        by_face.push((fid.clone(), fw, aperture));
    }

    // ---- the report
    let mm = |x: f64| Json::Num((x * 1e5).round() / 1e2);
    let obj = |kv: Vec<(&str, Json)>| Json::Obj(kv.into_iter().map(|(k, v)| (k.to_string(), v)).collect());
    let measures = |v: &[f64; 5]| obj(vec![("socketMm", mm(v[0])), ("caruncleMm", mm(v[1])), ("closedMm", mm(v[2])), ("pokeMm", mm(v[3])), ("backMm", mm(v[4]))]);
    let report = obj(vec![
        ("tool", Json::Str("wasm/accra-human/examples/seal_check.rs".into())),
        ("what", Json::Str("PROMPT §9's seal: each face at each expression, each eye from five views (front, 30° from its own side and from across the nose, 20° from above and below), 0.1 mm pixels for an adult's eye; the widest gap through which the socket's lining shows (outside and inside the caruncle's zone, 3.5 mm round the inner corner), the widest eyeball seen with the eye shut, the deepest lid vertex inside the eyeball, the widest patch of back faces seen (a fold); the eyeball counts its cornea's place, the seal's table's front, where Phase 7's cornea goes (tests/common/seal.rs)".into())),
        ("limitsMm", obj(vec![("socket", mm(SOCKET_MAX)), ("caruncle", mm(CARUNCLE_MAX)), ("closed", mm(CLOSED_MAX)), ("poke", mm(POKE_MAX)), ("back", mm(BACK_MAX))])),
        ("faces", Json::Num(faces.len() as f64)),
        ("expressions", Json::Num(cs.len() as f64)),
        ("checks", Json::Num((faces.len() * cs.len() * 2 * VIEWS.len()) as f64)),
        ("worst", Json::Arr(worst.iter().map(|w| obj(vec![("measure", Json::Str(w.what.into())), ("value", mm(w.value)), ("at", Json::Str(w.at.clone()))])).collect())),
        ("failures", Json::Num(fails.len() as f64)),
        (
            "failuresByMeasure",
            obj(["socket", "caruncle", "closed", "poke", "back"]
                .iter()
                .map(|m| (*m, Json::Num(fails.iter().filter(|f| f.starts_with(&format!("{m}:"))).count() as f64)))
                .collect()),
        ),
        ("firstFailures", Json::Arr(fails.iter().take(40).map(|f| Json::Str(f.clone())).collect())),
        ("byFace", Json::Arr(by_face.iter().map(|(id, v, ap)| {
            let mut o = measures(v);
            if let Json::Obj(kv) = &mut o {
                kv.insert(0, ("face".into(), Json::Str(id.clone())));
                kv.push(("apertureMm2".into(), Json::Num(ap.round())));
            }
            o
        }).collect())),
        ("byExpression", Json::Arr(cs.iter().zip(&by_case).map(|((n, _), v)| {
            let mut o = measures(v);
            if let Json::Obj(kv) = &mut o {
                kv.insert(0, ("expression".into(), Json::Str(n.clone())));
            }
            o
        }).collect())),
        ("faceDna", Json::Arr(faces.iter().map(|(id, d)| obj(vec![("face", Json::Str(id.clone())), ("dna", json::parse(d).unwrap())])).collect())),
    ]);
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/adam/phase-6/seal-check.json");
    let mut s = report.to_string();
    s.push('\n');
    std::fs::write(path, s).unwrap();
    let mut msg = String::new();
    for w in &worst {
        let _ = writeln!(msg, "worst {}: {:.2} mm (limit {:.2}) at {}", w.what, w.value * 1e3, w.limit * 1e3, w.at);
    }
    print!("{msg}");
    // every failure, for a look (.cache/seal/failures.txt)
    std::fs::create_dir_all(concat!(env!("CARGO_MANIFEST_DIR"), "/../../.cache/seal")).unwrap();
    std::fs::write(concat!(env!("CARGO_MANIFEST_DIR"), "/../../.cache/seal/failures.txt"), fails.join("\n")).unwrap();
    println!("{} faces x {} expressions, {} failures, {:.0} s; {path}", faces.len(), cs.len(), fails.len(), t0.elapsed().as_secs_f64());
    if !fails.is_empty() {
        for f in fails.iter().take(20) {
            println!("  {f}");
        }
        std::process::exit(1);
    }
}
