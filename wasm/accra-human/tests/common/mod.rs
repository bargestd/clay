//! The real pack for the integration tests (public/data/v1/npc/human/, git-ignored: run the importer, then
//! calibrate_age.py and measures.py, first).
#![allow(dead_code)]

pub mod gen;
pub mod seal;

use accra_human::dna::{self, Params};
use accra_human::measure::Measurer;
use accra_human::pack::Pack;
use accra_human::schema;
use std::sync::OnceLock;

pub const PACK: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/human/");

pub fn read(f: &str) -> Vec<u8> {
    std::fs::read(format!("{PACK}{f}")).unwrap_or_else(|_| {
        panic!("{PACK}{f} is missing: node tools/py.mjs tools/human/import_makehuman.py, then calibrate_age.py and measures.py")
    })
}

pub fn pack() -> &'static Pack {
    static P: OnceLock<Pack> = OnceLock::new();
    P.get_or_init(|| {
        let manifest = String::from_utf8(read("human.json")).unwrap();
        let cal = String::from_utf8(read("calibration.json")).unwrap();
        let man = accra_human::json::parse(&manifest).unwrap();
        let files: Vec<String> = man.get("bundles").unwrap().arr().unwrap().iter()
            .map(|b| b.get("file").unwrap().str().unwrap().to_string()).collect();
        let bundles = files.iter().map(|f| read(f)).collect();
        Pack::load(&manifest, &cal, &read("base.bin"), bundles).expect("pack")
    })
}

/// the worker's API, made from the pack's files the way src/human/pack.ts hands them over
pub fn human() -> accra_human::Human {
    let manifest = String::from_utf8(read("human.json")).unwrap();
    let man = accra_human::json::parse(&manifest).unwrap();
    let (mut bundles, mut offsets) = (Vec::new(), vec![0u32]);
    for b in man.get("bundles").unwrap().arr().unwrap() {
        bundles.extend(read(b.get("file").unwrap().str().unwrap()));
        offsets.push(bundles.len() as u32);
    }
    let text = |f: &str| String::from_utf8(read(f)).unwrap();
    accra_human::Human::from_files(&manifest, &text("calibration.json"), &text("measures.json"), &read("base.bin"), &bundles, &offsets)
        .expect("Human::from_files")
}

pub fn measurer() -> Measurer {
    Measurer::new(pack(), &String::from_utf8(read("measures.json")).unwrap()).expect("measures.json")
}

pub fn params(json: &str) -> Params {
    let (v, issues) = schema::validate_text(json).unwrap();
    assert!(issues.iter().all(|i| i.what.starts_with("missing")), "{issues:?}");
    dna::params(&v)
}

/// the rig (rig.json, rig-joints.htgt, rig-weights.bin: tools/human/rig.py)
pub fn rig() -> &'static accra_human::rig::Rig {
    static R: OnceLock<accra_human::rig::Rig> = OnceLock::new();
    R.get_or_init(|| {
        accra_human::rig::Rig::load(pack(), &String::from_utf8(read("rig.json")).unwrap(), read("rig-joints.htgt"), &read("rig-weights.bin"))
            .expect("rig")
    })
}

/// the worker's API with the rig loaded
pub fn human_rigged() -> accra_human::Human {
    let mut h = human();
    h.load_rig(&String::from_utf8(read("rig.json")).unwrap(), &read("rig-joints.htgt"), &read("rig-weights.bin")).expect("load_rig");
    h
}

/// the worker's API with the face loaded (face.json, face-parts.bin, face-parts.htgt: tools/human/face.py)
pub fn human_face() -> accra_human::Human {
    let mut h = human();
    h.load_face(&String::from_utf8(read("face.json")).unwrap(), &read("face-parts.bin"), &read("face-parts.htgt")).expect("load_face");
    h
}

/// face.json's landmark ids, in its order
pub fn landmark_ids() -> Vec<String> {
    let f = accra_human::json::parse(&String::from_utf8(read("face.json")).unwrap()).unwrap();
    f.get("landmarks").unwrap().arr().unwrap().iter().map(|l| l.get("id").unwrap().str().unwrap().to_string()).collect()
}
