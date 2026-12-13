//! Phase 5's identity-safety check (PLAN.md; ADR-0009, "Identity safety"): no face the DNA can make sits nearer than
//! D_MIN to a source identity, in the whitened identity space.
//! - Made faces: seeded DNAs through the worker's API (api.rs): 1 to 3 presets blended, region blends, a sculpt of up
//!   to 8 landmarks (±6 mm each), asymmetry, any age and sex. For each, the identity the bake uses (after the guard)
//!   is measured against every source.
//! - Placed faces: each source itself, and each with a nudge of 0.5 and of 1.5 whitened units, put through the guard:
//!   every one comes out at D_MIN or further.
//!
//! Until the face library (Phase 4b) the sources are the 32 synthetic ones (identity.rs). Writes
//! docs/adam/phase-5/identity-check.json; exits non-zero on a failure.
//!   cargo run --release --locked --example identity_check -- [count]

#[path = "../tests/common/mod.rs"]
mod common;

use accra_human::identity::{guard, synthetic_sources, D_MIN, SYNTHETIC_SOURCES};
use accra_human::json::{self, Json};
use accra_human::schema::FACE_REGIONS;
use common::gen::Rng;

fn dist(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| (x - y) * (x - y)).sum::<f32>().sqrt()
}

fn val(r: &mut Rng, lo: f64, hi: f64) -> f64 {
    ((lo + (hi - lo) * r.unit()) * 1e4).round() / 1e4
}

fn blend(r: &mut Rng, presets: &[&str], max: usize) -> String {
    (0..r.below(max) + 1)
        .map(|_| format!(r#"{{"presetId":"{}","weight":{}}}"#, presets[r.below(presets.len())], val(r, 0.0, 1.0)))
        .collect::<Vec<_>>()
        .join(",")
}

fn main() {
    let count: usize = std::env::args().nth(1).and_then(|a| a.parse().ok()).unwrap_or(1000);
    let mut h = common::human_face();
    let pk = common::pack();
    let presets: Vec<&str> = pk.presets.iter().map(|p| p.id.as_str()).collect();
    let ids = common::landmark_ids();
    let k = pk.identity.len();
    let sources = synthetic_sources(k);
    let mut failures = Vec::new();

    // ---- made faces
    let (mut before, mut after, mut pushed, mut refused) = (Vec::new(), Vec::new(), 0usize, 0usize);
    for seed in 0..count as u32 {
        let mut r = Rng(accra_human::hash32(seed ^ 0x1d5a));
        let mut regions = Vec::new();
        for name in FACE_REGIONS {
            if r.chance(0.25) {
                regions.push(format!("\"{name}\":[{}]", blend(&mut r, &presets, 2)));
            }
        }
        let sculpt: Vec<String> = (0..r.below(9))
            .map(|_| format!("\"{}\":[{},{},{}]", ids[r.below(ids.len())], val(&mut r, -0.006, 0.006), val(&mut r, -0.006, 0.006), val(&mut r, -0.006, 0.006)))
            .collect();
        let text = format!(
            r#"{{"schemaVersion":1,"body":{{"age":{},"sex":{}}},"face":{{"presetBlend":[{}],"regionBlends":{{{}}},"sculpt":{{{}}},"asymmetry":{}}}}}"#,
            val(&mut r, 1.0, 90.0), val(&mut r, 0.0, 1.0), blend(&mut r, &presets, 3), regions.join(","), sculpt.join(","), val(&mut r, 0.0, 1.0),
        );
        let rep = json::parse(&h.set_dna(&text)).unwrap();
        if rep.get("ok") != Some(&Json::Bool(true)) {
            refused += 1;
            continue;
        }
        let w = h.weights();
        let near = sources.iter().map(|s| dist(&w.identity, s)).fold(f32::INFINITY, f32::min);
        before.push(w.guard.before);
        after.push(near);
        if w.guard.pushed {
            pushed += 1;
        }
        if near < D_MIN - 1e-3 {
            failures.push(format!("made face {seed}: {near:.3} from a source"));
        }
    }

    // ---- placed faces: on each source, and nudged off it
    let mut placed = 0usize;
    let mut placed_min = f32::INFINITY;
    for (i, s) in sources.iter().enumerate() {
        for nudge in [0.0f32, 0.5, 1.5] {
            let mut c = s.clone();
            if nudge > 0.0 {
                let mut r = Rng(accra_human::hash32(i as u32 * 7 + nudge.to_bits()));
                let d: Vec<f32> = (0..k).map(|_| r.unit() as f32 - 0.5).collect();
                let n = d.iter().map(|x| x * x).sum::<f32>().sqrt().max(1e-6);
                for (x, y) in c.iter_mut().zip(&d) {
                    *x += y / n * nudge;
                }
            }
            let g = guard(&mut c, &sources);
            let near = sources.iter().map(|t| dist(&c, t)).fold(f32::INFINITY, f32::min);
            placed += 1;
            placed_min = placed_min.min(near);
            if !g.pushed || near < D_MIN - 1e-3 {
                failures.push(format!("placed on source {i} (nudge {nudge}): pushed {}, {near:.3} from a source", g.pushed));
            }
        }
    }

    let mut b = before.clone();
    b.sort_by(|x, y| x.total_cmp(y));
    let q = |p: f64| b.get(((b.len() as f64 - 1.0) * p).round() as usize).copied().unwrap_or(f32::NAN);
    let after_min = after.iter().copied().fold(f32::INFINITY, f32::min);
    let report = format!(
        r#"{{
  "tool": "wasm/accra-human/examples/identity_check.rs",
  "space": "GNM's identity, whitened ({k} coefficients)",
  "sources": {{ "kind": "synthetic (until the face library, Phase 4b)", "count": {SYNTHETIC_SOURCES} }},
  "dMin": {D_MIN},
  "made": {{ "faces": {}, "refused": {refused}, "pushed": {pushed}, "nearestBefore": {{ "min": {:.3}, "p1": {:.3}, "p5": {:.3}, "median": {:.3} }}, "nearestAfterMin": {:.3} }},
  "placed": {{ "faces": {placed}, "nearestAfterMin": {:.3} }},
  "failures": {:?},
  "pass": {}
}}
"#,
        before.len(), q(0.0), q(0.01), q(0.05), q(0.5), after_min, placed_min, failures, failures.is_empty()
    );
    let out = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/adam/phase-5/identity-check.json");
    std::fs::write(out, &report).unwrap();
    print!("{report}");
    if !failures.is_empty() {
        std::process::exit(1);
    }
}
