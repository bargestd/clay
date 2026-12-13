//! The DNA validator, fuzzed (PLAN.md Phase 2: "10,000-DNA fuzz"). Documents are generated from the schema table
//! itself, mostly well-formed and often wrong: numbers out of range, wrong types, missing and unknown fields, bad and
//! repeated record keys, long lists and strings, junk anywhere. For each one:
//! - validation never panics, and its output is canonical (validating it again changes nothing and reports nothing,
//!   which also proves every number is in its range, since the validator reports every clamp);
//! - the canonical JSON parses back to itself;
//! - the binary form decodes to the same canonical DNA and encodes to the same bytes;
//! - the bake's parameters are finite and in range;
//! - damaged binary and damaged text fail cleanly (an error, never a panic).
//!
//! Seeded with the crate's own hash, so a failure names its document and reproduces.

use accra_human::dna;
use accra_human::json::{self, Json};
use accra_human::schema::{self, Refusal};

mod common;
use common::gen::{gen, Rng, CHARS};

fn check_params(p: &dna::Params, seed: u32) {
    let unit = [p.sex, p.height, p.weight, p.muscle, p.body_fat, p.asymmetry];
    assert!((0.0..=100.0).contains(&p.age), "doc {seed}: age {}", p.age);
    assert!(unit.iter().all(|x| (0.0..=1.0).contains(x)), "doc {seed}: {unit:?}");
    for c in [&p.proportions, &p.regional] {
        // (the schema keeps a control to -2..2; the bake keeps each to its own range, morph.rs EXTENDED)
        assert!(c.iter().all(|(_, x)| (-2.0..=2.0).contains(x)), "doc {seed}: controls");
        assert!(c.windows(2).all(|w| w[0].0 < w[1].0), "doc {seed}: controls unsorted or repeated");
    }
    let w = p.preset_blend.iter().chain(p.region_blends.iter().flat_map(|(_, b)| b.iter()));
    assert!(w.clone().all(|(_, x)| (0.0..=1.0).contains(x)), "doc {seed}: weights");
}

#[test]
fn ten_thousand_dnas() {
    let (mut max_json, mut max_bin, mut refused, mut issues_total) = (0usize, 0usize, 0usize, 0usize);
    for seed in 0..10_000u32 {
        let mut r = Rng(accra_human::hash32(seed ^ 0x5eed));
        let mut doc = gen(&mut r, &schema::DNA, 0);
        // most documents carry the right version; some don't, and are refused
        let wrong_version = r.chance(0.02);
        if let Json::Obj(kv) = &mut doc {
            kv.retain(|(k, _)| k != "schemaVersion");
            kv.insert(0, ("schemaVersion".into(), Json::Num(if wrong_version { 0.0 } else { 1.0 })));
        }
        let text_in = doc.to_string();
        let out = schema::validate_text(&text_in);
        let (v, issues) = match out {
            Err(Refusal::Version) if wrong_version || !matches!(doc, Json::Obj(_)) => {
                refused += 1;
                continue;
            }
            Err(Refusal::NotAnObject) if !matches!(doc, Json::Obj(_)) => {
                refused += 1;
                continue;
            }
            Err(Refusal::TooLong) if text_in.len() > schema::MAX_DNA_BYTES => {
                refused += 1;
                continue;
            }
            Err(e) => panic!("doc {seed}: refused ({e:?}): {text_in}"),
            Ok(x) => x,
        };
        issues_total += issues.len();

        // canonical: a fixed point, with nothing to report
        let (again, issues2) = schema::validate(&v).unwrap();
        assert_eq!(again, v, "doc {seed}: not a fixed point");
        assert!(issues2.is_empty(), "doc {seed}: {issues2:?}");
        let canonical = v.to_string();
        assert_eq!(json::parse(&canonical).unwrap(), v, "doc {seed}: JSON round trip");

        // binary: same bytes after a trip
        let bin = dna::encode(&v);
        let back = dna::decode(&bin).unwrap_or_else(|e| panic!("doc {seed}: decode: {e}"));
        let (back, issues3) = schema::validate(&back).unwrap();
        assert!(issues3.is_empty(), "doc {seed}: decoded DNA not clean: {issues3:?}");
        assert_eq!(back, v, "doc {seed}: the binary trip changed the DNA");
        assert_eq!(dna::encode(&back), bin, "doc {seed}: binary trip");
        max_json = max_json.max(canonical.len());
        max_bin = max_bin.max(bin.len());

        check_params(&dna::params(&v), seed);
        check_params(&dna::params(&back), seed);

        // damage: never a panic
        for _ in 0..4 {
            let mut b = bin.clone();
            match r.below(3) {
                0 => {
                    let i = r.below(b.len());
                    b[i] ^= 1 << r.below(8);
                }
                1 => b.truncate(r.below(b.len())),
                _ => b.insert(r.below(b.len()), r.next() as u8),
            }
            if let Ok(x) = dna::decode(&b) {
                let _ = schema::validate(&x);
            }
            let mut t: Vec<char> = canonical.chars().collect();
            let i = r.below(t.len());
            t[i] = CHARS[r.below(CHARS.len())];
            let _ = schema::validate_text(&t.into_iter().collect::<String>());
        }
    }
    eprintln!(
        "fuzz: 10,000 documents, {refused} refused (wrong version or not an object), {issues_total} issues reported; \
         largest canonical JSON {max_json} B, largest binary {max_bin} B"
    );
    assert!(refused < 300, "too few documents reached validation ({refused} refused)");
}
