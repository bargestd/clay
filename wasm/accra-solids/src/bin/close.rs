//! Closes the hairline gaps the bake's rounding to the centimetre leaves:
//!
//!   close <solids>        run by tools/solids/bake.mjs on what it wrote
//!
//! In the models a corner of one face often lies on the middle of another's edge (a ceiling cut round its lamps, a wall
//! beside a window). Rounded, it lies some millimetres off it: over it, which nobody sees, or short of it, and the dark
//! behind showed as a line across the ceiling. Such a corner is moved a centimetre, to the nearest place where it lies on the
//! edge or over it, with everything that shares it. No triangle more, and no file larger.
use std::collections::HashMap;

type V = [f64; 3];
fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn dot(a: V, b: V) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn long(a: V) -> f64 { dot(a, a).sqrt() }
fn unit(a: V) -> V { let l = long(a).max(1e-9); a.map(|x| x / l) }

/// how far off an edge a corner may lie and still be meant to lie on it (cm: both ends and itself rounded)
const OFF: f64 = 1.6;
/// a gap narrower than this is none (cm)
const SHUT: f64 = 0.1;
/// two faces that end on one line but this far apart in depth (cm) are seen between from aside: they have to overlap by LAP
const DEEP: f64 = 0.1;
const LAP: f64 = 0.4;
/// two faces whose normals are this alike are one plane
const FLAT: f64 = 0.999;
/// the cells corners are looked up by (cm)
const CELL: f64 = 100.0;
const PASSES: usize = 6;
const ROUNDS: usize = 5;

/// an edge of face `t` from corner `a` to `b` with corner `on` lying on it, whose own faces are on its other side
#[derive(Clone, Copy)]
struct Rests { a: u32, b: u32, c: u32, on: u32 }

struct Part { v: Vec<[i16; 3]>, tri: Vec<[u32; 3]> }

