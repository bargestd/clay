//! `cargo run --release --example seatsheet -- <clips.bin> <out.f32>`: those who sit, each upper body over its first legs (and
//! each pair of legs over the first upper that has it) on a seat 0.405 and 0.445 m high, in the rig, the shortest and the tallest
//! body: 18 joints each, for a sheet to look at. Prints how far the feet are off the floor and the knees through it.
use accra_clips::{math::*, seat, store::*};

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let st = Store::read(&std::fs::read(&a[0]).unwrap()).unwrap();
    let mut who: Vec<usize> = (0..st.heads.len()).collect();
    who.sort_by(|a, b| st.heads[*a][HIPS][1].total_cmp(&st.heads[*b][HIPS][1]));
    let who = [0, who[0], who[who.len() - 1]];
    let ups: Vec<usize> = (0..st.clips.len()).filter(|k| st.clips[*k].flags & F_SEATED != 0).collect();
    let mut pairs: Vec<(usize, usize)> = ups.iter().map(|&k| (k, st.clips[k].legs.trailing_zeros() as usize)).collect();
    pairs.extend((0..st.poses.len()).filter_map(|p| ups.iter().find(|k| st.clips[**k].legs >> p & 1 == 1).map(|k| (*k, p))));
    let mut out: Vec<f32> = Vec::new();
    let mut l = Local::default();
    for (n, &(k, p)) in pairs.iter().enumerate() {
        for &w in &who {
            for high in [0.405f32, 0.445] {
                let h = &st.heads[w];
                let step = seat::step_of(high);
                let up = seat::joints(&st.poses[p], step) - seat::middle(h)[1];
                st.pose(&st.clips[k], 0.3, &mut l);
                let (mut rot, mut pos) = ([[0.0f32; 4]; NB], [[0.0f32; 3]; NB]);
                fk(&l, &st.heads[0], h, &mut rot, &mut pos);
                let by = sub(mul(add(pos[11], pos[14]), 0.5), seat::middle(h));
                pos.iter_mut().for_each(|v| *v = sub(*v, by));
                let legs = seat::legs(&st.poses[p], step, &st.heads[0], h);
                for i in 0..6 {
                    pos[11 + i] = legs[i].0;
                }
                let toe = |f: usize| add(legs[f].0, qv(legs[f].1, [0.0, -h[13][1], 0.17]))[1] + up;
                if n >= ups.len() && high < 0.41 {
                    let s = |i: usize| len(sub(legs[i + 1].0, legs[i].0));
                    println!("pose {p:2} body {w:2}: ankles {:.3} {:.3} toes {:.3} {:.3} knees {:.3} {:.3}; bones off {:.4}", legs[2].0[1] + up, legs[5].0[1] + up, toe(2), toe(5), legs[1].0[1] + up, legs[4].0[1] + up,
                        (s(0) - len(sub(h[12], h[11]))).abs().max((s(1) - len(sub(h[13], h[12]))).abs()).max((s(3) - len(sub(h[15], h[14]))).abs()).max((s(4) - len(sub(h[16], h[15]))).abs()));
                }
                out.extend(pos.iter().flat_map(|v| [v[0], v[1] + up, v[2]]));
            }
        }
    }
    std::fs::write(&a[1], out.iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>()).unwrap();
    println!("{} pairs: {:?}", pairs.len(), pairs);
}
