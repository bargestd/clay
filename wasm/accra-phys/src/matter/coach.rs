//! A vehicle's model over the boxes it is worked as: its own vertices moved by the hollows its shell has (shell.rs `buckle`),
//! so that what is seen crushed is what was crushed. The lamps and windows break by the game's own rule (../damage.rs Base): a
//! lamp or a side window pushed in is broken whole, a windscreen cracks and stays. The wheels keep their shape and go with
//! the metal round them.
//!
//! Once a model: its long edges are halved until none is longer than a fold (`finer`), or a bonnet of six triangles could
//! only tilt. A crush: vertices x hollows and a pass over the triangles, only while a hollow grows; an undamaged vehicle
//! is the model as it is and costs nothing.
use super::shell::{buckle, Shell};
use super::Mark;
use crate::damage::{crease, Base, BROKE_GLASS};
use crate::tune::{get, T};
use rapier3d::prelude::*;
use std::collections::HashMap;

/// what goes with a vertex besides where it is and faces: its colour and its place on the atlas
const WITH: usize = 5;
/// a wheel's vertices are marked so in their part byte
const WHEEL: u8 = 128;
/// and whoever rides it: they are not bent
const RIDER: u8 = 127;

pub struct Coach {
    base: Base,
    /// which wheel a vertex is of (its number + 1), and the wheels' middles
    wheel: Vec<u8>,
    mids: Vec<Vector>,
}
/// a model bent: what a page draws of it
#[derive(Default)]
pub struct Coat { pub pos: Vec<f32>, pub nrm: Vec<f32>, /** how far it was moved (255: 25 cm), what of it is broken */ pub hurt: Vec<u8>, moved: Vec<f32>, hit: Vec<f32> }

/// a model with its long edges halved: `with` WITH floats a vertex, `of` the draw group each triangle is in (kept in order).
/// Whether an edge is halved is its own length's doing alone, so two triangles that share one always agree and no gap opens
pub fn finer(pos: &mut Vec<f32>, nrm: &mut Vec<f32>, with: &mut Vec<f32>, part: &mut Vec<u8>, idx: &mut Vec<u32>, of: &mut Vec<u8>, longest: f32) {
    let at = |p: &[f32], i: u32| { let i = i as usize * 3; Vector::new(p[i], p[i + 1], p[i + 2]) };
    for _ in 0..6 {
        let mut mids: HashMap<(u32, u32), u32> = HashMap::new();
        let (mut to, mut tf) = (Vec::with_capacity(idx.len() * 2), Vec::with_capacity(of.len() * 2));
        for (t, g) in idx.chunks_exact(3).zip(of.iter()) {
            // (a wheel stays round; a seat is not seen to fold)
            let b = part[t[0] as usize];
            let keep = b & WHEEL != 0 || b == RIDER || matches!(b & 31, 10..=12);
            let mut cut = [None; 3];
            if !keep {
                for k in 0..3 {
                    let (a, c) = (t[k], t[(k + 1) % 3]);
                    if (at(pos, a) - at(pos, c)).length() <= longest { continue; }
                    cut[k] = Some(*mids.entry((a.min(c), a.max(c))).or_insert_with(|| {
                        let n = part.len() as u32;
                        let (i, j) = (a as usize, c as usize);
                        for q in 0..3 { pos.push((pos[i * 3 + q] + pos[j * 3 + q]) * 0.5); nrm.push((nrm[i * 3 + q] + nrm[j * 3 + q]) * 0.5); }
                        for q in 0..WITH { with.push((with[i * WITH + q] + with[j * WITH + q]) * 0.5); }
                        part.push(part[i]);
                        n
                    }));
                }
            }
            let mut put = |a: u32, b: u32, c: u32| { to.extend_from_slice(&[a, b, c]); tf.push(*g); };
            match cut {
                [None, None, None] => put(t[0], t[1], t[2]),
                [Some(a), Some(b), Some(c)] => { put(t[0], a, c); put(a, t[1], b); put(c, b, t[2]); put(a, b, c); }
                _ => {
                    // (turned so that the first edge is one that is cut and the last one that is not)
                    let k = (0..3).find(|&k| cut[k].is_some() && cut[(k + 2) % 3].is_none()).unwrap();
                    let (a, b, c) = (t[k], t[(k + 1) % 3], t[(k + 2) % 3]);
                    let m = cut[k].unwrap();
                    put(m, b, cut[(k + 1) % 3].unwrap_or(c));
                    if let Some(q) = cut[(k + 1) % 3] { put(a, m, q); put(a, q, c); } else { put(a, m, c); }
                }
            }
        }
        *idx = to;
        *of = tf;
        if mids.is_empty() { break; }
    }
}

