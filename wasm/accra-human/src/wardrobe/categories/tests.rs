//! G1–G5 on hm08 and garments made from its skin: the openings named, the sides and the waistband, the shoes'
//! heels, the glasses on another head, the crown's volume, the rigid groups' shapes.
#![allow(clippy::needless_range_loop)]

use super::*;
use crate::wardrobe::body::tests::read;
use crate::wardrobe::body::{region_index, Cage, Contract};
use crate::wardrobe::fit::{self, rigid::Shape, Garment};
use crate::wardrobe::format;
use crate::wardrobe::geom::bvh::Bvh;
use crate::wardrobe::geom::laplacian::Adjacency;
use crate::wardrobe::geom::tests::hm08;

struct World {
    body: Vec<f32>,
    tris: Vec<[u32; 3]>,
    cage: Cage,
    lm: Landmarks,
}

fn world() -> World {
    let (body, tris) = hm08();
    let cage = Cage::read(&read("cage.bin")).unwrap();
    let con = Contract::read(&String::from_utf8(read("contract.json")).unwrap(), &read("contract.bin")).unwrap();
    let lm = con.landmarks.iter().map(|l| (l.name.clone(), con.landmark_at(&l.name, &body).unwrap())).collect();
    World { body, tris, cage, lm }
}

fn region_of(w: &World, v: usize) -> u8 {
    w.cage.region[w.cage.map_tri[v] as usize]
}

/// one sheet of the skin's triangles whose corners `keep` takes, `off` out along the normals (its own vertices)
fn sheet(w: &World, keep: impl Fn(usize) -> bool, off: f32) -> (Vec<f32>, Vec<[u32; 3]>, Vec<u32>) {
    let mut frames = Vec::new();
    crate::wardrobe::geom::frame::vertex_frames(&w.body, &w.tris, &mut frames);
    let mut map = vec![u32::MAX; w.body.len() / 3];
    let (mut pos, mut tris, mut from) = (Vec::new(), Vec::new(), Vec::new());
    for t in &w.tris {
        if !t.iter().all(|&v| keep(v as usize)) {
            continue;
        }
        let mut nt = [0u32; 3];
        for k in 0..3 {
            let v = t[k] as usize;
            if map[v] == u32::MAX {
                map[v] = (pos.len() / 3) as u32;
                pos.extend_from_slice(&mad(get(&w.body, v), frames[v].n, off));
                from.push(v as u32);
            }
            nt[k] = map[v];
        }
        tris.push(nt);
    }
    (pos, tris, from)
}

fn centroid(pos: &[f32], l: &[u32]) -> V3 {
    let s = l.iter().fold([0.0f32; 3], |a, &v| add(a, get(pos, v as usize)));
    scale(s, 1.0 / l.len() as f32)
}

/// a tee of one sheet: the torso above 0.95 m and the upper arms
fn tee(w: &World) -> (Vec<f32>, Vec<[u32; 3]>) {
    let (t, ul, ur) = (region_index("torso").unwrap(), region_index("upperArm.L").unwrap(), region_index("upperArm.R").unwrap());
    let (p, tr, _) = sheet(w, |v| { let r = region_of(w, v); (r == t && get(&w.body, v)[1] > 0.95) || r == ul || r == ur }, 0.005);
    (p, tr)
}

#[test]
fn boundary_loops_walk_each_opening_once() {
    let w = world();
    let (pos, tris) = tee(&w);
    let loops = boundary_loops(pos.len() / 3, &tris);
    // each loop's edges are open edges, end to end
    let mut open = 0;
    let mut e: Vec<(u32, u32)> = tris.iter().flat_map(|t| (0..3).map(move |k| (t[k], t[(k + 1) % 3]))).collect();
    e.sort_unstable();
    for &(a, b) in &e {
        if e.binary_search(&(b, a)).is_err() {
            open += 1;
        }
    }
    let walked: usize = loops.iter().map(|l| l.len()).sum();
    assert_eq!(walked, open, "every open edge in one loop");
    for l in &loops {
        for i in 0..l.len() {
            assert!(e.binary_search(&(l[i], l[(i + 1) % l.len()])).is_ok());
        }
    }
    assert!(loops.len() >= 4, "{} loops", loops.len());
}

