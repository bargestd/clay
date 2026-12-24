//! What a person's hair may cost (Kobina, 20 Dec 2026: a full human at LOD 1, "including the head, body, clothing, and
//! hair", at most 60,000 triangles; "hair cards does't seem like hair cards"). His hair system's levels (src/hair/vendor)
//! are cut for one head in a viewer: at its second level a head of cards is still 8,000 to 65,000 triangles, and a set
//! of strands 18,000 (brows and lashes) to 370,000 (a full stubble). After a grow, on our side:
//! - a card with a middle column (a triangle pair either side of it) is drawn as one quad a row, edge to edge: half the
//!   triangles, the same card;
//! - over the order's cap, cards are left out evenly over the head, the same ones each time, and those kept drawn wider
//!   by what is missing (to WIDER at most);
//! - a set of strands keeps at most each part's cap, first those the density test would draw, the kept ones wider.
//! No card or strand moves; nothing here is random (each one's own number decides, so a level's set is the same at every
//! grow and a smaller cap's set is inside a larger's).

/// the most a card is widened for the cards left out round it
const WIDER: f32 = 1.7;

/// a head's cards slimmed: `keep` the old vertex of each new one, `index` the new triangles, `pos` the new places
#[derive(Default)]
pub struct Slim {
    pub keep: Vec<u32>,
    pub index: Vec<u32>,
    pub pos: Vec<f32>,
    /// cards before and after
    pub cards: u32,
    pub kept: u32,
    /// the last gather's answer
    pub out: Vec<u8>,
}

/// a number in 0..1 from a card's place in the list (its own, whatever the cap)
fn rank(i: u32) -> f32 {
    let mut x = i.wrapping_mul(0x9e37_79b9) ^ 0x5bd1_e995;
    x ^= x >> 15;
    x = x.wrapping_mul(0x85eb_ca6b);
    x ^= x >> 13;
    (x >> 8) as f32 / 16_777_216.0
}

/// the most of the cap an afro's solid body may take
const BODY_SHARE: f32 = 0.6;

/// triangles thinned to `most` or a little under: the vertices of a cell of a grid drawn as the one of them nearest
/// their middle (so each keeps all it carries), the triangles whose corners end in three cells, each three once
fn thin_body(pos: &[f32], tri: &[u32], most: usize) -> Vec<u32> {
    let p = |v: u32| { let i = v as usize * 3; [pos[i], pos[i + 1], pos[i + 2]] };
    let mut lo = [f32::INFINITY; 3];
    for &v in tri { let q = p(v); for k in 0..3 { lo[k] = lo[k].min(q[k]); } }
    let mut used: Vec<u32> = tri.to_vec();
    used.sort_unstable();
    used.dedup();
    let at = |cell: f32| -> Vec<u32> {
        // (each used vertex's cell, sorted: a cell's vertices together, in the same order everywhere)
        let mut by: Vec<(u64, u32)> = used.iter().map(|&v| {
            let q = p(v);
            let c = [0, 1, 2].map(|k| ((q[k] - lo[k]) / cell) as u64 & 0x1f_ffff);
            (c[0] << 42 | c[1] << 21 | c[2], v)
        }).collect();
        by.sort_unstable();
        let mut of = vec![u32::MAX; pos.len() / 3];
        for g in by.chunk_by(|a, b| a.0 == b.0) {
            let mut m = [0.0f32; 3];
            for &(_, v) in g { let q = p(v); for k in 0..3 { m[k] += q[k] / g.len() as f32; } }
            let far = |v: u32| { let q = p(v); (0..3).map(|k| (q[k] - m[k]) * (q[k] - m[k])).sum::<f32>() };
            let best = g.iter().map(|x| x.1).min_by(|&a, &b| far(a).total_cmp(&far(b))).unwrap_or(g[0].1);
            for &(_, v) in g { of[v as usize] = best; }
        }
        let mut out: Vec<([u32; 3], u32)> = Vec::new();
        for (i, t) in tri.chunks_exact(3).enumerate() {
            let mut c = [of[t[0] as usize], of[t[1] as usize], of[t[2] as usize]];
            if c[0] == c[1] || c[1] == c[2] || c[0] == c[2] { continue; }
            c.sort_unstable();
            out.push((c, i as u32));
        }
        out.sort_unstable();
        out.dedup_by_key(|x| x.0);
        out.sort_unstable_by_key(|x| x.1);
        out.iter().flat_map(|x| { let i = x.1 as usize * 3; [of[tri[i] as usize], of[tri[i + 1] as usize], of[tri[i + 2] as usize]] }).collect()
    };
    let (mut a, mut b) = (0.002f32, 0.08f32);
    let mut best = at(b);
    for _ in 0..9 {
        let c = (a * b).sqrt();
        let t = at(c);
        if t.len() / 3 <= most { if t.len() > best.len() { best = t; } b = c; } else { a = c; }
    }
    best
}

