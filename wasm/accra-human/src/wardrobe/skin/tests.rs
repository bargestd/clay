//! D1–D4 on hm08 and shells made from it, with the pack's own weights (rig.json, rig-weights.bin).

use super::correctives::{self, GarmentShape};
use super::*;
use crate::pose::Shape;
use crate::wardrobe::body::tests::read;
use crate::wardrobe::body::{region_index, Cage};
use crate::wardrobe::fit::{bind, CageTopo, Garment};
use crate::wardrobe::format::{self, CategorySpec};
use crate::wardrobe::geom::tests::hm08;

struct World {
    body: Vec<f32>,
    btris: Vec<[u32; 3]>,
    cage: Cage,
    topo: CageTopo,
    skin: Surface,
    rig: RigWeights,
}

fn world() -> World {
    let (body, btris) = hm08();
    let cage = Cage::read(&read("cage.bin")).unwrap();
    let topo = CageTopo::of(&cage);
    let skin = Surface::new(&body, &btris, &cage);
    let rig = RigWeights::read(std::str::from_utf8(&read("rig.json")).unwrap(), &read("rig-weights.bin")).unwrap();
    World { body, btris, cage, topo, skin, rig }
}

/// the body's triangles in `regions` (by the cage's map) as a separate mesh, each vertex `off(region)` along the body's
/// normal; with `button`, a small box 1.5 cm off the chest as rigid group 1. Each garment vertex's base vertex
fn shell(w: &World, regions: &[&str], off: &dyn Fn(u8) -> f32, button: bool) -> (Vec<f32>, Vec<[u32; 3]>, Vec<u8>, Vec<u32>) {
    let ids: Vec<u8> = regions.iter().map(|r| region_index(r).unwrap()).collect();
    let region_of = |v: u32| w.cage.region[w.cage.map_tri[v as usize] as usize];
    let mut frames = Vec::new();
    vertex_frames(&w.body, &w.btris, &mut frames);
    let mut map = vec![u32::MAX; w.body.len() / 3];
    let (mut pos, mut tris, mut src) = (Vec::new(), Vec::new(), Vec::new());
    for t in &w.btris {
        if !t.iter().all(|&v| ids.contains(&region_of(v))) {
            continue;
        }
        let mut nt = [0u32; 3];
        for k in 0..3 {
            let v = t[k] as usize;
            if map[v] == u32::MAX {
                map[v] = (pos.len() / 3) as u32;
                pos.extend_from_slice(&mad(get(&w.body, v), frames[v].n, off(region_of(v as u32))));
                src.push(v as u32);
            }
            nt[k] = map[v];
        }
        tris.push(nt);
    }
    let mut group = vec![0u8; pos.len() / 3];
    if button {
        let torso = region_index("torso").unwrap();
        let c = (0..w.body.len() / 3).filter(|&v| region_of(v as u32) == torso && (get(&w.body, v)[1] - 1.3).abs() < 0.03).max_by(|&a, &b| get(&w.body, a)[2].total_cmp(&get(&w.body, b)[2])).unwrap();
        let o = mad(get(&w.body, c), frames[c].n, 0.015);
        let first = (pos.len() / 3) as u32;
        for i in 0..8 {
            let d = [if i & 1 == 0 { -0.006 } else { 0.006 }, if i & 2 == 0 { -0.006 } else { 0.006 }, if i & 4 == 0 { -0.002 } else { 0.002 }];
            pos.extend_from_slice(&add(o, d));
            group.push(1);
            src.push(c as u32);
        }
        for f in [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]] {
            tris.push([first + f[0], first + f[1], first + f[2]]);
            tris.push([first + f[0], first + f[2], first + f[3]]);
        }
    }
    (pos, tris, group, src)
}

struct Made {
    g: Garment,
    region: Vec<u8>,
    src: Vec<u32>,
    bound: crate::wardrobe::fit::Bound,
}

fn made(w: &World, regions: &[&str], off: &dyn Fn(u8) -> f32, button: bool) -> Made {
    let (pos, tris, group, src) = shell(w, regions, off, button);
    let reg = format::registry();
    let binds: Vec<String> = regions.iter().map(|s| s.to_string()).collect();
    let g = Garment::new(&pos, tris, group, &[], &[], *reg.template("regular").unwrap(), &binds, reg.fit.clone()).unwrap();
    let (bound, _) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
    Made { region: bound.region.clone(), g, src, bound }
}

