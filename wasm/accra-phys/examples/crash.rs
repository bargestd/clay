// A native test of vehicle damage: a car into a wall at 50 km/h; how many dents, how far its front was pushed in,
// how far its back moved (none); its head lamps (the front's corners) and tail lamps (the back's) and its windows (the
// upper sides) and windscreen: which broke (the head lamps and the front side windows' glass by the dent; the tail lamps,
// the windscreen and the rear windows not). `cargo run --release --example crash`
use accra_phys::layout::*;
use accra_phys::Game;

fn set(g: &mut Game, i: usize, v: f32) { unsafe { *(g.input_ptr() as *mut f32).add(i) = v; } }

fn main() {
    let mut g = Game::new();
    g.set_models(&[0.0, 4.518, 1.996, 1.449, 1.36, -1.24, 0.31, 0.745, 0.17, 0.55, -0.37, 1.0, 0.93, -1.45, 0.36, -0.8, 0.93, 1.379, 0.76]);
    g.chunk_begin(1, 0.0, 0.0, true);
    let n = 65usize;
    g.chunk_heightfield(n as u32, n as u32, 7.8125, -250.0, 250.0, &vec![0.0; n * n]);
    // a wall across the way 40 m east (a box of type 99: not street furniture, it does not come loose)
    g.chunk_prims(&[0.0, 40.5, 0.0, 1.5, 0.5, 10.0, 1.5, 0.0, 99.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
    g.chunk_end();
    // the car's model as a grid of points over a box the car's size (front at +x), triangles not needed for the test
    let (mut pos, mut nrm): (Vec<f32>, Vec<f32>) = (Vec::new(), Vec::new());
    for i in 0..=20 { for j in 0..=8 { for k in 0..=10 {
        let (x, y, z) = (-2.26 + 4.52 * i as f32 / 20.0, 0.3 + 1.1 * j as f32 / 8.0, -1.0 + 2.0 * k as f32 / 10.0);
        if i == 0 || i == 20 || j == 8 || k == 0 || k == 10 { pos.extend_from_slice(&[x, y, z]); nrm.extend_from_slice(&[0.0, 1.0, 0.0]); }
    }}}
    let nv = pos.len() / 3;
    // (parts: the front's and the back's corners at lamp height head and tail lamps, the sides' upper band glass, the
    // front's upper band facing ahead the windscreen)
    let part: Vec<u8> = (0..nv).map(|i| {
        let (x, y, z) = (pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
        if x > 2.2 && z.abs() > 0.5 && y > 0.55 && y < 0.85 { 7 } else if x < -2.2 && z.abs() > 0.5 && y > 0.55 && y < 0.85 { 8 }
        else if y > 1.0 && y < 1.35 && z.abs() > 0.95 && x.abs() < 1.6 { 3 } else { 0 }
    }).collect();
    for i in 0..nv { if pos[3 * i] > 2.2 && pos[3 * i + 1] > 1.0 && pos[3 * i + 1] < 1.35 { nrm[3 * i] = 0.9; nrm[3 * i + 1] = 0.4; } }
    let part: Vec<u8> = part.iter().enumerate().map(|(i, &p)| if pos[3 * i] > 2.2 && pos[3 * i + 1] > 1.0 && pos[3 * i + 1] < 1.35 { 3 } else { p }).collect();
    g.set_mesh(0, &pos, &nrm, &[], &part);
    let v = g.vehicle_spawn(0, 0.0, 0.2, 0.0, std::f32::consts::FRAC_PI_2);
    g.possess(v);
    let mut dents = 0;
    for k in 0..(10.0 * 120.0) as usize {
        let sp = g.vehicle_speed(v) * 3.6;
        set(&mut g, IN_THROTTLE, if sp < 50.0 && k < 600 { 1.0 } else { 0.0 });
        g.step(k % 2 == 0);
        let ev = unsafe { std::slice::from_raw_parts(g.ev_ptr(), g.ev_len()) };
        for e in ev.chunks_exact(EV_REC) { if e[0] == 7.0 { dents += 1; } }
        g.ev_clear();
    }
    let n = g.deform(v as u32);
    let out = unsafe { std::slice::from_raw_parts(g.def_pos_ptr(), n) };
    let (mut front, mut back) = (0.0f32, 0.0f32);
    for i in 0..nv {
        let d = ((out[3 * i] - pos[3 * i]).powi(2) + (out[3 * i + 1] - pos[3 * i + 1]).powi(2) + (out[3 * i + 2] - pos[3 * i + 2]).powi(2)).sqrt();
        if pos[3 * i] > 1.5 { front = front.max(d); } else if pos[3 * i] < -1.5 { back = back.max(d); }
    }
    g.vehicle_pos(v);
    println!("dent events {dents}; the car stopped at x {:.1}; its front pushed in up to {:.2} m, its back {:.2} m", g.scratch(0), front, back);
    let broken = unsafe { std::slice::from_raw_parts(g.def_broken_ptr(), nv) };
    let count = |f: &dyn Fn(usize) -> bool| { let all = (0..nv).filter(|&i| f(i)).count(); let b = (0..nv).filter(|&i| f(i) && broken[i] != 0).count(); format!("{b} of {all}") };
    println!("broken vertices: head lamps {}, tail lamps {}, windscreen {}, side windows front half {}, back half {}",
        count(&|i| part[i] == 7), count(&|i| part[i] == 8), count(&|i| part[i] == 3 && pos[3 * i] > 2.2),
        count(&|i| part[i] == 3 && pos[3 * i] < 2.2 && pos[3 * i] > 0.0), count(&|i| part[i] == 3 && pos[3 * i] <= 0.0));
}
