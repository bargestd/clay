//! The binary DNA's dictionary (src/names.txt) against the pack: lists the body controls and macro pseudo-controls
//! the dictionary lacks, and with --write appends them at the end (sorted among themselves). Never reorders or edits
//! a listed name: names.rs checks the frozen prefix by hash. After appending, raise names::FROZEN and FROZEN_HASH.
//!   cargo run --example dna_names [-- --write]

use accra_human::json;
use accra_human::morph::{BALANCE, BREAST_FIRMNESS, BREAST_SIZE};
use accra_human::names;
use std::io::Write;

fn main() {
    let dir = env!("CARGO_MANIFEST_DIR");
    let manifest = std::fs::read_to_string(format!("{dir}/../../public/data/v1/npc/human/human.json"))
        .expect("public/data/v1/npc/human/human.json: run tools/human/import_makehuman.py first");
    let m = json::parse(&manifest).expect("human.json");
    let mut want: Vec<String> = m
        .get("controls")
        .and_then(|c| c.arr())
        .expect("human.json: controls")
        .iter()
        .filter(|c| c.get("group").and_then(|g| g.str()) != Some("face"))
        .filter_map(|c| c.get("name").and_then(|n| n.str()).map(str::to_string))
        .chain([BALANCE, BREAST_SIZE, BREAST_FIRMNESS].map(str::to_string))
        .filter(|n| names::place(n).is_none())
        .collect();
    want.sort();
    want.dedup();
    println!("{} names listed, {} missing{}", names::names().len(), want.len(), if want.is_empty() { "" } else { ":" });
    for n in &want {
        println!("  {n}");
    }
    if std::env::args().any(|a| a == "--write") && !want.is_empty() {
        let mut f = std::fs::OpenOptions::new().append(true).open(format!("{dir}/src/names.txt")).expect("names.txt");
        for n in &want {
            writeln!(f, "{n}").unwrap();
        }
        println!("appended; now raise names::FROZEN to {} and FROZEN_HASH (the test prints it)", names::names().len() + want.len());
    }
}
