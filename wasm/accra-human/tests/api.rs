//! The worker's API (src/api.rs), natively: what src/human/worker.ts calls, made from the pack's files.

mod common;

use accra_human::bake::Baker;
use accra_human::json::{self, Json};
use accra_human::morph;
use common::{human, pack};

const DNA: &str = r#"{"schemaVersion":1,"body":{"age":41.3,"sex":0.27,"height":0.71,"weight":0.62,"muscle":0.44,"bodyFat":0.58,
  "proportions":{"armslegs/foot-scale":0.2,"torso/torso-scale-horiz":-0.35,"proportions/balance":0.4},
  "regionalShape":{"stomach/stomach-pregnant":-0.3,"breast/size":0.5}},
  "face":{"presetBlend":[{"presetId":"placeholder-01","weight":0.6},{"presetId":"placeholder-12","weight":0.4}],
    "regionBlends":{"nose":[{"presetId":"placeholder-05","weight":0.8}]}}}"#;

fn report(s: &str) -> Json {
    json::parse(s).unwrap_or_else(|_| panic!("not JSON: {s}"))
}

#[test]
fn a_dna_in_a_bake_out() {
    let mut h = human();
    let r = report(&h.set_dna(DNA));
    assert_eq!(r.get("ok"), Some(&Json::Bool(true)), "{r:?}");
    assert!(r.get("unknown").unwrap().arr().unwrap().is_empty());
    let face = r.get("face").unwrap();
    let (d, unusual) = (face.get("d").unwrap().num().unwrap(), face.get("unusual").unwrap().num().unwrap());
    assert!(d > 0.0 && d < unusual, "a blend of two presets is not unusual: d {d}, unusual {unusual}");

    // the same bake as the Baker's own, through the API
    let hash = h.bake();
    let mut b = Baker::new(pack());
    assert_eq!(hash, b.bake(pack(), &morph::weights(pack(), h.params())));
    let n = h.vertex_count() as usize;
    let view = |p: *const f32, len: usize| unsafe { std::slice::from_raw_parts(p, len) };
    assert_eq!(view(h.position_ptr(), 3 * n), &b.position[..]);
    assert_eq!(view(h.normal_ptr(), 3 * n), &b.normal[..]);
    assert_eq!(view(h.tangent_ptr(), 4 * n), &b.tangent[..]);
    assert_eq!(view(h.uv_ptr(), 2 * n), &b.topo.uv[..]);
    assert_eq!(h.index_count() as usize, b.topo.tris.len());
    let cm = h.measure();
    assert_eq!(cm.len(), 11);
    let baked = r.get("statureM").and_then(Json::num).unwrap() as f32;
    assert!((cm[0] - baked * 100.0).abs() < 0.01, "measured {} cm, baked stature {baked} m", cm[0]);
    assert!((baked - morph::baked_stature(pack(), h.weights())).abs() < 1e-5);

    // the binary form sets the same body, within quantisation
    let bytes = h.encode();
    let mut g = human();
    assert_eq!(report(&g.set_dna_binary(&bytes)).get("ok"), Some(&Json::Bool(true)));
    g.bake();
    let worst = view(g.position_ptr(), 3 * n).iter().zip(view(h.position_ptr(), 3 * n)).map(|(a, b)| (a - b).abs()).fold(0.0f32, f32::max);
    assert!(worst < 1e-4, "{worst}");
    eprintln!(
        "api: hash {hash:08x}, {n} vertices, {} indices, {} B binary; height {:.2} cm (asked {:.2} before the controls)",
        h.index_count(),
        bytes.len(),
        cm[0],
        h.weights().stature * 100.0
    );
}

