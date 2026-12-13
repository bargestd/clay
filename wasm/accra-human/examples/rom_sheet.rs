//! Range-of-motion poses (ADR-0003) for tools/human/rom_sheet.py to draw:
//!   cargo run --example rom_sheet --locked --release -- <out.bin>
//! Bodies at ages 1, 8, 15, 30 and 80, three builds each, posed through eight street poses on the full rig with its
//! twist bones and correctives; and one body through the same poses four ways (the street's own skinning, the full
//! rig, the full rig with correctives, dual quaternions). Also times the per-body preparation and a pose.
//! out.bin: u32 meshes, u32 render vertices, u32 index count, u32 indices (triangles), u32 poses, per pose its name and
//! focus bone (u32 length, UTF-8 each); per mesh: u32 label length, label, u32 body, u32 pose, u32 mode,
//! f32[3n] positions, f32[3·18] the street joints posed.

use accra_human::pose::{qaxis, qmul, Quat};
use accra_human::rig::STREET;
use accra_human::Human;
use std::io::Write;
use std::time::Instant;

const PACK: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/human/");
const PARENT: [i32; 18] = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];

fn human() -> Human {
    let read = |f: &str| std::fs::read(format!("{PACK}{f}")).unwrap_or_else(|e| panic!("{PACK}{f}: {e}"));
    let text = |f: &str| String::from_utf8(read(f)).unwrap();
    let manifest = text("human.json");
    let man = accra_human::json::parse(&manifest).unwrap();
    let (mut bundles, mut offsets) = (Vec::new(), vec![0u32]);
    for b in man.get("bundles").unwrap().arr().unwrap() {
        bundles.extend(read(b.get("file").unwrap().str().unwrap()));
        offsets.push(bundles.len() as u32);
    }
    let mut h = Human::from_files(&manifest, &text("calibration.json"), &text("measures.json"), &read("base.bin"), &bundles, &offsets).unwrap();
    h.load_rig(&text("rig.json"), &read("rig-joints.htgt"), &read("rig-weights.bin")).unwrap();
    h
}

