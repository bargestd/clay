//! The bake against the real pack (public/data/v1/npc/human/, git-ignored: run the importer and the age calibration
//! first). Stature, the age anchors, the height z-score, identity across age, the affected sets and determinism.

mod common;

use accra_human::dna::{self, Params};
use accra_human::morph::{self, Param};
use accra_human::schema;
use common::{pack, params};

fn body(age: f32, sex: f32, height: f32) -> Params {
    params(&format!(r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":{sex},"height":{height}}}}}"#))
}

fn bake(p: &Params) -> (morph::Weights, Vec<f32>) {
    let pk = pack();
    let w = morph::weights(pk, p);
    let mut out = vec![0.0; 3 * pk.base.n];
    morph::morph(pk, &w, &mut out);
    (w, out)
}

fn stature(pos: &[f32]) -> f32 {
    let (mut lo, mut hi) = (f32::INFINITY, f32::NEG_INFINITY);
    for v in pos.chunks(3) {
        lo = lo.min(v[1]);
        hi = hi.max(v[1]);
    }
    hi - lo
}

fn hash(pos: &[f32]) -> u32 {
    pos.iter().fold(0x9E37_79B9u32, |h, x| accra_human::hash32(h ^ x.to_bits()))
}

#[test]
fn the_pack_loads_whole() {
    let p = pack();
    assert_eq!(p.base.n, 13_380);
    assert_eq!(p.targets.len(), 1_269);
    assert_eq!(p.controls.len(), 394);
    assert_eq!(p.presets.len(), 16);
    assert!(p.presets.iter().all(|x| x.placeholder));
    assert_eq!(p.calib.anchors[0].len(), 9);
}

/// every age anchor, both sexes, at the median: the stature is the median, the floor is y = 0
#[test]
fn anchors_hit_their_median_stature() {
    let pk = pack();
    let mut worst = 0.0f32;
    for g in 0..2 {
        for a in &pk.calib.anchors[g] {
            let (w, pos) = bake(&body(a.years, g as f32, 0.5));
            let st = stature(&pos);
            let err = (st - a.stature_m).abs() / a.stature_m;
            worst = worst.max(err);
            assert!(err < 0.01, "{}y sex {g}: stature {st:.4} m, median {:.4} (scale {:.4})", a.years, a.stature_m, w.scale);
            let floor = pos.chunks(3).map(|v| v[1]).fold(f32::INFINITY, f32::min);
            assert_eq!(floor, 0.0);
        }
    }
    eprintln!("anchors: worst stature error {:.3} %", worst * 100.0);
}

/// height is a z-score: 0 and 1 are the median less and more three standard deviations of 4.3 %
#[test]
fn height_is_a_z_score() {
    for (years, sex) in [(30.0, 0.0), (30.0, 1.0), (8.0, 0.5), (70.0, 0.3)] {
        let (_, mid) = bake(&body(years, sex, 0.5));
        let (_, tall) = bake(&body(years, sex, 1.0));
        let (_, short) = bake(&body(years, sex, 0.0));
        let (m, t, s) = (stature(&mid), stature(&tall), stature(&short));
        let k = pack().calib.stature_sd * pack().calib.height_sds;
        assert!(((t / m) - (1.0 + k)).abs() < 0.01, "{years}y {sex}: tall {t:.3} / {m:.3}");
        assert!(((s / m) - (1.0 - k)).abs() < 0.01, "{years}y {sex}: short {s:.3} / {m:.3}");
    }
}

/// the same face at 8 and at 40: the identity's displacement field, measured relative to head size, keeps its shape
#[test]
fn identity_survives_age() {
    let face = r#""face":{"presetBlend":[{"presetId":"placeholder-03","weight":0.7},{"presetId":"placeholder-09","weight":0.3}]}"#;
    let field = |age: f32| -> Vec<f32> {
        let with = params(&format!(r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":0.4}},{face}}}"#));
        let without = body(age, 0.4, 0.5);
        let (w, a) = bake(&with);
        let (_, b) = bake(&without);
        let k = 1.0 / (w.k_face * w.scale); // back to the base head's size
        a.iter().zip(&b).map(|(x, y)| (x - y) * k).collect()
    };
    let (young, old) = (field(8.0), field(40.0));
    let dot: f64 = young.iter().zip(&old).map(|(a, b)| (*a as f64) * (*b as f64)).sum();
    let na: f64 = young.iter().map(|a| (*a as f64).powi(2)).sum::<f64>().sqrt();
    let nb: f64 = old.iter().map(|b| (*b as f64).powi(2)).sum::<f64>().sqrt();
    let corr = dot / (na * nb);
    let ratio = na / nb;
    eprintln!("identity across age: correlation {corr:.4}, size ratio {ratio:.4} (after head-size normalisation)");
    assert!(corr > 0.98, "correlation {corr}");
    assert!((ratio - 1.0).abs() < 0.05, "ratio {ratio}");
}

#[test]
fn affected_sets() {
    let pk = pack();
    let p = params(r#"{"schemaVersion":1,"body":{"age":30,"sex":0.5,"proportions":{"armslegs/foot-scale":0.2}}}"#);
    // a body control: exactly its targets, each at rate k_body
    let a = morph::affected(pk, &p, &Param::Proportion("armslegs/foot-scale".into()));
    let c = &pk.controls[pk.control("armslegs/foot-scale").unwrap()];
    let ids: Vec<u32> = a.targets.iter().map(|t| t.0).collect();
    assert_eq!(ids, c.pos);
    let k = morph::weights(pk, &p).k_body;
    assert!(a.targets.iter().all(|t| (t.2 - k).abs() < 1e-3), "{:?} vs {k}", a.targets);
    assert_eq!(a.d_scale, 0.0);
    // a macro: sex moves every live macro target that has a gender, and the body controls too (they scale with the
    // macro body's stature, which sex changes), the normal bite's lip targets (every face has them, morph.rs
    // NORMAL_BITE, and they scale with the head, which sex changes), and the scale
    let s = morph::affected(pk, &p, &Param::Sex);
    let w = morph::weights(pk, &p);
    let bite = morph::LIP_CONTROLS.iter().zip(morph::NORMAL_BITE).filter(|(_, b)| *b != 0.0).flat_map(|(n, b)| {
        let c = &pk.controls[pk.control(n).unwrap()];
        if b > 0.0 { c.pos.clone() } else { c.neg.clone() }
    });
    let mut want: Vec<u32> = (0..pk.targets.len())
        .filter(|&t| w.w[t] != 0.0 && pk.targets[t].factor(accra_human::pack::Axis::Gender) != accra_human::pack::NO_FACTOR)
        .map(|t| t as u32)
        .chain(c.pos.iter().copied())
        .chain(bite)
        .collect();
    want.sort();
    let got: Vec<u32> = s.targets.iter().map(|t| t.0).collect();
    eprintln!("affected: foot-scale {} targets over {} vertices; sex {} targets, d scale {:.4}",
        a.targets.len(), c.vertices.len(), s.targets.len(), s.d_scale);
    assert_eq!(got, want);
    assert!(s.d_scale != 0.0);
}

/// the same DNA bakes to the same bits: twice, from JSON and from the binary form, and in another thread
#[test]
fn deterministic() {
    let text = r#"{"schemaVersion":1,"body":{"age":41.3,"sex":0.27,"height":0.71,"weight":0.62,"muscle":0.44,"bodyFat":0.58,
      "proportions":{"armslegs/foot-scale":0.2,"torso/torso-scale-horiz":-0.35,"proportions/balance":0.4},
      "regionalShape":{"stomach/stomach-pregnant":-0.3,"breast/size":0.5}},
      "face":{"presetBlend":[{"presetId":"placeholder-01","weight":0.6},{"presetId":"placeholder-12","weight":0.4}],
        "regionBlends":{"nose":[{"presetId":"placeholder-05","weight":0.8}]}}}"#;
    let (v, _) = schema::validate_text(text).unwrap();
    let p = dna::params(&v);
    let (w, a) = bake(&p);
    assert!(w.unknown.is_empty(), "{:?}", w.unknown);
    let (_, b) = bake(&p);
    let back = dna::params(&schema::validate(&dna::decode(&dna::encode(&v)).unwrap()).unwrap().0);
    let (_, c) = bake(&back);
    let d = std::thread::spawn(move || bake(&p).1).join().unwrap();
    assert_eq!(hash(&a), hash(&b));
    assert_eq!(hash(&a), hash(&d));
    let diff = a.iter().zip(&c).map(|(x, y)| (x - y).abs()).fold(0.0f32, f32::max);
    eprintln!("deterministic: hash {:08x}; from the binary form, at most {:.2e} m away (the binary form is exact)", hash(&a), diff);
    assert!(diff < 1e-4);
}

#[test]
fn render_bake_normals_tangents() {
    use accra_human::bake::Baker;
    let pk = pack();
    let mut b = Baker::new(pk);
    let r = b.topo.vertices();
    let p = params(r#"{"schemaVersion":1,"body":{"age":34,"sex":0.6,"height":0.6},"face":{"presetBlend":[{"presetId":"placeholder-02","weight":1}]}}"#);
    let w = morph::weights(pk, &p);
    let h1 = b.bake(pk, &w);
    let h2 = b.bake(pk, &w);
    assert_eq!(h1, h2);
    assert_eq!(b.topo.tris.len() / 3, 26_756);
    // every normal and tangent unit, tangents orthogonal to normals, w ±1; seams share normals
    let mut worst_dot = 0.0f32;
    let mut seen: Vec<Option<[f32; 3]>> = vec![None; pk.base.n];
    let mut seam_pairs = 0;
    for rv in 0..r {
        let n = &b.normal[3 * rv..3 * rv + 3];
        let t = &b.tangent[4 * rv..4 * rv + 4];
        let ln = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
        let lt = (t[0] * t[0] + t[1] * t[1] + t[2] * t[2]).sqrt();
        assert!((ln - 1.0).abs() < 1e-5 && (lt - 1.0).abs() < 1e-5, "rv {rv}: |n| {ln} |t| {lt}");
        assert!(t[3] == 1.0 || t[3] == -1.0);
        worst_dot = worst_dot.max((n[0] * t[0] + n[1] * t[1] + n[2] * t[2]).abs());
        let v = b.topo.src[rv] as usize;
        let nn = [n[0], n[1], n[2]];
        match seen[v] {
            Some(prev) => {
                assert_eq!(prev, nn, "a seam's two sides disagree at base vertex {v}");
                seam_pairs += 1;
            }
            None => seen[v] = Some(nn),
        }
    }
    assert!(worst_dot < 1e-5, "{worst_dot}");
    // outward: the crown faces up, the chin forward-down
    let crown_rv = b.topo.src.iter().position(|&v| v as usize == pk.calib.crown).unwrap();
    assert!(b.normal[3 * crown_rv + 1] > 0.9);
    let hands: usize = (0..r).filter(|&rv| b.tangent[4 * rv + 3] < 0.0).count();
    eprintln!("render bake: {r} render vertices ({} base, {seam_pairs} seam copies), {} triangles, \
        tangent·normal ≤ {worst_dot:.1e}, {hands} left-handed; hash {h1:08x}", pk.base.n, b.topo.tris.len() / 3);
}

#[test]
fn bake_time_native() {
    use accra_human::bake::Baker;
    let pk = pack();
    let mut b = Baker::new(pk);
    let p = params(r#"{"schemaVersion":1,"body":{"age":34,"sex":0.6,"height":0.6,"weight":0.3,"muscle":0.7},"face":{"presetBlend":[{"presetId":"placeholder-02","weight":1}]}}"#);
    let mut ms = Vec::new();
    for _ in 0..20 {
        let t0 = std::time::Instant::now();
        let w = morph::weights(pk, &p);
        b.bake(pk, &w);
        ms.push(t0.elapsed().as_secs_f64() * 1e3);
    }
    ms.sort_by(|a, b| a.partial_cmp(b).unwrap());
    eprintln!("bake (native, {} build): p50 {:.2} ms, max {:.2} ms over 20", if cfg!(debug_assertions) { "debug" } else { "release" }, ms[10], ms[19]);
}

/// the lips (Kobina, 20 Nov 2026): every face starts from a normal bite, the upper lip ahead of the lower; each lip's
/// fullness is its own, and the bite moves the lower lip and the chin together, back (overbite) or forward (underbite);
/// the philtrum's groove and the cupid's bow are real shape (21 Nov 2026)
#[test]
fn lips_and_the_normal_bite() {
    let face = accra_human::json::parse(&String::from_utf8(common::read("face.json")).unwrap()).unwrap();
    let lm = |id: &str| -> usize {
        face.get("landmarks").unwrap().arr().unwrap().iter().find(|l| l.get("id").and_then(|x| x.str()) == Some(id))
            .and_then(|l| l.get("vertex")).and_then(|v| v.num()).unwrap() as usize
    };
    let (upper, lower, chin) = (lm("upper-lip"), lm("lower-lip"), lm("chin"));
    let lips = |l: &str| bake(&params(&format!(r#"{{"schemaVersion":1,"face":{{"lips":{{{l}}}}}}}"#))).1;
    let z = |pos: &[f32], v: usize| pos[3 * v + 2];
    let zero = lips("");
    // the normal bite: the upper lip stands ahead of the lower
    assert!(z(&zero, upper) - z(&zero, lower) > 0.004, "upper {} lower {}", z(&zero, upper), z(&zero, lower));
    // the same with every field at 0 (absent and 0 are one face)
    let all0 = lips(r#""upperVolume":0,"upperHeight":0,"lowerVolume":0,"lowerHeight":0,"bite":0,"philtrum":0,"bow":0"#);
    assert_eq!(hash(&zero), hash(&all0));
    // each lip's fullness moves its own lip forward, not the other
    let up = lips(r#""upperVolume":1"#);
    assert!(z(&up, upper) > z(&zero, upper) + 0.0005 && (z(&up, lower) - z(&zero, lower)).abs() < 1e-5);
    let low = lips(r#""lowerVolume":1"#);
    assert!(z(&low, lower) > z(&zero, lower) + 0.002 && (z(&low, upper) - z(&zero, upper)).abs() < 1e-5);
    // the bite: the lower lip and the chin together, the upper lip held
    for (b, sign) in [("1", 1.0f32), ("-1", -1.0)] {
        let p = lips(&format!(r#""bite":{b}"#));
        for v in [lower, chin] {
            assert!(sign * (z(&p, v) - z(&zero, v)) > 0.004, "bite {b}: vertex {v} moved {}", z(&p, v) - z(&zero, v));
        }
        assert!((z(&p, upper) - z(&zero, upper)).abs() < 1e-5);
    }
    // an underbite brings the lower lip out past the upper
    let under = lips(r#""bite":1"#);
    assert!(z(&under, lower) > z(&under, upper), "underbite: lower {} upper {}", z(&under, lower), z(&under, upper));
    // the philtrum (Kobina, 21 Nov 2026): its groove, on the midline between the nose and the upper lip, deeper at 1
    // and filled at -1; the lips themselves held
    let (sn, peak) = (lm("subnasale"), lm("bow-peak-l"));
    let y = |pos: &[f32], v: usize| pos[3 * v + 1];
    let groove: Vec<usize> = (0..zero.len() / 3)
        .filter(|&v| zero[3 * v].abs() < 5e-4 && y(&zero, v) > y(&zero, upper) + 0.002 && y(&zero, v) < y(&zero, sn) - 0.001)
        .filter(|&v| z(&zero, v) > z(&zero, upper) - 0.01)
        .collect();
    assert!(!groove.is_empty());
    let dz = |pos: &[f32]| groove.iter().map(|&v| z(pos, v) - z(&zero, v)).fold((0.0f32, 0.0f32), |(a, b), d| (a.min(d), b.max(d)));
    let deep = lips(r#""philtrum":1"#);
    assert!(dz(&deep).0 < -0.001, "philtrum 1: the groove moved {:?}", dz(&deep));
    assert!((z(&deep, upper) - z(&zero, upper)).abs() < 1e-5 && (z(&deep, lower) - z(&zero, lower)).abs() < 1e-5);
    let flat = lips(r#""philtrum":-1"#);
    assert!(dz(&flat).1 > 0.0015, "philtrum -1: the groove moved {:?}", dz(&flat));
    // the cupid's bow: its peaks raised, its middle (the upper lip's landmark) not, at 1 twice the target's 3 mm
    let bow = lips(r#""bow":1"#);
    let rise = y(&bow, peak) - y(&zero, peak);
    assert!(rise > 0.002 && y(&bow, upper) - y(&zero, upper) < 0.0005, "bow 1: peak {rise}, middle {}", y(&bow, upper) - y(&zero, upper));
    let half = lips(r#""bow":0.5"#);
    assert!(((y(&half, peak) - y(&zero, peak)) * 2.0 - rise).abs() < 2e-4, "the bow is linear in its setting");
}

/// body.definition (ADR-0044): absent or 0 it changes no bit, and none on a child; full, it takes the waist in and keeps
/// the stature
#[test]
fn definition_leans_the_waist() {
    let pk = pack();
    let one = |age: f32, sex: f32, muscle: f32, extra: &str| params(&format!(r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":{sex},"muscle":{muscle}{extra}}}}}"#));
    let (none, zero) = (bake(&one(30.0, 1.0, 1.0, "")), bake(&one(30.0, 1.0, 1.0, r#","definition":0"#)));
    assert_eq!(none.0, zero.0);
    assert_eq!(hash(&none.1), hash(&zero.1));
    assert_eq!(bake(&one(8.0, 1.0, 1.0, "")).0.w, bake(&one(8.0, 1.0, 1.0, r#","definition":1"#)).0.w);
    let mut me = common::measurer();
    for (sex, name) in [(1.0, "man"), (0.0, "woman")] {
        let (a, b) = (bake(&one(30.0, sex, 1.0, "")), bake(&one(30.0, sex, 1.0, r#","definition":1"#)));
        let (ma, mb) = (me.full(&a.1), me.full(&b.1));
        eprintln!("{name}: height {:.3} -> {:.3}, chest {:.3} -> {:.3}, waist {:.3} -> {:.3}, hips {:.3} -> {:.3} m", ma[0], mb[0], ma[1], mb[1], ma[2], mb[2], ma[3], mb[3]);
        assert!(mb[2] < ma[2] - 0.005, "{name}: the waist {} -> {}", ma[2], mb[2]);
        assert!((mb[0] - ma[0]).abs() < 0.005, "{name}: the height {} -> {}", ma[0], mb[0]);
    }
    let aff = morph::affected(pk, &one(30.0, 1.0, 1.0, r#","definition":0.5"#), &Param::Definition);
    assert!(aff.targets.iter().any(|t| t.2 != 0.0));
}