/// a pane breaks whole: the pieces of glass that meet are one
fn whole(b: &mut Base) {
    let mut to: Vec<u16> = (0..=b.kinds.len() as u16).collect();
    fn top(to: &mut [u16], mut k: u16) -> u16 { while to[k as usize] != k { to[k as usize] = to[to[k as usize] as usize]; k = to[k as usize]; } k }
    let glass = |k: u16| k > 0 && b.kinds[k as usize - 1] == BROKE_GLASS;
    let mut at: Vec<([i32; 3], u16)> = (0..b.piece.len()).filter(|i| glass(b.piece[*i])).map(|i| ([0, 1, 2].map(|k| (b.pos[i * 3 + k] * 1000.0).round() as i32), b.piece[i])).collect();
    at.sort_unstable();
    for w in at.windows(2) {
        if w[0].0 != w[1].0 { continue; }
        let (i, k) = (top(&mut to, w[0].1), top(&mut to, w[1].1));
        to[i.max(k) as usize] = i.min(k);
    }
    for k in b.idx.chunks_exact(3) {
        for (i, k) in [(k[0], k[1]), (k[1], k[2])] {
            let (i, k) = (b.piece[i as usize], b.piece[k as usize]);
            if !glass(i) || !glass(k) { continue; }
            let (i, k) = (top(&mut to, i), top(&mut to, k));
            to[i.max(k) as usize] = i.min(k);
        }
    }
    for p in b.piece.iter_mut() { *p = top(&mut to, *p); }
}

