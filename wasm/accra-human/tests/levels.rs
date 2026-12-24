//! The street's levels (levels.rs, ADR-0014): each level within §11.1's budget, each level vertex the editor's own
//! render vertex (gathered exactly, in the rest and in the street rest), its skin cut as the level says, the far level
//! without UVs, and the same DNA giving the same bits.
mod common;

use accra_human::json::{self, Json};
use accra_human::Human;

fn human() -> Human {
    let mut h = common::human_face();
    h.load_rig(&String::from_utf8(common::read("rig.json")).unwrap(), &common::read("rig-joints.htgt"), &common::read("rig-weights.bin")).expect("load_rig");
    h.load_levels(&common::read("levels.bin")).expect("load_levels");
    h
}

fn info(h: &Human) -> Vec<Json> {
    json::parse(&h.level_info()).unwrap().arr().unwrap().to_vec()
}

fn flag(j: &Json, k: &str) -> bool {
    matches!(j.get(k), Some(Json::Bool(true)))
}

fn view(ptr: *const f32, n: usize) -> Vec<f32> {
    unsafe { std::slice::from_raw_parts(ptr, n) }.to_vec()
}

/// the triangles a level draws for one character: the body, the eyes, teeth and tongue, and one lash set
fn drawn(h: &Human, l: &Json) -> usize {
    let face = json::parse(&String::from_utf8(common::read("face.json")).unwrap()).unwrap();
    let parts = face.get("parts").unwrap().arr().unwrap().to_vec();
    let _ = h;
    l.get("groups")
        .unwrap()
        .arr()
        .unwrap()
        .iter()
        .filter(|g| {
            let p = g.get("part").unwrap().num().unwrap();
            p < 0.0 || {
                let id = parts[p as usize].get("id").unwrap().str().unwrap();
                !id.starts_with("lashes-") || id == "lashes-01"
            }
        })
        .map(|g| g.get("count").unwrap().num().unwrap() as usize / 3)
        .sum()
}

#[test]
fn every_level_is_within_its_budget() {
    let h = human();
    let ls = info(&h);
    assert_eq!(ls.len(), 4);
    // (docs/adam/budget.md, Kobina's 60,000 a whole person at the close level, 20 Dec 2026; it was §11.1's 15 to 25
    // thousand for the body alone there. The editor level is the bake itself)
    let budget = [(6_000, 12_000), (2_000, 4_500), (800, 1_800), (200, 450)];
    for (l, (lo, hi)) in ls.iter().zip(budget) {
        let t = drawn(&h, l);
        let name = l.get("name").unwrap().str().unwrap();
        assert!(t >= lo && t <= hi, "{name}: {t} triangles, not in {lo}..={hi}");
    }
    assert!(!flag(&ls[3], "uv"), "the far level has no UVs");
    assert!(ls[..3].iter().all(|l| flag(l, "uv")));
}

#[test]
fn a_level_vertex_is_the_editors_own() {
    let mut h = human();
    assert!(h.set_dna(r#"{"schemaVersion":1,"body":{"age":34,"sex":0.2,"weight":0.7,"muscle":0.6}}"#).contains("\"ok\":true"));
    let n = h.vertex_count() as usize;
    for street in [false, true] {
        if street {
            h.bake_street().unwrap();
        } else {
            h.bake();
        }
        h.bake_levels(false).unwrap();
        let (pos, nrm) = (view(h.position_ptr(), 3 * n), view(h.normal_ptr(), 3 * n));
        let uv = view(h.uv_ptr(), 2 * n);
        for l in 0..h.level_count() {
            let m = h.level_vertex_count(l) as usize;
            let render = h.level_render(l);
            let (lp, ln) = (view(h.level_position_ptr(l), 3 * m), view(h.level_normal_ptr(l), 3 * m));
            let luv = h.level_uv(l);
            let own = accra_human::levels::OWN_NORMALS[l as usize];
            for (i, &r) in render.iter().enumerate() {
                let r = r as usize;
                assert_eq!(&lp[3 * i..3 * i + 3], &pos[3 * r..3 * r + 3]);
                if !own {
                    assert_eq!(&ln[3 * i..3 * i + 3], &nrm[3 * r..3 * r + 3]);
                }
                if !luv.is_empty() {
                    assert_eq!(&luv[2 * i..2 * i + 2], &uv[2 * r..2 * r + 2]);
                }
            }
            let index = h.level_index(l);
            assert!(index.iter().all(|&k| (k as usize) < m));
            if own {
                // its own normals: unit, and on the side its triangles face
                let mut against = 0;
                for t in index.chunks_exact(3) {
                    let p = |k: u32| [lp[3 * k as usize], lp[3 * k as usize + 1], lp[3 * k as usize + 2]];
                    let (a, b, c) = (p(t[0]), p(t[1]), p(t[2]));
                    let (u, v) = ([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
                    let f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
                    for &k in t {
                        let n = &ln[3 * k as usize..3 * k as usize + 3];
                        if n[0] * f[0] + n[1] * f[1] + n[2] * f[2] < 0.0 {
                            against += 1;
                        }
                    }
                }
                assert!(ln.chunks_exact(3).all(|n| ((n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt() - 1.0).abs() < 1e-4));
                // (a coarse fold's corner may face away from one of its triangles: the far level's thin fingers, its
                // mouth; fewer than one in ten)
                assert!(against * 10 < index.len(), "{against} of {} corners' normals face away from their triangle", index.len());
            }
        }
    }
}

#[test]
fn the_skin_is_cut_as_the_level_says() {
    let h = human();
    for (l, li) in info(&h).iter().enumerate() {
        let (keep, fold) = (li.get("influences").unwrap().num().unwrap() as usize, flag(li, "fold"));
        let (bi, bw) = (h.level_skin_index(l as u32), h.level_skin_weight(l as u32));
        assert_eq!(bi.len(), bw.len());
        for (b, w) in bi.chunks_exact(4).zip(bw.chunks_exact(4)) {
            let s: f32 = w.iter().sum();
            assert!((s - 1.0).abs() < 1e-5, "weights sum to {s}");
            assert!(w[keep..].iter().all(|&x| x == 0.0), "more than {keep} influences");
            assert!(w.windows(2).all(|p| p[0] >= p[1]), "heaviest first");
            if fold {
                assert!(b.iter().zip(w).all(|(&x, &y)| y == 0.0 || x < 18), "a finger bone left on the 18-bone rig");
            }
        }
    }
}

#[test]
fn the_same_dna_gives_the_same_levels() {
    let mut a = human();
    let mut b = human();
    let dna = r#"{"schemaVersion":1,"body":{"age":9,"sex":0.8,"weight":0.4}}"#;
    for h in [&mut a, &mut b] {
        assert!(h.set_dna(dna).contains("\"ok\":true"));
        h.bake_street().unwrap();
    }
    let (ha, hb) = (a.bake_levels(false).unwrap(), b.bake_levels(false).unwrap());
    assert_eq!(ha, hb);
    assert!(a.set_dna(r#"{"schemaVersion":1,"body":{"age":60,"sex":0.1,"weight":0.6}}"#).contains("\"ok\":true"));
    a.bake_street().unwrap();
    assert_ne!(a.bake_levels(false).unwrap(), hb);
}
