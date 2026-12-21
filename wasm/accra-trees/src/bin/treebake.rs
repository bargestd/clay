//! Bakes the game's trees (Kobina, 11 Dec 2026: "now let's get them in the game. I want to see the tree as I see them
//! in the playground. all eden trees as well as the ones from ez tree"): every kind at every size grown by Eden Tree
//! (eden.rs) from the plant playground's presets, and the palms (palm.rs), meshed at every level; the twig atlas of
//! their photo cells and the strip of their scanned barks; for tools/veg/treebake.mjs to pack into public/veg/eden.bin.
//!   cargo run --release --bin treebake -- <out dir> <in dir>
//! <in dir> (tools/veg/treebake.mjs writes it):
//!   blocks.txt   a line an atlas block (2 by 2 cells, paint.rs atlas), in order:
//!                  `<i> painted <species> <6 floats>`   the species' painted cells (the palms' fronds), turned into colour
//!                                                       as the leaf shader turned their codes until 11 Dec 2026: between the
//!                                                       two linear greens given (sunlit, shaded), so the palms look as they did
//!                  `<i> photo <name> <flower> <group>`  the cells cells/<name>_<t0|t1|clump>_<col|nrm>.rgba (gametwigs.py),
//!                                                       and cells/<name>_flower_* in the cell under the second twig where
//!                                                       <flower> is 1; the blocks of one <group> (>= 0) share their
//!                                                       outlines, the union of their cells', so one geometry wears any of
//!                                                       them (the colour looks: the shader moves the uv to its block)
//!                  `<i> kit <name>`, then `<i+1> kitpart`   a palm's kit (tools/veg/kits/palmkit.py), its picture over
//!                                                       these blocks side by side (a `kitpart` for each 512 px of it
//!                                                       past the first): kits/<name>/block_<col|nrm>.rgba, its regions
//!                                                       in kits/<name>/kit.txt
//!                  `<i> none`                           left empty (tools/veg/kits/palmsplice.mjs: only the palms baked)
//!   barks.txt    a bark layer a line, in order: bark/<name>_<col|nrm>.rgba (512 px), or `painted <k>`: paint.rs's
//!                painted bark k, or `kit <name>`: kits/<name>/bark_<col|nrm>.rgba (a palm's, from its model), or
//!                `kit <name> <bark>`: kits/<name>/<bark>_<col|nrm>.rgba (its second bark, the coconut's bark2)
//!   models.txt   a geometry a line, in order:
//!                  `<key> <block> <donor> <height m> <share> eden <71 options>`   grown by Eden Tree; <donor> the
//!                                                       species (species.rs) whose seed and fruit it takes; <share> the
//!                                                       stem's share of a twig card (gametwigs.py)
//!                  `<key> <block> <donor> 0 0 palm`     the palm <donor>, as palm.rs grows it, dressed in the kit at
//!                                                       <block>
use accra_trees::eden;

use accra_trees::pack::{concat, Container};
use accra_trees::paint::{atlas, barks, octagon, polygon_area, Cell, ATLAS_H, ATLAS_W, BARK, CELL};
use accra_trees::palm;
use accra_trees::species::{all, Arch, Twig};
use std::collections::HashMap;
use std::time::Instant;

enum Block { Painted(usize, [f32; 6]), Photo { name: String, flower: bool, group: i32 }, Kit(String), KitPart, None }

