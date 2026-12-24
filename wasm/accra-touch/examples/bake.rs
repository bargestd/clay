// The street's clips' footfalls, worked out once from the people's pack and written as a table (src/steps.rs): for each
// clip, when each foot comes to stand and where, from the body. The contacts are Adam's own (wasm/accra-rig clips.rs
// contacts_of, compiled in here as it is); a foot's place is its middle over the contact, the body's travel taken out.
// Again after the pack's clips change (a test in src/steps.rs says when):
//   cargo run --release --manifest-path wasm/accra-touch/Cargo.toml --example bake
#![allow(dead_code)]
#[path = "../../accra-rig/src/clips.rs"]
mod clips;
#[path = "../../accra-rig/src/ik.rs"]
mod ik;
/// (the browser's Math, which its own jsmath.rs calls, as the standard library's: a bit in the last place)
mod jsmath {
    pub const PI: f64 = std::f64::consts::PI;
    pub fn sin(x: f64) -> f64 { x.sin() }
    pub fn cos(x: f64) -> f64 { x.cos() }
    pub fn asin(x: f64) -> f64 { x.asin() }
    pub fn acos(x: f64) -> f64 { x.acos() }
    pub fn atan2(y: f64, x: f64) -> f64 { y.atan2(x) }
    pub fn max(a: f64, b: f64) -> f64 { a.max(b) }
    pub fn min(a: f64, b: f64) -> f64 { a.min(b) }
    pub fn max3(a: f64, b: f64, c: f64) -> f64 { a.max(b).max(c) }
    pub fn hypot(v: &[f64]) -> f64 { v.iter().map(|x| x * x).sum::<f64>().sqrt() }
    pub fn hypot2(a: f64, b: f64) -> f64 { hypot(&[a, b]) }
    pub fn hypot3(a: f64, b: f64, c: f64) -> f64 { hypot(&[a, b, c]) }
    pub fn round(x: f64) -> f64 { (x + 0.5).floor() }
}
#[path = "../../accra-rig/src/m3.rs"]
mod m3;
#[path = "../../accra-rig/src/pose.rs"]
mod pose;
use clips::{unscale, ClipSet, FPS};
use pose::{moved, pose_matrices, Controls, TurnCache, FOOT_L, FOOT_R, NB};

/// half to single
fn half(h: u16) -> f32 {
    let (s, e, m) = ((h >> 15) as u32, (h >> 10 & 31) as u32, (h & 1023) as u32);
    let v = if e == 0 { m as f32 / 16_777_216.0 } else if e == 31 { f32::NAN } else { f32::from_bits((e + 112) << 23 | m << 13) };
    if s == 1 { -v } else { v }
}

