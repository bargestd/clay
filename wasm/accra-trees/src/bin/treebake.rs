//! Bakes every species: grows it, meshes it at every level, paints the twig atlas and the barks, and writes them for
//! tools/veg/treebake.mjs to pack beside the palms into public/veg/models.bin.
//!   cargo run --release --bin treebake -- <out dir>
use accra_trees::branch::grow;
use accra_trees::grow::prune;
use accra_trees::math::Rng;
use accra_trees::mesh::{card_sites, clumps, fruits, tubes, twig_cards, Lod, Shade};
use accra_trees::pack::Container;
use accra_trees::paint::{atlas, barks, polygon_area, ATLAS_H, ATLAS_W, BARK, BARK_KINDS};
use accra_trees::species::{all, Arch};
use accra_trees::palm;
use std::time::Instant;

fn sides_near(r: f32) -> usize { if r > 0.25 { 12 } else if r > 0.12 { 9 } else if r > 0.06 { 7 } else if r > 0.03 { 5 } else { 4 } }
fn sides_mid(r: f32) -> usize { if r > 0.2 { 8 } else if r > 0.08 { 6 } else if r > 0.04 { 5 } else { 4 } }
fn sides_xfar(r: f32) -> usize { if r > 0.15 { 5 } else { 4 } }

