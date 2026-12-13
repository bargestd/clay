//! The binary DNA's dictionary of control names (dna.rs): a record key found here is written as a step through this
//! list, one byte for most; any other key is written as text. The list is `names.txt`, the pack's body controls and the
//! macro pseudo-controls (morph.rs: balance, breast size and firmness), sorted when it was made.
//!
//! **Append-only.** A binary DNA names a control by its place, so a listed name keeps its place for good: new names go
//! at the end (`cargo run --example dna_names -- --write`). The first `FROZEN` names are checked by hash, so a reorder
//! or an edit fails the tests; a decoder that meets a place past its own list (a DNA from a newer one) refuses it.

use std::sync::OnceLock;

static TEXT: &str = include_str!("names.txt");

/// the names fixed so far, and the hash of their text (prefix_hash); raise FROZEN when names are appended
pub const FROZEN: usize = 122;
pub const FROZEN_HASH: u32 = 2_069_176_819;

struct Table {
    names: Vec<&'static str>,
    /// (name, place), sorted by name
    sorted: Vec<(&'static str, usize)>,
}

fn table() -> &'static Table {
    static T: OnceLock<Table> = OnceLock::new();
    T.get_or_init(|| {
        let names: Vec<&str> = TEXT.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')).collect();
        let mut sorted: Vec<(&str, usize)> = names.iter().enumerate().map(|(i, n)| (*n, i)).collect();
        sorted.sort_unstable();
        Table { names, sorted }
    })
}

pub fn names() -> &'static [&'static str] {
    &table().names
}

/// a name's place in the list
pub fn place(name: &str) -> Option<usize> {
    let s = &table().sorted;
    s.binary_search_by(|(n, _)| (*n).cmp(name)).ok().map(|k| s[k].1)
}

/// the hash of the first n names, newline-joined (lowbias32 folded over the bytes)
pub fn prefix_hash(n: usize) -> u32 {
    let mut h = 0x9E37_79B9u32;
    for name in &names()[..n.min(names().len())] {
        for b in name.bytes().chain(std::iter::once(b'\n')) {
            h = crate::hash32(h ^ b as u32);
        }
    }
    h
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_dictionary_is_append_only_and_unique() {
        assert!(names().len() >= FROZEN);
        assert_eq!(prefix_hash(FROZEN), FROZEN_HASH, "names.txt's first {FROZEN} names changed: append new names, never edit or reorder");
        let mut seen = names().to_vec();
        seen.sort_unstable();
        seen.dedup();
        assert_eq!(seen.len(), names().len(), "a name is listed twice");
        for (i, n) in names().iter().enumerate() {
            assert_eq!(place(n), Some(i));
        }
        assert_eq!(place("no/such-control"), None);
    }
}
