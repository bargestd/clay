//! Words as shapes (tools/mall/letters.py): a shop's name, its mark, its slogan and what is written on its glass, laid flat on a pane or stood up as solid letters.
use super::{Mesh, P};

#[derive(Default)]
pub struct Word { pub pts: Vec<[f32; 2]>, pub tris: Vec<[u16; 3]>, pub rim: Vec<[u16; 2]>, pub lo: [f32; 2], pub hi: [f32; 2] }
impl Word { pub fn w(&self) -> f32 { self.hi[0] - self.lo[0] } pub fn h(&self) -> f32 { self.hi[1] - self.lo[1] } }
#[derive(Default)]
pub struct Letters { words: Vec<Word> }
pub const SHOPS: usize = 66;
/// what stands after the shops' names, marks (two colours) and slogans
const E: usize = SHOPS * 4; pub const PUSH: usize = E; pub const PULL: usize = E + 1; pub const HOURS: usize = E + 3; pub const SUNDAY: usize = E + 4; pub const SALE: usize = E + 5; pub const HALF: usize = E + 6; pub const NEW: usize = E + 7; pub const AUTO: usize = E + 9; pub const SOON: usize = E + 10; pub const SINCE: usize = E + 11; pub const CINEMA: usize = E + 12; pub const TOILETS: usize = E + 14; pub const EXIT: usize = E + 15; pub const MALL: usize = E + 16; pub const CARDS: usize = E + 18;
/// where words go: a corner, the way along, the way up, the way out
#[derive(Clone, Copy)]
pub struct Face { pub o: P, pub d: P, pub up: P, pub out: P }
impl Face { pub fn at(&self, x: f32, y: f32, z: f32) -> P { let k = |i: usize| self.o[i] + self.d[i] * x + self.up[i] * y + self.out[i] * z; [k(0), k(1), k(2)] } }

impl Letters {
    pub fn read(b: &[u8]) -> Letters {
        let u = |o: usize| u16::from_le_bytes([b[o], b[o + 1]]); let f = |o: usize| f32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]);
        let mut words = Vec::new();
        if b.len() < 4 { return Letters { words } }
        let mut o = 4;
        for _ in 0..u32::from_le_bytes([b[0], b[1], b[2], b[3]]) {
            let n = [u(o), u(o + 2), u(o + 4)].map(|v| v as usize);
            let mut w = Word { lo: [f(o + 8), f(o + 12)], hi: [f(o + 16), f(o + 20)], ..Word::default() };
            o += 24;
            for i in 0..n[0] { w.pts.push([0, 2].map(|k| u(o + i * 4 + k) as i16 as f32 / 1024.0)); }
            o += n[0] * 4;
            for i in 0..n[1] { w.tris.push([0, 2, 4].map(|k| u(o + i * 6 + k))); }
            o += n[1] * 6;
            for i in 0..n[2] { w.rim.push([0, 2].map(|k| u(o + i * 4 + k))); }
            o += n[2] * 4;
            words.push(w);
        }
        Letters { words }
    }
    pub fn word(&self, i: usize) -> Option<&Word> { self.words.get(i).filter(|w| !w.tris.is_empty()) }
    /// a word, its left foot at (x, y) of a face, `h` a capital's height; `deep` past 0: solid, its sides in their own colour and finish
    #[allow(clippy::too_many_arguments)]
    pub fn put(&self, m: &mut Mesh, i: usize, f: &Face, x: f32, y: f32, h: f32, z: f32, deep: f32, c: [u8; 3], fin: u8, side: Option<([u8; 3], u8)>) {
        let Some(w) = self.word(i) else { return };
        let at = |p: [f32; 2], z: f32| f.at(x + (p[0] - w.lo[0]) * h, y + p[1] * h, z);
        let base: Vec<u32> = w.pts.iter().map(|&p| m.vert(at(p, z + deep), f.out, c, fin)).collect();
        for t in &w.tris { m.idx.extend(t.map(|k| base[k as usize])); }
        if let Some((sc, sf)) = side { for r in &w.rim { let (a, b) = (w.pts[r[0] as usize], w.pts[r[1] as usize]); m.quad([at(a, z), at(b, z), at(b, z + deep), at(a, z + deep)], sc, sf); } }
    }
    /// how wide a word is with capitals `h` high
    pub fn wide(&self, i: usize, h: f32) -> f32 { self.word(i).map_or(0.0, |w| w.w() * h) }
}