/// a pose: local turns (axis in the rest, degrees) per street bone; the left side's axes, mirrored for "R" bones
type Turn = (&'static str, [f32; 3], f32);

fn poses() -> Vec<(&'static str, &'static str, Vec<Turn>)> {
    let fwd = [-1.0, 0.0, 0.0];
    let side = [0.0, 0.0, 1.0];
    vec![
        ("arms forward 90", "upperArmL", vec![("upperArmL", fwd, 90.0), ("upperArmR", fwd, 90.0)]),
        ("arms up 150", "upperArmL", vec![("upperArmL", side, 150.0), ("upperArmR", side, 150.0)]),
        ("elbows 140", "forearmL", vec![("upperArmL", fwd, 30.0), ("upperArmR", fwd, 30.0), ("forearmL", fwd, 140.0), ("forearmR", fwd, 140.0)]),
        ("forearm twist 90", "forearmL", vec![("forearmL", fwd, 90.0), ("forearmR", fwd, 90.0), ("handL", [0.0, -1.0, 0.0], 90.0), ("handR", [0.0, -1.0, 0.0], 90.0)]),
        ("squat", "shinL", vec![("thighL", fwd, 110.0), ("thighR", fwd, 110.0), ("shinL", [1.0, 0.0, 0.0], 130.0), ("shinR", [1.0, 0.0, 0.0], 130.0)]),
        ("high knee", "thighL", vec![("thighL", fwd, 120.0), ("shinL", [1.0, 0.0, 0.0], 140.0)]),
        ("neck turn 60, nod 30", "neck", vec![("neck", [0.0, 1.0, 0.0], 60.0), ("head", [1.0, 0.0, 0.0], 30.0)]),
        ("glute 30, wrists", "thighL", vec![("thighL", [1.0, 0.0, 0.0], 30.0), ("handL", [0.0, 0.0, -1.0], 70.0), ("handR", [0.0, 0.0, 1.0], 60.0)]),
    ]
}

fn turns(pose: &[Turn]) -> Vec<Quat> {
    let names = ["hips", "spine", "chest", "neck", "head", "upperArmL", "forearmL", "handL", "upperArmR", "forearmR", "handR",
                 "thighL", "shinL", "footL", "thighR", "shinR", "footR", "prop"];
    let mut local = vec![[0.0, 0.0, 0.0, 1.0f32]; STREET];
    for (bone, axis, deg) in pose {
        let b = names.iter().position(|n| n == bone).unwrap();
        let a = if bone.ends_with('R') { [axis[0], -axis[1], -axis[2]] } else { *axis };
        let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt();
        local[b] = qaxis([a[0] / l, a[1] / l, a[2] / l], deg.to_radians());
    }
    let mut world = local.clone();
    for b in 0..STREET {
        if PARENT[b] >= 0 {
            world[b] = qmul(world[PARENT[b] as usize], local[b]);
        }
    }
    world
}

fn main() {
    let out = std::env::args().nth(1).expect("out.bin");
    let mut h = human();
    let builds = [("lean", r#""weight":0.25,"muscle":0.4"#), ("average", r#""weight":0.5"#), ("heavy", r#""weight":0.9,"bodyFat":0.85"#)];
    let mut bodies: Vec<(String, String)> = Vec::new();
    for age in [1.0, 8.0, 15.0, 30.0, 80.0] {
        for (k, (b, extra)) in builds.iter().enumerate() {
            let sex = if k == 1 { 0.0 } else { 1.0 };
            bodies.push((format!("{age}y {b} {}", if sex > 0.5 { "m" } else { "f" }), format!(r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":{sex},{extra}}}}}"#)));
        }
    }
    let compare = bodies.iter().position(|(l, _)| l.starts_with("30y lean")).unwrap();
    let poses = poses();
    let n = h.vertex_count() as usize;
    let mut meshes: Vec<(String, u32, u32, u32, Vec<f32>, Vec<f32>)> = Vec::new();
    let (mut prep, mut posing, mut count) = (0.0f64, 0.0f64, 0);
    for (bi, (label, dna)) in bodies.iter().enumerate() {
        assert!(h.set_dna(dna).contains("\"ok\":true"));
        h.bake_street().unwrap();
        let t0 = Instant::now();
        let info = h.prepare_pose().unwrap();
        prep += t0.elapsed().as_secs_f64();
        if bi == 0 {
            println!("prepare_pose: {info}");
        }
        let own: Vec<f32> = unsafe { std::slice::from_raw_parts(h.street_ptr(), 3 * 48) }.to_vec();
        for (pi, (_, _, pose)) in poses.iter().enumerate() {
            let w = turns(pose);
            // the street bones' matrices about the body's own joints (the hips stay)
            let mut m = vec![0.0f32; 12 * STREET];
            let mut p = vec![[0.0f32; 3]; STREET];
            for b in 0..STREET {
                let g = accra_human::pose::qmat(w[b]);
                let ob = [own[3 * b], own[3 * b + 1], own[3 * b + 2]];
                p[b] = if PARENT[b] < 0 { ob } else {
                    let q = PARENT[b] as usize;
                    let gq = accra_human::pose::qmat(w[q]);
                    let oq = [own[3 * q], own[3 * q + 1], own[3 * q + 2]];
                    let d = accra_human::pose::app(&gq, [ob[0] - oq[0], ob[1] - oq[1], ob[2] - oq[2]]);
                    [p[q][0] + d[0], p[q][1] + d[1], p[q][2] + d[2]]
                };
                let gp = accra_human::pose::app(&g, ob);
                for r in 0..3 {
                    m[12 * b + 4 * r..12 * b + 4 * r + 3].copy_from_slice(&g[3 * r..3 * r + 3]);
                    m[12 * b + 4 * r + 3] = p[b][r] - gp[r];
                }
            }
            let joints: Vec<f32> = p.iter().flatten().copied().collect();
            let modes: &[u32] = if bi == compare { &[0, 1, 2, 3] } else { &[2] };
            for &mode in modes {
                let t0 = Instant::now();
                h.pose(&m, mode).unwrap();
                if mode == 2 {
                    posing += t0.elapsed().as_secs_f64();
                    count += 1;
                }
                let pos = unsafe { std::slice::from_raw_parts(h.posed_position_ptr(), 3 * n) };
                meshes.push((label.clone(), bi as u32, pi as u32, mode, pos.to_vec(), joints.clone()));
            }
        }
    }
    println!("{} bodies: prepare_pose {:.1} ms a body; a pose with correctives {:.2} ms (native, release, render vertices and normals included)",
             bodies.len(), prep * 1000.0 / bodies.len() as f64, posing * 1000.0 / count as f64);
    let mut f = std::io::BufWriter::new(std::fs::File::create(&out).unwrap());
    f.write_all(&(meshes.len() as u32).to_le_bytes()).unwrap();
    f.write_all(&(n as u32).to_le_bytes()).unwrap();
    let tris = unsafe { std::slice::from_raw_parts(h.index_ptr(), h.index_count() as usize) };
    f.write_all(&(tris.len() as u32).to_le_bytes()).unwrap();
    for t in tris {
        f.write_all(&t.to_le_bytes()).unwrap();
    }
    f.write_all(&(poses.len() as u32).to_le_bytes()).unwrap();
    for (name, focus, _) in &poses {
        for s in [*name, *focus] {
            f.write_all(&(s.len() as u32).to_le_bytes()).unwrap();
            f.write_all(s.as_bytes()).unwrap();
        }
    }
    for (label, b, p, mode, pos, joints) in &meshes {
        f.write_all(&(label.len() as u32).to_le_bytes()).unwrap();
        f.write_all(label.as_bytes()).unwrap();
        for x in [*b, *p, *mode] {
            f.write_all(&x.to_le_bytes()).unwrap();
        }
        for x in pos.iter().chain(joints) {
            f.write_all(&x.to_le_bytes()).unwrap();
        }
    }
}
