// Feet and hips of the idle clip: baked (A * head + t) against this crate's local turns and forward kinematics.
use accra_phys::anim::{Anim, BonePose, Local, NB};
fn half(h: u16) -> f32 {
    let s = ((h >> 15) & 1) as u32; let e = ((h >> 10) & 0x1f) as i32; let m = (h & 0x3ff) as u32;
    let bits = if e == 0 { if m == 0 { s << 31 } else { let mut e2 = -1i32; let mut m2 = m; while m2 & 0x400 == 0 { m2 <<= 1; e2 -= 1; } (s << 31) | (((e2 + 1 + 127 - 15) as u32) << 23) | ((m2 & 0x3ff) << 13) } } else if e == 31 { (s << 31) | 0x7f80_0000 | (m << 13) } else { (s << 31) | (((e - 15 + 127) as u32) << 23) | (m << 13) };
    f32::from_bits(bits)
}
fn main() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let meta: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}people.json")).unwrap()).unwrap();
    let bin = std::fs::read(format!("{root}people.bin")).unwrap();
    let frames = meta["frames"].as_u64().unwrap() as usize;
    let sk = meta["skeletons"].as_u64().unwrap() as usize;
    let w = NB * 3 + NB * (sk - 1);
    let off = meta["anim"].as_u64().unwrap() as usize;
    let halves: Vec<u16> = bin[off..off + frames * w * 8].chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let heads: Vec<f32> = meta["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap() as f32).collect::<Vec<_>>()).collect();
    let cj = meta["clips"].as_array().unwrap();
    let clips: Vec<f32> = cj.iter().flat_map(|c| [c["row"].as_f64().unwrap() as f32, c["len"].as_f64().unwrap() as f32, c["stride"].as_f64().unwrap() as f32]).collect();
    let anim = Anim::new(&halves, frames, sk, &heads, &clips);
    for name in ["idle", "idleShift", "idleHip", "idlePockets", "idleCrossed", "talk", "listen"] {
        let c = cj.iter().position(|c| c["name"] == name).unwrap();
        let len = cj[c]["len"].as_u64().unwrap() as usize;
        let (mut lmin, mut lmax, mut ymax) = (f32::MAX, f32::MIN, 0.0f32);
        let (mut hmin, mut hmax) = (f32::MAX, f32::MIN);
        for fi in 0..len {
            let mut l = Local::default(); anim.sample(c, fi as f32 / len as f32, &mut l);
            let mut p = BonePose::default(); anim.fk(&l, 0, &mut p);
            for b in [13usize, 16] { lmin = lmin.min(p.pos[b].x - if b == 13 { 0.1 } else { -0.1 }); lmax = lmax.max(p.pos[b].x - if b == 13 { 0.1 } else { -0.1 }); ymax = ymax.max(p.pos[b].y); }
            hmin = hmin.min(p.pos[0].x); hmax = hmax.max(p.pos[0].x);
        }
        println!("{name:12} {len:4} frames: feet slide {:.3} m sideways, highest ankle {:.3} m, hips sway {:.3} m", lmax - lmin, ymax, hmax - hmin);
    }
}
