//! What the street wears (ped.rs OUTFITS, Kobina's 31 Oct 2026 mix): a run over the real lane graph with the people
//! variants as High and Ultra have them (his four Sketchfab people, the man with every garment), counting outfits from
//! the people's looks, men and women apart, against the table's shares; then the same on Low's four.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example outfitcheck -- /tmp/traffic.raw [x y] [seconds]
use accra_sim::Sim;
use std::collections::BTreeMap;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(2080.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-5850.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(240.0);
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 4.0, 24.0, 2500.0, 400.0, 350.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 60];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else if k == 18 { 2.13 } else if k == 19 { 1.15 } else { 0.0 };
    }
    // (woman, walk clip, kind as src/npc/assets.ts packs it: VK_* and the garments from bit 10, closed shoe, stride, row)
    let high = [1.0, 1.0, (128 + 256 + 512) as f32, 0.0, 1.0, 0.0, 0.0, 0.0, (256 + 512 + 32 + 31 * 1024) as f32, 0.0, 1.0, 0.0,
        1.0, 1.0, (256 + 512 + 32) as f32, 0.0, 1.0, 0.0, 1.0, 1.0, (256 + 512 + 1 + 32 + 34 * 1024) as f32, 2.0, 1.0, 0.0];
    // Low: m_tee, f_dress built here; her beach clothes and his Sketchfab man
    let low = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 1.0, 1.0, (128 + 256) as f32, 0.0, 1.0, 0.0,
        0.0, 0.0, (256 + 32 + 31 * 1024) as f32, 0.0, 1.0, 0.0];
    for (name, variants) in [("High / Ultra", &high[..]), ("Low", &low[..])] {
        let mut sim = Sim::new(&data, &cfg, &models, &clips, variants, 12345);
        assert!(sim.ok(), "not a lane graph");
        sim.set_wardrobe(&[], -1.0, 0.3);
        unsafe {
            let n = sim.n_parking();
            std::slice::from_raw_parts_mut(sim.kz_ptr(), n).fill(0.0);
            let n = sim.n_wander();
            std::slice::from_raw_parts_mut(sim.wz_ptr(), n).fill(0.0);
            let n = sim.n_spots();
            std::slice::from_raw_parts_mut(sim.sz_ptr(), n).fill(0.0);
            let n = sim.n_bird_spots();
            std::slice::from_raw_parts_mut(sim.bz_ptr(), n).fill(0.0);
        }
        let mut seen = std::collections::HashSet::new();
        let mut count: BTreeMap<(bool, &str), u32> = BTreeMap::new();
        let (mut men, mut women) = (0u32, 0u32);
        for k in 0..(secs / 0.05) as usize {
            let t = k as f32 * 0.05;
            sim.step(0.05, t, cx + t * 6.0, cy, 80.0, 6.0, 0.0, 0.6, 0.6, -0.53, 0.55, 60.0, 0.0);
            let n = sim.profile_begin(4000);
            if n > 0 {
                for v in unsafe { std::slice::from_raw_parts_mut(sim.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
                sim.profile_commit();
            }
            if k % 20 != 0 { continue }
            for i in 0..sim.ped_hi() {
                let Some((v, look, look2)) = sim.ped_look(i) else { continue };
                let (look, look2) = (look as u32, look2 as u32);
                // (each person once: their slot and look)
                if !seen.insert((i, look, look2)) || (look2 >> 8) & 1 == 1 { continue }
                let female = variants[v as usize * 6] > 0.5;
                if variants[v as usize * 6 + 2] as u32 & 128 != 0 { *count.entry((true, "beach's own")).or_insert(0) += 1; women += 1; continue }
                let (g, len, fin) = ((look2 >> 10) & 63, (look2 >> 16) & 3, (look2 >> 20) & 3);
                let pat = ((look >> 17) & 7) | ((look2 >> 18) & 3) << 3;
                let african = matches!(pat, 7..=12);
                let kind = if !female {
                    if g & 16 != 0 { "suit" } else if g & 6 == 6 && g & 8 == 0 { "office shirt" } else if g & 10 == 10 { "kaftan" }
                    else if g & 13 == 13 { "beach shirt + shorts" } else if g & 8 != 0 && pat == 6 { "smock" } else if g & 8 != 0 { "print shirt" }
                    else if g & 1 != 0 { "tee + shorts" } else if g & 4 != 0 { "polo" } else if fin == 1 { "tee + jeans" } else { "tee + chinos" }
                } else if variants[v as usize * 6 + 2] as u32 & 1 != 0 {
                    if g & 32 != 0 { "kaba and slit" } else if african { "print dress" } else { "dress, or top + skirt" }
                } else if african { "print top" } else if fin == 1 { "top + jeans" } else { "top + trousers" };
                *count.entry((female, kind)).or_insert(0) += 1;
                *count.entry((female, ["  length 0", "  length 1", "  length 2", "  length 3"][len as usize])).or_insert(0) += (g & 40 != 0 || variants[v as usize * 6 + 2] as u32 & 1 != 0) as u32;
                if female { women += 1 } else { men += 1 }
            }
        }
        println!("{name}: {men} men, {women} women dressed");
        for ((female, kind), n) in &count {
            let of = if *female { women } else { men };
            println!("  {:6} {:24} {:5}  {:5.1} %", if *female { "woman" } else { "man" }, kind, n, 100.0 * *n as f32 / of.max(1) as f32);
        }
    }
}