impl Coach {
    pub fn new(pos: Vec<f32>, nrm: Vec<f32>, idx: Vec<u32>, part: Vec<u8>) -> Coach {
        let n = part.len();
        let mut keys: Vec<(u8, bool, Vector, Vector)> = vec![];
        let mut wheel = vec![0u8; n];
        for i in 0..n {
            if part[i] & WHEEL == 0 { continue; }
            let p = Vector::new(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
            let key = (part[i] >> 5 & 3, p.z > 0.0);
            let k = keys.iter().position(|k| (k.0, k.1) == key).unwrap_or_else(|| { keys.push((key.0, key.1, p, p)); keys.len() - 1 });
            keys[k].2 = keys[k].2.min(p);
            keys[k].3 = keys[k].3.max(p);
            wheel[i] = k as u8 + 1;
        }
        let mut base = Base::new(pos, nrm, idx, part);
        whole(&mut base);
        Coach { base, wheel, mids: keys.iter().map(|k| (k.2 + k.3) * 0.5).collect() }
    }
    /// the model with those hollows in it; how many of its lamps and windows are broken
    pub fn bend(&self, marks: &[Mark], s: &Shell, o: &mut Coat) -> u32 {
        let b = &self.base;
        let n = b.part.len();
        // (a few folds a hand across on top of the hollow's own, where the metal moved)
        let turn = |p: Vector| { let d = buckle(p, marks, s, false); if d == Vector::ZERO { d } else { d * (1.0 + 0.16 * crease(p)) } };
        let wheels: Vec<Vector> = self.mids.iter().map(|m| { let d = buckle(*m, marks, s, false); Vector::new(d.x, 0.0, d.z) }).collect();
        o.pos.clear();
        o.pos.extend_from_slice(&b.pos);
        o.moved.clear();
        for i in 0..n {
            let p = Vector::new(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]);
            let w = self.wheel[i] as usize;
            let d = if w > 0 { wheels[w - 1] } else if b.part[i] == RIDER { Vector::ZERO } else { turn(p) };
            o.pos[i * 3] += d.x;
            o.pos[i * 3 + 1] = (o.pos[i * 3 + 1] + d.y).max(0.02);
            o.pos[i * 3 + 2] += d.z;
            o.moved.push(if w > 0 { 0.0 } else { d.length() });
        }
        o.hit.clear();
        o.hit.resize(b.kinds.len(), 0.0);
        for i in 0..n { let k = b.piece[i] as usize; if k > 0 { o.hit[k - 1] = o.hit[k - 1].max(o.moved[i]); } }
        let gone = |k: usize| b.kinds[k] != 0 && o.hit[k] > if b.kinds[k] == BROKE_GLASS { get(T::GlassBreak) } else { get(T::LampBreak) };
        o.hurt.clear();
        for i in 0..n {
            let k = b.piece[i] as usize;
            // (3: a windscreen, cracked where it was pushed)
            o.hurt.extend_from_slice(&[(o.moved[i] * 1020.0).min(255.0) as u8, if k == 0 { 0 } else if gone(k - 1) { b.kinds[k - 1] } else if b.kinds[k - 1] == 0 && o.hit[k - 1] > 0.01 { 3 } else { 0 }]);
        }
        // (only where the metal moved: the rest faces as it did)
        o.nrm.clear();
        o.nrm.extend_from_slice(&b.nrm);
        for i in 0..n { if o.moved[i] >= 1e-4 { o.nrm[i * 3..i * 3 + 3].fill(0.0); } }
        let at = |p: &[f32], i: usize| Vector::new(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
        for t in b.idx.chunks_exact(3) {
            let t = [t[0] as usize, t[1] as usize, t[2] as usize];
            if t.iter().all(|i| o.moved[*i] < 1e-4) { continue; }
            let f = (at(&o.pos, t[1]) - at(&o.pos, t[0])).cross(at(&o.pos, t[2]) - at(&o.pos, t[0]));
            for k in t { if o.moved[k] < 1e-4 { continue; } o.nrm[k * 3] += f.x; o.nrm[k * 3 + 1] += f.y; o.nrm[k * 3 + 2] += f.z; }
        }
        for i in 0..n {
            if o.moved[i] < 1e-4 { continue; }
            let own = at(&b.nrm, i);
            // (its faces may be wound either way: the side its own normal says)
            let new = at(&o.nrm, i).normalize_or(own);
            let new = if new.dot(own) < -0.2 { -new } else { new };
            let w = (o.moved[i] / 0.02).min(1.0);
            let v = (own * (1.0 - w) + new * w).normalize_or(Vector::Y);
            o.nrm[i * 3] = v.x;
            o.nrm[i * 3 + 1] = v.y;
            o.nrm[i * 3 + 2] = v.z;
        }
        (0..b.kinds.len()).filter(|k| gone(*k)).count() as u32
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_finer_model_is_the_same_surface() {
        // two triangles that share a long edge, and one apart that is small enough
        let mut pos = vec![0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.7, 0.0, 0.0, 0.7, 5.0, 0.0, 0.0, 5.05, 0.0, 0.0, 5.0, 0.0, 0.05];
        let mut nrm = [0.0, 1.0, 0.0].repeat(7);
        let mut with = vec![0.0; 35];
        let mut part = vec![1u8; 7];
        let mut idx = vec![0, 1, 2, 0, 2, 3, 4, 5, 6];
        let mut of = vec![0, 0, 1];
        finer(&mut pos, &mut nrm, &mut with, &mut part, &mut idx, &mut of, 0.12);
        let at = |i: u32| Vector::new(pos[i as usize * 3], pos[i as usize * 3 + 1], pos[i as usize * 3 + 2]);
        let mut area = 0.0;
        let mut edges: HashMap<(u32, u32), i32> = HashMap::new();
        for t in idx.chunks_exact(3) {
            let f = (at(t[1]) - at(t[0])).cross(at(t[2]) - at(t[0]));
            assert!(f.y < 0.0, "turned over");
            area -= f.y * 0.5;
            for k in 0..3 { let (a, b) = (t[k], t[(k + 1) % 3]); assert!((at(a) - at(b)).length() <= 0.12); *edges.entry((a.min(b), a.max(b))).or_default() += 1; }
        }
        assert!((area - 0.7 - 0.00125).abs() < 1e-4, "{area}");
        // an edge with one triangle is on the outline, never inside: no gap was opened
        for ((a, b), n) in edges { let m = (at(a) + at(b)) * 0.5; if n == 1 && m.x < 2.0 { assert!(m.x < 1e-4 || m.x > 0.9999 || m.z < 1e-4 || m.z > 0.6999, "a gap at {m:?}"); } }
        assert_eq!((of.len(), of.iter().filter(|g| **g == 1).count()), (idx.len() / 3, 1));
    }
}