/// the tee's loops as the geometry says: neck, sleeve.L, sleeve.R, hem (indices into `loops`)
fn truth(pos: &[f32], loops: &[Vec<u32>]) -> [usize; 4] {
    let mut big: Vec<usize> = (0..loops.len()).filter(|&i| loops[i].len() >= 8).collect();
    big.sort_by(|&a, &b| loops[b].len().cmp(&loops[a].len()));
    let c: Vec<V3> = loops.iter().map(|l| centroid(pos, l)).collect();
    let pick = |f: &dyn Fn(V3) -> f32| *big.iter().max_by(|&&a, &&b| f(c[a]).total_cmp(&f(c[b]))).unwrap();
    [pick(&|p| p[1]), pick(&|p| p[0]), pick(&|p| -p[0]), pick(&|p| -p[1])]
}

#[test]
fn a_tees_openings_are_named_by_the_landmarks_in_any_order() {
    let w = world();
    let (pos, tris) = tee(&w);
    let mut loops = boundary_loops(pos.len() / 3, &tris);
    let spec = format::registry().category("top.shortSleeve").unwrap();
    let t = openings::targets(spec, &w.lm).unwrap();
    let names: Vec<&str> = t.iter().map(|x| x.name.as_str()).collect();
    assert_eq!(names, ["neck", "sleeve.L", "sleeve.R", "hem"]);
    let want = truth(&pos, &loops);
    let a = openings::assign(&pos, &loops, &t);
    for (i, tg) in t.iter().enumerate() {
        assert_eq!(a.loops[i], Some(want[i]), "{}", tg.name);
        assert!(a.through[i], "{}'s line passes through it", tg.name);
    }
    // reversed, with each loop walked the other way: the same loops by content
    loops.reverse();
    for l in &mut loops {
        l.reverse();
    }
    let want = truth(&pos, &loops);
    let b = openings::assign(&pos, &loops, &t);
    assert_eq!(b.loops, want.iter().map(|&x| Some(x)).collect::<Vec<_>>());
    // a long sleeve's targets on the same tee: the cuffs fall on the sleeve ends (the nearest there is), the rest the same
    let ls = openings::targets(format::registry().category("top.longSleeve").unwrap(), &w.lm).unwrap();
    let c = openings::assign(&pos, &loops, &ls);
    assert_eq!(c.loops[0], Some(want[0]));
    assert_eq!(c.loops[3], Some(want[3]));
}

#[test]
fn a_sides_opening_takes_no_loop_across_the_midline() {
    // a rim's two edges are two loops at one opening (the fixture shoes' collars): with the left sleeve gone and the
    // right sleeve's loop there twice, the left sleeve took the right's second, 0.4 m off and missed, under UNMATCHED
    let w = world();
    let (pos, tris) = tee(&w);
    let loops = boundary_loops(pos.len() / 3, &tris);
    let want = truth(&pos, &loops);
    let mut kept: Vec<Vec<u32>> = (0..loops.len()).filter(|&i| i != want[1]).map(|i| loops[i].clone()).collect();
    let right = kept.iter().position(|l| *l == loops[want[2]]).unwrap();
    kept.push(kept[right].iter().rev().copied().collect());
    let t = openings::targets(format::registry().category("top.shortSleeve").unwrap(), &w.lm).unwrap();
    let a = openings::assign(&pos, &kept, &t);
    assert_eq!(a.loops[1], None, "sleeve.L takes none");
    let r = a.loops[2].unwrap();
    assert!(r == right || r == kept.len() - 1, "sleeve.R its own");
    assert!(centroid(&pos, &kept[r])[0] < 0.0);
}

