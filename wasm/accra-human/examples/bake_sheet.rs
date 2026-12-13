//! Bakes a fixed set of DNAs against the pack and writes their positions for tools/human/bake_sheet.py to draw:
//!   cargo run --example bake_sheet --locked --release -- <out.bin>
//! out.bin: u32 count, u32 vertex count, then per DNA: u32 label length, the label (UTF-8), u32 group, f32[3n].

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

fn main() {
    let out = std::env::args().nth(1).expect("out.bin");
    let pack = load();
    let face = r#""face":{"presetBlend":[{"presetId":"placeholder-03","weight":0.7},{"presetId":"placeholder-09","weight":0.3}]}"#;
    let other = r#""face":{"presetBlend":[{"presetId":"placeholder-14","weight":1}]}"#;
    let mut items: Vec<(String, u32, String)> = Vec::new();
    // group 0: one identity across age; group 1: build and height at 30; group 2: heads, two identities across age
    for age in [0.0, 1.0, 2.5, 6.0, 11.0, 15.0, 30.0, 60.0, 90.0] {
        items.push((format!("{age}y"), 0, format!(r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":0.35}},{face}}}"#)));
    }
    for (label, b) in [
        ("short (z -3)", r#""height":0"#),
        ("median", r#""height":0.5"#),
        ("tall (z +3)", r#""height":1"#),
        ("weight 0", r#""weight":0"#),
        ("weight 1", r#""weight":1"#),
        ("muscle 1", r#""muscle":1"#),
        ("body fat 1", r#""bodyFat":1"#),
        ("heavy (w 1, m 0)", r#""weight":1,"muscle":0"#),
        ("lean (w 0, m 1)", r#""weight":0,"muscle":1"#),
        ("balance +1", r#""proportions":{"proportions/balance":1}"#),
        ("breast size +1", r#""sex":0,"regionalShape":{"breast/size":1}"#),
    ] {
        let sex = if b.contains("\"sex\"") { String::new() } else { r#""sex":0.65,"#.to_string() };
        items.push((label.to_string(), 1, format!(r#"{{"schemaVersion":1,"body":{{"age":30,{sex}{b}}},{face}}}"#)));
    }
    for (who, f) in [("A", face), ("B", other)] {
        for age in [2.5, 8.0, 15.0, 40.0, 80.0] {
            items.push((format!("{who} {age}y"), 2, format!(r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":0.35}},{f}}}"#)));
        }
    }
    // group 3: measured bodies, female and male at 30, at the median
    for (label, sex) in [("female 30", 0.0), ("male 30", 1.0)] {
        items.push((label.to_string(), 3, format!(r#"{{"schemaVersion":1,"body":{{"age":30,"sex":{sex}}}}}"#)));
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
    eprintln!("{} bakes to {out}", items.len());
}