/// the quads of `index` from `i` (six corners as the card builder writes them: a, d, b, b, d, e)
fn quad(index: &[u32], i: usize) -> Option<[u32; 4]> {
    let q = index.get(i..i + 6)?;
    (q[2] == q[3] && q[1] == q[4]).then_some([q[0], q[2], q[1], q[5]])
}

impl Slim {
    /// `pos` 3 a vertex, `nrm` 4 (w: the kind, 3 an afro's body), `index` the triangles, `most` the triangles allowed
    pub fn cards(&mut self, pos: &[f32], nrm: &[i8], index: &[u32], most: usize) {
        // the triangles as quads edge to edge, a run of them joined row to row a card; what is no card kept as it is
        let mut quads: Vec<[u32; 4]> = Vec::with_capacity(index.len() / 12);
        let mut card_at: Vec<u32> = Vec::new();
        let mut loose: Vec<u32> = Vec::new();
        let body = |v: u32| nrm.get(v as usize * 4 + 3).is_some_and(|&k| k == 3);
        let mut i = 0;
        let mut last: Option<[u32; 4]> = None;
        while i + 2 < index.len() {
            let q = if body(index[i]) { None } else { quad(index, i) };
            let Some(a) = q else {
                loose.extend_from_slice(&index[i..i + 3]);
                i += 3;
                last = None;
                continue;
            };
            // (the other half of the row: it shares this one's right edge)
            let whole = match quad(index, i + 6) {
                Some(b) if b[0] == a[1] && b[2] == a[3] => {
                    i += 12;
                    [a[0], b[1], a[2], b[3]]
                }
                _ => {
                    i += 6;
                    a
                }
            };
            if !last.is_some_and(|l| l[2] == whole[0] && l[3] == whole[1]) {
                card_at.push(quads.len() as u32);
            }
            quads.push(whole);
            last = Some(whole);
        }
        let cards = card_at.len();
        card_at.push(quads.len() as u32);
        // (an afro's solid body over its share of the cap is thinned too: it took the whole of the street's 4,000 three
        // times over, 20 Dec 2026)
        let share = (most as f32 * BODY_SHARE) as usize;
        if loose.len() / 3 > share {
            loose = thin_body(pos, &loose, share);
        }
        let room = most.saturating_sub(loose.len() / 3);
        // the cards kept: by their own numbers, in order, until the room is full
        let mut keep = vec![true; cards];
        let mut wide = 1.0f32;
        if quads.len() * 2 > room {
            let mut order: Vec<(u32, u32)> = (0..cards as u32).map(|c| ((rank(c) * 16_777_216.0) as u32, c)).collect();
            order.sort_unstable();
            let (mut used, mut all, mut left) = (0usize, 0usize, 0usize);
            for &(_, c) in &order {
                let n = 2 * (card_at[c as usize + 1] - card_at[c as usize]) as usize;
                all += n;
                if used + n <= room {
                    used += n;
                } else {
                    keep[c as usize] = false;
                    left += n;
                }
            }
            wide = (all as f32 / (all - left).max(1) as f32).min(WIDER);
        }
        self.cards = cards as u32;
        self.kept = keep.iter().filter(|&&k| k).count() as u32;
        // the new vertices, in the triangles' order
        let nv = pos.len() / 3;
        let mut map = vec![u32::MAX; nv];
        self.keep.clear();
        self.index.clear();
        self.pos.clear();
        let mut put = |v: u32, keepv: &mut Vec<u32>, outp: &mut Vec<f32>| -> u32 {
            let m = &mut map[v as usize];
            if *m == u32::MAX {
                *m = keepv.len() as u32;
                keepv.push(v);
                outp.extend_from_slice(&pos[v as usize * 3..v as usize * 3 + 3]);
            }
            *m
        };
        for c in 0..cards {
            if !keep[c] {
                continue;
            }
            let (s, e) = (card_at[c] as usize, card_at[c + 1] as usize);
            let first = self.keep.len();
            for q in &quads[s..e] {
                let [a, b, d, f] = q.map(|v| put(v, &mut self.keep, &mut self.pos));
                self.index.extend_from_slice(&[a, d, b, b, d, f]);
            }
            if wide > 1.0 {
                // (a card's vertices come out a row at a time, left and right, but for its first quad: a, b, d, f)
                for r in (first..self.keep.len()).step_by(2) {
                    for k in 0..3 {
                        let (l, h) = (self.pos[r * 3 + k], self.pos[r * 3 + 3 + k]);
                        let (m, w) = ((l + h) * 0.5, (h - l) * 0.5 * wide);
                        self.pos[r * 3 + k] = m - w;
                        self.pos[r * 3 + 3 + k] = m + w;
                    }
                }
            }
        }
        for &v in &loose {
            let n = put(v, &mut self.keep, &mut self.pos);
            self.index.push(n);
        }
    }