#[test]
fn the_legs_are_sided_by_piece_and_the_waistband_is_a_band() {
    let w = world();
    let (t, tl, tr) = (region_index("torso").unwrap(), region_index("thigh.L").unwrap(), region_index("thigh.R").unwrap());
    let (pos, tris, _) = sheet(&w, |v| { let r = region_of(&w, v); (r == t && get(&w.body, v)[1] < 1.05) || r == tl || r == tr }, 0.005);
    let crotch = landmark(&w.lm, "crotch").unwrap();
    let s = sides::sides(&pos, &tris, crotch);
    let (mut l, mut r, mut wrong) = (0, 0, 0);
    for v in 0..pos.len() / 3 {
        let p = get(&pos, v);
        if p[1] < crotch[1] - 0.03 {
            match s[v] {
                1 => l += 1,
                -1 => r += 1,
                _ => {}
            }
            if s[v] as f32 * p[0].signum() < 0.0 {
                wrong += 1;
            }
        }
        if p[1] > crotch[1] + 0.02 {
            assert_eq!(s[v], 0, "above the crotch is the middle");
        }
    }
    assert_eq!(wrong, 0);
    assert!(l > 100 && r > 100 && (l as f32 / r as f32 - 1.0).abs() < 0.2, "{l} left, {r} right");
    // a left vertex bound to the right thigh is moved to the left
    let mut reg = vec![tr; pos.len() / 3];
    reg[0] = t;
    let (moved, n) = sides::regions(&reg, &s);
    assert_eq!(n as usize, s.iter().filter(|&&x| x == 1).count());
    assert!(s.iter().zip(&moved).all(|(&x, &m)| x != 1 || m == tl));
    // the waistband: within 4 cm of the top loop over the cloth, and nothing far below it
    let loops = boundary_loops(pos.len() / 3, &tris);
    let top = loops.iter().max_by(|a, b| centroid(&pos, a)[1].total_cmp(&centroid(&pos, b)[1])).unwrap();
    let adj = Adjacency::of(pos.len() / 3, &tris);
    let band = sides::band(&pos, &adj, top, 0.04);
    let ymin = top.iter().map(|&v| get(&pos, v as usize)[1]).fold(f32::INFINITY, f32::min);
    assert!(band.iter().filter(|&&b| b).count() > top.len());
    for v in 0..pos.len() / 3 {
        if band[v] {
            assert!(get(&pos, v)[1] > ymin - 0.045, "a band vertex 4 cm over the cloth from the top is at most 4.5 cm below it");
        }
    }
}

/// a box shoe on each foot: a sole slab under the footprint `sole` thick, its forefoot (in front of the ball) lifted by
/// a toe spring, and a heel block under the back down to `heel` below the foot's bottom. The spring is the one the
/// heel asks for (the block's front edge and the kink level when turned by it), each side's returned
fn box_shoes(w: &World, sole: f32, heel: f32) -> (Vec<f32>, Vec<[u32; 3]>, Vec<u8>) {
    let (mut pos, mut tris, mut group) = (Vec::new(), Vec::new(), Vec::new());
    let quad_box = |pos: &mut Vec<f32>, tris: &mut Vec<[u32; 3]>, group: &mut Vec<u8>, c: [V3; 8], g: u8| {
        let b = (pos.len() / 3) as u32;
        for p in c {
            pos.extend_from_slice(&p);
            group.push(g);
        }
        for f in [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]] {
            tris.push([b + f[0], b + f[1], b + f[2]]);
            tris.push([b + f[0], b + f[2], b + f[3]]);
        }
    };
    for (k, s) in [1i8, -1].into_iter().enumerate() {
        let (ax, l) = footwear::axis(&w.lm, s).unwrap();
        let h = sided(&w.lm, "heel", s).unwrap();
        let lat = cross([0.0, 1.0, 0.0], ax);
        let floor = 0.0f32;
        let at = |u: f32, v: f32, y: f32| add(add(add([h[0], 0.0, h[2]], scale(ax, u)), scale(lat, v)), [0.0, y, 0.0]);
        // the sole flat under the flat foot (the flat frame: a heel broken at the ball, its forefoot as made)
        let (u0, u1, hw) = (-0.007, l + 0.007, 0.05);
        let lo = floor - sole;
        let slab = [at(u0, -hw, lo), at(u1, -hw, lo), at(u1, hw, lo), at(u0, hw, lo), at(u0, -hw, floor), at(u1, -hw, floor), at(u1, hw, floor), at(u0, hw, floor)];
        quad_box(&mut pos, &mut tris, &mut group, slab, 1 + 2 * k as u8);
        if heel > sole {
            let u2 = 0.3 * l;
            let blk = [at(u0, -hw, -heel), at(u2, -hw, -heel), at(u2, hw, -heel), at(u0, hw, -heel), at(u0, -hw, lo), at(u2, -hw, lo), at(u2, hw, lo), at(u0, hw, lo)];
            quad_box(&mut pos, &mut tris, &mut group, blk, 2 + 2 * k as u8);
        }
    }
    (pos, tris, group)
}

