//! `cargo run --release --example spread -- <clips.bin>`: how far to the side and behind the arms of each seated motion go (look.rs `spread`)
use accra_clips::{look, store::*};
fn main() {
    let st = Store::read(&std::fs::read(std::env::args().nth(1).unwrap()).unwrap()).unwrap();
    println!("{} poses of the legs; rest joints 5..10 {:?}", st.poses.len(), &st.heads[0][5..11]);
    for (k, c) in st.clips.iter().enumerate().filter(|(_, c)| c.flags & F_SEATED != 0) {
        let s = look::spread(&st, c);
        println!("{k:2} side {:.2} behind {:.2} on {} legs {:b} {}", s[0], s[1], c.flags >> ON & 3, c.legs & 0x3F_FFFF, if c.flags & F_HANGS != 0 { "hangs" } else { "" });
    }
}
