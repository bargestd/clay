//! C1–C6 on hm08 and garments made from it: a shell 1 cm off the skin over the torso and arms, with a button.

use super::*;
use crate::wardrobe::body::tests::read;
use crate::wardrobe::geom::frame::vertex_frames;
use super::surface::Surface;
use crate::wardrobe::geom::tests::hm08;

struct World {
    body: Vec<f32>,
    btris: Vec<[u32; 3]>,
    cage: Cage,
    topo: CageTopo,
    skin: Surface,
}

fn world() -> World {
    let (body, btris) = hm08();
    let cage = Cage::read(&read("cage.bin")).unwrap();
    let topo = CageTopo::of(&cage);
    let skin = Surface::new(&body, &btris, &cage);
    World { body, btris, cage, topo, skin }
}

/// the body's triangles whose corners are all in `regions` (by the cage's map), as a separate mesh offset along the
/// body's normals by `off`, plus (when `button`) a small box 1.5 cm off the chest as rigid group 1
fn shell(w: &World, regions: &[&str], off: f32, button: bool) -> (Vec<f32>, Vec<[u32; 3]>, Vec<u8>) {
    let ids: Vec<u8> = regions.iter().map(|r| crate::wardrobe::body::region_index(r).unwrap()).collect();
    let region_of = |v: u32| w.cage.region[w.cage.map_tri[v as usize] as usize];
    let mut frames = Vec::new();
    vertex_frames(&w.body, &w.btris, &mut frames);
    let mut map = vec![u32::MAX; w.body.len() / 3];
    let (mut pos, mut tris) = (Vec::new(), Vec::new());
    for t in &w.btris {
        if !t.iter().all(|&v| ids.contains(&region_of(v))) {
            continue;
        }
        let mut nt = [0u32; 3];
        for k in 0..3 {
            let v = t[k] as usize;
            if map[v] == u32::MAX {
                map[v] = (pos.len() / 3) as u32;
                let p = mad(get(&w.body, v), frames[v].n, off);
                pos.extend_from_slice(&p);
            }
            nt[k] = map[v];
        }
        tris.push(nt);
    }
    let mut group = vec![0u8; pos.len() / 3];
    if button {
        // the chest's front: the torso vertex with the largest z at about 1.3 m
        let c = (0..w.body.len() / 3).filter(|&v| region_of(v as u32) == ids[0] && (get(&w.body, v)[1] - 1.3).abs() < 0.03).max_by(|&a, &b| get(&w.body, a)[2].total_cmp(&get(&w.body, b)[2])).unwrap();
        let o = mad(get(&w.body, c), frames[c].n, 0.015);
        let first = (pos.len() / 3) as u32;
        for i in 0..8 {
            let d = [if i & 1 == 0 { -0.006 } else { 0.006 }, if i & 2 == 0 { -0.006 } else { 0.006 }, if i & 4 == 0 { -0.002 } else { 0.002 }];
            pos.extend_from_slice(&add(o, d));
            group.push(1);
        }
        for f in [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]] {
            tris.push([first + f[0], first + f[1], first + f[2]]);
            tris.push([first + f[0], first + f[2], first + f[3]]);
        }
    }
    (pos, tris, group)
}

fn garment(w: &World, regions: &[&str], off: f32, button: bool, template: &str) -> Garment {
    let (pos, tris, group) = shell(w, regions, off, button);
    let reg = format::registry();
    let binds: Vec<String> = regions.iter().map(|s| s.to_string()).collect();
    Garment::new(&pos, tris, group, &[], &[], *reg.template(template).unwrap(), &binds, reg.fit.clone()).unwrap()
}

const TOP: [&str; 6] = ["torso", "upperArm.L", "upperArm.R", "forearm.L", "forearm.R", "neck"];

fn max_err(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| (x - y).abs()).fold(0.0, f32::max)
}

/// the body moved by y = R x + t (a turn about y and a tilt about x)
fn moved(p: &[f32]) -> Vec<f32> {
    let (s, c) = 0.5f32.sin_cos();
    let (s2, c2) = 0.2f32.sin_cos();
    p.chunks_exact(3)
        .flat_map(|q| {
            let (x, y, z) = (c * q[0] + s * q[2], q[1], -s * q[0] + c * q[2]);
            let (y, z) = (c2 * y - s2 * z, s2 * y + c2 * z);
            [x + 0.3, y - 0.1, z + 2.0]
        })
        .collect()
}

