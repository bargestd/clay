//! The Wardrobe's bodies (docs/adam/wardrobe/PROMPT.md §5 and §14), baked against the pack and written for the
//! wardrobe's Python and Node tools to read:
//!   cargo run --example wardrobe_bodies --locked --release -- <out.bin>
//! out.bin, as bake_sheet's: u32 count, u32 vertex count, then per body: u32 label length, the label (UTF-8),
//! u32 group, f32[3n].
//! Groups: 0 the reference bodies, one per age band (infant 1, child 6, teen 14, adult 30; sex 0.5, every other macro
//! at its default), then Bespoke's (D5, ADR-0029): the teen and adult references at sex 0 (the women's line) and 1
//! (the men's), labelled `ref women adult 30y` and so on (never `ref adult ...`: lib.mjs finds a band's own by that);
//! 1 the §14 test matrix; 2 an age sweep at sex 0 and 3 at sex 1; 4 Bespoke's P6.2, the infant's girth and proportions
//! (thin and heavy at one year, six months and two and a half years, at sex 0.5); 5 the placed shoes' fits
//! (tools/human/wardrobe/shoes/fit.mjs): the age slider's stops from the teen on (14, 20, 30, 45, 65, 85) at sex 0,
//! 0.5 and 1, labelled `stop 30y 0.5` and so on.

use accra_human::{dna, morph, pack::Pack, schema};
use std::io::Write;

const PACK: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/human/");

fn load() -> Pack {
    let read = |f: &str| std::fs::read(format!("{PACK}{f}")).unwrap_or_else(|e| panic!("{PACK}{f}: {e}"));
    let manifest = String::from_utf8(read("human.json")).unwrap();
    let man = accra_human::json::parse(&manifest).unwrap();
    let bundles = man.get("bundles").unwrap().arr().unwrap().iter().map(|b| read(b.get("file").unwrap().str().unwrap())).collect();
    Pack::load(&manifest, &String::from_utf8(read("calibration.json")).unwrap(), &read("base.bin"), bundles).unwrap()
}

fn body(fields: &str) -> String {
    format!(r#"{{"schemaVersion":1,"body":{{{fields}}}}}"#)
}

fn main() {
    let out = std::env::args().nth(1).expect("out.bin");
    let pack = load();
    let mut items: Vec<(String, u32, String)> = Vec::new();
    for (band, age) in [("infant", 1.0), ("child", 6.0), ("teen", 14.0), ("adult", 30.0)] {
        items.push((format!("ref {band} {age}y"), 0, body(&format!(r#""age":{age},"sex":0.5"#))));
    }
    for (line, sex) in [("women", 0.0), ("men", 1.0)] {
        for (band, age) in [("teen", 14.0), ("adult", 30.0)] {
            items.push((format!("ref {line} {band} {age}y"), 0, body(&format!(r#""age":{age},"sex":{sex}"#))));
        }
    }
    // §14: infant, child, teen; adult thin / average / heavy / muscular at both ends of sex; elderly
    for (label, b) in [
        ("infant 1y", r#""age":1,"sex":0.5"#),
        ("child 6y", r#""age":6,"sex":0.5"#),
        ("teen 14y F", r#""age":14,"sex":0"#),
        ("teen 14y M", r#""age":14,"sex":1"#),
        ("adult thin F", r#""age":30,"sex":0,"weight":0.1"#),
        ("adult average F", r#""age":30,"sex":0"#),
        ("adult heavy F", r#""age":30,"sex":0,"weight":1,"bodyFat":0.9"#),
        ("adult muscular F", r#""age":30,"sex":0,"muscle":1,"weight":0.6"#),
        ("adult thin M", r#""age":30,"sex":1,"weight":0.1"#),
        ("adult average M", r#""age":30,"sex":1"#),
        ("adult heavy M", r#""age":30,"sex":1,"weight":1,"bodyFat":0.9"#),
        ("adult muscular M", r#""age":30,"sex":1,"muscle":1,"weight":0.6"#),
        ("elderly 80y F", r#""age":80,"sex":0"#),
        ("elderly 80y M", r#""age":80,"sex":1"#),
    ] {
        items.push((label.to_string(), 1, body(b)));
    }
    for (g, sex) in [(2u32, 0.0), (3u32, 1.0)] {
        for age in [1.0, 2.5, 6.0, 11.0, 15.0, 30.0, 60.0, 90.0] {
            items.push((format!("{age}y {}", if sex < 0.5 { "F" } else { "M" }), g, body(&format!(r#""age":{age},"sex":{sex}"#))));
        }
    }
    for (label, b) in [
        ("infant 1y thin", r#""age":1,"sex":0.5,"weight":0.1"#),
        ("infant 1y heavy", r#""age":1,"sex":0.5,"weight":1,"bodyFat":0.9"#),
        ("infant 6m", r#""age":0.5,"sex":0.5"#),
        ("infant 2.5y", r#""age":2.5,"sex":0.5"#),
    ] {
        items.push((label.to_string(), 4, body(b)));
    }
    // (the age slider's stops, src/editor/human/AgeSlider.tsx STAGES: the shoes are fitted at each)
    for age in [14.0, 20.0, 30.0, 45.0, 65.0, 85.0] {
        for sex in [0.0, 0.5, 1.0] {
            items.push((format!("stop {age}y {sex}"), 5, body(&format!(r#""age":{age},"sex":{sex}"#))));
        }
    }
    let mut bytes = Vec::new();
    bytes.extend_from_slice(&(items.len() as u32).to_le_bytes());
    bytes.extend_from_slice(&(pack.base.n as u32).to_le_bytes());
    let mut pos = vec![0.0f32; 3 * pack.base.n];
    for (label, group, text) in &items {
        let (v, issues) = schema::validate_text(text).unwrap();
        assert!(issues.iter().all(|i| i.what.starts_with("missing")), "{label}: {issues:?}");
        let w = morph::weights(&pack, &dna::params(&v));
        assert!(w.unknown.is_empty(), "{label}: {:?}", w.unknown);
        morph::morph(&pack, &w, &mut pos);
        bytes.extend_from_slice(&(label.len() as u32).to_le_bytes());
        bytes.extend_from_slice(label.as_bytes());
        bytes.extend_from_slice(&group.to_le_bytes());
        for x in &pos {
            bytes.extend_from_slice(&x.to_le_bytes());
        }
    }
    std::fs::File::create(&out).unwrap().write_all(&bytes).unwrap();
    eprintln!("{} bodies to {out}", items.len());
}
