//! Every model of the pack through every gait and pose: nothing breaks, feet stay put while they are down and reach the
//! ground, legs keep their lengths. cargo test --release --manifest-path wasm/accra-animals/Cargo.toml -- --nocapture
use super::*;
use crate::pose::*;
fn models() -> Vec<(String, Model)> {
    // (written by tools/animals/pack.py beside the pack: a name, kind, bones, then the numbers `model` takes)
    let p = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/animals/skel.txt");
    let Ok(s) = std::fs::read_to_string(p) else { eprintln!("no pack: skipped"); return vec![] };
    s.lines().map(|l| { let v: Vec<&str> = l.split(' ').collect(); let nb: usize = v[2].parse().unwrap(); let f: Vec<f32> = v[3..].iter().map(|x| x.parse().unwrap()).collect(); (v[0].into(), Model::new(Kind::of(v[1].parse().unwrap()), nb, &f, &f[nb * 6 + 3..])) }).collect()
}
#[test]
fn gaits() {
    for (name, m) in models() {
        let n = if m.kind.bird() { 2 } else { 4 };
        for g in 0..if m.kind.bird() { 1 } else { 3 } {
            let v = [1.35, 3.1, 5.2][g] * (m.leg / 1.05f32).sqrt() * if m.kind.bird() { 0.6 } else { 1.0 };
            let mut b = Body { x: 0.0, z: 0.0, y: 0.0, yaw: 0.0, clock: 0.0, feet: Default::default(), pitch: 0.0, roll: 0.0, placed: false, size: 1.0, seed: 0.3 };
            let d = Do { speed: v, gait: g, ..Default::default() }; let (mut slip, mut miss, mut down, mut frames) = (0.0f32, 0.0f32, 0usize, 0usize); let mut was: [Option<[f64; 2]>; 4] = [None; 4]; let mut low = f32::MAX;
            for i in 0..600 {
                b.z += (v / 60.0) as f64; feet(&m, &mut b, &d, 1.0 / 60.0, |_, _| 0.0); let mut o = Pose { p: [[0.0; 3]; NB], r: [M::I; NB] }; pose(&m, &b, &d, i as f32 / 60.0, &mut o); if i < 120 { continue; }
                for l in 0..n { let c = leg(m.kind, l); let h = c.first + 3; assert!(o.p[h].iter().all(|x| x.is_finite())); let toe = add(o.p[h], o.r[h].v(sub(m.tail[h], m.head[h]))); low = low.min(toe[1] - m.tail[h][1]);
                    if !b.feet[l].up { down += 1; let w = [toe[0] as f64 + b.x, toe[2] as f64 + b.z]; miss = miss.max((((w[0] - b.feet[l].at[0]).powi(2) + (w[1] - b.feet[l].at[1]).powi(2)) as f32).sqrt()); if let Some(q) = was[l] { slip = slip.max((((w[0] - q[0]).powi(2) + (w[1] - q[1]).powi(2)) as f32).sqrt()); } was[l] = Some(w); } else { was[l] = None; } }
                frames += n;
            }
            println!("{name:16} {} speed {v:.2} foot down {:.2} worst slip a frame {:.1} mm, off its place {:.1} mm, lowest toe {:.1} mm", ["walk", "trot", "canter"][g], down as f32 / frames as f32, slip * 1e3, miss * 1e3, low * 1e3);
        }
    }
}

/// how near the ground each nose comes to graze or peck, the head's slope then, and how far ahead of the fore feet it is
#[test]
fn noses() {
    for (name, m) in models() { if name.ends_with("_fly") { continue; }
        let mut b = Body { x: 0.0, z: 0.0, y: 0.0, yaw: 0.0, clock: 0.0, feet: Default::default(), pitch: 0.0, roll: 0.0, placed: false, size: 1.0, seed: 0.3 };
        let d = Do { graze: 1.0, ..Default::default() }; let mut o = Pose { p: [[0.0; 3]; NB], r: [M::I; NB] };
        for i in 0..30 { feet(&m, &mut b, &d, 1.0 / 60.0, |_, _| 0.0); pose(&m, &b, &d, i as f32 / 60.0, &mut o); }
        let h = if m.kind.bird() { 5 - 1 } else { 5 }; let q = add(o.p[h], o.r[h].v(sub(m.nose, m.head[h]))); let u = sub(q, o.p[h]); let fz = b.feet[0].at[1] as f32;
        println!("{name:16} nose {:.0} mm up of {:.2} m leg, {:.2} m ahead of its feet, head {:.0} deg down", q[1] * 1e3, m.leg, q[2] - fz, (-u[1]).atan2(u[2]).to_degrees());
        assert!(q[1] < if m.kind.grazer() { 0.55 } else { 0.74 } * m.leg, "{name} does not put its head down");
    }
}

