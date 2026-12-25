//! Which authored buildings somebody could walk into as they are drawn, though their footprint is solid:
//!   cargo run --release --bin survey -- <pipeline/cache/solids> [spec|landmark|fuel]...
//! A line each: how much of the floor under its footprints is reached (m2), how deep in from the footprint's edge (m),
//! how much of that is at the ground, and whether the footprint is a roof alone already (OSM's building=roof).
use accra_solids::items::{from_edge, inside, Items};
use accra_solids::reach::{Grid, Over, CELL};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let dir = std::path::PathBuf::from(&a[0]);
    let kinds: Vec<&str> = if a.len() > 1 { a[1..].iter().map(|s| s.as_str()).collect() } else { vec!["spec", "landmark", "fuel"] };
    let mut rows = Vec::new();
    for kind in kinds {
        let its = Items::read(&dir, kind);
        let (next, out) = (AtomicUsize::new(0), Mutex::new(Vec::new()));
        std::thread::scope(|s| {
            for _ in 0..4 {
                s.spawn(|| loop {
                    let k = next.fetch_add(1, Ordering::Relaxed);
                    let Some(it) = its.list.get(k) else { break };
                    // each footprint on its own: a landmark may have thirty, half of them somebody else's shed
                    for f in &it.feet {
                        let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
                        for p in &f.rings[0] {
                            b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])];
                        }
                        let b = [b[0] - 3.0, b[1] - 3.0, b[2] + 3.0, b[3] + 3.0];
                        let mut g = Grid::new(b);
                        // (a person gets no higher than a few storeys from the street: a tower's upper floors are left out)
                        for t in its.tris(it).filter(|t| t[2].min(t[5]).min(t[8]) < 30.0) {
                            g.add(t);
                        }
                        g.ground(0.0);
                        g.settle();
                        let edge = |i: usize| { let (x, y) = (i % g.nx, i / g.nx); x < 2 || y < 2 || x + 3 > g.nx || y + 3 > g.ny };
                        let at = g.walk(edge);
                        let (mut area, mut low, mut deep, mut under) = (0.0f32, 0.0f32, 0.0f32, 0.0f32);
                        let mut whole = 0.0f32;
                        let (mut roof, mut shell) = (0.0f32, 0.0f32);
                        for (i, hs) in at.iter().enumerate() {
                            let c = g.centre(i);
                            if !inside(f, c[0], c[1]) {
                                continue;
                            }
                            whole += CELL * CELL;
                            // (under the footprint's top: where its solid stands)
                            let Some(h) = hs.iter().copied().filter(|h| *h < (f.top - 1.0).min(9.0)).reduce(f32::min) else { continue };
                            area += CELL * CELL;
                            if h < 0.6 {
                                low += CELL * CELL;
                            }
                            match g.over(i, h) {
                                Over::Ceiling => {
                                    roof += CELL * CELL;
                                    deep = deep.max(from_edge(f, c[0], c[1]));
                                }
                                Over::Shell => shell += CELL * CELL,
                                Over::Sky => {}
                            }
                            under += h * CELL * CELL;
                        }
                        out.lock().unwrap().push((it.kind.clone(), it.id.clone(), it.name.clone(), f.id.clone(), it.at, f.kind, f.top, whole, area, low, deep, under / area.max(0.01), roof, shell));
                    }
                });
            }
        });
        rows.extend(out.into_inner().unwrap());
    }
    rows.sort_by(|a, b| b.12.total_cmp(&a.12));
    println!("kind\tid\tname\tfoot\teast\tnorth\ttype\ttop\tfootprint m2\treached m2\tat the ground m2\tdeep m\tmean height\tunder a ceiling m2\tin a shell m2");
    for r in rows {
        println!("{}\t{}\t{}\t{}\t{:.0}\t{:.0}\t{}\t{:.1}\t{:.0}\t{:.1}\t{:.1}\t{:.2}\t{:.2}\t{:.1}\t{:.1}", r.0, r.1, r.2, r.3, r.4[0], r.4[1], r.5, r.6, r.7, r.8, r.9, r.10, r.11, r.12, r.13);
    }
}
