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
use clips::{ClipSet, FPS};
use pose::{moved, pose_matrices, Controls, TurnCache, FOOT_L, FOOT_R, NB};

fn main() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/");
    let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}clips.json")).unwrap()).unwrap();
    let st = accra_clips::Store::read(&std::fs::read(format!("{root}clips.bin")).unwrap()).unwrap();
    let list = j["clips"].as_array().unwrap().clone();
    assert_eq!((list.len(), accra_clips::store::NB), (st.clips.len(), NB));
    // every frame of every clip as the rig's matrices (the store's own turns: accra-clips)
    let (h, mut l, mut all, mut info) = (st.heads[0], accra_clips::Local::default(), Vec::new(), Vec::new());
    for c in &st.clips {
        info.extend([(all.len() / (NB * 12)) as f64, c.len as f64, c.stride as f64, c.loops() as u32 as f64]);
        for f in 0..c.len {
            st.row(c, f, c.len, &mut l);
            let (mut q, mut p) = ([[0.0f32; 4]; NB], [[0.0f32; 3]; NB]);
            accra_clips::store::fk(&l, &h, &h, &mut q, &mut p);
            for b in 0..NB {
                let m = accra_clips::math::mat(q[b]);
                let t = accra_clips::math::sub(p[b], accra_clips::math::mv(&m, h[b]));
                for r in 0..3 {
                    all.extend([m[r][0], m[r][1], m[r][2], t[r]]);
                }
            }
        }
    }
    let rest: Vec<f64> = h.iter().flatten().map(|x| *x as f64).collect();
    let mut set = ClipSet::new(&info, all, &rest);
    let mut out = String::from("//! Written by examples/bake.rs from the people's clips (public/data/v1/npc/clips.bin): not by hand.\nuse super::{Clip, Fall};\n\npub const CLIPS: &[Clip] = &[\n");
    let (ctl, mut cache) = (Controls { list: vec![] }, TurnCache::new());
    let mut n = 0;
    for (c, cj) in list.iter().enumerate() {
        set.ensure(c);
        let k = set.clips[c];
        out += &format!("    // {}\n    Clip {{ len: {}, falls: &[", cj["name"].as_str().unwrap(), k.len);
        let mut falls: Vec<(f64, u8, f64, f64, f64, f64)> = Vec::new();
        // (those who sit have their legs from the seat: accra-clips seat.rs)
        let sits = st.clips[c].flags & accra_clips::store::F_SEATED != 0;
        for q in set.contacts[c].clone().unwrap().into_iter().filter(|_| !sits) {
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
