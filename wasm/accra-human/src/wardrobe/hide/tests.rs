//! F1–F3 on hm08 and a shell 5 mm off its torso (an open patch, its borders the openings).

use super::*;
use crate::wardrobe::body::tests::read;
use crate::wardrobe::body::{region_index, Cage};
use crate::wardrobe::fit::surface::Surface;
use crate::wardrobe::geom::frame::vertex_frames;
use crate::wardrobe::geom::tests::hm08;

struct World {
    body: Vec<f32>,
    tris: Vec<[u32; 3]>,
    cage: Cage,
    skin: Surface,
}

fn world() -> World {
    let (body, tris) = hm08();
    let cage = Cage::read(&read("cage.bin")).unwrap();
    let skin = Surface::new(&body, &tris, &cage);
    World { body, tris, cage, skin }
}

/// the body's triangles all in `region`, offset along the normals by `off`: positions, triangles, its border loops,
/// and each shell vertex's body vertex
fn shell(w: &World, region: &str, off: f32) -> (Vec<f32>, Vec<[u32; 3]>, Vec<Vec<u32>>, Vec<u32>) {
    let r = region_index(region).unwrap();
    let region_of = |v: u32| w.cage.region[w.cage.map_tri[v as usize] as usize];
    let mut frames = Vec::new();
    vertex_frames(&w.body, &w.tris, &mut frames);
    let mut map = vec![u32::MAX; w.body.len() / 3];
    let (mut pos, mut tris, mut of) = (Vec::new(), Vec::new(), Vec::new());
    for t in &w.tris {
        if !t.iter().all(|&v| region_of(v) == r) {
            continue;
        }
        let mut nt = [0u32; 3];
        for k in 0..3 {
            let v = t[k] as usize;
            if map[v] == u32::MAX {
                map[v] = (pos.len() / 3) as u32;
                pos.extend_from_slice(&mad(get(&w.body, v), frames[v].n, off));
                of.push(v as u32);
            }
            nt[k] = map[v];
        }
        tris.push(nt);
    }
    // the border: edges on one triangle, chained into loops
    let mut count = std::collections::BTreeMap::new();
    for t in &tris {
        for (a, b) in [(t[0], t[1]), (t[1], t[2]), (t[2], t[0])] {
            *count.entry((a.min(b), a.max(b))).or_insert(0) += 1;
            let _ = (a, b);
        }
    }
    let mut next = std::collections::BTreeMap::new();
    for t in &tris {
        for (a, b) in [(t[0], t[1]), (t[1], t[2]), (t[2], t[0])] {
            if count[&(a.min(b), a.max(b))] == 1 {
                next.insert(a, b);
            }
        }
    }
    let mut loops = Vec::new();
    while let Some((&s, _)) = next.iter().next() {
        let mut l = vec![s];
        let mut v = next.remove(&s).unwrap();
        while v != s {
            l.push(v);
            match next.remove(&v) {
                Some(x) => v = x,
                None => break,
            }
        }
        loops.push(l);
    }
    (pos, tris, loops, of)
}

fn params(regions: &[&str]) -> HideParams {
    HideParams { rays: 3, cone_deg: 15.0, d_max: 0.02, loop_margin: 0.015, margin: 0.015, regions: regions.iter().fold(0, |m, r| m | 1 << region_index(r).unwrap()), slit_deg: SLIT_DEG }
}

fn cover(w: &World, pos: &[f32], tris: &[[u32; 3]], loops: &[Vec<u32>], p: &HideParams) -> (Vec<bool>, HideStats) {
    let bvh = Bvh::new(pos, tris);
    let body = Body { pos: &w.body, tris: &w.tris, region: &w.skin.region, bvh: &w.skin.sdf.bvh };
    coverage(&body, &Cloth { pos, bvh: &bvh, loops }, p)
}

#[test]
fn a_torso_shell_hides_the_torso_away_from_its_borders() {
    let w = world();
    let (pos, tris, loops, of) = shell(&w, "torso", 0.005);
    let p = params(&["torso"]);
    let (c, st) = cover(&w, &pos, &tris, &loops, &p);
    let torso = region_index("torso").unwrap();
    let region_of = |v: usize| w.cage.region[w.cage.map_tri[v] as usize];
    // the chest's front, at about 1.3 m, is hidden
    let chest = (0..w.body.len() / 3).filter(|&v| region_of(v) == torso && (get(&w.body, v)[1] - 1.3).abs() < 0.03).max_by(|&a, &b| get(&w.body, a)[2].total_cmp(&get(&w.body, b)[2])).unwrap();
    assert!(c[chest], "{st:?}");
    // nothing outside the torso, nothing on the shell's border, nothing within the margin of what is open
    assert!(c.iter().enumerate().all(|(v, &x)| !x || region_of(v) == torso));
    for l in &loops {
        for &s in l {
            assert!(!c[of[s as usize] as usize]);
        }
    }
    // every covered vertex more than the margin over the skin from the shell's border
    let mut inside = vec![true; c.len()];
    for l in &loops {
        for &s in l {
            inside[of[s as usize] as usize] = false;
        }
    }
    let d = distance_from_outside(&w.body, &w.tris, &inside, 1.0);
    assert!(c.iter().zip(&d).all(|(&x, &dv)| !x || dv > p.margin));
    assert!(st.covered > 800 && st.tested > 0 && st.slit + st.margin > 0, "{st:?}");
    // and the same again
    assert_eq!(cover(&w, &pos, &tris, &loops, &p), (c, st));
}

