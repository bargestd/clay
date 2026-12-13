//! The full rig's influences against PROMPT §5.1's budget (ADR-0013): how many bones each vertex takes, where the
//! vertices over four are, and what cutting them costs in a pose:
//!   cargo run --example influences --locked --release
//! A cut keeps a vertex's heaviest bones and scales them back to a sum of one. The cost is the largest move it makes
//! (mm) against every influence, over the range-of-motion poses, per region of the body (by the vertex's heaviest
//! bone): the face (the head and its face bones), the shoulders (clavicle, shoulder, upper arm, breast), the rest.

use accra_human::pose::{qaxis, qmul, Quat};
use accra_human::rig::STREET;
use accra_human::Human;

const PACK: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/human/");
const PARENT: [i32; 18] = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
const QI: Quat = [0.0, 0.0, 0.0, 1.0];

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

fn turned(bone: usize, q: Quat, w: &mut [Quat]) {
    for s in 0..STREET {
        let mut a = s as i32;
        while a >= 0 && a != bone as i32 {
            a = PARENT[a as usize];
        }
        if a >= 0 {
            w[s] = qmul(q, w[s]);
        }
    }
}

fn region(name: &str) -> usize {
    let stem = name.trim_end_matches(".L").trim_end_matches(".R");
    let face = ["head", "jaw", "eye", "tongue", "levator", "oris", "oculi", "orbicularis", "risorius", "temporalis", "special"];
    if face.iter().any(|f| stem.starts_with(f)) {
        0
    } else if ["clavicle", "shoulder01", "upperarm01", "breast"].contains(&stem) {
        1
    } else {
        2
    }
}

fn main() {
    let mut h = human();
    assert!(h.set_dna(r#"{"schemaVersion":1,"body":{"age":30,"sex":1,"weight":0.5}}"#).contains("\"ok\":true"));
    h.bake_street().unwrap();
    h.prepare_pose().unwrap();
    let r0 = h.rig().unwrap();
    struct W { offsets: Vec<u32>, full_bone: Vec<u8>, full_w: Vec<u16> }
    let rig = W { offsets: r0.offsets.clone(), full_bone: r0.full_bone.clone(), full_w: r0.full_w.clone() };
    let names: Vec<String> = r0.bones.iter().map(|b| b.name.clone()).collect();
    let street = r0.street_names.clone();
    let n = rig.offsets.len() - 1;
    let s = |x: &str| street.iter().position(|y| y == x).unwrap();
    // counts
    let mut hist = [[0usize; 10]; 3];
    let heaviest: Vec<usize> = (0..n)
        .map(|v| {
            let r = rig.offsets[v] as usize..rig.offsets[v + 1] as usize;
            let k = r.clone().max_by_key(|&k| rig.full_w[k]).unwrap();
            rig.full_bone[k] as usize
        })
        .collect();
    for v in 0..n {
        let c = (rig.offsets[v + 1] - rig.offsets[v]) as usize;
        hist[region(&names[heaviest[v]])][c.min(9)] += 1;
    }
    let label = ["face", "shoulders", "rest"];
    for r in 0..3 {
        println!("{:10} vertices by influences 1..9: {:?}", label[r], &hist[r][1..]);
    }
    // the poses
    let mut poses: Vec<(&str, Vec<Quat>)> = Vec::new();
    let mut add = |name: &'static str, f: &dyn Fn(&mut Vec<Quat>)| {
        let mut w = vec![QI; STREET];
        f(&mut w);
        poses.push((name, w));
    };
    add("arm up 150", &|w| turned(s("upperArmL"), qaxis([0.0, 0.0, 1.0], -150f32.to_radians()), w));
    add("arm forward 90", &|w| turned(s("upperArmL"), qaxis([1.0, 0.0, 0.0], -90f32.to_radians()), w));
    add("elbow 140", &|w| turned(s("forearmL"), qaxis([1.0, 0.0, 0.0], -140f32.to_radians()), w));
    add("hand twist 80", &|w| turned(s("handL"), qaxis([0.0, -1.0, 0.0], 80f32.to_radians()), w));
    add("hip flex 110", &|w| turned(s("thighL"), qaxis([1.0, 0.0, 0.0], -110f32.to_radians()), w));
    add("knee 130", &|w| turned(s("shinL"), qaxis([1.0, 0.0, 0.0], 130f32.to_radians()), w));
    add("neck turn 70", &|w| turned(s("neck"), qaxis([0.0, 1.0, 0.0], 70f32.to_radians()), w));
    add("chest bend 40", &|w| turned(s("chest"), qaxis([1.0, 0.0, 0.0], 40f32.to_radians()), w));
    let rest = h.street_rest().to_vec();
    assert_eq!(rest.len(), 3 * n);
    for cut in [4usize, 8] {
        let mut worst = [0.0f32; 3];
        let mut over = [0usize; 3];
        let mut by_bone: std::collections::BTreeMap<String, f32> = Default::default();
        for (_, w) in &poses {
            let m = h.poser().unwrap().street_matrices(w, [0.0; 3]);
            h.pose(&m, 1).unwrap();
            let p = h.poser().unwrap();
            let base = &rest;
            for v in 0..n {
                let r = rig.offsets[v] as usize..rig.offsets[v + 1] as usize;
                if r.len() <= cut {
                    continue;
                }
                let x = [base[3 * v], base[3 * v + 1], base[3 * v + 2]];
                let mut fl = [0.0f32; 3];
                for k in r.clone() {
                    let (b, wt) = (rig.full_bone[k] as usize, rig.full_w[k] as f32 / 65535.0);
                    for i in 0..3 {
                        fl[i] += wt * (p.g[b][3 * i] * x[0] + p.g[b][3 * i + 1] * x[1] + p.g[b][3 * i + 2] * x[2] + p.t[b][i]);
                    }
                }
                let full = [fl[0], fl[1], fl[2]];
                let mut ks: Vec<usize> = r.collect();
                ks.sort_by_key(|&k| std::cmp::Reverse(rig.full_w[k]));
                ks.truncate(cut);
                let sum: f32 = ks.iter().map(|&k| rig.full_w[k] as f32).sum();
                let mut o = [0.0f32; 3];
                for &k in &ks {
                    let (b, wt) = (rig.full_bone[k] as usize, rig.full_w[k] as f32 / sum);
                    let g = &p.g[b];
                    let t = p.t[b];
                    for i in 0..3 {
                        o[i] += wt * (g[3 * i] * x[0] + g[3 * i + 1] * x[1] + g[3 * i + 2] * x[2] + t[i]);
                    }
                }
                let d = ((o[0] - full[0]).powi(2) + (o[1] - full[1]).powi(2) + (o[2] - full[2]).powi(2)).sqrt();
                let rg = region(&names[heaviest[v]]);
                worst[rg] = worst[rg].max(d);
                let e = by_bone.entry(names[heaviest[v]].clone()).or_insert(0.0);
                *e = e.max(d);
                if d > 0.001 {
                    over[rg] += 1;
                }
            }
        }
        let mut bb: Vec<_> = by_bone.into_iter().filter(|(_, d)| *d > 0.002).collect();
        bb.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap());
        println!("cut to {cut}: worst by heaviest bone (mm): {}", bb.iter().take(14).map(|(n, d)| format!("{n} {:.1}", d * 1000.0)).collect::<Vec<_>>().join(", "));
        for r in 0..3 {
            println!("cut to {cut}: {:10} worst {:.2} mm; vertex-poses over 1 mm: {}", label[r], worst[r] * 1000.0, over[r]);
        }
    }
}
