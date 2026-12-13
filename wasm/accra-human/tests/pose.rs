//! The full rig's poser (pose.rs, ADR-0003): the rest stays the rest, every corrective key gives back its share of
//! dual quaternions at its own pose, the readers part the weight between keys, the twist bones take their share of a
//! twist, and a pose is the same every time.
mod common;

use accra_human::pose::{qaxis, Quat};
use accra_human::rig::STREET;
use accra_human::Human;

const PARENT: [i32; 18] = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
const QI: Quat = [0.0, 0.0, 0.0, 1.0];

fn body() -> Human {
    let mut h = common::human_rigged();
    assert!(h.set_dna(r#"{"schemaVersion":1,"body":{"age":30,"sex":1,"weight":0.5}}"#).contains("\"ok\":true"));
    h.bake_street().unwrap();
    h.prepare_pose().unwrap();
    h
}

fn posed(h: &Human) -> Vec<f32> {
    unsafe { std::slice::from_raw_parts(h.posed_position_ptr(), 3 * h.vertex_count() as usize) }.to_vec()
}

/// world turns with `bone` and everything below it turned by `q`
fn turned(bone: usize, q: Quat) -> Vec<Quat> {
    (0..STREET)
        .map(|s| {
            let mut a = s as i32;
            while a >= 0 && a != bone as i32 {
                a = PARENT[a as usize];
            }
            if a >= 0 { q } else { QI }
        })
        .collect()
}

fn pose(h: &mut Human, turns: &[Quat], mode: u32) -> (u32, Vec<f32>) {
    let m = h.poser().unwrap().street_matrices(turns, [0.0; 3]);
    let hash = h.pose(&m, mode).unwrap();
    (hash, posed(h))
}

fn weights(h: &Human) -> Vec<(String, f64)> {
    let v = accra_human::json::parse(&h.pose_keys()).unwrap();
    v.arr().unwrap().iter().map(|k| (k.get("key").unwrap().str().unwrap().to_string(), k.get("w").unwrap().num().unwrap())).collect()
}

fn worst(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| (x - y).abs()).fold(0.0, f32::max)
}

#[test]
fn the_rest_pose_is_the_rest() {
    let mut h = body();
    let baked = unsafe { std::slice::from_raw_parts(h.position_ptr(), 3 * h.vertex_count() as usize) }.to_vec();
    for mode in 0..4 {
        let (_, p) = pose(&mut h, &[QI; STREET], mode);
        let e = worst(&p, &baked);
        assert!(e < 2e-5, "mode {mode}: the rest pose moves the body {:.3} mm", e * 1000.0);
        assert!(weights(&h).iter().all(|(_, w)| *w == 0.0), "mode {mode}: a corrective is on at the rest");
    }
}

#[test]
fn every_key_gives_back_its_share_of_dual_quaternions() {
    let mut h = body();
    let keys = h.poser().unwrap().keys.clone();
    assert_eq!(keys.len(), 34);
    for (k, key) in keys.iter().enumerate() {
        let w = turned(key.bone as usize, qaxis(key.axis, key.angle));
        let (_, lbs) = pose(&mut h, &w, 1);
        let (_, dqs) = pose(&mut h, &w, 3);
        let (_, fixed) = pose(&mut h, &w, 2);
        let on = weights(&h);
        for (i, (name, a)) in on.iter().enumerate() {
            let want = if i == k { 1.0 } else { 0.0 };
            assert!((a - want).abs() < 1e-3, "at {}: {name} is {a}", key.name);
        }
        // the shape is the difference where it is over 0.1 mm; a vertex under that keeps linear blending
        let mut e = 0.0f32;
        for v in 0..lbs.len() {
            e = e.max((fixed[v] - (lbs[v] + key.strength * (dqs[v] - lbs[v]))).abs());
        }
        assert!(e < 2.5e-4, "at {}: the corrective is {:.3} mm off its share of dual quaternions", key.name, e * 1000.0);
        let moved = worst(&fixed, &lbs);
        assert!(moved > 1e-3, "at {}: the corrective moves nothing ({:.3} mm)", key.name, moved * 1000.0);
    }
}

#[test]
fn the_readers_part_the_weight_between_keys() {
    let mut h = body();
    let keys = h.poser().unwrap().keys.clone();
    let (a, b) = (keys.iter().position(|k| k.name == "elbow L 90").unwrap(), keys.iter().position(|k| k.name == "elbow L 145").unwrap());
    let mid = 0.5 * (keys[a].angle + keys[b].angle);
    pose(&mut h, &turned(keys[a].bone as usize, qaxis(keys[a].axis, mid)), 2);
    let on = weights(&h);
    assert!((on[a].1 - 0.5).abs() < 1e-3 && (on[b].1 - 0.5).abs() < 1e-3, "{:?} {:?}", on[a], on[b]);
    // half way to the first key, and past the last: the last key holds
    pose(&mut h, &turned(keys[a].bone as usize, qaxis(keys[a].axis, 0.5 * keys[a].angle)), 2);
    assert!((weights(&h)[a].1 - 0.5).abs() < 1e-3);
    pose(&mut h, &turned(keys[a].bone as usize, qaxis(keys[a].axis, keys[b].angle + 0.2)), 2);
    let on = weights(&h);
    assert!(on[a].1.abs() < 1e-3 && (on[b].1 - 1.0).abs() < 1e-3, "{:?} {:?}", on[a], on[b]);
    // the opposite way turns nothing on
    pose(&mut h, &turned(keys[a].bone as usize, qaxis(keys[a].axis, -0.5)), 2);
    assert!(weights(&h)[a].1 == 0.0);
}

#[test]
fn the_twist_bones_take_half_a_twist() {
    let mut h = body();
    let rig = h.rig().unwrap();
    let names: Vec<String> = rig.bones.iter().map(|b| b.name.clone()).collect();
    let street = rig.street_names.clone();
    let bone = |n: &str| names.iter().position(|b| b == n).unwrap();
    let (fore, twist, hand) = (bone("lowerarm01.L"), bone("lowerarm02.L"), bone("wrist.L"));
    let (upper, upper_twist) = (bone("upperarm01.L"), bone("upperarm02.L"));
    let s = |n: &str| street.iter().position(|x| x == n).unwrap();
    // the hand twisted 90 degrees about its own axis: the forearm's twist bone takes half, the forearm none
    let w = turned(s("handL"), qaxis(h.poser().unwrap().axis(s("handL")), 90f32.to_radians()));
    pose(&mut h, &w, 1);
    let g = &h.poser().unwrap().g;
    let angle = |m: &[f32; 9]| ((m[0] + m[4] + m[8] - 1.0) / 2.0).clamp(-1.0, 1.0).acos().to_degrees();
    assert!(angle(&g[fore]) < 0.01, "the forearm turns {}", angle(&g[fore]));
    assert!((angle(&g[twist]) - 45.0).abs() < 0.01, "the forearm's twist bone turns {}", angle(&g[twist]));
    assert!((angle(&g[hand]) - 90.0).abs() < 0.01, "the hand turns {}", angle(&g[hand]));
    // the upper arm twisted 90 degrees: its first bone takes half, the second (rigid to it) all
    let w = turned(s("upperArmL"), qaxis(h.poser().unwrap().axis(s("upperArmL")), 90f32.to_radians()));
    pose(&mut h, &w, 1);
    let g = &h.poser().unwrap().g;
    assert!((angle(&g[upper]) - 45.0).abs() < 0.01, "upperarm01 turns {}", angle(&g[upper]));
    assert!((angle(&g[upper_twist]) - 90.0).abs() < 0.01, "upperarm02 turns {}", angle(&g[upper_twist]));
}

#[test]
fn a_pose_is_the_same_every_time() {
    let mut h = body();
    let mut h2 = body();
    let street = h.rig().unwrap().street_names.clone();
    let s = |n: &str| street.iter().position(|x| x == n).unwrap();
    let mut w = turned(s("upperArmL"), qaxis([-0.6, 0.0, 0.8], 1.9));
    w[s("forearmL")] = accra_human::pose::qmul(w[s("forearmL")], qaxis([-1.0, 0.0, 0.0], 1.2));
    w[s("handL")] = w[s("forearmL")];
    for mode in 0..4 {
        let (a, pa) = pose(&mut h, &w, mode);
        let (b, pb) = pose(&mut h, &w, mode);
        let (c, pc) = pose(&mut h2, &w, mode);
        assert_eq!((a, b), (a, c), "mode {mode}");
        assert!(pa == pb && pa == pc, "mode {mode}");
    }
}

/// a full bone's index in the rig, by its name
fn full(h: &Human, n: &str) -> usize {
    h.rig().unwrap().bones.iter().position(|b| b.name == n).unwrap_or_else(|| panic!("no bone {n}"))
}

fn same_turn(a: &[f32; 9], b: &[f32; 9]) -> f32 {
    a.iter().zip(b).map(|(x, y)| (x - y).abs()).fold(0.0, f32::max)
}

#[test]
fn no_extra_turns_is_the_pose_as_before() {
    let mut h = body();
    let street = h.rig().unwrap().street_names.clone();
    let s = |n: &str| street.iter().position(|x| x == n).unwrap();
    let w = turned(s("upperArmL"), qaxis([-0.6, 0.0, 0.8], 1.2));
    let (a, pa) = pose(&mut h, &w, 2);
    let n = h.rig().unwrap().bones.len();
    let ident: Vec<f32> = (0..n).flat_map(|_| [0.0, 0.0, 0.0, 1.0]).collect();
    h.pose_extra(&ident).unwrap();
    let (b, pb) = pose(&mut h, &w, 2);
    assert_eq!(a, b);
    assert!(pa == pb);
}

#[test]
fn an_extra_turn_carries_down_its_chain_and_no_further() {
    let mut h = body();
    let n = h.rig().unwrap().bones.len();
    let (meta, f1, f2, f3, hand, thumb) = (full(&h, "metacarpal2.L"), full(&h, "finger3-1.L"), full(&h, "finger3-2.L"), full(&h, "finger3-3.L"), full(&h, "wrist.L"), full(&h, "finger1-1.L"));
    let mut e: Vec<f32> = (0..n).flat_map(|_| [0.0, 0.0, 0.0, 1.0]).collect();
    let q = qaxis([1.0, 0.0, 0.0], 0.6);
    e[4 * f1..4 * f1 + 4].copy_from_slice(&q);
    h.pose_extra(&e).unwrap();
    pose(&mut h, &[QI; STREET], 2);
    let g = h.poser().unwrap().g.clone();
    let qm = accra_human::pose::qmat(q);
    // the curled bone and the two below it turn by the extra; the hand, its metacarpal and the thumb don't
    for b in [f1, f2, f3] {
        assert!(same_turn(&g[b], &qm) < 1e-5, "{} turns {:?}", h.rig().unwrap().bones[b].name, g[b]);
    }
    let i3 = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];
    for b in [meta, hand, thumb] {
        assert!(same_turn(&g[b], &i3) < 1e-6, "{} turns", h.rig().unwrap().bones[b].name);
    }
    // the finger's middle joint is carried round its knuckle: where the turned first bone puts it
    let p = h.poser().unwrap();
    let mut out = Vec::new();
    p.bone_matrices(&mut out);
    let t2 = [out[12 * f2 + 3], out[12 * f2 + 7], out[12 * f2 + 11]];
    let t1 = [out[12 * f1 + 3], out[12 * f1 + 7], out[12 * f1 + 11]];
    assert!((t1[0] - t2[0]).abs() < 1e-5 && (t1[1] - t2[1]).abs() < 1e-5 && (t1[2] - t2[2]).abs() < 1e-5, "a rigid chain shares one matrix");
}

