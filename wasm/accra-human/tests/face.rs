//! The face (ADR-0009): the parts in the bake and the rig, the sculpt solve, the presets' asymmetry, the old names'
//! aliases. Against the real pack (git-ignored: tools/human/import_makehuman.py, rig.py, face.py first).

mod common;

use accra_human::json::{self, Json};
use accra_human::pack::ControlKind;
use common::{human, human_face, landmark_ids, pack, read};

fn report(s: &str) -> Json {
    json::parse(s).unwrap_or_else(|_| panic!("not JSON: {s}"))
}

fn lm(ids: &[String], id: &str) -> usize {
    ids.iter().position(|x| x == id).unwrap_or_else(|| panic!("no landmark {id}"))
}

fn at(p: &[f32], i: usize) -> [f32; 3] {
    [p[3 * i], p[3 * i + 1], p[3 * i + 2]]
}

fn dist(a: [f32; 3], b: [f32; 3]) -> f32 {
    ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt()
}

#[test]
fn the_pack_knows_its_face_controls() {
    let p = pack();
    let count = |k: ControlKind| p.controls.iter().filter(|c| c.kind == k).count();
    assert_eq!((count(ControlKind::Shape), count(ControlKind::Asym), count(ControlKind::Identity)), (223, 58, 113));
    assert_eq!(p.identity.len(), 113);
    assert!(p.controls.iter().filter(|c| c.kind == ControlKind::Identity).all(|c| c.linear && c.lo == -5.0 && c.hi == 5.0));
    assert_eq!(p.aliases.len(), 13);
    assert!(p.presets.iter().all(|x| x.asym.len() == 4), "each placeholder carries an asymmetry pattern");
}

/// a DNA saved before the axes were split bakes as it did: the old name drives every axis
#[test]
fn an_old_name_drives_each_of_its_axes() {
    let mut a = human();
    let mut b = human();
    let old = r#"{"schemaVersion":1,"body":{"age":30,"proportions":{"torso/torso-trans":0.3}}}"#;
    let new = r#"{"schemaVersion":1,"body":{"age":30,"proportions":{"torso/torso-trans-forward":0.3,"torso/torso-trans-out":0.3,"torso/torso-trans-up":0.3}}}"#;
    let r = report(&a.set_dna(old));
    assert!(r.get("unknown").unwrap().arr().unwrap().is_empty(), "{r:?}");
    report(&b.set_dna(new));
    assert_eq!(a.bake(), b.bake());
}