#[test]
fn a_shoes_heel_is_measured_and_its_pitch_levels_it() {
    let w = world();
    let floor = (0..w.body.len() / 3).map(|v| w.body[3 * v + 1]).fold(f32::INFINITY, f32::min);
    assert!(floor.abs() < 0.003, "hm08 stands on y = 0 ({floor})");
    let foot = Bvh::new(&w.body, &w.tris);
    for heel in [0.012, 0.04, 0.08] {
        let (pos, tris, _) = box_shoes(&w, 0.012, heel);
        let crotch = landmark(&w.lm, "crotch").unwrap();
        let side = sides::sides(&pos, &tris, crotch);
        assert!(side.iter().all(|&s| s != 0));
        let h = footwear::measure(&pos, &tris, &side, &w.lm, Some(&foot)).unwrap();
        for x in &h {
            assert!((x.ground + heel).abs() < 1e-4, "ground {} for a heel of {heel}", x.ground);
            // the foot's bottom is about on the floor under both the heel and the ball
            assert!((x.heel_height - heel).abs() < 0.006, "h_heel {} for {heel}", x.heel_height);
            assert!((x.ball_sole - 0.012).abs() < 0.006, "s_b {}", x.ball_sole);
            // bent at the ball and turned by the pitch, the shoe stands on the two contacts, level, nothing of it lower,
            // and its forefoot flat on the floor as it was made
            let (c, sn) = (x.pitch.cos(), x.pitch.sin());
            let turned = |p: V3| p[1] * c - p[2] * sn;
            let mut bent = pos.clone();
            let k = if x.side > 0 { 0 } else { 1 };
            let mut pitch = [0.0f32; 2];
            pitch[k] = x.pitch;
            footwear::break_ball(&mut bent, &side, &w.lm, pitch).unwrap();
            assert!((turned(x.heel) - turned(x.ball)).abs() < 1e-5, "after the pitch the heel is {} above the front", turned(x.heel) - turned(x.ball));
            let mine: Vec<usize> = (0..pos.len() / 3).filter(|&v| side[v] == x.side).collect();
            let lowest = mine.iter().map(|&v| turned(get(&bent, v))).fold(f32::INFINITY, f32::min);
            assert!(lowest > turned(x.ball) - 1e-5, "{} under the contacts", turned(x.ball) - lowest);
            let (ax, _) = footwear::axis(&w.lm, x.side).unwrap();
            let (bl, hl) = (sided(&w.lm, "ball", x.side).unwrap(), sided(&w.lm, "heel", x.side).unwrap());
            let front: Vec<f32> = mine.iter().filter(|&&v| get(&pos, v)[1] < -0.011 && dot(sub(get(&pos, v), bl), ax) > footwear::BREAK).map(|&v| turned(get(&bent, v))).collect();
            let (lo, hi) = front.iter().fold((f32::INFINITY, f32::NEG_INFINITY), |a, &y| (a.0.min(y), a.1.max(y)));
            assert!(hi - lo < 1e-4 && (lo - turned(x.ball)).abs() < 1e-4, "the forefoot's bottom from {lo} to {hi}, the contact {}", turned(x.ball));
            if heel > 0.013 {
                // the block stands on its front edge: well behind the ball, the foot turned toes down
                assert!(x.pitch > 0.05 && dot(sub(x.heel, hl), ax) > 0.25 * dot(sub(bl, hl), ax), "pitch {}, the heel contact {:?}", x.pitch, x.heel);
            } else {
                assert!(x.pitch.abs() < 1e-3, "a flat's pitch {}", x.pitch);
            }
        }
    }
}