#[test]
fn the_fingers_follow_the_streets_finger_bones() {
    let mut h = body();
    let street = h.rig().unwrap().street_names.clone();
    let s = |n: &str| street.iter().position(|x| x == n).unwrap();
    let mut m = h.poser().unwrap().street_matrices(&[QI; STREET], [0.0; 3]);
    // 48 bones: the street's 30 finger bones at rest, but index1L curled 50 degrees
    let q = qaxis([0.0, 0.0, 1.0], 50f32.to_radians());
    let qm = accra_human::pose::qmat(q);
    for k in 0..30 {
        let mut r = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0];
        if k + STREET == s("index1L") || k + STREET == s("index2L") || k + STREET == s("index3L") {
            for i in 0..3 {
                r[4 * i..4 * i + 3].copy_from_slice(&qm[3 * i..3 * i + 3]);
            }
        }
        m.extend_from_slice(&r);
    }
    h.pose(&m, 2).unwrap();
    let g = &h.poser().unwrap().g;
    for n in ["finger2-1.L", "finger2-2.L", "finger2-3.L"] {
        assert!(same_turn(&g[full(&h, n)], &qm) < 1e-5, "{n}");
    }
    let i3 = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];
    for n in ["finger3-1.L", "finger2-1.R", "wrist.L"] {
        assert!(same_turn(&g[full(&h, n)], &i3) < 1e-6, "{n}");
    }
}

