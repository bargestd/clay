//! The rig (src/rig.rs, ADR-0008) and its reduction to the street's bones (ADR-0004's tests: every full bone maps
//! somewhere, weights sum to 1 after the fold, no vertex loses its dominant bone, the same result every run), and the
//! street rest a body is posed into.

mod common;

use accra_human::bake::Baker;
use accra_human::morph;
use accra_human::rig::{Rig, INFLUENCES, STREET, STREET_ALL};
use common::{human_rigged, pack, params, read, rig};

const ADULT: &str = r#"{"schemaVersion":1,"body":{"age":30,"sex":0.5}}"#;

fn street(r: &Rig, name: &str) -> usize {
    r.street_names.iter().position(|s| s == name).unwrap_or_else(|| panic!("no street bone {name}"))
}

fn bone<'a>(r: &'a Rig, name: &str) -> &'a accra_human::rig::Bone {
    r.bones.iter().find(|b| b.name == name).unwrap_or_else(|| panic!("no bone {name}"))
}

#[test]
fn every_full_bone_folds_onto_the_street() {
    let r = rig();
    assert_eq!(r.bones.len(), 163);
    assert_eq!(r.street_names.len(), STREET_ALL);
    for (b, want) in [
        ("root", "hips"), ("pelvis.L", "hips"), ("spine05", "hips"), ("spine04", "spine"), ("spine03", "spine"),
        ("spine02", "chest"), ("spine01", "chest"), ("clavicle.L", "chest"), ("shoulder01.R", "chest"), ("breast.L", "chest"),
        ("neck02", "neck"), ("head", "head"), ("jaw", "head"), ("eye.R", "head"), ("tongue04", "head"),
        ("upperarm01.L", "upperArmL"), ("upperarm02.L", "upperArmL"), ("lowerarm02.R", "forearmR"), ("wrist.L", "handL"),
        ("metacarpal3.R", "handR"), ("finger1-1.L", "thumb1L"), ("finger2-3.R", "index3R"), ("finger5-2.L", "pinky2L"),
        ("upperleg02.R", "thighR"), ("lowerleg01.L", "shinL"), ("foot.R", "footR"), ("toe3-2.L", "footL"),
    ] {
        assert_eq!(r.street_names[bone(r, b).street as usize], want, "{b}");
    }
    // parents come first, and a bone's parent folds onto its own street bone or that bone's ancestor
    for (i, b) in r.bones.iter().enumerate() {
        assert!(b.parent < i as i32, "{} before its parent", b.name);
        if b.parent >= 0 {
            let (mut s, p) = (b.street as i32, r.bones[b.parent as usize].street as i32);
            while s >= 0 && s != p {
                s = r.street_parent[s as usize];
            }
            assert_eq!(s, p, "{}: its street bone doesn't hang from its parent's", b.name);
        }
    }
    // the maps name each VRM and Mixamo bone once, and every VRM required bone is there
    let mut vrm: Vec<&str> = r.bones.iter().filter_map(|b| b.vrm.as_deref()).collect();
    vrm.sort_unstable();
    assert!(vrm.windows(2).all(|w| w[0] != w[1]));
    for req in ["hips", "spine", "head", "leftUpperArm", "leftLowerArm", "leftHand", "rightUpperArm", "rightLowerArm",
                "rightHand", "leftUpperLeg", "leftLowerLeg", "leftFoot", "rightUpperLeg", "rightLowerLeg", "rightFoot"] {
        assert!(vrm.binary_search(&req).is_ok(), "VRM's required {req} is missing");
    }
    let mut mix: Vec<&str> = r.bones.iter().filter_map(|b| b.mixamo.as_deref()).collect();
    mix.sort_unstable();
    assert!(mix.windows(2).all(|w| w[0] != w[1]) && mix.len() == 52);
}

#[test]
fn the_fold_keeps_the_weight_and_the_dominant_bone() {
    let r = rig();
    let n = pack().base.n;
    assert_eq!(r.skin_bone.len(), n);
    for v in 0..n {
        let w = r.skin_w[v];
        let s: f32 = w.iter().sum();
        assert!((s - 1.0).abs() < 1e-6, "vertex {v}: weights sum to {s}");
        assert!(w.windows(2).all(|p| p[0] >= p[1]), "vertex {v}: not heaviest first");
        // the full rig's heaviest bone (the first influence) keeps its street bone
        let dom = r.bones[r.full_bone[r.offsets[v] as usize] as usize].street;
        assert!(r.skin_bone[v].iter().zip(&w).any(|(&b, &x)| b == dom && x > 0.0), "vertex {v} lost its dominant bone");
        assert!(r.skin_bone[v].iter().all(|&b| (b as usize) < STREET_ALL));
    }
    assert!(r.worst_cut < 0.01, "the cut to {INFLUENCES} dropped {:.2} % of a vertex", r.worst_cut * 100.0);
    // the same every run
    let again = Rig::load(pack(), &String::from_utf8(read("rig.json")).unwrap(), read("rig-joints.htgt"), &read("rig-weights.bin")).unwrap();
    assert_eq!(again.skin_bone, r.skin_bone);
    assert!(again.skin_w.iter().flatten().zip(r.skin_w.iter().flatten()).all(|(a, b)| a.to_bits() == b.to_bits()));
}