#[test]
fn a_sole_keeps_its_ease_on_a_longer_foot_and_its_width() {
    let w = world();
    let (pos, tris, group) = box_shoes(&w, 0.012, 0.012);
    let reg = format::registry();
    let binds = vec!["foot.L".to_string(), "foot.R".to_string(), "toes.L".to_string(), "toes.R".to_string()];
    let mut g = Garment::new(&pos, tris, group, &[], &[], *reg.template("fitted").unwrap(), &binds, reg.fit.clone()).unwrap();
    // a target 8 % longer in the foot
    let mut big = w.lm.clone();
    let hl = sided(&w.lm, "heel", 1).unwrap();
    for (n, p) in big.iter_mut() {
        if n.ends_with(".L") && (n.starts_with("toeTip") || n.starts_with("ball")) {
            *p = add(hl, scale(sub(*p, hl), 1.08));
        }
    }
    let (shape, ease, lr, lt) = footwear::sole_shape(&g.rest, &g.members[1], &w.lm, &big, 1).unwrap();
    assert!((ease - 0.014).abs() < 1e-4, "ease {ease}");
    assert!((lt / lr - 1.08).abs() < 0.01);
    g.shape[1] = shape;
    let mut p = g.rest.clone();
    fit::rigid::restore(&g, &mut p);
    let Shape::Axis { axis, .. } = shape else { panic!() };
    let lat = cross([0.0, 1.0, 0.0], axis);
    assert!((footwear::extent(&p, &g.members[1], axis) - (lt + ease)).abs() < 1e-4, "the sole is the new foot plus its ease");
    assert!((footwear::extent(&p, &g.members[1], lat) - footwear::extent(&g.rest, &g.members[1], lat)).abs() < 1e-5, "and as wide as it was");
    assert!(fit::rigid::rigidity(&g, &p) < 1e-5);
    // the other sole is as it was
    assert!(g.members[3].iter().all(|&v| len(sub(get(&p, v as usize), get(&g.rest, v as usize))) < 1e-6));
}

#[test]
fn a_shell_takes_the_foots_length_and_width() {
    // a shoe worn as one shell: along the foot as a sole is, across it by the width's ratio, rigid
    let w = world();
    let (pos, tris, group) = box_shoes(&w, 0.012, 0.012);
    let reg = format::registry();
    let binds = vec!["foot.L".to_string(), "foot.R".to_string(), "toes.L".to_string(), "toes.R".to_string()];
    let mut g = Garment::new(&pos, tris, group, &[], &[], *reg.template("fitted").unwrap(), &binds, reg.fit.clone()).unwrap();
    let mut big = w.lm.clone();
    let hl = sided(&w.lm, "heel", 1).unwrap();
    for (n, p) in big.iter_mut() {
        if n.ends_with(".L") && (n.starts_with("toeTip") || n.starts_with("ball")) {
            *p = add(hl, scale(sub(*p, hl), 1.08));
        }
    }
    let (shape, ease, lr, lt) = footwear::sole_shape(&g.rest, &g.members[1], &w.lm, &big, 1).unwrap();
    let Shape::Axis { axis, scale: along } = shape else { panic!() };
    let m = g.members[1].clone();
    let (n, lat) = fit::rigid::frame_of(axis);
    let c = fit::rigid::centroids(&g)[1];
    let base = m.iter().map(|&v| dot(sub(get(&g.rest, v as usize), c), n)).fold(f32::INFINITY, f32::min);
    g.shape[1] = Shape::Frame { axis, along, across: 1.07, up: 1.15, base };
    // (the shape itself; restore then places it by its best rigid fit onto the fit, here the rest)
    let mut p = g.rest.clone();
    for &v in &m {
        set(&mut p, v as usize, fit::rigid::shaped(&g, 1, c, get(&g.rest, v as usize)));
    }
    let low = |q: &[f32]| m.iter().map(|&v| dot(get(q, v as usize), n)).fold(f32::INFINITY, f32::min);
    assert!((footwear::extent(&p, &m, axis) - (lt + ease)).abs() < 1e-4, "the length is the new foot plus its ease, as a sole's");
    assert!((footwear::extent(&p, &m, lat) / footwear::extent(&g.rest, &m, lat) - 1.07).abs() < 1e-4, "the width by its ratio");
    assert!((footwear::extent(&p, &m, n) / footwear::extent(&g.rest, &m, n) - 1.15).abs() < 1e-4, "the height by its own");
    assert!((low(&p) - low(&g.rest)).abs() < 1e-5, "from the sole: it doesn't sink");
    let mut q = g.rest.clone();
    fit::rigid::restore(&g, &mut q);
    assert!(lr > 0.0 && fit::rigid::rigidity(&g, &p) < 1e-5 && fit::rigid::rigidity(&g, &q) < 1e-5);
}

