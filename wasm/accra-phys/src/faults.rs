//! Three faults found on 27 Dec 2026 (docs/research/physics-properties), each held by a test: a bent guard rail is solid
//! where it is drawn, a wall broken through is open as wide as it is drawn, and no number means two things.
use crate::layout::*;
use crate::{statics, Game};
use rapier3d::prelude::Vector;

const LINE_N: f32 = 5.0;

fn world() -> Game {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    g.chunk_heightfield(65, 65, 7.8125, -250.0, 250.0, &vec![0.0; 65 * 65]);
    g
}

/// a sedan run into the line at `deg` degrees and `kmh`, till a second after it struck; the events of `kind` on the way
fn drive(g: &mut Game, kmh: f32, deg: f32, kind: f32) -> Vec<[f32; EV_REC]> {
    let (a, v) = (deg.to_radians(), kmh / 3.6);
    let run = 12.0 + 1.3 * v * v / 5.8;
    let car = g.vehicle_spawn(0, (120.0 - run * a.cos()) as f64, 0.2, -(LINE_N - 1.4 - run * a.sin()) as f64, std::f32::consts::FRAC_PI_2 - a);
    g.possess(car);
    let (mut out, mut after) = (Vec::new(), 0);
    for k in 0..2400 {
        let go = after == 0 && g.vehicle_speed(car) * 3.6 < kmh;
        unsafe { *(g.input_ptr() as *mut f32).add(IN_THROTTLE) = if go { 1.0 } else { 0.0 } };
        g.step(k % 2 == 0);
        for e in unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) }.chunks_exact(EV_REC) {
            if e[0] == 1.0 { after = after.max(1); }
            if e[0] == kind { out.push(std::array::from_fn(|i| e[i])); }
        }
        g.ev_clear();
        if after > 0 { after += 1; }
        if after > 120 { break; }
    }
    out
}

#[test]
fn a_bent_rail_is_solid_where_it_is_drawn() {
    let mut g = world();
    let mut r = Vec::new();
    for k in 0..80 {
        r.extend_from_slice(&[7.0, 41.0 + k as f32 * 2.0, LINE_N, 0.44, 1.0, 0.31, 0.0, 0.0, crate::RAIL as f32, 0.0, std::f32::consts::FRAC_PI_2, 0.0, 0.0, 0.0]);
    }
    g.chunk_prims(&r);
    g.chunk_end();
    let bends = drive(&mut g, 100.0, 25.0, crate::EV_BEND);
    assert!(!bends.is_empty(), "the rail never bent");
    // the drawn line: every bend pushes a station by its depth eased over its reach (accra-gen walls.rs bend), one after
    // another; the collision keeps the deepest at each end, so it lies between the deepest and all of them together
    let (mut worst, mut n) = (0.0f32, 0);
    for k in g.statics.cols() {
        let Some(c) = g.ph.w.colliders.get(k) else { continue };
        if !statics::untag(c.user_data).is_some_and(|t| t.0 == crate::RAIL) { continue; }
        let p = c.position().translation;
        let (mut most, mut all) = (0.0f32, 0.0f32);
        for b in &bends {
            let u = (p.x + g.ph.ox as f32 - b[1]).abs() / b[7];
            let push = if u < 1.0 { b[6] * (0.5 + 0.5 * (std::f32::consts::PI * u).cos()) } else { 0.0 };
            most = most.max(push);
            all += push;
        }
        let north = g.ph.oy as f32 - p.z - LINE_N;
        let east = (p.x + g.ph.ox as f32 - 41.0).rem_euclid(2.0);
        let off = (most - north).max(north - all).max(0.0).max(east.min(2.0 - east) - 0.1).max((p.y - 0.44).abs());
        worst = worst.max(off);
        n += 1;
    }
    println!("{n} spans, {} bends, deepest {:.2} m: worst span {worst:.2} m from where it is drawn", bends.len(), bends.iter().fold(0.0f32, |a, b| a.max(b[6])));
    assert!(n == 80 && worst < 0.2, "a span is {worst:.2} m from where it is drawn");
}

/// a car that brushes a rail goes on along it: with a notch at every post it stopped dead at some speeds (100 km/h at 15
/// degrees among them)
#[test]
fn a_car_slides_along_a_rail() {
    for (kmh, deg) in [(50.0f32, 20.0f32), (80.0, 10.0), (80.0, 20.0), (100.0, 15.0)] {
        let mut g = world();
        let mut r = Vec::new();
        for k in 0..80 {
            r.extend_from_slice(&[7.0, 41.0 + k as f32 * 2.0, LINE_N, 0.44, 1.0, 0.31, 0.0, 0.0, crate::RAIL as f32, 0.0, std::f32::consts::FRAC_PI_2, 0.0, 0.0, 0.0]);
        }
        g.chunk_prims(&r);
        g.chunk_end();
        drive(&mut g, kmh, deg, crate::EV_BEND);
        let after = g.vehicle_speed(g.possessed()) * 3.6;
        println!("{kmh} km/h at {deg}: a second after, {after:.0} km/h");
        assert!(after > kmh * 0.35, "{kmh} km/h at {deg} degrees: {after:.0} km/h a second after");
    }
}