const TOP: [&str; 6] = ["torso", "upperArm.L", "upperArm.R", "forearm.L", "forearm.R", "neck"];
const LEGS: [&str; 5] = ["torso", "thigh.L", "thigh.R", "shin.L", "shin.R"];

/// a category that allows every street bone and has no zones: the transfer unmasked
fn free(rig: &RigWeights) -> CategorySpec {
    let mut s = format::registry().category("top.longSleeve").unwrap().clone();
    s.skin_allow = rig.street_names[..STREET].to_vec();
    s.zones.clear();
    s
}

fn landmarks() -> Vec<(String, V3)> {
    let c = crate::wardrobe::body::Contract::read(std::str::from_utf8(&read("contract.json")).unwrap(), &read("contract.bin")).unwrap();
    let (body, _) = hm08();
    c.landmarks.iter().filter_map(|l| c.landmark_at(&l.name, &body).map(|p| (l.name.clone(), p))).collect()
}

/// the body's weights at base vertex `v`, densely over the full bones
fn body_row(rig: &RigWeights, v: usize) -> Vec<f32> {
    let mut r = vec![0.0f32; rig.bones.len()];
    for i in rig.offsets[v] as usize..rig.offsets[v + 1] as usize {
        r[rig.bone[i] as usize] += rig.w[i] as f32 / 65535.0;
    }
    r
}

fn rows_are_weights(d: &Dense) {
    for v in 0..d.n {
        let r = d.row(v);
        assert!(r.iter().all(|&w| (0.0..=1.0 + 1e-6).contains(&w)), "vertex {v}: {r:?}");
        let s: f32 = r.iter().sum();
        assert!((s - 1.0).abs() < 1e-5, "vertex {v} sums to {s}");
    }
}

#[test]
fn the_rig_weights_are_read() {
    let w = world();
    assert_eq!(w.rig.bones.len(), 163);
    assert_eq!(w.rig.vertices(), w.body.len() / 3);
    assert_eq!(w.rig.street_names.len(), 48);
    for v in 0..w.rig.vertices() {
        let s: u32 = (w.rig.offsets[v]..w.rig.offsets[v + 1]).map(|i| w.rig.w[i as usize] as u32).sum();
        assert_eq!(s, 65535, "vertex {v}");
    }
    // a finger's street bone is its own of the 48, and among the 18 its hand's
    let f = w.rig.bones.iter().position(|b| b.starts_with("finger3-1.L")).unwrap();
    assert!(w.rig.street_of[f] as usize >= STREET);
    assert_eq!(w.rig.street_names[w.rig.street18(f)], "handL");
}

#[test]
fn the_confident_copy_is_the_body_under_it() {
    let w = world();
    let m = made(&w, &TOP, &|_| 0.01, false);
    let p = SkinParams { smooth_passes: 0, ..format::registry().skin.clone() };
    let (d, st) = transfer(&m.g, &m.region, &w.skin, &w.rig, &free(&w.rig), &[], &p);
    // 1 cm off along the normal: within dMax and along the skin's normal, but for a few at the armpits' folds, where
    // the closest skin is across the fold
    assert!(st.copied as f32 >= 0.99 * m.g.vertices() as f32, "{st:?}");
    assert_eq!((st.copied + st.inpainted) as usize, m.g.vertices());
    rows_are_weights(&d);
    // the copy is the body's weights interpolated near the source vertex: close to the source's own (a vertex 1 cm
    // off at a joint, where the weights change fastest, lands up to a centimetre from it)
    let mut diff: Vec<f32> = (0..m.g.vertices())
        .map(|v| {
            let b = body_row(&w.rig, m.src[v] as usize);
            let mut r = b.clone();
            for (j, &bone) in d.bones.iter().enumerate() {
                r[bone as usize] -= d.row(v)[j];
            }
            r.iter().map(|x| x.abs()).sum::<f32>()
        })
        .collect();
    let mean = diff.iter().map(|&x| x as f64).sum::<f64>() / diff.len() as f64;
    diff.sort_by(f32::total_cmp);
    let p99 = diff[diff.len() * 99 / 100];
    assert!(mean < 0.05, "mean L1 difference {mean}");
    assert!(p99 < 0.3, "p99 L1 difference {p99}");
}