fn main() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}people.json")).unwrap()).unwrap();
    let u = |k: &str| j[k].as_u64().unwrap() as usize;
    let (nb, sk, frames, at) = (u("nb"), u("skeletons"), u("frames"), u("anim"));
    assert_eq!(nb, NB);
    let w = nb * 3 + nb * (sk - 1);
    let bin = std::fs::read(format!("{root}people.bin")).unwrap();
    let mut all = Vec::with_capacity(frames * NB * 12);
    for f in 0..frames {
        let o = at + f * w * 8;
        let mut m: Vec<f32> = bin[o..o + NB * 24].chunks_exact(2).map(|b| half(u16::from_le_bytes([b[0], b[1]]))).collect();
        unscale(&mut m);
        all.extend(m);
    }
    let rest: Vec<f64> = j["bones"].as_array().unwrap().iter().flat_map(|b| b["head"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap())).collect();
    let mut list = j["clips"].as_array().unwrap().clone();
    // the bars' motions after them, as src/npc/barClips.ts lays them (Quality.barLife 2): those there and back kept as half
    let bar: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}bar.json")).unwrap()).unwrap();
    let bb = std::fs::read(format!("{root}bar.bin")).unwrap();
    assert_eq!(bar["skeletons"].as_u64().unwrap() as usize, sk);
    for c in bar["clips"].as_array().unwrap() {
        let g = |k: &str| c[k].as_u64().unwrap() as usize;
        assert_eq!(all.len(), (frames + g("row")) * NB * 12);
        for f in 0..g("len") {
            let o = (g("at") + if f < g("keep") { f } else { g("len") - f }) * w * 8;
            let mut m: Vec<f32> = bb[o..o + NB * 24].chunks_exact(2).map(|b| half(u16::from_le_bytes([b[0], b[1]]))).collect();
            unscale(&mut m);
            all.extend(m);
        }
        let mut c = c.clone();
        c["row"] = (frames + g("row")).into();
        list.push(c);
    }
    // (one that is not played once is played round and round, whatever the pack calls it)
    let looped = |c: &serde_json::Value| !matches!(c["kind"].as_str(), Some("once" | "start" | "stop" | "turn"));
    let info: Vec<f64> = list.iter().flat_map(|c| [c["row"].as_f64().unwrap(), c["len"].as_f64().unwrap(), c["stride"].as_f64().unwrap(), looped(c) as u32 as f64]).collect();
    let mut set = ClipSet::new(&info, all, &rest);
    let mut out = String::from("//! Written by examples/bake.rs from the people's pack (public/data/v1/npc/people.json, .bin): not by hand.\nuse super::{Clip, Fall};\n\npub const CLIPS: &[Clip] = &[\n");
    let (ctl, mut cache) = (Controls { list: vec![] }, TurnCache::new());
    let mut n = 0;
    for (c, cj) in list.iter().enumerate() {
        set.ensure(c);
        let k = set.clips[c];
        out += &format!("    // {}\n    Clip {{ row: {}, len: {}, falls: &[", cj["name"].as_str().unwrap(), k.row, k.len);
        let mut falls: Vec<(f64, u8, f64, f64, f64, f64)> = Vec::new();
        for q in set.contacts[c].clone().unwrap() {
            // the ankle and the toes' way over the contact, in the body's frame where it begins
            let (mut x, mut z, mut tx, mut tz, mut m) = (0.0, 0.0, 0.0, 0.0, 0.0);
            for f in q.from as usize..=q.to as usize {
                let p = set.pose_at(c, f as f64 / FPS, k.looped);
                let mut a = [0.0f32; NB * 12];
                pose_matrices(&ctl, &set.rest, &p, &mut cache, &mut a);
                let b = if q.foot == 0 { FOOT_L } else { FOOT_R };
                let j = moved(&a, b, &set.rest.h0[b]);
                x += j[0];
                z += j[2] + k.stride * (f as f64 - q.from) / k.len as f64;
                tx += a[b * 12 + 2] as f64;
                tz += a[b * 12 + 10] as f64;
                m += 1.0;
            }
            falls.push((q.from, q.foot, q.to, x / m, z / m, tx.atan2(tz)));
        }
        falls.sort_by(|a, b| a.0.total_cmp(&b.0));
        for f in &falls {
            out += &format!("Fall {{ foot: {}, from: {:.1}, to: {:.1}, x: {:.4}, z: {:.4}, dir: {:.4} }}, ", f.1, f.0, f.2, f.3, f.4, f.5);
        }
        n += falls.len();
        println!("{:>12}: {} footfalls{}", cj["name"].as_str().unwrap(), falls.len(), falls.iter().map(|f| format!("  {} {:.0}-{:.0} ({:+.2}, {:+.2}) {:+.0}°", if f.1 == 0 { "L" } else { "R" }, f.0, f.2, f.3, f.4, f.5.to_degrees())).collect::<String>());
        out = out.trim_end().trim_end_matches(',').to_string() + "] },\n";
    }
    out += "];\n";
    std::fs::write(concat!(env!("CARGO_MANIFEST_DIR"), "/src/steps/table.rs"), &out).unwrap();
    println!("{n} footfalls of {} clips, {} bytes of table", list.len(), n * std::mem::size_of::<accra_touch::steps::Fall>());
}