#[test]
fn a_brim_takes_its_scale_and_stays_rigid() {
    assert_eq!(hat::brim_scale(0.6, 0.66, [0.92, 1.08]), 1.08);
    assert_eq!(hat::brim_scale(0.6, 0.5, [0.92, 1.08]), 0.92);
    assert!((hat::brim_scale(0.6, 0.63, [0.92, 1.08]) - 1.05).abs() < 1e-6);
    let w = world();
    let (pos, tris, group) = box_shoes(&w, 0.012, 0.012);
    let reg = format::registry();
    let binds = vec!["foot.L".to_string()];
    let mut g = Garment::new(&pos, tris, group, &[], &[], *reg.template("fitted").unwrap(), &binds, reg.fit.clone()).unwrap();
    g.shape[1] = Shape::Uniform(1.05);
    let mut p = g.rest.clone();
    fit::rigid::restore(&g, &mut p);
    let (a, b) = (g.members[1][0] as usize, g.members[1][6] as usize);
    assert!((len(sub(get(&p, a), get(&p, b))) / len(sub(get(&g.rest, a), get(&g.rest, b))) - 1.05).abs() < 1e-5);
    assert!(fit::rigid::rigidity(&g, &p) < 1e-5);
}

/// glasses of boxes on hm08: a front bar 1 cm before the nose bridge, two temples from its ends to 1 cm behind the ear
/// tops
fn glasses(w: &World) -> (Vec<f32>, Vec<u8>, [u32; 5]) {
    let n = landmark(&w.lm, "noseBridge").unwrap();
    let (el, er) = (landmark(&w.lm, "earTop.L").unwrap(), landmark(&w.lm, "earTop.R").unwrap());
    let front = n[2] + 0.01;
    let half = el[0] + 0.004;
    let mut pos = Vec::new();
    let mut part = Vec::new();
    let mut push = |p: V3, k: u8| {
        pos.extend_from_slice(&p);
        part.push(k);
        (pos.len() / 3 - 1) as u32
    };
    let bridge = push([0.0, n[1], front], 0);
    push([half, n[1] + 0.005, front], 0);
    push([-half, n[1] + 0.005, front], 0);
    let hl = push([half, n[1] + 0.008, front - 0.004], 1);
    push([half, n[1] + 0.012, front - 0.004], 1);
    let tl = push([el[0] + 0.003, el[1] + 0.002, el[2] - 0.01], 1);
    let hr = push([-half, n[1] + 0.008, front - 0.004], 2);
    push([-half, n[1] + 0.012, front - 0.004], 2);
    let tr = push([er[0] - 0.003, er[1] + 0.002, er[2] - 0.01], 2);
    (pos, part, [bridge, hl, hr, tl, tr])
}

