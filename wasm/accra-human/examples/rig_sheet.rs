//! Bakes a set of DNAs as morphed and in the street rest (rig.rs) for tools/human/rig_sheet.py to draw:
//!   cargo run --example rig_sheet --locked --release -- <out.bin>
//! out.bin: u32 count, u32 vertex count, u32 street bones, u8 dominant street bone per vertex (padded to 4), then per
//! DNA: u32 label length, the label, f32[3n] morphed, f32[3·48] street joints as morphed, f32[3n] in the rest,
//! f32[3·48] street joints in the rest.

use accra_human::bake::Baker;
use accra_human::rig::{Rig, STREET_ALL};
use accra_human::{dna, morph, pack::Pack, schema};
use std::io::Write;

const PACK: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/human/");

fn main() {
    let out = std::env::args().nth(1).expect("out.bin");
    let read = |f: &str| std::fs::read(format!("{PACK}{f}")).unwrap_or_else(|e| panic!("{PACK}{f}: {e}"));
    let manifest = String::from_utf8(read("human.json")).unwrap();
    let man = accra_human::json::parse(&manifest).unwrap();
    let bundles = man.get("bundles").unwrap().arr().unwrap().iter().map(|b| read(b.get("file").unwrap().str().unwrap())).collect();
    let pack = Pack::load(&manifest, &String::from_utf8(read("calibration.json")).unwrap(), &read("base.bin"), bundles).unwrap();
    let rig = Rig::load(&pack, &String::from_utf8(read("rig.json")).unwrap(), read("rig-joints.htgt"), &read("rig-weights.bin")).unwrap();
    let items: Vec<(String, String)> = [
        ("female 30", r#""age":30,"sex":0"#),
        ("male 30", r#""age":30,"sex":1"#),
        ("1y", r#""age":1,"sex":0.5"#),
        ("8y", r#""age":8,"sex":0.3"#),
        ("15y", r#""age":15,"sex":0.7"#),
        ("80y", r#""age":80,"sex":0.4"#),
        ("heavy 45", r#""age":45,"sex":0.8,"weight":0.95,"bodyFat":0.9"#),
        ("lean muscular 25", r#""age":25,"sex":1,"weight":0.3,"muscle":0.95"#),
        ("heavy female 50", r#""age":50,"sex":0,"weight":0.9,"bodyFat":0.85,"regionalShape":{"breast/size":0.6}"#),
    ]
    .iter()
    .map(|(l, b)| (l.to_string(), format!(r#"{{"schemaVersion":1,"body":{{{b}}}}}"#)))
    .collect();
    let n = pack.base.n;
    let mut f = std::io::BufWriter::new(std::fs::File::create(&out).unwrap());
    f.write_all(&(items.len() as u32).to_le_bytes()).unwrap();
    f.write_all(&(n as u32).to_le_bytes()).unwrap();
    f.write_all(&(STREET_ALL as u32).to_le_bytes()).unwrap();
    let dom: Vec<u8> = rig.skin_bone.iter().map(|b| b[0]).collect();
    f.write_all(&dom).unwrap();
    f.write_all(&vec![0u8; (4 - n % 4) % 4]).unwrap();
    let put = |f: &mut std::io::BufWriter<std::fs::File>, xs: &[f32]| {
        for x in xs {
            f.write_all(&x.to_le_bytes()).unwrap();
        }
    };
    let mut baker = Baker::new(&pack);
    let mut joints = Vec::new();
    for (label, text) in &items {
        let (v, _) = schema::validate_text(text).unwrap();
        let w = morph::weights(&pack, &dna::params(&v));
        let mut a = vec![0.0f32; 3 * n];
        morph::morph(&pack, &w, &mut a);
        let (_, rest) = baker.bake_street(&pack, &w, &rig, &mut joints);
        f.write_all(&(label.len() as u32).to_le_bytes()).unwrap();
        f.write_all(label.as_bytes()).unwrap();
        put(&mut f, &a);
        put(&mut f, &rest.at.iter().flatten().copied().collect::<Vec<_>>());
        put(&mut f, &baker.morphed);
        put(&mut f, &rest.own.iter().flatten().copied().collect::<Vec<_>>());
    }
}