#[test]
fn joints_follow_the_body() {
    let r = rig();
    let pk = pack();
    let mut out = Vec::new();
    for (dna, lo, hi) in [(ADULT, 0.86, 0.92), (r#"{"schemaVersion":1,"body":{"age":4,"sex":0.2}}"#, 0.78, 0.88),
                          (r#"{"schemaVersion":1,"body":{"age":80,"sex":0.9,"weight":0.9}}"#, 0.86, 0.93)] {
        let w = morph::weights(pk, &params(dna));
        let mut pos = vec![0.0; 3 * pk.base.n];
        let floor = morph::morph(pk, &w, &mut pos);
        r.joints(pk, &w, floor, &mut out);
        let stature = pos.chunks_exact(3).map(|p| p[1]).fold(0.0f32, f32::max);
        let y = |s: &str| out[3 * r.street_joint[street(r, s)] as usize + 1];
        let head = y("head") / stature;
        assert!(head > lo && head < hi, "{dna}: the head joint at {head:.3} of the stature");
        assert!(y("thighL") > y("shinL") && y("shinL") > y("footL") && y("footL") > 0.0, "{dna}: the leg's joints out of order");
        assert!(y("upperArmL") > y("forearmL") && y("forearmL") > y("handL"), "{dna}: the arm's joints out of order");
        // the joints are symmetric for a symmetric body
        for (a, b) in [("upperArmL", "upperArmR"), ("handL", "handR"), ("shinL", "shinR"), ("index2L", "index2R")] {
            let (ja, jb) = (r.street_joint[street(r, a)] as usize, r.street_joint[street(r, b)] as usize);
            assert!((out[3 * ja] + out[3 * jb]).abs() < 1e-3 && (out[3 * ja + 1] - out[3 * jb + 1]).abs() < 1e-3, "{a} and {b} aren't mirrored");
        }
    }
}

#[test]
fn the_street_rest_matches_the_rig() {
    let mut h = human_rigged();
    let rep = h.set_dna(ADULT);
    assert!(rep.contains("\"ok\":true"), "{rep}");
    let hash = h.bake_street().unwrap();
    assert_eq!(hash, h.bake_street().unwrap(), "the street bake changed between runs");
    let r = h.rig().unwrap();
    let own = unsafe { std::slice::from_raw_parts(h.street_ptr(), 3 * STREET_ALL) };
    let j = |b: usize| [own[3 * b], own[3 * b + 1], own[3 * b + 2]];
    let unit = |v: [f32; 3]| {
        let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
        [v[0] / l, v[1] / l, v[2] / l]
    };
    for (a, c) in [("upperArmL", "forearmL"), ("forearmL", "handL"), ("upperArmR", "forearmR"), ("forearmR", "handR"),
                   ("thighL", "shinL"), ("shinL", "footL"), ("thighR", "shinR"), ("shinR", "footR")] {
        let (a, c) = (street(r, a), street(r, c));
        let got = unit([j(c)[0] - j(a)[0], j(c)[1] - j(a)[1], j(c)[2] - j(a)[2]]);
        let want = unit([r.rig_rest[c][0] - r.rig_rest[a][0], r.rig_rest[c][1] - r.rig_rest[a][1], r.rig_rest[c][2] - r.rig_rest[a][2]]);
        let dot = got[0] * want[0] + got[1] * want[1] + got[2] * want[2];
        assert!(dot > 0.99999, "{}: off the rig's direction by {:.3} deg", r.street_names[a], dot.min(1.0).acos().to_degrees());
    }
    // the body stands on the floor, hands by the thighs
    let n = h.vertex_count() as usize;
    let pos = unsafe { std::slice::from_raw_parts(h.position_ptr(), 3 * n) };
    let floor = pos.chunks_exact(3).map(|p| p[1]).fold(f32::INFINITY, f32::min);
    assert!(floor.abs() < 1e-6, "the posed body's floor is at {floor}");
    let hand = j(street(r, "handL"));
    assert!(hand[1] > 0.7 && hand[1] < 0.9 && hand[0] > 0.15 && hand[0] < 0.3, "the left hand hangs at {hand:?}");
    for b in 0..STREET {
        assert!(j(b).iter().all(|x| x.is_finite()));
    }
    // the skin, per render vertex
    let w = unsafe { std::slice::from_raw_parts(h.skin_weight_ptr(), 4 * n) };
    assert!(w.chunks_exact(4).all(|q| (q.iter().sum::<f32>() - 1.0).abs() < 1e-6));
    // the bake before the pose is the plain bake's morph
    let mut b = Baker::new(pack());
    let mut joints = Vec::new();
    let (_, rest) = b.bake_street(pack(), h.weights(), r, &mut joints);
    assert_eq!(rest.own.iter().flatten().copied().collect::<Vec<f32>>(), own);
}