#[test]
fn glasses_on_their_own_head_are_as_authored_and_on_a_bigger_head_reach_its_ears() {
    let w = world();
    let (pos, part, ids) = glasses(&w);
    let e = eyewear::Eyewear { rest: pos.clone(), part, bridge: ids[0], hinge: [ids[1], ids[2]], tip: [ids[3], ids[4]], reference: w.lm.clone() };
    let lim = format::registry().fit.head_scale;
    let (same, st) = e.solve(&w.lm, None, [0.0; 3], lim).unwrap();
    assert!(pos.iter().zip(&same).all(|(a, b)| (a - b).abs() < 1e-5));
    assert!((st.scale - 1.0).abs() < 1e-6 && !st.clamped);
    // a head 5 % bigger about the ears' middle, turned 10° (yaw) and moved
    let fr = eyewear::head_frame(&w.lm).unwrap();
    let (c, s) = (10f32.to_radians().cos(), 10f32.to_radians().sin());
    let tf = |p: V3| {
        let q = scale(sub(p, fr.origin), 1.05);
        add([q[0] * c + q[2] * s, q[1], -q[0] * s + q[2] * c], [0.01, 0.02, 0.03])
    };
    let big: Landmarks = w.lm.iter().map(|(k, p)| (k.clone(), tf(*p))).collect();
    let (out, st) = e.solve(&big, None, [0.0; 3], lim).unwrap();
    assert!((st.scale - 1.05).abs() < 1e-4, "scale {}", st.scale);
    assert!(st.tip_error.iter().all(|&x| x < 1e-4), "{:?}", st.tip_error);
    // the front is the authored front, carried: the bridge where the head's transform puts it
    assert!(len(sub(get(&out, ids[0] as usize), tf(get(&pos, ids[0] as usize)))) < 1e-4);
    // a temple is rigid across its arm (its hinge's two vertices keep their distance)
    let d0 = len(sub(get(&pos, ids[1] as usize), get(&pos, ids[1] as usize + 1)));
    let d1 = len(sub(get(&out, ids[1] as usize), get(&out, ids[1] as usize + 1)));
    assert!((d0 - d1).abs() < 1e-5, "{d0} {d1}");
    // a head 20 % wider: the front is held at 1.08, the temples still reach
    let wide: Landmarks = w.lm.iter().map(|(k, p)| (k.clone(), add(fr.origin, scale(sub(*p, fr.origin), 1.2)))).collect();
    let (_, st) = e.solve(&wide, None, [0.0; 3], lim).unwrap();
    assert!(st.clamped && (st.scale - lim[1]).abs() < 1e-6);
    assert!(st.tip_error.iter().all(|&x| x < 1e-4));
    assert!(st.temple_scale.iter().all(|&k| k > 1.05));
    // the nose follow moves the front, not the tips
    let (up, st) = e.solve(&w.lm, None, [0.0, 0.003, 0.0], lim).unwrap();
    assert!((get(&up, ids[0] as usize)[1] - get(&pos, ids[0] as usize)[1] - 0.003).abs() < 1e-5);
    assert!(st.tip_error.iter().all(|&x| x < 1e-4));
    // the push: a face 1 cm in front of the authored front pushes it out to 2 mm before that face
    let face = front_z(&pos) + 0.01;
    let wall = |p: V3| p[2] - face;
    let (pushed, st) = e.solve(&w.lm, Some(&wall), [0.0; 3], lim).unwrap();
    // (along the head's forward, which leans a little down to the nose bridge)
    assert!(st.push > 0.012 && st.push < 0.0125, "push {}", st.push);
    assert!((front_z(&pushed) - (face + eyewear::CLEAR)).abs() < 1e-4);
}

