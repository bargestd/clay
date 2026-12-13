//! HTGT: the sparse quantised morph-target bundle written by tools/human/htgt.py (the format is documented there).
//! Parsed in place from the bytes (no copy of the deltas), applied in a fixed order so a bake is bit-identical across
//! runs and machines.

use crate::hash32;

pub const MAGIC: &[u8; 4] = b"HTGT";
pub const VERSION: u16 = 1;
const HEADER: usize = 24;
const ROW: usize = 12;

#[derive(Debug, PartialEq)]
pub enum Error {
    Short,
    Magic,
    Version(u16),
    Bounds(usize),
    Order(usize),
}

/// one target inside a bundle: its moved vertices and their quantised deltas
#[derive(Clone, Copy)]
pub struct Target<'a> {
    pub scale: f32,
    idx: &'a [u8],
    q: &'a [u8],
    pub count: usize,
}

impl<'a> Target<'a> {
    /// the row of vertex `v`, if this target moves it (indices are sorted: a binary search)
    pub fn find(&self, v: usize) -> Option<usize> {
        let (mut lo, mut hi) = (0, self.count);
        while lo < hi {
            let mid = (lo + hi) / 2;
            match self.index(mid).cmp(&v) {
                std::cmp::Ordering::Less => lo = mid + 1,
                std::cmp::Ordering::Greater => hi = mid,
                std::cmp::Ordering::Equal => return Some(mid),
            }
        }
        None
    }
    #[inline]
    pub fn index(&self, k: usize) -> usize {
        u16::from_le_bytes([self.idx[2 * k], self.idx[2 * k + 1]]) as usize
    }
    #[inline]
    pub fn delta(&self, k: usize) -> [f32; 3] {
        let c = |j: usize| i16::from_le_bytes([self.q[6 * k + 2 * j], self.q[6 * k + 2 * j + 1]]) as f32 * self.scale;
        [c(0), c(1), c(2)]
    }
}

pub struct Bundle<'a> {
    pub base_count: u32,
    pub base_check: u32,
    pub targets: Vec<Target<'a>>,
}

fn u16_at(b: &[u8], p: usize) -> u16 {
    u16::from_le_bytes([b[p], b[p + 1]])
}
fn u32_at(b: &[u8], p: usize) -> u32 {
    u32::from_le_bytes([b[p], b[p + 1], b[p + 2], b[p + 3]])
}

pub fn parse(b: &[u8]) -> Result<Bundle<'_>, Error> {
    if b.len() < HEADER {
        return Err(Error::Short);
    }
    if &b[0..4] != MAGIC {
        return Err(Error::Magic);
    }
    let ver = u16_at(b, 4);
    if ver != VERSION {
        return Err(Error::Version(ver));
    }
    let base_count = u32_at(b, 8);
    let base_check = u32_at(b, 12);
    let n_t = u32_at(b, 16) as usize;
    let data = u32_at(b, 20) as usize;
    if HEADER + ROW * n_t > b.len() || data > b.len() {
        return Err(Error::Bounds(0));
    }
    let mut targets = Vec::with_capacity(n_t);
    for t in 0..n_t {
        let r = HEADER + ROW * t;
        let n = u32_at(b, r) as usize;
        let scale = f32::from_bits(u32_at(b, r + 4));
        let p = data + u32_at(b, r + 8) as usize;
        let qi = p + 2 * n + ((4 - (2 * n) % 4) % 4);
        let end = qi + 6 * n;
        if end > b.len() {
            return Err(Error::Bounds(t));
        }
        let tg = Target { scale, idx: &b[p..p + 2 * n], q: &b[qi..end], count: n };
        for k in 1..n {
            if tg.index(k) <= tg.index(k - 1) {
                return Err(Error::Order(t));
            }
        }
        if n > 0 && tg.index(n - 1) >= base_count as usize {
            return Err(Error::Bounds(t));
        }
        targets.push(tg);
    }
    Ok(Bundle { base_count, base_check, targets })
}

/// an owned bundle: its bytes, checked once by `parse`, and each target's place in them (so a pack can hold its
/// bundles without borrowing from itself). The bytes may be a part of a larger buffer (`part`: the pack's bundles end
/// to end, as they came, kept once rather than copied out bundle by bundle; Adam, 13 Dec 2026)
#[derive(Clone)]
pub struct Store {
    bytes: std::sync::Arc<Vec<u8>>,
    pub base_count: u32,
    pub base_check: u32,
    rows: Vec<(usize, f32, usize, usize)>,
}

