//! The fuzz bake's native half (tools/human/bake_bench.mjs runs it, then bakes the same DNAs in the wasm worker and
//! compares hashes). DNAs made from the pack's own controls and presets, and one in ten from the schema-shaped fuzz
//! generator (tests/common/gen.rs, repaired by validation), each set and baked through the worker's API (api.rs).
//! Writes .cache/human/fuzz-bake.jsonl, one {"dna", "hash", "ms"} a line (the canonical DNA, the bake's hash, and the
//! native time for set + bake + measure).
//!   cargo run --release --locked --example fuzz_bake -- [count]

#[path = "../tests/common/mod.rs"]
mod common;

use accra_human::json::{self, Json};
use accra_human::pack::Group;
use accra_human::schema::{self, FACE_REGIONS};
use common::gen::{gen, Rng};
use std::io::Write;
use std::time::Instant;

/// a value in lo..1, four decimals
fn val(r: &mut Rng, lo: f64) -> f64 {
    ((lo + (1.0 - lo) * r.unit()) * 1e4).round() / 1e4
}

fn record(r: &mut Rng, names: &[&str], max: usize) -> String {
    let mut out = Vec::new();
    for _ in 0..r.below(max + 1) {
        let n = names[r.below(names.len())];
        let v = val(r, -1.0);
        out.push(format!("\"{n}\":{v}"));
    }
    out.join(",")
}

fn blend(r: &mut Rng, presets: &[&str], max: usize) -> String {
    let mut out = Vec::new();
    for _ in 0..r.below(max) + 1 {
        let p = presets[r.below(presets.len())];
        let w = val(r, 0.0);
        out.push(format!(r#"{{"presetId":"{p}","weight":{w}}}"#));
    }
    out.join(",")
}

fn realistic(r: &mut Rng, prop: &[&str], reg: &[&str], presets: &[&str]) -> String {
    let age = match r.below(12) {
        0 => 0.0,
        1 => 100.0,
        2 => (r.unit() * 30.0).round() / 10.0,
        _ => (r.unit() * 1000.0).round() / 10.0,
    };
    let (sex, height, weight, muscle, fat) = (val(r, 0.0), val(r, 0.0), val(r, 0.0), val(r, 0.0), val(r, 0.0));
    let (p, g) = (record(r, prop, 14), record(r, reg, 6));
    let global = if r.chance(0.8) { blend(r, presets, 4) } else { String::new() };
    let mut regions = Vec::new();
    for name in FACE_REGIONS {
        if r.chance(0.2) {
            regions.push(format!("\"{name}\":[{}]", blend(r, presets, 2)));
        }
    }
    format!(
        r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":{sex},"height":{height},"weight":{weight},"muscle":{muscle},"bodyFat":{fat},"proportions":{{{p}}},"regionalShape":{{{g}}}}},"face":{{"presetBlend":[{global}],"regionBlends":{{{}}}}}}}"#,
        regions.join(",")
    )
}

fn main() {
    let count: usize = std::env::args().nth(1).and_then(|a| a.parse().ok()).unwrap_or(10_000);
    let t = Instant::now();
    let mut h = common::human();
    let made = t.elapsed().as_secs_f64() * 1e3;
    let pk = common::pack();
    let names = |g: Group| pk.controls.iter().filter(|c| c.group == g).map(|c| c.name.as_str()).collect::<Vec<_>>();
    let (prop, reg) = (names(Group::Proportions), names(Group::Regional));
    let presets: Vec<&str> = pk.presets.iter().map(|p| p.id.as_str()).collect();

    let out = concat!(env!("CARGO_MANIFEST_DIR"), "/../../.cache/human/fuzz-bake.jsonl");
    std::fs::create_dir_all(std::path::Path::new(out).parent().unwrap()).unwrap();
    let mut file = std::io::BufWriter::new(std::fs::File::create(out).unwrap());
    let (mut times, mut refused, mut fold, mut fuzzed) = (Vec::with_capacity(count), 0usize, 0u32, 0usize);
    for seed in 0..count as u32 {
        let mut r = Rng(accra_human::hash32(seed ^ 0xb4ce));
        let text = if seed % 10 == 9 {
            fuzzed += 1;
            let mut doc = gen(&mut r, &schema::DNA, 0);
            if let Json::Obj(kv) = &mut doc {
                kv.retain(|(k, _)| k != "schemaVersion");
                kv.insert(0, ("schemaVersion".into(), Json::Num(1.0)));
            }
            doc.to_string()
        } else {
            realistic(&mut r, &prop, &reg, &presets)
        };
        if json::parse(&h.set_dna(&text)).ok().and_then(|v| v.get("ok").cloned()) != Some(Json::Bool(true)) {
            refused += 1;
            continue;
        }
        let canonical = h.dna();
        let t = Instant::now();
        h.set_dna(&canonical);
        let hash = h.bake();
        let _ = h.measure();
        let ms = t.elapsed().as_secs_f64() * 1e3;
        times.push(ms);
        fold = accra_human::hash32(fold ^ hash);
        let mut line = String::from("{\"dna\":");
        json::write_str(&canonical, &mut line);
        line.push_str(&format!(",\"hash\":{hash},\"ms\":{:.4}}}\n", ms));
        file.write_all(line.as_bytes()).unwrap();
    }
    file.flush().unwrap();
    times.sort_by(f64::total_cmp);
    let q = |f: f64| times[((times.len() - 1) as f64 * f).round() as usize];
    eprintln!(
        "fuzz bake (native): {} baked ({fuzzed} from the fuzz generator, {refused} refused), Human made in {made:.0} ms; \
         set + bake + measure p50 {:.2} ms, p95 {:.2}, max {:.2}; hashes folded {fold:08x}; wrote {out}",
        times.len(),
        q(0.5),
        q(0.95),
        q(1.0)
    );
}