#[test]
fn a_temple_through_the_head_swings_out_about_its_hinge_until_it_clears() {
    let w = world();
    let (pos, part, ids) = glasses(&w);
    let e = eyewear::Eyewear { rest: pos.clone(), part: part.clone(), bridge: ids[0], hinge: [ids[1], ids[2]], tip: [ids[3], ids[4]], reference: w.lm.clone() };
    let lim = format::registry().fit.head_scale;
    let fr = eyewear::head_frame(&w.lm).unwrap();
    // the head as an upright cylinder about the ear tops' middle: r a little wider than the ear tops (the tips, 3 mm
    // past them, inside it) or a little narrower (everything clear)
    let head = |r: f32| {
        move |p: V3| {
            let d = sub(p, fr.origin);
            len(mad(d, fr.y, -dot(d, fr.y))) - r
        }
    };
    let wide = head(fr.width / 2.0 + 0.008);
    assert!(wide(get(&pos, ids[1] as usize)) > eyewear::CLEAR && wide(get(&pos, ids[3] as usize)) < 0.0, "the hinges outside, the tips inside");
    let (out, st) = e.solve(&w.lm, Some(&wide), [0.0; 3], lim).unwrap();
    assert!(st.swing.iter().all(|&d| d > 0.0 && d < eyewear::MAX_SWING), "{:?}", st.swing);
    for v in 0..part.len() {
        if part[v] != 0 {
            assert!(wide(get(&out, v)) >= eyewear::CLEAR - 1e-4, "temple vertex {v} {}", wide(get(&out, v)));
        }
    }
    // turned about the hinge: the hinge stays, the tip goes out (left +x, right −x) and leaves its target
    let (unswung, _) = e.solve(&w.lm, None, [0.0; 3], lim).unwrap();
    assert!(len(sub(get(&out, ids[1] as usize), get(&unswung, ids[1] as usize))) < 1e-6);
    assert!(get(&out, ids[3] as usize)[0] > get(&unswung, ids[3] as usize)[0] && get(&out, ids[4] as usize)[0] < get(&unswung, ids[4] as usize)[0]);
    assert!(st.tip_error.iter().all(|&x| x > 0.0));
    // a head the temples clear: no swing
    let narrow = head(fr.width / 2.0 - 0.002);
    let (_, st) = e.solve(&w.lm, Some(&narrow), [0.0; 3], lim).unwrap();
    assert_eq!(st.swing, [0.0, 0.0]);
}

fn front_z(pos: &[f32]) -> f32 {
    (0..3).map(|v| pos[3 * v + 2]).fold(f32::INFINITY, f32::min)
}

#[test]
fn a_crowns_volume_is_its_inner_shell() {
    let w = world();
    // a hemisphere shell of radius 0.1 over the ears' middle, its rim on the ears' plane
    let (el, er) = (landmark(&w.lm, "earTop.L").unwrap(), landmark(&w.lm, "earTop.R").unwrap());
    let c = scale(add(el, er), 0.5);
    let (sp, st) = crate::wardrobe::geom::sdf::tests::icosphere(3);
    let mut pos = Vec::new();
    let mut keep = vec![u32::MAX; sp.len() / 3];
    for v in 0..sp.len() / 3 {
        let p = get(&sp, v);
        if p[1] > -0.05 {
            keep[v] = (pos.len() / 3) as u32;
            pos.extend_from_slice(&add(c, scale(normalize(p), 0.1)));
        }
    }
    let tris: Vec<[u32; 3]> = st.iter().filter(|t| t.iter().all(|&v| keep[v as usize] != u32::MAX)).map(|t| [keep[t[0] as usize], keep[t[1] as usize], keep[t[2] as usize]]).collect();
    let loops = boundary_loops(pos.len() / 3, &tris);
    assert_eq!(loops.len(), 1);
    let v = hat::volume(&pos, &tris, &loops[0], &w.lm).unwrap();
    assert!(len(sub(v.centre, c)) < 1e-6);
    assert!(v.rim_normal[1] > 0.99);
    for i in 0..hat::ROWS / 2 {
        for j in 0..hat::COLS {
            let r = v.radius[i * hat::COLS + j];
            assert!((r - 0.1).abs() < 0.002, "row {i} col {j}: {r}");
        }
    }
    assert!(v.radius[(hat::ROWS - 1) * hat::COLS] < 0.0, "nothing straight down");
    assert!(v.rim.iter().all(|&r| (r - 0.1).abs() < 0.003));
}