    /// a set of strands: `rnd` 4 a root (w its part, 1-based; 0 the head's), `map` 3 (z the share that carry a hair),
    /// `caps` each part's most (the head's first), `drawn` whether a part is drawn whatever its density. `keep` the roots
    /// kept, in order; the answer each part's widening
    pub fn strands(&mut self, rnd: &[f32], map: &[f32], caps: &[u32], drawn: &[u8], wider: f32) -> Vec<f32> {
        let n = rnd.len() / 4;
        let parts = caps.len();
        let mut by: Vec<Vec<(u32, u32)>> = vec![Vec::new(); parts];
        for r in 0..n {
            let p = (rnd[r * 4 + 3] + 0.5) as usize;
            if p >= parts {
                continue;
            }
            // (a root the shader would not draw takes no one's place)
            if drawn[p] == 0 && rnd[r * 4 + 1] >= map[r * 3 + 2] {
                continue;
            }
            by[p].push(((rank(r as u32) * 16_777_216.0) as u32, r as u32));
        }
        self.keep.clear();
        let mut wide = vec![1.0f32; parts];
        for p in 0..parts {
            let (had, cap) = (by[p].len(), caps[p] as usize);
            if had > cap {
                by[p].sort_unstable();
                by[p].truncate(cap);
                wide[p] = (had as f32 / cap.max(1) as f32).sqrt().min(wider);
            }
            self.keep.extend(by[p].iter().map(|&(_, r)| r));
        }
        self.keep.sort_unstable();
        wide
    }