impl Store {
    pub fn new(bytes: Vec<u8>) -> Result<Store, Error> {
        let n = bytes.len();
        Store::part(&std::sync::Arc::new(bytes), 0, n)
    }
    /// the bundle at `whole[a..b]`, the buffer shared
    pub fn part(whole: &std::sync::Arc<Vec<u8>>, a: usize, b: usize) -> Result<Store, Error> {
        let start = whole.as_ptr() as usize;
        let p = parse(&whole[a..b])?;
        let rows = p
            .targets
            .iter()
            .map(|t| (t.count, t.scale, t.idx.as_ptr() as usize - start, t.q.as_ptr() as usize - start))
            .collect();
        let (base_count, base_check) = (p.base_count, p.base_check);
        Ok(Store { bytes: whole.clone(), base_count, base_check, rows })
    }
    pub fn len(&self) -> usize {
        self.rows.len()
    }
    pub fn is_empty(&self) -> bool {
        self.rows.is_empty()
    }
    #[inline]
    pub fn target(&self, t: usize) -> Target<'_> {
        let (n, scale, i, q) = self.rows[t];
        Target { scale, idx: &self.bytes[i..i + 2 * n], q: &self.bytes[q..q + 6 * n], count: n }
    }
}

/// pos += Σ w[t] · delta[t], targets in bundle order, vertices in index order: one fixed order of float adds
pub fn apply(bundle: &Bundle, weights: &[f32], pos: &mut [f32]) {
    for (t, tg) in bundle.targets.iter().enumerate() {
        let w = weights.get(t).copied().unwrap_or(0.0);
        if w == 0.0 {
            continue;
        }
        for k in 0..tg.count {
            let v = tg.index(k);
            let d = tg.delta(k);
            pos[3 * v] += w * d[0];
            pos[3 * v + 1] += w * d[1];
            pos[3 * v + 2] += w * d[2];
        }
    }
}

/// the base checksum the bundles carry: hash32 folded over the f32 bits of the base positions (tools/human/htgt.py)
pub fn base_check(pos: &[f32]) -> u32 {
    let mut h: u32 = 0x9E37_79B9;
    for x in pos {
        h = hash32(h ^ x.to_bits());
    }
    h
}

#[cfg(test)]
mod tests {
    use super::*;

    /// written by `node tools/py.mjs tools/human/test_htgt.py --fixture` (Python's writer): 3 targets on 8 vertices
    const FIXTURE: &[u8] = include_bytes!("../tests/data/fixture.htgt");

    #[test]
    fn reads_what_python_writes() {
        let b = parse(FIXTURE).expect("parse");
        assert_eq!(b.base_count, 8);
        assert_eq!(b.targets.len(), 3);
        // target 0 moves vertex 2 by (0.001, -0.002, 0.003) m and vertex 5 by (0, 0.004, 0)
        let t = b.targets[0];
        assert_eq!((t.count, t.index(0), t.index(1)), (2, 2, 5));
        let d = t.delta(0);
        for (got, want) in d.iter().zip([0.001f32, -0.002, 0.003]) {
            assert!((got - want).abs() <= t.scale / 2.0 + 1e-9, "{got} vs {want}");
        }
        assert_eq!(b.targets[2].count, 0);
        let pos = [0.0f32, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10.0, 10.5, 11.0, 11.5];
        assert_eq!(b.base_check, base_check(&pos), "Python's and Rust's base checksums agree");
    }

    #[test]
    fn apply_is_deterministic() {
        let b = parse(FIXTURE).unwrap();
        let run = || {
            let mut p = vec![0.0f32; 24];
            apply(&b, &[0.7, -1.3, 2.0], &mut p);
            p.iter().fold(0u32, |h, x| hash32(h ^ x.to_bits()))
        };
        assert_eq!(run(), run());
    }

    #[test]
    fn rejects_bad_files() {
        assert_eq!(parse(b"nope").err(), Some(Error::Short));
        let mut bad = FIXTURE.to_vec();
        bad[0] = b'X';
        assert_eq!(parse(&bad).err(), Some(Error::Magic));
        let mut v2 = FIXTURE.to_vec();
        v2[4] = 2;
        assert_eq!(parse(&v2).err(), Some(Error::Version(2)));
    }
}