fn main() {
    let out = std::env::args().nth(1).unwrap_or_else(|| "out".into());
    std::fs::create_dir_all(&out).unwrap();
    let t0 = Instant::now();
    let species = all();
    let at = atlas(&species.iter().map(|s| s.twig).collect::<Vec<_>>());
    let t_atlas = t0.elapsed().as_secs_f32();
    let (bc, bn) = barks();
    let t_bark = t0.elapsed().as_secs_f32() - t_atlas;
    let mut c = Container::new();
    let mut meta = Vec::new();
    let mut report = Vec::new();
    for (si, sp) in species.iter().enumerate() {
        let ts = Instant::now();
        let cells = &at.cells[si];
        let tile = 1.1;
        // (a palm: its stem and its crown of fronds, palm.rs)
        let (tree, near, mid, far, tn, tm, tf) = if sp.arch == Arch::Palm {
            let pl = palm::grow(sp);
            let (near, mid, far, shade) = palm::crowns(&pl, sp, cells);
            let tn = tubes(&pl.stem, sp, &Lod { min_r: 0.0, stride: 1, sides: |_| 14, tile }, &shade);
            let tm = tubes(&pl.stem, sp, &Lod { min_r: 0.0, stride: 3, sides: |_| 8, tile }, &shade);
            let tf = tubes(&pl.stem, sp, &Lod { min_r: 0.0, stride: 9, sides: |_| 5, tile }, &shade);
            (pl.stem, near, mid, far, tn, tm, tf)
        } else {
        let mut tree = grow(sp);
        let mut rng = Rng::new(sp.seed * 7 + 1);
        let sites = card_sites(&tree, sp, &mut rng);
        // (shoots left without a card are taken off: no bare twig sticks out past the leaves)
        let mut keep = vec![false; tree.nodes.len()];
        for &s in &sites { keep[s] = true; }
        let map = prune(&mut tree, &keep);
        let sites: Vec<usize> = sites.iter().map(|&s| map[s] as usize).collect();
        let tips: Vec<_> = sites.iter().map(|&i| tree.nodes[i].p).collect();
        let shade = Shade::new(&tips);
        let (mut near, cards) = twig_cards(&tree, sp, cells, &sites, &shade, &mut rng);
        fruits(&mut near, sp, cells, &cards, &mut rng);
        let mid = clumps(&tree, cells, &cards, (sp.cards / 12).max(18), &mut rng, sp.card * 0.9);
        let far = clumps(&tree, cells, &cards, 6, &mut rng, sp.card * 1.6);
        let tn = tubes(&tree, sp, &Lod { min_r: 0.012, stride: 1, sides: sides_near, tile }, &shade);
        let tm = tubes(&tree, sp, &Lod { min_r: 0.028, stride: 2, sides: sides_mid, tile }, &shade);
        let tf = tubes(&tree, sp, &Lod { min_r: 0.1, stride: 4, sides: sides_xfar, tile }, &shade);
        (tree, near, mid, far, tn, tm, tf)
        };
        let k = sp.key;
        c.cards(&format!("{k}_canopy"), &near);
        c.cards(&format!("{k}_crownMid"), &mid);
        c.cards(&format!("{k}_crownFar"), &far);
        c.tube(&format!("{k}_trunkNear"), &tn);
        c.tube(&format!("{k}_trunkMid"), &tm);
        c.tube(&format!("{k}_trunkFar"), &tf);
        // the crown's ellipsoid and the height, from the near cards
        let mut lo = accra_trees::math::v3(1e9, 1e9, 1e9);
        let mut hi = accra_trees::math::v3(-1e9, -1e9, -1e9);
        for p in &near.pos { lo = lo.min(*p); hi = hi.max(*p); }
        let height = hi.y.max(tn.pos.iter().map(|p| p.y).fold(0.0, f32::max));
        let r3 = |v: f32| (v * 1000.0).round() / 1000.0;
        let part = |m: &accra_trees::mesh::Mesh| format!("{{\"verts\":{},\"tris\":{},\"cards\":{}}}", m.pos.len(), m.idx.len() / 3, m.cards);
        meta.push(format!(
            "{{\"name\":\"{k}\",\"common\":\"{}\",\"leafCrown\":true,\"ours\":true,\"limbs\":{},\"height\":{},\"trunk\":{},\"crown\":{{\"centre\":[{},{},{}],\"radii\":[{},{},{}]}},\"parts\":{{\"canopy\":{},\"crownMid\":{},\"crownFar\":{},\"trunkNear\":{},\"trunkMid\":{},\"trunkFar\":{}}}}}",
            sp.common, tree.limbs, r3(height), r3(sp.trunk_h),
            r3((lo.x + hi.x) / 2.0), r3((lo.y + hi.y) / 2.0), r3((lo.z + hi.z) / 2.0), r3((hi.x - lo.x) / 2.0), r3((hi.y - lo.y) / 2.0), r3((hi.z - lo.z) / 2.0),
            part(&near), part(&mid), part(&far), part(&tn), part(&tm), part(&tf)));
        report.push(format!(
            "  {:<8} {:<10} {:>5} nodes {:>2} limbs | cards {:>3} ({:>4} tris) mid {:>3} far {:>2} | bark {:>5} / {:>4} / {:>3} tris | h {:.1} crown r {:.1} x {:.1} | {:.0} ms",
            k, sp.common, tree.nodes.len(), tree.limbs, near.cards, near.idx.len() / 3, mid.idx.len() / 3, far.idx.len() / 3,
            tn.idx.len() / 3, tm.idx.len() / 3, tf.idx.len() / 3, height, (hi.x - lo.x) / 2.0, (hi.y - lo.y) / 2.0, ts.elapsed().as_secs_f32() * 1000.0));
    }
    let m = format!("\"kind\":\"vegtrees\",\"version\":1,\"unit\":1024,\"source\":\"wasm/accra-trees\",\"species\":[{}]", meta.join(","));
    std::fs::write(format!("{out}/trees.acr"), c.bytes(&m)).unwrap();
    std::fs::write(format!("{out}/twigs_col.rgba"), &at.col).unwrap();
    std::fs::write(format!("{out}/twigs_nrm.rgba"), &at.nrm).unwrap();
    std::fs::write(format!("{out}/bark_col.rgba"), &bc).unwrap();
    std::fs::write(format!("{out}/bark_nrm.rgba"), &bn).unwrap();
    std::fs::write(format!("{out}/sizes.json"), format!("{{\"atlas\":[{ATLAS_W},{ATLAS_H}],\"bark\":[{BARK},{}]}}", BARK * BARK_KINDS)).unwrap();
    println!("treebake: atlas {:.2} s, barks {:.2} s, all {:.2} s", t_atlas, t_bark, t0.elapsed().as_secs_f32());
    for (si, s) in at.cells.iter().enumerate() {
        println!("  {} twig outline {:.0}% and {:.0}% of the square, clump {:.0}%", species[si].common,
            polygon_area(&s.twigs[0].hull) * 100.0, polygon_area(&s.twigs[1].hull) * 100.0, polygon_area(&s.clump.hull) * 100.0);
    }
    for r in report { println!("{r}"); }
}
