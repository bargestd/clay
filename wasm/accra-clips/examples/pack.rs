//! `cargo run --release --features pack --example pack -- <in.json> <in.bin> <out.bin>`: tools/npc/clips.py's sources
//! into the clips' file. in.json { heads: bodies x 18 x 3, legs: poses x seat.rs POSE_F, clips: [{ name, row, len, loop,
//! planted, prop, left, loose, seated, bits, legs, set, stride }] }, in.bin float32, a frame the rig's 18 x 12.
use accra_clips::{pack::*, store::*};

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let j: serde_json::Value = serde_json::from_slice(&std::fs::read(&a[0]).unwrap()).unwrap();
    let raw: Vec<f32> = std::fs::read(&a[1]).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
    let heads: Vec<[[f32; 3]; NB]> = j["heads"].as_array().unwrap().iter().map(|h| core::array::from_fn(|b| core::array::from_fn(|c| h[b][c].as_f64().unwrap() as f32))).collect();
    let clips: Vec<Source> = j["clips"]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| {
            let (row, len) = (c["row"].as_u64().unwrap() as usize, c["len"].as_u64().unwrap() as usize);
            let on = |k: &str, f: u16| if c[k].as_bool().unwrap_or(false) { f } else { 0 };
            Source {
                name: c["name"].as_str().unwrap().into(),
                flags: on("loop", F_LOOP) | on("planted", F_PLANTED) | on("prop", F_PROP) | on("seated", F_SEATED) | on("left", F_LEFT) | c["bits"].as_u64().unwrap_or(0) as u16,
                legs: c["legs"].as_u64().unwrap_or(0) as u32,
                set: c["set"].as_u64().unwrap_or(0) as u16,
                stride: c["stride"].as_f64().unwrap_or(0.0) as f32,
                loose: c["loose"].as_bool().unwrap_or(false),
                loc: (row..row + len).map(|f| local_of(&raw[f * NB * 12..(f + 1) * NB * 12], &heads[0])).collect(),
            }
        })
        .collect();
    let legs: Vec<f32> = j["legs"].as_array().map(|a| a.iter().map(|v| v.as_f64().unwrap() as f32).collect()).unwrap_or_default();
    let p = pack(&heads, &legs, &clips);
    for n in &p.notes {
        println!("{n}");
    }
    let st = Store::read(&p.file).expect("the file reads back");
    // what is off, every frame of every clip, at the ends of the limbs
    let (mut worst, mut sum, mut num) = (0.0f32, 0.0f64, 0usize);
    let mut l = Local::default();
    for (c, k) in clips.iter().zip(&st.clips) {
        let mut most = 0.0f32;
        for (f, src) in c.loc.iter().enumerate() {
            let at = if k.loops() { f as f32 / c.loc.len() as f32 } else { f as f32 / (c.loc.len().max(2) - 1) as f32 };
            st.pose(k, at, &mut l);
            for (x, y) in tips(&l, &heads[0], &heads[0]).iter().zip(tips(src, &heads[0], &heads[0])) {
                let d = accra_clips::math::len(accra_clips::math::sub(*x, y));
                most = most.max(d);
                sum += (d as f64).powi(2);
                num += 1;
            }
        }
        if most > 0.0035 {
            println!("  {} is off by up to {:.1} mm", c.name, most * 1000.0);
        }
        worst = worst.max(most);
    }
    println!("read back: off by {:.2} mm at most, {:.2} mm rms, over {} frames; rows {} (low {})", worst * 1000.0, (sum / num as f64).sqrt() * 1000.0, clips.iter().map(|c| c.loc.len()).sum::<usize>(),
        st.clips.iter().map(|c| c.rows).sum::<u32>(), st.clips.iter().map(|c| c.low).sum::<u32>());
    std::fs::write(&a[2], &p.file).unwrap();
}