#[test]
fn refusals_leave_the_dna_as_it_was() {
    let mut h = human();
    h.set_dna(DNA);
    let before = h.dna();
    for bad in ["{}", "[1]", "not json", r#"{"schemaVersion":7}"#] {
        let r = report(&h.set_dna(bad));
        assert_eq!(r.get("ok"), Some(&Json::Bool(false)), "{bad}");
        assert!(r.get("refused").and_then(Json::str).is_some());
    }
    assert_eq!(report(&h.set_dna_binary(b"HDNA\x01")).get("ok"), Some(&Json::Bool(false)));
    assert_eq!(h.dna(), before);
    // repairs are reported, not refused
    let r = report(&h.set_dna(r#"{"schemaVersion":1,"body":{"age":140,"proportions":{"no/such-control":0.5}}}"#));
    assert_eq!(r.get("ok"), Some(&Json::Bool(true)));
    let issues = r.get("issues").unwrap().arr().unwrap();
    assert!(issues.iter().any(|i| i.get("path").and_then(Json::str) == Some("body.age")), "{issues:?}");
    assert_eq!(r.get("unknown").unwrap().arr().unwrap().len(), 1);
}

#[test]
fn the_solve_reads_the_dnas_pins() {
    let mut h = human();
    h.set_dna(r#"{"schemaVersion":1,"body":{"age":30,"sex":0.2}}"#);
    h.bake();
    let cm = h.measure();
    let pinned = format!(
        r#"{{"schemaVersion":1,"body":{{"age":30,"sex":0.2,"measurementsLocked":{{"height":{:.2},"waist":{:.2},"inseam":{:.2}}}}}}}"#,
        cm[0] * 1.03, cm[2] * 0.95, cm[4] * 1.02
    );
    h.set_dna(&pinned);
    let r = report(&h.solve());
    assert_eq!(r.get("converged"), Some(&Json::Bool(true)), "{r:?}");
    assert_eq!(r.get("pins").and_then(Json::num), Some(3.0));
    let changed = r.get("changed").unwrap().arr().unwrap();
    assert!(changed.iter().any(|c| c.get("field").and_then(Json::str) == Some("body.height")));
    assert!(changed.iter().any(|c| c.get("key").and_then(Json::str) == Some("measure/measure-waist-circ")));
    // the DNA is the caller's: the solve changed nothing here
    assert_eq!(report(&h.set_dna(&pinned)).get("ok"), Some(&Json::Bool(true)));
    eprintln!("api solve: {}", h.solve());
}

#[test]
fn affected_sets_by_name() {
    let mut h = human();
    h.set_dna(DNA);
    let n = h.affected("body.proportions:armslegs/foot-scale");
    assert!(n > 0);
    let ids = unsafe { std::slice::from_raw_parts(h.affected_ids_ptr(), n as usize) };
    assert!(ids.windows(2).all(|w| w[0] < w[1]));
    assert!(h.affected("face.regionBlends:nose:0") > 0);
    assert!(h.affected("face.presetBlend:1") > 0);
    assert!(h.affected("body.age") > 0);
    assert_eq!(h.affected("body.nothing"), -1);
    assert_eq!(h.affected("face.regionBlends:elbow:0"), -1);
    // a preset index past the blend moves nothing
    assert_eq!(h.affected("face.presetBlend:9"), 0);
}

#[test]
fn the_binary_dictionary_covers_the_pack() {
    use accra_human::{morph, names, pack::Group};
    let missing: Vec<&str> = pack()
        .controls
        .iter()
        .filter(|c| c.group != Group::Face)
        .map(|c| c.name.as_str())
        .chain([morph::BALANCE, morph::BREAST_SIZE, morph::BREAST_FIRMNESS])
        .filter(|n| names::place(n).is_none())
        .collect();
    assert!(missing.is_empty(), "not in src/names.txt (cargo run --example dna_names -- --write): {missing:?}");
}

/// the live drag preview (ADR-0001 as amended): the slopes each way predict the bake of a moved DNA, exactly for a
/// control (linear) and closely for a macro (a secant)
#[test]
fn the_live_slopes_predict_the_bake() {
    let mut h = human();
    let n = 3 * h.vertex_count() as usize;
    let view = |p: *const f32, len: usize| unsafe { std::slice::from_raw_parts(p, len) }.to_vec();
    let moved = |h: &mut accra_human::Human, from: &str, to: &str| {
        assert!(h.set_dna(&DNA.replace(from, to)).contains("\"ok\":true"));
        h.bake();
        view(h.position_ptr(), n)
    };
    for (param, from, up, down, cases) in [
        ("body.regionalShape:stomach/stomach-pregnant", "\"stomach/stomach-pregnant\":-0.3", 0.2f32, 0.2f32,
         vec![(0.2f32, "\"stomach/stomach-pregnant\":-0.1", 2e-5f32), (-0.15, "\"stomach/stomach-pregnant\":-0.45", 2e-5)]),
        ("body.weight", "\"weight\":0.62", 0.05, 0.05, vec![(0.03, "\"weight\":0.65", 1e-3), (-0.05, "\"weight\":0.57", 1e-3)]),
    ] {
        assert!(h.set_dna(DNA).contains("\"ok\":true"));
        let hash = h.live(param, up, down).unwrap();
        assert_eq!(hash, h.bake(), "live leaves the DNA's own bake in the buffers");
        let base = view(h.position_ptr(), n);
        let slopes = view(h.live_ptr(), 4 * n);
        assert!(slopes.iter().all(|x| x.is_finite()));
        for (dc, to, tol) in cases {
            let want = moved(&mut h, from, to);
            let s = if dc > 0.0 { &slopes[..n] } else { &slopes[n..2 * n] };
            let worst = (0..n).map(|i| (base[i] + dc * s[i] - want[i]).abs()).fold(0.0f32, f32::max);
            assert!(worst < tol, "{param} by {dc}: the live preview is {:.4} mm off the bake", worst * 1000.0);
        }
    }
    assert!(h.live("body.nothing", 0.1, 0.1).is_err());
}