/// the presets' asymmetry is scaled by face.asymmetry: none at 0, the preset's own at 1
#[test]
fn asymmetry_scales_the_presets_pattern() {
    let p = pack();
    let pre = &p.presets[0];
    let dna = |a: f32| format!(r#"{{"schemaVersion":1,"face":{{"presetBlend":[{{"presetId":"{}","weight":1}}],"asymmetry":{a}}}}}"#, pre.id);
    let mut h = human();
    let w_of = |h: &accra_human::Human, c: u32| h.weights().w[p.controls[c as usize].pos[0] as usize];
    report(&h.set_dna(&dna(0.0)));
    let k = h.weights().k_face;
    assert!(pre.asym.iter().all(|&(c, _)| w_of(&h, c) == 0.0));
    report(&h.set_dna(&dna(1.0)));
    for &(c, x) in &pre.asym {
        assert!((w_of(&h, c) - x * k).abs() < 1e-6, "{} {x}", p.controls[c as usize].name);
    }
    report(&h.set_dna(&dna(0.5)));
    for &(c, x) in &pre.asym {
        assert!((w_of(&h, c) - 0.5 * x * k).abs() < 1e-6);
    }
}

/// the parts join the bake: their triangles in groups after the body's, the hash deterministic, and they follow the
/// head through age and identity (the eyeballs stay in their sockets)
#[test]
fn the_parts_follow_the_head() {
    let mut h = human_face();
    let ids = landmark_ids();
    let n_groups = h.group_count() as usize;
    assert_eq!(n_groups, 8, "the body and 7 parts");
    let groups = unsafe { std::slice::from_raw_parts(h.groups_ptr(), 2 * n_groups) }.to_vec();
    assert_eq!(groups[0], 0);
    for g in 1..n_groups {
        assert_eq!(groups[2 * g], groups[2 * (g - 1)] + groups[2 * (g - 1) + 1], "the groups run end to end");
    }
    assert_eq!((groups[2 * (n_groups - 1)] + groups[2 * n_groups - 1]) as usize, h.index_count() as usize);
    let dnas = [
        r#"{"schemaVersion":1,"body":{"age":30,"sex":0.5}}"#,
        r#"{"schemaVersion":1,"body":{"age":6,"sex":0.2}}"#,
        r#"{"schemaVersion":1,"body":{"age":82,"sex":0.9,"weight":0.8}}"#,
        r#"{"schemaVersion":1,"body":{"age":30},"face":{"sculpt":{"eye-outer-l":[0.003,0.002,0],"eye-outer-r":[-0.003,0.002,0]}}}"#,
    ];
    let n_body = pack().base.n;
    for d in dnas {
        report(&h.set_dna(d));
        let a = h.bake();
        assert_eq!(a, h.bake(), "deterministic with the parts");
        // the eyes part is the first: its vertices after the body's in the morphed order, read through render
        // positions of the second group's vertices
        let n = h.vertex_count() as usize;
        let pos = unsafe { std::slice::from_raw_parts(h.position_ptr(), 3 * n) }.to_vec();
        let idx = unsafe { std::slice::from_raw_parts(h.index_ptr(), h.index_count() as usize) }.to_vec();
        let eyes = &idx[groups[2] as usize..(groups[2] + groups[3]) as usize];
        let left: Vec<[f32; 3]> = eyes.iter().map(|&r| at(&pos, r as usize)).filter(|p| p[0] > 0.0).collect();
        let c = left.iter().fold([0.0f32; 3], |s, p| [s[0] + p[0], s[1] + p[1], s[2] + p[2]]).map(|x| x / left.len() as f32);
        let l = h.landmark_positions();
        let (inner, outer) = (at(&l, lm(&ids, "eye-inner-l")), at(&l, lm(&ids, "eye-outer-l")));
        let mid = [(inner[0] + outer[0]) / 2.0, (inner[1] + outer[1]) / 2.0, (inner[2] + outer[2]) / 2.0];
        let span = dist(inner, outer);
        // the eyeball's centre sits behind the lids' middle, within its own size
        let off = [c[0] - mid[0], c[1] - mid[1], c[2] - mid[2]];
        assert!(off[0].abs() < 0.25 * span && off[1].abs() < 0.25 * span && off[2] < 0.0 && off[2] > -span,
            "{d}: the left eyeball's centre is {off:?} from the lids' middle (eye width {span})");
        let _ = n_body;
    }
}

/// the sculpt solve: a landmark's offset is reached (times the face's size and the stature scale), the others held
#[test]
fn a_sculpted_landmark_moves_and_the_rest_hold() {
    let mut h = human_face();
    let ids = landmark_ids();
    report(&h.set_dna(r#"{"schemaVersion":1,"body":{"age":35,"sex":0.3}}"#));
    h.bake();
    let a = h.landmark_positions();
    let r = report(&h.set_dna(r#"{"schemaVersion":1,"body":{"age":35,"sex":0.3},"face":{"sculpt":{"nose-tip":[0,0,0.004],"chin":[0,-0.003,0.001]}}}"#));
    assert!(r.get("unknown").unwrap().arr().unwrap().is_empty(), "{r:?}");
    h.bake();
    let b = h.landmark_positions();
    let k = h.weights().k_face * h.weights().scale;
    let miss = r.get("face").unwrap().get("sculptMissMm").unwrap().num().unwrap();
    let mv = |id: &str| {
        let i = lm(&ids, id);
        [b[3 * i] - a[3 * i], b[3 * i + 1] - a[3 * i + 1], b[3 * i + 2] - a[3 * i + 2]]
    };
    let nose = mv("nose-tip");
    let chin = mv("chin");
    eprintln!("sculpt: nose-tip {nose:?}, chin {chin:?} (asked 4 mm forward; 3 mm down, 1 forward; ×{k:.3}); miss {miss:.2} mm");
    assert!((nose[2] - 0.004 * k).abs() < 0.0008 && nose[0].abs() < 0.0005 && nose[1].abs() < 0.0008);
    assert!((chin[1] + 0.003 * k).abs() < 0.0008 && (chin[2] - 0.001 * k).abs() < 0.0008);
    assert!(miss < 0.8, "miss {miss} mm");
    for id in ["ear-top-l", "eye-outer-l", "brow-mid-r", "jaw-angle-l"] {
        let m = mv(id);
        assert!(dist(m, [0.0; 3]) < 0.0015, "{id} moved {m:?}");
    }
    // the unsculpted positions are the bake without the sculpt
    let n = ids.len();
    for i in 0..n {
        for ax in 0..3 {
            assert!((b[3 * n + 3 * i + ax] - a[3 * i + ax]).abs() < 2e-4, "landmark {} unsculpted", ids[i]);
        }
    }
    let fs = r.get("face").unwrap().get("faceScale").unwrap().num().unwrap() as f32;
    assert!((fs - k).abs() < 1e-5);
    let d = r.get("face").unwrap().get("identityD").unwrap().num().unwrap();
    assert!(d > 0.0 && d < 6.0, "a small sculpt stays near the mean face: d {d}");
    // an unknown landmark is reported
    let r = report(&h.set_dna(r#"{"schemaVersion":1,"face":{"sculpt":{"no-such-point":[0,0,0.001]}}}"#));
    assert_eq!(r.get("unknown").unwrap().arr().unwrap().len(), 1);
}

/// the rig carries the parts, whichever is loaded first: the street rest and every pose mode
#[test]
fn the_rig_carries_the_parts_either_order() {
    let rig = (String::from_utf8(read("rig.json")).unwrap(), read("rig-joints.htgt"), read("rig-weights.bin"));
    let mut a = human_face();
    a.load_rig(&rig.0, &rig.1, &rig.2).unwrap();
    let mut b = human();
    b.load_rig(&rig.0, &rig.1, &rig.2).unwrap();
    b.load_face(&String::from_utf8(read("face.json")).unwrap(), &read("face-parts.bin"), &read("face-parts.htgt")).unwrap();
    let dna = r#"{"schemaVersion":1,"body":{"age":24,"sex":0.7}}"#;
    report(&a.set_dna(dna));
    report(&b.set_dna(dna));
    assert_eq!(a.bake_street().unwrap(), b.bake_street().unwrap());
    report(&a.prepare_pose().unwrap());
    let mut street = vec![0.0f32; 12 * accra_human::rig::STREET];
    for m in street.chunks_exact_mut(12) {
        m[0] = 1.0;
        m[5] = 1.0;
        m[10] = 1.0;
    }
    for mode in 0..4 {
        a.pose(&street, mode).unwrap();
    }
}

/// each eyeball's centre and mean radius (its vertices' mean distance from their centroid), left then right, from the
/// render positions of the eyes part (the second group)
fn eyeballs(h: &accra_human::Human) -> [([f32; 3], f32); 2] {
    let n_groups = h.group_count() as usize;
    let groups = unsafe { std::slice::from_raw_parts(h.groups_ptr(), 2 * n_groups) }.to_vec();
    let n = h.vertex_count() as usize;
    let pos = unsafe { std::slice::from_raw_parts(h.position_ptr(), 3 * n) }.to_vec();
    let idx = unsafe { std::slice::from_raw_parts(h.index_ptr(), h.index_count() as usize) }.to_vec();
    let mut verts: Vec<u32> = idx[groups[2] as usize..(groups[2] + groups[3]) as usize].to_vec();
    verts.sort_unstable();
    verts.dedup();
    let side = |left: bool| {
        let ps: Vec<[f32; 3]> = verts.iter().map(|&r| at(&pos, r as usize)).filter(|p| (p[0] > 0.0) == left).collect();
        let c = ps.iter().fold([0.0f32; 3], |s, p| [s[0] + p[0], s[1] + p[1], s[2] + p[2]]).map(|x| x / ps.len() as f32);
        (c, ps.iter().map(|p| dist(*p, c)).sum::<f32>() / ps.len() as f32)
    };
    [side(true), side(false)]
}

/// the eyeballs grow as real ones do (face.rs grow_eyes): against the grown eyeball (25), about 0.7 at birth, 0.9 at 2,
/// 0.95 at 7 and all of it by 18, both sexes, never larger than the grown one; the fit's own sizes (before the growth)
/// print with --nocapture for FIT_RATIO
#[test]
fn eyeball_sizes_by_age() {
    let mut h = human_face();
    let real = [(0.0, 0.706), (2.0, 0.90), (7.0, 0.95), (12.0, 0.975), (18.0, 1.0), (30.0, 1.0)];
    for sex in [0.0f32, 0.5, 1.0] {
        let mut size = |age: f32| {
            report(&h.set_dna(&format!(r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":{sex}}}}}"#)));
            h.bake();
            let e = eyeballs(&h);
            assert!((e[0].1 - e[1].1).abs() < 1e-4, "the eyes alike");
            e[0].1
        };
        let grown = size(25.0);
        let mut line = format!("sex {sex}, fit / grown:");
        for (age, want) in real {
            let r = size(age) / grown;
            line += &format!(" {age}:{r:.3}");
            assert!((r - want).abs() < 0.03, "sex {sex}, {age} y: the eyeball {r:.3} of the grown one, want {want}");
        }
        println!("{line} (fit factor at 7: {:.3})", accra_human::face::eye_growth(7.0, sex));
    }
}

/// the render positions of the last bake
fn render(h: &accra_human::Human) -> Vec<f32> {
    let n = h.vertex_count() as usize;
    unsafe { std::slice::from_raw_parts(h.position_ptr(), 3 * n) }.to_vec()
}

/// how far a DNA's bake moves each zone from the plain bake, in mm at worst: the left ear, the right ear, the neck and
/// below (under the menton by NECK_FROM), the left half of the face above the mouth (x > 1 cm, above the stomion), the
/// right half the same
fn reach(h: &mut accra_human::Human, base: &str, dna: &str) -> [f32; 5] {
    let ids = landmark_ids();
    report(&h.set_dna(base));
    h.bake();
    let a = render(h);
    let lms = h.landmark_positions();
    let menton = lms[3 * lm(&ids, "menton") + 1];
    let stomion = lms[3 * lm(&ids, "stomion") + 1];
    let r = report(&h.set_dna(dna));
    let bad = r.get("issues").unwrap().arr().unwrap().iter().any(|i| !i.get("what").unwrap().str().unwrap().starts_with("missing"));
    assert!(r.get("unknown").unwrap().arr().unwrap().is_empty() && !bad, "{r:?}");
    h.bake();
    let b = render(h);
    let regions = h.face_regions();
    let mut out = [0.0f32; 5];
    for i in 0..a.len() / 3 {
        let p = at(&a, i);
        let d = 1000.0 * dist(p, at(&b, i));
        let ear = regions.get(i).copied() == Some(7);
        let zone = if ear && p[0] > 0.0 {
            0
        } else if ear {
            1
        } else if p[1] < menton - accra_human::face::NECK_FROM {
            2
        } else if p[1] > stomion && p[0] > 0.01 {
            3
        } else if p[1] > stomion && p[0] < -0.01 {
            4
        } else {
            continue;
        };
        out[zone] = out[zone].max(d);
    }
    out
}

/// the forehead's dots (forehead, glabella and both temples raised 4 mm) move the forehead, not the ears nor the neck
/// and shoulders: the solve holds anchors there (face.rs, EAR_ANCHORS, NECK_ANCHORS)
#[test]
fn a_forehead_sculpt_leaves_the_ears_and_neck() {
    let mut h = human_face();
    let base = r#"{"schemaVersion":1,"body":{"age":35,"sex":0.3}}"#;
    let up = r#"{"schemaVersion":1,"body":{"age":35,"sex":0.3},"face":{"sculpt":{"forehead":[0,0.004,0],"glabella":[0,0.004,0],"temple-l":[0,0.004,0],"temple-r":[0,0.004,0]}}}"#;
    let [el, er, neck, fl, fr] = reach(&mut h, base, up);
    eprintln!("forehead up 4 mm: ears {el:.2} / {er:.2} mm, neck {neck:.2} mm, face halves {fl:.2} / {fr:.2} mm, miss {:.2} mm", report(&h.set_dna(up)).get("face").unwrap().get("sculptMissMm").unwrap().num().unwrap());
    assert!(fl > 2.0 && fr > 2.0, "the forehead moves");
    assert!(el < 0.6 && er < 0.6, "the ears held: {el} {er}");
    assert!(neck < 0.6, "the neck held: {neck}");
    // an ear's own dot still moves that ear
    let ear = r#"{"schemaVersion":1,"body":{"age":35,"sex":0.3},"face":{"sculpt":{"ear-top-l":[0.003,0,0]}}}"#;
    let [el, er, neck, ..] = reach(&mut h, base, ear);
    eprintln!("left ear top out 3 mm: ears {el:.2} / {er:.2} mm, neck {neck:.2} mm");
    assert!(el > 2.0 && er < 0.6 && neck < 0.6, "{el} {er} {neck}");
    // with the ears' own sculpt kept (each ear 4 mm in), the forehead raised as well moves them no further
    let ears = r#""ear-top-l":[-0.0035,-0.0018,-0.0015],"ear-top-r":[0.0035,-0.0018,-0.0015],"ear-lobe-l":[-0.004,-0.0018,-0.002],"ear-lobe-r":[0.004,-0.0018,-0.002]"#;
    let only = format!(r#"{{"schemaVersion":1,"body":{{"age":35,"sex":0.3}},"face":{{"sculpt":{{{ears}}}}}}}"#);
    let both = format!(r#"{{"schemaVersion":1,"body":{{"age":35,"sex":0.3}},"face":{{"sculpt":{{{ears},"forehead":[0,0.004,0],"glabella":[0,0.004,0],"temple-l":[0,0.004,0],"temple-r":[0,0.004,0]}}}}}}"#);
    let [el, er, neck, fl, fr] = reach(&mut h, &only, &both);
    eprintln!("forehead up 4 mm over the ears' own sculpt: ears {el:.2} / {er:.2} mm, neck {neck:.2} mm, face halves {fl:.2} / {fr:.2} mm");
    assert!(fl > 2.0 && fr > 2.0 && el < 0.05 && er < 0.05 && neck < 0.6, "{el} {er} {neck} {fl} {fr}");
}

/// each of an eye's fields (face.eyeShape) moves that eye's side of the face and nothing else: not the ears, the neck
/// and shoulders or the other eye
#[test]
fn the_eye_fields_stay_on_their_eye() {
    let mut h = human_face();
    let base = r#"{"schemaVersion":1,"body":{"age":35,"sex":0.3}}"#;
    for (f, v) in [("open", 1.0f32), ("open", -1.0), ("height", 1.0), ("width", 1.0), ("width", -1.0), ("up", 4.0), ("apart", 3.0), ("depth", 2.0), ("tilt", 30.0), ("tilt", -60.0), ("fold", 1.0), ("epicanthus", 1.0)] {
        let dna = format!(r#"{{"schemaVersion":1,"body":{{"age":35,"sex":0.3}},"face":{{"eyeShape":{{"l":{{"{f}":{v}}}}}}}}}"#);
        let [el, er, neck, fl, fr] = reach(&mut h, base, &dna);
        eprintln!("eye.l.{f} {v}: ears {el:.2} / {er:.2}, neck {neck:.2}, left {fl:.2}, right {fr:.2} mm");
        assert!(fl > 0.3, "eye.l.{f} {v} moves the left eye: {fl}");
        assert!(el < 0.05 && er < 0.05 && neck < 0.05 && fr < 0.05, "eye.l.{f} {v} stays on the left eye");
    }
}

/// each of an ear's fields (face.earShape) moves that ear, not the neck and shoulders or the other ear
#[test]
fn the_ear_fields_stay_on_their_ear() {
    let mut h = human_face();
    let base = r#"{"schemaVersion":1,"body":{"age":35,"sex":0.3}}"#;
    for (f, v) in [("size", 1.0f32), ("out", 1.0), ("out", -1.0), ("outTop", 1.0), ("outTop", -1.0), ("up", 1.0), ("forward", 1.0), ("turn", 1.0), ("lobe", 1.0)] {
        let dna = format!(r#"{{"schemaVersion":1,"body":{{"age":35,"sex":0.3}},"face":{{"earShape":{{"l":{{"{f}":{v}}}}}}}}}"#);
        let [el, er, neck, _, fr] = reach(&mut h, base, &dna);
        eprintln!("ear.l.{f} {v}: ears {el:.2} / {er:.2}, neck {neck:.2}, right face {fr:.2} mm");
        assert!(el > 0.5, "ear.l.{f} {v} moves the left ear: {el}");
        assert!(er < 0.05 && neck < 0.05 && fr < 0.05, "ear.l.{f} {v} stays on the left ear");
    }
}
