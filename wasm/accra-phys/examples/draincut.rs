// Open drains in the collision (Kobina, 4 Nov 2026: "even though the open drains show depth, I'm able to walk, or drive
// on top of them. I am supposed to fall in them"): a chunk as src/gen/collide.ts makes it (its heightfield, then the
// street detail part's ground round the drains' openings and their walls and floor, and the heightfield triangles it
// cuts), put in through statics.rs as the game worker puts it in. A ray down (a wheel) in each drain and beside it, a
// ball dropped in, someone walking across at a walk and at a run, then the street detail part taken out (the
// ground whole again). The chunk comes from a script that runs collide.ts on a sloped test ground with two straight
// drains, 0.6 and 0.8 m inside and 0.6 m deep (the session's scratchpad cut.mjs).
// `cargo run --release --example draincut -- <chunk.json> [trace]`
#[path = "climb.rs"]
#[allow(dead_code)]
mod climb;

use accra_phys::character::Character;
use accra_phys::statics::Statics;
use accra_phys::world::{Phys, DT};
use rapier3d::prelude::*;

fn main() {
    let path = std::env::args().nth(1).expect("chunk.json");
    let trace = std::env::args().any(|a| a == "trace");
    let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
    let f = |v: &serde_json::Value| -> Vec<f32> { v.as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect() };
    let u = |v: &serde_json::Value| -> Vec<u32> { v.as_array().unwrap().iter().map(|x| x.as_u64().unwrap() as u32).collect() };
    let (n, cell, half) = (j["n"].as_u64().unwrap() as u32, j["cell"].as_f64().unwrap() as f32, j["half"].as_f64().unwrap() as f32);
    let (g0, sx, sy) = (j["g0"].as_f64().unwrap() as f32, j["sx"].as_f64().unwrap() as f32, j["sy"].as_f64().unwrap() as f32);
    // the ground's height at (east, north) from the chunk centre
    let ground = |e: f32, nn: f32| g0 + sx * e + sy * nn;
    let (anim, gaits) = climb::load();

    let build = |ph: &mut Phys, st: &mut Statics, detail_first: bool| {
        let base = |ph: &mut Phys, st: &mut Statics| {
            st.begin(ph, 0, 0.0, 0.0, true);
            st.heightfield(ph, n as usize, n as usize, cell, -half, half, &f(&j["h"]));
            st.end(ph);
        };
        if !detail_first { base(ph, st); }
        st.begin(ph, 2 << 24, 0.0, 0.0, true);
        st.end(ph);
        for m in j["meshes"].as_array().unwrap() {
            st.begin(ph, 2 << 24, 0.0, 0.0, false);
            st.mesh(ph, 0, &f(&m["v"]), &u(&m["i"]), None);
            st.end(ph);
        }
        st.begin(ph, 2 << 24, 0.0, 0.0, false);
        st.cut(ph, &u(&j["cut"]));
        st.end(ph);
        if detail_first { base(ph, st); }
    };

    for detail_first in [false, true] {
        println!("{}:", if detail_first { "street detail part first, then the ground" } else { "the ground first, then the street detail part" });
        let mut ph = Phys::new();
        let mut st = Statics::new();
        build(&mut ph, &mut st, detail_first);
        ph.step();
        let drains = j["drains"].as_array().unwrap();
        for d in drains {
            let (a, b, hw) = (f(&d["a"]), f(&d["b"]), d["hw"].as_f64().unwrap() as f32);
            let (l, mut tx, mut ty) = ((b[0] - a[0]).hypot(b[1] - a[1]), b[0] - a[0], b[1] - a[1]);
            tx /= l; ty /= l;
            let (nx, ny) = (-ty, tx);
            let ray_at = |ph: &Phys, e: f32, nn: f32| -> f32 {
                let g = ground(e, nn);
                ph.w.cast_ray(&Ray::new(Vector::new(e, g + 2.0, -nn), -Vector::Y), 6.0, true, QueryFilter::default()).map(|(_, t)| g + 2.0 - t - g).unwrap_or(f32::NAN)
            };
            // rays down along it: in its middle, a hand's width inside each wall, and a metre beside it
            let (mut mid, mut edge, mut side) = (f32::MIN, f32::MIN, f32::MIN);
            let (mut mid_lo, mut side_lo) = (f32::MAX, f32::MAX);
            let mut s = 1.0;
            while s < l - 1.0 {
                let (e, nn) = (a[0] + tx * s, a[1] + ty * s);
                let m = ray_at(&ph, e, nn);
                mid = mid.max(m); mid_lo = mid_lo.min(m);
                for k in [-1.0f32, 1.0] { edge = edge.max(ray_at(&ph, e + nx * k * (hw - 0.08), nn + ny * k * (hw - 0.08))); }
                for k in [-1.0f32, 1.0] { let v = ray_at(&ph, e + nx * k * (hw + 1.0), nn + ny * k * (hw + 1.0)); side = side.max(v.abs()); side_lo = side_lo.min(v); }
                s += 0.37;
            }
            println!("  drain {:.1} m inside: a ray down in its middle meets {:.2} .. {:.2} m (the floor), inside its walls {:.2} m at most; a metre beside it {:.3} .. {:.3} m",
                hw * 2.0, mid_lo, mid, edge, side_lo, side);
            // a ball (25 cm) dropped into its middle
            let (e, nn) = (a[0] + tx * l * 0.5, a[1] + ty * l * 0.5);
            let ball = ph.w.bodies.insert(RigidBodyBuilder::dynamic().translation(Vector::new(e, ground(e, nn) + 1.0, -nn)).build());
            ph.w.colliders.insert_with_parent(ColliderBuilder::ball(0.25).build(), ball, &mut ph.w.bodies);
            for _ in 0..(2.0 / DT) as usize { ph.step(); }
            let by = ph.w.bodies[ball].translation().y - ground(e, nn);
            ph.w.remove_body(ball);
            println!("    a ball dropped in comes to rest {:.2} m from the ground (its centre: the floor + 0.25 is {:.2})", by, -0.57 + 0.25);
            // someone walking and running across it, from 3 m to one side
            for pace in [1.4f32, 5.2] {
                let at = |s: f32| (e + nx * s, nn + ny * s);
                let (e0, n0) = at(3.0);
                let mut c = Character::new(&mut ph, 0, 0, Vector::new(e0, ground(e0, n0), -n0), 0.0);
                let mut lo = f32::MAX;
                let mut crossed = false;
                let (mut t_in, mut n_in, mut t_out, mut n_out) = (0.0f64, 0u32, 0.0f64, 0u32);
                for k in 0..(4.0 / DT) as usize {
                    let t0 = std::time::Instant::now();
                    c.step(&mut ph, &anim, &gaits, Vector::new(-nx * pace, 0.0, ny * pace));
                    let us = t0.elapsed().as_secs_f64() * 1e6;
                    if c.slim { t_in += us; n_in += 1; } else { t_out += us; n_out += 1; }
                    ph.step();
                    c.cut = false;
                    let (ce, cn) = (c.pos.x, -c.pos.z);
                    let off = (ce - e) * nx + (cn - nn) * ny;
                    lo = lo.min(c.pos.y - ground(ce, cn));
                    if off < -hw - 0.5 { crossed = true; }
                    if trace && k < 120 { println!("      {:.3} s across {off:.2} y {:.3} g {} slim {} vy {:.2}", k as f32 * DT, c.pos.y - ground(ce, cn), c.grounded, c.slim, c.vel.y); }
                }
                let off = (c.pos.x - e) * nx + (-c.pos.z - nn) * ny;
                println!("    at {pace:.1} m/s across it: feet {:.2} m under the ground at the lowest; {}, {:.2} m across after 4 s ({:.1} us a step slim, {} steps; {:.1} us out of it)", -lo,
                    if crossed { "out on the other side" } else if off.abs() < hw + 0.05 { "in the drain" } else { "stopped short" }, -off,
                    t_in / n_in.max(1) as f64, n_in, t_out / n_out.max(1) as f64);
                // in it: a jump (Space) and on the way it was going, out
                if !crossed {
                    let (g0, sl) = (c.grounded, c.slim);
                    let jumped = c.jump(&gaits);
                    let mut top = f32::MIN;
                    for _ in 0..(2.0 / DT) as usize {
                        c.step(&mut ph, &anim, &gaits, Vector::new(-nx * 1.4, 0.0, ny * 1.4));
                        ph.step();
                        c.cut = false;
                        top = top.max(c.pos.y - ground(c.pos.x, -c.pos.z));
                    }
                    let (ce, cn) = (c.pos.x, -c.pos.z);
                    let off = (ce - e) * nx + (cn - nn) * ny;
                    println!("      then Space (on the ground {g0}, slim {sl}, jumped {jumped}, up to {top:.2} m) and on: {} ({:.2} m across, feet {:.2} m from the ground)",
                        if off < -hw - 0.2 { "out" } else { "still in" }, -off, c.pos.y - ground(ce, cn));
                }
                ph.w.remove_body(c.body);
            }
        }
        // the street detail part taken out: the ground whole again
        st.remove(&mut ph, 2 << 24);
        ph.step();
        let d = &drains[1];
        let (a, b) = (f(&d["a"]), f(&d["b"]));
        let (e, nn) = ((a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0);
        let g = ground(e, nn);
        let hit = ph.w.cast_ray(&Ray::new(Vector::new(e, g + 2.0, -nn), -Vector::Y), 6.0, true, QueryFilter::default()).map(|(_, t)| g + 2.0 - t - g);
        println!("  street detail part taken out: a ray down where the drain was meets {:.3} m (the ground)", hit.unwrap_or(f32::NAN));
    }
}
