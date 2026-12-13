//! What a person holds in a crowd's body worker, part by part (Adam at scale, 13 Dec 2026): a Human loaded as the
//! worker loads it (pack, rig, face, expressions, levels), a DNA set and baked for the street, posed once, then each
//! of its parts cloned in turn and the bytes the clone took counted.
//!   cargo run --release --example mem_parts [-- dna.json]

#[path = "../tests/common/mod.rs"]
mod common;

use std::alloc::{GlobalAlloc, Layout, System};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};

struct Counting;
static TAKEN: AtomicUsize = AtomicUsize::new(0);
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 { TAKEN.fetch_add(l.size(), Relaxed); unsafe { System.alloc(l) } }
    unsafe fn dealloc(&self, p: *mut u8, l: Layout) { unsafe { System.dealloc(p, l) } }
    unsafe fn realloc(&self, p: *mut u8, l: Layout, n: usize) -> *mut u8 { TAKEN.fetch_add(n.saturating_sub(l.size()), Relaxed); unsafe { System.realloc(p, l, n) } }
}
#[global_allocator]
static A: Counting = Counting;

fn main() {
    let text = |f: &str| String::from_utf8(common::read(f)).unwrap();
    let mut h = common::human();
    h.load_rig(&text("rig.json"), &common::read("rig-joints.htgt"), &common::read("rig-weights.bin")).expect("rig");
    h.load_face(&text("face.json"), &common::read("face-parts.bin"), &common::read("face-parts.htgt")).expect("face");
    h.load_expressions(&text("expressions.json"), &common::read("expressions.htgt")).expect("expressions");
    h.load_levels(&common::read("levels.bin")).expect("levels");
    let dna = std::env::args().nth(1).map(|f| std::fs::read_to_string(f).unwrap());
    if let Some(d) = dna { let r = h.set_dna(&d); assert!(r.contains("\"ok\":true"), "{r}"); }
    h.bake_street().expect("bake_street");
    let _ = h.prepare_pose();
    let mut k = 0;
    let mut rows = Vec::new();
    loop {
        let before = TAKEN.load(Relaxed);
        let Some(name) = h.clone_part(k) else { break };
        rows.push((name, TAKEN.load(Relaxed) - before));
        k += 1;
    }
    rows.sort_by(|a, b| b.1.cmp(&a.1));
    for (n, b) in rows { println!("{:>9.2} MB  {}", b as f64 / 1048576.0, n); }
}