fn main() {
    // (`treebake --heights <file>`: each line's 71 options grown to their skeleton, its height printed, as the playground
    // measures a preset: plants.ts heightOf, web.rs grow_ez bounds)
    if std::env::args().nth(1).as_deref() == Some("--heights") {
        let f = std::env::args().nth(2).expect("treebake --heights <file>");
        for line in std::fs::read_to_string(f).unwrap().lines().filter(|l| !l.trim().is_empty()) {
            let o: Vec<f32> = line.split_whitespace().map(|x| x.parse().unwrap()).collect();
            println!("{}", accra_trees::ez::bounds(&accra_trees::ez::skeleton(&accra_trees::ez::Opts::new(&o)))[0]);
        }
        return;
    }
    let out = std::env::args().nth(1).unwrap_or_else(|| "out".into());
    let d = std::env::args().nth(2).expect("treebake <out dir> <in dir>");
    std::fs::create_dir_all(&out).unwrap();
    let t0 = Instant::now();
    let species = all();
    let read = |f: &str| std::fs::read_to_string(format!("{d}/{f}")).unwrap_or_else(|e| panic!("{d}/{f}: {e}"));
    let blocks: Vec<Block> = read("blocks.txt").lines().filter(|l| !l.trim().is_empty()).map(|l| {
        let w: Vec<&str> = l.split_whitespace().collect();
        match w[1] {
            "painted" => {
                let g: Vec<f32> = w[3..9].iter().map(|x| x.parse().unwrap()).collect();
                Block::Painted(w[2].parse().unwrap(), [g[0], g[1], g[2], g[3], g[4], g[5]])
            }
            "photo" => Block::Photo { name: w[2].into(), flower: w[3] == "1", group: w[4].parse().unwrap() },
            "kit" => Block::Kit(w[2].into()),
            "kitpart" => Block::KitPart,
            "none" => Block::None,
            k => panic!("blocks.txt: {k}?"),
        }
    }).collect();
    let kinds: Vec<Option<Twig>> = blocks.iter().map(|b| match b { Block::Painted(s, _) => Some(species[*s].twig), _ => None }).collect();
    let mut at = atlas(&kinds);
    let t_atlas = t0.elapsed().as_secs_f32();
    // ---- the painted blocks in colour: the codes (R brightness, G the sunlit-to-shaded mix, B the leaf's shade; G at
    // 0.97 and over the bare stem) as the old leaf shader read them, a vertex's own share of shade taken as its average
    let sm = |a: f32, b: f32, x: f32| { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) };
    let enc = |v: f32| (255.0 * v.clamp(0.0, 1.0).powf(1.0 / 2.2) + 0.5) as u8;
    for (bi, b) in blocks.iter().enumerate() {
        let Block::Painted(_, g) = b else { continue };
        let (bx, by) = ((bi % 8) * 2 * CELL, (bi / 8) * 2 * CELL);
        for y in by..by + 2 * CELL {
            let row = ATLAS_H - 1 - y;
            for x in bx..bx + 2 * CELL {
                let o = (row * ATLAS_W + x) * 4;
                let (r, gg, bb) = (at.col[o] as f32 / 255.0, at.col[o + 1] as f32 / 255.0, at.col[o + 2] as f32 / 255.0);
                let stem = gg >= 0.97;
                let c = if stem { [0.085, 0.06, 0.042] } else {
                    let k = sm(0.15, 0.85, gg * 0.8 + 0.095);
                    let l = (0.42 + 0.72 * r) * (0.62 + 0.38 * bb);
                    [(g[0] + (g[3] - g[0]) * k) * l, (g[1] + (g[4] - g[1]) * k) * l, (g[2] + (g[5] - g[2]) * k) * l]
                };
                at.col[o] = enc(c[0]); at.col[o + 1] = enc(c[1]); at.col[o + 2] = enc(c[2]);
                // (the normal map's alpha: a byte a leaflet, 0 on the stem; the painted leaf's shade byte stands in)
                at.nrm[o + 3] = if stem { 0 } else { (128.0 + 127.0 * bb) as u8 };
            }
        }
    }

    // ---- the photo cells, written into their blocks; their coverage (canvas rows, bottom first) for the outlines
    let cell = |name: &str, part: &str, c: &Cell, col: &mut Vec<u8>, nrm: &mut Vec<u8>| -> Vec<[f32; 4]> {
        let pc = std::fs::read(format!("{d}/cells/{name}_{part}_col.rgba")).unwrap_or_else(|e| panic!("{name}_{part}: {e}"));
        let pn = std::fs::read(format!("{d}/cells/{name}_{part}_nrm.rgba")).unwrap();
        let (x0, y0) = ((c.u0 * ATLAS_W as f32).round() as usize, (c.v0 * ATLAS_H as f32).round() as usize);
        let mut canvas = vec![[0.0f32; 4]; CELL * CELL];
        for r in 0..CELL {
            // (the photo's top row is the leaf's tip: the cell's last canvas row; the atlas bytes run top row first)
            let row = ATLAS_H - y0 - CELL + r;
            let o = (row * ATLAS_W + x0) * 4;
            col[o..o + CELL * 4].copy_from_slice(&pc[r * CELL * 4..(r + 1) * CELL * 4]);
            nrm[o..o + CELL * 4].copy_from_slice(&pn[r * CELL * 4..(r + 1) * CELL * 4]);
            for x in 0..CELL { let p = &pc[(r * CELL + x) * 4..]; canvas[(CELL - 1 - r) * CELL + x] = [p[0] as f32 / 255.0, p[1] as f32 / 255.0, p[2] as f32 / 255.0, p[3] as f32 / 255.0]; }
        }
        canvas
    };
    let hull = |canvas: &[[f32; 4]]| {
        let pad = 1.5 / CELL as f32;
        octagon(canvas, CELL, 0, 0, CELL, CELL).map(|(x, y)| ((x + (x - 0.5).signum() * pad).clamp(0.0, 1.0), (y + (y - 0.5).signum() * pad).clamp(0.0, 1.0)))
    };
    let union = |a: &mut Vec<[f32; 4]>, b: &[[f32; 4]]| { for (p, q) in a.iter_mut().zip(b) { p[3] = p[3].max(q[3]); } };
    // (each photo block's three coverages: first twig, second, clump; a group's merged)
    let mut cover: HashMap<usize, [Vec<[f32; 4]>; 3]> = HashMap::new();
    for (bi, b) in blocks.iter().enumerate() {
        let Block::Photo { name, flower, .. } = b else { continue };
        let cs = &at.cells[bi];
        let (t0c, t1c, cc) = (cs.twigs[0], cs.twigs[1], cs.clump);
        let mut k0 = cell(name, "t0", &t0c, &mut at.col, &mut at.nrm);
        let mut k1 = cell(name, "t1", &t1c, &mut at.col, &mut at.nrm);
        if *flower {
            // (the flowering twig: the cell above the second twig in uv, wasm paint.rs atlas `_flower`; both twigs' outlines
            // then cover it, as the shader moves a share of either onto it)
            let fc = Cell { v0: t1c.v0 + CELL as f32 / ATLAS_H as f32, ..t1c };
            let kf = cell(name, "flower", &fc, &mut at.col, &mut at.nrm);
            union(&mut k0, &kf);
            union(&mut k1, &kf);
        }
        let kc = cell(name, "clump", &cc, &mut at.col, &mut at.nrm);
        cover.insert(bi, [k0, k1, kc]);
    }
    let mut groups: HashMap<i32, [Vec<[f32; 4]>; 3]> = HashMap::new();
    for (bi, b) in blocks.iter().enumerate() {
        if let Block::Photo { group, .. } = b {
            if *group < 0 { continue; }
            let c = &cover[&bi];
            match groups.get_mut(group) {
                Some(g) => for k in 0..3 { union(&mut g[k], &c[k]); },
                None => { groups.insert(*group, c.clone()); }
            }
        }
    }
    for (bi, b) in blocks.iter().enumerate() {
        let Block::Photo { group, .. } = b else { continue };
        let c = if *group >= 0 { &groups[group] } else { &cover[&bi] };
        let cs = &mut at.cells[bi];
        cs.twigs[0].hull = hull(&c[0]);
        cs.twigs[1].hull = hull(&c[1]);
        cs.clump.hull = hull(&c[2]);
    }

    // ---- the palms' kits: each one's picture over its blocks (two or more side by side in a row), its regions in the
    // atlas
    let mut kits: HashMap<usize, palm::Kit> = HashMap::new();
    for (bi, b) in blocks.iter().enumerate() {
        let Block::Kit(name) = b else { continue };
        let parts = 1 + blocks[bi + 1..].iter().take_while(|b| matches!(b, Block::KitPart)).count();
        assert!(parts >= 2 && bi % 8 + parts <= 8, "kit {name}: two blocks or more side by side, in one row");
        let (bx, by) = ((bi % 8) * 2 * CELL, (bi / 8) * 2 * CELL);
        let (kw, kh) = (parts * 2 * CELL, 2 * CELL);
        let kc = std::fs::read(format!("{d}/kits/{name}/block_col.rgba")).unwrap_or_else(|e| panic!("kit {name}: {e} (tools/veg/kits/palmkit.py)"));
        let kn = std::fs::read(format!("{d}/kits/{name}/block_nrm.rgba")).unwrap();
        assert!(kc.len() == kw * kh * 4 && kn.len() == kw * kh * 4, "kit {name}: a {kw} x {kh} picture");
        for r in 0..kh {
            // (the picture's top row first, as the atlas's bytes run)
            let o = ((ATLAS_H - by - kh + r) * ATLAS_W + bx) * 4;
            at.col[o..o + kw * 4].copy_from_slice(&kc[r * kw * 4..(r + 1) * kw * 4]);
            at.nrm[o..o + kw * 4].copy_from_slice(&kn[r * kw * 4..(r + 1) * kw * 4]);
        }
        kits.insert(bi, palm::Kit::parse(&read(&format!("kits/{name}/kit.txt")), bx, by, ATLAS_W, ATLAS_H));
    }

    // ---- the barks: the scans, a layer each, and the palms' painted ones
    let (mut bc, mut bn) = (Vec::new(), Vec::new());
    let n = BARK * BARK * 4;
    let painted = barks();
    for name in read("barks.txt").lines().map(str::trim).filter(|l| !l.is_empty()) {
        if let Some(k) = name.strip_prefix("kit ") {
            let (k, file) = k.split_once(' ').map(|(k, f)| (k, f.trim())).unwrap_or((k, "bark"));
            let (c, m) = (std::fs::read(format!("{d}/kits/{k}/{file}_col.rgba")).unwrap(), std::fs::read(format!("{d}/kits/{k}/{file}_nrm.rgba")).unwrap());
            assert!(c.len() == n && m.len() == n, "kit {k}'s {file}: a {BARK} px layer");
            bc.extend_from_slice(&c);
            bn.extend_from_slice(&m);
            continue;
        }
        if let Some(k) = name.strip_prefix("painted ") {
            let k: usize = k.trim().parse().unwrap();
            bc.extend_from_slice(&painted.0[k * n..(k + 1) * n]);
            bn.extend_from_slice(&painted.1[k * n..(k + 1) * n]);
            continue;
        }
        let (c, m) = (std::fs::read(format!("{d}/bark/{name}_col.rgba")).unwrap(), std::fs::read(format!("{d}/bark/{name}_nrm.rgba")).unwrap());
        assert!(c.len() == n && m.len() == n, "bark {name}: a {BARK} px layer");
        bc.extend_from_slice(&c);
        bn.extend_from_slice(&m);
    }

    // ---- the models
    let mut c = Container::new();
    let mut meta = Vec::new();
    let mut report = Vec::new();
    // (each part of every geometry, merged after: canopy, crownMid, crownFar, trunkMid, trunkFar; the near trunk, which
    // the game does not draw, is left out)
    let mut parts: [Vec<accra_trees::mesh::Mesh>; 5] = Default::default();
    for line in read("models.txt").lines().filter(|l| !l.trim().is_empty()) {
        let w: Vec<&str> = line.split_whitespace().collect();
        let key = w[0];
        let (bi, donor, height, share) = (w[1].parse::<usize>().unwrap(), w[2].parse::<usize>().unwrap(), w[3].parse::<f32>().unwrap(), w[4].parse::<f32>().unwrap());
        let sp = species[donor];
        let cells = &at.cells[bi];
        let ts = Instant::now();
        let (limbs, trunk_h, near, mid, far, tn, tm, tf, note) = if w[5] == "eden" {
            let o: Vec<f32> = w[6..].iter().map(|x| x.parse().unwrap()).collect();
            let b = eden::bake(&o, height, share, &sp, cells);
            let note = format!(" eden: its {:.1} high, x {:.3}", b.eden_h, b.scale);
            (b.limbs, b.trunk_h, b.near, b.mid, b.far, b.tn, b.tm, b.tf, note)
        } else {
            assert!(sp.arch == Arch::Palm, "{key}: only a palm is grown the old way");
            let _ = cells;
            let kit = kits.get(&bi).unwrap_or_else(|| panic!("{key}: block {bi} holds no kit"));
            // (its options after `palm` on its line: the playground's palm preset, tools/veg/palmopts.ts; none, the palm as
            // it was grown before it had options)
            let o: Vec<f32> = w[6..].iter().map(|x| x.parse().unwrap()).collect();
            let po = if o.is_empty() { palm::PalmOpts::of(&sp) } else { palm::PalmOpts::new(&o, &sp) };
            let pl = palm::grow_with(&po, kit);
            let (near, mid, far, shade) = palm::crowns(&pl, kit);
            // (its stem and roots at three levels: palm.rs `trunks`, which the playground grows with too)
            let (tn, tm, tf) = palm::trunks(&pl, kit, &shade);
            (pl.stem.limbs, po.sp.trunk_h, near, mid, far, tn, tm, tf, String::new())
        };

        // the crown's ellipsoid and the height, from the near cards
        let mut lo = accra_trees::math::v3(1e9, 1e9, 1e9);
        let mut hi = accra_trees::math::v3(-1e9, -1e9, -1e9);
        for p in &near.pos { lo = lo.min(*p); hi = hi.max(*p); }
        let top = hi.y.max(tn.pos.iter().map(|p| p.y).fold(0.0, f32::max));
        let r3 = |v: f32| (v * 1000.0).round() / 1000.0;
        let part = |m: &accra_trees::mesh::Mesh| format!("{{\"verts\":{},\"tris\":{},\"cards\":{}}}", m.pos.len(), m.idx.len() / 3, m.cards);
        meta.push(format!(
            "{{\"name\":\"{key}\",\"common\":\"{}\",\"leafCrown\":true,\"ours\":true,\"limbs\":{},\"height\":{},\"trunk\":{},\"crown\":{{\"centre\":[{},{},{}],\"radii\":[{},{},{}]}},\"parts\":{{\"canopy\":{},\"crownMid\":{},\"crownFar\":{},\"trunkNear\":{},\"trunkMid\":{},\"trunkFar\":{}}}}}",
            sp.common, limbs, r3(top), r3(trunk_h),
            r3((lo.x + hi.x) / 2.0), r3((lo.y + hi.y) / 2.0), r3((lo.z + hi.z) / 2.0), r3((hi.x - lo.x) / 2.0), r3((hi.y - lo.y) / 2.0), r3((hi.z - lo.z) / 2.0),
            part(&near), part(&mid), part(&far), part(&tn), part(&tm), part(&tf)));
        report.push(format!(
            "  {:<22} cards {:>4} ({:>5} tris) mid {:>5} far {:>5} | bark {:>5} / {:>4} / {:>3} tris | h {:.1} crown r {:.1} x {:.1} | {:.0} ms{}",
            key, near.cards, near.idx.len() / 3, mid.idx.len() / 3, far.idx.len() / 3,
            tn.idx.len() / 3, tm.idx.len() / 3, tf.idx.len() / 3, top, (hi.x - lo.x) / 2.0, (hi.y - lo.y) / 2.0, ts.elapsed().as_secs_f32() * 1000.0, note));
        for (k, m) in [near, mid, far, tm, tf].into_iter().enumerate() { parts[k].push(m); }
    }
    // ---- each part merged: one buffer of every geometry's, a geometry's range of indices in `ranges` (first, count)
    let mut ranges = Vec::new();
    for (k, name) in ["canopy", "crownMid", "crownFar", "trunkMid", "trunkFar"].iter().enumerate() {
        let (m, r) = concat(&parts[k]);
        if k < 3 { c.cards(name, &m); } else { c.tube(name, &m); }
        ranges.push(format!("\"{name}\":[{}]", r.iter().map(|x| format!("{},{}", x[0], x[1])).collect::<Vec<_>>().join(",")));
    }
    let m = format!("\"kind\":\"vegtrees\",\"version\":3,\"unit\":1024,\"source\":\"wasm/accra-trees\",\"species\":[{}],\"ranges\":{{{}}}", meta.join(","), ranges.join(","));
    std::fs::write(format!("{out}/trees.acr"), c.bytes(&m)).unwrap();
    std::fs::write(format!("{out}/twigs_col.rgba"), &at.col).unwrap();
    std::fs::write(format!("{out}/twigs_nrm.rgba"), &at.nrm).unwrap();
    std::fs::write(format!("{out}/bark_col.rgba"), &bc).unwrap();
    std::fs::write(format!("{out}/bark_nrm.rgba"), &bn).unwrap();
    std::fs::write(format!("{out}/sizes.json"), format!("{{\"atlas\":[{ATLAS_W},{ATLAS_H}],\"bark\":[{BARK},{}]}}", bc.len() / (BARK * 4))).unwrap();
    println!("treebake: atlas {:.2} s, all {:.2} s", t_atlas, t0.elapsed().as_secs_f32());
    for (bi, b) in blocks.iter().enumerate() {
        if let Block::Photo { name, .. } = b {
            let s = &at.cells[bi];
            println!("  {name} twig outline {:.0}% and {:.0}% of the square, clump {:.0}%",
                polygon_area(&s.twigs[0].hull) * 100.0, polygon_area(&s.twigs[1].hull) * 100.0, polygon_area(&s.clump.hull) * 100.0);
        }
    }
    for r in report { println!("{r}"); }
}