#[test]
fn a_fit_on_the_authoring_body_gives_the_garment_back() {
    let w = world();
    for t in ["skinTight", "regular", "loose"] {
        let g = garment(&w, &TOP, 0.01, true, t);
        let (b, st) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
        assert_eq!(st.anchors.iter().sum::<u32>() as usize, g.vertices());
        // every vertex's weights sum to 1
        for v in 0..g.vertices() {
            let s: f32 = b.binding.anchor_weight[4 * v..4 * v + 4].iter().sum();
            assert!((s - 1.0).abs() < 1e-5, "{t}: vertex {v}'s weights sum to {s}");
        }
        let mut out = Vec::new();
        let mut sc = Scratch::default();
        fit(&g, &b, &w.cage, &w.topo, &w.body, None, &mut out, &mut sc);
        let e = max_err(&out, &g.rest);
        assert!(e < 2e-5, "{t}: off by {e} m on its own body");
        // and from the binding HGLD holds, to within a fraction of a millimetre
        let q = Bound { binding: quantised(&b.binding), ..b.clone() };
        fit(&g, &q, &w.cage, &w.topo, &w.body, None, &mut out, &mut sc);
        let e = max_err(&out, &g.rest);
        assert!(e < 2e-4, "{t}: the quantised binding is off by {e} m");
    }
}

#[test]
fn a_rigid_motion_of_the_body_moves_the_garment_with_it() {
    let w = world();
    for t in ["regular", "loose"] {
        let g = garment(&w, &TOP, 0.01, true, t);
        let (b, _) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
        let (mut out, mut sc) = (Vec::new(), Scratch::default());
        fit(&g, &b, &w.cage, &w.topo, &moved(&w.body), None, &mut out, &mut sc);
        let e = max_err(&out, &moved(&g.rest));
        assert!(e < 5e-5, "{t}: off by {e} m after a rigid motion");
    }
}

#[test]
fn the_normal_offset_keeps_its_length_unless_loose() {
    // the body scaled up by 10 % about its centroid: a regular garment stays 1 cm off the skin, a loose one goes to
    // about 1.1 cm (its cage's local scale)
    let w = world();
    let n = w.body.len() / 3;
    let c = (0..n).fold([0.0f32; 3], |a, v| add(a, get(&w.body, v)));
    let c = scale(c, 1.0 / n as f32);
    let big: Vec<f32> = (0..n).flat_map(|v| add(c, scale(sub(get(&w.body, v), c), 1.1))).collect();
    let sdf = Surface::new(&big, &w.btris, &w.cage);
    for (t, want) in [("regular", 0.01), ("loose", 0.011)] {
        let g = garment(&w, &["torso"], 0.01, false, t);
        let (b, _) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
        let (mut out, mut sc) = (Vec::new(), Scratch::default());
        fit(&g, &b, &w.cage, &w.topo, &big, None, &mut out, &mut sc);
        let mut d: Vec<f32> = (0..g.vertices()).filter_map(|v| sdf.signed(get(&out, v), 0.05, u32::MAX).map(|x| x.0)).collect();
        d.sort_by(f32::total_cmp);
        let median = d[d.len() / 2];
        assert!((median - want).abs() < 0.0015, "{t}: the median distance from the skin is {median}, want {want}");
    }
}

#[test]
fn rigid_groups_stay_rigid() {
    let w = world();
    let g = garment(&w, &TOP, 0.01, true, "regular");
    let (b, _) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
    // a body stretched unevenly
    let odd: Vec<f32> = w.body.chunks_exact(3).flat_map(|p| [p[0] * 1.2, p[1] * 0.95 + 0.02 * p[0], p[2] * 1.15]).collect();
    let sdf = Surface::new(&odd, &w.btris, &w.cage);
    let (mut out, mut sc) = (Vec::new(), Scratch::default());
    let st = fit(&g, &b, &w.cage, &w.topo, &odd, Some(&sdf), &mut out, &mut sc);
    let r = report::report(&g, &b, &w.topo, &out, &sdf, st, &mut sc);
    assert!(r.rigid_rms < 1e-6, "the button's RMS is {} m", r.rigid_rms);
}