#[test]
fn a_broken_wall_is_open_as_wide_as_it_is_drawn() {
    for kmh in [35.0f32, 45.0, 60.0, 80.0] {
        let mut g = world();
        let (mut v, mut ix, mut m) = (Vec::new(), Vec::new(), Vec::new());
        for n in [-0.075f32, 0.075] {
            let b = (v.len() / 3) as u32;
            for (e, u) in [(40.0f32, 0.0f32), (200.0, 0.0), (200.0, 2.0), (40.0, 2.0)] { v.extend_from_slice(&[e, LINE_N + n, u]); }
            ix.extend_from_slice(&[b, b + 1, b + 2, b, b + 2, b + 3]);
            m.extend_from_slice(&[2u8, 2]);
        }
        g.chunk_walls(&v, &ix, &m);
        g.chunk_end();
        let hits = drive(&mut g, kmh, 90.0, crate::EV_DAMAGE);
        let Some(b) = hits.iter().find(|e| (e[6] as i32) % 100 == 3) else { panic!("{kmh} km/h did not break it") };
        // the gap: from the blow, the nearest wall left each way
        let (mut left, mut right) = (f32::MIN, f32::MAX);
        for k in g.statics.cols() {
            let Some(c) = g.ph.w.colliders.get(k) else { continue };
            let Some(t) = c.shape().as_trimesh() else { continue };
            let o = c.position().translation;
            for tr in t.triangles() {
                let xs = [tr.a, tr.b, tr.c].map(|q: Vector| q.x + o.x + g.ph.ox as f32);
                let (lo, hi) = (xs.iter().copied().fold(f32::MAX, f32::min), xs.iter().copied().fold(f32::MIN, f32::max));
                if hi <= b[1] { left = left.max(hi); }
                if lo >= b[1] { right = right.min(lo); }
            }
        }
        let drawn = 2.0 * (1.4 + (b[7] / 150.0).min(0.8));                    // accra-gen crash.rs breach_half
        println!("{kmh} km/h, {:.0} kJ: open {:.2} m, drawn {drawn:.2} m", b[7], right - left);
        assert!((right - left - drawn).abs() < 0.05, "open {:.2} m, drawn {drawn:.2} m", right - left);
    }
}

/// what stands in the street has its number from src/render/props.ts PROP; what only the physics knows has one past them
#[test]
fn no_number_means_two_things() {
    let page = include_str!("../../../src/render/props.ts");
    let list = page.split("export const PROP = {").nth(1).unwrap().split("} as const").next().unwrap();
    let mut props: Vec<u32> = Vec::new();
    for line in list.lines() {
        for part in line.split("//").next().unwrap().split(',') {
            if let Some(n) = part.split(':').nth(1).and_then(|n| n.trim().parse().ok()) { props.push(n); }
        }
    }
    let ours = [("TREE", crate::TREE), ("ROADSIGN", crate::ROADSIGN), ("JERSEY", crate::JERSEY), ("RAIL", crate::RAIL), ("DEBRIS", crate::DEBRIS), ("AD_STAND", crate::AD_STAND), ("STAND", crate::STAND)];
    let twice: Vec<_> = ours.iter().filter(|o| props.contains(&o.1)).collect();
    println!("{} kinds of furniture; numbers used twice: {twice:?}", props.len());
    assert!(props.len() > 40 && twice.is_empty(), "used twice: {twice:?}");
    // (and the page and the other crates say the same)
    let shared = include_str!("../../../src/game/shared.ts");
    for (name, n) in ours { assert!(shared.contains(&format!("{name} = {n}")), "src/game/shared.ts {name} is not {n}"); }
    assert!(include_str!("../../accra-gen/src/walls.rs").contains(&format!("P_JERSEY: f64 = {}.0", crate::JERSEY)));
    assert!(include_str!("../../accra-gen/src/walls.rs").contains(&format!("P_RAIL: f64 = {}.0", crate::RAIL)));
    assert!(include_str!("../../accra-trade/src/lib.rs").contains(&format!("const STAND: f32 = {}.0", crate::STAND)));
}