#[test]
fn a_far_part_is_inpainted_and_stays_a_weight() {
    let w = world();
    let fl = region_index("forearm.L").unwrap();
    // the left forearm 3 cm off, the rest 1 cm: with dMax at 2 cm the forearm is unknown
    let m = made(&w, &TOP, &|r| if r == fl { 0.03 } else { 0.01 }, false);
    let p = SkinParams { d_max: 0.02, ..format::registry().skin.clone() };
    let (d, st) = transfer(&m.g, &m.region, &w.skin, &w.rig, &free(&w.rig), &[], &p);
    assert!(st.inpainted > 100, "{st:?}");
    assert!(st.converged, "{st:?}");
    rows_are_weights(&d);
    // the inpainted forearm still moves with the left arm: its weight there is the arm's, not the torso's
    let arm: Vec<usize> = (0..d.bones.len()).filter(|&j| ["upperArmL", "forearmL", "handL"].contains(&w.rig.street_names[w.rig.street18(d.bones[j] as usize)].as_str())).collect();
    let fore: Vec<usize> = (0..m.g.vertices()).filter(|&v| m.region[v] == fl).collect();
    let share: f32 = fore.iter().map(|&v| arm.iter().map(|&j| d.row(v)[j]).sum::<f32>()).sum::<f32>() / fore.len() as f32;
    assert!(share > 0.9, "the forearm's arm share {share}");
}

#[test]
fn the_legs_never_take_the_other_legs_weights() {
    let w = world();
    let m = made(&w, &LEGS, &|_| 0.01, false);
    let spec = format::registry().category("bottom.trousers").unwrap();
    let (d, _) = transfer(&m.g, &m.region, &w.skin, &w.rig, spec, &[], &format::registry().skin);
    rows_are_weights(&d);
    let side = |name: &str| name.ends_with('L') as u8 + 2 * name.ends_with('R') as u8;
    let names = &w.rig.street_names;
    let (mut left, mut right) = (0, 0);
    for v in 0..m.g.vertices() {
        let r = REGIONS[m.region[v] as usize];
        let own = if r.ends_with(".L") { 1 } else if r.ends_with(".R") { 2 } else { continue };
        if own == 1 {
            left += 1
        } else {
            right += 1
        }
        for (j, &b) in d.bones.iter().enumerate() {
            let s = &names[w.rig.street18(b as usize)];
            if side(s) != 0 && side(s) != own {
                assert_eq!(d.row(v)[j], 0.0, "vertex {v} ({r}) has {} on {s}", d.row(v)[j]);
            }
        }
    }
    assert!(left > 100 && right > 100);
    // and the street fold keeps it
    let (s, _) = d.fold(&w.rig, 4, false);
    for v in 0..m.g.vertices() {
        let r = REGIONS[m.region[v] as usize];
        let own = if r.ends_with(".L") { 1 } else if r.ends_with(".R") { 2 } else { continue };
        for i in v * 4..v * 4 + 4 {
            if s.w[i] > 0.0 {
                let n = &names[s.bone[i] as usize];
                assert!(side(n) == 0 || side(n) == own, "vertex {v} ({r}) on {n}");
            }
        }
    }
}

#[test]
fn the_sleeveless_armhole_has_no_arm_weights() {
    let w = world();
    let m = made(&w, &["torso", "neck"], &|_| 0.01, false);
    let spec = format::registry().category("top.sleeveless").unwrap();
    let (d, _) = transfer(&m.g, &m.region, &w.skin, &w.rig, spec, &[], &format::registry().skin);
    rows_are_weights(&d);
    for (j, &b) in d.bones.iter().enumerate() {
        let s = w.rig.street18(b as usize);
        if !["hips", "spine", "chest", "neck"].contains(&w.rig.street_names[s].as_str()) {
            assert!((0..d.n).all(|v| d.row(v)[j] == 0.0), "{} ({}) has weight", w.rig.bones[b as usize], w.rig.street_names[s]);
        }
    }
}

#[test]
fn a_sleeve_takes_the_chest_only_near_the_shoulder() {
    let w = world();
    let m = made(&w, &TOP, &|_| 0.01, false);
    let spec = format::registry().category("top.longSleeve").unwrap();
    let lm = landmarks();
    let tip = lm.iter().find(|(n, _)| n == "shoulderTip.L").unwrap().1;
    let p = SkinParams { smooth_passes: 0, ..format::registry().skin.clone() };
    let (d, _) = transfer(&m.g, &m.region, &w.skin, &w.rig, spec, &lm, &p);
    let ul = region_index("upperArm.L").unwrap();
    let fl = region_index("forearm.L").unwrap();
    let names = &w.rig.street_names;
    for v in 0..m.g.vertices() {
        if m.region[v] != ul && m.region[v] != fl {
            continue;
        }
        let near = len(sub(get(&m.g.rest, v), tip)) < 0.06;
        for (j, &b) in d.bones.iter().enumerate() {
            let s = names[w.rig.street18(b as usize)].as_str();
            let ok = ["upperArmL", "forearmL", "handL"].contains(&s) || (near && ["chest", "spine"].contains(&s));
            if !ok {
                assert_eq!(d.row(v)[j], 0.0, "vertex {v}: {s}");
            }
        }
    }
}