impl Part {
    fn at(&self, k: u32) -> V { self.v[k as usize].map(f64::from) }
    fn normal(&self, t: [u32; 3]) -> V { let [a, b, c] = t.map(|k| self.at(k)); cross(sub(b, a), sub(c, a)) }
    /// how far the corner lies over the edge (cm; under nought: short of it) and how far out of the face's plane
    fn over(&self, r: &Rests) -> (f64, f64) {
        let (a, b, c, p) = (self.at(r.a), self.at(r.b), self.at(r.c), self.at(r.on));
        let (e, n) = (unit(sub(b, a)), unit(cross(sub(b, a), sub(c, a))));
        let m = cross(n, e);
        (dot(sub(p, a), m), dot(sub(p, a), n))
    }
    /// how much a corner falls short of what shuts the gap (cm)
    fn short(&self, r: &Rests) -> f64 { let (s, o) = self.over(r); (if o.abs() > DEEP { LAP } else { -SHUT } - s).max(0.0) }
    /// what lies on what, by the corners as they are
    fn rests(&self) -> Vec<Rests> {
        let n: Vec<V> = self.tri.iter().map(|&t| unit(self.normal(t))).collect();
        let (mut edges, mut fans) = (HashMap::<(u32, u32), Vec<u32>>::new(), vec![Vec::<u32>::new(); self.v.len()]);
        for (t, c) in self.tri.iter().enumerate() {
            for k in 0..3 { let (a, b) = (c[k], c[(k + 1) % 3]); edges.entry((a.min(b), a.max(b))).or_default().push(t as u32); fans[c[k] as usize].push(t as u32); }
        }
        let cell = |p: V| p.map(|x| (x / CELL).floor() as i32);
        let mut cells = HashMap::<[i32; 3], Vec<u32>>::new();
        for k in 0..self.v.len() as u32 { if !fans[k as usize].is_empty() { cells.entry(cell(self.at(k))).or_default().push(k); } }
        let (mut out, mut seen) = (Vec::new(), Vec::new());
        for (t, tri) in self.tri.iter().enumerate() {
            for k in 0..3 {
                let (a, b, c) = (tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]);
                let (pa, d) = (self.at(a), sub(self.at(b), self.at(a)));
                let l = long(d);
                if l < 5.0 { continue; }
                let (e, m) = (unit(d), cross(n[t], unit(d)));
                let side = |q: u32| dot(sub(self.at(q), pa), m);
                // (an edge with the next face of the same plane over it has no gap)
                if edges[&(a.min(b), a.max(b))].iter().any(|&u| u as usize != t && dot(n[u as usize], n[t]).abs() > FLAT && self.tri[u as usize].iter().any(|&q| side(q) < -OFF)) { continue; }
                seen.clear();
                let steps = (l / (CELL / 2.0)).ceil() as usize;
                for s in 0..=steps {
                    let q = cell(std::array::from_fn(|x| pa[x] + d[x] * s as f64 / steps as f64));
                    for w in 0..27 {
                        let g = [q[0] + w % 3 - 1, q[1] + w / 3 % 3 - 1, q[2] + w / 9 - 1];
                        if seen.contains(&g) { continue; }
                        seen.push(g);
                        for &on in cells.get(&g).into_iter().flatten() {
                            if on == a || on == b || on == c { continue; }
                            let p = sub(self.at(on), pa);
                            let along = dot(p, e);
                            if along < 2.0 || along > l - 2.0 || long(sub(p, e.map(|x| x * along))) > OFF { continue; }
                            // (one of its faces in this plane, on the other side)
                            let beyond = |u: &u32| { let u = *u as usize; dot(n[u], n[t]).abs() > FLAT && self.tri[u].iter().all(|&q| side(q) < OFF) && self.tri[u].iter().any(|&q| side(q) < -OFF) };
                            if fans[on as usize].iter().any(beyond) { out.push(Rests { a, b, c, on }); }
                        }
                    }
                }
            }
        }
        out
    }
    /// moves corners until no gap is left that a centimetre (two, from where the bake had them) closes; the gaps before and after
    /// (edges, their length in m)
    fn close(&mut self) -> [(usize, f64); 2] {
        let was = self.v.clone();
        let mut said = self.once(&was);
        // (a corner moved comes to lie on other edges)
        for _ in 1..ROUNDS { if said[1].0 == 0 { break; } let now = self.once(&was); let same = now[1].0 == said[1].0; said[1] = now[1]; if same { break; } }
        said
    }
    fn once(&mut self, was: &[[i16; 3]]) -> [(usize, f64); 2] {
        let rests = self.rests();
        let open = |p: &Part| rests.iter().filter(|r| p.short(r) > 0.0).fold((0, 0.0), |s, r| (s.0 + 1, s.1 + long(sub(p.at(r.b), p.at(r.a))) / 100.0));
        let before = open(self);
        if before.0 == 0 { return [before; 2]; }
        let (mut of, mut fans) = (HashMap::<u32, Vec<u32>>::new(), vec![Vec::<u32>::new(); self.v.len()]);
        for (k, r) in rests.iter().enumerate() { for c in [r.a, r.b, r.on] { of.entry(c).or_default().push(k as u32); } }
        for (t, c) in self.tri.iter().enumerate() { for &k in c { fans[k as usize].push(t as u32); } }
        // (what is short of its edge counts by how much; what goes out of the plane counts a little)
        let cost = |p: &Part, c: u32| of[&c].iter().map(|&k| { let r = &rests[k as usize]; let s = p.short(r); (if s > 0.0 { 1.0 + s } else { 0.0 }) + (p.over(r).1.abs() - 0.6).max(0.0) * 0.5 }).sum::<f64>();
        let mut moves: Vec<[i16; 3]> = (0..27).map(|w: i16| [w % 3 - 1, w / 3 % 3 - 1, w / 9 - 1]).collect();
        moves.sort_by_key(|m| m.map(|x| x * x).iter().sum::<i16>());
        for _ in 0..PASSES {
            let mut moved = false;
            for r in &rests {
                if self.short(r) == 0.0 { continue; }
                // (the corner itself, else an end of the edge)
                for c in [r.on, r.a, r.b] {
                    let (from, now) = (self.v[c as usize], cost(self, c));
                    let faces: Vec<V> = fans[c as usize].iter().map(|&t| self.normal(self.tri[t as usize])).collect();
                    let mut best = (now - 0.2, from);
                    for m in &moves[1..] {
                        let to: [i16; 3] = std::array::from_fn(|x| from[x].saturating_add(m[x]));
                        if (0..3).any(|x| (to[x] as i32 - was[c as usize][x] as i32).abs() > 2) { continue; }
                        self.v[c as usize] = to;
                        // (no face of its own turned over, folded away or leaning)
                        let whole = fans[c as usize].iter().zip(&faces).all(|(&t, f)| { let g = self.normal(self.tri[t as usize]); long(g) >= 4.0 && dot(unit(g), unit(*f)) > if long(*f) > 2000.0 { 0.9995 } else { 0.95 } });
                        if whole { let q = cost(self, c) + long(m.map(f64::from)) * 0.01; if q < best.0 { best = (q, to); } }
                    }
                    self.v[c as usize] = best.1;
                    if best.1 != from { moved = true; break; }
                }
            }
            if !moved { break; }
        }
        [before, open(self)]
    }
}