#[test]
fn the_push_out_clears_epsilon() {
    // a shell 3 mm inside the skin: every vertex starts inside
    let w = world();
    let sdf = Surface::new(&w.body, &w.btris, &w.cage);
    for t in ["skinTight", "regular"] {
        let g = garment(&w, &TOP, -0.003, false, t);
        let (b, st) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
        assert_eq!(st.probed as usize, g.vertices(), "{t}: every vertex is within reach of the skin");
        let (mut out, mut sc) = (Vec::new(), Scratch::default());
        let fs = fit(&g, &b, &w.cage, &w.topo, &w.body, Some(&sdf), &mut out, &mut sc);
        let r = report::report(&g, &b, &w.topo, &out, &sdf, fs, &mut sc);
        assert!(r.penetration <= 0.005, "{t}: {:.2} % still inside ({fs:?})", r.penetration * 100.0);
        assert!(fs.below_eps as f32 <= 0.02 * g.vertices() as f32, "{t}: {} of {} within ε ({fs:?})", fs.below_eps, g.vertices());
    }
}

#[test]
fn anchors_never_cross_to_the_other_side() {
    let w = world();
    let g = garment(&w, &["torso", "thigh.L", "thigh.R", "shin.L", "shin.R"], 0.008, false, "loose");
    let (b, _) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
    let side = |r: u8| {
        let name = crate::wardrobe::body::REGIONS[r as usize];
        if name.ends_with(".L") { 1 } else if name.ends_with(".R") { 2 } else { 0 }
    };
    for v in 0..g.vertices() {
        let mut s = 0;
        for j in 4 * v..4 * v + 4 {
            if b.binding.anchor_weight[j] > 0.0 {
                s |= side(w.topo.region[b.binding.cage_tri[j] as usize]);
            }
        }
        assert_ne!(s, 3, "vertex {v} anchors on both legs");
    }
}

#[test]
fn the_fit_is_deterministic() {
    let w = world();
    let g = garment(&w, &TOP, 0.004, true, "regular");
    let (b1, _) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
    let (b2, _) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
    assert_eq!(b1.binding, b2.binding);
    let heavy: Vec<f32> = w.body.chunks_exact(3).flat_map(|p| [p[0] * 1.25, p[1], p[2] * 1.3]).collect();
    let sdf = Surface::new(&heavy, &w.btris, &w.cage);
    let (mut o1, mut o2, mut sc) = (Vec::new(), Vec::new(), Scratch::default());
    fit(&g, &b1, &w.cage, &w.topo, &heavy, Some(&sdf), &mut o1, &mut sc);
    fit(&g, &b2, &w.cage, &w.topo, &heavy, Some(&sdf), &mut o2, &mut Scratch::default());
    assert!(o1.iter().zip(&o2).all(|(a, b)| a.to_bits() == b.to_bits()));
}

#[test]
fn folds_survive_a_bigger_body() {
    // ripples 3 mm deep, 4 cm apart, round the torso
    let w = world();
    let mut g = garment(&w, &["torso"], 0.012, false, "regular");
    let mut frames = Vec::new();
    vertex_frames(&g.rest, &g.tris, &mut frames);
    for v in 0..g.vertices() {
        let p = get(&g.rest, v);
        set(&mut g.rest, v, mad(p, frames[v].n, 0.003 * (p[1] * std::f32::consts::TAU / 0.04).sin()));
    }
    let (b, _) = bind::bind(&g, &w.cage, &w.topo, &w.body, &w.skin);
    let heavy: Vec<f32> = w.body.chunks_exact(3).flat_map(|p| [p[0] * 1.2, p[1], p[2] * 1.25]).collect();
    let sdf = Surface::new(&heavy, &w.btris, &w.cage);
    let (mut out, mut sc) = (Vec::new(), Scratch::default());
    let st = fit(&g, &b, &w.cage, &w.topo, &heavy, Some(&sdf), &mut out, &mut sc);
    let r = report::report(&g, &b, &w.topo, &out, &sdf, st, &mut sc);
    assert!(r.detail_ratio >= 0.8, "the folds keep {:.2} of their energy", r.detail_ratio);
}