#[test]
fn the_slit_keeps_a_band_as_wide_as_the_gap_lets_be_seen() {
    let w = world();
    let p = HideParams { d_max: 0.03, ..params(&["torso"]) };
    let band = |off: f32| {
        let (pos, tris, loops, of) = shell(&w, "torso", off);
        let (c, st) = cover(&w, &pos, &tris, &loops, &p);
        let mut inside = vec![true; c.len()];
        for l in &loops {
            for &s in l {
                inside[of[s as usize] as usize] = false;
            }
        }
        let d = distance_from_outside(&w.body, &w.tris, &inside, 1.0);
        let least = c.iter().zip(&d).filter(|(&x, _)| x).map(|(_, &dv)| dv).fold(f32::INFINITY, f32::min);
        (least, st)
    };
    let (near, a) = band(0.004);
    let (far, b) = band(0.012);
    // a gap three times as wide keeps a wider band open, about tan SLIT_DEG times the gap
    assert!(b.slit > a.slit && b.covered < a.covered, "{a:?} {b:?}");
    assert!(far > near && far > 0.8 * SLIT_DEG.to_radians().tan() * 0.012, "{near} {far}");
}

#[test]
fn cloth_too_far_off_hides_nothing() {
    let w = world();
    let (pos, tris, loops, _) = shell(&w, "torso", 0.05);
    let (c, st) = cover(&w, &pos, &tris, &loops, &params(&["torso"]));
    assert_eq!(st.covered, 0, "{st:?}");
    assert!(c.iter().all(|&x| !x));
}

#[test]
fn only_the_categorys_regions_are_hidden() {
    let w = world();
    let (pos, tris, loops, _) = shell(&w, "torso", 0.005);
    let (_, st) = cover(&w, &pos, &tris, &loops, &params(&["thigh.L"]));
    assert_eq!((st.hit, st.covered), (0, 0), "{st:?}");
}

#[test]
fn skin_through_the_cloth_stays_covered() {
    let w = world();
    let (pos, tris, loops, _) = shell(&w, "torso", -0.004);
    let (_, st) = cover(&w, &pos, &tris, &loops, &params(&["torso"]));
    assert!(st.poke > 1000 && st.covered > 1000, "{st:?}");
}

#[test]
fn masks_pack_strip_and_record() {
    let bits = [true, false, true, true, false];
    let w = pack(&bits);
    assert_eq!(w, vec![0b01101]);
    assert!(bit(&w, 2) && !bit(&w, 4) && !bit(&w, 99));
    // two triangles over vertices 0..4; the first all covered
    let index = [0u32, 2, 3, 1, 2, 3];
    let m = triangle_mask(&index, Some, &w);
    assert_eq!(m, vec![0b01]);
    assert_eq!(strip(&index, &m), vec![1, 2, 3]);
    // a face part's vertex (none) is never hidden
    assert_eq!(triangle_mask(&index, |v| if v == 0 { None } else { Some(v) }, &w), vec![0]);
    let other = pack(&[false, true, true, false, false]);
    assert_eq!(records(&[&w, &other], 5), vec![1, 2, 3, 1, 0]);
}

#[test]
fn the_visibility_directions_fill_the_cap() {
    let d = cap_dirs(SEE_RAYS, SEE_CAP_DEG);
    assert_eq!(d.len(), SEE_RAYS);
    let c = SEE_CAP_DEG.to_radians().cos();
    assert!(d.iter().all(|x| (len(*x) - 1.0).abs() < 1e-5 && x[2] >= c - 1e-5));
    assert!(d.iter().any(|x| x[2] < c + 0.05) && d.iter().any(|x| x[2] > 0.99));
    let cone = cone_dirs(3, 15.0);
    assert_eq!(cone.len(), 3);
    assert!((cone[1][2] - 15f32.to_radians().cos()).abs() < 1e-6 && (cone[1][0] + cone[2][0]).abs() < 1e-6);
}
