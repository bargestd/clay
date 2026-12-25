//! A plan of each item as the survey walks it, for the eye (binary PPM, 0.2 m a pixel; north up):
//!   cargo run --release --bin plans -- <pipeline/cache/solids> <kind> <out folder> [id]...
//! White: outside every footprint. Pale: a footprint nobody gets into. Green: reached, open to the sky; blue: reached,
//! under a ceiling (dark blue low, light blue high); red: reached, inside a shell seen from its back; black: something
//! drawn between the knee and the head. Writes open-<kind>.tsv (the footprints walked in under a ceiling, 10 m2 and more)
//! and trod-<kind>.tsv (each footprint from the ground: the share of it walked over as drawn, m2), which `pick` reads.
use accra_solids::items::{inside, Items};
use accra_solids::reach::{Grid, Over};
use std::io::Write;

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let its = Items::read(std::path::Path::new(&a[0]), &a[1]);
    let out = std::path::PathBuf::from(&a[2]);
    std::fs::create_dir_all(&out).unwrap();
    let list: Vec<_> = its.list.iter().filter(|i| a.len() < 4 || a[3..].contains(&i.id)).collect();
    let next = std::sync::atomic::AtomicUsize::new(0);
    let (opens, trods) = (std::sync::Mutex::new(Vec::<String>::new()), std::sync::Mutex::new(Vec::<String>::new()));
    std::thread::scope(|s| {
        for _ in 0..4 {
            s.spawn(|| loop {
                let k = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                let Some(it) = list.get(k) else { break };
                let g = Grid::whole(&its, it);
                let at = g.walk(|i| g.border(i));
                // (a footprint walked all over under the open sky is no building as drawn: its share of columns, on stderr)
                let mut trod: std::collections::BTreeMap<&str, (f32, f32)> = Default::default();
                let mut px = Vec::with_capacity(g.nx * g.ny * 3);
                let mut sum: std::collections::BTreeMap<&str, (f32, f32, f32)> = Default::default();
                for j in (0..g.ny).rev() {
                    for i in 0..g.nx {
                        let c = j * g.nx + i;
                        let p = g.centre(c);
                        let f = it.feet.iter().find(|f| inside(f, p[0], p[1]));
                        let h = at[c].iter().copied().filter(|h| *h < 9.0).reduce(f32::min);
                        if let Some(f) = f { let t = trod.entry(f.id.as_str()).or_default(); t.0 += 1.0; if h.is_some_and(|h| h < 3.0 && g.over(c, h) != Over::Shell) { t.1 += 1.0; } }
                        let col = match (f, h) {
                            (_, None) if g.filled(c, 0.5, 1.7) => [30, 30, 30],
                            (None, None) => [255, 235, 200],
                            (None, Some(h)) => match g.over(c, h) { Over::Ceiling => [170, 200, 240], Over::Shell => [250, 190, 190], Over::Sky => [255, 255, 255] },
                            (Some(_), None) => [205, 200, 190],
                            (Some(f), Some(h)) => {
                                let s = sum.entry(f.id.as_str()).or_default();
                                match g.over(c, h) {
                                    Over::Ceiling => { s.0 += 0.04; let l = ((g.lid_at(c, h) - h) * 18.0).min(120.0) as u8; [20 + l / 2, 60 + l, 160 + l / 2] }
                                    Over::Shell => { s.1 += 0.04; [230, 60, 60] }
                                    Over::Sky => { s.2 += 0.04; [140, 210, 140] }
                                }
                            }
                        };
                        px.extend_from_slice(&col);
                    }
                }
                let mut w = std::fs::File::create(out.join(format!("{}.ppm", it.id.replace(['@', ',', '/'], "_")))).unwrap();
                write!(w, "P6\n{} {}\n255\n", g.nx, g.ny).unwrap();
                w.write_all(&px).unwrap();
                for f in it.feet.iter().filter(|f| f.base < 0.5) { if let Some(t) = trod.get(f.id.as_str()) { trods.lock().unwrap().push(format!("{}\t{}\t{:.3}\t{:.0}\n", it.id, f.id, t.1 / t.0, t.0 * 0.04)); } }
                let mut rows: Vec<_> = sum.into_iter().filter(|s| s.1 .0 >= 10.0).collect();
                rows.sort_by(|a, b| b.1 .0.total_cmp(&a.1 .0));
                for (id, s) in rows {
                    opens.lock().unwrap().push(format!("{}\t{}\t{}\tceiling {:.0}\tshell {:.0}\tsky {:.0}\n", it.id, it.name, id, s.0, s.1, s.2));
                }
            });
        }
    });
    // (only of all of them: some alone are for the eye)
    if a.len() < 4 {
        for (name, l) in [("open", opens), ("trod", trods)] {
            let mut l = l.into_inner().unwrap();
            l.sort();
            std::fs::write(std::path::Path::new(&a[0]).join(format!("{name}-{}.tsv", a[1])), l.concat()).unwrap();
        }
    }
}