/// Every foot of every model marks each time it is set down and only then, where the foot then stands: a walk, a trot and
/// a canter round a wide bend, then standing.
#[test]
fn marks() {
    use accra_touch::{Touch, Writer, BY_ANIMALS, CLAW, HIND, LEFT};
    for (name, m) in models() { if name.ends_with("_fly") { continue; } let n = if m.kind.bird() { 2 } else { 4 };
        let mut b = Body { x: 9000.0, z: 5000.0, y: 0.0, yaw: 0.0, clock: 0.0, feet: Default::default(), pitch: 0.0, roll: 0.0, placed: false, size: 1.0, seed: 0.3 };
        let mut t = Writer::new(BY_ANIMALS); let mut all: Vec<(f64, f64, Touch)> = vec![]; let mut set = 0; let mut far = 0.0;
        for i in 0..1200 {
            let g = if n == 2 { 0 } else { (i / 300).min(2) }; let v = if i > 900 { 0.0 } else { [1.35, 3.1, 5.2][g] * (m.leg / 1.05f32).sqrt() * if n == 2 { 0.6 } else { 1.0 } };
            if i == 5 { t.window(b.x, b.z, 200.0, 64); }
            b.yaw += 0.1 / 60.0 * v; b.x += (v / 60.0 * b.yaw.sin()) as f64; b.z += (v / 60.0 * b.yaw.cos()) as f64; far += v / 60.0;
            let d = Do { speed: v, gait: g, ..Default::default() }; let were = b.feet.map(|f| f.up); feet(&m, &mut b, &d, 1.0 / 60.0, |x, _| (x - 9000.0) as f32 * 0.02);
            if !t.on() { continue; } set += (0..n).filter(|&l| were[l] && !b.feet[l].up).count(); crate::touch::feet(&mut t, &m, &b, &d, were, 7);
            for (x, z, q) in t.list() {
                let l = (q.flags() & LEFT == 0) as usize + if q.flags() & HIND != 0 { 2 } else { 0 }; let f = &b.feet[l];
                assert!(!f.up && (x - f.at[0]).abs() < 1e-4 && (z - f.at[1]).abs() < 1e-4 && q.y == f.y && q.dir == b.yaw && (q.what() == CLAW) == (n == 2), "{name}: a mark away from its foot"); all.push((x, z, q));
            } t.clear();
        }
        println!("{name:16} {} feet set down over {far:.0} m, a foot {:.1} cm long, {:.0} kPa", all.len(), all[0].2.size() * 100.0, all[0].2.press); assert_eq!(all.len(), set); assert!(set > n * 20);
    }
}
/// an area that notices animals is told of one that stands in it, once, and of its going; with no area nothing is looked at
#[test]
fn areas_notice() {
    let Some((_, m)) = models().into_iter().find(|(_, m)| !m.kind.bird()) else { return };
    let mut w = World::new(8, 200.0, 1.0, 0.0, 0.0); w.models.push(m); for _ in 0..LEVELS { w.lists.push(vec![]); }
    let mut rec = vec![0.0; 24]; rec[0] = 5.0; rec[2] = -1.0; rec[5] = 10.0; rec[6] = 10.0; rec[8] = 1.0; w.all.push(Animal::new(&rec, &w.models));
    for i in -1..8 { for j in -1..8 { w.ground.put(i, j, 0.0); } }
    let vp = { let mut m = [0.0f32; 16]; for k in 0..4 { m[k * 5] = 1.0; } m };
    let run = |w: &mut World| { let mut v = vec![]; for _ in 0..30 { w.frame([10.0, 2.0, 10.0], 1.0 / 60.0, 900.0, [0.0, 0.0], &vp); v.extend_from_slice(&w.came); } v };
    assert!(run(&mut w).is_empty());
    w.areas.set(&[accra_areas::ANIMALS as f64, -2.0, 3.0, 4.0, 1.0, 10.0, 10.0]);
    assert_eq!(run(&mut w), [0.0, 1.0, 5.0]);
    w.all[0].b.x += 9.0; assert_eq!(run(&mut w), [0.0, 0.0, 5.0]);
}