fn main() {
    let dir = std::path::PathBuf::from(std::env::args().nth(1).expect("close <solids>"));
    let mut files: Vec<_> = std::fs::read_dir(&dir).unwrap().map(|e| e.unwrap().path()).filter(|p| p.extension().is_some_and(|e| e == "bin")).collect();
    files.sort();
    let next = std::sync::atomic::AtomicUsize::new(0);
    let work = || {
        let mut all = [(0, 0.0); 2];
        while let Some(path) = files.get(next.fetch_add(1, std::sync::atomic::Ordering::Relaxed)) { for (s, n) in all.iter_mut().zip(file(path)) { s.0 += n.0; s.1 += n.1; } }
        all
    };
    let all = std::thread::scope(|s| (0..4).map(|_| s.spawn(work)).collect::<Vec<_>>().into_iter().map(|t| t.join().unwrap()).fold([(0, 0.0); 2], |mut a, b| { for (s, n) in a.iter_mut().zip(b) { s.0 += n.0; s.1 += n.1; } a }));
    println!("hairline gaps: {} along {:.0} m of edges before, {} along {:.0} m after", all[0].0, all[0].1, all[1].0, all[1].1);
}

/// one chunk's file, closed and written again: its gaps before and after
fn file(path: &std::path::Path) -> [(usize, f64); 2] {
    let mut all = [(0, 0.0); 2];
    let mut b = std::fs::read(path).unwrap();
    let u32 = |b: &[u8], o: usize| u32::from_le_bytes(b[o..o + 4].try_into().unwrap()) as usize;
    let mut o = 8;
    for _ in 0..u32(&b, 4) {
        let parts = u32(&b, o + 24);
        o += 32;
        for _ in 0..parts {
            let (how, nv, ni) = (u32(&b, o + 32), u32(&b, o + 36), u32(&b, o + 40) + u32(&b, o + 44));
            let (at, ix) = (o + 48, o + 48 + ((nv * 6 + 3) & !3));
            o = ix + ((ni * 2 + 3) & !3);
            // (what is laid on the terrain corner by corner is matched to its model by its corners: paint.rs)
            if how == 4 { continue; }
            let half = |k: usize| [b[k], b[k + 1]];
            let mut p = Part { v: (0..nv).map(|k| std::array::from_fn(|x| i16::from_le_bytes(half(at + k * 6 + x * 2)))).collect(), tri: (0..ni / 3).map(|t| std::array::from_fn(|k| u16::from_le_bytes(half(ix + (t * 3 + k) * 2)) as u32)).collect() };
            for (s, n) in all.iter_mut().zip(p.close()) { s.0 += n.0; s.1 += n.1; }
            for (k, c) in p.v.iter().enumerate() { for x in 0..3 { b[at + k * 6 + x * 2..at + k * 6 + x * 2 + 2].copy_from_slice(&c[x].to_le_bytes()); } }
        }
    }
    std::fs::write(path, b).unwrap();
    all
}
