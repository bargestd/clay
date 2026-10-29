// The world's basics, natively: balls of each material dropped from 2 m (how high they bounce), a stack of ten boxes
// (does it stand), a plank hung on a hinge that breaks under a weight, an explosion; the events each produces and the
// cost of a step.
//   cargo run --release --offline --example impact
use engine_physics::body::{self, prim, BodyDesc};
use engine_physics::material;
use engine_physics::sim::Sim;
use engine_physics::world::*;
use rapier3d::prelude::*;
use std::time::Instant;

fn main() {
    let mut s = Sim::new(4096);
    body::ground(&mut s.world, 100.0, material::CONCRETE);

    // balls: 0.15 m radius, 2 m up, one of each material, 1 m apart
    let mut balls = Vec::new();
    for (k, m) in material::MATERIALS.iter().enumerate() {
        let id = body::spawn(&mut s.world, BodyDesc { prims: vec![prim(P_SPHERE, [0.15, 0.0, 0.0, 0.0])], material: k as u8, pos: Vector::new(k as f32 - 7.0, 2.15, 0.0), ..Default::default() }).unwrap();
        balls.push((id, m.name, 0.0f32, false));
    }
    // a stack of ten 0.5 m wooden boxes
    let mut stack = Vec::new();
    for i in 0..10 {
        let id = body::spawn(&mut s.world, BodyDesc { prims: vec![prim(P_BOX, [0.25, 0.25, 0.25, 0.0])], material: material::WOOD, pos: Vector::new(0.0, 0.25 + 0.5 * i as f32, 6.0), ..Default::default() }).unwrap();
        stack.push(id);
    }
    // a post, a plank hinged to it that breaks past 3 kN, and a 200 kg weight dropped on the plank's end at 2 s
    let post = body::spawn(&mut s.world, BodyDesc { prims: vec![prim(P_BOX, [0.1, 1.0, 0.1, 0.0])], material: material::STEEL, pos: Vector::new(6.0, 1.0, 6.0), fixed: true, ..Default::default() }).unwrap();
    let plank = body::spawn(&mut s.world, BodyDesc { prims: vec![prim(P_BOX, [1.0, 0.05, 0.2, 0.0])], material: material::WOOD, pos: Vector::new(7.1, 1.9, 6.0), ..Default::default() }).unwrap();
    let j = body::joint(&mut s.world, body::J_HINGE, post, plank, Vector::new(6.1, 1.9, 6.0), Vector::Z, [-0.3, 0.3], 3000.0, f32::INFINITY);
    println!("hinge {:?}", j);

    let mut impacts = 0;
    let mut breaks = 0;
    let t0 = Instant::now();
    let mut stepped = 0u32;
    for step in 0..(120 * 6) {
        if step == 240 {
            body::spawn(&mut s.world, BodyDesc { prims: vec![prim(P_BOX, [0.2, 0.2, 0.2, 0.0])], material: material::STEEL, mass: 200.0, pos: Vector::new(7.9, 3.0, 6.0), ..Default::default() });
        }
        if step == 600 {
            let n = body::explode(&mut s.world, Vector::new(0.0, 0.0, 6.5), 6.0, 600.0);
            println!("explosion moved {n} bodies");
        }
        s.step(1);
        stepped += 1;
        // the highest each ball rises after its first bounce
        for b in balls.iter_mut() {
            let bh = s.world.item_body(b.0).unwrap();
            let body = &s.world.w.bodies[bh];
            let (y, vy) = (body.translation().y - 0.15, body.linvel().y);
            if !b.3 && vy > 0.0 {
                b.3 = true;
            }
            if b.3 && step < 300 {
                b.2 = b.2.max(y);
            }
        }
        for e in s.world.out.chunks_exact(EV_REC) {
            if e[0] == EV_IMPACT {
                impacts += 1;
            } else if e[0] == EV_BREAK {
                breaks += 1;
                println!("t {:.2} s: joint {} broke at {:.0} N", s.world.time, e[1], e[4]);
            }
        }
        s.world.out.clear();
        if step == 599 {
            let top = s.world.item_body(*stack.last().unwrap()).unwrap();
            let p = s.world.w.bodies[top].translation();
            println!("stack top at 5 s: ({:.3}, {:.3}, {:.3}) (stood at 4.75 high, 6 along)", p.x, p.y, p.z);
        }
    }
    let ms = t0.elapsed().as_secs_f64() * 1000.0 / stepped as f64;
    println!("bounce from 2 m (restitution against concrete 0.15, the larger wins):");
    for (_, name, h, _) in &balls {
        println!("  {name:9} {h:.2} m");
    }
    println!("impact events {impacts}, breaks {breaks}, {:.3} ms a step ({} bodies)", ms, s.world.w.bodies.len());
}