#[test]
fn a_rigid_group_takes_one_row_of_weights_and_the_transfer_is_deterministic() {
    let w = world();
    let m = made(&w, &TOP, &|_| 0.01, true);
    let spec = format::registry().category("top.longSleeve").unwrap();
    let lm = landmarks();
    let (d, st) = transfer(&m.g, &m.region, &w.skin, &w.rig, spec, &lm, &format::registry().skin);
    assert_eq!(st.rigid, 1);
    rows_are_weights(&d);
    // (the button, a detail on the cloth: every vertex the same row, the cloth's blend there)
    let first = d.row(m.g.members[1][0] as usize).to_vec();
    assert!((first.iter().sum::<f32>() - 1.0).abs() < 1e-5, "the button's row is a weight");
    for &v in &m.g.members[1] {
        assert_eq!(d.row(v as usize), &first[..], "the button moves as one");
    }
    let (d2, st2) = transfer(&m.g, &m.region, &w.skin, &w.rig, spec, &lm, &format::registry().skin);
    assert_eq!(st, st2);
    assert!(d.m.iter().zip(&d2.m).all(|(a, b)| a.to_bits() == b.to_bits()));
    // the cuts: 8 and 4 a vertex, heaviest first, each summing to one
    for k in [8, 4] {
        let (c, _) = d.cut(k);
        for v in 0..d.n {
            let r = &c.w[v * k..v * k + k];
            assert!((r.iter().sum::<f32>() - 1.0).abs() < 1e-5);
            assert!(r.windows(2).all(|p| p[0] >= p[1]));
        }
    }
}

#[test]
fn the_street_fold_sums_onto_the_street_bones() {
    let w = world();
    let f = w.rig.bones.iter().position(|b| b.starts_with("finger2-2.L")).unwrap() as u16;
    let hand = w.rig.bones.iter().position(|b| b == "wrist.L").unwrap() as u16;
    let fore = w.rig.bones.iter().position(|b| b == "lowerarm01.L").unwrap() as u16;
    let mut bones = vec![f, hand, fore];
    bones.sort();
    let at = |b: u16| bones.iter().position(|&x| x == b).unwrap();
    let mut m = vec![0.0f32; 3];
    m[at(f)] = 0.2;
    m[at(hand)] = 0.5;
    m[at(fore)] = 0.3;
    let d = Dense { bones: bones.clone(), n: 1, m };
    let (s, lost) = d.fold(&w.rig, 4, false);
    assert_eq!(lost, 0.0);
    let name = |b: u16| w.rig.street_names[b as usize].as_str();
    assert_eq!((name(s.bone[0]), name(s.bone[1])), ("handL", "forearmL"));
    assert!((s.w[0] - 0.7).abs() < 1e-6 && (s.w[1] - 0.3).abs() < 1e-6 && s.w[2] == 0.0);
    // keeping the fingers (the repose): three street bones
    let (r, _) = d.fold(&w.rig, 4, true);
    assert_eq!(r.w.iter().filter(|&&x| x > 0.0).count(), 3);
    // cut to 2: the lightest dropped, the rest renormalised, the loss reported
    let (c, lost) = d.cut(2);
    assert!((lost - 0.2).abs() < 1e-6);
    assert!((c.w[0] - 0.5 / 0.8).abs() < 1e-6 && c.bone[0] == hand);
}