    /// the kept ones of an attribute of `size` bytes each
    pub fn gather(&mut self, src: &[u8], size: usize) {
        self.out.clear();
        self.out.reserve(self.keep.len() * size);
        for &v in &self.keep {
            let a = v as usize * size;
            self.out.extend_from_slice(&src[a..a + size]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `n` cards of `rows` rows with a middle column, in the order grow.ts numbers them (by first use)
    fn cards(n: u32, rows: u32) -> (Vec<f32>, Vec<i8>, Vec<u32>) {
        let (mut pos, mut idx) = (Vec::new(), Vec::new());
        for c in 0..n {
            for r in 0..rows {
                for x in 0..3 {
                    pos.extend_from_slice(&[c as f32 * 10.0 + x as f32, r as f32, if x == 1 { 0.3 } else { 0.0 }]);
                }
            }
            for r in 0..rows - 1 {
                for x in 0..2 {
                    let a = c * rows * 3 + r * 3 + x;
                    idx.extend_from_slice(&[a, a + 3, a + 1, a + 1, a + 3, a + 4]);
                }
            }
        }
        let nrm = vec![0i8; pos.len() / 3 * 4];
        (pos, nrm, idx)
    }

    #[test]
    fn middle_columns_go() {
        let (p, n, i) = cards(5, 4);
        let mut s = Slim::default();
        s.cards(&p, &n, &i, 10_000);
        assert_eq!((s.cards, s.kept), (5, 5));
        assert_eq!(s.index.len(), i.len() / 2);
        assert_eq!(s.keep.len(), 5 * 4 * 2);
        assert!(s.pos.chunks(3).all(|v| v[2] == 0.0), "only the edges are left");
        assert!(s.index.iter().all(|&v| (v as usize) < s.keep.len()));
    }

    #[test]
    fn the_cap_holds_and_nests() {
        let (p, n, i) = cards(400, 4);
        let (mut a, mut b) = (Slim::default(), Slim::default());
        a.cards(&p, &n, &i, 1200);
        b.cards(&p, &n, &i, 600);
        assert!(a.index.len() / 3 <= 1200 && a.index.len() / 3 > 1150);
        assert!(b.index.len() / 3 <= 600);
        assert!(b.keep.iter().all(|v| a.keep.contains(v)));
        // twice the cards gone, the rest twice as wide but for WIDER
        let w = b.pos[3] - b.pos[0];
        assert!((w - 2.0 * WIDER).abs() < 1e-3, "{w}");
        // and straight still: each row's two edges about the same middle
        for r in b.pos.chunks(6) {
            assert!((r[0] + r[3]).rem_euclid(20.0) - 2.0 < 1e-2 && r[1] == r[4]);
        }
    }

    #[test]
    fn a_body_is_thinned_to_its_share() {
        // a dome of 60 x 60, loose triangles of the body's kind
        let (mut p, mut i) = (Vec::new(), Vec::new());
        for a in 0..=60u32 { for b in 0..=60u32 {
            let (x, z) = (a as f32 / 30.0 - 1.0, b as f32 / 30.0 - 1.0);
            p.extend_from_slice(&[x * 0.1, 0.1 * (2.0 - x * x - z * z).max(0.0).sqrt(), z * 0.1]);
        } }
        for a in 0..60u32 { for b in 0..60u32 { let v = a * 61 + b; i.extend_from_slice(&[v, v + 1, v + 61, v + 1, v + 62, v + 61]); } }
        let mut n = vec![0i8; p.len() / 3 * 4];
        n.chunks_mut(4).for_each(|x| x[3] = 3);
        let mut s = Slim::default();
        s.cards(&p, &n, &i, 4000);
        let t = s.index.len() / 3;
        assert!(t <= 2400 && t > 1200, "{t}");
        // its vertices are its own, and it reaches as far as it did
        assert!(s.keep.iter().zip(s.pos.chunks(3)).all(|(&v, q)| q == &p[v as usize * 3..v as usize * 3 + 3]));
        let top = s.pos.chunks(3).fold(0f32, |m, q| m.max(q[1]));
        assert!(top > 0.138, "{top}");
        s.cards(&p, &n, &i, 100_000);
        assert_eq!(s.index.len(), i.len());
    }

    #[test]
    fn strands_by_part() {
        let n = 4000;
        let rnd: Vec<f32> = (0..n).flat_map(|r| [0.0, (r % 10) as f32 / 10.0, 0.0, if r % 2 == 0 { 1.0 } else { 5.0 }]).collect();
        let map: Vec<f32> = (0..n).flat_map(|_| [1.0, 0.01, 0.5]).collect();
        let mut s = Slim::default();
        let w = s.strands(&rnd, &map, &[0, 100, 0, 0, 0, 3000, 0], &[0, 0, 0, 0, 0, 1, 1], 4.0);
        let of = |p: f32| s.keep.iter().filter(|&&r| rnd[r as usize * 4 + 3] == p).count();
        assert_eq!((of(1.0), of(5.0)), (100, 2000));
        assert!((w[1] - (12.0f32).sqrt()).abs() < 1e-3 && w[5] == 1.0);
        assert!(s.keep.iter().filter(|&&r| rnd[r as usize * 4 + 3] == 1.0).all(|&r| rnd[r as usize * 4 + 1] < 0.5));
    }
}