#[test]
fn the_rest_to_street_map_carries_the_head_onto_the_street_rest() {
    let mut h = common::human_rigged();
    assert!(h.set_dna(r#"{"schemaVersion":1,"body":{"age":6,"sex":0.3}}"#).contains("\"ok\":true"));
    h.bake();
    let n = h.vertex_count() as usize;
    let rest = unsafe { std::slice::from_raw_parts(h.position_ptr(), 3 * n) }.to_vec();
    h.bake_street().unwrap();
    let street = unsafe { std::slice::from_raw_parts(h.position_ptr(), 3 * n) }.to_vec();
    let m = h.street_from_rest();
    assert_eq!(m.len(), 12 * accra_human::rig::STREET_ALL);
    let (bi, bw) = unsafe { (std::slice::from_raw_parts(h.skin_index_ptr(), 4 * n), std::slice::from_raw_parts(h.skin_weight_ptr(), 4 * n)) };
    let head = 4usize;
    let (mut seen, mut worst) = (0, 0.0f32);
    for v in 0..n {
        if bi[4 * v] as usize != head || bw[4 * v] < 0.999 {
            continue;
        }
        seen += 1;
        let x = [rest[3 * v], rest[3 * v + 1], rest[3 * v + 2]];
        for r in 0..3 {
            let o = head * 12 + r * 4;
            let y = m[o] * x[0] + m[o + 1] * x[1] + m[o + 2] * x[2] + m[o + 3];
            worst = worst.max((y - street[3 * v + r]).abs());
        }
    }
    assert!(seen > 500, "only {seen} vertices on the head alone");
    assert!(worst < 1e-4, "the head's map misses the street rest by {:.3} mm", worst * 1000.0);
}
