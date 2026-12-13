//! Prints the TypeScript module generated from the HumanDNA schema; `--write` writes it to src/human/dna.gen.ts.
//! `cargo test` fails while the file on disk and the schema differ.

fn main() {
    let ts = accra_human::schema::typescript();
    if std::env::args().any(|a| a == "--write") {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../src/human/dna.gen.ts");
        std::fs::write(path, &ts).expect("write src/human/dna.gen.ts");
        eprintln!("wrote {path} ({} bytes)", ts.len());
    } else {
        print!("{ts}");
    }
}