#[test]
fn a_constant_corrective_moves_every_vertex_by_itself() {
    let w = world();
    let m = made(&w, &TOP, &|_| 0.01, false);
    let n = w.body.len() / 3;
    let delta = [0.001, 0.002, -0.003];
    let shapes = vec![Shape { idx: (0..n as u32).collect(), d: vec![delta; n] }, Shape::default()];
    let out = correctives::transfer(&m.bound.binding, &w.cage, &w.topo, &shapes, 1e-4);
    assert_eq!(out.len(), 2);
    assert!(out[1].is_empty());
    assert_eq!(out[0].len(), m.g.vertices());
    for d in &out[0].d {
        for a in 0..3 {
            assert!((d[a] - delta[a]).abs() < 1e-6, "{d:?}");
        }
    }
    // under dropBelow: nothing kept
    let small = vec![Shape { idx: (0..n as u32).collect(), d: vec![[5e-5, 0.0, 0.0]; n] }];
    assert!(correctives::transfer(&m.bound.binding, &w.cage, &w.topo, &small, 1e-4)[0].is_empty());
    // applied at a weight
    let mut p = Vec::new();
    correctives::apply(&m.g.rest, &out, &[0.5, 1.0], &mut p);
    assert!((p[1] - m.g.rest[1] - 0.001).abs() < 1e-6);
    let _: &GarmentShape = &out[0];
}

#[test]
fn blending_by_the_identity_is_the_identity() {
    let w = world();
    let m = made(&w, &TOP, &|_| 0.01, false);
    let (d, _) = transfer(&m.g, &m.region, &w.skin, &w.rig, &free(&w.rig), &[], &format::registry().skin);
    let (c, _) = d.cut(4);
    let id: Vec<f32> = (0..w.rig.bones.len()).flat_map(|_| [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0]).collect();
    let mut out = Vec::new();
    blend(&m.g.rest, &c, &id, &mut out);
    assert!(out.iter().zip(&m.g.rest).all(|(a, b)| (a - b).abs() < 1e-6));
}

/// ADR-0030: the garment's own correctives summed onto the body's carried across, key by key, the ids ascending
#[test]
fn own_correctives_merge() {
    let s = |idx: &[u32], d: &[f32]| GarmentShape { idx: idx.to_vec(), d: idx.iter().enumerate().map(|(i, _)| [d[i], 0.0, 0.0]).collect() };
    let carried = vec![s(&[1, 4, 9], &[1.0, 2.0, 3.0]), s(&[], &[]), s(&[2], &[5.0])];
    let own = vec![s(&[0, 4, 12], &[10.0, 20.0, 30.0]), s(&[7], &[1.5])];
    let m = correctives::merged(&carried, &own);
    assert_eq!(m.len(), 3);
    assert_eq!(m[0].idx, vec![0, 1, 4, 9, 12]);
    assert_eq!(m[0].d.iter().map(|d| d[0]).collect::<Vec<_>>(), vec![10.0, 1.0, 22.0, 3.0, 30.0]);
    assert_eq!(m[1], own[1]);
    assert_eq!(m[2], carried[2]);
    assert_eq!(correctives::merged(&carried, &[]), carried);
}

/// ADR-0030's fade: the body's corrective carried across where the weights don't part, the garment's own by the
/// body's rule where they part past FADE_TO, smoothstep between; the ids the union, ascending, small ones dropped
#[test]
fn carried_correctives_fade_where_the_weights_part() {
    use correctives::{FADE_FROM, FADE_TO};
    let s = |idx: &[u32], d: &[f32]| GarmentShape { idx: idx.to_vec(), d: idx.iter().enumerate().map(|(i, _)| [d[i], 0.0, 0.0]).collect() };
    let carried = vec![s(&[0, 1, 2, 5], &[1.0, 1.0, 1.0, 1.0])];
    let rule = vec![s(&[1, 2, 3, 5], &[3.0, 3.0, 3.0, 1e-5])];
    let mid = 0.5 * (FADE_FROM + FADE_TO);
    let part = vec![vec![0.0, FADE_FROM, mid, FADE_TO + 0.01, 0.0, FADE_TO]];
    let f = correctives::faded(&carried, &rule, &part, 1e-4);
    // 0: carried alone, unparted; 1: unparted (at FADE_FROM); 2: half way, 2; 3: the rule's; 5: the rule's, dropped
    assert_eq!(f[0].idx, vec![0, 1, 2, 3]);
    for (got, want) in f[0].d.iter().map(|d| d[0]).zip([1.0, 1.0, 2.0, 3.0]) {
        assert!((got - want).abs() < 1e-5, "{got} against {want}");
    }
    // no parting anywhere: the carried, as mode 1 gives it
    assert_eq!(correctives::faded(&carried, &rule, &[vec![0.0; 6]], 1e-4)[0].idx, vec![0, 1, 2, 5]);
}
